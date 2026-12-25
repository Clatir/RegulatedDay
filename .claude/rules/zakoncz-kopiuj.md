---
paths:
  - "src/shared/blockEnd.ts"
  - "src/shared/engine/moveAhead.ts"
  - "src/shared/engine/blockPaste.ts"
  - "src/renderer/features/today/blockNow.tsx"
  - "src/renderer/features/plan/blockPaste.ts"
  - "src/renderer/lib/useBlockClipboard.ts"
  - "src/renderer/store/blockClip.ts"
  - "src/renderer/features/plan/dayItems.ts"
  - "src/shared/engine/week.ts"
  - "src/renderer/features/week/weekMove.ts"
  - "tests/web/move-ahead-week.test.ts"
  - "tests/unit/engine/end-at.test.ts"
  - "tests/web/end-at.test.ts"
  - "tests/web/move-ahead.test.ts"
  - "tests/web/block-paste.test.ts"
  - "tests/e2e/end-copy.spec.ts"
---

# „Zakończ o…”, przeciąganie minionych, Ctrl+C / Ctrl+V bloków (1.42.0: D700, D706, D707)

Źródło prawdy: D700, D706, D707 (`docs/decyzje.md`), specyfikacja „Timer” (punkt „Zakończ o…”), „Konwencje interfejsu” („Przeciąganie
minionych”, „Kopiowanie Ctrl+C / Ctrl+V”). Sztywna oś – `sztywna-os.md`, kopia D513 – `kopia.md`, „Skończyłem” – `skonczylem.md`.

## „Zakończ o…” (D700, D706)
- Timer (`timer.ts`): `finishAt` (`block`, `to` ms) – blok biegnący z przodu albo w tle; `to` > teraz → teraz, przed startem (`idxOf` – minuta startu
  zaokrąglona jak oś) – `END_AT_BEFORE_START`; `block.end` z `rule: END_AT_RULE` ('endAt', `facts.ts`), `done` (stały – null), `fin`, `at` przez
  `endInstant` (stały po oknie – w oknie). Pauza/skończony/niezaczęty – odmowy jak `finish`. `undoFinishAt` – `undo` końca (tylko z tego kliknięcia: `fin`, nie podanego poprawką godzin), odmowa przy starcie
  czegoś po KLIKNIĘCIU (`begunSinceEnd(…, byLog)` – kolejność logu, nie chwila końca z przeszłości; to, co tylko mówi, co było, stoi na drodze, gdy doprowadza blok na pierwszym planie za ten koniec – `begunSince`, T6693).
- `RULES_VERSION` 28 (`model/events.ts`): starsza wersja zwinęłaby koniec `endAt` bez przycinania – ustępuje prowadzenia.
- Zwijanie (`foldFacts` `block.end`): przy `END_AT_RULE` przebiegi przycięte do minuty końca – później zaczęte (wznowienie, `block.fg`) znikają,
  pierwszy zostaje (najkrócej 0); inne końce jak dotąd (tylko otwarty przebieg). Energia bez zmian w kodzie: `endedAt` w przeszłości – reszta
  kosztu całości schodkiem w minucie końca (`koszt-calosci.md`); test `end-at.test.ts` (fakty przed „teraz” liczą się od nowa).
- Okno: `blockNowOf` → `BlockNow.endAt` (zakres `EndAtRange` z `shared/blockEnd.ts`: start, teraz, `initial` = planowany koniec ≤ teraz), `EndAtButton`
  w `BlockNowActions` (`block-end-at`, pole `block-end-at-field`, `block-end-at-ok`, powód `block-end-at-why`; Esc – warstwa), menu – `MenuNow.endAt`
  + `on.finishAt` (`block-menu-end-at`, pole w podmenu; jeden zaznaczony). Walidacja `parseEndAt(text, liveEndAt(date, range))` – „teraz” czytane
  przy zatwierdzeniu. Zapis `endBlockAt` → `window.rd.timer({ a: 'finishAt' })` (`overDone` – karta planu porannego, D949, T5225: `alreadyOver` szarym `ALREADY_ENDED_TEXT`, `true`), linia `showGroupLine('today', endAtLineText)` „Zakończono o HH:MM”,
  „Cofnij” → `undoFinishAt` (`UNDO_DONE`; odmowa z `clickGone` – tekst, linia schodzi; bez kodu (log nieczytelny teraz) i IPC – `UndoNotDone`, linia zostaje, T6512). Nigdy na pasku pulpitu. `TIMER_ACTIONS` w `main/index.ts`.

## Przeciąganie minionych (D706)
- `moveAhead.ts`: `aheadBlock(info, f, endIdx, nowIdx)` – `draggableKind` z godziną albo „po bloku” (warstwa – nie, T do potwierdzenia), nie biegnie,
  nie zdjęty przed startem, `endIdx ≤ nowIdx` (skończony – `endedAt`; w pauzie i niezaczęty – koniec z planu, `plannedSpan`; zamieniony D478 – nie);
  `aheadEnd` / `isAhead` (bez końca z planu – niezaczęty: `axisEnd`, zaczęty: brak – nie miniony) – JEDNA reguła końca dla `dayItems`, `week.ts` i `weekMove.ts` `movingOf` (też `movedDayPlan`, N19); bufor dekompresji – nie;
  `unanchored(c)` – „po bloku” dostaje godzinę (`anchor: null` w łatce); `aheadDropOk`; `withoutRun`; `movedAheadText(name, ran)` (`notBegun` – bez
  „przebieg zdjęty z dnia”). Energia na próbę – `trialEnergy.ts` `aheadTrial` (plan + korekty `unrun`), „Dziś” `trialOfDrag`, `WeekTrial` (`ahead`).
- Oś: `dayItems` – `TimelineItem.ahead` tylko dziś (`today === model.date`, zegar) i gdy nie `movable`; `Timeline` – przeciągalny ciałem (bez krawędzi,
  `ontoChange` go nie bierze), `onMove` może zwrócić `false` (blok wraca). `TodayPage` `moveAhead`: przed „teraz” – `false`; niezaczęty – `saveMove`;
  zaczęty – `dayActions.ts` `moveBegunBlock`: plan (`saveChange`) PRZED `unrun` (w międzyczasie blok stoi tam, gdzie biegł – reguły auto nie
  zaczną go o starej godzinie), odmowa `unrun` – plan wraca (`undoEditAnswer`); linia „Przeniesiono: <nazwa> · przebieg zdjęty z dnia”, `liesOf`
  na dniu `withoutRun`; „Cofnij” – `rerun`, potem plan (raz zrobione `rerun` nie powtarza się). T3359, T3360 (zastępują opóźnione zdejmowanie z
  T3356–T3358 – nakładka kolejki edycji udawała zapis), T3361: dzień z czekającym pytaniem (`dayAsked` – pytania widoku, nie odczyt pliku) – przeniesienie
  zaczętego odrzucone W TURZE ZAPISU („Dziś” – `MoveSent.guard` przez `pushDayBlocks` → `blocked`; „Tydzień” – oba dni w `make`; `moveAskedText(dzień
  docelowy)`); jedna decyzja `moveFate`: `saved` tylko gdy `out` niepuste i każdy wynik `applied` (zapis do pliku – `waiting` z każdym powodem to `asked`),
  `empty` (pusta edycja – `MOVE_EMPTY_TEXT`, bez `unrun` i bez linii), `asked`, `unknown` (`out` null po wysłaniu), `refused` → `unrun` tylko przy `saved`;
  jeden dymek `moveFateSaid`; `SendState.saysPending` w `send` wycisza informację o pytaniu i „Nie zapisano: odpowiedź… niepełna”, błędy (`BROKEN_FILE_TEXT`,
  koszt rutyny) mówi z wyników bez pytań.
  IPC – `timerSaid(req, UNRUN_FAILED_TEXT | RERUN_FAILED_TEXT)`. „Tydzień”: `afterMoveWeek(m, res)` – tylko zapisany zaczęty → `unrunMoved`
  (linia jak przeniesienie: `stayedText` bloków „po bloku”, które zostały, liczba przesuniętych, „Nakłada się…”).
  Kopia z Ctrl bloku, który się nie przenosi (`ahead`; w kolumnach też `copyOnly`), dziś przed „teraz” – odmowa: `Timeline.copyDenied` (duch odmowy),
  `copyHere` – dymek `COPY_BEFORE_NOW_TEXT`; kolumny – `BlockDrop.why` (pasmo „przed „teraz”” – `BEFORE_NOW_TEXT`; tylko-do-kopii bez Ctrl – „tylko
  kopia (Ctrl)” (`COPY_ONLY_TEXT`), gdy kopia z Ctrl byłaby tam dozwolona, inaczej powód kopii; brak – „dzień minął”); grupa z Ctrl – pasma
  kopii (`placeGroup(h.copyAt)`).
- „Tydzień” / „3 dni” (T – wariant z widokami): `week.ts` `HorizonBlock.ahead` (tylko dzień bieżący, nie `movable`, `aheadIds`); `DayGrid` – chwyt dla `ahead`,
  `Lift.ahead` (bez upuszczenia na blok; dziś przed krokiem „teraz” – `denied`), `moveWeekBlock({ …, ahead })` → `movingOf(…, aheadOf)` (dziś od „teraz”
  albo dzień przyszły), `WeekMoved.begun` / `wrote`; zaczęty – `unrunMoved` (`unrun` na dniu źródła, odmowa → `undoWeekPush`; linia `showGroupLine('week')`
  „Przeniesiono: <nazwa>[ na <dzień>] · przebieg zdjęty z dnia”, „Cofnij” – `rerun`, potem `undoWeekPush`). Grupa zaznaczonych – bez zmian (`judgeDrag`).
- `auto.ts` `regenLog`: korekta `UNRUN_REASON` nie jest „Cofnij” końca regeneracji (w nowym miejscu kończy się sama).
- Timer: `unrun` – `undo` (`reason: UNRUN_REASON`) każdego żywego zdarzenia bloku z `RUN_KINDS` (start, pauza, wznowienie, koniec, restart, `block.fg`,
  „Przedłuż”, skrócenie, potwierdzenie, korekty rytuału `block.fix` / `block.mark`; bez `block.cost` – liczy się tylko po starcie); biegnący – `UNRUN_RUNNING`
  (kod `running`). `rerun` – `undo` tych korekt;
  blok zaczęty od nowa – `RERUN_BEGUN`. Nic nie kasuje logu.

## Ctrl+C / Ctrl+V (D707)
- `shared/engine/blockPaste.ts`: `pasteJudge(days, keys, { toDay })` – godzina z planu (`plannedStart` – grupa, „po bloku”), pominięte `PasteSkip` (sesja,
  wykład, zjazd, bez godziny, nie ma w planie; duplikaty kluczy raz); `clipText` – tekst schowka systemu. Klucz bloku szablonu (D1103) – `template:
  { id, from }`, źródło `clipSource` (bloki wersji; koszt i długość na dzień celu albo dzień próbny); `toDay` – sesja szablonu jak sesja.
- Schowek aplikacji `store/blockClip.ts` (`keys`, `text`, `marked` – schowek systemu go przyjął). Klawisze `lib/useBlockClipboard.ts`: keydown Ctrl+C
  (`when`; nie w polu, nie przy oknie/menu, nie przy zaznaczonym tekście) → schowek + zdarzenie `copy` (setData) albo `navigator.clipboard`; Ctrl+V
  (`pasteWhen` – cała strona widoku, `focusIn`) → zdarzenie `paste` (capture na `window`, `stopPropagation` – przed załącznikami
  `AttachmentsSection`): tekst schowka systemu inny niż nasz (`marked`) – wklejenie strony, nie bloki; brak zdarzenia – `setTimeout(0)` wkleja bloki.
- Ctrl+przeciągnięcie w „Tygodniu” / „3 dniach” (przegląd r1): `DayGrid` chwyta z Ctrl każdy blok planu (`Lift.copyOnly` – bez Ctrl nigdzie, `data-movable`
  i kursor tylko dla `movable`/`ahead`), miejsce kopii `Lift.copyAt` (dzień od dziś; `ahead` – od „teraz”); `copyDayBlock` – tylko `to ≥ dziś` (źródło dowolne).
- Zapis `plan/blockPaste.ts` `pasteBlocks({ view, keys, to })`: jedna zmiana `change` (najpierw plik dnia, potem sprawy z właścicielem – T923) (dni czytane i liczone w turze – `countedAll` z `groupDrag.ts`),
  `blockCopy` każdego (sprawy z dniem, T923; załączniki w tle), bez rozsuwania, `overlapAfter` → słowa; dziś – `groupEnergy`; dzień miniony –
  `PASTE_PAST_TEXT`. Linia `pastedText` („Wklejono N bloków”, `VERB.pasted`), „Cofnij” – `undoCopies` (`groupDrag.ts`).
- D1103 `pasteIntoTemplate` („Szablony”): godzina szablonu (blok dnia – `templateStartAt`), sesja szablonu do innego – to samo `session.id`
  (już jest – własne, T1461), bez rozsuwania, nakładanie z dnia próbnego; „Cofnij” – `undoCopy` (`blockCopy.ts`). Kotwica `session:<id>` w wersji –
  `readSources` zamienia ją na wpis sesji (`sessionEntries`, T6461); blok dnia bierze nazwę od swoich spraw (`nameWithoutCases`, T6462).
- Ekrany: `TemplatesPage` (wersja pokazana, `onAxis` / `focusIn('templates')` – także lista), `TodayPage` (dzień widoku, `onAxis` / `focusIn('today')`), `DayGrid` („Tydzień”, „3 dni”: dzień pod kursorem – `pointedDay` z
  `data-week-col` / `data-paste-day` nagłówka; `inWeek` / `focusIn('week')`; brak – `PASTE_WHERE_TEXT`). Dymek po Ctrl+C – `clipCopiedText`.
