# Postęp

Stan bieżący i kolejka (≤ 20 KB, D351). Zakończone wpisy: ciąg L (L1, L2) – `docs/archiwum/postep-ciag-L.md`, ciąg F – `docs/archiwum/postep-ciag-F.md`, ciąg E i sprawy
z 1–3.11 – `docs/archiwum/postep-ciag-E.md`, ciągi A–D – `docs/archiwum/postep-ciagi-A-D.md`, E0–E6 –
`docs/archiwum/postep-E0.md` … `postep-E6.md` (Grep po wersji, zadaniu albo decyzji). Po scaleniu PR jego wpis idzie do
archiwum ciągu, tu zostaje jedna linia w tabeli.

## Teraz
- **24.12 – „Mniej klikania, runda 2”:** wybór użytkownika z raportu (`docs/przeglad-klikania-2/raport.html`) wpisany jako D1094–D1131; plan sześciu paczek
  1.71.0–1.76.0 na początku `docs/plan.md`, ciąg bez pauz. W toku: paczka 1 (1.71.0, gałąź `claude/project-thread-q9e91g`). Następne numery: D1132, T6351.
- **22.12 – v1.70.0 wydana** (PR #186, merge cb966c5, CI zielone z Windows, wydanie 06:05 UTC; wpis „Paczka 1.70.0” niżej): naprawy przeglądu poprawności (T6268),
  testów własności, rozjazdów z FI, odbioru maszynowego (T6267) i zależności (Electron 45, Vite 8, TS 7, Capacitor 8.7.1); telefon – nowe `.ipa` przez AltStore (T6341).
  Po wydaniu: 563 punkty odbioru maszynowego („przechodzi”, „zastąpione”) odebrane zbiorczo za zgodą użytkownika (D1093) – opisy w archiwum.
  **Dalej:** odpowiedzi na pytania klasy c paczki 1.70.0 i „Do przejrzenia” (D1088–D1092; D1091 – jawna odpowiedź). 
- **Stan 19.12.2026:** `main` = v1.69.2 (PR #180 scalony 18.12, wydanie opublikowane 16:23 UTC, bieg 50336721959): nocny „+ Blok” kończy się najpóźniej o 04:00 (D1086), nigdy przed „teraz”
  (D1087), plus poprawka paska T6255; bez wersji scalone: ZT1 – zegar testowy Electrona (T6259–T6263, PR #182) i ZT2 – cały zestaw E2E o innej godzinie i dniu (T6264,
  PR #183, merge 7fc2ddc, CI zielone z Windows) z T6265 (klawisze dnia słyszane od razu – wejdzie do następnego wydania). 
- **Użytkownik poza komputerem 18.12 ok. 23:00 – 20.12 ok. 17:00 UTC (40 h, wiadomość powtórzona 19.12 ok. 01:10):** decyzje według domniemanej woli, inaczej według
  rekomendacji (profil D1084 – klasa (c) bez pytania, zapis jak (b) w „Do przejrzenia”). Tylko praca techniczna (klasa a) z „Uwag na później”; nic nowego widocznego,
  żadnych liczb ze znaczeniem (strefy 4, 8, 13) – te czekają na powrót. Kolejka stoi na „dalej” (K).
- **Czeka na Ciebie:** odbiór 1.69.2 (NB.1–2, TEL.1), 1.69.1 (RJ.1, TEL.1), 1.69.0 (RD.1–3, SS.1–3, TEL.1), 1.68.0 (MK.1–5, TEL.1), 1.67.0 (MK.1–7, TEL.1), 1.66.x (1.66.0-RD.1–4, TEL.1, 1.66.1-RD.1), 1.65.0 (RD.1, TEL.1), 1.64.0 (`docs/odbior.md`: ZP.1–8, SS.1–10) i 1.63.x (WY.1–6, TEL-22.1–2, RD.1–3);
  „Do przejrzenia” niżej; odpowiedzi w „Pytania na później”.
- **Uwagi na później (1.64.0):** wysokość okienka nowego bloku w „Tygodniu” po D1059; ryzyko D706 (przeciąganie zaparkowanego);
  stare drzewa w `.claude/worktrees/` (1.18–1.48) do usunięcia.
  1.69.2 (przegląd r2, sprzed zmiany): w noc zmiany czasu na zimowy minuta drugiej 02:xx znaczy pierwszą – nowy blok o 02:xx drugiej może stanąć godzinę wstecz.
  FI: `tests/mobile/phone.test.ts` „logowanie … Retry-After 300 s” raz padł (13.12 22:57 UTC), po ponowieniu zielony.
- **Uwagi na później (1.67.0, przegląd r2–r3):** „Cofnij” hurtu kosztów w przeglądzie kalibracji działa od teraz – czas między zatwierdzeniem a cofnięciem
  liczy się po nowych kosztach (T6170); „Cofnij” jednego kosztu (`costSourceSave`, `lengthSourceSave`) pisze wpis i migawkę dnia w chwili zmiany – migawka
  zapisana później z wcześniejszą chwilą stoi pod migawkami z międzyczasu (np. zmiana typu dnia), a cofnięcie następnego dnia nie przelicza dnia zmiany.
- **Uwagi na później (ZT2, 19.12):** 5 możliwych błędów z przeglądu kodu 1.69.0 (D1082, D1083) sprawdzone czytaniem (T6266) – cztery bez zmiany: dwa nieosiągalne
  (`restDayOf`, częściowa odmowa startów), jeden zgodny z T6244 (`undoEditDays`), lustro `autoEnd` w migawce dnia – okno wersji mieszanych minęło; piąty – pytanie niżej.
- **Pytanie na później (D1082, „Cofnij” przesunięcia reszty dnia):** blok grupy, który zaczął się razem z pierwszym, wraca do „zaczęty” także wtedy, gdy pierwszy
  po przesunięciu odwołałeś albo zaparkowałeś (`restStartsAgain` – osobny start). Zostawić go cofniętego razem z pierwszym (rekomendacja – jak para T6245)?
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
9. D1086 (wg profilu R4: D1042, KC29): propozycja godziny „Zaplanuj…” (sprawa, grupa, „Zaplanuj” w panelach) w nocy bez miejsca do 04:00 – jak nowy blok,
   koniec najpóźniej 04:00, nie przed „teraz” (D1087). Alternatywa: zostawić „03:58 +1”. Cofnięcie: osobna funkcja dla `caseFreeStart` bez ograniczenia (jedna zmiana, bez danych).

10. 1.70.0 – D1088: seria w pytaniach i banerach „↻ <nazwa bloku>” (było „Rekord”). Alternatywa „Seria bloków”. Cofnięcie: gałąź `recordTitle`.
11. 1.70.0 – D1089: „Cofnij” kopii dnia zostawia dzień zmieniony po kopii (jak kopia tygodnia, N16). Alternatywa: cofać same skopiowane bloki. Cofnięcie: `copyDayTo`.
12. 1.70.0 – D1090: komunikat „Plik … ma atrybut „tylko do odczytu” – zdejmij go we właściwościach pliku.” (FI). Alternatywa: przycisk „Zdejmij blokadę” jak FI. Cofnięcie: `readOnlyOr`.
13. 1.70.0 – **D1091 (jawna odpowiedź, strefa 4):** ekran błędu widoku „Ten widok napotkał błąd” z „Spróbuj ponownie”, „Wróć do „Dziś””, „Otwórz logi” (FI T707) zamiast pustego okna.
    Alternatywa: makiety do wyboru. Cofnięcie: zdjęcie `ErrorBoundary`/`WindowBoundary` (jedno wydanie).
14. 1.70.0 – D1092: kafel zapauzowanego bloku „· pauza” (słowo paska). Alternatywa „zapauzowany” jak w „Tygodniu”. Cofnięcie: `runMark`.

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
8.–40. **1.21.0–1.69.2, ZT1, ZT2** (14.11–19.12): wydane / scalone; pozycje kolejki – `docs/archiwum/postep-kolejka-1.21-1.69.md`.
41. **Paczka 1.70.0 – autonomia 21–22.12 (przegląd poprawności, testy własności, rozjazdy z FI, odbiór maszynowy, zależności): PRZYGOTOWANA** na `claude/paczka-autonomia-rd` (bez PR – PR, CI i wydanie robi sesja główna). Wpis niżej.

## Paczka 1.70.0 (21–22.12, autonomia; gałąź `claude/paczka-autonomia-rd`)
- **Zakres:** 32 potwierdzone znaleziska przeglądu poprawności (CZ-1 i DA-2 częściowo; AK-6, TE-5 potwierdzone i poprawione), 8 błędów testów
  własności, 20 rozjazdów z FI (granice błędów okien i telefonu, limit czasu tokenu, przerywalne Retry-After, `forbidOnly`…), 22 błędy odbioru
  maszynowego (16 poprawionych, 6 bez zmian z uzasadnieniem), zależności z PR #185 (T6335–T6343, przenumerowane z T6310–T6318). Szczegóły, tabele
  id → test → T, rundy przeglądu: `docs/przeglad-poprawnosci/naprawy.md`; zależności: `docs/zaleznosci-raport.md`.
- **Decyzje:** T6267–T6268, T6270–T6317, T6320–T6329, T6331–T6348 (`docs/decyzje-techniczne.md`); D1088–D1092 „do przejrzenia” (wyżej, 10–14).
- **Przegląd:** przegląd poprawności – 4 rundy (6 → 7 → 6 → 0 ważnych; czwarta wg D551 po regresjach doby 25 h); odbiór maszynowy – 2 rundy (2 → 0).
- **Testy paczki (22.12, po `npm ci` na Electron 45 / Vite 8 / TS 7 / Capacitor 8.7.1):** typecheck, build, lint, check-context, `check-code --mobile` – ok;
  `npm test` 10 792 (8 pominiętych), E2E komputera 230, E2E telefonu (Chromium) 216 – zero błędów. WebKit i Windows – CI.
- **Telefon:** zmiana `@capacitor/*` zmienia odcisk natywny – nowe `.ipa` przez AltStore (T6341); CHANGELOG to mówi.
- **Uwagi na później:** `docs/przeglad-poprawnosci/naprawy.md` („Uwagi na później”, dwie sekcje) – m.in. bufor kotwicy w `placesOf`, `folders.ts` przy stale
  zablokowanym `.presence`, zapis list starych notatek (`* a` → `- a`), martwy `HorizonBlockState` 'parked'.
- **Pytania (klasa c, rekomendacja pierwsza; brak odpowiedzi = rekomendacja):**
  1. Druga 02:xx w modelu planu – pole `startPick` i wybór „pierwsza / druga”? **Nie** (jedna godzina w roku; wystarczy „teraz”, D1087).
  2. Minuta kalibracji „felt” po en-1 (31/29 → 30/30, T6307)? **Zostawić** (D1042).
  3. Zwykłe kopie konfliktowe bez pliku czekają jak `-IPHONE-` (DA-2)? **Tak, osobnym zadaniem.**
  4. Po „Zostaw moje” przy bloku usuniętym gdzie indziej – dymek „<dzień>: tego bloku już nie ma (usunięty na innym komputerze) – Twoja zmiana jest w Historii.” z „Historia”? **Tak.**
  5. Telefon przy dławieniu czeka do końca Retry-After po powrocie na pierwszy plan (FI `throttledUntil`)? **Tak, tylko 429/503** (zmienia T4089/T4092).
  6. „Removed elsewhere” przy zajętej historii – pytanie „Nie mogę teraz odczytać historii tego rekordu – spróbuj za chwilę.”? **Tak.**
  7. Ustawienia → Aktualizacje „pobieram… N %” jak baner? **Tak.**
  8. SNT3.2 – kursywa par `*x*`/`_x_` w edytorze starej notatki (plik co do znaku)? **Zostawić** (Markdown, D388).
  9. SZ2 – niepoprawna data w „Od” czyści zaznaczenie (T2204)? **Zostawić** (opis odbioru poprawiony).
  10. „Zaparkuj” w panelu niezaczętego i zapauzowanego bloku? **Dodać** (D1040, ta sama akcja co menu).
  11. OS.3 – przeciągnięty „X” zabiera bloki obok z odstępem (D965) czy wychodzi z grupy (D497)? **D497** (D970 go powołuje); opis odbioru OS.3 czeka na odpowiedź.
  12. A.10 – notka „Szablonów” także z progiem sprzed „Zmiany od”? **Nie** (T2975/T3027; opis poprawiony).
  13. Linia „Nakłada się na 1 blok · Rozsuń” mówi, że blok jest ukryty? **Nie** (D428 – linia po przesunięciu).
  14. TEL-16.5 – dwie linie nagłówka „3 dni” na 390 px? **Zostawić T5423** (≤ 80 px; opis poprawiony); alternatywy: typ kolorem, skróty.
  15. Wyłączony przycisk główny arkuszy i ekranów telefonu jak wyłączony `.btn-accent` (T5872)? **Tak.**
  16. „Dodaj” szkicu bloku z pustą nazwą wyłączony? **Nie** (nazwa opcjonalna).
  17. Słownik „prośba/prośby” (D383, D999)? **Nie zmieniać**; specyfikacja l. 1840 „ekran Prośby” – poprawić w dokumencie.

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
- Starsze pytania (UX6, G1, G3, E4a) – `docs/archiwum/postep-kolejka-1.21-1.69.md`.
