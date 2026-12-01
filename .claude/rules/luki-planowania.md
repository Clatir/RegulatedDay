---
paths:
  - "src/shared/engine/gapFill.ts"
  - "src/shared/engine/gapSlots.ts"
  - "src/shared/engine/anchorCascade.ts"
  - "src/renderer/features/cases/gapSlots.ts"
  - "src/renderer/features/cases/GapSlotButtons.tsx"
  - "src/renderer/features/cases/planPreview.ts"
  - "src/renderer/features/cases/PlanAxis.tsx"
  - "src/renderer/features/cases/usePlanAxis.ts"
  - "src/renderer/features/cases/planBeside.ts"
  - "src/renderer/features/cases/besideText.ts"
  - "src/renderer/features/cases/gapFill.ts"
  - "src/renderer/features/cases/PlanGroupDialog.tsx"
  - "src/renderer/features/cases/CasesPage.tsx"
  - "tests/unit/engine/gap-slots.test.ts"
  - "tests/unit/engine/gap-fill.test.ts"
  - "tests/web/cases-gap-slots.test.ts"
  - "tests/web/cases-plan-axis.test.ts"
---

# Luki dnia: „Rozłóż w luki”, miejsca i oś „Zaplanuj…” (N5, D624, D659, D658)

Źródło prawdy: specyfikacja – „Rozłóż w luki” (plan poranny) i „Miejsca pod polami (D659)” w punkcie „Sprawy na osi (D530)”.

## Pliki
- `shared/engine/gapFill.ts` (D624) – jedna definicja luki: `gapBounds` (od `ceil5(max(teraz, pobudka))` do `min(maksimum, pora snu,
  koniec doby)`), `dayGaps` (pierwszy plan prognozy, tło nie zajmuje), `fillGaps` (first-fit z `GapTry`), `fillDayGaps` (próba = prognoza:
  start się zgadza, nic innego się nie rusza, remis id pomijany – T2900; bufory dekompresji – `laying`, `planWithPut`). Prognoza – sztywna oś
  (D708, `shownWholeForecaster` bez `chain`): blok leżący na stałym stoi obok niego i zajmuje swoje miejsce, bufor przejścia nie odsuwa sprawy. `freeGaps` – luki
  dnia, jak je widzi `fillDayGaps`; `within` – szukanie tylko w jednej luce (D659).
- `shared/engine/gapSlots.ts` (D659, czyste) – `dayPlaces` (generator: każda luka `freeGaps` → `fillDayGaps(…, within: luka)`; miejsce
  tylko, gdy mieszczą się wszystkie sprawy grupy, start – pierwszej, koniec – ostatniej), `placeSlot` (`trialLowest` N19 – przed i po;
  `drop` = przed − po, nigdy < 0), `bestSlots` (`drop`, potem dzień, potem godzina; najwyżej `SLOT_COUNT` 3), `slotsSettled` (3 miejsca
  z `drop` 0 – dalsze nie wyprzedzą), `findGapSlots` (dni po kolei – `slotDates`, `SLOT_DAYS` 7 z dziś; `read` null = nieczytelny →
  `unread`; `pause` między liczeniami; `alive`), `withoutBlocks` (dzień bez własnych starych bloków spraw jak dzień bez nich w pliku:
  zakotwiczone do nich kaskadowo precz, przy `laying` bufory dekompresji od nowa – `replanned`; dzień, jaki jest, w `asIs` – z niego
  „przed” w `placeSlot`, ta sama liczba co linia po „Zaplanuj” – `lowestEnergyChange`).
- Okno: `features/cases/gapSlots.ts` – `readSlotDay` (`readDay` + `withoutBlocks(ownBlocksOf)` + `laying` z `rd.settings`),
  `slotCasesOf` (`caseBlock` kategorii dnia; długość wpisana – tylko jedna sprawa, D464), `searchSlots`, `useGapSlots` (klucz: sprawy,
  długość, dziś, `stamp`, `searchStep` – ceil 5 min z minuty zaokrąglonej w górę (`minuteUp`), od której rusza szukanie – dziś `fromMin`
  w `SlotDay`; stare miejsca do nowego wyniku tylko przy tych samych sprawach, długości i `stamp` i póki `slotsCurrent`: ten sam „dziś”,
  żaden dzisiejszy start minięty – `slotGone`, 10:00 o 10:00:01; odrzucone liczenie czyści wynik; rysowane co 15 s i w chwili, gdy mija
  pierwszy dzisiejszy start; klik w minięty nic nie ustawia), `slotLabel` („dziś 15:40”,
  „jutro 09:00”, „cz 13:30” – `dayWord` bez daty), `slotTitle` (`plDateWithWeekday`, godziny, `energyChangeText`, „przyjęte”),
  `NO_SLOTS_TEXT`. `GapSlotButtons.tsx` – `gap-slots`, `gap-slot[data-date][data-start][aria-pressed]`, `gap-slots-none`.
- Miejsca w oknie: `PlanForm` w `CasesPage.tsx` (jedna sprawa, `case-plan-form`) i `PlanGroupDialog` (grupa, `plan-group`; także panel
  „Sprawy” przy osi i w „Tygodniu” – to samo okienko z `useCasesGroup`). Klik = `setDate` + `setStart` (jak wpisana godzina), bez zapisu.
- Oś pod polami (D658): `features/cases/planPreview.ts` (bez DOM) – `plannedOf` = `planningOf` / `planningOfGroup` (te same co zapis;
  zwracają `after` – plan dnia po zmianie), `axisPreview` (`dayAxis` + `drawnAfter` z `dayPush.ts` – to samo porównanie co podgląd
  przeciągania; `was` – przesunięty, `gone` – schodzi z osi, cień z `clash`), `axisGaps` (`freeGaps` na `slotDayOf` – dzień wyszukiwania
  D659), `gapStartAt` (klik → start), `previewText`. `PlanAxis.tsx` – mini-„Dziś” (D694: pionowa, `PPM` z `Timeline`, okno 3 h = `WINDOW_MIN`, przewijane, pasy `tileLanes`) `plan-axis`
  (`plan-axis-scroll`, `plan-axis-block[data-id][data-start][data-was-start][data-gone][data-lane][data-beside-target]` – przycisk, `plan-axis-was`, `plan-axis-gap`,
  `plan-axis-slot`, `plan-axis-shadow[data-clash][data-beside][data-lane]`, `plan-axis-now`, `plan-axis-text`, `plan-axis-note`); klik w blok –
  `ContextMenu` `plan-axis-menu` (`plan-axis-menu-here`, `plan-axis-menu-beside`, wyłączone z `NO_BESIDE_TEXT`, gdy `canBeside` mówi odmowę).
  `usePlanAxis.ts` – liczenie wspólne dla formularza i osi (`planned`, `preview`, `ask`, `besideStart`, `canBeside`; `safely`/T3075 tu); `planBeside.ts`
  (czyste) – słowa „obok” podglądu (`besideWords`, `besideNotes`, `dayText`; dymki po zapisie – `besideText.ts`, `rownolegle.md`), `withBesideShadows` (bez „nachodzi na”, ten sam id = kafelek
  przerywany + cień), `besideBlockIds` (cień w pasie obok pierwszego bloku grupy).

## Pułapki
- Pliki `gapSlots.ts` i komponent mają różne nazwy (`GapSlotButtons.tsx`) – na Windows `./GapSlots` trafiłoby w `gapSlots.ts`.
- Blok elastyczny z planowanym startem przed „teraz” prognoza stawia od „teraz” – w testach dni minionych godzin dawaj start/koniec w logu
  albo „teraz” przed pobudką (dni przyszłe liczone są z `now` = 04:00).
- Napis „Brak wolnych miejsc w 7 dniach” tylko, gdy wszystkie dni przeczytane (`unread` 0) – inaczej nic.
- Energia wyłączona albo nieznana (`trialLowest` null) – `drop` 0, kolejność po godzinie; testy web wyłączają moduł energii.
- Kaskada kotwic przy zdjęciu starego bloku sprawy (T3140): jedna reguła `shared/engine/anchorCascade.ts` (`anchoredOut`, `withoutAnchored`) dla
  zapisu (`withoutOld` w `casePlan`, `morningPlan`), podglądu (`planningOf`, `planningOfGroup`) i D659 (`withoutBlocks`): zaczęty („zaczęty” = `startedAt`) blok „po:” zostaje z własnym startem
  (`keptStart`: łańcuch kotwic w planie dnia bez buforów – `filePlanOf(ctx)` = `basePlan ?? plan` w oknie, `planOf` = `dayPlan(migawka, plik)` w zapisie
  (`push.planOf`, „Rozłóż w luki” – `CaseFit.planOf` z `gapFit`, plan poranny – migawka „Dziś”); bez `planOf` (dzień starego bloku ≠ dzień osi) –
  łańcuch na blokach pliku; potem start z logu – `caseDays.started`/`runsOf`, potem `PLAN_MAX`; zawsze `PLAN_MIN…PLAN_MAX`). Nie zostają: bufor
  dekompresji (`isBuffer`) ani blok spoza pliku (`BlockRuns.inFile`; okno – `runsOf(state, dayFile)`) – w zapisie i w podglądzie tak samo.
- Podgląd osi nigdy nie liczy rozsuwania sam – tylko z `after`; nowa reguła zapisu idzie przez `planningOf` / `planningOfGroup`, inaczej oś skłamie.
  `after` = plik po zapisie: kaskada kotwic `withoutAnchored` (`shared/engine/anchorCascade.ts`, ta sama co `withoutBlocks`), nowe bloki grupy
  na swoich startach (`addChange(…, placed)`); „przesunie N” = `Planned.pushed` (jak „Przesunięto N”); klik pod przesuniętym/cieniem –
  `coveredAt`; odczyt nieudany – `useDayCount`/`useDayRead` (model jak `useDay` – kopia z pamięci w trakcie odczytu; `failed` = ostatni odczyt
  tego dnia od jego wzięcia zawiódł: komunikat, przyciski wyłączone z powodem, bez propozycji, `asked` czyszczone; `useDay`/`useDayData` bez
  zmian – `useRead(…, track: false)`; `clearDayReads` w testach); `caseFreeStart` przy wyjątku – `model.state`, przy drugim – null;
  „własny blok” – jedna reguła `ownBlocksOf(model, records, today)` (`ownTakenBlock` + `oldBlockTakeable`: dzień miniony go zostawia), z niej
  `ownlessDay`, `planningOf`, `planningOfGroup`; propozycja godziny formularzy i „Zaplanuj” paneli – `caseFreeStart`.
  Bufory dekompresji nie są w podglądzie układane od nowa (jak podgląd przeciągania w „Dziś”). Błąd liczenia – oś bez cienia (`safely`), forma zostaje.
- Testy: `tests/unit/engine/gap-slots.test.ts`, `tests/web/cases-gap-slots.test.ts`, oś – `tests/web/cases-plan-axis.test.ts`, E2E w `cases.spec.ts`;
  „Rozłóż w luki” – `gap-fill.test.ts`, `cases-gaps.test.ts`.
