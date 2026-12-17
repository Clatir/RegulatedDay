---
paths:
  - "src/shared/engine/explain.ts"
  - "src/shared/engine/ritual.ts"
  - "src/shared/engine/outcome.ts"
  - "src/shared/engine/felt.ts"
  - "tests/unit/engine/explain.test.ts"
  - "tests/unit/engine/ritual.test.ts"
  - "tests/unit/engine/felt.test.ts"
  - "tests/unit/engine/felt-default.test.ts"
  - "tests/fs/ritual.test.ts"
  - "src/renderer/features/ritual/*.ts*"
  - "tests/web/ritual-*.test.ts"
  - "src/renderer/lib/pressGuard.ts"
---

# Czas do wyjaśnienia, rytuał, ocena dnia (logika E6, część 1)

Źródło prawdy: specyfikacja „Czas do wyjaśnienia” (w „Przedłużenie i przekroczenie”), „Rytuał zamknięcia”, „Nagrody”,
„Statusy dni i passa”; D238, D243, D246, D249, D250, D254, D255, D262, D264–D266, D271, D272, D276, D281. T483–T486.

## Pliki
- `engine/explain.ts` – `explainsOf` (z faktów i `activityOf` z logu dnia, bez `self`), `returnAfter` (powrót) i
  `useFrom` (pierwsze użycie od niego), id `explain:<dzień>:<blok>:<koniec bloku>`; odpowiedzi to `question.answer` (`work`, `project`,
  `rest`, `value` = „… do”), ostatnia wygrywa.
- `engine/day.ts` – flagi `F_EXPLAIN`, `F_TENT_REST` (po pracy: odpoczynek przy twardym końcu i puli), `F_FREE_REST`
  (przerwa 10–30 min po projekcie); `actual` z odpowiedziami, `known` – odpowiedzi od minuty po nich (T413);
  `asWritten` (zamrożenie, „Jak zapisano”: po pracy odpoczynek także do minimum); `regen.explainMin`, `forecastMin`.
- `engine/outcome.ts` – `dayOutcome` (granica kept / broken / noData, regeneracja, projekty, pula), `outcomeChanges`.
- `engine/ritual.ts` – `ritualRows`, `ritualAnswer`, `ritualEffect`, `closeEvents`, `closeEffect`, `closeUndoEvents`, `unclosedDays`.
- `engine/felt.ts` (D907–D909, T5000–T5005) – `block.felt` / `day.felt` (bierne, ostatnia w kolejności logu, null zdejmuje): `feltItems`
  (bloki i prośby z minutami, po starcie; `legacy` – ostatnia `cost.felt` kategorii, notka karty, T5120; `RitualView.feel` – jedyne źródło karty, wierszy kategorii `feltRows` już nie ma, T5105), `feltItemName`,
  `categoryFelts` (własna ?? `cost.felt` ?? dzień, minutami). 1.53 (D928–D934, T5141–T5146): `ordered` pomija cofnięte (`undoneIds` z `facts.ts`,
  ta sama reguła co fakty); `dayAnswer` (T5147: kliknięta wygrywa bez względu na kolejność logu; bez niej `byDefault` dokładnie przy niecofniętym
  `ritual.close` ze znacznikiem `felt` – rytuał z modułem energii, T5160; `clickedDayFelt`; `dayDefaultWritten` – tylko, by zamknięcie nie
  pisało linii 1.52 drugi raz), `DEFAULT_FELT`, `feltDefault`
  (`cost.felt` ?? dzień ?? „jak zwykle” – co pokazuje blok bez własnej; pasek i panel – `blockFeltDefault`, kategoria `feltCategoryOf`, T5151–T5152),
  `categoryFeltsOf` (+ `minutes`: `clicked` / `byDefault`, `byDefaultOnly`, waga `feltWeight` / `DEFAULT_FELT_WEIGHT`).
  `ritual.ts` `closeEvents(…, felt)` (tylko `ritual`, moduł energii – `folder.closeDay` z rd.json, `feltItems` niepuste – T5164): `ritual.close` `felt: true` (T5160; 1.52 sprawdza
  tylko `at`, `how`) i `closeFeltDraft` (brak odpowiedzi teraz – także zdjętej; elementy do oceny): `day.felt` `byDefault` dla 1.52, `dom: 'energy'`
  (`checked` przepuszcza `energy`), ta sama chwila – `closeUndoEvents` go cofa. `RitualView.feel.day` – tylko kliknięta (domyślna = brak); `feel.noDefault` – dzień zamknięty bez znacznika (`noDayDefault`): `FeltCard`
  `noDefault` – bez wybranej domyślnej i „domyślnie”, `feltNote(…, noDefault)` (T5166); wiersz bloku karty, panel bloku (`blockFeltDefault(…, closed)` →
  null) i pasek – jedna `feltShownDefault(legacy, day, noDefault)` (T5175). Karta
  zdejmuje odpowiedź dnia samym null (T5159 cofnięte – 1.52 widzi wtedy „bez odpowiedzi”).
- `facts.ts`: `closed` (`ritual.close`), `notRest` (`rest.not`), `block.fix` (po kolei, niepasująca = problem),
  `block.mark`, `request.person`. `main/data/folder.ts`: `ritual`, `ritualAnswer`, `closeDay`, `undoClose`, `unclosedDays`.

## Zasady
- D1040 (T5946): wiersz `parked` każdego bloku z listy „Zaparkowane” (`parkedItems`; `ritualRows(state, activity, gone, restMoved, plan)`) – `tomorrow`
  (✓, znacznik) / `drop` (`block.cancel`) / „Inny dzień” w oknie; zastąpił `parkedAnchored` (jego odpowiedzi i `parkedBegun` liczą się); `parkedBegun`
  tylko dla końców przez „Zaparkuj” wersji < 30. Rytuał po 04:00 (D1051): wiersz z `carried` (odpowiedziany, zmiana pod `carriedChangeId`). Reguły `zaparkowane.md`.
- Czas do wyjaśnienia tylko po bloku pracy albo projektu zakończonym `twoQuestions`, `idle`, `absence` (bez
  odpowiedzi „Zakończyć” = `keep`); „po projekcie” = projekt albo blok liczony jak projekt, poza pasywnym (D266).
- Chwile końca liczą się od powrotu (koniec przerwy w wejściu; po `twoQuestions` od końca bloku), nie od pierwszego
  użycia: blok zaczęty w oknie RD przed użyciem – czasu do wyjaśnienia nie ma (`to <= from`). Posiłku i regeneracji
  z odpowiedzi na nieobecność (`absenceMeal`, `absenceRegen`) nie liczą (G1). Linia „Pracowałem do …” w pasku i wiersz
  rytuału – tylko czas sprzed którego nie zaczęła się na pierwszym planie praca (`setsWorkEnd`; sesja w tle go nie
  zabiera); wiersz rytuału – czas od ostatniego końca pracy. Przerwy w użyciu liczą się od samego pierwszego użycia
  (ms), nie od jego minuty – nieobecność kończąca się powrotem nie jest przerwą. Z zapisaną odpowiedzią chwile końca
  liczą się od pierwszego użycia (jak przed G1) – zapis wsteczny przed nim nie usuwa czasu ani odpowiedzi. Zamknięcie
  dnia (rytuał, „Jak zapisano”): gdy biegnie blok pracy (`workRunning`, jak wiersz) albo prośba przerwała pracę –
  nic; inaczej `work.end` z godziną wiersza końca pracy, gdy niepotwierdzony, i zapauzowane bloki pracy jak „Tak” na
  „Koniec pracy?” (`closePausedEnds`, reguła `workEnd`, z „Cofnij”) – przy stałym bloku pracy, który jeszcze zostaje
  (`fixedWorkLeft`, D216), bez nich. Wiersz (`workEndRow`) – nie ma go przy biegnącej pracy i przy prośbie, która
  przerwała pracę (jego ✓ zapisałby koniec, którego zamknięcie celowo nie zapisuje); pokazuje tę godzinę, którą zamknięcie potwierdzi
  (`stopToConfirm`: gdzie praca stanęła, `lastWorkStop`, jeśli nie sięga jej `work.end` – `workEndReaches` – ani
  potwierdzony koniec, np. „Odcinam się”), inaczej ostatni koniec silnika; jego ✓ potwierdza ją.
- Odpowiedź niejawna po pracy: `work.end`, `disconnect.start`, migawka typu „regeneracyjny” od jego startu → odpoczynek;
  zamknięcie dnia z nieruszonym wierszem → ✓ (po pracy odpoczynek, po projekcie projekt).
- Twardy koniec w czasie do wyjaśnienia po projekcie mija przy pierwszym wejściu (`atInput`, także gdy w międzyczasie
  stałby się „nieosiągalny”); energia w czasie do wyjaśnienia stoi także po odpowiedzi (`rest` zerowane).
- Skutek ✓: ocena „jak zapisano” (`asWritten`) z ✓ i bez; wieczorem z prognozą regeneracji do pory snu.
- „Cofnij” zamknięcia rano (D468): `closeDay` oddaje id zapisanych zdarzeń (`dayAction` → `written`, z `writeOn`), okno
  posyła je do `undoClose` (też `dayAction`) – `closeUndoEvents` pisze `undo` tylko dla nich: jedno `ritual.close` i to, co
  `closeEvents` pisze z nim (ten sam komputer i ta sama chwila: `work.end`, `block.end` z regułą `workEnd`, `day.felt` z `byDefault`). Odmowa: dzień
  zamrożony, zamknięcie cofnięte / nie w logu, obce id, inne niecofnięte `ritual.close` dnia. Wszystko poza faktami czyta
  zamknięcie przez `foldFacts` (`facts.closed`), więc cofnięte znika wszędzie; `undo` z logu innego komputera składa się tak samo.

- Hurtem „Mniej klikania” (1.67.0): D1074 – `UnclosedDays` `closeAll` „Wszystkie jak zapisano (N)” (od dwóch dni bez rozstrzygnięcia): `closeDay(data, 'asWritten')` każdego dnia po kolei
  (ta sama droga co jego przycisk), odmowa jak przy pojedynczym (`sayRefused`) i dalej, wyjątek – przerywa; jeden `undoToast` „Zamknięto N dni” (`closedAllText`; częściowo „N z M dni”),
  „Cofnij” = `undoClose` każdego dnia od najnowszego; zdania `CHOICE_EFFECTS` raz nad listą (`unclosed-effects`). D1075 – `RitualPanel` `happenedAll`: w grupie karty (także „Wpływa na wynik
  dnia” na zwiniętej) od dwóch wierszy `skipped` bez odpowiedzi (`happenedRows`) przycisk „Wszystkie odbyły się wg planu (N)” (`happenedLabel`) – `ritualAnswer(…, 'happened')` każdego po kolei
  (odpowiedź wiersza niesie `wrote.ids` – hub `ritualAnswer`), potem jeden dymek `confirmedText` z `undoConfirmPast(dzień, id zdarzeń)` – ten sam „Cofnij” co „Potwierdź minione wg planu”
  (`potwierdz-minione.md`); `bulkChoice` bloku niezaczętego nadal null (bez dwóch przycisków o tym samym skutku).

## Pułapki
- Silnik sam czyta użycie z logu: w testach komputer musi mieć „obserwacja trwa” (`Scenario.using`), inaczej otwarty
  odcinek kończy się na `observe.from` i nikt „nie używa” komputera.
- Koniec bloku jest na siatce minut, przerwa w wejściu zaczyna się w dowolnej sekundzie: powrót szukany z tolerancją
  pół minuty (`returnAfter(…, MIN / 2)`); w testach DSL przerwy są w pełnych minutach – zapis w środku minuty: `write`.
- Wszystko, co rytuał dopisuje po fakcie (odpowiedzi, `rest.not`), liczy się od swojej chwili w pętli minut
  (`known`, `n.at`) – inaczej twardy koniec mija wstecz; energii nie zmienia nigdy.
- Przeskok sprawdzania twardego końca (T414) porównuje minuty czasu do wyjaśnienia przez `plain` (dzień bez niego) –
  bez tego długi czas do wyjaśnienia liczył dzień ~85 ms zamiast kilku.
- Przerwa w toku liczy się tak długo, jak trwa – o 21:30 przerwa od 21:20 to 10 min, jeszcze nie koniec.
- Poprawka końca bloku zakończonego automatycznie: „Cofnij” + `block.end` (jak odpowiedzi paska), nie `block.fix` –
  prowadzący cofnąłby automatyczny koniec przy ponownej ocenie (T465).
- Dzień ma z szablonu sesje warstwy: niezaczęte są w rytuale „pominięte” (do potwierdzenia albo odwołania); „odbyła
  się” – czasy z użycia komputerów w oknie sesji (`used`, T500), więc wiersze licz z `ritualRows(state,
  ritualActivity(ctx, state))` – z `null` sesja dostaje godziny z planu.
- Ekrany (0.12.0): `renderer/features/ritual/` – `RitualPanel` (karta w „Dziś”, wiersze po godzinach, `effectText`,
  `untouched`), `UnclosedDays` (rano, `undoToast` „Zamknięto … · Cofnij” – `closedToastText`, `dayTitle`; toast jest globalny, więc przeżywa „Pomiń” i zmianę ekranu; limit 4 dymków świadomy; „Pomiń” listy = `useUi.unclosedSkipped` (dzień logiczny z `view.today`, B5 D563) – po zmianie ekranu lista nie wraca, następnego dnia tak); IPC `ritual`, `ritualAnswer`,
  `closeDay`, `undoClose`, `unclosedDays` (hub). Odczuwany koszt (1.52, D907–D910, T5100–T5106) – `FeltCard` (z modułem energii i
  elementami): „Jak minął dzień?” = `day.felt`, „Rozwiń bloki ▸” – wiersze `feel.items`, każdy `block.felt` src `ritual`; zaznaczenie
  `useSelection` (`when` – fokus w `[data-ritual-felt-list]`, `scope` dzień + rozwinięcie), „Wszystkie”/kategoria = Ctrl+klik po kolei;
  słowa i reguły czyste w `ritualCard.ts` (`feltNote`, `ratedText`, `pickedFeel` – klik w wybraną zdejmuje, `groupFeel`, `tasksDoneText`).
  Klawisze (D912, T5107–T5110): `onKeyDown` karty (`tabIndex -1`, nie okno; nie `compact`, nie pole, nie `modalOpen`), `ritualKey`:
  ↑ ↓ – `rowStep` po `[data-ritual-row]` (wiersze `li tabIndex -1`), Enter – `[data-ritual-ok]` (✓ `Act ok`), cyfry najpierw `FeltCard`
  (zaznaczone w liście / wiersz listy), potem karta – dzień; Ctrl+Enter – `closeAsked` (pytanie, drugi raz – zamknij). „Wszystkie
  zrobione (N)” (`CasesRitual`, od `ALL_DONE_FROM` 2): `doneCases` (krok „Tak”), dymek `undoToast` z `undoGroup` (stos, Ctrl+Z), pominięte –
  `skippedText` (T5111–T5113, T5121). Przytrzymany klawisz (`repeat`, poza ↑ ↓) – `held`, połknięty (T5114). Zapisy karty w toku – `useWrites`
  (`liveWrites`: od naciśnięcia do odczytu rytuału zaczętego po zapisie; `useRitual` daje `read` i `begun`): ocena pokazana od razu i czytana
  przez kolejny klawisz, ✓ (`ok:<wiersz>`) i zamknięcie (`close`) nie idą drugi raz (T5115–T5117). Notka i podsumowanie – `ratedWord`
  (odmiana wg N, T5122; bez Twojej odpowiedzi „· reszta domyślnie”, D929). Domyślne (D928, D933, T5143): przycisk `day ?? DEFAULT_FELT` /
  `own ?? feltShownDefault(legacy, day, noDefault)` z `aria-pressed`, obok `FeltDefault` („domyślnie”, `aria-describedby`; też `today/blockFelt.tsx` –
  `defaultFeel`); klik – `pickedFeel(własna, k)`. „Wszystkie domyślnie” (D931, D937 – `ALL_DEFAULT_TEXT`; gdy nic nie zostaje wybrane (`takesOff`: `noDefault`, bez odpowiedzi dnia i `legacy` za zdejmowanymi wierszami) – `allDefaultName` „Zdejmij oceny”, dymek `feltResetText(n, off)` „N ocen zdjętych” ze świeżego odczytu, D950, T5230; notka bez ocen
  „N bloków · domyślnie”) – przy podsumowaniu listy, `allDefault` w `RitualPanel` (świeży `window.rd.ritual` tuż przed zapisem → `feltReset(fresh, view.feel.items, live)` –
  tylko wiersze karty, bez zapisów karty w toku, T5155, T5156, T5162; nic do zdjęcia przy zapisie w toku – `NOTHING_TO_RESET_TEXT`; `itemEvents` null z
  chwilą resetu, `writeFelt` oddaje token, `undoToast` `feltResetText`, „Cofnij” – znowu świeży odczyt i `feltRestoreEvents`: grupy wartość/źródło/chwila
  z oryginalnym `at`, tylko bloki dalej zdjęte tym resetem – `own.at` = chwila resetu, T5149 – i bez nowszego zapisu w toku, czyli z innym tokenem
  niż reset, `feltNow`, T5161; jeden naraz – `resetting`, T5165). Fokus po zniknięciu elementu (T5123): pytanie o zamknięcie – `[data-ritual-close]`, odpowiedź wiersza – `keep`
  (`li[data-row]`, wiersz na jego miejscu, karta), tylko gdy fokus zniknął (`focusLost`). Ctrl+A w karcie poza listą – połknięty (T5124).
- Drugie kliknięcie w to samo (D946, D947, D942, T5200–T5202, T5204): okno pokazuje stan sprzed chwili, więc odpowiedź wiersza i „Zamknij dzień” idą
  przez `answerGuard.ts` `useKeyGuard` (karta: klucz `row.id` / `'close'`, rano – data dnia; zajętość z refa, nie ze stanu – drugi klik dwukliku
  jest przed renderem) i trzymają do końca ponownego odczytu (`ReadWaiters`: `useRitual` `reload()` i lista rano zwracają obietnicę; `useRitual`
  zasila z jednego odczytu i `ReadWaiters`, i `read`/`begun` dla `useWrites`); wiersz / dzień wygląda jak zawsze (D946 – tylko `aria-busy`),
  przyciski zamknięcia nie są `disabled` – kliknięcie w zajęty klucz strażnik pomija po cichu. Odmowy z kodem (`dayAction` przyjmuje
  `DayRefusal`): `gone` – wiersza nie ma (`detail` z id wierszy tylko do logu), `itemGone` – wiersz `silent` jest, jego pozycji nie ma (`item` spoza
  `row.items`, `detail` „pozycje teraz: …”; D945), `closed` – dzień zamknięty; `sayRefused` – `gone` bez dymka (D947: lista czytana od nowa,
  śladem jest linia logu), szary `ITEM_GONE_TEXT` (D945) / `DAY_CLOSED_TEXT` (D942), inne odmowy czerwone jak dotąd. „Cofnij” z dymka rano (`run`) – poza blokadą i bez czekania na odczyt (w `act` testów czekanie
  na efekt wewnątrz wywołania to zakleszczenie). Każda odmowa działań dnia w hubie – `info` „działanie dnia odrzucone: …” (`dayRefusalLine`, T5201;
  wartości od wołającego przez `logValue` = `shared/oneLine.ts` – nowa linia spacją, bez znaków sterujących, 120 znaków, powód i `detail` 600 – T5208).
  T5206: kliknięcie ocenia się po chwili swojego naciśnięcia (`Spot.at` z `pointerdown`; bez niej – teraz). Po zwolnieniu klucza `keyGuard` nie
  zaczyna akcji naciśniętej w ciągu `SETTLE_MS` (400 ms) w tym samym miejscu (`SAME_SPOT_PX` 8 px w obu osiach, dotyk i pióro – `TOUCH_SPOT_PX`
  24 px, rodzaj z naciśnięcia teraz) co zwolniona – następny wiersz / dzień wskakuje pod kursor; klik gdzie indziej i klawiatura idą od razu.
  Liczy się każda taka chwila z ostatnich `HOLD_MAX_MS` (lista): zwolnienie i koniec odczytu listy, na który czekała akcja (`ReadWaiters.listen` →
  `readEnded`; `useKeyGuard(reads)` – `useRitual` oddaje swoje `ReadWaiters`; miejsce – ostatnie naciśnięcie przed końcem): odczyt dłuższy niż
  `HOLD_MAX_MS` daje nową listę po zwolnieniu. Naciśnięcie sprzed chwili (puszczone po niej) jej nie podlega – tylko blokadzie swojego klucza.
  Kliknięcie serii (`detail` > 1, `Spot.seriesFrom` – chwila poprzedniego naciśnięcia, z `click` w capture; klik z `detail` ≤ 1 – bez niej:
  czytnik ekranu, `element.click()`) nic nie zaczyna, gdy poprzednie naciśnięcie było nie później niż taka chwila. Miejsce – ostatni
  `pointerdown` okna (`watchPresses`, capture, raz), `keydown` i brak naciśnięcia = null (idzie); `keyGuard(onChange, now, where)`. Czyste klocki (stałe, `guardClock`, `guardPointer`, `watchPresses`, `keyGuard`) – `lib/pressGuard.ts` (T5227, też `useHeldBusy`), `answerGuard.ts` je przekazuje dalej.
  `useSettled` (`shown`, `ready`) – przycisk, który staje w miejscu klikniętego: pytanie „N wierszy bez wyboru” i „Zapisz” godziny w miejscu
  „Pracowałem do …” / „Skończył się o …” (rytuał, niezamknięte dni) i „Zapisz” odcinka w miejscu „Zaznacz odcinek” wiersza odpoczynku (`stretchOpened`, T5226; Enter w polu – od razu) nie przyjmują kliknięcia przez 400 ms od pokazania
  ani kliknięcia serii, której poprzednie naciśnięcie było nie później niż pokazanie; zegar `guardClock`, miejsce `guardPointer` (testy – własne,
  `later()`, `pressAt`, `secondClickAt`).
  T5207: `ReadWaiters.wait` czeka najwyżej `HOLD_MAX_MS` (5 s) – odczyt, który nie odpowiada, nie trzyma wiersza na stałe (D72).
- Karta na jednym ekranie (1.66.0, D1063–D1067, T6084–T6087): reguły w `ritualGroups.ts` (`untouched`, `changesOutcome`, `groupOf`, `bulkChoice`,
  `restLine`), pytanie dnia – `DayClose.tsx` (`rateAndClose`: odpowiedź, potem `close()`; na dniu zamkniętym `rateDay`). Karta zaczyna zwinięta
  (`all` w stanie, reset przy zmianie dnia) – testy wierszy rozwijają ją w `mount` (`ritual-unfold`). „Wpływa na wynik” trzyma ref `important`
  (T6085). Pytania „N wierszy bez wyboru” już nie ma (`closeAsked` zamyka od razu). Pasek: linia `dayFelt:<dzień>` / `dayClosed:<dzień>` w
  `WidgetEngine.dayFeltView`, zamknięcie przez `DataHub.closeWithFelt` (komputer i telefon), klik tylko przy linii w widoku.
- Wiersz `parked` (D1040, D1046, D1051; `RitualPanel`): „<nazwa> zaparkowany · reszta 40 min” – „Jutro” (`ok`: Enter, odpowiedź `tomorrow`), „Inny dzień” (nie odpowiedź – `MoveDialog` bloku z listy), „Nie będzie” (`drop`); „· Odwołać?” przy `askCancel`, „· Jutro – przeszedł na dziś” (`CARRIED_TEXT`) przy fladze `carried` wiersza; test `ritual-parked.test.ts`.
