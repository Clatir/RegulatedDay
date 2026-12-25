# Paczka 1.72.0 – wpis z `docs/postep.md` (przeniesiony 25.12.2026)

Wydana 24.12.2026 20:35 UTC (PR #192, merge d309e0b, CI zielone z Windows po poprawce T6573).

## Paczka 1.72.0 – „Mniej klikania 2”, poranek (24.12; gałąź `claude/project-thread-q9e91g`)
- **Zakres:** D1108–D1113: plan poranny jako jedna lista z jednym „Zatwierdź” i jednym „Cofnij”, „Zatwierdź” z paska, wczoraj zamykane z porankiem, przełącznik samego
  check-inu, linia jutra w rytuale, „Wstałem teraz”. Dwa strumienie, każdy krok z niezależnym sprawdzeniem i poprawkami przed scaleniem.
- **Decyzje:** T6490–T6573, D1139–D1148 „do przejrzenia” (wyżej, 2–11). `RULES_VERSION` 32 (przyjęty check-in), format danych addytywny.
- **Przegląd:** `/code-review` xhigh: 2 ważne (T6570, T6571), poprawione z testem, który bez poprawki pada; druga runda na poprawkach – bez uwag.
- **Testy:** `npm test` na połączonym drzewie 11 090 (8 pominiętych; jeden opis testu poprawiony po T6507), typecheck, build, lint, check-context – ok; pełne E2E komputera i telefonu, WebKit i Windows – CI (lokalny przebieg – opis PR).
- **Czas:** ok. 7 h (szacunek 5–8 h), równolegle z paczkami 3–5.
- **Uwagi na później:** pierwsze policzenie listy na pasku przy folderze z trzech lat i zajętym komputerze trwa 6–8 s; „Przesuń resztę dnia” (D1082) używa węższej reguły `untouched`
  niż „Wstałem teraz”; `sprawy.md`, `telefon-ekrany.md`, `widget.md`, `telefon.md` i `zmiany-grupowe.md` tuż przy 20 KB – przed następną zmianą podzielić.
- **W toku równolegle (gałęzie lokalne kontenera, bez pusha):** 1.73.0 (D1114–D1119), 1.74.0 (D1120–D1124 – napisane), 1.75.0 (D1125, D1128 – napisane; D1127 po 1.73.0).
