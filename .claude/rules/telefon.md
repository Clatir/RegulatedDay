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
---

# iPhone (D800–D813, ciąg telefonu)

Wzorzec: FI `src/mobile/` @ adfd8dd (T4000); pliki z FI mają `// adapted from FI <ścieżka> @ adfd8dd`.

- Telefon to kolejny komputer w folderze danych (T4001): id `iphone-<6 hex>`, własny log i obecność z `device: 'phone'`;
  prowadzi tylko na pierwszym planie i bez obecnego PC (D805); nie daje obecności „przy komputerze” (D809).
- Kod `src/main/data` działa bez zmian w WebView nad lustrem (`vfs/vfs.ts` w pamięci + `vfs/idb.ts`, baza `rd-phone`;
  folder pod `/rd`, stan folderu pod `/state`, T4061, T4062). Moduły Node – `src/mobile/node/` przez aliasy
  `scripts/mobile-aliases.mjs` (build i Vitest `mobile`); `zlib`, strumienie, `child_process` – „nie działa na telefonie”.
- Synchronizacja `sync/` (Graph): zakres lustra `mirrored` (T4063 – 98 dni logów, `.history/.removed/`, załączniki na
  żądanie), pliki jednego urządzenia bez `If-Match`, rekordy z `If-Match`, konflikt → `-IPHONE-<czas>` (T4064), 404 delty
  = `RootGoneError` (T4065). Logowanie PKCE, `regulatedday://auth`, klient `VITE_RD_CLIENT_ID` (T4066, T4069). Wybór folderu –
  `sync/folders.ts` (D811, T4067). Pobranie: drzewo folderów tylko z udanym końcem, pliki rozstrzygane po id (T4070–T4072);
  błąd jednego pliku pominięty i zgłoszony, pobranie ponawiane (`retryDownloads`), > 4 MiB – sesja wysyłania (T4073, T4074);
  własny plik z niewysłaną zmianą – bajty telefonu przy zgubionej odpowiedzi, inaczej log łączony liniami (T4086); przeniesienia
  dwufazowe, cel z niewysłaną zmianą – kopia lub łączenie (T4083, T4084); `retryDownloads` z `rel` i `replaced` (T4085); 412 z tym samym
  cTag – bez kopii (T4077); `fetchDir` → `{ files, failed }` (T4088).
- Host (TEL3, T4160–T4199): `host/host.ts` `PhoneHost` = `window.rd` – `DataHub` z `device: 'phone'` nad `/rd` (stan `/state`), te same
  obsługi danych co IPC PC (`main/data/dataApi.ts`, `DATA_CHANNELS` – nowy kanał danych dopisz tam, nie w `index.ts`), `WidgetEngine`
  (pasek okna – timer); funkcje tylko PC – wartości neutralne (`PC_ONLY` przy kreatorze). Pierwszy plan: `keepUsed` (≤ co 60 s, dotyk),
  tło: `toBackground` (`noteIdle`, `presence.tick(true)`, plan powiadomień), potem `vfs.flushed()` i wysłanie (`phone.ts`); logi dnia spoza
  okna 98 dni – `fetchDayLogs` przed `dayData` (odmowa bez sieci), `weekView`/`daysView`/`monthView` (bez odmowy). Usługa na telefonie
  (`service.ts`): bez próbek wejścia, kopii dziennej i patrzenia na kopie; bez pliku planu strażnika (`writeGuardPlan: false`).
- Powiadomienia (D806): `shared/notifyPlan.ts` (`dayNotices` – „za 5 min” jak `widget.ts`, te same id; `plannedNotices` – 7 dni, ≤ 60,
  ciche przy obecnym PC – `soundHere`); żywe z `WidgetEngine` (`notify` anuluje zaplanowane o tym kluczu); przełącznik `rd.phone.notify`.
  Ostrzeżenia wersji – `shared/phoneVersion.ts` (D810, D815: `PHONE_SUPPORT_FROM` 1.48.0). Start: `globals.ts` (Buffer, `process`) pierwszy,
  `phone.ts` (fazy, D811 – `findDataFolders` i potwierdzenie), `platform.ts` (Capacitor / atrapy `__RD_PHONE_TEST__`, `__RD_NOTICES__`),
  `app/` (`Connect`, `Shell` – `App` w `CompactContext`, `PhoneSettings`); style `app/phone.css` (`@source` renderera).
- Build: `vite.mobile.config.mts` → `out/mobile`, Capacitor 8 (`ios/`, `app.regulatedday.ios`, T4130–T4132). Mac nie
  istnieje: `.ipa` i WebKit tylko w CI (`ios`, T4134); start telefonu musi wypisać `RD_PHONE_BOOT_OK`.
- Testy: `tests/mobile` (Vitest `mobile`, `fakeGraph.ts` – `FakeDrive`, `fakeIdb.ts`; `host.test.ts` – host z `start` ze zegarem testu),
  E2E `tests/e2e-mobile` (iPhone 13; Chromium, w CI także WebKit; `server.ts` – aplikacja i udawany OneDrive, `seedDrive`).
