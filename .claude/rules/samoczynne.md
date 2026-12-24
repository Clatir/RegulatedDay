---
paths:
  - "src/shared/engine/selfRun.ts"
  - "src/shared/engine/auto.ts"
  - "src/shared/engine/blocks.ts"
  - "src/shared/model/categories.ts"
  - "tests/unit/engine/self-run.test.ts"
  - "tests/fs/self-run-bar.test.ts"
  - "tests/web/self-run-tile*.test.ts"
---
# „Zaczyna i kończy się sam” (D1083; wcześniej D1041–D1046, D1052–D1055, 1.64.0)

Specyfikacja: rozdział Bloki, punkt „Zaczyna i kończy się sam”. Decyzje techniczne T5990–T6019, T6040–T6044, T6060–T6076, T6250–T6253.

## Pola i wartości
- Jeden przełącznik (D1083): `CategoryRules.autoStart?` (brak – „domyślnie”), `PlanBlock.autoStart?` (null / brak – z podkategorii), także
  `SeriesBlock` (`SERIES_BLOCK_FIELDS`) i wpis sesji szablonu (`SessionBlockFields`). Pola `autoEnd` model nie ma – to tylko lustro w pliku.
- Odczyt (T6250): plik bloku – `selfRunFrom` (boolean `autoStart` wygrywa; bez niego `autoEnd: false` → „nie”; samo `autoEnd: true` – jak
  podkategoria), ustawienia – `selfFieldFrom` (null – znów „domyślnie”, brak – poprzednia wartość, jak `regenAfter`; ta sama reguła dawnych pól
  w łatce). Zapis (T6251): zawsze przez `selfRunJson(v)` – `autoStart` i `autoEnd` z tą samą wartością (wersja 1.64–1.68 czyta oba);
  `blockJson` pisze je tylko, gdy wartość różni się od odczytanej z pliku; `templateJson`, `seriesJson`, `sessionBlockFields`, `startPlanned`,
  zapisy kategorii (`CategoryRow`, `NewThingDialogs`, `editChanges`). Starsza wersja zostawia pola w pliku.
- Każda kopia bloku po liście pól niesie pole (`selfRunFrom`): `templateBlocksOf` i `shapeOf` (`saveAs.ts`), `sessionBlock`
  (`createDay.ts`), `seriesBlockOf`, `startPlanned` (`planned.autoStart` – blok zdjęty z planu po starcie). Nowa lista pól –
  grep `bgCostPct` i dopisz tam też `autoStart`.
- Jedna reguła wartości: `selfRunOf(block, rules)` (`model/categories.ts`) – jedna wartość: własna, podkategorii, inaczej jak przed 1.64
  (stały oba, sesja tylko koniec – jedyne miejsce „tylko kończy się sam”, elastyczny żadne). „Tak” – start i koniec, „nie” – żadne;
  `startOff` / `endOff` – „nie” ustawione.
- Ekrany: `autoOf(block, rules)` → `{ start, end, own }` i `categoryAutoDefaults(rules, fixed?)` (`engine/blocks.ts`) – nic innego nie liczy wartości.
  Blok zaczęty: przełącznik zmienia tylko koniec (podpowiedź `AUTO_BEGUN_REASON`; menu grupy bierze zaczęte – T6252).
- `BlockInfo.autoStart` / `autoEnd` (wartości w mocy; start bez „Nie zaczynaj” dnia), `selfStarts` (start własnym ustawieniem, z „Nie
  zaczynaj” czy bez), `selfStartOff`, `selfEndOff`, `selfSkipped` (każdy blok planu – D1054);
  `waits = fixed && !autoStart` (dawniej tylko sesja) – blok stały bez startu ma wszystko, co czekające na „Zacznij”.

## Reguły silnika
- Start elastycznego: `selfStartLists` (`auto.ts`, reguła `autoStart`, id z planowanym startem – cofnięty nie wraca), po startach
  stałych i bez komputera, jeden na przebieg; z przodu biegnie coś – `bg: true`, nic nie pauzuje (D1045). Godzina – `selfStartIdx`.
  Nie po granicy bez potwierdzenia (`startCost`), w zakończonej prośbie / „Odcinam się” – od ich końca. Start `autoStart` bez komputera
  to start sam (`startedByItself`, `day.ts` `begunByItself`) – jak `awayStart`; „Wstałeś później?” cofa go jak `awayStart`
  (`awayStartOf(state, id, selfToo)` w `lateWake.ts`, T6017; od D1113 `appCourse` – ruszony tylko przez aplikację, `wstalem-teraz.md`). Po „Wstałem teraz” blok o przespanej
  godzinie po pierwszym stałym nie zaczyna się sam (`sleptThrough`, T6567).
- Koniec elastycznego: reguła `autoEnd` (`done: true`, `fin`) w chwili `endsAtOf` (0:00 odliczania z sekundami – też `endsBy`, `nextDeadline`),
  z przodu po `deskChain` i nieobecności, w tle zaraz; nie przy `hold`. Włączony po starcie (`planned.selfEnd === false`, `selfEndOff` –
  `switchedOnLate`) – nie wcześniej niż przebieg, który go pisze (`late`, id zostaje z planowanego końca).
- Stały / sesja: koniec według planu tylko gdy `endsByPlan` (`autoEnd`, bez cofniętego końca tego przebiegu, nie `pastPlanRun` – przebieg
  zaczęty po planowanym końcu).
- W tle – `behindEnd`: stały/sesja `plan`, grupa `groupPlan`, obok stałego `fixedBeside`, `autoEnd` (też regeneracja przy komputerze),
  reszta (D1053, start `startV >= 30`) – `next`, wyłączony: pyta `behindQuestions`; bez komputera – `awayEnd` (`asking`: powrót po
  planowanym końcu / „Cofnij”, pora snu). Sprawdzenie końca `idle` nie bierze nieobecności bloku, który biegł w tle.
- D1044: `planEndsTakenBack` (`selfRun.ts`) – `undo` z `reason: 'user'`, `v >= SELF_RULES_FROM` (30), celu z `PLAN_END_RULES`.
  Taki blok pyta: z przodu `nextQuestions`, w tle `behindQuestions` (`Question.behind`, odpowiedzi `finish` / `extend` – pasek
  wysyła `finish` / `extend` z `block`); koniec `twoQuestions` nie przed chwilą „Cofnij”; `idleEnd`, `awayEnd`, `endInstant`,
  `runsPastPlan` (Przedłuż po 30 min) znają ten stan. „Przedłuż” (`reason: 'extend'`) to nie „Cofnij”.
- Jedna reguła „biegnie po końcu według planu” (T6019): `planEndOff` (`selfRun.ts`; w `auto.ts` `planEndBack`) – „Cofnij” w bieżącym
  odcinku albo odcinek zaczęty po planowanym końcu (`pastPlanRun`); odcinek – `stretchFrom` (przebiegi po `block.fg` bez przerwy to ten
  sam odcinek). Nikt nie czyta `runs.at(-1).from` do tej reguły. Koniec włączony po starcie (`lateAt` / `late`, `switchedOnLate`) – w chwili
  `max(planowany koniec, min(bramka, teraz))` tylko na dowód: zdarzenie `selfend.seen` (`selfEndSeenMarks`, pisze je ustalony prowadzący – komputer
  albo telefon – w `autoTasks` obok `autoActions`; id pochodne: blok, `kind`, `due` – `planEndDueAt`; dopiero od `due` + `SELF_END_SEEN_GRACE_MIN`
  (5 min – opóźnienie synchronizacji planu i ustawień, T6076)) z `at ≥ due` w bieżącym odcinku
  (`seenOffPast`); bez niego – o planowanym końcu (T6074 – zastępuje T6069 i jej `observedMin`; uśpienie, Settle i stojąca bramka nic nie liczą).
  `endsBy` (T5309) liczy tę samą chwilę (T6070). Zdarzenie jest w `PASSIVE` (`facts.ts`) i `BOOKKEEPING` (`eventLog.ts`); `facts.selfEndSeen`. Bez stempla chwili w bloku (T6042 – cofnięty T6040). „Jednym ciągiem” poza komputerem: `autoEnd` wygrywa minutę
  planowanego końca (`idxOf`), „Cofnij” końca `awayChain` wyłącza `endsByPlan` (`chainEndTakenBack`); koniec `autoEnd` bloku poza
  komputerem (przebieg z przodu, ciąg włączony przy starcie, nie dojazd – `selfEndOpensChain`, `freeSince(…, chainAt)`) to koniec ciągu (T6041, T6060, T6068), jego „Cofnij”
  idzie przez `awayEndUndo` (`awayAutoEnd` w `timer.ts` – tylko przebieg z przodu, T6061, T6066); pytania po powrocie i wiersza rytuału nie ma
  (T6044; przy ciągu wyłączonym i w tle też – D1057); tylko dojazd (`selfEndAsksReturn`) ma pytanie `return` i wiersz `away` jak jego
  `awayPlan` – `questionsOf`, `ritualRows` (T6073, zastępuje T6072); ponowna ocena końców (`autoActions`, lista z `AWAY_CHAIN_RULE`) zastępuje go wcześniejszym powrotem (`firstUse`, nie
  limitem ani porą snu) z późniejszego logu (T6063, T6067). `selfEndOf` pisze pod pierwszym niecofniętym id (`autoEndIds`, jak `freshEnd`) – po
  „Cofnij” końca przy powrocie koniec według planu wraca; `endsBy` zna te id (T6065); wszystkie cofnięte – `null`, zwykłe reguły (T6071).
- „Nie” ustawione wyłącza wszystkie reguły rodzaju naraz (D1083): `awayStart`, `besideStart` (start), `groupPlan`, `fixedBeside`, `regenPlan`,
  `awayPlan`, `awayChain` (koniec); blok stały z „nie” czeka na „Zacznij” i pyta „Dalej?”. Domyślnie wszystkie działają jak w 1.63 (złote testy
  w `self-run.test.ts`).
- „Nie zaczynaj” (D1046, D1054): `question.answer` `autoStart:<dzień>:<blok>` = `skip` (`mark` / `unmark` timera; okno – `TIMER_ACTIONS`
  z `unmark`), jeden znak na blok i dzień dla każdej reguły: `autoStart`, `fixedStart` (`waits`), `groupStart` / klik grupy
  (`groupStarts`), `besideStart` (`besideDue`, `withSkipped` tylko dla zapowiedzi), `awayStart` (`awayOwnHour`). Zapowiedź –
  `selfStartNotices(state, now, events)` (5 min przed; też reszta grupy i blok obok grupy), linia paska w `engineView` (`dot: false`),
  dopisek kafelka `TimelineItem.selfStart` (`dayItems`), klik – `Timeline.onSelfStart` → `skipSelfStart` (`dayActions`, dymek z „Cofnij”).

## Pułapki
- Nowa reguła końca „według planu” musi trafić do `PLAN_END_RULES`, inaczej jej „Cofnij” znów zostawi blok bez końca.
- Pole czytane w panelu nie może dziedziczyć po `fixed` samodzielnie – tylko przez `selfRunOf` (spójność, D1042).
- Zapis `autoStart` bez `selfRunJson` zostawia w pliku stare `autoEnd` – wersja 1.64–1.68 zobaczy inną wartość (T6251).
