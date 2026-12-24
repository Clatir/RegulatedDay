---
paths:
  - "src/shared/engine/rigid.ts"
  - "src/shared/engine/forecast.ts"
  - "src/shared/engine/pushApart.ts"
  - "src/renderer/features/today/RigidLines.tsx"
  - "src/renderer/features/today/dayPush.ts"
  - "src/renderer/store/groupLine.ts"
  - "tests/unit/engine/rigid-axis.test.ts"
  - "tests/unit/engine/rigid-review.test.ts"
  - "tests/web/rigid-review.test.ts"
---

# Sztywna oś – nic nie przesuwa się samo (D708, D701)

Źródło prawdy: D708, D701 (`docs/decyzje.md`), specyfikacja „Bloki” (akapit „Sztywna oś”), „Rozsuwanie (D367; przy przesuwaniu – D708)”, wiersz
„Bufory dekompresji” w macierzy ustawień. Zastępuje przestawianie elastycznych przez prognozę (łańcuch), automatyczne rozsuwanie D367 przy
przesuwaniu, pauzę elastycznego przy starcie stałego (D350) i samoczynne wstawianie buforów (T2450).

## Prognoza (`forecast.ts`)
- „Przedłuż” jak dotąd (D708 p. 4): biegnący z przodu z `endShiftOf > 0` – `ext`: blok o własnej godzinie, na który jego koniec (z buforem przejścia;
  bufor dekompresji po nim przedłuża `ext`) nachodzi, idzie za nim łańcuchem (`pushedByExt`, przeskok stałego), kolejny też; pierwszy wolny kończy `ext`.
- Domyślnie sztywna: elastyczny niezaczęty z własną godziną (`own`: bez kotwicy, bez miejsca zamiany D478) – `from = max(start, m)`, `due = start`,
  bez kursora, bez bufora przejścia, bez przeskoku za stały (D701 – obok). „Po bloku” – za kotwicą, też bez przeskoku. Bufor dekompresji – zaraz po
  końcu źródła (`max(moment, m)`). Łańcuch zostaje dla bloków bez własnej godziny i zapauzowanych (kursor, bufor przejścia, przeskok).
- `ForecastInput.chain` – stary łańcuch dla wszystkiego: liczy go rozsuwanie (`pushApart` – „przed” i „po”, `shown` – już sztywna oś), domykanie luk
  (`gaps.ts` `closing`), miejsce „Wstaw regenerację tutaj” (`regenHere.ts` – blok, którego łańcuch nie stawia tam, gdzie go położono, nie jest
  propozycją, D340) i bufory planu (`decompress.ts` `placementOf`). `day.ts` `shownForecaster(ctx, state, chain, pinned)`. `ForecastInput.pinned` –
  bloki, które łańcuch stawia jak sztywna oś (bez przeskoku za stały – także „po bloku”): `pushApart` przypina wszystko poza blokami, które
  muszą się ruszyć (`pins` / `move`): wstawiany i `placed` (D701: na swojej godzinie obok stałego – kolejne idą za nim, nie za stały; bufor
  dekompresji – zaraz po końcu źródła), bloki przed nim (na stałym, na innym, zaległe przy „teraz” – stoją) i bloki po nim, na które nic nie
  nachodzi. Ruszają się (`hitIn`): „za” (zaplanowane nie później niż wstawiony) i te, które oś pokazuje na miejscu wstawionego (jego grupy),
  `placed`, bloku przestawionego zmianą (zakotwiczonego) albo już ruszonego – pytane znów po każdym liczeniu; `liftsIn` – ruszany wpadający na
  przypięty `placed` idzie za niego. Zapis: `p.from > stood(b)` (miejsce na osi przed zmianą). „Po” wstawianym (`isAfter`) i kolejność „za” –
  według osi sztywnej (`onAxis`); blok pod biegnącym elastycznym (`underRun`; nie pod stałym – D701) – według łańcucha. „Rozłóż w luki” i miejsca „Zaplanuj…” (`gapFill.ts`) – sztywna oś (luki
  i „nic się nie rusza”), bez łańcucha.
- Minuty dnia (`day.ts` `underRunning`): elastyczny czekający pod biegnącym z przodu liczy się tylko poza nim (nie dwa razy w minucie); stały
  i czekający na „Zacznij” – w pełni (D701). Energia – ta sama reguła w `energy.ts` `pickFront`: z przodu biegnący (span nie `planned`) przed
  czekającym elastycznym niezaczętym; czekający nie kosztuje w tych minutach (koszt całości – na jego minuty poza biegnącym albo na końcu).

## Przesuwanie (ruszają tylko wybrane)
- `rigid.ts`: `anchorsToHours` (niewybrany „po bloku” ruszanego → `anchor: null`, `startMin` = miejsce na osi; bufor N7 idzie ze źródłem; zaczęty /
  zdjęty bez zmian), `overlapAfter` (na czym leżą ruszone: `blocks` – niestałe, niezaczęte, poza grupą ruszanego; blok grupy w tle trzyma przód;
  `fixedAt` – najwcześniejszy stały: planowany start, biegnący z przodu – start biegu, T3346), `overlapWords` („Nakłada się na 2 bloki · nakłada się na stały (12:30)”), `overrunOf` (biegnący z przodu nachodzi
  na pierwszy blok pierwszego planu o własnej godzinie zaplanowany od jego startu – minuty = `run.to − onto.from` (blok zakładany, D642 – od miejsca kafla, `drawn`; kafel skończony przed teraz – pomijany, T6089); tylko `restShiftable` – od D736 także stały i chroniony; nie sesja (też czekająca, D737), wykład, zajęcia – zjazdu, zdalne, stacjonarne –, dojazd (D738, D739), zaczęty; nie bufor ani regeneracja po bloku, T3722), teksty
  `overrunText` / `overrunAction`, `bufferProposalText`, `SPREAD_LABEL`, `BUFFER_INSERT_LABEL`.
- `groupEdit.ts`: `shiftedPlan` (łaty: `shiftPatches` + `looseAlong` – zaznaczony za niezaznaczonym „po bloku”, którego `anchorsToHours` naprawdę przypiął (nie bufor, zaczęty, zdjęty), z godziną o tyle samo, T3467, T3472; poza dobą – `judgeGroup` 'poza dniem', T3471 – + `anchorsToHours` dla `take ∪ along`), `shiftedDay` → `pushed: []`, `spread` (= `groupPush`
  sprzed 1.42, na dniu przed zmianą), `overlap`. `groupDrag.ts`: w dniu – `shiftedDay` z `along`; na inny dzień – bez rozsuwania celu, `DraggedDay.spread`
  i `overlap`; `dragPreview` – `shiftedPlan` (nic nie przesunięte). „Przenieś na…” (`movedDays`, okno `moveDays`) – bez rozsuwania celu (`spreadInto`:
  `plan`, `spread`, `overlap`), linia z „Rozsuń”. Na inny dzień (przeciągnięcie, „Przenieś na…”, panel, „Tydzień”) – `planEdit.ts` `onlySelected(stay,
  plan, wybrane)`: niewybrany „po bloku” zostaje w swoim dniu z godziną (`stayerStart`), bufor N7 idzie ze źródłem; `judgeGroup` 'moveTo' sam to stosuje.
- Kopia z Ctrl (D513, D707): `copyChange` – `pushed: []`; `copiedPlan` (grupa) – bez `groupPush`, `overlap`; dymek / linia – `overlapWords`, bez „Rozsuń”.
- Miniony blok dziś (D706, `TimelineItem.ahead`) – na „teraz” albo później, zaczęty bez przebiegu: `zakoncz-kopiuj.md`.
- „Dziś” pojedynczo (`dayPush.ts`): `dragChange` (ciało, krawędzie) i `parallelChange` – `pushed: []`, `anchorsToHours` w `others`; `moveSpread` /
  `moveOverlap(day, c, axis)` (oś: dziś `'forecast'`, inny dzień `'plan'` – w każdym wywołaniu) liczone przed zapisem (`TodayPage` `liesOf` →
  `showMoveLine`: „Nakłada się… · Rozsuń · Cofnij”, `undoEditAnswer`). Panel bloku – `panelChange` (nowy start / długość: `anchorsToHours` jak
  `dragChange`). Wstawianie (`addChange`, sprawy, regeneracja, „Rozłóż w luki”) – jak dotąd; na stałym – `moveOverlap(…).fixedAt` i
  `fixedOverlapText` po zapisie: „Dodaj” (dymek), „Zaplanuj…” jednej sprawy (`planningOf` `fixedAt`, także „obok” D694 – w jednym dymku z „Zaplanowano…” / „Równolegle z …”, D698), grupy (`planningOfGroup` `fixedAt`,
  linia `showCasesLine`), „Dodaj” w „Tygodniu” (`addWeekBlocks`, jeden dymek; zapisany więcej niż jeden dzień – z datą).
- „Tydzień” pojedynczo (`weekMove.ts`): bez `pushedOn`; `WeekMoved.lies`, `WeekPush.lies` / `act` („Rozsuń” w `WeekPushLine`; zapisane – linia bez obu przycisków, z `within` i „Cofnij” ruchu).
- „Rozsuń” = `groupActions.ts` `spreadDays(view, [daySpread(date, plan, pushed, ruszone)])`: zapis startów policzonych przy ruchu, tylko gdy
  przesuwane stoją nadal na `fromMin`, a ruszone (`DaySpread.moved` – id, start i długość z planu po ruchu) stoją tam, gdzie je postawił ruch, tak
  samo długie, według pliku dnia: zapisany ruchem (`inFile`, z `daySpread(…, fileAfter)`; pominięte – jeden blok, zapisany) i nieobecny w pliku –
  zmiana (np. „Cofnij” bloku szablonu, innego dnia, „Usuń”); niezapisany (idzie z kotwicą) – jak plan (inaczej `SPREAD_CHANGED_TEXT`, np. po
  „Cofnij” ruchu albo krawędzi); linia „Przesunięto N bloków · Cofnij” (`undoEditDays`), pasek – wyzwalacz znacznika.
- `GroupLine` – drugi przycisk (`GroupAct`, `actGroupLine`: linia znika, akcja raz).

## Linie nad osią „Dziś” (`RigidLines.tsx`)
- „Nachodzi na „X” · Przesuń resztę o N min” (dziś) – `runBlockGroup('today', [X], shiftRest N)` (D736: X i cała reszta po nim, stałe i chronione też).
- „Regeneracja po „X” (N min) · Wstaw” (D711, D712; dziś i przyszłe; najbliższa propozycja – `nearestProposal`: koniec bloku źródłowego z prognozy
  dziś, z planu innego dnia) – `context.ts` `bufferProposals` / `insertedBuffer` (zwykły blok Regeneracji „po bloku”; miejsce i starty przesuniętych z
  dnia policzonego – `model.state`, `pushApart(…, { shown: true })`; długość przycięta `bufferRoom` do startu pierwszego stałego (czekającego), który nie
  biegnie i nie skończył się przed nią, i do pory snu – bez miejsca null, linii nie ma), zapis `pushDayBlocks(…, line false)`, linia
  „Wstawiono regenerację po „X” · Cofnij”. Reguły – `dekompresja.md`.

## Timer (D701)
- `auto.ts` `fixedStartLists`: elastyczny z przodu → `block.fg` bg (reguła `fixedStart`), grupa biegnie dalej; `besideFixed` + `FIXED_BESIDE_RULE`
  ('fixedBeside') – koniec o planowanym końcu, `done`, `fin` (planowany koniec ≥ początek biegu w tle – także dokładnie w chwili startu stałego); elastyczny już
  po planowanym końcu w chwili startu stałego (`plannedEnd` < minuta startu) – `block.pause` jak D350 (z resztą grupy; T3346 zastępuje T3322). `timer.ts` `fixedStartPair` – para `block.fg` ↔ start (żywa, póki elastyczny biegnie w
  tle od tej chwili). Start stałego kliknięciem („Zacznij”) – `startEvents` `beside` (do planowanego końca; po nim – pauza): `block.fg` w tło, grupa biegnie;
  `besideFixed` rozpoznaje też taki start (`besideFixed(state, id, events)`: `block.fg` w tło i `block.start` stałego z tego samego kliknięcia w zdarzeniach dnia – odporne na `block.fix` i prośbę po fakcie, T3346). `engineView` – wiersz „X w tle od HH:MM (obok bloku stałego)”. `RULES_VERSION` 27.
- „Wstałeś później?” (`lateWake.ts`): „Zastosuj” przesuwa sztywno o opóźnienie także elastyczne bloki pracy poranka (`restMovable` – reguła D672, bez zmian po D736) przed pierwszym stałym,
  potem skraca do granicy jak dotąd; przesunięty na stały – `shifts[].fixedAt` (`overlapAfter` na planie po „Zastosuj”: bez zaparkowanych, także biegnący stały), w linii `LateWakeCard` „· nakłada się na stały” (bez przycinania, T3346).
