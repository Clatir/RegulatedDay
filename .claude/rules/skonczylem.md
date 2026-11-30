---
paths:
  - "src/shared/engineView.ts"
  - "src/shared/widget.ts"
  - "src/main/widget.ts"
  - "src/renderer/widget/Bar.tsx"
  - "src/renderer/features/today/blockNow.tsx"
  - "src/renderer/features/plan/groupMenu.ts"
  - "src/renderer/features/plan/BlockGroupMenu.tsx"
  - "tests/unit/engine/finished-now.test.ts"
  - "tests/web/block-now.test.ts"
---

# „Skończyłem: <nazwa>” i „Odbył się wg planu” (1.39.0: D666, D668, D669, D670; T3173–T3181)

Źródło prawdy: specyfikacja „Timer” (punkt „Skończyłem: <nazwa>”), „Rytuał zamknięcia” (potwierdzenie pominiętych), „Zaznaczanie wielu” (menu).

- Pasek: `buttons.finished` = blok na pierwszym planie i nie noc (dawniej każda sesja, także w tle – sesja w tle ma „Zakończ teraz” w „⋯”); w wierszu
  po „Koniec pracy”, napis `finishedLabel(view.block.name)` (`shared/widget.ts`), `BarButton fit`; z „Dalej: <nazwa>” w wierszu oba `fit="narrow"`
  (min 3rem – wiersz bloku pracy w jednej linii przy 100 %, T3177; E2E `bar-windows.spec.ts` tylko w CI Windows), sam – 4.5rem.
- Kliknięcie: akcja `finished` – `arg` = id bloku (panel bloku i menu kafelka okna głównego), bez `arg` – `shownFront` (blok, który pasek pokazał
  z przodu, jak D621) → timer `finish` z `block` (reguły `timer.md`). Linia `clickUndo:finished:<n>` „Skończono: <nazwa> · Cofnij”: `finishedLineText` –
  jeden format „Skończono: <nazwa>” (kliknięcia paska, koniec krokami D474, toast okna `finishedText`); `endingName` bierze `block` kliknięcia.
  Zwolniony czas – zwykła linia luki (`gapView`; koniec z regułą `endNow` / `finished` to wyzwalacz `logGapTriggers`).
- D668: cicha linia `overrun:<blok>` w `engineView` (po pytaniach): `now ≥ endsAt + OVERRUN_LINE_MIN` (15), tekst `overrunText`, akcja `finish` →
  `WidgetEngine` jak `finished` z id; bez kropki; nie przy `question` („Dalej?” już pyta), nie w nocy ani w „Odcinam się”.
- Okno: `today/blockNow.tsx` – `blockNowOf(model, today)` (dziś: `timerNow(…).fg` i minione niezaczęte = `pastToConfirm`, bez warunku modułu
  energii), `BlockNowActions` w akcjach panelu (`block-finish` → `finishBlock` = `widgetAction('finished', id)`; `block-happened` →
  `happenedByPlan` = `confirmPast` z dymkiem „Cofnij”, reguły `potwierdz-minione.md`). Menu: `MenuCtx.now` + `on.finish` / `on.happened` (`zaznaczanie.md`).
