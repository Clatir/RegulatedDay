---
paths:
  - "src/shared/engine/gapFill.ts"
  - "src/shared/engine/gapSlots.ts"
  - "src/renderer/features/cases/gapSlots.ts"
  - "src/renderer/features/cases/GapSlotButtons.tsx"
  - "src/renderer/features/cases/gapFill.ts"
  - "src/renderer/features/cases/PlanGroupDialog.tsx"
  - "src/renderer/features/cases/CasesPage.tsx"
  - "tests/unit/engine/gap-slots.test.ts"
  - "tests/unit/engine/gap-fill.test.ts"
  - "tests/web/cases-gap-slots.test.ts"
---

# Luki dnia: „Rozłóż w luki” i miejsca „Zaplanuj…” (N5, D624, D659)

Źródło prawdy: specyfikacja – „Rozłóż w luki” (plan poranny) i „Miejsca pod polami (D659)” w punkcie „Sprawy na osi (D530)”.

## Pliki
- `shared/engine/gapFill.ts` (D624) – jedna definicja luki: `gapBounds` (od `ceil5(max(teraz, pobudka))` do `min(maksimum, pora snu,
  koniec doby)`), `dayGaps` (pierwszy plan prognozy, tło nie zajmuje), `fillGaps` (first-fit z `GapTry`), `fillDayGaps` (próba = prognoza:
  start się zgadza, nic innego się nie rusza, remis id pomijany – T2900; bufory dekompresji – `laying`, `planWithPut`). `freeGaps` – luki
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

## Pułapki
- Pliki `gapSlots.ts` i komponent mają różne nazwy (`GapSlotButtons.tsx`) – na Windows `./GapSlots` trafiłoby w `gapSlots.ts`.
- Blok elastyczny z planowanym startem przed „teraz” prognoza stawia od „teraz” – w testach dni minionych godzin dawaj start/koniec w logu
  albo „teraz” przed pobudką (dni przyszłe liczone są z `now` = 04:00).
- Napis „Brak wolnych miejsc w 7 dniach” tylko, gdy wszystkie dni przeczytane (`unread` 0) – inaczej nic.
- Energia wyłączona albo nieznana (`trialLowest` null) – `drop` 0, kolejność po godzinie; testy web wyłączają moduł energii.
- Testy: `tests/unit/engine/gap-slots.test.ts`, `tests/web/cases-gap-slots.test.ts`; „Rozłóż w luki” – `gap-fill.test.ts`, `cases-gaps.test.ts`.
