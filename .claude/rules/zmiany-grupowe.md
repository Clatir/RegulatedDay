---
paths:
  - "src/shared/engine/groupEdit.ts"
  - "src/renderer/features/today/groupActions.ts"
  - "src/renderer/features/templates/templateGroup.ts"
  - "src/renderer/features/plan/groupRun.ts"
  - "tests/web/group-run.test.ts"
  - "src/renderer/features/templates/templateDay.ts"
  - "src/renderer/features/templates/templatePush.ts"
  - "tests/unit/engine/group-edit.test.ts"
  - "tests/unit/engine/group-edit-calls.test.ts"
  - "tests/web/group-actions.test.ts"
  - "tests/unit/engine/group-edit-auto.test.ts"
  - "tests/web/group-menu-auto.test.ts"
  - "tests/fs/group-edit.test.ts"
  - "src/shared/engine/groupDrag.ts"
  - "src/renderer/features/plan/groupDrag.ts"
  - "tests/unit/engine/group-drag.test.ts"
  - "tests/web/group-drag.test.ts"
  - "src/shared/engine/saveAs.ts"
  - "src/renderer/features/plan/saveAs.ts"
  - "src/renderer/features/plan/SaveAsDialogs.tsx"
  - "tests/unit/engine/save-as.test.ts"
  - "tests/fs/save-as.test.ts"
  - "tests/web/save-as.test.ts"
  - "tests/e2e/save-as.spec.ts"
  - "src/shared/engine/shiftRest.ts"
  - "tests/unit/engine/shift-rest.test.ts"
---

# Zmiany grupowe bloków (D527–D531, ciąg Z – logika i zapis)

Źródło prawdy: specyfikacja „Zaznaczanie wielu i zmiany grupowe” (Konwencje interfejsu), D527–D531, T1541. Zaznaczanie, menu i teksty
linii – moduł Z1 (`src/shared/groupText.ts`); tu tylko dane.

## Czysta logika – `engine/groupEdit.ts`
- `GroupAction`: `category` (z wariantem), `variant`, `cost` (null – „Jak podkategoria”), `routine` (`minutes` – długość rutyny, 0 – zostaje,
  D480), `autoStart` (D1058, D1083 – jedna pozycja „Zaczyna i kończy się sam”, `value` null – „Jak podkategoria”; bierze zaczęty – zmienia jego koniec, pomija tylko skończony i zdjęty; zapis z lustrem `autoEnd`, T6252; `fieldDay` – zdarzeniem dziennika tylko koszt), `shift` (±min, minuta po minucie), `moveTo`, `cancel`, `park`, `remove`. `judgeGroup(day, ids, a, today, { stay })` → `take`,
  `along` (zakotwiczone do ruszanego – idą za nim, nic własnego nie pisze się), `same`, `skipped` (`SkipWhy` – krótkie słowa linii).
- Pomijanie = reguła pojedynczego bloku: pola – zaczęty pominięty (przykład spec.), rutyna tylko rodzaj „rutyna”, wariant swojej
  podkategorii; koszt – `costEditable` (zaczęty i trwający – `block.cost` od teraz, D501); przesunięcie i przeniesienie – `movableBlock`
  (D305/D417: zaczęty, zdjęty, sesja, wykład, zjazd, zakotwiczony, bez godziny, minął; przeniesienie – dzień miniony nigdy, D426 – `zostaje`);
  odwołaj / zaparkuj – tylko dziś, bez zaczętych i zdjętych (reszta – `timerAction`); usuń – każdy (zaczęty – D336).
- Ocena jednym `lookupOf` na wywołanie (mapy, `costChangesOf` raz). Start przesunięcia – `axisStart` (dziś z prognozy, minuta z własnym
  numerem – doba 25 h: druga 02:xx → 03:00).
- D708 (reguły `sztywna-os.md`): „Przesuń o” i przeciąganie ruszają tylko wybrane – `shiftedDay` / `shiftedPlan` bez rozsuwania (`spread`, `overlap`,
  „po bloku” → godzina, także na inny dzień – `onlySelected`), „Rozsuń” = `spreadDays`; „Przenieś na…” i kopia z Ctrl bez rozsuwania. Opis `groupPush`
  niżej – to, co liczy `spread`.
- Zapis: `fieldDay`, `shiftedDay` (`shiftPatches`: zaznaczone jednej grupy równoległej jadą razem i zostają grupą, reszta zostaje), `removedDay`
  (Twój – z pliku, migawki – `cancelled`), `movedDays` (kolejno `moveBetweenDays`, blok obok pierwszego zostaje obok, gdy ten też jedzie).
  Rozsuwanie `groupPush`: jedno `pushApart` od pierwszego ruszonego z pierwszego planu, pozostałe ruszone jako `placed` (trzymają godziny,
  blok pchnięty – podniesiony, zapisany albo pokazany później niż przed zmianą – który stanąłby tuż przed takim i go opóźnił, idzie za nim;
  nietknięty zostaje, chyba że zaczyna się na samym starcie postawionego – wtedy idzie za nim, T1750) – zapisany start = pokazany (D367; test niezmiennika w `group-edit.test.ts`).
- „Cofnij”: `fieldsUndoOf` / `fieldsUndoIn` (tylko `UNDO_KEYS`, PRZED i PO), `undoFields` / `undoFieldsIn` – blok wraca, gdy każde jego pole
  ma nadal wartość PO, inaczej `kept`; blok migawki, którego wpis zmiana dopisała (`added`), wychodzi z pliku, póki wpis stoi jak po niej;
  `undoRemoval`; `groupFreed` (D368 – zakotwiczony w czasie kotwicy, gdy ta coś zwalnia); `groupLogDrafts` (bloki według godzin z prognozy, remis – kolejność planu; każdy
  raz – powtórki odrzuca silnik, IPC nie; zdarzenia wcześniejszych dołożone raz do faktów – `foldFacts`) / `groupLogUndo` – `undo` zdarzeń grupy (`rule` 'user'; D682 – też `block.end` `rule: 'park'` zaczętego, cofany tylko bez późniejszego startu, prośby, „Odcinam się” – inaczej `kept`) i zapisanych z nimi (ten
  sam komputer i chwila, `workEnd`: park, koniec zapauzowanej – zawsze); „Zaparkuj” (D682, T3191): `groupLogDrafts`, `judgeGroup` i `ruleVerdicts.park` (`dayActionWhy(…, 'park')`) biorą też zaczęty nieskończony (biegnący stały / sesja – `stały`, skończony – `skończony`); `restored` – bloki grupy znów w planie po cofnięciu, `kept` – reszta grupy.
  `groupEnergy` – `lowestEnergy` przed i po (null: brak prognozy albo bez zmiany).

## Zapis w oknie
- „Dziś” – `today/groupActions.ts` `changeDayGroup(date, ids, a, { at })` = `changeDaysGroup([{ date, ids }])` (kolumny – wiele dni: jedna edycja, wpisy
  dni z własnymi załącznikami – `ownedEntries`, przeniesienie z kilku dni – `movedDays` po kolei i jedno `pushedInto`, cel nie do policzenia – bez rozsunięcia; energia – dzień zmieniony: dziś,
  gdy się zmienił, inaczej jedyny zmieniony) → `GroupDone` (`changed`, `skipped`, `same`, `seriesOnly`, `pushed`, `energy?`, `stayed?`,
  `waitingDays?`, `refusedDays?`, `undo(at?)`). Każdy dzień według własnego wpisu (`fateAt`): zapisane liczą się i wracają jednym „Cofnij”,
  pytanie / odmowa – dopisek linii (komunikat zapisu mówi dlaczego). „Cofnij” pamięta, co zrobił: dzień odrzucony albo nieczytelny – przy
  następnym (`saved` false – linia zostaje, `UndoNotDone` bez drugiego komunikatu); pytanie – cofnięty, czeka na odpowiedź (`waitingDays`, bez
  ponowienia). Jedna reguła: do linii i „Cofnij” tylko części zapisane (`outcomeFate` ze `store/data`; przeniesienie – połowa celu decyduje,
  liczą się źródła zapisane; koszt zaczętego – zdarzenie niezależnie od pliku dnia). Dzień czytany i liczony w turze zapisu (`countedAll`); jedna zmiana pliku; dziś z
  rozsunięciem – `planPushed(…, false)` (sam znacznik, T1541); blok serii – „Tylko to” (zmiana dnia, bez pytania). Przeniesienie – jedna
  edycja (cel – właściciel, źródło i rozsunięcie z `after`, T952), „Cofnij” – `undoWeekPush` (oba dni albo żaden). Dzień bez pliku i bez zmian
  w nim – bez wpisu (`dayEntry`). Usuń – trwające dziś
  najpierw `removeBegun` (wpis dnia dzisiejszego odrzucony – `undoRemove`), załączniki z dniem (T923); „Cofnij” – plik, potem `undoRemove`.
- Odwołaj / zaparkuj – IPC `groupLog(day, kind, ids)` i `undoGroupLog(day, ids)` (`folder.ts` przez `dayAction` – dzień jak pasek, D345;
  `written` – identyfikatory dla „Cofnij”, jak `closeDay`/`undoClose`).
- „Szablony” – `templates/templateGroup.ts` `changeTemplateGroup({ templateId, from }, ids, a)`: identyfikatory wersji; w turze zapisu szablon
  z widoku i dzień wersji (`templateDay.ts` `templateDayOf` – ta sama reguła co strona), jedna zmiana wersji od `from` (bez zmiany – bez wersji
  i „Cofnij”); usuń – odmowa przy `attachmentsUnread`; przesunięcie – `templateShift` (`frameOf`, `reshown` – wspólne z `inTemplate`; `preview` – podgląd przeciągania; `along` – D721: niewybrany „po bloku” zostaje z godziną; `alongside` po id wersji – T3461).

## Reszta dnia – „Przesuń resztę dnia o…” (N17, D584, D672, D677, D678, D736–D739, D742, D743, D1082, T2465–T2475, T2490–T2494, T3700–T3751, T6240–T6246)
- `restOf(day, ids, today)` (`restIn`) → `atMin`, `atIdx` (najwcześniejszy zaznaczony, każdego rodzaju: `axisStart`; trwający dziś = teraz; zaczęty poza planem
  albo skończony – prognoza albo `startedAt`; spoza prognozy – `planAxisIdx`, T3717) i `take` od `atIdx` – dziś po `from` prognozy (niezaczęty spoza prognozy – w tle, stały / czekający po oknie – po planie, jak rysuje go oś,
  T3701, T6241 zastępuje T3705; zaczęty zaznaczony – też od miejsca planu, T6240; blok zakładany przez rysunek, D642 – po miejscu kafla, `l.assumed`, od startu kafla zaczętego zaznaczonego, T6089), dzień przyszły po planie (T2491; „po bloku” za buforem kotwicy – `planAxisIdx`/`planAxisStart`, też w `axisStart`, T3707).
  `take` = `restShiftable` (`pushApart.ts`): każdy rodzaj (elastyczny, stały, chroniony, w tle), o własnej godzinie albo „po bloku”; nie `restKeepsKind` –
  `restStaysKind` (rodzaj „sesja”, też Twój i czekający; „zajęcia zdalne”; `lectureOrCommute` – wykład, dojazd i „Zajęcia”, warstwa wykładów, zjazdu, sesji;
  D737–D739, T3706, T3712, T3718) i bufor N7 / regeneracja po bloku (`restAfter`) „po bloku” (z godziną jadą o N, T3713); nie zaczęty, zaparkowany, odwołany.
  Zostający rodzaj „po bloku” bloku reszty jedzie z kotwicą bez zapisu (D742, T3739); jeźdźcy ruszonego (`riddenBy`: bez zaczętych i zdjętych w łańcuchu, T3746; blok obok jeźdźca – grupa `groupRootOf` bez `placedAfter`, T3743, T3747, T3750; zdjęty sam – nie liczy się, T3745) – reszta w `edge` i `over`, tak jak pokazuje ich dzień (dziś prognoza, T3740, T3741). Grupa jedzie cała – obok: `placeWhy` null i nie `restKeepsKind`
  (obok pierwszego bez godziny – „bez godziny” też jedzie). Dzień miniony – nic. `judgeGroup` 'shiftRest' przed „nie ma”; `ruleVerdicts.rest`.
- D1082 (T6242, T6243): `restStarts.ts` – `restStartBack` (start `REST_BACK_RULES`, blok `untouched`; „Cofnij” timera + samoczynny koniec; `undo` z `reason: 'rest'`),
  `restDayOf` (dzień z cofniętymi startami bloków, które reszta bierze – symulacja; `judgeGroup`, `ruleVerdicts.rest`, `shiftedRestDay` tylko „Później” → `back`;
  `keep` – start zostaje). Okno `editDays`: `restStarts` (IPC, `folder.restStarts`) przed plikiem, plik odrzucony – `undoRestStarts`; „Cofnij” – plik, potem
  `undoRestStarts(dzień, ids, keep = undoFields.kept)` (`restStartsAgain`; blok lub para ruszone od tego czasu – `kept`, T6245); plik niezapisany – start wraca, bez Ctrl+Y (T6244). „Tydzień”: zaczęty sam i nietknięty – `pushable` (`restMovesKind`); `restFrom` (T6246). Testy:
  `rest-shift-anchored.test.ts`, web `rest-starts.test.ts`.
- `shiftedRestDay(day, raw, ids, minutes, today, onUnsettled, changes)` → `DayChanged` + `moved` (start albo kotwica zmienione – liczba linii) + `over`.
  `shifted` – sztywno (D672, D677): cel pierwszego bloku grupy = `axisStart` (z `drawn` – kafel zakładanego, T6089) ± N, najwyżej 03:59; `shiftPatches(…, 0, cel, stayAt)` – zostający poza
  grupą na miejscu grupy za buforem, ≤ 03:59 (T3716, T3720); kotwica → `anchor: null` (chyba że obok); bez `pushApart` (prognoza bez zmian, D683).
  Wcześniej: granica = dziś `max(04:00, teraz)`, inny dzień 04:00; cel < `edge` staje na `edge`, `edge` = jego koniec (najdłuższy z grupy albo pokazanych po niej „po bloku”, `reach`; grupa, która zostaje – też z pokazanymi po niej i z blokami grupy spoza reszty, `keep`, przycięta czy nie, D743, T3746, T3749), nieprzycięty ruszony – granica;
  cel ≥ planu z osi (`planAxisStartsOf`, T3714) – grupa zostaje z kotwicą; grupa w tle – najwyżej na granicy, `edge` bez zmian (T3701).
  Później: za 03:59 (T2492) `laidBack` – ogon od pierwszej głowy na 03:59: najpóźniejsze starty po minucie w kolejności, nad podłogą (głowa przed ogonem; pokazany
  przed pierwszym z ogona w prognozie (T3708) blok, który zostaje – według planu, trwający według miejsca, „z głową” według klucza kotwicy; `infos` z planu po
  zmianie, T3725; dziś – teraz), ≤ 03:59 i nie przed startem sprzed zmiany (`planAxisStartsOf`); za mało minut – `onUnsettled`. Nic nie przesunięte – plik bez zmian.
- Bufory N7 (T2493, T2475): nigdy w `take` ani w zapisie; z `changes` `withBuffersLaid` liczy plik od nowa – blok, który bufor przesuwa dalej, zapisany i policzony (D583).
- `over` (T2470, tylko pogorszenie): `dayEnd` (później), potem nakładanie w obie strony na stały, potem chroniony (`RestOnto`; `ontoOf` przed i po: pary blok reszty ×
  blok z przodu spoza reszty – sprzed niej, zaczęty, `restStaysKind` planu jak stały, też w tle (D739, T3719, T6317); bez bloków spoza planu (T3723, T3730); jeźdźcy (T3740) – w parach jak reszta, rodzaj zostający
  nie jest stałym, chroniony tak; dziś zostający za zdjętym w łańcuchu do reszty – według prognozy (`behind`, `through`, T3748); nowa para – `n`, `atMins`; nakładanie na zaczęty i blok przed resztą – bez ostrzeżenia), potem (później) `max`, `boundary`, `bedtime` – `dayEnd`
  i `bedtime` bez `lateByNature` (T3715); `restOverText`, `restOversText` („ostrzeżenia w K dniach”).
- Okno: `editDays` – `changed` = `moved`, `pushed` 0, `told` = `moved`, `over`, `changes` = `rd.settings`, seria – z `moved`; „Cofnij” jak „Przesuń o”. `templateGroup`
  odmawia. Kolumny (T2494): `restLeftIn` → `MenuBlock.restNone` (`HorizonBlock.pushable` – `restShiftable`, dziś tylko to, co weźmie `restIn`, T3709); `NONE_REST`
  – „zaczęte, sesje, wykłady, zajęcia i dojazdy zostają” (D739). Nic nie przesunięte – bez wpisu dnia. Linia: `blockLineText`, `nothingText(d, a)`.
  Testy: `shift-rest.test.ts`, web `group-menu`/`group-run`/`group-actions`, E2E `group-select.spec.ts`.

## Przeciąganie grupy (D531, Z6)
- Czyste – `engine/groupDrag.ts`: `judgeDrag(dni, klucze {date,id}, {days, minutes}, today, { inView, copy })` → `take` (`DragMove`: dzień, cel, nowy start =
  `axisStartsOf` + minuty – jeden lookup na wywołanie), `along`, `stayed` (`DragStayWhy` – słowa „1 został – już trwa”: `stayWordOf` z `SkipWhy`). W dniu –
  reguła „Przesuń o” (`judgeGroup` 'shift'), na inny dzień – „poza dniem” z 'shift', reszta z 'moveTo' (zakotwiczone D424/D426); cel miniony – „dzień minął”,
  spoza widoku – „poza widokiem”; kopia nie bierze zakotwiczonych („zakotwiczony”, też w szablonie). `draggedDays` → `days`, `stages` (najpierw połówki
  przynoszące – `owner`, T952), `links`, `sources`, `copies`, `moved`. W dniu – `shiftedDay`; na inne dni – `moveTarget` dla wszystkich par, potem
  `moveSource`, rozsunięcie `groupPush` na `dayPlan` po zmianie (`withPushedStarts`; sam plan – `pushedPlan`); `DragJudged.delta` (T1779); kopia –
  oryginały `fixed` w rozsuwaniu, kopie grupy równoległej zostają grupą – część bez pierwszego bloku: pierwsza z części jest nowym pierwszym (`copyHeads`,
  T1766, T1770). `dragPreview` – tylko plan (`shiftPatches` + `groupPush`, kopia – `copiedPlan`; T1778); id kopii w podglądzie – `copyKeyOf`.
- Okno – `plan/groupDrag.ts`: `dragDayGroup({ view, keys, delta, copy, inView })` – dni czytane i liczone w turze, jedno `edit` (zależne `after` = wszyscy
  właściciele; „dziś” i dni liczone w turze, T1773), linia `showGroupLine` (`dragLineText`), nic nie pojechało – komunikat. „Cofnij”: w obrębie dnia – jak
  „Przesuń o” (`fieldsUndoOf` / `undoFields`, T1763; reguła `undoEditDays`: zapisany dzień liczony raz, z pytaniem – bez liczenia, nigdy ponownie,
  odrzucony / nieczytelny – kolejne „Cofnij”, `UndoNotDone`, T1772); na inne dni – `undoDays` (`takeBackDays`, składowe `links` razem, źródła pierwsze; ta sama pamięć dni, T1780);
  `keptText`. Kopia – `change` (sprawy z dniem, załączniki w tle, „Cofnij” dzień po dniu – `stands` z `blockCopy.ts`). Szablon – `dragTemplateGroup` (ruch =
  `changeTemplateGroup` 'shift', kopia = `templateGroupCopy`), `templateDragPreview` (`moved` = przeciągane i zaznaczone zakotwiczone, D721; `templateShift(…, { preview: true, along })`).
- Gesty: `Timeline.groupDrag` (`has`, `preview`, `drop`; bez strefy równoległej; Esc przy wciśniętym – także przed progiem 4 px – odwołuje w fazie
  przechwytywania i wycisza klik myszy po nim – do puszczenia (+ jedna tura), `lostpointercapture` albo naciśnięcia; klik z klawiatury nigdy, T1764, T1777;
  trzymanie z podglądu miejsca upuszczenia – `groupPreviewAt`, T1776; chwycony, który zostaje – bez trzymania, T1767). `DayGrid`: `Lift.members`, dni grupy
  liczone przy pierwszym ruchu ponad próg (`countDragDays`, T1774), pasma `week-group-drop[data-of]` i przyciemnienie z oceny upuszczenia (`dragGoing` →
  `groupBands`, T1765) tylko przy zmianie kolumny, startu, Ctrl (`placedFor`, T1775); Esc grupy także przed progiem (T1771).

## „Zapisz jako szablon / rutynę…” (N15, D615–D619)
- Czyste – `engine/saveAs.ts`: `blocksToSave(plan, ids|null, { off, ofSeries })` → `take` (po planowanym starcie) i `skipped` (`seria`, `sesja`, `wykład`, `zjazd`,
  `zdjęty` – zaparkowany / odwołany bez startu); `templateBlocksOf(take, plan, { date, templateId, version, mode, newId, taskTitle })` – pola bloku przez `planBlock`
  (bez faktów, `task`, `requests`, `recorder`, historii; kroki `freshSteps`), blok tego szablonu (`isOfTemplate`) zachowuje id = `sourceId`, „Dołóż” – taki, który wersja ma, pomija
  (`inTemplate`), nowe id nigdy z `allIds` (wszystkie wersje); kotwica → id w wersji (bez dat bloku, T6663) / `session:<id>` sesji wersji / godzina z planu (`plannedStartMin`); blok bez miejsca
  i zakotwiczone do niego – `left` („bez godziny”, do punktu stałego; rutyna bierze je jako kroki na końcu); godziny szablonu – `wake` = `wakeFrameOf(snapshot, dayFile, date,
  templates)`: A – blok szablonu migawki bez nadpisania w pliku zawsze `asMade` (godzina z wersji `templateFrom` po `sourceId`, gdy blok wersji = blok migawki poza godziną
  przesuniętą przez serię – `shapeOf`; inaczej surowe `startMin` migawki; nigdy `templateVersionOn(date)`); B – każdy inny `unshiftedStart` (`dayWakeMin` − `templateWakeMin`, granica
  = pierwszy stały wersji po zapisie, wpis sesji w godzinie na `date` z samego wpisu – `entryDef` → `sessionBlock`; nie wie o wykładach przyszłych dni); `alongside` zawsze null. `savedTemplate` = `withTemplateVersion` od `from` („Zastąp” zostawia `isSessionEntry`);
  `sameVersionBody` (bloki po id, kotwica do wpisu sesji jako `session:<id>`) – „bez zmian”. `saveAsFrom` (D616), `savedDayTwice(date, from, szablon dnia po zapisie, next)` – też
  wersja obowiązująca w dniu = ta od `from`; z `dayTemplateAfter` i `bringsNewBlocks(save, dayFile)` (`TemplateSave.sources`: blok z pliku dnia, nie blok tego szablonu dnia);
  `routineStepsOf` (1–240 min, ≤ 40).
- Okno – `plan/saveAs.ts`: `saveAsTemplate` – `from` ≥ `firstFrom()` (jutro teraz), dzień czytany i liczony w turze (`countedDay`), jedna edycja szablonu przez `withAttachments`
  (`templateActions.ts`); „Zastąp”, które zdejmuje z wersji jakikolwiek blok (nie wpis sesji), przy `attachmentsUnread` – odmowa (T848); los `SaveFate` (`saved` / `unchanged` /
  `asked` – pytanie albo wynik nieznany po wysłaniu, `SendState` / `refused`; okna – szablonu i rutyny – zostają tylko przy `refused`); linia `showGroupLine(view)` tylko przy `saved`; „Cofnij” `undoTemplateSave` – rekord jak po zapisie → przed; inaczej tylko wersja `from`
  (przywrócona albo usunięta), gdy stoi jak zapisana, zmieniona – zostaje z komunikatem. `saveAsRoutine` / `undoRoutineSave` (rekord jak „Rutyny”, „Cofnij” – usunięcie, gdy bez zmian).
  `SaveAsDialogs.tsx`: `SaveAsWindow` (`useDay(date)` – podgląd; zapis liczy od nowa; okno rutyny liczy początek raz – `useState`), menu: `BlockGroupMenu saveAs` (`saveAsSource` – bloki jednego dnia, inaczej `SAVE_AS_DAYS_WHY`),
  `useAxisGroup` / `useWeekGroup` `saveAs: true` tylko „Dziś” i `DayGrid` (nie szablon, „Agenda”, miesiąc); menu dnia – `DayMenu` w „Dziś”, `week-day-menu` w `DayGrid`.
