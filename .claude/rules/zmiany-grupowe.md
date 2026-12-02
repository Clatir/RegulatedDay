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
  D480), `shift` (±min, minuta po minucie), `moveTo`, `cancel`, `park`, `remove`. `judgeGroup(day, ids, a, today, { stay })` → `take`,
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

## Reszta dnia – „Przesuń resztę dnia o…” (N17, D584, D672, D677, D678, D736–D739, T2465–T2475, T2490–T2494, T3700–T3738, D741)
- `GroupAction` `shiftRest` (±min). `restOf(day, ids, today)` (`restIn` na jednym `lookupOf`) → `atMin`, `atIdx` (najwcześniejszy zaznaczony: `axisStart`,
  każdego rodzaju; trwający dziś = teraz; zaczęty poza planem albo już skończony – miejsce z prognozy albo `startedAt`), `take` = `restShiftable` (`pushApart.ts`, D736:
  blok każdego rodzaju – elastyczny, stały, chroniony, w tle –, o własnej godzinie albo „po bloku”; nie `restKeepsKind` (`restStaysKind`: rodzaj „sesja” – też Twój i czekający,
  „zajęcia zdalne” w każdy dzień (D739, T3718), `lectureOrCommute` – rodzaj „wykład”, „dojazd” (dojazd i „Zajęcia”, D738, T3712), warstwa: wykład, zjazd; warstwa sesji;
  bufor N7 i regeneracja po bloku – `restAfter` – tylko „po bloku”, z godziną jadą o N; D737, T3706, T3713), nie zaczęty, zaparkowany, odwołany) od `atIdx` – dziś po `from` prognozy (w tle niezaczęty – po planie, T3701, gdy plan nie minął, T3705),
  dzień przyszły po planowanym starcie (T2491; „po bloku” za buforem kotwicy – `planAxisIdx`/`planAxisStart` z `plannedSpan`, też w `axisStart`, T3707; `atIdx` spoza prognozy też z `planAxisIdx`, T3717) –, z blokami obok w grupie, które same mogą się ruszyć (`placeWhy`
  null i nie `restKeepsKind` – zaczęty, zaparkowany, odwołany, sesja, wykład obok zostaje; obok pierwszego bez godziny – „bez godziny” też jedzie); dzień miniony – nic. `judgeGroup` 'shiftRest' –
  przed „nie ma” (zaczęty poza planem to początek, nie pominięty); `ruleVerdicts.rest`.
- `engine/shiftRest.ts` `shiftedRestDay(day, raw, ids, minutes, today, onUnsettled, changes)` → `DayChanged` + `moved` (start zmieniony albo kotwica zdjęta –
  liczba linii) + `over`. `shifted` – sztywno w obie strony (D672, D677; zastępuje T2465, T2466): cel pierwszego bloku każdej grupy = `axisStart` (prognoza bez
  `drawn`) ± N, `shiftPatches(…, 0, cel, planAxisStartsOf)` (zostający poza grupą – na miejscu grupy za buforem, najwyżej 03:59, T3716, T3720), blok z kotwicą dostaje `anchor: null` (chyba że stoi obok), start najwyżej 03:59; bez `pushApart` i bez przeskoku stałego
  (prognoza bez zmian, D683). Wcześniej: granica = dziś `max(04:00, teraz)`, inny dzień 04:00; `edge` – cel
  mniejszy niż `edge` staje na `edge` (przycięty), a `edge` = jego koniec (najdłuższy z grupy), nieprzycięty – `edge` = granica; cel ≥ planu z osi (`planAxisStartsOf` – za buforem, T3714; też `laidBack` „nie wcześniej niż stał”) – grupa
  zostaje (z kotwicą), przycięta trzyma `edge` za swoim miejscem na osi; grupa cała w tle – najwyżej na granicy, `edge` bez zmian (T3701). Później: za 03:59 (T2492) `laidBack` (podłoga od najwcześniejszego bloku ogona w prognozie, T3708; `infos` z planu po zmianie, T3725): ogon reszty od pierwszej głowy na 03:59 – najpóźniejsze
  starty po minucie w kolejności reszty, nad podłogą (blok reszty przed ogonem; pokazany przed nim blok, który zostaje –
  sesja, wykład, blok sprzed reszty według planu, trwający według miejsca, zakotwiczony do głowy przed ogonem według klucza kotwicy z `after`; dziś – teraz), nigdy po
  03:59 (`dayFileFrom` zgubiłby blok) ani przed startem sprzed zmiany; za mało minut – od podłogi w przód, ostatnie na 03:59 i `onUnsettled`. Nic nie przesunięte –
  plik bez zmian (bez wpisu bloku szablonu).
- `keptOf` (T3721, T3724, T3726, T3727, T3729, T3731, T3733–T3738, D741): `restStaysKind` „po bloku” bloku, którego miejsce na osi się zmienia (cel ≠ `starts`, przy godzinie
  03:59 ≠ `held(starts)`; po `laidBack` drugi przebieg – tylko mniej), łańcuchem przez jadące bez zapisu (nie zdjęte – D741) – godzina tam, gdzie go rysuje oś (`supposedOf`, prognoza,
  `plannedSpan`; ≤ 03:59); dziś spoza prognozy z planem minionym – bez zmian; `kept` do serii.
- Bufory N7 (T2493, T2475): bufory nigdy w `take` ani w zapisie; z `changes` (rd.json) `withBuffersLaid` liczy plik po zmianie od nowa
  (`dayPlan` + `replanned` z `context.ts`) – blok, który bufor (dłuższy po przesunięciu, nowy) przesuwa dalej niż zapis i niż dzień pokazywał,
  zapisany tam i policzony (D583); zwracany plan – ze świeżymi buforami.
- `over` (T2470, tylko pogorszenie): `dayEnd` (później), potem nakładanie w obie strony tylko na stały i chroniony (D672, D677, D678, D684) w kolejności `RestOnto` –
  `fixed`, `protected` (`ontoOf` w dniu przed i po zmianie: pary blok reszty × stały / chroniony z przodu spoza reszty – od D736 sprzed reszty, zaczęty, sesja, wykład; `restStaysKind` (też elastyczny) jak stały, D739, T3719; spoza planu – pomijany, T3723, T3730; `plannedSpan` reszty zachodzi na jego
  zakres w tym dniu – zaczęty: gdzie biegnie, inny: jego plan; ostrzega nowa para (T3237, T3238), `n` i `atMins` – z nowych
  par, start zaczętego – `startedAt`; nakładanie na zaczęty i blok przed resztą – bez ostrzeżenia), potem (później) `max`, `boundary`
  (zatwierdzona), `bedtime` – `dayEnd` i `bedtime` bez `lateByNature` reszty (T3715: posiłek – rodzaj, regeneracja, sen – chroniona kategoria życia rodzaju „inne”; rutyna i inna chroniona kategoria się liczą); `restOverText` („1 blok nakłada się na stały (12:30)” / „… na chroniony (13:00)”, liczba mnoga „na stałe (…)”), `restOversText`
  („ostrzeżenia w K dniach”).
- Okno: `editDays` – gałąź `shiftRest` (`changed` = `moved`, `pushed` 0, pasek `told` = `moved`, `GroupDone.over`, `changes` = `rd.settings`); „Cofnij” jak
  „Przesuń o” (`fieldsUndoOf`). `templateGroup` odmawia. Kolumny bez `judge` (T2494): `weekSelect` `restLeftIn` → `MenuBlock.restNone` (od najwcześniejszego
  zaznaczonego dnia blok z `HorizonBlock.pushable` – `restShiftable` silnika w `horizonDay`, dziś tylko ten, który weźmie `restIn`, T3709; powód wyłączenia `NONE_REST` – „zaczęte, sesje, wykłady, zajęcia i dojazdy zostają”, D739). `editDays`: nic nie przesunięte – bez wpisu dnia. Linia: `blockLineText` („Przesunięto N bloków” + `warning`), `nothingText(d, a)`.
  Testy: `shift-rest.test.ts` (też „przegląd r1”), web `group-menu`/`group-run`/`group-actions`, E2E `group-select.spec.ts`.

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
  (`inTemplate`), nowe id nigdy z `allIds` (wszystkie wersje); kotwica → id w wersji / `session:<id>` sesji wersji / godzina z planu (`plannedStartMin`); blok bez miejsca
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
