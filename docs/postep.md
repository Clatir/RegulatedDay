# Postęp

Stan bieżący i kolejka (≤ 20 KB, D351). Zakończone wpisy: ciąg L (L1, L2) – `docs/archiwum/postep-ciag-L.md`, ciąg F – `docs/archiwum/postep-ciag-F.md`, ciąg E i sprawy
z 1–3.11 – `docs/archiwum/postep-ciag-E.md`, ciągi A–D – `docs/archiwum/postep-ciagi-A-D.md`, E0–E6 –
`docs/archiwum/postep-E0.md` … `postep-E6.md` (Grep po wersji, zadaniu albo decyzji). Po scaleniu PR jego wpis idzie do
archiwum ciągu, tu zostaje jedna linia w tabeli.

## Stan bieżący
- **K (przegląd kalibracji):** rytuał od 29.10 (`ritualFrom`), 9.11 w `grades/` 17 linii z dwóch komputerów – 14 dni
  kwalifikujących się najwcześniej ok. 12.11, najpóźniej 26.11 (28 dni). Aplikacja sama proponuje przegląd rano
  (E7d.2) – wtedy „dalej” na K, po nim E9.
- **Pomocnik na tym komputerze działa od 9.11:** pliki przywrócone z kwarantanny Malwarebytes, aktualizacja 1.0.4 →
  1.1.0 wgrała je od nowa i zostały (`main.log` 18:48 „pomocnik działa”), pasek pulpitu się pokazuje. Od 6.11 do 9.11
  działało bez pomocnika (ENOENT). Teraz do odbioru E4b.12, E8m.1 i inne punkty pomocnika; po każdej aktualizacji
  sprawdzić, czy `rd-helper.exe` i `rd-guard.exe` są w `resources\helper`.
- **E4b.12 nie przechodzi (27.10):** uchwyt ⠿ widać po najechaniu, ale po chwyceniu pasek nawet nie drgnie („Zawsze na
  wierzchu”, pasek na drugim monitorze VG27B nad głównym – współrzędne ujemne). Test prawdziwą myszą (SendInput) w CI
  na Windows przechodzi w obu wariantach. Od 0.11.0 ślad w `main.log` („pasek: chwycony za uchwyt …”, „pasek: puszczony
  (up|cancel|lost) po N ruchach …”) – po Twojej próbie czytam `%APPDATA%\Regulated Day\logs\main.log`.
- Z plików 27.10 (dowody do odbioru, nie odhaczone): `backups\aktualizacje` – 5 ZIP-ów 0.1.1→0.7.0 … 0.10.0→0.10.1,
  każdy otwiera się (7–10 plików) – E3.12; `backups\daily\2026-10-27.zip` (9 plików) – E6b.2 do sprawdzenia po
  następnym dniu z aplikacją po 12:00; `main.log` – „kreator zakończony” 27.10 (E3.1), aktualizacje 0.7.0→0.10.1 czyste
  (E6b.1–E7b.1; 0.2.0–0.6.0 przeskoczone, więc E5.1 i E6a.1 tylko „dane całe”).
- Rejestry decyzji (D308, T535, T840, T857, T935): `docs/decyzje.md` – D; `docs/decyzje-techniczne.md` – T1997 i nowsze, `docs/decyzje-techniczne-T1100-T1999.md` – T1100–T1996 (T1997), `docs/decyzje-techniczne-T1000-T1099.md` – T1000–T1099 (T1967), `docs/decyzje-techniczne-T700-T999.md` – T700–T999 (T1210),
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
13. **1.35.0 – „Przelicz koszty ×N” (D566, D567)** i **1.36.0 – własny mnożnik, energia przed check-inem (T2430, T2431):** wydane 22.11
    (PR #110, #111; `v1.36.0` 21:01 UTC); wpisy i uwagi na później – `docs/archiwum/postep-1.31-1.36.md`; odbiór SK1–SK2, EA1 w `docs/odbior.md`.

14. **1.37.0 – koszt na godzinę −100…100 (D568, T2440, T2441):** wydane 23.11 (PR #112, `main` dedfae2, `v1.37.0` 03:00 UTC); wpis, przeglądy r1–r3 i uwagi na później – `docs/archiwum/postep-1.31-1.36.md`; odbiór KZ1.1–KZ1.2 w `docs/odbior.md`.

15. **Ciąg N – lżejsza obsługa + 1.38.1 + 1.38.2 (D569–D665, T2450–T3172): WYDANE.** `v1.38.1` (30.11 08:40 UTC; PR #114 + poprawka testu PR #115) i `v1.38.2` (30.11 10:13 UTC; PR #116);
    1.38.0 nie wydane osobno (PR #113 zamknięty – zawarte w 1.38.1). Lokalny instalator 1.38.2 w Pobranych (30.11 07:30, kod jak w wydaniu). Drzewa ciągu usunięte, sesje strumieni zakończone.
    **Do Ciebie:** odbiór na Windows – `docs/odbior.md` (sekcje N, 1.38.1, 1.38.2) i przegląd decyzji przyjętych bez pytania D580–D639 (D573); „Uwagi na później” (ciąg N, 1.38.1, 1.38.2) i pytania produktowe
    (napis kosztu niskiego kafelka w oknie ~860 px – D501; „Tydzień” późnym wieczorem otwiera się przy pobudce – T2886; ciąg N1 dopiero po ustaleniu prowadzącego – T2968) – w `docs/odbior.md`.
    Stan strumieni i przebieg – `docs/ciag-n/*.md`, `docs/archiwum/postep-1.31-1.36.md` („Ciąg N”). Następny ciąg – do ustalenia z Tobą.
16. **Paczka 1.39.0 – uwagi użytkownika 30.11 (D666–D693): PR z pełnym CI.** Gałąź `claude/1.39.0` – A, B, C scalone, wersja 1.39.0 i CHANGELOG, wszystko wypchnięte
    (drzewa `E:\CC-Projekty\RD-139a|b|c`, gałęzie `claude/1.39-a|b|c`). W trakcie doszły D673–D693: kolizje „Skończyłem”/„Zaparkuj”/„Zakończ teraz”, sztywne „wcześniej”,
    ostrzeżenia tylko stały/chroniony; D676 (prognoza „obok stałego”) odłożone (D683, szkic `docs/archiwum/1.39/d676-forecast.patch`); **D667 samoczynny koniec regeneracji
    po 8 rundach przeglądu wyłączony przełącznikiem `REGEN_AUTO_END` (D693)** – nowy mechanizm w 1.40.0 (R1). Przegląd xhigh r1–r9 (r9 czysty: przy wyłączonym
    zachowanie jak v1.38.2); T: A T3173–T3199, T3240–T3244; B T3200–T3219, T3245–T3251; C T3220–T3238. Testy lokalne 7063 zielone; lokalny instalator 17:20 (87acce20).
    Śledztwo energii 30.11: dwa modele energii dziś (fakty vs rysunek `assumePlan`), trzy progi, różny zakres, obwódka na bloku z przodu – decyzje D688–D691, plan
    „Paczka 1.40.0” w `docs/plan.md`, testy odtworzenia na gałęzi `claude/1.40-energia`. Dalej: PR → CI Linux+Windows → scalenie → wydanie → odbiór 1.39.0 (`docs/odbior.md`)
    → „dalej” na 1.40.0. Uwagi na później: tekst odmowy „Odwołaj”/„Zaparkuj” po „Odbył się wg planu” („ten blok już się zaczął”); opcja `only` w `pushApart` bez
    użytkownika; „Zaparkuj” z menu daje linię w oknie, nie w pasku; test `regen-auto-end-off` „jednym ciągiem” nie odróżnia przełącznika (dodać przypadek z
    `regenEndsByPlan` false); ciąg przy komputerze innego bloku niż regeneracja kończy się w chwili wznowienia po czasie (stare, D570).
17. **Paczka 1.41.0 – „Zaplanuj…” z mini-„Dziś” (D694): Z1, Z2 i przegląd high r1 gotowe 30.11; PR do `main` po wydaniu 1.39.0.** Gałąź `claude/1.41-zaplanuj`
    (drzewo `E:\CC-Projekty\RD-141a`). Z1 – zapis „obok” (`besidePlace`, T3253–T3261; odpowiedzi użytkownika: inna długość w tej samej grupie – nowa długość, pierwszy plan jak dziś,
    tekst `BESIDE_REFUSED`); Z2 – mini-„Dziś” w `PlanAxis` (T3262–T3266); przegląd r1: 1 ważne + 6 poprawionych z testami (T3267–T3268). Testy: unit/web 7112 (jeden niestabilny
    `installer-close` – sam przechodzi; w PATH musi być WindowsPowerShell), E2E `cases.spec.ts` 21/21. Wydanie przed energią („co gotowe, to pierwsze”, użytkownik 30.11) – T3269.
    Odbiór 1.41.0-Z.1–Z.3. Pytania do użytkownika: „Równolegle” przy minionym bloku – szare z podpowiedzią (dziś) czy ukryte; dymek po zapisie „obok” – osobny (dziś) czy jeden
    z „Zaplanowano…”. Uwagi na później: „teraz” zapisu vs podglądu przy celu zaczętym (minuta różnicy); „od” przy zmianie długości czyta `startMin` starego bloku.
    **Energia (paczka „1.40.0”, wyjdzie jako 1.42.0 – T3269):** diagnoza Fable 30.11 – pas = silnik co do punktu, rozbieżność z jednostki „na godzinę ×3”, podłogi 0–100 i −2
    przełączeń; decyzje D695–D696 (koszt całości), K1 w toku (`claude/1.40-energia`, drzewo `RD-139c`), potem E1–E3; R1 czeka na pytania.

## Do odbioru na Windows
- `docs/odbior.md`: na górze „Do odebrania” – krótka lista punktów w kolejności, która oszczędza czas, i „Tylko Ty”;
  niżej „Wszystkie punkty” – pełny opis każdego nieodebranego według etapu i numeru, z wersją przy nagłówku. Odebrany
  punkt dostaje `[x]` i datę, znika z listy na górze, a przy zamknięciu najbliższego etapu jego opis przechodzi do
  `docs/archiwum/odbior-odebrane.md` pod nagłówek swojego etapu (T536).

## Pytania na później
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
