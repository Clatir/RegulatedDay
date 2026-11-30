---
paths:
  - "src/shared/engine/confirmPast.ts"
  - "src/shared/engine/energy.ts"
  - "src/renderer/features/today/TodayPage.tsx"
  - "src/shared/engine/happened.ts"
  - "src/renderer/features/today/ConfirmPast.tsx"
  - "src/renderer/features/today/blockNow.tsx"
  - "tests/web/block-now.test.ts"
  - "tests/unit/engine/confirm-past.test.ts"
  - "tests/web/confirm-past.test.ts"
  - "tests/e2e/confirm-past.spec.ts"
---

# „Potwierdź minione wg planu” (D655, D664, D665; T3100–T3115, T3150–T3160)

Źródło prawdy: specyfikacja „Czytelna energia (D500)” (zdanie D655) i „Rytuał zamknięcia” (potwierdzenie pominiętych bloków).

- Jedna reguła „odbył się” – `engine/happened.ts` `happenedDrafts(info, plan, od, do, bg?)`: `block.start` `how: 'plan'` (z `startPlanned`; grupa – `group` = jej pierwszy blok, jak `groupStarts`; bufor dekompresji – `durationMin` z miejsca, jak timer) i `block.end` `done`, bez reguły. Piszą ją rytuał („odbył się”), D547 (`templateDoneDrafts`) i D655. Czasy z planu – bez próbki czasu, nuty trafności, dowodów z kliknięć ani dowodów kosztów (`costEvidence` pomija `startHow === 'plan'`, T500). Potwierdzenie nie zmienia kosztów bloków ani krzywej do teraz (D665): rysunek (`assumePlan`) liczy do teraz tak, jakby wszystkie proponowane były potwierdzone (`drawnEnergy` w `energy.ts`), także czas wolny (`rest` silnika dnia z faktów); od teraz – prawdziwa prognoza (jak kafelki). Strażniki przed = po do teraz włącznie (`firstDiff`); za teraz krzywa po kliknięciu idzie za przesuniętymi kafelkami.
- Co jest proponowane – `pastToConfirm(stan)` (w `energy.ts` – jedna reguła z rysunkiem D665, bez cyklu importów; `engine/confirmPast.ts` je wystawia): `pastPlanBlocksOf` (`energy.ts` – reguła `supposedOf` plus bloki „nie licz”, D648), planowany koniec ≤ teraz, całe miejsce bez faktu z przodu (jeden kawałek = całe miejsce). Kolejność według miejsca. `confirmPastDrafts(ctx, stan, ids)` – tylko bloki proponowane teraz, w tle tak, jak rysuje je energia (`x.bg`).
- Zapis: folder `confirmPast(dzień, ids)` / `undoConfirmPast(dzień, written)` przez `dayAction` (tylko dziś; „Cofnij” = `templateDoneUndo` – pary tego komputera, blok zmieniony od tego czasu zostaje). IPC `confirmPast`, `undoConfirmPast` (`ConfirmPastResult`, `GroupLogUndone`).
- „Odbył się wg planu” (D670, 1.39.0): ta sama reguła i zapis dla jednego bloku albo zaznaczonych – panel bloku (`today/blockNow.tsx` `BlockNowActions`, `block-happened`) i menu kafelka „Dziś” (`block-menu-happened`); kandydaci `blockNowOf` = `pastToConfirm` dziś, bez warunku modułu energii (`pastOffered` przycisku nad osią zostaje z nim); zapis i „Cofnij” – `confirmPast` / `undoConfirmPast` z `ConfirmPast.tsx` (dymek „Potwierdzono wg planu: N bloków · Cofnij”). Blok miniony częściowo zajęty faktem z przodu – bez tej pozycji (zostaje rytuał, T3176).
- Bufor bez miejsca (`happenedEnd` = start): bez wiersza w rytuale, D547 – `skipped` z `noRoom`; `planBlocksOf` przycina bufory w `spans` (zakotwiczony za buforem – od końca przyciętego).
- Okno: `today/ConfirmPast.tsx` w linii nad osią `TodayPage`, obok `EnergyLegendHelp` (D664; `flex items-start` – otwarta legenda rośnie w dół) – tylko z kandydatami (`pastOffered`, jedna reguła z listą); napis `confirmPastLabel` „Potwierdź minione wg planu (N)” / „(k z N)”; lista – warstwa tylko otwarta i z kandydatami (`open && shown`, zerowana, gdy kandydaci znikną), pod przyciskiem od prawej (`right-0`, `z-40`). Oś nie ma już miejsca na przycisk (`Timeline.nowAction` zdjęte). Widoczny tylko dziś przy module energii (gdzie kafelki są „zakładane”). „▸” – lista z polami (`confirm-past-item-<id>`), jedno `undoToast` na partię. Pasek pulpitu nie ma przycisku.
- „Nie licz do energii” po potwierdzeniu wg planu: `byPlanOnly` w `blocks.ts` (na poziomie przebiegu: `Run.byPlan` 'plan' / 'auto'; `byPlanOnly` – wszystkie przebiegi 'plan'; `BlockInfo.noEnergyRuns` + `leftOutRun` – przebiegi „odbył się” poza energią, maską faktów (`facts()`, `foregroundRuns`) i dowodami (`costEvidence` pomija tylko `byPlan` 'plan' – 'auto', prawdziwe czasy, zostaje dowodem; `timeSamples` pomija oba); „Zacznij jeszcze raz” – nowy przebieg bez znacznika, `block.fix` startu zdejmuje znacznik z całego bloku; `planned.noEnergy` startu – blok zdjęty z planu dalej „nie licz”), `computeEnergy` pomija jego przebiegi, maska faktów `planBlocksOf` też, `leftOutMinutes` oznacza jego minuty i minione kawałki niezaczętego jako neutralne; kafelek – `TileCost.noEnergyKept`: ta sama ikonka D661 (`NoEnergyIcon`, `noEnergyMarked` – jedno miejsce w `costRoom`) z podpowiedzią `NO_ENERGY_KEPT_TEXT`. `planBlocksOf(…, 'both')` – jeden przebieg (liczone najpierw, wspólne `fronts`). `RULES_VERSION` 24.
