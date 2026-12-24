---
paths:
  - "src/shared/engine/pastFix.ts"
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

# Przeszłość poprawiana na osi (D1114, T6580–T6604, T6667–T6674)

Źródło prawdy: specyfikacja „Konwencje interfejsu” – „Przeszłość na osi”.

- **Jeden sędzia** – `engine/pastFix.ts`: `pastEdges(stan, id)` mówi, co wolno krawędziom i polom (godziny, granice, `start: false` – sesja, `planned`, `ran`), `pastGaps` – luki, `isPastAdd` – czy nowy blok
  leży cały przed „teraz”. Oś „Dziś” (`dayAxis`), kolumny (`horizonDay` → `HorizonBlock.past`, `HorizonDay.gaps`, tylko gdy rysują kafelki: `costs`), panel i telefon biorą to samo. Nowe miejsce z minionym blokiem –
  też stąd, nigdy własny warunek „czy miniony”.
- **Zapis** – `rd.pastChange(dzień, PastAct)` (`hours|fields|add|off|instead|remove|free`) sądzi jeszcze raz na dniu z chwili kliknięcia i pisze zdarzenia z plikiem dnia razem (`DataFolder.pastChange`, wzór `wokeNow`); `undoPastChange` – całość albo nic
  (`pastChangeBack`; odmowa na stałe = `clickGone`). Zdarzenia aplikacji (`autoRule`) i ocena bloku nie odmawiają „Cofnij”; Twoje kliknięcie na tym bloku – tak.
  „Już cofnięte” dopiero, gdy z dodanych bloków nic nie zostało **i** wszystkie inne zdarzenia zmiany są cofnięte (T6668: „Coś innego”, potem „Usuń” dopisanego – „Cofnij” oddaje blok
  pierwotny, dopisany nie wraca; tak samo, gdy usunął go inny komputer).
- **Zdarzenia są stare** (`block.fix`, `undo` z powodem `past`, `block.end`, `happenedDrafts`), nowe jest tylko opcjonalne `past: true` w `block.start` bloku dopisanego wstecz – `RULES_VERSION` bez zmian. Powód `undo` nigdy `'user'` (to mówi
  „nie zaczynaj”, `selfRun.ts`).
- `ranHours` próbuje kolejności poprawek na złożonym logu i bierze pierwszą, która daje te godziny: poprawka końca; koniec aplikacji cofnięty i podany (jak rytuał, D190); koniec przed ostatnią pauzą – `END_AT_RULE` (przebiegi
  przycięte, D700). Rytuał („Skończył się o …”, `ritual.ts`) woła `pastEndDrafts`, a wiersze `away`/`shutdown` – `endedAtDrafts` (koniec + ich znak odpowiedzi) – ta sama reguła. `pastEndDrafts` przy godzinie, którą blok już ma, daje
  null: wołający pisze wtedy zwykły koniec podany przez Ciebie (D190), nigdy pustą listę. Pytanie po powrocie (`DataFolder.answer`) celowo zostaje przy swoich zdarzeniach – jego „Cofnij” zna tylko je (`clickUndo.ts`, D1126).
- Zaparkowany po starcie (`parkedRun`): koniec najwcześniej 5 min po ostatnim wznowieniu – jego zdarzenie końca trzyma blok na liście (D1040), więc przebiegów nie przycinamy; odmowa `PAST_TEXT.parked`.
- Blok dopisany wstecz (`addedPast(fakt)`): jego plan to to, co było – `planned` jest null, wymiana i rozsuwanie nic o nim nie mówią (`exchange.ts`). Dokładnie jeden przebieg: zaczęty jeszcze raz
  jest zwykłym blokiem.
- **Niezmiennik dopisanego bloku (T6667): wpis pliku = to, co niesie jego start** (`block.start.planned`, `bg`, godziny) – energia, statystyki, historia i luka czytają start, nigdy wpis. Pilnuje go jedna funkcja `pastRunDrafts(ctx, stan, ids, teraz)`:
  gdzie się rozjechały, cofa zdarzenia przebiegu i pisze „odbył się” od nowa z wpisu (`CARRIED_FIELDS`; nowe pole wpisu, które ma iść do startu – dopisz tam i w `startPlanned`). Zostaje koszt rutyny z chwili startu, póki rutyna i podkategoria te same
  (D512); sama grupa nie jest powodem.
- **Godziny przebiegu (T6674)** idą za wpisem tylko tam, gdzie zmieniła je ta zmiana (`runs`: `given` krawędzi i rytuału, początek albo długość wśród pól, różnica wpisu przed edycją i po niej – `givenRuns`). Bez tego stoją jak w logu (`stoodRun`): wpis
  sam ich nie rusza (starsza wersja zmieniła plan na 15:00; połowa przeciągnięcia D706 przed `unrun`), chyba że te same godziny niesie inny żywy start bloku (dwa komputery naraz, pola pliku złączone). `planned.durationMin` zostaje wtedy z dawnego
  startu – po nim `pastRunBehind` poznaje, że długość poprawił log (`block.fix` z rytuału starszej wersji): prowadzący po 5 min przepisuje wpis (`fields: {}`), nigdy przebieg. `fieldsChange` zawsze najpierw ustawia wpis na godziny z osi (`right` –
  poza `PastUndo.edits`, więc „Cofnij” ich nie oddaje).
- Rytuał „Skończył się o …” dopisanego bloku (tylko wiersz `fixedMinutes` – jego koniec nie ma reguły) = `PastAct hours` (`addedEndAct` w `DataFolder.ritualAnswer`), nigdy samo `block.fix`; ta sama godzina, którą blok ma – zwykła odpowiedź (D190).
- `pastRunDrafts` wołają:
  - panel – `PastAct fields` (`TodayPage.saveFields` → `pastEdit.acts.fields`; jeden zapis i jedna linia „… · Cofnij”; `hours` dopisanego to też `fieldsChange`; długość niesiona przez wybraną rutynę pominięta – `addedFields`; blok serii – zwykłe pytanie o zakres);
  - każda inna edycja dnia – `DataFolder.edit` → `followAdded` (F2, menu, „Tydzień”, „Cofnij” i Ctrl+Z zwykłej edycji; nieudany log – `takeBack` pliku i błąd). Nowa droga edycji dnia musi iść przez `edit` albo `dayStep` z tą funkcją;
  - prowadzący – `addedTasks` w `check()` (dziś i wczoraj, nie zamrożony, bez czekającej edycji, rozjazd stoi ≥ `ADDED_GRACE_MS` 5 min): plik zmieniony przez starszą wersję albo odpowiedź na pytanie o konflikt; `own` – porównuje
    tylko pola wpisu, nie ustawień.
- „Cofnij” zmiany pól albo godzin dopisanego (`PastUndo.edits` – pola z wartością przed i po): działa, póki te pola stoją jak po zmianie; zmiany innych pól zostają, a przebieg idzie za wpisem (`editsBack`, `followed`). Po kolei od końca oddaje plik i skuteczny
  log co do bloku – próba losowa `tests/fs/past-added.test.ts` (`RD_PAST_SEEDS`, `RD_PAST_FROM`).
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
