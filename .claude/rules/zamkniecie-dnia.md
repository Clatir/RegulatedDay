---
paths:
  - "src/shared/engine/ritual.ts"
  - "src/shared/widget.ts"
  - "src/main/widget.ts"
  - "src/renderer/widget/Bar.tsx"
  - "src/renderer/widget/phoneLine.ts"
  - "src/renderer/features/ritual/RitualPanel.tsx"
  - "src/renderer/features/ritual/DayClose.tsx"
  - "src/renderer/features/cases/CasesRitual.tsx"
  - "tests/unit/engine/close-by-plan.test.ts"
  - "tests/fs/bar-day-line.test.ts"
  - "tests/web/bar-day-line.test.ts"
  - "tests/web/ritual-close-by-plan.test.ts"
---

# Zamknięcie dnia: bloki bez zapisu, jedna linia dnia, sprawy na jutro (D1096, D1097, D1106)

- **Blok „bez zapisu”** = wiersz `skipped` rytuału; jedna reguła `unrecordedSpan` / `unrecordedBlocks(state)` (`ritual.ts`, T6380) – karta, pasek i telefon liczą nią
  „N według planu”. Teksty (`unrecordedText`, `byPlanText`, `closeDayLabel`, `CLOSE_…_TEXT`, `dayClosedText`) – `shared/widget.ts`, nigdzie własnych.
- **Zapis**: `closeDayDrafts(ctx, state, how, at, felt, { byPlan, endWork })` (T6381) – pary „odbył się” (`ritualAnswer` `happened`), potem `closeEvents` dnia już
  z nimi (koniec pracy tam, gdzie stanęła potwierdzona praca); jeden `dayAction`. `byPlan` to id **pokazane przy kliknięciu**: zaczęty, odwołany albo
  zaparkowany w międzyczasie wypada, a ten, którego czas minął po pokazaniu, nie jest brany. Tylko `how: 'ritual'`. Znacznik domyślnej oceny (`felt`) –
  według dnia sprzed potwierdzenia: pytanie niepokazane nie zostawia odpowiedzi (T6382).
- `endWork` (pasek w miejscu „Koniec pracy?”) – `workAheadParking`: parkowanie z „Tak” bez bloków bez zapisu (te zostają rytuałowi, T6383).
- **„Cofnij”** – `closeUndoEvents` (T6384) bierze wszystkie id zapisu: zamknięcie, `work.end`, parkowanie i zakończenia `rule: 'workEnd'`, a pary „odbył się”
  przez `templateDoneUndo` (blok zmieniony od tej pory zostaje); obcy start wśród id = odmowa `foreign`. Zostawione bloki: `kept` (T6397) z `undoClose` – mówi to
  dymek (`offerUndo`) i pasek (`say`) słowami `CONFIRM_PAST_KEPT_TEXT` (`shared/groupText.ts`, te same co D655).
- `RitualView.byPlan` – skutek zamknięcia z nimi; „Po zamknięciu: …; bez nich: …” (`summaryWords`, T6385).
- **Jedna linia** (`WidgetEngine.dayFeltView`): `dayFelt:<dzień>` (jest co ocenić) albo `dayPlan:<dzień>` (tylko bloki bez zapisu); po kliknięciu
  `dayClosed:` i `dayCases:`; wszystkie łapie `DAY_LINE`. `dayLineClick` przyjmuje klik tylko przy linii w widoku; `byPlan` bierze z `dayGone` tego widoku.
- `BarAction.more` (T6386) – słowo z „▸”: klik nic nie wysyła, rozwija swoje odpowiedzi w linii (`Line`, naraz jedno; `data-busy`). Id pododpowiedzi idą zwykłym
  `line|<id>`, więc nie mogą powtórzyć id otwierającego (`still` ≠ `working`, `byPlan` ≠ `plan`).
- `BarLine.asks` (T6387) – id pytania, w którego miejscu stoi linia („Koniec pracy?”): `seenIds` zapisuje zauważenie pytania, `barLines` nie chowa jej w ciszy,
  `linesLast` jej nie przesuwa; kropka z pytania. „Przerwa” / „Pracuję” idą do pytania (`actNow('line', asks|…)`), ocena nie pisze `question.answer`.
- **„Wszystkie jutro”** (T6388): `tomorrowIds` (bez spraw z późniejszą `doDate`), krok `tomorrowStep` (`casesGroup.ts`: `patchedRaw` z `doDate` = dzień + 1), okno
  `tomorrowCases`, pasek `casesTomorrow` / `casesBack` (`revertedRaw`; linia znika po zapisie, nieudany ją zostawia – T6466). `casesRitual.back` pomija sprawę z datą na jutro. Linia tylko, gdy jest co przenieść
  i dzień jeszcze trwa.
- **Wynik zamknięcia zawsze na widoku** (T6395): `barLines` bierze `dayClosed:` i `dayCases:` (`DAY_DONE_LINE`) przed innymi liniami i pokazuje obie, także przy
  jednym wierszu trybu cichego – potwierdzone bloki przynoszą własne linie (`task:`), a „Cofnij” stoi tylko 10 s. Przed nimi tylko `clickUndo:`.
- Linia jutra na karcie (D1112, `TomorrowLine`) – `wstalem-teraz.md`; zamknięcie z paska karty nie pokazuje, więc i jej nie ma (D1067).
- „Pokaż ▸” linii spraw w pasku: `showMain(RITUAL_CASES_PAGE)` → `openRitualCases` (`focus: 'ritualCases'`): karta rozwija się sama, `showCard(karta, część)`
  przewija do spraw, gdy się wczytają (T6398).
- Telefon: linia dnia i jej wynik stoją w jednym wierszu pod zwiniętą linią, w kolejności pytań paska, z blokami bez zapisu przed `routine:` i `task:` (D1126, T6450 – `telefon-wiersz-pytan.md`; zastępuje `phoneDayLines` T6391).
- Pasek zamknięcia karty (`ritual-close-bar`): na telefonie z blokami bez zapisu główny przycisk stoi ostatni, w osobnym wierszu na całą szerokość, „Zamknij bez
  nich” nad nim (T6393); klawisz na `.btn-accent` ma kolor tekstu przycisku (`index.css`).
