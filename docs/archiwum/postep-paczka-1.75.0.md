# Paczka 1.75.0 – wpis z `docs/postep.md` (przeniesiony 25.12.2026)

Wydana 25.12.2026 11:01 UTC (PR #195, merge 5604794, CI zielone z Windows; pierwszy bieg zatrzymał test: miejsce linii „Teraz” mierzone względem ekranu, a nie aplikacji (WebKit, 320 px, tekst 130 %, T6900)).

## Paczka 1.75.0 – „Mniej klikania 2”, iPhone (25.12; gałąź `claude/project-thread-q9e91g`)
- **Zakres:** D1125, D1127, D1128: arkusz „Dodaj” z przyciskami, arkusz „Teraz” zamiast rozwijanego paska, link „Do Skrzynki” dla Skrótów i Siri.
- **Decyzje:** T6780–T6829, D1166–D1171 „do przejrzenia” (wyżej, 2–7). `RULES_VERSION` i format danych bez zmian; bez nowego pliku z AltStore (adres `regulatedday://` już jest w aplikacji).
- **Przegląd:** `/code-review` high, trzy rundy: prośba z arkuszy telefonu – odmowa na widoku, „Cofnij” także pod „Więcej”, dymek żyje tyle co linia paska (T6806, T6807); po trzeciej bez poprawek.
  Każda poprawka ma test, który bez niej pada.
- **Testy:** lokalnie na drzewie scalonym z 1.74.0: typecheck, lint, build, 11 800 testów jednostkowych, okna, folderu i silnika (8 pominiętych jak dotąd), pełne E2E komputera (272)
  i telefonu (278; jeden mierzył przycisk w trakcie wjazdu arkusza – 43,99999 zamiast 44, poprawiony jak w T6775); WebKit i Windows – CI. Prawdziwy iPhone: niesprawdzony.
- **Czas:** ok. 7 h z przeglądem (szacunek 4–6 h), równolegle z paczkami 3, 4 i 6.
- **Uwagi na później:** „Tydzień” i „Termin ▸” w arkuszu „Dodaj” (z makiety); nazwy czynności Skrótów potwierdzić na iPhonie; przy 320 px i tekście 130 % ucięte „Więcej” w dolnym menu (sprzed zmiany).
- **W toku równolegle (gałąź lokalna kontenera, bez pusha):** 1.76.0 – napisana i po przeglądzie kodu.
