# Aktualizacja zależności – raport (RD, 21.12.2026)

Gałąź `claude/zaleznosci-rd`, PR do `main` bez nowej wersji aplikacji (`version`, `CHANGELOG.md`, `docs/postep.md`
i rejestry decyzji zmienia sesja główna). Wzór: pilot w FinancialIntel (PR Clatir/FinancialIntel#98,
`docs/zaleznosci-raport.md` w FI). Wersje przypięte dokładnie (T391).

## Wersje

| Pakiet | Przed | Po | Uwagi |
| --- | --- | --- | --- |
| electron | 44.5.1 | **45.8.2** | Chromium 156, Node 24.22 |
| vite | 7.3.6 | **8.4.5** | Rolldown + Oxc zamiast Rollup + esbuild |
| electron-vite | 5.0.0 | **6.0.0** | 5.0.0 nie obsługuje Vite 8 |
| typescript | 6.0.3 | **7.1.2** | natywny kompilator; z `tsconfig.json` usunięte `baseUrl` |
| vitest | 5.0.3 | 5.1.2 | |
| @playwright/test | 1.63.0 | 1.66.1 | zmiany WebKit – niżej |
| electron-builder | 26.15.3 | 26.18.0 | instalatora i pomocnika nie zmieniałem |
| react, react-dom | 19.3.0 | 19.3.1 | @types/react 19.3.4; @types/react-dom bez nowszej |
| tailwindcss, @tailwindcss/vite | 4.3.3 | 4.3.5 | |
| @tiptap/* (13 pakietów) | 3.32.0 | 3.35.3 | razem, dokładnie |
| zod / zustand | 4.6.5 / 5.0.15 | 4.6.7 / 5.1.0 | |
| @fontsource/inter | 5.3.1 | 5.3.2 | |
| @types/node | 22.20.5 | 22.20.8 | zostaje 22.x (jak FI T848) |
| @capacitor/core, cli, ios | 8.5.2 | **8.7.1** | `Package.swift`: `capacitor-swift-pm` `exact: "8.7.1"` (przez `npm run cap:sync`) |
| @capacitor/app, browser, filesystem, keyboard, local-notifications, preferences | 8.1.2, 8.0.5, 8.1.4, 8.0.6, 8.3.1, 8.0.1 | 8.1.3, 8.0.6, 8.1.7, 8.0.7, 8.3.2, 8.0.2 | najnowsze 8.x |
| @vitejs/plugin-react, jsdom, marked, pdfjs-dist, luxon, @types/luxon, fast-check, buffer | – | bez zmian | najnowsze w swojej wersji głównej; wyższe główne (plugin-react 6, jsdom 31, marked 18, pdfjs 6, Capacitor 9) poza zakresem |

`allowScripts`: usunięte `esbuild@0.25.12` i `esbuild@0.28.2` – `npm ls esbuild` jest puste. Lockfile: 118 zmienionych,
76 nowych, 85 usuniętych wpisów (wpisy `@tiptap/*` wygenerowane od nowa – stary lockfile blokował rozwiązanie zależności
równorzędnych tiptapa).

## Poprawki (pliki)
- `package.json`, `package-lock.json` – wersje, `allowScripts`.
- `electron.vite.config.mts` – **`build.rollupOptions` → `build.rolldownOptions` w procesie głównym** (T6336) i `minify: 'oxc'`
  w rendererze (T6335). Pułapka nieznana z FI: electron-vite 6 czyta tylko `rolldownOptions.input` i na końcu nadpisuje nimi
  `rollupOptions` – nasze trzy wejścia (`start`, `index`, `worker`, T381, T190) zniknęłyby, a build zrobiłby jedno wejście
  `src/main/index.ts` (aplikacja bez `start.js`, czyli bez ustalenia tożsamości). FI tego nie miało – ma jedno wejście.
- `vite.mobile.config.mts` – `minify: 'oxc'` (T6335); cel `safari16` zostaje jawny.
- `vitest.config.mts` – projekt `mobile`: `esbuild: { jsx: 'automatic' }` → `oxc: { jsx: { runtime: 'automatic' } }` (T6339;
  Vite 8 tłumaczy starą opcję sam, ale jest przestarzała).
- `scripts/check-code.mjs` – `checkStart` czyta wywołanie pośrednie Rolldowna `require((0, node_path.join)(__dirname, "index.js"))`
  jako `node_path.join(…)` (T6337). Bez tego `npm run lint` padał na zbudowanym `start.js`. Dwa nowe przypadki `--self-test`
  (poprawne wywołanie Rolldowna; wywołanie Rolldowna do kawałka – nadal błąd); pierwszy na starym kodzie nie przechodzi.
- `tests/e2e-mobile/smoke.spec.ts`, `tests/e2e-mobile/phone.spec.ts` – błąd konsoli zapisany z adresem zasobu; pomijany
  tylko `/favicon.ico` (T6338). WebKit z Playwright 1.66 pyta o `/favicon.ico`, a tekst komunikatu
  („Failed to load resource: … 404”) nie ma już adresu, więc dawny filtr `/favicon/` w `phone.spec.ts` nie działał,
  a `smoke.spec.ts` nie miał żadnego. Aplikacja na iPhonie (Capacitor) ikony nie pobiera – to zachowanie przeglądarki testowej.
- `tests/e2e-mobile/screens.spec.ts` – dwa testy „Tydzień” (arkusz nowego bloku) dostają rozmiar 390 × 844 przez
  `test.use({ viewport, screen })` zamiast `page.setViewportSize` po załadowaniu (T6343). WebKit z Playwright 1.66 na macOS
  (tylko CI iPhone'a) po `setViewportSize` zmienia `innerHeight`, ale układ strony zostaje na wysokości domyślnego viewportu
  iPhone 13 (664 px; diagnostyka w CI: `scrollingElement.clientHeight` 664 przy `innerHeight` 844) – przyciski arkusza na
  y = 802 leżały poza obszarem trafień („`<html>` intercepts pointer events”). Chromium i WebKit na Linuksie tego nie mają.
  Inne testy z `setViewportSize` nie klikają poniżej 664 px i przeszły.
- `ios/App/CapApp-SPM/Package.swift` – `capacitor-swift-pm` 8.7.1.
- `tsconfig.json` (konfiguracja zbiorcza z `references`) – usunięte `"baseUrl": "."`: TypeScript 7 go nie ma
  (`TS5102`); `paths` zaczynają się od `./`, więc znaczą to samo. `npm run typecheck` tego pliku nie czyta, ale edytor
  i `tsc -p tsconfig.json` / `tsc -b` tak (znalezisko przeglądu).
- `CLAUDE.md` – „Electron 44” → „Electron 45”.

Pomocnik C#, strażnik, instalator (`electron-builder.cjs`, `build-windows.cmd`) i CI – bez zmian.

## Sprawdzone bez wpływu
- **Electron 45:** preload (`src/preload/index.ts`) używa tylko `process.argv` – bez `Buffer`, `setImmediate`, `events`,
  `timers`, `url`, `require`; wszystkie okna mają `sandbox: true`, `setWindowOpenHandler` odmawia (`navigation.ts`);
  `safeStorage` – RD nie używa (pułapka FI T846 nie dotyczy). Nowe przestarzałe w 45 (porównanie `@deprecated` w
  `electron.d.ts` 44 i 45): tylko `safeStorage` synchroniczne i parametry `actionIndex`/`selectionIndex` zdarzenia `action`
  powiadomień – RD słucha tylko `failed` i `close` (`src/main/notify.ts`).
- **TypeScript 7:** `npm run typecheck` (node, preload, web, e2e, mobile) bez zmian w kodzie (poza `baseUrl` wyżej); nic w `scripts/`, `tests/`,
  `src/` nie importuje API `typescript`.
- **Vite 8:** poza powyższym brak `cssMinify`, `manualChunks`, `optimizeDeps.esbuildOptions`, `transformWithEsbuild`.
  Ostrzeżenie o kawałku > 2000 kB w rendererze było też przed zmianą (2501 kB → 2452 kB). Nowe ostrzeżenie Vite
  o `configLoader: 'native'` (import bez rozszerzenia w `vite.mobile.config.mts`) – tylko zapowiedź, „Uwagi na później”.
- **Playwright 1.66 – `screen` przy własnym `viewport` (FI T849):** testy telefonu przeszły bez zmian – RD zmienia rozmiar
  głównie przez `setViewportSize`, a testy z `test.use({ viewport })` mają szerokość 390 (jak ekran iPhone 13).

## T-decyzje (pula T6335–T6343; pierwotnie T6310–T6318, przenumerowane przy paczce 1.70.0 – kolizja z naprawami, do przeniesienia do rejestru)
- **T6335** Vite 8: minifikacja JS `minify: 'oxc'` w rendererze i telefonie zamiast `'esbuild'` (esbuild nie jest już zależnością
  Vite; jak FI T843). CSS – domyślny Lightning CSS.
- **T6336** electron-vite 6: wejścia procesu głównego w `build.rolldownOptions` – `rollupOptions` jest nadpisywane.
- **T6337** `check-code` (start): wywołanie pośrednie Rolldowna `(0, x.join)(…)` czytane jak `x.join(…)`; reguła bez zmian
  (wolno tylko electron, `node:*` i `index.js`).
- **T6338** E2E telefonu: błędy konsoli z adresem zasobu; `/favicon.ico` przeglądarki testowej pomijany.
- **T6339** Vitest, projekt `mobile`: JSX przez `oxc.jsx.runtime: 'automatic'`.
- **T6340** TypeScript 7 przyjęty; jedyna zmiana konfiguracji – bez `baseUrl` w `tsconfig.json` (jak FI T845); `tsc` to nakładka na binarium z `optionalDependencies` –
  instalacja z `--omit=optional` zepsułaby `typecheck` (CI i `build-windows.cmd` używają zwykłego `npm ci`).
- **T6341** Capacitor 8.7.1 i najnowsze wtyczki 8.x; tiptap 3.35.3 – wszystko przypięte dokładnie (jak FI T847).
  Skutek: zmienia się odcisk części natywnej (`nativeFingerprint`, T4507) – patrz „Ryzyka”, pierwszy punkt.
- **T6343** E2E telefonu: rozmiar wyższy niż domyślny viewport urządzenia, gdy test klika w dolną część ekranu – przez
  `test.use({ viewport, screen })`, nie `setViewportSize` po załadowaniu (WebKit Playwright ≥ 1.66 na macOS).
- **T6342** Wyższe wersje główne (`@vitejs/plugin-react` 6, `@types/node` 24+, jsdom 31, marked 18, pdfjs-dist 6, Capacitor 9) –
  poza tą zmianą, osobne decyzje.

## Wyniki testów lokalnych (Linux, root)

| Test | Wynik |
| --- | --- |
| `npm run typecheck` | ok (8 s) |
| `npm test` | 10472 / 10473 (+8 pominiętych) – jedyny błąd `tests/unit/config.test.ts` „nieudany zapis nowego identyfikatora…” pada tak samo na `main` (chmod nie blokuje roota) |
| `npm run build` | ok – `out/main`: `start.js`, `index.js`, `worker.js` |
| `npm run lint`, `check-code --mobile`, `--self-test` | ok (po T6337) |
| `npm run build:mobile:e2e`, `npm run cap:sync` | ok |
| E2E telefonu (Chromium) | 213 + 73 pominięte; 2 błędy (favicon) → po T6338 zielone; WebKit lokalnie niedostępny (CDN Playwright zablokowany) – sprawdza CI iPhone'a |
| E2E komputera (`xvfb-run -a`) | 226 + 49 pominiętych, 1 błąd: `self-run.spec.ts` (samoczynny start „Kolacji” nie nastąpił w 60 s); osobno zielony – niestabilność czasowa pod obciążeniem, nie zmiana zachowania |
| `node scripts/check-context.mjs` | ok |

Rozmiary (kB, bez gzip): renderer `index.js` 2501 → 2452; telefon `PhoneApp` 1860 → 1834, `index` 1085 → 1061;
proces główny (bez minifikacji) `index.js` 931 → 1090, `start.js` 5,5 → 7,9 (pomocnicze funkcje CJS Rolldowna).
`npm audit` – te same znaleziska co na `main` (cross-spawn 7.0.6, minimatch 10.2.6 w narzędziach electron-builder).

## CI
PR #185. Bieg 1 (`50930013549`): Linux zielony, iPhone czerwony – 2 testy „Tydzień” w WebKit (T6343), reszta przerwana.
Bieg 2 (`50933647687`): diagnostyka (commit tymczasowy, cofnięty). Wynik końcowy – w opisie PR.

## Ryzyka i odbiór ręczny
- **Telefon: następne wydanie wymaga nowego `.ipa` w AltStore (dla sesji głównej).** Wersje `@capacitor/*` i
  `Package.swift` wchodzą do odcisku części natywnej (`scripts/phone-web-lib.mjs`, T4507), więc `minNative` pierwszego wydania
  z tą zmianą będzie jego własną wersją: telefon ze starszą częścią natywną pokaże „Nowa wersja … wymaga aktualizacji
  w AltStore” i zostanie przy starych ekranach do czasu instalacji nowego `.ipa`. Wpis w `CHANGELOG.md` nie może obiecywać
  „nowe ekrany same – bez AltStore”; w odbiorze: zainstalować nowe `.ipa` i sprawdzić start, logowanie, „Dziś”, powiadomienia.
  Alternatywa: cofnąć same pakiety `@capacitor/*` i `Package.swift` do wydania, które i tak zmienia część natywną.
- **Instalator, aktualizacja, autostart, zasobnik** – pierwsza wersja na Electronie 45: CI na Windows (`tests/update`,
  E2E spakowanej aplikacji) sprawdza automatycznie; przy odbiorze rzut oka na start po aktualizacji.
- **Pasek pulpitu i kolejność okien (D229)** – Chromium 156; sprawdza tylko CI na Windows i odbiór: pasek nie wychodzi nad
  inne aplikacje, „Zawsze na wierzchu” działa.
- **Powiadomienia Windows** (`toastXml`, `id`, `groupId`) – bez zmian w kodzie, sprawdzić jedno powiadomienie i klik w nie.
- **Wygląd** – CSS minifikuje teraz Lightning CSS: przejrzeć okno, panel ikony, pasek i telefon (tryb ciemny, przełączniki).
- **iPhone z iOS 16** – cel `safari16` obniża Oxc, nie esbuild; `check-code` pilnuje tylko wyrażeń regularnych. Uruchomić
  aplikację na najstarszym iPhonie.
- **Słownik pisowni** – Chromium pobiera go z `redirector.gvt1.com` (widać w E2E); nie nowość tej zmiany (FI: to samo na 44).
- **Uwagi na później:** `session.setSpellCheckerEnabled(false)` (offline, R22); import z rozszerzeniem w
  `vite.mobile.config.mts` przed `configLoader: 'native'`; wyższe wersje główne z T6342.
