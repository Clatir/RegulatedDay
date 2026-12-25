---
paths:
  - "src/main/data/morning.ts"
  - "src/main/widget.ts"
  - "src/shared/engine/checkin.ts"
  - "src/shared/engine/morningInput.ts"
  - "src/shared/engine/morningList.ts"
  - "src/shared/engine/reminders.ts"
  - "src/shared/data/filesBack.ts"
  - "src/renderer/store/morningHeld.ts"
  - "src/renderer/features/today/useMorningList.ts"
  - "tests/fs/bar-morning.test.ts"
  - "tests/fs/checkin-auto.test.ts"
  - "tests/unit/engine/checkin-auto.test.ts"
  - "tests/web/morning-bar.test.ts"
  - "tests/web/checkin-auto.test.ts"
---

# Poranek z paska: „Zatwierdź” (D1109) i check-in przyjęty sam (D1111), T6520–T6549

Źródło prawdy: specyfikacja „Plan poranny” („„Zatwierdź” na pasku”) i „Pierwszy check-in” („Check-in przyjęty sam”). Lista i karta: `plan-poranny.md`; linie paska: `widget.md`; wiersz telefonu: `telefon-wiersz-pytan.md`.

## „Zatwierdź” na pasku
- **Jedno liczenie** (T6520): dane listy zbiera `shared/engine/morningInput.ts` (`morningBase`, `morningCounted`, `previewDay`, `morningOffered`, `approveEvents`) – karta (`useMorningList`, z odpowiedziami) i pasek (`BarMorningPlan` w
  `main/data/morning.ts`, `hub.morning`, bez odpowiedzi). Nowe pytanie poranka: pole w `morningBase` – dostaną je oba. Pasek bierze te same dane co okno (`DataView` → `parsedView`, dni – `countDay` z `dayModel.ts`, sprawy – `caseDays.ts`).
- **Zapis** (T6521): `approve` – te same wywołania huba i kolejność co `approveMorning` karty (check-in → zamknięcia → pliki → cele → zatwierdzenie z dnia odczytanego od nowa); parzystość pilnuje `tests/web/morning-bar.test.ts` (słowa, dymek,
  pliki, logi i stan po „Cofnij”). Zmieniasz zapis karty – zmień tu, i odwrotnie. „Strona B” – po zamknięciach tydzień liczony jeszcze raz (`fixesLeave`, `poprawki-tygodnia.md`). `undo` – kroki od końca (`back` / `stays` / `again`), pliki przez `filesBack.ts` (wspólne z oknem); zamknięte „Cofnij” nie pyta o `undo` prowadzącego.
- **Linia** (`widget.ts` `morningView`, po `checkinView`): `remind:<dzień>:morning` z `detail` (`morningBarDetail`; `BarLine.detail` – osobny rząd, bez `title`, D229; całość w `aria` przycisku), akcje `approve` · `open` · `notToday` (`notToday` dopiero
  bez linii check-inu – `mark` zamyka obie, T6523); w trakcie „Zapisuję…” (`morningWriting`, widok bez liczenia od nowa); potem `morningDone:<dzień>` z „Cofnij” przez `CLICK_UNDO_MS` – znika dopiero po udanym cofnięciu. Lista liczona tylko, gdy przypomnienie
  stoi i noc nie była krótka (D1131).
- **Karta trzyma odpowiedzi** (T6524): `tellMorningHeld` (okno) → `morningCard` IPC → `morningCardSays`: `own` = `ownRows` (inne niż „bez zmian”; dzień wrócony do `preset` – `chooseMorning(…, null)`, bez wpisu, T6542) – pasek ma samo „Otwórz” z `MORNING_OWN_TEXT`; `skipDays` – bez niezamkniętych dni. Tylko dla dziś.
- Telefon: `phoneLine.ts` – linia planu jest pytaniem (`ASKS`, `isPlan`) i stoi w wierszu także pod check-inem w linii; wynik `morningDone:` ma `said`.

## Check-in przyjęty sam
- **Zdarzenie** `energy.checkinAuto` (T6535, zasady 32): pisze prowadzący (`folder.acceptCheckin` w `check()`), id `derivedId` z dnia i liczby wcześniejszych cofniętych, `at` = start pierwszego bloku pracy (`acceptCheckinAt`). Warunki: `general.checkinAuto`, moduł energii, brak
  odpowiedzi i „Pomiń”, noc znana i nie krótka (`checkinNightKey`; nieczytelna – czeka), minął czas „Cofnij” startu (`CHECKIN_ACCEPT_HOLD_MS`). Okno go nie zapisze (`userEvents`). `BOOKKEEPING` – nie blokuje „Cofnij” kliknięć.
- **Stoi tylko na zaczętej pracy** (T6540): `acceptedCheckin(events, state)` – jedyny czytnik (energia, linia, karta): null bez `firstWorkStart` i przy Twoim check-inie, `at` = późniejsze z zapisanego i startu pracy teraz (poprawka startu na później). Start cofnięty
  po przyjęciu: prowadzący dopisuje `undo` przyjętego (`strandedCheckin`, `autoRule: 'revalidate'`, dom `energy`), więc następny start przyjmuje od nowa tylko przy włączonym ustawieniu. Nie czytaj `energy.checkinAuto` z logu wprost.
- **Nie jest odpowiedzią** (T6536): `checkedIn` = tylko `energy.checkin`; `checkinDue` – pyta (nie po przyjęciu), `checkinOpen` – wolno zapisać (`folder.checkin` też po przyjęciu); `acceptedCheckin` null, gdy jest Twój. `EnergyState.accepted` – `reserveReaction` „none”, karta, `dayCourse`.
  `costEvidence`, `dayStats`, CSV i `dayCheckin` czytają sam `energy.checkin` – nowy czytnik check-inów wybiera świadomie. Twój check-in zdejmuje przyjęty w `countEnergy` w całości (kotwice sprzed niego też).
- **Linia** `checkinAuto:<dzień>` (`checkinAcceptedStands`, T6537): 60 min od zapisu przyjęcia (`said` – nie od startu pracy: zapis bywa o godziny późniejszy, T6541), a po sesji, zajęciach albo dojeździe w tym czasie – od ich końca; `change` → `CHECKIN_PAGE`, `close` = `mark`; `foldsInQuiet`; telefon – `lasting`.
- **Karta** (T6538): wiersz `info` (`MorningRow.info`: poza `decisions`, bez `waits`, `ask` rozwija pytania, drugi klik zwija); `clearCheckin` nie rusza odpowiedzi przy przyjętym, „krótko spałem” sprzed przyjęcia zamienia się w otwarte „Zmień” (`useMorningList`).
