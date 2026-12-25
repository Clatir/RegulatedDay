---
paths:
  - "src/mobile/**"
  - "ios/**"
  - "tests/mobile/**"
  - "tests/e2e-mobile/**"
  - "vite.mobile.config.mts"
  - "playwright.mobile.config.ts"
  - "tsconfig.mobile.json"
  - "capacitor.config.json"
  - "scripts/mobile-aliases.mjs"
  - "scripts/make-ios-assets.py"
  - "src/renderer/lib/usePressGesture.ts"
  - "src/renderer/components/touchBars.tsx"
  - "tests/web/press-gesture.test.ts"
  - "tests/web/tel6-touch.test.ts"
  - "src/renderer/widget/phoneLine.ts"
  - "src/renderer/store/phoneChrome.ts"
  - "src/renderer/components/ScrollAway.tsx"
  - "tests/web/phone-bar*.test.ts"
---

# iPhone (D800–D813, ciąg telefonu)

Wzorzec: FI `src/mobile/` @ adfd8dd (T4000); pliki z FI mają `// adapted from FI <ścieżka> @ adfd8dd`.

- Telefon to kolejny komputer w folderze danych (T4001): id `iphone-<6 hex>`, własny log i obecność z `device: 'phone'` (w pliku dla PC ≤ 1.47:
  `lastPresence` pusty, `lastUse`, `appVersion` z `+iphone` (wersja w `phoneVersion`), `versions` puste – ich noc go nie widzi, T4021, T4032, T4443);
  prowadzi tylko na pierwszym planie i bez obecnego PC (D805); nie daje obecności „przy komputerze” (D809), ale działanie na nim to
  obecność w dniu (`presence.first`, D822).
- Kod `src/main/data` działa bez zmian w WebView nad lustrem (`vfs/vfs.ts` w pamięci + `vfs/idb.ts`, baza `rd-phone`;
  folder pod `/rd`, stan folderu pod `/state`, T4061, T4062). Moduły Node – `src/mobile/node/` przez aliasy
  `scripts/mobile-aliases.mjs` (build i Vitest `mobile`); `zlib`, strumienie, `child_process` – „nie działa na telefonie”.
- Synchronizacja (`sync/`), lustro i pamięć telefonu (`vfs/`, D834, D885) – reguły `telefon-sync.md`.
- Host (TEL3, T4160–T4199): `host/host.ts` `PhoneHost` = `window.rd` – `DataHub` z `device: 'phone'` nad `/rd` (stan `/state`), te same
  obsługi danych co IPC PC (`main/data/dataApi.ts`, `DATA_CHANNELS` – nowy kanał danych dopisz tam, nie w `index.ts`), `WidgetEngine`
  (pasek okna – timer); funkcje tylko PC – wartości neutralne (`PC_ONLY` przy kreatorze). Pierwszy plan: `keepUsed` (≤ co 30 s, sprawdzane co 15 s, zegarem
  folderu – ten mierzy `hub.seen`, T4188, T4197; bez `presence.first`), dotyk (`touch` – też `noteFirstPresence`, D822), tło: `toBackground`
  (`noteIdle`, `log.flush()` przed `presence.tick(true)` – obecność nie wskazuje zdarzenia, którego nie ma w logu, T4045; plan powiadomień), potem
  `vfs.flushed()` i wysłanie (`phone.ts`; `turn` – powrót w trakcie nie zatrzymuje harmonogramu, T4177). Logi dnia spoza okna 98 dni –
  `fetchDayLogs` przed `dayData` (odmowa bez sieci), przed `weekView`/`daysView`/`monthView`/`ritual`/`casesRitual`/`dayRuns`/`caseDays`/
  `monthEvents` (bez odmowy); bez granic (`stats('all')`, `searchDays`) – nic samo: linia „Dni starsze niż 98 dni…” z „Pobierz (N dni)” (`components/OldLogsLine`
  w gałęziach kompaktowych `StatsPage` i `Palette`, czyta liczbę od nowa przy `onData`; bez synchronizacji „Pobierz” mówi `OLD_LOGS_NO_SYNC`, odrzucone wywołanie –
  `OLD_LOGS_REFUSED`, T4366; `oldLogs`/`fetchOldLogs`/`onOldLogs` – opcjonalne w `RdApi`, tylko telefon), dni bez logów
  na OneDrive w `rd.phone.noLogs`; `close()` przerywa pobieranie (licznik `gen`: nic do `fetchedDirs`, odczyt odmawia `NOT_READY`, T4191, T4441) i nie czeka
  na pobierania w toku – po `endFetches` nic nie zapisują (T4445); `FetchesEndedError` = folder zamknięty, nie błąd sieci (T4446). `phone.ts`: jeden silnik synchronizacji naraz (`stopSync` – `engine.endFetches()`: pobranie na żądanie
  zatrzymanego silnika nic nie zapisuje do lustra, `FetchesEndedError`, T4442; czeka na przebieg; tło wysyła tylko harmonogramem wciąż bieżącym); `forgetMirror` –
  stop, `host.close`, ostatni przebieg (obecność „closed”), stop jeszcze raz, znaki pierwszej kopii (T4802), dopiero `vfs.reset`; inny folder z niewysłanymi zmianami (po pełnym
  przebiegu, bez własnej obecności – `pendingChanges` = `engine.pending()` + `host.unsentHere()`, D850, T4448) – `discard` (pytanie, „Spróbuj ponownie”; przy potrzebie logowania – „Zaloguj ponownie”, bez odrzucenia, T4799, T4824;
  dotknięcie karty zdejmuje pytanie), ten sam – powrót, „Wróć” (komunikat folderu, który się nie otworzył, zostaje) (T4178, T4179, T4192–T4196); stan synchronizacji czytany w `beforeRun` (T4186); `/me` nieczytelne przy folderze – odmowa (T4183). Usługa na telefonie
  (`service.ts`): bez próbek wejścia, kopii dziennej i patrzenia na kopie; bez pliku planu strażnika (`writeGuardPlan: false`).
- Powiadomienia (D806): `shared/notifyPlan.ts` (`dayNotices` – „za 5 min” jak `widget.ts`, te same id, bez w czasie zajęć i dojazdu – D858; `plannedNotices` – 7 dni, ≤ 60,
  ciche przy obecnym PC – `planSound`: `soundHere` z telefonem jak „used”, plan z tła dzwoni bez PC, T4440 – i dalsze niż 12 h – `SOUND_AHEAD_MS`, T4189); żywe z `WidgetEngine` (`notifyNow`: zaplanowane z minioną
  chwilą pokazał iOS – bez drugiego (mapa `planned` w `rd.phone.planned`, T4198); iOS odmawia (`permissionState` `denied`, `show` → false) – false / `onFailed`, nie „pokazane”;
  odpowiedź iOS nieznana (`noticesBlocked` null – otwarcie, powrót, T4361) – pokazuje, „pokazane” dopiero po przyjęciu (`lateShown`, T4193); `show`/`plan` nie pytają iOS (D892, T4661);
  w drodze (`showing`) – bez drugiego, cokolwiek iOS powie w międzyczasie (T4361); `show` anuluje zaplanowane
  o tym kluczu); `close()` i wyłączenie bez folderu – `plan([])` (T4176, T4180, T4181); przełącznik `rd.phone.notify`; zmiana `prefs` – nowy plan.
  Ostrzeżenia wersji – `shared/phoneVersion.ts` (D810, D815: `PHONE_SUPPORT_FROM` 1.48.0). Start: `globals.ts` (Buffer, `process`) pierwszy,
  `main.tsx` montuje ekrany przed `startPhone` (`RD_PHONE_BOOT_OK` po pierwszym pokazaniu, T4184), `phone.ts` (fazy, D811 –
  `findDataFolders` i potwierdzenie), `platform.ts` (Capacitor / atrapy `__RD_PHONE_TEST__`, `__RD_NOTICES__`),
  `app/` (`Connect`, `Shell` – `App` w `CompactContext`, `PhoneSettings`); style `app/phone.css` (`@source` renderera). Logowanie, wylogowanie, start nieudany,
  wtyczka `RdNative`, podpis AltStore – `telefon-logowanie.md`; własna aktualizacja ekranów (D833) – `telefon-aktualizacje.md`.
- Powłoka i „Dziś” (TEL4, D813, T4200–T4249): `app/Shell.tsx` – dolne menu **Dziś · Tydzień · + · Sprawy · Szukaj · Więcej** (`phone-nav-*`; ≥ 44 px, `env(safe-area-inset-bottom)`, aktywna
  pozycja `aria-current`; „Dziś” dotknięte na „Dziś” przy oknie na wierzchu = `openDay(null)`; ekran, który okno już pokazuje, z „Więcej”/„Telefon” tylko przynosi
  okno – bez `navigate`: dzień, szkic, `from` i `pick` zostają, T4369), „+” = arkusz szybkiego wpisu z dołu (`QuickApp onSaved/onDone` – ten sam `quickAdd` co okno „Do Skrzynki”; zapis zamyka
  arkusz i daje dymek „Dodano do Skrzynki: X · Cofnij” (D975, `app/quickAdded.ts`); tło `phone-quick-backdrop`; dotknięcie powiadomienia go nie zamyka), „Szukaj” (D823, T4213; `phone-nav-search`, `showSearch` = okno na wierzch + `openSearch`, aktywne przy `useSearch.open`, wtedy „Więcej” nie; podpisy `whitespace-nowrap`, sześć równych pozycji – 375 px mieści; menu zostaje pod paletą, T5244) otwiera paletę na pełnym ekranie, „Więcej” = lista `MORE_PAGES` z `PAGE_LABEL` + „Telefon” (bez „Szukaj”). `App` stale zamontowany (stan dnia i panelu przeżywa „Więcej” i ustawienia telefonu; tam nie na widoku – `OnView`, T4825);
  zmiana `ui.page`/`day` od środka (Ctrl K, „← Tydzień”) wraca na okno. Nagłówek okna bez napisu „Regulated Day” (`App Header compact`), pasek na całą szerokość. Panel bloku – arkusz od dołu
  (`CompactPanel`/`BlockSheet`: „×”, „⋯” – menu bloku (`onMore`, D966), przyklejona stopka `footer` (`SheetFooter`; obok „Na jutro” i „Inny dzień…” – D1101, `tomorrowFor` (reguła menu `judgeGroup`, T6460) i `moveBlockTo`) – czynność główna (`useHeldBusy([model.data])` – drugie dotknięcie nic nie robi, zapisana trzyma do nowego odczytu dnia; wstrzymanie należy do bloku – `useHeldBusy(…, block)`, jedna stopka bez montowania od nowa: A→B→A – A dalej trzyma, T5307, T5315) i „Przenieś na dzień…” pod przewijaną treścią (T5291), tło, przesunięcie uchwytu w dół ≥ 90 px albo szybko – gdy `closePanel` nie zamyka (szkic pyta) albo odrzuca, arkusz wraca, T4368; klasa animacji wejścia stała; `[data-phone-sheet]` należy do `DRAFT_OWN`); panel boczny „Dziś” – zwijana sekcja „Dzień” pod osią
  (`SidePanel compact`, domyślnie zwinięta, podsumowanie `foldSummary` (`plural`); karty rutyn poza zwinięciem; sprawy w niej bez przeciągania – `CasesPanel draggable={false}`). Zmiany w `src/renderer` tylko za `CompactContext`; powiększenie dotykowe i dymki nad menu –
  `phone.css` (`[data-compact='true']`), bez zmian stylów komputera; `Toasts` rysuje `Shell` (poza ukrytym `App`; `App` za `CompactContext` ich nie rysuje). Sprawy w „Dzień” bez przeciągania (bloki – TEL6 niżej). Testy: `tests/e2e-mobile/tel4.spec.ts` (`RD_SHOTS=<folder>` zapisuje zrzuty), `tests/web/tel4-today.test.ts`.
- Build: `vite.mobile.config.mts` → `out/mobile`, Capacitor 8 (`ios/`, `app.regulatedday.ios`, T4130–T4132). Mac nie
  istnieje: `.ipa` i WebKit tylko w CI (`ios`, T4134); start telefonu musi wypisać `RD_PHONE_BOOT_OK`. Wydanie `.ipa` (osobne `SHA256SUMS-ipa.txt`, bez ruszania wydania PC) i źródło `altstore.json` (wydanie o tagu `altstore`) – zadanie `ios-release` (`aktualizacje.md`), instrukcja dla użytkownika `docs/iphone.md`.
- Testy: `tests/mobile` (Vitest `mobile`, `fakeGraph.ts` – `FakeDrive`, `fakeIdb.ts`; `host.test.ts` – host z `start` ze zegarem testu;
  `phone.test.ts` – `phone.ts` z `vi.resetModules` na atrapie `Platform`; `phone-screens.test.ts` – ekrany w jsdom, JSX automatyczny w projekcie),
  E2E `tests/e2e-mobile` (iPhone 13; Chromium, w CI także WebKit – dotknięcie przy tekście ≠ 100 % przez `press` z `touch.ts`, T6695; `server.ts` – aplikacja i udawany OneDrive, `seedDrive`, `hold()`).
- Ekrany okna na telefonie (TEL5, T4250–T4299): `useCompact()` (`renderer/components/compact.ts`) i klasy `phone:` (wariant Tailwinda `html[data-phone]`, ustawiany w `PhoneApp.mount`;
  `app/phone.css` – cele ≥ 44 px, pole 16 px, pole wyboru 44 px; wyjątki `data-dense` – kafelki osi, `data-hit` – mały znak z polem dotyku z `::after`, `data-hscroll` – własne przewijanie w bok).
  Okna (`Dialog`) to arkusz od dołu (`components/sheet.tsx`: `Sheet`, `PhonePanel` – panel obok ekranu jako nakładka), szukanie – pełny ekran z „Zamknij”; `Field` – etykieta nad polem.
  Lista + edytor (Szablony, Rutyny, Historia): jedno naraz, „‹ …” wraca. Tydzień: „3 dni” pierwszy (`lastWeekMode(compact)`), tydzień w przewijaniu własnym o stałej wysokości (`PhoneScroll`, `PHONE_SCROLL_HEIGHT` – w nim przykleja się nagłówek dni), nowy blok – arkusz z „Dodaj”, bez panelu „Sprawy”.
  Kalendarz: „Zaznacz dni” (dotknięcie zaznacza), PDF zjazdów – na komputerze. Ustawienia: `SettingsSectionInfo.pcOnly` (`settingsItems(dataOpen, phone)`, `settingRecords(dataOpen, phone)`) – sekcje tylko komputera
  niewidoczne (pasek, Dane, Aktualizacje, Informacje), jedna linia `PC_ONLY_LINE`; „Powiadomienia” (rodzaje `prefs.notices`) i „Wygląd” (jasność, animacje) zostają pod `phoneTitle`,
  pola komputera w nich – `SettingField.pcOnly` / `useCompact()` (T4267); wybór ze spisu zamyka go przed przewinięciem; typy dni jako karty, spis zwinięty. Statystyki: tabele jako karty, wykresy w przewijaniu własnym. Kroki: strzałki zamiast uchwytu.
  Załącznik (T4265): `PhoneHost.ensureAttachment` pobiera plik (`host.fetchFile` ← `engine.fetchFile`), `showFileAt` pokazuje obraz / PDF / tekst w nakładce (`app/filePreview.tsx`, `host/preview.ts`);
  dodawanie plików i „Pokaż w folderze” – ukryte („na komputerze”). Otwarcie odświeża 30 dni na telefonie (`host.touchFiles`, D844, T4685); sprzątanie załączników – tylko komputer (T4438). Przed pobraniem: plik już w lustrze – bez sieci, bez podglądu (`previewOf`) albo > `PREVIEW_MAX_BYTES` – odmowa z rekordu (T4267);
  „Otwórz wszystko” = `openMany`: najwyżej `ATTACH_MAX`, jeden podgląd z ‹ › (`PreviewFile.nav`, plik pobierany przy wejściu; `loadPreview` – `openAttachment` huba z powłoką
  tego wczytania, bez wspólnego ujścia, T4362), linki pominięte; PDF – `app/PdfView.tsx` (pdf.js, strona po stronie na płótnie; `canvasRatio` – płótno < `CANVAS_MAX_PX`
  16 777 216, najpierw gęstość ekranu; strona, która się nie narysowała – `pdf-page-failed` w jej miejscu, T4363), tekst ucięty – `previewText`; rozmiar za duży – MB z jednym miejscem, w górę (T4367). Test: `tests/e2e-mobile/screens.spec.ts` (`RD_SHOTS=<folder>` – zrzuty), `tests/web/phone-screens.test.ts`.
- Gesty dotykowe (TEL6, D813, T4300–T4339): jeden hak `renderer/lib/usePressGesture.ts` (`PressMachine` – czysta maszyna faz; `usePressGesture(compact)`) – tylko `useCompact()` i `pointerType === 'touch'`, mysz i PC bez zmian
  (każde sprawdzenie `pointerType === 'touch'` w ekranach – z bramką `compact`, ekran dotykowy Windows jak dotąd).
  Dotknięcie = klik; ruch > `HOLD_SLOP_PX` (8) przed `HOLD_MS` (450) = przewijanie przeglądarki (kafelek `touch-action: pan-y`, kolumny `pan-x pan-y`); przytrzymanie = chwyt (`data-held`, `touch-action: none`,
  `touchmove` anulowany – nasłuch niepasywny na korzeniu ekranu `press.area` (`ref` korzenia `Timeline`, `DayGrid`, `MonthGrid`) stale od montażu, wymóg iOS i Chrome; na czas przytrzymania także niepasywny na `document` – drugi palec spoza korzenia nie przewija widoku pod chwytem; bez przytrzymania poza ekranem przewija przeglądarka), potem ruch > 8 px = przeciąganie tą samą drogą co mysz (`Timeline` `Drag.touch` – `dragMove`, `y0` z miejsca chwytu, `press.scrolled()`;
  `DayGrid` `liftBlock` z `GrabAt.touch`, `Lift.touch`; każde przewinięcie w trakcie podniesienia – `scroll` w fazie przechwytywania – zeruje prostokąty kolumn), puszczenie bez ruchu = `onMenu` (menu prawego przycisku); `onHold` zwraca, czy coś chwycił – nie (blok, który się nie przesuwa, dzień Kalendarza): przytrzymanie zostaje, ruch nic nie ciągnie ani nie przewija przy krawędzi, puszczenie = menu.
  Kafelek zniknął w trakcie (synchronizacja): koniec palca na odłączonym kafelku (`touchend`/`touchcancel`/`pointerup`/`pointercancel`), `lostpointercapture`, zegar przytrzymania (`onHold` nie przychodzi), klatka przewijania przy krawędzi albo nowe naciśnięcie palca (inny palec przy odłączonym kafelku, ten sam palec jeszcze raz) – naciśnięcie anulowane, ekran zdejmuje chwyt (`onEnd('cancel', pressed)`; `pressed` – zakończyło je nowe naciśnięcie: nic nie wycisza kliku, ani hak, ani ekran – nasłuch wyciszenia założony w trakcie tego `pointerdown` go nie słyszy i połknąłby dotknięcie nowego palca).
  `contextmenu` Chrome i klik / mysz po przytrzymaniu połknięte (`muteClick`, do następnego naciśnięcia albo `MUTE_CLICK_MS`; klik klawiatury – `detail` 0 – przechodzi).
  Krawędź dotykiem: `touchEdgeAt` (24 px; kafelek < 72 px bez górnej, < 48 px bez krawędzi). Przewijanie przy krawędzi widoku w trakcie chwytu: `edgeSpeed` (pas 48 px, `scrollBox` – przodek, który faktycznie przewija). Bez zamiany D720 palcem (`grabRight` false).
  „Kopiuj” (`components/touchBars.tsx` `CopyToggle`, `grab-copy`, przełącza `pointerdown` – drugi palec) = Ctrl D513. `ContextMenu` przy `useCompact()` = arkusz od dołu (`SheetMenu`: te same test id, `<testId>-sheet`, podmenu w miejscu z „‹ Wstecz”, powód wyłączonej pod pozycją, pole z „OK”;
  Esc – jeden poziom (warstwa Esc na poziom); ścieżka podmenu = kroki (miejsce + `testId`/nazwa) rozwiązywane z bieżących pozycji (`sheetLevels`), wiersze z kluczem poziomu).
  „Zaznacz” (`block-menu-pick`, `BlockGroupMenu onPickMode`) – tryb zaznaczania (`usePickMode(scope)`: `useAxisGroup`, `useWeekGroup({ pick: true })` w `DayGrid`; zmiana zakresu go kończy, powrót nie przywraca): dotknięcie = Ctrl+klik, pasek `PickBar` (`pick-bar`: napis, „Działania” – menu zaznaczenia, „Gotowe” – koniec i czyszczenie) na miejscu dolnego menu.
  Koszt na kafelku na telefonie nie otwiera okienka (`TileCost` z `place` – tylko napis). Kalendarz: przytrzymanie dnia = menu dni. Testy: `tests/web/press-gesture.test.ts`, `tests/web/tel6-touch.test.ts`, E2E `tests/e2e-mobile/tel6.spec.ts` (Chromium – prawdziwy dotyk CDP `Input.dispatchTouchEvent`, WebKit – zdarzenia `pointer*` z `pointerType: 'touch'`, palce `pointerId` 2 i 3 – nigdy 1, id myszy: WebKit po przewinięciu wysyła `pointermove` myszy; `RD_SHOTS`).
- Więcej → „Telefon i synchronizacja”: zwinięty „Dziennik synchronizacji” (`app/SyncLogSection.tsx`, `syncLog.ts` – `useSyncLog`, „Kopiuj”; D840, T4680). Pierwsza kopia przerwana –
  ekran `FirstSyncScreen` wraca i wznawia się sam (D838, D855, T4682, T4683); kopia, która zniknęła – `COPY_GONE` w `message` (D851, T4684). Testy: `tests/mobile/sync-log*.test.ts`, `phone-first-copy.test.ts`.
- Banery u góry `Shell.tsx` z „×” (D826, D828, D829; T4376–T4381, `banners.ts`): `VersionBanner` – zamknięty po `versionWarningKey` (rodzaj, urządzenie, wersje – nie tekst), pamiętany w `rd.phone.warnDismissed`;
  `MessageBanner` – czerwony komunikat, tylko w pamięci, „×” gasi tylko trwający (zmiana `message` – pusty albo inny – zeruje go w `banners.ts`, T4382); `NotesBanner` – „Co nowego w wersji X ▸” po zmianie wersji (pierwsza instalacja bez; komputer tak samo, D1099 – reguły `aktualizacje.md`), `rd.phone.notesSeen`, opis z budowy
  (`__APP_NOTES__` ← `versionNotes`, nie cały CHANGELOG). „×” 44 px, `aria-label="Zamknij"`. `loadBanners` nie wstrzymuje startu – banery czekają na `loaded`. Testy: `tests/mobile/phone-banners.test.ts`, `phone-main.test.ts`, `tests/unit/changelog-notes.test.ts`.
- Pasek „Teraz” i chowanie góry (D827, D830, D831; T4383–T4389): `Bar fold` tylko z `App` za `CompactContext` (`WindowHead` → `PhoneHead`) – zwinięty
  `PhoneLine` (nazwa, odliczanie, jeden przycisk `phoneMain`: przy bloku z przodu „Skończyłem”; `bar-phone-open`, `bar-phone-main`), rozwinięty pełny pasek
  z „Zwiń” (`bar-phone-close`); terminy widoku od jednej chwili dotarcia w `Bar`; stan `usePhoneChrome` (pamięć, start zwinięty). Przewinięcie treści palcem i jego rozpęd (`flingStep`) chowa linię synchronizacji i nagłówek
  (`useScrollAway` na `phone-content`, czysta `awayStep`; `ScrollAway` zwija miejsce, `scrollTop` bez zmian); arkusz, okno, chwyt, rozwinięty pasek trzymają
  stan – to z okna (`data-phone-window`, `modalOpen`, pasek) tylko, gdy okno z przodu; element, który palcem trzyma górę schowaną (nie arkusz ani pasek w bok), zniknął albo nie przewija się – góra wraca, gdy nic nie trzyma stanu (nigdy pod opuszczanym palcem); „palec” = przewinięcie ≤ 150 ms po `touchmove` (> 10 px od dotknięcia, do puszczenia ostatniego palca) albo kółku i rozpęd dotyku, który się ruszył – bez licznika palców, dotyk słucha `window`. „+K w tle” (D1024, T5623–T5627): przy bloku z przodu zwinięta linia ma osobny przycisk `bar-phone-parallel` (`fold.parallel`, tylko `PhoneHead`) – otwiera `app/PhoneParallel.tsx` (arkusz `ParallelSheet`: z przodu, potem grupa w tle; dotknięcie – blok w „Dziś”, „Na pierwszy plan” – akcja `front`; test `tests/web/phone-bar-parallel.test.ts`). PC bez `fold` – znaczniki pilnuje `tests/web/phone-bar-pc.test.ts`. Testy: `tests/web/phone-bar.test.ts`, `tests/mobile/scroll-away.test.ts`, E2E `tel4.spec.ts`.
- Klawiatura (D954, D962; arkusze nad nią): `telefon-klawiatura.md`.
- Ekrany po przeglądzie (TELN3, D862–D882, T4600–T4611): `telefon-ekrany.md`.
- Chowanie paneli „Dziś” (D883: góra, pas pul, dolne menu – uchwyty i gest palcem na panelu, nigdy na osi): `dzis-lzej.md`.
