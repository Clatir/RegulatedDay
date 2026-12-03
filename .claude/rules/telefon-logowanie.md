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

# Telefon – logowanie, start, wylogowanie, wtyczka RdNative (TELN2, T4447–T4456)

- Wtyczka `RdNative` (`ios/App/App/RdNative.swift`, dopisana w `project.pbxproj`): rejestruje ją `RdBridgeViewController.capacitorDidLoad`
  (`SceneDelegate` – korzeń okna); JS – `native.ts` (`registerPlugin` leniwie: testy z atrapą `@capacitor/core` bez niego działają). Metody:
  `secretGet/Set/Remove` (pęk kluczy, `AfterFirstUnlockThisDeviceOnly`), `openExternal` (`UIApplication.open`), `signing`
  (`ExpirationDate` z `embedded.mobileprovision`). Nowa metoda – w `pluginMethods` Swift i w `RdNativePlugin`; Swift bez zależności,
  kompiluje go tylko CI (`ios`); bez nowych pakietów npm.
- Token (P-37, T4447): `authStore(kv, secret)` (`authStore.ts`) – pęk kluczy (`Platform.secret`), odczyt awaryjnie z `kv`; zapis do pęku
  nieudany (np. brak uprawnienia w podpisie AltStore) – `kv` z ostrzeżeniem. `settleSecret` przy starcie (`startPhone`): `rd.phone.auth`
  z Preferences przeniesiony do pęku; brak znacznika `rd.phone.secret` = nowa instalacja – pęk (przeżywa usunięcie aplikacji) wyczyszczony.
  Przeglądarka i testy – bez `secret`, jak dotąd.
- Wylogowanie (D835, D850, T4448): jeden `SignOutButton` (`app/SignOut.tsx`; ekran folderu `phone-folder-signout`, Więcej → Telefon
  `phone-signout`): bez folderu – od razu; inaczej pierwsze dotknięcie pyta (`-confirm`: „N zmian przepadnie” albo „kopia folderu zniknie”,
  przy `auth` i zmianach – też „Zaloguj ponownie”). `signOut({ lose })` robi ostatni przebieg i zwraca nową liczbę, gdy zmian jest więcej
  niż pokazano (przycisk pyta znowu); `null` – wylogowany (przeładowanie). `pendingChanges` = `engine.pending()` + `host.unsentHere()`
  (kolejka z czekającymi na odpowiedź i zdarzenia dziennika spoza logu) – może być większa niż liczba linii synchronizacji (T4365).
- Logowanie wygasłe, szukanie folderu (D841, T4449): `PhoneState.expired`, `connectMessage`/`EXPIRED_TEXT`; ekran folderu: szukanie
  nieudane (`found` null) – „Szukaj ponownie” (`phone-folder-search`) i przy wygaśnięciu „Zaloguj ponownie” (`phone-folder-relogin`);
  `searchAgain` przy powrocie na pierwszy plan; pierwsze pobranie przy `auth` – `phone-first-signin`, `signIn` w fazie `first-sync`
  wznawia `firstSync`. Ponawianie 5xx/429 – `GraphClient.request` (do 4 razy).
- Start nieudany (D852, T4450): faza `failed` (`startFailed` z `catch` w `main.tsx`) – `StartFailedScreen`, „Spróbuj ponownie” (`retryStart`
  = przeładowanie); kopia folderu i zmiany nie są usuwane.
- Stary dzień bez sieci (D854, T4451): `ensureLogs` przy odczycie z granicą nie odmawia, gdy logi dnia są w lustrze (`logsHere`); dzień nie
  trafia do `fetchedDirs` (następny odczyt z siecią pobiera go znowu).
- Dotknięcie powiadomienia (D859, T4453): `tapped` – „Dziś” bez panelu linii, `sighting` na 10 min; `sight()` przy każdym widoku paska:
  `widget.notificationSighting(line)` → `hub.seen(ids, 'notification')` (też gdy folder otwiera się po dotknięciu).
- Adresy (D860, T4454): `openNative` – http(s) w `Browser`, inne (`mailto:`) – `RdNative.openExternal`; nic nie otworzyło – `NO_APP_TEXT`.
- Podpis AltStore (D861, T4455): `Platform.signingExpiry` → `HostDeps.signing` (raz w `load`, błąd = null) → `host.signingExpiry`;
  `givePlan` dokleja `signing:<chwila>` dobę przed (`SIGNING_AHEAD_MS`; z dźwiękiem, tylko przy `notifyOn` i przyszłej chwili – plan daje
  tylko otwarty folder); `signingLine` – „Podpis ważny do …” (`phone-signing`, czerwony w ostatniej dobie). Bez profilu – nic.
- Testy: `tests/mobile/phone-auth-storage`, `platform-native`, `phone-signout-folder`, `phone-signout-screens`, `phone-first-connect`,
  `phone-start-failed`, `host-old-day-offline`, `host-notice-tap`, `host-signing`, `phone-settings-signing`, `host-close` (T4445, T4446).
