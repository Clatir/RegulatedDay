# Postęp – 1.69.0 (17.12.2026)

Wpis przeniesiony z `docs/postep.md` po wydaniu (PR #174, v1.69.0).

35. **1.69.0 – „Przesuń resztę dnia o…” (zgłoszenie 17.12) i jeden przełącznik „Zaczyna i kończy się sam” (D1082, D1083, T6240–T6246, T6250–T6253; 17.12):**
    dochodzenie (Fable): Medytacja stała po oknie / czekająca nie miała miejsca w prognozie, więc `restIn` jej nie brał (T3705) – teraz jedzie z kafla zakładanego (T6241);
    zaczęty blok zaczęty później niż w planie liczy resztę też od miejsca planu (T6240, „Tydzień” – T6246). D1082 (wybór użytkownika): blok zaczęty sam i nietknięty wraca do
    „niezaczęty” i jedzie (`restStarts.ts`, IPC `restStarts` / `undoRestStarts`, T6242–T6243). `/code-review` xhigh – 5 ważnych, poprawione z testami (T6244: start wraca przy
    pliku niezapisanym, bez Ctrl+Y; T6245: „Cofnij” nie wskrzesza startu bloku zmienionego od tego czasu; 03:59; „Tydzień”). D1083 (agent w drzewie, Opus): jedno pole `autoStart`,
    lustro `autoEnd` dla 1.64–1.68 (`selfRunJson`), jedna akcja grupowa, jedno `AutoFields`; przegląd xhigh po scaleniu – bez ważnych uwag. Testy: `npm test` 10437 / 1 znany
    `config.test.ts` (root), E2E `self-run.spec.ts` zielone, build i lint ok. Do odbioru: 1.69.0-RD.1–3, SS.1–3, TEL.1 (1.64.0-SS.1–2 zastąpione przez 1.69.0-SS.1).
    **Uwagi na później:** łańcuch zmian podkategorii z 1.64–1.68 „Kończy się sam: nie”, potem samo „tak” / „domyślnie” czyta się jako „nie” (T6250 – zmiana z telefonu
    na starych ekranach znaczy to samo; nie da się ich rozróżnić); `docs/plan.md` S2 opisuje dwa pola (zadanie zamknięte w 1.64.0).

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
    **Wydane:** 18.12 09:07 UTC – PR #176 (`main` 75d1a68), bieg 50262454850, wydanie v1.69.1 (instalator, manifest, część webowa telefonu, .ipa).

37. **Testy E2E zależne od pory biegu (zgłoszenie 18.12, PR #176 stał; T6254, T6255, T6256):** SCALONE 18.12 (PR #177, merge 56d0688), bez wersji. W PR #177 CI Windows złapał nieobsłużone
    odrzucenie: „zobaczone” z kliknięcia paska szło bez `catch` (`widget.ts`), test usuwał folder przed zapisem – teraz wpis `warn` w logu (T6255, test w `bar-checkin`).
    `block-autosave` „klik gdzie indziej…” zależał od dnia tygodnia, nie od godziny: od piątku 04:00 jutro to sobota z „Analizą tygodniową”, przeciągnięcie ją rozsuwało (3 bloki) –
    `tomorrowPage` ustawia jutro i pojutrze jako zwykłe bez sesji (`seedPlainDay`, T6256; filtr `origin: 'user'` z #176 zdjęty). Telefon (`tel4` „+ Blok”, `density-screens` Agenda): godzina strony 15:00 dnia logicznego
    (`tests/e2e-mobile/clock.ts`, samo `Date` – `page.clock` psuł pęd przewijania w `tel4`). Sprawdzone pod `faketime` o 01:30, 03:30, 04:30 i 15:00 PL (18.12; telefon – 49 testów
    obu plików, Electron – test i dodatkowo sobota, niedziela). Stare: Electron pod `faketime` pada o 04:30, przechodzi o 01:30; telefon z zegarem strony 01:30 (`tel4`) i 02:15 (Agenda) pada. **Pytania (odpowiedź w rozmowie):** „+ Blok” w nocy bez wolnego miejsca do 04:00
    stawia blok poza osią (03:58 +1) – co zamiast tego; zegar aplikacji w testach Electrona (`RD_TEST_NOW` w tożsamości testowej) – dodać?
    **Uwagi na później:** 19 innych plików E2E pracuje na jutrze z `seedAwake` (plik bez typu) – w piątek przeszły, w inne dni tygodnia niesprawdzone.

38. **1.69.2 – nocny „+ Blok” (D1086, D1087, T6257, T6258; 18.12):** WYDANE 16:23 UTC (PR #180, merge c0dcda8, bieg 50336721959 – instalator, manifest, część webowa telefonu, .ipa). Pytanie z PR #177 → D1086 („Jak w Tygodniu”: koniec najpóźniej 04:00);
    `/code-review` high r1: blok postawiony wstecz silnik od razu uznałby za zaczęty (stały, „zaczyna się sam”) i dopisał minione minuty, start < 240 przy długości > doby,
    godzina pominięta w noc zmiany czasu → pytanie → D1087 „Nie przed teraz” (zastępuje D1086 w części „może zaczynać się przed teraz”). Jedno miejsce `newStartIn`
    (`casesUi.ts`) = max(`earliestNewStart`, min(wolne, `latestNewStart`)) dla `nextFreeStart` („Dziś”, telefon, „Zaplanuj…”) i `freeHourStart` (z datą). r2: po 03:45 następna
    pełna minuta (`ceil`, jak `minuteUp`), najwyżej 03:59 (siatka z „dziś” sprzed 04:00 – start 1680 znikał przy odczycie), test telefonu z zapasem (03:20). Testy:
    `night-new-block.test.ts` (12), E2E `tel4` 01:30 (szkic, zapis, miejsce kafla na osi) i 03:20. Lokalnie unit 10458 / 1 znany `config.test.ts` (root), E2E Electron 222,
    telefon 213 + 2 testy startu z 404 `/favicon.ico` (tylko Chromium kontenera – w CI zielone). `gotowe.json` → `docs/archiwum/gotowe-1.69.2.json` (NB1-telefon zostało
    `false`: opis sprzed D1087). Odbiór 1.69.2-NB.1–2, TEL.1.
    **Uwagi na później:** w noc zmiany czasu na zimowy minuta drugiej 02:xx znaczy pierwszą – nowy blok o 02:xx drugiej może stanąć godzinę wstecz (sprzed zmiany, cały zapis
    minut); blok w nocy może przykryć kilka bloków przed 04:00 (jak okienko „Tygodnia”, D1086) – opis w specyfikacji i CHANGELOG.

39. **ZT1 – zegar testowy Electrona `RD_TEST_NOW` (T6259–T6263; 18.12):** SCALONE 18.12 23:03 UTC (PR #182, merge e704f05, CI zielone z Windows), bez wersji. `start.ts` w tożsamości testowej czyta `RD_TEST_NOW` (ms albo ISO ze strefą,
    `testClockShift`; produkcja, tryb deweloperski i wartość nie-czas – zegar prawdziwy) i przed `index.js` przesuwa `Date` procesu głównego (`shiftDate` – samodzielna funkcja,
    jedno źródło z telefonem `pinClock`). Okna dostają przesunięcie argumentem `--rd-clock-shift=` (`windowArgs`), preload przesuwa swój `Date` i świat strony
    (`contextBridge.executeInMainWorld`). Bez zmian: robotnik, pomocnik i atrapa, czasy plików (T6262). `launch({ now })`, `seedAwake(…, { at })`, `runDayAt`, `clockFrom`
    (`tests/helpers/testClock.ts`). E2E `test-clock.spec.ts` (01:30 / 03:30 / 04:30 / 15:00: proces główny, okno, pasek – ta sama minuta, „teraz” na osi; nocny „+ Blok” 03:00–04:00) –
    na starym kodzie 5/5 pada. Bez `test.skip` po godzinie: 21 plików E2E komputera (cały `screens.spec.ts` z `pin()`) i jeden test telefonu (`density`) biegną z zegarem 15:00 (10:00 – `checkin-bar`).
    `/code-review` xhigh r1: zegar testu (`clockFrom`) jest przed zegarem aplikacji o czas uruchomienia – dolna granica w `template-apply` i `requestAfter` w `screens` z tego zegara
    mogły raz na kilkadziesiąt biegów paść; teraz z zegara aplikacji (`app.evaluate(() => Date.now())`), reguła w `testClock.ts` i T6263. r2: bez ważnych uwag. Lokalnie: unit
    10468 / 1 znany `config.test.ts` (root), E2E Electron: 47 + 31 + 25 + 2 (`pasy-warstwy`) + `self-run` (5,1 min), telefon 51 (`tel4`, `density-screens`) + 12 (`density`);
    `npm run build && npm run lint` – `check-code: ok` (start.js bez wspólnego kawałka). `gotowe.json` → `docs/archiwum/gotowe-ZT1.json`.
    **Uwagi na później:** `przeglad-pc-pasek.spec.ts` A1 (tylko z RD_PRZEGLAD, poza CI) klika `bar-start` po „Pauza” – pasek ma teraz `bar-act-paused-start` (spec przeglądu nieaktualny,
    nie zegar); w CI Linux część testów bez `now` dalej zakłada godzinę bez pomijania (np. `density.spec.ts` poza jednym testem, `template-apply` poza „Zastosuj do dziś”) – przy
    kolejnym czerwonym biegu nocą przypiąć zegar zamiast szukać błędu w aplikacji.

40. **ZT2 – cały zestaw E2E o innej godzinie i dniu, klawisze dnia od razu (T6264, T6265; 19.12):** SCALONE 19.12 01:42 UTC (PR #183, merge 7fc2ddc, CI zielone z Windows), bez wersji
    (T6265 wejdzie do następnego wydania), nic widocznego – bez odbioru. Cały zestaw E2E o innej godzinie i dniu tygodnia lokalnie pod `faketime` (most T6264: Node pod libfaketime,
    aplikacja z chwilą Node przez `RD_TEST_NOW`, strona telefonu – skrypt zegara serwera testów, tylko przy natywnym `Date.now`). Electron (276 testów) w 5 chwilach – sob 03:30,
    nd 01:30, pn 04:30, czw 24.12 15:00, nd 15:00: 227 / 0 poza dwoma: `search-actions` „Zatwierdź plan” bez poniedziałkowego kroku „Strona B” (w CI padał w każdy poniedziałek –
    poprawiony) i rzadki `default-length` (Ctrl+N na jutrze; też CI PR #179) – przyczyna w aplikacji: klawisz tuż po pokazaniu nowego dnia ginął (nasłuch w `useEffect` po
    odmontowaniu `DayView`); T6265 – Ctrl+N, PgUp/PgDn/Home, Ctrl+C/V, Ctrl+A i Shift+strzałki w `useLayoutEffect` (`tests/web/keys-on-view.test.ts` – 4/4 pada na starym).
    Telefon (288) w 4 chwilach: 213 / 0 poza dwoma 404 tylko w kontenerze (`smoke:38`, `phone:57` – też bez `faketime`, w CI zielone). Do tego A1 przeglądu paska („Wznów” w linii
    pauzy – `bar-act-paused-start`), reguła timera o usuniętym buforze dekompresji (1.42, D711, D712). Przegląd high na różnicy z `origin/main` – bez ważnych uwag; r2 medium – bez.
    **Po scaleniu (T6266):** pierwszy przegląd (z nieaktualną bazą) objął kod 1.69.0 i zgłosił 5 możliwych błędów – sprawdzone czytaniem, bez zmian kodu: `restDayOf` i częściowa
    odmowa startów (nieosiągalne – blok zostawiony zaczęty nie oddala reszty), `undoEditDays` (zgodne z T6244), lustro `autoEnd` w `day.create` / `day.snapshot` (prawdziwa luka
    T6251, ale okno wersji mieszanych minęło), `restStartsAgain` – członek grupy wraca bez pierwszego bloku → pytanie na później (rekomendacja: zostaje cofnięty z pierwszym).

## Skrócone w `docs/postep.md` 19.12 (ZT2, limit 20 KB) – pełne brzmienie

15. **Ciąg N – lżejsza obsługa + 1.38.1 + 1.38.2 (D569–D665, T2450–T3172): WYDANE.** `v1.38.1` (30.11 08:40 UTC; PR #114 + poprawka testu PR #115) i `v1.38.2` (30.11 10:13 UTC; PR #116);
    1.38.0 nie wydane osobno (PR #113 zamknięty – zawarte w 1.38.1). Lokalny instalator 1.38.2 w Pobranych (30.11 07:30, kod jak w wydaniu). Drzewa ciągu usunięte, sesje strumieni zakończone.
    **Do Ciebie:** odbiór na Windows – `docs/odbior.md` (sekcje N, 1.38.1, 1.38.2) i przegląd decyzji przyjętych bez pytania D580–D639 (D573); „Uwagi na później” (ciąg N, 1.38.1, 1.38.2) i pytania produktowe
    (napis kosztu niskiego kafelka w oknie ~860 px – D501; „Tydzień” późnym wieczorem otwiera się przy pobudce – T2886; ciąg N1 dopiero po ustaleniu prowadzącego – T2968) – w `docs/odbior.md`.
    Stan strumieni i przebieg – `docs/ciag-n/*.md`, `docs/archiwum/postep-1.31-1.36.md` („Ciąg N”). Następny ciąg – do ustalenia z Tobą.

26. **Zgłoszone 4.12 – do zrobienia (po pomysłach na lżejsze zamknięcie dnia):** (a) błąd: przy „Zamknij dzień” i innych
    działaniach czasem komunikat w rodzaju „tego bloku już nie ma” – kandydaci: `BLOCK_GONE` w `src/main/widget.ts`,
    „tego wiersza już nie ma” w `src/main/data/folder.ts` (odpowiedź rytuału na nieaktualny wiersz), `hub.ts:1114`;
    najpierw odtworzyć i ustalić, który; (b) mniej klikania w rytuale zamknięcia (odczuwany koszt, „Zadanie zrobione?”) –
    4.12 wybrane: B (jedno pytanie „Jak minął dzień?”, bloki pod „Rozwiń”), D („Wszystkie zrobione”), F (klawiatura);
    użytkownik dodał: ocena wielu bloków naraz (zaznaczanie hurtem) i „Jak poszło? lżej · jak zwykle · ciężej” na pasku
    po zakończeniu bloku. Decyzje D907–D912 (4.12). Makiety: https://claude.ai/artifact/9Xj7Xf5QoDkpgzy4itgxf8.
    **Dalej:** (b) – sesja A nocą 4→5.12 (punkt 27); (a) – sesja B (punkt 28).

37. (uwaga przy wpisie 37)
    Uwaga: CI PR #179 (18.12, 10:14 UTC) – raz padł `default-length.spec.ts:51` (Ctrl+N na jutrze, `block-editor` nie pokazał się w 15 s; diff bez kodu, lokalnie 20/20, w 40 wcześniejszych czerwonych przebiegach nigdy). Podejrzenie: Ctrl+N przed efektem `useNewShortcut` nowego `DayView` – przy powtórce zbadać.
    Rozwiązanie (19.12, ZT2): przyczyna w aplikacji – klawisze strony dnia słyszane dopiero po efekcie po narysowaniu nowego `DayView`; T6265 – nasłuch w commicie.
