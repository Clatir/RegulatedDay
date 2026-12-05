# Sesja B (noc 4→5.12.2026) – błąd „tego bloku już nie ma”

Stan pliku: **5.12 08:50 – 1.52.1 wydane** (PR #136, `main` b3dcec0d, wydanie `v1.52.1` 03:46) **i 1.52.2 wydane** (PR #138, `main` 66c88f7, wydanie `v1.52.2` 05:44 – drugi audyt, niżej). Dokumenty i poprawki dwóch testów (T5228, T5229) – PR #139, scalony 08:48 (`main` 15e5545, bez nowego wydania). Do potwierdzenia rano: D948, D949.
Dalsze dopiski – na górze sekcji „Dziennik”.

- Raport graficzny (makiety primary / secondary): https://claude.ai/artifact/39PE7FPBgF7nPh386tCPS5
- Gałąź: `claude/blok-nie-ma` · PR: https://github.com/Clatir/RegulatedDay/pull/136 · wersja: **1.52.1** (sesja A wydała 1.52.0 wcześniej; `main` z 1.52.0 jest scalony do tej gałęzi)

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
- Wiersz rytuału i dzień porannej listy: jedno kliknięcie naraz do końca zapisu i odświeżenia, drugie po cichu
  pomijane, bez zmiany wyglądu (D946); blokada trwa najwyżej 5 s (T5207 – D72: nic nie blokuje na stałe).
- Odmowy „nie ma już / już zamknięty” mają kod (`gone`, `itemGone`, `closed`, T5200): wiersza już nie ma – cisza,
  lista się odświeża (D947); dzień już zamknięty i pozycja wiersza „Bez odpowiedzi na »Dalej?«” już rozstrzygnięta –
  zwykły szary dymek (D942, D945).
- `confirmPast`: bloki już potwierdzone = sukces bez zapisu; okno robi `reloadData()` po zapisie, a przycisk czeka na
  odświeżenie (D943, T5204, T5205, T5209).
- Dwuklik: pytanie o wiersze bez wyboru przy „Zamknij dzień” i „Zapisz” edytora godziny („Pracowałem do …”) nie
  przyjmują kliknięcia przez 0,4 s od pokazania; po odświeżeniu listy przez 0,4 s pomijany jest klik w tym samym
  miejscu (8 px mysz, 24 px palec); drugie kliknięcie dwukliku systemu przepada także, gdy jest wolniejsze – najwyżej
  jedno (D944, T5206, T5215–T5218, T5221).
- `scripts/check-code.mjs`: wyrażenia regularne z lookbehind i flagą `v` są odrzucane w całym `src` (T5213) – kod
  wspólny z telefonem, Safari < 16.4 nie wczytałoby modułu.

## Tylko ślad w dzienniku
- Każdy czerwony dymek okna → `main.log`: „okno: czerwony dymek – <ekran>: <tekst>” (T5203); fragmenty w cudzysłowach
  i ścieżki zamaskowane („…”, `<ścieżka>`; T5208, T5210–T5212), dymki z nazwami bez cudzysłowów mają osobny tekst
  śladu (`tracedToast`, T5214). Ryzyko resztkowe: komunikat wyjątku z nazwą bez cudzysłowów i bez kształtu ścieżki.
- Każda odmowa działania dnia → `main.log`: „działanie dnia odrzucone: …” (same identyfikatory, T5201).
- Nie ruszane (inne drogi do „już nie ma”, bez potwierdzonego scenariusza): `BLOCK_GONE` paska pulpitu
  (`src/main/widget.ts:200` – pasek, nie okno), załączniki (`hub.ts:1114`), serie, sprawy, zapisy źródła kosztu.
  Jeśli błąd wróci tam, dziennik powie, na którym ekranie i z jakim tekstem.

## Drugi audyt (5.12 04:25) i paczka 1.52.2
Po wydaniu przeczytane jeszcze raz wszystkie odmowy okna tej klasy (drugie wywołanie tej samej akcji przed odświeżeniem widoku).
Cztery miejsca odtworzone testami i poprawione w paczce **1.52.2**:
- **„Sprawy” → rozwinięty wiersz → „Usuń”:** przycisk bez ochrony; dwuklik albo przytrzymany Enter → drugie wywołanie w kolejce nie
  znajdowało rekordu → czerwony, przypięty „Tej sprawy już nie ma.”. Teraz jedno usunięcie naraz, a sprawy już nie ma = cisza (D948, T5223).
- **Plan poranny, karta wczorajszego bloku „Skończyłem o planowanym końcu”:** zajętość `useBusy` schodziła po `reloadData()`, a karta
  (z modelu wczoraj) znikała dopiero z następnym odczytem dnia – klik w tej luce dawał czerwone „Nie zakończono: ten blok już się
  skończył”, a przy dwóch kartach mógł zakończyć następny blok. Teraz `useHeldBusy`: przyciski czekają na nowy odczyt dnia (≤ 5 s), po
  zniknięciu karty 0,4 s bez kliknięcia w tym samym miejscu; blok już zakończony – szary „Ten blok jest już zakończony.” (D949,
  T5224, T5225, T5227).
- **„Wstałeś później?” → „Zastosuj”:** ta sama luka – drugie kliknięcie cofało starty ponownie (czerwone „Nie cofnięto startu: … – tego
  działania nie ma już na liście”) i parkowało bloki drugi raz. Teraz trzyma do nowego odczytu dnia (D949, T5224).
- **Rytuał, „Zaznacz odcinek”:** dwuklik zapisywał od razu cały odpoczynek jako „nie był odpoczynkiem”; „Zapisz” ma `useSettled` (T5226).
- **Wykluczone:** „Skończyłem”, „Pauza”, „Zaparkuj”, „Start”, „Wznów” (odmowy szare), wszystkie dymki i linie „Cofnij” (jeden krok
  naraz), „Przenieś na…”, „Tydzień” (gest, zajętość z refa), serie, załączniki, wydarzenia całodniowe, kroki, pytania kolejki,
  wycofanie zmiany w Ustawieniach, „Usunięte” w Historii; koszt / długość / nazwa kafelka – czerwone tylko, gdy blok albo źródło
  usunęła inna akcja, nie powtórka tej samej.
- Dosłowne „Tego bloku już nie ma w planie.” istnieje tylko jako notka paska pulpitu (odhaczanie kroku z paska), nie dymek okna.

### Decyzje 1.52.2 – przyjęte bez pytania, do potwierdzenia
| Nr | Przyjęte (primary) | Alternatywa (secondary) |
|---|---|---|
| D948 | „Usuń” sprawy: drugie kliknięcie po cichu pomijane; sprawy już nie ma – cisza, lista się odświeża (za wyborem D946/D947) | szary dymek „Tej sprawy już nie ma – nic nie trzeba robić.” |
| D949 | karta wczorajszego bloku i „Zastosuj”: przyciski nieczynne do odświeżenia dnia (≤ 5 s), po zniknięciu karty 0,4 s bez kliknięcia w tym samym miejscu; blok już zakończony – szary „Ten blok jest już zakończony.” | cisza także wtedy, gdy blok zakończyło coś innego |

## Decyzje – rozstrzygnięte przez użytkownika 5.12 (w nocy)
| Nr | Stan | Co obowiązuje |
|---|---|---|
| D940 | zastąpiona przez **D946** (wybrany wariant cichy) | wiersz przyjmuje jedno kliknięcie naraz, bez przygaszenia – drugie po cichu pomijane |
| D941 | zastąpiona przez **D947** (wybrany wariant cichy) | wiersza już nie ma: cisza, lista tylko się odświeża; ślad w `main.log` |
| D942 | potwierdzona | szary dymek „Ten dzień jest już zamknięty.” + widok zamknięty |
| D943 | potwierdzona | już potwierdzone – cisza; inny powód – szary dymek „Tych bloków nie ma już do potwierdzenia – oś jest aktualna.” |
| D944 | potwierdzona | pytanie przy „Zamknij dzień” i „Zapisz” edytora godziny nie przyjmują kliknięcia przez 0,4 s; po odświeżeniu listy przez 0,4 s pomijany klik w tym samym miejscu |
| D945 | potwierdzona | pozycja wiersza już rozstrzygnięta: szary dymek „Ta pozycja jest już rozstrzygnięta – nic nie trzeba robić.” |

Techniczne: T5200–T5229 w `docs/decyzje-techniczne.md` (kody odmów, wiersz odmowy w dzienniku, strażnik kliknięć,
ślad czerwonego dymka, blokada do odświeżenia, `reloadData` w „Potwierdź minione”, okno 0,4 s, limit 5 s, maskowanie
cytatów i ścieżek, `oneLine`, reguła składni dla telefonu, `tracedToast`, okno od końca odczytu, seria kliknięć,
promień dla dotyku, `itemGone`, „Zapisz” godziny).

## Testy
- Po drugiej turze poprawek (commit `6f54f50`): typy bez uwag; testy jednostkowe 9093 zaliczone, 1 niezaliczony
  (`tests/unit/config.test.ts` – znany, niezwiązany: nie działa w kontenerze także bez zmian), 9 pominiętych; budowa
  i sprawdzenia kodu bez uwag; E2E 187 zaliczonych, 26 pominiętych (część pomija się sama blisko końca doby logicznej 04:00).
- Po trzeciej turze (commit `768a9db`): typy, budowa i sprawdzenia kodu bez uwag; jednostkowe 9099 zaliczonych, 1 niezaliczony (ten sam `config.test.ts`), 9 pominiętych;
  E2E 180 zaliczonych, 33 pominięte (więcej pominięć przez porę doby – blisko 04:00).
- Po scaleniu `main` z 1.52.0 i zmianie D946/D947 (commit `601159c`): typy, budowa i sprawdzenia kodu bez uwag; jednostkowe 9201 zaliczonych,
  1 niezaliczony (ten sam `config.test.ts`), 9 pominiętych; E2E 189 zaliczonych, 25 pominiętych. Testy sesji A przechodzą bez zmian w oczekiwaniach.
- Przegląd kodu xhigh: trzy rundy (D551). Runda 2 – 12 uwag (w tym wyrażenie regularne z lookbehind, które
  zatrzymałoby aplikację na telefonie z iOS 16.0–16.3); runda 3 – 2 ważne usterki w poprawkach z rundy 2 (zgubione
  kliknięcie na końcu odczytu, potwierdzenie odrzucające serię kliknięć bez końca) i 5 drobniejszych. Wszystkie
  poprawione z testami; ostatnią turę poprawek przeczytała sesja główna (czwartej rundy nie ma).
- Każda poprawka ma test, który bez niej nie przechodzi.
- CI: PR #136 – wszystkie zadania zielone (Linux Node 22/24/26, E2E, Windows: jednostkowe NTFS, instalator, scenariusze instalacji 1–4,
  aktualizacje, pomocnik C# 5, iPhone .ipa); scalony 5.12 03:43. Wydanie `v1.52.1`: przebieg CI na `main` zielony, opublikowane 5.12 03:46
  (`Regulated-Day-Setup.exe`, manifest, `Regulated-Day.ipa`, pliki ekranów telefonu, sumy SHA256).

- CI: PR #138 – wszystkie zadania zielone; scalony 5.12 05:40. Wydanie `v1.52.2`: przebieg CI na `main` zielony, opublikowane 5.12 05:44.
- Paczka 1.52.2: typy, budowa i sprawdzenia kodu bez uwag; jednostkowe 9217 zaliczonych, 1 niezaliczony (ten sam `config.test.ts`), 8 pominiętych;
  E2E 194 zaliczone, 20 pominiętych (przed ostatnią turą drobnych poprawek); po niej 194 zaliczone, 19 pominiętych i 1 niezaliczony – wyścig w teście „Ctrl+V na jutro”, obecny też na `main` (T5228, poprawiony). Przegląd kodu high: dwie rundy, bez błędów
  blokujących; runda 1 – 5 uwag (w tym: przy dwóch kartach wczorajszych bloków wolny dwuklik kończył też drugi blok), runda 2 – 4 drobne
  poprawki („Zostaw” też czeka na odczyt, brakujące testy) i 2 uwagi na później. Każda poprawka ma test, który bez niej nie przechodzi.

## Pliki wspólne z sesją A (uwaga przy scalaniu)
`src/renderer/features/ritual/RitualPanel.tsx` (funkcje `answer`, `close`, `timeEditor`, komponent `Act`, wiersz `row`,
pytanie `ritual-close-confirm`, `useRitual` – czwarty element), `UnclosedDays.tsx`, `src/renderer/store/ui.ts`
(`traceError`, `tracedToast`), `src/main/data/folder.ts` i `hub.ts` (kody odmów, `logValue`), `scripts/check-code.mjs`, `tests/fs/ritual.test.ts`, `docs/postep.md` (punkt 28; archiwum 1.43–1.47 →
`docs/archiwum/postep-1.43-1.47.md`), `docs/decyzje.md` (D940–D947), `docs/decyzje-techniczne.md` (T5200+),
`docs/specyfikacja.md` (akapit ekranów rytuału, wiersz „Dymki”), `docs/odbior.md`, `CHANGELOG.md`, `package.json`.
Paczka 1.52.2 dokłada: `src/renderer/lib/busy.ts` (`useHeldBusy`), nowy `src/renderer/lib/pressGuard.ts` (klocki strażnika przeniesione z
`answerGuard.ts`, który oddaje je dalej), `features/cases/CasesPage.tsx`, `store/cases.ts` (`removeCase`), `features/today/MorningPlan.tsx`
(`BehindQuestions`), `LateWakeCard.tsx`, `blockNow.tsx` (`endBlockAt`), `RitualPanel.tsx` (`stretchOpened`), `tests/e2e-mobile/density.spec.ts`.
Nowe pliki tylko sesji B: `src/renderer/features/ritual/answerGuard.ts`, `src/shared/errorToast.ts`, `src/shared/oneLine.ts`.
Uwaga dla sesji A: nowy przycisk, który staje w miejscu klikniętego (potwierdzenie, „Zapisz”), powinien użyć `useSettled`;
nowa akcja wiersza rytuału – `guard.run(row.id, …)`; wyrażenia regularne bez lookbehind (`npm run lint` to sprawdza).

## Uwagi na później
- (1.52.2) Strażnik „karta wskoczyła pod kursor” obejmuje tylko przyciski kart wczorajszych bloków; gdy znika ostatnia taka karta,
  pod kursor może wskoczyć inna karta planu porannego (pytanie o sesję, święto, serię) – wspólny strażnik wszystkich kart kroku
  planu to osobna, szersza zmiana.
- (1.52.2) Miejsce chronione po odświeżeniu to ostatnie naciśnięcie okna, nie naciśnięcie, które zaczęło akcję (klawisz wciśnięty w
  czasie czekania je kasuje) – tak samo w rytuale; do zmiany razem (`keyGuard.readEnded(miejsce)`).
- (1.52.2) „Nie” i „Zostaw bez zmian” karty „Wstałeś później?” nie mają `useBusy` (powtórny zapis tego samego `asked` nie daje dymka).
- (1.52.2) `.claude/rules/sprawy.md` jest przy limicie 20 KB – przy następnej zmianie trzeba go podzielić.
- Po D947 wiersz, którego już nie ma, znika po cichu, a pozycja wiersza (D945) dalej mówi szarym dymkiem – do rozważenia,
  czy D945 nie powinna pójść za D947.
- Enter na przycisku „Zamknij dzień” w pytaniu o wiersze bez wyboru w ciągu 0,4 s od pokazania jest pomijany (jak
  kliknięcie); Ctrl+Enter i Enter na wierszu działają od razu.
- `useWrites` sesji A i `answerGuard` sesji B nakładają się na ✓ wiersza i na zamknięcie dnia (podwójna ochrona,
  bez zakleszczenia) – zostawione oba; do uproszczenia przy okazji.
- Blokada kliknięć jest na cały wiersz / dzień; osobno na pozycję wiersza – dopiero gdy okaże się potrzebne.
- Inne miejsca z „już nie ma” (cofnięcia, pasek, serie, kroki, źródła kosztu i długości) nie mają kodu odmowy –
  czerwony dymek zostaje, ale trafia do dziennika; przerobić, gdy dziennik pokaże, że się zdarzają.
- `closeDay` z kodem `closed` nie woła `onClosed` (dzień był już zamknięty – zdarzenie poszło przy pierwszym zamknięciu).
- `package-lock.json` ma starszy numer wersji niż `package.json` (stan sprzed tej gałęzi).
- Edytor odcinka „nie był odpoczynkiem” (`ritual-rest-mark`: Od / Do i „Zapisz”) może mieć ten sam kłopot z dwuklikiem
  co „Pracowałem do …” – układ niesprawdzony; jeśli tak, wystarczy `useSettled` jak w T5221.
- `oneLine` nie usuwa znaków kierunku tekstu (U+202A–U+202E, U+2066–U+2069), które mogą wizualnie podrobić wiersz dziennika.
- Reguła flagi `v` w `check-code` jest heurystyczna: tekst wyglądający jak `/x/v` daje fałszywe trafienie (komunikat
  mówi, jak go rozdzielić), a `/*` w napisie może ukryć kawałek kodu przed sprawdzeniem.
- Czerwone dymki paska pulpitu i okienka „Do skrzynki” nie zostawiają śladu w `main.log` (ślad zbiera tylko okno główne).
- Maska śladu bywa szersza niż trzeba (apostrof po cyfrze, ścieżka w cytacie zabiera resztę tekstu) – świadomie po
  stronie bezpieczeństwa; ślad jest wtedy uboższy.

## Dziennik
- 5.12 08:50 – PR #139 scalony (07:47 UTC, `main` 15e5545) po zielonym pełnym CI; wcześniej dwa razy dołączany `main` z wydaniami sesji A (1.53.0, 1.53.1) i czekanie na jej PR z CI w toku (#140–#143). Bez nowego wydania (dokumenty i testy). Sesja A użyła numeru D950 – z zakresu tej sesji zostały użyte D940–D949.
- 5.12 07:40 – PR #139 (dokumenty, T5228): po scaleniu `main` z 1.53.0 zadanie „Windows – testy jednostkowe (NTFS)” padło na teście telefonu spoza zmiany (`tests/mobile/host.test.ts`, „jedno ponowienie”; to samo wcześniej na PR #141 sesji A). Przyczyna: test zależał od prawdziwego zegara 1,5 s (plan powiadomień po otwarciu) – odtworzona lokalnie opóźnieniem, test poprawiony (T5229), kod aplikacji bez zmian.
- 5.12 05:55 – wydanie `v1.52.2` opublikowane (05:44; instalator, manifest, `.ipa`, pliki telefonu, sumy), przebieg CI na `main` zielony; dokumenty i poprawka testu T5228 – osobny mały PR.
- 5.12 05:40 – CI PR #138 zielone (wszystkie zadania), PR scalony do `main` (66c88f7); czekam na wydanie `v1.52.2`.
- 5.12 05:30 – PR #138 (1.52.2) otwarty, CI w toku; lokalne E2E na końcowym kodzie: 194 zaliczone, 1 niezaliczony – wyścig w teście „Ctrl+V na jutro” (`end-copy.spec.ts`), obecny też na `main` (3 z 30 powtórek); test poprawiony (T5228, 40 z 40), wejdzie z dokumentami po wydaniu.
- 5.12 05:10 – PR #137 scalony (03:48 UTC); paczka 1.52.2: cztery miejsca odtworzone testami i poprawione, dwie rundy przeglądu high (bez błędów blokujących, uwagi w poprawce), E2E 194 zaliczone, 20 pominiętych.
- 5.12 04:30 – drugi audyt: jedna nowa droga potwierdzona („Usuń” sprawy), dwie możliwe; PR #137 (dokumenty) – CI padło na teście telefonu zależnym od pory (blok o 05:00 jeszcze nie miniony tuż po 04:00), test poprawiony (T5222).
- 5.12 04:05 – wydanie `v1.52.1` opublikowane (03:46), sprawdzone; wpis w `docs/postep.md` (punkt 28) i raport zaktualizowane.
- 5.12 03:45 – CI PR #136 zielone, PR scalony do `main` (b3dcec0d); czekam na wydanie `v1.52.1` z zadania Windows.
- 5.12 03:20 – `main` (1.52.0 i wpis sesji A o wydaniu) scalony do gałęzi, pełne testy zielone, PR #136 otwarty.
- 5.12 03:05 – D946/D947 w kodzie i testach (wiersz bez przygaszenia, „już nie ma” po cichu).
- 5.12 03:15 – użytkownik rozstrzygnął decyzje: D940 i D941 w wariancie cichym (→ D946, D947), D942–D945 potwierdzone; kod i testy w zmianie.
- 5.12 03:00 – końcowy pełny zestaw po rundzie 3 zielony (jednostkowe 9099 + znany `config.test.ts`, E2E 180 zaliczonych, 33 pominięte przez porę doby); `main` z 1.52.0 scalany do gałęzi, wersja zmieniona na 1.52.1.
- 5.12 02:45 – runda 3 przeglądu: 2 ważne i 5 drobnych uwag poprawionych z testami; końcowy pełny zestaw w toku.
- 5.12 01:35 – runda 2 przeglądu: 12 uwag u wykonawcy; raport zaktualizowany (D944, D945, stan testów).
- 5.12 00:55 – pierwsza tura poprawek po rundzie 1 przeglądu, pełne testy zielone (poza znanym `config.test.ts`).
- 5.12 00:05 – diagnoza gotowa, raport graficzny opublikowany (wersja robocza), poprawki u wykonawcy.
