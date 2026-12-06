---
paths:
  - "src/renderer/features/week/**"
  - "src/renderer/features/calendar/**"
  - "src/renderer/features/cases/CasesPage.tsx"
  - "src/renderer/features/cases/CasesPanel.tsx"
  - "tests/e2e-mobile/density-screens.spec.ts"
  - "tests/e2e-mobile/sprawy-tydzien-miejsce.spec.ts"
---

# iPhone: gęstość na Tygodniu, Kalendarzu i Sprawach (D901, ciąg 1.50-C; T4960–T4974)

Wzór „Gęstej” z 1.49.0 (`telefon-ekrany.md`, sekcja „Gęstość”) na trzech ekranach. Wszystko za `useDense()` (= „Gęsta” **i** `CompactContext`; komputer i „Zwykła” bez zmian);
nic nie znika – ubywa pustych pasów. Przyciski 28–32 px z polem dotyku ≥ 44 pt robi globalna reguła `phone.css` (`::after`), odstęp sąsiadów ≥ 7 px (T4942).

- Korzenie stron `week`, `calendar`, `requests`: `gap-2 px-3 pt-2.5 pb-3` zamiast `gap-3 p-3` (Tydzień, Kalendarz) i `gap-4 p-4` (Sprawy). T4960.
- Tydzień (`WeekPage`): podpowiedź (`week-hint`) i „?” legendy energii w jednym wierszu `week-hint-row` (`WeekHint`) – legenda rysuje „?” przez portal do `legendSlots.toggle`, a rozwiniętą legendę do `legendSlots.body` tuż pod tym wierszem (`EnergyStripLegend slots`; „?” stoi w tym samym miejscu
  otwarta i zwinięta, a do chwili, gdy oba miejsca istnieją, legenda nie rysuje nic – bez klatki „?” w osobnym wierszu, T4972). Nagłówek (przełącznik widoku i ‹ zakres ›) zostaje w dwóch wierszach po 30 px – w jednym się nie mieści na 375 pt. T4961.
- „3 dni” liczy oś `THREE_DAYS_PPM_DENSE` = 1,2 × 44/66 = 0,8 (48 px na godzinę; „Tydzień” zostaje 0,8, „Zwykła” 1,2); pudło przewijania kolumn `PHONE_SCROLL_HEIGHT_DENSE` (−15 rem zamiast −17 rem). T4962.
  Zmiana gęstości (Więcej → Telefon, okno zostaje zamontowane poza widokiem) przy otwartym „3 dni”: `ThreeDaysBody` przyjmuje nową skalę dopiero na widoku (`useOnView`), `DayGrid` ma `ppm` w `key` i `opened` wraca do null – oś staje na bieżącej godzinie od nowa (poza widokiem nie ma rozmiaru, a dotknięcie menu kończy `followAxis`). T4973.
- `GoalsPanel` `gap-1.5 px-3 py-2`; nagłówek dnia kolumny (`ColumnHeading`) `gap-0.5 py-1 leading-tight`. T4963.
- Agenda (`AgendaView`): karta dnia `px-2.5 py-1.5`, kolumna godziny 64 px („02:00 +1” w jednej linii), `gap-y-0`; wiersz bloku zostaje celem ≥ 44 px (przyciski `w-full` nie mają `::after`). T4964.
- Kalendarz: legenda typów dni `gap-x-2.5 gap-y-0.5` (`calendar-legend`). T4965. `DayPeek`: „Otwórz dzień” w wierszu nagłówka obok „×” (odstęp 8 px), `py-1.5`, godziny wiersza w jednej linii: siatka na `<ul>` (`auto_minmax(0,1fr)`), wiersz `col-span-2 grid-cols-subgrid` – jedna kolumna godzin, nazwy pod sobą (T4971). T4966.
- Pułapka (T4967): klasy `min-h-*` / `h-*` na przycisku i polu przegrywają z `min-height` z `phone.css` (bez warstwy) – wysokość ustawia reguła `data-density`, nie klasa. Dlatego komórka miesiąca (`min-h-[56px]`) nigdy nie miała 56 px: ma wysokość treści
  (41 px „Gęsta”, 44 „Zwykła”; pole dotyku 44) i zostaje bez zmian.
- Sprawy: przełącznik „Listy · Macierz” w wierszu „+ Zadanie / + Prośba”, liczniki pod nim (`Counters dense`), `GroupLine` za wierszem. T4968.
- Wiersz sprawy na telefonie (`CaseRow`, D956, D979, T5420–T5422; zastępuje układ T4969 z „▸” i polem szacunku – w „Gęstej” i „Zwykłej” ten sam, komputer bez zmian): `case-done-check` (44 px) · kolumna `case-line-body`: `case-line-title` (tytuł `case-title-text` do dwóch linii –
  `line-clamp-2` na `span` w przycisku, bo `overflow` na przycisku ucina pole dotyku `::after` –) i `case-line-meta`: szara linia `case-meta-text` (`<button data-dense>`: klik nie zaznacza wiersza; tytuł `data-hit`, pole dotyku 5 px nad słowami i 8 px pod nimi w „Zwykłej” (w „Gęstej” bez dołu), linia 8 px niżej – pole „Zaplanuj” nie wchodzi na tytuł) „10 min · termin za 3 dni” (szacunek – prośba bez niego nic; termin małą literą, „po terminie” czerwone; priorytet; stan – `metaParts`;
  dotknięcie jej też rozwija) i „Zaplanuj” (`case-plan-open`, na komputerze „Zaplanuj…”); „…” (`case-menu`) w osobnej kolumnie z prawej, w środku obu linii (nie nad „Zaplanuj” – dwa przyciski 30 px jeden nad drugim zabierałyby sobie pole dotyku 44 pt). Bez „▸”, bez pola szacunku w zamkniętym wierszu; rozwinięta: `case-meta-text` zastąpiona przez „▾” (`case-expand`, zwija), `request-estimate`, znaczki i „Zaplanuj”, podpowiedź „zwykle trwa…”
  (`case-estimate-hint`) pod tą linią w kolumnie (zamknięty – bez). Wiersz 70 px (`py-1`), 7 całych wierszy w widoku listy (iPhone 13, „rich”). „osoba: ?: …” (prośba bez osoby) to paczka G (UX-TEL-18) – nietknięte.
  Podpowiedź „!jutro … @pt” nie stoi nad listą: na telefonie to szara linia `case-add-hint` pod polem nowego zadania (`NewTask`, znika, gdy pole pokazuje `case-add-preview`); komputer – jak dotąd przy „+ Zadanie”.
  Licznik próśb (`Counters`) na telefonie: schowany, gdy dziś i tydzień są zerowe (i przy liczeniu, `complete`); gdy liczy – „Prośby” przed „Dziś: …” (UX-WSP-4). T5420, T5421, T5422.
- „3 dni” na telefonie (D980, D957, T5423, T5424): nagłówek dnia (`ColumnHeading short`, tylko `compact && mode === '3days'`; „Tydzień” 7 dni zostaje) – 12 px, linia 1 `week-line1-<data>`: „sb 05.12” (nie łamane) „dziś” i plakietka typu (spadają do drugiej linii, gdy się nie mieszczą),
  linia 2 – jedna linia stanu `dayStateLine`: granica (w toku, ✓, ✗, brak danych, „nie da się teraz odczytać”); „wolne” tylko gdy typ dnia nie jest „Wolne”; regeneracja i „minimum …” nie stoją w nagłówku (są w `title` przycisku i w dniu). Nagłówek 61 px (był 107; ≤ 80).
  Kafelek (`BlockBox`, `costAt`): na telefonie niski (< 30 px, `height`) nie ma napisu kosztu w wierszu nazwy – nazwa ma całą szerokość; od 30 px koszt w rogu pod nazwą (także w „Tydzień” 7 dni); obok innego (`hover`) bez zmian. Koszt zostaje w panelu bloku; gdzie cztery liczby się nie mieszczą – słupki pul (D996, `telefon-reszta-miejsca.md`).
- Testy: E2E `sprawy-tydzien-miejsce.spec.ts` (pomiary: ≥ 7 wierszy, nagłówek ≤ 80 px, nazwa na kafelku 30 min), `tests/web/phone-cases.test.ts`, `week-phone-heading.test.ts`, `week-text.test.ts`.
- Wiersz panelu „Sprawy” (`CasesPanel`) `py-0.5`; w bloku `/* 1.50-C */` `phone.css` filtry list (`div[data-testid^='filters-']`) odstęp 8 px (chip 30 px, zasięg 7 px). T4970.
- Testy: E2E `tests/e2e-mobile/density-screens.spec.ts` (każda zmiana: „Gęsta” i „Zwykła”; pola dotyku przez `touchHeight` i `elementFromPoint`).
