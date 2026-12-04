# Rejestr decyzji technicznych

T = decyzje techniczne: tu T4900 i nowsze, T1–T399 – `docs/decyzje-techniczne-T1-T399.md` (T535), T400–T499 –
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
