---
paths:
  - "src/shared/engine/costWizard.ts"
  - "src/renderer/features/costWizard/**"
  - "src/renderer/features/settings/CategoriesSection.tsx"
  - "src/shared/model/rd.ts"
  - "tests/unit/engine/cost-wizard.test.ts"
  - "tests/web/cost-wizard-*.test.ts"
  - "tests/fs/cost-wizard.test.ts"
  - "tests/e2e/cost-wizard.spec.ts"
---

# Konfigurator kosztów (1.45.0, D722–D735)

Źródło prawdy: decyzje D722–D735, T3480–T3549 (Grep po numerze). Ręczna edycja kosztów (`koszt.md`) bez zmian – konfigurator tylko wpisuje
do niej liczby (D722, D731).

## Pliki
- `shared/engine/costWizard.ts` – czysty plan: pozycje (`wizardItems`, klucze `c:` / `v:<kat>/<war>` / `r:`, `origin` manual / default / unset –
  D732 p. 4, `baseKey` dziedziczenia), skala i słowa (`wordValue`, `wordOf`, `scaleFrom`), szkic (`newDraft`, `draftFrom`, `hintFrom`, `hintValue`),
  liczby wiersza (`shownValue`, `ownValue`, `poolCount`), podsumowanie (`summaryRows`, `ladder`), zapis i cofnięcie (`wizardWrite`, `wizardUndo`).
- `features/costWizard/costWizardSave.ts` – pola `rd.json` `costWizard.draft/scale/hint` (każde w całości z bazą, T3491), `useWizardStored`
  (po treści – stała `NONE`), `applyWizard` – jedno `edit` kosztów (ustawienia z datą „Zmiana od”, `made` = `Date.now()` w turze – T3547, rekordy rutyn), po zapisanych kosztach osobny zapis `costWizard` (szkic usunięty, podpowiedź – T3535), linia
  „Zapisano koszty N wydarzeń · Cofnij” (`showGroupLine('settings')`).
- `features/costWizard/axis.ts` (oś nieliniowa T3483, przyciąganie 6 px), `wizardView.ts` (czyste funkcje widoku), `wizardStore.ts` (szkic
  w pamięci; zapis przy kroku, „Przerwij”, utracie fokusu okna i najwyżej co 15 s – T3546; `saveCosts` zamraża szkic na czas zapisu – T3543), `CostWizard.tsx`, `PatternsStep.tsx`, `PoolStep.tsx`, `PoolRow.tsx`, `SummaryStep.tsx`.
- Wejścia: `settings/CategoriesSection.tsx` (przyciski, pytanie o szkic T3486), `search/records.ts` + `paletteLogic.ts` (Ctrl K `costWizard`);
  `SettingsPage` przy otwartym oknie pokazuje tylko `CostWizard` (T3520).

## Pułapki
- `costWizard.*` – późniejszy zapis wygrywa bez pytania (`laterWins` w `model/rd.ts`, `editQueue.applyOneNow`, `records.joinCopy`, T3501).
  Nowe pole konfiguratora dopisz do `LATER_WINS_FIELDS` tylko świadomie – inne pola `rd.json` pytają.
- Podpowiedź nie wpisuje liczb do szkicu (T3502) – tylko wzorce; liczby to znak na osi (`hintValue`).
- Wariant / rutyna bez własnego kosztu ustawione w części pul – reszta z `after` bazy (T3481, T3495); „Cofnij” wraca do braku własnego
  kosztu (`costs: null`, T3496).
- Po `applyWizard` oczekujący zapis szkicu musi być anulowany (`freezeDraft`) – inaczej szkic wraca do `rd.json`.
- Edycja tylko `costWizard.*` nie robi migawki historii `rd.json` (`quietChange` w `model/rd.ts`, `RecordStore.write`, T3534).
- Wiersze liczone od nowa w turze zapisu (`trySaveWith`, T517, T3494) – nigdy z propsów.
