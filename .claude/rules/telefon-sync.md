---
paths:
  - "src/mobile/sync/**"
  - "src/mobile/vfs/**"
  - "src/mobile/phone.ts"
  - "src/mobile/banners.ts"
  - "tests/mobile/sync*.test.ts"
  - "tests/mobile/vfs*.test.ts"
  - "tests/mobile/idb*.test.ts"
  - "tests/mobile/scheduler.test.ts"
  - "tests/mobile/http-timeout.test.ts"
  - "tests/mobile/phone-storage*.test.ts"
  - "tests/mobile/phone-first-copy.test.ts"
  - "tests/mobile/history-sync.test.ts"
  - "tests/mobile/storage-message.test.ts"
  - "tests/mobile/fakeGraph.ts"
  - "tests/mobile/fakeIdb.ts"
---

# iPhone: synchronizacja z OneDrive i lustro (T4000–T4099, T4400–T4439, T4680–T4689, T4700–T4729, T4750–T4752, T4778–T4781)

Reszta telefonu – reguły `telefon.md`.

- Synchronizacja `sync/` (Graph): zakres lustra `mirrored` (T4063 – 98 dni logów, `.history/.removed/`, załączniki na
  żądanie; wersje rekordów `.history/<rodzaj>/<id>/` – nazwy z delty w `historyIndex` (kv na rekord – T4719), treść na żądanie, wysyłane – D837, T4686),
  pliki jednego urządzenia z `If-Match` znanej wersji (412 → `joinOwn`, T4402), bez znanego elementu – jako nowy plik
  (`newOnly`, 409 → łączenie, nigdy `replace` bez `If-Match` – T4424), rekordy z `If-Match`, `push` – od najstarszej zmiany, własna
  obecność `.presence/` na końcu (po logach, T4045), konflikt → `-IPHONE-<czas>` (T4064; pytanie o nią – `dane.md`, D836), 404 delty = `RootGoneError` (T4065).
  Logowanie PKCE, `regulatedday://auth`, klient `VITE_RD_CLIENT_ID` (T4066, T4069). Wybór folderu – `sync/folders.ts` (D811, T4067; trafienie liczy się tylko z `rd.json` wciąż w folderze, trwała odmowa – 4xx poza 401/408/423/429, `lasting` – pomija trafienie (`asked`), a przy liście `.presence` daje folder bez urządzeń; 5xx/423/408/sieć/logowanie/dławienie przerywają szukanie; dryf FI #19).
  Pobranie: drzewo folderów tylko z udanym końcem, pliki rozstrzygane po id (T4070–T4072); błąd jednego pliku pominięty i zgłoszony,
  pobranie ponawiane (`retryDownloads`), > 4 MiB – sesja wysyłania (T4073, T4074); własny plik z niewysłaną zmianą – bajty telefonu
  przy zgubionej odpowiedzi, inaczej log łączony liniami (T4086); przeniesienia dwufazowe, cel z niewysłaną zmianą – kopia lub
  łączenie (T4083, T4084); `retryDownloads` z `rel` i `replaced` (T4085; zastąpiony, który wrócił – w delcie, przeniesiony albo nie
  na `rel` – zostaje, T4091); 412 z tym samym cTag – bez kopii (T4077); `fetchDir` → `{ files, failed }` (T4088).
- D1061 (T6083): telefon pyta co `FRONT_ASK_EVERY_MS` (10 s, `intervalMs`); `start()` zwraca obietnicę pierwszego przebiegu – `phone.ts`
  `foreground` → `show.back()` … `backDone()` („Sprawdzam zmiany…” od razu, pole `checking` tylko w stanie pokazywanym).
- Harmonogram (`scheduler.ts`): `syncNow(force = true)` – start, powrót, „teraz”, `resume` od razu także po nieudanym; interwał,
  zmiana i ponowienie (`false`) czekają na `nextAllowedAt` (T4089, T4092); `stop()` czeka na trwający przebieg; obietnica `syncNow`
  kończy się z przebiegiem zamówionym (w trakcie innego – z następnym), po `stop()` zamówiony w trakcie już nie rusza (T4093).
  Po nieudanym pobraniu i tak `push` (`sendsAnyway`: nie przy braku sieci, logowania, folderu ani ograniczeniu żądań – 429, 503 z
  `Retry-After`, `isThrottled` – T4415, T4431); nieudane `beforeRun` – bez `push`, chyba że `sendsUnready` (telefon: `StorageError`,
  T4432); tło – `syncNow(true, true)` (najpierw `push`, T4416). Stan przebiegu zbiera `copies`, `failed` i `left` z pobrania i wysłań
  (też przy błędzie – `UnkeptPushError.result`, T4423; zbiornik `RunSink` – T4701; pominięte raz na ścieżkę – T4706). Przerwa
  `pause()`: po błędzie, po przebiegu z samymi `uploadTimeout` (T4700), przy ograniczeniu ≥ `Retry-After` (T4710). `onError(e, rel)` →
  dziennik `syncLog.ts` (D840, T4680). Tło w trakcie przebiegu (TE-5): `syncNow(true, true)` przerywa jego pobieranie (sygnał `cut` →
  `PullCutError` przy stronach delty i pobraniach – żądania w toku porzucone, nic z pobrania nie zapisane), przebieg wysyła od razu i
  kończy się bez błędu i przerwy, potem zamówiony; po powrocie w trakcie (`turn`) – zwykłe „teraz”, bez przerywania.
- Czekanie na OneDrive (TE-2, wzór FI T574/T687): 429/503 z `Retry-After` > `RETRY_WAIT_MAX_S` (120 s, liczby albo data HTTP) – odpowiedź od
  razu (przerwa harmonogramu ≥ `Retry-After`), inny 5xx – najwyżej 120 s; każdy silnik ma własny `Sleeper` (`graph.withSleep`, opcja
  `sleeper` harmonogramu): `stop()` przerywa czekanie (`SleepCut` – żądanie oddaje odpowiedź), `start()` wznawia; pierwsza kopia –
  `firstSleeper`, przerywany w `stopSync`; klient ekranów `c.graph` i sonda logowania – `maxWaitS` = `SCREEN_WAIT_MAX_S` (30 s łącznie).
  Odmowa (412/409) ponowionego po 5xx PUT (`resent`, FI T637–T638) – skrót zostaje w `sent` do odczytu wersji w `resolveConflict` (brak
  kopii z samym sobą). `resolveConflict` bez elementu zdejmuje stare id z `byId` (TE-4). `capacitorHttp` (token na iPhonie) – limit jak
  `fetchHttp` (`connectTimeout`/`readTimeout` + własny zegar, `TimeoutError`; TE-1, FI T685).
- Pamięć telefonu (P-1, P-3, D834): ścieżka odrzucona przez IndexedDB wraca – we własnej transakcji, z kolejnymi zapisami najwyżej
  `RETRY_WITH_WRITES` razy, potem przy `flushed()` (T4400, T4419); `pull`/`push` zapisują foldery, link i `lastPush` dopiero po
  `flushed()` (T4401); kroki synchronizacji zmieniają najpierw pamięć, błąd bazy ich nie zatrzymuje (`memoryFirst`), znaki wysłania
  bez czekania, koniec `push` → `UnkeptPushError` (T4420); `fetchItems` nie odrzuca za niezwiązany zapis (T4425). Jedno połączenie
  `PhoneDb` otwierane ponownie, `StorageError` po polsku, utrata pamiętana `LOST_RETRY_MS`, `retry()` przed przebiegiem i po powrocie
  (T4403, T4421); `phone.ts` – `StorageError` z `init` bez owijania, własne pole `storageBar` (pasek `STORAGE_RESTART`, gdy nic nie
  czeka; gaśnie po przebiegu zakończonym `idle`; tylko po utracie – `ctx.storage` `lost`; baza nieotwarta przy starcie to sam baner `memoryOnly`
  D896, bez paska – T4779; w powłoce `StorageBanner` pod nim – T4778) – T4404, T4405, T4427. Rekordy: `base`/`sent` (SHA-1) – wersja z OneDrive równa jednej
  z nich to nie zmiana innego urządzenia, bez kopii (wpis bez elementu – `sent`; odmowa wysłania przywraca wcześniejszy `sent`;
  nagrobek też przy samym `sent`); `GraphClient.read` – meta przeczytanej wersji (T4406, T4407, T4422, T4426).
- Wyścigi i zakres (T4408–T4418, T4428–T4436): zapis synchronizacji w turze kolejki (`applyExternal` → `queue.exclusive`), zmiany pamięci
  jednego pliku naraz, IndexedDB po nich; 412 usunięcia z tym samym cTag – DELETE ponowiony; delta – ostatnie wystąpienie id, bez
  znanego rodzica nic nie znika (link stoi). Nowy folder bez plików w delcie – `children` (odmowa 4xx – folder pominięty, link stoi;
  więcej niż `NEW_FOLDERS_LISTED` – pełna lista, T4430). Pełna lista co dobę (`lastFull`; nieudana – następna po `FULL_RETRY_MS`, w tym
  czasie zapisany link – T4428; wiele nowych folderów też przez `fullAllowed`, w przerwie bez nich – T4703), zdejmuje foldery, których
  nie ma (T4429); odmowa podfolderu cofa nowy folder z delty (T4702). `fetchHttp` – limit 60 s + 1 s na 4 KiB treści, `TimeoutError`
  (duży plik wysłany za wolno – błąd pliku tylko `UploadBodyTimeout` i raz na wysłanie, T4433, T4700; `/content` – brak połączenia,
  nie 424, T4434); pula pobrań staje po 1. błędzie. `retryAfterOf` nieczytelne – null (T4708).
- D885 (T4435, T4436): brak pliku pod ścieżką przy wysłaniu ze znanym elementem – szukany po id i rodzicach aż do folderu danych
  (`inFolder`, zawsze z OneDrive); w folderze – zmiana czeka na pobranie, usunięcie idzie na niego; poza nim albo w Koszu – zmieniony
  rekord/ustawienia nie wraca: kopia `-IPHONE-` obok (`leaveCopy`), rekord znika z lustra, `LeftRecord` w `left` → toast `LeftNotice`
  w powłoce. To samo, gdy pobranie zdejmuje zmieniony rekord (`dropRemote`). Własne pliki telefonu – jak dotąd nowy plik. Bez kopii,
  gdy treść = `base` (T4704); folder rekordu też zniknął – wersja `conflict` w historii rekordu, kopii nigdzie (`keepInHistory`,
  `LeftRecord.history`, T4716); usunięcie pliku przeniesionego i zmienionego – nagrobek czeka na pobranie (T4709); czekające
  (`DEFERRED`) nie liczą się do `sent` (T4718). Komputer: kopia `-IPHONE-` rekordu bez pliku → historia, nie rekord (D889, T4439).
- Gr. 3 (T4680–T4689): pierwsza kopia pełna = `rd.json` + `lastPull`, inaczej jej ekran przed „Dziś” (`runFirstSync`, jedna naraz;
  wznowienie przy powrocie i `onOnline` – D838, D855); `navigator.storage.persist()`, kv `rd.phone.copied`/`copyGone` → `COPY_GONE`
  (D851); `storageText` – przyczyna błędu zapisu (D853); `sweep` – pliki na żądanie nieotwierane 30 dni znikają z lustra (D844);
  historia: `RecordHistory.remote` ← `host.historySource` (silnik), `fetched()` przed `list`/łączeniem kopii bez pliku (D837).
- Przegląd gr. 3 (T4711–T4724): `historyKnown()` – bez `historyListed` pełna lista folderu w najbliższym pobraniu (T4711); błąd
  pobrania cofa `historyIndex` (T4712); `COPY_GONE` dopiero po otwarciu folderu (T4717); `UploadBodyTimeout` tylko z HTTP treści
  (`content: true`, T4720); `SyntaxError` w logu bez treści, `JSON Parse error:` ucięty (T4721); `touch` – jeden zapis naraz (T4722);
  `mirroredDir` – foldery wersji (T4723); ścieżka i nazwa wersji – `historyDir`/`historyName` (T4724).
- Runda 3 (T4725–T4729, T4750–T4752): błąd pobrania po zapisie stanu nie cofa pamięci (`PullSaved`: drzewo po `saveFolders`,
  wersje po `setMany` – T4726); nowa kopia `-IPHONE-` w folderze, którego na OneDrive już nie ma – przed wysłaniem do historii
  rekordu (`copyToHistory`, `DEFERRED`; OneDrive sam zakłada foldery ścieżki – T4728); `saveOpened` zdejmuje `openedSaving` w
  obietnicy zapisu (T4729); własna kopia czekająca na komputer – odpowiedź `PHONE_COPY_LATER`, pytanie znika (T4750); `leftText` –
  kopie i historia osobno (T4751); `getUnder` – `IDBKeyRange.bound` (atrapa `fakeIdb` też, T4752).
- Przegląd scalenia TELN1 (T4800–T4808): znaki `rd.phone.copied`/`copyGone` z `catch` (`mark`, `copiedOf` – nigdy nieudany start, T4800);
  ten sam folder po przerwanej kopii – `runFirstSync`, nie `openFolder` (T4801); start: `files.load` najwyżej
  `LOAD_WAIT_MS` (60 s, nieliczony nieudany start – T4821), `lastPull` w `copyDone` – `DB_WAIT_MS` (T4804); `host.online` (D868) liczone tylko na
  końcu przebiegu (T4820) – przebieg „error” przy pamięci odciętej z odpowiedzią OneDrive (`ctx.answers`) dotarł, bez odpowiedzi – bez zmiany (T4803); `host.syncedAt` (T6899, `dane-usuniete.md`) –
  koniec ostatniej całej synchronizacji bez odmówionych plików, zerowany w `stopSync`; `fetchHistory` przepuszcza `FetchesEndedError` → `NOT_READY` w `historyRemote`, `RecordHistory.fetched` go
  nie łapie, `list`/`joinOne` – „nie teraz” (T4805); `startSync` przenosi `lastSync` do harmonogramu (T4808).
