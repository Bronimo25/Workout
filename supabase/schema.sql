-- Træning: tabeller i Supabase-projektet "budgetoverblik" (deler login og allowed_users med budget- og indkøbsappen).
-- Anvendt som migration "workout_schema". Bruger eksisterende public.is_allowed_user() og public.set_updated_at().
-- Alle data er personlige: hver række ejes af auth.uid(). Indbyggede øvelser har user_id = null og kan kun læses.

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade default auth.uid(),
  name text not null,
  kind text not null default 'strength' check (kind in ('strength','cardio')),
  muscle text not null default '',          -- Bryst, Ryg, Ben, Skuldre, Arme, Core, Helkrop, Kondition
  equipment text not null default '',       -- Vægtstang, Håndvægte, Maskine, Kropsvægt, Kabel, Kettlebell, Løb, Cykel …
  bodyweight boolean not null default false,
  notes text not null default '',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_exercises_user_idx on public.workout_exercises(user_id);

-- Træningsplaner. items = [{exercise_id, name, kind, sets, reps, weight, rest, duration_min, distance_km, note}]
create table public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null,
  icon text not null default '💪',
  focus text not null default 'mix' check (focus in ('strength','cardio','mix')),
  notes text not null default '',
  items jsonb not null default '[]'::jsonb,
  weekdays int[] not null default '{}',     -- 1 = mandag … 7 = søndag
  position int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_plans_user_idx on public.workout_plans(user_id);

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  plan_id uuid references public.workout_plans(id) on delete set null,
  name text not null,
  icon text not null default '💪',
  started_at timestamptz not null,
  ended_at timestamptz,
  duration_sec int,
  rpe int check (rpe between 1 and 10),     -- oplevet anstrengelse
  energy int check (energy between 1 and 5),-- dagsform
  bodyweight_kg numeric(5,1),
  notes text not null default '',
  total_volume_kg numeric(12,1) not null default 0,
  total_distance_km numeric(8,2) not null default 0,
  cardio_sec int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_sessions_user_idx on public.workout_sessions(user_id, started_at desc);
create index workout_sessions_plan_idx on public.workout_sessions(plan_id);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id uuid references public.workout_exercises(id) on delete set null,
  exercise_name text not null,
  kind text not null default 'strength' check (kind in ('strength','cardio')),
  ex_order int not null default 0,
  set_no int not null default 1,
  set_type text not null default 'normal' check (set_type in ('warmup','normal','drop','failure')),
  reps int,
  weight_kg numeric(6,2),
  duration_sec int,
  distance_km numeric(7,3),
  avg_hr int,
  calories int,
  incline numeric(4,1),
  rpe int check (rpe between 1 and 10),
  is_pr boolean not null default false,
  note text not null default '',
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index workout_sets_session_idx on public.workout_sets(session_id);
create index workout_sets_exercise_idx on public.workout_sets(user_id, exercise_id);
create index workout_sets_exercise_fk_idx on public.workout_sets(exercise_id);

create table public.workout_body (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  measured_on date not null default current_date,
  weight_kg numeric(5,1),
  waist_cm numeric(5,1),
  body_fat_pct numeric(4,1) check (body_fat_pct is null or body_fat_pct between 2 and 70),
  resting_hr int,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index workout_body_user_idx on public.workout_body(user_id, measured_on desc);

create table public.workout_settings (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  weekly_goal int not null default 3,
  default_rest_sec int not null default 90,
  sound boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger workout_exercises_updated before update on public.workout_exercises for each row execute function public.set_updated_at();
create trigger workout_plans_updated before update on public.workout_plans for each row execute function public.set_updated_at();
create trigger workout_sessions_updated before update on public.workout_sessions for each row execute function public.set_updated_at();
create trigger workout_settings_updated before update on public.workout_settings for each row execute function public.set_updated_at();

alter table public.workout_exercises enable row level security;
alter table public.workout_plans enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_sets enable row level security;
alter table public.workout_body enable row level security;
alter table public.workout_settings enable row level security;

-- Øvelser: læs indbyggede + egne, skriv kun egne
create policy "read builtin and own exercises" on public.workout_exercises for select to authenticated
  using (public.is_allowed_user() and (user_id is null or user_id = (select auth.uid())));
create policy "insert own exercises" on public.workout_exercises for insert to authenticated
  with check (public.is_allowed_user() and user_id = (select auth.uid()));
create policy "update own exercises" on public.workout_exercises for update to authenticated
  using (public.is_allowed_user() and user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own exercises" on public.workout_exercises for delete to authenticated
  using (public.is_allowed_user() and user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['workout_plans','workout_sessions','workout_sets','workout_body','workout_settings'] loop
    execute format('create policy "own rows %1$s" on public.%1$I for all to authenticated using (public.is_allowed_user() and user_id = (select auth.uid())) with check (public.is_allowed_user() and user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Indbygget øvelsesbibliotek
insert into public.workout_exercises (user_id, name, kind, muscle, equipment, bodyweight) values
  (null,'Bænkpres','strength','Bryst','Vægtstang',false),
  (null,'Skråbænkpres med håndvægte','strength','Bryst','Håndvægte',false),
  (null,'Håndvægtspres','strength','Bryst','Håndvægte',false),
  (null,'Armstrækninger','strength','Bryst','Kropsvægt',true),
  (null,'Dips','strength','Bryst','Kropsvægt',true),
  (null,'Cable flyes','strength','Bryst','Kabel',false),
  (null,'Dødløft','strength','Ryg','Vægtstang',false),
  (null,'Pull-ups','strength','Ryg','Kropsvægt',true),
  (null,'Chin-ups','strength','Ryg','Kropsvægt',true),
  (null,'Bøjet roning','strength','Ryg','Vægtstang',false),
  (null,'Enarms-roning','strength','Ryg','Håndvægte',false),
  (null,'Lat pulldown','strength','Ryg','Kabel',false),
  (null,'Siddende kabelroning','strength','Ryg','Kabel',false),
  (null,'Face pulls','strength','Skuldre','Kabel',false),
  (null,'Squat','strength','Ben','Vægtstang',false),
  (null,'Front squat','strength','Ben','Vægtstang',false),
  (null,'Goblet squat','strength','Ben','Kettlebell',false),
  (null,'Rumænsk dødløft','strength','Ben','Vægtstang',false),
  (null,'Benpres','strength','Ben','Maskine',false),
  (null,'Bulgarsk split squat','strength','Ben','Håndvægte',false),
  (null,'Udfald','strength','Ben','Håndvægte',false),
  (null,'Hip thrust','strength','Ben','Vægtstang',false),
  (null,'Lårcurl','strength','Ben','Maskine',false),
  (null,'Benstræk','strength','Ben','Maskine',false),
  (null,'Lægløft','strength','Ben','Maskine',false),
  (null,'Militærpres','strength','Skuldre','Vægtstang',false),
  (null,'Skulderpres med håndvægte','strength','Skuldre','Håndvægte',false),
  (null,'Sidehæv','strength','Skuldre','Håndvægte',false),
  (null,'Biceps curl','strength','Arme','Håndvægte',false),
  (null,'Hammer curl','strength','Arme','Håndvægte',false),
  (null,'Triceps pushdown','strength','Arme','Kabel',false),
  (null,'Fransk pres','strength','Arme','Vægtstang',false),
  (null,'Planke','strength','Core','Kropsvægt',true),
  (null,'Hanging leg raise','strength','Core','Kropsvægt',true),
  (null,'Ab wheel','strength','Core','Kropsvægt',true),
  (null,'Russian twist','strength','Core','Kropsvægt',true),
  (null,'Kettlebell swing','strength','Helkrop','Kettlebell',false),
  (null,'Clean & press','strength','Helkrop','Vægtstang',false),
  (null,'Burpees','strength','Helkrop','Kropsvægt',true),
  (null,'Farmer''s walk','strength','Helkrop','Håndvægte',false),
  (null,'Løb','cardio','Kondition','Løb',false),
  (null,'Løbebånd','cardio','Kondition','Løb',false),
  (null,'Intervalløb','cardio','Kondition','Løb',false),
  (null,'Cykling','cardio','Kondition','Cykel',false),
  (null,'Spinning','cardio','Kondition','Cykel',false),
  (null,'Romaskine','cardio','Kondition','Romaskine',false),
  (null,'Crosstrainer','cardio','Kondition','Maskine',false),
  (null,'Svømning','cardio','Kondition','Svømning',false),
  (null,'Gåtur','cardio','Kondition','Gang',false),
  (null,'Sjippetov','cardio','Kondition','Sjippetov',false),
  (null,'Trappemaskine','cardio','Kondition','Maskine',false),
  (null,'SkiErg','cardio','Kondition','Maskine',false);

-- Flere populære øvelser (migration "workout_more_exercises")
insert into public.workout_exercises (user_id, name, kind, muscle, equipment, bodyweight)
select null, v.name, 'strength', v.muscle, v.equipment, v.bw
from (values
  ('Pec deck','Bryst','Maskine',false),
  ('Skråbænkpres med stang','Bryst','Vægtstang',false),
  ('T-bar roning','Ryg','Vægtstang',false),
  ('Hyperextensions','Ryg','Kropsvægt',true),
  ('Arnold press','Skuldre','Håndvægte',false),
  ('Shrugs','Skuldre','Håndvægte',false),
  ('Reverse flyes','Skuldre','Håndvægte',false),
  ('Preacher curl','Arme','Vægtstang',false),
  ('Skull crushers','Arme','Vægtstang',false),
  ('Hack squat','Ben','Maskine',false),
  ('Step-ups','Ben','Håndvægte',false),
  ('Siddende lægløft','Ben','Maskine',false),
  ('Abduktor','Ben','Maskine',false),
  ('Adduktor','Ben','Maskine',false),
  ('Cable crunch','Core','Kabel',false),
  ('Mountain climbers','Core','Kropsvægt',true),
  ('Dead bug','Core','Kropsvægt',true),
  ('Box jumps','Helkrop','Kropsvægt',true),
  ('Thrusters','Helkrop','Vægtstang',false),
  ('Wall balls','Helkrop','Medicinbold',false)
) as v(name, muscle, equipment, bw)
where not exists (select 1 from public.workout_exercises e where e.user_id is null and lower(e.name) = lower(v.name));

-- Skjulte øvelser (migration "workout_hidden_exercises"): kartotek-øvelser brugeren ikke vil se i oversigten
alter table public.workout_settings add column hidden_exercises uuid[] not null default '{}';

-- Push-notifikationer (migration "workout_push"): påmindelse om at træne + dagens motivationscitat.
-- Sendes af edge function supabase/functions/traening-push, som pg_cron kalder hvert kvarter.
-- VAPID-nøglerne deles med Indkøb og Cyklus (shopping_push_config).
create table public.workout_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index workout_push_subscriptions_user_idx on public.workout_push_subscriptions(user_id);
alter table public.workout_push_subscriptions enable row level security;
create policy "own rows workout_push_subscriptions" on public.workout_push_subscriptions for all to authenticated
  using (public.is_allowed_user() and user_id = (select auth.uid())) with check (public.is_allowed_user() and user_id = (select auth.uid()));

alter table public.workout_settings
  add column remind_enabled boolean not null default false,
  add column remind_time time not null default '17:00',
  add column remind_when text not null default 'planned' check (remind_when in ('planned','always','behind')),
  add column quote_enabled boolean not null default false,
  add column quote_time time not null default '07:30';

create table public.workout_push_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  ref_date date not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, ref_date)
);
alter table public.workout_push_log enable row level security;

create table public.workout_push_cron (id int primary key, key text not null);
alter table public.workout_push_cron enable row level security;
insert into public.workout_push_cron values (1, replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''));

select cron.schedule('traening-push-tick', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://vydqkefzithnugprzreo.supabase.co/functions/v1/traening-push',
    body := '{"action":"tick"}'::jsonb,
    headers := jsonb_build_object('Content-Type','application/json','x-cron-key',(select key from public.workout_push_cron where id = 1)),
    timeout_milliseconds := 60000
  );
$$);
select cron.schedule('traening-push-log-purge', '41 4 * * *', $$delete from public.workout_push_log where sent_at < now() - interval '60 days'$$);
