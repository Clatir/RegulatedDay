---
paths:
  - "src/shared/engine/costSource.ts"
  - "src/shared/engine/templateCost.ts"
  - "src/renderer/features/plan/costSourceSave.ts"
  - "src/renderer/features/plan/CostSourceButton.tsx"
  - "src/renderer/features/plan/templateCost.ts"
  - "src/renderer/features/plan/groupSources.ts"
  - "src/renderer/features/plan/TileCost.tsx"
  - "src/renderer/features/plan/lengthSourceSave.ts"
---
# Źródło kosztu i długości bloku (D640, D649, D656, D657, D662, D663)

Źródło prawdy: specyfikacja „Koszt na kafelku (D501)” (Konwencje interfejsu), decyzje T2970–T2978, T3020–T3032, T3080–T3095. Godzina, nowy i odwołany blok na stałe (D1119) – `na-stale-w-szablonie.md`. Koszt na kafelku i jego zapis – reguły `koszt.md`.

- „Zapisz na stałe w szablonie „X”” (D640, T2970–T2978; ogólnie D649 niżej): źródło „szablon” okienka – `TileSource` z `tileTemplate` (`plan/templateCost.ts` →
  `engine/templateCost.ts` `tileTemplateOf`: `isOfTemplate` + `versionForDay`; bez przycisku poza szablonem, w archiwum, przy bloku usuniętym z wersji). Klik = `Op source`
  z `target` w kolejce kliknięć: pisze `base`, liczby kółka przed nim, tuż po pytaniu zapisu dnia – raz `sourceWaitsText`; `saveTemplateCost(…, { today })` →
  `templateWithCost` (w miejscu; wersja zaczęta przed dniem zmiany – progi `PlanBlock.costsFrom { steps: [{ until, costs }], after }`, żaden klik nie zmienia dni
  przed swoim `from`; wersje późniejsze z dawnym kosztem dnia zmiany – nowy, okres po okresie), dymek „Zapisano koszt na stałe w szablonie „X” od …” z dniem
  `TemplateCostChange.from` i „Cofnij” = `saveRecord(rel, po, przed)`. Dzień czyta pole tylko przez `templateCostsOn` w `templateDayBlocks` (`withCostSteps` – jedna
  reguła zapisu); inne zapisy kosztu zdejmują progi (`withOwnTemplateCosts`: edytor, grupa – `UNDO_KEYS` ma `costsFrom`, kopia `asCopy` – koszt dnia próbki; kopia
  wersji `versionCopy`, porównania wersji też przez nią), „Przelicz koszty” je przelicza bez scalania (`ScaleItem.until`; nowa wersja `versionCopy`, późniejsze –
  okres z kosztem bazowej; „Cofnij” – blok naraz, tylko dokładnie taki jak `ScaleItem.block.wrote`); `TileCost.mixed` i grupa – zapis mimo kosztu dnia próbki;
  strażnik `after` – tylko starsza wersja; notka `template-cost-before` (`costsBeforeNote`, do następnej wersji). Przyciski okienka – `POP_BUTTON` (zawijają się w `POP_W`).
- „Zapisz na stałe w <źródło>” (D649, T3020–T3032): `TileCost` prop `source` – funkcja wołana tylko przy otwartym okienku („Dziś” `Timeline.costSource`, „3 dni” /
  „Tydzień” `BlockBox.source`; `TileSource` z `plan/costSourceSave.ts` `tileSource` → `engine/costSource.ts` `costSourceOf`: szablon → rutyna → wariant →
  podkategoria, jeden przycisk; bez – seria, bufor, rzecz w archiwum dająca koszt), `Op source`, przycisk `CostSourceButton`; źródło i stan z ustawień dnia bloku,
  przycisk tylko, gdy zapis „od dziś” daje dniu bloku ten koszt (`TileSource.reaches`, T3032). Zapisy: szablon – D640, podkategoria / wariant –
  `saveSettingsFromOutcome` / `saveVariantsOutcome` od dziś i chwili (koszt sprzed czytany w turze; „Cofnij” podkategorii – tą samą chwilą, wariantu – nową chwilą
  z listą z tury, od dnia cofnięcia (`view.today`, jak długość wariantu – CO-6) i tylko przy koszcie nadal zapisanym), rutyna – `saveRoutineRecord` (bez osi dat, T3023). Długość tylko szablonu: `durationFrom`
  (`templateDurationOn` w `templateDayBlocks`, `templateWithDuration`, łatki osi `withTemplateChange` – jedna długość), przycisk `LengthSourceButton` w
  `BlockEditor lengthSource` (`templateLengthOf` – długość zmienił dzień, nie wariant; `afterPanelSave` – zapis panelu tego bloku w toku); `templateJson` nie
  zapisuje martwych podziałów (`withoutDeadSplits`).
- Znak „zmieniony” (D656, T3080–T3084): `engine/costSource.ts` `sourceDiff(blok, koszt kafelka, dzień, { templates, routines, categories, rd, index })` – źródło
  `costSourceOf`, koszt skutecznie (`costs` kafelka wobec `sourceGives`: szablon – `templateCostsOn` dnia, bez kosztu – `base`; inne – `base` i tylko przy `own`), długość tylko szablonu
  (`templateDurationOn` ≠ `durationMin`, nigdy `byVariant`); tylko `cost.edit` (nic na skończonym, zdjętym, minionym). `SourceFields.made` – blok migawki dnia (koszt, długość):
  taki jak z szablonu – `costLater` / `lengthLater` („… zmieniony po utworzeniu dnia (teraz …)”), na dniu przyszłym (`today` w lookup) – bez znaku (widok sprzed zmiany szablonu); inne źródło – własny koszt równy z migawki: bez znaku i „bez zmiany w dniu” w grupie (sesja z szablonu). Słowa `sourceDiffText` („Zmieniony – koszt inny
  niż w podkategorii „Analiza” (3 · 1 · 1 · 0)”). Liczone raz na dzień: „Dziś” – `useMemo` w `TodayPage` → `Timeline.costChanged`; kolumny – `useMemo` w `DayColumn`
  → `BlockBox.changed` (`horizonSource`, `HorizonBlock.durationMin` / `byVariant` / `made` z planu i migawki – szablony porównuje okno, klucz `horizonDay` ich nie obejmuje); szablony dnia
  w indeksie `templateIndexOn`. `TileCost changed`: znak `CHANGED_MARK` („*”, nie ✎ – przycisk D514 w panelu – ani separator napisu) w `text-lamp` przed liczbami
  (`<testId>-changed`, `title` = słowa; `aria-label` napisu je dopisuje; para kontrastu `CHANGED_MARK_PAIR` w `contrastPairs`), `costRoom(…, changed)` +8 px.
- „Przywróć z szablonu „X” (2·1·1·0)” (D656, T3085): `TileSource.restore` (tylko szablon z własnym kosztem bloku tego dnia – `TileTemplate.restore`), przycisk
  `CostRestoreButton` (`cost-pop-restore`; widoczny, gdy kafelek nie ma kosztu szablonu, wyłączony, gdy okienko już go pokazuje), operacja kolejki `restore` (koszt
  własny = koszt szablonu), po zapisie `undoToast(restoredText)` – „Cofnij” przez ten sam `onChange` (koszt sprzed albo null) z warunkiem `CostAsk.expect` (koszt szablonu jako własny – oceniany w turze `writeCost`, inaczej `COST_KEPT_TEXT`), bez „Ponów”; przycisk znika, gdy kafelek liczy koszt szablonu. Reszta źródeł – „Jak …”.
  Długość (T3086): `templateLengthBack` (bez sprawdzenia migawki, bez `byVariant`) → `LengthRestoreButton` (`block-length-restore`) obok `LengthSourceButton` w slocie
  `lengthSource`; zapis `restoreTemplateLength` (po zapisie panelu tego bloku, blok z `plannedDay`; zmiana panelu `changeBlock` przez `changeNow`, `notePanelSave`), dymek `lengthRestoredText` z „Cofnij” (po zapisie panelu w drodze; długość odczytana wtedy, warunek też w turze `saveDay` w pliku dnia – inaczej `LENGTH_KEPT_TEXT`).
- „Zapisz koszty na stałe w źródłach” (D657, T3087–T3095): pozycja `block-menu-cost-sources` po „Koszt…” (`BlockMenuOn.sources`; `BlockGroupMenu sources` –
  `useAxisGroup` widoku `today`, `weekSelect` / `DayGrid` przy `costsKnown`; nic do zapisu – wyłączona, `sourcesWhy`). Plan czysty `planSourceSaves(bloki, sourcesFrom())`:
  tylko własny koszt inny niż źródła w turze (`givesIn` – rekordy wtedy, nie `base` widoku; szablon – inny niż z migawki `made`, inaczej „bez zmiany w dniu”; „Jak …” w dniu – „bez własnego kosztu”; „Dziś” – `planSource` z `useAxisGroup snapshot`), cel `sourceTargetKey`, ten sam koszt – jeden zapis (szablon od najwcześniejszego dnia), różne – wszystkie pominięte
  („różne koszty”), `sourceReaches` (wspólne z `tileSource.reaches`), powody `SourceSkipWhy` (też „bez kosztu”, „nie do zmiany”; „miniony” tylko przy `state` past). Zapis `plan/groupSources.ts` `saveGroupSources(view, bloki)`: typ dnia
  (`todayTypeNow`) przed turą, jedno `trySaveWith` / jedno `edit` – jeden wpis ustawień od dziś i chwili (koszty podkategorii + całe listy wariantów), rekordy rutyn,
  `templateWithCost` + `templateJson`; `day.snapshot` po zapisanym rd.json; linia `showGroupLine` (`sourcesLineText` – liczy bloki, miejsca `SourceSave.place`; pozycja menu w trakcie zapisu – „Zapisuję…”; typ dnia także w turze; nic nie zapisane – „Nie zapisano: …” z `dropped`; „Cofnij” – `view.today` chwili cofania), „Cofnij” – jeden zapis, wpis ustawień w NOWEJ chwili,
  tylko wartości nadal zapisane, szablon tylko nietknięty (`sameContentAs`), `scaleKeptText`, `UndoNotDone`; bez `redo`. Długość nie wchodzi. Testy:
  `tests/unit/engine/source-diff.test.ts`, `tests/web/source-diff.test.ts`, `tests/web/group-sources.test.ts`, `tests/fs/group-sources.test.ts`, E2E `cost-template.spec.ts`.
- Długość (D662, D663, T3096–T3099, T3130–T3135): źródło `lengthSourceOf` (szablon → rutyna bez własnych kroków bloku i nie zadania, z krokami w wersji dnia → wariant → podkategoria; bez – seria, bufor,
  warstwa, podkategoria rodzaju „sesja”, archiwum; wariant w archiwum bez własnej długości – podkategoria, jak `costSourceOf`). Szablon – D649 (`templateLengthOf`); inne – `blockLengthSource` (`plan/lengthSourceSave.ts`: przycisk, gdy długość
  bloku inna niż źródła – `defaultMinOf` albo suma kroków wersji dnia; nie `byVariant`; długość czytana z dnia po zapisie panelu): podkategoria / wariant – `defaultMin`
  od dziś (`saveCategoryLength`, `saveVariantLength`, „Cofnij” nową chwilą z warunkiem, od `view.today`; późniejsza lista wariantów z jawną inną długością albo jawnym null – „od dziś do DD.MM”, `variantLengthUntil`; bez klucza – dziedziczy; przycisk tylko, gdy zapis sięga dnia bloku – `lengthReaches`, lustro `sourceReaches`), rutyna – `scaleSteps` w rekordzie (zmienia się tylko `min` surowych kroków; `saveRoutineLength`, „Cofnij” = rekord
  sprzed, odmowa przy za krótkiej długości). `LengthSourceButton kind`, słowa `lengthSourceLabel`.
