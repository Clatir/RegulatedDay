---
paths:
  - "src/renderer/features/allday/**"
  - "src/renderer/store/allDay*.ts"
  - "src/shared/model/allDay.ts"
  - "tests/web/all-day-bar.test.ts"
  - "tests/e2e/allday.spec.ts"
  - "src/renderer/features/today/morningAllDay.ts"
  - "tests/unit/bar-all-day.test.ts"
---

# Wydarzenia całodniowe – ekrany (HKU1 część B)

Źródło prawdy: D405, D406; decyzje T720–T729 (model, kolekcja, zapis, „Wolne”), T730–T737 i T747–T749 (ekrany, poprawki po przeglądzie). Wydarzenie nigdy nie zmienia budżetu,
regeneracji ani typu dnia (silnik go nie czyta – T725).

## Pas (`AllDayBar`)
- Jeden komponent: „Dziś” (`dates=[dzień]`, kolumna godzin 46 px po lewej, 48 px po prawej przy energii) i „Tydzień” (7 dat, w tym samym
  przyklejonym bloku co nagłówki, `AXIS_PX`). „Szablony” – bez pasa. `key={date}` w „Dziś” (zmiana dnia zamyka kartę), klucz tygodnia w `WeekGrid`.
- Układ czysty w `allDayView.allDayLayout` (`weekLanes`): 3 rzędy belek po 20 px i **zawsze jeden wolny rząd pod nimi** (T747: rzędy belek + 1,
  bez belek – ten jeden rząd = pusty pas jedna linia); „+N więcej” stoi w wolnym rzędzie (przycisk tylko tak szeroki jak słowa, reszta rzędu
  klika się jak komórka), jedna flaga „rozwinięte” na pas (przycisk zostaje jako „Zwiń”). Komórki to przyciski pod belkami (klik, klawiatura),
  belka – klik = edycja; belki nigdy nie zasłaniają całego dnia – bez wolnego rzędu drugiego wydarzenia nie dodasz myszą.
- Gest przeciągnięcia (tylko „Tydzień”): nasłuch okna, prostokąty komórek raz przy wciśnięciu, `columnAt`, `dragDates`; ta sama kolumna = klik.
  To nie `useGridCreate`: pas jest osobnym elementem, więc gesty osi z niego nie startują (`data-no-grid` zbędne).
- Belka z Ctrl przy puszczeniu (D513, reguły `kopia.md`): kopia wydarzenia przesunięta o przeciągnięte kolumny (`copiedAllDay`), bez Ctrl – nic.
- Teksty bez cyklu importów: `allDayText` (belka, komórka miesiąca – importuje je `MonthGrid`), `allDayView` (układ, dni pytania „Wolne”).

## Karta (`AllDayCard`)
- Okienko jak `NewBlockPopover` (`popoverPlace` obok wskaźnika, pod pasem). Pola także w `ref` (kliknięcie „Zapisz” opuszcza pole przed obsługą kliknięcia).
  Notatka = `NoteEditor` pisze do pól karty, do pliku dopiero „Zapisz” (`saveAllDay(e, base)` w `useBusy`); komunikat tytułu po próbie zapisu, dat – od razu (`cardProblems`).
- Pole „Kalendarz” (D425, T947, reguły `kalendarze.md`): tylko przy ≥ 2 kalendarzach, `calendarId` (null = „Moje”); pas dostaje wydarzenia po `useVisibleAllDay` (część B).
- Esc i „Anuluj” – bez zapisu. Klik poza (D563 P4, zmienia D405; `awayRef` = funkcja ostatniego renderu, czyta pola z `form`): tytuł pusty (też same spacje)
  albo wydarzenie bez zmian – zamknięcie bez zapisu; tytuł niepusty – zapis (`saveAllDay(e, base)`), karta zamyka się od razu (klik idzie dalej do innego
  wydarzenia / dnia pasa), zapis za nią; daty błędne (`cardProblems`) – karta zostaje z komunikatem, a klik jest wstrzymany (`holdGesture`: inaczej nowa karta odmontowałaby tę); zapis, który spytałby o „Wolne”
  (`asksFreeAfter` z pól) – jak „Zapisz”, pytanie w karcie, klik też wstrzymany (następny klik poza to „Nie” i idzie dalej); w trakcie zapisu, „Tak” albo „Usuń” (`busy`) pola karty są tylko do odczytu (tytuł, daty, notatka, kolor, „To wolne”, kalendarz – po „Zapisz” nic się nie dopisuje i nic nie ginie), pierwszy klik poza wstrzymany (`heldOnce`, zerowany w `finally` biegu `run`; klik, który sam zaczął zapis z pytaniem, już go zużył), następny zamyka kartę, a bieg kończy się w tle (D72). Karta odmontowana (`alive`) nie woła już `onClose` ani `setState` (`AllDayBar` zamyka tylko kartę o swoim `seq`); `onRemoved` i `onFree` mówią o tym, co zapisano, więc idą dalej. Nasłuch jak
  `useOutsidePointer` (faza przechwytywania; lewy przycisk; dialog z tłem i dymek `[role=status]` to nie „poza”). „Usuń” bez pytania → `removeAllDay` → linia „Cofnij”.
- Pytanie „Wolne” raz (T733, `asksFreeAfter`): tylko gdy zapis włączył „To wolne” (nowe wydarzenie z nim albo false → true) albo zmienił daty
  wydarzenia „To wolne”, i gdy `askFreeDays` daje dni; poprawka tytułu nie pyta. W miejscu karty; „Tak” = `setFreeDays` (linia „Wolne” z `change`),
  dzień `duringDay` → `FreeTodayDialog` (`TypeChangeDialog` z `initialTo: 'wolne'`, bez „Cofnij”); dziś sprawdzane ponownie przy „Tak” (już „Wolne”
  albo zamknięte – pominięte). Karta zamyka się po „Tak” wg `freeAnswerSettled` (nic nie zapisano – pytanie zostaje); „Nie”, Esc, klik poza zamykają.
  `freeDayInfos` / `setFreeDays` / `undoFreeDays` czytają pliki dni porcjami po ≤ 62 (`DAY_FILES_MAX` = limit `hub.dayFiles`; wszystkie porcje w tej samej turze zapisu);
  brak klucza = nieczytelny (także dziś – dziś trafia do pytania tylko, gdy da się je przeczytać tą drogą), nigdy brak pliku. Zapis z pytaniem konfliktu (`asked`) też zamyka pytanie.
  Pytanie liczy się z rekordu po zapisie (`saveAllDay` oddaje go albo null), nie z formularza.
- „Usuń” albo „Zapisz” wydarzenia już usuniętego: ten sam komunikat (`GONE_TEXT`) i zamknięcie karty (`allDayGone`; `removeAllDay` → `tryRemoveRecord`).

## Linie (`AllDayLines`, `store/allDayLine`)
- Lista linii, każda z czasomierzem `UNDO_LINE_MS` i stroną (`today` / `week`) miejsca zmiany; tylko okno, pasek pulpitu ich nie ma (D406).
  „Cofnij” usunięcia = `restoreAllDay` (linia znika też, gdy rekord już jest); „Wolne” = `undoFreeLine` (`undoFreeDays`; linia zostaje z dniami
  nieczytelnymi teraz – `narrowFreeLine` – dopóki wszystko nie cofnięte albo 15 min).

## Z zewnątrz (Ctrl K, część C)
- Jak inne wyniki Ctrl K (T749): `openPick({ page: 'week' }, { kind: 'allDay', id })`; `WeekPage` bierze wybór `takeFoundPick` (brak wydarzenia –
  dymek „Tego wydarzenia już nie ma.”), raz ustawia tydzień dnia początku i daje id pasowi tego tygodnia (`openId`, `onOpened` zużywa je);
  osobnego kanału w `store/ui.ts` nie ma, ręczne przejście czyści `pick`.
  Prośba o kartę żyje tylko, póki wydarzenie jest i pokazany tydzień to tydzień jego pierwszego dnia (`pendingCard`): zniknięcie wydarzenia albo strzałki ją czyszczą.

## Pasek, Ctrl K, plan poranny (część C, T740–T746)
- Pasek pulpitu: `WidgetView.allDay` (`barAllDay`, `shortTitle` w `shared/widget.ts`) z wejścia `engineView({ allDay })`; `WidgetEngine.refreshNow`
  czyta `folder.collection('allDay')` (błąd = bez podpisu). Dziś = doba logiczna. Rysuje `AllDayLabel` (`Bar.tsx`) tylko w trybie `desktop`, w elastycznej
  części wiersza – także przy prośbie bez bloku (`RequestLine`, T748); pełne tytuły po najechaniu w miejscu (nie `title`), w jednym wierszu
  (`truncate`, bez zawijania: wysokość wiersza = okno paska, najechanie jej nie zmienia); po najechaniu rośnie tylko górna granica (55% → 80%), `shrink-0` w obu stanach – sąsiad bez `flex-1` nie zwęzi podpisu. Bez wydarzeń znaczniki jak dotąd.
- Ctrl K: rodzaj `allDay` (grupa „Wydarzenia”), `choose` → `openPick({ page: 'week' }, { kind: 'allDay', id })`. Plan poranny: `morningAllDayLine`, linia `morning-allday` pod nagłówkiem.
- Wydarzenia (D405): `store/allDay.ts` (`saveAllDay(e, base)` – tylko pola zmienione na karcie, `removeAllDay` → rekord dla „Cofnij”,
  `restoreAllDay`), `allday/freeDays.ts` („Wolne”: `askFreeDays`, `setFreeDays` – jeden zapis; dziś po utworzeniu dnia → `duringDay`, `undoFreeDays`).
- Telefon (D958, T5405): pusty wiersz „całodn.” w „Dziś” znika (`AllDayBar away`); „+ Wydarzenie całodniowe” w „⋯” dnia (`askAllDay`, `store/allDayAsk.ts`) otwiera to samo okienko nowego wydarzenia. Wraca z pierwszym wydarzeniem.
