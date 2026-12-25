# Paczka 1.74.0 – wpis z `docs/postep.md` (przeniesiony 25.12.2026)

Wydana 25.12.2026 09:56 UTC (PR #194, merge 94bddf9, CI zielone z Windows; pierwszy bieg zatrzymały testy: pole dotyku mierzone w trakcie wjazdu arkusza (WebKit, T6775) i klik w przycisk wyłączony na czas odczytu dnia (Windows, T6774)).

## Paczka 1.74.0 – „Mniej klikania 2”, dodawanie (25.12; gałąź `claude/project-thread-q9e91g`)
- **Zakres:** D1120–D1124: podpowiedzi wcześniejszych bloków i spraw, prośba z „Do Skrzynki”, jedno menu sprawy z datami, ustawienia z Ctrl K.
- **Decyzje:** T6700–T6775, D1158–D1165 „do przejrzenia” (wyżej, 2–9). `RULES_VERSION` bez zmian, format danych bez zmian.
- **Przegląd:** `/code-review` high, dwie rundy: po pierwszej poprawione „Cofnij” prośby, które zabierał drugi Enter, i kliknięcie pod listą podpowiedzi (T6770, T6771), po drugiej
  „Podkategoria” otwierająca się na miejscu (T6771). Każda poprawka ma test, który bez niej pada.
- **Testy:** lokalnie na drzewie scalonym z 1.73.0: typecheck, lint, build, 11 683 testy jednostkowe, okna, folderu i silnika (8 pominiętych jak dotąd), pełne E2E komputera (272)
  i telefonu (260) bez błędu; WebKit i Windows – CI. Prawdziwy iPhone: niesprawdzony.
- **Czas:** ok. 7 h z przeglądem (szacunek 4–6 h), równolegle z paczkami 3, 5 i 6.
- **Uwagi na później:** długość podpowiedzi z rzeczywistego czasu zamiast planu; „inna…” w podpowiedziach próśb; „Skopiuj na jutro” w Ctrl K.
- **W toku równolegle (gałęzie lokalne kontenera, bez pusha):** 1.75.0 i 1.76.0 – napisane i po przeglądzie kodu.
