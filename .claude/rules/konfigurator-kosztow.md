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
  - "src/renderer/features/plan/blockScale.ts"
  - "tests/web/on-scale-*.test.ts"
  - "tests/e2e/on-scale.spec.ts"
  - "src/shared/engine/onScale.ts"
  - "tests/unit/engine/on-scale.test.ts"
  - "tests/unit/engine/felt-costs.test.ts"
  - "tests/fs/felt-costs.test.ts"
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

## „Pokaż na skali” – okno i przyciski (1.46.0, D734, D735, T3560, T3561, T3590–T3602, T3615, T3616)
- Okno `OnScaleDialog.tsx` („Na skali: <nazwa>”, `OnScaleHost` w `App`, otwierane `openOnScale({ target, onPick? })` z `onScaleStore.ts`): wiersz celu (`targetRow`) na górze w ramce,
  pod nim inne wydarzenia puli (`otherItems` przez `excludedKeys` z `onScale.ts` – ta sama reguła co zapis, T3575, T3604), zakładki G·E·B·C
  (licznik = wydarzenia przesunięte w puli), filtr, „Szukaj wydarzenia”, `visibleItems`, `PoolRow` z `view` (`scaleRowView` – zawsze liczba, którą wydarzenie ma teraz;
  przesunięte: przerywane kółko „było N”; bez własnego kosztu idzie za bazą ruszoną w oknie, przy zapisie bloku do źródła – za źródłem, tylko pule z planu: `followedSource(…, plan.self, row)`, T3615), `plain` (bez „Zostaw” / „Ustal od nowa”), skala zapamiętana
  konfiguratora (`useWizardStored().scale ?? DEFAULT_SCALE`), kreski wzorców i „ostatnio N” z `hint`. Liczby tylko w stanie okna (`OnScaleValues`) – „Anuluj”, Esc i tło
  porzucają (bez szkicu, T3561); „Zapisz N wydarzeń” = `applyOnScale(…, savedChoice)` w `useBusy`, `onScaleCount` z tym samym wyborem. Czyste funkcje: `onScaleView.ts`.
- Blok (`kind: 'block'`): pytanie „Tylko ten blok” / „Podkategoria|Wariant|Rutyna <nazwa> – wszystkie bloki bez własnego kosztu” dopiero po zmianie liczb bloku i tylko, gdy
  źródło jest na liście (`asksChoice`); domyślnie `defaultChoice` (własny koszt – blok, inaczej źródło). Źródło bloku: `blockSourceKey` (rutyna z kosztem → wariant z kosztem →
  podkategoria, D512); cel w miejscu: `plan/blockScale.ts` (`where: 'day'` dla „Dziś”, „3 dni”, „Tygodnia” – także bloku serii: jego własny koszt tego dnia; `'template'` z datą wersji).
  Formularz (`kind: 'form'`): „Zapisz” woła `onPick(formCosts)` dopiero po udanym zapisie innych.
- Przycisk `OnScaleButton` („Pokaż na skali”, mały, tekstowy): okienko kosztu `TileCost` (`scale` → `scaled` podstawia liczby z okienka; „Dziś”, „3 dni”, „Tydzień”, „Szablony”,
  „Rutyny” i ✎ rutyny), `CostFields` (nowa i edytowana podkategoria / wariant), wiersz podkategorii i wariantu w Ustawieniach (także „jak podkategoria”, T3598), „Koszt…” drzewa przy jednej
  zaznaczonej pozycji. Nie: menu grupy bloków, pierwszy kreator, pasek (T3561).
- Znak „faktycznie” (D734 p. 2, D735 p. 4): `PoolRow felt` (`feltMark` z `onScaleSave.ts`) – trójkącik pod osią (`axis-felt`, `title`); mało danych – ⓘ przy nazwie (`felt-few`); także w kroku puli konfiguratora. Znak celu-bloku i formularza – po `feltKeyOf` (`sourceKey ?? base`, T3616). Tło okna przy zmianach nie zamyka (`keepOnBackdrop`, T3599).

## „Pokaż na skali” – zapis i znak „faktycznie” (1.46.0, K3, T3562–T3581, T3603–T3610)
- Plan: `shared/engine/onScale.ts` – `onScalePlan` (szkic konfiguratora z liczb okna → `summaryRows`; cel-pozycja = `self`; blok „źródło” – `self` w wierszu źródła;
  „tylko ten blok” – same ruszone pule `block`; formularz nic; pula `self` bloku równa obecnej – bez zmiany, T3578; cel-pozycja – `self` w całości, T3603), `onScaleCount(…, choice)`, `targetRow` (klucz bloku `b:…`,
  formularza `f:` – `onScaleKey`; formularz: `sourceKey` = pozycja, którą edytuje – jej pochodzenie, nigdy „unset”, bez bazy; `base` – źródło nowego bloku, T3579).
- `excludedKeys(target, items)` (T3575) – jedna reguła dla listy okna i zapisu: pozycja celu, pozycja edytowana formularzem, źródło bloku; formularz wariantu (✎, nowy –
  `variantsOf`) – wszystkie warianty podkategorii (zapis okna od „Zmiana od” pisze ich listę w całości i przykryłby zapis formularza „od dziś”); formularz podkategorii – jej
  każda pozycja bez własnego kosztu z `baseKey` = ona – warianty, rutyny (T3481 skopiowałby jej dawne liczby; T3604).
- Zapis `applyOnScale` (`onScaleSave.ts`): jak `applyWizard` (`entriesOf`, `fateOf`, `coveredOf` z `costWizardSave.ts`; bez szkicu i podpowiedzi), w tym samym `edit` własny koszt
  bloku = ruszone pule na jego koszt w turze zapisu (`blockNowOf(…).costs()`, szablon – z dnia próbki wersji `sampleDay` jak kafelek, T3606; seria – z daty; T3577): dzień niezaczęty – plik dnia (`patchedBlock`;
  blok serii – tylko to wystąpienie), zaczęty – `block.cost` w logu w tej samej turze, po odpowiedzi `edit` (`sendWith`; bez wpisów – w `make`; T3580, T3607), szablon – wersja z `version` (`withOwnTemplateCosts`), seria –
  `changedFrom` od „Zmiana od”. Blok, którego nie wolno zmienić – cały zapis odmówiony. Typ dnia „od dziś” czytany w turze tylko przy zmianie ustawień (T3581; w „Cofnij” własny tekst, T3608).
  Linia na ekranie pod oknem (`onScaleView`: Dziś, Szablony, Tydzień, Kalendarz, Ustawienia; inne – dymek z „Cofnij”); „Cofnij” – tylko to, co stoi jak po zapisie.
- Znak: `feltCosts` w `calibration.ts` (reguła `costProposals` – `wantedCosts`, bez kroku 5 i progu 5 dni; z `CostEvidence.felt` – klucz minuty z jej ustawień,
  T3609; przegląd zostaje na kluczu z ustawień dnia; od kosztów klucza w dniu dowodu – `CostEvidence.costs`: `wholeSettingsAt` minut
  odcinka ważone udziałem, T3605; dni ważone blokami, T3576; liczba bloków – `CostEvidence.count`), dni `feltDays` (kwalifikujące się z ostatnich 28); IPC `calibration({ felt: true })` → `CalibrationScreen.feltCosts`;
  `useFeltCosts` – jeden odczyt na klucz folder|dzień|ustawienia (5 min), `feltByItem`, `feltMark`.
