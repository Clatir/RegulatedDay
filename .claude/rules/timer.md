---
paths:
  - "src/shared/engine/timer.ts"
  - "src/shared/engine/auto.ts"
  - "src/shared/engine/activity.ts"
  - "src/shared/engine/power.ts"
  - "src/shared/nightInstall.ts"
  - "src/main/engine/**"
  - "src/main/power.ts"
  - "src/main/onedrive.ts"
  - "src/main/update/night.ts"
  - "tests/unit/engine/timer.test.ts"
  - "tests/fs/timer.test.ts"
---

# Timer, działania automatyczne, wejście (E4a)

Źródło prawdy: specyfikacja „Timer, widget i powiadomienia” (Grep `**Timer**`, `**Bezczynność i nieobecność**`,
`**Działania automatyczne**`, `**Terminy**`), „Przedłużenie i przekroczenie”, „Bloki”. Decyzje T463–T470.

## Pliki
- `engine/timer.ts` – `timerNow(state)` (pierwszy plan, tło, pauzy, następny blok „Dalej”, czekające na „Zacznij”,
  wstrzymane regeneracją), `timerAction(ctx, state, act, at)` → zdarzenia albo koszt drugiego kliknięcia (`workCost`).
- `engine/auto.ts` – `autoActions` (prowadzący, do bramki), `questionsOf`, `answerEvents`, `nextDeadline`.
- `engine/activity.ts` – obserwacja i przerwy wszystkich komputerów: `idle`, `unused`, `unobserved`, `firstUseAfter`.
- `engine/power.ts` – kto trzyma blokadę usypiania; `main/power.ts` – pomocnik (system) i powerSaveBlocker (ekran).
- `main/engine/input.ts` – próbki co 5 s, użycie (ciąg 30 s poza aplikacją), `gap.open`/`gap.close`.
- `main/data/folder.ts` – `autoTasks` w `check()`, `timerClick`, `answer`, `markSeen`, `questions`, `powerNeed`.
- `shared/nightInstall.ts` + `main/update/night.ts` – D162; `main/onedrive.ts` – OneDrive z pomocnika.
- Okno: pasek z silnika (E4b, reguły `widget.md`), „Start” w panelu bloku (`TodayPage`); oś dnia (`dayItems`) –
  bloki tam, gdzie biegły, niezaczęte według prognozy.

## Zasady
- Każde działanie automatyczne ma `autoRule` i identyfikator `derivedId(dzień, 'auto', reguła, rodzaj, blok, at)` –
  ten sam na każdym komputerze; zapisuje tylko prowadzący i tylko do bramki (`minuteGate`).
- „Zaparkuj” biegnącego (D682, T3190): `park` bloku biegnącego (z przodu, w tle) – `block.end` `done: false`, `rule: 'park'` jak zapauzowanego; stały / sesja w biegu – `PARK_FIXED`. D1040: od wersji 30 to lista „Zaparkowane”, nie koniec (`parkedBegun`; `start` – `block.restart`, akcje `unpark`, `undoParked` – reguły `zaparkowane.md`).
- „Skończyłem: <nazwa>” (D666, D680): `finish` z `block` – blok z przodu albo w tle; bez `block` – biegnąca sesja (starsze kliknięcie). `block.end` `done` (stały – null), `fin`, reguła `finished` (sesja) / `endNow`, `endInstant`; nic nie zaczyna ani nie parkuje. Nazwany blok skończony – `ALREADY_OVER` (`alreadyOver`), zapauzowany – `SHOWN_PAUSED` (`moved`).
- „Zakończ o…” (D700) – `finishAt` / `undoFinishAt` (koniec z godziną z przeszłości, `END_AT_RULE` przycina przebiegi w `foldFacts`); D706 – `unrun` /
  `rerun` (przebieg przeniesionego bloku zdjęty z dnia korektami `undo`, i z powrotem): reguły `zakoncz-kopiuj.md`.
- Jawne ukończenie (D484, T1121): `block.end` z `fin: true` przy „Skończyłem”, „Dalej” (nie jako niezrobiony), „Koniec pracy”, starcie
  innego bloku, ostatnim kroku, bloku stałym o planowanym końcu (`plan`, `fixedNoReaction`) i dojeździe według planu (`awayPlan`); nowy
  koniec z kliknięcia albo reguły „według planu” musi je ustawić. Fakty: `BlockFact.finished` (`finishedEnd` – bez `fin` zgodność ze
  starymi logami po `done` i regule); oś czyta tylko je. `RULES_VERSION` bez zmian.
- D701: start stałego (według planu albo „Zacznij”) nie pauzuje elastycznego z przodu – `block.fg` w tło, koniec sam o planowanym końcu (`fixedBeside`; już po nim – bez samoczynnego końca); reguły `sztywna-os.md`.
- „Cofnij” = `undo` z celem; fakty (`foldFacts`) pomijają cofnięte zdarzenia. Cofnięty identyfikator nie wraca –
  reguła, która ma zadziałać ponownie, musi dać inny `at` (np. nowy planowany koniec po „Przedłuż”).
- Pytanie ma id `reguła:dzień:blok:próg`; zobaczone = `question.seen` (pierwsze w logu); dzień pytania z jego id.
- Klik oceniany na dniu z Twoimi edycjami i wstępnym końcem bloku przerwanego zamknięciem (`barDay`, D345 – reguły
  `dane.md`), prowadzący – na plikach folderu (`dayContext`). Reguła `shutdown` to `shutdownActions` (jedna kopia dla
  prowadzącego i nakładki; zamknięcie z `activity.closes` – także z logu następnego dnia, `closedSince`); `fixedStart`
  nie pauzuje bloku, który `shutdown` kończy wcześniej (start na pierwszym planie czeka, aż ten koniec przejdzie
  bramkę; blok stały w tle nie czeka) – poza tym jak w 1.0.1 (G2).

## Pułapki
- „Cofnij” kliknięcia paska (D564 P18, UX12): `timerClick` odpowiada `wrote` (`{ day, ids }` zapisanych zdarzeń; `TimerResult.wrote`,
  sygnał – `energySignal` → `{ day, id }`; „Przedłuż +15” też, D1100), akcja `undoClick` (`ids` tylko z procesu głównego – nie ma jej w `TIMER_ACTIONS` okna) →
  `clickUndoEvents` (`engine/clickUndo.ts`): `undo` każdego żywego zdarzenia; odmowa – dzień zamrożony, zdarzenia nie w logu albo nie
  z kliknięcia (`CLICK_KINDS`), już cofnięte, a dla timera – późniejsze (`compareEvents`) zdarzenie z `DEPENDS` (start, wznowienie, koniec
  prośby i „Odcinam się”), `work.end` albo zdarzenie bloku tego kliknięcia (`CLICK_UNDO_TEXT.later`; po samych przedłużeniach – `isExtension` – tylko to ostatnie, T6467); każda odmowa ma `code: 'clickGone'`
  (ostateczna – pasek zdejmuje linię; inna odmowa i wyjątek ją zostawiają). Sygnał / ocena nie zależą od niczego. W trakcie „Cofam…”
  (kolejne kliknięcia nic nie robią); koszt „Dalej” znika na stałe przy kliknięciu „Cofnij” (nie wraca; „Start” – jeszcze raz). Nazwa
  startu w linii – `begunOf`: blok, w który kliknięto „Dalej” (`nextBlock`), gdy jest w `wrote.begun` (`block.start`, też w tle, `block.resume`), inaczej pierwszy.
- Start bloku życia (`isLife`) przy biegnącej pracy pauzuje ją jak regeneracja (D335, `startEvents`); inny blok elastyczny zamienia się z
  biegnącym (D478, niżej) – kończy go tylko po planowanym końcu, regeneracja i blok „poza komputerem”. „Usuń” zaczętego bloku: `removeBegun` (`block.end` z `rule: 'removed'`, `done: false`) i `undoRemove`
  (`undo` tego końca, D336; odmowa, gdy po zdarzeniu usunięcia – kolejnością zdarzeń `compareOrder` z `BlockFact.endOrder`, nie minutami – zaczął się inny blok, prośba (`RequestFact.begun`) albo „Odcinam się”; kończy przez `endInstant` jak „Skończyłem”; powody „już skończony” / „nie zaczął się” mają `code` w `ActionResult`/`TimerResult`); blok zdjęty z planu zostaje w dniu jako „poza planem” (`dayItems`) z nazwą ze startu albo z migawki dnia (`nameById`, T543, T1024), liczy się jak każdy przebieg.
- Para `fixedStart` (`fixedStartPair` w `timer.ts`): blok elastyczny w tło (`block.fg`, D701) albo jego pauza (już po planowanym końcu, T3346)
  i start bloku stałego z tej samej listy (ten sam `at`, start na pierwszym planie). „Cofnij” przy któregokolwiek cofa oba – elastyczny biegnie jak przed startem, stały
  niezaczęty – ale tylko póki stały biegnie bez późniejszego kliknięcia (przedłużenie) i elastyczny stoi w tle albo w tej pauzie
  (`alive`); potem oba wiersze to informacja (bez „Cofnij”, `undo` odrzucone). Start stałego bez pauzy – zwykłe „Cofnij”.
- Zamiana przy „Zacznij” (D478, T1130–T1132): biegnący elastyczny pauzuje z `block.pause.place` (miejsce klikniętego w
  prognozie) – `Run.place`/`pausedPlaceOf` w `facts.ts`, kolejność i dolna granica w `forecast.ts`, oś w `dayItems`, koniec
  pracy w `day.ts`; regeneracja, blok „poza komputerem” i blok po planowanym końcu dalej się kończą.
- Bloki bez komputera same (D475, T1133–T1137): `awayOwnHour` + `awayStarts` w `auto.ts` (reguła `awayStart`, id z
  planowanym startem; także dojazd – koniec `awayPlan` – i przed pierwszym użyciem dnia, D486, D488) – po przerwie w
  wejściu ≥ `AWAY_START_MIN` (od jej początku; regeneracja z limitem, sprawdzanie od nowa T465 – T1138–T1140), liczone przed `fixedStartLists` – wcześniejszy start idzie pierwszy, stałe czekają przebieg; `fixedStart` nie
  widzi z przodu bloku „poza komputerem” kończonego najpóźniej w chwili startu; „Cofnij” startu (`awayStartUndoable` –
  tylko póki blok ruszała sama aplikacja) cofa jego automatyczny koniec. „Tydzień” (`week.ts`) rysuje zamieniony jak oś.
- Jednym ciągiem (D553–D556, T1962–T1966): `settings.awayChain` – `awayEnd` kończy blok „poza komputerem” (poza dojazdem) najpóźniej o
  planowanym końcu regułą `awayChain` (`fin`, bez pytania i wiersza w rytuale), `awayKnownAt` – start następnego od razu; „Cofnij” –
  `awayEndUndo` (każdy koniec z `AWAY_AUTO_ENDS` bloku zaczętego przy ustawieniu: starty od końca do powrotu, odmowa przy innym biegu
  z przodu – także przy sprawdzaniu końców); powrót – `liveReturn` (pomija tylko Twoje cofnięcia, `userUndone`); koniec znów ważny po
  sprawdzeniu – nowy id (`autoEndIds`, `freshEnd`). Ustawienie z chwili startu bloku (`chainOn`), start po końcu ciągu – `chainKnownAt`
  (2 min bez użycia), Twoje „Cofnij” – `chainTakenBack` (T1968–T1971).
- Przy komputerze jednym ciągiem (D570, D620, D621, T2495–T2499, T2860, T2861): `deskChainOf` w `auto.ts` (reguła `DESK_CHAIN_RULE`
  `deskChain` z `timer.ts`) – zdarzenia „Dalej” (`timerAction` `next`, koniec `fin` z `rule: 'deskChain'`, start `how: 'auto'`) w chwili
  `endsAtOf` (z sekundami; termin w `nextDeadline(state, nowMs)`), id z bloku i tej chwili; warunki: ustawienie `deskChain` z minuty końca,
  `idleMinAt < AWAY_GAP_MIN`, „Dalej?” niezobaczone, `hold` (czekające „Przedłuż” paska – `folder.holdDeskChain`), bez Twojego „Cofnij”
  (`deskTakenBack`), nie ostatnia praca, `t.next` elastyczny przy komputerze z planu niezaczęty bez grupy, start ≤ koniec + 5 min, bez kosztu,
  bez bufora kotwicy i bez okna sesji / wykładu / zjazdu / dojazdu / stałego w [koniec, +5 min]; tylko do `DESK_HOLD_MS` po końcu (T2863). W
  `autoActions` przed nieobecnościami, ale po zapisie nieobecności należnych przed końcem (T2866) i nie po starcie z przodu / pauzie bloku w tym
  przejściu (T2864); `questionsOf` wstrzymuje „Dalej?” tyle samo. „Cofnij” – `deskChainPair` (oba, `alive` póki następny `untouched`). Sprawdzanie
  T465 (T2865): `gap.open` drugiego komputera może przyjść po jego `alive` – brak wejścia w 2 min przed końcem cofa obie połówki, póki `alive`.
  Kliknięcie paska `next` / `extend` z `shown` – inny blok z przodu: `MOVED_ON`, `code: 'moved'`, `front` (blok z przodu); nic z przodu (T2869) –
  `next` zaczyna następny, `extend` – `ALREADY_OVER` (`alreadyOver`), ale tylko po `endedAt` pokazanego; zapauzowany – `SHOWN_PAUSED` (`moved`).
  `extend` z `fromNow` (każde „Przedłuż” paska i `answer`, D1100, T6369): po minionym planowanym końcu minuty od teraz (`extendBy`), `confirm.add` – na drugie kliknięcie.
- Bufor dekompresji, który zaczynał się sam (D403, D581, T2456, T2462) – usunięty w 1.42 (D711, D712; T3374, T3375): nic nie zaczyna się samo, regeneracja
  po bloku to propozycja z „Wstaw” (reguły `dekompresja.md`). Stare zdarzenia z `autoRule: 'decompress'` czytają dalej `decompress.ts` (`DECOMPRESS_RULE` –
  cofnięty start) i `autoText` (słowa listy „Zrobione automatycznie”); „Koniec pracy” parkuje bloki przez `workEndParking` (`timer.ts`).
- Regeneracja przy komputerze (D667, D686, D687, D692, D699, D705; R1 – T3290–T3299, T3313, T3347): reguły `regen-komputer.md`.
- Grupa równoległa (D476, D493, D494, D499, T1190–T1199): `block.start.group` (`BlockFact.group`) – start grupy
  `groupStarts` (`groupOf` z `parallel.ts`, 1.23-A), z przodu `groupFront` (to samo w `energy.ts`), `front` (pasek „+K w
  tle”), `groupStart`/`groupPlan` w `auto.ts`; blok spoza grupy („Odcinam się”, elastyczny; stały – D701: grupa biegnie dalej w tle, pauzuje tylko po planowanym końcu przodu) pauzuje całą grupę, „Dalej” w
  grupie nic nie zaczyna; prośba i „Odcinam się” trzymają przód (T1200); koszt grupy – `groupCost` (T1205); zapauzowana grupa w prognozie
  razem (`pausedLead`, T1211); przejęcie przodu zapisuje prowadzący (`groupFront`, T1259); grupa – `inGroupOf`,
  `groupMate`, `untouched` (T1250–T1263). Blok obok z odstępem (D963, D970): start grupy go nie bierze przed bazą + odstęp (`mayJoin`, `leadBase`),
  potem zaczyna go `besideDue` → `block.start` reguły `BESIDE_START_RULE` (`besideStart`, w tle, „Cofnij” jak start grupy; T5285, T5299) – grupa planu
  (T5303; głowa zaczęta sama dostaje `fact.group` w `foldFacts` od każdego startu w jej grupie (od jego minuty – `groupSince`), a `runGroupOf` liczy ją jako grupę
  już przed nim – reguły grupy jak dla zaczętej razem, T5308, T5311–T5313), nie w przebiegu z decyzją o nim albo o grupie (T5301) ani przed zapisem końca bloku grupy
  z wcześniejszą chwilą (`endsBy`, T5309), nic przy otwartym „Odcinam się” / prośbie (T5310), cofnięty przez Ciebie nigdy więcej sam ani ze startem grupy (`groupStarts` – też wznowienie kliknięciem; `startsTakenBack`, T5302, T6316).
  Stałe jednej grupy z tym samym startem (SD-1): `fixedStartLists` – blok zaczęty już listą tego przebiegu (`groupStart` od innego stałego) nie dostaje
  własnego startu; stały, którego start grupą cofnąłeś (w jego oknie – `groupStartsTakenBack` na `startsTakenBack`), nie zaczyna się sam swoim `fixedStart`.
- `activityOf` bez żadnego komputera = cały czas bez wejścia; w testach dodaj `observe(...)` (DSL) – inaczej blok
  stały „przy komputerze” nie zacznie się (czeka na pierwsze użycie).
- Otwarty odcinek innego komputera liczy się tylko do jego ostatniego `observe.alive` (`alive` w DSL).
- `firstUseFrom` przy `t === now` zwraca now tylko, gdy użycie trwa od `from` – nie, gdy przerwa sięga teraz.
- „Koniec pracy?” po „Dalej” (kliknięcie w chwili planowanego końca albo po nim) dopiero 15 min później (T261);
  `askedAt` pytania to dalej koniec, który „Tak” potwierdza. „Koniec pracy” kończy zapauzowane bloki pracy
  (`workEndParking`: `block.end` z `autoRule: 'workEnd'`, z „Cofnij”; `ending` tylko blok pracy z pierwszego planu –
  posiłek się nie kończy; świadome kliknięcie w czasie prośby kończy też przerwany blok, jak w 1.0.0); zamknięcie dnia
  te same bloki (`pausedWork`), ale przy prośbie trzymającej pracę nic nie robi. Przełączenie na dzień regeneracyjny –
  bez zmian od 1.0.0 (`typeChange.ts`).
- Praca kończąca pracę: `setsWorkEndBlock` w `blocks.ts` (`isBoundaryWork && !projects`) – `day.ts` i `setsWorkEnd`.
- Gdzie stanęła praca: `lastWorkOf` (blok `setsWorkEnd`, `endedAt ?? lastRunEnd`) – ostatnia praca „Koniec pracy?” (D165
  tylko dla bloku naprawdę zakończonego); `lastWorkStop` – późniejsze z tego bloku i niepotwierdzonego końca silnika
  (praca bez przebiegu bloku: czas do wyjaśnienia „praca”; koniec silnika tylko w dniu z pracą) – przycisk, kliknięcie
  i zamknięcie dnia. Czy praca biegnie, to osobne warunki: „Koniec pracy?” – `workRuns` (`isWork && !keepsRegen` albo
  `requestHoldsWork` – celowo inne: nie czeka przy nagrywanym wykładzie); przycisk – blok
  `setsWorkEnd` na pierwszym planie albo w tle albo `requestHoldsWork`; wiersz końca pracy i zamknięcie dnia –
  `workRunning` (każdy `isWork`) albo `requestHoldsWork` (wiersza wtedy nie ma, zamknięcie nic nie zapisuje).
  `requestHoldsWork`: trwająca prośba przerwała blok `setsWorkEnd`, który jeszcze wróci (nie zakończony ani zaparkowany
  w jej czasie, T503). Stały blok pracy, który jeszcze zostaje (`fixedWorkLeft`: niezaczęty, okno – także
  wieczorny blok pracy, D467 – jeszcze trwa; pominięta sesja już nie, jak `workEnds`): „Koniec pracy”, „Tak” i zamknięcie nic
  nie kończą (D216), „Koniec pracy?” czeka. Przycisk bez biegnącej pracy: `workEndOpen` – koniec niepotwierdzony,
  żaden `work.end` nie sięga tej chwili (`workEndReaches` – jak silnik, z `workSince`; po zamknięciu dnia znika tylko
  tak – z jego `work.end`); nie czeka na wyliczony koniec (15 min). „Pracowałem do …”: linia i kliknięcie pomijają czas
  sprzed późniejszej pracy (`laterWork`).
- Koniec trwającego bloku przeciągnięty na osi (D365): kliknięcie `resize` (`to` w ms) – dłużej to `extend` o różnicę
  (ten sam koszt, drugie kliknięcie, zdarzenie), krócej `block.shorten`, nie przed bieżącą minutą; koniec na siatce
  5 min, blok ≥ 5 min (`DRAG_STEP_MIN`, `MIN_BLOCK_MIN`, `MAX_BLOCK_MIN` w `model/plan.ts`); ten sam koniec – nic.
  Uchwyt tylko `ownHourBlock` (`blocks.ts`, `movable` bez „niezaczęty”); podgląd – `engine/resize.ts`. Planowany
  koniec liczy `BlockFact.endChanges` (`endShiftOf`: „Przedłuż” +, skrócenie −); `extends` to dalej samo „Przedłuż”.
  Skrócenie przycina okna potwierdzone z góry przed nim (kolejnością zdarzeń `compareOrder`, nie minutą ani logiem –
  `endChanges` sortowane tak przed pętlą, ta sama kolejność dla sumy) do swojego
  końca (`confirmWindows` w `day.ts`). Limity krawędzi (`runningEdges`: `earliestEnd`, `latestEnd`) liczy jedno
  `limitsOf` w `resize.ts` – także podgląd; oba na siatce, zawsze `earliestEnd ≤ latestEnd`.
- Późne wstanie (`lateWake.ts`, D488, T1144, T1150) – pierwszy blok dnia przesunięty w planie ≥ 20 min później niż w
  migawce (z pobudką dnia); „Zastosuj” cofa starty `awayStart` poranka, przycisk „Wstałem teraz” (D1113) – starty samoczynne (`wstalem-teraz.md`). Granica sama – od pierwszej pracy
  przy komputerze (`approvalStart`, D490, T1149).
- Prowadzący sprawdza `idle`, `firstUse`, `limit`, `absence`, `lastInput`, `awayPlan` (i start `awayStart`) przy każdym sprawdzeniu i cofa je, gdy
  późniejszy log z wejściem im przeczy (T465) – nowa reguła końca zależna od wejścia musi tam trafić.
