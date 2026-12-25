# Postęp

Stan bieżący i kolejka (≤ 20 KB, D351). Zakończone wpisy: ciąg L (L1, L2) – `docs/archiwum/postep-ciag-L.md`, ciąg F – `docs/archiwum/postep-ciag-F.md`, ciąg E i sprawy
z 1–3.11 – `docs/archiwum/postep-ciag-E.md`, ciągi A–D – `docs/archiwum/postep-ciagi-A-D.md`, E0–E6 –
`docs/archiwum/postep-E0.md` … `postep-E6.md` (Grep po wersji, zadaniu albo decyzji). Po scaleniu PR jego wpis idzie do
archiwum ciągu, tu zostaje jedna linia w tabeli.

## Teraz
- **24.12 – „Mniej klikania, runda 2”:** wybór użytkownika z raportu (`docs/przeglad-klikania-2/raport.html`) = D1094–D1131; plan sześciu paczek 1.71.0–1.76.0 na początku
  `docs/plan.md`, ciąg bez pauz. Paczki 1.71.0 (PR #191) i 1.72.0 (PR #192) wydane 24.12. **Teraz: paczka 3 (1.73.0)** – PR z gałęzi `claude/project-thread-q9e91g`; po zielonym CI scalić i sprawdzić
  wydanie, potem paczka 4 (D1120–D1124). Opisy zadań dla wykonawców: `docs/przeglad-klikania-2/raport.html` i wiersze D. Następne numery: D1158, T6700.
- **22.12 – v1.70.0 wydana** (PR #186, merge cb966c5, CI zielone z Windows, wydanie 06:05 UTC; wpis – `docs/archiwum/postep-paczka-1.70.0.md`): naprawy przeglądu poprawności (T6268),
  testów własności, rozjazdów z FI, odbioru maszynowego (T6267) i zależności (Electron 45, Vite 8, TS 7, Capacitor 8.7.1); telefon – nowe `.ipa` przez AltStore (T6341).
  Po wydaniu: 563 punkty odbioru maszynowego („przechodzi”, „zastąpione”) odebrane zbiorczo za zgodą użytkownika (D1093) – opisy w archiwum.
  17 pytań klasy c tej paczki z rekomendacjami – `docs/archiwum/postep-paczka-1.70.0.md` (brak odpowiedzi = rekomendacja); D1091 czeka na jawną odpowiedź.
- **Stan 19.12.2026:** `main` = v1.69.2 (PR #180 scalony 18.12, wydanie opublikowane 16:23 UTC, bieg 50336721959): nocny „+ Blok” kończy się najpóźniej o 04:00 (D1086), nigdy przed „teraz”
  (D1087), plus poprawka paska T6255; bez wersji scalone: ZT1 – zegar testowy Electrona (T6259–T6263, PR #182) i ZT2 – cały zestaw E2E o innej godzinie i dniu (T6264,
  PR #183, merge 7fc2ddc, CI zielone z Windows) z T6265 (klawisze dnia słyszane od razu – wejdzie do następnego wydania). 
- **Użytkownik poza komputerem 18.12 ok. 23:00 – 20.12 ok. 17:00 UTC (40 h, wiadomość powtórzona 19.12 ok. 01:10):** decyzje według domniemanej woli, inaczej według
  rekomendacji (profil D1084 – klasa (c) bez pytania, zapis jak (b) w „Do przejrzenia”). Tylko praca techniczna (klasa a) z „Uwag na później”; nic nowego widocznego,
  żadnych liczb ze znaczeniem (strefy 4, 8, 13) – te czekają na powrót. Kolejka stoi na „dalej” (K).
- **Czeka na Ciebie:** odbiór 1.73.0 (PR.1–4, SP.1–2, RE.1, MD.1, SZ.1–2, KO.1, TEL.1–2), 1.72.0 (PL.1–3, PA.1, CH.1, WS.1–2, JU.1, KO.1, TEL.1–2), 1.71.0 (PA.1–3, DN.1–3, ME.1–3, US.1–2, KO.1, TEL.1–2), 1.70.0, 1.69.2 (NB.1–2, TEL.1), 1.69.1 (RJ.1, TEL.1), 1.69.0 (RD.1–3, SS.1–3, TEL.1), 1.68.0 (MK.1–5, TEL.1), 1.67.0 (MK.1–7, TEL.1), 1.66.x (1.66.0-RD.1–4, TEL.1, 1.66.1-RD.1), 1.65.0 (RD.1, TEL.1), 1.64.0 (`docs/odbior.md`: ZP.1–8, SS.1–10) i 1.63.x (WY.1–6, TEL-22.1–2, RD.1–3);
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
Pozycje sprzed paczki 1.73.0 – bez odpowiedzi, więc „zostawione 25.12.2026” (T6572, T6666); zostaje jedna, która wymaga jawnej odpowiedzi.
1. 1.70.0 – **D1091 (jawna odpowiedź, strefa 4):** ekran błędu widoku „Ten widok napotkał błąd” z „Spróbuj ponownie”, „Wróć do „Dziś””, „Otwórz logi” (FI T707) zamiast pustego okna.
   Alternatywa: makiety do wyboru. Cofnięcie: zdjęcie `ErrorBoundary`/`WindowBoundary` (jedno wydanie).
2. 1.73.0 – D1149: luka „co tu było?” pyta od 15 min, tylko w dniu z zaczętym blokiem; odpowiedzi to trzy najczęstsze zajęcia spoza pracy i „Wolne”. Alternatywa: inny próg albo też praca. Cofnięcie: `GAP_MIN`, `gapChoices`.
3. 1.73.0 – D1150: na telefonie pierwsze dotknięcie minionego bloku daje uchwyty, drugie arkusz; w kolumnach bez uchwytów. Alternatywa: arkusz od razu. Cofnięcie: zaznaczenie w `Timeline.tsx`.
4. 1.73.0 – D1151: kopie i sprawy upuszczone na minionych godzinach zostają planem; „Nie odbył się” odwołuje blok na ten dzień; blok dopisany wstecz liczy się jak jego kafelek, a godziny zmienia tylko krawędź, panel i rytuał. Alternatywa: od razu odbyte / „pominięty”. Cofnięcie: `planCase`, `offChange`.
5. 1.73.0 – D1152: minuty na pasku to całe spóźnienie od planu, także po pauzie. Alternatywa: tylko tyle, ile trzeba, by bloki się nie nakładały. Cofnięcie: `overrunOf`, `late`.
6. 1.73.0 – D1153: „Główna akcja” ze skrótu nie odpowiada na check-in i nie zaczyna sesji; linia stoi 30 s. Alternatywa: pełna zgodność z przyciskiem. Cofnięcie: `barKeyClick`, `KEY_UNDO_MS`.
7. 1.73.0 – D1154: nowy blok na stałe od następnego dnia, odwołanie zaczętego od jutra; bloki „po” nim zostają ze swoją godziną. Alternatywa: znikają razem z nim. Cofnięcie: `placesOn`, `cancelledFrom`.
8. 1.73.0 – D1155: „Na stałe w szablonie” tylko w panelu i menu bloku, dla jednego bloku. Alternatywa: także pasek i Ctrl K. Rozszerzenie: `permanentOf`.
9. 1.73.0 – D1156: Shift działa w obrębie dnia; nowa linia z „Cofnij” stoi 10 s pod nagłówkiem. Alternatywa: reszta idzie też na inny dzień. Cofnięcie: `restOn`, `useFreshLine`.
10. 1.73.0 – D1157: „Skopiuj na jutro” pyta tylko przy ułożonym jutrze; na telefonie menu dnia z przytrzymania nagłówka. Alternatywa: pytać zawsze. Cofnięcie: `arrangedWords`.

## Stan bieżący (rejestry i zasady)
- Rejestry decyzji (D308, T535, T6665): `docs/decyzje.md` – D; `docs/decyzje-techniczne.md` – T6250 i nowsze, starsze – `docs/decyzje-techniczne-T<od>-T<do>.md` (zakres w nazwie);
  zastąpione w całości w `docs/archiwum/decyzje-zastapione.md`. D188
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
41. **Paczka 1.70.0** (22.12): wydana (PR #186); wpis i 17 pytań klasy c z rekomendacjami – `docs/archiwum/postep-paczka-1.70.0.md`.
42. **„Mniej klikania 2”, 1.71.0–1.76.0** (D1094–D1131): w toku, tabela na początku `docs/plan.md`; wpis „Paczka 1.73.0” niżej, 1.71.0 i 1.72.0 – `docs/archiwum/postep-paczka-1.7<1|2>.0.md`.

## Paczka 1.73.0 – „Mniej klikania 2”, bloki (25.12; gałąź `claude/project-thread-q9e91g`)
- **Zakres:** D1114–D1119: poprawianie minionych godzin na osi i luka „co tu było?”, spóźnienie z paska, skróty paska działające wszędzie, Shift + przeciągnięcie i „Resztę też
  o…”, jedno menu dnia, zapis na stałe w szablonie. Dwa strumienie, każdy krok z niezależnym sprawdzeniem i poprawkami przed scaleniem.
- **Decyzje:** T6580–T6695, D1149–D1157 „do przejrzenia” (wyżej, 2–10). `RULES_VERSION` 33 (szablon z datami przy godzinie i bloku), format danych addytywny.
- **Przegląd:** `/code-review` xhigh w dwóch strumieniach, po trzy rundy: 9, potem 13 i 12 uwag, wszystkie poprawione z testem, który bez poprawki pada. Po drugiej rundzie dwa miejsca
  napisane od nowa prościej: blok dopisany wstecz (pola z planu, godziny z logu; T6667, T6669) i „Na stałe w szablonie” w dniach zmienionych ręcznie (jedna reguła sprawdzana silnikiem dnia; T6664).
- **Testy:** lokalnie typecheck, lint, build i 11 578 testów jednostkowych, okna, folderu i silnika (8 pominiętych jak dotąd) na końcowym drzewie; próba losowa „Na stałe w szablonie” 143 844 układy bez błędu;
  pełne E2E komputera (268) i telefonu (256) w trakcie, na końcu tylko powiązane; WebKit i Windows – CI. Przy okazji trzy testy zależne od godziny dostały stały zegar, a dotyk testów telefonu
  przy tekście 130 % trafia także w WebKit (T6695).
- **Czas:** ok. 20 h z przeglądami (szacunek 5–8 h), równolegle z paczkami 4–6; połowa to dwie przebudowy po drugim przeglądzie.
- **Uwagi na później:** „Na stałe w szablonie” dla kilku zaznaczonych bloków i z Ctrl K; kopie (Ctrl+V) na minionych godzinach jako odbyte; „Skopiuj na jutro” w Ctrl K;
  krótka podpowiedź o przytrzymaniu nagłówka dnia na telefonie.
- **W toku równolegle (gałęzie lokalne kontenera, bez pusha):** 1.74.0 (D1120–D1124 – napisane), 1.75.0 (D1125, D1127, D1128), 1.76.0 (D1129, D1130).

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
