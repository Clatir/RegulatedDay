---
paths:
  - "src/renderer/components/Term.tsx"
  - "src/renderer/features/help/**"
  - "src/renderer/features/plan/EnergyLanes.tsx"
  - "src/renderer/features/plan/TileCost.tsx"
  - "src/renderer/features/plan/Timeline.tsx"
  - "src/renderer/features/cases/requestCounts.ts"
  - "src/renderer/features/cases/casesLogic.ts"
  - "src/renderer/features/ritual/choiceEffects.ts"
  - "src/renderer/features/today/MorningRows.tsx"
  - "src/renderer/features/stats/statsView.ts"
  - "src/mobile/app/Shell.tsx"
  - "tests/web/term-words*"
  - "tests/web/ux-pc3*"
  - "tests/web/ux-pc9*"
  - "tests/web/phone-empty-states*"
  - "tests/web/requests-counter*"
  - "tests/unit/no-person*"
  - "tests/mobile/phone-more-concepts*"
---

# Słowa z objaśnieniem, puste stany i licznik (paczka G, 1.60.0; D997–D1003)

Źródło prawdy: `docs/przeglad-intuicyjnosci/raport.md` (UX-WSP-3, UX-PC-3, UX-PC-8, UX-PC-9, UX-TEL-16–18); decyzje D997–D1003, T5480–T5487.

- **Term (D997):** `components/Term.tsx` – słowo z kropkowanym podkreśleniem (`TERM_HINT`, jak „Dzień w liczbach”), objaśnienie = `text` hasła z `GLOSSARY` (jedno źródło). Komputer: `title`; telefon (`useCompact`): dotknięcie otwiera notkę, drugie ją zamyka. Użycia: legenda pul (`EnergyLegend` – jeden `Term` na cały wiersz; cztery wpisy liniowe, odstęp `[&:not(:last-child)]:mr-3` tylko między wpisami, nie flex), „przyjęte” (`AssumedCaption` na osi, `StripAssumed` w pasku tygodnia – opakowanie słowa z `NO_GRID` i `pointer-events-auto`, kontener `pointer-events-none`), etykieta granicy na osi (`MarkerText`, z `NO_GRID`), „co się zmieni” (wiersz niezamkniętego dnia w planie porannym). Liczby kosztu (D1004): bez `Term` i bez podkreślenia; objaśnienie to tylko `title` etykiety kosztu w `TileCost` (`termById('cost')`); `aria-label` go nie niesie. Pusta część etykiety jest odfiltrowana. Telefon: dotknięcie słowa nie dochodzi do rodzica; notka otwiera się w stronę środka ekranu (`sideOf`). Nowe hasła w słowniku: `cost`, `assumed`, `effect`. Nie dodawaj Term do tekstów budowanych jako `string` (tytuły, `aria-label`).
- **Lista F1 (D998):** `lib/shortcuts.ts` – F2 (nazwa zaznaczonego bloku), Ctrl+C / Ctrl+V (kopiowanie bloków, `blockPaste`), części „Mysz” (przeciągnięcie po pustej osi, z Shiftem – z resztą dnia, prawy przycisk na bloku i na dniu, Ctrl+klik, dwuklik w nazwę, krawędź). Tylko gesty, które działają w kodzie.
- **Licznik próśb (D999, UX-PC-8):** `cases/requestCounts.ts` – `countersLine`: „Prośby – dziś: 0 · w tym tygodniu: 3 (1 h) · Ania: 3 (1 h)”, to samo na komputerze i telefonie (`CasesPage` `Counters`); zero bez minut.
- **Niezamknięte dni (D1000):** `ritual/choiceEffects.ts` – `CHOICE_EFFECTS`, po jednym zdaniu na odpowiedź (od D1108 podpowiedź `title` w liście planu porannego), sprawdzone z `closeEvents` (r3: „Nie pamiętam” nic nie potwierdza – dzień zwykle bez danych i passę trzyma, do 2 takich dni w tygodniu; minuty pracy po granicy liczą się jak zwykle; nie obiecujemy przerwania; „Wolne” – dzień poza grą). Hasło `effect` składa się z `CHOICE_EFFECTS` (jedno źródło); „skutek:” → „co się zmieni:” (`effectText`, `effectWords`).
- **Puste stany telefonu (D1001):** „Sprawy” bez skrótu (`CASES_EMPTY_WHY_PHONE`), pusty „Dziś” (`COMPACT_EMPTY_DAY_HINT` – poza zwiniętym panelem „Dzień”, tylko gdy plan dnia pusty), „Statystyki” (`tooLittle(…, plain)` → `PLAIN_NO_DAYS_TEXT` / `plainFewDaysText` – bez „zamrożony” i „potwierdza”; 1–4 dni: „dni liczone”). Przy prostym pustym stanie (`plainTooLittle`) telefon nie pokazuje notki `stats-days` (`statsNote` – „dni zamrożone… okno korekty”; TEL-19.1, test `tests/web/phone-stats-empty.test.ts`). Gdy są dni nieczytelne (`unreadable` > 0), telefon zostaje przy tekście i notce komputera. Komputer bez zmian.
- **„Więcej” → „Jak to działa” (D1002):** `Shell.tsx` `openConceptsFromMore` – najpierw okno (`setPhoneTab('main')`), potem `openConcepts()`; `HelpHost` stoi w oknie głównym, schowanym pod „Więcej”.
- **Bez osoby (D1003):** `NO_PERSON_WORD` („bez osoby”, `model/rd.ts`) – filtr, licznik, rytuał, nazwy; prośba bez osoby ma w tytule tylko notatkę (`caseName`), bez „osoba: ?:”.
