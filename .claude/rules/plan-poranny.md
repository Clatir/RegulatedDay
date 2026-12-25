---
paths:
  - "src/shared/engine/morningList.ts"
  - "src/shared/engine/ritual.ts"
  - "src/renderer/features/today/MorningPlan.tsx"
  - "src/renderer/features/today/MorningRows.tsx"
  - "src/renderer/features/today/useMorningList.ts"
  - "src/renderer/features/today/morningApprove.ts"
  - "src/renderer/features/today/regenDay.ts"
  - "src/renderer/features/today/checkinLogic.ts"
  - "src/renderer/features/today/GoalsStep.tsx"
  - "src/renderer/features/today/SideBStep.tsx"
  - "src/renderer/features/ritual/useUnclosedDays.ts"
  - "src/renderer/features/search/PaletteActions.tsx"
  - "tests/unit/engine/morning-*"
  - "tests/web/morning*"
  - "tests/fs/morning-*"
  - "tests/e2e/morning*"
  - "tests/e2e-mobile/morning-*"
---

# Plan poranny – jedna lista „do decyzji” (D1108, D1110, T6490–T6519)

Źródło prawdy: specyfikacja „Plan poranny” (Zakres 1.0). Zastępuje kroki (Strona B → cele → check-in → plan), `morningKeep` (D1076), kartę `UnclosedDays` i wiersz check-inu z D1068.

- **Lista i zapis liczy jeden czysty plik** `shared/engine/morningList.ts`, bez Reacta i nazw okna: `morningRows(input)` – wiersze z odpowiedziami i `preset` („bez zmian”; null = pytanie bez
  zaznaczonej), `answerOf(row, picks)`, `morningWrite(input, picks?)` – co zapisze „Zatwierdź” (`checkin`, `finish`, `closes`, `files`, `today`, `goals`, `regenDay`, `worseDay`, `order`), `rows` (policzone odpowiedzi), `waits` (zostają,
  z powodem) i `words` („Zapisze: …”). `morningWrite(input)` bez `picks` = „reszta bez zmian” – to samo zapisuje pasek (D1109, `poranek-paska.md`). Nowa sprawa poranka = pole w `MorningListInput`, wiersz w `morningRows`,
  gałąź w `morningWrite` i `idsOf` (`MorningRows.tsx`); to, co zmienia plan, nigdy nie jest `preset`.
- `files[].edit(świeży plik, leave?)` → `{ raw, rows }` (`leave` – wiersz, którego klik jednak nie zapisuje): tylko odpowiedzi, których plik jeszcze nie ma – odpowiedziana w międzyczasie zostaje, poza dymkiem i „Cofnij”. Odpowiedzi dnia (`asked`, `sessions`) to `LEAF_MAPS` (T6507):
  liść po liściu, więc to samo „Zatwierdź” na dwóch urządzeniach nie daje pytania o konflikt.
- **Dane listy:** zbiera je `engine/morningInput.ts` (wspólne z paskiem, T6520); hak `useMorningList(model, names)` – jeden dla karty i palety Ctrl K („Zatwierdź plan”). Dni niezamknięte – `useUnclosedDays` (`unclosedDays` IPC, `later` = zamknięte z wierszem po zamknięciu), pytania – `usePlanAsks`, „Gorszy dzień?” i „Ułóż”
  liczone na kopii dnia z zaznaczonym check-inem (`previewDay` – nic nie zapisuje), granica w słowach – z odpowiedziami, które da się policzyć (sesja, seria); po cięższych („ułóż”, typ dnia, gorszy dzień, sprawy) „granica po tych zmianach”.
- **Odpowiedzi** – `useUi.morning` (`{ date, picks }`: `choice`, `answers`, `until`, `goals`, `fewer`; `chooseMorning`, `setMorningPicks`, `morningOf`), check-in – `checkinAnswers`, kolejka spraw – `setMorningQueue` (null = zwinięta, nic nie wchodzi); klucz to zawsze **dziś**, nie dzień
  wiersza (`DayUntil`). Trzymają się do końca dnia albo do zapisu (T6504): `approveMorning` bierze `keptMorning(date)` na początku, a po `reloadData` `spendMorning(date, [zapisane, odpowiedziane gdzie indziej])` (`picksWithout`; kolejka – `QUEUE_ROW`) –
  pytanie, które wróci, ma znowu „bez zmian”. „Cofnij” oddaje wybory cofniętych wierszy: `returnMorning(date, wiersze, kept)` (`picksBack` – dany od tego czasu wygrywa). Check-in zapisany gdzie indziej czyści `checkinAnswers` przez `clearCheckin(date, chwila)`; `backAt` pomija ten cofnięty (karta widzi go jeszcze przez chwilę).
- **Zapis** `approveMorning(model, names, write, queue)` (`morningApprove.ts`): check-in (`rd.checkin`, `folder.checkin` – odmowa, gdy dzień już go ma, T6493) → `finish` (`endBlockQuiet`) → `closes` od najstarszego (`closeDay`) → pliki dni i sprawy „na dziś” jednym `trySaveWith` → cele → dzień
  regeneracyjny, „Gorszy dzień”, „Ułóż”, sprawy z kolejki → zatwierdzenie na końcu, z dnia odczytanego od nowa. Każdy zapis dokłada krok cofnięcia; nieudany – mówi czemu i zatrzymuje resztę (`Stopped`), nigdy zatwierdzenie bez odpowiedzi.
  Blok z tego dnia skończony tym samym klikiem (`ended`) – zamknięcie bez `end: null` z wiersza (wtedy nic nie było widać), blok, którego nie dało się zakończyć (`runs`) – „jak zapisano” czeka (T6505). Koniec skończony gdzie indziej dalej porównuje `CLOSE_END_CHANGED`.
  „Cofnij” (`undoMorning`) – kroki od końca, każdy ze swoimi wierszami (`Step.rows`): `back` / `stays` (już nie można, `goneFor` = `clickGone` – reszta idzie dalej, dymek; liczone przez wszystkie próby, `MorningClick.stays`) / `again` (teraz nie, odmowa bez kodu – `UNDO_KEPT` i dymek `MORNING_UNDO_LEFT` z własnym „Cofnij”, dalsze próby od tego kroku). Zatwierdzenie otwarte już gdzie indziej – `back` bez słowa.
  Dzień regeneracyjny cofa się bez patrzenia na znak „Gorszy dzień” z tego samego kliku (`withWorseOf`), a „Gorszy dzień” – z `asksAgain` (`gorszy-dzien.md`). Dymek (`morningSavedText`) stoi przed `reloadData`; przycisk trzyma `useHeldBusy` (klucz z `open` – memoizowany w `useUnclosedDays`, inaczej puszcza od razu), a na czas zapisu karta pokazuje listę z chwili kliknięcia (`shownList`, T6514).
  Cały klik i „Cofnij” idą przez `holdDays` (`useUnclosedDays.ts`, T6508): dni niezamknięte liczone raz, po ostatnim zapisie – nie po każdym (liczenie kilku dni zatrzymywało kolejny zapis).
- **Dzień niezamknięty (D1110):** `dayEndOf` (`ritual.ts`) → `RitualView.end` `{ clear, at, noWork }`: `clear` = koniec potwierdzony albo dzień bez pracy, bez czasu do wyjaśnienia po zatwierdzonej granicy, nic z pracy nie biegnie ani nie czeka po prośbie. `clear` i `presence` → `preset: 'asWritten'`.
  Zamknięcie niesie `CloseOptions.end` (koniec pokazany; inny w chwili zapisu – `CLOSE_END_CHANGED`, T6495), a „pracowałem do …” / „projekt do …” – `CloseOptions.until` w tym samym zapisie (T6494); `closeUndoEvents` cofa też tę odpowiedź. Dzień z rytuału („popraw”) – bez zmian.
  Klik zaznaczonej odpowiedzi dnia ją odznacza (`NO_ANSWER`) – dzień zostaje otwarty (D72).
- „Strona B” z „Co poprawić” (D1129) – `poprawki-tygodnia.md`: wiersz czeka na własny przycisk (`fixesWait`), tydzień liczy się z dniami, które klik zamknie (`morningClosing`), i jeszcze raz przy kliknięciu (`fixesLeave`).
- **Karta** `MorningPlan.tsx`: `MorningHeader` („do decyzji N”, `WorseDayHead`), `UnclosedNotes`, `MorningRows`, `Notes` (kalibracja, z wczoraj, przesunięcie, priorytet), `Queue` (`queue-pick`), `Boundary`, `WriteLine` (`morning-words`, `morning-waits`), jedno `morning-approve` – otwarta na końcu
  (telefon: `sticky -bottom-px`), zwinięta w nagłówku ze słowami pod nim (`headApprove`). Telefon zwinięty to jeden wiersz 36 px (D978, `dzis-miejsce.spec.ts`) – bez słów (podpowiedź przycisku), a póki czeka wiersz
  `PHONE_ASKS`, też bez „Zatwierdź”: jest w liście, obok słów, co zapisze (T6509). Otwarta sama: komputer – póki plan niezatwierdzony; telefon – przy wierszu `PHONE_ASKS`. Klik zwinięcia wygrywa do „Zatwierdź”. Stan w `key={date}`. `focus: 'checkin'` („pytania ▸” paska, D1069) otwiera kartę i zaznacza `ask`.
- Bez „Wstaw wszystkie” regeneracji: D1131 p. 24 zostawia propozycje regeneracji osobno (makieta D1108 miała taki wiersz).
- „Mniejsze” zasady: „Ułóż” i pamięć propozycji – `propozycje-energii.md`, `interfejs.md`; „Gorszy dzień” – `gorszy-dzien.md`; podpowiedź krótkiej nocy – `energia.md`; terminy – `morningDeadlines` (`sprawy.md`).
- D715 (2): wiersz `behind` – `behindQuestions` (`morning.ts`) na `useDay(wczoraj)`: elastyczny w tle z wczoraj bez końca, a gdy dziś coś się zaczęło – też z przodu. „skończyłem o …” – koniec o planowanym końcu z odhaczeniem zadania, `alreadyOver` – po cichu; „biegnie dalej” – `asked[behindAskKey(dzień, id)] = 'keep'`.
- D1104: lżejszy dzień (`lighterDay` – nie, gdy dziś też zjazd) – `regenDay.ts` `toRegenDay(…, said)`: dzień założony (`fromLog`) przez `planTypeChange` i `typeChangeSave.ts` (wspólne z `TypeChangeDialog`), niezałożony – sam `dayType` w pliku; „Cofnij”: `undoStands` (plik dnia albo rekord prośby
  zmieniony – nic, T6463), dnia założonego potem `undoTypeChange` (proces główny, `typeChangeUndo` – `undo` nie jest na liście `USER_EVENTS`), na końcu `undoFiles` (day, request); niezałożonego – dzień założony od tamtej pory jako regeneracyjny zostaje (dymek; typ z logu – `typeInLog`: ostatni żywy
  `day.snapshot`, bez niego `day.create`, T6465). `block.end` z okna tylko `rule: 'type'`, `done: false`; `saveTypeChange` cofa pliki, gdy zdarzeń nie zapisano. `said` – co z „Cofnij” zrobi wołający (lista zbiera krok zamiast dymku).
- Testy: `morning-list.test.ts`, `morning-close.test.ts` (unit), `tests/fs/morning-checkin.test.ts`, `morning-approve.test.ts` (prawdziwy folder: `morningFolder.ts` – także dwa urządzenia), `morning-undo.test.ts` (pary odpowiedzi w jednym kliku i ich „Cofnij”, wszystko naraz), `morning-days.test.ts`, `morning-checkin.test.ts`, `behind-before.test.ts`, `regen-after-classes.test.ts`, karta bez folderu – `morningCard.ts`;
  E2E `morning-list.spec.ts`, `morning-list-phone.spec.ts` (`morningSeed.ts` – wczoraj z końcem pracy albo bez odpowiedzi; `RD_SHOTS`).
