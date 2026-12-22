# Naprawy po przeglądzie poprawności RD (21–22.12.2026, gałąź `claude/naprawy-przeglad-rd`)

Źródła: `raport.md` (36 znalezisk), `wlasnosci.md` (8 błędów jako `it.fails`), `dryf.md` (20 rozjazdów z FI).
Ośmiu wykonawców (Opus; silnik, dane, aktualizacje, rozjazdy komputera – xhigh; reszta – high) w osobnych drzewach,
sesja pomocnicza scalała, testowała i przeglądała. Rejestry decyzji, `postep.md`, `odbior.md`, `CHANGELOG.md` i `version`
są bez zmian – zapisy z tego pliku przenosi sesja główna.

**Wynik:** 32 z 32 potwierdzonych znalezisk poprawione (CZ-1 i DA-2 – częściowo); oba prawdopodobne (AK-6, TE-5)
potwierdzone i poprawione; 8 z 8 błędów testów własności poprawione (`.fails` zdjęte); 20 z 20 rozjazdów przeniesione
(#5 i #14 – częściowo). W `tests/audyt` zostaje tylko `CZ/CZ-1.test.ts` (niepoprawiona część CZ-1, opis na górze pliku).

## Testy przed commitem

| Polecenie | Wynik |
| --- | --- |
| `npm run typecheck` | ok |
| `npm test` | końcowy stan: 10 759 przeszło, 9 pominiętych, 1 błąd (`night-new-block.test.ts` nie znał pola `at` z rundy 3 – poprawiona asercja, plik 15/15) |
| `npm run build`, `npm run lint` | ok |
| `xvfb-run -a npx playwright test` | końcowy stan: 227 przeszło, 49 pominiętych, 0 błędów (wcześniejszy przebieg pod obciążeniem 7 agentów: `cofnij-dymki.spec.ts:187` niestabilny) |
| `npm run test:e2e-mobile` | końcowy stan: 215 przeszło, 73 pominięte, 0 błędów |
| `node scripts/check-context.mjs` | ok |

Na stanie wyjściowym (`17b51a83`) jedyny czerwony test to `tests/unit/config.test.ts` (A3-05). Sesja działa jako root, więc
`chmod` nie blokuje zapisu. Po #13 (atrybut „tylko do odczytu” sprawdzany z trybu pliku) przechodzi też pod rootem.

## Przegląd przeglądu (`/code-review`, D351, D551)

| Runda | Zakres | Poziom | Uwagi (ważne / drobne) | Co dalej |
| --- | --- | --- | --- | --- |
| 1 | cały diff G1–G7 (`17b51a83..`) | xhigh | 4 / 0 | sprawy.md > 20 KB; CO-3 chwilowa odmowa zdejmowała „Cofnij”; DA-1 pętla po „Zostaw moje”; CZ-4 inne miejsce oceny i zapisu (bufor kotwicy) – poprawione |
| 1 | diff G8 (granice błędów, telefon z FI) | xhigh | 2 / 0 | folders.ts pomijał folder przy chwilowej awarii; `clearDelivered` zdejmował ostrzeżenie o podpisie (D861) – poprawione |
| 2 | poprawki rundy 1 (dane, cofanie, szablon) | xhigh | 5 / 0 | keepGone: zakleszczenie na telefonie, ciche niepowodzenie, przycinanie do 40 wersji – poprawione; brak informacji „zmiana w Historii” → pytanie (c); okno ≠ proces główny w „Zastosuj” – poprawione (`placesOf`) |
| 2 | poprawki rundy 1 G8 | high | 2 / 0 | folders.ts: trwała odmowa 4xx blokowała listę, chwilowa awaria `.presence` robiła folder „nowym” – poprawione |
| 3 | poprawki rundy 2 | xhigh | 6 / 0 | 3 regresje doby 25 h w `placesOf` i wyścig keepGone – poprawione; bufor kotwicy w `placesOf` i jeden przypadek folders.ts → „Uwagi na później” |
| 4 | poprawki rundy 3 (D551: runda 3 dała ważne uwagi) | xhigh | 0 / 0 | – |

## Znaleziska z przeglądu

| Id | Poprawione | Test | Decyzja |
| --- | --- | --- | --- |
| DA-1 | tak. Pole elementu, którego nie ma w pliku, daje pytanie. „Zostaw moje” zapisuje Twoją wersję w Historii (`conflict` z `KEPT_MARK`, poza limitem 40 wersji). Historię listuje się przed turą kolejki. | `tests/fs/data.test.ts`, `tests/fs/questions-gone-item.test.ts`, `tests/unit/calendars.test.ts` | T6276 |
| SD-1 | tak – jeden start na blok w przebiegu; start cofnięty z grupą nie wraca jako `fixedStart` | `tests/unit/engine/parallel-timer.test.ts` | T6270 |
| DA-2 | częściowo – historia nieczytelna (EBUSY) = kopia czeka. Część „OneDrive jeszcze nie przyniósł historii” → pytanie 3 | `tests/fs/data.test.ts` | T6277 |
| DA-3 | tak – `updatedAt`/`updatedBy` z późniejszego zapisu | `tests/fs/data.test.ts` | T6278 |
| DA-5 | tak – ponowny odczyt, skok licznika o 1e9 tylko przy nowym dzienniku | `tests/fs/folder.test.ts` | T6280 |
| OK-2 | tak – panel ikony zgłasza zobaczenie przy otwarciu, `visibilitychange`, co 15 s i po rozwinięciu „⋯” | `tests/web/bar-panel-seen.test.ts` | T6289 |
| AK-1 | tak – `atAutostart` czeka ≤ 15 s na odpowiedź strażnika | `tests/unit/update-controller.test.ts` | T6282 |
| DZ-1 | tak – „Cofnij” kopii dnia przez `takeBackDays` (jak „Skopiuj tydzień do…”) – **klasa b, D1089** | `tests/fs/window-edits.test.ts` | T6300 |
| TE-1 | tak (= dryf #4, #9) | `tests/mobile/http-timeout.test.ts` | T6294 |
| TE-2 | tak (= dryf #2, #5, #10; FI T687, Sleeper/SleepCut) | `tests/mobile/graph-retry-after.test.ts`, `scheduler.test.ts`, `phone-signout-folder.test.ts` | T6295, T6296 |
| CO-1 | tak – zmieniony plik dnia trzyma całą zmianę | `tests/web/cases-store.test.ts` | T6301 |
| CO-2 | tak – klasa (a), specyfikacja „Lista Zaparkowane”. „Przenieś na…” reszty ma „Cofnij”. Cofnięcie końca odmawia, gdy reszta poszła na inny dzień. | `tests/web/parked-rest-undo.test.ts`, `tests/unit/engine/group-edit.test.ts`, `click-undo.test.ts` | T6302 |
| EN-1 | tak | `tests/unit/engine/calibration.test.ts` | T6271 |
| DA-4 | tak – znacznik przez `rootGuarded`, brak starego folderu = `warn` | `tests/fs/restore.test.ts` | T6279 |
| OK-1 | tak – `barLines` + `seenIds` w `shared/widget.ts`, jedno źródło dla paska i procesu głównego | `tests/unit/widget-shown-questions.test.ts` | T6288 |
| AK-2 | tak – klasa (a), wzorzec FI. Postęp rozsyłany co 250 ms przy zmianie pełnego procentu. | `tests/unit/updater.test.ts` | T6283 |
| AK-3 | tak | `tests/unit/updater.test.ts` | T6284 |
| AK-4 | tak (+ try/catch w `will-quit`) | `tests/unit/update-controller.test.ts` | T6285 |
| AK-5 | tak – C# 5, `AppSilence.cs`. Zbudowane lokalnie Roslynem `-langversion:5`. | samotest `silenceWrong` w `tests/update/helper.spec.ts` (tylko CI Windows) | T6286 |
| AK-6 | potwierdzone śledzeniem kodu, poprawione – `ownerGuardExe` dokopiowuje strażnika do update\X albo nie startuje | `tests/unit/install.test.ts` | T6287 |
| AK-7 | tak – `releaseCrash`: wersja z plikami niezgodnymi z manifestem nie liczy się jako awaria wydania | `tests/unit/crash.test.ts` | T6281 |
| DZ-2 | tak – klasa (a) (D946, T5202): „Wszystkie” i akcja jednego dnia wykluczają się w obie strony | `tests/web/unclosed-all.test.ts` | T6290 |
| IE-1 | tak – **klasa b, D1088** – seria w pytaniach i banerze: „↻ <nazwa bloku>” / „Seria” | `tests/web/record-title.test.ts` | T6291 |
| IE-2 | tak – klasa (a), D383 | `tests/web/record-title.test.ts` | T6292 |
| TE-4 | tak | `tests/mobile/sync-conflict-gone-own.test.ts` | T6297 |
| TE-5 | potwierdzone testem, poprawione bez kodu natywnego: przejście w tło przerywa pobieranie, zmiany wychodzą od razu (`beginBackgroundTask` – nie) | `tests/mobile/sync-background-push.test.ts` | T6298 |
| CZ-1 | częściowo. „Teraz” do startów i porównań: `ownLogicalMinuteOf`, druga 02:xx = 03:00. Minuta planu nie umie nazwać drugiej 02:xx → pytanie 1. | `tests/unit/time.test.ts`, `tests/web/night-new-block.test.ts`; reszta – `tests/audyt/CZ/CZ-1.test.ts` | T6272 |
| CZ-2 | tak | `tests/unit/quick-words.test.ts` | T6273 |
| CZ-3 | tak – klasa (a), specyfikacja „Dzień i czas” i T422. Ten sam komunikat `SKIPPED_HOUR` we wszystkich polach godziny z datą, w „Zakończ o…” i w szybkim zapisie. | `tests/unit/quick-words.test.ts`, `tests/web/end-at.test.ts`, `tests/web/skipped-hour-fields.test.ts` | T6274 |
| CZ-4 | tak, po trzech rundach. „Zastosuj”: okno i proces główny liczą na jednym miejscu bloków (`placesOf`). Kolizje na indeksach siatki, „minione” w chwilach. | `tests/unit/engine/confirm-past.test.ts` | T6275 |
| CO-3 | tak – ze stosu schodzi tylko odmowa ostateczna (`clickGone`) | `tests/web/group-actions.test.ts`, `tests/fs/group-edit.test.ts` | T6303 |
| CO-4 | tak (także grupowe „Usuń”) | `tests/fs/window-edits.test.ts`, `tests/web/group-actions.test.ts` | T6304 |
| CO-5 | tak | `tests/web/undo-unreadable-toast.test.ts` | T6305 |
| CO-6 | tak – „Cofnij” pisze od dnia cofnięcia | `tests/web/tile-cost-source.test.ts` | – |
| TE-3, CZ-5 | obalone – pominięte | – | – |

## Testy własności (`wlasnosci.md`)

Wszystkie `.fails` zdjęte, 87 + 8 własności przechodzi. Znaczniki ❌ w `wlasnosci.md` zostały – do zmiany na ✅ przez sesję główną.
- sd-1: `planAxisStart` zamienia godzinę przeskoczoną na miejsce na osi (03:00) – T6306.
- cz-1…cz-4: poprawki CZ-1…CZ-4 wyżej.
- en-1: `wholeSettingsAt` = ustawienia w mocy w minucie k włącznie. Zmiana „od dziś” liczy się od swojej minuty dla energii, kafelków i kalibracji – T6307. Zastępuje część T3605/T3609; `felt-costs` daje teraz 30/30 zamiast 31/29 → pytanie 2.
- en-2: `suggestRegen` pomija sposoby z archiwum, a gdy nie zostało żadnego – null – T6308.

## Rozjazdy z FI (`dryf.md`; kod z adnotacją `// adapted from FI … @ 8ebcf98`)

| # | Stan | Test | Decyzja |
| --- | --- | --- | --- |
| 1 | config.ts ponawia odrzucony zapis co 5 s, zmiany odłożone nie giną (+1 zdanie w specyfikacji) | `tests/unit/config-write-retry.test.ts` | T (nr – sesja główna) |
| 2, 4, 5, 9, 10 | = TE-1/TE-2. Z #5 nieprzeniesione: `throttledUntil` w `start()` → pytanie 5 | jw. | T6294–T6296 |
| 5 (wylogowanie) | `syncWithin(15 s)` w `signOut({lose})` i przy innym folderze | `tests/mobile/scheduler.test.ts`, `phone-signout-folder.test.ts` | T6309 |
| 3, 6 | granice błędów: okno, pasek, panel, „Do Skrzynki”, telefon – **klasa b, D1091** | `tests/web/error-boundary(-root).test.ts`, `tests/mobile/shell-error-boundary.test.ts` | T (nr – sesja główna) |
| 7, 17 | `TokenSource.writing`; `forget` czeka na zapis odnowionego tokenu | `tests/mobile/auth.test.ts` | T6293 |
| 8 | fixture `page-errors` w 37 spec telefonu. Wykrył błąd testu `look-g2` (`setContent` przed montażem). Favicon 204. | `tests/unit/e2e-mobile-errors.test.ts` | T6309 |
| 11 | `check-code --mobile` (składnia iOS 16 w zbudowanym telefonie) + krok w zadaniu `ios`. Wyjątek dla `</tag>` i lookbehindów marked. | `tests/unit/ci-shape.test.ts`, `--self-test` | T (nr – sesja główna) |
| 12 | `forbidOnly` i reporter „pusty shard” we wszystkich 3 konfiguracjach Playwright | `tests/unit/playwright-nonempty.test.ts`, `ci-shape.test.ts` | jw. |
| 13 | atomic.ts i dopisanie do logu: komunikat o atrybucie „tylko do odczytu” – **klasa b, D1090** | `tests/fs/atomic-readonly.test.ts` | T (nr – sesja główna) |
| 14 | check-context: zakresy T wyszukiwane po nazwie, nakładanie się zakresów = błąd. Sprawdzenie „każde T w swoim pliku” nieprzeniesione (format tabeli RD). | `tests/unit/check-context.test.ts` | jw. |
| 15 | `clearDelivered` przy wylogowaniu, tylko powiadomienia folderu (ostrzeżenie o podpisie zostaje) | `tests/mobile/platform-native.test.ts`, `phone-signout-folder.test.ts`, `phone-start-failed.test.ts` | T6309 |
| 16, 20 | ponowiony PUT (`resent`) bez fałszywej kopii (FI T637–T638) | `tests/mobile/sync-base.test.ts` | T6299 |
| 18 | `server.ts` `closeAllConnections` | `tests/mobile/e2e-server-close.test.ts` | T6309 |
| 19 | szukanie folderów: trwała odmowa pomija trafienie, chwilowa przerywa szukanie, `rd.json` sprawdzany przez `itemUnder` | `tests/mobile/folders.test.ts` | T (nr – sesja główna) |

## T-decyzje (pula T6270–T6309; brzmienie w raportach wykonawców, skrót)

- T6270 SD-1 · T6271 EN-1 · T6272 `ownLogicalMinuteOf` · T6273 bieżąca minuta = `floor` · T6274 `SKIPPED_HOUR` wspólny ·
  T6275 `placesOf` – jedno miejsce bloków dla okna i procesu głównego w „Zastosuj”. Bez buforów (T2458), na siatce dnia,
  kolizje na indeksach, „minione” w chwilach (`goneByAt`); `DayRun`/IPC `dayRuns` w indeksach siatki.
- T6276 DA-1 (wyżej, z `KEPT_MARK` i listą historii przed turą) · T6277 DA-2 · T6278 DA-3 · T6279 DA-4 · T6280 DA-5 · T6281 AK-7.
- T6282–T6287 AK-1…AK-6 · T6288–T6292 OK-1, OK-2, DZ-2, IE-1 (`seriesTitle`), IE-2 (`recordTitle(rel, names)`).
- T6293 #7/#17 · T6294–T6299 TE-1, TE-2 (2), TE-4, TE-5, `resent` · T6300–T6305 cofanie (`undoDaysToast`, `undoFiles`, `restMoved`,
  `clickGone`, kolejność „Cofnij” usunięcia biegnącego, teksty w `dayUndo.ts`) · T6306–T6308 testy własności · T6309 wylogowanie na telefonie i E2E telefonu.
- Bez numeru (pula wyczerpana – nadaje sesja główna): szukanie folderów (#19); granice błędów (#3/#6); `ConfigStore` ponawia zapis (#1);
  atrybut „tylko do odczytu” w atomic/append (#13); CI: `--mobile`, `forbidOnly`, reporter pustego shardu, zakresy T po nazwie (#11, #12, #14).

## Do przejrzenia (klasa b – wg profilu, do przejrzenia)

1. **D1088 – nazwa serii w pytaniach i banerach (IE-1).** Co zobaczysz: zamiast „Rekord” pojawia się „↻ Siłownia”, a gdy serii nie da się
   znaleźć – „Seria”. Dotyczy to banera „Nie mogę teraz odczytać”, przycisku „Historia”, pytania kolejki i dymku telefonu.
   Wybór: ta sama forma co Historia i „Ostatnio usunięte” (jedno źródło `seriesTitle`). Alternatywa: samo „Seria bloków”.
   Cofnięcie: jedna gałąź w `recordTitle`. Wg profilu R4 (D1042, KC29) – do przejrzenia.
2. **D1089 – „Cofnij” po „Skopiuj ten dzień do…” (DZ-1).** Co zobaczysz: jeśli w dniu docelowym coś zmieniłeś po kopii, „Cofnij” zostawia
   ten dzień bez zmian i pokazuje „1 dzień zmieniony od tego czasu – został” (dotąd nadpisywał cały dzień). Wybór: ta sama reguła co
   „Skopiuj tydzień do…” (N16). Alternatywa: cofać tylko skopiowane bloki, a dodane po kopii zostawić. Cofnięcie: jedna zmiana w
   `copyDayTo`. Wg profilu R13/R4 (D313, N16) – do przejrzenia.
3. **D1090 – komunikat „tylko do odczytu” (#13).** Co zobaczysz: zapis do pliku z atrybutem „Tylko do odczytu” czeka z opisem
   „Plik <ścieżka> ma atrybut „tylko do odczytu” – zdejmij go we właściwościach pliku.” (dotąd ogólny błąd zapisu). Wybór: tekst z FI,
   z pełną ścieżką, bez przycisku „Zdejmij blokadę”. Alternatywa: przenieść też przycisk z FI. Cofnięcie: jedno miejsce `readOnlyOr`.
   Wg profilu R17 (FI a00bea4) + R4 (D1042) – do przejrzenia.
4. **D1091 – ekran błędu widoku (#3/#6) – wymaga jawnej odpowiedzi.** To pierwszy wygląd nowego ekranu, więc zahacza o strefę 4.
   Wprowadzony, bo przeniesienie zleciła sesja główna. Co zobaczysz przy awarii widoku: zamiast pustego okna jest tytuł
   „Ten widok napotkał błąd”, pierwsza linia przyczyny i zdanie „Dane na dysku nie zostały naruszone.”. Pod nimi przyciski
   „Spróbuj ponownie”, „Wróć do „Dziś”” i „Otwórz logi”. Na pasku, w panelu i w małych oknach jest jedna linia z „Spróbuj ponownie”.
   Części globalne (paleta, pomoc, pytanie o usunięcie, banery…) zamykają się z dymkiem „<część> po błędzie widoku (…)”. Wybór: teksty FI
   (T707), dopasowane do słownika RD. Alternatywa: makiety do wyboru. Cofnięcie: zdjęcie `ErrorBoundary`/`WindowBoundary` w jednym wydaniu.
   Wg profilu R17/R4 (FI T707, D1042) – do przejrzenia, z jawną odpowiedzią.

## Pytania na później (klasa c – rekomendacja pierwsza)

1. Druga 02:xx w modelu planu (CZ-1). Czy dodać pole bloku `startPick: 'second'` i wybór „pierwsza / druga” w polach godziny?
   **Rekomendacja: nie.** To jedna godzina w roku, a zmiana formatu i pól jest ryzykowna. Wystarczy poprawka „teraz” (D1087).
2. Minuta kalibracji „felt” po en-1 (T3605/T3609, 31/29 → 30/30). **Rekomendacja: zostawić** – kafelek, energia i dowody liczą tę samą minutę (D1042).
3. DA-2, część „historia jeszcze nie przyszła”. Czy zwykłe kopie konfliktowe bez pliku mają czekać jak `-IPHONE-`?
   **Rekomendacja: tak, osobnym zadaniem** (zmiana testu i zachowania telefonu).
4. „Zostaw moje” przy bloku usuniętym gdzie indziej. Dziś pytanie znika, zmiana trafia do Historii i nic o tym nie mówi.
   **Rekomendacja: dodać dymek** „<dzień>: tego bloku już nie ma (usunięty na innym komputerze) – Twoja zmiana jest w Historii.”
   z przyciskiem „Historia” (`openHistoryOf`, wzór `PhoneKeptNotice`, D889). Alternatywa: „Zostaw moje” przywraca blok z Historii z Twoją zmianą.
5. Powrót telefonu na pierwszy plan przy dławieniu (#5, FI `throttledUntil`). **Rekomendacja: czekać do końca `Retry-After`, ale tylko przy
   429/503** (zmienia T4089/T4092 „od razu także po nieudanym”).
6. `hub.resolve` przy „removedElsewhere” i zajętej historii (EBUSY) odtwarza rekord z samych Twoich pól.
   **Rekomendacja:** zostawić pytanie z tekstem „Nie mogę teraz odczytać historii tego rekordu – spróbuj za chwilę.”.
7. Ustawienia → Aktualizacje → „Stan” mówi „pobieram…” bez procentu, a baner pokazuje procent.
   **Rekomendacja: dopisać „pobieram… N %”** (to samo słowo co baner).

## Uwagi na później

- `placesOf` pomija bufor dekompresji po kotwicy (T2458: okno nie zna buforów przed ułożeniem dnia). Fakt z „Dodaj jako zrealizowane”
  bloku „po bloku” stoi zaraz za kotwicą, a „Potwierdź minione” (`plannedSpan`) stawia go za buforem. Fakt nie nachodzi na żaden bieg,
  ale bufor po zapisie może zostać bez miejsca. Pełna zgodność wymaga symulowania buforów w oknie.
- `folders.ts`: jeden folder, którego `.presence` stale odpowiada 423/5xx, przerywa każde szukanie (runda 3). `readJson` w `describe`
  przy 5xx chowa jedno urządzenie. Do decyzji: folder z „urządzenia nieznane”, bez sortowania jako nowy.
- Starsze wersje RD na innych komputerach przycinają historię według starej zasady (40 łącznie, razem z `KEPT_MARK`), dopóki się nie zaktualizują.
- OK-1, scenariusz C: klik paska pulpitu przy rozwiniętym „⋯” zalicza tylko linie złożone. Poprawka wymaga nowego pola w kontrakcie IPC.
- CO: przy częściowej odmowie `undoRemove` grupowe „Usuń” każe Ctrl+Z mówić „Cofnięto”. „Cofnij” kosztu podkategorii „na stałe” – data zapisu a dzień cofnięcia.
- AK-5: specyfikacja (l. 839–841) mówi, że pomocnik „zwalnia wszystko i kończy się”, a kod tylko zwalnia.
  Po odpowiedzi strażnika nic nie jest rozsyłane. `readSharedSync` blokuje do ~750 ms.
- TE-5: przejście w tło nie przerywa odświeżenia tokenu ani `children`/`item`. Bez `beginBackgroundTask` (natywne) iOS może zawiesić wysłanie.
  `signOut` bez harmonogramu nic nie wysyła (FI `sendOnce`).
- `check-code`: `GUARDED_LOOKBEHIND` to dokładne teksty marked 17, więc aktualizacja marked znów zapali sprawdzenie.
  `ci.yml` nie ma `permissions:` w zadaniach Windows i iOS, akcje są na tagach, nie na SHA.
- Log „config.json przeczytany – zmiany z tej sesji zapisane” bywa nieścisły przy odrzuconym zapisie.
- Granica błędów: `text-danger` na przezroczystym pasku pulpitu – kontrastu nie sprawdzono. `BottomNav` telefonu nie ma własnej granicy.
- Pomocnik `lay` w `tests/unit/calendars.test.ts` naśladuje kolejkę bez nowej bramki `intoGoneItem`.
- Reguły blisko limitu 20 KB: `sprawy.md` (19,9), `energia.md`, `telefon-ekrany.md` (20,0), `interfejs.md` (19,8), `zmiany-grupowe.md`.
- AK-5 kompilowane lokalnie: `dotnet-sdk-8.0` doinstalowany tylko w tym kontenerze. Jeśli budowa pomocnika ma być stałym krokiem
  sesji w chmurze, trzeba go dodać do skryptu środowiska.

## Propozycje punktów odbioru (tylko to, czego testy nie widzą)

- **AK-1:** wyłącz „Regulated Day Guard” w Menedżerze zadań → Autostart. Przy pobranej wersji wyloguj się i zaloguj.
  Aplikacja startuje normalnie, instalacja idzie dopiero przy wyjściu.
- **AK-2:** baner „Pobieram wersję X: N %” rośnie w trakcie pobierania.
- **AK-5:** w bloku z blokadą usypiania uśpij laptopa na ponad 1 min i wybudź. Zaraz po wybudzeniu w `helper.log` nie ma
  „zwolniona: aplikacja nie podała stanu od 30 s”.
- **AK-6 (opcjonalnie):** przy zadaniu „scheduled” usuń `update\<X>\rd-guard.exe`. W logu „skopiowana z folderu instalacji”, instalacja się kończy.
- **OK-2:** na pasku jest „Dalej?”. Otwórz panel z ikony, po 3 s zamknij Esc – w logu dnia `question.seen` z `panel`. Tak samo po otwarciu z powiadomienia bez fokusu.
- **DA-4:** przywróć kopię folderu do nowego miejsca przy odłączonym starym. Na drugim komputerze nie pojawia się pusty stary folder z `.moved.json`.
- **DA-1:** dwa komputery. Na B usuń blok, na A (bez synchronizacji) dopisz mu notatkę, wznów. Na A pojawia się pytanie.
  Po „Zostaw moje” pytanie znika, w Historii dnia jest „wersja z konfliktu” z notatką, a w pliku nie ma bloku bez id.
- **#13:** ustaw `rd.json` na „Tylko do odczytu” i zmień coś. Pojawia się komunikat o atrybucie, po zdjęciu atrybutu zmiana się zapisuje.
  Tak samo z `%APPDATA%\Regulated Day\config.json` i zoomem: po zdjęciu atrybutu i ponad 5 s zoom zostaje po restarcie.
- **#3/#6:** wymuszony błąd widoku (wersja deweloperska) w oknie, na pasku, w panelu i w „Do Skrzynki”. Zamiast pustego okna jest czytelny ekran albo linia z „Spróbuj ponownie”.
- **CZ-3:** 27.03.2027, panel bloku: wpisz 2:30 w „Godzina początku” i „Koniec”. Pod polem komunikat, godzina bez zmian.
  To samo w „Tydzień”, „Zaplanuj…” i „Do Skrzynki” („Raport @27.03.2027 2:30”).
- **CO-2:** zaparkuj biegnący blok, potem „Przenieś na…” jutro. Dymek „Przeniesiono: X (reszta) na … · Cofnij” cofa oba dni.
  Po grupowym „Zaparkuj”, przeniesieniu reszty i Ctrl+Z blok nie biegnie znowu.
- **DZ-1:** „Skopiuj ten dzień do…” jutro, dodaj blok w jutrze, Ctrl+Z. Jutro bez zmian, dymek „1 dzień zmieniony od tego czasu – został”.
- **iPhone:** tryb samolotowy w trakcie odświeżania tokenu – „Brak połączenia” najpóźniej po ~60 s. „Wyloguj” przy dławieniu odpowiada
  po ~15 s. Po wylogowaniu nie zostają powiadomienia RD (poza ostrzeżeniem o podpisie). Zdarzenie dopisane tuż przed przełączeniem
  aplikacji pojawia się na komputerze. CI: zadanie `ios` zielone z krokiem „Phone's built web app reads on iOS 16.0”.
