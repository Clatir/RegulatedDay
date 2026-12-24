---
paths:
  - "src/mobile/authStore.ts"
  - "src/mobile/native.ts"
  - "src/mobile/platform.ts"
  - "src/mobile/phone.ts"
  - "src/mobile/main.tsx"
  - "src/mobile/app/Connect.tsx"
  - "src/mobile/app/SignOut.tsx"
  - "src/mobile/app/PhoneSettings.tsx"
  - "src/mobile/host/host.ts"
  - "ios/App/App/**"
---

# Telefon – logowanie, start, wylogowanie, wtyczka RdNative (TELN2, T4447–T4459, T4660–T4679, T4730–T4744)

- Wtyczka `RdNative` (`ios/App/App/RdNative.swift`, dopisana w `project.pbxproj`): rejestruje ją `RdBridgeViewController.capacitorDidLoad`
  (`SceneDelegate` – korzeń okna); JS – `native.ts` (`registerPlugin` leniwie: testy z atrapą `@capacitor/core` bez niego działają). Metody:
  `secretGet/Set/Remove` (pęk kluczy, `AfterFirstUnlockThisDeviceOnly`), `openExternal` (`UIApplication.open`), `signing`
  (`ExpirationDate` z `embedded.mobileprovision`). Nowa metoda – w `pluginMethods` Swift i w `RdNativePlugin`; Swift bez zależności,
  kompiluje go tylko CI (`ios`); bez nowych pakietów npm.
- Token (P-37, T4447): `authStore(kv, secret)` (`authStore.ts`) – w pęku kluczy (`Platform.secret`) `clientId`, `refreshToken` i konto
  tokenu (T4675: `get`/`account()` biorą konto z wpisu, gdy go podaje); czyje to konto – też `rd.phone.account` w `kv`, zapisywane przed
  tokenem (T4458: wraca z kopią zapasową razem z folderem, pęk nie – `signIn` sprawdza konto przez `account()`, T4183). Zapis do pęku
  nieudany (np. brak uprawnienia w podpisie AltStore) – `rd.phone.auth` w `kv` z ostrzeżeniem; `get` czyta najpierw `kv` (nowszy, T4459).
  `set(null)`: najpierw znak `rd.phone.signedOut`, potem usunięcie kopii z `kv`, potem pęk; znak zdejmowany tylko po usunięciu z pęku –
  gdy pęk odmawia, zostaje nad tokenem w pęku (`get` daje null, `settleSecret` ponawia usunięcie; T4660, T4674, T4735). Znak się nie
  zapisał: pęk, potem kopia z `kv`; pęk odmawia – wylogowanie pada, logowanie zostaje całe (T4742). Odczyt bez zmian:
  kopia z `kv`, znak, pęk – przerwane wylogowanie nigdy nie wskrzesza starszego tokenu z pęku. Logowanie przy znaku: token najpierw do `kv`, potem zdjęcie znaku, potem pęk –
  przerwanie nigdzie nie kasuje nowego tokenu (T4674). `settleSecret` przy starcie (`startPhone`): `rd.phone.auth` z Preferences
  przeniesiony do pęku (i znak zdjęty); konto z wpisu pęku przepisane do `rd.phone.account`, gdy go brak albo inne (T4676); brak
  znacznika `rd.phone.secret` = nowa instalacja – pęk (przeżywa usunięcie aplikacji) wyczyszczony. Przeglądarka i testy – bez `secret`.
- Wylogowanie (D835, D850, T4448): jeden `SignOutButton` (`app/SignOut.tsx`; ekran folderu `phone-folder-signout`, Więcej → Telefon
  i synchronizacja `phone-signout`; razem z logowaniem znika dziennik synchronizacji – `SyncLog.clear`, też `giveUpCopy('signout')`, T4806): bez folderu – od razu; inaczej pierwsze dotknięcie pyta (`-confirm`: `changesLost` – „1 zmiana
  przepadnie” – albo „kopia folderu zniknie”) z „Anuluj” (`-cancel`, D876, T4747); własnego „Zaloguj ponownie” nie ma – jest jeden na
  ekranie (baner okna, przycisk ekranu folderu; T4746). `signOut({ lose })` robi ostatni przebieg i zwraca nową liczbę, gdy zmian jest więcej
  niż pokazano (przycisk pyta znowu); `null` – wylogowany (przeładowanie). `pendingChanges` = `engine.pending()` + `host.unsentHere()`
  (kolejka z czekającymi na odpowiedź i zdarzenia dziennika spoza logu) – może być większa niż liczba linii synchronizacji (T4365).
  Pytanie wylogowania i `signOut` liczą też `linksWaiting` – niezapisane linki (D1128, `link-skrzynka.md`); czekający link pyta też bez folderu.
  Dryf FI #5, #7, #15: przebieg przed pytaniem (`signOut({ lose })`, inny folder w `chooseFolder`) – `syncBeforeLeaving` = `scheduler.syncWithin(SIGN_OUT_WAIT_MS)` (15 s;
  potem czekanie na OneDrive przerwane, liczone, co zostało); `await tokens.forget()` czeka na zapis odnowionego tokenu w toku (`TokenSource.writing`; `adopt` też – usunięcie
  albo nowe logowanie jest ostatnim zapisem magazynu); ostatni krok przed przeładowaniem (też `giveUpCopy('signout')`) – `clearDelivered` (dostarczone folderu – `getDeliveredNotifications` +
  `removeDeliveredNotifications`; ostrzeżenie o podpisie `signing:` – `isSigningKey` – zostaje, D861/T4738; najwyżej `CLEAR_DELIVERED_MS`, odmowa tylko w logu).
- Logowanie wygasłe, szukanie folderu (D841, T4449): `PhoneState.expired` (odmowa poza przebiegiem) i `sync.state` „auth” – oba ustawia
  `authLost` (T4746), tekst `SIGN_IN_AGAIN_TEXT` (T4745); `signInNeeded(s)` (`auth` albo `expired`) czytają baner okna i ekran folderu.
  Ekran folderu: szukanie nieudane (`found` null) – „Szukaj ponownie” (`phone-folder-search`), przy odmowie jeden „Zaloguj ponownie”
  (`phone-folder-signin`); `searchAgain` przy powrocie na pierwszy plan; pierwsze pobranie przy `auth` – `phone-first-signin`, `signIn`
  w fazie `first-sync` wznawia `firstSync`. `expired` zdejmuje `signIn`, udany przebieg harmonogramu (jego `syncing` → `idle`, `was` – nie
  stan ekranu z `SyncShow`), udana pierwsza kopia i udane szukanie (`authBack` – „auth” spoza przebiegów, własne harmonogramu zostaje, potem linia ze stanem
  harmonogramu – T4823; T4677, T4746, T4790); nieudane szukanie ani nieudana pierwsza kopia go nie zdejmują (kopia przy `expired` – „auth”; T4790, T4822), wynik szukania wyprzedzonego nowszym pomijany (`searchTurn`), „Zaloguj ponownie”
  ekranu folderu nie w trakcie szukania (T4791); przy liście ze zmianami niewysłanymi – przy „auth” przebiegu jedyny przy liście, przy `expired` pod listą obok „Spróbuj ponownie”;
  przy potrzebie logowania nigdy „Połącz – … przepadną” (T4799, T4824). `RootGoneError`
  na ekranach łączenia – `ROOT_GONE_TEXT` („dotknij „Inny folder”” – T4793). Nieudane wylogowanie – `signOutFailed` (T4794). Ponawianie 5xx/429 –
  `GraphClient.request` (do 4 razy; `Retry-After` > 120 s – od razu, ekrany łącznie ≤ 30 s, TE-2 – `telefon-sync.md`).
- Start nieudany (D852, T4450): faza `failed` (`startFailed` z `catch` w `main.tsx`) – `StartFailedScreen`, „Spróbuj ponownie” (`retryStart`
  = przeładowanie); kopia folderu i zmiany nie są usuwane. Odczyt kopii najwyżej `LOAD_WAIT_MS` (60 s); bez odpowiedzi – `SlowLoadError`,
  nieliczony: sam „Spróbuj ponownie” (T4821). D890 (T4664): zdanie o kopii tylko przy `rd.phone.folder`; licznik
  `rd.phone.startFailures` (udany `startPhone` go zdejmuje) – od drugiej próby `phone-start-other` / `phone-start-signout` z ostrzeżeniem,
  pierwsze dotknięcie pyta (`-confirm`, „… – kopia folderu zniknie z telefonu”, z „Anuluj” `-cancel` – T4795), w trakcie przyciski nieczynne – po udanym aż do
  przeładowania (`giveUpCopy` zwraca `true`; T4673, T4734): `giveUpCopy` – znak `rd.phone.dropCopy`, `host.close` (najwyżej
  `GIVE_UP_CLOSE_MS`), zerowanie licznika `rd.phone.dropFailures` (T4743), usunięcie `rd.phone.folder` (nieudane zdejmuje znak – T4671),
  dopiero potem wylogowanie (nieudane: znak zostaje, przyczyna na ekranie, bez przeładowania – T4731), przeładowanie. `storage` przy
  znaku czyści IndexedDB przed odczytem (najwyżej `DB_WAIT_MS`, T4744) i zwraca `dropped`; `start` woła `host.forgetCopy` dopiero po
  `host.load` (znaki dni + plan iOS z samym podpisem – T4730, T4732, T4737), potem zdejmuje znak i licznik. Błąd czyszczenia = nieudany
  start (T4672), licznik `rd.phone.dropFailures`; od `DROP_CLEAR_TRIES` (2) albo licznik niezapisany (T4743) – `deletePhoneDb`
  (`blocked` czeka – T4741) i nowa baza, każde najwyżej `DROP_DELETE_MS` (T4740); i to nieudane – lustro w pamięci z `memoryOnly`
  (`MemoryOnlyBanner` `phone-memory-only` w `Frame` i `Shell`, `MEMORY_ONLY_TEXT`), znak zostaje (T4733). Baza się nie otwiera
  (błąd albo `DB_WAIT_MS`) – też `memoryOnly`, ze znakiem porzucenia też `forgetCopy` (T4739). Otwarta baza idzie dalej przez `PhoneDb`
  (`inDb`, reguły `telefon-sync.md`); porzucenie zdejmuje też `rd.phone.copied`/`copyGone` (T4782, T4780).
- Stary dzień bez sieci (D854, T4451): `ensureLogs` przy odczycie z granicą nie odmawia, gdy logi dnia były w lustrze w całości przed
  pobieraniem (`logsWhole` przed `fetch`, T4457: logi w folderze dnia i brak znaku `rd.phone.partialLogs` – dzień znaczony przed
  pobraniem, zdejmowany po pobraniu bez odmów; też w „Pobierz”, które dni ze znakiem proponuje znowu; T4667; `close` zostawia znaki
  i `rd.phone.noLogs`, usuwa je `forgetCopy` dopiero z kopią – `forgetMirror` po `vfs.reset`, `start` przy porzuceniu; T4730, T4737), a pobieranie padło na
  cokolwiek poza odmową pliku (T4668; 424 `noDownloadUrl` to nie odmowa); log odmówiony (`failed`, 403/423) – odmowa zawsze (T4088),
  „OneDrive odmówił N z logów dnia …” (T4669). Dzień nie trafia do `fetchedDirs` (następny odczyt z siecią pobiera go znowu).
- Dotknięcie powiadomienia (D859, T4453): `tapped` – „Dziś” bez panelu linii, `sighting` na 10 min; `sight()` przy każdym widoku paska:
  `widget.notificationSighting(line)` → `hub.seen(ids, 'notification')` (też gdy folder otwiera się po dotknięciu).
- Adresy (D860, T4454): `openNative` – http(s) w `Browser`, inne (`mailto:`) – `RdNative.openExternal`; nic nie otworzyło – `NO_APP_TEXT`;
  odrzucenie wtyczki (angielski tekst) – `OPEN_FAILED_TEXT` (T4665).
- Podpis AltStore (D861, T4455): `Platform.signingExpiry` → `HostDeps.signing` (`readSigning` w `load` i przy każdym `toForeground` – D891,
  T4662; zmiana – `phoneOut` i nowy plan; błąd – znany termin zostaje, T4670) → `host.signingExpiry`; `givePlan` dokleja `signing:<chwila>` dobę przed
  (`SIGNING_AHEAD_MS`; z dźwiękiem, „Podpis RD może wygasnąć jutro” / „Jeśli AltStore go nie odświeżył, otwórz AltStore.”, tylko przy
  `notifyOn` i przyszłej chwili – plan daje otwarty folder, a bez kopii folderu `planNow` sam podpis, T4738); `signingLine` – „Podpis ważny do …” (`phone-signing`, czerwony w ostatniej
  dobie). Bez profilu – nic.
- Zgoda na powiadomienia (D892, T4661): pyta tylko karta (`askNotices` → `permission` platformy); `show` i `plan` natywne sprawdzają
  `checkPermissions` (nigdy `requestPermissions`); `givePlan` bez `granted` daje iOS pusty plan i nie wpisuje nic do `planned`. `show`
  = false nie jest odmową: `notifyNow` czyta wtedy `permissionState` – karta zostaje przy „prompt”, zdanie o odmowie tylko przy „denied” (T4748);
  „granted” zdejmuje `noticesBlocked` od razu (T4798).
- Testy: `tests/mobile/phone-auth-storage`, `platform-native`, `phone-signout-folder`, `phone-signout-screens`, `phone-first-connect`,
  `phone-start-failed`, `host-old-day-offline`, `host-notice-tap`, `host-signing`, `phone-settings-signing`, `host-close` (T4445, T4446),
  `notice-permission` (D892); przegląd r2 – T4679, r3 – T4736, r4 – T4744.
