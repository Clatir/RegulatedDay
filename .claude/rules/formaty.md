---
paths:
  - "src/shared/format.ts"
  - "src/shared/dateInput.ts"
  - "src/renderer/features/calendar/DaysDialog.tsx"
  - "src/renderer/features/routines/routineUses.ts"
  - "src/renderer/lib/thingKinds.ts"
  - "src/renderer/lib/shortcuts.ts"
---

# Formaty i słowa interfejsu (UX16)

Źródło prawdy: D565 P24, specyfikacja „Konwencje interfejsu” (Czas i długość, Liczniki, Puste stany, Skróty).

- Formaty i słowa (UX16, D565 P24): data DD.MM.RRRR wszędzie (`plDate`; chwila – `plDateTime`, „21.11.2026 14:30”), każde pole daty to `parseDate` (kropki, myślniki, ukośniki, osiem cyfr, „3.01”; D660: cyfry w polu daty to zawsze data – 4 = DDMM, 3 = D + MM, 6 = DDMMRR; „dziś”, „jutro”, „pojutrze”, dzień tygodnia z `weekdayWords.ts` (wspólny z szybkim zapisem; najbliższy od jutra, wstecz tylko z `back` – eksport CSV; `past` zmienia tylko rok daty bez roku; bez dzisiejszej daty ISO słowa i „+N” odmawiają), „+N” / „-N” do 999 dni; `typedDmy` zamienia tylko 8 cyfr, a `DaysDialog` traktuje cyfry krótsze niż 8 przy pisaniu jak tekst niebędący datą (pole złe, nic nie wybrane), a po opuszczeniu pola lub Enter zamienia je na DD.MM.RRRR i wybiera (blur nie przesuwa miesiąca, Enter tak; przycisk akcji liczy według rozliczenia i rozlicza pola przy kliknięciu, `onPick` dostaje dni z okna – `rangeOf`; `maxLength` 12), a szybki zapis nie przyjmuje cyfr; `dateInput` – pola „Od”/„Do” okna dni to ten sam parser); jeden skrót dni `WEEKDAY_SHORT` („pn wt śr cz pt sb nd”); licznik „x z y” (`ofLabel`, `stepsProgress`, `dayOfText`) poza kafelkiem i paskiem; skróty „Ctrl+K”; jedno okno dni `calendar/DaysDialog` (szablon „Zastosuj do…”/„Odwołaj w…”, „Skopiuj ten dzień do…” i „Skopiuj tydzień do…” – `unit: 'week'`, `quick`, N16: `skip` – dni kopiowane, `footer` – własne przyciski ostrzeżenia, `onChange`); puste stany „Szablonów”, serii i „Rutyn” – `lib/thingKinds` (`THING_KINDS_HINT`), rutyna mówi, gdzie jest użyta – `routines/routineUses`.
- Granice (przegląd 1): `isoDay` odrzuca rok spoza 1000–9999 (inaczej „RRRR-MM-DD” nie ma czterech cyfr); `plDateTime` dla czasu spoza zakresu daty zwraca liczbę jak jest (formatter rzuca); `routineUses` liczy serie jak lista „Serie” (`currentSeries`, jedna część na `root`); `DaysDialog`: pole, które nie jest datą (`isBadDmy` z `dateInput`), i puste „Od” czyszczą zaznaczenie, a pole z dnia wybranego w siatce poza 1900–2999 wyłącza zatwierdzenie (`picked` wpisuje `dmy` bez sprawdzenia) (siatka, licznik, `onChange` i stopka ostrzeżenia kopii zgodne z polami), `skip` nie liczy się też w polach i w sprawdzeniu `max`, `past` – test „minionego” (kopia: do dziś włącznie), `pastLabel` – jak je nazywa linia („minione” / kopia „już trwały”), wpisany zakres ma `max` (366 dni, `APPLY_DAYS_MAX`, też w kopii; siatka bez limitu), bez `max` 3660 dni (`TYPED_MAX`); rok spoza 1000–9999 – „Rok musi być między 1000 a 9999.”; seria w „Rutynach” jest użyta, gdy używa jej którakolwiek niezarchiwizowana część, pod nazwą części bieżącej; krótka data to zawsze `plDayMonth` („01.11”; w tygodniach `dayHeading`, Agenda, słowa dni, `rangeText`).
