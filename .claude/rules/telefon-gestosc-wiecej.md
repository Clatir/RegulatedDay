---
paths:
  - "src/mobile/app/phone.css"
  - "src/mobile/app/PhoneSettings.tsx"
  - "src/mobile/app/Shell.tsx"
  - "src/renderer/components/sheet.tsx"
  - "src/renderer/components/ui.tsx"
  - "tests/e2e-mobile/density-more.spec.ts"
---

# Gęstość na pozostałych ekranach telefonu (D901; T4980–T4999)

Wzór „Gęstej” z 1.49.0 (D898, D899; `telefon-ekrany.md`, sekcja „Gęstość”) na liście „Więcej”, „Telefon i synchronizacja”, Statystykach, Szablonach, Rutynach, Pokoju,
Historii, Ustawieniach i arkuszach. Tylko `html[data-density='dense']`; „Zwykła” = 1.49.0 bez zmian, komputer (bez `data-phone`) bez zmian. Nic nie znika – ubywa pustych pasów.

- **Gdzie:** blok `/* 1.50-D */` na końcu `src/mobile/app/phone.css` (reguły bez warstwy, wygrywają z klasami ekranów; po `data-testid`, a dla `Section` i `EmptyState` po `data-section` / `data-empty`
  w `ui.tsx` – znaczniki bez wpływu na wygląd). Ekrany komputera nie dostały `useDense()`: sam CSS, więc „Zwykła” nie ma czego przywracać.
- **Wymiary „Gęstej” (w „Zwykłej” w nawiasie):** strona 8 × 12 px (12; `settings` p-3, `stats`, `room`, listy `templates-list` `routines-list` `history-list`) i odstęp części 8 px (12–16);
  `Section` – nagłówek `6 × 12` (10 × 16), treść `8 × 12` gap 8 (12 × 16 gap 12); nagłówek grupy ustawień `pt` 4 (8); pusty stan `py` 16 (40); wiersz listy dwuliniowy `py` 4 (6) → ≤ 45 px
  (47–48); edytory szablonu i rutyny: `padding` 8 × 12, `gap` 8 (`steps-*` `padding` 8 (12)); „Telefon i synchronizacja”: sekcja `p` 12 (16), `mb` 8 (12), nagłówek `mb` 4 (8), przyciski 32 px (44 – reguła ekranów telefonu bije `h-[40px]`);
  arkusz (`[data-sheet]`): tytuł `py` 8 (12), treść `py` 8 gap 8 (12), pasek akcji `pt` 6 (dolny odstęp = bezpieczny obszar, nietknięty). T4980–T4983.
- **Zostaje 44 px:** wiersze „Więcej” (`MoreItem`: cały przycisk = pole dotyku; klasa mówiła 56, ale `html[data-phone] button { min-height: 44px }` zawsze ją przebijał – klasa ma teraz 44), radia `Segmented`,
  przełączniki, uchwyt i „×” arkusza (D846, `sheet-grip`, `sheet-close`), przyciski okien (`role='dialog'`). Przyciski ekranów mają 30–32 px i pole dotyku 44 pt przez `::after` (reguła ogólna 1.49).
- **Zakres reguł:** `[data-section]` i `[data-empty]` tylko wewnątrz `page-stats|room|history|templates|routines|settings` (nigdy Dziś, Szukaj, Sprawy – tam pusty stan zostaje 40 px, pilnuje go test "Szukaj"); przyciski `phone-settings` 32 px z wyjątkiem `role=switch` (przełącznik zostaje 32×18 z etykietą 44 px).
- **Ostrożnie:** przycisk z `overflow: hidden` / `truncate` ucina własne `::after` (T4945) – tu tego nie ma. W `PhoneSettings.tsx` nie przestawiaj sekcji (dochodzi `<WebUpdateSection />` z `claude/upd-telefon`), zmieniaj tylko CSS.
- Testy: E2E `density-more.spec.ts` (oba tryby: wysokości, padding i odstępy z `getComputedStyle`, pole dotyku `touchHeight`/`elementFromPoint`), `screens.spec.ts` (audyt pól dotyku ekranów).
