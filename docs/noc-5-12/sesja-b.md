# Sesja B (noc 4→5.12.2026) – błąd „tego bloku już nie ma”

Stan pliku: **5.12 01:35** – poprawki po 2. rundzie przeglądu kodu w toku (plik jest uzupełniany do rana – ostatnia
zmiana na górze sekcji „Dziennik”).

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

## Co naprawione
- Wiersz rytuału i dzień porannej listy: jedno kliknięcie naraz, przygaszone do końca zapisu i odświeżenia (D940);
  blokada trwa najwyżej 5 s (T5207 – D72: nic nie blokuje na stałe).
- Odmowy „nie ma już / już zamknięty” mają kod (`gone`, `closed`, T5200); okno pokazuje je jako zwykły szary dymek
  (D941, D942), dla pozycji wiersza „Bez odpowiedzi na »Dalej?«” osobnym tekstem (D945).
- `confirmPast`: bloki już potwierdzone = sukces bez zapisu; okno robi `reloadData()` po zapisie, a przycisk czeka na
  odświeżenie (D943, T5204, T5205, T5209).
- Dwuklik „Zamknij dzień”: pytanie o wiersze bez wyboru nie przyjmuje kliknięcia przez 0,4 s; po odświeżeniu listy
  przez 0,4 s pomijany jest klik w tym samym miejscu (D944, T5206).

## Tylko ślad w dzienniku
- Każdy czerwony dymek okna → `main.log`: „okno: czerwony dymek – <ekran>: <tekst>” (T5203); nazwy w cudzysłowach
  i ścieżki zamaskowane („…”, `<ścieżka>`, T5208).
- Każda odmowa działania dnia → `main.log`: „działanie dnia odrzucone: …” (same identyfikatory, T5201).
- Nie ruszane (inne drogi do „już nie ma”, bez potwierdzonego scenariusza): `BLOCK_GONE` paska pulpitu
  (`src/main/widget.ts:200` – pasek, nie okno), załączniki (`hub.ts:1114`), serie, sprawy, zapisy źródła kosztu.
  Jeśli błąd wróci tam, dziennik powie, na którym ekranie i z jakim tekstem.

## Decyzje przyjęte bez pytania – do potwierdzenia rano
| Nr | Primary (przyjęte) | Secondary (alternatywa) |
|---|---|---|
| D940 | wiersz przygaszony i zablokowany do końca zapisu i odświeżenia | wiersz aktywny, drugie kliknięcie po cichu pomijane |
| D941 | szary dymek „Tego wiersza nie ma już na liście – nic nie trzeba robić.” | cisza, lista tylko się odświeża |
| D942 | szary dymek „Ten dzień jest już zamknięty.” + widok zamknięty | cisza, widok zamknięty |
| D943 | już potwierdzone – cisza; inny powód – szary dymek „Tych bloków nie ma już do potwierdzenia – oś jest aktualna.” | zawsze szary dymek |
| D944 | pytanie przy „Zamknij dzień” nie przyjmuje kliknięcia przez 0,4 s; po odświeżeniu listy przez 0,4 s pomijany klik w tym samym miejscu | „Wróć” w miejscu pierwszego przycisku, bez okna czasu |
| D945 | pozycja wiersza już rozstrzygnięta: szary dymek „Ta pozycja jest już rozstrzygnięta – nic nie trzeba robić.” | ten sam tekst co D941 |

Techniczne: T5200–T5209 w `docs/decyzje-techniczne.md` (kody odmów, wiersz odmowy w dzienniku, strażnik kliknięć,
ślad czerwonego dymka, blokada do odświeżenia, `reloadData` w „Potwierdź minione”, okno 0,4 s, limit 5 s, maskowanie,
stan „wysłane”); kolejne (T5210+) po drugiej turze poprawek.

## Testy
- Po pierwszej turze poprawek (commit `de4d3ac`): typy bez uwag; testy jednostkowe 9080 zaliczonych, 1 niezaliczony
  (`tests/unit/config.test.ts` – znany, niezwiązany: nie działa w kontenerze także bez zmian), 8 pominiętych; budowa
  i sprawdzenia kodu bez uwag; E2E 192 zaliczone, 21 pominiętych.
- Przegląd kodu xhigh: runda 1 i 2 za nami; runda 2 dała 12 uwag (w tym wyrażenie regularne z lookbehind, które
  zatrzymałoby aplikację na telefonie z iOS 16.0–16.3) – wszystkie w drugiej turze poprawek; potem runda 3 (ostatnia, D551).
- CI i wydanie: po otwarciu PR.

## Pliki wspólne z sesją A (uwaga przy scalaniu)
`src/renderer/features/ritual/RitualPanel.tsx` (funkcje `answer`, `close`, komponent `Act`, wiersz `row`, pytanie
`ritual-close-confirm`), `UnclosedDays.tsx`, `tests/fs/ritual.test.ts`, `docs/postep.md` (punkt 28; archiwum 1.43–1.47 →
`docs/archiwum/postep-1.43-1.47.md`), `docs/decyzje.md` (D940–D945), `docs/decyzje-techniczne.md` (T5200+),
`docs/specyfikacja.md` (akapit ekranów rytuału, wiersz „Dymki”), `docs/odbior.md`, `CHANGELOG.md`, `package.json`.
Nowe pliki tylko sesji B: `src/renderer/features/ritual/answerGuard.ts`, `src/shared/errorToast.ts`.

## Uwagi na później
- Blokada kliknięć jest na cały wiersz / dzień; osobno na pozycję wiersza – dopiero gdy okaże się potrzebne.
- Inne miejsca z „już nie ma” (cofnięcia, pasek, serie, kroki, źródła kosztu i długości) nie mają kodu odmowy –
  czerwony dymek zostaje, ale trafia do dziennika; przerobić, gdy dziennik pokaże, że się zdarzają.
- `closeDay` z kodem `closed` nie woła `onClosed` (dzień był już zamknięty – zdarzenie poszło przy pierwszym zamknięciu).
- `package-lock.json` ma starszy numer wersji niż `package.json` (stan sprzed tej gałęzi).

## Dziennik
- 5.12 01:35 – runda 2 przeglądu: 12 uwag u wykonawcy; raport zaktualizowany (D944, D945, stan testów).
- 5.12 00:55 – pierwsza tura poprawek po rundzie 1 przeglądu, pełne testy zielone (poza znanym `config.test.ts`).
- 5.12 00:05 – diagnoza gotowa, raport graficzny opublikowany (wersja robocza), poprawki u wykonawcy.
