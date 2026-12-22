---
paths:
  - "src/shared/engine/parked.ts"
  - "src/shared/engine/timer.ts"
  - "src/shared/engine/clickUndo.ts"
  - "src/shared/engine/ritual.ts"
  - "src/shared/engine/facts.ts"
  - "src/shared/engine/week.ts"
  - "src/main/data/folder.ts"
  - "src/main/data/dataApi.ts"
  - "src/renderer/features/today/parkedActions.ts"
  - "tests/unit/engine/parked.test.ts"
  - "tests/fs/parked-carry.test.ts"
---

# „Zaparkuj” jak parking (1.64.0: D1040, D1042, D1046–D1051; T5940–T5952)

Źródło prawdy: specyfikacja „Bloki” (punkt „Lista „Zaparkowane””, licznik przeniesień), „Timer” („Zaparkuj” biegnącego), „Zakres 1.0”
(rytuał wieczorny), „Horyzont” (kolumna „Tygodnia”). Kontrakt silnik ↔ ekrany: `docs/kontrakt-s1.md` (do archiwum po wydaniu).

## Silnik
- Park zaczętego bez nowego zdarzenia: `block.end` `done: false`, `rule: 'park'`; od `PARK_LIST_FROM` (30, `model/events.ts`) `foldFacts`
  ustawia `BlockFact.parkedBegun` (indeks końca) – blok zostaje zakończony w silniku (poza prognozą i timerem), ale czeka na liście. Starsza wersja
  czyta to jako koniec; `endV` < 30 – koniec na zawsze (D714, wiersz rytuału `parkedBegun` „Zostaw”). `block.restart` (z `confirmUntil?`) i
  `block.cancel` czyszczą `parkedBegun` (T5940, T5942). D1048 (T5950): tak samo koniec zapauzowanego przez „Koniec pracy” / zamknięcie dnia (`rule: 'workEnd'`,
  `done: false` – `workEndParking`, `closePausedEnds`); `ParkedItem.workEnd` – zaczęty po `endRule`, niezaczęty po `goneRule`.
- `parked.ts`: `parkedHow(f)` ('unstarted' – `parkedAt` bez startu i odwołania; 'begun' – `endedAt` + `parkedBegun`), `restMinOf` (plan + `endShiftOf`
  − przebiegło, siatka 5 min, ≥ 5), `parkedItems(ctx, state)` – lista dnia (bez `ctx.gone`, `ctx.restMoved`, niezaczętych spoza planu, zaczętych z planu
  potem zdjętych), `parkedDetail`, `ASK_CANCEL_TEXT`, `ASK_CANCEL_MOVES` (3 – licznik `moves`, D1046).
- Timer (T5941): `start` zaczętego zaparkowanego – `block.restart` (+ `block.fg` z tła), ten sam blok, przebiegi się sumują, `plannedEndOf` liczy
  przerwę jak pauzę (reszta); `start` niezaczętego – zwykły start. `unpark` – niezaczęty: `undo` (`reason: UNPARK_REASON`) każdego żywego `block.park`
  (`liveParkIds`); zaczęty: `restart` + `block.pause` z `place` (≥ teraz). `cancel` zaczętego zaparkowanego – `block.cancel`. `park` zaparkowanego –
  `PARKED_ALREADY` (`code: 'parked'`), `unpark` niezaparkowanego – `NOT_PARKED` (`notParked`). `undoParked` – `clickUndo.parkedUndoEvents`
  (rodzaje listy + `undo` z `reason: 'unpark'`; reguły `clickUndoEvents`: nie w zamrożonym, nie po zmianie bloku).
- „Przenieś na…” zaczętego (T5943): `moveRest` – plik źródła `restMoved[id] = data` (`setRestMoved`, `DayFile.restMoved`, `DayContext.restMoved`),
  cel – nowy blok `restBlockId(źródło, id)` (`restBlockOf`: długość reszty, godzina planu / upuszczenia / 09:00, bez kotwicy i grupy, `moves`+1,
  `movedFrom`, `origin` sesji/szablonu/wykładu → `user`); niezaczęty – `moveBetweenDays` jak zawsze (to samo id).
- 04:00 (T5944): `folder.carryTasks` po `day.create` dnia, u prowadzącego, dni `CARRY_BACK_DAYS` (3) wstecz → dziś, nie zamrożone; widoki plików z
  kolejką (`recordView`); najpierw zdarzenia `carryParkDrafts` (`block.park` `rule: CARRY_RULE`, id `carryParkId`, `at` = 04:00, bez tych już w logu),
  potem edycja celu i źródła (`after: [0]`). Bez `autoRule` (nie na liście „zrobione automatycznie”). Źródło dostaje `DayFile.carried[id]` (`setCarried`,
  `DayContext.carried`, D1051). `carryMemo` (T5953): dzień źródła bez niczego do przeniesienia nie liczy się znowu, póki jego log, pliki i kolejka te same.
- Rytuał (T5946): wiersz `parked` (`how`, `restMin`, `moves`, `askCancel`, `workEnd`) dla każdego `parkedItems`; odpowiedzi `tomorrow` (znacznik),
  `drop` (`block.cancel` `rule: 'ritual'`); „Inny dzień” – okno („Przenieś na…”). Odpowiedzi starych id `parkedAnchored` / `parkedBegun` liczą się
  (`ritualRowId` przyjmuje `'parkedAnchored'`). `ritualRows(state, activity, gone, restMoved, plan, carried)`. D1051 (T5951): wpis `carried` – wiersz z
  `carried: true`, `answered: true`; zmiana `drop` / `other` pod `carriedChangeId` (wiersz znika), `drop` – najpierw `carriedDropEvents` w dniu `to`
  (`folder.ritualAnswer`; odmowa `CARRIED_GONE`). T5955: kolejność zapisu – wiersz w dniu źródła oceniony bez zapisu (zmieniony / brak – `gone`, nic nie
  odwołane), potem odwołanie w `carriedTo`, potem zmiana wiersza; `carriedDropEvents` idempotentne (blok już odwołany z `RITUAL_CANCEL_RULE` – `[]`), więc
  ponowienie po niezapisanej zmianie kończy odpowiedź (T6052, T6054: blok czekający na liście – zawsze odwołanie; nie czeka, a w logu dnia jest nie cofnięte `block.cancel` z `RITUAL_CANCEL_RULE` – `[]`). T5959: „czeka” = `carriedWaits` (blok na liście dnia `carriedTo`) – dla „Nie będzie” i `moveCarried`
  (nieczytelny dzień – tylko dymek `modelOf`); ścieżka przeniesionego tylko dla wiersza `carried`; `moveBetweenDays` – `clearCarried` (blok wraca na dzień
  źródła – wpis znika). Wiersz `parked` ma `at` (chwila zaparkowania, indeks siatki, T5954); pola D1051: `carried`, `carriedTo`, `carriedBlock`.
- „Zadanie zrobione?” (`cases.taskQuestions`) pomija `parkedBegun`; „Zaplanowane” bez zmian (niezaczęty zaparkowany – zdjęty, zaczęty – zostaje).
  T5956: reszta zaczętego na innym dniu – rekord sprawy bez zmian; `scheduledOf` idzie za `DayFile.restMoved` do `restBlockId(dzień, blok)`, `taskQuestions`
  bierze blok reszty i pyta po jego końcu, id linii i `block` – blok rekordu (`answerTask`). Reszta zaparkowana o 04:00 – jak niezaczęty zaparkowany (T5948,
  sprawa wraca na listę). T5957, T6053: reszta – `restBlock.ts` (`restBlockId`, `isRestOf`): `PlanBlock.restOf` (id pierwszego zaczętego bloku łańcucha,
  `restBlockOf`, bez kopii w `asCopy`) – dowolnie wiele przeniesień; inne `restOf` albo bez pola – id z `movedFrom` / dnia rekordu (T6055); zwykły przeniesiony – nie. T5958: za blokiem reszty idą kroki zadania (`taskDay` – `block`, `followedBlock`, `taskOfBlock`) i `gapSlots.ownBlocksOf`. T6050: „Sprawy”
  czytają też dni `movedTo` / `restMoved` (`caseDaysToFollow`, `store/cases.followedCaseDays`) – także zapis planu porannego (`planMorning`, T6051).
- `week.horizonDay` – `HorizonDay.parked?: HorizonParked[]` (D1047).

## Okno i pasek
- IPC `timer` (`dataApi.TIMER_ACTIONS`: `unpark`, `undoParked`; `timerIn` – `place`, `ids` tylko dla `undoParked`). `folder.timerClick` – `wrote.begun`
  liczy `block.restart` bez pauzy w tym samym zapisie.
- `today/parkedActions.ts` – `startParked`, `cancelParked`, `dropParked`, `moveParkedRest`, `undoParked` (dymek z „Cofnij”). `moveParkedRest` – `tellMoved`
  („Przeniesiono: <nazwa> (reszta) na <dzień> · Cofnij”, `undoWeekPush` – oba dni albo żaden, CO-2).
- Reszta przeniesiona (`ctx.restMoved`) to zmiana bloku od tamtej chwili (CO-2): `groupLogUndo` (koniec `park` – `kept`), `clickUndoEvents` / `parkedUndoEvents`
  (`CLICK_UNDO_TEXT.later`) – `timerAction` i `folder.undoGroupLog` podają `ctx.restMoved`.
- Oś (1.64.0-ZP.1): niezaczęty zaparkowany nie ma kafla – `parkedHow` 'unstarted' pomijany w `dayAxis` i `week.horizonDay` (kolumny „Tygodnia” / „3 dni”, telefon);
  odwołany z listy – kafel odwołanego „(odwołany)”; zaczęty zaparkowany – kafel tam, gdzie biegł, „(zaparkowany)” (T5962).
- Rytuał (1.64.0-ZP.5): wiersz `carried`, którego blok dzień źródła już nie nazywa (własny blok wyjęty z pliku o 04:00) – nazwa z bloku `carriedBlock` w pliku dnia
  `carriedTo`, a przeniesiony stamtąd – dalej po `movedTo` (`RitualPanel` `carriedToName`, `followCarried` – najwyżej 7 dni, bez powtórzeń; `parkedRowName`); nic – „blok”.
- Pasek: `BarButtons.park` = `pausableFront` (jak „Pauza”), `bar-park` → `act('park')`; `main/widget.ts` `park` bez `arg` – `shownFront`.
- Testy: `tests/unit/engine/parked.test.ts`, `ritual.test.ts`, `regen-after.test.ts` (logi v29 – `Scenario` z `v: 29`), `cases.test.ts`,
  `widget-view.test.ts`, `tests/web/bar-row.test.ts`, `tests/fs/parked-carry.test.ts`, `tests/fs/widget.test.ts` („D1040”), E2E `parked.spec.ts`.
