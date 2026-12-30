'use strict';
/* =========================================================
   Træning — planer, styrke og cardio. Mobil først.
   Data i Supabase-projektet "budgetoverblik" (tabellerne workout_*), samme login som de andre apps.
   ========================================================= */
const SUPABASE_URL = 'https://vydqkefzithnugprzreo.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_ubP8EKZk5cqaVYPHC4970Q_oTpKVAor';
let sb = null;

/* ---------- Småting ---------- */
const $ = id => document.getElementById(id);
const ls = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }catch{ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){ console.warn('localStorage fuld?', e); } },
  del(k){ localStorage.removeItem(k); }
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random()*16|0; return (c === 'x' ? r : (r&3|8)).toString(16); }));
const num = v => { if(v == null || v === '') return null; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
const int = v => { const n = num(v); return n == null ? null : Math.round(n); };
const pad = n => String(n).padStart(2, '0');
const fmt = (n, d = 1) => (n == null || isNaN(n)) ? '–' : Number(n).toLocaleString('da-DK', {maximumFractionDigits: d});
const inputNum = n => n == null ? '' : String(n).replace('.', ',');
function fmtClock(sec){ sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec/3600), m = Math.floor(sec%3600/60), s = sec%60; return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`; }
function fmtDur(sec){ const m = Math.round((sec||0)/60); if(m < 60) return m + ' min'; const h = Math.floor(m/60), mm = m%60; return h + ' t' + (mm ? ' ' + mm + ' min' : ''); }
function parseDur(str){ // "45" = 45 min, "45:30" = 45 min 30 s, "1:05:00"
  if(str == null) return null; str = String(str).trim().replace(',', '.'); if(!str) return null;
  if(str.includes(':')){ const p = str.split(':').map(Number); if(p.some(isNaN)) return null; return p.length === 3 ? p[0]*3600 + p[1]*60 + p[2] : p[0]*60 + p[1]; }
  const n = parseFloat(str); return isFinite(n) ? Math.round(n*60) : null;
}
const durInput = sec => !sec ? '' : (sec % 60 ? fmtClock(sec) : String(sec/60));
const paceOf = (sec, km) => (sec && km) ? sec / km : null;
const fmtPace = p => p ? fmtClock(p) + ' /km' : '–';
const e1rm = (w, r) => (w > 0 && r > 0) ? (r === 1 ? w : w * (1 + Math.min(r, 15)/30)) : 0;
const DAY = 864e5;
function startOfWeek(d){ const x = new Date(d); x.setHours(0,0,0,0); x.setDate(x.getDate() - (x.getDay()+6)%7); return x; }
function addDays(d, n){ const x = new Date(d); x.setDate(x.getDate() + n); return x; }
const isoDate = d => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth()+1)}-${pad(x.getDate())}`; };
const localInput = d => { const x = new Date(d); return `${isoDate(x)}T${pad(x.getHours())}:${pad(x.getMinutes())}`; }; // til datetime-local, med datoens egen sommer-/vintertid
const isoWeekday = d => (new Date(d).getDay() + 6) % 7 + 1; // 1 = mandag
const WD = ['Man','Tir','Ons','Tor','Fre','Lør','Søn'];
const WD1 = ['M','T','O','T','F','L','S'];
const MONTHS = ['januar','februar','marts','april','maj','juni','juli','august','september','oktober','november','december'];
function dayLabel(d){
  const x = new Date(d), t = new Date(); const diff = Math.round((new Date(isoDate(t)) - new Date(isoDate(x))) / DAY);
  if(diff === 0) return 'I dag'; if(diff === 1) return 'I går';
  const s = x.toLocaleDateString('da-DK', {weekday:'long', day:'numeric', month:'short'});
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const timeOf = d => new Date(d).toLocaleTimeString('da-DK', {hour:'2-digit', minute:'2-digit'});
const vibrate = p => { try{ navigator.vibrate && navigator.vibrate(p); }catch{} };
const exKeyOf = (id, name) => id || ('n:' + String(name||'').toLowerCase().trim());
const MUSCLES = ['Bryst','Ryg','Ben','Skuldre','Arme','Core','Helkrop','Kondition'];
const PLAN_ICONS = ['💪','🏋️','🦵','🧗','🔥','🏆','🏃','🚴','🚣','🏊','⚡','🧘','🥊','⛰️','❤️','🎯'];
const ENERGY = ['😫','😕','😐','🙂','💪'];
const SET_TYPES = {normal:'', warmup:'O', drop:'D', failure:'F'};
const SET_TYPE_NAMES = {normal:'Normalt sæt', warmup:'Opvarmning', drop:'Dropsæt', failure:'Til failure'};

/* ---------- Skabeloner ---------- */
const TEMPLATES = [
  {name:'Helkrop A', icon:'🏋️', notes:'Øg vægten, når du klarer alle reps i alle sæt.', items:[{n:'Squat',s:3,r:8},{n:'Bænkpres',s:3,r:8},{n:'Bøjet roning',s:3,r:8},{n:'Skulderpres med håndvægte',s:3,r:10},{n:'Hanging leg raise',s:3,r:10}]},
  {name:'Helkrop B', icon:'🏋️', notes:'Skift mellem A og B, fx mandag/onsdag/fredag.', items:[{n:'Dødløft',s:3,r:5},{n:'Militærpres',s:3,r:8},{n:'Pull-ups',s:3,r:6},{n:'Udfald',s:3,r:10},{n:'Ab wheel',s:3,r:10}]},
  {name:'Push', icon:'💪', notes:'Bryst, skuldre og triceps.', items:[{n:'Bænkpres',s:4,r:6},{n:'Skråbænkpres med håndvægte',s:3,r:10},{n:'Militærpres',s:3,r:8},{n:'Sidehæv',s:3,r:12},{n:'Triceps pushdown',s:3,r:12}]},
  {name:'Pull', icon:'🧗', notes:'Ryg og biceps.', items:[{n:'Dødløft',s:3,r:5},{n:'Pull-ups',s:3,r:8},{n:'Siddende kabelroning',s:3,r:10},{n:'Face pulls',s:3,r:15},{n:'Biceps curl',s:3,r:12}]},
  {name:'Ben', icon:'🦵', notes:'Tag god tid til opvarmning.', items:[{n:'Squat',s:4,r:6},{n:'Rumænsk dødløft',s:3,r:8},{n:'Bulgarsk split squat',s:3,r:10},{n:'Lårcurl',s:3,r:12},{n:'Lægløft',s:3,r:15}]},
  {name:'5×5 Styrke', icon:'🏆', rest:180, notes:'Tunge basisløft. 3 min pause. +2,5 kg når alle 5×5 lykkes.', items:[{n:'Squat',s:5,r:5},{n:'Bænkpres',s:5,r:5},{n:'Bøjet roning',s:5,r:5}]},
  {name:'Kettlebell-cirkel', icon:'🔥', rest:45, notes:'Kort pause — hold pulsen oppe.', items:[{n:'Kettlebell swing',s:4,r:15},{n:'Goblet squat',s:4,r:12},{n:'Burpees',s:4,r:10},{n:'Armstrækninger',s:4,r:12}]},
  {name:'Rolig løbetur', icon:'🏃', notes:'Snakketempo — du skal kunne føre en samtale.', items:[{n:'Løb',min:30,km:5}]},
  {name:'Intervalløb', icon:'⚡', notes:'5 min opvarmning · 8 × (1 min hårdt / 1 min roligt) · 5 min nedkøling.', items:[{n:'Intervalløb',min:26}]},
  {name:'Cardio + core', icon:'🚣', notes:'Kondition efterfulgt af mave.', items:[{n:'Romaskine',min:15,km:3},{n:'Cykling',min:20},{n:'Ab wheel',s:3,r:10},{n:'Russian twist',s:3,r:20}]},
];

/* ---------- Indstillinger ---------- */
const DEFAULT_SETTINGS = {weekly_goal: 3, default_rest_sec: 90, sound: true, remind_enabled: false, remind_time: '17:00', remind_when: 'planned', quote_enabled: false, quote_time: '07:30', hidden_exercises: []};
function pickSettings(o){
  const r = {};
  for(const k of Object.keys(DEFAULT_SETTINGS)) if(o && o[k] !== undefined && o[k] !== null) r[k] = o[k];
  for(const k of ['remind_time', 'quote_time']) if(r[k]) r[k] = String(r[k]).slice(0, 5);
  return r;
}
function saveSettingsPatch(patch){
  Object.assign(state.settings, patch); saveCache(); render();
  return db(sb.from('workout_settings').upsert(pickSettings(state.settings)));
}
const hiddenSet = () => new Set(state.settings.hidden_exercises || []);

/* ---------- State ---------- */
const state = {
  me: ls.get('traening-me', ''),
  exercises: [], plans: [], sessions: [], sets: [], body: [],
  settings: Object.assign({}, DEFAULT_SETTINGS, ls.get('traening-settings', {})),
  tab: ls.get('traening-tab', 'home'),
  active: ls.get('traening-active', null),
  queue: ls.get('traening-queue', []),
  planSwaps: ls.get('traening-planbyt', []), // øvelser byttet i en plan, som serveren ikke har fået endnu
  ui: {prog: 'strength', progEx: null, progCardio: null, calMonth: null},
};
let D = {sessions: [], setsBySession: new Map(), exById: new Map(), hist: new Map(), byName: new Map()};

function derive(){
  const sessions = state.sessions.slice(), sets = state.sets.slice();
  const ids = new Set(sessions.map(s => s.id));
  for(const q of state.queue){ if(!ids.has(q.session.id)){ sessions.push(q.session); sets.push(...q.sets); ids.add(q.session.id); } }
  sessions.sort((a, b) => new Date(b.started_at) - new Date(a.started_at));
  const sessionById = new Map(sessions.map(s => [s.id, s]));
  const setsBySession = new Map();
  for(const s of sets){ if(!sessionById.has(s.session_id)) continue; if(!setsBySession.has(s.session_id)) setsBySession.set(s.session_id, []); setsBySession.get(s.session_id).push(s); }
  for(const arr of setsBySession.values()) arr.sort((a, b) => a.ex_order - b.ex_order || a.set_no - b.set_no);
  const hist = new Map(); // nøgle -> [{session, sets}] nyeste først
  for(const sess of sessions){
    const groups = new Map();
    for(const s of setsBySession.get(sess.id) || []){ const k = exKeyOf(s.exercise_id, s.exercise_name); if(!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
    for(const [k, arr] of groups){ if(!hist.has(k)) hist.set(k, []); hist.get(k).push({session: sess, sets: arr}); }
  }
  const exById = new Map(state.exercises.map(e => [e.id, e]));
  const byName = new Map(state.exercises.map(e => [e.name.toLowerCase(), e]));
  D = {sessions, sessionById, setsBySession, exById, hist, byName};
}
// Det, der følger med en træning i køen (kropsvægt, planens nye vægte, ny plan), vises med det samme, også før det er gemt på serveren
function withWeights(items, weights){ return (items || []).map(it => it.kind !== 'cardio' && it.exercise_id && weights[it.exercise_id] != null ? Object.assign({}, it, {weight: weights[it.exercise_id]}) : it); }
// Byt i planen: {id, plan_id, from (øvelsens nøgle), item (det nye punkt)}. Lægges i kø, så det også virker uden dækning.
function swapInItems(items, sw){
  const k = (items || []).findIndex(it => exKeyOf(it.exercise_id, it.name) === sw.from);
  return k < 0 ? items : items.map((it, n) => n === k ? sw.item : it);
}
const applyPlanSwap = sw => { state.plans = state.plans.map(p => p.id === sw.plan_id ? Object.assign({}, p, {items: swapInItems(p.items, sw)}) : p); };
function queuePlanSwap(sw){
  sw = Object.assign({id: uuid()}, sw);
  state.planSwaps.push(sw); ls.set('traening-planbyt', state.planSwaps);
  applyPlanSwap(sw); saveCache(); render();
  flushQueue();
}
async function flushPlanSwaps(){
  while(state.planSwaps.length){
    const sw = state.planSwaps[0];
    // Planen hentes først, så ændringer lavet i den imens ikke overskrives
    let r = await sb.from('workout_plans').select('items').eq('id', sw.plan_id).maybeSingle();
    if(!r.error && r.data) r = await sb.from('workout_plans').update({items: swapInItems(r.data.items, sw)}).eq('id', sw.plan_id);
    if(r.error && !r.error.code) throw r.error; // netværk: prøv igen senere
    if(r.error){ console.error('Byt i planen', r.error); showToast('Planen kunne ikke gemmes: ' + r.error.message); }
    state.planSwaps = state.planSwaps.filter(x => x.id !== sw.id); ls.set('traening-planbyt', state.planSwaps); savedJobs++;
  }
}
function applyQueue(){
  for(const q of state.queue){
    if(q.body && !state.body.some(b => b.id === q.body.id)) state.body = [q.body, ...state.body].sort((a, b) => b.measured_on.localeCompare(a.measured_on));
    if(q.newPlan && !state.plans.some(p => p.id === q.newPlan.id)) state.plans = state.plans.concat([q.newPlan]);
    if(q.plan) state.plans = state.plans.map(p => p.id === q.plan.id ? Object.assign({}, p, {items: withWeights(p.items, q.plan.weights)}) : p);
  }
}
function lastFor(key, excludeId){ return (D.hist.get(key) || []).find(h => h.session.id !== excludeId) || null; }
function bestFor(key, excludeId){
  const b = {e1rm: 0, weight: 0, reps: 0, distance: 0, pace: null, volume: 0, has: false};
  for(const h of D.hist.get(key) || []){
    if(h.session.id === excludeId) continue;
    for(const s of h.sets){
      if(s.set_type === 'warmup') continue;
      b.has = true;
      const w = Number(s.weight_kg) || 0, r = s.reps || 0;
      b.e1rm = Math.max(b.e1rm, e1rm(w, r)); b.weight = Math.max(b.weight, w); b.reps = Math.max(b.reps, r); b.volume = Math.max(b.volume, w*r);
      const d = Number(s.distance_km) || 0; b.distance = Math.max(b.distance, d);
      const p = d >= 1 ? paceOf(s.duration_sec, d) : null; if(p && (!b.pace || p < b.pace)) b.pace = p;
    }
  }
  return b;
}

/* ---------- Cache & synk ---------- */
function saveCache(){ ls.set('traening-cache', {exercises: state.exercises, plans: state.plans, sessions: state.sessions, sets: state.sets, body: state.body}); ls.set('traening-settings', state.settings); }
function loadCache(){ const c = ls.get('traening-cache', null); if(c) Object.assign(state, c); derive(); }
function setSync(mode){
  const dot = $('syncDot'); if(!dot) return;
  const m = mode || (!navigator.onLine ? 'offline' : state.queue.length + state.planSwaps.length ? 'pending' : '');
  dot.className = 'sync-dot' + (m ? ' ' + m : '');
  dot.title = m === 'offline' ? 'Offline' : m === 'pending' ? (state.queue.length ? `${state.queue.length} træning venter på at blive gemt` : 'En ændret plan venter på at blive gemt') : 'Synkroniseret';
}
async function fetchAll(table, col, asc){
  const out = [];
  for(let from = 0; ; from += 1000){
    const { data, error } = await sb.from(table).select('*').order(col, {ascending: asc}).range(from, from + 999);
    if(error) throw error;
    out.push(...data); if(data.length < 1000) break;
  }
  return out;
}
// Uden gyldigt login svarer databasen med tomme lister, og de må aldrig overskrive det, der ligger på telefonen
async function hasSession(){ try{ const { data } = await sb.auth.getSession(); return !!(data && data.session); }catch{ return false; } }
let refreshing = false, savedJobs = 0;
async function refresh(){
  if(!sb || refreshing) return; refreshing = true;
  try{
    if(!await hasSession()) throw new Error('intet gyldigt login lige nu');
    const before = savedJobs;
    const [exercises, plans, sessions, sets, body, settings] = await Promise.all([
      fetchAll('workout_exercises', 'name', true), fetchAll('workout_plans', 'position', true),
      fetchAll('workout_sessions', 'started_at', false), fetchAll('workout_sets', 'created_at', true),
      fetchAll('workout_body', 'measured_on', false), sb.from('workout_settings').select('*').maybeSingle()
    ]);
    if(before !== savedJobs){ refreshing = false; return refresh(); } // en træning blev gemt imens: svaret kan mangle den
    Object.assign(state, {exercises, plans, sessions, sets, body}); state.planSwaps.forEach(applyPlanSwap); applyQueue();
    if(settings.data) state.settings = Object.assign({}, DEFAULT_SETTINGS, pickSettings(settings.data));
    saveCache(); derive(); render(); setSync();
  }catch(e){ console.error('Kunne ikke hente data', e); setSync('offline'); }
  refreshing = false;
  flushQueue();
}
// Afviser serveren en af disse, siges det til, men træningen selv er gemt og køen går videre. Netværksfejl kastes, så der prøves igen.
async function saveExtras(q){
  const check = (error, what) => { if(!error) return true; if(!error.code) throw error; console.error(what, error); showToast(`${what} kunne ikke gemmes: ${error.message || error.code}`); return false; };
  if(q.body) check((await sb.from('workout_body').upsert(q.body)).error, 'Kropsvægten');
  if(q.newPlan) check((await sb.from('workout_plans').upsert(q.newPlan)).error, 'Den nye plan');
  if(q.plan){ // hentes først, så ændringer lavet i planen imens ikke overskrives
    const { data, error } = await sb.from('workout_plans').select('items').eq('id', q.plan.id).maybeSingle();
    if(check(error, 'Planens vægte') && data) check((await sb.from('workout_plans').update({items: withWeights(data.items, q.plan.weights)}).eq('id', q.plan.id)).error, 'Planens vægte');
  }
}
let flushing = false;
async function flushQueue(){
  if(!sb || flushing || !(state.queue.length || state.planSwaps.length)){ setSync(); return; }
  flushing = true; setSync('pending');
  let ok = false;
  try{
    if(!await hasSession()) throw new Error('intet gyldigt login lige nu');
    await flushPlanSwaps(); // før træningerne, så den nye øvelses vægt kan gemmes i planen
    while(state.queue.length){
      const q = state.queue[0];
      let r = await sb.from('workout_sessions').upsert(q.session); if(r.error) throw r.error;
      if(q.replace){ r = await sb.from('workout_sets').delete().eq('session_id', q.session.id); if(r.error) throw r.error; }
      if(q.sets.length){ r = await sb.from('workout_sets').upsert(q.sets); if(r.error) throw r.error; }
      await saveExtras(q);
      state.queue = state.queue.filter(x => x !== q); ls.set('traening-queue', state.queue); savedJobs++;
      state.sessions = state.sessions.filter(s => s.id !== q.session.id).concat([q.session]);
      state.sets = state.sets.filter(s => s.session_id !== q.session.id).concat(q.sets);
    }
    saveCache(); ok = true;
  }catch(e){
    console.error('Synk fejlede', e);
    if(e && e.code && navigator.onLine) showToast('Kunne ikke gemme træningen: ' + (e.message || e.code));
  }
  flushing = false; derive(); render(); setSync();
  if(ok && (state.queue.length || state.planSwaps.length)) flushQueue(); // kom til imens
}
window.addEventListener('online', () => { setSync(); flushQueue(); refresh(); });
window.addEventListener('offline', () => setSync());
async function db(promise, okMsg){
  const { data, error } = await promise;
  if(error){ console.error(error); showToast(navigator.onLine ? 'Fejl: ' + error.message : 'Du er offline — prøv igen, når du har forbindelse'); return null; }
  if(okMsg) showToast(okMsg);
  return data ?? true;
}

/* ---------- Toast ---------- */
let toastTimer = null;
function showToast(msg, opt = {}){
  const t = $('toast'); $('toastMsg').textContent = msg;
  const b = $('toastBtn');
  if(opt.action){ b.textContent = opt.action; b.classList.remove('hidden'); b.onclick = () => { t.classList.remove('show'); opt.onAction(); }; }
  else b.classList.add('hidden');
  t.classList.toggle('top', !!opt.top || !$('workout').classList.contains('hidden'));
  t.classList.add('show'); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), opt.ms || 3200);
}

/* ---------- Sheets ---------- */
const sheets = [];
function openSheet({title, body = '', foot = '', full = false, onClose, head = ''}){
  const z = 60 + sheets.length * 2;
  const scrim = document.createElement('div'); scrim.className = 'scrim'; scrim.style.zIndex = z;
  const el = document.createElement('div'); el.className = 'sheet' + (full ? ' full' : ''); el.style.zIndex = z + 1;
  el.setAttribute('role', 'dialog');
  el.innerHTML = `<div class="sheet-grip"></div><div class="sheet-head"><h3>${esc(title)}</h3><span class="sheet-saved">✓ Gemt</span>${head}<button class="icon-btn" data-close type="button" aria-label="Luk"><svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div><div class="sheet-body">${body}</div>${foot ? `<div class="sheet-foot">${foot}</div>` : ''}`;
  document.body.append(scrim, el);
  requestAnimationFrame(() => { scrim.classList.add('show'); el.classList.add('show'); });
  const s = {
    el, body: el.querySelector('.sheet-body'), foot: el.querySelector('.sheet-foot'), closed: false,
    q: sel => el.querySelector(sel), qa: sel => el.querySelectorAll(sel),
    saved(){ const b = el.querySelector('.sheet-saved'); b.classList.add('show'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('show'), 1300); },
    close(){
      if(s.closed) return; s.closed = true;
      const i = sheets.indexOf(s); if(i >= 0) sheets.splice(i, 1);
      if(document.activeElement && el.contains(document.activeElement)) document.activeElement.blur();
      scrim.classList.remove('show'); el.classList.remove('show');
      setTimeout(() => { scrim.remove(); el.remove(); }, 280);
      onClose && onClose();
    }
  };
  scrim.addEventListener('click', s.close);
  el.querySelector('[data-close]').addEventListener('click', s.close);
  // Træk ned i toppen for at lukke
  let y0 = null;
  const head0 = el.querySelector('.sheet-head'), grip = el.querySelector('.sheet-grip');
  [grip, head0].forEach(h => {
    h.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; el.style.transition = 'none'; }, {passive: true});
    h.addEventListener('touchmove', e => { if(y0 == null) return; const dy = Math.max(0, e.touches[0].clientY - y0); el.style.transform = `translateY(${dy}px)`; }, {passive: true});
    h.addEventListener('touchend', e => { if(y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; el.style.transition = ''; el.style.transform = ''; if(dy > 90) s.close(); });
  });
  sheets.push(s);
  return s;
}
function confirmSheet(title, text, ok = 'OK', danger = false){
  return new Promise(resolve => {
    let done = false;
    const s = openSheet({title, body: `<p class="muted" style="font-size:.95rem;margin:.2rem 0 1rem">${esc(text)}</p>`,
      foot: `<button class="btn secondary" data-no type="button">Annullér</button><button class="btn ${danger ? 'danger' : ''}" data-yes type="button">${esc(ok)}</button>`,
      onClose: () => { if(!done) resolve(false); }});
    s.q('[data-no]').onclick = () => s.close();
    s.q('[data-yes]').onclick = () => { done = true; resolve(true); s.close(); };
  });
}

/* =========================================================
   Visninger
   ========================================================= */
const TITLES = {home: 'I dag', plans: 'Planer', history: 'Historik', progress: 'Fremskridt'};
const ICON_PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
function render(){
  if($('app').classList.contains('hidden')) return;
  const tab = TITLES[state.tab] ? state.tab : 'home';
  $('title').textContent = TITLES[tab];
  document.querySelectorAll('#tabbar [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const ta = $('topAction');
  ta.innerHTML = (tab === 'plans' || (tab === 'progress' && state.ui.prog === 'body')) ? ICON_PLUS : '';
  ta.setAttribute('aria-label', tab === 'plans' ? 'Ny plan' : 'Registrér vægt');
  const v = $('view');
  v.innerHTML = tab === 'home' ? viewHome() : tab === 'plans' ? viewPlans() : tab === 'history' ? viewHistory() : viewProgress();
  renderActiveBar();
}
function setTab(t){ state.tab = t; ls.set('traening-tab', t); render(); window.scrollTo(0, 0); }
$('tabbar').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if(!b) return;
  if(b.dataset.tab === 'start') return openStartSheet();
  setTab(b.dataset.tab);
});
$('topAction').addEventListener('click', () => { if(state.tab === 'plans') openNewPlanSheet(); else openBodySheet(); });
$('settingsBtn').addEventListener('click', openSettings);

/* ---------- Hjælpere til sessioner ---------- */
const isCardioSession = s => (s.cardio_sec || 0) > 0 && (s.cardio_sec >= (s.duration_sec || 0) * .5 || !(s.total_volume_kg > 0));
function sessionSummary(s){
  const bits = [];
  if(s.total_volume_kg > 0) bits.push(fmt(s.total_volume_kg >= 1000 ? s.total_volume_kg/1000 : s.total_volume_kg, 1) + (s.total_volume_kg >= 1000 ? ' t' : ' kg'));
  if(s.total_distance_km > 0) bits.push(fmt(s.total_distance_km, 2) + ' km');
  return bits.join(' · ');
}
const sessionHasPR = id => (D.setsBySession.get(id) || []).some(s => s.is_pr);
function sessionRow(s){
  const cardio = isCardioSession(s);
  return `<button class="row" data-session="${s.id}" type="button">
    <span class="ic ${cardio ? 'cardio' : ''}">${esc(s.icon || '💪')}</span>
    <span class="t"><b>${esc(s.name)}${sessionHasPR(s.id) ? ' <span class="tag pr">🏆 PR</span>' : ''}</b><small>${dayLabel(s.started_at)} · ${fmtDur(s.duration_sec)}${state.queue.some(q => q.session.id === s.id) ? ' · ⏳ venter på synk' : ''}</small></span>
    <span class="r num">${sessionSummary(s)}</span></button>`;
}
function weekCounts(){
  const m = new Map();
  for(const s of D.sessions){ const k = startOfWeek(s.started_at).getTime(); m.set(k, (m.get(k) || 0) + 1); }
  return m;
}
function weekStreak(){
  const goal = state.settings.weekly_goal, c = weekCounts();
  let w = startOfWeek(new Date()), n = 0;
  if((c.get(w.getTime()) || 0) >= goal) n++;
  w = startOfWeek(addDays(w, -7));
  while((c.get(w.getTime()) || 0) >= goal){ n++; w = startOfWeek(addDays(w, -7)); }
  return n;
}
const plansToday = () => state.plans.filter(p => !p.archived && (p.weekdays || []).includes(isoWeekday(new Date())));
const planIsCardio = p => (p.items || []).length > 0 && (p.items || []).every(i => i.kind === 'cardio');

/* ---------- I dag ---------- */
function viewHome(){
  const now = new Date(), h = now.getHours();
  const greet = h < 5 ? 'God nat' : h < 10 ? 'Godmorgen' : h < 18 ? 'Goddag' : 'Godaften';
  const ws = startOfWeek(now), weekSess = D.sessions.filter(s => new Date(s.started_at) >= ws);
  const goal = state.settings.weekly_goal, cnt = weekSess.length, pct = Math.min(1, cnt / goal);
  const streak = weekStreak();
  const C = 2 * Math.PI * 36;
  const todayKey = isoDate(now);
  const doneToday = D.sessions.filter(s => isoDate(s.started_at) === todayKey);
  const planned = plansToday();
  const plannedDays = new Set(state.plans.filter(p => !p.archived).flatMap(p => p.weekdays || []));
  let days = '';
  for(let i = 0; i < 7; i++){
    const d = addDays(ws, i), k = isoDate(d);
    const ss = D.sessions.filter(s => isoDate(s.started_at) === k);
    const cls = ['wd'];
    if(ss.length){ cls.push('done'); if(ss.every(isCardioSession)) cls.push('cardio'); }
    else if(plannedDays.has(i + 1) && k >= todayKey) cls.push('planned');
    if(k === todayKey) cls.push('today');
    days += `<div class="${cls.join(' ')}"><span class="dot">${ss.length ? (ss.length > 1 ? ss.length : '✓') : ''}</span>${WD1[i]}</div>`;
  }
  const vol = weekSess.reduce((a, s) => a + (Number(s.total_volume_kg) || 0), 0);
  const km = weekSess.reduce((a, s) => a + (Number(s.total_distance_km) || 0), 0);
  const secs = weekSess.reduce((a, s) => a + (s.duration_sec || 0), 0);

  let todayHtml = '';
  if(doneToday.length){
    todayHtml = `<div class="card pad" style="display:flex;gap:.8rem;align-items:center;margin-bottom:.8rem"><span style="font-size:1.8rem">✅</span><div><b>Dagens træning er klaret</b><div class="muted">${doneToday.map(s => esc(s.name)).join(', ')} · ${fmtDur(doneToday.reduce((a, s) => a + (s.duration_sec||0), 0))}</div></div></div>`;
  }
  todayHtml += planned.filter(p => !doneToday.some(s => s.plan_id === p.id)).map(p => `
    <button class="today-plan ${planIsCardio(p) ? 'cardio' : ''}" data-startplan="${p.id}" type="button" style="margin-bottom:.8rem">
      <span class="e">${esc(p.icon)}</span>
      <span class="t"><small>Dagens plan</small><b>${esc(p.name)}</b><span>${planSummary(p)}</span></span>
      <span class="go"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg></span>
    </button>`).join('');

  const recent = D.sessions.slice(0, 4);
  const lastW = state.body[0];
  setTimeout(bindHome, 0);
  return `
    <div class="hello"><h2>${greet}${state.me ? ', ' + esc(state.me) : ''}</h2><p>${now.toLocaleDateString('da-DK', {weekday:'long', day:'numeric', month:'long'})}</p></div>
    ${state.settings.quote_enabled && typeof quoteOfDay === 'function' ? (q => `<div class="quote-card"><span class="qm">“</span>${esc(q.text)}${q.author ? `<small>— ${esc(q.author)}</small>` : ''}</div>`)(quoteOfDay()) : ''}
    ${todayHtml}
    <div class="card">
      <div class="goal">
        <div class="goal-ring"><svg viewBox="0 0 84 84"><circle class="bgc" cx="42" cy="42" r="36"/><circle class="fgc" cx="42" cy="42" r="36" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg>
          <div class="gv"><div>${cnt}/${goal}<small>denne uge</small></div></div></div>
        <div class="gt"><b>${cnt >= goal ? 'Ugemålet er nået! 🎉' : `${goal - cnt} ${goal - cnt === 1 ? 'træning' : 'træninger'} til ugemålet`}</b>
          <p>${fmtDur(secs)} i alt denne uge</p>
          ${streak > 0 ? `<span class="streak">🔥 ${streak} ${streak === 1 ? 'uge' : 'uger'} i træk</span>` : ''}</div>
      </div>
      <div class="week">${days}</div>
    </div>
    <div class="stats home">
      <div class="stat"><div class="sl">Volumen</div><div class="sv">${vol >= 1000 ? fmt(vol/1000, 1) + '<small>t</small>' : fmt(vol, 0) + '<small>kg</small>'}</div></div>
      <div class="stat"><div class="sl">Cardio</div><div class="sv">${fmt(km, 1)}<small>km</small></div></div>
      <div class="stat"><div class="sl">Kropsvægt</div><div class="sv">${lastW && lastW.weight_kg ? fmt(lastW.weight_kg, 1) + '<small>kg</small>' : '<small>—</small>'}</div></div>
    </div>
    <div class="section-label">Start en træning</div>
    <div class="quick">
      <button class="qbtn" data-quick="strength" type="button"><span class="e">🏋️</span><b>Fri styrketræning</b><small>Vælg øvelser undervejs</small></button>
      <button class="qbtn" data-quick="cardio" type="button"><span class="e">🏃</span><b>Cardio</b><small>Løb, cykel, ro … med stopur</small></button>
      <button class="qbtn" data-quick="plan" type="button"><span class="e">📋</span><b>Fra plan</b><small>${state.plans.length ? state.plans.length + ' planer' : 'Opret din første plan'}</small></button>
      <button class="qbtn" data-quick="body" type="button"><span class="e">⚖️</span><b>Registrér vægt</b><small>${lastW ? 'Sidst ' + dayLabel(lastW.measured_on).toLowerCase() : 'Følg din kropsvægt'}</small></button>
    </div>
    <div class="section-label">Seneste træninger ${D.sessions.length > 4 ? '<button class="link-btn r" data-goto="history" type="button">Se alle</button>' : ''}</div>
    ${recent.length ? `<div class="list">${recent.map(sessionRow).join('')}</div>` : `<div class="empty" style="padding-top:1rem"><div class="big">🌱</div><p>Ingen træninger endnu. Tryk på den orange knap nederst for at komme i gang.</p></div>`}
  `;
}
function bindHome(){
  const v = $('view');
  v.querySelectorAll('[data-startplan]').forEach(b => b.onclick = () => startFromPlan(state.plans.find(p => p.id === b.dataset.startplan)));
  v.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => {
    const q = b.dataset.quick;
    if(q === 'strength') startWorkout({name: 'Styrketræning', icon: '🏋️', entries: []}, true);
    else if(q === 'cardio') quickCardio();
    else if(q === 'plan') state.plans.length ? openStartSheet() : (setTab('plans'), openNewPlanSheet());
    else openBodySheet();
  });
  bindSessionRows(v);
  v.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => setTab(b.dataset.goto));
}
function bindSessionRows(root){ root.querySelectorAll('[data-session]').forEach(b => b.onclick = () => openSessionDetail(b.dataset.session)); }

/* ---------- Start-sheet ---------- */
function openStartSheet(){
  if(state.active) return openWorkout();
  const planned = new Set(plansToday().map(p => p.id));
  const plans = state.plans.filter(p => !p.archived).sort((a, b) => (planned.has(b.id) - planned.has(a.id)) || a.position - b.position);
  const last = D.sessions[0];
  const s = openSheet({title: 'Start træning', body: `
    <div class="list" style="margin-bottom:1rem">
      <button class="row" data-s="strength" type="button"><span class="ic">🏋️</span><span class="t"><b>Fri styrketræning</b><small>Tilføj øvelser undervejs</small></span><span class="chev">›</span></button>
      <button class="row" data-s="cardio" type="button"><span class="ic cardio">🏃</span><span class="t"><b>Cardio</b><small>Vælg aktivitet — stopur, distance og tempo</small></span><span class="chev">›</span></button>
      ${last ? `<button class="row" data-s="repeat" type="button"><span class="ic">🔁</span><span class="t"><b>Gentag seneste</b><small>${esc(last.name)} · ${dayLabel(last.started_at).toLowerCase()}</small></span><span class="chev">›</span></button>` : ''}
    </div>
    ${plans.length ? `<div class="section-label" style="margin-top:.2rem">Mine planer</div><div class="list">${plans.map(p => `
      <button class="row" data-plan="${p.id}" type="button"><span class="ic ${planIsCardio(p) ? 'cardio' : ''}">${esc(p.icon)}</span><span class="t"><b>${esc(p.name)}${planned.has(p.id) ? ' <span class="tag">I dag</span>' : ''}</b><small>${planSummary(p)}</small></span><span class="chev">›</span></button>`).join('')}</div>`
      : `<button class="add-dashed" data-s="newplan" type="button">+ Lav din første træningsplan</button>`}
  `});
  s.qa('[data-s]').forEach(b => b.onclick = () => {
    s.close();
    const k = b.dataset.s;
    if(k === 'strength') startWorkout({name: 'Styrketræning', icon: '🏋️', entries: []}, true);
    else if(k === 'cardio') quickCardio();
    else if(k === 'repeat') repeatSession(last.id);
    else { setTab('plans'); openNewPlanSheet(); }
  });
  s.qa('[data-plan]').forEach(b => b.onclick = () => { s.close(); startFromPlan(state.plans.find(p => p.id === b.dataset.plan)); });
}
function quickCardio(){
  pickExercises({kind: 'cardio', multi: false, title: 'Vælg aktivitet', onPick: ([ex]) => startWorkout({name: ex.name, icon: cardioIcon(ex.name), entries: [makeEntry(ex, {})]})});
}
/* ---------- Øvelsesinfo: forklaring + billeder ---------- */
const infoOf = name => (typeof EXINFO !== 'undefined' && EXINFO[String(name || '').toLowerCase()]) || null;
function exThumb(name, kind, size = 42){
  const inf = infoOf(name);
  if(inf && inf.images.length) return `<img class="thumb" src="${inf.images[inf.images.length > 1 ? 1 : 0]}" alt="" loading="lazy" style="width:${size}px;height:${size}px">`;
  return `<span class="ic ${kind === 'cardio' ? 'cardio' : ''}" style="width:${size}px;height:${size}px">${kind === 'cardio' ? cardioIcon(name) : '🏋️'}</span>`;
}
function openExerciseInfo(ref, onChange){
  const ex = typeof ref === 'string' ? (D.exById.get(ref) || D.byName.get(ref.toLowerCase())) : ref;
  if(!ex) return;
  const inf = infoOf(ex.name);
  const key = exKeyOf(ex.id, ex.name), hist = D.hist.get(key) || [], b = bestFor(key);
  const imgs = inf ? inf.images : [];
  const rec = !b.has ? '' : ex.kind === 'cardio'
    ? [b.distance ? `Længst ${fmt(b.distance, 2)} km` : '', b.pace ? `bedste tempo ${fmtPace(b.pace)}` : ''].filter(Boolean).join(' · ')
    : (b.weight ? `Rekord ${fmt(b.weight)} kg · est. 1RM ${fmt(b.e1rm, 1)} kg` : `Rekord ${b.reps} reps`);
  const s = openSheet({title: ex.name, full: true, body: `
    ${imgs.length ? `<div class="ex-media ${imgs.length > 1 ? 'anim' : ''}">${imgs.map((src, k) => `<img src="${src}" alt="${esc(ex.name)} — ${k ? 'slutposition' : 'startposition'}">`).join('')}
      ${imgs.length > 1 ? '<span class="ex-media-tag">Start ↔ slut</span>' : ''}</div>` : ''}
    <div class="ex-tags">${ex.muscle ? `<span class="tag ${ex.kind === 'cardio' ? 'cardio' : ''}">${esc(ex.muscle)}</span>` : ''}${ex.equipment ? `<span class="tag plain">${esc(ex.equipment)}</span>` : ''}${ex.bodyweight ? '<span class="tag plain">Kropsvægt</span>' : ''}${ex.user_id ? '<span class="tag plain">Egen øvelse</span>' : ''}</div>
    ${inf ? `<p class="muted" style="margin:.2rem 0 0"><b style="color:var(--ink)">Muskler:</b> ${esc(inf.muscles)}</p>
      <div class="section-label">Sådan gør du</div><ol class="steps">${inf.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
      <div class="section-label">Tips</div><ul class="tips">${inf.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${ex.notes ? `<div class="section-label">Mine noter</div><div class="card pad" style="font-size:.92rem;line-height:1.45">${esc(ex.notes)}</div>` : ''}
    ${!inf && !ex.notes ? '<p class="muted">Ingen forklaring til denne øvelse endnu. Du kan selv skrive noter, hvis det er din egen øvelse (Indstillinger → Mine øvelser).</p>' : ''}
    <div class="section-label">Din historik</div>
    <p class="muted" style="margin:0 0 .6rem">${hist.length ? `Lavet ${hist.length} gang${hist.length === 1 ? '' : 'e'} · sidst ${dayLabel(hist[0].session.started_at).toLowerCase()}${rec ? '<br>🏆 ' + rec : ''}` : 'Ikke lavet endnu.'}</p>
    ${hist.length ? '<button class="btn secondary" data-hist type="button" style="width:100%">Se alle sæt</button>' : ''}
    ${ex.id && D.exById.has(ex.id) ? `<button class="btn secondary" data-hide type="button" style="width:100%;margin-top:.6rem">${hiddenSet().has(ex.id) ? '👁 Vis i oversigten igen' : '🙈 Skjul i oversigten'}</button>` : ''}
    ${imgs.length ? '<p class="muted" style="font-size:.72rem;text-align:center;margin-top:1.4rem">Billeder: free-exercise-db (public domain)</p>' : ''}
  `});
  const h = s.q('[data-hist]'); if(h) h.onclick = () => openExerciseHistory(key, ex.name);
  const hb = s.q('[data-hide]'); if(hb) hb.onclick = () => {
    const set = hiddenSet(), was = set.has(ex.id);
    was ? set.delete(ex.id) : set.add(ex.id);
    saveSettingsPatch({hidden_exercises: [...set]});
    hb.textContent = was ? '🙈 Skjul i oversigten' : '👁 Vis i oversigten igen';
    showToast(was ? `${ex.name} vises igen` : `${ex.name} er skjult — find den under Indstillinger → Skjulte øvelser`);
    onChange && onChange();
  };
}
function cardioIcon(name){
  const n = name.toLowerCase();
  return /cykel|cykl|spinning/.test(n) ? '🚴' : /ro(maskine|ning)/.test(n) ? '🚣' : /svøm/.test(n) ? '🏊' : /gå/.test(n) ? '🚶' : /sjip/.test(n) ? '🪢' : /ski/.test(n) ? '⛷️' : '🏃';
}

/* ---------- Planer ---------- */
function planSummary(p){
  const items = p.items || [];
  if(!items.length) return 'Ingen øvelser endnu';
  const str = items.filter(i => i.kind !== 'cardio'), car = items.filter(i => i.kind === 'cardio');
  const bits = [];
  if(str.length) bits.push(`${str.length} øvelse${str.length === 1 ? '' : 'r'} · ${str.reduce((a, i) => a + (i.sets || 0), 0)} sæt`);
  if(car.length) bits.push(car.map(i => `${esc(i.name)}${i.duration_min ? ' ' + fmt(i.duration_min, 0) + ' min' : ''}${i.distance_km ? ' ' + fmt(i.distance_km) + ' km' : ''}`).join(', '));
  return bits.join(' · ');
}
function viewPlans(){
  const plans = state.plans.filter(p => !p.archived).sort((a, b) => a.position - b.position);
  setTimeout(bindPlans, 0);
  if(!plans.length) return `<div class="empty"><div class="big">📋</div><h2>Ingen planer endnu</h2><p>Byg din egen plan med styrke- og cardioøvelser — eller start fra en skabelon.</p><button class="btn" style="max-width:260px" data-newplan type="button">Opret plan</button></div>`;
  return plans.map(p => {
    const last = D.sessions.find(s => s.plan_id === p.id);
    const cardio = planIsCardio(p);
    return `<div class="plan-card" data-open="${p.id}" role="button" tabindex="0">
      <div class="plan-head"><span class="ic ${cardio ? 'cardio' : ''}">${esc(p.icon)}</span>
        <span class="t"><b>${esc(p.name)}</b><small>${last ? 'Sidst ' + dayLabel(last.started_at).toLowerCase() : 'Ikke brugt endnu'}</small></span>
        <button class="plan-play ${cardio ? 'cardio' : ''}" data-play="${p.id}" type="button" aria-label="Start ${esc(p.name)}"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg></button></div>
      <ul class="plan-ex">${(p.items || []).slice(0, 6).map(i => `<li>${esc(i.name)}${i.kind === 'cardio' ? (i.duration_min ? ' · ' + fmt(i.duration_min, 0) + ' min' : '') : ` · ${i.sets || '?'}×${i.reps || '?'}`}</li>`).join('')}${(p.items || []).length > 6 ? `<li>+${p.items.length - 6}</li>` : ''}</ul>
      ${(p.weekdays || []).length ? `<div class="plan-days">${WD1.map((d, i) => `<span class="${p.weekdays.includes(i+1) ? 'on' : ''}">${d}</span>`).join('')}</div>` : ''}
    </div>`;
  }).join('') + `<button class="add-dashed" data-newplan type="button">+ Ny plan</button>`;
}
function bindPlans(){
  const v = $('view');
  v.querySelectorAll('[data-newplan]').forEach(b => b.onclick = openNewPlanSheet);
  v.querySelectorAll('[data-play]').forEach(b => b.onclick = e => { e.stopPropagation(); startFromPlan(state.plans.find(p => p.id === b.dataset.play)); });
  v.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openPlanDetail(b.dataset.open));
}
function openNewPlanSheet(){
  const draft = planDraft();
  const s = openSheet({title: 'Ny plan', body: `
    ${draft ? `<div class="list" style="margin-bottom:.3rem"><button class="row" data-draft type="button"><span class="ic">${esc(draft.icon || '💪')}</span><span class="t"><b>Fortsæt kladde</b><small>${esc(draft.name || 'Uden navn')} · ${planSummary(draft)}</small></span><span class="chev">›</span></button></div>
    <div style="text-align:right;margin-bottom:.6rem"><button class="link-btn danger" data-deldraft type="button">Slet kladde</button></div>` : ''}
    <div class="list" style="margin-bottom:1rem"><button class="row" data-blank type="button"><span class="ic">✏️</span><span class="t"><b>Byg din egen</b><small>Vælg øvelser, sæt, reps og cardio</small></span><span class="chev">›</span></button></div>
    <div class="section-label">Start fra en skabelon</div>
    <div class="list">${TEMPLATES.map((t, i) => `<button class="row" data-tpl="${i}" type="button"><span class="ic ${t.items.every(x => x.min) ? 'cardio' : ''}">${t.icon}</span><span class="t"><b>${esc(t.name)}</b><small>${esc(t.items.map(x => x.n).join(', '))}</small></span><span class="chev">›</span></button>`).join('')}</div>
  `});
  if(draft){
    s.q('[data-draft]').onclick = () => { s.close(); openPlanEditor(draft); };
    s.q('[data-deldraft]').onclick = async () => { if(await confirmSheet('Slet kladde?', `"${draft.name || 'Uden navn'}" slettes.`, 'Slet', true)){ ls.del(DRAFT_KEY); s.close(); showToast('Kladden er slettet'); } };
  }
  s.q('[data-blank]').onclick = () => { s.close(); openPlanEditor(null); };
  s.qa('[data-tpl]').forEach(b => b.onclick = () => { s.close(); openPlanEditor(planFromTemplate(TEMPLATES[+b.dataset.tpl])); });
}
function planFromTemplate(t){
  const items = [];
  for(const x of t.items){
    const ex = D.byName.get(x.n.toLowerCase()); if(!ex) continue;
    items.push(ex.kind === 'cardio'
      ? {exercise_id: ex.id, name: ex.name, kind: 'cardio', duration_min: x.min || null, distance_km: x.km || null, note: ''}
      : {exercise_id: ex.id, name: ex.name, kind: 'strength', sets: x.s, reps: x.r, weight: null, rest: t.rest || state.settings.default_rest_sec, note: ''});
  }
  return {id: null, name: t.name, icon: t.icon, notes: t.notes || '', items, weekdays: []};
}
/* ---------- Slet (bruges både fra detalje-visning og redigering) ---------- */
async function deletePlan(p){
  if(!await confirmSheet('Slet plan?', `"${p.name}" slettes. Dine gennemførte træninger bevares i historikken.`, 'Slet', true)) return false;
  if(!await db(sb.from('workout_plans').delete().eq('id', p.id))) return false;
  state.plans = state.plans.filter(x => x.id !== p.id); saveCache(); derive(); render(); showToast('Planen er slettet');
  return true;
}
async function deleteSession(id){
  const s = D.sessionById.get(id); if(!s) return false;
  if(!await confirmSheet('Slet træning?', `"${s.name}" fra ${dayLabel(s.started_at).toLowerCase()} og alle dens sæt slettes permanent.`, 'Slet', true)) return false;
  const qi = state.queue.findIndex(q => q.session.id === id);
  if(qi >= 0){ const [q] = state.queue.splice(qi, 1); ls.set('traening-queue', state.queue); if(q.body) state.body = state.body.filter(b => b.id !== q.body.id); }
  else if(!await db(sb.from('workout_sessions').delete().eq('id', id))) return false;
  state.sessions = state.sessions.filter(x => x.id !== id); state.sets = state.sets.filter(x => x.session_id !== id);
  saveCache(); derive(); render(); showToast('Træningen er slettet');
  return true;
}
async function deleteOwnExercise(id){
  const used = (D.hist.get(id) || []).length;
  if(!await confirmSheet('Slet øvelse?', used ? 'Dine loggede sæt bevares i historikken under øvelsens navn.' : 'Øvelsen slettes.', 'Slet', true)) return false;
  if(!await db(sb.from('workout_exercises').delete().eq('id', id))) return false;
  state.exercises = state.exercises.filter(x => x.id !== id); state.sets.forEach(x => { if(x.exercise_id === id) x.exercise_id = null; }); saveCache(); derive();
  return true;
}

function openPlanDetail(id){
  const p = state.plans.find(x => x.id === id); if(!p) return;
  const sess = D.sessions.filter(s => s.plan_id === id);
  const s = openSheet({title: p.icon + ' ' + p.name, body: `
    ${p.notes ? `<p class="muted" style="margin:0 0 .9rem">${esc(p.notes)}</p>` : ''}
    <div class="list" style="margin-bottom:1rem">${(p.items || []).map(i => {
      const best = bestFor(exKeyOf(i.exercise_id, i.name));
      return `<button class="row" data-info="${esc(i.exercise_id || i.name)}" type="button">${exThumb(i.name, i.kind)}<span class="t"><b>${esc(i.name)}</b><small>${i.kind === 'cardio'
        ? [i.duration_min ? fmt(i.duration_min, 0) + ' min' : '', i.distance_km ? fmt(i.distance_km) + ' km' : ''].filter(Boolean).join(' · ') || 'Fri'
        : `${i.sets || '?'} × ${i.reps || '?'}${i.weight ? ' @ ' + fmt(i.weight) + ' kg' : ''} · pause ${fmtClock(i.rest || state.settings.default_rest_sec)}`}${i.note ? ' · ' + esc(i.note) : ''}</small></span>
        ${best.has && i.kind !== 'cardio' && best.weight ? `<span class="r">Max ${fmt(best.weight)} kg</span>` : '<span class="chev">ⓘ</span>'}</button>`; }).join('') || '<div class="row muted">Ingen øvelser</div>'}</div>
    <p class="muted">${sess.length ? `Gennemført ${sess.length} gang${sess.length === 1 ? '' : 'e'} · sidst ${dayLabel(sess[0].started_at).toLowerCase()}` : 'Ikke gennemført endnu'}${(p.weekdays || []).length ? ' · ' + p.weekdays.map(d => WD[d-1]).join(', ') : ''}</p>
    <div class="btns" style="margin-top:1rem"><button class="btn secondary" data-a="edit" type="button">Redigér</button><button class="btn secondary" data-a="dup" type="button">Kopiér</button></div>
    <div class="btns"><button class="btn danger" data-a="del" type="button">Slet plan</button></div>
  `, foot: `<button class="btn ${planIsCardio(p) ? 'cardio' : ''}" data-a="start" type="button">▶ Start træning</button>`});
  s.qa('[data-info]').forEach(b => b.onclick = () => openExerciseInfo(b.dataset.info));
  s.qa('[data-a]').forEach(b => b.onclick = async () => {
    const a = b.dataset.a;
    if(a === 'start'){ s.close(); startFromPlan(p); }
    else if(a === 'edit'){ s.close(); openPlanEditor(JSON.parse(JSON.stringify(p))); }
    else if(a === 'dup'){ s.close(); const c = JSON.parse(JSON.stringify(p)); c.id = null; c.name += ' (kopi)'; openPlanEditor(c); }
    else if(a === 'del'){ if(await deletePlan(p)) s.close(); }
  });
}

/* ---------- Plan-editor ---------- */
const DRAFT_KEY = 'traening-plan-kladde'; // en ny plan, der er lukket uden "Tilføj plan"
const planDraft = () => ls.get(DRAFT_KEY, null);
function openPlanEditor(plan){
  const p = plan || {id: null, name: '', icon: '💪', notes: '', items: [], weekdays: []};
  p.items = p.items || []; p.weekdays = p.weekdays || [];
  const isEdit = !!p.id;
  let persist = null; // eksisterende plan gemmes automatisk (sættes nedenfor)
  const s = openSheet({title: isEdit ? 'Redigér plan' : 'Ny plan', full: true, body: '<div id="peBody"></div>',
    foot: isEdit ? `<button class="btn danger" data-del type="button">Slet plan</button>` : `<button class="btn" data-save type="button">Tilføj plan</button>`,
    onClose: async () => { if(persist) await persist(); else closeDraft(); offerUndo(); }});
  const body = s.q('#peBody');
  const draw = () => {
    body.innerHTML = `
      <div class="field"><label>Navn</label><input id="peName" value="${esc(p.name)}" placeholder="Fx Overkrop, Mandagsløb …" maxlength="60" autocomplete="off"></div>
      <div class="field"><label>Ikon</label><div class="icon-pick">${PLAN_ICONS.map(i => `<button type="button" data-icon="${i}" class="${p.icon === i ? 'sel' : ''}">${i}</button>`).join('')}</div></div>
      <div class="field"><label>Faste dage (vises under "I dag")</label><div class="day-pick">${WD1.map((d, i) => `<button type="button" data-day="${i+1}" class="${p.weekdays.includes(i+1) ? 'on' : ''}">${d}</button>`).join('')}</div></div>
      <div class="section-label">Øvelser <span class="r muted">${p.items.length}</span></div>
      ${p.items.map((it, i) => planItemHtml(it, i, p.items.length)).join('')}
      <button class="add-dashed" data-add type="button">+ Tilføj øvelser</button>
      <div class="field"><label>Noter til planen</label><textarea id="peNotes" placeholder="Fx fokus, opvarmning, progression …">${esc(p.notes)}</textarea></div>
    `;
  };
  const sync = () => { const n = s.q('#peName'); if(n) p.name = n.value; const t = s.q('#peNotes'); if(t) p.notes = t.value; };
  let timer = null, deleted = false;
  // Ny plan: hver ændring gemmes som kladde på telefonen, indtil planen er tilføjet
  const untouched = JSON.stringify(p); let added = false;
  const saveDraft = () => { sync(); if(JSON.stringify(p) !== untouched) ls.set(DRAFT_KEY, p); };
  const closeDraft = () => {
    if(added) return;
    saveDraft();
    if(JSON.stringify(p) !== untouched) showToast('Planen er ikke tilføjet, men gemt som kladde', {action: 'Fortsæt', onAction: () => openPlanEditor(planDraft()), ms: 6000});
  };
  const schedule = () => { if(!isEdit) return saveDraft(); clearTimeout(timer); timer = setTimeout(() => persist(), 800); };
  const buildRow = () => {
    const orig = state.plans.find(x => x.id === p.id) || {};
    const kinds = new Set(p.items.map(i => i.kind));
    return {id: p.id || uuid(), name: p.name.trim() || orig.name || '', icon: p.icon, notes: p.notes.trim(), items: p.items, weekdays: p.weekdays,
      focus: kinds.size === 1 ? [...kinds][0] : 'mix',
      position: p.id ? orig.position ?? 0 : (Math.max(-1, ...state.plans.map(x => x.position)) + 1)};
  };
  let lastSaved = isEdit ? JSON.stringify(buildRow()) : null;
  // Luk = gem (fælles regel): ved luk vises "Gemt ✓ Fortryd", hvis planen er ændret, og Fortryd lægger den gamle version tilbage
  const firstSaved = lastSaved;
  const offerUndo = () => {
    if(!isEdit || deleted || lastSaved === firstSaved || !window.BronimoSheet) return;
    const orig = JSON.parse(firstSaved);
    BronimoSheet.saved(async () => {
      const back = await db(sb.from('workout_plans').upsert(orig).select().single()); if(!back) throw new Error('fejl');
      state.plans = state.plans.filter(x => x.id !== back.id).concat([back]); saveCache(); derive(); render();
    });
  };
  if(isEdit) persist = async () => {
    clearTimeout(timer);
    if(deleted) return;
    sync();
    const row = buildRow(), json = JSON.stringify(row);
    if(json === lastSaved || !row.name) return;
    lastSaved = json;
    const saved = await db(sb.from('workout_plans').upsert(row).select().single());
    if(!saved) return;
    state.plans = state.plans.filter(x => x.id !== saved.id).concat([saved]);
    saveCache(); derive(); render(); if(!s.closed) s.saved();
  };
  draw();
  body.addEventListener('input', e => {
    const el = e.target, i = el.dataset.i;
    schedule();
    if(i == null) return sync();
    const it = p.items[+i], f = el.dataset.f;
    if(f === 'note') it.note = el.value;
    else if(f === 'rest') it.rest = int(el.value);
    else it[f] = num(el.value);
  });
  body.addEventListener('change', e => { const el = e.target; if(el.dataset.f === 'rest') p.items[+el.dataset.i].rest = int(el.value); schedule(); });
  body.addEventListener('click', e => {
    const b = e.target.closest('button'); if(!b) return;
    sync();
    if(b.dataset.info) return openExerciseInfo(b.dataset.info);
    if(b.dataset.icon){ p.icon = b.dataset.icon; draw(); schedule(); }
    else if(b.dataset.day){ const d = +b.dataset.day; p.weekdays = p.weekdays.includes(d) ? p.weekdays.filter(x => x !== d) : [...p.weekdays, d].sort(); draw(); schedule(); }
    else if(b.hasAttribute('data-add')) pickExercises({multi: true, onPick: list => {
      for(const ex of list){
        const last = lastFor(exKeyOf(ex.id, ex.name));
        const work = last ? last.sets.filter(x => x.set_type !== 'warmup') : [];
        p.items.push(ex.kind === 'cardio'
          ? {exercise_id: ex.id, name: ex.name, kind: 'cardio', duration_min: work[0] && work[0].duration_sec ? Math.round(work[0].duration_sec/60) : 30, distance_km: work[0] ? num(work[0].distance_km) : null, note: ''}
          : {exercise_id: ex.id, name: ex.name, kind: 'strength', sets: work.length || 3, reps: work[0] ? work[0].reps : (ex.bodyweight ? 10 : 8), weight: work.length ? Math.max(...work.map(x => Number(x.weight_kg) || 0)) || null : null, rest: state.settings.default_rest_sec, note: ''});
      }
      draw(); schedule();
    }});
    else if(b.dataset.mv){ const i = +b.dataset.i, j = i + (+b.dataset.mv); if(j < 0 || j >= p.items.length) return; [p.items[i], p.items[j]] = [p.items[j], p.items[i]]; draw(); schedule(); }
    else if(b.dataset.swap != null){
      const it = p.items[+b.dataset.swap];
      openSwap({ref: exOfItem(it), skip: p.items, onPick: ex => { const i = p.items.indexOf(it); if(i < 0) return; p.items[i] = swappedItem(it, ex); draw(); schedule(); }});
    }
    else if(b.dataset.rm != null){ p.items.splice(+b.dataset.rm, 1); draw(); schedule(); }
  });
  if(isEdit){
    s.q('[data-del]').onclick = async () => { const orig = state.plans.find(x => x.id === p.id); if(orig && await deletePlan(orig)){ deleted = true; clearTimeout(timer); s.close(); } };
    return;
  }
  s.q('[data-save]').onclick = async () => {
    sync();
    const name = p.name.trim(); if(!name){ showToast('Giv planen et navn'); s.q('#peName').focus(); return; }
    const kinds = new Set(p.items.map(i => i.kind));
    const row = {id: p.id || uuid(), name, icon: p.icon, notes: p.notes.trim(), items: p.items, weekdays: p.weekdays,
      focus: kinds.size === 1 ? [...kinds][0] : 'mix',
      position: p.id ? (state.plans.find(x => x.id === p.id) || {}).position ?? 0 : (Math.max(-1, ...state.plans.map(x => x.position)) + 1)};
    const saved = await db(sb.from('workout_plans').upsert(row).select().single());
    if(!saved) return;
    state.plans = state.plans.filter(x => x.id !== saved.id).concat([saved]);
    added = true; ls.del(DRAFT_KEY);
    saveCache(); derive(); render(); s.close(); showToast('Planen er tilføjet');
  };
}
function planItemHtml(it, i, n){
  const ctrl = `<button class="mini" type="button" data-mv="-1" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Flyt op">↑</button><button class="mini" type="button" data-mv="1" data-i="${i}" ${i === n-1 ? 'disabled' : ''} aria-label="Flyt ned">↓</button><button class="mini" type="button" data-rm="${i}" aria-label="Fjern">✕</button>`;
  if(it.kind === 'cardio') return `<div class="pe-item"><div class="pe-top"><button class="thumb-btn" type="button" data-info="${esc(it.exercise_id || it.name)}" aria-label="Sådan gør du">${exThumb(it.name, 'cardio', 36)}</button><b>${esc(it.name)}</b>${ctrl}</div>
    <div class="pe-grid" style="grid-template-columns:1fr 1fr">
      <div><label>Minutter</label><input inputmode="decimal" data-i="${i}" data-f="duration_min" value="${inputNum(it.duration_min)}" placeholder="–"></div>
      <div><label>Distance km</label><input inputmode="decimal" data-i="${i}" data-f="distance_km" value="${inputNum(it.distance_km)}" placeholder="–"></div></div>
    <div class="pe-last"><input class="pe-note" data-i="${i}" data-f="note" value="${esc(it.note)}" placeholder="Note, fx intervaller eller zone 2"><button class="swap-btn" type="button" data-swap="${i}" aria-label="Byt ${esc(it.name)}">⇄ Byt</button></div></div>`;
  const rests = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
  const r = it.rest ?? state.settings.default_rest_sec;
  if(!rests.includes(r)) rests.push(r);
  return `<div class="pe-item"><div class="pe-top"><button class="thumb-btn" type="button" data-info="${esc(it.exercise_id || it.name)}" aria-label="Sådan gør du">${exThumb(it.name, 'strength', 36)}</button><b>${esc(it.name)}</b>${ctrl}</div>
    <div class="pe-grid">
      <div><label>Sæt</label><input inputmode="numeric" data-i="${i}" data-f="sets" value="${inputNum(it.sets)}" placeholder="3"></div>
      <div><label>Reps</label><input inputmode="numeric" data-i="${i}" data-f="reps" value="${inputNum(it.reps)}" placeholder="8"></div>
      <div><label>Kg</label><input inputmode="decimal" data-i="${i}" data-f="weight" value="${inputNum(it.weight)}" placeholder="–"></div>
      <div><label>Pause</label><select data-i="${i}" data-f="rest">${rests.sort((a, b) => a - b).map(x => `<option value="${x}" ${x === r ? 'selected' : ''}>${x ? fmtClock(x) : 'Ingen'}</option>`).join('')}</select></div></div>
    <div class="pe-last"><input class="pe-note" data-i="${i}" data-f="note" value="${esc(it.note)}" placeholder="Note, fx tempo eller greb"><button class="swap-btn" type="button" data-swap="${i}" aria-label="Byt ${esc(it.name)}">⇄ Byt</button></div></div>`;
}

/* ---------- Øvelsesvælger ---------- */
function pickExercises({multi = true, kind = null, title = 'Vælg øvelser', onPick}){
  const sel = new Map();
  let filter = 'Alle', query = '', showHidden = false;
  const recentKeys = [];
  for(const sess of D.sessions.slice(0, 40)) for(const st of D.setsBySession.get(sess.id) || []) if(st.exercise_id && !recentKeys.includes(st.exercise_id)) recentKeys.push(st.exercise_id);
  const chips = kind === 'cardio' ? [] : ['Alle', ...(recentKeys.length ? ['Seneste'] : []), ...MUSCLES];
  const s = openSheet({title, full: true, body: `
    <input class="search" id="pxSearch" placeholder="Søg øvelse …" autocomplete="off" type="search">
    ${chips.length ? `<div class="chips" id="pxChips"></div>` : ''}
    <div id="pxList" style="margin-top:${chips.length ? 0 : '.8rem'}"></div>`,
    foot: `<button class="btn secondary" data-new type="button">+ Ny øvelse</button>${multi ? '<button class="btn" data-done type="button" disabled>Tilføj</button>' : ''}`});
  const draw = () => {
    if(chips.length) s.q('#pxChips').innerHTML = chips.map(c => `<button class="chip ${c === filter ? 'on' : ''}" data-chip="${c}" type="button">${c}</button>`).join('');
    const q = query.toLowerCase().trim();
    const hidden = hiddenSet();
    let list = state.exercises.filter(e => !e.archived && (!kind || e.kind === kind));
    const hiddenHere = list.filter(e => hidden.has(e.id) && !sel.has(e.id)).length;
    if(!showHidden && !q) list = list.filter(e => !hidden.has(e.id) || sel.has(e.id)); // søgning finder også skjulte
    if(q) list = list.filter(e => (e.name + ' ' + e.muscle + ' ' + e.equipment).toLowerCase().includes(q));
    else if(filter === 'Seneste') list = recentKeys.map(id => D.exById.get(id)).filter(e => e && list.includes(e));
    else if(filter !== 'Alle') list = list.filter(e => e.muscle === filter);
    const groups = new Map();
    if(filter === 'Seneste' && !q) groups.set('Senest brugt', list);
    else for(const e of list.sort((a, b) => a.name.localeCompare(b.name, 'da'))){ const g = e.muscle || 'Andet'; if(!groups.has(g)) groups.set(g, []); groups.get(g).push(e); }
    const order = [...MUSCLES, 'Andet', 'Senest brugt'];
    const html = [...groups.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([g, arr]) => `<div class="pick-head">${esc(g)}</div>` + arr.map(e => `
      <button class="row pick-row ${sel.has(e.id) ? 'sel' : ''}" data-ex="${e.id}" type="button" style="min-height:54px">
        ${multi ? `<span class="box">${sel.has(e.id) ? '✓' : ''}</span>` : ''}
        ${exThumb(e.name, e.kind, 44)}
        <span class="t"><b>${esc(e.name)}</b><small>${esc([e.equipment, e.user_id ? 'Egen' : '', hidden.has(e.id) ? 'Skjult' : '', (D.hist.get(e.id) || []).length ? D.hist.get(e.id).length + '×' : ''].filter(Boolean).join(' · '))}</small></span>
        <span class="info-btn" data-info="${e.id}" role="button" aria-label="Sådan gør du">ⓘ</span>
      </button>`).join('')).join('');
    s.q('#pxList').innerHTML = (html ? `<div class="list">${html}</div>` : `<div class="empty" style="padding-top:1.5rem"><p>Ingen øvelser fundet.</p>${query ? `<button class="btn small" data-newq type="button">Opret "${esc(query)}"</button>` : ''}</div>`)
      + (!q && hiddenHere ? `<div style="text-align:center;margin:.8rem 0"><button class="link-btn" data-showhidden type="button">${showHidden ? 'Skjul' : 'Vis'} ${hiddenHere} skjulte øvelse${hiddenHere === 1 ? '' : 'r'}</button></div>` : '');
    if(multi){ const d = s.q('[data-done]'); d.disabled = !sel.size; d.textContent = sel.size ? `Tilføj (${sel.size})` : 'Tilføj'; }
  };
  draw();
  const search = s.q('#pxSearch');
  search.addEventListener('input', () => { query = search.value; draw(); });
  s.body.addEventListener('click', e => {
    const c = e.target.closest('[data-chip]'); if(c){ filter = c.dataset.chip; query = ''; search.value = ''; draw(); return; }
    if(e.target.closest('[data-newq]')) return createNew(query);
    if(e.target.closest('[data-showhidden]')){ showHidden = !showHidden; return draw(); }
    const inf = e.target.closest('[data-info]'); if(inf){ e.stopPropagation(); return openExerciseInfo(inf.dataset.info, draw); }
    const r = e.target.closest('[data-ex]'); if(!r) return;
    const ex = D.exById.get(r.dataset.ex);
    if(!multi){ s.close(); onPick([ex]); return; }
    sel.has(ex.id) ? sel.delete(ex.id) : sel.set(ex.id, ex); draw();
  });
  const createNew = name => openExerciseEditor({name: name || '', kind: kind || 'strength'}, ex => {
    if(!multi){ s.close(); onPick([ex]); return; }
    sel.set(ex.id, ex); query = ''; search.value = ''; filter = 'Alle'; draw();
  });
  s.q('[data-new]').onclick = () => createNew(query);
  if(multi) s.q('[data-done]').onclick = () => { const list = [...sel.values()]; s.close(); onPick(list); };
}
function openExerciseEditor(ex, onSaved){
  const e = Object.assign({id: null, name: '', kind: 'strength', muscle: '', equipment: '', bodyweight: false, notes: ''}, ex);
  if(!e.muscle) e.muscle = e.kind === 'cardio' ? 'Kondition' : 'Bryst';
  const isEdit = !!e.id;
  let persist = null, savedOnce = null;
  const s = openSheet({title: isEdit ? 'Redigér øvelse' : 'Ny øvelse', onClose: async () => { if(persist) await persist(); if(savedOnce && onSaved) onSaved(savedOnce); offerUndo(); }, body: `
    <div class="field"><label>Navn</label><input id="exName" value="${esc(e.name)}" maxlength="60" placeholder="Fx Pec deck" autocomplete="off"></div>
    <div class="seg" id="exKind"><button type="button" data-k="strength" class="${e.kind === 'strength' ? 'on' : ''}">🏋️ Styrke</button><button type="button" data-k="cardio" class="${e.kind === 'cardio' ? 'on' : ''}">🏃 Cardio</button></div>
    <div class="two"><div class="field"><label>Muskelgruppe</label><select id="exMuscle">${MUSCLES.map(m => `<option ${m === e.muscle ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
    <div class="field"><label>Udstyr</label><input id="exEquip" value="${esc(e.equipment)}" placeholder="Fx Maskine" list="equipList"></div></div>
    <datalist id="equipList">${['Vægtstang','Håndvægte','Maskine','Kabel','Kettlebell','Kropsvægt','Medicinbold','Elastik','Løb','Cykel','Romaskine','Svømning'].map(x => `<option value="${x}">`).join('')}</datalist>
    <label class="toggle-row"><span>Kropsvægtsøvelse<small>Vægt er valgfri (ekstra kg)</small></span><span class="switch"><input type="checkbox" id="exBw" ${e.bodyweight ? 'checked' : ''}><span></span></span></label>
    <div class="field"><label>Noter</label><textarea id="exNotes" placeholder="Fx sædehøjde 4, greb …">${esc(e.notes)}</textarea></div>
  `, foot: isEdit ? (e.user_id ? `<button class="btn danger" data-del type="button">Slet øvelse</button>` : '') : `<button class="btn" data-save type="button">Tilføj øvelse</button>`});
  const buildRow = () => ({id: e.id || uuid(), name: s.q('#exName').value.trim(), kind: e.kind, muscle: s.q('#exMuscle').value, equipment: s.q('#exEquip').value.trim(), bodyweight: s.q('#exBw').checked, notes: s.q('#exNotes').value.trim()});
  let timer = null, deleted = false, lastSaved = isEdit ? JSON.stringify(buildRow()) : null;
  const firstSaved = lastSaved;
  const offerUndo = () => {
    if(!isEdit || deleted || lastSaved === firstSaved || !window.BronimoSheet) return;
    const orig = {...JSON.parse(firstSaved), name: e.name};
    BronimoSheet.saved(async () => {
      const back = await db(sb.from('workout_exercises').upsert(orig).select().single()); if(!back) throw new Error('fejl');
      state.exercises = state.exercises.filter(x => x.id !== back.id).concat([back]); saveCache(); derive(); render();
    });
  };
  const schedule = () => { if(!isEdit) return; clearTimeout(timer); timer = setTimeout(() => persist(), 800); };
  if(isEdit){
    persist = async () => {
      clearTimeout(timer);
      if(deleted) return;
      const row = buildRow(); if(!row.name) row.name = e.name;
      const json = JSON.stringify(row); if(json === lastSaved) return;
      lastSaved = json;
      const saved = await db(sb.from('workout_exercises').upsert(row).select().single());
      if(!saved) return;
      state.exercises = state.exercises.filter(x => x.id !== saved.id).concat([saved]);
      saveCache(); derive(); savedOnce = saved; if(!s.closed) s.saved();
    };
    s.body.addEventListener('input', schedule);
    s.body.addEventListener('change', schedule);
    if(s.q('[data-del]')) s.q('[data-del]').onclick = async () => { if(await deleteOwnExercise(e.id)){ deleted = true; savedOnce = null; clearTimeout(timer); s.close(); } };
  }
  s.qa('#exKind button').forEach(b => b.onclick = () => {
    e.kind = b.dataset.k; s.qa('#exKind button').forEach(x => x.classList.toggle('on', x === b));
    if(e.kind === 'cardio') s.q('#exMuscle').value = 'Kondition';
    schedule();
  });
  setTimeout(() => !e.name && s.q('#exName').focus(), 300);
  if(isEdit) return;
  s.q('[data-save]').onclick = async () => {
    const name = s.q('#exName').value.trim(); if(!name){ showToast('Skriv et navn'); return; }
    const row = {id: e.id || uuid(), name, kind: e.kind, muscle: s.q('#exMuscle').value, equipment: s.q('#exEquip').value.trim(), bodyweight: s.q('#exBw').checked, notes: s.q('#exNotes').value.trim()};
    const saved = await db(sb.from('workout_exercises').upsert(row).select().single());
    if(!saved) return;
    state.exercises = state.exercises.filter(x => x.id !== saved.id).concat([saved]);
    saveCache(); derive(); s.close(); onSaved && onSaved(saved);
  };
}

/* =========================================================
   Aktiv træning
   ========================================================= */
function saveActive(){ ls.set('traening-active', state.active); }
function newStrengthSet(weight, reps, type = 'normal'){ return {id: uuid(), type, weight: inputNum(weight), reps: inputNum(reps), done: false, pr: false}; }
function newCardioSet(dur, dist){ return {id: uuid(), type: 'normal', dur: durInput(dur), dist: inputNum(dist), hr: '', kcal: '', done: false, pr: false, sw: null, swAcc: 0}; }
function makeEntry(ex, item){
  item = item || {};
  const key = exKeyOf(ex.id, ex.name);
  const last = lastFor(key);
  const work = last ? last.sets.filter(s => s.set_type !== 'warmup') : [];
  const e = {key: uuid(), exercise_id: ex.id || null, name: ex.name, kind: ex.kind || 'strength', muscle: ex.muscle || '', equipment: ex.equipment || '', bodyweight: !!ex.bodyweight,
    rest: item.rest ?? (ex.kind === 'cardio' ? 0 : state.settings.default_rest_sec), note: item.note || '', target: {reps: item.reps || null, sets: item.sets || null}, sets: []};
  if(e.kind === 'cardio'){
    e.sets.push(newCardioSet(item.duration_min ? item.duration_min * 60 : null, item.distance_km ?? null));
  } else {
    const n = item.sets || work.length || 3;
    for(let i = 0; i < n; i++){
      const lw = work[i] || work[work.length - 1];
      const w = lw && lw.weight_kg != null ? Number(lw.weight_kg) : (item.weight ?? null);
      const r = item.reps ?? (lw ? lw.reps : null);
      e.sets.push(newStrengthSet(w, r));
    }
  }
  return e;
}
function startWorkout({name, icon, entries, plan_id = null}, pickNow = false){
  if(state.active){ showToast('Du har allerede en træning i gang'); return openWorkout(); }
  state.active = {id: uuid(), plan_id, name, icon: icon || '💪', started_at: Date.now(), notes: '', ex: entries, rest: null};
  saveActive(); openWorkout();
  if(pickNow) setTimeout(() => addExercisesToWorkout(), 250);
}
function startFromPlan(p){
  if(!p) return;
  const entries = (p.items || []).map(it => makeEntry(D.exById.get(it.exercise_id) || {id: it.exercise_id, name: it.name, kind: it.kind}, it));
  startWorkout({name: p.name, icon: p.icon, entries, plan_id: p.id}, !entries.length);
}
function itemsFromSession(id){
  const sets = D.setsBySession.get(id) || [];
  const groups = [];
  for(const st of sets){ let g = groups[groups.length - 1]; if(!g || g.order !== st.ex_order){ g = {order: st.ex_order, sets: []}; groups.push(g); } g.sets.push(st); }
  return groups.map(g => {
    const f = g.sets[0], work = g.sets.filter(x => x.set_type !== 'warmup');
    const ex = (f.exercise_id && D.exById.get(f.exercise_id)) || {id: f.exercise_id, name: f.exercise_name, kind: f.kind};
    return {ex, item: f.kind === 'cardio'
      ? {exercise_id: ex.id, name: ex.name, kind: 'cardio', duration_min: f.duration_sec ? Math.round(f.duration_sec/60) : null, distance_km: f.distance_km != null ? Number(f.distance_km) : null, note: ''}
      : {exercise_id: ex.id, name: ex.name, kind: 'strength', sets: work.length || g.sets.length, reps: (work[0] || f).reps, weight: Math.max(0, ...work.map(x => Number(x.weight_kg) || 0)) || null, rest: state.settings.default_rest_sec, note: ''}};
  });
}
function repeatSession(id){
  const s = D.sessionById.get(id); if(!s) return;
  const list = itemsFromSession(id);
  startWorkout({name: s.name, icon: s.icon, plan_id: s.plan_id && state.plans.some(p => p.id === s.plan_id) ? s.plan_id : null, entries: list.map(x => makeEntry(x.ex, {sets: x.item.sets, reps: x.item.reps, duration_min: x.item.duration_min, distance_km: x.item.distance_km}))});
}
function addExercisesToWorkout(){
  pickExercises({multi: true, onPick: list => {
    if(!state.active) return;
    for(const ex of list) state.active.ex.push(makeEntry(ex, {}));
    saveActive(); renderWorkout();
    setTimeout(() => { const b = $('wkBody'); b.scrollTo({top: b.scrollHeight, behavior: 'smooth'}); }, 50);
  }});
}

/* ---------- Visning af aktiv træning ---------- */
let wakeLock = null;
async function keepAwake(){ try{ if('wakeLock' in navigator && (!wakeLock || wakeLock.released)) wakeLock = await navigator.wakeLock.request('screen'); }catch{} }
function openWorkout(){
  if(!state.active) return;
  $('workout').classList.remove('hidden'); document.body.style.overflow = 'hidden';
  renderWorkout(); keepAwake(); tick();
}
function minimizeWorkout(){
  $('workout').classList.add('hidden'); document.body.style.overflow = '';
  if(wakeLock){ wakeLock.release().catch(() => {}); wakeLock = null; }
  render();
}
$('wkMin').addEventListener('click', minimizeWorkout);
$('activeBar').addEventListener('click', openWorkout);
$('wkFinish').addEventListener('click', openFinishSheet);
function renderActiveBar(){
  const a = state.active, bar = $('activeBar');
  bar.classList.toggle('hidden', !a);
  if(!a) return;
  $('abName').textContent = (a.icon || '') + ' ' + a.name;
  const tot = a.ex.reduce((n, e) => n + e.sets.length, 0), done = a.ex.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0);
  $('abMeta').textContent = `Træning i gang · ${done}/${tot} sæt — tryk for at fortsætte`;
}
function prevLabel(e, j){
  const last = lastFor(e.exercise_id || exKeyOf(null, e.name), state.active.id);
  if(!last) return null;
  const work = last.sets.filter(s => s.set_type !== 'warmup');
  const curType = e.sets[j].type;
  if(curType === 'warmup'){ const w = last.sets.filter(s => s.set_type === 'warmup'); const k = e.sets.slice(0, j).filter(s => s.type === 'warmup').length; return w[k] || null; }
  const k = e.sets.slice(0, j).filter(s => s.type !== 'warmup').length;
  return work[k] || null;
}
function suggestion(e){
  if(e.kind === 'cardio' || !e.target.reps) return null;
  const last = lastFor(exKeyOf(e.exercise_id, e.name), state.active.id); if(!last) return null;
  const work = last.sets.filter(s => s.set_type === 'normal'); if(!work.length) return null;
  const maxW = Math.max(...work.map(s => Number(s.weight_kg) || 0)); if(!maxW) return null;
  if(!work.every(s => (s.reps || 0) >= e.target.reps)) return null;
  const inc = /håndvægt|kettlebell/i.test(e.equipment) ? 2 : maxW >= 60 && /vægtstang/i.test(e.equipment) && /dødløft|squat|benpres/i.test(e.name) ? 5 : 2.5;
  const sug = maxW + inc;
  if(!e.sets.some(s => !s.done && s.type === 'normal' && (num(s.weight) || 0) < sug)) return null;
  return sug;
}
function renderWorkout(){
  const a = state.active; if(!a) return;
  $('wkName').textContent = (a.icon || '') + ' ' + a.name;
  const body = $('wkBody');
  const scroll = body.scrollTop;
  body.innerHTML = a.ex.map((e, i) => exHtml(e, i)).join('') + `
    <button class="wk-add" id="wkAddEx" type="button">+ Tilføj øvelse</button>
    <div class="section-label">Noter</div>
    <textarea class="wk-notes" id="wkNotes" placeholder="Hvordan gik det? Søvn, smerter, form …">${esc(a.notes)}</textarea>
    <div style="text-align:center;margin-top:1rem"><button class="link-btn danger" id="wkDiscard" type="button">Kassér træning</button></div>`;
  body.scrollTop = scroll;
  updateProgress(); renderRest();
}
function updateProgress(){
  const a = state.active; if(!a) return;
  const tot = a.ex.reduce((n, e) => n + e.sets.length, 0), done = a.ex.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0);
  $('wkProg').style.width = tot ? (done / tot * 100) + '%' : '0';
}
function exHtml(e, i){
  const complete = e.sets.length && e.sets.every(s => s.done);
  const last = lastFor(e.exercise_id || exKeyOf(null, e.name), state.active.id);
  const meta = [];
  if(e.kind === 'cardio'){
    if(last){ const s = last.sets[0]; meta.push('Sidst: ' + [s.duration_sec ? fmtDur(s.duration_sec) : '', s.distance_km ? fmt(s.distance_km, 2) + ' km' : '', s.distance_km && s.duration_sec ? fmtPace(paceOf(s.duration_sec, s.distance_km)) : ''].filter(Boolean).join(' · ')); }
  } else {
    if(e.target.sets && e.target.reps) meta.push(`Mål ${e.target.sets}×${e.target.reps}`);
    if(e.rest) meta.push('Pause ' + fmtClock(e.rest));
    const b = bestFor(exKeyOf(e.exercise_id, e.name), state.active.id);
    if(b.has && b.weight) meta.push(`Rekord ${fmt(b.weight)} kg`);
  }
  const sug = suggestion(e);
  let rows = '';
  if(e.kind === 'cardio'){
    rows = e.sets.map((s, j) => {
      const dur = s.sw ? (s.swAcc + (Date.now() - s.sw)/1000) : (parseDur(s.dur) || 0);
      const p = paceOf(dur, num(s.dist));
      return `<div class="cset ${s.done ? 'done' : ''}" data-i="${i}" data-j="${j}">
        <div class="cgrid">
          <div><label>Tid (min)</label><input inputmode="decimal" data-f="dur" value="${esc(s.sw ? fmtClock(dur) : s.dur)}" placeholder="30" ${s.sw ? 'readonly' : ''} data-live="${s.sw ? 'sw' : ''}"></div>
          <div><label>Km</label><input inputmode="decimal" data-f="dist" value="${esc(s.dist)}" placeholder="–"></div>
          <div><label>Puls</label><input inputmode="numeric" data-f="hr" value="${esc(s.hr)}" placeholder="–"></div>
          <div><label>Kcal</label><input inputmode="numeric" data-f="kcal" value="${esc(s.kcal)}" placeholder="–"></div>
        </div>
        <div class="crow">
          <button class="sw ${s.sw ? 'run' : ''}" data-act="sw" type="button">${s.sw ? '⏸ Stop' : (dur ? '▶ Fortsæt' : '▶ Stopur')}</button>
          <span class="pace" data-pace>${p ? `Tempo <b>${fmtPace(p)}</b> · ${fmt(num(s.dist) / (dur/3600), 1)} km/t` : (e.sets.length > 1 ? `Runde ${j+1}` : '')}</span>
          ${s.pr ? '<span class="tag pr">🏆 PR</span>' : ''}
          <button class="chk" data-act="chk" type="button" aria-label="Færdig"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17 19 7"/></svg></button>
        </div></div>`;
    }).join('');
  } else {
    let n = 0;
    rows = `<div class="set-h"><span>Sæt</span><span>Forrige</span><span>${e.bodyweight ? '+kg' : 'kg'}</span><span>Reps</span><span></span></div>` + e.sets.map((s, j) => {
      if(s.type !== 'warmup') n++;
      const pv = prevLabel(e, j);
      const label = s.type === 'normal' ? n : SET_TYPES[s.type];
      return `<div class="set ${s.done ? 'done' : ''}" data-i="${i}" data-j="${j}">
        <button class="no ${s.type === 'warmup' ? 'w' : s.type === 'drop' ? 'd' : s.type === 'failure' ? 'f' : ''}" data-act="type" type="button" aria-label="${SET_TYPE_NAMES[s.type]} — tryk for at skifte">${label}</button>
        <span class="prev">${s.pr ? '<span class="pr">🏆 PR</span>' : pv ? `${pv.weight_kg != null && Number(pv.weight_kg) ? fmt(pv.weight_kg) + ' × ' : ''}${pv.reps ?? '–'}` : '–'}</span>
        <input inputmode="decimal" data-f="weight" value="${esc(s.weight)}" placeholder="${e.bodyweight ? '0' : 'kg'}" enterkeyhint="next">
        <input inputmode="numeric" data-f="reps" value="${esc(s.reps)}" placeholder="${e.target.reps || 'reps'}" enterkeyhint="done">
        <button class="chk" data-act="chk" type="button" aria-label="Sæt færdigt"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17 19 7"/></svg></button>
      </div>`;
    }).join('');
  }
  return `<div class="ex ${complete ? 'complete' : ''}" data-i="${i}">
    <div class="ex-head"><button class="thumb-btn" data-act="info" type="button" aria-label="Sådan gør du">${exThumb(e.name, e.kind, 46)}</button><div class="t" data-act="info"><b>${esc(e.name)}</b>${meta.length ? `<small>${esc(meta.join(' · '))}</small>` : ''}</div>
      <button class="swap-btn" data-act="swap" type="button" aria-label="Byt ${esc(e.name)}">⇄<span> Byt</span></button><button class="mini" data-act="menu" type="button" aria-label="Flere valg">⋯</button></div>
    ${e.note ? `<div class="ex-note">📝 ${esc(e.note)}</div>` : ''}
    ${sug ? `<button class="suggest-chip" data-act="sug" data-w="${sug}" type="button">↑ Prøv ${fmt(sug)} kg i dag</button>` : ''}
    ${rows}
    <div class="ex-foot"><button data-act="add" type="button">+ ${e.kind === 'cardio' ? 'Runde' : 'Sæt'}</button>${e.kind !== 'cardio' ? `<button class="ghost" data-act="warm" type="button">+ Opvarmning</button>` : ''}</div>
  </div>`;
}

/* ---------- Hændelser i aktiv træning ---------- */
const wkBody = $('wkBody');
wkBody.addEventListener('input', e => {
  const el = e.target, a = state.active; if(!a) return;
  if(el.id === 'wkNotes'){ a.notes = el.value; saveActive(); return; }
  const row = el.closest('[data-j]'); if(!row) return;
  const s = a.ex[+row.dataset.i].sets[+row.dataset.j];
  s[el.dataset.f] = el.value;
  saveActive();
  if(row.classList.contains('cset')) updatePace(row, s);
});
wkBody.addEventListener('focusin', e => { if(e.target.matches('.set input, .cgrid input')) setTimeout(() => e.target.select && e.target.select(), 0); });
wkBody.addEventListener('keydown', e => {
  if(e.key !== 'Enter' || !e.target.matches('.set input')) return;
  e.preventDefault();
  const inputs = [...wkBody.querySelectorAll('.set:not(.done) input')];
  const k = inputs.indexOf(e.target);
  if(e.target.dataset.f === 'reps'){ e.target.blur(); e.target.closest('.set').querySelector('[data-act="chk"]').click(); }
  else if(inputs[k+1]) inputs[k+1].focus();
});
function updatePace(row, s){
  const dur = s.sw ? (s.swAcc + (Date.now() - s.sw)/1000) : (parseDur(s.dur) || 0), d = num(s.dist), p = paceOf(dur, d);
  const el = row.querySelector('[data-pace]'); if(el) el.innerHTML = p ? `Tempo <b>${fmtPace(p)}</b> · ${fmt(d / (dur/3600), 1)} km/t` : '';
}
wkBody.addEventListener('click', async e => {
  const a = state.active; if(!a) return;
  if(e.target.closest('#wkAddEx')) return addExercisesToWorkout();
  if(e.target.closest('#wkDiscard')){
    if(await confirmSheet('Kassér træningen?', 'Alt du har logget i denne træning slettes.', 'Kassér', true)) endWorkout();
    return;
  }
  const b = e.target.closest('[data-act]'); if(!b) return;
  const exEl = b.closest('[data-i]'), i = +exEl.dataset.i, ent = a.ex[i];
  const row = b.closest('[data-j]'), j = row ? +row.dataset.j : null, s = row ? ent.sets[j] : null;
  const act = b.dataset.act;
  unlockAudio();
  if(act === 'chk') return toggleSet(i, j);
  if(act === 'type'){ const order = ['normal', 'warmup', 'drop', 'failure']; s.type = order[(order.indexOf(s.type) + 1) % order.length]; showToast(SET_TYPE_NAMES[s.type], {ms: 1200}); }
  else if(act === 'add'){
    const l = ent.sets[ent.sets.length - 1];
    if(ent.kind === 'cardio') ent.sets.push(newCardioSet(l ? parseDur(l.dur) : null, l ? num(l.dist) : null));
    else ent.sets.push(newStrengthSet(l ? num(l.weight) : null, l ? num(l.reps) : null, l && l.type === 'warmup' ? 'normal' : (l ? l.type : 'normal')));
  }
  else if(act === 'warm'){
    const w = num((ent.sets.find(x => x.type !== 'warmup') || {}).weight);
    ent.sets.splice(ent.sets.filter(x => x.type === 'warmup').length, 0, newStrengthSet(w ? Math.round(w * .5 / 2.5) * 2.5 : null, 10, 'warmup'));
  }
  else if(act === 'sug'){ const w = +b.dataset.w; ent.sets.forEach(x => { if(!x.done && x.type === 'normal') x.weight = inputNum(w); }); showToast(`Vægten er sat til ${fmt(w)} kg — god fornøjelse!`); }
  else if(act === 'sw'){
    if(s.sw){ s.swAcc += (Date.now() - s.sw)/1000; s.sw = null; s.dur = durInput(Math.round(s.swAcc)); }
    else { s.swAcc = parseDur(s.dur) || 0; s.sw = Date.now(); s.done = false; keepAwake(); }
  }
  else if(act === 'swap') return swapInWorkout(ent);
  else if(act === 'menu') return openExerciseMenu(i);
  else if(act === 'info') return openExerciseInfo(ent.exercise_id ? (D.exById.get(ent.exercise_id) || {id: ent.exercise_id, name: ent.name, kind: ent.kind}) : {name: ent.name, kind: ent.kind, muscle: ent.muscle, equipment: ent.equipment});
  saveActive(); renderWorkout();
});
function toggleSet(i, j){
  const a = state.active, ent = a.ex[i], s = ent.sets[j];
  if(s.done){ s.done = false; s.pr = false; s.done_at = null; saveActive(); renderWorkout(); return; }
  if(ent.kind === 'cardio'){
    if(s.sw){ s.swAcc += (Date.now() - s.sw)/1000; s.sw = null; s.dur = durInput(Math.round(s.swAcc)); }
    if(!parseDur(s.dur) && !num(s.dist)){ showToast('Skriv tid eller distance først'); return; }
  } else {
    if(!int(s.reps)){ const inp = wkBody.querySelector(`.set[data-i="${i}"][data-j="${j}"] input[data-f="reps"]`); showToast('Skriv antal reps'); inp && inp.focus(); return; }
  }
  s.done = true; s.done_at = new Date().toISOString();
  vibrate(15);
  checkPR(ent, s);
  if(ent.kind !== 'cardio' && ent.rest > 0 && !(j === ent.sets.length - 1 && i === a.ex.length - 1)) startRest(ent.rest);
  saveActive(); renderWorkout();
  if(ent.sets.every(x => x.done)){
    const next = wkBody.querySelector(`.ex[data-i="${i+1}"]`);
    if(next) setTimeout(() => next.scrollIntoView({behavior: 'smooth', block: 'start'}), 250);
  }
}
function checkPR(ent, s){
  if(s.type === 'warmup') return;
  const key = exKeyOf(ent.exercise_id, ent.name);
  const b = bestFor(key, state.active.id);
  if(!b.has) return; // første gang: ingen rekord at slå
  const others = ent.sets.filter(x => x !== s && x.done && x.type !== 'warmup');
  let msg = null;
  if(ent.kind === 'cardio'){
    const d = num(s.dist) || 0, dur = parseDur(s.dur) || 0, p = d >= 1 ? paceOf(dur, d) : null;
    const maxD = Math.max(b.distance, ...others.map(x => num(x.dist) || 0));
    if(d > maxD && b.distance > 0) msg = `Længste distance: ${fmt(d, 2)} km`;
    else if(p && b.pace && p < b.pace - 0.5) msg = `Hurtigste tempo: ${fmtPace(p)}`;
  } else {
    const w = num(s.weight) || 0, r = int(s.reps) || 0, e1 = e1rm(w, r);
    const best1 = Math.max(b.e1rm, ...others.map(x => e1rm(num(x.weight) || 0, int(x.reps) || 0)));
    const bestW = Math.max(b.weight, ...others.map(x => num(x.weight) || 0));
    const bestR = Math.max(b.reps, ...others.map(x => int(x.reps) || 0));
    if(w > 0 && w > bestW) msg = `${fmt(w)} kg × ${r} — tungeste nogensinde`;
    else if(w > 0 && e1 > best1 + 0.05) msg = `${fmt(w)} kg × ${r} (est. 1RM ${fmt(e1, 1)} kg)`;
    else if(!w && !b.weight && r > bestR) msg = `${r} reps — flest nogensinde`;
  }
  if(msg){ s.pr = true; vibrate([40, 60, 40, 60, 120]); beep(true); showToast(`🏆 Ny rekord i ${ent.name}: ${msg}`, {ms: 4500, top: true}); }
}
function openExerciseMenu(i){
  const a = state.active, ent = a.ex[i];
  const rests = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
  const s = openSheet({title: ent.name, body: `
    <div class="field"><label>Note til øvelsen</label><input id="emNote" value="${esc(ent.note)}" placeholder="Fx sædehøjde, greb …"></div>
    ${ent.kind !== 'cardio' ? `<div class="field"><label>Pause efter hvert sæt</label><select id="emRest">${rests.map(x => `<option value="${x}" ${x === ent.rest ? 'selected' : ''}>${x ? fmtClock(x) : 'Ingen pause-timer'}</option>`).join('')}</select></div>` : ''}
    <div class="list" style="margin-bottom:1rem">
      <button class="row" data-m="up" type="button" ${i === 0 ? 'disabled' : ''}><span class="ic">↑</span><span class="t"><b>Flyt op</b></span></button>
      <button class="row" data-m="down" type="button" ${i === a.ex.length - 1 ? 'disabled' : ''}><span class="ic">↓</span><span class="t"><b>Flyt ned</b></span></button>
      <button class="row" data-m="info" type="button"><span class="ic">ℹ️</span><span class="t"><b>Sådan gør du</b><small>Forklaring og billeder</small></span></button>
      <button class="row" data-m="history" type="button"><span class="ic">📈</span><span class="t"><b>Se historik</b></span></button>
      <button class="row" data-m="remove" type="button"><span class="ic" style="background:color-mix(in srgb, var(--urgent) 15%, transparent)">🗑️</span><span class="t"><b style="color:var(--urgent)">Fjern fra træningen</b></span></button>
    </div>`, onClose: () => apply()});
  const apply = () => { const n = s.q('#emNote'); if(!n) return; const note = n.value.trim(), r = s.q('#emRest'), rest = r ? +r.value : ent.rest; if(note === ent.note && rest === ent.rest) return; ent.note = note; ent.rest = rest; saveActive(); renderWorkout(); if(!s.closed) s.saved(); };
  s.q('#emNote').addEventListener('change', apply);
  if(s.q('#emRest')) s.q('#emRest').addEventListener('change', apply);
  s.qa('[data-m]').forEach(b => b.onclick = async () => {
    const m = b.dataset.m; apply();
    if(m === 'up' || m === 'down'){ const j = i + (m === 'up' ? -1 : 1); [a.ex[i], a.ex[j]] = [a.ex[j], a.ex[i]]; }
    else if(m === 'remove'){ if(ent.sets.some(x => x.done) && !await confirmSheet('Fjern øvelse?', `Du har logget sæt i ${ent.name}. De slettes.`, 'Fjern', true)) return; a.ex.splice(i, 1); }
    else if(m === 'info'){ s.close(); openExerciseInfo(D.exById.get(ent.exercise_id) || {name: ent.name, kind: ent.kind, muscle: ent.muscle, equipment: ent.equipment}); return; }
    else if(m === 'history'){ s.close(); openExerciseHistory(exKeyOf(ent.exercise_id, ent.name), ent.name); return; }
    saveActive(); renderWorkout(); s.close();
  });
}

/* ---------- Byt øvelse ---------- */
const exOfItem = it => D.exById.get(it.exercise_id) || D.byName.get(it.name.toLowerCase()) || {id: it.exercise_id || null, name: it.name, kind: it.kind || 'strength', muscle: it.muscle || '', equipment: it.equipment || ''};
const lastWork = ex => { const l = lastFor(exKeyOf(ex.id, ex.name)); return l ? l.sets.filter(x => x.set_type !== 'warmup') : []; };
// Planens punkt med den nye øvelse: sæt, reps, pause og tid følger med. Kilo kommer fra sidst, den nye øvelse blev lavet, for vægte kan ikke overføres
function swappedItem(it, ex){
  if(ex.kind === 'cardio') return {exercise_id: ex.id, name: ex.name, kind: 'cardio', duration_min: it.duration_min ?? null, distance_km: exOfItem(it).equipment === ex.equipment ? it.distance_km ?? null : null, note: ''};
  return {exercise_id: ex.id, name: ex.name, kind: 'strength', sets: it.sets ?? null, reps: it.reps ?? null, weight: Math.max(0, ...lastWork(ex).map(x => Number(x.weight_kg) || 0)) || null, rest: it.rest ?? state.settings.default_rest_sec, note: ''};
}
// skip = øvelser, der allerede er med. inPlan = tilbyd valget mellem kun i dag og også i planen. onPick(øvelse, ogsåIPlanen)
function openSwap({ref, skip = [], inPlan = false, onPick}){
  const skipKeys = new Set(skip.map(x => exKeyOf(x.exercise_id, x.name))), hidden = hiddenSet();
  const all = swapSuggestions(ref, state.exercises.filter(e => !e.archived && !hidden.has(e.id) && !skipKeys.has(e.id)), e => D.hist.has(e.id));
  const equipment = ['Alle', ...new Set([...all.filter(x => x.close), ...all.filter(x => !x.close && x.ex.muscle === ref.muscle)].map(x => x.ex.equipment).filter(Boolean))];
  const m = swapMuscles(ref), muscles = [...m.main, ...m.also].join(', ') || ref.muscle;
  let eq = 'Alle', sel = null, own = null; // own = valgt i hele kartoteket
  const s = openSheet({title: 'Byt øvelse', full: true, body: `
    <div class="swap-cur">${exThumb(ref.name, ref.kind, 52)}<div class="t"><small>I stedet for</small><b>${esc(ref.name)}</b><small>${esc(muscles.charAt(0).toUpperCase() + muscles.slice(1))}</small></div></div>
    ${equipment.length > 2 ? '<div class="chips" id="swChips"></div>' : ''}
    <div id="swList"></div>
    <div style="text-align:center;margin:.9rem 0"><button class="link-btn" data-all type="button">Vis alle øvelser</button></div>`,
    foot: inPlan ? '<button class="btn secondary" data-ok="today" type="button" disabled>Kun i dag</button><button class="btn" data-ok="plan" type="button" disabled>Også i planen</button>'
                 : '<button class="btn" data-ok="today" type="button" disabled>Byt</button>'});
  const row = ({ex, shared}) => {
    const w = lastWork(ex), kg = Math.max(0, ...w.map(x => Number(x.weight_kg) || 0));
    const last = !w.length ? 'ikke prøvet endnu' : ex.kind === 'cardio' ? 'prøvet før' : `sidst ${kg ? fmt(kg) + ' kg × ' : ''}${w[0].reps ?? '–'}${kg ? '' : ' reps'}`;
    return `<button class="row swap-row ${sel === ex ? 'sel' : ''}" data-ex="${ex.id}" type="button" aria-pressed="${sel === ex}">${exThumb(ex.name, ex.kind, 52)}
      <span class="t"><b>${esc(ex.name)}</b><small>${esc([ex.equipment, last].filter(Boolean).join(' · '))}</small>${shared.length ? `<span class="swap-m">${shared.slice(0, 3).map(x => `<i>✓ ${esc(x)}</i>`).join('')}</span>` : ''}</span>
      <span class="info-btn" data-info="${ex.id}" role="button" aria-label="Sådan gør du">ⓘ</span></button>`;
  };
  const draw = () => {
    if(s.q('#swChips')) s.q('#swChips').innerHTML = equipment.map(c => `<button class="chip ${c === eq ? 'on' : ''}" data-chip="${esc(c)}" type="button">${esc(c)}</button>`).join('');
    const list = all.filter(x => (eq === 'Alle' || x.ex.equipment === eq) && x.ex !== own);
    const close = list.filter(x => x.close).slice(0, 5), part = close.length < 3 ? list.filter(x => !x.close).slice(0, 5 - close.length) : [];
    if(sel && sel !== own && ![...close, ...part].some(x => x.ex === sel)) sel = null;
    const group = (title, arr) => arr.length ? `<div class="pick-head">${title}</div><div class="list">${arr.map(row).join('')}</div>` : '';
    s.q('#swList').innerHTML = (own ? group('Dit valg', [all.find(x => x.ex === own) || {ex: own, shared: []}]) : '')
      + group('Rammer omtrent det samme', close) + group('Ligner kun delvist', part)
      || '<p class="muted" style="text-align:center;margin:1.4rem 0">Ingen oplagte forslag. Vælg selv i kartoteket.</p>';
    s.qa('[data-ok]').forEach(b => { b.disabled = !sel; });
  };
  draw();
  s.body.addEventListener('click', e => {
    const c = e.target.closest('[data-chip]'); if(c){ eq = c.dataset.chip; return draw(); }
    const inf = e.target.closest('[data-info]'); if(inf) return openExerciseInfo(inf.dataset.info);
    const r = e.target.closest('[data-ex]'); if(r){ sel = own && own.id === r.dataset.ex ? own : all.find(x => x.ex.id === r.dataset.ex).ex; return draw(); }
    if(e.target.closest('[data-all]')) pickExercises({multi: false, kind: ref.kind, title: 'Byt til', onPick: ([ex]) => { own = sel = ex; draw(); s.body.scrollTop = 0; }});
  });
  s.qa('[data-ok]').forEach(b => b.onclick = () => { if(!sel) return; const ex = sel, toPlan = b.dataset.ok === 'plan'; s.close(); onPick(ex, toPlan); });
}
function swapInWorkout(ent){
  const a = state.active, key = exKeyOf(ent.exercise_id, ent.name);
  const planItem = () => { const p = a.plan_id && state.plans.find(x => x.id === a.plan_id); return p && (p.items || []).find(it => exKeyOf(it.exercise_id, it.name) === key); };
  openSwap({ref: exOfItem(ent), skip: a.ex, inPlan: !!planItem(), onPick: (ex, toPlan) => {
    const i = a.ex.indexOf(ent); if(state.active !== a || i < 0) return;
    // Tid på stopuret er træning, der er lavet: den skal ikke forsvinde
    for(const s of ent.sets) if(!s.done && (s.sw || s.swAcc)){
      if(s.sw){ s.swAcc += (Date.now() - s.sw)/1000; s.sw = null; s.dur = durInput(Math.round(s.swAcc)); }
      s.done = true; s.done_at = new Date().toISOString(); checkPR(ent, s);
    }
    // Færdige sæt bliver stående på den gamle øvelse, og den nye overtager resten
    const before = ent.sets.slice(), done = before.filter(s => s.done), left = before.filter(s => !s.done && s.type !== 'warmup').length;
    const work = before.filter(s => s.type !== 'warmup').length, first = before[0] || {};
    let n = null;
    if(left || !toPlan || !done.length){
      n = makeEntry(ex, ent.kind === 'cardio'
        ? {duration_min: (parseDur(first.dur) || 0)/60 || null, distance_km: ent.equipment === ex.equipment ? num(first.dist) : null, rest: ent.rest}
        : {sets: left || work || 3, reps: ent.target.reps, rest: ent.rest});
      if(done.length){ ent.sets = done; a.ex.splice(i + 1, 0, n); } else a.ex[i] = n;
    }
    const old = toPlan && planItem(), item = old && swappedItem(old, ex);
    if(old) queuePlanSwap({plan_id: a.plan_id, from: key, item});
    saveActive(); renderWorkout();
    showToast(`${n ? 'Byttet til' : 'Næste gang:'} ${ex.name}${old && n ? ', også i planen' : ''}`, {ms: 6000, action: 'Fortryd', onAction: () => {
      if(old) queuePlanSwap({plan_id: a.plan_id, from: exKeyOf(ex.id, ex.name), item: old});
      if(!n || state.active !== a) return;
      const k = a.ex.indexOf(n); if(k < 0) return;
      if(n.sets.some(s => s.done)){ showToast(`${ex.name} bliver stående i dag, for du har logget sæt i den`); return; }
      if(done.length && a.ex.includes(ent)){ a.ex.splice(k, 1); ent.sets = ent.sets.concat(before.filter(s => !s.done)); } else a.ex[k] = ent;
      saveActive(); renderWorkout();
    }});
  }});
}

/* ---------- Pause-timer, lyd og ur ---------- */
let audioCtx = null;
function unlockAudio(){ if(!audioCtx){ try{ audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }catch{} } else if(audioCtx.state === 'suspended') audioCtx.resume(); }
function beep(happy){
  if(!state.settings.sound || !audioCtx) return;
  const notes = happy ? [660, 880, 1320] : [880, 880, 1175];
  notes.forEach((f, k) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime + k * .18;
    o.frequency.value = f; o.type = 'sine';
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(.35, t + .02); g.gain.exponentialRampToValueAtTime(0.0001, t + .16);
    o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + .18);
  });
}
function startRest(sec){ state.active.rest = {end: Date.now() + sec*1000, total: sec, alerted: false}; renderRest(); }
function renderRest(){
  const a = state.active, el = $('rest');
  if(!a || !a.rest){ el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const left = (a.rest.end - Date.now())/1000;
  el.classList.toggle('over', left <= 0);
  $('restTime').textContent = left > 0 ? fmtClock(Math.ceil(left)) : 'Klar! 💪';
  $('restArc').style.strokeDashoffset = 119.4 * (1 - Math.max(0, left) / a.rest.total);
}
$('rest').addEventListener('click', e => {
  const b = e.target.closest('[data-rest]'); const a = state.active; if(!b || !a || !a.rest) return;
  const v = b.dataset.rest;
  if(v === 'skip') a.rest = null;
  else { const d = +v; a.rest.end += d*1000; a.rest.total = Math.max(5, a.rest.total + d); if(a.rest.end > Date.now()) a.rest.alerted = false; }
  saveActive(); renderRest();
});
function tick(){
  const a = state.active; if(!a) return;
  const el = fmtClock((Date.now() - a.started_at)/1000);
  $('abTime').textContent = el;
  if(a.rest){
    const left = (a.rest.end - Date.now())/1000;
    if(left <= 0 && !a.rest.alerted){ a.rest.alerted = true; vibrate([200, 100, 200]); beep(false); saveActive(); if($('workout').classList.contains('hidden')) showToast('⏱ Pausen er slut — næste sæt!'); }
    if(left < -6){ a.rest = null; saveActive(); }
  }
  if($('workout').classList.contains('hidden')) return;
  $('wkTime').textContent = el;
  renderRest();
  wkBody.querySelectorAll('[data-live="sw"]').forEach(inp => {
    const row = inp.closest('[data-j]'), s = a.ex[+row.dataset.i].sets[+row.dataset.j];
    if(s && s.sw){ inp.value = fmtClock(s.swAcc + (Date.now() - s.sw)/1000); updatePace(row, s); }
  });
}
setInterval(tick, 1000);
document.addEventListener('visibilitychange', () => {
  if(document.visibilityState !== 'visible') return;
  if(state.active && !$('workout').classList.contains('hidden')) keepAwake();
  if(booted){ refresh(); }
});

/* ---------- Afslut træning ---------- */
function workoutTotals(a){
  let vol = 0, dist = 0, csec = 0, sets = 0;
  for(const e of a.ex) for(const s of e.sets){
    if(!s.done) continue; sets++;
    if(e.kind === 'cardio'){ dist += num(s.dist) || 0; csec += parseDur(s.dur) || 0; }
    else if(s.type !== 'warmup') vol += (num(s.weight) || 0) * (int(s.reps) || 0);
  }
  return {vol, dist, csec, sets};
}
function openFinishSheet(){
  const a = state.active; if(!a) return;
  // Stop kørende stopure
  for(const e of a.ex) for(const s of e.sets) if(s.sw){ s.swAcc += (Date.now() - s.sw)/1000; s.sw = null; s.dur = durInput(Math.round(s.swAcc)); }
  saveActive();
  const t = workoutTotals(a);
  const undone = a.ex.reduce((n, e) => n + e.sets.filter(s => !s.done).length, 0);
  const fillable = a.ex.reduce((n, e) => n + e.sets.filter(s => !s.done && (e.kind === 'cardio' ? (parseDur(s.dur) || num(s.dist)) : int(s.reps))).length, 0);
  if(!t.sets){
    const s = openSheet({title: 'Afslut træning', body: `<div class="empty" style="padding-top:.5rem"><div class="big">🤔</div><p>Du har ikke markeret nogen sæt som færdige endnu. Tryk ✓ ud for hvert sæt, når du har lavet det.</p></div>`,
      foot: `${fillable ? `<button class="btn" data-fill type="button">Markér ${fillable} udfyldte som færdige</button>` : `<button class="btn secondary" data-back type="button">Fortsæt</button><button class="btn danger" data-discard type="button">Kassér</button>`}`});
    const f = s.q('[data-fill]'); if(f) f.onclick = () => { markFilledDone(); s.close(); openFinishSheet(); };
    const bk = s.q('[data-back]'); if(bk) bk.onclick = () => s.close();
    const d = s.q('[data-discard]'); if(d) d.onclick = () => { s.close(); endWorkout(); };
    return;
  }
  const elapsed = Math.round((Date.now() - a.started_at)/1000);
  const plan = a.plan_id && state.plans.find(p => p.id === a.plan_id);
  const lastBody = state.body.find(b => b.weight_kg);
  const prs = [];
  for(const e of a.ex) for(const s of e.sets) if(s.done && s.pr) prs.push(e.kind === 'cardio' ? `${e.name}: ${[num(s.dist) ? fmt(num(s.dist), 2) + ' km' : '', parseDur(s.dur) ? fmtDur(parseDur(s.dur)) : ''].filter(Boolean).join(' på ')}` : `${e.name}: ${fmt(num(s.weight) || 0)} kg × ${int(s.reps)}`);
  const startLocal = localInput(a.started_at);
  let rpe = null, energy = null;
  const s = openSheet({title: 'Afslut træning', full: true, body: `
    <div class="sum-hero"><div class="e">${prs.length ? '🏆' : '🎉'}</div><h2>${prs.length ? 'Ny rekord!' : 'Godt gået!'}</h2><p>${esc(a.name)}</p></div>
    <div class="stats" style="margin-top:0"><div class="stat"><div class="sl">Tid</div><div class="sv">${fmtDur(elapsed)}</div></div>
      <div class="stat"><div class="sl">Sæt</div><div class="sv">${t.sets}</div></div>
      <div class="stat"><div class="sl">${t.dist ? 'Distance' : 'Volumen'}</div><div class="sv">${t.dist ? fmt(t.dist, 2) + '<small>km</small>' : t.vol >= 1000 ? fmt(t.vol/1000, 1) + '<small>t</small>' : fmt(t.vol, 0) + '<small>kg</small>'}</div></div></div>
    ${prs.length ? `<div class="prs"><b>🏆 Rekorder i dag</b>${prs.map(p => `<div>${esc(p)}</div>`).join('')}</div>` : ''}
    ${undone ? `<p class="muted" style="margin:.8rem 0 0">⚠️ ${undone} sæt er ikke markeret færdige og gemmes ikke.${fillable ? ` <button class="link-btn" data-fill type="button">Markér ${fillable} udfyldte som færdige</button>` : ''}</p>` : ''}
    <div class="section-label">Hvor hårdt var det? (RPE)</div>
    <div class="scale" id="fsRpe">${[1,2,3,4,5,6,7,8,9,10].map(n => `<button type="button" data-v="${n}">${n}</button>`).join('')}</div>
    <div class="scale-cap"><span>Let</span><span>Maks</span></div>
    <div class="section-label">Dagsform</div>
    <div class="scale five" id="fsEnergy">${ENERGY.map((x, k) => `<button type="button" data-v="${k+1}">${x}</button>`).join('')}</div>
    <div class="section-label">Detaljer</div>
    <div class="field"><label>Navn</label><input id="fsName" value="${esc(a.name)}" maxlength="60"></div>
    <div class="two"><div class="field"><label>Start</label><input type="datetime-local" id="fsStart" value="${startLocal}"></div>
      <div class="field"><label>Varighed (min)</label><input inputmode="numeric" id="fsDur" value="${Math.max(1, Math.round(elapsed/60))}"></div></div>
    <div class="field"><label>Kropsvægt i dag (valgfri)</label><input inputmode="decimal" id="fsBw" placeholder="${lastBody ? inputNum(lastBody.weight_kg) + ' kg sidst' : 'kg'}"></div>
    <div class="field"><label>Noter</label><textarea id="fsNotes" placeholder="Hvordan gik det?">${esc(a.notes)}</textarea></div>
    ${plan ? `<label class="toggle-row"><span>Opdatér planen<small>Gem dagens vægte i "${esc(plan.name)}"</small></span><span class="switch"><input type="checkbox" id="fsUpd" checked><span></span></span></label>`
           : `<label class="toggle-row"><span>Gem som ny plan<small>Så kan du nemt gentage træningen</small></span><span class="switch"><input type="checkbox" id="fsNew"><span></span></span></label>`}
  `, foot: `<button class="btn secondary" data-back type="button">Tilbage</button><button class="btn" data-save type="button" style="flex:2">Gem træning</button>`});
  const pick = (sel, set) => s.q(sel).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if(!b) return; s.qa(sel + ' button').forEach(x => x.classList.toggle('on', x === b)); set(+b.dataset.v); });
  pick('#fsRpe', v => rpe = v); pick('#fsEnergy', v => energy = v);
  const f = s.q('[data-fill]'); if(f) f.onclick = () => { markFilledDone(); s.close(); openFinishSheet(); };
  s.q('[data-back]').onclick = () => s.close();
  s.q('[data-save]').onclick = () => {
    const name = s.q('#fsName').value.trim() || a.name;
    const start = s.q('#fsStart').value ? new Date(s.q('#fsStart').value) : new Date(a.started_at);
    const dur = (int(s.q('#fsDur').value) || Math.round(elapsed/60)) * 60;
    const bw = num(s.q('#fsBw').value);
    const upd = s.q('#fsUpd') && s.q('#fsUpd').checked, asNew = s.q('#fsNew') && s.q('#fsNew').checked;
    const notes = s.q('#fsNotes').value.trim();
    s.close();
    saveWorkout({name, start, dur, bw, rpe, energy, notes, upd, asNew});
  };
}
function markFilledDone(){
  const a = state.active;
  for(const e of a.ex) for(const s of e.sets){
    if(s.done) continue;
    if(e.kind === 'cardio' ? (parseDur(s.dur) || num(s.dist)) : int(s.reps)){ s.done = true; s.done_at = new Date().toISOString(); checkPR(e, s); }
  }
  saveActive(); renderWorkout();
}
async function saveWorkout({name, start, dur, bw, rpe, energy, notes, upd, asNew}){
  const a = state.active; if(!a) return;
  const t = workoutTotals(a);
  dur = Math.max(dur, Math.round(t.csec));
  const session = {id: a.id, plan_id: a.plan_id, name, icon: a.icon, started_at: start.toISOString(), ended_at: new Date(start.getTime() + dur*1000).toISOString(),
    duration_sec: dur, rpe, energy, bodyweight_kg: bw, notes, total_volume_kg: Math.round(t.vol*10)/10, total_distance_km: Math.round(t.dist*100)/100, cardio_sec: Math.round(t.csec)};
  const sets = [];
  a.ex.forEach((e, i) => {
    let n = 0;
    for(const s of e.sets){
      if(!s.done) continue; n++;
      sets.push({id: s.id, session_id: a.id, exercise_id: e.exercise_id, exercise_name: e.name, kind: e.kind, ex_order: i, set_no: n, set_type: s.type,
        reps: e.kind === 'cardio' ? null : int(s.reps), weight_kg: e.kind === 'cardio' ? null : num(s.weight),
        duration_sec: e.kind === 'cardio' ? parseDur(s.dur) : null, distance_km: e.kind === 'cardio' ? num(s.dist) : null,
        avg_hr: e.kind === 'cardio' ? int(s.hr) : null, calories: e.kind === 'cardio' ? int(s.kcal) : null,
        is_pr: !!s.pr, note: '', done_at: s.done_at || null});
    }
  });
  const items = a.ex.filter(e => e.sets.some(s => s.done)).map(e => {
    const work = e.sets.filter(s => s.done && s.type !== 'warmup');
    return e.kind === 'cardio'
      ? {exercise_id: e.exercise_id, name: e.name, kind: 'cardio', duration_min: Math.round((parseDur((work[0] || {}).dur) || 0)/60) || null, distance_km: num((work[0] || {}).dist), note: e.note || ''}
      : {exercise_id: e.exercise_id, name: e.name, kind: 'strength', sets: work.length, reps: e.target.reps || int((work[0] || {}).reps), weight: Math.max(0, ...work.map(s => num(s.weight) || 0)) || null, rest: e.rest, note: e.note || ''};
  });
  // Alt lægges i køen sammen med træningen, så intet går tabt uden dækning
  const job = {session, sets};
  if(bw) job.body = {id: uuid(), measured_on: isoDate(start), weight_kg: bw, note: '', created_at: new Date().toISOString()};
  if(upd && a.plan_id){
    const weights = {};
    for(const x of items) if(x.kind !== 'cardio' && x.exercise_id && x.weight != null) weights[x.exercise_id] = x.weight;
    if(Object.keys(weights).length) job.plan = {id: a.plan_id, weights};
  }
  if(asNew && items.length) job.newPlan = {id: uuid(), name, icon: session.icon, items, weekdays: [], notes: '', focus: items.every(x => x.kind === 'cardio') ? 'cardio' : items.every(x => x.kind === 'strength') ? 'strength' : 'mix', position: Math.max(-1, ...state.plans.map(x => x.position)) + 1};
  state.queue.push(job); ls.set('traening-queue', state.queue);
  applyQueue(); saveCache();
  endWorkout();
  derive(); render();
  openSessionDetail(session.id, true);
  if(job.newPlan) showToast('Gemt som ny plan');
  await flushQueue();
}
function endWorkout(){
  state.active = null; ls.del('traening-active');
  $('workout').classList.add('hidden'); document.body.style.overflow = '';
  if(wakeLock){ wakeLock.release().catch(() => {}); wakeLock = null; }
  render();
}

/* =========================================================
   Historik
   ========================================================= */
function viewHistory(){
  setTimeout(bindHistory, 0);
  if(!D.sessions.length) return `<div class="empty"><div class="big">📅</div><h2>Ingen træninger endnu</h2><p>Når du afslutter en træning, havner den her — med alle sæt, tider og rekorder.</p></div>`;
  const cm = state.ui.calMonth || (() => { const d = new Date(); return {y: d.getFullYear(), m: d.getMonth()}; })();
  state.ui.calMonth = cm;
  const first = new Date(cm.y, cm.m, 1), daysIn = new Date(cm.y, cm.m + 1, 0).getDate(), offset = (first.getDay() + 6) % 7;
  const byDay = new Map();
  for(const s of D.sessions){ const k = isoDate(s.started_at); if(!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(s); }
  const today = isoDate(new Date());
  let cal = WD1.map(d => `<div class="dn">${d}</div>`).join('');
  for(let i = 0; i < offset; i++) cal += '<div class="d out"></div>';
  let monthCount = 0;
  for(let d = 1; d <= daysIn; d++){
    const k = `${cm.y}-${pad(cm.m+1)}-${pad(d)}`, ss = byDay.get(k) || [];
    if(ss.length) monthCount += ss.length;
    const c = ss.length ? (ss.every(isCardioSession) ? 'c' : ss.some(isCardioSession) ? 'm' : 's') : '';
    cal += `<div class="d ${c} ${k === today ? 'today' : ''} ${k > today ? 'future' : ''}" ${ss.length ? `data-day="${k}"` : ''}>${d}</div>`;
  }
  const groups = new Map();
  for(const s of D.sessions){ const d = new Date(s.started_at), k = d.getFullYear() + '-' + d.getMonth(); if(!groups.has(k)) groups.set(k, {d, list: []}); groups.get(k).list.push(s); }
  const isCur = cm.y === new Date().getFullYear() && cm.m === new Date().getMonth();
  return `
    <div class="card">
      <div class="cal-head"><button data-cal="-1" type="button" aria-label="Forrige måned">‹</button><b>${MONTHS[cm.m]} ${cm.y}</b><button data-cal="1" type="button" ${isCur ? 'disabled style="opacity:.3"' : ''} aria-label="Næste måned">›</button></div>
      <div class="cal">${cal}</div>
      <div class="legend" style="padding:0 1rem .9rem"><span><i style="background:var(--accent-fill)"></i>Styrke</span><span><i style="background:var(--cardio-fill)"></i>Cardio</span><span style="margin-left:auto">${monthCount} træning${monthCount === 1 ? '' : 'er'}</span></div>
    </div>
    ${[...groups.values()].map(g => {
      const secs = g.list.reduce((a, s) => a + (s.duration_sec || 0), 0);
      return `<div class="month-label">${MONTHS[g.d.getMonth()]} ${g.d.getFullYear() !== new Date().getFullYear() ? g.d.getFullYear() : ''}<span>${g.list.length} · ${fmtDur(secs)}</span></div><div class="list">${g.list.map(sessionRow).join('')}</div>`;
    }).join('')}`;
}
function bindHistory(){
  const v = $('view');
  bindSessionRows(v);
  v.querySelectorAll('[data-cal]').forEach(b => b.onclick = () => {
    const cm = state.ui.calMonth; let m = cm.m + (+b.dataset.cal), y = cm.y;
    if(m < 0){ m = 11; y--; } if(m > 11){ m = 0; y++; }
    state.ui.calMonth = {y, m}; render();
  });
  v.querySelectorAll('[data-day]').forEach(d => d.onclick = () => {
    const ss = D.sessions.filter(s => isoDate(s.started_at) === d.dataset.day);
    if(ss.length === 1) openSessionDetail(ss[0].id);
    else { const row = v.querySelector(`[data-session="${ss[0].id}"]`); row && row.scrollIntoView({behavior: 'smooth', block: 'center'}); }
  });
}
function openSessionDetail(id, fresh = false){
  const s = D.sessionById.get(id); if(!s) return;
  const sets = D.setsBySession.get(id) || [];
  const groups = [];
  for(const st of sets){ let g = groups[groups.length - 1]; if(!g || g.order !== st.ex_order){ g = {order: st.ex_order, name: st.exercise_name, kind: st.kind, sets: []}; groups.push(g); } g.sets.push(st); }
  const prs = sets.filter(x => x.is_pr);
  const sh = openSheet({title: (s.icon || '💪') + ' ' + s.name, full: true, body: `
    ${fresh ? `<div class="sum-hero" style="padding-top:0"><div class="e">${prs.length ? '🏆' : '✅'}</div><h2>Træningen er gemt</h2><p>${weekStreak() > 0 ? `🔥 ${weekStreak()} uger i træk med ugemålet` : 'Godt arbejde!'}</p></div>` : ''}
    <p class="muted" style="margin:0 0 .8rem">${dayLabel(s.started_at)} kl. ${timeOf(s.started_at)}${s.rpe ? ' · RPE ' + s.rpe : ''}${s.energy ? ' · ' + ENERGY[s.energy - 1] : ''}${s.bodyweight_kg ? ' · ' + fmt(s.bodyweight_kg) + ' kg' : ''}</p>
    <div class="stats" style="margin:0 0 1rem"><div class="stat"><div class="sl">Tid</div><div class="sv">${fmtDur(s.duration_sec)}</div></div>
      <div class="stat"><div class="sl">Volumen</div><div class="sv">${s.total_volume_kg >= 1000 ? fmt(s.total_volume_kg/1000, 1) + '<small>t</small>' : fmt(s.total_volume_kg, 0) + '<small>kg</small>'}</div></div>
      <div class="stat"><div class="sl">${s.total_distance_km > 0 ? 'Distance' : 'Sæt'}</div><div class="sv">${s.total_distance_km > 0 ? fmt(s.total_distance_km, 2) + '<small>km</small>' : sets.length}</div></div></div>
    ${prs.length ? `<div class="prs"><b>🏆 Rekorder</b>${prs.map(p => `<div>${esc(p.exercise_name)}: ${p.kind === 'cardio' ? [p.distance_km ? fmt(p.distance_km, 2) + ' km' : '', p.duration_sec ? fmtDur(p.duration_sec) : ''].filter(Boolean).join(' på ') : fmt(p.weight_kg || 0) + ' kg × ' + p.reps}</div>`).join('')}</div>` : ''}
    ${s.notes ? `<div class="card pad" style="margin-bottom:1rem;font-size:.92rem;line-height:1.45">📝 ${esc(s.notes)}</div>` : ''}
    ${groups.map(g => `<div class="detail-ex"><h4>${g.kind === 'cardio' ? cardioIcon(g.name) : '🏋️'} ${esc(g.name)}</h4><div class="detail-sets">${g.sets.map(st => g.kind === 'cardio'
      ? `<span class="${st.is_pr ? 'pr' : ''}">${[st.duration_sec ? fmtClock(st.duration_sec) : '', st.distance_km ? fmt(st.distance_km, 2) + ' km' : '', st.duration_sec && st.distance_km ? fmtPace(paceOf(st.duration_sec, st.distance_km)) : '', st.avg_hr ? '♥ ' + st.avg_hr : '', st.calories ? st.calories + ' kcal' : ''].filter(Boolean).join(' · ')}</span>`
      : `<span class="${st.set_type === 'warmup' ? 'w' : ''} ${st.is_pr ? 'pr' : ''}">${SET_TYPES[st.set_type] ? SET_TYPES[st.set_type] + ' ' : ''}${st.weight_kg != null && Number(st.weight_kg) ? fmt(st.weight_kg) + ' kg × ' : ''}${st.reps ?? '–'}${st.is_pr ? ' 🏆' : ''}</span>`).join('')}</div></div>`).join('') || '<p class="muted">Ingen sæt.</p>'}
    <div class="btns" style="margin-top:1.2rem"><button class="btn secondary" data-a="plan" type="button">＋ Lav til plan</button><button class="btn secondary" data-a="edit" type="button">Redigér</button></div>
    <div class="btns"><button class="btn danger" data-a="del" type="button">Slet træning</button></div>
  `, foot: fresh ? `<button class="btn" data-a="close" type="button">Færdig</button>` : `<button class="btn" data-a="repeat" type="button">🔁 Gentag træningen</button>`});
  sh.qa('[data-a]').forEach(b => b.onclick = async () => {
    const a = b.dataset.a;
    if(a === 'close') sh.close();
    else if(a === 'repeat'){ sh.close(); repeatSession(id); }
    else if(a === 'plan'){ sh.close(); openPlanEditor({id: null, name: s.name, icon: s.icon || '💪', notes: '', weekdays: [], items: itemsFromSession(id).map(x => x.item)}); }
    else if(a === 'edit'){ sh.close(); openSessionEdit(id); }
    else if(a === 'del'){ if(await deleteSession(id)) sh.close(); }
  });
}
function openSessionEdit(id){
  const s = D.sessionById.get(id); if(!s) return;
  const startLocal = localInput(s.started_at), durMin = String(Math.round((s.duration_sec||0)/60));
  let rpe = s.rpe, energy = s.energy, persist = null;
  const sh = openSheet({title: 'Redigér træning', onClose: async () => { if(persist) await persist(); offerUndo(); }, body: `
    <div class="field"><label>Navn</label><input id="seName" value="${esc(s.name)}" maxlength="60"></div>
    <div class="two"><div class="field"><label>Start</label><input type="datetime-local" id="seStart" value="${startLocal}"></div>
    <div class="field"><label>Varighed (min)</label><input inputmode="numeric" id="seDur" value="${durMin}"></div></div>
    <div class="section-label">RPE</div><div class="scale" id="seRpe">${[1,2,3,4,5,6,7,8,9,10].map(n => `<button type="button" data-v="${n}" class="${n === rpe ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="section-label">Dagsform</div><div class="scale five" id="seEnergy">${ENERGY.map((x, k) => `<button type="button" data-v="${k+1}" class="${k+1 === energy ? 'on' : ''}">${x}</button>`).join('')}</div>
    <div class="field" style="margin-top:1rem"><label>Noter</label><textarea id="seNotes">${esc(s.notes)}</textarea></div>
  `, foot: `<button class="btn danger" data-del type="button">Slet træning</button>`});
  // Gemmes automatisk mens man retter og når arket lukkes
  let timer = null, deleted = false;
  const buildPatch = () => {
    // Urørte felter beholder deres præcise værdi (felterne viser kun hele minutter)
    const sv = sh.q('#seStart').value, dv = sh.q('#seDur').value;
    const start = new Date(!sv || sv === startLocal ? s.started_at : sv), dur = dv === durMin ? (s.duration_sec || 0) : (int(dv) || 0) * 60;
    return {name: sh.q('#seName').value.trim() || s.name, started_at: start.toISOString(), ended_at: new Date(start.getTime() + dur*1000).toISOString(), duration_sec: dur, rpe, energy, notes: sh.q('#seNotes').value.trim()};
  };
  let lastSaved = JSON.stringify(buildPatch());
  const firstSaved = lastSaved;
  const offerUndo = () => {
    if(deleted || lastSaved === firstSaved || !window.BronimoSheet) return;
    const orig = JSON.parse(firstSaved);
    BronimoSheet.saved(async () => {
      const q = state.queue.find(x => x.session.id === id);
      if(q){ Object.assign(q.session, orig); ls.set('traening-queue', state.queue); }
      else { const r = await db(sb.from('workout_sessions').update(orig).eq('id', id).select().single()); if(!r) throw new Error('fejl'); state.sessions = state.sessions.map(x => x.id === id ? r : x); }
      saveCache(); derive(); render();
    });
  };
  persist = async () => {
    clearTimeout(timer);
    if(deleted) return;
    const patch = buildPatch(), json = JSON.stringify(patch);
    if(json === lastSaved) return;
    lastSaved = json;
    const q = state.queue.find(x => x.session.id === id);
    if(q){ Object.assign(q.session, patch); ls.set('traening-queue', state.queue); }
    else { const r = await db(sb.from('workout_sessions').update(patch).eq('id', id).select().single()); if(!r) return; state.sessions = state.sessions.map(x => x.id === id ? r : x); }
    saveCache(); derive(); render(); if(!sh.closed) sh.saved();
  };
  const schedule = () => { clearTimeout(timer); timer = setTimeout(() => persist(), 800); };
  const pick = (sel, set) => sh.q(sel).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if(!b) return; sh.qa(sel + ' button').forEach(x => x.classList.toggle('on', x === b)); set(+b.dataset.v); persist(); });
  pick('#seRpe', v => rpe = v); pick('#seEnergy', v => energy = v);
  sh.body.addEventListener('input', schedule);
  sh.body.addEventListener('change', schedule);
  sh.q('[data-del]').onclick = async () => { if(await deleteSession(id)){ deleted = true; clearTimeout(timer); sh.close(); } };
}

/* =========================================================
   Fremskridt
   ========================================================= */
function lineChart(pts, {color = 'var(--accent-line)', fmtY = v => fmt(v), invert = false, h = 150} = {}){
  if(pts.length < 2) return `<p class="muted" style="margin:.4rem 0">Graf vises, når der er mindst to registreringer.</p>`;
  const W = 320, H = h, pl = 36, pr = 8, pt = 10, pb = 20;
  const xs = pts.map(p => +p.x), ys = pts.map(p => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if(x1 === x0) x1 = x0 + DAY;
  let y0 = Math.min(...ys), y1 = Math.max(...ys); const padY = (y1 - y0) * .12 || Math.abs(y1) * .05 || 1; y0 -= padY; y1 += padY;
  const X = x => pl + (x - x0) / (x1 - x0) * (W - pl - pr);
  const Y = y => invert ? pt + (y - y0) / (y1 - y0) * (H - pt - pb) : H - pb - (y - y0) / (y1 - y0) * (H - pt - pb);
  const line = pts.map((p, k) => `${k ? 'L' : 'M'}${X(+p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  const base = invert ? pt : H - pb;
  const area = `${line}L${X(+pts[pts.length-1].x).toFixed(1)},${base}L${X(+pts[0].x).toFixed(1)},${base}Z`;
  const gid = 'g' + Math.random().toString(36).slice(2, 8);
  let grid = '';
  for(let k = 0; k <= 2; k++){ const v = y0 + (y1 - y0) * (k/2 * .8 + .1), yy = Y(v); grid += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}"/><text x="${pl - 5}" y="${yy + 3}" text-anchor="end">${fmtY(v)}</text>`; }
  const dl = d => new Date(d).toLocaleDateString('da-DK', {day: 'numeric', month: 'short'});
  const best = invert ? Math.min(...ys) : Math.max(...ys);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">
    <defs><linearGradient id="${gid}" x1="0" x2="0" y1="${invert ? 1 : 0}" y2="${invert ? 0 : 1}"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${grid}<path d="${area}" fill="url(#${gid})"/><path d="${line}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map(p => `<circle cx="${X(+p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${p.y === best ? 4.5 : 2.6}" fill="${p.y === best ? 'var(--gold-fill)' : color}" stroke="var(--bg-alt)" stroke-width="1.5"/>`).join('')}
    <text x="${pl}" y="${H - 4}">${dl(x0)}</text><text x="${W - pr}" y="${H - 4}" text-anchor="end">${dl(x1)}</text></svg>`;
}
function barChart(bars, colors, fmtY = v => fmt(v, 0)){
  const W = 320, H = 140, pl = 30, pr = 4, pt = 8, pb = 20;
  const max = Math.max(1, ...bars.map(b => b.values.reduce((a, v) => a + v, 0)));
  const bw = (W - pl - pr) / bars.length;
  let out = '';
  for(let k = 0; k <= 2; k++){ const v = max * k/2, y = H - pb - (v/max) * (H - pt - pb); out += `<line class="grid" x1="${pl}" x2="${W-pr}" y1="${y}" y2="${y}"/><text x="${pl - 4}" y="${y + 3}" text-anchor="end">${fmtY(v)}</text>`; }
  bars.forEach((b, i) => {
    let y = H - pb;
    b.values.forEach((v, j) => { if(!v) return; const hh = v / max * (H - pt - pb); y -= hh; out += `<rect x="${(pl + i*bw + bw*.18).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw*.64).toFixed(1)}" height="${hh.toFixed(1)}" rx="3" fill="${colors[j]}" ${b.cur ? '' : 'opacity=".85"'}/>`; });
    if(b.label) out += `<text x="${(pl + i*bw + bw/2).toFixed(1)}" y="${H - 5}" text-anchor="middle" ${b.cur ? 'style="fill:var(--ink);font-weight:700"' : ''}>${b.label}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${out}</svg>`;
}
function weeksBack(n){ const out = []; let w = startOfWeek(new Date()); for(let i = 0; i < n; i++){ out.unshift(w); w = startOfWeek(addDays(w, -7)); } return out; }
const weekNo = d => { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const dn = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - dn); const y0 = new Date(Date.UTC(x.getUTCFullYear(), 0, 1)); return Math.ceil(((x - y0) / DAY + 1) / 7); };
function viewProgress(){
  const seg = state.ui.prog;
  setTimeout(bindProgress, 0);
  const segHtml = `<div class="seg" id="progSeg"><button type="button" data-p="strength" class="${seg === 'strength' ? 'on' : ''}">🏋️ Styrke</button><button type="button" data-p="cardio" class="${seg === 'cardio' ? 'on' : ''}">🏃 Cardio</button><button type="button" data-p="body" class="${seg === 'body' ? 'on' : ''}">⚖️ Krop</button></div>`;
  if(seg === 'body') return segHtml + viewBody();
  const weeks = weeksBack(10);
  const stats = weeks.map(w => {
    const end = addDays(w, 7);
    const ss = D.sessions.filter(s => { const d = new Date(s.started_at); return d >= w && d < end; });
    const cardio = ss.reduce((a, s) => a + (s.cardio_sec || 0), 0)/60;
    const total = ss.reduce((a, s) => a + (s.duration_sec || 0), 0)/60;
    const km = ss.reduce((a, s) => a + (Number(s.total_distance_km) || 0), 0);
    const vol = ss.reduce((a, s) => a + (Number(s.total_volume_kg) || 0), 0);
    return {w, label: 'u' + weekNo(w), cardio, strength: Math.max(0, total - cardio), km, vol, n: ss.length};
  });
  const cur = stats[stats.length - 1];
  const timeChart = `<div class="card chart-card"><div class="chart-title"><b>Træningstid pr. uge</b><span>${fmt(cur.strength + cur.cardio, 0)} min denne uge</span></div>
    ${barChart(stats.map((s, i) => ({label: s.label, values: [s.strength, s.cardio], cur: i === stats.length - 1})), ['var(--accent-fill)', 'var(--cardio-fill)'])}
    <div class="legend"><span><i style="background:var(--accent-fill)"></i>Styrke</span><span><i style="background:var(--cardio-fill)"></i>Cardio</span></div></div>`;
  if(seg === 'cardio') return segHtml + viewCardioProgress(stats) + `<div style="height:.8rem"></div>` + timeChart;
  return segHtml + viewStrengthProgress(stats) + `<div style="height:.8rem"></div>` + timeChart;
}
function exerciseOptions(kind){
  const list = [];
  for(const [k, h] of D.hist){
    const f = h[0].sets[0]; if(f.kind !== kind) continue;
    list.push({key: k, name: (f.exercise_id && D.exById.get(f.exercise_id) || {}).name || f.exercise_name, n: h.length, last: new Date(h[0].session.started_at)});
  }
  return list.sort((a, b) => b.n - a.n || b.last - a.last);
}
function viewStrengthProgress(stats){
  const opts = exerciseOptions('strength');
  if(!opts.length) return `<div class="empty"><div class="big">📈</div><h2>Ingen styrkedata endnu</h2><p>Log en styrketræning, så viser vi udvikling, rekorder og muskelfordeling her.</p></div>`;
  if(!state.ui.progEx || !opts.some(o => o.key === state.ui.progEx)) state.ui.progEx = opts[0].key;
  const key = state.ui.progEx, h = (D.hist.get(key) || []).slice().reverse();
  const pts = h.map(x => ({x: new Date(x.session.started_at), y: Math.max(0, ...x.sets.filter(s => s.set_type !== 'warmup').map(s => e1rm(Number(s.weight_kg) || 0, s.reps || 0)))})).filter(p => p.y > 0);
  const repsPts = h.map(x => ({x: new Date(x.session.started_at), y: Math.max(0, ...x.sets.map(s => s.reps || 0))}));
  const b = bestFor(key);
  const bodyweightOnly = !pts.length;
  const bestSet = (() => { let best = null; for(const x of h) for(const s of x.sets) if(s.set_type !== 'warmup'){ const v = e1rm(Number(s.weight_kg) || 0, s.reps || 0); if(!best || v > best.v) best = {v, s, d: x.session.started_at}; } return best; })();
  // Muskelfordeling 30 dage
  const since = Date.now() - 30*DAY, musc = new Map();
  for(const s of D.sessions){ if(new Date(s.started_at) < since) continue; for(const st of D.setsBySession.get(s.id) || []){ if(st.kind === 'cardio' || st.set_type === 'warmup') continue; const ex = st.exercise_id && D.exById.get(st.exercise_id); const m = (ex && ex.muscle) || 'Andet'; musc.set(m, (musc.get(m) || 0) + 1); } }
  const mMax = Math.max(1, ...musc.values());
  // Rekorder
  const recs = opts.slice(0, 12).map(o => { const bb = bestFor(o.key); return {name: o.name, key: o.key, w: bb.weight, e: bb.e1rm, r: bb.reps}; });
  return `
    <select class="ex-select" id="progEx">${opts.map(o => `<option value="${esc(o.key)}" ${o.key === key ? 'selected' : ''}>${esc(o.name)} (${o.n}×)</option>`).join('')}</select>
    <div class="card chart-card">
      <div class="chart-title"><b>${bodyweightOnly ? 'Flest reps' : 'Estimeret 1RM'}</b><span>${bodyweightOnly ? b.reps + ' reps' : fmt(b.e1rm, 1) + ' kg'}</span></div>
      ${bodyweightOnly ? lineChart(repsPts, {fmtY: v => fmt(v, 0)}) : lineChart(pts, {fmtY: v => fmt(v, 0)})}
      <div class="stats" style="margin-top:.6rem">
        <div class="stat"><div class="sl">Tungeste</div><div class="sv">${fmt(b.weight)}<small>kg</small></div></div>
        <div class="stat"><div class="sl">Bedste sæt</div><div class="sv" style="font-size:.95rem">${bestSet && bestSet.s.weight_kg ? fmt(bestSet.s.weight_kg) + '×' + bestSet.s.reps : b.reps + ' reps'}</div></div>
        <div class="stat"><div class="sl">Gange</div><div class="sv">${h.length}</div></div>
      </div>
      <button class="link-btn" data-exhist type="button" style="margin-top:.4rem">Se alle sæt ›</button>
    </div>
    <div class="section-label">Ugentlig volumen <span class="r muted">${fmt(stats[stats.length-1].vol/1000, 1)} t denne uge</span></div>
    <div class="card chart-card">${barChart(stats.map((s, i) => ({label: s.label, values: [s.vol/1000], cur: i === stats.length - 1})), ['var(--accent-fill)'], v => fmt(v, 0) + 't')}</div>
    <div class="section-label">Sæt pr. muskelgruppe · 30 dage</div>
    <div class="card pad">${musc.size ? [...musc.entries()].sort((a, b) => b[1] - a[1]).map(([m, n]) => `<div class="hbar"><span class="l">${esc(m)}</span><span class="b"><span style="width:${n/mMax*100}%"></span></span><span class="v">${n}</span></div>`).join('') : '<p class="muted" style="margin:0">Ingen styrkesæt de sidste 30 dage.</p>'}</div>
    <div class="section-label">Rekorder</div>
    <div class="list">${recs.map(r => `<button class="row" data-rec="${esc(r.key)}" type="button" style="min-height:52px"><span class="t"><b>${esc(r.name)}</b><small>${r.e ? 'Est. 1RM ' + fmt(r.e, 1) + ' kg' : r.r + ' reps'}</small></span><span class="r"><span class="tag pr">🏆 ${r.w ? fmt(r.w) + ' kg' : r.r + ' reps'}</span></span></button>`).join('')}</div>`;
}
function viewCardioProgress(stats){
  const opts = exerciseOptions('cardio');
  const now = new Date(), mStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthSets = [];
  for(const s of D.sessions){ if(new Date(s.started_at) < mStart) continue; for(const st of D.setsBySession.get(s.id) || []) if(st.kind === 'cardio') monthSets.push(st); }
  const mKm = monthSets.reduce((a, s) => a + (Number(s.distance_km) || 0), 0), mSec = monthSets.reduce((a, s) => a + (s.duration_sec || 0), 0);
  const top = `<div class="stats" style="margin-top:0;margin-bottom:.8rem"><div class="stat"><div class="sl">${MONTHS[now.getMonth()]}</div><div class="sv">${fmt(mKm, 1)}<small>km</small></div></div>
    <div class="stat"><div class="sl">Tid</div><div class="sv">${fmtDur(mSec)}</div></div><div class="stat"><div class="sl">Pas</div><div class="sv">${monthSets.length}</div></div></div>`;
  if(!opts.length) return top + `<div class="empty"><div class="big">🏃</div><h2>Ingen cardio endnu</h2><p>Log løb, cykling, roning m.m. — så viser vi distance, tempo og rekorder.</p></div>`;
  if(!state.ui.progCardio || !opts.some(o => o.key === state.ui.progCardio)) state.ui.progCardio = opts[0].key;
  const key = state.ui.progCardio, h = (D.hist.get(key) || []).slice().reverse();
  const per = h.map(x => { const d = x.sets.reduce((a, s) => a + (Number(s.distance_km) || 0), 0), t = x.sets.reduce((a, s) => a + (s.duration_sec || 0), 0); return {x: new Date(x.session.started_at), d, t, p: d >= .5 ? t/d : null}; });
  const b = bestFor(key);
  const distPts = per.filter(p => p.d > 0).map(p => ({x: p.x, y: p.d}));
  const pacePts = per.filter(p => p.p).map(p => ({x: p.x, y: p.p}));
  const timePts = per.filter(p => p.t > 0).map(p => ({x: p.x, y: p.t/60}));
  const longest = per.reduce((a, p) => Math.max(a, p.t), 0);
  return top + `
    <select class="ex-select" id="progCardio">${opts.map(o => `<option value="${esc(o.key)}" ${o.key === key ? 'selected' : ''}>${esc(o.name)} (${o.n}×)</option>`).join('')}</select>
    ${distPts.length ? `<div class="card chart-card"><div class="chart-title"><b>Distance</b><span>Længst ${fmt(b.distance, 2)} km</span></div>${lineChart(distPts, {color: 'var(--cardio-line)', fmtY: v => fmt(v, 1)})}</div><div style="height:.8rem"></div>` : ''}
    ${pacePts.length ? `<div class="card chart-card"><div class="chart-title"><b>Tempo</b><span>Bedst ${fmtPace(b.pace)}</span></div>${lineChart(pacePts, {color: 'var(--cardio-line)', fmtY: v => fmtClock(v), invert: true})}<p class="muted" style="margin:.3rem 0 0;font-size:.76rem">Højere er hurtigere.</p></div><div style="height:.8rem"></div>` : ''}
    ${!distPts.length ? `<div class="card chart-card"><div class="chart-title"><b>Tid</b><span>Længst ${fmtDur(longest)}</span></div>${lineChart(timePts, {color: 'var(--cardio-line)', fmtY: v => fmt(v, 0)})}</div><div style="height:.8rem"></div>` : ''}
    <div class="section-label">Km pr. uge <span class="r muted">${fmt(stats[stats.length-1].km, 1)} km denne uge</span></div>
    <div class="card chart-card">${barChart(stats.map((s, i) => ({label: s.label, values: [s.km], cur: i === stats.length - 1})), ['var(--cardio-fill)'], v => fmt(v, 0))}</div>
    <div class="section-label">Seneste</div>
    <div class="list">${h.slice().reverse().slice(0, 6).map(x => { const s = x.sets[0]; return `<button class="row" data-session="${x.session.id}" type="button" style="min-height:52px"><span class="t"><b>${dayLabel(x.session.started_at)}</b><small>${[s.duration_sec ? fmtDur(s.duration_sec) : '', s.distance_km ? fmt(s.distance_km, 2) + ' km' : '', s.avg_hr ? '♥ ' + s.avg_hr : ''].filter(Boolean).join(' · ')}</small></span><span class="r">${s.distance_km && s.duration_sec ? fmtPace(paceOf(s.duration_sec, s.distance_km)) : ''}${s.is_pr ? ' 🏆' : ''}</span></button>`; }).join('')}</div>`;
}
function viewBody(){
  const pts = state.body.filter(b => b.weight_kg).map(b => ({x: new Date(b.measured_on), y: Number(b.weight_kg)})).sort((a, b) => a.x - b.x);
  if(!state.body.length) return `<div class="empty"><div class="big">⚖️</div><h2>Følg din kropsvægt</h2><p>Registrér vægt, fedtprocent, taljemål og hvilepuls — så ser du udviklingen over tid.</p><button class="btn" style="max-width:260px" data-addbody type="button">Registrér nu</button></div>`;
  const last = pts[pts.length - 1];
  const ago = pts.filter(p => p.x <= new Date(Date.now() - 28*DAY)).pop();
  const diff = last && ago ? last.y - ago.y : null;
  const waist = state.body.find(b => b.waist_cm), hr = state.body.find(b => b.resting_hr), fat = state.body.find(b => b.body_fat_pct);
  const fatPts = state.body.filter(b => b.body_fat_pct).map(b => ({x: new Date(b.measured_on), y: Number(b.body_fat_pct)})).sort((a, b) => a.x - b.x);
  return `
    <div class="stats" style="margin-top:0;margin-bottom:.8rem"><div class="stat"><div class="sl">Vægt</div><div class="sv">${last ? fmt(last.y) + '<small>kg</small>' : '–'}</div></div>
      <div class="stat"><div class="sl">4 uger</div><div class="sv">${diff == null ? '–' : (diff > 0 ? '+' : '') + fmt(diff) + '<small>kg</small>'}</div></div>
      <div class="stat"><div class="sl">${fat ? 'Fedt' : hr ? 'Hvilepuls' : 'Talje'}</div><div class="sv">${fat ? fmt(fat.body_fat_pct) + '<small>%</small>' : hr ? hr.resting_hr + '<small>bpm</small>' : waist ? fmt(waist.waist_cm) + '<small>cm</small>' : '–'}</div></div></div>
    <div class="card chart-card"><div class="chart-title"><b>Kropsvægt</b><span>${pts.length} målinger</span></div>${lineChart(pts, {color: 'var(--positive-fill)', fmtY: v => fmt(v, 1)})}</div>
    ${fatPts.length > 1 ? `<div style="height:.8rem"></div><div class="card chart-card"><div class="chart-title"><b>Fedtprocent</b><span>${fmt(fatPts[fatPts.length-1].y)} %</span></div>${lineChart(fatPts, {color: 'var(--cardio-line)', fmtY: v => fmt(v, 1)})}</div>` : ''}
    <button class="add-dashed" data-addbody type="button" style="margin-top:.8rem">+ Registrér måling</button>
    <div class="list">${state.body.slice(0, 30).map(b => `<div class="row" style="cursor:default;min-height:52px"><span class="t"><b>${dayLabel(b.measured_on)}</b><small>${[b.weight_kg ? fmt(b.weight_kg) + ' kg' : '', b.body_fat_pct ? 'fedt ' + fmt(b.body_fat_pct) + ' %' : '', b.waist_cm ? 'talje ' + fmt(b.waist_cm) + ' cm' : '', b.resting_hr ? 'hvilepuls ' + b.resting_hr : '', esc(b.note)].filter(Boolean).join(' · ')}</small></span><button class="icon-btn" data-delbody="${b.id}" type="button" aria-label="Slet" style="width:36px;height:36px;border:none;background:none;color:var(--muted)">✕</button></div>`).join('')}</div>`;
}
function bindProgress(){
  const v = $('view');
  v.querySelectorAll('#progSeg [data-p]').forEach(b => b.onclick = () => { state.ui.prog = b.dataset.p; render(); });
  const pe = v.querySelector('#progEx'); if(pe) pe.onchange = () => { state.ui.progEx = pe.value; render(); };
  const pc = v.querySelector('#progCardio'); if(pc) pc.onchange = () => { state.ui.progCardio = pc.value; render(); };
  v.querySelectorAll('[data-addbody]').forEach(b => b.onclick = openBodySheet);
  v.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => { state.ui.progEx = b.dataset.rec; render(); window.scrollTo({top: 0, behavior: 'smooth'}); });
  const eh = v.querySelector('[data-exhist]'); if(eh) eh.onclick = () => { const o = exerciseOptions('strength').find(x => x.key === state.ui.progEx); openExerciseHistory(state.ui.progEx, o ? o.name : ''); };
  v.querySelectorAll('[data-delbody]').forEach(b => b.onclick = async () => {
    if(!await confirmSheet('Slet måling?', 'Målingen slettes permanent.', 'Slet', true)) return;
    if(await db(sb.from('workout_body').delete().eq('id', b.dataset.delbody))){ state.body = state.body.filter(x => x.id !== b.dataset.delbody); saveCache(); render(); }
  });
  bindSessionRows(v);
}
function openExerciseHistory(key, name){
  const h = D.hist.get(key) || [];
  openSheet({title: name || 'Historik', full: true, body: h.length ? h.map(x => `<div class="detail-ex"><h4>${dayLabel(x.session.started_at)} <span class="muted" style="font-weight:400">· ${esc(x.session.name)}</span></h4><div class="detail-sets">${x.sets.map(st => st.kind === 'cardio'
    ? `<span class="${st.is_pr ? 'pr' : ''}">${[st.duration_sec ? fmtClock(st.duration_sec) : '', st.distance_km ? fmt(st.distance_km, 2) + ' km' : '', st.duration_sec && st.distance_km ? fmtPace(paceOf(st.duration_sec, st.distance_km)) : ''].filter(Boolean).join(' · ')}</span>`
    : `<span class="${st.set_type === 'warmup' ? 'w' : ''} ${st.is_pr ? 'pr' : ''}">${st.weight_kg != null && Number(st.weight_kg) ? fmt(st.weight_kg) + ' × ' : ''}${st.reps ?? '–'}${st.is_pr ? ' 🏆' : ''}</span>`).join('')}</div></div>`).join('') : '<p class="muted">Ingen historik endnu — det her bliver første gang! 💪</p>'});
}
function openBodySheet(){
  const last = state.body[0];
  const s = openSheet({title: 'Registrér måling', body: `
    <div class="field"><label>Dato</label><input type="date" id="bdDate" value="${isoDate(new Date())}"></div>
    <div class="field"><label>Vægt (kg)</label><input inputmode="decimal" id="bdW" placeholder="${last && last.weight_kg ? inputNum(last.weight_kg) : 'fx 78,5'}"></div>
    <div class="two"><div class="field"><label>Fedtprocent (%)</label><input inputmode="decimal" id="bdFat" placeholder="${last && last.body_fat_pct ? inputNum(last.body_fat_pct) : 'valgfri'}"></div>
    <div class="field"><label>Talje (cm)</label><input inputmode="decimal" id="bdWaist" placeholder="valgfri"></div></div>
    <div class="field"><label>Hvilepuls</label><input inputmode="numeric" id="bdHr" placeholder="valgfri"></div>
    <div class="field"><label>Note</label><input id="bdNote" placeholder="valgfri"></div>`,
    foot: `<button class="btn" data-save type="button">Tilføj måling</button>`});
  setTimeout(() => s.q('#bdW').focus(), 300);
  s.q('[data-save]').onclick = async () => {
    const row = {measured_on: s.q('#bdDate').value || isoDate(new Date()), weight_kg: num(s.q('#bdW').value), waist_cm: num(s.q('#bdWaist').value), body_fat_pct: num(s.q('#bdFat').value), resting_hr: int(s.q('#bdHr').value), note: s.q('#bdNote').value.trim()};
    if(row.body_fat_pct != null && (row.body_fat_pct < 2 || row.body_fat_pct > 70)){ showToast('Fedtprocent skal være mellem 2 og 70'); return; }
    if(row.weight_kg == null && row.waist_cm == null && row.resting_hr == null && row.body_fat_pct == null){ showToast('Udfyld mindst ét felt'); return; }
    const r = await db(sb.from('workout_body').insert(row).select().single(), 'Målingen er gemt');
    if(!r) return;
    state.body.push(r); state.body.sort((a, b) => b.measured_on.localeCompare(a.measured_on) || b.created_at.localeCompare(a.created_at));
    saveCache(); render(); s.close();
  };
}

/* =========================================================
   Indstillinger
   ========================================================= */
// Tema styres af Grundindstillinger (bronimo-settings.js), fælles for alle familiens apps
function openSettings(){
  const st = Object.assign({}, state.settings);
  const own = state.exercises.filter(e => e.user_id);
  const s = openSheet({title: 'Indstillinger', body: `
    <div class="field"><label>Ugemål (træninger pr. uge)</label><div class="stepper"><button type="button" data-g="-1">−</button><input id="stGoal" value="${st.weekly_goal}" readonly><button type="button" data-g="1">+</button></div></div>
    <div class="field"><label>Standard pause mellem sæt</label><div class="seg" id="stRest" style="margin:0">${[60, 90, 120, 180].map(x => `<button type="button" data-r="${x}" class="${x === st.default_rest_sec ? 'on' : ''}">${fmtClock(x)}</button>`).join('')}</div></div>
    <label class="toggle-row"><span>Lyd ved pause-slut og rekorder<small>Telefonen vibrerer også (Android)</small></span><span class="switch"><input type="checkbox" id="stSound" ${st.sound ? 'checked' : ''}><span></span></span></label>
    <div class="list" style="margin-bottom:1rem">
      <button class="row" data-notif type="button"><span class="ic">🔔</span><span class="t"><b>Notifikationer</b><small>${[state.settings.remind_enabled ? 'Påmindelse kl. ' + state.settings.remind_time : '', state.settings.quote_enabled ? 'Citat kl. ' + state.settings.quote_time : ''].filter(Boolean).join(' · ') || 'Påmindelse om at træne og dagens citat'}</small></span><span class="chev">›</span></button>
      <button class="row" data-hidden type="button"><span class="ic">🙈</span><span class="t"><b>Skjulte øvelser</b><small>${(state.settings.hidden_exercises || []).length ? state.settings.hidden_exercises.length + ' skjult fra oversigten' : 'Vælg øvelser, du ikke vil se i oversigten'}</small></span><span class="chev">›</span></button>
    </div>
    <div class="section-label">Mine øvelser</div>
    <div class="list" style="margin-bottom:1rem">${own.map(e => `<button class="row" data-ex="${e.id}" type="button" style="min-height:52px"><span class="t"><b>${esc(e.name)}</b><small>${esc([e.kind === 'cardio' ? 'Cardio' : 'Styrke', e.muscle, e.equipment].filter(Boolean).join(' · '))}</small></span><span class="chev">›</span></button>`).join('')}
      <button class="row" data-newex type="button" style="min-height:52px;color:var(--accent);font-weight:600">+ Ny øvelse</button></div>
    <div class="section-label">Grundindstillinger</div>
    <div class="card" id="baseSettings" style="padding:.9rem 1rem;margin-bottom:1rem"></div>
    <p class="muted" style="text-align:center;margin-top:1rem;font-size:.76rem">Træning${state.me ? ' · logget ind som ' + esc(state.me) : ''} · samme konto som familiens andre apps</p>
  `, onClose: saveSettings});
  function saveSettings(){
    const changed = st.weekly_goal !== state.settings.weekly_goal || st.default_rest_sec !== state.settings.default_rest_sec || st.sound !== state.settings.sound;
    if(changed) saveSettingsPatch({weekly_goal: st.weekly_goal, default_rest_sec: st.default_rest_sec, sound: st.sound});
  }
  s.qa('[data-g]').forEach(b => b.onclick = () => { st.weekly_goal = Math.min(14, Math.max(1, st.weekly_goal + (+b.dataset.g))); s.q('#stGoal').value = st.weekly_goal; });
  s.qa('#stRest [data-r]').forEach(b => b.onclick = () => { st.default_rest_sec = +b.dataset.r; s.qa('#stRest button').forEach(x => x.classList.toggle('on', x === b)); });
  s.q('#stSound').onchange = e => { st.sound = e.target.checked; if(st.sound){ unlockAudio(); const prev = state.settings.sound; state.settings.sound = true; beep(false); state.settings.sound = prev; } };
  s.qa('[data-ex]').forEach(b => b.onclick = () => openOwnExercise(b.dataset.ex, s));
  s.q('[data-notif]').onclick = () => { s.close(); openNotifications(); };
  s.q('[data-hidden]').onclick = () => { s.close(); openHiddenExercises(); };
  s.q('[data-newex]').onclick = () => { s.close(); openExerciseEditor({}, () => { showToast('Øvelsen er oprettet'); openSettings(); }); };
  if(window.BronimoSettings) BronimoSettings.mount(s.q('#baseSettings'), {sb, onLogout: async () => {
    if(state.active && !await confirmSheet('Log ud?', 'Du har en træning i gang. Den bliver liggende på denne telefon.', 'Log ud')){ s.q('[data-bs-act="logout"]').disabled = false; return; }
    await sb.auth.signOut({ scope: 'local' }); ls.del('traening-cache'); location.reload();
  }});
}
/* ---------- Skjulte øvelser ---------- */
function openHiddenExercises(){
  const set = hiddenSet(), start = [...set].sort().join();
  let query = '';
  const s = openSheet({title: 'Skjulte øvelser', full: true, body: `
    <p class="muted" style="margin:0 0 .8rem">Slå fra for de øvelser, du ikke vil se, når du vælger øvelser. De forsvinder ikke — du kan stadig søge dem frem, og din historik bevares.</p>
    <input class="search" id="hxSearch" placeholder="Søg øvelse …" type="search" autocomplete="off">
    <div id="hxList" style="margin-top:.8rem"></div>`,
    foot: `<button class="btn secondary" data-all type="button">Vis alle</button>`,
    onClose: () => { if([...set].sort().join() !== start) saveSettingsPatch({hidden_exercises: [...set]}); }});
  const draw = () => {
    const q = query.toLowerCase().trim();
    const groups = new Map();
    for(const e of state.exercises.filter(x => !x.archived && (!q || x.name.toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name, 'da'))){
      const g = e.muscle || 'Andet'; if(!groups.has(g)) groups.set(g, []); groups.get(g).push(e);
    }
    const order = [...MUSCLES, 'Andet'];
    s.q('#hxList').innerHTML = `<div class="list">${[...groups.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([g, arr]) => `<div class="pick-head">${esc(g)} <span style="float:right;text-transform:none;letter-spacing:0">${arr.filter(e => !set.has(e.id)).length}/${arr.length} vises</span></div>` + arr.map(e => `
      <label class="row" style="min-height:56px;cursor:pointer;${set.has(e.id) ? 'opacity:.55' : ''}">${exThumb(e.name, e.kind, 40)}<span class="t"><b>${esc(e.name)}</b><small>${esc([e.equipment, e.user_id ? 'Egen' : ''].filter(Boolean).join(' · '))}</small></span>
        <span class="switch"><input type="checkbox" data-hx="${e.id}" ${set.has(e.id) ? '' : 'checked'}><span></span></span></label>`).join('')).join('')}</div>`;
  };
  draw();
  s.q('#hxSearch').addEventListener('input', e => { query = e.target.value; draw(); });
  s.body.addEventListener('change', e => { const id = e.target.dataset.hx; if(!id) return; e.target.checked ? set.delete(id) : set.add(id); const y = s.body.scrollTop; draw(); s.body.scrollTop = y; });
  s.q('[data-all]').onclick = () => { set.clear(); draw(); };

}

/* ---------- Notifikationer (push) ---------- */
const PUSH_FN = SUPABASE_URL + '/functions/v1/traening-push';
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function b64ToUint8(b64){
  const padding = '='.repeat((4 - b64.length % 4) % 4);
  const raw = atob((b64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}
async function pushState(){
  if(!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return {supported: false};
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('sw')), 5000))]);
  const sub = await reg.pushManager.getSubscription();
  let row = null;
  if(sub){ const { data } = await sb.from('workout_push_subscriptions').select('id').eq('endpoint', sub.endpoint).maybeSingle(); row = data; }
  return {supported: true, reg, sub, row, permission: Notification.permission};
}
async function enablePush(){
  const perm = await Notification.requestPermission();
  if(perm !== 'granted') throw new Error(perm === 'denied' ? 'denied' : 'dismissed');
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await (await fetch(PUSH_FN + '?action=key')).json();
  let sub = await reg.pushManager.getSubscription();
  if(!sub) sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64ToUint8(publicKey)});
  const j = sub.toJSON();
  const { error } = await sb.from('workout_push_subscriptions').upsert({endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 200)}, {onConflict: 'endpoint'});
  if(error) throw error;
}
async function disablePush(st){
  if(st.sub){ await sb.from('workout_push_subscriptions').delete().eq('endpoint', st.sub.endpoint); await st.sub.unsubscribe().catch(() => {}); }
}
const REMIND_WHEN = [['planned', 'Dage med plan', 'Kun på de ugedage, hvor en af dine planer står på programmet.'], ['always', 'Hver dag', 'Hver dag, hvor du ikke har trænet endnu.'], ['behind', 'Når jeg er bagud', 'Kun når du er ved at misse dit ugemål, fx fredag med 2 træninger tilbage.']];
function openNotifications(){
  const s = openSheet({title: 'Notifikationer', full: true, body: '<p class="muted">Henter…</p>'});
  const draw = async () => {
    const st = await pushState().catch(() => ({supported: false}));
    if(s.closed) return;
    const S = state.settings, phoneOn = !!(st.supported && st.sub && st.row && st.permission === 'granted');
    let phone;
    if(!st.supported){
      const iosHow = `<div class="list" style="margin:.6rem 0 1rem">
          <div class="row" style="cursor:default"><span class="ic">1️⃣</span><span class="t"><b>Åbn ${esc(location.host)} i Safari</b></span></div>
          <div class="row" style="cursor:default"><span class="ic">2️⃣</span><span class="t"><b>Del-knappen → Føj til hjemmeskærm</b></span></div>
          <div class="row" style="cursor:default"><span class="ic">3️⃣</span><span class="t"><b>Åbn Træning fra ikonet</b><small>og kom tilbage hertil</small></span></div></div>`;
      phone = isIOS() && !isStandalone()
        ? `<div class="card pad" style="margin-bottom:1rem"><b>📱 Læg appen på hjemmeskærmen først</b><p class="muted" style="margin:.3rem 0 0">På iPhone kan kun apps på hjemmeskærmen få notifikationer (iOS 16.4 eller nyere).</p>${iosHow}</div>`
        : `<div class="card pad" style="margin-bottom:1rem"><b>Notifikationer understøttes ikke her</b><p class="muted" style="margin:.3rem 0 0">${isIOS() ? 'Slet ikonet på hjemmeskærmen og læg det på igen fra Safari. Kræver iOS 16.4 eller nyere.' : 'Brug Chrome på Android, eller læg appen på hjemmeskærmen.'}</p></div>`;
    } else {
      phone = `${st.permission === 'denied' ? `<div class="card pad" style="margin-bottom:.8rem"><b>🚫 Notifikationer er blokeret</b><p class="muted" style="margin:.3rem 0 0">${isIOS() ? 'Gå til iPhonens Indstillinger → Notifikationer → Træning og slå "Tillad notifikationer" til.' : 'Tillad notifikationer for siden i browserens indstillinger.'}</p></div>` : ''}
        <label class="toggle-row"><span>🔔 Notifikationer på denne telefon<small>${phoneOn ? 'Slået til' : 'Slå til for at få beskederne herunder'}</small></span><span class="switch"><input type="checkbox" id="nfPhone" ${phoneOn ? 'checked' : ''}><span></span></span></label>`;
    }
    s.body.innerHTML = `
      ${phone}
      <div class="section-label">Påmindelse om at træne</div>
      <label class="toggle-row"><span>💪 Husk mig på at træne<small>Kun hvis du ikke allerede har trænet den dag</small></span><span class="switch"><input type="checkbox" id="nfRemind" ${S.remind_enabled ? 'checked' : ''}><span></span></span></label>
      <div id="nfRemindOpts" class="${S.remind_enabled ? '' : 'hidden'}">
        <div class="field"><label>Hvornår</label><div class="seg" id="nfWhen" style="margin:0">${REMIND_WHEN.map(([k, l]) => `<button type="button" data-w="${k}" class="${S.remind_when === k ? 'on' : ''}">${l}</button>`).join('')}</div>
          <p class="muted" id="nfWhenHelp" style="margin:.45rem .2rem 0;font-size:.8rem">${REMIND_WHEN.find(x => x[0] === S.remind_when)[2]}</p></div>
        <div class="field"><label>Klokken</label><input type="time" id="nfRemindTime" value="${esc(S.remind_time)}"></div>
      </div>
      <div class="section-label">Dagens motivation</div>
      <label class="toggle-row"><span>✨ Dagligt motivationscitat<small>Som notifikation og øverst på forsiden</small></span><span class="switch"><input type="checkbox" id="nfQuote" ${S.quote_enabled ? 'checked' : ''}><span></span></span></label>
      <div id="nfQuoteOpts" class="${S.quote_enabled ? '' : 'hidden'}">
        <div class="field"><label>Klokken</label><input type="time" id="nfQuoteTime" value="${esc(S.quote_time)}"></div>
        ${typeof quoteOfDay === 'function' ? (q => `<div class="quote-card" style="margin:0 0 1rem"><span class="qm">“</span>${esc(q.text)}${q.author ? `<small>— ${esc(q.author)}</small>` : ''}</div>`)(quoteOfDay()) : ''}
      </div>
      ${(S.remind_enabled || S.quote_enabled) && !phoneOn && st.supported ? '<p class="muted" style="margin:0 0 1rem">⚠️ Slå "Notifikationer på denne telefon" til øverst for at få beskederne.</p>' : ''}
      ${phoneOn ? `<div class="btns"><button class="btn secondary" data-test="remind" type="button">Send testbesked</button>${S.quote_enabled ? '<button class="btn secondary" data-test="quote" type="button">Test citat</button>' : ''}</div>` : ''}
      <p class="muted" style="font-size:.76rem;margin-top:1rem">Påmindelser og citat gælder alle dine telefoner med notifikationer slået til. Tidspunktet er dansk tid og kan forsinkes op til 15 minutter.</p>`;
    const ph = s.q('#nfPhone');
    if(ph) ph.onchange = async () => {
      ph.disabled = true;
      try{
        if(ph.checked){ await enablePush(); showToast('Notifikationer er slået til'); if(!S.remind_enabled && !S.quote_enabled) await saveSettingsPatch({remind_enabled: true}); }
        else { await disablePush(st); showToast('Notifikationer er slået fra på denne telefon'); }
      }catch(err){ showToast(err.message === 'denied' ? 'Notifikationer er blokeret i telefonens indstillinger' : err.message === 'dismissed' ? 'Du skal trykke "Tillad"' : 'Det lykkedes ikke: ' + (err.message || err)); }
      draw();
    };
    s.q('#nfRemind').onchange = e => { saveSettingsPatch({remind_enabled: e.target.checked}); draw(); };
    s.q('#nfQuote').onchange = e => { saveSettingsPatch({quote_enabled: e.target.checked}); draw(); };
    s.qa('#nfWhen [data-w]').forEach(b => b.onclick = () => {
      saveSettingsPatch({remind_when: b.dataset.w});
      s.qa('#nfWhen button').forEach(x => x.classList.toggle('on', x === b));
      s.q('#nfWhenHelp').textContent = REMIND_WHEN.find(x => x[0] === b.dataset.w)[2];
      if(b.dataset.w === 'planned' && !state.plans.some(p => (p.weekdays || []).length)) showToast('Tip: vælg faste dage på dine planer, så du får påmindelser på de dage');
    });
    const tt = (id, key) => { const el = s.q(id); if(el) el.onchange = () => { if(el.value) saveSettingsPatch({[key]: el.value.slice(0, 5)}); }; };
    tt('#nfRemindTime', 'remind_time'); tt('#nfQuoteTime', 'quote_time');
    s.qa('[data-test]').forEach(b => b.onclick = async () => {
      const label = b.textContent; b.disabled = true; b.textContent = 'Sender…';
      try{
        const { data: { session } } = await sb.auth.getSession();
        const r = await (await fetch(PUSH_FN, {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token}, body: JSON.stringify({action: 'test', kind: b.dataset.test})})).json();
        showToast(r.sent ? 'Testbesked sendt — den dukker op om et øjeblik' : 'Kunne ikke sende testbesked');
      }catch{ showToast('Kunne ikke sende testbesked'); }
      b.disabled = false; b.textContent = label;
    });
  };
  draw();
}

/* ---------- Åbnet fra en notifikation (?plan=… / ?start=1) ---------- */
function handleLaunch(search){
  const p = new URLSearchParams(search || location.search);
  if(!p.has('plan') && !p.has('start')) return;
  history.replaceState(null, '', location.pathname);
  if(state.active) return openWorkout();
  const plan = p.get('plan') && state.plans.find(x => x.id === p.get('plan'));
  if(plan) openPlanDetail(plan.id); else openStartSheet();
}
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if(e.data && e.data.type === 'open' && booted) handleLaunch(new URL(e.data.url, location.href).search); });

function openOwnExercise(id, parent){
  const e = D.exById.get(id); if(!e) return;
  const used = (D.hist.get(id) || []).length;
  const s = openSheet({title: e.name, body: `<p class="muted">${used ? `Brugt i ${used} træning${used === 1 ? '' : 'er'}.` : 'Ikke brugt endnu.'}</p>
    <div class="btns"><button class="btn secondary" data-edit type="button">Redigér</button><button class="btn danger" data-del type="button">Slet</button></div>`});
  s.q('[data-edit]').onclick = () => { s.close(); parent.close(); openExerciseEditor(e, () => { showToast('Gemt'); openSettings(); }); };
  s.q('[data-del]').onclick = async () => { if(await deleteOwnExercise(id)){ s.close(); parent.close(); openSettings(); } };

}

/* =========================================================
   Login & opstart
   ========================================================= */
function showAuth(msg){
  $('auth').classList.remove('hidden'); $('app').classList.add('hidden');
  if(msg) $('authError').textContent = msg;
}
function showApp(){ $('auth').classList.add('hidden'); $('app').classList.remove('hidden'); render(); if(state.active) renderActiveBar(); }
let booted = false;
async function boot(session){
  showApp();
  if(booted) return; booted = true;
  state.userId = session && session.user ? session.user.id : null;
  const { data: name, error } = await sb.rpc('my_display_name');
  if(!error){
    if(!name){ await sb.auth.signOut({ scope: 'local' }); booted = false; showAuth('Din konto har ikke adgang endnu. Bed om at blive tilføjet.'); return; }
    state.me = name; ls.set('traening-me', name);
    if(window.BronimoPasskey) BronimoPasskey.offer(sb);
    if(window.BronimoSettings) BronimoSettings.init(sb);
  }
  await refresh();
  handleLaunch();
}

loadCache();
if(!window.supabase || typeof window.supabase.createClient !== 'function'){
  if(ls.get('traening-cache', null)){ showApp(); showToast('Offline — viser seneste kendte data'); }
  else showAuth('Kunne ikke indlæse — tjek internetforbindelsen og genindlæs siden.');
} else {
  let recoveryMode = /type=recovery/.test(location.hash + location.search);
  // Supabase sletter selv nøglen, når man er logget ud eller login er ugyldigt
  const storedLogin = () => !!localStorage.getItem('sb-' + new URL(SUPABASE_URL).hostname.split('.')[0] + '-auth-token');
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { experimental: { passkey: true } } });
  const showRecovery = () => {
    $('auth').classList.remove('hidden'); $('app').classList.add('hidden');
    $('loginCard').classList.add('hidden'); $('recoveryCard').classList.remove('hidden');
    setTimeout(() => $('newPassword').focus(), 100);
  };
  const hashErr = new URLSearchParams(location.hash.slice(1)).get('error_description');
  if(hashErr){ recoveryMode = false; history.replaceState(null, '', location.pathname); showAuth('Linket virker ikke længere (' + hashErr.replace(/\+/g, ' ') + '). Bed om et nyt med "Glemt adgangskode?".'); }
  // Vis det gemte med det samme i stedet for at vente på, at login fornyes over nettet
  if(!recoveryMode && !hashErr && storedLogin() && ls.get('traening-cache', null)) showApp();
  sb.auth.onAuthStateChange((event, session) => {
    if(event === 'PASSWORD_RECOVERY'){ recoveryMode = true; showRecovery(); return; }
    if(session && recoveryMode){ showRecovery(); return; }
    if(session) setTimeout(() => boot(session), 0);
    else if(storedLogin() && ls.get('traening-cache', null)) showApp(); // login kunne ikke fornyes lige nu (dårlig dækning): vis det gemte
    else { booted = false; showAuth(); }
  });
  const doLogin = async () => {
    const email = $('authEmail').value.trim(), password = $('authPassword').value;
    $('authError').classList.remove('ok');
    if(!email || !password){ $('authError').textContent = 'Udfyld e-mail og adgangskode.'; return; }
    $('authError').textContent = 'Logger ind…';
    const { error } = await sb.auth.signInWithPassword({email, password});
    $('authError').textContent = error ? (error.message === 'Invalid login credentials' ? 'Forkert e-mail eller adgangskode.' : error.message) : '';
  };
  $('authLoginBtn').addEventListener('click', doLogin);
  if(window.BronimoPasskey) BronimoPasskey.attachLogin(sb, { after: $('authLoginBtn'), msg: t => { $('authError').classList.remove('ok'); $('authError').textContent = t; } });
  $('authPassword').addEventListener('keydown', e => { if(e.key === 'Enter') doLogin(); });
  $('authForgotBtn').addEventListener('click', async () => {
    const email = $('authEmail').value.trim(), el = $('authError'); el.classList.remove('ok');
    if(!email || !email.includes('@')){ el.textContent = 'Skriv din e-mail i feltet ovenfor og tryk igen.'; $('authEmail').focus(); return; }
    el.textContent = 'Sender mail…';
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if(error){ el.textContent = /rate|seconds|limit/i.test(error.message) ? 'Der er sendt for mange mails lige nu — vent lidt og prøv igen.' : error.message; return; }
    el.classList.add('ok'); el.textContent = `Hvis ${email} har en konto, er der sendt en mail med et link til at vælge ny adgangskode. Tjek også spam.`;
  });
  const saveNewPassword = async () => {
    const p1 = $('newPassword').value, p2 = $('newPassword2').value, el = $('recoveryError');
    if(p1.length < 6){ el.textContent = 'Adgangskoden skal være mindst 6 tegn.'; return; }
    if(p1 !== p2){ el.textContent = 'De to adgangskoder er ikke ens.'; return; }
    el.textContent = 'Gemmer…';
    const { error } = await sb.auth.updateUser({ password: p1 });
    if(error){ el.textContent = /different from the old/i.test(error.message) ? 'Vælg en anden adgangskode end den gamle.' : error.message; return; }
    recoveryMode = false; history.replaceState(null, '', location.pathname);
    $('recoveryCard').classList.add('hidden'); $('loginCard').classList.remove('hidden');
    const { data } = await sb.auth.getSession();
    booted = false; boot(data.session);
    showToast('Ny adgangskode gemt — du er logget ind');
  };
  $('recoverySaveBtn').addEventListener('click', saveNewPassword);
  $('newPassword2').addEventListener('keydown', e => { if(e.key === 'Enter') saveNewPassword(); });
  $('authSignupBtn').addEventListener('click', async () => {
    const email = $('authEmail').value.trim(), password = $('authPassword').value;
    if(!email || password.length < 6){ $('authError').textContent = 'Skriv e-mail og en adgangskode på mindst 6 tegn.'; return; }
    $('authError').textContent = 'Opretter konto…';
    const { error } = await sb.auth.signUp({email, password});
    $('authError').textContent = error ? error.message : 'Konto oprettet — tjek din mail og log så ind.';
  });
}

// Ingen zoom i appen: Safari ignorerer user-scalable=no, så knib-zoom stoppes her
['gesturestart', 'gesturechange'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), {passive: false}));
document.addEventListener('touchmove', e => { if(e.touches.length > 1) e.preventDefault(); }, {passive: false});

if('serviceWorker' in navigator){
  const SW = navigator.serviceWorker;
  // Appen åbner fra telefonens lager. Er der kommet en ny version, genindlæses siden, når man ikke er midt i noget.
  // Browseren kan geninstallere den samme version (fx efter et mislykket tjek uden net), så der sammenlignes på lagerets navn.
  const version = async () => (await caches.keys()).filter(k => /^traening-v\d+$/.test(k)).join();
  const loaded = SW.controller ? version() : null; // null: første besøg, siden er lige hentet fra nettet
  let updated = false;
  const useNewVersion = () => {
    if(!updated || sheets.length || !$('workout').classList.contains('hidden') || $('app').classList.contains('hidden')) return;
    updated = false; location.reload();
  };
  SW.addEventListener('controllerchange', async () => { if(loaded && await loaded !== await version()){ updated = true; useNewVersion(); } });
  document.addEventListener('visibilitychange', () => {
    if(document.visibilityState !== 'visible') return;
    useNewVersion();
    SW.getRegistration().then(r => r && r.update()).catch(() => {});
  });
  window.addEventListener('load', () => SW.register('sw.js', {updateViaCache: 'none'}).catch(err => console.error('Service worker fejlede:', err)));
}
