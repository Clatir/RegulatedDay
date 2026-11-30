---
paths:
  - "src/shared/engine/energy.ts"
  - "src/shared/engine/energyOrder.ts"
  - "src/shared/engine/bufferLength.ts"
  - "src/shared/engine/calibration.ts"
  - "src/shared/groupSummary.ts"
  - "tests/unit/engine/koszt-calosci.test.ts"
  - "tests/unit/engine/model-energii.test.ts"
  - "tests/unit/engine/dsl.ts"
---

# Koszt całego bloku (D695, D696, 1.40.0)

Źródło prawdy: specyfikacja „Model energii” → **Koszty** (pierwszy punkt), decyzje D695, D696; przykład sprzed 1.40.0 –
`docs/archiwum/model-energii-1-39.md`.

## Reguła
- Koszt bloku w każdej puli to koszt CAŁEGO bloku: 1 = 1 punkt (2000 jednostek). `energy.ts` `spentWhole`: każdy blok (nie `hourly`)
  rozkłada swój koszt na minuty, w których się liczy (`spend` zbiera je w `counted`), po równo – w każdej minucie to, czego jeszcze nie zużył,
  przez minuty, które mu zostały (`leftOf` – zaczęty przed „teraz”: `runEnd` z „Przedłuż”/skróceniami klikniętymi do tej minuty, bez przebiegów
  poza energią; po „teraz” i niezaczęty – minuty jego odcinków liczenia), `Math.round`, ostatnia minuta bierze resztę (suma dokładna).
- Koniec bloku (`endedAt` do teraz; inaczej koniec ostatniego odcinka od teraz) – niezużyta reszta schodkiem w minucie końca (`perMin[koniec − 1]`).
  Blok zarejestrowany w `counted` także bez żadnej liczonej minuty – zapłaci całość na końcu.
- Zmiana kosztu w trakcie (`block.cost`, `routine.cost`, ustawienia dnia): nowa liczba to nowa całość; zużyte ponad nią (regeneracja: oddane
  ponad nią) wraca od razu – `perMin[k − 1]`, więc stan minuty zmiany już ją ma (pasek „teraz”).
- Bez `SWITCH_COST`/`CONTACT_COST`, bez „gra” w czasie bez bloku (`REST_FREE`), bez `SUM_CAP`; każdy blok grupy (także za blokiem swojej grupy) – pełny
  koszt. Prośba z paska i „Odcinam się” – dalej na godzinę (`add`, `raw`) – pytanie do użytkownika.

## Dni minione (wersja reguł)
- `WHOLE_COST_FROM` = 26 (`model/events.ts`, `RULES_VERSION` 26). `countEnergy`: `wholeFrom` – dzień, w którym pisała starsza wersja (zdarzenie
  z `v` w 1…25): minuta pierwszego zdarzenia `v` ≥ 26 (po `t`, nie `at`), najpóźniej „teraz”; dzień bez starszych zdarzeń (przyszły, tej wersji,
  `v` 0 – przyjęty check-in) – cały nowy. Minuty < `wholeFrom`: „gra”, przełączenia i kontakt (`charges` – z logu do `firstNew`, prognozy do
  `wholeFrom`), `SUM_CAP`. Blok zaczęty startem `v` < 26 – `Kind.hourly`: koszt na godzinę do końca (też D476 – 0 za blokiem swojej grupy).
- Kalibracja (`costEvidence`): blok `hourly` nie jest dowodem; `CostEvidence.blocks` – udział bloku na minutę (1 / długość z planu i „Przedłuż”);
  `costProposals`: `want = from − residual / blocks`.

## Gdzie jeszcze
- „Ułóż” (`energyOrder.ts` `simulate`): koszt bloku × (minuty w przerwie / długość miejsca), bez przełączeń i czasu wolnego – zawsze nowe reguły
  (prognoza od teraz).
- Bufor dekompresji (`bufferLength.ts` `bufferMinutes(cost)`): 5 min na każde 6 punktów kosztu całości (`BUFFER_POINTS`), 5–20 min, próg
  `minCost` – ta sama liczba (D696 p. 9).
- „Zaznaczone: … energia” (`groupSummary.ts` `poolPoints`) – suma kosztów całości.
- Testy: `koszt-calosci.test.ts` (przykład 1.12, przedłużenie, wcześniejszy koniec, zmiana kosztu, grupa, luka, przełączenia, suma, granica wersji);
  DSL – `ScenarioOptions.v` (wersja reguł zdarzeń; `v: 25` – dzień sprzed 1.40.0), `hourlyToWhole` (blok scenariusza „na godzinę” z kosztem
  całości tego samego spadku – testy „Ułóż”, N22, N3).
