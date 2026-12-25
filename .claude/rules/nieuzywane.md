---
paths:
  - "src/shared/model/features.ts"
  - "src/renderer/store/features.ts"
  - "src/renderer/lib/awayWords.ts"
  - "src/renderer/features/settings/SharedSettings.tsx"
  - "src/renderer/features/settings/settingsIndex.ts"
  - "src/renderer/features/help/glossary.ts"
  - "src/renderer/features/search/records.ts"
  - "src/renderer/app/**"
  - "src/shared/engine/morningInput.ts"
  - "src/shared/model/routineSteps.ts"
  - "tests/web/features-*"
  - "tests/web/routine-lists-kept*"
  - "tests/unit/features*"
---

# „Czego nie używasz?” – funkcje schowane w Ustawieniach (D1130, T6830–T6848, T6884–T6885, T6892–T6894)

Źródło prawdy: specyfikacja „Zakres 1.0” – „Moduły”, „Czego nie używasz?”. Rozszerza D94, zmienia D471.

- Dane: `rd.general.features` (`shared/model/features.ts`): mapa `FeatureId → boolean` dla `goals`, `sideB`, `room`, `stats`, `matrix`, `routines`, `assess`; chowa tylko jawne `false`
  (`featuresFrom`), brak wpisu = widoczna. Bez zdarzenia, bez `RULES_VERSION`: silnik, energia, gra, kalibracja i zamrażanie mapy nie czytają – pytają o nią tylko widoki (`featureOn`,
  `usedRoutines`, w oknie `store/features.ts`: `useFeature`, `featureNow`, `pageShown`). Zapis `setFeature` (jedno pole; reszta `general` surowa, więc starsza wersja aplikacji mapę zachowuje). Scalanie liść po
  liściu (`LEAF_MAPS.settings`): dwie funkcje schowane na dwóch urządzeniach nie pytają o konflikt.
- Nowe miejsce z jedną z siedmiu funkcji: najpierw `featureOn` / `useFeature`, potem reszta warunków. Nowa funkcja na liście: `FEATURES` + `FEATURE_INFO` (nazwa, co zniknie), `FEATURE_KEYS` w `settingsIndex.ts`,
  strona – `PAGE_FEATURE`, zdania o niej w cudzych tekstach – `AWAY_WORDS`.
- Strony (`stats`, `routines`, `room`): menu boczne, „Więcej” telefonu (`MoreScreen`), wyniki Ctrl K. `DIGIT_PAGES` się nie zmienia (cyfry pozostałych stoją, R16), `useHotkeys` pomija cyfrę schowanej.
  `App` rysuje „Dziś”, gdy otwarta strona jest schowana (także z innego urządzenia albo wybrana przed otwarciem folderu), i poprawia `useUi.page`.
- „Macierz”: `CasesPage` bez przełącznika i na listach; `setView` niczego wtedy nie zapamiętuje (także przy nowej prośbie, T6847) – po włączeniu macierz wraca.
- Plan poranny: `morningBase` nie robi wiersza `goals` / `sideB` – jedno miejsce dla karty, paska („Zatwierdź” – `main/data/morning.ts`), Ctrl K i telefonu, więc nic się za nie nie zapisuje.
- „Rutyny” schowane zmieniają tylko widok, nigdy zapis (T6843). Funkcje kroków dostają pełną listę rutyn i `away` (`EngineInput.noRoutines`, `routinesNow()`, `DayBlockAt.away`): `shownSteps(…, away)` / `stepsBesideRoutine`
  pokazują własną listę bloku bez kroków rutyny, rozpoznanych po id (rutyna teraz, obie wersje, i wpis `routineSteps` dnia); bez dnia (szablon, seria, „Tydzień”, Ctrl K) – `ownSteps` (T6848). Zapis bez dnia (szablon, seria, szkic nowego bloku) – `ownStepsChanged(b, op, routinesNow)` (T6885): operacja idzie na listę rutyny, więc jej kroki zostają w następnych dniach; po usunięciu ostatniego Twojego kroku – `[]`, blok znowu bierze z rutyny (także zmienionej od tego czasu, T6893; rutyny usuniętej albo bez kroków nie – jej kroki zostają w bloku, T6894). Seria czyta rutyny i `features` w procesie głównym (`routinesNow` w `main/data/series.ts`). Ustawienia albo rutyna nieczytelne lub jeszcze nieprzysłane – odmowa wszędzie (T6892, `kroki.md`). `dayStepsRaw`
  zapisuje listę rutyny z operacją jak zwykle (T1102), a wpis `routineSteps` zostaje obok niej; `tickEdits`: `finished` i N z M z tego, co widać, `block.steps` całe. Karta, wersja i zapis rutyny –
  `[]` (`cardRoutines()`, `useDueRoutines()`). Seria biorąca kroki z rutyny (`seriesOnHiddenRoutine`) nie pyta o zakres (T6844). Nowe miejsce, które pisze kroki: pełna lista, nigdy to, co widać.
- Rutyna jako źródło: nazwy, koszty, długości i dane idą dalej pełną listą (`names`, silnik). Przyciski „Zapisz na stałe w …” (`tileSource`, `blockLengthSource`, `planSourceSaves` `noRoutines`) znikają przy źródle
  „rutyna” – bez podkategorii w zastępstwie, bo koszt nie stamtąd pochodzi; powód pozycji grupowej `'z ukrytej rutyny'` (T6845). Kreator kosztów nie ma ich wierszy, a liczby rutyn ze szkicu albo z podpowiedzi
  przechodzą do nowej podpowiedzi (`hintOf`, T6846).
- „Ocena puli”: `WidgetView.noAssess` (pasek nie zna `rd`), pytany raz w `barRules().assess` – pasek i arkusz „Teraz” telefonu (D1127); sygnały zostają. Menu dnia (D1118): `dayMenu(…, { noRoutines })`. „Co poprawić” (D1129): `useWeekFixes` i `morning.ts` pytają `featureOn(rd, 'sideB')`, zanim przeczytają tydzień. „Pokój”: `Celebration` pomija `kind: 'room'` bez oznaczania – przyjdzie po włączeniu; nuty i passa należą do modułu „Gra”.
- Teksty, które mówią o funkcji obok innych rzeczy (opisy pól, słowniczek, lista skrótów, podpowiedzi): `withoutAway(tekst, on)` z tabeli `AWAY_WORDS`; fraza zmieniona w źródle bez zmiany tabeli – pada
  `tests/web/features-texts.test.ts`.
- Ctrl K: pole listy (`field-feature-…`) jest wynikiem zawsze, schowane mówi „ukryte · włączysz w ustawieniach · Moduły”; „włącz / wyłącz / pokaż / ukryj <nazwa>” – D1124 (`quickSettings.ts`, `write.kind 'feature'`).
  Historia i pytania o konflikt (`recordText`): „używasz: Macierz” – ten sam kierunek co „tak” / „nie”.
- Świadomie zostają: Historia, „Usunięte”, pytania o konflikt i kopie (dane), „Przelicz koszty ×N” (liczy też koszty rutyn), kategoria „Rutyny i opieka…”, nazwy bloków z rutyn, priorytety spraw.
- Testy: `tests/unit/features.test.ts`, `tests/web/features-{window,places,morning,texts,routines,routine-words}.test.ts` i `routine-lists-kept.test.ts` (`routines`, `routine-lists-kept` – prawdziwy folder), `search-settings`,
  `cost-wizard-save`, `tests/fs/{widget,search-days}` („D1130”), E2E `nieuzywane.spec.ts`,
  `nieuzywane-phone.spec.ts`.
