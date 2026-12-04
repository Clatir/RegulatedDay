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
  `main.tsx` woła `startWebUpdate` po `mount()` (z `page: pageVersion()`), a w `catch` najpierw `webBootFailed()` – poza `slowStart(e)`
  (T4525, T4532: kopia czytana za wolno to sprawa pamięci, nie wersji – tylko sygnał `slow` i ekran „Spróbuj ponownie” na miejscu). Ustawienia: `app/WebUpdateSection.tsx`
  (`phone-web-*`, wstawione w `PhoneSettings` jednym wierszem). Metody wtyczki: `web*` w `native.ts` i `RdNative.swift`.
- **Telefon, Swift:** `RdWebState.swift` – czysta maszyna stanów (`launch`, `started`, `failedStart`, `refusal`, `installed`),
  `RdWebBundles.swift` – klucz (`RdWebKey`), adresy (`RdWebSource`), manifest i podpis (CryptoKit), zip, zapis (`RdWebStore`,
  `Library/NoCloud/rd-web/`: `bundles/<wersja>/`, `state.json`), `RdWeb` (pobieranie, instalacja, strażnik startu).
  `RdNative.swift`: `RdBridgeViewController.instanceDescriptor()` ustawia `appLocation` (pobrana albo wbudowana), `capacitorDidLoad`
  daje `setReload` (`setServerBasePath`; trzymane i czytane na kolejce `RdWeb`, T4531), `viewDidLoad` – `watchTrial(active:)` i powiadomienia pierwszego planu.
- **Wersje:** wersja natywna = `CFBundleShortVersionString` (`MARKETING_VERSION` = `package.json` w CI); wersja wbudowanych ekranów =
  `public/rd-web.json` (wtyczka `versionFilePlugin` w `vite.mobile.config.mts`; brak pliku – wersja natywna). Ta sama wtyczka wpisuje
  `<meta name="rd-web-version">` do `index.html` – strona przedstawia się nią w sygnałach startu (T4524).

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

## Wybór przy starcie i droga powrotu (T4504–T4506, T4514–T4516, T4523–T4541, T4546)
- `launch`: pobrane ≤ wersja wbudowana albo bez pełnego folderu – zapomniane (nowsze `.ipa` z AltStore wygrywa, T4506); przełącznik
  „Aktualizuj automatycznie” wyłączony – wbudowana (pobrane zostają, T4509); próba (`trial`) uruchomiona wcześniej bez potwierdzenia
  startu – podejrzana (`suspect`) i ostatnia dobra; podejrzana bez werdyktu (zamknięta w trakcie startu ostatniej dobrej) – znowu
  ostatnia dobra; próba – raz (`trialLaunched` zapisane **przed** wczytaniem; zapis się nie udał – próby nie ma); potem `current`,
  `previous` (gdy `minNative` ≤ natywna), na końcu wbudowana. Wbudowana zawsze możliwa.
- **Werdykt (T4514):** próba, której start się nie udał (zgłoszenie, brak pierwszego ekranu, zabita), jest tylko podejrzana – `bad`
  dopiero, gdy ten sam start na ostatniej dobrej (albo wbudowanej) się uda (`started`). Ostatnia dobra też nie wstaje (`failed`) –
  winne dane albo pamięć telefonu (`SlowLoadError` T4821, pęk kluczy, IndexedDB), nie wersja: znowu próba, bez `bad`, następne
  uruchomienie spróbuje jej ponownie – najwyżej trzy razy (`excused`, T4526; nowa, zachowana albo `bad` – od zera), potem `bad`. Fałszywe
  `bad` tylko przy błędzie środowiska, który minął akurat między próbą a powrotem. Podejrzana jest w `webState` (`suspect`) i dla
  wyboru paczki nie jest pobierana ponownie (T4528) – własny stan `suspect` i tekst „Wersja X jest sprawdzana – na razie działa
  poprzednia.” (T4535, D905; `launch` jej nie wczyta, więc nie „włączy się przy następnym uruchomieniu”).
- **Wolny odczyt (T4532):** `slow` na próbie – bez werdyktu: `trialLaunched` czyszczone (zamknięcie aplikacji na „Spróbuj ponownie”
  nie robi z próby podejrzanej), liczone w `excused` **raz na uruchomienie** (T4539: tylko gdy `trialLaunched` jeszcze jest – kolejne
  „Spróbuj ponownie” w tej sesji nic nie dolicza). Trzecie uruchomienie – nigdy `bad` w trakcie działania strony (T4540): `trialLaunched`
  zostaje, więc następne uruchomienie z niej rezygnuje (podejrzana, `bad` po starcie ostatniej dobrej), a udany retry w tej sesji ją
  zachowuje. `started` i `failedStart` rozpoznają próbę po `running`. Na ostatniej dobrej – nic. JS nie czeka na odpowiedź (T4546).
- Sygnały z JS: `mounted` zaraz po `mount()` (zatrzymuje strażnika próby), `started` gdy faza `usePhone` nie jest `starting`/`failed`
  (próba – `current`, dawna `current` – `previous`; podejrzana – `bad`), `failed` z `catch` w `main.tsx` dla każdego błędu startu
  (próba – podejrzana i przeładowanie na ostatnią dobrą, wtedy **bez** `startFailed`, żeby licznik D890 nie liczył dwa razy).
- **Strona w sygnale (T4524):** każdy sygnał niesie `page` – wersję z `<meta name="rd-web-version">` własnego dokumentu (nie
  `rd-web.json` ani stan natywny: po `setServerBasePath` zwróciłyby już wersję następnej). Natywna bierze tylko sygnał wersji wczytanej
  (`running` albo wbudowana), resztę wypisuje `RD_WEB_STALE_SIGNAL` i pomija – spóźniony sygnał próby nie jest werdyktem o poprzedniej.
  Spóźnione `failed` strony, z której `failNow` przeładował (`reloadedFrom`), odpowiada `reloading: true` (T4533: i tak znika – bez
  ekranu porażki i licznika D890); innej niezgodnej strony albo bez strony – `false` (T4541: przeładowanie nie nadejdzie).
  Sprawdzenie i krok w jednym `queue.sync`. Paczki testów E2E podmieniają tę wersję w `index.html` (`web-update-package.mjs`).
- **Werdykt widać od razu (T4523):** po `started` `startWebUpdate` odświeża stan – niezależnie od tego, czy sprawdzenie jest należne.
  Werdykt (`failedText(native)`, „Wersja X nie uruchomiła się…”) ma własny wiersz `phone-web-failed`, dopóki część natywna podaje
  `failed` (T4534) – sprawdzenie go nie zasłania. `startWebUpdate` zwraca obietnicę: `started` wysłany i pierwsze sprawdzenie za nim (T4538).
- **Strażnik (T4515):** 20 s na pierwszy ekran próby liczone tylko na pierwszym planie (`RdWatch`; `RdBridgeViewController` podaje
  `didBecomeActive`/`willResignActive` do `RdWeb.foreground`) – przełączenie aplikacji w trakcie próby nie jest porażką. Po czasie
  `RD_WEB_NO_BOOT` i droga jak przy `failed`.
- **Zapis stanu (T4516):** `persist` próbuje trzy razy, 30 ms przerwy między próbami (T4529), `flush` – raz, bez przerwy (T4536: krok
  trzyma kolejkę najwyżej 60 ms); nieudany – `RD_WEB_SAVE_FAILED`, stan w pamięci zostaje i jest zapisywany przy
  każdym następnym wywołaniu (`flush`: `webState`, `webCheck`, sygnały, instalacja). Przełącznik i instalacja przy nieudanym zapisie
  cofają się (`setAuto` → `false`, wtyczka `reject`, w ustawieniach „Nie udało się zapisać ustawienia…”). `sweep` dopiero po zapisie.
- Wersja `bad` (do 20 pamiętanych) nigdy nie jest pobierana ponownie; telefon czeka na następną.
- Najwyżej dwie pobrane (T4505; podejrzana trzyma folder do werdyktu): instalacja próby usuwa `previous`; `sweep` usuwa foldery spoza
  stanu, **nigdy folderu działającej wersji** (leniwe moduły czytane w trakcie sesji).
- **Paczka odrzucona po pobraniu (T4518):** błąd `package` albo `signature` – zapamiętana (`rd.phone.webRejected`: wersja i `sha256`)
  i nie jest pobierana sama ponownie (sprawdzenie liczy się jako udane); „Sprawdź teraz” próbuje; nowa suma – pobiera. Odmowa części
  natywnej bez decyzji o wersji (`busy`, `off`, `format`) – nie „Ekrany są aktualne”, sprawdzenie nieudane (30 min).

## Origin i dane (T4503)
- Origin to `capacitor://localhost` niezależnie od `appLocation` – IndexedDB, `localStorage` i Keychain zostają przy zmianie wersji.
  Nie używaj `persistServerBasePath` Capacitora (`ionic_built_snapshots`, sam kasuje się przy nowym `.ipa`) – stan trzyma `RdWebStore`.
- Powrót do starszej wersji ekranów czyta dane zapisane przez nowszą: zmiany formatu danych muszą być wstecznie czytelne
  (jak na PC przy cofnięciu wersji) albo wymagać nowej wersji natywnej (`minNative`).

## Zip i ścieżki (T4502, T4517, T4519)
- Tylko: EOCD w ostatnich 22 bajtach (bez komentarza), katalog tuż przed EOCD, flagi tylko 0x0800 (UTF-8), metoda 0 albo 8, rozmiary
  lokalne = centralne, dane rosnąco bez nakładania, CRC32, limity (64 MiB zip, 256 MiB po rozpakowaniu, 10 000 plików, 512 B nazwy).
- Nazwa odrzucona: pusta, **spoza ASCII** (T4517 – Swift dzieliłby po znakach: `/` ze znakiem łączącym to jeden znak i `..` znikało;
  NFC/NFD to dla APFS jeden plik), z `/` na początku albo końcu, `\`, `:`, znaki sterujące, puste części, `.` albo `..`; powtórzenie
  po bajtach z A–Z jak a–z (`RdWebPath.key`); plik i folder o tej samej ścieżce. Oba końce sprawdzają **surowe bajty nazwy z zipa**
  (T4527: `unsafeNameBytes`, `RdWebPath.unsafe([UInt8])`) przed dekodowaniem – dekoder gubi BOM i poprawia złe sekwencje; nigdy
  `Character` ani równości kanonicznej `String`. Build nazywa pliki w ASCII; inna nazwa – czerwone `pack` w CI.
- Rozpakowanie (T4519) poza kolejką `RdWeb` do `rd-web/staging/<uuid>` (poza `bundles/` – `sweep` go nie rusza), na kolejce tylko odmowa,
  przeniesienie i stan; resztki `staging/` znikają przy starcie. Tylko zwykłe pliki.
- Reguły w Node (`readZip`) i Swift (`RdZip`) muszą być te same: CI czyta każdą paczkę regułami telefonu przed publikacją; zipy testów
  Swift robi `tests/ios/make-fixtures.mjs` ze skryptów CI.

## Klucze (T4513, T4520, T4530, T4537, T4542–T4545)
- `phone-web-keys.mjs`: każda nowa para tylko z `--write` (klucz prywatny bez pary w aplikacji = paczki, których żaden telefon nie
  przyjmie); kolejność: kopia prywatnego (`--private-out`), stała Swift zapisana i odczytana, dopiero potem `gh secret set` – nieudany
  przywraca stałą; także wyjątek i `process.exit` w trakcie (`restoringOnExit`, T4537). Sygnały (Ctrl+C, Ctrl+Break – `SIGBREAK`
  T4542, SIGTERM, zamknięty terminal) są tylko zapamiętywane (T4543: obsługa nie działa w kodzie synchronicznym) – `gh` idzie przez
  asynchroniczny `spawn`, krok kończy się sam, potem kod sygnału. Nieudane przywrócenie – oba błędy, nasłuch zawsze zdjęty (T4544).
  `gh` zakończony sygnałem (albo sygnał w trakcie i bez sukcesu) – stan sekretu nieznany (`secretOutcome`, T4545): stała **zostaje**,
  komunikat każe sprawdzić `gh secret list` i mówi, co robić w obu przypadkach;
  gdy w aplikacji jest już klucz – nowa para tylko z `--rotate` (telefony z obecną aplikacją odrzucają nowe paczki do aktualizacji przez
  AltStore). Testy skryptu nigdy nie uruchamiają `gh` (bez tokenu i PATH).

## Debug i testy
- Build Debug aktualizuje tylko z `RD_WEB_TEST_KEY` + `RD_WEB_TEST_SOURCE` (dozwolone `file://`), opcjonalnie `RD_WEB_TEST_WATCHDOG`
  (sekundy) – w symulatorze przez `SIMCTL_CHILD_*`; Release nigdy nie czyta zmiennych. Wtedy sprawdzanie zawsze „na czas”.
- Wypisy: natywne `RD_WEB_LAUNCH <wersja|builtin>`, `RD_WEB_TRIAL_FAILED` (podejrzana), `RD_WEB_GAVE_UP` (`bad`), `RD_WEB_NOT_TO_BLAME`, `RD_WEB_SLOW`,
  `RD_WEB_STALE_SIGNAL` (sygnał innej strony, T4524), `RD_WEB_NO_BOOT`, `RD_WEB_STARTED`, `RD_WEB_INSTALLED`, `RD_WEB_SAVE_FAILED`,
  `RD_WEB_CHECK_FAILED`, `RD_WEB_INSTALL_FAILED`; JS `RD_WEB_CHECK <decyzja> <wersja>`.
- Lokalnie (Vitest): `tests/unit/phone-web.test.ts` (format, podpis, ścieżki, `minNative`, CLI, klucze), `phone-web-release.test.ts`
  (krok CI przeciw atrapie `gh`), `phone-web-native.test.ts` (pbxproj, metody wtyczki, Debug, tekst podpisu, zipy testów Swift),
  `tests/mobile/web-update*.test.ts`, `phone-main-web`, `phone-settings-web`.
- Tylko CI na macOS (zadanie `ios`): `tests/ios/run.sh` (Swift: CryptoKit przeciw podpisom Node, zip, maszyna stanów, strażnik, nieudany zapis) i
  `tests/ios/web-update-e2e.sh` (symulator: pobranie, start, powrót po zabitej próbie i po braku pierwszego ekranu).
