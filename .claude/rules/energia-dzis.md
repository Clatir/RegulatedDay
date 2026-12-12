---
paths:
  - "src/shared/engine/energy.ts"
  - "src/shared/engine/energyCurve.ts"
  - "src/shared/engine/reserveCause.ts"
  - "src/shared/engine/energyTrack.ts"
  - "src/shared/engine/regenHere.ts"
  - "src/shared/engine/energyOrder.ts"
  - "src/shared/engineView.ts"
  - "src/renderer/features/plan/energyDraw.ts"
  - "src/renderer/features/plan/EnergyLanes.tsx"
  - "src/renderer/features/plan/ReserveCauseHint.tsx"
  - "src/renderer/features/plan/dayItems.ts"
  - "src/renderer/features/today/DayWarnings.tsx"
  - "tests/unit/engine/energy-one.test.ts"
  - "tests/unit/engine/energy-two-models.test.ts"
  - "tests/unit/engine/reserve-cause.test.ts"
  - "src/shared/engine/dayCourse.ts"
  - "tests/unit/engine/day-course.test.ts"
  - "tests/web/day-course-axis.test.ts"
  - "src/renderer/features/today/EnergyBands.tsx"
  - "src/renderer/features/today/NowStrip.tsx"
  - "src/renderer/features/today/axisCursor.ts"
  - "tests/web/energy-bands.test.ts"
  - "tests/web/now-strip.test.ts"
  - "tests/web/axis-cursor.test.ts"
  - "src/renderer/lib/stickyHead.ts"
  - "tests/web/axis-drop.test.ts"
---

# Jedna energia dziś (D688–D691, 1.40.0)

Źródło prawdy: specyfikacja „Model energii” (Grep `Pula jest na poziomie rezerwy`) i „Czytelna energia” (Grep `Dziś od teraz jedna energia`,
`Obwódka przy przyczynie`); testy `energy-one.test.ts`, `energy-two-models.test.ts`.

## D688 – jedno źródło „dziś od teraz”
- `energy.ts` `energyNow(ctx, dzień, energia)` = `computeEnergy(…, { assumePlan: true })` (D641, D665 – jak pasy), pamięć po obiekcie energii (`nowMemo`);
  dzień inny niż dziś (`ctx.date` ≠ `logicalDayOf(ctx.now)`) albo energia nie z `computeEnergy` (`counted` – zrobiona ręcznie w teście) – ta sama energia.
- Flaga `EnergyState.assumedPlan` (każda energia z `assumePlan`) – `energyNow` bierze ją taką, jaka jest; fikstura testu „energii dziś” ją ustawia.
- Biorą ją: ostrzeżenie dnia (`DayWarnings.tsx` `dayWarningTexts`), N3 (`regenHere` – w środku, przeliczenie z `assumePlan` dziś), N22 i „Ułóż”
  (`cheapestSwap`, `energyOrderVariant`, `gapEstimates` – w środku; `orderSearch` przelicza z `assumePlan` dziś), klucze okna (`energyOrderKey`,
  `cheapestSwapKeyOf`), kolor paska (`engineView` – `tone`) i warunek linii rezerwy, rysunek „Dziś” (`dayItems.ts`). `widgetModel` daje `drawn`
  (`EngineInput.drawn`; bez niego `engineView` liczy `energyNow` sam).
- Linia rezerwy paska i jej powiadomienie – `engineView.ts` `reserveDescents(energia dnia, drawn)`: dla puli z `drawn.atReserve` zejście z komunikatem
  z faktów (minuta, id linii – jak prowadzący i gra, `sightingOf`), a gdy fakty go nie mają – pierwsze z komunikatem z rysunku. Jedna linia na pulę i dzień:
  linia puli widziana albo odpowiedziana dziś zachowuje id (`lineAt` z `reserveLineAt`; wiek powiadomienia – z własnej minuty zejścia `at`), `sightingOf` bierze
  wtedy widzenie linii puli, nie wcześniej niż zejście; powiadomienie – id bez minuty (`notice:<dzień>:reserve:<pula>`), najwyżej raz, także gdy pokazane pod
  starym id z minutą (`notice.shown` z tym prefiksem). `widgetModel.drawn` – getter (liczony, gdy ktoś pyta). Dwa zejścia puli w jednym bloku – jedna przyczyna.
- Z faktów (bez opcji): prowadzący (`newDescents` w `folder.ts`), nagroda, gra, oceny, zamrażanie, statystyki, kalibracja, warianty przy zejściu
  (`variantCauses`, `planCause`), `breakWay`, `before` sygnału.
- Pułapka: „Ułóż”/N22 mogą przestawić blok, który rysunek zakłada (planowany start minął, niezaczęty) – przeliczenie liczy go wtedy z nowego miejsca.

## D689 – jeden próg
- `energyCurve.ts` `atOrBelowReserve(v, rezerwa)` – `v <= rezerwa` na dokładnej wartości (nigdy liczba z ekranu): ostrzeżenie (`forecast.reserveAt`) i zejścia
  (`energy.ts`), obwódka (`reserveCause.ts` – `drops` silnika; tor ręczny – z próbek), jaśniejszy słupek pasów (`energyDraw.ts` `spansAbove` – pełny tylko nad
  rezerwą), pasek kolumny i kropka (`shadeOf`: „poniżej rezerwy” – dokładna wartość krzywej, „uwaga” – liczba na ekranie; najsłabsza pula i najciemniejsza
  minuta – po dokładnej wartości, `exactAt`, `Weakest.exact`).
- Słowa obwódki: „Tu głowa schodzi do rezerwy (28 → 19)” (`ReserveCauseHint.tsx`); legendy i kropka – „na rezerwie albo niżej” (`STRIP_STATE_NAME.low`,
  `EnergyLanes` „jaśniej – …”, `energyTitle`).

## D690 – zakres
- `forecast.reserveAt` (ostrzeżenie), `forecast.min` (N19, D529, N3, N22, „Ułóż” – także `orderSearch` `until`) i `EnergyState.drops` (obwódka, N3) – od teraz do
  końca osi (`end`), także po porze snu: zejście po porze snu ma propozycję.
- `drops`: pula na rezerwie albo niżej teraz – zejście „teraz”, blok najdroższy w niej w minucie teraz (nikt – bez obwódki; N3 i `descentPlace` go
  pomijają – komunikat rezerwy); do tego (także po „teraz”) pierwsza minuta k > teraz (i > check-in) ze stanem na rezerwie albo niżej, gdy w k − 1 był nad nią – zejście sprzed „teraz” nie daje obwódki
  późniejszemu blokowi; dzień całkiem miniony (`now` = koniec siatki, T-e3) – pierwsze zejście dnia od check-inu (historia; późniejsze – nic,
  `hourlyAt` wtedy cały dzień); przyszły – od początku krzywej. `energyTrack` przenosi je na minuty logiczne (`EnergyTrack.drops`).

## D710 – „Odcinam się” na osi i pasach
- `energyTrack.ts` `cutoffSpans(state)` – odcinki `facts.disconnect` w minutach logicznych (trwający – do `state.now`); `dayItems` → `DayAxis.cutoffs` i
  `EnergyTrack.cutoffs` (`columnEnergy` – `withCutoffs`). Rysunek: `Timeline` (`cutoff-band`, podpis `cutoffText` „Odcięcie HH:MM–HH:MM”), `EnergyLanes`
  (`energy-cutoff`, wzór SVG), `EnergyStrip` (`week-energy-cutoff`); dymek – `hoverText(…, cutoff)` z `CUTOFF_HOVER`. Kolory – tokeny `--color-cutoff`,
  `--color-cutoff-hatch`, `--color-cutoff-text` (`index.css`, półprzezroczyste, osobne wartości jasnego i ciemnego trybu – trzymają się przy każdej jasności tła).

## D691 – blok obwódki
- W minucie k − 1 blok o największym koszcie w tej puli (> 0), z przodu albo w tle: kosztu całości – udział tej minuty (`spentWhole(…).of(id, m)` – ten sam
  rozkład `oneWhole`, policzony dla jednego bloku), `hourly` – koszt na godzinę × udział (`hourlyAt`, tylko minuty od teraz). Remis: z przodu przed tłem, później
  zaczęty, mniejsze id. Nikt nie kosztuje – `id` null, bez obwódki (zastępuje T2562; tor bez `drops` – stara reguła `ownerAt`).
- N3 (`descentPlaces`) bierze te same `drops`: blok obwódki i jego miejsce w prognozie (bieg przez minutę k − 1, inaczej pierwszy).

## D1031 – przebieg dnia pasów B+ (T5690–T5697)
- `dayCourse.ts` `dayCourse({ day: model, track: dayAxis(...).energy, now, today })` – czyta tor pasów przy osi (nie liczy energii od nowa): chwile puli
  (`now`, `checkIn`, `noon`, `afterWork` = `forecastWorkEnd`, `dayEnd` = pora snu – za końcem krzywej przycięta do niego, T5725, `min`), `points` wykresu (`past` ≤ teraz, punkt „teraz” wspólny), `lowest`,
  `workEnd`; `courseAt(course, minuta)` – kursor / koniec przytrzymanego bloku (przed check-inem i za osią – null). Wartości `curveAt` + `onScreen`, próg D689.
- Zakres `min` / `lowest` – od teraz do końca osi (D690, jak `forecast.min`), nie do pory snu. Dzień miniony – wszystko „było”, przyszły – prognoza z przyjętego.

## D1030–D1032, D1036 – pasy B+, pas „Teraz”, kursor osi (T5710–T5729)
- `TodayPage`: `course = dayCourse({ day: model, track: axis.energy, now: isToday ? now : null, today })` (null – bez pasów B+); `EnergyBands` nad osią (komputer i telefon; komputer – `sticky top-0` w `day-scroll`, T5717; telefon – nieprzyklejone, w „górze” dnia: schowana góra `useDayPanels` `top` – bez pasów, D1036, T5727),
  `NowStrip` (`nowStripOf` – `timerNow` fg, `course.workEnd`, `course.lowest`) tylko dziś na komputerze. Liczby wyłącznie z `course` (`bandHead`, `tipRows`, `courseAt`) – nic nie liczy energii od nowa.
- Ochra = `low` (D689, dokładna wartość) – klasa `text-warn`, nigdy porównanie liczby z ekranu. Okienko: `useEscapeLayer` + `useOutsidePointer`; komputer – `mousemove` paska otwiera (nie `mouseenter`: dzień przewinięty pod nieruchomą mysz nic nie otwiera, T5851),
  `mouseleave` całej siatki zamyka, klik klawiatury (`detail` 0) przełącza; telefon – dotknięcie przełącza, dotknięcie okienka zamyka (T5855). Przycisk paska bez `aria-label` (nazwa = treść + `sr-only` „– przebieg dnia”), otwarte okienko – `aria-describedby` (T5853);
  „o 17:30: N” bez miejsca obok nazwy – sama wartość (`data-short`, pomiar wiersza `band-<pula>-row` raz na chwilę, T5854); tło wykresu `fill-panel` (T5856).
- Kursor (`axisCursor.ts`, zustand poza `DayView`): `Timeline cursor.onMove` – mysz nad osią (siatka 5 min, `[data-tile-id]` pod wskaźnikiem; przycisk wciśnięty, `dragRef`, `grid.range` – null;
  palec – nic), telefon – `onHold` kafelka mówi `{ minute: endMin, blockId, held: true }`, `onEnd` i pierwszy ruch przeciągania – null (sama obserwacja, `usePressGesture` bez zmian).
  `axisMomentOf`: blok – jego `endMin` z osi, pusty – minuta. Linia `AxisCursorLine` (`Timeline cursor.line`, `pointer-events-none`). Cel zdarzenia musi leżeć w DOM osi (`cursorOf` – portal okienka kosztu daje null, T5859);
  `scroll` (przechwycenie okna) czyta oś od nowa w ostatnim miejscu myszy (`lastPointer`, `elementFromPoint` w osi; pasy albo nic – null, T5858).
- Przyklejone pasy komputera (T5850, T5852, T5860): `useStickyHead` (`lib/stickyHead.ts`) – `--sticky-head` na przewijanym pudle; kafel osi – `STICKY_HEAD_MARGIN` (scroll-margin: fokus D1011 pod pasami),
  `useAxisOpening` – `reserved` = `stickyHeadPx`, `axisPoint().shown` – sprawa nad pasami nic nie planuje, litery pasów przy osi pod pasami. Korzeń `Timeline` – `isolate` (nic z osi nie wychodzi nad pasy).
- D1036 (T5726): `HeldPoolsRow` (telefon, obok `day-scroll` w `relative`) – przytrzymanie przy pasach nie całych w `day-scroll` (albo bez pasów: `bandsRef` null) → wiersz `held-pools-row`
  „koniec 17:30: Głowa 35 · …” (`courseAt`, `low` – ochra, `Whole`; `scrollWidth` > `clientWidth` – litery G E B C), `pointer-events-none`; miejsce `heldRowPlace` raz na przytrzymanie: u góry, na dole, gdy kafelek (`[data-tile-id]`) sięga pod górny wiersz.
- D1032: `useMachine(s => s.prefs.energyLanes)` → `Timeline lanes`; bez pasów nie ma `EnergyLegendHelp`, liter `EnergyLegendRow`, `PoolsPanel`/`PoolsGutter`, a `AllDayBar endPx` = 0.
- Kafel (D1030, `Timeline tileLook`): `border` 1 px + `border-l-4` w `categoryStrong`, tło `bg-panel`; `current` (`blockNow.front`) – `bg-accent-soft border-accent`, `data-current`; miniony / zaparkowany – `bg-bg`.
  Zakładany kafelek (`data-supposed`) odróżnia przerywana obwódka w kolorze kategorii, nie tło. Linia „teraz” – ton `lamp` (akcent), 2 px, na komputerze chip godziny `marker-now-chip` w kolumnie godzin.
