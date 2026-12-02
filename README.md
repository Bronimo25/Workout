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
  - Tilføj/erstat/flyt øvelser undervejs, noter pr. øvelse, minimér og fortsæt senere
  - Træningen ligger på telefonen indtil du gemmer, og gemmes i kø hvis der ikke er dækning
- **Afslut**: RPE 1–10, dagsform, kropsvægt, noter, ret start/varighed, opdatér planen med dagens vægte eller gem som ny plan
- **Historik**: kalender (styrke/cardio-farver), alle træninger pr. måned, detaljer med alle sæt, gentag, gem som plan, redigér, slet
- **Fremskridt**: estimeret 1RM pr. øvelse, ugentlig volumen, sæt pr. muskelgruppe, rekordliste, cardio-distance/tempo,
  km pr. uge, træningstid pr. uge og kropsvægt/talje/hvilepuls
- Egne øvelser, ugemål, standardpause, lyd, lys/mørk tilstand. Kan installeres på hjemmeskærmen (PWA)

## Database
Se `supabase/schema.sql` (migration `workout_schema`).
