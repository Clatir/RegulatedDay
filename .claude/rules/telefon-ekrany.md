---
paths:
  - "src/mobile/changeText.ts"
  - "src/mobile/syncShow.ts"
  - "src/renderer/features/calendar/DayPeek.tsx"
  - "src/renderer/features/calendar/MonthGrid.tsx"
  - "src/renderer/features/steps/StepsEditor.tsx"
  - "src/renderer/features/week/AgendaView.tsx"
  - "src/renderer/features/week/GoalsPanel.tsx"
  - "src/renderer/features/week/EnergyStrip.tsx"
  - "src/renderer/features/week/WeekCopyFlow.tsx"
  - "src/renderer/features/today/DayMenu.tsx"
  - "src/renderer/features/today/MorningPlan.tsx"
  - "src/renderer/features/cases/CasesPage.tsx"
  - "src/renderer/features/cases/CasesPanel.tsx"
  - "src/renderer/components/fields.tsx"
  - "tests/web/phone-*.test.ts"
  - "tests/mobile/phone-words.test.ts"
  - "tests/mobile/sync-show.test.ts"
  - "tests/e2e-mobile/screens-n3b.spec.ts"
  - "tests/e2e-mobile/steps-phone.spec.ts"
  - "tests/e2e-mobile/drawing.spec.ts"
---

# Telefon – ekrany po przeglądzie (TELN3, D862–D882, T4600–T4611)

Uzupełnia `telefon.md`. Każda zmiana tylko za `useCompact()` (PC bez zmian); decyzje użytkownika 3.12 (przegląd telefonu).

- **Cofanie (D862, T4600):** „⋯” dnia (`DayMenu`) ma na telefonie pierwszą pozycję „Cofnij ostatnią zmianę” (`day-undo-last` → `undoLast()`, stos N23 –
  `cofanie.md`), wyłączoną przy pustym stosie; dymek „Cofnij” stoi 20 s (`UNDO_PHONE_MS`, `toast()` czyta `html[data-phone]`).
- **Odmiana (D873, T4601):** zmiany do wysłania – tylko przez `mobile/changeText.ts` („1 zmiana”, „2 zmiany”, „5 zmian”, z czasownikiem); nowy tekst z liczbą – `countLabel`/`plural`.
- **Nazwa ekranu (D876, T4602):** „Telefon i synchronizacja” (`phone-more-phone`) – tak samo w komunikatach odsyłających („Więcej → Telefon i synchronizacja”) i w `docs/iphone.md`; „Wyloguj” uzbrojone ma „Anuluj”.
- **Krok (D865, T4603):** nazwa na całą szerokość, czas / ↑ ↓ / „×” w `step-tools` tylko przy kroku dotkniętym (`touched` z `focus` i `click`, nigdy z `pointerdown`).
- **Agenda i Tydzień (D874, D875, T4604, T4605):** nazwa bloku bez ucinania, podkategoria pod nią; cele w trzech kolumnach jednej linii; legenda energii pod „?”; „Skopiuj tydzień do…” w „⋯” (`week-menu`).
- **Kalendarz (D864, T4606):** komórka = numer, kolor typu, kropki (6 pt); dotknięcie dnia – lista `DayPeek` pod siatką z „Otwórz dzień”; w „Zaznacz dni” dotknięcie zaznacza.
- **Sprawy (D877, D878, T4607):** słowa sprawy to przycisk (`case-title-text`) – dotknięcie rozwija; tytuł jest polem dopiero w rozwiniętej; pole „zrobione” (`case-done-check`, w „Dzień” `case-chip-done`);
  odznaczenie w „Zrobione” – do „Dziś”.
- **Plan poranny (D879, T4608):** karta startuje zwinięta, „Plan poranny · do zrobienia ▸”; stan nie jest pamiętany.
- **Klawiatura (D880, T4609):** `inputMode="numeric"` (`useNumberPad`) dla godzin i długości (`TimeField`, `DurationField`, `EndField`, czas kroku, `SettingNumber` `time`/`duration`); liczby całkowite i tekst – po odbiorze na iPhonie.
- **Linia synchronizacji (D881, T4610):** „Synchronizacja…” po 1 s (`SyncShow` między harmonogramem a `usePhone.sync`); „Synchronizuj teraz” i zmiana folderu – od razu (`phone.syncNow` → `demand`/`release`); `SyncScheduler.status` nietknięty.
- **Rysunek (D882, T4611):** wiersz liter pasów energii z pełnym tłem; pusta historia z marginesem.
- Testy: `tests/web/phone-*.test.ts`, `tests/mobile/phone-words.test.ts`, `sync-show.test.ts`, E2E `screens-n3b`, `steps-phone`, `drawing` (Chromium i WebKit).
