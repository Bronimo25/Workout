// Træning — push-notifikationer.
//  GET  ?action=key        → VAPID public key (delt med Indkøb og Cyklus: shopping_push_config)
//  POST {action:"tick"}    → kaldes af pg_cron hvert kvarter (kræver x-cron-key):
//                            "husk at træne"-påmindelse og dagens motivationscitat på brugerens valgte tidspunkter
//  POST {action:"test"}    → (med brugerens JWT) testbesked til brugerens egne telefoner
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const WINDOW_MIN = 180; // send kun inden for 3 timer efter det valgte tidspunkt (fx ikke kl. 23 hvis tidspunktet var 7)

// Samme liste og samme valg som quotes.js i appen
const QUOTES: [string, string][] = [["Den bedste træning er den, du rent faktisk laver.",""],
  ["Du fortryder aldrig en træning — kun dem du sprang over.",""],
  ["Små skridt hver dag bliver til store resultater.",""],
  ["Disciplin er at vælge mellem det, du vil nu, og det, du vil mest.","Abraham Lincoln (tilskrevet)"],
  ["Det bliver ikke lettere. Du bliver stærkere.",""],
  ["Motivation får dig i gang. Vane holder dig i gang.","Jim Ryun"],
  ["Start hvor du er. Brug hvad du har. Gør hvad du kan.","Arthur Ashe"],
  ["Din krop kan næsten alt. Det er hovedet, du skal overbevise.",""],
  ["Ti minutter er bedre end ingen minutter.",""],
  ["Fremskridt, ikke perfektion.",""],
  ["Svedet i dag er styrken i morgen.",""],
  ["Det er ikke en kur. Det er en livsstil.",""],
  ["Gør det for den version af dig, der takker dig om et år.",""],
  ["Den sværeste rep er den første: at tage skoene på.",""],
  ["Hvis det ikke udfordrer dig, ændrer det dig ikke.","Fred DeVito"],
  ["Stærke mennesker bliver ikke født. De bliver bygget — én rep ad gangen.",""],
  ["Hvile er en del af træningen. Men i dag er ikke hviledag.",""],
  ["Vi er, hvad vi gentagne gange gør. Ekspertise er derfor ikke en handling, men en vane.","Will Durant om Aristoteles"],
  ["Du behøver ikke være god for at starte. Men du skal starte for at blive god.","Zig Ziglar"],
  ["Hver kilometer tæller — også de langsomme.",""],
  ["Ingen har nogensinde fortrudt en gåtur.",""],
  ["Det, der måles, bliver bedre. Log dit sæt.",""],
  ["Gå efter følelsen bagefter.",""],
  ["Du er ét træningspas fra et bedre humør.",""],
  ["Lidt er meget mere end intet.",""],
  ["Konsistens slår intensitet.",""],
  ["Smerte er midlertidig. At give op varer evigt.","Lance Armstrong"],
  ["Tag trappen. Altid.",""],
  ["Det handler ikke om at have tid. Det handler om at tage tid.",""],
  ["Det eneste dårlige træningspas er det, der ikke blev til noget.",""],
  ["Mål dig med den, du var i går — ikke med andre.",""],
  ["Når du har lyst til at stoppe, så tænk på, hvorfor du startede.",""],
  ["Styrke kommer ikke fra det, du kan. Den kommer fra at overvinde det, du troede, du ikke kunne.","Rikki Rogers"],
  ["Din eneste konkurrent er gårsdagens dig.",""],
  ["Bevægelse er medicin.",""],
  ["Bliv ved — det er sådan, det virker.",""],
  ["Et dårligt pas er stadig et pas.",""],
  ["Hold aftalen med dig selv.",""],
  ["Det er ikke vægten, der er tung. Det er beslutningen om at løfte den.",""],
  ["Spis godt, sov godt, træn godt. Gentag.",""],
  ["Den, der flytter et bjerg, begynder med at bære små sten.","Konfutse"],
  ["Gør i dag det, andre ikke vil, så du i morgen kan det, andre ikke kan.","Jerry Rice"],
  ["En rejse på tusind kilometer begynder med ét skridt.","Lao Tzu"],
  ["Vind morgenen, vind dagen.",""],
  ["Det er okay at gå langsomt. Bare du ikke står stille.","Konfutse (frit efter)"],
  ["Mesteren har fejlet flere gange, end begynderen har prøvet.","Stephen McCranie"],
  ["Ingen genveje. Kun gentagelser.",""],
  ["Tro på processen. Resultaterne kommer.",""],
  ["Energi skaber energi. Kom i gang.",""],
  ["Du skal ikke være ekstrem. Bare konsekvent.",""],
  ["Ét sæt mere. Én kilometer mere. Én dag mere.",""],
  ["Det føles umuligt, indtil det er gjort.","Nelson Mandela"],
  ["Din fremtidige krop bygges af dine valg i dag.",""],
  ["Når det bliver hårdt, er det dér, det virker.",""],
  ["Træning er ikke straf for det, du har spist. Det er en fejring af, hvad din krop kan.",""],
  ["Fokusér på det, du kan styre: at møde op.",""],
  ["Det første skridt behøver ikke være stort. Det skal bare tages.",""],
  ["Glæd dig over hver lille rekord.",""],
  ["Frisk luft, puls og et godt sæt — bedre bliver en dag ikke.",""],
  ["Du klarede det i går. Du klarer det i dag.",""]];

// ---------- Dansk tid ----------
const dkDate = (d = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen" }).format(d); // YYYY-MM-DD
const dayNo = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const isoWeekday = (s: string) => { const [y, m, d] = s.split("-").map(Number); return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7 + 1; };
function nowMinutesDK() {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Copenhagen", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).split(":").map(Number);
  return (h % 24) * 60 + m;
}
const toMin = (t: string) => { const [h, m] = String(t || "00:00").split(":").map(Number); return h * 60 + (m || 0); };
const quoteOfDay = (today: string) => { const [text, author] = QUOTES[dayNo(today) % QUOTES.length]; return { text, author }; };

type Msg = { title: string; body: string; tag: string };

async function vapid() {
  const { data } = await db.from("shopping_push_config").select("*").eq("id", 1).maybeSingle();
  if (data) return data;
  const k = webpush.generateVAPIDKeys();
  await db.from("shopping_push_config").insert({ id: 1, vapid_public: k.publicKey, vapid_private: k.privateKey });
  const { data: again } = await db.from("shopping_push_config").select("*").eq("id", 1).single();
  return again;
}

async function sendTo(subs: any[], msg: Msg, url = "./") {
  const cfg = await vapid();
  webpush.setVapidDetails("mailto:noreply@bronimo.dk", cfg.vapid_public, cfg.vapid_private);
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ ...msg, url }), { TTL: 60 * 60 * 4, urgency: "normal" });
      sent++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("workout_push_subscriptions").delete().eq("id", s.id); // telefonen har afmeldt
      else console.error("push fejl", e?.statusCode, e?.body || e?.message);
    }
  }
  return sent;
}

// Registrér først (unik nøgle), så samme besked aldrig sendes to gange samme dag
async function claim(userId: string, kind: string, today: string) {
  const { data } = await db.from("workout_push_log").upsert({ user_id: userId, kind, ref_date: today }, { onConflict: "user_id,kind,ref_date", ignoreDuplicates: true }).select("kind");
  return !!data?.length;
}

// Hvad skal påmindelsen sige — eller null hvis der ikke skal sendes noget i dag
async function reminderFor(s: any, today: string): Promise<{ msg: Msg; url: string } | null> {
  const wd = isoWeekday(today);
  const weekStart = dayNo(today) - (wd - 1);
  const { data: sess } = await db.from("workout_sessions").select("started_at").eq("user_id", s.user_id)
    .gte("started_at", new Date(Date.now() - 9 * 864e5).toISOString());
  const days = (sess || []).map((x: any) => dkDate(new Date(x.started_at)));
  if (days.includes(today)) return null; // har allerede trænet i dag
  const weekCount = days.filter((d) => dayNo(d) >= weekStart).length;
  const goal = s.weekly_goal || 3, needed = Math.max(0, goal - weekCount), daysLeft = 8 - wd; // inkl. i dag
  const progress = needed ? `${weekCount} af ${goal} træninger denne uge.` : `Ugemålet er nået (${weekCount}/${goal}) — en bonus-træning?`;

  if (s.remind_when === "planned") {
    const { data: plans } = await db.from("workout_plans").select("id,name,icon,weekdays").eq("user_id", s.user_id).eq("archived", false);
    const p = (plans || []).find((x: any) => (x.weekdays || []).includes(wd));
    if (!p) return null;
    return { msg: { title: `${p.icon || "💪"} ${p.name} står på programmet i dag`, body: `Du har ikke trænet endnu i dag. ${progress}`, tag: "traening-remind" }, url: `./?plan=${p.id}` };
  }
  if (s.remind_when === "behind") {
    if (!needed || needed < daysLeft - 1) return null; // ikke bagud endnu
    return { msg: { title: "⏰ Du er bagud med ugemålet", body: `Du mangler ${needed} ${needed === 1 ? "træning" : "træninger"} og har ${daysLeft} ${daysLeft === 1 ? "dag" : "dage"} tilbage af ugen.`, tag: "traening-remind" }, url: "./?start=1" };
  }
  return { msg: { title: "🏋️ Husk at træne i dag", body: `Du har ikke trænet endnu i dag. ${progress}`, tag: "traening-remind" }, url: "./?start=1" };
}

async function tick() {
  const today = dkDate(), now = nowMinutesDK();
  const { data: rows } = await db.from("workout_settings").select("*").or("remind_enabled.eq.true,quote_enabled.eq.true");
  let sent = 0, checked = 0;
  for (const s of rows || []) {
    const inWindow = (t: string) => now >= toMin(t) && now < toMin(t) + WINDOW_MIN;
    const wantRemind = s.remind_enabled && inWindow(s.remind_time);
    const wantQuote = s.quote_enabled && inWindow(s.quote_time);
    if (!wantRemind && !wantQuote) continue;
    checked++;
    const { data: subs } = await db.from("workout_push_subscriptions").select("*").eq("user_id", s.user_id);
    if (!subs?.length) continue;
    if (wantQuote && await claim(s.user_id, "quote", today)) {
      const q = quoteOfDay(today);
      sent += await sendTo(subs, { title: "✨ Dagens motivation", body: q.text + (q.author ? ` — ${q.author}` : ""), tag: "traening-quote" });
    }
    if (wantRemind) {
      const r = await reminderFor(s, today);
      if (r && await claim(s.user_id, "remind", today)) sent += await sendTo(subs, r.msg, r.url);
    }
  }
  return { checked, sent, today, time: `${String(Math.floor(now / 60)).padStart(2, "0")}:${String(now % 60).padStart(2, "0")}` };
}

async function userFromReq(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data } = await db.auth.getUser(token);
  const u = data?.user;
  if (!u?.email) return null;
  const { data: ok } = await db.from("allowed_users").select("email").eq("email", u.email).maybeSingle(); // kun familiens konti
  return ok ? u.id : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = new URL(req.url);
    if (req.method === "GET" && url.searchParams.get("action") === "key") return json({ publicKey: (await vapid()).vapid_public });
    const body = await req.json().catch(() => ({}));
    if (body.action === "tick") {
      const { data: c } = await db.from("workout_push_cron").select("key").eq("id", 1).single();
      if (!c || req.headers.get("x-cron-key") !== c.key) return json({ error: "forbidden" }, 403);
      return json(await tick());
    }
    if (body.action === "test") {
      const uid = await userFromReq(req);
      if (!uid) return json({ error: "not_logged_in" }, 401);
      const { data: subs } = await db.from("workout_push_subscriptions").select("*").eq("user_id", uid);
      const kind = body.kind === "quote" ? "quote" : "remind";
      const q = quoteOfDay(dkDate());
      const msg = kind === "quote"
        ? { title: "✨ Dagens motivation", body: q.text + (q.author ? ` — ${q.author}` : ""), tag: "traening-test" }
        : { title: "🔔 Notifikationer virker", body: "Sådan ser en påmindelse fra Træning ud.", tag: "traening-test" };
      return json({ sent: await sendTo(subs || [], msg) });
    }
    return json({ error: "bad_request" }, 400);
  } catch (e: any) {
    console.error(e);
    return json({ error: String(e?.message || e) }, 500);
  }
});
