# Paczka 1.70.0 – wpis z `docs/postep.md` (przeniesiony 24.12.2026)

## Paczka 1.70.0 (21–22.12, autonomia; gałąź `claude/paczka-autonomia-rd`)
- **Zakres:** 32 potwierdzone znaleziska przeglądu poprawności (CZ-1 i DA-2 częściowo; AK-6, TE-5 potwierdzone i poprawione), 8 błędów testów
  własności, 20 rozjazdów z FI (granice błędów okien i telefonu, limit czasu tokenu, przerywalne Retry-After, `forbidOnly`…), 22 błędy odbioru
  maszynowego (16 poprawionych, 6 bez zmian z uzasadnieniem), zależności z PR #185 (T6335–T6343, przenumerowane z T6310–T6318). Szczegóły, tabele
  id → test → T, rundy przeglądu: `docs/przeglad-poprawnosci/naprawy.md`; zależności: `docs/zaleznosci-raport.md`.
- **Decyzje:** T6267–T6268, T6270–T6317, T6320–T6329, T6331–T6348 (`docs/decyzje-techniczne.md`); D1088–D1092 „do przejrzenia” (wyżej, 10–14).
- **Przegląd:** przegląd poprawności – 4 rundy (6 → 7 → 6 → 0 ważnych; czwarta wg D551 po regresjach doby 25 h); odbiór maszynowy – 2 rundy (2 → 0).
- **Testy paczki (22.12, po `npm ci` na Electron 45 / Vite 8 / TS 7 / Capacitor 8.7.1):** typecheck, build, lint, check-context, `check-code --mobile` – ok;
  `npm test` 10 792 (8 pominiętych), E2E komputera 230, E2E telefonu (Chromium) 216 – zero błędów. WebKit i Windows – CI.
- **Telefon:** zmiana `@capacitor/*` zmienia odcisk natywny – nowe `.ipa` przez AltStore (T6341); CHANGELOG to mówi.
- **Uwagi na później:** `docs/przeglad-poprawnosci/naprawy.md` („Uwagi na później”, dwie sekcje) – m.in. bufor kotwicy w `placesOf`, `folders.ts` przy stale
  zablokowanym `.presence`, zapis list starych notatek (`* a` → `- a`), martwy `HorizonBlockState` 'parked'.
- **Pytania (klasa c, rekomendacja pierwsza; brak odpowiedzi = rekomendacja):**
  1. Druga 02:xx w modelu planu – pole `startPick` i wybór „pierwsza / druga”? **Nie** (jedna godzina w roku; wystarczy „teraz”, D1087).
  2. Minuta kalibracji „felt” po en-1 (31/29 → 30/30, T6307)? **Zostawić** (D1042).
  3. Zwykłe kopie konfliktowe bez pliku czekają jak `-IPHONE-` (DA-2)? **Tak, osobnym zadaniem.**
  4. Po „Zostaw moje” przy bloku usuniętym gdzie indziej – dymek „<dzień>: tego bloku już nie ma (usunięty na innym komputerze) – Twoja zmiana jest w Historii.” z „Historia”? **Tak.**
  5. Telefon przy dławieniu czeka do końca Retry-After po powrocie na pierwszy plan (FI `throttledUntil`)? **Tak, tylko 429/503** (zmienia T4089/T4092).
  6. „Removed elsewhere” przy zajętej historii – pytanie „Nie mogę teraz odczytać historii tego rekordu – spróbuj za chwilę.”? **Tak.**
  7. Ustawienia → Aktualizacje „pobieram… N %” jak baner? **Tak.**
  8. SNT3.2 – kursywa par `*x*`/`_x_` w edytorze starej notatki (plik co do znaku)? **Zostawić** (Markdown, D388).
  9. SZ2 – niepoprawna data w „Od” czyści zaznaczenie (T2204)? **Zostawić** (opis odbioru poprawiony).
  10. „Zaparkuj” w panelu niezaczętego i zapauzowanego bloku? **Dodać** (D1040, ta sama akcja co menu).
  11. OS.3 – przeciągnięty „X” zabiera bloki obok z odstępem (D965) czy wychodzi z grupy (D497)? **D497** (D970 go powołuje); opis odbioru OS.3 czeka na odpowiedź.
  12. A.10 – notka „Szablonów” także z progiem sprzed „Zmiany od”? **Nie** (T2975/T3027; opis poprawiony).
  13. Linia „Nakłada się na 1 blok · Rozsuń” mówi, że blok jest ukryty? **Nie** (D428 – linia po przesunięciu).
  14. TEL-16.5 – dwie linie nagłówka „3 dni” na 390 px? **Zostawić T5423** (≤ 80 px; opis poprawiony); alternatywy: typ kolorem, skróty.
  15. Wyłączony przycisk główny arkuszy i ekranów telefonu jak wyłączony `.btn-accent` (T5872)? **Tak.**
  16. „Dodaj” szkicu bloku z pustą nazwą wyłączony? **Nie** (nazwa opcjonalna).
  17. Słownik „prośba/prośby” (D383, D999)? **Nie zmieniać**; specyfikacja l. 1840 „ekran Prośby” – poprawić w dokumencie.
