# Sesja B (noc 4→5.12.2026) – błąd „tego bloku już nie ma”

Stan pliku: **wersja robocza z 5.12 00:05** (poprawki w toku; plik jest uzupełniany do rana – ostatnia zmiana na górze sekcji „Dziennik”).

- Raport graficzny (makiety primary / secondary): https://claude.ai/artifact/39PE7FPBgF7nPh386tCPS5
- Gałąź: `claude/blok-nie-ma` · PR: jeszcze nieotwarty · wersja: 1.51.1 (planowana; 1.52.1, jeśli sesja A wyda 1.52.0 wcześniej)

## Skrót
Czerwony dymek „… już nie ma” w prawym dolnym rogu to nie awaria danych. Okno pokazywało stan sprzed chwili, a drugie
kliknięcie w to samo (dwuklik, niecierpliwe powtórzenie, to samo zrobione na innym urządzeniu) trafiało w coś, co
pierwsze kliknięcie już załatwiło. Proces główny odmawiał tekstem, a okno robiło z niego przypięty czerwony błąd.

## Przyczyny (potwierdzone na kodzie 1.51.0)
1. **Wiersz rytuału, drugi raz.** `src/main/data/folder.ts:3296` („tego wiersza już nie ma”) →
   `RitualPanel.tsx:160`, `UnclosedDays.tsx:80`. Wiersz znika po własnej odpowiedzi: pominięty („Był / Odbył się”,
   „Zaparkuj”, „Nie było / Odwołany”), zakotwiczony do zaparkowanego, nieobecność, „z dala”, wyłączenie; odpowiedź na
   nieobecność („praca” / „wyszedłem”) zdejmuje też wiersze końca pracy i odpoczynku. Odmowę utrwalał test
   `tests/fs/ritual.test.ts:98`.
2. **„Zamknij dzień”, drugi raz** (albo dzień zamknięty na innym urządzeniu). `src/shared/engine/ritual.ts:426`
   („ten dzień jest już zamknięty”) → `RitualPanel.tsx:174`; to samo na porannej liście. Test `tests/fs/ritual.test.ts:104`.
3. **„Potwierdź minione wg planu” / „Odbył się wg planu”, drugi raz.** `folder.ts:3345` („tych bloków nie ma już do
   potwierdzenia”) → `ConfirmPast.tsx:53`. Okno po zapisie nie czytało dnia od nowa, więc dalej proponowało te same
   bloki (przycisk nad osią, panel bloku, menu kafelka). Słowa najbliższe zgłoszeniu.

Wykluczone: sam upływ czasu (także przejście przez 04:00) nie usuwa żadnego wiersza rytuału; lista i odpowiedź liczą
dzień z tego samego kontekstu; identyfikatory wierszy (`ritual:<dzień>:<rodzaj>:<klucz>`) są stałe między przeliczeniami.

## Co naprawione (w toku – wykonawca pisze test i poprawkę)
- Wiersz rytuału i dzień porannej listy: jedno kliknięcie naraz, przygaszone do końca zapisu i odświeżenia (D940).
- Odmowy „nie ma już / już zamknięty” mają kod (`gone`, `closed`), okno pokazuje je jako zwykły szary dymek (D941, D942).
- `confirmPast`: bloki już potwierdzone = sukces bez zapisu; okno robi `reloadData()` po zapisie (D943).

## Tylko ślad w dzienniku
- Każdy czerwony dymek okna → `main.log`: „okno: czerwony dymek – <ekran>: <tekst>”.
- Każda odmowa działania dnia → `main.log`: „działanie dnia odrzucone: …” (same identyfikatory).
- Nie ruszane (inne drogi do „już nie ma”, bez potwierdzonego scenariusza): `BLOCK_GONE` paska pulpitu
  (`src/main/widget.ts:200` – pasek, nie okno), załączniki (`hub.ts:1114`), serie, sprawy, zapisy źródła kosztu.

## Decyzje przyjęte bez pytania – do potwierdzenia rano
| Nr | Primary (przyjęte) | Secondary (alternatywa) |
|---|---|---|
| D940 | wiersz przygaszony i zablokowany do końca zapisu i odświeżenia | wiersz aktywny, drugie kliknięcie po cichu pomijane |
| D941 | szary dymek „Tego wiersza nie ma już na liście – nic nie trzeba robić.” | cisza, lista tylko się odświeża |
| D942 | szary dymek „Ten dzień jest już zamknięty.” + widok zamknięty | cisza, widok zamknięty |
| D943 | już potwierdzone – cisza; inny powód – szary dymek „Tych bloków nie ma już do potwierdzenia – oś jest aktualna.” | zawsze szary dymek |

Techniczne: T5200–T5299 (lista po zakończeniu poprawek).

## Testy
W toku. Wyniki pełnego zestawu, przeglądu kodu i CI zostaną dopisane.

## Pliki wspólne z sesją A (uwaga przy scalaniu)
`src/renderer/features/ritual/RitualPanel.tsx` (funkcje `answer`, `close`, komponent `Act`, wiersz `row`),
`UnclosedDays.tsx`, `tests/fs/ritual.test.ts`, `docs/postep.md` (punkt 28; archiwum 1.43–1.47 →
`docs/archiwum/postep-1.43-1.47.md`), `docs/decyzje.md` (D940–D943), `docs/odbior.md`, `CHANGELOG.md`, `package.json`.

## Uwagi na później
- (uzupełniane)

## Dziennik
- 5.12 00:05 – diagnoza gotowa, raport graficzny opublikowany (wersja robocza), poprawki u wykonawcy.
