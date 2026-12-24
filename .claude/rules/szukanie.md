---
paths:
  - "src/renderer/features/search/**"
  - "src/renderer/app/**"
  - "src/renderer/features/history/**"
  - "src/shared/search.ts"
  - "src/main/data/folder.ts"
  - "tests/web/search-*"
  - "tests/e2e/search.spec.ts"
  - "src/renderer/store/daySelection.ts"
  - "tests/web/search-actions.test.ts"
  - "tests/e2e/search-actions.spec.ts"
  - "src/renderer/features/today/morningApprove.ts"
---

# Wyszukiwarka Ctrl K i drogi do rekordów (SNT6, D387, D469)

Źródło prawdy: specyfikacja „Konwencje interfejsu” – „Wyszukiwarka Ctrl K”. Reszta okna – `interfejs.md`.

- `search/` (SNT6, D387, T650–T653) – paleta Ctrl K (`Palette`, `searchStore`; skrót w `useHotkeys` w `App.tsx`, „Szukaj” w `app/SideMenu.tsx` (D469, bez cyfry), `app/pages.ts` – nazwy ekranów i
  klawisze menu). Dopasowanie i kolejność – czyste `shared/search.ts` (`fold` – bez ogonków i „ł” jawnie, zakresy podświetleń w oryginale,
  `buildIndex`/`searchIndex`, `compareDays`, grupy po 5; `SearchHit.title` – trafienie w tytule); wybór startuje na pierwszym trafieniu w tytule (`firstStop`, UX15.2, T6331 – „twardy koniec” + Enter = pojęcie, nie pole „Powiadomienia Windows” trafione słowami dodatkowymi; grupy w stałej kolejności; bez trafienia w tytule – pierwszy wiersz; `active` null do strzałki/myszy); rekordy: `search/records.ts` (statyczne ekrany, sekcje i pola ustawień po `data-testid` (`settings/settingsIndex.ts`: `settingRecords` – sekcje z `settingsLayout`, pola po etykietach, id `field-…`; Enter przewija do pola – `scrollToSetting`),
  polecenia + dane okna; `SETTING_SECTIONS` = dokładnie sekcje strony Ustawień – pilnuje `tests/web/search-settings-sections.test.ts`; polecenia „Nowy blok”, „Nowa prośba”, „Nowe zadanie” = Ctrl N w „Sprawach”), dni z `window.rd.searchDays()` (`folder.searchDays`: pliki dni przez `recordView` – czytane po rozmiarze i czasie, bez
  odczytu niezmienionych) – cały plan dnia jak w „Dziś” (`ownContext`: zdjęcie dnia + zmiany, bez odwołanych i przeniesionych); `complete: false`, gdy nie da się odczytać ustawień, rutyn, próśb, listy roku, pliku albo logu dnia (nigdy „pusto”). Enter: `choose` →
  `openPick` / `openDay` w `store/ui.ts`; `pick` zużywa jednorazowo ekran docelowy (`takePick` / `takeFoundPick` – rekord, którego już nie ma, kończy się komunikatem, nie czeka: `TodayPage`, `TemplatesPage`, `RequestsPage`,
  `RoutinesPage`, `SettingsPage`, `CategoriesSection`, `HistoryPage`), ręczne przejście (`navigate`, `openDay`, `openRitual`) go gubi. Ostatnio wybrane:
  `localStorage` `rd.searchRecent` (klucze rekordów, najwyżej 5). Testy: `tests/unit/search.test.ts`, `tests/web/search-*.test.ts` (Enter na pierwszym trafieniu – `search-enter-title`),
  `tests/fs/search-days.test.ts`, `tests/e2e/search.spec.ts`.
- „Historia” przy rekordzie (UX18, E7) = `components/HistoryButton` → `openHistoryOf` (ten sam `pick` `history`; rekord bez wersji – dymek `takeFoundPick`, przycisk zawsze czynny): panel bloku dnia (`blockHistoryRel`), seria – `BlockEditor` `historyOf` (`series/<id>.json` edytowanej części; seria podzielona ma plik na część), blok w edytorze szablonu bez przycisku (jest w nagłówku edytora), menu „…” sprawy (`RowMenuActs.history`) i jej rozwinięcie, edytory szablonu i rutyny. `HistoryPage`: błąd `historyList` = osobny stan (dymek błędu, „Nie udało się odczytać historii – spróbuj za chwilę.”, wybór z `pick` zdjęty – nie „pusta” ani „nie ma wersji”); tylko rodzaje z `KIND_NAMES`, szukanie po słowach (każde musi pasować, `fold`, dzień także po dacie ISO), `FilterBar` `history`, „x z y”; wybór z `pick` czyści filtr i szukanie (i zdejmuje „Usunięte · 30 dni” – N24, reguły `dane.md`).

## D1081 – działania w palecie (1.68.0, T6220–T6224)
- `search/actionList.ts` (`paletteActions`, czysta lista) + `PaletteActions.tsx` (sonda w otwartej palecie, nie na telefonie – `Palette` ma `own = compact ? NO_ACTIONS : actions`): rekordy `kind: 'action'` (grupa „Działania”, pierwsza w `GROUPS`; Enter woła `run`, nie `choose`;
  nie trafiają do „Ostatnio wybrane”). Jedno działanie = ta sama funkcja co słowa w oknie (D1042): `finishBlock`, `pauseBlock`, `parkBlock` (biegnący) albo `runBlockGroup('today', [id], park)` (niezaczęty – menu), `nextBlock` (`barAction('next')` – pasek;
  koszt po granicy czeka w pasku), `runBlockGroup(… moveTo jutro)` (menu; „jutro” = `moveShortcuts(dzień, dziś)[0]`), `approveMorning`, `sayWokeNow` (D1113 – gdy silnik daje przycisk), `openRitual`. Reguły dostępności: `blockNowOf` (front, `pausable`, `parkable`, `behind`), werdykty silnika menu (`judgeBlocks`: `park`, `place` – `take > 0`), `useWidget` (`buttons.next` + `nextName`,
  `ritual`, nie `hidden`), „Zatwierdź plan” – `useMorningList` (ta sama lista co karta, `plan-poranny.md`) + `approveShown` (czytane przy każdej otwartej palecie z dniem i nazwami – warunek karty, nie własny; T6513). Zaznaczenie: `store/daySelection.ts` – „Dziś” publikuje `group.sel.selected` (`TodayPage`), paleta bierze jeden zaznaczony blok;
  zaznaczony ma pierwszeństwo w „Zaparkuj” (potem biegnący z przodu), „Przenieś” – tylko zaznaczony. `Give` oddaje listę dopiero gdy zmienią się wiersze (klucz), `run` zawsze z najnowszej listy. „Rytuał” z działań zastępuje stałe polecenie `ritual`. Testy: `tests/web/search-actions.test.ts`, `tests/e2e/search-actions.spec.ts`.
