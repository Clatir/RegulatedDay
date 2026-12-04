---
paths:
  - "src/renderer/features/week/**"
  - "src/renderer/features/calendar/**"
  - "src/renderer/features/cases/CasesPage.tsx"
  - "src/renderer/features/cases/CasesPanel.tsx"
  - "tests/e2e-mobile/density-screens.spec.ts"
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
- Wiersz sprawy (`CaseRow`): „▸” i pole „zrobione” (44 px, T4932) z lewej, obok kolumna dwóch linii – `case-line-title` (tytuł albo osoba + notatka, „…”) i `case-line-meta` (szacunek, termin, priorytet, stan, „Zaplanuj…”);
  rozwinięta – listy „Lista” i „Priorytet” `w-auto` (obok „Kroki”). Podpowiedź „zwykle trwa…” (`case-estimate-hint`) w „Gęstej” stoi w tej kolumnie pod `case-line-meta` (jej lewa krawędź = pole szacunku), w „Zwykłej” pod wierszem z `pl-[30px]`. T4969, T4974.
- Wiersz panelu „Sprawy” (`CasesPanel`) `py-0.5`; w bloku `/* 1.50-C */` `phone.css` filtry list (`div[data-testid^='filters-']`) odstęp 8 px (chip 30 px, zasięg 7 px). T4970.
- Testy: E2E `tests/e2e-mobile/density-screens.spec.ts` (każda zmiana: „Gęsta” i „Zwykła”; pola dotyku przez `touchHeight` i `elementFromPoint`).
