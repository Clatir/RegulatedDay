---
paths:
  - "src/renderer/**"
  - "src/main/data/hub.ts"
  - "src/shared/api.ts"
  - "src/preload/**"
  - "tests/e2e/**"
---

# Okno główne i jego dane (E3)

Źródło prawdy: specyfikacja „Konwencje interfejsu”, „Zakres 1.0” (kreator, plan poranny), D293–D295. Decyzje T445–T461.

## Przepływ danych
- `main/data/hub.ts` (`DataHub`): folder z kreatora (`config.dataFolder`) albo `RD_DATA_DIR`; stan none / opening /
  open / failed (ponowienie co 30 s). Okno czyta `dataView()` (rekordy = plik + oczekujące edycje kolejki, pytania),
  `dayData(date)`, `dayFiles(dates)`; pisze `edit(entries)` (pola z bazą) i `logEvents` (tylko rodzaje z
  `USER_EVENTS` w `folder.ts`). Zmiany ogłasza `onData` (podpis widoku – bez zmian nic nie wysyła).
- `renderer/store/data.ts`: widok sparsowany modelem (`rdFrom`, `templateFrom`…); `editOf(rel, przed, po)` →
  `diffRecords`; `saveRecord`, `saveRd`, `logEvents`. Zapisy idą po kolei (T517): zmianę licz w jej kolejce funkcją
  na aktualnym rekordzie (`trySaveWith`, `updateRecord`, `saveDay` z `dayFilesNow`), nigdy od `raw` z propsów –
  dwie szybkie zmiany dawały fałszywy konflikt. „Cofnij” = odwrotność jednej operacji, toast i zdarzenia po `isSaved`.
  Przycisk, który zapisuje: `useBusy` (także „+ Szablon” i „+ Rutyna” – `create` idzie przez `run`, więc klik i Ctrl+N w czasie zapisu nie robią drugiego rekordu; przytrzymany Ctrl+N – `repeat` pomija jeden wspólny `useNewShortcut` w `lib/escape.ts`). Karta, która znika dopiero z nowym odczytem dnia (widok czyta się po zapisie, dzień – później): `useHeldBusy(seen, key?)` (D949, T5224, `lib/busy.ts`; `key` – wstrzymanie osobno dla każdego, T5315) – akcja zakończona `true` trzyma przycisk do innego `seen` (`DayModel.data`: nowy odczyt, nie przeliczenie) albo `HELD_MAX_MS` (5 s), klik w tej luce pominięty po cichu (flaga przed renderem); odmontowany przed końcem akcji – nic nie trzyma; po nowym odczycie strażnik `keyGuard` z `lib/pressGuard.ts` (T5227: to samo miejsce przez `SETTLE_MS`, reszta dwukliku; zwolnienie po `HELD_MAX_MS` – bez tej chwili); „Skończyłem o planowanym końcu” i „Zostaw” planu porannego (osobne haki: wczoraj / dziś), „Zastosuj” „Wstałeś później?” (`ConfirmPast` – własne `sent`, T5209). Dymek (`toast` w `store/ui`): identyczny dymek bez akcji (ten sam tekst i rodzaj) nie dubluje się – stoi ten sam, jego czas liczy się od nowa; dymki z akcją („Cofnij”) nigdy się nie scalają, każdy ma własny `run`. Czerwony dymek zostawia ślad w main.log (T5203): `toast` – `console.warn` ze znacznikiem `ERROR_TOAST_MARK` (`shared/errorToast.ts`; ekran z `useUi`, tekst, ten sam tekst najwyżej raz na 1 s – `performance.now()`), `windows/mainWindow.ts` (`console-message`) – `warn` „okno: czerwony dymek – <ekran>: <tekst>”; testy liczące `console.warn` pomijają znacznik. Bez treści rekordów (T5208): `maskToastText` w oknie i jeszcze raz w procesie głównym – jedna linia (`shared/oneLine.ts`, to samo co `logValue` huba), od pierwszego cudzysłowu dowolnego rodzaju (`'` i `’` między literami – apostrof, nic nie otwiera) do ostatniego → jeden „…” (jeden cudzysłów albo ostatni otwierający `„` `‚` – do końca), od początku ścieżki albo adresu (`X:\`, `\\serwer\`, `/a/`, `//a/`, `~/`, `schemat://`, `mailto:`) do końca tekstu → `<ścieżka>` (oba szukane w tym samym tekście: ścieżka zaczęta w cudzysłowie – „…” do końca); nazwy bez cudzysłowów – `tracedToast(tekst, ślad, ms)` (ślad własnymi słowami). Kod wspólny z telefonem (cały `src`) bez lookbehind i flagi `v` – `checkPhoneSyntax` w `check-code` (flaga `v` – bez komentarzy; tekst, który wygląda jak `/x/v` po `:`, `(`… – rozdziel go). `oneLine` – liniowo (części między łamaniami, przycięte); `logValue` tnie wartość do 4 × limit przed nim. `dayFiles` pomija dni nieczytelne (brak klucza ≠ brak pliku). `store/day.ts`: `useDay(date)` = `countDay` (te same funkcje co
  prowadzący, `dayContextOf`) na faktyczną chwilę; `useDayCount` / `useDayRead` – to samo plus `failed` (ostatni odczyt dnia się nie udał, T3073); `useDayFiles(dates)`. Zmiana oceniana na dniu (pobudka dziś, „od
  dziś”, zobaczone „Wstałeś później?”) pyta `dayUsable` (pełny albo `away` – znany przy niedostępnym folderze, czeka).
- Edycje dnia na surowym JSON: `shared/data/dayEdits.ts` (`putBlock`, `setCancelled`, `setAsked`…) – nieznane pola
  zostają. Szablon zapisuje `templateJson` (wersje jako mapa po dacie).

## Ekrany (`renderer/features/*`)
- `wizard/` (D294) – kroki pierwszego i kolejnego komputera, szkic w `wizardStore`, podgląd dnia (`countDay`).
- `plan/` – oś dnia (`Timeline`: przeciąganie, nowy blok z osi, krawędzie, rozsuwanie, także „Szablony”): reguły w `os-dnia.md`.
- `today/` – „Dziś”: menu „⋯” = `DayMenu` (`ContextMenu` pod przyciskiem: Esc, klik obok, strzałki/Enter, fokus wraca; `keep` – przycisk nie jest „obok”; zjechanie myszą go nie zamyka); „Przenieś na…” – skróty `moveShortcuts` liczone od dziś, z datą w podpisie; szerokość paneli po prawej osi – jedna `SIDE_PANEL_WIDTH` (`components/ui.tsx`); UX9 i chowanie paneli (D883, Ctrl+\): `dzis-lzej.md`; `MorningPlan`, `LateWakeCard`, `TypeChangeDialog` (`initialTo` – typ już wybrany), `ExchangeDialog`, `MoveDialogs`, `dayActions`, pas wydarzeń nad osią.
  Plan poranny – karta `EnergyOrder` (D369, D377, `energy-order`): `energyOrderCached` (T616 – `energyOrderFor` od nowa tylko przy
  zmianie `energyOrderKey`: plan, migawka, pobudki, pora snu, log, energia, „Zostaw”, miejsca w prognozie, zegar co 5 min; nazwy po
  `rd`/`routines`/`requests`; `resetEnergyOrderCache` w testach; „Ułóż” na planie już takim – dymek `PLAN_ALREADY_TEXT`, karta znika do
  zmiany klucza, T622) (nazwy `nameById`;
  null po „Zostaw” – `asked.energyOrder` w pliku dnia, `leaveEnergyOrder` przez `saveDay`, jak inne pytania planu porannego),
  „Ułóż” = `arrangeDayBlocks` (`variantStarts` → `withPushed`, jeden wpis `trySaveWith`; po `isSaved` – `window.rd.planArranged`,
  linia paska „Przestawiono: … · Cofnij”); tylko dziś (`MorningPlan` stoi tylko w dniu bieżącym).
  „Najtańsza zamiana” (N22) i „Wstaw regenerację tutaj” (N3) przy ostrzeżeniu o rezerwie, `proposalMemory`, `countedPlan` (też „Ułóż”) – reguły `propozycje-energii.md`.
  Pobudka dnia (`TodayPage`, `CalendarPage`) = `setDayWake`: zapis pobudki i jednorazowe przesunięcie własnych bloków
  elastycznych dnia przed pierwszym stałym (`wakeChange`/`wakeShifted`, D334) – liczone z migawki dnia silnika i planu pokazywanego
  (`WakeDay`: w „Dziś” z `model`, dla dziś w Kalendarzu `wakeDayOf`; zaczęte zostają), jeden „Cofnij” – także bez przesuniętych bloków (D1112; pobudka i bloki tylko, gdy
  stoją jak je zostawiono; „Wstałem teraz” i linia jutra – `wstalem-teraz.md`); reguła „przed pierwszym stałym” jedna z `dayPlan` (`morningBound` – jak w 1.0.3, także z odwołanymi; `wakeShiftedStart`).
  „Usuń” (`leavesByCancel`: blok migawki albo sesja dodana odpowiedzią „tak” – odwołanie, własny – wyjęcie z pliku) zaczętego bloku (`removeDayBlock(…, begun)`, D336; niezaczęty / już skończony – zwykłe usunięcie): biegnący najpierw `removeBegun` (timer; kod `alreadyOver` / `notBegun` – tylko plan), koniec cofany tylko przy ostatecznej odmowie
  zapisu planu (konflikt zostaje pytaniem); „Cofnij” = najpierw plan, potem `undoRemove` (odmowa – plan i załączniki jak po usunięciu, toast, bez „Cofnięto” – CO-4).
  „Wstałeś później?” (D337): pierwsze pokazanie karty to `question.seen` w logu (`window.rd.seen`, id `lateWakeMoved:<dzień>:<godzina>:<pobudka>`,
  `lateWakeSeenId`); silnik bierze pierwsze takie `facts.seen` dla tej pobudki dnia (`lateWakeSeenEnd`), inna pobudka / wartość spoza dnia – z planu.
- `calendar/` (D295, `MonthGrid` wspólna z kreatorem; `cell().events` – wiersz „kropka · pierwsze · +N”, kreator ich nie daje; „Wczytaj PDF zjazdów” D357: `window.rd.zjazdyRead` → podgląd w `ZjazdyPreview` zamiast siatki,
  poprawki w `zjazdyStore` (szkic przeżywa zmianę ekranu), logika bez DOM w `zjazdyDraft` (`toSave`), „Zapisz” = `zjazdySave` w `inTurn` okna
  (T517), toast „Cofnij” = `zjazdyUndo` (sobota zjazdu o nic nie pyta – analizy tygodniowej nie ma, D467); w tożsamości testowej
  plik z `RD_E2E_PDF` zamiast dialogu), `templates/`, `requests/`, `routines/`, `history/`,
  `settings/` (`SharedSettings`, `CategoriesSection`, `LecturesSection`, `settingsStore` – od jutra / dziś / daty). Strona ze spisem (UX14) – `ustawienia.md`.
- `week/` – „Tydzień” (D356, D360): reguły w `tydzien.md`.
- `allday/` – wydarzenia całodniowe i wielodniowe (D405, D406): pas, karta, linie „Cofnij”; reguły w `allday.md`.
- `stats/` (E12, D358, 1.3.0) – `StatsPage` (okres 4 tygodnie / 3 miesiące / od początku; cztery sekcje, każda z wykresem SVG i tabelą),
  `Charts` (ręczne słupki i słupki ułożone, bez zależności), `statsView` (skale, miejsca słupków, teksty – testy `tests/web/stats-view.test.ts`).
  Liczy je `folder.stats(okres)` (IPC `stats`): dni zamrożone z plików ocen (`gradeIndex`), każdy dzień przez zadanie procesu pomocniczego
  `stats` do zdarzeń z `know` (`engine/stats.ts`: `dayStats`, `statsOf`), pamięć wyniku dnia po jego wejściach; dzień bez czytelnego loga =
  „nieczytelne”. „Energia” check-inu = średnia zadanych pul (25–100, T1522). Strona jest jedną pozycją w `PAGES` (`store/ui.ts`); cyfry Ctrl+1…
  idą w kolejności menu (`DIGIT_PAGES` w `app/pages.ts`, D362).
- Serie (T709): `useData().series` / `seriesPlans` (do `countDay`), `window.rd.series*` → `SeriesResult` – reguły `dane.md`.
  Ekrany (T711–T714): `features/series/` (`BlockSeries`, `SeriesFields`, `seriesForm`, `scopeAsk`, `seriesActions`, `SeriesEditor`); testy `tests/web/series-*`, `tests/e2e/series.spec.ts`.
- `app/Questions.tsx` – pytania kolejki i kopii konfliktowych („tutaj” / „tam”, z `EditQuestion.sides` – nazwy urządzeń: własna kopia telefonu, D836); `lib/recordText.ts` – pola i wartości po ludzku.
  Drogi z komunikatów (UX3): „Historia” przy „Nie mogę teraz odczytać” i przy pytaniu o uszkodzony plik = `openHistoryOf(rel)` (`store/ui.ts`; `pick` `kind: 'history'`, id `rodzaj/id` z `historyKey` – `shared/data/paths.ts`, bierze go `HistoryPage` przez `takeFoundPick`); „Ustawienia” w banerze kopii = `openPick` sekcji `settings-data`; „Otwórz kreator” przy folderze niewybranym = `patchWizard({ open: true, asked: true })`. `Section` ma `scroll-mt-[4.5rem]` (pod przyklejonym paskiem „od jutra”).
- `search/` – paleta Ctrl K: reguły w `szukanie.md`.

## Pułapki
- Selektor zustand musi zwracać tę samą wartość dla tego samego stanu: `s.view?.x ?? []` tworzy nową tablicę przy
  każdym wywołaniu – React zapętla się i odmontowuje całe okno (pusty `#root`, wyścig przy starcie). Stała `NONE`.
- Zdarzenie z `at` zaokrągla się do najbliższej minuty – dzień liczony na początek minuty go nie widzi (T447).
- Odrzucone pole (D347, D959): powód tylko pod polem w `FieldShell` (wspólny dla `CommitField` i `TextField`, więc dla wszystkich pól i `dayTime`; komputer i telefon)
  do kolejnej zmiany pola albo Esc (warstwa Esc – czyści też gdy pole nie ma fokusu); bez dymka w rogu (T5320; wyjątek D981 – odmowa w ruchu zamknięcia, `lib/closing.ts`, T5325), czerwona ramka zostaje. Układ
  pola (szerokość, `flex-1`, `min-w-0`) idzie w `shellClassName` (powłoka `.field-shell`), `className` to wygląd inputu; miejsce komunikatu to jawny `errorPlacement` pola (`float` domyślnie – nic nie rusza, nie zabiera kliknięć; `below` w formularzach i przy `w-full` w siatce); kolor `text-rose` jest w `contrastPairs`.
- Pola zapisują się przy opuszczeniu albo Enter (`CommitField`, `TextField`); Esc cofa, kolejny Esc zamyka warstwę
  (`useEscapeLayer`; pole odpowiedzi: `onEnter` zapisuje, `onEscape` zamyka edytor). Natywny `<select>` (`Choice`) tylko w oknie głównym – pasek go nie ma (check-code).
- Notatka bloku (`features/note/`): reguły w `notatka.md`.
- Testy E2E: `launch({ data: true })` daje pusty folder (`RD_DATA_DIR`) – bez niego okno pokazuje kreator. Wartości
  pól sprawdzaj `toHaveValue` (tekst strony ich nie zawiera). `RD_E2E_SHOTS=<folder>` zapisuje zrzuty w testach E3.
  Blok na osi otwieraj `openBlock(kafelek)` (`app.ts`, klik w godzinę z lewej) – środek niskiego kafelka w wąskim oknie to napis kosztu (D501), który otwiera okienko kosztu, nie panel.
- Telefon (TEL3): `components/compact.ts` `CompactContext` (true tylko w `mobile/app/Shell.tsx`) – `App` bez `SideMenu`, „Dziś” (`CompactPanel` w
  `TodayPage`) – panel bloku nad osią (`phone-block-panel`), panel boczny niepokazany; `window.rd` telefonu – `mobile/host/host.ts` (reguły `telefon.md`).
- Kolory nowych tła tekstu dopisz do `contrastPairs(theme, jasność)` (`shared/theme.ts`) – test kontrastu w obu trybach, w ciemnym przy każdej jasności; kolor liczony w kodzie – z `useTheme()` (reguły `wyglad.md`).
- Podpis widoku (`hub.signature`) obejmuje pliki dni wczoraj–jutro; inne dni okno czyta ponownie co 30 s
  (`useDayData`, `useDayFiles`). Pole, którego wartość schemat odrzuca po cichu (pobudka dnia 04:00–12:00), dostaje
  zakres w polu (`TimeField range`) – inaczej zapis „znika”.
- `DataHub`: zamknięcie jest ostateczne (`shutdown` – otwarcie po czasie oczekiwania zatrzymuje folder, bez ponowień);
  otwarcie innego folderu czeka na trwające; nieczytelny config.json → `unknownFolder` (nie kreator). Testy z wolnym
  albo nieudanym startem: opcja `start` (`tests/fs/hub.test.ts`).
