# Paczka 1.71.0 – wpis z `docs/postep.md` (przeniesiony 24.12.2026)

Wydana 24.12.2026 13:25 UTC (PR #191, merge dfc885f, CI zielone z Windows po poprawce T6485).

## Paczka 1.71.0 – „Mniej klikania 2”, krótkie skróty (24.12; gałąź `claude/project-thread-q9e91g`)
- **Zakres:** D1094–D1107 (pasek, rytuał i koniec dnia, menu, Szablony, Ustawienia) i D1126 (telefon: pytanie i „Cofnij” pod zwiniętą linią „Teraz”, przeniesione z paczki 5 – T6480).
  Trzy strumienie wykonawców + D1126, każdy z niezależnym sprawdzeniem i poprawkami przed scaleniem.
- **Decyzje:** T6351–T6485 (`docs/decyzje-techniczne.md`), D1132–D1138 „do przejrzenia” (wyżej, 2–8).
- **Przegląd:** `/code-review` xhigh, 3 rundy (7 → 3 → 3 ważne), wszystkie poprawione z testem, który bez poprawki pada; `undoDayClosed` poprawione przy okazji (T6466).
- **Testy:** `npm test` 10 957 (8 pominiętych), typecheck, build, lint, check-context – ok; E2E komputera 237 (49 pominiętych: zestawy przeglądu i tylko Windows); E2E telefonu (Chromium), WebKit i Windows – CI.
- **Czas:** ok. 4 h (szacunek 4–6 h).
- **Uwagi na później:** „Zapisz jako szablon…” zachowuje nazwę bloku zadania, ale nie prośby (inaczej niż D1135); „Inny dzień…” w stopce telefonu otwiera się też dla sesji i wykładu;
  blok „po sesji” z warstwy ustawień (sprzed D511) wkleja się do szablonu „bez godziny”; przycisk grupy „Wszystkie odbyły się wg planu” (D1075) obok nowych „według planu”; telefon przy 320 px
  i tekście 130 %: „Kończę pracę na dziś” nachodzi na stan synchronizacji, dolne menu wystaje 18 px (zastane); `widget.md` 19,6 / 20 KB, `telefon.md` 19,8 / 20 KB – przed następną zmianą podzielić.
- **Pytanie na później (klasa c):** czy odhaczenie ostatniego kroku bloku zadania ma też odhaczać zadanie? Dziś pada „Zadanie zrobione?”. Rekomendacja: zostawić, dopóki nie przeszkadza.
