# Rejestr decyzji technicznych

T = decyzje techniczne: tu T4900 i nowsze oraz T4500–T4547 (UPD, D833, na końcu), T1–T399 – `docs/decyzje-techniczne-T1-T399.md` (T535), T400–T499 –
`docs/decyzje-techniczne-T400-T499.md` (T840), T500–T599 – `docs/decyzje-techniczne-T500-T599.md` (T857), T600–T699 –
`docs/decyzje-techniczne-T600-T699.md` (T935), T700–T999 – `docs/decyzje-techniczne-T700-T999.md` (T1210), T1000–T1099 –
`docs/decyzje-techniczne-T1000-T1099.md` (T1967), T1100–T1996 – `docs/decyzje-techniczne-T1100-T1999.md` (T1997), T1997–T2999 –
`docs/decyzje-techniczne-T1997-T2999.md` (T3412), T3000–T3999 – `docs/decyzje-techniczne-T3000-T3999.md` (T4390),
T4000–T4899 – `docs/decyzje-techniczne-T4000-T4899.md` (T4899); Twoje decyzje D
są w `docs/decyzje.md` (D308). Szukaj Grepem po numerze w `docs/decyzje-techniczne*.md`. Nowa decyzja wskazuje, którą
zastępuje; zastąpione w całości trafiają do `docs/archiwum/decyzje-zastapione.md`. Nowe wpisy zwięźle (do ok. 600 B).

**Decyzje techniczne (T)** od T4900; szczegóły są w rozdziałach specyfikacji

| Nr | Decyzja |
| --- | --- |
| T4899 | Rejestr T doszedł do 196 KB z limitu 200 KB `check-context` – wiersze T4000–T4850 przeniesione bez zmian do `docs/decyzje-techniczne-T4000-T4899.md` (jak T4390); tu od T4900. Rezerwacja 1.49.0: T4900–T4929 – zadanie A, T4930–T4959 – zadanie B, T4960– – 1.50.0; UPD (D833) – T4500–T4599 (T4390). |
| T4900 | D898: powłoka telefonu daje oknu `BarSync` (krótki stan synchronizacji) i `PhoneTopToggle` (ikona góry) przez `PhoneSlotsContext` (`src/renderer/components/phoneSlots.ts`) – komponenty o stałej tożsamości czytają `usePhone` same; renderer nie importuje `src/mobile`, a store zasilany przez powłokę dublowałby stan i teksty. |
| T4901 | D898: ikona góry 32×32 z `data-dense` i własnym polem dotyku 44×39 (wnętrze wiersza 40 px w ramce) – pole wyższe weszłoby na pasek albo dzień (T4498; zgoda użytkownika 4.12 na 40 px w pionie). Ikona i „⋯” 12 px od siebie – pola 44 stykają się bez nakładania; przeciągnięcie ikony w stronę strzałki = dotknięcie (gest D883). Przewinięta góra (D830) liczy się dla ikony jak schowana: ⌄ i `showPhoneTop` jednym dotknięciem. |
| T4902 | D898: kreska dolnego menu 28×4 w pasie 8 px; jej pole dotyku to ten pas (88×7), nigdy nad miejscami menu; głównie chowa przesunięcie menu w dół jak dotąd (zgoda użytkownika 4.12). |
| T4903 | D898: schowane menu – przycisk `fixed` 40 px, `right-3`, 8 px nad `safe-area-inset-bottom` (pole 44, 6 px nad strefą wskaźnika Home, T4498); `PHONE_NAV_VAR` = `calc(env(safe-area-inset-bottom) + 56px)`, więc `PickBar` stoi nad przyciskiem (T4771). |
| T4904 | D900: dwukrotne dotknięcie wykrywane na `pointerup` (`useDoubleTap`: ≤ 300 ms, ≤ 24 px, ruch > 10 px zrywa) – `dblclick` na iOS zawodny; dotknięcie przycisku albo pola w wierszu zrywa parę; wiersz `touch-action: manipulation`, odstęp ≥ 24 px; `togglePhoneFocus`: oba widoczne – oba znikają, inaczej oba wracają; pule bez zmian. |
| T4905 | D898: krótkie stany w wierszu paska (`syncShort`): „✓ 9:10”, „↑ N”, „Bez sieci[ · ↑ N]”, „↻ …”, „⚠︎ Błąd”, „⚠︎ Zaloguj”, „⚠︎ N plik/pliki/plików” (U+FE0E – bez emoji na iOS; liczba mnoga – `filesNoun`); nazwa dla czytnika – pełne `syncLine`; w DOM jeden `phone-sync`. `syncDot` uwzględnia wygasłe logowanie (`signInShown`). Zgoda użytkownika 4.12. |
| T4906 | D898: przy rozwiniętym pasku „Teraz” stan synchronizacji w linii nad nim (nie zabiera szerokości); „+” menu – przycisk całego miejsca 56×48 z kołem 40 px (pole dotyku niezależne od globalnej reguły 44 px). |
| T4930 | D899: jedno źródło gęstości – `html[data-density]` dla CSS i `useDensity` (`src/renderer/store/density.ts`) dla wymiarów w kodzie; `useDense()` wymaga okna telefonu (PC nigdy gęsty); store startuje „normal”, wybór telefonu (`src/mobile/density.ts`, `rd.phone.density`, domyślnie „Gęsta”) wczytany przed pierwszym ekranem jak rozmiar tekstu. |
| T4931 | D898: jedna skala osi `usePpm()` (gęsta 44/60, inaczej `PPM` 1.1) – kafelki, przeciąganie, upuszczanie z zewnątrz (`data-ppm`), przewijanie do godziny (`axisOpening.ts`), oś w panelu spraw (`PlanAxis`); funkcje `dragged*` biorą `ppm` z domyślnym `PPM`. |
| T4932 | D898: pole dotyku gęstego przycisku przez `::after` z `inset: min(0px, calc((100% - 44px) / 2))` – sięga do 44 px, nie dalej (stałe −7/−6 px poszerzały stronę przy prawej krawędzi); wyjątki (44 px zostaje): okna i arkusze, menu, dymki, dolne menu, `.w-full`, `data-dense`, `data-hit`, pole wyboru; przycisk w `overflow:hidden` ma pole ucięte. |
| T4933 | D903: pola `input`/`select` w „Gęstej” 34 px bez rozszerzonego pola (brak pseudoelementu); pole wyboru zostaje 44 px. |
| T4934 | D898: pas pul 34 px (4 × 6 + 5 × 2, `LANES_DENSE`, `useLaneDims`); liczby przy „teraz” na zmianę nad i pod linią (`nowChipBox`); strefa uchwytu pul (46 px) wystaje 12 px w prawy margines strony, nie na oś. |
| T4935 | D898: układ „Dziś” (typ, pobudka, notki, „+ Blok” w jednym wierszu z `ml-auto`; budżet z „Potwierdź (N)” i „?” w drugim) tylko w „Gęstej”; boki strony zostają 16 px – od nich liczy się zakładka pul (T4499). |
| T4936 | D898: kafelek gęsty – margines 3 × 8 px (jednowierszowy 2 × 8), nazwa 12 px, próg jednowierszowego 35 px (od bloku ok. 50 min dwie linie). |
| T4937 | D899: „Zwykła” przywraca wymiary 1.48.0 paska, wiersza daty i dolnego menu regułami `html[data-density='normal']` po testid (`phone-header`, `day-head`, `phone-nav`). |
| T4938 | E2E po gęstości: `tel6` liczy oś 44/60, `screens`/`tel4` mierzą pole dotyku z `::after` (pole 34 px dozwolone), test układu budżetu w `day-panels` w „Zwykłej”. |
| T4940 | D902: strefa brzegu dotyku 16 px w „Gęstej” (`TOUCH_EDGE_DENSE_PX`; `touchEdgeAt(offset, height, has, zone)`), „Zwykła” 24 px. |
| T4941 | D898: przyciski `role='radio'` (`Segmented`) bez gęstego `::after` – zostają 44 px, bo grupa ma `overflow-hidden` (pole byłoby ucięte do 30 px). |
| T4942 | D898: w „Gęstej” odstęp sąsiednich przycisków ≥ zasięg ich `::after` (6–7 px) – późniejszy w DOM nie kradnie dotyku (`ConfirmPast` 8 px, `day-controls` gap-y 14 px). |
| T4943 | D899 po integracji A+B: w „Zwykłej” ikona góry (`data-dense`) jako przycisk 44×44 z polem dotyku = własne pudełko (`inset: -1px` spanu), `phone-nav` min 52 px, `day-head` min 52 px; reguły po `data-testid` na końcu `phone.css`, pomiar w `density.spec.ts`. |
| T4944 | D904: w „Gęstej” przyciski wiersza daty (‹ data › ⋯) mają pole dotyku 44 px poziomo, w pionie nie dalej niż wiersz (39 px); ‹ i › `z-index: 1` (zasięg nad paddingiem daty), `day-head` z `isolation: isolate`; audyt pola dotyku w E2E ma dla przycisków wiersza próg 38,5 px. |
| T4945 | D904 analogicznie: przyciski paska „Teraz” w „Gęstej” (30 px) mają pole dotyku w pionie równe wysokości paska (40 px, `inset-block: -5px`) – `ScrollAway` (`overflow-hidden`) ucina `::after`, a pole wyższe weszłoby na wiersz daty. Przycisk z `truncate`/`overflow: hidden` ucina własne `::after` – tekst tnie `span.truncate` w środku (`BarSync`, `DayTitle`); na innych ekranach (1.50.0) sprawdzać audytem `elementFromPoint`. |
| T4960 | D901: korzenie ekranów `week`, `calendar`, `requests` w „Gęstej” mają `gap-2 px-3 pt-2.5 pb-3` (Sprawy dotąd `gap-4 p-4`, reszta `gap-3 p-3`). |
| T4961 | D901: podpowiedź Tygodnia i „?” legendy energii w jednym wierszu (`week-hint-row`); legenda rysuje „?” portalem do miejsca w wierszu, bo tylko ona wie, czy kolumna ma energię. Nagłówek z przełącznikiem widoku zostaje w dwóch wierszach (D906). |
| T4962 | D906: oś „3 dni” w „Gęstej” 0,8 px/min (48 px/h, jak Tydzień), „Zwykła” 1,2; pudło przewijania `calc(100dvh-15rem)`. |
| T4963 | D901: `GoalsPanel` `gap-1.5 px-3 py-2`; nagłówek dnia kolumny `gap-0.5 py-1 leading-tight`. |
| T4964 | D901: Agenda – kolumna godziny 64 px („02:00 +1” w jednej linii), karta `px-2.5 py-1.5`; wiersz bloku zostaje celem 44 px. |
| T4965 | D901: legenda typów dni w Kalendarzu `gap-x-2.5 gap-y-0.5`. |
| T4966 | D901: `DayPeek` – „Otwórz dzień” w wierszu nagłówka obok „×” (odstęp 8 px ≥ zasięg, T4942), godziny wiersza w jednej linii. |
| T4967 | Pułapka: `min-h-*`/`h-*` Tailwinda na przycisku lub polu przegrywa z `min-height` z `phone.css` (plik bez warstwy) – komórka miesiąca `min-h-[56px]` nigdy nie miała 56 px; zostaje bez zmian. |
| T4968 | D901: Sprawy – przełącznik „Listy · Macierz” w wierszu „+ Zadanie / + Prośba”, liczniki pod nim. |
| T4969 | D901: wiersz sprawy w „Gęstej” w dwóch liniach (tytuł; szacunek, termin, priorytet, stan) obok pola „zrobione” 44 px (T4932) – ≤ 84 px zamiast 108; rozwinięta: listy `w-auto` obok „Kroki”. |
| T4970 | D901: wiersz panelu „Sprawy” `py-0.5`; filtry list (`FilterBar`) odstęp 8 px (chip 30 px, zasięg 7 px). |
| T4971 | Lista dnia w `DayPeek` w „Gęstej” to jedna siatka z `subgrid` – osobne siatki wierszy dawały różne kolumny godzin (wiersz przez północ przesuwał nazwę). |
| T4972 | Legenda energii w „Gęstej” rysuje się dopiero, gdy istnieją oba miejsca (`slots.toggle`, `slots.body`): „?” zawsze w wierszu podpowiedzi, otwarta treść tuż pod nim – bez skoku w pierwszej klatce. |
| T4973 | Zmiana gęstości przy otwartym „3 dni”: `ppm` w kluczu `DayGrid`, `opened` zerowane przy zmianie skali dopiero, gdy okno jest na widoku (`useOnView`) – poza widokiem okno nie ma rozmiaru. |
| T4974 | Podpowiedź szacunku sprawy w „Gęstej” w prawej kolumnie wiersza pod `case-line-meta`; „Zwykła” bez zmian (`pl-[30px]`). |
| T4980 | D901: wzór gęstości na „Więcej”, ustawieniach telefonu, Statystykach, Szablonach, Rutynach, Pokoju, Historii i Ustawieniach to sam CSS (`html[data-density='dense']`, testid, `data-section`, `data-empty`) – „Zwykła” zostaje 1.49 bez przywracania, PC bez `data-phone` bez zmian. |
| T4981 | `Section` i `EmptyState` (`ui.tsx`) mają znaczniki `data-section`/`data-empty` jako haki CSS, bez wpływu na wygląd. |
| T4982 | „Telefon i synchronizacja”: przyciski 32 px w „Gęstej”; w „Zwykłej” 44 (reguła ekranów telefonu bije `h-[40px]` – stan z 1.49.0). |
| T4983 | Wiersze „Więcej” 44 px w obu gęstościach: `min-h-[56px]` było martwe (nieopakowana reguła `button { min-height: 44px }` wygrywa z utilities), klasa poprawiona na 44. |
| T4984 | `[data-section]`/`[data-empty]` gęstnieją tylko w `page-stats|room|history|templates|routines|settings` (nie Dziś, Szukaj, Sprawy); przyciski sekcji ustawień telefonu 32 px z wyjątkiem `role=switch` (przełącznik zostaje 32×18). |
| T5200 | Odmowa działania dnia z kodem: `ResultCode` ma `gone` (tego, na co odpowiadasz, już nie ma – wiersz rytuału, pozycja wiersza „Bez odpowiedzi”, bloki „Potwierdź minione”) i `closed` (dzień już zamknięty); `dayAction` przyjmuje `DayRefusal { why, code, detail? }`, hub podaje `code` do okna, `detail` (id wierszy teraz) idzie tylko do logu. Okno mówi je szarym dymkiem (D941–D943). |
| T5201 | Każda odmowa działania dnia w hubie (`ritualAnswer`, `closeDay`, `undoClose`, `confirmPast`, `undoConfirmPast`, `groupLog`, `undoGroupLog`) to wiersz `info` w main.log „działanie dnia odrzucone: <działanie> <dzień> … – <powód> (kod …)”: same identyfikatory (najwyżej 20 i „+N”), nigdy nazwy. |
| T5202 | Jedno kliknięcie naraz (D940): `answerGuard.ts` `keyGuard` / `useKeyGuard` – klucz = id wiersza, `'close'`, rano data dnia; zajętość z refa, nie ze stanu (drugi klik dwukliku przychodzi przed renderem); wiersz `aria-busy` + `pointer-events-none opacity-60`, bez `inert` (fokus zostaje). |
| T5203 | Ślad czerwonego dymka: `toast(…, 'error')` mówi go konsoli okna ze znacznikiem `[rd-dymek]` (ekran, tekst; ten sam tekst najwyżej raz na 1 s), `mainWindow.ts` (`console-message`) pisze `warn` „okno: czerwony dymek – <ekran>: <tekst>” do main.log. Obejmuje każdy czerwony dymek okna głównego. |
| T5204 | Blokada wiersza trzyma do końca ponownego odczytu listy (`ReadWaiters`: `reload()` zwraca obietnicę „następny odczyt skończony”), nie tylko do odpowiedzi zapisu. Ponowne `confirmPast` na blokach, które już „odbyły się wg planu” (`startHow 'plan'` i koniec), to sukces bez zapisu (`taken: []`); puste `ids` i każdy inny przypadek – `gone`. |
| T5205 | „Potwierdź minione” w oknie czyta dane od nowa (`reloadData`) po zapisie, po „już tak” i po `gone` – jak zapisy timera z okna od 1.43.0. |
| T5206 | Okno 400 ms (`SETTLE_MS`): po zwolnieniu blokady karta rytuału / lista rano pomija kliknięcie w tym samym miejscu co poprzednie (do 8 px, `pointerdown`; wiersz, który wskoczył pod kursor, nie łapie powtórzonego kliknięcia – inne miejsce i klawiatura idą od razu), a pytanie „N wierszy bez wyboru” nie przyjmuje kliknięcia tuż po pokazaniu (D944). Zegar `performance.now()`. |
| T5207 | Blokada wiersza puszcza najpóźniej po 5 s (`HOLD_MAX_MS`), także gdy ponowny odczyt nie odpowiada – nic nie zostaje wyłączone na stałe (D72). |
| T5208 | Dziennik bez treści rekordów: ślad dymka (T5203) maskuje fragmenty w cudzysłowach („…”) i ścieżki plików, w oknie i jeszcze raz w procesie głównym, ucięcie 300 znaków; wartości w linii odmowy (T5201) bez znaków sterujących, każda ucięta. |
| T5209 | `ConfirmPast`: po zapisie przycisk jest wyłączony, a odznaczenia stoją, dopóki model dnia nie przyjdzie nowy (wysłane bloki przestają być proponowane) albo 5 s – szybki drugi klik nie wysyła bloku, który odznaczyłeś; potem pola wracają do zaznaczonych jak dotąd (D664). |
| T4500 | D833: zasoby wydania `v<wersja>` to `Regulated-Day-web.zip` i `phone-web.json` (format 1); podpis Ed25519 obejmuje tekst `RD-PHONE-WEB 1` z polami version, minNative, url, size i sha256 – także adres, żeby nikt nie podmienił źródła paczki. |
| T4501 | Podpis paczki sprawdza część natywna (CryptoKit), nie WebCrypto – WebKit na iOS 16 nie ma Ed25519, a ekrany nigdy nie dostają klucza ani pliku paczki. |
| T4502 | Ścisły podzbiór zip z tymi samymi regułami w Node (`readZip`) i Swift (`RdZip`): bez wyjścia ścieżką poza folder, bez powtórzonych nazw (A–Z jak a–z), zapis przez folder tymczasowy i przeniesienie – mały parser, który da się sprawdzić w całości (nazwy UTF-8 zmienione przez T4517 i T4527). |
| T4503 | Origin zostaje `capacitor://localhost` (zmienia się tylko `appLocation` w `instanceDescriptor`), więc IndexedDB, `localStorage` i Keychain zostają; bez `persistServerBasePath` Capacitora, bo sam się kasuje przy nowym `.ipa` i ma własną logikę. |
| T4504 | Sygnały startu ekranów: `mounted` (zatrzymuje strażnika 20 s), `started` (faza startu osiągnięta – próba zachowana), `failed` (powrót i przeładowanie) – powrót działa też po awarii i zabiciu aplikacji; „próba bez potwierdzenia od razu `bad`” zmienione przez T4514. |
| T4505 | Najwyżej dwie pobrane wersje: instalacja próby usuwa `previous`, folderu działającej wersji nie usuwa się nigdy – jej moduły ładują się leniwie w trakcie sesji. |
| T4506 | Pobrana wersja nie nowsza niż wbudowana jest zapominana – nowsze `.ipa` z AltStore zawsze wygrywa z pobranymi ekranami. |
| T4507 | `minNative` liczony automatycznie z tagów i odcisku części natywnej (`ios/`, `capacitor.config.json`, `@capacitor/*`) – bez stałej, o której można zapomnieć przy zmianie natywnej. |
| T4508 | Zaślepka klucza publicznego (`PLACEHOLDER`) wyłącza aktualizację w aplikacji, a krok CI pomija podpis; Debug aktualizuje się tylko z testowym kluczem i źródłem z otoczenia uruchomienia – Release nigdy nie czyta zmiennych. |
| T4509 | Decyzja użytkownika (4.12): wyłączony przełącznik „Aktualizuj automatycznie” daje wersję wbudowaną od następnego uruchomienia (pobrane zostają) – droga ucieczki, gdy pobrana wersja przeszkadza. |
| T4510 | Sprawdzanie nowej wersji co 6 h, po błędzie po 30 min; „Sprawdź teraz” zawsze omija limit – mało zapytań do GitHuba, a sprawdzenie na żądanie od ręki. |
| T4511 | Prywatność: telefon łączy się teraz też z GitHubem (manifest i paczka) i niczego tam nie wysyła – tylko pobiera publiczne zasoby wydania. |
| T4512 | CI: zip powstaje w zadaniu `ios`, podpis tylko w `ios-release` (push na `main`); publikacja zip → `phone-web.json` → kopia pod stałym adresem (tylko nowsza); brak sekretu albo zaślepka – zielono z `::notice::`, klucz nie do pary albo paczka, której telefon by nie przyjął – czerwono, ale po dołączeniu `.ipa`, żeby wydanie nie zależało od paczki ekranów. |
| T4513 | `phone-web-keys.mjs` wypisuje klucz prywatny tylko z `--print-private` – nie trafia przypadkiem do terminala ani dziennika. |
| T4514 | Próba, której start się nie udał, jest tylko podejrzana (`suspect`), `bad` dopiero po udanym starcie ostatniej dobrej – porażka obu to wina danych albo pamięci, nie wersji (zmienia T4504). |
| T4515 | Strażnik pierwszego ekranu próby liczy tylko czas na pierwszym planie (`RdWatch`) – przełączenie aplikacji w trakcie próby nie jest porażką. |
| T4516 | Zapis stanu: trzy próby, potem stan z pamięci zapisywany przy każdym następnym wywołaniu (`flush`); przełącznik i instalacja przy nieudanym zapisie się cofają, `sweep` dopiero po zapisie – folder nie znika, zanim zapisany stan przestanie go wskazywać. |
| T4517 | Nazwy w paczce tylko ASCII, porównywane po bajtach – Swift dzieliłby nazwy UTF-8 po znakach (`/` ze znakiem łączącym, NFC/NFD na APFS to jeden plik); zmienia T4502. |
| T4518 | Paczka odrzucona po pobraniu (`package`, `signature`) zapamiętana po wersji i `sha256` i nie pobierana sama ponownie; odmowa bez decyzji o wersji (`busy`, `off`, `format`) to sprawdzenie nieudane – bez pętli pobrań i bez fałszywego „Ekrany są aktualne”. |
| T4519 | Rozpakowanie poza kolejką `RdWeb` do `rd-web/staging/` poza `bundles/` – kolejka nie stoi przez rozpakowanie, a `sweep` nie usuwa rozpakowywanej paczki. |
| T4520 | `--gh-secret` tylko z `--write`, nowa para przy kluczu już w aplikacji tylko z `--rotate` – sekret nigdy bez pary w aplikacji, a telefony z obecną aplikacją nie dostają bez ostrzeżenia paczek, których nie przyjmą (uzupełnione przez T4547). |
| T4521 | `minNative()` odrzuca wersję spoza x.y.z – zły tag nie wyda paczki o błędnym progu wersji natywnej. |
| T4522 | Testy aktualizacji czekają na warunek: obietnica `booted` z `main.tsx`, w symulatorze koniec wypisów konsoli zamiast `sleep` – bez stałych opóźnień. |
| T4523 | Po `started` `startWebUpdate` odświeża stan niezależnie od należnego sprawdzenia – werdykt widać w ustawieniach od razu, nie po 6 h. |
| T4524 | Sygnał startu niesie wersję strony z `<meta name="rd-web-version">` (wpisuje ją `versionFilePlugin`); natywna bierze tylko sygnał wersji wczytanej, resztę pomija (`RD_WEB_STALE_SIGNAL`) – spóźniony sygnał próby nie jest werdyktem o poprzedniej, a `rd-web.json` po `setServerBasePath` podałby już następną. |
| T4525 | `SlowLoadError` (kopia czytana za wolno, T4821) nie wysyła `failed` – to sprawa pamięci, nie wersji: ekran „Spróbuj ponownie” na miejscu, bez przeładowania i werdyktu. |
| T4526 | Ostatnia dobra też nie wstaje (`RD_WEB_NOT_TO_BLAME`): próba znowu, najwyżej trzy razy (`excused`), potem `bad` – bez nieskończonej pętli próba–powrót przy każdym uruchomieniu. |
| T4527 | Nazwy w zipie sprawdzane na surowych bajtach (`unsafeNameBytes`, `RdWebPath.unsafe([UInt8])`) przed dekodowaniem – dekoder gubi BOM i poprawia złe sekwencje, więc zła nazwa mogłaby przejść. |
| T4528 | Podejrzana wersja jest w `webState` (`suspect`) i nie jest pobierana ponownie – bez pobierania wersji, która czeka na werdykt. |
| T4529 | Między próbami zapisu stanu 30 ms przerwy (wstrzykiwane `pause`) – chwilowy błąd pamięci ma szansę minąć, a testy nie czekają. |
| T4530 | Skrypt kluczy: każda nowa para tylko z `--write`, stała Swift przed `gh`, przywracanie stałej po błędzie `gh` – zastąpione przez T4547. |
| T4531 | Funkcja przeładowania (`setReload`) trzymana i czytana na kolejce `RdWeb` – bez wyścigu między `capacitorDidLoad` a sygnałem `failed`. |
| T4532 | Sygnał `slow` (kopia próby czytana za wolno): bez werdyktu, `trialLaunched` czyszczone – aplikacja zamknięta na „Spróbuj ponownie” nie robi z próby podejrzanej. |
| T4533 | Spóźnione `failed` strony przeładowywanej przez `failNow` dostaje `reloading: true` – strona i tak znika, bez ekranu porażki i licznika D890 (zawężone przez T4541). |
| T4534 | Werdykt („Wersja X nie uruchomiła się…”, `failedText`) ma własny wiersz `phone-web-failed`, dopóki część natywna podaje `failed` – sprawdzenie nowej wersji go nie zasłania. |
| T4535 | Podejrzana ma własny stan `suspect` w `decide` i własny tekst – nie „włączy się przy następnym uruchomieniu”, bo `launch` jej nie wczyta (tekst zastąpiony przez D905). |
| T4536 | `flush` zapisuje raz, bez przerwy (trzy próby tylko w `persist`) – krok trzyma kolejkę najwyżej 60 ms. |
| T4537 | Skrypt kluczy: przywracanie stałej przy wyjściu, wyjątku i sygnałach – zastąpione przez T4547. |
| T4538 | `startWebUpdate` zwraca obietnicę (`started` wysłany i pierwsze sprawdzenie za nim) – testy czekają na nią, nie na czas. |
| T4539 | `slow` liczone w `excused` raz na uruchomienie (tylko gdy `trialLaunched` jeszcze jest) – kolejne „Spróbuj ponownie” w tej samej sesji nie wyczerpują limitu. |
| T4540 | Trzecie wolne uruchomienie nigdy nie daje `bad` w trakcie działania strony: `trialLaunched` zostaje, następne uruchomienie rezygnuje z próby (podejrzana), a udany retry w tej sesji ją zachowuje. |
| T4541 | `reloadedFrom`: `reloading: true` tylko dla strony, z której `failNow` przeładował; inna niezgodna strona albo bez strony – `false` i jej ekran porażki, bo przeładowanie nie nadejdzie (nigdy wieczne „Uruchamianie…”). |
| T4542 | Skrypt kluczy: obsługa `SIGBREAK` przy przywracaniu – zastąpione przez T4547. |
| T4543 | Skrypt kluczy: sygnały zapamiętane, `gh` przez asynchroniczny `spawn` – zastąpione przez T4547. |
| T4544 | Skrypt kluczy: błędy przywracania (oba błędy, nasłuch zawsze zdjęty) – zastąpione przez T4547. |
| T4545 | Skrypt kluczy: nieznany stan sekretu po `gh` zakończonym sygnałem, stała zostaje – zastąpione przez T4547. |
| T4546 | `webBootSlow` bez czekania w `main.tsx` – ekran „Spróbuj ponownie” od razu, bez czekania na odpowiedź części natywnej. |
| T4547 | Skrypt kluczy: `--gh-secret` tylko z `--private-out`, kolejność plik → stała Swift → `gh secret set`, bez przywracania i obsługi sygnałów – para zawsze jest w pliku, więc przerwany przebieg niczego nie gubi; zastępuje T4530, T4537, T4542–T4545. |
