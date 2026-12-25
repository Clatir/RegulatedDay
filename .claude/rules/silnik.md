---
paths:
  - "src/shared/engine/**"
  - "src/shared/time/**"
  - "src/shared/model/**"
  - "src/shared/calendar/**"
  - "src/shared/import/**"
  - "tests/unit/engine/**"
---

# Silnik dnia (E1)

Źródło prawdy: specyfikacja, rozdział „Model dnia” (Grep po nagłówkach `**Granica i koniec pracy**`, `**Przedłużenie
i przekroczenie**`, `**Czas wolny, regeneracja i projekty**`, `**Przykład (dzień zwykły)**`) i „Bloki”. Decyzje T412–T430.

## Pliki
- `time/zone.ts` – przesunięcia stref (Intl, pamięć na godzinę UTC), czas ścienny ↔ chwila, godzina podwójna/nieistniejąca.
- `time/day.ts` – dzień logiczny 04:00–04:00 Europe/Warsaw; minuty logiczne 240–1679 (00:00–03:59 = +1440). „Teraz” do startów i porównań
  ze startem – `ownLogicalMinuteOf` (druga 02:xx → 03:00, CZ-1; wyświetlanie – `logicalMinuteOf`); godzina przeskoczona wpisana – `skippedHourOf` (`SKIPPED_HOUR`, CZ-3).
- `calendar/holidays.ts` – NYSE, CME_FX, UK (LSE), PL; reguły + `HOLIDAY_EXCEPTIONS` (każde wydanie może dopisać).
- `model/categories.ts`, `model/settings.ts` (typy dni, zakresy, oś zmian `settingsOn`), `model/plan.ts` (szablony
  z wersjami, plan wykładów, plik dnia), `model/events.ts` (rodzaje zdarzeń logu, `parseEvent`, `daySnapshotOf`),
  `model/ids.ts` (losowe i wyliczane identyfikatory).
- `engine/createDay.ts` – deterministyczna migawka dnia (szablon, ustawienia daty, wykłady, sesje ze strefy NY ze
  skróceniem, przesunięcie pobudki) i `dayPlan` (migawka + plik dnia); `templateDayBlocks` – jedyna droga bloku wersji do dnia (koszt, długość, miejsce i obecność bloku w dacie – `templateBlocksOn`; D640, D649, D1119 – `na-stale-w-szablonie.md`).
- Wybór szablonu dnia (`templateFor`: typ + dzień tygodnia, inaczej domyślny typu; przy kilku pasujących wygrywa mniejsze id – cicho) i jego opis (D563 P3, D72 – bez blokady): `templateClashes` / `templateUnused` / `freeWeekday` w `model/plan.ts` (domyślny i szablon dnia tygodnia się nie zderzają; archiwum i inny typ – nie; wersje nieczytane); okno: ramka `template-clash` w edytorze (`templates/clashText.ts`), „· nieużywany” na liście, „+ Szablon” przy domyślnym zaczyna od `freeWeekday`, id nowego szablonu przez `idAfter` (nigdy mniejsze od istniejących – nowy nie wygrywa po cichu). Testy `template-clash.test.ts` (unit i web).
- Sesje w szablonach (D511, D515, T1340–T1359, T1400–T1419, T1450–T1461): wpis = blok szablonu z `PlanBlock.session` i własną godziną
  (`isSessionEntry` w `model/plan.ts` – jedna reguła, bez kategorii; `zone`, `markets`, `days` – 7 odpowiedzi, `id` – sesji,
  `sessionIdOf`); godzina polska „jak zwykle”. `model/templateSessions.ts` – `daySettingsOf` (wpisy bez „nie” w dniu tygodnia
  w `settings.sessions` migawki; szablon przeniesienia bez znacznika albo wersja bez `sessionsMoved`, brakujący `sesje-<typ>`
  – dzień z `movedLayer`), `snapshotSettings`, `entryDef` (blok – `SessionBlockFields`), `knownSessionDefs`, `templateMarkets`,
  `sessionOwnersOf`; `model/sessionMigration.ts` – `moveSessions` (raz, bez kopii i nowych id dni, też zarchiwizowane,
  znacznik wersji), `staleVersionFixes`, zmiany `sesje-w-szablonach[-<data>]` z `movedLayer` i `movedSessions`. Zmiana typu
  przenosi sesje w planie sama (`typeChange.ts` `sessionMoves`, `planWith`; blok ze zmiany typu – `PlanBlock.byType`). Dni sprzed – warstwa.
- `engine/templateApply.ts` (D540–D545, T1900–T1905) – „Zastosuj / Odwołaj szablon w…”: kopia bloków wersji dnia z id `templateBlockId` (jak własny dzień szablonu – `isOfTemplate`), kolizja = nakładanie w czasie bez tła, `asksMode` (pytanie tylko bez bloków szablonu), „Nadpisz” nie rusza zaczętych i `layerKept`; okno – `features/templates/applyDays.ts`, `ApplyTemplate.tsx`, daty – `shared/dateInput.ts`.
  Dziś i dni minione (D546–D552, T1911–T1961): `judgeApply(t, day, ApplyTiming)` na godzinach „jak dzień je ma” (`asTheDayHasThem`) – „od teraz”
  (`movesWithNow`, `moved`), minione (koniec ≤ `nowMin`), powody `left` przed kolizją (`anchoredClosure`), `takeGoneBy` (wspólne z procesem
  głównym); miejsca bloków – `placesOf` (siatka dnia, bez buforów; to samo w `templateDoneDrafts` – przegląd r2); kolizje na indeksach siatki (`DayRun` – siatka),
  „minione” – chwila końca ≤ teraz (`goneByAt`, `ApplyTiming.at`), zegar tylko do zapisu startu bloku obok (r3). Plik i fakty jednym krokiem `folder.applyTemplateDays` (`templateDoneDrafts`, `recordWith`, `barDay(…, file)`), „Cofnij” –
  `judgeTemplateUndo` + `undoTemplateDays` (`templateDoneUndo`, `kept`); najpierw ocena, potem `edit` i fakty wg wyniku kolejki
  (wpisy `whole`, `EditQueue.applyStep` – wycofanie w tej samej turze; czeka na folder – zaliczenia należne `owed.json` / `settleOwed`, D552); `dayRuns` (biegi dla okna); `takeIn` (wspólne z pytaniem kolizji);
  dzień zamrożony – `regrade` / `regradeDue` / `regradeEdit`; przebieg prowadzącego w trakcie – `planWrite` (T1950–T1961).
- `engine/facts.ts` – log → fakty (przebiegi bloków, prośby, „Odcinam się”, zatwierdzenia, odcinki); `viewAt(f, m)`.
- `engine/blocks.ts` – `BlockInfo` (klasa, czeka na „Zacznij” – tylko stała sesja, wykład/zjazd, oznaczenie „po pracy”).
  Oznaczeń bloku nie ma (D467): `PlanBlock` nie ma `tag` ani `waitUntilMin` – stare pola zostają w pliku nieczytane
  (`blockJson`, `templateJson` nadpisują tylko pola modelu), `block.start.planned` nie pisze `tag`.
- `engine/forecast.ts` – prognoza planu od minuty m (tryby `window` i `typical`); sztywna oś (D708, D701) i łańcuch `chain` – reguły `sztywna-os.md`;
  `day.ts` `shownForecaster(ctx, state, chain?)` – ta sama
  prognoza co `DayState.forecast` dla innych bloków (widok, bufor, typowe długości raz), `typicalOf`; `grid.ts` `logicalSpan` – minuty osi
  jak zegar na obu końcach (jak przed J3: doba 25 h – powtórzona godzina raz, bloki po sobie się nie nakładają) – ta sama w `dayAxis` i podglądzie.
- `engine/pushApart.ts` (D367; liczone łańcuchem `chain`, `shown` – sztywna oś, D708) – `pushApart(ctx, state, planPoZmianie, id, { atMin, only, hold, onUnsettled, maxRounds, placed })` (`only` – kolejne podane wprost, N17) (`placed` – inne
  bloki postawione tą samą zmianą, D528: trzymają starty, blok, który stanąłby tuż przed takim, idzie za nim; `ownMinuteIdx` – start z własnym numerem) →
  `PushedBlock[]` (stary start, zapisany `startMin`, `shown` – oś prognozy, dziś; `planned` – oś planu, inne dni i szablon):
  kolejne = pokazane w `state.forecast` od miejsca bloku; zaplanowane nie później idą za nim (ułamkowe starty w kolejności osi);
  kolejność z pierwszego przeliczenia, potem rundy do punktu stałego (starty tylko rosną) – zapis, gdy blok przesunął się później,
  musiał pójść za blokiem, był zapisany albo jego start wypadłby przed wcześniejszym; kolejne zapisane starty zawsze różne (minuta
  dalej; przy 03:59 / `hold` – przejście od końca przez `hold`: przed następnym bez nakładania, nigdy przed blokami przed nim, inaczej
  jak najbliżej i `onUnsettled`); przeliczenie dla `shown`/`planned` tylko po zmianie w ostatniej rundzie lub przejściu. `axisMoves(ctx,
  state, plan, 'forecast' | 'plan')` – każdy blok, który zmienia miejsce na osi (podgląd: przesunięte, zakotwiczone, przepuszczone). Start z własnym numerem
  minuty (doba 25 h: druga 02:xx → 03:00), najwyżej `PLAN_MAX`, `hold` (szablon; przy końcu doby może dać wcześniej). Tylko
  elastyczne z własną godziną, w pierwszym planie, niechronione, niezaczęte. `withBlock`, `pushedText`. Testy: `push-apart.test.ts`. Reszta dnia (N17, `shiftRest.ts`) – `zmiany-grupowe.md`.
- `engine/decompress.ts` – bufory dekompresji (N7, D386, D403, D569, D580–D583, T2450–T2458): reguły `dekompresja.md`.
- `engine/energyOrder.ts` (D369, D374, D377, T608–T616) – „Ułóż pod energię”: kolejność elastycznych (także chronionych) w
  przerwie między stałymi pod najniższą energię dnia (reguły `prosby-warianty.md`); `shownForecaster`, `orderable`, `judgeDay` + `computeEnergy`.
- `engine/gaps.ts` (D368, D373, D375, T596–T601) – `logGapTriggers` z logu, każdy z id swojego zdarzenia (koniec przed planowanym –
  nie `plan`/`fixedNoReaction`, także `park` zapauzowanego; `block.shorten`; odwołanie / zaparkowanie niezaczętego przez Ciebie –
  pierwsze zdarzenie `BlockFact.gone`; `plan.freed` okna – `DayFacts.freed`, bierne; jednego bloku liczy się nowsze z zachodzących
  na siebie (`newestFreed`), póki zwolnienie trwa: `how` remove / shorten, koniec w planie ≤ `end`). `slackOf` – ile
  zwolnionego czasu zostało: niosą go bloki biegnące przez miejsce, zaczęte z wyzwalaczem i następne bloki planu zaczęte po nim
  (ręczny „Start” = „Dalej”; pominięty wcześniejszy elastyczny, także należny – wypełnia), inny blok zaczęty w luce ją wypełnia,
  zużywają minuty pierwszego planu bez nich i ponad ich długość (T607). `targetOf` –
  pierwszy blok o swojej godzinie od miejsca (należne pomija), musi być `pushable`. `gapsNow(ctx, state)` (`gapNow` – pierwsza) –
  wyzwalacze jednego bloku razem, także wyczerpane (`gap:<dzień>:<id najwcześniejszego>`, `keys`; odpowiedź na każdy), `tryMin` = min(wolne, zostało),
  `minutes` = tyle, ile `closeGap` przesunie (bufor zostaje). `closeGap` – lustro `pushApart`: elastyczne od luki do pierwszego
  stałego/czekającego, każdy o `tryMin` wcześniej, nie przed teraz ani przed blokiem, który zostaje; zapis = prognoza.
  `freedByEdit` – pola `plan.freed` (usunięcie: suma długości z zakotwiczonymi). Testy: `gaps.test.ts`.
- `engine/gapFill.ts` (D624, „Rozłóż w luki” – reguły w nagłówku pliku i `sprawy.md`): `fillGaps`, `dayGaps`, `gapBounds`, `fillDayGaps`. Testy `gap-fill.test.ts`.
- `engine/day.ts` – `computeDay`: granica, koniec pracy, klasyfikacja minut, budżet, regeneracja, minimum, pora snu,
  twardy koniec, pula, regeneracja każdej minuty (`rest`, dla energii); `newSegments` (odcinki do zapisu przez
  prowadzącego); `settingsAtMinute`. Energia (E2) – osobne reguły `energia.md`.
- E11 (T546–T550): `import/zjazdy.ts` (parser PDF z elementów tekstu), `import/zjazdDay.ts` (`zjazdDayRaw`,
  `withoutZjazd`, `zjazdTypeRaw`, `classImport`, `sameDayFile`); bloki `origin: 'zjazd'` i zajęcia zdalne w dniu zjazdu
  (`blockInfos(…, routines, typeAt)`, D359) są `lectureOrCommute`; `PlanBlock.name` – nowe pole bloku dopisz w `planBlock()`,
  `planBlockFrom` i literale w `blockInfos`. `RULES_VERSION` 7 od 1.4.0 (`block.shorten`, D365), 8 – serie w `day.create` (T716), 9 – bez drugiej
  zmiany (D467), 10 – bloki bez komputera same, zamiana przy „Zacznij” (D475, D478) i grupy w prognozie (T1162), 11 – timer grupy (D493), 12 – przejęcie przodu grupy (T1259), 13 – koszt zaczętego bloku od minuty (`block.cost`, dziedzina timera, bierne – `PASSIVE`; D501), 14 – koszt rutyny (`Routine.costs`, `planned.routineCosts`; D512, reguły `koszt.md`), 15 – sesje w szablonach (D511, D515), 16 – pula „ciało” (D520, T1524), 17 – bloki poza komputerem jednym ciągiem (D553, T1968), 18 – tolerancja trafności z ustawienia dnia (UX13), 19 – koszt −100…100 (D568, T2440; reguły `koszt.md`), 20 – bufory dekompresji (N7, T2453), 21 – N1 bloki przy komputerze jednym ciągiem (`deskChain`, D620) i N4 „Gorszy dzień” (reguły `gorszy-dzien.md`) – to samo wydanie 1.38, 22 – koszt bloku szablonu od daty (D640, T2978, `costsFrom`), 23 – pełny koszt tła, bloki w tle w energii, „Nie licz do energii” (D647–D654; ocena od nowa tylko dni zamrożonych od 22 – `REGRADE_FROM_RULES`), 24 – „Nie licz” bloku „odbył się” (D655), 25 – regeneracja przy komputerze sama o planowanym końcu (D667, `regenPlan`, reguły `timer.md`; w 1.39.0 wyłączona – D693, numer zostaje, T3251; przełącznik `REGEN_AUTO_END` usunięty – T3296), 26 – koszt całości bloku (K1, D695, D696, `WHOLE_COST_FROM`) i R1 – koniec regeneracji pisze komputer, przy którym jesteś, regeneracja bez ciągu przy komputerze (D699, D705, T3295 – to samo wydanie), 27 – sztywna oś (D708, D701: elastyczny przy starcie stałego w tło, `fixedBeside`; reguły `sztywna-os.md`), 28 – „Zakończ o…” (D700, `END_AT_RULE` przycina przebiegi; reguły `zakoncz-kopiuj.md`), 29 – blok obok z odstępem sam o swojej godzinie w biegnącej grupie (D970, reguła `besideStart`, T5299; reguły `rownolegle.md`), 30 – „Zaczyna się sam” / „Kończy się sam” i „Dalej?” po „Cofnij” końca według planu (D1041–D1046, `SELF_RULES_FROM`, T5990; reguły `samoczynne.md`) i „Zaparkuj” jak parking (D1040, `PARK_LIST_FROM`, `engine/parked.ts`; reguły `zaparkowane.md`), 31 – check-in cofnięty (D1069), 32 – check-in przyjęty sam (D1111), 33 – „Na stałe w szablonie” (D1119, T6625) i blok dopisany wstecz liczony jak jego wpis (`addedAsPlanned`, T6667; `poprawki-przeszlosci.md`).
- Serie (OPS1, D381, D382, D401, D404, T700–T719): `model/series.ts` (rekord, `ruleFallsOn`, `seriesVersionOn`,
  `specialOutcome`, licznik `countedBefore`/`seriesLast`, `seriesPlans` – `SeriesPlan { series, last }`, `countDatesToRead`,
  `seriesOfBlock`, `currentSeries` – lista), `engine/series.ts` (`seriesBlocks` w `createDay`, `pushedBySeries` – rozsuwanie
  na osi planu bez bloków odwołanych w pliku dnia, z pamięcią; `withSeriesOccurrences` w `snapshotOf`, `seriesQuestions`,
  `seriesAnswerRaw`, `changedFrom` – „Cała seria” i „To i następne” to wersje jednego rekordu (T715), `withEnd`, `endedOn`,
  `todayOccurrenceEdit` ze znacznikiem `seriesOff`), słowa – `shared/seriesText.ts`. Każde miejsce budujące dzień podaje
  `series` (wymagane w `PlanInputs`/`DayInputs`). Dni minione: zmiana tylko od dziś. Testy: `series.test.ts`.
- E10 (T552–T554): `engine/week.ts` (`horizonDay` – dzień tygodnia i celów, `weekViewOf`, `sessionsOf`),
  `engine/goals.ts` (postęp „x z y”, `goalsStepShown`), `model/goals.ts` (cele w `rd.json`, zakresy). SNT1 (T900–T918, reguły
  `widoki.md`): `horizonDay` daje też `movable` (`blocks.ts` `movableBlock` – jedna reguła z osią „Dziś”), `energy`, `budget`;
  `daysViewOf`, `engine/calendarViews.ts`, `engine/energyTrack.ts`.
- E3: `engine/context.ts` (`dayContextOf`, `snapshotOf` – jedno źródło kontekstu dla prowadzącego i okna),
  `planEdit.ts` (nowy blok, przeniesienie, kopia dnia i szablonu, blok próśb, `wakeShifted` – bloki własne przy zmianie pobudki, D334), `exchange.ts` (wymiana),
  `typeChange.ts` (zmiana typu, „Dodaj bloki typu …”), `lateWake.ts`, `morning.ts` (z wczoraj, pytania sesji i świąt,
  ostrzeżenia, przesunięcie sesji); `model/rd.ts`, `requests.ts`, `routines.ts`, `fields.ts`
  (opis każdego ustawienia z liczbą), `defaults.ts` (zapisy kreatora). Testy: `tests/unit/engine/e3-plan.test.ts`.

## Jak liczy `computeDay`
- Opis liczenia minut, granicy, przedłużeń i prognozy – `silnik-liczenie.md` (wydzielone, T2883).

## Pułapki
- Kroki bloku (D440, reguły `kroki.md`): `PlanBlock.steps`, `DayFile.stepsDone`, `SeriesBlock.steps` – nic nie liczą;
  `dayPlan` kładzie odhaczenia dnia na plan, `snapshotOf` uzupełnia listę migawki starszej wersji (T791).
- Wydarzenia całodniowe (D405) nie są wejściem dnia (`PlanInputs`, `DaySource`, `DayContext`) – strażnik `tests/unit/engine/all-day.test.ts`.
- Godzina podwójna 25.10 (02:00–02:59) należy do dnia 24.10; dzień 24.10 ma 1500 minut, 27.03.2027 – 1380.
- Zdarzenie z `at` w bieżącej minucie nie jest w `viewAt(m)` (ściśle przed m) – test przykładów liczy stan „inclusive”.
- Blok zakotwiczony do bloku, którego nie ma, znika z planu (`dayPlan`, kaskadowo); kotwica do sesji w szablonie:
  `session:<id>` albo id wpisu sesji (D511).
- `afterWorkAsProject` nie czyni bloku projektem w prognozie – tylko oznaczenie „po pracy” albo start po ważnym końcu.
- Testy przykładów: `tests/unit/engine/dsl.ts` (plan w godzinach polskich, zdarzenia po zegarze). Każdy wiersz
  przykładu ze specyfikacji jest osobnym testem w `model-dnia.test.ts`.
- Migawka typu (`day.snapshot` reason type) niesie `max` i `minRegen`; pora snu nigdy przed chwilą migawki. Blok
  zaparkowany albo odwołany przed startem nie jest pracą w planie (dzień bez pracy). `block.addConfirm` potwierdza
  minuty bloku z góry także przed startem (prognoza pory snu).
- Niezaczęte bloki czekające na „Zacznij” po końcu okna: bez innej pracy dnia ich planowany koniec jest
  pierwszym końcem pracy (`expiredWaitEnd`, T455) – bez tego dzień bez timera ma „minimum nie mieści się”.
- „Nauka”, „Oglądanie”, „Journaling” zaplanowane ≥ 30 min po innej pracy mają „po pracy” – w testach budżetu i
  granicy używaj „Inne obowiązki”.
- Odcinki pracy to pełne minuty: blok zaczęty i skończony w jednej minucie nie ma odcinka – „Koniec pracy” po nim daje
  pusty odcinek w minucie bloku (T507). W dzień roboczy sesje szablonu są stałą pracą: E2E z „Koniec pracy” bez sesji
  dnia (`seed(…, { sessions: false })`), inaczej przed końcem ostatniej sesji koniec jest przerwą.
- E2E biorą dzień z prawdziwego zegara (CI także w weekend i święta): typ dnia ustaw w danych dla `logicalToday()`
  (T528). Propozycję granicy dają bloki pracy dnia (także wieczorne, D467) – w dzień roboczy sesje, w weekend nic;
  niedziela nie ma szablonu (pusty plan); poniedziałek – krok „Strona B tygodnia” planu porannego (przypięta godzina zostawia dzień tygodnia prawdziwej daty).
  Dzień po dziś też: plik bez typu bierze typ dnia tygodnia (sobota – „Analiza tygodniowa”, pn–pt – sesje) – `seedPlainDay` (T6256).
  Pora biegu: CI rusza o każdej godzinie – test zależny od godziny ustawia zegar aplikacji, nigdy `test.skip` po godzinie: komputer
  `launch({ now: runDayAt(minuta) })` + `seedAwake(…, { at })` (ZT1, T6259–T6263: `RD_TEST_NOW` tylko w tożsamości testowej przesuwa `Date`
  w procesie głównym i oknach; worker, czasy plików i systemu zostają prawdziwe; `clockFrom` – zegar testu obok), telefon `pinClock`
  (`tests/e2e-mobile/clock.ts`, ta sama `shiftDate`; `page.clock` podmienia też `requestAnimationFrame` – psuje gesty, T6254); godzina – `tests/helpers/testClock.ts`.
  Inne dni i godziny lokalnie (ZT2, T6264): cały zestaw pod `faketime` (`FAKETIME_DONT_FAKE_MONOTONIC=1`) na samym Node – `fakedRun()`: Electron i Chromium telefonu
  bez libfaketime (pod nią ~10× i ~50× wolniejsze), aplikacja z chwilą Node przez `RD_TEST_NOW` (`launch` bez `now`), strona telefonu – skrypt zegara serwera testów.
- `DayState.hardEnd.nothingMissing`: przy przejściu twardego końca brakująca część minimum wynosiła 0 – bez komunikatu
  i bez powiadomienia o biegnącym projekcie (`widget.ts`); prowadzący zapisuje je w `hardend.pass` (`quiet`), silnik czyta to pole, a liczy od nowa tylko bez niego (starsze logi). Powiadomienie
  także wymaga bieżącego `regen.missingMin > 0`.
- Timer, pytania „Dalej?” i „Koniec pracy?”, nieobecność i bezczynność (E4a) – reguły `timer.md`; fakty znają `undo`,
  `question.seen`, `question.answer` i `autoRule`. Prośby w dniu i warianty (logika E5) – reguły `prosby-warianty.md`.
  Czas do wyjaśnienia, rytuał i ocena dnia (logika E6) – reguły `rytual.md`. Jeszcze nie: zamrażanie (E6, część 2).
