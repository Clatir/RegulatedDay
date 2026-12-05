# Przegląd intuicyjności Regulated Day – komputer i telefon

Stan: 5.12.2026, wersja 1.53.1 (`main`; 1.53.2 zmienia tylko napis „Zdejmij oceny”). Przegląd niczego nie zmienia w aplikacji –
to lista propozycji do wyboru. Wszystkie zrzuty powstały na zmyślonych danych testowych (D279).

**Jak czytać.** Każde ustalenie ma numer (UX-PC – komputer, UX-TEL – telefon, UX-WSP – wspólne), wagę (**blokuje** – nie da się
czegoś zrobić bez obejścia; **utrudnia** – da się, ale trzeba szukać albo zgadywać; **drobne**), kryterium, które łamie, propozycję,
pliki do zmiany, szacunek (S – do pół dnia, M – dzień–dwa, L – więcej) i ryzyko. „Do zrzutu ręcznego” = narzędzia tego nie pokażą
(prawdziwa klawiatura iPhone'a, powiadomienia Windows), potrzebny Twój zrzut. Telefon mierzony jak iPhone 13 (390 × 844 pt, wycięcie
47 pt, dolny pas 34 pt), gęstość „Gęsta”; komputer 1280 × 800 oraz 860, 1024, 1366 px i skala 125 / 150 %.

Zebrany materiał: 456 zrzutów z pomiarami (pola dotyku, ucięte teksty, kontrast, fokus). Specy zrzutów są w repozytorium
(`tests/e2e/przeglad-pc-*.spec.ts`, `tests/e2e-mobile/przeglad-tel-*.spec.ts`), nie wchodzą do CI i działają tylko ze zmienną
`RD_PRZEGLAD=<folder>` – po każdej poprawce da się zrobić te same zrzuty jeszcze raz.

---

## 1. Streszczenie – dziesięć najważniejszych zmian

W zalecanej kolejności. Pierwsze cztery to Twoje zgłoszenia z 5.12.

| # | Zmiana | Gdzie | Co daje | Szac. |
|---|--------|-------|---------|-------|
| 1 | **Szybki wpis nad klawiaturą** – arkusz „+” podnosi się razem z klawiaturą (ZP-2) | telefon | pole i „Dodaj” widać od razu, bez przewijania | M |
| 2 | **Dolna belka: sześć równych pozycji, „+ Dodaj” bez koła** (ZP-1, wariant 1; jeśli „+” ma stać dokładnie na środku – wariant 2) | telefon | równa belka, nic nie „odstaje” | S |
| 3 | **Dotknięcie pustej osi proponuje „+ Blok o tej godzinie”** (ZP-3, wariant A) | telefon | nowy blok tam, gdzie patrzysz, bez szukania „+ Blok” | M |
| 4 | **Panel bloku: „Start” i „⋯” zawsze widoczne** (ZP-4.4, UX-TEL-1, UX-TEL-2) | telefon | start bloku bez przewijania 450 px; menu bloku bez znajomości gestu przytrzymania | M |
| 5 | **Sprawy: zwarty wiersz** (ZP-4.2) | telefon | 7 spraw na ekranie zamiast 4 | M |
| 6 | **Jedna reguła „Cofnij”** – po każdej zmianie planu dymek z „Cofnij”, jeden dymek naraz (UX-WSP-2, UX-TEL-6) | oba | wiesz, że zmiana się zapisała, i masz ją pod palcem | M |
| 7 | **„Dziś”: mniej pasów nad osią, nazwa zamiast liczb kosztu na niskich kafelkach** (ZP-4.1, ZP-4.3) | telefon | 1,6 godziny osi więcej (7 bloków zamiast 5); krótkie bloki mają nazwę | M |
| 8 | **Menu bloku: „Usuń” na końcu, objaśnienia podobnych czynności** (UX-WSP-6) | oba | trudniej usunąć blok zamiast go zacząć | S |
| 9 | **Pasek pulpitu: podpowiedzi przy ikonach, czytelna pauza, „Koniec pracy” dalej od „Skończyłem”** (UX-PC-10 – UX-PC-13) | komputer | pasek da się zrozumieć bez prób | M |
| 10 | **Słowa: jedna nazwa „Do Skrzynki”, objaśnienia „G E B C” i liczb w miejscu, błąd pola pokazany raz** (UX-WSP-1, 3, 5) | oba | mniej zgadywania | M |

Najpoważniejsze jest (1): na prawdziwym iPhonie pole szybkiego wpisu wypada pod klawiaturą – to jedyne ustalenie z wagą „blokuje”.

---

## 2. Znane problemy (zgłoszone 5.12)

### ZP-1. Dolna belka nie jest wyśrodkowana, „+” odstaje

**Waga:** utrudnia · **Kryterium:** czytelność, spójność · **Ekran:** dolne menu telefonu (każdy ekran)

![Dolna belka dziś: „+” 33 px w lewo od środka ekranu](img/zp1-belka-przed.png)

**Co się dzieje.** Belka ma sześć pozycji: Dziś · Tydzień · **+** · Sprawy · Szukaj · Więcej. Pięć z nich dzieli miejsce po równo
(po 67 px), a „+” ma stałe 56 px i stoi jako trzecia – po lewej ma dwie pozycje, po prawej trzy. Środek „+” wypada więc na
161,6 px, a środek ekranu na 195 px: **33 px w lewo**. Do tego „+” jest kołem 40 px z obwódką, a pozostałe pozycje to ikona 20 px
z podpisem – koło jest dwa razy większe od sąsiadów, a mimo to nie stoi na środku, więc wygląda jak pomyłka, nie jak główny przycisk.

**Przyczyna w kodzie.** `src/mobile/app/Shell.tsx`, `BottomNav` (ok. linii 494–538): pozycje `NavButton` mają `flex-1`, przycisk
`phone-nav-quick` ma `w-[56px] shrink-0` i koło `h-[40px] w-[40px] rounded-full border`. Przy sześciu pozycjach (D823: „Szukaj”
jako szósta) środka belki po prostu nie ma – wypada między trzecią a czwartą pozycją.

**Warianty.**

![Trzy warianty belki obok stanu obecnego](img/zp1-belka-warianty.png)

| | Wariant 1 (polecany) | Wariant 2 | Wariant 3 |
|---|---|---|---|
| Układ | sześć równych pozycji; „+” to zwykła pozycja: znak „+” wielkości ikon i podpis „Dodaj”, w kolorze akcentu, bez koła | pięć pozycji, „+” w kole dokładnie na środku; „Szukaj” wraca do „Więcej” (i lupa w nagłówku „Spraw”) | pięć równych zakładek; „+” jako okrągły przycisk pływający nad belką, po prawej |
| Zalety | sześć jednakowych pól po 65 px – nie ma elementu, który „powinien” stać na środku; nic nie zmienia miejsca; „+” dalej wyróżnia kolor | klasyczny układ z dużym „+” na środku | „+” najbliżej kciuka; belka to same zakładki |
| Wady | „+” nadal nie jest na środku ekranu (środek pola 162,5 px – przy sześciu pozycjach środka nie ma), tylko przestaje to być widać; mniej rzuca się w oczy niż koło | „Szukaj” o jedno dotknięcie dalej – cofa Twoją decyzję z 3.12 | pływający przycisk zasłania kawałek osi i koliduje z okrągłym „pokaż menu” (ten sam róg); dochodzi nowy rodzaj elementu |
| Decyzje | zmienia wygląd „+” z D898 (koło 40 px); D823 bez zmian | zmienia D823 | zmienia D813 / D898 |
| Szacunek, ryzyko | S, małe (sam `Shell.tsx` i `phone.css`, testy `density.spec.ts`, `tel4.spec.ts`) | M, małe | M, średnie (schowane menu, tryb „Zaznacz”, arkusze) |

**Polecam wariant 1:** usuwa koło, które odstaje i zdradza brak środka, najmniejszą zmianą i bez ruszania „Szukaj”. Uczciwie:
wariant 1 niczego nie przesuwa – jeśli zależy Ci, żeby „+” stał **dokładnie na środku**, da to tylko wariant 2 (pięć pozycji).
W wariancie 3 pływający „+” zasłania prawy brzeg osi: pas pul, końcówki kafelków i napis „propozycja granicy 12:45”.

### ZP-2. Po „+” klawiatura zasłania pole szybkiego wpisu

**Waga:** blokuje (bez przewijania nie widać, co się pisze) · **Kryterium:** liczba kroków, informacja zwrotna · **Ekran:** arkusz „Szybki wpis” (telefon)

![Szybki wpis: pole wypada pod klawiaturą](img/zp2-wpis-przed.png)

**Co się dzieje.** Arkusz szybkiego wpisu jest przyklejony do dołu ekranu. Pole dostaje fokus od razu, iOS wysuwa klawiaturę – a
aplikacja nic o klawiaturze nie wie, więc arkusz zostaje pod nią. W symulacji (klawiatura 336 px) cały arkusz jest zasłonięty,
a pole leży 249 px poniżej górnej krawędzi klawiatury. Na prawdziwym iPhonie (Twoje zgłoszenie) iOS przesuwa stronę tylko
częściowo – stąd „trzeba przewinąć na sam dół”.

**Przyczyna w kodzie.** `QuickSheet` w `src/mobile/app/Shell.tsx` (ok. 562–594): `fixed inset-0 … justify-end`; w całym `src`
nie ma obsługi `visualViewport` ani wtyczki klawiatury Capacitora; `capacitor.config.json` ma `ios.contentInset: "never"`.
Ten sam brak dotyczy innych pól w arkuszach: w szkicu „+ Blok” pole „Długość” jest 121 px, a notatka 290 px pod klawiaturą;
notatka istniejącego bloku – 144 px.

**Propozycja (polecana): arkusz jedzie nad klawiaturę.**

![Szybki wpis po zmianie: arkusz nad klawiaturą](img/zp2-wpis-po.png)

W makiecie pole i „Dodaj” stoją ok. 50 px nad górną krawędzią klawiatury (dziś: ok. 250 px pod nią).

Jeden wspólny hak (`useKeyboardInset`): słucha `window.visualViewport` (zmiana wysokości = klawiatura), zapisuje wysokość klawiatury
w zmiennej CSS `--kb-inset`; arkusze (`QuickSheet`, `Sheet`, `BlockSheet`, okienko nowego bloku w „Tygodniu”) dostają
`bottom: var(--kb-inset)` i ograniczenie wysokości do widocznej części ekranu, a pole z fokusem jest przewijane w widok wewnątrz
arkusza. To czysta zmiana ekranów – trafi na telefon zwykłą aktualizacją ekranów (D833), bez nowego pliku `.ipa`.

Alternatywa: wtyczka `@capacitor/keyboard` z `resize: native` – iOS sam zmniejsza okno. Pewniejsza w działaniu, ale wymaga nowej
instalacji z AltStore i zmienia zachowanie wszystkich ekranów naraz.

**Pliki:** `src/mobile/app/Shell.tsx`, `src/renderer/components/sheet.tsx`, nowy `src/renderer/lib/useKeyboardInset.ts`,
`src/mobile/app/phone.css`; test E2E z symulowaną klawiaturą (zmiana `visualViewport`).
**Szacunek:** M · **Ryzyko:** średnie – emulator nie ma prawdziwej klawiatury, więc **potrzebny odbiór na iPhonie**
(do zrzutu ręcznego: arkusz „+” z klawiaturą, szkic „+ Blok” z fokusem w „Długość”, notatka bloku). · **Decyzje:** nie zmienia żadnej D.

### ZP-3. Dotknięcie wolnego pasa osi powinno dodać wydarzenie o tej godzinie

**Waga:** utrudnia · **Kryterium:** odkrywalność, liczba kroków, spójność („Tydzień” już tak działa) · **Ekran:** oś „Dziś” (telefon; komputer – niżej)

![Oś „Dziś” na telefonie: z czego składa się szerokość i gdzie dotknięcie nic nie robi](img/zp3-os-przed.png)

**Jak to rozumiem – proszę o potwierdzenie (pytanie 2).** Na telefonie oś ma trzy pionowe pasy: godziny (46 px), kafelki bloków
(265 px) i po prawej cztery kolorowe paski pul energii „G E B C” (34 px). „Wolny pas po prawej stronie bloków” może znaczyć:
(a) puste miejsce w godzinie, w której nie ma bloku; (b) wolne miejsce obok węższego bloku, gdy dwa bloki stoją obok siebie;
(c) kolorowe paski pul przy prawej krawędzi – wyglądają jak wolny pas, ale to wykres. Zakładam (a) i (b): **dotykasz pustego
miejsca osi na wysokości np. 17:15 i chcesz dostać nowy blok o 17:15.**

**Co się dzieje dziś.** Dotknięcie, podwójne dotknięcie i przytrzymanie pustej osi „Dziś” nie robią nic i nic nie mówią. Nowy blok
powstaje tylko z „+ Blok” (wtedy godzinę trzeba wpisać) – a przeciąganie po pustej osi, które działa myszą, na telefonie jest
przewijaniem. W „Tygodniu” dotknięcie pustej godziny otwiera arkusz nowego bloku, więc te dwa ekrany zachowują się odwrotnie.

**Przyczyna w kodzie.** To Twoja decyzja **D496** z 14.11 („goły klik w puste miejsce osi „Dziś” nie robi niczego”), podjęta dla
komputera, gdzie jest przeciąganie. Telefon ją odziedziczył: `TodayPage.tsx:1125` podaje osi `clickCreates={false}`, a
`Timeline.tsx` (ok. 636–646) tworzy blok tylko przy `clickCreates`.

**Warianty (telefon).**

![Warianty dodawania bloku dotknięciem osi](img/zp3-os-warianty.png)

- **A (polecany) – dwa dotknięcia.** Pierwsze dotknięcie pustego miejsca pokazuje w tym miejscu przerywany kafelek „+ Blok 17:15”
  (godzina przyciągnięta do kwadransa); dotknięcie go otwiera szkic bloku z tą godziną (z „Dodaj” / „Odrzuć”, jak dziś po „+ Blok”,
  D845); dotknięcie gdzie indziej albo przewinięcie – znika. Chroni przed przypadkowym blokiem przy przewijaniu (to był powód D496),
  a działa także w wolnym miejscu obok węższego bloku.
- **B – stały wąski pas „+” po prawej stronie kafelków** (ok. 30 px między kafelkami a pulami): dotknięcie pasa na wysokości
  godziny otwiera szkic bloku o tej godzinie, także tam, gdzie blok już stoi (blok równoległy). Zawsze widoczny i odkrywalny, ale
  zabiera kafelkom 30 px szerokości (265 → 235 px: „Zakupy spożywcze” już się ucina) i nachodzi na napisy przy prawej
  krawędzi („maksimum 19:00”, „propozycja granicy 12:45”).
- **C – jedno dotknięcie od razu otwiera szkic** (jak w „Tygodniu”). Najmniej kroków, największe ryzyko przypadkowych szkiców
  podczas przewijania; szkic nietknięty i tak znika bez śladu (D845).

**Komputer.** D496 zostaje (sam o nią prosiłeś); proponuję tylko podpowiedź: po zatrzymaniu myszy nad pustą osią cienka linia
z godziną i napisem „przeciągnij, żeby dodać blok” – dziś tę wskazówkę widać wyłącznie w pustym dniu (UX-PC-3).

**Pliki:** `src/renderer/features/plan/Timeline.tsx`, `gridDrag.tsx`, `src/renderer/features/today/TodayPage.tsx` (tylko za
`useCompact()`), testy `tests/web/tel6-touch.test.ts`, `tests/e2e-mobile/tel6.spec.ts`.
**Szacunek:** A – M, B – M, C – S · **Ryzyko:** średnie (gesty dotykowe: przewijanie, przytrzymanie, tryb „Zaznacz”) ·
**Decyzje:** A, B i C zmieniają **D496 dla telefonu** (nowa decyzja D; komputer bez zmian).

### ZP-4. Telefon: za dużo wolnego miejsca i przyciski nie tam, gdzie trzeba

**Co już zrobiono (1.49–1.51) i czego nie proponuję ponownie.** D898–D906 odchudziły górę i dół ekranu (pasek „Teraz” 40 px,
wiersz daty 40 px, menu 48 px, oś 44 px na godzinę, „3 dni” 48 px na godzinę, pola 34 px, „Gęsta” jako domyślna). Nie wracam do:
wysokości paska „Teraz”, wiersza daty i belki, skali osi, dwuwierszowego nagłówka „Tygodnia” z przełącznikiem widoku (D906),
rozmiaru pól (D903 czeka na Twój odbiór na iPhonie). Poniżej są miejsca, których tamte zmiany nie objęły, albo gdzie pomiar
pokazuje, że po nich nadal zostaje dużo pustego. Jedna rzecz wraca z nowym uzasadnieniem: wiersz sprawy (T4969 zmniejszyło go
do 84 px; pomiar pokazuje, że i tak mieszczą się tylko 4 sprawy).

**Zestawienie.**

| Ekran | Dziś (pomiar) | Po zmianie | Zysk |
|---|---|---|---|
| „Dziś” | nad osią do 233 px pasów; widać 10,0 h osi i 5 bloków | oś 70 px wyżej; widać 11,6 h i 7 bloków | +1,6 h osi |
| „Sprawy” | pierwszy wiersz na 264 px; wiersz 84–122 px; **4 sprawy z 15** | pierwszy wiersz na 199 px; wiersz 70 px; **7 spraw** | +3 sprawy na ekranie |
| „Tydzień · 3 dni” | nagłówek dni 136 px; widać 8,5 h; krótkie kafelki pokazują same liczby kosztu | nagłówek 67–80 px; widać do 9,9 h; na kafelkach nazwy | +1 do 1,4 h osi |
| Panel bloku | arkusz zasłania całą oś; „Start” 452 px poniżej dolnej krawędzi | „Start” w przyklejonej stopce | 0 przewijania do startu |
| „Kalendarz” | 334 px pustego ekranu pod siatką | pod siatką od razu lista dzisiejszego dnia | pusty obszar wykorzystany |
| „Więcej” | 8 wierszy u góry, 325 px pustego ekranu między listą a kciukiem | lista przy dolnej krawędzi | pozycje w zasięgu kciuka |
| Check-in planu porannego | krok ma 1234 px; „Zapisz” na 1426 px (dwa ekrany niżej) | krok 414 px; „Zapisz” na 606 px | wszystko na jednym ekranie |
| Rytuał zamknięcia | 1136 px; „Zamknij dzień” na samym końcu | „Zamknij dzień” przyklejone u dołu | przycisk zawsze widoczny |
| Pasek „Teraz” | „Bez bloku ▾” 145 px, obok ucięte „Start: Analiza raport…” | „Bez bloku ▾” 88 px, nazwa ma 204 px | „Start: Analiza raportu kwartaln…” |

#### ZP-4.1. „Dziś”: 233 px pasów nad osią

![„Dziś” – pasy nad osią i etykiety, które zabierają miejsce nazwom](img/zp4-dzis-przed.png)

Nad osią stoi pięć pasów: pasek „Teraz” (41), wiersz daty (40), karta „Plan poranny · do zrobienia” (52), wiersz budżetu (56 –
tekst „budżet pracy 2 h z 9 h · minimum regeneracji 1 h 30 min · pula projektów 4 h” łamie się na trzy linie, bo obok stoją
„Potwierdź (3)”, „▸” i „?”) oraz pusty wiersz „całodn.” (20). Na osi: napis kosztu „3 · 3 · 3 · 3” zabiera pół szerokości
jednowierszowego kafelka („Poranny przegląd…” ucięte), a etykieta „teraz 10:30” zasłania nazwę trwającego bloku.

![„Dziś” przed i po](img/zp4-dzis-po.png)

**Propozycja.** (a) Budżet w jednej linii krótszymi słowami (dotknięcie pokazuje pełne zdanie), „?” przeniesione na litery
„G E B C” (dotknięcie liter otwiera legendę – i tak jej dotyczą). Makieta pokazała, że gdy obok stoi „Potwierdź (3)”, nawet
krótsze zdanie ucina się przed „projekty 4 h” – przy wdrożeniu do wyboru: jeszcze krótsza forma („2 z 9 h · regen. 1 h 30 ·
proj. 4 h”) albo dwie linie tylko wtedy, gdy stoi „Potwierdź” (zysk 58 zamiast 70 px);
(b) karta planu porannego w stanie zwiniętym 36 px zamiast 52; (c) pusty wiersz „całodn.” schowany, wydarzenie całodniowe dodaje
się z „⋯” dnia („+ Wydarzenie całodniowe”) – dziś to niewidoczny przycisk na pustym pasku; (d) na kafelkach jednowierszowych
bez liczb kosztu (zostają na wyższych i w panelu bloku); (e) etykieta „teraz 10:30” w kolumnie godzin, nie na kafelku.
Razem oś zaczyna się 70 px wyżej: widać 11,6 h zamiast 10,0 h i 7 bloków zamiast 5 (ten sam stan ekranu, plan zwinięty).
Do dalszych oszczędności zostaje wiersz „Zwykły · pobudka · + Blok” (34 px).

**Pliki:** `src/renderer/features/today/TodayPage.tsx`, `MorningPlan`, `features/allday/`, `features/plan/Timeline.tsx`,
`TileCost.tsx`, `EnergyLanes.tsx`, `src/mobile/app/phone.css` – wszystko za `useCompact()` / `useDense()`.
**Szacunek:** M · **Ryzyko:** małe–średnie (testy `density.spec.ts` mierzą te wysokości) · **Decyzje:** zmienia szczegóły D898
(budżet w drugim wierszu z „?”) i D501 (napis kosztu na kafelku – tylko dla kafelków jednowierszowych telefonu).

#### ZP-4.2. „Sprawy”: cztery sprawy na ekranie

![„Sprawy” – co zajmuje miejsce](img/zp4-sprawy-przed.png)

Lista zaczyna się dopiero na 264 px: przełączniki, stały wiersz podpowiedzi („„!jutro” na końcu tytułu ustawia termin…”), licznik
„Dziś: 0 · 0 min  W tym tygodniu: 0 · 0 min” (to licznik próśb, ale nic o tym nie mówi – UX-WSP-4), filtry. Każda sprawa to
mały formularz: „▸” i pole wyboru zajmują 85 px przed tytułem, pole szacunku „10 min” ma własną linię, „Zaplanuj…” kolejną.
Wiersz ma 84–122 px, więc na ekranie mieszczą się **4 sprawy z 15** (w „Zwykłej” – 2).

![„Sprawy” przed i po](img/zp4-sprawy-po.png)

**Propozycja.** Wiersz jak w zwykłej liście zadań: pole wyboru · tytuł (do dwóch linii) · „…”; pod tytułem jedna szara linia
„10 min · termin za 3 dni” i po prawej „Zaplanuj”. Bez „▸” – sprawę i tak rozwija dotknięcie tytułu (D877); szacunek zmienia się
w rozwiniętej sprawie. Podpowiedź o „!jutro” przechodzi do pola nowego zadania (tam, gdzie się pisze). Licznik próśb chowa się,
gdy jest zerowy, a gdy coś liczy – dostaje słowo „Prośby”. W makiecie wiersz ma 70 px (z tytułem w dwóch liniach 89 px),
pierwszy stoi 65 px wyżej, a w całości widać **7 spraw zamiast 4**.

**Pliki:** `src/renderer/features/cases/CasesPage.tsx`, `CasesPanel.tsx`, `casesUi.ts`, `phone.css`; testy `tests/web/phone-*.test.ts`,
E2E `screens-n3b`. **Szacunek:** M · **Ryzyko:** średnie (dużo testów ekranów spraw) · **Decyzje:** zmienia układ wiersza
z D901 (T4969: szacunek jako pole w wierszu); D877 (dotknięcie rozwija) i D878 (pole „zrobione”) zostają; komputer bez zmian.

#### ZP-4.3. „Tydzień · 3 dni”: wysoki nagłówek, kafelki bez nazw

![„Tydzień · 3 dni” – nagłówek i kafelki](img/zp4-tydzien-przed.png)

Nagłówek dnia ma 136 px (data, typ dnia, „granica w toku”, „regeneracja 30 z 90 min” – po jednej–dwóch liniach na każdą rzecz).
Krótkie kafelki (15–30 min) pokazują **same liczby kosztu „3 · 3 · …” zamiast nazwy**, wąskie – „Anal…”.

![„Tydzień · 3 dni” przed i po](img/zp4-tydzien-po.png)

**Propozycja.** Nagłówek dnia w dwóch liniach (data + typ; jedna linia stanu), reszta po dotknięciu nagłówka (i tak otwiera
dzień). Na kafelkach niskich i wąskich nazwa zamiast liczb kosztu. Przełącznik widoku i tytuł zostają jak są (D906).
Makieta: nagłówek 67 px zamiast 136 i 9,9 h zamiast 8,5 h – ale tylko drobnym drukiem (data 11 px, plakietka typu 10 px).
Przy czytelnych 12 px plakietka spada do drugiej linii: nagłówek ok. 80 px, zysk ok. 1 h osi. Polecam tę drugą wersję.

**Pliki:** `src/renderer/features/week/WeekPage.tsx`, `DayGrid.tsx`, `weekText.ts`, `phone.css`. **Szacunek:** M ·
**Ryzyko:** małe · **Decyzje:** zmienia D501 dla kafelków telefonu; D875 (cele, legenda) i D906 zostają.

#### ZP-4.4. Panel bloku: „Start” pod zgięciem, panel zasłania oś

![Panel bloku: „Start” jest 452 px niżej](img/zp4-panel-bloku-przed.png)

Dotknięcie kafelka otwiera arkusz od 129 px do dołu ekranu – oś znika cała. Najczęstsza czynność („Start”) jest na końcu
przewijanej treści, 452 px poniżej krawędzi ekranu. Menu bloku (przenieś, kopiuj, zaparkuj…) otwiera tylko **przytrzymanie
kafelka** – w panelu nie ma do niego drogi (UX-TEL-1).

![Panel bloku przed i po](img/zp4-panel-bloku-po.png)

**Propozycja.** Przyklejona stopka arkusza z czynnościami bloku („Start” jako główny) i „⋯” w nagłówku arkusza otwierające to
samo menu co przytrzymanie. W makiecie w stopce stoją „Start” i „Przenieś na…”; „Usuń” zostaje w treści, daleko od „Start”.
**Pliki:** `src/renderer/features/plan/BlockEditor.tsx`, `today/TodayPage.tsx` (`CompactPanel`,
`BlockSheet`), `components/sheet.tsx`. **Szacunek:** M · **Ryzyko:** małe · **Decyzje:** nie zmienia D.

#### ZP-4.5. Pozostałe ekrany

- **„Kalendarz”** – pod siatką miesiąca 334 px pustego ekranu, dopóki nie dotkniesz dnia. Propozycja: po wejściu lista
  dzisiejszego dnia jest już rozwinięta (to samo, co po dotknięciu dziś), ale **bez** przewijania ekranu – dziś dotknięcie dnia
  przewija widok tak, że nazwa miesiąca i „‹ ›” wychodzą nad ekran (widać to na rysunku „Po”). S, `calendar/CalendarPage.tsx`;
  uzupełnia D864.

  ![„Kalendarz” przed i po](img/zp4-kalendarz-po.png)

- **„Więcej”** – osiem wierszy u góry ekranu, 325 px pustki nad belką; lista jest najdalej od kciuka, jak się da. Propozycja:
  lista dosunięta do dołu (nad belkę), u góry tytuł. S, `Shell.tsx` (`MoreScreen`).

  ![„Więcej” przed i po](img/zp4-wiecej-po.png)

- **Check-in planu porannego** – osiem kart po 134 px; „Zapisz” / „Pomiń” 1400 px niżej; rozwinięty check-in wypycha oś z ekranu
  na start dnia. Propozycja: jedno pytanie = jeden wiersz (nazwa po lewej, odpowiedzi po prawej): krok ma 414 px zamiast 1234
  i mieści się na jednym ekranie razem z „Zapisz” / „Pomiń”. Dzisiejszy pionowy słupek „nie / trochę / tak” wygląda zresztą na
  usterkę układu (przyciski 44 px zawijają się jeden pod drugim, choć w rzędzie zajmują 147 px). S–M, `today/MorningPlan`,
  `phone.css`; nie zmienia D879 / D888.

  ![Check-in przed i po](img/zp4-checkin-po.png)

- **Rytuał zamknięcia** – 1136 px, „Zamknij dzień” na samym końcu. Propozycja: „Zamknij dzień” przyklejone u dołu ekranu
  (z liczbą bloków do potwierdzenia, jeśli jeszcze jakieś zostały). S–M, `features/ritual/RitualPanel.tsx`.

  ![Rytuał: „Zamknij dzień” na końcu długiej karty](img/zp4-rytual-przed.png)

- **Pasek „Teraz”** – „Bez bloku ▾” rozciąga się na 145 px, a obok „Start: Analiza raport…” jest ucięte. Propozycja: „Bez bloku ▾”
  na szerokość napisu (88 px) – nazwa dostaje 204 px zamiast 147 („Start: Analiza raportu kwartaln…”). S,
  `src/renderer/widget/Bar.tsx` (`PhoneLine`), `phoneLine.ts`.

  ![Pasek „Teraz” przed i po](img/tel-pasek-teraz-po.png)

- **„Statystyki”** (ok. 400 px pustki przy małej liczbie danych), **„Ustawienia”** (13 589 px wysokości – spis treści jest, ale
  zwinięty), **„Szukaj”** (pełny ekran bez belki – UX-TEL-8): bez makiet, opisane w ustaleniach.

**Przyciski nie tam, gdzie kciuk.** Zebrane w jednym miejscu: „+ Blok” w prawym górnym rogu treści (ZP-3 daje drugą drogę);
„Zamknij” w „Szukaj” tylko w prawym górnym rogu (UX-TEL-8); „Start” na końcu panelu bloku (ZP-4.4); „Zapisz” check-inu i „Zamknij
dzień” rytuału na końcu długich kart; formularz „Zaplanuj…” wypada pod belkę (UX-TEL-7); „Usuń” tuż pod „Start” w menu bloku
(UX-WSP-6).

---

## 3. Ustalenia – komputer

### UX-PC-1. Po przeciągnięciu bloku nie widać „Cofnij”
**Waga:** utrudnia · **Kryterium:** informacja zwrotna i „Cofnij” · **Ekran:** „Dziś”, oś

![Przeciąganie bloku: po upuszczeniu nic nie potwierdza zmiany](img/pc-przeciaganie.png)

Po upuszczeniu bloku w nowym miejscu nie pojawia się dymek. „Cofnij” istnieje – jako linia nad osią (poza widokiem, gdy oś jest
przewinięta) i pod Ctrl+Z – ale nic o tym nie mówi. Po zmianie długości krawędzią nie ma żadnego potwierdzenia. Usunięcie bloku
daje dymek z „Cofnij”, więc trzy podobne czynności kończą się na trzy sposoby (UX-WSP-2).
**Propozycja:** po przeniesieniu i zmianie długości ten sam dymek co po usunięciu: „Przeniesiono „Ogród na balkonie” na 18:30 ·
Cofnij”. **Pliki:** `today/TodayPage.tsx`, `today/dayPush.ts`, `store/ui.ts` (`undoToast`). **Szacunek:** S · **Ryzyko:** małe ·
**Decyzje:** uzupełnia D635–D639 (stos „Cofnij”).

### UX-PC-2. Menu bloku: „Usuń” tuż pod „Start”, trzy podobne czynności bez wyjaśnienia
**Waga:** utrudnia · **Kryterium:** przewidywalność, błędy · **Ekran:** menu prawego przycisku na kafelku

![Menu bloku na komputerze](img/pc-menu-bloku.png)

Pierwsza pozycja to „Start”, druga „Usuń” – pomyłka o jeden wiersz kasuje blok zamiast go zacząć. „Usuń”, „Odwołaj” i „Zaparkuj”
brzmią podobnie i nie mają opisu. „Wariant” i „Rutyna” bywają wyszarzone bez powodu (na telefonie powód stoi pod pozycją).
**Propozycja:** „Usuń” na końcu, po kresce, w kolorze ostrzeżenia; pod „Odwołaj” i „Zaparkuj” szara linijka mówiąca jednym
zdaniem, co stanie się z blokiem (słowami ze słownika); powód wyłączenia pod pozycją jak na telefonie.
**Pliki:** `features/plan/groupMenu.ts`, `components/ContextMenu.tsx`. **Szacunek:** S · **Ryzyko:** małe (testy menu liczą
kolejność) · **Decyzje:** nie zmienia D.

### UX-PC-3. Gesty myszy na osi są nie do odkrycia
**Waga:** utrudnia · **Kryterium:** odkrywalność · **Ekran:** „Dziś”, „Tydzień”, lista F1

![Podpowiedź o przeciąganiu widać tylko w pustym dniu](img/pc-pusty-dzis.png)
![Lista F1: same klawisze](img/pc-skroty.png)

Przeciągnięcie po pustej osi (nowy blok), prawy przycisk (menu), Ctrl+klik (zaznaczanie), dwuklik na nazwie i F2 (zmiana nazwy),
Ctrl+C / Ctrl+V (kopiowanie bloków) – wskazówka o przeciąganiu jest tylko w pustym dniu, lista F1 ma same klawisze, a F2 i
Ctrl+C / Ctrl+V nie ma w niej wcale.
**Propozycja:** w F1 część „Mysz” (pięć wierszy) i brakujące skróty; podpowiedź przy zatrzymaniu myszy nad pustą osią (ZP-3).
**Pliki:** `lib/shortcuts.ts`, `features/plan/Timeline.tsx`. **Szacunek:** S · **Ryzyko:** małe · **Decyzje:** nie zmienia D.

### UX-PC-4. Błąd pola: czerwone dymki zostają i się piętrzą
**Waga:** utrudnia · **Kryterium:** informacja zwrotna, błędy · **Ekran:** każde pole (tu: „Dziś”)

![Trzy przypięte dymki błędu](img/pc-bledy.png)

Odrzucona wartość pola daje komunikat przy polu **i** czerwony dymek w rogu, który nie znika sam. Trzy pomyłki = trzy dymki,
które zasłaniają przyciski panelu. **Propozycja:** błąd pola tylko przy polu; dymek zostaje dla błędów, które nie mają swojego
pola (zapis, folder). **Pliki:** `components/fields.tsx` (`FieldShell`), `store/ui.ts`. **Szacunek:** S · **Ryzyko:** małe ·
**Decyzje:** zmienia D347 (powód pod polem „plus toast”).

### UX-PC-5. Liczby kosztu i litery „G E B C” bez opisu w miejscu
**Waga:** drobne · **Kryterium:** czytelność · **Ekran:** „Dziś”, „Tydzień”

![„Dziś”: liczby kosztu, litery pul, pasek okna](img/pc-dzis.png)

Kafelek pokazuje „9 · 3 · 3 · 0”, pas pul – „G E B C / przyjęte”. Legenda istnieje (przycisk „?” i okienko kosztu po kliknięciu
liczb), ale przy samych liczbach nic nie podpowiada, co znaczą. **Propozycja:** podpowiedź po najechaniu: „Głowa 9 · Emocje 3 ·
Bodźce 3 · Ciało 0”, na literach – pełne nazwy pul. **Pliki:** `features/plan/TileCost.tsx`, `EnergyLanes.tsx`,
`week/EnergyStrip.tsx`. **Szacunek:** S · **Ryzyko:** małe · **Decyzje:** nie zmienia D.

### UX-PC-6. Pasek u góry okna zajmuje trzy wiersze na każdym ekranie
**Waga:** drobne · **Kryterium:** czytelność (miejsce na treść) · **Ekran:** całe okno

Pasek „Teraz” w oknie głównym ma do trzech wierszy (ok. 100 px) także na ekranach, gdzie nic się w nim nie dzieje (Sprawy,
Statystyki, Ustawienia). Da się go schować (▲, Ctrl+\\), ale trzeba o tym wiedzieć. **Propozycja:** poza „Dziś” pasek w jednej linii
(jak zwinięty pasek telefonu), rozwijany kliknięciem. **Pliki:** `app/App.tsx` (`WindowHead`), `widget/Bar.tsx`.
**Szacunek:** M · **Ryzyko:** średnie (pasek ma dużo stanów) · **Decyzje:** dotyka D564 (układ paska) – do rozważenia, nie pilne.

### UX-PC-7. „Tydzień”: ucięte godziny i skróty myślowe w nagłówku dnia
**Waga:** utrudnia · **Kryterium:** czytelność · **Ekran:** „Tydzień”

![„Tydzień” przy 1280 px](img/pc-tydzien.png)
![„Tydzień” przy 860 px](img/pc-tydzien-860.png)

Przy 1280 px godziny na kafelkach są ucinane („08:0…”), przy 860 px uciętych tekstów jest 16. Nagłówek dnia mówi
„granica: brak danych” i „regeneracja ✓ 300 z 90 min” – nie wiadomo, czy 300 z 90 to dobrze. **Propozycja:** w wąskiej kolumnie
kafelek pokazuje nazwę, godzinę tylko gdy mieści się cała (zawsze jest w podpowiedzi); „regeneracja 300 min ✓ (minimum 90)”,
„granica: —”. **Pliki:** `week/DayGrid.tsx`, `week/weekText.ts`. **Szacunek:** S–M · **Ryzyko:** małe · **Decyzje:** nie zmienia D.

### UX-PC-8. „Sprawy”: licznik bez opisu, każdy wiersz to formularz
**Waga:** utrudnia · **Kryterium:** czytelność, przewidywalność · **Ekran:** „Sprawy” → Listy

![„Sprawy” na komputerze](img/pc-sprawy.png)

Ramka „Dziś: 0 · 0 min  W tym tygodniu: 3 · 1 h  Ania: 3 · 1 h” to licznik próśb, ale stoi bez słowa „prośby” tuż nad listą
„Dziś · 55 min”, która liczy co innego. Każdy wiersz ma zawsze otwarte pola (tytuł, szacunek), więc kliknięcie w wiersz zaczyna
edycję zamiast go wybrać. **Propozycja:** „Prośby – dziś: 0 · w tym tygodniu: 3 (1 h) · Ania: 3 (1 h)”; pola wiersza jako tekst,
który staje się polem po kliknięciu (jak nazwa bloku na kafelku). **Pliki:** `features/cases/CasesPage.tsx`.
**Szacunek:** S (licznik), M (wiersz) · **Ryzyko:** średnie dla wiersza · **Decyzje:** nie zmienia D.

### UX-PC-9. „Niezamknięte dni”: cztery przyciski, nie wiadomo, co który zrobi
**Waga:** utrudnia · **Kryterium:** przewidywalność · **Ekran:** karta „Niezamknięte dni” rano

![„Niezamknięte dni”](img/pc-niezamkniete.png)

„Jak zapisano · Popraw · Wolne · Nie pamiętam” i dopisek „skutek: bez zmian”. Trzeba zgadywać, czym „Wolne” różni się od
„Nie pamiętam” i co się stanie z ocenami dnia. **Propozycja:** jedno zdanie skutku pod każdym przyciskiem albo w podpowiedzi
(co stanie się z planem, ocenami i passą – słowami ze słownika); „skutek” → „co się zmieni”. **Pliki:** `features/today/` (karta niezamkniętych dni), `features/help/glossary.ts`.
**Szacunek:** S · **Ryzyko:** małe · **Decyzje:** nie zmienia D (same słowa).

### UX-PC-10. Pasek pulpitu: ikony bez podpowiedzi, niewidoczny uchwyt
**Waga:** utrudnia · **Kryterium:** odkrywalność, dostępność · **Ekran:** pasek pulpitu

![Pasek pulpitu w spoczynku](img/pc-pasek-spoczynek.png)

„↗” (okno główne), „×” (schowaj; z Shift – zakończ) i uchwyt „⠿” nie mają podpowiedzi po najechaniu (ma ją tylko „×” i zasłania
nią sąsiadów). Uchwyt do przesuwania widać dopiero po najechaniu, kontrast 2,1 : 1. „↗” i „×” mają 20 × 20 px. Dwuklik paska
(D560) nie jest opisany nigdzie. Panel ikony ma za to stopkę ze słowami („↗ Otwórz okno główne · ▣ Pasek pulpitu: schowaj ·
⏻ Zakończ aplikację”) – to dobry wzór.

![Panel ikony: stopka ze słowami](img/pc-panel-ikony.png)

**Propozycja:** zwykłe podpowiedzi (`title`) na wszystkich przyciskach paska słowami ze stopki panelu, z dopiskiem o dwukliku;
uchwyt stale widoczny (kontrast ≥ 3 : 1); „↗” i „×” 24 × 24. **Pliki:** `widget/Bar.tsx`, `widget/DesktopBarApp.tsx`,
`shared/theme.ts`. **Szacunek:** S · **Ryzyko:** małe (pasek: przegląd xhigh) · **Decyzje:** nie zmienia D229 ani D558–D560.

### UX-PC-11. Pasek, blok trwa: „Koniec pracy” obok „Skończyłem: …”
**Waga:** utrudnia · **Kryterium:** przewidywalność, błędy · **Ekran:** pasek pulpitu i panel

![Pasek, gdy blok trwa](img/pc-pasek-blok-trwa.png)

Dwa przyciski o prawie tym samym znaczeniu stoją obok siebie: jeden kończy blok, drugi cały dzień pracy.
**Propozycja:** „Koniec pracy” → „Kończę pracę na dziś” i przeniesienie do „⋯” albo na koniec wiersza, za kreską.
**Pliki:** `widget/Bar.tsx`, `shared/widget.ts`. **Szacunek:** S · **Ryzyko:** małe · **Decyzje:** zmienia układ z D564 / D666
(kolejność przycisków paska).

### UX-PC-12. Pasek, pauza: nagłówek „Bez bloku” i dwa razy „Wznów”
**Waga:** utrudnia · **Kryterium:** informacja zwrotna · **Ekran:** pasek pulpitu

![Pasek w pauzie](img/pc-pasek-pauza.png)

Blok jest w pauzie, a nagłówek mówi „Bez bloku”; „Wznów” jest w dwóch miejscach. **Propozycja:** nagłówek „Pauza: Pisanie
raportu kwartalnego · 12 min”, jedno „Wznów”. **Pliki:** `shared/widget.ts`, `widget/Bar.tsx`. **Szacunek:** S–M ·
**Ryzyko:** średnie (stany paska) · **Decyzje:** nie zmienia D.

### UX-PC-13. Pasek „⋯”: niejasne nazwy, brak potwierdzeń
**Waga:** utrudnia · **Kryterium:** przewidywalność, informacja zwrotna · **Ekran:** menu „⋯” paska

![Menu „⋯” paska](img/pc-pasek-menu.png)

„Odcinam się” nie mówi, co zrobi (chowa pasek i wycisza powiadomienia) ani na jak długo. „Wypite” powtarza przycisk „💧 wypite” i nie ma „Cofnij”.
„Mniej pytań” zmienia się w „Jest lepiej” bez żadnego potwierdzenia. Z rozwinięcia wraca się dwoma kliknięciami.
**Propozycja:** szara linijka pod pozycją (co się stanie i do kiedy), po przełączeniu linia
„Włączono „Mniej pytań” · Cofnij”, „Wypite” tylko w jednym miejscu. **Pliki:** `widget/Bar.tsx`, `shared/widget.ts`.
**Szacunek:** S–M · **Ryzyko:** małe · **Decyzje:** nie zmienia D (słowa i potwierdzenia).

### UX-PC-14. Okno „Do skrzynki”: znika bez potwierdzenia, składnia nieobjaśniona
**Waga:** utrudnia · **Kryterium:** informacja zwrotna, odkrywalność · **Ekran:** okno szybkiego zapisu (Win+Alt+N)

![Okno „Do skrzynki”](img/pc-do-skrzynki.png)

Po Enter okno znika – nic nie mówi, że zapisało. Dopiski „!jutro”, „@pt”, „30m” działają, ale okno o nich nie wspomina; skrót
otwierający okno widać tylko w Ustawieniach i F1. Przy wklejonej liście Esc ma dwa znaczenia. **Propozycja:** szara linia pod
polem „!jutro – termin · @pt – dzień · 30m – czas”, po zapisie pół sekundy „✓ W Skrzynce” przed zamknięciem.
**Pliki:** `widget/QuickApp.tsx`, `main/windows/quickWindow.ts`. **Szacunek:** S · **Ryzyko:** małe · **Decyzje:** nie zmienia D.

### UX-PC-15. Ta sama czynność pod różnymi nazwami (pasek, panel, menu ikony)
**Waga:** drobne · **Kryterium:** spójność

„↗” / „Otwórz okno główne”; „Pasek pulpitu: schowaj” / „Schowaj pasek” / pole wyboru „Pasek pulpitu”; powiadomienie „Rytuał
zamknięcia” / linia „Rytuał”. **Propozycja:** jedna nazwa na czynność (ze stopki panelu). **Pliki:** `widget/Bar.tsx`,
`widget/PanelApp.tsx`, `main/tray.ts`, `shared/widget.ts`. **Szacunek:** S · **Ryzyko:** małe.

### UX-PC-16. Wąskie okno (860 px): panel bloku zostawia osi 190 px
**Waga:** drobne · **Kryterium:** czytelność · **Ekran:** „Dziś” z otwartym panelem bloku

![„Dziś” przy 860 px](img/pc-860.png)

Przy 860 px panel bloku zabiera tyle, że oś ma ok. 190 px, nazwy są ucięte, a „⋯” spada do drugiego wiersza.
**Propozycja:** poniżej ok. 1000 px panel bloku jako nakładka nad osią (oś zostaje na całą szerokość). Skala 125 / 150 % i
1366 × 768 nie dały osobnych problemów. **Pliki:** `today/TodayPage.tsx`, `components/ui.tsx` (`SIDE_PANEL_WIDTH`).
**Szacunek:** M · **Ryzyko:** średnie.

### UX-PC-17. Klawiaturą nie da się dojść do bloków na osi
**Waga:** drobne · **Kryterium:** dostępność · **Ekran:** „Dziś”

Dwadzieścia naciśnięć Tab od wejścia na „Dziś” kończy się w menu bocznym; strzałki na zaznaczonym kafelku nic nie robią.
**Propozycja:** oś jako jeden przystanek Tab, strzałki ↑ ↓ przechodzą między blokami, Enter otwiera panel.
**Pliki:** `features/plan/Timeline.tsx`, `lib/useSelection.ts`. **Szacunek:** M · **Ryzyko:** małe.

### UX-PC-18. Powiadomienia Windows i menu ikony – do zrzutu ręcznego
**Waga:** do oceny po zrzutach · **Kryterium:** odkrywalność, spójność

Narzędzia nie pokażą powiadomień systemowych. Z kodu: sześć rodzajów (5 min przed blokiem, twardy koniec projektów, energia na
poziomie rezerwy, plan poranny, rytuał zamknięcia, folder niedostępny), wszystkie ciche i bez przycisków – „Zacznij” trzeba
kliknąć dopiero w panelu, który otwiera powiadomienie. Menu ikony: „Otwórz okno główne”, „Pasek pulpitu” (pole wyboru),
„Zakończ aplikację”. **Proszę o zrzuty:** jedno powiadomienie „za 5 min”, menu prawego przycisku ikony, pasek pulpitu obok
innego okna (D229).

### Dobre wzory na komputerze (do powielenia, nie do zmiany)

![Rytuał: podpowiedzi klawiszy w samej karcie](img/pc-rytual.png)

Karta rytuału pokazuje swoje klawisze w miejscu użycia; pusty dzień podpowiada, jak dodać blok; stopka panelu ikony nazywa
ikony słowami; lista F1 jest kompletna dla klawiszy okna (poza F2 i Ctrl+C / V).

---

## 4. Ustalenia – telefon

### UX-TEL-1. Gesty bez żadnej podpowiedzi
**Waga:** utrudnia · **Kryterium:** odkrywalność · **Ekran:** „Dziś”, „Tydzień”, „Kalendarz”

![Tryb skupienia: nic nie mówi, jak wrócić](img/tel-skupienie.png)

Przytrzymanie kafelka (menu bloku, przenoszenie), dwukrotne dotknięcie wiersza daty (tryb skupienia – chowa górę i belkę),
przesunięcie belki w dół, przytrzymanie dnia w „Kalendarzu” – żaden z tych gestów nie jest nigdzie opisany. Menu bloku nie ma
innej drogi niż przytrzymanie. **Propozycja:** „⋯” w nagłówku panelu bloku (ZP-4.4); pozycja „Gesty” w „Więcej” (krótka lista
z rysunkami); przy pierwszym wejściu w tryb skupienia dymek „Dotknij dwa razy daty, żeby wrócić”.
**Pliki:** `today/TodayPage.tsx`, `mobile/app/Shell.tsx`, `features/help/`. **Szacunek:** M · **Ryzyko:** małe ·
**Decyzje:** nie zmienia D900 (gest zostaje).

### UX-TEL-2. Panel bloku zasłania oś, „Start” pod zgięciem
Opis i makieta: ZP-4.4. **Waga:** utrudnia · **Kryterium:** liczba kroków.

### UX-TEL-3. Menu bloku: 16 pozycji, końcowe ucięte, „Usuń” pod „Start”
**Waga:** utrudnia · **Kryterium:** błędy, czytelność · **Ekran:** arkusz menu bloku (po przytrzymaniu)

![Menu bloku na telefonie](img/tel-menu-bloku.png)

Arkusz ma 16 pozycji jednym ciągiem; ostatnie wypadają poza ekran, a nic nie pokazuje, że listę da się przewinąć. „Usuń” stoi
zaraz pod „Start”. **Propozycja:** jak UX-WSP-6 („Usuń” na końcu, po kresce), grupy z odstępem, cień u dołu, gdy lista jest
dłuższa niż ekran. **Pliki:** `features/plan/groupMenu.ts`, `components/sheet.tsx` (`SheetMenu`). **Szacunek:** S · **Ryzyko:** małe.

### UX-TEL-4. Blok trwa: napis „Przesuń resztę o 60 min” wychodzi poza przycisk i ekran
**Waga:** utrudnia · **Kryterium:** czytelność · **Ekran:** „Dziś”, gdy blok trwa dłużej, niż planowano

![Napis wychodzi poza przycisk](img/tel-blok-trwa.png)

**Propozycja:** przycisk zawija tekst albo krócej: „Przesuń resztę +60 min”. **Pliki:** `today/TodayPage.tsx` (karta przesunięcia),
`phone.css`. **Szacunek:** S · **Ryzyko:** małe.

### UX-TEL-5. Po przeniesieniu bloku palcem nic nie potwierdza zmiany
**Waga:** utrudnia · **Kryterium:** informacja zwrotna i „Cofnij”

Jak UX-PC-1: po przeniesieniu „Cofnij” jest tylko w linii nad osią (zwykle poza widokiem) i w „⋯ → Cofnij ostatnią zmianę”;
po rozciągnięciu krawędzi – nigdzie na widoku; dymek po szybkim wpisie nie ma „Cofnij”. Rozwiązanie wspólne: UX-WSP-2.

### UX-TEL-6. Dymki stoją 20 s jeden na drugim i zasłaniają oś
**Waga:** utrudnia · **Kryterium:** informacja zwrotna, czytelność · **Ekran:** każdy

![Dwa dymki nad belką](img/tel-dymki.png)

Dymek z „Cofnij” stoi 20 s (D862). Dwie zmiany pod rząd = dwa dymki, razem ok. 130 px osi albo formularza pod spodem.
**Propozycja:** jeden dymek naraz – nowy zastępuje stary (stare „Cofnij” zostaje w „⋯ → Cofnij ostatnią zmianę”); przesunięcie
dymka w bok go zamyka. **Pliki:** `store/ui.ts`, `mobile/app/Shell.tsx` (`Toasts`). **Szacunek:** S–M · **Ryzyko:** małe ·
**Decyzje:** nie zmienia D862 (20 s zostaje), dopowiada regułę o liczbie dymków.

### UX-TEL-7. „Zaplanuj…” w „Sprawach”: formularz wypada pod belkę
**Waga:** utrudnia · **Kryterium:** czytelność, liczba kroków

![Formularz „Zaplanuj” pod dolnym menu](img/tel-zaplanuj.png)

Formularz rozwija się w wierszu sprawy i przy dolnych sprawach ląduje pod belką – trzeba przewijać, żeby zobaczyć „Zaplanuj”.
**Propozycja:** „Zaplanuj” otwiera arkusz od dołu (jak inne okna telefonu). **Pliki:** `features/cases/CasesPage.tsx`,
`PlanAxis.tsx`. **Szacunek:** S–M · **Ryzyko:** małe.

### UX-TEL-8. „Szukaj”: pełny ekran bez belki, wyjście tylko w górnym rogu
**Waga:** utrudnia · **Kryterium:** przewidywalność, zasięg kciuka

![„Szukaj” bez dolnego menu](img/tel-szukaj.png)

„Szukaj” jest pozycją belki, ale po dotknięciu belka znika, a jedyne wyjście to „Zamknij” w prawym górnym rogu – najdalej od
kciuka. **Propozycja:** belka zostaje widoczna pod „Szukaj” (aktywna pozycja „Szukaj”), tak jak pod innymi ekranami.
**Pliki:** `mobile/app/Shell.tsx`, `features/search/Palette.tsx`. **Szacunek:** S · **Ryzyko:** małe (klawiatura – razem z ZP-2).

### UX-TEL-9. Pasek „Teraz”: „Bez bloku ▾” zabiera miejsce nazwie
Opis i makieta: ZP-4.5. **Waga:** drobne · **Kryterium:** czytelność.

![Pasek „Teraz”](img/tel-pasek-teraz.png)

### UX-TEL-10. Bez sieci widać tylko „↑ 1”
**Waga:** utrudnia · **Kryterium:** informacja zwrotna · **Ekran:** pasek „Teraz”, panel bloku

![Bez sieci: samo „↑ 1”](img/tel-brak-sieci.png)

Po zapisie bez sieci w rogu stoi „↑ 1”; znaczenie jest tylko w opisie dla czytnika ekranu. W panelu bloku nic nie mówi, że
zapis czeka na wysłanie. **Propozycja:** „Bez sieci · 1 czeka” (gdy mieści się) i jednorazowy dymek „Zapisane na telefonie –
wyślę, gdy wróci sieć”. **Pliki:** `mobile/app/PhoneSettings.tsx` (`syncShort`), `mobile/changeText.ts`.
**Szacunek:** S · **Ryzyko:** małe · **Decyzje:** uzupełnia D849 / D868.

### UX-TEL-11. Błąd pola pokazany dwa razy
**Waga:** drobne · **Kryterium:** błędy, czytelność

![Ten sam błąd przy polu i w czerwonej ramce](img/tel-blad-pola.png)

„Nie ma takiej godziny.” stoi przy polu i drugi raz w czerwonej ramce, która nachodzi na etykietę. Rozwiązanie: UX-WSP-5.

### UX-TEL-12. Tekst 130 %: na kafelkach zostaje jedna litera
**Waga:** utrudnia · **Kryterium:** dostępność · **Ekran:** „Dziś”, „Tydzień”

![Rozmiar tekstu 130 %](img/tel-tekst-130.png)

Przy „Rozmiar tekstu: 130 %” kafelek pokazuje „P…”, „Ś…” (resztę zabiera godzina i koszt), data w wierszu daty jest ucięta,
widok tygodnia jest szerszy niż ekran. Systemowy rozmiar tekstu iOS nie działa na aplikację, a powiększanie dwoma palcami jest
wyłączone (`maximum-scale=1`). **Propozycja:** przy 115 / 130 % kafelek bez liczb kosztu, godzina tylko gdy jest miejsce;
data krócej („sob. 5.12”). **Pliki:** `mobile/textSize.ts`, `features/plan/Timeline.tsx`, `today/PhoneDayRow.tsx`.
**Szacunek:** S–M · **Ryzyko:** małe · **Decyzje:** uzupełnia D863.

### UX-TEL-13. Pola dotyku mniejsze niż 44 pt
**Waga:** drobne (do potwierdzenia na iPhonie) · **Kryterium:** dostępność

Uchwyt chowania belki ma pole 88 × 7 pt; okrągły „pokaż menu” 40 pt; „⌃” 44 × 39; pole pobudki 76 × 34 i inne pola 34 pt (D903
– czeka na Twój odbiór); „schowaj pule” 22 × 44; kafelek 15-minutowy ma 20 pt wysokości. **Propozycja:** uchwyt belki z polem
dotyku 120 × 20 pt (w górę, nad treść); reszta po Twojej ocenie na iPhonie – jeśli trafiasz bez pudła, zostaje.
**Pliki:** `mobile/app/Shell.tsx`, `phone.css`. **Szacunek:** S · **Ryzyko:** małe · **Decyzje:** dotyka T4902 (uchwyt nigdy nad
pozycjami menu – zostaje), D903.

### UX-TEL-14. Czytnik ekranu: arkusze nie są oknami, belka bez nazwy
**Waga:** drobne · **Kryterium:** dostępność

Arkusze od dołu nie mają roli okna ani zatrzymania fokusu (Tab przechodzi przez 14 elementów pod arkuszem); belka (`<nav>`) nie
ma nazwy; przełącznik powiadomień nie ma nazwy; „⋯” dnia nazywa się „Więcej” – jak pozycja belki. **Propozycja:** `role="dialog"`,
`aria-modal`, fokus w arkuszu; `aria-label="Menu główne"`; „⋯” dnia → „Menu dnia”. **Pliki:** `components/sheet.tsx`,
`mobile/app/Shell.tsx`, `mobile/app/PhoneSettings.tsx`, `today/PhoneDayRow.tsx`. **Szacunek:** S · **Ryzyko:** małe (reguły CSS
gęstości wybierają po `role='dialog'` – sprawdzić `phone.css`).

### UX-TEL-15. Kontrast poniżej 4,5 : 1
**Waga:** drobne · **Kryterium:** dostępność

„Dodaj” w arkuszach 2,6–3,7 : 1; aktywne „Dziś” na belce 3,3 : 1; „Kopiuj” 4,1 : 1. **Propozycja:** pary dopisane do
`contrastPairs` i rozjaśnione. **Pliki:** `shared/theme.ts`. **Szacunek:** S · **Ryzyko:** małe.

### UX-TEL-16. Puste stany: skrót komputera na telefonie, „Dziś” bez wskazówki
**Waga:** drobne · **Kryterium:** błędy i puste stany · **Ekran:** „Sprawy”, „Dziś”, „Statystyki”

![Puste „Sprawy” ze skrótem Win+Alt+N](img/tel-puste-sprawy.png)

Puste „Sprawy” radzą skrót „Win+Alt+N” (wbrew D866 – bez klawiszy na telefonie); pusty „Dziś” nie mówi, jak dodać blok; puste
„Statystyki” używają słów z silnika. **Propozycja:** telefon: „…wpiszesz tutaj albo przyciskiem „+” na dole”; „Dziś”: „Dotknij
osi albo „+ Blok”, żeby dodać pierwszy blok”. **Pliki:** `features/cases/CasesPage.tsx:213`, `today/TodayPage.tsx`,
`stats/StatsPage.tsx`. **Szacunek:** S · **Ryzyko:** małe.

### UX-TEL-17. Objaśnienia pojęć niedostępne z „Więcej”
**Waga:** drobne · **Kryterium:** odkrywalność

Na komputerze „Jak to działa” (słownik: pule, rezerwa, granica…) jest w menu pomocy i pod F1; na telefonie „Więcej” nie ma takiej
pozycji (słownik da się znaleźć tylko przez „Szukaj”, jeśli zna się słowo). **Propozycja:** pozycja „Jak to działa” w „Więcej”
(razem z „Gesty” – UX-TEL-1). **Pliki:** `mobile/app/Shell.tsx` (`MORE_PAGES`), `features/help/`. **Szacunek:** S–M.

### UX-TEL-18. „osoba: ?:” przed prośbą bez osoby
**Waga:** drobne · **Kryterium:** czytelność · **Ekran:** „Sprawy”

Prośba bez wybranej osoby zaczyna się od „osoba: ?: Pomóc przy…”, filtr nazywa się „osoba: ? 3”. **Propozycja:** bez przedrostka,
gdy osoby nie ma; filtr „bez osoby”. **Pliki:** `features/cases/casesView.ts`, `CasesPage.tsx`. **Szacunek:** S (oba urządzenia).

### UX-TEL-19. Nowe zadanie z „+” ląduje w Skrzynce bez śladu
**Waga:** drobne · **Kryterium:** informacja zwrotna

Po „Dodaj” arkusz znika, dymek mówi, że zapisano, ale nie ma „Cofnij” ani „Pokaż”; w „Sprawach” nowa pozycja niczym się nie
wyróżnia. **Propozycja:** dymek „Dodano do Skrzynki · Cofnij · Pokaż”. **Pliki:** `mobile/app/Shell.tsx`, `widget/QuickApp.tsx`.
**Szacunek:** S.

### Co na telefonie działa dobrze

Bezpieczne obszary (nic nie wchodzi pod wycięcie ani pod dolny pas), układ poziomy, duży telefon (430 × 932), długie nazwy
w „Agendzie” (zawijają się), wspólna reguła 44 pt dla przycisków przez niewidoczne pole dotyku.

---

## 5. Ustalenia wspólne

### UX-WSP-1. Jedna funkcja, cztery nazwy
**Waga:** drobne · **Kryterium:** spójność komputer ↔ telefon

„Szybki wpis” (arkusz telefonu), „Do skrzynki” (okno komputera), „+ Skrzynka” (pasek), „Szybki wpis do Skrzynki” (opis „+” na
belce). **Propozycja:** wszędzie „Do Skrzynki” (przycisk: „+ Do Skrzynki”). **Pliki:** `widget/QuickApp.tsx`, `widget/Bar.tsx`,
`mobile/app/Shell.tsx`, `lib/shortcuts.ts`. **Szacunek:** S · **Decyzje:** słowa z D813 / D847.

### UX-WSP-2. „Cofnij” po zmianie – cztery różne zachowania
**Waga:** utrudnia · **Kryterium:** informacja zwrotna i „Cofnij”

| Czynność | Co widać dziś |
|---|---|
| usunięcie bloku | dymek z „Cofnij” |
| przeniesienie bloku | linia „Cofnij” nad osią (często poza widokiem) |
| zmiana długości krawędzią | nic |
| szybki wpis | dymek bez „Cofnij” |

**Propozycja:** jedna reguła – każda zmiana planu jednym ruchem kończy się dymkiem „co się stało · Cofnij” (komputer 5 s,
telefon 20 s), jeden dymek naraz (UX-TEL-6); linie nad osią zostają dla zmian grupowych. **Pliki:** `store/ui.ts`,
`today/TodayPage.tsx`, `today/dayPush.ts`, `week/DayGrid.tsx`. **Szacunek:** M · **Ryzyko:** małe (stos „Cofnij” już jest,
dochodzi tylko pokazanie) · **Decyzje:** uzupełnia D635–D639, D862.

### UX-WSP-3. Słowa-skróty bez objaśnienia w miejscu
**Waga:** utrudnia · **Kryterium:** czytelność

„G E B C”, „przyjęte”, „granica: brak danych”, „skutek”, „propozycja granicy 12:45”, „3 · 3 · 3 · 3”. Słownik istnieje
(`features/help/glossary.ts`), ale trzeba po niego iść (F1 / Ctrl+K; na telefonie – UX-TEL-17). **Propozycja:** te same hasła
słownika jako podpowiedź w miejscu: na komputerze po najechaniu, na telefonie po dotknięciu słowa z kropkowanym podkreśleniem
(tak już działa tekst budżetu). **Pliki:** `features/help/glossary.ts`, wspólny mały komponent `Term`. **Szacunek:** M · **Ryzyko:** małe.

### UX-WSP-4. Licznik próśb w „Sprawach” bez słowa „prośby”
Opis: UX-PC-8, ZP-4.2. **Waga:** drobne · **Szacunek:** S.

### UX-WSP-5. Błąd pola pokazany dwa razy
Opis: UX-PC-4, UX-TEL-11. **Waga:** utrudnia (komputer – piętrzące się dymki), drobne (telefon) · **Szacunek:** S ·
**Decyzje:** zmienia D347.

### UX-WSP-6. Groźna czynność zaraz pod najczęstszą
Opis: UX-PC-2, UX-TEL-3. „Usuń” jako druga pozycja menu bloku, zaraz pod „Start”. **Waga:** utrudnia · **Szacunek:** S.

### UX-WSP-7. Pusta oś „Dziś” nie reaguje i nic nie mówi
Opis: ZP-3 (telefon – dotknięcie; komputer – podpowiedź przy myszy). **Waga:** utrudnia.

### Zgodność z zasadami produktu

Nie znalazłem miejsca, w którym aplikacja coś twardo blokuje (D72) – ostrzeżenia zawsze mają drogę dalej. Pasek pulpitu
w testach nie wychodził nad inne okna, ale tego narzędzia na Linuksie nie potwierdzą (D229 – do zrzutu ręcznego). Asystenta AI
nie ma. Żadna propozycja z tego raportu tych zasad nie narusza.

---

## 6. Proponowane paczki wydań

Po 2–3 zadania na paczkę (D413). Paczki w jednej kolumnie robi jedna sesja po kolei; kolumny mogą iść równolegle, bo dotykają
różnych plików. Do `main` scala naraz jedna sesja.

| Paczka | Zadania | Główne pliki | Przegląd kodu | Sesja |
|---|---|---|---|---|
| **A. Telefon: belka i klawiatura** | ZP-1 (belka), ZP-2 (arkusze nad klawiaturą), UX-TEL-8 (belka pod „Szukaj”) | `mobile/app/Shell.tsx`, `components/sheet.tsx`, `phone.css` | high | 1 |
| **B. Telefon: oś i panel bloku** | ZP-3 (dotknięcie osi), ZP-4.4 + UX-TEL-1 (stopka i „⋯” panelu), UX-WSP-6 (menu bloku – oba urządzenia) | `plan/Timeline.tsx`, `plan/gridDrag.tsx`, `today/TodayPage.tsx`, `plan/groupMenu.ts` | xhigh (oś dnia, gesty) | 2 |
| **C. „Cofnij” i dymki** | UX-WSP-2 (jedna reguła), UX-TEL-6 (jeden dymek), UX-WSP-5 (błąd pola raz) | `store/ui.ts`, `components/fields.tsx`, `today/dayPush.ts` | high | 3 |
| **D. Pasek pulpitu i „Do Skrzynki”** | UX-PC-10 (podpowiedzi, uchwyt), UX-PC-11–13 (pauza, „Koniec pracy”, „⋯”), UX-PC-14 + UX-WSP-1 (okno i nazwa) | `widget/Bar.tsx`, `shared/widget.ts`, `widget/QuickApp.tsx` | xhigh (pasek) | 4 |
| **E. Telefon: miejsce** (po B) | ZP-4.1 („Dziś”), ZP-4.2 („Sprawy”), ZP-4.3 („Tydzień · 3 dni”) | `today/TodayPage.tsx`, `cases/CasesPage.tsx`, `week/WeekPage.tsx`, `phone.css` | high | 2 |
| **F. Telefon: reszta miejsca** (po A) | ZP-4.5 (Kalendarz, Więcej, check-in, rytuał, pasek „Teraz”), UX-TEL-7 („Zaplanuj” jako arkusz), UX-TEL-4 | `calendar/`, `ritual/`, `today/MorningPlan`, `Shell.tsx` | high | 1 |
| **G. Słowa i objaśnienia** (po C) | UX-WSP-3 (objaśnienia w miejscu), UX-PC-3 (F1: mysz), UX-PC-8/9, UX-TEL-16–19 (puste stany, „osoba: ?”) | `help/glossary.ts`, `lib/shortcuts.ts`, teksty ekranów | medium–high | 3 |
| **H. Dostępność i wąskie okno** (po D) | UX-TEL-12–15 (tekst 130 %, pola dotyku, czytnik, kontrast), UX-PC-7, UX-PC-16–17 | `shared/theme.ts`, `components/sheet.tsx`, `week/DayGrid.tsx` | high | 4 |

Kolejność wydań, którą polecam: **A → B → C → E → D → F → G → H**. A i B zamykają Twoje cztery zgłoszenia poza audytem miejsca;
C daje najwięcej na obu urządzeniach małym kosztem.

---

## 7. Pytania do Ciebie

Przy każdym pierwsza odpowiedź jest polecana. Pytania 1–4 zadaję od razu (klikalne); pozostałe wrócą w komunikacie „Przed etapem”
paczki, której dotyczą.

1. **Belka (ZP-1):** wariant 1 – sześć równych pozycji, „+ Dodaj” bez koła *(polecany)* · wariant 2 – pięć pozycji, „+” na
   środku, „Szukaj” w „Więcej” · wariant 3 – pływający „+” · zostaje jak jest.
2. **Dotknięcie osi (ZP-3):** A – dwa dotknięcia: „+ Blok 17:15”, potem szkic *(polecany)* · B – stały pas „+” po prawej ·
   C – jedno dotknięcie od razu otwiera szkic · chodziło mi o coś innego (opiszę).
3. **Klawiatura (ZP-2):** poprawka w ekranach, bez nowej instalacji *(polecana)* · wtyczka klawiatury i nowy plik z AltStore.
4. **Od czego zacząć:** paczki A i B równolegle *(polecane)* · tylko A · najpierw C („Cofnij”) · inna kolejność.
5. **Wiersz sprawy (ZP-4.2):** zwarty wiersz bez pola szacunku *(polecany)* · zwarty, ale szacunek zostaje w wierszu · bez zmian.
6. **Liczby kosztu na niskich kafelkach telefonu (ZP-4.1, ZP-4.3):** schować, nazwa ważniejsza *(polecane)* · zostawić.
7. **Pusty wiersz „całodn.” (ZP-4.1):** schować, dodawanie z „⋯” dnia *(polecane)* · zostawić.
8. **Błąd pola (UX-WSP-5):** tylko przy polu, bez dymka *(polecane)* · dymek znika po 6 s · bez zmian.
9. **„Koniec pracy” na pasku (UX-PC-11):** do „⋯” pod nazwą „Kończę pracę na dziś” *(polecane)* · zostaje, ale na końcu wiersza ·
   bez zmian.
10. **Nazwa (UX-WSP-1):** wszędzie „Do Skrzynki” *(polecane)* · wszędzie „Szybki wpis” · bez zmian.

### Do zrzutu ręcznego (proszę przy okazji)

1. iPhone: arkusz „+” z wysuniętą klawiaturą (ZP-2) – stan dziś, potem po poprawce.
2. iPhone: dolna belka na Twoim telefonie (model i wersja iOS) – czy „+” wygląda jak na rysunku ZP-1.
3. iPhone: szkic „+ Blok” z fokusem w polu „Długość” i notatka bloku z klawiaturą.
4. iPhone: czy trafiasz w pola 34 pt (pobudka, godziny – D903) i w uchwyt belki.
5. Windows: jedno powiadomienie „za 5 min”, menu prawego przycisku ikony, pasek pulpitu obok innego okna.
6. Windows: dwuklik paska (D560) – co się dzieje u Ciebie; w emulacji wynik nie był pewny.

### Jak powtórzyć zrzuty

```
npm run build
RD_PRZEGLAD=<folder> xvfb-run -a npx playwright test tests/e2e/przeglad-pc-okno.spec.ts tests/e2e/przeglad-pc-pasek.spec.ts --output=<folder>/pw
RD_PRZEGLAD=<folder> npx playwright test -c playwright.mobile.config.ts tests/e2e-mobile/przeglad-tel-*.spec.ts --output=<folder>/pw-tel
node scripts/przeglad-mark.mjs <plan.json>   # ramki i zestawienia „przed → po”
```
