# Postęp

Stan bieżący i kolejka (≤ 20 KB, D351). Zakończone wpisy: ciąg L (L1, L2) – `docs/archiwum/postep-ciag-L.md`, ciąg F – `docs/archiwum/postep-ciag-F.md`, ciąg E i sprawy
z 1–3.11 – `docs/archiwum/postep-ciag-E.md`, ciągi A–D – `docs/archiwum/postep-ciagi-A-D.md`, E0–E6 –
`docs/archiwum/postep-E0.md` … `postep-E6.md` (Grep po wersji, zadaniu albo decyzji). Po scaleniu PR jego wpis idzie do
archiwum ciągu, tu zostaje jedna linia w tabeli.

## Teraz
- **Stan 18.12.2026:** `main` = v1.69.0 + profil decyzyjny (PR #175 scalony 17.12; D1084, T6248). Gałąź `claude/youthful-ride-o473zh`:
  1.69.1 – przyciski „Jak minął dzień?” zwykłej wielkości (D1085, punkt 36 kolejki) – wydanie od razu na Twoje „wydaj teraz” (18.12, zamiast
  paczki D413): PR do `main`, po zielonym CI scalenie i sprawdzenie wydania. Następne numery: D1086, T6254.
- **Czeka na Ciebie:** odbiór 1.69.0 (RD.1–3, SS.1–3, TEL.1), 1.68.0 (MK.1–5, TEL.1), 1.67.0 (MK.1–7, TEL.1), 1.66.x (1.66.0-RD.1–4, TEL.1, 1.66.1-RD.1), 1.65.0 (RD.1, TEL.1), 1.64.0 (`docs/odbior.md`: ZP.1–8, SS.1–10) i 1.63.x (WY.1–6, TEL-22.1–2, RD.1–3);
  „Do przejrzenia” niżej; odpowiedzi w „Pytania na później”.
- **Uwagi na później (1.64.0):** wysokość okienka nowego bloku w „Tygodniu” po D1059; `pasy-warstwy.spec.ts` pomija się w CI
  po ok. 18:10 UTC; ryzyko D706 (przeciąganie zaparkowanego); `.claude/rules/timer.md` opisuje usunięte `decompressStarts`;
  stare drzewa w `.claude/worktrees/` (1.18–1.48) do usunięcia.
  FI: `tests/mobile/phone.test.ts` „logowanie … Retry-After 300 s” raz padł (13.12 22:57 UTC), po ponowieniu zielony.
- **Uwagi na później (1.67.0, przegląd r2–r3):** „Cofnij” hurtu kosztów w przeglądzie kalibracji działa od teraz – czas między zatwierdzeniem a cofnięciem
  liczy się po nowych kosztach (T6170); „Cofnij” jednego kosztu (`costSourceSave`, `lengthSourceSave`) pisze wpis i migawkę dnia w chwili zmiany – migawka
  zapisana później z wcześniejszą chwilą stoi pod migawkami z międzyczasu (np. zmiana typu dnia), a cofnięcie następnego dnia nie przelicza dnia zmiany.
  E2E `ritual-twice`, `screens`, `end-copy` liczą `logicalMinuteOf(…, Date.now())` bez zaokrąglenia – sprawdzić, czy piszą taką minutę do pliku dnia (T6119).
- **Pytanie na później (D1042, spójność):** po północy dnia logicznego pasek pisze „Kolacja – zacznie się sam o 00:38”
  (godzina zegarowa, jak każda linia paska), a kafelek „Dziś” – „zacznie się sam o 00:38 +1”. Ujednolicić (pasek też z „+1”)?
  Testy pilnują stanu obecnego (T6082).
- **Przegląd kalibracji (K):** aplikacja sama proponuje go rano (E7d.2) – wtedy „dalej” na K, po nim E9. Starsze punkty stanu
  z października–listopada (pomocnik i Malwarebytes, E4b.12, dowody z 27.10) – `docs/archiwum/postep-stan-pazdziernik-listopad.md`.

## Do przejrzenia (profil decyzji, D1084)
Decyzje przyjęte bez pytania. Bez odpowiedzi do startu następnej paczki → „zostaw” (zapis według
`.claude/profil-projektu.md` „Zapis”, pozycja znika stąd). Zmiana pozycji = nowa decyzja D i wpis w dzienniku korekt (`.claude/profil-projektu.md`).
1. Ciąg N (D573, 24.11): D580–D639 – bufory dekompresji, „Przesuń resztę dnia”, szybki zapis, „Ostatnio usunięte”,
   bloki przy komputerze jednym ciągiem, „Skopiuj tydzień”, „Ponów” (tabela „Ciąg N” w `docs/plan.md`).
2. Paczka 1.38.2: D658–D661 – oś dnia w „Zaplanuj…”, najbliższe wolne miejsca, krótkie zapisy dat, znak „nie liczy się
   do energii”.
3. Telefon: D814–D816 (D814 zastąpiona przez D822), D896–D897 – ostrzeżenie o starszym PC, stały baner przy niedostępnej
   pamięci, zmiana z telefonu do Historii rekordu.
4. „Jak poszło?” i oceny (noc 4→5.12): D913–D927, D933–D939 (D913 zastąpiona przez D930) – „×” paska, ocena kategorii,
   domyślne „jak zwykle”, ranking od 3 odpowiedzi.
5. Paczki C–H przeglądu intuicyjności (D974, 5–6.12): D975–D1011 – jedna reguła „Cofnij”, jeden dymek, telefon „Więcej”,
   „Niezamknięte dni”, prośba bez osoby, klawiatura na osi.
6. Rewamp: D1032–D1036 – pasy energii przy osi jako opcja, pasy B+ na telefonie, nazwy bez zmian.
7. Tryb „jednym ciągiem”: D1056 (samoczynny koniec bloku poza komputerem jak koniec ciągu) i T6074–T6076 (przeglądy).
8. 1.69.1 (D1085, telefon – wg profilu R4: D1042, D1063): na telefonie „Lżej · Jak zwykle · Ciężej” rytuału mają wysokość zwykłego przycisku
   telefonu (44 pt) zamiast 52 px, dalej jeden pod drugim na całą szerokość. Alternatywa: zostawić 52 px. Cofnięcie: `h-[52px]` przy `compact`
   w `DayClose.tsx` (jedna zmiana, bez danych).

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
33. **1.63.0–1.66.1** (11–15.12: rewamp 6a, rytuał dnia bez pracy, „Zaparkuj” jak parking, samoczynny start/koniec, szybsza synchronizacja telefonu, rytuał na jednym ekranie, „Przesuń resztę dnia o…”): WYDANE; wpisy, przeglądy, „Przyjęte bez pytania” i uwagi na później – `docs/archiwum/postep-1.63-1.66.md`.

34. **1.67.0–1.68.0 – „Mniej klikania”: ocena, pytania i planowanie (D1068–D1081; 17.12):** WYDANE (PR #172, #173); wpisy, przeglądy i uwagi na później – `docs/archiwum/postep-1.67-1.68.md`; odbiór 1.67.0-MK.1–7, TEL.1, 1.68.0-MK.1–5, TEL.1.
35. **1.69.0 – „Przesuń resztę dnia o…” i jeden przełącznik „Zaczyna i kończy się sam” (D1082, D1083; 17.12):** WYDANE (PR #174); wpis, przegląd i uwagi na później – `docs/archiwum/postep-1.69.md`; odbiór 1.69.0-RD.1–3, SS.1–3, TEL.1.
36. **1.69.1 – przyciski „Jak minął dzień?” zwykłej wielkości (zgłoszenie 17.12 ze zrzutem, D1085; 18.12):** gałąź `claude/youthful-ride-o473zh`.
    `DayClose.tsx`: odpowiedzi to zwykły `.btn` (28 px, 13 px, szerokie jak napis, `flex-wrap`) jak „Zamknij dzień” – było 48 px, 14 px, `flex-1` na całą kartę;
    telefon `w-full` bez `h-[52px]` (wysokość z `phone.css`, 44 pt – „Do przejrzenia” 8). Testy: `ritual-folded.test.ts` (klasy; pada na starym), E2E
    `screens.spec.ts` „rytuał (D907…)” – wysokość = „Zamknij dzień”, szerokość < 160 px (pada na starym: 48 ≠ 28); `npm test` 10445 / 1 znany `config.test.ts`
    (root), typecheck, build, lint ok; `/code-review` high – bez ważnych uwag. Do odbioru: 1.69.1-RJ.1, TEL.1. **Dalej:** wydanie 1.69.1 od razu (Twoja decyzja
    18.12) – PR [#176](https://github.com/Clatir/RegulatedDay/pull/176); CI run 50194909524 (00:43 UTC) czerwony tylko przez E2E telefonu w WebKit
    `tel4.spec.ts:673` „+ Blok”: zmieniony szkic… (reszta przerwana) – pada też na czystym `main` w nocy: między ok. 01:30 a 04:00 drugi „+ Blok” dostaje start
    „03:58 +1” (koniec dnia logicznego), zapisuje się („Dodano blok”), ale nie ma kafla na osi; z zegarem 15:00 test przechodzi. Drugi bieg (02:15 PL): też
    `density-screens.spec.ts:170` („02:00 +1”, nocny) i mój E2E na Windows – karta 424 px, warunek „< ¼ karty” za ostry; teraz: „Lżej” węższe od „Jak zwykle”,
    rząd kończy się ≥ 40 px przed prawą krawędzią (pada na starym kodzie). Trzeci bieg 50216786908 (04:23 PL): czerwony `tests/e2e/block-autosave.spec.ts:210`
    (szkic na jutro: 3 bloki zamiast 2) – pada też lokalnie na czystym `main` o 04:4x PL, w CI 17.12 (12–16 PL) przechodził; aplikacja liczy czas w Europe/Warsaw
    na sztywno, więc strefą tego nie sprawdzisz. 09:30 PL: `tel4:673` i `density-screens:170` przechodzą (nocne), `block-autosave:210` pada dalej – w piątek
    „jutro” to sobota z blokiem szablonu „Analiza tygodniowa”, który przeciągnięty szkic rozsuwa (D367) i zapisuje w pliku; test liczy już tylko bloki `origin: 'user'`
    (T6249; cały plik 6/6). **Dalej:** nowy bieg CI (push 18.12 rano), po zielonym scalić i sprawdzić wydanie; potem wpis do archiwum, lista do `docs/archiwum/gotowe-1.69.1.json`.
    **Uwaga na później:** „+ Blok” w nocy (przed 04:00) stawia blok poza osią – sprawdzić `freshPlace` / `freeHourStart`; testy E2E telefonu zależne od pory
    (padają ok. 01:30–04:00 PL): `tel4:673`, `density-screens:170` – ustalić zegar w teście.

## Do odbioru na Windows
- `docs/odbior.md`: na górze „Do odebrania” – krótka lista punktów w kolejności, która oszczędza czas, i „Tylko Ty”;
  niżej „Wszystkie punkty” – pełny opis każdego nieodebranego według etapu i numeru, z wersją przy nagłówku. Odebrany
  punkt dostaje `[x]` i datę, znika z listy na górze, a przy zamknięciu najbliższego etapu jego opis przechodzi do
  `docs/archiwum/odbior-odebrane.md` pod nagłówek swojego etapu (T536).

## Pytania na później
- Po 1.66.1 (T6089): bloki po swojej godzinie, których oś nie rysuje na miejscu z planu (stoją razem na „teraz”), po „Przesuń resztę dnia o…”
  dalej stoją razem – ułożyć je po kolei?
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
