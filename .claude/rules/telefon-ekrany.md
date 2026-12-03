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
  - "src/renderer/features/cases/doneFrom.ts"
  - "src/renderer/components/fields.tsx"
  - "tests/web/phone-*.test.ts"
  - "tests/mobile/phone-words.test.ts"
  - "tests/mobile/sync-show.test.ts"
  - "tests/e2e-mobile/screens-n3b.spec.ts"
  - "tests/e2e-mobile/steps-phone.spec.ts"
  - "tests/e2e-mobile/drawing.spec.ts"
---

# Telefon – ekrany po przeglądzie (TELN3, D862–D895, T4600–T4618)

Uzupełnia `telefon.md`. Każda zmiana tylko za `useCompact()` (PC bez zmian); decyzje użytkownika 3.12 (przegląd telefonu).

- **Cofanie (D862, T4600):** „⋯” dnia (`DayMenu`) ma na telefonie pierwszą pozycję „Cofnij ostatnią zmianę” (`day-undo-last` → `undoLast()`, stos N23 –
  `cofanie.md`), wyłączoną przy pustym stosie; dymek „Cofnij” stoi 20 s (`UNDO_PHONE_MS`, `toast()` czyta `html[data-phone]`).
- **Odmiana (D873, T4601):** zmiany do wysłania – tylko przez `mobile/changeText.ts` („1 zmiana”, „2 zmiany”, „5 zmian”, z czasownikiem); nowy tekst z liczbą – `countLabel`/`plural`.
- **Nazwa ekranu (D876, T4602):** „Telefon i synchronizacja” (`phone-more-phone`) – tak samo w komunikatach odsyłających („Więcej → Telefon i synchronizacja”) i w `docs/iphone.md`; „Wyloguj” uzbrojone ma „Anuluj”.
- **Krok (D865, D887, T4603, T4615):** nazwa na całą szerokość, czas / ↑ ↓ / „×” w `step-tools` tylko przy kroku dotkniętym (`touched` z `focus` i `click`, nigdy z `pointerdown`);
  bez dotknięcia krok z czasem ma pod nazwą mały czas (`step-time-hint`); ↑/↓ nie oddają fokusu nazwie (klawiatura nie wyskakuje).
- **Agenda i Tydzień (D874, D875, T4604, T4605):** nazwa bloku bez ucinania, podkategoria pod nią; cele w trzech kolumnach jednej linii; legenda energii pod „?”; „Skopiuj tydzień do…” w „⋯” (`week-menu`).
- **Kalendarz (D864, D893, T4606, T4612, T4617, T4624):** komórka = numer, kolor typu, kropki (6 pt) w pełnym kolorze kategorii (`b.edge`, nie tło paska), przy > 3 pozycjach małe „+N”;
  dotknięcie dnia – lista `DayPeek` pod siatką z „Otwórz dzień”; wsuwa ją w widok `CalendarPage` przy każdym dotknięciu (`peekTap`), nie przy powrocie po „Zaznacz dni”; w „Zaznacz dni” dotknięcie zaznacza.
- **Sprawy (D877, D878, D886, T4607, T4616, T4619, T4620):** słowa sprawy to przycisk (`case-title-text`) – dotknięcie rozwija; tytuł jest polem dopiero w rozwiniętej; pole „zrobione” (`case-done-check`, w „Dzień” `case-chip-done`);
  odznaczenie w „Zrobione” – na listę, z której sprawa przyszła (pamięć telefonu `doneFrom.ts`, rekord jej nie trzyma); bez pamięci – „Dziś”. Każda droga telefonu do i z „Zrobione” (pole, „Zrobione”, menu, ruch po pytaniu
  o niezapisane powtarzanie, rytuał) idzie przez `noteCaseMove`: do – zapamiętuje listę z chwilą, z – puszcza; `doneFromOf(id, doneAt)` – pamięć tylko tego „zrobione” (±10 min, inaczej „Dziś”).
- **Plan poranny (D879, D888, T4608, T4618, T4621–T4623):** karta startuje zwinięta, „Plan poranny · do zrobienia ▸”, chyba że czeka check-in albo pytanie planu (`PlanAsksProbe`; po zatwierdzeniu planu przez Ciebie pytanie planu już nie) – wtedy sama się rozwija
  (także gdy pytanie przyjdzie później), nigdy wbrew zwinięciu ręką; rozwinięta przez check-in – jego krok przed „Stroną B” i „Celami”; stan jest jednego dnia (`MorningCard` z `key` = data), nie pamiętany.
  Pytania planu i wczorajszy dzień czyta raz `PlanAsksProbe` i podaje krokowi planu (`Plan asks`); komputer – `OwnPlan` czyta je sam, gdy karta otwarta.
- **Klawiatura (D880, D894, T4609, T4614):** `inputMode="numeric"` (`useNumberPad`) dla godzin i długości (`TimeField`, `DurationField`, `EndField`, czas kroku, `SettingNumber` `time`/`duration`); liczby całkowite i tekst – po odbiorze na iPhonie.
  Podpowiedzi cyframi („np. 705”, „np. 90”, `usePadHint`) i pod polem podgląd „= 7:05” / „= 1 h 30 min” (`readAs` – tylko telefon, pływający, bez przesuwania układu).
- **Linia synchronizacji (D881, T4610):** „Synchronizacja…” po 1 s (`SyncShow` między harmonogramem a `usePhone.sync`); „Synchronizuj teraz” i zmiana folderu – od razu (`phone.syncNow` → `demand`/`release`, żądania liczone – trwają do końca ostatniego, bez migania); `SyncScheduler.status` nietknięty.
- **Rysunek (D882, T4611):** wiersz liter pasów energii z pełnym tłem; pusta historia z marginesem.
- Testy: `tests/web/phone-*.test.ts`, `tests/mobile/phone-words.test.ts`, `sync-show.test.ts`, E2E `screens-n3b`, `steps-phone`, `drawing` (Chromium i WebKit).
