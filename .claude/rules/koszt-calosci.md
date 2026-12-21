---
paths:
  - "src/shared/engine/energy.ts"
  - "src/shared/model/categories.ts"
  - "src/shared/engine/energyOrder.ts"
  - "src/shared/engine/bufferLength.ts"
  - "src/shared/engine/calibration.ts"
  - "src/shared/groupSummary.ts"
  - "tests/unit/engine/koszt-calosci.test.ts"
  - "tests/unit/engine/model-energii.test.ts"
  - "tests/unit/engine/dsl.ts"
---

# Koszt całego bloku (D695, D696, D697, D702, 1.40.0)

Źródło prawdy: specyfikacja „Model energii” → **Koszty** (pierwszy punkt), decyzje D695, D696, D697, D702; przykład sprzed 1.40.0 –
`docs/archiwum/model-energii-1-39.md`.

## Reguła
- Koszt bloku w każdej puli to koszt CAŁEGO bloku: 1 = 1 punkt (2000 jednostek). `energy.ts` `spentWhole`: każdy blok (nie `hourly`)
  rozkłada swój koszt na minuty, w których się liczy (`spend` zbiera je w `counted`), po równo – w każdej minucie to, czego jeszcze nie zużył,
  przez minuty, które mu zostały (`leftOf` – zaczęty przed „teraz”: `runEnd` z „Przedłuż”/skróceniami klikniętymi do tej minuty, bez przebiegów
  poza energią; po „teraz” i niezaczęty – minuty jego odcinków liczenia), `Math.round`, ostatnia minuta bierze resztę (suma dokładna).
- Koniec bloku (`endedAt` do teraz; inaczej koniec ostatniego odcinka od teraz) – niezużyta reszta schodkiem w minucie końca (`perMin[koniec − 1]`),
  do całości z minuty `koniec − 1` (`costOf` – także zmiana kosztu w minutach, w których blok się nie liczył, np. za blokiem z przodu do końca).
  Blok zarejestrowany w `counted` także bez żadnej liczonej minuty – zapłaci całość na końcu.
- Zmiana kosztu w trakcie (`block.cost`, `routine.cost`, ustawienia dnia): nowa liczba to nowa całość; zużyte ponad nią (regeneracja: oddane
  ponad nią) wraca od razu – `perMin[k − 1]`, więc stan minuty zmiany już ją ma (pasek „teraz”).
- Bez `SWITCH_COST`/`CONTACT_COST`, bez „gra” w czasie bez bloku (`REST_FREE`), bez `SUM_CAP`; każdy blok grupy (także za blokiem swojej grupy) – pełny
  koszt.
- Energia tylko z bloków (D697 p. 1): prośba z paska (`reqAt`) od `wholeFrom` nic nie kosztuje (blok próśb na osi – zwykły blok). „Odcinam się”
  (`discAt`) od `wholeFrom` nie ma własnego kosztu (bez „ciszy”); bloki liczą się dalej zwykłą drogą, ale `spend` znaczy minutę `cut` – w `spentWhole`
  dodatnia część minuty (`d > 0`) wtedy 0 (zostaje na resztę bloku, T3272), ujemna (odzysk regeneracji) biegnie (D702); blok `hourly` – `gainsOf`.
- Koszty startowe (D697 p. 3): `DEFAULT_CATEGORIES` = koszt na godzinę z 1.39 × 3 × typowa długość (sesja 3 h, wykład 90 min, regeneracja 20 min –
  × 1, liczby jak w 1.39, także sposób w kreatorze i bufory dekompresji – reszta 60 min);
  stara tabela zamrożona w `HOURLY_COSTS` / `HOURLY_CATEGORIES` / `HOURLY_SETTINGS` – tylko dla danych dni minionych: `startingBody` (T1520),
  migawka dnia i `day.snapshot` czytane na `HOURLY_SETTINGS` (`daySnapshotOf`, `foldFacts`), ciała z ustawień datowanych (`bodiesAt`) na
  `settingsOn(…, HOURLY_SETTINGS)`, zapasowe `regenVariant` i prośba starych reguł. Ustawienia użytkownika to łatki nad `DEFAULT_SETTINGS`
  (kreator zapisuje tylko różnice – `settingsPatch`): nietknięte koszty startowe idą za nową tabelą, zapisane zostają.
- Propozycja „<blok> krócej o połowę” przy rezerwie zdjęta (D697 p. 2, `variants.ts`): najdroższy blok na jutro albo sama regeneracja.

## Dni minione (wersja reguł)
- `WHOLE_COST_FROM` = 26 (`model/events.ts`, `RULES_VERSION` 26). `countEnergy`: `wholeFrom` – dzień, w którym pisała starsza wersja (zdarzenie
  z `v` w 1…25): minuta pierwszego zdarzenia `v` ≥ 26 (po `t`, nie `at`), najpóźniej „teraz”; dzień bez starszych zdarzeń (przyszły, tej wersji,
  `v` 0 – przyjęty check-in) – cały nowy. Minuty < `wholeFrom`: „gra”, przełączenia i kontakt (`charges` – z logu do `firstNew`, prognozy do
  `wholeFrom`), `SUM_CAP`. Blok zaczęty startem `v` < 26 – `Kind.hourly`: koszt na godzinę do końca (też D476 – 0 za blokiem swojej grupy).
- Kalibracja (`costEvidence`): dowodem jest tylko dzień reguł całości (`wholeRulesDay` – jak energia; dzień sprzed nich – żadnych dowodów); `CostEvidence.blocks`
  – minuta to udział 1 / długość bloku jak w energii (`fixedEndOf` − start dla stałego wg `BlockInfo.fixed`, plan dla innego, + „Przedłuż”; zakończony albo
  niezakończony w dniu minionym – wszystkie jego minuty; dłużej – wszystkie, także w tle, przed check-inem, po końcu dnia), blok najwyżej 1; `want = from − residual / blocks`.
- Dzień aktualizacji (przegląd r1): migawka zapisana przez starszą wersję (`DaySnapshot.hourly` – `daySnapshotOf` z `v` zdarzenia, DSL z `v`) – blok
  kosztu całości bierze `wholeOfHourly(ustawienia)` (`settings.ts`: wbudowana kategoria lub sposób z liczbą 1.39 = koszt całości nowej tabeli, Twoje liczby
  bez zmian; `wholeBy` w `countEnergy`). T3340: `Kind.hourly` (każdy zaczęty blok, także potwierdzony regułami ≥ 26 po końcu dnia) i `legacy` tylko w dniu
  bez prawdziwego zdarzenia reguł ≥ 26 zapisanego przed końcem dnia (`events.ts` `writtenWhole(e, dayEnd)` – pomija `~sim`, `~group`, `~undo` i `t` ≥ 04:00
  następnego dnia: rytuał, „Potwierdź minione”, `observe.*` po fakcie – D695); w dniu z takim zdarzeniem – koszt całości jak każdy blok: liczba z kafelka (własny,
  rutyna, wariant, podkategoria przez `wholeBy`), bez przeliczania; `costAt` jedno dla rozkładu, końca, `pickFront`/`frontOver`; `begunCosts` – ta sama reguła.
  Jedna reguła ustawień bloku kosztu całości: `day.ts` `wholeSettingsAt(migawka, fakty, k)` – migawka dnia albo `day.snapshot` w mocy w minucie k (włącznie – zmiana „od dziś” od swojej minuty, jak `block.cost`, en-1) zapisane
  regułami < 26 (`hourly` w `settingsAtMinute`, `facts.snapshots[].hourly`) → `wholeOfHourly`; czytają ją `wholeBy` (energia), kafelki niezaczęte (`dayItems`,
  `week.ts`), `begunCosts` (blok `hourly` – ustawienia jak są), szacunek „Ułóż” i długość bufora dekompresji.
- Krawędzie: stały zaczęty po swoim oknie – koniec = start + planowana długość (`forecast.ts` `fixedEndOf`: `runEnd`, `timer.ts` i `day.ts` `plannedEndOf`, `leftOf`,
  `variants.ts` `zeroOf`); zaczęty, niezakończony i bez miejsca w prognozie (zapauzowany) – reszta
  na końcu ostatniego przebiegu (dzień miniony) albo „teraz” (dziś).

## Gdzie jeszcze
- „Ułóż” (`energyOrder.ts` `simulate`): koszt bloku × (minuty w przerwie / długość miejsca), bez przełączeń i czasu wolnego – zawsze nowe reguły
  (prognoza od teraz).
- Regeneracja po bloku (`bufferLength.ts` `bufferMinutes(cost)`): 5 min na każde 6 punktów kosztu całości (`BUFFER_POINTS`), 5–20 min; progi –
  cztery pule (`minCosts`, D711; reguły `dekompresja.md`).
- „Zaznaczone: … energia” (`groupSummary.ts` `poolPoints`) – suma kosztów całości.
- Testy: `koszt-calosci.test.ts` (przykład 1.12, przedłużenie, wcześniejszy koniec, zmiana kosztu, grupa, luka, przełączenia, suma, prośba bez bloku,
  „Odcinam się” z D702, granica wersji); DSL – `ScenarioOptions.v` (wersja reguł zdarzeń; `v: 25` – dzień sprzed 1.40.0, migawka na
  `HOURLY_SETTINGS`), `hourlyToWhole` (blok scenariusza „na godzinę” z tabeli 1.39 z kosztem całości tego samego spadku – testy „Ułóż”, N22, N3).
