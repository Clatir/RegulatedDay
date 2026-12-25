---
paths:
  - "src/shared/model/requests.ts"
  - "src/shared/engine/cases.ts"
  - "src/shared/engine/caseDates.ts"
  - "src/shared/engine/casePriority.ts"
  - "src/shared/engine/caseRepeat.ts"
  - "src/shared/engine/casesGroup.ts"
  - "src/shared/engine/gapFill.ts"
  - "src/shared/model/taskRepeat.ts"
  - "src/shared/quickDates.ts"
  - "src/shared/quickCategories.ts"
  - "src/shared/quickSaid.ts"
  - "src/shared/quickList.ts"
  - "src/shared/quickRequest.ts"
  - "src/renderer/widget/usePasteList.ts"
  - "src/renderer/features/cases/taskList.ts"
  - "src/renderer/store/cases.ts"
  - "src/renderer/store/casesGroup.ts"
  - "src/main/windows/quickWindow.ts"
  - "src/renderer/widget/QuickApp.tsx"
  - "src/renderer/widget/quickToday.ts"
  - "src/renderer/features/cases/**"
  - "src/renderer/features/settings/quickKey.ts"
  - "src/renderer/features/plan/dayItems.ts"
  - "src/renderer/features/today/MorningPlan.tsx"
  - "tests/web/cases-screens.test.ts"
  - "tests/e2e/cases.spec.ts"
  - "tests/unit/engine/cases*.test.ts"
  - "tests/fs/cases*.test.ts"
  - "tests/web/cases-*.test.ts"
  - "tests/unit/theme.test.ts"
  - "tests/e2e/quick*.spec.ts"
  - "tests/unit/quick-words.test.ts"
  - "tests/unit/quick-list.test.ts"
  - "tests/web/bar-quick.test.ts"
  - "src/shared/quickName.ts"
  - "src/main/index.ts"
  - "src/mobile/app/Shell.tsx"
  - "tests/unit/quick-name.test.ts"
  - "tests/unit/quick-window.test.ts"
  - "tests/web/quick-*.test.ts"
---

# „Do Skrzynki”: okienko, pole paska, wklejona lista (wydzielone z `sprawy.md`)

Źródło prawdy: D385, D402, D564 P15, D605, D606, D961 (jedna nazwa), D985 (okienko po zapisie), D987, D988; T5366, T5367, T5369, T5372, T5375. Sprawy i słowa dat – `sprawy.md`.

- Jedna nazwa (D961, T5367): `shared/quickName.ts` – `QUICK_NAME` „Do Skrzynki”, `QUICK_BUTTON_TEXT` „+ Do Skrzynki” (pasek), `QUICK_WORDS_HINT`,
  `QUICK_SAVED_MARK`; okienko (tytuł „Regulated Day – Do Skrzynki”, etykieta), przycisk zapisu arkusza „Dodaj” telefonu (`QuickPhone.tsx`), ustawienia, skróty, logi i opis
  AltStore biorą słowa stąd albo mówią je tak samo. Strażnik `tests/unit/quick-name.test.ts` (kod `src` bez komentarzy) – nowy tekst nie mówi
  „Szybki wpis”, „szybki zapis”, „Do skrzynki”, „+ Skrzynka” (poza kluczami szukania `keys: '…'` – „do skrzynki” w polu skrótu). Identyfikatory kodu i testów (`quickAdd`, `QuickApp`, `bar-quick`, `quick-*`) zostają.
- Po zapisie (D985, T5366, T5369): uchwyty `CH.quickAdd` i `CH.quickAddMany` (`index.ts`) z widoku `quick` – `quick.afterSave(r, 'title' | 'list')`: tylko
  tytuł bez pytania kolejki chowa okienko po `QUICK_SAVED_MS` (500 ms, `closeSoon`); odmowa, pytanie, lista – zdejmują czekające chowanie; `raise` i `close`
  też. `QuickApp` – `quick-saved` „✓ W Skrzynce” (stan `saved`, tylko komputer; pole `readOnly`, klawisze, Enter i wklejenie pominięte do schowania okna; staje tylko przy `document.hasFocus()`, znika przy `blur` / `focus` okna, zapas – licznik `QUICK_SAVED_MS` + `QUICK_SAVED_SPARE_MS`, T5375),
  `quick-hint` (`QUICK_WORDS_HINT`), gdy pod polem nic innego nie stoi (tylko komputer). Testy `tests/unit/quick-window.test.ts`, `tests/web/quick-saved.test.ts`,
  E2E `quick.spec.ts`.
- Arkusz „Dodaj” telefonu (D1125): przyciski dnia, długości i „Ważne”, „Na oś · HH:MM”, „Prośba teraz”, „+ Blok” – `dodaj-arkusz.md`; `hub.quickAdd` przyjmuje `priority` i `at`.
- Wklejenie listy (N11, D605, D606): `shared/quickList.ts` (`pastedLines` – bez znaczników, ≤ 50, null przy < 2 liniach; `pastedOneTitle`; zdania pól i „Cofnij”), hook `widget/usePasteList.ts` (trzy pola; jedna `useEscapeLayer` – pierwszy Esc tylko odpowiada). Zapis `hub.quickAddMany` (`quickDraft`: plik dnia raz, bloki dnia w jednej edycji; wynik z `batch`), „Cofnij” `hub.quickUndo(batch)` (rekord tylko gdy `editStands`, dzień zmieniony – jego sprawy zostają, `kept`); okno `createTasks` + `features/cases/taskList.ts` (dymek, `undoGroup`); pasek okna/panelu – linia `quick:<batch>` (`WidgetEngine.quickListSaid`).
- Klawisze skrótu, odmowy pola i kolejność z trzema skrótami paska (D1116) – `skroty-globalne.md`.
- Okienko „Do Skrzynki” na wierzch tylko w `raise(how)` ze skrótu i z `openFromBar` (`check-code` – `checkQuickWindow`); „+ Do Skrzynki”
  paska pulpitu otwiera to okienko (pasek nie przyjmuje klawiszy, D564 P15; `quickOpen` tylko od nadawcy `bar`; `checkQuickOpeners` – `openFromBar` tylko z
  `openQuick` w `index.ts`, `openQuick` raz pod `from === 'bar'`). „+ Do Skrzynki” jest w każdym trybie paska.
- Powody „nie postawiono na osi” (`shared/quickSaid.ts` `notPlacedBefore`, CZ-2, CZ-3): bieżąca minuta stoi cała (`floor`); w drugiej 02:xx „teraz” = 03:00
  (`ownLogicalMinuteOf` – godzina podwójna wpisana znaczy pierwszą, już minioną); godzina przeskoczona (27.03, 02:00–02:59) – `NOT_PLACED.skippedHour`
  (tekst `SKIPPED_HOUR` pól godziny, `skippedHourOf`), przed `hourGone`. Testy `tests/unit/quick-words.test.ts` („CZ-2”, „CZ-3”).
- Prośba z pola (D1122): `shared/quickRequest.ts` – `quickEntry` (imię znanej osoby przed pierwszym „:”; `asRequest` – „+ Prośba do
  kolejki” albo „bez osoby”; słowa z `categories` pustym) to jedno czytanie dla linii pod polem i dla `hub.quickDraft`
  (`newRequest`, 15 min; bez treści – nic). Osoby: `hub.quickPeople` (IPC `quickPeople`, `useQuickToday`); `on` – moduł „Prośby”,
  wyłączony: imię działa tylko przy `asRequest`. Wybór osoby to imię w polu (stan `asRequest` to tylko „prośba bez imienia”):
  `splitPerson` – najdłuższa nazwa, z równych dokładna; przyciski – `pickPerson` (wybrany ponownie = zadanie). Stan idzie z tekstem:
  okienko trzyma go po zapisie i liście, gasi `onQuickShown(false)` przy pustym polu albo nietkniętym szkicu; telefon – `usePhoneTab.quickAsRequest`.
  Flaga idzie jako trzeci parametr `quickAdd` / drugi `quickAddMany`, z paska – akcja `quickAsRequest` tuż przed `quickAdd`.
  Prośba ma zawsze `batch` („Cofnij” = `quickUndo`): okienko zostaje z linią (`afterSave(r, 'list')`), pasek –
  `quickListSaid(…, true)`: przez `CLICK_UNDO_MS` linia `clickUndo:request:<batch>` (pierwsza, `said` telefonu, także w „Odcinam się”),
  potem `quick:<batch>` na końcu; bez policzonego dnia notka. Arkusz telefonu – `quickAddedToast(…, request)`. Pasek pulpitu: `quickOpen` z `request` → `quickAsRequest` →
  `QuickWindow.openAsRequest` przed `openFromBar` (flaga w `onQuickShown`). Okienko rośnie o rząd przycisków
  (`quickGrow` → `QuickWindow.grow`, `QUICK_SIZE` zostaje bazą). Interfejs: `features/cases/QuickRequest.tsx`.
