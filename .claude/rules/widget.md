---
paths:
  - "src/shared/engineView.ts"
  - "src/shared/widget.ts"
  - "src/shared/engine/modes.ts"
  - "src/shared/engine/care.ts"
  - "src/shared/engine/reminders.ts"
  - "src/shared/engine/checkin.ts"
  - "tests/fs/bar-checkin.test.ts"
  - "src/main/widget.ts"
  - "src/main/windows/**"
  - "src/renderer/widget/**"
  - "tests/unit/engine/widget-view.test.ts"
  - "tests/fs/widget.test.ts"
  - "tests/web/bar-cost.test.ts"
---

# Pasek, ikona, tryby ciszy (E4b)

Źródło prawdy: specyfikacja „Widget”, „Cisza”, „Odcinam się”, „Woda”, „Powiadomienia i dźwięki”; D229, D232, D240,
D291, D298, D311–D314. Decyzje T472–T476, T502, T503.

## Przepływ
- `shared/engineView.ts` – `engineView(input)` → `WidgetView` (ton, krok, kropka, kropla, przyciski, linie, tło, lista
  automatyczna, tryby); ten sam widok w oknie głównym (`Bar mode="main"`), panelu ikony i na pasku pulpitu.
- „Zrobione automatycznie” (D350): `WidgetView.autos` – `groups` (jeden wiersz „bloki stałe według planu: N” = start bloku
  stałego i koniec według planu; rozwija się w pasku, każde działanie z „Cofnij”) i `items` (reszta, także blok elastyczny w tło przy starcie
  stałego – `rule fixedStart` z `block.fg`, D701 – albo jego pauza, gdy był już po planowanym końcu – `block.pause`, T3346 – każda z „Cofnij”); nagłówek bez liczby.
- Odliczanie (E4a.1): `block.endsAt` = `endsAtOf` (`timer.ts`) – planowany koniec przesunięty o `runShift` (`facts.ts`:
  chwila zdarzenia, które otworzyło bieg, minus jego minuta; blok stały – koniec okna); z niego `warnOf` (kroki, puls,
  dźwięk), a „Dalej?” silnika (z minut, od hh:mm:30) pasek chowa do `now >= endsAt`. Godziny słowami (podpowiedź „do
  HH:MM”, „W tle: … do HH:MM”) – z minuty `plannedEnd`, jak w 1.0.1. Dzień liczy dalej w minutach (T412).
- Nazwy bloków: `blockName` (`shared/blockName.ts`) – blok `origin: 'session'` to „Sesja <nazwa>” (D338; blok kategorii z szablonu i ręczny
  – „Sesja tradingowa”); przekazuj mu cały `PlanBlock` albo `origin` i `sourceId` (pasek, powiadomienia, CSV).
  Blok po id (także zdjęty z planu po starcie – D336, albo zaczęty poza planem): `nameById` / `namedById` z danymi
  `namingOf` (`engine/context.ts`) – wpis planu; zaczęty: kategoria, wariant, nazwa, zadanie, rutyna i prośby ze startu
  (`planned`, D431, T1024 – każdą drogą startu przez `startPlanned` z planem; brak pola w starszym starcie: z migawki),
  pochodzenie, notatka i to, czego start nie zapisał, z migawki (`snapshotEntries`, `namedOfPlan`) tylko przy tej samej
  kategorii; niezaczęty: migawka; inaczej „blok” (T543). Oś, rytuał, CSV, pasek i warianty – tylko przez nie; `blockName.ts`
  nie importuje `engine/`. Koszt startu w pasku i w panelu bloku – `shared/costText.ts` (D339).
- Twardy koniec (D352, D355, T544): „aktualny” liczy jedno miejsce – `engine/hardEnd.ts` (`hardEndCurrent`); linia
  `hardEnd:<dzień>:<minuta>` (`hardEndLines`; ostatnia z linii dnia – po niej tylko `moved:` i `remind:`) póki aktualny, bez przycisków i kropki,
  bez przełącznika powiadomienia, w trybie zajęć czeka; powiadomienie (`notices()`) – póki aktualny (bez projektu
  najwyżej 60 min od minięcia albo końca trybu zajęć – `classModeEnd`) albo komunikat minuty minięcia (`hardEndMessage`);
  nigdy przy „mniej pytań” w minucie minięcia albo teraz (`fewerAt`, nie `view.quiet` – sesja je zachowuje). Bez stanu
  w pamięci – wszystko z faktów dnia.
- Przypomnienia (UX13, D565 P21): `engine/reminders.ts` (`remindersDue`; plan – `morningToDo`: najpierw check-in (`checkinDue`, `engine/checkin.ts` – bez
  check-inu żywego, bez „Pomiń” `checkinSkipId`), potem granica do zatwierdzenia; sesja i zajęcia z faktów, nie `modesOf`) – linia `remind:<dzień>:<rodzaj>` (`open`, `notToday` =
  `mark`, `SEEN_LINE`) zawsze ostatnia (`linesLast`); powiadomienie `notice:<dzień>:remind:<rodzaj>` (`notices.reminders`) do
  `REMINDER_NOTICE_MIN`, nie przy `quiet` ani `fewerAt` chwili.
  D1069: check-in to linia `remind:<dzień>:checkin` („Jak się czujesz?”, `checkinActions(shortNight)`: `usual` · `questions`, bez „nie dziś”; „nie dziś”
  linii `morning` zamyka i ją), powiadomienie nadal jedno – `notice:<dzień>:remind:morning`. `usual` → `checkinUsual` → `deps.checkin` (`hub.barCheckin` →
  `folder.barCheckin`: dziś, energia, `checkinOpen` w `serial`; to samo `checkinEvent` co okno) → linia `checkinDone:<dzień>` „Check-in: jak zwykle ·
  Cofnij” na `CLICK_UNDO_MS` (wzór D1067; zastępuje linie przypomnienia) → `undoCheckin` (`barCheckinUndo`: `undo` tylko `energy.checkin`; cofnięty
  check-in nie jest kotwicą – `liveEnergyEvent`). `questions` → `showMain(CHECKIN_PAGE)`. Krótka noc z folderu (`checkinNightKey`, pamięć 5 min).
  Telefon: `phoneMain` – pierwsza akcja tej linii, gdy nic z przodu ani w pauzie i jest pierwszym pytaniem (`phoneQuestions`; rutyna i zadanie są za nią, T6450; `text` zamiast „Bez bloku”); inaczej i po kliknięciu (`checkinDone:`) – wiersz pod linią (`telefon-wiersz-pytan.md`). Testy `tests/fs/bar-checkin.test.ts`. „Zatwierdź” planu i check-in przyjęty sam – `poranek-paska.md`.
- `main/widget.ts` – `WidgetEngine`: `refresh()` po każdym sprawdzeniu folderu, co 15 s, po kliknięciu i w chwili
  kroku (`stepDelay` z `warnDeadlines`: kroki po chwili widoku, czekanie od ustawienia zegara – krok, który minął w
  czasie odświeżenia, od razu; tylko po `start()`), z `folder.widgetModel()`; `act(action, arg, from)` → kliknięcia
  timera i odpowiedzi; podwójne kliknięcie (0,5 s) i terminy paska (koszt 10 s, uwaga o odmowie, „Przestawiono”, „Zapisano”)
  liczą się na zegarze monotonicznym (`WidgetDeps.mono`, czytany razem z `now` na początku odświeżenia); widok niesie
  `pending.left` i `note.left` (ms) – liczone przy każdym wysłaniu w `current()` (też przy ponownym rozesłaniu widoku
  otwieranemu oknu), okno liczy je od odebrania na swoim `performance.now()` (`lib/viewTerms.ts`); koszt (`pending`) bez funkcji w widoku (idzie przez IPC); powiadomienia prowadzącego z
  `notice.shown`. Bez folderu `noFolderView` (D327): jedna linia „Brak folderu danych · Otwórz okno główne”, pasek bez dnia
  (`data-day=none`). Próby nie ma (D286); akcje paska spoza silnika – IPC `barAction` z nadawcą (`placeBar`, `corner`,
  `openPanel` dla testów, `showBar` / `hideBar` – tylko od panelu, `barFromPanel`; `hideAgain` – „Cofnij” okna, D1124).
- Komunikat rezerwy (D326): linia `reserve:<dzień>:<pula>:<at>` (= `reserveMessageId`) w `engineView`, „Zacznij” =
  `startNew` regeneracji sposobem z `suggestRegen` na 15 min, „nie dziś” = `mark`; zobaczenie przez `SEEN_LINE`
  (panel, okno, kliknięcie paska) i kliknięcie powiadomienia (`handleArgv` → `seen(…, notification)`). Co pasek pokazuje, liczy jedna
  reguła `barLines` + `seenIds` (`shared/widget.ts`): `useSeen` okna i panelu (panel bez warunku fokusu, przy każdym otwarciu – `opening` –
  i `visibilitychange`; „⋯” rozwinięte – wszystkie linie) i `shownQuestions` procesu głównego (kliknięcie paska pulpitu, `showWidget`).
- Rutyny (D328, T520): `engine/routineCheck.ts` (`routinesDue`) – linia `routine:<dzień>:<blok>` z akcjami `all`, `steps`
  (rozwinięcie w pasku z `WidgetView.routines`, akcja `routine` `<blok>|<wersja>|<kroki>`), `worse`; ten sam zapis
  `routineDone` co karta w „Dziś” (`RoutineCard`). Od 1.22 (T1108) karta i „Kroki ▸” to widoki listy bloku z dnia (`BarRoutine.version`,
  `done` – start rozwinięcia), zapis pisze też odhaczenia (`routineSaveEdits`) i wersję, a `all` bierze wersję dnia; jedna linia „Cofnij”
  po krokach (`stepsUndo`: `routineSaved:` / `stepsFinished:`). Przełącznik wersji w „Kroki ▸” – akcja `routineVersion` `<blok>|<wersja>`
  od razu w dniu (D481, T1110, `pickRoutineVersion`). Pulsowanie (D225): `pulseClass` w `Bar`, klasy w `index.css`; kolor obrysu to `--color-lamp` podmienione inline na `--color-rose` (`PULSE_VARS`, T5910).
- `engine/modes.ts` (sesja, zajęcia, „mniej pytań”, noc, „Odcinam się”), `engine/care.ts` (woda, ciąg pracy, kontakt; D1094: `regenAhead` – regeneracja w planie ≤ 15 min wycisza „Przerwa?” i samotność).
- Linie mają id `rodzaj:…` – pytania silnika `reguła:dzień:blok:próg`; `line|akcja|wartość` w `widgetAction('line')`.
- Prośby (D311, D312, T503): `WidgetView.requests` – 3 osoby (`folder.widgetModel().people`), trwająca prośba (także
  sprzed 04:00 – `carried`, „Koniec” do jej dnia) i przerwany blok; akcje `request` (`now|urgent`, osoba – pusta =
  „osoba: ?”, szacunek), `requestEnd`, `openMain` z `requests` (tylko „inna…”; D1122). Szacunek „Pilne” i „inna…” rozstrzyga pasek
  (`RequestUnfold`: w ciszy i „Odcinam się” bez okna, domyślne 15 min).
- Sprawy (D384, D385, D402, reguły `sprawy.md`): cicha linia `task:<dzień>:<blok>` „Zadanie zrobione? · Tak · Wraca na
  listę” (`engineView` z `cases`, odpowiedź `WidgetEngine.answerTask` – zapis rekordu); „+ Do Skrzynki” (`QuickButton`, `QUICK_BUTTON_TEXT` – jedna nazwa D961, `shared/quickName.ts`) w każdym trybie:
  w oknie i panelu pole w pasku (akcja `quickAdd`), na pasku pulpitu akcja `quickOpen` – tylko od nadawcy `bar` → `openQuick` →
  `QuickWindow.openFromBar` (okienko „Do Skrzynki” jak skrót, D564 P15). Po udanym zapisie pasek mówi „Dodano do Skrzynki: <tytuł bez słów dat, ≤ 40 znaków>” (D470: `quickSavedText`, `say(…, ok)` – `note.ok`, spokojny kolor zamiast czerwonego; skrótem globalnym – `WidgetEngine.quickSaid` z uchwytu `CH.quickAdd`). Lista wklejona w pole okna / panelu (N11, `CH.quickAddMany`): linia `quick:<batch>` „Dodano 5 spraw · Cofnij” (`quickListSaid`, `UNDO_LINE_MS`, po liniach `moved:`; „Cofnij” → `undoQuickList` → `hub.quickUndo`); lista z okienka – sam komunikat. Okienko „Do Skrzynki” (`windows/quickWindow.ts`) na wierzch tylko ze skrótu i z `openFromBar` – `checkQuickWindow`; po zapisie chowa się po pół sekundy (`closeSoon`, D985 – `sprawy-skrzynka.md`).
- Warianty (D313, T502): `WidgetView.variants` (znacznik, panel) ustawia `WidgetEngine.variantsView` po `engineView`;
  akcja `variants` `open` / `close` / `pick|i`, „Przestawiono … · Cofnij” to linia `moved:variant`. „Ułóż pod energię” (D369, T612): `openVariants`
  dokłada `energyOrderVariant` (tylko dzień paska = dziś) przed ostatnim „Zostaw”; bez przyczyny panel = ten wariant + `keepPlan`
  (`panel.cause` null); wariant z `mends: false` („Ułóż pod energię”) nigdy nie zamyka przyczyn znacznika (D379, T621); edycja pusta nic nie zapisuje i
  nie zastępuje linii `moved:variant` – `mends: false` mówi `PLAN_ALREADY` „Plan już jest tak ułożony.” (T618), wariant przyczyny
  zamyka przyczyny jak przed J5 (T623); `open[].details` – zmiany kolejności pod przyciskiem (`bar-variant-<id>-details`, sąsiad przycisku w
  `Fragment` – przyciski zostają dziećmi panelu, T615). Z planu porannego: okno zapisuje edycję, IPC `planArranged` (`arrangedIn`
  jak `pushedIn` + etykieta ≤ 200) → `WidgetEngine.arranged` – zamyka otwarty panel, ta sama linia `moved:variant` „Przestawiono:
  <etykieta>”, bez wyzwalacza znacznika. Linie `moved:` idą po wszystkich liniach dnia
  (`linesLast`: także po cichych liniach komputerów i twardym końcu), nowsza pierwsza; `barLines` pokazuje najwyżej jedną, druga w „⋯” (z działającym „Cofnij”).
  Rozsuwanie (D367): okno zapisuje
  partię samo, potem IPC `planPushed` (`planPushedIpc`: `pushedIn` sprawdza plik tego dnia, bez usunięcia; odpowiedź nie czeka na
  przeliczenie paska; piąty argument `line` = false – „Dodaj” z „Tygodnia”, D400 – daje sam wyzwalacz `push:<ms>`, bez linii `moved:push`) → `WidgetEngine.pushed` – linia `moved:push` „Przesunięto N bloków · Cofnij” obok `moved:variant` (`moved`:
  mapa wariant / rozsuwanie, każda ze swoim `undoMoved`/`inverseEdit` i `UNDO_LINE_MS` z `shared/widget.ts`, nowsza pierwsza;
  kolejne rozsuwanie zastępuje tylko poprzednie) i
  wyzwalacz `push:<ms>` znacznika (`pushes`, tylko dzień paska, cały dzień – jak wyzwalacze z logu; tylko ten komputer).
- Domykanie luk (D368, D373, D375): `gapView` – cicha linia `gap:<dzień>:<id zdarzenia>` „Luka N min · Przesuń resztę wcześniej ·
  Zostaw” z `gapNow` (`engine/gaps.ts`) tylko dziś, nie w sesji, zajęciach, nocy i „Odcinam się”; wyzwalacze tylko z logu (te same
  na każdym komputerze i po restarcie) – także usunięcie albo skrócenie niezaczętego bloku w oknie: `freedByEdit` w `TodayPage`
  → `tellFreed` → `logEvents` ze zdarzeniem `plan.freed` (`USER_EVENTS`; `hub.events` przelicza pasek, T588, T594, T600).
  „Zostaw” (`leaveGap`) i „Przesuń” (`closeGapNow`) liczą lukę od nowa na świeżym `widgetModel` (`gapOfLine`: luka, której `keys`
  ma klucz linii, z `gapsNow`; nie ma – nic nie przesuwa) i piszą `mark` na każdy wyzwalacz (`keys`); „Przesuń”: najpierw
  odpowiedzi (odmowa odpowiedzi linii – nic), potem jedna edycja pliku dnia i linia `moved:push`; nieudana edycja – `unmark`
  (`undo` odpowiedzi) i pytanie zostaje (T601, T602); odmowa `mark` przy „Zostaw” – powód w pasku.

- Kroki (D440, T793, reguły `kroki.md`): `WidgetView.steps` – „☐ <krok> · krok 1/4” pod blokiem na pierwszym planie
  (`StepLine`, ptaszek `bar-step-tick` = akcja `step` `<blok>|<krok>` → `tickStep`), po ostatnim „Wszystkie kroki ✓”; w każdym
  trybie poza „Odcinam się”; bez dźwięku i kropki. Blok rutyny bez własnych kroków – kroki rutyny (D473: `engineView` z `dayFile`
  modelu – `widgetModel().dayFile`, T1115 – `tickStep` z rutynami). Ostatni ptaszek kończy blok (D474): `finishBySteps` → wspólne
  `listWhole` (`engine/stepsFlow.ts`, T1120), linia `stepsFinished:<blok>` „Skończono: <nazwa> · Cofnij” przez `ROUTINE_UNDO_MS` (jak
  `routineSaved`, po całym zapisie – T1114), „Cofnij” = `undoAfterSteps` (najpierw koniec; odmowa – nic więcej).
- Panel ikony – „pilot” (D564 P13, wariant A): nagłówek `panel-head` („Regulated Day” i „×”), pasek, stopka `panel-foot` – `panel-open-main`
  (`showMain`), `panel-bar-toggle` według zamiaru, nie widoczności: „▣ Pasek pulpitu: schowaj” przy `barChosen(prefs.desktopBar, view.barClosed)` (`shared/widget.ts`; także gdy
  pasek chwilowo ukrywa reguła, brak pomocnika albo pełny ekran), inaczej „pokaż” → `barAction('hideBar' | 'showBar')` → `barFromPanel(chcę, nadawca,
  stan)` w `windows/desktopBar.ts` (tylko od `panel`; reguła `barWant` wspólna z menu ikony) → `setBarWant`: `setBarClosed` albo `setPrefs({ desktopBar: true })`. Powód ukrycia (`barProblem`) zmienia tylko
  `setBarProblem` – rozsyła widok przy zmianie (notka `barNote`). `panel-quit` (`panelClose('quit')`). Nagłówek i stopka (`data-panel-chrome`) nie są wolnym polem. Jedna nazwa
  okna i wyjścia: `OPEN_MAIN_TEXT` / `QUIT_APP_TEXT` (`shared/widget.ts`) – menu ikony (`trayMenuItems` w `tray.ts`), stopka, „↗”, linia bez folderu.
  Każde otwarcie wysyła `rd:panelTarget` = `PanelOpening { target, reopened }` (`reopened` – panel był schowany): tylko wtedy `PanelApp` liczy
  `opening`, a `Bar` zwija rozwinięcie (także pole „+ Do Skrzynki”; linie mają klucz z `opening` – ±5 min „Skończył się o…” znika) i zamyka panel
  wariantów otwarty przez panel (`view.variants.by` – okno, które go otworzyło, z procesu głównego, także gdy „Odcinam się” go chowa; otwarty w oknie
  głównym zostaje; widoki zastępcze bez dnia też mają `by`, a `variants|close` przechodzi bez dnia). Każde nowe otwarcie – `useReportLayout(…, opening)`
  mówi układ od nowa (proces główny bierze otwarcie za zwinięte; warianty z okna głównego zostają rozwinięte). Poproszony przy otwartym (powiadomienie)
  – tylko `target`, `IconPanel.unfolded` zostaje (60 s nie biegnie przy rozwiniętym).
- Panel ikony (D558, T1974): „×” (`panel-close`) – `panelClose('x')`, z Shift `panelClose('quit')` → `quitApp`; Esc – `panelClose()`;
  kliknięcie w wolne pole – `opensMain` w `PanelApp.tsx` → `showMain` (wciśnięcie i kliknięcie poza przyciskiem/polem/linkiem/etykietą, nic rozwiniętego, brak `[data-busy]`;
  drugie kliknięcie dwukliku, którego pierwsze wciśnięcie było na kontrolce – nic, C8).
  Nowy stan lokalny paska, który coś rozwija bez `onUnfold`, oznacz `data-busy` – inaczej klik obok otworzy okno.
- Dwuklik w przycisk, róg „↗ ×”, pasek schowany, dwuklik paska pulpitu, wiersz przycisków, „⋯”, podpowiedzi i pauza w nagłówku – `pasek-wiersz.md`.
- „Skończyłem: <nazwa>” w wierszu i cicha linia `overrun:` (D666, D668) – reguły `skonczylem.md`.
- Ciąg przy komputerze (N1, D620, D621): linia „Dalej: … · Cofnij”, `shown`, czekające „Przedłuż” – reguły `ciag-przy-komputerze.md`.
- „Koszt ▸” (D585, N12, T2500–T2514): `WidgetView.cost` (`BarCost` z `barCostOf` w `engine/costChange.ts` – blok na pierwszym planie, bez niego
  zapauzowany, który wznowi „Wznów”; nigdy w tle ani z dnia minionego – `costEditable`, jak kafelek; `begunCosts`; `warning` – `wideCostWarning` z
  `EngineInput.olderComputers` = `olderComputers(folder.computers, WIDE_COST_FROM)`, `bar-cost-old`) → `bar-group-cost` w „⋯”, `CostUnfold` (`bar-cost-*`;
  pole `CommitField` tylko poza `desktop`; Shift ±10 z kliknięcia – `BarButton.onAct({ shift })`, `disabled` na brzegu; zwija się przy innym bloku –
  `costFor`). Akcja `cost` (`barCostArg`/`barCostOp` w `shared/widget.ts`) omija podwójne 0,5 s → `WidgetEngine.costNow` → `WidgetDeps.cost`
  (`hub.barCost` – okna słyszą od razu, `service.tick`) → `DataFolder.barCost`: `serial`, ocena na `barDay` (`barCostOf` – też „Odcinam się”; `barCostBasis`:
  najnowsza zmiana bloku w kolejności logu), `barCostAfter`, `writeOn` z `holds` (zapis kafelka w międzyczasie – `StaleWrite`, od nowa ≤ 3 razy);
  chwila = min(zegar paska, zegar folderu), nie przed `barCostBasis.after` (start i zmiany bloku – `costChangesOf` po minucie, potem logu; `after` ponad
  60 s przed zegarem folderu – odmowa `BAR_COST_AHEAD_TEXT`). Odmowa –
  `Nie zapisano: <powód>` (`COST_DAY_GONE_TEXT`, `BAR_COST_GONE_TEXT`, logi nieczytelne, folder zamknięty); błąd – tylko `say` („Potwierdź” zostaje). Bez „Cofnij”.
- Wydarzenia całodniowe (D405, T740–T743): `WidgetView.allDay` (`barAllDay`, dziś = doba logiczna) – kropka i tytuł (≤ 20 znaków, „+N”) z lewej strony pierwszego wiersza
  paska pulpitu (`AllDayLabel`, tylko `desktop`), tylko odczyt, pełne tytuły po najechaniu w miejscu; miejsce zabiera tylko elastyczna nazwa bloku.
- Wygląd 6a (D1030, D1035, T5790–T5795): `barSkin` (tło = ton na panelu trybu, pas tonu 3 / 4 / 6 px wg stopnia 15 · 5 · 0 min, w panelu i na pasku pulpitu linia 1 px jako
  wewnętrzny pierścień – obramowanie powiększyłoby okno, D229; na pasku pulpitu i w panelu ikony i „Do Skrzynki” krawędź `WINDOW_EDGE` ≥ 3 : 1 do bieli, T5911), karta 8 px (pasek pulpitu bez zaokrągleń), `BarButton`: panel + linia, `primary` („Skończyłem”) – pełny akcent,
  `accent` („+ Do Skrzynki”, odpowiedzi) – obrys akcentu, `pressed`/`chosen` – miękki akcent, `accent` wciśnięty – pełny akcent (T5912); odliczanie `countdownColor` (tekst → ostrzeżenie → niebezpieczeństwo), kropka `bar-dot`, linia postępu (`1 − pozostało / WidgetView.block.lengthMs`, czas biegu bez pauz, T5913)
  `bar-progress` w przerwie pod pierwszym wierszem (absolutnie – wysokość bez zmiany). Pasek pulpitu maluje tło sam (`bg-panel` w `DesktopBarApp`), jego okna nie przemalowuje nikt – tryb zmienia się w locie ze stroną. Test: `tests/web/bar-6a.test.ts`.

## Pułapki
- Pułapki paska, panelu i okien – `widget-pulapki.md`.
