# Raport ciągu autonomicznego – paczki C, E, D, F, G, H (D974)

Ciąg: paczki C → E → D → F → G → H przeglądu intuicyjności (D955, `docs/plan.md`), jednym ciągiem, bez pytań (D974).
Zrzuty ekranu: `docs/raport-autonomiczny/*.png` (dane z testów, bez danych użytkownika). Na GitHubie obrazki widać przy podglądzie pliku.

## Stan w skrócie
| Paczka | Wersja | Stan | PR | Odbiór |
|---|---|---|---|---|
| C. „Cofnij” i dymki | 1.56.0 | przegląd kodu (3 rundy + 4. na poprawkach) | – | – |
| E. Telefon: miejsce | 1.57.0 | w pracy (od 5.12 22:15, równolegle z przeglądem C) | – | – |
| D. Pasek pulpitu i „Do Skrzynki” | 1.58.0 | czeka | – | – |
| F. Telefon: reszta miejsca | 1.59.0 | czeka | – | – |
| G. Słowa i objaśnienia | 1.60.0 | czeka | – | – |
| H. Dostępność i wąskie okno | 1.61.0 | czeka | – | – |

## Decyzje przyjęte bez pytania (do przejrzenia)
Każda: numer D, pytanie, warianty, co wybrałem i dlaczego, jak to cofnąć; przy wyglądzie – zrzut „przed → po”.

### Paczka C
**D975 – jedna reguła „Cofnij”.** Pytanie: co pokazać po przeniesieniu bloku, zmianie długości krawędzią i szybkim wpisie (dziś: linia nad osią, nic, dymek bez „Cofnij”) i jak długo.
Warianty: (a) dymek „co się stało · Cofnij” po każdej zmianie jednym ruchem, czas jak przy usunięciu – komputer 10 s, telefon 20 s;
(b) to samo, ale komputer 5 s (propozycja z raportu przeglądu); (c) bez zmian.
Wybrałem **(a)**: jedno zachowanie dla wszystkich zmian, a 10 s to czas, który już znasz z usuwania – krótszy czas zmieniałby też usuwanie.
Przeniesienie, które kładzie blok na inne, zostaje linią nad osią z „Rozsuń” (ma więcej przycisków niż dymek); rozsunięcia i zmiany grupowe – linie jak dotąd.
Cofnięcie: nowa decyzja – np. „komputer 5 s” to jedna stała w kodzie.

**D976 – jeden dymek „Cofnij” naraz.** Pytanie: co z dymkami, gdy zmiany idą jedna po drugiej (dziś na telefonie dwa dymki po 20 s zasłaniają ok. 130 px).
Warianty: (a) nowy dymek z „Cofnij” zastępuje stary na obu urządzeniach, na telefonie także zwykły dymek, przesunięcie palcem w bok zamyka; (b) tylko telefon; (c) bez zmian.
Wybrałem **(a)**: raport proponował „jeden dymek naraz” jako część jednej reguły „Cofnij”; starsza zmiana dalej jest do cofnięcia (Ctrl+Z, „⋯ → Cofnij ostatnią zmianę”).
Czerwony błąd, który czeka na „×”, zostaje. Cofnięcie: nowa decyzja – ograniczenie do telefonu to jeden warunek.

Przed (zrzuty z przeglądu intuicyjności): ![Dwa dymki na telefonie](../przeglad-intuicyjnosci/img/tel-dymki.png)
![Komputer: przeciągnięcie bez potwierdzenia](../przeglad-intuicyjnosci/img/pc-przeciaganie.png)

Po (telefon, dwa usunięcia pod rząd – jeden dymek): ![Jeden dymek „Usunięty: Spacer · Cofnij”](raport-autonomiczny/C-tel-jeden-dymek-po.png)

Po (komputer): ![Przeniesiono „Ogród na balkonie” na 16:30 · Cofnij](raport-autonomiczny/C-pc-przeniesienie-po.png)

**D981 – pole, które znika razem z błędem.** Pytanie (wyszło w przeglądzie kodu): po zdjęciu czerwonego dymka z D959 okienko zamknięte kliknięciem obok, gdy pole „Koniec” ma złą wartość, zapisywało stare godziny i nic nie mówiło dlaczego.
Warianty: (a) w tym jednym przypadku jeden czerwony dymek z powodem, znika sam po 6 s; (b) okienko nie zamyka się, dopóki pole jest błędne; (c) cisza.
Wybrałem **(a)**: (b) blokowałoby zamknięcie (D72), (c) gubi informację. Dotyczy tylko okienka nowego bloku w „Tygodniu” i panelu/szkicu bloku w „Dziś”, i tylko odmowy w tym samym ruchu, który zamyka (powód, który już stał pod polem, nie wraca dymkiem); „Anuluj”, „Odrzuć”, Esc, „po bloku” – bez dymka. Pierwsze, szersze podejście (pamiętanie odmów do zniknięcia pola) w przeglądzie kodu dawało nieaktualne komunikaty, więc zostało uproszczone.
Cofnięcie: nowa decyzja – wyłączenie to jeden przełącznik pola.

D959 (błąd pola tylko pod polem) to decyzja użytkownika z 5.12 – nie wymagała rozstrzygnięcia. Przed: ![Trzy dymki błędu](../przeglad-intuicyjnosci/img/pc-bledy.png)
Po: komunikat „Nie ma takiej godziny.” tylko pod polem „Początek”, bez czerwonego dymka w rogu (dymek w rogu na zrzucie to „Cofnij” po pominięciu pytań porannych):
![Błąd pola pod polem](raport-autonomiczny/C-pc-blad-pola-po.png)

## Przebieg paczek
### C – 1.56.0
- 5.12 21:05 – start; wykonawca `wykonawca-sonnet` w osobnym drzewie. Przegląd kodu (high): 4 rundy (4. tylko na poprawkach, bo 3. znalazła poważny błąd).
  Najważniejsze znaleziska: dymek „Cofnij” zdejmował świeże ostrzeżenie z tej samej zmiany (teraz ostrzeżenie zostaje 1 s); odmowa pola przy zamknięciu
  okienka przepadała bez słowa (→ D981); „Cofnij” szybkiego wpisu na telefonie mówił „Cofnięto”, gdy nic nie cofnął; pierwsza wersja D981 pokazywała stare powody – uproszczona.
- Testy lokalne: jednostkowe zielone (poza znanym błędem piaskownicy), E2E komputera 203/203, E2E telefonu 148 zielonych (2 znane błędy piaskownicy: ikona 404).
- Sprawdzone przy zrzutach: przeniesienie bloku na dziś, gdy prognoza stawia na tym miejscu niezaczęty miniony blok, daje linię nad osią „Nakłada się na 1 blok · Cofnij” (D708), a nie dymek – zgodnie z D975.

## Uwagi na później i ryzyka
- **C:** zmiana długości trwającego bloku krawędzią nadal bez dymka „Cofnij” (ma własną linię paska); w „Szablonach” przeniesienie i krawędź bez dymka (mają linię `template-pushed` tylko przy rozsunięciu); okno szybkiego wpisu na komputerze bez „Cofnij” (paczka D dodaje tylko potwierdzenie „✓ W Skrzynce”).
- **E, „Sprawy” w gęstości „Gęsta”:** pole dotyku nazwy sprawy ma ok. 27 px (mniej niż 44 px z wytycznych), bo wiersz ma ok. 70 px, żeby mieściło się 7 spraw, a nazwa nie może zachodzić na „Zaplanuj”. Sprawę rozwija też szara linia pod nazwą. W „Zwykłej” wiersz jest wyższy. Gdyby to przeszkadzało: wiersz ok. 80 px (mieści się 6 spraw).
