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
