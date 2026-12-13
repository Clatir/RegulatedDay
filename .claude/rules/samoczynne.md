---
paths:
  - "src/shared/engine/selfRun.ts"
  - "src/shared/engine/auto.ts"
  - "src/shared/engine/blocks.ts"
  - "src/shared/model/categories.ts"
  - "tests/unit/engine/self-run.test.ts"
  - "tests/fs/self-run-bar.test.ts"
---
# „Zaczyna się sam” / „Kończy się sam” (D1041–D1046, 1.64.0)

Specyfikacja: rozdział Bloki, punkt „Zaczyna się sam” i „Kończy się sam”. Decyzje techniczne T5990–T5999.

## Pola i wartości
- `CategoryRules.autoStart?` / `autoEnd?` (brak – „domyślnie”), `PlanBlock.autoStart?` / `autoEnd?` (null / brak – z podkategorii), także
  `SeriesBlock` (`SERIES_BLOCK_FIELDS`) i wpis sesji szablonu (`SessionBlockFields`); plik bloku czyta `selfRunFrom` (tylko boolean),
  ustawienia – `selfFieldFrom` (null – znów „domyślnie”, brak – poprzednia wartość, jak `regenAfter`). Starsza wersja zostawia pola w pliku.
- Jedna reguła wartości: `selfRunOf(block, rules)` (`model/categories.ts`) – własne, podkategorii, inaczej jak przed 1.64 (stały oba, sesja
  tylko koniec, elastyczny żadne); start włącza koniec (wyliczone, nic nie dopisuje `autoEnd`). `startOff` / `endOff` – „nie” ustawione.
- Ekrany: `autoOf(block, rules)` i `categoryAutoDefaults(rules, fixed?)` (`engine/blocks.ts`) – nic innego nie liczy wartości.
- `BlockInfo.autoStart` / `autoEnd` (wartości w mocy; start bez „Nie zaczynaj” dnia), `selfStartOff`, `selfEndOff`, `selfSkipped`;
  `waits = fixed && !autoStart` (dawniej tylko sesja) – blok stały bez startu ma wszystko, co czekające na „Zacznij”.

## Reguły silnika
- Start elastycznego: `selfStartLists` (`auto.ts`, reguła `autoStart`, id z planowanym startem – cofnięty nie wraca), po startach
  stałych i bez komputera, jeden na przebieg; z przodu biegnie coś – `bg: true`, nic nie pauzuje (D1045). Godzina – `selfStartIdx`.
- Koniec elastycznego: reguła `autoEnd` (`done: true`, `fin`), z przodu po `deskChain` i nieobecności, w tle zaraz.
- Stały / sesja: koniec według planu tylko gdy `endsByPlan` (`autoEnd` i bez cofniętego końca tego przebiegu).
- D1044: `planEndsTakenBack` (`selfRun.ts`) – `undo` z `reason: 'user'`, `v >= SELF_RULES_FROM` (30), celu z `PLAN_END_RULES`.
  Taki blok pyta: z przodu `nextQuestions`, w tle `behindQuestions` (`Question.behind`, odpowiedzi `finish` / `extend` – pasek
  wysyła `finish` / `extend` z `block`); koniec `twoQuestions` nie przed chwilą „Cofnij”; `idleEnd`, `awayEnd`, `endInstant`,
  `runsPastPlan` (Przedłuż po 30 min) znają ten stan. „Przedłuż” (`reason: 'extend'`) to nie „Cofnij”.
- „Nie” ustawione wyłącza reguły rodzaju: `awayStart`, `besideStart` (start), `groupPlan`, `fixedBeside`, `regenPlan`, `awayPlan`,
  `awayChain` (koniec). Domyślnie wszystkie działają jak w 1.63 (złote testy w `self-run.test.ts`).
- „Nie zaczynaj” (D1046): `question.answer` `autoStart:<dzień>:<blok>` = `skip` (`mark` / `unmark` timera); zapowiedź –
  `selfStartNotices` (5 min przed), linia paska w `engineView` (`dot: false`), dopisek kafelka w `dayItems` (`marks`).

## Pułapki
- Nowa reguła końca „według planu” musi trafić do `PLAN_END_RULES`, inaczej jej „Cofnij” znów zostawi blok bez końca.
- Pole czytane w panelu nie może dziedziczyć po `fixed` samodzielnie – tylko przez `selfRunOf` (spójność, D1042).
