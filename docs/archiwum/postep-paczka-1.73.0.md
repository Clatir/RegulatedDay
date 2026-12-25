# Paczka 1.73.0 – wpis z `docs/postep.md` (przeniesiony 25.12.2026)

Wydana 25.12.2026 08:41 UTC (PR #193, merge 849a1ba, CI zielone z Windows; dwa wcześniejsze biegi zatrzymały testy: dotyk WebKit przy tekście 130 % – T6695, odczyt logu przed zapisem – T6696).

## Paczka 1.73.0 – „Mniej klikania 2”, bloki (25.12; gałąź `claude/project-thread-q9e91g`)
- **Zakres:** D1114–D1119: poprawianie minionych godzin na osi i luka „co tu było?”, spóźnienie z paska, skróty paska działające wszędzie, Shift + przeciągnięcie i „Resztę też
  o…”, jedno menu dnia, zapis na stałe w szablonie. Dwa strumienie, każdy krok z niezależnym sprawdzeniem i poprawkami przed scaleniem.
- **Decyzje:** T6580–T6696, D1149–D1157 „do przejrzenia” (wyżej, 2–10). `RULES_VERSION` 33 (szablon z datami przy godzinie i bloku), format danych addytywny.
- **Przegląd:** `/code-review` xhigh w dwóch strumieniach, po trzy rundy: 9, potem 13 i 12 uwag, wszystkie poprawione z testem, który bez poprawki pada. Po drugiej rundzie dwa miejsca
  napisane od nowa prościej: blok dopisany wstecz (pola z planu, godziny z logu; T6667, T6669) i „Na stałe w szablonie” w dniach zmienionych ręcznie (jedna reguła sprawdzana silnikiem dnia; T6664).
- **Testy:** lokalnie typecheck, lint, build i 11 578 testów jednostkowych, okna, folderu i silnika (8 pominiętych jak dotąd) na końcowym drzewie; próba losowa „Na stałe w szablonie” 143 844 układy bez błędu;
  pełne E2E komputera (268) i telefonu (256) w trakcie, na końcu tylko powiązane; WebKit i Windows – CI. Przy okazji trzy testy zależne od godziny dostały stały zegar, a dotyk testów telefonu
  przy tekście 130 % trafia także w WebKit (T6695).
- **Czas:** ok. 20 h z przeglądami (szacunek 5–8 h), równolegle z paczkami 4–6; połowa to dwie przebudowy po drugim przeglądzie.
- **Uwagi na później:** „Na stałe w szablonie” dla kilku zaznaczonych bloków i z Ctrl K; kopie (Ctrl+V) na minionych godzinach jako odbyte; „Skopiuj na jutro” w Ctrl K;
  krótka podpowiedź o przytrzymaniu nagłówka dnia na telefonie.
- **W toku równolegle (gałęzie lokalne kontenera, bez pusha):** 1.74.0 (D1120–D1124 – napisane), 1.75.0 (D1125, D1127, D1128), 1.76.0 (D1129, D1130).
