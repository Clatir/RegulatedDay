# Paczka 1.76.0 – wpis z `docs/postep.md` (przeniesiony 25.12.2026)

Wydana 25.12.2026 12:40 UTC (PR #196, merge e2a0951, CI zielone z Windows za czwartym biegiem; wcześniejsze zatrzymały: prawdziwy błąd „Cofnij” planu porannego (T6901), przerwany,
bo wszedł nowszy commit (T6902), i test osi klikający przed końcem przewijania (T6903)).

## Paczka 1.76.0 – „Mniej klikania 2”, tydzień i nieużywane funkcje (25.12; gałąź `claude/project-thread-q9e91g`)
- **Zakres:** D1129, D1130: gotowe poprawki szablonu w „Stronie B tygodnia” i „Czego nie używasz?” w Ustawieniach.
- **Decyzje:** T6830–T6903, D1172–D1176 „do przejrzenia” (wyżej, 2–6). `RULES_VERSION` bez zmian, format danych addytywny.
- **Przegląd:** `/code-review` xhigh, trzy rundy: T6884–T6891 (tydzień z dniami, które zamyka „Zatwierdź”, kroki rutyny przy schowanych „Rutynach”), T6892–T6899 („nie da się odczytać” to nie „nie ma”,
  lista bloku nie traci kroków, których nie usuwasz). Każda poprawka ma test, który bez niej pada.
- **Testy:** lokalnie na drzewie scalonym z 1.75.0: typecheck, lint, build, 12 003 testy jednostkowe, okna, folderu i silnika (8 pominiętych jak dotąd), pełne E2E komputera (277)
  i telefonu (287) bez błędu; WebKit i Windows – CI. Prawdziwy iPhone: niesprawdzony.
  Pierwszy bieg CI zatrzymał test „Cofnij” po zniknięciu folderu (wolny komputer): prawdziwy błąd aplikacji, poprawiony z testem (T6901). Trzeci – test osi (T6903).
- **Czas:** ok. 10 h z przeglądami (szacunek 3–5 h), równolegle z paczkami 3–5; połowa to dwie rundy poprawek.
- **Uwagi na później:** „Usuń z szablonu” i lista „po bloku” w „Szablonach” nie oddają godziny blokom, które szły za usuniętym; krok „Czego nie używasz?” w kreatorze.
