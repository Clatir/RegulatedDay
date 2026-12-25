---
paths:
  - "src/shared/engine/weekFixes.ts"
  - "src/shared/engine/morningInput.ts"
  - "src/shared/engine/morningList.ts"
  - "src/main/data/morning.ts"
  - "src/renderer/features/today/WeekFixes.tsx"
  - "src/renderer/features/today/useWeekFixes.ts"
  - "src/renderer/features/today/weekFixesSave.ts"
  - "src/renderer/features/today/SideBStep.tsx"
  - "tests/unit/engine/week-fixes.test.ts"
  - "tests/fs/week-fixes.test.ts"
  - "tests/web/week-fixes.test.ts"
  - "tests/e2e/week*"
  - "tests/e2e-mobile/week-fixes*"
---

# „Co poprawić” – godziny i długości z minionego tygodnia (D1129, T6860–T6883, T6888–T6892, T6896–T6897)

Źródło prawdy: specyfikacja „Plan poranny” – „„Co poprawić (N)” …”. Lista pod wierszem `sideB` porannej listy (poniedziałek, `sideBShown`); koszty nigdy (D703, D358).

- **Liczenie** – czysty `weekFixes.ts`: `habitDay` (co dzień mówi o blokach swojego szablonu: `at`, `minutes`, `used`, `ordinary`) → `weekFixes` (progi `WEEK_FIX` – jedno miejsce; kolejność: godziny, długości, usunięcia). Dowód: start kliknięty albo
  poprawiony (`startHow` `given`, `click`, `start` – nigdy `auto` ani `plan`) i start bloku przesuniętego ręcznie (`movedOfTemplate`), godzina bez przesuniętej pobudki (`unshiftedStart`). Długość – liczba `durationHint` (90 dni), gdy potwierdza ją tydzień (`weekBears` na `measuredBlocks` ze startem
  od Ciebie; „więcej niż połowa” – z dni z tym blokiem w planie, także niezmierzonych, jak przy godzinie). „0 z N”: `used: false` tylko w dniu zamkniętym albo zamrożonym, w którym coś zapisałeś; jedno `used: true` (także w dniu niezwykłym, także `movedTo`) unieważnia usunięcie. Nowy powód „dzień niezwykły” → `isOrdinary`.
- Liczy się tylko dzień, w którym blok miał godzinę (długość) szablonu z dnia zmiany – poprawka przyjęta tu, w panelu, w „Szablonach” albo w przeglądzie nie wraca.
- Dwa bloki szablonu o tej samej nazwie (`blockName` bez własnej nazwy = kategoria): nazwa z godziną z szablonu (`templateHours` – także „po bloku”).
- **Dane** bez nowego IPC: dni tygodnia przez `rd.dayData` (`useWeekFixes`: jeden odczyt naraz, znowu po zmianie danych i co 30 s, ostatni tydzień w pamięci okna), pasek przez `d.day` (`BarMorningPlan.fixes`); oba wołają `morningHabits` i `morningFixes` (`morningInput.ts`). Historia 90 dni tylko, gdy `fixesNeedHistory`.
- **Nieznane to nie „brak poprawek”:** dzień tygodnia nieczytelny teraz (`unknown` albo ani `complete`, ani `away`), ustawienia (`unread` z `rd.json`), wydarzenia całodniowe (`listUnread` – uszkodzone na stałe nie: liczy się bez niego, jak wszędzie) albo szablon zwykłego dnia, którego nie ma na liście i nie wiadomo, że go usunięto (`mayBeThere`, T6892, `dane-usuniete.md`) → `morningHabits` = `null`; potrzebna historia nieodczytana albo bez ani jednego dnia → `morningFixes` = `null`. Plik uszkodzony na stałe zatrzymuje listę tylko, gdy dotyczy tego tygodnia (ustawienia, dzień, szablon jego dni) i mówi o nim `problems`. Nigdy nie pomijaj takiego dnia: lista wyszłaby pusta i „Zatwierdź” zamknęłoby ją na tydzień, a blok z tego dnia dostałby „0 z 4 dni”. Przy nieczytelnych ustawieniach okno nie pyta też o cele (`settingsUnread` w `morningBase`): nie wiadomo, czy miesiąc je ma ani czy wiersz jest schowany; pasek nie ma wtedy listy wcale.
- **Dni, które zamyka to samo „Zatwierdź”** (T6889): „0 z N” liczy tylko dni zamknięte, więc zamknięcie piątku w poniedziałek rano samo dawało poprawkę po zamknięciu listy. `morningClosing(data, dni, picks)` – dzień → sposób, tą samą regułą co `morningWrite` – idzie do
  `morningHabits(…, closing)` (karta, telefon, Ctrl K: `useMorningList`; pasek: `BarMorningPlan.count`) i `habitDay` czyta ten dzień jak zamknięty. Dzień, który kliknięcie zostawia otwarty (`HabitDay.open`; od `rd.ritualFrom`), niesie `whenClosed`; lista pusta tylko przez niego → `morningFixes` = `null`; lista z innymi poprawkami stoi, a `fixesOpen` (dni, których zamknięcie dodałoby nową – to samo liczenie `countFixes`) daje pod nią jedno zdanie `fixesMoreText` (T6897):
  `waits[].more` z `fixesWait` – karta i telefon (`week-fixes-more`), paski (`morningBarDetail`, za „Bez odpowiedzi zostaje: …”).
- **Drugie liczenie przy kliknięciu** (T6890): gdy klik ma zapisać `sideB` (`writesSideB`), po zamknięciach, a przed plikami tydzień czyta się od nowa (`weekFixesNow` w oknie, `BarMorningPlan.fixesNow`); są poprawki albo nie wiadomo → `fixesLeave`: wiersz pominięty w `edit(raw, leave)`, nieliczony jako odpowiedziany gdzie indziej,
  ze słowami. Lista na ekranie bywa sprzed 30–60 s, a dzień może nie dać się zamknąć – nowe miejsce, które pisze `asked.sideB` za „pomiń”, też musi to zrobić.
  Odczyty tego liczenia (plik dnia, dni, historia) nigdy nie rzucają – błąd to „nie wiadomo” (T6891): rzucony po zapisanym check-inie i zamknięciach kończył klik bez dymku i bez „Cofnij”. Historia liczy się tylko z tego odczytu: `loadDurationHistory` oddaje to, co sam przyniósł (nieudany, odrzucony, innego dnia – null), nigdy historię sprzed niego (T6896).
- **Klucz pamięci paska** (T6888): w poniedziałek z wierszem obejmuje wszystkie dni `habitDates` (nie tylko cztery ostatnie); historii 90 dni w nim nie ma (za długa na każde odświeżenie) – liczy się z listą co najwyżej minutę i jeszcze raz przy kliknięciu.
- **„Zatwierdź” niczego z listy nie bierze** (karta, pasek, paleta): `morningWrite` daje wiersz do `waits` ze słowami `fixesWait`, bez `rows` i `files`. `MorningListInput.fixes`: `[]` / brak – sama tabela, `null` – nieznane (wyżej): wiersz też czeka, bez „pomiń” (nigdy nie zamyka listy, której
  nie widać). Tabela to jeden wybór `show` w obu wierszach („pokaż ▸”, „Cała tabela ▸”) – rozwinięta przed listą zostaje z nią; wiersz czekający z powodem (`waits[].why`) nie trzyma paska (`WidgetEngine.ownWaits`). Zaznaczenia – `MorningPicks.fixes` po `WeekFix.id` (id niesie nową wartość: inna liczba = nowe, domyślne zaznaczenie).
- **Zapis** `answerFixes` (`weekFixesSave.ts`): jeden `trySaveWith` – szablony (`templateWithFixes` od `fixesFrom` = jutro), pliki późniejszych dni (`calledOff`, każde usunięcie na stanie po poprzednim), załączniki, na końcu `asked.sideB = 'seen'` dzisiejszego dnia; `after`: szablon – po poprzednich, załączniki – po swoim szablonie, późniejsze dni – po szablonach z usunięciem, odpowiedź – po wszystkich.
  Szablony okna bywają o minutę starsze niż na dysku (`LIST_TRUST_MS`), więc zmiana z innego komputera wychodzi dopiero przy zapisie: pytanie wstrzymuje to, co po nim, a to, co się zapisało, ma dymek i „Cofnij” (`stands`).
  Plik dnia czytany w kolejce: odpowiedziany gdzie indziej – nic nie zapisuje (`FIXES_ANSWERED_TEXT`). Dwa urządzenia bez łączności piszą to samo: stała wartość odpowiedzi, data zmiany z dnia, chwila `removedAt` = 04:00 dnia (`withAttachments(…, at)`), nie chwila kliknięcia.
- **„Cofnij”** – `filesBack` wszystkich plików naraz: zmienione od tego czasu – nic (`FIXES_CHANGED_TEXT`), nieczytelne – `UNDO_KEPT`. Nie sprawdza logu, więc zapisy prowadzącego mu nie przeszkadzają.
- Bliźniacze liczby: podpowiedź „zwykle trwa …” (`historia-dlugosci.md`) i przegląd kalibracji (`kalibracja-przeglad.md`).
- Testy: `tests/e2e/weekSeed.ts` – tydzień **przeżyty** w prawdziwym `DataFolder` (dni zakłada prowadzący, bloki idą klikami timera i przesunięciem z osi, dni się zamykają); `seedWeek(dir, opcje, nazwa)` przeżywa każdy tydzień raz na plik testu (sprząta `forgetWeeks`). Nie dopisuj zmyślonych zdarzeń – dodaj dzień do `WeekDayPlan` (`away` – aplikacja nieużywana); gotowe tygodnie: `openFriday`, `walkMissed`.
