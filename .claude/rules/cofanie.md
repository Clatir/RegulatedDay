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
# Stos „Cofnij”, Ctrl+Z i Ctrl+Y (N23, D635–D639, T2810–T2817)

Źródło prawdy: specyfikacja „Konwencje interfejsu” – punkt „Stos Ctrl+Z i Ctrl+Y (N23)” (zastępuje „ostatnie widoczne „Cofnij”” z UX19, D565 P29).

## Pliki
- `lib/undoStack.ts` – czysty stos i jeden store okna `useUndoStack` (`done` – do cofnięcia, `undone` – do ponowienia): `pushChange` (nowa zmiana
  czyści `undone`, `UNDO_MAX` 20 – najstarsze odpadają), `takeDone` / `takeUndone` (najnowsza albo po id), `putDone` (po nieudanym cofnięciu –
  na swoje miejsce po `at`), `putUndone`, `putRedone` (ponowienie nie czyści `undone`), `undoLabel` (tekst do pierwszego „ · ”), `snapBack`
  (powrót pliku z `after` do `before`: null – nic do zapisu, undefined – plik nie stoi jak po kroku = konflikt), `registerUndo`, `UNDO_KEPT`.
- `store/undo.ts` – kroki: `undoLast` / `redoLast` (klawisze), `runUndo(id)` (przycisk; false – stos go nie ma, przycisk robi swoje jak dawniej),
  `runRedo(id)` („Ponów”), `canUndo` / `canRedo`, `undoSettled` (testy). Jeden krok naraz (`serial` – pierwszy od razu, synchronicznie jak klik).
- `store/data.ts` – `captureWrites(fn)`: zapisy (`trySaveWith`, `trySaveEdits` i wszystko przez nie) **rozpoczęte synchronicznie** w `fn`
  należą do kroku; w swojej turze `send` czyta pliki przed i po edycji (`recordsNow`: dni z `dayFiles`, reszta z widoku) → `FileSnap`.
  `writesStarted()` liczy każdy zapis okna (`inTurn`, `logEvents`) – krok wie, że pisał ktoś poza jego zapisami.
- `lib/undoKey.ts` – Ctrl+Z (`undoKeyOf`), Ctrl+Y i Ctrl+Shift+Z (`code`, każdy układ); nie w polu (`isEditable`), nie przy `modalOpen()`;
  pusty stos – klawisz zostaje przeglądarce; przytrzymany – jeden krok.

## Rejestracja (każde miejsce z „Cofnij”)
- Dymek: `toast()` z akcją „Cofnij” sam rejestruje zmianę (`Toast.undoId`; cofnięcie = zamknij dymek + `action.run`, czekając na jego
  obietnicę); `undoToast(text, undo, { redo })`. Dymek stosu „Ponowiono · Cofnij” podaje `action.undoId` – nie rejestruje drugi raz.
- Linie: `showGroupLine(view, { text, undo, redo })` (cofnięcie po zniknięciu linii = jej `undo` z tymi samymi komunikatami; linia stoi –
  `undoGroupLine`), `showWeekLine` (`weekActions.ts`) zamiast gołego `showWeekPush`, `showAllDayChange` (`allday/allDayUndo.ts`) zamiast gołego
  `showAllDayLine`, linia szablonu – `registerUndo` w `TemplatesPage.saveChange` (`undoTemplatePush` – `snapBack`, `TEMPLATE_CHANGED_TEXT`).
- Cofnięcie zmiany musi działać bez ekranu (linia zniknęła, strona zamknięta): zamknięcie trzyma dane zmiany, nie stan komponentu.
  Część zostawiona na później (dni nieczytelne, pytanie) – `UNDO_KEPT`: zmiana zostaje na stosie (bez ponawiania, gdy coś już zapisano).
- Przycisk „Cofnij” woła `runUndo(undoId)`, a gdy stos go nie ma – swój dawny kod. Klik nie pokazuje dymku „Cofnięto” (widać zmianę), Ctrl+Z – tak.

## Ponawianie
- `redo: true` tylko tam, gdzie cofnięcie to same edycje kolejki okna, rozpoczęte od razu (albo zwrócona obietnica): bez timera, IPC zapisującego
  (`undoClose`, `undoGroupLog`, `undoTemplateDays`, `zjazdyUndo`, `series*`), bez zapisu po `await` przed pierwszym zapisem. Krok i tak sprawdza:
  zapis spoza kroku (`writesStarted`), nieczytelny plik, odmowa / pytanie – wtedy bez „Ponów”. `GroupDone.redo` mówi to dla zmian grupowych
  (usunięcie z zakończonym biegiem, „Odwołaj”, „Zaparkuj” – nie).
- Ponowienie i ponowne cofnięcie = `goBack(snaps)`: jeden zapis wszystkich plików albo nic (konflikt – `REDO_CHANGED_TEXT` / `UNDO_CHANGED_TEXT`,
  zmiana schodzi ze stosu; nieczytelny – zostaje). Po kroku jego własne `snaps` są drogą następnego kroku.

## Pułapki
- Zapis w cofnięciu po `await` (np. czekanie na kopie plików) nie jest kroku – brak „Cofnięto” i „Ponów” (bezpiecznie); nie zmieniaj go na
  `redo: true` bez przeniesienia odczytu do tury zapisu (`trySaveWith(async () => …)`).
- `undoGroupLine` wołane wprost (testy) omija stos – w kodzie okna przycisk idzie przez `runUndo`.
- Nowe „Cofnij” w oknie: przez `undoToast` / `showGroupLine` / `registerUndo` – nigdy własny przycisk bez wpisu na stosie.
