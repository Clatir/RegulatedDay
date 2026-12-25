---
paths:
  - "src/shared/engine/parallel.ts"
  - "src/shared/engine/forecast.ts"
  - "src/shared/engine/pushApart.ts"
  - "src/renderer/features/plan/parallelDrag.ts"
  - "src/renderer/features/plan/Timeline.tsx"
  - "src/renderer/features/today/dayPush.ts"
  - "src/renderer/features/week/DayGrid.tsx"
  - "src/renderer/features/week/weekMove.ts"
  - "tests/unit/engine/parallel.test.ts"
  - "tests/web/parallel-drop.test.ts"
  - "src/renderer/features/cases/besidePlan.ts"
  - "tests/unit/engine/cases-beside.test.ts"
  - "tests/web/cases-beside.test.ts"
  - "src/renderer/features/cases/PlanAxis.tsx"
  - "src/renderer/features/cases/planBeside.ts"
  - "src/renderer/features/cases/besideText.ts"
  - "src/shared/engine/swap.ts"
  - "src/renderer/features/templates/templatePush.ts"
  - "src/renderer/features/plan/groupDrag.ts"
  - "tests/unit/engine/swap.test.ts"
  - "tests/web/swap-drag.test.ts"
  - "src/renderer/features/today/besideDraft.ts"
  - "tests/unit/engine/parallel-offset.test.ts"
  - "tests/web/beside-draft.test.ts"
  - "src/renderer/features/plan/phoneGroups.ts"
  - "src/renderer/features/plan/ParallelSheet.tsx"
---

# Bloki równoległe – plan i widoki (1.23-A)

Źródło prawdy: D476, D492–D495, D497, D498 (`docs/decyzje.md`); decyzje T1160–T1169. Timer grupy (start całej grupy,
przejęcie pierwszego planu, energia z pierwszego planu, pasek „+K w tle”) – 1.23-B, jeszcze nie.

## Model
- `PlanBlock.alongside` – id pierwszego bloku grupy; zapis zawsze płaski. `engine/parallel.ts`: `groupRootOf` (łańcuch, cykl → null),
  `groupOf`, `inGroup`, `leaveGroup` (następny w planie jest pierwszym), `placePatch` (zmiana `startMin`/`anchor` wyjmuje z grupy),
  `parallelDrop` (`same` / `join` / `full`), `parallelFullText`. Bez importu z `planEdit` (cykl z `blocks.ts`).
- `blockInfos` daje `BlockInfo.alongside` (rozwiązany) i start pierwszego; `plannedSpan` liczy blok obok od startu pierwszego.
  Nowe miejsce budujące `BlockInfo` dopisuje `alongside: null` (literał w `timer.ts`).
- Plik dnia: `putBlock` pisze blokom obok start pierwszego (+ odstęp D963); pierwszy spoza planu zastępuje pierwszy blok obok (`groupRootOf`, `takeBlock` nic nie przepina); zmiana z resztą grupy – `putChange`
  (`dayActions.ts`). Przeniesienie na inny dzień zeruje `alongside` (`movedBlock`), kopie przepisują id.

## Prognoza i rozsuwanie
- `forecast.ts`: `beside` (niezaczęte bloki obok po pierwszym), `grouped` – tylko gdy pierwszy ma miejsce; `putBeside` kładzie je przy
  nim (pierwszy plan – pierwszy blok, reszta `bg`), zwraca te z natury nie „w tle” – trzymają kursor / `fixedFg`. Pierwszy odpadł
  (`release`, kotwica) – bloki obok liczą się same.
- `pushable` – blok obok nigdy; `pushApart` bloku obok nie rusza jego pierwszego; „Ułóż pod energię” nie rusza grupy.

## Ekrany
- `Timeline`: pasy `tileLanes` (bez przeciąganego – cel stoi pod wskaźnikiem), `data-tile-id`, `data-lane="k/n"`; przeciągany nad
  prawą częścią celu (`inParallelZone`, `ontoAt` przez `elementsFromPoint`) – `parallelPreview` → `ParallelHint` (`parallel-hint`),
  upuszczenie – `onParallel`. „Dziś”: `ontoChange` → `parallelChange` / `parallelHint` (`dayPush.ts`), zapis `saveParallel`.
- „Tydzień”/„3 dni”: `weekOnto` (`weekViews.ts`) na `HorizonBlock.alongside`, pasmo `week-drop[data-note]`, zapis `moveWeekBlock`
  z `onto` (ten sam dzień – `parallelChange`, inny – `ontoOtherDay`); wynik `WeekMoved.parallel` → dymek z „Cofnij” albo tekst.
- E2E: `screens.spec.ts` („bloki równoległe”, „zamiana przeciągnięciem (D720)”), `week.spec.ts` („Bloki równoległe w „Tygodniu””) – kafelek chwytany
  za lewą połowę (prawa to zamiana, D720), upuszczany na prawą część celu.

## Blok obok z własnym startem (D963, D965, D970, T5280–T5286, T5293–T5313)
- Para `besideOf` + `besideMin` liczy się tylko przy `besideOf === alongside` (`besideMinOf`; `besideAt(pierwszy, odstęp)` ustawia obie,
  `NOT_BESIDE` zdejmuje grupę z parą). Start = start pierwszego + odstęp wszędzie, gdzie liczy się start bloku obok: `plannedStart`,
  `blockInfos` (`BlockInfo.besideMin`), `plannedSpan`, `putBeside` w prognozie, `putBlock`. Nowe miejsce, które przepisuje `alongside`
  (kopia, przeniesienie, szablon), przepisuje parę (`besideCopy`, `besideAt`) albo daje `NOT_BESIDE` – inaczej para przestaje się liczyć. „Cofnij” pól oddaje parę
  razem (`changedFields`, T6679).
- Znacznik `besideStart` (T5296): para liczy się tylko przy `besideStart === startMin` (pisze go `besideJson`); 1.54, która ruszyła blok albo pierwszy,
  zostawia inny start – odstęp nie wraca. Plik dnia (`dayBlocksFrom`, nie szablon): blok z parą dokładnie na starcie swojego pierwszego z pliku – bez
  pary (lustro 1.54 po ruchu pierwszego o sam odstęp); `putBlock` pisze bloku z parą start pierwszego z pliku + odstęp, lustro liczy odstępy tylko
  w pliku, pary bierze z pliku sprzed zapisu (T5300; pierwszy spoza pliku nie jest usunięty – zastępcę rozstrzyga silnik); pierwszy odwołany albo
  przeniesiony (`dayGoneFrom`) to pierwszy spoza dnia – w obu regułach (T5304). Odstęp to minuty zegara (`blockInfos` przez minuty logiczne,
  `BlockInfo.besideMin` – minuty siatki po pierwszym; doby 23/25 h, T5298).
- Zastępca znikniętego pierwszego – najmniejszy odstęp; `regrouped` trzyma czas bloków przy nowym pierwszym. Zmiana miejsca bloku z
  odstępem wyjmuje go z grupy (`placePatch`, D970, T5283); ruch z grupą (`moveTarget`) trzyma odstęp (T5293); timer grupy nie startuje go
  przed startem grupy + odstęp (`mayJoin`; baza – start pierwszego, bez niego najwcześniejszy zaczęty mniej jego odstępu – remis: największy odstęp, jak
  `leadBase`, T5305; `groupBaseIdx`, T5285), a póki grupa biegnie (grupa planu – także pierwszy zaczęty sam: każdy start z `group` = jego id (reguły ≥ 29, `GROUP_HEAD_FROM`) czyni go głową w `foldFacts`
  od tej minuty – `groupSince`, widoki sprzed bez grupy; „Start” bloku grupy przy nim – `runGroupOf` w `inGroupOf`/`startEvents`; T5303, T5308, T5311–T5313), zaczyna go o tej
  godzinie reguła `besideStart` (`besideDue`, `autoActions`, `RULES_VERSION` 29, T5299): nie w przebiegu, który już zaczął ten blok albo skończył /
  zapauzował blok grupy do tej godziny (T5301), ani gdy blok grupy ma do zapisania koniec nie później (zamknięcie, stały o planowanym końcu – `endsBy`,
  T5309); przy otwartym „Odcinam się” / prośbie nic, godzina w zamkniętym – od jego końca (T5310); cofnięty przez Ciebie nie wraca – ani sam, ani ze startem grupy (wznowienie, klik innego bloku: `groupStarts`, `groupCost`; `startsTakenBack`, T5302, T6316). Prognoza: blok z odstępem trzyma
  kursor tylko w ciągłym zasięgu od przodu, po luce – tylko swoje okno (`lateFg`, łańcuch je przeskakuje; `heldTo`, T5294). Kopie grupy: głowa – najwcześniejszy
  start (`copyHeads`); `spansOf` liczy odstęp (bliźniak w `weekCopy` – każda kopia z odstępem od grupy celu, T5286).

## Nowy blok obok (D953, T5287–T5289)
- `besideNew` (sonda `parallelDrop` z odstępem, `at { base, nowMin }` – start = baza + odstęp, nie przed teraz) → `besideDraft`
  (`today/besideDraft.ts`); `hourTarget` – blok pod minutą kolumny godzin i odstęp od `groupBase` (pierwszy, jak go rysuje oś; T5295; minuta przed
  bazą – null, szkic bez pary); `besideNewDraft` – po `leaveDraft()` na planie czytanym od nowa, koniec grupy `axisEndOf` (T5297; z planu – warunek `fromPlan`: szkic właśnie
  zapisany i blok spoza planu narysowanej osi, od miejsca grupy na osi; blok celowo nierysowany – bez końca, T5306, T5314). „Dziś”: `Timeline offer` („+ Blok 9:15”, `axis-offer`) → `offerPick`; menu „Dodaj blok równolegle”
  (`BlockMenuOn.parallel`, `useAxisGroup({ parallel })`) → `besideNewDraft(id, 0)`; pełna grupa – szkic po niej i `parallelFullText` (D971).
  `offer.scope` (data) – przycisk nie przeżywa „Zaznacz” ani zmiany dnia.
  Szkic z parą zapisuje `add` → `addChange` (rozsuwa jak „Zaplanuj…” obok, D708 p. 4).

## Telefon (D1020–D1025, T5600–T5648)
- „Dziś” telefonu (`Timeline phone`, `TodayPage` pod `compact`): kafelki poza grupami – `tileLanes` tylko tam, gdzie zachodzą na siebie rysowane (T5641); komputer, szablony i „Tydzień” – pasy jak wyżej.
- `phoneGroups.ts`: grupy = klastry `laneLayout` (`Lane.cluster`) z ≥ 2 blokami, bez przeciąganego; `ids` – z przodu, potem po starcie; `most` (`mostAtOnce` – prawdziwe godziny, blok bez długości – tylko ściśle w środku innego; 1 – nie grupa), `frontLabel` (jest blok w tle),
  `aroundFront`, `fits` (`groupFits`: pad 6 + nagłówek 16 + n × 44 + odstępy 2 ≤ wysokość × `ppm`), `groupRowTopPx`, `barOf`, `groupHeadText`, `groupSheetTitle`, `groupStripLabel`.
- `fits`: ramka `group-<przód>` z nagłówkiem, wiersz `block-<id>` (`data-group-row`) = kafelek bloku (`tileEvents`, bez krawędzi; `<button key={id}>` obok kafelków – przeciągany wychodzi z grupy w tym samym elemencie).
  Nazwa wiersza do 2 linii, godziny i stan w mniejszej linii. Blok w ruchu (`drag.moved` – ciało albo krawędź) – bez grup, pasy `tileLanes` (`minH / ppm`) jak na komputerze (T5644). Bez `fits`: kafelek z przodu węższy o 36 + 2 px, pasek
  `group-strip-<przód>` („+N”, odcinki; podpis `groupStripLabel(n, w tle)`) → `ParallelSheet` (wiersz: dotknięcie – zamyka i otwiera panel; grupa znika – arkusz zamknięty na stałe).
- D1025: „↑ przód” na wierszu (`block-<id>-front`, `aria-label` „Na pierwszy plan”), w arkuszu pełny tekst (`parallel-front-<id>`); tylko przy `runs.toFront` = `BlockNow.toFront` = `frontableBehind` (ta sama reguła w `engineView`, bez nocy i „Odcinam się”); `frontBlock` = `barAction('front')`.
- Testy: `tests/web/phone-groups.test.ts`, `phone-group-tiles.test.ts`, `phone-parallel-sheet.test.ts`, `phone-axis-strips.test.ts`, `block-now.test.ts`; E2E `tests/e2e-mobile/dzis-miejsce.spec.ts`.
- „3 dni” i „Tydzień” telefonu (D1020–D1022, D1025; T5630–T5639; `week/weekGroups.ts`, `WeekGroupTiles.tsx`, `DayColumn` w `DayGrid.tsx`; `CompactContext`, komputer bez zmian): „3 dni” – grupa, która się mieści, to `GroupHead` + wiersze (ten sam `BlockBox` z `place`/`row`: dotknięcie, chwyt, menu i `data-testid` kafelka), niemieszcząca się – kafelek bloku z przodu zwężony o `GroupStrip` (→ arkusz); „Tydzień” – kafelek z przodu na całą szerokość i `GroupBadge` „+N” (`data-hit`, → arkusz); pozostałe bloki grupy bez kafelków (są w arkuszu `WeekGroupSheet`, stoi w `DayGrid`). „Na pierwszy plan” (`behindSetOf(behindKeyOf(…))` z `useWidget.view.background` z `group` – zegar, nie plan; `frontBlock` = `window.rd.timer({ a: 'front' })`) tylko dziś, w wierszu „↑ przód” (T5636; miejsce tylko w linii nazwy); kafelek zwężony o pasek, za wąski nawet na słupki kosztu – bez kosztu (`useCostBars` `none`, T5649); głowa grupy to przycisk (arkusz), wiersz ma godziny i 📎N, chwyt liczony od własnego miejsca bloku. Test `tests/web/phone-week-groups.test.ts`.

## Zamiana przeciągnięciem (D720, D721, T3450–T3472)
- Gest: `parallelDrag.ts` `grabHalf(x, rect)` (prawa połowa od środka włącznie; kafelek bez szerokości – lewa), `SWAP_CURSOR` (⇄ w data URI, zapasowo
  `grab`) – styl kafelka tylko bez trzymanego bloku i nie nad blokiem zaznaczenia 2+ (`Timeline` `swapOver` + `groupDrag.has`, `BlockBox` `swapHalf` +
  `swaps`; brzegi `data-edge` mają własny kursor; T3462). Chwyt z prawej ciałem, sam (nie grupa D531, nie tylko-do-kopii D707) → `Drag.grabRight` /
  `Lift.grabRight`; `swapAt` (`tileAt`, cały kafelek) pyta ekran – przyjęta zamiana (`swapWith` / `BlockDrop.swap`); przy `grabRight` nigdy `ontoAt`
  (cel bez zamiany, także tej samej grupy – ruch na godzinę, T3460). Ctrl puszczony bez ruchu: `Timeline` liczy `swapAt` w `lastAt` (`swapAtRef`),
  `DayGrid` trzyma zamianę w `h.last` także z Ctrl (pasmo kopii – `shown`) (T3464; to samo `onto` D492 – `ontoAtRef`, T3469; `BlockBox` bez `swaps`
  zeruje `swapHalf`, T3470). Podpis `swap-hint` / pasmo `week-drop[data-note]` (długość – `WeekSwap.durationMin` z planu, T3463), cel `data-swap-target`
  z `ring-2`; przeciągany zostaje pod wskaźnikiem (cel się nie rusza – inaczej migotanie).
- Reguła: `engine/swap.ts` `swapPlaces` (P – wcześniejsze: dzień, start, koniec; idący na P startuje w P.start, na Q kończy w Q.end), `swapPatches`
  (`draggedBlock`, `placePatch`, kotwica minionego „po bloku” → godzina, `anchorsToHours` reszty – D708 p. 3), `sameGroup` (jedna grupa – bez zamiany),
  `swappedDays` (dzień: `patchedDay`, `groupPush` → „Rozsuń”, `overlapAfter`; dni: `draggedDays` z dwoma ruchami).
- „Dziś”: `dayPush.ts` `daySwap` (miejsca z kafelków osi, `movable` albo `ahead` – także zaczęty, T3454 – nie przed „teraz”; `begun` – najwyżej jeden) →
  `swapChange`; zapis `dayActions.ts` `saveSwap` (`pushDayBlocks` + `putChange`; dymek `swapToastText(swappedText)` z `undoEditToast`, nakładanie –
  `showMoveLine`; bez `swapMemory`; z `begun` – `moveBegunBlock` z `said`); `liesOf(c, day, [cel])` – `moveOverlap` / `moveSpread` z `also` (zaczęty –
  `withoutRun`). Próba energii (N19): `TrialDrag.swap` → `daySwapTrial` (zaczęty – `aheadTrial`).
- D706 jedną drogą: `dayActions.ts` `unrunAfter` (`unrun` po zapisie planu; odmowa – plan wraca; linia widoku, „Cofnij”: `rerun`, potem plan) – dla
  `moveBegunBlock` („Dziś”), `weekMove.ts` `unrunMoved` i `dragDaySwap`; słowa – `moveAhead.ts` `runOffText`.
- „Szablony”: `templatePush.ts` `templateSwap` (jak `templateShift`: `reach`, `toTemplate`, bez rozsuwania; „po bloku” zostaje z godziną – D721,
  `plannedStart`); łatki z `alongside` – po id wersji (`inVersion`, brak – bez pola, T3461); `saveChange(c, null, said)` – dymek z `undoTemplatePush`.
  Kreator – bez `swapPreview`/`onSwap` (brak gestu).
- D721 (oś „Szablonów”): `heldAnchors(day, moving)` (`anchorsToHours` z `plannedStart`) w `templateDrag` (ciało i krawędzie – `inTemplate(…, held)`,
  razem z `placePatch(…).others` – reszta grupy przeciąganego pierwszego bloku zostaje, T3468; trzymane przez `reach`, T3466), `templateShift(…, { along })`
  („Przesuń o”, przeciągnięcie zaznaczonych; `changeTemplateGroup` i `templateDragPreview` podają `j.along`; `moved` podglądu = `take ∪ along`) i
  `templateSwap`; rozsunięte w godzinach szablonu z bloku po zmianie (`after` – trzymany bez kotwicy, T3465); `withTemplateChange` scala łatki jednego bloku.
  Łańcuch p ← k ← c (zaznaczone p i c): `groupEdit.ts` `looseAlong` – c z godziną o tyle samo (k zostaje), także „Dziś” (`shiftedPlan`, T3467); tylko za
  blokiem przypiętym przez `anchorsToHours` (T3472); start poza dobą – `judgeGroup` 'poza dniem' (T3471). Kopia nic nie rusza.
- „Tydzień”/„3 dni”: `weekViews.ts` `weekSwap` (`mayMoveBetween`, `ahead` – także zaczęty, jedna grupa po `alongside`); zapis `groupDrag.ts`
  `dragDaySwap` → `moveGroup` z `swap` (`swapJudged`: `movingOf` z `weekMove.ts` – biegnący / dzień miniony – „Nie zapisano: …”; zaczęty miniony –
  `begun`: pytanie o dzień – `MOVE_ASKED_TEXT` / `moveAskedText`, `saysPending`, `moveFate`/`moveFateSaid`, potem `unrunAfter`; `swappedDays` `unrun`),
  jedno „Cofnij” (w dniu – pola, między dniami – `undoDays`); bez nakładania dymek (`toastUndo`), z nakładaniem linia `week` z „Rozsuń”. Próby energii
  w kolumnach – brak.

## Sprawa obok bloku – „Zaplanuj…” (D694, 1.41.0)
- Reguła: `besidePlace(plan, spec, nowMin, made)` – `parallelDrop` dla nowego bloku (sonda bez grupy): `join` (start grupy, a przy
  zaczętej grupie – którykolwiek jej blok zaczęty – `nowMin`), `full` (koniec grupy `groupEndMin` i za blokami `made` spoza grupy – jedna po drugiej), null (cel spoza
  planu, bufor, `past`, start nieznany). `besideOpen` (w planie, nie bufor, nie `past`) – przed każdą ścieżką, także `same` i zmianą
  długości (podgląd i `casePlan` → odmowa). `besideSame(planPrzed, target, taken)` – stary blok sprawy zabierany przez zapis jest w grupie
  celu: zostaje w niej; `besideLength(old, długość)` – inna długość (wpisana, bez niej szacunek) daje ten sam blok z nią (`join`, rekord bez
  zmian), ta sama – null (`same`: nic; grupa – `skipped` „bez zmiany”); w `made` liczy się w końcu grupy od jej startu. `BesideSpec` (cel, `max`, `endOf`, `begun`, `past`) liczy okno raz (`besidePlan.ts` `besideSpecOf` – oś
  dnia bez starych bloków spraw) i daje zapisowi ten sam (oś = zapis); `nowMin` – zapis z `at` swojej tury, podgląd z `ctx.now`.
- Plan, na którym liczy reguła: zapis – `planOf` dnia (`dayPlan`, bez buforów dekompresji) po zdjęciu starego bloku; podgląd –
  `filePlanOf(ctx)` bez starych bloków (`withoutAnchored`) + nowe bloki grupy. Rozsuwanie jak upuszczenie: `besideChange` (bez bufora).
- Zapis: `casePlan` `beside` (+ `made`) → `CasePlan.beside` / `refused: 'same' | 'beside'`; `planCase` → `beside` wyniku,
  `BESIDE_REFUSED`; `planCases` → `GroupPlanResult.beside { root, join, full }`, `same` → `skipped` „bez zmiany”.
  Podgląd: `planningOf` / `planningOfGroup` (`beside`, `spec`), `plannedOf` (`Planned.beside: GroupBeside`).
- Ekran (Z2): mini-„Dziś” pod polami `PlanForm` / `PlanGroupDialog` (`PlanAxis`, `usePlanAxis` – reguły `luki-planowania.md`): klik w blok → menu „Godzina tutaj” / „Równolegle z „…””
  (`canBeside` = `plannedOf(…, beside)` bez odmowy – bufor i blok miniony wyłączone z `NO_BESIDE_TEXT`); wybór `beside` (id bloku) czyści: godzina wpisana w „od”
  (`commitSame`), klik w lukę, zmiana dnia, przycisk miejsca D659; w „od” godzina z `Planned.blocks[0]` (`besideStart`); zapis = `planOnAxis` / `planGroupOnAxis` z tym
  samym `BesideAsk` (`axis.ask`), jeden dymek z „Cofnij” (D698, `besideText.ts`): jedna sprawa – `planOnAxis` (`besideSingleText`: „Zaplanowano „X” równolegle z „Y”” / „… po „Y” – Najwyżej N bloki naraz”, „Y” to zawsze kliknięty blok –
  `targetNameOf`, też w podglądzie pod osią; „Równolegle” na własnym bloku sprawy (`ownBlockIds` = `ownTakenBlock`, także zaczęty) jest wyłączone w `canBeside`), grupa – linia okienka (`besideGroupSuffix` w `casesLineText`); wszystkie już obok – dymek `PARALLEL_SAME_TEXT` (tylko gdy każde
  pominięcie to `SKIP.same`); odmowę mówi sam zapis – `BESIDE_REFUSED`. Cień sprawy w grupie bloku ma pas obok, bez „nachodzi na” (`withBesideShadows`); sprawa już w grupie z inną
  długością to ten sam blok (id) – kafelek przerywany, cień z nową długością. Testy: `tests/web/cases-plan-axis.test.ts` (D694), E2E `cases.spec.ts`.
