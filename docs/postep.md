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
18. **1.43.0 – PR do `main` (1.12):** gałąź `claude/1.43-bufory` (drzewo `E:\CC-Projekty\RD-144`, scalone z 1.42.0). Decyzje 1.12: D710 („Odcinam się” – wariant A),
    D711–D713 (progi regeneracji G/E/B/C, „Regeneracja po bloku: auto / zawsze / nigdy”, bufor = blok Regeneracji, bez przejścia po regeneracji), D714 (Pauza w panelu
    i menu kafelka; Zaparkuj = koniec + wiersz w rytuale), D715 (pasek po 04:00 – wczorajszy blok w tle nie trzyma paska; pytanie rano o zawieszony blok); poprawki
    odświeżania „Dziś” po Usuń/Skończyłem/Zaparkuj/Pauza (ponowny odczyt, odmowa w oknie). T3363–T3412 (T3412 – rejestr T1997–T2999 wydzielony). Przeglądy xhigh r1–r3
    + przegląd i kontrola końcowa (T3403–T3411). Testy na c1269d95: unit/web 7440, E2E 189/0 (17 pominiętych – tylko Windows CI). Lokalny instalator 1.43.0 w Pobranych (1.12 13:18).
    **Dalej:** CI Linux+Windows → scalenie → sprawdzić wydanie `v1.43.0` → odbiór; potem usunąć drzewa RD-139c, RD-141a, RD-142s, RD-142r, RD-143, RD-142, RD-144.
    **Do potwierdzenia:** wybory widoczne z przeglądów 1.43 (T3363–T3411) – lista w raporcie nocy/dnia.
19. **1.44.0 – zamiana przeciągnięciem (D720, D721, T3450–T3472) – sesja równoległa 1.12.** Gałąź `claude/zamiana-blokow` (drzewo `E:\CC-Projekty\RD-zamiana`, scalone z `main` 1.43.0):
    chwyt w prawej połowie bloku + upuszczenie na inny blok = zamiana (para trzyma brzegi); „Dziś”, „Szablony”, „Tydzień”, „3 dni” (także między dniami), minione zaczęte jak D706;
    D721 – „po bloku” zostaje na godzinie także w „Szablonach” (przeciąganie, zamiana, „Przesuń o”); przy okazji T3467 (łańcuch „po bloku” przy „Przesuń o” w „Dziś”), T3468 (grupa w szablonie).
    Przeglądy xhigh r1–r3 (r3 poprawione bez 4. rundy – D551). Lokalne instalatory `1.44.0-zamiana.1` / `.2` (`RD-zamiana\release`; `.2` bez poprawek r2–r3).
    **Dalej:** po wydaniu `v1.43.0` – PR 1.44.0 z pełnym CI → scalenie → sprawdzić `v1.44.0` → odbiór ZB1–ZB4 w `docs/odbior.md`; potem usunąć drzewo RD-zamiana.
    **Uwagi na później:** `unrunAfter` gubi tekst `back()` przy odmowie `unrun` (zamiana/przeniesienie zaczętego – częściowe cofnięcie bez słowa); `swappedDays` między dniami liczy nakładanie
    dziś z przebiegiem zaczętego (bez `withoutRun`); panel bloku szablonu (start/długość) nie trzyma „po bloku” (D721 mówi o przeciąganiu); łańcuch „po bloku” (T3467) przy przeniesieniu na inny dzień – „zakotwiczony”.

19. **1.45.0 – konfigurator kosztów (D722–D735, T3480–T3554): WYDANE** 2.12 10:38 UTC (PR #122, `main` 266e6bb2). Przeglądy xhigh r1–r4. Odbiór 1.45.0-KK.1–KK.6.
20. **1.46.0 – „Pokaż na skali” i podpowiedź z kalibracji (D734, D735; T3560–T3616): WYDANE** 2.12 14:13 UTC (PR #123, `main` 6a6667bd). Przeglądy xhigh r1–r3. Odbiór 1.46.0-NS.1–NS.3.
    Drzewa `wkoszt`, `wskala` usunięte. **Do Ciebie:** odbiór i potwierdzenie decyzji przyjętych nocą bez pytania (raport 2.12 rano: T3483, T3484, T3486, T3502, T3524, T3530, T3543, T3546,
    T3554, T3561, T3566, T3570, T3571, T3575, T3592, T3593, T3598, T3599). **Uwagi na później:** `tests/fs/attachments.test.ts` niestabilny pod obciążeniem; `quick.spec.ts:93` niestabilny;
    E2E `allday.spec.ts:70`, `decompress.spec.ts:129` padają uruchomione 00:00–04:00; kopia konfliktowa z nowszą podpowiedzią przywraca stary szkic; asymetria osi ±100; `package-lock.json` – wersja
    głównego pakietu 1.44.0 (T3552); „Pokaż na skali” przy jednym bloku w menu grupy (1.47?); `where: 'series'` gotowe, nieużywane.

21. **1.47.0 – „Przesuń resztę dnia” przesuwa wszystkie bloki (D736–D744; T3700–T3751): WYDANE** 2.12 22:25 UTC (PR #125, `main` d5da1e52, run 46961790079) – sesja równoległa 2.12. Gałąź `claude/1.47-przesun-wszystko` (od `claude/1.46-na-skali`),
    drzewo `E:\CC-Projekty\RD-147`. Wykonawca `wykonawca-opus`; przeglądy xhigh r1–r14 (D740, zakończone D744 po poprawkach r14). Testy: unit 7834; E2E lokalnie 192/1 (1 – `quick.spec.ts:201`, okienko straciło fokus na pulpicie w trakcie), CI PR #125 zielone (Linux + Windows).
    Lokalny instalator w Pobranych: `1.47.0-przesun.14` (starsze usunięte). Odbiór 1.47.0-PR.1, PR.2 w `docs/odbior.md`. **Dalej:** usunąć drzewo `RD-147`.
    **Uwagi na później:** sen rozpoznawany jako chroniona kategoria życia rodzaju „inne” (T3715 – osobny rodzaj „sen”?); „Przesuń o” nie liczy do dopisku o seriach bloków zapisanych z godziną przez `anchorsToHours` (przed 1.47); „Przesuń o” przy grupie z buforem – blok zostający poza grupą z `plannedStart` (bez `stayAt`); `.claude/rules/zmiany-grupowe.md` 20,0 / 20 KB – przy następnej zmianie podzielić.

22. **1.48.0 – RD na iPhone'a (ciąg telefonu, D800–D897, T4000–T4832): WYDANE** 4.12 (PR #127, `main` c011230f; źródło AltStore 1.48.0). Wpis i zamknięcie –
    `docs/archiwum/postep-telefon.md`. **Do Ciebie:** odbiór TEL-x (`docs/odbior.md`, m.in. TEL-8.1–TEL-9.3), D826–D832 na iPhonie, potwierdzenie decyzji nocy 3→4.12
    (raport: https://claude.ai/artifact/FAQumcUxUvTzJCDVSYrYYs). **Uwagi na później:** ASWebAuthenticationSession (A-8, D857); kopia, która przy starcie nigdy nie odpowiada –
    droga wyjścia po kilku startach (T4821); menu przy krawędzi okna może na chwilę wystawać (ResizeObserver); `docs/decyzje-techniczne.md` ~186/200 KB i `telefon.md` 19,1/20 KB – podzielić;
    `keydown` jako działanie (T4046); „Kopiuj tutaj” po upuszczeniu (TEL6); `tests/fs/attachments.test.ts`, `tests/mobile/host.test.ts` niestabilne pod obciążeniem.
23. **Szybsze CI (T4833–T4840, PR #128, `main` 95188fef):** Windows budowany raz, testy równolegle, scenariusze instalacji na 4 maszynach, Windows i iOS bez czekania na Linux;
    push na `main` z drzewem sprawdzonym w PR (`tested-tree-<drzewo>`) tylko buduje i publikuje. PR ok. 35 min (było 2 h 15). Przy wydaniu: od razu PR, bez osobnego ręcznego CI.
    **Uwagi na później:** `tests/fs/horizon.test.ts` „tydzień i cele naraz: każdy dzień liczony raz” niestabilny (PR #129, Node 24: 9 zadań zamiast 8).
24. **1.49.0 – odchudzony telefon (D898–D904, T4899–T4945): WYDANE** 4.12 (PR #130, `main` 7fb700da, run 47354418356; `.ipa` i źródło AltStore 1.49.0). Makiety: https://claude.ai/artifact/3kSkMRstDdWoHpzebjXTCD.
    Odbiór TEL-10.1–10.4 w `docs/odbior.md`. Drzewa `w149a`, `w149b` usunięte. **Uwagi na później:** `phone-header` 41 px z linią (wiersz daty 40); `telefon-ekrany.md` 20,0/20 KB – podzielić; `folder.test.ts` T4753 i `attachments.test.ts` niestabilne pod obciążeniem; `package-lock.json` – wersja pakietu nieaktualna (T3552).
    **1.50.0 (D901, D906, T4960–T4984): WYDANE** 4.12 (PR #131, `main` 8a4dd93d; `.ipa` i źródło AltStore 1.50.0). CI: dwa testy folderu na Windows przekroczyły 30 s (ponowione – zielone, jak T4753); test Agendy zakładał kolumnę 48 px (poprawiony). Drzewa `w150c`, `w150d` usunięte. **Uwagi na później (r2, nit):** reguła filtrów `/* 1.50-C */` obejmuje też Historię; `ThreeDaysBody` zmienia refy w renderze (T4973); `DayPeek` – długi zakres całodniowy poszerza kolumnę godzin; Sprawy – podpowiedź szacunku obniża „▸” i pole „zrobione”; „Tydzień” po zmianie gęstości nie przestawia osi (pre_existing). Podsumowanie graficzne: https://claude.ai/artifact/7STdd2NhGm4UcFk6c2qCQB.
25. **1.51.0 – telefon sam pobiera część webową (D833, D905, T4500–T4547): WYDANE** 4.12 (PR #132; wydanie z `phone-web.json` i `Regulated-Day-web.zip`, źródło AltStore 1.51.0). Testy Swift i aktualizacja w symulatorze zielone za pierwszym razem. Przeglądy xhigh r1–r5, skrypt kluczy uproszczony (T4547).
    Kopia klucza prywatnego w Pobranych\RD-klucze – użytkownik ma przenieść i usunąć. **Czeka na:** odbiór TEL-10, TEL-11, TEL-12 (12.2 po następnym wydaniu). Drzewa `w149`, `wupd` usunięte.

26. **Zgłoszone 4.12 – do zrobienia (po pomysłach na lżejsze zamknięcie dnia):** (a) błąd: przy „Zamknij dzień” i innych
    działaniach czasem komunikat w rodzaju „tego bloku już nie ma” – kandydaci: `BLOCK_GONE` w `src/main/widget.ts`,
    „tego wiersza już nie ma” w `src/main/data/folder.ts` (odpowiedź rytuału na nieaktualny wiersz), `hub.ts:1114`;
    najpierw odtworzyć i ustalić, który; (b) mniej klikania w rytuale zamknięcia (odczuwany koszt, „Zadanie zrobione?”) –
    4.12 wybrane: B (jedno pytanie „Jak minął dzień?”, bloki pod „Rozwiń”), D („Wszystkie zrobione”), F (klawiatura);
    użytkownik dodał: ocena wielu bloków naraz (zaznaczanie hurtem) i „Jak poszło? lżej · jak zwykle · ciężej” na pasku
    po zakończeniu bloku. Decyzje D907–D912 (4.12). Makiety: https://claude.ai/artifact/9Xj7Xf5QoDkpgzy4itgxf8.
    **Dalej:** „Przed etapem” podany 4.12, czeka na „dalej”; potem (a) – błąd.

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
