---
paths:
  - "src/main/data/**"
  - "src/main/engine/**"
  - "src/shared/data/**"
  - "src/shared/sync/**"
  - "tests/fs/**"
  - "tests/sim/**"
  - "tests/scale/**"
---

# Dane, komputery, terminy (E1)

Źródło prawdy: specyfikacja, rozdział „Dane, komputery i ustawienia” (Grep `**Pliki na OneDrive**`, `**Kilka
komputerów**`, `**Kopie zapasowe**`) i „Terminy” w rozdziale Timer. Decyzje T412–T430.

## Pliki kodu
- `shared/data/paths.ts` – ścieżki folderu i rozpoznawanie kopii konfliktowych (`-NAZWA-HOSTA`, ` (1)`; identyfikatory
  małymi literami). `shared/data/logText.ts` – tekst logu (ucięta ostatnia linia, uszkodzone w środku), suma po id.
- `shared/data/clock.ts` – `EventClock`: zegar komputera poprawiany monotonicznym (`t`), zegar logiczny (`l`), +24 h
  innego komputera nie przesuwa zegara (ostrzeżenie). `shared/data/merge.ts` – scalanie pól z FI + `setAt`.
- `shared/sync/presence.ts`, `leader.ts` (`decideLeader`, `minuteGate`, `soundComputer` – dźwięk na jednym komputerze),
  `settle.ts` (stan „nieustalony”), `syncLines.ts` (ciche linie: OneDrive, zegar, „Brak zmian z …”, bateria – `folder.syncState`).
  Zapomniane komputery: `rd.json` `forgotten` (id → „ostatnia obecność”) – `PresenceStore.isForgotten`, `computerList`.
- Telefon (D805, D806, D809, D810, D822, T4001): `DataFolder.open({ device: 'phone' })` (też `ServiceOptions`/`HubOptions.device`; domyślnie
  `'pc'`) – obecność z `device`, brak pola = PC (`presenceFrom`, `deviceOf`). Telefon nigdy nie jest obecnością przy komputerze: bez
  `observe.*`, `gap.*`, `lastUse`/`lastOutsideInput`, `regenPresent` = false (`atComputer` w `folder.ts`). `presence.first` pisze (D822:
  `noteFirstPresence` z działania – dotyk w hoście, raz w dobie, błąd dziennika → wpis w logu i ponowienie przy następnym działaniu; `noteInput`
  hosta – otwarcie, powrót, odświeżanie „used” – z `firstPresence: false`, najpierw obecność) – obecność w dniu dla rytuału, zamrażania, podsumowań, okna korekty i „Reakcji na
  rezerwę”, czytana tak samo przez każdą wersję (bez `RULES_VERSION`); energia, regeneracja i aktywność czytają tylko `observe.*`/`gap.*`. Telefon poza
  pierwszym planem (stan ≠ `used`) liczy się jak zamknięty (`countsClosed`: prowadzenie, dźwięk – też własny `self.state`, `waitingFor`,
  `mayFreeze`, „Brak zmian z …”, wiersz „w tle”); `minuteGate` nie czeka na jego obecność, ale czeka na jego ostatnie zdarzenie (T4023);
  plik milczący 10 min (`phoneSilent`) – też jak zamknięty w `syncState`, `waitingFor` (`silent`) i liście (T4028). `decideLeader`: przy
  obecnym PC prowadzą tylko PC (telefon bez reguł wersji, rywalizacji i `othersSilent`), telefon, który prowadził, oddaje je wskazaniem PC
  (T415; bez obecności PC – najniższy id, T4024); bez PC – telefony na pierwszym planie (`self.state`). `soundComputer`: przy obecnym PC tylko PC.
  Nazwa w oknie – `deviceName` („iPhone”); `newerVersionPeer` (`sync/versions.ts`) – nowsza wersja na innym urządzeniu. `DataService` na
  telefonie: obecność daje host (bez `InputTracker`), bez kopii dziennej i `lookAtBackups` (T4020). Obsługi danych okna – `data/dataApi.ts`.
- `main/data/fsio.ts` – `DataFs` (prawdziwy i w testach wadliwy); błąd listy = wyjątek („nieznane”), brak = [].
- `main/data/eventLog.ts` – lokalny dziennik → log na OneDrive, `ensure` (brakujące zdarzenia, własne kopie
  konfliktowe), `readDay` (wszystkie komputery, pamięć po rozmiarze i czasie modyfikacji).
- `main/data/records.ts`, `history.ts` (migawki przy edycjach, jedna na minutę), `editQueue.ts` (zmiany pól z bazą).
- „Ostatnio usunięte” (N24): `RecordStore.write` (powód `edit`) dnia → `shared/data/removed.ts` `dayRemovals` (wyjęty z pliku bez
  `movedTo`, nowe odwołanie; edycja, która zmienia też serię – `QueuedEdit.series` – nie daje notatki) → po udanym `put`
  `history.removal` z chwilą edycji (`edit.at`) i `taken` (załączniki zdjęte z wpisem – `removalMarks` w `enqueue`, id → `removedAt`,
  `QueuedEdit.taken`, właściciel-blok – `takenBy`; to samo w migawce `delete` rekordu – `RecordStore.remove(rel, at, taken)` – i `archive`
  serii: nigdy `delete`, bo `joinCopy` uznałby brak pliku za usunięcie celowe) – jeden plik na
  edycję w `.history/.removed/` (kropka: `records()` go pomija), starsze niż `REMOVED_MS` (30 dni) sprząta następny zapis.
  `folder.removedItems` (IPC `historyRemoved`): `history.records(unread, REMOVED_KINDS)` – brak pliku (nie usunięcie czekające w kolejce; seria – `archived` w pliku)
  + najnowsza wersja bez kopii konfliktowych to `delete` (chwila – `Snapshot.at`); seria tylko `archived` – rekord teraz bez archiwum z
  `until`/`count` najnowszej wersji niezarchiwizowanej; bloki – najnowsza notatka każdego id ze wszystkich dni, gdy bloku nie ma w planie
  `ownContext` ani w `movedTo`, bez cofniętego usunięcia (blok znowu w pliku, odwołanie zdjęte), bez zdjętego samego wpisu bloku migawki
  (`snapshotEntries`) i bez bloku z `movedFrom`, gdy plik dnia
  źródłowego nie ma `movedTo[id]` = ten dzień; wartość, `startMin` i `anchorGone` z `ownContext` policzonego od nowa z plikiem po
  `restoredDay` (nie stanąłby z innego powodu – pominięty), `frozen` z `day.freeze`; załączniki – `removedWith(…, taken)` (id z
  usunięcia, `removedAt` bez zmian, właściciel), lista nieczytelna – `attachmentsUnknown`; nieczytelne (też historia: `unread` w
  `records`/`list`/`removals`) → `complete: false`. Okno: `features/history/RemovedList.tsx` (odczyt po zmianie danych najwyżej co
  `REMOVED_REREAD_MS`, od razu po `useRemovedChanges`; „nic” tylko przy `complete`), `removedText.ts` (`restoreOff`),
  `removedActions.ts` (`restoredDay` / `removedAgain`; rekord – `editOf` w turze, seria tylko w archiwum; `RemovedItem.attachments` –
  `restoreEdits` z `withOwner`, „Cofnij” – `removalEdits`; bez wpisu właściciela – nic).
- `main/data/presenceStore.ts` – własna obecność (kiedy zapisać) i cudze (czasy zobaczenia lokalnym zegarem).
- `main/data/folder.ts` – `DataFolder`: `open`, `check` (co 15 s: obecności, prowadzenie, dziennik, kolejka, kopie
  konfliktowe pliku dnia, zadania prowadzącego: dzień, odcinki minut, minięcie twardego końca), `dayState`, `close`.
- `main/data/service.ts` – w procesie głównym: folder + `Scheduler` + znacznik życia folderu + kopia dzienna + plik
  planu dla strażnika. `main/data/backup.ts`, `zip.ts` – kopie ZIP (z FI). `main/engine/scheduler.ts` – terminy.
- E3: `main/data/hub.ts` – folder dla okna (reguły `interfejs.md`); w `folder.ts`: `recordView` (plik + kolejka),
  `edit`, `userEvents`, `monthEvents`, `joinCopies` (kopie konfliktowe wszystkich zapisów co 60 s → `copyConflicts`),
  `resolveCopy` („mine” = plik); na telefonie jego własna kopia (`isPhoneCopy`, `-IPHONE-<czas>`) jest „moja” – `hub.questions`
  zamienia pola i czasy, `hub.resolve` odpowiedź, `sides` podpisuje wersje urządzeniami – na telefonie każde pytanie z polami, też kolejki edycji (D836, D884; T4481–T4486; ten telefon to „ten telefon”, nie „komputer”), `newer` – „Przyjmij nowsze” własnej kopii (remis – plik, T4487); PC bez zmian; `EditQueue`: `overlay`, `questions`, `resolve`, nakładanie po kolei; `history.records()`;
  `backup.createUpdateBackup` (kopia przed aktualizacją, `backups/aktualizacje/`).

## Formaty
- Log: `log/RRRR/RRRR-MM-DD/<komputer>.jsonl`, linia = zdarzenie z `id c n t l v day dom k` + pola rodzaju.
  Działania automatyczne mają `id` wyliczone (`derivedId(dzień, reguła…)`): `day.create`, `hardend.pass`.
- Obecność: `.presence/<komputer>.json` (`presenceFrom`), m.in. `lastPresence`, `state`, `seenLeader`, `settled`,
  `lastEvents` (ostatnie zdarzenie dnia), `writtenAt`, `device` (`'pc'` / `'phone'`; telefon – id `iphone-<6 hex>`). Telefon: czas
  pierwszego planu w `phonePresence`, `lastPresence` w pliku pusty (`presenceFile`, T4021) – PC sprzed obsługi telefonu nie odda mu
  prowadzenia; w pamięci (`presenceFrom`) – `lastPresence` jak u PC.
- Stan folderu na komputerze: `%APPDATA%\Regulated Day\folders\<sha1>\` – `journal.v1.jsonl`, `queue.v1.json`,
  `life.json`/`closing.json` (znacznik życia folderu).
- Kopie: `backups/daily/RRRR-MM-DD.zip`, `backups/weekly/RRRR-Www.zip`.
- Wydarzenia całodniowe (D405, T720–T729): `allday/<id>.json` (`ID_COLLECTIONS.allDay`, model `shared/model/allDay.ts`) – lista
  okna (`collection('allDay')`, `DataView.allDay`), kopie konfliktowe (`joinCopies`), historia i kopie zapasowe jak inne rekordy;
  `inputs()`, `dayFile` i kontekst dnia ich nie czytają (strażnik `tests/unit/engine/all-day.test.ts`).
- Załączniki (D410, T800–T810): `attachments/<id>.json` (`ID_COLLECTIONS.attachment`) + plik w `attachments/<id>/` (nigdy rekord –
  T801); w kopii dziennej tylko rekordy, pliki w tygodniowej i przed aktualizacją; sprzątanie prowadzącego – reguły `zalaczniki.md`.
- Notatka bloku (`PlanBlock.note`): zwykły tekst Markdown, do `NOTE_MAX` = 10 000 znaków (`shared/model/note.ts`, tnie `planBlockFrom` –
  dni i szablony); wersja przed `LONG_NOTE_FROM` tnie na 2000, więc okno ostrzega przy dłuższej notatce, gdy obecny komputer
  (`DataView.computers[].appVersion`, bez zapomnianych) ma starszą wersję.

## Pułapki
- Nieczytelny plik ≠ pusty; błąd listy plików ≠ pusty folder (dzień „nieznany”, zadania prowadzącego czekają).
- Uszkodzony rekord nigdy nie jest nadpisywany (`BrokenRecordError`); usunięty gdzie indziej – pytanie, nie przywrócenie.
- Czasy modyfikacji porównuj tylko na różność (OneDrive ustawia je zegarem drugiego komputera).
- Wskazanie innego w obecności prowadzącego to oddanie dopiero po zobaczeniu, że on przyjął prowadzenie (T415).
- Odcinki minut: prowadzący pisze tylko minuty do bramki (`minuteGate`); odcinek nieaktualny, gdy log ma zdarzenie
  timera sprzed jego końca spoza jego stanu wiedzy (T416).
- Symulator (`tests/sim/onedrive.ts`): nowsza wersja pliku w drodze nie może odkładać jego dostarczenia – plik pisany
  co minutę nigdy by nie dotarł. Plik czyta ponownie tylko po zmianie tożsamości, rozmiaru albo czasu modyfikacji.
  Test dwóch komputerów: sprawdzenia obu komputerów idą obok siebie (`checkAll`); ~30 s w CI na Linuksie, lokalnie na
  Windows z antywirusem 2–11 min, obok innych testów do 17 min – limit 25 min poza CI (`LIMIT_MS`, w CI 4 min).
  Test skali ~15 s (generator 3 lat).
- Zamrażanie, proces pomocniczy, CSV i przywracanie kopii (logika E6, część 2) – reguły `zamrazanie.md`.
- Numery zdarzeń komputera nigdy nie wracają: przy otwarciu folderu licznik idzie dalej od najwyższego numeru w jego
  logach z 14 dni (`continueOwnNumbers`) – folder przywrócony z kopii ma nowy katalog stanu, ale stare numery (T491).
- Folder z kreatora (`config.dataFolder`) albo `RD_DATA_DIR` (pierwszeństwo, T445); niedostępny folder – nic nie
  powstaje w jego miejscu. Obecność i przerwy w wejściu z `InputTracker` (co 5 s, T464); timer i działania
  automatyczne – reguły `timer.md`.
- Dwa przebiegi kolejki naraz gubiły wpisy – `apply` i `resolve` idą po kolei; wpis za nierozstrzygniętym tego samego
  pliku czeka. Błąd zapisu jednego wpisu (także nowego rekordu) = „czeka”, nigdy wyjątek przerywający przebieg.
  Wpis z `after` (`EditEntry.after` – miejsca wcześniejszych wpisów tej edycji, T923) kładzie się dopiero po nich; pytanie
  przy nich – czeka, „ich” zabiera go razem z nimi (np. załączniki zdjęte z blokiem). Wpis, z którym idą inne, przy polu spornym
  nie kładzie nic (także pól niespornych, T960) – cały albo wcale – i widok (`overlay`) go nie pokazuje (T967). Wpisy jednej
  edycji poza tym są niezależne.
  Czekający wpis blokuje swój plik (T926); czekające na odpowiedź (`answerBound`) nie liczą się do „zapisze się po powrocie”, a
  zależne od nich nie wchodzą do `overlay` (T927, T928). `hub.changed()` – podpisy po kolei, obietnica do czekania (T934); dłużej niż
  `CHANGED_SLOW_MS` (2 s, z kolejką przed nim) – wpis `warn` w logu (1.43.0). Okno: `store/day.ts` `useRead` – nieudany `dayData` ponawia po
  `DAY_RETRY_MS` (1 s, 3 s) póki efekt żyje (`retry` w IPC – wpis `info` „okno: odczyt dnia ponowiony” w `index.ts`); pamięć `cache` tylko
  z odczytu żywego efektu; `failed` dopiero po ostatnim ponowieniu (testy formularzy – `setDayRetries([0, 0])`). Czas `changed()` – od początku jego własnego liczenia (nie kolejki).
- Prowadzący liczy dzień z plików folderu (`inputs()`, `dayFile(d)`), okno – z kolejką (`inputs(true)`, `recordView`):
  edycja jeszcze niezapisana nie może trafić do wspólnej migawki dnia. `updatedAt` pliku nigdy się nie cofa.
- Wybór dnia paska i kliknięć bez dnia – `barActiveDay` (D715): wczoraj tylko z blokiem z przodu (`t.fg`) i gdy dziś nic się nie zaczęło
  (`holdsBefore` – `hasBegun` dzisiejszego logu, niepełny – z tego, co czytelne, D345; log nieczytelny – ostatnia znana odpowiedź `begunToday`,
  bez niej „zaczęte”, pasek na dziś); blok w tle wczoraj nie trzyma paska (pyta o niego plan poranny – `morning.ts` `behindQuestions`).
  `anyBlockRunning` i `powerNeed` liczą wczoraj tylko przez `holdsBefore`.
- Pasek (też wybór dnia – `barActiveDay`), pytania, odpowiedzi, kliknięcia timera, akcje dnia (`dayAction`), `ritual()`
  i sygnał energii liczą się na `barDay` (D345): `ownContext` + końce `shutdownActions` z `auto.ts` (bramka `gateOf` –
  ta sama co w `check()`, te same id; zdarzenia przez `simEvents` z `engine/sim.ts`), bez zapisu, także w stanie
  nieustalonym; nic, gdy prowadzący też by nie pisał (`mayLay`: dziś i wczoraj, odczyt pełny i bez `ahead` – dla
  wczoraj też dzisiejszy, po skanie obecności – `peersScanned`, zerowane w `unsettle`) ani gdy ten sam jego przebieg
  pauzuje przerwany blok startem bloku stałego (`fixedStartPausesClosed`, jak 1.0.1); `activity` tylko przy biegnącym
  bloku; `ritual()` najpierw tanio (`mayLayOn`). Co na nim zapisuje, idzie `serial` przez `writeOn` – na dzisiejszym
  pasku najpierw końce wczoraj (`barActiveDay().before`), potem dnia (`laid`, bez tych już w logu i dzienniku), potem
  swoje; wszystko sprawdzone przed zapisem (logi pełne, zdarzenia poprawne), inaczej nic. Bez kliknięcia zapisuje je
  prowadzący w `check()` (bez nakładki). Nowe miejsce, które ocenia kliknięcie, też przez `barDay`, `writeOn` i
  `serial`. Zapisy okna wprost do logu (`userEvents`) – bez nakładki. Zmiana reguł działań automatycznych i migawki `day.create` – `RULES_VERSION` (8: serie, T716).
  Import zjazdów (T546, T548): `DataHub.zjazdyPreview` / `zjazdySave` / `zjazdyUndo` – jedna partia kolejki
  (`zjazdyWrite`), PDF przez `main/import/pdfText.ts` (pdfjs leniwie, tylko proces główny).
  Tydzień i cele (T552, T553): `folder.horizonDays` (zadanie `horizon`, pamięć per dzień, `unknown` + `warn`),
  `weekView`, `goalsView`, `setGoals` (pola liściowe `goals.RRRR-MM.*` w `rd.json`, po kolei przez kolejkę); SNT1: `daysView`,
  `monthView`, krzywa dla tygodnia, dni i miesiąca (`horizonDays(…, energy)`; miesiąc – tylko podsumowanie `MonthDay.energy`, bez kosztów kafelków (`horizonDays(…, costs)`; w pamięci liczenie z kosztami służy miesiącowi, bez nich – nigdy tygodniowi), N21, T2601, T2608; „Agenda” i cele bez niej – T914, T954); moduł dnia minionego
  liczy `horizonDay` z oceny i logu dnia (T950 – bez `moduleStates`), pamięć 98 dni (T907, T908).
- Serie (T700–T719): `series/<id>.json`; `inputs()` daje `series` (`SeriesPlan[]`) i `seriesDays` – typy dni licznika z plików
  (`countTypes`, równolegle; bez serii „odbywa się”; seria zakończona przed wczoraj – `settledTypes`, osobno z kolejką i bez, tylko
  pewne odczyty, do zapisu/zmiany kolejki/listy dni z zakresu, 10 min), `seriesOf` pamięta wynik
  `LIST_TRUST_MS` po wejściach (zapis dnia, serii, ustawień przez ten komputer – od razu od nowa); okno – `DataView.series`
  + `seriesDays` (`folder.seriesView`, hub przy błędzie – ostatnie znane). Zmiany: `main/data/series.ts` (hub `series*`) –
  rekordy z kolejką, jedna partia `edit`, typy dni nowego licznika czytane przed liczeniem (`ensureTypes`), dziś tylko
  niezaczęte; `folder.dayDatesFrom`. `searchDays` pomija wystąpienia. Testy: `tests/fs/series*.test.ts`.
- Sesje w szablonach (D511, D515, T1347, T1358, T1401, T1409, T1413, T1419): prowadzący w `check()` przed `day.create` –
  `sessionsStart` (jeden odczyt szablonów z kolejką → `main/data/sessionMove.ts` `sessionMoveEdits`: tylko szablony i rd.json
  ostatni z `after`; wpis rd.json albo szablonu w kolejce – czeka z linią problemu; po przeniesieniu – `movedRd`, a przed
  dniem `sessionFixEdits` dla wersji bez znacznika). Plików dni i załączników nie dotyka; dzień nie czeka na szablony
  (`movedLayer`); `day.snapshot` z okna – `snapshotSettings(daySettings(…))`.
- Folder bez korzenia (T515): `DataFolder.open` owija `fs` w `rootGuarded` – zapis nie tworzy samego folderu danych;
  `check()` bez korzenia zwraca od razu („nieustalony”). Testy, które otwierają folder, muszą go najpierw utworzyć.
- Korzeń znika w trakcie (E8b.1, `isRootGone` = ENOROOT): `cachedJson` oddaje wersję znaną (zaufaną jak świeżo
  sprawdzona – `lookedAt`), a plik widziany w tym uruchomieniu jako brak (`absent`) – brak; inaczej „nieznany”. Każdy
  zapis i usunięcie rekordu (też `joinCopy`) idzie przez `RecordStore.put`/`drop` → `written(rel, { value, before })` tylko po
  udanym: treść do pamięci (rozmiar −1 – następny odczyt i tak czyta plik), usunięcie → `absent`; rutyna zapisana z innym kosztem –
  `routine.cost` w dzienniku bez fsync (`routineWritten`, `syncLater` – fsync w najbliższym `flush`; usunięcie – bez zdarzenia; błąd
  dziennika – `routineCostKept` w odpowiedzi `edit`; T1430, T1445–T1447). `readDay` → `away`
  (niepełny tylko przez brak folderu, dzień czytany wcześniej w całości – `knownDirs`; plik zniknięty z listy wypada z
  pamięci – `forgetGone`): kliknięcie i akcja dnia idą na nim do dziennika, okno – `DayData.away`, `dayUsable`. `edit()`
  z `create` przy `RecordRead.gone` (odpowiedź tego odczytu): rekord z id (`isIdRecord`, potem w `absent`) albo plik z
  `absent` – do kolejki, reszta – odmowa „folder danych jest niedostępny”. Okno bez znanej wersji dnia – tekst D343.
- Rozjazd zegara (`read.ahead`) tylko po `t` zdarzeń innych komputerów; zegar logiczny ponad 24 h z przodu wraca do
  zegara komputera przy `stamp()` (`onClamp` – log). Szablon: `templateJson(t, before)` na surowym pliku.
- Odczyt i zapis rekordów obok kolejki (łączenie kopii konfliktowych) – tylko przez `queue.exclusive`.
- Plik uszkodzony a chwilowo nieczytelny: `UnknownRecordError.broken` (z `cachedJson`); `hub.caseDays` zwraca dni z uszkodzonym
  plikiem w `broken` (poza `files`, jak nieczytelne) – kroki zadania kończą na takim dniu minionym drogę bloku (T792).
  `SendState.afterSend` – dopiero po odpowiedzi `edit` procesu głównego (kolejka przyjęła wpis); odmowa przed kolejką = nic.
  `edit` z `create` na pliku, który już jest: odmowa całej edycji – chyba że ma tę samą treść (`sameContentAs`, np. następne zadanie
  powtarzanego z id wyliczonym, zrobione na obu komputerach – T1041); wtedy kolejka kładzie go bez zmiany.
- Kroki (D440, reguły `kroki.md`): lista w bloku / rekordzie, odhaczenia w `stepsDone` (plik dnia, rekord zadania) – w
  `recordEdit` liść po liściu (`LEAF_MAPS`, T788), kopia konfliktowa łączy je sumą; starsza wersja zachowuje oba pola.
- Sprawy (T750–T758, reguły `sprawy.md`): te same pliki `requests/`, bez migracji w miejscu; `hub.quickAdd` (szybki zapis),
  `folder.casesRitual`; 04:00 i „zaplanowane” liczone z daty i plików dni – nic nie zapisuje prowadzący.
- Listy do pokazania (`collection`: prośby, rutyny, szablony, wykłady w oknie) biorą plik sprawdzony w ciągu
  `LIST_TRUST_MS` (60 s) z pamięci; zapis i usunięcie przez `RecordStore` unieważnia go od razu (`written`) – zapis
  pliku rekordu inną drogą musi zrobić to samo. Silnik dnia (`inputs`, `dayFile`) zawsze sprawdza plik.
