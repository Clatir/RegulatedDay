# Odbiór na Windows

Punkty do sprawdzenia na Twoim komputerze. Plik ma dwie części:

- **Do odebrania** (na górze) – krótka lista punktów, które czekają na odbiór, w kolejności, która oszczędza czas.
- **Wszystkie punkty** (na dole) – pełny opis każdego nieodebranego punktu według etapu i numeru; przy nagłówku
  wersja, z którą punkt przyszedł. Odebrany punkt dostaje `[x]` i datę, a z listy na górze znika; jego opis przechodzi
  przy zamknięciu najbliższego etapu do `docs/archiwum/odbior-odebrane.md` (ten sam numer, T536). Gdy przy nowszej
  wersji coś z odebranych punktów się zepsuje, zgłoś to jako regresję (numer punktu).

Każdy punkt ma trzy części:

- **Jak sprawdzić** – co zrobić, krok po kroku.
- **Oczekiwany efekt** – co ma się stać. Punkt jest odebrany, gdy widzisz dokładnie to.
- **Nie przechodzi, gdy** – przykłady błędów, przy których punktu nie odbierasz. To przykłady, nie pełna lista: każde
  inne zachowanie niż w „Oczekiwanym efekcie” też blokuje odbiór. Różnica tylko w wyglądzie albo tekście (kolor, odstęp,
  literówka) nie blokuje – zapisz ją jako uwagę.

**Jak zgłosić:** numer punktu (np. „E4b.3”), co zrobiłeś, co zobaczyłeś i o której (po godzinie znajdę to w logu).
Logi: Ustawienia → „Otwórz logi” (`main.log`). Zrzut ekranu pomaga przy pasku i ikonie.

---

## Do odebrania

**Co naprawdę musisz sprawdzić.** Przy każdym punkcie linia „Automatycznie” albo „Tylko Ty” mówi, co już sprawdzają
testy (wiele z nich w CI na prawdziwym Windows), a czego nie widzą – Twojego pulpitu, powiadomień, OneDrive i sprzętu.
- **Tylko Ty** (testy tego nie widzą): E0.15, E3.9, E3.10, E4a.5, E4a.11, E4b.10, E4b.12 (po poprawce), E6a.3, E6b.2, E8c.3 (noc przy zablokowanym ekranie), E8g.4 (pulsowanie paska pulpitu), E8h.1 (dwa komputery), E8h.3 (OneDrive, bateria), E8i.2 (niedostępny folder), E8m.1 (pasek pulpitu nad Eksploratorem i Edge), E11.1 (Twój PDF z uczelni), L2.4 (Win+Alt+N i okienko na wierzchu), L2.6 (dwa komputery i stare prośby po aktualizacji), SNT5.4 (pasek pulpitu z krokiem i ptaszkiem), SNT5.5 (dwa komputery – odhaczenia z obu), SNT5.6 (plik albo link przeciągnięty na okno), SNT4b.3, SNT1.7, SNT2.6 (dwa komputery), EN3 (czy odcienie paska są dla Ciebie czytelne), SE4 (dwa komputery).
- **Szybki rzut oka** (logikę sprawdzają testy): wszystkie pozostałe – wystarczy, że zobaczysz efekt raz przy zwykłej
  pracy. Gdy coś wygląda inaczej niż „Oczekiwany efekt”, zgłoś to tak samo.
- **W maszynie wirtualnej** (opcjonalnie): 68 z tych punktów może sprawdzić Cowork na świeżej instalacji, bez Twoich
  danych – `docs/odbior-vm.md`. Jego raport to nie odbiór: `[x]` po Twojej akceptacji.
- **Odbiór maszynowy (22.12.2026, T6267):** wszystkie 763 punkty sprawdzone skryptami. 563 „przechodzi” i „zastąpione”
  odebrane zbiorczo za Twoją zgodą (D1093) – opisy w `docs/archiwum/odbior-odebrane.md`. Zostały tu: punkty „częściowo”,
  „tylko Windows” i „nie do sprawdzenia” (co dokładnie sprawdzić – `docs/odbior-maszynowy/raport.md`, sekcja „Zostaje
  dla Ciebie”), 22 błędy z odbioru (poprawione w 1.70.0 albo wyjaśnione – `docs/odbior-maszynowy/bledy.md`) i punkty 1.70.0.

**Kolejność, która oszczędza czas:**

1. Raz, na start: E7b.1 (albo E7a.1 / E6b.1 / E6a.1 / E5.1, jeśli nowsza wersja jeszcze nie przyszła); następnego dnia
   po 12:00 E6b.2.
   - [ ] E6b.1 Aktualizacja do 0.7.0
   - [ ] E6a.1 Aktualizacja do 0.6.0
   - [ ] E5.1 Aktualizacja do 0.5.0
   - [ ] E6b.2 Kopia dzienna z procesu w tle
2. Zwykły dzień pracy:
   - [ ] 1.42.0-EN.3 Dzień aktualizacji: kafelki i pasy zgodne, dni minione bez zmian (1.42.0)
   - [ ] 1.43.0-BU.4 Twój dawny próg przeliczony ×3 na cztery pule (1.43.0)
   - [ ] 1.43.0-BU.5 „Odcinam się” – szary kreskowany pas na osi i pasach energii (1.43.0)
   - [ ] 1.43.0-PA.1 „Pauza” / „Wznów” w panelu bloku i w menu kafelka (1.43.0)
   - [ ] 1.43.0-OD.1 Dwa komputery z OneDrive: „Usuń” z menu kafelka / Delete – widok „Dziś” od razu (1.43.0)
   - [ ] 1.45.0-KK.5 „Przerwij – szkic zostaje” i „Wznów konfigurator”, także na drugim komputerze (1.45.0)
   - [ ] 1.46.0-NS.3 Znak „faktycznie” z check-inów na osiach (1.46.0)
   - [ ] 1.47.0-PR.2 Ostrzeżenie „nakłada się na stały” przy wejściu na blok, który zostaje (1.47.0)
   - [ ] 1.52.0-ZD.5 Pasek: „Jak poszło: <nazwa>?” po końcu bloku (1.52.0)
   - [ ] 1.52.0-ZD.7 Telefon: rytuał i „Jak poszło?” w panelu bloku (1.52.0)
   - [ ] 1.55.0-OS.3 Blok obok jedzie z blokiem; przeciągnięty wychodzi z grupy (1.55.0) – czeka na pytanie 11
   - [ ] 1.55.0-OS.4 Blok obok zaczyna się sam o swojej godzinie, „Cofnij” w pasku (1.55.0)
   - [ ] 1.55.0-OS.6 Pełna grupa i dwa komputery (1.55.0)
   - [ ] 1.58.0-PD.1 Pasek: podpowiedź w linii po najechaniu na „↗ × ⠿ ⋯” (1.58.0)
   - [ ] 1.58.0-PD.6 Okienko „Do Skrzynki”: podpowiedź słów, „✓ W Skrzynce”, pisanie po Enter nic nie zapisuje (1.58.0)
   - [ ] 1.61.0-DW.3 Klawiatura na osi „Dziś”: Tab, ↑ / ↓, Enter (1.61.0)
   - [ ] 1.63.0-WY.6 Pasek pulpitu, panel ikony i „Do Skrzynki” w 6a; ostrzeżenia 15 · 5 · 0 min (1.63.0)
   - [ ] 1.65.0-TEL.1 Telefon: zmiana z komputera widoczna do ~10 s; po powrocie „Sprawdzam zmiany…” (1.65.0)
   - [ ] 1.66.0-RD.4 Pasek pulpitu i panel ikony: „Jak minął dzień?” zamyka dzień, „Dzień zamknięty · … · Cofnij” – Tylko Ty (1.66.0)
   - [ ] 1.67.0-MK.2 Pasek pulpitu i panel ikony: „Jak się czujesz? · jak zwykle · pytania ▸” bez otwierania okna – Tylko Ty (1.67.0)
   - [ ] 1.67.0-MK.4 Pasek: sygnały na górze „⋯”, „Ocena puli ▸” – Tylko Ty (pasek przy dolnej krawędzi, 125 %) (1.67.0)
   - [ ] 1.67.0-MK.5 „Jak poszło?” tylko o kategorie, które się uczą (1.67.0)
   - [ ] 1.67.0-MK.6 „Mniej pytań”: bez „Jak poszło?”, „Przerwa?”, „Po rozmowach…”; „Dalej?” raz (1.67.0)
   - [ ] 1.67.0-MK.7 Hurtem: „Zatwierdź wszystkie (N)” w przeglądzie kalibracji, „Wszystkie jak zapisano (N)”, „Wszystkie odbyły się wg planu (N)” (1.67.0)
   - [ ] 1.76.0-TY.1 Lista „Co poprawić” na Twoim tygodniu – Tylko Ty (1.76.0)
   - [ ] 1.76.0-TY.2 „Przyjmij zaznaczone”, „Nie teraz” i „Zatwierdź” (1.76.0)
   - [ ] 1.76.0-TY.3 Ta sama długość w liście, panelu bloku i przeglądzie kalibracji – Tylko Ty (1.76.0)
   - [ ] 1.76.0-NU.1 „Czego nie używasz?” w ustawieniach – Tylko Ty (1.76.0)
   - [ ] 1.76.0-NU.2 Schowane „Rutyny” i blok z rutyny – Tylko Ty (1.76.0)
   - [ ] 1.76.0-NU.3 Schowane cele, „Strona B” i „Ocena puli” (1.76.0)
   - [ ] 1.76.0-KO.1 Dwa urządzenia: ta sama i różna odpowiedź – Tylko Ty (1.76.0)
   - [ ] 1.76.0-TEL.1 Telefon: „Co poprawić” i lista funkcji – Tylko Ty (1.76.0)
   - [ ] 1.75.0-TE.1 Arkusz „Teraz” w dwóch dotknięciach – Tylko Ty (1.75.0)
   - [ ] 1.75.0-TE.2 Arkusz „Teraz”: kroki, zamykanie i pole „Do Skrzynki” – Tylko Ty (1.75.0)
   - [ ] 1.75.0-TE.3 „Odcinam się” i „Kroki ▸” z arkuszem „Teraz” (1.75.0)
   - [ ] 1.75.0-DO.1 Arkusz „Dodaj”: przyciski i dalsze pisanie – Tylko Ty (1.75.0)
   - [ ] 1.75.0-DO.2 „Na oś · HH:MM” z telefonu – Tylko Ty (1.75.0)
   - [ ] 1.75.0-DO.3 „Prośba teraz” i „+ Blok” z pustego arkusza – Tylko Ty (1.75.0)
   - [ ] 1.75.0-SK.1 Skrót „Do Skrzynki”: ułożenie i Siri – Tylko Ty (1.75.0)
   - [ ] 1.75.0-SK.2 Skrót z godziną po zmianie dnia na komputerze – Tylko Ty (1.75.0)
   - [ ] 1.75.0-LO.1 Logowanie do OneDrive po tej wersji – Tylko Ty (1.75.0)
   - [ ] 1.75.0-KP.1 Komputer bez zmian (1.75.0)
   - [ ] 1.74.0-NB.1 Podpowiedzi nowego bloku na Twojej historii – Tylko Ty (1.74.0)
   - [ ] 1.74.0-NB.2 Podpowiedzi w „Tygodniu” i „Szablonach” (1.74.0)
   - [ ] 1.74.0-SW.1 Podpowiedź podkategorii i czasu nowej sprawy – Tylko Ty (1.74.0)
   - [ ] 1.74.0-PS.1 Prośba z okienka „Do Skrzynki” – Tylko Ty (1.74.0)
   - [ ] 1.74.0-PS.2 „+ Prośba do kolejki” z paska pulpitu – Tylko Ty (1.74.0)
   - [ ] 1.74.0-MS.1 Jedno menu sprawy z datami (1.74.0)
   - [ ] 1.74.0-CK.1 Ustawienia zmieniane z Ctrl K – Tylko Ty (1.74.0)
   - [ ] 1.74.0-TEL.1 Telefon: podpowiedzi i prośby dotykiem – Tylko Ty (1.74.0)
   - [ ] 1.74.0-TEL.2 Telefon: menu sprawy – Tylko Ty (1.74.0)
   - [ ] 1.73.0-PR.1 Uchwyty minionego bloku na osi – Tylko Ty (1.73.0)
   - [ ] 1.73.0-PR.2 Luka „co tu było?” i czy pytanie jest dość ciche – Tylko Ty (1.73.0)
   - [ ] 1.73.0-PR.3 Blok dopisany wstecz i „Usuń” (1.73.0)
   - [ ] 1.73.0-PR.4 Minione godziny w „Tygodniu” i „3 dniach” (1.73.0)
   - [ ] 1.73.0-SP.1 „Nachodzi na „X” · Przesuń resztę o N min” na paskach – Tylko Ty (1.73.0)
   - [ ] 1.73.0-SP.2 Skróty paska w innym programie – Tylko Ty (1.73.0)
   - [ ] 1.73.0-RE.1 Shift + przeciągnięcie i „Resztę też o…” – Tylko Ty (1.73.0)
   - [ ] 1.73.0-MD.1 Menu dnia w każdym widoku i „Skopiuj na jutro” – Tylko Ty (1.73.0)
   - [ ] 1.73.0-SZ.1 Godzina, nowy blok i odwołanie na stałe w szablonie – Tylko Ty (1.73.0)
   - [ ] 1.73.0-SZ.2 Seria, sesja, wykład i zajęcia zjazdu mówią, gdzie zmienić je na stałe – Tylko Ty (1.73.0)
   - [ ] 1.73.0-TEL.1 Telefon: uchwyty palcem i luka – Tylko Ty (1.73.0)
   - [ ] 1.73.0-TEL.2 Telefon: „Nachodzi na…”, „Resztę też o…”, menu dnia i zapis na stałe – Tylko Ty (1.73.0)
   - [ ] 1.72.0-PL.1 Plan poranny: jedna lista, jedno „Zatwierdź” i jedno „Cofnij” – Tylko Ty (1.72.0)
   - [ ] 1.72.0-PL.2 Niezamknięte dni i blok z wczoraj w tej samej liście (1.72.0)
   - [ ] 1.72.0-PL.3 Pytania check-inu, „Strona B” i cele rozwijane w miejscu – Tylko Ty (1.72.0)
   - [ ] 1.72.0-PA.1 „Zatwierdź” planu porannego z paska pulpitu, panelu ikony i paska okna – Tylko Ty (1.72.0)
   - [ ] 1.72.0-CH.1 „Check-in „jak zwykle” przyjmuje się sam” (1.72.0)
   - [ ] 1.72.0-WS.1 „Wstałem teraz” – w oknie, w „⋯” paska i w Ctrl K – Tylko Ty (1.72.0)
   - [ ] 1.72.0-WS.2 Karta „Wstałeś później?” w jednym kroku (1.72.0)
   - [ ] 1.72.0-JU.1 Rytuał: linia jutra z typem i pobudką – Tylko Ty (1.72.0)
   - [ ] 1.72.0-TEL.1 Telefon: lista poranka i „Zatwierdź” przyklejone nad dolnym menu – Tylko Ty (1.72.0)
   - [ ] 1.72.0-TEL.2 Telefon: „Zatwierdź” pod zwiniętą linią „Teraz”, „Wstałem teraz” i jutro w rytuale – Tylko Ty (1.72.0)
   - [ ] 1.71.0-PA.1 Pasek pulpitu: „Przedłuż +15” od razu, linia „Przedłużono do … · +15 · +30 · Cofnij” – Tylko Ty (1.71.0)
   - [ ] 1.71.0-PA.2 „Skończyłem” przy bloku zadania odhacza zadanie – z paska, panelu bloku, menu kafelka i Ctrl K (1.71.0)
   - [ ] 1.71.0-PA.3 „Przerwa?” milczy przed zaplanowaną regeneracją; „Mniej pytań” od razu po sygnale (1.71.0)
   - [ ] 1.71.0-DN.1 Jedna linia dnia: „Jak minął dzień? · lżej · jak zwykle · ciężej · N według planu ▸ · jeszcze pracuję ▸” – Tylko Ty (1.71.0)
   - [ ] 1.71.0-DN.2 Rytuał: „Zamknij dzień · N według planu” i „Zamknij bez nich” (1.71.0)
   - [ ] 1.71.0-DN.3 „Niezrobione z „Dziś”: N · Wszystkie jutro (N) · Pokaż ▸” (1.71.0)
   - [ ] 1.71.0-ME.1 Menu bloku: „Na jutro” i „Powtarzaj” (1.71.0)
   - [ ] 1.71.0-ME.2 „Szablony”: Ctrl+C i Ctrl+V (1.71.0)
   - [ ] 1.71.0-ME.3 Dzień po zjeździe: „Zmień na regeneracyjny · Zostaw” – Tylko Ty (1.71.0)
   - [ ] 1.71.0-US.1 „Co nowego”: jedna linia, która czeka na „×”, i sekcja w Ustawieniach – Tylko Ty (1.71.0)
   - [ ] 1.71.0-US.2 „Skopiuj podkategorię” i „Skopiuj wykład” (1.71.0)
   - [ ] 1.71.0-TEL.1 Telefon: odpowiedzi od razu pod zwiniętą linią „Teraz”, po jednym pytaniu, z „Cofnij” – Tylko Ty (1.71.0)
   - [ ] 1.71.0-TEL.2 Telefon: stopka bloku „Na jutro · Inny dzień…”, „Co nowego” w Ustawieniach (1.71.0)
   - [ ] 1.70.0-PK.1 Panel ikony zalicza „Dalej?” jako zobaczone przy otwarciu (także z powiadomienia) – Tylko Ty (1.70.0)
   - [ ] 1.70.0-DZ.1 Noc zmiany czasu (27.03.2027): 2:30 odrzucona z komunikatem w każdym polu godziny (1.70.0)
   - [ ] 1.70.0-DZ.2 „Cofnij”: reszta zaparkowanego przeniesiona na jutro – oba dni; kopia dnia zostawia dzień zmieniony po kopii (D1089) (1.70.0)
   - [ ] 1.70.0-DZ.3 „· pauza” na kaflu zapauzowanego bloku, „↻ <nazwa>” w pytaniach o serię (D1088, D1092) (1.70.0)
   - [ ] 1.70.0-EK.1 „Rytuał” z paska pulpitu przy otwartym „Kalendarzu”: karta u góry, kółko przewija normalnie (1.70.0)
   - [ ] 1.70.0-EK.2 Szerokie okno: panel bloku nie przesuwa kafelków; zmiana typu dnia od razu w „Załącznikach” i „Tygodniu” (1.70.0)
   - [ ] 1.70.0-TEL.1 Telefon: aktualizacja do 1.70.0 przez AltStore – Tylko Ty (1.70.0)
   - [ ] 1.70.0-TEL.2 Telefon: brak sieci ≤ ~60 s, „Wyloguj” ~15 s, zmiany wychodzą przy przejściu w tło – Tylko Ty (1.70.0)
   - [ ] 1.70.0-TEL.3 Telefon: 130 % – „Dodaj” w „Osobach” cały; puste „Statystyki” bez notki (1.70.0)
   - [ ] 1.64.0-ZP.1 Zaparkuj: lista „Zaparkowane” przy osi, „Zacznij” / „Przenieś na…” / „Odwołaj” / przeciągnięcie (1.64.0)
   - [ ] 1.64.0-ZP.5 Rytuał: „<nazwa> zaparkowany · reszta …”, Jutro / Inny dzień / Nie będzie, „Jutro – przeszedł na dziś” (1.64.0)
   - [ ] 1.64.0-ZP.7 Pasek pulpitu: przycisk „Zaparkuj”; zadanie „Zadanie zrobione?” idzie za resztą bloku (1.64.0)
   - [ ] 1.64.0-ZP.8 Telefon: zaparkowane w zwiniętym „Dzień” (1.64.0)
   - [ ] 1.64.0-SS.6 Zapowiedź „zacznie się sam o … · Nie zaczynaj” na pasku i kaflu, z „Cofnij” (1.64.0)
   - [ ] 1.64.0-SS.7 „Jednym ciągiem”: samoczynny koniec bloku poza komputerem otwiera ciąg – do potwierdzenia (D1056) (1.64.0)
   - [ ] 1.64.0-SS.10 Telefon: „Nie zaczynaj” i ustawienia „sam” w oknach bloków (1.64.0)
   - [ ] 1.53.0-DJ.4 Pasek: wyróżniona odpowiedź, znika po 10 min (1.53.0)
   - [ ] 1.53.0-DJ.5 Panel bloku i telefon: „domyślnie” (1.53.0)
   - [ ] 1.39.0-A.2 Pasek przy 100 %: „Dalej: <nazwa>” i „Skończyłem: <nazwa>” w dwóch liniach (1.39.0)
   - [ ] 1.38.1-A.10 „Zapisz długość na stałe w szablonie” (1.38.1)
   - [ ] 1.38.1-B.13 Dzień sprzed 1.38.1 z blokiem w tle (1.38.1)
   - [ ] E4a.6 „Dalej?” bez odpowiedzi
   - [ ] E4a.7 Koniec bloku po bezczynności
   - [ ] E4a.8 Posiłek z dala od komputera
   - [ ] E4a.9 Nieobecność w bloku pracy
   - [ ] E4b.15 Kolory „cieplejsze” w pasku, ikonie i panelu
   - [ ] E7c.2 Nagłówek „Dziś” i „+3 ♪”
   - [ ] E7d.2 Przegląd kalibracji – rano i w Ustawieniach (przy okazji)
   - [ ] E8b.2 Aktualizacja do 0.17.0 – kopia i identyfikator
   - [ ] E8c.2 Kliknięcie powiadomienia „za 5 min” i Alt+F4 w panelu
   - [ ] E8e.1 Komunikat rezerwy w pasku (gdy pula zejdzie do rezerwy)
   - [ ] E8f.1 Odpowiedź „Posiłek” na pytanie o nieobecność
   - [ ] E8g.4 Święta Wielkiej Brytanii w kalendarzu i pulsowanie paska
   - [ ] E8h.1 Dźwięk na jednym komputerze (dwa komputery)
   - [ ] E8h.3 Ciche linie: OneDrive, zegar, „Brak zmian z …”, bateria (laptop)
   - [ ] E8i.1 Ostrzeżenie o kopii zapasowej (gdy się zdarzy)
   - [ ] E8i.2 Niedostępny folder: „N zmian zapisze się” (folder testowy)
   - [ ] E8j.1 Usunięcie rekordu zmienionego na innym komputerze (dwa komputery)
   - [ ] E8j.2 Powiadomienie odrzucone przez Windows wraca raz
   - [ ] E8l.4 „Wstałeś później?” czeka na odpowiedź (od 1.22.0 – po przesunięciu rutyny, 1.22-B.4)
   - [ ] E8m.1 Pasek pulpitu nigdy nad oknami innych programów
   - [ ] E8m.2 „Uruchamiaj z Windows” pokazuje stan i da się wyłączyć
   - [ ] E8n.2 Linia twardego końca projektów w pasku (gdy się zdarzy)
   - [ ] E11.1 Import zjazdów z Twojego PDF (przed 21.11)
   - [ ] J3b.3 Dzisiaj w zakresie, wymiana i dni minione
   - [ ] J4.1 Luka po wcześniejszym końcu – „Przesuń resztę wcześniej” i „Cofnij”
   - [ ] J5.1 „Ułóż pod energię” w „Przestaw plan” i „Cofnij” w pasku
   - [ ] SNT6.3 Polecenia, ostatnio wybrane i gdzie Ctrl K nie działa
   - [ ] SNT3.2 Stara notatka otwiera się i zapisuje bez zmian
   - [ ] SNT3.3 Link, „Powiększ” i limit 10 000 znaków (Tylko Ty – przeglądarka, drugi komputer)
   - [ ] HKU1.5 Podpis wydarzenia na pasku pulpitu (Tylko Ty – pasek na pulpicie)
   - [ ] L2.4 Win+Alt+N: okienko „Do skrzynki” na wierzchu tylko na skrót; skrót w Ustawieniach (Tylko Ty – pulpit)
   - [ ] L2.6 Dwa komputery – jedno pytanie „Zadanie zrobione?”; stare prośby po aktualizacji (Tylko Ty – OneDrive, Twoje dane)
   - [ ] SNT4.1 Plik z Eksploratora na panel bloku i kafelek osi (Tylko Ty – Eksplorator)
   - [ ] SNT4.2 Linki – „Dodaj link”, Ctrl V, przeciągnięcie z przeglądarki, tytuł ze strony (Tylko Ty – przeglądarka, sieć)
   - [ ] SNT4.3 Otwieranie – plik, program w folderze, „Otwórz wszystko”
   - [ ] SNT4.5 Załącznik na drugim komputerze (Tylko Ty – OneDrive)
   - [ ] SNT5.4 Pasek pulpitu: „☐ krok · krok 1/4” z ptaszkiem, „Wszystkie kroki ✓” (Tylko Ty – pasek na pulpicie)
   - [ ] SNT5.5 Dwa komputery – odhaczenia z obu zostają (Tylko Ty – OneDrive)
   - [ ] SNT5.6 Plik albo link przeciągnięty na okno aplikacji nic nie psuje (Tylko Ty – pulpit)
   - [ ] SNT4b.3 Usunięcie z konfliktem nie gubi załączników (Tylko Ty – OneDrive)
   - [ ] SNT1.6 Miesiąc – paski, „+N” i kropka obciążenia
   - [ ] SNT1.7 Przeniesienie przy zmianie z drugiego komputera (Tylko Ty – OneDrive)
   - [ ] SNT1.9 Nazwa bloku – pole „Nazwa” (panel i okienko „Tygodnia”, Enter dodaje), kafelek z kategorią przy godzinach, szablon i seria, zjazdy i zadania w „Tygodniu” (1.19.0)
   - [ ] U7 Szkic na osi „Dziś” przed zapisem (1.20.0)
   - [ ] U8 Bez „Oznaczenia” i drugiej zmiany – wieczorny blok liczy się według kategorii (1.20.0)
   - [ ] 1.22-B.4 „Wstałeś później?” po przesunięciu rutyny (1.22.0) – rano, zanim odhaczysz kroki rutyny
   - [ ] KR3 Ukończony blok na osi „Dziś” z ✓ (1.22.0)
   - [ ] EN3 Czy trzy odcienie paska są czytelne (1.24.0) (Tylko Ty – ocena)
   - [ ] KK3 Zmiana kosztu trwającego bloku liczy się od chwili zmiany (1.24.0)
   - [ ] KT6 Drugi komputer ze starszą wersją (1.24) proponuje instalację nowej; jego dane się nie psują (1.25.0) (Tylko Ty – dwa komputery)
   - [ ] ED1 ✎ obok „Podkategoria”, „Wariant” i „Rutyna” w „Dziś”, nowym bloku, „Szablonach” i serii (1.25.0)
   - [ ] ED3 Koszt przy „Od kiedy: jutro” i „Zapisz” – kafelek od razu nowy; zaczęty blok zostaje po starym koszcie (1.25.0)
   - [ ] ED4 ✎ przy wariancie i rutynie – zmiany w „Kategoriach” i „Rutynach”; nieudany zapis mówi dlaczego (1.25.0)
   - [ ] KS6 Dwa komputery 1.24 i 1.25: folder z rutyną z kosztem bez błędu, koszt zostaje (1.25.0) (Tylko Ty – dwa komputery)
   - [ ] RE5 Drugi komputer z 1.24 po zmianie kosztu rutyny proponuje instalację (1.25.0) (Tylko Ty – dwa komputery)
   - [ ] SE5 Załączniki wpisu sesji w „Dziś”, po zmianie typu i przy „Usuń z szablonu” (1.26.0)
   - [ ] SE11 Usunięcie „Zjazd zdalny”: dni zjazdu bez sesji, także na drugim komputerze (1.26.0)
   - [ ] SE4 Dwa komputery: drugi od razu ma sesje bez podwójnych; 1.25 pokazuje je jako stałe bloki (1.26.0) (Tylko Ty – dwa komputery)
   - [ ] ZG8 Del na zaznaczeniu ≥ 2 – jedno pytanie „Usunąć N …?” (1.28.0)
   - [ ] SZ2 Okno dni: Ctrl/Shift w miesiącu, daty DD-MM-RRRR i osiem cyfr (1.29.0)
   - [ ] SZ8 Dzień zamknięty – punkty przeliczone; „Cofnij” z blokiem zmienionym od tego czasu (1.29.0)
   - [ ] SZ9 Folder niedostępny – zaliczenia dopisują się po zapisie; „Cofnij” czekającej zmiany (1.29.0)
   - [ ] JC1 „Bloki poza komputerem jednym ciągiem”: posiłek i spacer według planu, bez pytania po powrocie (1.30.0)
   - [ ] JC2 Jednym ciągiem: powrót w trakcie bloku – koniec przy powrocie z krótkim pytaniem (1.30.0)
   - [ ] JC3 Jednym ciągiem: „Cofnij” końca według planu cofa też kolejny blok (1.30.0)
   - [ ] PX1 Panel ikony: „×” zamyka panel, aplikacja zostaje w zasobniku (1.31.0)
   - [ ] PX2 Panel ikony: „×” z Shift zamyka aplikację (1.31.0)
   - [ ] PX4 Pasek pulpitu: „×” chowa pasek, „Pasek pulpitu” w menu ikony go przywraca (1.32.0; od 1.34.0 – UX11.4)
   - [ ] PX5 Pasek pulpitu: „×” z Shift zamyka aplikację (1.32.0)
   - [ ] PX6 Dwuklik ikony i panelu otwiera okno główne (1.32.0)
   - [ ] PX7 Dwuklik paska pulpitu otwiera okno główne (1.33.0)
   - [ ] PX8 Pasek schowany „×” wraca po minimalizacji i zamknięciu okna głównego, przełącznik w Ustawieniach (1.33.0)
   - [ ] UX1.4 Jedna szerokość paneli, słowa w oknie usuwania, „Zgadza się” (1.34.0)
   - [ ] UX7.1 Oś „Dziś” po otwarciu – „teraz” widać bez przewijania (1.34.0)
   - [ ] UX7.2 Inny dzień i „3 dni” – oś od godziny przed pobudką (1.34.0)
   - [ ] UX16.2 Historia i Pokój – jeden zapis daty i godziny (1.34.0)
   - [ ] UX10.1 „↗” na pasku pulpitu otwiera okno główne jednym kliknięciem (1.34.0)
   - [ ] UX10.4 „+ Skrzynka” na pasku pulpitu – okienko „Do skrzynki” (1.34.0)
   - [ ] UX14.6 Wycofanie na dwóch komputerach (1.34.0)
   - [ ] UX11.3 Wybór miejsca paska pokazuje schowany (1.34.0)
   - [ ] UX11.4 Menu ikony – „Pasek pulpitu” z ptaszkiem zawsze (1.34.0)
   - [ ] UX18.4 Dymek błędu do zamknięcia „×” (1.34.0)
   - [ ] UX15.2 Okno „Jak to działa” z Ctrl K i „?” (1.34.0)
   - [ ] UX15.5 Pokój i lista „Pierwszy dzień” (1.34.0)
   - [ ] UX13.3 Przypomnienie planu porannego (1.34.0)
   - [ ] UX13.4 Przypomnienie rytuału (1.34.0)
   - [ ] UX13.5 Wyłączanie przypomnień (1.34.0)
   - [ ] UX12.1 Wiersz bloku pracy w jednym wierszu (1.34.0)
   - [ ] UX12.5 Podpowiedź „×” i uchwyt ⠿ (1.34.0)
   - [ ] N17.9 Blok zaczęty bez planu albo skończony (1.38.0)
   - [ ] N1.6 „Przedłuż” za granicą tuż przed 0:00 (1.38.0)
   - [ ] N1.7 Pasek pod oknami przy linii (D229) (1.38.0)
   - [ ] N1.8 Drugi komputer (1.38.0)
   - [ ] N1.10 Prowadzący zajęty / uśpiony (1.38.0)
   - [ ] N12.1 „Koszt ▸” z paska pulpitu (1.38.0)
   - [ ] N8.1 Kółko myszy nad kosztem (1.38.0)
   - [ ] N19.1 Energia na żywo (1.38.0)
   - [ ] I3 Szybki zapis „+” – „Dodano do Skrzynki: …”, także skrótem globalnym (1.21.0)
   - [ ] 1.22-B.2 Posiłek zaczyna się sam, gdy odejdziesz od komputera (1.22.0)
   - [ ] 1.22-B.3 Dojazd sam, koniec o planowanym końcu (1.22.0) – w dzień z dojazdem
   - [ ] SNT2.4 Ukrycie tylko w widoku – energia, pasek pulpitu i powiadomienia bez zmian
   - [ ] SNT2.6 Dwa komputery – kalendarze na obu, starsza wersja nie gubi (Tylko Ty – OneDrive)
3. Dzień z sesją:
   - [ ] E4a.5 Sesja i nieusypianie komputera
   - [ ] E8j.3 Logowanie w czasie sesji: komputer nie zasypia
4. Wieczór:
   - [ ] E4b.10 Dźwięk
   - [ ] 1.52.1-DK.4 Czerwony dymek gdziekolwiek – wiersz „okno: czerwony dymek” w `main.log` (1.52.1)
   - [ ] E6a.2 Czas po bloku pracy, który skończył się sam
   - [ ] E6a.3 Czas po projekcie, który skończył się sam – powiadomienie o twardym końcu
5. Ustawienia i próba:
   - [ ] E6d.1 Eksport CSV
   - [ ] E4b.12 Pasek przeciągnięty za uchwyt – w 1.26.1 (T1500; 27.10 i 15.11 nie przeszedł)
6. Laptop i noc (gdy masz laptopa pod ręką):
   - [ ] E6d.3 Kopia – cały folder do nowego
   - [ ] E6d.4 Baner przeniesienia na drugim komputerze
   - [ ] E3.9 Laptop dołącza do danych
   - [ ] E3.10 Dwa komputery naraz – konflikt
   - [ ] E4a.11 Laptop – instalacja w nocy dopiero po 24 h
   - [ ] E8c.3 Instalacja w nocy przy zablokowanym ekranie
   - [ ] E8c.1 Start z Windows w zasobniku po zmaksymalizowanym oknie
   - [ ] 1.70.0-AK.2 Laptop: blokada usypiania trzyma się po wybudzeniu – Tylko Ty (1.70.0)
   - [ ] 1.73.0-KO.1 Dwa urządzenia: zapis na stałe na komputerze, dzień na telefonie – Tylko Ty (1.73.0)
   - [ ] 1.72.0-KO.1 Dwa urządzenia: to samo „Zatwierdź” na komputerze i na telefonie – Tylko Ty (1.72.0)
   - [ ] 1.71.0-KO.1 Dwa urządzenia: to samo zadanie odhaczone na obu; „Przyjmij nowsze” przy konflikcie bloku – Tylko Ty (1.71.0)
   - [ ] 1.70.0-DA.1 Dwa komputery: zmiana bloku usuniętego na drugim – pytanie, „Zostaw moje” do Historii – Tylko Ty (1.70.0)
   - [ ] 1.70.0-DA.2 Kopia folderu przywrócona w nowe miejsce przy odłączonym starym – Tylko Ty (1.70.0)
7. Jednorazowe:
   - [ ] E0.15 Nagrywanie (OBS) przy wygaszonym ekranie
   - [ ] E3.12 Kopia przed aktualizacją
   - [ ] E4a.13 Rozpoznawanie zamknięcia i awarii
   - [ ] 1.70.0-AK.1 Następna aktualizacja: rosnący procent na banerze; wyłączony strażnik nie instaluje przy logowaniu – Tylko Ty (1.70.0)
   - [ ] 1.70.0-DA.3 Plik „Tylko do odczytu”: komunikat ze ścieżką, po zdjęciu atrybutu zapis (D1090) – Tylko Ty (1.70.0)
   - [ ] 1.70.0-EB.1 Ekran błędu widoku zamiast pustego okna (D1091 – czeka na Twoją odpowiedź) – Tylko Ty (1.70.0)
8. Telefon (iPhone) – osobna sekcja „Telefon (ciąg telefonu)” niżej, punkty TEL-1.1 … TEL-9.3 (1.48.0) i TEL-10.1 … TEL-10.4 (1.49.0), TEL-11.1 … TEL-11.3 (1.50.0), TEL-12.1 … TEL-12.4 (1.51.0), TEL-13.1 … TEL-13.7 (1.54.0), TEL-14.1 … TEL-14.4 (1.55.0), TEL-15.1 … TEL-15.3 (1.56.0), TEL-16.1 … TEL-16.5 (1.57.0), TEL-17.1 (1.58.0), TEL-18.1 … TEL-18.5 (1.59.0), TEL-19.1 … TEL-19.3 (1.60.0), TEL-20.1 … TEL-20.3 (1.61.0), TEL-21.1 … TEL-21.5 (1.62.0), TEL-22.1 … TEL-22.2 (1.63.0).

## Telefon (ciąg telefonu)

Odbiór na **iPhonie** (iOS 16+), z komputerem z Windows obok. Instalacja i logowanie – `docs/iphone.md`. Telefon sprawdza
CI tylko w symulatorze i WebKit (`tests/e2e-mobile`, `tests/mobile`): prawdziwego iPhone'a, AltStore, logowania
Microsoft, OneDrive, powiadomień iOS i dotyku **nie widzi nikt poza Tobą**. Punkty TEL-1…TEL-9 – wersja 1.48.0 (D800–D897; TEL-8 i TEL-9 – poprawki po przeglądzie telefonu i chowanie paneli „Dziś”).

Kolejność, która oszczędza czas:

1. Raz, na start:
   - [ ] TEL-1.1 Instalacja przez AltStore
   - [ ] TEL-1.2 Logowanie Microsoft
   - [ ] TEL-1.3 Wybór folderu danych
2. Zwykły dzień z telefonem:
   - [ ] TEL-2.1 Dziś: oś, timer i pasek
   - [ ] TEL-2.2 Arkusz bloku
3. Dwa urządzenia naraz (komputer włączony, ta sama sieć):
   - [ ] TEL-4.1 Zmiana na telefonie widoczna na komputerze
   - [ ] TEL-4.2 Zmiana na komputerze widoczna na telefonie
   - [ ] TEL-4.3 Praca bez sieci i powrót sieci
   - [ ] TEL-5.1 Powiadomienia i cisza przy obecnym komputerze
   - [ ] TEL-5.2 Prowadzenie dnia przez telefon, gdy komputer jest wyłączony
4. Gesty i szczegóły:
   - [ ] TEL-6.1 Przytrzymanie, menu i zaznaczanie
   - [ ] TEL-6.2 Przeciąganie i rozciąganie bloku
   - [ ] TEL-6.3 Podgląd załączników
   - [ ] TEL-8.1 Konflikt z telefonem: pytanie ze stronami, kopie `-IPHONE-`, rekord przeniesiony na komputerze
   - [ ] TEL-8.2 Karta „Włącz powiadomienia”
   - [ ] TEL-8.4 Ekran nieudanego startu i przerwana pierwsza kopia
   - [ ] TEL-8.5 Dziennik synchronizacji
   - [ ] TEL-8.6 Rozmiar tekstu
   - [ ] TEL-9.2 Chowanie paneli „Dziś” na telefonie: góra, dolne menu, pule
   - [ ] TEL-10.1 Góra i dolne menu bez pustych pasów (1.49.0)
   - [ ] TEL-10.2 Tryb skupienia – dwukrotne dotknięcie wiersza daty (1.49.0)
   - [ ] TEL-10.3 Gęstość: mniejsze przyciski, oś 44 px/h, rozciąganie krótkich bloków (1.49.0)
   - [ ] TEL-12.1 Pierwsza aktualizacja do 1.51.0 przez AltStore i sekcja „Wersja ekranów” (1.51.0)
   - [ ] TEL-12.3 „Sprawdź teraz” (1.51.0)
   - [ ] TEL-12.4 Powrót do wbudowanej – „Aktualizuj automatycznie” wyłączone (1.51.0)
   - [ ] TEL-13.1 Aktualizacja do 1.54.0 przez AltStore – wtyczka klawiatury (1.54.0)
   - [ ] TEL-13.3 Arkusz „+” nad klawiaturą (1.54.0)
   - [ ] TEL-13.4 Szkic „+ Blok”, notatka bloku, okienko w „Tygodniu” nad klawiaturą – oś stoi (1.54.0)
   - [ ] TEL-13.5 Pole bez arkusza (Sprawy, Ustawienia) – ekran kończy się nad klawiaturą (1.54.0)
   - [ ] TEL-13.6 Rozmiar tekstu 130 % z klawiaturą (1.54.0)
   - [ ] TEL-16.5 „Tydzień · 3 dni”: niski nagłówek dnia (1.57.0)
   - [ ] TEL-19.1 Puste „Sprawy”, „Dziś” i „Statystyki” mówią, co zrobić (1.60.0)
   - [ ] TEL-20.1 Tekst 130 %: nazwy bloków całe, krótsza data (1.61.0)
   - [ ] TEL-20.3 VoiceOver: arkusze, „Menu główne”, „Menu dnia”; kontrast „Dodaj” (1.61.0)
   - [ ] TEL-21.3 „3 dni” i „Tydzień”: grupy, pasek, „+N” (1.62.0)
5. Po tygodniu:
   - [ ] TEL-1.4 Odnowienie podpisu po 7 dniach
6. Po następnym wydaniu (nowszym niż 1.51.0):
   - [ ] TEL-12.2 Nowa wersja ekranów pobrana sama, bez AltStore (1.51.0)

### TEL-1 – instalacja, logowanie, folder

#### TEL-1.1 Instalacja przez AltStore (1.48.0)
- [ ] Odebrane
- **Tylko Ty:** AltStore, Apple ID i iPhone. CI buduje `.ipa` i uruchamia ją w symulatorze (`RD_PHONE_BOOT_OK`).
- **Jak sprawdzić:** według `docs/iphone.md`, części 2 i 3: AltServer, AltStore na iPhonie, źródło
  `https://github.com/Clatir/RegulatedDay/releases/download/altstore/altstore.json` (albo `.ipa` z artefaktu CI), „Free”.
- **Oczekiwany efekt:** na ekranie głównym ikona „Regulated Day”; po dotknięciu aplikacja otwiera ekran „Konto Microsoft
  z OneDrive” (krok 1 z 2). Wydanie na GitHubie ma `Regulated-Day.ipa` i `altstore.json`, a aktualizacja Regulated Day na
  komputerze działa jak dotąd (instalator i manifest bez zmian).
- **Nie przechodzi, gdy:** AltStore nie widzi źródła albo `.ipa`; instalacja kończy się błędem podpisu mimo zaufanego
  profilu i włączonego trybu dewelopera; aplikacja zamyka się od razu po otwarciu; ekran logowania mówi „Ta wersja
  aplikacji nie ma jeszcze rejestracji w Azure” mimo ustawionego `RD_CLIENT_ID`; komputer przestał widzieć aktualizację
  po dodaniu `.ipa` do wydania.

#### TEL-1.2 Logowanie Microsoft (1.48.0)
- [ ] Odebrane
- **Tylko Ty:** konto Microsoft, strona logowania i powrót do aplikacji (`regulatedday://auth`). Testy używają atrapy
  logowania.
- **Jak sprawdzić:** „Zaloguj w Microsoft”, zaloguj się kontem z OneDrive danych RD, zaakceptuj zgodę, potwierdź
  otwarcie Regulated Day.
- **Oczekiwany efekt:** po zalogowaniu iOS pyta o otwarcie aplikacji; po potwierdzeniu pokazuje się krok 2 z 2
  („Folder danych na OneDrive”) z nazwą Twojego konta na dole.
- **Nie przechodzi, gdy:** strona Microsoft pokazuje błąd rejestracji aplikacji (`AADSTS…`, adres przekierowania);
  po logowaniu aplikacja nie otwiera się albo wraca na krok 1; konto nie jest zapamiętane po zamknięciu i otwarciu
  aplikacji.

#### TEL-1.3 Wybór folderu danych (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/folders.test.ts`, `tests/e2e-mobile/phone.spec.ts` (szukanie, jeden i kilka folderów,
  pierwsza kopia). Ty: prawdziwy OneDrive.
- **Jak sprawdzić:** po zalogowaniu poczekaj na „Szukam folderów z danymi Regulated Day…”, sprawdź nazwę i komputery,
  dotknij „Połącz z tym folderem”.
- **Oczekiwany efekt:** telefon znajduje folder z `rd.json` (nazwa i komputery się zgadzają; przy kilku – lista),
  pobiera go z widocznym postępem i otwiera „Dziś” z Twoim planem. Po zamknięciu aplikacji i otwarciu bez sieci „Dziś”
  nadal się pokazuje.
- **Nie przechodzi, gdy:** folder z komputera nie jest znaleziony mimo upływu kilku minut i „Szukaj ponownie”; pobranie
  zatrzymuje się bez komunikatu; po „Połącz” widać pusty plan, choć komputer ma plan; bez sieci aplikacja pokazuje
  pusty ekran.

#### TEL-1.4 Odnowienie podpisu po 7 dniach (1.48.0)
- [ ] Odebrane
- **Tylko Ty:** AltServer, sieć Wi-Fi i upływ tygodnia.
- **Jak sprawdzić:** z AltServerem w zasobniku i komputerem w tej samej sieci poczekaj, aż AltStore pokaże, że podpis
  zbliża się do końca (My Apps), albo dotknij „Refresh All”. Następnego dnia po terminie otwórz Regulated Day.
- **Oczekiwany efekt:** podpis odnawia się (My Apps pokazuje „7 dni”); aplikacja startuje i ma wszystkie dane.
- **Nie przechodzi, gdy:** odnowienie nie działa mimo AltServera i tej samej sieci; aplikacja po odnowieniu traci
  logowanie albo folder.

### TEL-2 – Dziś

#### TEL-2.1 Dziś: oś, timer i pasek (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e-mobile/tel4.spec.ts`, `tests/web/tel4-today.test.ts` (dolne menu, oś, zwijany „Dzień”).
  Ty: wygląd i dotyk na prawdziwym ekranie.
- **Jak sprawdzić:** otwórz „Dziś” w dzień z planem; obejrzyj oś (kafelki, koszty), zwiń i rozwiń sekcję „Dzień”;
  rozpocznij blok i obejrzyj timer i pasek u góry; zakończ blok.
- **Oczekiwany efekt:** oś pokazuje bloki dnia jak na komputerze (te same godziny i liczby); sekcja „Dzień” pod osią jest
  domyślnie zwinięta z krótkim podsumowaniem; „Zacznij” uruchamia timer widoczny w pasku okna na całą szerokość;
  przyciski w nagłówku i dolne menu dają się trafić kciukiem (≥ 44 px); dolne menu: Dziś · Tydzień · + · Sprawy · Więcej.
- **Nie przechodzi, gdy:** liczby na osi różnią się od komputera; timer nie rusza albo zatrzymuje się po zgaszeniu
  ekranu i powrocie; nagłówek zasłania oś albo dolne menu wchodzi pod pasek gestów iPhone'a; coś, w co nie da się
  trafić palcem.

#### TEL-2.2 Arkusz bloku (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e-mobile/tel4.spec.ts` (arkusz otwiera się, „×”, przesunięcie w dół zamyka, szkic pyta).
  Ty: dotyk.
- **Jak sprawdzić:** dotknij bloku na osi; zmień jego pole (np. nazwę, notatkę); zamknij „×”, przesuń uchwyt w dół,
  dotknij tła.
- **Oczekiwany efekt:** panel bloku to arkusz od dołu; zmiana zapisuje się; przy niezapisanym szkicu zamknięcie pyta,
  zamiast gubić zmiany; klawiatura nie zasłania edytowanego pola.
- **Nie przechodzi, gdy:** arkusz nie zamyka się wcale albo gubi zmiany bez pytania; po otwarciu strona pod nim się
  przewija; dotknięcie pola powiększa cały ekran.

### TEL-4 – synchronizacja w obie strony

#### TEL-4.1 Zmiana na telefonie widoczna na komputerze (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/sync.test.ts`, `tests/e2e-mobile/phone.spec.ts` (atrapa OneDrive). Ty: prawdziwy OneDrive.
- **Jak sprawdzić:** na telefonie (otwartym) zmień nazwę bloku, dodaj sprawę i odhacz blok. Na komputerze obserwuj
  „Dziś” i „Sprawy”; zanotuj, po jakim czasie zmiana dochodzi.
- **Oczekiwany efekt:** zmiany z telefonu wychodzą na OneDrive w ciągu kilkudziesięciu sekund (telefon synchronizuje co
  30 s i po każdej zmianie), a komputer pokazuje je po synchronizacji OneDrive – zwykle w ciągu minuty, bez restartu
  aplikacji.
- **Nie przechodzi, gdy:** zmiana nie dochodzi mimo kilku minut przy obu urządzeniach w sieci; komputer pokazuje stary
  stan po restarcie; pojawiają się kopie `-IPHONE-` bez równoczesnej edycji; zmiana wraca (jest cofnięta).

#### TEL-4.2 Zmiana na komputerze widoczna na telefonie (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/sync.test.ts` (delta, konflikt, pliki jednego urządzenia).
- **Jak sprawdzić:** na komputerze zmień blok, dodaj sprawę, rozpocznij blok; zanotuj czas; na telefonie obserwuj
  „Dziś” (otwarty) albo otwórz aplikację ponownie.
- **Oczekiwany efekt:** telefon pobiera zmiany przy następnym przebiegu (do ok. 30 s przy otwartej aplikacji, od razu
  po powrocie z tła); blok uruchomiony na komputerze pokazuje się też na telefonie.
- **Nie przechodzi, gdy:** telefon po minucie przy otwartej aplikacji nie widzi zmiany; po powrocie z tła stary stan
  zostaje; pasek synchronizacji zawisł bez komunikatu.

#### TEL-4.3 Praca bez sieci i powrót sieci (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/scheduler.test.ts` (ponowienia), `tests/e2e-mobile/phone.spec.ts` (offline).
- **Jak sprawdzić:** włącz tryb samolotowy, zmień kilka rzeczy na telefonie, zamknij i otwórz aplikację; zmień ten sam
  blok na komputerze; wyłącz tryb samolotowy.
- **Oczekiwany efekt:** bez sieci aplikacja działa z kopii, pasek pokazuje, że zmiany czekają; po powrocie sieci
  zmiany wychodzą same; przy równoczesnej zmianie tej samej rzeczy nic nie przepada – komputer pyta o konflikt
  („zmiany z drugiego komputera”), a wersja z telefonu jest obok (`-IPHONE-`).
- **Nie przechodzi, gdy:** zmiana zrobiona offline znika po zamknięciu aplikacji; po powrocie sieci wychodzi tylko
  część zmian; konflikt nadpisuje wersję komputera bez pytania.

### TEL-5 – powiadomienia i prowadzenie

#### TEL-5.1 Powiadomienia i cisza przy obecnym komputerze (Tylko Ty – iOS) (1.48.0)
- [ ] Odebrane
- **Tylko Ty:** powiadomienia iOS (testy sprawdzają plan powiadomień – `tests/mobile/host.test.ts`, `shared/notifyPlan.ts`
  – ale nie dźwięk i baner na telefonie).
- **Jak sprawdzić:** Więcej → Telefon → włącz „Powiadomienia na telefonie” (iOS pyta o zgodę – zezwól). Zaplanuj blok na
  za ok. 10 minut. (a) Komputer wyłączony albo nieobecny: poczekaj do „za 5 min”. (b) Komputer włączony, obecny, ten
  sam blok: poczekaj do „za 5 min”. Telefon zablokuj przed oboma.
- **Oczekiwany efekt:** (a) powiadomienie „… o HH:MM – Za 5 min.” **z dźwiękiem**; (b) przy obecnym komputerze
  powiadomienie na telefonie **bez dźwięku** (dźwięk tylko na komputerze, D806); powiadomienia zaplanowane dalej niż
  12 h naprzód są ciche (D819); po wyłączeniu przełącznika nic nie przychodzi.
- **Nie przechodzi, gdy:** brak powiadomienia mimo zgody iOS; dźwięk i na komputerze, i na telefonie naraz; to samo
  powiadomienie przychodzi dwa razy; wyłączony przełącznik nie wyłącza powiadomień.

#### TEL-5.2 Prowadzenie dnia przez telefon, gdy komputer jest wyłączony (Tylko Ty) (1.48.0)
- [ ] Odebrane
- **Tylko Ty:** komputer wyłączony przez dłuższy czas (testy: `tests/mobile/host.test.ts` – prowadzenie tylko na
  pierwszym planie i bez obecnego komputera).
- **Jak sprawdzić:** wyłącz komputer (albo odłącz od sieci) na tyle, by przestał być „obecny”; rano nowego dnia otwórz
  aplikację na telefonie i zostaw ją na pierwszym planie przez koniec bloku; potem włącz komputer.
- **Oczekiwany efekt:** telefon sam tworzy dzień z szablonu i kończy blok o jego końcu (działania automatyczne, D805),
  a komputer po włączeniu pokazuje ten sam stan, bez dublowania dnia; przy włączonym i obecnym komputerze telefon
  niczego nie prowadzi sam.
- **Nie przechodzi, gdy:** powstają dwa dni albo zdublowane bloki po włączeniu komputera; telefon w tle (zablokowany)
  prowadzi dzień sam; telefon prowadzi mimo obecnego komputera.

### TEL-6 – gesty i załączniki

#### TEL-6.1 Przytrzymanie, menu i zaznaczanie (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e-mobile` (dotyk w Chromium i WebKit). Ty: palec na prawdziwym ekranie.
- **Jak sprawdzić:** przytrzymaj blok na osi; wybierz pozycję menu; przytrzymaj drugi blok i zaznacz kilka; wykonaj
  zmianę na zaznaczonych; użyj „Cofnij”.
- **Oczekiwany efekt:** przytrzymanie otwiera menu bloku (jak menu kontekstowe na komputerze); zaznaczenie grupowe
  działa dotykiem; „Cofnij” przywraca poprzedni stan; zwykłe dotknięcie nadal otwiera arkusz.
- **Nie przechodzi, gdy:** przytrzymanie otwiera menu iOS (lupa, zaznaczanie tekstu) zamiast menu bloku; nie da się
  zakończyć zaznaczania grupowego; „Cofnij” nie cofa.

#### TEL-6.2 Przeciąganie i rozciąganie bloku (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e-mobile` (dotyk). Ty: palec.
- **Jak sprawdzić:** na osi „Dziś” przeciągnij blok w inne miejsce i rozciągnij jego koniec; przeciągnij blok
  w „Tydzień” na inny dzień; spróbuj przewinąć oś palcem poza blokiem.
- **Oczekiwany efekt:** blok przesuwa się i rozciąga zgodnie z regułami komputera (te same ostrzeżenia o nachodzeniu);
  przewijanie osi poza blokiem działa normalnie; po puszczeniu zmiana się zapisuje i jest widoczna na komputerze.
- **Nie przechodzi, gdy:** przeciąganie bloku przewija stronę zamiast przesuwać blok; blok skacze albo ląduje w innym
  miejscu niż palec; zmiana nie zapisuje się.

#### TEL-6.3 Podgląd załączników (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/preview.test.ts`, `tests/e2e-mobile/screens.spec.ts` (obraz, PDF, tekst).
  Ty: pliki z Twojego folderu.
- **Jak sprawdzić:** otwórz blok z załącznikiem dodanym na komputerze (obraz, PDF i plik tekstowy); dotknij każdy.
- **Oczekiwany efekt:** załącznik pobiera się na żądanie i pokazuje w aplikacji w nakładce (obraz, PDF, tekst); bez
  sieci – czytelny komunikat; przycisków „Dodaj plik” i „Pokaż w folderze” na telefonie nie ma.
- **Nie przechodzi, gdy:** nakładka pozostaje pusta; PDF nie wyświetla się; po zamknięciu nie wraca do bloku.

### TEL-8 – poprawki po przeglądzie telefonu

#### TEL-8.1 Konflikt z telefonem: pytanie ze stronami, kopie `-IPHONE-`, rekord przeniesiony na komputerze (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/conflict-copy.test.ts`, `tests/e2e-mobile/conflict.spec.ts` (pytania z nazwami urządzeń),
  `tests/fs/copy-questions.test.ts` (komputer, kopie `-IPHONE-`). Ty: prawdziwy OneDrive i dwa urządzenia naraz.
- **Jak sprawdzić:** (a) Tryb samolotowy na telefonie; zmień nazwę tego samego bloku na telefonie i na komputerze; wyłącz tryb
  samolotowy. (b) Zmień na telefonie blok z szablonu i w tym czasie przenieś jego plik rekordu na komputerze poza folder
  danych (albo usuń rekord razem z folderem); poczekaj na synchronizację.
- **Oczekiwany efekt:** (a) w folderze danych jest kopia z końcówką `-IPHONE-<czas>`, a RD pyta, którą wersję zostawić:
  na telefonie wersje są podpisane „ten telefon” i nazwą komputera („Zostaw moje” zostawia zmianę telefonu), na komputerze
  „tutaj” to wersja komputera, a „tam” – telefonu; odpowiedź na jednym urządzeniu wystarcza, kopia znika po odpowiedzi,
  na drugim urządzeniu pytanie też znika. (b) Rekord nie wraca na stare miejsce; zmiana z telefonu jest w Historii
  rekordu (do przywrócenia), a RD pokazuje krótką informację (telefon: kopia `-IPHONE-` albo wpis w Historii z komunikatem
  „… zniknął z folderu danych na komputerze…”).
- **Nie przechodzi, gdy:** zmiana którejś strony przepada bez pytania; pytanie na telefonie mówi „tutaj”/„tam” zamiast
  nazw urządzeń; po odpowiedzi kopia `-IPHONE-` zostaje albo pytanie wraca; przeniesiony rekord wraca do folderu danych;
  zmiany z telefonu nie ma nigdzie.

#### TEL-8.2 Karta „Włącz powiadomienia” (1.48.0)
- [ ] Odebrane
- **Tylko Ty:** pytanie o zgodę i ustawienia iOS (testy: `tests/mobile/host.test.ts`, atrapa zgody). Wymaga telefonu,
  któremu iOS jeszcze nie zadał pytania (świeża instalacja albo „Reset” w Ustawieniach iOS).
- **Jak sprawdzić:** zaraz po pierwszym logowaniu otwórz „Więcej” → „Telefon i synchronizacja” → powiadomienia. Dotknij
  „Włącz powiadomienia”; za pierwszym razem odmów, potem (po Ustawieniach iOS → Regulated Day → Powiadomienia) zezwól.
- **Oczekiwany efekt:** zanim zgodzisz się na kartę, iOS nie pyta o powiadomienia sam (ani przy starcie, ani przy
  przełączniku); przycisk karty wywołuje pytanie iOS; po odmowie pod przełącznikiem stoi zdanie z drogą (Ustawienia iOS →
  Powiadomienia → Regulated Day) i aplikacja nic nie planuje; po zgodzie w Ustawieniach iOS powiadomienia „za 5 min” przychodzą.
- **Nie przechodzi, gdy:** iOS pyta o zgodę bez dotknięcia karty; po odmowie karta nie podaje drogi; zgoda w Ustawieniach
  iOS nie przywraca powiadomień po otwarciu aplikacji.

#### TEL-8.4 Ekran nieudanego startu i przerwana pierwsza kopia (Tylko Ty – trudne do wywołania) (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/phone-start-failed.test.ts`, `tests/mobile/relogin-one-button.test.ts`. Ty: gdy trafi się
  prawdziwy błąd odczytu pamięci aplikacji (nie da się go wywołać na życzenie). Pierwsza kopia – da się: patrz niżej.
- **Jak sprawdzić:** (a) Przy pierwszej kopii (po „Połącz z tym folderem”) zamknij aplikację w trakcie pobierania i otwórz
  ją ponownie; powtórz bez sieci. (b) Jeśli kiedyś zobaczysz ekran „Nie udało się wczytać kopii folderu”: „Spróbuj
  ponownie”, a po drugiej nieudanej próbie obejrzyj przyciski.
- **Oczekiwany efekt:** (a) po ponownym uruchomieniu wraca ekran pobierania z postępem i kończy kopię przed „Dziś”; bez
  sieci – „Spróbuj ponownie”, a po powrocie sieci albo do aplikacji pobieranie wznawia się samo. (b) ekran podaje
  przyczynę i „Spróbuj ponownie”, nie kasuje kopii; po drugiej nieudanej próbie ma też „Inny folder” i „Wyloguj” – oba
  pytają (pierwsze dotknięcie ostrzega, że niewysłane zmiany mogą przepaść, drugie wykonuje).
- **Nie przechodzi, gdy:** po przerwaniu pierwszej kopii aplikacja pokazuje pusty „Dziś”; „Spróbuj ponownie” kasuje kopię
  albo niewysłane zmiany; „Inny folder” albo „Wyloguj” usuwa kopię bez ostrzeżenia; ekran bez przyczyny i bez wyjścia.

#### TEL-8.5 Dziennik synchronizacji (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/sync-log.test.ts`, `tests/mobile/sync-log-screen.test.ts`. Ty: schowek iOS.
- **Jak sprawdzić:** wywołaj błąd synchronizacji (np. tryb samolotowy i „Synchronizuj teraz”); „Więcej” → „Telefon i
  synchronizacja” → „Dziennik synchronizacji”; rozwiń, dotknij „Kopiuj” i wklej treść w Notatkach.
- **Oczekiwany efekt:** sekcja jest zwijana, pokazuje ostatnie błędy synchronizacji (do ok. 200, najnowsze u góry, z czasem);
  „Kopiuj” kładzie całość w schowku; w dzienniku nie ma tokenów ani treści plików.
- **Nie przechodzi, gdy:** brak wpisu mimo widocznego błędu w linii synchronizacji; „Kopiuj” nic nie kopiuje; w wklejonym
  tekście widać token albo treść notatek.

#### TEL-8.6 Rozmiar tekstu (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/text-size.test.ts`, E2E telefonu (układ przy 100, 115 i 130 %). Ty: czytelność na
  prawdziwym ekranie.
- **Jak sprawdzić:** „Więcej” → „Telefon i synchronizacja” → „Rozmiar tekstu”: kolejno 100, 115 i 130 %; obejrzyj „Dziś”,
  „Sprawy” i arkusz bloku; zamknij aplikację i otwórz ją ponownie.
- **Oczekiwany efekt:** tekst i kontrolki rosną razem z wybraną wartością od razu; nic nie jest ucięte ani nie wymaga
  przewijania w bok (także przy 130 %); wybór pamięta się po ponownym uruchomieniu, bez błysku starego rozmiaru na starcie.
- **Nie przechodzi, gdy:** zmiana dopiero po restarcie; przy 130 % przyciski wychodzą poza ekran albo nakładają się; po
  uruchomieniu wraca 100 %.

### TEL-9 – chowanie paneli w „Dziś”

#### TEL-9.2 Chowanie paneli „Dziś” na telefonie: góra, dolne menu, pule (1.48.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/day-panels-phone.test.ts`, `tests/e2e-mobile` (gest na panelu chowa, na osi nie; Chromium
  i WebKit). Ty: palec na prawdziwym iPhonie i wskaźnik „do domu”.
- **Jak sprawdzić:** w „Dziś” na telefonie: (a) dotknij bursztynowego uchwytu ze strzałką, który chowa górę (linia
  synchronizacji i pasek „Teraz”), potem uchwytu pod wycięciem ekranu, który ją pokazuje; to samo przesunięciem palca
  samej góry w górę; (b) schowaj dolne menu (uchwyt albo przesunięcie w dół) i pokaż je; (c) schowaj pas pul G E B C
  (uchwyt albo przesunięcie w prawo) i dotknij zakładki przy prawej krawędzi; (d) przewiń oś palcem, przytrzymaj blok i
  przeciągnij go; (e) zamknij aplikację i otwórz ją; (f) wejdź w „Sprawy”.
- **Oczekiwany efekt:** schowane panele zostawiają małe uchwyty przy krawędziach (pole dotyku co najmniej 44 pt; dolny
  uchwyt nad wskaźnikiem „do domu”), a oś zyskuje miejsce; uchwyt schowanej góry ma różową kropkę przy błędzie
  synchronizacji, a bursztynową, gdy zmiany czekają; zakładka pul pokazuje cztery kolorowe kropki i stoi przy osi, nie
  na kafelkach; przewijanie osi, przytrzymanie i przeciąganie bloków działają jak dotąd (gest chowania zaczyna się tylko
  na panelu albo uchwycie); stan schowania pamięta się po ponownym uruchomieniu; „Sprawy” i inne ekrany pokazują wszystko;
  przy rozwiniętym pasku „Teraz” przesunięcie w górę przewija pasek, a górę chowa uchwyt pod nim; schowana góra nie zjada
  pytań (karty z pytaniami zostają widoczne).
- **Nie przechodzi, gdy:** przesunięcie palca po osi chowa panel albo przeszkadza w przewijaniu; uchwyt jest za mały, żeby
  trafić kciukiem, albo schowany pod paskiem gestów iPhone'a; po restarcie panele wracają same; panel nie wraca po dotknięciu uchwytu.

### TEL-10 – odchudzony telefon (D898–D904)

#### TEL-10.1 Góra i dolne menu bez pustych pasów (1.49.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/day-panels-phone.test.ts`, `tests/web/phone-focus.test.ts`, E2E `day-panels.spec.ts`,
  `sync-line.spec.ts`, `density.spec.ts` (wymiary, pola dotyku; Chromium i WebKit). Ty: kciuk na prawdziwym iPhonie.
- **Jak sprawdzić:** „Dziś” na telefonie: (a) dotknij ikony ⌃ w wierszu daty (obok „⋯”), potem ⌄; (b) przewiń dzień w dół,
  aż góra zniknie, i dotknij ⌄; (c) spójrz na stan synchronizacji w wierszu paska „Teraz” i dotknij go; (d) przesuń dolne menu
  palcem w dół, potem dotknij okrągłego przycisku w prawym dolnym rogu; (e) wyłącz sieć na chwilę i spójrz na ikonę przy schowanej górze.
- **Oczekiwany efekt:** nie ma osobnych pasów z samym uchwytem (ani pod paskiem, ani pod wycięciem ekranu); ⌃ chowa górę, ⌄ ją
  pokazuje – jednym dotknięciem, także gdy górę schowało przewinięcie; stan synchronizacji krótko („✓ 9:10”, „↑ 3”, „Bez sieci”)
  w wierszu paska, dotknięcie otwiera „Telefon i synchronizacja”; schowana góra – kropka na ikonie (różowa – błąd, bursztynowa –
  zmiany czekają); schowane menu – mały okrągły przycisk nad wskaźnikiem „do domu”, który przywraca menu.
- **Nie przechodzi, gdy:** ikona albo „⋯” trudno trafić kciukiem albo dotknięcie trafia w sąsiedni przycisk; okrągły przycisk
  wchodzi w gest „do domu”; po przewinięciu trzeba dotknąć ikony dwa razy; stan synchronizacji rozpycha pasek albo znika.

#### TEL-10.2 Tryb skupienia – dwukrotne dotknięcie wiersza daty (1.49.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/phone-focus.test.ts`, E2E `day-panels.spec.ts` (D900). Ty: dwukrotne dotknięcie w WebView iOS.
- **Jak sprawdzić:** „Dziś”: dotknij dwa razy szybko pustego miejsca w wierszu daty (między „›” a ikoną góry); potem jeszcze raz;
  potem dotknij raz daty na innym dniu.
- **Oczekiwany efekt:** pierwsze dwukrotne dotknięcie chowa górę i dolne menu naraz, drugie pokazuje oba; ekran się nie powiększa;
  pojedyncze dotknięcie daty wraca do dziś.
- **Nie przechodzi, gdy:** ekran się przybliża; chowa się tylko jedno; dwukrotne dotknięcie daty przeskakuje dzień dwa razy.

#### TEL-10.3 Gęstość: mniejsze przyciski, oś 44 px/h, rozciąganie krótkich bloków (1.49.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/phone-density.test.ts`, E2E `density.spec.ts`, `screens.spec.ts` (audyt pól dotyku), `tel6.spec.ts`.
  Ty: czytelność i trafianie palcem.
- **Jak sprawdzić:** „Dziś” w dniu z planem: obejrzyj wiersze nad osią (typ dnia, pobudka, „+ Blok”; budżet, „Potwierdź (N)”, „?”),
  kafelki i pas pul; przeciągnij brzeg bloku 45–60 min; dotknij „Potwierdź” przy jego prawej krawędzi; ustaw pobudkę.
- **Oczekiwany efekt:** około dwa razy więcej godzin osi na ekranie niż w 1.48.0; przyciski mniejsze, ale trafiasz je kciukiem
  także przy krawędzi; krótkie kafelki pokazują nazwę i godzinę w jednej linii, nic nie jest ucięte; brzeg bloku od ok. 45 min
  daje się rozciągnąć palcem; pole pobudki (34 px) da się wygodnie dotknąć (jeśli nie – zgłoś, poprawka w 1.50.0, D903).
- **Nie przechodzi, gdy:** dotknięcie przy krawędzi przycisku trafia w sąsiedni; tekst kafelka jest ucięty; oś na komputerze się zmieniła.

### TEL-12 – telefon sam aktualizuje ekrany (D833, D905)

#### TEL-12.1 Pierwsza aktualizacja do 1.51.0 przez AltStore i sekcja „Wersja ekranów” (1.51.0)
- [ ] Odebrane
- **Tylko Ty:** AltStore i iPhone. CI: Swift `tests/ios/run.sh` (podpis, zip, maszyna stanów), symulator `tests/ios/web-update-e2e.sh`,
  krok „Phone web package” zadania `ios-release` (publikuje paczkę ekranów).
- **Jak sprawdzić:** zaktualizuj Regulated Day w AltStore (My Apps → Update) do 1.51.0 – to jedyna aktualizacja przez AltStore,
  której wymaga nowa funkcja; otwórz aplikację i „Więcej → Telefon i synchronizacja → Wersja ekranów”. Na GitHubie zajrzyj do
  wydania `v1.51.0` i do wydania `altstore`.
- **Oczekiwany efekt:** dane, logowanie i folder bez zmian; sekcja pokazuje „Wersja ekranów: 1.51.0 (wbudowana)”, przełącznik
  „Aktualizuj automatycznie” włączony, a po sprawdzeniu „Ekrany są aktualne.”; wydanie `v1.51.0` ma `Regulated-Day-web.zip`
  i `phone-web.json`, wydanie `altstore` – `phone-web.json` wersji 1.51.0.
- **Nie przechodzi, gdy:** po aktualizacji trzeba logować się ponownie albo dane zniknęły; sekcja mówi „Ta wersja aplikacji nie
  aktualizuje jeszcze ekranów sama…”; przy działającej sieci „Nie udało się połączyć z GitHubem”; w wydaniu brakuje zipa albo
  `phone-web.json`.

#### TEL-12.2 Nowa wersja ekranów pobrana sama, bez AltStore (1.51.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwe wydanie, sieć i iPhone. Automatycznie: symulator `tests/ios/web-update-e2e.sh` (pobranie paczki
  podpisanej kluczem testowym, włączenie przy następnym uruchomieniu, powrót po zabitej próbie i po braku pierwszego ekranu),
  `tests/mobile/web-update.test.ts`.
- **Jak sprawdzić:** po następnym wydaniu (nowszym niż 1.51.0) otwórz Regulated Day na telefonie albo wróć do niego; gdy sekcja
  „Wersja ekranów” powie „Wersja X pobrana – włączy się przy następnym uruchomieniu.”, zamknij aplikację z przełącznika aplikacji
  i otwórz ją ponownie.
- **Oczekiwany efekt:** bez AltStore i bez komputera sekcja pokazuje „Wersja ekranów: X (pobrana) / wbudowana 1.51.0”; dane,
  logowanie, folder i ustawienia bez zmian. Gdy to wydanie zmieniło część natywną – zamiast pobrania „Nowa wersja X wymaga
  aktualizacji w AltStore (My Apps → Update).”. Gdyby nowa wersja nie wstała – telefon sam wraca do poprzedniej, a sekcja mówi
  „Wersja X jest sprawdzana – na razie działa poprzednia.” albo „Wersja X nie uruchomiła się na tym telefonie – działa poprzednia;
  telefon poczeka na następną.”.
- **Nie przechodzi, gdy:** po dniu z siecią telefon nie pobrał nowej wersji bez zmian natywnych; po ponownym uruchomieniu dalej
  działa wbudowana; trzeba się logować ponownie albo dane zniknęły; aplikacja zostaje na pustym ekranie i nie wraca sama do
  poprzedniej wersji.

#### TEL-12.3 „Sprawdź teraz” (1.51.0)
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/phone-settings-web.test.ts`, `tests/mobile/web-update.test.ts` (limit 6 h omijany). Ty: prawdziwy
  GitHub i sieć.
- **Jak sprawdzić:** „Więcej → Telefon i synchronizacja → Wersja ekranów” → „Sprawdź teraz”; raz z siecią, raz w trybie samolotowym.
- **Oczekiwany efekt:** „Sprawdzanie…” (przycisk na chwilę nieaktywny), potem „Ekrany są aktualne.” albo – gdy jest nowsza wersja –
  „Pobieranie wersji X…” i „Wersja X pobrana – włączy się przy następnym uruchomieniu.”; bez sieci „Nie udało się połączyć
  z GitHubem – spróbuję później.”; reszta aplikacji działa w trakcie.
- **Nie przechodzi, gdy:** przycisk nic nie robi; „Sprawdzanie…” zostaje na stałe; bez sieci komunikat mówi o podpisie albo paczce.

#### TEL-12.4 Powrót do wbudowanej – „Aktualizuj automatycznie” wyłączone (1.51.0)
- [ ] Odebrane
- **Automatycznie:** Swift `tests/ios/run.sh` (wybór przy starcie), `tests/mobile/phone-settings-web.test.ts`. Ty: iPhone –
  najlepiej, gdy działa już pobrana wersja z TEL-12.2 (na samej 1.51.0 widać tylko teksty).
- **Jak sprawdzić:** wyłącz „Aktualizuj automatycznie”, zamknij aplikację z przełącznika aplikacji i otwórz ponownie; potem włącz
  przełącznik i znowu uruchom ponownie.
- **Oczekiwany efekt:** po wyłączeniu opis „Wyłączone – telefon nie pobiera nowych wersji ekranów i od następnego uruchomienia używa
  wersji wbudowanej.”, „Sprawdź teraz” nieaktywne; po ponownym uruchomieniu „Wersja ekranów: 1.51.0 (wbudowana)”, dane bez zmian;
  po włączeniu i kolejnym uruchomieniu znowu działa pobrana wersja, bez ponownego pobierania.
- **Nie przechodzi, gdy:** po wyłączeniu i ponownym uruchomieniu dalej działa pobrana; przełącznik sam wraca do włączonego bez
  komunikatu „Nie udało się zapisać ustawienia…”; dane albo logowanie znikają.

### TEL-13 – belka i klawiatura (przegląd intuicyjności, paczka A; D951, D954, D962, D968)

#### TEL-13.1 Aktualizacja do 1.54.0 przez AltStore – wtyczka klawiatury (1.54.0)
- [ ] Odebrane
- **Tylko Ty:** AltStore i iPhone. CI: zadanie `ios` buduje plik z wtyczką `@capacitor/keyboard`.
- **Jak sprawdzić:** zanim zaktualizujesz, zajrzyj do „Więcej → Telefon i synchronizacja → Wersja ekranów”; potem AltStore → My Apps →
  Update do 1.54.0 i otwórz aplikację.
- **Oczekiwany efekt:** przed aktualizacją sekcja mówi „Nowa wersja 1.54.0 wymaga aktualizacji w AltStore (My Apps → Update).” (zmieniła
  się część natywna – ekrany nie pobiorą się same); po aktualizacji dane, logowanie i folder bez zmian, „Wersja ekranów: 1.54.0 (wbudowana)”.
- **Nie przechodzi, gdy:** stara aplikacja pobrała ekrany 1.54.0 sama; po aktualizacji trzeba logować się ponownie albo dane zniknęły;
  aplikacja nie startuje.

#### TEL-13.3 Arkusz „+” nad klawiaturą (1.54.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa klawiatura iOS. Automatycznie (udawana klawiatura): `tests/e2e-mobile/belka-klawiatura.spec.ts`,
  `tests/mobile/keyboard-inset.test.ts`.
- **Jak sprawdzić:** dotknij „Dodaj”; pisz w polu; schowaj klawiaturę (✓ albo dotknięcie poza polem). Zrzut ekranu z wysuniętą klawiaturą
  – do porównania ze stanem sprzed 1.54.
- **Oczekiwany efekt:** arkusz leży tuż nad klawiaturą, pole i „Dodaj” widać bez przewijania; nad klawiaturą pasek ◀ ▶ ✓ jak dotąd;
  oś „Dziś” pod przyciemnieniem stoi w miejscu; po schowaniu klawiatury arkusz wraca na dół.
- **Nie przechodzi, gdy:** pole pod klawiaturą albo trzeba przewinąć; arkusz wisi wysoko nad klawiaturą z pustym pasem; po schowaniu
  arkusz zostaje w górze; znikł pasek ◀ ▶ ✓.

#### TEL-13.4 Szkic „+ Blok”, notatka bloku, okienko w „Tygodniu” nad klawiaturą – oś stoi (1.54.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa klawiatura. Automatycznie (udawana): `tests/e2e-mobile/belka-klawiatura.spec.ts`.
- **Jak sprawdzić:** „+ Blok” w „Dziś” → dotknij „Długość”, potem notatkę; panel istniejącego bloku → notatka; „Tydzień” → dotknij pustej
  godziny → nazwa nowego bloku; notatka bloku „Powiększ”.
- **Oczekiwany efekt:** za każdym razem podnosi się tylko arkusz (okienko, notatka) i pole z kursorem widać nad klawiaturą; oś, kafelki
  i lista pod spodem nie przesuwają się.
- **Nie przechodzi, gdy:** pole z kursorem pod klawiaturą; oś albo lista podskakuje przy wysuwaniu i chowaniu klawiatury.

#### TEL-13.5 Pole bez arkusza (Sprawy, Ustawienia) – ekran kończy się nad klawiaturą (1.54.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa klawiatura (D968). Automatycznie (udawana): `tests/e2e-mobile/belka-klawiatura.spec.ts`.
- **Jak sprawdzić:** „Sprawy” → „+ Zadanie” (pole w liście); „Więcej → Ustawienia” → pole nisko na ekranie.
- **Oczekiwany efekt:** lista i dolne menu kończą się tuż nad klawiaturą (bez pustego pasa między menu a klawiaturą), pole z kursorem
  przewija się w widok; po schowaniu klawiatury ekran wraca do pełnej wysokości.
- **Nie przechodzi, gdy:** pole zostaje pod klawiaturą; między menu a klawiaturą pusty pas; po schowaniu klawiatury ekran zostaje krótszy.

#### TEL-13.6 Rozmiar tekstu 130 % z klawiaturą (1.54.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa klawiatura. Automatycznie: `tests/mobile/keyboard-inset.test.ts` (skala strony).
- **Jak sprawdzić:** „Więcej → Telefon i synchronizacja → Rozmiar tekstu” 130 %; powtórz TEL-13.3 i jeden krok z TEL-13.4; wróć do zwykłego rozmiaru.
- **Oczekiwany efekt:** jak przy 100 % – arkusz leży na krawędzi klawiatury.
- **Nie przechodzi, gdy:** przy 130 % arkusz wisi wyraźnie nad klawiaturą albo chowa się pod nią.

### TEL-16 – telefon: miejsce (przegląd intuicyjności, paczka E; D956–D958, D973, D977–D980, D986)

Ekrany 1.57.0 telefon pobiera sam (bez AltStore – część natywna bez zmian). Komputer bez zmian.

#### TEL-16.5 „Tydzień · 3 dni”: niski nagłówek dnia (1.57.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e-mobile/sprawy-tydzien-miejsce.spec.ts` (nagłówek ≤ 80 px), `tests/web/week-phone-heading.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** „Tydzień” → „3 dni”; dotknij nagłówka dnia.
- **Oczekiwany efekt:** nagłówek dnia ma najwyżej 80 px wysokości, druk 12 px; data stoi w jednej linii, nie łamana; „dziś” i typ dnia mogą spaść do drugiej linii, gdy kolumna jest wąska (iPhone 390 px – kolumna ok. 102 px, T5423); pod nimi jedna linia stanu („granica w toku”, „wolne”); dotknięcie otwiera dzień z resztą; na niskich i wąskich kafelkach nazwa zamiast liczb kosztu. (opis poprawiony 1.70.0 po odbiorze maszynowym)
- **Nie przechodzi, gdy:** nagłówek jest wyższy niż 80 px albo ma drobny druk; data łamie się w środku (np. dzień w jednej linii, miesiąc w drugiej); po dotknięciu nic się nie dzieje.

### TEL-19 – słowa i objaśnienia (przegląd intuicyjności, paczka G; D997, D1001–D1003)

Ekrany 1.60.0 telefon pobiera sam (bez AltStore – część natywna bez zmian).

#### TEL-19.1 Puste „Sprawy”, „Dziś” i „Statystyki” mówią, co zrobić (1.60.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/phone-empty-states.test.ts`, `tests/web/ux9-today.test.ts` – Ty: przeczytaj.
- **Jak sprawdzić:** na czystym folderze (albo dniu bez bloków) otwórz „Sprawy”, „Dziś” i „Więcej” → „Statystyki”.
- **Oczekiwany efekt:** „Sprawy”: „…wpiszesz tutaj albo przyciskiem „+” na dole” – bez „Win+Alt+N”; „Dziś”: pod panelem „Dzień” „Dotknij kolumny godzin albo „+ Blok”, żeby dodać pierwszy blok” (także przy zwiniętym planie porannym); „Statystyki” bez słów technicznych.
- **Nie przechodzi, gdy:** gdziekolwiek skrót klawiszowy; podpowiedź „Dziś” schowana pod zwiniętym panelem.

### TEL-20 – dostępność telefonu (przegląd intuicyjności, paczka H; D1005–D1008)

Ekrany 1.61.0 telefon pobiera sam (bez AltStore – część natywna bez zmian).

#### TEL-20.1 Tekst 130 %: nazwy bloków całe, krótsza data (1.61.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e-mobile/telefon-dostepnosc.spec.ts`, `tests/web/tile-fit.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** „Więcej” → „Ustawienia” → „Rozmiar tekstu: 130 %”; „Dziś”, inny dzień (‹ ›), „Tydzień”; potem 100 %.
- **Oczekiwany efekt:** kafelki pokazują nazwę (nie „P…”); godziny i słupki tylko, gdy jest miejsce; nagłówek „Dziś, niedz. 6.12” albo „sob. 5.12” – bez ucięcia; „Tydzień” nie przewija się w bok całą stroną. Przy 100 % wszystko jak dotąd.
- **Nie przechodzi, gdy:** nazwa ucięta do jednej litery; data z wielokropkiem; przy 100 % zmienił się wygląd.

#### TEL-20.3 VoiceOver: arkusze, „Menu główne”, „Menu dnia”; kontrast „Dodaj” (1.61.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e-mobile/telefon-dostepnosc.spec.ts`, `tests/web/telefon-dostepnosc.test.ts`, `tests/unit/theme.test.ts` – Ty: tylko gdy używasz VoiceOver; kontrast – rzut oka.
- **Jak sprawdzić:** z VoiceOver: otwórz arkusz (np. „+ Blok”), przesuwaj w prawo do końca; zamknij; dotknij dolnej belki i „⋯” dnia. Bez VoiceOver: otwórz „+” → „Blok” z pustą nazwą i spójrz na „Dodaj”.
- **Oczekiwany efekt:** VoiceOver czyta nazwę arkusza i nie wychodzi pod arkusz; po zamknięciu wraca na przycisk, który go otworzył; belka – „Menu główne”, „⋯” – „Menu dnia”. Wyłączony „Dodaj” czytelny, ale wyraźnie słabszy niż włączony.
- **Nie przechodzi, gdy:** VoiceOver czyta elementy pod arkuszem; „⋯” czyta się „Więcej”; wyłączony „Dodaj” wygląda jak włączony.

### TEL-21 – bloki równoległe na telefonie (D1020–D1026)

Ekrany 1.62.0 telefon pobiera sam (bez AltStore). Makiety: https://claude.ai/artifact/5hpKJraqsyuEBHk5aoyM8D (tablica „B + D”). Na komputerze zmienia się tylko Agenda (TEL-21.5).

#### TEL-21.3 „3 dni” i „Tydzień”: grupy, pasek, „+N” (1.62.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/phone-week-groups.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** te same bloki co w TEL-21.1 i 21.2 w „3 dni” i w „Tydzień”.
- **Oczekiwany efekt:** „3 dni” – kafelek grupy z wierszami (nazwa, godziny, „z przodu” / „w tle”, pasek mini-osi) albo pasek z liczbą przy krótkiej grupie; „Tydzień” – kafelek bloku z przodu z „+N” w rogu, dotknięcie „+N” – arkusz. Dotknięcie nagłówka grupy otwiera arkusz (nie nowy blok). Biegnący blok w tle – ikona „↑”.
- **Nie przechodzi, gdy:** wąskie kreski jak dotąd; dotknięcie nagłówka grupy otwiera okienko nowego bloku; godziny ucięte do „09:2…”.

## Do decyzji przy okazji
- E0.15 – czy OBS nagrywa przy wygaszonym ekranie. Od tego zależy, czy komputer nagrywający musi trzymać ekran włączony
  przez cały wykład (D184, D297).

---

## Wszystkie punkty

### E0 – próba ikony, panelu i paska pulpitu
Warunki każdego punktu: TradingView zmaksymalizowany w przeglądarce, potem platforma brokera. Akcje próby są w menu
ikony przy zegarze → „Próba” i na ekranie „Próba”.

#### E0.15 Nagrywanie (OBS) przy wygaszonym ekranie (0.1.0)
- [ ] **Niesprawdzone** – otwarte (zob. „Do decyzji przy okazji”)
- **Jak sprawdzić:** Próba → „Bez usypiania systemu”, nagrywaj w OBS i poczekaj, aż ekran zgaśnie.
- **Oczekiwany efekt:** zapisany wynik – czy OBS nagrywa po zgaśnięciu ekranu. Jeśli nie, zostaje „Ekran świeci” (D184).
- **Nie przechodzi, gdy:**
  - komputer zasypia w czasie nagrywania mimo „Bez usypiania systemu”.

### E3 – kreator, plan, kalendarz, dane

#### E3.9 Laptop dołącza do danych (0.2.0)
- [ ] Odebrane
- **Tylko Ty:** dołączenie drugiego komputera do tych samych danych sprawdza `wizard.spec.ts`; prawdziwy laptop przez OneDrive – tylko Ty.
- **Jak sprawdzić:** na laptopie zainstaluj aplikację i w kreatorze wskaż `OneDrive\RegulatedDay`.
- **Oczekiwany efekt:** „W tym folderze są już dane Regulated Day…”, potem 3 kroki i te same szablony, plan i prośby.
  Na pierwszym komputerze w „Historia” nie ma nowych wersji od laptopa.
- **Nie przechodzi, gdy:**
  - laptop proponuje założenie nowych danych albo pokazuje pełny kreator;
  - na laptopie brakuje szablonów, planu albo próśb;
  - na pierwszym komputerze pojawiają się zmiany zrobione przez kreator laptopa.

#### E3.10 Dwa komputery naraz – konflikt (0.2.0)
- [ ] Odebrane
- **Tylko Ty:** łączenie zmian i pytanie sprawdzają `tests/sim/two-computers.test.ts` i `tests/fs/e3-data.test.ts`; prawdziwy OneDrive ze wstrzymaną synchronizacją – tylko Ty.
- **Jak sprawdzić:** na laptopie wstrzymaj synchronizację OneDrive, zmień notę tej samej prośby na obu komputerach,
  wznów synchronizację.
- **Oczekiwany efekt:** pasek „Jedna Twoja zmiana spotkała się ze zmianą z innego komputera” → „Pokaż” → „Zostaw moje”
  albo „Przyjmij…”; wybrana nota zostaje na obu komputerach.
- **Nie przechodzi, gdy:**
  - jedna zmiana znika po cichu, bez pytania;
  - po wyborze komputery pokazują różne noty;
  - w folderze zostaje kopia konfliktowa OneDrive (plik z nazwą komputera).

#### E3.12 Kopia przed aktualizacją (0.2.0)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/e3-data.test.ts` („kopia przed aktualizacją: raz na aktualizację…”). Ty: rzut oka.
- **Jak sprawdzić:** po aktualizacji otwórz `OneDrive\RegulatedDay\backups\aktualizacje\`.
- **Oczekiwany efekt:** jest plik `<stara>-do-<nowa>.zip` (np. `0.4.0-do-0.5.0.zip`), da się go otworzyć i są w nim
  `rd.json` oraz foldery danych.
- **Nie przechodzi, gdy:**
  - po aktualizacji brak pliku;
  - ZIP nie otwiera się albo jest pusty.

### E4a – timer i działania automatyczne

#### E4a.5 Sesja i nieusypianie komputera (0.3.0)
- [ ] Odebrane
- **Tylko Ty:** kto trzyma blokadę usypiania, sprawdza `tests/unit/power.test.ts`, a pomocnik – samotest w CI; `powercfg` na Twoim komputerze – tylko Ty.
- **Jak sprawdzić:** przy sesji kliknij „Zacznij”, później „Skończyłem”. W czasie sesji uruchom PowerShell jako
  administrator i wpisz `powercfg /requests`; powtórz po „Skończyłem”.
- **Oczekiwany efekt:** pasek pokazuje „Sesja tradingowa HH:MM · Zacznij · Odwołaj”, po „Zacznij” sesja biegnie,
  „Skończyłem” ją kończy. W czasie sesji `powercfg /requests` pokazuje „Regulated Day: sesja” w SYSTEM i EXECUTION,
  a w DISPLAY proces Regulated Day, gdy jesteś przy komputerze. Po „Skończyłem” tych wpisów nie ma.
- **Nie przechodzi, gdy:**
  - komputer usypia się albo wygasza ekran w czasie sesji, gdy przy nim jesteś;
  - w czasie sesji brak wpisów Regulated Day w `powercfg /requests`;
  - wpisy zostają po „Skończyłem” (komputer nie uśnie przez całą noc).

#### E4a.6 „Dalej?” bez odpowiedzi (0.3.0)
- [ ] Odebrane
- **Automatycznie:** `timer.test.ts` („„Dalej?” liczy się od zobaczenia…”). Ty: rzut oka.
- **Jak sprawdzić:** zostaw blok elastyczny po planowanym końcu przy oknie na wierzchu i nie odpowiadaj.
- **Oczekiwany efekt:** „Dalej?” z kropką. 30 min po jego zobaczeniu – „Dalej? (drugi raz)”. Po kolejnych 30 min blok
  kończy się sam, a w „Zrobione automatycznie” jest „dwa pytania bez odpowiedzi”.
- **Nie przechodzi, gdy:**
  - blok kończy się już po pierwszym pytaniu;
  - blok nie kończy się godzinę po zobaczeniu pierwszego pytania;
  - czas liczy się od planowanego końca zamiast od zobaczenia (np. okno było schowane do zasobnika, a koniec przyszedł
    godzinę po planowanym końcu bloku, nie po zobaczeniu pytania);
  - brak wpisu na liście „zrobione automatycznie”.

#### E4a.7 Koniec bloku po bezczynności (0.3.0)
- [ ] Odebrane
- **Automatycznie:** `timer.test.ts` („niezobaczone „Dalej?”…”, „próg bezczynności liczy wejście na wszystkich komputerach…”). Ty: rzut oka.
- **Jak sprawdzić:** blok elastyczny po planowanym końcu, okno schowane do zasobnika, 10 min bez myszy i klawiatury.
- **Oczekiwany efekt:** blok kończy się sam w chwili ostatniego ruchu myszy albo klawisza, ale nie wcześniej niż
  o planowanym końcu.
- **Nie przechodzi, gdy:**
  - koniec jest zapisany w chwili, gdy minęło 10 min, zamiast w chwili ostatniego wejścia;
  - koniec wypada przed planowanym końcem bloku;
  - blok się nie kończy.

#### E4a.8 Posiłek z dala od komputera (0.3.0)
- [ ] Odebrane
- **Automatycznie:** `timer.test.ts` („blok „poza komputerem” kończy się przy pierwszym użyciu…”). Ty: rzut oka.
- **Jak sprawdzić:** zacznij posiłek, odejdź od komputera na ponad 2 min, wróć i przez co najmniej 30 s pracuj w innym
  programie (np. Notatnik) – pisz albo przesuwaj mysz. Ruch myszy nad oknem Regulated Day to tylko wejście, nie koniec
  posiłku. Linia w pasku pojawia się do ok. 15 s po tych 30 s.
- **Oczekiwany efekt:** posiłek kończy się przy pierwszym użyciu komputera, a w pasku „Posiłek – po powrocie: Trwał do
  teraz · Skończył się o …”.
- **Nie przechodzi, gdy:**
  - posiłek trwa dalej po powrocie;
  - koniec jest zapisany w chwili odejścia, a nie powrotu;
  - po powrocie nie ma pytania.

#### E4a.9 Nieobecność w bloku pracy (0.3.0)
- [ ] Odebrane
- **Automatycznie:** `timer.test.ts` („nieobecność dłuższa niż próg…”). Ty: rzut oka.
- **Jak sprawdzić:** w bloku pracy odejdź na 40 min i wróć przed jego planowanym końcem.
- **Oczekiwany efekt:** blok biegnie dalej, a w pasku „nieobecność od …: Odliczyć nieobecność · Zakończyć w chwili
  odejścia · Zostawić”. Nieobecność odlicza się od razu, bez czekania na odpowiedź – pytanie służy tylko poprawce.
- **Nie przechodzi, gdy:**
  - blok skończył się w chwili odejścia, choć wróciłeś przed jego planowanym końcem;
  - po powrocie nie ma linii o nieobecności;
  - „Zakończyć w chwili odejścia” nie kończy bloku o godzinie odejścia.

#### E4a.11 Laptop – instalacja w nocy dopiero po 24 h (0.3.0)
- [ ] Odebrane
- **Tylko Ty:** regułę 24 h sprawdza `tests/unit/night-install.test.ts`; prawdziwą noc z dwoma komputerami – tylko Ty.
- **Jak sprawdzić:** przy najbliższym wydaniu (0.6.0) zostaw na noc włączony pierwszy komputer i laptop. Po dwóch nocach
  zajrzyj do `main.log` laptopa.
- **Oczekiwany efekt:** pierwszy komputer instaluje nową wersję pierwszej nocy (albo po „Zainstaluj teraz”). Laptop
  instaluje ją w nocy dopiero po 24 h jej działania na pierwszym; w jego `main.log` jest „instalacja w nocy: …”.
- **Nie przechodzi, gdy:**
  - laptop instaluje tej samej nocy co pierwszy komputer;
  - laptop nie instaluje po ponad 24 h działania nowej wersji na pierwszym;
  - instalacja startuje w dzień bez Twojego kliknięcia.

#### E4a.13 Rozpoznawanie zamknięcia i awarii (0.3.0, zmiana w 1.0.7 i 1.0.8)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/crash.test.ts` (zamknięcie Windows, wylogowanie, Menedżer zadań, instalator),
  `tests/unit/installer-close.test.ts`, `installer-quit.test.ts`, w CI też `tests/e2e/smoke.spec.ts`
  i `tests/update/scenarios.spec.ts` („ręcznie uruchomiony instalator…”, proces, który się nie zamyka). Ty: opcjonalnie.
- **Jak sprawdzić:** po kolei: zamknij Windows (z szybkim uruchamianiem), wyloguj się, zamknij aplikację w Menedżerze
  zadań, uruchom instalator ręcznie przy włączonej aplikacji (także tylko w zasobniku) i kliknij OK. Po każdym starcie
  zajrzyj do `main.log` (Ustawienia → „Otwórz logi”).
- **Oczekiwany efekt:** po zamknięciu Windows i wylogowaniu w logu „poprzednie uruchomienie: clean (…)” – w nawiasie
  „zamknięcie (system)” albo „inna sesja logowania (wylogowanie albo restart)”; po Menedżerze zadań „crash”. Po
  instalatorze (od 1.0.8) aplikacja znika w ciągu kilku sekund, w `main.log` „zamknięcie z zewnątrz…”, „zamknięte
  przez instalator” i „aplikacja zamknięta”, po starcie „clean (zamknięcie (installer))” albo „installer (…)”; obok
  instalatora nie pojawia się okno pomocnika instalacji, a `installer-check.log` nie powstaje. Gdy jednak pojawi się
  „Nie można zamknąć”, `logs\installer-check.log` ma listę procesów (bez nazwy konta), a `docs/vm/procesy.ps1` pokazuje
  to samo. Twardy reset daje „clean (inna sesja logowania …)” albo „unknown (znacznik życia nieczytelny)”, od 1.0.7
  nigdy „first (brak znacznika życia)” (H3), a w folderze danych aplikacji nie zostaje pusty `life.json`.
- **Nie przechodzi, gdy:**
  - „crash” po zwykłym zamknięciu Windows, wylogowaniu albo instalatorze;
  - „clean” po zamknięciu w Menedżerze zadań;
  - po instalatorze brak „aplikacja zamknięta” (zabita), obok niego okno pomocnika instalacji albo „Nie można zamknąć”
    bez listy w `installer-check.log`;
  - Windows czeka przy zamykaniu na Regulated Day („Ta aplikacja uniemożliwia zamknięcie”).

### E4b – pasek, ikona, cisza

#### E4b.10 Dźwięk (0.4.0)
- [ ] Odebrane
- **Tylko Ty:** kiedy gra dźwięk, sprawdza `widget-view.test.ts`; czy go słychać – tylko Ty.
- **Jak sprawdzić:** Ustawienia → Dźwięk włączony. Doprowadź blok do 5 i 0 min przed końcem. Powtórz w trybie „mniej
  pytań”.
- **Oczekiwany efekt:** cichy dźwięk 5 min i 0 min przed końcem bloku, na jednym komputerze. W „mniej pytań” cisza.
- **Nie przechodzi, gdy:**
  - przy włączonym dźwięku nic nie gra albo gra przy wyłączonym;
  - dźwięk gra w trybie „mniej pytań”;
  - dźwięk gra na dwóch komputerach naraz.

#### E4b.12 Pasek przeciągnięty za uchwyt (0.10.0)
- [ ] Odebrane — **do sprawdzenia w 1.26.1** – nie przechodził 15.11.2026 w 1.24.0: wciśnięcie nie dochodziło do strony paska (okno bez aktywacji),
  poprawka T1500 – przeciąganie zaczyna się też od ruchu z wciśniętym przyciskiem. **Wcześniej nie przechodzi (27.10.2026):** uchwyt ⠿ widać, ale po chwyceniu i ciągnięciu pasek nawet nie
  drgnie. E2E przeciąga z podstawionym kursorem (bez prawdziwej myszy Windows) i tego nie widzi – poprawka z testem
  prawdziwej myszy w CI na Windows, w jednym wydaniu z elementami E5 w pasku (D315).
- **Tylko Ty:** logikę miejsca sprawdzają testy (`placement.test.ts`), przeciąganie z podstawionym kursorem – E2E
  (`smoke.spec.ts`); prawdziwą mysz, drugi monitor i ponowne uruchomienie – tylko Ty.
- **Jak sprawdzić:** najedź na pasek pulpitu, chwyć uchwyt ⠿ przy lewej krawędzi i przeciągnij pasek na środek
  ekranu, puść. Potem przeciągnij go na drugi monitor (jeśli masz) i daleko poza krawędź ekranu. Zamknij aplikację
  z menu ikony i uruchom ją ponownie.
- **Oczekiwany efekt:** uchwyt widać tylko po najechaniu na pasek. Pasek idzie płynnie za kursorem, także przez
  granicę monitorów, i zostaje tam, gdzie go puścisz; przy krawędzi zatrzymuje się w obszarze ekranu (nie wchodzi na
  pasek zadań), a puszczony na granicy dwóch monitorów wsuwa się na ten, na którym jest jego środek. Po ponownym
  uruchomieniu stoi w tym samym miejscu. Samo kliknięcie uchwytu nic nie przestawia; puszczenie nie uruchamia żadnego
  przycisku paska.
- **Nie przechodzi, gdy:**
  - pasek „ucieka” od kursora, skacze albo zostaje w tyle o więcej niż chwilę;
  - po puszczeniu wraca na stare miejsce albo po ponownym uruchomieniu stoi gdzie indziej;
  - przeciągnięcie klika przycisk paska (Start, Pauza…) albo otwiera okno;
  - po chwyceniu pasek nawet nie drgnie – wtedy podaj godzinę próby: w `main.log` szukam „pasek: chwycony za uchwyt”;
  - po puszczeniu przycisku myszy pasek dalej jedzie za kursorem;
  - część paska wychodzi poza ekran albo na pasek zadań.

#### E4b.15 Kolory „cieplejsze” w pasku, ikonie i panelu (0.11.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/widget-view.test.ts` (kolory z zestawu), kontrast `tests/unit/theme.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** wystartuj blok pracy, potem posiłek; spójrz na pasek, ikonę przy zegarze i panel ikony.
- **Oczekiwany efekt:** kolory z zestawu „cieplejsze”: praca #E8A15A (pomarańcz), życie i opieka #C9A2D6 (lawenda),
  wolne #8CC4A8 (zieleń); kroki 15 · 5 · 0 min działają jak dotąd.
- **Nie przechodzi, gdy:** pasek albo ikona mają kolory „roboczego” zestawu z E0 albo pasek i ikona różnią się kolorem.

### E5 – logika E5 (prośby w dniu i warianty pod spodem)

#### E5.1 Aktualizacja do 0.5.0 (0.5.0)
- [ ] Odebrane
- **Automatycznie:** „Zainstaluj teraz” i instalację w nocy sprawdza CI na Windows (`tests/update/update-paths.spec.ts`), kopię przed aktualizacją `tests/fs/e3-data.test.ts`. Ty: rzut oka, że przyszła i dane są całe.
- **Jak sprawdzić:** nic nie rób – aktualizacja instaluje się w nocy; albo Ustawienia → Aktualizacje → „Zainstaluj
  teraz”. Po instalacji otwórz okno główne.
- **Oczekiwany efekt:** aplikacja uruchamia się sama po instalacji. U góry okna baner „Co nowego w wersji 0.5.0” z trzema
  punktami; ostatni mówi, że przyciski próśb, znacznik i panel wariantów pojawią się w pasku w następnej wersji. Plan
  dnia, prośby, szablony i ustawienia są takie jak przed aktualizacją.
- **Nie przechodzi, gdy:**
  - po instalacji aplikacja się nie uruchamia albo pokazuje baner „Aktualizacja … nie udała się” / „nie dokończyła się”;
  - „Co nowego” pokazuje starszą wersję albo nie pokazuje się przy pierwszym otwarciu okna po aktualizacji;
  - po aktualizacji brakuje danych: pusty plan dnia, zniknęły prośby lub szablony, kreator pyta o folder od nowa.

### E6a – logika E6, część 1 (czas do wyjaśnienia, rytuał pod spodem)

#### E6a.1 Aktualizacja do 0.6.0 (0.6.0)
- [ ] Odebrane
- **Automatycznie:** ścieżki aktualizacji sprawdza CI na Windows (`tests/update/update-paths.spec.ts`). Ty: rzut oka.
- **Jak sprawdzić:** aktualizacja przychodzi sama w nocy albo Ustawienia → Aktualizacje → „Zainstaluj teraz”; otwórz
  okno główne.
- **Oczekiwany efekt:** baner „Co nowego w wersji 0.6.0” z czterema punktami; ostatni mówi, że ekran rytuału i poranne
  niezamknięte dni pojawią się w jednej z następnych wersji. Plan, prośby i ustawienia jak przed aktualizacją.
- **Nie przechodzi, gdy:**
  - po instalacji aplikacja się nie uruchamia albo pokazuje baner „nie udała się” / „nie dokończyła się”;
  - „Co nowego” pokazuje starszą wersję albo nie pokazuje się przy pierwszym otwarciu okna;
  - po aktualizacji brakuje danych dnia, próśb albo szablonów.

#### E6a.2 Czas po bloku pracy, który skończył się sam (0.6.0, zmiana w 1.0.1)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/explain.test.ts` (koniec przerwą ponad 10 min, „Koniec pracy” = odpoczynek,
  energia bez zmian, twardy koniec nie mija). Ty: rzut oka przy okazji.
- **Jak sprawdzić:** wieczorem zostaw blok pracy po planowanym końcu przy oknie na wierzchu i nie odpowiadaj na „Dalej?”
  – po godzinie od zobaczenia blok kończy się sam. Dalej używaj komputera w innym programie (okno Regulated Day nie
  liczy się jako użycie), potem kliknij „Koniec pracy” (jest w pasku od razu po samoczynnym końcu bloku). Czas po bloku
  liczy się wstępnie jak odpoczynek, więc twardy koniec idzie razem z zegarem. Patrz na „Twardy koniec projektów”
  i pulę w „Dziś”.
- **Oczekiwany efekt:** dopóki używasz komputera po takim końcu, twardy koniec w „Dziś” przesuwa się na później (jak
  przy odpoczynku) i nie mija, bez powiadomienia. „Koniec pracy” niczego nie zaczyna – ten czas liczy się jak odpoczynek.
- **Nie przechodzi, gdy:**
  - w czasie używania komputera po takim końcu przychodzi powiadomienie „Twardy koniec projektów”;
  - twardy koniec w „Dziś” stoi w miejscu albo cofa się, choć używasz komputera po bloku pracy;
  - po samoczynnym końcu bloku w pasku nie ma „Koniec pracy”;
  - po „Koniec pracy” pasek zaczyna jakiś blok albo pokazuje pytanie o ten czas.

#### E6a.3 Czas po projekcie, który skończył się sam – powiadomienie o twardym końcu (0.6.0)
- [ ] Odebrane
- **Tylko Ty:** kiedy twardy koniec mija, sprawdza `explain.test.ts`; czy Windows pokazuje powiadomienie – tylko Ty.
- **Jak sprawdzić:** wieczorem, w dniu z niezebranym minimum projektów (na osi w „Dziś” linia „twardy koniec” przed porą
  snu; w sobotę, gdy minimum zebrano przed południem, twardy koniec to pora snu i komunikatu nie będzie). Zacznij blok
  „Projekty” tak, żeby jego planowany koniec wypadł przed twardym końcem (widać go w „Dziś”). Nie odpowiadaj na „Dalej?” –
  po godzinie od zobaczenia blok kończy się sam. Potem pracuj w innym programie (np. Notatnik), nie w oknie Regulated Day,
  aż minie godzina twardego końca.
- **Oczekiwany efekt:** w chwili twardego końca (przy pierwszym ruchu myszy albo klawiatury) raz przychodzi
  powiadomienie „Twardy koniec projektów”, a w „Dziś” twardy koniec jest minięty: jego godzina przestaje iść, a pula
  projektów to „0 min”.
- **Nie przechodzi, gdy:**
  - powiadomienia nie ma, choć używasz komputera po twardym końcu (przełącznik w Ustawieniach włączony);
  - powiadomienie przychodzi więcej niż raz;
  - powiadomienie przychodzi, gdy od dłuższej chwili nie ruszasz myszy ani klawiatury (dopiero przy powrocie).

### E6b – logika E6, część 2 (zamrażanie, proces w tle, CSV i przywracanie pod spodem)

#### E6b.1 Aktualizacja do 0.7.0 (0.7.0)
- [ ] Odebrane
- **Automatycznie:** ścieżki aktualizacji sprawdza CI na Windows (`tests/update/update-paths.spec.ts`). Ty: rzut oka.
- **Jak sprawdzić:** aktualizacja przychodzi sama w nocy albo Ustawienia → Aktualizacje → „Zainstaluj teraz”; otwórz
  okno główne.
- **Oczekiwany efekt:** baner „Co nowego w wersji 0.7.0” z czterema punktami; ostatni mówi, że ekrany rytuału, eksportu
  i przywracania pojawią się w jednej z następnych wersji. Dane jak przed aktualizacją, okno i pasek bez zmian.
- **Nie przechodzi, gdy:**
  - po instalacji aplikacja się nie uruchamia albo pokazuje baner „nie udała się” / „nie dokończyła się”;
  - „Co nowego” pokazuje starszą wersję;
  - rano pojawia się lista niezamkniętych dni albo cokolwiek o zamrażaniu.

#### E6b.2 Kopia dzienna z procesu w tle (0.7.0)
- [ ] Odebrane
- **Tylko Ty:** zadanie kopii sprawdzają `tests/fs/backup.test.ts` i `tests/unit/worker.test.ts`, start procesu w tle
  ze zbudowanej aplikacji – E2E; prawdziwą kopię w Twoim folderze w OneDrive widzisz tylko Ty.
- **Jak sprawdzić:** dzień po aktualizacji, po 12:00, przy włączonej aplikacji otwórz `OneDrive\RegulatedDay\backups\
  daily\`. Przy okazji: Menedżer zadań → zakładka Szczegóły albo Procesy, w trakcie robienia kopii.
- **Oczekiwany efekt:** jest plik z dzisiejszą datą (`RRRR-MM-DD.zip`), da się go otworzyć i są w nim `rd.json` oraz
  foldery danych. W Menedżerze zadań w czasie kopii widać proces „Regulated Day – zadania w tle”; po zamknięciu
  aplikacji („Zakończ” w zasobniku) go nie ma.
- **Nie przechodzi, gdy:**
  - po 12:00 (aplikacja włączona przez godzinę) nie ma dzisiejszej kopii, a w `main.log` jest „kopia zapasowa … nie
    powiodła się” albo „proces pomocniczy …”;
  - ZIP się nie otwiera albo jest pusty;
  - proces „Regulated Day – zadania w tle” zostaje po zamknięciu aplikacji.

### E6d – „Dane”: eksport CSV i kopie (0.13.0)

#### E6d.1 Eksport CSV (0.13.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e/screens.spec.ts` („Dane w Ustawieniach”), pliki `tests/unit/engine/csv.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** Ustawienia → „Dane” → zostaw zakres (bieżący miesiąc) → „Eksportuj…” → wskaż folder. Otwórz pliki w Excelu.
- **Oczekiwany efekt:** okno Windows pyta o folder; po wyborze komunikat „Zapisano 3 pliki CSV w …”; w folderze trzy pliki
  (bloki, prośby, check-iny) z polskimi datami i przecinkiem dziesiętnym, które Excel otwiera w kolumnach. Drugi eksport
  do tego samego folderu najpierw pyta „W tym folderze są już pliki eksportu … – zastąpić?” (D323): „Anuluj” zostawia
  stare pliki. Data bez roku w polu („1.10”) to najbliższy taki dzień do dziś, nie za rok.
- **Nie przechodzi, gdy:** pliki są w jednej kolumnie, brakuje któregoś z trzech, zakres „od” po „do” przechodzi albo
  drugi eksport nadpisuje pliki bez pytania.

#### E6d.3 Kopia – cały folder do nowego (0.13.0)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/restore.test.ts`. Ty: przy okazji (najlepiej na kopii, której nie potrzebujesz).
- **Jak sprawdzić:** „Cały folder do nowego…” → przeczytaj opis → „Wybierz folder i przywróć” → utwórz nowy pusty folder.
- **Oczekiwany efekt:** aplikacja pracuje w nowym folderze z danymi z kopii; Ustawienia pokazują nowy folder. Folder poza
  OneDrive – najpierw pytanie „Ten folder nie leży w OneDrive – inne komputery go nie zobaczą…” (D323). Folder z czymkolwiek
  w środku albo leżący w obecnym folderze danych – odmowa z komunikatem.
- **Nie przechodzi, gdy:** przywrócenie nadpisuje folder z danymi, aplikacja zostaje przy starym folderze albo folder
  poza OneDrive przechodzi bez pytania.

#### E6d.4 Baner przeniesienia na drugim komputerze (0.13.0)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/restore.test.ts` („przejście tego komputera”). Ty: tylko gdy zrobisz E6d.3 i masz laptopa.
- **Jak sprawdzić:** po E6d.3 na komputerze stacjonarnym otwórz aplikację na laptopie (w starym folderze).
- **Oczekiwany efekt:** u góry okna baner „Dane przeniesiono do … (komputer, data) · Przejdź · Nie teraz”, bez kropki
  w pasku, najpóźniej kilkanaście sekund po tym, jak OneDrive przyniesie znacznik; ścieżka to nowy folder w OneDrive
  laptopa (także gdy OneDrive leży tam w innym miejscu niż na stacjonarnym). „Przejdź” otwiera nowy folder; folder
  jeszcze bez danych – komunikat i laptop zostaje w starym. „Nie teraz” chowa baner do ponownego uruchomienia (D323).
- **Nie przechodzi, gdy:** laptop sam przechodzi do nowego folderu, ikona ma kropkę z tego powodu albo nieudane
  „Przejdź” zostawia laptopa bez folderu danych.

### E7c – ekrany gry, część 1: pokój, nagłówek „Dziś”, świętowanie (0.14.0)

#### E7c.2 Nagłówek „Dziś” i „+3 ♪” (0.14.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e/screens.spec.ts` („gra”), `tests/web/game-text.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w dniu gry popracuj zwykle; zatwierdź granicę, skończ blok, kliknij „Koniec pracy”.
- **Oczekiwany efekt:** obok pobudki „Passa 5 · 142 nuty · dziś +6 w toku”; gdy dzisiejsze nuty rosną, na chwilę
  „+3 ♪” (z „Animacjami” unosi się i znika, bez nich stoi kilka sekund). W pasku i ikonie nic z gry.
- **Nie przechodzi, gdy:** pasek albo ikona pokazują nuty czy passę, „+N ♪” miga albo zostaje na stałe, liczba nut nie
  zgadza się z pokojem.

### E7d – ekrany gry, część 2: „Strona B” i przegląd kalibracji (0.15.0)

#### E7d.2 Przegląd kalibracji – rano i w Ustawieniach (0.15.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e/screens.spec.ts` („kalibracja”), `tests/web/side-b-calibration.test.ts`,
  `tests/fs/game.test.ts` („odczuwany koszt”). Ty: przy okazji, gdy okres kalibracji się skończy.
- **Jak sprawdzić:** Ustawienia → „Kalibracja” (stan okresu); dzień po końcu okresu – plan poranny.
- **Oczekiwany efekt:** w Ustawieniach „Okres kalibracji trwa: N dni z 14”; po okresie rano karta „Otwórz przegląd ·
  Nie teraz” – „Nie teraz” chowa ją do jutra, po trzecim razie rano już nie pyta, a przegląd czeka w Ustawieniach.
  Przegląd: propozycje długości („Analiza: realny czas to ×1,25 planowanego” i bloki szablonów „1 h → 1 h 15 min”)
  i kosztów („głowa 2 → 3 …” z odczuwanym kosztem z rytuału obok), każda „Zatwierdź” albo „Pomiń”; zatwierdzona
  obowiązuje od dziś (szablon ma nową wersję od dziś), dni przeszłe bez zmian. „Zakończ przegląd” – w Ustawieniach
  „Przegląd zrobiony …”.
- **Nie przechodzi, gdy:** zatwierdzona zmiana działa wstecz, propozycje stosują się bez kliknięcia, po trzecim „Nie
  teraz” karta dalej wraca albo przegląd pokazuje identyfikatory zamiast nazw.

### E8b – poprawki danych i zegarów po przeglądzie E8 (0.17.0)

#### E8b.2 Aktualizacja do 0.17.0 – kopia i identyfikator (0.17.0)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/hub.test.ts` (kopia przed aktualizacją), `tests/unit/config.test.ts` (identyfikator
  Windows). Ty: rzut oka po aktualizacji.
- **Jak sprawdzić:** po aktualizacji do 0.17.0 zajrzyj do `backups\aktualizacje` i do `main.log`.
- **Oczekiwany efekt:** jest ZIP „…-do-0.17.0”; w `main.log` nie ma „nowy identyfikator komputera” ani „dane aplikacji
  skopiowane” (ten komputer zostaje sobą), a pasek i okno pokazują Twój dzień jak dotąd.
- **Nie przechodzi, gdy:** kopii brak, w logu jest „dane aplikacji skopiowane z innego komputera” albo dzisiejsze
  zdarzenia znikają.

### E8c – poprawki procesu głównego i aktualizacji po przeglądzie E8 (0.18.0)

#### E8c.1 Start z Windows w zasobniku po zmaksymalizowanym oknie (0.18.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e/smoke.spec.ts` („start z Windows w zasobniku”). Ty: rzut oka przy logowaniu.
- **Jak sprawdzić:** zmaksymalizuj okno główne, zamknij je krzyżykiem (do zasobnika), wyloguj się i zaloguj (autostart
  włączony).
- **Oczekiwany efekt:** po logowaniu okno główne się nie pokazuje – jest ikona i pasek; kliknięcie ikony → „Otwórz okno
  główne” otwiera je zmaksymalizowane.
- **Nie przechodzi, gdy:** po logowaniu okno główne wyskakuje na cały ekran albo po otwarciu nie jest zmaksymalizowane.

#### E8c.2 Kliknięcie powiadomienia „za 5 min” i Alt+F4 w panelu (0.18.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/placement.test.ts` (adres z linią), `tests/e2e/smoke.spec.ts` (Alt+F4). Ty: rzut oka
  przy najbliższej sesji.
- **Jak sprawdzić:** kliknij powiadomienie „… za 5 min”; potem w otwartym panelu naciśnij Alt+F4.
- **Oczekiwany efekt:** otwiera się panel przy ikonie z linią „Zacznij · Odwołaj” i podpisem „Otwarte z powiadomienia:
  …” z tekstem linii; Alt+F4 zamyka sam panel – ikona, pasek i okno działają dalej.
- **Nie przechodzi, gdy:** zamiast panelu otwiera się okno główne, podpis pokazuje identyfikator („wait:k3j…”) albo
  Alt+F4 zamyka całą aplikację.

#### E8c.3 Instalacja w nocy przy zablokowanym ekranie (0.18.0)
- [ ] Odebrane
- **Tylko Ty:** stan powiadomień przy blokadzie i nocne okno widzi tylko Twój komputer.
- **Jak sprawdzić:** gdy czeka nowa wersja, zostaw komputer na noc zablokowany (Win+L) i na zasilaniu z sieci.
- **Oczekiwany efekt:** rano działa nowa wersja; w `logs\update.log` jest instalacja „night”, a w `main.log` noc nie
  pisze „stan powiadomień: notPresent”.
- **Nie przechodzi, gdy:** wersja czeka rano mimo spełnionych warunków, a w logu jest „stan powiadomień: notPresent”.

### E8e – funkcje D325, część 1a (0.20.0)

#### E8e.1 Komunikat rezerwy w pasku (0.20.0)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/widget.test.ts` („komunikat rezerwy”, powiadomienie z linią). Ty: przy najbliższym zejściu
  puli do rezerwy.
- **Jak sprawdzić:** gdy pasek zmieni kolor na rezerwę, spójrz na pasek albo panel; kliknij „Zacznij” albo „nie dziś”.
- **Oczekiwany efekt:** linia „<Pula> na rezerwie – może 15 min regeneracji (<sposób>)? · Zacznij · nie dziś”; „Zacznij”
  zaczyna regenerację od razu, „nie dziś” chowa linię do końca dnia; kliknięcie powiadomienia o rezerwie otwiera panel
  na tej linii.
- **Nie przechodzi, gdy:** linii brak mimo koloru rezerwy (poza sesją i zajęciami), „Zacznij” nic nie zaczyna albo po
  „nie dziś” linia wraca tego samego dnia.

### E8f – funkcje D325, część 1b (0.21.0)

#### E8f.1 Odpowiedź „Posiłek” na pytanie o nieobecność (0.21.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/timer.test.ts` („czym była nieobecność”). Ty: przy najbliższym obiedzie w trakcie
  bloku pracy przy komputerze.
- **Jak sprawdzić:** w trakcie bloku pracy odejdź od komputera na obiad dłużej niż próg pytania (30 min); po powrocie
  w pasku przy pytaniu o nieobecność kliknij „Posiłek”.
- **Oczekiwany efekt:** blok pracy kończy się w chwili odejścia, obiad z planu jest odhaczony z czasami nieobecności,
  a na liście „zrobione automatycznie” jest „Posiłek zjedzony do …” z „Cofnij”.
- **Nie przechodzi, gdy:** nie ma przycisku „Posiłek”, blok pracy biegnie dalej albo obiad z planu zostaje niezaczęty.

### E8g – funkcje D325, część 2a (0.22.0)

#### E8g.4 Święta Wielkiej Brytanii w kalendarzu i pulsowanie paska (0.22.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/screens-022.test.ts`. **Tylko Ty:** pulsowanie na pasku pulpitu.
- **Jak sprawdzić:** kalendarz na sierpień 2027 (30.08); w Ustawieniach „Pulsowanie paska” włącz i poczekaj na 5 min
  przed końcem bloku.
- **Oczekiwany efekt:** 30.08.2027 z oznaczeniem „święto UK” i nazwą w podpowiedzi; pasek pulpitu przy 5 i przy 0 min
  pulsuje obwódką trzy razy i przestaje (z wyłączonymi animacjami – sam kolor; w trybie sesji nie pulsuje).
- **Nie przechodzi, gdy:** brak oznaczenia, pasek pulsuje bez końca, pulsuje mimo wyłączonego ustawienia albo
  przygasza tekst.

### E8h – funkcje D325, część 2b: komputery i synchronizacja (0.23.0)

#### E8h.1 Dźwięk na jednym komputerze (0.23.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/leader.test.ts` („dźwięk na jednym komputerze”). **Tylko Ty:** dwa komputery naraz.
- **Jak sprawdzić:** dźwięk włączony na obu komputerach, oba z aplikacją; pracuj na jednym do 5 min przed końcem bloku.
- **Oczekiwany efekt:** ton gra tylko na komputerze, przy którym pracujesz; na drugim cisza.
- **Nie przechodzi, gdy:** ton gra na obu albo na tym, którego nie używasz.

#### E8h.3 Ciche linie: OneDrive, zegar, „Brak zmian z …”, bateria (0.23.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/sync-lines.test.ts`, `tests/fs/widget.test.ts` („ciche linie komputerów”).
  **Tylko Ty:** OneDrive i bateria laptopa.
- **Jak sprawdzić:** na laptopie na baterii spójrz na pasek; zamknij OneDrive na ponad 5 min; uśpij drugi komputer na
  ponad 10 min (bez zamykania aplikacji).
- **Oczekiwany efekt:** raz dziennie „Oszczędzanie baterii może wstrzymać OneDrive · OK”; po 5 min „OneDrive nie działa
  na tym komputerze”; „Brak zmian z <komputer> od <godzina>”; wszystkie bez kropki i bez powiadomienia.
- **Nie przechodzi, gdy:** linia OneDrive pojawia się po krótkim restarcie OneDrive, linia baterii wraca po „OK” tego
  samego dnia albo linie mają kropkę.

### E8i – funkcje D325, część 2c: kopia zapasowa i niedostępny folder (0.24.0)

#### E8i.1 Ostrzeżenie o kopii zapasowej (0.24.0)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/service.test.ts` („stan kopii”), `tests/unit/sync-lines.test.ts`, `tests/fs/widget.test.ts`.
  Ty: rzut oka, gdy się zdarzy.
- **Jak sprawdzić:** po 12:00 zablokuj na chwilę plik w folderze danych (np. otwarty w programie, który go trzyma)
  i poczekaj na próbę kopii.
- **Oczekiwany efekt:** w pasku cicho „Kopia zapasowa się nie udała – następna próba za godzinę”; po udanej kopii linia
  znika. Po 3 dniach bez kopii w oknie u góry „Brak kopii zapasowej od …”.
- **Nie przechodzi, gdy:** błąd jest tylko w dzienniku, linia ma kropkę albo baner pojawia się przy świeżej kopii.

#### E8i.2 Niedostępny folder: „N zmian zapisze się” (0.24.0, zmiana w 1.0.5)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/folder.test.ts` („N zmian zapisze się”, „folder pod inną nazwą…”),
  `tests/fs/widget.test.ts` („folder danych pod inną nazwą…”).
  **Tylko Ty:** folder testowy na dysku wymiennym albo zmieniona nazwa folderu na chwilę.
- **Jak sprawdzić:** przy pracy na folderze testowym zmień nazwę folderu danych, kliknij „Start” bloku i jeszcze raz
  w pasku (np. „Pauza”), zamknij aplikację, przywróć nazwę i uruchom ją znowu.
- **Oczekiwany efekt:** pasek i okno: „N zmian zapisze się po powrocie folderu danych”, a N rośnie z każdym
  kliknięciem (np. „1 zmiana…”, potem „2 zmiany…”); przy wyjściu powiadomienie z tą liczbą („przy następnym starcie”);
  po powrocie folderu „Start” i kliknięcia są w nim.
- **Nie przechodzi, gdy:** „Start” zostaje odrzucony, aplikacja udaje zapis, liczby nie ma albo nie rośnie
  z kliknięciami, brak powiadomienia przy wyjściu albo zmiany giną po powrocie folderu.

### E8j – brzegi przed 1.0, część 1 (0.25.0)

#### E8j.1 Usunięcie rekordu zmienionego na innym komputerze (0.25.0)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/e3-data.test.ts` (A3-09). Ty: rzut oka przy dwóch komputerach.
- **Jak sprawdzić:** przy wyłączonym OneDrive na PC A usuń prośbę (albo rutynę), a na PC B zmień w tym czasie jej nazwę;
  włącz OneDrive na obu.
- **Oczekiwany efekt:** na PC A komunikat „Tego rekordu nie usunięto – w tym czasie zmieniono go na innym komputerze”,
  a okno pyta „Ten rekord usunąłeś tutaj, a na innym komputerze go w tym czasie zmieniono” z listą zmian („gdy
  usuwałeś: … / tam teraz: …”), „Usuń mimo to” i „Zostaw zmieniony”; wybór robi dokładnie to, co mówi.
- **Nie przechodzi, gdy:** rekord znika bez pytania, „Zostaw zmieniony” traci zmianę z PC B albo pytanie wraca po
  odpowiedzi.

#### E8j.2 Powiadomienie odrzucone przez Windows wraca raz (0.25.0)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/widget.test.ts` (A4-07). **Tylko Ty:** powiadomienia Windows.
- **Jak sprawdzić:** 6–7 min przed blokiem sesji (powiadomienie „za 5 min”) włącz pokaz slajdów w PowerPoincie albo
  grę na pełnym ekranie; po 2 min wyjdź z niego i wróć do komputera.
- **Oczekiwany efekt:** powiadomienie „… o 15:30” pokazuje się raz po wyjściu z pełnego ekranu, gdy blok jeszcze się
  nie zaczął.
- **Nie przechodzi, gdy:** powiadomienie nie wraca, pokazuje się dwa razy naraz albo wraca po kliknięciu „Zacznij”.

#### E8j.3 Logowanie w czasie sesji: komputer nie zasypia (0.25.0)
- [ ] Odebrane
- **Automatycznie:** CI Windows – `tests/update/helper.spec.ts` (potwierdzenie pomocnika), `tests/update/scenarios.spec.ts`
  („odłożono”), `tests/fs/service.test.ts` („Odcinam się” w pliku planu). **Tylko Ty:** usypianie i ekran.
- **Jak sprawdzić:** w czasie sesji z aktualizacją czekającą na instalację wyloguj się i zaloguj ponownie; potem
  w wierszu poleceń `powercfg /requests`.
- **Oczekiwany efekt:** aplikacja startuje i zostaje (ikona w zasobniku); zaraz po zalogowaniu na liście jest
  „Regulated Day: sesja albo zajęcia” (ekran i system), po chwili zostaje tylko żądanie pomocnika aplikacji; w dzienniku
  strażnika „pomocnik aplikacji potwierdził blokadę usypiania”. W „Odcinam się” strażnik nie trzyma niczego.
- **Nie przechodzi, gdy:** aplikacja nie startuje albo zamyka się po kilku sekundach, przez pierwszą minutę po
  logowaniu nie ma żadnego żądania, żądanie strażnika zostaje dłużej niż minutę albo pojawia się w „Odcinam się”.

### E8l – ekrany po decyzjach z odbioru w maszynie (1.0.4)

#### E8l.4 „Wstałeś później?” czeka na odpowiedź (1.0.4; od 1.22.0 – D488, jak 1.22-B.4)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/e3-plan.test.ts` (D337, D488). Ty: rano, raz.
- **Jak sprawdzić:** rano przy rutynie zaczętej samej kliknij „Cofnij” na liście „Zrobione automatycznie” i przeciągnij
  rutynę na osi o 30 min później; gdy pojawi się karta „Wstałeś później?”, przeciągnij rutynę z powrotem, zanim odpowiesz.
- **Oczekiwany efekt:** karta pojawia się po przesunięciu (nie przy samym pierwszym użyciu komputera) i zostaje do Twojej
  odpowiedzi (albo rytuału) z godziną, na którą przesunąłeś rutynę – powrót rutyny jej nie zabiera (D337).
- **Nie przechodzi, gdy:** karta pojawia się przy pierwszym użyciu komputera bez przesunięcia albo znika po przesunięciu
  rutyny z powrotem.

### E8m – pasek pulpitu, instalator, Windows po odbiorze w maszynie (1.0.6–1.0.8)

#### E8m.1 Pasek pulpitu nigdy nad oknami innych programów (1.0.6)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e/bar-windows.spec.ts` (ukryte WorkerW na szczycie, ponowienie po „failed”), samotest
  pomocnika (`windowOrderWrong`) – tylko CI na Windows. **Tylko Ty:** Twój pulpit, Eksplorator, Edge na pełnym ekranie.
- **Jak sprawdzić:** przy wyłączonym „Zawsze na wierzchu” otwórz i zmaksymalizuj Eksplorator, potem Edge na pełnym
  ekranie (F11); zminimalizuj oba.
- **Oczekiwany efekt:** pasek pulpitu nigdy nie jest widoczny nad Eksploratorem ani Edge; po ich zminimalizowaniu widać
  go nad pulpitem. Jeżeli pojawi się „Paska pulpitu nie udało się położyć pod oknami”, pasek wraca sam najpóźniej ok.
  5 min po komunikacie (bez „Pokaż pasek”), a w `helper.log` jest wpis „pasek: 8 górnych okien…”.
- **Nie przechodzi, gdy:** pasek widać nad oknem innego programu, po „nie udało się położyć” nie wraca sam w ciągu
  6 min przy odkrytym pulpicie albo w `helper.log` brak wpisu z oknami.

#### E8m.2 „Uruchamiaj z Windows” pokazuje stan i da się wyłączyć (1.0.7)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/autostart.test.ts`, w CI `tests/update/install.spec.ts` („Uruchamiaj z Windows…”).
  Ty: rzut oka.
- **Jak sprawdzić:** Ustawienia → „Uruchamiaj z Windows”: włącz, zamknij i otwórz Ustawienia; wyłącz; zajrzyj do
  Menedżera zadań → Aplikacje autostartu; wyłącz tam „Regulated Day” i otwórz Ustawienia.
- **Oczekiwany efekt:** po włączeniu przełącznik zostaje włączony także po ponownym otwarciu, a w Menedżerze zadań jest
  „Regulated Day” (włączone); po wyłączeniu wpis znika; wyłączony w Menedżerze zadań – Ustawienia mówią „wyłączone
  w Menedżerze zadań”, a start aplikacji go nie włącza z powrotem.
- **Nie przechodzi, gdy:** przełącznik wraca do „wyłączone”, wyłączenie zostawia wpis w Menedżerze zadań albo stan
  z Menedżera zadań nie jest widoczny.

### E8n – poprawki po ciągu F (1.0.9–1.0.10)

#### E8n.2 Linia twardego końca projektów w pasku (1.0.10)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/widget-view.test.ts` („twardy koniec”), `tests/fs/widget.test.ts` (linia
  i powiadomienie w „mniej pytań”, sesji, zajęciach, przy wyłączonym powiadomieniu). Ty: gdy się zdarzy.
- **Jak sprawdzić:** w dzień, w którym minimum regeneracji ledwo się mieści, pracuj nad projektem po jego twardym końcu
  (godzina w „Dziś” → „Twardy koniec projektów”) – projektem albo nauką po końcu pracy; spójrz na pasek. Innym razem to
  samo przy włączonym „mniej pytań”, potem kliknij „Jest lepiej”, dalej przy projekcie.
- **Oczekiwany efekt:** od minięcia twardego końca pasek ma linię „Twardy koniec projektów – regeneracja do snu” bez
  kropki, dopóki biegnie projekt (albo trwa czas do wyjaśnienia po nim); znika po końcu projektu albo po starcie innego
  bloku. Powiadomienie Windows przychodzi raz, jeśli jest włączone; w „mniej pytań” – sama cicha ikona w pasku, bez
  powiadomienia, także po „Jest lepiej” (D352, T544).
- **Nie przechodzi, gdy:** linii nie ma przy biegnącym projekcie po twardym końcu, linia ma kropkę albo przyciski,
  zostaje po końcu projektu, albo w „mniej pytań” albo po „Jest lepiej” przychodzi powiadomienie.

### E11 – import zjazdów z PDF (1.1.0)

#### E11.1 Import zjazdów z Twojego PDF (1.1.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/zjazdy-parse.test.ts`, `tests/unit/zjazdy-pdf.test.ts` (zmyślony PDF),
  `tests/e2e/zjazdy.spec.ts`. **Tylko Ty:** Twój PDF z uczelni (sprawdzony lokalnie przed wydaniem: 20 dni, 81 zajęć).
- **Jak sprawdzić:** Kalendarz → „Wczytaj PDF zjazdów” → wybierz harmonogram z uczelni. Przejrzyj listę; jeden dzień
  odznacz, w jednym wierszu zmień godzinę o +5 min; „Zapisz”; na pytanie o analizę tygodniową odpowiedz, jak chcesz.
- **Oczekiwany efekt:** lista ma wszystkie przyszłe soboty i niedziele zjazdów z rodzajem (TEAMS – zdalny, sala
  w budynku – stacjonarny), godzinami i „Przedmiot · forma”; dni minione i dziś są wyszarzone. Po „Zapisz” Kalendarz
  pokazuje zjazdy w zapisanych dniach (bez odznaczonego), toast „Zapisano N dni zjazdów · Cofnij” (D357, T546).
- **Nie przechodzi, gdy:** brakuje dnia albo zajęć z PDF, rodzaj dnia nie zgadza się z salami, zapisuje się dzień
  odznaczony albo coś zapisuje się bez „Zapisz”.

### J3b – rozsuwanie w „Tygodniu” (1.11.0)

#### J3b.3 Dzisiaj w zakresie, wymiana i dni minione (1.11.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/week-push.test.ts` (dzisiaj – wyzwalacz bez linii w pasku; dzień minięty bez
  rozsuwania), `tests/fs/widget.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** (1) w „Tygodniu” bieżącego tygodnia przeciągnij zakres obejmujący dzisiaj i jutro, nachodząc na blok
  elastyczny w każdym, „Dodaj”; zajrzyj do paska. (2) Dodaj blok pracy na dzisiaj po zatwierdzeniu granicy dnia (okienko
  wymiany). (3) Przeciągnij zakres z dniem minionym, „Dodaj”.
- **Oczekiwany efekt:** (1) dzisiaj i jutro rozsunięte, w „Tygodniu” jedna linia „Cofnij”; w pasku nie przybywa druga linia
  „Przesunięto … · Cofnij”, a znacznik wariantów zapala się tak jak po rozsunięciu w „Dziś”, gdy nadmiar wychodzi za
  granicę (D400). (2) Wymiana jak dotąd – dzisiejszy blok bez dodatkowego rozsuwania (D372); pozostałe dni zakresu
  rozsunięte. (3) Dzień minięty dostaje tylko nowy blok, bez przesuwania innych, z dotychczasowym ostrzeżeniem
  „… już minął”.
- **Nie przechodzi, gdy:** w pasku jest druga linia „Cofnij” po „Dodaj” z „Tygodnia”, znacznika wariantów nie ma mimo
  nadmiaru za granicą, dzisiejszy blok z wymiany dodatkowo przesuwa inne, albo w dniu minionym coś się przesuwa.

### J4 – domykanie luk (1.8.0)

#### J4.1 Luka po wcześniejszym końcu – „Przesuń resztę wcześniej” i „Cofnij” (1.8.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/gaps.test.ts`, `tests/fs/widget.test.ts` („domykanie luk w pasku”),
  `tests/e2e/bar-windows.spec.ts` („luka na pasku pulpitu”, CI na Windows). Ty: rzut oka przy zwykłej pracy.
- **Jak sprawdzić:** dziś zacznij blok elastyczny, po którym w planie stoi kolejny elastyczny (bez stałego między
  nimi), i skończ go „Skończyłem” albo „Dalej” co najmniej 10 min przed planowanym końcem. Spójrz na pasek pulpitu.
  Kliknij „Przesuń resztę wcześniej”, potem „Cofnij” w linii „Przesunięto …”. Przy kolejnej luce kliknij „Zostaw”.
  Innym razem po „Skończyłem” od razu kliknij „Start” następnego bloku; jeszcze innym – zapauzuj blok i go zaparkuj.
- **Oczekiwany efekt:** w pasku cicha linia (bez kropki, powiadomienia i dźwięku) „Luka 20 min · Przesuń resztę
  wcześniej · Zostaw” – o tyle „Przesuń” przesunie następny blok (bufor między kategoriami zostaje): najwyżej tyle, ile
  zwolnił wcześniejszy koniec i jeszcze nie minęło bez bloku (przerwa zaplanowana wcześniej zostaje); po „Dalej” i po
  „Start” następnego bloku – także gdy jego godzina minęła – luka przed blokiem za tym, który się właśnie zaczął (jego
  pauza tego nie zmienia, przedłużenie ją zmniejsza); po zaparkowaniu zapauzowanego bloku – luka najwyżej o
  niezrobioną część. „Przesuń” zapisuje
  nowe godziny bloków elastycznych do najbliższego stałego – żaden nie zaczyna się przed teraz; stały i bloki za nim,
  chronione (posiłek, regeneracja, rutyny) i zaczęte zostają – i daje linię „Przesunięto N bloków · Cofnij”; „Cofnij”
  przywraca godziny, a pytanie o tę lukę nie wraca. „Zostaw” – linia znika, plan bez zmian. Bez odpowiedzi linia znika
  sama, gdy zacznie się następny blok albo coś w luce – także blok dalszy niż następny, z pominięciem należnego (D368,
  D373, D375, D376).
- **Nie przechodzi, gdy:** pytanie o tę samą lukę przychodzi drugi raz (także po „Zostaw” i wcześniejszym starcie
  następnego bloku), „Zostaw” nie zamyka linii, linia ma kropkę albo daje powiadomienie, liczba w linii różni się od
  przesunięcia po „Przesuń”, po „Start” następnego bloku pytanie znika zamiast przejść na lukę za nim,
  „Przesuń” rusza blok stały, chroniony, zaczęty albo blok za stałym, któryś blok staje przed teraz, „Cofnij” nie
  przywraca wszystkich godzin, albo pasek pulpitu po kliknięciu wychodzi nad okna innych programów.

### J5 – „Ułóż pod energię” (1.10.0)

#### J5.1 „Ułóż pod energię” w „Przestaw plan” i „Cofnij” w pasku (1.10.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/energy-order.test.ts`, `tests/fs/widget.test.ts` („Ułóż pod energię” w pasku
  i z planu porannego), `tests/web/energy-order.test.ts`. Ty: rzut oka, gdy dzień ma taką kolejność.
- **Jak sprawdzić:** po check-inie, w dniu z niską energią (najniższa w prognozie poniżej 60), w którym przed blokiem
  stałym (sesja, zajęcia) stoją bloki elastyczne i regeneracja albo posiłek – a najdroższy blok (np. „Analiza”) stoi
  przy najniższej energii, po regeneracji – otwórz w pasku „⋯” → „Przestaw plan”. Kliknij „Ułóż pod energię – …”, potem
  „Cofnij” w linii „Przestawiono: …”.
- **Oczekiwany efekt:** w panelu wariant „Ułóż pod energię – najniższa energia dnia 50 → 56” (liczby z Twojego dnia:
  przed poniżej 60, różnica co najmniej 5), pod nim lista zmian kolejności („Analiza 10:00 → 09:00”, każdy blok, który
  zmienia miejsce), a obok „Zostaw plan” (albo – gdy jest znacznik wariantów – przed jego „Zostaw”). Kliknięcie od razu
  zmienia godziny w „Dziś” tylko w obrębie tej przerwy między blokami stałymi; mogą się przestawić także regeneracja,
  posiłek i rutyny (D377), a blok stały, zaczęty i zakotwiczony stoją tam, gdzie stały; wykres energii w „Dziś”
  pokazuje wyższe minimum. W pasku na 15 min „Przestawiono: Ułóż pod energię – … · Cofnij”; „Cofnij” przywraca godziny
  sprzed zmiany (D369, D374, D377, D313). Gdy panel otworzył znacznik („◆ warianty”, np. koniec pracy za granicą), po
  „Ułóż pod energię” znacznik zostaje, póki plan dalej się nie mieści (T614). Przed zatwierdzeniem granicy wariant może
  przesunąć koniec pracy za proponowaną granicę (np. regeneracja przed pracą), ale nie za maksimum dnia; po zatwierdzeniu –
  nie za zatwierdzoną granicę (D378). Gdy plan jest już tak ułożony (np. zmieniony na drugim komputerze), wybór „Ułóż pod
  energię” zamyka panel z uwagą „Plan już jest tak ułożony.” i niczego nie zmienia; „Skróć” albo „na jutro” w takim planie
  zamyka znacznik jak dotąd, bez tej uwagi (D379).
- **Nie przechodzi, gdy:** wariant przesuwa blok stały, zaczęty albo zakotwiczony, przenosi blok za blok stały albo
  przed niego z innej przerwy, zmienia długość któregoś bloku, liczby w etykiecie różnią się od minimum energii po
  zmianie, lista zmian nie zgadza się z „Dziś”, „Cofnij” nie przywraca wszystkich godzin, znacznik znika po „Ułóż pod
  energię”, choć plan dalej się nie mieści, po zatwierdzeniu granicy wariant przesuwa koniec pracy za nią, przed
  zatwierdzeniem – za maksimum dnia, przyciski panelu są węższe niż przed 1.10.0, albo pasek pulpitu po kliknięciu
  wychodzi nad okna innych programów.

### SNT6 – wyszukiwarka Ctrl K (1.7.0)

#### SNT6.3 Polecenia, ostatnio wybrane i gdzie Ctrl K nie działa (1.7.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/search-palette.test.ts`, `tests/e2e/search.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** otwórz Ctrl K bez wpisywania; wybierz „Jutro”, potem „Wczoraj”, „Rytuał”, „Nowy blok”, „Nowa
  prośba”. Otwórz Ctrl K jeszcze raz. W edytowanym polu (np. nazwa szablonu) wpisz coś i od razu Ctrl K. Otwórz okno
  dialogowe (np. „Zmień typ dnia”) i naciśnij Ctrl K. Esc i kliknięcie obok okna wyszukiwania.
- **Oczekiwany efekt:** puste pole – do 5 ostatnio wybranych wyników i polecenia; „Jutro”/„Wczoraj” tylko otwierają ten
  dzień, „Rytuał” przewija „Dziś” do rytuału, nic się nie przenosi; „Nowy blok” i „Nowa prośba” jak Ctrl N; w polu
  wpis zostaje zapisany, potem otwiera się wyszukiwarka; nad oknem dialogowym Ctrl K nic nie robi; Esc i klik obok
  zamykają (D387).
- **Nie przechodzi, gdy:** „Jutro” przenosi bloki, wpis w polu ginie, wyszukiwarka otwiera się nad oknem dialogowym,
  albo pasek pulpitu reaguje na Ctrl K.

### SNT3 – Markdown w notatkach bloków (1.9.0)

#### SNT3.2 Stara notatka otwiera się i zapisuje bez zmian (1.9.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/note-markdown.test.ts` („stara notatka …”), `tests/web/note-property.test.ts`. Ty: rzut oka
  na prawdziwych danych.
- **Jak sprawdzić:** otwórz blok z notatką sprzed aktualizacji (kilka linii, ścieżka w rodzaju `C:\Users\…`, adres
  strony, gwiazdki albo podkreślniki w tekście). Najpierw tylko otwórz i zamknij panel; potem dopisz słowo na końcu
  i kliknij obok. Zajrzyj do notatki w kafelku osi i w historii (wersja przed edycją i po niej).
- **Oczekiwany efekt:** samo otwarcie niczego nie zapisuje; po dopisaniu słowa reszta notatki zostaje w pliku co do znaku –
  każdy Enter dalej jest nową linią, ukośniki w ścieżce zostają, `*x*` i `_x_` zapisują się bez zamiany (T6324);
  kafelek osi i historia pokazują zwykły tekst jak dotąd. W edytorze pary `*x*` / `_x_` mogą wyglądać jak kursywa –
  notatka to Markdown (D388), to nie błąd. (opis poprawiony 1.70.0 po odbiorze maszynowym)
- **Nie przechodzi, gdy:** znikają puste linie albo łamania, z ścieżki znikają ukośniki, w zapisanej notatce `_x_` zmienia
  się w `*x*` albo znikają gwiazdki / podkreślniki, fragment tekstu staje się blokiem kodu, albo w kafelku osi widać
  znaczniki zamiast tekstu.

#### SNT3.3 Link, „Powiększ” i limit 10 000 znaków (1.9.0)
- [ ] Odebrane
- **Tylko Ty:** otwarcie przeglądarki i drugi komputer ze starszą wersją. Automatycznie: `tests/unit/note-limit.test.ts`,
  `tests/web/note-editor-limit.test.ts`, `tests/e2e/note.spec.ts` („Powiększ”).
- **Jak sprawdzić:** wpisz adres `https://…` i kliknij go; dodaj link przyciskiem „Link” z adresem `ftp://…`. Kliknij
  „Powiększ”, popisz, naciśnij Tab kilka razy, potem Esc. Wklej długi tekst (ponad 2000 znaków); jeśli drugi komputer
  ma jeszcze wersję sprzed 1.9.0 i jest obecny w folderze danych – spójrz pod notatkę.
- **Oczekiwany efekt:** link http/https otwiera domyślną przeglądarkę, inny adres zostaje tekstem; „Powiększ” rozwija
  notatkę na całe okno z tym samym tekstem i kursorem, Tab krąży po przyciskach i tekście, Esc albo „Pomniejsz” wraca;
  od 9000 znaków licznik „x z 10 000”, dłuższego tekstu nie da się wkleić; przy starszym komputerze napis „Notatka ma
  ponad 2000 znaków – na komputerze … ze starszą wersją aplikacji zostanie obcięta.” (D388).
- **Nie przechodzi, gdy:** link otwiera się w oknie aplikacji albo nic się nie dzieje bez komunikatu, „Powiększ” gubi
  tekst albo Tab wychodzi do pól pod nakładką, notatka po 2000 znakach jest obcięta na tym komputerze, albo ostrzeżenie
  nie pojawia się przy starszym komputerze.

### HKU1 – wydarzenia całodniowe i wielodniowe (1.13.0)

#### HKU1.5 Podpis wydarzenia na pasku pulpitu (1.13.0)
- [ ] Odebrane
- **Tylko Ty:** wygląd paska na Twoim pulpicie. Automatycznie: `tests/unit/bar-all-day.test.ts`,
  `tests/web/bar-render.test.ts`, `tests/e2e/allday.spec.ts` (podpis i ta sama wysokość po najechaniu).
- **Jak sprawdzić:** z wydarzeniem na dziś o długim tytule (ponad 20 znaków) i drugim wydarzeniem spójrz na pasek
  pulpitu; najedź na podpis; uruchom blok, potem prośbę; usuń oba wydarzenia.
- **Oczekiwany efekt:** z lewej strony paska kropka w kolorze i tytuł skrócony do ok. 20 znaków z „+1”; po najechaniu
  pełne tytuły w tym samym wierszu, pasek nie zmienia wysokości ani położenia; podpis zostaje przy biegnącym bloku
  i prośbie; bez wydarzeń pasek wygląda jak przed 1.13.0 (D405).
- **Nie przechodzi, gdy:** podpis wypycha przyciski paska, pasek skacze albo rośnie po najechaniu, podpis znika przy
  prośbie, albo po usunięciu wydarzeń zostaje puste miejsce.

### L2 – „Sprawy” zamiast „Próśb” (1.14.0)

#### L2.4 Win+Alt+N: okienko „Do skrzynki” na wierzchu tylko na skrót; skrót w Ustawieniach (1.14.0)
- [ ] Odebrane
- **Tylko Ty:** okienko nad innymi aplikacjami i skrót globalny widać tylko na pulpicie. Testy sprawdzają logikę i
  rejestrację skrótu (`tests/unit/quick-window.test.ts`, `tests/e2e/quick.spec.ts`), a prawdziwe naciśnięcie z oknem na
  wierzchu – `tests/e2e/quick-windows.spec.ts` w CI na Windows; Twojego układu klawiatury i innych programów nie widzą.
- **Jak sprawdzić:** z innego programu (np. przeglądarki) naciśnij Win+Alt+N, wpisz tytuł, Enter. Naciśnij znów i Esc.
  Przez kilka minut pracy w aplikacji obserwuj, czy okienko samo się nie pojawia. W Ustawieniach, „Ten komputer”, zmień
  skrót, wyłącz go i włącz z powrotem; wpisz skrót zajęty przez inny program, jeśli taki masz.
- **Oczekiwany efekt:** okienko wychodzi nad inne okna z fokusem tylko na skrót; Enter zapisuje zadanie do Skrzynki i
  okienko znika, Esc zamyka bez zapisu; po zamknięciu nie zostaje nad innymi oknami. Na polskim układzie pisanie „ń” nie
  wywołuje okienka. Pole w Ustawieniach przyjmuje „Win+Alt+N”, odrzuca zły skrót z powodem, wyłączenie zostawia Twój skrót,
  a zajęty przez inny program daje uwagę „Skrót zajęty przez inny program”.
- **Nie przechodzi, gdy:** okienko pojawia się bez skrótu albo zostaje nad oknami po zamknięciu, skrót nie działa po
  zmianie w Ustawieniach, „ń” wywołuje okienko, albo zajęty skrót nie ma uwagi.

#### L2.6 Dwa komputery – jedno pytanie „Zadanie zrobione?”; stare prośby po aktualizacji (1.14.0)
- [ ] Odebrane
- **Tylko Ty:** synchronizacja przez OneDrive i Twoje prawdziwe dane próśb – testy używają kopii folderu i symulatora
  (`tests/fs/cases.test.ts`: pliki sprzed „Spraw” czytają się bez utraty pól), nie Twojego OneDrive.
- **Jak sprawdzić:** przed aktualizacją zrób kopię folderu danych albo zostaw ją z automatycznej kopii. Po aktualizacji do
  1.14.0 otwórz „Sprawy” i porównaj z tym, co było w „Prośbach”. Na drugim komputerze (starszym lub nowym) przy zakończonym
  bloku zadania obserwuj pasek obu komputerów; odpowiedz na jednym.
- **Oczekiwany efekt:** prośby „w kolejce” są w Skrzynce, „w planie” – w „Dziś” (dzisiejszy blok) albo „W tym tygodniu”,
  „zrobione” i „porzucone” – w „Zrobione” (porzucone z dopiskiem), z osobą, szacunkiem i notatką bez zmian. Pytanie
  „Zadanie zrobione?” jest na obu komputerach to samo i znika z obu po odpowiedzi (drugi najwyżej po minucie); nie ma
  podwójnego. Komputer ze starszą wersją widzi zadanie jak prośbę „osoba: ?”, niczego nie gubiąc.
- **Nie przechodzi, gdy:** któraś prośba zniknęła albo straciła pole, trafiła na złą listę, pytanie pojawia się dwa razy lub
  wraca po odpowiedzi na drugim komputerze, albo starsza wersja gubi dane zadania.

### SNT4 – załączniki i linki w blokach (1.15.0)

#### SNT4.1 Plik z Eksploratora na panel bloku i kafelek osi (1.15.0)
- [ ] Odebrane
- **Tylko Ty:** przeciąganie z Eksploratora Windows (testy: `tests/web/attach-drop.test.ts`, `attach-timeline.test.ts`,
  `tests/fs/attachments.test.ts`, E2E `attachments.spec.ts` przez „Dołącz plik…”).
- **Jak sprawdzić:** w „Dziś” kliknij blok, przeciągnij z Eksploratora jeden plik PDF na panel bloku, potem dwa pliki
  naraz (PDF i zrzut ekranu PNG) na kafelek innego bloku na osi. Upuść plik obok panelu, w pustym miejscu okna. Otwórz
  folder danych → `attachments`.
- **Oczekiwany efekt:** kafelek podświetla się przy przeciąganiu; w sekcji „Załączniki” pozycje z nazwą i rozmiarem
  (KB/MB), PNG z miniaturą; na kafelku 📎1 i 📎2; w `attachments` folder na każdy plik z jego kopią, oryginał na pulpicie
  bez zmian; upuszczenie obok niczego nie robi; przeciąganie bloków i ich krawędzi działa jak dotąd (D410).
- **Nie przechodzi, gdy:** okno przechodzi na podgląd pliku po upuszczeniu, plik nie trafia do `attachments`, znaczek
  📎 nie pojawia się, albo przeciągnięcie bloku po osi przestaje działać.

#### SNT4.2 Linki – „Dodaj link”, Ctrl V, przeciągnięcie z przeglądarki, tytuł ze strony (1.15.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa przeglądarka i sieć (testy: `tests/unit/link-fetch.test.ts`, `attachments.test.ts` – parser,
  adresy; E2E – link z domeną bez sieci).
- **Jak sprawdzić:** w panelu bloku „Dodaj link”, wpisz `github.com/Clatir/RegulatedDay`, Enter. Skopiuj adres strony
  z przeglądarki, kliknij kafelek bloku i Ctrl V (poza polem notatki). Przeciągnij link z paska adresu przeglądarki na
  kafelek. Wpisz w „Dodaj link” `javascript:alert(1)`. Kliknij nazwę linku i ją zmień. Ctrl V adresu w polu notatki.
- **Oczekiwany efekt:** link dodaje się od razu z domeną, po chwili dostaje tytuł i ikonę strony; Ctrl V i przeciągnięcie
  dodają link; `javascript:` daje komunikat i nic nie dodaje; zmieniona nazwa zostaje; w notatce Ctrl V wkleja zwykły
  tekst (D410).
- **Nie przechodzi, gdy:** tytuł nigdy się nie pojawia dla zwykłej strony (np. github.com, google.com), `javascript:`
  albo `file:` zostaje dodany, albo Ctrl V w notatce dodaje link zamiast tekstu.

#### SNT4.3 Otwieranie – plik, program w folderze, „Otwórz wszystko” (1.15.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/attachments.test.ts` (lista programów, adresy), `tests/fs/attachments.test.ts`
  (ścieżka w `attachments/<id>/`). Ty: rzut oka.
- **Jak sprawdzić:** kliknij PDF, potem link, potem dołącz mały `.exe` (np. instalator) i go kliknij. W bloku z trzema
  załącznikami „Otwórz wszystko (3)”. Przy pliku „Pokaż w folderze”.
- **Oczekiwany efekt:** PDF w domyślnym programie, link w przeglądarce; `.exe` ma dopisek „Program – kliknięcie pokaże go
  w folderze.” i otwiera Eksplorator z zaznaczonym plikiem, nic się nie uruchamia; „Otwórz wszystko” otwiera wszystkie
  (D410).
- **Nie przechodzi, gdy:** `.exe` (albo `.bat`, `.msi`) się uruchamia, link otwiera się w oknie aplikacji, albo
  „Otwórz wszystko” otwiera tylko pierwszy.

#### SNT4.5 Załącznik na drugim komputerze (1.15.0)
- [ ] Odebrane
- **Tylko Ty:** OneDrive i dwa komputery (testy: `tests/fs/attachments.test.ts` – plik po rekordzie, brak pliku).
- **Jak sprawdzić:** na komputerze A dołącz zdjęcie (kilka MB) do bloku. Od razu otwórz ten blok na komputerze B,
  potem jeszcze raz po zsynchronizowaniu OneDrive.
- **Oczekiwany efekt:** na B najpierw pozycja z dopiskiem „Plik jeszcze nie dotarł z drugiego komputera (OneDrive).”,
  kliknięcie daje komunikat, nie błąd; po dotarciu pliku dopisek znika, jest miniatura i plik się otwiera (D410).
- **Nie przechodzi, gdy:** na B nie ma pozycji wcale, kliknięcie przed dotarciem daje błąd albo zawiesza aplikację,
  albo po dotarciu dopisek zostaje.

### SNT5 – kroki bloku i zadania (1.16.0)

#### SNT5.4 Pasek pulpitu: „☐ krok · krok 1/4” z ptaszkiem, „Wszystkie kroki ✓” (1.16.0)
- [ ] Odebrane
- **Tylko Ty:** pasek na prawdziwym pulpicie (kliknięcie bez klawiszy, nad innymi oknami) – testy sprawdzają widok i
  odhaczenie w atrapie pomocnika (`tests/web/steps.test.ts`, `tests/e2e/steps.spec.ts`), nie Twojego pulpitu.
- **Jak sprawdzić:** zaplanuj blok z trzema krokami i uruchom go („Start”). Zminimalizuj okno główne. Na pasku pulpitu kliknij
  ptaszek przy kroku, potem przy następnym i ostatnim. Powtórz w trybie „Odcinam się” (linia kroku znika) i z blokiem w tle.
- **Oczekiwany efekt:** pasek pokazuje „☐ <pierwszy nieodhaczony krok> · krok 1/3” z ptaszkiem; klik odhacza krok i od razu
  pokazuje następny, bez dźwięku i bez kropki; po ostatnim jest „Wszystkie kroki ✓” bez ptaszka; w oknie głównym ten sam
  krok jest odhaczony; w „Odcinam się” i dla bloku w tle linii kroku nie ma.
- **Nie przechodzi, gdy:** ptaszek nic nie robi albo odhacza inny krok, pasek gra dźwięk, po ostatnim kroku nadal pokazuje
  ptaszek, linia kroku jest widoczna w „Odcinam się”, albo pasek wychodzi nad inne okna bez „Zawsze na wierzchu”.

#### SNT5.5 Dwa komputery – odhaczenia z obu zostają (1.16.0)
- [ ] Odebrane
- **Tylko Ty:** synchronizacja przez OneDrive między dwoma komputerami – testy używają kopii folderu i symulatora
  (`tests/fs/steps.test.ts`, `tests/unit/engine/steps*.test.ts`: odhaczenia liść po liściu, kopia konfliktowa łączy je sumą).
- **Jak sprawdzić:** na obu komputerach otwórz ten sam dzień z blokiem z czterema krokami. Na pierwszym odhacz krok 1, na
  drugim krok 3 (zanim OneDrive zsynchronizuje). Poczekaj na synchronizację i obejrzyj panel bloku na obu komputerach. Potem
  na jednym zmień tytuł kroku 2, na drugim dodaj krok.
- **Oczekiwany efekt:** na obu komputerach odhaczone są kroki 1 i 3 (odhaczenia z obu zostają), bez pytania o konflikt;
  zmiana tytułu i nowy krok też łączą się bez pytania (zmiany różnych kroków nie kolidują).
- **Nie przechodzi, gdy:** któreś odhaczenie znika, aplikacja pyta o konflikt przy samych odhaczeniach, albo zmiany różnych
  kroków kończą się kopią konfliktową.

#### SNT5.6 Plik albo link przeciągnięty na okno aplikacji nic nie psuje (1.16.0)
- [ ] Odebrane
- **Tylko Ty:** przeciąganie z Eksploratora i przeglądarki na prawdziwe okna – testy sprawdzają blokadę nawigacji okien
  (`tests/unit/windows-navigation.test.ts`), nie Twój pulpit.
- **Jak sprawdzić:** przeciągnij plik z Eksploratora (np. obraz lub PDF) na okno główne, na okienko „Do skrzynki” (Win+Alt+N)
  i na panel ikony. Przeciągnij na okno główne link z przeglądarki.
- **Oczekiwany efekt:** okno zostaje na swojej stronie – nic się nie otwiera ani nie zastępuje strony aplikacji; skróty i
  przyciski działają dalej.
- **Nie przechodzi, gdy:** okno pokazuje przeciągnięty plik albo stronę zamiast aplikacji, robi się pusta po upuszczeniu,
  albo trzeba zrestartować aplikację.

## Wszystkie punkty

### SNT4b – załączniki przy usuwaniu szablonu i serii (1.18.0)

#### SNT4b.3 Usunięcie z konfliktem nie gubi załączników (Tylko Ty – OneDrive) (1.18.0)
- [ ] Odebrane
- **Tylko Ty:** dwa komputery przez OneDrive – testy symulują zmianę z drugiego komputera w kopii folderu danych (`tests/fs/attachments.test.ts`: szablon zapisany po zmianie z innego komputera – „Cofnij” jest, zmiana szablonu z innego komputera zostawia załączniki, rekord czeka na pytanie). Prawdziwego konfliktu OneDrive i jego pytania testy nie widzą.
- **Jak sprawdzić:** na komputerze A usuń z szablonu blok z załącznikiem (zanim OneDrive zsynchronizuje). Na komputerze B zmień inny blok tego samego szablonu. Poczekaj na synchronizację i obejrzyj pytanie o konflikt na A. Odpowiedz zgodnie z pytaniem (raz zostaw zmianę z A, potem z B – na osobnych szablonach) i sprawdź załącznik w koszu oraz w dniach tego szablonu.
- **Oczekiwany efekt:** załączniki czekają razem ze zmianą: przed odpowiedzią na pytanie nie znikają osobno z jednego komputera; po odpowiedzi załącznik usuniętego bloku jest w koszu z „Cofnij”, a załącznik zostawionego bloku zostaje; nic nie przepada po drodze.
- **Nie przechodzi, gdy:** załącznik znika na jednym komputerze przed odpowiedzią na pytanie; po odpowiedzi blok ma załącznik, którego nie ma ani w dniu, ani w koszu, albo odwrotnie; aplikacja nie pyta o konflikt przy samym usunięciu z załącznikiem; pozycja „Plik jeszcze nie dotarł” zostaje na stałe.

---

### SNT1 – widoki „Tydzień · 3 dni · Agenda”, krzywa, przeciąganie, miesiąc (1.18.0)

#### SNT1.6 Miesiąc – do 3 pasków, „+N”, kropka obciążenia w trzech odcieniach (1.18.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/month-cells.test.ts` (do trzech pasków, „+N”, dzień bez niczego, kropka obciążenia ze zdaniem „Praca … z …”, kolor dnia zostaje), `tests/unit/engine/multi-day.test.ts` (progi obciążenia: poniżej 80 %, 80–100 %, powyżej 100 % budżetu; komórka: najpierw całodniowe, potem stałe bloki; „+N” liczy wszystko, czego nie widać), `tests/fs/multi-day.test.ts` (miesiąc: bloki stałe bez sesji i obciążenie wobec budżetu). E2E `tests/e2e/week.spec.ts` („Miesiąc” – paski i „+N”). Ty: rzut oka.
- **Jak sprawdzić:** w widoku miesiąca znajdź dzień z trzema blokami stałymi, dzień z pięcioma blokami (także sesją) i dzień bez niczego. Znajdź dzień z pracą powyżej budżetu i dzień z pracą poniżej 80 %. Najedź myszą na kropkę, potem na komórkę z „+N”.
- **Oczekiwany efekt:** w komórce są najwyżej trzy paski: najpierw wydarzenia całodniowe, potem stałe bloki po godzinie; reszta bloków dnia, także elastycznych i sesji, jako „+N” (od 1.18.1 wolne paski dostają bloki elastyczne – SNT1.8); dzień bez bloków nie ma pasków ani „+N”; kropka obciążenia ma trzy odcienie (poniżej 80 %, 80–100 %, powyżej 100 % budżetu) i zdanie „Praca … z …”; dzień bez pracy nie ma kropki; kolor typu dnia zostaje.
- **Nie przechodzi, gdy:** w komórce jest więcej niż trzy paski; „+N” nie liczy elastycznych albo sesji; kropka ma inną liczbę odcieni albo nie zmienia się przy progach; dzień bez bloków ma kropkę albo „+N”; komórka dnia z sąsiedniego miesiąca pokazuje bloki (ma pokazać tylko wydarzenia całodniowe).

#### SNT1.7 Przeniesienie przy zmianie z drugiego komputera – blok nigdy nie znika z obu dni (Tylko Ty – OneDrive) (1.18.0)
- [ ] Odebrane
- **Tylko Ty:** dwa komputery przez OneDrive – testy symulują konflikt na kopii plików dni (`tests/web/week-move.test.ts`: cel albo źródło w konflikcie – pytanie, źródło czeka, blok w swoim dniu; `tests/fs/multi-day.test.ts`: właściciel w konflikcie nie kładzie niczego, T960). Prawdziwej synchronizacji OneDrive testy nie widzą.
- **Jak sprawdzić:** na komputerze A przeciągnij blok z wtorku na środę, zanim OneDrive zsynchronizuje. Na komputerze B w tym samym czasie zmień ten blok we wtorek (np. tytuł) albo przenieś go na czwartek. Poczekaj na synchronizację. Obejrzyj wtorek i środę na obu komputerach.
- **Oczekiwany efekt:** blok jest w jednym dniu na obu komputerach i nigdy nie zniknął z obu; przy konflikcie aplikacja pyta, a do czasu odpowiedzi źródło czeka z blokiem w swoim dniu; po odpowiedzi blok zostaje w jednym dniu, bez kopii konfliktowej przy samym przeniesieniu.
- **Nie przechodzi, gdy:** blok znika z obu dni na którymkolwiek komputerze; po synchronizacji blok jest w dwóch dniach bez pytania; aplikacja pyta o konflikt bez przyczyny albo zawiesza się; „Cofnij” nie przywraca bloku w jego dniu.

#### SNT1.9 Nazwa bloku (1.19.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/block-name.test.ts` (pole „Nazwa” pierwsze w panelu, nad „Kategorią”, z podpowiedzią i limitem 120 znaków; wpis zapisuje nazwę bez spacji na brzegach; puste i same spacje – bez nazwy; nowy blok – kursor w polu, Enter dodaje blok z nazwą (jedna blokada zapisu z „Dodaj”), w istniejącym tylko zatwierdza; nowy blok „Szablonów” – kursor w polu; Enter przy składaniu znaku (IME) i Ctrl+Enter w polu wielowierszowym nie dodają; okienko „Nowy blok” w „Tygodniu” – pole na górze z kursorem (bez przewijania siatki), Enter zapisuje blok z nazwą, Enter w trakcie zapisu nic nie dubluje i zostawia kursor, „Więcej” zabiera nazwę; blok zaczęty i usunięty z planu w trakcie – nazwa i kategoria przy godzinach na osi „Dziś” i w „Tygodniu”; zakończona seria – tylko do odczytu; nazwa należy do pól serii; kafelek „Dziś” i „Tygodnia”: nazwa, przy godzinach kategoria albo wariant, te same słowa – raz, blok bez nazwy jak dotąd; „Agenda” – nazwa i kategoria; miesiąc – sama nazwa), `tests/unit/engine/block-name.test.ts` (dzień z szablonu i wystąpienie serii dostają nazwę; zmiana albo wyczyszczenie w jednym dniu – tylko ten dzień; kolumny „Tygodnia”, także dnia minionego bez zdarzeń; pasek pulpitu i „Start:” po nazwie; blok zadania w kolumnach, „Agendzie” i miesiącu – tytuł zadania; nazwa zapisana przy starcie – blok dodany ręcznie i blok szablonu przemianowany tylko dziś zachowują ją po usunięciu w trakcie, blok zadania – tytuł zadania, start starszej wersji i wartość nieprawidłowa – nazwa z migawki, nazwa ze startu przycięta jak w pliku; nazwa w starcie automatycznym bloku stałego, w „odbył się” rytuału i w posiłku po nieobecności), `tests/fs/search-days.test.ts` (Ctrl K – blok dnia po nazwie). E2E `tests/e2e/block-name.spec.ts` („+ Blok” jutro, kursor w polu „Nazwa”, „Dodaj” – kafelek z nazwą i „<godziny> · Inne obowiązki”, nazwa w pliku dnia; kolejny „+ Blok” – Enter w nazwie dodaje blok; nowy blok na osi „Szablonów” – kursor w polu „Nazwa”), `tests/e2e/week.spec.ts` (okienko „Nowy blok” – kursor w polu „Nazwa”, Enter zapisuje blok z nazwą, kafelek z kategorią przy godzinach; „Więcej” – nazwa w panelu dnia). Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” kliknij „+ Blok” i od razu pisz „Analiza rynku” (bez klikania w pole), wybierz kategorię „Analiza”, „Dodaj”. Kliknij „+ Blok” jeszcze raz, wpisz nazwę i wciśnij Enter. W „Tygodniu” kliknij puste miejsce, wpisz nazwę w okienku i wciśnij Enter; drugi raz wpisz nazwę i kliknij „Więcej”. Obejrzyj dzień z zajęciami z PDF zjazdów i blok zadania w „Tygodniu”, „Agendzie” i miesiącu. Zacznij blok dodany przez „+ Blok” z nazwą i usuń go w trakcie. Otwórz panel bloku bez nazwy i zobacz podpowiedź w polu. Zmień nazwę istniejącego bloku, potem wyczyść ją. Zobacz blok z nazwą w „Tygodniu”, „3 dniach”, „Agendzie”, w miesiącu i na pasku pulpitu, gdy trwa. W „Szablonach” kliknij pustą oś (kursor stoi w „Nazwa”), nadaj nazwę blokowi szablonu i zobacz dzień z tego szablonu; zmień tam nazwę w jednym dniu. Nadaj nazwę serii („Szablony” → seria) i zmień ją w jednym wystąpieniu w „Dziś”. Wpisz nazwę w Ctrl K.
- **Oczekiwany efekt:** pole „Nazwa” jest na samej górze panelu, nad „Kategorią”, i na górze okienka „Nowy blok” w „Tygodniu”; przy każdym nowym bloku kursor stoi w nim, a Enter dodaje blok jak „Dodaj”; w istniejącym bloku Enter tylko zatwierdza nazwę; „Więcej” przenosi nazwę do panelu dnia; blok usunięty w trakcie zostaje na osi „poza planem” ze swoją nazwą i kategorią przy godzinach, na pasku pulpitu też z nazwą; puste pole – blok nazywa się jak dotąd, podpowiedź w polu mówi jak; kafelek bloku z nazwą ma nazwę w miejscu kategorii, a przy godzinach małym drukiem kategorię („09:00–09:45 · Analiza”); blok bez nazwy wygląda jak przedtem; „Agenda” – nazwa i kategoria raz; miesiąc i pasek pulpitu – sama nazwa; dzień z szablonu ma nazwę bloku szablonu, a zmiana w jednym dniu zmienia tylko ten dzień; zmiana nazwy wystąpienia serii pyta „Tylko to · To i następne · Cała seria”; Ctrl K znajduje blok po nazwie; zajęcia z PDF mają swoją nazwę także w „Tygodniu”, „3 dniach”, „Agendzie” i miesiącu, a blok zadania – tytuł zadania jak w „Dziś” (D430, D431).
- **Nie przechodzi, gdy:** pola nie ma albo stoi pod „Kategorią” (w panelu albo w okienku „Tygodnia”); po „+ Blok” albo w okienku trzeba kliknąć w pole, żeby pisać; Enter w nazwie nowego bloku go nie dodaje albo w istniejącym bloku robi coś więcej niż zatwierdzenie; „Więcej” gubi nazwę; blok zadania w „Tygodniu” nazywa się kategorią; same spacje zapisują pustą nazwę zamiast nazwy jak dotąd; kafelek z nazwą nie pokazuje kategorii przy godzinach albo pokazuje ją dwa razy; blok bez nazwy wygląda inaczej niż przedtem; zmiana nazwy w jednym dniu zmienia szablon albo inne dni; wystąpienie serii nie pyta o zakres; pasek pulpitu albo miesiąc pokazują kategorię zamiast nazwy.

---

### EN – czytelna energia (1.24.0, D500)

#### EN3 Czy odcienie paska są czytelne (D500)
- [ ] Odebrane
- **Automatycznie:** nic – to Twoja ocena. Tylko Ty.
- **Jak sprawdzić:** przez kilka dni patrz w „Tygodniu” na paski dni z niską energią. Odcienie to przezroczystość koloru puli: „dobrze” najbledszy, „uwaga” średni, „poniżej rezerwy” pełny kolor; dzień przyszły – o połowę bledszy.
- **Oczekiwany efekt:** bez najeżdżania widzisz, gdzie dzień schodzi do „uwagi” i pod rezerwę, także przy jaśniejszym ekranie.
- **Nie przechodzi, gdy:** „dobrze” i „uwaga” są nie do odróżnienia albo „przyjęte” jutra myli się z „dobrze” dnia dzisiejszego – zgłoś, zmienię odcienie (np. szerokość albo inne kolory).

### KK – koszt na kafelku (1.24.0, D501)

#### KK3 Zmiana kosztu trwającego bloku (D501)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/block-costs.test.ts`, `tests/web/tile-cost.test.ts`.
- **Jak sprawdzić:** zacznij blok, po 20 minutach zmień jego koszt w okienku (np. głowa z 3 na 5); spójrz na pasy energii w „Dziś” przed linią „teraz” i za nią.
- **Oczekiwany efekt:** minione 20 minut zostaje policzone po starym koszcie (pasy przed „teraz” bez zmian), nowy koszt działa od chwili zmiany do końca bloku (prognoza za „teraz” spada szybciej).
- **Nie przechodzi, gdy:** zmienia się też energia sprzed zmiany; zmiana nie działa, póki blok trwa.

### KT – drzewo kategorii (1.25.0, D510)

#### KT6 Drugi komputer ze starszą wersją (1.24) po zmianie drzewa (D510) (Tylko Ty – dwa komputery)
- [ ] Odebrane
- **Automatycznie:** nic – dwa komputery sprawdzasz Ty. Tylko Ty.
- **Jak sprawdzić:** na tym komputerze zmień drzewo kategorii (np. dodaj kategorię). Na drugim komputerze ze starszą wersją 1.24 otwórz aplikację. Sprawdź, czy proponuje instalację nowej wersji i czy jej dane są na miejscu.
- **Oczekiwany efekt:** starsza wersja proponuje instalację nowej wersji. Jej dane się nie psują, a kategorie nie znikają.
- **Nie przechodzi, gdy:** na starszej wersji pojawia się błąd albo znika kategoria.

### ED – szybka edycja ✎ (1.25.0, D514)

#### ED1 ✎ przy wyborach w „Dziś”, nowym bloku, „Szablonach” i serii (D514)
- [ ] Odebrane
- **Automatycznie:** `tests/web/edit-thing.test.ts`, `tests/web/edit-scope.test.ts`, `tests/e2e/edit-thing.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” zobacz ✎ przy „Podkategoria”, przy „Wariant” (gdy wybrany) i przy „Rutyna” (gdy wybrana). Sprawdź to samo w nowym bloku, w „Szablonach” i w serii. Otwórz panel tylko do odczytu, dzień miniony i rzecz, która zaczyna się dopiero od jutra.
- **Oczekiwany efekt:** ✎ stoi obok tych pól w „Dziś”, nowym bloku, „Szablonach” i serii. W panelu tylko do odczytu go nie ma. Przy podkategorii i wariancie nie ma go na dniu minionym ani przy rzeczy, która zaczyna się dopiero od jutra.
- **Nie przechodzi, gdy:** ✎ stoi przy pustej liście albo na dniu minionym.

#### ED3 Koszt przy „Od kiedy: jutro” i „Zapisz” (D514)
- [ ] Odebrane
- **Automatycznie:** `tests/web/edit-thing.test.ts`, `tests/web/edit-scope.test.ts`, `tests/e2e/edit-thing.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w Ustawieniach zmień koszt przy „Od kiedy: jutro” i kliknij „Zapisz”. Zobacz kafelek w „Dziś”. Zacznij blok, po kilku minutach zmień jego koszt i zobacz pasy energii przed „teraz”.
- **Oczekiwany efekt:** kafelek pokazuje nowy koszt od razu. Dla bloku, który już trwa kilka minut, minione minuty zostają po starym koszcie.
- **Nie przechodzi, gdy:** kafelek pokazuje stary koszt; minione minuty przeliczają się po nowym koszcie.

#### ED4 ✎ przy wariancie i rutynie (D514)
- [ ] Odebrane
- **Automatycznie:** `tests/web/edit-thing.test.ts`, `tests/web/edit-scope.test.ts`, `tests/e2e/edit-thing.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** kliknij ✎ przy wariancie i zmień nazwę, koszt albo „jak podkategoria”, miejsce. Kliknij ✎ przy rutynie i zmień nazwę oraz kroki zwykłe i kroki na gorsze dni. Sprawdź zmiany w „Kategoriach” i „Rutynach”. Na drugim komputerze usuń wariant, a na tym spróbuj zapisać jego zmianę.
- **Oczekiwany efekt:** zmiany wariantu i rutyny widać w „Kategoriach” i „Rutynach”. Gdy zapis się nie uda, okno mówi, dlaczego.
- **Nie przechodzi, gdy:** zmian nie widać w „Kategoriach” albo „Rutynach”; nieudany zapis zamyka okno bez wyjaśnienia.

### KS – koszt w szablonach i rutynach (1.25.0, D512)

#### KS6 Dwa komputery 1.24 i 1.25 – rutyna z kosztem (D512) (Tylko Ty – dwa komputery)
- [ ] Odebrane
- **Automatycznie:** nic – dwa komputery sprawdzasz Ty. Tylko Ty.
- **Jak sprawdzić:** na komputerze z 1.24 otwórz folder z rutyną z kosztem. Na 1.24 edytuj rutynę i sprawdź, czy koszt zostaje. Otwórz ten sam folder na 1.25 i przejmij prowadzenie. Wróć na 1.24 i zobacz propozycję instalacji.
- **Oczekiwany efekt:** 1.24 otwiera folder z rutyną z kosztem bez błędu. Edycja rutyny w 1.24 zostawia koszt. 1.25 przejmuje prowadzenie, a 1.24 proponuje instalację.
- **Nie przechodzi, gdy:** pojawia się błąd albo znika pole kosztu.

### RE – koszt rutyny w ✎ i na zaczętym bloku (1.25.0, D512, D514)

#### RE5 Drugi komputer z 1.24 (D512)
- [ ] Odebrane
- **Automatycznie:** nic – dwa komputery sprawdzasz Ty.
- **Jak sprawdzić:** na tym komputerze (1.25) zmień koszt rutyny przy zaczętym bloku; drugi komputer ma jeszcze 1.24.
- **Oczekiwany efekt:** drugi komputer proponuje instalację nowej wersji; jego dane się nie psują.
- **Nie przechodzi, gdy:** błąd na drugim komputerze albo utrata kosztu rutyny.

### ZG – zaznaczanie grupowe i zmiany grupowe (1.28.0, D527–D531)

#### ZG8 Del na zaznaczeniu ≥ 2 (D528)
- [ ] Odebrane
- **Automatycznie:** `tests/web/cases-select.test.ts` (sprawy), `tests/web/axis-select.test.ts` i `tests/web/week-select.test.ts` (pytanie dla bloków), `tests/web/delete-key.test.ts`, `tests/e2e/delete-key.spec.ts`. Samo usunięcie bloków grupy – ZG9. Ty: rzut oka.
- **Jak sprawdzić:** zaznacz trzy sprawy i naciśnij Del; potem trzy bloki w „Dziś” i Del; zaznacz jedną sprawę albo jeden blok i Del; w polu tekstowym Del.
- **Oczekiwany efekt:** jedno pytanie „Usunąć 3 sprawy?” albo „Usunąć 3 bloki?” (Enter usuwa, Esc anuluje); sprawy znikają jedną zmianą z linią „Usunięto 3 sprawy · Cofnij”; przy jednym zaznaczonym elemencie pytanie jak dotąd o ten jeden; z fokusem na elemencie spoza zaznaczenia – Del dotyczy tylko jego; w polu tekstowym Del kasuje tekst.
- **Nie przechodzi, gdy:** pytanie wraca dla każdego elementu osobno; Del w polu usuwa zaznaczone; Esc usuwa.

### SZ – szablon w wybrane dni (1.29.0, D540–D552)

#### SZ2 Okno „Wybierz dni…” (D544)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/date-input.test.ts`, `tests/e2e/template-apply.spec.ts`.
- **Jak sprawdzić:** „Zastosuj do…” → „Wybierz dni…”; wpisz w „Od” 8 cyfr (np. 19112026), w „Do” inną datę; potem klik, Ctrl+klik i Shift+klik w miesiącu; wpisz 31112026.
- **Oczekiwany efekt:** 8 cyfr od razu zmienia się w „19-11-2026”, zakres zaznacza się w miesiącu, licznik „Wybrane: N dni”; Ctrl dokłada i zdejmuje dzień, Shift dokłada zakres; pola pokazują pierwszy i ostatni dzień; nieistniejąca data (31112026) – czerwona ramka, zaznaczenie znika, zatwierdzenie wyłączone (T2204). (opis poprawiony 1.70.0 po odbiorze maszynowym)
- **Nie przechodzi, gdy:** pole nie rozpoznaje 8 cyfr; Ctrl/Shift działa inaczej niż w Kalendarzu; przycisk zapisuje zero dni; przy nieistniejącej dacie da się zatwierdzić okno.

#### SZ8 Dzień zamknięty i „Cofnij” z blokiem zmienionym (D550, D545)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/template-done.test.ts`, `tests/web/template-apply-days.test.ts`, `tests/web/template-apply-text.test.ts`.
- **Jak sprawdzić:** w Historii zapamiętaj punkty dnia minionego zamkniętego rytuałem (najlepiej już zamrożonego); „Wybierz dni…” – ten dzień, „Dodaj jako zrealizowane”; zajrzyj do punktów; „Cofnij”. Potem dziś: „Dziś” z blokiem minionym, popraw jego czas w rytuale albo przedłuż go, „Cofnij” w linii szablonu.
- **Oczekiwany efekt:** linia „… · 1 dzień był zamknięty – punkty przeliczono”, punkty i ocena dnia zmieniają się zgodnie z dodanymi blokami (passa liczy się od nowa); „Cofnij” przywraca punkty sprzed zmiany. Blok poprawiony od tego czasu zostaje z ✓ i komunikat „1 blok zmieniony od tego czasu – został”, reszta wraca. Blok, którego aplikacja nie zaliczyła, stoi w planie, a linia mówi „N bez zaliczenia (powód)”. Dzień zmieniony w międzyczasie na drugim komputerze (np. pobudka) – nic z szablonu w nim nie zostaje, linia „<data>: nie zapisano (plik zajęty albo zmieniony na innym komputerze) – zastosuj jeszcze raz”.
- **Nie przechodzi, gdy:** punkty dnia zamkniętego się nie zmieniają albo zmieniają się po „Cofnij” inaczej niż przed zmianą; „Cofnij” zdejmuje blok, który od tego czasu poprawiłeś; „Cofnij”, którego nie da się wykonać w jednym dniu, cofa część dni.

#### SZ9 Folder niedostępny – zaliczenia po zapisie (D552)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/template-done.test.ts`, `tests/fs/queue-step.test.ts`, `tests/web/template-apply-days.test.ts`.
- **Jak sprawdzić:** wyłącz OneDrive albo odłącz folder danych (albo otwórz plik dnia minionego w programie, który go blokuje); „Wybierz dni…” – ten dzień, „Dodaj jako zrealizowane”; potem przywróć folder i odczekaj kilkanaście sekund; drugi raz to samo, ale przed powrotem folderu kliknij „Cofnij”.
- **Oczekiwany efekt:** linia „… · 1 dzień czeka na folder – zaliczenia dopiszą się po zapisie”; po powrocie folderu bloki są w dniu z ✓, a dzień zamknięty ma przeliczone punkty. „Cofnij” przed powrotem – po powrocie dzień bez bloków i bez ✓.
- **Nie przechodzi, gdy:** po powrocie folderu bloki są bez ✓ albo ✓ bez bloków; po „Cofnij” coś z szablonu zostaje w dniu.

### JC – bloki poza komputerem jednym ciągiem (1.30.0, D553–D556)

#### JC1 Ciąg według planu, bez pytania (D553, D555)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/away-chain.test.ts`. Ty: na prawdziwym dniu.
- **Jak sprawdzić:** Ustawienia → „Pytania w ciągu dnia” → włącz „Bloki poza komputerem jednym ciągiem” (od dziś). Zaplanuj np. posiłek 30 min i zaraz po nim spacer (regeneracja) albo sprawy domowe. Odejdź od komputera co najmniej 10 min przed posiłkiem i wróć po planowanym końcu ostatniego bloku.
- **Oczekiwany efekt:** na osi posiłek i spacer stoją dokładnie w planowanych godzinach, oba skończone; po powrocie pasek nie pyta „trwał do teraz”; w „zrobione automatycznie” – „… zaczęty o … (bez komputera, według planu)” i „… skończony o … (według planu, jednym ciągiem)”, każdy z „Cofnij”. Bez ustawienia (wyłączone) – jak dotąd: posiłek trwa do limitu (planowany koniec + 30 min), spacer od niego do powrotu, z pytaniem.
- **Nie przechodzi, gdy:** spacer się nie zaczyna albo zaczyna później niż koniec posiłku; po powrocie jest pytanie o ostatni blok; blok liczy się jako niezrobiony; przełącznik nie zapisuje się albo na drugim komputerze ma inną wartość.

#### JC2 Powrót w trakcie bloku (D554)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/away-chain.test.ts` („powrót w trakcie bloku”).
- **Jak sprawdzić:** jak JC1, ale wróć w połowie spaceru.
- **Oczekiwany efekt:** posiłek skończony według planu, spacer kończy się w chwili powrotu, pasek cicho pyta „trwał do teraz · skończył się o…”.
- **Nie przechodzi, gdy:** spacer trwa dalej mimo powrotu; posiłek kończy się przy powrocie.

#### JC3 „Cofnij” końca według planu (D555)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/away-chain.test.ts` („Cofnij” końca według planu).
- **Jak sprawdzić:** po JC1 w „zrobione automatycznie” kliknij „Cofnij” przy „Posiłek skończony o … (według planu, jednym ciągiem)”.
- **Oczekiwany efekt:** spacer znika z faktów (niezaczęty, nie zaczyna się już sam), posiłek kończy się według zwykłych reguł (przy powrocie albo planowany koniec + 30 min).
- **Nie przechodzi, gdy:** posiłek i spacer biegną naraz; posiłek zostaje otwarty bez końca; „Cofnij” jest przy końcu, po którym zaczął się blok stały.
### PX – „×” i wolne pole w panelu ikony (1.31.0, D558)

#### PX1 „×” zamyka panel, aplikacja zostaje w zasobniku
- [ ] Odebrane
- **Automatycznie:** `tests/web/panel-close.test.ts` („×” wysyła zamknięcie panelu, bez okna głównego). Ty: rzut oka.
- **Jak sprawdzić:** kliknij ikonę w zasobniku, w panelu kliknij „×” w prawym górnym rogu. Kliknij ikonę jeszcze raz.
- **Oczekiwany efekt:** panel znika, ikona zostaje w zasobniku, pasek pulpitu działa dalej; drugie kliknięcie ikony otwiera panel jak zwykle.
- **Nie przechodzi, gdy:** „×” nie widać albo zasłania przycisk paska (odliczanie, 💧, „+”); po „×” znika ikona albo pasek pulpitu; po „×” otwiera się okno główne.

#### PX2 „×” z Shift zamyka aplikację
- [ ] Odebrane
- **Automatycznie:** `tests/web/panel-close.test.ts` („×” z Shift – wyjście). Ty: na prawdziwej aplikacji.
- **Jak sprawdzić:** otwórz panel, przytrzymaj Shift i kliknij „×”. Uruchom aplikację ponownie.
- **Oczekiwany efekt:** aplikacja kończy się cała (ikona, pasek pulpitu i okno główne znikają), w `main.log` „panel zamknięty: × z Shift – wyjście” i „zamykanie: wyjście z aplikacji”; ponowne uruchomienie startuje normalnie, bez pytania o awarię.
- **Nie przechodzi, gdy:** zostaje ikona albo proces w Menedżerze zadań; po ponownym starcie aplikacja mówi o awarii albo nie ma dzisiejszych zmian.

### PX – „×” paska pulpitu i dwuklik (1.32.0, D559)

#### PX4 „×” chowa pasek pulpitu, „Pasek pulpitu” w menu ikony go przywraca
- **Od 1.34.0:** pozycja „Pokaż pasek pulpitu” zastąpiona przez „Pasek pulpitu” z ptaszkiem (UX11.4) – w krokach niżej czytaj „Pasek pulpitu”.
- [ ] Odebrane
- **Automatycznie:** `tests/web/bar-close.test.ts`, `tests/unit/bar-close.test.ts`, E2E „„×” paska pulpitu (D559)” w `smoke.spec.ts` (504 px, schowanie, powrót po włączeniu w ustawieniach). **Tylko Ty:** menu ikony i wygląd na pulpicie.
- **Jak sprawdzić:** spójrz na prawy górny róg paska pulpitu, kliknij „×”. Prawy przycisk na ikonie przy zegarze → „Pokaż pasek pulpitu”.
- **Oczekiwany efekt:** 💧 stoi jak dotąd, „×” obok niej w osobnym pasie (pasek nieco szerszy); po „×” pasek znika, ikona zostaje; pozycja menu przywraca pasek w tym samym miejscu; bez schowanego paska tej pozycji w menu nie ma.
- **Nie przechodzi, gdy:** „×” zasłania 💧 albo inny przycisk; „×” nie reaguje na zwykłe kliknięcie; po „×” znika ikona albo aplikacja się kończy; „Pokaż pasek pulpitu” nie przywraca paska; pasek wychodzi poza ekran (pasek przy prawej krawędzi ekranu po aktualizacji stoi o 24 px dalej w lewo – to miejsce na „×”, nie błąd).

#### PX5 „×” paska z Shift zamyka aplikację
- [ ] Odebrane
- **Automatycznie:** `tests/web/bar-close.test.ts` (Shift – `quit`). **Tylko Ty:** na prawdziwej aplikacji.
- **Jak sprawdzić:** przytrzymaj Shift i kliknij „×” na pasku pulpitu. Uruchom aplikację ponownie.
- **Oczekiwany efekt:** aplikacja kończy się cała, w `main.log` „× paska z Shift – wyjście”; ponowny start normalny, z paskiem na pulpicie.
- **Nie przechodzi, gdy:** zostaje ikona albo proces; po ponownym starcie pytanie o awarię albo brak paska.

#### PX6 Dwuklik ikony i panelu otwiera okno główne
- [ ] Odebrane
- **Automatycznie:** `tests/unit/tray.test.ts` (dwuklik idzie do okna), `tests/web/panel-close.test.ts` (dwuklik w panelu – też przy rozwiniętym „+” i koszcie; nie na przycisku i polu). **Tylko Ty:** prawdziwy dwuklik ikony w zasobniku.
- **Jak sprawdzić:** okno główne schowane – kliknij dwa razy szybko ikonę przy zegarze. Potem otwórz panel, rozwiń „+” i kliknij dwa razy w nazwę bloku.
- **Oczekiwany efekt:** za każdym razem okno główne wychodzi na wierzch, a panel znika; pojedyncze kliknięcie ikony dalej otwiera panel.
- **Nie przechodzi, gdy:** po dwukliku ikony zostaje otwarty panel albo okno się nie pokazuje; dwuklik w przycisk panelu otwiera okno (przycisk może zadziałać dwa razy – jak dotąd); pojedynczy klik ikony otwiera okno zamiast panelu.

### PX – dwuklik paska i powrót paska z oknem głównym (1.33.0, D560)

#### PX7 Dwuklik paska pulpitu otwiera okno główne
- [ ] Odebrane
- **Automatycznie:** `tests/web/bar-double.test.ts` (dwa puszczenia ≤ 500 ms i ≤ 4 px; nie na przycisku, nie za wolno, nie w panelu), E2E (D560) w `smoke.spec.ts`. **Tylko Ty:** prawdziwy dwuklik na pulpicie.
- **Jak sprawdzić:** okno główne zminimalizowane albo schowane – kliknij dwa razy szybko w nazwę bloku albo w puste miejsce paska pulpitu. Potem kliknij dwa razy w przycisk paska (np. 💧).
- **Oczekiwany efekt:** po dwukliku w wolne miejsce okno główne wychodzi na wierzch; dwuklik w przycisk robi tylko to, co przycisk (bez okna); pojedyncze kliknięcie paska nic nie otwiera; przeciąganie za uchwyt działa jak dotąd.
- **Nie przechodzi, gdy:** dwuklik w wolne miejsce nie otwiera okna (także po kilku próbach); okno otwiera się po pojedynczym kliknięciu albo po dwukliku w przycisk; po przeciągnięciu paska okno się otwiera.

#### PX8 Pasek schowany „×” wraca z oknem głównym
- [ ] Odebrane
- **Automatycznie:** `tests/unit/bar-close.test.ts`, `tests/unit/settings-fields.test.ts`, E2E (D560) w `smoke.spec.ts` (minimalizacja, zamknięcie, przełącznik wyłączony). **Tylko Ty:** na pulpicie.
- **Jak sprawdzić:** kliknij „×” na pasku pulpitu, otwórz okno główne (dwuklik ikony), zminimalizuj je. Powtórz z zamknięciem okna „×”. Potem w Ustawieniach wyłącz „Pasek wraca z oknem głównym” i powtórz.
- **Oczekiwany efekt:** przy włączonym przełączniku pasek wraca w tym samym miejscu po minimalizacji i po zamknięciu okna; przy wyłączonym zostaje schowany do „Pokaż pasek pulpitu” w menu ikony; przełącznik pamięta się po ponownym uruchomieniu.
- **Nie przechodzi, gdy:** pasek nie wraca przy włączonym przełączniku; wraca przy wyłączonym; wraca w innym miejscu; przełącznika nie ma w Ustawieniach przy włączonym pasku.

### N – ciąg „lżejsza obsługa” (1.38.0, D569–D634)

Zachowanie z rekomendacji bez pytania (D573) – do przejrzenia po powrocie; zmiany po przejrzeniu – nowa decyzja. Testy kolejności okien, paska i powiadomień (N1, N11, N12) sprawdza tylko CI na Windows.

#### N17.9 Blok zaczęty bez planu albo skończony
- [ ] Odebrane
- **Jak sprawdzić:** dziś blok zaczęty bez planu albo już skończony – „Później o 15” z niego.
- **Oczekiwany efekt:** przesuwa bloki od miejsca, w którym biegł; linia bez „pominięto”.
- **Nie przechodzi, gdy:** linia mówi „pominięto” albo przesunięcie liczy od innego miejsca.

#### N1.6 „Przedłuż” za granicą tuż przed 0:00
- [ ] Odebrane
- **Jak sprawdzić:** za granicą „Przedłuż” kilka sekund przed 0:00; potem „Potwierdź” i osobno „Anuluj”.
- **Oczekiwany efekt:** ciąg nie rusza, póki czeka koszt; „Potwierdź” – A przedłużony; „Anuluj” – ciąg rusza od razu (≤ 60 s po końcu).
- **Nie przechodzi, gdy:** przedłuża się B, A kończy się mimo kosztu.

#### N1.7 Pasek pod oknami przy linii (D229)
- [ ] Odebrane
- **Jak sprawdzić:** okno nachodzące na pasek w chwili linii „Dalej: …”.
- **Oczekiwany efekt:** pasek pod oknami (D229).
- **Nie przechodzi, gdy:** pasek wychodzi nad inne okna.

#### N1.8 Drugi komputer
- [ ] Odebrane
- **Jak sprawdzić:** drugi komputer prowadzi; na nieprowadzącym „Potwierdź” czekającego „Przedłuż”.
- **Oczekiwany efekt:** ciąg tak samo; „Już biegnie: B”, „Cofnij” linii przywraca A.
- **Nie przechodzi, gdy:** ciąg dwa razy, przedłuża się B.

#### N1.10 Prowadzący zajęty / uśpiony
- [ ] Odebrane
- **Jak sprawdzić:** prowadzący zajęty albo uśpiony > 1 min po końcu A.
- **Oczekiwany efekt:** zwykłe „Dalej?”, bez ciągu po fakcie.
- **Nie przechodzi, gdy:** ciąg rusza po fakcie.

#### N12.1 „Koszt ▸” z paska pulpitu
- [ ] Odebrane
- **Jak sprawdzić:** zacznij blok, na pasku pulpitu „⋯” → „Koszt ▸” → [+] przy głowie, potem [+] z Shift.
- **Oczekiwany efekt:** rozwinięcie w samym pasku „Koszt od teraz: <nazwa>”; głowa +1, potem +10; kafelek w „Dziś” mówi nowy koszt; pasek zostaje pod oknem, które na nim leży.
- **Nie przechodzi, gdy:** otwiera się osobne okno, pasek wychodzi nad inne okna, kliknięcie przepada albo Shift nie daje 10.

#### N8.1 Kółko myszy nad kosztem
- [ ] Odebrane
- **Jak sprawdzić:** w „Dziś” kliknij koszt na kafelku i nad polem „głowa” przekręć kółko 3 ząbki w górę, potem 3 z Shift; w Ustawieniach → Kategorie przewiń stronę kółkiem tak, by kursor przejechał przez pola kosztu; zatrzymaj się nad polem i przekręć 1 ząbek.
- **Oczekiwany efekt:** +3, potem +30; na 100 dalej nie rośnie. Przy przewijaniu strona jedzie dalej, a koszty się nie zmieniają. Po zatrzymaniu jeden ząbek zmienia liczbę o 1 i zapisuje ją. Ctrl+kółko powiększa okno, kosztu nie zmienia.
- **Nie przechodzi, gdy:** jeden ząbek zmienia o więcej niż 1; przewijanie przez pola zmienia koszt; nad polem przewija się strona; po zamknięciu okienka Esc w trakcie obracania liczba nie zostaje zapisana.

#### N19.1 Energia na żywo
- [ ] Odebrane
- **Jak sprawdzić:** w „Dziś” (jutro) z regeneracją w planie przeciągnij drogi blok tuż przed inny drogi; zatrzymaj się, nie puszczaj; Esc; potem pociągnij dolną krawędź; otwórz koszt kafelka i kliknij [+] kilka razy na głowie; to samo w „Tygodniu” (także na inny dzień).
- **Oczekiwany efekt:** przed puszczeniem pod miejscem bloku „najniższa energia X → Y (G) · przyjęte” ze spadkiem; Esc – blok wraca, nic nie zapisane; ruch, który nie zmienia najniższej – bez podpisu; przeciąganie nie zacina się.
- **Nie przechodzi, gdy:** podpis zostaje po puszczeniu; Esc zapisuje zmianę; podpis pokazuje inną liczbę niż linia po upuszczeniu; przeciąganie w „Tygodniu” wyraźnie się zacina.

#### Uwagi na później (ciąg N)
Z plików strumieni; nie blokują odbioru.
- **Silnik i plan (A1):** bufory N7 – `planOnAxis`/`groupPlan`/`groupDrag` licząc przesunięcia nie widzą przyszłych przesunięć buforów do następnego przeliczenia; przeniesienie bufora na inny dzień – tam znika; blok zakotwiczony do zmienionego bufora znika po wyłączeniu ustawienia; wyliczony start bloku przesuniętego przez bufor utrwala się przy edycji tego bloku; `passedToday` liczy miejsce od teraz bez kursora prognozy; sekcja „Plan dnia” jest teraz `mixed`; `planWithBuffers` składa fakty dziś przy każdym `dayContextOf` (~1–2 ms). N17 – linia w „Tygodniu” nie mówi „w K dniach” i nie liczy ukrytych; „Cofnij” przywraca pola bloków, nie surowy JSON; pozycja w „Szablonach” – do decyzji; przy braku minut za 03:59 ostatnie bloki dzielą 03:59. N1 – `hub.answer` nie przekazuje `code`/`front` (odpowiedź z okna głównego dostaje ogólny tekst); czekające „Przedłuż” na komputerze, który nie prowadzi, nie wstrzymuje ciągu (chroni odmowa D621); `bar-windows.spec.ts` – pierwszy przebieg dopiero w CI. N16 – blok szablonu usunięty w celu przez plik kopia przywraca jako Twój; kopia bloku sprawy bez sprawy nazywa się jak podkategoria (propozycja: nazwa z tytułu sprawy); propozycje: „Skopiuj ten dzień do…”, kopia tygodni w „Agendzie” i paskach miesiąca; okno tygodni bez testu Shift+klik/przeciągania.
- **Timer, pasek, plan poranny (A2):** „Koszt ▸” w ciszy nocnej – wymaga decyzji; kolory pul w pasku (`POOL_COLOR` w `features/`); podgląd liczby dopiero po zapisie (kilkadziesiąt ms); odmowa przy własnym zegarze cofniętym > 1 min (`BAR_COST_AHEAD_MS`) – może wymagać decyzji; zapis kafelka bez dolnej granicy `after`. N2 – wejście po 04:00 się nie liczy (pisanie do 05:00 daje „do 04:00”); `bedtime.recalc` nie jest czytane; tracker gubi `gap.open`/`gap.close` po wybudzeniu przed `unsettle('wake')`; wybudzenie, które samo zgłasza wejście, wygląda jak prawdziwe; pisanie krótsze niż 2 min tuż po starcie aplikacji nie daje podpowiedzi; dwie miary „po porze snu” (Strona B i N2) celowo różne. N4 – migawka dnia ze starszej wersji nie ma `worseDay` w ustawieniach; krok 15 min dla pól minut w Ustawieniach; granica zatwierdzona sama, której prowadzący nie zapisał przed przyjęciem, po „Cofnij” wraca bez wpisu w „zrobione automatycznie” – do decyzji; prowadzący bez logu przyjęcia może dopisać zatwierdzenie z wcześniejszym `at`.
- **Oś, kafelki, energia (B1):** N8 – liczba wpisana w pole i nie zatwierdzona przepada przy obrocie kółkiem; szybkie przejechanie z pola na sąsiednie (< 400 ms) traktuje pierwszy obrót jak przewijanie; touchpad bez `wheelDelta` wielokrotności 120 z dużymi deltami daje 1 krok na 100 px. N9 – pole nazwy w czasie trzymania upuszczonego bloku stoi na jego starym miejscu; w krótkich kafelkach „Tygodnia” (≤ 30 min) środek kafelka to nazwa, więc opóźnienie 300 ms dotyczy prawie każdego kliku; asercje E2E `toBeFocused` i `placeholder` sprawdzi dopiero wspólne CI. N20 – w grupie równoległej właściciel może różnić się od bloku „z przodu” silnika; oś dnia przyszłego rysuje kafelki na planowanych godzinach, a prognoza wykonuje je inaczej; w „Dziś” przyczyny liczą się co 30 s od nowa. N19 – okno grupowe „Koszt…” i grupa / upuszczenie na blok w „Tygodniu” bez podpisu; dzień źródłowy przy przeniesieniu w „Tygodniu” nie jest pokazywany; E2E „Tygodnia” dla podpisu – tylko jsdom.
- **Kalendarz i propozycje energii (B2):** N21 – zimne otwarcie miesiąca ~3 s już przed N21; przejście miesiąc → tydzień liczy dni tygodnia od nowa; kropka nie czyta ostatniej minuty krzywej (jak pasek). N18 – paski miesiąca niedostępne z klawiatury; „Koszt…” w Agendzie i miesiącu wyłączony, bo widoki nie liczą kosztów kafelków. N22 – `saveStarts` pisze starty z bazą z pliku (zamknięte w N3 przez T2870/T2927); karta „Ułóż” liczy J5 w renderze (~15–40 ms); w panelu bloku „Zamień” po edycji pola bez Enter może nadpisać nowy start; moduł pamięci zamiany jednoslotowy; ukryte kalendarze w „Ułóż”. N3 – zysk 15 min bywa mały (~+2); propozycja nie pojawia się przy trwającym bloku z zejściem.
- **Sprawy, Ustawienia, podpowiedzi (C):** N10 – `#…` szuka nazw z dzisiejszych ustawień, a blok bierze reguły dnia wykonania; brak testu, że okienko zostaje otwarte przy `asked`; `#domowe` nie znajduje „Prośby domowe”; w nocy podgląd mówi „jutro 15:00”. N11 – „Cofnij” listy z linii paska nie przeżywa restartu aplikacji; zapis listy kończący się pytaniem kolejki nie ma „Cofnij”. N13 – wiersze drzewa nie mają roli ARIA ani przystanku Tab; Del na zaznaczeniu drzewa – poza zakresem; przy niepustym zaznaczeniu Ctrl+A z fokusem w pasku „od jutra” zaznacza drzewo. N14 – wariant, który w czasie otwartego okna przeszedł na „jak podkategoria”, jest pomijany z powodem „ciało już ustawione”; ostrzeżenie o starszej wersji w oknie liczy też wiersze zostawione na 0; zapis nie pomija podkategorii zarchiwizowanej w czasie otwartego okna; pole liczbowe w oknie pokazuje ASCII „-1”. N5 – „Zaplanuj…” grupy liczy energię „przed” z pliku okna (istniejące); start grupy przycięty przez `inDay` daje nakładające się bloki (istniejące); brak biernika w `groupCount`; luki kończą się na maksimum granicy także dla spraw, które nie są pracą. N6 – „Nowy blok” w „Tygodniu” i grupowy „Szacunek” bez podpowiedzi; przekazanie `begun` z `TodayPage` bez testu web; czas liczenia 90 dni logu na prawdziwych danych niezmierzony; przycięty koniec stałego bloku rozpoznawany po opóźnieniu zapisu ≥ 1 min.
- **Dane hurtem i cofanie (D):** N24 – bloki usunięte przed 1.38.0 nie są na liście (brak notatek); „Przywróć” bloku zaczętego (D336) nie otwiera przebiegu; edycje systemowe (`dropChanged`, Cofnij importu zjazdów i „Zastosuj szablon”) dają pozycje na liście; `seriesAnswer` „nie” w dniu specjalnym liczy się jak „Odwołaj na ten dzień”; załączniki szablonu/serii usuniętych offline zależą od `taken` z kolejki; sprzątanie notatek przy każdym usunięciu (można raz na godzinę). N15 – brak pozycji w miesiącu i „Agendzie”; okno bez „Nowy szablon”; „Zastąp” przy częściowym zaznaczeniu zdejmuje z wersji wszystkie inne bloki; własne załączniki bloków dnia nie przechodzą do szablonu; reguła A bierze za przesunięcie serią także wersję zmienioną po utworzeniu dnia; granica poranka nie wie o wykładach ani odpowiedziach „nie” sesji w przyszłych dniach; `NewThingDialogs.NewRoutineDialog` – `isSaved([])` daje true przy niewysłaniu; „Cofnij” idzie przez `showGroupLine` – N23 podepnie stos tam.
- **Koordynator:** (a) świętowanie może mignąć w trybie ciszy albo przy starcie w zasobniku, gdy gra przyjdzie przed widokiem dnia (niesprawdzone, do sprawdzenia na Windows); (b) ok. 55 kliknięć w środek kafelka w innych E2E – przejść na `openBlock` (T2882); (c) pytanie produktowe: przy oknie ~860 px napis kosztu niskiego kafelka zajmuje ponad połowę kafelka, nazwa skraca się do „I…”, klik w środek otwiera koszt; (d) `stateDirFor` do małego modułu dla E2E; (e) przegląd PR końcowego obejmie N3 T2927 (jedna reguła zapisu propozycji, bez rundy przeglądu) i podpięcie N20 (c88c5380: `RegenHere.tsx`, `TodayPage.tsx`, `WeekPage.tsx`, `useProposal.ts`).
- **Stos Ctrl+Z (D):** zachowanie Ctrl+Z różni się od UX19 (po Ctrl+Z dymek z „Ponów”, `week.spec` poprawiony); D635–D639 poza pulą D610–D619 (koordynator); ponowienie N24 „Przywrócono” i zapomnianego komputera – gdy lista będzie się sama odświeżać; kopia Ctrl i miejsca cofane przez IPC – bez „Ponów”; suma prób „Cofnięto” bez osobnego testu.
- **Przegląd PR końcowego (N3, low):** „Wstaw regenerację tutaj” – `planAfter` w `regenActions.ts` nie zdejmuje bufora `r.takes`; gdy bufor jest w planie bazowym, druga próba tej samej propozycji (drugi komputer, stary model) mówi „Plan zmienił się…” zamiast „już zrobione” – nic nie jest zapisywane. Poprawka: `planAfter(...).filter((b) => b.id !== r.takes?.id)` + test z buforem w planie bazowym.
- **CI końcowe (N1, T2968):** „Bloki przy komputerze jednym ciągiem” pisze tylko prowadzący po ustaleniu (≥ 3 min od startu aplikacji) – blok, który kończy się w pierwszych ~3 min po starcie, dostaje zwykłe „Dalej?” zamiast ciągu. Zgodne z regułą prowadzącego; do decyzji, czy tak ma zostać.

### 1.52.1 – drugie kliknięcie bez czerwonego błędu (D942–D947)

#### 1.52.1-DK.4 Czerwony dymek gdziekolwiek – wiersz „okno: czerwony dymek” w `main.log`
- [ ] Odebrane
**Tylko Ty:** prawdziwy czerwony dymek przy zwykłej pracy. Automatycznie: `tests/unit/error-toast.test.ts`, `tests/web/error-toast.test.ts`, `tests/unit/main-window.test.ts`, `tests/fs/hub.test.ts` (linia „działanie dnia odrzucone”).
**Jak sprawdzić:** gdy następnym razem zobaczysz czerwony dymek „Błąd …” (gdziekolwiek w oknie), zapamiętaj godzinę; Ustawienia → „Otwórz logi” → `main.log`.
**Oczekiwany efekt:** wiersz „okno: czerwony dymek – <ekran>: <tekst>” o tej godzinie; fragmenty w cudzysłowach zastąpione „…”, a od ścieżki pliku do końca tekstu stoi `<ścieżka>`; przy odmowie rytuału, zamknięcia albo potwierdzenia minionych także wiersz „działanie dnia odrzucone: …” z samymi identyfikatorami.
**Nie przechodzi, gdy:** czerwony dymek był, a wiersza nie ma; w wierszu jest nazwa Twojego bloku albo ścieżka folderu.

### 1.63.0 – wygląd 6a „Bliźniak z kategorią” i pasy energii B+ (D1030–D1036)

Makiety: `RD-rewamp-6a/` (lokalnie), artefakty B+ https://claude.ai/artifact/UtQZ5cnVAdRHLNkXw6yjAf i 1a https://claude.ai/artifact/UNef821MQ1fehMV5vnKXa4.

#### 1.63.0-WY.6 Pasek pulpitu, panel ikony i „Do Skrzynki” w 6a; ostrzeżenia 15 · 5 · 0 min
- [ ] Odebrane
- **Tylko Ty:** pasek na Twoim pulpicie. Automatycznie: `tests/web/bar-6a.test.ts`, `bar-hints.test.ts` (kontrast na każdym tle paska).
- **Jak sprawdzić:** blok z odliczaniem do 15, 5 i 0 min; przełącz tryb w czasie bloku; kliknij ikonę przy zegarze; Win+Alt+N.
- **Oczekiwany efekt:** pasek – karta z kropką i pasem tonu z lewej, nazwa, czas, linia postępu, „Skończyłem” pełną zielenią; przy 15 min czas w ochrze, przy 5 i 0 – w czerwieni, pas tonu szerszy; pulsowanie tylko z ustawienia; pasek nie zmienia rozmiaru ani miejsca; po zmianie trybu bez pozostałości starego koloru.
- **Nie przechodzi, gdy:** pasek wychodzi nad inne okna; zmienia wysokość; stopnie ostrzeżeń nierozróżnialne; widać ciemny pasek okna za jasną treścią.

### 1.76.0 – mniej klikania, runda 2: tydzień i nieużywane funkcje (D1129, D1130)

#### 1.76.0-TY.1 Lista „Co poprawić” na Twoim tygodniu (1.76.0)
- [ ] Odebrane
- **Tylko Ty:** Twój prawdziwy tydzień (sztuczny sprawdza `tests/e2e/week-fixes.spec.ts`).
- **Jak sprawdzić:** w poniedziałek otwórz „Dziś” i wiersz „Strona B tygodnia”; porównaj dwie pozycje z „Historią”.
- **Oczekiwany efekt:** lista podaje godziny i długości zgodne z tym, co było; „usuń z szablonu” nie jest zaznaczone; tabela jest pod „Cała tabela ▸”.
- **Nie przechodzi, gdy:** liczby nie zgadzają się z „Historią”; są tam koszty; usunięcie jest zaznaczone z góry.

#### 1.76.0-TY.2 „Przyjmij zaznaczone”, „Nie teraz” i „Zatwierdź” (1.76.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e/week-fixes.spec.ts`, `tests/unit/engine`.
- **Jak sprawdzić:** kliknij „Zatwierdź” w karcie przy nieodpowiedzianej liście, potem „Przyjmij zaznaczone”, zajrzyj do jutra i do „Szablonów”, na końcu „Cofnij”.
- **Oczekiwany efekt:** „Zatwierdź” zostawia listę i mówi, ile poprawek czeka; szablon zmienia się od jutra, dziś zostaje; „Cofnij” oddaje szablon i listę.
- **Nie przechodzi, gdy:** „Zatwierdź” zmienia szablon albo zamyka listę; zmienia się dzisiejszy plan.

#### 1.76.0-TY.3 Ta sama długość w liście, panelu bloku i przeglądzie kalibracji (1.76.0)
- [ ] Odebrane
- **Tylko Ty:** Twoje dane (zgodność liczb sprawdzają testy).
- **Jak sprawdzić:** porównaj długość z listy z „zwykle trwa …” w panelu bloku; przyjmij ją, zajrzyj do panelu i do przeglądu kalibracji.
- **Oczekiwany efekt:** wszędzie ta sama liczba, a po przyjęciu nikt nie proponuje tego bloku drugi raz.
- **Nie przechodzi, gdy:** liczby się różnią; ta sama zmiana wraca.

#### 1.76.0-NU.1 „Czego nie używasz?” w ustawieniach (1.76.0)
- [ ] Odebrane
- **Tylko Ty:** wygląd listy i Twoje menu.
- **Jak sprawdzić:** Ustawienia → Moduły: odznacz Pokój, Statystyki i Macierz. Obejrzyj menu boczne, „Więcej” na telefonie, „Sprawy” i Ctrl+cyfry. Zaznacz wszystko z powrotem.
- **Oczekiwany efekt:** schowane znikają z menu, pozostałe mają te same cyfry; po zaznaczeniu wraca wszystko razem z wybranym wcześniej widokiem Macierzy.
- **Nie przechodzi, gdy:** coś jest odznaczone od początku; inna strona zmienia cyfrę; dane nie wracają.

#### 1.76.0-NU.2 Schowane „Rutyny” i blok z rutyny (1.76.0)
- [ ] Odebrane
- **Tylko Ty:** pasek pulpitu i Twoja prawdziwa rutyna.
- **Jak sprawdzić:** odznacz Rutyny, zacznij i zakończ blok z rutyny z paska, dopisz mu krok w panelu. Zaznacz Rutyny z powrotem.
- **Oczekiwany efekt:** blok ma nazwę, długość i koszt jak zwykle, bez kroków i pytań o nie; po włączeniu są wszystkie kroki rutyny i dopisany na końcu.
- **Nie przechodzi, gdy:** pasek pyta o kroki; kroki rutyny nie wracają.

#### 1.76.0-NU.3 Schowane cele, „Strona B” i „Ocena puli” (1.76.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/features-*.test.ts`, `tests/e2e/nieuzywane.spec.ts`.
- **Jak sprawdzić:** odznacz je i otwórz plan poranny oraz „⋯” na paskach i w telefonie; wpisz w Ctrl K „włącz cele”.
- **Oczekiwany efekt:** nie ma tych wierszy ani „Ocena puli ▸”, a sygnały stoją dalej; Ctrl K włącza z „Cofnij”.
- **Nie przechodzi, gdy:** wiersz stoi albo „Zatwierdź” zapisuje za niego „pomiń”.

#### 1.76.0-KO.1 Dwa urządzenia: ta sama i różna odpowiedź (1.76.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa synchronizacja.
- **Jak sprawdzić:** na komputerze odznacz Macierz, a w tym samym czasie na telefonie Statystyki. W poniedziałek przyjmij te same poprawki na obu, gdy telefon jest bez internetu.
- **Oczekiwany efekt:** obie funkcje znikają na obu urządzeniach, a szablon zmienia się raz; bez pytania o konflikt.
- **Nie przechodzi, gdy:** pojawia się karta konfliktu; jedna zmiana przepada.

#### 1.76.0-TEL.1 Telefon: „Co poprawić” i lista funkcji (1.76.0)
- [ ] Odebrane
- **Tylko Ty:** dotyk na iPhonie (testy sprawdzają 320 i 390 px).
- **Jak sprawdzić:** rozwiń plan poranny w poniedziałek i „Więcej” → Ustawienia → Moduły, także przy tekście 130 %.
- **Oczekiwany efekt:** nic nie jest ucięte, a pola wyboru łatwo trafić.
- **Nie przechodzi, gdy:** słowa łamią się w środku; trudno trafić w pole.

### 1.75.0 – mniej klikania, runda 2: iPhone (D1125, D1127, D1128)

#### 1.75.0-TE.1 Arkusz „Teraz” w dwóch dotknięciach (1.75.0)
- [ ] Odebrane
- **Tylko Ty:** dotyk na iPhonie (`tests/e2e-mobile/arkusz-teraz.spec.ts` sprawdza 320 i 390 px).
- **Jak sprawdzić:** przy trwającym bloku dotknij linii „Teraz”, potem kolejno „Pauza”, „+30”, sygnał i osoba przy „Prośba teraz”. Po każdym sprawdź „Cofnij”.
- **Oczekiwany efekt:** arkusz wysuwa się od dołu, linia u góry stoi bez zmian; po wyborze znika sam, a pod linią przez 10 s jest wynik z „Cofnij”.
- **Nie przechodzi, gdy:** arkusz zostaje; wyniku nie ma; „Cofnij” odmawia zaraz po kliknięciu; coś jest ucięte.

#### 1.75.0-TE.2 Arkusz „Teraz”: kroki, zamykanie i pole „Do Skrzynki” (1.75.0)
- [ ] Odebrane
- **Tylko Ty:** klawiatura i gesty iPhone’a.
- **Jak sprawdzić:** otwórz „Ocena puli ▸” i „+ Do Skrzynki”; wpisz tekst, dotknij obok arkusza, otwórz pole znowu. Zamknij arkusz pociągnięciem uchwytu, „×” i dotknięciem tła. Szybko dwa razy dotknij „+15”.
- **Oczekiwany efekt:** krok ma „‹ Wstecz”, klawiatura nie zasłania pola, tekst czeka; dwa szybkie dotknięcia przedłużają raz.
- **Nie przechodzi, gdy:** tekst ginie; pole jest pod klawiaturą; przedłużenie zapisuje się dwa razy; otwiera się coś pod arkuszem.

#### 1.75.0-TE.3 „Odcinam się” i „Kroki ▸” z arkuszem „Teraz” (1.75.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/phone-now.test.ts`, `tests/fs/phone-now.test.ts`.
- **Jak sprawdzić:** w „Odcinam się” zacznij i zakończ prośbę z arkusza; przy rutynie dotknij „Kroki ▸” pod linią.
- **Oczekiwany efekt:** wynik z „Cofnij” stoi także w „Odcinam się”; „Kroki ▸” otwiera arkusz od razu na krokach.
- **Nie przechodzi, gdy:** wiersza nie ma; arkusz znika po pierwszym ptaszku.

#### 1.75.0-DO.1 Arkusz „Dodaj”: przyciski i dalsze pisanie (1.75.0)
- [ ] Odebrane
- **Tylko Ty:** klawiatura iPhone’a z podpowiedziami.
- **Jak sprawdzić:** „+” w dolnym menu, wpisz „Kupić” i przyjmij podpowiedź klawiatury, dotknij „Jutro”, pisz dalej „baterie”, dotknij „15 min” i „Ważne”, zapisz.
- **Oczekiwany efekt:** w polu stoi „Kupić baterie @jutro 15m”, klawiatura nie znika; sprawa ma „Wykonać” jutro, 15 min i „Ważne”.
- **Nie przechodzi, gdy:** słowa się sklejają; klawiatura się chowa; data trafia do „Termin”; słowa zostają w tytule.

#### 1.75.0-DO.2 „Na oś · HH:MM” z telefonu (1.75.0)
- [ ] Odebrane
- **Tylko Ty:** Twój prawdziwy dzień.
- **Jak sprawdzić:** wpisz tytuł i dotknij „Na oś · HH:MM”, potem „Cofnij” w dymku. Drugi raz wpisz godzinę, która dziś już minęła.
- **Oczekiwany efekt:** blok staje na wolnej godzinie, „Cofnij” zdejmuje sprawę i blok; przy minionej godzinie przycisk jest wyłączony, a powód stoi pod polem.
- **Nie przechodzi, gdy:** blok nachodzi na inny; po „Cofnij” coś zostaje.

#### 1.75.0-DO.3 „Prośba teraz” i „+ Blok” z pustego arkusza (1.75.0)
- [ ] Odebrane
- **Tylko Ty:** z ekranu „Dziś” i z „Więcej”.
- **Jak sprawdzić:** otwórz arkusz bez tekstu i dotknij osoby; powtórz to spod „Więcej”. Potem „+ Blok”.
- **Oczekiwany efekt:** w „Dziś” wynik stoi pod linią, spod „Więcej” mówi go dymek z „Cofnij”; „+ Blok” otwiera szkic w „Dziś”.
- **Nie przechodzi, gdy:** arkusz znika bez śladu; „Cofnij” nie zdejmuje prośby.

#### 1.75.0-SK.1 Skrót „Do Skrzynki”: ułożenie i Siri (1.75.0)
- [ ] Odebrane
- **Tylko Ty:** aplikacja Skróty na Twoim iPhonie.
- **Jak sprawdzić:** „Więcej” → „Telefon i synchronizacja” → „Skrót iPhone’a „Do Skrzynki””: skopiuj link, ułóż skrót według instrukcji. Uruchom go głosem, z ikony i – jeśli telefon go ma – przyciskiem czynności; raz przy zamkniętej aplikacji.
- **Oczekiwany efekt:** za każdym razem jedna sprawa z polskimi literami i dymek „Dodano do Skrzynki: … · Cofnij”.
- **Nie przechodzi, gdy:** nie da się znaleźć czynności po nazwie z instrukcji; tekst jest zakodowany albo ucięty; są dwie takie same sprawy albo żadna.

#### 1.75.0-SK.2 Skrót z godziną po zmianie dnia na komputerze (1.75.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa synchronizacja.
- **Jak sprawdzić:** przy zamkniętej aplikacji telefonu dodaj na komputerze blok na jutro, poczekaj na OneDrive, potem uruchom skrót z tekstem „Test @jutro 10:00”.
- **Oczekiwany efekt:** dymek „Dodano na oś: Test – jutro 10:00 · Cofnij”; jutro ma oba bloki; „Cofnij” zdejmuje tylko nowy.
- **Nie przechodzi, gdy:** pojawia się pytanie o konflikt; znika blok z komputera.

#### 1.75.0-LO.1 Logowanie do OneDrive po tej wersji (1.75.0)
- [ ] Odebrane
- **Tylko Ty:** przy najbliższym logowaniu.
- **Jak sprawdzić:** zaloguj się w aplikacji telefonu, gdy sama o to poprosi (albo wyloguj i zaloguj).
- **Oczekiwany efekt:** powrót z okna Microsoft jak dotąd.
- **Nie przechodzi, gdy:** logowanie zawisa albo kończy się błędem.

#### 1.75.0-KP.1 Komputer bez zmian (1.75.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e` i testy paska.
- **Jak sprawdzić:** pasek pulpitu, panel ikony i pasek okna: „⋯”, „Pauza”, „Przedłuż +15”.
- **Oczekiwany efekt:** jak w poprzedniej wersji, bez nowych linii po „Pauza” i „wypite”.
- **Nie przechodzi, gdy:** układ paska jest inny.

### 1.74.0 – mniej klikania, runda 2: dodawanie (D1120–D1124)

#### 1.74.0-NB.1 Podpowiedzi nowego bloku na Twojej historii (1.74.0)
- [ ] Odebrane
- **Tylko Ty:** Twoje prawdziwe bloki (zapis i kolejność sprawdzają `tests/e2e/podobne.spec.ts`, `tests/unit/similar.test.ts`).
- **Jak sprawdzić:** w „Dziś” kliknij „+ Blok”. Obejrzyj sześć podpowiedzi, wybierz jedną. Drugi raz wpisz dwie litery i kliknij „Anuluj” od razu po pisaniu, a trzeci raz wpisz je i naciśnij Enter.
- **Oczekiwany efekt:** sześć bloków, które naprawdę dodajesz ręcznie, z minutami; wybór zapisuje nazwę, podkategorię i długość; „Anuluj” działa za pierwszym kliknięciem; sam Enter zapisuje to, co wpisane.
- **Nie przechodzi, gdy:** są bloki z szablonu albo z usuniętej podkategorii; podpowiedzi są nietrafione; pierwsze kliknięcie nie działa; zostają wpisane litery zamiast nazwy.

#### 1.74.0-NB.2 Podpowiedzi w „Tygodniu” i „Szablonach” (1.74.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e/podobne.spec.ts`.
- **Jak sprawdzić:** w „Tygodniu” kliknij pustą godzinę i wybierz podpowiedź; potem przeciągnij zakres 2 godzin i wybierz inną. To samo na osi „Szablonów”.
- **Oczekiwany efekt:** wybór od razu dodaje blok; przeciągnięta długość zostaje.
- **Nie przechodzi, gdy:** długość zmienia się na inną niż przeciągnięta; podpowiedzi nie ma.

#### 1.74.0-SW.1 Podpowiedź podkategorii i czasu nowej sprawy (1.74.0)
- [ ] Odebrane
- **Tylko Ty:** Twoje dawne sprawy.
- **Jak sprawdzić:** w „Sprawach” i w okienku „Do Skrzynki” (skrót) wpisz tytuł podobny do dawnej sprawy, przyjmij podpowiedź klawiszem Tab, zapisz. Drugi raz zapisz bez przyjęcia. W okienku dopisz „!jutro @jutro 14:30”.
- **Oczekiwany efekt:** po Tab sprawa ma podpowiedzianą podkategorię i czas, bez Tab „Inne” i 30 min; w okienku widać całą podpowiedź i cały podgląd dat.
- **Nie przechodzi, gdy:** podpowiedź przyjmuje się sama; nadpisuje słowo z tytułu; coś jest ucięte; Tab bez podpowiedzi nie przechodzi dalej.

#### 1.74.0-PS.1 Prośba z okienka „Do Skrzynki” (1.74.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwe okienko nad innym programem.
- **Jak sprawdzić:** naciśnij skrót, wpisz „<imię z listy>: sprawdzić umowę 10m @jutro”, naciśnij Enter dwa razy, potem kliknij „Cofnij”.
- **Oczekiwany efekt:** przed Enter pod polem stoi „Prośba: <imię> · …” i przyciski osób; po zapisie „Dodano prośbę: … · Cofnij” zostaje także po drugim Enterze; „Cofnij” zdejmuje prośbę.
- **Nie przechodzi, gdy:** powstaje zadanie; „Cofnij” znika; przyciski osób są ucięte.

#### 1.74.0-PS.2 „+ Prośba do kolejki” z paska pulpitu (1.74.0)
- [ ] Odebrane
- **Tylko Ty:** Twój pasek przy 100 % i 125 %.
- **Jak sprawdzić:** „⋯” → „Prośba ▸” → „+ Prośba do kolejki”; dodaj dwie prośby pod rząd.
- **Oczekiwany efekt:** otwiera się okienko „Do Skrzynki” z przyciskami osób i „bez osoby”; obie sprawy są prośbami; strona „Sprawy” się nie otwiera.
- **Nie przechodzi, gdy:** wychodzi okno główne; przyciski nie mieszczą się w okienku; druga sprawa jest zadaniem.

#### 1.74.0-MS.1 Jedno menu sprawy z datami (1.74.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e`, `tests/web`.
- **Jak sprawdzić:** otwórz „…” i prawy przycisk na tej samej sprawie; „Wykonać ▸” → „Jutro”; potem zaznacz trzy sprawy i zmień priorytet; każde sprawdź „Cofnij”.
- **Oczekiwany efekt:** menu są takie same; każda zmiana ma linię z „Cofnij”, a grupa jedno wspólne.
- **Nie przechodzi, gdy:** menu różnią się pozycjami; „Cofnij” oddaje tylko część.

#### 1.74.0-CK.1 Ustawienia zmieniane z Ctrl K (1.74.0)
- [ ] Odebrane
- **Tylko Ty:** dźwięk i start z Windows na Twoim komputerze (liczby i pasek sprawdzają testy).
- **Jak sprawdzić:** Ctrl K: „bufor przejścia 10”, Enter, w dymku „Od dziś”, potem dwa razy Ctrl+Z. Dalej „wyłącz dźwięk” i „włącz uruchamiaj z Windows”; zajrzyj do Ustawień.
- **Oczekiwany efekt:** dymek mówi, od kiedy działa, i ma „Cofnij”; pierwsze Ctrl+Z oddaje całą zmianę; Ustawienia pokazują to samo co dymek.
- **Nie przechodzi, gdy:** zmiana działa od dziś bez „Od dziś”; Ustawienia pokazują coś innego; „Cofnij” oddaje połowę.

#### 1.74.0-TEL.1 Telefon: podpowiedzi i prośby dotykiem (1.74.0)
- [ ] Odebrane
- **Tylko Ty:** dotyk i klawiatura iPhone’a (`tests/e2e-mobile` sprawdza 320 i 390 px).
- **Jak sprawdzić:** „+ Blok” w „Dziś”, nowa sprawa i „Do Skrzynki”: dotknij podpowiedzi. Wpisz „<imię>: …”, dotknij innej osoby, potem „bez osoby”; zamknij arkusz „×” i otwórz znowu.
- **Oczekiwany efekt:** dotknięcie przyjmuje i klawiatura zostaje; nic nie jest ucięte; tekst i wybór „bez osoby” wracają po otwarciu; po zapisie jest „Cofnij”.
- **Nie przechodzi, gdy:** klawiatura się chowa i zapisuje litery; trudno trafić; powstaje zadanie zamiast prośby.

#### 1.74.0-TEL.2 Telefon: menu sprawy (1.74.0)
- [ ] Odebrane
- **Tylko Ty:** przewijanie długiego menu palcem.
- **Jak sprawdzić:** przytrzymaj sprawę, przewiń menu, wybierz „Termin ▸” → „Dziś”.
- **Oczekiwany efekt:** wszystkie pozycje są w zasięgu; dymek „Zmieniono „…”” ma „Cofnij”.
- **Nie przechodzi, gdy:** pozycji nie da się dosięgnąć; nie ma dymka.

### 1.73.0 – mniej klikania, runda 2: bloki (D1114–D1119)

#### 1.73.0-PR.1 Uchwyty minionego bloku na osi (1.73.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa mysz na Twoim ekranie (testy: `tests/e2e/past-*.spec.ts`, `tests/unit/engine/past-fix.test.ts`).
- **Jak sprawdzić:** w „Dziś” najedź na skończony blok i przeciągnij górną krawędź o 20 min w dół. Potem otwórz ten blok i zmień „Skończył się”. Na końcu dwa razy „Cofnij”.
- **Oczekiwany efekt:** przy krawędzi widać nowe godziny i „plan …”, po puszczeniu kafelek stoi w nowych godzinach, a nad osią jest linia „… · Cofnij”. Plan zostaje, jaki był.
- **Nie przechodzi, gdy:** uchwytów nie ma; klik po puszczeniu otwiera panel; zmienia się plan; „Cofnij” nie oddaje starych godzin; godzina z przyszłości zapisuje się bez słowa.

#### 1.73.0-PR.2 Luka „co tu było?” i czy pytanie jest dość ciche (1.73.0)
- [ ] Odebrane
- **Tylko Ty:** zwykły dzień z kilkoma lukami.
- **Jak sprawdzić:** w dniu z zaczętym blokiem kliknij przerywany kafelek i wybierz odpowiedź, przy drugiej „Wolne”, przy trzeciej „Inne ▸”. Raz użyj „Cofnij”.
- **Oczekiwany efekt:** jedno kliknięcie dopisuje odbyty blok, „Wolne” gasi pytanie, „Cofnij” oddaje lukę. Luki widać, ale nie odciągają uwagi od bloków.
- **Nie przechodzi, gdy:** pytanie stoi w dniu bez danych, na pasku albo w powiadomieniu; napisy mylą się z blokami.

#### 1.73.0-PR.3 Blok dopisany wstecz i „Usuń” (1.73.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/past-fix.test.ts`, `tests/e2e`.
- **Jak sprawdzić:** przeciągnij zakres w minionych godzinach i nadaj nazwę. W panelu zmień podkategorię. Potem kliknij „Usuń” i „Cofnij”.
- **Oczekiwany efekt:** „Dodano blok – odbyty · Cofnij”, blok od razu skończony. Po zmianie podkategorii godziny zostają, a energia liczy nową. „Usuń” zdejmuje go w całości i luka pyta znowu, „Cofnij” oddaje blok odbyty.
- **Nie przechodzi, gdy:** blok stoi jako pominięty albo pyta o wymianę; po zmianie podkategorii przesuwa się; po „Usuń” zostaje kafelek „poza planem”.

#### 1.73.0-PR.4 Minione godziny w „Tygodniu” i „3 dniach” (1.73.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e`.
- **Jak sprawdzić:** popraw krawędź minionego bloku i odpowiedz na lukę w kolumnie dzisiejszej i wczorajszej. W trakcie ciągnięcia naciśnij Esc.
- **Oczekiwany efekt:** to samo co w „Dziś”, a Esc puszcza bez zapisu.
- **Nie przechodzi, gdy:** puszczenie albo Esc otwiera dzień; klik w lukę otwiera okienko nowego bloku.

#### 1.73.0-SP.1 „Nachodzi na „X” · Przesuń resztę o N min” na paskach (1.73.0)
- [ ] Odebrane
- **Tylko Ty:** wygląd linii na Twoim pasku przy 100 % i 125 % (liczby i „Cofnij” sprawdzają testy).
- **Jak sprawdzić:** zacznij blok 20 min po czasie, tak by wchodził na następny. Spójrz na pasek pulpitu, panel ikony i pasek okna, kliknij przycisk, potem „Cofnij”. Drugi raz wejdź na następny blok przez pauzę.
- **Oczekiwany efekt:** wszędzie ta sama linia i te same minuty; klik daje „Przesunięto N bloków · Cofnij”, a „Cofnij” oddaje wszystkie godziny.
- **Nie przechodzi, gdy:** liczby się różnią; obok stoi „trwa dłużej niż plan”; po kliknięciu linia zostaje albo blok staje w przeszłości; tekst jest ucięty.

#### 1.73.0-SP.2 Skróty paska w innym programie (1.73.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwy Windows (zapis i odmowy pola sprawdzają testy).
- **Jak sprawdzić:** Ustawienia → „Ten komputer” → „Skróty paska”: wpisz np. Win+Alt+J, Win+Alt+K i Win+Alt+L. Przejdź do przeglądarki i naciśnij każdy; jeden przytrzymaj 3 s. Potem schowaj pasek „×” i naciśnij skrót jeszcze raz. Na końcu wpisz Ctrl+Alt+N.
- **Oczekiwany efekt:** dzieje się to, co mówi przycisk paska, na pasku przez 30 s stoi linia z „Cofnij”, a przeglądarka zostaje na wierzchu z fokusem. Przy schowanym pasku mówi dymek ikony, a „Cofnij” jest w jej panelu. Ctrl+Alt+N pole odrzuca z powodem.
- **Nie przechodzi, gdy:** wyskakuje okno albo powiadomienie; przeglądarka traci fokus; przytrzymanie robi dwie rzeczy; „ń” przestaje działać w innych programach.

#### 1.73.0-RE.1 Shift + przeciągnięcie i „Resztę też o…” (1.73.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa mysz (`tests/e2e/drag-rest.spec.ts` sprawdza zapis).
- **Jak sprawdzić:** w „Dziś” złap blok, po którym są inne, przytrzymaj Shift i przesuń o pół godziny; w trakcie puść i znowu wciśnij Shift. Potem przeciągnij inny blok bez Shifta i kliknij „Resztę też o…”.
- **Oczekiwany efekt:** bloki po nim pokazują się na nowych miejscach z przerywaną obwódką i napisem „Z resztą dnia +30 min · N bloków”. Po obu sposobach jedno „Cofnij” przywraca wszystko.
- **Nie przechodzi, gdy:** rusza się tylko jeden blok; podgląd nie reaguje na Shift; przycisku nie ma, choć po bloku są inne; „Cofnij” cofa tylko część.

#### 1.73.0-MD.1 Menu dnia w każdym widoku i „Skopiuj na jutro” (1.73.0)
- [ ] Odebrane
- **Tylko Ty:** wygląd menu w pięciu widokach.
- **Jak sprawdzić:** prawy przycisk na dniu w „Dziś”, „Tygodniu”, „3 dniach”, „Agendzie” i Kalendarzu. „Skopiuj na jutro” raz przy pustym jutrze, raz przy ułożonym.
- **Oczekiwany efekt:** te same pozycje w tej samej kolejności pod tytułem „Dzień DD.MM.RRRR”. Puste jutro kopiuje się od razu z „Cofnij”; ułożone najpierw pyta, a „Cofnij” przywraca je w całości.
- **Nie przechodzi, gdy:** w którymś widoku brakuje menu albo pozycji; plan jutra znika bez pytania; „Cofnij” nie oddaje pobudki.

#### 1.73.0-SZ.1 Godzina, nowy blok i odwołanie na stałe w szablonie (1.73.0)
- [ ] Odebrane
- **Tylko Ty:** Twój prawdziwy szablon (zapis i „Cofnij” sprawdzają testy).
- **Jak sprawdzić:** w „Dziś” przestaw blok z szablonu, otwórz go i kliknij „Zapisz godzinę na stałe w szablonie …”. Dodaj własny blok i zapisz go na stałe. Prawym przyciskiem odwołaj na stałe jeszcze inny blok. Zajrzyj do jutra, do wczoraj i na stronę „Szablony”; każde sprawdź „Cofnij”.
- **Oczekiwany efekt:** przycisk podaje nazwę szablonu i dzień; od tego dnia plan jest nowy, wczoraj zostaje po staremu, a w dniu zmienionym ręcznie pozostałe bloki stoją tam, gdzie stały. Blok ustawiony „po” odwołanym zostaje o swojej godzinie. „Szablony” mówią, od kiedy.
- **Nie przechodzi, gdy:** zmienia się dzień wcześniejszy; w dniu zmienionym ręcznie przeskakuje inny blok; nowy blok stoi dziś dwa razy; „Cofnij” oddaje tylko dzień albo tylko szablon.

#### 1.73.0-SZ.2 Seria, sesja, wykład i zajęcia zjazdu mówią, gdzie zmienić je na stałe (1.73.0)
- [ ] Odebrane
- **Tylko Ty:** treść zdań przy Twoich zajęciach.
- **Jak sprawdzić:** otwórz panel i menu takiego bloku.
- **Oczekiwany efekt:** nie ma przycisku, jest jedno zdanie, gdzie zmienisz go na stałe.
- **Nie przechodzi, gdy:** przycisk się pojawia albo zdanie prowadzi w złe miejsce.

#### 1.73.0-KO.1 Dwa urządzenia: zapis na stałe na komputerze, dzień na telefonie (1.73.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa synchronizacja (łączenie zapisów sprawdzają testy).
- **Jak sprawdzić:** zapisz godzinę bloku na stałe na komputerze, a na telefonie, zanim się zsynchronizuje, przesuń ten sam blok w jutrzejszym dniu.
- **Oczekiwany efekt:** jutro stoi tak, jak na telefonie, a następne dni – jak w szablonie; bez pytania o konflikt.
- **Nie przechodzi, gdy:** godzina z telefonu ginie albo pojawia się karta konfliktu.

#### 1.73.0-TEL.1 Telefon: uchwyty palcem i luka (1.73.0)
- [ ] Odebrane
- **Tylko Ty:** dotyk na iPhonie (`tests/e2e-mobile` sprawdza 320 i 390 px).
- **Jak sprawdzić:** w „Dziś” dotknij miniony blok, przeciągnij duży uchwyt, dotknij blok drugi raz. Potem dotknij lukę.
- **Oczekiwany efekt:** pierwsze dotknięcie daje uchwyty i pasek „Nie odbył się · Coś innego ▸ · Gotowe”, drugie arkusz; oś nie przewija się pod palcem.
- **Nie przechodzi, gdy:** uchwyt trudno złapać; strona się przewija; pasek zasłania menu.

#### 1.73.0-TEL.2 Telefon: „Nachodzi na…”, „Resztę też o…”, menu dnia i zapis na stałe (1.73.0)
- [ ] Odebrane
- **Tylko Ty:** dotyk na iPhonie.
- **Jak sprawdzić:** przeciągnij blok palcem i dotknij „Resztę też o…”. Przytrzymaj nagłówek dnia w „Tygodniu”, a w „Dziś” dotknij „⋯”. W arkuszu bloku zapisz godzinę na stałe. Gdy blok nachodzi na następny, dotknij przycisku pod linią „Teraz”.
- **Oczekiwany efekt:** przyciski widać całe i łatwo trafić; przytrzymanie otwiera menu, dotknięcie otwiera dzień; długa nazwa szablonu zawija się.
- **Nie przechodzi, gdy:** coś jest ucięte; dotknięcie trafia w sąsiedni przycisk; przytrzymanie otwiera dzień albo zaznacza tekst.

### 1.72.0 – mniej klikania, runda 2: poranek (D1108–D1113)

#### 1.72.0-PL.1 Plan poranny: jedna lista, jedno „Zatwierdź” i jedno „Cofnij” (1.72.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwy poranek z Twoim planem i folderem w OneDrive (`tests/web/morning-approve.test.ts`, `morning-undo.test.ts` i `tests/e2e/morning-list.spec.ts` sprawdzają zapis i cofanie).
- **Jak sprawdzić:** rano otwórz „Dziś”, przeczytaj „Zapisze: …” i kliknij „Zatwierdź” bez zmieniania odpowiedzi, potem „Cofnij” w dymku. Zaznacz coś innego (np. termin „na dziś”) i zatwierdź jeszcze raz.
- **Oczekiwany efekt:** dymek „Zapisano N odpowiedzi · Cofnij”, karta się zwija, granica zatwierdzona, plan bez zmian. „Cofnij” oddaje otwarty wczorajszy dzień, niezatwierdzoną granicę i listę z Twoimi zaznaczeniami. Dymek pojawia się w kilka sekund.
- **Nie przechodzi, gdy:** zapisze się coś, czego nie było w „Zapisze: …”; plan zmieni się bez zaznaczenia; po „Cofnij” coś zostaje bez słowa albo giną Twoje odpowiedzi; zapis trwa kilkanaście sekund.

#### 1.72.0-PL.2 Niezamknięte dni i blok z wczoraj w tej samej liście (1.72.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/morning-close.test.ts`, `tests/web/morning-undo.test.ts`, `tests/e2e/morning-list.spec.ts`.
- **Jak sprawdzić:** jednego wieczoru kliknij „Koniec pracy” i nie zamykaj dnia, innego zostaw dzień bez „Koniec pracy” i z biegnącym blokiem elastycznym. Rano kliknij „Zatwierdź”; w drugim przypadku najpierw zaznacz „skończyłem o …” i „jak zapisano”.
- **Oczekiwany efekt:** dzień z potwierdzonym końcem ma wiersz „Wczoraj: koniec pracy HH:MM” z zaznaczonym „jak zapisano” i zamyka się sam z „Zatwierdź”. Dzień z niejasnym końcem ma „?”, nic nie jest zaznaczone i bez odpowiedzi zostaje otwarty („Bez odpowiedzi zostaje: …”). „skończyłem o …” i zamknięcie wchodzą jednym kliknięciem.
- **Nie przechodzi, gdy:** godzina jest inna niż Twój klik; aplikacja sama zamyka dzień z niejasnym końcem; blok jest skończony, a dzień został otwarty.

#### 1.72.0-PL.3 Pytania check-inu, „Strona B” i cele rozwijane w miejscu (1.72.0)
- [ ] Odebrane
- **Tylko Ty:** wygląd w Twoim oknie w prawdziwy poniedziałek i na początku miesiąca (logika: `tests/web/goals-step.test.ts`, `morning-checkin.test.ts`).
- **Jak sprawdzić:** otwórz „pytania ▸” przy check-inie; w poniedziałek „pokaż ▸” przy „Strona B tygodnia”; na początku miesiąca „ustaw ▸” przy celach. Na końcu jedno „Zatwierdź”.
- **Oczekiwany efekt:** wszystko rozwija się pod swoim wierszem, bez osobnych kroków, a „Zatwierdź” zapisuje razem z resztą.
- **Nie przechodzi, gdy:** trzeba przejść przez osobny krok; wpisane cele giną; karta jest nieczytelna przy wielu wierszach.

#### 1.72.0-PA.1 „Zatwierdź” planu porannego z paska pulpitu, panelu ikony i paska okna (1.72.0)
- [ ] Odebrane
- **Tylko Ty:** wygląd linii na Twoim pasku przy 100 % i 125 % (`tests/fs/bar-morning.test.ts`, `tests/web/morning-bar.test.ts`, `tests/e2e/morning-bar.spec.ts` sprawdzają zapis).
- **Jak sprawdzić:** rano, zanim zatwierdzisz plan w oknie, kliknij „Zatwierdź” w linii „Plan poranny czeka” na pasku pulpitu, w ciągu 10 s „Cofnij”, potem zatwierdź z panelu ikony. Innego dnia zaznacz najpierw na karcie odpowiedź inną niż „bez zmian”.
- **Oczekiwany efekt:** pod słowami linii stoi lista „Zapisze: …”; zapis jest taki sam jak z karty, a „Cofnij” oddaje wszystko. We wszystkich paskach ta sama linia. Gdy na karcie czeka Twoje zaznaczenie, pasek ma samo „Otwórz”.
- **Nie przechodzi, gdy:** zapis różni się od karty; wczoraj zostaje otwarte mimo „wczoraj jak zapisano”; słowa są ucięte; pasek wychodzi nad inne okna.

#### 1.72.0-CH.1 „Check-in „jak zwykle” przyjmuje się sam” (1.72.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/checkin-auto.test.ts`, `tests/fs/checkin-auto.test.ts`, `tests/e2e/morning-bar.spec.ts`.
- **Jak sprawdzić:** Ustawienia → „Plan dnia” → włącz przełącznik. Nie odpowiadaj na „Jak się czujesz?”, zacznij pierwszy blok pracy i odczekaj minutę. Potem cofnij ten start na liście „Zrobione automatycznie”. Sprawdź też poranek po nocy krótszej niż zwykle.
- **Oczekiwany efekt:** pasek mówi „Check-in przyjęty: jak zwykle · Zmień · ×”; po cofnięciu startu linia znika, a pytanie wraca. Po krótkiej nocy nic się nie przyjmuje. Przy wyłączonym przełączniku wszystko działa jak dotąd.
- **Nie przechodzi, gdy:** check-in przyjmuje się przy bloku, który nie jest pracą, przy wyłączonym przełączniku albo po krótkiej nocy; zostaje po cofniętym starcie.

#### 1.72.0-WS.1 „Wstałem teraz” – w oknie, w „⋯” paska i w Ctrl K (1.72.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwy późniejszy poranek i pasek na Twoim pulpicie (`tests/fs/woke-now.test.ts`, `tests/unit/engine/woke-now.test.ts`, `tests/e2e/poranek-i-jutro.spec.ts` sprawdzają działanie).
- **Jak sprawdzić:** wstań później i przed 12:00, zanim cokolwiek zaczniesz, kliknij „Wstałem teraz” obok „pobudka” albo w „⋯” paska. Potem „Cofnij”. Drugi raz poczekaj, aż stały blok zacznie się sam, i dopiero wtedy kliknij „Cofnij”.
- **Oczekiwany efekt:** pobudka = teraz (do 5 min), poranne bloki idą później, rutyna zaczęta sama wraca do planu, bloki stałe stoją; wynik „Przesunięto N bloków o M min · Cofnij”. „Cofnij” oddaje wszystko naraz, a stały blok trwa dalej. Po ręcznym starcie bloku przycisku nie ma.
- **Nie przechodzi, gdy:** przesunął się blok stały; rutyna została na starej godzinie; wróciła tylko część albo odmowa, choć niczego nie zmieniałeś.

#### 1.72.0-WS.2 Karta „Wstałeś później?” w jednym kroku (1.72.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/late-wake-card.test.ts`, `tests/fs/late-wake.test.ts`.
- **Jak sprawdzić:** rano przeciągnij pierwszy blok o co najmniej 20 min później; raz wcześniej odwołaj śniadanie.
- **Oczekiwany efekt:** jedno pytanie z listą i „Zastosuj · Nie”; odwołanego bloku na liście nie ma; plan po „Zastosuj” jest dokładnie taki jak lista, całość cofa jedno „Cofnij”.
- **Nie przechodzi, gdy:** jest osobny krok „Tak”; plan różni się od listy; „Zastosuj” odmawia za każdym razem.

#### 1.72.0-JU.1 Rytuał: linia jutra z typem i pobudką (1.72.0)
- [ ] Odebrane
- **Tylko Ty:** wygląd linii w Twoim oknie (`tests/web/ritual-tomorrow.test.ts`, `tests/e2e/poranek-i-jutro.spec.ts` sprawdzają liczby i „Cofnij”).
- **Jak sprawdzić:** wieczorem otwórz „Rytuał zamknięcia”. Zmień pobudkę jutra, Enter, „Cofnij”; tak samo typ dnia. Na końcu Ctrl+Enter.
- **Oczekiwany efekt:** linia „Jutro <dzień> · <typ> ▾ · pobudka … · pierwszy stały blok … · N bloków · Otwórz jutro”, te same liczby co po „Otwórz jutro”; pora snu przelicza się od razu, a „Cofnij” ją oddaje.
- **Nie przechodzi, gdy:** liczby są inne; tekst jest ucięty; Ctrl+Enter nie zamyka dnia.

#### 1.72.0-KO.1 Dwa urządzenia: to samo „Zatwierdź” na komputerze i na telefonie (1.72.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa synchronizacja OneDrive i telefonu (`tests/web/morning-approve.test.ts` sprawdza łączenie zapisów).
- **Jak sprawdzić:** kliknij „Zatwierdź” na komputerze i na telefonie, zanim się zsynchronizują.
- **Oczekiwany efekt:** przy tych samych odpowiedziach nie ma pytania o konflikt.
- **Nie przechodzi, gdy:** pojawia się karta konfliktu albo dwa check-iny.

#### 1.72.0-TEL.1 Telefon: lista poranka i „Zatwierdź” przyklejone nad dolnym menu (1.72.0)
- [ ] Odebrane
- **Tylko Ty:** dotyk na iPhonie (`tests/e2e-mobile/morning-list-phone.spec.ts` sprawdza 320 i 390 px oraz tekst 130 %).
- **Jak sprawdzić:** rano otwórz „Dziś”, przewiń listę, rozwiń „pytania ▸”, zatwierdź i cofnij. Zwiń kartę, gdy czeka check-in.
- **Oczekiwany efekt:** „Zatwierdź” na całą szerokość stoi nad dolnym menu, osiem pytań mieści się nad nim; zwinięta karta to jeden niski wiersz.
- **Nie przechodzi, gdy:** przycisk zasłania pytania albo menu; coś jest ucięte; zwinięta karta ma „Zatwierdź” bez słów, co zapisze.

#### 1.72.0-TEL.2 Telefon: „Zatwierdź” pod zwiniętą linią „Teraz”, „Wstałem teraz” i jutro w rytuale (1.72.0)
- [ ] Odebrane
- **Tylko Ty:** dotyk na iPhonie (`tests/e2e-mobile/morning-bar-phone.spec.ts`, `poranek-i-jutro-phone.spec.ts`).
- **Jak sprawdzić:** rano spójrz pod linię „Teraz”, kliknij „Zatwierdź” i „Cofnij”. Gdy wstaniesz później – „Wstałem teraz” obok godziny pobudki. Wieczorem zmień pobudkę jutra na karcie rytuału.
- **Oczekiwany efekt:** wiersz planu z listą stoi od razu, wynik i „Cofnij” są w tym samym miejscu; „Wstałem teraz” trafia się palcem; jutro stoi w trzech wierszach.
- **Nie przechodzi, gdy:** słowa są ucięte; wiersz pojawia się dopiero po rozwinięciu paska; dotknięcie trafia w sąsiedni przycisk.

### 1.71.0 – mniej klikania, runda 2: krótkie skróty (D1094–D1107, D1126)

#### 1.71.0-PA.1 Pasek pulpitu: „Przedłuż +15” od razu, linia „Przedłużono do … · +15 · +30 · Cofnij” (1.71.0)
- [ ] Odebrane
- **Tylko Ty:** wygląd wiersza na Twoim pasku przy 100 % i 125 % (`tests/e2e/bar-click-lines.spec.ts`, `tests/fs/widget.test.ts` i `bar-windows.spec.ts` w CI sprawdzają działanie).
- **Jak sprawdzić:** przy biegnącym bloku kliknij „Przedłuż +15”, w linii „+15”, potem „Cofnij”. Drugi raz: zostaw blok ok. 20 min po planowanym końcu i kliknij „Przedłuż +15” przy „Dalej?”.
- **Oczekiwany efekt:** godzina końca rośnie od razu, bez listy długości; jedno „Cofnij” przywraca pierwotny koniec. Po minionym końcu nowy koniec wypada ok. 15 min od teraz (pełne 5 min), a „Dalej?” znika. Wiersz paska ma najwyżej dwie linie, nazwy są całe.
- **Nie przechodzi, gdy:** pojawia się lista długości; „Cofnij” cofa tylko ostatnie dołożenie; linia pokazuje godzinę, która już minęła; przyciski są ucięte albo stoją w trzeciej linii.

#### 1.71.0-PA.2 „Skończyłem” przy bloku zadania odhacza zadanie – z paska, panelu bloku, menu kafelka i Ctrl K (1.71.0)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/finished-task.test.ts`, `tests/web/behind-before.test.ts`, `tests/e2e/bar-click-lines.spec.ts`.
- **Jak sprawdzić:** skończ blok zadania „Skończyłem” z paska; przy innych blokach zadań – z panelu bloku, z menu kafelka i z Ctrl K. Przy jednym kliknij „Wraca na listę”, przy innym „Cofnij”.
- **Oczekiwany efekt:** linia „Skończono: … · zadanie zrobione · Wraca na listę · Cofnij”, zadanie w „Zrobione”; „Wraca na listę” zostawia blok skończony, a zadanie wraca; „Cofnij” przywraca blok i zadanie. „Zadanie zrobione?” pada tylko po blokach skończonych inaczej.
- **Nie przechodzi, gdy:** pytanie „Zadanie zrobione?” mignie po „Skończyłem”; w którymś miejscu zadanie zostaje otwarte; „Cofnij” przywraca tylko blok.

#### 1.71.0-PA.3 „Przerwa?” milczy przed zaplanowaną regeneracją; „Mniej pytań” od razu po sygnale (1.71.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/widget-view.test.ts`, `tests/fs/widget.test.ts`.
- **Jak sprawdzić:** pracuj ciągiem do progu przerwy (90 min), mając w planie regenerację za ok. 10 min. Osobno: „⋯” → „okulary”.
- **Oczekiwany efekt:** „Przerwa?” się nie pojawia; gdy regeneracja się nie zacznie, pytanie pada najwyżej 15 min później. Po sygnale stoi „Sygnał: okulary · Cofnij · Mniej pytań”, a gdy tryb już działa – bez tego przycisku.
- **Nie przechodzi, gdy:** pytanie pada mimo regeneracji w planie albo nie pada wcale, gdy regeneracja przepadła; pojawia się osobne „Włączyć mniej pytań?”.

#### 1.71.0-DN.1 Jedna linia dnia: „Jak minął dzień? · lżej · jak zwykle · ciężej · N według planu ▸ · jeszcze pracuję ▸” (1.71.0)
- [ ] Odebrane
- **Tylko Ty:** wygląd na pasku pulpitu, w panelu ikony i na pasku okna (logikę sprawdzają `tests/fs/bar-day-line.test.ts`, `tests/web/bar-day-line.test.ts`).
- **Jak sprawdzić:** po pracy, bez potwierdzonego końca, spójrz na pasek pulpitu, panel ikony i pasek okna. Rozwiń „N według planu ▸” i „jeszcze pracuję ▸”. Kliknij ocenę, potem „Cofnij”.
- **Oczekiwany efekt:** stoi jedna linia zamiast „Koniec pracy?” i „Jak minął dzień?”, wszędzie z tymi samymi odpowiedziami; może zająć dwa wiersze, nic nie jest ucięte. Ocena kończy pracę i zamyka dzień („Dzień zamknięty · … · Cofnij” przez 10 s); „Cofnij” przywraca otwarty dzień, bloki bez zapisu i trwającą pracę.
- **Nie przechodzi, gdy:** stoją dwa osobne pytania; tekst jest ucięty; po ocenie praca dalej trwa; „Cofnij” działa tylko częściowo albo trzeba go szukać w „⋯”.

#### 1.71.0-DN.2 Rytuał: „Zamknij dzień · N według planu” i „Zamknij bez nich” (1.71.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/close-by-plan.test.ts`, `tests/web/ritual-close-by-plan.test.ts`, `tests/e2e/close-by-plan.spec.ts`.
- **Jak sprawdzić:** wieczorem, z blokami, których czas minął bez startu, otwórz rytuał i kliknij „Zamknij dzień · N według planu”, potem „Cofnij” w dymku. Powtórz z „Zamknij bez nich”.
- **Oczekiwany efekt:** jedno kliknięcie potwierdza N bloków i zamyka dzień, „Cofnij” przywraca wszystko; „Zamknij bez nich” zamyka dzień, a bloki zostają bez zapisu.
- **Nie przechodzi, gdy:** N różni się od liczby bloków bez zapisu; trzeba drugiego kliknięcia; „Cofnij” zostawia potwierdzone bloki; „Zamknij bez nich” zapisuje je jako odbyte.

#### 1.71.0-DN.3 „Niezrobione z „Dziś”: N · Wszystkie jutro (N) · Pokaż ▸” (1.71.0)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/bar-day-line.test.ts`, `tests/web/ritual-close-by-plan.test.ts`, `tests/e2e/close-by-plan.spec.ts`.
- **Jak sprawdzić:** zostaw niezrobione sprawy na „Dziś”, w tym jedną z późniejszą datą „Wykonać”. Kliknij „Wszystkie jutro (N)” w rytuale albo obok „Dzień zamknięty” w pasku; sprawdź też „Pokaż ▸”.
- **Oczekiwany efekt:** dymek „N spraw na jutro · Cofnij”; rano sprawy same stoją na „Dziś”; sprawa z późniejszą datą zostaje przy niej i nie liczy się w nawiasie. „Pokaż ▸” z paska otwiera rytuał od razu na liście spraw.
- **Nie przechodzi, gdy:** własna późniejsza data się zmienia; rano spraw nie ma na „Dziś”; „Pokaż ▸” otwiera zwiniętą kartę.

#### 1.71.0-ME.1 Menu bloku: „Na jutro” i „Powtarzaj” (1.71.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/tomorrow-entry.test.ts`, `tests/web/repeat-entry.test.ts`, `tests/e2e/block-repeat.spec.ts`.
- **Jak sprawdzić:** prawy przycisk na bloku w „Dziś” i w „Tygodniu” → „Na jutro”, „Cofnij”; potem „Powtarzaj” → „w dni robocze”, „Cofnij”.
- **Oczekiwany efekt:** blok przechodzi na jutro bez okna; seria powstaje bez panelu, dymek mówi regułę; „Cofnij” przywraca blok i usuwa całą serię.
- **Nie przechodzi, gdy:** otwiera się okno wyboru daty albo panel; po „Cofnij” zostaje część serii.

#### 1.71.0-ME.2 „Szablony”: Ctrl+C i Ctrl+V (1.71.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/template-paste.test.ts`, `tests/e2e/template-paste.spec.ts`.
- **Jak sprawdzić:** zaznacz blok w szablonie, Ctrl+C, przejdź do drugiego i trzeciego szablonu, Ctrl+V. Osobno skopiuj blok zadania z „Dziś” i wklej do szablonu.
- **Oczekiwany efekt:** blok staje o tej samej godzinie w każdym szablonie, linia ma „Cofnij”; blok zadania ma w szablonie nazwę zadania.
- **Nie przechodzi, gdy:** nic się nie wkleja, zmienia się godzina, blok zadania traci nazwę albo „Cofnij” zostawia kopię.

#### 1.71.0-ME.3 Dzień po zjeździe: „Zmień na regeneracyjny · Zostaw” (1.71.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwy poniedziałek po zjeździe z Twoim planem (`tests/web/regen-after-classes.test.ts`, `tests/e2e/regen-after-classes.spec.ts` sprawdzają logikę).
- **Jak sprawdzić:** w drugim dniu zjazdu sprawdź, że karty nie ma. W poniedziałek kliknij „Zmień na regeneracyjny”, obejrzyj plan i kliknij „Cofnij”.
- **Oczekiwany efekt:** typ dnia zmienia się jednym kliknięciem, dymek mówi, ile bloków zaparkowano i jaka jest granica; „Cofnij” mówi „Dzień przywrócony” i dzień wygląda jak przed kliknięciem.
- **Nie przechodzi, gdy:** karta stoi w drugim dniu zjazdu; dymek „Nie zapisano”; po „Cofnij” zostają zaparkowane bloki, zmieniony typ albo granica.

#### 1.71.0-US.1 „Co nowego”: jedna linia, która czeka na „×”, i sekcja w Ustawieniach (1.71.0)
- [ ] Odebrane
- **Tylko Ty:** pierwszy start po prawdziwej aktualizacji (`tests/web/whats-new.test.ts` sprawdza logikę).
- **Jak sprawdzić:** po aktualizacji otwórz okno, zamknij aplikację bez klikania „×” i otwórz ją znowu; rozwiń linię, kliknij „×” i uruchom jeszcze raz. Zajrzyj do Ustawienia → „Co nowego”.
- **Oczekiwany efekt:** zwinięta linia „Co nowego w wersji 1.71.0 ▸” stoi po obu startach, po „×” nie wraca; w Ustawieniach najnowsze wydanie jest rozwinięte, a „Starsze wydania (N)” pokazuje resztę.
- **Nie przechodzi, gdy:** linia znika sama po restarcie, otwiera się rozwinięta albo wraca po „×”; w tekście widać „**”.

#### 1.71.0-US.2 „Skopiuj podkategorię” i „Skopiuj wykład” (1.71.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e/copy-subcategory-lecture.spec.ts`.
- **Jak sprawdzić:** Ustawienia → Kategorie → „więcej” → „Skopiuj podkategorię”; Plan wykładów → „Skopiuj wykład” i „+ Wykład”.
- **Oczekiwany efekt:** kopia ma koszty, warianty, kolor i kalendarz, a nazwa czeka na wpisanie; nowy wykład ma daty semestru z poprzedniego.
- **Nie przechodzi, gdy:** brakuje któregoś pola; kopia wykładu przejmuje nazwę; daty to dzisiejszy dzień.

#### 1.71.0-KO.1 Dwa urządzenia: to samo zadanie odhaczone na obu; „Przyjmij nowsze” przy konflikcie bloku (1.71.0)
- [ ] Odebrane
- **Tylko Ty:** prawdziwa synchronizacja OneDrive i telefonu (`tests/fs/data.test.ts`, `tests/fs/cases-repeat.test.ts` sprawdzają łączenie zapisów).
- **Jak sprawdzić:** odłącz telefon od sieci, skończ ten sam blok zadania na telefonie i na komputerze, włącz sieć. Osobno zmień godzinę tego samego bloku na obu urządzeniach bez sieci.
- **Oczekiwany efekt:** zadanie jest zrobione na obu, bez pytania. Przy bloku stoi linia z „Pokaż” i „Przyjmij nowsze”; bez kliknięcia nic się nie wybiera.
- **Nie przechodzi, gdy:** pytanie o dwie wersje „zrobione”; zadanie wraca na listę; konflikt bloku rozstrzyga się sam albo linia nie ma „Przyjmij nowsze”.

#### 1.71.0-TEL.1 Telefon: odpowiedzi od razu pod zwiniętą linią „Teraz”, po jednym pytaniu, z „Cofnij” (1.71.0)
- [ ] Odebrane
- **Tylko Ty:** dotyk palcem na iPhonie (`tests/web/phone-row.test.ts`, `tests/fs/phone-row.test.ts` i `tests/e2e-mobile/wiersz-pytan.spec.ts` sprawdzają kolejność, szerokości 320–430 px i tekst 130 %).
- **Jak sprawdzić:** nie rozwijaj paska. Rano, z nieodhaczoną rutyną, odpowiedz na „Jak się czujesz?”. Skończ blok zadania z samej linii, poczekaj 10 s, odpowiedz na „Jak poszło?” i kliknij „Cofnij”. Przy rutynie dotknij „Kroki ▸”. Wieczorem, z blokami bez zapisu, zamknij dzień z tego samego miejsca. Raz dotknij osi w chwili, gdy wiersz się pojawia.
- **Oczekiwany efekt:** pod linią stoi jeden wiersz z odpowiedziami; po dotknięciu w tym samym miejscu przez 10 s jest wynik z „Cofnij” (po „Skończyłem” bloku zadania także „Wraca na listę”), potem następne pytanie albo wiersz znika. „Cofnij” przywraca pytanie. „Kroki ▸” rozwija pasek od razu na krokach rutyny. Przez ok. pół sekundy po pojawieniu się wiersza dotknięcie osi nic nie otwiera, przewijanie działa.
- **Nie przechodzi, gdy:** trzeba rozwinąć pasek, żeby odpowiedzieć; stoją dwa pytania naraz; po „Skończyłem” nie widać „Cofnij”; rano zamiast „Jak się czujesz?” stoi rutyna; dotknięcie trafia w kafelek, który się właśnie przesunął, albo ekran nie reaguje dłużej niż sekundę.

#### 1.71.0-TEL.2 Telefon: stopka bloku „Na jutro · Inny dzień…”, „Co nowego” w Ustawieniach (1.71.0)
- [ ] Odebrane
- **Automatycznie:** `tests/e2e-mobile/axis-offer.spec.ts`, `tests/web/tomorrow-entry.test.ts`.
- **Jak sprawdzić:** dotknij niezaczętego bloku elastycznego, potem sesji albo wykładu. Otwórz Ustawienia → „Co nowego”.
- **Oczekiwany efekt:** przy zwykłym bloku stoi „Na jutro” i „Inny dzień…”, przy sesji i wykładzie „Na jutro” nie ma; opisy wydań są w Ustawieniach.
- **Nie przechodzi, gdy:** „Na jutro” przenosi sesję albo wykład; przyciski stopki się nie mieszczą.

### 1.70.0 – poprawki z przeglądu poprawności i odbioru maszynowego (D1088–D1092)

Logikę tych poprawek sprawdzają testy (ponad 50 poprawek, `docs/przeglad-poprawnosci/naprawy.md`); tu tylko to, czego testy nie widzą, i rzut oka na każdą zmianę widoczną. Zmiany D1088–D1092 są rozstrzygnięte wg profilu – Twoja ocena w „Do przejrzenia” (`docs/postep.md`); D1091 czeka na jawną odpowiedź.

#### 1.70.0-AK.1 Następna aktualizacja: rosnący procent na banerze; wyłączony strażnik nie instaluje przy logowaniu (1.70.0)
- [ ] Odebrane
- **Tylko Ty:** Autostart Windows, wylogowanie i pobieranie z GitHuba (`tests/unit/updater.test.ts` – postęp co 250 ms, `tests/unit/update-controller.test.ts` – czekanie ≤ 15 s na strażnika, `tests/unit/install.test.ts` – kopia strażnika sprawdzają logikę).
- **Jak sprawdzić:** gdy przyjdzie wersja nowsza niż 1.70.0, patrz na baner w trakcie pobierania. Gdy jest pobrana, a jeszcze nie zainstalowana: Menedżer zadań → Autostart → wyłącz „Regulated Day Guard”, wyloguj się i zaloguj; potem zamknij aplikację („Zakończ” z ikony). Na koniec włącz wpis z powrotem. Opcjonalnie (przy instalacji zaplanowanej na noc): usuń `update\<wersja>\rd-guard.exe` przed jej godziną.
- **Oczekiwany efekt:** baner „Pobieram wersję X: N %” rośnie w trakcie pobierania (nie stoi na jednej liczbie do końca); po zalogowaniu aplikacja startuje normalnie (najpóźniej po ok. 15 s), a instalacja idzie dopiero przy wyjściu; opcjonalnie – w `main.log` „brak kopii strażnika w … – skopiowana z folderu instalacji”, a instalacja kończy się.
- **Nie przechodzi, gdy:** procent stoi przez całe pobieranie albo skacze od razu do 100 %; przy logowaniu zamiast aplikacji startuje instalacja; po wyjściu wersja się nie instaluje; bez `rd-guard.exe` nocna instalacja nie rusza albo zostawia aplikację niezainstalowaną.

#### 1.70.0-AK.2 Laptop: blokada usypiania trzyma się po wybudzeniu (1.70.0)
- [ ] Odebrane
- **Tylko Ty:** uśpienie i wybudzenie laptopa (samotest pomocnika `tests/update/helper.spec.ts` – tylko CI Windows).
- **Jak sprawdzić:** w bloku, który nie pozwala zasnąć komputerowi (sesja – jak E4a.5), uśpij laptopa na ponad 1 min i wybudź go. Ustawienia → „Otwórz logi” → `helper.log`.
- **Oczekiwany efekt:** zaraz po wybudzeniu w `helper.log` nie ma wpisu „blokada usypiania zwolniona: aplikacja nie podała stanu od 30 s”; do końca bloku komputer sam nie zasypia.
- **Nie przechodzi, gdy:** wpis o zwolnieniu blokady pojawia się zaraz po wybudzeniu; laptop zasypia sam w trakcie bloku po wybudzeniu.

#### 1.70.0-DA.1 Dwa komputery: zmiana bloku usuniętego na drugim – pytanie, „Zostaw moje” do Historii (1.70.0)
- [ ] Odebrane
- **Tylko Ty:** dwa komputery i OneDrive (`tests/fs/data.test.ts`, `tests/fs/questions-gone-item.test.ts` sprawdzają logikę).
- **Jak sprawdzić:** na komputerze A wstrzymaj synchronizację OneDrive. Na B usuń blok dzisiejszego dnia. Na A (bez synchronizacji) dopisz temu blokowi notatkę, potem wznów synchronizację i poczekaj, aż oba pliki się spotkają. Na A odpowiedz „Zostaw moje”; otwórz Historię dnia.
- **Oczekiwany efekt:** na A pojawia się pytanie o ten blok; po „Zostaw moje” pytanie znika i nie wraca, w Historii dnia jest wersja „wersja z konfliktu” z dopisaną notatką, a w dniu nie ma pustego bloku bez nazwy.
- **Nie przechodzi, gdy:** notatka ginie bez pytania; pytanie wraca po „Zostaw moje” (pętla); w Historii nie ma wersji z notatką; na osi zostaje pusty kafel albo blok bez nazwy.

#### 1.70.0-DA.2 Kopia folderu przywrócona w nowe miejsce przy odłączonym starym (1.70.0)
- [ ] Odebrane
- **Tylko Ty:** OneDrive i dwa komputery (`tests/fs/restore.test.ts`).
- **Jak sprawdzić:** odłącz stary folder danych (np. dysk albo folder OneDrive niedostępny), potem Ustawienia → Kopia → przywróć kopię jako cały folder do nowego miejsca (jak E6d.3). Na drugim komputerze poczekaj na synchronizację.
- **Oczekiwany efekt:** przywracanie kończy się w nowym miejscu; na drugim komputerze nie pojawia się pusty stary folder z samym `.moved.json`, a baner przeniesienia działa jak w E6d.4.
- **Nie przechodzi, gdy:** przywracanie przerywa błąd o starym folderze; w OneDrive powstaje pusty stary folder z `.moved.json`; drugi komputer zostaje przy pustym folderze.

#### 1.70.0-DA.3 Plik „Tylko do odczytu”: komunikat ze ścieżką, po zdjęciu atrybutu zapis (D1090) (1.70.0)
- [ ] Odebrane
- **Tylko Ty:** atrybut pliku Windows (`tests/fs/atomic-readonly.test.ts`, `tests/unit/config-write-retry.test.ts` sprawdzają logikę). Słowo komunikatu – wg profilu, do przejrzenia (D1090).
- **Jak sprawdzić:** w folderze danych ustaw na `rd.json` (Właściwości) „Tylko do odczytu” i zmień coś w Ustawieniach; potem zdejmij atrybut. Drugi raz z `%APPDATA%\Regulated Day\config.json`: atrybut, zmień zoom (Ctrl+plus), zdejmij atrybut, odczekaj ponad 5 s i uruchom aplikację ponownie.
- **Oczekiwany efekt:** zapis czeka z komunikatem „Plik <pełna ścieżka> ma atrybut „tylko do odczytu” – zdejmij go we właściwościach pliku.” (bez przycisku „Zdejmij blokadę”); po zdjęciu atrybutu zmiana zapisuje się sama; zoom zostaje po ponownym uruchomieniu.
- **Nie przechodzi, gdy:** zamiast tego ogólny błąd zapisu bez ścieżki; zmiana ginie po zdjęciu atrybutu; zoom wraca do starego po ponownym uruchomieniu.

#### 1.70.0-EB.1 Ekran błędu widoku zamiast pustego okna (D1091 – czeka na Twoją odpowiedź) (1.70.0)
- [ ] Odebrane
- **Tylko Ty:** wygląd nowego ekranu (`tests/web/error-boundary.test.ts`, `tests/web/error-boundary-root.test.ts`, `tests/mobile/shell-error-boundary.test.ts` sprawdzają teksty i przyciski). D1091 – wg profilu, wymaga jawnej odpowiedzi w „Do przejrzenia”.
- **Jak sprawdzić:** zwykłym klikaniem błędu się nie wywoła: poproś sesję o wersję deweloperską (Regulated Day Dev) z wymuszonym błędem widoku albo obejrzyj ekran, gdy błąd zdarzy się sam. Obejrzyj okno główne (inny ekran niż „Dziś” i sam „Dziś”), pasek pulpitu, panel ikony i „Do Skrzynki”.
- **Oczekiwany efekt:** w oknie głównym tytuł „Ten widok napotkał błąd”, pierwsza linia przyczyny, zdanie „Dane na dysku nie zostały naruszone.” i przyciski „Spróbuj ponownie”, „Wróć do „Dziś”” (nie na samym „Dziś”) i „Otwórz logi”; na pasku, w panelu i w małych oknach jedna linia z „Spróbuj ponownie”; menu boczne i reszta okna działają dalej.
- **Nie przechodzi, gdy:** okno jest puste (białe albo ciemne) bez słowa; „Spróbuj ponownie” nic nie robi przy błędzie, który minął; „Wróć do „Dziś”” stoi na ekranie „Dziś”; ekran błędu zasłania pasek pulpitu nad innymi oknami.

#### 1.70.0-PK.1 Panel ikony zalicza „Dalej?” jako zobaczone przy otwarciu (1.70.0)
- [ ] Odebrane
- **Tylko Ty:** panel ikony w zasobniku i powiadomienie Windows (`tests/web/bar-panel-seen.test.ts` sprawdza logikę).
- **Jak sprawdzić:** gdy na pasku pulpitu jest „Dalej?”, otwórz panel z ikony, po 3 s zamknij go Esc. Innym razem otwórz panel z powiadomienia, gdy okno nie ma fokusu. Zajrzyj do pliku logu dnia tego komputera w folderze danych.
- **Oczekiwany efekt:** w logu dnia jest wpis `question.seen` z `"how":"panel"` po każdym z obu otwarć; pytanie nie wraca jako „niezobaczone”.
- **Nie przechodzi, gdy:** wpisu nie ma, gdy panel otwarto i zamknięto bez rozwijania „⋯”; po otwarciu z powiadomienia pytanie liczy się jako niezobaczone.

#### 1.70.0-DZ.1 Noc zmiany czasu na letni: godzina 2:30 odrzucona z komunikatem w każdym polu (1.70.0)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/quick-words.test.ts`, `tests/web/end-at.test.ts`, `tests/web/skipped-hour-fields.test.ts` (CZ-3, T6274) – Ty: rzut oka.
- **Jak sprawdzić:** doba 27.03.2027 (zegar przesuwa się w nocy z 2:00 na 3:00): blok tej doby, panel → wpisz 2:30 w „Godzina początku”, potem w „Koniec”. To samo w okienku bloku w „Tygodniu”, w „Zaplanuj…” i w „Do Skrzynki” („Raport @27.03.2027 2:30”).
- **Oczekiwany efekt:** pod polem (albo w okienku) komunikat „Tej godziny nie ma w tym dniu – zegar przesunięto z 2:00 na 3:00”, godzina bloku bez zmian; ten sam tekst wszędzie.
- **Nie przechodzi, gdy:** godzina 2:30 zapisuje się (albo zamienia na 3:30 bez słowa); komunikat jest tylko w części pól; inne słowa w różnych miejscach.

#### 1.70.0-DZ.2 „Cofnij”: reszta zaparkowanego bloku przeniesiona na jutro; kopia dnia z dniem zmienionym po kopii (D1089) (1.70.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/parked-rest-undo.test.ts`, `tests/unit/engine/group-edit.test.ts` (CO-2), `tests/fs/window-edits.test.ts` (DZ-1, D1089) – Ty: rzut oka. Reguła „Cofnij” kopii dnia – wg profilu, do przejrzenia (D1089).
- **Jak sprawdzić:** zaparkuj biegnący blok, potem na liście „Zaparkowane” „Przenieś na…” jutro; kliknij „Cofnij” w dymku. Drugi raz: grupowe „Zaparkuj”, przeniesienie reszty na jutro i Ctrl+Z. Potem „Skopiuj ten dzień do…” jutro, dodaj blok w jutrze i Ctrl+Z.
- **Oczekiwany efekt:** dymek „Przeniesiono: <nazwa> (reszta) na <dzień> · Cofnij” cofa oba dni; po Ctrl+Z blok nie biegnie znowu; „Cofnij” kopii zostawia jutro bez zmian i mówi „1 dzień zmieniony od tego czasu – został”.
- **Nie przechodzi, gdy:** „Cofnij” przenosi tylko jeden dzień albo nie ma go w dymku; po Ctrl+Z blok biegnie od nowa; „Cofnij” kopii usuwa blok dodany po kopii.

#### 1.70.0-DZ.3 Słowa: „· pauza” na kaflu zapauzowanego bloku, „↻ <nazwa>” w pytaniach o serię (D1088, D1092) (1.70.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/swap-axis.test.ts` (D1092), `tests/web/record-title.test.ts` (D1088) – Ty: rzut oka na słowa. Oba słowa – wg profilu, do przejrzenia.
- **Jak sprawdzić:** zapauzuj biegnący blok i spójrz na kafel w „Dziś” i na telefonie. Gdy zdarzy się pytanie albo baner o pliku serii (np. „Nie mogę teraz odczytać”, pytanie kolejki, „Historia”), przeczytaj nazwę rekordu.
- **Oczekiwany efekt:** kafel mówi „… · pauza” zamiast „… · biegnie”; w pytaniach i banerach seria nazywa się „↻ <nazwa bloku>” (np. „↻ Siłownia”), a gdy serii nie da się znaleźć – „Seria”; to samo słowo co w Historii i „Ostatnio usunięte”.
- **Nie przechodzi, gdy:** kafel zapauzowanego bloku dalej mówi „biegnie”; w pytaniu albo banerze stoi „Rekord” zamiast nazwy serii.

#### 1.70.0-EK.1 Rytuał z paska pulpitu przy otwartym „Kalendarzu”: karta u góry (1.70.0)
- [ ] Odebrane
- **Automatycznie:** E2E `tests/e2e/ritual-open-scroll.spec.ts`, `tests/web/axis-opening.test.ts` (SNT6.3, T6313) – Ty: rzut oka z prawdziwego paska.
- **Jak sprawdzić:** wieczorem, przy otwartym w oknie „Kalendarzu”, kliknij „Rytuał” na pasku pulpitu; potem raz przewiń kółkiem myszy. To samo z Ctrl K → „Rytuał”.
- **Oczekiwany efekt:** okno przechodzi do „Dziś” z kartą „Rytuał zamknięcia” u góry widoku; pierwsze kółko myszy przewija normalnie od tego miejsca.
- **Nie przechodzi, gdy:** karta ucieka w dół po chwili albo widać oś zamiast karty; pierwsze kółko skacze w inne miejsce.

#### 1.70.0-EK.2 Szerokie okno: panel bloku nie przesuwa kafelków; zmiana typu dnia od razu w załącznikach i „Tygodniu” (1.70.0)
- [ ] Odebrane
- **Automatycznie:** E2E `tests/e2e/intuicyjnosc-pc.spec.ts` (UX-PC-16, UX1.4), `tests/web/type-change-minute.test.ts` (SE5) – Ty: rzut oka.
- **Jak sprawdzić:** w szerokim oknie „Dziś” otwórz i zamknij panel bloku, patrząc na prawy brzeg kafelków. Potem zmień typ dnia na zjazd i od razu otwórz blok → „Załączniki”; przejdź do „Tygodnia”.
- **Oczekiwany efekt:** prawy brzeg kafelków stoi w miejscu przy otwarciu i zamknięciu panelu; po zmianie typu w „Załącznikach” jest załącznik szablonu zjazdu, a kolor kolumny dnia w „Tygodniu” zmienia się od razu (nie po minucie).
- **Nie przechodzi, gdy:** kafelki zwężają się albo skaczą przy otwarciu panelu; „Załączniki” pokazują załączniki starego typu dnia; kolumna „Tygodnia” zmienia kolor dopiero po chwili.

#### 1.70.0-TEL.1 Telefon: aktualizacja do 1.70.0 przez AltStore (zmieniona część natywna) (1.70.0)
- [ ] Odebrane
- **Tylko Ty:** AltStore i iPhone. CI: zadanie `ios` zielone z krokiem „Phone's built web app reads on iOS 16.0”.
- **Jak sprawdzić:** zanim zaktualizujesz, zajrzyj do „Więcej → Telefon i synchronizacja → Wersja ekranów”; potem AltStore → My Apps → Update do 1.70.0 i otwórz aplikację.
- **Oczekiwany efekt:** przed aktualizacją sekcja mówi „Nowa wersja 1.70.0 wymaga aktualizacji w AltStore (My Apps → Update).”, a telefon zostaje przy dotychczasowych ekranach; po aktualizacji dane, logowanie i folder bez zmian, „Wersja ekranów: 1.70.0 (wbudowana)”.
- **Nie przechodzi, gdy:** stara aplikacja pobrała ekrany 1.70.0 sama; po aktualizacji trzeba logować się ponownie albo dane zniknęły; aplikacja nie startuje na iOS 16.

#### 1.70.0-TEL.2 Telefon: brak sieci, wylogowanie i przejście w tło (1.70.0)
- [ ] Odebrane
- **Tylko Ty:** iPhone, sieć i powiadomienia iOS (`tests/mobile/http-timeout.test.ts`, `graph-retry-after.test.ts`, `scheduler.test.ts`, `phone-signout-folder.test.ts`, `sync-background-push.test.ts`, `platform-native.test.ts` sprawdzają logikę).
- **Jak sprawdzić:** włącz tryb samolotowy w trakcie synchronizacji (np. zaraz po otwarciu aplikacji po dłuższej przerwie); wyłącz go. Dopisz zdarzenie (np. „+” do Skrzynki) i od razu przełącz się na inną aplikację; sprawdź komputer. Na koniec „Wyloguj” (przy słabej sieci) i spójrz na centrum powiadomień.
- **Oczekiwany efekt:** „Brak połączenia – zmiany czekają na telefonie…” najpóźniej po ok. 60 s, bez wiecznego wskaźnika synchronizacji; zdarzenie dopisane tuż przed przełączeniem pojawia się na komputerze; „Wyloguj” kończy się w ok. 15 s; po wylogowaniu nie zostają powiadomienia RD poza ostrzeżeniem o podpisie AltStore.
- **Nie przechodzi, gdy:** synchronizacja wisi bez końca przy braku sieci; zdarzenie dopisane przed przełączeniem nie dochodzi, dopóki nie wrócisz do aplikacji; „Wyloguj” czeka minutami; po wylogowaniu zostają przypomnienia bloków albo znika ostrzeżenie o podpisie.

#### 1.70.0-TEL.3 Telefon: tekst 130 % w „Osobach”, puste „Statystyki” (1.70.0)
- [ ] Odebrane
- **Automatycznie:** E2E `tests/e2e-mobile/sprawy-tekst-130.spec.ts` (TEL-8.6), `tests/web/phone-stats-empty.test.ts` (TEL-19.1) – Ty: rzut oka po aktualizacji.
- **Jak sprawdzić:** „Więcej → Telefon i synchronizacja → Rozmiar tekstu” 130 %; „Sprawy” → „Osoby”. Potem „Statystyki” przy okresie bez danych.
- **Oczekiwany efekt:** przycisk „Dodaj” przy polu osoby widać w całości, bez przewijania w bok; puste „Statystyki” mówią prostym zdaniem, że danych jest za mało, bez notki o dniach zamrożonych.
- **Nie przechodzi, gdy:** „Dodaj” jest ucięty albo wymaga przewijania w bok; nad pustym stanem stoi notka o dniach zamrożonych albo słowa silnika.

### 1.67.0 – mniej klikania: ocena i pytania (D1068–D1076)

#### 1.67.0-MK.2 Pasek pulpitu i panel ikony: „Jak się czujesz? · jak zwykle · pytania ▸” bez otwierania okna
- [ ] Odebrane
- **Tylko Ty:** pasek pulpitu i powiadomienie Windows (`tests/fs/bar-checkin.test.ts`, E2E `tests/e2e/checkin-bar.spec.ts` sprawdzają logikę i pasek okna).
- **Jak sprawdzić:** rano, w chwili przypomnienia planu porannego (Ustawienia → Przypomnienia), bez check-inu: spójrz na pasek pulpitu; kliknij „jak zwykle”. Innego dnia kliknij „pytania ▸”.
- **Oczekiwany efekt:** linia „Jak się czujesz? · jak zwykle · pytania ▸” (cicha, bez kropki); „jak zwykle” zapisuje check-in bez otwierania okna, przez 10 s „Check-in: jak zwykle · Cofnij” („Cofnij” przywraca linię); gdy granica czeka – potem „Plan poranny czeka · Otwórz · nie dziś”; „pytania ▸” otwiera okno na karcie z rozwiniętymi pytaniami; po krótkiej nocy linia ma tylko „pytania ▸”.
- **Nie przechodzi, gdy:** „jak zwykle” otwiera okno albo nic nie zapisuje; „Cofnij” nie cofa check-inu; pasek wychodzi nad inne okna.

#### 1.67.0-MK.4 Pasek: sygnały na górze „⋯”, „Ocena puli ▸”
- [ ] Odebrane
- **Tylko Ty:** wysokość rozwiniętego „⋯” na pasku pulpitu (CI Windows: `bar-windows.spec.ts`; logika – `tests/web/bar-more.test.ts`, E2E `bar-menu.spec.ts`).
- **Jak sprawdzić:** na pasku pulpitu (także przy dolnej krawędzi ekranu i skali 125 %) kliknij „⋯” → „okulary”; potem „⋯” → „Ocena puli ▸” → „‹ Wstecz”.
- **Oczekiwany efekt:** cztery sygnały w pierwszym rzędzie „⋯” z szarym „Sygnał:”; kliknięcie zwija „⋯”, linia „Sygnał: okulary · Cofnij”; „Ocena puli ▸” ma tylko gorzej · tak samo · lepiej przy każdej puli; „‹ Wstecz” wraca do „⋯”; pasek mieści się na ekranie.
- **Nie przechodzi, gdy:** sygnał wymaga trzech kliknięć; rozwinięte „⋯” wychodzi poza ekran; zostało „Sygnały ▸”.

#### 1.67.0-MK.5 „Jak poszło?” tylko o kategorie, które się uczą
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/felt-learn.test.ts`, `felt-bar.test.ts` („D1071”), `tests/fs/bar-felt.test.ts` – Ty: obserwacja przez kilka dni.
- **Jak sprawdzić:** przez kilka dni oceniaj kliknięciem bloki jednej kategorii „jak zwykle”; potem skończ blok tej kategorii. Oceń kiedyś blok „ciężej” i skończ następny tej kategorii.
- **Oczekiwany efekt:** po ocenach klikniętych w 3 różnych dniach (ostatnia „jak zwykle”) pasek o tę kategorię nie pyta; po „ciężej” pyta znowu; nowa kategoria – pyta; panel bloku i rytuał dalej pozwalają ocenić każdy blok.
- **Nie przechodzi, gdy:** pasek pyta o kategorię stałą; nie pyta o nową; zamiast stałej pyta o starszy blok.

#### 1.67.0-MK.6 „Mniej pytań”: bez „Jak poszło?”, „Przerwa?”, „Po rozmowach…”; „Dalej?” raz
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/widget-view.test.ts` („D1072”), `felt-bar.test.ts` – Ty: rzut oka w dzień z „mniej pytań”.
- **Jak sprawdzić:** „⋯” → „Mniej pytań”; pracuj ponad 90 min ciągiem, skończ blok z kategorią, przeciągnij blok elastyczny za planowany koniec bez odpowiedzi.
- **Oczekiwany efekt:** pasek nie pyta „Przerwa?”, „Jak poszło?” ani „Po rozmowach – chwila samotności?”; „Dalej?” pojawia się raz i nie zmienia się w „Dalej? (drugi raz)”; blok bez odpowiedzi kończy się o tej samej porze co dotąd; po „Jest lepiej” pytania wracają.
- **Nie przechodzi, gdy:** w „mniej pytań” pojawia się któreś z tych pytań; blok kończy się wcześniej albo nigdy.

#### 1.67.0-MK.7 Hurtem: „Zatwierdź wszystkie (N)”, „Wszystkie jak zapisano (N)”, „Wszystkie odbyły się wg planu (N)”
- [ ] Odebrane
- **Automatycznie:** `tests/web/calibration-bulk.test.ts`, `unclosed-all.test.ts`, `ritual-happened-all.test.ts`, E2E `ritual-happened-all.spec.ts` – Ty: rzut oka przy najbliższej okazji.
- **Jak sprawdzić:** przegląd kalibracji z kilkoma propozycjami → „Zatwierdź wszystkie (N)” → „Cofnij”; dwa niezamknięte dni → „Wszystkie jak zapisano (2)”; rytuał z dwoma blokami, które się nie zaczęły → „Wszystkie odbyły się wg planu (2)”.
- **Oczekiwany efekt:** każdy przycisk robi to samo co kliknięcie każdego wiersza osobno; „Cofnij” przywraca stan sprzed kliknięcia; po pominięciu części propozycji – „Zatwierdź pozostałe (M)”; zdania o skutkach niezamkniętych dni raz nad listą.
- **Nie przechodzi, gdy:** hurt robi coś innego niż pojedyncze przyciski; „Cofnij” zostawia część zatwierdzoną bez powodu; przycisk stoi przy jednym wierszu.

### 1.65.0 – nazwy podmenu reszty dnia i szybsza synchronizacja telefonu (D1061, D1062)

#### 1.65.0-TEL.1 Telefon: zmiana z komputera widoczna do ~10 s; po powrocie „Sprawdzam zmiany…”
- [ ] Odebrane
- **Automatycznie:** `tests/mobile/phone.test.ts`, `tests/mobile/scheduler.test.ts`, `tests/mobile/sync-show.test.ts` – Ty: iPhone i OneDrive (nowe ekrany przyjdą same, bez AltStore).
- **Jak sprawdzić:** z otwartą aplikacją na telefonie przesuń blok na komputerze i poczekaj, aż OneDrive na komputerze go wyśle; potem przełącz się na telefonie do innej aplikacji i wróć.
- **Oczekiwany efekt:** telefon pokazuje zmianę najpóźniej ok. 10 s po wysłaniu przez OneDrive; po powrocie linia synchronizacji od razu mówi „Sprawdzam zmiany…” i gaśnie po pierwszym sprawdzeniu.
- **Nie przechodzi, gdy:** zmiana dochodzi dopiero po ok. 30 s lub później; po powrocie brak napisu albo napis nie gaśnie.

### 1.66.0 – lżejsze rozliczanie dnia (D1063–D1067)

#### 1.66.0-RD.4 Pasek pulpitu i panel ikony: „Jak minął dzień?” zamyka dzień, „Dzień zamknięty · … · Cofnij”
- [ ] Odebrane
- **Tylko Ty:** pasek pulpitu i panel ikony (logika – `tests/fs/bar-day-felt.test.ts`).
- **Jak sprawdzić:** po „Koniec pracy”, z modułem energii, spójrz na pasek pulpitu i panel ikony; kliknij „lżej”, potem „Cofnij”.
- **Oczekiwany efekt:** obok „Rytuał” linia „Jak minął dzień? · lżej · jak zwykle · ciężej”; klik zamyka dzień bez otwierania okna i przez 10 s pokazuje „Dzień zamknięty · lżej · Cofnij”; „Cofnij” otwiera dzień i pytanie wraca. Pasek nie wychodzi nad inne okna (D229).
- **Nie przechodzi, gdy:** linia stoi w trakcie pracy albo w ciszy nocnej; klik otwiera okno zamiast zamknąć dzień; „Cofnij” nic nie robi.

### 1.64.0 – „Zaparkuj” jak parking i samoczynny start / koniec bloku (D1040–D1056)

#### 1.64.0-ZP.1 Zaparkuj: lista „Zaparkowane” przy osi, „Zacznij” / „Przenieś na…” / „Odwołaj” / przeciągnięcie
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/parked.test.ts`, `tests/web/parked-list.test.ts`, `parked-actions.test.ts`, `parked-move.test.ts`, `parked-texts.test.ts`, E2E `tests/e2e/parked.spec.ts` – Ty: rzut oka na prawdziwym oknie.
- **Jak sprawdzić:** w „Dziś” dodaj niezaczęty blok na później, kliknij go i wybierz „Zaparkuj”; potem na liście „Zaparkowane” przy osi użyj po kolei: „Zacznij”, „Przenieś na…” (jutro), „Odwołaj”; zaparkuj jeszcze raz i przeciągnij blok z listy na oś.
- **Oczekiwany efekt:** blok znika z osi i staje na liście „Zaparkowane”; „Zacznij” zaczyna go od razu; „Przenieś na…” stawia go na osi dnia docelowego o jego godzinie (nie na liście); „Odwołaj” usuwa go z listy; przeciągnięcie na oś stawia go w miejscu upuszczenia. Jedno słowo „Zaparkuj” działa tak samo w panelu bloku, menu bloku i skrótach.
- **Nie przechodzi, gdy:** blok zostaje na osi po „Zaparkuj”; „Przenieś na…” kładzie go na listę zamiast na oś; po przeciągnięciu blok znika; lista zasłania oś.

#### 1.64.0-ZP.5 Rytuał: „<nazwa> zaparkowany · reszta …”, Jutro / Inny dzień / Nie będzie, „Jutro – przeszedł na dziś”
- [ ] Odebrane
- **Automatycznie:** `tests/web/ritual-parked.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** przy zaparkowanym bloku otwórz „Rytuał zamknięcia”; odpowiedz „Jutro”, drugiemu „Inny dzień”, trzeciemu „Nie będzie”; po 04:00 otwórz rytuał dnia poprzedniego (albo dnia, w którym blok już przeszedł na dziś).
- **Oczekiwany efekt:** wiersz „<nazwa> zaparkowany · reszta …” z trzema odpowiedziami; „Jutro” zostawia blok na liście jutra, „Inny dzień” pyta o dzień, „Nie będzie” odwołuje; po 04:00 wiersz bloku, który przeszedł na dziś, ma odpowiedź „Jutro – przeszedł na dziś”, którą można zmienić na „Inny dzień” albo „Nie będzie”.
- **Nie przechodzi, gdy:** brak wiersza dla zaparkowanego; odpowiedź „Jutro” gubi blok; po 04:00 wiersz znika albo nie da się go zmienić.

#### 1.64.0-ZP.7 Pasek pulpitu: przycisk „Zaparkuj”; zadanie „Zadanie zrobione?” idzie za resztą bloku
- [ ] Odebrane
- **Tylko Ty:** pasek na Twoim pulpicie. Automatycznie: `tests/web/parked-actions.test.ts` (te same akcje), testy paska.
- **Jak sprawdzić:** podczas bloku kliknij „Zaparkuj” w pasku pulpitu; blok z zadaniem zaparkuj i wznów.
- **Oczekiwany efekt:** blok z paska ląduje na liście jak w ZP.2; pasek nie zmienia rozmiaru ani miejsca; pytanie „Zadanie zrobione?” nie pojawia się przy zaparkowaniu, a zadanie trzyma się reszty bloku (pytanie dopiero po jego końcu).
- **Nie przechodzi, gdy:** pasek wychodzi nad inne okna; po „Zaparkuj” zadanie jest uznane za zrobione albo zgubione.

#### 1.64.0-ZP.8 Telefon: zaparkowane w zwiniętym „Dzień”
- [ ] Odebrane
- **Automatycznie:** `tests/e2e-mobile/parked.spec.ts` – Ty: iPhone (nowe ekrany przyjdą same, bez AltStore).
- **Jak sprawdzić:** na telefonie w „Dziś” rozwiń zwinięty „Dzień”; zaparkuj blok (przytrzymanie/menu); użyj „Zacznij” i „Przenieś na…”.
- **Oczekiwany efekt:** zaparkowane są na liście w „Dzień”; akcje działają jak na komputerze, a po synchronizacji komputer pokazuje to samo.
- **Nie przechodzi, gdy:** lista nie pokazuje zaparkowanych; zmiana z telefonu nie dochodzi do komputera.

#### 1.64.0-SS.6 Zapowiedź „zacznie się sam o … · Nie zaczynaj” na pasku i kaflu, z „Cofnij”
- [ ] Odebrane
- **Tylko Ty:** pasek na pulpicie. Automatycznie: `tests/web/self-run-tile.test.ts`, `self-run-tile-click.test.ts`, `tests/fs/self-run-bar.test.ts`, E2E `tests/e2e/self-run.spec.ts`.
- **Jak sprawdzić:** blok z „Zaczyna się sam: tak” za 6 min; po 1 min spójrz na pasek pulpitu i kafel; kliknij „Nie zaczynaj”, potem „Cofnij”; powtórz klikając dopisek na kaflu; sprawdź też start grupy bloków.
- **Oczekiwany efekt:** 5 min przed startem pasek (i panel ikony) mówi „<nazwa> – zacznie się sam o 10:00 · Nie zaczynaj”, a kafel ma ten sam dopisek (klik = „Nie zaczynaj”); po „Nie zaczynaj” blok nie startuje dziś, „Cofnij” przywraca start; zapowiedź jest przy każdym samoczynnym starcie (stały, „Zaczyna się sam”, grupa, blok obok grupy).
- **Nie przechodzi, gdy:** brak zapowiedzi przy starcie grupy; „Nie zaczynaj” nie powstrzymuje startu; „Cofnij” nic nie robi; pasek zmienia rozmiar.

#### 1.64.0-SS.7 „Jednym ciągiem”: samoczynny koniec bloku poza komputerem otwiera ciąg – do potwierdzenia (D1056)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/self-run.test.ts` (D1056) – Ty: potwierdź decyzję.
- **Jak sprawdzić:** w Ustawieniach włącz „jednym ciągiem”; blok poza komputerem, który otwiera ciąg, z „Kończy się sam”; poczekaj do jego końca.
- **Oczekiwany efekt:** następny blok ciągu zaczyna się od razu, bez pytania po powrocie i bez wiersza w rytuale (jak przy ręcznym końcu ciągu).
- **Nie przechodzi, gdy:** po samoczynnym końcu nadal pada pytanie po powrocie; następny blok czeka. **Do potwierdzenia:** D1056 przyjęto wg rekomendacji pod Twoją nieobecność – zatwierdź albo zgłoś inaczej.

#### 1.64.0-SS.10 Telefon: „Nie zaczynaj” i ustawienia „sam” w oknach bloków
- [ ] Odebrane
- **Automatycznie:** `tests/web/self-run-tile-click.test.ts` (dopisek na kaflu, także telefon), `tests/web/auto-fields.test.ts` (pola w panelu bloku na telefonie) – Ty: iPhone (nowe ekrany przyjdą same, bez AltStore).
- **Jak sprawdzić:** na telefonie blok z samoczynnym startem – zapowiedź i „Nie zaczynaj” z „Cofnij”; otwórz blok i sprawdź pola „Zaczyna się sam” / „Kończy się sam”.
- **Oczekiwany efekt:** to samo co na komputerze (SS.2 i SS.6); zmiana z telefonu dochodzi do komputera.
- **Nie przechodzi, gdy:** brak „Nie zaczynaj” na telefonie; pola ustawień nie zapisują się.

### 1.61.0 – dostępność i wąskie okno (przegląd intuicyjności, paczka H; D1009–D1011)

#### 1.61.0-DW.3 Klawiatura na osi „Dziś”: Tab, ↑ / ↓, Enter
- [ ] Odebrane
- **Automatycznie:** `tests/e2e/intuicyjnosc-pc.spec.ts`, `tests/web/axis-keys.test.ts` – Ty: sprawdź na Windows.
- **Jak sprawdzić:** na „Dziś” naciskaj Tab od menu bocznego, aż obrys stanie na bloku; potem ↓ kilka razy, Enter, Esc; potem Tab dalej.
- **Oczekiwany efekt:** oś to jeden krok Tab (blok zaznaczony, trwający albo najbliższy); ↓ / ↑ przechodzą do następnego / poprzedniego bloku i otwierają jego panel; Enter otwiera panel; następny Tab – liczby kosztu tego bloku (widoczne także na wąskim kafelku), kolejny – poza oś. Shift+↓ dalej rozszerza zaznaczenie, Home wraca do dziś.
- **Nie przechodzi, gdy:** Tab przechodzi po kolei przez wszystkie bloki; strzałki przewijają stronę zamiast zmieniać blok; strzałki działają w polu tekstowym panelu.

### 1.58.0 – pasek pulpitu i „Do Skrzynki” (przegląd intuicyjności, paczka D; D960, D961, D982–D985, D987, D988)

#### 1.58.0-PD.1 Pasek: podpowiedź w linii po najechaniu na „↗ × ⠿ ⋯”
- [ ] Odebrane
- **Automatycznie:** `tests/web/bar-hints.test.ts`, `tests/e2e/bar-menu.spec.ts` – Ty: rzut oka (prawdziwy kursor na Windows).
- **Jak sprawdzić:** najedź kursorem kolejno na „↗”, „×”, uchwyt ⠿ (z lewej) i „⋯”; odczekaj chwilę na każdym. Potem zacznij przeciągać pasek za uchwyt.
- **Oczekiwany efekt:** w górnej linii paska na chwilę stoi podpowiedź słowami stopki panelu („Otwórz okno główne”, „Schowaj pasek pulpitu (z Shift – zakończ aplikację)”, „Przeciągnij, żeby przesunąć pasek · dwuklik – okno główne”, „Więcej”); po zjechaniu kursorem wraca nazwa bloku. Uchwyt widać zawsze; przy przeciąganiu podpowiedź znika.
- **Nie przechodzi, gdy:** pojawia się systemowy dymek Windows nad paskiem; podpowiedź zostaje po zjechaniu kursorem; pasek zmienia rozmiar albo wychodzi nad inne okna.

#### 1.58.0-PD.6 Okienko „Do Skrzynki”: podpowiedź słów, „✓ W Skrzynce”, pisanie po Enter nic nie zapisuje
- [ ] Odebrane
- **Automatycznie:** `tests/e2e/quick.spec.ts`, `tests/web/quick-saved.test.ts`, `tests/unit/quick-name.test.ts` – Ty: Win+Alt+N na Windows.
- **Jak sprawdzić:** Win+Alt+N (albo „+ Do Skrzynki” w pasku); wpisz „Test okienka 30m”, Enter i od razu pisz dalej „ok” + Enter. Otwórz okienko jeszcze raz.
- **Oczekiwany efekt:** pod polem szara linia „!jutro – termin · @pt – dzień · 30m – czas”; po Enter przez pół sekundy „✓ W Skrzynce”, potem okienko znika; „ok” nie trafia nigdzie, w Skrzynce jest tylko „Test okienka”. Ponownie otwarte okienko – puste, pole przyjmuje klawisze od razu. Wszędzie ta sama nazwa „Do Skrzynki”.
- **Nie przechodzi, gdy:** w Skrzynce jest druga sprawa „ok”; okienko nie znika; po ponownym otwarciu pole nie przyjmuje pierwszych liter albo stoi w nim „✓”.

### 1.55.0 – nowy blok o godzinie, blok obok, menu bloku (przegląd intuicyjności, paczka B; D953, D963, D965, D967, D969–D972)

#### 1.55.0-OS.3 Blok obok jedzie z blokiem; przeciągnięty wychodzi z grupy
- [ ] Odebrane
**Automatycznie:** `tests/unit/engine/parallel-offset.test.ts`, `tests/unit/engine/week-copy.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** z OS.2 przeciągnij „X” na 11:00. Potem przeciągnij sam nowy blok na 13:00. Na koniec skopiuj dzień z blokiem obok na inny dzień („Tydzień”).
**Oczekiwany efekt:** po przesunięciu „X” nowy blok stoi o 11:15 (trzyma odstęp 15 min); przeciągnięty sam stoi o 13:00 poza grupą, „X” bez zmian. W kopii blok obok trzyma odstęp od kopii „X”.
**Nie przechodzi, gdy:** blok obok zostaje o 9:15 albo przeskakuje na 11:00; przeciągnięty ciągnie za sobą „X”.
- **Czeka na decyzję (1.70.0):** odbiór maszynowy pokazał, że kod robi to, co D497 / T5282 (przeciągnięty albo przesunięty „X” wychodzi z grupy, blok obok zostaje o swojej godzinie), a ten opis – to, co D965 (blok obok jedzie z „X”). Rozstrzyga pytanie 11 w `docs/postep.md` (rekomendacja: D497); do odpowiedzi tego punktu nie odbieraj.

#### 1.55.0-OS.4 Blok obok zaczyna się sam o swojej godzinie, „Cofnij” w pasku
- [ ] Odebrane
**Automatycznie:** `tests/unit/engine/parallel-offset.test.ts` (timer i reguła `besideStart`) – Ty: raz przy zwykłej pracy.
**Jak sprawdzić:** zacznij „X” o 9:00 (blok obok od 9:15 w planie); poczekaj do 9:15. Kliknij „Cofnij” w linii paska; pauza i wznowienie „X”.
**Oczekiwany efekt:** o 9:00 zaczyna się tylko „X”; o 9:15 pasek: „<nazwa> zaczęty o 09:15 (w grupie, o swojej godzinie)” z „Cofnij”. Po „Cofnij” blok nie zaczyna się sam ponownie (także po pauzie i wznowieniu „X”).
**Nie przechodzi, gdy:** blok obok zaczyna się o 9:00 z grupą; nie zaczyna się o 9:15; wraca po „Cofnij”; zaczyna się po końcu „X”.

#### 1.55.0-OS.6 Pełna grupa i dwa komputery
- [ ] Odebrane
**Automatycznie:** `tests/web/beside-draft.test.ts`, `tests/unit/engine/parallel-offset.test.ts` (zgodność ze starszą wersją) – **Tylko Ty:** dwa komputery.
**Jak sprawdzić:** grupa z limitem N bloków (pełna) – „Dodaj blok równolegle” i kolumna godzin przy niej. Potem drugi komputer jeszcze na 1.54 przy włączonym 1.55.
**Oczekiwany efekt:** przy pełnej grupie szkic staje zaraz po niej z dymkiem „pełna grupa”. Komputer z 1.54 nie prowadzi dnia, póki działa 1.55; po jego aktualizacji wszystko jak zwykle, bloki obok na swoich godzinach.
**Nie przechodzi, gdy:** szkic wchodzi do pełnej grupy; komputer z 1.54 przesuwa blok obok na start „X”.

### 1.53.0 – domyślne „jak zwykle” (D928–D939)

#### 1.53.0-DJ.4 Pasek: wyróżniona odpowiedź, znika po 10 min
- [ ] Odebrane
**Automatycznie:** `tests/unit/engine/felt-bar.test.ts`, `tests/fs/bar-felt.test.ts`, `tests/web/bar-felt-line.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** skończ blok „Skończyłem”, spójrz na pasek; nic nie klikaj przez 10 min. Drugi raz: odpowiedz „lżej”, potem „Zmień”.
**Oczekiwany efekt:** w linii „Jak poszło: <nazwa>?” wyróżnione „jak zwykle” (albo odpowiedź dnia); po 10 min linia znika bez dymku. Po „Zmień” wyróżnione „lżej”. Najechanie na wyróżniony nie zdejmuje wyglądu.
**Nie przechodzi, gdy:** linia stoi dłużej niż ~10,5 min; pasek wychodzi nad inne aplikacje (D229).

#### 1.53.0-DJ.5 Panel bloku i telefon: „domyślnie”
- [ ] Odebrane
**Automatycznie:** `tests/web/block-felt.test.ts` (też telefon przez `CompactContext`) – Ty: rzut oka.
**Jak sprawdzić:** otwórz skończony blok bez oceny w „Dziś” na komputerze i na telefonie.
**Oczekiwany efekt:** „Jak poszło?” z wybraną domyślną i dopiskiem „domyślnie”; klik zapisuje ją jako Twoją.
**Nie przechodzi, gdy:** nic nie jest wybrane; na telefonie inny wygląd niż na komputerze (poza rozmiarem).

### 1.52.0 – lżejsze zamknięcie dnia (D907–D927)

#### 1.52.0-ZD.5 Pasek: „Jak poszło: <nazwa>?” po końcu bloku
- [ ] Odebrane
**Tylko Ty:** pasek pulpitu (kolejność okien i wysokość paska z nową linią – w CI tylko logika). Automatycznie: `tests/fs/bar-felt.test.ts`, `tests/unit/engine/felt-bar.test.ts`, `tests/web/bar-felt-line.test.ts`.
**Jak sprawdzić:** zacznij blok, po kilku minutach „Skończyłem”. Odpowiedz „jak zwykle”. Przy następnym bloku – „×”. Potem skończ dwa bloki po sobie bez odpowiedzi.
**Oczekiwany efekt:** po końcu linia „Jak poszło: <nazwa>? lżej · jak zwykle · ciężej · ×”; po odpowiedzi 10 s „<nazwa>: jak zwykle · Zmień”, potem nic; po „×” 10 s „Bez oceny – zapytam w rytuale. · Oceń jednak”; przy dwóch końcach pod rząd linia pyta tylko o ostatni (nigdy dwie); pasek nie wychodzi nad inne okna (bez „Zawsze na wierzchu”); nieoceniony blok czeka w rytuale.
**Nie przechodzi, gdy:** dwie linie oceny naraz; linia wraca po odpowiedzi; pasek wychodzi nad inne aplikacje; pytanie o blok „odbył się wg planu” albo o regenerację po nieobecności.

#### 1.52.0-ZD.7 Telefon: rytuał i „Jak poszło?” w panelu bloku
- [ ] Odebrane
**Tylko Ty:** iPhone (po aktualizacji ekranów do 1.52.0 – TEL-12.2). Automatycznie: testy web z `CompactContext` (`tests/web/block-felt.test.ts`, `tests/web/ritual-feel.test.ts`).
**Jak sprawdzić:** na telefonie „Skończyłem” w panelu bloku nad osią, oceń; wieczorem rytuał – „Jak minął dzień?”, „Rozwiń bloki ▸”, zaznacz dwa, oceń.
**Oczekiwany efekt:** ocena w panelu bloku po „Skończyłem”; w rytuale bez podpowiedzi klawiszy, przyciski łatwe do trafienia palcem; oceny widać na komputerze.
**Nie przechodzi, gdy:** przyciski za małe albo nachodzą; ocena z telefonu nie dociera na komputer.

### 1.46.0 – „Pokaż na skali” i podpowiedź z kalibracji (D734, D735)

#### 1.46.0-NS.3 Znak „faktycznie” z check-inów na osiach
- [ ] Odebrane
**Tylko Ty:** potrzebne Twoje check-iny i rytuały z ostatnich tygodni.
**Jak sprawdzić:** konfigurator albo okno „Na skali”, wydarzenie, które robiłeś co najmniej 5 razy w dniach z check-inem i rytuałem; najedź na trójkącik pod osią. Wydarzenie rzadsze – ⓘ przy nazwie.
**Oczekiwany efekt:** trójkącik w miejscu „faktycznie ok. N (z K bloków)”; po ustawieniu kosztu na tę liczbę i zapisie znak zostaje w tym samym miejscu; przy 1–4 blokach „za mało danych (3/5)”; nic nie zmienia się samo.
**Nie przechodzi, gdy:** znak ucieka po każdym zapisie; liczba wyraźnie sprzeczna z Twoim odczuciem przy wielu blokach; znak przy wydarzeniu bez check-inów.

#### 1.47.0-PR.2 Ostrzeżenie „nakłada się na stały” przy wejściu na blok, który zostaje
- [ ] Odebrane
**Automatycznie:** `tests/unit/engine/shift-rest.test.ts` (D739, T3719, T3723, T3730) – Ty: rzut oka.
**Jak sprawdzić:** blok elastyczny 13:00–14:00, dojazd albo wykład o 14:00; prawy przycisk na bloku 13:00 → „Przesuń resztę dnia o…” → „Później o…” 45. Drugi raz – przesuń późno wieczorem blok przed snem o 60 min.
**Oczekiwany efekt:** linia „Przesunięto 1 blok · 1 blok nakłada się na stały (14:00)”; przy śnie przesuniętym za porę snu – bez ostrzeżenia „po porze snu” (D737), przy zwykłym bloku pracy za porą snu – z ostrzeżeniem.
**Nie przechodzi, gdy:** brak ostrzeżenia przy wejściu na dojazd lub wykład; ostrzeżenie „po porze snu” tylko z powodu przesuniętego snu, posiłku albo regeneracji; ostrzeżenie przy bloku zaczętym spoza planu („Pracuję”).

### 1.45.0 – konfigurator kosztów (D722–D735)

#### 1.45.0-KK.5 „Przerwij – szkic zostaje” i „Wznów konfigurator”, także na drugim komputerze
- [ ] Odebrane
**Tylko Ty:** dwa komputery z OneDrive (szkic w folderze danych, D732).
**Jak sprawdzić:** w kroku 3 „Przerwij – szkic zostaje”. W „Kategoriach” „Wznów konfigurator (szkic z D.MM)”. Na drugim komputerze po synchronizacji to samo. Potem „Konfigurator kosztów” przy szkicu.
**Oczekiwany efekt:** wznowienie na tym samym kroku z odpowiedziami (z drugiego komputera – najwyżej sprzed kilkunastu sekund pracy; po przełączeniu okna – wszystkie); „Konfigurator kosztów” przy szkicu pyta „Szkic z D.MM przepadnie · Zacznij od nowa · Anuluj”; żadnego pytania o konflikt szkicu.
**Nie przechodzi, gdy:** szkic znika po przerwaniu; drugi komputer go nie widzi; pojawia się pytanie o konflikt pliku ustawień przez szkic; nowy przebieg kasuje szkic bez pytania.

### 1.43.0 – regeneracja po bloku (D711, D712) i „Odcinam się” na osi (D710)

#### 1.43.0-BU.4 Twój dawny próg przeliczony ×3 na cztery pule
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/regen-after.test.ts` (próg 4 → 12, zmiana jednej puli później, starsza wersja), `tests/unit/engine/decompress.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** po aktualizacji otwórz Ustawienia → „Plan dnia”; jeśli w 1.42 próg „koszt od” był zmieniony (np. 4), zobacz cztery progi; na drugim komputerze ze starszą wersją zmień coś w Ustawieniach i wróć.
- **Oczekiwany efekt:** progi = dawny × 3 (np. 12) we wszystkich czterech pulach (najwyżej 100); domyślny dawny 3 – 9; zmiana na drugim komputerze nie gubi czterech progów.
- **Nie przechodzi, gdy:** progi wracają do 9 mimo Twojej zmiany; starsza wersja traci progi zapisane w 1.43.

#### 1.43.0-BU.5 „Odcinam się” – szary kreskowany pas na osi i pasach energii
- [ ] Odebrane
- **Automatycznie:** E2E `decompress.spec.ts` (pas na osi i pasach), `tests/unit/engine/regen-after.test.ts` (`cutoffSpans`), `tests/web/regen-after-ui.test.ts` – Ty: rzut oka (kolory na Twoim ekranie i jasności tła).
- **Jak sprawdzić:** kliknij „Odcinam się”, po kilkunastu minutach „Wracam”; obejrzyj oś „Dziś”, pasy G · E · B · C i najedź kursorem na pasy w tym czasie; zajrzyj do „Tygodnia” i „3 dni”; jeszcze raz „Odcinam się” i obejrzyj oś w trakcie.
- **Oczekiwany efekt:** szary, skośnie kreskowany pas przez całą szerokość osi i czterech pasów od początku do końca odcięcia, podpis „Odcięcie HH:MM–HH:MM”; dymek pasów dopisuje „odcięcie – koszty stoją”; trwające – pas do linii „teraz”; w kolumnie „Tygodnia” i „3 dni” szary odcinek na pasku energii z tym samym dopiskiem; kafelki pod pasem dalej klikalne.
- **Nie przechodzi, gdy:** pasa nie ma albo jest w innym miejscu niż odcięcie; zasłania kafelki tak, że nie da się ich kliknąć; dymek poza odcięciem mówi „odcięcie”; pas nieczytelny przy jasnym tle.

#### 1.43.0-PA.1 „Pauza” / „Wznów” w panelu bloku i w menu kafelka
- [ ] Odebrane
- **Automatycznie:** E2E `pause-panel.spec.ts` (Pauza z panelu, „Wznów”), `tests/web/block-now.test.ts`, `tests/web/group-menu.test.ts`, `tests/unit/engine/regen-after.test.ts` (wspólna reguła, `pause` z id) – Ty: rzut oka.
- **Jak sprawdzić:** zacznij zwykły blok; w jego panelu kliknij „Pauza”, potem „Wznów”; drugi raz – prawy przycisk na kafelku → „Pauza”, potem → „Wznów”; zacznij blok stały albo sesję i otwórz panel.
- **Oczekiwany efekt:** „Pauza” stoi obok „Skończyłem” i „Zaparkuj”, działa jak w pasku (blok staje, pasek i kafelek pokazują pauzę); zapauzowany ma „Wznów” (panel – w miejscu „Start”, menu – pozycja „Wznów”); blok stały i sesja – bez „Pauzy”, jak w pasku.
- **Nie przechodzi, gdy:** „Pauza” zatrzymuje inny blok niż ten z panelu; jest przy bloku stałym albo w tle; „Wznów” nie wraca do biegu.

#### 1.43.0-OD.1 Dwa komputery z OneDrive: „Usuń” z menu kafelka / Delete – widok „Dziś” od razu
- [ ] Odebrane
- **Automatycznie:** `tests/web/day-refresh.test.ts` (odczyt dnia rzuca przez 400 ms – model zmienia się w < 2 s; akcje timera z okna – odczyt od razu, odmowa w oknie), `tests/fs/widget.test.ts` (wynik kliknięcia z okna), `tests/fs/hub.test.ts` (wpis w logu przy sprawdzeniu zmian > 2 s) – Ty: rzut oka.
- **Jak sprawdzić:** na komputerze z folderem danych w OneDrive, przy drugim komputerze włączonym, w „Dziś” usuń kilka bloków: prawym przyciskiem → „Usuń”, potem zaznacz blok i Delete; zacznij blok i w menu kafelka kliknij „Skończyłem”, następny – „Zaparkuj”, potem „Pauza” w panelu; schowaj pasek pulpitu i kliknij „Zaparkuj” przy bloku stałym.
- **Oczekiwany efekt:** blok znika z osi od razu (najwyżej po 1–3 s, gdy OneDrive akurat trzyma plik), skończony / zaparkowany / zapauzowany zmienia wygląd od razu; odmowa (blok stały się nie parkuje) – dymek w oknie z tym samym zdaniem co pasek; w `main.log` przy chwilowej blokadzie wpis „okno: odczyt dnia ponowiony po błędzie”.
- **Nie przechodzi, gdy:** blok zostaje na osi do następnej zmiany albo 30 s, a druga próba daje „Bez zmian · Tych bloków nie ma już w planie dnia”; odmowa widoczna tylko na pasku pulpitu.

### 1.42.0 – koszt całego bloku (D695–D697, D702), jedna energia dziś (D688–D691), sztywna oś (D708, D701)

#### 1.42.0-EN.3 Dzień aktualizacji: kafelki i pasy zgodne, dni minione bez zmian
- [ ] Odebrane
- **Tylko Ty:** zależy od Twoich danych z 1.39 – testy sprawdzają regułę na danych przykładowych.
- **Jak sprawdzić:** po aktualizacji obejrzyj dzisiejsze kafelki (także bloku, który biegł przed aktualizacją) i pasy; w „Tygodniu” – wczorajszy dzień.
- **Oczekiwany efekt:** dziś każdy kafelek pokazuje liczbę, która schodzi na pasie; wbudowane koszty, których nie zmieniałeś, mają nowe liczby (np. sesja 18); wczoraj – krzywa jak przed aktualizacją.
- **Nie przechodzi, gdy:** kafelek dziś ≠ spadek na pasie; krzywa wczorajszego dnia zmieniła się; Twoje własne liczby zmieniły się same.

### 1.39.0 – „Skończyłem: <nazwa>” i „Zaparkuj” biegnącego (A), regeneracja i prośby (B), sztywne „Przesuń resztę dnia” (C) (D666–D685)

Decyzje użytkownika z 30.11 (D666–D685; D676 odłożone – D683).

#### 1.39.0-A.2 Pasek przy 100 %: „Dalej: <nazwa>” i „Skończyłem: <nazwa>” w dwóch liniach
- [ ] Odebrane
- **Tylko Ty:** wygląd paska pulpitu przy Twoim skalowaniu (E2E `tests/e2e/bar-windows.spec.ts` w CI sprawdza 100 % i 125 %).
- **Jak sprawdzić:** skalowanie 100 %, blok pracy z następnym blokiem w planie – spójrz na wiersz paska.
- **Oczekiwany efekt:** obie nazwy czytelne; wiersz może zająć dwie linie, pasek jest wtedy wyższy, nic nie jest ucięte ani nie wchodzi pod „↗/×”.
- **Nie przechodzi, gdy:** druga linia ucięta; przycisk wychodzi poza pasek; pasek przykrywa inne okna (D229).

#### 1.39.0-B.1 Regeneracja przy komputerze kończy się sama o zerze odliczania
- **Odłożone (D693):** w 1.39.0 wyłączone – regeneracja pyta „Dalej?” jak dotąd; punkt wraca w 1.40.0.
- **Automatycznie:** `tests/unit/engine/regen-desk-end.test.ts`, `tests/fs/regen-line.test.ts` (przełącznik włączony przez `vi.mock`) – Ty: rzut oka.
- **Jak sprawdzić:** zacznij regenerację „przy komputerze” (np. gra) na kilka minut; poczekaj do 0:00 w pasku. Drugi raz: „Cofnij” w linii.
- **Oczekiwany efekt:** przy 0:00 blok kończy się jako zrobiony, pasek „Skończono: <nazwa> · Cofnij”, bez „Dalej?”; nic nowego się nie zaczyna. Po „Cofnij” regeneracja biegnie dalej i pyta „Dalej?” jak dotąd. Regeneracja „pasywnie przy komputerze” – jak dotąd („Dalej?”).
- **Nie przechodzi, gdy:** koniec przed 0:00 albo wyraźnie po; pyta „Dalej?” zamiast skończyć; kończy się regeneracja pasywna; brak „Cofnij”.

### 1.38.2 – znak „zmieniony”, koszty i długości na stałe (A1), „Potwierdź minione” (B1), ikonka „nie liczy się” (B2), miejsca, krótkie daty (C), oś pod „Zaplanuj…” (D) (D655–D663)

Decyzje użytkownika z 29–30.11 (nie „przyjęte bez pytania”; szczegóły przyjęte w ich ramach – w D658–D661 i „Uwagach na później”).

#### Uwagi na później (1.38.2)
Nie blokują odbioru.
- **B1 (D655, D664, D665):** blok częściowo zajęty przez fakt nie jest proponowany (czeka w rytuale). Pełny napis na osi i „krzywa przed = po” – zrobione (D664, D665).
- **B2 (D661):** kafelek obok innego (`place="hover"`) pokazuje napis kosztu tylko pod wskaźnikiem – ikonka razem z nim.
- **C (D659, D660):** „jutro” / „pojutrze” / „+N” w eksporcie CSV dają datę przyszłą bez odmowy (jak dotąd każda data po dziś); szukanie miejsc przy energii obniżanej w każdej luce przelicza wszystkie luki 7 dni (`computeDay` + `computeEnergy` na próbę) – w tle z przerwami, do ~1 s.
- **A1 (D656, D657, D662, D663):** „Cofnij” „Przelicz koszty” zostaje przy dacie i chwili zmiany (D567) – po 04:00 pisze w dniu poprzednim; „Szablony” i edytor serii oceniają `chosenLength` na ustawieniach z dziś (bez jednego dnia bloku); wariant dodany z późniejszą datą – bez przycisku długości; starsza wersja zapisująca listę wariantów gubi `defaultMin` wariantu.
- **D (D658):** kaskada kotwic przy ponownym planowaniu sprawy – inne zdejmowania bloków („Usuń” sprawy, odwołanie bloku) nie idą przez `anchorCascade` (niesprawdzone pod kątem tej kaskady); dzień starego bloku inny niż dzień osi – start bez migawki tamtego dnia (T3149), może różnić się od podglądu, gdy łańcuch idzie przez blok szablonu; dzień miniony: `nextFreeStart` nie widzi bloków, propozycja może wypaść na zajęte miejsce (sprzed D658); przeciąganie sprawy z panelu na oś „Dziś” pokazuje tylko ducha bez rozsunięć (mogłoby użyć `plannedOf` / `drawnAfter`); `catch` w `caseFreeStart` i `safely` ostrzega tylko w DEV; luki osi liczone z dnia sprzed zmiany – luka zwolniona przez przesunięcie nie jest klikalna, zakryta przesuniętym blokiem; test okablowania planu porannego sprawdza tekst `MorningPlan.tsx`.
- **Testy E2E przez 04:00:** testy biegnące przez 04:00 (zmiana doby logicznej na runnerze UTC) mogą widzieć dwa dni – rozważyć zegar testowy w E2E dni.
- **Testy:** `tests/fs/horizon.test.ts` („każdy dzień liczony raz”), `tests/fs/window-edits.test.ts` i `screens.spec.ts:600` padały pod obciążeniem (osobno zielone); `week.spec.ts:54` i część E2E zależą od pory dnia (pomijane wieczorem).

### 1.38.1 – „Zapisz na stałe w <źródło>” (A1, D640, D649) i energia z minionych bloków i bloków w tle (B1, D641–D648, D650–D654)

Decyzje użytkownika z 29.11 (nie „przyjęte bez pytania”). Testy kolejności okien i paska – tylko CI na Windows.

#### 1.38.1-A.10 „Zapisz długość na stałe w szablonie”
- [ ] Odebrane
- **Jak sprawdzić:** blok szablonu w „Dziś”, panel → zmień „Długość” (albo krawędź na osi) → pod „Długość” „Zapisz długość na stałe w szablonie „X””; drugi raz: wpisz liczbę i kliknij przycisk bez Enter. Potem to samo z dnia przyszłego: blok tego szablonu za 3 dni w „Tygodniu” → zmień długość → „Zapisz długość na stałe w szablonie „X””; zajrzyj do „Szablonów”.
- **Oczekiwany efekt:** dymek „Zapisano długość na stałe w szablonie „X” od dziś · Cofnij”, przycisk znika; jutro w „Tygodniu” nowa długość, wczoraj bez zmian; zapisana jest liczba wpisana przed kliknięciem; „Cofnij” przywraca. Notka w „Szablonach” pokazuje progi tylko w wersji od „Zmiany od” (najwcześniej jutro), więc po zapisie „od dziś” jej nie ma (T2975, T3027); po zapisie z dnia przyszłego – notka „Długość bloku – do DD.MM: …” z datą tego dnia. (opis poprawiony 1.70.0 po odbiorze maszynowym)
- **Nie przechodzi, gdy:** przycisk bez zmiany długości albo po skróceniu wariantem dnia; w szablonie poprzednia liczba; zmiana dni minionych; po zapisie z dnia przyszłego w „Szablonach” nie ma notki albo dni przed nim mają nową długość.

#### 1.38.1-B.13 Dzień sprzed 1.38.1 z blokiem w tle
- [ ] Odebrane
- **Jak sprawdzić:** Historia / Tydzień – dzień sprzed 1.38.1 z blokiem w tle.
- **Oczekiwany efekt:** ocena i krzywa jak przed aktualizacją.
- **Nie przechodzi, gdy:** zmieniona ocena albo krzywa.

#### Uwagi na później (1.38.1)
- **„Tydzień” późnym wieczorem (T2886):** gdy „teraz” jest już za ostatnią godziną osi, strona otwiera się przy pobudce, nie przy końcu osi – do decyzji, czy przewijać do końca.
Nie blokują odbioru.
- **A1:** pasek „⋯ → Koszt ▸” bez przycisku szablonu; kalibracja kopiuje wersję ręcznie (`{ ...base, from }`) – zakończone progi zostają w pliku bez wpływu na dni; `saveAs.wakeFrameOf` (koszt daty) bez osobnego testu; starsza wersja (≤ 1.38.0) liczy dni bez migawki przed progiem z nowym kosztem (T2976) i z `RULES_VERSION` 22 ustępuje prowadzenia.
- **B1:** „Przesuń o” uruchomione z „Agendy” albo z paska miesiąca dziś liczy dla bloku zakładanego od miejsca planu, choć te widoki pokazują prognozę (`changeDaysGroup` nie zna widoku); podgląd rozsuwania (`pushPreview`) może pokazać przesunięcie zakładanego bloku z miejsca planu do miejsca z prognozy; kafelek zakładany częściowo „zjedzony” przez fakty może zachodzić na kafelek bloku z logu.
- **B1 (bloki w tle):** „Szablony” nie mają przełącznika „Nie licz do energii” w okienku kosztu; `screens.spec.ts:803` niestabilny (wyścig po „Cofnij”); `screens.spec.ts:71` (miejsce paska) zależy od monitorów; pominięty stały blok w tle dalej tworzy przerwę w dniu (`day.rest`), więc czas wolny po nim może się liczyć inaczej niż po elastycznym; `gapEstimates` eksportowane tylko dla testów.
- **Test zależny od godziny:** `screens.spec.ts:600` (trwający blok D365, `edge-hint`) zależy od godziny – pada też na `main` ok. 17:50, przyczyna niesprawdzona (podejrzenie: prognoza kładzie blok szablonu na kafelek trwającego).

### UX – ciąg poprawek użytkowych (1.34.0, D561–D565)

#### UX1.4 Jedna szerokość paneli, słowa w oknie usuwania i „Zgadza się”
- [ ] Odebrane
- **Automatycznie:** `tests/web/ux1-labels.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” otwórz blok i zamknij go, patrząc na oś; usuń dowolny rekord; w rytuale najedź na „✓”.
- **Oczekiwany efekt:** oś nie zmienia szerokości przy otwarciu bloku (panel bloku tak szeroki jak panel boczny); okno usuwania mówi „Enter – <słowo przycisku>, Esc – anuluj”; „✓” ma podpowiedź „Zgadza się”.
- **Nie przechodzi, gdy:** oś skacze przy otwarciu bloku; okno usuwania mówi „Enter – tak” przy innym słowie przycisku; „✓” bez podpowiedzi.

#### UX7.1 Oś „Dziś” po otwarciu – „teraz” widać bez przewijania
- [ ] Odebrane
- **Tylko Ty:** `tests/web/axis-scroll.test.ts` i `tests/web/axis-opening.test.ts` liczą przewinięcie, ale wygląd o późnej godzinie widzisz tylko Ty (wieczorem, po 18:00).
- **Jak sprawdzić:** otwórz „Dziś”, przejdź na „Tydzień” i wróć. Osobno: z otwartym planem porannym niezatwierdzonym albo kartą „Wstałeś później?” otwórz „Dziś”.
- **Oczekiwany efekt:** linia „teraz” widoczna bez przewijania, mniej więcej na 1/3 wysokości; karta-prośba nad osią zostaje widoczna od góry (wtedy „teraz” może być niżej); po pierwszym przewinięciu albo kliknięciu oś już sama nie skacze.
- **Nie przechodzi, gdy:** trzeba przewijać do „teraz”; karta planu porannego albo rytuału jest schowana nad widokiem; oś skacze po kliknięciu albo przewinięciu.

#### UX7.2 Inny dzień i „3 dni” – oś od godziny przed pobudką
- [ ] Odebrane
- **Tylko Ty:** wygląd przewinięcia.
- **Jak sprawdzić:** w „Dziś” kliknij „‹” (wczoraj); potem otwórz „3 dni” zakresu bez dziś, wróć do „Tygodnia”, przejdź na „Agendę” i z powrotem.
- **Oczekiwany efekt:** oś zaczyna się godzinę przed pobudką; przy wczesnej pobudce karty nad osią zostają; po powrocie z „Agendy” oś znów stoi na „teraz” (tydzień z dziś); strzałki tygodni nie przewijają osi.
- **Nie przechodzi, gdy:** oś startuje od północy; po „Agendzie” oś stoi na przypadkowej godzinie.

#### UX16.2 Historia i Pokój – jeden zapis daty i godziny
- [ ] Odebrane
- **Tylko Ty:** wygląd ekranów z prawdziwymi danymi.
- **Jak sprawdzić:** otwórz Historię (lista i porównanie wersji) i Pokój („Ostatnie dni”, kaseta tygodnia); nagłówek „Tygodnia”.
- **Oczekiwany efekt:** chwile jako „21.11.2026 14:30”, krótkie daty z zerem („26.10–01.11”, „02–08.11.2026”).
- **Nie przechodzi, gdy:** „21 lis 2026”; „1.11” obok „01.11” na jednym ekranie.

#### UX10.1 „↗” na pasku pulpitu otwiera okno główne jednym kliknięciem
- [ ] Odebrane
- **Tylko Ty:** kolejność okien sprawdza CI na Windows (`tests/e2e/bar-windows.spec.ts`), ale wygląd i Twój pulpit – tylko Ty.
- **Jak sprawdzić:** okno główne schowane w zasobniku; jedno kliknięcie „↗” nad „×” w prawym pasie paska pulpitu.
- **Oczekiwany efekt:** okno główne na pierwszym planie; pasek pulpitu dalej pod oknami; „↗” nie zasłania przycisków.
- **Nie przechodzi, gdy:** trzeba dwukliku; pasek wychodzi nad inne okna; „↗” zasłania przycisk.

#### UX10.4 „+ Skrzynka” na pasku pulpitu – okienko „Do skrzynki”
- [ ] Odebrane
- **Automatycznie:** E2E `quick`, fokus i kolejność – CI na Windows (`bar-windows`). Ty: rzut oka.
- **Jak sprawdzić:** kliknij „+ Skrzynka” na pasku pulpitu, wpisz tytuł, Enter; drugi raz – Esc.
- **Oczekiwany efekt:** okienko „Do skrzynki” jak po Win+Alt+N, z kursorem w polu; Enter zapisuje do Skrzynki; Esc chowa okienko. W oknie głównym i panelu „+ Skrzynka” dalej rozwija pole w pasku.
- **Nie przechodzi, gdy:** otwiera się panel; okienko bez fokusu; zostaje na wierzchu po Esc.

#### UX14.6 Wycofanie na dwóch komputerach
- [ ] Odebrane
- **Tylko Ty:** synchronizacja OneDrive.
- **Jak sprawdzić:** zmiana od jutra na A; po synchronizacji „Wycofaj” na B.
- **Oczekiwany efekt:** po synchronizacji wiersza nie ma na A ani na B, bez pytania o konflikt.
- **Nie przechodzi, gdy:** pytanie o konflikt; wiersz wraca; znika inna zmiana zrobiona w tym czasie na A.

#### UX11.3 Wybór miejsca paska pokazuje schowany
- [ ] Odebrane
- **Tylko Ty:** kolejność okien sprawdza CI na Windows (`bar-windows`), Twój pulpit – Ty.
- **Jak sprawdzić:** „×” paska → w Ustawieniach kliknij inne miejsce w makiecie monitorów.
- **Oczekiwany efekt:** pasek wraca od razu w nowym miejscu, pod oknami innych aplikacji.
- **Nie przechodzi, gdy:** zostaje schowany; miga w starym miejscu; leży nad oknami.

#### UX11.4 Menu ikony – „Pasek pulpitu” z ptaszkiem zawsze
- [ ] Odebrane
- **Tylko Ty:** prawdziwe menu zasobnika.
- **Jak sprawdzić:** prawy klik ikony przy pasku widocznym, po „×” i po wyłączeniu paska w Ustawieniach; kliknij pozycję.
- **Oczekiwany efekt:** pozycja „Pasek pulpitu” zawsze; ptaszek przy pasku włączonym i nieschowanym; klik chowa albo pokazuje (wyłączony – włącza). Zastępuje „Pokaż pasek pulpitu” z PX4.
- **Nie przechodzi, gdy:** pozycji brak; ptaszek niezgodny ze stanem; klik nic nie robi.

#### UX18.4 Dymek błędu do zamknięcia „×”
- [ ] Odebrane
- **Tylko Ty:** prawdziwe błędy zapisu i folderu.
- **Jak sprawdzić:** wywołaj błąd zapisu albo folderu (np. folder chwilowo niedostępny); osobno błąd pola (budżet „17h”); przy kilku błędach usuń coś (dymek „Cofnij”).
- **Oczekiwany efekt:** błąd zapisu stoi do „×”, ten sam się nie dubluje; błąd pola znika sam po kilku sekundach; „Cofnij” nie znika przez nadmiar dymków.
- **Nie przechodzi, gdy:** błąd zapisu znika sam; „×” zamyka szkic otwartego bloku; „Cofnij” wypchnięte przed czasem.

#### UX15.2 Okno „Jak to działa” z Ctrl K i „?”
- [ ] Odebrane
- **Automatycznie:** `tests/web/ux15-help.test.ts`. Ty: treść.
- **Jak sprawdzić:** Ctrl K → „twardy koniec”, Enter; potem „Jak to działa” z Ctrl K.
- **Oczekiwany efekt:** okno otwiera się na tym pojęciu (podświetlone); są pule G·E·B·C, rezerwa, granica, maksimum, pula projektów, twardy koniec, nuty, dzień ochronny, „bez danych”; Esc zamyka.
- **Nie przechodzi, gdy:** okno otwiera się na górze listy; brakuje pojęcia; Ctrl K nie ma grupy „Pojęcia”.

#### UX15.5 Pokój i lista „Pierwszy dzień”
- [ ] Odebrane
- **Tylko Ty:** pierwszy start po kreatorze.
- **Jak sprawdzić:** po kreatorze pierwszego komputera; w Pokoju najedź na dzień „Ostatnich dni”.
- **Oczekiwany efekt:** lista „Pierwszy dzień” z czterema drogami, „Zamknij” ją chowa; w Pokoju nota o nutach z „?”, po najechaniu – znaczenie statusu dnia.
- **Nie przechodzi, gdy:** lista wraca po „Zamknij”; kolejny komputer ją dostaje; „?” w nocie nic nie otwiera.

#### UX13.3 Przypomnienie planu porannego
- [ ] Odebrane
- **Tylko Ty:** prawdziwe powiadomienie Windows.
- **Jak sprawdzić:** rano bez zatwierdzonego planu, po czasie z „Przypomnień” po pobudce.
- **Oczekiwany efekt:** linia „Plan poranny czeka · Otwórz · nie dziś” na końcu paska i jedno ciche powiadomienie; „Otwórz” – „Dziś”; po zatwierdzeniu planu albo check-inie linia znika.
- **Nie przechodzi, gdy:** dźwięk; okno wychodzi samo; powiadomienie drugi raz.

#### UX13.4 Przypomnienie rytuału
- [ ] Odebrane
- **Tylko Ty:** wieczorem.
- **Jak sprawdzić:** przed porą snu o czas z „Przypomnień”.
- **Oczekiwany efekt:** „Pora snu o HH:MM – rytuał zamknięcia · Rytuał · nie dziś” i ciche powiadomienie; po zamknięciu dnia znika.
- **Nie przechodzi, gdy:** przychodzi w ciszy nocnej albo w sesji; zostaje po zamknięciu dnia.

#### UX13.5 Wyłączanie przypomnień
- [ ] Odebrane
- **Tylko Ty:** ustawienia i powiadomienia.
- **Jak sprawdzić:** 0 w „Przypomnieniach”; osobno przełącznik „przypomnienia: plan poranny i rytuał” w powiadomieniach.
- **Oczekiwany efekt:** przy 0 nic nie przychodzi; przy wyłączonym przełączniku linia zostaje, powiadomienia nie ma.
- **Nie przechodzi, gdy:** przy 0 coś przychodzi; przy wyłączonym przełączniku jest powiadomienie.

#### UX12.1 Wiersz bloku pracy w jednym wierszu
- [ ] Odebrane
- **Automatycznie:** CI na Windows `bar-windows` (100 % i 125 %, zrzuty), `tests/web/bar-row.test.ts`. Ty: Twoja skala ekranu.
- **Jak sprawdzić:** blok pracy z następnym blokiem – spójrz na pasek pulpitu; otwórz „⋯”.
- **Oczekiwany efekt:** „Dalej: <nazwa>”, Pauza, Przedłuż, Koniec pracy, „+ Skrzynka”, „⋯” w jednym wierszu; „Odcinam się”, „Prośba ▸”, „Sygnały ▸” na początku „⋯”; w nocy „Prośba ▸” w wierszu.
- **Nie przechodzi, gdy:** wiersz łamie się na dwa; nazwa wchodzi pod „↗ / ×”; brak „Prośba ▸” w nocy.

#### UX12.5 Podpowiedź „×” i uchwyt ⠿
- [ ] Odebrane
- **Tylko Ty:** kursor nad paskiem pulpitu.
- **Jak sprawdzić:** najedź kursorem na „×” paska pulpitu; spójrz na uchwyt ⠿ bez najechania.
- **Oczekiwany efekt:** napis „Schowaj pasek · Shift+× – zakończ aplikację” w samym pasku, pasek nie zmienia wysokości; uchwyt ⠿ widoczny, przygaszony, jaśniejszy po najechaniu.
- **Nie przechodzi, gdy:** osobne okienko podpowiedzi; pasek „skacze”; uchwytu nie widać bez najechania.

### SE – sesje w szablonach (1.26.0, D511, D515)

#### SE4 Dwa komputery (D515, T1403, T1405)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/session-migration.test.ts`, `tests/fs/session-migration.test.ts` (kolejność plików i szablon „w drodze”). Ty: dwa komputery.
- **Jak sprawdzić:** zaktualizuj ten komputer do 1.26.0, a drugi włącz zaraz po aktualizacji (przed synchronizacją szablonów). Potem otwórz na drugim „Dziś”. Na komputerze z 1.25 lub starszym otwórz sobotę typu „zwykły”.
- **Oczekiwany efekt:** drugi komputer od razu ma sesje, bez podwójnych. Wersja 1.25 lub starsza pokazuje sesje jako stałe bloki, także w sobotę typu „zwykły” (T1403).
- **Nie przechodzi, gdy:** sesje są podwójne, dzień jest bez sesji albo giną Twoje zmiany.

#### SE5 Załączniki wpisu sesji (D515, T1407, T1457)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/session-migration.test.ts`, `tests/unit/engine/template-sessions.test.ts`, `tests/fs/session-migration.test.ts`, `tests/web/template-sessions-ui.test.ts`, `tests/web/session-fields.test.ts`, `tests/e2e/screens.spec.ts`.
- **Jak sprawdzić:** dodaj załącznik do wpisu NY w szablonie „Dzień zwykły”. Otwórz „Dziś”, potem zmień typ dnia na „Zjazd zdalny” (z załącznikiem w jego szablonie). Na koniec w szablonie kliknij „Usuń z szablonu” przy wpisie NY.
- **Oczekiwany efekt:** załącznik widać na sesji NY w „Dziś”; po zmianie typu na „Zjazd zdalny” – załącznik z szablonu zjazdu. „Usuń z szablonu” zdejmuje załączniki sesji tylko z dni tego szablonu.
- **Nie przechodzi, gdy:** załącznik nie wraca do dnia albo „Usuń z szablonu” zdejmuje załączniki z dni innych typów.

#### SE11 Usunięcie „Zjazd zdalny” (D515, T1402)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/session-migration.test.ts`, `tests/fs/session-migration.test.ts`.
- **Jak sprawdzić:** usuń szablon „Zjazd zdalny”. Otwórz dzień zjazdu zdalnego; potem to samo na drugim komputerze.
- **Oczekiwany efekt:** dni zjazdu zdalnego są bez sesji, także na drugim komputerze (najpóźniej po 3 dniach).
- **Nie przechodzi, gdy:** sesje zostają w dniach po usuniętym szablonie.

### KR – kroki rutyny i ukończone bloki (1.22.0, D473, D474, D477, D479)

#### KR3 Ukończony blok na osi „Dziś” (D477, D484)
- [ ] Odebrane
- **Automatycznie:** `tests/web/routine-steps-axis.test.ts` (skończony jawnie – przygaszony z ✓, także „Dalej” i „Koniec pracy” na bloku stałym i sesji, dojazd według planu; zaparkowany po starcie, niezaczęty i skończony po bezczynności – bez), `tests/unit/engine/routine-steps.test.ts` (`fin` końca i `finished` w faktach, stare zdarzenia bez `fin`), E2E `tests/e2e/routine-steps.spec.ts`, `tests/e2e/steps.spec.ts`.
- **Jak sprawdzić:** skończ jeden blok („Skończyłem”, „Dalej” albo ostatnim krokiem), blok stały albo sesję – „Dalej” albo „Koniec pracy”, drugi blok zacznij i zaparkuj po pauzie, trzeci zacznij i odejdź od komputera, aż aplikacja sama go skończy (albo zamknij aplikację w trakcie); spójrz na oś „Dziś”.
- **Oczekiwany efekt:** blok skończony jawnie („Skończyłem”, „Dalej”, „Koniec pracy”, ostatni krok, blok stały do planowanego końca, dojazd według planu) stoi na osi przygaszony, z „✓” przed nazwą, bez przekreślenia; zaparkowany (niedokończony) i skończony przez aplikację przy Twojej nieobecności, zamknięciu aplikacji albo bezczynności – przygaszone bez „✓”; „Cofnij” końca zdejmuje „✓”.
- **Nie przechodzi, gdy:** brak „✓” przy skończonym jawnie (także blok stały po „Dalej” albo „Koniec pracy”); „✓” przy niedokończonym, niezaczętym albo skończonym samoczynnie po nieobecności, zamknięciu aplikacji czy bezczynności; nazwa przekreślona; skończony blok znika z osi.

---

### 1.22-B – bloki bez komputera i zamiana przy „Zacznij” (1.22.0, D475, D478, D485–D490)

#### 1.22-B.2 Bloki bez komputera same (D475, D487)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/timer-1-22.test.ts`.
- **Jak sprawdzić:** zaplanuj posiłek na najbliższą pełną godzinę, nic nie zaczynaj i odejdź od komputera na ponad 10 min od tej godziny; wróć.
- **Oczekiwany efekt:** posiłek ma start o swojej godzinie (albo od chwili odejścia, jeśli później) i koniec w chwili powrotu; na liście „Zrobione automatycznie” jest „Posiłek zaczęty o HH:MM (bez komputera, według planu)” z „Cofnij”, które usuwa start i koniec.
- **Nie przechodzi, gdy:** posiłek zaczyna się, choć cały czas pracujesz przy komputerze; po powrocie biegnie dalej; po „Cofnij” zaczyna się znowu sam.

#### 1.22-B.3 Dojazd sam (D486, D490, D483)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/timer-1-22.test.ts`, `tests/web/routine-steps-axis.test.ts` (✓ po końcu według planu).
- **Jak sprawdzić:** zaplanuj „Dojazd” (wariant „Dojazd”) na najbliższą pełną godzinę i nie dotykaj komputera przez ponad 10 min od tej godziny.
- **Oczekiwany efekt:** dojazd ma start o swojej godzinie. Po powrocie przed planowanym końcem kończy się w chwili powrotu; bez powrotu – o planowanym końcu, z wierszem „Dojazd skończony o HH:MM (według planu)” i ✓ na osi.
- **Nie przechodzi, gdy:** dojazd zaczyna się przy pracującym komputerze; biegnie dalej po planowanym końcu; sam zaczyna się blok „Zajęcia”.

#### 1.22-B.4 „Wstałeś później?” po przesunięciu rutyny (D488–D490)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/timer-1-22.test.ts`, `tests/unit/engine/e3-plan.test.ts`, `tests/unit/engine/day-rules-e8.test.ts`.
- **Jak sprawdzić:** rano przy rutynie zaczętej samej kliknij „Cofnij” na liście „Zrobione automatycznie” i przeciągnij rutynę na osi o 30 min później.
- **Oczekiwany efekt:** karta „Wstałeś później? <rutyna> stoi o HH:MM, 30 min później niż w planie”; od razu z listą (od 1.72.0 bez kroku „Tak”): posiłki i opieka przed pierwszym blokiem stałym przesunięte o 30 min; „Zastosuj” je przesuwa. Śniadanie albo inny blok, który zaczął się sam przed pobudką, jest na liście z dopiskiem „start zostanie cofnięty” i po „Zastosuj” stoi na nowej godzinie, niezaczęty.
- **Nie przechodzi, gdy:** karta pojawia się przy samym pierwszym użyciu komputera; pojawia się po przesunięciu o 15 min albo po południu; znika po przesunięciu rutyny z powrotem, zanim odpowiesz; po „Zastosuj” śniadanie zostaje jako zjedzone o planowanej godzinie.

---

### I – intuicyjność (1.21.0, D468–D472)

#### I3 Potwierdzenie szybkiego zapisu (D470)
- [ ] Odebrane
- **Automatycznie:** `tests/fs/widget.test.ts` (D470), `tests/web/bar-render.test.ts`.
- **Jak sprawdzić:** w pasku „+”, wpisz „Kupić mleko !jutro”, Enter; potem to samo skrótem globalnym szybkiego zapisu.
- **Oczekiwany efekt:** pasek mówi „Dodano do Skrzynki: Kupić mleko” spokojnym kolorem (nie czerwonym), zadanie jest w Skrzynce.
- **Nie przechodzi, gdy:** brak potwierdzenia albo jest czerwone jak błąd.

### U – uwagi po 1.19.0 (1.20.0, D460–D467)

#### U8 Bez oznaczeń i drugiej zmiany (D467)
- [ ] Odebrane
- **Automatycznie:** `tests/unit/engine/no-marks-d467.test.ts`, `tests/e2e/wizard.spec.ts`.
- **Jak sprawdzić:** otwórz panel bloku pracy; przejdź kreator (podgląd); obejrzyj dzień z wieczornym blokiem dawnej drugiej zmiany z Twojego szablonu.
- **Oczekiwany efekt:** brak pola „Oznaczenie” i kroku „Druga zmiana”; wieczorny blok zachowuje się jak każdy blok swojej kategorii (sesja czeka na „Zacznij”, liczy się do pracy i granicy); stare dni i szablony otwierają się bez błędu, także na drugim komputerze ze starszą wersją.
- **Nie przechodzi, gdy:** pole albo krok dalej są; plik ze starym oznaczeniem daje błąd; starsza wersja na drugim komputerze psuje dzień.

---

### SNT2 – kalendarze jako warstwy (1.18.0)

#### SNT2.4 Ukrycie tylko w widoku – energia, granica dnia, pasek pulpitu i powiadomienia bez zmian; rozsuwanie liczy ukryte (1.18.0)
- [ ] Odebrane
- **Automatycznie:** `tests/web/calendars-views.test.ts` (rozsuwanie: „Przesunięto N bloków (w tym M ukrytych)”, bez ukrytych – jak dotąd; linia „Tygodnia” sumuje ukryte z dni; `hiddenBlocksAmong`), `tests/web/calendars-chips.test.ts` (wyłączony kalendarz zabiera swoje bloki i liczy je w „ukryte”), `tests/unit/calendars.test.ts` (odznaczony kalendarz ukrywa tylko swoje bloki; reszta zostaje w kolejności). Ty: energia, granica dnia, kropka obciążenia, pasek pulpitu i powiadomienia – rzut oka (CI tego nie widzi, pulpitu i powiadomień nie sprawdza).
- **Jak sprawdzić:** ukryj „Praca” z blokiem na dziś. Na „Dziś” przeciągnij widoczny blok na zajęte miejsce, tak żeby rozsunął blok z „Praca”. Zobacz linię w oknie „Przesunięto N bloków (w tym M ukrytych) · Cofnij” i pasek pulpitu (bez dopisku o ukrytych). Zobacz krzywą energii, granicę dnia i kropkę obciążenia w miesiącu – bez zmian. Zobacz, czy blok z „Praca” ma powiadomienie jak przed ukryciem. Ukryj „Praca” z blokiem trwającym (Start): znika z osi w oknie, a na pasku pulpitu zostaje.
- **Oczekiwany efekt:** ukrycie zmienia tylko to, co widać w oknie; energia (krzywa), granica dnia, nagłówki dni, kropka obciążenia w miesiącu, budżet, pasek pulpitu i powiadomienia zostają jak bez ukrycia; rozsuwanie przesuwa też ukryte bloki; linia w oknie mówi „Przesunięto N bloków (w tym M ukrytych) · Cofnij”, pasek pulpitu bez dopisku; blok trwający z ukrytego kalendarza znika z osi, ale jest na pasku pulpitu (D419, D427, D428).
- **Nie przechodzi, gdy:** krzywa energii, granica dnia albo kropka obciążenia zmieniają się przy ukryciu; pasek pulpitu albo powiadomienie znika dla ukrytego bloku; rozsuwanie zostawia ukryty blok na zajętym miejscu; linia w oknie nie mówi „w tym M ukrytych” albo pasek pulpitu to mówi; blok trwający z ukrytego kalendarza nie ma paska na pulpicie.

#### SNT2.6 Dwa komputery – kalendarze dodane na obu bez pytania, kolejność taka sama; starsza wersja nie gubi kalendarzy (Tylko Ty – OneDrive) (1.18.0)
- [ ] Odebrane
- **Tylko Ty:** dwa komputery przez OneDrive – testy symulują zapis z dwóch komputerów na kopii folderu danych (`tests/fs/calendars.test.ts`: dwa komputery dopisały różne kalendarze – oba zostają, bez pytania; dwa komputery dodają pierwszy kalendarz do starego pliku – oba zostają; nazwa zmieniona tu, a kalendarz usunięty gdzie indziej – pytanie; starsza wersja zmienia inne ustawienie – kalendarze i pole kategorii zostają; `tests/unit/calendars.test.ts`: dwa komputery dodały kalendarz z tą samą bazą – oba zostają, kolejność taka sama). Prawdziwej synchronizacji OneDrive testy nie widzą.
- **Jak sprawdzić:** na komputerze A dodaj kalendarz „Praca”, zanim OneDrive zsynchronizuje. Na B w tym samym czasie dodaj „Dom” z innym kolorem. Poczekaj na synchronizację. Sprawdź na obu komputerach: oba kalendarze są, w tej samej kolejności, bez pytania o konflikt. Potem na B uruchom starszą wersję (sprzed 1.18.0), zmień na niej coś innego w ustawieniach i sprawdź na obu komputerach, że kalendarze i przypisania kategorii zostały.
- **Oczekiwany efekt:** kalendarze dodane na obu komputerach są oba, bez pytania, w tej samej kolejności; starsza wersja, która zmienia inne ustawienie, nie gubi kalendarzy ani przypisań kategorii; „Moje” zostaje pierwszy.
- **Nie przechodzi, gdy:** po synchronizacji któryś kalendarz znika albo jest dwa razy; aplikacja pyta o konflikt przy samym dodaniu; kolejność różni się między komputerami; starsza wersja usuwa kalendarze albo przypisania kategorii do „Moje”; „Moje” znika.

### ZB – zamiana przeciągnięciem (D720, D721; 1.44.0)
- [ ] **ZB1 – chwyt lewą i prawą połową.** „Dziś”: blok chwycony w lewej połowie przesuwa się jak dotąd; nad prawą połową
  kursor ⇄, przeciągnięty nad inny blok – ramka i „⇄ Zamień z „X””, po puszczeniu oba zamieniają się miejscami (A 9:00–10:00,
  B 10:00–10:30 → B 9:00–9:30, A 9:30–10:30), dymek „Zamieniono: A ↔ B · Cofnij”, „Cofnij” przywraca. Błąd blokujący: zamiana
  przy chwycie z lewej, blok równoległy („Równolegle z …”) przy chwycie z prawej, ruszony trzeci blok. Szybki rzut oka.
- [ ] **ZB2 – „Tydzień” i „3 dni”, także między dniami.** Blok z dziś chwycony z prawej na blok jutra – oba zamieniają się
  dniami i miejscami, jedno „Cofnij” przywraca oba dni. Błąd blokujący: blok zostaje w obu dniach albo znika. Szybki rzut oka.
- [ ] **ZB3 – „Szablony” i „po bloku” (D721).** Praca 9:00–10:00, Kawa „po bloku Praca”; zamiana Praca ↔ Spacer 14:00 –
  Kawa zostaje o 10:00 (z godziną); zwykłe przeciągnięcie Pracy – Kawa też zostaje. Błąd blokujący: Kawa jedzie z Pracą. Szybki rzut oka.
- [ ] **ZB4 – miniony zaczęty (D706).** Dzisiejszy skończony blok chwycony z prawej na blok później – linia „Zamieniono: A ↔ B ·
  przebieg zdjęty z dnia · Cofnij”, „Cofnij” przywraca przebieg i plan. Błąd blokujący: przebieg zostaje w dniu po zamianie. Szybki rzut oka.
