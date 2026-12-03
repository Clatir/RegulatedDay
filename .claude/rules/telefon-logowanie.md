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

# Telefon – logowanie, start, wylogowanie, wtyczka RdNative (TELN2, T4447–T4459, T4660–T4666)

- Wtyczka `RdNative` (`ios/App/App/RdNative.swift`, dopisana w `project.pbxproj`): rejestruje ją `RdBridgeViewController.capacitorDidLoad`
  (`SceneDelegate` – korzeń okna); JS – `native.ts` (`registerPlugin` leniwie: testy z atrapą `@capacitor/core` bez niego działają). Metody:
  `secretGet/Set/Remove` (pęk kluczy, `AfterFirstUnlockThisDeviceOnly`), `openExternal` (`UIApplication.open`), `signing`
  (`ExpirationDate` z `embedded.mobileprovision`). Nowa metoda – w `pluginMethods` Swift i w `RdNativePlugin`; Swift bez zależności,
  kompiluje go tylko CI (`ios`); bez nowych pakietów npm.
- Token (P-37, T4447): `authStore(kv, secret)` (`authStore.ts`) – w pęku kluczy (`Platform.secret`) tylko `clientId` i `refreshToken`;
  czyje to konto (`account`, `accountId`) – `rd.phone.account` w `kv` (T4458: wraca z kopią zapasową razem z folderem, pęk nie – `signIn`
  sprawdza konto przez `account()`, T4183). Zapis do pęku nieudany (np. brak uprawnienia w podpisie AltStore) – `rd.phone.auth` w `kv`
  z ostrzeżeniem; `get` czyta najpierw `kv` (nowszy, T4459). `set(null)`, gdy pęk odmawia usunięcia – znak `rd.phone.signedOut` (`get`
  daje null, `settleSecret` ponawia usunięcie, logowanie zdejmuje znak; T4660). `settleSecret` przy starcie (`startPhone`): `rd.phone.auth`
  z Preferences przeniesiony do pęku; brak znacznika `rd.phone.secret` = nowa instalacja – pęk (przeżywa usunięcie aplikacji) wyczyszczony.
  Przeglądarka i testy – bez `secret`, jak dotąd.
- Wylogowanie (D835, D850, T4448): jeden `SignOutButton` (`app/SignOut.tsx`; ekran folderu `phone-folder-signout`, Więcej → Telefon
  `phone-signout`): bez folderu – od razu; inaczej pierwsze dotknięcie pyta (`-confirm`: „N zmian przepadnie” albo „kopia folderu zniknie”,
  przy `auth` albo `expired` i zmianach – też „Zaloguj ponownie”, T4663). `signOut({ lose })` robi ostatni przebieg i zwraca nową liczbę, gdy zmian jest więcej
  niż pokazano (przycisk pyta znowu); `null` – wylogowany (przeładowanie). `pendingChanges` = `engine.pending()` + `host.unsentHere()`
  (kolejka z czekającymi na odpowiedź i zdarzenia dziennika spoza logu) – może być większa niż liczba linii synchronizacji (T4365).
- Logowanie wygasłe, szukanie folderu (D841, T4449): `PhoneState.expired`, `connectMessage`/`EXPIRED_TEXT`; ekran folderu: szukanie
  nieudane (`found` null) – „Szukaj ponownie” (`phone-folder-search`) i przy wygaśnięciu „Zaloguj ponownie” (`phone-folder-relogin`);
  `searchAgain` przy powrocie na pierwszy plan; pierwsze pobranie przy `auth` – `phone-first-signin`, `signIn` w fazie `first-sync`
  wznawia `firstSync`. Ponawianie 5xx/429 – `GraphClient.request` (do 4 razy).
- Start nieudany (D852, T4450): faza `failed` (`startFailed` z `catch` w `main.tsx`) – `StartFailedScreen`, „Spróbuj ponownie” (`retryStart`
  = przeładowanie); kopia folderu i zmiany nie są usuwane. D890 (T4664): zdanie o kopii tylko przy `rd.phone.folder`; licznik
  `rd.phone.startFailures` (udany `startPhone` go zdejmuje) – od drugiej próby `phone-start-other` / `phone-start-signout` z ostrzeżeniem:
  `giveUpCopy` – znak `rd.phone.dropCopy` (`storage` czyści IndexedDB przed odczytem), `host.close`, bez folderu (i logowania), przeładowanie.
- Stary dzień bez sieci (D854, T4451): `ensureLogs` przy odczycie z granicą nie odmawia, gdy logi dnia były w lustrze przed pobieraniem
  (`logsHere` sprawdzane przed `fetch`, T4457), a pobieranie padło na `NetworkError`/`AuthError`/`SignInError` (`unreachable`); log odmówiony
  (`failed`, 403/423) – odmowa zawsze (T4088). Dzień nie trafia do `fetchedDirs` (następny odczyt z siecią pobiera go znowu).
- Dotknięcie powiadomienia (D859, T4453): `tapped` – „Dziś” bez panelu linii, `sighting` na 10 min; `sight()` przy każdym widoku paska:
  `widget.notificationSighting(line)` → `hub.seen(ids, 'notification')` (też gdy folder otwiera się po dotknięciu).
- Adresy (D860, T4454): `openNative` – http(s) w `Browser`, inne (`mailto:`) – `RdNative.openExternal`; nic nie otworzyło – `NO_APP_TEXT`;
  odrzucenie wtyczki (angielski tekst) – `OPEN_FAILED_TEXT` (T4665).
- Podpis AltStore (D861, T4455): `Platform.signingExpiry` → `HostDeps.signing` (`readSigning` w `load` i przy każdym `toForeground` – D891,
  T4662; zmiana – `phoneOut` i nowy plan; błąd = null) → `host.signingExpiry`; `givePlan` dokleja `signing:<chwila>` dobę przed
  (`SIGNING_AHEAD_MS`; z dźwiękiem, „Podpis RD może wygasnąć jutro” / „Jeśli AltStore go nie odświeżył, otwórz AltStore.”, tylko przy
  `notifyOn` i przyszłej chwili – plan daje tylko otwarty folder); `signingLine` – „Podpis ważny do …” (`phone-signing`, czerwony w ostatniej
  dobie). Bez profilu – nic.
- Zgoda na powiadomienia (D892, T4661): pyta tylko karta (`permission` platformy); `show` i `plan` natywne sprawdzają `checkPermissions`
  (nigdy `requestPermissions`); `givePlan` bez `granted` daje iOS pusty plan i nie wpisuje nic do `planned`.
- Testy: `tests/mobile/phone-auth-storage`, `platform-native`, `phone-signout-folder`, `phone-signout-screens`, `phone-first-connect`,
  `phone-start-failed`, `host-old-day-offline`, `host-notice-tap`, `host-signing`, `phone-settings-signing`, `host-close` (T4445, T4446),
  `notice-permission` (D892).
