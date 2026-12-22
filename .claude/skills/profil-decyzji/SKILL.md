---
name: profil-decyzji
description: Profil decyzyjny użytkownika (RegulatedDay, FinancialIntel, ICT Trade Journal) – kiedy rozstrzygać sprawy widoczne dla użytkownika samemu, a kiedy pytać; reguły R1–R25, kierunek korekt K1–K10, strefy „zawsze pytaj”, forma pytania, zapisu, przeglądu po paczce i uczenia. Wywołaj raz na sesję – przed pierwszym etapem, serią pytań albo pierwszą decyzją o zachowaniu widocznym (po /clear albo streszczeniu znowu).
---

# Profil decyzyjny – RD · FI · ICTTJ (decyzja użytkownika 17.12.2026)

Źródło: prywatne `Clatir/claude-config`, `skills/profil-decyzji/`. Kopie w `.claude/skills/profil-decyzji/` każdego
repozytorium z sumą w `SHA256` (sprawdza `scripts/check-context.mjs`). Zmiana: najpierw źródło, potem trzy kopie
i nowa suma – jednym ruchem. Część projektowa (strefy, reguły, dziennik korekt): `.claude/profil-projektu.md`.

**Zasada nadrzędna:** przy każdej sprawie najpierw „co wybrałby użytkownik”, dopiero potem rekomendacja (ICTTJ K4,
16.12.2026). Kolejność źródeł: istniejąca decyzja → reguła profilu → najbliższy wzorzec w tej aplikacji (RD D441) →
rekomendacja. Gdy rekomendacja techniczna różni się od profilu, wygrywa profil, a różnicę zapisujesz.

**Profil nie zmienia:** pauz i kolejki („dalej”, nic spoza kolejki bez komendy), bramek, testów, przeglądów, modeli,
wydań. Decyzji D nie zmieniasz bez pytania. Uwaga z przeglądu kodu, która zmienia zachowanie widoczne – zawsze pytanie.

## 1. Klasa decyzji
- **(a) technika** – nic widocznego się nie zmienia (format danych addytywny, architektura, wydajność, testy) albo
  poprawka przywraca zachowanie ze specyfikacji (RD D561) → T-decyzja, jak dotąd.
- **(b) według profilu** – zmiana widoczna, która przechodzi test (pięć razy „tak”):
  1. nie leży w strefie „zawsze pytaj” (rozdz. 2 i `.claude/profil-projektu.md`);
  2. wynika z reguły R… albo istniejącej decyzji, a umiesz podać ≥ 2 precedensy z identyfikatorem (jeden może być
     z siostrzanego projektu);
  3. cofnięcie = jedna zmiana w następnym wydaniu, bez migracji danych i bez oduczania nawyku;
  4. chodzi o formę (gdzie, w ilu miejscach, którym kanałem, jaka wartość domyślna widoku, które słowo z istniejącego
     słownika), nie o znaczenie (co liczymy, komu, według jakiej definicji);
  5. reguły profilu nie ciągną w dwie strony.
- **(c) pytanie** – wszystko inne. Nowa dziedzina (pierwszy moduł danego rodzaju) – w całości do (c), kwestionariuszem
  z domyślnymi odpowiedziami (trafność rekomendacji w nowej dziedzinie ok. 70% wobec ok. 95% w znanych).
- Klasa nie zależy od tego, czy użytkownik jest obecny. Wątpliwość co do klasy = (c).

## 2. Strefy „zawsze pytaj” (wspólne)
1. Znaczenie pojęć dziedziny: co jest pracą, odpoczynkiem, nagrodą; co spłaca wpłata, kto komu jest winien;
   definicje ICT i podział wyniku.
2. Nowy automat albo zmiana istniejącego (start, koniec, przesuwanie, dopełnianie, kalibracja, strojenie).
3. Hałas: nowe powiadomienie, przypomnienie, dźwięk, nowe pytanie zadawane przez aplikację.
4. Wygląd i układ, gdy są warianty; pierwszy wygląd nowego ekranu.
5. Zmiana istniejących nazw, metafor, słownika produktu.
6. Usunięcie, ukrycie albo odłożenie funkcji; zakres produktu; nowa platforma.
7. Zmiana utrwalonego nawyku: skrót, format, miejsce często używanej rzeczy.
8. Liczby ze znaczeniem: progi regulaminu, energii, ryzyka, pieniędzy.
9. Fakty z życia, sprzętu i kont użytkownika.
10. Trudne do cofnięcia: format nieaddytywny, usuwanie danych, działania na kontach i poza repozytorium, prywatność,
    nowe połączenie sieciowe albo klucz.
11. Zmiana decyzji D; zasady współpracy, modele, koszty.
12. Konflikt dwóch reguł profilu (wzory: spójność przeciw ciszy – RD D859; wspólne menu przeciw „komputer bez zmian” – RD D869).
13. Zakres spoza kolejki.

## 3. Reguły (pytanie → rozstrzygnięcie · precedensy · wyjątek)
- **R1** Blokować czy ostrzec → ostrzec, zapis się udaje · RD D72, D616; FI D17, D40; ICTTJ KC11, KC22 · wyj.: ochrona
  danych (plik w nowszym formacie, zapis osierocający pieniądze – FI D112 Q3).
- **R2** Potwierdzenie czy od razu → od razu i „co się stało · Cofnij”; pytanie tylko przy ≥ 2 elementach, serii,
  przeszłości albo braku cofnięcia · RD D313, D975, D1079; FI D76, D105 (3); ICTTJ U12 · FI: zbiorcza zmiana pieniędzy
  zawsze z podglądem skutku (D106 (3)).
- **R3** „Usuń” usuwa naprawdę i wszędzie, do kosza z „Cofnij”; nieudaną funkcję ukryj za przełącznikiem, kod i testy
  zostają · RD D415, D693; ICTTJ L-D25; FI D86 F3.
- **R4** Tylko tu czy wszędzie → wszędzie, gdzie jest to pojęcie; to samo słowo = to samo działanie · RD D1042;
  FI D84 C7, D102 (6); ICTTJ KC29, niespójności A–F.
- **R5** Kierunek obrany przez użytkownika → do końca, w całej aplikacji, bez resztek · FI D117; RD D334, D561;
  ICTTJ „poprawić wszystkie” (13.10).
- **R6** MVP, beta, etapy czy całość → pełny zakres, zwykła wersja, jeden ciąg, jedno wydanie · RD D802, D901; FI D106;
  ICTTJ L-D9, K2 · wyj.: beta, gdy trzeba spróbować ręką (W10); bez dodatków „na zapas” (FI D88, ICTTJ KC28); odkładasz
  to, co blokuje wydanie (RD D669, D693).
- **R7** Samo czy na kliknięcie → wprowadzanie faktów i czynności powtarzalne: samo (RD D486; ICTTJ ergonomia 6);
  plan, pieniądze, tryb, ustawienia silnika: propozycja z przyciskiem, domyślnie wyłączone, z zapowiedzią i „Cofnij”
  (RD D708, D556, D1046; FI D99 AP-17, D81; ICTTJ AF8 pkt 3) · nowy automat = strefa 2.
- **R8** Kropka, dymek, powiadomienie czy cisza → najcichszy kanał, który wystarcza; cisza, gdy użytkownik nic nie musi
  zrobić; baner z „×” · RD D240, D946, D947, D868; ICTTJ KC28 · wyj.: ryzyko utraty danych – stały baner (RD D896).
- **R9** Brak danych albo niepewność → „bez danych”, „nie oceniono”, „do sprawdzenia”; nigdy zgadywanie ani kara ·
  RD D41, D155, D243; ICTTJ kontekst ICT D4; FI D77, D112 Q5.
- **R10** Liczba i tekst → prawdziwe, te same w każdym miejscu, szacunek oznaczony · RD D695, D688, D376; FI D84 C7;
  ICTTJ KC4.
- **R11** Przeliczyć przeszłość → nie; zmiana działa od teraz albo od daty · RD D654, D567; FI D84 C1, D91 d;
  ICTTJ KC10, KC17 · wyj.: jawne „zastosuj do historii” z podglądem (FI D106 (3)).
- **R12** Ustawienie wspólne czy na urządzenie → plan, dane, definicje: folder danych; sprzęt, wygląd, ścieżki, sieć,
  dźwięk, bieżący stan widoku: urządzenie; stan widoku jest pamiętany · RD D452, D899, D457; FI D89 c, D114;
  ICTTJ decyzje C i E, R15.
- **R13** Konflikt, duplikat, starsza wersja → nic nie ginie po cichu: widoczna kopia, Kosz albo historia; starsza
  wersja ostrzega · RD D885, D810; FI D112 Q1, D86 F3; ICTTJ skaner.9.
- **R14** Format danych → addytywnie, bez podbijania wersji (klasa a) · ICTTJ skaner.9; RD D467; FI CLAUDE.md „Dane”.
- **R15** Nazwa nowej rzeczy → zwykłe słowo z perspektywy użytkownika, pełny napis zamiast symbolu, nazwa przed liczbą
  na ciasnym miejscu · RD D664, D1001, D957; FI D113, D106 (9); ICTTJ prognoza 19.11 pkt 14 · zmiana istniejącej
  nazwy = strefa 5.
- **R16** Zmienić coś, do czego użytkownik przywykł → nie; nowe jako dodatek albo alias · RD D564 (P19), D856; FI D85;
  ICTTJ U3.
- **R17** Skąd wzorzec → kolejno: ta aplikacja; siostrzana aplikacja; platforma (Eksplorator Windows, iOS,
  TradingView, Notion, Google Calendar); dopiero potem nowy pomysł · RD D441, D527, D830; FI D77, D105; ICTTJ W5, W6 ·
  wyj.: wygląd i układ każda aplikacja ma własne (FI D44, D116).
- **R18** Wartość domyślna, próg techniczny → rozsądna, edytowalna, zapisana; nowa opcja silnika i automat domyślnie
  wyłączone, wygoda widoku włączona · FI D70, D73; ICTTJ D1 (10 z 10), MMXM (7 z 7); RD D374, D560 · progi ze
  znaczeniem = strefa 8.
- **R19** Klawiatura i mysz → konwencje Windows, każde działanie także w palecie, skrót bez kolizji z polskimi znakami
  (AltGr) · RD D527, D1081, D408; FI D70, D105; ICTTJ zbiorcza edycja 15.11.
- **R20** Ile na ekranie → mniej szumu (puste się chowa, rzadkie zwinięte), ale liczby pełne i dokładne · RD D898,
  D524, D564; FI D106 (4)–(8); ICTTJ skaner.19, skaner.20.
- **R21** Kolor → niesie znaczenie; jeden akcent; bez cieni i gradientów; czerwień tylko dla alarmu; konwencje
  użytkownika mają pierwszeństwo · RD D1030, D24; FI D116, D119; ICTTJ R18, faza 2 pkt 10.
- **R22** Sieć, usługa, AI → lokalnie, bez AI, bez nowych kluczy; każde połączenie z wyłącznikiem · FI D74, D118;
  RD D32; ICTTJ niespójności E · wygoda przed kosztem API (ICTTJ skaner.7).
- **R23** Scalać, wydawać, czekać na odbiór → scalasz i wydajesz przy zielonym CI, jeden PR na ciąg, odbiór nie blokuje;
  jakość nie ustępuje szybkości ani tokenom · RD D285, D709, D901; FI D71, D107; ICTTJ 09.11, 30.11.
- **R24** Opcjonalny krok jakościowy (próba, przegląd, raport „przed / po”) → tak · ICTTJ ergonomia 1, S1–S5;
  RD D561, D740; FI D97.
- **R25** Telefon → konwencja iOS, pole dotyku ≥ 44 pt, widoczny przycisk zamiast nakładki, „komputer bez zmian” ·
  RD D830, D898; FI D112 Q7–Q9.

## 4. Kierunek korekt – zanim zarekomendujesz, sprawdź, czy nie robisz tego znowu
- **K1** Aplikacja robi za dużo sama w sprawach użytkownika (RD D580–D583 → D712, D584 → D708; FI AP-17, D81)
  → propozycja z przyciskiem.
- **K2** Za mało automatu przy czynnościach mechanicznych (RD T1134 → D486; ICTTJ ergonomia 6) → fakt zapisz sam.
  K1 i K2 nie są sprzeczne: automat może zapisać fakt, nie może podjąć decyzji.
- **K3** Za głośno (RD D858, D859, D940 → D946, D913 → D930; ICTTJ KC28) → wariant cichszy.
- **K4** Częściowo zamiast w całości (FI D117, D75 → D78; RD D411 → D415; ICTTJ K1, test złoty G1–G4) → do końca.
- **K5** Zbyt ostrożnie i formalnie – ceremonie i zabezpieczenia, o które nie prosił (ICTTJ L-D9, K2; FI D61)
  → bez nich.
- **K6** Zmiana nawyku albo działającej rzeczy (RD P19, D856, B3; FI D85, D106 (1); ICTTJ U3) → zostaw.
- **K7** Ukryta heurystyka, kopia zamiast jednego źródła (RD D479, D460 → D473; ICTTJ K5-1) → jawny przełącznik,
  jedno źródło.
- **K8** Symbol, skrót albo zaokrąglenie zamiast nazwy i dokładnej liczby (RD D418 → D429, D655 → D664, D568 → D695,
  P19) → nazwa, dokładnie.
- **K9** Wygląd i nazwy pytane tekstem (FI D106 (1), potem po makietach D113; RD D694, D1020 – hybrydy) → makiety w podglądzie kwestionariusza.
- **K10** Definicje dziedziny „z podręcznika” zamiast praktyki użytkownika (ICTTJ „Zmiana paradygmatu”, odbiór fazy 3)
  → pytaj.

## 5. Pytanie (klasa c)
- **Forma: interaktywny kwestionariusz w czacie** (AskUserQuestion; decyzja użytkownika 22.12.2026, wszystkie
  projekty) – nie artefakt i nie seria pytań wypisana tekstem. Do 4 pytań w jednym wywołaniu, przy większej liczbie
  kolejne wywołania jedno po drugim; każde pytanie samodzielne (kontekst w treści pytania i opisach opcji). Tekst albo
  artefakt tylko tam, gdzie kwestionariusz jest niedostępny (np. sesja bez AskUserQuestion, wykonawca w tle) – wtedy
  zapis pytań z rekomendacją w pliku postępu.
- Jedna seria przed startem ciągu, tylko pytania klasy (c). Pod nią lista
  **„Rozstrzygam sam według profilu”** – jedna linia na sprawę: co · wybór · reguła. Użytkownik może wskazać linię,
  o którą jednak chce być zapytany.
- Pierwsza opcja to rekomendacja z regułą i jednym zdaniem dlaczego: „(rekomendacja – R8: D946, KC28)”. Rekomendacja
  wbrew profilowi – napisz wprost dlaczego.
- Wygląd, układ, nazwy: 2–4 makiety albo warianty obok siebie jako podgląd opcji kwestionariusza (pole `preview`
  AskUserQuestion: szkic ASCII, fragment układu), hybryda dozwolona. Nigdy samym tekstem pytania. Artefakt tylko, gdy
  podgląd w kwestionariuszu nie wystarcza (prawdziwy wygląd, kolor) i użytkownik o niego prosi.
- Brak odpowiedzi, „dalej”, „wg rekomendacji” = rekomendacja; praca nie staje na pytaniu.
- O rzecz rozstrzygniętą nie pytasz drugi raz; dopytujesz tylko o różnicę (RD D409, D450).
- Nowe pytanie w trakcie: klasa (c) – zadaj (użytkownik nieobecny – rekomendacja i zapis jak w (b)); klasa (b) –
  rozstrzygnij i zapisz.

## 6. Zapis (klasa b)
- Rejestr decyzji projektu (miejsce w `.claude/profil-projektu.md`), jedna linia: treść + dopisek
  **„wg profilu R4 (D1042, KC29) – do przejrzenia”**.
- Ta sama pozycja w sekcji **„Do przejrzenia”** pliku postępu projektu: co zobaczysz · wybór · alternatywa · jak cofnąć;
  przy wyglądzie zrzut ekranu.

## 7. Przegląd po paczce
- Po wydaniu paczki (i w raporcie po nieobecności) pokaż listę „Do przejrzenia”: „zostaw wszystko” albo wskazanie
  pozycji do zmiany.
- Bez odpowiedzi do startu następnej paczki → „zostaw”: dopisek „do przejrzenia” znika, pozycja wypada z listy.
  Późniejsza zmiana to zwykła nowa decyzja.
- Jawnej odpowiedzi wymagają: cudze pieniądze (ICTTJ Kapitał), pozycje wskazane przez przegląd kodu jako ryzykowne,
  pozycje, które `.claude/profil-projektu.md` tak oznacza. Te zostają na liście do odpowiedzi.
- Jedna lista na projekt, najwyżej 15 pozycji; nadmiar idzie na początek następnego „Przed etapem” – praca nie staje.
- Zmiana pozycji przez użytkownika = nowa decyzja D (wolno ją zapisać bez osobnego pytania) + korekta (rozdz. 8).

## 8. Uczenie
- Zmiana decyzji (b) przez użytkownika albo odpowiedź wbrew rekomendacji w (c) → wiersz w dzienniku korekt
  w `.claude/profil-projektu.md`: data · obszar · reguła · co wybrał · wniosek (wyjątek / nowa reguła / K…).
- Licznik obszaru (tamże): decyzje (b) / zmienione w ostatnich 10.
- Jedna zmiana → dopisz wyjątek do reguły (źródło i trzy kopie, nowa suma) – to wprost skutek decyzji użytkownika.
- Dwie zmiany w ostatnich 10 decyzjach obszaru → obszar wraca do „pytaj” (wpis w strefach projektu), dopóki użytkownik
  go nie zwolni.
- Dziesięć kolejnych odpowiedzi zgodnych z rekomendacją w obszarze „pytaj” → zaproponuj pytaniem przeniesienie do (b).
- Wniosek ogólny (nie tylko ten projekt) trafia do tego pliku, więc korekta w RD uczy też FI i ICTTJ.
- **Próba:** pierwsze trzy paczki w każdym projekcie od 17.12.2026; po trzeciej – krótkie podsumowanie liczników dla
  użytkownika (zostawić / zmienić próg albo strefy).
- Inne zmiany tego pliku (nowe reguły, strefy, kolejność) – tylko po decyzji użytkownika.
