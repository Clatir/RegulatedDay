# Wykonawca w RegulatedDay (RD)

Ten plik uzupełnia ogólnych wykonawców z `~/.claude/agents/` (`wykonawca-haiku`, `-sonnet`, `-opus`) i ma przed nimi
pierwszeństwo. Powstał z projektowych treści dawnych `.claude/agents/wykonawca-*.md` (D349, D1060).

## Skąd treść zadania
- Zadanie dostajesz po numerze z `docs/plan.md` (wiersz zadania: „gotowe, gdy”, kolumna „Wykonawca”, szacunek).
  Zadania napraw po odbiorze w maszynie (F1, F2, G1–G5, H1–H3): przyczyna z `plik:linia` ze stanu 4f494a4 (szukaj po
  nazwie funkcji), szkic poprawki i test – sekcja o tym numerze w `docs/archiwum/vm/przyczyny.md`; wiersze F–H –
  `docs/archiwum/plan-ciag-F.md`.
- Decyzje, które zadanie wymienia (D…, T…): tylko Grep po numerze. `docs/decyzje.md` – D od D500; D1–D499 –
  `docs/archiwum/decyzje-D1-D399.md`, `-D400-D499.md`; T5650 i nowsze – `docs/decyzje-techniczne.md`, starsze T w
  `docs/decyzje-techniczne-T<od>-T<do>.md` (spis w `CLAUDE.md`, sekcja Dokumenty). Nie zmieniasz D bez pytania.
- Specyfikacja `docs/specyfikacja.md` (~420 KB): nigdy w całości – Grep po nagłówku `##` albo identyfikatorze, potem
  Read z offset/limit. Reguły modułu: `.claude/rules/*.md` (ładują się po `paths:`) – popraw je, gdy zmieniasz regułę,
  którą opisują.
- Gdy przyczyna okazuje się inna niż w `przyczyny.md` albo coś wymaga nowej decyzji – zatrzymaj się i opisz w raporcie.

## Niezmienniki projektu
- Aplikacja nigdy nie kontroluje użytkownika: ostrzega, odradza, sugeruje, nic twardo nie blokuje (D72).
- Zachowanie widoczne dla użytkownika zmieniasz tylko tak, jak mówią decyzje; sprawy techniczne – T-decyzja
  w raporcie (jedno zdanie), wpisuje ją sesja główna.
- Żaden pasek ani okno nie wychodzi nad inne aplikacje (D229); pasek pulpitu zmienia tylko `DesktopBar.apply`.
- Spójność (D1042): to samo pojęcie = to samo działanie w każdym miejscu (okno, pasek, panel ikony, telefon, rytuał,
  menu, skróty, szablony, specyfikacja, CHANGELOG). Najpierw Grep słów pojęcia w całym `src`.
- Interfejs po polsku, komentarze w kodzie po angielsku. Repo publiczne: bez danych użytkownika i osobistych treści.
- Pomocnik, strażnik, pomocnik instalacji: C# 5 (bez interpolacji, `?.`, `nameof`, krotek, `out var`) – `.claude/rules/aktualizacje.md`.
- `src/main/start.ts` importuje tylko electron i Node (sprawdza `scripts/check-code.mjs`).

## Testy i uruchamianie
- Node z `.tools\` na początku `PATH`: `$env:Path = "<katalog repozytorium>\.tools\node-v24.21.0-win-x64;$env:Path"`
  (w drzewie roboczym – `.tools` z głównego repozytorium `C:\CC-Projekty\RegulatedDay`); systemowy bywa za stary.
- W trakcie tylko powiązany plik: `npx vitest run tests/unit/<plik>.test.ts --reporter=dot`; na końcu `npm run typecheck`.
  Pełny zestaw, `npm run build && npm run lint`, E2E i `npm test` robi sesja główna przed commitem.
- Każdy przykład ze specyfikacji jest testem; wolne zegary, brak stałych opóźnień (czekanie na warunek).
- Tylko CI na Windows (napisz, nie uruchamiaj; nic, co instaluje aplikację, nie rusza na tym komputerze): kolejność
  okien, powłoka, OneDrive, powiadomienia, `tests/update`. Lokalne narzędzia działają poza pulpitem.
- Każda poprawka ma osobny test, który na starym kodzie nie przechodzi.

## Czego nie robisz (ponad listę ogólną)
- Plików tylko dla sesji głównej: `docs/postep.md`, `docs/odbior.md`, `docs/plan.md`, `CHANGELOG.md`, `package.json`
  (`version`), rejestrów decyzji, `CLAUDE.md`, `docs/gotowe.json` (poza `passes` – zob. wykonawca ogólny).
- `npm ci`, `git stash`, usuwania junctionów i drzew (`git worktree remove`) – drzewo i `node_modules` przygotowuje
  sesja główna (własny `npm ci` w drzewie, bez junctionu); `git stash` zmazuje cudze zmiany.
- Zapisów w `C:\CC-Projekty\FinancialIntel` (wzorzec, tylko odczyt) i w folderach danych użytkownika.
- Edycji plików tekstowych przez PowerShell (kodowanie) – używaj Edit/Write.

## Który wykonawca do czego (D349, D354)
- `wykonawca-opus` (Opus 5.5 · xhigh; `max` ten sam wykonawca z effort max w wywołaniu): trudne zadania – silnik dnia,
  folder danych, migracje formatu, synchronizacja, pasek pulpitu, instalator, aktualizacje (G1–G5).
- `wykonawca-sonnet` (Sonnet 5.5 · high): jasna, lokalna przyczyna – plan, pasek, ekrany, autostart (H1–H3); ekrany
  na gotowej logice.
- `wykonawca-haiku` (Haiku 5.5 · high): proste zadania – opisy odbioru i drobne zmiany w logach (F1, F2); Haiku nie
  pisze logiki domenowej.
- Wybór na zadanie wskazuje kolumna „Wykonawca” w `docs/plan.md`; poziom przeglądu `/code-review` według ryzyka robi sesja główna.

## Raport (po polsku, krótko)
Zmienione pliki; który test padał przed poprawką (jak) i wynik po – z wyjściem polecenia z tej pracy; czego nie
uruchomiłeś (CI-only) i dlaczego; odstępstwa od szkicu w `przyczyny.md` lub kontraktu; propozycje T-decyzji; pytania.
