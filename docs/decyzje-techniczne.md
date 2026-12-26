# Rejestr decyzji technicznych

T = decyzje techniczne: tu T6250 i nowsze; T5650–T6249 – `docs/decyzje-techniczne-T5650-T6249.md` (T6665), T4900–T5649 oraz T4500–T4547 (UPD, D833) – `docs/decyzje-techniczne-T4900-T5649.md` (T5729), T1–T399 – `docs/decyzje-techniczne-T1-T399.md` (T535), T400–T499 –
`docs/decyzje-techniczne-T400-T499.md` (T840), T500–T599 – `docs/decyzje-techniczne-T500-T599.md` (T857), T600–T699 –
`docs/decyzje-techniczne-T600-T699.md` (T935), T700–T999 – `docs/decyzje-techniczne-T700-T999.md` (T1210), T1000–T1099 –
`docs/decyzje-techniczne-T1000-T1099.md` (T1967), T1100–T1996 – `docs/decyzje-techniczne-T1100-T1999.md` (T1997), T1997–T2999 –
`docs/decyzje-techniczne-T1997-T2999.md` (T3412), T3000–T3999 – `docs/decyzje-techniczne-T3000-T3999.md` (T4390),
T4000–T4899 – `docs/decyzje-techniczne-T4000-T4899.md` (T4899); Twoje decyzje D
są w `docs/decyzje.md` (D308). Szukaj Grepem po numerze w `docs/decyzje-techniczne*.md`. Nowa decyzja wskazuje, którą
zastępuje; zastąpione w całości trafiają do `docs/archiwum/decyzje-zastapione.md`. Nowe wpisy zwięźle (do ok. 600 B).

**Decyzje techniczne (T)** od T6250; szczegóły są w rozdziałach specyfikacji

| Nr | Decyzja |
| --- | --- |
| T6250 | D1083: w modelu jedno pole `autoStart` (blok, podkategoria, seria, wpis sesji szablonu, `planned` w `block.start`); `autoEnd` nie jest czytane osobno. Odczyt danych 1.64–1.68: boolean `autoStart` wygrywa, bez niego `autoEnd: false` → „nie”, samo `autoEnd: true` → jak podkategoria / domyślnie (`selfRunFrom`; `selfFieldFrom` – ta sama reguła w łatce ustawień: samo `autoEnd` null / true zostawia wartość sprzed łatki). |
| T6251 | D1083: każdy zapis przełącznika pisze lustro – `selfRunJson(v)` = `{ autoStart: v, autoEnd: v }` (null – oba null) – w `blockJson` (tylko gdy wartość różni się od odczytanej z pliku, więc nieruszony blok nie zmienia pliku), `templateJson`, `seriesJson`, `sessionBlockFields`, `startPlanned` i zapisach podkategorii (`CategoryRow`, „+ Nowa podkategoria”, ✎); wersja 1.64–1.68 widzi tę samą wartość w obu polach. |
| T6252 | D1083: zmiana grupowa ma jedną akcję `autoStart` i jedną pozycję menu (`block-menu-auto-start`); bierze bloki zaczęte (zmienia ich koniec), pomija tylko skończone („skończony”) i zdjęte z planu („zdjęty”); powód „zaczyna się sam” usunięty. Kod „Przesuń resztę dnia” (`restIn`) nietknięty. |
| T6253 | D1083: ekrany – jeden `AutoFields` / `CategoryAutoFields` (`block-auto-start`, `category-auto-start`), w bloku zaczętym przełącznik czynny z podpowiedzią `AUTO_BEGUN_REASON`; `autoOf` → `{ start, end, own }` (jedno źródło dla panelu i menu), nieużywane `selfRunSource` usunięte; `groupMenu.ts` (czysty, bez Reacta) trzyma napis jako `AUTO_RUN_LABEL`, test pilnuje równości z `AUTO_RUN_NAME`. |
| T6254 | Testy telefonu zależne od pory (`tel4.spec.ts`, `density-screens.spec.ts`) biegną o 15:00 dnia logicznego biegu: `tests/e2e-mobile/clock.ts` – `runDayAt(minuta)` (chwila tej minuty w dniu logicznym teraz) i `pinClock(page, at)` (przed `goto`); `seedDrive(…, now)` pisze rekordy i obecność w tej samej chwili. `pinClock` przesuwa w stronie samo `Date` (skrypt startowy, przesunięcie liczone zegarem przeglądarki, zegar płynie) – nie `page.clock`: ten podmienia też `requestAnimationFrame` i `performance.now()`, klatka testu nie czekała na zdarzenie `scroll` i pęd przewijania (D831, `tel4.spec.ts`) się nie liczył. Data i dzień tygodnia zostają z biegu. |
| T6255 | Kliknięcie paska pulpitu zapisuje „zobaczone” bez czekania (`actNow` → `d.seen`); odrzucenie zapisu łapie `catch` i pisze `warn` „pasek: zobaczenie pytań nie zapisało się” – bez nieobsłużonego odrzucenia (w procesie głównym było `error` globalnego `unhandledRejection`, w testach `tests/fs` – błąd przebiegu, gdy `afterEach` usuwał folder przed zapisem: CI Windows w PR #177). Test: `tests/fs/bar-checkin.test.ts` (zapis odrzucony → wpis w logu) |
| T6256 | Zastępuje T6249: filtr `origin: 'user'` w `spans` zdjęty – przyczynę (typ dnia jutra) usuwa `seedPlainDay`, a test dalej liczy każdy blok pliku. E2E na dniu po dziś (`block-autosave.spec.ts` `tomorrowPage`) ustawiają ten dzień i następny jako zwykły bez sesji – `seedPlainDay` w `tests/e2e/seedAwake.ts`. Plik dnia bez typu brał typ dnia tygodnia: od piątku 04:00 jutro było sobotą z „Analizą tygodniową” w szablonie weekendu, przeciągnięcie na osi ją rozsuwało i zapisywało do pliku (3 bloki zamiast 2). Test zależał od dnia tygodnia, nie od godziny. |
| T6257 | D1087: najwcześniejszy start nowego bloku – `earliestNewStart` (`cases/casesUi.ts`): następny kwadrans po teraz (`startSearchFrom`); dziś po 03:45, gdy następny kwadrans to już 04:00 – następna pełna minuta (`Math.ceil(nowMin)`, jak `minuteUp` wolnych miejsc: 03:50:40 → 03:51), najwyżej `PLAN_MAX` (03:59 – siatka, której „dziś” o 04:00:30 jeszcze się nie zmieniło, trzyma blok w jego dniu; start 1680 znikał przy odczycie, `planBlockFrom`). `newStartIn(date, gdzie, wolne, długość)` = max(najwcześniejszy, min(wolne, najpóźniejszy)) – jedno miejsce dla `nextFreeStart` („Dziś”, „Zaplanuj…”) i `freeHourStart` („Tydzień”, „3 dni”, Kalendarz; dostaje `date`). Testy: `tests/web/night-new-block.test.ts`, E2E `tel4.spec.ts` (01:30 i 03:29). |
| T6258 | D1086: najpóźniejszy start nowego bloku liczony z chwil, nie z minut logicznych: `latestNewStart(date, długość)` = `logicalMinuteOf(date, dayEnd(date) − długość)`. W noc zmiany czasu na letni (27.03.2027, 1380 min) blok 90 min stoi najpóźniej o 01:30 – `LOGICAL_DAY_END_MIN − 90` dawało 02:30, godzinę, której tej nocy nie ma. |
| T6259 | ZT1: zegar testowy Electrona – `RD_TEST_NOW` tylko przy tożsamości testowej (`testClockShift` w `main/identityRules.ts`: rodzaj `test`, całe ms od 1970 albo czas ISO ze strefą – `2026-12-18T01:30+01:00`; inaczej null, bo V8 czyta „-5” jako datę z 2001). Produkcja i tryb deweloperski zmienną pomijają. `start.ts` przesuwa zegar w gałęzi po `installingProduction` (ta liczy na prawdziwym zegarze – pliki instalatora mają prawdziwe czasy) i przed `require(index.js)` – wszystko w procesie głównym czyta już przesunięty `Date`. Test: `tests/unit/test-clock.test.ts`. |
| T6260 | `shiftDate(shift)` (`shared/shiftDate.ts`) przesuwa tylko `Date`: `Date.now()`, `new Date()`, `Date()` dają chwilę przesuniętą i płyną jak prawdziwy zegar; data z chwili albo części, `Date.parse`, `Date.UTC` – bez zmian (`Reflect.construct` z `new.target`, `instanceof Date` zostaje). Zegary odliczania, `performance.now()` i czasy systemu (mtime pliku) zostają prawdziwe. Funkcja nie odwołuje się do niczego spoza siebie – idzie jako tekst do strony okna (`contextBridge.executeInMainWorld`) i do strony telefonu w testach (`pinClock` → `page.addInitScript(shiftDate, …)`; jedno źródło zamiast kopii z T6254). Importują ją tylko `start.ts`, preload i testy: moduł wspólny ze `start` i `index` stałby się kawałkiem wymaganym przez `start.js` (`check-code`). Drugie wywołanie nic nie zmienia (`Date.rdShift`). |
| T6261 | Okna: `windowArgs(widok)` (`shared/clockArg.ts`) – `--rd-view=<widok>` i przy przesuniętym zegarze procesu `--rd-clock-shift=<ms>` (`clockShiftNow` czyta `Date.rdShift`) – w pięciu oknach (główne, panel, pasek pulpitu, „Do Skrzynki”, dźwięk). Preload: `clockShiftOf(process.argv)` → `shiftDate` w swoim świecie i `contextBridge.executeInMainWorld({ func: shiftDate, args })` przed skryptami strony. Przesunięcie, nie chwila – okno otwarte później pokazuje tę samą minutę co proces główny. |
| T6262 | Bez przesunięcia zostają: proces pomocniczy (`utilityProcess`, worker) – zadania dostają chwile od procesu głównego, a jedyny własny odczyt zegara to wiek plików tymczasowych wobec mtime (`backup.ts`), gdzie prawdziwy zegar jest właściwy; pomocnik i jego atrapa (`tests/fakes/fake-helper.mjs`) nie wysyłają czasów (hello, alive, session, bar, mouse) – „atrapa pomocnika” z planu nie potrzebuje zmiany. Granica: czasy plików i systemu (np. `lifeMarker.mainDumpSince` – `mtimeMs >= since`, zrzuty awarii, czas powiadomień Windows) są prawdziwe – test, który porównuje je z zegarem aplikacji, nie używa `now`. |
| T6263 | Testy o godzinie: `launch({ now })` (`tests/e2e/app.ts`, zmienna `RD_TEST_NOW`), `seedAwake(…, { at })` (dzień logiczny chwili, rekordy zapisane w niej), `runDayAt` / `TEST_MINUTE` przeniesione do `tests/helpers/testClock.ts` (telefon je przekazuje dalej), `clockFrom(at)` – zegar testu nigdy za zegarem aplikacji (zmiany „od dziś” w `settingsOn`), ale przed nim o czas uruchomienia: dolna granica tego, co zapisała aplikacja, i chwila, którą aplikacja ma uznać za miniętą, idą z jej własnego zegara (`app.evaluate(() => Date.now())`); dane zasiewane przed startem – z chwili `at`. E2E `tests/e2e/test-clock.spec.ts` (01:30, 03:30, 04:30, 15:00: proces główny, okno i pasek – ta sama minuta, „teraz” na osi; nocny „+ Blok” w „Dziś” na komputerze). Testy, które pomijały się zależnie od godziny albo zakładały godzinę (blok o 02:00 nocy po, koniec doby, bloki przed „teraz”, okno przypomnienia check-inu – `cost-no-energy`, `cost-template`, `on-scale`, `default-length`, `bar-cost`, `bar-menu`, `checkin-bar` (10:00), `confirm-past`, `parked`, `end-copy`, `cases`, `bar-windows`, `pasy-warstwy`, `ritual-twice`, `ritual-happened-all`, `pause-panel`, `search-actions`, `self-run`, `template-apply`, `przeglad-pc-pasek`; cały `screens.spec.ts` – `pin()` na początku każdego testu, `appNow` zamiast `Date.now()`; telefon: jeden test `density.spec.ts` przez `pinClock`), biegną zawsze z zegarem o 15:00 dnia logicznego – nic nie jest pomijane po godzinie. Nowy test zależny od godziny ustawia `now`, nie `test.skip` i nie faketime. |
| T6264 | ZT2 – cały zestaw E2E o innej godzinie i dniu tygodnia lokalnie, bez spowolnienia: proces testów (Node) pod `faketime` (`TZ=UTC FAKETIME_DONT_FAKE_MONOTONIC=1 faketime -f "@<UTC>" env TZ= …` – zegar płynie od tej chwili), aplikacja bez libfaketime (pod nią Electron ok. 10×, Chromium telefonu ok. 50× wolniejszy): `fakedRun()` (`tests/helpers/testClock.ts` – `FAKETIME` i `faketime` w `LD_PRELOAD`) → `appEnv` czyści `LD_PRELOAD`, `launch` bez `now` podaje `RD_TEST_NOW` = chwila Node (ZT1); telefon – serwer testów (`tests/e2e-mobile/server.ts`) daje `/__rd-test-clock.js` (`shiftDate` z przesunięciem chwili Node, bez pamięci podręcznej) wstawiony zaraz po `<head>` każdego `.html` (CSP – tylko skrypty z tego samego źródła), `playwright.mobile.config.ts` – pusty `LD_PRELOAD` przeglądarki. W CI nic się nie zmienia (`fakedRun` false). Biegi Electrona (276 testów, 49 pominiętych z założenia – Windows, przegląd): sob 19.12 03:30, nd 20.12 01:30 (logiczna sobota), pn 21.12 04:30 (początek doby), czw 24.12 15:00 (jutro święto), nd 20.12 15:00 (logiczna niedziela, pusty plan) – 227 / 0 poza dwoma: `search-actions` „Zatwierdź plan” nie znał poniedziałkowego kroku „Strona B tygodnia” (przypięta godzina zostawia dzień tygodnia prawdziwej daty – w CI padał w każdy poniedziałek; test przechodzi krok jak `cases.spec.ts`) i `default-length` (Ctrl+N na jutrze – T6265). Telefon (288 testów, 73 pominięte z założenia – WebKit, przegląd) w 4 chwilach (sob 03:30, nd 01:30, pn 04:30, czw 15:00): 213 / 0 poza `smoke.spec.ts:38` i `phone.spec.ts:57` (404 zasobu – tylko w kontenerze, także bez faketime; w CI zielone). Skrypt zegara nie rusza zegara, który ustawił test (`page.clock` w `openPhone({ hour })` – jego `Date.now` nie jest natywne; `pinClock` – `shiftDate` trzyma pierwsze przesunięcie): bez tego 6 testów z godziną (`checkin-phone`, `dzis-miejsce`, `telefon-reszta-miejsca`) dostawało zegar Node. |
| T6265 | Klawisze strony, które działają na pokazany dzień – Ctrl+N (`useNewShortcut`), PgUp / PgDn / Home (`usePeriodKeys`), Ctrl+C / Ctrl+V bloków (`useBlockClipboard`), Ctrl+A i Shift+strzałki zaznaczenia (`useSelection`) – zakładają nasłuch w commicie (`useLayoutEffect`), nie efektem po narysowaniu: „Dziś” montuje widok od nowa z każdym dniem (`DayView`), a klawisz wciśnięty zaraz po pokazaniu nagłówka nowego dnia (E2E `default-length`: Ctrl+N po „›” – raz w CI PR #179, raz w biegu ZT2; ręcznie PgDn i od razu Ctrl+N) trafiał przed efekt i ginął. Del i Ctrl+Z (globalne, w `App`) i klawisze elementów po kliknięciu bez zmian. Test `tests/web/keys-on-view.test.ts` (sonda naciska klawisz w swoim efekcie układu; na starym kodzie 4 / 4 padają). Wejdzie do następnego wydania. |
| T6266 | Pięć możliwych błędów z przeglądu kodu 1.69.0 (przegląd ZT2 z nieaktualną bazą, D1082, D1083) sprawdzone czytaniem, bez zmian kodu: (1) `restDayOf` – granica `pass <= back.length` (zmniejsza się z `back`) mogłaby uciąć pętlę, gdyby bloki wypadały po jednym w ≥ 3 przejściach; wypadnięcie z `back` zostawia blok zaczęty (miejsce z przebiegu zamiast miejsca w prognozie od „teraz”), więc reszta się nie oddala – dnia z trzecim przejściem nie znalazłem, test niemożliwy, kod zostaje; (2) `editDays` – blok, którego start proces główny cofnął, a przeliczenie po częściowej odmowie (`keep`) już nie bierze – ta sama przyczyna, zostaje; (3) `day.create` (`createDay` w `folder.ts`) i `day.snapshot` (`userEvents`) piszą podkategorie i bloki migawki z modelu – bez lustra `autoEnd` (T6251 objął pliki i `sessionBlockFields`, nie migawkę), więc wersja 1.64–1.68 czytałaby „nie” stałego albo sesji jako „kończy się sam”; okno wersji mieszanych minęło (PC i ekrany telefonu aktualizują się same), a bloki migawki są czytane bez parsera (`daySnapshotOf`) – pole spoza modelu weszłoby do porównań bloków; bez zmiany; (4) `undoEditDays` – przy pytaniu konfliktu starty wracają od razu, jak w zapisie (T6244) – zgodne; (5) `restStartsAgain` – członek grupy zaczęty razem z pierwszym blokiem (`groupStart`) jest osobnym startem, więc wraca, gdy pierwszy zmieniono od tego czasu (odwołany, zaparkowany) – zachowanie widoczne, do decyzji użytkownika (rekomendacja: zostaje cofnięty razem z pierwszym, jak para T6245). |
| T6267 | Odbiór maszynowy (21–22.12, polecenie użytkownika): 763 punkty `docs/odbior.md` przeprowadzone skryptami Playwright w paczkach (`tests/odbior-maszynowy/pc|tel/<paczka>/`, wyniki `docs/odbior-maszynowy/wyniki/*.json`, błędy `bledy.md`); raport maszyny nie stawia `[x]` – to nie odbiór użytkownika. |
| T6268 | Przegląd poprawności całego kodu 1.69.2: 10 obszarów, recenzent + sceptyczny weryfikator na obszar, testy pokazujące błąd w `tests/audyt/<obszar>/` (poza domyślnym zestawem, przy poprawce przenoszone do `tests/unit|web|fs|mobile`); raport `docs/przeglad-poprawnosci/raport.md`, naprawy `naprawy.md`. |
| T6270 | SD-1: `fixedStartLists` daje jeden start na blok w przebiegu; stały blok, którego start z grupą cofnięto, nie startuje własnym `fixedStart` (`groupStartsTakenBack` → `startsTakenBack`, T6316). |
| T6271 | EN-1: check-in zeruje okno kotwicy z tej samej minuty (`calibration.tally`, `last = null`). |
| T6272 | CZ-1 (część): `ownLogicalMinuteOf` – minuta „teraz” do proponowania startów i porównań; druga 02:xx nocy jesiennej = 03:00 (T585), wyświetlanie przez `logicalMinuteOf`. Minuta planu nadal nie nazywa drugiej 02:xx (`tests/audyt/CZ/CZ-1.test.ts`). |
| T6273 | CZ-2: bieżąca minuta stoi przez całą minutę – `notPlacedBefore` porównuje z `floor(ownLogicalMinuteOf)`. |
| T6274 | CZ-3: godzina nieistniejąca (marzec 02:00–02:59) odrzucana w każdym polu godziny z datą dnia, w „Zakończ o…” i w szybkim zapisie (`NOT_PLACED.skippedHour`) tym samym `SKIPPED_HOUR` (`shared/format.ts`, `skippedHourOf`). |
| T6275 | „Zastosuj” szablonu: okno (`timed`, `judgeCands`, `takeIn`) i proces główny (`templateDoneDrafts`) liczą na jednym miejscu bloków `placesOf` (reguła `spansOf`, bez buforów – T2458, na siatce dnia, strażnik bloku obok jak `blockInfos`); kolizje na indeksach siatki (`DayRun` w siatce), „minione” w chwilach (`goneByAt`, `ApplyTiming.at`). |
| T6276 | DA-1: pole elementu listy, którego nie ma w pliku, daje pytanie (`intoGoneItem`); „Moje” zapisuje Twoją wersję w historii jako `conflict` z `KEPT_MARK` (poza limitem 40 wersji); historię listuje `hub.resolve` przed turą kolejki (bez listy – ponowienie raz), niezapisane – `FILE_UNREAD_TEXT`, pytanie zostaje; `setAt` bez zmian (T992). |
| T6277 | DA-2: historia nieczytelna (EBUSY) w `joinCopy` przy braku pliku = „nieznane” – kopia czeka do następnej tury. |
| T6278 | DA-3: `merge3` bierze `updatedAt`/`updatedBy` z późniejszego zapisu. |
| T6279 | DA-4: znacznik „przeniesiono do …” przez `rootGuarded`; brak starego folderu – `warn`, folder nie powstaje. |
| T6280 | DA-5: nieczytelny własny log czytany drugi raz; skok licznika zdarzeń o 1e9 tylko przy nowym dzienniku. |
| T6281 | AK-7: awaria wersji z plikami niezgodnymi z manifestem (baner `unfinished` bieżącej wersji) nie liczy się jako awaria wydania (`releaseCrash`). |
| T6282 | AK-1: start z autostartu z gotowym pobraniem czeka ≤ 15 s na odpowiedź strażnika o jego wpisie (`atAutostart` async). |
| T6283 | AK-2: postęp pobierania rozsyłany przez `onState` co ≥ 250 ms i przy zmianie pełnego procentu. |
| T6284 | AK-3: `doDownload` pomija pobranie, gdy gotowa wersja ≥ znalezionej (jak `check()`). |
| T6285 | AK-4: nieczytelny task.json (≠ ENOENT): wyjście, noc i logowanie nie instalują, „teraz” idzie; `will-quit` otacza `onQuit` try/catch. |
| T6286 | AK-5: cisza aplikacji w pomocniku – `AppSilence` (tyknięcia co 1 s, 30 zwalnia, przerwa > 5 s zeruje), samotest `silenceWrong` (C# 5). |
| T6287 | AK-6: właściciel zadania (strażnik startu i naprawy) rusza tylko z kopii w update\<X>; brakującą dokopiowuje `ownerGuardExe`, inaczej nie startuje. |
| T6288 | OK-1: reguła „co pasek pokazuje” (`barLines` + `seenIds`) w `shared/widget.ts` – jedno źródło dla paska i `shownQuestions`. |
| T6289 | OK-2: panel ikony sam zgłasza zobaczenie (`useSeen` dla panelu: otwarcie, `visibilitychange`, co 15 s, rozwinięte „⋯”); zapis decyduje `CH.seen`. |
| T6290 | DZ-2: „Wszystkie jak zapisano” i akcja jednego dnia wykluczają się w obie strony, klik pomijany po cichu (D946), stan z refa `useKeyGuard().held`. |
| T6291 | IE-1: nazwa serii w interfejsie – jedno źródło `seriesTitle` („↻ <blok>”, bez rekordu „Seria”): Historia, „Ostatnio usunięte”, `recordTitle`. |
| T6292 | IE-2: `recordTitle(rel, names)`; wszystkie miejsca `Questions.tsx` biorą nazwy z `useRecordNames()`. |
| T6293 | Telefon (FI #7, #17): `TokenSource.writing` – `forget`/`adopt` czekają w pętli na zapis odnowionego tokenu, podbijają generację; wylogowanie i nowe logowanie są ostatnim zapisem. |
| T6294 | TE-1: `capacitorHttp` z limitem jak `fetchHttp` (connect/readTimeout + własny zegar `REPLY_MS + 1 s/4 KiB`, `TimeoutError`). |
| T6295 | TE-2 (FI T687): Retry-After > 120 s przy 429/503 oddaje odpowiedź od razu (przerwa – harmonogram), inny 5xx czeka ≤ 120 s; data HTTP czytana; ekrany i sonda ≤ `SCREEN_WAIT_MAX_S` 30 s. |
| T6296 | Każdy silnik synchronizacji telefonu ma własny `Sleeper`; `stop()` przerywa czekanie (`SleepCut`), `start()` wznawia; pierwsza kopia – `firstSleeper`. |
| T6297 | TE-4: `resolveConflict` bez elementu zdejmuje stare id z `byId`. |
| T6298 | TE-5: przejście w tło w trakcie przebiegu przerywa pobieranie (`PullCutError`), przebieg wysyła zmiany i kończy się bez błędu; po powrocie w trakcie – zwykłe „teraz”. |
| T6299 | FI T637–T638: odmowa PUT ponowionego po 5xx (`resent`) zostawia skrót w `sent`, dopóki `resolveConflict` nie przeczyta wersji z OneDrive. |
| T6300 | „Cofnij” w dymkach nad dniami (typ jednego dnia, „Skopiuj ten dzień do…”) – `undoDaysToast` na regule `takeBackDays` (dzień zmieniony zostaje cały, nieczytelny – `UNDO_KEPT`). |
| T6301 | CO-1: w `undoFiles` zmieniony plik dnia trzyma całą zmianę (nigdy sam rekord). |
| T6302 | CO-2: reszta przeniesiona na inny dzień (`ctx.restMoved`) = zmiana bloku od tamtej chwili w `groupLogUndo`, `clickUndoEvents`, `parkedUndoEvents`. |
| T6303 | CO-3: ze stosu schodzi tylko ostateczna odmowa „Cofnij” grupowego (kod `clickGone`); chwilowa i wyjątek IPC zostawiają zmianę. |
| T6304 | CO-4: „Cofnij” usunięcia biegnącego bloku pisze plan po `await`, poza krokiem stosu; odmowa timera – blok i załączniki znowu zdjęte (też grupowe „Usuń”). |
| T6305 | `undoUnreadableText` i `PLAN_CHANGED_TEXT` w `store/dayUndo.ts` (bez cyklicznych importów). |
| T6306 | Testy własności sd-1: `planAxisStart` normalizuje minutę planu do miejsca na osi (godzina przeskoczona → 03:00). |
| T6307 | en-1: `wholeSettingsAt` = ustawienia w mocy w minucie k włącznie – zmiana „od dziś” liczy się od swojej minuty dla energii, kafelków i kalibracji (zastępuje część T3605/T3609: 31/29 → 30/30). |
| T6308 | en-2: `suggestRegen` pomija sposoby z archiwum; gdy żadnego nie zostało – null. |
| T6309 | Telefon: `clearDelivered` (tylko powiadomienia folderu, `signing:` zostaje) jako ostatni krok wylogowania (≤ 5 s); przebieg przed wylogowaniem i innym folderem – `syncWithin(15 s)`; E2E telefonu – fixture `pageErrors`, `closeAllConnections`. |
| T6310 | ZG8: jeden blok zaznaczony bez panelu – Del drogą `runBlockGroup` w „Dziś” i „Szablonach” (`useAxisGroup.onlyTarget`), jak w „Tygodniu”. |
| T6311 | N17.9: menu osi zna kafel spoza planu z samego kafla (kategoria, koszt, stan); nazwa do „Skończyłem” z kafla. |
| T6312 | SNT2.4: ukryte w linii „Rozsuń” liczy `spreadDays` wg filtra kalendarzy; w „Dziś” pomija blok z otwartym panelem (`store/daySelection.open`). |
| T6313 | SNT6.3: karta przywołana na „Dziś” (rytuał, check-in) – `showCard` z `useAxisOpening` trzyma ją u góry do pierwszego działania, `overflow-anchor: none`. |
| T6314 | DW.3: przystanek Tab osi „Dziś” to kafelek z fokusem, gdy nic nie jest zaznaczone (`tabStopOf(…, focused)`). |
| T6315 | UX1.4: panel bloku w kolumnie komputera w `BlockPanelFrame` z rowkiem `SIDE_GUTTER` jak `SideFrame`. |
| T6316 | OS.4: `startsTakenBack` – jedno źródło cofniętych startów automatycznych grupy (`besideDue`, `groupStarts`, `groupCost`, `selfStartNotices`, `auto.ts`); zaczyna go tylko własne „Zacznij”. |
| T6317 | PR.2: `ontoOf` liczy blok rodzaju, który zostaje (`restStaysKind`), jak stały także w tle (prognoza albo plan). |
| T6320 | ZP.1: niezaczęty zaparkowany nie ma kafla (`dayAxis`, `week.horizonDay`); odwołany z listy – zwykły odwołany. |
| T6321 | ZP.5: nazwa wiersza bloku przeniesionego o 04:00 z pliku dnia `carriedTo`, dalej po `movedTo` (≤ 7 dni); format bez zmian. |
| T6322 | PA.1: znak kafla zaczętego bloku – `runMark`: „biegnie” albo „pauza” (D1092). |
| T6323 | A.10: notka „Szablonów” zgodnie z T2975/T3027 – bez zmian. |
| T6324 | SNT3.2: kursywa i pogrubienie notatki pamiętają zapis `_` (atrybut `delimiter`); strażnik porównuje bez niego i pisze `*`, gdzie `_` nie wraca. |
| T6325 | UX7.2: „Tydzień” do nowego odczytu pokazuje ostatni policzony tydzień (jak „3 dni”); cele, chipy, karta całodniowa za pokazanym. |
| T6326 | Ostatni widok „Tygodnia” i „3 dni” tylko póki nowy okres się liczy i z tego samego folderu; po nieudanym odczycie – stan błędu. |
| T6327 | TEL-8.6: wiersz pole + przycisk – pole `min-w-0`, przycisk `shrink-0`. |
| T6328 | TEL-19.1: puste „Statystyki” telefonu bez notki `statsNote` (`plainTooLittle` – jeden warunek). |
| T6329 | TEL-20.3: zapowiedź T5872 wykonana w T5930; `--disabled-action` zostaje na kremowych „Dodaj” i `PRIMARY` telefonu do decyzji. |
| T6331 | UX15.2: paleta Ctrl K startuje wybór na pierwszym wyniku trafionym tytułem (`SearchHit.title`, `firstStop`), grupy w stałej kolejności. |
| T6332 | SE5: typ dnia do szablonów i załączników z ostatniej migawki (`dayTypeNow`, `HorizonDay.dayType`), nigdy z `state.dayType`. |
| T6333 | „Prośba” zostaje nazwą rodzaju sprawy (D383, D999) – bez zmian słownika. |
| T6335 | Zależności (Vite 8): minifikacja JS `minify: 'oxc'` w rendererze i telefonie zamiast `'esbuild'` (jak FI T843); CSS – domyślny Lightning CSS. (Pierwotnie T6310 w `docs/zaleznosci-raport.md`, przenumerowane przy 1.70.0.) |
| T6336 | electron-vite 6: wejścia procesu głównego w `build.rolldownOptions` – `rollupOptions` jest nadpisywane. |
| T6337 | `check-code` (start): wywołanie pośrednie Rolldowna `(0, x.join)(…)` czytane jak `x.join(…)`; reguła bez zmian (tylko electron, `node:*`, `index.js`). |
| T6338 | E2E telefonu: błędy konsoli z adresem zasobu; `/favicon.ico` przeglądarki testowej pomijany. |
| T6339 | Vitest, projekt `mobile`: JSX przez `oxc.jsx.runtime: 'automatic'`. |
| T6340 | TypeScript 7 przyjęty; bez `baseUrl` w `tsconfig.json` (jak FI T845); `tsc` to nakładka na binarium z `optionalDependencies` – instalacja z `--omit=optional` zepsułaby `typecheck`. |
| T6341 | Capacitor 8.7.1 i najnowsze wtyczki 8.x, tiptap 3.35.3 – przypięte dokładnie (jak FI T847); zmienia się odcisk natywny (`nativeFingerprint`, T4507) – telefon wymaga nowego .ipa przez AltStore. |
| T6342 | Wyższe wersje główne (`@vitejs/plugin-react` 6, `@types/node` 24+, jsdom 31, marked 18, pdfjs-dist 6, Capacitor 9) – poza tą zmianą, osobne decyzje. |
| T6343 | E2E telefonu: rozmiar wyższy niż domyślny viewport przez `test.use({ viewport, screen })`, nie `setViewportSize` po załadowaniu (WebKit Playwright ≥ 1.66 na macOS). |
| T6344 | FI #19: szukanie folderów na telefonie – trafienie pomijane przy trwałej odmowie 4xx (poza 401/408/423/429), 5xx/423/408/dławienie/sieć/logowanie przerywają; `rd.json` przez `itemUnder`; `.presence` z trwałą odmową – bez urządzeń. |
| T6345 | FI #3/#6: granice błędów – `ErrorBoundary` ekranu (`resetKey`) i `WindowBoundary` + `WINDOW_GUARDS` dla części globalnych, w każdym korzeniu okna (pasek, panel, „Do Skrzynki”) i w `PhoneApp` (D1091). |
| T6346 | FI #1: `ConfigStore` ponawia odrzucony zapis co 5 s (`writeTimer`, nie pisze póki `loadFailed`); zmiany odłożone nakładane przy każdym `load()`; `flush()` przy zamknięciu. |
| T6347 | FI #13: atrybut „tylko do odczytu” sprawdzany w `writeFileAtomic` (przed zamianą i po EPERM/EACCES) i po odmowie dopisania do logu – komunikat z pełną ścieżką (D1090). |
| T6348 | FI #11, #12, #14: `check-code --mobile` (składnia iOS 16 w zbudowanym telefonie, krok w zadaniu `ios`); `forbidOnly` i reporter pustego shardu w 3 konfiguracjach Playwright; check-context wyszukuje zakresy T po nazwie i sprawdza nakładanie. |
| T6349 | `check-code --mobile` przepuszcza próbę lookbehind marked 17 także w zapisie Oxc (Vite 8: ``RegExp(`(?<=1)(?<!1)`)``) – złożenie T6348 (zapis esbuild) z T6335–T6343 (Oxc) dawało czerwone zadanie iPhone w PR #186; samosprawdzenie z obiema postaciami. |
| T6350 | Test DZ-1 „kopia na dwa dni” (`tests/fs/window-edits.test.ts`) czeka na dymek „zmieniony od tego czasu” (`vi.waitFor`), jak test obok – dymek idzie za odpowiedzią zapisu, na NTFS w CI chwilę po plikach (padło w PR #186). Kod bez zmian. |
| T6351 | „W ciągu najbliższych 15 min” liczy prognoza (care.regenAhead): regeneracja z planu nie w tle, z początkiem od teraz do +15 min, albo biegnąca z przodu. |
| T6352 | Regeneracja, której własna godzina minęła bez startu albo która czeka na koniec bloku trwającego po planowanym końcu, nie wstrzymuje pytania „Przerwa?”. |
| T6353 | RULES_VERSION bez zmian – D1094 i D1098 to tylko widok, a „Cofnij” przedłużenia to zwykłe zdarzenie undo. |
| T6354 | Zadanie do odhaczenia wybiera cases.taskOfBlock, ta sama reguła bloku co „Zadanie zrobione?”, z resztą bloku z D1040. |
| T6355 | „Skończyłem” zapisuje najpierw koniec bloku, potem rekord zadania czytany od nowa; pytanie jest w trakcie ukryte (ticking), a konflikt albo błąd zostawia zwykłą linię, notkę i pytanie. |
| T6356 | „Cofnij” cofa najpierw koniec bloku, a zadanie dopiero po udanym cofnięciu; rekord zmieniony po kliknięciu zostaje, z komunikatem. |
| T6357 | „Wraca na listę” zapisuje rekord jak odpowiedź „Wraca na listę” na stanie sprzed odhaczenia, usuwa następny termin i daje linię z samym „Cofnij” na nowe 10 s. |
| T6358 | Karta poranna odhacza zadanie przez endBlockAt z parametrem task; „Zakończ o…” go nie podaje. |
| T6359 | Nieodhaczone kroki zostają nieodhaczone. |
| T6360 | „Mniej pytań” stoi w linii po sygnale i po ocenie puli „gorzej”, gdy tryb nie działa. |
| T6361 | Przycisk linii sygnału jest zamieniany na akcję fewer (także ze starszej linii), a osobna linia fewerOffer jest usunięta. |
| T6362 | Jedna etykieta EXTEND_LABEL i wspólne stałe przedłużenia w shared/widget.ts. |
| T6363 | Kolejne przedłużenia tego samego bloku dołączają do stojącej linii (to samo id, 10 s od nowa), jedno „Cofnij” cofa wszystkie. |
| T6364 | „+15” i „+30” za granicą dnia czekają na „Potwierdź”; „Cofnij” linii zdejmuje też czekający koszt. |
| T6365 | CLICK_KINDS przyjmuje block.extend oraz undo z reason „extend”. |
| T6366 | Lista długości i testId bar-extend-15/30/60 są usunięte; nowe to bar-q-extend, bar-act-clickUndo-add15 i -add30. |
| T6367 | Skrypty odbioru maszynowego dostosowane do nowych przycisków i linii. |
| T6368 | Dwa odhaczenia tej samej sprawy (earlierTick: doneAt i listSetDay) łączą się na wcześniejsze bez pytania w joinCopy i w kolejce edycji; w kolejce tylko, gdy pole zmieniło się od bazy, a gdy jedna strona nie jest zrobiona, pytanie zostaje. |
| T6369 | Kliknięcia paska wysyłają extend z fromNow: po minionym planowanym końcu extendBy liczy minuty od teraz do siatki 5 min, nigdy mniej niż N; resize i zdarzenia starszych wersji bez zmian, RULES_VERSION bez zmian, bo zdarzenie niesie policzone minuty. |
| T6370 | Koszt przedłużenia od teraz niesie add – drugie kliknięcie zapisuje minuty policzone przy pierwszym, nawet gdy zegar przeszedł dalej. |
| T6371 | Linia kliknięcia nie mija, póki trwa jej własny zapis (adding), a „Cofnij” czeka na ten zapis i cofa go razem z resztą. |
| T6372 | Koszt czekający na potwierdzenie odnawia linię tego samego przedłużenia, więc obie znikają razem. |
| T6373 | Po ostatecznej odmowie „Cofnij” linia odhaczonego zadania zostaje na nowe 10 s z samym „Wraca na listę” (ClickUndo.gone). |
| T6374 | answerTask z quiet nie pokazuje dymka „Następne: …”, bo linia wywołującego ma już jedno „Cofnij”; odmowa w oknie kończy się słowami TICKED_TASK_KEPT. |
| T6380 | „blok bez zapisu” to wiersz `skipped` rytuału; karta, pasek i telefon liczą go jedną regułą `unrecordedSpan` / `unrecordedBlocks`. |
| T6381 | zamknięcie z potwierdzeniem to jeden zapis `closeDayDrafts` (pary „odbył się”, potem `closeEvents`), tylko dla bloków pokazanych przy kliknięciu; `confirmed` wraca do dymka i linii. |
| T6382 | znacznik domyślnej odpowiedzi na „Jak minął dzień?” liczy się z dnia sprzed potwierdzenia bloków, więc niepokazane pytanie nie zostawia odpowiedzi. |
| T6383 | zamknięcie z linii w miejscu „Koniec pracy?” parkuje jak „Tak” (`workAheadParking`), ale bez bloków bez zapisu. |
| T6384 | `closeUndoEvents` cofa także pary „według planu” (`templateDoneUndo`) i parkowanie `rule: 'workEnd'`; obcy identyfikator oznacza odmowę. |
| T6385 | `RitualView.byPlan` niesie skutek zamknięcia z blokami, a `summaryWords` dopisuje „bez nich: …” tylko przy innym skutku. |
| T6386 | `BarAction.more` – słowo z „▸” rozwija odpowiedzi w linii i nic nie wysyła, naraz jedno; `accent` wyróżnia główną odpowiedź linii, także wśród rozwiniętych. |
| T6387 | `BarLine.asks` – linia dnia przejmuje miejsce, kropkę i zauważenie „Koniec pracy?”, nie chowa się w ciszy, a ocena nie pisze `question.answer`. |
| T6388 | „Wszystkie jutro” ustawia `doDate` = dzień + 1 (`tomorrowStep`, `tomorrowIds`), a `casesRitual.back` pomija sprawy z datą na jutro. |
| T6389 | pasek przenosi sprawy jednym zapisem (`WidgetEngine.casesTomorrow`), a „Cofnij” przez `revertedRaw` nie rusza spraw zmienionych po kliknięciu. |
| T6390 | `closeDay(day, how, options)` rozszerzone addytywnie, z walidacją opcji w `dataApi`. |
| T6391 | `phoneDayLines` – zwinięty pasek telefonu pokazuje linię dnia tylko z blokami bez zapisu i po zamknięciu. |
| T6392 | RULES_VERSION bez zmian, bo wynik silnika dla starych logów jest ten sam. |
| T6393 | na telefonie z blokami bez zapisu główny przycisk karty stoi ostatni, w osobnym wierszu na całą szerokość, a „Zamknij bez nich” nad nim. |
| T6394 | klawisz na przycisku głównym (`.btn-accent .kbd`) ma kolor tekstu przycisku, bo przygaszony był nieczytelny na akcencie. |
| T6395 | `barLines` stawia `dayClosed:` i `dayCases:` przed innymi liniami i pokazuje obie także przy jednym wierszu trybu cichego; przed nimi stoi tylko `clickUndo:`. |
| T6396 | `phoneDayLines` bierze linię dnia z `view.lines`, a nie z `barLines`, bo limit wierszy i cisza rozwiniętego paska jej nie dotyczą. |
| T6397 | `undoClose` zwraca addytywnie `kept` (ile bloków „według planu” zostało zmienionych), a dymek i pasek mówią to słowami `CONFIRM_PAST_KEPT_TEXT`, przeniesionymi do `shared/groupText.ts`. |
| T6398 | „Pokaż ▸” z paska otwiera `RITUAL_CASES_PAGE` (`focus: 'ritualCases'`): karta rozwija się sama, a `showCard(karta, część)` przewija do spraw, gdy się wczytają. |
| T6410 | Schowek bloków niesie dla bloku z szablonu klucz { szablon, dzień obowiązywania } z pustą datą (clipSource), a ocena wklejania liczy po tym źródle. |
| T6411 | Wklejenie do szablonu zachowuje zapisaną godzinę bloku z szablonu, godzinę bloku z dnia przelicza templateStartAt, a sesja szablonu zostaje tą samą sesją (druga kopia w tym samym szablonie dostaje własną, T1461). |
| T6412 | „Na jutro” i okno „Przenieś na dzień…” idą jedną funkcją moveBlockTo, a kiedy stopka telefonu pokazuje „Na jutro”, rozstrzyga tomorrowFor. |
| T6413 | „Powtarzaj” z menu buduje serię tymi samymi newDraft i createInput co panel bloku, a blockNotSeries przyjmuje sam zestaw pól, których potrzebuje. |
| T6414 | Zapis zmiany typu dnia jest wspólny dla okna i karty po zjeździe (typeChangeSave.ts przez change() ze store/cases), a logEventIds oddaje identyfikatory zdarzeń. |
| T6415 | „Cofnij” karty po zjeździe w dniu założonym najpierw sprawdza, czy pliki dnia stoją (daysStand), potem woła undoTypeChange (proces główny ocenia typeChangeUndo przez dayAction i sam dopisuje „undo”), na końcu cofa pliki; „undo” nie trafia na listę USER_EVENTS, a RULES_VERSION się nie zmienia. |
| T6416 | Zamknięcie „Co nowego” zapisuje się w config.json komputera jako updates.notesSeen; bez tego pola bazą jest lastRunVersion. |
| T6417 | Ustawienia czytają CHANGELOG.md jako osobno ładowany fragment (?raw) na komputerze i telefonie, a pogrubienia rysuje jeden komponent ReleaseText. |
| T6418 | Kopia podkategorii przenosi resztę obiektu CategoryRules (nowe pole kopiuje się samo), warianty bez archiwum z nowymi identyfikatorami, a jej koszty obowiązują od daty z „Od kiedy” jak przy „+ Podkategoria”. |
| T6419 | userEvents przyjmuje od okna block.end wyłącznie z rule „type” i done: false (koniec wstrzymanego bloku przy zmianie na dzień regeneracyjny). |
| T6420 | saveTypeChange, gdy zdarzeń nie da się zapisać, cofa zapisane przed nimi pliki (undoFiles), więc zmiana typu z okna i z karty zapisuje się w całości albo wcale. |
| T6440 | Jedna reguła `phoneRow(view, pending)` wybiera, co stoi pod zwiniętą linią telefonu: najnowszy wynik, potem pierwsze pytanie z `phoneQuestions`. Zastępuje `phoneDayLines` (T6391). T6396 zostaje: linia dnia z blokami bez zapisu stoi mimo linii rutyny i zadań oraz w trybach cichych; czeka tylko na wcześniejsze pytania paska. |
| T6441 | `BarLine.said` (tylko telefon): chwila kliknięcia przez 10 s. Linie, które w rozwiniętym pasku stoją dłużej (rutyna, przesunięcie z luki), są wynikiem w wierszu tylko przez te 10 s. |
| T6442 | Wynik odpowiedzi to linia `clickUndo:answer:<n>` ze wszystkimi zdarzeniami tej odpowiedzi. Słowa biorą się z linii sprzed kliknięcia (`answeredText`). `folder.answer` i `barFelt` zwracają id tego, co zapisały. |
| T6443 | `clickUndoEvents` cofa też odpowiedzi na pytania, odwołanie, ocenę, przesuniętą granicę, prośbę i nieobecność. Sama odpowiedź i ocena nie zależą od późniejszych zdarzeń. `care.answered` nie liczy odpowiedzi cofniętych. |
| T6444 | Na telefonie widok policzony w trakcie zapisu kliknięcia czeka na koniec tego kliknięcia (najwyżej 2 s), żeby następne pytanie nie mignęło przed wynikiem. |
| T6445 | Wygląd wiersza: „×” w kolumnie 44 px przy prawej krawędzi, żeby jego pole dotyku nie leżało nad żadną odpowiedzią. Krótkie odpowiedzi mają równą szerokość, słowa się zawijają. W „Gęstej” rzędy odpowiedzi dzieli 14 px. Linia i wiersz to osobne elementy nagłówka, więc wiersz ma całą szerokość. |
| T6446 | Po pojawieniu się, zmianie albo zniknięciu wiersza treść okna i wiersz nie przyjmują dotknięć przez 400 ms (`html[data-row-fresh]`). Nie działa to przy pierwszym rysowaniu ani przy schowanej górze; przewijanie działa. |
| T6447 | „Kroki ▸” z wiersza rozwija pasek z otwartymi krokami tej rutyny. Po zwinięciu nic z tego nie zostaje. |
| T6448 | Pytanie stojące w wierszu liczy się za zobaczone; góra przewinięta poza ekran nie. Kropka zwiniętej linii mówi tylko o tym, czego nie widać. |
| T6449 | Check-in pyta w samej linii, gdy nic nie jest z przodu ani w pauzie i jest pierwszym pytaniem (rutyna i zadanie są za nim, T6450); w innym razie w wierszu, w swojej kolejności. Jego wynik stoi zawsze w wierszu. |
| T6450 | Wiersz telefonu mieści jedno pytanie, a pasek dwa, więc pytania, które stoją godzinami i nie mają „×” (rutyna, „Zadanie zrobione?”, samo „Jak minął dzień?”), idą na koniec, za check-in. Reszta, także luka, zostaje w kolejności paska. |
| T6460 | „Na jutro” w stopce telefonu pokazuje się według `judgeGroup` (jedna reguła z menu bloku); wyjątkiem są bloki z „Zaparkowane”. |
| T6461 | Wklejanie w „Szablonach”: kotwica `session:<id>` zamieniana na wpis tej sesji w wersji szablonu. |
| T6462 | Blok dnia wklejony do szablonu dostaje jako własną nazwę słowa swojego zadania albo próśb (`nameWithoutCases`); nazwy z rutyny, wariantu i kategorii nie są przepisywane. |
| T6463 | „Cofnij” dnia regeneracyjnego sprawdza przed cofnięciem pliki dni i rekordy próśb (`undoStands`): całość albo nic. |
| T6465 | Typ dnia z logu to ostatni obowiązujący `day.snapshot`, a gdy go nie ma – migawka z `day.create` (`typeInLog`). |
| T6466 | Linie „Dzień zamknięty” i „N spraw na jutro” na pasku znikają dopiero po udanym zapisie cofnięcia; po błędzie stoją do końca swoich 10 s. |
| T6467 | Cofnięcie samych przedłużeń zależy tylko od zdarzeń ich bloku (`extendsOnly`); start albo koniec innego bloku go nie blokuje. |
| T6480 | D1126 (wiersz pod zwiniętą linią „Teraz”) przeniesione z paczki 5 do 1.71.0: bez niego „Skończyłem” na zwiniętej linii telefonu odhaczałoby zadanie bez widocznego „Cofnij”. |
| T6481 | Pozycje „Do przejrzenia” bez odpowiedzi do startu paczki 1.71.0 → „zostawione 24.12.2026” (`.claude/profil-projektu.md` „Zapis”): grupy D580–D639, D658–D661, D815–D816, D896–D897, D914–D927, D933–D939, D975–D1011, D1032–D1036, D1056 z T6074–T6076, D1085, D1086, D1088–D1090, D1092. D1091 czeka na jawną odpowiedź. |
| T6482 | „Cofnij” odpowiedzi „Zadanie zrobione?” na telefonie: `untickTask` mówi, czy zapisał; niezapisane – wiersz stoi do końca 10 s i drugie „Cofnij” próbuje znowu. |
| T6483 | Blokada 0,4 s po zmianie wiersza (`html[data-row-fresh]`) nie dotyczy arkusza ani okna w `main` (`pointer-events: auto`); wiersz i oś obok nich dalej stoją – inaczej dotknięcie „Odrzuć” w arkuszu nowego bloku trafiało w `main` i zapisywało szkic. |
| T6484 | `clickUndoEvents`: odpowiedź, która cofnęła zdarzenia bloku (`undo.target`), jest odmawiana do cofnięcia, gdy po niej sam zmieniłeś ten blok; koniec zapisany samoczynnie (`autoRule`) i zdarzenia bierne (`isPassive`) nie liczą się. |
| T6485 | Testy PDF zjazdów: ładowanie pdfjs (ok. 3 MB modułów) ma własny limit 120 s (`beforeAll`), a odczyty zostają przy 30 s. Na obciążonym Windows w CI samo ładowanie przekroczyło 30 s i padał pierwszy test (odtworzone opóźnionym `load` modułu). |
| T6490 | Wiersze planu porannego i to, co zapisze „Zatwierdź”, liczy jeden czysty plik `shared/engine/morningList.ts`; `morningWrite(input)` bez wyborów to „reszta bez zmian” – dla karty, palety i procesu głównego. |
| T6491 | Karta i paleta Ctrl K biorą dane z jednego haka `useMorningList`; wybory trzyma `useUi.morning` pod kluczem dzisiejszej daty, do zapisu albo do końca dnia. |
| T6492 | „Gorszy dzień?”, „Ułóż” i granica w słowach są liczone na kopii dnia z zaznaczonym check-inem, bez zapisu; po cięższych wyborach stoi „granica po tych zmianach”. |
| T6493 | Check-in z karty zapisuje `folder.checkin` w procesie głównym, który odmawia, gdy dzień już go ma – nigdy drugiego check-inu. |
| T6494 | „pracowałem do …” i „projekt do …” idą w `CloseOptions.until`, w tym samym zapisie co zamknięcie dnia, a `closeUndoEvents` cofa też tę odpowiedź. |
| T6495 | Zamknięcie niesie `CloseOptions.end` – koniec pracy pokazany na karcie; gdy w chwili zapisu jest inny, zapis jest odmówiony (`CLOSE_END_CHANGED`), a wiersz pokazuje nową godzinę. |
| T6496 | Jasny koniec dnia (`dayEndOf`): potwierdzony klikiem albo dzień bez pracy, bez czasu do wyjaśnienia po zatwierdzonej granicy i bez pracy, która biegnie albo czeka po prośbie; `asWritten` jest zaznaczone tylko z Twoją obecnością. |
| T6497 | Jeden klik zapisuje kolejno check-in, zakończenia bloków, zamknięcia od najstarszego, pliki dni i sprawy jednym zapisem, cele, zmiany planu i na końcu zatwierdzenie z dnia odczytanego od nowa; błąd zatrzymuje resztę. |
| T6498 | „Cofnij” idzie krokami od końca, każdy ze swoimi wierszami: `back`, `stays` (nie da się już cofnąć, reszta idzie dalej; liczone przez wszystkie próby) albo `again` (teraz nie – dymek z własnym „Cofnij” próbuje od tego kroku). |
| T6499 | `files[].edit` dostaje świeży plik i pisze tylko odpowiedzi, których w nim nie ma; odpowiedziane gdzie indziej nie liczą się do dymku ani do „Cofnij”. |
| T6500 | Cele „nie teraz” to `asked.goals = later` w pliku dnia (pole addytywne), a „Strona B” – `asked.sideB`; RULES_VERSION bez zmian, bo silnik ich nie czyta. |
| T6501 | Kolejka „Sprawy do planu” wchodzi z „Zatwierdź” tylko przy otwartej liście i nie liczy się do „do decyzji”. |
| T6502 | Pusty wybór (`NO_ANSWER`) mogą mieć tylko wiersze dni – klik zaznaczonej odpowiedzi zostawia dzień otwarty. |
| T6503 | Karta zwija się po udanym „Zatwierdź”; sama otwiera się na komputerze, póki plan czeka, a na telefonie przy pytaniu do człowieka; ręczne zwinięcie wygrywa. |
| T6504 | Po zapisie wybory zapisanych wierszy znikają (`spendMorning`), a „Cofnij” oddaje je razem z cofniętymi wierszami (`returnMorning`); `backAt` chroni je, póki okno widzi jeszcze cofnięty check-in. |
| T6505 | Dzień, którego blok skończył ten sam klik, zamyka się bez `end`, gdy wiersz nie miał godziny; gdy bloku nie dało się zakończyć, „jak zapisano” tego dnia czeka. |
| T6506 | „Cofnij” całego poranka nie zapisuje `asked.worseDay = no` (`asksAgain`), więc pytanie wraca z check-inem; zakończony okres znaku „Gorszy dzień” zostaje w pliku (D587, T2543). |
| T6507 | `asked` i `sessions` pliku dnia zapisują się liść po liściu (`LEAF_MAPS`), więc to samo „Zatwierdź” na dwóch urządzeniach nie daje konfliktu; `cancelled` celowo poza tym, bo po „Cofnij” zostawał pusty obiekt. |
| T6508 | `holdDays` – lista niezamkniętych dni jest liczona raz po całym kliku i raz po „Cofnij”, a nie po każdym zapisie. |
| T6509 | Zwinięta karta na telefonie zostaje jednym wierszem 36 px (D978) bez słów „Zapisze: …”; póki czeka pytanie do Ciebie, „Zatwierdź” jest tylko w rozwiniętej liście. |
| T6510 | Na telefonie pytania check-inu są bez zdania wstępu, a wynik stoi obok „Pomiń pytania dziś” – wiersz z pytaniami mieści się nad przyklejonym „Zatwierdź” (D991). |
| T6511 | Cofnięcie zmiany na dzień regeneracyjny porównuje i zapisuje plik dnia bez patrzenia na znak i pytanie „Gorszy dzień” (`withWorseOf`). |
| T6512 | Ostateczna odmowa cofnięcia ma kod `clickGone`, teraz także przy `undoFinishAt` i `undoApproval`; odmowa bez kodu znaczy „teraz nie” i zostawia „Cofnij” do kolejnej próby – także w linii „Zakończono o …”. |
| T6513 | Paleta Ctrl K czyta listę poranka przy każdym otwarciu i pokazuje „Zatwierdź plan” na warunku karty, a nie na własnym. |
| T6514 | Na czas zapisu karta pokazuje listę z chwili kliknięcia, a przycisk jest nieczynny do następnego odczytu dnia (lista dni memoizowana w `useUnclosedDays`). |
| T6520 | Listę planu porannego dla karty i paska liczy jeden kod (shared/engine/morningInput.ts), więc nowe pytanie poranka dodane tam dostają oba miejsca. |
| T6521 | „Zatwierdź” paska (BarMorningPlan w main/data/morning.ts) woła te same zapisy co karta i w tej samej kolejności, a zatwierdzenie idzie na końcu z dnia odczytanego od nowa; zgodność pilnuje tests/web/morning-bar.test.ts. |
| T6522 | „Cofnij” paska cofa kroki od ostatniego, nie pyta o własne zapisy prowadzącego, a linia z „Cofnij” znika dopiero po udanym cofnięciu; nieudany krok zostaje do powtórzenia. |
| T6523 | „nie dziś” w linii planu pojawia się dopiero, gdy nie stoi nad nią linia check-inu, bo zamyka obie. |
| T6524 | Okno mówi paskowi (kanał morningCard) o zaznaczonych, niezapisanych odpowiedziach innych niż „bez zmian” i o „Pomiń dni”; wtedy pasek nie zapisuje za kartę. |
| T6525 | Lista w pasku pokazuje do pięciu rzeczy, dłuższa cztery pierwsze „i jeszcze N bez zmian”; pełna treść jest w etykiecie dostępności przycisku, bez dymka „title” (D229). |
| T6535 | Przyjęty check-in to osobne zdarzenie energy.checkinAuto o identyfikatorze wyliczanym z dnia i liczby wcześniejszych cofniętych, pisane tylko przez prowadzącego po czasie na „Cofnij” startu; RULES_VERSION 32. |
| T6536 | Przyjęty check-in nie jest odpowiedzią: kalibracja, Statystyki, CSV i „Gorszy dzień” czytają tylko energy.checkin, a Twój check-in zdejmuje przyjęty w całości. |
| T6537 | Linia „Check-in przyjęty” stoi 60 minut od przyjęcia, a po sesji, zajęciach albo dojeździe w tym czasie 60 minut od ich końca. |
| T6538 | W karcie przyjęty check-in jest wierszem informacyjnym, poza liczbą „do decyzji”. |
| T6539 | „krótko spałem” zaznaczone na karcie przed przyjęciem zamienia się w otwarte „Zmień” z odpowiedzią „Spałem krócej…” = tak, żeby wybór nie zginął. |
| T6540 | Przyjęty check-in liczy się tylko, gdy dzień ma zaczętą pracę, i od jej startu, także poprawionego na późniejszy (acceptedCheckin – jedno źródło dla energii, linii i karty); po cofnięciu startu prowadzący dopisuje undo przyjętego, a następny start przyjmuje od nowa tylko przy włączonym ustawieniu. |
| T6541 | 60 minut linii „Check-in przyjęty” liczy się od zapisu zdarzenia, nie od startu pracy, bo prowadzący może je zapisać długo po starcie; energia dalej liczy się od startu. |
| T6542 | Wybór w wierszu dnia równy zaznaczeniu sprzed kliknięcia usuwa zapamiętaną odpowiedź (chooseMorning z null), więc nie wstrzymuje „Zatwierdź” na pasku. |
| T6550 | „Wstałem teraz” ma jedną regułę `wokeNow(ctx, state, dayFile)` dla okna, paska, telefonu i Ctrl K, a proces główny liczy ją jeszcze raz na dniu z chwili kliknięcia. |
| T6551 | Pobudka zaokrągla się w dół do 5 min, więc dwa urządzenia kliknięte w tym samym odcinku zapisują tę samą wartość. |
| T6552 | Plik dnia i zdarzenia „Wstałem teraz” to jeden `dayStep`; gdy log odmówi zapisu, plik wraca. |
| T6553 | „Cofnij” porównuje planowaną godzinę każdego ruszonego bloku (także bloku szablonu, a jego kopia dopisana do pliku dnia to zmiana), cofa najpierw to, co aplikacja sama zrobiła od tamtej pory, i odmawia w całości przy ręcznym starcie, zmianie, zaparkowaniu albo odwołaniu. |
| T6554 | „Zastosuj” karty „Wstałeś później?” wysyła dokładnie pokazaną listę (`LateWakeShown`); jeżeli dzień zmienił się od pokazania, nie robi nic i karta liczy się od nowa. |
| T6555 | Cofnięcie startu ma powód `rest`, więc blok może zacząć się sam o nowej godzinie. |
| T6556 | Linia jutra w rytuale liczy dzień przez `useDay`, tak jak „Dziś”, a przy nieczytelnym jutrze nie pokazuje żadnych liczb. |
| T6557 | Typ dnia, który się nie zaczął, zapisuje jedna funkcja `setDayType`, a typ zgodny z dniem tygodnia oznacza brak wpisu. |
| T6558 | `setDayWake` daje „Cofnij” przy każdej zmianie pobudki i umie nazwać dzień („jutro”). |
| T6559 | Enter w polu pobudki jutra oddaje fokus karcie, żeby Ctrl+Enter dalej zamykał dzień. |
| T6560 | `asked.lateWake = 'now'` (`LATE_WAKE_NOW`) oznacza poranek przesunięty przyciskiem; karta wtedy nie pyta, a przycisk nie przesuwa drugi raz. |
| T6561 | Wynik na pasku to linia `wokeNow:<dzień>` w `CHANGE_LINE`, w jednym wierszu z innymi zmianami, przez 15 min. |
| T6562 | Na telefonie przycisk stoi w osobnym wierszu pod typem, pobudką i „+ Blok”, z zasięgiem 44 px i 1 px odstępu od karty niżej. |
| T6563 | RULES_VERSION bez zmian, bo wyniki dla starych logów się nie zmieniają. |
| T6564 | „ruszała go tylko aplikacja” ocenia `appCourse` (każde zdarzenie przebiegu ma regułę aplikacji spoza Twoich odpowiedzi), a `courseBack` cofa cały przebieg; `untouched` zostaje dla D1082. |
| T6565 | „Cofnij” obejmuje też cofnięcia tych samych startów zapisane przez drugie urządzenie (`takenElsewhere`). |
| T6566 | Przywrócony, jeszcze biegnący blok staje w tle za tym, co zaczęło się od tamtej pory, a po swoim planowanym końcu jest wstrzymany (`behindSince`). |
| T6567 | Po „Wstałem teraz” elastyczny blok o przespanej godzinie nie zaczyna się sam wstecz (`DayContext.sleptFrom`, `sleptThrough` w `awayStarts` i `selfStartLists`). |
| T6568 | Samoczynne starty elastycznych bloków po pierwszym stałym, sprzed nowej pobudki, też wracają do planu, bez zmiany godziny, a wynik i podpowiedź to mówią. |
| T6570 | Zapis odpowiedzi poranka z karty liczy każdy plik osobno, jak pasek: co weszło, ma „Cofnij” także wtedy, gdy sąsiedni plik się nie zapisał; zatwierdzenie czeka. |
| T6571 | `detectLateWake` pomija bloki odwołane i zaparkowane, bo `lateWakeChange` ich nie rusza – karta i „Zastosuj” mówią to samo. |
| T6572 | Pozycje D1132–D1138 „do przejrzenia” bez odpowiedzi do startu paczki 1.72.0 → „zostawione 24.12.2026”; D1091 czeka na jawną odpowiedź. |
| T6573 | Telefon: „Wstałem teraz” wchodzi do wiersza typu, pobudki i „+ Blok” na miejsce słowa „pobudka” (pole ma nadal swoją nazwę dla czytnika), bo osobny wiersz zabierał osi ok. godziny (strażnik `dzis-miejsce.spec.ts`: 6,77 zamiast 7,79 h; po poprawce 7,77 h). |
| T6580 | Jeden sędzia przeszłości (`engine/pastFix.ts`) dla osi, kolumn, panelu, telefonu i rytuału; proces główny sądzi jeszcze raz na dniu z chwili kliknięcia. |
| T6581 | Poprawki piszą tylko znane zdarzenia (`block.fix`, `undo` z powodem `past`, `block.end`, „odbył się”), nowe jest opcjonalne `past: true` w `block.start`; o blokach dopisanych wstecz mówi T6667 (RULES_VERSION 33). |
| T6582 | Plik dnia i zdarzenia idą jednym krokiem (`DataFolder.pastChange`, wzór `wokeNow`), „Cofnij” oddaje całość albo nic, stała odmowa to `clickGone`, a linia znika dopiero po udanym cofnięciu. |
| T6583 | „Cofnij” odmawia tylko po Twoim późniejszym działaniu na bloku; zdarzenia aplikacji (`autoRule`) i ocena nie przeszkadzają. |
| T6584 | Przy pauzach początek stoi najpóźniej przed pierwszą, koniec jest dowolny, a koniec przed ostatnią pauzą usuwa późniejsze przebiegi (`END_AT_RULE`). |
| T6585 | Koniec zapisany przez aplikację jest cofany i podawany przez Ciebie (D190), a rytuał używa tej samej reguły (`pastEndDrafts`). |
| T6586 | Blok w tle i blok grupy poprawia się osobno; biegnący, zapauzowany, zaparkowany przed startem i odwołany nie mają krawędzi przeszłości. |
| T6587 | Dzień zamknięty i zamrożony poprawia się jak w rytuale, a ocena zostaje. |
| T6588 | Godziny od 04:00 do „teraz” (dzień miniony do 04:00 następnego), co 5 min, najkrócej 5 min. |
| T6589 | Nakładanie jest tylko mówione, nigdy blokowane (D72). |
| T6590 | Sesja ma tylko dolny uchwyt i stały początek, niezaczęta żadnego (D192). |
| T6591 | Zmiana godzin bloku bez wiadomości zapisuje, że się odbył w podanych godzinach; przeciąganie za ciało zostaje jak dotąd (D706). |
| T6592 | Blok dopisany wstecz jest odbyty od razu, bez wymiany i rozsuwania, jego godziny planu idą za poprawką i nie jest próbką trafności. |
| T6593 | Luka od 15 min tylko między kafelkami minionych godzin i w dniu z zaczętym blokiem; prośba, „Odcinam się” i „Wolne” ją wypełniają; pasek, panel ikony i powiadomienia nie pytają. |
| T6594 | „Wolne” to odpowiedź w logu (`gap:<od>-<do>` = `free`), nie blok. |
| T6595 | Gotowe odpowiedzi to trzy najczęściej kończone podkategorie spoza pracy z 90 dni, dopełnione kolejnością drzewa; karta trzyma te, z którymi się otworzyła. |
| T6596 | Kolumny mają własny gest (`useWeekEdges`), klik po puszczeniu albo Esc nie otwiera dnia, klik osi w luce otwiera kartę, a przeciągnięcie daje nowy blok. |
| T6597 | Na telefonie pierwsze dotknięcie zaznacza (uchwyty 44 pt, pasek), drugie otwiera arkusz, bez zmiany nazwy w miejscu. |
| T6598 | Krawędzie i luki kolumn liczą się tylko tam, gdzie rysują się kafelki, nigdy dla dnia przyszłego. |
| T6599 | Karta luki nigdy nie jest ukryta na czas pomiaru, a fokus staje na pierwszej odpowiedzi. |
| T6600 | Przewinięcie zamyka kartę tylko, gdy przesunęło miejsce o co najmniej 2 px. |
| T6601 | „Usuń” bloku dopisanego wstecz to `PastAct remove` – wpis pliku, przebieg i własne załączniki jednym krokiem, „Cofnij” całość albo nic; blok, który naprawdę biegł, zostaje przy D336. |
| T6602 | „Skończył się o …” z godziną, którą zapisała aplikacja, też jest odpowiedzią, a wiersze rytuału `away` i `shutdown` liczą koniec regułą krawędzi (`endedAtDrafts`); pytanie po powrocie zostaje przy swoich zdarzeniach, bo tylko je zna jego „Cofnij” (D1126). |
| T6603 | `DurationHistory.done` liczy skończone bloki, także dopisane wstecz i skończone przez aplikację, osobno od próbek czasu; uczą się z niego tylko odpowiedzi luki. |
| T6604 | Pamięć okna o dopisanym bloku trwa do odczytu dnia z jego przebiegiem (`pastAddsSeen`), a blok na liście „Zaparkowane” ma koniec najwcześniej po ostatnim wznowieniu (`parkedRun`). |
| T6605 | Reszta dnia z przeciągnięcia (Shift, przycisk) liczy się tylko przez shiftedRestDay; engine/dragRest.ts dodaje podgląd, warunek i liczbę bloków, bez własnej reguły układania. |
| T6606 | „Resztę też” cofa w pamięci zapis przeciągnięcia (beforeDrag), liczy resztę na dniu sprzed niego i pisze jedną edycję na dzień; przy kilku dniach wszystkie albo żaden (stale daje „Plan zmienił się…”). |
| T6607 | AlsoAction { label, run } to drugi przycisk dymku i linii; dymek albo linia znika i schodzi ze stosu (mergedUndo) dopiero po zapisie, przy odmowie zostaje. |
| T6608 | Trzymany blok, który reguła reszty zostawia, a przeciągnięcie rusza (dojazd, zajęcia), dokłada parametr dragged w shiftedRestDay (withDragged). |
| T6609 | UseFreshLine przypina nową linię pod nagłówkiem „Dziś” i kolumn na UNDO_MS (10 s); z dwóch linii „Tygodnia” przypina się tylko nowsza. |
| T6610 | Shift liczy się z ostatniego zdarzenia; keydown i keyup ponawiają ruch w tym samym miejscu, a z Shiftem nie ma celu zamiany ani „równolegle”. |
| T6611 | Przycisk istnieje tylko, gdy restBeside znajdzie blok, który ruszy się co najmniej o minutę, w obrębie dnia; nie po „równolegle”, zamianie, kopii ani dla bloku zaczętego. |
| T6612 | Na telefonie tekst dymku z drugim przyciskiem ma własny wiersz, a linia zawija przyciski z gap-y-3.5, żeby pola dotyku 44 px nie nachodziły na siebie; odstęp między przyciskami należy do pierwszego, więc zawinięte „Cofnij” nie jest wcięte. |
| T6613 | MoveWeekBlock dostaje shownMin (minuta kafla przed ruchem), bo „±N” liczy się od miejsca na osi, a nie z planu. |
| T6614 | DayMenu to jedyna lista pozycji dnia; pozycje mają klucze, a widok daje tylko przedrostek identyfikatora. |
| T6615 | UseDayMenu trzyma działania i okna menu dnia raz; widok podaje miejsce, a Kalendarz własny zapis kilku dni (many). |
| T6616 | Identyfikatory pozycji „⋯” sprzed D1118 (day-copy, day-save-template, day-save-routine, day-add-type) zostają, nowe mają day-menu-*. |
| T6617 | Menu samego dzisiejszego dnia czyta dzień policzony (readDay), bo typ mógł się zmienić w trakcie; pozostałe dni czytają tylko pliki. |
| T6618 | „Skopiuj na jutro” pyta, gdy arrangedWords znajdzie w jutrze własne bloki, inny własny typ albo inną własną pobudkę. |
| T6619 | Nieczytelny plik jutra nie znaczy „pusto”: kopia nic nie zapisuje i mówi dlaczego. |
| T6620 | Przytrzymanie nagłówka dnia na telefonie to usePressGesture z onHold zwracającym false (menu przy puszczeniu, dotknięcie zostaje dotknięciem). |
| T6621 | RestShifted.by mówi, o ile naprawdę idzie każdy blok reszty; podpowiedź i przycisk biorą minuty stąd, a zapis dalej dostaje minuty wskaźnika. |
| T6622 | Oba przyciski linii „Tygodnia” idą przez pressWeekPush ze znacznikiem going (przyciski i Ctrl+Z wyłączone, linia nie kończy się w trakcie); po „Rozsuń” linia traci act, also i lies i mówi tekst within. |
| T6623 | „Tydzień” sprawdza resztę (restBeside) z modułem energii, jak kliknięcie, żeby bloki sprzed „teraz” stały tam, gdzie ich kafle (D642). |
| T6625 | RULES_VERSION 33 – starsza wersja nie zna pól z datą i założyłaby dzień z odwołanym blokiem albo o dawnej godzinie, więc ustępuje prowadzenia. |
| T6626 | Blok wersji szablonu dostaje addytywne pola placeFrom (miejsce do daty), since (od kiedy jest) i until (od kiedy go nie ma), w tej samej wersji szablonu jak costsFrom i durationFrom. |
| T6627 | Dzień czyta wersję szablonu przez jedno miejsce (templateBlockFor / templateBlocksOn), które daje koszt, długość, godzinę i obecność bloku w danej dacie. |
| T6628 | Godzina trafia do szablonu bez przesunięcia pobudki dnia (jak D617), a późniejsza wersja szablonu zmienia się tylko tam, gdzie blok stał jak dotąd. |
| T6629 | Identyfikator nowego bloku w szablonie jest wyliczany z szablonu i bloku dnia, więc dwa urządzenia piszą ten sam blok bez pytania, a drugi klik nic nie dodaje. |
| T6630 | Odwołanie na stałe to jedna edycja, której właścicielem jest szablon; pliki dni i załączniki idą z nią albo wcale, tak samo przy „Cofnij”. |
| T6631 | Zmienioną godzinę rozpoznaje silnik (movedOfTemplate, potem hourChanged w widokach wielodniowych), porównując plik dnia z migawką po przesunięciu pobudki. |
| T6632 | Bloki ustawione „po” i reszta grupy równoległej, które za blokiem nie idą, zostają w szablonie ze swoją godziną, a dymek podaje ich liczbę (jak D708 p. 3). |
| T6633 | Menu pod prawym przyciskiem ma najwyżej 380 px i zawija długie nazwy, a wiersz arkusza menu na telefonie dostał 4 px odstępu u góry i u dołu. |
| T6634 | Przy zapisie godziny na stałe o tym, co dzień zostawił, mówi tylko wersja szablonu tego dnia; blok „po”, którego dzień nie ma albo który jest dopiero w późniejszej wersji, idzie w szablonie dalej za przesuniętym. |
| T6635 | Odwołanie na stałe czyta pliki dni od swojej daty i w tej samej edycji (co trafia do pliku dnia – T6679) daje godzinę blokom stojącym po odwołanym albo obok niego (dziś także zaczętym i zaparkowanym); gdy folderu albo dnia nie da się odczytać, nic nie zapisuje i podaje powód. |
| T6636 | DayContext.movedBlocks zawiera tylko bloki, których godziny szablon jeszcze nie ma, więc „Dziś”, widoki wielodniowe i miesiąc proponują zapis godziny według jednej reguły. |
| T6640 | Minuty nakładania liczą się od zaplanowanej godziny następnego bloku także po jej minięciu – od pierwszego startu trwającego, więc również gdy minęła w czasie pauzy, prośby albo innego bloku – a blok trwający po swoim końcu nachodzi do teraz (od 5 min); kafelek z planu, który już się skończył, odpada tylko wtedy, gdy trwający nigdy na nim nie biegł; jedna reguła `overrunOn` dla „Dziś” i wszystkich pasków. |
| T6641 | Przycisk tej linii (w „Dziś” i na pasku) przesuwa resztę od godzin z planu (`late`), więc przerwy z planu zostają; reszta zaczyna się od godziny X z planu, a każdy blok liczy się po wcześniejszym z miejsc: na osi albo w planie; menu „Przesuń resztę dnia o…” bez zmian. |
| T6642 | Przesunięcie z paska i jego „Cofnij” to jeden krok zapisu (`DataFolder.shiftRest` / `undoShiftRest`), oceniany po bloku i jego godzinie z linii, więc drugie urządzenie nie przesuwa reszty drugi raz. |
| T6643 | Linia stoi za pytaniami dnia, a przed rutynami i zadaniami; w wierszu telefonu należy do linii stojących godzinami, a liczba minut idzie w `BarAction.value`. |
| T6644 | Skróty paska to `MachinePrefs.barKeys` w config.json tego komputera (trzy pola, null na start, zmiana addytywna); kombinacja AltGr z polskim znakiem jest odrzucana także przy czytaniu pliku. |
| T6645 | `BarKeys` rejestruje w kolejności: pasek oddaje, „Do Skrzynki” bierze, pasek bierze; stany on / off / taken / own, zajęty skrót ponawiany co 60 s. |
| T6646 | Powtórki przytrzymanego skrótu są odrzucane przez 1100 ms od naciśnięcia i 550 ms od ostatniej powtórki, żeby jedno przytrzymanie nie skończyło bloku i nie zaczęło następnego. |
| T6647 | Który przycisk klika skrót, liczy czysta funkcja `barKeyClick` w src/shared z samego widoku paska; jej zgodność z jedynym przyciskiem telefonu (`phoneMain`) pilnuje test. |
| T6648 | Klik ze skrótu idzie zwykłą drogą paska, ale nie liczy się jako zobaczenie pytań; jego linia stoi 30 s, a „Zaczęto”, „Wznowiono” i koniec prośby mają na komputerze linię z „Cofnij” tylko po skrócie. |
| T6649 | Gdy paska pulpitu nie ma na ekranie, wynik skrótu mówi dymek ikony (`keySaid`, `iconTip`), skrócony tak, żeby zmieściły się słowa o „Cofnij”. |
| T6656 | Odwołanie i przesunięcie na stałe ocenia się w każdym okresie wersji od daty zmiany (cięcia na since, until, krokach miejsca i długości), więc blok idący za odwołanym dopiero od późniejszej daty dostaje od niej godzinę; dymek liczy blok raz, także Twój zapisany w szablonie pod innym id. |
| T6657 | Godzina zapisana innemu blokowi na stałe od późniejszej daty zostaje; zmieniają się tylko okresy, w których szedł za ruszonym blokiem albo stał obok niego. |
| T6658 | „po bloku” i „obok” zapisują się tylko w okresach, w których nie zamykają koła i w których tamten blok jest; w pozostałych blok ma godzinę. |
| T6659 | Przycisk „Przesuń resztę o N min” z linii „Nachodzi na…” (late) nigdy nie cofa startu ani nie rusza bloku trwającego z przodu, z całą jego grupą równoległą; trwające w tle – jak w D1082. |
| T6660 | Dzień, którego plik trzyma kopię bloku szablonu (zmieniony ręcznie, także odwołany potem w tym dniu) albo ma go przełożonego na inny dzień, zachowuje jego załączniki przy każdym usunięciu bloku z szablonu; dzień nieczytelny też (templateActions.daysSaid zastępuje makesDays z T1407), a załączniki dnia, z którego blok schodzi, idą z nim. |
| T6661 | „Zmieni N bloków od dziś” i „Przelicz koszty ×N” biorą blok szablonu tylko w okresach, w których ma choć jeden dzień. |
| T6662 | Sesje wersji dla konkretnego dnia czyta się z datą (sessionEntries(v, data)) – blok odwołany na stałe albo jeszcze niedołożony nie jest tego dnia sesją; bez daty tylko pytania o całą wersję. |
| T6663 | „Dołóż” w „Zapisz jako szablon” kotwiczy tylko do bloku i sesji, które wersja ma we wszystkich swoich dniach; inaczej godzina z planu. |
| T6664 | Dzień następny zmieniony ręcznie (bloki, odwołane, przeniesione, pobudka, odpowiedź o sesji, którą ma wersja szablonu albo po której stoi jej blok – `changedByHand`) ma po „Zapisz godzinę…”, „Zapisz blok…” i „Odwołaj na stałe…” poza zmienianym blokiem ten sam plan: każdy inny blok jest dokładnie wtedy, gdy był, o tej samej godzinie (z przesuniętym idzie tylko ten, który w tym dniu dalej jest „po” nim albo obok, godzina najwyżej 3:59, a gdy nic nie pasuje w całości, rusza się wystąpienie serii, nie blok); `placesOn` sprawdza to planem z prawdziwego silnika (`dayMaker`) przed i po, a dzień z samym rodzajem dnia w pliku jest jak dzień bez pliku; zastępuje `releasedOn`, `withDayFile` i `dayWithOwn`. |
| T6665 | Rejestr T doszedł do 180 KB z limitu 200 KB `check-context` – wiersze T5650–T6249 przeniesione bez zmian do `docs/decyzje-techniczne-T5650-T6249.md` (jak T4899, T5729); tu od T6250. |
| T6666 | Pozycje D1139–D1148 „do przejrzenia” bez odpowiedzi do startu paczki 1.73.0 → „zostawione 25.12.2026”; D1091 czeka na jawną odpowiedź. |
| T6667 | Czym był blok dopisany wstecz (podkategoria, wariant, koszt, nazwa, sprawa, rutyna, prośby, tło, „Rodzaj”, „Nie licz do energii”, kończenie się samo), mówi przy czytaniu jego wpis w planie dnia (addedAsPlanned, a tło – sam foldFacts z behindIn, zanim prośby potną przebiegi), więc zmiana pola nic nie pisze do logu; gdy inna droga niż „Usuń” wyjmie wpis z planu i zostawi przebieg, DataFolder.keepAdded pisze bierne zdarzenie block.told z ostatnim wpisem, które nie jest startem (samo niczego nie zaczyna, starsza wersja je pomija), a dzień zamrożony liczy je także po zamrożeniu (RULES_VERSION 33). |
| T6668 | „Cofnij” zmiany „Coś innego” działa także po usunięciu dopisanego bloku (też na innym urządzeniu): oddaje blok pierwotny z przebiegiem, a dopisany nie wraca; „już cofnięte” dopiero, gdy nic z tej zmiany nie zostało. |
| T6669 | Kiedy był blok dopisany wstecz, mówi tylko log: krawędź oraz godziny i długość w panelu (pastChange hours) i rytuał „Skończył się o …” (block.fix); okno wysyła tylko zmienioną stronę (HoursAsk: początek, koniec – także „Godzina końca” przez BlockEditor.onEnd – albo długość), a resztę hoursChange bierze z przebiegu w chwili zapisu; planned.durationMin jest długością przebiegu, a blok przecięty prośbą wpisaną po fakcie dalej jest dopisany. |
| T6672 | „Cofnij” zmiany minionych godzin oddaje dokładnie te zdarzenia i te pola pliku, które zmieniła ta zmiana, i nigdy nie pisze przebiegu z wpisu na nowo; block.told zapisany przez aplikację nie jest Twoją zmianą i nie odmawia żadnego „Cofnij”, także kliknięcia paska. |
| T6675 | Kroki miejsca bloku łączy `sameStep`, w którym liczy się też godzina bloku stojącego „obok” – dzień bez pierwszego bloku grupy ma godzinę ze swojego okresu. |
| T6676 | Blok, którego dzień następny nie ma razem z odwołanym, dostaje na ten dzień „po” bloku albo sesji, na którą w tym dniu czeka (najpierw bloki, które szablon dalej ma, także według pliku dnia, a odwołany na końcu; w pliku dnia – z wersji szablonu, `dayAnchorOf`, i nie wtedy, gdy plik ma własną kopię odwołanego), więc wraca po oddaniu dniu tamtego bloku; „Szablony” mówią o nim „po bloku, którego szablon już nie ma” i podają, od kiedy blok jest, gdy dzień próbki go nie ma (najpóźniej pierwszy dzień następnej wersji), a kopia szablonu zachowuje takie miejsce. |
| T6677 | Zmieniany blok ma w dniu zmienionym ręcznie miejsce docelowe – także w późniejszej wersji szablonu, gdy inne miejsce niż w pozostałych dniach tej samej wersji mają tam tylko dni zmienione ręcznie (`usualPlace`, ta sama definicja `changedByHand` co w `placesOn`) – a godzinę, gdy dzień traciłby przez miejsce docelowe jego albo inny blok, i żadne wybrane miejsce nie zamyka koła, także z blokiem z pliku dnia i z blokami, których szablon od późniejszej daty chwilowo nie ma. |
| T6678 | Pliki dni następnych czyta każdy zapis na stałe, a dzień nieczytelny zatrzymuje go tylko, gdy blok staje „po” / „obok” innego albo ruszają się inne bloki – inaczej ten dzień jest pominięty. |
| T6679 | Odwołanie na stałe zmienia plik dnia następnego tylko, gdy trzyma on blok „po” odwołanym albo obok, a jego samego dzień nie ma (blok nieobecny razem z odwołanym idzie wtedy „po” bloku albo sesji, na którą odwołany czekał, chyba że plik ma własną kopię odwołanego), bloków szablonu do pliku nie kopiuje, a „Cofnij” oddaje blok razem z odstępem od pierwszego z grupy. |
| T6680 | „Zapisz jako szablon…” i „Zapisz jako rutynę…” dają blokowi godzinę najwyżej 3:59 (`PLAN_MAX`): późniejszej odczyt szablonu nie przyjmuje i blok znikał (blok „po” niezabieranym, który kończy się po 4:00; błąd sprzed paczki). |
| T6693 | Czy od cofanego końca coś się zaczęło, mówi jedno begunSince (undoFinishAt, undoRemove, undoStepsFinish, clickUndoEvents, groupLogUndo): naprawdę kliknięty start stoi na drodze zawsze według swojego block.start w logu, a to, co tylko mówi, co było (how plan bez autoRule, koniec poprawiony albo podany od nowa, prośba mode after) – dopiero gdy samo doprowadza blok na pierwszym planie za minutę, od której blok biegłby dalej, nigdy w tle ani dla bloku, który sięgał za nią już w chwili tego końca; undoFinishAt cofa tylko koniec ze swojego kliknięcia (fin). |
| T6694 | Koszt rutyny bloku dopisanego wstecz ma jedno miejsce – addytywne pole chosenRoutineCosts wpisu (koszt według rutyny, D512; od dopisania, {} – jeszcze nic), które routineCostNoted uzupełnia przy składaniu zmiany z kosztów znanych już aplikacji, bez czytania plików i bez udziału kolejki; wpis z kosztem tej rutyny nie dostaje drugiego, dwa urządzenia – późniejszy zapis bez pytania, a pole nie przechodzi do kopii ani szablonu. |
| T6695 | E2E telefonu: dotknięcie przy „Rozmiarze tekstu” 115 albo 130 % idzie przez `press` (`tests/e2e-mobile/touch.ts`). WebKit z Playwrighta wysyła dotyk bez skali strony, więc trafia on obok małego przycisku; tam test klika w ten sam element. Prawdziwy iPhone podaje stronie jej własne współrzędne. Testy, które powiększają ekran po starcie, mają rozmiar od razu w kontekście (`test.use`, jak T6343). |
| T6696 | Testy poranka (`tests/web/morningFolder.ts`) czytają zdarzenia także z dziennika tego komputera, nie tylko z logu w folderze: dziennik ma zdarzenie od razu, a log dopisuje się w tle, więc na wolnym dysku „Cofnij” widać w nim później. Odtworzone opóźnieniem zapisu o 400 ms. |
| T6700 | Obie podpowiedzi liczy jeden czysty moduł shared/similar.ts, a pliki czyta tylko wywołujący. |
| T6701 | Indeks dawnych bloków to same pliki dni z ostatnich 365 dni i przyszłych (bez logów i silnika, przez recordView), czytane przy otwarciu pola przez IPC pastBlocks, a sprawy przez pastTasks albo useData().requests. |
| T6702 | Zwykła długość to najczęstsza długość zaplanowana, a przy równej liczbie ostatnia. |
| T6703 | Sprawa jest podobna od miary Dice 0,5 na słowach co najmniej trzyliterowych, z tolerancją odmiany i niedokończonego ostatniego słowa; spośród najbliższych wygrywa para podkategorii i szacunku najczęstsza, potem ostatnia. |
| T6704 | Przyjęta podpowiedź idzie osobnym parametrem obok tytułu (createTask z like, quickAdd(title, like)), a nie jako słowa dopisane do tytułu. |
| T6705 | Pole paska przekazuje ją akcją widgetu quickLike tuż przed quickAdd, a każda inna akcja ją zapomina. |
| T6706 | TextField dostał onType, onKey, handle i combo, a handle.drop sprawia, że wpisane litery nie zapisują się przy opuszczeniu pola. |
| T6707 | Lista bloków to listbox z tabIndex -1 i preventDefault na mousedown, więc kursor zostaje w „Nazwie”, a nic nie jest zaznaczone samo. |
| T6708 | Na telefonie w „Gęstej” chipy i podpowiedź sprawy mają po 7 px zapasu nad i pod (pole dotyku 44), lista jest shrink-0, a przyjęta podpowiedź ma wysokość oferty (30 px), żeby arkusz nie skakał. |
| T6709 | „Dodany ręcznie” poznaje się w pliku dnia po origin „user”, braku sourceId i losowym id: blok przeniesiony zachowuje sourceId i id policzone z danych (isDerivedId, 22 znaki). |
| T6710 | Blok, który aplikacja sama zapisuje bez id liczonego z danych (regeneracja z propozycji, z wariantu, kopia dnia), dostaje madeId(), czyli losowe id w kształcie derivedId, więc format danych i RULES_VERSION zostają bez zmian. |
| T6711 | Po wyborze podpowiedzi stan taken trwa do następnej litery, a długość dana przez poprzednią podpowiedź (given) liczy się jak domyślna (takesLength). |
| T6712 | UseTaskLike.onKey dostaje od pola informację, czy podpowiedź jest teraz rysowana, i tylko wtedy przechwytuje Tab. |
| T6713 | Okno „Do Skrzynki” zostaje przy 440 × 92, podpowiedź stoi w wierszu nazwy okna, a w pozostałych polach w wierszu z zawijaniem obok podglądu słów, który nigdy nie jest ucinany. |
| T6730 | Prośbę z pola czyta jeden czysty moduł shared/quickRequest.ts (quickEntry), ten sam dla linii pod polem i dla hub.quickDraft. |
| T6731 | Osoba to najdłuższa nazwa, od której zaczyna się tekst z następującym dwukropkiem – najpierw zgodność dokładna, potem bez wielkości liter i polskich znaków; prośba czyta słowa z pustą listą podkategorii. |
| T6732 | Stanem pola poza tekstem jest tylko flaga asRequest („+ Prośba do kolejki” albo „bez osoby”); wybór osoby to imię wpisane do pola, a przyciski w obu polach liczy pickPerson. |
| T6733 | Flaga idzie trzecim parametrem quickAdd i drugim quickAddMany, a z paska akcją widgetu quickAsRequest tuż przed quickAdd (wzorzec quickLike, bo argument akcji ma limit 200 znaków). |
| T6734 | Prośba zapisana z pola ma zawsze batch, więc „Cofnij” to istniejące quickUndo (okienko: afterSave(r, 'list'), pasek: linia quickListSaid, telefon: quickAddedToast). |
| T6735 | Osoby dla pól daje osobny kanał danych quickPeople (lista i stan modułu „Prośby”), czytany razem z podkategoriami. |
| T6736 | Okienko „Do Skrzynki” zachowuje QUICK_SIZE jako bazę i rośnie o zmierzony rząd przycisków przez quickGrow, najwyżej o 160. |
| T6737 | Pasek pulpitu otwiera okienko jako prośbę przez osobną zależność quickAsRequest i flagę w onQuickShown, więc openQuick i jego kontrola w check-code zostają bez zmian. |
| T6738 | Linia prośby z pola paska ma przez CLICK_UNDO_MS identyfikator clickUndo:request:<batch> (miejsce, said i wiersz telefonu jak odpowiedź kliknięcia), a potem quick:<batch> za liniami dnia; wklejona lista zostaje bez zmian. |
| T6739 | W „Odcinam się” widok niesie tylko tę jedną linię, a phoneRow pokazuje tam wyniki, nigdy pytania; bez policzonego dnia silnik daje notkę zamiast linii. |
| T6740 | Flaga prośby żyje razem z tekstem: okienko gasi ją dopiero w onQuickShown(false) przy pustym polu albo nietkniętym szkicu, telefon trzyma ją w usePhoneTab.quickAsRequest obok quickText. |
| T6745 | Menu jednej i wielu spraw buduje jedna czysta funkcja casesMenu (identyfikatory case-menu-* pod „…” i w macierzy, cases-menu-* pod prawym przyciskiem), rowMenu.ts ma już tylko wybory, a wiersz strony rejestruje swoje formularze przez registerRow (zamiast guardMove). |
| T6746 | Każda zmiana z menu, także jednej sprawy, idzie zapisem grupowym (priorityStep, dateStep, priorityCases, dateCases); wartość, którą jedna sprawa już ma, nie zapisuje nic; bez zmiany RULES_VERSION. |
| T6747 | Pytanie o niezapisane powtarzanie dostaje kontynuację (ask(run)), więc obejmuje też „Wykonać”, które przenosi sprawę na inną listę. |
| T6748 | CaseMenuButton buduje pozycje menu dopiero przy otwartym menu. |
| T6749 | Wiersz zmiany ustawienia w palecie ma kind 'action' i id „set:…”, wiersz bez zmiany to zwykły 'setting'; miejsce i wybór startowy wyznacza withChanges, a nazwane wprost bloki i sprawy zostają pierwsze. |
| T6750 | „Od dziś” dopisuje zmianę z chwilą i zdejmuje wpis od jutra, gdy nic nie dodaje; jego „Cofnij” dopisuje kontr-wpis tylko wtedy, gdy wartość jest nadal ta z palety. |
| T6751 | Dymek ma opcjonalny drugi przycisk (also) przed „Cofnij”, setModule zwraca, czy zapisano, a useShellChanges odświeża na stronie Ustawień autostart i instalację w nocy. |
| T6752 | Własne słowa przełącznika w palecie mogą zastępować „włącz” / „wyłącz” (words.only) – tak ma „Na nagraniach ekranu”, bo tam te słowa znaczyłyby odwrotność; „pokaż” / „ukryj” należą też do „Paska pulpitu” (BAR_KEY). |
| T6753 | „Cofnij” paska, który przed zmianą chował tylko „×”, to osobne polecenie barAction('hideAgain') z regułą barHiddenAgain (tylko okno główne, chowa jak „×”, ustawienie zostaje włączone); barFromPanel bez zmian. |
| T6754 | Zapisy ustawień z palety liczą dziś przez todayNow() z plannedWithdraw (późniejszy z dnia widoku i dnia logicznego zegara), tak jak „Wycofaj”. |
| T6755 | „Od dziś” zdejmuje ze stosu cofania zmianę „od jutra” (dropChange w undoStack), bo jego „Cofnij” cofa obie. |
| T6756 | „Cofnij” po „Od dziś” czyta typ dnia w turze zapisu rd.json (trySaveWith) i używa go w migawce; dzień nieczytelny – nic nie zapisane, czerwony dymek z „Cofnij” i UNDO_KEPT. |
| T6757 | Wiersz z powodem zastępuje zwykły wynik tego samego pola przed podziałem na wiersze (withoutReasoned), więc piątka grupy i „jeszcze N” liczą się bez niego. |
| T6770 | „Do Skrzynki” na komputerze: Enter w pustym polu, pod którym stoi linia z „Cofnij” (prośba, wklejona lista), nic nie robi – drugi Enter ani przytrzymany klawisz nie zabiera „Cofnij”. |
| T6771 | Lista podpowiedzi nowego bloku stoi do puszczenia myszy (`held` w `useBlockSuggest`), bo wyjście z „Nazwy” chowało ją między wciśnięciem a puszczeniem i kliknięcie „Więcej” albo „Anuluj” nie trafiało; wciśnięty `<select>` chowa ją od razu, bo otwiera swoją listę w miejscu. |
| T6772 | Pozycje D1149–D1157 „do przejrzenia” bez odpowiedzi do startu paczki 1.74.0 → „zostawione 25.12.2026”; D1091 czeka na jawną odpowiedź. |
| T6773 | `tests/fs/bar-morning.test.ts` też czyta zdarzenia z dziennika komputera (jak T6696): przy wolnym dysku granica dnia była w dzienniku, a w logu folderu jeszcze nie. |
| T6774 | Testy poranka klikają dopiero włączony przycisk, a „Cofnij” kończy się, gdy karta jest wolna (`click`, `undoLast` w `tests/web/morningFolder.ts`): do czasu odczytu dnia karta pokazuje listę z kliknięcia i „Zatwierdź” jest wyłączone, więc na wolnej maszynie test klikał je na próżno. Odtworzone opóźnieniem odczytu dnia o 700 ms. |
| T6775 | E2E telefonu mierzy pole dotyku po wjeździe arkusza (`still` w `tests/e2e-mobile/touch.ts`): w trakcie 160 ms animacji WebKit trafia w to, co stoi pod palcem chwilę później niż podane położenie. `missedTouch` mówi, co zajęło punkt. |
| T6780 | Przycisk arkusza „Dodaj” i słowo w tytule to jedno ustawienie – setQuickWord (shared/quickDates.ts) zdejmuje wszystkie końcowe słowa tego rodzaju i dopisuje słowo przycisku, a podświetlenie czyta te same słowa co zapis (quickEntry). |
| T6781 | Godzinę „Na oś” liczy okno regułą „Zaplanuj…” (caseFreeStart), a przy zapisie jeszcze raz (freeStartNow) i przekazuje do huba jako extra.at; „Wykonać” rekordu bierze się nadal tylko ze słów. |
| T6782 | RdApi.quickAdd dostał czwarty, addytywny parametr QuickExtra { priority, at }; host telefonu sprawdza go przez quickExtraFrom, IPC komputera i format danych bez zmian. |
| T6783 | Po dotknięciu przycisku kursor stoi w tytule przed słowami, bo tekst dopisany za słowem zamieniłby słowa w zwykły tytuł. |
| T6784 | Arkusz nie jest wyższy niż ekran nad klawiaturą, treść ma stałą najmniejszą wysokość (pierwsza litera nie przesuwa pola), przyciski zapisu są przyklejone u dołu, a wewnętrzna ramka okienka na telefonie zniknęła. |
| T6785 | „+ Blok” z arkusza zamyka arkusz i po klatce wykonuje komendę „newBlock” w „Dziś” (openPick), tę samą co w „Szukaj”. |
| T6786 | „Prośba teraz” wysyła te same akcje co „Zrobione teraz” paska: request „now\|id\|”, a „inna…” otwiera „Sprawy” (w ciszy i „Odcinam się” – „now\|\|”). |
| T6787 | SetQuickWord przyjmuje i oddaje położenie kursora: spacja stojąca przed kursorem zostaje w polu („Kupić @jutro”; parser i zapis ją przycinają), a godzina wraca do tytułu jako „HH:MM”, nigdy z „+1” (zastępuje quickHeadLength). |
| T6788 | Dotknięcie „15 min” / „30 min” podświetlonego przez przyjętą podpowiedź zdejmuje z niej sam czas (useTaskLike.dropLength); gdy nic innego w niej nie ma, podpowiedź stoi od nowa jako nieprzyjęta. |
| T6789 | „Na oś” wyłącza ta sama reguła, którą stosuje zapis (notPlacedBefore), a powód w podglądzie używa słów NOT_PLACED. |
| T6790 | Najmniejszą wysokość (216 px) ma treść arkusza, nie jego przewijanie, a dolny odstęp należy do wiersza przycisków zapisu – przy wysokiej klawiaturze zapisy zostają nad nią i nic pod nimi nie prześwituje. |
| T6791 | Pozycje D1158–D1165 „do przejrzenia” bez odpowiedzi do startu paczki 1.75.0 → „zostawione 25.12.2026”; D1091 czeka na jawną odpowiedź. |
| T6795 | Link to regulatedday://dodaj?tekst=, a tekstem jest wszystko po „tekst=” (dekodowane wyrozumiale, więc niezakodowane „&”, „#”, „+”, „%” nie są poleceniami), bez znaków sterujących i kierunkowych, najwyżej 200 znaków z linku czytanego do 4000. |
| T6796 | Adres bierze się tylko ze zdarzenia appUrlOpen wbudowanej wtyczki @capacitor/app, nasłuchiwanego w startPhone przed wszystkim, co może czekać albo paść; getLaunchUrl nie jest używane, bo po przeładowaniu oddałoby ten sam adres. |
| T6797 | Link czeka w rd.phone.links (najwyżej 20), zapisany przed zapisem sprawy i zdjęty po udanym; zapis idzie przy fazie „ready”, bez „busy”, z otwartym folderem i aplikacją na ekranie (host.foreground), a ponawia się po zmianie fazy, openedOut i powrocie na pierwszy plan. |
| T6798 | Powtórka systemu to identyczny adres jak poprzedni w ciągu 10 s, dopóki jego sprawa stoi albo czeka (host.linkStands); po „Cofnij”, usunięciu, innym linku albo później te same słowa są nową sprawą. |
| T6799 | Id sprawy z linku jest nadawane przy przyjęciu, a hub.quickAdd ma opcję id: gdy sprawa już jest, nie powstaje druga; RdApi i format danych bez zmian. |
| T6800 | Zapis z linku liczy się jak dotknięcie telefonu (host.touch – obecność w dniu, D822), także gdy adres przyszedł, zanim aplikacja była na ekranie. |
| T6801 | Link z „@” czeka na pierwszy przebieg synchronizacji po starcie i po powrocie (linksAwait), najwyżej LINK_RUN_WAIT_MS = 5 s, bo zapis w starym pliku dnia kończy się kopią -IPHONE- i odmową „Cofnij”; link bez „@” tworzy tylko własny plik i nie czeka. |
| T6802 | Gdy aplikacja schodzi z ekranu w trakcie tego czekania, link zapisuje się przed przejściem w tło (najwyżej LINK_LEAVE_MS = 1 s), bo następny powrót może być za wiele godzin. |
| T6803 | Link pamięta chwilę przyjęcia (at → saidAt w hub.quickAdd): słowa dat i gołe godziny liczą się od niej, a czas utworzenia i sprawdzenie, czy miejsce na osi już minęło – od zapisu. |
| T6804 | Ostatni link jest pamiętany jako skrót SHA-1 adresu, a wylogowanie (signOut, giveUpCopy('signout')) usuwa rd.phone.links razem z kopią w pamięci modułu. |
| T6805 | Niezapisane linki (linksWaiting) wchodzą do liczby zmian w pytaniu o wylogowanie, ale nie do pendingChanges, bo „Inny folder” ich nie traci. |
| T6806 | Arkusz „Teraz”: to, co idzie z tytułem pola (`quickAsRequest`, `quickLike`), jest pomijane w trakcie zapisu tak samo jak sam tytuł – drugi „Enter” nie zostawia flagi dla następnego zadania. |
| T6807 | „Prośba teraz” w arkuszu „Dodaj” zamyka go dopiero po zapisie, a odmowa zostaje w nim z powodem. „Zaczęto: … · Cofnij” mówi dymek tylko wtedy, gdy linii paska nie widać; to „Cofnij” paska (`ToastAction.bar`): żyje tyle co linia i nie wchodzi na stos zmian okna. Inny dymek z „Cofnij” może go zastąpić – cofnięcie stoi wtedy dalej pod linią paska (przegląd, przyjęte). |
| T6810 | Arkusz „Teraz” to osobny `app/PhoneNow.tsx` na wspólnym `Sheet`, otwierany stanem `usePhoneChrome.now` (tylko pamięć); `Bar fold` ma `{ opened, open(kroki?), parallel? }`, a rozwijanie na telefonie (`barOpen`, `bar-phone-close`, `openSteps`) usunięto. |
| T6811 | Jedna reguła, które przyciski stoją (`widget/barRules.ts`), i jedne części (`Bar.tsx` przez `BarInSheet`) dla paska i arkusza; test zgodności porównuje wszystkie kliknięcia w 19 stanach. |
| T6812 | Linia, którą trzyma już wiersz pod linią, w arkuszu się nie powtarza (wyjątek T6827); przy „Dalej?” jego „Dalej” i „Przedłuż” to duże przyciski, a obok pytania stoją tylko pozostałe odpowiedzi. |
| T6813 | Arkusz zamyka się dopiero po wyniku akcji: `WidgetActResult` ma nowe opcjonalne `waits` (koszt czeka na „Potwierdź”), a na telefonie także odmowę z samej notki paska (`sheetHears`); drugi klik dwukliku słyszy odmowę pierwszego, nigdy starszą innego przycisku (`lastClick.noted`). |
| T6814 | Na telefonie każda akcja arkusza zostawia w wierszu linię z „Cofnij” (pauza, start, wznowienie, pierwszy plan, prośba i jej koniec, „wypite”); komputer tych linii nie dostaje, a „Odcinam się” i „Wracam” linii nie mają. |
| T6815 | Akcje niosą blok albo prośbę z ekranu (next, pause, extend, start, requestEnd, finished, park), więc silnik odmawia, gdy z przodu stoi już coś innego. |
| T6816 | Po zmianie przycisków pod palcem treść arkusza przez 400 ms nie bierze dotknięć, a `TapShield` osłania na 400 ms samo miejsce ostatniego dotknięcia po otwarciu i zamknięciu. |
| T6817 | „Enter” pola „Do Skrzynki” nie podlega temu wstrzymaniu, bo nie jest dotknięciem i nie dotyczy bloku. |
| T6818 | „Anuluj” kosztu wraca do przycisków arkusza; zamyka go tylko wtedy, gdy wynik w wierszu jest inny niż przed kliknięciem, którego koszt czeka (`resultBefore`). |
| T6819 | Ptaszki kroków bloku i rutyny nie zamykają arkusza; zamyka go ostatni krok, który kończy blok. |
| T6820 | Panel wariantów otwarty w arkuszu zamyka się razem z nim (akcja `variants\|close`), także gdy był dopiero zamówiony i nie przyszedł jeszcze w widoku (`variantsAsked`); wybrany wariant zamyka go bez dodatkowej akcji. |
| T6821 | `said` mają na telefonie także `moved:variant` wybrany w arkuszu i wklejona lista (`quick:`) – ich wynik stoi 10 s w wierszu. |
| T6822 | Arkusz znika przy przejściu na inny ekran, dzień albo zakładkę, przy braku widoku, przy otwarciu szybkiego wpisu i przy każdym `onNavigate` (powiadomienie, także na ten sam ekran) – naraz stoi jeden arkusz. |
| T6823 | Błąd rysowania zamyka sam arkusz (`WINDOW_GUARDS.now`), a okno działa dalej. |
| T6824 | `Sheet` ma `top` – dół nagłówka telefonu zmierzony przy otwarciu – więc linia i wiersz pod nią zostają na widoku; arkusz zachowuje co najmniej 22 rem, żeby pole mieściło się nad klawiaturą. |
| T6825 | Przyciski arkusza (`SHEET_LOOK`) mają co najmniej 44 px i zawijają słowa zamiast ucinać; w siatce mają mały margines boczny, więc „Skończyłem” nie łamie się przy 320 px i 130 %. |
| T6826 | `water.drink` jest odwracalne, a `lastDrink` pomija cofnięte; wynik silnika dla starych logów się nie zmienia, więc `RULES_VERSION` zostaje. |
| T6827 | Linia raz pokazana w otwartym arkuszu zostaje w nim, póki jest w widoku (`kept`), także gdy przejmie ją wiersz pod linią – ustawiona godzina nie znika spod palca. |
| T6828 | Tekst pola i „prośba” są w `usePhoneChrome` (`quickText`, `quickAsRequest`; tylko pamięć) i przeżywają zamknięcie arkusza (D847); czyści je dopiero udany zapis tego samego tekstu (`nowFieldSaved`). |
| T6829 | Kliknięcie zrobione w „Odcinam się” na telefonie ma `ClickUndo.hidden`: jego linia i `quick:` stoją przy `view.hidden`, linie sprzed niego nie, a po „Wracam” linia z jego środka znika, bo „Cofnij” byłoby odmową. |
| T6830 | `rd.general.features` to mapa siedmiu funkcji, w której chowa tylko jawne `false`; bez zdarzenia w logu i bez RULES_VERSION, bo silnik jej nie czyta. |
| T6831 | `general` w rd.json scala się liść po liściu (`LEAF_MAPS.settings`), więc dwie funkcje schowane na dwóch urządzeniach nie dają pytania o konflikt. |
| T6832 | Schowane „Rutyny” to pełna lista rutyn i osobny znak `away` / `noRoutines` w funkcjach kroków (zamiast wcześniejszego `routines: undefined`), a listę pustą dostają tylko karta, wersja i zapis rutyny. |
| T6833 | „Ocena puli” schowana dochodzi do pasków jako `WidgetView.noAssess`, bo pasek nie zna rd.json. |
| T6834 | `App` rysuje „Dziś”, gdy otwarta strona jest schowana, a `DIGIT_PAGES` zostaje bez zmian, więc pozostałe strony trzymają swoje cyfry. |
| T6835 | Zdania, które mówią o schowanej funkcji obok innych rzeczy, zmienia jedna tabela `AWAY_WORDS` (`withoutAway`). |
| T6836 | Wiersze celów i „Strony B” odpadają w `morningBase`, wspólnym dla karty, paska, Ctrl K i telefonu. |
| T6837 | Świętowanie przedmiotu Pokoju jest pomijane bez oznaczania, więc przychodzi po włączeniu. |
| T6838 | Przycisk „Zapisz na stałe w …” znika przy źródle „rutyna”, bez podstawiania podkategorii, bo koszt nie z niej pochodzi. |
| T6839 | Odhaczenie ostatniego własnego kroku przy schowanych „Rutynach” kończy blok bez `routine.done`. |
| T6840 | Przy schowanych „Rutynach” okienko kosztu mówi „Bez własnego kosztu (…)” i „własny koszt bloku (bez niego …)”, a pasek dostaje `BarCost.noRoutine`. |
| T6841 | Pole listy jest w Ctrl K zawsze, schowane z dopiskiem „ukryte · włączysz w ustawieniach · Moduły”; „pokaż” i „ukryj” działają jak „włącz” i „wyłącz”. |
| T6842 | Historia i pytania o konflikt piszą „używasz: <nazwa>”. |
| T6843 | Schowanie „Rutyn” zmienia tylko widok – zmiana kroków zapisuje pełną listę rutyny z operacją, a kroki rutyny rozpoznaje się po id z rutyny teraz i z wpisu `routineSteps` dnia, który zostaje obok własnej listy. |
| T6844 | Blok serii, która bierze kroki z rutyny i nie ma własnej listy, przy schowanych „Rutynach” nie pyta o zakres – zmiana jest tego dnia (`seriesOnHiddenRoutine` w `blockSteps.ts`). |
| T6845 | `planSourceSaves` ma osobny powód `z ukrytej rutyny`, żeby menu grupowe nie mówiło „bez źródła” o bloku, który źródło ma. |
| T6846 | Przy schowanych „Rutynach” liczby rutyn ze szkicu konfiguratora albo z poprzedniej podpowiedzi przechodzą do nowej podpowiedzi (`hintOf`). |
| T6847 | `setView` w „Sprawach” przy schowanej „Macierzy” niczego nie zapamiętuje. |
| T6848 | „Tydzień”, „Szablony”, panel serii i Ctrl K pokazują własną listę bloku bez kroków rutyny przez `ownSteps`, bo nie mają wpisu dnia. |
| T6849 | Po scaleniu z 1.73.0–1.75.0 schowana funkcja znika też z miejsc, które doszły później: „Zapisz jako rutynę…” w menu dnia (D1118), „Ocena puli” w arkuszu „Teraz” (jedna reguła `barRules().assess`); „Co poprawić” nie czyta tygodnia, gdy „Strona B” jest schowana. |
| T6850 | Pozycje D1166–D1171 „do przejrzenia” bez odpowiedzi do startu paczki 1.76.0 → „zostawione 25.12.2026”; D1091 czeka na jawną odpowiedź. |
| T6860 | Tydzień „Co poprawić” liczy się z istniejących odczytów dnia (`rd.dayData` w oknie, `day` w pasku) jedną wspólną funkcją, bez nowego IPC. |
| T6861 | Dowodem godziny jest start kliknięty albo poprawiony oraz start bloku przesuniętego ręcznie, który się odbył; przesunięcie pobudki jest odejmowane. |
| T6862 | Długość to liczba podpowiedzi „zwykle trwa …” (90 dni), pokazana tylko wtedy, gdy potwierdzają ją bloki tego tygodnia zaczęte przez użytkownika. |
| T6863 | „0 z N dni” wymaga co najmniej 3 zamkniętych albo zamrożonych dni z jakimś zapisem użytkownika i ani jednego użycia bloku, także w dniu niezwykłym i po przeniesieniu na inny dzień. |
| T6864 | Dzień niezwykły (bez obecności, wolny, inny albo zmieniony typ, gorszy dzień, inna pobudka, zamknięty jako „wolne” albo „nie pamiętam”, święto, wyjazd) nie jest miarą nawyku. |
| T6865 | Wszystkie progi stoją w jednej stałej `WEEK_FIX` w `src/shared/engine/weekFixes.ts`. |
| T6866 | Przyjęte poprawki obowiązują od jutra, tymi samymi zmianami szablonu co „Na stałe w szablonie”. |
| T6867 | „Zatwierdź” zostawia wiersz z poprawkami jako czekający; poprawki niepoliczone albo tydzień nieczytelny (`null`) też czekają i nie zamykają listy. |
| T6868 | Obie odpowiedzi zapisują tę samą wartość `asked.sideB = 'seen'`, więc dwa urządzenia nie mają o co pytać. |
| T6869 | Zapis to jedna paczka z zależnościami `after`: szablon po poprzednich, załączniki po swoim szablonie, późniejsze dni po szablonach z usunięciem, odpowiedź po wszystkich; chwile w plikach to 04:00 dnia, nie moment kliknięcia. |
| T6870 | „Cofnij” oddaje wszystkie zapisane pliki naraz przez `filesBack` albo nic, a przy nieczytelnych plikach zostaje do ponowienia. |
| T6871 | `calledOff` odwołuje blok z szablonu i z plików późniejszych dni jedną drogą dla „Odwołaj na stałe” i „Co poprawić”; kilka usunięć idzie po kolei, każde na stanie po poprzednim, a plik dnia zapisuje się raz. |
| T6872 | `templateWithStart` zmienia godzinę bloku w szablonie od podanego dnia, a blok „po” idzie za nim. |
| T6873 | `measuredBlocks` podaje te same pomiary co `blockDurations`, tylko z identyfikatorem bloku, więc reguła pomiaru długości jest jedna. |
| T6874 | Pasek i paleta mówią, że poprawki szablonu zostają bez odpowiedzi; pasek dodaje, że przyjmuje je tylko „Przyjmij zaznaczone”. |
| T6875 | Przegląd kalibracji pomija blok, którego długość ustawiono po początku pomiaru, i podaje liczbę podpowiedzi, gdy obie mówią tę samą zmianę. |
| T6876 | Zaznaczenia listy są trzymane po identyfikatorze poprawki z jej nową wartością, więc inna liczba wraca do zaznaczenia domyślnego. |
| T6877 | Testy biorą tydzień przeżyty w prawdziwym `DataFolder` (`tests/e2e/weekSeed.ts`), a nie zmyślone zdarzenia. |
| T6878 | „Cała tabela ▸” tylko rozwija tabelę i nie jest odpowiedzią na wiersz; ma ten sam identyfikator wyboru (`show`) co „pokaż ▸”, więc tabela otwarta przed policzeniem listy zostaje otwarta. |
| T6879 | Jeden nieczytelny dzień tygodnia albo nieczytelna historia 90 dni (gdy lista jej potrzebuje) daje listę nieznaną (`null`), nigdy pustą; okno czyta tydzień ponownie co 30 s. |
| T6880 | Blok, którego nazwę ma też inny blok tego szablonu, jest na liście nazwany z godziną z szablonu (`templateHours`, także dla bloku „po” innym). |
| T6881 | Wiersz, który czeka z podanym powodem (`waits[].why`), nie odbiera paskowi „Zatwierdź” (`WidgetEngine.ownWaits`). |
| T6882 | „Więcej niż połowa dni” przy długości liczy się z dni, w których blok był w planie, także niezmierzonych, tak samo jak przy godzinie. |
| T6883 | Gdy zmiana drugiego szablonu z innego komputera wyjdzie dopiero przy zapisie, pytanie wstrzymuje resztę, a szablon już zapisany ma własny dymek z „Cofnij”. |
| T6884 | Szkic nowego bloku pokazuje w „Krokach” tylko własną listę (tę, na której kładą się jego zmiany); kroki wybranej rutyny widać po zapisie bloku bez własnych kroków. |
| T6885 | Przy schowanych „Rutynach” zmiana kroków bez dnia (szablon, seria, szkic nowego bloku) kładzie się na liście rutyny (`ownStepsChanged`), więc jej kroki zostają w każdym następnym dniu; kiedy blok wraca do rutyny, mówi T6894, a przy rutynie albo ustawieniach nieznanych teraz jest odmowa bez zapisu (T6892). |
| T6886 | Seria sprawdza w procesie głównym, czy „Rutyny” są schowane, z ustawień czytanych przy zapisie; ustawienia nieczytelne – odmowa bez zapisu. |
| T6887 | Przegląd kalibracji pomija blok, którego długość w którejkolwiek wersji szablonu od początku pomiaru jest inna (lengthSetSince), nie tylko z datowanym krokiem długości; kategoria zatwierdzona w przeglądzie zostaje na liście z „zatwierdzone”. |
| T6888 | Klucz pamięci „Zatwierdź” na pasku obejmuje w poniedziałek z wierszem „Strona B” wszystkie dni habitDates; historii 90 dni w nim nie ma – liczy się z listą co najwyżej minutę i jeszcze raz przy kliknięciu. |
| T6889 | „Co poprawić” liczy tydzień z dniami, które zamknie to samo „Zatwierdź” (morningClosing → habitDay closing), a pusta lista z dniem otwartym, który po zamknięciu „jak zapisano” dałby poprawkę, jest nieznana (null) – wiersz czeka. |
| T6890 | Każde „Zatwierdź”, które ma zapisać „Stronę B”, liczy tydzień jeszcze raz po zamknięciu dni; poprawka, której wiersz nie pokazał, albo tydzień niepoliczalny zostawia ten jeden wiersz (fixesLeave, edit z leave), reszta się zapisuje, ze słowami. |
| T6891 | Odczyty drugiego liczenia (dzisiejszy plik, dni tygodnia, historia) nigdy nie rzucają – błąd to „nie wiadomo” i wiersz czeka, więc to, co klik zapisał wcześniej, zawsze ma dymek i „Cofnij”. |
| T6892 | „Nie da się teraz odczytać” nigdy nie udaje „nie ma”: widok danych niesie `unread` i `gone`, a rekord wskazany po id spoza list i spoza `gone` jest nieznany (`mayBeThere`), więc kroki się wtedy nie zapisują, a „Co poprawić” i wiersz celów nie liczą się i nic za nie się nie zapisuje; plik uszkodzony na stałe nie jest „nieczytelny teraz” – nie ma go w `unread`, liczy się jak brak, a mówi o nim `problems`, i listę zatrzymują tylko uszkodzone ustawienia, dzień tego tygodnia albo szablon jego dni. |
| T6893 | Krok skopiowany z rutyny na listę bloku niesie `fromRoutine: true` (dodatek do formatu) i znak ten służy tylko temu, co widać przy schowanych „Rutynach”: krok zostaje krokiem rutyny także wtedy, gdy rutyna go usunęła, przemianowała albo sama zniknęła, a lista sprzed tej zmiany jest rozpoznawana po id; o zapisie znak nie rozstrzyga. |
| T6894 | Lista bloku nigdy nie traci kroków, których nie usuwasz: bez dnia (szablon, każda wersja serii, szkic) zapisuje się [] i blok znowu idzie za rutyną tylko wtedy, gdy usunięty krok był na tej liście, a zostało dokładnie to, co dzisiejsza zwykła lista rutyny (kroki, kolejność, minuty); zapisany blok dnia nie zwija się nigdy, także przy zakresach serii i zmianie z „Szablonów” (`withStepsOp(…, day)`), a dzisiejszy z listą równą rutynie przy serii bez własnej listy nie liczy się jako zmieniony w swoim dniu i w reszcie dalej idzie za serią (`today`). |
| T6896 | Drugie liczenie „Co poprawić” przy „Zatwierdź” bierze historię długości tylko z odczytu z tej chwili (`loadDurationHistory` oddaje to, co sam przyniósł); odczyt nieudany, odrzucony albo z innego dnia to „nie wiadomo” i wiersz „Strona B” czeka. |
| T6897 | Gdy lista „Co poprawić” ma już poprawki, a zamknięcie otwartego dnia dodałoby następną, lista stoi, a pod nią jest jedno zdanie „Po zamknięciu piątku może dojść jeszcze poprawka.” z jednego miejsca (`fixesOpen` → `fixesMoreText`) dla karty, telefonu i pasków. |
| T6898 | `lengthSetSince` bierze do próbek także własny początek bloku w wersji szablonu (`PlanBlock.since`, D1119), więc blok zapisany na stałe w trakcie pomiaru i potem zmieniony nie jest proponowany drugi raz. |
| T6899 | Szablon albo rutyna wskazane po id, bez pliku i bez śladu usunięcia, uchodzą za usunięte po 10 min (`NAMED_WAIT_MS`) od pierwszego braku, pamiętanego w stanie urządzenia (`missed.json`, także przez ponowne uruchomienia): na komputerze, gdy folder jest teraz ustalony, a OneDrive działa, na telefonie, gdy cała synchronizacja bez odmówionych plików (`host.syncedAt`) skończyła się co najmniej 10 min po tym braku; lista nieodczytana albo (na komputerze) OneDrive niedziałający zaczyna liczenie od nowa, a plik, który przyszedł, kasuje znacznik. |
| T6900 | E2E telefonu porównuje miejsce linii „Teraz” względem `phone-shell`, nie ekranu, i przed pomiarem przewija stronę na początek: przy 320 px i tekście 130 % dolne menu jest szersze niż ekran, więc kliknięcie testu w WebKit przesuwa całą stronę (tu o 1 px), choć linia się nie ruszyła. |
| T6901 | „Cofnij” planu porannego kliknięte, zanim karta odczyta zapis: `approveMorning` po odczycie zdejmuje zaznaczenie tylko z wierszy, których to „Cofnij” jeszcze nie oddało (`MorningClick.taken`). Wcześniej „wolne” dnia wracało jako „jak zapisano”. |
| T6902 | Test planu porannego kończy się dopiero po ostatnim kliknięciu (`close` w `tests/web/morningFolder.ts` czeka na `daysHeld()`): urwane w połowie zapisywało dalej w folderze następnego testu. Wykryte próbą z odczytem danych wolniejszym o 300 ms. |
| T6903 | E2E osi klika kolumnę godzin dopiero po dwóch klatkach od przewinięcia i sprawdza, że „+ Blok HH:MM” zostaje (`frames` w `tests/e2e/axis-offer.spec.ts`): zdarzenie przewinięcia przychodzi z klatką, na wolnym komputerze już po kliknięciu, i chowa przycisk. |
| T6904 | E2E „Reszty dnia” czeka, aż pasek miejsca w „Tygodniu” stanie pod napisem (`tests/e2e/drag-rest.spec.ts`), zamiast czytać oba miejsca raz: przy ograniczonym ruchu (`emulateMedia` w `launch`) reguła `transition-duration: 1ms` z `index.css` obejmuje każdy element i każdą właściwość, więc w pierwszej klatce z napisem pasek stoi jeszcze tam, gdzie przed Shiftem (438,8 wobec 410,8 px – te same liczby w CI PR #198 i w pomiarze). Aplikacja bez zmian. |
| T6905 | Nowy blok w „Dziś” jest szkicem do końca pierwszego zapisu, także gdy plan już go ma: `draft` w `TodayPage` znika dopiero, gdy `useFirstSaveRunning` powie, że zapis się skończył (na osi stoi wtedy kafel bloku, nie szkicu); tylko dla zapisu zaczętego w tym panelu (`savedHere`) – po wyjściu z dnia i powrocie w trakcie zapisu jest sam kafel. Dotąd plan odczytany przed odpowiedzią zapisu zdejmował szkic, zanim blok został zaznaczony: panel znikał i wracał, a wpisywana nazwa ginęła (błąd z CI PR #198, odtworzony wstrzymaniem odpowiedzi `rd:edit`; testy w `block-autosave.spec.ts`). Odrzucone: zaznaczenie bloku wcześniej, w efekcie – panel wracał po „Usuń”, a pola zatwierdzone w trakcie znikały z panelu. Bez podbicia wersji: wchodzi do następnego wydania. |
