---
paths:
  - "src/mobile/webUpdate.ts"
  - "src/mobile/app/WebUpdateSection.tsx"
  - "src/mobile/main.tsx"
  - "ios/App/App/RdWeb*.swift"
  - "ios/App/App/RdNative.swift"
  - "scripts/phone-web*.mjs"
  - "scripts/phone-web-lib.d.mts"
  - "tests/unit/phone-web*.test.ts"
  - "tests/mobile/web-update.test.ts"
  - "tests/mobile/phone-main-web.test.ts"
  - "tests/mobile/phone-settings-web.test.ts"
  - "tests/ios/**"
  - "vite.mobile.config.mts"
---

# Telefon: własna aktualizacja ekranów (D833, T4500–T4513)

Telefon pobiera nową wersję części webowej (ekrany, `out/mobile`) z wydania GitHub bez AltStore i komputera; część natywna
(Swift, wtyczki, Info.plist) zmienia się nadal tylko przez `.ipa` w AltStore. Bezpieczeństwo i droga powrotu ważniejsze niż wygoda.

## Gdzie co jest
- **Format i podpis (wspólne CI i testów):** `scripts/phone-web-lib.mjs` (+ `.d.mts`) – ścisły podzbiór zip (`zipFiles`/`packDir` piszą,
  `readZip` czyta regułami telefonu), `signedMessage`, `makeManifest`, `checkPackage`, `minNative`, `nativeFingerprint`.
  CLI `scripts/phone-web.mjs` (`pack`, `sign`, `verify`, `min-native`); para kluczy `scripts/phone-web-keys.mjs`.
- **Telefon, JS:** `src/mobile/webUpdate.ts` – `decide` (wybór paczki), `checkDue` (co 6 h, po błędzie 30 min, „Sprawdź teraz”
  zawsze), `startWebUpdate` (sygnały startu, sprawdzanie przy starcie i powrocie na ekran), stan `useWebUpdate`, teksty.
  `main.tsx` woła `startWebUpdate` po `mount()`, a w `catch` najpierw `webBootFailed()`. Ustawienia: `app/WebUpdateSection.tsx`
  (`phone-web-*`, wstawione w `PhoneSettings` jednym wierszem). Metody wtyczki: `web*` w `native.ts` i `RdNative.swift`.
- **Telefon, Swift:** `RdWebState.swift` – czysta maszyna stanów (`launch`, `started`, `failedStart`, `refusal`, `installed`),
  `RdWebBundles.swift` – klucz (`RdWebKey`), adresy (`RdWebSource`), manifest i podpis (CryptoKit), zip, zapis (`RdWebStore`,
  `Library/NoCloud/rd-web/`: `bundles/<wersja>/`, `state.json`), `RdWeb` (pobieranie, instalacja, strażnik startu).
  `RdNative.swift`: `RdBridgeViewController.instanceDescriptor()` ustawia `appLocation` (pobrana albo wbudowana), `capacitorDidLoad`
  daje `reload` (`setServerBasePath`), `viewDidLoad` – `watchTrial()`.
- **Wersje:** wersja natywna = `CFBundleShortVersionString` (`MARKETING_VERSION` = `package.json` w CI); wersja wbudowanych ekranów =
  `public/rd-web.json` (wtyczka `versionFilePlugin` w `vite.mobile.config.mts`; brak pliku – wersja natywna).

## Zasoby wydania i podpis (T4500, T4512)
- `v<wersja>`: `Regulated-Day-web.zip` (zip `ios/App/App/public` po `cap sync`, z `cordova*.js`) i `phone-web.json`
  `{format: 1, version, minNative, url, size, sha256, signature}`; stały adres najnowszego: `releases/download/altstore/phone-web.json`.
- Podpis Ed25519 obejmuje tekst `RD-PHONE-WEB 1\nversion=…\nminNative=…\nurl=…\nsize=…\nsha256=…\n` – także adres paczki.
  Zmieniasz pole albo kolejność – zmień oba końce (`signedMessage` i `RdWebManifest.signedMessage`), test `phone-web-native` pilnuje tekstu.
- Telefon przyjmuje paczkę tylko z `https://github.com/Clatir/RegulatedDay/releases/download/` (Debug z testowym źródłem – z jego folderu).
- Klucz prywatny tylko w sekrecie `RD_PHONE_WEB_SIGNING_KEY` (base64 PKCS#8 DER albo PEM), tylko w kroku „Phone web package”
  zadania `ios-release`; nigdy w repozytorium ani w zadaniach PR. Publiczny (32 bajty, base64) – stała `RdWebKey.publicKey`
  w `RdWebBundles.swift` (`phone-web-keys.mjs --write`). Zaślepka `PLACEHOLDER` = aktualizacja wyłączona w aplikacji i krok CI
  pomija podpis (T4508). Klucz z sekretu nie do pary z kluczem w aplikacji – krok czerwony, nic nie publikuje.
- Kolejność publikacji: zip, `phone-web.json` w `v<wersja>`, kopia pod stałym adresem (tylko nowsza wersja, `sort -V`).
  Brak sekretu – `::notice::`, zielono; wydanie Windows i `.ipa` idą zawsze wcześniej i niezależnie.

## minNative (T4507)
- `minNative` = najstarsze wydanie `v<x.y.z>` (≤ wersja), od którego część natywna się nie zmieniła: odcisk = `git ls-tree` katalogu
  `ios` i `capacitor.config.json` + posortowane zależności `@capacitor/*` z `package.json`; ciąg tagów od wersji w dół, dopóki odcisk ten sam.
  Wymaga pełnej historii z tagami (`fetch-depth: 0` w `ios-release`). Zmiana natywna poza tymi plikami (flagi budowy w `ci.yml`,
  inne wtyczki natywne) nie zmienia odcisku – wtedy dołóż ją do `nativeFingerprint`.
- Telefon z wersją natywną < `minNative` nie pobiera; pokazuje „Nowa wersja X wymaga aktualizacji w AltStore (My Apps → Update)”.

## Wybór przy starcie i droga powrotu (T4504–T4506)
- `launch`: pobrane ≤ wersja wbudowana albo bez pełnego folderu – zapomniane (nowsze `.ipa` z AltStore wygrywa, T4506); przełącznik
  „Aktualizuj automatycznie” wyłączony – wbudowana (pobrane zostają, T4509); próba (`trial`) uruchomiona wcześniej bez potwierdzenia
  startu – `bad` i powrót; próba – raz (`trialLaunched` zapisane **przed** wczytaniem; zapis się nie udał – próby nie ma);
  potem `current`, `previous` (gdy `minNative` ≤ natywna), na końcu wbudowana. Wbudowana zawsze możliwa.
- Sygnały z JS: `mounted` zaraz po `mount()` (zatrzymuje strażnika 20 s próby – bez niego `RD_WEB_NO_BOOT` i przeładowanie na
  poprzednią w tej samej sesji), `started` gdy faza `usePhone` nie jest `starting`/`failed` (próba staje się `current`, dawna
  `current` – `previous`), `failed` z `catch` w `main.tsx` (próba – `bad`, przeładowanie; wtedy **bez** `startFailed`, żeby licznik
  D890 nie liczył dwa razy).
- Wersja `bad` (do 20 pamiętanych) nigdy nie jest pobierana ponownie; telefon czeka na następną.
- Najwyżej dwie pobrane (T4505): instalacja próby usuwa `previous`; `sweep` usuwa foldery spoza stanu, **nigdy folderu działającej
  wersji** (leniwe moduły czytane w trakcie sesji).
- Aplikacja zabita przed osiągnięciem fazy podczas próby = próba nieudana (fałszywy alarm możliwy – wersja wraca dopiero w następnej).

## Origin i dane (T4503)
- Origin to `capacitor://localhost` niezależnie od `appLocation` – IndexedDB, `localStorage` i Keychain zostają przy zmianie wersji.
  Nie używaj `persistServerBasePath` Capacitora (`ionic_built_snapshots`, sam kasuje się przy nowym `.ipa`) – stan trzyma `RdWebStore`.
- Powrót do starszej wersji ekranów czyta dane zapisane przez nowszą: zmiany formatu danych muszą być wstecznie czytelne
  (jak na PC przy cofnięciu wersji) albo wymagać nowej wersji natywnej (`minNative`).

## Zip i ścieżki (T4502)
- Tylko: EOCD w ostatnich 22 bajtach (bez komentarza), katalog tuż przed EOCD, flagi tylko 0x0800 (UTF-8), metoda 0 albo 8, rozmiary
  lokalne = centralne, dane rosnąco bez nakładania, CRC32, limity (64 MiB zip, 256 MiB po rozpakowaniu, 10 000 plików, 512 B nazwy).
- Nazwa odrzucona: pusta, z `/` na początku albo końcu, `\`, `:`, znaki sterujące, puste części, `.` albo `..`; powtórzenie bez
  względu na wielkość liter; plik i folder o tej samej ścieżce. Zapis do `.staging-<uuid>`, potem przeniesienie; tylko zwykłe pliki.
- Reguły w Node (`readZip`) i Swift (`RdZip`) muszą być te same: CI czyta każdą paczkę regułami telefonu przed publikacją.

## Debug i testy
- Build Debug aktualizuje tylko z `RD_WEB_TEST_KEY` + `RD_WEB_TEST_SOURCE` (dozwolone `file://`), opcjonalnie `RD_WEB_TEST_WATCHDOG`
  (sekundy) – w symulatorze przez `SIMCTL_CHILD_*`; Release nigdy nie czyta zmiennych. Wtedy sprawdzanie zawsze „na czas”.
- Wypisy: natywne `RD_WEB_LAUNCH <wersja|builtin>`, `RD_WEB_GAVE_UP`, `RD_WEB_NO_BOOT`, `RD_WEB_STARTED`, `RD_WEB_INSTALLED`,
  `RD_WEB_CHECK_FAILED`, `RD_WEB_INSTALL_FAILED`; JS `RD_WEB_CHECK <decyzja> <wersja>`.
- Lokalnie (Vitest): `tests/unit/phone-web.test.ts` (format, podpis, ścieżki, `minNative`, CLI, klucze), `phone-web-release.test.ts`
  (krok CI przeciw atrapie `gh`), `phone-web-native.test.ts` (pbxproj, metody wtyczki, Debug, tekst podpisu, zipy testów Swift),
  `tests/mobile/web-update*.test.ts`, `phone-main-web`, `phone-settings-web`.
- Tylko CI na macOS (zadanie `ios`): `tests/ios/run.sh` (Swift: CryptoKit przeciw podpisom Node, zip, maszyna stanów) i
  `tests/ios/web-update-e2e.sh` (symulator: pobranie, start, powrót po zabitej próbie i po braku pierwszego ekranu).
