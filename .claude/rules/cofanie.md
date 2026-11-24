---
paths:
  - "src/renderer/lib/undoStack.ts"
  - "src/renderer/lib/undoKey.ts"
  - "src/renderer/store/undo.ts"
  - "src/renderer/store/ui.ts"
  - "src/renderer/store/data.ts"
  - "src/renderer/store/groupLine.ts"
  - "src/renderer/store/weekPush.ts"
  - "src/renderer/store/allDayLine.ts"
  - "src/renderer/components/Toasts.tsx"
  - "src/renderer/components/GroupLine.tsx"
  - "src/renderer/features/week/WeekPushLine.tsx"
  - "src/renderer/features/allday/AllDayLines.tsx"
  - "src/renderer/features/allday/allDayUndo.ts"
  - "tests/web/undo-*.test.ts"
  - "tests/web/ux19-undo.test.ts"
  - "tests/e2e/undo-stack.spec.ts"
---
# Stos „Cofnij”, Ctrl+Z i Ctrl+Y (N23, D635–D639, T2810–T2816, T2818–T2824)

Źródło prawdy: specyfikacja „Konwencje interfejsu” – punkt „Stos Ctrl+Z i Ctrl+Y (N23)” (zastępuje „ostatnie widoczne „Cofnij”” z UX19, D565 P29).

## Pliki
- `lib/undoStack.ts` – czysty stos i jeden store okna `useUndoStack` (`done` – do cofnięcia, `undone` – do ponowienia): `pushChange` (nowa zmiana
  czyści `undone`, `UNDO_MAX` 20 – najstarsze odpadają), `takeDone` / `takeUndone` (najnowsza albo po id), `putDone` (po nieudanym cofnięciu –
  na swoje miejsce po `at`), `putUndone`, `putRedone` (ponowienie nie czyści `undone`), `undoLabel` (tekst do pierwszego „ · ”), `entryBack`
  (odwrotność jednego wysłanego wpisu: null – nic do zapisu, undefined – plik nie stoi jak po wpisie = konflikt), `stepBack` (zapisy kroku od
  ostatniego, wpisy z `after` – właściciel pierwszy), `registerUndo` (podbija `undoGeneration`), `UNDO_KEPT`, `undoRunning` (krok w toku).
- `store/undo.ts` – kroki: `undoLast` / `redoLast` (klawisze; w trakcie kroku – w kolejce, biorą zmianę, którą stos ma w swojej turze),
  `runUndo(id)` (przycisk; false – stos go nie ma, przycisk robi swoje jak dawniej), `runRedo(id)` („Ponów”), `canUndo` / `canRedo`, `clearUndo`
  (inny `view.folder` – stos i jego dymki znikają), `undoSettled` (testy). Jeden krok naraz (`serial` – pierwszy od razu, synchronicznie jak klik).
- `store/data.ts` – `captureWrites(fn)`: zapisy (`trySaveWith`, `trySaveEdits` i wszystko przez nie) **rozpoczęte synchronicznie** w `fn`
  należą do kroku – `send` zapamiętuje ich listy wpisów tak, jak poszły (`sends`, z `after`), tylko gdy wszystkie zapisane; nic nie czyta.
  Odmowa / niewysłane – `failed`, pytanie – `asked`. `writesStarted()` liczy każdy zapis okna (`inTurn`, `logEvents`) – krok wie, że pisał ktoś
  poza jego zapisami. `recordsNow` (dni z `dayFiles`, reszta z widoku) czyta pliki w turze ponowienia.
- `lib/undoKey.ts` – Ctrl+Z (`undoKeyOf`), Ctrl+Y i Ctrl+Shift+Z (`code`, każdy układ); nie w polu (`isEditable`), nie przy `modalOpen()`;
  pusty stos – klawisz zostaje przeglądarce; przytrzymany – jeden krok.

## Rejestracja (każde miejsce z „Cofnij”)
- Dymek: `toast()` z akcją „Cofnij” sam rejestruje zmianę (`Toast.undoId`; cofnięcie = zamknij dymek + `action.run`, czekając na jego
  obietnicę; `UNDO_KEPT` z miejsca przechodzi); `undoToast(text, undo, { redo })`. Dymek stosu „Ponowiono · Cofnij” podaje `action.undoId`;
  dymek błędu z „Cofnij” w trakcie kroku (ponowna próba miejsca) to ta zmiana (`undoRunning`) – miejsce zwraca wtedy `UNDO_KEPT`.
- Linie: `showGroupLine(view, { text, undo, redo })` (cofnięcie po zniknięciu linii = jej `undo` z tymi samymi komunikatami; linia stoi –
  `undoGroupLine`), `showWeekLine` (`weekActions.ts`) zamiast gołego `showWeekPush`, `showAllDayChange` (`allday/allDayUndo.ts`) zamiast gołego
  `showAllDayLine`, linia szablonu – `registerUndo` w `TemplatesPage.saveChange` (jak dawniej `saveRecord(rel, po, przed)` – zmienione = pytanie).
- Cofnięcie zmiany musi działać bez ekranu (linia zniknęła, strona zamknięta): zamknięcie trzyma dane zmiany, nie stan komponentu.
  Część zostawiona na później (dni nieczytelne) – `UNDO_KEPT`: zmiana zostaje na stosie (bez ponawiania, gdy coś już zapisano); tak samo
  odmowa zapisu (`failed`) i dzień nieczytelny spraw (`undoCaseStep`); pytanie kolejki – zmiana schodzi (odpowiada baner).
- Przycisk „Cofnij” woła `runUndo(undoId)`, a gdy stos go nie ma – swój dawny kod. Klik nie pokazuje dymku „Cofnięto” (widać zmianę), Ctrl+Z – tak.
- Klawisze: litera układu (`e.key` – QWERTZ), `code` tylko, gdy układ nie ma liter łacińskich.

## Ponawianie
- `redo: true` tylko tam, gdzie cofnięcie to same edycje kolejki okna, rozpoczęte od razu (albo zwrócona obietnica): bez timera, IPC zapisującego
  (`undoClose`, `undoGroupLog`, `undoTemplateDays`, `zjazdyUndo`, `series*`), bez odczytu z `await` przed pierwszym zapisem (kopia Ctrl, „Przelicz
  koszty”, drzewo kategorii – nie). Krok i tak sprawdza: zapis spoza kroku (`writesStarted`; same takie – „Cofnięto” bez „Ponów”), nowa zmiana w
  trakcie (`undoGeneration`), log dnia nieczytelny – wtedy bez „Ponów”. `GroupDone.redo` mówi to dla zmian grupowych (usunięcie z zakończonym
  biegiem, „Odwołaj”, „Zaparkuj” – nie).
- Ponowienie i ponowne cofnięcie = `goBack(entry)`: ten sam dzień logiczny (`today`), te same logi dni kroku do dziś (`logs` – liczba zdarzeń
  zdarzeń bloków i dnia z `dayData` – `STEP_EVENTS`, bez minutowych: start bloku po cofnięciu), potem `stepBack` na plikach z `recordsNow` – jeden zapis albo nic (konflikt – `REDO_CHANGED_TEXT` /
  `UNDO_CHANGED_TEXT`, zmiana schodzi; nieczytelny – zostaje). Po kroku jego własne `sends` są drogą następnego kroku.

## Pułapki
- Zapis w cofnięciu po `await` (np. czekanie na kopie plików) nie jest kroku – brak „Cofnięto” i „Ponów” (bezpiecznie); nie zmieniaj go na
  `redo: true` bez przeniesienia odczytu do tury zapisu (`trySaveWith(async () => …)`).
- `undoGroupLine` wołane wprost (testy) omija stos – w kodzie okna przycisk idzie przez `runUndo`.
- Nowe „Cofnij” w oknie: przez `undoToast` / `showGroupLine` / `registerUndo` – nigdy własny przycisk bez wpisu na stosie.
