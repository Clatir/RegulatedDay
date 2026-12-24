---
paths:
  - "src/renderer/features/calendar/dayMenu.ts"
  - "src/renderer/features/calendar/useDayMenu.tsx"
  - "src/renderer/features/calendar/CalendarPage.tsx"
  - "src/renderer/features/week/AgendaView.tsx"
  - "src/renderer/features/week/DayGrid.tsx"
  - "src/renderer/features/today/MoveDialogs.tsx"
  - "src/renderer/features/today/TypeChangeDialog.tsx"
  - "tests/web/day-menu-views.test.ts"
  - "tests/e2e/day-menu.spec.ts"
  - "tests/e2e-mobile/day-menu-phone.spec.ts"
---

# Menu dnia – jedna lista w każdym widoku (D1118, T6614–T6620)

Źródło prawdy: specyfikacja „Konwencje interfejsu” – „Menu dnia”.

- **Lista** – czyste `dayMenu(dni, MenuDay, dziś, zajęte, akcje, szablony, look)`: `type` (`type-<typ>`, `type-default`), `add-type` (dziś po zmianie typu), `wake`, `wake-default`, `apply`, `copy-tomorrow`, `copy`, `save-template`, `save-routine`.
  Nowa pozycja dnia trafia tutaj, nigdy do jednego widoku. Powody wyłączenia to stałe tego pliku (`TYPE_WHY`, `TYPE_PAST_WHY`, `WAKE_WHY`, `ONE_DAY_WHY`, `TOMORROW_WHY`, `BUSY_WHY`).
- **Działanie** – `useDayMenu(view, { testId, … })` → `open(dni, miejsce)`, `entriesOf(model)` („⋯” w „Dziś”), `setType` (przyciski paska Kalendarza) i `node` (menu i okna, renderowane raz). Widok daje tylko miejsce: „Dziś” (`day-context`, `day-head`,
  „⋯” `day-menu-list`), „Tydzień” i „3 dni” (`week-day-menu`, `ColumnHeading`), „Agenda” (`agenda-heading-*`), Kalendarz (`calendar-menu`; `many` – jego własny zapis kilku dni z linią „Zmieniono N dni”). Identyfikatory „⋯” sprzed D1118 zostają (`dayEntryId`).
- Menu otwiera się po odczytaniu plików dni (`readDayFiles`); samo dziś – także dnia policzonego (`readDay`), bo typ mógł się zmienić w trakcie. Odpowiedź na starsze otwarcie nie pokazuje się (`asked`).
- **Typ dziś**: dzień założony (`model.fromLog`) → `TypeChangeDialog initialTo` (nic przed „Zmień typ”), niezałożony → `setDayType`. Typ, który dzień ma – bez okna.
- **„Skopiuj na jutro”**: jutro z zegara w chwili kliknięcia, `copyDayTo` jak okno „Skopiuj ten dzień do…”. `arrangedWords` mówi, co kopia zabierze (bloki, inny własny typ, inna własna pobudka) – cokolwiek → `CopyTomorrowDialog`; plik jutra nieznany
  → nic i dymek. „Cofnij” oddaje cały plik.
- **Telefon**: `usePressGesture` na nagłówku (`press.area` na korzeniu widoku, `onHold: () => false`, `onMenu`), dotknięcie otwiera dzień. „Dziś” ma „⋯”, nie przytrzymanie.
- E2E: dzień założony wymaga `day.create` w logu (lider pisze go dopiero po ustaleniu folderu), a `seedAwake` i `seedDrive` dają jutru własną pobudkę 12:00 – kopia wtedy pyta.
