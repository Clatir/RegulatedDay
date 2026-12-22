# Odbiór maszynowy RD – błędy NIE_PRZECHODZI (T6267)

Stan 22.12.2026, wszystkie 32 paczki (22 błędów). Szczegóły i zrzuty: `wyniki/<paczka>.json`; skrypty: `tests/odbior-maszynowy/`.

### SNT6.3 (RD-pc06)
- Ctrl K → „Rytuał” z innego ekranu niż „Dziś” nie pokazuje rytuału – karta przewinięta tuż nad widoczną częścią kolumny.
- kroki: Dzień po końcu pracy (rytuał w „Dziś” jest), ritualFrom = dziś. Przejdź na „Kalendarz”, Ctrl K, wpisz „rytual”, Enter.
- oczekiwane: „Dziś” przewinięte tak, że karta „Rytuał zamknięcia” jest u góry widoku.
- jest: „Dziś” otwarte, ale karta rytuału jest przewinięta ponad widok (getBoundingClientRect: top −31, bottom 153,8 przy górze kolumny 154) – widać „Teraz / nic nie trwa” i oś; z „Dziś” to samo polecenie działa (top 154).
- podejrzany: src/renderer/features/today/TodayPage.tsx:581-587 – efekt `focus === 'ritual'` przewija przy świeżym montowaniu strony, a później przewinięcie osi do godziny (`useAxisOpening`, D563 P6) albo dorysowanie treści nad kartą przesuwa przewinięcie; `stopFollowing()` nie wystarcza przy wejściu z innego ekranu (to samo zapewne z przycisku „Rytuał” paska – `openRitual`).

### SNT3.2 (RD-pc06)
- Stara notatka z gwiazdkami/podkreślnikami: fragmenty stają się kursywą, a zapis po drobnej edycji zmienia „_x_” na „*x*”.
- kroki: Blok dnia z notatką (sprzed 1.9.0): „*gwiazdki* i _podkreslniki_ 2*3*4 snake_case_name”. Otwórz panel bloku, dopisz „ dopisek” na końcu notatki, kliknij poza nią.
- oczekiwane: Gwiazdki i podkreślniki zostają zwykłym tekstem; plik: „*gwiazdki* i _podkreslniki_ 2*3*4 snake_case_name dopisek” (reszta co do znaku, D388, T661).
- jest: Edytor pokazuje „gwiazdki”, „podkreslniki” i „3” kursywą (bez gwiazdek, „234”); plik po zapisie: „*gwiazdki* i *podkreslniki* 2*3*4 snake_case_name dopisek”.
- podejrzany: src/renderer/features/note/noteMarkdown.ts – parser traktuje parę */_ w starej notatce jako emfazę, a serializacja kursywy zawsze pisze `*`; testy tests/web/note-markdown.test.ts sprawdzają tylko gwiazdki pojedyncze i z ukośnikiem (`\*`), nie parę `_x_`/`*x*`.

### ZG8 (RD-pc10)
- Del przy jednym bloku zaznaczonym Ctrl+klikiem na osi „Dziś” nic nie robi (D1079: powinien usunąć od razu z „Cofnij”, jak w „Tygodniu”)
- kroki: Dziś → Ctrl+klik jednego bloku (bez otwierania panelu; obwódka zaznaczenia) → Del.
- oczekiwane: Blok usunięty od razu z „Cofnij” (D1079), tak jak w „Tygodniu” po Ctrl+kliku albo po zwykłym kliku na osi.
- jest: Nic się nie dzieje: brak pytania, blok zostaje w pliku dnia (sprawdzone dla dziś i jutra; fokus na kafelku).
- podejrzany: src/renderer/features/today/TodayPage.tsx:674 – resolver „block” zwraca cel tylko dla grupy ≥2 (group.removeTarget) albo bloku z otwartym panelem (singleTarget); kafelek ma data-del, więc deleteKey.ts:found() nie sięga po zaznaczenie ekranu.

### SZ2 (RD-pc10)
- Okno dni szablonu: wpisanie nieistniejącej daty w „Od” kasuje zaznaczenie w miesiącu
- kroki: Szablony → szablon → „Zastosuj do…” → „Wybierz dni…”; klik 23.11, Ctrl+klik 25.11, Shift+klik 27.11, Ctrl+klik 25.11 (zostają 23, 26, 27); w polu „Od” zaznacz tekst i wpisz 31112026.
- oczekiwane: Czerwona ramka pola, zaznaczenie w miesiącu bez zmian (23, 26, 27.11; „Wybrane: 3 dni”).
- jest: Czerwona ramka jest, ale zaznaczenie znika (żaden dzień nie jest wybrany, licznik pokazuje „Kliknij dzień; Ctrl+klik dodaje…”); po Tab nadal puste.
- podejrzany: src/renderer/features/calendar/DaysDialog.tsx:148-155 – typed() przy każdym znaku woła chosen(rangeOf(f, t).days), także gdy data jest niepoprawna (pusta lista).

### N17.9 (RD-pc12)
- Menu kafla bloku zaczętego poza planem („Pracuję”, przerwa z paska) w „Dziś” nie widzi tego bloku: „Przesuń resztę dnia o…” wyłączona („Po tych blokach nie ma bloków do przesunięcia”), brak „Skończyłem: <nazwa>”, wszystkie pozycje „Żaden z wybranych bloków jej nie przyjmie”.
- kroki: Dziś 15:00, plan: A 16:00, B 17:00, E 19:00 (elastyczne). Zacznij blok spoza planu („Pracuję” / window.rd.timer({a:'startNew', block:'x', categoryId:'inne', durationMin:30})). Prawy przycisk na jego kaflu na osi „Dziś” → „Przesuń resztę dnia o…”.
- oczekiwane: Pozycja czynna; „Później o 15” przesuwa A, B, E o 15 min od miejsca, w którym biegnie blok; linia bez „pominięto” (N17.9, D584, unit „przegląd r1 6.”). Menu ma też „Skończyłem: Inne obowiązki” (D669).
- jest: Pozycja wyłączona z powodem „Po tych blokach nie ma bloków do przesunięcia (zaczęte, sesje, wykłady, zajęcia i dojazdy zostają)”; menu „Zmień 1 blok” z samymi wyłączonymi pozycjami, bez „Skończyłem”.
- podejrzany: src/renderer/features/plan/useAxisGroup.tsx:96-104 – blocksOf zwraca [] dla id, którego nie ma w `plan` (blok zaczęty poza planem nie jest w pliku dnia), więc blockMenu dostaje pustą listę i judge([]) daje rest.take = 0

### 1.64.0-ZP.1 (RD-pc17)
- Zaparkowany niezaczęty blok zostaje na osi jako przygaszony kafel „<nazwa> (zaparkowany)” (D1040: blok schodzi z osi); w panelu niezaczętego bloku brak „Zaparkuj”
- kroki: „Dziś”, blok elastyczny niezaczęty na później (np. 16:00 „Pierwszy”); prawy przycisk → „Zaparkuj” (albo Ctrl K). Spójrz na oś. Osobno: kliknij niezaczęty blok – panel bloku.
- oczekiwane: Blok znika z osi i stoi tylko na liście „Zaparkowane” (spec. „Lista Zaparkowane”: „Blok schodzi z osi i z prognozy”); „Zaparkuj” jest też w panelu bloku.
- jest: Blok jest na liście i poza prognozą, ale na osi stoi dalej kafel „16:00 Pierwszy (zaparkowany)” (data-dim) – także po „Odwołaj” z listy kafel mówi „(zaparkowany)”; w „Tygodniu” kolumna dnia też rysuje zaparkowane kafle. Panel niezaczętego bloku nie ma przycisku „Zaparkuj”.
- podejrzany: src/renderer/features/plan/dayItems.ts:102 (gone = parkedAt != null && startedAt == null ? 'zaparkowany' – kafel zostaje jako „minione/odwołane”; parkedAt sprawdzane przed cancelledAt); src/renderer/features/today/blockNow.tsx:61 (parkable tylko bloki trwające t.fg/t.bg).

### 1.64.0-ZP.5 (RD-pc17)
- Po 04:00 wiersze bloków, które przeszły na dziś, w rytuale dnia poprzedniego mówią „blok zaparkowany…” zamiast nazwy bloku
- kroki: Wieczorem zaparkuj 2–3 bloki z nazwami (np. „Czytanie”, „Porządki”), nie zamykaj dnia. Po 04:00 (komputer prowadzący przeniósł listę) otwórz „Dziś” dnia poprzedniego → „Rytuał zamknięcia” → „Pokaż wszystkie wydarzenia ▸”.
- oczekiwane: Wiersz „Czytanie zaparkowany · reszta 30 min · przeniesiony 2× · Jutro – przeszedł na dziś” (jak w tests/web/ritual-parked.test.ts – „Spacer zaparkowany …”).
- jest: Każdy taki wiersz: „21:03 blok zaparkowany · reszta 30 min · przeniesiony N× · Jutro – przeszedł na dziś” – bez nazwy; odpowiedzi działają.
- podejrzany: src/renderer/features/ritual/RitualPanel.tsx:722 – name(r.block) szuka bloku w planie dnia źródłowego, z którego przejście o 04:00 go usunęło (carryParked w src/shared/engine/parked.ts zapisuje w DayFile.carried tylko to/block/restMin/moves/workEnd, bez nazwy); nazwa powinna przyjść z dnia docelowego (carriedTo/carriedBlock) albo z carried.

### 1.61.0-DW.3 (RD-pc18)
- Po Enter i Esc na osi „Dziś” następny Tab idzie do innego bloku (najbliższego „teraz”), a nie do liczb kosztu bloku, na którym stał obrys.
- kroki: „Dziś” z kilkoma blokami (dw.spec.ts, test DW.3): Tab od menu bocznego aż obrys stanie na bloku; ↑ do bloku „a3”; Enter (panel się otwiera); Esc; Tab.
- oczekiwane: Po Esc obrys zostaje na „a3”, a następny Tab przechodzi do liczb kosztu „a3”, kolejny – poza oś.
- jest: Po Esc fokus jest na „a3”, ale krok Tab osi (roving tabindex) przeskakuje na blok najbliższy „teraz” („a5”, „Przegląd notatek”): Tab daje kafel „a5”, potem koszt „a5”, potem poza oś; kosztu „a3” nie da się osiągnąć Tabem.
- podejrzany: src/renderer/features/plan/Timeline.tsx ok. l. 801: `stopId = tabStopOf(items, selected, nowMarker)` – po Esc zaznaczenie (`selected`) jest czyszczone, więc krok Tab wraca do bloku trwającego/najbliższego, zamiast zostać na bloku z fokusem.

### 1.55.0-OS.3 (RD-pc19)
- Blok obok z własnym startem nie jedzie z blokiem „X” przy przeciągnięciu ani „Przesuń o…” samego „X” – zostaje o 9:15 i wypada z grupy
- kroki: Dziś: blok „X” 9:00–10:00; klik kolumny godzin przy 9:15 → „+ Blok 09:15” → szkic 30 min → Zamknij. Przeciągnij „X” (lewa część kafla) na 11:00. Alternatywnie prawy przycisk na „X” → Przesuń o… → Później o… → 60 min.
- oczekiwane: Blok obok stoi o 11:15 (trzyma odstęp 15 min od „X”), dalej w grupie z „X” (D965).
- jest: „X” stoi o 11:00, blok obok zostaje o 9:15 sam (alongside=null, para besideOf/besideMin usunięta z pliku dnia); dymek „Przeniesiono „X” na 11:00”.
- podejrzany: src/renderer/features/today/dayPush.ts:71 (placePatch – D497 wyjmuje przeciągany blok z grupy, także pierwszy) i src/shared/engine/parallel.ts placePatch/leaveGroup; shiftPatches dla samego „X” też wyjmuje go z grupy. Możliwa sprzeczność D497 ↔ D965 – do decyzji.

### 1.55.0-OS.4 (RD-pc19)
- Po „Cofnij” automatycznego startu bloku obok („w grupie, o swojej godzinie”) wznowienie „X” po pauzie zaczyna blok obok ponownie
- kroki: Dziś: „X” 9:00–10:00, blok obok od 9:15 (+15). Zacznij „X” o 9:00, poczekaj do 9:15 (blok obok zaczyna się sam). Pasek → „⋯” → „Zrobione automatycznie” → „Cofnij” przy „Obok zaczęty o 09:15…”. Potem „Pauza” i „Wznów”.
- oczekiwane: Po „Cofnij” blok obok nie zaczyna się sam ponownie – także po pauzie i wznowieniu „X” (T5302).
- jest: Kliknięcie „Wznów” zapisuje razem z block.resume „X” nowy block.start bloku obok (how=auto, group=x, bez autoRule); pasek pokazuje „+1 w tle”, na osi blok obok biegnie od chwili wznowienia.
- podejrzany: src/shared/engine/timer.ts:1050 – przy wznowieniu kliknięciem `groupStarts(ctx, state, info.id, at, 'click', confirmed)` (timer.ts:801) dołącza bloki grupy bez sprawdzenia cofniętego startu besideStart (filtr T5302 jest tylko w `besideDue`, timer.ts:916, ścieżka automatyczna). Test jednostkowy T5302 (parallel-offset.test.ts:544) wznawia surowym zdarzeniem z DSL (`s.resume`), więc tej ścieżki nie obejmuje.

### 1.47.0-PR.2 (RD-pc20)
- Brak ostrzeżenia „nakłada się na stały” przy przesunięciu reszty dnia na wykład (kategoria „Wykład online (nagrywanie)”).
- kroki: Jutro: blok elastyczny „inne” 13:00–14:00 i blok kategorii „Wykład online (nagrywanie)” 14:00–15:00 (zwykły albo stały z planu wykładów, origin lecture). Prawy przycisk na bloku 13:00 → „Przesuń resztę dnia o…” → „Resztę później o…” → własna liczba 45.
- oczekiwane: Linia „Przesunięto 1 blok · 1 blok nakłada się na stały (14:00)” (D739 p. 2: wykład zostaje, blok na nim – ostrzeżenie jak przy stałym).
- jest: Linia „Przesunięto 1 blok · Cofnij” bez ostrzeżenia; blok 13:45–14:45 stoi obok wykładu. Dla dojazdu, zajęć zdalnych i sesji ostrzeżenie jest.
- podejrzany: src/shared/engine/shiftRest.ts:476 (ontoOf pomija bloki w tle: `p.bg || b.bg` – kategoria „wyklad” ma startsInBackground, więc wykład nigdy nie trafia do „stays”); testy tests/unit/engine/shift-rest.test.ts używają wykładu w kategorii „inne”, więc tego nie łapią.

### 1.43.0-PA.1 (RD-pc20)
- Kafelek zapauzowanego bloku pokazuje „biegnie” zamiast pauzy
- kroki: Dziś: zacznij zwykły blok (Start w panelu), kliknij „Pauza” w panelu albo w menu kafelka; spójrz na kafelek na osi.
- oczekiwane: Pasek i kafelek pokazują pauzę (spec punktu: „blok staje, pasek i kafelek pokazują pauzę”).
- jest: Pasek: „Pauza: Pisanie · 0 min · Wznów”, panel: „Wznów”; kafelek nadal „15:00–17:00 · Inne obowiązki · biegnie” (sprawdzone także po 3 s).
- podejrzany: src/renderer/features/plan/dayItems.ts:145 – znak „biegnie” dodawany przy startedAt != null && endedAt == null, bez sprawdzenia pauzy (brak znaku „pauza”).

### 1.38.1-A.10 (RD-pc23)
- Po „Zapisz długość na stałe w szablonie” od dziś „Szablony” nie pokazują notki „Długość bloku – do DD.MM: …”
- kroki: Blok szablonu w „Dziś” (niezaczęty) → panel → Długość 30 → „Zapisz długość na stałe w szablonie „Zwykły”” → Szablony → Zwykły → klik w ten blok.
- oczekiwane: Notka „Długość bloku – do <wczoraj>: 1 h; od <dziś>: 30 min.” nad polami panelu.
- jest: Brak notki (template-length-before nie ma w DOM). Przy zapisie z dnia przyszłego notka jest. To samo dotyczy notki kosztu po zapisie od dziś.
- podejrzany: src/shared/model/plan.ts:318 (durationSteps filtruje s.until > from) + src/renderer/features/templates/TemplatesPage.tsx:256/388 – „Szablony” pokazują wersję od daty zmian (domyślnie jutro), więc próg kończący się dziś odpada. Tak jest od 1.38.1 (T3027) – możliwe, że to zamierzone, a opis punktu jest nieścisły; do decyzji.

### UX1.4 (RD-pc24)
- Oś „Dziś” poszerza się o 11 px przy otwarciu panelu bloku i zwęża przy zamknięciu.
- kroki: „Dziś” z kilkoma blokami (okno 1280×900); zmierz szerokość osi (day-scroll); kliknij blok; zmierz znowu; Esc.
- oczekiwane: Oś nie zmienia szerokości – panel bloku tak szeroki jak panel boczny (D9).
- jest: Szerokość panelu ta sama (320 px), ale oś ma 751 px przy panelu „Dzień” i 762 px przy panelu bloku – prawy brzeg kafelków przesuwa się o 11 px.
- podejrzany: src/renderer/features/today/DayPanels.tsx:35 – SideFrame dodaje pl-[11px] (rowek na uchwyt ▶ panelu „Dzień”, D883/T4695), a panel bloku (BlockEditor) nie stoi w takiej ramie; prawdopodobnie regresja od 1.48.0.

### UX7.2 (RD-pc25)
- Strzałki okresu w „Tygodniu” i „3 dniach” gubią położenie osi – widok skacze na górę strony (cele, 05:00), zamiast zostać tam, gdzie był (T2005: „strzałki tygodni nie przewijają”).
- kroki: Tydzień (oś ustawiona na „teraz”, np. 11:00–23:00 widoczne) → kliknij „›” (albo „‹”); analogicznie „3 dni” → „›” dwa razy.
- oczekiwane: Po strzałce oś zostaje na tej samej godzinie (przewinięcie bez zmian).
- jest: Przewinięcie spada do 0 – na górze strony panel celów i oś od 05:00; w 3 dniach też 0 (było 703).
- podejrzany: src/renderer/features/week/WeekPage.tsx:258-276 (WeekBody: przy zmianie tygodnia `useWeekView` zwraca brak widoku → „week-loading” zastępuje siatkę i strona się skraca, przewinięcie spada do 0); DayGrid.tsx:282-312 ustawia oś tylko raz na otwarcie (ref `opened`), więc nic jej nie przywraca. W „3 dniach” (WeekPage.tsx:301-315, DayGrid z nowym kluczem) skutek ten sam.

### UX15.2 (RD-pc26)
- Ctrl K „twardy koniec” + Enter otwiera ustawienie „Powiadomienia Windows”, a nie pojęcie w „Jak to działa”
- kroki: Dziś → Ctrl+K → wpisz „twardy koniec” → Enter.
- oczekiwane: Okno „Jak to działa” otwarte na pojęciu „Twardy koniec projektów” (podświetlone).
- jest: Zaznaczona jest pierwsza pozycja „Powiadomienia Windows” (Ekrany i ustawienia); Enter otwiera Ustawienia → Powiadomienia i dźwięk.
- podejrzany: src/renderer/features/settings/settingsIndex.ts:59 – słowa kluczowe field-notices zawierają „twardy koniec projektów” (dodane w UX13, a6ac4b4a, dzień po UX15); src/shared/search.ts:36 – grupa „Ekrany i ustawienia” przed „Pojęcia”, trafienie po słowach kluczowych nie ustępuje trafieniu w nazwę pojęcia. E2E search klika trafienie zamiast Enter, więc tego nie łapie.

### SE5 (RD-pc27)
- Po zmianie typu dnia w trakcie dnia sesja pokazuje do końca bieżącej minuty załączniki z szablonu starego typu (zamiast nowego).
- kroki: Dzień zwykły z NY; załącznik w szablonie „Dzień zwykły” (NY) i w szablonie „Zjazd zdalny” (NY). Dzień już utworzony przez prowadzącego (≥3 min po starcie). „Zwykły” → „Zjazd zdalny” → „Zmień typ”, od razu kliknij NY i spójrz na „Załączniki”.
- oczekiwane: Od razu załącznik z szablonu „Zjazd zdalny”.
- jest: Do końca minuty zmiany: załącznik z „Dzień zwykły”; po przejściu do następnej minuty – poprawnie z „Zjazd zdalny”.
- podejrzany: src/renderer/features/today/TodayPage.tsx:209 (placeOfDay z model.state.dayType) – state.dayType to typ obowiązujący w danej minucie (src/shared/engine/day.ts:1087 → settingsAtMinute, day.ts:67 `s.at < k`), więc migawka zmiany liczy się od następnej minuty; przycisk typu (TodayPage.tsx:553) używa facts.snapshots.at(-1).

### SNT2.4 (RD-pc29)
- Po „Rozsuń” przesuwającym bloki ukrytego kalendarza linia w oknie nie mówi „(w tym M ukrytych)” (D428).
- kroki: 1. Ustawienia: dodaj kalendarz „Praca”, „Inne obowiązki” → „Praca”. 2. Dziś: bloki „Inne obowiązki” 10:00 i 11:00, „Nauka” 12:00. 3. Odznacz żeton „Praca”. 4. Przeciągnij „Nauka” na 10:00 – linia „Nakłada się na 1 blok · Rozsuń”. 5. Kliknij „Rozsuń”.
- oczekiwane: Linia w oknie „Przesunięto 2 bloki (w tym 2 ukrytych) · Cofnij” (pasek pulpitu bez dopisku).
- jest: Linia w oknie „Przesunięto 2 bloki · Cofnij” – bez liczby ukrytych (bloki przesunięte poprawnie); wcześniejsza linia „Nakłada się na 1 blok” też nie mówi, że blok jest ukryty.
- podejrzany: src/renderer/features/today/groupActions.ts:257 (spreadDays: text: pushedText(sum(...)) bez hiddenBlocksAmong – por. TodayPage.tsx:614, dayActions.ts:194)

### TEL-8.6 (RD-tel02)
- Rozmiar tekstu 130 %: w „Sprawy” → „Osoby” przycisk „Dodaj” ucięty prawą krawędzią ekranu (strona przewija się 2 px w bok).
- kroki: Telefon: Więcej → Telefon i synchronizacja → Rozmiar tekstu 130 %; Sprawy; przewiń do sekcji „Osoby”.
- oczekiwane: Pole i przycisk „Dodaj” mieszczą się w ekranie, nic nie jest ucięte, brak przewijania w bok.
- jest: Pole ma stałe 220 px (218 px po ściśnięciu), przycisk „Dodaj” ściśnięty do 32 px przy napisie 46 px – „Dodaj” ucięte krawędzią ekranu i wychodzi poza ramkę sekcji; page-requests ma scrollWidth 302 przy 300.
- podejrzany: src/renderer/features/cases/CasesPage.tsx:971 – input „people-new” ze stałym w-[220px] w wierszu flex bez zawijania (przy szerokości układu 300 px brak miejsca na przycisk).

### TEL-16.5 (RD-tel03)
- „Tydzień · 3 dni” na telefonie: nagłówek dnia ma trzy linie zamiast dwóch – znaczek typu dnia („Zwykły”) spada do osobnej linii.
- kroki: Telefon 390 px (iPhone 13), „Gęsta”: Tydzień → 3 dni; spójrz na nagłówek dzisiejszego dnia (ma „granica w toku”) albo niedzieli („wolne”).
- oczekiwane: Dwie linie: data z „dziś” i typem dnia, pod spodem jedna linia stanu (D980).
- jest: Trzy linie: „pn 21.12” (pigułka), „dziś Zwykły”, „granica w toku”; wysokość 65 px (≤ 80 px), druk 12 px – w porządku.
- podejrzany: src/renderer/features/week/DayGrid.tsx:977-1000 – pierwsza linia flex-wrap: przy kolumnie 102 px pigułka daty (6a, TODAY_PILL) + „dziś” + znaczek typu nie mieszczą się, znaczek zawija do nowej linii (zamierzone wg komentarza).

### TEL-19.1 (RD-tel03)
- Puste „Statystyki” na telefonie nadal mówią słowami silnika: notka „dni zamrożone: 0… zamraża dzień po oknie korekty” nad prostym tekstem pustego stanu.
- kroki: Telefon, czysty folder (albo okres bez policzonych dni): „Więcej” → „Statystyki”.
- oczekiwane: Puste „Statystyki” słowami interfejsu, bez „zamrożony” i „okno korekty” (D1001).
- jest: Pusty stan (stats-too-little) jest prosty, ale notka stats-days nad nim: „dni zamrożone: 0. Liczą się tylko dni zamrożone – potwierdzone dane, bez dnia dzisiejszego. Aplikacja zamraża dzień po oknie korekty: 24 h od otwarcia następnego dnia, najpóźniej 72 h po końcu dnia.”
- podejrzany: src/renderer/features/stats/StatsPage.tsx:164 – <Note testId="stats-days">{statsNote(result)}</Note> bez wariantu telefonu (statsView.ts:126, 134); test phone-empty-states.test.ts sprawdza tylko tooLittle().

### TEL-20.3 (RD-tel03)
- Wyłączony „Dodaj” w arkuszach telefonu wygląda jak włączony: tylko krycie 0,91 (`--disabled-action`), kolory bez zmian; „Dodaj” szkicu bloku z pustą nazwą nie jest wyłączony wcale.
- kroki: Dolne menu „+” (Do Skrzynki) z pustym polem; porównaj z wpisanym tekstem. Także „+ Blok” z pustą nazwą.
- oczekiwane: Wyłączony „Dodaj” czytelny, ale wyraźnie słabszy niż włączony.
- jest: Tło rgb(227,239,231), tekst rgb(30,42,34) w obu stanach, krycie 0,91 vs 1; szkic bloku – disabled tylko w trakcie zapisu.
- podejrzany: src/renderer/widget/QuickApp.tsx:189 i src/renderer/features/plan/BlockEditor.tsx:290 (`disabled:opacity-(--disabled-action)`), src/renderer/styles/index.css:134; T5872 sam podaje 1,24 : 1 do aktywnego i „klasę zdjąć w G3” – niezrobione.
