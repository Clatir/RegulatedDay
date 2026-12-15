# Postęp

Stan bieżący i kolejka (≤ 20 KB, D351). Zakończone wpisy: ciąg L (L1, L2) – `docs/archiwum/postep-ciag-L.md`, ciąg F – `docs/archiwum/postep-ciag-F.md`, ciąg E i sprawy
z 1–3.11 – `docs/archiwum/postep-ciag-E.md`, ciągi A–D – `docs/archiwum/postep-ciagi-A-D.md`, E0–E6 –
`docs/archiwum/postep-E0.md` … `postep-E6.md` (Grep po wersji, zadaniu albo decyzji). Po scaleniu PR jego wpis idzie do
archiwum ciągu, tu zostaje jedna linia w tabeli.

## Teraz
- **Stan 15.12.2026:** `main` = v1.66.0; w toku 1.66.1 – „Przesuń resztę dnia o…” z miejsca kafla (T6089), gałąź `claude/project-thread-kusys2`,
  jeden PR z pełnym CI, po zielonym – scalenie i wydanie. Następne numery: D1068, T6090.
- **15.12 – 1.66.1 (zgłoszenie użytkownika: reszta dnia przesuwa o złą liczbę minut):** dziś blok rysowany na miejscu z planu (D642) liczył się od
  „teraz” z prognozy – odtworzone na danych syntetycznych (blok po trwającym szedł o +73 zamiast +60). Do odbioru: 1.66.1-RD.1. Pytanie do użytkownika:
  bloki po swojej godzinie, których oś nie rysuje na miejscu z planu (stoją razem na „teraz”), po przesunięciu dalej stoją razem – ułożyć je po kolei?
  W kontenerze Linux jako root pada `tests/unit/config.test.ts` „nieudany zapis nowego identyfikatora…” (chmod nie działa) – nie dotyczy zmiany.
- **15.12 – 1.66.0 (makiety https://claude.ai/artifact/Ubax7Wv8RsbZgZtSrE74uZ, zgoda użytkownika „zgadzam się na wdrożenie… wydaj wszystko”):**
  rytuał zwinięty na jednym ekranie (skutek, „Wpływa na wynik dnia”, „Jak minął dzień?” – odpowiedź zamyka dzień), „Pokaż wszystkie
  wydarzenia ▸” – grupy z „Zgadza się na wszystkie (N)”, „Zamknij dzień” bez „Wróć”, pasek / panel ikony / telefon – linia „Jak minął
  dzień?” zamyka dzień. Do odbioru: 1.66.0-RD.1–4, 1.66.0-TEL.1. Uwagi na później: przy zmianie wersji rytuału na drugim komputerze
  (1.65 i starsze) dzień zamknięty z paska nowego komputera wygląda tam zwykle (zamknięcie to te same zdarzenia). `axis-offer.spec.ts` padał rano też na `main`: linia „Plan poranny czeka” podnosi pasek i 13:00 wypada pod oknem – test przewija oś (T6088).
- **14.12 – wydanie 1.65.0 (PR #167 D1061, #168 D1062; gałąź `claude/project-thread-8hqg53`):** telefon pyta OneDrive co 10 s i po powrocie
  mówi „Sprawdzam zmiany…”; podmenu reszty dnia „Resztę później o…” / „Resztę wcześniej o…”. Do odbioru: 1.65.0-RD.1, 1.65.0-TEL.1 w `docs/odbior.md`.
- **Zrobione 13.12:** cztery usprawnienia pracy (D1060, T6081; PR #164, także FI #94, TJ #58): bramka Stop (typecheck + lint
  + testy powiązane), deny (force-push, foldery danych), SessionStart, `docs/gotowe.json`, wykonawcy globalni
  + `.claude/wykonawca.md`; konfiguracja `~/.claude` w prywatnym repo `Clatir/claude-config`. **Dalej:** 1.65.0 według `docs/plan.md`.
- **Czeka na Ciebie:** odbiór 1.65.0 (RD.1, TEL.1), 1.64.0 (`docs/odbior.md`: ZP.1–8, SS.1–10) i 1.63.x (WY.1–6, TEL-22.1–2, RD.1–3);
  potwierdzenie D1056 i T6074–T6076 (przyjęte bez pytania); odpowiedzi w „Pytania na później”.
- **Uwagi na później (1.64.0):** wysokość okienka nowego bloku w „Tygodniu” po D1059; `pasy-warstwy.spec.ts` pomija się w CI
  po ok. 18:10 UTC; ryzyko D706 (przeciąganie zaparkowanego); `.claude/rules/timer.md` opisuje usunięte `decompressStarts`;
  stare drzewa w `.claude/worktrees/` (1.18–1.48) do usunięcia.
  FI: `tests/mobile/phone.test.ts` „logowanie … Retry-After 300 s” raz padł (13.12 22:57 UTC), po ponowieniu zielony.
- **Pytanie na później (D1042, spójność):** po północy dnia logicznego pasek pisze „Kolacja – zacznie się sam o 00:38”
  (godzina zegarowa, jak każda linia paska), a kafelek „Dziś” – „zacznie się sam o 00:38 +1”. Ujednolicić (pasek też z „+1”)?
  Testy pilnują stanu obecnego (T6082).
- **Przegląd kalibracji (K):** aplikacja sama proponuje go rano (E7d.2) – wtedy „dalej” na K, po nim E9. Starsze punkty stanu
  z października–listopada (pomocnik i Malwarebytes, E4b.12, dowody z 27.10) – `docs/archiwum/postep-stan-pazdziernik-listopad.md`.

## Stan bieżący (rejestry i zasady)
- Rejestry decyzji (D308, T535, T840, T857, T935): `docs/decyzje.md` – D; `docs/decyzje-techniczne.md` – T3000 i nowsze, `docs/decyzje-techniczne-T1997-T2999.md` – T1997–T2999 (T3412), `docs/decyzje-techniczne-T1100-T1999.md` – T1100–T1996 (T1997), `docs/decyzje-techniczne-T1000-T1099.md` – T1000–T1099 (T1967), `docs/decyzje-techniczne-T700-T999.md` – T700–T999 (T1210),
  `docs/decyzje-techniczne-T1-T399.md` – T1–T399, `docs/decyzje-techniczne-T400-T499.md` – T400–T499, `docs/decyzje-techniczne-T500-T599.md` – T500–T599,
  `docs/decyzje-techniczne-T600-T699.md` – T600–T699; zastąpione w całości w `docs/archiwum/decyzje-zastapione.md`. D188
  cofnięta przez T303, ale cytowana w D150 i specyfikacji – zostaje w rejestrze.
- `docs/plan.md` ma od 7.11 plan rozszerzeń (GCal, Notion, Sunsama); wykonawcy i przeglądy według ryzyka (D354).
  10.11: blok 1 = ciąg J (SNT7, SNT8, FBL2 w trzech częściach), pytania odpowiedziane (D363–D369), FBL1 odłożone
  (D364); blok 2 = ciąg L (OPS1 → OPS2 → OPS3), pytania odpowiedziane (D380–D386); bloki 3–4 zamknięte 13.11 (1.13.0–1.19.0).
  Opis dla użytkownika – `docs/specyfikacja-rozszerzen.md`.

- **Zakończone ciągi i zadania:** ciąg I (1.0.9–1.3.0) – `docs/archiwum/postep-ciag-I.md`; ciąg J (1.4.0–1.11.0) –
  `docs/archiwum/postep-ciag-J.md`; ciąg F (1.0.1–1.0.8) – `docs/archiwum/postep-ciag-F.md`; ciąg L (L1, L2, SNT5) –
  `docs/archiwum/postep-ciag-L.md`; blok 4 HKU (1.13.0, 1.17.0) – `docs/archiwum/postep-HKU.md`; SNT6, SNT3, SNT4 i blok 3
  (1.18.0–1.19.0, z uwagami na później) – `docs/archiwum/postep-SNT.md`; 1.20.0 – `docs/archiwum/postep-uwagi-1.20.md`;
  zasady oszczędzania tokenów (D351, T535–T538) – `docs/archiwum/postep-zasady.md`.

## Kolejka (według `docs/plan.md`, D317)
1. Ty: odbiór według `docs/odbior.md` (aktualizacja do najnowszej wersji); poza maszyną od razu E4b.12 (godzina próby →
   `main.log`). Odbiór w maszynie wirtualnej: `docs/odbior-vm.md`, raport nowego przebiegu trafi do
   `docs/vm/raport.md` (T529; przebieg z 3.11 – `docs/archiwum/vm/`); powtórka punktów NIEZGODNE i NIE DO SPRAWDZENIA
   na 1.0.8 („Gotowe, gdy” F–H w `docs/plan.md`, punkty i ich zadania – `docs/archiwum/vm/przyczyny.md`); poprawki z odbioru – wersje 1.0.x (D324).
2. Ty: odbiór ciągu I – E8n, E10, E11 (E11.1 przed zjazdem 21.11), E12 w `docs/odbior.md`.
3. Ciąg J (D363) – zakończony 12.11 (1.4.0–1.11.0); wpisy – `docs/archiwum/postep-ciag-J.md`.
4. K (przegląd kalibracji), gdy aplikacja go zaproponuje (najwcześniej ok. 12.11); po nim
   E9 (`docs/plan.md`, „Po 1.0”).
5. Ciąg L (D380): L1 (1.12.0), L2 (1.14.0) i SNT5 (1.16.0) wydane; L3 OPS3 bufory – po przeglądzie K (D380); wpisy – `docs/archiwum/postep-ciag-L.md`.
6. Blok 3 (D416) i blok 4 (HKU) zamknięte: 1.13.0–1.19.0 (PR #78–#87); wpisy – `docs/archiwum/postep-SNT.md`, `docs/archiwum/postep-HKU.md`.
7. **1.20.0 (uwagi po 1.19.0, D460–D467):** wydane 14.11 08:48 (PR #88, #89); wpis, tabela i uwagi na później – `docs/archiwum/postep-uwagi-1.20.md`; czeka na odbiór (U1–U8).
8. **1.21.0–1.27.0** (14–15.11, PR #90–#96): wpisy z „Przyjęte bez użytkownika” i „Uwagi na później” – `docs/archiwum/postep-1.2x.md`
   (sekcja „Kolejka postępu 1.21–1.27”); do odbioru: I1–I4, KR, 1.22-B, EN, KK, KT, ED, KS, KP, RE, SE, CI w `docs/odbior.md`.
9. **1.28.0 – zaznaczanie wielu i zmiany grupowe (ciąg Z, D527–D531, T1541–T1780):** wydane 16.11 (PR #97, `main` 94edb77, run 43801472212); wpis, „Przyjęte” (zaakceptowane przez użytkownika 16.11) i uwagi na później – `docs/archiwum/postep-ciag-Z.md`; odbiór ZG1–ZG10 w `docs/odbior.md`. Równolegle sesja d1 robi 1.29.0 (D540–D549, T1900–T1949).
10. **1.29.0 – szablon w wybrane dni (D540–D552, T1900–T1961, sesje d1 i 8e):** wydane 16.11 (PR #99, #100, `main` ec848de); wpis, „Przyjęte bez pytania” i uwagi na później – `docs/archiwum/postep-1.29-1.30.md`; odbiór SZ1–SZ9 w `docs/odbior.md`.
11. **1.30.0 – bloki poza komputerem jednym ciągiem (D553–D557, T1962–T1972):** wydane 17.11 (PR #101, `main` d7dd758, run 43992941638 – ponowiony po niestabilnym `install.test.ts`, poprawka T1973); wpis, cztery rundy przeglądu, „Przyjęte bez pytania” i uwagi na później – `docs/archiwum/postep-1.29-1.30.md`; odbiór JC1–JC3 w `docs/odbior.md`.
12. **1.31.0–1.34.0** (19–22.11: „×” panelu ikony D558, „×” i dwuklik paska D559–D560, ciąg UX D561–D565): wydane; wpisy, „Przyjęte” i uwagi na później –
    `docs/archiwum/postep-1.31-1.36.md` (ciąg UX – też `docs/archiwum/postep-ciag-UX.md`).
13. **1.35.0–1.37.0** (22–23.11, PR #110–#112): wydane; wpisy – `docs/archiwum/postep-1.35-1.42.md`
15. **Ciąg N – lżejsza obsługa + 1.38.1 + 1.38.2 (D569–D665, T2450–T3172): WYDANE.** `v1.38.1` (30.11 08:40 UTC; PR #114 + poprawka testu PR #115) i `v1.38.2` (30.11 10:13 UTC; PR #116);
    1.38.0 nie wydane osobno (PR #113 zamknięty – zawarte w 1.38.1). Lokalny instalator 1.38.2 w Pobranych (30.11 07:30, kod jak w wydaniu). Drzewa ciągu usunięte, sesje strumieni zakończone.
    **Do Ciebie:** odbiór na Windows – `docs/odbior.md` (sekcje N, 1.38.1, 1.38.2) i przegląd decyzji przyjętych bez pytania D580–D639 (D573); „Uwagi na później” (ciąg N, 1.38.1, 1.38.2) i pytania produktowe
    (napis kosztu niskiego kafelka w oknie ~860 px – D501; „Tydzień” późnym wieczorem otwiera się przy pobudce – T2886; ciąg N1 dopiero po ustaleniu prowadzącego – T2968) – w `docs/odbior.md`.
    Stan strumieni i przebieg – `docs/ciag-n/*.md`, `docs/archiwum/postep-1.31-1.36.md` („Ciąg N”). Następny ciąg – do ustalenia z Tobą.
16. **1.39.0 i 1.42.0** (30.11–1.12, PR #117, #119): wydane; wpisy – `docs/archiwum/postep-1.35-1.42.md`
18. **1.43.0–1.47.0** (1–2.12, PR #120–#125): wydane; wpisy, uwagi na później i „Do potwierdzenia” – `docs/archiwum/postep-1.43-1.47.md`.

22. **1.48.0–1.51.0** (4.12, PR #127–#132: RD na iPhone'a, szybsze CI, odchudzony telefon, telefon sam pobiera część webową): WYDANE; wpisy, odbiór TEL-x i uwagi na później – `docs/archiwum/postep-1.48-1.51.md`.

26. **Zgłoszone 4.12 – do zrobienia (po pomysłach na lżejsze zamknięcie dnia):** (a) błąd: przy „Zamknij dzień” i innych
    działaniach czasem komunikat w rodzaju „tego bloku już nie ma” – kandydaci: `BLOCK_GONE` w `src/main/widget.ts`,
    „tego wiersza już nie ma” w `src/main/data/folder.ts` (odpowiedź rytuału na nieaktualny wiersz), `hub.ts:1114`;
    najpierw odtworzyć i ustalić, który; (b) mniej klikania w rytuale zamknięcia (odczuwany koszt, „Zadanie zrobione?”) –
    4.12 wybrane: B (jedno pytanie „Jak minął dzień?”, bloki pod „Rozwiń”), D („Wszystkie zrobione”), F (klawiatura);
    użytkownik dodał: ocena wielu bloków naraz (zaznaczanie hurtem) i „Jak poszło? lżej · jak zwykle · ciężej” na pasku
    po zakończeniu bloku. Decyzje D907–D912 (4.12). Makiety: https://claude.ai/artifact/9Xj7Xf5QoDkpgzy4itgxf8.
    **Dalej:** (b) – sesja A nocą 4→5.12 (punkt 27); (a) – sesja B (punkt 28).

27. **1.52.0–1.53.2 (lżejsze zamknięcie dnia, D907–D939, D950) i 28. 1.52.1–1.52.2 (błąd „tego bloku już nie ma”, D942–D949): WYDANE** 5.12; wpisy, odbiór i uwagi na później – `docs/archiwum/postep-1.52-1.53.md`.
29. **Przegląd intuicyjności – komputer i telefon (5.12, T5231): RAPORT GOTOWY**, aplikacja bez zmian. Raport:
    `docs/przeglad-intuicyjnosci/raport.md` (figury w `img/`), dokument: https://claude.ai/artifact/BmKeicJKArdFPoStgGcLsv.
    Odpowiedzi (5.12) → D951–D961, paczki A–H w `docs/plan.md`. **Dalej:** A i B równolegle po „dalej”; **Do Ciebie:** zrzuty ręczne.
30. **Paczki A i B przeglądu intuicyjności (D964–D973; 5.12) – WYDANE** 1.54.0 (PR #147) i 1.55.0 (PR #148); wpis, rundy przeglądu i uwagi na później – `docs/archiwum/postep-przeglad-A-B.md`; odbiór TEL-13.x, 1.55.0-OS.x, TEL-14.x.
31. **Ciąg autonomiczny C → E → D → F → G → H (D974–D1011; 5–6.12): WYDANE** 1.56.0–1.61.0; wpis – `docs/archiwum/postep-autonomiczny-C-H.md`.
32. **1.62.0 – bloki równoległe na telefonie (D1020–D1029, T5600–T5649) – wydane 6.12** (PR #155, v1.62.0); wpis, przeglądy, uwagi na później – `docs/archiwum/postep-1.62.md`; odbiór TEL-21.1–21.5.
33. **1.63.0 – rewamp graficzny 6a „Bliźniak z kategorią” + pasy energii B+ (D1030–D1035; od 11.12 wieczór, tryb autonomiczny ~20 h):** gałąź paczki
    `claude/1.63-rewamp`; prompt i materiały – `RD-rewamp-6a/` (lokalnie, wykluczone z gita). Decyzje 5 pytań przyjęte bez pytania wg rekomendacji (D1032–D1035).
    Etap F (równolegle): F1 rdzeń motywu jasny/ciemny (drzewo `r63f1`, T5651–T5679), F2 Inter + niełamliwe całości (`r63f2`, T5680–T5689),
    F3 silnik „przebieg dnia” (`r63f3`, T5690–T5709). Potem strumienie A1 PC Dziś + B+ (T5710–T5749), A2 reszta okien PC (T5750–T5789),
    B pasek pulpitu (T5790–T5809), C iPhone (T5810–T5849); przegląd funkcjonalny wieloagentowy + poprawki (T5850+); jeden PR, CI, v1.63.0, Setup.exe do Pobranych.
    **Stan 12.12 rano:** F, A1, A2, B, C i D1036 scalone. Przegląd funkcjonalny (Workflow): 47 znalezisk, 44 potwierdzone; poprawki w 5 grupach
    równolegle (G1 Dziś T5850–T5862, G2 wspólne T5870–T5876, G3 widoki T5890–T5899, G4p pasek T5910–T5914, G4t telefon T5920–T5923) scalone;
    `/code-review` runda 1 – 3 uwagi poprawione (T5930), runda 2 czysto. Lokalne E2E zielone (PC 214, telefon 210). **PR #158 scalony 12.12, v1.63.0 wydane (Latest).**
    Dalej: odbiór 1.63.0-WY.1–6 i TEL-22.1–2, odpowiedzi na „Pytania na później”. Niestabilny w CI (Node 26): `tests/fs/horizon.test.ts` „każdy dzień liczony raz”. Następne numery: D1037, T5931.
    Na później: P27 (folder danych 768–880 px, sprzed paczki), P31 (okna instalatora w starych kolorach), P34 (natywne tło paska przy zmianie trybu, D229).
34. **1.63.1 – rytuał dnia bez pracy + kontrast (D1037–D1039, T5931–T5933; 13.12):** gałąź `claude/rytual-dzien-bez-pracy`. Rytuał w dniu bez pracy
    wieczorem albo po ostatnim bloku (D1037), wiersz „Dzień bez pracy · odpoczynek” (D1038); audyt kontrastu (wykonawca, statyczny): aktywny tekst wszędzie ≥ 4,5 : 1,
    słabe: chipy dni Szablonów, wykres Statystyk, wyłączone przełączniki i przyciski – użytkownik wybrał tylko chipy (D1039, wykonawca Sonnet). `/code-review` xhigh
    runda 1 – 3 uwagi poprawione (T5933), runda 2 czysto. **PR #160 scalony 13.12** (CI za drugim razem – niestabilny E2E niżej), wydanie v1.63.1;
    Setup.exe 1.63.1 w Pobranych (kod jak w PR). Dalej: odbiór 1.63.1-RD.1–3. Następne numery: D1040, T5934.
    Uwagi na później: niestabilny E2E `smoke.spec.ts` „konwencje: długość „1h30”…” (Linux CI 13.12: szacunek pierwszej z trzech nowych spraw
    wrócił do „15 min” po Enter; lokalnie 5/5) – prawdopodobnie wyścig zapisu szacunku z zapisami tworzenia spraw; słabe miejsca kontrastu niewybrane w D1039
    (wykres Statystyk, wyłączone przełączniki i przyciski, ramki pól 6a).
35. **1.64.0 – „Zaparkuj” jak parking + „Zaczyna się sam / Kończy się sam” – WYDANE 13.12 (v1.64.0, PR #162):** D1040–D1059, T5934–T6080.
    Strumienie S1/S1u (parking) i S2/S2u (samoczynność), drzewa RD-164-* usunięte. `/code-review` xhigh: S1 – 4 rundy, S2 – 7 rund (ponad limit 3,
    bo liczenie czasu; koniec włączony po terminie – zdarzenie `selfend.seen`, T6074–T6076), S2u zmiana grupowa – 1 runda. Lokalny Setup.exe zbudowany.
    **Przyjęte bez pytania (wg rekomendacji, do potwierdzenia):** D1056 (ciąg poza komputerem: koniec, który otwiera ciąg – bez pytania i wiersza);
    T6074–T6076 (koniec włączony po terminie liczy się od pierwszego przebiegu, który widział go wyłączonego ≥ 5 min po terminie; włączony 1–5 min
    po terminie kończy o planowanym końcu; dzień prowadzony przez starszą wersję – też o planowanym końcu).
    **Odbiór:** `docs/odbior.md` 1.64.0-ZP.1–8 i SS.1–10. **Uwagi na później:** okienko nowego bloku w „Tygodniu” – sprawdzić wysokość po D1059;
    E2E pasów B+ (`pasy-warstwy.spec.ts`) pomija się w CI po ok. 18:10 UTC (oś za krótka) – do przemyślenia stała godzina w teście; ryzyko D706
    (przeciąganie zaparkowanego) niesprawdzone; `.claude/rules/timer.md` opisuje usunięte `decompressStarts` (T3375) – poprawić; stare drzewa
    w `.claude/worktrees/` (1.18–1.48) do przejrzenia i usunięcia. Cztery usprawnienia pracy – zrobione 13.12 (D1060, PR #164); testy zależne od pory – T6082 (PR #166). Następne numery: D1061, T6083.

## Do odbioru na Windows
- `docs/odbior.md`: na górze „Do odebrania” – krótka lista punktów w kolejności, która oszczędza czas, i „Tylko Ty”;
  niżej „Wszystkie punkty” – pełny opis każdego nieodebranego według etapu i numeru, z wersją przy nagłówku. Odebrany
  punkt dostaje `[x]` i datę, znika z listy na górze, a przy zamknięciu najbliższego etapu jego opis przechodzi do
  `docs/archiwum/odbior-odebrane.md` pod nagłówek swojego etapu (T536).

## Pytania na później
- Po 1.63 (rewamp 6a): pule G·E·B·C na pasku pulpitu (drugi wiersz, T5795)? Jasny tryb na iPhonie (zmiana natywna: Info.plist
  `UIUserInterfaceStyle`, tło Capacitora – nowe .ipa przez AltStore)? Panel dnia w Kalendarzu na PC, nazwy typów dni w komórkach
  miesiąca, Statystyki 2×2, −/+ kosztu w panelu bloku (D1011), stopka „było” przy blokach przyjętych, pole „Tryb” w kreatorze,
  kolory okien instalatora, „Dodaj” w dolnym menu telefonu wyszarzone (zmienia D951 – przyjęte wg makiety), krótsze „o HH:MM: N”
  do samej wartości przy braku miejsca (T5854), krawędź okienek paska jaśniejsza także w ciemnym (T5911).
- Po UX6 (D563 P5): pytanie „Zapisać zmianę serii?” pada przy wyborze innej pozycji i zamknięciu panelu, ale nie przy
  wyjściu z „Szablonów” (menu, Ctrl K) ani przy filtrze / przeniesieniu wiersza sprawy – rozszerzyć?
- Po G1 (1.0.1): czy zamknięcie dnia ma kończyć też zapauzowaną analizę tygodniową i bloki „po końcu pracy jak projekt”
  (dziś – jak „Koniec pracy”, D195 – zostają zapauzowane z kropką do 04:00)? Wyszło w przeglądzie G1, poza szkicem D.
- Po G1: czy „Koniec pracy?” ma padać po czasie do wyjaśnienia odpowiedzianym „praca” po bloku, który skończył się sam
  (D165 – dziś milczy; koniec potwierdzasz przyciskiem „Koniec pracy”)?
- Po G1: zapauzowany blok kończony przez „Koniec pracy”, „Tak” na „Koniec pracy?” i zamknięcie dnia ma na liście
  „zrobione automatycznie” tekst „<blok> zaparkowany („Koniec pracy”)”, choć jest zakończony – zmienić na „zakończony”?
- Po H1 (D350): „Cofnij” przy pauzie bloku elastycznego i przy starcie bloku stałego cofa parę (elastyczny biegnie dalej,
  stały niezaczęty) – tylko póki blok stały biegnie, potem oba wiersze są informacją. Inaczej: elastyczny dalej w tle,
  a stały na pierwszym planie? Albo „Cofnij” także po końcu bloku stałego?
- Po G3 (1.0.5): baner „Nie mogę teraz odczytać: … Zmiany tych zapisów poczekają” obiecuje czekanie także dla `rd.json`
  bez znanej wersji, którego zmiana jest odrzucana – zmienić na tekst jak D343 („zmiany zapiszesz, gdy da się je
  odczytać”)? Dla pliku uszkodzonego ze znaną wersją zmiana czeka jako pytanie „uszkodzony”.
- Po G3: przy niedostępnym folderze okno dalej pokazuje „Nie wszystkie logi tego dnia dało się teraz odczytać – dzień
  może być niepełny.” obok banera folderu – zostawić czy ukryć, gdy widać baner?
- Przed E4a: punkt 15 listy E0 niesprawdzony – czy OBS nagrywa przy wygaszonym ekranie; od 0.20.0 bez Próby sprawdzisz
  to przy prawdziwym wykładzie nagrywanym na tym komputerze (D184, „Ekran świeci”).
