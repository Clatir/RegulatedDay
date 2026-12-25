---
paths:
  - "src/shared/engine/pastFix.ts"
  - "src/shared/engine/happened.ts"
  - "src/shared/pastText.ts"
  - "src/renderer/store/past.ts"
  - "src/renderer/features/plan/pastEdit.tsx"
  - "src/renderer/features/week/WeekPast.tsx"
  - "src/renderer/features/plan/Timeline.tsx"
  - "src/renderer/features/today/groupActions.ts"
  - "src/shared/engine/durationHistory.ts"
  - "tests/unit/engine/past-fix.test.ts"
  - "tests/fs/past-change.test.ts"
  - "tests/fs/past-added.test.ts"
  - "tests/web/past-edit.test.ts"
  - "tests/e2e/past-fix.spec.ts"
  - "tests/e2e-mobile/past-fix.spec.ts"
---

# Przeszłość poprawiana na osi (D1114, T6580–T6604, T6667–T6672, T6693, T6694)

Źródło prawdy: specyfikacja „Konwencje interfejsu” – „Przeszłość na osi”.

- **Jeden sędzia** – `engine/pastFix.ts`: `pastEdges(stan, id)` mówi, co wolno krawędziom i polom (godziny, granice, `start: false` – sesja, `planned`, `ran`), `pastGaps` – luki, `isPastAdd` – czy nowy blok
  leży cały przed „teraz”. Oś „Dziś” (`dayAxis`), kolumny (`horizonDay` → `HorizonBlock.past`, `HorizonDay.gaps`, tylko gdy rysują kafelki: `costs`), panel i telefon biorą to samo. Nowe miejsce z minionym blokiem –
  też stąd, nigdy własny warunek „czy miniony”.
- **Zapis** – `rd.pastChange(dzień, PastAct)` (`hours|add|off|instead|remove|free`) sądzi jeszcze raz na dniu z chwili kliknięcia i pisze zdarzenia z plikiem dnia razem (`DataFolder.pastChange`, wzór `wokeNow`); `undoPastChange` – całość albo nic
  (`pastChangeBack`; odmowa na stałe = `clickGone`). Zdarzenia aplikacji (`autoRule`) i ocena bloku nie odmawiają „Cofnij”; Twoje kliknięcie na tym bloku – tak.
  „Już cofnięte” dopiero, gdy z dodanych bloków nic nie zostało **i** wszystkie inne zdarzenia zmiany są cofnięte (T6668: „Coś innego”, potem „Usuń” dopisanego – „Cofnij” oddaje blok
  pierwotny, dopisany nie wraca; tak samo, gdy usunął go inny komputer).
- **Zdarzenia są stare** (`block.fix`, `undo` z powodem `past`, `block.end`, `happenedDrafts`), nowe jest tylko opcjonalne `past: true` w `block.start` bloku dopisanego wstecz (`RULES_VERSION` 33 – to, że liczy go wpis, T6667). Powód `undo` nigdy `'user'` (to mówi
  „nie zaczynaj”, `selfRun.ts`).
- `ranHours` próbuje kolejności poprawek na złożonym logu i bierze pierwszą, która daje te godziny: poprawka końca; koniec aplikacji cofnięty i podany (jak rytuał, D190); koniec przed ostatnią pauzą – `END_AT_RULE` (przebiegi
  przycięte, D700). Rytuał („Skończył się o …”, `ritual.ts`) woła `pastEndDrafts`, a wiersze `away`/`shutdown` – `endedAtDrafts` (koniec + ich znak odpowiedzi) – ta sama reguła. `pastEndDrafts` przy godzinie, którą blok już ma, daje
  null: wołający pisze wtedy zwykły koniec podany przez Ciebie (D190), nigdy pustą listę. Pytanie po powrocie (`DataFolder.answer`) celowo zostaje przy swoich zdarzeniach – jego „Cofnij” zna tylko je (`clickUndo.ts`, D1126).
- Zaparkowany po starcie (`parkedRun`): koniec najwcześniej 5 min po ostatnim wznowieniu – jego zdarzenie końca trzyma blok na liście (D1040), więc przebiegów nie przycinamy; odmowa `PAST_TEXT.parked`.
- **Blok dopisany wstecz** (`addedPast(fakt)` – wszystkie przebiegi z tego jednego startu, także rozcięte prośbą wpisaną po fakcie; zaczęty jeszcze raz jest zwykłym blokiem) – jedno źródło na każde pytanie, nic nie wyrównuje pliku z logiem:
  - **Czym był** (T6667) mówi jego wpis w planie. `addedAsPlanned(fakty, bloki, plan)` (`happened.ts`) kładzie na `BlockFact.planned` i tło przebiegu to, co dałby „odbył się” zapisany teraz z tego wpisu (`happenedPlanned` → `startPlannedOf` –
    to samo czytanie co w `foldFacts`; nowe pole startu dopisz w `startPlanned`). Robi to `computeDay` zaraz po `blockInfos` (też dla faktów widoku startu), więc energia, statystyki, luki, nazwa i ocena czytają fakty jak dotąd. Bez wpisu w planie – to, co niósł start; po ponownym starcie – długość i „kończy się sam” jego startu. Kto składa sam log (`foldFacts`) i pyta o te pola dopisanego bloku, woła tę
    funkcję (`store/day.ts` `plannedDay`) albo bierze pole z planu (`blockDurations(…, plan)`, gdy `holdsAdded`).
  - **Koszt rutyny** (D512, T6694) nigdy nie jest dzisiejszy: z chwili dopisania, póki rutyna ta sama; wybranej później – z chwili wyboru, `PlanBlock.chosenRoutineCosts` (mapa po id rutyny). Dopisuje go jedno miejsce – `DataFolder.enqueue`
    (`withChosenRoutine`) do edycji, która zmienia `routine` albo `categoryId` dopisanego bloku. Pierwszy zapisany zostaje (`isChosenCost` w `editQueue` i `records`, bez pytania; „Cofnij” wyboru go nie zdejmuje), kopia bloku go nie bierze. Nieznany
    (nieczytelny plik, wybór starszej wersji) – bez pola, jak start, który go nie znał (T1372, T1432).
  - **Kiedy był** (T6669) mówi log: `PastAct hours` (krawędź, godzina i długość w panelu) i rytuał (zwykłe `block.fix`). `planned.durationMin` = długość przebiegu (nikt jej nie planował). Krawędź i panel przesuwają też wpis (`PastUndo.moved`; blok
    „po bloku” albo obok innego – sama długość), rytuał nie. Miejsca pokazują przebieg, nigdy wpis: panel – `asItRan`.
  - Zmiana pola to zwykły zapis dnia (bez `PastAct`, bez własnej linii „Cofnij”); w panelu rozdziela je `addedChange`: sama godzina albo długość → `hours`, reszta → plan bez długości, którą niesie rutyna albo podkategoria.
  - `planned` w `pastEdges` jest null, wymiana i rozsuwanie nic o nim nie mówią (`exchange.ts`).
- „Cofnij” (T6672) oddaje dokładnie zdarzenia i pola tej zmiany – nigdy nie pisze przebiegu z wpisu na nowo.
- **„Czy od tego końca coś się zaczęło”** (T6693; „Cofnij” „Zakończ o…”, „Usuń” biegnącego, ostatniego kroku – `begunSinceEnd`; kliknięcia paska – `clickUndoEvents`; zaparkowania z menu – `groupLogUndo`) mówi jedno `begunSince` w `facts.ts`.
  Start kliknięty stoi zawsze (o kolejności mówi jego `block.start`, nie poprawka początku). To, co tylko mówi, co było – `how: 'plan'` bez `autoRule`, koniec poprawiony (`block.fix`) albo cofnięty i podany od nowa, prośba `mode: 'after'` – stoi na drodze dopiero, gdy sięga za minutę, od której blok
  biegłby dalej: nigdy dwa bloki na pierwszym planie w jednym miejscu. Nowy taki warunek – też tędy.
- **„Usuń”** takiego bloku = `PastAct remove` (kilka naraz): wpis pliku (surowy, `PastUndo.taken`), przebieg i własne załączniki (`attachments`, dokładane w `DataFolder` do tego samego `editStep` – `dayStep(…, also)`; nieudany log oddaje wszystkie). Okno:
  `removePastAdds` – z panelu (`TodayPage.removeBlock`, dymek `pastToast`) i z grupy (`groupActions.removeDays`: dopisane osobno, reszta `removePlanned`, jedna liczba i jedno „Cofnij” do powtórzenia). Blok, który naprawdę biegł – D336 bez zmian.
- `wasPastAdd` (okno samo dopisało blok) obowiązuje tylko do chwili, gdy odczytany dzień zna jego przebieg (`pastAddsSeen`) – potem rozstrzyga `addedPast` dnia: przeciągnięty na później (D706) jest zwykłym blokiem planu.
- „Wolne” to odpowiedź `gap:<od>-<do>` = `free` w logu; luka znika, bo ją wypełnia (`freeGaps`), nie dlatego że ktoś ją ukrył.
- **Okno** – `usePastEdit({ view, day, tiles, gaps, names })`: zmiany z linią `showGroupLine(view, …)` (`changePast`), karta `GapCard` (komputer – portal ≤ 320 px, telefon – `Sheet`), pasek telefonu `PastBar`, zaznaczenie telefonu. Linia znika dopiero po udanym
  cofnięciu (`UndoNotDone` ją zostawia). Odpowiedzi luki – `gapChoices` (`DurationHistory.done` – liczba skończonych bloków, też dopisanych wstecz i skończonych przez aplikację, bez bufora dekompresji; to nie próbki czasu `byCategory`; bez pracy, sesji, próśb, wykładu i zajęć); karta trzyma te, z którymi się otworzyła.
- Karta nigdy nie jest ukryta na czas pomiaru (`visibility: hidden` – ukryta nie bierze fokusu, a przy ograniczonym ruchu z indeksu CSS zmiana widoczności trwa klatkę dłużej): Enter pytałby na luce od nowa. „Inne ▸” i krok wstecz oddają fokus
  odpowiedziom.
- `Timeline`: `TimelineItem.past` wygrywa z krawędziami D365; `Drag.past` – bez rozsuwania i energii na próbę, trzymanie po upuszczeniu jak zwykle. Klik osi w luce rozstrzyga `useGridCreate.onClick` (klik ≠ przeciągnięcie), przycisk luki sam bierze tylko
  klawiaturę (`e.detail === 0`). Telefon (`compact`): kafelek bez krawędzi, uchwyty `pastHandles` leżą poza kafelkiem (44 px), pierwsze dotknięcie `onPick`, drugie otwiera – także szybkie dwa, bez zmiany nazwy w miejscu.
- Kolumny: `useWeekEdges` (własny gest na krawędzi, `stopPropagation` przed `liftBlock`; klik po puszczeniu i po Esc połknięty), `WeekGap`, `WeekEdgeHint`. Telefon w kolumnach nie ma krawędzi – dotknięcie otwiera dzień.
- Nowe bloki: `TodayPage.add` i `addWeekBlocks` pytają `isPastAdd` i idą przez `addPast`; dymek „Dodano blok – odbyty” cofa plan z faktami (`takePastAdd`, `pastToast`). Sprawa na minionej godzinie (`planCase`) i kopie (Ctrl+V, Ctrl+przeciągnięcie) idą zwykłą drogą: niosą plan, nie fakt.
