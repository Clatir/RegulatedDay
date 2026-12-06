# Raport ciągu autonomicznego – paczki C, E, D, F, G, H (D974)

Ciąg: paczki C → E → D → F → G → H przeglądu intuicyjności (D955, `docs/plan.md`), jednym ciągiem, bez pytań (D974).
Zrzuty ekranu: `docs/raport-autonomiczny/*.png` (dane z testów, bez danych użytkownika). Na GitHubie obrazki widać przy podglądzie pliku.

## Podsumowanie (6.12, koniec ciągu)
Wszystkie sześć paczek wydanych: **1.56.0 → 1.61.0** (PR #149–#154), każda z kompletem 7 plików wydania; telefon pobiera nowe ekrany sam – część natywna bez zmian, bez AltStore.
- **Do Ciebie (najważniejsze):** przejrzyj **D975–D1011** niżej („Decyzje przyjęte bez pytania”) – każda ma warianty, powód wyboru i sposób cofnięcia, przy wyglądzie zrzuty „przed → po”. Gdzie się nie zgadzasz – napisz numer D, poprawka będzie nową decyzją.
- **Odbiór na Windows i iPhonie:** `docs/odbior.md` – 1.56.0-CD.1–4, 1.58.0-PD.1–6, 1.60.0-SO.1–4, 1.61.0-DW.1–3 oraz TEL-15 … TEL-20.
- **Do oceny przy odbiorze:** wyłączony „Dodaj” na telefonie (D1008 – mniejsza różnica włączony/wyłączony), nakładka panelu w wąskim oknie (D1010 – widoczna tylko przy małym obszarze roboczym), liczby kosztu w „3 dni” (F).
- **Co poszło nie tak:** w C scaliłem PR przy przerwanym, a nie zielonym CI (CI na main przeszło; od tej pory sprawdzam `success`). Kilka przebiegów CI przerwały testy zależne od dnia tygodnia, pory i marginesu ekranu WebKit – poprawione w testach (T5327–T5330), aplikacja bez zmian. W H CI złapało dwa błędy, których lokalny Linux/Chromium nie widzi: dwa pliki różniące się tylko wielkością liter (build Windows i iPhone; lint łapie to teraz na Linuksie – T5533) i Tab w arkuszach telefonu w WebKit (fokus wychodził z arkusza – T5534); oba poprawione przed scaleniem.
- **Uwagi na później:** sekcja na końcu – drobiazgi, których nie poprawiałem (bez testu albo poza zakresem paczki), m.in. systemowy rozmiar tekstu iOS (zmiana natywna).

## Stan w skrócie
| Paczka | Wersja | Stan | PR | Odbiór |
|---|---|---|---|---|
| C. „Cofnij” i dymki | 1.56.0 | **wydana** 6.12 0:28 (7 plików) | [#149](https://github.com/Clatir/RegulatedDay/pull/149) | 1.56.0-CD.1–4, TEL-15.1–3 |
| E. Telefon: miejsce | 1.57.0 | **wydana** 6.12 1:45 (7 plików) | [#150](https://github.com/Clatir/RegulatedDay/pull/150) | TEL-16.1–16.5 |
| D. Pasek pulpitu i „Do Skrzynki” | 1.58.0 | **wydana** 6.12 3:36 (7 plików) | [#151](https://github.com/Clatir/RegulatedDay/pull/151) | 1.58.0-PD.1–6, TEL-17.1 |
| F. Telefon: reszta miejsca | 1.59.0 | **wydana** 6.12 5:24 (7 plików) | [#152](https://github.com/Clatir/RegulatedDay/pull/152) | TEL-18.1–18.5 |
| G. Słowa i objaśnienia | 1.60.0 | **wydana** 6.12 6:19 (7 plików) | [#153](https://github.com/Clatir/RegulatedDay/pull/153) | 1.60.0-SO.1–4, TEL-19.1–19.3 |
| H. Dostępność i wąskie okno | 1.61.0 | **wydana** 6.12 8:19 (7 plików) | [#154](https://github.com/Clatir/RegulatedDay/pull/154) | 1.61.0-DW.1–3, TEL-20.1–20.3 |

## Decyzje przyjęte bez pytania (do przejrzenia)
Każda: numer D, pytanie, warianty, co wybrałem i dlaczego, jak to cofnąć; przy wyglądzie – zrzut „przed → po”.

### Paczka C
**D975 – jedna reguła „Cofnij”.** Pytanie: co pokazać po przeniesieniu bloku, zmianie długości krawędzią i szybkim wpisie (dziś: linia nad osią, nic, dymek bez „Cofnij”) i jak długo.
Warianty: (a) dymek „co się stało · Cofnij” po każdej zmianie jednym ruchem, czas jak przy usunięciu – komputer 10 s, telefon 20 s;
(b) to samo, ale komputer 5 s (propozycja z raportu przeglądu); (c) bez zmian.
Wybrałem **(a)**: jedno zachowanie dla wszystkich zmian, a 10 s to czas, który już znasz z usuwania – krótszy czas zmieniałby też usuwanie.
Przeniesienie, które kładzie blok na inne, zostaje linią nad osią z „Rozsuń” (ma więcej przycisków niż dymek); rozsunięcia i zmiany grupowe – linie jak dotąd.
Cofnięcie: nowa decyzja – np. „komputer 5 s” to jedna stała w kodzie.

**D976 – jeden dymek „Cofnij” naraz.** Pytanie: co z dymkami, gdy zmiany idą jedna po drugiej (dziś na telefonie dwa dymki po 20 s zasłaniają ok. 130 px).
Warianty: (a) nowy dymek z „Cofnij” zastępuje stary na obu urządzeniach, na telefonie także zwykły dymek, przesunięcie palcem w bok zamyka; (b) tylko telefon; (c) bez zmian.
Wybrałem **(a)**: raport proponował „jeden dymek naraz” jako część jednej reguły „Cofnij”; starsza zmiana dalej jest do cofnięcia (Ctrl+Z, „⋯ → Cofnij ostatnią zmianę”).
Czerwony błąd, który czeka na „×”, zostaje. Cofnięcie: nowa decyzja – ograniczenie do telefonu to jeden warunek.

Przed (zrzuty z przeglądu intuicyjności): ![Dwa dymki na telefonie](../przeglad-intuicyjnosci/img/tel-dymki.png)
![Komputer: przeciągnięcie bez potwierdzenia](../przeglad-intuicyjnosci/img/pc-przeciaganie.png)

Po (telefon, dwa usunięcia pod rząd – jeden dymek): ![Jeden dymek „Usunięty: Spacer · Cofnij”](raport-autonomiczny/C-tel-jeden-dymek-po.png)

Po (komputer): ![Przeniesiono „Ogród na balkonie” na 16:30 · Cofnij](raport-autonomiczny/C-pc-przeniesienie-po.png)

**D981 – pole, które znika razem z błędem.** Pytanie (wyszło w przeglądzie kodu): po zdjęciu czerwonego dymka z D959 okienko zamknięte kliknięciem obok, gdy pole „Koniec” ma złą wartość, zapisywało stare godziny i nic nie mówiło dlaczego.
Warianty: (a) w tym jednym przypadku jeden czerwony dymek z powodem, znika sam po 6 s; (b) okienko nie zamyka się, dopóki pole jest błędne; (c) cisza.
Wybrałem **(a)**: (b) blokowałoby zamknięcie (D72), (c) gubi informację. Dotyczy tylko okienka nowego bloku w „Tygodniu” i panelu/szkicu bloku w „Dziś”, i tylko odmowy w tym samym ruchu, który zamyka (powód, który już stał pod polem, nie wraca dymkiem); „Anuluj”, „Odrzuć”, Esc, „po bloku” – bez dymka. Pierwsze, szersze podejście (pamiętanie odmów do zniknięcia pola) w przeglądzie kodu dawało nieaktualne komunikaty, więc zostało uproszczone.
Cofnięcie: nowa decyzja – wyłączenie to jeden przełącznik pola.

D959 (błąd pola tylko pod polem) to decyzja użytkownika z 5.12 – nie wymagała rozstrzygnięcia. Przed: ![Trzy dymki błędu](../przeglad-intuicyjnosci/img/pc-bledy.png)
Po: komunikat „Nie ma takiej godziny.” tylko pod polem „Początek”, bez czerwonego dymka w rogu (dymek w rogu na zrzucie to „Cofnij” po pominięciu pytań porannych):
![Błąd pola pod polem](raport-autonomiczny/C-pc-blad-pola-po.png)

### Paczka E
D956–D958 i D973 to Twoje decyzje z 5.12; poniżej tylko to, co rozstrzygnąłem sam.

**D977 – kilka bloków w tle naraz.** Pytanie z planu: gdy w tle grupy stoją dwa bloki lub więcej – paski obok siebie czy jeden pasek z liczbą.
Warianty: (a) każdy blok w tle ma własny wąski pasek, paski obok siebie w kolejności startu, linia „w tle: 2 bloki · do HH:MM”; (b) jeden pasek z cyfrą „2”.
Wybrałem **(a)**: każdy pasek pokazuje swój czas (bloki w tle kończą się o różnych porach), a dotknięcie paska otwiera właściwy blok – w (b) trzeba by dodatkowego wyboru. Pasy są wąskie (pole dotyku dzielone), więc więcej niż trzy naraz robi się ciasne – to rzadkie (limit grupy N).
Cofnięcie: nowa decyzja – wariant (b) to zmiana w `axisStrips.ts`.
Przyjęty (paski obok siebie) i odrzucony (jeden pasek z cyfrą – narysowany tylko na potrzeby zrzutu):

| Przyjęty: dwa paski | Odrzucony: jeden pasek „2” |
|---|---|
| ![Dwa paski obok siebie](raport-autonomiczny/E-d977-paski-przyjete.png) | ![Jeden pasek z liczbą](raport-autonomiczny/E-d977-jeden-pasek-odrzucone.png) |

**D978 – „Dziś”: linia budżetu, legenda, karta planu, „teraz”.** Pytanie: jak odzyskać miejsce nad osią (raport ZP-4.1 a, b, e) bez gubienia informacji.
Wybrałem: linia budżetu krótkimi słowami „2 z 9 h · regen. 1 h 30 · proj. 4 h” (pełne zdanie po dotknięciu, najwyżej dwie linie, gdy obok stoi „Potwierdź (N)”); „?” legendy zamienione na litery „G E B C” nad pasami pul (dotknięcie otwiera legendę); zwinięta karta planu porannego ok. 36 px; etykieta „teraz HH:MM” w kolumnie godzin. Warianty odrzucone: schowanie linii budżetu w „⋯” (gubi stałą informację), osobny przycisk legendy (zabiera miejsce).
Wynik: oś zaczyna się o 268 px zamiast 332 px – widać 11,05 h zamiast 9,6 h (iPhone 13, „Gęsta”).
Cofnięcie: każda z czterech zmian osobno (nowa decyzja).

**D979 – zwarty wiersz sprawy.** Pytanie: jak ułożyć wiersz „Spraw” bez pola szacunku (D956), żeby zmieściło się 7 spraw.
Wybrałem: pole wyboru · tytuł (do dwóch linii) · „…”; pod tytułem szara linia „10 min · termin za 3 dni”, po prawej „Zaplanuj”; bez „▸” (dotknięcie tytułu rozwija); podpowiedź „!jutro … @pt” przy polu nowego zadania; licznik „Prośby” tylko, gdy coś liczy. Wariant odrzucony: tytuł w jednej linii z wielokropkiem (długie nazwy nieczytelne).
Wynik: 7 całych wierszy bez przewijania (zapas 12 px). Kompromis – patrz „Uwagi na później” (pole dotyku tytułu w „Gęstej”).

**D980 – nagłówek „3 dni”.** Pytanie: nagłówek dnia w „Tydzień · 3 dni” zajmował ok. 130 px drobnym drukiem.
Wybrałem: dwie linie drukiem 12 px – data z typem dnia i jedna linia stanu („granica w toku”, „wolne”); reszta po dotknięciu nagłówka; ok. 80 px.
Wariant odrzucony: jedna linia (gubi stan dnia).

**D986 – pigułka godzin przy przeciąganiu.** Pytanie (wyszło w pracy): kafelek nie ma już godzin (D973), więc w trakcie przeciągania nie było widać, dokąd jedzie blok.
Wybrałem: nad kafelkiem mała pigułka „09:30–10:00”, znika po puszczeniu. Wariant odrzucony: godziny na kafelku tylko w trakcie przeciągania (kafelek zmienia wysokość treści pod palcem).

Przed → po (iPhone 13, dane testowe, 9:30):

| Ekran | Przed | Po |
|---|---|---|
| „Dziś” | ![Dziś przed](raport-autonomiczny/E-dzis-przed.png) | ![Dziś po](raport-autonomiczny/E-dzis-po.png) |
| „Sprawy” | ![Sprawy przed](raport-autonomiczny/E-sprawy-przed.png) | ![Sprawy po](raport-autonomiczny/E-sprawy-po.png) |
| „Tydzień · 3 dni” | ![3 dni przed](raport-autonomiczny/E-3dni-przed.png) | ![3 dni po](raport-autonomiczny/E-3dni-po.png) |

### Paczka D
D960 i D961 to Twoje decyzje z 5.12. D982–D985 przyjąłem na podstawie propozycji z raportu przeglądu (UX-PC-10 – UX-PC-14):
- **D982** – każdy przycisk paska ma podpowiedź słowami ze stopki panelu ikony, uchwyt ⠿ stale widoczny, „↗” i „×” 24×24 px. Wariant odrzucony: tylko ikony z większym polem (dalej trzeba zgadywać).
- **D983** – w pauzie nagłówek „Pauza: <nazwa> · 12 min” zamiast „Bez bloku”, „Wznów” w jednym miejscu.
- **D984** – w „⋯” szara linijka pod „Odcinam się” (co zrobi i do kiedy), „Włączono „Mniej pytań” · Cofnij”, „Wypite” w jednym miejscu, powrót z rozwinięcia jednym kliknięciem.
- **D985** – w okienku „Do Skrzynki” linia „!jutro – termin · @pt – dzień · 30m – czas” i pół sekundy „✓ W Skrzynce” po Enter. Wariant odrzucony: dymek „Cofnij” w okienku (okienko znika – dymek nie miałby gdzie stać).

**D987 – szczegóły paska (pytania wykonawcy).** (1) Zwinięta linia paska na telefonie mówiła „Koniec pracy” – teraz „Kończę pracę na dziś”, jak w „⋯”. (2) W ciszy nocnej pasek nie ma „⋯”, więc „Koniec pracy” zostaje w wierszu – inaczej nie byłoby go wcale. (3) „Wypite”: D984 zostawiało je tylko w wierszu, a kropla stoi tylko, gdy woda jest należna – poza tym z paska nie dałoby się zapisać wody; teraz „Wypite” jest w „⋯”, gdy wiersz nie ma kropli (zawsze jedna droga). (4) Podpowiedź to linia w samym pasku, nie dymek systemowy – pasek nie może mieć dymków (D229).
Cofnięcie: każdy punkt osobno, nowa decyzja.

**D988 – drobne zachowania z przeglądu kodu D.** (1) Klik „Mniej pytań”, gdy tryb już jest włączony (pasek pokazywał stary stan), nic nie robi i nie daje „Cofnij” – wcześniej „Cofnij” wyłączało tryb włączony przed kliknięciem. (2) Przez pół sekundy „✓ W Skrzynce” pole nie przyjmuje klawiszy – pisanie zaraz po Enter (np. do aplikacji pod spodem) nie robi drugiej sprawy. (3) Nagłówek pauzy bez minut, gdy nie wiadomo, od kiedy trwa. (4) „Wypite” w „⋯” stoi na końcu ostatniego wiersza; gdy woda jest należna (kropla w wierszu), jego miejsce zostaje puste – żeby nic nie wjeżdżało pod kursor (wcześniej mogło tam wjechać „Kończę pracę na dziś”); przy wyłączonym module wody „Wypite” nie ma. (5) Przy otwartym „⋯” wiersz nie skacze – zostaje „Wznów: <nazwa>”, a linia pauzy w „⋯” ma tylko „Zaparkuj”.
Warianty odrzucone: (1) linia „„Mniej pytań” jest już włączone” – zbędny komunikat; (2) okienko znika od razu bez „✓” – D985.

Przed (pasek z 5.12, ten sam scenariusz testu): blok trwa, pauza, rozwinięte „⋯”:
![Pasek: blok trwa – przed](raport-autonomiczny/D-pasek-blok-trwa-przed.png)
![Pasek: pauza – przed](raport-autonomiczny/D-pasek-pauza-przed.png)
![Pasek: „⋯” – przed](raport-autonomiczny/D-pasek-wiecej-przed.png)
Po (1.58.0, ten sam scenariusz):
![Pasek: blok trwa – po (bez „Koniec pracy” w wierszu)](raport-autonomiczny/D-pasek-blok-trwa-po.png)
![Pasek: pauza – po](raport-autonomiczny/D-pasek-pauza-po.png)
![Pasek: „⋯” – po („Kończę pracę na dziś” w „⋯”, puste miejsce „Wypite”, gdy kropla należna)](raport-autonomiczny/D-pasek-wiecej-po.png)
![Pasek: podpowiedź po najechaniu na „×” – w pasku, nie w dymku systemu](raport-autonomiczny/D-pasek-podpowiedz-po.png)
![Okienko „Do Skrzynki” – po: linia podpowiedzi słów pod polem](raport-autonomiczny/D-skrzynka-okienko-po.png)

### Paczka F
Raport przeglądu zostawił pytania F „na Przed etapem”; rozstrzygnąłem je sam według propozycji z makietami (ZP-4.5, UX-TEL-4, UX-TEL-7) i uwagi z paczki E:
- **D989 – „Kalendarz”:** dzisiejsza lista rozwinięta od razu pod siatką; dotknięcie dnia nie przewija ekranu (nazwa miesiąca i „‹ ›” zostają). Odrzucone: pustka 334 px do pierwszego dotknięcia.
- **D990 – „Więcej”:** lista dosunięta do dołu nad belkę (kciuk), tytuł u góry. Odrzucone: lista u góry (325 px pustki nad belką).
- **D991 – check-in:** pytanie w jednym wierszu, odpowiedzi „nie / trochę / tak” w rzędzie; krok z „Zapisz” / „Pomiń” na jednym ekranie. Odrzucone: karty po 134 px („Zapisz” 1400 px niżej).
- **D992 – rytuał:** „Zamknij dzień” przyklejone u dołu, z liczbą bloków do potwierdzenia. Odrzucone: przycisk na końcu karty 1136 px.
- **D993 – pasek „Teraz”:** „Bez bloku ▾” na szerokość napisu, nazwa obok dostaje resztę (zrobione po paczce D – te same pliki).
- **D994 – „Zaplanuj…” w „Sprawach”:** arkusz od dołu zamiast formularza w wierszu (wypadał pod belkę).
- **D995 – blok trwa dłużej:** „Przesuń resztę +60 min”, zawija się w przycisku. Odrzucone: tylko zawijanie starego napisu (dłuższy przycisk).
- **D996 – „3 dni”:** gdzie cztery liczby kosztu się nie mieszczą, słupki pul jak w „Dziś”. Odrzucone: zostawić ucięte liczby.
Bez zmian w tej paczce (bez makiet w raporcie, do „Uwag”): „Statystyki” przy małej liczbie danych, długie „Ustawienia”.
Cofnięcie: każda decyzja osobno.

Przed (zrzuty i makiety z przeglądu intuicyjności): ![Kalendarz](../przeglad-intuicyjnosci/img/zp4-kalendarz-po.png) ![Więcej](../przeglad-intuicyjnosci/img/zp4-wiecej-po.png) ![Check-in](../przeglad-intuicyjnosci/img/zp4-checkin-po.png) ![Rytuał](../przeglad-intuicyjnosci/img/zp4-rytual-przed.png) ![Zaplanuj](../przeglad-intuicyjnosci/img/tel-zaplanuj.png) ![Blok trwa](../przeglad-intuicyjnosci/img/tel-blok-trwa.png)
Po (1.59.0, dane testowe, iPhone 13):
![Kalendarz – po: lista dziś pod siatką od wejścia](raport-autonomiczny/F-kalendarz-po.png)
![Więcej – po: lista przy belce](raport-autonomiczny/F-wiecej-po.png)
![Plan poranny – po: pytanie w jednym wierszu, „Zapisz” na ekranie](raport-autonomiczny/F-checkin-po.png)
![Rytuał – po: „Zamknij dzień · 11 do potwierdzenia” przyklejone u dołu](raport-autonomiczny/F-rytual-po.png)
![Zaplanuj – po: arkusz od dołu](raport-autonomiczny/F-zaplanuj-po.png)
![Blok trwa dłużej – po: „Przesuń resztę +60 min” w karcie](raport-autonomiczny/F-blok-trwa-po.png)
![3 dni – po: słupki zamiast uciętych liczb](raport-autonomiczny/F-3dni-po.png)
![Pasek „Teraz” – po: „Bez bloku ▾” na szerokość napisu](raport-autonomiczny/F-pasek-teraz-po.png)

### Paczka G
Raport przeglądu zostawił G pytania „na Przed etapem”; rozstrzygnąłem je według jego propozycji:
- **D997 – objaśnienie w miejscu:** słowa „G E B C”, „przyjęte”, „granica”, „co się zmieni”, liczby kosztu – kropkowane podkreślenie, tekst ze słownika „Jak to działa” po najechaniu (komputer) albo dotknięciu (telefon). Odrzucone: tylko słownik pod F1.
- **D998 – F1 „Mysz”:** gesty myszy i brakujące F2, Ctrl+C / Ctrl+V w liście F1. Odrzucone: podpowiedź po zatrzymaniu myszy nad osią (jest już kolumna godzin „+ Blok”, D953).
- **D999 – licznik próśb na komputerze:** „Prośby – dziś: 0 · w tym tygodniu: 3 (1 h) · …”. Wiersz sprawy jako tekst zamieniany w pole – odłożone (ryzyko średnie).
- **D1000 – „Niezamknięte dni”:** pod każdym przyciskiem zdanie, co się zmieni (plan, oceny, passa); „skutek:” → „co się zmieni:”.
- **D1001 – puste stany telefonu** bez skrótu Win+Alt+N, z „+” i kolumną godzin; **D1002** – „Jak to działa” w „Więcej”; **D1003** – prośba bez osoby bez „osoba: ?:”, filtr „bez osoby”. UX-TEL-19 zamknęła już paczka C („Dodano do Skrzynki · Cofnij”); „Pokaż” – nie (dymek ma jedno działanie).
- **D1004 – liczby kosztu na kafelku** (zmienia D997 w tej części): bez kropkowanego podkreślenia – to przycisk zmiany kosztu; objaśnienie w podpowiedzi po najechaniu (komputer), na telefonie w „Jak to działa”. Odrzucone: podkreślenie na przycisku (gubiło dotychczasową podpowiedź „kliknij, aby zmienić”).

| Przed | Po |
|---|---|
| ![F1 – przed: bez gestów myszy](raport-autonomiczny/G-f1-przed.png) | ![F1 – po: F2, Ctrl+C, Ctrl+V i część „Mysz”](raport-autonomiczny/G-f1-mysz-po.png) |
| ![Sprawy – przed: licznik bez opisu](raport-autonomiczny/G-sprawy-przed.png) | ![Sprawy – po: „Prośby – …”, prośba „bez osoby”](raport-autonomiczny/G-sprawy-prosby-po.png) |
| ![Niezamknięte dni – przed](raport-autonomiczny/G-niezamkniete-przed.png) | ![Niezamknięte dni – po: zdanie pod każdym przyciskiem](raport-autonomiczny/G-niezamkniete-po.png) |
| ![Telefon, puste Sprawy – przed: Win+Alt+N](raport-autonomiczny/G-tel-puste-sprawy-przed.png) | ![Telefon, puste Sprawy – po: przycisk „+”](raport-autonomiczny/G-tel-puste-sprawy-po.png) |

![Objaśnienie na komputerze: „przyjęte” i „Granica” z kropkowanym podkreśleniem](raport-autonomiczny/G-objasnienie-po.png)
![Telefon: notka „przyjęte” po dotknięciu – w ekranie](raport-autonomiczny/G-tel-objasnienie-po.png)
![Telefon: pusty „Dziś” – podpowiedź pod panelem](raport-autonomiczny/G-tel-pusty-dzis-po.png)
![Telefon: „Więcej” – „Jak to działa” nad „Telefon i synchronizacja”, lista przy belce](raport-autonomiczny/G-tel-wiecej-po.png)

### Paczka H
Plan dawał H „pytania w Przed etapem”; rozstrzygnąłem je według propozycji raportu przeglądu:
- **D1005 – tekst 115 / 130 % na telefonie:** kafelek „Dziś” – nazwa najpierw, godziny i słupki kosztu tylko, gdy się mieszczą; nagłówek daty krótszy zamiast uciętego („Dziś, niedz. 6.12”); „Tydzień” nie szerszy niż ekran (już był – test pilnuje). Odrzucone: włączenie powiększania dwoma palcami (gesty osi); systemowy rozmiar tekstu iOS – zmiana natywna, poza paczką.
- **D1006 – kreska dolnego menu:** pole dotyku ok. 120 × 20 pt, w bok i w górę nad oś, nigdy nad pozycjami menu. Pozostałe małe pola (okrągły „pokaż menu”, „⌃”, pola 34 pt – D903) – bez zmian, do Twojej oceny na iPhonie.
- **D1007 – czytnik ekranu:** arkusze to okna z nazwą i fokusem w środku (wraca po zamknięciu), belka „Menu główne”, „⋯” dnia „Menu dnia”, przełącznik powiadomień z nazwą. Przy krótszym nagłówku daty czytnik słyszy widoczny tekst i resztę pełnej daty (sterowanie głosem trafia).
- **D1008 – kontrast:** pomiar w przeglądarce pokazał, że poniżej 4,5 : 1 był tylko **wyłączony** „Dodaj” (krycie 45–50 %: 2,6–3,7 : 1); aktywna pozycja belki (8,45) i „Kopiuj” (9,4–12) mają zapas – wartości z raportu przeglądu się nie powtórzyły. Wyłączony „Dodaj” ma teraz krycie 75 % (≥ 4,5 : 1); wszystkie pary dopisane do testu kontrastu. Do oceny: różnica między wyłączonym a włączonym jest mniejsza.
- **D1009 – „Tydzień” na komputerze:** godzina na kafelku cała albo wcale (zawsze w podpowiedzi); „regeneracja 300 min ✓ (minimum 90)”, „granica: —” (pełne zdanie w podpowiedzi). Siedem wąskich kolumn telefonu zostaje przy krótkim „✓ 95 z 90 min” (nowy zapis podnosił nagłówek ponad limit gęstości).
- **D1010 – wąskie okno:** poniżej 1000 px panel bloku „Dziś” jest nakładką nad prawą częścią osi. Uwaga: okno ma najmniej 1024 px, więc nakładka pojawi się tylko na małym obszarze roboczym (np. 1366 × 768 ze skalą 150 %).
- **D1011 – klawiatura na osi „Dziś”:** oś to jeden przystanek Tab, ↑ / ↓ przechodzą między blokami (z panelem), Enter otwiera panel; następny Tab – koszt tego bloku (jedyna droga z klawiatury do okienka kosztu – panel bloku nie ma pola kosztu), potem dalej. Wiersz w F1.

| Przed | Po |
|---|---|
| ![Telefon 130 % – przed: „P…”, ucięta data](raport-autonomiczny/H-tel-130-przed.png) | ![Telefon 130 % – po: pełne nazwy, „Dziś, niedz. 6.12”](raport-autonomiczny/H-tel-130-dzis-po.png) |
| ![Tydzień 1280 – przed: „08:0…”](raport-autonomiczny/H-tydzien-1280-przed.png) | ![Tydzień 1280 – po: godziny całe albo wcale, „(minimum 90)”, „granica: —”](raport-autonomiczny/H-tydzien-1280-po.png) |
| ![Tydzień 860 – przed](raport-autonomiczny/H-tydzien-860-przed.png) | ![Tydzień 860 – po](raport-autonomiczny/H-tydzien-860-po.png) |
| ![Dziś 860 – przed: oś 190 px](raport-autonomiczny/H-860-przed.png) | ![Dziś 860 – po: panel nakładką nad osią](raport-autonomiczny/H-860-panel-po.png) |

![Telefon: „Tydzień · 3 dni” przy 130 % – mieści się w ekranie](raport-autonomiczny/H-tel-130-tydzien-po.png)
![Telefon: pole dotyku kreski (czerwone) – nad osią, nie nad menu](raport-autonomiczny/H-tel-kreska-po.png)
![Telefon: wyłączony „Dodaj” – krycie 75 %](raport-autonomiczny/H-tel-arkusz-po.png)
![Komputer: oś „Dziś” – kafelek-przystanek z fokusem z klawiatury](raport-autonomiczny/H-os-klawiatura-po.png)

## Przebieg paczek
### C – 1.56.0
- 5.12 21:05 – start; wykonawca `wykonawca-sonnet` w osobnym drzewie. Przegląd kodu (high): 4 rundy (4. tylko na poprawkach, bo 3. znalazła poważny błąd).
  Najważniejsze znaleziska: dymek „Cofnij” zdejmował świeże ostrzeżenie z tej samej zmiany (teraz ostrzeżenie zostaje 1 s); odmowa pola przy zamknięciu
  okienka przepadała bez słowa (→ D981); „Cofnij” szybkiego wpisu na telefonie mówił „Cofnięto”, gdy nic nie cofnął; pierwsza wersja D981 pokazywała stare powody – uproszczona.
- Testy lokalne: jednostkowe zielone (poza znanym błędem piaskownicy), E2E komputera 203/203, E2E telefonu 148 zielonych (2 znane błędy piaskownicy: ikona 404).
- PR [#149](https://github.com/Clatir/RegulatedDay/pull/149): CI przerwane przez jeden chwiejny test telefonu (`axis-offer.spec.ts`, pomiar arkusza w trakcie animacji – 2,5 px przy tolerancji 2 px; ten sam rozrzut zmierzyłem na kodzie sprzed C).
  **Mój błąd:** scaliłem PR, nie sprawdziwszy, że przerwane CI to nie „zielone” (narzędzie czekania zakończyło się kodem 0). CI na `main` po scaleniu przeszło w całości, wydanie v1.56.0 opublikowane 6.12 0:28 z 7 plikami.
  Od teraz przed scaleniem sprawdzam `conclusion == success` przebiegu PR. Test poprawiony w paczce E (pomiar po animacji, T5411).
- Sprawdzone przy zrzutach: przeniesienie bloku na dziś, gdy prognoza stawia na tym miejscu niezaczęty miniony blok, daje linię nad osią „Nakłada się na 1 blok · Cofnij” (D708), a nie dymek – zgodnie z D975.

### E – 1.57.0
- 5.12 22:15 – start równolegle z przeglądem C: dwóch wykonawców `wykonawca-sonnet` (E1 „Dziś”, E2 „Sprawy” i „3 dni”), każdy we własnym drzewie. Przegląd kodu (high): 2 rundy na każdą część.
  Najważniejsze znaleziska: paski bloków w tle zamieniały się w kafelki podczas przeciągania i dzieliły kafelki według starego miejsca trzymanego bloku; pasek zasłaniał nazwę bloku z przodu; legenda zostawała otwarta po schowaniu pul; pole dotyku nazwy sprawy nachodziło na „Zaplanuj” (sąsiedni wiersz).
- Po połączeniu z C: jeden test C (`tel6`) szukał godziny na kafelku – teraz mówi ją pigułka (D986); poprawiony.
- Testy: jednostkowe zielone (poza znanym), E2E komputera 202, telefonu 160 (znane błędy piaskownicy: ikona 404, chwiejny „przytrzymanie bez ruchu”).
- PR [#150](https://github.com/Clatir/RegulatedDay/pull/150): 1. CI – 14 nowych testów padło w zadaniu iPhone (WebKit), bo pomocnik testów ustawiał wcięcia ekranu funkcją tylko Chromium; poprawione (T5412), 2. CI zielone („success” sprawdzone), scalona 6.12 1:42.

### D – 1.58.0
- 5.12 23:45 – start (wykonawca `wykonawca-opus`, drzewo od gałęzi sesji z C). 6.12 0:30 – gotowe; przegląd xhigh r1: 3 ważne (okienko „Do Skrzynki” przyjmowało klawisze w 0,5 s potwierdzenia; drugi zapis w tym czasie gubił komunikat; „Cofnij” przy „Mniej pytań” z nieświeżego widoku wyłączało tryb) i 4 drobne. Pytania wykonawcy → D987. Przegląd r2 (na poprawkach): 2 ważne („Wypite” znikające spod kursora odsłaniało „Kończę pracę na dziś”; okienko pokazane ponownie mogło być jeszcze tylko do odczytu) i drobne; widoczne drobiazgi → D988. Przegląd r3: 1 ważny (okienko schowane w trakcie zapisu zostawało tylko do odczytu) → poprawki. Przegląd r4 (tylko diff r3): 1 ważny (licznik w oknie mógł odblokować pole przed schowaniem okna) → zapas 1 s. 6.12 2:50 – scalone jednym commitem do gałęzi sesji; testy lokalne: unit (poza znanym `config.test.ts`), build, E2E PC 191/191. PR #151: CI 1 anulowane przez znany niestabilny `tests/fs/horizon.test.ts` (Node 24) → ponowienie raz; CI 2 anulowane przez `cofnij-dymki.spec.ts` (paczka C) – wyścig w teście: drugie Ctrl+Z trafiało w trwający krok cofnięcia (aplikacja celowo je pomija, T2825) → test naciska do skutku (T5327), lokalnie 3× zielony; CI 3 – success, scalone 6.12 3:32; wydanie v1.58.0 3:36 (7 plików).

### F – 1.59.0
- 6.12 1:55 – start (`wykonawca-sonnet`, drzewo od gałęzi sesji z C+E). 2:35 – D989–D992, D994–D996 gotowe. Przegląd high r1: 4 ważne (słupki kosztu nie wracały do liczb po zmianie kosztu; Kalendarz po powrocie z „Więcej” i po północy pokazywał stary wybór; wybrany dzień spoza siatki – pusto pod siatką; godziny kafelka pod znakami „zmieniony”/„nie licz”) → poprawki. r2: drobne (arkusz „Zaplanuj” bez uchwytu – tło znowu zamyka; ten sam błąd odstępu w „Dziś”) → poprawki. Po scaleniu D do F: D993 (pasek „Teraz”); przegląd: przycisk „Start” zajmował cały wiersz (dotknięcie pustego miejsca startowało blok), przy 130 % wychodził poza wiersz → poprawki z testami. Zrzuty „po” obejrzane. PR #152: trzy przebiegi CI anulowane przez testy, nie aplikację – (1) E2E „nowy blok”: po 04:00 w niedzielę „jutro” to poniedziałek z warstwą „Sesja NY”, klik w środek osi trafiał w sesję → klik w puste miejsce (T5329); (2) iPhone/WebKit: test „Zaplanuj” zakładał stałe 20 px od dołu, a WebKit na macOS nie ma marginesu iPhone'a → odstęp z `env(safe-area-inset-bottom)` (T5330); (3) ta sama asercja za ciasna o 1,7 px (arkusz kończy się pod ekranem w trakcie wjazdu) → liczone od dołu arkusza. CI 4 – success, scalone 6.12 5:12; wydanie v1.59.0 5:24 (7 plików).

### G – 1.60.0
- 6.12 2:20 – start (`wykonawca-haiku`, drzewo od gałęzi sesji z F). Przegląd high r1: 7 ważnych (podpowiedź pustego „Dziś” schowana w zwiniętym panelu, słowa na osi tworzyły blok przy dotknięciu, objaśnienie zastępowało podpowiedź kosztu, zdania „Niezamkniętych dni” nie zgadzały się z silnikiem, tekst statystyk, notka poza ekranem) → poprawki; r2: 3 ważne (reguła „Nie pamiętam”, „przyjęte” bez wyłączenia z gestu osi, legenda bez odstępów) + D1004; r3: 1 ważny (przerwanie passy – dzień ochronny) → teksty sprawdzone z silnikiem. Zrzuty: F1 pierwotnie bez części „Mysz” i nieczytelny wycinek objaśnienia → powtórzone; przy okazji długie klawisze w F1 nachodziły na opisy → zawijanie (test). 6.12 5:20 – scalone jednym commitem do gałęzi sesji (konflikty: „Więcej” z F i G – lista przy dole z „Jak to działa”). PR #153: CI zielone za pierwszym razem („success” sprawdzone), scalona 6.12 6:15; wydanie v1.60.0 6:19 (7 plików).

### H – 1.61.0
- 6.12 4:10 – start: dwóch wykonawców we własnych drzewach – telefon (D1005–D1008, `wykonawca-sonnet`) i komputer (D1009–D1011, `wykonawca-sonnet`); obie części połączone na gałęzi telefonu. Przegląd kodu (high): 4 rundy (4. tylko na poprawkach, bo 3. znalazła ważne).
  r1: koszt kafelka był osobnym przystankiem Tab przy każdym bloku (oś przestawała być jednym przystankiem) – pierwsza poprawka zabrała klawiaturze drogę do okienka kosztu, więc koszt jest przystankiem tylko przy bloku z fokusem; godziny kafelka liczone ze starego odstępu. r2: koszt „po najechaniu” był niewidoczny przy fokusie z klawiatury; nazwa nagłówka daty łamała zasadę „nazwa zawiera widoczny tekst” (sterowanie głosem) → widoczny tekst + reszta daty dla czytnika. r3: koszt pokazywał się po kliknięciu myszą (tylko klawiatura ma go odsłaniać); test Shift+Tab; „Dziś” powtórzone w nazwie. r4: tylko uwaga (niżej).
  Po scaleniu F+G do gałęzi H: konflikty w osi, „Tydzień”, „Więcej” i rejestrze decyzji – rozwiązane, testy wykonawców zielone. Zrzuty „po” obejrzane (telefon i komputer).
- 6.12 6:20 – scalone jednym commitem do gałęzi sesji (bez konfliktów).
- PR [#154](https://github.com/Clatir/RegulatedDay/pull/154): CI 1 – build na Windows i iPhonie oraz testy na NTFS padły: plik reguł `tileFit.ts` i komponent `TileFit.tsx` w jednym katalogu – Windows i macOS nie rozróżniają wielkości liter, więc import trafiał w zły plik (na Linuksie wszystko przechodziło). Plik reguł ma nową nazwę, a `npm run lint` łapie teraz takie pary już na Linuksie (T5533).
  CI 2 – zadanie iPhone (WebKit): trzy testy D1007 – fokus wychodził z arkuszy przy Tab i nie wracał do „Dodaj”. WebKit pomija przyciski przy Tab (pułapka przejmowała tylko krawędzie) i nie daje fokusu dotkniętemu przyciskowi; lokalnie mam tylko Chromium, który tak nie robi. Poprawka: każdy krok Tab robi aplikacja, po klawiszach pola (lista notatki dalej bierze Tab), fokus wraca do naciśniętego przycisku (T5534); przegląd high tej poprawki – 4 rundy: menu telefonu zatrzymuje klawisze (krok jako słuchacz celu, nie dokumentu), przystanki jak w przeglądarce (`tabindex=-1`, grupy opcji, tekst notatki), fokus oddany kafelkowi otwierał dymek przyczyny rezerwy – poprawione z testami przed wypchnięciem; reszta w uwagach.
  CI 3 – success („success” sprawdzone), scalona 6.12 8:16; wydanie v1.61.0 8:19 (7 plików). Drzewa `w161t`, `w161p` i ich gałęzie usunięte.

## Uwagi na później i ryzyka
- **H, Tab na telefonie z klawiaturą (po T5534, do odbioru przy okazji):** powiększona notatka („Powiększ” w panelu bloku) ma własny Tab, który w środku dalej zostawia krok WebKitowi (może pominąć przyciski paska notatki); okno z polem `autoFocus` (np. „Nowa rutyna”) po zamknięciu nie oddaje fokusu przyciskowi, który je otworzył (tak było i przed paczką); okno otwarte samo (np. pytanie o konflikt) w 1,5 s po dotknięciu innego przycisku odda fokus temu przyciskowi. Na komputerze: ↑ / ↓ na osi przenosi fokus, zanim panel przyjmie zmianę wyboru – gdy szkic bloku odmówi, fokus stoi na innym kafelku niż przystanek Tab.
- **H, wyłączony „Dodaj”:** krycie 75 % daje kontrast ≥ 4,5 : 1, ale różnica między wyłączonym a włączonym przyciskiem jest mniejsza – do oceny w odbiorze (TEL-20.3).
- **H, koszt „po najechaniu” (wąski albo równoległy kafelek):** gaśnie, gdy mysz przejdzie z kafelka do okienka kosztu – tak samo jak przed paczką. Poprawka: etykieta widoczna przy otwartym okienku. Ukryty koszt jest w drzewie dostępności (czytnik słyszy go przy nazwie – jak przy kafelkach z kosztem w rogu).
- **H, nakładka panelu (D1010):** tylko poniżej 1000 px, a okno ma najmniej 1024 px – zobaczysz ją przy małym obszarze roboczym (np. 1366 × 768 ze skalą 150 %).
- **H, fokus w arkuszach telefonu:** przy kilku arkuszach naraz „najwyższy” wybierany jest po kolejności w stronie, nie otwarcia (arkusze nie są przenoszone na koniec strony). Dziś nie ma dwóch arkuszy naraz.
- **H, systemowy rozmiar tekstu iOS:** aplikacja ma własne 115 / 130 %; zgodność z ustawieniem iOS wymaga zmiany części natywnej – poza paczkami telefonu bez AltStore.
- **G, „Statystyki” na telefonie:** gdy część dni jest jeszcze nieczytelna (np. OneDrive nie ściągnął plików), telefon mówi słowami komputera („dni zamrożone”). Reszta pustych stanów – słowami interfejsu.
- **Testy zależne od pory dnia (naprawione):** `cofnij-dymki` (drugie Ctrl+Z w trwający krok cofnięcia, T5327) i rytuał w `screens.spec.ts` (o 03:00–04:00 blok testu był już miniony, T5328) – oba padały tylko czasem; aplikacja bez zmian.
- **D, okienko „Do Skrzynki”:** gdy okienko schowasz i otworzysz ponownie, zanim wolny folder (OneDrive) odpowie na zapis, odpowiedź wyczyści nowo wpisany tekst i schowa okienko po pół sekundy. Rzadkie; poprawka wymaga licznika otwarć okienka.
- **F, check-in w „Zwykłej”:** krok mieści się na ekranie z zapasem 10 px (przyciski 44 px – D899); dłuższy komunikat o krótkiej nocy go zje. Gdyby przeszkadzało – krótszy tekst wstępny.
- **F, „3 dni”:** na iPhonie 13 liczby kosztu (ok. 100 px) nie mieszczą się w kafelku (92 px), więc praktycznie każdy kafelek ma słupki (D996); liczby w panelu bloku. Do rozważenia: krótszy zapis liczb.
- **C:** zmiana długości trwającego bloku krawędzią nadal bez dymka „Cofnij” (ma własną linię paska); w „Szablonach” przeniesienie i krawędź bez dymka (mają linię `template-pushed` tylko przy rozsunięciu); okno szybkiego wpisu na komputerze bez „Cofnij” (paczka D dodaje tylko potwierdzenie „✓ W Skrzynce”).
- **E, „3 dni”:** na średnich kafelkach (ok. 1 h) liczby kosztu ucinają się wielokropkiem („9 · 3 · 3…”) – kafelek ma za mało szerokości na cztery liczby. Do rozważenia w F: słupki jak w „Dziś” albo bez kosztu przy wąskiej kolumnie.
- **E, „Sprawy” w gęstości „Gęsta”:** pole dotyku nazwy sprawy ma ok. 27 px (mniej niż 44 px z wytycznych), bo wiersz ma ok. 70 px, żeby mieściło się 7 spraw, a nazwa nie może zachodzić na „Zaplanuj”. Sprawę rozwija też szara linia pod nazwą. W „Zwykłej” wiersz jest wyższy. Gdyby to przeszkadzało: wiersz ok. 80 px (mieści się 6 spraw).
