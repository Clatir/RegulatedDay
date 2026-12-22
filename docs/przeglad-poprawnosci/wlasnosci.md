# Testy własności silnika RD (fast-check, 21.12.2026)

Pliki: `tests/unit/wlasnosci/*.test.ts` (w zwykłym `npm test`, ziarno stałe 20261221, `FC_SEED` nadpisuje). Uwaga: w fast-check 5 `fc.assert` zwraca Promise – zawsze `await`, inaczej błąd własności jest fałszywie zielony; import `import * as fc from 'fast-check'`. Znalezione błędy są zapisane jako `it.fails(...)` (poprawka zdejmuje `.fails`).

## Silnik dnia (sd-*)

Własności: 23, trzyma 23 (po 1.70.0).

- ✅ D1087: najwcześniejszy start nowego bloku – dziś nigdy przed „teraz” (najwyżej 03:59), inny dzień godzinę po pobudce, zawsze 04:00–03:59 – earliestNewStart; w sd-nowy-blok.test.ts
- ✅ D1086/T6258: najpóźniejszy start – blok kończy się do 04:00 według chwil, nigdy w godzinie przeskoczonej; zwykły dzień = 04:00 − długość; noc 27.03.2027: 90 min → 01:30 – W noc cofnięcia zegara blok 61–120 min dostaje start godzinę za wcześnie (minuta z drugiego wystąpienia 02:xx czytana jako pierwsze). D1086 nadal trzyma, bo blok mieści się na osi; maksymalności nie sprawdzam w te noce.
- ✅ newStartIn: nigdy przed najwcześniejszym; mieści się – kończy do 04:00 i nie później niż wolne miejsce; nie mieści się – start od najwcześniejszego (wychodzi poza 04:00)
- ✅ freeHourStart („Tydzień”) = wzorzec siłowy: pierwsza wolna minuta pierwszego planu (bez tła, zaparkowanych, odwołanych, z forecastAt), przycięta do 04:00 − długość, nie przed najwcześniejszym
- ✅ nextFreeStart („Dziś”) na policzonym dniu: nigdy przed „teraz”, w dniu logicznym, kończy do 04:00, gdy mieści się
- ✅ Reszta dnia, dzień przyszły (D672/D736): każdy blok od zaznaczonego dalej (elastyczny, stały, chroniony, w tle) dokładnie o +N; sesja i wykład zostają; bloki przed zaznaczonym zostają; potem −N daje tożsamość – Także dni zmiany czasu (bloki 07:00–20:00)
- ✅ Reszta dnia: każde przesunięcie ±1…1440 min zostawia starty w 04:00–03:59; kolejność ruszonych bloków pierwszego planu zostaje – Bloku w tle to nie dotyczy: nie jest podłogą dla kolejnych (T3701), może stanąć przed nimi
- ✅ Reszta dnia: 0 min i dzień miniony – plik bez zmian, moved puste
- ✅ Reszta dnia dziś: zaczęte (trwające, skończone) i zaparkowane zostają; wcześniej (D677) ruszone nigdy przed „teraz” – Później (+N) stały blok, którego godzina minęła bez startu, może zostać przed „teraz”: oś rysuje go w jego godzinie. To zgodne z regułą, nie błąd.
- ✅ Reszta dnia: grupa równoległa jedzie cała (bloki obok – ta sama nowa godzina, alongside zostaje)
- ✅ Reszta dnia: „po bloku” dostaje godzinę = obecne miejsce + N, kotwica zdjęta, przerwy zostają (D672)
- ✅ (poprawione 1.70.0, T6306) Reszta dnia w noce zmiany czasu (bloki 20:00–03:00, dzień przyszły): +N, −N = tożsamość, każdy dokładnie o N – Trzyma poza godziną przeskoczoną; ten przypadek zgłoszony jako sd-1
- ✅ Zapis → odczyt bloku (blockJson → JSON → planBlockFrom) daje ten sam PlanBlock; dayRaw idempotentny; dayFileFrom zwraca bloki
- ✅ Długość dnia logicznego: 1380 / 1500 tylko w noce ostatniej niedzieli marca / października 2024–2030, inaczej 1440; grid.length = dayLengthMin
- ✅ Prognoza w dniu logicznym (0 ≤ from ≤ to ≤ długość siatki)
- ✅ Idempotencja przeliczeń: computeDay drugi raz, z logu po JSON i z logu w losowej kolejności – ten sam wynik (granica, koniec pracy, budżet, regeneracja, pora snu, pula, prognoza, przebiegi, ostrzeżenia)
- ✅ Zaparkowany przed startem (D1040): nie ma go w prognozie, jest na liście „Zaparkowane” z pełną długością; drugie „Zaparkuj” nic nie zmienia
- ✅ Zaczęty i zaparkowany (D1040): poza prognozą, na liście; ranMin = przebiegło, restMin = max(5, ceil5(długość − przebiegło))
- ✅ Pauza: po pauzie blok nie biegnie, przebiegł dokładnie od startu do pauzy
- ✅ „Koniec pracy” po bloku pracy: workEnd ≠ null, ≤ chwila kliknięcia, trwa przy późniejszym liczeniu
- ✅ D1083: wartość „Zaczyna i kończy się sam” = tabela specyfikacji (własna → podkategorii → stały oba / sesja tylko koniec / elastyczny żadne); start ≠ koniec tylko dla domyślnej sesji; autoOf.own; categoryAutoDefaults
- ✅ T6251: selfRunJson z lustrem autoEnd → odczyt daje tę samą wartość, null czyści; stare pliki: logiczne autoStart wygrywa, zapisane „tylko koniec” = „nie”
- ✅ „Zaplanuj…” (D659/D624), dzień przyszły: każde miejsce od pobudki do maksimum, start na siatce 5 min, mieści całą grupę, nie nachodzi na blok pierwszego planu, miejsca po kolei i rozłączne, inne bloki bez zmian; dzień pusty – jedno miejsce od pobudki

**Błędy:**

- **sd-1** (low, `src/shared/engine/groupEdit.ts:315 (planAxisStart; used through axisStart, groupEdit.ts:150, from shiftRest.ts:160)`): Noc zmiany czasu na wiosnę (np. 27.03.2027, 23 h). Dzień przyszły ma blok z godziną przeskoczoną: b1 o 02:05 (1565), np. z szablonu albo serii; oś rysuje go o 03:00. Do tego b2 o 03:30. „Przesuń resztę dnia o 30 min” od b1 zapisuje b1 = 02:35, a to wciąż godzina przeskoczona, więc na osi b1 stoi dalej o 03:00 i liczy się jako „ruszony”. b2 idzie na 04:00 i przerwa rośnie z 10 do 40 min. Przy +60 b1 przesuwa się tylko o 5 min, a b2 o 49 min (przycięty). Dziś błąd nie występuje: axisStart bierze minutę z prognozy (axisMinute), więc b1 → 03:30. Bloki 02:00–02:59 tej nocy mają też w osi to samo miejsce (03:00), więc zaznaczenie b1 zabiera razem blok o 02:00. To spójne z remisami w zwykłe dni, osobno nie zgłaszam. Reguła: D672 / D677 / D736: każdy blok reszty dokładnie o N od miejsca, w którym pokazuje go oś, a przerwy zostają; T2491: dzień przyszły według planu. Dla doby 25 h jest już reguła „minuta z własnym numerem”; dla doby 23 h jej brak.. Test: `tests/unit/wlasnosci/sd-reszta-dnia.test.ts:263 – it.fails('sd-1: …') sprawdza przesunięcie na osi (forecast.from) b1 = 30 i niezmienioną przerwę b1–b2. Teraz: 0 i 40 zamiast 10.`. Poprawka: W planAxisStart (groupEdit.ts:313–316) normalizować minutę planu do jej miejsca na zegarze, jak robi dziś axisMinute: zamiast plannedStartOf(l.plan, id) zwracać p == null ? null : axisMinute(l.day.state.grid, idxOfLogical(l.day.state.grid, p)) (albo logicalMinuteOf(date, placeLogical(date, p))). Minuta z godziny przeskoczonej staje się wtedy 03:00 (1620), a pierwsze wystąpienie godziny podwójnej zostaje bez zmian. Sprawdzić, czy shift-rest.test.ts i rest-shift-anchored.test.ts dalej przechodzą, bo planAxisStartsOf służy też jako granica „nie później niż plan”. Po poprawce zdjąć .fails.

## Czas i Cofnij (cz-*)

Własności: 30, trzyma 30 (po 1.70.0).

- ✅ logicalDayOf = wyrocznia reguły UE (04:00–04:00, Europe/Warsaw), każda chwila 2024–2030 z naciskiem na noce zmiany czasu (spec „Dzień i czas”, T1)
- ✅ logicalDayOf monotoniczne (późniejsza chwila nigdy w wcześniejszym dniu)
- ✅ dayStart = 04:00, dayEnd = początek następnego; 1380 min tylko w noc na czas letni, 1500 tylko w noc na zimowy; isClockChangeDay zgodne
- ✅ logicalMinuteOf każdej minuty dnia w 04:00–03:59 +1 i logicalClock = godzina z plDateTime (z „+1” po północy), także w podwójnej godzinie
- ✅ parseLogicalTime(logicalClock(m)) = m oraz parseLogicalTime(clock(m)) = m (wpisywanie „+1”)
- ✅ godzina wpisana ↔ chwila: każda minuta dnia wraca z resolveLogical (pierwsza albo druga z wyboru); ambiguous tylko 02:xx nocy jesiennej
- ✅ resolveLogical odrzuca tylko 02:00–02:59 nocy wiosennej (next = 03:00 = placeLogical), w podwójnej obie chwile pokazują wpisaną godzinę, 60 min od siebie
- ✅ placeLogical monotoniczne i w swoim dniu logicznym
- ✅ instantsOfWall: 0/1/2 chwile zgodne z wyrocznią
- ✅ T585: idxOfLogical(logicalMinuteOf(k)) = k poza drugą 02:xx; tam ownMinuteIdx → 03:00
- ✅ weekStart: poniedziałek, 0–6 dni wcześniej, idempotentny; addDays/daysBetween odwrotne; weekday zgodny z kalendarzem
- ✅ D1087: earliestNewStart / freeHourStart nie stawiają bloku przed „teraz” – poza drugą 02:xx nocy jesiennej
- ✅ (poprawione 1.70.0, T6272) D1087 w drugiej 02:xx nocy jesiennej (cz-1) – blok godzinę wstecz
- ✅ D601/D603: notPlacedBefore przepuszcza tylko start ≥ bieżącej minuty – poza drugą 02:xx
- ✅ (poprawione 1.70.0, T6272–T6275) notPlacedBefore / slotGone / templateDoneDrafts w drugiej 02:xx (cz-2, cz-3, cz-4)
- ✅ Wielkanoc: niedziela 22.03–25.04 (1583–9999)
- ✅ marketDay: nigdy zamknięty i skrócony naraz, strefa zamknięcia = strefa rynku, weekend zamknięty poza PL, święto ma nazwę; czystość (mutacja wyniku nie psuje kolejnego)
- ✅ marketHolidays: posortowane, w zakresie, zgodne z marketDay, poza PL tylko dni robocze
- ✅ PL: święta stałe i ruchome co roku, Trzech Króli od 2011, Wigilia od 2025, bez dni zastępczych (dokładna liczba)
- ✅ NYSE: dokładna lista świąt w dni obchodzone (Rule 7.2, Juneteenth od 2022, Nowy Rok w sobotę bez zastępczego) i skróconych 13:00 ET
- ✅ CME FX: zamknięty tylko Nowy Rok / Wielki Piątek / Boże Narodzenie, inne święta NYSE skrócone do 12:00 CT
- ✅ UK: 8 bank holidays rocznie, zawsze robocze, dni zastępcze 25/26.12, pół dnia 24.12 i 31.12
- ✅ D529: zmiana pól + „Cofnij” (undoFieldsIn) = stan wyjściowy
- ✅ D529/D313: „Cofnij” nie rusza zmian z międzyczasu – inne pola i bloki zostają, blok zmieniony w polu zmiany zostaje cały (kept)
- ✅ drugie „Cofnij” tej samej zmiany – nic
- ✅ undoFields na pliku dnia: zmiana + „Cofnij” = te same bloki; blok migawki dopisany przez zmianę znowu bez wpisu
- ✅ N24: dayRemovals widzi dokładnie usunięte; „Przywróć” = plik sprzed usunięcia, jego „Cofnij” = plik po usunięciu
- ✅ undoRemoval: wraca tylko to, czego nie ma; blok dodany z powrotem z innego komputera i zmiany innych bloków zostają; drugie „Cofnij” – nic
- ✅ N23: recordEdit położony = plik po zmianie; „Cofnij” (inverseEdit) = przed; „Ponów” = po; „Cofnij” ponowionej = przed (bloki porównywane po id)
- ✅ N23: zmiana z innego komputera w innym polu zostaje po „Cofnij”; zmiana pola tej zmiany – editStands false („changed”), nic nie zapisane

**Błędy:**

- **cz-1** (medium, `src/renderer/features/cases/casesUi.ts:28 (startSearchFrom) i :35 (earliestNewStart); nowMin z logicalMinuteOf w DayGrid.tsx:427, CasesPage.tsx:771, PlanGroupDialog.tsx:51, weekCaseDrop.ts:107, blockDraft/gapSlots`): Noc 24/25.10.2026 (powrót do czasu zimowego), teraz = druga 02:30 (01:30 UTC). Okno liczy nowMin = logicalMinuteOf(dziś, teraz) = 1590; earliestNewStart / nextFreeStart / freeHourStart zwracają start 1590, a placeLogical (pierwsza z podwójnych) daje pierwszą 02:30 = 60 min przed „teraz”. „+ Blok”, Ctrl+N, Ctrl K „Nowy blok”, „Tydzień”/„3 dni”/Kalendarz, telefon i propozycja „Zaplanuj…” stawiają blok w przeszłości – silnik od razu uzna go za zaczęty (stały, „zaczyna się sam”) i dopisze minione minuty. To jest znana uwaga z postępu 1.69.2 – potwierdzona. Reguła: D1087 („Nowy blok nigdy nie zaczyna się przed teraz”), T585 (start, który plan może trzymać, to minuta z własnym numerem – druga 02:xx → 03:00), T6257. Test: `tests/unit/wlasnosci/cz-czas.test.ts – it.fails('cz-1: …') (linia ~305)`. Poprawka: Jedna funkcja w src/shared/time/day.ts, np. ownLogicalMinuteOf(date, at): dla chwili z drugiego przejścia podwójnej godziny (resolveLogical(date, m,'first').at < at) zwraca 1620 (03:00), inaczej logicalMinuteOf; wszystkie miejsca liczące „teraz” jako minutę logiczną (StartWhere.nowMin, minuteUp, quickSaid, templateApply, applyDays.timingAt) biorą ją zamiast logicalMinuteOf. Zgodne z T585/ownMinuteIdx silnika. Po poprawce zdjąć .fails.

- **cz-2** (medium, `src/shared/quickSaid.ts:26`): Ta sama noc, teraz = druga 02:30. Szybki zapis „@dziś 02:45”: wpisana podwójna godzina znaczy pierwszą (02:45 pierwsza = 45 min temu), ale notPlacedBefore porównuje minuty logiczne (1605 ≥ 1590) i zwraca null – blok staje na osi w przeszłości zamiast „nie postawiono na osi: ta godzina już minęła”. Dotyczy hub.quickAdd, createTask okna i paska (jedno miejsce). Reguła: D601, D603 (godzina, która minęła, nie staje na osi), spec „Dzień i czas” (podwójna = pierwsza), D1087. Test: `tests/unit/wlasnosci/cz-czas.test.ts – it.fails('cz-2: …') (linia ~329)`. Poprawka: Porównywać chwile, nie minuty: `date === today && placeLogical(date, startMin) < Math.floor(at / MINUTE) * MINUTE` → hourGone (albo startMin < ownLogicalMinuteOf(today, at) z cz-1).

- **cz-3** (low, `src/renderer/features/cases/gapSlots.ts:59 (minuteUp) i :120 (slotGone); także slotDayOf fromMin :97`): Teraz = druga 02:30; wolne miejsce „Zaplanuj…” (D659) na 02:40 (pierwsza = 50 min temu): slotGone porównuje startMin 1600 z minuteUp = 1590 i mówi „nie minione” – miejsca dalej widoczne, klik planuje w przeszłość. Reguła: D659/D624 (miejsca z „dziś” nie przed bieżącą minutą), D1087. Test: `tests/unit/wlasnosci/cz-czas.test.ts – it.fails('cz-3: …') (linia ~336)`. Poprawka: minuteUp przez ownLogicalMinuteOf (cz-1) – druga 02:xx → 03:00; albo slotGone porównuje placeLogical(date, startMin) z chwilą zaokrągloną w górę.

- **cz-4** (low, `src/shared/engine/templateApply.ts:580 i :590 (także :312, :358; src/renderer/features/templates/applyDays.ts:46)`): Teraz = druga 02:30; blok szablonu 02:10–02:40 (pierwsze przejście, skończył się 50 min temu). „Odbyło się” rytuału (templateDoneDrafts) odmawia z 'notPast', bo s.end = 1600 > nowMin = 1590. Pokrewne (bez testu): templateApply.ts:312 – przesunięcie „od teraz” (offset = timing.nowMin − min(starts)) przy nowMin z applyDays.timingAt (Math.floor(logicalMinuteOf)) postawi bloki godzinę wstecz; templateApply.ts:358 (s.end <= timing.nowMin) – ten sam błąd przy „minione” z „Zastosuj do…”. Reguła: spec „Dzień i czas” (chwila, nie numer minuty, jest prawdą – komentarz logicalMinuteOf), T585. Test: `tests/unit/wlasnosci/cz-czas.test.ts – it.fails('cz-4: …') (linia ~343)`. Poprawka: Porównywać koniec jako chwilę: placeLogical(date, s.start) + długość ≤ at (albo nowMin = ownLogicalMinuteOf(date, at) z cz-1); timingAt liczy nowMin tą samą funkcją.

## Energia i koszty (en-*)

Własności: 26, trzyma 26 (po 1.70.0).

- ✅ D695: po każdym bloku stan = stan przed nim − koszt całości kafelka (obcięty do 0–100), luka bez bloku nic nie kosztuje – dzień miniony, z logu – en-1; daty 2024–2030 z różnych pór roku, w tym dni logiczne nocy zmiany czasu (23 i 25 h) i niedziele zmiany; koszty −100…100, wszystkie odpowiedzi check-inu
- ✅ D696 p.1: koszt schodzi równo przez blok (j/d kosztu w minucie j) – Z tolerancją zaokrąglenia jednostek silnika (najwyżej ok. d/8 jednostki 1/2000, czyli < 0,01 pkt dla bloków do 150 min). Tak to zaprojektowano (Math.round reszty / pozostałych minut), na ekranie niewidoczne
- ✅ D695: prognoza tuż po check-inie (nic niezaczęte) schodzi o sumę kosztów kafelków
- ✅ D688: z assumePlan minione niezaczęte bloki jak odbyte wg planu – stan na końcu każdego bloku = suma kafelków, w dowolnej chwili „teraz”
- ✅ D690/D689: forecast.min = minimum krzywej od teraz do końca osi; reserveAt = pierwsza minuta z v ≤ rezerwa (z assumePlan i bez)
- ✅ D696 p.1: wcześniejsze „Skończyłem” albo „Przedłuż” – na końcu bloku spadek = koszt całości, potem bez zmian
- ✅ Blok liczy się tak, jak się zaczął: zmiana własnego kosztu w planie po starcie nie zmienia krzywej dnia minionego
- ✅ Pule w 0–100, brak NaN od check-inu, shown = zaokrąglenie połówek w górę – dowolny przebieg dnia (zachodzące bloki, tło, stałe, sesja, wykład, prośby, „Odcinam się”, „Koszt bloku”, sygnały, oceny), także bloki przez noc zmiany czasu – en-2: 15 podkategorii, assumePlan losowo, „teraz” także w dniu minionym
- ✅ Kotwice: w minucie check-inu 100/85/65/45/25 wg wyniku; w minucie sygnału / oceny ze znanym `before` – before + skutek ze specyfikacji (obcięty)
- ✅ Stan po kotwicy nie zależy od historii przed nią
- ✅ D689: zejścia = pierwsza minuta ≤ rezerwa i każda kolejna po wzroście > rezerwa+5; atReserve od zejścia do wzrostu ponad rezerwa+5 – Ponowne uzbrojenie (dwa zejścia jednej puli) generator trafia rzadko
- ✅ Siatka dnia minionego ma 23/24/25 h + 1 próbkę w dobach zmiany czasu
- ✅ D512: kafelek = własny → rutyny → wariantu → podkategorii; wariant bez kosztu – podkategorii; nieznana podkategoria – koszt zapasowy
- ✅ D567/D568: Przelicz ×N = v×N zaokrąglone połówkami od zera, przycięte do ±100 (wyrocznia na dokładnych liczbach BigInt), flaga clipped, bez −0; ×1 nic nie zmienia, niewybrane pule bez zmian
- ✅ D696 p.9: regeneracja po bloku: 5 min na każde 6 pkt, 5–20 min, co 5 min, nie maleje z kosztem
- ✅ D696 p.2: „Koszt bloku” (kafelek) w trakcie bloku – na końcu spadek = nowa liczba, minione minuty bez zmian
- ✅ (poprawione 1.70.0, T6307) D696 p.2: zmiana kosztu podkategorii „od dziś” (day.snapshot) w trakcie bloku – stan w minucie zmiany i całość = nowa liczba – bug en-1 – działa o minutę za późno, a w ostatniej minucie bloku wcale; własność w teście zawężona do zmian najpóźniej dwie minuty przed końcem bloku, przykłady w it.fails
- ✅ Kalibracja: krok ≤ 5 na pulę, zakres ±100, „przed” = koszt w mocy, tylko klucze z ≥ 5 dniami, kierunek zgodny z resztą (reszta 0 = bez zmiany)
- ✅ Propozycja regeneracji: najtańszy sposób w puli (sposób bez kosztu = koszt podkategorii), remis – pierwszy z listy – Tylko na listach bez sposobów zarchiwizowanych – zarchiwizowane to bug en-2
- ✅ D640: koszt bloku szablonu od dat = koszt pierwszego kroku z date < until, potem koszt bloku; normalizacja withCostSteps nie zmienia funkcji
- ✅ D688: gdy nie ma czego zakładać (każdy blok z minionym startem zaczęty o czasie), krzywa z assumePlan = krzywa z faktów, także forecast.min i reserveAt
- ✅ N19/D594: trialLowest bez zmiany – X = Y i ta sama pula; X = najniższa energia ostrzeżenia dnia (energyNow)
- ✅ N19: „Koszt bloku” trwającego bloku zmieniony na ten sam – X = Y
- ✅ D512 w prognozie: niezaczęty blok rutyny bez własnego kosztu schodzi o koszt rutyny (tylko podkategoria rodzaju „rutyna”), własny wygrywa
- ✅ D648: „Nie licz do energii” na niezaczętym bloku – prognoza jak bez tego bloku
- ✅ D512: zaczęty blok rutyny liczy koszt rutyny zapisany przy starcie; późniejsza zmiana pliku rutyn nie rusza krzywej

**Błędy:**

- **en-2** (medium, `src/shared/engine/reserve.ts:28`): Użytkownik usuwa (archiwizuje) sposób regeneracji, np. „Leżenie, drzemka”. Głowa schodzi do rezerwy, a komunikat rezerwy, „Wstaw regenerację tutaj” (N3), wariant przy rezerwie, linia paska (widget.ts) i propozycja regeneracji po bloku nadal proponują i uruchamiają usunięty sposób: suggestRegen(settings, 'head') zwraca 'drzemka', a powinien 'cisza' (pierwszy z najtańszych pozostałych). Reguła: Spec „Reakcje aplikacji”: sposób o najniższym koszcie z Twojej listy sposobów regeneracji. Spec „Dane”, linia 852: „Usunięcie to archiwizacja: pozycja znika z wyboru”; to samo w „Słownikach” (linia 2679).. Test: `tests/unit/wlasnosci/en-3-koszty-zrodla.test.ts:303 – it.fails('usunięty (zarchiwizowany) sposób nie jest proponowany …'); własność ogólna (najtańszy, remis – pierwszy) trzyma się w linii ~285 dla list bez archiwum`. Poprawka: W suggestRegen pomijać v.archived === true (`for (const v of regen?.variants ?? []) { if (v.archived) continue; … }`). Gdy wszystkie sposoby są w archiwum: null albo koszt podkategorii bez wariantu. Wg D1042 sprawdzić też inne wybory sposobu (regenWaysOf, kreator, variants.ts) i dopisać test tego przypadku w tests/unit/engine/reserve.test.ts.

- **en-1** (low, `src/shared/engine/day.ts:67`): Analiza 09:00–09:10 z kosztem podkategorii G 20, check-in 65. O 09:09 koszt podkategorii zmieniony „od dziś” (zdarzenie day.snapshot) na 10. Oczekiwane: o 09:09 stan 55 (z zużytych 18 wraca 8) i 55 na końcu. Silnik: 47 i 45 – blok zapłacił starą całość 20, a kafelek mówi 10 (koszty kafelków ≠ spadek na pasie). Przy zmianie wcześniej (np. 09:05 na 30) suma się zgadza, ale nowe tempo zaczyna się minutę później niż przy „Koszt bloku” na kafelku: [55,55→51?] wychodzi 59 o 09:06 zamiast 51. Ta sama zmiana przez block.cost działa w minucie zmiany. Reguła: D695 (suma kosztów kafelków = spadek na pasie), D696 p.2 (nowa liczba to koszt całego bloku), reguła koszt-calosci.md: „Zmiana kosztu w trakcie (block.cost, routine.cost, ustawienia dnia) … wraca od razu – perMin[k − 1], więc stan minuty zmiany już ją ma”; D1042 (to samo słowo = to samo działanie).. Test: `tests/unit/wlasnosci/en-3-koszty-zrodla.test.ts:252 i :258 – dwa it.fails z komentarzem „// bug en-1”; dla porównania test kafelka (block.cost) obok przechodzi. Własność D696 p.2 w linii ~143 omija ostatnią minutę bloku przy zmianie ustawień.`. Poprawka: settingsAtMinute bierze migawkę od minuty po jej minucie (`s.at < k`), a energia (wholeBy / costOf w energy.ts przez wholeSettingsAt) czyta koszt minuty k z tych ustawień, więc perMin[m] i reszta na końcu (costOf w minucie koniec − 1) dostają stare ustawienia. Poprawka: dla kosztu bloku w energii i na kafelku (begunCosts) czytać ustawienia w mocy z warunkiem `s.at <= k` (osobna funkcja, np. costSettingsAt, żeby nie ruszać reszty modelu dnia). Prościej i spójniej: traktować migawki z innym kosztem jak zmianę kosztu w minucie `at` (jak costChangesOf dla block.cost), co daje zwrot nadwyżki w perMin[k−1]. Potem zdjąć .fails i zawężenie `g.min - 2` w własności.
