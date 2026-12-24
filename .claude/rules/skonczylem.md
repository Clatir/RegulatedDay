---
paths:
  - "src/shared/engineView.ts"
  - "src/shared/widget.ts"
  - "src/main/widget.ts"
  - "src/renderer/widget/Bar.tsx"
  - "src/renderer/features/today/blockNow.tsx"
  - "src/shared/engine/cases.ts"
  - "tests/fs/finished-task.test.ts"
  - "src/renderer/features/plan/groupMenu.ts"
  - "src/renderer/features/plan/BlockGroupMenu.tsx"
  - "tests/unit/engine/finished-now.test.ts"
  - "tests/web/block-now.test.ts"
  - "src/renderer/features/search/actionList.ts"
  - "src/shared/engine/modes.ts"
  - "src/shared/engine/feltAsk.ts"
  - "src/main/feltMemory.ts"
  - "src/shared/engine/feltLearn.ts"
  - "tests/unit/engine/felt-learn.test.ts"
  - "tests/unit/felt-memory.test.ts"
  - "src/renderer/features/today/blockFelt.tsx"
  - "tests/unit/engine/felt-bar.test.ts"
  - "tests/fs/bar-felt.test.ts"
  - "tests/web/block-felt.test.ts"
  - "tests/e2e/pause-panel.spec.ts"
---

# „Skończyłem: <nazwa>”, „Zaparkuj” biegnącego, „Odbył się wg planu” (1.39.0: D666–D670, D673–D675, D680–D682; T3173–T3194)

Źródło prawdy: specyfikacja „Timer” (punkty „Skończyłem: <nazwa>” i „Zaparkuj” biegnącego), „Regeneracja przy komputerze (D667)”, „Rytuał
zamknięcia” (potwierdzenie pominiętych), „Wiersz bloku pracy” (D673), „Zaznaczanie wielu” (menu).

- Pasek: `buttons.finished` = blok na pierwszym planie i nie noc; w wierszu po „Przedłuż +15” („Koniec pracy” w „⋯” – D960, `pasek-wiersz.md`), napis `finishedLabel(view.block.name)`
  (`shared/widget.ts`). Z „Dalej: <nazwa>” w wierszu oba `fit="wrap"` (D673, T3182: podstawa = szerokość napisu, `max-w-full`, bez rośnięcia – wiersz
  łamie się po napisach, nazwy całe; wysokość paska pulpitu z treści – `useReportLayout` → `barLayout` → `layoutBar`, T3183); sam – `fit` jak „Dalej”.
  Blok w tle w „⋯”: `bar-bg-finish-<id>` „Skończyłem: <nazwa>” (D680; `fit="wrap"` – raczej nowa linia niż cięcie obok „W tle: …”, cięcie tylko do szerokości linii, T3196, T3199; akcja `bgEnd`, linia „Skończono: …”). E2E `bar-windows.spec.ts` – tylko CI Windows.
- Kliknięcie: akcja `finished` – `arg` = id bloku (panel, menu kafelka), bez `arg` – `shownFront` (jak D621) → timer `finish` z `block` (`timer.md`); bez
  policzonego dnia `finished`/`park` z `arg` – notka `NO_DAY_CLICK_TEXT`, bez folderu – `NO_FOLDER_CLICK_TEXT[folderStatus]` (T3198, T3241: `current()` daje notkę też widokom zastępczym, `Bar` bez dnia ją rysuje). Linia
  `clickUndo:finished:<n>` – `finishedLineText` (jeden format „Skończono: <nazwa>”: kliknięcia, kroki D474, toast `finishedText`, `autoText` `regenPlan`);
  `endingName` bierze `block`. Zwolniony czas – zwykła linia luki (`logGapTriggers`). Akcja `park` (D682, panel; D1040 – też przycisk paska `bar-park`, bez `arg` – `shownFront`) – `parkedLineText` „Zaparkowano: <nazwa>”.
- D668, D681: cicha linia `overrun:<blok>` (`engineView`, po pytaniach, `now ≥ endsAt + OVERRUN_LINE_MIN`, `overrunText`) bez akcji – kończy ją
  „Skończyłem” wiersza; nie przy `question`, nie w nocy ani „Odcinam się”. Gdy blok nachodzi na następny (`overrunOn` ≥ `LATE_FROM_MIN`) – zamiast niej
  `overlap:<blok>` (D1115, `sztywna-os.md`), nigdy obie.
- D667, D699 (R1): `WidgetEngine.regenPlanView` – linia `regenPlan:<id końca>` „Skończono: <nazwa> · Cofnij” pierwsza, `autoLineUntil` (wspólne z `deskChainView`:
  10 s od pierwszego zobaczenia, zobaczona > `DESK_LINE_LATE_MS` po ZAPISIE końca – `t` zdarzenia, nie `at` – brak), tylko póki `regenPlanUndoable`; „Cofnij” – `undoAutoLine` (`undo` końca).
- Okno: `today/blockNow.tsx` – `blockNowOf` (dziś: `front`, `behind`, `parkable` – biegnące poza stałym i sesją, `past` = `pastHappened`, `endAt` – „Zakończ o…”, D700: `zakoncz-kopiuj.md`), `BlockNowActions`
  w panelu (`block-finish` tylko z przodu → `finishBlock` = `widgetAction('finished', id)`; `block-park` → `parkBlock` = `widgetAction('park', id)`; `block-happened` → `confirmPast`,
  `potwierdz-minione.md`). 1.43.0: `barAction` czeka na wynik (`WidgetEngine.act` → `WidgetActResult` przez IPC, `report` w `actNow` – po `timer` albo
  przy braku dnia, T3198): odmowa – dymek w oknie słowami paska (`BAR_ACT_FAILED_TEXT`, gdy IPC padło), zapis – `reloadData()`; linia „… · Cofnij”
  dalej w pasku. Po zapisie timera z okna (`endBlockAt`, `undoEndAt`, `startBlockNow`, `timerClick` w `dayActions`/`groupActions`) – `reloadData()`. Menu: `MenuCtx.now` (`running` – z przodu i w tle z nazwami, D675; `past`) + `on.finish` / `on.happened` (`zaznaczanie.md`).

## D1095 – „Skończyłem” odhacza zadanie (T6354–T6359, T6368, T6373, T6374)
- Które zadanie: `cases.taskOfBlock` (ta sama reguła bloku co `taskQuestions` – `taskBlockIn`, z resztą bloku D1040; zadanie wskazujące inny blok albo zrobione – null).
  Pasek (`actNow`): każdy `finish` z `block` (wiersz, panel, menu kafelka, paleta, telefon, `bgEnd`, „<nazwa> – Dalej? · Skończyłem”) → `taskToTick` przed
  zapisem, `tickTask` po udanym (rekord czytany od nowa, `taskEdits` – te same wpisy co odpowiedź „Tak”, z następnym terminem `after: [0]`, T923). Pytanie
  `task:` ukryte w trakcie (`ticking`); konflikt albo błąd zapisu – notka, zwykła linia i pytanie jak dotąd; blok jest już skończony.
- Linia `clickUndo:finished|bgEnd:<n>` – `finishedTaskText`, akcje `back` (`TASK_BACK_LABEL`) i `undo`. „Cofnij”: najpierw `undoClick`, dopiero po udanym
  `untickTask` (`editStands` / `inverseEdit`; odmowa końca `clickGone` – zadanie zostaje, D482, linia na nowe 10 s z samym „Wraca na listę” (`gone`); rekord zmieniony od kliknięcia – `TICKED_TASK_CHANGED`, nic z niego).
  „Wraca na listę” (`finishedTaskBack`): rekord = odwrotność odhaczenia + `taskAnswerRaw('back')`, linia na nowe 10 s z samym „Cofnij” (cofa całość).
- Dwa odhaczenia tej samej sprawy przed synchronizacją: `earlierTick` (`model/requests.ts`; `doneAt`, `listSetDay`) – wcześniejsze, bez pytania, w `joinCopy` i `EditQueue`
  (tu tylko, gdy pole zmieniło się od bazy); jedna strona niezrobiona – pytanie jak dotąd.
- „skończyłem o HH:MM” listy planu porannego (D1108): `endBlockQuiet(…)` → `answerTask(…, quiet)` (bez dymka „Następne: …”); cofa jedno „Cofnij” listy (`plan-poranny.md`), bez „Wraca na listę”; odmowa końca – `TICKED_TASK_KEPT`. „Zakończ o…”, „Dalej”,
  „Koniec pracy”, ostatni krok i końce same z siebie nie odhaczają – `taskQuestions` pyta. Testy: `tests/fs/finished-task.test.ts`, `tests/web/behind-before.test.ts`.

## D714 – „Pauza” / „Wznów” w panelu i menu (1.43.0, T3389–T3392)
- Jedna reguła: `modes.ts` `pausableFront(fg, night)` (blok z przodu, nie stały, nie sesja, nie noc – `nightAt`) – pasek (`engineView` `buttons.pause`) i
  `blockNowOf` (`BlockNow.pausable`; `resumable` – „Wznów” menu tam, gdzie linie paska „Wznów · Zaparkuj”: `modes.ts` `resumablePaused` – `t.paused`,
  nic z przodu, bez otwartego „Odcinam się”, nie noc; bez bloków przerwanych przez biegnące prośby – `heldByRequests`, to samo w liniach paska
  `engineView`). Słowa `PAUSE_LABEL` / `RESUME_LABEL` w `groupMenu.ts`. Panel: `block-pause` (`pauseBlock` → `widgetAction('pause', id)`), „Wznów” – przycisk
  `block-timer-start` (`startBlockNow`, wspólny z „Start”). Menu: `block-menu-pause` / `block-menu-resume` (`BlockGroupMenu` – `on.pause`, `on.resume`).
- Kafel osi (1.43.0-PA.1): zaczęty nieskończony – znak `dayItems.runMark` „biegnie” (otwarty przebieg, `isRunning`) albo „pauza” (słowo paska); też blok spoza planu.
- Silnik: akcja `pause` z `shown` (`main/widget.ts` – `arg`): inny blok z przodu – odmowa jak „Dalej” (`movedOn`).
- Rytuał: zaczęty i zaparkowany przez wersję < 30 (`block.end` `rule: 'park'`, nie `finished`, `endV` < `PARK_LIST_FROM`) – wiersz `parkedBegun` (`ritual.ts`, ✓ „Zostaw”, `RitualPanel`, `rowAt` – `from`; od 30 – wiersz `parked`, `zaparkowane.md`);
  bez wiersza blok planu zdjęty z planu po starcie: zaczęty z planu (`planned.requests` – `startPlanned`; `startNew` go nie pisze) i już nie
  `inPlan`, albo w `DayContext.gone` (`cancelled`, `movedTo`; trzeci argument `ritualRows`); zaczęty spoza planu („Pracuję”, „Przerwa”) – z wierszem;
  nie w `CHECK`. Wynik `act` z okna: wyjątek po udanym zapisie timera nie zmienia `ok`, a pasek nie mówi wtedy „Nie zapisano”.

## D911 – ocena z biegu „Jak poszło?” (1.52.0, T5060–T5071)
- Reguła `feltRated` (panel, zapis) / `feltAskFact` (pasek: bez `startHow: 'plan'` i końców `absenceMeal`/`absenceRegen`, `from` – wczoraj po 04:00) w `engine/feltAsk.ts`; odpowiedzi –
  `ownFelts` z `felt.ts`. Pasek: linia `felt:<dzień bloku>:<blok>` (`engineView` `feltLines`, `EngineInput.felt` – `skipped`, `passed`, `again` jako
  `<dzień>:<blok>`; `feltBefore` – wczoraj z `widgetModel`), akcje `lighter`/`usual`/`heavier`/`skip` (`aria` „Pomiń”); pamięć paska `main/feltMemory.ts`
  (`saw` – pytanie zastąpione nie wraca; `prune` – starsze niż wczoraj); `WidgetEngine.answerFelt` → `WidgetDeps.felt` (`hub.barFelt` + `tick`) →
  `DataFolder.barFelt` (dzień bloku; odmowy: moduł, zamrożony, zamknięty, nieoceniany); po odpowiedzi `feltSaid:` „· Zmień” (telefon: „· Cofnij”, D1126 – `telefon-wiersz-pytan.md`), po „×” `feltSkip:`
  „· Oceń jednak” (`feltView`, `CLICK_UNDO_MS`). Słowa `FELT_*` w `shared/widget.ts`. Panel: `BlockFelt` (`blockFeltOf`, `logEvents` `src: 'panel'`).
- D930 (1.53.0, T5170–T5171): linia bez kliknięcia znika sama po `FELT_LINE_MS` (10 min) – czysto w `feltLines` (`i.now`), bez stanu: od `feltAskedAt` (max: chwila
  końca z `endOrder.at`, minuta `endedAt`, zapis końca `t` = `at + l − instant`), dla pytania przywróconego „Zmień” / „Oceń jednak” – od kliknięcia
  (`FeltMemory.back` → `EngineInput.felt.back`, `FeltBack`); po tym nie wraca (też po restarcie) i nie ustępuje starszemu blokowi; znika przy
  odświeżeniu (≤ 15 s). D928 (T5172, T5173): `feltActions` wyróżnia odpowiedź, która się liczy – własna (`ownFelts`, przy `again`) albo
  `blockFeltDefault` (`felt.ts`, jedna reguła z panelem bloku i kartą, T5152, T5175: `cost.felt` kategorii `feltCategoryOf` ?? `dayFelt` ?? `usual`; null na dniu zamkniętym bez znacznika – pasek tam nie pyta) – `BarAction.chosen`
  `own`/`default` → `BarButton chosen` (`data-chosen`, `bg-raised` także pod kursorem – najechanie `hover:border-lamp/60`, T5153; BEZ `aria-pressed` – klik
  zapisuje), `aria` z `feltChosenAria` („(wybrane)” / „(domyślnie)”). „Oceń jednak” i „Zmień” – tylko przy stojącej linii (`feltLineStands`: ten blok,
  `until > mono`, widok nie ukryty i nie w nocy, z `model`, dnia linii albo dnia po nim – jak `feltView`; T5174, T5153, T5157).
- D1071 (T6131–T6134): pasek pyta tylko o kategorię „uczącą się” – `feltLearns(history, kategoria, live)` (`engine/feltLearn.ts`): < `MIN_FELT_ANSWERS`
  (3, `stats.ts`, D939) dni z klikaną oceną albo ostatnia klikana ≠ `usual`; `history` null/`unsure` → pyta. Klikane jak Statystyka:
  `clickedFeltsOf(ctx, state)` (`felt.ts`; `categoryFeltsOf` bez `byDefaultOnly`; `last` – ostatnia klikana w kolejności logu: własna ocena
  bloku/prośby, dawne `cost.felt`, klikane `day.felt` dla pozycji bez własnej). Historia: `DataFolder.feltHistory` w `widgetModel.feltHistory`
  (28 dni przed dziś, `FELT_HISTORY_DAYS`; dzień przez `readDay` + zadanie robotnika `felt` → `dayClickedFelts` – zamrożony do `know`, reszta
  wszystkie zdarzenia; pamięć dnia po podpisie logów i kontekstu; przeliczenie po zmianie dnia, co 15 min, a `unsure` – co 60 s; bez modułu
  energii null). Dziś i `feltBefore` (dni ≥ `history.to`) liczy `feltLines` z żywego `ctx`/`state` – trzecia klikana dziś działa od razu.
  `feltAsked` – wybór bloku (bez zmian: ostatnio skończony); kategoria stała → brak linii, nigdy starszy blok; `again`/`back` stoją zawsze.
  T6135 (zastępuje regułę T6134): `feltChoice(input)` – `{ key, endAt }` wyboru (`feltEndAt`, porządek wyboru) → `feltView(mono, choice)`: linia
  `felt:` na widoku – `FeltMemory.saw(key, endAt)` jak dotąd; bez linii – `chose(key, endAt)`: zastępuje zapamiętane (→ `passed`, T5066) tylko wybór
  do przodu (koniec później; pytanie oceniane – także na innym komputerze –, pominięte, „mniej pytań”, kategoria stała); wybór wstecz (cofnięty
  koniec późniejszego) i ta sama chwila – nic; nic zapamiętanego – jak `saw`. Noc i „Odcinam się” – `null`. D1072: w „mniej
  pytań” `feltLines(i, true)` – tylko `again`/`back`. Testy `felt-learn.test.ts`, `felt-bar.test.ts` („D1071”, „D1072”), `tests/fs/bar-felt.test.ts`.

- D1081 (T6220): „Skończyłem: <nazwa>”, „Pauza”, „Zaparkuj <nazwa>” i „Dalej: <nazwa>” są też w palecie Ctrl K (`search/actionList.ts`, reguła `szukanie.md`) – te same funkcje i te same warunki co panel (`blockNowOf`) i pasek; nowa jest tylko `nextBlock` (`barAction('next')`).
