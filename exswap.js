/* Forslag til "Byt øvelse": finder øvelser, der rammer omtrent de samme muskler. Ingen net og ingen data ud af telefonen.
   Musklerne læses af teksten i exinfo.js ("primære · sekundære"); egne øvelser uden tekst bruger deres muskelgruppe. */
const SWAP_FAMILIES = [ // samme slags bevægelse vejer tungere end blot samme muskel
  ['bænkpres', 'skråbænkpres med håndvægte', 'skråbænkpres med stang', 'håndvægtspres', 'armstrækninger', 'dips'],
  ['cable flyes', 'pec deck'],
  ['dødløft', 'rumænsk dødløft', 'hyperextensions', 'kettlebell swing', 'hip thrust'],
  ['pull-ups', 'chin-ups', 'lat pulldown'],
  ['bøjet roning', 'enarms-roning', 'siddende kabelroning', 't-bar roning'],
  ['face pulls', 'reverse flyes'],
  ['squat', 'front squat', 'goblet squat', 'benpres', 'hack squat'],
  ['bulgarsk split squat', 'udfald', 'step-ups'],
  ['lægløft', 'siddende lægløft'],
  ['militærpres', 'skulderpres med håndvægte', 'arnold press'],
  ['biceps curl', 'hammer curl', 'preacher curl'],
  ['triceps pushdown', 'fransk pres', 'skull crushers'],
  ['hanging leg raise', 'ab wheel', 'cable crunch', 'russian twist'],
  ['planke', 'dead bug', 'mountain climbers', 'ab wheel'],
  ['clean & press', 'thrusters', 'wall balls', 'burpees', 'box jumps'],
  ['løb', 'løbebånd', 'intervalløb', 'gåtur'],
  ['cykling', 'spinning'],
  ['crosstrainer', 'trappemaskine', 'romaskine', 'skierg'],
];
const SWAP_MUSCLES = [
  ['bryst', /bryst/], ['forside skulder', /forside skulder/], ['bagside skulder', /bagside skulder/], ['skuldre', /skuldre|side af skulder/],
  ['triceps', /triceps/], ['biceps', /biceps/], ['lats', /lats|^ryg/], ['midtryg', /midtryg|midt- og|øvre ryg|^ryg/], ['lænd', /lænd/], ['trapez', /trapez/],
  ['forlår', /forlår/], ['baglår', /baglår/], ['inderlår', /inderlår/], ['baller', /baller/], ['læg', /(^|, )læg/], ['ben', /(^|, )ben/],
  ['mave', /mave/], ['core', /core/], ['greb', /greb|underarme/], ['helkrop', /helkrop/], ['kondition', /kondition/],
];
const SWAP_GROUPS = {ben: ['forlår', 'baglår', 'baller'], arme: ['biceps', 'triceps'], core: ['mave', 'core']};
function swapMuscles(ex){
  const inf = infoOf(ex.name), read = t => SWAP_MUSCLES.filter(m => m[1].test(t)).map(m => m[0]);
  const group = String(ex.muscle || '').toLowerCase();
  if(!inf) return {main: SWAP_GROUPS[group] || read(group), also: []};
  const [main, also = ''] = inf.muscles.toLowerCase().split(' · ');
  const m = read(main);
  return {main: m, also: read(also).filter(x => !m.includes(x))};
}
// Bedste først. close = rammer omtrent det samme; ellers kun samme muskelgruppe eller delvist samme muskler
function swapSuggestions(ref, list, tried = () => false){
  const a = swapMuscles(ref), name = ref.name.toLowerCase();
  const fam = SWAP_FAMILIES.filter(f => f.includes(name));
  const both = (x, y) => x.filter(m => y.includes(m));
  const found = list.filter(e => e.kind === ref.kind && e.name.toLowerCase() !== name).map(e => {
    const b = swapMuscles(e), n = e.name.toLowerCase();
    const score = both(a.main, b.main).length*3 + both(a.main, b.also).length + both(a.also, b.main).length + both(a.also, b.also).length*.5
      + (e.muscle === ref.muscle ? 1 : 0) + (fam.some(f => f.includes(n)) ? 4 : 0) - b.main.filter(m => !a.main.includes(m)).length;
    const shared = both([...a.main, ...a.also], [...b.main, ...b.also]);
    return {ex: e, shared, score: score + (tried(e) ? .5 : 0), close: score >= 4 && shared.length > 0};
  }).sort((x, y) => y.close - x.close || y.score - x.score || x.ex.name.localeCompare(y.ex.name, 'da'));
  const same = found.filter(x => x.shared.length);
  return same.length ? same : found.filter(x => x.ex.muscle === ref.muscle); // fx Adduktor: ingen anden øvelse rammer inderlåret
}
