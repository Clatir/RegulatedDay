# Odbiór na Windows – odebrane punkty

Pełne opisy odebranych punktów, przeniesione z `docs/odbior.md` (T536, od 8.11.2026) pod nagłówkiem swojego etapu;
numery bez zmian. Regresję odebranego punktu zgłaszasz jego numerem.

### E0 – próba ikony, panelu i paska pulpitu

#### E0.1 Nic nie wychodzi nad TradingView i platformę (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** pracuj z TradingView (potem platformą brokera) na pierwszym planie.
- **Oczekiwany efekt:** pasek pulpitu i panel ikony nigdy same nie pokazują się nad tymi oknami (wyjątek: włączone
  „Zawsze na wierzchu”, E4b.9).
- **Nie przechodzi, gdy:**
  - pasek pulpitu sam wyskakuje nad TradingView (np. przy zmianie bloku);
  - panel ikony albo okno główne otwiera się samo nad platformą.

#### E0.2 Ikona przy zegarze czytelna w 16 px (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** Próba → Kolor, Ostrzeżenie 15 / 5 / 0 min, kropka, kropla; najedź kursorem na ikonę.
- **Oczekiwany efekt:** kolory, kropka i kropla dają się odróżnić w rozmiarze ikony; podpowiedź pokazuje tekst stanu.
- **Nie przechodzi, gdy:**
  - dwa różne stany wyglądają tak samo;
  - kropki albo kropli nie widać;
  - podpowiedź jest pusta.

#### E0.3 Panel przy ikonie (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** kliknij ikonę przy zegarze; przenieś ikonę pod strzałkę ukrytych ikon i kliknij ją tam.
- **Oczekiwany efekt:** panel otwiera się przy ikonie, a dla ikony pod strzałką – przy kursorze.
- **Nie przechodzi, gdy:**
  - panel otwiera się daleko od ikony albo częściowo poza ekranem;
  - kliknięcie ikony nie otwiera panelu.

#### E0.4 Panel znika i nie znika (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** otwórz panel i kolejno: kliknij gdzie indziej, Esc, kliknij ikonę jeszcze raz, odsuń kursor na
  60 s; kliknij pasek zadań, strzałkę ukrytych ikon, okno powiadomień.
- **Oczekiwany efekt:** panel znika w pierwszych czterech przypadkach i nie znika w trzech ostatnich.
- **Nie przechodzi, gdy:**
  - panel zostaje po Esc albo po kliknięciu gdzie indziej;
  - panel znika po kliknięciu strzałki ukrytych ikon albo paska zadań;
  - panel znika wcześniej niż po 60 s z kursorem poza nim.

#### E0.5 Pasek pulpitu pod oknami i bez fokusu (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** kliknij pasek pulpitu przy aktywnym TradingView; pokręć kółkiem myszy nad paskiem.
- **Oczekiwany efekt:** pasek leży pod oknami; kliknięcie go nie aktywuje (TradingView zostaje aktywny), kółko działa.
- **Nie przechodzi, gdy:**
  - kliknięcie paska zabiera fokus z TradingView;
  - pasek przykrywa okna;
  - kółko myszy nad paskiem nic nie robi.

#### E0.6 Pasek wraca pod okna (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** start aplikacji, „Widget ukryty” wł./wył., uśpienie i wybudzenie, zamknięcie w Menedżerze zadań
  i ponowny start; Alt+Tab.
- **Oczekiwany efekt:** za każdym razem pasek wraca pod okna, kolejność okien się nie zmienia, paska nie ma w Alt+Tab.
- **Nie przechodzi, gdy:**
  - po wybudzeniu albo starcie pasek leży nad oknami;
  - pasek nie wraca po „Widget ukryty” wył.;
  - pasek jest w Alt+Tab albo zmienia, które okno jest na wierzchu.

#### E0.7 Kliknięcie powiadomienia otwiera panel (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** Próba → „Powiadomienie za 10 s”, przejdź do TradingView, kliknij powiadomienie. Powtórz
  z Centrum powiadomień po restarcie aplikacji.
- **Oczekiwany efekt:** kliknięcie otwiera panel ikony na „linii próby”, także gdy Windows nie odda mu fokusu.
- **Nie przechodzi, gdy:**
  - kliknięcie nic nie robi albo otwiera okno główne zamiast panelu;
  - z Centrum powiadomień po restarcie kliknięcie nie działa.

#### E0.8 „Nie przeszkadzać” i lista priorytetowa (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** powiadomienie próby przy włączonym „Nie przeszkadzać” i nad pełnym ekranem; potem po dodaniu
  Regulated Day do listy priorytetowej.
- **Oczekiwany efekt:** bez listy powiadomienia są wstrzymane, po dodaniu do listy przechodzą.
- **Nie przechodzi, gdy:**
  - powiadomienie przebija „Nie przeszkadzać” bez listy priorytetowej;
  - po dodaniu do listy nadal nie przychodzi.

#### E0.9 Drugi monitor i skalowanie (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** Próba → „Następny ekran”; zmień skalowanie Windows 100 → 150 %; odłącz monitor z paskiem.
- **Oczekiwany efekt:** pasek przechodzi na następny ekran, po zmianie skali jest ostry i cały, po odłączeniu monitora
  wraca na widoczny ekran.
- **Nie przechodzi, gdy:**
  - po odłączeniu monitora pasek zostaje na niewidocznym ekranie;
  - po zmianie skali pasek jest rozmyty albo ucięty.

#### E0.10 Win+D i pulpity wirtualne (obserwacja) (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** Win+D; Win+Ctrl+D i powrót do pierwszego pulpitu.
- **Oczekiwany efekt:** zapisany wynik – czy po Win+D pasek widać i gdzie jest na innym pulpicie wirtualnym.
- **Nie przechodzi, gdy:**
  - po powrocie z Win+D albo z innego pulpitu pasek zniknął na stałe.

#### E0.11 Ikona wraca (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** Win+L i uśpienie; restart Eksploratora (Menedżer zadań → Eksplorator Windows → Uruchom ponownie).
- **Oczekiwany efekt:** ikona przy zegarze wraca sama.
- **Nie przechodzi, gdy:**
  - ikona znika do ponownego uruchomienia aplikacji.

#### E0.12 Laptop – pokrywa i bateria (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** zamknij i otwórz pokrywę; popracuj na baterii.
- **Oczekiwany efekt:** po otwarciu pokrywy aplikacja działa, ikona jest, pasek leży pod oknami; na baterii bez zmian.
- **Nie przechodzi, gdy:**
  - po otwarciu pokrywy aplikacja nie reaguje;
  - pasek leży nad oknami albo zniknął.

#### E0.13 Zwarty pasek w panelu – skale i długie teksty (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** Ustawienia → Skala 90–150 %; Próba → Tryb ciszy + Najdłuższe teksty, rozwinięte „Przedłuż”
  i „◆ warianty”.
- **Oczekiwany efekt:** wszystko mieści się w panelu i na pasku pulpitu.
- **Nie przechodzi, gdy:**
  - przyciski wychodzą poza panel albo na siebie nachodzą;
  - tekst jest ucięty w połowie słowa bez wielokropka.

#### E0.14 Pełny ekran i stan powiadomień (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** otwórz na pełnym ekranie Ustawienia Windows, Zdjęcia i wideo ze Sklepu; patrz w dziennik próby.
- **Oczekiwany efekt:** dziennik pokazuje „pełny ekran” i stan powiadomień zgodny z Windows.
- **Nie przechodzi, gdy:**
  - wideo na pełnym ekranie nie daje w dzienniku „pełny ekran”.

#### E0.16 Pokaz slajdów tapety (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** włącz pokaz slajdów tapety i poczekaj na kilka zmian.
- **Oczekiwany efekt:** pasek dalej leży pod oknami.
- **Nie przechodzi, gdy:**
  - przy zmianie tapety pasek wychodzi nad okna albo znika.

#### E0.17 Aktualizacja do 0.1.1 (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** Ustawienia → „Zainstaluj teraz” przy TradingView na wierzchu.
- **Oczekiwany efekt:** okno „Regulated Day – aktualizacja” pokazuje się bez zabierania fokusu, kliknięcie TradingView
  je zasłania, jego przycisk na pasku zadań je podnosi; potem 0.1.1 startuje sama i pokazuje „Co nowego”.
- **Nie przechodzi, gdy:**
  - okno aktualizacji zabiera fokus z TradingView;
  - po instalacji aplikacja nie startuje sama albo nie ma „Co nowego”.

#### E0.18 Przerwana instalacja (0.1.0)
- [x] Odebrane 26.10.2026
- **Jak sprawdzić:** „Zainstaluj teraz” i od razu wyloguj się; zaloguj się ponownie.
- **Oczekiwany efekt:** po zalogowaniu strażnik kończy instalację i uruchamia nową wersję.
- **Nie przechodzi, gdy:**
  - po zalogowaniu jest stara wersja albo baner „nie udała się”;
  - aplikacja nie uruchamia się wcale.

### E3 – kreator, plan, kalendarz, dane

#### E3.2 Kreator – folder i kroki (0.2.0)
- [x] Odebrane 27.10.2026
- **Oczekiwany efekt:** proponowany folder to `OneDrive\RegulatedDay`; podgląd dnia zmienia się z każdą wartością;
  przyciski ustawień systemu otwierają właściwe strony Windows; po „Zakończ” w folderze są `rd.json`, `templates\`
  i `days\`; przy „Zawsze przechowuj na tym urządzeniu” pełne zielone kółko.

#### E3.6 Prośby z kolejki (0.2.0)
- [x] Odebrane 27.10.2026
- **Oczekiwany efekt:** prośba jest na liście, a po „Dodaj do planu” w planie jest jeden blok próśb w pierwszej wolnej
  przerwie.

#### E3.8 Historia rekordu (0.2.0)
- [x] Odebrane 27.10.2026
- **Oczekiwany efekt:** po przywróceniu w „Historia” wraca poprzednia nota prośby.

#### E3.11 Autostart wyłączony w Windows (0.2.0)
- [x] Odebrane 27.10.2026
- **Oczekiwany efekt:** po dwóch restartach autostart nadal wyłączony, aplikacja nie uruchamia się sama.

#### E3.1 Kreator po pierwszej aktualizacji (jednorazowe) (0.2.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** nie dotyczy – jednorazowe, już za Tobą.
- **Jak sprawdzić:** pierwsze uruchomienie po aktualizacji z 0.1.1 albo po instalatorze 0.2.0.
- **Oczekiwany efekt:** okno główne pokazuje kreator („Ten komputer nie ma jeszcze folderu danych”).
- **Nie przechodzi, gdy:**
  - okno pokazuje pusty plan zamiast kreatora;
  - aplikacja sama zakłada folder danych bez pytania.

#### E3.3 Plan poranny i „+ Blok” po granicy (0.2.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/screens.spec.ts` (plan poranny, „Plan zatwierdzony”, wymiana, „Dodaj bez wymiany”). Ty: rzut oka.
- **Jak sprawdzić:** „Dziś”: check-in albo „Pomiń”, „Zatwierdź plan”. Potem „+ Blok” z blokiem po granicy.
- **Oczekiwany efekt:** po zatwierdzeniu „Plan zatwierdzony” i granica na osi. „+ Blok” po granicy otwiera okno wymiany
  z kosztem; „Dodaj bez wymiany” stawia blok na osi. Gdy żaden blok pracy nie może ustąpić miejsca, okno pokazuje tylko
  koszt i „Dodaj”.
- **Nie przechodzi, gdy:**
  - po zatwierdzeniu nie ma granicy na osi;
  - blok po granicy dodaje się bez okna wymiany i bez kosztu;
  - „Dodaj bez wymiany” albo „Dodaj” (gdy nic nie może ustąpić) nie dodaje bloku.

#### E3.4 Pobudka dnia (0.2.0, zmiana w 1.0.4)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** odmowa 13:00 – `screens.spec.ts`; przesunięcie bloków – `tests/unit/engine/e3-plan.test.ts` („pobudka dnia o 07:30…”), `tests/fs/window-edits.test.ts` (bloki ręczne, D334). Ty: rzut oka.
- **Jak sprawdzić:** dodaj ręcznie blok elastyczny przed pierwszym blokiem stałym. W nagłówku „Dziś” wpisz pobudkę
  13:00, potem 7:30; kliknij „Cofnij” w toaście i wpisz 7:30 jeszcze raz; dodaj potem kolejny blok.
- **Oczekiwany efekt:** 13:00 – odmowa „Dozwolone: 04:00–12:00” (także pod polem) i stara wartość zostaje. 7:30 –
  zapisane, a bloki elastyczne przed pierwszym blokiem stałym – także dodane ręcznie (D334) – przesuwają się o różnicę,
  raz, z toastem „Pobudka 07:30: przesunięto N bloków · Cofnij”; „Cofnij” oddaje pobudkę i bloki. Bloki stałe i zaczęte
  zostają; blok dodany po zmianie stoi tam, gdzie go dałeś.
- **Nie przechodzi, gdy:**
  - 13:00 zapisuje się;
  - po 7:30 bloki elastyczne (także ręczne) się nie przesuwają albo przesuwają się też bloki stałe lub zaczęte;
  - „Cofnij” nie przywraca pobudki albo bloków.

#### E3.5 Kalendarz – zjazd (0.2.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** zaznaczanie z Ctrl i typ – `screens.spec.ts`; pytanie o analizę – `e3-plan.test.ts` („sobota zjazdem…”). Ty: rzut oka.
- **Jak sprawdzić:** w kalendarzu zaznacz sobotę z Ctrl i oznacz „zjazd”.
- **Oczekiwany efekt:** pytanie o przeniesienie analizy tygodniowej na piątek; dni mają kolory swoich typów.
- **Nie przechodzi, gdy:**
  - zjazd nie zapisuje się na zaznaczonej dacie;
  - nie ma pytania o analizę tygodniową;
  - dni w kalendarzu nie mają kolorów typów.

#### E3.7 Ustawienia – budżet od jutra (0.2.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** odmowa 17h i zapis 7h – `screens.spec.ts`. Ty: rzut oka, że dzisiejszy plan się nie zmienił.
- **Jak sprawdzić:** budżet dnia zwykłego 17h, potem 7h.
- **Oczekiwany efekt:** 17h – odmowa z dozwolonym zakresem. 7h – zapisane „od jutra”: dzisiejszy plan bez zmian,
  jutrzejszy z 7 h.
- **Nie przechodzi, gdy:**
  - 17h zapisuje się;
  - 7h zmienia już dzisiejszy dzień.

#### E3.13 Przeciąganie bloków na osi (0.10.0, zmiana w 1.0.3)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** które bloki da się przeciągać i krok 5 min – `tests/web/day-axis.test.ts`; przeciągnięcie o
  godzinę i klik po nim – E2E (`screens.spec.ts`). Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” chwyć lewym przyciskiem blok z własną godziną, który jeszcze się nie zaczął, i przesuń
  go w górę albo w dół; puść. Potem krótko kliknij blok. To samo w Szablonach. Spróbuj też chwycić blok zaczęty
  i blok sesji.
- **Oczekiwany efekt:** blok jedzie za myszą, godziny w bloku zmieniają się co 5 min (pełne 5 min: 10:15, 10:20…); po
  puszczeniu zostaje w nowym miejscu bez cofania się (plan dnia albo szablon zapisany). Krótkie kliknięcie otwiera
  edycję jak dotąd. Bloku zaczętego, minionego, z minionego dnia, sesji, drugiej zmiany (jest sesją, D192), wykładu
  i bloku „po innym bloku” nie da się przeciągnąć (kursor nie zmienia się w rączkę). Uwaga: blok elastyczny przeciągnięty przed koniec bloku, który właśnie
  trwa, prognoza i tak stawia po nim – to nie błąd.
- **Nie przechodzi, gdy:**
  - blok wraca na stare miejsce po puszczeniu albo ląduje o inną liczbę minut niż pokazana;
  - przeciągnięcie otwiera edycję bloku albo krótkie kliknięcie jej nie otwiera;
  - da się przeciągnąć blok zaczęty albo sesję.

#### E3.14 Ustawienia i Próba w menu bocznym (0.10.1)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Od 0.20.0:** Próby nie ma (D286, D327) – sprawdzasz tylko Ustawienia zaraz pod Historią.
- **Automatycznie:** kolejność przycisków i brak przerwy między nimi – E2E (`smoke.spec.ts`, „start: okno główne…”).
  Ty: rzut oka.
- **Jak sprawdzić:** otwórz okno główne i spójrz na menu po lewej. Kliknij „Ustawienia”, potem „Próba”; naciśnij
  Ctrl+, w innym ekranie.
- **Oczekiwany efekt:** menu to jedna lista: Dziś, Kalendarz, Prośby, Szablony, Rutyny, Pokój, Historia, Ustawienia,
  Próba – „Ustawienia” zaraz pod „Historią”, „Próba” zaraz pod „Ustawieniami”, pod nimi puste tło menu (bez kreski
  i przycisków na samym dole). Przy „Ustawieniach” podpis „Ctrl ,”, przy „Próbie” bez skrótu. Oba przyciski otwierają
  swoje ekrany, Ctrl+, otwiera Ustawienia.
- **Nie przechodzi, gdy:**
  - „Ustawienia” albo „Próba” zostały na dole menu albo są w innej kolejności;
  - między „Historią” a „Ustawieniami” jest przerwa albo kreska;
  - Ctrl+, nie otwiera Ustawień albo Ctrl+1…7 otwiera inny ekran niż dotąd.
### E4a – timer i działania automatyczne

#### E4a.12 Laptop – nowoczesny tryb wstrzymania (0.3.0)
- [x] Odebrane 27.10.2026
- **Tylko Ty:** warunki nocy (blokada, zasilanie) sprawdza `night-install.test.ts`; pokrywę i tryb wstrzymania laptopa – tylko Ty.
- **Jak sprawdzić:** w nocy, na zasilaniu z sieci, gdy czeka aktualizacja, naciśnij Win+L. W trakcie instalacji zamknij
  pokrywę, po chwili ją otwórz.
- **Oczekiwany efekt:** instalacja zaczyna się od razu po Win+L (okno „Instaluję…” pod innymi oknami). Po zamknięciu
  i otwarciu pokrywy kończy się poprawnie.
- **Nie przechodzi, gdy:**
  - po Win+L nic się nie dzieje do rana;
  - po otwarciu pokrywy jest baner „Aktualizacja … nie udała się”;
  - po instalacji aplikacja się nie uruchamia.

#### E4a.1 Start bloku elastycznego (0.3.0, zmiana w 1.0.2)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/screens.spec.ts` („timer E4a/E4b: Start, Pauza, Wznów i Dalej…, blok na osi tam, gdzie biegł”),
  `tests/unit/engine/widget-view.test.ts` („odliczanie od faktycznej chwili startu”). Ty: rzut oka.
- **Jak sprawdzić:** „Dziś” z blokiem elastycznym zaplanowanym na teraz. W pasku u góry kliknij „Start: …”.
- **Oczekiwany efekt:** przed kliknięciem pasek pokazuje „Bez bloku” i „Start: <nazwa bloku>”. Po kliknięciu – nazwa
  bloku i odliczanie od jego długości niezależnie od sekundy kliknięcia (15 min → 15:00), a blok na osi dnia przesuwa
  się na teraz (od pełnej minuty, np. 10:47 – to nie błąd). Przy 5 min i 0:00 zmienia się kolor (puls i dźwięk, jeśli
  włączone), a „Dalej?” przychodzi dopiero, gdy odliczanie dojdzie do 0:00.
- **Nie przechodzi, gdy:**
  - brak „Start” przy bloku, który jest w planie;
  - odliczanie startuje od innej długości niż długość bloku (np. 15:28);
  - „Dalej?” albo zmiana koloru wyraźnie (o ponad 2 s) przed tym, jak odliczanie do tego dojdzie;
  - blok na osi zostaje na planowanej godzinie albo pojawia się dwa razy.

#### E4a.2 Pauza, Wznów, Dalej (0.3.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/timer.test.ts` („Start, Pauza, Wznów i Dalej”), `screens.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** przy biegnącym bloku Pauza, odczekaj kilka minut, „Wznów: …”, potem Dalej.
- **Oczekiwany efekt:** w pauzie odliczanie stoi. Po wznowieniu planowany koniec jest przesunięty o czas pauzy. Dalej
  kończy blok i pokazuje następny blok elastyczny z planu, a gdy go nie ma – „Bez bloku”.
- **Nie przechodzi, gdy:**
  - odliczanie biegnie w pauzie;
  - po wznowieniu planowany koniec się nie przesunął (pauza zjadła czas bloku);
  - Dalej przeskakuje następny blok albo zaczyna blok stały.

#### E4a.3 Koszt startu po granicy (0.3.0, zmiana w 1.0.4)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `timer.test.ts` („Start bloku pracy za granicą bez potwierdzenia…”), `tests/fs/widget.test.ts` („koszt pierwszego kliknięcia czeka 10 s…”). Ty: rzut oka.
- **Jak sprawdzić:** zatwierdź plan. Kliknij „Start” przy bloku, którego koniec wychodzi za granicę. Raz kliknij drugi
  raz w ciągu 10 s, raz nie klikaj.
- **Oczekiwany efekt:** pierwsze kliknięcie pokazuje koszt („przedłużenie · −N min puli”) i „Potwierdź”. Ten sam tekst
  („Start: przedłużenie · −N min puli”, przy pustej puli „pora snu +N min”) pokazuje „Start” w panelu bloku w „Dziś”
  (D339). Blok zaczyna się dopiero po drugim kliknięciu w ciągu 10 s. Bez drugiego kliknięcia po 10 s nic się nie zaczyna, a przycisk wraca.
- **Nie przechodzi, gdy:**
  - blok zaczyna się po pierwszym kliknięciu;
  - koszt się nie pokazuje albo pokazuje się przy bloku, który mieści się w granicy;
  - drugie kliknięcie po ponad 10 s nadal zaczyna blok.

#### E4a.4 Blok stały w czasie bloku elastycznego (0.3.0, zmiana w 1.0.3)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `timer.test.ts` („blok stały zaczyna się sam o czasie z planu…”), `tests/fs/timer.test.ts` („…„Cofnij” to
  cofa”), `widget-view.test.ts` (grupa „Zrobione automatycznie”, D350). Ty: rzut oka.
- **Jak sprawdzić:** zostaw biegnący blok elastyczny do startu bloku stałego (np. zajęć zdalnych). Po końcu bloku
  stałego nie reaguj przez 10 min.
- **Oczekiwany efekt:** o czasie z planu blok stały zaczyna się sam, a elastyczny pauzuje. W „⋯” pod „Zrobione
  automatycznie:” (bez liczby) jest wiersz „bloki stałe według planu: N ▸” – po kliknięciu rozwija listę, w której start
  bloku stałego ma „Cofnij” – i osobny wiersz pauzy bloku elastycznego z „Cofnij” (D350). Póki blok stały biegnie, „Cofnij”
  pauzy albo startu cofa oba (elastyczny biegnie dalej, stały niezaczęty); po jego końcu te dwa wiersze są już tylko
  informacją. 10 min po końcu bloku stałego
  bez reakcji blok kończy się o czasie z planu.
- **Nie przechodzi, gdy:**
  - blok stały nie zaczyna się sam;
  - oba bloki odliczają naraz na pierwszym planie;
  - na liście brakuje działań albo „Cofnij” nic nie zmienia;
  - blok stały biegnie dalej po 10 min bez reakcji albo kończy się o innej godzinie niż z planu.

#### E4a.10 Blok przerwany zamknięciem aplikacji (0.3.0, zmiana w 1.0.2)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `timer.test.ts` („zamknięcie aplikacji przy biegnącym bloku…”), `tests/fs/widget.test.ts` („blok
  przerwany zamknięciem aplikacji: zaraz po starcie…”). Ty: rzut oka.
- **Jak sprawdzić:** przy biegnącym bloku zasobnik → „Zakończ”. Po kilku minutach uruchom aplikację.
- **Oczekiwany efekt:** od razu po starcie (bez czekania ok. 3 min) w pasku „przerwany zamknięciem aplikacji o …:
  Skończył się przy wyłączeniu · Trwał do teraz · Skończył się o …”, z godziną zamknięcia, a blok w pasku już nie
  odlicza. W „Dziś” na osi blok może do ok. 3 min wyglądać na biegnący – to nie błąd.
- **Nie przechodzi, gdy:**
  - blok liczy się, jakby biegł przez cały czas zamknięcia, bez pytania;
  - po starcie pasek przez chwilę liczy blok dalej albo linia pojawia się dopiero po kilku minutach;
  - godzina w pytaniu nie zgadza się z chwilą zamknięcia;
  - wybrana odpowiedź nic nie zmienia w bloku.
### E4b – pasek, ikona, cisza

#### E4b.1 Ten sam pasek w trzech miejscach (0.4.0)
- [x] Odebrane 27.10.2026
- **Automatycznie:** kolor klasy i kroki 15 · 5 · 0 (`widget-view.test.ts`, `tests/unit/theme.test.ts`), ten sam pasek w oknie i panelu (`screens.spec.ts`), piksele ikony (`tests/unit/tray-icon.test.ts`). Ty: rzut oka na ikonę przy zegarze i pasek pulpitu – testy nie widzą Twojego paska zadań.
- **Jak sprawdzić:** w „Dziś” wystartuj blok pracy. Spójrz na pasek u góry okna głównego, kliknij ikonę przy zegarze
  (panel ikony) i spójrz na pasek pulpitu. Zostaw blok do 15, 5 i 0 min przed końcem.
- **Oczekiwany efekt:** we wszystkich trzech miejscach ta sama nazwa bloku, to samo odliczanie i przyciski Dalej ·
  Pauza · Przedłuż · Koniec pracy · Odcinam się. Ikona przy zegarze ma kolor klasy bloku: praca – lampka, życie i opieka –
  lawenda, wolne – morski. 15 min przed końcem bloku ikona robi się cieplejsza, przy 5 min i przy 0 min zmienia się
  o kolejny stopień.
- **Nie przechodzi, gdy:**
  - w jednym miejscu jest inny blok albo inne odliczanie (np. okno pokazuje 12 min, panel 14 min);
  - kliknięcie w jednym miejscu nie zmienia pozostałych (np. Pauza w panelu, a pasek pulpitu dalej odlicza);
  - ikona ma kolor innej klasy (np. lawendowa przy bloku pracy) albo nie zmienia się przy 15, 5 i 0 min;
  - pasek pulpitu leży nad innymi oknami, choć „Zawsze na wierzchu” jest wyłączone.

#### E4b.2 Kropka na ikonie (0.4.0)
- [x] Odebrane 27.10.2026
- **Automatycznie:** `widget-view.test.ts` („kropka tylko przy tym, co czeka na kliknięcie”), `tray-icon.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** doprowadź do trzech sytuacji: „Dalej?” (blok elastyczny po planowanym końcu, okno na wierzchu),
  sesja czekająca na „Zacznij · Odwołaj”, „Wznów · Zaparkuj” (np. „Odcinam się” → „Wracam”). Osobno otwórz „⋯” →
  „Zrobione automatycznie”, gdy coś aplikacja zrobiła sama (np. blok stały zaczął się o czasie).
- **Oczekiwany efekt:** kropka na ikonie świeci tylko w tych trzech sytuacjach i gaśnie po Twojej odpowiedzi. Działania
  z listy „zrobione automatycznie” kropki nie zapalają.
- **Nie przechodzi, gdy:**
  - kropka świeci przy zwykłym biegnącym bloku, bez żadnego pytania;
  - kropka nie gaśnie po „Dalej”, „Zacznij” albo „Wznów”;
  - kropka zapala się po działaniu automatycznym (np. po samoczynnym starcie bloku stałego);
  - przy „Dalej?” nie ma kropki.

#### E4b.3 „Odcinam się” (0.4.0)
- [x] Odebrane 27.10.2026
- **Automatycznie:** `widget-view.test.ts` („„Odcinam się”: widget ukryty, szara ikona…”). Ty: rzut oka.
- **Jak sprawdzić:** przy biegnącym bloku elastycznym kliknij w pasku „Odcinam się”. Kliknij ikonę, potem w panelu
  „Wracam”.
- **Oczekiwany efekt:** pasek pulpitu znika, ikona jest szara, w panelu „Odcinam się od HH:MM · Wracam” (godzina
  kliknięcia). Biegnący blok pauzuje – odliczanie stoi. Po „Wracam” pasek wraca, a przy tym bloku jest „Wznów ·
  Zaparkuj”.
- **Nie przechodzi, gdy:**
  - pasek pulpitu zostaje albo ikona ma kolor;
  - blok dalej odlicza w czasie „Odcinam się”;
  - po „Wracam” blok biegnie sam, bez „Wznów”, albo zniknął z planu;
  - w czasie „Odcinam się” przychodzi pytanie, powiadomienie albo dźwięk.

#### E4b.4 Sesja czekająca na „Zacznij” (0.4.0)
- [x] Odebrane 27.10.2026
- **Tylko Ty:** że powiadomienie wychodzi raz, sprawdza `tests/fs/widget.test.ts`; czy Windows je pokazuje i na którym komputerze – tylko na Twoim pulpicie.
- **Jak sprawdzić:** w dniu z sesją (np. NY o 14:00) nie klikaj „Zacznij”. Patrz na powiadomienia 5 min przed startem.
  Jeśli masz drugi komputer włączony, sprawdź też go.
- **Oczekiwany efekt:** 5 min przed sesją jedno powiadomienie Windows „Sesja tradingowa o HH:MM”, tylko na komputerze
  prowadzącym (tym, którego ostatnio używałeś). Od planowanego startu pasek jest zwarty i przygaszony, z „Zacznij ·
  Odwołaj”.
- **Nie przechodzi, gdy:**
  - powiadomienie przychodzi na obu komputerach albo dwa razy;
  - powiadomienia nie ma, choć przełącznik w Ustawieniach jest włączony;
  - sesja zaczyna się sama, bez „Zacznij”;
  - pasek w czasie czekania jest pełny i jasny.

#### E4b.5 „Mniej pytań” (0.4.0)
- [x] Odebrane 27.10.2026
- **Automatycznie:** `widget-view.test.ts` („„Włączyć mniej pytań?” … chowa się po 15 min”). Ty: rzut oka.
- **Jak sprawdzić:** „⋯” → „Mniej pytań”, potem „Jest lepiej”. Osobno: „Sygnały ▸” → „okulary” i nie odpowiadaj na
  propozycję.
- **Oczekiwany efekt:** po „Mniej pytań” pasek jest przygaszony, aż klikniesz „Jest lepiej”. Po sygnale „okulary” raz
  pojawia się „Włączyć mniej pytań?”, która bez odpowiedzi znika po 15 min.
- **Nie przechodzi, gdy:**
  - „Jest lepiej” nie kończy trybu albo tryb kończy się sam w ciągu dnia;
  - propozycja nie znika po 15 min albo wraca co chwilę;
  - propozycja sama włącza tryb, bez Twojego kliknięcia.

#### E4b.6 Woda (0.4.0)
- [x] Odebrane 27.10.2026
- **Automatycznie:** `widget-view.test.ts` („woda: 45 min po ostatnim „wypite””). Ty: rzut oka.
- **Jak sprawdzić:** kliknij kroplę w pasku („wypite”) i odczekaj 45 min.
- **Oczekiwany efekt:** 45 min po ostatnim „wypite” w pasku pojawia się kropla, a na ikonie znak kropli. Kliknięcie kropli
  ją chowa i liczy 45 min od nowa.
- **Nie przechodzi, gdy:**
  - kropla pojawia się wyraźnie wcześniej albo później niż po 45 min;
  - po kliknięciu kropla nie znika albo wraca od razu;
  - kropla pojawia się przy wyłączonym module wody.

#### E4b.7 Przerwa po 90 min pracy (0.4.0)
- [x] Odebrane 27.10.2026
- **Automatycznie:** `widget-view.test.ts` („propozycja przerwy po 90 min ciągłej pracy”). Ty: rzut oka.
- **Jak sprawdzić:** pracuj 90 min ciągiem (jeden albo kilka bloków pracy bez przerwy), potem kliknij „Przerwa”.
- **Oczekiwany efekt:** po 90 min linia „Przerwa? … · Przerwa · Kontynuuję” z kropką. „Przerwa” zaczyna 15 min
  regeneracji z odliczaniem w pasku.
- **Nie przechodzi, gdy:**
  - po 90 min ciągłej pracy nie ma propozycji;
  - propozycja przychodzi po krótszej pracy albo wraca co kilka minut po „Kontynuuję”;
  - „Przerwa” nie zaczyna regeneracji (np. kończy blok pracy bez nowego bloku).

#### E4b.8 Cisza nocna (0.4.0)
- [x] Odebrane 27.10.2026
- **Automatycznie:** `widget-view.test.ts` („cisza nocna: tylko godzina i biegnący blok…”). Ty: rzut oka.
- **Jak sprawdzić:** od Twojej pory snu (np. 22:00) spójrz na pasek – raz bez bloku, raz z biegnącym blokiem. Zacznij
  blok z „Dziś” → panel bloku → „Start”.
- **Oczekiwany efekt:** w pasku tylko godzina, a przy biegnącym bloku – ten blok z Dalej, Przedłuż i Koniec pracy.
  „Start” w panelu bloku zaczyna blok.
- **Nie przechodzi, gdy:**
  - po porze snu pasek dalej pokazuje wodę, propozycje przerwy albo pytania;
  - przy biegnącym bloku brakuje Dalej, Przedłuż albo Koniec pracy;
  - „Start” w panelu bloku nic nie robi.

#### E4b.9 „Zawsze na wierzchu” (0.4.0)
- [x] Odebrane 27.10.2026 (w 0.10.1, razem z „E4b.9 ponownie”) — wcześniej **nie przechodził (27.10.2026):** przy
  „pasek pulpitu” pasek widać nad filmem na pełnym ekranie w przeglądarce (YouTube, Netflix). Przyczyna: pomocnik
  sprawdzał pełny ekran tylko przy zmianie okna na pierwszym planie, a film przechodzi na pełny ekran w tym samym
  oknie – poprawka w 0.9.1.
- **Tylko Ty:** pasek pod oknami sprawdza CI (`tests/e2e/bar-windows.spec.ts`), ale nie TradingView, film na pełnym ekranie ani fokus przy Twoich programach.
- **Jak sprawdzić:** Ustawienia → „Zawsze na wierzchu” → „pasek pulpitu”. Zmaksymalizuj TradingView i kliknij pasek,
  pisząc coś w TradingView. Puść film na pełnym ekranie. Potem ustaw „pasek i panel” i otwórz panel ikony. Na koniec
  „wyłączone”.
- **Oczekiwany efekt:** przy „pasek pulpitu” pasek leży nad zmaksymalizowanym oknem, a kliknięcie paska nie zabiera
  fokusu (pisanie w TradingView trwa dalej). Nad filmem na pełnym ekranie pasek znika. Przy „pasek i panel” panel ikony
  zostaje na wierzchu, aż go zamkniesz. Przy „wyłączone” pasek jest pod oknami, jak wcześniej.
- **Nie przechodzi, gdy:**
  - przy „pasek pulpitu” pasek chowa się pod zmaksymalizowane okno;
  - kliknięcie paska zabiera fokus z TradingView;
  - pasek widać nad filmem na pełnym ekranie;
  - przy „wyłączone” pasek nadal leży nad oknami.

#### E4b.9 ponownie – film na pełnym ekranie w przeglądarce (0.9.1)
- [x] Odebrane 27.10.2026 (zgłoszone jako E4b.9)
- **Tylko Ty:** pełny ekran w tym samym oknie sprawdza CI na Windows z prawdziwym pomocnikiem
  (`tests/e2e/bar-windows.spec.ts`, okno Electron); YouTube, Netflix i Twoja przeglądarka – tylko Ty.
- **Jak sprawdzić:** po aktualizacji do 0.9.1 Ustawienia → „Zawsze na wierzchu” → „pasek pulpitu”. Puść film na
  YouTube w przeglądarce i włącz pełny ekran (przycisk w odtwarzaczu albo „f”), potem Esc. To samo w Netflixie. Z
  drugim monitorem: film na pełnym ekranie na monitorze paska i kliknięcie okna na drugim monitorze, potem film na
  pełnym ekranie na drugim monitorze. Na koniec reszta punktu E4b.9 (TradingView, „pasek i panel”, „wyłączone”).
- **Oczekiwany efekt:** najpóźniej sekundę po wejściu filmu na pełny ekran na monitorze paska pasek znika; po Esc
  wraca nad zmaksymalizowanym oknem przeglądarki. Kliknięcie okna na drugim monitorze nie pokazuje go nad filmem;
  film na pełnym ekranie na drugim monitorze go nie chowa. Panel ikony przy „pasek i panel” zostaje, jak dotąd.
  Pozostałe zachowania jak w E4b.9.
- **Nie przechodzi, gdy:**
  - pasek widać nad filmem na pełnym ekranie dłużej niż kilka sekund;
  - pasek nie wraca po wyjściu z pełnego ekranu;
  - pasek pojawia się nad filmem po kliknięciu okna na drugim monitorze albo znika przez film na drugim monitorze;
  - pasek miga albo chowa się nad zwykłym (niepełnoekranowym) oknem przeglądarki.

#### E4b.11 Zestaw kolorów (Twoja decyzja D298) (0.4.0)
- [x] Odebrane 27.10.2026, wybrany zestaw: cieplejsze (D314)
- **Tylko Ty:** to Twoja decyzja (D298).
- **Jak sprawdzić:** ekran „Próba” – w lewym menu na samym dole, tuż nad „Ustawienia” (bez skrótu Ctrl) → „Zestaw
  kolorów”: robocze, cieplejsze, chłodniejsze. Porównaj ikonę, pasek i panel.
- **Oczekiwany efekt:** wybór zmienia kolory od razu we wszystkich trzech miejscach. Napisz mi, który zestaw zostaje.
- **Nie przechodzi, gdy:**
  - przełączenie nie zmienia kolorów;
  - kolory zmieniają się tylko w jednym miejscu (np. w oknie tak, na ikonie nie).

#### E4b.13 Ustawienia → „Miejsce paska” (0.10.0)
- [x] Odebrane 27.10.2026
- **Tylko Ty:** kliknięcie miejsca na makiecie sprawdza E2E (`screens.spec.ts`); rysunek Twoich monitorów – tylko Ty.
- **Jak sprawdzić:** Ustawienia → sekcja „Pasek pulpitu” → „Miejsce paska”. Porównaj makietę z Ustawieniami Windows →
  System → Ekran. Kliknij kolejno środek górnej krawędzi, prawy dolny róg i (jeśli masz) róg drugiego monitora.
  Na koniec przeciągnij pasek za uchwyt w inne miejsce i wróć do Ustawień.
- **Oczekiwany efekt:** monitory w tym samym układzie i proporcjach co w Windows, główny podpisany „główny”. Każde
  kliknięcie od razu przestawia pasek w to miejsce i zaznacza je na makiecie; pasek w miejscu na dole zostaje nad
  paskiem zadań z małym odstępem także wtedy, gdy urośnie (pytanie w pasku). Po przeciągnięciu żadne miejsce nie jest
  zaznaczone, prostokąt paska stoi tam, gdzie pasek, a pod makietą jest „Własne miejsce”.
- **Nie przechodzi, gdy:**
  - makieta ma inny układ monitorów niż Windows;
  - kliknięcie miejsca nie przestawia paska albo stawia go gdzie indziej;
  - zaznaczone jest inne miejsce niż to, w którym stoi pasek.

#### E4b.14 „Zawsze na wierzchu” i okno główne (0.10.0)
- [x] Odebrane 27.10.2026
- **Tylko Ty:** CI na Windows klika w okno główne i inne okno (`bar-windows.spec.ts`); Twój układ okien – tylko Ty.
- **Jak sprawdzić:** Ustawienia → „Zawsze na wierzchu” → „pasek pulpitu”. Kliknij w okno główne Regulated Day, potem
  w inne okno (np. przeglądarkę), potem zminimalizuj okno główne.
- **Oczekiwany efekt:** gdy okno główne jest z przodu, paska pulpitu nie ma – „Ustawienia” w lewym dolnym rogu są
  odsłonięte. Po kliknięciu innego okna i po zminimalizowaniu głównego pasek wraca od razu. Bez „Zawsze na wierzchu”
  pasek leży pod oknami jak dotąd.
- **Nie przechodzi, gdy:**
  - pasek zasłania okno główne, gdy to jest z przodu;
  - pasek nie wraca po przejściu do innego okna;
  - pasek miga przy przełączaniu okien.

### TEL-2 – Dziś

#### TEL-2.3 Szybki wpis „+” (1.48.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/tel4.spec.ts` (arkusz „+”, zapis, dymek).
- **Jak sprawdzić:** dotknij „+” w dolnym menu, wpisz rzecz (z terminem i bez), zapisz; sprawdź ją w „Sprawy”
  (i po synchronizacji na komputerze, w „Do skrzynki”).
- **Oczekiwany efekt:** arkusz szybkiego wpisu otwiera się z dołu; po zapisie arkusz się zamyka, widać dymek, a wpis
  jest w „Sprawy”; zamknięcie arkusza bez zapisu nie zostawia wpisu.
- **Nie przechodzi, gdy:** wpis znika albo jest zdublowany; arkusz nie zamyka się po zapisie; dotknięcie powiadomienia
  zamyka arkusz z niezapisanym tekstem.

### TEL-3 – Sprawy, Tydzień, ustawienia

#### TEL-3.1 Sprawy (1.48.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/screens.spec.ts`, `tests/web/phone-screens.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** dolne menu → „Sprawy”; przełącz listy, odhacz sprawę, otwórz ją, zmień priorytet.
- **Oczekiwany efekt:** lista spraw jak na komputerze (te same sprawy, te same priorytety); odhaczenie i edycja
  zapisują się; ekran jest czytelny w pionie, bez ucinania tekstu.
- **Nie przechodzi, gdy:** brakuje spraw obecnych na komputerze; odhaczenie nie zapisuje się; ekran wymaga przewijania
  w bok, by zobaczyć kontrolki.

#### TEL-3.2 Tydzień (1.48.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/screens.spec.ts` („3 dni” pierwszy, nowy blok – arkusz z „Dodaj”).
- **Jak sprawdzić:** „Tydzień”; przełącz „3 dni” i tydzień; przewiń w bok; dodaj blok (arkusz z „Dodaj”); wejdź w dzień.
- **Oczekiwany efekt:** Tydzień zaczyna od widoku „3 dni”; tydzień przewija się własnym przewijaniem; nowy blok
  dodaje się przyciskiem „Dodaj” w arkuszu; dotknięcie dnia otwiera ten dzień w „Dziś”.
- **Nie przechodzi, gdy:** widok jest ucięty i nie da się go przewinąć; blok dodany w Tygodniu nie ma się na komputerze;
  „← Tydzień” nie wraca z dnia.

#### TEL-3.3 Ustawienia i linia „Na komputerze” (1.48.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/phone-screens.test.ts` (sekcje tylko komputera niewidoczne, jedna linia).
- **Jak sprawdzić:** „Więcej” → „Ustawienia”; obejrzyj sekcje; zmień ustawienie wspólne (np. kategorię, koszt albo
  szablon); „Więcej” → „Telefon”.
- **Oczekiwany efekt:** ustawienia wspólne (kategorie, koszty, cele, szablony, reguły dnia) działają jak na komputerze;
  ustawień tylko komputera (pasek pulpitu, autostart, kopie, aktualizacje, Dane, Informacje) nie ma – zamiast nich
  jedna linia „Na komputerze: …”; „Telefon” ma konto i folder, synchronizację, przełącznik powiadomień i wersję
  aplikacji; „Wyloguj” usuwa konto i kopię z telefonu.
- **Nie przechodzi, gdy:** widać ustawienie, które nie działa na telefonie (pasek, autostart); zmiana wspólnego ustawienia
  nie dochodzi na komputer; „Wyloguj” zostawia dane na telefonie albo usuwa coś z OneDrive.

### TEL-7 – wersje

#### TEL-7.1 Ostrzeżenie o wersji (1.48.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/phone-version.test.ts` (D810, D815). Ty: realne dwie wersje.
- **Jak sprawdzić:** gdy to możliwe, uruchom na komputerze wersję nowszą niż na telefonie (po aktualizacji RD na
  komputerze, zanim zaktualizujesz telefon przez AltStore) i otwórz telefon.
- **Oczekiwany efekt:** telefon pokazuje stały baner o różnicy wersji, dopóki problem trwa, ale zapisuje dalej (bez trybu
  tylko do odczytu); po aktualizacji telefonu w AltStore baner znika. Komputer sprzed 1.48.0 (obsługi telefonu) –
  baner jak wyżej (D815).
- **Nie przechodzi, gdy:** baner znika po chwili mimo różnicy wersji; telefon odmawia zapisu; baner pokazuje się
  przy równych wersjach.

### TEL-8 – poprawki po przeglądzie telefonu

#### TEL-8.3 Wylogowanie z „Anuluj” (1.48.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/mobile/` (wylogowanie dwukrokowe, liczenie niewysłanych zmian), `tests/e2e-mobile/phone.spec.ts`.
  Ty: ekran na telefonie.
- **Jak sprawdzić:** włącz tryb samolotowy, zmień coś w bloku (zmiana czeka na wysłanie), wejdź w „Więcej” → „Telefon
  i synchronizacja” → „Wyloguj”. Dotknij „Anuluj”. Potem „Wyloguj” i drugie dotknięcie. To samo spróbuj na ekranie wyboru folderu.
- **Oczekiwany efekt:** pierwsze dotknięcie „Wyloguj” niczego nie usuwa; mówi, ile niewysłanych zmian przepadnie
  (liczba obejmuje też czekające na odpowiedź), i daje „Anuluj”; „Anuluj” wraca bez zmian (konto i kopia zostają, zmiany
  nadal czekają); drugie dotknięcie wylogowuje i usuwa z telefonu konto oraz kopię folderu (OneDrive bez zmian); po
  zalogowaniu od nowa folder jest pobierany ponownie.
- **Nie przechodzi, gdy:** pierwsze dotknięcie wylogowuje; brak przycisku „Anuluj”; liczba zmian jest zaniżona (zmiana
  czekająca na wysłanie nie jest policzona); wylogowanie rusza coś na OneDrive.

### TEL-9 – chowanie paneli w „Dziś”

#### TEL-9.1 Chowanie paneli „Dziś” na komputerze: uchwyty i Ctrl+\ (1.48.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/day-panels.test.ts`, `tests/e2e/day-panels.spec.ts` (strzałki, Ctrl+\, pamięć stanu).
  Ty: wygląd i wygoda na Twoim pulpicie.
- **Jak sprawdzić:** w „Dziś” na komputerze: (a) kliknij uchwyt na krawędzi panelu „Dzień”, menu bocznego i góry okna,
  każdy osobno, potem pokaż je z powrotem; (b) naciśnij Ctrl+\ – dwa razy; (c) schowaj panel, zamknij i otwórz aplikację;
  (d) przejdź na inny ekran (np. „Tydzień”); (e) ustaw kursor w polu tekstowym i naciśnij Ctrl+\.
- **Oczekiwany efekt:** uchwyt (kwadrat ze strzałką na krawędzi) chowa panel; schowany panel zostaje jako wąska szyna z
  uchwytem (panel „Dzień” – z pionowym napisem, liczbą ostrzeżeń dnia i kropką, gdy rutyna czeka na kroki), a jej uchwyt
  pokazuje panel z powrotem; różowa kropka przy uchwycie – błąd synchronizacji, bursztynowa – zmiany czekają; Ctrl+\ chowa
  wszystkie panele naraz, drugie naciśnięcie pokazuje wszystkie; stan schowania pamięta się po restarcie; inne ekrany
  pokazują wszystko; w polu tekstowym Ctrl+\ nie robi nic; wiersz dnia i karty z pytaniami (plan poranny, rytuał) zostają;
  pasek pulpitu bez zmian.
- **Nie przechodzi, gdy:** panel nie chowa się albo nie wraca; po restarcie stan wraca do „wszystko widoczne”; Ctrl+\ w polu
  tekstowym chowa panele; schowany panel gubi ostrzeżenia dnia (brak liczby
  na szynie); uchwyty zasłaniają suwaki przewijania; chowają się karty z pytaniami.

#### TEL-9.3 Linia budżetu we własnym wierszu na telefonie (1.48.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E telefonu (szerokość linii = szerokość wiersza przy 100, 115 i 130 %; Chromium i WebKit).
  Ty: wygląd na prawdziwym ekranie.
- **Jak sprawdzić:** „Dziś” na telefonie w dniu z planem i ustawionym budżetem; obejrzyj wiersz pod nagłówkiem dnia;
  zmień „Rozmiar tekstu” na 130 % (TEL-8.6) i spójrz jeszcze raz.
- **Oczekiwany efekt:** linia „budżet pracy … · minimum regeneracji … · pula projektów …” stoi we własnym wierszu na całą
  szerokość, a przyciski pod nią („Potwierdź minione wg planu”, „▸”, „?”) przy prawej krawędzi; gdy nie mieszczą się
  w jednym wierszu – zawijają się, a linia nie zwęża się do wąskiej kolumny.
- **Nie przechodzi, gdy:** linia budżetu jest wąską kolumną obok przycisków i łamie się na kilka wierszy; przycisk wychodzi
  poza ekran; widok na komputerze zmienił się (ta zmiana jest tylko na telefonie).

### TEL-10 – odchudzony telefon (D898–D904)

#### TEL-10.4 Ustawienie „Gęstość”: Gęsta / Zwykła (1.49.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/mobile/density.test.ts`, E2E `density.spec.ts` („Zwykła” = wymiary 1.48.0). Ty: rzut oka.
- **Jak sprawdzić:** „Więcej → Telefon i synchronizacja → Gęstość”: wybierz „Zwykła”, wróć do „Dziś”; zamknij i otwórz aplikację;
  wróć do „Gęsta”.
- **Oczekiwany efekt:** „Zwykła” – przyciski, oś (66 px/h), pas pul i menu jak w 1.48.0, ale uchwyty jak w 1.49.0 (ikona w wierszu
  daty); wybór zostaje po ponownym uruchomieniu; domyślnie „Gęsta”.
- **Nie przechodzi, gdy:** wybór nie zostaje po restarcie; „Zwykła” zmienia tylko część ekranu; przełącznik ma za małe pole dotyku.

### TEL-11 – gęstość na pozostałych ekranach (D901, D906)

#### TEL-11.1 Tydzień i Kalendarz gęściej, „3 dni” 48 px/h (1.50.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `density-screens.spec.ts` (wymiary, pola dotyku, legenda, lista dnia, oś po zmianie gęstości). Ty: rzut oka.
- **Jak sprawdzić:** „Gęsta”: Tydzień w trzech widokach (Tydzień, 3 dni, Agenda), dotknij „?” legendy energii; Kalendarz – dotknij dnia
  z blokiem przez północ; przełącz na „Zwykła” i wróć do „3 dni”.
- **Oczekiwany efekt:** mniej pustych pasów, nic nie znika; „?” i podpowiedź w jednym wierszu, legenda otwiera się tuż pod nim;
  „3 dni” mieści więcej godzin (48 px/h), po zmianie gęstości oś pokazuje bieżącą godzinę; w liście dnia nazwy w jednej kolumnie,
  „Otwórz dzień” obok „×”.
- **Nie przechodzi, gdy:** coś jest ucięte albo nachodzi na siebie; trudno trafić w ‹ ›, przełącznik widoku albo „Otwórz dzień”;
  „?” skacze przy otwarciu Tygodnia.

#### TEL-11.2 Sprawy – wiersz w dwóch liniach (1.50.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `density-screens.spec.ts`, `tests/web/duration-hint.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** „Gęsta”: Sprawy z kilkoma zadaniami (z terminem, priorytetem, szacunkiem); rozwiń jedno; zaznacz „zrobione”.
- **Oczekiwany efekt:** wiersz – tytuł w pierwszej linii, szacunek, termin, priorytet i stan w drugiej; „Listy · Macierz” w wierszu
  „+ Zadanie / + Prośba”; podpowiedź szacunku pod polem szacunku; pole „zrobione” łatwe do trafienia.
- **Nie przechodzi, gdy:** brakuje któregoś pola wiersza; zaznaczenie „zrobione” otwiera sprawę albo odwrotnie; tytuł ucięty bez „…”.

#### TEL-11.3 „Więcej”, ustawienia telefonu i reszta ekranów gęściej (1.50.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `density-more.spec.ts` (w tym przełącznik „Powiadomienia” 32×18, prawdziwy Pokój). Ty: rzut oka.
- **Jak sprawdzić:** „Gęsta”: „Więcej → Telefon i synchronizacja”, Statystyki, Szablony, Rutyny, Pokój, Historia, Ustawienia;
  otwórz arkusz (np. panel bloku); porównaj z „Zwykła”.
- **Oczekiwany efekt:** mniejsze odstępy między sekcjami, niższe nagłówki i puste stany; lista „Więcej” jak w 1.49.0; przełącznik
  „Powiadomienia” to zwykła pigułka; „Dziś”, Szukaj i Sprawy bez zmian względem TEL-10/TEL-11.2.
- **Nie przechodzi, gdy:** przełącznik albo przycisk ma zły kształt; przyciski stoją za blisko, by trafić; arkusz ucina treść
  albo „×” jest małe.

### TEL-13 – belka i klawiatura (przegląd intuicyjności, paczka A; D951, D954, D962, D968)

#### TEL-13.2 Dolna belka: sześć równych pozycji, „+ Dodaj” bez koła (1.54.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/belka-klawiatura.spec.ts` (równe pola ±1 px), `density.spec.ts`, `tel4.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** spójrz na dolne menu na „Dziś”, „Tydzień” i „Sprawy”; dotknij „Dodaj”.
- **Oczekiwany efekt:** Dziś · Tydzień · Dodaj · Sprawy · Szukaj · Więcej – sześć jednakowych pól, ikony w jednej linii, „Dodaj” to znak „+”
  wielkości innych ikon w kolorze akcentu, bez koła; dotknięcie otwiera arkusz szybkiego wpisu.
- **Nie przechodzi, gdy:** „+” dalej w kole albo większy od sąsiadów; pola nierówne; „Dodaj” nic nie otwiera.

#### TEL-13.7 „Szukaj” z dolną belką (1.54.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/belka-klawiatura.spec.ts`, `tests/mobile/day-panels-phone.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” otwórz czwartek (w „Dziś” widać „← Tydzień”), dotknij „Szukaj”, wpisz coś, potem dotknij „Dziś”;
  drugi raz „Szukaj” → „Dodaj”; trzeci raz „Szukaj” → przesuń belkę w dół.
- **Oczekiwany efekt:** pod szukaniem belka zostaje, aktywne jest „Szukaj”; lista wyników kończy się nad belką (z klawiaturą – nad
  klawiaturą); „Dziś” zamyka szukanie i zostaje czwartek z „← Tydzień”; „Dodaj” otwiera arkusz z kursorem w jego polu; przy otwartym
  szukaniu belki nie da się schować. „Zamknij” w rogu działa jak dotąd.
- **Nie przechodzi, gdy:** belka znika pod szukaniem; „Dziś” skacze na dzisiejszy dzień; po „Dodaj” piszesz w innym polu; po zamknięciu
  szukania belka sama się schowała.

### TEL-14 – oś, blok obok, panel i menu bloku (przegląd intuicyjności, paczka B; D952, D963, D966, D967, D969)

#### TEL-14.1 Dotknięcie osi: „+ Blok 09:15” i szkic (1.55.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/axis-offer.spec.ts` – Ty: rzut oka (prawdziwy dotyk).
- **Jak sprawdzić:** w „Dziś” dotknij wolnego miejsca osi przy ok. 9:15, potem przycisku; potem dotknij wolnego miejsca i przewiń.
- **Oczekiwany efekt:** przy godzinie „+ Blok 09:15”; dotknięcie otwiera szkic od 9:15 nad klawiaturą, zapisuje się sam. Dotknięcie obok albo przewinięcie chowa przycisk.
- **Nie przechodzi, gdy:** przewijanie osi pokazuje przycisk; godzina nie zgadza się z miejscem.

#### TEL-14.2 Zajęta godzina: blok obok od dotkniętej godziny (1.55.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/axis-offer.spec.ts`, `tests/web/beside-draft.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** blok „X” 9:00–10:00; dotknij kolumny godzin przy 9:15 i zapisz szkic.
- **Oczekiwany efekt:** nowy blok od 9:15 obok „X”; na komputerze ten sam układ po synchronizacji.
- **Nie przechodzi, gdy:** blok zaczyna się o 9:00 albo po „X”.

#### TEL-14.3 Panel bloku: przyklejona stopka i „⋯” w nagłówku (1.55.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/tel4-today.test.ts`, `tests/web/tel6-touch.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** otwórz panel bloku niezaczętego, biegnącego i zapauzowanego; przewiń długi panel; dotknij „⋯” w nagłówku.
- **Oczekiwany efekt:** na dole zawsze widoczna stopka: „Start” / „Skończyłem: <nazwa>” / „Wznów” i „Przenieś na dzień…”; treść przewija się nad nią. „⋯” otwiera to samo menu co przytrzymanie kafelka. „Usuń” zostaje w treści panelu.
- **Nie przechodzi, gdy:** stopka zasłania pola albo znika przy przewijaniu; czynność główna nie pasuje do stanu bloku; po „Start” na jednym bloku przycisk w panelu innego bloku jest wyłączony.

#### TEL-14.4 Menu przytrzymania: „Dodaj blok równolegle”, „Usuń” na końcu, szare linijki (1.55.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/group-menu.test.ts`, `tests/e2e-mobile/tel6.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** przytrzymaj kafelek bloku.
- **Oczekiwany efekt:** jak 1.55.0-OS.5 – „Dodaj blok równolegle” pod „Start”, „Usuń” na końcu w kolorze ostrzeżenia, szare linijki pod „Odwołaj” i „Zaparkuj”.
- **Nie przechodzi, gdy:** kolejność inna; linijki ucięte poza ekranem.

### TEL-15 – „Cofnij” i dymki (przegląd intuicyjności, paczka C; D959, D975, D976)

#### TEL-15.1 „+”: „Dodano do Skrzynki: X · Cofnij” (1.56.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/mobile/quick-added.test.ts`, `tests/mobile/phone-quick-undo.test.ts`, `tests/e2e-mobile/cofnij-dymki.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** „Dodaj” na belce, wpisz „Test cofania”, zapisz; dotknij „Cofnij” w dymku. Drugi raz: zapisz i użyj „⋯ → Cofnij ostatnią zmianę”.
- **Oczekiwany efekt:** dymek „Dodano do Skrzynki: Test cofania · Cofnij” stoi ok. 20 s; „Cofnij” zdejmuje sprawę ze Skrzynki (i blok, jeśli wpis postawił go na osi).
- **Nie przechodzi, gdy:** dymek bez „Cofnij”; po „Cofnij” sprawa zostaje; „Cofnięto” pojawia się, choć sprawa była już usunięta na komputerze.

#### TEL-15.2 Jeden dymek naraz; przesunięcie dymka w bok zamyka (1.56.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/toast-one-undo.test.ts`, `tests/e2e-mobile/tel6.spec.ts` (dwa przeniesienia pod rząd), `tests/e2e-mobile/cofnij-dymki.spec.ts` – Ty: prawdziwy palec.
- **Jak sprawdzić:** przenieś palcem dwa bloki jeden po drugim; potem przesuń dymek palcem w bok. Na koniec „⋯ → Cofnij ostatnią zmianę” dwa razy.
- **Oczekiwany efekt:** zawsze jeden dymek nad belką (drugi zastępuje pierwszy); przesunięcie w bok zamyka dymek; dwa cofnięcia przywracają oba bloki po kolei.
- **Nie przechodzi, gdy:** dwa dymki jeden na drugim; dotknięcie „Cofnij” zamyka dymek zamiast cofnąć; pierwsza zmiana nie daje się już cofnąć.

#### TEL-15.3 Błędne pole: jeden komunikat pod polem (1.56.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/cofnij-dymki.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w panelu bloku wpisz w „Początek” „25:99” i zatwierdź.
- **Oczekiwany efekt:** „Nie ma takiej godziny.” raz, pod polem; bez czerwonej ramki nad etykietą i bez dymka nad belką.
- **Nie przechodzi, gdy:** komunikat dwa razy; ramka zasłania etykietę pola.

### TEL-16 – telefon: miejsce (przegląd intuicyjności, paczka E; D956–D958, D973, D977–D980, D986)

#### TEL-16.1 „Dziś”: oś ok. 11 h, nazwa najpierw, bez kosztu na niskich kafelkach (1.57.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/dzis-miejsce.spec.ts` (pomiar osi, nazwa 30-min bloku bez wielokropka), `tests/web/phone-axis-strips.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** otwórz „Dziś” ze zwiniętą kartą planu porannego; obejrzyj krótkie (30 min) i długie (2 h) bloki; przeciągnij jeden blok palcem.
- **Oczekiwany efekt:** widać ok. 11 godzin osi; kafelek zaczyna się od nazwy (bez godziny), godziny „08:00–08:30” tylko na wysokim kafelku; niski kafelek bez liczb kosztu, wysoki – cztery małe słupki; przy przeciąganiu nad kafelkiem pigułka z nowymi godzinami, znika po puszczeniu.
- **Nie przechodzi, gdy:** nazwa 30-min bloku ucięta wielokropkiem, choć mieści się w dwóch liniach; liczby kosztu zasłaniają nazwę; pigułka zostaje po puszczeniu.

#### TEL-16.2 Blok w tle jako pasek przy lewej krawędzi osi (1.57.0)
- [x] Zastąpione 22.12.2026 – D1020, D1021 (1.62.0) – grupa równoległa na telefonie zamiast wąskich pasków (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/web/phone-axis-strips.test.ts`, `tests/e2e-mobile/dzis-miejsce.spec.ts` – Ty: prawdziwy palec.
- **Jak sprawdzić:** dodaj blok równoległy do trwającego (menu bloku → „Dodaj blok równolegle”) i przełącz jeden w tło; potem dwa bloki w tle naraz. Dotknij paska.
- **Oczekiwany efekt:** blok z przodu ma całą szerokość i linię „w tle: <nazwa> · do HH:MM” (przy dwóch: „w tle: 2 bloki · do …”); blok w tle to wąski kolorowy pasek przy lewej krawędzi (dwa – obok siebie); dotknięcie paska otwiera blok w tle.
- **Nie przechodzi, gdy:** blok z przodu zwęża się do połowy; pasek zasłania nazwę bloku z przodu; dotknięcie paska otwiera blok z przodu.

#### TEL-16.3 Linia budżetu, litery „G E B C”, „teraz” w kolumnie godzin, „całodn.” schowane (1.57.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/dzis-miejsce.spec.ts`, `tests/e2e-mobile/density-screens.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** spójrz na linię nad osią; dotknij jej; dotknij liter „G E B C” nad pasami pul; znajdź kreskę „teraz”. Dzień bez wydarzeń całodniowych, potem dodaj jedno z „⋯” dnia.
- **Oczekiwany efekt:** linia w jednej (najwyżej dwóch) liniach „2 z 9 h · regen. 1 h 30 · proj. 4 h”, pełne zdanie po dotknięciu; litery otwierają i zamykają legendę; „teraz HH:MM” w kolumnie godzin, nie na kafelku; bez wydarzeń wiersz „całodn.” jest schowany, po dodaniu wraca.
- **Nie przechodzi, gdy:** linia budżetu zajmuje trzy linie; legenda nie otwiera się z liter; etykieta „teraz” zasłania nazwę kafelka.

#### TEL-16.4 „Sprawy”: zwarty wiersz, siedem spraw na ekranie (1.57.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/sprawy-tydzien-miejsce.spec.ts` (7 wierszy), `tests/e2e-mobile/density-screens.spec.ts` (pola dotyku), `tests/web/phone-cases.test.ts` – Ty: prawdziwy palec.
- **Jak sprawdzić:** otwórz „Sprawy” w gęstości „Gęsta” i „Zwykła”; dotknij tytułu, szarej linii pod nim i „Zaplanuj” w kilku wierszach.
- **Oczekiwany efekt:** w „Gęstej” siedem całych spraw bez przewijania; wiersz: pole wyboru, tytuł (do dwóch linii), „…”, pod spodem szara linia „10 min · termin za 3 dni”, po prawej „Zaplanuj”; tytuł i szara linia rozwijają sprawę, „Zaplanuj” planuje; licznik „Prośby” tylko, gdy coś liczy.
- **Nie przechodzi, gdy:** dotknięcie tuż nad „Zaplanuj” rozwija sprawę zamiast planować (albo odwrotnie); „Zaplanuj” wiersza wyżej łapie dotknięcie tytułu niższego.

### TEL-17 – pasek „Teraz” i nazwa „Do Skrzynki” (przegląd intuicyjności, paczka D; D961, D987)

#### TEL-17.1 Linia paska „Teraz”: „Kończę pracę na dziś”; „Dodaj” – „Do Skrzynki” (1.58.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/mobile/day-panels-phone.test.ts`, `tests/e2e-mobile/screens.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** pod koniec dnia pracy, gdy zwinięta linia paska „Teraz” proponuje koniec pracy, przeczytaj przycisk; dotknij go. Osobno dotknij „Dodaj” na belce.
- **Oczekiwany efekt:** przycisk mówi „Kończę pracę na dziś” (cały napis, bez ucinania) i kończy pracę jak dotąd. Arkusz „Dodaj” nazywa się „Do Skrzynki”.
- **Nie przechodzi, gdy:** przycisk mówi „Koniec pracy” albo jest ucięty; w arkuszu inna nazwa („szybki wpis”, „Do skrzynki”).

### TEL-18 – telefon: reszta miejsca (przegląd intuicyjności, paczka F; D989–D996)

#### TEL-18.1 „Kalendarz”: lista dziś od razu, dotknięcie dnia bez przewijania (1.59.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/telefon-reszta-miejsca.spec.ts`, `tests/web/phone-calendar.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** „Więcej” → „Kalendarz”; dotknij innego dnia, potem „×”; wróć do „Więcej” i znowu „Kalendarz”.
- **Oczekiwany efekt:** od wejścia pod siatką stoi lista dzisiejszego dnia; dotknięcie dnia zmienia listę bez przewijania (nazwa miesiąca i „‹ ›” zostają); po powrocie na ekran znowu lista dziś.
- **Nie przechodzi, gdy:** pod siatką pusto po wejściu; ekran podskakuje przy dotknięciu dnia; po powrocie widać stary wybór.

#### TEL-18.2 „Więcej” przy dole, plan poranny w wierszach (1.59.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/telefon-reszta-miejsca.spec.ts`, `tests/web/phone-morning.test.ts` – Ty: kciuk.
- **Jak sprawdzić:** otwórz „Więcej”; rano rozwiń plan poranny w „Dziś” (w „Gęstej” i „Zwykłej”).
- **Oczekiwany efekt:** pozycje „Więcej” kończą się tuż nad belką; w planie porannym każde pytanie to jeden wiersz z „nie / trochę / tak”, a „Zapisz” / „Pomiń” są na tym samym ekranie.
- **Nie przechodzi, gdy:** lista „Więcej” u góry z pustką nad belką; odpowiedzi pod pytaniem jedna pod drugą; „Zapisz” trzeba przewijać.

#### TEL-18.3 Rytuał: „Zamknij dzień · N do potwierdzenia” przyklejone u dołu (1.59.0)
- [x] Zastąpione 22.12.2026 – D1066 (15.12.2026) – „Zamknij dzień” bez „· N do potwierdzenia” (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/telefon-reszta-miejsca.spec.ts`, `tests/web/ritual-keys.test.ts` – Ty: rzut oka wieczorem.
- **Jak sprawdzić:** wieczorem otwórz rytuał zamknięcia; przewiń kartę; potwierdź kilka wierszy.
- **Oczekiwany efekt:** przycisk stoi zawsze tuż nad belką, treść przewija się pod nim; liczba „do potwierdzenia” maleje, a przy zerze zostaje samo „Zamknij dzień”.
- **Nie przechodzi, gdy:** przycisk dopiero na końcu karty; liczba się nie zmienia.

#### TEL-18.4 „Zaplanuj…” w arkuszu; „Przesuń resztę +60 min” w karcie (1.59.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/telefon-reszta-miejsca.spec.ts`, `tests/web/phone-cases.test.ts`, `tests/web/rigid-lines.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w „Sprawach” dotknij „Zaplanuj” przy sprawie na dole listy, postaw ją na osi. Osobno: blok trwający dłużej niż plan, gdy nachodzi na następny.
- **Oczekiwany efekt:** arkusz od dołu z dniem, godzinami i mini-osią; „Postaw na osi” w całości nad krawędzią; dotknięcie tła albo „Anuluj” zamyka. Karta bloku ma przycisk „Przesuń resztę +60 min” w całości.
- **Nie przechodzi, gdy:** formularz w wierszu chowa się pod belką; przycisk w karcie wystaje poza ekran.

#### TEL-18.5 „3 dni”: słupki zamiast uciętych liczb; pasek „Teraz” (1.59.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/telefon-reszta-miejsca.spec.ts`, `tests/web/week-cost-bars.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** „Tydzień” → „3 dni”; zmień koszt jednego bloku na mały i wróć. Gdy nic nie biegnie, spójrz na pasek „Teraz”.
- **Oczekiwany efekt:** kafelki, na których liczby się nie mieszczą, mają cztery słupki pul; mały koszt, który się mieści, wraca jako liczby. „Bez bloku ▾” ma szerokość napisu, „Start: <nazwa>” resztę wiersza (długa nazwa z wielokropkiem); dotknięcie pustego miejsca obok nazwy rozwija pasek.
- **Nie przechodzi, gdy:** liczby ucięte „9 · 3 · 3…”; godziny kafelka pod słupkami; „Start” wychodzi poza wiersz albo zajmuje go całego przy krótkiej nazwie.

### TEL-19 – słowa i objaśnienia (przegląd intuicyjności, paczka G; D997, D1001–D1003)

#### TEL-19.2 „Więcej” → „Jak to działa”; objaśnienie słowa po dotknięciu (1.60.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/mobile/phone-more-concepts.test.ts`, `tests/web/term-words.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** „Więcej” → „Jak to działa”; wróć na „Dziś” i dotknij „przyjęte” nad pasami pul, potem dotknij gdziekolwiek obok.
- **Oczekiwany efekt:** „Jak to działa” to słownik pojęć na pełnym ekranie; po dotknięciu „przyjęte” notka z objaśnieniem mieści się w ekranie i znika po dotknięciu obok; dotknięcie słowa nie tworzy bloku.
- **Nie przechodzi, gdy:** notka wychodzi poza ekran; dotknięcie słowa otwiera „+ Blok”.

#### TEL-19.3 Prośba „bez osoby” zamiast „osoba: ?” (1.60.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/no-person.test.ts`, `tests/web/phone-cases.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** dodaj prośbę bez osoby („+” → „Prośba”) i spójrz na listę „Spraw” i filtry.
- **Oczekiwany efekt:** prośba bez przedrostka przed tytułem; filtr „bez osoby”.
- **Nie przechodzi, gdy:** widać „osoba: ?”.

### TEL-20 – dostępność telefonu (przegląd intuicyjności, paczka H; D1005–D1008)

#### TEL-20.2 Kreska dolnego menu łatwiejsza do trafienia (1.61.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/telefon-dostepnosc.spec.ts`, `tests/e2e-mobile/density.spec.ts` – Ty: kciukiem.
- **Jak sprawdzić:** na „Dziś” dotknij tuż nad kreską nad dolnym menu (ok. 1 cm w bok i trochę wyżej niż sama kreska); potem pokaż menu i dotknij pozycji menu tuż pod kreską.
- **Oczekiwany efekt:** dotknięcie przy kresce chowa menu; dotknięcie pozycji menu zawsze otwiera tę pozycję. Pozostałe małe pola (okrągły „pokaż menu”, „⌃”, pola 34 pt) – bez zmian, do Twojej oceny.
- **Nie przechodzi, gdy:** dotknięcie pozycji menu chowa menu; kreskę trudno trafić jak dotąd.

### TEL-21 – bloki równoległe na telefonie (D1020–D1026)

#### TEL-21.1 „Dziś”: kafelek grupy „N naraz” z wierszami (1.62.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/phone-group-tiles.test.ts`, `tests/web/phone-groups.test.ts`, `tests/e2e-mobile/dzis-miejsce.spec.ts` – Ty: palcem.
- **Jak sprawdzić:** na dziś albo jutro postaw trzy bloki, które na siebie nachodzą, na co najmniej ok. 2 h (np. blok 9:00–11:00 i dwa bloki „Równolegle z …” w środku). Dotknij wiersza; przytrzymaj wiersz i puść bez ruchu; przytrzymaj i przeciągnij wiersz w inne miejsce.
- **Oczekiwany efekt:** zamiast wąskich pasków jeden kafelek „N naraz · od–do”; w każdym wierszu nazwa (do dwóch linii), godziny, „z przodu” / „w tle” i pasek, kiedy blok biegnie; blok z przodu pierwszy. Dotknięcie – panel bloku, przytrzymanie – menu bloku, przeciągnięcie – blok jedzie za palcem (w trakcie przeciągania bloki stoją obok siebie jak na komputerze, po upuszczeniu grupa wraca). Biegnący blok w tle grupy ma „↑ przód” – przenosi go na pierwszy plan.
- **Nie przechodzi, gdy:** zostają wąskie paski bez nazw; dotknięcie wiersza otwiera inny blok; przeciągnięty wiersz ląduje o innej godzinie; „↑ przód” stoi przy bloku, który już jest z przodu.

#### TEL-21.2 „Dziś”: krótka grupa – pasek z liczbą i arkusz (1.62.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/phone-group-tiles.test.ts`, `tests/web/phone-parallel-sheet.test.ts` – Ty: palcem.
- **Jak sprawdzić:** dwa bloki nachodzące na siebie na ok. 30 min (np. 11:15–11:45 i 11:20–11:40). Dotknij paska z liczbą obok kafelka; w arkuszu dotknij wiersza.
- **Oczekiwany efekt:** kafelek bloku z przodu i obok pasek 36 px z liczbą i kolorowymi odcinkami; arkusz „Równolegle z „…”” z listą (blok z przodu pierwszy); dotknięcie wiersza zamyka arkusz i otwiera panel bloku; przytrzymanie – menu.
- **Nie przechodzi, gdy:** pasek bez liczby albo nie do trafienia; arkusz pokazuje inne bloki niż grupa; arkusz otwiera się sam później.

#### TEL-21.4 Pasek „Teraz”: „+K w tle” otwiera arkusz; „Na pierwszy plan” (1.62.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/phone-bar-parallel.test.ts` – Ty: palcem.
- **Jak sprawdzić:** zacznij blok i drugi blok z jego grupy (oba biegną). W zwiniętym pasku dotknij „+1 w tle”; w arkuszu dotknij „Na pierwszy plan”; potem dotknij wiersza. Spróbuj też szybkiego podwójnego dotknięcia „+1 w tle”.
- **Oczekiwany efekt:** zwinięty pasek pokazuje „+K w tle” (szary tekst); arkusz z blokiem z przodu i blokami w tle po godzinie startu, z godzinami; „Na pierwszy plan” zamienia bloki; wiersz otwiera blok w „Dziś” (dziś zostaje „dzisiaj” także po północy). Podwójne dotknięcie nie zamyka arkusza od razu. Pasek na komputerze bez zmian.
- **Nie przechodzi, gdy:** brak dopisku przy dwóch biegnących blokach; arkusz miga i znika; przeciągnięcie uchwytu arkusza w górę chowa pasek „Teraz”.

#### TEL-21.5 Agenda: „równolegle z „…”” (1.62.0, też komputer)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/agenda-parallel.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** „Tydzień” → „Agenda” z dniem, w którym bloki na siebie nachodzą (telefon i komputer).
- **Oczekiwany efekt:** wiersz bloku nachodzącego na inny ma dopisek „równolegle z „X”” (przy kilku „+N”), tylko gdy bloki naprawdę się pokrywają; blok pominięty (nie odbył się) nie daje dopisku. Na telefonie dopisek w osobnej linii, na komputerze za nazwą (całość w podpowiedzi).
- **Nie przechodzi, gdy:** dopisek przy blokach, które tylko stykają się końcami; nazwa zlepiona z dopiskiem.

### TEL-22 – wygląd 6a na telefonie i pasy B+ (D1030, D1031, D1036)

#### TEL-22.1 Telefon: wygląd 6a, pasy B+ w chowanej górze, dymek po dotknięciu (1.63.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e-mobile/zawijanie.spec.ts` (390 px: żadna godzina, zakres ani „Bodźce 36” nie łamie się, bez przewijania w bok), `dzis-miejsce.spec.ts`, `tests/web/energy-bands.test.ts` – Ty: palcem.
- **Jak sprawdzić:** „Dziś” z energią: dotknij paska „Bodźce”, drugi raz, potem obok; schowaj górę ⌃ i rozwiń ⌄; przejdź przez Tydzień, Sprawy, Więcej, Ustawienia.
- **Oczekiwany efekt:** pasy 2×2 nad osią, dymek „Bodźce – przebieg dnia” po dotknięciu, zamyka drugie dotknięcie albo dotknięcie obok; ⌃ chowa górę razem z pasami (wtedy ≥ 11 h osi); dolne menu – aktywna pozycja na zielono; godziny i liczby nigdy nie dzielą się między linie.
- **Nie przechodzi, gdy:** dymek nie znika; pasy zostają przy schowanej górze; „20:15” albo „40 min” rozbite na dwie linie; strona przewija się w bok.

#### TEL-22.2 Telefon: przytrzymanie bloku pokazuje stan pul na jego koniec (1.63.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/energy-bands.test.ts` (wiersz przy przytrzymaniu, menu i chwyt bez zmian) – Ty: palcem.
- **Jak sprawdzić:** przytrzymaj blok przy widocznych pasach; potem przewiń niżej (pasy poza ekranem) i przytrzymaj blok; puść bez ruchu; przytrzymaj i przeciągnij.
- **Oczekiwany efekt:** przy widocznych pasach – znaczniki i podpisy „o 17:30: 15” w pasach; przy pasach poza ekranem – wąski wiersz „koniec 17:30: Głowa … · Emocje … · Bodźce … · Ciało …” nad osią; menu po puszczeniu bez ruchu i przeciąganie działają jak dotąd.
- **Nie przechodzi, gdy:** przytrzymanie nie otwiera menu albo nie chwyta bloku; wiersz zasłania przeciągany blok; wiersz zostaje po puszczeniu.

### E5b – elementy E5 w pasku (0.11.0)

#### E5b.1 „Prośba ▸” – „Zrobione teraz” i „Koniec” (0.11.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** widok i przyciski `tests/fs/widget.test.ts` („prośby w pasku”), pasek w oknie `tests/e2e/screens.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w czasie bloku pracy kliknij w pasku „Prośba ▸”, potem przy „Zrobione teraz:” osobę. Po chwili
  kliknij „Koniec”.
- **Oczekiwany efekt:** rozwinięcie ma dwa wiersze – „Zrobione teraz:” i „Pilne:” – z trzema osobami, które proszą
  najczęściej (bez historii: pierwsze trzy z listy osób), z „inna…”, a pod nimi „+ Prośba do kolejki”. Po kliknięciu
  osoby w miejscu bloku stoi „Zrobione teraz · Ola · 0:00 · Koniec” (czas rośnie), a pod spodem cicha linia „Nauka –
  pauza, wróci po „Koniec””. Po „Koniec” blok wraca sam i odlicza dalej.
- **Nie przechodzi, gdy:**
  - pod prośbą stoi „Wznów · Zaparkuj” z kropką albo ikona ma kropkę tylko dlatego, że prośba trwa;
  - w czasie prośby pada „Koniec pracy?”;
  - po „Koniec” blok nie wraca albo wraca z kosztem bez powodu;
  - kliknięcie otwiera okno (poza „inna…” i „+ Prośba do kolejki”).

#### E5b.2 „Pilne” z szacunkiem (0.11.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/widget.test.ts`, `tests/e2e/screens.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** „Prośba ▸” → przy „Pilne:” osoba → wybierz 30 → „Zacznij”.
- **Oczekiwany efekt:** po osobie wiersz „Pilne · Mama · szacunek: 5 · 15 · 30 · 60 −5 30 min +5 Zacznij” (domyślnie
  15 min). Po „Zacznij” w miejscu bloku stoi „Pilne · Mama · 0:00 z 30 min · Koniec”.
- **Nie przechodzi, gdy:**
  - prośba zaczyna się od razu po kliknięciu osoby, bez pytania o szacunek (poza trybami ciszy);
  - ±5 przekracza 5 min w dół albo nie zmienia liczby;
  - linia prośby nie pokazuje „z 30 min”.

#### E5b.3 Prośba w trybie ciszy (0.11.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** zapis bez osoby `tests/fs/widget.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** włącz „Mniej pytań” (⋯). „Prośba ▸” → przy „Pilne:” osoba; potem „Prośba ▸” → „inna…” przy
  „Zrobione teraz:”.
- **Oczekiwany efekt:** „Pilne” zaczyna się od razu z 15 min (bez pytania o szacunek), „inna…” zaczyna prośbę „osoba: ?”
  – żadne okno się nie otwiera. Poza trybami ciszy „inna…” otwiera ekran Prośby.
- **Nie przechodzi, gdy:**
  - w trybie ciszy otwiera się okno główne;
  - „Pilne” w ciszy pyta o szacunek albo ma inny niż 15 min.

#### E5b.4 Prośba przez 04:00 (0.11.0, zmiana w 1.0.3)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/widget.test.ts` („prośba sprzed 04:00”), `tests/web/bar-render.test.ts` („Prośba ▸” w nocy).
  Ty: tylko gdy się zdarzy.
- **Jak sprawdzić:** w ciszy nocnej zacznij prośbę z paska („Prośba ▸”) przed 04:00 i kliknij „Koniec” po 04:00.
- **Oczekiwany efekt:** w ciszy nocnej pasek i panel mają „Prośba ▸” (D346). Po 04:00 pasek pokazuje już nowy dzień,
  a prośba stoi w nim dalej z „Koniec”; po kliknięciu kończy się w dniu, w którym się zaczęła.
- **Nie przechodzi, gdy:** w ciszy nocnej nie ma „Prośba ▸”, prośba znika z paska o 04:00 albo „Koniec” mówi, że prośba
  nie trwa.

#### E5b.5 Znacznik i warianty, „Przestawiono · Cofnij” (0.11.0, zmiana w 1.0.3)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/widget.test.ts` („warianty w pasku”), `tests/unit/engine/variants.test.ts`. Ty: przy okazji.
- **Jak sprawdzić:** w dniu z zatwierdzoną granicą zacznij długą prośbę „Pilne” (np. 60 min), tak żeby plan nie mieścił
  się przed granicą. Kliknij „◆ warianty”, wybierz pierwszy wariant, potem „Cofnij”.
- **Oczekiwany efekt:** zaraz po prośbie w pasku stoi „◆ warianty”. Kliknięcie rozwija w pasku 2–3 warianty (np. „Skróć
  … o 45 min · koniec pracy 12:15”, „Przesuń … na jutro”, „Zostaw · przedłużenie 45 min”). Wybrany zmienia plan od razu
  (oś dnia), znacznik znika, a w pasku stoi „Przestawiono: … · Cofnij”. „Cofnij” przywraca plan. „Skróć … o N min”
  naprawdę przybliża koniec pracy (także gdy blok przed blokiem stałym się nie mieści i przeskakuje za niego – wtedy
  wariant tnie blok, który wyznacza koniec, i podaje faktyczne „o N min”); wariant, który końca nie poprawia, pokazuje
  prawdziwy koniec pracy (D340).
- **Nie przechodzi, gdy:**
  - wybrany wariant „Skróć …” nie zmienia końca pracy, choć dało się go poprawić;
  - znacznik pojawia się w trybie sesji albo zajęć (ma poczekać na ich koniec) albo wraca po zamknięciu;
  - panel otwiera się w osobnym oknie albo zabiera fokus;
  - plan nie zmienia się od razu albo „Cofnij” nie przywraca bloków.

#### E5b.6 „Zostaw” i „Przestaw plan” (0.11.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/widget.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** przy znaczniku wybierz „Zostaw”. Potem ⋯ → „Przestaw plan” – raz przy planie za granicą, raz przy
  planie, który się mieści.
- **Oczekiwany efekt:** „Zostaw” zamyka panel i znacznik, plan bez zmian. „Przestaw plan” otwiera warianty także bez
  znacznika; przy planie, który się mieści, pasek mówi „Plan się mieści – nie ma czego przestawiać.”.
- **Nie przechodzi, gdy:** „Zostaw” zmienia plan albo znacznik wraca dla tej samej przyczyny.

### E6c – ekrany rytuału (0.12.0)

#### E6c.1 Pierwszy dzień rytuału (0.12.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** zapis daty w `rd.json` `tests/fs/ritual.test.ts` („pierwszy dzień rytuału”). Ty: rzut oka.
- **Jak sprawdzić:** po aktualizacji do 0.12.0 popracuj chwilę; następnego ranka otwórz „Dziś”.
- **Oczekiwany efekt:** dni sprzed aktualizacji nie czekają rano na zamknięcie. Dzień instalacji ma wieczorem rytuał,
  a następnego ranka – jeśli go nie zamknąłeś – stoi w „Niezamkniętych dniach”. Na laptopie ta sama data (po jego
  aktualizacji).
- **Nie przechodzi, gdy:** rano czekają dni sprzed aktualizacji albo dzień instalacji nie ma rytuału.

#### E6c.2 Rytuał po końcu pracy – karta i „Rytuał” w pasku (0.12.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/screens.spec.ts` („rytuał zamknięcia”), wiersze `tests/unit/engine/ritual.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** kliknij „Koniec pracy”. Spójrz na pasek i na „Dziś”; kliknij w pasku „Rytuał”.
- **Oczekiwany efekt:** w pasku stoi cicha pozycja „Rytuał” (bez kropki); kliknięcie otwiera okno na karcie „Rytuał
  zamknięcia”. Wiersze stoją jedną listą po godzinach dnia (np. „Koniec pracy o 16:45”, „Sesja 14:00–17:00 niezaczęta ·
  Odbył się · Odwołany”), przy wierszach ze ✓ – „skutek: …”. Pod listą: odczuwany koszt, niezrobione, „Szkic jutra”,
  „Zamknij dzień”.
- **Nie przechodzi, gdy:**
  - „Rytuał” w pasku ma kropkę albo pokazuje się przed końcem pracy albo w ciszy nocnej (w „Odcinam się” ma być);
  - wiersze są w grupach zamiast po godzinach;
  - kliknięcie wyboru nie zapisuje się (wiersz nie znika albo nie zmienia się na „wybrane”).

#### E6c.3 „Zamknij dzień” z wierszami bez wyboru (0.12.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/screens.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** zostaw jeden wiersz bez wyboru i kliknij „Zamknij dzień”, potem „Wróć”, potem znów „Zamknij dzień”
  i „Zamknij dzień” w potwierdzeniu.
- **Oczekiwany efekt:** najpierw „1 wiersz bez wyboru · zostaną jak zapisano · Wróć · Zamknij dzień”; „Wróć” wraca do
  listy; po potwierdzeniu karta mówi „dzień zamknięty o …”, a „Rytuał” znika z paska.
- **Nie przechodzi, gdy:** dzień zamyka się od razu mimo wierszy bez wyboru albo po zamknięciu „Rytuał” zostaje w pasku.

#### E6c.4 Odczuwany koszt (0.12.0, zmiana w 1.0.4)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/ritual.test.ts` („odczuwany koszt”), `tests/web/h2-pressed.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w rytuale przy kategorii kliknij „ciężej”, potem „jak zwykle”.
- **Oczekiwany efekt:** wiersz dla każdej kategorii dnia z jej czasem; wybrany przycisk ma kolor lampki (ramka, tło,
  tekst), także z kursorem na nim, i zostaje po ponownym otwarciu – liczy się ostatni wybór.
- **Nie przechodzi, gdy:** brak kategorii z dnia, wybrany przycisk nie różni się od niewybranych albo wybór nie zostaje.

#### E6c.5 Rano: niezamknięte dni (0.12.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** zamknięcie dnia `tests/fs/ritual.test.ts`. Ty: rzut oka przez kilka poranków.
- **Jak sprawdzić:** nie zamykaj wieczorem dnia; rano otwórz „Dziś”. Wypróbuj kolejno „Popraw” (zamknij tam dzień),
  innego ranka „Jak zapisano”, „Wolne” albo „Nie pamiętam”.
- **Oczekiwany efekt:** przed planem porannym karta „Niezamknięte dni” z dniem, jego „Jak zapisano – skutek: …” i
  przyciskami; „Koniec pracy o … ✓”, gdy koniec pracy nie był potwierdzony. „Popraw” otwiera rytuał tamtego dnia, a po
  „Zamknij dzień” wracasz do dzisiejszego planu. Gdy po końcu pracy został czas do wyjaśnienia, obok jest „Pracowałem do …”.
  Wczoraj zamknięty, a po zamknięciu coś doszło: jedna linia „… po zamknięciu 1 wiersz czeka – zostaną jak zapisano ·
  Popraw”. „Pomiń” chowa kartę.
- **Nie przechodzi, gdy:** dzień zamknięty dalej stoi w karcie albo „Popraw” nie wraca do dzisiejszego planu.

### E6d – „Dane”: eksport CSV i kopie (0.13.0)

#### E6d.2 Kopia – wybrane rekordy (0.13.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/screens.spec.ts`, `tests/fs/restore.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** zmień notatkę prośby, potem Ustawienia → „Dane” → przy wczorajszej kopii „Wybrane rekordy…” → zaznacz
  tę prośbę → „Przywróć zaznaczone”.
- **Oczekiwany efekt:** lista rekordów nazwanych jak w aplikacji („Ustawienia”, szablony, „Prośba: … (osoba, dodana …)”,
  „Plan dnia 27.10.2026” – dni i prośby od najnowszych), bez identyfikatorów i nazw plików; po przywróceniu prośba ma
  notatkę z kopii, a w Historii jest też wersja sprzed przywrócenia. Rekord taki sam jak w kopii – komunikat „był już
  taki jak w kopii”, nie „przywrócono”.
- **Nie przechodzi, gdy:** na liście widać nazwy plików albo identyfikatory, poprzednia wersja znika z Historii albo
  komunikat mówi o przywróceniu, którego nie było.

### E7a – logika E7, część 1 (regulamin gry pod spodem)

#### E7a.1 Aktualizacja do 0.8.0 (0.8.0)
- [x] Zastąpione 22.12.2026 – D322 (0.14.0) – ekrany gry; ścieżka aktualizacji 0.8.0 historyczna (odbiór maszynowy T6267, D1093)
- **Automatycznie:** ścieżki aktualizacji sprawdza CI na Windows (`tests/update/update-paths.spec.ts`), regulamin gry –
  `tests/unit/engine/game.test.ts`, `tests/fs/game.test.ts` i test skali. Ty: rzut oka.
- **Jak sprawdzić:** aktualizacja przychodzi sama w nocy albo Ustawienia → Aktualizacje → „Zainstaluj teraz”; otwórz
  okno główne.
- **Oczekiwany efekt:** baner „Co nowego w wersji 0.8.0” z trzema punktami; ostatni mówi, że gra, pokój i kasety pojawią
  się w jednej z następnych wersji. Dane jak przed aktualizacją, okno i pasek bez zmian, nigdzie nut ani passy.
- **Nie przechodzi, gdy:**
  - po instalacji aplikacja się nie uruchamia albo pokazuje baner „nie udała się” / „nie dokończyła się”;
  - „Co nowego” pokazuje starszą wersję;
  - gdziekolwiek w oknie albo pasku pojawiają się nuty, passa, pokój albo status dnia.

#### E7a.2 Nowy blok i „Wymień” w „Dziś” działają jak dotąd (0.8.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** zdarzenie wymiany z okna sprawdza `tests/fs/game.test.ts`, nutę za wymianę
  `tests/unit/engine/game.test.ts`, „Zatwierdź plan” i „Dodaj bez wymiany” – E2E okna „Dziś”; samo kliknięcie
  „Wymień” – tylko Ty, rzut oka.
- **Jak sprawdzić:** rano zatwierdź plan („Zatwierdź plan” w planie porannym). Potem dodaj w „Dziś” blok pracy, który
  nie mieści się przed granicą (np. „Inne obowiązki” 60 min wieczorem) i w oknie wymiany kliknij „Wymień”. Drugi raz
  dodaj zwykły blok, który się mieści.
- **Oczekiwany efekt:** jak w wersji 0.7.0 – nowy blok jest w planie, ustępujące bloki są zaparkowane (licznik
  przeniesień +1); blok, który się mieści, dodaje się bez okna wymiany. „Zatwierdź plan” w planie porannym działa jak
  dotąd.
- **Nie przechodzi, gdy:**
  - „Wymień” albo „Dodaj” kończy się komunikatem „Nie zapisano …” albo blok nie pojawia się w planie;
  - ustępujący blok nie jest zaparkowany po „Wymień”;
  - okno wymiany pojawia się przy bloku, który mieści się przed granicą;
  - „Zatwierdź plan” kończy się komunikatem o błędzie albo granica zostaje propozycją.

### E7b – logika E7, część 2 (pokój, kasety, „Strona B”, kalibracja pod spodem)

#### E7b.1 Aktualizacja do 0.9.0 (0.9.0)
- [x] Zastąpione 22.12.2026 – D322 (0.14.0) – ekrany gry; aktualizacja 0.9.0 historyczna (odbiór maszynowy T6267, D1093)
- **Automatycznie:** ścieżki aktualizacji sprawdza CI na Windows (`tests/update/update-paths.spec.ts`); pokój, kasety,
  święta, „Strona B” i kalibrację – `tests/unit/engine/progress.test.ts`, `sideB.test.ts`, `calibration.test.ts`,
  `tests/fs/game.test.ts` i test skali. Ty: rzut oka.
- **Jak sprawdzić:** aktualizacja przychodzi sama w nocy albo Ustawienia → Aktualizacje → „Zainstaluj teraz”; otwórz
  okno główne; popracuj zwykle z paskiem przez godzinę.
- **Oczekiwany efekt:** baner „Co nowego w wersji 0.9.0” z czterema punktami; ostatni mówi, że ekrany gry, „Strony B”
  i przeglądu kalibracji pojawią się w jednej z następnych wersji. Okno, pasek i powiadomienia jak w 0.8.0.
- **Nie przechodzi, gdy:**
  - po instalacji aplikacja się nie uruchamia albo pokazuje baner „nie udała się” / „nie dokończyła się”;
  - „Co nowego” pokazuje starszą wersję;
  - pasek albo okno pokazują pokój, kasetę, „Stronę B” albo cokolwiek o kalibracji;
  - pasek przestaje się odświeżać (stoi na starej godzinie) albo w `main.log` są nowe błędy przy pracy z paskiem.

### E7c – ekrany gry, część 1: pokój, nagłówek „Dziś”, świętowanie (0.14.0)

#### E7c.1 Gra od jutra po aktualizacji (0.14.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/ritual.test.ts` („pierwszy dzień gry”), `tests/fs/game.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** po aktualizacji do 0.14.0 otwórz „Pokój” w menu bocznym; następnego dnia zajrzyj tam znowu.
- **Oczekiwany efekt:** w dniu aktualizacji pokój mówi, od kiedy gra liczy dni (jutro – dzień instalacji jest poza
  grą); ta sama data na laptopie. W dniu aktualizacji nagłówek „Dziś” już pokazuje „Passa 0 · 0 nut”; od jutra liczby
  rosną.
- **Nie przechodzi, gdy:** gra liczy już dzień instalacji, laptop pokazuje inną datę startu albo w nagłówku widać grę,
  choć moduł „Gra” jest wyłączony.

#### E7c.3 Pokój (0.14.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/screens.spec.ts` („gra”), `tests/web/game-text.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** menu boczne → „Pokój”; przełącz „Animacje” w Ustawieniach.
- **Oczekiwany efekt:** ilustracja – okno z deszczem, biurko z lampką, roślina, półka z kasetami; elementy odblokowane
  nutami zamrożonych dni (pierwsza płyta przy 30 nutach); pod nią „Następny: … – jeszcze N nut”, statusy ostatnich dni
  („dotrzymany”, „bez danych”, „dzień ochronny”, „niedotrzymany”, „poza grą”, dni otwarte „· w toku”) i kasety
  zamkniętych tygodni w kolorze pory roku z tygodniem, ulubioną regeneracją i naklejką z nutą przy co najmniej 70%
  dni dotrzymanych. Bez „Animacji” deszcz i światło lampki stoją.
- **Nie przechodzi, gdy:** element znika po odblokowaniu, nuty „w toku” odblokowują element, deszcz rusza się mimo
  wyłączonych „Animacji” albo coś w pokoju brzmi jak wyrzut.

#### E7c.4 Świętowanie (0.14.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/screens.spec.ts` („gra”), `tests/fs/game.test.ts` („świętowanie raz”). Ty: przy
  okazji (passa 7 dni albo nowy element pokoju).
- **Jak sprawdzić:** gdy zamrozi się 7. dotrzymany dzień z rzędu albo dzień, który odblokuje element, otwórz okno główne.
- **Oczekiwany efekt:** nakładka na okno główne „Passa 7 dni” albo „Nowe w pokoju: …”, najwyżej 5 s, bez błysków,
  znika po dowolnym klawiszu albo kliknięciu i nie wraca; czeka na otwarcie okna i nie pojawia się w trybach ciszy,
  nocą ani w „Odcinam się”.
- **Nie przechodzi, gdy:** nakładka wraca po zamknięciu, pojawia się w czasie sesji albo „Odcinam się”, miga albo
  trwa dłużej niż 5 s.

### E7d – ekrany gry, część 2: „Strona B” i przegląd kalibracji (0.15.0)

#### E7d.1 „Strona B tygodnia” w poniedziałek (0.15.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/side-b-calibration.test.ts`, `tests/e2e/screens.spec.ts` (w poniedziałek). Ty: rzut oka
  w poniedziałek rano.
- **Jak sprawdzić:** w poniedziałek otwórz „Dziś” – plan poranny.
- **Oczekiwany efekt:** pierwsza jest tabela „Strona B tygodnia” minionego tygodnia (daty od poniedziałku do niedzieli)
  z kolumnami „ten tydzień” i „poprzedni” oraz neutralną strzałką przy „Odcinam się”, sygnałach, granicach, projektach
  i przesunięciach pory snu; niżej bez strzałek: komputer po końcu pracy, po porze snu, regeneracja, prośby według osób.
  Gdy niedziela nie jest zamrożona – „wstępna”. Miara z dni z wyłączonym modułem – „brak pomiaru”. „Dalej” przechodzi do
  pytań o objawy i tabela nie wraca tego dnia (także na laptopie).
- **Nie przechodzi, gdy:** tabela pojawia się w inny dzień niż poniedziałek, coś jest pokolorowane jak ocena, zamiast
  „brak pomiaru” stoi 0 albo po „Dalej” tabela wraca.

### E8a – poprawki silnika dnia po przeglądzie E8 (0.16.0)

#### E8a.1 Pauza ostatniego bloku pracy i „Koniec pracy?” (0.16.0, zmiana w 1.0.1)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/work-end.test.ts`, `tests/unit/engine/timer.test.ts` („Koniec pracy?”). Ty: rzut
  oka przy zwykłej pracy.
- **Jak sprawdzić:** w ostatnim bloku pracy dnia kliknij „Pauza” i odejdź na kwadrans; innego dnia skończ ostatni blok
  pracy przez „Dalej” na „Dalej?”.
- **Oczekiwany efekt:** po pauzie pasek od razu ma „Koniec pracy”, a przez 15 min także „Wznów · Zaparkuj”; „Koniec
  pracy?” pojawia się dopiero po 15 min (wznowienie wcześniej – pytania nie ma), także gdy wcześniej tego dnia inny blok
  pracy skończył się sam. Po „Dalej” na „Dalej?” ostatniego bloku „Koniec pracy?” przychodzi 15 min później; „Tak”
  potwierdza koniec w chwili końca bloku.
- **Nie przechodzi, gdy:** „Koniec pracy?” pada od razu po pauzie albo po „Dalej” albo nie przychodzi wcale po 15 min
  pauzy, po wznowieniu w ciągu 15 min karta rytuału albo „Rytuał” w pasku pokazuje koniec pracy w chwili pauzy, albo
  „Tak” zapisuje koniec 15 min za późno.

#### E8a.2 „Koniec pracy” przy zapauzowanym bloku (0.16.0, zmiana w 1.0.1)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/work-end.test.ts` („Koniec pracy” przy zapauzowanym bloku). Ty: rzut oka.
- **Jak sprawdzić:** zapauzuj blok pracy (albo zacznij przerwę z paska) i od razu kliknij „Koniec pracy” w pasku.
  Sprawdzaj bez stałego bloku pracy później w planie – przy nim „Koniec pracy” jest tylko przerwą (D216). Innego dnia
  zostaw zapauzowany blok pracy do wieczora i zamknij dzień rytuałem.
- **Oczekiwany efekt:** „Koniec pracy” jest w pasku od razu po pauzie. Po kliknięciu pasek nie pokazuje już „Wznów ·
  Zaparkuj” zapauzowanego bloku ani „Koniec pracy?”; koniec pracy stoi w chwili pauzy, a na liście działań
  automatycznych jest zakończenie bloku z „Cofnij”. Po zamknięciu dnia zapauzowany blok też jest zakończony (z „Cofnij”
  na liście działań automatycznych) – także w dniu z pominiętą sesją – a „Koniec pracy” ani „Koniec pracy?” już nie
  wracają.
- **Nie przechodzi, gdy:** przy zapauzowanym bloku nie ma „Koniec pracy”, „Koniec pracy” bez bloku na pierwszym planie
  jest widoczne, choć blok pracy biegnie w tle albo przerwała go trwająca prośba, zapauzowany blok wisi dalej z kropką
  (także po zamknięciu dnia), pada „Koniec pracy?” albo rytuał pokazuje koniec pracy wcześniejszego bloku.

#### E8a.3 „Odcinam się” i praca po „Wracam” (0.16.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/work-end.test.ts`, `tests/unit/engine/day-rules-e8.test.ts` (zajęcia zdalne).
  Ty: rzut oka, gdy się zdarzy.
- **Jak sprawdzić:** w trakcie pracy „Odcinam się”, po „Wracam” przed granicą zacznij blok pracy albo journaling.
- **Oczekiwany efekt:** to była przerwa – koniec pracy (rytuał, „Koniec pracy?”) jest dopiero po tej późniejszej pracy,
  journaling liczy się jako praca, nie projekt. Zajęcia zdalne, które trwały w czasie „Odcinam się”, nie liczą się wtedy
  do budżetu, a po „Wracam” biegną od tej chwili.
- **Nie przechodzi, gdy:** rytuał pokazuje koniec pracy w chwili „Odcinam się”, journaling po „Wracam” zmniejsza pulę
  projektów albo zajęcia zaczynają się wstecz od planowanej godziny.

#### E8a.4 Analiza tygodniowa i „Dalej” (0.16.0)
- [x] Zastąpione 22.12.2026 – D467 – bez oznaczeń i drugiej zmiany (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/unit/engine/day-rules-e8.test.ts` („Dalej” i bloki czekające na „Zacznij”). Ty: rzut oka
  w sobotę.
- **Jak sprawdzić:** w sobotę skończ blok przed analizą tygodniową przez „Dalej”.
- **Oczekiwany efekt:** „Dalej” nie zaczyna analizy – pasek pokazuje jej linię „Zacznij · Odwołaj” o jej godzinie.
- **Nie przechodzi, gdy:** analiza zaczyna się po „Dalej” przed swoją godziną.

### E8b – poprawki danych i zegarów po przeglądzie E8 (0.17.0)

#### E8b.1 Folder danych znika w trakcie pracy (0.17.0, zmiana w 1.0.5)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/folder.test.ts` („folder danych znika w trakcie pracy”, „folder pod inną nazwą: okno
  widzi znane wersje…”), `tests/fs/widget.test.ts` („folder danych pod inną nazwą…”). Ty: tylko jeśli chcesz – na
  folderze testowym, nigdy na prawdziwym.
- **Jak sprawdzić:** przy działającej aplikacji zmień nazwę folderu danych w Eksploratorze. W ciągu minuty kliknij
  w pasku („Start” albo „Pauza”), w oknie dodaj blok („+ Blok”), potem przywróć nazwę.
- **Oczekiwany efekt:** pasek przez cały czas ma przyciski (nie „Dnia nie da się teraz policzyć”), kliknięcie i blok
  przechodzą bez „Nie zapisano”, w oknie „N zmian zapisze się po powrocie folderu danych”; w miejscu starej nazwy nie
  powstaje nowy folder; po przywróceniu nazwy kliknięcia i blok są w folderze, a dzień ma swoje ustawienia (nie domyślne).
- **Nie przechodzi, gdy:** pasek traci przyciski, zmiana kończy się „Nie zapisano … nieczytelny”, pod starą nazwą
  pojawia się nowy folder z `.presence` albo `log`, albo po przywróceniu zmian nie ma lub dzień ma inne ustawienia niż
  Twoje.

### E8d – poprawki ekranów po przeglądzie E8 (0.19.0)

#### E8d.1 Szybkie zmiany bloku, kroki rutyny i liczniki próśb (0.19.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/window-edits.test.ts`, `tests/e2e/screens.spec.ts` (↑ w rutynie), `tests/web/screens-e8.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” zaznacz blok z szablonu, wpisz nową długość i od razu kliknij „stały”; w Rutynach kliknij ↑
  przy drugim kroku; po prośbie „Zrobione teraz” z paska otwórz ekran Prośby.
- **Oczekiwany efekt:** blok ma nową długość i jest stały, bez baneru „spotkała się ze zmianą z innego komputera”; krok
  przechodzi na górę i zostaje tam po przejściu na inny ekran; „Dziś” w licznikach pokazuje prośbę z jej minutami.
- **Nie przechodzi, gdy:** pojawia się pytanie o zmianę z innego komputera, jedna z dwóch zmian znika, kolejność kroków
  wraca albo licznik „Dziś” stoi na 0 po prośbie z paska.

#### E8d.2 „Przedłuż” krokami ±15 min i podwójne „Dalej” na pasku (0.19.0, zmiana w 1.0.3)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/widget.test.ts` (kroki, podwójne „Dalej” z kliknięciem paska, „Dalej” po cofnięciu zegara
  przez Windows), `timer.test.ts` („+15” po „Dodaj bez wymiany”). Ty: przy końcu bloku po granicy.
- **Jak sprawdzić:** pod koniec bloku po granicy kliknij na pasku pulpitu „Przedłuż” → +15 i potem „+15” obok kosztu;
  innym razem kliknij dwa razy szybko „Dalej”.
- **Oczekiwany efekt:** koszt zmienia się na „Przedłuż +30 …”, „Potwierdź” przedłuża o 30 min; podwójne „Dalej” kończy
  tylko bieżący blok i zaczyna następny. Blok dodany przez „Dodaj bez wymiany” też pokazuje koszt „Przedłuż” ponad swoją
  planowaną długość.
- **Nie przechodzi, gdy:** obok kosztu nie ma −15 / +15, potwierdzenie przedłuża o 15 min albo podwójne „Dalej” kończy też
  następny blok.

#### E8d.3 Sesje i kalendarz w Ustawieniach (0.19.0)
- [x] Zastąpione 22.12.2026 – D511 – sesje w szablonach (sekcja „Sesje” poza Ustawieniami) (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/web/screens-e8.test.ts` (sesja, „od daty”), `tests/e2e/screens.spec.ts` (kalendarz). Ty: rzut oka.
- **Jak sprawdzić:** w Ustawieniach wpisz początek sesji NY późniejszy niż jej koniec; usuń sesję i kliknij „Cofnij”;
  w Kalendarzu zaznacz dziś i kliknij typ.
- **Oczekiwany efekt:** sesja zostaje, a jej koniec przesuwa się o tyle samo; po „Cofnij” sesja wraca z blokami
  zakotwiczonymi w szablonach; kalendarz mówi, że dzisiejszy typ zmienisz w „Dziś”, i nie zmienia komórki.
- **Nie przechodzi, gdy:** sesja znika z listy, po „Cofnij” bloki „po sesji” nie wracają albo dzisiejsza komórka
  zmienia kolor na nowy typ.

### E8e – funkcje D325, część 1a (0.20.0)

#### E8e.2 Bez folderu danych – neutralny pasek, bez Próby (0.20.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/smoke.spec.ts` („bez folderu danych”, menu bez Próby), `tests/fs/widget.test.ts`. Ty:
  rzut oka po starcie Windows, zanim OneDrive udostępni folder (gdy się zdarzy).
- **Jak sprawdzić:** spójrz na menu boczne i menu ikony w zasobniku; przy starcie bez dostępnego folderu (OneDrive jeszcze
  nie gotowy) albo bez wybranego folderu – na pasek.
- **Oczekiwany efekt:** w menu nie ma „Próba”. Gdy folder danych jest wybrany, ale niedostępny, pasek pokazuje
  „Folder danych jest teraz niedostępny – ponawiam · Otwórz okno”; „Brak folderu danych · Otwórz okno” tylko wtedy, gdy
  żaden folder nie jest wybrany. Bez folderu pasek nie ma bloku ani odliczania; „Otwórz okno” otwiera okno główne.
- **Nie przechodzi, gdy:** gdziekolwiek jest „Próba”, bez folderu pasek odlicza „Analiza tygodnia” albo pokazuje inne
  przyciski niż „Otwórz okno”; przy wybranym, ale niedostępnym folderze pasek pisze „Brak folderu danych”.

### E8f – funkcje D325, część 1b (0.21.0)

#### E8f.2 Linie paska: kotwica, „zostaje”, „nie przedłużono”, „Pracowałem do teraz” (0.21.0, zmiana w 1.0.1)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/widget-view.test.ts` („linie chwil dnia”), `tests/unit/engine/explain.test.ts`.
  Ty: rzut oka, gdy się zdarzą.
- **Jak sprawdzić:** po końcu bloku, do którego jest zakotwiczony inny, spójrz na pasek; kliknij „Koniec pracy” przy
  sesji NY później w planie; po końcu sesji z planu (bez „Przedłuż”) spójrz na pasek przez 30 min; po bloku pracy bez
  odpowiedzi na „Dalej?” przez 15 min pracuj w innym programie (okno Regulated Day nie liczy się jako użycie), potem
  kliknij „Koniec pracy” – przycisk jest w pasku od razu po samoczynnym końcu bloku. „Koniec pracy” przy sesji NY
  sprawdź też zaraz po starcie krótkiego bloku pracy (w tej samej minucie).
- **Oczekiwany efekt:** „<blok> · Zacznij · Zaparkuj · Koniec pracy” z kropką (bez kropki, gdy coś biegnie); „Sesja NY
  o 14:00 zostaje · Odwołaj” (od 1.0.4 nazwa „Sesja NY”, D338; druga zmiana nigdy) – także po bloku zakończonym tym
  kliknięciem w minucie jego startu; „Sesja NY – nie przedłużono · Przedłuż” (koszt jako „Przedłuż +15” z ±15); „Koniec pracy o 17:30 · Pracowałem do 18:30”. „Pracowałem
  do …” nie wraca po czasie sprzed późniejszej pracy.
- **Nie przechodzi, gdy:** którejś linii brak, jej przycisk nic nie robi, po samoczynnym końcu bloku nie ma „Koniec
  pracy”, „zostaje · Odwołaj” wraca po pracy, która przyszła po „Koniec pracy”, albo „Koniec pracy o 09:30 · Pracowałem
  do …” pojawia się mimo późniejszej pracy.

### E8g – funkcje D325, część 2a (0.22.0)

#### E8g.1 Odhaczanie rutyny w pasku i w „Dziś” (0.22.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/routine-check.test.ts`, `tests/fs/widget.test.ts` („rutyna w pasku”),
  `tests/e2e/screens.spec.ts` („rutyny (D328)”). Ty: rano po porannej rutynie.
- **Jak sprawdzić:** w planie dnia blok kategorii „Rutyny” z wybraną rutyną (dwie wersje); po jej czasie wróć do
  komputera. W pasku kliknij „Kroki ▸”, wybierz „gorsze dni”, odhacz krok i „✓ Zapisz zaznaczone”; drugiego dnia
  odhacz na karcie w „Dziś” („✓ Wszystkie”).
- **Oczekiwany efekt:** pasek: „Rutyna poranna · ✓ Wszystkie · Kroki ▸ · gorsze dni” (bez kropki); w „Dziś” karta
  z tymi samymi krokami i wyborem wersji; zapis w jednym miejscu zamyka oba, karta daje „Cofnij”.
- **Nie przechodzi, gdy:** linii albo karty nie ma, zapis nie zamyka drugiego miejsca, „Kroki ▸” nic nie rozwija
  albo linia wisi w pasku dłużej niż 3 h po rutynie.

#### E8g.2 Rytuał w dniu, w którym praca się nie zaczęła (0.22.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/ritual.test.ts` („kiedy rytuał”). Ty: przy okazji takiego dnia.
- **Jak sprawdzić:** dzień z pracą w planie, której nie zaczynasz; po planowanym końcu ostatniego bloku pracy spójrz na
  „Dziś” i pasek.
- **Oczekiwany efekt:** karta rytuału w „Dziś” i „Rytuał” w pasku, jak po „Koniec pracy” (D329).
- **Nie przechodzi, gdy:** rytuału nie ma do końca dnia albo pojawia się przed planowanym końcem tej pracy.

#### E8g.3 Kopia dnia na dziś i dni minione z ostrzeżeniem (0.22.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/screens-022.test.ts` („kopia dnia”). Ty: rzut oka.
- **Jak sprawdzić:** „Skopiuj ten dzień do…”, zaznacz dziś i dzień w przyszłości, „Skopiuj”.
- **Oczekiwany efekt:** zamiast kopii ostrzeżenie „Kopia zastąpi plan dnia, który już trwał (…)” z „Kopiuj mimo to”
  i „Tylko dni po dziś (1)”; same dni po dziś – bez ostrzeżenia (D330).
- **Nie przechodzi, gdy:** kopia na dziś idzie bez ostrzeżenia albo „Tylko dni po dziś” kopiuje też dziś.

### E8h – funkcje D325, część 2b: komputery i synchronizacja (0.23.0)

#### E8h.2 „Komputery” w Ustawieniach i „Zapomnij” (0.23.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/freeze.test.ts` („Zapomnij komputer”), `tests/web/computers.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** Ustawienia → „Komputery”; przy starym komputerze, którego już nie używasz, kliknij „Zapomnij”.
- **Oczekiwany efekt:** lista komputerów z „dane sprzed … s” albo „uśpiony – brak zmian od …”; po „Zapomnij” – „zapomniany –
  nic na niego nie czeka” i „Przywróć”; dni zamrażają się bez czekania 72 h na ten komputer.
- **Nie przechodzi, gdy:** listy nie ma, „Zapomnij” nic nie zmienia albo ten komputer da się zapomnieć.

### E8k – brzegi przed 1.0, część 2: ekrany (0.26.0)

#### E8k.1 „Cofnij zatwierdzenie” w planie porannym (0.26.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/timer.test.ts` (A6-11). Ty: rzut oka rano.
- **Automatycznie także:** `tests/e2e/screens.spec.ts` (cofnięcie i ponowne zatwierdzenie od razu).
- **Jak sprawdzić:** w planie porannym kliknij „Zatwierdź plan”, potem „Cofnij zatwierdzenie” i od razu znowu „Zatwierdź
  plan”.
- **Oczekiwany efekt:** po cofnięciu nagłówek karty mówi „do zrobienia”, wraca „Propozycja granicy … Zatwierdź plan”;
  ponowne zatwierdzenie działa od razu jak pierwsze.
- **Nie przechodzi, gdy:** nagłówek dalej mówi „zatwierdzony”, „Cofnij” w pasku i w oknie dają różny stan albo plan
  zatwierdza się sam przy starcie pierwszego bloku pracy.

#### E8k.2 Nowy blok: szkic po innym ekranie, Ctrl N w wolnym miejscu, okna i Tab (0.26.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/screens-026.test.ts` (A6-17, A6-21), `tests/unit/engine/e3-plan.test.ts` (A6-24).
- **Jak sprawdzić:** w czasie bloku naciśnij Ctrl N; zmień w panelu długość i notatkę, przejdź Ctrl 2 do Kalendarza
  i wróć Ctrl 1. Otwórz „Przenieś na…” przy bloku i naciskaj Tab, potem Esc.
- **Oczekiwany efekt:** szkic stoi po trwającym bloku (nie na nim) i po powrocie ma Twoje zmiany; w oknie „Przenieś
  na…” Tab krąży tylko po jego polach i przyciskach, po Esc fokus wraca na „Przenieś na…”; Ctrl N przy otwartym oknie
  nic nie robi.
- **Nie przechodzi, gdy:** szkic znika po zmianie ekranu, Ctrl N stawia blok na trwającym, Tab wychodzi pod okno albo
  Esc zamyka coś pod oknem.

#### E8k.3 Godzina w rytuale: błędny tekst i odcinek „nie odpoczynek” (0.26.0, zmiana w 1.0.4)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/screens-026.test.ts` (A6-14, A8-09), `tests/unit/engine/ritual.test.ts` (A2-05, A2-08),
  `tests/web/field-error.test.ts`, `screens.spec.ts` (komunikat pod polem pobudki, D347).
- **Jak sprawdzić:** w rytuale kliknij „Pracowałem do …”, wpisz „25:30”, kliknij „Zapisz”; potem „zaznacz odcinek” z
  godzinami od rana do wieczoru.
- **Oczekiwany efekt:** po „25:30” komunikat błędu – w rogu okna i pod polem, dopóki wartość jest błędna (D347; tak samo
  w każdym polu aplikacji, np. pobudka 13:00 w „Dziś”) – i nic się nie zapisuje (także po drugim „Zapisz”), a po poprawnej
  godzinie – także tej samej, co była – „Zapisz” działa; odcinek od rana jest odrzucony z komunikatem „tylko wieczór od
  końca pracy albo czas „Odcinam się””, odcinek wieczoru się zapisuje; dzień z prośbami „zrobione teraz” ma wiersz
  odczuwanego kosztu „Prośby domowe”.
- **Nie przechodzi, gdy:** po błędnej godzinie zapisuje się godzina początkowa wiersza, „Zapisz” zostaje zablokowane po
  poprawnej godzinie, regeneracja sprzed końca pracy znika albo nie ma wiersza „Prośby domowe”.

### E8l – ekrany po decyzjach z odbioru w maszynie (1.0.4)

#### E8l.1 Nazwy sesji „Sesja NY”, „Sesja Londyn” (1.0.4)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/session-names.test.ts` (nazwa, CSV, pasek), `tests/fs/widget.test.ts` (powiadomienie).
  Ty: rzut oka.
- **Jak sprawdzić:** w dniu z sesją NY spójrz na pasek, oś w „Dziś”, powiadomienie 5 min przed startem, rytuał i eksport
  CSV (kolumna „Blok”). Porównaj z blokiem drugiej zmiany.
- **Oczekiwany efekt:** blok z warstwy sesji wszędzie nazywa się „Sesja NY” (powiadomienie „Sesja NY o HH:MM”); druga
  zmiana i blok kategorii „Sesja tradingowa” dodany ręcznie zostają „Sesja tradingowa” (D338).
- **Nie przechodzi, gdy:** gdzieś blok sesji nazywa się „Sesja tradingowa” albo druga zmiana dostaje nazwę sesji.

#### E8l.2 „Start” posiłku przy biegnącej pracy pauzuje pracę (1.0.4)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/timer.test.ts` (D335). Ty: rzut oka.
- **Jak sprawdzić:** przy biegnącym bloku pracy kliknij „Start” posiłku (albo innego bloku życia i opieki); po posiłku
  spójrz na pasek. Innym razem przy biegnącym bloku pracy zacznij inny blok pracy.
- **Oczekiwany efekt:** posiłek zaczyna się, a praca pauzuje – po posiłku pasek pokazuje „Wznów: <blok pracy>” (D335).
  Start innego bloku pracy dalej kończy biegnący.
- **Nie przechodzi, gdy:** posiłek kończy blok pracy albo po posiłku nie ma „Wznów”.

#### E8l.3 „Usuń” przy zaczętym bloku (1.0.4)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/window-edits.test.ts` (D336), `timer.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** zacznij blok, w „Dziś” otwórz jego panel i kliknij „Usuń”; potem „Cofnij” w toaście.
- **Oczekiwany efekt:** blok kończy się w tej chwili i znika z planu, a jego przebieg do tej chwili zostaje na osi jako
  „poza planem” i liczy się do budżetu; toast „Usunięty: … · Cofnij”, a „Cofnij” przywraca blok w planie i biegnący (D336).
- **Nie przechodzi, gdy:** blok dalej biegnie po „Usuń”, przebieg znika z osi albo „Cofnij” nie przywraca bloku.

#### E8l.5 Numer wersji w Ustawieniach (1.0.4)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/smoke.spec.ts` (`identity`). Ty: rzut oka.
- **Jak sprawdzić:** otwórz Ustawienia i znajdź „Wersja aplikacji”.
- **Oczekiwany efekt:** „Wersja aplikacji: 1.0.4 · zainstalowana” (numer bieżącej wersji, D344).
- **Nie przechodzi, gdy:** zamiast numeru jest samo „zainstalowana” albo inny numer niż w Aktualizacjach.

### E8n – poprawki po ciągu F (1.0.9–1.0.10)

#### E8n.1 Usunięta zaczęta sesja zostaje „Sesja NY” (1.0.9)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/session-names.test.ts` („nazwa bloku zdjętego z planu po starcie” – CSV,
  rytuał, pasek, starty z 1.0.8), `tests/web/removed-session.test.ts` (oś równa nazwom w CSV). Ty: rzut oka.
- **Jak sprawdzić:** zacznij sesję z warstwy sesji (np. „Sesja NY”), po chwili w „Dziś” otwórz jej panel i kliknij
  „Usuń”; spójrz na oś dnia, wieczorem na rytuał, w Ustawieniach → Dane wyeksportuj CSV.
- **Oczekiwany efekt:** przebieg do chwili „Usuń” stoi na osi jako „Sesja NY · poza planem”, w rytuale i w `bloki.csv`
  też „Sesja NY”, a na liście „zrobione automatycznie” w pasku – „Sesja NY …” (D338, T543). Ręcznie dodany blok
  „Sesja tradingowa” po „Usuń” zostaje „Sesja tradingowa”; usunięty zaczęty blok rutyny ma nazwę rutyny.
- **Nie przechodzi, gdy:** w którymś z tych miejsc usunięta sesja nazywa się „Sesja tradingowa” albo oś i CSV
  nazywają ten sam blok inaczej.

### E11 – import zjazdów z PDF (1.1.0)

#### E11.2 „Cofnij” i ponowny import (1.1.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/zjazdy.test.ts` („Cofnij”, ponowny import, zmiana po imporcie),
  `tests/unit/engine/zjazdy-day.test.ts`, `tests/e2e/zjazdy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** po zapisie kliknij „Cofnij” w toaście; wczytaj PDF jeszcze raz i zapisz; w jednym dniu zjazdu
  w Kalendarzu wybierz „Typ z tygodnia”.
- **Oczekiwany efekt:** „Cofnij” przywraca dni sprzed importu (typy i plan, także odpowiedź o analizie tygodniowej);
  ponowny import tego samego pliku mówi „bez zmian” albo zastępuje poprzedni; „Typ z tygodnia” zostawia zwykły dzień bez
  zajęć z PDF i bez przesuniętego dojazdu (T548).
- **Nie przechodzi, gdy:** po „Cofnij” zostają zajęcia albo typ zjazdu, ponowny import dubluje zajęcia, albo zwykły dzień
  ma zajęcia z PDF.

#### E11.3 Dzień zjazdu z importu – plan i dojazd (1.1.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/zjazdy-day.test.ts`, `tests/unit/engine/zjazd-blocks.test.ts` (D359).
  **Tylko Ty:** prawdziwy dzień zjazdu (21–22.11).
- **Jak sprawdzić:** rano w dniu zjazdu stacjonarnego (21.11) otwórz plan dnia; w dniu zdalnym (22.11) spójrz na
  maksimum i koniec pracy po zajęciach.
- **Oczekiwany efekt:** zajęcia z PDF jako bloki stałe „Przedmiot · forma” w godzinach z PDF (nie da się ich przeciągnąć
  na osi), zajęć z szablonu nie ma, dojazd kończy się o starcie pierwszych zajęć, a powrót zaczyna po ostatnich; pozostałe
  bloki szablonu (np. posiłek) są na miejscu. W dniu zjazdu zajęcia zdalne po maksimum przesuwają maksimum i nie są
  przedłużeniem (D359).
- **Nie przechodzi, gdy:** zajęcia z szablonu i z PDF są naraz, dojazd stoi w godzinach szablonu, posiłek zniknął,
  albo zajęcia zdalne po maksimum liczą się jako przedłużenie.

### E10 – horyzont: tydzień i cele miesięczne (1.2.0)

#### E10.1 Strona „Tydzień” (1.2.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/week.test.ts`, `tests/fs/horizon.test.ts`, `tests/web/week-layout.test.ts`,
  `tests/e2e/week.spec.ts`. Ty: rzut oka na prawdziwych danych.
- **Jak sprawdzić:** menu → „Tydzień” (Ctrl+3); spójrz na bieżący tydzień; strzałką przejdź tydzień wstecz i naprzód;
  kliknij kolumnę jednego dnia.
- **Oczekiwany efekt:** siedem kolumn pn–nd ze wspólną osią godzin; w dniach minionych bloki tak, jak było (niezaczęte
  przygaszone), dziś na żywo, w przyszłych – plan (także zjazdy z importu); nad kolumną typ dnia, granica (✓ / ✗ / „w
  toku” / „wolne” / „brak danych”) i regeneracja wobec minimum; kliknięcie otwiera plan dnia (D356, T553, T555).
- **Nie przechodzi, gdy:** brakuje dnia albo bloku, który jest w planie dnia, blok minionego dnia stoi w godzinach planu
  zamiast tych, w których biegł, albo kliknięcie nie otwiera dnia.

#### E10.2 Cele miesięczne na „Tygodniu” (1.2.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/goals.test.ts`, `tests/fs/horizon.test.ts`, `tests/e2e/week.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** na „Tygodniu” „Ustaw cele”: studia np. 40 h, regeneracja 20 dni, dyscyplina 15 sesji; po kilku dniach
  spójrz na postęp. Na drugim komputerze otwórz „Tydzień”.
- **Oczekiwany efekt:** trzy pozycje „x z y” (godziny, dni, sesje) bez oceny i kolorów kary, przy dyscyplinie
  „przedłużone: N · poza planem: N”; dopisek „wstępne” dla dziś i dni jeszcze niezamrożonych; te same cele na obu
  komputerach; wartość spoza zakresu – komunikat pod polem (D356, D360, T552, T554).
- **Nie przechodzi, gdy:** nauka po pracy nie liczy się do studiów, dzień bez obecności liczy się jako nieosiągnięte
  minimum, sesja zaczęta 5 min później jest „przedłużona”, albo cele różnią się między komputerami.

#### E10.3 Krok „Cele na <miesiąc>” w planie porannym (1.2.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/goals-step.test.ts`, `tests/e2e/week.spec.ts`. Ty: na początku grudnia (albo dziś, jeśli
  cele listopada nie są ustawione).
- **Jak sprawdzić:** otwórz plan poranny w miesiącu bez ustawionych celów; raz kliknij „Pomiń”, innego dnia „Zapisz”.
- **Oczekiwany efekt:** krok po „Stronie B”, przed objawami, z liczbami z poprzedniego miesiąca; „Pomiń” chowa go do
  końca miesiąca (także przy nieudanym zapisie – wtedy wraca jutro); po „Zapisz” cele są na „Tygodniu” (D360, T555).
- **Nie przechodzi, gdy:** krok blokuje dalsze kroki planu porannego, wraca po „Pomiń” w tym samym miesiącu albo pojawia się
  po ustawieniu celów.

### E12 – statystyki (1.3.0)

#### E12.1 Strona „Statystyki” (1.3.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/stats.test.ts`, `tests/fs/stats.test.ts`, `tests/web/stats-view.test.ts`,
  `tests/e2e/stats.spec.ts`. Ty: rzut oka na prawdziwych danych.
- **Jak sprawdzić:** menu → „Statystyki” (Ctrl+4); przełącz okres 4 tygodnie / 3 miesiące / od początku; przejrzyj cztery
  sekcje.
- **Oczekiwany efekt:** nota „dni zamrożone: N”; wzorce energii według pory dnia i dnia tygodnia oraz kategorie „ciężej”;
  trafność na kategorię („×1,29 · o 29% dłużej”, „jak w planie”); czas próśb na osobę; granice tygodniami; dzień
  z wyłączonym modułem – „brak pomiaru”; teksty bez ocen (D358, D362, T556–T558).
- **Nie przechodzi, gdy:** liczy się dzień niezamrożony (np. dziś), sekcja pokazuje błąd przy poprawnych danych, wykres
  granic ma nachodzące na siebie podpisy, albo tekst ocenia Ciebie zamiast opisywać czas.

#### E12.2 Skróty menu Ctrl+1…9 (1.3.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/smoke.spec.ts`, `stats.spec.ts`, `week.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w oknie głównym naciśnij po kolei Ctrl+1 … Ctrl+9 i Ctrl+,.
- **Oczekiwany efekt:** Dziś, Kalendarz, Tydzień, Statystyki, Prośby, Szablony, Rutyny, Pokój, Historia; Ctrl+, –
  Ustawienia (zaraz pod Historią w menu) (D361, D362).
- **Nie przechodzi, gdy:** skrót otwiera inną stronę niż ta na tej pozycji w menu.

### J1 – długość bloku przeciągnięciem krawędzi (1.4.0)

#### J1.1 Długość niezaczętego bloku krawędzią – „Dziś” i „Szablony” (1.4.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/day-axis.test.ts`, `tests/e2e/screens.spec.ts` („ekrany E3”). Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” najedź na dolną krawędź niezaczętego bloku z własną godziną (krawędź jaśnieje, kursor ↕),
  przeciągnij w dół o ok. pół godziny; potem górną krawędź w górę. To samo w „Szablonach” na bloku z godziną.
  Zwykłe kliknięcie bloku.
- **Oczekiwany efekt:** w trakcie podpowiedź „10:00–11:30 · 1 h 30 min”; zmiana co 5 min; dolna krawędź zmienia
  koniec, górna – start przy tym samym końcu; blok nie krótszy niż 5 min; pole „Długość” w panelu pokazuje nową
  długość, ostrzeżenia jak przy wpisaniu długości; kliknięcie bez ruchu otwiera blok (D365, D305).
- **Nie przechodzi, gdy:** krawędź przesuwa cały blok zamiast zmieniać długość, blok po puszczeniu wraca do starej
  długości, sesja, wykład albo zjazd ma uchwyt, albo kliknięcie bloku zmienia jego długość.

#### J1.2 Trwający blok – dolna krawędź, „Potwierdź · Anuluj” za granicą (1.4.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/resize.test.ts`, `tests/e2e/screens.spec.ts` („trwający blok (D365)”). Ty:
  rzut oka przy zwykłej pracy.
- **Jak sprawdzić:** w czasie biegnącego bloku pracy z godziną w planie przeciągnij jego dolną krawędź w dół (przed
  granicą), potem w górę; wieczorem, gdy blok kończy się blisko granicy – przeciągnij za granicę i puść, raz kliknij
  „Anuluj”, raz „Potwierdź”.
- **Oczekiwany efekt:** górnej krawędzi brak; koniec nie schodzi przed teraz (w górę do 5 min); do granicy zmiana od
  razu; za granicą podpowiedź z kosztem („Przedłuż +N: …”), po puszczeniu blok narysowany do nowego końca
  z „Potwierdź · Anuluj” przez 10 s – bez potwierdzenia nic się nie zmienia, z „Potwierdź” – przedłużenie z tym samym
  kosztem co „Przedłuż” w pasku. Sesja, wykład z planu, zjazd i druga zmiana – bez uchwytu (D365).
- **Nie przechodzi, gdy:** przeciągnięcie za granicę zmienia blok bez „Potwierdź”, koszt różni się od „Przedłuż”
  w pasku, krawędź w górę przedłuża blok, albo pasek „Potwierdź · Anuluj” zostaje w pustym miejscu osi.

### J2 – nowy blok kliknięciem w siatkę (1.5.0)

#### J2.1 Nowy blok kliknięciem i przeciągnięciem w „Tygodniu” (1.5.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/grid-create.test.ts`, `tests/web/week-new-block.test.ts`, `tests/e2e/week.spec.ts`.
  Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” kliknij puste miejsce w przyszłym dniu; zmień kategorię i „Dodaj”. Kliknij jeszcze raz
  w pusty dzień – sprawdź kategorię na starcie; zamknij „Anuluj”, Esc i kliknięciem obok. Przeciągnij po pustym miejscu
  przez trzy dni. Kliknij w dzień miniony. Kliknij nagłówek dnia i blok.
- **Oczekiwany efekt:** karta „Nowy blok · <dzień> <godzina>” obok dnia, na start ostatnio użyta kategoria i 60 min;
  „Dodaj” zapisuje blok w tym dniu o klikniętej godzinie (co 5 min); przeciągnięcie przez dni – karta „wt–cz 10:00–11:30”
  i osobny blok o tych godzinach w każdym dniu; dzień miniony – linia „Ten dzień już minął”, zapis możliwy; nagłówek
  i blok otwierają dzień; „Anuluj”, Esc i klik obok nic nie zapisują (D366, D371).
- **Nie przechodzi, gdy:** klik w pustą siatkę otwiera dzień zamiast karty, blok zapisuje się w innym dniu albo innej
  godzinie, przeciągnięcie przez dni tworzy jeden blok albo żaden, ponowne „Dodaj” dubluje bloki, albo zamknięcie bez
  „Dodaj” coś zapisuje.

#### J2.2 Nowy blok przeciągnięciem w „Dziś” i „Szablonach” (1.5.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/grid-create.test.ts`, `tests/e2e/week.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” przeciągnij po pustym miejscu osi z 10:00 do 11:30; kliknij puste miejsce bez ruchu;
  kliknij i przeciągnij w kolumnie godzin. To samo w „Szablonach”.
- **Oczekiwany efekt:** w trakcie pasmo z godzinami; po puszczeniu panel nowego bloku ze startem 10:00 i długością
  1 h 30 min; zwykłe kliknięcie jak dotąd (panel od kwadransa); kolumna godzin działa jak oś (D366).
- **Nie przechodzi, gdy:** przeciągnięcie przesuwa istniejący blok, drobne drgnięcie myszy przy kliknięciu robi blok
  inny niż przy kliknięciu, albo kolumna godzin nic nie robi.

### J3 – rozsuwanie (1.6.0)

#### J3.1 Rozsuwanie w „Dziś” i „Cofnij” w pasku (1.6.0)
- [x] Zastąpione 22.12.2026 – D708 (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/unit/engine/push-apart.test.ts`, `tests/web/day-push.test.ts`, `tests/fs/widget.test.ts`,
  `tests/e2e/screens.spec.ts` („rozsuwanie (D367)”). Ty: rzut oka przy zwykłym planowaniu.
- **Jak sprawdzić:** w „Dziś” (albo na jutrze) przeciągnij niezaczęty blok na miejsce następnego; potem wydłuż blok
  dolną krawędzią na następny; dodaj nowy blok z siatki na zajęte miejsce. Kliknij „Cofnij” w pasku. Wpisz w panelu
  dłuższą długość bloku stojącego przed innym.
- **Oczekiwany efekt:** w trakcie kolejne elastyczne bloki stoją na nowych miejscach z przerywaną obwódką; po
  puszczeniu mają te godziny w planie, bez nakładania; stałe (sesja, zajęcia), chronione i zaczęte zostają, elastyczny
  przeskakuje stały; w pasku „Przesunięto N bloków · Cofnij”, „Cofnij” przywraca plan; wpisanie długości w panelu nie
  rusza innych (D367, D372).
- **Nie przechodzi, gdy:** bloki po puszczeniu stoją gdzie indziej niż w podglądzie, blok stały albo zaczęty się
  przesuwa, „Cofnij” nie przywraca wszystkich godzin, albo pytanie dnia („Dalej?”) znika z paska przez linię „Cofnij”.

#### J3.2 Rozsuwanie w „Szablonach” (1.6.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/template-push.test.ts`, `tests/e2e/screens.spec.ts` („rozsuwanie w „Szablonach””).
  Ty: rzut oka.
- **Jak sprawdzić:** w „Szablonach” przeciągnij blok z godziną na następny; kliknij „Przesunięto … · Cofnij” na stronie
  szablonu.
- **Oczekiwany efekt:** kolejne bloki szablonu dostają nowe godziny (nowa wersja od jutra), linia „Przesunięto N bloków
  · Cofnij” na stronie szablonu przez 15 min, „Cofnij” przywraca szablon sprzed zmiany; blok upuszczony stoi tam, gdzie
  go upuściłeś, także w tygodniu przesunięcia sesji (D372).
- **Nie przechodzi, gdy:** blok po upuszczeniu skacze o godzinę, „Cofnij” zostawia nową wersję szablonu, albo bloki
  stałe szablonu się przesuwają.

### J3b – rozsuwanie w „Tygodniu” (1.11.0)

#### J3b.1 „Dodaj” z karty na zajęte miejsce w przyszłym dniu i „Cofnij” (1.11.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/week-push.test.ts` (rozsuwanie, jeden zapis, „Cofnij”), `tests/fs/widget.test.ts`
  (`planPushed` bez linii), `tests/e2e/week.spec.ts` („D400”). Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” (strzałką na następny tydzień) kliknij pusty fragment jednego dnia, w którym tuż pod
  nim stoi twój blok elastyczny (np. inne), tak żeby nowy blok (domyślnie godzina) na niego nachodził; „Dodaj”. Potem
  kliknij „Cofnij” w linii nad tygodniem.
- **Oczekiwany efekt:** nowy blok stoi tam, gdzie kliknąłeś, a kolejne bloki elastyczne tego dnia (nie stałe, nie sesje,
  nie chronione) dostają nowe godziny za nim, jak przy „Dodaj” w „Dziś” (D367, D372). Nad kolumnami linia „Przesunięto 2
  bloki w 1 dniu · Cofnij” przez 15 min; „Cofnij” zdejmuje nowy blok i przywraca godziny. Gdy nic nie stoi na drodze
  (wolne miejsce) – tylko nowy blok, bez linii (D400).
- **Nie przechodzi, gdy:** bloki nie dostają nowych godzin mimo nachodzenia, przesuwa się blok stały, sesja albo
  chroniony, linia wskazuje złą liczbę bloków, „Cofnij” zostawia nowy blok albo stare godziny, albo linia pokazuje się,
  choć nic nie przesunięto.

#### J3b.2 Zakres kilku dni – jedno „Cofnij” dla wszystkich (1.11.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/week-push.test.ts` (trzy dni jednym zapisem, „Cofnij” tylko dni, które stoją jak po
  zmianie), `tests/e2e/week.spec.ts` („D400”). Ty: rzut oka.
- **Jak sprawdzić:** przeciągnij po pustym miejscu przez trzy dni następnego tygodnia (np. wtorek–czwartek) tak, żeby
  w każdym nowy blok nachodził na blok elastyczny; „Dodaj”. Kliknij „Cofnij” w linii. Powtórz i przed „Cofnij” zmień ręcznie
  godzinę przesuniętego bloku w jednym z dni, potem „Cofnij”. Po „Dodaj” przejdź na „Dziś” i wróć na „Tydzień”.
- **Oczekiwany efekt:** w każdym dniu zakresu bloki elastyczne za nowym przesuwają się; jedna linia „Przesunięto N
  bloków w 3 dniach · Cofnij” (N to wszystkie przesunięte razem; „w 3 dniach” – dni, w których coś przesunięto). „Cofnij”
  przywraca wszystkie trzy dni jednym ruchem (nowe bloki znikają, stare godziny wracają). Dzień zmieniony po „Dodaj”
  zostaje, jaki jest, a reszta wraca; dymek „Część planu zmieniła się od przesunięcia – zostaje tak, jak jest teraz.”
  Linia znika sama po 15 min od zapisu albo gdy żaden z dni nie stoi już tak jak po „Dodaj”; po przejściu na inną stronę
  (np. „Dziś”) i powrocie na „Tydzień” jest dalej (do końca 15 min). Kolejne „Dodaj” z przesunięciem zastępuje linię.
  Gdy „Cofnij” nie dotknie któregoś dnia (pytanie o konflikt, plik dnia chwilowo nieczytelny), ten dzień zostaje w linii do
  ponowienia (przy dniu, w którym nic nie przesunięto – „Nowy blok w 1 dniu · Cofnij”), a dymek mówi tylko o tym, co się stało.
- **Nie przechodzi, gdy:** „Cofnij” przywraca tylko jeden dzień, nadpisuje dzień zmieniony później, zostawia któryś nowy
  blok, linia znika po zmianie strony przed upływem 15 min, nieudane „Cofnij” zdejmuje linię, albo „Dodaj” dla kilku dni
  robi kilka osobnych zapisów (pytania o konflikt się mnożą).

### J4 – domykanie luk (1.8.0)

#### J4.2 Luka po usunięciu albo skróceniu bloku w „Dziś” (1.8.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/gaps.test.ts` („usunięcie i skrócenie w oknie”), `tests/fs/widget.test.ts`,
  `tests/e2e/screens.spec.ts` („domykanie luk (D368)”). Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” usuń niezaczęty blok elastyczny, który stoi między dwoma innymi; innym razem skróć blok
  o co najmniej 10 min dolną krawędzią albo polem „Długość”. Przenieś blok przeciągnięciem i zmień górną krawędź. To
  samo na jutrze.
- **Oczekiwany efekt:** po usunięciu i skróceniu dziś – w pasku „Luka … · Przesuń resztę wcześniej · Zostaw”, na obu
  komputerach i także po ponownym uruchomieniu aplikacji (zamknij ją i otwórz, póki pytanie czeka); „Przesuń” przesuwa
  następne bloki o zwolniony czas (przerwa zaplanowana wcześniej zostaje). Przeniesienie bloku i górna krawędź – bez
  pytania; na jutrze – bez pytania (D368, D373, D375). Usunięcie bloku z blokiem zakotwiczonym za nim zwalnia oba;
  „Cofnij” usunięcia (i wydłużenie skróconego bloku z powrotem) kończy pytanie, a ponowne usunięcie pyta od nowa – o ten
  sam czas raz (nie dwa razy tyle). Skrócony blok, który się spóźnia, pytania nie gasi.
- **Nie przechodzi, gdy:** po usunięciu dziś nie ma pytania, pytanie znika po ponownym uruchomieniu, przychodzi po
  zmianie na jutrze, po przeniesieniu bloku albo po „Cofnij”, albo „Przesuń” przesuwa bloki o więcej, niż zwolniło
  usunięcie.

#### J4.3 Kiedy pasek o lukę nie pyta – sesja, mała luka, blok stały, drugi komputer (1.8.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/gaps.test.ts`, `tests/fs/widget.test.ts` (sesja, zajęcia, „Odcinam się”, noc,
  odpowiedź z drugiego komputera). Ty: rzut oka, gdy się zdarzy.
- **Jak sprawdzić:** skończ blok 5 min przed planem; skończ blok wcześniej, gdy następny jest stały (sesja, zajęcia)
  albo chroniony (posiłek); skończ blok wcześniej w czasie sesji albo zajęć zdalnych. Przy dwóch komputerach odpowiedz
  na pytanie o lukę na jednym z nich.
- **Oczekiwany efekt:** luka poniżej 10 min albo blok stały, chroniony lub zaczęty zaraz po luce – bez pytania;
  w trybie sesji, zajęć, w „Odcinam się” i w nocy – pytanie dopiero po ich końcu, jeśli luka dalej jest (o tyle mniejsza,
  ile zwolnionego czasu minęło w ich trakcie); odpowiedź na
  jednym komputerze zamyka pytanie na drugim, także gdy ich zegary się różnią (D368, D373).
- **Nie przechodzi, gdy:** pytanie pojawia się w czasie sesji albo zajęć, przy luce 5 min albo przed blokiem stałym, albo
  zostaje na drugim komputerze po odpowiedzi.

### J5 – „Ułóż pod energię” (1.10.0)

#### J5.2 „Ułóż pod energię” w planie porannym – „Ułóż” i „Zostaw” (1.10.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/energy-order.test.ts` (zapis, „Przestawiono” w pasku, „Zostaw”), `tests/fs/widget.test.ts`
  (`planArranged`). Ty: rzut oka.
- **Jak sprawdzić:** rano zrób check-in w planie porannym; w kroku planu, nad granicą, poszukaj karty „Ułóż pod energię
  – …” (pojawia się tylko w dniu z niską energią, w którym inna kolejność wyraźnie podnosi minimum). Kliknij „Ułóż”,
  potem „Cofnij” w pasku. Potem kliknij „Zostaw” na karcie; zamknij i otwórz aplikację, zajrzyj na drugi komputer.
- **Oczekiwany efekt:** karta z tą samą etykietą i listą zmian co w „Przestaw plan”; „Ułóż” od razu zmienia godziny w
  „Dziś”, karta znika (albo pokazuje kolejną poprawę), w pasku „Przestawiono: Ułóż pod energię – … · Cofnij” przez
  15 min; „Cofnij” przywraca plan, a otwarty w pasku panel wariantów się zamyka. „Zostaw” chowa kartę do końca dnia – także
  po ponownym uruchomieniu i na drugim komputerze; „Przestaw plan” w pasku dalej ma wariant. Gdy plan jest już tak ułożony
  (np. „Ułóż” kliknięte chwilę wcześniej na drugim komputerze), „Ułóż” pokazuje dymek „Plan już jest tak ułożony.” i karta
  znika. Karta tylko dla dnia bieżącego (D369, D374, D377, D379).
- **Nie przechodzi, gdy:** karta jest przed check-inem albo na innym dniu, „Ułóż” zmienia coś poza godzinami bloków
  z listy, po „Ułóż” w pasku nie ma „Cofnij”, „Cofnij” zostawia nowe godziny, albo karta po „Zostaw” wraca tego samego
  dnia.

#### J5.3 Kiedy „Ułóż pod energię” się nie pojawia (1.10.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/energy-order.test.ts` (energia 80 → 86 bez wariantu, dzień bez poprawy, próg 5,
  bez check-inu, wyłączony moduł energii, blok z zakotwiczonym na drodze, tylko ta sama przerwa; w okresie kalibracji
  wariant jest). Ty: rzut oka.
- **Jak sprawdzić:** w dniu z dobrą energią (najniższa w prognozie 60 i więcej) otwórz „Przestaw plan”; to samo w dniu,
  w którym przed blokiem stałym stoją same bloki pracy (bez regeneracji między nimi), przed check-inem i z wyłączonym
  modułem energii.
- **Oczekiwany efekt:** bez wariantu „Ułóż pod energię” – pasek mówi „Plan się mieści – nie ma czego przestawiać.” (gdy
  nie ma też innej przyczyny wariantów), karta w planie porannym się nie pokazuje (D369, D377: tylko przy najniższej
  energii poniżej 60 i poprawie co najmniej 5).
- **Nie przechodzi, gdy:** wariant pojawia się przy najniższej energii 60 i więcej, bez poprawy minimum (etykieta
  „50 → 50” albo różnica mniejsza niż 5), przed check-inem albo przy wyłączonym module energii.

### SNT6 – wyszukiwarka Ctrl K (1.7.0)

#### SNT6.1 Wyszukiwarka Ctrl K – wyniki i dopasowanie (1.7.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/search.test.ts`, `tests/fs/search-days.test.ts`, `tests/web/search-palette.test.ts`,
  `tests/e2e/search.spec.ts`. Ty: rzut oka na prawdziwych danych.
- **Jak sprawdzić:** na dowolnym ekranie okna głównego naciśnij Ctrl K. Wpisz bez ogonków dwa słowa z notatki bloku
  sprzed kilku dni (np. „telefon kowal”), potem nazwę bloku z szablonu, który ten dzień miał bez zmian, potem nazwę
  szablonu, osobę z prośby, rutynę i kategorię. Wpisz słowo z literówką.
- **Oczekiwany efekt:** okno nad bieżącym ekranem z fokusem w polu; wyniki od razu, w grupach (polecenia, ekrany
  i ustawienia, kategorie, bloki, szablony, prośby, rutyny) po 5 z „Pokaż jeszcze N”; przy bloku data i fragment
  notatki z podświetloną frazą; bloki – dziś, potem zaplanowane, potem minione od najnowszych; „zolw” trafia „Żółw”,
  słowo z literówką nic nie znajduje i okno wyjaśnia dlaczego (D387).
- **Nie przechodzi, gdy:** blok dnia minionego (także niezmieniony blok z szablonu) nie daje się znaleźć, ogonki albo
  wielkie litery psują dopasowanie, wynik pokazuje identyfikator zamiast nazwy, albo pisanie wyraźnie się zacina.

#### SNT6.2 Enter na wyniku – skok do rekordu (1.7.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/search-palette.test.ts`, `tests/web/search-pick.test.ts`, `tests/e2e/search.spec.ts`.
  Ty: rzut oka.
- **Jak sprawdzić:** strzałkami wybierz i Enterem otwórz po kolei: blok dnia minionego, blok jutra, szablon, prośbę,
  rutynę, kategorię i sekcję ustawień. Jeden wynik wybierz kliknięciem.
- **Oczekiwany efekt:** blok – „Dziś” na jego dniu z otwartym panelem tego bloku; szablon, prośba, rutyna – ich ekran
  z tym rekordem otwartym (prośba zaznaczona, fokus w notatce); kategoria i sekcja ustawień – Ustawienia przewinięte
  do niej; kliknięcie działa jak Enter (D387).
- **Nie przechodzi, gdy:** otwiera się inny dzień albo inny rekord, panel bloku się nie otwiera, albo skok „wraca”
  później sam (np. po synchronizacji z drugim komputerem).

### SNT3 – Markdown w notatkach bloków (1.9.0)

#### SNT3.1 Notatka bloku – formatowanie na żywo (1.9.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/note-markdown.test.ts`, `tests/web/note-property.test.ts`, `tests/web/note-editor.test.ts`,
  `tests/e2e/note.spec.ts`. Ty: rzut oka przy zwykłym planowaniu.
- **Jak sprawdzić:** w „Dziś” otwórz panel bloku i w notatce użyj każdego przycisku paska nad nią (pogrubienie, kursywa,
  przekreślenie, H1–H3, listy, pola wyboru, cytat, blok kodu); spróbuj też Ctrl B i Ctrl I oraz pisania „# ”, „- ”,
  „1. ”, „> ” na początku linii. Odhacz jedno pole wyboru. Kliknij poza notatką, zamknij panel i otwórz go ponownie;
  zrób to samo w panelu bloku w „Szablonach”.
- **Oczekiwany efekt:** formatowanie widać od razu podczas pisania; po ponownym otwarciu notatka wygląda tak samo;
  odhaczenie zapisuje się od razu i nic nie liczy; kursor nie ucieka w trakcie pisania; Esc przywraca ostatnio
  zapisany tekst (D388).
- **Nie przechodzi, gdy:** po ponownym otwarciu znika formatowanie albo tekst, pojawiają się znaki `*`, `#`, `&#…;`
  zamiast formatowania, pisanie wyraźnie się zacina, albo kliknięcie poza notatką nie zapisuje zmian.

### L1 – serie powtarzalne (1.12.0)

#### L1.1 „Powtarzaj” w panelu bloku i znak ↻ w „Dziś”, „Tygodniu” i „Kalendarzu” (1.12.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/series.test.ts` (reguły, „co 2 tygodnie w czwartek”, „ostatni piątek”, 31. w
  lutym, dni robocze bez świąt, „po N razach”), `tests/web/series-form.test.ts`, `tests/e2e/series.spec.ts` (seria co
  tydzień → ↻ w „Tygodniu” za 7 dni). Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” otwórz panel swojego bloku na jutro albo pojutrze (np. „Inne” 17:00), w polu „Powtarzaj”
  wybierz „co 2 tygodnie” w jego dzień tygodnia, koniec „po 3 razach”, kliknij „Utwórz serię”. Przejdź na „Tydzień” i
  strzałkami dwa i cztery tygodnie dalej, potem na „Kalendarz”. Utwórz drugą serię „ostatni piątek miesiąca”.
- **Oczekiwany efekt:** blok ma ↻ przy nazwie, panel pisze regułę słowami („co 2 tygodnie w <dzień>, 3 razy”);
  wystąpienia stoją o tej samej godzinie co dwa tygodnie, po trzecim – koniec; komórki tych dni w siatce „Kalendarza”
  mają ↻; druga seria – tylko w ostatni piątek każdego miesiąca. Gdy wystąpienie wypada na miejscu bloku elastycznego z
  szablonu, ten i kolejne elastyczne stoją za nim, stałe zostają.
- **Nie przechodzi, gdy:** wystąpienie stoi w zły dzień albo o złej godzinie, seria nie kończy się po 3 razach, brak ↻
  w którymś z trzech miejsc, albo pole „Powtarzaj” jest przy bloku sesji lub wykładu.

#### L1.2 „Tylko to · To i następne · Cała seria” przy zmianie i usunięciu (1.12.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/series.test.ts` („Tylko to”, „To i następne”, „Cała seria” nie rusza dnia
  minionego ani zaczętego), `tests/fs/series.test.ts`, `tests/e2e/series.spec.ts` („Tylko to” zmienia jeden dzień). Ty:
  rzut oka.
- **Jak sprawdzić:** na serii z L1.1 otwórz wystąpienie za dwa tygodnie, zmień długość, wybierz „Tylko to”. Otwórz
  wystąpienie za cztery tygodnie, zmień godzinę – „To i następne”. Potem zmień nazwę z „Cała seria”. Przeciągnij jedno
  wystąpienie na osi. Na koniec usuń wystąpienie z „Tylko to” i drugie z „To i następne”.
- **Oczekiwany efekt:** „Tylko to” zmienia jedno wystąpienie; „To i następne” – to i późniejsze, wcześniejsze zostają;
  „Cała seria” – od dziś, a pojedynczo zmienione zachowują swoje zmiany; przeciągnięcie nie pyta i przesuwa tylko to
  wystąpienie. Usunięcie „To i następne” zdejmuje od tego dnia też zmienione i przeniesione pojedynczo (D404). Po każdej
  zmianie „Cofnij” w rogu wraca do stanu sprzed niej; dni minione się nie zmieniają.
- **Nie przechodzi, gdy:** „Tylko to” zmienia też inne dni, „To i następne” rusza dni wcześniejsze, „Cała seria” kasuje
  pojedyncze zmiany albo zmienia dzień miniony, przeciągnięcie pyta o zakres, albo po usunięciu zostaje pojedynczy blok.

#### L1.3 Dni szczególne – „Wolne” bez wystąpienia, zjazd i dzień regeneracyjny – pytanie w planie porannym (1.12.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/series.test.ts` („dni szczególne (D382)”), `tests/e2e/series.spec.ts` (karta w
  planie porannym w dniu regeneracyjnym, „Odwołaj”). Ty: rzut oka przy pierwszym takim dniu.
- **Jak sprawdzić:** w „Kalendarzu” ustaw dzień z wystąpieniem serii („W dni szczególne: pytaj” – domyślne) na „Wolne”,
  inny na „Zjazd stacjonarny”. Rano w dniu zjazdu (albo dniu regeneracyjnym) otwórz plan poranny.
- **Oczekiwany efekt:** dzień „Wolne” nie ma wystąpienia (bez pytania, komórka bez ↻); w zjazd plan poranny ma kartę
  „<blok> z serii · Zostaw · Odwołaj” – „Odwołaj” zdejmuje wystąpienie z tego dnia, „Zostaw” zostawia; bez odpowiedzi
  wystąpienie zostaje w planie. Seria z „pomiń” nie ma wystąpień w żadnym dniu szczególnym, z „odbywa się” – ma je zawsze.
- **Nie przechodzi, gdy:** wystąpienie zostaje w dniu „Wolne”, plan poranny w zjazd nie pyta, „Odwołaj” zdejmuje
  wystąpienia z innych dni, albo pytanie wraca po odpowiedzi.

#### L1.4 Lista serii w „Szablonach”, „Zakończ serię”, „Usuń serię” i Ctrl K (1.12.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/series.spec.ts` (lista z regułą słowami, „Zakończ serię”, Ctrl K otwiera serię),
  `tests/web/search-palette.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** otwórz „Szablony”, sekcję „Serie”. Zmień w jednej serii godzinę, w drugiej kliknij „Zakończ serię”,
  w trzeciej „Usuń serię”. Ctrl K – wpisz nazwę serii, Enter.
- **Oczekiwany efekt:** każda seria raz, z nazwą i regułą słowami; zmiana z listy działa od dziś; zakończona ma
  „zakończona” i nie ma wystąpień od dziś; usunięta znika z listy, a dni minione zostają; Ctrl K pokazuje serię jako jeden
  wynik (nie każde wystąpienie) i otwiera ją na liście.
- **Nie przechodzi, gdy:** seria jest na liście kilka razy, zakończona albo usunięta dalej daje wystąpienia od dziś,
  usunięcie zmienia dni minione, albo Ctrl K pokazuje każde wystąpienie osobno.

### HKU1 – wydarzenia całodniowe i wielodniowe (1.13.0)

#### HKU1.1 Pas całodniowy w „Dziś” – nowe wydarzenie, edycja, usunięcie i „Cofnij” (1.13.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/all-day.test.ts`, `tests/unit/engine/all-day.test.ts` (dzień z wydarzeniem i bez –
  ten sam budżet i regeneracja), `tests/web/all-day-bar.test.ts`, `tests/e2e/allday.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” kliknij w puste miejsce cienkiego pasa nad osią. Wpisz tytuł „Urodziny”, wybierz kolor,
  w notatce pogrub słowo, „Zapisz”. Kliknij w wolny rząd pod belką i dodaj drugie wydarzenie. Kliknij w „Urodziny”,
  zmień tytuł, „Zapisz”; potem otwórz je jeszcze raz i „Usuń”, a na górze strony „Cofnij”. Spójrz na podsumowanie dnia
  przed dodaniem i po dodaniu.
- **Oczekiwany efekt:** pas jest zawsze, także bez wydarzeń; wydarzenie stoi w nim w wybranym kolorze, a pod belkami
  zostaje wolny rząd do kliknięcia; notatka zapisuje się z formatowaniem; po „Usuń” wydarzenie znika od razu i na górze
  „Dziś” stoi „Usunięto „…” · Cofnij” (do 15 min), „Cofnij” przywraca wydarzenie w całości; budżet pracy, regeneracja
  i granica w podsumowaniu dnia są takie same jak przed dodaniem (D405, D407).
- **Nie przechodzi, gdy:** pasa nie ma bez wydarzeń, drugiego wydarzenia nie da się dodać kliknięciem, wydarzenie
  pojawia się na osi godzin, „Cofnij” nie przywraca notatki albo koloru, albo zmienia się budżet lub regeneracja.

#### HKU1.2 Wielodniowe w „Tygodniu” – belka przez kolumny, „+N więcej”, ‹ / › (1.13.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/all-day-bar.test.ts` (rzędy, „+N”, ‹ ›), `tests/e2e/allday.spec.ts` (przeciągnięcie
  przez 3 dni). Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” przeciągnij po pasie od środy do piątku i zapisz „Konferencja”. Dodaj jeszcze cztery
  wydarzenia na czwartek. Dodaj wydarzenie od niedzieli do wtorku następnego tygodnia. Przewiń siatkę w dół i przejdź
  strzałką na następny tydzień.
- **Oczekiwany efekt:** „Konferencja” to jedna belka przez trzy kolumny, równo z nagłówkami dni; w czwartku najwyżej
  3 rzędy belek, reszta jako „+N więcej” – kliknięcie rozwija wszystkie rzędy, drugie zwija; wydarzenie przez koniec
  tygodnia ma › w niedzielę, a w następnym tygodniu ‹ i ciągnie się od poniedziałku do wtorku; pas zostaje u góry przy
  przewijaniu, pod nagłówkami dni.
- **Nie przechodzi, gdy:** wielodniowe jest kilkoma osobnymi kawałkami, belki rozjeżdżają się z kolumnami, „+N” nie
  rozwija albo liczy źle, brak ‹ / ›, albo pas przewija się razem z godzinami.

#### HKU1.3 „To wolne” – pytanie o typ dnia „Wolne” i „Cofnij” (1.13.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/all-day.test.ts` (dni przyszłe, dni zamknięte i już „Wolne” pominięte, porcje po 62
  dni, konflikt), `tests/web/all-day-card-save.test.ts`, `tests/e2e/allday.spec.ts` („Nie”, „Tak”, „Cofnij”). Okno
  zmiany typu dla dziś – Ty (bez testu E2E dnia już utworzonego).
- **Jak sprawdzić:** dodaj wydarzenie od jutra na 3 dni z „To wolne”, „Zapisz”. Najpierw „Nie”; zmień tylko tytuł
  i zapisz; potem wyłącz i włącz „To wolne”, zapisz i „Tak”. Zajrzyj do „Kalendarza”, potem „Cofnij” na górze strony.
  Na koniec dodaj wydarzenie „To wolne” od dziś do jutra i „Tak”.
- **Oczekiwany efekt:** po pierwszym zapisie pod kartą „Ustawić typ dnia „Wolne” na <dni>? · Tak · Nie”; po samej
  zmianie tytułu – bez pytania; po „Tak” trzy dni są „Wolne” w „Kalendarzu”, na górze linia z „Cofnij”, które przywraca
  poprzednie typy; z dziś w zakresie jutro zmienia się od razu, a dla dziś otwiera się zwykłe okno zmiany typu dnia
  z „Wolne” (D405–D407).
- **Nie przechodzi, gdy:** typ dnia zmienia się bez „Tak”, pytanie pada po samej zmianie tytułu, pytanie obejmuje dni
  minione albo zamknięte, „Cofnij” nie przywraca wszystkich dni, albo dziś zmienia się bez okna zmiany typu.

#### HKU1.4 Miesiąc, plan poranny i Ctrl K (1.13.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/morning-allday.test.ts`, `tests/web/search-palette.test.ts`, `tests/e2e/allday.spec.ts`
  (Ctrl K → „Tydzień” z kartą). Ty: rzut oka.
- **Jak sprawdzić:** z wydarzeniami z HKU1.2 otwórz „Kalendarz”. W dniu „Konferencji” spójrz na kartę planu porannego.
  Naciśnij Ctrl K, wpisz „konf” albo słowo z notatki, Enter.
- **Oczekiwany efekt:** komórki dni miesiąca mają kropkę w kolorze i pierwsze wydarzenie, przy kilku „+N”, pełna lista
  po najechaniu; plan poranny ma jedną linię „Dziś: Konferencja (2/3)” bez pytania; Ctrl K pokazuje wydarzenie w grupie
  „Wydarzenia” z datami („18–20.11”), Enter otwiera „Tydzień” z dniem początku i otwartą kartą edycji.
- **Nie przechodzi, gdy:** miesiąc nie pokazuje wydarzeń, plan poranny pyta o wydarzenie albo nie ma linii, Ctrl K nie
  znajduje po notatce, albo Enter otwiera zły tydzień lub bez karty.

### L2 – „Sprawy” zamiast „Próśb” (1.14.0)

#### L2.1 Strona „Sprawy”: zadanie z Ctrl N, listy, przenoszenie, „Zrobione” (1.14.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/cases.test.ts` (listy, 04:00, „Zrobione” 7 dni), `tests/web/cases-screens.test.ts`
  (nagłówek „Dziś · 3 h 30 min”, „Pokaż starsze”, filtry, nazwy), `tests/e2e/cases.spec.ts` (Ctrl N, tytuł wymagany,
  przeniesienie na „Dziś”), `tests/e2e/smoke.spec.ts` (długość „1h30”, „Cofnij” po usunięciu). Ty: rzut oka.
- **Jak sprawdzić:** otwórz „Sprawy” (to samo miejsce w menu co „Prośby”). Ctrl N, wpisz tytuł, Enter. Zmień szacunek,
  kategorię i notatkę w wierszu. W polu „Lista” przenieś zadanie na „Dziś”, potem na „Kiedyś / Może”; kliknij „Zrobione”.
  Dodaj prośbę przyciskiem „+ Prośba” (osoba, szacunek). Usuń sprawę i kliknij „Cofnij”. Ctrl K – wpisz tytuł, Enter.
- **Oczekiwany efekt:** nowe zadanie ma 30 min i kategorię „Inne”, ląduje w Skrzynce; pusty tytuł jest odrzucony z
  komunikatem; nagłówek „Dziś” pokazuje sumę szacunków; „Zrobione” trzyma 7 dni, starsze – „Pokaż starsze”; prośba działa
  jak dotąd (osoba, liczniki, „Osoby”); Ctrl K prowadzi do wiersza sprawy na tej stronie.
- **Nie przechodzi, gdy:** zadanie bez tytułu się zapisuje, domyślne wartości są inne, „Cofnij” nie przywraca sprawy,
  zadanie jest nazwane „osoba: ?” (na stronie, w Historii, w kopiach albo w pytaniach o zmiany), albo prośba straciła
  tryby, licznik lub koszt.

#### L2.2 Przeciągnięcie zadania na oś „Dziś”, „Zaplanuj”, „Cofnij” i „Powtarzaj” niedostępne (1.14.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/cases.spec.ts` (przeciągnięcie z panelu na 10:00 → blok 30 min „Inne” z tytułem, „Cofnij”,
  „Zaplanuj”, brak „Powtarzaj”), `tests/web/cases-screens.test.ts` (rozsuwanie, jedna edycja pliku dnia i sprawy),
  `tests/fs/series.test.ts` (odmowa serii z bloku zadania, D408). Ty: rzut oka.
- **Jak sprawdzić:** przenieś zadanie na „Dziś”. W „Dziś” (bez zaznaczonego bloku) w panelu „Sprawy” przeciągnij je na
  oś, na zajęte miejsce dnia przyszłego i na wolne. Kliknij „Cofnij” w rogu. Kliknij „Zaplanuj” przy innym zadaniu.
  Otwórz panel bloku zadania.
- **Oczekiwany efekt:** podczas przeciągania widać pasmo z godzinami; powstaje blok o długości szacunku, nazwany tytułem,
  w kolorze kategorii; zajęte miejsce rozsuwa kolejne bloki elastyczne (pasek: „Przesunięto N bloków · Cofnij”); zadanie
  zostaje na liście jako „zaplanowane <dzień> <godzina>”; „Cofnij” zdejmuje blok i zadanie wraca bez „zaplanowane”. W
  panelu bloku zadania zamiast „Powtarzaj” jest wyjaśnienie, że blok zadania należy do jednego dnia.
- **Nie przechodzi, gdy:** blok ma złą godzinę, długość albo nazwę kategorii zamiast tytułu, rozsuwanie rusza bloki
  stałe, zadanie dostaje dwa bloki, „Cofnij” zostawia blok albo „zaplanowane”, albo „Powtarzaj” da się wybrać.

#### L2.3 Plan poranny z zadaniami z „Dziś”, „Zadanie zrobione?” w pasku i rytuał (1.14.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/cases.spec.ts` (plan poranny: zadanie zaznaczone, prośba nie, osobny blok; rytuał: lista
  niezrobionych i „Zrobione”), `tests/unit/engine/cases.test.ts` i `tests/fs/cases.test.ts` (pytanie w pasku po końcu
  bloku, odpowiedź zapisem sprawy, linia cicha 3 h, rytuał z niedzielą). Pytanie w pasku w prawdziwym przebiegu: Ty.
- **Jak sprawdzić:** zostaw dwa zadania na „Dziś”, rano w planie porannym kliknij „Dodaj do planu”. Uruchom blok
  zadania na kilka minut i zakończ go; po jego końcu otwórz „⋯” albo pasek. Odpowiedz „Tak” przy jednym, przy drugim
  „Wraca na listę”. Wieczorem w rytuale zobacz sekcję „Sprawy” (w niedzielę – też „Kiedyś / Może”).
- **Oczekiwany efekt:** zadania z „Dziś” są w planie porannym zaznaczone, prośby nie; każde zadanie to osobny blok, prośby
  razem; wybrane, a już zaplanowane sprawy krok pomija z komunikatem. Po końcu bloku pasek cicho pyta „Zadanie zrobione?
  „<tytuł>” · Tak · Wraca na listę” (bez kropki, w trybie cichym w „⋯”); „Tak” przenosi zadanie do „Zrobione”, „Wraca na
  listę” zdejmuje „zaplanowane”. Bez odpowiedzi po 3 godzinach pytanie zostaje tylko w rytuale. Rytuał mówi, które sprawy
  z „Dziś” wrócą o 04:00 do „W tym tygodniu”.
- **Nie przechodzi, gdy:** pasek pyta wcześniej niż po końcu bloku albo z dźwiękiem i kropką, odpowiedź nie zmienia sprawy,
  pytanie wraca po odpowiedzi, plan poranny dubluje blok po drugim kliknięciu, albo rytuał nie wymienia niezrobionych.

#### L2.5 „+” na pasku pulpitu otwiera panel przy kursorze z polem „Do skrzynki” (1.14.0)
- [x] Zastąpione 22.12.2026 – D564 (odbiór maszynowy T6267, D1093)
- **Tylko Ty:** pasek pulpitu i panel przy kursorze to okna poza zasięgiem testów na tym komputerze;
  `tests/e2e/quick.spec.ts` sprawdza to z atrapą pomocnika, a kolejność okien – CI na Windows.
- **Jak sprawdzić:** na pasku pulpitu kliknij „+”. Wpisz tytuł, Enter. W oknie głównym kliknij „+” w pasku i zrób to samo.
  Włącz ciszę nocną albo „Odcinam się” i sprawdź, czy „+” jest (w panelu ikony).
- **Oczekiwany efekt:** „+” na pasku pulpitu (który nie przyjmuje klawiszy) otwiera panel ikony przy kursorze z polem
  „Do skrzynki” już aktywnym; Enter zapisuje do Skrzynki; w oknie głównym i w panelu pole rozwija się w samym pasku.
  Okienko „Do skrzynki” się nie pokazuje. „+” jest zawsze: w nocy, w sesji, na zajęciach i przy „Odcinam się”.
- **Nie przechodzi, gdy:** „+” otwiera okienko nad innymi aplikacjami, pole nie przyjmuje klawiszy, pasek pulpitu wychodzi
  nad inne okna, albo „+” znika w którymś z trybów.

### SNT4 – załączniki i linki w blokach (1.15.0)

#### SNT4.4 Załączniki szablonu i serii w wystąpieniach, usunięcie i „Cofnij” (1.15.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `attachments.spec.ts` (seria w wystąpieniu, usunięcie i „Cofnij”), `tests/unit/attachments.test.ts`
  (`attachmentsOfBlock`), `tests/fs/attachments.test.ts` (sprzątanie po 30 dniach). Ty: rzut oka.
- **Jak sprawdzić:** w „Szablonach” dołącz plik do bloku szablonu, w edycji serii – link. Otwórz dzień jutrzejszy
  i blok z szablonu oraz wystąpienie serii. W „Dziś” dołącz plik do wystąpienia serii. Usuń załącznik i „Cofnij”; usuń
  blok z załącznikiem w „Dziś” i „Cofnij”.
- **Oczekiwany efekt:** w dniu widać załączniki z szablonu i serii z dopiskiem „z szablonu” / „z serii” (tylko otwórz
  i pokaż w folderze); dodany w „Dziś” jest tylko w tym dniu; „Cofnij” przywraca załącznik i blok z jego załącznikami
  (D410, D411, D414).
- **Nie przechodzi, gdy:** załącznik szablonu nie widać w dniu z tego szablonu, dodany w dniu pojawia się w innych dniach
  serii, albo po „Cofnij” bloku jego załączników nie ma.

### SNT5 – kroki bloku i zadania (1.16.0)

#### SNT5.1 Lista „Kroki” w panelu bloku – Enter, ptaszek, tytuł w miejscu, usuwanie i „Cofnij” (1.16.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/steps-screens.test.ts` (pole „Dodaj krok” – Enter dodaje i zostaje, pusty tytuł, 30 kroków,
  ptaszek, tytuł w miejscu, „Cofnij” tylko po usunięciu), `tests/unit/engine/steps.test.ts`, `tests/fs/steps.test.ts`
  (zapis dnia: lista w bloku, odhaczenia w `stepsDone`), `tests/e2e/steps-screens.spec.ts` (trzy kroki Enterem, ptaszek,
  „✓ 1/3” na kafelku, usunięcie z „Cofnij”). Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” kliknij blok. W panelu nad notatką, w polu „Dodaj krok”, wpisz trzy kroki, po każdym Enter.
  Odhacz pierwszy. Zmień tytuł drugiego i opuść pole. Usuń trzeci („×”) i kliknij „Cofnij”. Spróbuj dodać pusty krok.
  Skopiuj dzień („Skopiuj ten dzień do…”) i obejrzyj blok w skopiowanym dniu.
- **Oczekiwany efekt:** pole zostaje z kursorem po Enter; licznik przy nagłówku „Kroki” mówi „✓ 1/3”; zmiana tytułu zapisuje
  się po opuszczeniu pola; po usunięciu jest „Krok usunięty · Cofnij” (inne zmiany – bez komunikatu); pusty krok jest
  odrzucony z komunikatem „Krok potrzebuje treści.”; w skopiowanym dniu kroki są odznaczone.
- **Nie przechodzi, gdy:** po Enter pole traci kursor, pusty krok dodaje się bez komunikatu, „Cofnij” nie przywraca kroku
  (z jego ptaszkiem), albo zmiana kroku pokazuje pytanie o konflikt w zwykłym użyciu na jednym komputerze.

#### SNT5.2 Kolejność kroków (przeciągnięcie, Alt+↑/↓) i licznik „✓ 3/4” na kafelku „Dziś” i „Tygodnia” (1.16.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/steps-screens.test.ts` (uchwyt, Alt+strzałki, licznik na osi i w „Tygodniu”),
  `tests/e2e/steps-screens.spec.ts` (Alt+↓ i przeciągnięcie uchwytu „⋮⋮”, licznik na kafelku). Ty: rzut oka.
- **Jak sprawdzić:** w panelu bloku z kilkoma krokami przeciągnij uchwyt „⋮⋮” ostatniego kroku na pierwszy; potem na kroku
  (kursor w tytule) wciśnij Alt+↓ i Alt+↑. Odhacz dwa kroki i spójrz na kafelek bloku w „Dziś” oraz w „Tygodniu”. Blok bez kroków
  porównaj z blokiem z krokami.
- **Oczekiwany efekt:** krok zmienia miejsce, a jego ptaszek idzie z nim; kursor zostaje na przestawionym kroku; kafelek
  pokazuje „✓ 2/4” obok nazwy (w „Tygodniu” też), a blok bez kroków nie ma licznika; kroki nic nie zmieniają w energii,
  punktach ani budżecie dnia.
- **Nie przechodzi, gdy:** przeciągnięcie nie zmienia kolejności albo ją odwraca, ptaszek zostaje przy miejscu zamiast przy
  kroku, Alt+strzałki zmieniają coś poza listą, licznik na kafelku nie zgadza się z panelem, albo kafelek bez kroków ma „✓ 0/0”.

#### SNT5.3 Kroki w szablonie, w serii („Tylko to · To i następne · Cała seria”) i w zadaniu w „Sprawach” (1.16.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/steps-screens.test.ts` (szablon bez ptaszków, zakres serii raz na panel, wiersz zadania),
  `tests/web/steps-review*.test.ts`, `tests/unit/engine/steps*.test.ts`, `tests/fs/steps.test.ts` (lista na każdej
  wersji serii, blok zadania i zadanie zgodne w obie strony), `tests/e2e/steps.spec.ts`, `series.spec.ts`, `cases.spec.ts`.
  Ty: rzut oka.
- **Jak sprawdzić:** w „Szablonach” otwórz blok szablonu, dodaj dwa kroki; sprawdź dzień z tego szablonu jutro. W „Dziś” otwórz
  wystąpienie serii (↻) i dodaj krok – wybierz zakres; dodaj drugi. W „Sprawach” rozwiń „Kroki” przy zadaniu, dodaj krok,
  zaplanuj zadanie na oś i odhacz krok w panelu jego bloku, potem sprawdź go na stronie „Sprawy”.
- **Oczekiwany efekt:** w szablonie jest sama lista (bez ptaszków i licznika), a każdy dzień z niego startuje z krokami
  odznaczonymi; pytanie o zakres pada raz po otwarciu panelu wystąpienia i obowiązuje do jego zamknięcia, ptaszek nie pyta;
  prośba nie ma kroków; blok z zadania ma jego kroki, a odhaczenie w bloku odhacza je w zadaniu (i odwrotnie), także po
  przeniesieniu bloku.
- **Nie przechodzi, gdy:** kroki szablonu albo serii wracają odhaczone następnego dnia, pytanie o zakres pada przy każdym
  Enterze, zmiana serii nie dociera do wystąpień od dziś, albo zadanie i jego blok mają różne listy lub odhaczenia.

### HKU2 i HKU3 – terminy, data wykonania, priorytety (1.17.0)

#### HKU2.1 Termin i data wykonania w wierszu sprawy, znaczki (1.17.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/cases-dates.test.ts`, `tests/unit/engine/cases-review4.test.ts`,
  `tests/web/cases-dates-view.test.ts`, `tests/e2e/cases.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Sprawach” przy zadaniu kliknij „Terminy”, ustaw „Termin” przyciskiem „Jutro”. Drugiemu zadaniu
  wpisz termin sprzed dwóch dni, trzeciemu – za 5 dni. Zaplanuj jedno z nich w „Dziś” i spójrz na kafelek bloku
  na osi oraz na panel spraw przy osi.
- **Oczekiwany efekt:** na początku linii statusu „Termin jutro”, „Po terminie” (różowy), „Termin za 5 dni”; sprawy
  z terminem stoją na górze listy, najbliższy termin pierwszy; ten sam znaczek w panelu przy osi i na kafelku bloku
  zadania (D409, D453).
- **Nie przechodzi, gdy:** znaczek liczy dni źle, sprawa zrobiona ma znaczek, kolejność nie zaczyna się od terminów,
  albo kafelek bloku nie ma znaczka.

#### HKU2.2 Data wykonania przenosi sprawę na „Dziś” (1.17.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/cases-dates.test.ts`, `tests/unit/engine/cases-review4.test.ts`. Ty: następnego
  dnia rano.
- **Jak sprawdzić:** zadaniu ze „Skrzynki” ustaw „Wykonać” = jutro, drugiemu – datę za miesiąc, trzeciemu (na „Dziś”) –
  pojutrze. Czwartemu wpisz datę wykonania sprzed tygodnia. Następnego dnia rano otwórz „Sprawy”.
- **Oczekiwany efekt:** dziś pierwsze stoi na „W tym tygodniu” (jeśli jutro jest w tym tygodniu), drugie w „Skrzynce”
  z dopiskiem „wykonać …”, trzecie zeszło z „Dziś”; przy czwartym pod polem „Ta data już minęła” i sprawa nie zmienia
  listy; jutro rano pierwsze stoi na „Dziś” (D451, D454, D455).
- **Nie przechodzi, gdy:** sprawa nie trafia na „Dziś” w dniu daty, data przeszła przenosi sprawę, albo dalsza data
  trzyma ją na „W tym tygodniu”.

#### HKU2.3 Słowa daty w szybkim zapisie (1.17.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/cases-dates.test.ts` (parser), `tests/web/bar-quick.test.ts`,
  `tests/e2e/quick.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** Win+Alt+N, wpisz „Zapłacić rachunek !pt @jutro”, poczekaj na podgląd, Enter. Na stronie „Sprawy”
  dodaj „Rata 1/2 !20.11” i „Raport !2026-12-05”.
- **Oczekiwany efekt:** pod polem przed Enter „Termin: pt … · Wykonać: jutro”; w „Skrzynce” zadanie „Zapłacić rachunek”
  bez słów, z terminem i datą wykonania; „Rata 1/2” zostaje z „1/2” w tytule i terminem 20.11; „Raport” z terminem
  5.12 (D409, D455).
- **Nie przechodzi, gdy:** słowa zostają w tytule, podgląd pokazuje inny dzień niż zapis, albo „1/2” znika z tytułu.

#### HKU2.4 Karta „Terminy” w planie porannym i próg w Ustawieniach (1.17.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/cases-dates-view.test.ts`, `tests/e2e/cases.spec.ts` („Terminy”, „Pomiń”, próg).
  Ty: rano.
- **Jak sprawdzić:** ze sprawami z terminem dziś i pojutrze (bez bloku, poza „Dziś”) otwórz plan poranny; przy jednej
  „Pomiń”, przy drugiej „Na Dziś”. W Ustawieniach → „Sprawy” zmień próg na 1 dzień i otwórz plan poranny jeszcze raz.
- **Oczekiwany efekt:** karta „Terminy” przed krokiem próśb i zadań; „Pomiń” chowa sprawę do końca dnia, „Na Dziś”
  przenosi ją na listę „Dziś”; przy progu 1 sprawa z terminem pojutrze znika z karty; nic nie blokuje planu (D409,
  D452–D454).
- **Nie przechodzi, gdy:** karta pokazuje sprawy z blokiem albo z kroku próśb i zadań, „Pomiń” nie działa do końca
  dnia, albo próg nic nie zmienia.

#### HKU3.1 Priorytet w wierszu sprawy, pasek i kolejność (1.17.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/cases-priority.test.ts`, `tests/web/cases-priority-view.test.ts`,
  `tests/unit/theme.test.ts`, `tests/e2e/cases.spec.ts`. Ty: rzut oka (kolory w jasnym i ciemnym motywie).
- **Jak sprawdzić:** przy trzech zadaniach na „Dziś” ustaw „Priorytet”: „Ważne i pilne”, „Pilne”, „Ani to, ani to”;
  jednemu dodaj termin jutro. Zaplanuj zadanie „Ważne i pilne” w „Dziś” i spójrz na kafelek.
- **Oczekiwany efekt:** wąski kolorowy pasek z lewej przy sprawie (różowy, morski, szary), też w panelu przy osi i na
  kafelku bloku – oddzielony od krawędzi kategorii; kolejność: najpierw sprawa z terminem, potem „Ważne i pilne”,
  „Pilne”, „Ani to, ani to”, bez priorytetu (D450, D456).
- **Nie przechodzi, gdy:** paska nie widać na kafelku przy kategorii tego samego koloru, kolejność się nie zgadza,
  albo pasek jest przy sprawie zrobionej.

#### HKU3.2 Macierz Eisenhowera i linia w planie porannym (1.17.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/cases-priority-view.test.ts`, `tests/e2e/cases.spec.ts` (macierz, przeciąganie,
  linia). Ty: rzut oka.
- **Jak sprawdzić:** w „Sprawach” przełącz „Listy · Macierz”; przeciągnij sprawę z „Ważne” do „Ważne i pilne”, inną do
  „Bez priorytetu”; przeciągnij jedną i puść poza oknem; zmień filtr na „Dziś”; przejdź na „Dziś” i wróć. Dodaj
  „+ Prośba” w widoku macierzy. Rano, z P1 na „Dziś” bez bloku – spójrz na plan poranny.
- **Oczekiwany efekt:** cztery pola z opisanymi osiami i „Bez priorytetu” pod nimi; przeciągnięcie zmienia priorytet
  od razu, puszczenie poza oknem nic nie zmienia; po powrocie nadal „Macierz” z filtrem „Dziś”; „+ Prośba” przełącza na listy z polem
  do wpisania; w planie porannym „N spraw ważnych i pilnych bez miejsca w planie” z „Pokaż w „Sprawach””, a gdy
  któraś P1 ma blok – bez linii (D450, D456).
- **Nie przechodzi, gdy:** przeciągnięcie nie zapisuje albo zapisuje po puszczeniu poza oknem, sprawy zrobione są
  w macierzy, linia pojawia się mimo bloku P1, albo blokuje plan.

### SNT4b – załączniki przy usuwaniu szablonu i serii (1.18.0)

#### SNT4b.1 „Usuń z szablonu” i usunięcie szablonu – załączniki do kosza, „Cofnij” przywraca (1.18.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/attachments.test.ts` („Usuń z szablonu”: załączniki bloku ze wszystkich dni i własne dni od jutra, „Cofnij” przywraca blok z załącznikami; usunięcie szablonu z „Cofnij”; blok zostaje w późniejszej wersji szablonu). Ty: rzut oka.
- **Jak sprawdzić:** w „Szablonach” otwórz szablon z blokiem „Blok A” i dołącz do tego bloku plik (np. PDF). Otwórz dzień jutrzejszy, w którym blok z szablonu jest, i dzisiejszy dzień. Wróć do szablonu, kliknij blok A i „Usuń z szablonu (Blok A)”. Obejrzyj pasek. Kliknij „Cofnij”. Potem przy szablonie kliknij „Usuń” (cały szablon) i „Cofnij” w jego pasku.
- **Oczekiwany efekt:** po „Usuń z szablonu” pasek mówi „Usunięty z szablonu: Blok A · Cofnij”; załącznik szablonu znika z dni, w których blok z szablonu był (także minionych), a własne załączniki dni od jutra idą do kosza na 30 dni; dzisiejszy dzień, który już powstał z szablonu, zostaje ze swoim blokiem i załącznikami; „Cofnij” przywraca blok z załącznikami (D415, D420). Po usunięciu całego szablonu pasek mówi „Usunięty szablon: <nazwa> · Cofnij”, załączniki jego bloków i własne dni od jutra idą do kosza, a „Cofnij” przywraca szablon i załączniki.
- **Nie przechodzi, gdy:** załącznik szablonu nadal widać w dniu jutrzejszym albo w dniu minionym z tego szablonu; załącznik dodany dziś do bloku w dniu dzisiejszym znika; „Cofnij” przywraca tylko blok bez załączników; pasek nie mówi „Usunięty z szablonu: …” albo nie ma „Cofnij”.

#### SNT4b.2 Seria: „To i następne”, „Cała seria”, „Zakończ serię” – załączniki serii do kosza, dni przed końcem zostają (1.18.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/series.test.ts` („Cała seria”: załączniki serii znikają ze wszystkich dni, własne – od dziś, „Cofnij” przywraca; „To i następne”: załączniki serii znikają, własne – od dnia wystąpienia; „Zakończ serię”: załączniki serii i dni przed końcem zostają, zmienione pojedynczo po końcu oddają swoje, z „Cofnij”; koniec na wczoraj z zaczętym i zmienionym wystąpieniem; lista nieczytelna – seria się kończy, załączniki zostają), `tests/fs/attachments.test.ts` (własne załączniki wystąpienia znikają z nim). Dzisiejsze niezaczęte wystąpienie zdjęte przez „Zakończ serię” (D423) nie ma testu – sprawdź ręcznie. Ty: rzut oka.
- **Jak sprawdzić:** w edycji serii dołącz plik do serii (załącznik serii). Dołącz plik do wystąpienia jutrzejszego w „Dziś” i do wystąpienia za dwa dni. Potem:
  1. Jutrzejsze wystąpienie → „To i następne” → usuń blok. Sprawdź załączniki dnia jutrzejszego i dnia po nim, potem „Cofnij”.
  2. „Cała seria” → usuń. Sprawdź załącznik serii w dniach wcześniejszych i dzisiaj, potem „Cofnij”.
  3. „Zakończ serię” z ostatnim dniem dziś+2. Sprawdź załącznik serii i załączniki dnia dziś+1 oraz dnia dziś+2 (zostają). Wystąpienie dziś+5 wcześniej zmień pojedynczo („Tylko to”) i zobacz jego załącznik po „Zakończ serię” (idzie do kosza). Potem „Cofnij”.
- **Oczekiwany efekt:** „To i następne” i „Cała seria” zabierają załącznik serii ze wszystkich dni, także minionych; własne załączniki wystąpień od dnia (dziś, albo od daty wystąpienia) idą do kosza, własne załączniki dni minionych zostają; „Zakończ serię” zostawia załącznik serii i załączniki dni przed końcem; wystąpienie po końcu zmienione pojedynczo oddaje swój załącznik do kosza; dzisiejsze niezaczęte wystąpienie zdjęte z dzisiejszego planu też oddaje swój załącznik (D423); każda zmiana ma „Cofnij”, które przywraca załączniki (D415, D421, D423).
- **Nie przechodzi, gdy:** po „Zakończ serię” znika załącznik serii albo załącznik dnia przed końcem; wystąpienie po końcu zmienione pojedynczo zostaje w planie ze swoim załącznikiem (a nie oddaje go do kosza); po „To i następne” znika załącznik dnia sprzed wystąpienia; „Cofnij” nie przywraca załączników; dzisiejsze niezaczęte zdjęte z planu zostawia załącznik w kolejnych dniach bez kosza.

### SNT1 – widoki „Tydzień · 3 dni · Agenda”, krzywa, przeciąganie, miesiąc (1.18.0)

#### SNT1.1 Przełącznik „Tydzień · 3 dni · Agenda” zapamiętany; „3 dni” = wczoraj · dziś · jutro (1.18.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/week-page-modes.test.ts` (trzy widoki, „3 dni” z strzałkami o dzień i „Dziś”, zapamiętany wybór), `tests/web/week-views.test.ts` (kolejność trzech widoków, nieznana wartość – „Tydzień”, zapamiętany na tym komputerze), `tests/fs/multi-day.test.ts` (dni „3 dni” w podanej kolejności). E2E `tests/e2e/week.spec.ts` (przełącznik zapamiętany). Ty: rzut oka.
- **Jak sprawdzić:** otwórz „Tydzień”. Przełącz na „3 dni”, potem „Agenda”, potem z powrotem na „Tydzień”. W „3 dniach” kliknij strzałkę w prawo i w lewo, potem „Dziś”. Zamknij okno główne i otwórz je ponownie.
- **Oczekiwany efekt:** przełącznik „Tydzień · 3 dni · Agenda” w nagłówku strony; „3 dni” pokazuje wczoraj, dziś i jutro w większej skali; strzałka przesuwa o jeden dzień, „Dziś” wraca do dnia dzisiejszego w środku; po ponownym otwarciu okna zostaje ostatnio wybrany widok (na tym komputerze).
- **Nie przechodzi, gdy:** po ponownym otwarciu okna zawsze wraca „Tydzień”; „3 dni” pokazuje dwa dni albo dzień sprzed wczoraj; strzałka nie przesuwa o dzień albo opróżnia stronę, zanim przyjdą nowe dane.

#### SNT1.2 Krzywa energii w kolumnach „Tygodnia” i „3 dni” – dzień przyszły z przyjętymi wartościami, bez krzywej przed check-inem (1.18.0)
- [x] Zastąpione 22.12.2026 – EN2 / D500 (1.24.0) (odbiór maszynowy T6267, D1093)
- **Od 1.24.0 zastąpiony przez EN2** (pasek przy krawędzi kolumny zamiast krzywej, D500) – nie odbieraj; reguły dnia przyszłego i dnia bez check-inu sprawdza EN2.
- **Automatycznie:** `tests/web/day-grid.test.ts` (krzywa w tle kolumny; dzień przyszły – linie rzadsze i jaśniejsze, z podpisem „przyjęte”; bez krzywej przed check-inem), `tests/web/week-views.test.ts` (wspólne rysowanie krzywej, trzy pule z kolorami), `tests/unit/engine/multi-day.test.ts` (dzień przyszły od przyjętego check-inu 100 / 100 / 100 o 04:00; dzisiaj bez check-inu – brak krzywej), `tests/fs/multi-day.test.ts` (krzywa dnia liczy się od nowa po przeniesieniu bloku). E2E `tests/e2e/week.spec.ts` („3 dni” z krzywą „przyjęte” jutro). Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” zobacz kolumnę dzisiejszą i jutrzejszą, w „3 dniach” – wczoraj, dziś i jutro. Porównaj tło dnia dzisiejszego po check-inie z tłem jutra. W dniu, który minął bez check-inu, sprawdź kolumnę. Przenieś blok na jutro (SNT1.3) i zobacz, czy krzywa w kolumnie jutra się zmieniła.
- **Oczekiwany efekt:** w tle kolumny są cienkie linie trzech pul energii, bez podpisu, dla dnia ze znaną energią; dla dnia przyszłego krzywa startuje od przyjętych 100 / 100 / 100 o 04:00, jest jaśniejsza i przerywana, z podpisem „przyjęte”; dzisiaj przed check-inem i dzień minięty bez check-inu – krzywej nie ma; po przeniesieniu bloku krzywa kolumny się przelicza.
- **Nie przechodzi, gdy:** krzywa dla jutra jest tak samo mocna jak dla dnia ze znaną energią albo nie ma podpisu „przyjęte”; dzisiaj przed check-inem rysuje się krzywa; dzień minięty bez check-inu ma krzywą; po przeniesieniu bloku krzywa kolumny nie zmienia się.

#### SNT1.3 Przeciąganie bloku między kolumnami i w kolumnie – rozsuwanie, pasek „Przeniesiono … · Cofnij”, dzień miniony odmawia (1.18.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/week-move.test.ts` (przeniesienie na jutro z godziną upuszczenia, pasek i jedno „Cofnij” dla obu dni, rozsunięcie na zajętym miejscu, nowa godzina w kolumnie, dzień miniony – odmowa), `tests/web/day-grid.test.ts` (miejsce upuszczenia z krokiem 5 min, dzień miniony), E2E `tests/e2e/week.spec.ts` (wtorek → środa z linią „Przeniesiono … · Cofnij”, w „3 dniach” zmiana godziny jutra). Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” przeciągnij blok elastyczny (niezaczęty, bez kotwicy) z dzisiaj na jutro. Zobacz pasek nad kolumnami, potem kliknij „Cofnij”. Przeciągnij ten sam blok w tej samej kolumnie o około 30 minut później. Na zajętym miejscu upuść blok elastyczny i zobacz, czy kolejny się rozsuwa. Spróbuj przeciągnąć sesję albo wykład (nie da się chwycić). Spróbuj przeciągnąć blok na wczoraj (odmowa). Powtórz przeciągnięcie na jutro w „3 dniach”.
- **Oczekiwany efekt:** blok ląduje na jutrze o godzinie, na którą go upuściłeś (krok 5 min); pasek „Przeniesiono: <nazwa> na <dzień> · Cofnij”; przy rozsunięciu dopisek „· przesunięto N bloków”; „Cofnij” przywraca oba dni; w tej samej kolumnie zmienia się tylko godzina, bez paska; przy rozsunięciu w tej samej kolumnie pasek „Przesunięto N bloków w 1 dniu · Cofnij”; sesja, wykład, zjazd, druga zmiana i blok z kotwicą nie mają uchwytu; dzień miniony – blok się nie rusza i nic nie jest zapisane (D417, D422).
- **Nie przechodzi, gdy:** blok ląduje w innym dniu albo godzinie niż na przeciągnięciu; „Cofnij” przywraca tylko jeden dzień; pasek brakuje albo ma inną nazwę; na zajętym miejscu blok nakłada się na inny zamiast go rozsunąć; sesja albo blok na dzień miniony da się przeciągnąć; blok znika z obu dni.

#### SNT1.4 Zakotwiczone przy przenoszeniu – niezaczęte jadą, zaczęte i zaparkowane zostają; „Przenieś na…” z tym samym dymkiem (1.18.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/week-move.test.ts` (zakotwiczone niezaczęte idą z blokiem, zaczęty zostaje z paskiem „został – już trwa”, zaparkowany zakotwiczony zostaje i linia mówi „zaparkowany”, „Przenieś na…” z tą samą linią, „Cofnij” przywraca kotwicę), `tests/unit/engine/multi-day.test.ts` (zakotwiczone wprost i dalej jadą; zostają sesja, zaparkowany, odwołany, nieprzenośny; wariant „na jutro”), `tests/fs/multi-day.test.ts` (zakotwiczone idą razem; zaczęty zostaje z własną godziną). Ty: rzut oka.
- **Jak sprawdzić:** dzisiaj zaplanuj blok A (elastyczny), a do niego zakotwicz: B (niezaczęty), C (uruchom „Start” i zostaw trwający – zaczęty) i D (zaparkowany). Przeciągnij A na jutro i obejrzyj pasek. Potem w panelu bloku A kliknij „Przenieś na…” na pojutrze i obejrzyj dymek.
- **Oczekiwany efekt:** na jutrze są A i B; C i D zostają dzisiaj, każdy o własnej godzinie, bez kotwicy; pasek mówi, co zostało i dlaczego: „Przeniesiono: A na <jutro> · C został – już trwa · D został – zaparkowany · Cofnij”; „Przenieś na…” w panelu bloku A daje dymek „Przeniesiono: … · Cofnij” w tych samych słowach; „Cofnij” przywraca oba dni i kotwicę C (D424, D426).
- **Nie przechodzi, gdy:** zaczęty albo zaparkowany blok jedzie na jutro; niezaczęty zakotwiczony zostaje dzisiaj zamiast jechać z blokiem; pasek nie mówi, który został i dlaczego; „Przenieś na…” nie pokazuje dymka z „Cofnij”; „Cofnij” nie przywraca kotwicy zaczętego bloku.

#### SNT1.5 „Agenda” – 7 dni od dziś, całodniowe na górze, klik w blok otwiera jego dzień (1.18.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/week-page-modes.test.ts` (siedem dni od dziś po kolei, dzień bez niczego – „nic”, całodniowe nad blokami, klik w blok otwiera blok w jego dniu, dzień nieodczytany tak to mówi), `tests/unit/engine/multi-day.test.ts` (Agenda: 7 dni od dziś, po dniach, całodniowe na górze, dzień bez bloków – pusta lista), `tests/fs/multi-day.test.ts` (Agenda bez krzywych energii). E2E `tests/e2e/week.spec.ts` („Agenda” z blokiem jutra otwierającym dzień). Ty: rzut oka.
- **Jak sprawdzić:** przełącz na „Agenda”. Zobacz dzisiaj i jutro z nazwami bloków, dalsze dni po kolei. Znajdź dzień bez bloków. Kliknij blok jutrzejszy. Wróć i kliknij nagłówek innego dnia.
- **Oczekiwany efekt:** siedem dni od dziś po kolei; wydarzenia całodniowe na górze dnia; bloki po godzinie (godzina, nazwa, długość, kategoria); dzień bez bloków – jedna linia „nic”; klik w blok otwiera jego dzień w „Dziś” z tym blokiem (jak wynik Ctrl K); klik w nagłówek dnia otwiera sam dzień.
- **Nie przechodzi, gdy:** agenda pokazuje inną liczbę dni albo zaczyna od wczoraj; całodniowe są pod blokami; klik w blok nie otwiera jego dnia; dzień bez bloków nie ma linii „nic”.

#### SNT1.8 Nazwy bloków elastycznych w miesiącu (1.18.1)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/multi-day.test.ts` (kolejność pasków: całodniowe, stałe, elastyczne po godzinie; limit 3; „+N”; sesje bez paska), `tests/web/month-cells.test.ts` (nazwa i godziny elastycznego bloku na pasku), `tests/web/calendars-views.test.ts` (ukryty kalendarz – bez paska elastycznego bloku i bez „+N”, „ukryte: N”), `tests/web/week-views.test.ts`, `tests/fs/multi-day.test.ts`. E2E `tests/e2e/week.spec.ts` („Miesiąc” z blokami elastycznymi, dzień przyszły). Ty: rzut oka.
- **Jak sprawdzić:** w widoku miesiąca znajdź dzień przyszły z kilkoma blokami elastycznymi (bez bloków stałych) i dzień z blokiem stałym i elastycznymi. Najedź myszą na pasek bloku elastycznego. Ukryj kalendarz, do którego należy jeden z nich.
- **Oczekiwany efekt:** paski mają nazwy bloków elastycznych (jak w „Dziś”), po wydarzeniach całodniowych i blokach stałych, elastyczne po godzinie startu; podpowiedź paska to nazwa, godziny i stan jak w „Tygodniu” (np. „· w planie”, „· zrobiony”); elastyczny blok niewykonany (dzień miniony) albo w tle nie ma paska i jest w „+N”; blok stały zostaje z paskiem; reszta dnia jako „+N”; wysokość komórki bez zmian; ukryty kalendarz nie ma paska ani udziału w „+N”; kropka obciążenia bez zmian.
- **Nie przechodzi, gdy:** blok elastyczny przed stałym albo przed wydarzeniem całodniowym; więcej niż trzy paski; sesja ma pasek; niewykonany albo działający w tle elastyczny blok ma pasek; ukryty blok dalej ma pasek; komórka wyższa niż przedtem.

### EN – czytelna energia (1.24.0, D500)

#### EN1 Energia w „Dziś” – trzy pasy G · E · B (D500)
- [x] Zastąpione 22.12.2026 – D1032 (1.63): pasy przy osi tylko jako opcja „Pasy energii przy osi”, domyślnie pasy B+ nad osią (D1031). Doszła czwarta pula ciało (D520) i słowa „na rezerwie albo niżej” (D689). (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/web/energy-draw.test.ts` (pasy 0–100, kreska rezerwy w każdym pasie, jaśniej poniżej rezerwy, litery, liczby przy „teraz” na kresce, podpowiedź, legenda, wygładzenie bez wychodzenia poza wartości prognozy, jedna próbka – bez pasów). Ty: rzut oka.
- **Jak sprawdzić:** dziś po check-inie otwórz „Dziś” i spójrz na kolumnę obok osi. Przewiń oś w dół. Najedź myszą na pasy w kilku miejscach. Przeczytaj legendę nad osią.
- **Oczekiwany efekt:** trzy wąskie pasy obok siebie z literami G · E · B nad nimi (litery zostają na górze przy przewijaniu); w każdym pasie słupek sięga tym dalej w prawo, im wyższa pula (100 = cały pas), a przerywana kreska stoi w miejscu rezerwy; tam, gdzie pula jest poniżej rezerwy, słupek jest wyraźnie jaśniejszy; przy linii „teraz” stoją trzy liczby, wyśrodkowane na niej; najechanie pokazuje np. „10:30 · głowa 71 · emocje 66 · bodźce 41”; legenda: „energia 0–100”, G głowa, E emocje, B bodźce, rezerwa, „jaśniej – poniżej rezerwy”. Kształt jest gładki, bez schodków i bez górek ponad prognozę.
- **Nie przechodzi, gdy:** zamiast pasów są cienkie linie; brak kreski rezerwy w którymś pasie; słupek poniżej rezerwy wygląda tak samo jak nad nią; liczby przy „teraz” leżą pod kreską albo są inne niż w podpowiedzi w tej chwili; przed check-inem pojawiają się pasy.

#### EN2 Pasek energii w „Tygodniu” i „3 dniach” (D500, D422)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/day-grid.test.ts` (pasek przy lewej krawędzi, najsłabsza pula, trzy odcienie, bloki na prawo od paska, podgląd nowego i przeciąganego bloku obok paska, dzień przyszły jaśniejszy z „przyjęte”, bez energii – nic, podpowiedź poza kolumną, legenda), `tests/web/energy-draw.test.ts` (odcienie przy rezerwie 30: poniżej 30, 30–44, od 45). E2E `tests/e2e/week.spec.ts` („3 dni” z paskiem „przyjęte” jutro). Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” i w „3 dniach” zobacz kolumny dziś (po check-inie), jutro i dzień miniony bez check-inu. Najedź myszą na pasek w kolumnie dziś, także w niedzieli przy prawej krawędzi okna. Przeciągnij blok w kolumnie dziś i zaznacz nowy blok po pustym miejscu.
- **Oczekiwany efekt:** przy lewej krawędzi kolumny wąski pionowy pasek w kolorze puli, która w danej godzinie jest najsłabsza; bloki zaczynają się na prawo od paska, nic ich nie przykrywa; jutro pasek jest jaśniejszy, z podpisem „przyjęte”; dzień miniony bez check-inu – bez paska, bloki od krawędzi; podpowiedź „10:30 · głowa 71 · emocje 66 · bodźce 41” widać w całości (w niedzieli – na lewo od paska); podgląd miejsca przeciąganego i nowego bloku stoi tam, gdzie bloki; nad kolumnami legenda „energia 0–100 · pasek: najsłabsza pula” z kolorami pul i odcieniami „dobrze”, „uwaga (mniej niż 15 nad rezerwą)”, „poniżej rezerwy”.
- **Nie przechodzi, gdy:** w tle kolumny dalej są krzywe; pasek zakrywa blok albo blok zakrywa pasek; podpowiedź jest ucięta; jutro wygląda tak samo mocno jak dziś albo bez „przyjęte”; dzień bez check-inu ma pasek; kolor paska nie zgadza się z najsłabszą liczbą w podpowiedzi.

### KK – koszt na kafelku (1.24.0, D501)

#### KK1 Koszt na każdym kafelku (D501)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/tile-cost.test.ts`, `tests/web/tile-cost-week.test.ts`, `tests/web/cost-save.test.ts`, `tests/unit/block-costs.test.ts`, `tests/unit/engine/week-cost.test.ts`, `tests/unit/engine/cost-change.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś”, „3 dniach” i „Tygodniu” zobacz kafelki: blok pracy, regenerację, blok z wariantem, blok z własnym kosztem, krótki blok (15 min) i bardzo niski kafelek w „Tygodniu”.
- **Oczekiwany efekt:** w prawym dolnym rogu kafelka trzy liczby na godzinę w kolorach pul („3 · 1 · 1”), regeneracja z minusem („−1 · −2 · −3”); blok z własnym kosztem pokazuje własny, bez niego – wariantu, a bez wariantu – kategorii; w „Tygodniu” skrócony „3·1·1”; na niskim kafelku napis na końcu wiersza nazwy, a gdy i tam brak miejsca – po najechaniu na kafelek.
- **Nie przechodzi, gdy:** któryś kafelek (np. regeneracja) nie ma kosztu; napis zakrywa nazwę; liczby są w lewym rogu; koszt różni się od tego w panelu bloku.

#### KK2 Okienko kosztu (D501)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/tile-cost.test.ts`, `tests/web/tile-cost-week.test.ts`.
- **Jak sprawdzić:** kliknij koszt na kafelku jutrzejszego bloku pracy w „Dziś”, zmień głowę [+] dwa razy i bodźce [−] raz; zamknij okienko; otwórz je znowu i kliknij „Jak kategoria (…)”. To samo z kafelka w „Tygodniu”. Spróbuj zejść poniżej −5 i powyżej 5.
- **Oczekiwany efekt:** okienko przy kafelku tylko dla tego bloku; każda zmiana od razu zmienia napis na kafelku, pole kosztu w panelu bloku i prognozę energii (pasy i pasek); wartości stają na −5 i 5; „Jak kategoria” wraca do kosztu kategorii (napis jak przed zmianą); inne bloki tej kategorii się nie zmieniają.
- **Nie przechodzi, gdy:** zmiana dotyka innych bloków albo kategorii; prognoza się nie przelicza; okienko otwiera panel bloku zamiast siebie; po zamknięciu i otwarciu wartość wraca do starej.

#### KK4 Blok serii i bloki, których już nie zmienisz (D501)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/tile-cost.test.ts`, `tests/web/tile-cost-week.test.ts`.
- **Jak sprawdzić:** zmień koszt bloku z serii w „Dziś”, w „3 dniach” i w „Tygodniu” – wybierz raz „Tylko to”, raz „To i następne”. Kliknij koszt na bloku skończonym i na bloku dnia minionego.
- **Oczekiwany efekt:** w każdym widoku pytanie „Tylko to / To i następne / Cała seria”, a zmiana trafia tam, gdzie wybrałeś; blok skończony i dzień miniony pokazują sam napis, bez okienka.
- **Nie przechodzi, gdy:** w którymś widoku seria nie pyta o zakres; „Tylko to” zmienia całą serię; na bloku skończonym można zmienić koszt.

### KT – drzewo kategorii (1.25.0, D510)

#### KT1 Kategorie w Ustawieniach – pięć kategorii z podkategoriami (D510)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/category-tree.test.ts`, `tests/web/category-tree-save.test.ts`, `tests/web/category-tree-screen.test.ts`, `tests/web/category-tree-log.test.ts`, `tests/fs/category-tree.test.ts`, `tests/e2e/category-tree.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** otwórz w Ustawieniach sekcję Kategorie. Kliknij „+ Kategoria”. Zmień nazwę jednej kategorii. Spróbuj usunąć „Inne”.
- **Oczekiwany efekt:** widać kategorie „Praca”, „Nauka”, „Dom i opieka”, „Wolne” i „Inne”, a w środku każdej ich podkategorie. Nowa kategoria stoi przed „Inne”. Nazwę da się zmienić. Przy „Inne” nie ma „Usuń”. Sekcji „Sposoby regeneracji” nie ma.
- **Nie przechodzi, gdy:** po aktualizacji podkategoria stoi w złej kategorii; brakuje którejś dawnej kategorii; „Inne” da się usunąć.

#### KT2 „więcej” przy podkategorii – kategoria, warianty, archiwum (D510)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/category-tree.test.ts`, `tests/web/category-tree-save.test.ts`, `tests/web/category-tree-screen.test.ts`, `tests/web/category-tree-log.test.ts`, `tests/fs/category-tree.test.ts`, `tests/e2e/category-tree.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** przy podkategorii kliknij „więcej”. Zmień pole „Kategoria” na inną kategorię. Kliknij „+ Wariant”, włącz „koszt jak podkategoria”, wyłącz go i wpisz trzy liczby. Zmień miejsce wariantu i usuń jeden wariant przyciskiem „Usuń”. Sprawdź, że dawne sposoby regeneracji są wśród wariantów „Regeneracji”. Kliknij „Pokaż archiwum” i przywróć usunięty wariant przyciskiem „Przywróć”.
- **Oczekiwany efekt:** zmiana pola „Kategoria” przenosi podkategorię. Lista wariantów ma nazwę, włącznik „koszt jak podkategoria” albo trzy liczby, miejsce, „Usuń” i „+ Wariant”. Dawne sposoby regeneracji są wariantami „Regeneracji”. „Pokaż archiwum” pokazuje usunięte warianty z „Przywróć”. Koszt wariantu zmienia kafelek.
- **Nie przechodzi, gdy:** znikają dawne sposoby regeneracji; koszt wariantu nie zmienia kafelka.

#### KT3 „Usuń” przy kategorii z podkategoriami (D510)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/category-tree.test.ts`, `tests/web/category-tree-save.test.ts`, `tests/web/category-tree-screen.test.ts`, `tests/web/category-tree-log.test.ts`, `tests/fs/category-tree.test.ts`, `tests/e2e/category-tree.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** przy kategorii, która ma podkategorie, kliknij „Usuń”. Zostaw domyślne „Przenieś do …” (Inne) i potwierdź. Powtórz z wyborem „Usuń też podkategorie”. Po potwierdzeniu kliknij „Cofnij” w komunikacie.
- **Oczekiwany efekt:** otwiera się okno z wyborem „Przenieś do …” (domyślnie „Inne”) albo „Usuń też podkategorie”. Po potwierdzeniu pojawia się komunikat z „Cofnij”, który przywraca stan sprzed usunięcia.
- **Nie przechodzi, gdy:** podkategorie znikają bez pytania; „Cofnij” nie przywraca stanu.

#### KT4 Jedna lista „Podkategoria” w panelu bloku, „Tygodniu” i „Sprawach” (D510)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/category-tree.test.ts`, `tests/web/category-tree-save.test.ts`, `tests/web/category-tree-screen.test.ts`, `tests/web/category-tree-log.test.ts`, `tests/fs/category-tree.test.ts`, `tests/e2e/category-tree.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** otwórz panel bloku, okienko nowego bloku w „Tygodniu” i zadanie w „Sprawach” i porównaj listę „Podkategoria”. Na końcu listy wybierz „+ Nowa…”. Sprawdź pole „Kategoria” w nowej podkategorii. Otwórz „Nowy wariant” i zobacz włącznik „koszt jak podkategoria”. Kliknij koszt na kafelku bloku z wariantem, z własnym kosztem i z rutyną.
- **Oczekiwany efekt:** wszystkie trzy miejsca mają jedną listę z nagłówkami kategorii. „+ Nowa…” na końcu otwiera „Nowa podkategoria” z polem „Kategoria”, domyślnie kategorią bloku. „Nowy wariant” ma włącznik „koszt jak podkategoria”. Okienko kosztu na kafelku mówi „Jak podkategoria (…)”, przy wariancie z własnym kosztem „Jak wariant (…)”, a przy rutynie z kosztem „Jak rutyna (…)”.
- **Nie przechodzi, gdy:** w którymś miejscu lista wygląda inaczej; „+ Nowa…” nie otwiera okna z kategorią bloku; napis przy koszcie nie pasuje do rodzaju bloku.

#### KT5 Ctrl K po nazwie kategorii, podkategorii albo wariantu (D510)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/category-tree.test.ts`, `tests/web/category-tree-save.test.ts`, `tests/web/category-tree-screen.test.ts`, `tests/web/category-tree-log.test.ts`, `tests/fs/category-tree.test.ts`, `tests/e2e/category-tree.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** naciśnij Ctrl K i wpisz „Kąpiel”. Wybierz wynik. Powtórz z nazwą kategorii i z nazwą podkategorii.
- **Oczekiwany efekt:** otwiera się Ustawienia z sekcją Kategorie, właściwy wiersz jest rozwinięty i przewinięty do widoku.
- **Nie przechodzi, gdy:** otwiera się inne miejsce; wiersz zostaje zwinięty albo poza widokiem.

### ED – szybka edycja ✎ (1.25.0, D514)

#### ED2 Okno „Podkategoria X” na środku (D514)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/edit-thing.test.ts`, `tests/web/edit-scope.test.ts`, `tests/e2e/edit-thing.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** kliknij ✎ przy podkategorii. Zmień jedno pole i zobacz liczbę „Zmieni N bloków od dziś”. Przeczytaj linię pod liczbą. Naciśnij Esc. Otwórz okno znowu, zmień pole i kliknij „Anuluj”.
- **Oczekiwany efekt:** okno „Podkategoria X” stoi na środku z wypełnionymi polami. Liczba „Zmieni N bloków od dziś” pojawia się po pierwszej zmianie pola. Linia pod liczbą pokazuje skład: dni, szablony, serie. Esc i „Anuluj” nic nie zmieniają.
- **Nie przechodzi, gdy:** zapis następuje przy Esc.

#### ED5 Liczba bloków przy zmianie kosztu (D514)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/edit-thing.test.ts`, `tests/web/edit-scope.test.ts`, `tests/e2e/edit-thing.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** kliknij ✎ przy podkategorii, która jest w blokach dni, szablonów i serii. Porównaj liczbę „Zmieni N bloków od dziś” z blokami, które widzisz w dniach do 62 dni naprzód, w szablonach i w seriach. Sprawdź, czy sesje i wykłady są liczone. Zmień sam koszt przy bloku skończonym dziś.
- **Oczekiwany efekt:** liczba zgadza się z blokami w dniach (do 62 dni naprzód), szablonach i seriach. Sesje i wykłady się nie liczą. Skończone dziś bloki nie liczą się przy zmianie samego kosztu.
- **Nie przechodzi, gdy:** liczba nie zgadza się z blokami w dniach, szablonach albo seriach; liczą się sesje lub wykłady.

### KS – koszt w szablonach i rutynach (1.25.0, D512)

#### KS1 Szablony – koszt na każdym kafelku (D512)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/block-costs.test.ts`, `tests/unit/engine/routine-cost.test.ts`, `tests/web/tile-cost.test.ts`, `tests/e2e/cost-routine.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Szablonach” zobacz prawy dolny róg każdego kafelka. Kliknij koszt na bloku szablonu i zmień go. Sprawdź, czy okienko pyta o serię i od której daty działa („Zmiany od”). Kliknij koszt na sesji i na wykładzie.
- **Oczekiwany efekt:** każdy kafelek w „Szablonach” ma koszt w prawym dolnym rogu. Na bloku szablonu okienko otwiera się jak w „Dziś”. Zmiana nie pyta o serię i działa od daty „Zmiany od”. Sesja i wykład pokazują sam napis.
- **Nie przechodzi, gdy:** brakuje napisu; okienko pyta o serię; zmiana dotyka dni przed „Zmiany od”.

#### KS2 Rutyna – pole „Koszt na godzinę” (D512)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/block-costs.test.ts`, `tests/unit/engine/routine-cost.test.ts`, `tests/web/tile-cost.test.ts`, `tests/e2e/cost-routine.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** otwórz rutynę bez własnego kosztu i zobacz pole „Koszt na godzinę”. Kliknij [+] i [−] i spróbuj wyjść poza −5 albo 5. Kliknij przycisk, który przywraca „jak podkategoria”. Zamknij rutynę i otwórz ją znowu. Sprawdź, że kroki zostają.
- **Oczekiwany efekt:** bez własnego kosztu pole pokazuje koszt podkategorii i „jak podkategoria”. [+] i [−] ustawiają własny koszt w zakresie −5…5. Przycisk wraca do „jak podkategoria”. Po ponownym otwarciu wartość zostaje. Kroki rutyny zostają.
- **Nie przechodzi, gdy:** znikają kroki; wartość wychodzi poza zakres; po ponownym otwarciu wartość się nie zapisała.

#### KS3 Koszt rutyny w „Dziś”, „3 dniach” i „Tygodniu” (D512)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/block-costs.test.ts`, `tests/unit/engine/routine-cost.test.ts`, `tests/web/tile-cost.test.ts`, `tests/e2e/cost-routine.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** utwórz blok z rutyną, która ma koszt, i zobacz kafelek w „Dziś”, „3 dniach” i „Tygodniu”. Ustaw własny koszt bloku i zobacz, że wygrywa. Kliknij „Jak rutyna (…)”. Zmień koszt rutyny i zobacz prognozę energii w „Dziś”.
- **Oczekiwany efekt:** kafelki bloku z rutyną pokazują koszt rutyny. Własny koszt bloku wygrywa. „Jak rutyna (…)” wraca do kosztu rutyny. Prognoza energii zmienia się po zmianie kosztu rutyny.
- **Nie przechodzi, gdy:** kafelek pokazuje koszt podkategorii; prognoza się nie zmienia.

#### KS4 Zaczęty blok rutyny (D512)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/block-costs.test.ts`, `tests/unit/engine/routine-cost.test.ts`, `tests/web/tile-cost.test.ts`, `tests/e2e/cost-routine.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** zacznij blok z rutyną. Po kilku minutach zmień jego koszt w okienku kafelka. Sprawdź pasy energii przed „teraz”.
- **Oczekiwany efekt:** minione minuty zostają po starym koszcie. Okienko kafelka zmienia koszt od teraz.
- **Nie przechodzi, gdy:** minione minuty są przeliczone po nowym koszcie.

#### KS5 Blok z rutyną przestawiony na podkategorię pracy (D512)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/block-costs.test.ts`, `tests/unit/engine/routine-cost.test.ts`, `tests/web/tile-cost.test.ts`, `tests/e2e/cost-routine.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w bloku z rutyną zmień podkategorię na podkategorię pracy. Zobacz koszt kafelka.
- **Oczekiwany efekt:** blok kosztuje jak praca.
- **Nie przechodzi, gdy:** blok dalej kosztuje jak rutyna.

### KP – kopia Ctrl + przeciągnięcie (1.25.0, D513)

#### KP1 „Dziś”: Ctrl + przeciągnięcie bloku (D513)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/block-copy.test.ts`, `tests/web/block-copy-review.test.ts`, `tests/e2e/copy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” przytrzymaj Ctrl i przeciągnij blok na inne miejsce. Puść. Sprawdź oryginał, notatkę i kroki kopii. Kliknij „Cofnij” w dymku „Skopiowano: …”.
- **Oczekiwany efekt:** kursor ma „+”, a kafelek jest przerywany z „+”. Po puszczeniu oryginał zostaje, a kopia stoi w nowym miejscu z notatką i krokami, nieodhaczonymi. Dymek „Skopiowano: … · Cofnij” zdejmuje kopię.
- **Nie przechodzi, gdy:** oryginał się przesuwa albo znika; kopia nie ma notatki lub kroków; „Cofnij” nie działa.

#### KP2 Kopia na zajęte miejsce – rozsuwanie (D513)
- [x] Zastąpione 22.12.2026 – D708 (sztywna oś) / D707 – kopia nie rozsuwa bloków, dymek ostrzega o nakładaniu (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/web/block-copy.test.ts`, `tests/web/block-copy-review.test.ts`, `tests/e2e/copy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** przeciągnij blok z Ctrl na zajęte miejsce, na którym stoją bloki elastyczne. Zobacz w trakcie, jak kolejne bloki się rozsuwają. Sprawdź, że oryginał stoi. Kliknij „Cofnij” raz.
- **Oczekiwany efekt:** kopia przesuwa kolejne bloki elastyczne (widać to w trakcie). Oryginał stoi. Jedno „Cofnij” przywraca godziny i zdejmuje kopię.
- **Nie przechodzi, gdy:** bloki nachodzą na siebie; oryginał został przesunięty.

#### KP3 „Tydzień” i „3 dni”: kopia na inny dzień (D513)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/block-copy.test.ts`, `tests/web/block-copy-review.test.ts`, `tests/e2e/copy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” albo w „3 dniach” przeciągnij blok z Ctrl na inny dzień. Sprawdź dzień źródłowy i komunikaty.
- **Oczekiwany efekt:** na innym dniu powstaje kopia. Dzień źródłowy nie zmienia się. Nie pojawia się „Przeniesiono”.
- **Nie przechodzi, gdy:** blok znika ze źródła.

#### KP4 „Szablony”: nowy blok z Ctrl (D513)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/block-copy.test.ts`, `tests/web/block-copy-review.test.ts`, `tests/e2e/copy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Szablonach” przytrzymaj Ctrl i przeciągnij blok. Kliknij „Cofnij”.
- **Oczekiwany efekt:** powstaje nowy blok szablonu, a oryginał zostaje. „Cofnij” zdejmuje nowy blok.
- **Nie przechodzi, gdy:** przesuwa się oryginał.

#### KP5 „Sprawy” na oś z Ctrl (D513)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/block-copy.test.ts`, `tests/web/block-copy-review.test.ts`, `tests/e2e/copy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Sprawach” przeciągnij zadanie z Ctrl na oś. Zobacz chip. Sprawdź listę niezaplanowanych. Kliknij „Cofnij” raz.
- **Oczekiwany efekt:** chip ma „+”. W bloku pojawia się nowa sprawa. Oryginał zostaje na liście niezaplanowanych. Jedno „Cofnij” działa.
- **Nie przechodzi, gdy:** oryginał dostaje blok.

#### KP6 Kopia bloku zadania (D513)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/block-copy.test.ts`, `tests/web/block-copy-review.test.ts`, `tests/e2e/copy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** skopiuj blok zadania z Ctrl. Na liście są teraz dwie sprawy. Odhacz krok w kopii i sprawdź oryginał. Sprawdź kopię zadania powtarzanego.
- **Oczekiwany efekt:** na liście są dwie sprawy. Odhaczenie kroku w kopii nie odhacza oryginału. Kopia zadania powtarzanego nie ma ↻.
- **Nie przechodzi, gdy:** odhaczenia są wspólne; powstają dwa ciągi powtórzeń.

#### KP7 Załączniki kopii (D513)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/block-copy.test.ts`, `tests/web/block-copy-review.test.ts`, `tests/e2e/copy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** skopiuj blok z załącznikiem. Usuń załącznik w kopii i sprawdź oryginał. Usuń załącznik w oryginale i sprawdź kopię. Edytuj kopię, kliknij „Cofnij” i przeczytaj komunikat.
- **Oczekiwany efekt:** kopia ma własne pliki. Usunięcie załącznika w jednej nie rusza drugiej. „Cofnij” po edycji kopii mówi „Kopii nie cofnięto – plan zmienił się po niej”, a pliki kopii zostają.
- **Nie przechodzi, gdy:** plik oryginału znika.

#### KP8 Blok serii (D513)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/block-copy.test.ts`, `tests/web/block-copy-review.test.ts`, `tests/e2e/copy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w serii skopiuj blok z Ctrl. Sprawdź kopię.
- **Oczekiwany efekt:** kopia to pojedynczy blok bez ↻.
- **Nie przechodzi, gdy:** kopia pojawia się w serii.

#### KP9 Wydarzenia całodniowe (D513)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/block-copy.test.ts`, `tests/web/block-copy-review.test.ts`, `tests/e2e/copy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** przeciągnij belkę wydarzenia całodniowego z Ctrl o dwa dni. Spróbuj kliknąć kopię.
- **Oczekiwany efekt:** kopia ma tę samą długość. Karta wydarzenia się nie otwiera. Oryginał stoi.
- **Nie przechodzi, gdy:** oryginał się przesuwa.

#### KP10 Miesiąc i „Agenda” (D513)
- [x] Zastąpione 22.12.2026 – D706/D707 (T3350, T3356) – miniony blok da się skopiować na teraz/później; reszta wyjątków przechodzi (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/web/block-copy.test.ts`, `tests/web/block-copy-review.test.ts`, `tests/e2e/copy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Miesiącu” przytrzymaj Ctrl i zaznacz kilka dni. Przejdź na „Agenda” i sprawdź. Spróbuj skopiować blok zaczęty, miniony, sesję i wykład. Sprawdź zwykłe przeciąganie.
- **Oczekiwany efekt:** w miesiącu Ctrl dalej zaznacza dni, a „Agenda” bez zmian. Blok zaczęty, miniony, sesja i wykład się nie kopiują. Zwykłe przeciąganie działa jak dotąd.
- **Nie przechodzi, gdy:** Ctrl przestaje zaznaczać dni w miesiącu; blok zaczęty, miniony, sesja albo wykład się kopiuje.

### RE – koszt rutyny w ✎ i na zaczętym bloku (1.25.0, D512, D514)

#### RE1 ✎ rutyny – pole „Koszt na godzinę” (D514)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/cost-routine-change.test.ts`, `tests/web/edit-thing.test.ts`, `tests/web/edit-scope.test.ts`, `tests/web/routine-cost.test.ts`, `tests/e2e/cost-routine.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” otwórz panel bloku rutyny, kliknij ✎ przy „Rutyna”, w polu „Koszt na godzinę” kliknij [+] przy głowie. Zamknij okno przez „Anuluj”. Otwórz je znowu, zmień koszt i kliknij „Zapisz”.
- **Oczekiwany efekt:** [+] zmienia napis tylko w oknie; „Anuluj” i Esc nic nie zapisują (pierwszy Esc zamyka samo okienko kosztu); po „Zapisz” kafelek od razu pokazuje nowy koszt, a „Rutyny” – ten sam koszt.
- **Nie przechodzi, gdy:** koszt zapisuje się przed „Zapisz” albo po „Anuluj”; kafelek nie zmienia się po zapisie.

#### RE2 Zaczęty blok rutyny – nowy koszt od tej chwili (D512, D514)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/cost-routine-change.test.ts`, `tests/web/edit-thing.test.ts`, `tests/web/edit-scope.test.ts`, `tests/web/routine-cost.test.ts`, `tests/e2e/cost-routine.spec.ts`.
- **Jak sprawdzić:** zacznij blok rutyny bez własnego kosztu, po kilku minutach zmień koszt rutyny – raz w „Rutynach”, raz przez ✎.
- **Oczekiwany efekt:** kafelek od razu pokazuje nowy koszt; pasy energii w „Dziś” zmieniają nachylenie od chwili zmiany, minione minuty zostają bez skoku.
- **Też sprawdź:** usuń rutynę w trakcie jej bloku – blok liczy dalej swój koszt; blok skończony przed zmianą pokazuje koszt, z którym biegł.
- **Nie przechodzi, gdy:** zmienia się energia w minionych minutach; zaczęty blok liczy dalej stary koszt.

#### RE3 Własny koszt zaczętego bloku a „Jak rutyna” (D512)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/cost-routine-change.test.ts`, `tests/web/edit-thing.test.ts`, `tests/web/edit-scope.test.ts`, `tests/web/routine-cost.test.ts`, `tests/e2e/cost-routine.spec.ts`.
- **Jak sprawdzić:** zaczętemu blokowi rutyny ustaw własny koszt w okienku kafelka, potem zmień koszt rutyny, a na koniec kliknij w okienku kafelka „Jak rutyna (…)”.
- **Oczekiwany efekt:** własny koszt zostaje po zmianie rutyny; przycisk pokazuje nowy koszt rutyny i do niego wraca.
- **Nie przechodzi, gdy:** zmiana rutyny nadpisuje własny koszt; „Jak rutyna” wraca do starego kosztu.

#### RE4 „Zmieni N bloków” z rutyną (D514)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/edit-scope.test.ts`.
- **Jak sprawdzić:** zmień przez ✎ koszt podkategorii „Rutyny i opieka nad zwierzętami”, gdy część jej bloków ma rutynę z własnym kosztem; potem zmień koszt samej rutyny.
- **Oczekiwany efekt:** przy koszcie podkategorii bloki z rutyną z kosztem się nie liczą; przy koszcie rutyny liczą się tylko bloki tej rutyny bez własnego kosztu.
- **Nie przechodzi, gdy:** liczba obejmuje bloki, których koszt się nie zmieni.

### ZG – zaznaczanie grupowe i zmiany grupowe (1.28.0, D527–D531)

#### ZG1 Zaznaczanie spraw (D527)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/selection.test.ts`, `tests/web/use-selection.test.ts`, `tests/web/cases-select.test.ts` (strona „Sprawy” i panel przy osi), `tests/e2e/cases.spec.ts` (Ctrl+klik dwóch spraw). Ty: rzut oka.
- **Jak sprawdzić:** w „Sprawach” dodaj pięć zadań do „Skrzynki” (A–E). Ctrl+klik A i C, potem Shift+klik E; klik B; Ctrl+A; Esc. Ctrl+klik spraw z różnych list. To samo w panelu „Sprawy” przy osi „Dziś”.
- **Oczekiwany efekt:** Ctrl+klik A i C, Shift+klik E zaznacza A, C, D, E (obwódka); klik B – tylko B; Ctrl+A zaznacza całą listę, w której jest ostatnio kliknięta sprawa; Shift+klik daje zakres tylko w obrębie jednej listy, Ctrl+klik łączy sprawy z różnych list; Esc czyści zaznaczenie. Przy dwóch i więcej nad listami stoi „Zaznaczone: 4 · 3 h 20 min · energia −18 G · −6 E · −4 B · −2 C” (liczba, szacunki, koszt w punktach czterech pul; zużycie z minusem, regeneracja z plusem). Klik w pole sprawy (tytuł, szacunek, przyciski) nie zmienia zaznaczenia; zmiana widoku („Macierz” i z powrotem) je czyści.
- **Nie przechodzi, gdy:** Shift+klik gubi A albo zaznacza przez kilka list; Ctrl+A zaznacza wszystkie listy naraz; napis stoi przy jednej sprawie albo nie ma części „energia”; Esc nie czyści.

#### ZG2 Menu spraw „Zmień N spraw” i linia z „Cofnij” (D528, D529)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/cases-select.test.ts`, `tests/web/cases-group.test.ts`, `tests/unit/engine/cases-group.test.ts`, `tests/fs/cases-group.test.ts`, `tests/web/context-menu.test.ts`, `tests/web/group-line.test.ts`, `tests/e2e/cases.spec.ts` (przeniesienie na „Dziś”). Ty: rzut oka.
- **Jak sprawdzić:** zaznacz trzy sprawy w „Skrzynce” (dwa zadania i prośbę), prawy przycisk (albo Shift+F10 / klawisz menu na wierszu z fokusem) → „Przenieś na listę” → „Dziś”; potem „Kategoria” (podkategoria z listy), „Szacunek” (wpisz 1:30 i Enter), „Zrobione” i „Przywróć”; w linii kliknij „Cofnij”.
- **Oczekiwany efekt:** menu „Zmień 3 sprawy” jest oknem aplikacji (nie systemowym); ✓ przy liście, na której są wszystkie, „—” przy tej, na której jest część; pozycja, która nie pasuje do żadnej, jest wyłączona z podpowiedzią. Po zmianie nad listą stoi „Przeniesiono 3 sprawy · Cofnij” (15 min; kolejna zmiana zastępuje linię); kategoria z prośbą w zaznaczeniu daje „Zmieniono 2 sprawy · pominięto 1: prośba”. „Cofnij” przywraca tylko zmienione pola wszystkich naraz; sprawa zmieniona od tego czasu zostaje, jaka jest, z komunikatem „… zmienione od tego czasu – zostały”. Prawy przycisk na niezaznaczonej zaznacza tylko ją; w polu tekstowym nie otwiera menu aplikacji; Esc zamyka menu.
- **Nie przechodzi, gdy:** otwiera się menu systemowe; zmiana nie pokazuje linii z „Cofnij”; „Cofnij” nadpisuje sprawę zmienioną w międzyczasie albo cofa pola, których nie zmieniono; prośba dostaje kategorię.

#### ZG3 „Zaplanuj…” grupy spraw (D530)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/cases-select.test.ts` (okno „Od której?”), `tests/web/cases-group.test.ts`, `tests/fs/cases-group.test.ts`, `tests/e2e/cases.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** zaznacz trzy sprawy z szacunkami 30, 15 i 30 min, prawy przycisk → „Zaplanuj…”; w oknie „Od której?” zostaw dzień (dziś), wpisz 14:00 i naciśnij Enter. Potem w „Dziś” kliknij „Cofnij” w linii.
- **Oczekiwany efekt:** okno ma dzień (domyślnie dziś) i godzinę podpowiedzianą jako początek najbliższego wolnego miejsca od teraz; bloki stają o 14:00, 14:30 i 14:45 w kolejności listy, a kolejne bloki dnia są rozsunięte (D367); linia „Zaplanowano 3 sprawy · Cofnij” (z „najniższa energia 52 → 44”, gdy dzień ma prognozę energii i zmiana ją zmienia). „Cofnij” zdejmuje wszystkie bloki jednym ruchem, sprawy wracają na listy. Zrobione sprawy się nie planują (przy samych zrobionych pozycja jest wyłączona).
- **Nie przechodzi, gdy:** bloki nakładają się albo stoją w innej kolejności niż lista; „Cofnij” zostawia część bloków; klik „Zaplanuj” gubi wpisaną godzinę.

#### ZG4 Przeciągnięcie zaznaczonych spraw z panelu na oś (D530)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/cases-select.test.ts` (panel, duch), `tests/web/cases-group.test.ts` (upuszczenie grupy, z Ctrl), `tests/fs/cases-group.test.ts`, `tests/e2e/copy.spec.ts` (jedna sprawa z Ctrl). Ty: rzut oka.
- **Jak sprawdzić:** w panelu „Sprawy” przy osi „Dziś” zaznacz trzy sprawy (Ctrl+klik) i przeciągnij jedną z nich na oś (np. 10:00). Powtórz z Ctrl wciśniętym przy puszczeniu. Potem przeciągnij sprawę niezaznaczoną.
- **Oczekiwany efekt:** duch mówi „3 sprawy” (z Ctrl „+ 3 sprawy”); pierwsza sprawa stoi w miejscu upuszczenia, kolejne zaraz za nią w kolejności listy; linia „Zaplanowano 3 sprawy · Cofnij”. Z Ctrl powstają kopie (linia „Skopiowano 3 sprawy”), a oryginały zostają na listach. Niezaznaczona (albo jedna zaznaczona) sprawa leci sama, jak dotąd.
- **Nie przechodzi, gdy:** z zaznaczenia leci tylko jedna sprawa; z Ctrl oryginały znikają z list; bloki stają w jednym miejscu.

#### ZG5 Kalendarz: zaznaczanie dni i zmiany grupowe (D527–D529)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/calendar-selection.test.ts`, `tests/web/day-undo.test.ts`, `tests/fs/window-edits.test.ts` (pobudka grupy), `tests/e2e/group-select.spec.ts` („Kalendarz”). Ty: rzut oka.
- **Jak sprawdzić:** „Kalendarz” → następny miesiąc: Ctrl+klik 7., Shift+klik 13., prawy przycisk → „Typ dnia” → „Wolne”; w linii „Cofnij”. Potem zaznacz kilka dni, w menu wpisz „Pobudka” (7:30, Enter). Spróbuj Shift+strzałek, Ctrl+A, Esc, zwykłego kliknięcia dnia i zmiany miesiąca z zaznaczeniem.
- **Oczekiwany efekt:** siedem dni z obwódką, w pasku działań „Zaznaczone dni: 7”; menu „Zmień 7 dni” z ✓ / „—” przy typie; po zmianie linia „Zmieniono 7 dni · Cofnij” (minione i dzisiejszy pominięte: „· pominięto 2: miniony, dzisiejszy”). „Cofnij” przywraca typ wszystkich naraz; dzień zmieniony od tego czasu zostaje z komunikatem. Shift+← → rozszerza o dzień, Shift+↑ ↓ o tydzień, Ctrl+A zaznacza dni pokazanego miesiąca, Esc czyści; zwykły klik otwiera dzień jak dotąd i nie rusza zaznaczenia; zaznaczenie przeżywa zmianę miesiąca. Pasek działań działa jak dotąd.
- **Nie przechodzi, gdy:** zwykły klik zmienia zaznaczenie; linia stoi przy zmianie jednego dnia; „Cofnij” cofa dzień zmieniony w międzyczasie; zakres Shift gubi dni między miesiącami.

#### ZG6 Zaznaczanie bloków na osi „Dziś” i w „Szablonach” (D527, D528)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/axis-select.test.ts`, `tests/web/group-menu.test.ts`, `tests/web/use-selection.test.ts`, `tests/web/timeline-copy.test.ts`, `tests/e2e/group-select.spec.ts` (oś), `tests/e2e/copy.spec.ts`. Ty: rzut oka (menu: pozycje, a działania – ZG9).
- **Jak sprawdzić:** w „Dziś” (albo na jutrzejszym planie) miej pięć bloków A–E. Ctrl+klik A i C, Shift+klik E; klik B; Esc; Ctrl+klik dwóch bloków; Ctrl+przeciągnięcie bloku; prawy przycisk na zaznaczonym; Ctrl+A; Shift+strzałki. To samo na osi w „Szablonach”.
- **Oczekiwany efekt:** A, C, D, E mają obwódkę i nad osią stoi „Zaznaczone: 4 · 2 h · energia …”; klik B zaznacza tylko B i otwiera jego panel; Esc zamyka panel i zdejmuje zaznaczenie jednego bloku (drugi Esc trafia do okna jak dawniej); grupa dwóch i więcej zostaje po zamknięciu panelu, Esc ją czyści. Ctrl+klik bez ruchu tylko zaznacza (nie kopiuje i nie otwiera panelu), a Ctrl+przeciągnięcie (4 px i więcej) kopiuje jak dotąd (D513). Prawy przycisk (albo Shift+F10) na zaznaczonym otwiera „Zmień N bloków” – podkategoria i wariant z ✓ / „—”, koszt, rutyna, „Przesuń o…”, „Przenieś na dzień…”, odwołaj, zaparkuj, usuń (w „Szablonach” bez trzech ostatnich działań dnia; wyłączone z podpowiedzią, gdy nie pasują do żadnego); na niezaznaczonym – tylko ten blok; Esc zamyka menu. Ctrl+A zaznacza bloki osi tylko z fokusem na osi lub bez fokusu – nie w polu ani w panelu „Sprawy”.
- **Nie przechodzi, gdy:** Ctrl+klik otwiera panel albo kopiuje; Ctrl+przeciągnięcie tylko zaznacza; obwódka zostaje na jednym bloku po zamknięciu panelu; Ctrl+A w polu tekstowym zaznacza bloki; w „Szablonach” menu ma odwołanie albo parkowanie.

#### ZG7 „Tydzień” i „3 dni”: zaznaczanie bloków (D527, D528)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/week-select.test.ts`, `tests/web/day-grid.test.ts`, `tests/e2e/group-select.spec.ts` („Tydzień”), `tests/e2e/week.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” (i w „3 dniach”) Ctrl+klik blok wtorku i blok czwartku; Shift+klik blok piątku; zwykły klik na bloku; Ctrl+A; Esc; prawy przycisk; przeciągnij blok (też z Ctrl).
- **Oczekiwany efekt:** Ctrl+klik zaznacza blok bez otwierania dnia (obwódka, nad kolumnami „Zaznaczone: 2”); Shift+klik zaznacza zakres w kolejności czasu przez dni (dzień, potem początek); zwykły klik otwiera dzień z blokiem jak dotąd; Ctrl+A zaznacza cały widok, Esc czyści; inny tydzień, zakres „3 dni” albo tryb zaczyna bez zaznaczenia; prawy przycisk otwiera „Zmień N bloków” z pozycjami dnia. Przeciąganie i kopiowanie bloku (Ctrl) działa jak dotąd.
- **Nie przechodzi, gdy:** Ctrl+klik otwiera dzień; zaznaczenie zostaje po zmianie tygodnia; Shift zaznacza po kolumnach zamiast po czasie.

#### ZG9 Menu bloków – działania, pomijanie i „Cofnij” (D528, D529)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/group-run.test.ts`, `tests/web/group-days.test.ts`, `tests/web/group-actions.test.ts`, `tests/unit/engine/group-edit.test.ts`, `tests/fs/group-edit.test.ts`, `tests/e2e/group-select.spec.ts` (menu na osi jutra i w „Tygodniu”). Ty: rzut oka, a odwołanie i parkowanie – na dzisiejszym planie.
- **Jak sprawdzić:** w „Dziś” zaznacz cztery bloki, w tym jeden zaczęty; prawy przycisk → „Podkategoria” → inna; potem „Cofnij” w linii. Zaznacz dwa niezaczęte bloki → „Przesuń o…” → „później 15 min”. Zaznacz dwa bloki → „Przenieś na dzień…” → jutro. Zaznacz dwa bloki dziś → „Zaparkuj”, potem „Cofnij”. W „Tygodniu” zaznacz bloki w trzech dniach → „Wariant” → inny → „Cofnij”. W „Szablonach” zaznacz dwa bloki wersji → „Koszt…”.
- **Oczekiwany efekt:** linia „Zmieniono 3 bloki · pominięto 1: zaczęty · Cofnij” (z „najniższa energia A → B”, gdy energia dnia się zmieniła); „Cofnij” przywraca tylko podkategorię, inne pola zostają. Przesunięcie: bloki o 15 min później, kolejne rozsunięte, w linii „przesunięto N bloków”. Przeniesienie: bloki na jutro o tych samych godzinach, jutro rozsunięte. Parkowanie: bloki zaparkowane, „Cofnij” przywraca je do planu. „Tydzień”: trzy dni zmienione jedną zmianą, jedno „Cofnij” przywraca wszystkie. Pozycja, której żaden blok nie przyjmie (np. „Zaparkuj” dla bloków jutra), jest wyłączona z powodem w podpowiedzi. Blok serii zmienia się tylko tego dnia („bloki serii – tylko te dni”).
- **Nie przechodzi, gdy:** zaczęty blok zmienia podkategorię mimo pominięcia; „Cofnij” przywraca też pola zmienione po drodze ręcznie; zmiana w kilku dniach wymaga kilku „Cofnij”; blok serii zmienia się w całej serii.

#### ZG10 Przeciąganie grupy bloków; z Ctrl – kopia grupy (D531)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/group-drag.test.ts`, `tests/web/group-drag.test.ts`, `tests/e2e/group-select.spec.ts` (oś jutra +1 h, „Tydzień” na inny dzień), `tests/e2e/copy.spec.ts`, `tests/e2e/week.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” (jutro) zaznacz dwa bloki Ctrl+klikiem i przeciągnij jeden z nich o godzinę; powtórz z Ctrl; zacznij przeciągać i naciśnij Esc. W „Tygodniu” zaznacz bloki z poniedziałku i przeciągnij jeden na środę; w zaznaczeniu zostaw też blok zaczęty albo z dnia minionego. W „Szablonach” przeciągnij dwa zaznaczone bloki.
- **Oczekiwany efekt:** w trakcie wszystkie zaznaczone stoją na nowych miejscach (oś – przerywane obwódki, „Tydzień” – pasma); po puszczeniu jadą o ten sam czas i dni, kolejne bloki się rozsuwają, linia „Przeniesiono 2 bloki · Cofnij”, jedno „Cofnij” przywraca wszystkie dni. Z Ctrl oryginały zostają, a w miejscu upuszczenia stają kopie („Skopiowano 2 bloki”). Esc odwołuje bez zmian i zostawia zaznaczenie. Blok zaczęty albo z dnia minionego zostaje na miejscu i jest policzony („1 został – już trwa”). Pojedyncze przeciąganie niezaznaczonego bloku działa jak dotąd.
- **Nie przechodzi, gdy:** jedzie tylko chwycony blok; kopia rusza oryginały; zapisana godzina różni się od pokazanej po upuszczeniu; Esc zostawia zmianę albo czyści zaznaczenie.

### SZ – szablon w wybrane dni (1.29.0, D540–D552)

#### SZ1 „Zastosuj do…” szablonu (D540, D541)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-apply.test.ts`, `tests/e2e/template-apply.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** Szablony → szablon z blokami, „Zastosuj do…” → „Jutro” na dniu, który ma własny blok w godzinach jednego z bloków szablonu; potem jeszcze raz „Jutro”; potem na dniu bez kolizji.
- **Oczekiwany efekt:** przy kolizji okno „Bloki „…” kolidują z planem” z „Uzupełnij luki” i „Nadpisz plan”; luki – dochodzą tylko bloki mieszczące się w wolnym czasie, nadpisz – kolidujący blok odwołany, cały szablon w planie; drugi raz bez pytania i bez dublowania; dzień bez kolizji – bez pytania. Typ dnia i pobudka bez zmian; sesje i bloki zaczęte nigdy nie znikają. Linia na stronie szablonu z „Cofnij”.
- **Nie przechodzi, gdy:** pytanie w dniu, który ma już bloki szablonu; bloki się dublują; „Nadpisz” zdejmuje sesję albo zaczęty blok; zmienia się typ dnia.

#### SZ3 „Odwołaj w…” i „Cofnij” (D543, D545)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-apply.test.ts`, `tests/e2e/template-apply.spec.ts`.
- **Jak sprawdzić:** po SZ1 kliknij „Cofnij” w linii; potem „Odwołaj w…” → „Jutro”; na dniu tego szablonu (jego dzień tygodnia) też „Odwołaj w…”.
- **Oczekiwany efekt:** „Cofnij” przywraca wszystkie dni jak przed zmianą; „Odwołaj” zdejmuje tylko bloki szablonu (także w jego własnym dniu), Twoje bloki zostają, zaczęte zostają i są policzone w linii.
- **Nie przechodzi, gdy:** znika Twój blok albo sesja innego szablonu; „Cofnij” zostawia część dni.

#### SZ4 Okno „Zastosuj „…” do dziś” (D546)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/template-apply.spec.ts`, `tests/web/template-apply-text.test.ts`.
- **Jak sprawdzić:** „Zastosuj do…” → „Dziś”; zamknij „Anuluj” i otwórz drugi raz po zmianie wyborów; potem „Jutro”; potem „Wybierz dni…” z zakresem obejmującym wczoraj i jutro.
- **Oczekiwany efekt:** okno „Zastosuj „…” do dziś” z grupami „Godziny dziś” (zaznaczone „Wg planu – godziny szablonu”) i „Minione bloki” (zaznaczone „Dodaj jako zrealizowane”); po ponownym otwarciu znów te same domyślne; „Anuluj” niczego nie zmienia; „Jutro” – bez okna; zakres z wczoraj – okno „… do N dni”, bez grupy „Godziny dziś”, gdy dziś nie jest wybrane; po „Zastosuj” – przy kolizji jak dotąd pytanie „Uzupełnij luki / Nadpisz plan”.
- **Nie przechodzi, gdy:** okno nie pojawia się przy dziś albo dniu minionym; pojawia się przy samych dniach przyszłych albo przy „Odwołaj w…”; okno pamięta poprzedni wybór; „Anuluj” coś zapisuje.

#### SZ5 Dziś wg planu – minione jako zrealizowane albo pominięte (D547)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-apply.test.ts`, `tests/fs/template-done.test.ts`, `tests/web/template-apply-days.test.ts`, `tests/e2e/template-apply.spec.ts`.
- **Jak sprawdzić:** w południe szablon z blokami rano, jednym trwającym teraz według godzin szablonu i wieczornym; „Dziś” → „Wg planu” + „Dodaj jako zrealizowane”; spójrz na oś „Dziś” i energię; „Cofnij”; potem to samo z „Nie dodawaj minionych”; na koniec dzień, w którym rano biegł Twój blok w godzinach bloku szablonu.
- **Oczekiwany efekt:** bloki poranne w godzinach szablonu z ✓, energia i budżet liczą je jak zrobione, linia „dodano N bloków (w tym K zrealizowane)”; blok trwający według planu dochodzi niezaczęty i stoi od teraz; wieczorny – w swojej godzinie. „Cofnij” zdejmuje bloki i ✓. „Nie dodawaj minionych” – poranne nie dochodzą, linia „pominięto N (minione)”. Blok szablonu w czasie Twojego biegu – pominięty, „pominięto N (w tym czasie coś trwało)”, Twój bieg bez zmian.
- **Nie przechodzi, gdy:** cały szablon zaczyna się w chwili dodania; blok miniony bez ✓ albo nie liczy się do energii; po „Cofnij” zostaje ✓ albo blok; blok szablonu nakłada się na Twój rzeczywisty bieg.

#### SZ6 Dziś „W czasie rzeczywistym – od teraz” (D548)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-apply.test.ts`, `tests/e2e/template-apply.spec.ts`.
- **Jak sprawdzić:** szablon zaczynający się rano blokiem elastycznym, z blokiem stałym i sesją po południu i blokiem późnym wieczorem; „Dziś” → „W czasie rzeczywistym – od teraz”; potem szablon zaczynający się po teraz (np. o 18:00).
- **Oczekiwany efekt:** pierwszy blok elastyczny zaczyna się teraz, kolejne elastyczne zachowują odstępy i kolejność (w drugim szablonie – przesunięte wcześniej); blok stały i sesja na swoich godzinach; zakotwiczone za kotwicą; blok, który wyszedłby za koniec doby (po 04:00 następnej nocy), pominięty – „pominięto N (poza dobą)”; stały blok, który już minął, idzie według wyboru „Minione bloki”.
- **Nie przechodzi, gdy:** przesuwa się sesja albo blok stały; zmieniają się odstępy między blokami elastycznymi; blok trafia za koniec doby.

#### SZ7 Dni minione (D549)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-apply.test.ts`, `tests/fs/template-done.test.ts`.
- **Jak sprawdzić:** „Wybierz dni…” – dwa dni minione; najpierw „Nie dodawaj minionych”, potem „Dodaj jako zrealizowane”; zajrzyj w Kalendarzu do tych dni.
- **Oczekiwany efekt:** „Nie dodawaj minionych” – dni minione bez zmian, linia albo komunikat „pominięto N (minione)”; „Dodaj jako zrealizowane” – bloki w godzinach szablonu z ✓ (poza tymi, w których czasie coś biegło); „Cofnij” przywraca dni.
- **Nie przechodzi, gdy:** „Nie dodawaj minionych” coś dopisuje do dnia minionego; bloki dni minionych bez ✓ po „Dodaj jako zrealizowane”.

### PX – „×” i wolne pole w panelu ikony (1.31.0, D558)

#### PX3 Kliknięcie w wolne pole otwiera okno główne
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/panel-close.test.ts` (wolne pole i tekst – okno; przycisk, przycisk zsunięty, rozwinięte „Skończył się o…” – nie). Ty: rzut oka.
- **Jak sprawdzić:** otwórz panel i kliknij w puste miejsce (np. obok nazwy bloku albo w odstęp pod paskiem). Potem otwórz panel, rozwiń „+” i kliknij obok pola.
- **Oczekiwany efekt:** pierwsze kliknięcie: panel znika, okno główne wychodzi na wierzch; kliknięcie obok rozwiniętego pola nic nie otwiera, a przyciski panelu robią swoje bez otwierania okna.
- **Nie przechodzi, gdy:** wolne pole nic nie robi; przycisk paska (Start, Pauza, „Prośba ▸”) otwiera dodatkowo okno; wciśnięcie przycisku, zsunięcie i puszczenie obok otwiera okno; kliknięcie przy rozwiniętym polu albo „Skończył się o…” otwiera okno.

### SK1 – „Przelicz koszty ×N” (1.35.0, D566, D567)

#### SK1.1 Okno „Przelicz koszty ×N” z Ustawień i Ctrl+K – mnożnik, pule, zakres i podgląd „przed → po”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/cost-scale.test.ts`, `tests/web/cost-scale-dialog.test.ts`, E2E `screens.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w Ustawieniach → Kategorie kliknij „Przelicz koszty ×N…” (oraz otwórz je przez Ctrl+K „Przelicz koszty ×N”). Zmień mnożnik na ×1,5, odznacz część pul i zakresów, potem wybierz ×1. Zamknij Esc albo „Anuluj”.
- **Oczekiwany efekt:** domyślnie ×2, zaznaczone wszystkie pule G · E · B · C i cały zakres; podgląd pokazuje każdą zmianę „przed → po” czterema liczbami, licznik zmian i oznaczenie „przycięte (…)” przy pulach uciętych do ±5; pozycje bez zmiany są pominięte; przy ×1 napis „Nic się nie zmienia.” i przycisk „Przelicz” nieaktywny; Esc i „Anuluj” nic nie zapisują.
- **Nie przechodzi, gdy:** podgląd pokazuje pozycje, które się nie zmieniają; brakuje oznaczenia przycięcia do ±5; przy ×1 da się kliknąć „Przelicz”; Ctrl+K nie otwiera okna.

#### SK1.2 „Przelicz” od jutra i „od dziś” – podkategorie, rutyny, szablony, serie i bloki dni
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/cost-scale.test.ts`, `tests/unit/engine/cost-scale.test.ts`. Ty: rzut oka na Twoje dane.
- **Jak sprawdzić:** przy pasku Ustawień „od jutra” przelicz koszty (np. ×1,5 na wybranej puli); sprawdź podkategorię, rutynę z własnym kosztem, szablon i zaplanowany dzień przyszły oraz dzień miniony. Osobno przełącz pasek na „od dziś” przy zaczętym i niezaczętym bloku z własnym kosztem.
- **Oczekiwany efekt:** jeden zapis zmienia podkategorie i warianty wpisem ustawień od wybranej daty, szablony i serie – nową wersją od tej daty, bloki z własnym kosztem – w dniach od tej daty, a rutyny – od razu; dni minione i bloki już zaczęte (lub minięte) zostają bez zmian.
- **Nie przechodzi, gdy:** zmienia się dzień miniony albo zaczęty blok z własnym kosztem; szablon traci wcześniejszą wersję zamiast dostać wersję od daty zmiany; wariant „jak podkategoria” dostaje własny koszt.

#### SK1.3 Linia „Przeliczono N kosztów · Cofnij” i koszt zmieniony w międzyczasie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/cost-scale.test.ts`, `tests/web/cost-scale-dialog.test.ts`, E2E `screens.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** po „Przelicz” kliknij „Cofnij” w linii w sekcji „Kategorie” (albo Ctrl+Z). Potem przelicz ponownie, zmień ręcznie koszt jednej podkategorii albo rutyny i kliknij „Cofnij”.
- **Oczekiwany efekt:** linia „Przeliczono N kosztów ×… · Cofnij”; „Cofnij” przywraca wszystkie przeliczone koszty do wartości sprzed przeliczenia; koszt zmieniony ręcznie w międzyczasie zostaje na Twojej nowej wartości, a dymek mówi „Cofnięto · 1 koszt zmieniony w międzyczasie – został”.
- **Nie przechodzi, gdy:** „Cofnij” nadpisuje koszt, który zmieniłeś ręcznie po przeliczeniu; brak komunikatu o pozostawionym koszcie; po „Cofnij” zostają przeliczone wartości.

### SK2 – własny mnożnik „Przelicz koszty ×N” (1.36.0, T2431)

#### SK2.1 Własny mnożnik „Przelicz koszty ×N” – „1,3”, zła wartość
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/cost-scale.test.ts` (`parseScaleFactor`, dokładność), `tests/web/cost-scale-dialog.test.ts` („Własny mnożnik”). Ty: rzut oka.
- **Jak sprawdzić:** w oknie „Przelicz koszty ×N” wybierz z listy „Własny…”, wpisz `1,3`, potem `1.3`; następnie `0`, `abc` i `1,,3`; na koniec `1,3` i „Przelicz”.
- **Oczekiwany efekt:** obok listy pojawia się pole z bieżącym mnożnikiem (np. „2”); przy `1,3` i `1.3` podgląd liczy z mnożnikiem 1,3 (np. 3 → 4, 2 → 3); przy złej wartości pole ma czerwoną ramkę, obok „Podaj liczbę większą od 0, np. 1,3.”, podgląd znika („Podaj mnożnik, żeby zobaczyć podgląd.”), a „Przelicz” jest nieaktywne; po „Przelicz” linia „Przeliczono N kosztów ×1,3 · Cofnij”.
- **Nie przechodzi, gdy:** przecinek nie jest przyjmowany; przy złej wartości da się kliknąć „Przelicz” albo widać stary podgląd; zapisane koszty nie odpowiadają mnożnikowi 1,3; powrót do mnożnika z listy zostawia pole.

### EA1 – energia przed check-inem (1.36.0, T2430)

#### EA1.1 Pasy energii przy osi „Dziś” przed check-inem, po „Pomiń” i na dniu przyszłym – „przyjęte”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/energy-draw.test.ts` (pasy przyjęte, oś „Dziś” bez check-inu), `tests/unit/engine/multi-day.test.ts`. Ty: rzut oka rano.
- **Jak sprawdzić:** rano przed check-inem otwórz „Dziś”; potem kliknij „Pomiń” w check-inie; otwórz dzień przyszły (PgDn w „Dziś” albo klik w nagłówek jutra w „Tygodniu”); wróć na dziś i wypełnij check-in.
- **Oczekiwany efekt:** przed check-inem, po „Pomiń” i na dniu przyszłym obok osi stoją cztery pasy G · E · B · C, przygaszone, pod literami podpis „przyjęte”; dziś przy kresce „teraz” cztery liczby (przygaszone) z prognozy od 100 o 04:00; po check-inie pasy od razu pełne, podpis znika, liczby wyraźne; dzień miniony bez check-inu – bez pasów.
- **Nie przechodzi, gdy:** przed check-inem nie ma pasów; pasy przyjęte nie są przygaszone albo nie mają podpisu „przyjęte”; po check-inie zostaje podpis lub przygaszenie; w historii dnia albo w statystykach pojawia się check-in, którego nie zrobiłeś.

#### EA1.2 Kolumna dzisiejsza „Tygodnia” i „3 dni” przed check-inem – „przyjęte”, po check-inie pełna
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/day-grid.test.ts` (kolumna dziś przyjęta), `tests/unit/engine/multi-day.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** przed check-inem (albo po „Pomiń”) otwórz „Tydzień” i „3 dni”; potem wypełnij check-in i wróć do nich.
- **Oczekiwany efekt:** kolumna dzisiejsza ma pasek energii jaśniejszy z podpisem „przyjęte” – jak dni przyszłe; po check-inie pasek pełny, bez podpisu.
- **Nie przechodzi, gdy:** kolumna dzisiejsza przed check-inem nie ma paska; pasek nie jest jaśniejszy albo nie ma podpisu; po check-inie podpis zostaje.

### KZ1 – koszt na godzinę od −100 do 100 (1.37.0, D568, T2440)

#### KZ1.1 Koszt do ±100 wpisany w okienku kafelka i w „Koszt…” kilku bloków; 101 odrzucone
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/tile-cost.test.ts`, `tests/web/axis-select.test.ts` (pole kosztu), `tests/e2e/group-select.spec.ts` (bodźce 40 w „Tygodniu”). Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” kliknij koszt na kafelku niezaczętego bloku, w polu głowy wpisz `40` i Tab; potem `101`, `1,5` i `−20`; kliknij [+] przy 100. Zaznacz dwa bloki (Ctrl+klik), prawy przycisk → „Koszt…”, wpisz `55` w emocjach, „Zastosuj”. Na koniec Ustawienia → Kategorie: koszt podkategorii `80`.
- **Oczekiwany efekt:** nagłówek okienka mówi „od −100 do 100”; `40` zapisuje się od razu (napis na kafelku „40 · …”, prognoza się przelicza); `101` i `1,5` – czerwona ramka, powód pod polem, wartość wraca do zapisanej, nic się nie zapisuje; `−20` przyjęte; [+] przy 100 wyłączony; oba zaznaczone bloki mają emocje 55, linia „Zmieniono 2 bloki · Cofnij”; podkategoria przyjmuje 80.
- **Nie przechodzi, gdy:** pole nie przyjmuje liczby większej niż 5; 101 albo ułamek się zapisuje; po odmowie zostaje zła liczba; „Zastosuj” nie niesie wpisanej wartości.

#### KZ1.2 Duży koszt w energii i napis na kafelku – pasy, suma równoległych, miejsce napisu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** testy silnika energii (koszt 100, suma równoległych do 100/h), `tests/web/tile-cost-week.test.ts` (`costRoom`). Ty: rzut oka.
- **Jak sprawdzić:** po check-inie daj blokowi 60 min koszt głowy `30`; obejrzyj pasy energii przy osi „Dziś”. Potem daj blokowi `−100 · −100 · −100 · −100` i obejrzyj kafelek w „Dziś”, „3 dniach” i „Tygodniu”.
- **Oczekiwany efekt:** pas głowy spada w trakcie bloku o ok. 90 punktów (30 × 3), nie więcej niż do 0; napis kosztu na kafelku jest cały (w bardzo wąskiej kolumnie może być ucięty – pełny w podpowiedzi po najechaniu), godziny obok skracają się wielokropkiem, napis nie wychodzi poza kafelek ani nie zasłania sąsiedniej kolumny.
- **Nie przechodzi, gdy:** energia spada tak, jakby koszt był 5; napis nachodzi na godziny albo wychodzi poza kafelek; pas schodzi poniżej 0.

### N – ciąg „lżejsza obsługa” (1.38.0, D569–D634)

#### N7.1 Ustawienia: „Bufory dekompresji” wyłączone, z progami
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ustawienia → „Plan dnia”.
- **Oczekiwany efekt:** przełącznik „Bufory dekompresji” wyłączony, progi 45 min i 3/h, pasek daty.
- **Nie przechodzi, gdy:** domyślnie włączony, brak progów.

#### N7.2 Wyłączone – brak buforów
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** dzień z blokiem 90 min o koszcie 4, przy wyłączonym ustawieniu.
- **Oczekiwany efekt:** brak „Dekompresji”, godziny bez zmian.
- **Nie przechodzi, gdy:** cokolwiek się przesunie.

#### N7.3 Bufor po długim kosztownym bloku (Dziś i Tydzień)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** włącz od jutra; jutro blok 90 min z kosztem emocji 4, za nim blok elastyczny i stały; to samo obejrzyj w „Tygodniu”.
- **Oczekiwany efekt:** zaraz po bloku „Dekompresja” 15 min (zieleń morska, filiżanka), następny elastyczny +15 min, stały na miejscu.
- **Nie przechodzi, gdy:** brak bufora, nakładanie, stały przesunięty.

#### N7.4 Krótki albo tani blok – bez bufora
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** blok 30 min albo blok o koszcie 2.
- **Oczekiwany efekt:** bez bufora.
- **Nie przechodzi, gdy:** bufor się pojawia.

#### N7.5 Dziś: bufor startuje sam
- [x] Zastąpione 22.12.2026 – D708 p.5, D712 (1.42) – bufor nigdy nie startuje ani nie wstawia się sam; jest tylko propozycja „Wstaw” (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** dziś „Skończyłem” na takim bloku, pracuj dalej na komputerze.
- **Oczekiwany efekt:** pasek „Dekompresja · 15 min” sam, bez dźwięku, koniec po 15 min; „Dalej” kończy wcześniej.
- **Nie przechodzi, gdy:** brak startu, dźwięk, koniec przy pierwszym użyciu komputera.

#### N7.6 „Przedłuż” źródła
- [x] Zastąpione 22.12.2026 – D695/D696 p.9, D712 – długość z kosztu całego bloku (nie z godzin), regeneracja wstawiana dopiero „Wstaw” (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** „Przedłuż” +30 na bloku z buforem.
- **Oczekiwany efekt:** bufor za nowym końcem, 20 min.
- **Nie przechodzi, gdy:** bufor zostaje na starym miejscu albo ma inną długość.

#### N7.7 Blok na buforze zabiera go
- [x] Zastąpione 22.12.2026 – D712 (zwykły blok Regeneracji zamiast osobnego rodzaju „bufor”), D708 (nakładanie z „Rozsuń” zamiast zabierania) (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** przeciągnij blok pracy na bufor (także pierwsza minuta, kopia Ctrl); posiłek; blok w tle; zmiana długości bloku już leżącego na buforze.
- **Oczekiwany efekt:** ostrzeżenie w trakcie, zapis od razu, bufor znika, dymek; „Cofnij” przywraca oba; posiłek zabiera po cichu; blok w tle nie zabiera; zmiana długości bloku już leżącego na buforze go nie zabiera.
- **Nie przechodzi, gdy:** blokada zapisu, bufor zostaje pod blokiem pracy.

#### N7.8 „Usuń” na buforze
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Usuń” na buforze, potem „Cofnij”.
- **Oczekiwany efekt:** bufor znika, „Cofnij” go przywraca.
- **Nie przechodzi, gdy:** bufor wraca sam albo nie wraca po „Cofnij”.

#### N7.9 Wyłączenie od dziś
- [x] Zastąpione 22.12.2026 – D712 – zapisane bufory i wstawione regeneracje to zwykłe bloki; wyłączenie zdejmuje tylko propozycje (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** wyłącz ustawienie od dziś.
- **Oczekiwany efekt:** przyszłe bufory znikają, minione zostają.
- **Nie przechodzi, gdy:** minione bufory znikają.

#### N7.10 Zajęcia o wysokim koszcie
- [x] Zastąpione 22.12.2026 – D712/D713 – wstawiona regeneracja to zwykły blok „po bloku” (komentarz w tests/unit/engine/decompress.test.ts: czekanie bufora na koniec sesji odeszło z buforami planu) (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** zajęcia o wysokim koszcie.
- **Oczekiwany efekt:** bufor dopiero po ich końcu.
- **Nie przechodzi, gdy:** bufor stoi w trakcie zajęć.

#### N7.11 Sprawa z panelu na bufor
- [x] Zastąpione 22.12.2026 – D712 (brak osobnego bufora), D708 (nakładanie zamiast zabierania) (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** przeciągnij sprawę z panelu na bufor; potem grupę spraw.
- **Oczekiwany efekt:** sprawa stoi, bufor znika, „Cofnij” przywraca; grupa spraw – jeden dymek.
- **Nie przechodzi, gdy:** bufor zostaje pod sprawą albo dymków jest kilka.

#### N7.12 Szablony przy włączonych buforach
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** edytor szablonów i „Zastosuj szablon” przy włączonych buforach.
- **Oczekiwany efekt:** brak „Dekompresji”, godziny bez zmian.
- **Nie przechodzi, gdy:** bufor widać w szablonie.

#### N7.13 Dziś: inny blok po końcu źródła
- [x] Zastąpione 22.12.2026 – D708 p.5, D712 – brak samoczynnego bufora (nic do zniknięcia ani zaparkowania) (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** dziś po końcu kosztownego bloku od razu zacznij inny; potem zaparkuj bufor.
- **Oczekiwany efekt:** bufor znika, przesunięty blok wraca na godzinę; zaparkowany bufor – przygaszony w „Zaparkowane”, przesunięty blok wraca.
- **Nie przechodzi, gdy:** dziura albo fantomowy kafel.

#### N7.14 „Dodaj” w „Tygodniu” w miejscu bufora
- [x] Zastąpione 22.12.2026 – D712 – brak bufora jako osobnego rodzaju (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** „Dodaj” w „Tygodniu” blok pracy w miejscu bufora.
- **Oczekiwany efekt:** bufor znika, dymek.
- **Nie przechodzi, gdy:** bufor zostaje pod nowym blokiem.

#### N7.15 Upuszczenie na prawą część kafla „Dekompresja”
- [x] Zastąpione 22.12.2026 – D712 (brak kafla „Dekompresja”), D720 (prawa połowa przy chwycie = zamiana miejscami) (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** upuść blok na prawą część kafla „Dekompresja” (Dziś, Tydzień).
- **Oczekiwany efekt:** blok nie dołącza „obok”, staje o godzinie upuszczenia.
- **Nie przechodzi, gdy:** blok znika z osi.

#### N17.1 „Później o 30” z bloku A
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Dziś” → jutro: A 18:00 (1 h), B 19:00 (1 h 15), stały F 20:30 (1 h), C 21:30 (30 min), D 23:00 (30 min); prawy przycisk na A → „Przesuń resztę dnia o…” → „Później o…” → 30 min.
- **Oczekiwany efekt:** A 18:30, B 21:30 (za F), C 22:45, D 23:30, F 20:30; linia „Przesunięto 4 bloki · praca kończy się po maksimum (…) · Cofnij”.
- **Nie przechodzi, gdy:** F się rusza, B nachodzi na F, inna liczba, brak ostrzeżenia, blokada.

#### N17.2 „Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Cofnij” w linii albo Ctrl+Z po N17.1.
- **Oczekiwany efekt:** wszystkie godziny jak przed zmianą.
- **Nie przechodzi, gdy:** którakolwiek godzina inna niż przed zmianą.

#### N17.3 Od trwającego bloku
- [x] Zastąpione 22.12.2026 – D736 (1.47.0) – „Przesuń resztę dnia” przesuwa też bloki stałe; zostają sesje, wykłady, zjazdy i bloki zaczęte (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** dziś zacznij blok, „Później o 15” z niego.
- **Oczekiwany efekt:** trwający, sesje i stałe zostają, elastyczne po nim (także za sesją) +15.
- **Nie przechodzi, gdy:** ruszy się trwający blok, sesja albo stały.

#### N17.4 „Wcześniej o 60”
- [x] Zastąpione 22.12.2026 – D677 (1.39.0, sztywno wcześniej, nakładanie z ostrzeżeniem), D684, D736 (1.47.0, stałe też jadą) (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** „Wcześniej o 60” z bloku tuż za innym / stałym; z blokiem zakotwiczonym za nim; z blokiem zaplanowanym pod stałym.
- **Oczekiwany efekt:** nic przed teraz, przed blokiem przed nim ani przed stałym; zakotwiczony zaraz za nim, następny za zakotwiczonym; blok zaplanowany pod stałym – godzina bez zmian, poza liczbą w linii.
- **Nie przechodzi, gdy:** blok wchodzi przed „teraz”, przed blok, który zostaje, albo przed stały.

#### N17.5 „Tydzień” / „3 dni”: dwa dni naraz
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ctrl+klik bloków dwóch dni → „Później o 15”.
- **Oczekiwany efekt:** każdy dzień od swojego zaznaczonego, jedna linia, jedno „Cofnij” dla obu; blok leżący w planie na stałym – zapisany tam, gdzie pokazuje go kolumna.
- **Nie przechodzi, gdy:** dwie linie albo „Cofnij” cofa tylko jeden dzień.

#### N17.6 Ostatni stały blok dnia i „Szablony”
- [x] Zastąpione 22.12.2026 – D736 (1.47.0) – stały blok jedzie z resztą, więc ostatni stały ma czynną pozycję (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** prawy przycisk na ostatnim stałym bloku dnia (Dziś i Tydzień); menu w „Szablonach”.
- **Oczekiwany efekt:** pozycja wyłączona z powodem; w „Szablonach” jej nie ma.
- **Nie przechodzi, gdy:** pozycja działa albo jest w „Szablonach”.

#### N17.7 Z buforami dekompresji
- [x] Zastąpione 22.12.2026 – D708 p. 5, D711, D712 (1.42.0) – bufor = proponowany blok Regeneracji, nie wstawia się sam (odbiór maszynowy T6267, D1093)
- **Jak sprawdzić:** bufory włączone, źródło 90 min z kosztem → „Później o 30”; potem „Wcześniej”.
- **Oczekiwany efekt:** bufor za nowym końcem źródła, bez ostrzeżenia „Na miejscu dekompresji”; „Wcześniej” – następny blok stoi za pełnym buforem tam, gdzie zapisano jego godzinę.
- **Nie przechodzi, gdy:** bufor przykryty albo ostrzeżenie o miejscu bufora.

#### N17.8 Koniec doby
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** przy końcu doby stały 03:57/03:59 i bloki przesuwane za niego.
- **Oczekiwany efekt:** każdy blok zostaje w planie (≤ 03:59, nie przed stałym), linia „za końcem doby”.
- **Nie przechodzi, gdy:** blok znika z planu.

#### N17.10 Grupa równoległa z zaparkowanym blokiem
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** grupa równoległa z zaparkowanym blokiem obok – „Wcześniej o 30” z pierwszego.
- **Oczekiwany efekt:** zaparkowany zostaje na starej godzinie, poza grupą.
- **Nie przechodzi, gdy:** zaparkowany jedzie z grupą.

#### N1.1 Ustawienie „Bloki przy komputerze jednym ciągiem”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ustawienia → „Pytania w ciągu dnia”.
- **Oczekiwany efekt:** przełącznik wyłączony; włączenie z „od jutra / od dziś / od daty”.
- **Nie przechodzi, gdy:** domyślnie włączony, brak przełącznika.

#### N1.2 Ciąg A → B
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** od dziś; A przy komputerze, B przy komputerze o godzinie końca A; pracuj do 0:00.
- **Oczekiwany efekt:** A skończony, B biegnie, „Dalej: B · Cofnij” ~10 s, bez „Dalej?”, dwa wiersze w „Zrobione automatycznie”.
- **Nie przechodzi, gdy:** „Dalej?”, B nie rusza, brak linii.

#### N1.3 „Cofnij” w 10 s
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Cofnij” w ciągu 10 s od startu B.
- **Oczekiwany efekt:** A biegnie dalej, B niezaczęty, „Dalej?”; ciąg nie wraca (także po „Przedłuż”).
- **Nie przechodzi, gdy:** ciąg wraca albo A jest skończone.

#### N1.4 Bezczynność przed końcem A
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** 3 min bez klawiatury i myszy przed końcem A.
- **Oczekiwany efekt:** „Dalej?” jak dotąd.
- **Nie przechodzi, gdy:** ciąg rusza mimo bezczynności.

#### N1.5 Przypadki bez ciągu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** osobno: B 6 min po końcu, B posiłek, sesja/wykład/dojazd w 5 min, trwające okno stałego, bufor dekompresji po A, A ostatni blok pracy, B za zatwierdzoną granicą.
- **Oczekiwany efekt:** zawsze „Dalej?”.
- **Nie przechodzi, gdy:** w którymkolwiek przypadku B rusza sam.

#### N1.9 Nieaktualny pasek
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** wyłączone; „Dalej?” dla A, w oknie głównym zacznij B, potem „Dalej” w starym pytaniu; osobno A skończone w oknie – „Dalej” na pasku; A zapauzowane.
- **Oczekiwany efekt:** B biegnie, „Już biegnie: B”; „Dalej” zaczyna B („Zaczęto: B · Cofnij”); zapauzowane – „ten blok jest teraz zapauzowany”.
- **Nie przechodzi, gdy:** stary pasek trafia w inny blok.

#### N12.2 Pole liczby w oknie i panelu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w pasku okna głównego albo w panelu ikony wpisz 5 w polu „ciało” i Enter, potem 500.
- **Oczekiwany efekt:** ciało 5 na pasku i kafelku; 500 odrzucone z powodem pod polem.
- **Nie przechodzi, gdy:** 500 się zapisze albo pole jest na pasku pulpitu.

#### N12.3 „Jak podkategoria” i koniec bloku
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** zmiana „Jak podkategoria (…)”, potem zakończ blok i otwórz „⋯”.
- **Oczekiwany efekt:** koszt wraca do podkategorii; po końcu bloku nie ma „Koszt ▸”; prognoza energii zmienia się od chwili zmiany, wcześniejsze minuty bez zmian.
- **Nie przechodzi, gdy:** zmieniają się minione minuty albo „Koszt ▸” zostaje bez bloku.

#### N2.1 Dopisek krótkiej nocy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** wieczorem pisz albo ruszaj myszą ≥ 30 min po porze snu (np. pora snu 23:00, ostatnie pisanie 01:40), rano otwórz plan poranny i przejdź do pytań o objawy.
- **Oczekiwany efekt:** pod „Spałem krócej niż zwykle?” dopisek „Wczoraj przy komputerze do 01:40 (pora snu 23:00)”, zaznaczone „tak”.
- **Nie przechodzi, gdy:** brak dopisku, godzina to wyłączenie komputera zamiast ostatniego pisania, „tak” nie jest zaznaczone.

#### N2.2 Sam włączony komputer się nie liczy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** zostaw komputer włączony bez dotykania od 23:10 do 02:00 (albo uśpiony, który sam się wybudza w nocy).
- **Oczekiwany efekt:** rano bez dopisku, odpowiedzi „nie”.
- **Nie przechodzi, gdy:** dopisek się pojawia (liczy się sam włączony / wybudzony komputer).

#### N2.3 Drugi komputer i zmiana odpowiedzi
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** pisz do 01:40 na drugim komputerze, check-in otwórz na pierwszym; zmień „tak” na „nie”, przejdź na inny ekran i wróć, potem „Zapisz”.
- **Oczekiwany efekt:** dopisek na pierwszym komputerze, „nie” zostaje po powrocie, zapisuje się „nie”, przed „Zapisz” w logu nie ma check-inu.
- **Nie przechodzi, gdy:** „tak” wraca po zmianie ekranu, zapisuje się „tak”, check-in trafia do logu przed „Zapisz”.

#### N4.1 „Gorszy dzień” – przyjęcie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w „Dziś” zaplanuj na później blok rutyny z wersją „na gorsze dni”, w planie porannym kliknij „Gorszy dzień” w nagłówku.
- **Oczekiwany efekt:** dymek „Gorszy dzień: 1 rutyna na gorsze dni, granica X → X−1 h · Cofnij”; rutyna w wersji na gorsze dni; propozycja granicy wcześniej (nie przed teraz); w nagłówku znak „Gorszy dzień · Cofnij”; na karcie granicy „; gorszy dzień – 1 h wcześniej”.
- **Nie przechodzi, gdy:** przełącza się rutyna zaczęta albo minięta, granica wypada przed teraz albo nie ma znaku.

#### N4.2 „Gorszy dzień” – „Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Cofnij” przy znaku albo w dymku; drugi raz to samo, ale przed cofnięciem przełącz rutynę ręcznie na zwykłą.
- **Oczekiwany efekt:** najpierw wersja zwykła, granica jak przedtem, przycisk wraca, dymek „Cofnięto gorszy dzień.”, propozycja nie wraca; za drugim razem dymek „zostaje: 1 rutyna zmieniona w międzyczasie”.
- **Nie przechodzi, gdy:** cofnięcie nadpisuje zmianę zrobioną po przyjęciu albo znak zostaje.

#### N4.3 Propozycja „Gorszy dzień?” po check-inie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** check-in z „tak” w dwóch pulach bez ustawienia; potem Ustawienia → Plan dnia – włącz „Proponuj „Gorszy dzień” po check-inie” od dziś, powtórz check-in, kliknij „×”.
- **Oczekiwany efekt:** bez ustawienia brak propozycji; z ustawieniem linia „Gorszy dzień? · Przyjmij · ×”; „×” chowa ją do końca dnia; jedno „trochę” w puli – bez propozycji.
- **Nie przechodzi, gdy:** propozycja bez ustawienia, przy jednej puli, przy samych „trochę” w jednej puli albo po „×”.

#### N9.1 Nazwa w miejscu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w „Dziś” kliknij blok, naciśnij F2, wpisz „Raport”, Enter; potem F2, wpisz coś i Esc; potem F2, wyczyść pole, Enter. W „Tygodniu” dwukliknij nazwę bloku i wpisz nową, kliknij obok; pojedynczy klik w nazwę.
- **Oczekiwany efekt:** nazwa „Raport” na kafelku i w panelu; Esc nic nie zmienia; puste – nazwa jak podkategoria. W „Tygodniu” dwuklik nie przenosi do „Dziś”, a nazwa się zmienia. Pojedynczy klik w nazwę otwiera dzień po krótkiej chwili. Blok serii zmienia nazwę tylko w tym dniu.
- **Nie przechodzi, gdy:** dwuklik przenosi do „Dziś”; Delete lub strzałki w polu usuwają lub przesuwają blok; Esc zamyka panel albo zdejmuje zaznaczenie; zmiana nazwy wystąpienia serii zmienia inne dni.

#### N20.1 Obwódka przy przyczynie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** zaplanuj na jutro drogi blok (np. głowa 30/h przez 2 h) i lekki później; otwórz jutro w „Dziś”, potem „Tydzień” i „3 dni”; najedź na kafelek z obwódką, potem Tab na kafelek.
- **Oczekiwany efekt:** obwódka w kolorze głowy tylko na drogim bloku; podpowiedź „Tu głowa schodzi poniżej rezerwy (… → …)”; dzień bez zejścia – żadnej obwódki; te same kafelki we wszystkich trzech widokach.
- **Nie przechodzi, gdy:** obwódka na bloku po zejściu albo na kilku; podpowiedź wychodzi poza okno albo otwiera się w trakcie przeciągania; fokus z klawiatury na kafelku jest niewidoczny.

#### N21.1 Kropka energii w miesiącu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Kalendarz, miesiąc z dniem przyszłym z drogimi blokami.
- **Oczekiwany efekt:** kropka pełna w kolorze puli, podpowiedź z wartością (np. „Energia: najsłabsza bodźce 18 · poniżej rezerwy (rezerwa 20)”).
- **Nie przechodzi, gdy:** brak kropki albo inny odcień niż pasek tego dnia w „Tygodniu”.

#### N21.2 Dzień miniony bez check-inu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w miesiącu dzień miniony bez check-inu.
- **Oczekiwany efekt:** bez kropki.
- **Nie przechodzi, gdy:** kropka jest.

#### N18.1 Zaznaczanie w Agendzie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Tydzień” → Agenda, Ctrl+klik trzech bloków → prawy przycisk → podkategoria; potem „Cofnij”.
- **Oczekiwany efekt:** linia „… · Cofnij”; „Cofnij” przywraca.
- **Nie przechodzi, gdy:** zwykły klik przestał otwierać blok albo zmiana dotknęła innych bloków.

#### N18.2 Zaznaczanie w paskach miesiąca
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Kalendarz, Ctrl+klik dwóch pasków → „Zmień 2 bloki”; potem Ctrl+klik dnia.
- **Oczekiwany efekt:** menu „Zmień 2 bloki”; Ctrl+klik dnia czyści bloki i zaznacza dzień; prawy przycisk na niezaznaczonym pasku – menu dnia.
- **Nie przechodzi, gdy:** prawy przycisk na niezaznaczonym pasku nie daje menu dnia.

#### N22.1 „Najtańsza zamiana”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** dziś z ostrzeżeniem o rezerwie (drogi blok przy dołku); w panelu linia; „Zamień”; „Cofnij”.
- **Oczekiwany efekt:** „Najtańsza zamiana: A ↔ B – najniższa energia dnia x → y · Zamień”; „Zamień” przestawia, dymek „Zamieniono … · Cofnij”, „Cofnij” przywraca i linia wraca.
- **Nie przechodzi, gdy:** linia jest bez ostrzeżenia albo zmienia się pasek pulpitu.

#### N22.2 Dzień bez poprawy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** dzień, w którym zamiana nie poprawia najniższej energii o ≥ 5.
- **Oczekiwany efekt:** brak linii.
- **Nie przechodzi, gdy:** linia jest.

#### N3.1 „Wstaw regenerację tutaj”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** dziś z ostrzeżeniem o rezerwie w elastycznym bloku; klik w linię; „Cofnij”.
- **Oczekiwany efekt:** linia „… 15 min przed <blok> · <pula> x → y”; klik wstawia regenerację, blok i dalsze elastyczne przesunięte o 15 min, stały na miejscu; „Cofnij” przywraca.
- **Nie przechodzi, gdy:** regeneracja staje przed „teraz” albo przesuwa stały.

#### N3.2 „Zamień” i zaraz „Wstaw”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Zamień” i od razu „Wstaw”.
- **Oczekiwany efekt:** zapisuje się tylko pierwsze, drugie mówi „Plan zmienił się…”.
- **Nie przechodzi, gdy:** zapisują się oba.

#### N10.1 Szybki zapis: długość, podkategoria i godzina
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Win+Alt+N, wpisz „Raport @jutro 15:00 1h #anal” (podkategoria zaczynająca się na „anal”), Enter.
- **Oczekiwany efekt:** pod polem przed Enter „Wykonać: jutro 15:00 · 1 h · Analiza”; w „Dziś” jutro blok 15:00–16:00 tej podkategorii „Raport”, w „Sprawach” „zaplanowane jutro 15:00”.
- **Nie przechodzi, gdy:** tytuł zawiera słowa, blok nie stoi albo ma inną długość/kategorię.

#### N10.2 Nieznana podkategoria
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Coś #xyz” (bez takiej podkategorii).
- **Oczekiwany efekt:** sprawa „Coś #xyz” w Skrzynce, kategoria „Inne”.
- **Nie przechodzi, gdy:** „#xyz” znika z tytułu.

#### N10.3 Godzina już minęła
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** po 15:00 wpisz „Telefon @14:00”.
- **Oczekiwany efekt:** sprawa zapisana (wykonać dziś), bez bloku, pasek „Zapisano: Telefon – nie postawiono na osi: ta godzina już minęła”.
- **Nie przechodzi, gdy:** blok w przeszłości albo „Nie zapisano”.

#### N10.4 „Nowe zadanie” w „Sprawach”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w „Sprawach” „Nowe zadanie” – „Czytanie 45m #…”.
- **Oczekiwany efekt:** podgląd jak w okienku, sprawa z szacunkiem 45 min i podkategorią.
- **Nie przechodzi, gdy:** podgląd inny niż zapis.

#### N11.1 Wklejenie listy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** skopiuj 5 linii („- mleko”, „- chleb”, „- [ ] masło”, „1. jajka”, „Raport @jutro 15:00”), Win+Alt+N, Ctrl+V, Enter.
- **Oczekiwany efekt:** pole puste, pod nim „Dodać 5 spraw? · Enter · Esc – jeden tytuł”; Enter – 5 spraw (tytuły bez znaczników, „Raport” z blokiem jutro 15:00), okienko zostaje z „Dodano 5 spraw · Cofnij”.
- **Nie przechodzi, gdy:** wkleja się jeden tytuł, znaczniki zostają, okienko się zamyka bez „Cofnij”.

#### N11.2 „Cofnij” listy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Cofnij” z N11.1.
- **Oczekiwany efekt:** 5 spraw i blok jutro znikają.
- **Nie przechodzi, gdy:** coś zostaje.

#### N11.3 Esc – jeden tytuł
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** wklejenie tych samych linii, Esc.
- **Oczekiwany efekt:** jeden tytuł z liniami połączonymi spacją w polu, okienko otwarte.
- **Nie przechodzi, gdy:** okienko się zamyka albo dodaje 5 spraw.

#### N11.4 „+ Skrzynka” w pasku okna
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w oknie głównym „+ Skrzynka” w pasku, wpisz „Zadzwonić”, wklej 3 linie, Enter.
- **Oczekiwany efekt:** 3 sprawy, pasek „Dodano 3 sprawy · Cofnij”, w polu zostaje „Zadzwonić”.
- **Nie przechodzi, gdy:** „Zadzwonić” znika.

#### N13.1 Zmiana kosztu wielu podkategorii
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ustawienia → Kategorie, pasek „od jutra”, Ctrl+klik 6 podkategorii, „Zmień 6 ▾” → „Koszt…”, ciało 2, „Zapisz”.
- **Oczekiwany efekt:** nad drzewem „Zmieniono 6 podkategorii · Cofnij”; od jutra ciało 2 w każdej, inne pule bez zmian, przełączenie paska na „od dziś” pokazuje stare wartości.
- **Nie przechodzi, gdy:** zmienia się od dziś albo zmieniają się nieruszone pule.

#### N13.2 „Cofnij” zmiany w drzewie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Cofnij” z N13.1.
- **Oczekiwany efekt:** ciało wraca w 6 podkategoriach.
- **Nie przechodzi, gdy:** któraś zostaje z 2 (bez zmiany w międzyczasie).

#### N13.3 „Przenieś do kategorii”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** zaznacz 2 podkategorie i wariant, prawy przycisk → „Przenieś do kategorii ▸” → inna kategoria.
- **Oczekiwany efekt:** podkategorie w nowej kategorii, linia mówi o pominiętym wariancie.
- **Nie przechodzi, gdy:** wariant odłączony od podkategorii albo nic się nie dzieje.

#### N13.4 Shift+klik i Esc w drzewie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Shift+klik od pierwszej do piątej podkategorii, Esc.
- **Oczekiwany efekt:** zaznaczone 5, po Esc żadna.
- **Nie przechodzi, gdy:** zaznaczenie inne niż w kolejności drzewa.

#### N14.1 Linia „Uzupełnij ciało”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ustawienia → Kategorie, dodaj 3 własne podkategorie (ciało 0).
- **Oczekiwany efekt:** nad drzewem „3 podkategorie mają ciało 0 · Uzupełnij · ×”.
- **Nie przechodzi, gdy:** linii nie ma albo liczy startowe.

#### N14.2 „Uzupełnij” – zapis
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Uzupełnij”, wpisz 1, 2, 3, „Zapisz”.
- **Oczekiwany efekt:** od daty paska ciało 1, 2, 3, linia nad drzewem znika, linia „Uzupełniono ciało: 3 podkategorie · Cofnij”.
- **Nie przechodzi, gdy:** zmieniają się inne pule albo linia zostaje.

#### N14.3 „×” chowa linię na zawsze
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** przy nowej podkategorii z ciałem 0 kliknij „×”, potem dodaj kolejną.
- **Oczekiwany efekt:** linia nie wraca (też na drugim komputerze).
- **Nie przechodzi, gdy:** linia wraca.

#### N5.1 „Rozłóż w luki”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** rano, plan z dwiema lukami (np. 30 i 45 min), na „Dziś” trzy niezaplanowane sprawy 30, 45, 30 min; plan poranny → „Rozłóż w luki”.
- **Oczekiwany efekt:** dwie sprawy na osi w lukach, linia „Zaplanowano 2 sprawy w lukach · 1 się nie zmieściła · … · Cofnij”; żaden istniejący blok nie zmienił miejsca.
- **Nie przechodzi, gdy:** coś się przesunęło albo sprawa stoi przed teraz / za maksimum.

#### N5.2 „Cofnij” po „Rozłóż w luki”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Cofnij” z N5.1.
- **Oczekiwany efekt:** bloki znikają, sprawy na „Dziś” bez bloku.
- **Nie przechodzi, gdy:** blok albo „zaplanowane” zostaje.

#### N5.3 Dzień bez wolnego miejsca
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** dzień bez wolnego miejsca, „Rozłóż w luki”.
- **Oczekiwany efekt:** dymek „Żadna sprawa nie mieści się w lukach dnia”, nic nie zapisane.
- **Nie przechodzi, gdy:** pusta linia z „Cofnij”.

#### N6.1 Podpowiedź długości z historii
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** podkategoria z ≥ 5 blokami zakończonymi „Skończyłem” po ok. 45 min w ostatnich dniach; w „Dziś” jutro nowy blok tej podkategorii na 30 min.
- **Oczekiwany efekt:** pod „Długość” „zwykle trwa 45 min · Przyjmij”; „Przyjmij” – blok 45 min, linia znika.
- **Nie przechodzi, gdy:** podpowiedź bez 5 bloków albo „Przyjmij” nie zmienia długości.

#### N6.2 Wyłącznik podpowiedzi
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ustawienia → „Plan dnia” → wyłącz „Podpowiedzi długości z historii”.
- **Oczekiwany efekt:** podpowiedzi znikają wszędzie, od razu.
- **Nie przechodzi, gdy:** zostają.

#### N6.3 Podpowiedź przy sprawie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** sprawa tej podkategorii z szacunkiem 30 min w „Sprawach”.
- **Oczekiwany efekt:** pod wierszem ta sama podpowiedź; „Przyjmij” ustawia szacunek 45.
- **Nie przechodzi, gdy:** brak albo zmienia się co innego.

#### N6.4 Dzień miniony i trwający blok
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** panel bloku wczoraj albo trwającego dziś.
- **Oczekiwany efekt:** bez podpowiedzi.
- **Nie przechodzi, gdy:** jest.

#### N24.1 Przywrócenie bloku
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w „Dziś” usuń blok, Historia → „Usunięte · 30 dni” → „Przywróć”.
- **Oczekiwany efekt:** blok na liście z dniem i godzinami; wraca na te same godziny bez przesuwania innych i znika z listy; „Cofnij” z dymka usuwa go znowu.
- **Nie przechodzi, gdy:** bloku nie ma na liście, wraca gdzie indziej, przesuwa inne albo zostaje na liście.

#### N24.2 Przywrócenie sprawy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** usuń sprawę w „Sprawach”, przywróć ją z „Usunięte · 30 dni”.
- **Oczekiwany efekt:** wraca z tytułem, listą i szacunkiem, znika z usuniętych.
- **Nie przechodzi, gdy:** lista pokazuje id zamiast nazwy, sprawa wraca zmieniona albo zostaje na liście.

#### N24.3 Załączniki
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** blok z załącznikiem usuń, przywróć.
- **Oczekiwany efekt:** załącznik wraca przy bloku.
- **Nie przechodzi, gdy:** blok wraca bez załącznika.

#### N24.4 Dzień zamrożony
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** blok usunięty z dnia zamrożonego.
- **Oczekiwany efekt:** „Przywróć” wyłączone, pod nazwą „Dzień zamrożony – nie można zmienić”.
- **Nie przechodzi, gdy:** przycisk działa albo powodu nie widać.

#### N15.1 „Zapisz jako szablon…”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w „Dziś” z kilkoma własnymi blokami „⋯” → „Zapisz jako szablon…” → „Zapisz” (szablon dnia, „Zastąp”, od jutra), potem otwórz dzień roboczy za 2–3 dni.
- **Oczekiwany efekt:** linia „Zapisano N bloków w szablonie „…” od DD.MM · Cofnij”; tamten dzień ma te same bloki w tych samych godzinach z nazwami; dziś i dni minione bez zmian.
- **Nie przechodzi, gdy:** inne godziny lub brak nazw, zmienia się dziś albo dzień miniony, w „Szablonach” znika wcześniejsza wersja.

#### N15.2 „Cofnij” zapisu szablonu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** po N15.1 „Cofnij” w linii (albo Ctrl+Z).
- **Oczekiwany efekt:** przyszły dzień wraca do starego szablonu, w „Szablonach” nie ma wersji od jutra.
- **Nie przechodzi, gdy:** wersja zostaje albo cofnięcie rusza inne zmiany szablonu.

#### N15.3 „Zapisz jako rutynę…”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w „Tygodniu” Ctrl+klik 3 bloki jednego dnia → prawy przycisk → „Zapisz jako rutynę…” → „Zapisz”; potem to samo z blokami dwóch dni.
- **Oczekiwany efekt:** okno z nazwą pierwszego bloku i krokami w kolejności startu; nowa rutyna w „Rutynach”, bloki bez zmian; przy dwóch dniach pozycja wyłączona z podpowiedzią.
- **Nie przechodzi, gdy:** zła kolejność lub długość kroków, bloki dostają rutynę, pozycja przy dwóch dniach działa.

#### N15.4 Godziny poranka przy innej pobudce
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** dzień z własną pobudką o godzinę później zapisz jako szablon od jutra, otwórz przyszły dzień z pobudką jak w szablonie.
- **Oczekiwany efekt:** bloki poranne o godzinę wcześniej niż w zapisanym dniu (jak po przeciągnięciu w „Szablonach”), stałe w tych samych godzinach.
- **Nie przechodzi, gdy:** poranek przesunięty dwa razy albo stałe zmieniają godziny.

#### N16.1 „Skopiuj tydzień do…”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** nagłówek „Tygodnia” → „Skopiuj tydzień do…” → „2 następne tygodnie”.
- **Oczekiwany efekt:** pn na pn, śr na śr, te same godziny, linia „Skopiowano tydzień … · Cofnij”.
- **Nie przechodzi, gdy:** inny dzień/godzina, skopiowane sesje/serie/bufory, zmiana typu dnia.

#### N16.2 Kolizje w kopii
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** kolizja w obu docelowych poniedziałkach; grupa w celu pełna („Najwięcej bloków naraz”) + kopia „obok”.
- **Oczekiwany efekt:** jedno pytanie z obiema datami; „Uzupełnij” pomija, „Nadpisz” odwołuje kolidujący; grupa pełna – bez pytania, „pominięto 1 (grupa pełna)”.
- **Nie przechodzi, gdy:** dwa pytania, pytanie bez kolizji, odwołana sesja/zaczęty/blok własnej grupy.

#### N16.3 „Cofnij” kopii
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Cofnij” w linii albo Ctrl+Z.
- **Oczekiwany efekt:** wszystkie dni jak przed kopią.
- **Nie przechodzi, gdy:** któryś dzień zostaje zmieniony.

#### N16.4 Ta sama kopia drugi raz
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** ta sama kopia drugi raz; kopia odwołana w celu; blok zakotwiczony do niej.
- **Oczekiwany efekt:** „Nic nie skopiowano – bloki są już w planie (N)”; kopia odwołana w celu – „pominięto 1 (odwołane lub zaparkowane w tym dniu)”, zakotwiczony do niej – „(zakotwiczone do odwołanych)”.
- **Nie przechodzi, gdy:** duplikaty, odwołana wraca.

#### N16.5 Kopia zaznaczonych bloków
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ctrl+klik dwóch bloków → „Skopiuj do tygodni…” → „Następny tydzień”.
- **Oczekiwany efekt:** tylko te dwa, „Skopiowano 2 bloki na 1 tydzień”.
- **Nie przechodzi, gdy:** kopiują się inne bloki.

#### N16.6 „Wybierz tygodnie…”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Wybierz tygodnie…” – klik dnia, Ctrl+klik; zaznaczenie z dwóch tygodni („3 dni”); zakres > 52 tygodnie.
- **Oczekiwany efekt:** klik dnia zaznacza tydzień, Ctrl+klik dokłada/zdejmuje, „ten tydzień” nie do zaznaczenia; dzień w późniejszym tygodniu ma znak „źródło”, jego tydzień do wyboru; > 52 – „Zakres dłuższy niż 52 tygodnie – wybierz krótszy.”.
- **Nie przechodzi, gdy:** „ten tydzień” da się zaznaczyć albo brak komunikatu o 52 tygodniach.

#### N16.7 Kopia na bieżący tydzień
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** kopia z poprzedniego tygodnia na bieżący.
- **Oczekiwany efekt:** dni przed dziś bez zmian, dziś zakończone pominięte („pominięto N (minione)”).
- **Nie przechodzi, gdy:** dni minione się zmieniają.

#### N16.8 Bloki równoległe szablonu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** szablon z blokami równoległymi → jego dzień albo „Zastosuj do…”.
- **Oczekiwany efekt:** bloki razem w czasie pierwszego; gdy pierwszy wypada – drugi też („obok pominiętego”), chyba że grupa jest już w planie.
- **Nie przechodzi, gdy:** blok obok w innej godzinie albo sam.

#### N23.1 Ctrl+Z po kolei
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w „Dziś” usuń trzy bloki (każdy „Usuń”), poczekaj, aż dymki znikną, naciśnij Ctrl+Z trzy razy.
- **Oczekiwany efekt:** bloki wracają po kolei, od ostatnio usuniętego, każdy z dymkiem „Cofnięto: Usunięty: … · Ponów”.
- **Nie przechodzi, gdy:** po zniknięciu dymków Ctrl+Z nic nie robi, cofa w złej kolejności albo dymków stosu jest kilka naraz.

#### N23.2 Ctrl+Y i Ctrl+Shift+Z
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** po N23.1 naciśnij Ctrl+Y, a następnie Ctrl+Shift+Z.
- **Oczekiwany efekt:** znikają dwa bloki przywrócone ostatnio, dymek „Ponowiono: … · Cofnij”, jego „Cofnij” znów przywraca blok.
- **Nie przechodzi, gdy:** ponowienie dotyka innego bloku albo nic nie robi.

#### N23.3 Zmiana w międzyczasie i pole tekstowe
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ctrl+Z, zmień nazwę przywróconego bloku w panelu, kliknij obok, Ctrl+Y; potem kliknij w pole nazwy i naciśnij Ctrl+Z.
- **Oczekiwany efekt:** przy Ctrl+Y blok zostaje z nową nazwą i pojawia się „Nie ponowiono – od cofnięcia to się zmieniło…”; w polu Ctrl+Z cofa tylko wpis w polu.
- **Nie przechodzi, gdy:** blok znika albo Ctrl+Z w polu cofa zmianę planu.

#### N23.4 Cofnięcie i ponowienie kopii tygodnia
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w „Tygodniu” „Skopiuj tydzień do…” na następny tydzień, poczekaj, aż linia zniknie, Ctrl+Z, potem Ctrl+Y.
- **Oczekiwany efekt:** kopia znika z następnego tygodnia, potem wraca; dymki „Cofnięto” / „Ponowiono”.
- **Nie przechodzi, gdy:** Ctrl+Z nic nie robi albo kopia zostaje częściowo.

### 1.52.2 – drugie kliknięcie, ciąg dalszy (D948, D949)

#### 1.52.2-DK.1 „Usuń” sprawy dwuklikiem – jedno usunięcie, bez czerwonego „Tej sprawy już nie ma.”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/cases-ux17.test.ts`, `tests/web/cases-store.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** „Sprawy” → dodaj zadanie na próbę → rozwiń wiersz („▸”) → kliknij dwa razy szybko „Usuń”; osobno: zaznacz wiersz i przytrzymaj chwilę Enter na „Usuń”.
**Oczekiwany efekt:** sprawa znika raz, jeden dymek „Zadanie usunięte · Cofnij” („Cofnij” ją przywraca), żadnego czerwonego; przycisk nie szarzeje.
**Nie przechodzi, gdy:** czerwony dymek „Błąd Tej sprawy już nie ma.”; dwa dymki „… usunięte”; znika także sąsiednia sprawa.

#### 1.52.2-DK.2 Plan poranny: „Skończyłem o planowanym końcu” dwuklikiem; „Zastosuj” w „Wstałeś później?”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/behind-before.test.ts`, `tests/web/late-wake-card.test.ts` – Ty: rzut oka, gdy karta się trafi (blok elastyczny zostawiony wieczorem bez końca; pierwsze użycie komputera dużo po pobudce).
**Jak sprawdzić:** rano przy karcie „„X” biegnie od wczoraj … · Skończyłem o planowanym końcu · Zostaw” kliknij dwa razy szybko „Skończyłem o planowanym końcu”; przy karcie „Wstałeś później?” → „Tak” → dwa razy szybko „Zastosuj”.
**Oczekiwany efekt:** blok kończy się raz (linia „Zakończono o HH:MM · Cofnij”), karta znika, żadnego czerwonego dymka; gdy pod spodem była karta drugiego wczorajszego bloku – zostaje nietknięta. „Zastosuj” przesuwa i parkuje raz. Blok zakończony wcześniej na innym komputerze – szary „Ten blok jest już zakończony.”
**Nie przechodzi, gdy:** czerwony „Nie zakończono: ten blok już się skończył” albo „Nie cofnięto startu: … – tego działania nie ma już na liście”; drugi klik kończy blok z następnej karty; przyciski karty zostają nieczynne dłużej niż kilka sekund.

#### 1.52.2-DK.3 Rytuał: dwuklik „Zaznacz odcinek” nic nie zapisuje
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/ritual-twice.test.ts` – Ty: rzut oka przy zwykłym zamykaniu dnia.
**Jak sprawdzić:** w rytuale, w wierszu „Po końcu pracy · odpoczynek”, kliknij dwa razy szybko „Zaznacz odcinek”.
**Oczekiwany efekt:** otwierają się pola „Od” i „Do” z „Zapisz”, nic nie jest zapisane; zwykłe kliknięcie „Zapisz” chwilę później albo Enter w polu zapisuje odcinek.
**Nie przechodzi, gdy:** dwuklik od razu dopisuje do wiersza „nie był odpoczynkiem: …” na cały odpoczynek; osobne kliknięcie „Zapisz” trzeba powtarzać.

### 1.52.1 – drugie kliknięcie bez czerwonego błędu (D942–D947)

#### 1.52.1-DK.1 Dwuklik odpowiedzi w rytuale – jeden zapis, bez czerwonego „… już nie ma”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/e2e/ritual-twice.spec.ts`, `tests/web/ritual-twice.test.ts`, `tests/web/answer-guard.test.ts`, `tests/fs/ritual.test.ts` – Ty: rzut oka przy zwykłym zamykaniu dnia.
**Jak sprawdzić:** wieczorem w karcie „Rytuał zamknięcia” kliknij szybko dwa razy tę samą odpowiedź wiersza (np. „Nie było” przy niezaczętym bloku); rano to samo na liście niezamkniętych dni („Wolne” albo „✓” przy dniu).
**Oczekiwany efekt:** wiersz (rano – cały dzień) znika po jednym zapisie, bez wyszarzania; żadnego dymka; sąsiedni wiersz, który wskoczył w to miejsce, zostaje nietknięty. Gdyby wiersz załatwiło wcześniej inne urządzenie – lista po prostu się odświeża, bez dymka.
**Nie przechodzi, gdy:** czerwony dymek „Błąd tego wiersza już nie ma”; drugi klik odpowiada na sąsiedni wiersz albo zamyka następny dzień; wiersz szarzeje albo przestaje przyjmować kliknięcia na dłużej niż kilka sekund.

#### 1.52.1-DK.2 „Zamknij dzień” dwuklikiem – pytanie zostaje, dzień zamyka się raz
- [x] Zastąpione 22.12.2026 – D1066 (15.12.2026) (odbiór maszynowy T6267, D1093)
**Automatycznie:** `tests/web/ritual-twice.test.ts`, `tests/fs/ritual.test.ts` (kod `closed`) – Ty: rzut oka.
**Jak sprawdzić:** (a) z wierszami bez wyboru kliknij dwa razy szybko „Zamknij dzień”; (b) bez takich wierszy – też dwa razy szybko; (c) w wierszu końca pracy kliknij dwa razy szybko „Pracowałem do …”.
**Oczekiwany efekt:** (a) pytanie „N wierszy bez wyboru · zostaną jak zapisano” stoi i czeka na osobne kliknięcie; (b) dzień zamyka się raz, jeden dymek „Zamknięto …: po rytuale · Cofnij”, żadnego czerwonego; (c) edytor godziny stoi otwarty z polem i „Zapisz”, nic nie jest zapisane, a zwykłe kliknięcie „Zapisz” chwilę później działa. Dzień zamknięty wcześniej gdzie indziej – szary „Ten dzień jest już zamknięty.” i karta pokazuje „dzień zamknięty o …”.
**Nie przechodzi, gdy:** dwuklik w (a) zamyka dzień bez pytania; dwuklik w (c) zapisuje godzinę i wiersz znika; zwykłe, osobne kliknięcie potwierdzenia albo „Zapisz” trzeba powtarzać; czerwony „Błąd ten dzień jest już zamknięty”; dwa dymki „Zamknięto …”.

#### 1.52.1-DK.3 „Potwierdź minione wg planu” i zaraz „Odbył się wg planu” – bez błędu, oś od razu aktualna
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/confirm-past.test.ts`, `tests/fs/ritual.test.ts` („drugie potwierdzenie”), `tests/e2e/confirm-past.spec.ts` – Ty: rzut oka.
**Jak sprawdzić:** w „Dziś” z dwoma minionymi niezaczętymi blokami kliknij „Potwierdź minione wg planu (2)”, a od razu potem „Odbył się wg planu” w panelu albo menu jednego z nich; osobno: odznacz jeden blok na liście „▸” i kliknij przycisk dwa razy szybko.
**Oczekiwany efekt:** jeden dymek „Potwierdzono wg planu: 2 bloki · Cofnij”, żadnego czerwonego; kafelki od razu jako odbyte, przycisk nad osią znika albo pokazuje tylko to, co zostało; blok odznaczony nie zostaje potwierdzony drugim kliknięciem.
**Nie przechodzi, gdy:** czerwony „Nie potwierdzono: tych bloków nie ma już do potwierdzenia”; przycisk dalej proponuje bloki już potwierdzone; odznaczony blok zapisany jako odbyty.

### 1.63.0 – wygląd 6a „Bliźniak z kategorią” i pasy energii B+ (D1030–D1036)

#### 1.63.0-WY.1 Nowy wygląd 6a: jasny i ciemny, „Tryb” w Ustawieniach, jasność tylko w ciemnym
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/theme.test.ts` (kontrast każdej pary w obu trybach), `tests/unit/theme-prefs.test.ts`, `tests/web/theme-look.test.ts` – Ty: rzut oka na Windows.
- **Jak sprawdzić:** po aktualizacji otwórz okno; Ustawienia → Ten komputer → „Tryb”: Jasny, Ciemny, Systemowy (i przełącz tryb Windows w ustawieniach systemu); w ciemnym przesuń „Jasność”.
- **Oczekiwany efekt:** czcionka Inter, jasne tło w kolorze papieru, zielony akcent, karty z cienką linią, bez cieni; zmiana trybu od razu w oknie, pasku pulpitu i panelu ikony; „Systemowy” idzie za Windows; „Jasność” działa tylko w ciemnym (w jasnym wyłączona z dopiskiem). Po ponownym uruchomieniu tryb zostaje.
- **Nie przechodzi, gdy:** gdzieś zostaje fiolet „Pokoju lo-fi”; tekst nieczytelny w którymś trybie; okno miga ciemnym tłem przy starcie w jasnym; tryb wraca do poprzedniego po restarcie.

#### 1.63.0-WY.2 „Dziś”: kafel z paskiem kategorii, pas „Teraz”, pasy B+ z dymkiem przebiegu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/energy-bands.test.ts`, `tests/web/now-strip.test.ts`, `tests/unit/engine/day-course.test.ts` – Ty: porównaj liczby z „Dzień w liczbach”.
- **Jak sprawdzić:** „Dziś” z energią w trakcie dnia pracy; najedź na pasek „Bodźce” (i każdej puli), potem Esc; Tab na pas i Enter.
- **Oczekiwany efekt:** kafel: biała karta z paskiem kategorii z lewej, koszt G·E·B·C w rogu w kolorach pul, bieżący blok na jasnej zieleni; nad osią pas „Teraz · Do końca pracy · Najniższa prognoza” (najniższa w ochrze, gdy dochodzi do rezerwy); cztery pasy „Głowa 51” ze znacznikiem „po pracy” i „22:00”; dymek „Bodźce – przebieg dnia” z wykresem i tabelką chwil (check-in, 12:00, teraz, najniższa, koniec pracy, koniec dnia). Pasy zostają u góry przy przewijaniu dnia.
- **Nie przechodzi, gdy:** liczby pasów inne niż w „Dzień w liczbach”; dymek nie znika po zjechaniu myszą lub Esc; pasy zasłaniają blok, którego nie da się kliknąć; kafle bez paska kategorii.

#### 1.63.0-WY.3 „Dziś”: kursor na osi pokazuje stan pul w tej godzinie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/axis-cursor.test.ts` – Ty: myszą.
- **Jak sprawdzić:** przesuwaj mysz nad osią – nad pustym miejscem i nad blokiem; potem przeciągnij blok i zaznacz kilka.
- **Oczekiwany efekt:** na osi przerywana linia z godziną; w każdym pasie ciemny znacznik i podpis „o 17:30: 15”; nad pasami „Kursor na osi: <blok> · koniec o 17:30 · prognoza|było”; nad blokiem – stan na jego koniec. Przeciąganie, zaznaczanie i klik działają jak dotąd.
- **Nie przechodzi, gdy:** kursor przeszkadza w przeciąganiu; podpisy zostają po zjechaniu z osi; godzina linii inna niż podpis.

#### 1.63.0-WY.4 Pasy energii przy osi – opcja w Ustawieniach, domyślnie wyłączona
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/theme-look.test.ts`, `tests/web/energy-bands.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** „Dziś” bez zmian ustawień; potem Ustawienia → „Pasy energii przy osi” włącz i wróć.
- **Oczekiwany efekt:** domyślnie pasy przy osi (1.24) i ich legenda „?” nie stoją w „Dziś”; po włączeniu wracają jak dotąd. Pasek energii w „Tygodniu” bez zmian.
- **Nie przechodzi, gdy:** przełącznik nic nie zmienia; po restarcie wraca do wyłączonego mimo włączenia.

#### 1.63.0-WY.5 Tydzień, Kalendarz, Statystyki, Ustawienia i inne ekrany w 6a; linia „teraz” w Tygodniu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/week-6a-look.test.ts`, `calendar-6a-look.test.ts`, `stats-6a-look.test.ts`, `ui-6a-shared.test.ts`, E2E ekranów – Ty: rzut oka w obu trybach.
- **Jak sprawdzić:** przejdź przez Tydzień (i „3 dni”, Agendę), Kalendarz, Statystyki, Sprawy, Szablony, Rutyny, Historię, Pokój, Ustawienia, rytuał zamknięcia, F1, Ctrl K – w jasnym i ciemnym.
- **Oczekiwany efekt:** spójne karty, menu boczne z zaznaczoną stroną, przycisk główny pełną zielenią; w Tygodniu dzisiejsza kolumna na jasnej zieleni z linią „teraz”; w Kalendarzu dziś w pastylce, kropki bloków; fokus z klawiatury widoczny wszędzie.
- **Nie przechodzi, gdy:** tekst ucięty albo wychodzi poza okienko; przycisk wyłączony wygląda jak aktywny; fokus niewidoczny; resztki ciemnych prostokątów w jasnym trybie.

### 1.63.1 – rytuał dnia bez pracy i kontrast dni szablonu (D1037–D1039)

#### 1.63.1-RD.1 Dzień bez pracy: rytuał wieczorem, nie od rana
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/ritual.test.ts` („kiedy rytuał”, D1037 i przegląd xhigh), E2E `cases.spec.ts`, `ritual-twice.spec.ts` – Ty: jeden dzień bez bloków pracy (np. weekend).
- **Jak sprawdzić:** dzień bez bloków pracy; rano i w ciągu dnia zajrzyj do „Dziś” i paska pulpitu; jeśli dzień ma inne bloki (posiłek, projekt) – po końcu ostatniego; wieczorem pół godziny przed porą snu (albo tyle, ile w „Rytuał przed porą snu”).
- **Oczekiwany efekt:** rano i w trakcie dnia karty „Rytuał zamknięcia” i pozycji „Rytuał” w pasku nie ma; pojawiają się po planowanym końcu ostatniego bloku dnia, gdy nic nie biegnie (ani blok, ani prośba), a najpóźniej o godzinie przypomnienia przed porą snu. „Nie było” albo „Zaparkuj” w rytuale nie zabiera karty. Kliknięte „Kończę pracę na dziś” w dniu pracy bez zaczętej pracy pokazuje rytuał od razu.
- **Nie przechodzi, gdy:** rytuał jest od rana; karta znika po odpowiedzi w rytuale; karta pojawia się w trakcie bloku albo prośby i znika po jej końcu.

#### 1.63.1-RD.2 Dzień bez pracy: wiersz „Dzień bez pracy · odpoczynek” bez godziny
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ritual-panel.test.ts` (D1038) – Ty: rzut oka wieczorem.
- **Jak sprawdzić:** wieczorem w dniu bez pracy otwórz kartę „Rytuał zamknięcia”.
- **Oczekiwany efekt:** wiersz „Dzień bez pracy · odpoczynek” na końcu listy, bez godziny z lewej; ✓ i „Zaznacz odcinek” działają jak dotąd. W dniu pracy wiersz bez zmian: „Po końcu pracy · odpoczynek” z godziną końca pracy.
- **Nie przechodzi, gdy:** w dniu bez pracy stoi „6:00 · Po końcu pracy”; „Zaznacz odcinek” nie zapisuje.

#### 1.63.1-RD.3 Szablony: dni poza szablonem czytelne, przekreślone
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/session-fields.test.ts` (D1039) – Ty: oba tryby.
- **Jak sprawdzić:** Szablony → szablon dla wybranych dni tygodnia → blok sesji → dni „Pn Wt …”; w trybie jasnym i ciemnym.
- **Oczekiwany efekt:** dzień, którego szablon nie robi, nie jest przygaszony – szary tekst w pełnym kontraście, przekreślony, z przerywaną ramką; dymek „Ten szablon nie robi tego dnia”; dalej klikalny.
- **Nie przechodzi, gdy:** dzień poza szablonem trudno przeczytać; nie odróżnia się od dnia z odpowiedzią „nie”.

### 1.69.2 – nocny „+ Blok” (D1086, D1087)

#### 1.69.2-NB.1 „+ Blok” / Ctrl+N w nocy bez miejsca do 04:00
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/night-new-block.test.ts` (D1086, D1087, T6257, T6258), `tests/web/block-end.test.ts` – Ty: rzut oka w nocy.
- **Jak sprawdzić:** po północy (np. o 01:30) miej plan zajęty do 04:00 (np. blok do 03:00 i drugi 03:00–04:00) i kliknij „+ Blok” w „Dziś” (albo Ctrl+N, albo Ctrl K → „Nowy blok”). Drugi raz około 03:30.
- **Oczekiwany efekt:** o 01:30 szkic stoi 03:00–04:00 na osi (nachodzi na blok przed 04:00), „Dodaj” zapisuje go w tym miejscu; o 03:30 szkic zaczyna się o 03:30 i kończy po 04:00 – nigdy przed „teraz”; po 03:45 – od następnej pełnej minuty. W dzień bez zmian: najbliższe wolne miejsce od następnego kwadransa.
- **Nie przechodzi, gdy:** szkic stoi na „03:58 +1” albo poza osią; blok zaczyna się przed bieżącą godziną (wtedy od razu liczyłby się jako zaczęty); po zapisie blok znika z osi.

#### 1.69.2-NB.2 „Tydzień”, „3 dni”, Kalendarz i „Zaplanuj…” w nocy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/night-new-block.test.ts` („ta sama godzina co okienko…”), `tests/web/ux8-keys-new.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w nocy przy tym samym planie Ctrl+N w „Tygodniu”, „3 dniach” i Kalendarzu; w „Sprawach” „Zaplanuj…” jednej sprawy i kilku zaznaczonych (pole „od” przed wpisaniem). Wieczorem (ok. 21:00) „Zaplanuj…” dla grupy spraw dłuższej niż czas do 04:00.
- **Oczekiwany efekt:** okienko nowego bloku i pole „od” podają tę samą godzinę co „+ Blok” w „Dziś” o tej porze; wieczorem grupa dostaje godzinę od teraz (następny kwadrans), nie wcześniejszą.
- **Nie przechodzi, gdy:** „Tydzień” proponuje inną godzinę niż „Dziś”; godzina okienka albo pola „od” jest wcześniejsza niż bieżąca.

#### 1.69.2-TEL.1 Telefon: „+ Blok” w nocy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `tests/e2e-mobile/tel4.spec.ts` (01:30 i 03:20) – Ty: rzut oka po pobraniu nowych ekranów.
- **Jak sprawdzić:** na telefonie po północy przy planie zajętym do 04:00 dotknij „+ Blok” w „Dziś”, potem „Dodaj”.
- **Oczekiwany efekt:** szkic widać na osi (03:00–04:00 albo od najbliższego kwadransa w ostatniej godzinie), a po „Dodaj” kafel bloku stoi w tym samym miejscu.
- **Nie przechodzi, gdy:** szkicu nie widać na osi; po „Dodaj” blok jest w pliku dnia, ale nie na osi.

### 1.69.1 – przyciski „Jak minął dzień?” zwykłej wielkości (D1085)

#### 1.69.1-RJ.1 Rytuał: „Lżej · Jak zwykle · Ciężej” wielkości „Zamknij dzień”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ritual-folded.test.ts` (D1085), E2E `tests/e2e/screens.spec.ts` („rytuał (D907…)” – wysokość jak „Zamknij dzień”, szerokość < 160 px) – Ty: rzut oka.
- **Jak sprawdzić:** wieczorem po końcu pracy otwórz kartę „Rytuał zamknięcia” w „Dziś” (także na dniu już zamkniętym – „dzień zamknięty – odpowiedź można zmienić”), w szerokim oknie.
- **Oczekiwany efekt:** trzy przyciski pod „Jak minął dzień?” mają wysokość i tekst jak „Otwórz jutro” i „Zamknij dzień”, są szerokie jak napis (z cyfrą 1 / 2 / 3) i stoją w rzędzie od lewej; wybrany – zielony jak dotąd; kliknięcie i klawisze 1 / 2 / 3 działają jak w 1.69.0.
- **Nie przechodzi, gdy:** przyciski dalej rozciągają się na całą szerokość karty albo są wyższe od „Zamknij dzień”; cyfra klawisza zniknęła; w wąskim oknie przyciski wychodzą poza kartę.

#### 1.69.1-TEL.1 Telefon: te same przyciski jeden pod drugim
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** na telefonie (po pobraniu nowych ekranów) otwórz rytuał zamknięcia w „Dziś”, w gęstości „Gęsta” i „Zwykła”.
- **Oczekiwany efekt:** „Lżej”, „Jak zwykle”, „Ciężej” jeden pod drugim na całą szerokość, każdy wysokości zwykłego przycisku telefonu (jak „Zamknij dzień” na dole karty), łatwe do trafienia palcem.
- **Nie przechodzi, gdy:** przyciski są niższe niż inne przyciski telefonu albo trudno je trafić; stoją w rzędzie zamiast jeden pod drugim.

### 1.69.0 – przesuwanie reszty dnia i jeden przełącznik „Zaczyna i kończy się sam” (D1082, D1083)

#### 1.69.0-RD.1 „Przesuń resztę dnia o…” z bloku przed Medytacją
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/rest-shift-anchored.test.ts`, `tests/unit/engine/shift-rest.test.ts` (T6240, T6241) – Ty: rzut oka na swoim dniu.
- **Jak sprawdzić:** dziś plan jak w zgłoszeniu z 17.12: „Nauka 1” 08:55 (60 min), „Medytacja” 09:55 (20 min), „Nauka 2” 10:15. Gdy godzina Medytacji minie, a ona się nie zaczęła (kafel z przerywaną ramką), kliknij prawym „Nauka 1” → „Resztę później o…” → 60 min. Powtórz z zaczętą „Nauka 1”, która zaczęła się później niż w planie.
- **Oczekiwany efekt:** Medytacja jedzie z resztą o 60 min – z miejsca, w którym stoi jej kafel (09:55 → 10:55) – a bloki po niej o tyle samo; linia „Przesunięto N bloków · Cofnij” liczy Medytację; „Cofnij” wraca wszystko na stare miejsca.
- **Nie przechodzi, gdy:** Medytacja zostaje o 09:55 z przerywaną ramką, a reszta jedzie; Medytacja jedzie o inną liczbę minut niż reszta; pozycja w menu jest wyłączona, choć po zaznaczonym bloku są bloki do przesunięcia.

#### 1.69.0-RD.2 Blok zaczęty sam wraca do „niezaczęty” i jedzie z resztą
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/rest-shift-anchored.test.ts` (D1082, T6242, T6245), `tests/web/rest-starts.test.ts` (T6243, T6244) – Ty: rzut oka.
- **Jak sprawdzić:** ustaw blokowi elastycznemu „Zaczyna i kończy się sam: tak” (albo zostaw blok stały – zaczyna się sam według planu) i poczekaj, aż zacznie się sam; nic w nim nie klikaj. Zaznacz blok przed nim → „Resztę później o…” 30 min. Potem „Cofnij”. Drugi raz: ten sam blok zacznij sam („Zacznij”) i przesuń resztę.
- **Oczekiwany efekt:** blok, który zaczął się sam, wraca do „niezaczęty” i stoi 30 min później (o nowej godzinie może znów zacząć się sam); „Cofnij” przywraca godziny i jego start; blok zaczęty przez Ciebie (kliknięcie, pauza, „Przedłuż”, zmiana) zostaje na miejscu; „Resztę wcześniej o…” nie cofa żadnego startu.
- **Nie przechodzi, gdy:** blok zaczęty sam zostaje zaczęty na starej godzinie; blok zaczęty przez Ciebie traci start; po „Cofnij” blok zostaje niezaczęty, choć od przesunięcia nic w nim nie robiłeś.

#### 1.69.0-RD.3 „Tydzień”, „3 dni” i linia „Nachodzi na…”; bez Ctrl+Y
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/rest-week.test.ts` (T6246), `tests/web/rest-starts.test.ts` (T6244) – Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” i „3 dniach” przy dzisiejszym dniu z sytuacji RD.1 i RD.2 kliknij prawym blok → „Resztę później o…”. Gdy blok nachodzi na następny, użyj linii „Nachodzi na… · Przesuń resztę o N min”. Po przesunięciu z blokiem zaczętym samym: „Cofnij”, potem Ctrl+Y.
- **Oczekiwany efekt:** to samo co w „Dziś” – pozycja jest czynna tam, gdzie „Dziś” przesuwa blok, Medytacja i blok zaczęty sam jadą; po „Cofnij” Ctrl+Y nic nie robi (takiego przesunięcia nie da się ponowić); przesunięcie bez cofniętych startów Ctrl+Y ponawia jak dotąd.
- **Nie przechodzi, gdy:** kolumna „Tygodnia” wyłącza pozycję („Po tych blokach nie ma bloków do przesunięcia”), choć „Dziś” przesuwa; Ctrl+Y przesuwa godziny bez cofnięcia startu.

#### 1.69.0-SS.1 Jeden przełącznik „Zaczyna i kończy się sam” wszędzie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/auto-fields.test.ts`, `tests/web/auto-fields-windows.test.ts`, `tests/web/group-menu-auto.test.ts`, `tests/unit/engine/group-edit-auto.test.ts`, E2E `tests/e2e/self-run.spec.ts` (D1083) – Ty: rzut oka.
- **Jak sprawdzić:** panel bloku w „Dziś” („Więcej”), w „Szablonach” i w serii; Ustawienia → Kategorie (wiersz podkategorii); „+ Nowa podkategoria” i ✎ podkategorii; prawy klik na kilku blokach (menu „Zmień N bloków”); F1 → „Jak to działa”; Ctrl K → wpisz „sam”.
- **Oczekiwany efekt:** wszędzie jedno pole „Zaczyna i kończy się sam”: w bloku „jak podkategoria · tak · nie”, w podkategorii „domyślnie · tak · nie”; podpowiedź mówi, co daje podkategoria (np. „Jak podkategoria: tak.”, sesja – „kończy się sam, zaczyna po „Zacznij””); w menu grupowym jedna pozycja z „Jak podkategoria / Tak / Nie”; nigdzie „Kończy się sam” jako osobne pole.
- **Nie przechodzi, gdy:** gdzieś zostały dwa pola albo stara nazwa; zmiana w jednym miejscu nie widać w innym; menu grupowe ma dwie pozycje.

#### 1.69.0-SS.2 „Nie”: blok czeka na „Zacznij” i pyta „Dalej?”; blok zaczęty – tylko koniec
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/self-run.test.ts` (D1083) – Ty: rzut oka.
- **Jak sprawdzić:** blokowi stałemu ustaw „nie” i poczekaj do jego godziny, potem zacznij go i poczekaj do planowanego końca. Blokowi, który już trwa, zmień przełącznik na „tak”, a innemu trwającemu na „nie”.
- **Oczekiwany efekt:** blok stały z „nie” nie zaczyna się sam – czeka na „Zacznij” jak sesja; o planowanym końcu pyta „Dalej?” zamiast kończyć się sam. W trwającym bloku przełącznik jest czynny z podpowiedzią „Blok już się zaczął – zmiana dotyczy tylko końca.”: „tak” – kończy się o planowanym końcu, „nie” – pyta „Dalej?”.
- **Nie przechodzi, gdy:** blok z „nie” zaczyna się albo kończy sam; w trwającym bloku przełącznik jest wyszarzony; zmiana w trwającym bloku cofa jego start.

#### 1.69.0-SS.3 Ustawienia z 1.64–1.68 po aktualizacji
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/self-run-mirror.test.ts`, `tests/unit/engine/self-run.test.ts` (T6250, T6251) – Ty: rzut oka po aktualizacji.
- **Jak sprawdzić:** po aktualizacji przejrzyj podkategorie i bloki, którym w 1.64–1.68 ustawiłeś „Zaczyna się sam” albo „Kończy się sam” (Ustawienia → Kategorie, panel bloku).
- **Oczekiwany efekt:** „Zaczyna się sam: tak” – teraz „tak”; „Zaczyna się sam: nie” albo „Kończy się sam: nie” – teraz „nie”; samo „Kończy się sam: tak” – „jak podkategoria” / „domyślnie”. Gdy zmienisz przełącznik na komputerze, telefon ze starą wersją ekranów pokazuje tę samą wartość w obu swoich polach.
- **Nie przechodzi, gdy:** ustawienie zginęło bez śladu albo zmieniło się na odwrotne; blok, który w 1.68 zaczynał się sam, po aktualizacji czeka na „Zacznij”, choć miał „Zaczyna się sam: tak”.

#### 1.69.0-TEL.1 Telefon: jeden przełącznik i przesuwanie reszty
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** na telefonie (po pobraniu nowych ekranów) otwórz arkusz bloku → „Więcej”; przesuń resztę dnia z menu bloku przy bloku zaczętym samym.
- **Oczekiwany efekt:** jak 1.69.0-SS.1 i RD.2 – jedno pole „Zaczyna i kończy się sam”, blok zaczęty sam jedzie z resztą, „Cofnij” przywraca start.
- **Nie przechodzi, gdy:** telefon pokazuje dwa pola; przesunięcie z telefonu zostawia blok zaczęty sam na starej godzinie.

### 1.68.0 – mniej klikania: planowanie (D1077–D1081)

#### 1.68.0-MK.1 Nowy blok z ostatnio użytą podkategorią i jej długością („Dziś”, „3 dni”, „Szablony”)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/default-length.test.ts`, `tests/web/draft-save.test.ts`, E2E `tests/e2e/default-length.spec.ts`, `tests/e2e/template-apply.spec.ts` (D1077) – Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” dodaj blok i zmień mu podkategorię na np. „Analiza”, zapisz. Potem „+ Blok”, Ctrl+N i klik w pustą oś – w „Dziś”, „3 dniach” i w „Szablonach”.
- **Oczekiwany efekt:** każdy nowy szkic zaczyna się od „Analizy” z jej domyślną długością (Ustawienia → Kategorie), jak okienko w „Tygodniu”; „+ Blok” szuka wolnego miejsca tej długości; przeciągnięty zakres zostaje swojej długości; w „Szablonach” sesja nie jest podkategorią na start.
- **Nie przechodzi, gdy:** gdziekolwiek nowy blok zaczyna jako „Inne” po użyciu innej podkategorii; blok wchodzi na następny, bo wolne miejsce liczyło się dla innej długości.

#### 1.68.0-MK.2 Panel bloku z serii pyta o zakres raz
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/panel-scope.test.ts`, E2E `tests/e2e/series.spec.ts` (D1078).
- **Jak sprawdzić:** otwórz panel bloku z serii; zmień nazwę (pytanie o zakres – „Tylko ten dzień”), potem długość i krok. Kliknij „zmień” w nagłówku; przejdź do innego bloku serii.
- **Oczekiwany efekt:** po pierwszej odpowiedzi nagłówek panelu mówi „Zmieniasz: tylko ten dzień · zmień”, kolejne pola zmieniają bez pytania ten sam zakres; „zmień” pyta od nowa; inny blok albo zamknięcie panelu – odpowiedź znika; „Usuń” serii i „Zmień serię…” pytają zawsze.
- **Nie przechodzi, gdy:** drugie pole pyta znowu; odpowiedź z jednego bloku działa w panelu innego; „zmień” nic nie robi.

#### 1.68.0-MK.3 Del: jeden blok bez pytania, z „Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `tests/e2e/delete-key.spec.ts`, `tests/e2e/group-select.spec.ts`, `tests/web/week-select.test.ts`, `tests/web/month-block-select.test.ts` (D1079).
- **Jak sprawdzić:** zaznacz jeden blok (nie z serii) w „Dziś”, „Tygodniu” i „Szablonach” i naciśnij Del; potem dwa bloki (Ctrl+klik) i Del; potem jeden blok serii i Del; na stronie „Sprawy” – jedna sprawa i Del.
- **Oczekiwany efekt:** jeden blok (i jedna sprawa) znika od razu z dymkiem „Cofnij”, który go przywraca; przy dwóch blokach – pytanie jak dotąd; blok serii – w „Dziś” pytanie o zakres, w innych widokach okno „Usunąć „…”?”.
- **Nie przechodzi, gdy:** jeden zwykły blok pyta; „Cofnij” nie przywraca; blok serii znika bez pytania.

#### 1.68.0-MK.4 Sprawy: pole „zrobione” na komputerze
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/phone-cases.test.ts` (część „komputer”), E2E `tests/e2e/cases.spec.ts` (D1080).
- **Jak sprawdzić:** na stronie „Sprawy” zaznacz pole „zrobione” przy sprawie ze „Skrzynki”, potem odznacz ją w „Zrobione”; to samo w panelu spraw przy osi „Dziś”; raz z otwartym „Powtarzaj” i niezapisaną regułą (wybierz „Odrzuć”).
- **Oczekiwany efekt:** zaznaczenie przenosi sprawę do „Zrobione”; odznaczenie wraca ją na listę, z której przyszła (tu „Skrzynka”); klik w pole nie zaznacza wiersza.
- **Nie przechodzi, gdy:** odznaczona sprawa trafia do „Dziś” zamiast na swoją listę; pole na komputerze nie działa.

#### 1.68.0-MK.5 Ctrl K: grupa „Działania”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/search-actions.test.ts`, E2E `tests/e2e/search-actions.spec.ts` (D1081).
- **Jak sprawdzić:** w czasie bloku naciśnij Ctrl K na innym ekranie; wpisz „skoń”, „pauz”, „dalej”; zaznacz blok na osi „Dziś” i wpisz „jutro”; rano przed zatwierdzeniem planu – „zatw”; po końcu pracy – „rytu”.
- **Oczekiwany efekt:** „Działania” stoją na górze palety; Enter wykonuje i zamyka paletę; każde działanie robi to samo co przycisk w oknie (np. „Przenieś X na jutro” – linia „Przeniesiono 1 blok · Cofnij”, „Zatwierdź plan” – podpowiedź, co zostanie bez zmian); działania nie trafiają do „Ostatnio wybrane”.
- **Nie przechodzi, gdy:** działanie robi coś innego niż przycisk w oknie; „Pauza” stoi przy bloku stałym albo sesji; paleta zostaje otwarta po Enterze.

#### 1.68.0-TEL.1 Telefon: nowy blok z ostatnią podkategorią, zakres serii raz na panel
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** na telefonie dodaj blok po użyciu innej podkategorii na komputerze albo telefonie; otwórz blok z serii i zmień dwa pola.
- **Oczekiwany efekt:** jak 1.68.0-MK.1 i MK.2; paleta telefonu bez „Działań”.
- **Nie przechodzi, gdy:** telefon zaczyna nowy blok od „Inne” mimo zapamiętanej podkategorii; panel pyta o zakres przy każdym polu.

### 1.67.0 – mniej klikania: ocena i pytania (D1068–D1076)

#### 1.67.0-MK.1 Karta check-inu: „Czuję się jak zwykle · Zapisz · Coś jest inaczej ▸”; po krótkiej nocy – od razu pytania
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/morning-checkin.test.ts`, `tests/web/short-night.test.ts` (D1068) – Ty: rzut oka rano.
- **Jak sprawdzić:** rano przed check-inem otwórz „Dziś” → plan poranny; kliknij „Zapisz” w wierszu „Czuję się jak zwykle”. Innego dnia kliknij „Coś jest inaczej ▸”. Dzień po późnym wieczorze przy komputerze (krótka noc) – spójrz na kartę.
- **Oczekiwany efekt:** karta zaczyna się jednym wierszem; „Zapisz” zapisuje check-in bez pytań (energia jak po ośmiu „nie”); „Coś jest inaczej ▸” rozwija osiem pytań; po krótkiej nocy wiersza nie ma, pytania stoją od razu z „tak” przy krótkiej nocy.
- **Nie przechodzi, gdy:** „Zapisz” wiersza daje inną energię niż osiem „nie”; po krótkiej nocy widać wiersz „jak zwykle”; po rozwinięciu brakuje pytania.

#### 1.67.0-MK.3 Plan poranny: „Zatwierdź” mówi, co zostanie bez zmian, i zapisuje to z „Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/morning-approve.test.ts`, `tests/unit/engine/morning-keep.test.ts` (D1076) – Ty: rzut oka na prawdziwym poranku z kilkoma kartami.
- **Jak sprawdzić:** rano z kartami planu (sesja, „Terminy”, „Ułóż / Zostaw”…) – przeczytaj opis przy „Zatwierdź” i kliknij; potem „Cofnij” w dymku. Innego dnia rozstrzygnij jedną kartę inaczej, potem „Zatwierdź”.
- **Oczekiwany efekt:** przy „Zatwierdź” opis „Zatwierdź zostawi: Sesja X – jak w planie · Terminy – pominięte · kolejność – bez zmian” (według kart); jedno kliknięcie odpowiada na wszystkie i zatwierdza granicę; „Cofnij” przywraca karty; karta rozstrzygnięta wcześniej zostaje z Twoją odpowiedzią.
- **Nie przechodzi, gdy:** „Zatwierdź” zmienia plan (dochodzi albo znika blok, sprawa wchodzi na dziś); nadpisuje Twoją odpowiedź; opis nie zgadza się z tym, co zapisało.

#### 1.67.0-TEL.1 Telefon: check-in „jak zwykle” z paska, „Zatwierdź” planu porannego, sygnały w „⋯”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/phone-bar.test.ts`, `phone-morning.test.ts`, E2E telefonu `checkin-phone` – Ty: iPhone (nowe ekrany przyjdą same, bez AltStore).
- **Jak sprawdzić:** rano bez check-inu spójrz na zwiniętą linię telefonu i dotknij „jak zwykle”; otwórz plan poranny → „Zatwierdź”; rozwiń pasek → „⋯”.
- **Oczekiwany efekt:** linia „Jak się czujesz? · jak zwykle · pytania ▸” (gdy nic nie biegnie), zapis bez otwierania karty i „Cofnij”; „Zatwierdź” z opisem „bez zmian”; sygnały na górze „⋯”.
- **Nie przechodzi, gdy:** linii nie ma rano bez bloku; „jak zwykle” nic nie zapisuje; przyciski nachodzą na siebie.

### 1.66.1 – „Przesuń resztę dnia o…” z miejsca kafla (T6089)

#### 1.66.1-RD.1 „Przesuń resztę dnia o…” dziś: bloki po swojej godzinie i po trwającym bloku jadą dokładnie o N, kolejność zostaje
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/shift-rest.test.ts` „T6089” – Ty: rzut oka na prawdziwym dniu.
- **Jak sprawdzić:** w „Dziś”, gdy jeden blok trwa, a następny po nim ma już godzinę za sobą i nie jest zaczęty: prawy przycisk na trwającym (albo na tym następnym) → „Przesuń resztę dnia o…” → „Resztę później o…” → „60 min”.
- **Oczekiwany efekt:** każdy blok reszty stoi dokładnie 60 min niżej niż przed chwilą, przerwy i kolejność jak były; bloki sprzed zaznaczonego, trwający, sesje zostają.
- **Nie przechodzi, gdy:** któryś blok przesunął się o inną liczbę minut, wszedł na następny albo kilka bloków stanęło o tej samej godzinie.

### 1.65.0 – nazwy podmenu reszty dnia i szybsza synchronizacja telefonu (D1061, D1062)

#### 1.65.0-RD.1 „Przesuń resztę dnia o…”: podmenu „Resztę później o…” / „Resztę wcześniej o…”, rusza cała reszta dnia
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/group-menu.test.ts` (nazwy obu podmenu), `tests/unit/engine/shift-rest.test.ts`, E2E `tests/e2e/group-select.spec.ts` (reszta dnia z menu) – Ty: rzut oka na prawdziwym oknie.
- **Jak sprawdzić:** w „Dziś” prawy przycisk na bloku, po którym stoją inne bloki → „Przesuń o…” i spójrz na podmenu; potem „Przesuń resztę dnia o…” → „Resztę później o…” → „60 min”. To samo w „Tygodniu”.
- **Oczekiwany efekt:** „Przesuń o…” ma „Później o…” / „Wcześniej o…”, „Przesuń resztę dnia o…” – „Resztę później o…” / „Resztę wcześniej o…”; po „Resztę później o… → 60 min” ten blok i wszystkie po nim stoją 60 min później (przerwy zostają), linia „Przesunięto N bloków · Cofnij”.
- **Nie przechodzi, gdy:** oba podmenu wyglądają tak samo; po „Resztę później o…” przesuwa się tylko jeden blok.

### 1.66.0 – lżejsze rozliczanie dnia (D1063–D1067)

#### 1.66.0-RD.1 Rytuał na jednym ekranie: skutek, „Jak minął dzień?”, „N pozostałych wydarzeń…”, „Pokaż wszystkie wydarzenia ▸”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ritual-folded.test.ts` – Ty: rzut oka na prawdziwy dzień.
- **Jak sprawdzić:** wieczorem po „Koniec pracy” otwórz „Rytuał” (pasek albo karta w „Dziś”).
- **Oczekiwany efekt:** karta jest krótka: „Po zamknięciu: …”, ewentualnie różowa grupa „Wpływa na wynik dnia” (tylko wiersze, które zmieniają granicę, regenerację, projekty albo pulę), „Jak minął dzień?” z trzema dużymi przyciskami i cyframi 1 2 3, linia „N pozostałych wydarzeń zostanie jak zapisano · Pokaż wszystkie wydarzenia ▸”, na dole „Otwórz jutro” i „Zamknij dzień”.
- **Nie przechodzi, gdy:** karta od razu pokazuje wszystkie wiersze; liczba „pozostałych” nie zgadza się z tym, co widać po rozwinięciu; brak „Jak minął dzień?” przy włączonym module energii.

#### 1.66.0-RD.2 Odpowiedź (klik albo 1 / 2 / 3) zamyka dzień z „Cofnij”; „Zamknij dzień” bez pytania „Wróć”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ritual-feel.test.ts`, `tests/web/ritual-keys.test.ts`, `tests/web/ritual-close-undo.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w karcie rytuału kliknij „Ciężej” (albo naciśnij 3 z fokusem w karcie); potem „Cofnij” w dymku. Drugi raz – „Zamknij dzień” przy wierszach bez wyboru.
- **Oczekiwany efekt:** jedno kliknięcie zapisuje odpowiedź i zamyka dzień (dymek „Zamknięto … · Cofnij”, karta mówi „dzień zamknięty o …”, dopisek „dzień zamknięty – odpowiedź można zmienić”); „Cofnij” otwiera dzień z powrotem. „Zamknij dzień” zamyka od razu, bez „Wróć”.
- **Nie przechodzi, gdy:** po odpowiedzi trzeba jeszcze klikać „Zamknij dzień”; pojawia się pytanie „N wierszy bez wyboru”; na zamkniętym dniu odpowiedź zamyka coś jeszcze raz albo daje błąd.

#### 1.66.0-RD.3 Po rozwinięciu: grupy, „Zgadza się na wszystkie (N)”, „Wszystkie jutro (N)”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ritual-folded.test.ts`, `tests/web/ritual-parked.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** „Pokaż wszystkie wydarzenia ▸” w dniu z kilkoma wierszami (np. „Dalej?” bez odpowiedzi, zaparkowane bloki).
- **Oczekiwany efekt:** wiersze w grupach „Wpływa na wynik dnia”, „Czas i nieobecności”, „Zaparkowane i niezrobione”, „Prośby”, w każdej po godzinach; przy grupie z dwoma i więcej wierszami z ✓ – „Zgadza się na wszystkie (N)” (zaparkowane: „Wszystkie jutro (N)”), który odpowiada na wszystkie naraz; „Zwiń ▴” wraca do krótkiej karty.
- **Nie przechodzi, gdy:** przycisk grupy odpowiada tylko na część wierszy bez komunikatu; wiersz trafia do złej grupy; strzałki i Enter nie chodzą po wierszach rozwiniętej karty.

#### 1.66.0-TEL.1 Telefon: rytuał z odpowiedziami jedna pod drugą; „Jak minął dzień?” w pasku
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ritual-folded.test.ts` (telefon), `tests/web/ritual-keys.test.ts` – Ty: iPhone (nowe ekrany przyjdą same, bez AltStore).
- **Jak sprawdzić:** na telefonie po końcu pracy otwórz kartę rytuału w „Dziś” i spójrz na pasek u góry.
- **Oczekiwany efekt:** krótka karta jak na komputerze, trzy duże przyciski jeden pod drugim, bez cyfr; „Zamknij dzień” bez „· N do potwierdzenia”; w pasku linia „Jak minął dzień?”, której odpowiedź zamyka dzień.
- **Nie przechodzi, gdy:** przyciski są małe albo w jednym rzędzie i się nie mieszczą; odpowiedź z paska nie zamyka dnia.

### 1.64.0 – „Zaparkuj” jak parking i samoczynny start / koniec bloku (D1040–D1056)

#### 1.64.0-ZP.2 Zaparkuj zaczętego bloku: reszta minut, „Zacznij” biegnie dalej tym samym blokiem
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/parked.test.ts`, `tests/fs/parked-carry.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** zacznij blok 60 min, po kilku minutach „Zaparkuj”; spójrz na listę; po chwili „Zacznij” przy nim.
- **Oczekiwany efekt:** na liście blok z resztą minut („reszta …”); „Zacznij” wznawia ten sam blok (nie nowy), z tą resztą; czas już przepracowany zostaje policzony.
- **Nie przechodzi, gdy:** po „Zacznij” powstaje drugi, pełny blok; reszta liczy się od początku; zaparkowany blok liczy się jako zrobiony w całości.

#### 1.64.0-ZP.3 O 04:00 na jutro; „Odwołać?” po trzecim przeniesieniu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/parked.test.ts`, `tests/fs/parked-carry.test.ts`, `tests/web/parked-texts.test.ts` – Ty: tylko obserwacja po nocy.
- **Jak sprawdzić:** zostaw wieczorem blok na liście i rano zajrzyj do „Dziś”; przenieś ręcznie ten sam blok („Przenieś na…”) trzy razy (liczy się też przejście o 04:00).
- **Oczekiwany efekt:** po 04:00 to, co zostało, jest na liście dnia bieżącego; po trzecim przeniesieniu lista i rytuał pytają „Odwołać?” (bez twardego blokowania – można zostawić).
- **Nie przechodzi, gdy:** blok znika po północy; pytanie „Odwołać?” pojawia się wcześniej niż po trzecim przeniesieniu albo wcale; przejście o 04:00 się nie liczy.

#### 1.64.0-ZP.4 „Koniec pracy” parkuje zapauzowany zaczęty blok „przez Koniec pracy”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/parked.test.ts`, E2E `tests/e2e/parked.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** zacznij blok pracy, zapauzuj go; kliknij „Kończę pracę na dziś” (albo zamknij dzień w rytuale).
- **Oczekiwany efekt:** zapauzowany zaczęty blok trafia na „Zaparkowane” z resztą minut i dopiskiem „przez Koniec pracy”, nie jako niezrobiony; pozostałe niezaczęte bloki pracy też są na liście.
- **Nie przechodzi, gdy:** blok kończy się jako niezrobiony; brak dopisku; reszta minut znika.

#### 1.64.0-ZP.6 „Tydzień”: „Zaparkowane: N” i przeciągnięcie na dzień
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/week-parked.test.ts` – Ty: myszą.
- **Jak sprawdzić:** „Tydzień” z kilkoma zaparkowanymi blokami; rozwiń „Zaparkowane: N” w kolumnie dnia; przeciągnij blok na inny dzień.
- **Oczekiwany efekt:** liczba i rozwinięcie zgadzają się z listą w „Dziś”; blok przeciągnięty na dzień staje na osi tego dnia.
- **Nie przechodzi, gdy:** licznik rozjeżdża się z listą; upuszczenie nic nie robi albo blok ginie.

#### 1.64.0-SS.1 „Zaczyna się sam” / „Kończy się sam”: Ustawienia → Kategorie, „domyślnie · tak · nie”
- [x] Zastąpione 22.12.2026 – 1.69.0-SS.1 (D1083) (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/web/auto-fields.test.ts`, `auto-fields-windows.test.ts`, `tests/unit/engine/self-run.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** Ustawienia → Kategorie, otwórz podkategorię; zmień „Zaczyna się sam” i „Kończy się sam” po kolei na „tak”, „nie”, „domyślnie”.
- **Oczekiwany efekt:** każde pole ma wybór „domyślnie · tak · nie”; „domyślnie” oznacza stan dziś (stały w tle – oba, sesja – tylko koniec, elastyczny – żadne); „Zaczyna się sam: tak” włącza „Kończy się sam”.
- **Nie przechodzi, gdy:** „Zaczyna się sam” tak, a „Kończy się sam” zostaje nie; wybór nie zapisuje się po restarcie.

#### 1.64.0-SS.2 To samo na bloku: panel dnia, Szablony, serie, okna podkategorii, zmiana grupowa; okienko „Tygodnia” bez pól
- [x] Zastąpione 22.12.2026 – 1.69.0-SS.1 (D1083) (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/web/auto-fields.test.ts`, `auto-fields-windows.test.ts`, `tests/unit/engine/group-edit-auto.test.ts`, `tests/web/group-menu-auto.test.ts` – Ty: rzut oka po jednym miejscu.
- **Jak sprawdzić:** otwórz ustawienie na bloku w panelu „Dziś”, w Szablonach, w serii, w oknach podkategorii (✎ i „+ Nowa…”) i w zmianie grupowej (zaznacz kilka bloków → „Zmień N bloków”); w „Tygodniu” otwórz okienko nowego bloku i „Więcej”.
- **Oczekiwany efekt:** wszędzie te same dwa pola, na bloku z wyborem „jak podkategoria · tak · nie”; „jak podkategoria” bierze wartość z Ustawień; blok z własnym ustawieniem nadpisuje kategorię; okienko nowego bloku w „Tygodniu” nie ma tych pól (są pod „Więcej”, D1059); w zmianie grupowej „Kończy się sam → Nie” pomija bloki, które zaczynają się same, z powodem.
- **Nie przechodzi, gdy:** w którymś z tych miejsc brakuje pól albo mają inne słowa; własne ustawienie bloku jest ignorowane.

#### 1.64.0-SS.3 Blok stały bez „Zaczyna się sam” czeka na „Zacznij” jak sesja
- [x] Zastąpione 22.12.2026 – 1.69.0-SS.2 (D1083) (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/unit/engine/self-run.test.ts`, E2E `tests/e2e/self-run.spec.ts` – Ty: obserwacja o pełnej godzinie.
- **Jak sprawdzić:** blok stały z „Zaczyna się sam: nie” w najbliższej godzinie; poczekaj do jego godziny (powiadomienie przychodzi 5 min wcześniej).
- **Oczekiwany efekt:** w pasku linia „Zacznij · Odwołaj”, powiadomienie 5 min przed; blok nie zaczyna się sam; niezaczęty w swoim oknie liczy się jak odwołany.
- **Nie przechodzi, gdy:** blok zaczyna się sam mimo „nie”; brak powiadomienia; niezaczęty liczy się jako zrobiony.

#### 1.64.0-SS.4 „Cofnij” samoczynnego końca: „Dalej?”; elastyczny w tle bez końca pyta „Dalej?”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/self-run.test.ts`, `tests/fs/self-run-bar.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** niech blok skończy się sam; kliknij „Cofnij”; osobno: elastyczny blok w tle bez „Kończy się sam” po planowanym końcu.
- **Oczekiwany efekt:** po „Cofnij” blok biegnie dalej i pyta „Dalej?” jak elastyczny; bez odpowiedzi kończy się sam po dwóch pytaniach (nigdy nie biegnie do północy); elastyczny w tle bez końca pyta linią paska „<nazwa> – Dalej? · Skończyłem · Przedłuż”.
- **Nie przechodzi, gdy:** po „Cofnij” blok kończy się znowu od razu; blok biegnie bez pytania do północy; brak „Dalej?” w tle.

#### 1.64.0-SS.5 Elastyczny „Zaczyna się sam” obok biegnącego bloku: w tle
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/self-run.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** elastyczny blok z „Zaczyna się sam: tak” o godzinie, w której z przodu biegnie inny blok.
- **Oczekiwany efekt:** blok zaczyna się obok, w tle (jak stały); przód biegnie dalej, bez przerwania.
- **Nie przechodzi, gdy:** blok z przodu zostaje zakończony albo zapauzowany; nowy blok nie zaczyna się wcale.

#### 1.64.0-SS.8 Późne wstanie cofa starty ze snu; „Zapisz jako szablon” zachowuje „sam” i „Regenerację po bloku”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/self-run.test.ts`, `tests/fs/self-run-bar.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** zaplanuj samoczynny start w porze snu i wstań później; blok z własnym „Zaczyna się sam / Kończy się sam” i „Regeneracją po bloku” → „Zapisz jako szablon”, potem użyj szablonu.
- **Oczekiwany efekt:** późne wstanie cofa samoczynne starty, które wypadły w czasie snu (bloki nie liczą się jako zrobione); szablon zachowuje własne ustawienia „sam” i „Regenerację po bloku”.
- **Nie przechodzi, gdy:** starty ze snu zostają jako zrobione; szablon wraca do „jak podkategoria” albo zeruje regenerację.

#### 1.64.0-SS.9 „Cofnij” po „Pomiń” w check-inie działa
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/data-api.test.ts` (akcja `unmark` okna) – Ty: rzut oka.
- **Jak sprawdzić:** w check-inie kliknij „Pomiń”, potem „Cofnij”.
- **Oczekiwany efekt:** check-in wraca i można go wypełnić (poprzednio „Cofnij” nic nie robiło).
- **Nie przechodzi, gdy:** „Cofnij” nie przywraca pytania check-inu.

### 1.61.0 – dostępność i wąskie okno (przegląd intuicyjności, paczka H; D1009–D1011)

#### 1.61.0-DW.1 „Tydzień”: godziny całe albo wcale, „regeneracja … (minimum …)”, „granica: —”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/intuicyjnosc-pc.spec.ts`, `tests/web/week-text.test.ts`, `tests/web/tile-hours.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** „Tydzień” przy zwykłym oknie i przy oknie zwężonym do minimum; najedź na kafelek bez godziny. Spójrz na nagłówki dni minionych.
- **Oczekiwany efekt:** na kafelkach nigdy „08:0…” – godzina jest cała albo jej nie ma (wtedy jest w podpowiedzi); nagłówek „regeneracja 300 min ✓ (minimum 90)” albo „regeneracja 30 min (minimum 90)”; dzień bez danych – „granica: —”, pełne zdanie w podpowiedzi.
- **Nie przechodzi, gdy:** godzina ucięta wielokropkiem; godzina zachodzi pod liczby kosztu; nagłówek „z 90 min”.

#### 1.61.0-DW.2 „Dziś” w wąskim oknie: panel bloku nad osią
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/intuicyjnosc-pc.spec.ts` (okno 860 px przez obszar roboczy testu) – Ty: tylko gdy masz mały ekran albo skalę 150 %.
- **Jak sprawdzić:** okno węższe niż 1000 px (np. 1366 × 768 przy skali 150 %); otwórz blok na „Dziś”, potem kliknij inny blok obok panelu, potem Esc.
- **Oczekiwany efekt:** panel leży nad prawą częścią osi (z cieniem), oś zostaje szeroka, nazwy bloków nie są ucięte do kilku liter; klik w inny blok przełącza panel; Esc zamyka. Szersze okno – panel jak dotąd (kolumna).
- **Nie przechodzi, gdy:** oś ma ok. 190 px; panel zasłania blok, którego nie da się kliknąć po zamknięciu.

### 1.60.0 – słowa i objaśnienia (przegląd intuicyjności, paczka G; D997–D1004)

#### 1.60.0-SO.1 Objaśnienia w miejscu: „G E B C”, „przyjęte”, „granica”, „co się zmieni”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/term-words.test.ts`, `tests/web/tile-cost.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** na „Dziś” najedź kursorem na litery „G E B C” nad pasami pul, na „przyjęte” (dzień przed check-inem), na „Granica” w „Dzień w liczbach” i na „propozycja granicy” na osi; potem na liczby kosztu „3 · 3 · 3 · 3” na kafelku.
- **Oczekiwany efekt:** słowa mają kropkowane podkreślenie; po chwili podpowiedź z tekstem jak w „Jak to działa”. Liczby kosztu bez podkreślenia – ich podpowiedź mówi koszt bloku, „kliknij, aby zmienić” i skalę. Kliknięcie liczb dalej otwiera okienko kosztu; przeciąganie po osi przez te słowa działa jak dotąd.
- **Nie przechodzi, gdy:** podpowiedź pusta albo inna niż w słowniku; kliknięcie „przyjęte” albo „propozycja granicy” tworzy blok; liczby kosztu nie otwierają okienka.

#### 1.60.0-SO.2 F1: część „Mysz”, F2, Ctrl+C / Ctrl+V
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux-pc3-shortcuts.test.ts`, `tests/web/ux15-help.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** naciśnij F1 i przewiń listę do końca.
- **Oczekiwany efekt:** są wiersze F2, Ctrl+C, Ctrl+V i część „Mysz” (przeciągnięcie po pustej osi, prawy przycisk, Ctrl+klik, dwuklik w nazwę, przeciągnięcie krawędzi); długie nazwy klawiszy zawijają się w swojej kolumnie.
- **Nie przechodzi, gdy:** tekst klawisza nachodzi na opis; brak części „Mysz”.

#### 1.60.0-SO.3 „Sprawy”: licznik „Prośby – …”, prośba „bez osoby”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/requests-counter.test.ts`, `tests/unit/no-person.test.ts`, `tests/web/cases-screens.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** dodaj prośbę z osobą i prośbę bez osoby; spójrz na licznik nad listą, na filtry i na rytuał zamknięcia.
- **Oczekiwany efekt:** licznik zaczyna się od „Prośby – dziś: …”; prośba bez osoby ma w polu osoby „bez osoby”, filtr „bez osoby”, w rytuale „bez osoby” – nigdzie „osoba: ?”.
- **Nie przechodzi, gdy:** gdziekolwiek „osoba: ?”; licznik bez słowa „Prośby”.

#### 1.60.0-SO.4 „Niezamknięte dni”: zdanie pod każdym przyciskiem, „co się zmieni:”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux-pc9-unclosed.test.ts`, `tests/web/ritual-panel.test.ts` – Ty: przeczytaj.
- **Jak sprawdzić:** zostaw dzień niezamknięty (bez rytuału) i następnego dnia spójrz na kartę „Niezamknięte dni”.
- **Oczekiwany efekt:** pod przyciskami cztery krótkie zdania: „Jak zapisano – …”, „Popraw – …”, „Wolne – …”, „Nie pamiętam – …”; linia „co się zmieni:” zamiast „skutek:” (także w rytuale). Przyciski działają jak dotąd.
- **Nie przechodzi, gdy:** zdanie mówi coś innego niż robi przycisk (np. „Wolne” zmienia passę); zostało „skutek:”.

### 1.58.0 – pasek pulpitu i „Do Skrzynki” (przegląd intuicyjności, paczka D; D960, D961, D982–D985, D987, D988)

#### 1.58.0-PD.2 Pasek: „Kończę pracę na dziś” w „⋯”, w ciszy nocnej „Koniec pracy” w wierszu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/bar-row.test.ts`, `tests/web/bar-more.test.ts`, `tests/e2e/bar-menu.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w dzień pracy z blokiem w toku spójrz na wiersz paska, potem otwórz „⋯” i kliknij „Kończę pracę na dziś”. Wieczorem, w ciszy nocnej, spójrz na pasek jeszcze raz.
- **Oczekiwany efekt:** w wierszu „Dalej”, „Pauza”, „Przedłuż”, „Skończyłem: <nazwa>” – bez „Koniec pracy”; w „⋯” jest „Kończę pracę na dziś” i działa jak dawny „Koniec pracy” (linia „Koniec pracy · Cofnij”). W ciszy nocnej (pasek bez „⋯”) „Koniec pracy” stoi w wierszu.
- **Nie przechodzi, gdy:** „Koniec pracy” nie ma nigdzie; jest i w wierszu, i w „⋯”.

#### 1.58.0-PD.3 Pasek w pauzie: „Pauza: <nazwa> · N min”, jedno „Wznów”, „Zaparkuj” w „⋯”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/bar-pause.test.ts`, `tests/unit/engine/widget-view.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** zacznij blok z paska, kliknij „Pauza”, odczekaj kilka minut; otwórz „⋯” i zamknij.
- **Oczekiwany efekt:** nagłówek „Pauza: <nazwa> · N min” (minuty rosną) zamiast „Bez bloku”; „Wznów” jest tylko raz w wierszu i nie znika po otwarciu „⋯”; w „⋯” linia pauzy z „Zaparkuj”.
- **Nie przechodzi, gdy:** w pauzie nagłówek mówi „Bez bloku”; dwa „Wznów”; otwarcie „⋯” przesuwa przyciski wiersza.

#### 1.58.0-PD.4 „⋯”: linijka pod „Odcinam się”, „Mniej pytań” z „Cofnij”, powrót z rozwinięcia
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/bar-more.test.ts`, `tests/e2e/bar-menu.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** otwórz „⋯”; przeczytaj linię pod „Odcinam się”; kliknij „Mniej pytań”, potem „Cofnij” w linii; otwórz „Prośba ▸” i wróć.
- **Oczekiwany efekt:** pod „Odcinam się” szara linia „Pasek znika, bez pytań, powiadomień i dźwięków; … – do „Wracam”, najdłużej do 04:00”. „Mniej pytań” mówi „Włączono „Mniej pytań” · Cofnij”; „Cofnij” przywraca poprzedni tryb. Z rozwinięcia wracasz jednym kliknięciem.
- **Nie przechodzi, gdy:** po „Mniej pytań” nic nie widać; „Cofnij” wyłącza tryb włączony wcześniej; z rozwinięcia trzeba zamknąć całe „⋯”.

#### 1.58.0-PD.5 „Wypite”: kropla w wierszu albo na końcu „⋯”, nic nie skacze pod kursorem
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/bar-more.test.ts`, `tests/e2e/bar-menu.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** gdy kropla „💧 wypite” stoi w pasku, otwórz „⋯”; kliknij kroplę i otwórz „⋯” jeszcze raz. Na koniec wyłącz moduł wody w Ustawieniach i otwórz „⋯”.
- **Oczekiwany efekt:** z kroplą w wierszu – na końcu ostatniego wiersza „⋯” puste miejsce; bez kropli – tam „Wypite” (po „Przestaw plan”, nigdy obok „Kończę pracę na dziś”). Przy wyłączonym module wody „Wypite” nie ma.
- **Nie przechodzi, gdy:** „Wypite” jest w dwóch miejscach naraz albo nigdzie (moduł włączony); po kliknięciu kropli pod kursor wjeżdża inny przycisk.

### 1.56.0 – „Cofnij” po każdej zmianie, jeden dymek, błąd pola pod polem (przegląd intuicyjności, paczka C; D959, D975, D976)

#### 1.56.0-CD.1 Przeniesienie bloku: dymek „Przeniesiono … · Cofnij” („Dziś”, „Tydzień”)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/cofnij-dymki.spec.ts`, `tests/e2e/week.spec.ts`, `tests/web/week-move.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” przeciągnij blok na wolne miejsce (np. na 18:30); potem na inny blok. W „Tygodniu” przeciągnij blok na inny dzień w wolne miejsce. Kliknij „Cofnij” w dymku.
- **Oczekiwany efekt:** na wolnym miejscu dymek „Przeniesiono „<nazwa>” na 18:30 · Cofnij” (w „Tygodniu” z dniem: „na wt 08.12 12:00”), 10 s; „Cofnij” przywraca blok. Na innym bloku – jak dotąd linia nad osią z „Rozsuń” i „Cofnij”, bez dymka.
- **Nie przechodzi, gdy:** po przeniesieniu nic nie widać; linia i dymek naraz; Ctrl+Z trzeba nacisnąć dwa razy, żeby cofnąć jedno przeniesienie.

#### 1.56.0-CD.2 Zmiana długości krawędzią: dymek „Zmieniono długość … · Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/cofnij-dymki.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” pociągnij dolną krawędź niezaczętego bloku, potem górną.
- **Oczekiwany efekt:** dymek „Zmieniono długość „<nazwa>”: 09:15–10:45 · Cofnij”; „Cofnij” wraca do poprzednich godzin. Blok trwający (krawędź przez timer) – jak dotąd, bez dymka.
- **Nie przechodzi, gdy:** brak dymka po zmianie długości niezaczętego bloku; godziny w dymku nie zgadzają się z kafelkiem.

#### 1.56.0-CD.3 Jeden dymek „Cofnij” naraz; Ctrl+Z cofa też wcześniejszą zmianę
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/toast-one-undo.test.ts`, `tests/e2e/cofnij-dymki.spec.ts` – Ty: rzut oka.
- **Jak sprawdzić:** przenieś dwa bloki jeden po drugim (w ciągu 10 s), potem naciśnij Ctrl+Z dwa razy.
- **Oczekiwany efekt:** w rogu jeden dymek – drugiej zmiany; dwa Ctrl+Z przywracają oba bloki po kolei. Czerwony błąd, który czeka na „×”, zostaje obok.
- **Nie przechodzi, gdy:** dwa dymki „Cofnij” naraz; pierwsza zmiana znika ze stosu; ostrzeżenie „nakłada się na stały” znika razem z dymkiem nowego bloku.

#### 1.56.0-CD.4 Błędne pole: komunikat tylko pod polem, bez dymka w rogu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/cofnij-dymki.spec.ts`, `tests/web/field-error.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w panelu bloku wpisz „25:99” w „Początek” i Tab; trzy razy w różne pola. Osobno: w „Tygodniu” w okienku nowego bloku wpisz zły „Koniec” i od razu (bez Tab) kliknij obok okienka.
- **Oczekiwany efekt:** powód pod polem, bez czerwonego dymka w rogu, nic się nie piętrzy. Gdy okienko zamyka się w tym samym ruchu, w którym pole odrzuca wartość – jeden czerwony dymek z powodem, znika sam po ok. 6 s; „Anuluj” – bez dymka.
- **Nie przechodzi, gdy:** dymek w rogu przy widocznym polu; po zamknięciu okienka z błędnym polem nic nie mówi, że wartość nie weszła.

### 1.55.0 – nowy blok o godzinie, blok obok, menu bloku (przegląd intuicyjności, paczka B; D953, D963, D965, D967, D969–D972)

#### 1.55.0-OS.1 Kolumna godzin: „+ Blok 09:15” na wolnej godzinie; zwykły klik w oś nic nie robi
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/e2e/axis-offer.spec.ts`, `tests/web/axis-click.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** w „Dziś” kliknij kolumnę godzin (liczby z lewej osi) przy wolnej godzinie ok. 9:15; kliknij przycisk, wpisz nazwę, kliknij obok. Potem kliknij puste miejsce samej osi.
**Oczekiwany efekt:** przy godzinie pojawia się „+ Blok 09:15” (co 15 min); klik otwiera szkic od 9:15, który zapisuje się sam. Klik obok albo przewinięcie chowa przycisk. Klik w puste miejsce osi – nic (jak dotąd).
**Nie przechodzi, gdy:** godzina na przycisku nie zgadza się z miejscem kliknięcia; szkic zaczyna się o innej godzinie; klik w oś otwiera szkic.

#### 1.55.0-OS.2 Kolumna godzin na zajętej godzinie: blok obok od klikniętej godziny
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/e2e/axis-offer.spec.ts`, `tests/web/beside-draft.test.ts`, `tests/unit/engine/parallel-offset.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** blok „X” 9:00–10:00; kliknij kolumnę godzin przy 9:15 → „+ Blok 09:15”, zapisz szkic na 30 min.
**Oczekiwany efekt:** nowy blok stoi obok „X” od 9:15 do 9:45 (oba w jednej grupie, obok siebie na osi), nie od 9:00. Energia i prognoza liczą oba naraz.
**Nie przechodzi, gdy:** nowy blok zaczyna się o 9:00 albo staje po „X” (10:00) przy niepełnej grupie.

#### 1.55.0-OS.5 Menu bloku: „Dodaj blok równolegle”, „Usuń” na końcu, szare linijki
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/group-menu.test.ts`, `tests/web/context-menu.test.ts`, `tests/e2e/axis-offer.spec.ts` – Ty: rzut oka.
**Jak sprawdzić:** prawy przycisk na bloku w „Dziś”; potem na bloku minionym; potem prawy przycisk w innym menu z wyszarzoną pozycją.
**Oczekiwany efekt:** kolejność: „Start”, zaraz pod nim „Dodaj blok równolegle”, …, na końcu po kresce „Usuń” w kolorze ostrzeżenia. Pod „Odwołaj”: „Blok zniknie z planu dnia – nie odbędzie się”; pod „Zaparkuj”: „Blok czeka w „Zaparkowanych” – przeniesiesz go na inny dzień”. Na minionym „Dodaj blok równolegle” wyszarzone z linijką „Obok tego bloku nic już nie stanie – minął albo jest zdjęty z planu”. Każda wyszarzona pozycja w menu ma pod sobą powód. „Dodaj blok równolegle” daje szkic od startu bloku, obok niego. W „Tygodniu” i „Szablonach” tej pozycji nie ma.
**Nie przechodzi, gdy:** „Usuń” nie jest ostatnie; brak linijek; szkic staje po bloku przy niepełnej grupie.

### 1.53.0 – domyślne „jak zwykle” (D928–D939)

#### 1.53.2-DJ.8 Rytuał: „Zdejmij oceny” na dniu bez domyślnej
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/ritual-feel.test.ts`, `tests/web/ritual-card-words.test.ts` (D950) – Ty: rzut oka.
**Jak sprawdzić:** dzień zamknięty rano „Jak zapisano”, bez odpowiedzi na „Jak minął dzień?”; w rytuale tego dnia „Rozwiń bloki ▸”, oceń 2 bloki, kliknij przycisk obok notki, potem „Cofnij”. Drugi raz: najpierw kliknij „ciężej” przy „Jak minął dzień?”.
**Oczekiwany efekt:** bez odpowiedzi dnia przycisk „Zdejmij oceny”, dymek „2 oceny zdjęte · Cofnij”, wiersze bez wyboru; „Cofnij” przywraca. Z odpowiedzią dnia – „Wszystkie domyślnie” i „2 bloki wróciły do domyślnej oceny” (wiersze wracają do „ciężej · domyślnie”).
**Nie przechodzi, gdy:** tekst nie zgadza się z tym, co widać w wierszach po kliknięciu.

#### 1.53.1-DJ.7 Panel bloku na dniu zamkniętym bez domyślnej – nic wybrane, bez „domyślnie”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/block-felt.test.ts` (T5175, komputer i telefon), `tests/unit/engine/felt-default.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** zamknij wczorajszy dzień rano „Jak zapisano” (albo otwórz dzień zamknięty w 1.52); w „Dziś” tego dnia otwórz skończony blok bez oceny.
**Oczekiwany efekt:** „Jak poszło?” bez wybranego przycisku i bez „domyślnie”; klik zapisuje ocenę. Dzień zamknięty rytuałem z modułem energii – dalej „jak zwykle · domyślnie”.
**Nie przechodzi, gdy:** panel pokazuje „domyślnie” tam, gdzie karta rytuału nic nie wybiera.

#### 1.53.0-DJ.1 Rytuał: domyślne „jak zwykle” z dopiskiem „domyślnie”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/ritual-feel.test.ts`, `tests/web/ritual-card-words.test.ts`, `tests/unit/engine/felt-default.test.ts`, E2E rytuału w `tests/e2e/screens.spec.ts` – Ty: rzut oka.
**Jak sprawdzić:** wieczorem otwórz rytuał (moduł energii włączony), nic nie klikaj; potem „Rozwiń bloki ▸”. Kliknij „jak zwykle” przy dniu, potem jeszcze raz.
**Oczekiwany efekt:** „jak zwykle” wygląda na wybrane, obok mały dopisek „domyślnie”; bloki bez oceny pokazują odpowiedź dnia (albo „jak zwykle”) z dopiskiem. Pierwszy klik – dopisek znika (Twoja odpowiedź), drugi – wraca domyślne.
**Nie przechodzi, gdy:** nic nie jest wybrane bez klikania; dopisek zostaje po kliknięciu; blok przy dniu „ciężej” pokazuje „jak zwykle”.

#### 1.53.0-DJ.2 „Zamknij dzień” liczy nieruszone jako „jak zwykle”; „Cofnij” zamknięcia
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/fs/close-undo.test.ts`, `tests/unit/engine/felt-default.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** zamknij dzień bez odpowiedzi na „Jak minął dzień?”; otwórz kartę ponownie; potem „Cofnij” zamknięcia.
**Oczekiwany efekt:** po zamknięciu karta dalej pokazuje „jak zwykle · domyślnie”; po „Cofnij” dzień otwarty, nic nie liczy się jako odpowiedź, dopóki nie zamkniesz. Dni zamknięte przed 1.53 – bez zmian (bez wybranej odpowiedzi).
**Nie przechodzi, gdy:** zamknięcie pyta o brak odpowiedzi; stary dzień nagle ma wybrane „jak zwykle”.

#### 1.53.0-DJ.3 „Wszystkie domyślnie” i „Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/ritual-feel.test.ts`, `tests/web/ritual-card-words.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** oceń 2–3 bloki na liście, kliknij „Wszystkie domyślnie”, potem „Cofnij” w dymku (albo Ctrl+Z).
**Oczekiwany efekt:** dymek „N bloki wróciły do domyślnej oceny · Cofnij”, wszystkie wiersze z dopiskiem „domyślnie”; „Cofnij” przywraca Twoje oceny. Bez własnych ocen przycisk nieaktywny; notka listy „N bloków · domyślnie”.
**Nie przechodzi, gdy:** „Cofnij” nie przywraca; podwójny klik daje dwa dymki.

#### 1.53.0-DJ.6 Statystyki i kalibracja: klikiem · domyślnie, waga ½
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/stats-view.test.ts`, `tests/fs/game.test.ts`, `tests/web/side-b-calibration.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** po kilku dniach z 1.53 otwórz Statystyki (odczuwany koszt) i przegląd kalibracji.
**Oczekiwany efekt:** kolumna „Odpowiedzi” np. „5 (klikiem 3 · domyślnie 2)”, nota pod tabelą „domyślne liczone w połowie”; kategoria wiarygodna dopiero od 3 odpowiedzi klikiem; kalibracja z dopiskiem „(N dni tylko domyślnie – liczone w połowie)”.
**Nie przechodzi, gdy:** domyślne liczą się w całości; brak rozróżnienia.

### 1.52.0 – lżejsze zamknięcie dnia (D907–D927)

#### 1.52.0-ZD.1 Rytuał: „Jak minął dzień?” zamiast wierszy kategorii
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/ritual-feel.test.ts`, `tests/web/ritual-card-words.test.ts`, `tests/unit/engine/felt.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** wieczorem otwórz rytuał zamknięcia w „Dziś” (moduł energii włączony). Kliknij „ciężej”, potem jeszcze raz „ciężej”.
**Oczekiwany efekt:** zamiast „Odczuwany koszt” z wierszem na kategorię – jedna linia „Jak minął dzień? lżej · jak zwykle · ciężej”, pod nią „wobec kosztów w ustawieniach · nieobowiązkowo” i notka („„ciężej” trafi do bloków bez własnej oceny · N z M ocenione” albo „N bloków bez oceny”); drugi klik zdejmuje odpowiedź.
**Nie przechodzi, gdy:** wiersze kategorii nadal są; odpowiedź nie zostaje po zamknięciu i otwarciu karty; drugi klik nie zdejmuje.

#### 1.52.0-ZD.2 „Rozwiń bloki ▸” – ocena bloku i hurtem
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/ritual-feel.test.ts`, `tests/web/ritual-keys.test.ts`, E2E `tests/e2e/screens.spec.ts` – Ty: rzut oka.
**Jak sprawdzić:** w rytuale „Rozwiń bloki ▸”. Oceń jeden blok. Zaznacz dwa pola, kliknij „lżej” w pasku „Zaznaczone: 2 →”. Kliknij kategorię, potem „Wszystkie”; Shift+klik w pole – zakres; w liście Ctrl+A. Kliknij „lżej” jeszcze raz przy tych samych zaznaczonych.
**Oczekiwany efekt:** każdy blok i prośba dnia z godzinami, nazwą, kategorią i trzema ocenami; blok oceniony na pasku ma „z paska HH:MM”, blok z dnia sprzed aktualizacji – „kategoria: … (przed 1.52)”; ocena hurtem trafia do wszystkich zaznaczonych, drugi klik ją zdejmuje; Ctrl+A w liście nie zaznacza bloków na osi „Dziś”; „K z M bloków ocenione” się zgadza; „Zwiń ▴” chowa listę.
**Nie przechodzi, gdy:** ocena hurtem zmienia niezaznaczone; Ctrl+A zaznacza oś dnia; brakuje bloku, który biegł.

#### 1.52.0-ZD.3 „Wszystkie zrobione (N)” i „Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/ritual-tasks-all.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** dzień z co najmniej trzema zadaniami „Zadanie zrobione?” w rytuale. Przy jednym „Wraca na listę”, potem „Wszystkie zrobione (2)”; potem „Cofnij” w dymku (albo Ctrl+Z).
**Oczekiwany efekt:** przycisk w linii „Sprawy:” od dwóch pytań; pozostałe zadania zrobione naraz, dymek „2 zadania zrobione · Cofnij”; „Cofnij” przywraca pytania; zadanie „Wraca na listę” nie jest zrobione.
**Nie przechodzi, gdy:** przycisk przy jednym pytaniu; zabiera też wyjątek; „Cofnij” nic nie zmienia.

#### 1.52.0-ZD.4 Klawiatura rytuału
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/ritual-keys.test.ts`, E2E `tests/e2e/screens.spec.ts` – Ty: rzut oka.
**Jak sprawdzić:** kliknij w kartę rytuału. ↑ ↓ – wiersze, Enter na wierszu z ✓, 2, potem Ctrl+Enter (przy wierszach bez wyboru dwa razy). Przytrzymaj „1” na chwilę. Poza kartą naciśnij Ctrl+1 i Ctrl+K.
**Oczekiwany efekt:** pod tytułem podpowiedź „↑ ↓ wiersz · Enter zgadza się · 1 2 3 ocena · Ctrl+Enter zamknij”; obwódka idzie po wierszach, Enter = ✓, 2 = „jak zwykle” na „Jak minął dzień?”, Ctrl+Enter najpierw pyta o wiersze bez wyboru, drugi raz zamyka dzień; przytrzymana cyfra ocenia raz; Ctrl+1 i Ctrl+K działają jak zawsze.
**Nie przechodzi, gdy:** przytrzymany Ctrl+Enter zamyka bez pytania; klawisze działają poza kartą; skróty okna przestają działać.

#### 1.52.0-ZD.6 Panel skończonego bloku: „Jak poszło?” i „z paska”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/web/block-felt.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** w „Dziś” kliknij blok oceniony na pasku, potem inny skończony blok; zmień ocenę, kliknij wybraną jeszcze raz.
**Oczekiwany efekt:** w panelu „Jak poszło? lżej · jak zwykle · ciężej”, przy ocenie z paska „z paska HH:MM”; zmiana widoczna od razu w rytuale; drugi klik zdejmuje ocenę (pasek o ten blok już nie pyta).
**Nie przechodzi, gdy:** wiersz w panelu biegnącego albo niezaczętego bloku; ocena z panelu nie widać w rytuale.

#### 1.52.0-ZD.8 Kalibracja i Statystyki: oceny bloków, stare dni bez zmian
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/unit/engine/felt.test.ts`, `tests/fs/game.test.ts`, `tests/fs/stats.test.ts`, `tests/unit/engine/stats.test.ts` – Ty: rzut oka przy najbliższym przeglądzie kalibracji.
**Jak sprawdzić:** po kilku dniach z ocenami bloków otwórz przegląd kalibracji i „Statystyki” (odczuwany koszt).
**Oczekiwany efekt:** liczniki „lżej · jak zwykle · ciężej” kategorii liczą dni z ocenami bloków (kategoria = ocena jej bloków według minut); dni sprzed 1.52.0 pokazują to samo co przed aktualizacją.
**Nie przechodzi, gdy:** dni sprzed aktualizacji zmieniły liczniki; dzień z samą odpowiedzią „Jak minął dzień?” nie liczy się wcale.

### 1.46.0 – „Pokaż na skali” i podpowiedź z kalibracji (D734, D735)

#### 1.46.0-NS.1 „Pokaż na skali” z okienka kosztu kafelka – „Tylko ten blok” / źródło
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/e2e/on-scale.spec.ts`, `tests/web/on-scale-*.test.ts`, `tests/unit/engine/on-scale.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** w „Dziś” (potem w „Tygodniu” i „Szablonach”) kliknij liczbę kosztu kafelka → „Pokaż na skali”. Przesuń jego głowę i jedno inne wydarzenie. Wybierz „Tylko ten blok”, „Zapisz 2 wydarzenia”, potem „Cofnij”. Drugi raz – wybierz podkategorię.
**Oczekiwany efekt:** okno „Na skali: <nazwa>” – blok na górze w ramce, pod nim inne wydarzenia tej puli z suwakami; po zapisie „Tylko ten blok” zmienia się tylko ten kafelek i drugie wydarzenie, linia „Zapisano koszty 2 wydarzeń · Cofnij”, „Cofnij” wraca oba; przy podkategorii – wszystkie jej bloki bez własnego kosztu. Klik obok okna przy zmianach go nie zamyka, Esc porzuca.
**Nie przechodzi, gdy:** „Tylko ten blok” zmienia inne bloki; zapis podkategorii rusza blok z własnym kosztem; „Cofnij” nie przywraca; okno nie otwiera się z kafelka.

#### 1.46.0-NS.2 „Pokaż na skali” w Ustawieniach, przy rutynie i w oknach edycji
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/e2e/on-scale.spec.ts` (Ustawienia), `tests/web/on-scale-buttons.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** Ustawienia → wiersz podkategorii i wariantu (też „jak podkategoria”) → „Pokaż na skali”; „Rutyny” → koszt rutyny; panel bloku → ✎ podkategorii → „Pokaż na skali”, przesuń jej liczbę i jedno inne wydarzenie, „Zapisz”, potem „Zapisz” formularza.
**Oczekiwany efekt:** przycisk przy każdych czterech polach kosztu; w oknie edycji liczby tego wydarzenia wracają do formularza (zapisze je formularz), inne zapisują się od razu z „Cofnij”; nowy wariant nie pokazuje w oknie innych wariantów swojej podkategorii.
**Nie przechodzi, gdy:** brak przycisku w którymś z tych miejsc; formularz nie dostaje liczb; zapis formularza i okna przykrywają się nawzajem (np. wariant wraca od jutra).

#### 1.47.0-PR.1 „Przesuń resztę dnia o…” przesuwa stałe, chronione i w tle; sesje, wykłady, zajęcia, dojazdy zostają
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/unit/engine/shift-rest.test.ts` (D736–D739), `tests/web/group-menu.test.ts`, `tests/web/group-run.test.ts`, `tests/e2e/group-select.spec.ts` – Ty: rzut oka.
**Jak sprawdzić:** w dniu z blokiem elastycznym, stałym (spotkanie), posiłkiem, blokiem w tle, wykładem albo sesją giełdową i dojazdem: prawy przycisk na wcześniejszym bloku → „Przesuń resztę dnia o…” → „Później o…” 30, potem „Cofnij” i „Wcześniej o…” 15. Drugi raz – gdy blok trwa dłużej niż plan, kliknij „Przesuń resztę o N min” w linii „Nachodzi na…”.
**Oczekiwany efekt:** od zaznaczonego bloku dalej każdy blok elastyczny, stały, chroniony (sen, posiłek, regeneracja) i w tle przesuwa się o dokładnie 30 (15) min, odstępy zostają; sesja, wykład, zajęcia (zjazdu, stacjonarne, zdalne), dojazd i blok zaczęty stoją; dojazd ustawiony „po bloku” przesuwanego bloku jedzie razem z nim (D742); linia „Przesunięto N bloków · Cofnij” liczy tylko przesunięte, „Cofnij” wraca wszystko.
**Nie przechodzi, gdy:** stały, posiłek albo blok w tle zostaje na miejscu; sesja, wykład, zajęcia albo dojazd z własną godziną się przesuwa; zaczęty blok się rusza; „Cofnij” nie przywraca stałego.

### 1.45.0 – konfigurator kosztów (D722–D735)

#### 1.45.0-KK.1 „Konfigurator kosztów” w Ustawieniach i Ctrl K; krok 1 – skala i wzorce
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/e2e/cost-wizard.spec.ts`, `tests/web/cost-wizard-*.test.ts` – Ty: rzut oka na wygląd.
**Jak sprawdzić:** Ustawienia → „Kategorie” → „Konfigurator kosztów” (drugi raz: Ctrl K → „Konfigurator kosztów”). Zmień jedną liczbę skali, wpisz zły układ (np. 6 przed 3), wybierz wzorce dla czterech pul.
**Oczekiwany efekt:** okno na całą stronę „Ustawienia › Konfigurator kosztów · krok 1 z 6 · Wzorce”; po lewej skala 3 · 6 · 10 · 15 · 25 · 40 z polami, pod nią regeneracja z minusem; cztery karty pul w ich kolorach (Głowa, Emocje, Bodźce, Ciało) – lekki, ciężki, regeneruje; obok wyboru słowa liczba ze skali. Zły układ – czerwona ramka, skala zostaje poprzednia. Wygląd jak reszta aplikacji (kolory, czcionki).
**Nie przechodzi, gdy:** przycisku nie ma w „Kategoriach” albo Ctrl K go nie zna; liczba przy wzorcu nie zgadza się ze skalą; zła skala przechodzi dalej; kolory pul inne niż na pasach energii.

#### 1.45.0-KK.2 Lista z suwakami: klik, przeciąganie, strzałki, Delete, filtr, szukaj
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/e2e/cost-wizard.spec.ts`, `cost-wizard-axis`, `cost-wizard-view` – Ty: rzut oka, jak się tym pracuje.
**Jak sprawdzić:** „Dalej: Głowa”. Kliknij w oś wiersza, przeciągnij kropkę, Tab na wiersz i ← → ↑ ↓, Delete. Przełącz „nieustawione” / „ustawione ręcznie”, wpisz kawałek nazwy w „Szukaj wydarzenia”. Zakładki Emocje, Bodźce, Ciało.
**Oczekiwany efekt:** wiersze pogrupowane po kategoriach, warianty „↳” pod podkategorią, przy nazwie typowa długość („· 1 h (domyślnie)”, gdy jej nie ma); liczba i słowo zmieniają się na bieżąco, przy słowach kropka lekko „przyskakuje”; ← → o 1, ↑ ↓ następny wiersz, Delete zdejmuje liczbę; kreski wzorców na każdej osi; licznik zakładki „ustawione/wszystkie” rośnie. Wiersz ustawiony przy filtrze „nieustawione” nie znika spod palców.
**Nie przechodzi, gdy:** klik w oś nic nie ustawia albo ustawia inną liczbę niż pod kursorem; strzałki skaczą o więcej niż 1; wariant nie stoi pod swoją podkategorią; licznik zakładki się nie zmienia.

#### 1.45.0-KK.3 Koszty ustawione ręcznie – „było N”, „Zostaw” / „Ustal od nowa”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `cost-wizard-view`, `tests/unit/engine/cost-wizard.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** wiersz z kosztem, który kiedyś zmieniłeś ręcznie (albo Twoja podkategoria). Raz „Zostaw”, w innym „Ustal od nowa” i przesuń.
**Oczekiwany efekt:** przerywane kółko w obecnym miejscu i przyciski „Zostaw” / „Ustal od nowa”; „Zostaw” – wiersz wyszarzony, liczby zostają; „Ustal od nowa” – start z obecnej liczby, obok „było N”. Wbudowana podkategoria z kosztem startowym nie pyta (w podsumowaniu „było domyślne”).
**Nie przechodzi, gdy:** ręczny koszt nie pyta; „Zostaw” mimo to zmienia liczby po zapisie; „Ustal od nowa” startuje z 0 zamiast z obecnej liczby.

#### 1.45.0-KK.4 Podsumowanie „przed → po”, odznaczanie, drabinka, „Zapisz N wydarzeń · Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/e2e/cost-wizard.spec.ts`, `tests/web/cost-wizard-save.test.ts`, `tests/fs/cost-wizard.test.ts` – Ty: rzut oka.
**Jak sprawdzić:** „Dalej: Podsumowanie”. Odznacz jeden wiersz, włącz „drabinkę”, „Zapisz N wydarzeń”. Sprawdź koszt kafelka takiego wydarzenia od dnia z przełącznika „Zmiana od” (domyślnie jutro). „Cofnij” w linii pod „Kategoriami”.
**Oczekiwany efekt:** tabela 4 pul „przed → po” (zmiana pogrubiona, bez zmiany szara, zwykłe „3 → 3” – wariant przestaje dziedziczyć tę pulę z podkategorii), wiersze „Zostaw” bez pola; odznaczony przekreślony i nie zapisany; drabinka – wydarzenia puli od najlżejszego do najcięższego; po zapisie linia „Zapisano koszty N wydarzeń · Cofnij” i okno się zamyka; ręczna edycja kosztów pokazuje nowe liczby; „Cofnij” wraca do poprzednich (wariant bez własnego kosztu – znów „jak podkategoria”). Przed zapisem nic się nie zmienia.
**Nie przechodzi, gdy:** koszty zmieniają się przed „Zapisz”; odznaczony wiersz się zapisuje; „Cofnij” nie przywraca; zmiana działa od innej daty niż przełącznik.

#### 1.45.0-KK.6 Drugi przebieg: „wzorce jak ostatnio” i znak „ostatnio N” na osi
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
**Automatycznie:** `tests/e2e/cost-wizard.spec.ts` – Ty: rzut oka.
**Jak sprawdzić:** po zapisie z KK.4 zmień ręcznie jeden koszt, uruchom konfigurator jeszcze raz.
**Oczekiwany efekt:** krok 1 – wzorce z poprzedniego razu i „Podpowiedź z poprzedniego przebiegu: wzorce jak ostatnio (D.MM)”; na osi zmienionego ręcznie wiersza mały znak „ostatnio N”, klik w niego ustawia N; nic się nie zmienia samo – ręczna zmiana zostaje, dopóki jej nie ruszysz.
**Nie przechodzi, gdy:** wzorce startują puste; ręczna zmiana zostaje nadpisana bez Twojego ruchu; znak nie ustawia liczby.

### 1.43.0 – regeneracja po bloku (D711, D712) i „Odcinam się” na osi (D710)

#### 1.43.0-BU.1 Progi G/E/B/C i propozycja „Regeneracja po „X” (N min) · Wstaw”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `decompress.spec.ts` (progi w „Plan dnia”, propozycja po spotkaniu), `tests/unit/engine/regen-after.test.ts`, `tests/unit/engine/decompress.test.ts`, `tests/web/regen-after-ui.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** Ustawienia → „Plan dnia”: włącz „Proponuj regenerację po bloku”, obejrzyj cztery pola „Proponuj regenerację po bloku, gdy koszt G / E / B / C ≥”; zaplanuj na jutro blok 90 min z kosztem głowy 12 i drugi z kosztami 8 w każdej puli.
- **Oczekiwany efekt:** domyślnie progi 9; nad osią „Dziś” jutra linia „Regeneracja po „<pierwszy>” (10 min) · Wstaw”, po drugim bloku propozycji nie ma; blok z samym kosztem C ≥ 9 też dostaje propozycję.
- **Nie przechodzi, gdy:** jest jedno pole „koszt od”; regeneracja wstawia się sama; propozycja po bloku poniżej wszystkich progów (z „auto”); liczba minut w linii różni się od długości wstawionego bloku.

#### 1.43.0-BU.2 „Wstaw” – zwykły blok Regeneracji; stare bufory jak bloki Regeneracji
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `decompress.spec.ts` („Wstaw”, „Cofnij”), `tests/unit/engine/regen-after.test.ts`, `tests/unit/engine/decompress.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** kliknij „Wstaw” w linii z BU.1, otwórz wstawiony blok; potem „Cofnij” w linii. Jeśli masz dzień z buforem „Dekompresja” zapisanym przez 1.42 – otwórz go.
- **Oczekiwany efekt:** po bloku staje blok kategorii Regeneracja (kolor i nazwa Regeneracji albo jej sposobu, bez filiżanki), „po bloku” X; kolejny elastyczny przesuwa się za nią bez 5 min przejścia (D713); linia „Wstawiono regenerację po „X” · Cofnij”; „Cofnij” zdejmuje blok i przywraca propozycję. Stary bufor wygląda i edytuje się jak blok Regeneracji swojej długości (da się go przeciągnąć, postawić obok niego blok, zmienić długość).
- **Nie przechodzi, gdy:** wstawiony blok nazywa się „Dekompresja”, ma zieleń morską albo filiżankę; stary bufor znika po wyłączeniu ustawienia; blok położony na starym buforze go usuwa.

#### 1.43.0-BU.3 „Regeneracja po bloku: auto / zawsze / nigdy” – blok, rutyna, podkategoria
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `decompress.spec.ts` („zawsze” w panelu bloku – propozycja po tanim bloku), `tests/web/regen-after-ui.test.ts` (panel, okienko kosztu, okienko nowego bloku), `tests/unit/engine/regen-after.test.ts` (łańcuch z wariantem, „zawsze” i próg długości, wyłącznik) – Ty: rzut oka.
- **Jak sprawdzić:** w panelu taniego bloku przełącz „Regeneracja po bloku” na „zawsze”, w panelu drogiego – na „nigdy”, krótkiego (poniżej progu długości) – na „zawsze”; w Ustawieniach → Kategorie ustaw dla jednej podkategorii „zawsze”, dla wariantu innej – „zawsze” i otwórz nowe bloki; w „Rutynach” ustaw „nigdy” dla rutyny użytej w bloku; w „Tygodniu” kliknij koszt kafelka i zmień przełącznik, potem dodaj blok w okienku nowego bloku z „nigdy”; na koniec wyłącz propozycje w Ustawieniach.
- **Oczekiwany efekt:** po tanim bloku propozycja (5 min), po drogim – brak, po krótkim z „zawsze” – jest; blok podkategorii z „zawsze” pokazuje „zawsze” z dopiskiem „Jak podkategoria.” (wariantu – „Jak wariant.”) i ma propozycję; kolejność: własny wybór → rutyna → wariant → podkategoria; w „Tygodniu” wiersz „Regeneracja po bloku” w okienku kosztu zapisuje wybór bloku, okienko nowego bloku zapisuje swój; po wyłączeniu w Ustawieniach – żadnej propozycji, także przy „zawsze”; blok Regeneracji nie ma przełącznika.
- **Nie przechodzi, gdy:** przełącznik nie zapisuje się; „nigdy” zostawia propozycję; zmiana podkategorii nie działa na bloki bez własnego wyboru.

#### 1.43.0-PA.2 Zaczęty i zaparkowany blok – wiersz w rytuale
- [x] Zastąpione 22.12.2026 – D1040 – zaczęty zaparkowany blok trafia na listę „Zaparkowane”, rytuał pyta „Jutro · Inny dzień · Nie będzie” (dawny wiersz tylko dla parkowań starszej wersji) (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/unit/engine/regen-after.test.ts` (wiersz `parkedBegun`, „Zostaw”) – Ty: rzut oka.
- **Jak sprawdzić:** zacznij blok, po kilku minutach „Zaparkuj”; wieczorem otwórz rytuał.
- **Oczekiwany efekt:** wiersz „<nazwa> zaparkowany w trakcie (HH:MM–HH:MM) – reszta niezrobiona” z „Zostaw”; po kliknięciu wiersz jest odhaczony; przebiegnięty czas zostaje w dniu.
- **Nie przechodzi, gdy:** wiersza nie ma; blok zakończony „Skończyłem” też go dostaje; „Zostaw” zmienia coś w dniu.

#### 1.43.0-OD.2 Blok w tle z wczoraj nie trzyma paska; pytanie w planie porannym
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/bar-yesterday-bg.test.ts` (dzień paska), `tests/unit/engine/behind-before.test.ts`, `tests/web/behind-before.test.ts` (pytanie, „Skończyłem o planowanym końcu”, „Zostaw”) – Ty: rzut oka.
- **Jak sprawdzić:** wieczorem zacznij zwykły blok w tle i go nie kończ; po 04:00 otwórz pasek pulpitu, potem plan poranny „Dziś”; zacznij blok dziś; drugi raz – wieczorem zostaw biegnący blok z przodu, po 04:00 obejrzyj pasek, potem zacznij i skończ coś dziś, obejrzyj pasek i plan poranny.
- **Oczekiwany efekt:** pasek pokazuje dzisiejszy dzień (nie pusty, nie noc), dzisiejszy blok z przodu ma „Pauza” i „Skończyłem”; plan poranny ma kartę „„X” biegnie w tle od wczoraj HH:MM · Skończyłem o planowanym końcu · Zostaw” – „Skończyłem…” kończy blok wczoraj o planowanym końcu („Zakończono o HH:MM · Cofnij”), „Zostaw” chowa kartę i niczego nie kończy; blok z przodu z wczoraj trzyma pasek, dopóki nie zaczniesz czegoś dziś – potem pasek zostaje na dziś (także po końcu dzisiejszego bloku), a plan poranny pyta „„X” biegnie od wczoraj HH:MM · …”.
- **Nie przechodzi, gdy:** pasek pusty albo na wczorajszym dniu, choć dziś coś się zaczęło; blok w tle z wczoraj kończy się sam; karta wraca po „Zostaw”; „Skończyłem…” zapisuje koniec dziś albo o innej godzinie niż planowany koniec.

### 1.42.0 – koszt całego bloku (D695–D697, D702), jedna energia dziś (D688–D691), sztywna oś (D708, D701)

#### 1.42.0-EN.1 Suma kosztów kafelków = spadek na pasie (koszt całego bloku)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/koszt-calosci.test.ts`, `model-energii.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** dzień po aktualizacji (nie dzień aktualizacji) – zaplanuj 3 bloki z kosztami, np. 10·0·5·0, 5·5·0·0, −10·0·0·0; najedź na pas energii po każdym bloku.
- **Oczekiwany efekt:** spadek każdej puli między początkiem a końcem bloku = liczba z kafelka (poza obcięciem do 0 i 100); schodzi równo przez blok; „Przedłuż” nie zmienia sumy; skończenie wcześniej – reszta w chwili końca; luka między blokami nic nie kosztuje.
- **Nie przechodzi, gdy:** spadek ≠ liczba z kafelka; blok 2 h kosztuje 2× tyle co 1 h z tą samą liczbą; luka obniża energię; pojawia się dodatkowe −2 przy przełączeniu kategorii.

#### 1.42.0-EN.2 „Koszt bloku” w pasku i na kafelku w trakcie bloku
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/bar-cost.spec.ts`, `tests/web/bar-cost.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w trakcie bloku „⋯” → „Koszt ▸” w pasku; ustaw głowę na mniej, niż blok już zużył; potem na więcej.
- **Oczekiwany efekt:** napis „Koszt bloku”; mniejsza liczba – pas wraca od razu o różnicę; większa – reszta schodzi równo do końca bloku.
- **Nie przechodzi, gdy:** napis „Koszt od teraz”; zmiana jednej puli zmienia inne; pas skacze o więcej niż różnica.

#### 1.42.0-EN.4 Jedna energia dziś: ostrzeżenie, obwódka, pasek – ten sam próg i zakres
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/energy-one.test.ts`, `energy-two-models.test.ts`, `tests/web/energy-one-view.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** dzień z niezaczętym, minionym blokiem i późniejszym zejściem do rezerwy; porównaj pasy, ostrzeżenie nad osią, obwódkę kafelka i kolor paska pulpitu.
- **Oczekiwany efekt:** wszystkie pokazują to samo zejście (ta sama minuta i pula); pula dokładnie na rezerwie liczy się jako „na rezerwie”; obwódka na bloku najdroższym w tej puli w minucie zejścia (także w tle); legenda „na rezerwie albo niżej”.
- **Nie przechodzi, gdy:** pas pokazuje zejście, a ostrzeżenia nie ma (albo odwrotnie); pasek pulpitu w kolorze rezerwy bez linii; obwódka na tańszym bloku.

#### 1.42.0-SO.1 Przeciąganie zaznaczonych i „Przesuń o…” – tylko wybrane, „Rozsuń”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `group-select.spec.ts`, `tests/unit/engine/rigid-axis.test.ts`, `rigid-review.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** zaznacz 2 bloki, przeciągnij je na godzinę, gdzie stoi trzeci; potem „Przesuń o…” +30; potem „Przenieś na…” jutro.
- **Oczekiwany efekt:** oba ruszone o tyle samo, trzeci stoi, linia „Nakłada się na 1 blok · Rozsuń”; „Rozsuń” odsuwa go z „Cofnij”; blok „po bloku” niezaznaczony zostaje na swojej godzinie.
- **Nie przechodzi, gdy:** cokolwiek niezaznaczonego rusza się samo; bloki skaczą po upuszczeniu; „Rozsuń” działa po „Cofnij” ruchu.

#### 1.42.0-SO.2 Oś nie przestawia bloków; „Nachodzi na…” i blok obok stałego
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/rigid-axis.test.ts`, `tests/web/rigid-lines.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** zacznij blok 15 min po planie; postaw blok elastyczny nachodzący na stały; niech elastyczny biegnie w chwili startu stałego.
- **Oczekiwany efekt:** następne bloki zostają w swoich godzinach, linia „Nachodzi na „X” · Przesuń resztę o N min” (przesuwa dopiero kliknięcie); elastyczny stoi obok stałego; przy starcie stałego elastyczny idzie w tło i biegnie do swojego końca.
- **Nie przechodzi, gdy:** bloki przeskakują za stały albo za spóźniony blok; elastyczny się pauzuje przy starcie stałego.

#### 1.42.0-SO.3 Bufor dekompresji tylko jako propozycja „Wstaw”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `decompress.spec.ts`, `tests/unit/engine/decompress.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** przy włączonych buforach zakończ drogi blok.
- **Oczekiwany efekt:** nic nie wstawia się samo; nad osią „Bufor po „X” · Wstaw”; „Wstaw” wstawia bufor z „Cofnij”.
- **Nie przechodzi, gdy:** bufor pojawia się sam; „Wstaw” nic nie robi albo stawia bufor na stałym bez ostrzeżenia.

### 1.42.0 – „Zaplanuj…” z mini-„Dziś” i „Równolegle z „…”” (D694)

#### 1.42.0-Z.1 „Zaplanuj…”: mini-„Dziś” pod polami, klik w lukę – godzina
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/cases-plan-axis.test.ts`, E2E `cases.spec.ts` („Zaplanuj…” – oś dnia) – Ty: rzut oka.
- **Jak sprawdzić:** „Sprawy” → sprawa → „Zaplanuj…” na dziś z kilkoma blokami; przewiń oś pod polami, kliknij wolne miejsce.
- **Oczekiwany efekt:** pod polami pionowa oś ok. 3 h wokół „od” z nazwami, godzinami i kolorami bloków, lukami i linią „teraz”; przewija się; cień sprawy stoi tam, gdzie stanie, przesuwane bloki widać na nowym miejscu; klik w lukę wpisuje godzinę; nic nie zapisane przed „Postaw na osi”.
- **Nie przechodzi, gdy:** zostaje stary poziomy pasek; klik w lukę (także pod blokiem w tle albo tuż za krótkim blokiem) otwiera menu zamiast wpisać godzinę; coś zapisuje się przed „Postaw na osi”.

#### 1.42.0-Z.2 Klik w blok – „Równolegle z „…”” – sprawa w grupie bloku
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/cases-plan-axis.test.ts`, `tests/web/cases-beside.test.ts`, E2E `cases.spec.ts` („Równolegle” → zapis w grupie) – Ty: rzut oka.
- **Jak sprawdzić:** w „Zaplanuj…” kliknij blok na mini-„Dziś” → „Równolegle z „<nazwa>”” → „Postaw na osi”; drugi raz przy bloku, który już biegnie; trzeci – przy bloku minionym; „Godzina tutaj” na bloku, który już się zaczął.
- **Oczekiwany efekt:** sprawa staje w grupie bloku, z jego startem i własną długością, blok z przodu, nic nie startuje samo; przy biegnącym – sprawa obok od teraz, czeka na „Zacznij”; przy minionym – „Równolegle” nieaktywne; „Godzina tutaj” nie wpisuje godziny z przeszłości.
- **Nie przechodzi, gdy:** sprawa staje po bloku zamiast obok; blok celu przesuwa się; sprawa sama się zaczyna; „Równolegle” działa przy minionym bloku.

#### 1.42.0-Z.3 Grupa spraw obok bloku – limit i reszta po grupie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/cases-beside.test.ts`, `tests/web/cases-plan-axis.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** zaznacz 3 sprawy → „Zaplanuj…” (okienko grupy) → klik w blok → „Równolegle”, przy „Najwięcej bloków naraz” 2.
- **Oczekiwany efekt:** jedna sprawa staje obok bloku (do limitu), pozostałe jedna po drugiej zaraz po grupie; nota „Najwyżej 2 bloki naraz – zmienisz w Ustawieniach”; jedno „Cofnij” zdejmuje wszystkie.
- **Nie przechodzi, gdy:** obok staje więcej bloków niż limit; reszta ląduje gdzie indziej niż zaraz po grupie; brak noty.

### 1.42.0 – „Zakończ o…”, przeciąganie minionych, Ctrl+C / Ctrl+V bloków (D700, D706, D707)

#### 1.42.0-KO.1 „Zakończ o…” – koniec biegnącego bloku o wybranej godzinie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `end-copy.spec.ts` („Zakończ o…” w panelu), `tests/unit/engine/end-at.test.ts`, `tests/web/end-at.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** zacznij blok, popracuj kilkanaście minut; w panelu bloku „Zakończ o…” → wpisz godzinę sprzed kwadransa → „Zakończ”; drugi raz z menu kafelka (prawy przycisk); raz wpisz godzinę sprzed startu.
- **Oczekiwany efekt:** blok z ✓ kończy się o wpisanej godzinie (kafelek do niej), następne bloki stoją na swoich godzinach (luka), pas energii liczy blok do tej godziny; nad osią „Zakończono o HH:MM · Cofnij” – „Cofnij” wraca blok do biegu; godzina spoza zakresu – „Wpisz godzinę od … do …”, nic nie zapisane; na pasku pulpitu nic nowego.
- **Nie przechodzi, gdy:** blok kończy się teraz zamiast o wpisanej godzinie; coś się przesuwa albo zaczyna samo; energia po końcu dalej schodzi za ten blok; „Zakończ o…” jest na pasku pulpitu.

#### 1.42.0-KO.2 Miniony blok przeciągnięty na „teraz” albo później
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `end-copy.spec.ts` (skończony blok w przyszłość + „Cofnij”), `tests/web/move-ahead.test.ts`, `tests/web/move-ahead-week.test.ts`, `tests/web/day-grid.test.ts`, `tests/unit/engine/end-at.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** przeciągnij w „Dziś” (a) skończony blok na za godzinę, (b) blok zaczęty w pauzie na „teraz”, (c) miniony blok stały niezaczęty na później, (d) któryś z nich w przeszłość; po (a) kliknij „Cofnij”; w „Tygodniu” przeciągnij skończony blok z dzisiejszej kolumny na jutro i kliknij „Cofnij” nad kolumnami.
- **Oczekiwany efekt:** (a)–(c) blok przenosi się i stoi niezaczęty, bez ✓; linia „Przeniesiono: <nazwa> · przebieg zdjęty z dnia · Cofnij”; pas energii przed „teraz” wygląda jak bez tego bloku; (d) blok wraca na miejsce; „Cofnij” – blok znów skończony na starym miejscu, energia jak przed; w „Tygodniu” blok staje jutro niezaczęty, linia „Przeniesiono: <nazwa> na <dzień> · przebieg zdjęty z dnia · Cofnij”, „Cofnij” – blok wraca do dziś z przebiegiem.
- **Nie przechodzi, gdy:** minionego bloku nie da się chwycić; przeniesiony dalej ma ✓ albo liczy się do energii w starym miejscu; „Cofnij” nie przywraca przebiegu; biegnący blok albo zapauzowany przed końcem z planu da się przeciągnąć; kopia z Ctrl minionego bloku staje przed „teraz”.

#### 1.42.0-KO.3 Ctrl+C / Ctrl+V bloków na inny dzień
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `end-copy.spec.ts` (Ctrl+C dwóch bloków, Ctrl+V na jutro), `tests/web/block-paste.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” Ctrl+klik dwóch bloków (jeden z krokami odhaczonymi) → Ctrl+C → „→” (jutro) → Ctrl+V; w „Tygodniu” zaznacz bloki dwóch dni → Ctrl+C → najedź kursorem na inny dzień → Ctrl+V; skopiuj link w przeglądarce i wklej Ctrl+V przy otwartym bloku.
- **Oczekiwany efekt:** dymek „Skopiowano do schowka: 2 bloki”; kopie stoją w tych samych godzinach, z nazwą, kategorią, kosztem, notatką, krokami nieodhaczonymi, bez ✓; nic innego się nie przesuwa (przy nakładaniu ostrzeżenie w linii); linia „Wklejono 2 bloki · Cofnij” – „Cofnij” je zdejmuje; link po skopiowaniu w przeglądarce trafia do załączników, nie wkleja bloków.
- **Nie przechodzi, gdy:** wklejone przesuwają inne bloki; kopia jest blokiem serii albo ma przebieg; Ctrl+V w „Tygodniu” wkleja na inny dzień niż pod kursorem; Ctrl+C w polu tekstu kopiuje bloki; w „Tygodniu” Ctrl+przeciągnięcie bloku z dnia minionego na jutro nie robi kopii (albo bez Ctrl go przenosi).

### 1.39.0 – „Skończyłem: <nazwa>” i „Zaparkuj” biegnącego (A), regeneracja i prośby (B), sztywne „Przesuń resztę dnia” (C) (D666–D685)

#### 1.39.0-A.1 Pasek: „Skończyłem: <nazwa>” przed i po planowanym końcu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/finished-now.test.ts`, `tests/fs/widget.test.ts`, `tests/web/bar-row.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** zacznij blok elastyczny (np. praca 30 min); po kilku minutach kliknij w pasku „Skończyłem: <nazwa>”. Drugi raz: poczekaj na koniec planu i kliknij po nim.
- **Oczekiwany efekt:** blok kończy się jako zrobiony, następny się nie zaczyna, pasek pokazuje „Skończono: <nazwa> · Cofnij”, zwolniony czas jest luką; „Cofnij” przywraca biegnący blok.
- **Nie przechodzi, gdy:** zaczyna się następny blok; blok liczy się jako niezrobiony; brak „Cofnij”; przycisk bez nazwy albo tylko przy sesji.

#### 1.39.0-A.3 Linia „<nazwa> trwa dłużej niż plan” po 15 min
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/finished-now.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** blok z przodu bez „Dalej?” (np. poza komputerem albo sesja) – zostaw go 15 min po planowanym końcu.
- **Oczekiwany efekt:** cicha linia „<nazwa> trwa dłużej niż plan” bez kropki i dźwięku, bez własnego przycisku; kończysz „Skończyłem” w wierszu. Gdy pasek pyta „Dalej?”, tej linii nie ma.
- **Nie przechodzi, gdy:** linia przed 15 min; kropka albo dźwięk; linia obok „Dalej?”; linia w nocy.

#### 1.39.0-A.4 Panel bloku i menu kafelka: „Skończyłem” (także blok w tle, „⋯” paska)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/block-now.test.ts`, `tests/web/group-menu.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” otwórz panel trwającego bloku; prawy przycisk na jego kafelku; potem to samo dla bloku biegnącego w tle; w pasku „⋯” przy bloku w tle.
- **Oczekiwany efekt:** panel – „Skończyłem: <nazwa>”; menu – na górze „Skończyłem: <nazwa>”; w „⋯” zamiast „Zakończ teraz” – „Skończyłem: <nazwa>” (długa nazwa ucięta); po kliknięciu pasek „Skończono: <nazwa> · Cofnij”.
- **Nie przechodzi, gdy:** pozycja przy bloku, który nie biegnie; kończy się inny blok niż wskazany; „Zakończ teraz” dalej w „⋯”; przycisk szerszy niż pasek.

#### 1.39.0-A.5 „Zaparkuj” biegnącego bloku jednym kliknięciem; stały i sesja – odmowa
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/finished-now.test.ts`, `tests/fs/widget.test.ts`, `tests/fs/group-edit.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** biegnący blok elastyczny → panel bloku „Zaparkuj” (albo menu kafelka); potem to samo przy bloku stałym albo sesji.
- **Oczekiwany efekt:** blok staje od razu (bez „Pauza”), przebiegnięty czas zostaje, reszta niezrobiona trafia do rytuału, pasek „Zaparkowano: <nazwa> · Cofnij”; przy stałym i sesji – „blok stały się nie parkuje – „Skończyłem” go kończy”.
- **Nie przechodzi, gdy:** wymaga najpierw „Pauza”; blok liczy się jako zrobiony; stały daje się zaparkować; brak „Cofnij”.

#### 1.39.0-A.6 „Odbył się wg planu” w panelu i menu (także kilka, bez modułu energii)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/happened-planned.test.ts`, `tests/web/block-now.test.ts`, `tests/web/confirm-past.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** dziś blok, którego godzina minęła, a nie zacząłeś go → panel bloku „Odbył się wg planu”; zaznacz dwa takie → prawy przycisk → „Odbył się wg planu”; „Cofnij”. Osobno: z wyłączonym modułem energii.
- **Oczekiwany efekt:** bloki zapisane jak „odbył się” w rytuale, dymek „Potwierdzono wg planu: N bloków · Cofnij”; „Cofnij” przywraca je do niezaczętych; po potwierdzeniu „Odwołaj” i „Zaparkuj” odmawiają. Blok zaparkowany albo odwołany nie ma tej pozycji.
- **Nie przechodzi, gdy:** pozycja przy bloku przyszłym albo zaczętym; brak przy wyłączonym module energii; krzywa energii skacze po kliknięciu; „Cofnij” nie działa.

#### 1.39.0-B.2 Kafelek i panel bloku prośby: „Prośba: <osoba> – <notatka>”, lista próśb
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/block-name.test.ts`, `tests/web/request-block.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** przyjmij prośbę z notatką do bloku; spójrz na kafelek i otwórz panel bloku. Osobno blok z dwiema prośbami.
- **Oczekiwany efekt:** kafelek „Prośba: <osoba> – <notatka>” ucięty do szerokości; dwie prośby – „Prośby: <osoby>”; panel – lista: osoba, pełna notatka, szacunek (albo „bez szacunku”).
- **Nie przechodzi, gdy:** kafelek bez notatki; tekst wychodzi poza kafelek; panel bez listy albo z obciętą notatką.

#### 1.39.0-C.1 „Przesuń resztę dnia o…” później – każdy blok dokładnie +X
- [x] Zastąpione 22.12.2026 – D736–D737 i D742 (1.47.0): reszta dnia przesuwa sztywno także bloki stałe i chronione; ostatnie zdanie (oś za stałym, D683) – D708 (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/unit/engine/shift-rest.test.ts`, `tests/web/group-run.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** jutro (w „Tygodniu” albo „3 dniach”) kilka bloków elastycznych z przerwami, blok „po bloku” i blok stały w środku → prawy przycisk na pierwszym → „Przesuń resztę dnia o…” → „Później o…” 45 min.
- **Oczekiwany efekt:** każdy elastyczny dokładnie +45 min, przerwy te same, blok „po bloku” ma własną godzinę, stały bez zmian; nakładanie na stały albo chroniony dozwolone, linia „Przesunięto N bloków · 1 blok nakłada się na stały (HH:MM)”. W „Dziś” oś pokazuje blok nachodzący na stały na razie za nim (D683).
- **Nie przechodzi, gdy:** bloki przesunięte inaczej niż o 45 min; stały przesunięty; brak ostrzeżenia przy nakładaniu; ostrzeżenie bez nakładania.

#### 1.39.0-C.2 „Przesuń resztę dnia o…” wcześniej – sztywno do „teraz”
- [x] Zastąpione 22.12.2026 – D736–D737 (1.47.0): stały przesuwa się razem z resztą dnia (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/unit/engine/shift-rest.test.ts` – Ty: rzut oka.
- **Jak sprawdzić:** to samo, „Wcześniej o…” 45 min; dziś – tak, żeby pierwszy blok wypadł przed „teraz”.
- **Oczekiwany efekt:** każdy elastyczny dokładnie −45 min; blok, który wypadłby przed „teraz” (w inny dzień przed 04:00), staje na granicy, kolejne tuż za nim; ostrzeżenie tylko o stałym i chronionym; „Cofnij” przywraca plan.
- **Nie przechodzi, gdy:** blok przed „teraz”; stały przesunięty; ostrzeżenie o bloku zaczętym albo poprzednim; „Cofnij” nie przywraca.

### 1.38.2 – znak „zmieniony”, koszty i długości na stałe (A1), „Potwierdź minione” (B1), ikonka „nie liczy się” (B2), miejsca, krótkie daty (C), oś pod „Zaplanuj…” (D) (D655–D663)

#### 1.38.2-A.1 Znak „*” na kafelku z kosztem innym niż źródło
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w „Dziś” zmień koszt bloku w okienku kosztu („+”); potem to samo w „Tygodniu” i „3 dniach”; najedź na znak. Osobno: blok z szablonu – zmień jego długość w panelu.
- **Oczekiwany efekt:** przed liczbami kosztu „*” w kolorze lampki; podpowiedź „Zmieniony – koszt inny niż w podkategorii „X” (…)” (albo w szablonie / rutynie / wariancie); po zmianie długości bloku z szablonu – „Zmieniony – długość inna niż w szablonie „X” (…)”. „Jak podkategoria” zdejmuje znak. Godziny w wierszu kafelka nie wchodzą pod napis kosztu.
- **Nie przechodzi, gdy:** znak na bloku bez zmiany; znak na bloku skończonym, z dnia minionego, wystąpieniu serii; brak znaku po zmianie; znak nieczytelny przy przyciemnionym oknie.

#### 1.38.2-A.2 „Przywróć z szablonu” w okienku kosztu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** blok z szablonu, który ma w szablonie własny koszt – okienko kosztu → „+” → „Przywróć z szablonu „X” (…)”; potem „Cofnij” w dymku (albo Ctrl+Z).
- **Oczekiwany efekt:** koszt kafelka wraca do kosztu szablonu, znak „*” znika, dymek „Przywrócono koszt z szablonu „X” · Cofnij”; „Cofnij” przywraca koszt sprzed kliknięcia. Blok bez szablonu (podkategoria, wariant, rutyna) nie ma tego przycisku – wraca „Jak podkategoria / wariant / rutyna”.
- **Nie przechodzi, gdy:** przycisk przy bloku spoza szablonu; koszt inny niż w szablonie po kliknięciu; „Cofnij” nic nie zmienia.

#### 1.38.2-A.3 „Przywróć długość z szablonu” w panelu bloku
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** blok z szablonu w „Dziś”, panel → zmień „Długość” → „Przywróć długość z szablonu „X” (…)”; potem „Cofnij”.
- **Oczekiwany efekt:** długość wraca do szablonu, przycisk znika, dymek „Przywrócono długość z szablonu „X” · Cofnij”; „Cofnij” przywraca długość sprzed.
- **Nie przechodzi, gdy:** przycisk po skróceniu wariantem dnia albo bez zmiany długości; inna długość po kliknięciu.

#### 1.38.2-A.4 „Zapisz koszty na stałe w źródłach” dla zaznaczonych bloków
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** zmień koszty kilku bloków (np. dwóch z szablonu i jednego własnego), Ctrl+klik je i jeszcze jeden bez zmiany → prawy przycisk → „Zapisz koszty na stałe w źródłach” (zaraz pod „Koszt…”); tak samo w „Tygodniu”.
- **Oczekiwany efekt:** linia nad osią „Zapisano 3 koszty: 2 w szablonie „X”, 1 w podkategorii „Y” · pominięto 1: bez zmiany · Cofnij”; znaki „*” znikają; jutro w „Tygodniu” bloki z szablonu z nowym kosztem, w Ustawieniach → Kategorie nowy koszt od dziś; wczoraj bez zmian. Gdy żaden zaznaczony blok nie ma zmienionego kosztu – pozycja wyłączona, podpowiedź mówi dlaczego.
- **Nie przechodzi, gdy:** zapis kosztu bloku bez zmiany; zmiana dni minionych; brak linii.

#### 1.38.2-A.5 „Cofnij” zapisu kosztów w źródłach
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Cofnij” w linii po 1.38.2-A.4 (albo Ctrl+Z); osobno: przed „Cofnij” zmień koszt jednej z rutyn w „Rutynach”.
- **Oczekiwany efekt:** szablon, rutyna, wariant i podkategoria wracają do kosztów sprzed; znaki „*” wracają. Rutyna zmieniona w międzyczasie zostaje, dymek „Cofnięto · 1 koszt zmieniony w międzyczasie – został”.
- **Nie przechodzi, gdy:** coś zostaje zapisane; „Cofnij” nadpisuje zmianę zrobioną w międzyczasie.

#### 1.38.2-A.6 Dwa bloki jednego źródła z różnymi kosztami
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** dwa bloki tej samej podkategorii (bez szablonu) z różnymi własnymi kosztami → zaznacz oba → prawy przycisk; potem dołóż do zaznaczenia blok innej podkategorii ze zmienionym kosztem i wybierz „Zapisz koszty na stałe w źródłach”.
- **Oczekiwany efekt:** przy samych dwóch blokach pozycja „Zapisz koszty na stałe w źródłach” jest wyłączona, podpowiedź „Bloki jednego źródła mają różne koszty – zapisz je pojedynczo w okienku kosztu”. Z trzecim blokiem zapisuje się tylko jego koszt, linia „Zapisano 1 koszt: 1 w podkategorii „…” · pominięto 2: różne koszty · Cofnij”. Dymek „Bez zmian · …” pojawia się tylko wtedy, gdy widok był nieaktualny (koszty zmieniły się między otwarciem menu a zapisem).
- **Nie przechodzi, gdy:** podkategoria dwóch bloków dostaje któryś z ich kosztów; pozycja czynna przy samych dwóch blokach.

#### 1.38.2-A.7 „Długość domyślna” podkategorii i nowy blok
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ustawienia → Kategorie → w wierszu „Analiza” pole długości (obok kosztów) 90; „Dziś” → Ctrl+N, w panelu podkategoria „Analiza”. Osobno: okienko nowego bloku w „Tygodniu” (klik w pustą kolumnę) – zmień podkategorię na „Analiza”.
- **Oczekiwany efekt:** przy polu „od dziś”; nowy blok ma najpierw 1 h, po wyborze „Analiza” – 1 h 30 min; w okienku „Tygodnia” długość zmienia się na 1 h 30 min. Wyczyszczone pole – znów bez długości domyślnej.
- **Nie przechodzi, gdy:** długość nie zmienia się po wyborze; zmiana dopiero od jutra; pole przyjmuje 2 min.

#### 1.38.2-A.8 Zmiana podkategorii bloku z długością domyślną
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Twój blok w „Dziś” z długością 1 h zmień na „Analiza” (90); potem blok, któremu sam ustawiłeś 45 min, zmień na „Analiza”; osobno blok z szablonu dnia. Osobno: przeciągnij na osi „Dziś” zakres 1 h, wpisz nazwę + Enter, zmień na „Analiza”.
- **Oczekiwany efekt:** pierwszy dostaje 1 h 30 min; blok z 45 min, blok z szablonu dnia i blok z przeciągniętego zakresu (także po zapisie nazwy) zostają przy swojej długości. Zmiana grupowa (prawy przycisk → „Podkategoria”) długości nie zmienia.
- **Nie przechodzi, gdy:** zmienia się długość ustawiona ręcznie albo blok z szablonu dnia.

#### 1.38.2-A.9 „Zapisz długość na stałe w podkategorii / wariancie”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Twój blok bez szablonu, panel → zmień „Długość” na 45 → pod nią „Zapisz długość na stałe w podkategorii „X””; osobno blok z wariantem → „… w wariancie „X””; potem „Cofnij”.
- **Oczekiwany efekt:** dymek „Zapisano długość 45 min na stałe w podkategorii „X” od dziś · Cofnij”, przycisk znika; w Ustawieniach → Kategorie pole ma 45 min; nowy blok tej podkategorii ma 45 min; „Cofnij” przywraca poprzednią długość domyślną (albo jej brak).
- **Nie przechodzi, gdy:** przycisk przy serii, sesji, wykładzie albo po wariancie dnia; zmiana od jutra; brak „Cofnij”.

#### 1.38.2-A.10 „Zapisz długość na stałe w rutynie” – kroki proporcjonalnie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** blok rodzaju „rutyna” z rutyną 10 + 20 min, panel → „Długość” 45 → „Zapisz długość na stałe w rutynie „X””; potem „Cofnij”; osobno długość 1 min przy rutynie z 2 krokami.
- **Oczekiwany efekt:** w „Rutynach” kroki 15 + 30 min (pełne minuty, suma 45); „Cofnij” – 10 + 20; przy 1 min dymek „Nie zapisano: rutyna ma 2 kroki – najkrócej 2 min.”, kroki bez zmian.
- **Nie przechodzi, gdy:** suma kroków inna niż długość; zmieniona kolejność albo nazwy kroków; zapis przy za krótkiej długości.

#### 1.38.2-B.1 „Dziś”: „Potwierdź minione wg planu (N)” nad osią
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Dziś” z minionymi, niezaczętymi blokami planu (zakładane, przerywana ramka); kliknij „Potwierdź minione wg planu (N)” nad osią (obok „?” legendy).
- **Oczekiwany efekt:** nad osią, obok „?”, przycisk „Potwierdź minione wg planu (N)” i „▸”; w kolumnie godzin przy „teraz” nic, godziny widoczne; przycisk zapisuje wszystkie, ramki znikają, kafelki przygaszone (odbyły się), dymek „Potwierdzono wg planu: N bloków · Cofnij”.
- **Nie przechodzi, gdy:** przycisk na osi godzin; przycisk jest bez zakładanych bloków; brak przycisku przy zakładanych; kafelki dalej zakładane; brak „Cofnij”.

#### 1.38.2-B.2 „▸”: odznacz jeden i potwierdź
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „▸” → odznacz jeden blok → przycisk.
- **Oczekiwany efekt:** napis „(N−1 z N)”; odznaczony zostaje zakładany, reszta odbyta.
- **Nie przechodzi, gdy:** liczba w napisie się nie zmienia; odznaczony blok zapisany mimo odznaczenia.

#### 1.38.2-B.3 „Cofnij” potwierdzenia wg planu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Cofnij” w dymku (albo Ctrl+Z) po „✓”.
- **Oczekiwany efekt:** wszystkie bloki wracają do zakładanych.
- **Nie przechodzi, gdy:** część bloków zostaje odbyta.

#### 1.38.2-B.4 Blok „Nie licz do energii” wśród potwierdzanych
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** miniony niezaczęty blok z „Nie licz do energii” obok innych → „✓”.
- **Oczekiwany efekt:** blok odbył się (rytuał o niego nie pyta), pasy bez jego kosztu, na kafelku ikonka „nie liczy się”.
- **Nie przechodzi, gdy:** pasy liczą jego koszt.

#### 1.38.2-B.5 Rytuał wieczorem po „✓”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** po „✓” w ciągu dnia otwórz wieczorem rytuał.
- **Oczekiwany efekt:** potwierdzone bloki nie są „pominięte”.
- **Nie przechodzi, gdy:** rytuał pyta o potwierdzone bloki.

#### 1.38.2-B.6 Krzywa energii przed kliknięciem i po nim
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Dziś” z dwoma niezaczętymi blokami planu z przerwą ≥ 30 min (np. 07:00–07:30 i 08:30–09:30); obejrzyj pasy energii, kliknij „Potwierdź minione wg planu (N)”.
- **Oczekiwany efekt:** do „teraz” pasy wyglądają tak samo przed i po (zmienia się przerywana ramka bloków); za „teraz” krzywa idzie za kafelkami – gdy po kliknięciu kafelki się przesuną, krzywa przesuwa się z nimi.
- **Nie przechodzi, gdy:** pasy przed „teraz” skaczą po kliknięciu; krzywa za „teraz” nie zgadza się z kafelkami.

#### 1.38.2-B2.1 Ikonka „nie liczy się do energii” po przełączniku
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Dziś” → kafelek niezaczętego bloku → okienko kosztu → „Nie licz do energii”; potem „Cofnij”.
- **Oczekiwany efekt:** przed liczbami kosztu mała przekreślona błyskawica, podpowiedź „Nie liczy się do energii”; „Cofnij” – znika.
- **Nie przechodzi, gdy:** brak ikonki; ikonka zasłania godziny albo znak „*”.

#### 1.38.2-B2.2 Podkategoria „nie licz, gdy niezaczęta w tle” – ikonka w „Tygodniu” i „3 dniach”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** podkategoria z „Nie licz do energii, gdy niezaczęta w tle” → blok w tle tej podkategorii w „Tygodniu” i „3 dniach”; „Zacznij”.
- **Oczekiwany efekt:** ta sama ikonka na kafelku w obu widokach; po „Zacznij” ikonka znika (zaczęty liczy się).
- **Nie przechodzi, gdy:** ikonka przy zaczętym bloku albo brak w którymś widoku.

#### 1.38.2-C.1 Sprawy → „Zaplanuj…” przy dniu z lukami
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Sprawy → „Zaplanuj…” sprawy; najedź na przycisk i kliknij jeden.
- **Oczekiwany efekt:** pod polami do 3 przycisków („dziś HH:MM”, „jutro HH:MM”, „cz HH:MM”), podpowiedź z pełną datą i „najniższa energia X → Y”; klik ustawia dzień i godzinę; zapis dopiero „Postaw na osi”.
- **Nie przechodzi, gdy:** miejsce, w którym sprawa się nie mieści albo które już minęło; zapis po samym kliknięciu.

#### 1.38.2-C.2 Zaznaczone 2–3 sprawy → „Zaplanuj…” („Od której?”)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ctrl+klik 2–3 spraw → „Zaplanuj…”.
- **Oczekiwany efekt:** tylko miejsca, w których mieści się cała grupa; „Zaplanuj” stawia je jedna za drugą od wybranej godziny.
- **Nie przechodzi, gdy:** grupa nachodzi na inny blok bez rozsuwania.

#### 1.38.2-C.3 Okienko „Zaplanuj…” otwarte przez kilka minut
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** zostaw okienko otwarte, aż minie godzina z przycisku „dziś HH:MM”.
- **Oczekiwany efekt:** przycisk znika, gdy ta godzina mija, pojawia się następne miejsce.
- **Nie przechodzi, gdy:** klik wpisuje godzinę miniętą.

#### 1.38.2-C.4 Tydzień bez wolnego miejsca
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Zaplanuj…” sprawy, gdy 7 najbliższych dni jest zajętych.
- **Oczekiwany efekt:** szary napis „Brak wolnych miejsc w 7 dniach”.
- **Nie przechodzi, gdy:** brak napisu albo przyciski w zajętych miejscach.

#### 1.38.2-C.5 Skrócone daty w polu daty
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w polu daty (np. „Terminy” sprawy, „Przenieś na…”) wpisz „2111”, „311”, „211126”, „jutro”, „pt”, „+3”, „-3”, „131”, „3102”, „abc”.
- **Oczekiwany efekt:** 21.11 (najbliższy), 3.11, 21.11.2026, jutro, najbliższy piątek od jutra, za 3 dni, 3 dni temu; „131” i „3102” – „Nie ma takiego dnia.”, „abc” – komunikat z przykładami.
- **Nie przechodzi, gdy:** inna data niż oczekiwana.

#### 1.38.2-C.6 Okno dni („Skopiuj ten dzień do…”)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** wpisz „2511” w „Od” i „2711” w „Do”, kliknij „Skopiuj”.
- **Oczekiwany efekt:** przy pisaniu bez skoków miesiąca i zaznaczenia; po opuszczeniu pola 25.11.2026 i 27.11.2026, kopia na 3 dni jednym kliknięciem.
- **Nie przechodzi, gdy:** skok do innego roku przy pisaniu 8 cyfr; zgubiony klik.

#### 1.38.2-C.7 „pt” w polu „Od”: wydarzenie całodniowe i eksport CSV
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** wydarzenie całodniowe, „Od” = „pt”; potem Ustawienia → Dane → Eksport CSV, „Od” = „pt”.
- **Oczekiwany efekt:** w wydarzeniu najbliższy piątek od jutra; w eksporcie CSV ostatni piątek przed dziś.
- **Nie przechodzi, gdy:** kierunek odwrotny.

#### 1.38.2-C.8 Szybki zapis „Do skrzynki”: „kup 2111 śrub”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** wpisz w „Do skrzynki” „kup 2111 śrub” i zatwierdź.
- **Oczekiwany efekt:** tytuł „kup 2111 śrub”, bez daty.
- **Nie przechodzi, gdy:** data 21.11.

#### 1.38.2-D.1 Sprawy → „Zaplanuj…” (dziś): oś pod przyciskami
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Sprawy → zadanie → „Zaplanuj…” (dziś).
- **Oczekiwany efekt:** pod przyciskami pasek z blokami dnia, morskie wolne miejsca tylko od teraz, przyciemniona przeszłość z linią „teraz”, cień w godzinie z pola „od”, podpis „Stanie HH:MM–HH:MM”.
- **Nie przechodzi, gdy:** brak osi; luki w minionej części; cień w innej godzinie niż pole; okienko poza ekranem.

#### 1.38.2-D.2 Klik w środek luki na osi
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w okienku „Zaplanuj…” kliknij środek wolnej luki.
- **Oczekiwany efekt:** „od” = kliknięty punkt (co 5 min), cień tam; nic nie zapisane przed „Postaw na osi”.
- **Nie przechodzi, gdy:** zapis od razu; klik w blok (także przesunięty) albo w minione miejsce zmienia godzinę.

#### 1.38.2-D.3 Jutro, godzina na blok elastyczny
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Zaplanuj…” na jutro z godziną w miejscu bloku elastycznego → „Postaw na osi” → „Dziś” jutra i „Tydzień”.
- **Oczekiwany efekt:** kolejne bloki na nowych miejscach, stare przerywane, „przesunie N bloków”; po zapisie stoją dokładnie tam, pasek „Przesunięto N”.
- **Nie przechodzi, gdy:** po zapisie inne miejsca albo inna liczba niż na podglądzie.

#### 1.38.2-D.4 Godzina na blok stały albo sesję
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Zaplanuj…” z godziną nachodzącą na blok stały albo sesję.
- **Oczekiwany efekt:** różowy cień z „nachodzi na „…””, „Postaw na osi” działa.
- **Nie przechodzi, gdy:** przycisk zablokowany albo brak ostrzeżenia.

#### 1.38.2-D.5 Przycisk miejsca („jutro 09:00”) przesuwa oś
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w „Zaplanuj…” kliknij przycisk „jutro 09:00”.
- **Oczekiwany efekt:** oś przechodzi na ten dzień, cień na tę godzinę, miejsca z przycisków zaznaczone kreską.
- **Nie przechodzi, gdy:** oś zostaje na poprzednim dniu.

#### 1.38.2-D.6 Ctrl+klik 3 spraw → „Zaplanuj…” (także z panelu „Sprawy” przy „Dziś”)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** zaznacz 3 sprawy Ctrl+klik → „Zaplanuj…”; to samo z panelu „Sprawy” przy „Dziś”; okno 1366×768.
- **Oczekiwany efekt:** trzy cienie jeden za drugim, „Staną …”, okienko mieści się na ekranie.
- **Nie przechodzi, gdy:** jeden cień; okienko poza ekranem.

#### 1.38.2-D.7 Sprawa zaplanowana jutro 09:00 → „Zaplanuj…” na jutro
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** sprawa z blokiem jutro 09:00 → „Zaplanuj…” na jutro; „Zaplanuj” w panelu przy „Dziś”.
- **Oczekiwany efekt:** stary blok przerywany („zejdzie”), propozycja godziny może wypaść w jego miejscu; panel proponuje to samo miejsce co formularz.
- **Nie przechodzi, gdy:** propozycja omija zwalniane miejsce.

#### 1.38.2-D.8 Zaczęty blok „po:” starym blokiem sprawy zostaje
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Dziś”: sprawa z blokiem 9:00, drugi blok „po:” nim – zacznij go; Sprawy → „Zaplanuj…” tej sprawy na 15:00 → „Postaw na osi” → „Cofnij”.
- **Oczekiwany efekt:** na osi zaczęty blok nie jest przerywany; po zapisie stoi dalej w „Dziś”, biegnie z timerem, w panelu własna godzina zamiast „po:”; „Cofnij” przywraca stary blok i „po:”.
- **Nie przechodzi, gdy:** zaczęty blok znika z osi albo z planu; timer traci blok; dwa bloki sprawy na 9:00; „Cofnij” bez „po:”.

### 1.38.1 – „Zapisz na stałe w <źródło>” (A1, D640, D649) i energia z minionych bloków i bloków w tle (B1, D641–D648, D650–D654)

#### 1.38.1-A.1 „Dziś”: „Zapisz na stałe w szablonie” przy niezaczętym bloku szablonu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** okienko kosztu bloku z szablonu → „+” → „Zapisz na stałe w szablonie „X””.
- **Oczekiwany efekt:** dymek „Zapisano koszt na stałe w szablonie „X” od dziś · Cofnij”, przycisk wyłączony; jutro w „Tygodniu” nowy koszt, wczoraj bez zmian; w „Szablonach” bez nowej wersji.
- **Nie przechodzi, gdy:** przycisk szablonu przy bloku własnym, serii albo sesji; zmiana dnia minionego; nowa wersja szablonu.

#### 1.38.1-A.2 „Cofnij” po „Zapisz na stałe w szablonie”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Cofnij” w dymku albo Ctrl+Z.
- **Oczekiwany efekt:** jutro wraca dawny koszt.
- **Nie przechodzi, gdy:** brak powrotu.

#### 1.38.1-A.3 „Tydzień”: „Zapisz na stałe w szablonie” za 3 dni
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** blok szablonu za 3 dni w „Tygodniu” → zmiana kosztu → „Zapisz na stałe w szablonie”.
- **Oczekiwany efekt:** dymek „od DD.MM”, dni wcześniejsze bez zmian; w „Szablonach” notka „Koszt bloku – do DD.MM: …; od DD.MM: …”. Zmiana kosztu w „Szablonach” (okienko albo grupa „Koszt…”, też na tę samą liczbę) usuwa notkę.
- **Nie przechodzi, gdy:** zmiana dni przed tym dniem; notka zostaje.

#### 1.38.1-A.4 Drugie „Zapisz na stałe w szablonie” następnego dnia
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** następnego dnia „Zapisz na stałe w szablonie” z inną liczbą.
- **Oczekiwany efekt:** dni od pierwszego kliknięcia do wczoraj z kosztem pierwszego, od dziś – nowy.
- **Nie przechodzi, gdy:** zmiana tych dni.

#### 1.38.1-A.5 „Jak podkategoria”, potem „Zapisz na stałe w szablonie”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w okienku kosztu „Jak podkategoria”, potem „Zapisz na stałe w szablonie”.
- **Oczekiwany efekt:** blok w szablonie bez własnego kosztu.
- **Nie przechodzi, gdy:** dawny koszt zostaje.

#### 1.38.1-A.6 „Przelicz koszty ×2” na szablonie z progiem
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Przelicz koszty ×2” na szablonie z progiem kosztu; potem „Cofnij” przeliczenia; osobno „Zapisz na stałe w szablonie” po przeliczeniu i „Cofnij”.
- **Oczekiwany efekt:** oba koszty przeliczone; „Cofnij” przeliczenia wraca do obu. Po kliknięciu „Zapisz na stałe w szablonie” po przeliczeniu „Cofnij” zostawia ten blok (komunikat o pominiętych).
- **Nie przechodzi, gdy:** próg znika; „Cofnij” nadpisuje kliknięcie.

#### 1.38.1-A.7 Zawijanie przycisków okienka kosztu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** podkategoria z kosztem −100 i długa nazwa szablonu, okienko kosztu.
- **Oczekiwany efekt:** „Jak podkategoria (−100·−100·−100·−100)” i długa nazwa szablonu zawinięte w ramce.
- **Nie przechodzi, gdy:** tekst poza ramką.

#### 1.38.1-A.8 „Zapisz na stałe w podkategorii / wariancie”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** blok własny (bez szablonu) z własnym kosztem – okienko kosztu → „Zapisz na stałe w podkategorii „X””; osobno blok z wariantem → „… w wariancie „X””.
- **Oczekiwany efekt:** dymek „Zapisano na stałe w podkategorii „X” od dziś · Cofnij”; w Ustawieniach → Kategorie nowy koszt od dziś; inne bloki tej podkategorii od teraz z nim, wczoraj bez zmian; „Cofnij” przywraca.
- **Nie przechodzi, gdy:** zmiana dni minionych; zapis do podkategorii przy bloku z wariantem; brak „Cofnij”.

#### 1.38.1-A.9 „Zapisz na stałe w rutynie”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** blok rodzaju „rutyna” z rutyną – okienko kosztu → zmiana → „Zapisz na stałe w rutynie „X””.
- **Oczekiwany efekt:** w „Rutynach” nowy koszt rutyny; zaczęty blok liczy go od teraz; energia wczoraj bez zmian; „Cofnij” przywraca.
- **Nie przechodzi, gdy:** zmiana energii albo przebiegów dni minionych.

#### 1.38.1-A.11 Wystąpienie serii bez przycisku źródła
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** okienko kosztu wystąpienia serii.
- **Oczekiwany efekt:** bez przycisku „Zapisz na stałe…” (seria ma swoje pytanie o zakres).
- **Nie przechodzi, gdy:** przycisk źródła.

#### 1.38.1-B.1 „Dziś” bez check-inu: minione bloki liczą się z planu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Dziś” bez check-inu, bloki od pobudki z kosztem, żadnego nie zaczynasz, teraz po kilku blokach.
- **Oczekiwany efekt:** pasy spadają od pierwszego bloku, przerywane do „teraz”; najechanie „… · zakładane”; kafelki na miejscach z planu z przerywaną ramką, nieprzygaszone.
- **Nie przechodzi, gdy:** 100 do „teraz”; kafelek przy „teraz”; przygaszony kafelek zakładany.

#### 1.38.1-B.2 Zmiana kosztu minionego, niezaczętego bloku
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** zmień koszt takiego bloku (okienko kosztu albo kółko).
- **Oczekiwany efekt:** krzywa przed „teraz” zmienia się od razu.
- **Nie przechodzi, gdy:** krzywa bez zmian.

#### 1.38.1-B.3 „Zacznij” albo odwołanie bloku zakładanego
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** „Zacznij” na takim bloku (albo odwołanie).
- **Oczekiwany efekt:** kafelek idzie tam, gdzie biegnie, a ramka znika; energia od startu z faktów (odwołany – nic nie kosztuje).
- **Nie przechodzi, gdy:** blok liczony dwa razy; ramka zostaje.

#### 1.38.1-B.4 Ctrl+N w kolumnie dziś „Tygodnia” obok bloku zakładanego
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ctrl+N w kolumnie dziś „Tygodnia” obok bloku zakładanego.
- **Oczekiwany efekt:** proponowana godzina nie nachodzi na miejsce, w którym blok jeszcze ma się odbyć (prognoza).
- **Nie przechodzi, gdy:** propozycja w czasie bloku.

#### 1.38.1-B.5 Przeciągnięcie zaznaczenia z blokiem zakładanym
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** przeciągnij zaznaczenie z blokiem zakładanym o 30 min.
- **Oczekiwany efekt:** blok staje 30 min od swojego kafelka.
- **Nie przechodzi, gdy:** skok w inne miejsce.

#### 1.38.1-B.6 Kalendarz: kropka dziś bez zmian
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** obejrzyj w kalendarzu kropkę energii dziś.
- **Oczekiwany efekt:** bez zmian (z faktów).
- **Nie przechodzi, gdy:** kropka „poniżej rezerwy” tylko przez zakładane bloki.

#### 1.38.1-B.7 „Dziś”: rutyna w tle niezaczęta po swojej godzinie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w „Dziś” rutyna w tle 06:35–07:30 z kosztem 5·0·5·5, niezaczęta; teraz po 07:30.
- **Oczekiwany efekt:** głowa poniżej 100 (ok. 86), odcinek przerywany, kafelek z ramką „zakładany”.
- **Nie przechodzi, gdy:** 100 przy rutynie.

#### 1.38.1-B.8 Regeneracje w tle (koszty ujemne) i praca
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** dzień z regeneracjami w tle i blokiem pracy.
- **Oczekiwany efekt:** regeneracja podnosi pasy (bodźce nie spadają do 0 przy przewadze regeneracji).
- **Nie przechodzi, gdy:** regeneracja bez efektu.

#### 1.38.1-B.9 Regeneracja w tle obok bloku z przodu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** regeneracja w tle w czasie bloku, który właśnie biegnie.
- **Oczekiwany efekt:** oba koszty się sumują (pełny koszt tła).
- **Nie przechodzi, gdy:** tło liczone połową albo wcale.

#### 1.38.1-B.10 Okienko kosztu: „Nie licz do energii” i „Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** w okienku kosztu niezaczętego bloku „Nie licz do energii”, potem „Cofnij”, potem „Zacznij”.
- **Oczekiwany efekt:** po włączeniu pasy bez kosztu bloku, po „Cofnij” znów z nim; po „Zacznij” blok się liczy.
- **Nie przechodzi, gdy:** brak zmiany pasów; zaczęty blok nadal pomijany.

#### 1.38.1-B.11 „Nie licz do energii, gdy niezaczęta w tle” przy podkategorii
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** Ustawienia → Kategorie → podkategoria „rutyny” → „Nie licz do energii, gdy niezaczęta w tle” (od jutra).
- **Oczekiwany efekt:** jutro niezaczęte rutyny w tle nie kosztują; dziś bez zmian.
- **Nie przechodzi, gdy:** zmiana dziś; bloki z przodu pominięte.

#### 1.38.1-B.12 Ustawienia: brak „Kosztu bloku w tle”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Jak sprawdzić:** otwórz Ustawienia i Ctrl K, poszukaj „Koszt bloku w tle”.
- **Oczekiwany efekt:** pola nie ma (ani w Ustawieniach, ani w Ctrl K).
- **Nie przechodzi, gdy:** pole widoczne.

### UX – ciąg poprawek użytkowych (1.34.0, D561–D565)

#### UX1.1 Blok „po bloku” przełączony na „o godzinie” zostaje o swojej godzinie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux1-start.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” otwórz blok ustawiony „po bloku” (np. prognoza 15:20) i przełącz początek na „o godzinie”. To samo w Szablonie.
- **Oczekiwany efekt:** pole godziny pokazuje 15:20 (godzinę z prognozy osi), blok nie skacze na 9:00.
- **Nie przechodzi, gdy:** blok przeskakuje na 9:00 albo inną godzinę niż ta, w której stał na osi; w Szablonie zachowuje się inaczej niż w „Dziś”.

#### UX1.2 Menu „⋯” w „Dziś”: Esc, klik obok, strzałki
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/day-menu.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” otwórz „⋯”; zamknij Esc; otwórz znowu i kliknij obok; otwórz i przejdź strzałkami, Enter.
- **Oczekiwany efekt:** Esc i klik obok zamykają menu, fokus wraca na „⋯”; strzałki przesuwają zaznaczenie, Enter wykonuje pozycję; drugi klik w „⋯” zamyka menu.
- **Nie przechodzi, gdy:** menu zostaje otwarte po Esc albo kliknięciu obok; strzałki nic nie robią; Esc zamyka razem z menu inne okno.

#### UX1.3 „Przenieś na…” liczy od dziś, z datą w podpisie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/move-shortcuts.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** otwórz w „Dziś” dzień za tydzień, przy bloku „Przenieś na…”.
- **Oczekiwany efekt:** „Jutro”, „Pojutrze”, „Za tydzień” liczone od dzisiejszej daty, z dniem tygodnia i datą w podpisie (np. „Jutro (nd 22.11)”); skrót na oglądany dzień jest wyłączony z podpowiedzią dlaczego.
- **Nie przechodzi, gdy:** „Jutro” przenosi na dzień po oglądanym; brak daty w podpisie; skrót na ten sam dzień działa i nic nie zmienia.

#### UX2.1 Przytrzymany Ctrl+N i dwuklik „+ Szablon” dają jeden rekord
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/new-double.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w Szablonach przytrzymaj Ctrl+N przez sekundę; kliknij dwa razy szybko „+ Szablon”. To samo w Rutynach.
- **Oczekiwany efekt:** za każdym razem powstaje jeden nowy szablon (rutyna).
- **Nie przechodzi, gdy:** na liście pojawia się kilka nowych rekordów naraz.

#### UX2.2 Okienko „Nowy blok” w „Tygodniu” zapisuje się przy zmianie ekranu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/week-new-leave.test.ts`, E2E `week.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” kliknij w siatkę, wpisz nazwę i bez zamykania okienka naciśnij Ctrl 1 (albo wybierz inny ekran z menu). Powtórz z okienkiem, w którym nic nie wpisałeś.
- **Oczekiwany efekt:** blok z wpisaną nazwą jest zapisany w tym dniu; nietknięte okienko znika bez bloku.
- **Nie przechodzi, gdy:** wpisany blok ginie; pusty klik zostawia blok „Inne”; okienko zostaje na innym ekranie.

#### UX2.3 Ten sam dymek nie dubluje się
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/toast-dedupe.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** wywołaj dwa razy ten sam komunikat bez przycisku (np. dwa razy ta sama nieudana operacja).
- **Oczekiwany efekt:** jeden dymek, jego czas odlicza się od nowa; dymki z „Cofnij” dalej są osobne.
- **Nie przechodzi, gdy:** dwa identyczne dymki jeden pod drugim; dymek „Cofnij” znika, bo przyszedł drugi podobny.

#### UX3.1 Komunikaty prowadzą na miejsce
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux3-routes.test.ts`. Ty: rzut oka, gdy któryś komunikat się pokaże.
- **Jak sprawdzić:** przy pytaniu o uszkodzony plik kliknij „Historia”; przy banerze kopii kliknij jego przycisk; w Ustawieniach przy „Folder danych: Nie wybrano” kliknij „Otwórz kreator”.
- **Oczekiwany efekt:** „Historia” otwiera historię tego rekordu; baner kopii przewija Ustawienia do sekcji „Dane”; „Otwórz kreator” otwiera kreator.
- **Nie przechodzi, gdy:** przycisku nie ma; otwiera się góra Ustawień albo cała Historia zamiast rekordu.

#### UX3.2 Ctrl K: „Plan dnia”, „Kalendarze”, „Nowe zadanie”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/search-settings-sections.test.ts`, `tests/web/search-palette.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** Ctrl K, wpisz „plan dnia”, potem „kalendarze”, potem „nowe zadanie”.
- **Oczekiwany efekt:** dwie pierwsze przewijają Ustawienia do swojej sekcji, nagłówek sekcji widać w całości pod paskiem „od jutra”; „Nowe zadanie” otwiera nowe zadanie w Sprawach.
- **Nie przechodzi, gdy:** brak wyniku; nagłówek sekcji schowany pod paskiem; „Nowe zadanie” otwiera prośbę.

#### UX4.1 „Zamknij dzień” w rytuale ma „Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ritual-close-undo.test.ts`, E2E `screens.spec.ts` (rytuał zamknięcia). Ty: rzut oka wieczorem.
- **Jak sprawdzić:** wieczorem w rytuale kliknij „Zamknij dzień”, w dymku kliknij „Cofnij”.
- **Oczekiwany efekt:** dymek „Zamknięto <dzień>: po rytuale · Cofnij” przez ok. 10 s (jak rano przy niezamkniętych dniach); „Cofnij” wraca do rytuału z dniem niezamkniętym.
- **Nie przechodzi, gdy:** brak dymku; „Cofnij” nic nie zmienia albo dzień zostaje zamknięty; dymek pojawia się, choć dzień się nie zamknął.

#### UX4.2 Enter i Esc w polach godziny rytuału
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ritual-time-keys.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w rytuale otwórz „Pracowałem do …” (albo „Zaznacz odcinek”), wpisz godzinę i naciśnij Enter. Otwórz znowu, wpisz coś i naciśnij Esc dwa razy. To samo rano w „Niezamkniętych dniach”.
- **Oczekiwany efekt:** Enter zapisuje jak „Zapisz” (w odcinku – z pola „Od” i „Do”); pierwszy Esc wyrzuca wpisany tekst, drugi zamyka edytor bez zapisu i nie zamyka niczego innego.
- **Nie przechodzi, gdy:** Enter nic nie robi; Esc zamyka cały rytuał albo panel; po drugim Esc edytor dalej otwarty.

#### UX4.3 Przyciski rytuału z wielkiej litery, „Zatwierdź” rano i wieczorem
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ritual-close-undo.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** przejrzyj przyciski rytuału i planu porannego.
- **Oczekiwany efekt:** „Zostaw”, „Usuń”, „Rozwiń”, „Anuluj”, „Otwórz jutro”, „Zaznacz odcinek” – z wielkiej litery; przycisk zatwierdzenia granicy to „Zatwierdź” rano i wieczorem.
- **Nie przechodzi, gdy:** któryś przycisk rytuału z małej litery; rano dalej „Zatwierdź plan”.

#### UX5.1 Typ jednego dnia w Kalendarzu ma „Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/calendar-day-undo.test.ts`, E2E `zjazdy.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w Kalendarzu zmień typ jednego dnia (np. dzień zjazdu na „Wolne”), w dymku kliknij „Cofnij”.
- **Oczekiwany efekt:** dymek „Typ dnia <data>: Wolne · Cofnij”; „Cofnij” przywraca poprzedni typ i zajęcia zjazdu.
- **Nie przechodzi, gdy:** brak dymku przy jednym dniu; po „Cofnij” brakuje zajęć zjazdu albo typ zostaje.

#### UX5.2 Klik w pustą oś Szablonu – „Dodano blok · Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/template-undo-added.test.ts`, E2E `template-apply.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w Szablonach kliknij w puste miejsce osi, wpisz nazwę bloku, potem w dymku kliknij „Cofnij”.
- **Oczekiwany efekt:** blok „Inne” 1 h dodany od razu i dymek „Dodano blok · Cofnij”; „Cofnij” usuwa ten blok bez pytania o konflikt, także po wpisaniu nazwy; szablon wraca do stanu sprzed kliknięcia.
- **Nie przechodzi, gdy:** brak dymku; „Cofnij” pyta o konflikt albo zostawia blok; po „Cofnij” szablon ma nową pustą wersję.

#### UX5.3 Dwa szablony na ten sam dzień – ostrzeżenie i „nieużywany”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-clash.test.ts`, `tests/web/template-clash.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** ustaw dwóm szablonom tego samego typu ten sam dzień tygodnia; otwórz oba. Potem przy istniejącym szablonie domyślnym kliknij „+ Szablon”.
- **Oczekiwany efekt:** w edytorze ramka z nazwą szablonu, który wygrywa (u przegrywającego „…wygrywa – tych dni ten szablon nie tworzy”); na liście „· nieużywany” przy przegrywającym na wszystkich dniach; nic nie jest zablokowane; nowy szablon zaczyna od wolnego dnia tygodnia i nie przejmuje dni istniejącego.
- **Nie przechodzi, gdy:** brak ostrzeżenia; „nieużywany” przy szablonie, który tworzy dni; nowy szablon od razu z poniedziałkiem zajętym przez inny.

#### UX6.1 Check-in i „Pomiń” zostają po zmianie ekranu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/morning-checkin.test.ts`, `tests/web/unclosed-undo.test.ts`. Ty: rzut oka rano.
- **Jak sprawdzić:** rano odpowiedz na kilka pytań check-inu, przejdź do „Spraw” i wróć. Osobno: „Pomiń” check-in albo niezamknięte dni, zmień ekran i wróć.
- **Oczekiwany efekt:** odpowiedzi są tam, gdzie je zostawiłeś; pominięte zostaje pominięte do końca dnia; następnego dnia wszystko od nowa.
- **Nie przechodzi, gdy:** odpowiedzi giną po zmianie ekranu; pominięty check-in wraca w tym samym dniu.

#### UX6.2 Karta wydarzenia całodniowego – klik obok zapisuje
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/allday-card-away.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** otwórz kartę nowego wydarzenia całodniowego, wpisz tytuł i kliknij obok. Potem otwórz pustą kartę i kliknij obok; potem wpisz tytuł i naciśnij Esc.
- **Oczekiwany efekt:** z tytułem – wydarzenie zapisane; pusta karta – zamyka się bez wydarzenia; Esc – odrzuca. Przy błędnych datach karta zostaje z komunikatem.
- **Nie przechodzi, gdy:** wpisany tytuł ginie po kliknięciu obok; pusta karta tworzy wydarzenie; Esc zapisuje.

#### UX6.3 Niezapisana reguła serii i powtarzania – pytanie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/series-unsaved.test.ts`, `tests/web/cases-repeat.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w Szablonach zmień regułę serii (bez „Zapisz zmianę serii”) i wybierz inną serię albo zamknij panel. W Sprawach zmień powtarzanie i zamknij „Powtarzaj”.
- **Oczekiwany efekt:** okno „Zapisać zmianę serii?” (albo „…powtarzania?”) z „Zapisz” i „Odrzuć”; „Zapisz” zapisuje i przechodzi dalej, „Odrzuć” porzuca zmianę.
- **Nie przechodzi, gdy:** zmiana ginie po cichu; okno pojawia się bez żadnej zmiany; „Zapisz” nie zapisuje.

#### UX7.3 Granica i maksimum o tej samej godzinie – jeden napis
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/day-axis.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** dzień, w którym propozycja granicy równa się maksimum (albo zatwierdź granicę o godzinie maksimum).
- **Oczekiwany efekt:** jedna linia „propozycja · maksimum 19:00” (po zatwierdzeniu „granica · maksimum 19:00”).
- **Nie przechodzi, gdy:** dwa napisy nachodzą na siebie; maksimum znika bez śladu w napisie.

#### UX7.4 „+N” w miesiącu mówi, co kryje
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/month-cells.test.ts`, `tests/unit/engine/multi-day.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w Kalendarzu (miesiąc) dzień z wieloma sesjami albo blokami.
- **Oczekiwany efekt:** „+2 sesje”, „+1 blok”; przy kilku rodzajach „+3 pozycje”, a po najechaniu – rozbicie.
- **Nie przechodzi, gdy:** samo „+2”; liczba nie zgadza się z tym, czego nie widać.

#### UX16.1 Daty DD.MM.RRRR i pola dat – „3.01”, osiem cyfr, „-”, „/”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/ux16-formats.test.ts`, `tests/unit/date-input.test.ts`, `tests/web/ux16-screens.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** „Zastosuj do… → Wybierz dni…” w Szablonach: w „Od” wpisz `3.01`, potem `03012027`, `3-01-2027`, `3/01/2027`; w „Do” zacznij pisać datę i zatrzymaj się w połowie.
- **Oczekiwany efekt:** każda postać daje 03.01.2027 i zaznaczony dzień w siatce; pole w połowie wpisywania jest czerwone, zaznaczenie znika, przycisk zatwierdzenia nieaktywny; siatka ma nagłówki „pn wt śr cz pt sb nd”.
- **Nie przechodzi, gdy:** pola pokazują datę z myślnikami; „3.01” nie działa; przy czerwonym polu przycisk zatwierdza stare zaznaczenie.

#### UX16.3 Liczniki „x z y” i skróty „Ctrl+K”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/ux16-formats.test.ts`, `tests/web/ux16-screens.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** panel bloku z krokami, kafelek tego bloku, plan poranny z wydarzeniem kilkudniowym, menu boczne.
- **Oczekiwany efekt:** panel „✓ 1 z 3”, kafelek dalej „✓ 1/3”, wydarzenie „(2 z 3)”; skróty zapisane „Ctrl+K”.
- **Nie przechodzi, gdy:** panel „1/3”; menu „Ctrl K”.

#### UX16.4 Szablony, serie, rutyny – puste stany i „Używana w…”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux16-screens.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** „Szablony” bez żadnej serii; edytor rutyny użytej w szablonie albo serii (także w części serii od przyszłego miesiąca).
- **Oczekiwany efekt:** lista „Serie” widoczna z podpowiedzią o „Powtarzaj”; jedno zdanie, czym różni się szablon, seria i rutyna; rutyna mówi „Używana w szablonach … · w seriach …”, każda seria raz.
- **Nie przechodzi, gdy:** lista serii znika; rutyna użyta tylko w przyszłej części serii jest „nieużyta”; ta sama definicja dwa razy.

#### UX16.5 „Skopiuj ten dzień do…” – okno dni z Od/Do
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux16-screens.test.ts`, E2E `screens` (kopia dnia). Ty: rzut oka.
- **Jak sprawdzić:** w „Dziś” menu „⋯” → „Skopiuj ten dzień do…”; wpisz Od/Do, zaznacz też dzisiejszy dzień; spróbuj zakresu dłuższego niż rok.
- **Oczekiwany efekt:** to samo okno co „Zastosuj do…”, z polami Od/Do; dzień kopiowany się nie liczy; licznik „(już trwały: N)” przy dniach do dziś i ostrzeżenie przy kopii; zakres dłuższy niż 366 dni – „Zakres dłuższy niż 366 dni”.
- **Nie przechodzi, gdy:** kopia trafia na dni, których pola już nie pokazują; licznik nie zgadza się z ostrzeżeniem.

#### UX10.2 Panel ikony – nagłówek i stopka
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `smoke` („role powierzchni”), `tests/web/bar-roles.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** kliknij ikonę w zasobniku; potem kliknij tuż obok przycisku w stopce (w odstęp albo „·”).
- **Oczekiwany efekt:** nagłówek „Regulated Day ×”, pasek jak dotąd, stopka „↗ Otwórz okno główne · ▣ Pasek pulpitu: pokaż / schowaj · ⏻ Zakończ aplikację”; klik obok przycisku w stopce nic nie robi; menu ikony mówi „Otwórz okno główne” i „Zakończ aplikację”.
- **Nie przechodzi, gdy:** brak stopki przy „Odcinam się”; klik obok przycisku stopki otwiera okno główne.

#### UX10.3 „Pasek pulpitu: schowaj / pokaż” w stopce panelu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `smoke`, `tests/web/bar-roles.test.ts`, `tests/unit/bar-close.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w stopce „schowaj”, potem „pokaż”; osobno wyłącz pasek w Ustawieniach i kliknij „pokaż”.
- **Oczekiwany efekt:** „schowaj” chowa pasek jak „×”, „pokaż” go przywraca, przy pasku wyłączonym w Ustawieniach – włącza go na tym komputerze; napis zmienia się od razu.
- **Nie przechodzi, gdy:** dwuklik chowa i od razu pokazuje; napis się nie zmienia; „pokaż” nic nie robi przy pasku schowanym „×”.

#### UX10.5 Dwuklik w przycisk paska działa raz, panel otwiera się zwinięty
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/bar-roles.test.ts`, `tests/unit/panel-open.test.ts`. Ty: blok w toku.
- **Jak sprawdzić:** dwuklik w „Dalej” w panelu i na pasku pulpitu; dwuklik w „Skończył się o…”; rozwiń „Prośba ▸”, schowaj panel i otwórz go znowu.
- **Oczekiwany efekt:** jedno „Dalej”; dwuklik w „Skończył się o…” nie zmienia godziny o −5; ponownie otwarty panel bez rozwiniętego „Prośba ▸” ani „±5”; kliknięcie powiadomienia przy otwartym panelu nie czyści wpisanego tekstu.
- **Nie przechodzi, gdy:** dwa bloki przeskoczone; rozwinięcie wraca po ponownym otwarciu; wpisany tekst ginie.

#### UX8.1 Powrót do tygodnia „← Tydzień” na zapamiętany okres
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux8-pages.test.ts`, E2E `week`. Ty: rzut oka.
- **Jak sprawdzić:** „Tydzień” → następny tydzień → klik bloku → „← Tydzień”; osobno Kalendarz → inny miesiąc → dzień → „← Kalendarz”; potem w „Dziś” Ctrl K → „Jutro”.
- **Oczekiwany efekt:** wracasz na ten sam następny tydzień (miesiąc), oś ustawiona jak przy otwarciu; Ctrl K na „Dziś” nie zabiera „← Tydzień”; wejście z menu bocznego nie pokazuje przycisku.
- **Nie przechodzi, gdy:** wraca bieżący tydzień; brak przycisku po kliknięciu bloku; przycisk prowadzi do złego tygodnia.

#### UX8.2 PgUp / PgDn / Home na każdym widoku okresów
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux8-pages.test.ts`, `tests/web/ux8-keys-new.test.ts`, E2E `week`. Ty: Agenda i Kalendarz.
- **Jak sprawdzić:** PgDn, PgUp, Home w „Dziś”, „Tygodniu”, „3 dniach”, Agendzie, Kalendarzu; potem w polu tekstowym i przy otwartym okienku nowego bloku.
- **Oczekiwany efekt:** okres zmienia się jak strzałką (Agenda o 7 dni, nie przed dziś), Home wraca do dziś; w polu i przy otwartym okienku nic się nie dzieje; lista skrótów ma nowe klawisze.
- **Nie przechodzi, gdy:** klawisz przewija stronę zamiast zmienić okres; działa w polu; przy otwartym okienku zmienia miesiąc.

#### UX8.3 Ctrl+N w „Tygodniu”, „3 dniach” i Kalendarzu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux8-calendar.test.ts`, `tests/web/ux8-keys-new.test.ts`, E2E `week`. Ty: rzut oka.
- **Jak sprawdzić:** Ctrl+N w „Tygodniu”, „3 dniach” i Kalendarzu (także z ukrytym kalendarzem, który ma blok o najbliższej godzinie); potem w widoku samych minionych dni.
- **Oczekiwany efekt:** okienko nowego bloku dziś (albo w pierwszym dniu od dziś) o najbliższej wolnej godzinie, z pominięciem bloków ukrytych kalendarzy; w widoku minionym dymek „W tym widoku nie ma dnia od dziś – wróć do bieżącego okresu (Home).”
- **Nie przechodzi, gdy:** okienko się nie otwiera; stoi na zajętej godzinie albo w rogu okna; brak dymku w widoku minionym.

#### UX8.4 Przycisk „dziś” i pusty dzień Agendy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Tylko Ty:** wygląd.
- **Jak sprawdzić:** przycisk „dziś” na każdym ekranie okresów w bieżącym i innym okresie; „+ Blok” przy pustym dniu Agendy.
- **Oczekiwany efekt:** przycisk „dziś” zawsze widoczny, wyłączony w bieżącym okresie; „+ Blok” otwiera ten dzień z nowym blokiem.
- **Nie przechodzi, gdy:** przycisk znika albo jest aktywny w bieżącym okresie; „+ Blok” otwiera inny dzień.

#### UX17.1 Wiersz sprawy w jednym wierszu, „▸” i „…”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/cases-ux17.test.ts`, E2E `cases`. Ty: wygląd.
- **Jak sprawdzić:** Sprawy → Listy, zadanie z terminem i priorytetem; „▸” i „…”; potem otwórz „Powtarzaj”, zmień regułę bez zapisu i przenieś sprawę na inną listę (z „…” i prawym przyciskiem).
- **Oczekiwany efekt:** jeden wiersz (tytuł, szacunek, termin, „P1”, „Zaplanuj…”, „…”); „▸” pokazuje resztę i zostaje rozwinięte po przeniesieniu; przy niezapisanej regule pada pytanie „Zapisać zmianę powtarzania?”.
- **Nie przechodzi, gdy:** wiersz w dwóch liniach; „…” nie zamyka się Esc; reguła ginie po cichu przy przeniesieniu.

#### UX17.2 Macierz z klawiatury i myszy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/cases-ux17.test.ts`, `tests/unit/engine/cases-priority.test.ts`, E2E `cases`. Ty: wygląd fokusu.
- **Jak sprawdzić:** Macierz: Tab, strzałki, Enter, prawy przycisk; przeciągnij kartę i wróć nią na miejsce.
- **Oczekiwany efekt:** strzałki chodzą po kartach i polach w swoją stronę; Enter/klik otwiera wiersz w Listach rozwinięty, z fokusem na tytule; prawy przycisk daje „Priorytet ▸”; przeciągnięcie (także wycofane) nie otwiera wiersza.
- **Nie przechodzi, gdy:** ← przesuwa w prawo; przeciągnięcie przełącza na Listy; karta bez widocznego fokusu.

#### UX17.3 „Pokaż wszystkie” w filtrze kalendarzy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/calendars-chips.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** odznacz kalendarz, kliknij „Pokaż wszystkie (1)”, uruchom aplikację ponownie.
- **Oczekiwany efekt:** wszystkie kalendarze włączone, przycisk znika, bloki wracają, po restarcie nadal wszystkie.
- **Nie przechodzi, gdy:** po restarcie ukrycie wraca; przycisk widać bez odznaczonego kalendarza.

#### UX17.4 Del przy jednym bloku zaznaczonym w „Tygodniu”
- [x] Zastąpione 22.12.2026 – D1079 (17.12.2026) – Del przy jednym bloku usuwa od razu z „Cofnij”, bez pytania (pytanie tylko przy ≥ 2 blokach i bloku serii) (odbiór maszynowy T6267, D1093)
- **Automatycznie:** E2E `group-select`, `tests/web/week-select.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w „Tygodniu” Ctrl+klik jednego bloku, Del.
- **Oczekiwany efekt:** „Usunąć „<nazwa>”?”; Esc zostawia, „Usuń” usuwa tylko ten blok.
- **Nie przechodzi, gdy:** Del nic nie robi; usuwa inne bloki.

#### UX14.1 Ustawienia – spis i grupy
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/settings-layout.test.ts`, `tests/web/settings-page.test.ts`, E2E `screens`. Ty: wygląd.
- **Jak sprawdzić:** otwórz Ustawienia, kliknij kolejno każdą pozycję spisu po lewej; zwęź okno.
- **Oczekiwany efekt:** każda sekcja jednym kliknięciem, grupy: Dzień i energia · Kategorie i kalendarze · Sprawy i szablony · Pasek i powiadomienia · Dane i kopie · O aplikacji; w wąskim oknie spis nad sekcjami.
- **Nie przechodzi, gdy:** sekcja nieosiągalna ze spisu; spis zasłania treść.

#### UX14.2 „Od razu”, jeden pasek „od jutra” i zaplanowane zmiany
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/settings-planned.test.ts`, E2E `screens`. Ty: rzut oka.
- **Jak sprawdzić:** zmień budżet w „Typach dni” (od jutra) i przełącz moduł.
- **Oczekiwany efekt:** jeden pasek „od jutra” nad sekcjami z datą; „Moduły”, „Pasek pulpitu”, „Ten komputer” ze znacznikiem „od razu”; „Zaplanowane zmiany” pokazują pole, wartość i datę.
- **Nie przechodzi, gdy:** pasek stoi nad „Dane”; lista bez wartości; moduł bez „od razu”.

#### UX14.3 Szukanie pól w Ustawieniach i Ctrl K
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/settings-index.test.ts`, E2E `search`, `screens`. Ty: rzut oka.
- **Jak sprawdzić:** wpisz „rezerwa” w polu „Szukaj w ustawieniach”, potem to samo w Ctrl K.
- **Oczekiwany efekt:** „Rezerwa energii” przewija się na środek i jest obwiedziona przez ok. 2 s.
- **Nie przechodzi, gdy:** brak wyniku; obwódka nie znika; wynik prowadzi do złej sekcji.

#### UX14.4 Pola paska przy wyłączonym pasku, bez duplikatów
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Tylko Ty:** wygląd.
- **Jak sprawdzić:** wyłącz pasek pulpitu; przejrzyj całe Ustawienia.
- **Oczekiwany efekt:** pola paska widoczne, szare, z jednym wyjaśnieniem; jedna „Wersja”, jeden „Folder danych” (w „Dane”, razem z kopiami); „Tolerancja trafności” w „Trafność planu”.
- **Nie przechodzi, gdy:** pole paska znika albo daje się przełączyć; dubel etykiety; kopie w dwóch miejscach.

#### UX14.5 „Wycofaj” zaplanowanej zmiany
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/settings-withdraw.test.ts`, `tests/fs/settings-withdraw.test.ts`, `tests/web/settings-withdraw.test.ts`, E2E `screens`. Ty: rzut oka.
- **Jak sprawdzić:** zmień „Rezerwę energii” (od jutra) → „Zaplanowane zmiany” → „Wycofaj”, potem „Cofnij”; dodaj podkategorię od jutra i kliknij przy niej „Usuń”.
- **Oczekiwany efekt:** wiersz znika, pole ma poprzednią wartość, dymek „Wycofano zaplanowaną zmianę od …” z „Cofnij”, które przywraca wiersz; podkategoria z zaplanowanym dodaniem znika całkiem; przy późniejszej zmianie tej samej listy – „wycofaj najpierw ją”.
- **Nie przechodzi, gdy:** wiersz zostaje; „Cofnij” dodaje drugi wiersz; po „Wycofano” wartość dalej obowiązuje od tej daty.

#### UX11.1 Panel mówi, że pasek jest schowany
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `smoke`, `tests/web/bar-roles.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** „×” paska → klik ikony; potem „Odcinam się” i znowu panel.
- **Oczekiwany efekt:** nad stopką „Pasek pulpitu schowany · Pokaż pasek”, klik pokazuje pasek; przy „Odcinam się” – „Pokaż po „Wracam””, pasek wraca po „Wracam”.
- **Nie przechodzi, gdy:** brak linii; klik nic nie robi albo otwiera okno główne; linia zostaje przy widocznym pasku.

#### UX11.2 Ustawienia – „schowany” i jedno kliknięcie
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `smoke`, `tests/web/bar-switch.test.ts`. Ty: wygląd.
- **Jak sprawdzić:** „×” paska → Ustawienia → Pasek pulpitu; kliknij przełącznik (osobno dwuklik) albo „Pokaż pasek”.
- **Oczekiwany efekt:** przełącznik „schowany” bez zaznaczenia i linia pod nim; jeden klik pokazuje pasek; dwuklik nie wyłącza paska.
- **Nie przechodzi, gdy:** dalej „włączony”; trzeba wyłączyć i włączyć; dwuklik wyłącza pasek.

#### UX9.1 Ostrzeżenia dnia w panelu bocznym i panelu bloku, rutyna czekająca
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux9-today.test.ts`. Ty: z prawdziwym planem.
- **Jak sprawdzić:** ustaw plan dłuższy niż budżet pracy; otwórz blok, który przekracza budżet, i zmień go; zacznij rutynę i otwórz inny blok.
- **Oczekiwany efekt:** ostrzeżenia (z godziną maksimum i liczbami budżetu) w panelu bocznym i w panelu bloku – widać je od razu po zmianie, w planie porannym ich nie ma; na minionym dniu bez rad; panel bloku mówi „Rutyna „X” czeka na kroki”, „Pokaż kartę” odsłania kartę.
- **Nie przechodzi, gdy:** ostrzeżenie znika przy otwartym bloku; minimum regeneracji opisane błędnie; brak linii o rutynie.

#### UX9.2 „Zatwierdź” w nagłówku planu porannego
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `screens`, `tests/web/ux9-today.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** rano z propozycją granicy – kliknij „Zatwierdź” w nagłówku karty planu.
- **Oczekiwany efekt:** plan zatwierdzony bez przewijania karty; dwuklik w oba „Zatwierdź” – jedno zatwierdzenie.
- **Nie przechodzi, gdy:** trzeba przewinąć kartę; dwa zatwierdzenia w logu.

#### UX9.3 Panel nowego bloku jako szkic, podpisy Esc i gestów
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux9-today.test.ts`, E2E `week`, `note`. Ty: rzut oka.
- **Jak sprawdzić:** „+ Blok”, potem wpisz nazwę; okienko nowego bloku w „Tygodniu”; notatka zwykła i powiększona.
- **Oczekiwany efekt:** nagłówek „Nowy blok”; nietknięty szkic „Zapisze się, gdy opuścisz panel · Esc – odrzuć”, ruszony – bez „Esc – odrzuć”; „Tydzień” ma linię gestów; notatka „Esc – cofnij zmiany”, w „Powiększ” „Esc – pomniejsz”.
- **Nie przechodzi, gdy:** ruszony szkic obiecuje „Esc – odrzuć”; powiększona notatka obiecuje cofnięcie zmian.

#### UX9.4 Legenda energii pod „?” i jednostka kosztu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Tylko Ty:** wygląd.
- **Jak sprawdzić:** kliknij „?” przy linii nad osią; kliknij koszt na kafelku; najedź na liczby „Dzień w liczbach”.
- **Oczekiwany efekt:** legenda zwinięta na starcie, ma „koszt na godzinę, od −5 do 5; 1 = 3 punkty energii”; to samo zdanie w okienku kosztu, okienko nie ucięte; podpowiedzi przy liczbach.
- **Nie przechodzi, gdy:** dwa różne sformułowania; legenda otwarta na starcie; okienko wychodzi poza okno.

#### UX9.5 Karty rutyn w panelu bocznym, „Zakończ rutynę (N z M)”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `screens`, `routine-steps`. Ty: rzut oka.
- **Jak sprawdzić:** rano z rutyną; zaznacz część kroków.
- **Oczekiwany efekt:** karta rutyny w panelu bocznym (nie nad osią), przycisk „Zakończ rutynę (3 z 5)”.
- **Nie przechodzi, gdy:** karta nad osią; przycisk bez licznika.

#### UX18.1 „Historia” z panelu bloku
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/history-ux18.test.ts`. Ty: z prawdziwym dniem.
- **Jak sprawdzić:** otwórz blok w „Dziś”, kliknij „Historia” w nagłówku panelu.
- **Oczekiwany efekt:** ekran Historii z planem tego dnia wybranym i jego wersjami; nowy, niezapisany blok nie ma przycisku.
- **Nie przechodzi, gdy:** lista pusta mimo wersji; wybrany inny rekord.

#### UX18.2 „Historia” sprawy, szablonu, rutyny i serii
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/history-ux18.test.ts`, E2E `screens`, `cases`. Ty: rzut oka.
- **Jak sprawdzić:** „…” → „Historia” przy sprawie; „Historia” w edytorze szablonu i rutyny; seria podzielona „od dziś” – „Historia” w panelu jej bloku; rekord bez wersji.
- **Oczekiwany efekt:** właściwy rekord wybrany (w serii – edytowana część); rekord bez wersji – Historia z dymkiem „Ten rekord nie ma jeszcze wersji w historii.”.
- **Nie przechodzi, gdy:** rekord ukryty filtrem; seria otwiera starszą część; brak przycisku.

#### UX18.3 Filtr i szukanie w Historii
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `screens`, `tests/web/history-ux18.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w Historii wpisz dwa słowa nazwy (bez ogonków), potem datę dnia „2026-11-21”; przełącz rodzaje w filtrze.
- **Oczekiwany efekt:** licznik „x z y”, liczby przy rodzajach, szukanie zawęża listę po każdym słowie; przy błędzie odczytu – „Nie udało się odczytać historii – spróbuj za chwilę.”.
- **Nie przechodzi, gdy:** licznik nie idzie za filtrem; szukanie rozróżnia „ł” i „l”; błąd odczytu mówi „nie ma wersji”.

#### UX15.1 Opis przy każdym polu Ustawień i „?” przy pojęciach
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux15-hints.test.ts` (każde pole ze spisu ma opis). Ty: czytelność.
- **Jak sprawdzić:** przejrzyj każdą sekcję Ustawień; kliknij „?” przy rezerwie, buforze, maksimum.
- **Oczekiwany efekt:** pod każdym polem zdanie, co robi; „?” otwiera „Jak to działa” na tym pojęciu.
- **Nie przechodzi, gdy:** pole ma tylko nazwę; „?” nic nie otwiera; opis kreatora i Ustawień różni się słowami.

#### UX15.3 Lista skrótów pod F1 i „Skróty” w menu
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `search` (F1, „Skróty” w menu, Esc). Ty: rzut oka.
- **Jak sprawdzić:** F1; drugi raz F1; „Skróty (F1)” u dołu menu bocznego; F1 przy otwartym oknie dialogowym.
- **Oczekiwany efekt:** lista skrótów (także PgUp/PgDn, Home, F1, Del, Shift+×), drugi F1 zamyka; przy otwartym oknie dialogowym nic; w Ustawieniach listy już nie ma.
- **Nie przechodzi, gdy:** F1 otwiera listę nad dialogiem albo kreatorem; brakuje skrótu.

#### UX15.4 Kreator – „Zakończ z domyślnymi” i podsumowanie z krokami
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `wizard`, `tests/web/ux15-wizard.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** kreator na nowym folderze: folder → „to pierwszy komputer” → „Zakończ z domyślnymi”; osobno przejdź do podsumowania i kliknij „Zmień · Osoby”.
- **Oczekiwany efekt:** dane zapisane z domyślnymi, „Dziś” otwarte; „Zmień · <krok>” wraca do kroku; „Zajęcia stacjonarne” i „Przypnij w OneDrive” brzmią jak w Ustawieniach.
- **Nie przechodzi, gdy:** przycisk już na kroku folderu; nic nie zapisuje albo zapisuje dwa razy; link prowadzi do złego kroku.

#### UX19.1 Ctrl+Z cofa ostatnią zmianę z „Cofnij”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux19-undo.test.ts`. Ty: z prawdziwym dniem.
- **Jak sprawdzić:** usuń blok w „Dziś”, naciśnij Ctrl+Z; potem wpisz coś w pole nazwy i naciśnij Ctrl+Z; przy dwóch liniach „Cofnij” naraz – Ctrl+Z.
- **Oczekiwany efekt:** blok wraca, dymek znika; w polu cofa się wpis w polu, nie blok; przy dwóch liniach cofa się nowsza zmiana.
- **Nie przechodzi, gdy:** Ctrl+Z działa spod otwartego okna albo w polu; „Cofnij” widać, a klawisz nic nie robi; cofa starszą zmianę.

#### UX19.2 Panel Spraw przy „Tygodniu” i przeciąganie na dzień
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `week` („UX19”), `tests/web/ux19-week-cases.test.ts`. Ty: „3 dni” i Ctrl.
- **Jak sprawdzić:** „Sprawy ▸” w „Tygodniu”; przeciągnij sprawę na kolumnę dnia (także z Ctrl – kopia) i nad nagłówek dnia; przeciągnij na dzień miniony.
- **Oczekiwany efekt:** panel zwinięty przy pierwszym otwarciu; pasmo miejsca pod wskaźnikiem; po puszczeniu blok i „Cofnij”; nad nagłówkiem i na dniu minionym nic się nie zapisuje.
- **Nie przechodzi, gdy:** panel otwarty domyślnie; zapis na dniu minionym albo pod nagłówkiem; pasmo stoi inaczej niż blok.

#### UX19.3 „Zastosuj szablon ▸” z menu dni
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `template-apply` („UX19”), `tests/web/ux19-apply.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w Kalendarzu zaznacz dni i prawy przycisk; w „Tygodniu” prawy przycisk na nagłówku dnia.
- **Oczekiwany efekt:** „Zastosuj szablon ▸” z listą szablonów (bez zarchiwizowanych); dziś albo dzień miniony pyta o godziny; po zapisie zaznaczenie znika.
- **Nie przechodzi, gdy:** podmenu pokazuje zarchiwizowane; dziś zapisuje bez pytania.

#### UX19.4 Szybkie wybory dni i zwijane cele
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/ux19-quick.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** w oknie dni „pn–pt tego miesiąca” i „każdy: wt”; zwiń cele nad „Tygodniem” i przejdź na inny tydzień.
- **Oczekiwany efekt:** zaznaczone dni miesiąca pokazanego w oknie; zwinięcie celów zostaje.
- **Nie przechodzi, gdy:** wybór bierze dni innego miesiąca; zwinięcie znika po zmianie tygodnia.

#### UX13.1 Tolerancja trafności zmienia ocenę „Trafne szacowanie”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/game.test.ts` (25 % od daty ustawienia, „od dziś”). Ty: rzut oka w Pokoju.
- **Jak sprawdzić:** Ustawienia → Trafność planu → 25 „od dziś”; blok 60 min skończony po 72 min.
- **Oczekiwany efekt:** blok liczy się jako trafny od daty ustawienia; dni wcześniejsze bez zmian.
- **Nie przechodzi, gdy:** blok 72/60 min nietrafny przy 25 %; zmiana działa wstecz.

#### UX13.2 Statystyki piszą Twoją tolerancję
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `stats` (25 %), `tests/web/stats-view.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** po zmianie tolerancji otwórz Statystyki.
- **Oczekiwany efekt:** nota „w granicach 25% planu”; okres z dwoma ustawieniami – zakres.
- **Nie przechodzi, gdy:** dalej „15%”; okres z dwoma ustawieniami bez zakresu.

#### UX12.2 „Dalej?” bez powtórzonych przycisków
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Tylko Ty:** blok mijający planowany koniec.
- **Jak sprawdzić:** pozwól blokowi minąć planowany koniec.
- **Oczekiwany efekt:** pytanie „Dalej: X · Przedłuż (· Koniec pracy)”, w wierszu pod nim tych przycisków nie ma (Pauza, + Skrzynka, ⋯ zostają).
- **Nie przechodzi, gdy:** „Dalej” albo „Przedłuż” stoi dwa razy; znika koszt „Przedłuż”.

#### UX12.3 „<akcja> · Cofnij” po kliknięciu na pasku
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/widget.test.ts`, `tests/unit/engine/click-undo.test.ts`, CI Windows `bar-windows` (prawdziwe „Dalej” i „Cofnij”). Ty: z prawdziwym dniem.
- **Jak sprawdzić:** kliknij na pasku „Dalej” albo „Skończyłem”, potem „Cofnij” w 10 s; osobno sygnał z „Sygnały ▸”.
- **Oczekiwany efekt:** linia „Skończono: … · Cofnij” (sygnał: „Sygnał: … · Cofnij”); po „Cofnij” blok biegnie dalej, następny się nie zaczął, sygnał nie liczy się w energii; po ok. 10 s linia znika.
- **Nie przechodzi, gdy:** linii nie ma; stoi wyraźnie dłużej niż 10 s; „Cofnij” zostawia blok skończony albo następny zaczęty.

#### UX12.4 Koszt z „Potwierdź · Anuluj”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Tylko Ty:** start za granicą.
- **Jak sprawdzić:** start albo „Dalej” do bloku za granicą; „Anuluj”, a osobno „Potwierdź”.
- **Oczekiwany efekt:** „… · Potwierdź · Anuluj”; „Anuluj” zdejmuje koszt od razu i niczego nie zaczyna; po „Potwierdź” linia „Cofnij” mówi też o starcie.
- **Nie przechodzi, gdy:** „Anuluj” coś zaczyna; koszt zostaje po „Anuluj”.

#### UX12.6 Trwająca prośba „Prośba: <osoba>”
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** E2E `screens` (prośby), `tests/web/bar-row.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** „⋯” → „Prośba ▸” → „Zrobione teraz: <osoba>”.
- **Oczekiwany efekt:** w miejscu bloku „Prośba: <osoba> · 0:0x · Koniec”.
- **Nie przechodzi, gdy:** stoi „Zrobione teraz · …”; „Koniec” nie kończy prośby.

### CI – pula „ciało” i nazwy pul przy kosztach (1.27.0, D520–D525)

#### CI1 Nazwy pul przy polach kosztu (D525)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/category-tree-screen.test.ts`, `tests/e2e/category-tree.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** Ustawienia → Kategorie, dowolna podkategoria; „więcej” → wariant z wyłączonym „koszt jak podkategoria”; dodaj nowy wariant i ustaw mu koszt.
- **Oczekiwany efekt:** przed każdym polem stoi „głowa”, „emocje”, „bodźce”, „ciało”; wiersz zawija się na wąskim oknie.
- **Nie przechodzi, gdy:** gdzieś są same liczby albo wiersz wychodzi poza okno.

#### CI2 Cztery liczby kosztu (D524)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/tile-cost.test.ts`, `tests/web/tile-cost-week.test.ts`, `tests/unit/body-pool.test.ts`.
- **Jak sprawdzić:** w „Dziś” i „Tygodniu” spójrz na koszt w rogu kafelka, kliknij go.
- **Oczekiwany efekt:** „3 · 1 · 1 · 0” („3·1·1·0” w „Tygodniu”); okienko ma wiersze głowa, emocje, bodźce, ciało; [+] na ciele zmienia prognozę.
- **Nie przechodzi, gdy:** trzy liczby, ucięty napis albo okienko bez wiersza ciała.

#### CI3 Check-in o ciało (D521)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/morning-checkin.test.ts`, `tests/unit/engine/body-energy.test.ts`.
- **Jak sprawdzić:** rano w planie porannym odpowiedz „tak” na „Ciało jest ciężkie, bolą mięśnie?” i „trochę” na „Spałem niespokojnie?”.
- **Oczekiwany efekt:** 8 pytań; ciało zaczyna dzień od 45 (wynik 3), widać to w pasie „C”.
- **Nie przechodzi, gdy:** brak pytań o ciało albo pas ciała 100 mimo odpowiedzi.

#### CI4 Pas ciała i ocena względna (D520, D522)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/energy-draw.test.ts`, `tests/web/day-grid.test.ts`, `tests/web/bar-signals-body.test.ts`.
- **Jak sprawdzić:** w „Dziś” spójrz na pasy przy osi; w pasku otwórz ocenę względną i wybierz „ciało” → „gorzej”.
- **Oczekiwany efekt:** pasy G · E · B · C, najechanie pokazuje też „ciało”; ciało spada o 10; sygnałów jest tyle co dawniej, „Więcej bujania” nie rusza ciała.
- **Nie przechodzi, gdy:** brak pasa C, ocena bez ciała albo nowy przycisk sygnału.

#### CI5 Koszty startowe ciała po aktualizacji (D523)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/body-pool.test.ts`.
- **Jak sprawdzić:** po aktualizacji Ustawienia → Kategorie: „Regeneracja” → warianty, „Rutyny…”, Twoja własna podkategoria.
- **Oczekiwany efekt:** drzemka −3, prysznic −2, spacer 1, rutyny 1; Twoja podkategoria i Twoje warianty – 0; głowa, emocje, bodźce bez zmian.
- **Nie przechodzi, gdy:** zmieniły się dawne koszty albo Twoja podkategoria ma ciało ≠ 0.

### SE – sesje w szablonach (1.26.0, D511, D515)

#### SE1 Po aktualizacji sesje są w szablonach (D515)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/session-migration.test.ts`, `tests/unit/engine/template-sessions.test.ts`, `tests/fs/session-migration.test.ts`, `tests/web/template-sessions-ui.test.ts`, `tests/web/session-fields.test.ts`, `tests/e2e/screens.spec.ts`. Ty: rzut oka.
- **Jak sprawdzić:** po aktualizacji do 1.26.0 otwórz „Szablony” → „Dzień zwykły”, kliknij blok „Sesja NY”, potem „Zjazd zdalny”.
- **Oczekiwany efekt:** „Dzień zwykły” ma „Sesja Londyn” i „Sesja NY”; w panelu NY: „Według czasu: Nowy Jork” i „Dni: pn–pt ✓, sb ✗, nd ✗”. Nie ma kopii szablonu „Dzień zwykły”. „Zjazd zdalny” ma sesje z „?” każdego dnia.
- **Nie przechodzi, gdy:** pojawia się kopia szablonu albo „Dzień zwykły” nie ma sesji.

#### SE2 Odpowiedź dnia tygodnia: „?” i „✗” (D515)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/session-migration.test.ts`, `tests/unit/engine/template-sessions.test.ts`, `tests/fs/session-migration.test.ts`, `tests/web/template-sessions-ui.test.ts`, `tests/web/session-fields.test.ts`, `tests/e2e/screens.spec.ts`.
- **Jak sprawdzić:** w panelu sesji NY w „Szablonach” ustaw „wt” na „?” i „pt” na „✗” (od daty „Zmiany od”). We wtorek otwórz plan poranny, w piątek „Dziś”.
- **Oczekiwany efekt:** we wtorek plan poranny pyta o NY; w piątek nie ma NY ani bloku „po sesji NY”.
- **Nie przechodzi, gdy:** pytanie pada w dniu ✓ albo sesja stoi w dniu ✗.

#### SE3 Przyszły dzień i załączniki po aktualizacji (D515)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/session-migration.test.ts`, `tests/unit/engine/template-sessions.test.ts`, `tests/fs/session-migration.test.ts`, `tests/web/template-sessions-ui.test.ts`, `tests/web/session-fields.test.ts`, `tests/e2e/screens.spec.ts`.
- **Jak sprawdzić:** przed aktualizacją odwołaj blok szablonu w jednym z przyszłych dni i dodaj do niego załącznik. Po aktualizacji otwórz ten dzień.
- **Oczekiwany efekt:** blok zostaje odwołany, a załącznik bloku nadal jest widoczny.
- **Nie przechodzi, gdy:** blok wraca albo załącznik znika.

#### SE6 „Skopiuj szablon” z sesjami (D515)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-sessions.test.ts`, `tests/web/template-sessions-ui.test.ts`, `tests/e2e/screens.spec.ts`.
- **Jak sprawdzić:** w „Szablonach” kliknij „Skopiuj szablon” na „Dzień zwykły”.
- **Oczekiwany efekt:** kopia ma te same sesje (te same godziny, „według czasu” i dni).
- **Nie przechodzi, gdy:** kopia nie ma sesji albo ma inne.

#### SE7 Zmiana typu przenosi sesję (D515, T1415, T1451)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-sessions.test.ts`, `tests/web/session-fields.test.ts`, `tests/e2e/screens.spec.ts`.
- **Jak sprawdzić:** w dniu zwykłym z NY (np. ze zmienioną nazwą) zmień typ na taki, którego szablon ma NY o 15:00. Potem wróć do dnia zwykłego.
- **Oczekiwany efekt:** NY przechodzi na 15:00 z Twoją nazwą i nie ma jej na liście „brakuje”. Powrót do dnia zwykłego przywraca 14:00.
- **Nie przechodzi, gdy:** pojawia się podwójna NY albo nazwa zostaje nadpisana.

#### SE8 Notatka na sesji po zmianie typu (D515, T1415)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-sessions.test.ts`, `tests/web/session-fields.test.ts`.
- **Jak sprawdzić:** rano dopisz notatkę do NY, potem zmień typ dnia na weekend.
- **Oczekiwany efekt:** NY zostaje z notatką.
- **Nie przechodzi, gdy:** notatka znika albo NY znika z dnia.

#### SE9 Zmiana typu po godzinie nowej sesji (D515, T1459)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-sessions.test.ts`, `tests/web/session-fields.test.ts`.
- **Jak sprawdzić:** zmień typ dnia o 10:00 na taki, którego szablon ma NY o 08:00.
- **Oczekiwany efekt:** sesja zostaje na swoim miejscu; koniec pracy się nie psuje.
- **Nie przechodzi, gdy:** sesja przeskakuje na minioną godzinę albo koniec pracy zmienia się bez powodu.

#### SE10 „Szablony” w tygodniu zmiany czasu w USA (D515)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-sessions.test.ts`, `tests/web/template-sessions-ui.test.ts`, `tests/e2e/screens.spec.ts`.
- **Jak sprawdzić:** w „Szablonach” przejdź do tygodnia zmiany czasu w USA (np. 25.10–1.11). Kliknij kafelek sesji.
- **Oczekiwany efekt:** sesje i pobudka na osi stoją godzinę wcześniej; kafelki są całe i klikalne.
- **Nie przechodzi, gdy:** kafelek jest ucięty, nie da się go kliknąć albo sesje stoją o złej godzinie.

#### SE12 Ustawienia bez „Sesji” (D515)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/session-fields.test.ts`, `tests/e2e/screens.spec.ts`.
- **Jak sprawdzić:** otwórz Ustawienia, potem Ctrl K i wpisz „sesje”.
- **Oczekiwany efekt:** nie ma sekcji „Sesje”, a Ctrl K „sesje” nie wskazuje ustawień.
- **Nie przechodzi, gdy:** sekcja „Sesje” wciąż jest albo Ctrl K prowadzi do Ustawień.

#### SE13 Kreator na nowym folderze (D515, T1350, T1417)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/template-sessions.test.ts`, `tests/web/session-fields.test.ts`, `tests/e2e/screens.spec.ts`.
- **Jak sprawdzić:** uruchom kreator na nowym folderze danych (na folderze testowym), w kroku „Sesje” wybierz strefę, kliknij „Zakończ”.
- **Oczekiwany efekt:** krok „Sesje” ma strefy Nowy Jork / Londyn / Polska; po „Zakończ” sesje są w szablonach i w dzisiejszym dniu.
- **Nie przechodzi, gdy:** dzień roboczy jest bez sesji.

### R – bloki równoległe, plan i widoki (1.23.0, część A; D476, D492–D498)

#### R1 Blok upuszczony na inny staje obok niego (D492)
- [x] Zastąpione 22.12.2026 – D708 (sztywna oś – nic nie przesuwa się samo, „Nakłada się · Rozsuń”) i D720 (chwyt w prawej połowie = zamiana) (odbiór maszynowy T6267, D1093)
- **Automatycznie:** `tests/e2e/screens.spec.ts` („bloki równoległe”), `tests/web/parallel-drop.test.ts`, `tests/unit/engine/parallel.test.ts`.
- **Jak sprawdzić:** jutro w „Dziś”: blok A 13:00 (1 h), C 14:00, B 16:00 (1,5 h). Chwyć B za prawą część kafelka i przeciągnij na prawą część A; puść. Potem „Cofnij” w pasku.
- **Oczekiwany efekt:** w trakcie dymek „Równolegle z <nazwa A>”, B rysuje się w prawej połowie A, C przerywaną ramką o 14:30; po puszczeniu A i B stoją obok siebie od 13:00, C o 14:30, pasek „Przesunięto 1 blok · Cofnij”; „Cofnij” przywraca B na 16:00 i C na 14:00.
- **Nie przechodzi, gdy:** B ląduje po A zamiast obok; C nie czeka do końca B; przeciągnięcie za nazwę (lewa część) przestaje rozsuwać jak dotąd.

#### R2 Wyjście z grupy i „Cofnij” bez przesunięcia (D492, D497, D498)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/screens.spec.ts` („bez przesunięcia”), `tests/unit/engine/parallel.test.ts`.
- **Jak sprawdzić:** ustaw B obok A, gdy nic po nich nie stoi – kliknij „Cofnij” w dymku; ustaw znowu i przeciągnij B za nazwę na 18:00; ustaw trzeci blok obok A i przeciągnij A w inne miejsce; zmień w panelu „Początek” bloku z grupy.
- **Oczekiwany efekt:** dymek „Równolegle z <nazwa A> · Cofnij” cofa zmianę; odciągnięty blok stoi tam, gdzie go puszczono, sam; po odciągnięciu A pozostałe dwa zostają razem o starej godzinie; nowy „Początek” wyjmuje blok z grupy.
- **Nie przechodzi, gdy:** odciągnięty blok wraca do grupy; reszta grupy rozjeżdża się po wyjściu A.

#### R3 Limit bloków naraz (D476, D492)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/settings-fields.test.ts` (D476), `tests/web/parallel-drop.test.ts`.
- **Jak sprawdzić:** Ustawienia → „Plan dnia” → „Najwięcej bloków naraz” 2; upuść trzeci blok na grupę dwóch.
- **Oczekiwany efekt:** podgląd i dymek „Najwyżej 2 bloki naraz – zmienisz w Ustawieniach”; blok staje zaraz po grupie, sam; nic nie jest zablokowane.
- **Nie przechodzi, gdy:** trzeci blok dołącza do grupy albo przeciągnięcie jest odrzucone.

#### R4 „Tydzień” i „3 dni” (D476, D492)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/week.spec.ts` („Bloki równoległe w „Tygodniu””), `tests/web/parallel-drop.test.ts`.
- **Jak sprawdzić:** w przyszłym tygodniu przeciągnij blok wtorku na prawą część innego bloku wtorku, potem blok środy na blok wtorku; to samo w „3 dniach”.
- **Oczekiwany efekt:** pasmo upuszczenia mówi „Równolegle z <nazwa>”; bloki stoją obok siebie w kolumnie; blok ze środy przechodzi na wtorek obok celu z linią „Przeniesiono … · Cofnij”.
- **Nie przechodzi, gdy:** blok staje po celu albo zostaje w środzie.

#### R5 Nakładające się bloki obok siebie (D476)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/parallel-drop.test.ts` (pasy), `tests/e2e/screens.spec.ts` (`data-lane`).
- **Jak sprawdzić:** w „Dziś” i „Szablonach” zobacz blok w tle (np. pranie) w czasie innego bloku i grupę równoległą.
- **Oczekiwany efekt:** nakładające się kafelki dzielą szerokość osi po równo (przy trzech i więcej bez godzin na kafelku); wąskiej kolumny tła po prawej już nie ma; reszta dnia ma całą szerokość.
- **Nie przechodzi, gdy:** kafelki się zakrywają albo blok w tle nadal stoi w wąskiej kolumnie.

#### 1.23-B.1 Start grupy i pierwszy plan (D493, D494)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/parallel-timer.test.ts`, `tests/web/bar-parallel.test.ts`.
- **Jak sprawdzić:** ułóż trzy bloki równolegle (przeciągnij dwa na trzeci), kliknij „Zacznij” na środkowym.
- **Oczekiwany efekt:** pasek pokazuje kliknięty blok z czasem i „+2 w tle”; klik w dopisek – lista dwóch bloków z „Na pierwszy plan”, wybór zmienia blok w pasku; „Dalej” na bloku z przodu kończy go i pokazuje w pasku inny blok grupy, a następny blok planu się nie zaczyna.
- **Nie przechodzi, gdy:** zaczyna się tylko kliknięty blok; dopisek liczy blok w tle spoza grupy (np. sesję); po „Dalej” pasek pokazuje „Bez bloku” albo zaczyna następny blok planu.

#### 1.23-B.2 Grupa a reszta dnia (D499)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/parallel-timer.test.ts`.
- **Jak sprawdzić:** w biegnącej grupie kliknij „Zacznij” na bloku spoza niej; potem wróć do grupy „Zacznij” na jednym z jej bloków; poczekaj na planowany koniec krótszego bloku grupy.
- **Oczekiwany efekt:** cała grupa pauzuje i stoi na osi w miejscu klikniętego bloku; po powrocie biegnie cała, kliknięty z przodu; krótszy blok o swoim końcu kończy się sam („… skończony o HH:MM (według planu, w tle grupy)” z „Cofnij”), a blok z przodu biegnie dalej.
- **Nie przechodzi, gdy:** w tle grupa biegnie dalej za blokiem spoza niej; po powrocie biegnie tylko kliknięty; krótszy blok biegnie w tle po swoim końcu.

---

### KR – kroki rutyny i ukończone bloki (1.22.0, D473, D474, D477, D479)

#### KR1 Kroki rutyny w bloku bez własnych kroków, wybór rutyny bez kopii, jedno odhaczenie z kartą i paskiem (D473, D479, D480, D481)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/routine-steps.test.ts` (karta i „Kroki ▸” paska pokazują listę dnia – wersję i odhaczenia panelu; zapis karty i paska odhacza kroki w dniu; blok szablonu i wystąpienie serii z rutyną – kroki rutyny z odhaczeniami dnia; blok zadania i blok z własnymi krokami – bez; zmiana rutyny zmienia blok bez odhaczeń, pierwsze odhaczenie zapamiętuje listę w dniu; wersja na gorsze dni i powrót z odhaczeniami; zmiana listy w panelu – własna lista bloku; linia kroku paska), `tests/web/routine-steps-axis.test.ts` (licznik na osi), `tests/fs/steps.test.ts` (pasek: „✓ Wszystkie” odhacza w dniu, „Cofnij” zdejmuje oba; ostatni krok linii kroku zapisuje rutynę; `routineVersion` z „Kroki ▸” zapisuje wersję od razu), `tests/web/bar-routine-version.test.ts` (klik wersji w „Kroki ▸” wysyła akcję), `tests/web/steps-time.test.ts` i `tests/web/new-thing.test.ts` (wybór rutyny bez kopii kroków), E2E `tests/e2e/steps-screens.spec.ts` i `tests/e2e/delete-key.spec.ts` (wybór rutyny – kroki w panelu, bez kopii w pliku), `tests/e2e/routine-steps.spec.ts` (wersja z karty przełącza panel, ptaszek panelu na karcie, ostatni na karcie kończy blok), `tests/e2e/screens.spec.ts` (karta i „Kroki ▸”). Ty: rzut oka na swoich rutynach.
- **Jak sprawdzić:** w „Dziś” kliknij blok rutyny porannej z szablonu (albo blok serii z rutyną), który nie ma własnych kroków. Jeśli rutyna ma wersję na gorsze dni, kliknij „na gorsze dni”, potem „zwykła” – w panelu, a gdy rutyna już się zaczęła, także na jej karcie w „Dziś”. Odhacz pierwszy krok w panelu, drugi na karcie. Na drugim bloku rutyny na pasku rozwiń „Kroki ▸” i kliknij w rozwinięciu „gorsze dni” (bez zapisu) – spójrz na panel i kartę; potem „Zapisz zaznaczone” albo „gorsze dni” na linii. W pustym bloku „Rutyny” wybierz rutynę z listy „Rutyna”. W „Rutynach” dopisz krok tej rutynie i wróć do „Dziś” – zobacz dzisiejszy blok i ten sam blok jutro (strzałka dnia).
- **Oczekiwany efekt:** w panelu „Kroki” stoją kroki rutyny z nazwą i czasem, na kafelku licznik „✓ 0/N”; „na gorsze dni” pokazuje kroki tej wersji, „zwykła” – znów zwykłe; wybór wersji na karcie przełącza panel i odwrotnie, a klik wersji w „Kroki ▸” na pasku przełącza panel i kartę od razu (D481); ptaszek w panelu widać od razu na karcie, ptaszek na karcie – w panelu (licznik „✓ 1/N” na kafelku i w panelu, na pasku pulpitu – następny krok, gdy blok biegnie); po odhaczeniu wszystkich kroków (gdziekolwiek) karta znika, a linia rutyny na pasku też; „Kroki ▸” na pasku zaczyna od kroków odhaczonych w panelu, a „Zapisz zaznaczone” i „gorsze dni” odhaczają je w panelu; po dopisaniu kroku w „Rutynach” dzisiejszy blok (z odhaczonym krokiem) ma dawną listę, a jutrzejszy – z nowym krokiem; blok, w którym wybrałeś rutynę z listy, pokazuje jej kroki i też idzie za jej zmianą (D480), a blok z listą skopiowaną w 1.20–1.21 zostaje ze swoją.
- **Nie przechodzi, gdy:** blok rutyny bez kroków pokazuje pustą listę; przełącznik wersji niczego nie zmienia, jest przy rutynie bez wersji na gorsze dni albo karta i panel pokazują różne wersje; ptaszek na karcie nie pojawia się w panelu (albo odwrotnie); karta zostaje po odhaczeniu wszystkich kroków; wybór rutyny z listy kopiuje kroki do bloku (zmiana rutyny go nie zmienia) albo zmienia listę bloku z 1.20–1.21; klik wersji w „Kroki ▸” nie przełącza panelu; odhaczenie zmienia blok w szablonie albo w serii (inne dni); zmiana rutyny zmienia dzisiejszy blok z odhaczonym krokiem albo nie zmienia jutrzejszego; blok zadania „Spraw” dostaje kroki rutyny.

#### KR2 Ostatni krok kończy blok (D474)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/steps.test.ts` („Sprawy”: ostatni krok zadania kończy jego blok), `tests/fs/steps.test.ts` (pasek: konflikt odhaczeń – blok się nie kończy; „Cofnij” po starcie innego bloku – nic nie cofa; „Cofnij” w trakcie zapisu – nic), `tests/unit/engine/routine-steps.test.ts` (ostatni nieodhaczony krok; `stepsFinish` – biegnący i zapauzowany blok kończy się jako skończony, niezaczęty – nic; „Cofnij” – biegnie dalej, odmowa po starcie innego bloku), E2E `tests/e2e/routine-steps.spec.ts` (panel – dymek i „Cofnij”), `tests/e2e/steps.spec.ts` (pasek pulpitu i pasek okna – linia „Skończono · Cofnij”).
- **Jak sprawdzić:** zacznij blok z dwoma krokami (rutyna albo własne kroki); odhacz oba w panelu; kliknij „Cofnij” w dymku. Zacznij inny blok z krokami i odhacz ostatni krok na pasku pulpitu; kliknij „Cofnij” na pasku. Zacznij blok zadania ze „Spraw” i odhacz jego ostatni krok na stronie „Sprawy”. Odhacz wszystkie kroki bloku bez rutyny, który jeszcze się nie zaczął, i bloku rutyny, który się nie zaczął. Na karcie zaczętej rutyny kliknij „✓ Wszystkie”, potem „Cofnij”.
- **Oczekiwany efekt:** po ostatnim ptaszku blok kończy się w tej chwili: w oknie dymek „Skończono: <nazwa> · Cofnij”, na pasku linia „Skończono: <nazwa> · Cofnij” (ok. minuty); „Cofnij” – blok biegnie dalej, krok zostaje odhaczony, pasek mówi „Wszystkie kroki ✓”; blok niezaczęty się nie kończy – bez rutyny nic nie mówi, rutyna mówi „Zapisano: <nazwa> (zwykła) – N z N · Cofnij” i jej karta znika; „✓ Wszystkie” na karcie odhacza wszystkie kroki w panelu i kończy biegnący blok, a „Cofnij” zdejmuje odhaczenia, wraca karta i blok biegnie dalej.
- **Nie przechodzi, gdy:** po ostatnim kroku blok dalej biegnie; kończy się już po przedostatnim; „Cofnij” nie wznawia bloku albo odznacza krok; blok niezaczęty zaczyna się albo kończy; aplikacja czegoś odmawia albo blokuje.

### 1.22-B – bloki bez komputera i zamiana przy „Zacznij” (1.22.0, D475, D478, D485–D490)

#### 1.22-B.1 Zamiana przy „Zacznij” (D478, D485)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/timer-1-22.test.ts`, `tests/web/swap-axis.test.ts`.
- **Jak sprawdzić:** w „Dziś” zacznij blok A (np. 09:00, 60 min), po 20 min kliknij „Zacznij” na bloku C zaplanowanym później (np. 11:00).
- **Oczekiwany efekt:** C biegnie od teraz; A zostaje na osi o 11:00 z resztą długości (40 min), bez „biegnie”; po C „Dalej” idzie po planie i dochodzi do A, które się wznawia.
- **Nie przechodzi, gdy:** A znika z osi albo jest „skończony”; A stoi zaraz po C zamiast o 11:00; pasek od razu pokazuje kropkę przy „Wznów: A”.

### I – intuicyjność (1.21.0, D468–D472)

#### I1 „Cofnij” zamknięcia dnia rano (D468)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/fs/close-undo.test.ts`, `tests/web/unclosed-undo.test.ts`.
- **Jak sprawdzić:** rano przy „Niezamkniętych dniach” kliknij „Wolne” przy jednym dniu, potem „Cofnij” w dymku; zamknij go „Nie pamiętam” i zostaw.
- **Oczekiwany efekt:** dymek „Zamknięto <dzień>: wolny · Cofnij”; po „Cofnij” dzień wraca na listę; po drugim zamknięciu dzień znika i nie wraca.
- **Nie przechodzi, gdy:** brak dymka; „Cofnij” nie przywraca dnia albo zmienia inny dzień.

#### I2 „Szukaj · Ctrl K” w menu (D469)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/side-menu-search.test.ts`.
- **Jak sprawdzić:** kliknij „Szukaj” u dołu menu bocznego.
- **Oczekiwany efekt:** otwiera się ta sama wyszukiwarka co po Ctrl K; skróty Ctrl+cyfra ekranów bez zmian.
- **Nie przechodzi, gdy:** pozycji nie ma albo zmienia kolejność ekranów.

#### I4 Pokój – „Otwórz Ustawienia” (D471) i statystyki – „zamrożone” (D472)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/room-off.test.ts`, `tests/web/stats-view.test.ts`.
- **Jak sprawdzić:** wyłącz grę, otwórz „Pokój” i kliknij przycisk; otwórz „Statystyki”.
- **Oczekiwany efekt:** przycisk otwiera Ustawienia na sekcji „Moduły”; nota nad statystykami mówi, kiedy dzień się zamraża.
- **Nie przechodzi, gdy:** przycisk prowadzi gdzie indziej; nota bez wyjaśnienia.

#### I5 Klik osi „Dziś” nic nie tworzy (D496)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/axis-click.test.ts`, `tests/e2e/block-autosave.spec.ts`.
- **Jak sprawdzić:** w „Dziś” kliknij w puste miejsce osi; potem przeciągnij po niej 10:00–11:00; w „Szablonach” kliknij w pustą oś.
- **Oczekiwany efekt:** klik w „Dziś” nic nie otwiera; przeciągnięcie daje szkic i blok; w „Szablonach” klik dalej dodaje blok.
- **Nie przechodzi, gdy:** klik w „Dziś” otwiera panel albo kafelek szkicu; przeciągnięcie przestało tworzyć blok.

---

### U – uwagi po 1.19.0 (1.20.0, D460–D467)

#### U2 i U7 Nowy blok zapisuje się sam, szkic na osi (D461, D466)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/e2e/block-autosave.spec.ts`, `tests/web/block-end.test.ts`.
- **Jak sprawdzić:** w „Dziś” przeciągnij po pustej osi 10:00–11:30, wpisz nazwę i kliknij w tytuł dnia. Kliknij raz w pustą oś i od razu w tytuł dnia. Kliknij „+ Blok”, wpisz początek 20:00, Enter, a potem „Cofnij” w dymku. W „Tygodniu” przeciągnij przez dwa dni i kliknij obok okienka.
- **Oczekiwany efekt:** po puszczeniu myszy na osi stoi kafelek z przerywaną ramką i godzinami; blok zapisuje się bez „Dodaj”, z dymkiem „Dodano blok · Cofnij”; samo kliknięcie osi i kliknięcie obok nie zostawia bloku; „+ Blok” zapisuje się przy pierwszym polu; „Cofnij” zdejmuje blok; w „Tygodniu” dwa bloki i „Dodano 2 bloki · Cofnij”.
- **Nie przechodzi, gdy:** przycisk „Dodaj” dalej jest; wpisane pole ginie po zapisie; przypadkowe kliknięcie osi tworzy blok; kafelka szkicu nie widać albo nie idzie za polami panelu.

#### U5 Pole „Koniec” (D464)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/block-end.test.ts`, `tests/web/block-end.test.ts`, `tests/unit/engine/case-block-length.test.ts`.
- **Jak sprawdzić:** w panelu bloku 22:00 wpisz koniec 9:00; w bloku 9:00 wpisz koniec 10:30, potem długość 45 min; obejrzyj blok „po bloku”; w Sprawach przy „Postaw na osi” wpisz koniec.
- **Oczekiwany efekt:** 22:00 → 9:00 daje 11 h i „+1 dzień”; koniec 10:30 daje 1 h 30 min, długość 45 min daje koniec 9:45; blok „po bloku” pokazuje „ok. HH:MM”; w Sprawach początek zostaje, zmienia się długość bloku.
- **Nie przechodzi, gdy:** zmiana końca przesuwa początek; koniec przed początkiem jest odrzucany zamiast następnej doby; w którymś formularzu z godziną początku nie ma „Końca”.

#### U1 Kroki z rutyny i czas kroku (D460)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/steps-time.test.ts`, `tests/web/steps-time.test.ts`.
- **Jak sprawdzić:** w bloku kategorii rutyn wybierz rutynę z kilkoma krokami; dodaj krok z czasem i bez; ustaw kroki dłuższe niż blok; zmień rutynę w definicji i obejrzyj zaplanowany blok.
- **Oczekiwany efekt:** kroki rutyny są w „Krokach” z nazwami i czasami; napis „kroki: X min z Y”; ostrzeżenie, gdy kroki trwają dłużej niż blok, długość bloku się nie zmienia; zmiana definicji rutyny nie rusza zaplanowanego bloku.
- **Nie przechodzi, gdy:** kroki się nie kopiują; czas kroku ginie po ponownym otwarciu; długość bloku zmienia się od kroków.

#### U6 Powtarzanie zadań (D465)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/unit/engine/cases-repeat.test.ts`, `tests/web/cases-repeat.test.ts`, `tests/fs/cases-repeat.test.ts`.
- **Jak sprawdzić:** zadanie z „Wykonać” na dziś, „Powtarzaj” co tydzień w poniedziałek i czwartek, „Zapisz powtarzanie”; odhacz je; „Cofnij”; odhacz znowu. Drugie zadanie bez dat – codziennie, koniec po 2 razach.
- **Oczekiwany efekt:** po odhaczeniu dymek „Następne: …” i nowe zadanie z najbliższym dniem zasady, kroki nieodhaczone; „Cofnij” zdejmuje oba skutki; zadanie „po 2 razach” po drugim odhaczeniu nie ma następnego.
- **Nie przechodzi, gdy:** następne nie powstaje albo powstaje dwa razy (także na dwóch komputerach); data następnego jest w przeszłości.

#### U3 Del z potwierdzeniem (D462)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/delete-key.test.ts`, `tests/e2e/delete-key.spec.ts`.
- **Jak sprawdzić:** kliknij blok w „Dziś” i wciśnij Del; Esc; znowu Del i Enter, potem „Cofnij”. To samo na sprawie, kroku, załączniku, rutynie, wydarzeniu całodniowym. Del w polu nazwy. Del na bloku serii. Klik w blok w „Tygodniu”, potem Del.
- **Oczekiwany efekt:** okno „Usunąć „…”?” na środku, Enter usuwa, Esc nic nie robi; po usunięciu „Cofnij”; blok z szablonu – „Odwołać „…” na ten dzień?”; blok serii – pytanie o zakres zamiast drugiego okna; w polu tekstowym Del kasuje tylko tekst; klik w blok „Tygodnia” otwiera „Dziś” z zaznaczonym blokiem.
- **Nie przechodzi, gdy:** Del usuwa bez pytania; Del w polu usuwa element; po usunięciu nie ma „Cofnij”.

#### U4 „+ Nowa…” w listach bloku (D463)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/new-thing.test.ts`, `tests/e2e/delete-key.spec.ts` (rutyna).
- **Jak sprawdzić:** w panelu bloku rutyn wybierz „+ Nowa…” w „Rutynie”, wpisz nazwę i dwa kroki, zapisz; w „Kategorii” „+ Nowa…”; w „Wariancie” (kategoria z wariantami) „+ Nowa…”; raz zamknij okno Esc.
- **Oczekiwany efekt:** okno na środku w stylu aplikacji; po zapisie nowa rutyna, kategoria, wariant jest od razu wybrana w bloku (rutyna z krokami i długością) i widać ją w „Rutynach” albo Ustawieniach; Esc nic nie zmienia.
- **Nie przechodzi, gdy:** okno nie jest na środku; po zapisie trzeba wybrać rzecz ręcznie; Esc coś zapisuje.

### SNT2 – kalendarze jako warstwy (1.18.0)

#### SNT2.1 Ustawienia → „Kalendarze”: dodawanie do 12, nazwa, kolor, usuwanie z „Cofnij”; „Moje” nie do usunięcia (1.18.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/calendars-settings.test.ts` (na początku tylko „Moje”, bez „Usuń”; dodanie – nazwa z pola, kolor z palety, pole się czyści; pusta nazwa nic nie dodaje; przy 12 kalendarzach „Dodaj” i pole wyłączone z podpowiedzią; zmiana koloru; usunięcie z „Cofnij”, toast mówi też o wydarzeniach całodniowych; „Cofnij” przy 12 kalendarzach odmawia), `tests/unit/calendars.test.ts` (limit 12; zmiana nazwy i koloru „Moje”; „Moje” nie da się usunąć; usunięcie przenosi kategorie do „Moje”). Ty: rzut oka.
- **Jak sprawdzić:** w Ustawieniach dodaj kalendarz „Praca” z innym kolorem. Zmień jego nazwę i kolor. Dodaj kolejne do dwunastu i zobacz przycisk „Dodaj” (wyłączony, z podpowiedzią). Usuń „Praca” i kliknij „Cofnij” w toaście. Przy „Moje” sprawdź, że nie ma „Usuń”, a nazwę da się zmienić.
- **Oczekiwany efekt:** lista kalendarzy zaczyna się od „Moje” (bez „Usuń”); dodanie: nazwa z pola, kolor z palety, wiersz na liście, pole się czyści; od 12 kalendarzy „Dodaj” wyłączone z podpowiedzią; usunięcie kalendarza oddaje jego kategorie i wydarzenia do „Moje”, toast mówi, ile ich było; „Cofnij” przywraca kalendarz na jego miejsce razem z kategoriami; „Moje” można przemianować i przekolorować, nie usunąć (D419, D425).
- **Nie przechodzi, gdy:** przy „Moje” jest „Usuń”; przy dwunastu kalendarzach da się dodać kolejny; po usunięciu kategorie albo wydarzenia nie wracają do „Moje”; toast nie mówi, ile ich było; „Cofnij” nie przywraca kalendarza na jego miejsce albo odmawia bez powodu.

#### SNT2.2 Kategoria i wydarzenie całodniowe w kalendarzu – pole „Kalendarz” przy dwóch kalendarzach lub więcej (1.18.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/calendars-settings.test.ts` („wybór w wierszu kategorii: przenosi ją do kalendarza i z powrotem do „Moje””), `tests/web/calendars-allday-card.test.ts` (przy jednym kalendarzu pola nie ma; przy dwóch – lista, domyślnie „Moje”, wybór zapisuje kalendarz, powrót do „Moje”; wydarzenie w kalendarzu, którego już nie ma, pokazuje „Moje”), `tests/web/calendars-records.test.ts` (nazwa kalendarza w tekstach rekordu), `tests/unit/calendars.test.ts` (kategoria w kalendarzu; zniknięty kalendarz – „Moje”; wydarzenie całodniowe bez kalendarza – „Moje”), `tests/fs/calendars.test.ts` (kategoria przypisana do kalendarza usuniętego na drugim komputerze czyta się jako „Moje”). Ty: rzut oka.
- **Jak sprawdzić:** zanim dodasz drugi kalendarz, otwórz kartę wydarzenia całodniowego – pola „Kalendarz” nie ma. Dodaj kalendarz „Praca”. W wierszu kategorii „Inne obowiązki” w Ustawieniach wybierz „Praca”, potem z powrotem „Moje”. Otwórz wydarzenie całodniowe, zmień „Kalendarz” na „Praca” i zapisz.
- **Oczekiwany efekt:** kategoria należy do jednego kalendarza (domyślnie „Moje”); blok trafia do kalendarza przez swoją kategorię; wydarzenie całodniowe ma pole „Kalendarz” (domyślnie „Moje”); pole jest tylko przy dwóch kalendarzach lub więcej; wybór działa od razu; koszt i budżet pracy nie zmieniają się przez przypisanie (D419, D425).
- **Nie przechodzi, gdy:** pole „Kalendarz” jest przy jednym kalendarzu; po zapisaniu wybranego kalendarza wydarzenie wraca do „Moje”; przypisanie kategorii zmienia koszt albo budżet pracy dnia; kategoria przypisana do usuniętego kalendarza pokazuje nazwę zamiast „Moje”.

#### SNT2.3 Żetony nad widokami – odznaczenie chowa bloki i wydarzenia, „ukryte: N”, zapamiętane na tym komputerze (1.18.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/calendars-chips.test.ts` (po jednym żetonie na kalendarz, w kolejności i z kolorem; klik wyłącza i włącza; „ukryte: N” tylko gdy coś ukryte; jeden kalendarz – żetonów nie ma; wybór wraca po ponownym uruchomieniu okna; zapamiętane ukrycie przy jednym kalendarzu nic nie chowa), `tests/web/calendars-views.test.ts` (żetony nad siatką „Tygodnia”; „Tydzień”, „3 dni”, „Agenda”, miesiąc chowają swoje bloki i liczą „ukryte”; „ukryte: N” w „Tygodniu” liczy cały tydzień; oś „Dziś” ma te same godziny co bez ukrycia), `tests/e2e/calendars.spec.ts` (żetony nad „Dziś” i „Tygodniem”; po restarcie okna nadal odznaczony; zaznaczony – blok wraca), `tests/unit/calendars.test.ts` (odznaczony kalendarz ukrywa tylko swoje bloki, licznik „ukryte: N”). Ty: rzut oka.
- **Jak sprawdzić:** bez drugiego kalendarza sprawdź „Dziś”, „Tydzień”, „3 dni”, „Agendę” i „Kalendarz” (miesiąc) – żetonów nie ma. Dodaj kalendarz „Praca” z kategorią, która ma blok na dziś (SNT2.2). Żetony pojawiają się nad każdym z tych widoków, ten sam wybór we wszystkich. Odznacz „Praca”: blok znika z osi „Dziś” i z kolumny „Tygodnia”, pojawia się „ukryte: N”. Zamknij i otwórz okno. Zaznacz „Praca” ponownie.
- **Oczekiwany efekt:** nad widokami („Dziś”, „Tydzień”, „3 dni”, „Agenda”, miesiąc w „Kalendarzu”) jest po jednym żetonie na kalendarz, w kolejności z Ustawień, z kolorem; odznaczony kalendarz chowa swoje bloki i wydarzenia całodniowe; obok widoku „ukryte: N” (tylko gdy N > 0); przy jednym kalendarzu żetonów nie ma i nic nie jest ukryte; wybór zapamiętany na tym komputerze – po ponownym otwarciu okna zostaje; oś „Dziś” ma te same godziny co bez ukrycia; w „Agendzie” dzień, któremu ukrycie zabrało wszystko, pisze „ukryte: N” zamiast „nic” (D419, D427, D428).
- **Nie przechodzi, gdy:** przy jednym kalendarzu jest żeton albo „ukryte”; odznaczony kalendarz zostaje w widoku; po restarcie okna wraca zaznaczony; „ukryte: N” w „Tygodniu” liczy tylko jeden dzień; oś „Dziś” skraca się albo rozszerza przy ukryciu; w „Agendzie” dzień z samymi ukrytymi pisze „nic”.

#### SNT2.5 Ctrl K: wynik z ukrytego kalendarza otwiera się z podpisem „z ukrytego kalendarza <nazwa>”; zwykła karta zamyka się po odznaczeniu (1.18.0)
- [x] Odebrane 22.12.2026 – odbiór maszynowy (T6267, D1093)
- **Automatycznie:** `tests/web/calendars-views.test.ts` („wynik Ctrl K z ukrytego kalendarza: karta się otwiera, pasek wydarzenia z podpisem, nie liczy się do „ukryte”; po zamknięciu karty znika”; „otwarta karta wydarzenia zamyka się, gdy odznaczysz jego kalendarz”; „karta widocznego kalendarza zostaje, gdy odznaczysz inny”), `tests/e2e/calendars.spec.ts` (Ctrl K na bloku z ukrytego kalendarza: podpis „z ukrytego kalendarza Praca”; po zamknięciu panelu blok znika z osi). Ty: rzut oka.
- **Jak sprawdzić:** ukryj „Praca” z blokiem na dziś i wydarzeniem całodniowym. Naciśnij Ctrl K, wpisz tytuł bloku z „Praca”, Enter: zobacz panel bloku z podpisem „z ukrytego kalendarza Praca” i kafelek na osi z tym samym podpisem; żeton „Praca” dalej odznaczony. Zamknij panel – blok znika z osi. Ctrl K na wydarzeniu z „Praca” otwiera kartę; odznacz „Praca” przy otwartej karcie – karta się zamyka. Otwórz kartę wydarzenia z „Dom” i odznacz „Praca” – karta zostaje.
- **Oczekiwany efekt:** wynik Ctrl K z ukrytego kalendarza (blok albo wydarzenie) otwiera się mimo ukrycia: panel bloku albo karta wydarzenia; na osi jest kafelek albo pasek z podpisem „z ukrytego kalendarza <nazwa>”, dopóki panel albo karta są otwarte; nie liczy się do „ukryte: N”; żetony bez zmian; po zamknięciu znów ukryty; zwykła karta wydarzenia zamyka się po odznaczeniu jej kalendarza, a karta z widocznego kalendarza zostaje (D427).
- **Nie przechodzi, gdy:** wynik Ctrl K z ukrytego kalendarza nie otwiera się albo nie ma podpisu; żeton zmienia stan po Ctrl K; po zamknięciu panelu blok zostaje na osi; zwykła karta zostaje po odznaczeniu jej kalendarza; wynik Ctrl K liczy się do „ukryte”.

### E5 – logika E5 (prośby w dniu i warianty pod spodem)

#### E5.2 Pasek bez zmian względem 0.4.0 (0.5.0)
- [x] Nie dotyczy od 0.11.0 (28.10.2026) – pasek zmienia się celowo, odbiór w E5b.1–E5b.6
- **Automatycznie:** widok paska `tests/unit/engine/widget-view.test.ts`, pasek w oknie i panelu `tests/e2e/screens.spec.ts` („timer E4a/E4b”). Ty: rzut oka.
- **Jak sprawdzić:** na 0.5.0 przejdź E4b.1–E4b.3.
- **Oczekiwany efekt:** pasek u góry okna, panel ikony i pasek pulpitu wyglądają i działają dokładnie jak w 0.4.0 – w tej
  wersji nic w nich nie przybywa.
- **Nie przechodzi, gdy:**
  - coś, co działało na 0.4.0, przestało działać (np. Pauza nie zatrzymuje odliczania, ikona straciła kolor);
  - w pasku są już przyciski próśb albo znacznik wariantów (mają przyjść dopiero w następnej wersji);
  - pasek pokazuje „Wznów · Zaparkuj”, choć niczego nie pauzowałeś i nie było „Odcinam się”.

### E6a – logika E6, część 1 (czas do wyjaśnienia, rytuał pod spodem)

#### E6a.4 W oknie nic nowego (0.6.0)
- [x] Nie dotyczy od 0.12.0 (29.10.2026) – rytuał i niezamknięte dni pojawiają się celowo, odbiór w E6c.1–E6c.5
- **Automatycznie:** ekrany i pasek sprawdzają `tests/e2e/screens.spec.ts` i `widget-view.test.ts`. Ty: rzut oka.
- **Jak sprawdzić:** przejrzyj okno główne, pasek i panel ikony jak zwykle, także rano po wczorajszym dniu.
- **Oczekiwany efekt:** wszystko jak w 0.5.0; nigdzie nie ma ekranu rytuału ani pytań o niezamknięte dni.
- **Nie przechodzi, gdy:**
  - rano pojawia się lista niezamkniętych dni albo pytanie „Jak zapisano”;
  - coś z list E4b albo E5 działa inaczej niż wcześniej.
