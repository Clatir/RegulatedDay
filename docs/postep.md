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
18. **1.43.0–1.47.0** (1–2.12, PR #120–#125): wydane; wpisy, uwagi na później i „Do potwierdzenia” – `docs/archiwum/postep-1.43-1.47.md`.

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
    **Dalej:** (b) – sesja A nocą 4→5.12 (punkt 27); (a) – sesja B (punkt 28).

27. **1.52.0 – lżejsze zamknięcie dnia (D907–D927, T5000–T5140) – sesja A, noc 4→5.12: WYDANE** 5.12 02:26 (PR #134, `main` 5898e7d1). Gałąź `claude/1.52-zamkniecie`
    (część paska z `claude/1.52-pasek`, drzewo `w152p` usunięte). Wykonawcy `wykonawca-opus`:
    silnik i kalibracja (`felt.ts`, `block.felt`/`day.felt`), karta rytuału (`FeltCard`, klawiatura, „Wszystkie zrobione”),
    pasek i panel bloku (`feltAsk.ts`, `FeltMemory`, `blockFelt.tsx`). Przeglądy: pasek xhigh r1 (3 ważne) → r2 (nit) → r3 (nit);
    karta high r1 (3 ważne) → r2 (1 ważna) → r3 (własny). Unit/web 9151 zielone. Decyzje przyjęte bez pytania D913–D927 –
    **potwierdzone 5.12**; raport: https://claude.ai/artifact/ASRskzkL45ZjzEovzKL8cG, skrót `docs/noc-5-12/sesja-a.md`.
    Odbiór 1.52.0-ZD.1–ZD.8. **Do Ciebie:** odbiór. Nocny E2E telefonu naprawiony (T5140).
    **Uwagi na później:** blok „odbył się wg planu” z poprawionym startem (`block.fix` → `startHow` `given`) może zabrać
    pytanie paska (D655); testy stanów zamknięcia w `felt-bar` – wczoraj/dziś tylko jednostkowo.
    **1.53.0 – domyślne „jak zwykle” (prośba ok. 3:00; D928–D939, T5141–T5174): WYDANE** 5.12 06:22 (PR #140, `main` 139dbe18;
    instalator `Pobrane\Regulated-Day-Setup-1.53.0.exe`); odbiór 1.53.0-DJ.1–DJ.6: wariant A wszędzie (rytuał,
    panel bloku, pasek), domyślna liczy się, gdy stoi `ritual.close` ze znacznikiem `felt` (T5160, T5164), „Wszystkie domyślnie”, linia paska
    znika po 10 min, kalibracja i Statystyki – domyślne w połowie, wiarygodność z kliknięć. Przeglądy xhigh: pasek r1–r2, rytuał r1–r4 (r4: 1 ważna –
    poprawiona). D933–D939 i widoczne T5160/T5162/T5163 – **potwierdzone 5.12**. **1.53.1 WYDANE** 5.12 08:16 (PR #142) – panel bloku na dniu
    zamkniętym bez znacznika (T5175); **1.53.2 WYDANE** 5.12 09:15 (PR #143) – „Zdejmij oceny” (D950, T5230); instalatory w `Pobrane`. Odbiór 1.53.1-DJ.7, 1.53.2-DJ.8.
    Przegląd intuicyjności PC i telefonu – osobna, nowa sesja (prompt u użytkownika, Fable 5.2 · high).
    **Uwagi na później:** znacznik zależy od modułu energii w chwili zamknięcia, nie w dniu (`moduleStates`);
    10 min paska liczone zegarem komputera, który zapisał koniec; `tests/fs/attachments.test.ts:537` bywa niestabilny na Windows NTFS.

28. **1.52.1 – błąd „tego bloku już nie ma” (punkt 26a; D942–D947, T5200–T5221) – sesja B, noc 4→5.12: WYDANE** 5.12 03:46 (PR #136, `main` b3dcec0d;
    wydanie `v1.52.1` z instalatorem, manifestem i plikami telefonu). Przyczyna: okno pokazywało stan sprzed chwili, drugie kliknięcie w to samo
    (wiersz rytuału, „Zamknij dzień”, „Potwierdź minione”) dostawało odmowę pokazywaną jako przypięty czerwony błąd. Poprawki: jedno kliknięcie naraz
    (drugie po cichu pomijane, D946), odmowa „już nie ma” po cichu (D947), `closed` / `itemGone` jako szare dymki (D942, D945), `confirmPast` bez
    błędu na blokach już potwierdzonych (D943), dwuklik nie zamyka dnia bez pytania i nie zapisuje domyślnej godziny (D944), ślad każdego czerwonego
    dymka i każdej odmowy działania dnia w `main.log`. Trzy rundy `/code-review` xhigh (D551); `main` z 1.52.0 scalony przed PR (strażnik kliknięć
    obok `useWrites`). Decyzje rozstrzygnięte 5.12 w nocy: D940 i D941 w wariancie cichym (→ D946, D947), D942–D945 potwierdzone.
    Raport z makietami: https://claude.ai/artifact/39PE7FPBgF7nPh386tCPS5; skrót i **uwagi na później** – `docs/noc-5-12/sesja-b.md`.
    **Do Ciebie:** odbiór 1.52.1-DK.1–DK.4 (`docs/odbior.md`); gdyby czerwony dymek „… już nie ma” wrócił gdzie indziej – godzina i wiersz
    „okno: czerwony dymek – …” z `main.log`. Punkt 26a zamknięty.
    **1.52.2 (ta sama sesja, D948, D949, T5222–T5228): WYDANE** 5.12 05:44 (PR #138, `main` 66c88f7; wydanie `v1.52.2`) – drugi audyt po wydaniu znalazł jeszcze cztery miejsca drugiego kliknięcia,
    każde odtworzone testem: „Usuń” sprawy (czerwone „Tej sprawy już nie ma.”), karta wczorajszego bloku w planie porannym (czerwone „Nie
    zakończono: ten blok już się skończył”; drugi klik mógł zakończyć blok z następnej karty), „Zastosuj” w „Wstałeś później?” (drugie cofnięcie
    startów i parkowanie), dwuklik „Zaznacz odcinek” w rytuale (zapis całego odpoczynku jako „nie był odpoczynkiem”). Nowy hak `useHeldBusy`
    (przyciski czekają na nowy odczyt dnia, ≤ 5 s), strażnik kliknięć w `lib/pressGuard.ts`. Dwie rundy `/code-review` high. Przy okazji dwa
    testy zależne od pory / wyścigu poprawione (T5222 – telefon „Potwierdź (N)”, T5228 – E2E „Ctrl+V na jutro”, T5229 – telefon „jedno ponowienie”).
    **Do Ciebie:** potwierdzić D948 i D949 (przyjęte bez pytania; makiety w raporcie), odbiór 1.52.2-DK.1–DK.3.
29. **Przegląd intuicyjności – komputer i telefon (5.12, T5231): RAPORT GOTOWY**, aplikacja bez zmian. Raport:
    `docs/przeglad-intuicyjnosci/raport.md` (figury w `img/`), dokument: https://claude.ai/artifact/BmKeicJKArdFPoStgGcLsv.
    Odpowiedzi (5.12) → D951–D961, paczki A–H w `docs/plan.md`. **Dalej:** A i B równolegle po „dalej”; **Do Ciebie:** zrzuty ręczne.
30. **Paczki A i B przeglądu intuicyjności jednym ciągiem (D964–D967; 5.12) – W TOKU.** Przed etapem: pytania odpowiedziane – dwa wydania
    (A → 1.54.0, B → 1.55.0, D964), blok obok jedzie z blokiem (D965), stopka panelu bloku (D966), menu bloku (D967). Wykonawcy równolegle:
    A – `wykonawca-sonnet`, drzewo `.claude/worktrees/w154a`, gałąź `claude/przeglad-intuicyjnosci-2z9vki` (T5240–T5279);
    B – `wykonawca-opus`, drzewo `.claude/worktrees/w155b`, lokalna gałąź `claude/1.55-os` (T5280–T5319; po scaleniu A łączona z `main`
    i wypychana na gałąź sesji). Przegląd: A high, B xhigh (D551). Do przygotowania: iPhone z AltStore (nowy plik 1.54.0 – wtyczka klawiatury).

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
