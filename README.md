# Træning

Personlig træningsapp til styrke og cardio — bygget til mobilen.

Samme opsætning som Indkøb og Budgetoverblik: ingen build (`index.html` + `style.css` + `app.js`), hostes på GitHub Pages,
data i Supabase-projektet `budgetoverblik` (tabellerne `workout_*`) og login med samme konto. Kun e-mails i `allowed_users` har adgang,
og alle træningsdata er personlige (RLS på `auth.uid()`).

## Funktioner
- **I dag**: ugemål med ring og 🔥-stime (uger i træk), ugens dage, dagens plan med ét tryk, ugens volumen/km/kropsvægt
- **Planer**: byg dine egne (sæt × reps × kg, pause pr. øvelse, cardio med minutter/km, noter, faste ugedage)
  eller start fra skabeloner (Helkrop A/B, Push, Pull, Ben, 5×5, Kettlebell-cirkel, Rolig løbetur, Intervalløb, Cardio + core)
- **Aktiv træning** (fuld skærm, skærmen holdes tændt):
  - Vægt og reps udfyldes automatisk fra sidste gang, "Forrige"-kolonne og forslag om progression (↑ Prøv 67,5 kg)
  - Tryk ✓ = sæt færdigt → pause-timer med lyd/vibration (−15/+15/spring over)
  - Sættyper: opvarmning (O), dropsæt (D), til failure (F) — tryk på sætnummeret
  - Cardio med stopur, distance, puls og kcal — tempo (min/km) og km/t beregnes live
  - 🏆 Rekorder opdages automatisk (tungeste vægt, estimeret 1RM, flest reps, længste distance, hurtigste tempo)
  - **⇄ Byt**: op til 5 forslag, der rammer omtrent de samme muskler, med filter på udstyr. Vælg "Kun i dag" eller "Også i planen".
    Færdige sæt bliver stående på den gamle øvelse. Virker også uden dækning, og knappen findes også i plan-editoren
  - Tilføj/flyt øvelser undervejs, noter pr. øvelse, minimér og fortsæt senere
  - Træningen ligger på telefonen indtil du gemmer, og gemmes i kø hvis der ikke er dækning
- **Afslut**: RPE 1–10, dagsform, kropsvægt, noter, ret start/varighed, opdatér planen med dagens vægte eller gem som ny plan
- **Historik**: kalender (styrke/cardio-farver), alle træninger pr. måned, detaljer med alle sæt, gentag, gem som plan, redigér, slet
- **Fremskridt**: estimeret 1RM pr. øvelse, ugentlig volumen, sæt pr. muskelgruppe, rekordliste, cardio-distance/tempo,
  km pr. uge, træningstid pr. uge og kropsvægt/fedtprocent/talje/hvilepuls
- **Øvelseskartotek** med 72 øvelser. Hver har en dansk forklaring (muskler, trin, tips) og billeder af start-/slutposition
  (68 af dem, fra [free-exercise-db](https://github.com/yuhonas/free-exercise-db), public domain). Tryk på ⓘ eller på øvelsens billede
- **Notifikationer** (Indstillinger → Notifikationer): påmindelse om at træne (dage med plan / hver dag / når du er bagud
  med ugemålet) på et valgfrit tidspunkt — kun hvis du ikke allerede har trænet — og et dagligt motivationscitat,
  som også vises på forsiden. Kræver at appen er lagt på hjemmeskærmen på iPhone (iOS 16.4+)
- **Skjulte øvelser**: skjul kartotek-øvelser, du ikke bruger, fra oversigten (de kan stadig søges frem)
- Egne øvelser, ugemål, standardpause, lyd, lys/mørk tilstand. Kan installeres på hjemmeskærmen (PWA)

## Filer
- `exinfo.js` — forklaringer og billedstier til de indbyggede øvelser (nøgle = navn)
- `exswap.js` — reglerne bag forslagene i "Byt øvelse"
- `quotes.js` — dagens motivationscitat (samme liste ligger i edge function'en)
- `supabase/functions/traening-push/` — edge function der sender notifikationer (pg_cron hvert kvarter)
- `img/ex/` — øvelsesbilleder (komprimeret til 480 px)

## Nye versioner
Appen åbner fra telefonens lager (service worker), så den virker uden dækning. Hæv derfor altid `CACHE_NAME` i `sw.js`
(og `?v=` i `index.html`), når en fil ændres. Ellers får telefonerne ikke den nye version.

Et merge til `main` udruller automatisk via GitHub Pages (Actions → "pages build and deployment"). Hænger kørslen i kø, og kan den
hverken stoppes eller genstartes, så starter næste ændring på `main` en ny.

## Database
Se `supabase/schema.sql` (migration `workout_schema`).
