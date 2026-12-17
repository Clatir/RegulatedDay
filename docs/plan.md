# Plan – do zrobienia

Tylko praca, która została (D317); zakończone etapy → `docs/archiwum/plan-E0-E8.md`, pełna tabela etapów – specyfikacja
„Plan budowy”. Model: główna sesja **Opus 5.5 · high** (D351); w planie napraw kod piszą wykonawcy (agenty globalne `~/.claude/agents/` + `.claude/wykonawca.md`)
według kolumny „Wykonawca” (D349).

- **Rodzaj:** **Interfejs** – ekran na gotowej logice; **Logika** – bez widocznych zmian; **Całość** – logika, interfejs,
  okna i komunikacja procesów.
- **Szacunek** – czas pracy Claude'a do opublikowanego wydania, z testami, CI i wydaniem; poprawki po `/code-review`
  i po odbiorze mają osobne wiersze. Podstawa (27.10): część logiki 1 300–1 800 linii – 1 h 15 – 2 h do scalenia
  i ok. 30 min do wydania; zmiana paska z oknami (0.10.0) – 2 h 10 + 40 min, dwie rundy CI; najmniejsze wydanie
  (0.10.1) – 1,5 h. Faktyczny czas każdej pozycji – wpis w `docs/postep.md`.
- **Ciągi** (D317): pozycje jednego ciągu idą bez pauzy do „dalej”; każdy PR kończy się jak zwykle (testy,
  `/code-review`, commit, `docs/postep.md`, `docs/odbior.md`). Poprawki z odbioru wchodzą między PR-y bieżącego ciągu.

## 1.67.0 i 1.68.0 – „Mniej klikania” (D1068–D1081, raport `docs/przeglad-klikania/raport.html`, wybór użytkownika 17.12)

Tryb autonomiczny (użytkownik: „bez pytań, wg rekomendacji i domniemania mojej woli”). Zadania równolegle we własnych drzewach (T6090), koordynator
(Opus 5.5 · high) sprawdza, `/code-review` według kolumny „Przegląd”, scala do `claude/blissful-johnson-yepj6h`; paczka – jeden PR z pełnym CI i wydanie.
Spójność (D1042): każde zadanie zmienia wszystkie miejsca pojęcia (okno, pasek pulpitu, panel ikony, pasek okna, telefon, rytuał, menu, skróty, specyfikacja).

| Zadanie | Decyzje | Co | Wykonawca | Przegląd | Szacunek | Gotowe, gdy |
|---|---|---|---|---|---|---|
| P1 Check-in i plan poranny (1.67.0) | D1068, D1069, D1076 | Wiersz „Czuję się jak zwykle · Zapisz · Coś jest inaczej ▸” w karcie check-inu; linia paska „Jak się czujesz? · jak zwykle · pytania ▸” z zapisem bez okna i „Cofnij” 10 s; „Zatwierdź” planu porannego mówi i zapisuje „bez zmian” na resztę kart z „Cofnij” | `wykonawca-opus` | xhigh | 4–6 h | unit linii paska (krótka noc – bez „jak zwykle”; zapis = osiem „nie”; „Cofnij”), web karty check-inu i „Zatwierdź”, E2E PC: check-in z paska bez okna |
| P2 Pasek: sygnały, „Jak poszło?”, „mniej pytań” (1.67.0) | D1070, D1071, D1072 | Sygnały na górze „⋯”, „Ocena puli ▸”; „Jak poszło?” tylko dla kategorii uczących się; „mniej pytań” bez „Jak poszło?”, „Przerwa?”, „Po rozmowach…” i drugiego „Dalej?” | `wykonawca-opus` | xhigh | 4–6 h | unit `feltAsk` (próg 3 kliknięte, odchylenie), widoku paska w „mniej pytań”, web „⋯”, E2E paska |
| P3 Hurtem (1.67.0) | D1073, D1074, D1075 | „Zatwierdź wszystkie (N)” / „Zatwierdź pozostałe (M)” w przeglądzie kalibracji; „Wszystkie jak zapisano (N)” w niezamkniętych dniach; „Wszystkie odbyły się wg planu (N)” w rytuale | `wykonawca-sonnet` | xhigh (folder danych, rytuał) | 3–4 h | web trzech kart, unit zapisu hurtem z „Cofnij”, E2E rytuału |
| P4 Reszta aplikacji (1.68.0) | D1077–D1080 | Nowy blok z ostatnią podkategorią; zakres serii raz na panel; Del bez pytania dla jednego bloku; pole „zrobione” w wierszu sprawy na PC | `wykonawca-sonnet` | high | 3–5 h | web i E2E PC każdego punktu |
| P5 Ctrl K (1.68.0, po P1) | D1081 | Działania w palecie na bloku trwającym albo zaznaczonym | `wykonawca-sonnet` | high | 2–3 h | unit listy działań palety, E2E: „Skończyłem: X” z Ctrl K |

## 1.64.0 – „Zaparkuj” jak parking (D1040) i samoczynny start / koniec bloku (D1041, D1043–D1047)

Dwa strumienie równolegle, każdy we własnym drzewie od `claude/1.64` (ręcznie, T1986; własne `npm ci`, bez junction); koordynator
(ta sesja, Opus 5.5 · high) sprawdza, `/code-review` xhigh (silnik dnia), scala do `claude/1.64`, jeden PR z pełnym CI, wydanie 1.64.0.
`RULES_VERSION` 30 – jeden numer dla paczki (podnosi S1, S2 używa tego samego). Spójność (D1042): każdy strumień wymienia i zmienia
wszystkie miejsca pojęcia – okno, pasek pulpitu, panel ikony, telefon, menu bloku i grupowe, rytuał, „Tydzień”, Szablony, serie,
skróty, specyfikacja, CHANGELOG. T: koordynator T5934–T5939, S1 T5940–T5989, S2 T5990–T6039.

| Zadanie | Decyzje | Co | Wykonawca | Przegląd | Szacunek | Gotowe, gdy |
|---|---|---|---|---|---|---|
| S1 Zaparkuj | D1040, D1046 (długo zaparkowany), D1047 | Jedno „Zaparkuj” dla niezaczętego i zaczętego (zaczęty: reszta minut, nie koniec – stare logi z `block.end rule park` zostają końcem); lista „Zaparkowane” przy osi: przeciągnięcie na oś, „Zacznij” (zaczęty biegnie dalej jako ten sam blok), „Przenieś na…”, „Odwołaj”; o 04:00 przejście na jutrzejszą listę (licznik przeniesień; trzeci raz – „Odwołać?”); rytuał – wiersz każdego zaparkowanego „Jutro · Inny dzień · Nie będzie” zamiast „Zostaw”; „Zaparkuj” biegnącego bloku na pasku pulpitu i w panelu ikony; telefon; „Tydzień” – „Zaparkowane: N” z przeciąganiem na dzień; „Koniec pracy” – dopisek „przez Koniec pracy” | `wykonawca-opus` (silnik) + `wykonawca-sonnet` (ekrany) | xhigh | 6–9 h | unit silnika (zaparkuj → zacznij ten sam blok, minuty i koszt jednym blokiem; przejście o 04:00 z licznikiem; prognoza bez zaparkowanego; stare logi), rytuał, web listy i Tygodnia, E2E PC i telefonu: zaparkuj biegnący → lista → „Zacznij” biegnie dalej |
| S2 Sam się zaczyna / kończy | D1041, D1043–D1046 | Pola kategorii i bloku „Zaczyna się sam” / „Kończy się sam” (blok: dziedziczy z kategorii albo własne; start włącza koniec); domyślne jak dziś; reguły `auto.ts` dla elastycznego (start o godzinie – przy zajętym przodzie w tle, D1045; koniec o planowanym końcu) i dla stałego bez samoczynnego końca (pytania „Dalej?”); „Cofnij” samoczynnego końca → pytania „Dalej?” (D1044, poprawia błąd z 13.12); zapowiedź 5 min przed startem „Zacznie się sam o … · Nie zaczynaj” na pasku i kaflu (D1046); Ustawienia → Kategorie, panel bloku (dzień, Szablony, serie), telefon | `wykonawca-opus` (silnik) + `wykonawca-sonnet` (ekrany) | xhigh | 6–9 h | unit silnika (każda kombinacja pól × stały/elastyczny/sesja/grupa; „Cofnij” końca → „Dalej?”, nigdy do północy; „Nie zaczynaj”), web ustawień i panelu, E2E PC: blok elastyczny z „Zaczyna się sam” zaczyna się i kończy sam, zapowiedź na pasku |

## Po 1.62.0 – bloki równoległe na telefonie (D1029)

| Zadanie | Decyzje | Co | Wykonawca | Przegląd | Szacunek | Gotowe, gdy |
|---|---|---|---|---|---|---|
| R1 | D1022, D1029 | Przytrzymanie wiersza arkusza otwartego z paska „Teraz” („+K w tle”) – menu bloku jak w arkuszu z osi (T5626) | `wykonawca-sonnet` | high | 1–2 h | unit + E2E telefonu: przytrzymanie wiersza arkusza z paska otwiera menu tego bloku; dotknięcie dalej panel |

## Poprawki z przeglądu intuicyjności (D951–D961, raport `docs/przeglad-intuicyjnosci/raport.md`)

Kolejność D955: **A i B równolegle** (dwie sesje, każda we własnym drzewie od `origin/main`, własne `npm ci`), potem C → E → D → F → G → H.
Każda paczka to jedno wydanie (D413; numer w kolejności scalenia, od 1.54.0); zadania paczki – wykonawca bez commitów, koordynator
(Opus 5.5 · high) sprawdza, `/code-review` według kolumny „Przegląd”, jeden PR z pełnym CI (Linux, Windows, iOS). Opisy zadań, pliki
i rysunki „przed → po” – rozdziały 2–5 raportu; T od T5240 (A), T5280 (B), T5320 (C), T5360 (D), T5400 (E), T5440 (F), T5480 (G), T5520 (H).

| Paczka | Decyzje | Co | Wykonawca | Przegląd | Szacunek | Gotowe, gdy |
|---|---|---|---|---|---|---|
| A. Belka i klawiatura | D951, D954, D962 | ZP-1 belka: sześć równych pozycji, „+ Dodaj” bez koła; ZP-2 wtyczka klawiatury Capacitor – arkusz „+”, szkic, notatki nad klawiaturą (nowy plik z AltStore); UX-TEL-8 belka pod „Szukaj” | `wykonawca-sonnet` | high | 2,5–3,5 h | E2E telefonu: środki pozycji belki równo (±1 px), pole z kursorem nad klawiaturą (udawana wysokość klawiatury); CI `ios` buduje plik z wtyczką |
| B. Oś i blok równoległy | D952, D953, D963 | ZP-3 dotknięcie osi telefonu „+ Blok 17:15” (dwa dotknięcia); „Dodaj blok równolegle” w menu bloku i „⋯” panelu; kolumna godzin „+ Blok” (zajęta godzina → blok od dotkniętej godziny obok, z własnym startem w grupie – D963, nowa reguła silnika); ZP-4.4 + UX-TEL-1 stopka i „⋯” panelu bloku; UX-WSP-6 menu bloku | `wykonawca-opus` | xhigh | 4–6 h | unit grupy równoległej (D492, limit N, start wewnątrz bloku – D963); E2E PC i telefonu: przewinięcie nie tworzy szkicu, goły klik PC dalej nic (D496), kolumna godzin na zajętej godzinie daje blok obok |
| C. „Cofnij” i dymki | D959 | UX-WSP-2 jedna reguła „Cofnij”, UX-TEL-6 jeden dymek, UX-WSP-5 błąd pola tylko pod polem | `wykonawca-sonnet` | high | 1,5–2 h | E2E: błędne pole bez dymka w rogu (PC, telefon) |
| E. Telefon: miejsce (po B) | D956–D958, D973 | ZP-4.1 „Dziś” (pusty „całodn.” schowany, całodniowe z „⋯” dnia; niskie kafelki bez liczb kosztu), ZP-4.2 zwarty wiersz sprawy bez szacunku, ZP-4.3 „Tydzień · 3 dni”; kafelki osi telefonu „nazwa najpierw” i pas tła dla bloków w tle (D973; w „Przed etapem” – kilka bloków w tle naraz: paski obok siebie czy jeden z liczbą) | `wykonawca-sonnet` | high | 3–4 h | pomiary z raportu: oś „Dziś” ≥ 11 h, „Sprawy” ≥ 7 wierszy, nagłówek „Tygodnia” ≤ 80 px; E2E telefonu: nazwa 30-min bloku z makiety bez wielokropka, blok z przodu grupy na całą szerokość osi |
| D. Pasek pulpitu i „Do Skrzynki” | D960, D961 | UX-PC-10 podpowiedzi i uchwyt, UX-PC-11 „Kończę pracę na dziś” w „⋯”, UX-PC-12–13, UX-PC-14 + UX-WSP-1 jedna nazwa „Do Skrzynki” | `wykonawca-opus` | xhigh | 2–3 h | E2E paska: wiersz bez „Koniec pracy”, „⋯” z „Kończę pracę na dziś”; brak „Szybki wpis” w tekstach |
| F. Telefon: reszta miejsca (po A) | – (pytania w „Przed etapem”) | ZP-4.5 Kalendarz, Więcej, check-in, rytuał, pasek „Teraz”; UX-TEL-7 „Zaplanuj” jako arkusz; UX-TEL-4 | `wykonawca-sonnet` | high | 2–3 h | pomiary z raportu, E2E telefonu zielone |
| G. Słowa i objaśnienia (po C) | – (pytania w „Przed etapem”) | UX-WSP-3, UX-PC-3, UX-PC-8/9, UX-TEL-16–19 | `wykonawca-haiku` | medium–high | 1,5–2 h | testy tekstów, E2E zielone |
| H. Dostępność i wąskie okno (po D) | – (pytania w „Przed etapem”) | UX-TEL-12–15 (tekst 130 %, pola dotyku, czytnik, kontrast), UX-PC-7, UX-PC-16–17 | `wykonawca-sonnet` | high | 2–3 h | E2E telefonu przy tekście 130 %, kontrast ≥ 4,5:1 |

## Paczka 1.49.0 – odchudzony telefon (D898–D900), potem 1.50.0 (D901)

Gałąź paczki `claude/1.49-telefon` (drzewo `.claude/worktrees/w149`); zadania A i B równolegle, każde we własnym drzewie
(`w149a`, `w149b`, od `origin/main`, własne `npm ci`), wykonawca bez commitów; koordynator (Opus 5.5 · high) sprawdza,
`/code-review` high, commituje i scala do paczki A → B; jeden PR z pełnym CI (Linux, Windows, iOS). Zaraz po scaleniu 1.49.0 – 1.50.0 (D901).

| Zadanie | Decyzje | Co | Wykonawca | T | Szacunek | Gotowe, gdy |
|---|---|---|---|---|---|---|
| 1.49-A | D898, D900 | Góra i uchwyty: ikona ⌃/⌄ z kropką w wierszu daty zamiast wierszy uchwytu, linia synchronizacji w wierszu paska „Teraz” (40 px), wiersz daty 40 px, dolne menu 56 px z kreską na krawędzi, schowane – okrągły przycisk w rogu, tryb skupienia (dwukrotne dotknięcie) | `wykonawca-opus` | T4900–T4929 | 1,5–2 h | `tests/mobile/shell-nav.test.ts`, E2E telefonu zielone; gesty przesunięcia jak dziś; strefy dotyku nie nachodzą na wskaźnik Home (T4498) |
| 1.49-B | D898, D899 | Gęstość: widoczny rozmiar przycisków 28–32 px przy polu dotyku 44 pt (`::after`), wiersze treści „Dziś”, kafelki, oś 44 px/h (PPM telefonu), pas pul 34 px; ustawienie „Gęstość” (Gęsta/Zwykła) | `wykonawca-sonnet` | T4930–T4959 | 1,5–2 h | testy telefonu zielone, PC bez zmian (testy web), „Zwykła” = wymiary 1.48.0 |
| 1.50 | D901 | Wzór gęstości na Tydzień, Sprawy, Więcej, ustawienia telefonu i resztę ekranów | do ustalenia po 1.49.0 | T4960– | 2–3 h | E2E telefonu zielone, PC bez zmian |

## Ciąg telefonu – RD na iPhone'a (D800–D813, T4000–T4003)

Gałąź `claude/telefon` (drzewo `.claude/worktrees/wtel`); każde zadanie we własnym drzewie `claude/telefon-<x>`, wykonawca bez commitów,
koordynator (Opus 5.5 · high) sprawdza, commituje i scala do `claude/telefon`; jeden PR i jedno wydanie PC + telefon na końcu (D802).
Wzorzec: FI `src/mobile/` @ adfd8dd (T4000). Przegląd: xhigh – synchronizacja, lustro, prowadzenie, host; high – ekrany.

| Zadanie | Decyzje | Co | Wykonawca | T | Gotowe, gdy |
|---|---|---|---|---|---|
| TEL1 | D805, D809, D810 | PC rozumie telefon: `device` w obecności, `decideLeader`/`minuteGate`/`soundComputer` z telefonem (prowadzi tylko bez PC), lista komputerów, telefon nie jest obecnością „przy komputerze”, ostrzeżenie o starszej wersji | `wykonawca-opus` | T4010–T4059 | unit/fs zielone, test dwóch urządzeń PC + telefon |
| TEL2 | D804, D811 | Lustro (VFS + IndexedDB), aliasy Node, synchronizacja Graph (delta, `If-Match`, kopia `-IPHONE-`), logowanie PKCE, `DataFolder` na lustrze, projekt Vitest `mobile` z udawanym OneDrive | `wykonawca-opus` | T4060–T4129 | testy `mobile` zielone, `DataFolder.open`+`check` na lustrze |
| TEL7a | D800, D801 | Szkielet Capacitor 8 (`ios/`, `capacitor.config.json`), `vite.mobile.config.mts`, `tsconfig.mobile.json`, Playwright telefonu, zadanie CI `ios` na macOS (`.ipa` bez podpisu, WebKit) | `wykonawca-sonnet` | T4130–T4159 | CI `ios` buduje `.ipa` |
| TEL3 | D805, D806, D812 | `PhoneHost` implementuje `window.rd` (hub w WebView), prowadzenie na pierwszym planie, terminy → powiadomienia lokalne, ekran połączenia (Azure, wybór folderu) | `wykonawca-opus` | T4160–T4199 | E2E telefonu: połączenie, Dziś z danymi z udawanego OneDrive |
| TEL4 | D802 | Ekrany: Dziś, timer, pytania, akcje dnia, szybki wpis, prośby, sprawy – układ telefonu (`CompactContext`, dolne menu) | `wykonawca-sonnet` | T4200–T4249 | E2E telefonu w WebKit |
| TEL5 | D802, D812 | Ekrany: tydzień, miesiąc, szablony, serie, rutyny, energia, kroki, gra, ustawienia, załączniki (aparat), „Ostatnio usunięte” | `wykonawca-sonnet` | T4250–T4299 | E2E telefonu |
| TEL6 | D802 | Gesty: przeciąganie i rozciąganie bloków, zaznaczanie grupowe (przytrzymanie), cofanie | `wykonawca-opus` | T4300–T4339 | E2E dotyku |
| TEL7b | D801, D807 | Wydanie: `ios-release` (`.ipa`, `altstore.json`), `docs/iphone.md` (AltStore, Azure), lista odbioru na telefonie | `wykonawca-sonnet` | T4340–T4359 | wydanie z `.ipa` |

**Naprawy po gruntownym przeglądzie** (`docs/przeglad-telefonu-wyniki.md`, scalony do `claude/telefon`; P-1…P-46,
testy, które dziś padają – `docs/przeglad-telefonu-testy/`; odpowiedzi użytkownika 3.12 – w raporcie). Trzy sesje
równolegle, każda na gałęzi od najnowszego `claude/telefon` we własnym drzewie (bez junction, własne `npm ci`);
scalanie do `claude/telefon` po kolei 1 → 2 → 3, każda kolejna najpierw łączy `claude/telefon` do siebie.

| Zadanie | Co | Wykonawca | T | Szacunek | Gotowe, gdy |
|---|---|---|---|---|---|
| TELN1 | S+V: P-3, P-1, P-2, P-10, P-9, P-7, P-8 + P-34 + P-46, P-12 + P-13, P-14, P-15, P-18, P-17, P-16, P-19, P-11 (kolejność z raportu) | `wykonawca-opus`; `/code-review` xhigh | T4400–T4439 | 16–22 h | testy z kolumny „Test” raportu (pliki według id recenzenta; zarys → nowy test) w `tests/` zielone, `npm test` + `typecheck`, `/code-review` ≤ 3 rundy, scalone |
| TELN2 | H+A+P: P-4, P-20, P-38, P-37, P-5, P-21 + P-45; P-36, P-35 – po odpowiedzi na ich pytania („Pozostałe pytania” w raporcie) | `wykonawca-opus` (P-35, P-36, P-45 – `-sonnet`); xhigh host/powiadomienia, high reszta | T4440–T4459 | 7–10 h | jak TELN1 |
| TELN3 | U+X+R+T+D: najpierw P-44 (instrukcja AltStore; u użytkownika licznik jest – nie pilne), P-43, części techniczne; potem P-6, P-22…P-28, P-33 (odpowiedzi 3.12); P-29…P-32, P-39…P-42 – po odpowiedzi na ich pytania | `wykonawca-sonnet` (P-6, P-30 – `-opus`); high, xhigh dla P-6 | T4460–T4489 | 12–18 h | jak TELN1 + E2E telefonu (Chromium i WebKit) zmienionych ekranów |
| TELN4 | D883: w „Dziś” chowanie paneli (telefon i PC) według `docs/dzis-chowanie-paneli.md` – po TELN1–TELN3, przed wydaniem 1.48.0 | `wykonawca-opus` (logika i gesty), `-sonnet` (wygląd); `/code-review` xhigh (okno PC, pasek) | T4490–T4499 + nowy blok | 6–10 h | jak TELN3 + E2E PC i telefonu |

Rezerwacja T (3.12 19:00, koordynator): TELN3 grupa 3 (gałąź `claude/telefon-n3b`, drzewo `wn4`, scalana do `claude/telefon-n3`) – T4600–T4639; poprawki po przeglądach TELN1–TELN3 ponad ich zakresy – T4640–T4689; TELN4 – T4490–T4499, dalej T4690–T4699.

Przed TELN1–TELN3: koordynator scalania – kroki 1–4 z raportu („Podział napraw”: scalić `claude/przeglad-telefonu` do
`claude/telefon` po zgodzie użytkownika, 16 odpowiedzi jako D i rezerwacja T raz, podział `docs/decyzje-techniczne.md`,
archiwum `docs/postep.md`). Sprawdzenie na prawdziwym OneDrive (kroki 1–8) – zrobione 3.12 skryptem (wyniki w raporcie);
na iPhonie zostają kroki 9–10 (U-2, H-5). T4390–T4399 – koordynator scalania; T4490–T4499 – zapas; UPD1–UPD2 (D833) – od T4500.

## Paczka po 1.48.0 – aktualizacja telefonu bez AltServera (D833)

Po wydaniu 1.48.0 (źródło AltStore działa od niego). Jedna sesja; T od T4500 (rezerwacja przy T4000).

| Zadanie | Decyzje | Co | Wykonawca | T | Gotowe, gdy |
|---|---|---|---|---|---|
| UPD1 | D833 | CI: paczka `public/` jako zip + podpis Ed25519 (klucz prywatny w sekrecie GitHub) i manifest (wersja, minimalna wersja natywna, skrót) w wydaniu; klucz publiczny wbudowany w `.ipa` | `wykonawca-opus` | – | wydanie ma paczkę, podpis i manifest; test weryfikacji |
| UPD2 | D833 | Telefon: sprawdzenie manifestu przy starcie/powrocie, pobranie, weryfikacja podpisu i skrótu, zapis w danych aplikacji, przełączenie ścieżki serwera Capacitor przy następnym starcie; brak `RD_PHONE_BOOT_OK` po starcie → powrót do poprzedniej; natywna wersja za stara → tylko informacja „zaktualizuj w AltStore” | `wykonawca-opus` | – | testy unit (podpis, wybór paczki, powrót), E2E na symulatorze w CI; `/code-review` xhigh |

## Paczka 1.45.0 – konfigurator kosztów (D722–D734)

Gałąź `claude/konfigurator-kosztow` (drzewo `.claude/worktrees/wkoszt`); PR dopiero, gdy `v1.44.0` jest Latest (inna sesja kończy PR #121). Kontrakt typów
(`shared/engine/costWizard.ts`, `features/costWizard/costWizardSave.ts`) napisał koordynator (T3480); wykonawcy równolegle, bez commitów. Przegląd: xhigh – zapis
i szkic w `rd.json`, high – ekrany. Przed CI lokalny instalator `1.45.0-koszty.1` do Pobranych. 1.46.0 (D734) – po wydaniu 1.45.0.

| Zadanie | Decyzje | Co | Wykonawca | T | Gotowe, gdy |
|---|---|---|---|---|---|
| K1 | D722–D732 | Czysty plan `costWizard.ts` (pozycje, pochodzenie, skala i słowa, szkic, podsumowanie, drabinka) i zapis `costWizardSave.ts` (pola `costWizard.*` w `rd.json`, jeden zapis, „Cofnij”) | `wykonawca-opus` | T3487–T3519 | testy unit/web/fs zielone, typecheck |
| K2 | D726–D733 | Ekrany według makiet (Wzorce, lista z suwakami ×4, Podsumowanie z drabinką), oś `axis.ts`, przyciski w „Kategorie”, Ctrl K, szukaj, E2E | `wykonawca-sonnet` | T3520–T3549 | testy web/E2E zielone, typecheck, build, lint |

## Paczka 1.39.0 – uwagi użytkownika 30.11 (D666–D672)

Gałąź `claude/1.39.0`; każde zadanie we własnym drzewie i gałęzi `claude/1.39-<x>`, wykonawca bez commitów, koordynator (Opus 5.5 · high) sprawdza,
commituje, scala do `claude/1.39.0`, przegląd `/code-review` xhigh (silnik dnia, pasek), jeden PR z pełnym CI (D413). Decyzje techniczne wykonawcy
podają w raporcie (zakres numerów niżej), wpisuje je koordynator.

| Zadanie | Decyzje | Co | Wykonawca | T | Gotowe, gdy |
|---|---|---|---|---|---|
| A | D666, D668, D669, D670 | „Skończyłem: <nazwa>” – pasek (`engineView` `buttons.finished`, `Bar.tsx`, `widget.ts` `finished`/`endingName`, `timer.ts` `finish` z jawnym blokiem), panel bloku (`TodayPage` akcje, przez `widgetAction` – „Cofnij” w pasku), menu kafelka (`groupMenu.ts`); przypomnienie po 15 min przekroczenia (cicho; przy otwartym „Dalej?” bez dublowania); „Odbył się wg planu” dla minionego niezaczętego bloku dziś (też tło, bez modułu energii) w panelu i menu – `happenedDrafts`, `confirmPast`, „Cofnij” | `wykonawca-opus` | T3173–T3199 | testy unit/web zielone, typecheck, build, lint |
| B | D667, D671 | Regeneracja przy komputerze kończy się sama o planowanym końcu (`auto.ts` pętla biegnących, wzór `DECOMPRESS_RULE`, `nextDeadline`, `autoText`, decyzja o `RULES_VERSION`); treść prośby: `blockName.ts` „Prośba: <osoba> – <początek notatki>”, lista próśb w `BlockEditor` | `wykonawca-opus` | T3200–T3219 | jak wyżej |
| C | D672 | „Przesuń resztę dnia o X” sztywno: `shiftRest.ts` `later()` – każdy elastyczny reszty o X od miejsca na osi, bez własnej godziny – dostaje godzinę, nakładanie na stały dozwolone z ostrzeżeniem (`RestOver`, `groupActions.ts`); „wcześniej” sztywno z granicą teraz/04:00 albo bez zmian (uzasadnić) | `wykonawca-opus` | T3220–T3239 | jak wyżej + test scenariusza użytkownika |

## Paczka 1.40.0 – jedna energia dziś (D688–D691) i koszt całości (D695, D696)

Śledztwo 30.11 (raport w `docs/postep.md`, poz. 16): dziś energia liczy się dwoma modelami – „energia dnia” (`computeEnergy` bez `assumePlan`: pasek pulpitu `folder.ts` `widgetModel`, `engineView.ts` `reserveLines`, ostrzeżenie `energy.ts` ~940, N3 `regenHere.ts`, N22 `dayActions.ts`, „Ułóż” `energyOrder.ts`) i „rysunek” (`drawnEnergy`/`assumePlan`, D641/D665: pasy `EnergyLanes.tsx`, obwódka `reserveCause.ts`, `week.ts`, N19, D529); trzy progi rezerwy (`energy.ts:908,947` ≤, `reserveCause.ts:85`/`energyCurve.ts` <, `EnergyLanes.tsx:63` wygładzone <); różny zakres (do pory snu vs cała doba); obwódka na bloku z przodu (T2562). Testy odtworzenia – gałąź `claude/1.40-energia` (`tests/unit/engine/energy-two-models.test.ts`, padają).

| Zadanie | Decyzje | Co | Wykonawca | Gotowe, gdy |
|---|---|---|---|---|
| E1 | D688 | jedno źródło „energii dziś od teraz” z `assumePlan` dla ostrzeżenia, N3, N22, „Ułóż”, ich „X → Y”, koloru i linii rezerwy paska pulpitu; zejścia, nagrody, gra, oceny, zamrażanie, statystyki z faktów; spec. :2403 (D641) i `energy-supposed.test.ts` | `wykonawca-opus` | testy `energy-two-models` zielone, unit/web, typecheck, build, lint |
| E2 | D689, D690 | jeden predykat progu (≤, dokładna wartość) w `energyCurve.ts` dla 5 miejsc; ostrzeżenie i obwódka od teraz do końca osi | `wykonawca-opus` | jak wyżej |
| R1 | D667, D686, D687, D692, D693 | samoczynny koniec regeneracji przy komputerze – nowy mechanizm (w 1.39.0 wyłączony przełącznikiem `REGEN_AUTO_END`): koniec pisze komputer z wejściem użytkownika / pasek wie, czy prowadzący może pisać; bez końca wstecz po uśpieniu, bez 15 min ciszy paska, linia „Skończono · Cofnij” mierzona od zapisu; najpierw pytania do użytkownika (raporty rund 1–8 w `docs/decyzje-techniczne.md` T3200–T3249) | `wykonawca-opus` | testy `regen-desk-end` z włączonym przełącznikiem zielone + nowe przypadki rundy 8 |
| E3 | D691 | obwódka na bloku o największym koszcie puli w minucie zejścia (z przodu albo w tle), zastępuje T2562; N3 w podpowiedzi z tego samego modelu | `wykonawca-opus` | jak wyżej |
| K1 | D695, D696 | koszt bloku = koszt całości (nie na godzinę): rozkład równo przez blok, schodek przy wcześniejszym końcu, „Koszt bloku” w trakcie (oddaje różnicę), pełny koszt w tle, luka 0, bez −2 przełączeń, bez `SUM_CAP`, bufor z kosztu całości; dni minione po staremu (wersja reguł); teksty „na godzinę” wszędzie; inwentarz Fable 30.11 (diagnoza: pas = silnik, rozbieżność z jednostki) | `wykonawca-opus` | test „suma kafelków = spadek” na przykładzie 1.12 zielony, unit/web, typecheck, build, lint |

Następna paczka: „Zakończ o…” – koniec bloku z godziną wcześniejszą niż teraz (D669); prognoza „obok stałego” (D676, odłożona D683) – najpierw pytania o timer przy starcie stałego, energię i rozsuwanie (D367, D373, D488, D587), szkic `docs/archiwum/1.39/d676-forecast.patch`.

Do 1.39.0 doszły w trakcie (30.11): A – D673–D675, D680–D682, D685, linia paska D667; C – D677, D678, D684; B – D679.

## Paczka 1.41.0 – „Zaplanuj…” z mini-„Dziś” (D694)

Uwaga użytkownika 30.11 (druga sesja, gdy 1.39.0 czekała na CI); makiety: artefakt „Zaplanuj – podgląd dnia”. Gałąź `claude/1.41-zaplanuj`
(drzewo `E:\CC-Projekty\RD-141a`, od `claude/1.39.0` 6c0307c6 – przed PR przenieść na `main` po 1.39.0 i 1.40.0). Numer D694 sprawdzić przy scaleniu
(sesja 1.40.0 może dopisać własne D).

| Zadanie | Decyzje | Co | Wykonawca | Gotowe, gdy |
|---|---|---|---|---|
| Z1 | D694 | zapis „obok” sprawy: `casePlan` / `planCase` / `planCases` z celem `alongside` (reguła `parallelDrop`: `join` / `full` – po grupie, `same`), podgląd `planningOf` / `planningOfGroup` tą samą drogą (oś = zapis); cel zaczęty – obok od teraz, bez startu; nie bufor ani blok miniony; grupa spraw do `parallelMax`, reszta po grupie | `wykonawca-opus` | unit/web: zapis = podgląd dla jednej sprawy i grupy (join, full, zaczęty, same), typecheck |
| Z2 | D694 | mini-„Dziś” zamiast `PlanAxis` pod polami (pionowo, ok. 3 h wokół „od”, przewijane; pasy grup jak `tileLanes`; cień, przesunięte, stare miejsca, miejsca D659, linia „teraz”); klik w lukę – godzina; klik w blok – menu „Godzina tutaj · Równolegle z „…”” (`ContextMenu`, klawiatura); `PlanForm` i `PlanGroupDialog` | `wykonawca-sonnet` | web `cases-plan-axis` przepisane na mini-„Dziś”, E2E `cases.spec.ts` (klik w blok → „Równolegle” → zapis w grupie), pełne testy, lint |

## Ciąg N – zakończony z wydaniem 1.38.0 (D569–D639)

Zrobione – 1.38.0 (N1–N24, 24.–29.11.2026); szczegóły w `CHANGELOG.md` i `docs/odbior.md` (punkty N1…N24 do odbioru), stan strumieni – `docs/ciag-n/<X>.md`. Niezrobione, poza ciągiem: N25 – import kalendarza (pozycja 25 analizy).

## Ciąg UX – poprawki użytkowe po przeglądzie 1.33.0 (D561)

Przegląd 20.11 (ustalenia z dowodami, plik:linia – `docs/przeglad-ux-20.11.md`, litery A–G niżej to jego pozycje);
21.11 użytkownik: wdrożyć wszystkie poprawki, paczki z jednym CI na końcu (D562, zamiast wydania po paczce – D413). 19 zadań
w 8 paczkach – paczka to etap pracy i brama pytań, nie wydanie: zadanie – testy lokalne i `/code-review`, scalenie do gałęzi ciągu
gałęzi ciągu `claude/ciag-ux` bez CI; po paczce wpis w `docs/postep.md` i wypchnięcie gałęzi (bez PR). Na końcu ciągu `version` 1.34.0 raz, jedna
sekcja `CHANGELOG.md`, jeden PR z pełnym CI (Linux i Windows), wydanie. Testy tylko w CI na Windows (kolejność okien, pasek,
powiadomienia – paczki 4 i 5) dają wynik dopiero wtedy: szacunek ma na to rundę poprawek po CI (2–4 h). Gdy `main` zmieni się w
trakcie – `git merge origin/main` do gałęzi ciągu. Start ciągu po „dalej”; potem paczki idą po kolei jako ciąg (D317), z bramą pytań przed każdą: zachowanie widoczne dla
użytkownika tylko po odpowiedzi (pytania P1–P29 niżej, klikalne, rekomendacja pierwsza; **wszystkie odpowiedziane 21.11 – D563–D565**, rekomendacje poza P19: odliczanie mm:ss zostaje); ⚙ – przywrócenie zachowania ze
specyfikacji albo poprawka techniczna, rozstrzygam sam (T1977 i dalej). Po każdej paczce punkty `UX<n>.<k>` w `docs/odbior.md` (wersja 1.34.0).
K (przegląd kalibracji) wchodzi między paczki, gdy aplikacja go zaproponuje. Każda poprawka ma test, który na 1.33.0 pada;
„do sprawdzenia” w przeglądzie – najpierw test, który potwierdza błąd.

| # | Zadanie | Rodzaj | Wykonawca · przegląd | Szacunek | Pytania | Gotowe, gdy |
| --- | --- | --- | --- | --- | --- | --- |
| **Paczka 1 – naprawy bez pytań** | | | | **6–8 h** | | |
| UX1 | ⚙ „Dziś” i okna: A2 (początek po przełączeniu „o godzinie” z prognozy osi, jak `forecastEnd`), A3 (menu „⋯” – `useOutsidePointer`, `useEscapeLayer`, strzałki i Enter), A6 (skróty „Przenieś na…” od dziś, z datą w podpisie), D9 (jedna szerokość panelu bocznego i panelu bloku), F5 („Enter – <słowo przycisku>” w oknie usuwania, `aria-label`/`title` „Zgadza się” przy ✓ w rytuale) | Interfejs | `wykonawca-sonnet` · high | 2–3 h | – | blok „po bloku” o 15:20 po „o godzinie” stoi o 15:20; menu „⋯” zamyka Esc i klik obok; „jutro” w „Przenieś na…” przy oglądanym przyszłym dniu = jutro od dziś; oś nie zmienia szerokości przy otwarciu bloku; testy web |
| UX2 | ⚙ Duplikaty i szkice: A5 (`useBusy` przy „+ Szablon”, „+ Rutyna”; Ctrl+N pomija `e.repeat` – jedna poprawka w `useNewShortcut`), A4 (najpierw E2E potwierdzające; okienko „Tygodnia” tknięte zapisuje się przy `navigate`/`openPick`/`openDay` jak klik obok, nietknięte znika – konwencja „Szkice”), F7 cz. 1 (identyczny dymek nie dubluje się, odświeża czas) | Interfejs | `wykonawca-sonnet` · high | 2–3 h | – | przytrzymany Ctrl+N i dwuklik „+ Szablon” dają jeden rekord; okienko z wpisaną nazwą po Ctrl 1 – blok zapisany; dwa takie same błędy – jeden dymek; E2E |
| UX3 | ⚙ Drogi z komunikatów i Ctrl K: A9 (przycisk „Historia” przy uszkodzonym pliku → historia rekordu; baner kopii → sekcja „Dane”; „Otwórz kreator” przy folderze niewybranym), A10 (sekcje „Plan dnia”, „Kalendarze”, polecenie „Nowe zadanie”), A11 (`scroll-margin` pod paskiem „od jutra”), A8 (martwe 🔇 usunięte z widoku i paska) | Interfejs | `wykonawca-sonnet` · high | 2 h | – | każdy z trzech komunikatów ma przycisk, który prowadzi na miejsce; Ctrl K „kalendarze” i „plan dnia” znajduje sekcję, nagłówek nie jest zasłonięty; testy `search-*`, web |
| **Paczka 2 – nic nie ginie, wszystko się cofa** | | | | **8–11 h** | | |
| UX4 | Rytuał: B1 („Cofnij” po „Zamknij dzień” – ten sam `undoClose` i dymek co rano), B8 (Enter zapisuje, Esc anuluje w polach czasu – `dayTime`), F3 i F4 cz. 1 (wielka litera przycisków rytuału, jedno słowo zatwierdzenia granicy rano i wieczorem) | Interfejs | `wykonawca-sonnet` · high | 2–3 h | P1 | „Zamknij dzień” z rytuału – dymek „Zamknięto … · Cofnij”, „Cofnij” przywraca dzień do niezamkniętych (do zamrożenia); Enter w polu godziny zapisuje; testy web i E2E rytuału |
| UX5 | Cofnięcia w Kalendarzu i Szablonach: B2 (typ jednego dnia – dymek „Cofnij” przez `undoDayEdits`), B3 (klik w pustą oś Szablonu według P2), A7 (ostrzeżenie o dwóch szablonach na ten sam typ i dzień tygodnia w edytorze i znak „nieużywany” na liście – D72, bez blokady; „+ Szablon” przy istniejącym domyślnym nie stawia od razu poniedziałku, który się z nim zderza – według P3) | Interfejs | `wykonawca-sonnet` · high | 3–4 h | P2, P3 | jeden dzień zmieniony na „Wolne” – „Cofnij” przywraca typ i zajęcia zjazdu; klik w oś Szablonu ma „Cofnij” albo szkic; dwa szablony na pn – ostrzeżenie z nazwą wygrywającego; nowy szablon nie zaczyna od dnia już zajętego; E2E `zjazdy`/`template-apply` |
| UX6 | Pamięć i szkice: B5 („Pomiń” check-inu, odpowiedzi check-inu i „Pomiń” niezamkniętych dni na dzień w `useUi`), B4 (karta całodniowa przy kliknięciu obok – według P4), B6 (szkic reguły serii i powtarzania sprawy – według P5) | Interfejs | `wykonawca-sonnet` · high | 3–4 h | P4, P5 | wpisane odpowiedzi check-inu po „Sprawy” i powrocie zostają; karta z wpisanym tytułem nie gubi go; zmiana wyboru przy niezapisanej regule serii nie gubi jej po cichu; testy web |
| **Paczka 3 – orientacja w dniu i widokach** | | | | **11–14 h** | | |
| UX7 | Oś i „teraz”: D1 (przewinięcie osi „Dziś”, „Tygodnia” i „3 dni” według P6 przy otwarciu i powrocie), D5 (jeden napis, gdy granica i maksimum to ta sama godzina; „+N” miesiąca według P7) | Interfejs | `wykonawca-sonnet` · high | 3–4 h | P6, P7 | dziś o 23:18 „teraz” widać bez przewijania; „propozycja · maksimum 19:00” jednym napisem; komórka z samymi sesjami mówi, co kryje „+N”; E2E `screens`, `week` |
| UX8 | Pamięć widoku i klawisze: D2 (tydzień, środek „3 dni” i miesiąc w `useUi` na czas sesji, „← Tydzień” / „← Kalendarz” w „Dziś” otwartym stamtąd), D6 (klawisze poprzedni / następny okres i „dziś” według P8 na „Dziś”, „Tygodniu”, „3 dniach”, Kalendarzu, strzałki w Agendzie, jedna reguła przycisku „dziś”, pusty dzień Agendy z akcją; Ctrl+N w „Tygodniu”, „3 dniach” i Kalendarzu według P9), lista skrótów uzupełniona | Interfejs | `wykonawca-sonnet` · high | 4–5 h | P8, P9 | następny tydzień → blok → „← Tydzień” wraca na następny tydzień; klawisze zmieniają okres na każdym widoku i są na liście skrótów; Ctrl+N w „Tygodniu” otwiera okienko; E2E `week` |
| UX9 | „Dziś” lżej: D4 (panel nowego bloku – nagłówek „Nowy blok” i linia „Zapisze się, gdy opuścisz panel · Esc – odrzuć”), D3 (ostrzeżenia dnia widoczne przy otwartym panelu bloku; układ nad osią według P10), D8 („Zakończ rutynę (3 z 5)”, „Zatwierdź” w nagłówku planu porannego), D7 (jednostka i zakres kosztu w legendzie i okienku, podpowiedzi przy „Dzień w liczbach”), D10 (podpowiedź gestów w „Tygodniu” i okienku nowego bloku; Esc w notatce według P11) | Interfejs | `wykonawca-sonnet` · high | 4–5 h | P10, P11 | blok przekraczający budżet zmieniony w panelu – ostrzeżenie widać od razu; nowy blok opisany jako szkic; zatwierdzenie planu bez przewijania karty; testy web, E2E `screens` |
| **Paczka 4 – role pasek · panel · okno** | | | | **7–10 h** | | |
| UX10 | Role powierzchni: C2 (widoczny przycisk okna głównego na pasku pulpitu według P12), C1 (panel ikony jako „pilot” – makieta dwóch wariantów, P13; „+” paska według P15), C7 cz. 1 (jedna nazwa „Otwórz okno główne” w menu ikony, panelu i pasku), pojedynczy klik według P14, C8 (dwuklik w przycisk panelu nie wykonuje akcji dwa razy; rozwinięcie zwinięte przy otwarciu panelu) | Całość | `wykonawca-opus` · xhigh | 4–6 h | P12–P15 | jednym kliknięciem z paska pulpitu otwiera się okno główne; panel różni się od paska nagłówkiem i stopką z „Otwórz okno główne · Pasek pulpitu · Zakończ”; dwuklik w „Dalej” w panelu – jedno „Dalej”; E2E `smoke`, `bar-windows` (Windows CI) |
| UX11 | Stan „pasek schowany” (C3 i otwarte pytanie z 1.32): linia „Pasek pulpitu schowany · Pokaż pasek” w panelu i Ustawieniach, Ustawienia pokazują stan schowany, włączenie i wybór miejsca w Ustawieniach według P16, pozycja „Pasek pulpitu” z ptaszkiem w menu ikony zawsze (także wyłączony w Ustawieniach i po nieudanym położeniu) | Całość | `wykonawca-opus` · xhigh | 3–4 h | P16 | pasek schowany „×” – panel i Ustawienia to mówią i jednym kliknięciem go pokazują; menu ikony zawsze ma pozycję paska; testy `bar-close`, E2E `smoke` (Windows CI) |
| **Paczka 5 – wiersz paska i martwe ustawienia** | | | | **9–13 h** | | |
| UX12 | Wiersz przycisków paska: zrzut na Windows przy 100 % i 125 % (C4), rzadsze akcje do „⋯” według P17 (makieta), C5 (przy pytaniu „Dalej?” bez powtórzonych przycisków), C6 („Dalej: <nazwa>”, „Potwierdź · Anuluj”, podpowiedź Shift+× rysowana w pasku, „+” z podpisem, uchwyt ⠿ widoczny przygaszony według P17), B7 (linia „<akcja> · Cofnij” po ręcznych końcach i check-inie z paska według P18), C7 cz. 2 (odliczanie według P19, słowa końca i trwającej prośby według P20) | Całość | `wykonawca-opus` · xhigh | 5–7 h | P17–P20 | wiersz bloku pracy mieści się w jednym wierszu przy 100 %; „Dalej?” bez dubli; „Skończyłem” z paska ma „Cofnij” przez 10 s; E2E `bar-windows`, unit `widget`, zrzut w CI |
| UX13 | A1: ⚙ „Tolerancja trafności” czytana przez grę (`GAME_RULES.accuracy.pct` → ustawienie dnia) i Statystyki (tekst z ustawienia); przypomnienia planu porannego i rytuału według P21 (zbudowane według specyfikacji – „Zakres 1.0” → „Plan poranny” i wiersz „Przypomnienia” w tabeli ustawień rozdziału „Dane, komputery i ustawienia”; powiadomienie Windows poza ciszą nocną i sesją – albo pola usunięte z Ustawień) | Całość | `wykonawca-opus` · xhigh | 4–6 h | P21 | tolerancja 25 % zmienia ocenę „Trafne szacowanie” od daty ustawienia (przykład w teście silnika gry); Statystyki piszą 25 %; przypomnienia – testy prowadzącego i powiadomień albo brak pól |
| **Paczka 6 – Ustawienia i pojęcia** | | | | **11–15 h** | | |
| UX14 | Ustawienia: E1 (spis sekcji z kotwicami i grupy według P22; kopie zapasowe w jednym miejscu), E2 (znacznik „od razu” przy polach i sekcjach bez daty, pasek „od jutra” tylko nad datowanymi, lista zaplanowanych zmian „co → od kiedy” z „Wycofaj”), E6 (duplikaty „Wersja”, „Folder danych”, tolerancja w swojej sekcji, pola paska spójnie przy wyłączonym pasku), pole „Szukaj w ustawieniach” i Ctrl K po etykietach pól z przewinięciem do pola | Całość | `wykonawca-sonnet` (strona) + `wykonawca-opus` („Wycofaj” zaplanowanej zmiany – zapis ustawień z datą) · xhigh | 6–8 h | P22 | każda sekcja osiągalna jednym kliknięciem ze spisu; „rezerwa” w Ctrl K i polu szukania przewija do pola; zaplanowana zmiana pokazuje pole i wartość, „Wycofaj” przywraca stan sprzed niej; testy `settings-*`, E2E `screens` |
| UX15 | Pojęcia i pierwsze kroki: E3 (podpowiedź przy każdym polu bez opisu; okno „Jak to działa” – pule G·E·B·C, rezerwa, granica, maksimum, pula projektów, twardy koniec, nuty, dzień ochronny, „bez danych”; dostępne z Ctrl K i „?” przy pojęciach), E5 (lista skrótów według P23, uzupełniona), E4 („Zakończ z domyślnymi” według P23, podsumowanie z linkami do kroków, niekołowy opis maksimum, te same słowa co Ustawienia), E8 (nota w Pokoju; lista „pierwszego dnia” po kreatorze) | Interfejs | `wykonawca-sonnet` · high | 5–7 h | P23 | żadne pole Ustawień bez opisu (test listy pól); „Jak to działa” znajduje Ctrl K; kreator z domyślnymi kończy się w 2 krokach; E2E `wizard` |
| **Paczka 7 – spójność, Sprawy, Historia** | | | | **11–14 h** | | |
| UX16 | Słownictwo i formaty: F1 (format daty według P24, każde pole daty przyjmuje „.”, „-”, „/”, 8 cyfr i „3.01”; jeden zestaw skrótów dni; jeden format w Historii i Pokoju), F2 („x z y” według P24), F4 cz. 2 (słowa według P24 – „Prośba” / „Sprawa”, zapis skrótów, „Zaplanuj…” na stronie Spraw), F6 (jeden `DaysDialog` także w „Skopiuj ten dzień do…”), F9 (pusty stan „Serie” z podpowiedzią „Powtarzaj”, „Rutyna używana w…”, jedno zdanie szablon / seria / rutyna w pustych stanach) | Interfejs | `wykonawca-sonnet` · high | 4–5 h | P24 | test formatów: jedna funkcja daty i dnia tygodnia w każdym miejscu; „3.01” działa w oknie dni; kopia dnia ma pola Od/Do; testy `format`, web |
| UX17 | Sprawy i zaznaczanie: F8 (wiersz sprawy według P25, Macierz – klik otwiera wiersz w Listach, fokus, strzałki, prawy przycisk „Priorytet ▸”; „Pokaż wszystkie” w filtrze kalendarzy z liczbą ukrytych; Del przy jednym bloku zaznaczonym w „Tygodniu” – test, potem poprawka) | Interfejs | `wykonawca-sonnet` · high | 4–5 h | P25 | sprawa w wierszu zajmuje jeden wiersz; Macierz obsługiwana klawiaturą; filtr czyści jeden przycisk; E2E `cases`, `calendars` |
| UX18 | Historia i dymki: E7 (przycisk „Historia” w panelu bloku, sprawy, szablonu i rutyny → historia tego rekordu; filtr z licznikami i szukanie w Historii – `FilterBar`), F7 cz. 2 (dymki błędów według P26) | Interfejs | `wykonawca-sonnet` · high | 3–4 h | P26 | z panelu bloku jednym kliknięciem do jego historii; filtr Historii pokazuje „x z y”; błąd zostaje do zamknięcia albo czasu z P26; E2E `screens` |
| **Paczka 8 – pomysły zmieniające decyzje** (każda pozycja może odpaść po P27–P29) | | | | **4–6 h** | | |
| UX19 | G: panel Spraw przy „Tygodniu” (P27, zmienia D384), „Zastosuj szablon ▸” w menu dni Kalendarza i „Tygodnia”, szybkie wybory w oknie dni, cele zwijane (P28), Ctrl+Z = ostatnie widoczne „Cofnij” w oknie głównym (P29) – każda pozycja tylko po „tak” | Interfejs | `wykonawca-sonnet` · high | 4–6 h | P27–P29 | sprawę z panelu przy „Tygodniu” przeciągasz na kolumnę dnia; szablon na zaznaczone dni z menu; Ctrl+Z cofa ostatnią zmianę z linią „Cofnij”; E2E `week`, `group-select` |

*Razem ciąg UX: 66–90 h (19 zadań w 8 paczkach, jedno CI i jedno wydanie 1.34.0 na końcu – w tym runda poprawek po CI 2–4 h); paczki 4 i 5 z odbiorem na Windows (pasek).*

**Pytania (klikalne przed paczką; rekomendacja pierwsza):**

| P | Zadanie | Pytanie | Rekomendacja |
| --- | --- | --- | --- |
| P1 | UX4 | „Cofnij” po „Zamknij dzień” z rytuału (rozszerza D468)? | tak – ten sam dymek 10 s co rano |
| P2 | UX5 | Klik w pustą oś Szablonu | zostaje zapis od razu + dymek „Dodano · Cofnij” (inne: szkic jak „Dziś”; jak „Dziś” – klik nic) |
| P3 | UX5 | Dwa szablony na ten sam dzień | ostrzeżenie w edytorze + „nieużywany” na liście; „+ Szablon” zaczyna bez dni tygodnia (typ „zwykły” jako drugi szablon do wyboru dni), nie od zajętego poniedziałku |
| P4 | UX6 | Karta całodniowa – klik obok z wpisanym tytułem (zmienia D405) | zapis, gdy tytuł niepusty; pusty – zamknięcie bez zapisu |
| P5 | UX6 | Niezapisana reguła serii / powtarzania przy zmianie wyboru | okno „Zapisz zmianę serii? · Zapisz · Odrzuć” (inne: zapis sam) |
| P6 | UX7 | Gdzie staje oś po otwarciu | dziś – „teraz” na 1/3 wysokości; inne dni – godzina przed pobudką |
| P7 | UX7 | „+N” w komórce miesiąca | podpis „+2 sesje” / „+1 blok” (inne: pasek sesji) |
| P8 | UX8 | Klawisze okresu | PgUp / PgDn i Home (inne: Alt+← / Alt+→ i Alt+Home) |
| P9 | UX8 | Ctrl+N w „Tygodniu” i Kalendarzu | okienko nowego bloku dziś (albo w pierwszym widocznym dniu od dziś) o najbliższej wolnej godzinie |
| P10 | UX9 | Układ nad osią „Dziś” | karty rutyn do panelu bocznego, legenda energii zwinięta pod „?”, ostrzeżenia tylko w panelu bocznym (i w panelu bloku) |
| P11 | UX9 | Esc w notatce | zostaje „Esc – cofnij zmiany” (konwencja) + napis w pasku narzędzi notatki |
| P12 | UX10 | Przycisk okna na pasku pulpitu | „↗” w pasie 24 px nad „×” (inne: napis „Okno”) |
| P13 | UX10 | Panel ikony | makieta dwóch wariantów „pilota” (nagłówek + stopka) |
| P14 | UX10 | Pojedynczy klik w wolne pole | zostaje: panel – okno, pasek – nic (D229; przycisk i dwuklik wystarczą) |
| P15 | UX10 | „+” na pasku pulpitu | okienko „Do skrzynki” (jak skrót) zamiast drugiego paska przy kursorze |
| P16 | UX11 | Włączenie albo miejsce paska w Ustawieniach przy pasku schowanym „×” | pokazuje pasek |
| P17 | UX12 | Wiersz paska pulpitu | zostają Dalej/Start, Pauza, Przedłuż, Koniec pracy, „+”, „⋯”; do „⋯”: Odcinam się, Prośba ▸, Sygnały ▸ (makieta); uchwyt ⠿ stale widoczny przygaszony, jaśniejszy po najechaniu |
| P18 | UX12 | „Cofnij” po ręcznych końcach i check-inie z paska | linia „<akcja> · Cofnij” 10 s jak `stepsFinished` |
| P19 | UX12 | Odliczanie na pasku pulpitu | „24 min”, mm:ss tylko w ostatnich 5 min (zmienia regułę odliczania co sekundę – „Timer, widget i powiadomienia” → „Terminy”) |
| P20 | UX12 | Słowa | „Dalej: <nazwa>”; trwająca prośba „Prośba: Mama · 0:12 · Koniec”; „Zakończ aplikację” w menu ikony |
| P21 | UX13 | Przypomnienia planu porannego i rytuału | zbudować według specyfikacji (inne: usunąć pola) |
| P22 | UX14 | Układ Ustawień | spis po lewej, grupy: Dzień i energia · Kategorie i kalendarze · Sprawy i szablony · Pasek i powiadomienia · Dane i kopie · O aplikacji |
| P23 | UX15 | Skróty i kreator | lista skrótów pod F1 i „Skróty” u dołu menu; „Zakończ z domyślnymi” po kroku folderu |
| P24 | UX16 | Formaty i słowa | data DD.MM.RRRR wszędzie (zmienia wyświetlanie D544, wpis jak dotąd); „x z y” wszędzie poza kafelkiem i paskiem (D440 zostaje); „Prośba” tylko jako rodzaj sprawy; skróty „Ctrl+K” |
| P25 | UX17 | Wiersz sprawy | jeden wiersz: tytuł, osoba, czas, znaczki terminu i priorytetu, „Zaplanuj”, „…” (reszta w menu i po rozwinięciu) |
| P26 | UX18 | Dymki błędów | zostają do zamknięcia „×”, `role="alert"` |
| P27 | UX19 | Panel Spraw przy „Tygodniu” (zmienia D384) | tak, zwijany, domyślnie zwinięty |
| P28 | UX19 | Szablon z menu dni, szybkie wybory dni, cele zwijane | tak |
| P29 | UX19 | Ctrl+Z dla ostatniego „Cofnij” | tak, tylko póki linia lub dymek „Cofnij” jest widoczny |

## Po ciągu UX – 1.35.0: przeskalowanie kosztów (D566)

| # | Zadanie | Rodzaj | Wykonawca · przegląd | Szacunek | Pytania | Gotowe, gdy |
| --- | --- | --- | --- | --- | --- | --- |
| SK1 | „Przelicz koszty ×N”: okno (mnożnik, pule, zakres – podkategorie, rutyny, warianty, własne koszty bloków, szablony), podgląd „przed → po”, zaokrąglenie i przycięcie do ±5, jeden zapis (folder danych, zmiany grupowe jak ciąg Z) i „Cofnij”; dostęp z Ustawień (sekcja kosztów) i Ctrl K | Całość | `wykonawca-opus` · xhigh | 3–4 h | – (D566) | ×2 na wszystkich pulach zmienia koszt 2 → 4 i 3 → 5 (przycięte) w podkategorii, rutynie i bloku; podgląd pokazuje każdą zmianę; „Cofnij” przywraca wszystko; minione dni (zamrożone) bez zmian; testy silnika i `tests/fs`, E2E `screens` |

## Ciąg Z – zakończony z wydaniem 1.28.0 (D527–D531)

Zaznaczanie wielu i zmiany grupowe, 15–16.11.2026; tabela zadań – `docs/archiwum/postep-ciag-Z.md`. Zostaje Twój odbiór ZG1–ZG10.

## Poprawki po odbiorze w maszynie – ciąg F zakończony (D324, D349)

Ciąg F (F1–H3, wersje 1.0.1–1.0.8, 3–9.11.2026) zakończony: tabela zadań i decyzje D334–D347, D350 –
`docs/archiwum/plan-ciag-F.md`, raport i przyczyny – `docs/archiwum/vm/`. Zostaje Twój odbiór wydań i powtórka
w maszynie (niżej i „Gotowe, gdy”); który punkt odbioru poprawiło które zadanie – sekcje `docs/archiwum/vm/przyczyny.md`.

### Ty – równolegle, bez modelu

- Po każdym wydaniu jego punkty w `docs/odbior.md`.
- Gołym okiem: E4b.15 (kolory i kroki 15 · 5 · 0), E8g.4 cz. 2 (pulsowanie), E7c.2 („+3 ♪”), E6d.1 (CSV w Excelu).
- Powtórki, których maszyna nie dała: E8e.1, E8g.2, E7d.2 „Pomiń”, E6b.2, E8j.2 bez „Nie przeszkadzać”, E4a.13 cz. 3
  „Na samym końcu”; dawne E4b.12.
- Maszyna przed powtórką: synchronizacja zegara VirtualBox (`GetHostTimeDisabled`), „Nie przeszkadzać” wyłączone.

## Poprawki po Twoim odbiorze – wersje 1.0.x (D324)

Ciągi A–E zakończone wydaniem 1.0.0 (28.10.2026) → `docs/archiwum/plan-E0-E8.md`. Model – według przyczyny, jak w F–H.

| # | Zadanie | Rodzaj | Szacunek | Uwagi |
| --- | --- | --- | --- | --- |
| 2 | Odbiór E3–E5 (44 punkty) | różnie | 4–8 h | 27.10: z ok. 10 punktów 2 nie przeszły, 4–5 próśb o zmianę → 3–6 błędów, 2–4 zmiany, 2–3 wydania 0.11.x |
| 3.8 | Odbiór ekranów E6 | różnie | 2–4 h | 2–3 wieczory z rytuałem |
| 4.9 | Odbiór ekranów gry | różnie | 2–4 h | |

## Ciąg I – zakończony z wydaniem 1.3.0 (D353)

4.11 (1.0.9), 4.10 (1.0.10), E11 (1.1.0), E10 (1.2.0), E12 (1.3.0) – 9.11.2026; wpisy i „Uwagi na później” –
`docs/archiwum/postep-ciag-I.md`. Zostaje Twój odbiór (E8n, E10, E11, E12 w `docs/odbior.md`).

## Po 1.0

| # | Zadanie | Rodzaj | Wykonawca · przegląd | Szacunek | Kiedy |
| --- | --- | --- | --- | --- | --- |
| K | Przegląd kalibracji: długości, koszty, tolerancja, minimum, punktacja – nowe wartości od daty przeglądu | Logika i Twoje decyzje | główna sesja Opus 5.5 · xhigh (analiza i pytania), wartości `wykonawca-opus` · xhigh | 2–3 h | po 14 dniach z zamkniętym rytuałem, najpóźniej 28 dni kalendarzowych od pierwszego; warunek sprawdzam na końcu ciągu I |
| E9 | Ciągłe uczenie się kosztów i czasu (propozycje korekty kosztów kategorii, mnożniki czasu) | Logika | `wykonawca-opus` · xhigh | według planu E9 | po K (specyfikacja „Etap 2”) |

## Rozszerzenia do pełnej funkcjonalności (parzystość z Google Calendar, Notion, Sunsama)

Plan funkcji niwelujących braki względem Google Calendar, Notion i narzędzi time-blockingu (dopisany 7.11; 10.11 –
SNT7, SNT8 i blok 1 jako ciąg J z decyzjami D363–D369, FBL1 odłożone). Bloki 2–4 bez decyzji o starcie – każde zadanie
przed startem potrzebuje decyzji D o wyglądzie i zachowaniu. Bloki są tematyczne;
wykonawca i poziom przeglądu według ryzyka (D354, D351): silnik dnia, folder danych, migracje formatu i pasek pulpitu –
`wykonawca-opus` albo przegląd xhigh; ekrany na gotowej logice – `wykonawca-sonnet`, przegląd high; Haiku nie pisze
kodu rozszerzeń. Główna sesja Opus 5.5 · high zleca, sprawdza, przegląda i scala.

### Blok 1 = ciąg J: oś dnia i przepakowywanie (D363)

Pytania przed ciągiem odpowiedziane 10.11 (D363–D369). Start po Twoim „dalej”, potem pozycje idą bez pauzy, bez
„dalej” między nimi (D317). Kolejność jak w
tabeli – J1 i J2 zmieniają `Timeline.tsx`, J3 korzysta z gestu J1, więc pozycje idą po kolei, nie równolegle. Każda
pozycja – osobny PR z wydaniem. K (przegląd kalibracji) wchodzi między PR-y, gdy aplikacja go zaproponuje.

| # | Zadanie | Rodzaj | Wykonawca · przegląd | Szacunek | Gotowe, gdy |
| --- | --- | --- | --- | --- | --- |
| J1 = SNT7 | **2.2 Długość bloku przeciągnięciem krawędzi (D365):** na osi „Dziś” i „Szablonów”: dolna krawędź – koniec, górna – start przy tym samym końcu, krok 5 min, najkrótszy 5 min; niezaczęte bloki jak D305 (`movable`). Trwający blok tego samego rodzaju (`movable` poza warunkiem „niezaczęty” – nie sesja, wykład, zjazd ani druga zmiana) – dolna krawędź zmienia planowaną długość, nie wcześniej niż teraz (w górę do 5 min): do granicy od razu, za granicą koszt przedłużenia w podpowiedzi przeciągania i „Potwierdź · Anuluj” przy bloku przez 10 s (to samo zdarzenie i koszt co „Przedłuż”). Niezaczęty – zapis drogą pola „Długość” (`durationMin`, ostrzeżenia, D72). Kliknięcie bez ruchu – edycja (D305). Do J3 wydłużenie na następny blok działa jak dziś przeciągnięcie (D305): plan bez zmian, prognoza przesuwa kolejne elastyczne. | Całość | `wykonawca-opus` (trwający blok: zdarzenie, koszt, timer) + `wykonawca-sonnet` (gest na osi) · xhigh | 3–4,5 h | Obie krawędzie zmieniają blok co 5 min z podglądem godzin w „Dziś” i „Szablonach”; trwające sesja i wykład – bez uchwytu; dolna krawędź trwającego nie schodzi przed teraz; trwający blok wydłużony za granicę bez „Potwierdź” nie zmienia niczego, z „Potwierdź” – przedłużenie z kosztem jak „Przedłuż”; testy gestu w E2E i kosztu w unit. |
| J2 = SNT8 | **Nowy blok kliknięciem w siatkę (D366):** w „Tygodniu” klik w pustą siatkę – okienko nowego bloku w miejscu (kategoria, długość, „Dodaj”, „Więcej” = pełna edycja), dzień otwiera nagłówek dnia albo blok; przeciągnięcie po pustym miejscu osi („Dziś”, „Szablony”, „Tydzień”) ustawia start i koniec; kolumna godzin klikalna; w „Dziś” klik jak dotąd – panel edycji. | Interfejs | `wykonawca-sonnet` · high | 3–4,5 h | Klik w pusty „Tydzień” o 10:00 we wtorek otwiera okienko, „Dodaj” zapisuje blok we wtorek o 10:00; przeciągnięcie 10:00–11:30 po pustym miejscu daje blok 90 min; klik w nagłówek otwiera dzień; testy E2E. |
| J3 = FBL2a | **Rozsuwanie (D367):** wstawienie, przeciągnięcie albo wydłużenie bloku na zajęte miejsce zapisuje nowe godziny kolejnych bloków elastycznych w pliku dnia (jedna partia, jeden „Cofnij”); w trakcie przeciągania widać ich nowe miejsca; pasek „Przesunięto N bloków · Cofnij” (D313); stałe, chronione i zaczęte zostają, elastyczny przeskakuje stały jak w prognozie; nadmiar – znacznik wariantów według jego warunków. | Logika | `wykonawca-opus` · xhigh | 4–6 h | Przykłady z decyzji są testami silnika: bloki za wstawionym przesuwają się bez nakładania, stałe na miejscu; „Cofnij” przywraca plik dnia; nadmiar za granicą zapala znacznik. |
| J3b | **Rozsuwanie przy „Dodaj” z karty „Tygodnia” (D372):** ten sam silnik `pushApart` dla każdego dnia zakresu, jeden „Cofnij” dla kilku plików dni. | Interfejs | `wykonawca-sonnet` · high | 1–2 h | „Dodaj” z karty na zajęte miejsce w przyszłym dniu przesuwa kolejne elastyczne; zakres trzech dni – „Cofnij” przywraca wszystkie trzy. |
| J4 = FBL2b | **Domykanie luk (D368):** po wcześniejszym końcu, usunięciu albo skróceniu bloku luka ≥ 10 min przed kolejnym elastycznym – pasek cicho „Luka N min · Przesuń resztę wcześniej · Zostaw”; w trybie sesji i zajęć po ich końcu; nigdy przed bieżącą chwilą; pytanie z identyfikatorem (raz na lukę, bez podwójnego pytania na dwóch komputerach). | Całość | `wykonawca-opus` · xhigh (pasek, prowadzący) | 3–4 h | Luka 20 min po wcześniejszym końcu daje jedno pytanie w pasku; „Przesuń” zapisuje nowe godziny, „Cofnij” je przywraca; luka 5 min i tryb sesji – bez pytania; test w CI na Windows dla paska. |
| J5 = FBL2c | **„Ułóż pod energię” (D369):** wariant w „Przestaw plan” i w planie porannym, gdy nowa kolejność wyraźnie podnosi najniższą energię dnia (próg – T przy J5); przestawia tylko elastyczne w tej samej przerwie między stałymi; deterministyczny, oceniany ponownym policzeniem dnia jak warianty (D340). | Logika | `wykonawca-opus` · xhigh | 4–6 h | Dzień z najdroższym blokiem przy najniższej energii dostaje wariant, który podnosi minimum energii; dzień bez poprawy – bez wariantu; stałe, chronione i zaczęte na miejscu; testy silnika. |

*Razem ciąg J: 17–25 h (5 pozycji, wersje 1.4.0–1.8.0)*

**Odłożone (D364):** FBL1 – własne bazy jak w Notion (pola, widoki Tabela / Kanban / Lista), 10–15 h. Odpowiedzi
z 10.11 zapisane w D364; przy powrocie najpierw decyzja o architekturze (SQLite w folderze OneDrive dwóch komputerów –
granica danych): Opus 5.5 · max, druga opinia Fable 5.1; kod `wykonawca-opus` · xhigh.

---

### Blok 2 = ciąg L: serie, „Sprawy” i bufory dekompresji (D380)

Pytania przed ciągiem odpowiedziane 10.11 (D380–D386), szczegóły 11.11 (D401 – serie, D402 – „Sprawy”, D403 –
bufory). „Dalej” dane 11.11: L1 zaczyna osobna sesja dopiero po końcu ciągu J (wydanie J3b) i SNT3 drugiej sesji,
potem pozycje idą bez pauzy (D317); OPS3 dopiero po przeglądzie K (koszty kategorii). Każda pozycja – osobny PR
z wydaniem, wersja – następna wolna przy scaleniu.

| # | Zadanie | Rodzaj | Wykonawca · przegląd | Szacunek | Gotowe, gdy |
| --- | --- | --- | --- | --- | --- |
| L1 = OPS1 | **Serie powtarzalne (D381, D382):** pole „Powtarzaj” w panelu edycji bloku („Dziś”, „Tydzień”, „Kalendarz”), lista serii w „Szablonach”; reguły: codziennie, dni robocze, co N tygodni w wybrane dni, N-ty dzień miesiąca, „trzecia środa” / „ostatni piątek”; koniec nigdy / po N / w dniu X; „Tylko to · To i następne · Cała seria”, zmiana serii od dziś (niezaczęte), wyjątki pojedynczych wystąpień; dni szczególne według pola serii (domyślnie „Wolne” pomija, zjazd i regeneracyjny – pytanie w planie porannym). Szablony dnia i plan wykładów bez zmian. Wystąpienia wchodzą do szkicu dnia jak bloki z szablonu. | Całość | `wykonawca-opus` (model serii, wystąpienia w szkicu dnia, nowy plik w folderze danych) + `wykonawca-sonnet` (pole i lista) · xhigh | 5–8 h | „Co 2 tygodnie w czwartek 17:00” daje wystąpienia w dobre czwartki; „ostatni piątek” – w ostatni piątek każdego miesiąca; „po 10 razach” kończy serię; „Tylko to” przenosi jedno wystąpienie, reszta bez zmian; „To i następne” dzieli serię; dzień „Wolne” bez wystąpienia, zjazd – pytanie w planie porannym; dni minione bez zmian; testy silnika i E2E pola. |
| L2 = OPS2 | **„Sprawy” zamiast „Próśb” (D383–D385):** jedna strona (to samo miejsce i skrót), sprawa = zadanie własne albo prośba (tryby i koszt jak dziś, migracja danych próśb); listy Skrzynka · Dziś · W tym tygodniu · Kiedyś / Może · Zrobione, niezrobione z „Dziś” o 04:00 → „W tym tygodniu”; zadanie: tytuł, szacunek 30 min, kategoria „Inne”, notatka; przeciągnięcie z panelu przy „Dziś” i ze strony – blok elastyczny; krok próśb w planie porannym obejmuje „Dziś”; „zaplanowane”, po końcu bloku pasek „Zadanie zrobione? · Tak · Wraca na listę” (bez odpowiedzi – rytuał); szybki zapis Win+Alt+N (okienko na wierzchu tylko na skrót, wyjątek od D229) i „+” na pasku pulpitu. | Całość | `wykonawca-opus` (migracja próśb, skrót globalny i okienko, pasek pulpitu, rytuał) + `wykonawca-sonnet` (strona, panel, plan poranny) · xhigh | 8–12 h | Pliki próśb sprzed wersji czytają się jako sprawy bez utraty danych (test na kopii folderu); zadanie z Win+Alt+N trafia do „Skrzynki”, okienko nie wychodzi na wierzch bez skrótu; przeciągnięcie na „Dziś” 10:00 tworzy blok 30 min „Inne”; koniec bloku daje jedno pytanie w pasku (dwa komputery – bez podwójnego); niezrobione z „Dziś” rano są w „W tym tygodniu”; test paska i okienka w CI na Windows. |
| L3 = OPS3 | **Bufory dekompresji (D386):** po bloku ≥ 45 min z kosztem psychicznym albo sensorycznym ≥ 3/h (próg w ustawieniach) plan wstawia blok „Dekompresja” (regeneracja) z rozsuwaniem (D367) i „Cofnij”; długość 5–20 min co 5 min z długości i kosztu (wzór – T); energia jak regeneracja, bez minimum regeneracji i nagrody; blok pracy na buforze – ostrzeżenie, zapis, bufor znika (D72); bufor za faktycznym końcem, po „Przedłuż” długość na nowo; w trybie sesji i zajęć dopiero po ich końcu. | Logika | `wykonawca-opus` · xhigh | 4–6 h | 90 min spotkania o koszcie psychicznym 4 daje bufor w planie z rozsuwaniem kolejnych elastycznych, stałe na miejscu; blok 30 min albo koszt 2 – bez bufora; bufor podnosi energię, a minimum regeneracji się nie zmienia; „Przedłuż” przesuwa i wydłuża bufor; wykład – bufor dopiero po jego końcu; testy silnika. |

*Razem ciąg L: 17–26 h (3 pozycje)*

---

### Blok 3: Interfejs, widoki czasowe, edytor i wyszukiwanie

| # | Zadanie i rozwiązanie techniczne | Rodzaj | Wykonawca · przegląd | Szacunek | Gotowe, gdy |
| --- | --- | --- | --- | --- | --- |
| SNT1 | **(D417, D418)** **2.1 Brak kluczowych widoków czasowych (Tydzień, 3 Dni, Agenda, Miesiąc z blokami):** Implementacja widoku wielodniowego `MultiDayTimeline` (kolumny 7-dniowe i 3-dniowe ze wspólną osią godzinową i krzywymi energii). Zwarta lista harmonogramu (Agenda View). Wzbogacenie komórek siatki miesiąca (`MonthGrid`) o miniaturowe paski zaplanowanych bloków i wskaźnik zagęszczenia czasu. Płynny drag & drop między dniami. | Interfejs | `wykonawca-sonnet` · high; przenoszenie bloku między plikami dni – `wykonawca-opus` · xhigh | 6–9 h | Użytkownik może przełączać widok między dniem, 3 dniami, tygodniem, agendą i miesiącem; przeciąganie klocków między dniami aktualizuje odpowiednie pliki dni. |
| SNT2 | **(D419)** **2.4 Brak wielokalendarzowości (Multi-Calendar / Layers):** Wprowadzenie pojęcia warstw kalendarza (`CalendarLayer`: praca, osobiste, rodzina, uczelnia). Rozszerzenie bloku o pole `calendarId`. Panel boczny z przełącznikami widoczności warstw (toggle visibility). Niezależne filtrowanie widoczności bloków na osi czasu, w widoku tygodnia i miesiąca. | Całość | `wykonawca-sonnet` · xhigh (pole `calendarId` – migracja formatu) | 4–6 h | Użytkownik może tworzyć kalendarze, przypisywać do nich bloki i jednym kliknięciem ukrywać/pokazywać wybrane warstwy w kalendarzu bez utraty danych. |
| SNT3 | **3.1 Brak edytora tekstu sformatowanego (Rich Text / Markdown):** Zastąpienie jednolinijkowego pola `note` pełnym, lekkim edytorem Markdown w panelu edycji bloku (`BlockEditor`) oraz w szczegółach zadań. Wsparcie dla nagłówków H1-H3, list wypunktowanych, pogrubienia, kursywy, bloków kodu, cytatów oraz to-do checkboxów. Zgodność z ciemnym motywem pokoju lo-fi. | Interfejs | `wykonawca-sonnet` · high | 4–6 h | Notatki w blokach wspierają formatowanie Markdown i skróty klawiszowe; dane zapisują się asynchronicznie bez utraty fokusu i renderują z pełnym stylem. |
| SNT4 | **3.4 Brak załączników, plików i multimediów:** Obsługa załączników w blokach i zadaniach: przeciąganie plików (`drag & drop`), zapisywanie w podfolderze `attachments/<id>/`. Obsługa klikalnych linków zewnętrznych (URL do GitHuba, Figmy, Notion, Dysku) z automatycznym pobieraniem tytułu/ikony i otwieraniem w domyślnej przeglądarce (`shell.openExternal`). | Całość | `wykonawca-opus` (zapis w folderze danych, sprawdzenie adresu przed `shell.openExternal`) + `wykonawca-sonnet` (ekran) · xhigh | 3,5–5 h | Przeciągnięcie pliku do bloku zapisuje załącznik i wyświetla miniaturę/ikonę; kliknięcie linku zewnętrznego otwiera właściwą aplikację/przeglądarkę. |
| SNT4b | **Załączniki przy usuwaniu szablonu i serii (D415, zastępuje D411):** usunięcie bloku z szablonu, „To i następne” i „Cała seria” zdejmują załączniki właściciela `template`/`series` (`removedAt`, kosz 30 dni) i własne załączniki dni od daty usunięcia – w tej samej zmianie, z powrotem w jej „Cofnij” (`seriesUndo`, cofnięcie w „Szablonach”); „Zakończ serię” – bez zmian. Przegląd na usunięcie załączników przy `ownerAlive` i `attachmentSweep`. | Całość | `wykonawca-opus` · xhigh (folder danych, seria) | 1,5–2,5 h | Usunięcie bloku z szablonu, „To i następne” i „Cała seria” zdejmują jego załączniki ze wszystkich dni (unit `series`, `templates` i E2E załączników); „Cofnij” je przywraca; „Zakończ serię” ich nie rusza; po 30 dniach `attachmentSweep` usuwa pliki. |
| SNT5 | **4.1 Brak podzadań i list kontrolnych (Subtasks & Checklists):** Rozszerzenie struktury bloku i zadania o listę kroków `subtasks: Array<{ id, title, done, order }>`. Interfejs listy w `BlockEditor`: szybkie dodawanie na Enter, zmiana kolejności, odhaczanie checkboxów. Wyświetlanie postępu (np. `3/5 ✓`) na kafelku bloku na osi czasu oraz bezpośrednia integracja z paskiem pulpitu (`DesktopBar`). | Całość | `wykonawca-sonnet` · xhigh (pasek pulpitu) | 3–4,5 h | Każdy blok pracy może zawierać checklistę; kroki można odhaczać zarówno w oknie głównym, jak i bezpośrednio na pasku pulpitu podczas trwania timera. |
| SNT6 | **Globalne wyszukiwanie (Ctrl+K / Spotlight / Command Palette):** Szybkie okno wyszukiwarki wywoływane globalnym skrótem w aplikacji `Ctrl+K` / `Ctrl+P`. Wyszukiwanie pełnotekstowe w czasie rzeczywistym po tytułach bloków, notatkach Markdown, zadaniach backlogu, rutynach i szablonach. Nawigacja klawiaturą (góra/dół/Enter) ze skokiem do wybranego dnia lub rekordu. | Interfejs | `wykonawca-sonnet` · high | 4–6 h | Naciśnięcie `Ctrl+K` otwiera paletę; wpisanie frazy błyskawicznie filtruje rekordy; wybór wyniku nawiguje bezpośrednio do widoku i zaznacza element. |

*Razem Blok 3: 24,5–36,5 h (6 zadań; SNT7 przeniesione do ciągu J). W SNT1 widoki wielodniowe dostają gesty J1 i J2.*

---

### Blok 4: Schematy danych, metadane i priorytetyzacja

| # | Zadanie i rozwiązanie techniczne | Rodzaj | Wykonawca · przegląd | Szacunek | Gotowe, gdy |
| --- | --- | --- | --- | --- | --- |
| HKU1 | **2.5 Brak wydarzeń całodniowych i wielodniowych (All-day / Multi-day events):** Model danych `AllDayEvent` (`id`, `title`, `startDate`, `endDate`, `calendarId`, `color`, `note`). Dedykowany pas nagłówkowy (All-Day Bar) nad siatką godzinową w widoku dnia i tygodnia. Wyłączenie wydarzeń całodniowych z bilansu minut pracy i regeneracji. | Całość | `wykonawca-sonnet`; wyłączenie z bilansu minut – `wykonawca-opus` · xhigh | 2–3 h | Zdarzenia całodniowe wyświetlają się w belce nad godzinami; wielodniowe wyjazdy/urlopy rozciągają się poprawnie przez wiele kolumn; budżet minutowy pozostaje nienaruszony. |
| HKU2 | **4.3 Rozróżnienie Due Date (Termin ostateczny) vs Scheduled Date (Data wykonania):** Dodanie do schematu zadania pól `dueDate: string | null` oraz `scheduledDate: string | null`. Znaczniki terminów na liście zadań (np. badge „Termin jutro”, „Po terminie”). Sekcja w planowaniu porannym informująca o zbliżających się deadlinach zadań, które nie mają jeszcze przydzielonego bloku na osi czasu. | Całość | `wykonawca-sonnet` · high (xhigh przy migracji próśb); po OPS2 | 2–3 h | Zadania w backlogu mają niezależną datę ostateczną i datę planowanego wykonania; widok poranny ostrzega o zadaniach zagrożonych przekroczeniem terminu. |
| HKU3 | **4.4 Brak priorytetyzacji i macierzy Eisenhowera:** Wprowadzenie pola priorytetu `priority: 'urgent_important' | 'important' | 'urgent' | 'neither'` (lub P1–P4). Wizualne oznaczenia kolorystyczne na kafelkach i liście. Widok siatki 2x2 macierzy Eisenhowera z możliwością filtrowania i przeciągania zadań między ćwiartkami. Ostrzeżenie w silniku dnia przy braku zadań P1 w planie. | Całość | `wykonawca-sonnet` · high; ostrzeżenie w silniku dnia – `wykonawca-opus` · xhigh | 2,5–3,5 h | Zadania mają przypisany priorytet; widok macierzy pozwala zarządzać priorytetami; filtry na liście zadań poprawnie grupują elementy według ważności i pilności. |

*Razem Blok 4: 6,5–9,5 h (3 zadania)*

---

### Podsumowanie rozszerzeń

| Blok | Zakres | Wykonawcy (D354) | Przegląd | Zadania | Szacunek |
| :--- | :--- | :--- | :--- | :---: | :---: |
| **Blok 1 = ciąg J** | Długość przeciągnięciem, nowy blok kliknięciem w siatkę, rozsuwanie, domykanie luk, „Ułóż pod energię” (D363–D369) | `wykonawca-opus`; gesty i okienko – `wykonawca-sonnet` | xhigh; J2 – high | 5 | **17–25 h** |
| **Blok 2 = ciąg L** | Serie powtarzalne, „Sprawy” zamiast „Próśb” (zadania własne), bufory dekompresji (D380–D386) | `wykonawca-opus`; ekrany – `wykonawca-sonnet` | xhigh | 3 | **17–26 h** |
| **Blok 3** | Widoki czasowe, warstwy kalendarza, Markdown, załączniki, podzadania, Ctrl+K | `wykonawca-sonnet`; zapis plików dni (SNT1) i załączników (SNT4) – `wykonawca-opus` | high; SNT1 (zapis dni), SNT2, SNT4, SNT5 – xhigh | 6 | **24,5–36,5 h** |
| **Blok 4** | Wydarzenia całodniowe, termin i data wykonania, priorytety | `wykonawca-sonnet`; części w silniku dnia – `wykonawca-opus` | high; HKU1 i silnik – xhigh | 3 | **6,5–9,5 h** |
| **Łącznie** | Parzystość z Google Calendar, Notion i Sunsama | – | – | **17** | **65–97 h** |
| *Odłożone* | FBL1 – własne bazy jak w Notion (D364) | – | – | 1 | *10–15 h* |

## Uwagi po 1.19.0 – jedno wydanie 1.20.0 (D460–D467)

Jedna gałąź `claude/1.20.0-uwagi` (drzewo `.claude/worktrees/w120`), jeden PR, jeden run CI na PR i jeden na `main`
(wypchnięcie bez PR nie uruchamia CI). Bez pauz do wydania (polecenie użytkownika 14.11). Numery: D460–D469,
T1030–T1069. Wykonawcy równolegle w drzewach `w120a` (U1 + U6), `w120b` (U2 + U7 + U5), `w120c` (U8), potem
`w120d` (U3 + U4) na scalonej gałęzi.

| # | Zadanie | Rodzaj | Wykonawca · przegląd | Szacunek | Gotowe, gdy |
| --- | --- | --- | --- | --- | --- |
| U1 | Kroki z rutyny, czas kroku (D460) | format danych | `wykonawca-opus` · xhigh | 3–4 h | wybór rutyny kopiuje kroki z czasem; krok z czasem i bez; starsza wersja czyta plik |
| U6 | Powtarzanie zadań w Sprawach (D465) | folder danych | `wykonawca-opus` · xhigh | 3–4 h | odhaczenie tworzy następne według zasady serii; dwa komputery bez duplikatu |
| U2 | Autozapis nowego bloku (D461) | ekrany | `wykonawca-sonnet` · high | 2 h | bez „Dodaj” w „Dziś” i „Tygodniu”; Esc odrzuca nietknięty szkic |
| U7 | Szkic na osi „Dziś” (D466) | ekrany | z U2 | 1 h | kafelek szkicu od puszczenia myszy do zapisu |
| U5 | Pole „Koniec” (D464) | ekrany | z U2 | 1,5–2 h | koniec ↔ długość we wszystkich formularzach z godziną początku |
| U8 | Bez oznaczeń i drugiej zmiany (D467) | silnik dnia | `wykonawca-opus` · xhigh | 4–6 h | brak `tag` w logice, kreatorze i pytaniach; stare pliki czytają się |
| U3 | Del z potwierdzeniem (D462) | ekrany | `wykonawca-sonnet` · high | 2–3 h | zaznaczenie i Del na każdym usuwalnym elemencie |
| U4 | „+ Nowa…” w listach wyboru (D463) | ekrany | `wykonawca-sonnet` · high | 2–3 h | okno na środku dla rutyny, wariantu, kategorii |

## Uwagi po 1.24 – paczka 1.25.0 (D510–D514)

Gałąź paczki `claude/1.25.0` (drzewo `.claude/worktrees/w125`, od `claude/1.24.0` cfdbab8; po scaleniu PR #91 –
`git merge origin/main`), jeden PR z pełnym CI (D413) po wydaniu 1.24.0. Koordynator: sesja `regulatedday-d7`
(scalanie do paczki, przegląd, dokumenty, wersja, PR). Bez pauz do wydania (użytkownik niedostępny ok. 10 h od 14.11
ok. 23:30; pytania odpowiedziane, kolejne – odpowiedź rekomendowana i lista po powrocie). Numery: D510–D529;
T1310–T1339 (A, E), T1340–T1359 (B – sesja `regulatedday-a8`), T1360–T1389 (C, D – sesja `regulatedday-ab`).

| # | Zadanie | Gałąź · drzewo | Wykonawca · przegląd | Szacunek | Gotowe, gdy |
| --- | --- | --- | --- | --- | --- |
| A | Drzewo kategorii (D510) | `claude/1.25-kategorie` · `w125a` | `wykonawca-opus` (model, migracja) + `wykonawca-sonnet` (Ustawienia, lista) · xhigh | 6–9 h | trzy poziomy w Ustawieniach z dodawaniem i usuwaniem; migracja bez zmiany id bloków; „Sposoby regeneracji” w drzewie; lista z nagłówkami; starsza wersja proponuje aktualizację |
| B | Sesje w szablonach (D511, D515 – siatka w samym wpisie; poza 1.25.0, wyjdzie jako 1.26.0) | `claude/1.25-sesje` · `w125b` | sesja `regulatedday-a8` (`wykonawca-opus`) · xhigh | 5–8 h | brak sekcji „Sesje”; przykłady „Sesje tradingowe” ze specyfikacji przechodzą z sesją z szablonu; migracja siatki tak/nie/pytaj z podziałem szablonu |
| C | Koszt w szablonach i rutynach (D512) | `claude/1.25-koszt` · `w125c` | sesja `regulatedday-ab` · high | 3–4 h | okienko kosztu w „Szablonach”; koszt rutyny w „Rutynach” i w silniku (kolejność blok → rutyna → wariant → podkategoria) |
| D | Ctrl + przeciągnięcie kopiuje (D513) | `claude/1.25-kopia` · `w125d` | sesja `regulatedday-ab` · high | 4–6 h | kopia we wszystkich miejscach z D513, oryginał bez zmian, jedno „Cofnij”; kopia sprawy – nowa sprawa |
| E | ✎ szybka edycja z panelu (D514) | na paczce po A · `w125e` | `wykonawca-sonnet` · high | 2–3 h | ✎ przy Podkategorii, Wariancie, Rutynie; zapis od dziś z liczbą bloków |

## Gotowe, gdy

- **F–H:** każda pozycja z `docs/archiwum/vm/przyczyny.md` ma poprawkę w wydaniu albo poprawiony opis odbioru, każda poprawka
  ma test, który na 1.0.0 pada; powtórka w maszynie (Cowork) punktów NIEZGODNE i NIE DO SPRAWDZENIA – ZGODNE albo
  świadomie zostawione decyzją.
- **E4a, E4b:** lista ręcznych sprawdzeń Windows odhaczona (`docs/odbior.md`), w tym ikona, panel i powiadomienia przy
  TradingView i platformie brokera.
- **E5:** warianty dla prośby, przeciągniętego bloku i rezerwy energii przechodzą testy, elementy w pasku odebrane.
- **E6:** pełny dzień przechodzi od szkicu do zamrożenia, kopia przywraca się do nowego folderu.
- **E7:** regulamin z rozdziału Grywalizacja pokryty testami, test skali przechodzi z grą.
- **E8:** wydanie 1.0 po poprawkach z przeglądu i przypadkach brzegowych, bez czekania na odbiór (D324). Kilka
  osobnych PR-ów poprawek, każdy z własnym wydaniem 0.x (w FI poprawki po przeglądzie zajęły ok. 2,4 raza więcej czasu
  niż budowa).
- Testy, które pilnują reguł: kontrast każdej pary tekst i tło przy każdym kroku jasności, kolejność zdarzeń przy
  różnicy zegarów do 5 min, zamrożenie dopiero po dotarciu logów każdego komputera, brak podwójnych pytań i alarmów
  przy przesiadce.

## Wersje 0.x na prawdziwych danych

- Kolejne wydania 0.x działają na Twoim prawdziwym folderze. Każda zmiana formatu ma migrację, test na kopii Twojego
  folderu i kopię zapasową przed aktualizacją; aktualizacja nigdy nie kasuje danych.
- Dni sprzed wydania z rytuałem zamykają się same „jak zapisano” (od dnia instalacji – rytuał, D320).
- Dni sprzed wydania z grą są poza grą: bez statusu, nie liczą się do passy ani do limitu dni bez danych; zamrożone
  wcześniej dni zostają bez oceny.
- Okres kalibracji liczy się od pierwszego zamkniętego rytuału; przegląd K po jego końcu, może wypaść przed 1.0.
