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
  - "src/mobile/app/quickAdded.ts"
  - "tests/web/undo-*.test.ts"
  - "tests/web/ux19-undo.test.ts"
  - "tests/e2e/undo-stack.spec.ts"
---
# Stos „Cofnij”, Ctrl+Z i Ctrl+Y (N23, D635–D639, T2810–T2816, T2818–T2822, T2824–T2828, T2830–T2849)

Źródło prawdy: specyfikacja „Konwencje interfejsu” – punkt „Stos Ctrl+Z i Ctrl+Y (N23)” (zastępuje „ostatnie widoczne „Cofnij”” z UX19, D565 P29).

## Pliki
- `lib/undoStack.ts` – czysty stos i store okna `useUndoStack` (`done` – do cofnięcia, `undone` – do ponowienia): `pushChange` (nowa zmiana
  czyści `undone`, `UNDO_MAX` 20), `takeDone` / `takeUndone`, `putDone` (po nieudanym – na miejsce po `at`), `putUndone`, `putRedone`, `undoLabel`
  (do pierwszego „ · ”), `entryBack` (odwrotność jednego wysłanego wpisu; undefined – konflikt), `stepBack` (zapisy kroku od ostatniego, w zapisie
  wpisy od ostatniego, każdy po swoich właścicielach `after` – `backOrder`), `registerUndo` (podbija `undoGeneration`), `UNDO_KEPT`, `UNDO_DONE`, `undoRunning`,
  `mergedUndo` (zmiana przejęta w całości przez następną schodzi ze stosu – „Resztę też o…”, D1117; „Od dziś” po „od jutra” z Ctrl K, D1124);
  blokada `useUndoLock` (`busy` – krok trwa, `since` – pierwsze id otwartego folderu), `useUndoOff(id)` dla przycisków.
- `store/undo.ts` – `undoLast` / `redoLast` (klawisze), `runUndo(id)` (przycisk; true – zrobione albo nic do zrobienia; false – stos go nie ma,
  przycisk robi swoje jak dawniej), `runRedo(id)`, `canUndo` / `canRedo`, `clearUndo` (inny `view.folder`: epoka +1, stos, dymki i linie okna
  znikają, `since`), `undoSettled` (testy). Jeden krok naraz (T2825): w trakcie klawisze są połykane i nic nie robią, przyciski stosu `disabled`;
  krok startuje od razu (synchronicznie jak klik), bez kolejki.
- `store/data.ts` – `captureWrites(fn)`: zapisy (`trySaveWith`, `trySaveEdits`) **rozpoczęte synchronicznie** w `fn` należą do kroku – `send`
  zapamiętuje ich listy wpisów tak, jak poszły (`sends`, z `after`), tylko gdy wszystkie zapisane; nic nie czyta. `notSent` (zapis nie doszedł do
  kolejki – zostaje), `failed` (odmowa, pytanie, wynik nieznany – schodzi zawsze, także gdy miejsce rzuciło, T2827, T2841). Po odpowiedzi kolejki
  `send` zwraca ją zawsze – błąd odczytu po niej tylko w `console.warn` (T2846). `writesStarted()` liczy zapisy okna. `recordsNow` (dni z `dayFiles`,
  reszta z widoku; rekord z `view.problems` i załącznik przy `attachmentsUnread` – pominięte, nigdy „brak”) – pliki w turze ponowienia.
  `view.problems`: `brokenRels` (wpis `<rel>: uszkodzony` – `BROKEN_WHY`) – nigdy nie nadpisywany, krok schodzi z `BROKEN_FILE_TEXT`;
  `unreadableRels` (inny wpis) – „nieczytelny”, zmiana zostaje (T2844).
- `lib/undoKey.ts` – litera układu (`e.key`, QWERTZ), `code` tylko bez liter łacińskich; nie w polu (`isEditable`), nie przy `modalOpen()`;
  pusty stos – klawisz zostaje przeglądarce; przytrzymany – jeden krok.

## Rejestracja (każde miejsce z „Cofnij”)
- Dymek: `toast()` z „Cofnij” rejestruje zmianę (`Toast.undoId`; cofnięcie = zamknij dymek + `action.run`; `UNDO_KEPT` / `UNDO_DONE` przechodzą);
  `undoToast(text, undo, { redo })`. Dymki stosu: „Ponów” (`action.stack`), „Ponowiono · Cofnij” (`action.undoId`). Dymek błędu z „Cofnij” to
  zawsze zmiana kroku, który go pokazał (`undoRunning`), nigdy nowa – także poza krokiem (T2847); miejsce zwraca `UNDO_KEPT`, `run` oddaje obietnicę.
  Klik zamyka go i zaczyna krok; zmiany nie ma na stosie – tylko zamyka. Dymki błędu zmiany znikają przy jej następnym kroku i gdy schodzi (T2845).
  `pressToast` w trakcie kroku blokuje tylko przyciski stosu (`undoOff`), inne działają (T2843).
- Jedna reguła (D975, D976, T5321): zmiana planu jednym ruchem = dymek „co się stało · Cofnij” (`undoToast` / `undoEditToast` – ten sam krok co Ctrl+Z): przeniesienie i zmiana długości
  krawędzią w „Dziś” – `saveMove` (`movedText` „Przeniesiono „X” na 09:15”, `resizedText` „Zmieniono długość „X”: 09:15–10:45”; trwający blok – zegar, bez „Cofnij”); „Tydzień” / „3 dni” (bez
  krawędzi) – `WeekMoved.said` → `tellMoved(push, tekst)` w `DayGrid.land`; szybki wpis telefonu – `mobile/app/quickAdded.ts` (`quickAddedToast`, cofnięcie = `quickUndo(batch)`; batch z
  `hub.quickAdd(…, { undo: true })` przez `mobile/quickBatch.ts`; `QuickApp` zostaje wspólny z komputerem). Nałożenie na inne, rozsunięcie i blok, który został – sama linia (`showMoveLine`,
  `showWeekLine`), nigdy linia i dymek razem. Jeden dymek „Cofnij” naraz (`replacedBy` w `showToast`): nowy zamyka stojący (jego zmiana zostaje na stosie); na telefonie jeden dymek naraz – nowy „Cofnij” albo nowy zwykły (bez przycisku, nie czerwony) zamyka też stojący zwykły bez
  przycisku, ale nie młodszy niż `SAME_ACTION_MS` (1 s, `Toast.at` – ostrzeżenie D701 tej samej czynności zostaje obok „Cofnij”); błąd z „Cofnij”, „Cofnij” przy zwykłym dymku i czerwony na „×” zostają; pole z `sayWhenGone`, które odrzuca wartość w zatwierdzeniu zamknięcia okna (`closingCommit` w `lib/closing`: klik poza okienkiem „Nowy blok”, „Zamknij” / tło / „×” / przesunięcie arkusza, inny blok, nowy szkic, ekran ze szkicem), mówi powód jednym czerwonym dymkiem z czasem; powód, który już stał, klik obok szkicu, „Anuluj”, Esc – cisza (D981, T5325); na telefonie przesunięcie dymka w bok o `SWIPE_PX` zamyka go (`ToastRow`, `pointer*`, `touch-action: pan-y`, bez przechwycenia).
- Linie: `showGroupLine(view, { text, undo, redo })` (po zniknięciu linii – jej `undo` z tymi samymi komunikatami), `showWeekLine`, `showAllDayChange`,
  linia szablonu – `registerUndo` w `TemplatesPage.saveChange` (ze stosu `undoTemplatePush`: tylko gdy szablon jak po zmianie, inaczej
  `TEMPLATE_CHANGED_TEXT`; szablon z problemem widoku – `TEMPLATE_UNREADABLE_TEXT` z „Cofnij” i `UNDO_KEPT`, D638, T2842); „Skopiuj tydzień do…”
  (N16) – `tell(…, 'week')` z `redo` (`undoDayEdits`). Odpowiedź cofnięcia linii – `GroupAnswer` (słowa, `UNDO_DONE` albo `undoneWith(słowa)`).
- Dymki nad dniami (CO-5, DZ-1): typ jednego dnia i „Skopiuj ten dzień do…” – `undoDaysToast` (`calendar/dayGroup.ts`, reguła `takeBackDays`: dzień zmieniony od
  tego czasu zostaje – `keptText`; nieczytelny – nic, `undoUnreadableText`, `UNDO_KEPT`); `tellMoved` – dni pozostałe (`daysLeft`) dają `UNDO_KEPT`, jak `showWeekLine`.
  Ostateczna odmowa „Cofnij” grupowego „Odwołaj” / „Zaparkuj” (`code: 'clickGone'` z `folder.undoGroupLog` → `GroupUndone.refused`) schodzi ze stosu; odmowa
  chwilowa (logi dnia nieczytelne – bez kodu) i wyjątek IPC – `UndoNotDone`, zmiana zostaje (CO-3).
- Cofnięcie działa bez ekranu: zamknięcie trzyma dane zmiany, nie stan komponentu. Część na później (dni nieczytelne) – `UNDO_KEPT`: zostaje
  (bez ponawiania, gdy coś już zapisano); tak samo `notSent` i dzień nieczytelny spraw (`undoCaseStep`; kopia bloku – dymek błędu z „Cofnij”:
  `change(make, retryOf)`).
- „Cofnięto” tylko przy znanym sukcesie (T2826): własne zapisy kroku, wszystkie zapisane, albo `UNDO_DONE` miejsca, które pisze po `await` albo
  przez proces główny (kopia Ctrl bloku i grupy – także częściowa, „Przelicz koszty”, drzewo kategorii, „Zastosuj” z faktami; T2839) – bez „Ponów”;
  tylko przy zapisanej odpowiedzi (pytanie – same słowa, T2848), liczone ze wszystkich prób (T2849). Inaczej `sent === 0` = nie cofnięto (bez dymku stosu, miejsce mówi samo).
- Przycisk „Cofnij” woła `runUndo(undoId)`, a gdy stos go nie ma – swój dawny kod. Klik nie pokazuje „Cofnięto” (widać zmianę), Ctrl+Z – tak.

## Ponawianie
- `redo: true` tylko tam, gdzie cofnięcie to same edycje kolejki okna, rozpoczęte od razu (albo zwrócona obietnica): bez timera, IPC zapisującego
  (`undoClose`, `undoGroupLog`, `undoTemplateDays`, `zjazdyUndo`, `series*`), bez odczytu z `await` przed zapisem (kopia Ctrl, „Przelicz koszty”,
  drzewo kategorii – nie). Krok i tak sprawdza: zapis spoza kroku (`writesStarted`), nowa zmiana w trakcie (`undoGeneration`). `GroupDone.redo` –
  zmiany grupowe (usunięcie z zakończonym biegiem, „Odwołaj”, „Zaparkuj” – nie).
- Ponowienie i ponowne cofnięcie = `goBack(entry)`: ten sam dzień logiczny (`today`), te same logi dni kroku do dziś (`logs` – liczba zdarzeń
  faktów timera: nie `isPassive` i nie `block.fg`, T2828; log nieczytelny po kroku – bez „Ponów” i bez ponawiania, T2835),
  potem `stepBack` na `recordsNow` – jeden zapis albo nic (konflikt – `REDO_CHANGED_TEXT` / `UNDO_CHANGED_TEXT`, schodzi; nieczytelny – zostaje).
  Po kroku jego `sends` są drogą następnego. Krok z innej epoki folderu nic nie kładzie na stos.

## Pułapki
- Zapis w cofnięciu po `await` nie jest kroku: bez `UNDO_DONE` – brak „Cofnięto” i „Ponów”; nie dawaj `redo: true` bez przeniesienia odczytu
  do tury zapisu (`trySaveWith(async () => …)`).
- `undoGroupLine` wołane wprost (testy) omija stos – w kodzie okna przycisk idzie przez `runUndo`.
- Nowe „Cofnij” w oknie: przez `undoToast` / `showGroupLine` / `registerUndo`, przycisk z `useUndoOff` – nigdy własny bez wpisu na stosie.
