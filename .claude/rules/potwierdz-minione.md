---
paths:
  - "src/shared/engine/confirmPast.ts"
  - "src/shared/engine/happened.ts"
  - "src/renderer/features/today/ConfirmPast.tsx"
  - "tests/unit/engine/confirm-past.test.ts"
  - "tests/web/confirm-past.test.ts"
  - "tests/e2e/confirm-past.spec.ts"
---

# „Potwierdź minione wg planu” (D655, T3100–T3119)

Źródło prawdy: specyfikacja „Czytelna energia (D500)” (zdanie D655) i „Rytuał zamknięcia” (potwierdzenie pominiętych bloków).

- Jedna reguła „odbył się” – `engine/happened.ts` `happenedDrafts(info, plan, od, do, bg?)`: `block.start` `how: 'plan'` (z `startPlanned`) i `block.end` `done`, bez reguły. Piszą ją rytuał („odbył się”), D547 (`templateDoneDrafts`) i D655. Czasy z planu – bez próbki czasu, nuty trafności i dowodów z kliknięć (T500).
- Co jest proponowane – `engine/confirmPast.ts` `pastToConfirm(stan)`: `pastPlanBlocksOf` (`energy.ts` – reguła `supposedOf` plus bloki „nie licz”, D648), planowany koniec ≤ teraz, całe miejsce bez faktu z przodu (jeden kawałek = całe miejsce). Kolejność według miejsca. `confirmPastDrafts(ctx, stan, ids)` – tylko bloki proponowane teraz, w tle tak, jak rysuje je energia (`x.bg`).
- Zapis: folder `confirmPast(dzień, ids)` / `undoConfirmPast(dzień, written)` przez `dayAction` (tylko dziś; „Cofnij” = `templateDoneUndo` – pary tego komputera, blok zmieniony od tego czasu zostaje). IPC `confirmPast`, `undoConfirmPast` (`ConfirmPastResult`, `GroupLogUndone`).
- Okno: `today/ConfirmPast.tsx` w `Timeline.nowAction` (nad linią „teraz”, `NO_GRID`). Widoczny tylko dziś przy module energii (gdzie kafelki są „zakładane”). „▸” – lista z polami (`confirm-past-item-<id>`), jedno `undoToast` na partię. Pasek pulpitu nie ma przycisku.
- „Nie licz do energii” po potwierdzeniu wg planu: `byPlanOnly` w `blocks.ts` (`BlockFact.startHow === 'plan'` zostawia `noEnergy`), `computeEnergy` pomija jego przebiegi, a `leftOutMinutes` oznacza ich minuty jako neutralne. Start podany przez Ciebie liczy blok z faktów jak dotąd.
