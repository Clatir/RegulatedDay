# Regulated Day — specyfikacja

Wersja do repozytorium (D279): bez rozdziału „Potrzeby z wywiadu”; pełna wersja jest w dokumencie poza repozytorium.

## Werdykt i cel

**Budować.** Regulated Day to hamulec dnia w dwóch walutach: czasie i energii. Pokazuje budżet, chroni odpoczynek i zawczasu podsuwa decyzję, zanim dzień się przeleje.

Problemem nie jest brak planu ani napędu. Zadania dochodzą w trakcie dnia, przeciążenie jest widoczne, a praca trwa dalej. Prośby domowe, przełączanie kontekstu i wieczorne projekty zjadają czas i zasoby niezauważenie. Google Calendar i Notion nie wiedzą, ile już dziś zużyto, więc tego nie rozwiążą.

Wersja 1.0 działa samodzielnie na Windows, bez integracji i bez sieci poza aktualizacjami. Silnik i format danych są od początku przenośne, żeby późniejszy port na telefon nie wymagał przepisywania.

Specyfikacja przeszła audyt na podstawie historii ICTTJ (265 commitów, audyt około 90 niespójności) i FI (77 commitów,
przegląd ze 129 błędami). Wnioski są wpisane w odpowiednie rozdziały, a decyzje mają numery w rejestrze na końcu. Osobne
rundy wywiadu (D72–D99) dodały zasadę nadrzędną: aplikacja ostrzega, odradza i sugeruje, ale nigdy nie kontroluje. Trzy
niezależne przeglądy wersji 5 dały Twoje decyzje D100–D122 i poprawki techniczne T67–T93, trzy przeglądy wersji 6
decyzje D123–D142 i poprawki T94–T121, trzy przeglądy wersji 7 decyzje D143–D154 i poprawki T122–T167, trzy przeglądy
wersji 8 decyzje D155–D162 i poprawki T168–T211, trzy przeglądy wersji 9 decyzje D163–D170 i poprawki T212–T237, trzy
przeglądy wersji 10 decyzje D171–D174 i poprawki T238–T256, trzy przeglądy wersji 11 decyzje D175–D178 i poprawki
T257–T270, trzy przeglądy wersji 12 decyzje D179–D182 i poprawki T271–T279, trzy przeglądy wersji 13 decyzje D183–D186 i
poprawki T280–T288, trzy przeglądy wersji 14 decyzje D187–D190 i poprawki T289–T296, cztery przeglądy wersji 15 (także
przegląd założeń bez Twojej decyzji) decyzje D191–D201 i poprawki T297–T305, cztery przeglądy wersji 16 decyzje
D202–D216 i poprawki T306–T314, cztery przeglądy wersji 17 decyzje D217–D224 i poprawki T315–T323, cztery przeglądy
wersji 18 decyzje D225–D230 i poprawki T324–T332, cztery przeglądy wersji 19 decyzje D231–D237 i poprawki T333–T337,
cztery przeglądy wersji 20 decyzje D238–D242 i poprawki T338–T342, cztery przeglądy wersji 21 decyzje D243–D248 i
poprawki T343–T349, cztery przeglądy wersji 22 decyzje D249–D253 i poprawki T350–T355, cztery przeglądy wersji 23
decyzje D254–D259 i poprawki T356–T362, cztery przeglądy wersji 24 decyzje D260–D263 i poprawki T363–T369, cztery
przeglądy wersji 25 decyzje D264–D270 i poprawki T370–T376, cztery przeglądy wersji 26 decyzje D271–D274 i poprawki
T377–T382, cztery przeglądy wersji 27 decyzje D275–D278 i poprawki T383–T385, a przegląd zmian wersji 28 i pytania przed
etapem E0 decyzje D279–D282 i poprawki T386–T387.

## Zasady projektowe

Ton jest ciepły, a koszt każdej decyzji jest zawsze widoczny. Aplikacja nie decyduje za Ciebie, ale żadne przekroczenie nie przechodzi niezauważone, bo samo przypomnienie przegrywa z mechanizmem „widzę, ale ciągnę”.

1. **Sugeruje, nigdy nie kontroluje.** Aplikacja ostrzega, odradza i proponuje, ale niczego twardo nie blokuje i nie decyduje za Ciebie. Każde działanie, które wykonuje sama, jest widoczne i ma „Cofnij”; nieliczne wyjątki, jak instalacja aktualizacji, są tylko informacją (rozdział Timer).
2. **Wymiana zamiast dokładania.** Nowy blok pracy, który nie mieści się przed granicą albo w budżecie, dostaje propozycję wymiany obok równorzędnego „Dodaj bez wymiany” z widocznym kosztem.
3. **Przekroczenie ma jawny koszt.** Każda minuta pracy po granicy zmniejsza pulę projektów (bez wyjątku dla wieczornego bloku – drugiej zmiany nie ma, D467). Gdy puli brak albo minęło maksimum granicy, przekroczenie wymaga drugiego potwierdzenia jako mocniejszego ostrzeżenia; przy pustej puli minuty potwierdzone z góry przesuwają porę snu (D253), najwyżej o 2 h. Twardy koniec projektów chroni minimum regeneracji; gdy regeneracja dnia go nie osiągnie, przepada nagroda za regenerację.
4. **Dwie waluty: czas i energia.** Plan pokazuje prognozę obu. Energię aplikacja wylicza z objawów i sygnałów, nie z samooceny. Przy planowaniu tylko ostrzega; gdy pula realnie spadnie do rezerwy, proponuje regenerację i lżejszy wariant dnia.
5. **Praca, życie, wolne.** Tylko praca wyznacza granicę. Posiłki, rutyny, opieka i prośby zajmują czas, ale nigdy nie są przedłużeniem.
6. **Pełna widoczność, zero kar.** Niezrobione rzeczy widać wyraźnie, ale nie świecą na czerwono i nie zabierają punktów.
7. **Minimum bodźców.** Tylko ciemny motyw z suwakiem jasności, ciepłe barwy, ostrzeżenia wizualne (dźwięk opcjonalny), mało rzeczy na ekranie naraz. Po sygnale przeciążenia aplikacja jednym kliknięciem proponuje tryb, w którym pytania czekają; sama go nie włącza. Sesja tradingowa i zajęcia na żywo są nietykalne: nic nie otwiera okien nad platformą ani nad zajęciami, a nad oknami innych aplikacji nie ma niczego z aplikacji poza kilkoma powiadomieniami Windows (D229, D230).
8. **Mało obsługi.** 10–15 minut dziennie: plan poranny z pytaniami o objawy, kliknięcia w pasku i ikonie przy zegarze, rytuał zamknięcia.
9. **Uczy się z rzeczywistości.** Realny czas, sygnały i odczuwany koszt korygują kolejne szacunki zamiast oceniać.
10. **Jedna definicja każdej reguły.** Dzień, „teraz”, komputer prowadzący, cisza, budżet, koszt, trafność i ocena dnia są liczone jedną funkcją, której używają widok dnia, widget, powiadomienia i gra. Rozjazd definicji był główną przyczyną poprawek w ICTTJ i FI.

&#91;embedded content: pętla dnia · 8 kroków, 1 decyzja\]

Nowy blok pracy, który wychodzi poza granicę albo budżet pracy, dostaje propozycję wymiany, a przedłużenie zawsze pokazuje koszt: najpierw pula projektów, a gdy jej zabraknie, późniejsza pora snu.

## Model dnia

Każda funkcja korzysta z tych samych definicji dnia i czasu; nie ma drugiego sposobu liczenia. W ICTTJ pytanie „jaki to dzień” poprawiano sześć razy, bo moduły liczyły je inaczej.

**Dzień i czas**

- Dzień logiczny trwa od 04:00 do 04:00 czasu polskiego. Praca po północy należy do poprzedniego dnia. Tydzień, passa i kaseta liczą się w dniach logicznych, od poniedziałku.
- Chwile zapisywane są w UTC, a wyświetlane w strefie Europe/Warsaw, w formacie 24-godzinnym i z datą „21.10.2026”. Godzina 00:00–03:59 wpisana w dniu logicznym oznacza następną datę kalendarzową; pole pokazuje „+1”.
- W dniu zmiany czasu godzina podwójna (25.10.2026, 02:00–02:59) oznacza przy wpisywaniu pierwszą z nich, z wyborem drugiej, a godzina nieistniejąca (28.03.2027, 02:00–02:59) jest odrzucana z komunikatem.
- Timer liczy różnicę znaczników czasu, nie tyknięcia. Ujemny czas po skoku zegara jest obcinany do zera i zapisywany w logu.
- Dzień tworzy jedna deterministyczna funkcja: o 04:00, a gdy żaden komputer wtedy nie działa, przy pierwszym
  uruchomieniu. Tworzy go tylko komputer prowadzący. Bierze szablon i ustawienia obowiązujące dla tej daty, zapisuje ich
  migawkę i dokłada Twoje wcześniejsze zmiany tego dnia. Dzięki temu alerty bloków stałych działają także bez planu
  porannego. Gdy później dotrze wersja rd.json zapisana przed utworzeniem dnia, migawka jest wydawana ponownie jako
  działanie automatyczne z „Cofnij”, jeśli żadna minuta nie jest jeszcze sklasyfikowana; inaczej pasek proponuje
  zastosowanie jej od teraz, jak zmianę „od dziś”.
- Przyszłe dni przechowują tylko Twoje zmiany: bloki przeniesione, skopiowane i dopisane w szkicu jutra. Dni, w których nie działał żaden komputer, powstają przy najbliższym uruchomieniu i trafiają do niezamkniętych dni.
- **Dzień bez obecności** to dzień, w którym na żadnym komputerze nie było Twojej obecności przy komputerze (rozdział Timer) ani Twojego działania na telefonie (D822); każdy komputer i telefon zapisuje w logu dnia zdarzenie „pierwsza obecność dnia”, więc wynika to z logów. Działanie na telefonie nie liczy się do energii ani regeneracji. Taki dzień czeka w niezamkniętych dniach na Twoją odpowiedź, a jeśli jej nie dasz, zamraża się jako „wolne”, na każdej ścieżce zamrażania. Nie dotyczy to dnia zjazdu stacjonarnego, którego plan potwierdza się sam.

**Typy dni i szablony**

- Sześć typów: zwykły, weekend, zjazd stacjonarny, zjazd zdalny, regeneracyjny i wolne. Każdy ma budżet pracy, maksimum granicy, godzinę pobudki, porę snu, minimum regeneracji, dzienny limit projektów i warstwę sesji; wartości domyślne są w tabeli w rozdziale Dane.
- **Wolne** to dzień wyjazdu, choroby albo urlopu: bez planu, przypomnień i pytań, poza grą. Oznaczasz go wcześniej w kalendarzu albo po fakcie, w niezamkniętych dniach.
- Bazowa pora snu to wcześniejsza z dwóch godzin: pora snu typu dnia albo pobudka następnego dnia minus docelowy sen (domyślnie 8 h). Przy pobudce o 06:00 pora snu wypada więc najpóźniej o 22:00.
- Pobudkę możesz ustawić osobno dla wybranego dnia, w planie albo w kalendarzu. Poranna rutyna i bloki zaplanowane przed
  pierwszym blokiem stałym (w dniu bez bloków stałych: wszystkie bloki elastyczne) przesuwają się o różnicę między
  pobudką dnia a pobudką z szablonu, także w tygodniu przesunięcia sesji; bloki stałe zostają na swoich godzinach, a
  plan pokazuje kolizje. Bloki, które sam dodałeś albo zmieniłeś na ten dzień, przesuwają się razem z pobudką tak samo,
  ale tylko raz, w chwili zmiany pobudki, jednym zapisem z „Cofnij” (D334); blok dodany po zmianie już się nie przesuwa.
  Pobudka ustawiona ręcznie dla dnia wygrywa z przesunięciem o 1 h. Przypomnienie, które wypadłoby przed pobudką,
  pokazuje się w chwili pobudki.
- Pobudka następnego dnia jest czytana na bieżąco: zmiana jutrzejszego typu, jutrzejszej pobudki albo ustawień od jutra
  od razu przelicza dzisiejszą porę snu, twardy koniec i pulę. Przeliczona pora snu nigdy nie wypada wcześniej niż
  chwila zmiany, regeneracja już zebrana zostaje, a minuty już sklasyfikowane się nie zmieniają. Gdy przeliczenie skraca
  wieczór, nagroda za regenerację wymaga najwyżej regeneracji możliwej do zebrania w chwili zmiany (jak przy
  przełączeniu na dzień regeneracyjny), a minimum dnia zostaje celem w planie, z którego liczą się twardy koniec i pula.
  Te same reguły (pora snu nie wcześniej niż chwila zmiany, nagroda według regeneracji możliwej do zebrania, linia z
  „Cofnij”) dotyczą każdej zmiany, która skraca dzisiejszy wieczór, także zmiany typu dnia i ustawień od dziś. Gdy
  efektywna pora snu nadejdzie, zmiany jutrzejszego dnia już jej nie przesuwają. Każde przeliczenie jest zdarzeniem w
  logu. Zmiana, która przesuwa dzisiejszą porę snu na mniej niż 30 min od teraz, pokazuje w pasku jedną linię z
  „Cofnij”; cofnięcie w ciągu 15 min przywraca poprzedni stan dnia w całości. Edycja, która w tym czasie przywraca
  poprzednią wartość, działa jak to „Cofnij”. Przesunięcie pobudki w tygodniu przesunięcia sesji nie zmienia pory snu
  dnia wcześniej.
- Szablon wybierany jest według typu i dnia tygodnia, z szablonem domyślnym typu jako zapasem, bo np. wtorek i czwartek mają inne wykłady. Szablon może od wskazanej daty nadpisać budżet pracy i maksimum granicy swojego typu.
- Szablon dnia zwykłego jest domyślnie pusty, a szablon soboty ma analizę 9:00–10:00 – zwykły elastyczny blok swojej
  kategorii. Bloki nie mają oznaczeń (D467): nie ma „drugiej zmiany”, „analizy tygodniowej” ani „czeka do”, a przy
  sobocie zjazdu aplikacja niczego nie przenosi na piątek. Wieczorny blok pracy (np. trading 20:00–21:00) liczy się jak
  każdy blok swojej kategorii – do budżetu, granicy, końca pracy i przedłużeń – i czeka na „Zacznij” tylko wtedy, gdy
  wymaga tego kategoria (stały blok rodzaju sesja). Blok z dawnym oznaczeniem w pliku albo szablonie jest zwykłym
  blokiem swojej kategorii; pole zostaje w pliku nieczytane, więc starsza wersja na drugim komputerze dalej je widzi.
- Plan wykładów to cykliczne bloki stałe: dzień tygodnia, godzina, zakres dat semestru, wyjątki i komputer, który nagrywa. Zjazdy zaznaczasz w kalendarzu, kilka dat naraz, albo wczytujesz z PDF uczelni („Wczytaj PDF zjazdów”, D357): daty, rodzaj (sala „TEAMS” – zjazd zdalny, sala w budynku – stacjonarny; dzień z choć jedną salą w budynku – stacjonarny) i godziny. Każdy wiersz to blok stały „<przedmiot> · <forma>”, nieprzesuwalny na osi; zastępuje bloki zajęć szablonu typu dnia (zajęcia zdalne, zajęcia stacjonarne, dojazd bez wariantu), pozostałe zostają; dojazd szablonu kończy się o starcie pierwszych zajęć, powrót zaczyna po końcu ostatnich (długości z szablonu). Przed zapisem lista do poprawienia; zapisują się dni od jutra, „Cofnij” przywraca dni sprzed tego zapisu, ponowny import tych samych dat zastępuje poprzedni, a zmiana typu dnia na inny niż zjazd zdejmuje import – za każdym razem tylko to, co stoi tak, jak import zostawił (T546–T549).
- Gdy blok stały z planu wykładów albo zjazdu (w dniu zjazdu także każde zajęcia zdalne – z importu, z szablonu i dodane ręcznie, D359) kończy się po maksimum, maksimum tego dnia przesuwa się do jego końca plus bufor granicy, bez użycia wyjątku. Rzeczywiste przeciągnięcie takiego bloku na pierwszym planie („Przedłuż” albo poprawka w rytuale) przesuwa maksimum i granicę o czas przeciągnięcia, bez kosztu. Nagrywanie w tle niczego nie przesuwa. Nie dotyczy to sesji.
- Bloki z planu wykładów i zjazdów nigdy nie są przedłużeniem.
- Blok w tle z opcją „nie przerywa regeneracji” (domyślnie nagrywanie wykładu) liczy się tylko do budżetu pracy: nigdy nie jest pierwszym blokiem pracy ani końcem pracy, nie otwiera pracy ponownie i nie przesuwa granicy ani maksimum. Czas obok niego jest regeneracją, jeśli byłby nią bez tego bloku.
- **Zjazd stacjonarny:** plan jest zapisem dnia i potwierdza się sam. W tym dniu nie ma późnego wstania, a bloki planu
  nie zależą od pierwszego użycia komputera. W czasie zajęć i dojazdu widget jest ukryty, nie ma pytań, przypomnień,
  powiadomień ani dźwięków. Po powrocie widget wraca, z „Odcinam się”, sygnałami i timerem projektów. Gdy w czasie
  zaplanowanych zajęć albo dojazdu użyjesz komputera (poza komputerem z ustawieniem „Używam tego komputera na zajęciach
  stacjonarnych”, o które kreator każdego komputera pyta jednym kliknięciem: na nim tego pytania nie ma, a koniec zajęć
  i dojazdu jest z planu, D224), widget raz na blok pokazuje w panelu ikony, bez kropki (D240), pytanie „Zajęcia
  skończyły się wcześniej? · Tak · Nie” (przy dojeździe „Dojazd skończył się wcześniej?”); „Tak” kończy blok w tej
  chwili i widget wraca, a „Nie” chowa pasek do końca bloku. Poprawki możesz zrobić w rytuale.
- Zmiana szablonu albo ustawień działa od wskazanej daty, domyślnie od jutra, i nie zmienia dni przeszłych. Zmiana „od dziś” dopisuje do dnia nową migawkę z chwilą zmiany, tak jak zmiana typu. Aplikacja proponuje zaktualizowanie szkiców przyszłych dni.

**Sesje tradingowe**

- Sesja jest wpisem w szablonie typu dnia (D511, D515): blokiem kategorii rodzaju „sesja” z polem „według czasu: Nowy
  Jork / Londyn / Polska” i odpowiedzią każdego dnia tygodnia – „dni: pn ✓ tak, wt ? pytaj, sb ✗ nie” (kliknięcie dnia
  zmienia: tak → pytaj → nie); oba pola są w panelu bloku w „Szablonach”, sekcji „Sesje” w Ustawieniach nie ma. Dzień ma
  sesje swojego szablonu (szablon dnia tygodnia przed domyślnym typu) z odpowiedzią „tak” albo „pytaj” w swoim dniu
  tygodnia; z „nie” tego dnia sesji nie ma (ani bloku do niej zakotwiczonego); szablon bez sesji – dzień bez sesji. Dzień
  tygodnia, którego szablon nie robi, jest w panelu przygaszony (jego odpowiedź nic nie znaczy); oś „Szablonów” pokazuje
  każdą sesję szablonu w całości – także z „nie” w dniu przykładu i w dzień skróconej sesji; w tygodniu zmiany czasu w USA
  stoi godzinę wcześniej, razem z pobudką (D372). Blok szablonu, który dostaje kategorię rodzaju „sesja”, staje się sesją (czas
  Nowego Jorku, stały, „tak” każdego dnia, nigdy z identyfikatorem innej sesji tej wersji); inna kategoria albo „zwykły
  blok” w polu „według czasu” robi z niego zwykły blok swojej kategorii. Sesją jest blok z polem „według czasu”, także gdy
  jego kategoria zmieni potem rodzaj; dwa wpisy jednej sesji w wersji dają dzień z pierwszym z nich. Sesja z „pytaj” w danym
  dniu jest pytaniem w planie porannym; bez odpowiedzi sesja
  zostaje. Domyślnie sesje ma dzień zwykły od poniedziałku do piątku, zjazd zdalny – z „pytaj” każdego dnia; zjazd
  stacjonarny, dzień regeneracyjny, weekend i wolne są bez sesji. Kopia szablonu ma te same sesje (odpowiedzi, typowa długość).
- Godzina sesji w szablonie to godzina polska jak zwykle (ta, którą pokazuje oś „Szablonów”), trzymana w czasie wybranej
  strefy, jak killzones ICT: Londyn 02:00–05:00 i NY 08:00–11:00 czasu NY, czyli zwykle 08:00–11:00 i 14:00–17:00 czasu
  polskiego. Sesja „według czasu: Polska” zostaje o swojej godzinie. Strefa nowej sesji wyznacza rynki jej świąt: Nowy
  Jork – NYSE i CME (kontrakty walutowe), Londyn – giełda londyńska, Polska – żadne; sesja przeniesiona z dawnej warstwy
  sesji zachowuje swoje rynki (Londyn według czasu NY – giełdę londyńską), dopóki nie zmienisz jej strefy.
- USA zmienia czas w inne niedziele niż Europa, więc przez około 3 tygodnie w roku (tydzień jesienią, dwa wiosną) obie
  sesje zaczynają się godzinę wcześniej: Londyn o 07:00, NY o 13:00. Najbliżej między 25.10 a 1.11.2026, potem między
  14.03 a 28.03.2027. W dniach z sesjami pobudka jest wtedy tymczasowo o 1 h wcześniej, a pora snu się nie
  zmienia. Pobudka sama wraca po tym okresie, a zmiana jest widoczna w liście „zrobione automatycznie”. Tydzień
  wcześniej plan zapowiada zmianę i pokazuje kolizje z blokami stałymi.
- Wbudowany kalendarz świąt działa bez sieci: USA według NYSE i kalendarza CME dla kontraktów walutowych, razem z dniami skróconej sesji (sesja kończy się o wcześniejszej z dwóch godzin: swoim końcu albo zamknięciu rynku; inne bloki się nie skracają), Wielka Brytania oraz Polska razem z 24.12. Reguły i listę wyjątków aktualizuje każde wydanie. Nieplanowane zamknięcie rynku obsługujesz, odwołując sesję.
- Tydzień przed świętem w USA aplikacja raz pyta o sesje tego dnia (np. „26.11 święto w USA — sesja NY?”); bez odpowiedzi zostają. Dzień skróconej sesji nie ma pytania – sesja kończy się o zamknięciu rynku sama (pytanie o drugą zmianę usunięte, D467). Przed polskim świętem raz pyta o wykłady tego dnia (D215); bez odpowiedzi zostają.
- Blok zakotwiczony do innego bloku (np. journaling „po sesji NY”) nigdy nie zaczyna się sam (D194): od rzeczywistego
  końca tamtego bloku czeka w pasku jako „Zacznij · Zaparkuj”, a „Zacznij” uruchamia go od kliknięcia (gdy start tworzy
  niepotwierdzone minuty po granicy, od drugiego kliknięcia, Przedłużenie); do tej chwili trwa czas bez bloku. Gdy sesja
  zostaje odwołana, odwołany jest też blok do niej zakotwiczony. Linia ma też „Koniec pracy”, a reguła 15 min (pierwszy
  koniec pracy) liczy się od jej pojawienia się; po „Zaparkuj” albo 15 min po pojawieniu się linii, gdy w planie nie
  zostaje inny blok pracy, który może się jeszcze zacząć, pasek raz cicho pyta „Koniec pracy?”
  (rozdział Timer). Blok, który czeka do efektywnej pory snu, jest parkowany.
- Sesja (Londyn, NY) zostawiona albo dodana w dniu, który domyślnie jest bez sesji (jego szablon nie ma sesji albo ma je
  z „nie” w tym dniu tygodnia), przesuwa maksimum do końca sesji i bloków do niej zakotwiczonych plus bufor granicy, a
  propozycja granicy liczy się od nowa. Nie zużywa wyjątku granicy. Dzień z „pytaj” i odpowiedzią „tak” jest dniem z sesją.
  Zmiana typu na typ z sesjami proponuje sesje jego szablonu z odpowiedzią tego dnia („pytaj” niezaznaczone), których
  dzień nie ma; sesja, która już jest w planie i stoi tam, gdzie daje ją typ dnia (także dodana odpowiedzią „tak”), zmiana
  typu przenosi na godzinę, długość i kategorię z szablonu nowego typu (Twoje zmiany nazwy, notatki i kosztu z tego dnia
  zostają) – chyba że to miejsce już minęło: wtedy zostaje, gdzie była. Sesja, którą wcześniejsza zmiana typu dodała albo
  przeniosła, przy kolejnej idzie do szablonu nowego typu albo – gdy ten jej nie ma – wraca na miejsce z rana z Twoimi
  zmianami (bez sesji z rana – wychodzi z planu dnia); Twoja zmiana sesji z rana i sesja przeniesiona przez Ciebie zostają,
  „Odwołaj” w oknie zmiany typu odwołuje sesję. Granica i maksimum liczą się z sesją na nowym miejscu, raz. Inny blok kategorii „Sesja tradingowa” dodany ręcznie
  (także blok szablonu bez pola „według czasu”) jest zwykłą pracą i maksimum nie przesuwa. W prognozie energii, budżetu
  pracy, twardego końca i puli (także prognozowanego końca pracy, od którego liczy się pula) sesja liczy się typową długością: medianą
  rzeczywistych długości tej sesji z ostatnich 4 tygodni (suma jej odcinków pracy od „Zacznij”, także po „Zacznij
  jeszcze raz”, bez czasu w tle za odpoczynkiem; sesje odwołane i niezaczęte się nie liczą), a gdy takich sesji jest
  mniej niż 5, całym oknem. Sesja przed „Zacznij” stoi w prognozie od planowanego startu, a od niego, dopóki czeka,
  najwcześniej od teraz, najpóźniej do końca okna; biegnąca sesja liczy się do późniejszej z chwil: teraz albo jej
  typowy koniec. Okno z planu zostaje czasem, w którym możesz zacząć, a propozycja granicy i jej przesunięcia, maksimum
  i ostrzeżenie o nim, znacznik wariantów oraz koszt dodania i przedłużenia liczą się dalej z okna (D219).
- Przeniesienie warstwy sesji do szablonów (D511, D515): pierwsza wersja z sesjami w szablonach raz – na komputerze, który
  prowadzi – przenosi dawną warstwę sesji (tak / nie / pytaj dla typu dnia i dnia tygodnia oraz sesje z Ustawień) do
  szablonów od dziś: każdy szablon typu z sesjami (także zarchiwizowany, np. kopia) dostaje te sesje, a odpowiedzi jego typu dla dni tygodnia przechodzą do
  dni każdego wpisu (szablon dni tygodnia ma „nie” w dniach, których nie robi). Szablony nie dzielą się na kopie i
  zachowują swoje identyfikatory, dni tygodnia i bloki, więc pliki dni, ich zmiany i załączniki zostają, jak były. Zmiana
  warstwy zapisana wcześniej na późniejszą datę („od jutra”) przechodzi do szablonów od swojej daty. Typ z sesjami w dniu
  tygodnia, którego nie robi żaden jego szablon dni tygodnia, bez własnego szablonu domyślnego dostaje domyślny z samymi
  sesjami („Zjazd zdalny”). Zwykły blok szablonu z identyfikatorem sesji zostaje sobą (swoje dni i załączniki); wpis
  sesji dostaje inny identyfikator bloku, a sesja zachowuje swój (odpowiedzi, typowa długość). Dni minione i ich migawki
  się nie zmieniają; „po sesji NY” idzie za sesją z szablonu. Dwa komputery naraz zapisują te same rekordy; drugi raz nic
  się nie przenosi, a szablon raz przeniesiony już się nie zmienia (Twoje późniejsze zmiany zostają). Gdy w kolejce czeka
  zapis rd.json albo szablonu, przeniesienie czeka na niego (linia w dzienniku sprawdzeń), a dni liczą się z warstwy.
  Komputer, który dostał rd.json przed szablonami (OneDrive), tworzy dzień od razu z sesjami dawnej warstwy zapisanej w
  rd.json – tymi samymi, które przyniosą szablony, więc nigdy podwójnie; tak samo dzień bez szablonu typu, dla którego
  przeniesienie utworzyło szablon, dopóki ten nie dotrze – przez pierwsze 3 dni przeniesienia, potem brakujący szablon jest
  usunięty (usunięty w oknie albo zarchiwizowany szablon sesji nie przywraca nigdy). Wersja szablonu zapisana później z
  widoku sprzed przeniesienia (komputer bez sieci, starsza wersja) i szablon przywrócony z historii albo kopii sprzed
  przeniesienia dostają sesje od komputera, który prowadzi, przed utworzeniem dnia; do tej chwili ich dni liczą się z dawnej
  warstwy. Kreator pierwszego
  komputera zapisuje sesje do szablonów tak samo (strefy Nowy Jork, Londyn, Polska; inna strefa szkicu zostaje pod swoją
  nazwą). Starsza wersja na drugim komputerze pokazuje sesje jako stałe bloki ich kategorii o godzinie polskiej w każdym
  dniu ich szablonu – także w dniu „nie” i bez pytania w dniu „pytaj” (bez przesunięcia i skrócenia), nigdy podwójnie;
  ustępuje nowej prowadzenia i nie zamraża dni, więc tak wygląda tylko dzień, który utworzyła, gdy nowsza nie była włączona.

**Zmiana typu w trakcie dnia**

- Bloki, które minęły, zostają. Biegnący blok liczy się jak zostawiony i biegnie dalej do „Dalej” albo swojego końca. Aplikacja proponuje zaparkowanie przyszłych elastycznych bloków pracy, pyta o bloki stałe pojedynczo (zostaw lub odwołaj) i proponuje zwrot przyjętych próśb do kolejki; nic nie zmienia się bez Twojej akceptacji.
- Zmiana dopisuje do dnia drugą migawkę ustawień z chwilą zmiany, a reszta dnia liczy się według niej. Przy przełączeniu
  na typ z wcześniejszym albo tym samym maksimum nowa granica to wcześniejsza z dwóch godzin, zatwierdzona granica albo
  nowe maksimum, ale nie wcześniej niż chwila zmiany. Przy przełączeniu na typ z późniejszym maksimum (np. z
  regeneracyjnego na zwykły) przełączenie pokazuje bieżącą energię, typ zaplanowany rano, zmianę minimum regeneracji
  („minimum regeneracji 150 → 90”) i zaznaczone bloki nowego typu, których brakuje w planie na resztę dnia (sesje z warstwy
  sesji; sesja, która według planu już trwa, od teraz, z „Zacznij · Odwołaj”; także bloki
  zaparkowane tego dnia przez wcześniejsze przełączenie, każdy z kosztem w miejscu, w które by trafił, a zaznaczone
  tylko te bez kosztu), z „Dodaj” jednym kliknięciem. Zamknięcie panelu bez wyboru niczego nie dodaje (D185), a panel
  bez odpowiedzi zamyka się sam po 15 min; do końca dnia otwiera go ponownie pozycja „Dodaj bloki typu …” w „⋯”. Migawka
  i granica obowiązują od chwili wyboru albo zamknięcia panelu: granica liczy się wtedy od nowa jak propozycja granicy
  według nowego typu, nie wcześniej niż chwila zmiany i nie dalej niż granica, którą ten typ miał już tego dnia, bez
  kosztu i bez wyjątku granicy; zatwierdza się od razu, z „Cofnij”, gdy granica była już zatwierdzona, a inaczej zostaje
  propozycją. Minimum regeneracji i reszta dnia liczą się według nowego typu, a minuty już sklasyfikowane się nie
  zmieniają, poza minutami pracy od chwili zmiany do wyboru albo zamknięcia panelu, które wtedy klasyfikuje się raz od
  nowa według nowej granicy. Sesje z warstwy sesji i bloki do nich zakotwiczone dodane później tego dnia, także
  dopisane po fakcie, przeliczają granicę tak samo, bez kosztu i z tym samym ograniczeniem (bloków szablonu nowego typu
  panel nie dodaje – drugiej zmiany nie ma, D467). Przy przełączeniu na typ z wcześniejszym albo tym samym maksimum biegnący blok pracy (elastyczny do swojego
  planowanego końca) i zostawione bloki stałe przesuwają maksimum i granicę tak jak sesja wyżej, do swojego końca plus
  bufor granicy, ale nie dalej niż granica i maksimum sprzed przełączenia, a przy przełączeniu na późniejsze maksimum
  liczą się w nowej propozycji granicy; nie dają ostrzeżenia o budżecie nowego typu.
  Kalibracja tego dnia liczy się według ostatniej migawki.
- Przy przełączeniu na dzień regeneracyjny koniec pracy to rzeczywisty koniec ostatniego bloku pracy: biegnącego albo
  zostawionego, a gdy żaden nie biegnie i nie zostaje, wcześniejszy koniec ostatniego bloku. Przełączenie potwierdza ten
  koniec, jeśli później nie pracujesz. Gdy przed
  przełączeniem nie było pracy, a żaden blok pracy nie zostaje, dzień jest dniem bez pracy. Praca zrobiona przed
  przełączeniem nie daje ostrzeżenia o budżecie nowego typu.
- Wymagane minimum regeneracji od chwili przełączenia to większa z dwóch wartości: minimum obowiązujące przed
  przełączeniem albo mniejsza z wartości minimum dnia regeneracyjnego i regeneracji możliwej do zebrania. Regeneracja
  możliwa do zebrania to regeneracja już zebrana plus czas, który do efektywnej pory snu będzie regeneracją według planu
  (ta sama funkcja co twardy koniec), policzona raz, w chwili przełączenia. Usprawiedliwione prośby pomniejszają wynik
  jak zwykle. Przełączenie nie podnosi więc minimum ponad to, co da się jeszcze zebrać. Nagroda za regenerację wymaga po
  przełączeniu najwyżej minimum sprzed przełączenia (pomniejszonego o usprawiedliwione prośby); wyższe minimum dnia
  regeneracyjnego jest celem w planie, z którego liczą się twardy koniec i pula, więc przełączenie nigdy nie odbiera
  nagrody za regenerację.

**Klasy bloków**

- **Praca:** trading (analiza i otwarcie pozycji), analiza, studia i inne obowiązki zawodowe. Tylko praca wyznacza granicę i zużywa budżet pracy. Nauka (także słuchanie), oglądanie wykładu i journaling zaczęte po pierwszym końcu pracy liczą się jak projekt, a zaplanowane co najmniej 30 min po ostatnim innym bloku pracy mają oznaczenie „po pracy” i nie wchodzą do granicy ani budżetu (D195, D209, niżej).
- **Życie i opieka:** posiłki, rutyny, zwierzęta, higiena, sprawy domowe (zakupy, sprzątanie, wyjazdy inne niż na uczelnię, D204, a w wariancie przy komputerze opłaty, zamówienia i umawianie wizyt, D222) i prośby. Zajmuje czas, ale nigdy nie jest przedłużeniem.
- **Wolne:** regeneracja i projekty.
- Budżet pracy to suma czasu zegarowego bloków pracy, także wieczornych; bloki nakładające się liczą się raz. Przekroczenie budżetu bez przekroczenia granicy daje tylko ostrzeżenie.
- W regułach granicy, końca pracy, maksimum, prognozy końca pracy i dnia bez pracy „blok pracy” oznacza blok pracy bez opcji „nie przerywa regeneracji” i bez oznaczenia „po pracy” (D209, niżej; ten nie liczy się też do budżetu pracy); blok z opcją „nie przerywa regeneracji” liczy się tylko do budżetu.

**Granica i koniec pracy**

- **Pierwszy blok pracy** to pierwszy blok klasy praca, na pierwszym planie albo w tle, w czasie którego był użyty komputer albo który potwierdzisz; blok z opcją „nie przerywa regeneracji” nim nie jest. Jego chwilą jest start bloku, nawet gdy użycie komputera wykryto później.
- Propozycja granicy to koniec ostatniego bloku pracy (także wieczornego, D467) plus bufor granicy (15 minut), nie
  później niż maksimum. Blok kategorii z opcją „po końcu pracy jak projekt” zaplanowany co najmniej 30 min po planowanym
  końcu ostatniego innego bloku pracy (według godzin z planu, np. nauka 19:30 po journalingu do 17:30) ma w
  planie oznaczenie „po pracy” (D209), ustalane z planowanych godzin przy zatwierdzeniu granicy albo przy dodaniu bloku
  i zmieniane tylko edycją tego bloku: granica liczy się bez niego, a zaczęty po pierwszym końcu pracy liczy się jak
  projekt (niżej); blok zakotwiczony do bloku pracy nigdy go nie ma. Zatwierdzasz ją w planie porannym; zatwierdzenie
  granicy jest zatwierdzeniem planu. Bez zatwierdzenia propozycja zatwierdza się sama w chwili startu pierwszego bloku
  pracy – nie bloku pracy poza komputerem, który aplikacja zaczęła sama (dojazd, gdy spałeś, D490) – a pasek pokazuje to
  w liście „zrobione automatycznie”. Edycje planu do tej chwili nie wywołują propozycji
  wymiany. Plan poranny zrobiony później może granicę jeszcze zmienić, ale najwyżej do prognozy bloków, które były w
  planie w chwili automatycznego zatwierdzenia; bloki pracy dodane po nim dostają propozycję wymiany jak zwykle.
  „Cofnij” przy tym działaniu otwiera granicę do zatwierdzenia w planie albo w rytuale; propozycja nie zatwierdza się
  wtedy sama drugi raz tego dnia, a minuty liczą się według niej.
- Zatwierdzona granica przesuwa się tylko w przypadkach opisanych przy blokach uczelni, sesjach, zmianie typu i dniu
  bez pracy, przy zmianie w planie porannym zrobionym po jej automatycznym
  zatwierdzeniu oraz po odpoczynku zaczętym z propozycji aplikacji (komunikat rezerwy, także jako cicha ikona, przerwa
  po 90 min, sugestia samotności) albo po „Odcinam się” przed końcem pracy. Taki odpoczynek przesuwa granicę o tyle, o
  ile opóźnia prognozowany koniec pracy, bez czasu potwierdzonego potem jako praca, najwyżej do maksimum. Przy „Odcinam
  się” opóźnienie liczy się względem prognozy sprzed kliknięcia. Odpoczynek zaplanowany wcześniej albo wypadający w
  wolnej przerwie planu granicy nie przesuwa.
- „Gorszy dzień” (D587, „Plan poranny”): od chwili przyjęcia do jego „Cofnij” propozycja granicy jest wcześniejsza o ustawienie
  (60 min), nie wcześniej niż chwila przyjęcia zaokrąglona w górę do pełnej minuty i do 5 min (propozycja już wcześniejsza zostaje);
  minuty przed przyjęciem i po „Cofnij” liczą się według propozycji, która wtedy obowiązywała, a minuty między nimi – według
  wcześniejszej. Granicę zatwierdzoną przed przyjęciem (także samą, jeszcze niezapisaną) przesuwa nowe zatwierdzenie według tej samej
  reguły – dopiero gdy plan dnia jest zapisany. Plan czekający na folder zostawia granicę i dymek gorszego dnia to mówi; przy pytaniu o
  zmianę z innego komputera dymku gorszego dnia nie ma – jest tylko pytanie u góry okna, a granica zostaje. „Cofnij” zmienia granicę
  tylko wtedy, gdy wciąż obowiązuje zatwierdzenie zapisane przy przyjęciu – ostatnie niecofnięte według kolejności zapisów (D588):
  wraca zatwierdzenie sprzed niego (tego samego rodzaju). Gdy obowiązuje zatwierdzenie sprzed przyjęcia, nic się nie zmienia i dymek o
  granicy milczy; każde inne zatwierdzenie (Twoje, samo przy starcie pierwszego bloku pracy, z paska) zostaje, a dymek je nazywa
  („zostaje: granica 15:00 – zmienisz ją w karcie granicy”). Gdy zatwierdzenie z przyjęcia nie doszło jeszcze z logu komputera, który
  przyjął gorszy dzień, „Cofnij” cofa rutyny i znak, granicy nie rusza, a dymek mówi: „granicę cofniesz ręcznie w karcie granicy – log
  komputera, który przyjął gorszy dzień, jeszcze nie doszedł”. Nic nie jest blokowane. „Wstałeś później?” skraca pracę do tej samej,
  wcześniejszej granicy (przesuniętej raz).
- Gdy prognoza dnia nie mieści się, plan poranny ostrzega i proponuje wymianę albo wyjątek granicy. Ostrzeżenie pojawia się, gdy praca kończy się po maksimum albo gdy twardy koniec projektów wypada przed końcem pracy, czyli minimum regeneracji nie zmieści się przed porą snu. Możesz zostawić plan bez zmian; minuty po maksimum będą wtedy przekroczeniem.
- Wyjątek granicy w planie porannym przesuwa maksimum o wybraną wartość, do +3 h, z powodem wybranym jednym kliknięciem (np. NFP, CPI, FOMC). Propozycja granicy liczy się wtedy od nowego maksimum. Trzeci wyjątek w miesiącu daje ostrzeżenie, ale jest możliwy.
- Po każdej prośbie, w dowolnym trybie i także dopisanej po fakcie, aplikacja sprawdza prognozowany koniec pracy. Gdy wypada po granicy, w pasku raz pojawia się znacznik wariantów.
- Dzień bez bloków pracy to „dzień bez pracy”: koniec pracy to godzina pobudki i potwierdza się sam, a granica jest
  dotrzymana, dopóki nie dodasz bloku pracy (wieczorny blok pracy też nim jest, D467). Blok pracy dodany w takim dniu dostaje zwykłą propozycję granicy: swój koniec plus bufor
  granicy, nie później niż maksimum, bez kosztu przed maksimum. Jego minuty po maksimum są przekroczeniem z drugim
  potwierdzeniem, jak w każdy dzień. Taki blok nie otwiera pracy ponownie, a koniec pracy po nim potwierdza się sam, gdy
  skończy się w swojej granicy. Regeneracja zebrana przed tym blokiem zostaje. Kolejny blok pracy dodany po końcu
  takiego bloku otwiera pracę ponownie, jak w zwykły dzień.
- Koniec pracy to rzeczywisty koniec ostatniego bloku pracy. Kliknięcie „Koniec pracy” w widgecie
  kończy biegnący blok pracy na pierwszym planie i potwierdza koniec; kliknięte później, gdy żaden blok pracy już nie
  biegnie, tylko potwierdza wcześniejszy koniec. Gdy po tym końcu trwa albo został czas do wyjaśnienia, kliknięcie
  odpowiada na niego „odpoczynek”, a pasek pokazuje „Koniec pracy o 17:30 · Pracowałem do 18:30”: drugi przycisk
  zamienia odpowiedź na „praca” i potwierdza koniec o 18:30; czasu do wyjaśnienia po projekcie kliknięcie nie zmienia
  (D254). Bez kliknięcia koniec potwierdza odpowiedź „Tak” na pytanie „Koniec pracy?” (rozdział Timer) albo rytuał;
  nigdy nie jest nim chwila rytuału. Bloki, które się nie zaczęły, się nie liczą. „Odcinam się” w trakcie pracy kończy
  pracę w tej chwili i potwierdza koniec, jeśli później nie pracujesz, a gdy żaden blok pracy nie biegnie, potwierdza
  koniec ostatniego bloku pracy; praca po „Wracam” przed granicą nie otwiera pracy ponownie. Blok pracy biegnący w tle
  kończy się osobno („Skończyłem: <nazwa>”, D680, albo o czasie z planu), a koniec pracy jest wtedy końcem ostatniego bloku. Koniec
  pracy rozstrzyga nagrodę za granicę.
- „Koniec pracy” parkuje pozostałe elastyczne bloki pracy dnia i bloki zakotwiczone do bloku, który
  kończy, poza blokami kategorii z opcją „po końcu pracy jak projekt”, które zostają w planie i liczą się wtedy jak
  projekt (D195); to działanie automatyczne z „Cofnij”. Gdy w planie zostaje blok stały pracy (np. sesja NY albo
  wieczorna sesja 20:00, D467), kliknięcie niczego nie parkuje (D216), a pasek raz cicho pyta „NY o 14:00 zostaje · Odwołaj”, także w
  trybach ciszy; pytanie znika, gdy blok stały się zacznie albo nadejdzie jego planowany start (sesja pokazuje wtedy
  „Zacznij · Odwołaj”). Gdy w chwili kliknięcia blok już czeka na „Zacznij”, pasek pokazuje raz „NY czeka do 17:00 ·
  Odwołaj”. Odwołanie wszystkich takich bloków (także samoczynne, gdy blok czekający na „Zacznij” nie zaczął się do
  końca czekania) potwierdza koniec pracy w chwili, którą potwierdzało kliknięcie, i dopiero wtedy parkuje bloki jak
  wyżej. Bez odwołania kliknięcie jest tylko przerwą w ciągu dnia, a blok stały, gdy się zacznie, nie otwiera pracy
  ponownie; jego rzeczywisty koniec, razem z blokami do niego zakotwiczonymi, jest wtedy potwierdzonym końcem pracy,
  jeśli po nim nie zaczniesz innej pracy, bez pytania „Koniec pracy?”. Bloki „nie przerywa regeneracji” zostają bez
  pytania.
- Blok pracy rozpoczęty po potwierdzonym końcu pracy (także wieczorny, D467) otwiera pracę ponownie, z tymi samymi potwierdzeniami co przedłużenie. Wyjątkiem są bloki kategorii z opcją „po końcu pracy jak
  projekt” (D195: domyślnie nauka, także słuchanie, oglądanie wykładu i journaling) zaczęte po pierwszym końcu pracy,
  także wyliczonym z reguły 15 min (w tym bloki z oznaczeniem „po pracy”, D209): liczą się jak projekt, czyli
  zmniejszają pulę projektów, podlegają twardemu końcowi i jego komunikatowi, ale nie otwierają pracy ponownie, nie
  łamią granicy i nie zużywają budżetu pracy. Wyjątek nie dotyczy bloku zaczętego albo wznowionego po „Wracam” przed
  granicą, który jest pracą. Nagroda za granicę
  rozstrzyga się od nowa przy kolejnym końcu pracy.
- **Minuty przedłużenia** to wszystkie minuty zegarowe pracy po zatwierdzonej granicy, także po maksimum, każda liczona raz, bez bloków z planu wykładów i zjazdów. Przerwa między końcem pracy a ponownym otwarciem się nie liczy. Blok dodany bez wymiany kosztuje tylko te minuty, o które koniec pracy wychodzi poza granicę. Wydłużenie bloku, które mieści się przed granicą, jest tylko edycją.
- Każda minuta pracy jest klasyfikowana (w granicy, po granicy, po maksimum, przy pustej puli) według wartości
  obowiązujących w chwili jej rozpoczęcia, a w logu zapisuje się jako odcinki: zdarzenie przy każdej zmianie
  klasyfikacji, nie co minutę. Późniejsze przesunięcia pory snu i twardego końca nie zmieniają jej wstecz. Dla bloku
  albo prośby dopisanych po fakcie wartości odtwarza się ze zdarzeń sprzed ich początku, bez nich samych, a kilka takich
  bloków liczy się w kolejności czasu, niezależnie od kolejności wpisania; blok pracy dopisany po fakcie w dniu bez
  pracy najpierw dostaje własną propozycję granicy, jak blok dodany w takim dniu. Sesja z warstwy sesji i bloki do niej
  zakotwiczone dopisane po fakcie przesuwają maksimum w dniu bez sesji, a sesje z warstwy sesji i bloki do nich
  zakotwiczone dopisane po fakcie przeliczają granicę po przełączeniu typu dnia, tak jak gdyby zostały dodane w
  chwili swojego startu. Wyjątkiem od klasyfikacji w chwili rozpoczęcia są też minuty pracy w czasie otwartego panelu
  przełączenia typu dnia (wyżej).

**Wieczorny blok pracy (D467)**

- Nie ma oznaczenia „druga zmiana” (D467 zastępuje D89, D100, D101, D130 i D212): wieczorny blok pracy, np. trading
  20:00–21:00, liczy się jak każdy blok swojej kategorii – do budżetu, propozycji granicy, końca pracy, przedłużeń,
  przekroczeń, puli i znacznika wariantów. Po potwierdzonym końcu pracy otwiera pracę ponownie, jego minuty po
  zatwierdzonej granicy są przedłużeniem, a po maksimum przekroczeniem z drugim potwierdzeniem; „Przesuń na teraz” nie
  ma. Na „Zacznij” czeka tylko wtedy, gdy wymaga tego kategoria (stały blok rodzaju sesja, D192), a blok do niego
  zakotwiczony liczy się według swojej kategorii. Plan poranny nie ostrzega osobno o porze snu przed jego końcem –
  ostrzega jak przy każdej pracy po maksimum albo minimum regeneracji, które się nie mieści.

**Przedłużenie i przekroczenie**

- Zwykłe przedłużenie wymaga jednego potwierdzenia z widocznym kosztem: drugiego kliknięcia w pasku (niżej). Każda minuta przedłużenia zmniejsza pulę projektów, a dzień traci nagrodę za granicę.
- Przekroczenie to minuty pracy po maksimum granicy (albo po wyjątku) oraz minuty przedłużenia przy pustej puli projektów. Wymaga drugiego potwierdzenia, które jest mocniejszym ostrzeżeniem, nie blokadą. Przy pustej puli minuty potwierdzone z góry (D253) przesuwają porę snu, najwyżej o 2 h na noc i nigdy po 03:59; minuty ponad ten limit są zapisywane jako „poza limitem”.
- Potwierdzenie przedłużenia jest zawsze drugim kliknięciem w pasku – z jednym wyjątkiem: dolna krawędź trwającego
  bloku przeciągnięta na osi „Dziś” za granicę pokazuje koszt w trakcie przeciągania, a po puszczeniu „Potwierdź ·
  Anuluj” przy bloku przez 10 s; to samo zdarzenie i ten sam koszt co „Przedłuż”, bez potwierdzenia nic się nie zmienia
  (D365). Każde działanie, po którym powstają niepotwierdzone
  minuty pracy po zatwierdzonej granicy (także start przed granicą bloku, którego plan sięga za nią), czyli start albo wznowienie bloku pracy (Start, „Zacznij”,
  „Dalej” do następnego bloku pracy, „Pracuję”, wznowienie zaparkowanego albo zapauzowanego bloku), „Przedłuż” o podaną
  liczbę minut (przycisk zamienia się w swoim miejscu w gotowe długości „+15 · +30 · +60”, wybór długości jest pierwszym
  kliknięciem, a przed drugim długość zmienia się krokami ±15 min, każdy z nowym kosztem i nowymi 10 s),
  pierwszym kliknięciem pokazuje koszt w miejscu przycisku („przedłużenie · −40 min puli”, przy
  pustej puli „pora snu +40 min”) z „Potwierdź · Anuluj” (C6: „Anuluj” zdejmuje koszt od razu, nic nie robiąc), a drugim w ciągu 10 s je wykonuje; dwa kliknięcia w ciągu 0,5 s liczą się jak jedno.
  Między kliknięciami tryb ciszy się nie kończy, a pasek nie zmienia rozmiaru ani miejsca przycisku. Otwarcie długości
  „Przedłuż”, kroki ±15 min i pierwsze kliknięcie bez drugiego nie są reakcją na koniec bloku stałego (poza „Dalej”,
  które zawsze kończy blok, niżej); pasek pokazuje wtedy „Nie przedłużono · Przedłuż”, najwyżej do 30 min po planowanym
  końcu bloku (D227). Bez drugiego kliknięcia nic się nie zaczyna ani nie przedłuża; „Dalej” kończy wtedy biegnący blok
  w chwili pierwszego kliknięcia, a następny liczy się od tej chwili jak niezaczęty. Działania, które zaczęłyby albo
  wznowiły taką pracę same (wznowienie bloku po prośbie), czekają w pasku jako „Wznów · Zaparkuj” i potwierdzają się tak
  samo. Linia ma też „Koniec pracy”, reguła 15 min liczy się od jej pojawienia się, a po „Zaparkuj” albo 15 min po jej
  pojawieniu się „Koniec pracy?” pada raz, jak przy „Zacznij · Zaparkuj”; linia, która czeka do efektywnej pory snu,
  parkuje blok. Zaparkowany blok zakotwiczony do bloku, który już minął, trafia do listy w rytuale, bez przypisania do
  dnia i bez licznika przeniesień. Potwierdzone są minuty potwierdzone przez „Dodaj bez wymiany”, przez „Przedłuż”
  (także bloku, do którego blok jest zakotwiczony) i przez start tego bloku dwoma kliknięciami, do jego planowanej
  długości; taki blok zaczyna się albo wznawia pierwszym kliknięciem, a koszt jest tylko informacją. Blok stały nie
  czeka na potwierdzenie i zaczyna się o czasie z planu (z wyjątkami z rozdziału Bloki); gdy jego minuty po granicy nie
  są potwierdzone, pasek pokazuje przy nim koszt z „Potwierdź”, a do kliknięcia liczą się wstępnie jak nadgodzina.
  Minuty niepotwierdzone do rytuału trafiają do niego jednym wierszem, a przy zamrożeniu bez odpowiedzi liczą się jak
  przedłużenie, bo blok się odbył; blok w całości „do potwierdzenia” nie ma tego wiersza i liczy się według swojej
  reguły (niżej). Odpowiedzi udzielone po fakcie (czas do wyjaśnienia, „Pracowałem do …”, rytuał, a także odpowiedź na
  „Dalej?” dla minut sprzed kliknięcia, D253) same są potwierdzeniem i nie wymagają drugiego kliknięcia. Gdy prognoza
  już przekracza maksimum, opis kosztu mówi „przekroczenie”, a to samo drugie kliknięcie jest oboma potwierdzeniami.
  Nigdy nie ma przy tym okna ani propozycji wymiany. Gdy przekroczenie zaczyna się później, w trakcie bloku, aplikacja
  pyta o nie raz, cicho w pasku, a potem pokazuje je tylko kolorem paska. Minuty po maksimum liczą się wtedy jako
  przekroczenie od razu, na podstawie pierwszego potwierdzenia; pytanie w pasku jest tylko mocniejszym ostrzeżeniem i
  bez odpowiedzi niczego nie zmienia.
- Blok biegnący przez 04:00 nie jest zamykany: należy do dnia, w którym się zaczął, a aplikacja tylko to pokazuje.
- Minuty po planowanym końcu bloku, zanim odpowiesz na „Dalej?”, liczą się wstępnie jako nadgodzina: po granicy jak
  przedłużenie, po maksimum jak przekroczenie, a pasek pokazuje je kolorem. Wstępne minuty nigdy nie przesuwają pory
  snu, także po potwierdzeniu (D253): porę snu przesuwają tylko minuty potwierdzone z góry, z widocznym kosztem (minuty
  po kliknięciu „Przedłuż” o podaną liczbę minut, start albo wznowienie potwierdzone drugim kliknięciem, „Dodaj bez
  wymiany”, potwierdzone ponowne otwarcie pracy i minuty bloku stałego po kliknięciu „Potwierdź”; potwierdzenie
  przedłużenia wyżej, twardy koniec niżej); późne „Przedłuż” pokazuje koszt tylko minut po kliknięciu. Wstępne minuty
  nie sprawiają też, że twardy koniec mija wstecz: po potwierdzeniu minut projektu za wyliczonym twardym końcem mija on
  w chwili odpowiedzi. „Przedłuż” i „Dalej” potwierdzają ich klasę, a „Dalej” kończy blok w chwili kliknięcia. Gdy dwa
  pytania zostaną bez odpowiedzi, blok kończy się sam (rozdział Timer): blok pasywny o planowanym końcu, a wtedy wstępna
  nadgodzina znika i dzień liczy się od nowa bez niej; blok aktywny przy komputerze w chwili, gdy zobaczyłeś pierwsze
  pytanie, a nadgodzina do tej chwili zostaje jak zapisano (bez odpowiedzi do zamrożenia jak przedłużenie, wyżej; D231,
  D238). Minuty projektu w czasie, gdy pytania nikt nie zobaczył, liczą się od razu jako projekt, a od pierwszego
  zobaczenia do odpowiedzi albo końca bloku wstępnie jako projekt (także kolorem paska): twardy koniec wtedy nie mija, a
  jego komunikat czeka. Minuty sprzed kliknięcia, które potwierdzasz odpowiedzią („Dalej”, „Koniec pracy”, „Przedłuż”),
  są odpowiedzią po fakcie: liczą się w klasie, w jakiej je zapisano (D253).
- **Czas do wyjaśnienia:** po bloku pracy albo projektu (także liczonym jak projekt, D195, D209; zmienia D172 według
  D238), który skończył się sam po dwóch pytaniach, czas od zapisanego końca tego bloku, a po bloku pracy albo projektu,
  który skończył się sam progiem bezczynności albo w chwili odejścia (bez odpowiedzi na pytanie o nieobecność albo z
  odpowiedzią, która tylko nazywa nieobecność, D275; po „zakończyć” nie, D276), czas od powrotu, gdy po nim używasz
  komputera (D264, D271), do najwcześniejszej z chwil: pierwszej przerwy w używaniu wszystkich komputerów dłuższej niż
  10 min (po projekcie co najmniej 30 min: krótsza przerwa jest odpoczynkiem, a czas do wyjaśnienia trwa po niej dalej,
  D281), startu bloku na pierwszym planie albo prośby (blok w tle, blok, który nie przerywa regeneracji, oraz posiłek i
  regeneracja wpisane odpowiedzią na pytanie o nieobecność go nie kończą), „Odcinam się”, przełączenia na dzień
  regeneracyjny, kliknięcia „Koniec pracy”, efektywnej pory snu i 04:00 (bez limitu 60 min, D250; te chwile liczą się od
  powrotu, więc blok zaczęty w oknie aplikacji przed pierwszym użyciem komputera nie zostawia czasu do wyjaśnienia), nie
  jest ani pracą, ani projektem, ani regeneracją (po bloku pracy liczy się jednak do Twojej odpowiedzi wstępnie jak
  odpoczynek przy twardym końcu i puli, a przy zamrożeniu bez odpowiedzi jak odpoczynek, D262, D265), a energia się w
  nim nie zmienia. W regułach czasu do wyjaśnienia w całej specyfikacji „po projekcie” znaczy po projekcie i po bloku
  liczonym jak projekt (D195, D209) poza blokiem pasywnym (wykład, oglądanie, słuchanie), a „po bloku pracy” – po bloku
  pracy nie liczonym jak projekt i po takim bloku pasywnym (D266); granica po bloku pasywnym liczonym jak projekt liczy
  się jak po projekcie. Po pierwszej z tych chwil wracają zwykłe reguły, a po innych blokach, które skończyły się tak
  samo (np. gra), czas po nich od razu liczy się według zwykłych reguł; czas do wyjaśnienia nie jest projektem; po
  projekcie komunikat o twardym końcu przychodzi w nim, gdy używasz komputera (zwykła linia i powiadomienie, raz
  dziennie, D250; chwila według twardego końca niżej), a po bloku pracy nie przychodzi, bo twardy koniec przesuwa się
  razem z tym czasem jak przy odpoczynku (D255, D262). Rytuał pokazuje go w wierszu zbiorczym bloków bez odpowiedzi na
  „Dalej?” (D246), po rozwinięciu z gotowymi odpowiedziami („Skończył się sam o 17:30, komputer do 18:30 · praca ·
  projekt · odpoczynek”), a ✓ wiersza zbiorczego odpowiada na niego po bloku pracy „odpoczynek” (D249), a po projekcie
  „projekt” (D254); po końcu w chwili odejścia pokazuje go zamiast tego wiersz nieobecności tego bloku, z tym samym ✓
  (rozdział Rytuały, D272); czas po rytuale ma te same odpowiedzi w porannym wierszu informacji. Odpowiedź klasyfikuje
  tylko minuty czasu do wyjaśnienia, według zwykłych reguł, jakby blok w nich trwał (nieobecność między końcem bloku a
  powrotem zostaje tak, jak zapisano): praca w granicy, po granicy albo po maksimum, projekt jak projekt, odpoczynek jak
  czas bez bloku; odpowiedź nie zmienia energii wstecz. „Odcinam się” i przełączenie na dzień regeneracyjny odpowiadają
  na czas do wyjaśnienia po bloku pracy przed nimi „odpoczynek”, jak kliknięcie „Koniec pracy”, a czasu po projekcie nie
  zmieniają (D254), a podsumowanie po „Wracam” i rytuał mają przy nim „Pracowałem do …” (po projekcie i po bloku
  pasywnym liczonym jak projekt „Projekt do …”). Odpowiedź „praca” po granicy liczy się jak przedłużenie, więc dzień
  jest wtedy niedotrzymany, tak samo jak przy potwierdzonym przedłużeniu. Bez odpowiedzi czas zostaje niewyjaśniony; po
  projekcie także przy liczeniu twardego końca i puli nie jest zebraną regeneracją, a po bloku pracy liczy się przy nich
  wstępnie jak odpoczynek, a przy zamrożeniu bez odpowiedzi jak odpoczynek także do minimum i nagrody za regenerację
  (D265), a późniejsza odpowiedź „praca” liczy dzień od nowa, ale twardy koniec nie mija przez nią wstecz, a minięty nie
  wraca (D253, D262; twardy koniec w nim według D250 i D255, niżej). Taki blok nigdy nie daje nagrody za trafność, a do
  kalibracji trafia tylko wtedy, gdy sam wybierzesz klasę tego bloku („praca”, „projekt”, „Pracowałem do …” albo
  „Projekt do …”, w pasku albo po rozwinięciu wiersza): wtedy ten czas dolicza się do jego realnego czasu; ✓ i „Jak
  zapisano” go do kalibracji nie dodają. Czas do wyjaśnienia bez odpowiedzi nie spełnia reakcji na rezerwę; po
  odpowiedzi „odpoczynek” (także przez ✓) i po bloku pracy przy zamrożeniu bez odpowiedzi (D265) liczy się jak
  odpoczynek. Gdy czas do wyjaśnienia po bloku pracy nie liczonym jak projekt po zatwierdzonej granicy zostaje bez
  odpowiedzi do zamrożenia, granica tego dnia jest „bez danych”: bez nagrody za granicę, a passa się nie przerywa, w
  limicie dni bez danych. Po projekcie brak odpowiedzi granicy nie zmienia: ten czas zostaje ani projektem, ani
  odpoczynkiem (do minimum regeneracji się nie liczy), a dzień może być dotrzymany (D243).
- Gdy w czasie nadgodziny w bloku przy komputerze na żadnym komputerze nie ma wejścia (to, co Windows liczy jako
  aktywność: mysz, klawiatura, dotyk, pióro; rozdział Timer) co najmniej przez próg bezczynności (domyślnie 10 min,
  D231), księgowanie nadgodziny kończy się w chwili ostatniego wejścia; tak samo przy uśpieniu, zablokowanym ekranie i
  zamknięciu aplikacji. Po powrocie nadgodzina nie wznawia się bez „Przedłuż”; ta reguła wygrywa z zostawieniem bloku
  przy nieobecności krótszej niż próg pytania o nieobecność.
- Otwarta pozycja nie jest pracą (D187): aplikacja nie pyta o nią, nie mierzy ani nie zapisuje czasu jej trwania i nigdy nie liczy go jako pracy. Sesja kończy się sama przy ostatnim wejściu (D193, D210), przez „Skończyłem”, „Dalej”, „Koniec pracy” albo „Odcinam się”, najpóźniej o planowanym końcu, a dłużej trwa tylko przez „Przedłuż” o podaną liczbę minut, gdy dalej pracujesz. Czas po końcu sesji, także przy platformie z otwartą pozycją, liczy się według zwykłych reguł jak czas bez bloku.

**Czas wolny, regeneracja i projekty**

- Efektywna pora snu to bazowa pora snu plus przesunięcia z przekroczeń.
- **Regeneracja dnia** to:
  - bloki regeneracji, także przy komputerze (np. gra), bez równoległej pracy (wyjątki: bloki z opcją „nie przerywa regeneracji”, np. nagrywanie wykładu, i sesja, która biegnie w tle, D191);
  - czas w trybie „Odcinam się”, poza blokami stałymi, które potwierdzisz potem jako pracę;
  - **czas bez bloku po końcu pracy:** wszystko poza blokami pracy, projektów, życia i opieki, prośbami i czasem do
    wyjaśnienia (po bloku pracy według D262 i D265), razem z buforami przejść i blokami „nie przerywa regeneracji”, bez
    względu na to, czy używasz komputera. Liczy się od pierwszego końca pracy (niżej). Czas między końcem pracy a
    późniejszym powrotem pracy zostaje regeneracją; po powrocie, do następnego końca pracy, liczą się znów tylko bloki
    regeneracji, „Odcinam się” i przerwy bez bloku od 30 min. W rytuale możesz oznaczyć odcinek, który odpoczynkiem nie
    był.
- Regeneracja liczy się najwyżej do efektywnej pory snu. W ciągu dnia, przed pierwszym końcem pracy, liczą się bloki
  regeneracji, „Odcinam się” i czas bez bloku trwający nieprzerwanie co najmniej 30 min (przerwa między blokami), od
  swojego początku i bez względu na to, czy używasz komputera (D196); w dniu bez pracy czas bez bloku liczy się od
  pobudki, a czas przed dodanym blokiem pracy zostaje regeneracją. Czas pauzy i czas, gdy blok czeka w pasku („Zacznij ·
  Zaparkuj”, „Wznów · Zaparkuj”), jest czasem bez bloku. Do wymaganego minimum, twardego końca i nagrody za regenerację
  regeneracja sprzed późniejszej z chwil: pierwszego końca pracy albo zatwierdzonej granicy obowiązującej w minucie tej
  regeneracji (bez zatwierdzenia jej propozycji; w dniu bez pracy od pobudki; późniejsze przesunięcie granicy ani zmiana
  typu nie odbierają minut już policzonych) liczy się najwyżej do jednej trzeciej minimum typu dnia (przy 90 min: 30
  min; po zmianie typu według migawki z chwili tej regeneracji), więc co najmniej dwie trzecie minimum przypada po tej
  chwili (D208, D218); do energii i nagrody „Reakcja na rezerwę” liczy się cała.
- **Pierwszy koniec pracy** to najwcześniejsza z chwil:
  - koniec pracy potwierdzony kliknięciem „Koniec pracy” (chwila, którą kliknięcie potwierdza), odpowiedzią „Tak” na „Koniec pracy?”, „Pracowałem do …” przy czasie do wyjaśnienia, „Odcinam się” w trakcie pracy albo po niej (gdy po „Wracam” przed granicą zaczniesz pracę, dopiero koniec tej pracy), rytuałem albo przełączeniem na dzień regeneracyjny;
  - koniec bloku pracy, po którym żaden blok pracy nie biegnie, a w planie nie zostaje żaden blok pracy, który może
    się jeszcze zacząć (blok czekający na „Zacznij”, przy którym zostało tylko „Zacznij jeszcze raz”,
    się tu nie liczy); blok elastyczny albo zakotwiczony, który nie zaczął się (albo nie został wznowiony) w ciągu 15
    min od swojego początku (przesuniętego rzeczywistym końcem poprzednika, nie wcześniej niż planowany, a przy bloku
    czekającym w pasku od pojawienia się jego linii; po bloku „poza komputerem” zakończonym limitem od pierwszego użycia
    komputera po nim, a gdy do efektywnej pory snu nikt nie użyje komputera, od samego końca, rozdział Timer), już się
    tu nie liczy; do tej chwili prognoza stawia go najwcześniej na teraz, a blok zapauzowany przez blok stały liczy te
    15 min od końca bloku stałego. „Przerwa” na „Koniec pracy?” odkłada tę regułę, a „Pracuję” znosi ją od startu bloku
    „Inne obowiązki” (rozdział Timer).
- Koniec pracy, po którym w planie zostaje blok stały pracy, nie jest pierwszym końcem pracy, tylko
  przerwą w ciągu dnia; dotyczy to każdego potwierdzenia (kliknięcia, „Tak”, „Odcinam się”, rytuału), dopóki ten blok
  nie zostanie odwołany. Blok stały, który do swojego planowanego końca się nie zaczął albo w całości został „do
  potwierdzenia” bez potwierdzenia, liczy się od tej chwili jak odwołany (poza blokiem pasywnym bez obecności, niżej, i
  blokiem pasywnym wstrzymanym regeneracją „poza komputerem”, rozdział Bloki); gdy potwierdzisz go potem (w rytuale albo
  w podsumowaniu), liczy się znów jako praca, a regeneracja liczy się wtedy od nowa. Bloki czekające na „Zacznij”
  (stała sesja) niezaczęte do końca czekania (planowany koniec) nie robią przez to z dnia dnia bez pracy przed rytuałem
  i nie zmieniają granicy (gdy innej pracy nie było, pierwszym końcem pracy jest do rytuału planowany koniec ostatniego
  z nich); blok czekający na „Zacznij” po wcześniejszym końcu,
  przy którym zostało tylko „Zacznij jeszcze raz”, nie jest blokiem, który zostaje w planie, a jego kolejny odcinek po
  potwierdzonym końcu pracy liczy się według zwykłych reguł ponownego otwarcia pracy; potwierdzone albo dopisane po
  fakcie dostają czasy z zapisanego wejścia poza aplikacją w ich planowanym czasie („Londyn 08:00–08:52 · popraw”) i
  liczą się według zwykłych reguł, bez nowej propozycji granicy. Blok stały pasywny na pierwszym planie (kategoria
  „Zajęcia zdalne”; sesje zaczynają się dopiero po „Zacznij”, D192), przy którym od startu do końca nie było obecności
  na żadnym komputerze, jest w całości „do potwierdzenia”, bez pytań w ciągu dnia; rytuał pokazuje go jednym wierszem.
  Do rytuału liczy się jak zaplanowany: do energii, twardego końca i puli, a bloki do niego zakotwiczone czekają w pasku
  jako „Zacznij · Zaparkuj”, gdzie „Zacznij” potwierdza też ten blok. Gdy rytuał go nie potwierdzi albo do zamrożenia
  nikt go nie potwierdzi, liczy się jak odwołany, a regeneracja dopisuje się wstecz. Regeneracja może dopisać się
  wstecz, np. gdy potwierdzisz wcześniejszy koniec albo odwołasz blok stały; policzonej regeneracji nie odbiera nic poza
  Twoją poprawką w rytuale.
- **Wymagane minimum regeneracji** to minimum typu dnia (po przełączeniu na dzień regeneracyjny według zmiany typu
  wyżej) pomniejszone o czas **usprawiedliwionych próśb**, czyli takich, które zabrały odpoczynek: zaczętych w chwili
  twardego końca projektów albo później, w czasie, który byłby regeneracją, oraz próśb, które przerwały blok regeneracji
  albo „Odcinam się”. Prośba w czasie bez bloku przed twardym końcem zjada pulę projektów i minimum nie zmienia; tak
  samo prośby w czasie projektów albo pracy. Usprawiedliwiona prośba nie przesuwa pory snu i nie odbiera
  nagrody za regenerację. O tym, czy prośba jest po twardym końcu, decyduje twardy koniec w chwili jej startu, zapisany
  w logu; prośbę, która trwa przez twardy koniec, dzieli się w tej chwili, a jej część po nim jest usprawiedliwiona.
  Biegnąca prośba „zrobione teraz” jest w prognozie kończona teraz.
- **Twardy koniec projektów** to najpóźniejsza chwila, po której do efektywnej pory snu zostaje dość regeneracji na
  brakującą część wymaganego minimum, czyli minimum pomniejszone o regenerację już zebraną (sprzed późniejszej z chwil:
  pierwszego końca pracy albo granicy, najwyżej jedną trzecią minimum, D208, D218). Aplikacja idzie od pory snu wstecz i
  liczy czas, który będzie regeneracją: czas bez bloku (z buforami) i zaplanowane bloki regeneracji. Gdy brakująca część
  wynosi 0, twardy koniec to efektywna pora snu. Prognoza pory snu, z której liczą się twardy koniec i pula, obejmuje
  przesunięcie, które spowodują minuty już potwierdzone: przy „Przedłuż” o podaną liczbę minut, „Dodaj bez wymiany” i
  potwierdzonym ponownym otwarciu pracy wszystkie potwierdzone minuty, przy starcie albo wznowieniu potwierdzonym drugim
  kliknięciem planowana długość bloku („Pracuję”: 30 min), a przy bloku stałym minuty po kliknięciu „Potwierdź”; minuty
  sprzed kliknięcia nigdy (D253). Odpowiedzi udzielone po fakcie (czas do wyjaśnienia, „Pracowałem do …”, rytuał,
  odpowiedź na „Dalej?” dla minut sprzed kliknięcia, D253) klasyfikują minuty, ale nigdy nie przesuwają pory snu. Liczą
  się one po kolei: każda przesuwa porę snu tylko wtedy, gdy pula liczona na początku tej minuty, z przesunięciem od
  minut wcześniejszych, jest pusta. Twardy koniec liczy się na bieżąco, dopóki nie minie; wstępne minuty i odpowiedzi po
  fakcie nie sprawiają, że mija wstecz, a po potwierdzeniu minut projektu za nim mija w chwili odpowiedzi. Mija tylko
  wtedy, gdy zegar dojdzie do wyliczonego twardego końca, a w tej chwili nie trwa ani nie zaczyna się odpoczynek (czas
  bez bloku będący regeneracją, blok regeneracji albo „Odcinam się”) ani prośba; odpoczynek w tej chwili przesuwa twardy
  koniec razem z sobą. Czas do wyjaśnienia po projekcie bez odpowiedzi nie jest przy tym zebraną regeneracją, a po bloku
  pracy liczy się do Twojej odpowiedzi wstępnie jak odpoczynek, więc twardy koniec przesuwa się razem z nim (D255,
  D262). Po projekcie twardy koniec mija w nim przy pierwszym wejściu poza aplikacją, które zna prowadzący i które
  należy do użycia komputera (ciągu wejścia od 30 s, rozdział Timer; minięcie zapisuje prowadzący, gdy rozpozna ten
  ciąg, z jego pierwszym wejściem jako podstawą), od chwili, gdy minąłby (przy końcu bloku po dwóch pytaniach od chwili,
  gdy prowadzący zamyka blok, nigdy wstecz od zapisanego końca); krótsza przerwa w wejściu przesuwa go tylko na później,
  a przerwa w używaniu wszystkich komputerów od 30 min kończy czas do wyjaśnienia (wyżej, D281) i dalej jest odpoczynek,
  a przerwa od 10 do 30 min liczy się jako odpoczynek, ale czas do wyjaśnienia trwa po niej dalej. Tak samo w biegnącym
  bloku pracy albo projektu twardy koniec mija przy pierwszym wejściu od swojej minuty (w bloku pasywnym w swojej
  minucie, w nagraniu, oglądaniu i słuchaniu także przy zablokowanym ekranie, D267, a po uśpieniu i w zajęciach zdalnych
  z blokadą przy powrocie, D274), a po nieobecności dłuższej niż próg pytania o nieobecność dopiero przy powrocie, z
  nieobecnością liczoną jak czas bez bloku, tak jak rozstrzyga ją domyślna odpowiedź (D256, D260); od zobaczenia
  „Dalej?” bloku pracy, a w bloku pasywnym od jego planowanego końca, do odpowiedzi albo końca bloku nie mija, a po
  końcu po dwóch pytaniach przesuwa się z czasem do wyjaśnienia. Blok „poza komputerem” po swoim planowanym końcu bez
  Twojej odpowiedzi liczy się przy twardym końcu i puli wstępnie jak zakończony o planie, więc twardy koniec w nim nie
  mija, dopóki jego koniec nie jest rozstrzygnięty (pierwsze użycie komputera, start innego bloku na pierwszym planie
  albo pora snu, rozdział Timer); potem liczy się z rozstrzygniętym końcem, ale nie mija wstecz (D253). Prowadzący
  zapisuje minięcie z podstawą; log, który przyjdzie później, nigdy go nie cofa, a wejście znane tylko z takiego logu
  sprawia, że twardy koniec mija najwcześniej w chwili jego przyjścia (D250). Dopóki reguła 15 min (pierwszy koniec
  pracy wyżej) albo jej odłożenie po „Przerwa” (rozdział Timer) nie rozstrzygnęły, czy czas bez bloku jest regeneracją,
  przy twardym końcu liczy się on wstępnie jak odpoczynek, więc twardy koniec w tym czasie nie mija; gdy rozstrzygną
  inaczej, twardy koniec liczy się dalej na bieżąco od tej chwili. Od minięcia pula wynosi 0 do końca dnia, także gdy
  późniejsze zmiany dałyby więcej czasu albo brakująca część spadnie do 0, a w regułach próśb i komunikatu twardym
  końcem jest chwila minięcia. Gdy wcześniej żadna chwila od teraz nie wystarcza (np. po zmianie planu w ciągu dnia albo
  rano przy planie pracy do maksimum), twardy koniec nie mija: plan ostrzega, druga część puli wynosi 0, w regułach
  próśb i komunikatu twardym końcem jest teraz (przed pierwszym końcem pracy prognozowany koniec pracy), a po „Cofnij”
  albo kolejnej zmianie planu wszystko liczy się od nowa.
- **Pula projektów** to mniejsza z dwóch wartości:
  - dzienny limit projektów pomniejszony o minuty przedłużenia i o projekty zrobione już tego dnia;
  - czas od teraz (nie wcześniej niż od końca pracy) do twardego końca, pomniejszony o zaplanowane w tym czasie bloki życia i bloki regeneracji oraz o potwierdzoną albo prognozowaną w tym czasie pracę (np. wieczorny blok pracy, D467).
- Pula jest pusta, gdy wynosi 0 albo mniej. Pula, twardy koniec i minimum liczą się zawsze, także przy wyłączonym module projektów; moduł wyłącza tylko ich widoki, poza komunikatem o twardym końcu, który pokazuje się także wtedy; kategoria „Projekty” zostaje do wyboru.
- Komunikat o twardym końcu pokazuje się najwyżej raz dziennie i tylko wtedy, gdy w minucie twardego końca (w chwili
  jego minięcia, wyżej) biegnie albo kończy się blok projektu (także blok liczony jak projekt, D195, D209, ale nie w
  minutach bloku pasywnego po jego planowanym końcu bez odpowiedzi ani przy jego końcu po pytaniach, D266) albo projekt
  zaczyna się po niej, albo twardy koniec mija w czasie do wyjaśnienia po projekcie (D250; po bloku pracy nie, D255);
  gdy brakująca część minimum wynosi 0, komunikatu nie ma. Gdy w projekcie czeka zobaczone „Dalej?” bez odpowiedzi,
  komunikat czeka razem z nim: przychodzi dopiero z odpowiedzią, która potwierdza minuty projektu za twardym końcem
  („Dalej”, „Przedłuż”), a gdy blok projektu skończy się po pytaniach, komunikat przychodzi przy pierwszym wejściu od
  chwili, gdy prowadzący zamyka blok, a twardy koniec mija w tej chwili (czas do wyjaśnienia, D250, twardy koniec
  wyżej). Pokazuje się od razu jako linia tekstu w pasku (bez kropki, D232) i jako powiadomienie Windows, jeśli jest
  włączone (D230), także gdy sesja czeka na „Zacznij” albo biegnie w tle (D228); gdy okno na pełnym ekranie
  zasłania pasek, dociera tylko powiadomienie, które Windows może wstrzymać (wtedy przychodzi jeszcze raz po wyjściu z
  pełnego ekranu, jeśli projekt dalej biegnie albo trwa czas do wyjaśnienia po projekcie, najpóźniej do efektywnej pory
  snu) albo przepuścić z listy powiadomień priorytetowych (D233, rozdział Timer), a w „mniej pytań” jest cichą ikoną.
  Potem jest cisza i nic nie kończy się samo. Projekty po twardym końcu zabierają czas, który miał być regeneracją; o
  nagrodzie za regenerację decyduje tylko regeneracja dnia wobec wymaganego minimum, a pora snu się nie zmienia.
  Projekty ponad pulę przed twardym końcem pasek pokazuje jako „ponad limit”, bez innego kosztu.
- Po 90 min ciągłej pracy aplikacja proponuje przerwę (rozdział Timer); przy projektach jest to 15 min przerwy od ekranu, która liczy się jako regeneracja. Projekty w ciągu dnia, przed końcem pracy, np. między sesjami, liczą się do limitu, a w planie kończą się 15 min przed następnym blokiem stałym.
- Prośba wieczorna zjada pulę projektów, potem czas bez bloku, bez potwierdzeń i bez wpływu na nagrodę za granicę.

**Przykład (dzień zwykły)**

| Krok | Wartość |
| --- | --- |
| Ustawienia | budżet pracy 9 h, maksimum 19:00, pora snu 22:00 (jutro pobudka 06:00), minimum regeneracji 90 min, limit projektów 4 h, bufor granicy 15 min, bufor przejścia ustawiony na 0, żeby godziny były okrągłe |
| Plan | praca w dzień 7 h 30 zegarowo, bez przerw bez bloku od 30 min; sesje i journaling zaczynasz „Zacznij” o czasie z planu, z obecnością przy komputerze do ich końca, a przed pięcioma sesjami każdej z nich prognoza liczy całe okno (D219); ostatni blok pracy to journaling 17:00–17:30, zakotwiczony po sesji NY; wieczorne bloki życia: kolacja 19:15–19:45 (kończy ją o 19:45 kliknięcie albo użycie komputera), sprawy domowe 20:00–21:00 i rutyna 21:00–21:15, ostatni blok przed porą snu, który bez użycia komputera kończy się o planie (D261); bez drugiej zmiany (D467) |
| Granica | 17:30 + 15 min = 17:45, zatwierdzona; wieczorne bloki życia jej nie zmieniają |
| Regeneracja w ciągu dnia | spacer 30 min, czyli jedna trzecia minimum, najwięcej, ile przed granicą liczy się do minimum (D208, D218); do minimum brakuje 60 min |
| Twardy koniec projektów | liczony od 22:00 wstecz: czas bez bloku 21:15–22:00 daje 45 min, rutyna i sprawy domowe się nie liczą, brakujące 15 min daje czas bez bloku 19:45–20:00; twardy koniec o 19:45 |
| Koniec pracy o 17:30, kliknięty w widgecie | granica dotrzymana; pula to mniejsza z wartości 4 h − 0 = 4 h oraz 17:30–19:45 (2 h 15) − kolacja 30 min = 1 h 45, czyli 1 h 45 |
| Wariant: sesja NY dłuższa o 30 min | journaling 17:30–18:00, koniec pracy o 18:00; przedłużenie 17:45–18:00 (15 min) z jednym potwierdzeniem: drugim kliknięciem w pasku przy „Przedłuż” sesji, bo prognoza końca pracy, razem z zakotwiczonym journalingiem, wychodzi wtedy za granicę; nagroda za granicę stracona; pula to mniejsza z wartości 4 h − 15 min = 3 h 45 oraz 18:00–19:45 (1 h 45) − 30 min = 1 h 15, czyli 1 h 15 |
| Wariant: praca do 19:10 | „Przedłuż” sesji o 90 min (sesja do 18:30, journaling do 19:00), potem analiza 19:00–19:10 dodana po zatwierdzeniu granicy: 17:45–19:00 przedłużenie (75 min) z jednym potwierdzeniem, drugim kliknięciem w pasku przy „Przedłuż”; 19:00–19:10 przekroczenie (10 min), oba potwierdzenia w oknie dodawania („Dodaj” z drugim potwierdzeniem, bo dodanie wychodzi poza maksimum, a żaden blok nie może ustąpić miejsca), a analiza zaczyna się pierwszym kliknięciem; pula to mniejsza z wartości 4 h − 85 min = 2 h 35 oraz 19:10–19:45 (35 min) − 30 min = 5 min, czyli 5 min; pora snu bez zmian, bo pula nie jest pusta |
| Wariant: projekty 17:30–19:15, po sprawach domowych analiza 21:00–21:30 | o 19:45 zaczyna się odpoczynek zgodny z planem (19:45–20:00), więc twardy koniec nie mija, a komunikatu nie ma, bo w tej minucie nie biegnie projekt; o 20:00 twardy koniec przelicza się na 21:15 i nie mija; analiza 21:00–21:30 to 30 min pracy po maksimum, potwierdzonych z góry drugim kliknięciem przy jej starcie (przekroczenie, D253), nagroda za granicę stracona; o 21:00 rutyna zostaje o swojej godzinie, pod analizą (D708 – nic nie przestawia się samo), więc prognoza o 21:00 liczy porę snu 22:16 i twardy koniec 21:31 (nie mija); rutyna biegnie po analizie 21:30–21:45, a przy porze snu 22:00 brakujących 45 min minimum nie da się już zebrać, więc pula wynosi 0 i każda z 30 potwierdzonych minut po kolei przesuwa porę snu, do 22:30; regeneracja: spacer 30 min + 19:45–20:00 (15 min) + 21:45–22:30 (45 min) = 90 min, nagroda za regenerację zostaje |
| Wariant: projekty od 17:30 do 20:00, z przerwą na kolację | o 19:45 projekt zaczyna się po kolacji: jeden komunikat, potem cisza; o 19:45 twardy koniec mija, bo zaczyna się projekt, i zostaje minięty do końca dnia; regeneracja: spacer 30 min + 21:15–22:00 (45 min) = 75 min, mniej niż 90 min; nagroda za regenerację stracona, pora snu bez zmian |
| Wariant: projekty do 19:15, kolacja, potem prośba 19:45–20:00 | komunikatu nie ma, bo w minucie twardego końca nie biegnie projekt; prośba zaczęła się w chwili twardego końca obowiązującego w tej chwili (19:45), w czasie, który byłby regeneracją, więc wymagane minimum spada do 75 min; regeneracja: spacer 30 min + 21:15–22:00 (45 min) = 75 min; nagroda za regenerację zostaje, pora snu bez zmian |
| Wariant: koniec pracy o 17:30, potem 18:30–19:00 analiza | czas bez bloku 17:30–18:30 (60 min) zostaje regeneracją, ale do minimum liczy się z niego 45 min, bo 17:30–17:45 przypada przed granicą, a przed nią liczy się już spacer 30 min (D218); analiza otwiera pracę ponownie: 30 min przedłużenia z jednym potwierdzeniem, nagroda za granicę stracona; brakujące 15 min daje czas bez bloku 19:00–19:15 przed kolacją (analizę kończy o 19:00 kliknięcie „Koniec pracy”), więc od 19:15 minimum jest zebrane (30 + 45 + 15 = 90 min), twardy koniec to pora snu 22:00 i komunikatu nie ma; pula to mniejsza z wartości 4 h − 30 min = 3 h 30 oraz 19:15–22:00 (2 h 45) − kolacja 30 min − sprawy domowe 1 h − rutyna 15 min = 1 h, czyli 1 h |
| Gdy pula się wyczerpie | każda dalsza minuta przekroczenia potwierdzona z góry (D253) przesuwa porę snu, najwyżej o 2 h, czyli do 00:00; minuty ponad limit są zapisywane jako „poza limitem” |

## Model energii

Każda czynność kosztuje zasób, także czynność w tle, więc energia jest drugą walutą dnia obok czasu. Energia jest
modułem, który można wyłączyć od razu; wtedy nie ma pytań o objawy, sygnałów, prognozy, reakcji ani nagrody za rezerwę,
a nagroda za rezerwę z dnia wyłączenia nie liczy się w żadną stronę. Energia włączona z powrotem w ciągu dnia liczy pule
od nowa od ostatniego check-inu tego dnia (bez niego energia zostaje „nieznana”, a pasek raz proponuje check-in), ale
spadek do rezerwy wykryty przy włączeniu tylko barwi pasek, bez komunikatu i bez znacznika wariantów. Wszystkie liczby
poniżej to wartości startowe do kalibracji.

**Pule**

- Cztery pule w skali 0–100: poznawcza („głowa”: myślenie, decyzje, analiza, nauka), psychiczna („emocje”: kontakt z ludźmi, prośby, stres), sensoryczna („bodźce”: hałas, światło, ekran) i fizyczna („ciało”: wysiłek, ruch, zmęczenie mięśni, D520). Każda pula ma stan, koszt bloku (całego bloku, D695), prognozę, rezerwę z kolorem paska i komunikatem, ocenę względną i udział w kalibracji; kolejność pul wszędzie ta sama: G · E · B · C.
- Stanu nie oceniasz liczbą. Aplikacja wylicza go z odpowiedzi o objawy i z sygnałów, które klikasz w ciągu dnia.

**Pierwszy check-in: pytania o objawy**

- Zwykle w planie porannym, po porannej rutynie, odpowiadasz na 8 pytań, po dwa na pulę, każde: nie, trochę albo tak (D521).
  - Głowa: „Trudno zebrać myśli?”, „Spałem krócej niż zwykle?”
  - Emocje: „Drażnią mnie pytania i rozmowy?”, „Wczoraj było dużo kontaktu z ludźmi?”
  - Bodźce: „Potrzebuję ciemnych okularów?”, „Potrzebuję zatyczek?”
  - Ciało: „Ciało jest ciężkie, bolą mięśnie?”, „Spałem niespokojnie?”
- Wynik puli to suma: nie = 0, trochę = 1, tak = 2. Wynik 0, 1, 2, 3 albo 4 ustawia stan puli na 100, 85, 65, 45 albo 25.
- Check-in zapisany przez wersję sprzed ciała (bez odpowiedzi o ciało, drugi komputer ze starszą wersją) ustawia ciało na 100, jak odpowiedzi „nie” i „nie”; w statystykach jego energia to średnia trzech pul, o które pytał, a w CSV komórka ciała jest pusta (T1522).
- Odpowiedź „tak” na „Drażnią mnie pytania i rozmowy?” daje od razu propozycję trybu „mniej pytań” jednym kliknięciem; sam tryb się nie włącza.
- Podpowiedź krótkiej nocy (D571): gdy wczoraj ostatnie wejście z klawiatury lub myszy na którymkolwiek komputerze (nie sam włączony komputer ani bezczynność; czas poza obserwacją nie jest wejściem) wypadło co najmniej 30 min po porze snu wczoraj (efektywnej, tej z rytuału i paska) i przed 04:00, przy „Spałem krócej niż zwykle?” stoi dopisek „Wczoraj przy komputerze do 01:40 (pora snu 23:00)”, a „tak” jest wybrane wstępnie – tylko gdy to pytanie nie ma jeszcze Twojej odpowiedzi w tym check-inie. Twoja odpowiedź wygrywa, a dopisek zostaje przy niej, póki plan poranny jest na ekranie (także po zwinięciu i rozwinięciu karty); po powrocie z innego ekranu z daną już odpowiedzią podpowiedzi nie ma. Wstępne „tak” to stan formularza: do logu trafia dopiero z zapisanym check-inem; po „Zapisz” formularz zostaje jak zapisany (także po zwinięciu karty i zmianie ekranu), aż dzień ma check-in, a drugie „Zapisz” nic nie zapisuje. Wejście po 04:00 się nie liczy; dzień wczoraj nieczytelny albo bez obserwacji – bez podpowiedzi. Nie jest wejściem: komputer wybudzony w nocy przez system bez wejścia (przerwa w wejściu sprzed uśpienia trwa dalej, także przy śnie bez zapowiedzi i przez 04:00 – ale nie przez nowy start aplikacji) ani pierwsze chwile po starcie aplikacji, krótsze niż 2 min (np. restart po instalacji w nocy; krótkie pisanie tuż po włączeniu też się nie liczy – świadomie); krótkie wejście po wybudzeniu się liczy. Nowa przerwa w wejściu bez zamknięcia poprzedniej znaczy, że wejście było – w chwili jej początku. Liczą się tylko odczyty dnia wczoraj zrobione dla check-inu (nie starszy odczyt z pamięci okna); po powrocie na ekran podpowiedź czeka na nowy odczyt. Póki nie odpowiedziałeś na to pytanie, podpowiedź idzie za danymi wczoraj (np. godzina pory snu po zmianie pobudki), ale żaden odczyt – chwilowo niepełny albo bez krótkiej nocy – nie zdejmuje jej sam: podpowiedź raz pokazana zostaje z godziną ostatniego pewnego odczytu z krótką nocą (także gdy późniejszy odczyt, np. po zmianie pobudki, krótkiej nocy już nie daje); po Twojej odpowiedzi się nie zmienia. Pora snu wczoraj jest liczona rano od nowa, z dzisiejszą pobudką taką, jaka jest w chwili check-inu – zmiana dzisiejszej pobudki rano może przesunąć godzinę w dopisku. Osobnego pola godzin snu nie ma.
- Check-in ma znacznik czasu i od niego liczy się energia; bloki sprzed niego liczą się do czasu, ale nie do energii. Bez pierwszego check-inu energia jest „nieznana”: nie ma prognozy, reakcji ani nagrody za rezerwę.

**Sygnały w ciągu dnia**

- W pasku (także w panelu ikony) są przyciski sygnałów, jedno kliknięcie bez osobnego okna, działające zawsze poza ciszą nocną, także w sesji:
  - „Okulary” i „Zatyczki”: bodźce −10;
  - „Więcej bujania”: głowa, emocje i bodźce −5 (ciało bez zmiany, D522);
  - „Drażnią pytania”: emocje −10.
- Ciało nie ma własnego sygnału (D522).
- Po każdym rodzaju sygnału pasek raz proponuje tryb „mniej pytań” (rozdział Timer); sam tryb nigdy się nie włącza.
- Obok sygnałów zostaje ocena względna: wybór puli (głowa, emocje, bodźce, ciało), potem gorzej, tak samo albo lepiej (−10, 0, +10).
- Check-in i sygnały to kotwice: poprawki czasów sprzed nich nie zmieniają stanu po nich, a zarejestrowane zejście do rezerwy zostaje. Kotwica zapisana przez wersję sprzed ciała nie zna jego stanu: ciało liczy się dalej od swojego stanu przed nią (T1523).

**Koszty**

- Każdy blok ma koszt dla każdej puli w skali od −100 do 100 (D568; do 1.36 od −5 do 5) – koszt CAŁEGO bloku, nie na godzinę (D695): 1 = 1 punkt puli, więc suma kosztów bloków to spadek poziomu na pasie (poza obcięciem stanu do 0–100); własny koszt bloku, a bez niego koszt jego rutyny, wariantu albo podkategorii – w tej kolejności (D512). Długość bloku nie zmienia kosztu (30 min i 3 h – tyle samo). Koszt schodzi równo przez minuty bloku (D696): po „Przedłuż” albo przeciągnięciu końca to, czego blok jeszcze nie zużył, rozkłada się na nowy koniec; przy końcu przed planowanym (wcześniejsze „Skończyłem”, ale też koniec z nieobecności) niezużyta reszta spada schodkiem w minucie końca; minuta, w której blok się nie liczy (elastyczny pod innym z przodu, za regeneracją, za prośbą; w „Odcinam się” – jego koszty dodatnie), zostawia swoją część reszcie bloku; blok bez znanego końca (poza planem, regeneracja z „Dalej?”) rozkłada koszt na długość z planu albo domyślną podkategorii, a dłużej już nic nie kosztuje. Regeneracja ma koszt ujemny. Czas bez bloku i bufor przejścia nic nie kosztują (D696). Zmiana kosztu zaczętego bloku (okienko kafelka, „Koszt bloku” w pasku) to nowy koszt całego bloku: brakująca część rozkłada się na resztę bloku, a gdy nowy koszt jest mniejszy niż to, co blok już zużył (regeneracja: mniej oddania niż już oddała), różnica wraca od razu, w minucie zmiany. Energia liczy się tylko z bloków (D697): prośba z paska bez bloku nic nie kosztuje (blok próśb na osi – jak każdy blok, swoim kosztem całości); „Odcinam się” nie ma własnego kosztu – w jego trakcie stoją koszty dodatnie wszystkich bloków (z przodu i w tle; ich część przechodzi na resztę bloku), a odzysk regeneracji (koszty ujemne) biegnie dalej (D702). Dzień, w którym pisała wersja sprzed 1.40.0 (reguły < 26), liczy się do pierwszego zdarzenia nowej wersji po staremu – koszt na godzinę (k zjada 3·k), czas bez bloku będący regeneracją (Model dnia), razem z buforami po końcu pracy, jak wariant „gra, film” (−1 / −1 / 0 / 0), przełączenia i kontakt (niżej), prośba z paska kosztem podkategorii próśb na godzinę, „Odcinam się” jak wariant „cisza”, suma bloków biegnących razem w ±100 na godzinę – a blok zaczęty w dniu całkiem sprzed aktualizacji (bez prawdziwego zdarzenia nowej wersji zapisanego, póki dzień trwał – symulacje liczenia i zapisy po jego końcu, np. rytuał albo „Potwierdź minione” następnego ranka, się nie liczą) liczy się na godzinę do swojego końca, także blok potwierdzony przez nową wersję po końcu dnia; dni minione zachowują więc energię, ocenę i dowody kalibracji (D695). W dniu aktualizacji migawka dnia (albo zmiana ustawień dnia) zapisana przez starszą wersję ma koszty startowe na godzinę: blok liczony kosztem całości (niezaczęty, zaczęty przez nową wersję) bierze za podkategorię i sposób, których koszt jest nadal startowy z 1.39, koszt całości z nowej tabeli – i taką liczbę pokazuje kafelek, okno „Koszt bloku”, „Tydzień”, „3 dni” i pasek pulpitu; blok zaczęty przez starszą wersję liczy się w dniu aktualizacji (dzień z prawdziwym zdarzeniem nowej wersji zapisanym przed jego końcem) jak każdy blok – kosztem całości: liczbą, którą pokazuje kafelek (własny koszt, rutyna, wariant, podkategoria – startowe przez nową tabelę), bez przeliczania (D695, T3340); tak samo okno „Koszt bloku”, „Koszt ▸”, edytor i „Jak podkategoria”. Koszt zapisany przez wersję sprzed ciała (trzy liczby) dostaje ciało tak: w ustawieniach – z ustawień sprzed tej zmiany (na starcie z tabeli niżej; podkategoria i wariant dodane przez Ciebie – 0, D523, T1521); w dniu albo zmianie ustawień dnia, które zrobiła starsza wersja – z Twoich ustawień datowanych w tej chwili (T1532); własny koszt bloku w pliku i start bloku – ciało startowe podkategorii i wariantu bloku z tabeli niżej (podkategoria albo wariant dodane przez Ciebie – 0, T1520, T1536); zmiana kosztu na kafelku – ciało kosztu, który blok miał tuż przed nią (T1534); koszt rutyny – ciało „Rutyn i opieki nad zwierzętami” (T1520), więc zmiana kosztu rutyny na starszej wersji zdejmuje jej ciało do startowego. Każdy zapis tej wersji ma cztery liczby.
- Blok w tle kosztuje pełny koszt – zaczęty i niezaczęty, stały (wykład, sesja, warstwa sesji) i elastyczny, także za innym blokiem (D650, D651; zastępują udział tła 50% i D202 – ustawienie udziału tła i udział bloku przestają działać; blok w tle zaczęty przez wersję sprzed 1.38.1 liczy się jak wtedy – elastyczny swoim udziałem, sesja za blokiem z przodu bez kosztu – więc krzywa dnia sprzed aktualizacji się nie zmienia, D654); każdy blok grupy równoległej – z przodu i w tle – kosztuje swój pełny koszt (D696; przed 1.40.0 blok grupy za blokiem swojej grupy nic nie kosztował, D476). Koszty bloków biegnących razem się sumują, bez limitu sumy (D696; przed 1.40.0 suma w jednej puli mieściła się w ±100 na godzinę, D568). Starsza wersja (do 1.36) koszt spoza −5…5 czyta jako brak kosztu (koszt domyślny, kategorii albo z planu) i ustępuje prowadzenia wersji, która go zna.
- Gdy w czasie stałego bloku, który może biec w tle (np. sesja), uruchomisz blok elastyczny, elastyczny jest na pierwszym planie, a stały przechodzi w tło w pełnym koszcie (D651). Blok stały zaczyna się w miejscu z planu: zaplanowany w tle zaczyna się w tle, a zaplanowany na pierwszym planie zaczyna się na pierwszym planie, z wyjątkami dla chronionego bloku życia, biegnącej regeneracji i „Odcinam się” (rozdział Bloki).
- Przełączenie i kontakt prośby nic nie kosztują (D696) – liczy się tylko to, co na kafelkach. Dzień sprzed 1.40.0 (D695):
  rozpoczęcie bloku pracy albo projektu innej kategorii niż poprzedni blok na pierwszym planie kosztowało 2 jednostki
  poznawcze, a bloki regeneracji, życia i opieki zaczynają się bez kosztu (D205); wariant kategorii (np. słuchanie) nie
  jest inną kategorią. Przełączenie liczy się tylko przy zmianie bloku na pierwszym planie, najwyżej raz w tej samej
  minucie. Nic nie kosztuje pierwszy blok na pierwszym planie po pierwszym check-inie, wznowienie po zwykłej pauzie,
  bufor, blok w tle i blok wracający z tła, poza powrotem po prośbie.
- Dzień sprzed 1.40.0: każda prośba, w dowolnym trybie, kosztowała stałe 2 jednostki psychiczne za kontakt, zamiast kosztu przełączenia; kilka próśb wybranych rano do jednego bloku to jeden kontakt. Powrót po niej do bloku pracy albo projektu, także przerwanego, to zwykłe przełączenie: 2 jednostki poznawcze.
- „Odcinam się” (D697, D702, D710): w jego trakcie stoją koszty dodatnie bloków, odzysk regeneracji biegnie dalej (wyżej); oś „Dziś” i pasy G · E · B · C pokazują je szarym, skośnie kreskowanym pasem przez całą szerokość od początku do końca (trwające – do „teraz”) z podpisem „Odcięcie HH:MM–HH:MM”, a dymek pasów w tym czasie dopisuje „odcięcie – koszty stoją”; pasek energii kolumny „Tygodnia” i „3 dni” – ten sam szary pas i dopisek; w dniu sprzed 1.40.0 czas w nim liczył się jak regeneracja: cisza, koc obciążeniowy, ciepłe światło (starsze liczby tabeli niżej – na godzinę).
- Stan jest liczony w sposób ciągły i obcinany do zakresu 0–100. Porównania używają wartości dokładnych, a wyświetlanie zaokrągla do pełnych jednostek, połówki w górę. Prognoza korzysta z tej samej funkcji.

**Reakcje aplikacji**

- Rezerwa wynosi 15 (ustawiana w zakresie 0–20, poniżej najniższego stanu z check-inu).
- Prognoza na poziomie rezerwy daje tylko ostrzeżenie w planie – przy nim „Najtańsza zamiana” z „Zamień” (N22, D598) i „Wstaw regenerację tutaj” (N3, D599 – obie w „Konwencjach interfejsu”). Ostrzeżenie patrzy od teraz do końca osi dnia, także po porze snu (D690); dziś liczy tak jak pasy energii przy osi – minione niezaczęte bloki planu jak odbyte według planu (D688, „Czytelna energia”).
- Pula jest na poziomie rezerwy, gdy jej stan jest równy rezerwie albo niższy – według dokładnej wartości, nie liczby zaokrąglonej na ekranie; ten jeden próg mają ostrzeżenie, obwódka przy przyczynie, jaśniejszy słupek pasów, pasek kolumny i kropka dnia w miesiącu (D689). Zejście do rezerwy to pierwsza taka chwila dnia albo pierwsza po wzroście puli powyżej rezerwy plus 5. Pasek widgetu zmienia wtedy kolor i zostaje taki, dopóki pula nie wzrośnie powyżej rezerwy plus 5.
- Do tego aplikacja pokazuje ciepły komunikat z regeneracją dobraną do wyczerpanej puli (sposób o najniższym koszcie w tej puli, przy remisie pierwszy z Twojej listy sposobów regeneracji; dla ciała ze startowych – „Leżenie, drzemka”), z przyciskiem „nie dziś”, a w pasku pojawia się znacznik wariantów lżejszej reszty dnia. Dla jednej puli komunikat pojawia się najwyżej raz dziennie, a „nie dziś” ukrywa go do końca dnia.
- Propozycja regeneracji zawsze idzie w parze z wariantem, który zachowuje granicę. Regeneracja zaczęta z komunikatu przesuwa granicę o tyle, o ile opóźnia prognozowany koniec pracy, najwyżej do maksimum, więc odpoczynek nie odbiera nagrody za granicę (Model dnia).
- Regeneracja trwająca nieprzerwanie co najmniej 10 min (blok regeneracji, „Odcinam się”, odpowiedź „regeneracja” na
  pytanie o nieobecność, czas bez bloku po końcu pracy albo przerwa bez bloku od 30 min w ciągu dnia, D196, a także czas
  do wyjaśnienia po odpowiedzi „odpoczynek” i po bloku pracy przy zamrożeniu bez odpowiedzi, D265, od jej początku),
  zaczęta po zejściu puli do rezerwy, najpóźniej 60 min po chwili, gdy po raz pierwszy zobaczysz komunikat, kiedykolwiek
  to nastąpi (zobaczone według rozdziału Timer; D241), także trwająca w chwili tego zobaczenia (D244), albo trwająca już
  w chwili zejścia, daje nagrodę „Reakcja na rezerwę” (rozdział Grywalizacja). 10 min liczy się od późniejszej z chwil:
  początku odpoczynku albo zejścia; zmiana formy odpoczynku (np. czas bez bloku, potem blok regeneracji) nie przerywa
  ciągłości. Liczy się tylko to, czy komunikat zobaczyłeś, nie jak szybko (D241): zejście, którego komunikatu do końca
  dnia nie zobaczyłeś (samo powiadomienie się nie liczy, bo mogło zostać wstrzymane przez „Nie przeszkadzać”, D229), nie
  odbiera nagrody, tak samo jak zejście, przy którym komunikat był w „mniej pytań” tylko cichą ikoną (także po jej
  otwarciu i także zejście sprzed włączenia „mniej pytań”, D157), i zejście tej puli powtórzone tego dnia; „Jest lepiej”
  tego nie zmienia. Komunikat, który czekał w trybie sesji albo zajęć, liczy się od chwili, gdy go zobaczysz po końcu
  trybu; komunikat zobaczony po raz pierwszy później niż 10 min przed efektywną porą snu albo dopiero po niej (np. po
  ciszy nocnej, w porannym rytuale) liczy się jak niezobaczony do końca dnia.
- W trybie sesji i zajęć reakcję widać tylko w kolorze paska, a komunikat czeka do ich końca; w trybie „mniej pytań” komunikat jest cichą ikoną w pasku. O 04:00 nieaktualny komunikat znika.
- W okresie kalibracji reakcje tylko informują, bez wariantów.

**Koszty startowe kategorii** (poznawcza / psychiczna / sensoryczna / fizyczna – za cały blok, D695; D697: koszt na godzinę z 1.39 × 3 × typowa długość bloku – sesja 3 h, wykład 90 min, regeneracja 20 min (× 1 – liczby jak w 1.39; bufor dekompresji liczy się tym kosztem całości), reszta 60 min – zaokrąglony, więc typowy blok schodzi jak przed 1.40.0; w nawiasie koszt na godzinę z 1.39, którym liczą się dni minione; edytowalne, „Przelicz koszty ×N”; ciało – D523; zapisane przez Ciebie koszty się nie zmieniają)

| Kategoria | Koszt |
| --- | --- |
| Sesja tradingowa | 18 / 18 / 18 / 0 (2 / 2 / 2 / 0) |
| Analiza i journaling (dwie kategorie) | 9 / 3 / 3 / 0 (3 / 1 / 1 / 0) |
| Nauka (NotebookLM) | 9 / 0 / 3 / 0 (3 / 0 / 1 / 0) |
| Nauka — słuchanie (wariant, audio z NotebookLM) | 6 / 0 / 0 / 0 (2 / 0 / 0 / 0) |
| Wykład online (nagrywanie, słuchany jednym uchem) | 5 / 0 / 5 / 0 (1 / 0 / 1 / 0) |
| Oglądanie wykładu | 6 / 0 / 3 / 0 (2 / 0 / 1 / 0) |
| Zajęcia zdalne | 6 / 6 / 6 / 0 (2 / 2 / 2 / 0) |
| Projekty (kodowanie) | 9 / 0 / 3 / 0 (3 / 0 / 1 / 0) |
| Prośby domowe (blok próśb; prośba z paska bez bloku – nic, D697; do 1.40.0 na godzinę plus 2 psychiczne za kontakt) | 3 / 9 / 6 / 3 (1 / 3 / 2 / 1) |
| Rutyny i opieka nad zwierzętami | 3 / 0 / 3 / 3 (1 / 0 / 1 / 1) |
| Posiłek | 0 / 3 / 3 / 0 (0 / 1 / 1 / 0) |
| Dojazd, zajęcia stacjonarne — dojazd (wariant) | 3 / 6 / 12 / 3 (1 / 2 / 4 / 1) |
| Dojazd, zajęcia stacjonarne — zajęcia (wariant) | 6 / 12 / 12 / 3 (2 / 4 / 4 / 1) |
| Inne obowiązki i Sprawy domowe (dwie kategorie) | 3 / 3 / 3 / 3 (1 / 1 / 1 / 1) |
| Regeneracja — cisza, koc obciążeniowy, ciepłe światło (wariant; do 1.40.0 także „Odcinam się”) | −1 / −2 / −3 / −1 (−1 / −2 / −3 / −1) |
| Regeneracja — samotny spacer (wariant) | −1 / −3 / −2 / 1 (−1 / −3 / −2 / 1) |
| Regeneracja — gorący prysznic (wariant) | 0 / −1 / −3 / −2 (0 / −1 / −3 / −2) |
| Regeneracja — leżenie, drzemka (wariant) | −3 / −1 / −2 / −3 (−3 / −1 / −2 / −3) |
| Regeneracja — przerwa od ekranu (wariant) | −1 / 0 / −2 / 0 (−1 / 0 / −2 / 0) |
| Regeneracja — gra, film przy komputerze (wariant) | −1 / −1 / 0 / 0 (−1 / −1 / 0 / 0) |

Nowa podkategoria dostaje 3 / 3 / 3 / 0 (D697; wcześniej 1 / 1 / 1 / 0), nowy sposób regeneracji w kreatorze −1 / −1 / −1 / 0 (jak w 1.39).

**Przykład** (stan po kroku: poznawcza / psychiczna / sensoryczna / fizyczna; bufor przejścia ustawiony na 0, żeby godziny były okrągłe; koszty startowe za cały blok (D697), sesja NY z własnym kosztem 18 / 9 / 9 / 0; przykład sprzed 1.40.0 – koszt na godzinę – `docs/archiwum/model-energii-1-39.md`, dzień zapisany tamtą wersją liczy się tak dalej)

| Krok | Stan |
| --- | --- |
| 07:40 check-in po porannej rutynie: głowa trochę i trochę (wynik 2), emocje trochę i trochę (2), bodźce trochę i nie (1), ciało trochę i nie (1) | 65 / 65 / 85 / 85 |
| 08:00–11:00 sesja Londyn (18 / 18 / 18 / 0 za całą sesję) po „Zacznij” o 08:00, z obecnością do końca; w połowie sesji – połowa kosztu | 47 / 47 / 67 / 85 |
| 11:00–11:35 samotny spacer (−1 / −3 / −2 / 1) | 48 / 50 / 69 / 84 |
| 11:35–12:05 prośba z kolejki bez bloku – nic nie kosztuje (D697), bez kontaktu (D696) | 48 / 50 / 69 / 84 |
| 12:05–12:35 obiad (0 / 3 / 3 / 0) | 48 / 47 / 66 / 84 |
| 12:35–13:00 opieka nad zwierzętami (3 / 0 / 3 / 3) | 45 / 47 / 63 / 81 |
| 13:00–14:00 nauka (9 / 0 / 3 / 0); wykład online 13:00–14:00, zaplanowany w tle, biegnie w tle (5 / 0 / 5 / 0, pełny koszt, D651) – sumują się | 31 / 47 / 55 / 81 |
| 14:00–17:00 sesja NY z własnym kosztem 18 / 9 / 9 / 0 po „Zacznij” o 14:00, z obecnością do końca; o 16:40 głowa schodzi do rezerwy (15), pasek zmienia kolor, komunikat czeka do końca sesji | 15 / 39 / 47 / 81 o 16:40 |
| 17:00 koniec sesji NY, ostatniego bloku pracy; tryb sesji kończy się o planowanym końcu (D227), a komunikat proponuje leżenie, bo wyczerpana jest pula poznawcza | 13 / 38 / 46 / 81 |
| 17:00–17:30 leżenie z propozycji (−3 / −1 / −2 / −3); nagroda „Reakcja na rezerwę” zostaje: leżenie zaczęło się po zejściu o 16:40 i przed upływem 60 min od zobaczenia komunikatu, który czekał na koniec sesji (D241, D244) | 16 / 39 / 48 / 84 |
| 17:30–17:35 czas bez bloku nic nie zmienia (D696); 17:35 sygnał „Zatyczki”: bodźce −10, pasek raz proponuje tryb „mniej pytań” | 16 / 39 / 38 / 84 |

## Bloki

Wszystko w aplikacji jest blokiem. Nie ma osobnej listy zadań, więc aplikacja nie dubluje Notion.

**Co ma blok**

- Kategorię (z opcjonalnym wariantem i własnym kosztem), planowany początek i długość albo kotwicę (np. „po sesji NY”), oznaczenie „stały” lub „elastyczny”, planowane miejsce (pierwszy plan albo tło, domyślnie z kategorii), koszt energii i notatkę (pola „Oznaczenie” nie ma – D467).
- Nazwę (D430, D431, jak tytuł wydarzenia w Google Calendar; do 120 znaków, T1017–T1023): pole „Nazwa” na górze panelu bloku, nad „Kategorią” – w planie dnia, w szablonach i w seriach – i na górze okienka „Nowy blok” w „Tygodniu” (nazwa idzie do bloku i do panelu po „Więcej”); przy każdym nowym bloku („+ Blok”, Ctrl+N, zakres na osi, okienko i „Więcej” z „Tygodnia”, nowy blok na osi „Szablonów”) kursor od razu w nim, a Enter w nim zapisuje blok (D461; blok szablonu jest już zapisany – Enter zatwierdza nazwę); w istniejącym bloku Enter tylko zatwierdza nazwę. Puste pole albo same spacje – blok nazywa się jak dotąd (zadanie, rutyna, prośby, wariant, kategoria; tak mówi podpowiedź pola). Kafelek bloku z nazwą („Dziś”, oś szablonu, „Tydzień”, „3 dni”): nazwa w miejscu kategorii, przy godzinach małym drukiem to, jak blok nazywałby się bez niej („09:00–09:45 · Analiza”; te same słowa – raz; kafelek bez linii godzin – sama nazwa). Pasek pulpitu, komórka miesiąca, wyszukiwarka – nazwa; „Agenda” – nazwa, kategoria w linii z długością. Dzień z szablonu i wystąpienie serii dostają nazwę bloku szablonu albo serii; zmiana nazwy w jednym dniu zmienia tylko ten dzień (w wystąpieniu serii – pytanie o zakres jak przy innych polach). Zajęcia z PDF zjazdów mają nazwę „<przedmiot> · <forma>” (D357) – także w „Tygodniu”, „3 dniach”, „Agendzie” i miesiącu; blok zadania (D384) nazywa się tam tytułem zadania jak w „Dziś”, a blok wyjęty z planu po starcie (D336) zachowuje nazwę i tytuł zadania z chwili startu (zapisane w zdarzeniu startu każdą drogą – klik, automatyczny start bloku stałego, „odbył się” w rytuale, posiłek po nieobecności, T1024 – także blok dodany ręcznie i przemianowany tylko tego dnia; start zapisany przez wersję przed 1.19.0 – nazwa z migawki dnia), z kategorią przy godzinach jak w „Tygodniu”. Nazwę zmienisz też w miejscu (N9, D591): F2 przy jednym zaznaczonym bloku albo dwuklik w nazwę na kafelku („Dziś”, „Tydzień”, „3 dni”, „Szablony”) stawia pole na kafelku; Enter i klik obok zapisują, Esc anuluje, puste pole – blok nazywa się jak dotąd. Zmiana w miejscu dotyczy tylko tego dnia także dla wystąpienia serii (bez pytania o zakres; pytanie zostaje w panelu). W „Tygodniu” i „3 dniach” klik w nazwę otwiera dzień po 300 ms (żeby dwuklik mógł zacząć nazwę); każde inne kliknięcie siatki, F2, Esc i zmiana tygodnia to otwarcie odwołują. W polu Delete, Ctrl+A, strzałki i Esc należą do pola.
- Notatka bloku (panel bloku w planie dnia i w szablonach; kafelek osi, notatki próśb, wyszukiwarka, CSV i historia – tekst
  bez zmian, D388) jest tekstem Markdown w pliku, do 10 000 znaków (wcześniej 2000: starsza wersja aplikacji tnie dłuższą na
  2000, więc przy notatce dłuższej niż 2000 znaków i obecnym w folderze komputerze ze starszą wersją pod edytorem jest
  ostrzeżenie). Edytor pokazuje formatowanie na żywo: pogrubienie, kursywa (Ctrl B, Ctrl I), przekreślenie, nagłówki H1–H3,
  listy punktowane i numerowane, pola wyboru (klik zapisuje od razu, nigdzie się nie liczy), cytat, kod i blok kodu, link
  (http i https otwiera domyślną przeglądarkę, inne adresy zostają tekstem). Pojedynczy Enter starej notatki to łamanie
  linii i tak wraca do pliku; samo otwarcie notatki niczego nie zapisuje. „Powiększ” rozwija notatkę na całe okno, Esc
  albo „Pomniejsz” wraca z tekstem (T660–T665).
- Załączniki i linki bloku (D410, T811–T817): sekcja „Załączniki” w panelu bloku dnia, bloku szablonu i serii – pliki
  („Dołącz plik…”, upuszczenie z Eksploratora na panel albo na kafelek bloku w „Dziś” i „Szablonach”) i linki („Dodaj link”,
  Ctrl V adresu poza polem tekstowym, adres przeciągnięty z przeglądarki). Pozycja: obraz z miniaturą, inny plik z ikoną rodzaju,
  nazwą i rozmiarem, link z ikoną strony, tytułem i domeną; klik otwiera; „Zmień nazwę”, „Pokaż w folderze”, „Usuń” (bez pytania,
  „Cofnij”); „Otwórz wszystko (N)” od dwóch. Blok dnia pokazuje też załączniki swojego szablonu i serii z dopiskiem; zmienia się je
  tam, gdzie leżą. Na kafelku znaczek 📎 z liczbą („Dziś”, „Szablony”, „Tydzień”). Usunięcie bloku z szablonu (też całego
  szablonu), „To i następne” i „Cała seria” zabierają załączniki tego bloku szablonu albo serii ze wszystkich dni, także
  minionych, i własne załączniki dni od daty usunięcia – do kosza na 30 dni, z „Cofnij” tej zmiany („Usuń z szablonu” –
  pasek „Usunięty z szablonu: <nazwa> · Cofnij”, D420); „Zakończ serię” zostawia załączniki serii i dni przed końcem, a
  wystąpienia po końcu zmienione pojedynczo, które znikają z planu, oddają swoje do kosza – tak samo dzisiejsze niezaczęte
  wystąpienie, które zdejmuje z dzisiejszego planu; gdy listy załączników nie da się odczytać, seria i tak się kończy, a te
  załączniki zostają (D415, D421, D423, T841–T849, T920–T934).
- Bloki stałe to sesje, wykłady, zajęcia i jednorazowe terminy; nie przesuwa się ich początek. **Sztywna oś (D708, D701):** nic nie przesuwa się samo – prognoza (oś „Dziś”) stawia każdy blok elastyczny o własnej godzinie w tej godzinie (gdy minęła, a blok się nie zaczął – od teraz): poprzedni blok, który się przeciąga albo zaczął później, ani blok, który skończył się wcześniej, go nie przestawiają („Przedłuż” – i krawędź trwającego – działa jak dotąd, D708 p. 4: bloki, na które przedłużony nachodzi, idą za nim, póki nachodzi); elastyczny zapisany na bloku stałym albo chronionym stoi obok niego (bez przeskoku), a kolejne nie spychają się za stały. Blok „po bloku” stoi za swoją kotwicą; tylko blok bez własnej godziny idzie za poprzednim (z buforem przejścia) i przeskakuje stały. Nakładanie jest widoczne (kafelki obok siebie); gdy biegnący blok z przodu nachodzi na kolejny blok, który przesuwa reszta dnia (od D736 każdego rodzaju – także stały i chroniony; nie sesja, także czekająca na „Zacznij”, wykład, zajęcia – zjazdu, zdalne, stacjonarne – ani dojazd, D737–D739; nie bufor ani regeneracja po bloku, T3722), nad osią „Dziś” stoi linia „Nachodzi na „X” · Przesuń resztę o N min” – przycisk to „Przesuń resztę dnia o…” od tego bloku o te minuty (D672; X i cała reszta po nim, D736), nic bez kliknięcia. W minutach dnia (granica, koniec pracy, pora snu) blok elastyczny czekający pod biegnącym liczy się tylko poza nim; blok stały (i czekający na „Zacznij”) pod nim – w pełni (D701). Prognoza energii tak samo: z przodu jest biegnący, czekający kosztuje poza nim (koszt całości – na jego minuty poza biegnącym, a gdy ich nie ma – na jego końcu). Elastyczny biegnący, gdy zaczyna się stały (sam według planu albo „Zacznij” kliknięte), biegnie dalej w tle obok stałego do swojego planowanego końca i tam kończy się sam (D701, zastępuje pauzę z D350; „Cofnij” startu stałego wraca go na pierwszy plan); gdy w tej chwili był już po swoim planowanym końcu, pauzuje jak przed 1.42 (D350, T3346 – w tle nie miałby końca; nic nie kończy się samo, D708); oba kosztują pełną liczbę.
- Blok stały zaplanowany na pierwszym planie zaczyna się sam o czasie z planu na pierwszym planie (widoczne w liście
  „zrobione automatycznie”), także gdy biegnie inny blok. Wyjątkiem jest sesja (stały blok kategorii rodzaju sesja, np.
  „Sesja tradingowa”, także wieczorny), która zaczyna się dopiero po „Zacznij” (dalej: bloki czekające na „Zacznij”;
  D192, D467; bloki do niej zakotwiczone według D194): od planowanego startu do planowanego końca pasek
  pokazuje cicho „NY 14:00 · Zacznij · Odwołaj”, także w czasie regeneracji i po niej oraz po „Wracam”, a blok
  niezaczęty do końca tego czasu liczy się jak odwołany; czas przed kliknięciem nigdy nie jest „do potwierdzenia”, a
  blokada usypiania zaczyna się od kliknięcia. Biegnący wtedy blok elastyczny nie pauzuje – biegnie dalej w tle obok
  stałego do swojego planowanego końca i tam kończy się sam (D701; tak samo przy samoczynnym starcie stałego); już po swoim planowanym końcu – pauzuje (D350, T3346). Chroniony blok życia zostaje na pierwszym
  planie, przesuwając stały w tło z pełnym kosztem (sesja w tle nic nie kosztuje, D202). Biegnący blok regeneracji też
  zostaje na pierwszym planie, a inny blok stały (np. zajęcia zdalne) jest do jego końca „do potwierdzenia” i dopiero
  potem biegnie; tryb zajęć i blokada usypiania działają w tym czasie według planowanego czasu bloku stałego (blokada
  chroni wtedy tylko przed uśpieniem systemu, a ekran może się wygasić, poza komputerem nagrywającym w czasie wykładu,
  D184), a koniec regeneracji („Dalej” albo jej koniec) uruchamia czekający blok stały, nie następny blok elastyczny.
  Gdy regeneracja „poza komputerem” skończyła się wcześniej, pytanie po powrocie pokazuje się też w trybie zajęć, cicho
  w pasku, a odpowiedź „skończył się o 14:10” uruchamia czekający blok stały od tej chwili, nie wcześniej niż od jego
  planowanego startu. Gdy do planowanego końca bloku stałego pasywnego (kategoria „Zajęcia zdalne”) regeneracja się nie
  skończy i nie odpowiesz na to pytanie, regeneracja kończy się wstecz o planowanym starcie bloku, jako działanie
  automatyczne z „Cofnij” i linią „Drzemka do 14:00 · popraw”, a blok liczy się jak blok pasywny bez obecności (Model
  dnia, D182): do rytuału jak zaplanowany, a pytanie o koniec regeneracji przechodzi do jego wiersza w rytuale (D189).
  Blok stały, którego planowany koniec już minął, się nie zaczyna i liczy się jak odwołany (Model dnia; poza blokiem
  pasywnym wstrzymanym regeneracją, wyżej), a bloki do niego zakotwiczone są odwołane razem z nim, z „Przywróć” w pasku;
  potwierdzenie bloku stałego później przywraca też je. Blok stały zaplanowany w tle zaczyna się w tle i niczego nie
  pauzuje. W trybie „Odcinam się” bloki stałe się nie zaczynają, a ich czas jest „do potwierdzenia” (poza blokami
  czekającymi na „Zacznij”, które czekają dalej, D206). Czas bloku stałego sprzed pierwszego użycia komputera jest
  osobną częścią „do potwierdzenia” i, jak cały blok do potwierdzenia, bez Twojego potwierdzenia nigdy nie staje się
  pracą.
- Chroniony blok życia nigdy nie przeskakuje za blok stały: zostaje przed nim, a miejsca ustępują elastyczne bloki pracy, jeśli wybierzesz taki wariant.
- Elastyczny blok oznaczasz jako skończony albo niedokończony przy „Dalej” albo w rytuale. Reszta niedokończonego bloku staje się powiązaną kontynuacją, w dalszej części dnia albo innego dnia, a kalibracja sumuje realny czas obu części.

**Kategorie**

- **Drzewo kategorii (D510):** trzy poziomy – kategoria (ogólna: sama nazwa, bez kosztu i właściwości) → podkategoria (koszt domyślny i wszystkie właściwości z tego rozdziału: klasa, miejsce, w tle, ochrona, kolor, kalendarz) → wariant (opcjonalny: własny koszt i miejsce albo „jak podkategoria”). Poniżej „kategoria” z właściwościami to podkategoria drzewa. Dzisiejsze kategorie stają się podkategoriami z tymi samymi identyfikatorami (bloki, szablony, historia, statystyki i kalendarze bez zmian), pogrupowane: Praca (Sesja tradingowa, Analiza, Journaling, Inne obowiązki), Nauka (Nauka, Wykład online, Oglądanie wykładu, Zajęcia zdalne, Dojazd i zajęcia stacjonarne; „Nauka — słuchanie” zostaje wariantem Nauki), Dom i opieka (Posiłek, Rutyny i opieka nad zwierzętami, Prośby domowe, Sprawy domowe), Wolne (Regeneracja, Projekty), własne – „Inne”. Starsze dane czytają się jako to drzewo bez żadnego zapisu, tak samo na każdym komputerze. Kategorie i przynależność podkategorii działają od razu (nie są ustawieniem z datą) i silnik ich nie czyta; warianty, jak koszty i właściwości podkategorii, są ustawieniem z datą. Dodawanie i usuwanie na każdym poziomie jest w „Kategoriach” w Ustawieniach (usunięcie to archiwizacja); usunięcie kategorii z podkategoriami pyta – domyślnie „Przenieś do …” („Inne”), albo „Usuń też podkategorie” – potem „Cofnij”. „Inne” zawsze jest, stoi na końcu i nie da się jej usunąć (można przemianować); podkategoria, której kategorii nie ma albo jest w archiwum, jest w „Inne”. W panelu bloku jedna lista „Podkategoria” z nagłówkami kategorii (bez pustych i zarchiwizowanych), pod nią „Wariant”. Starsza wersja na drugim komputerze, która zobaczy zmianę drzewa, od razu proponuje instalację nowej (w nocy bez czekania 24 h, jak D501). Ekran: każda kategoria to pole z nazwą, „Usuń” i swoimi podkategoriami (wiersz podkategorii jak dotąd; w „więcej” także jej kategoria – zmiana przenosi; kategoria w archiwum stoi tam jako „<nazwa> (w archiwum)”); wariant stoi pod podkategorią w „więcej”: nazwa, włącznik „koszt jak podkategoria” albo trzy liczby, miejsce „jak podkategoria” albo własne, „Usuń” (archiwum) i „+ Wariant” – nowy wariant jest „jak podkategoria”, a zmiany wariantów obowiązują od daty z „Od kiedy”. Lista „Podkategoria” z nagłówkami jest też przy zadaniu w „Sprawach” i w okienku nowego bloku „Tygodnia”; Ctrl K znajduje kategorie, podkategorie i warianty i otwiera je w tym drzewie.
- **Długość domyślna (D662, D663):** podkategoria i wariant mogą mieć „Długość domyślną” (pole w wierszu w Ustawieniach → Kategorie i w oknach ✎ / „+ Nowa…”; puste – brak, u wariantu – jak podkategoria; od 5 min do doby). Zmiana obowiązuje od dziś, jak w ✎, bez względu na „Od kiedy”. Nowy blok bez przeciągniętego zakresu (Ctrl+N, „+ Blok”, klik w „Szablonach”, okienko „Tygodnia” i Kalendarza) ma długość domyślną swojej podkategorii, a bez niej 60 min. Gdy w panelu (nowy blok, Twój blok w „Dziś”, blok szablonu, blok serii) albo w okienku „Tygodnia” zmienisz podkategorię lub wariant niezaczętego bloku, który ma jeszcze długość z poprzedniego wyboru (jego domyślną albo 60 min), blok dostaje długość domyślną nowego wyboru; długość ustawiona ręcznie zostaje, tak samo przy wyborze bez długości domyślnej. Blok z przeciągniętego zakresu ma długość Twoją – zostaje przy zmianie podkategorii, także po pierwszym zapisie, dopóki panel go pokazuje; przeciągnięcie w „Tygodniu” tylko przez dni, bez ruchu w górę ani w dół, liczy się jak klik. Zmiana grupowa i „zwykle trwa …” z historii działają jak dotąd. W panelu bloku pod „Długość” przycisk „Zapisz długość na stałe w <źródło>” (jak D649) działa też dla bloku spoza szablonu: źródło według kolejności kosztu – rutyna (blok rodzaju „rutyna” bez własnych kroków), wariant, podkategoria; przycisk jest, gdy długość bloku różni się od tego, co daje źródło (także gdy długości domyślnej jeszcze nie ma), a zapis od dziś sięga dnia bloku (późniejsza zmiana ustawień z datą przed tym dniem – bez przycisku; rutyna bez kroków w wersji dnia – następne źródło), nie po wariancie dnia ani przy serii, buforze, sesji, wykładzie. Podkategoria i wariant dostają długość domyślną od dziś (dymek „Zapisano długość 45 min na stałe w podkategorii „X” od dziś · Cofnij”). Rutyna (D663) – kroki jej wersji z dnia bloku dostają czasy proporcjonalnie, w pełnych minutach, każdy co najmniej 1 min, suma równa długości bloku; resztę z zaokrągleń dostają kroki o największych resztach (remis – wcześniejszy krok); dymek „Zapisano długość 45 min na stałe w rutynie „X” – kroki proporcjonalnie · Cofnij” przywraca kroki sprzed. Długość krótsza niż jedna minuta na krok albo krok dłuższy niż 240 min – nic nie zapisane, dymek mówi dlaczego. Starsza wersja (do 1.38.1) zapisująca listę wariantów gubi ich długość domyślną.
- Każda kategoria ma klasę (praca, życie i opieka, wolne), koszty energii, kolor oraz właściwości:
  - **miejsce:** przy komputerze, pasywnie przy komputerze albo poza komputerem;
  - **w tle:** czy blok może biec równolegle z innym;
  - **ochrona:** „chroniony” (warianty nigdy go nie skracają ani nie przenoszą) i „nie przenosić na jutro”;
  - **nie usypiaj komputera:** dopóki blok biegnie, system nie usypia się, a ekran nie wygasza się tylko na komputerze z
    najnowszą obecnością, przy którym było wejście w ostatnich 10 min (sprawdzane co 15 s; potem ekran gaśnie według
    ustawień Windows, a system dalej nie zasypia, D211; zablokuje się tylko z wygaszaczem z hasłem, zasadą bezczynności
    albo logowaniem po zgaśnięciu ekranu, D220), a na komputerze nagrywającym przez cały wykład, także w „Odcinam się”
    (D184; E0 sprawdza, czy nagrywanie działa przy wygaszonym ekranie, a jeśli tak, ekran może gasnąć); na innych
    komputerach blokada chroni tylko przed uśpieniem systemu;
  - **kontakt z ludźmi:** po takim bloku dłuższym niż 30 min aplikacja sugeruje chwilę samotności (rozdział Timer);
  - **tryb zajęć:** w czasie bloku działa tryb zajęć (rozdział Timer);
  - **nie przerywa regeneracji:** blok w tle nie odbiera regeneracji równoległemu blokowi regeneracji ani czasowi bez bloku po końcu pracy i liczy się tylko do budżetu pracy (Model dnia).
- **Kalendarze (D419, D425, D427, D428, SNT2):** kalendarz to grupa kategorii z nazwą i kolorem z palety; każda kategoria należy do jednego kalendarza (domyślnie „Moje”, który zawsze istnieje – można go przemianować, przekolorować i ukryć, nie usunąć), a blok jest w kalendarzu swojej kategorii; wydarzenie całodniowe ma własne pole „Kalendarz” (domyślnie „Moje”) i należy do wybranego kalendarza. Kalendarze (najwyżej 12) dodajesz, nazywasz, kolorujesz i usuwasz w Ustawieniach (usunięty oddaje kategorie do „Moje”, „Cofnij”), kategorię przypisujesz w jej wierszu, wydarzenie – w jego karcie (pole jest przy dwóch kalendarzach lub więcej); zmiana działa od razu i nie jest ustawieniem z datą. Koszt, budżet pracy i reszta silnika liczą się z kategorii – kalendarz ich nie zmienia. Starsze dane bez kalendarzy to jeden kalendarz „Moje” ze wszystkimi kategoriami. Odznaczony kalendarz ukrywa swoje bloki i wydarzenia tylko w widokach okna („Dziś”, „Tydzień”, „3 dni”, „Agenda”, miesiąc), z napisem „ukryte: N” i przyciskiem „Pokaż wszystkie (K)” (K – odznaczone kalendarze; jedno kliknięcie włącza wszystkie; UX17) – energia, granica dnia, pasek pulpitu i powiadomienia liczą je dalej; żetony kalendarzy nad widokiem pokazują się tylko przy dwóch kalendarzach lub więcej (przy jednym zapamiętane ukrycie nie działa), wybór pamięta ten komputer (nie folder danych). Żetony stoją nad osią „Dziś”, w „Tygodniu”, „3 dniach” i „Agendzie” (pod przełącznikiem widoków, ten sam wybór we wszystkich) i nad siatką miesiąca w „Kalendarzu”; „ukryte: N” to bloki i wydarzenia całodniowe tego, co widok pokazuje (tydzień – cały tydzień). Ukrycie nie rusza krzywej energii, nagłówków dni (granica, regeneracja), kropek obciążenia i energii w miesiącu (N21), budżetu, rozsuwania bloków, paska, Ctrl K ani statystyk; kliknięcie i przeciągnięcie w siatce dotyczą widocznych bloków, a ukryty blok nie zasłania pustego miejsca. Oś „Dziś” ma te same godziny co bez ukrycia. Wynik Ctrl K z ukrytego kalendarza pokazuje się mimo ukrycia (D427): otwiera dzień z panelem bloku albo kartę wydarzenia, a kafelek na osi (pasek wydarzenia) jest widoczny z podpisem „z ukrytego kalendarza <nazwa>”, dopóki panel albo karta są otwarte; blok trwający ukrytego kalendarza chowa się na osi jak inne (widać go na pasku pulpitu, D428). Otwarta karta wydarzenia całodniowego zamyka się, gdy odznaczysz jego kalendarz (karta z Ctrl K zostaje). „Agenda” dla dnia, któremu ukrycie zabrało wszystko, pisze „ukryte: N” zamiast „nic”. Rozsuwanie bloków liczy też ukryte; gdy przesunie bloki ukrytego kalendarza, linia w oknie („Tydzień”, „3 dni”; w „Dziś” powiadomienie okna) mówi „Przesunięto N bloków (w tym M ukrytych)”, a pasek pulpitu bez zmian (D428).
- Kategorie startowe (opcję „po końcu pracy jak projekt” mają domyślnie Nauka, Nauka — słuchanie, Oglądanie wykładu i Journaling: blok zaczęty po pierwszym końcu pracy liczy się wtedy jak projekt i nie otwiera pracy ponownie, a zaplanowany co najmniej 30 min po ostatnim innym bloku pracy ma oznaczenie „po pracy”, Model dnia, D195, D209):

| Kategoria | Klasa | Miejsce | W tle | Ochrona | Nie usypiaj | Kontakt |
| --- | --- | --- | --- | --- | --- | --- |
| Sesja tradingowa | praca | przy komputerze | tak | — | tak | — |
| Analiza | praca | przy komputerze | nie | — | — | — |
| Nauka (NotebookLM) | praca | przy komputerze | nie | — | — | — |
| Nauka — słuchanie (wariant) | praca | pasywnie | nie | — | — | — |
| Wykład online (nagrywanie) | praca | pasywnie | tak, domyślnie w tle | — | tak | — |
| Oglądanie wykładu | praca | pasywnie | nie | — | — | — |
| Zajęcia zdalne | praca | pasywnie | nie | — | — | tak |
| Inne obowiązki | praca | przy komputerze | nie | — | — | — |
| Posiłek | życie i opieka | poza komputerem | nie | chroniony | — | — |
| Rutyny i opieka nad zwierzętami | życie i opieka | poza komputerem | nie | chroniony, nie przenosić | — | — |
| Prośby domowe | życie i opieka | poza komputerem | nie | — | — | tak |
| Dojazd, zajęcia stacjonarne | praca | poza komputerem | nie | — | — | tak |
| Regeneracja | wolne | poza komputerem (wariant gra, film: przy komputerze) | nie | chroniony | — | — |
| Projekty | wolne | przy komputerze | nie | — | — | — |
| Journaling | praca | przy komputerze | nie | — | — | — |
| Sprawy domowe | życie i opieka | poza komputerem (wariant przy komputerze: opłaty, zamówienia, wizyty, D222) | nie | — | — | — |

- Domyślne miejsce bloku to pierwszy plan; tylko wykład online (nagrywanie) zaczyna się domyślnie w tle. Domyślnie tryb zajęć mają zajęcia zdalne, a opcję „nie przerywa regeneracji” wykład online (nagrywanie).
- Opcja „nie usypiaj komputera” działa na wskazanych komputerach: przy wykładzie na tym, który wskażesz jako
  nagrywający, a przy sesji (i innym bloku kategorii z tą opcją) na komputerze prowadzącym w chwili startu bloku (zapisanym w zdarzeniu
  startu) i dodatkowo na każdym, przy którym była obecność w 30 min przed startem, oraz na każdym, który w czasie bloku
  zostanie prowadzącym albo przy którym w czasie bloku będzie obecność, od tej chwili do końca bloku; ekran trzyma tylko
  komputer z najnowszą obecnością, przy którym było wejście w ostatnich 10 min (D211), więc na komputerze z platformą,
  przy którym Cię nie ma, ekran gaśnie według ustawień Windows (blokuje się tylko z wygaszaczem z hasłem, zasadą
  bezczynności albo logowaniem po zgaśnięciu ekranu, D220). Na każdym z tych komputerów blokada trwa do rzeczywistego
  końca bloku (przy sesji: koniec przy ostatnim wejściu, „Skończyłem”, „Dalej”, „Koniec pracy”, „Odcinam się” albo
  planowany koniec z potwierdzonym „Przedłuż”; przy innych blokach „Skończyłem: <nazwa>”, „Dalej” albo koniec z planu), bez
  doliczania czasu po nim; koniec przy ostatnim wejściu jest znany dopiero po 30 min bez obecności i bramce
  prowadzącego, więc blokada systemu trwa do tej chwili, a ekran i tak gaśnie po 10 min bez wejścia (D211). W „Odcinam
  się” jest zwalniana, poza nagrywaniem (sesja kończy się wtedy, D206), a ekran może się wtedy wygasić, poza komputerem
  nagrywającym (D184). Gdy trzyma ekran, Windows nie zablokuje go sam po bezczynności (blokada ręczna, np. Win+L,
  działa), co opis opcji w ustawieniach mówi wprost, z dopiskiem „na zasilaniu z sieci” (D186, sprawdzane w E4a), a
  także, czy i kiedy ten komputer się zablokuje (tryb strażnika czyta włączenie wygaszacza, wskazany plik wygaszacza,
  który musi istnieć, czas wygaszacza, jego hasło i zasadę bezczynności, a na laptopie z nowoczesnym trybem wstrzymania
  także opóźnienie logowania po zgaśnięciu ekranu; opis mówi np. „zablokuje się po 15 min bez ruchu” albo „zablokuje się
  po zgaśnięciu ekranu”); gdy nie, opis i kreator podpowiadają jednym przyciskiem ustawienia wygaszacza Windows, a
  aplikacja sama niczego nie zmienia (D220, E4a sprawdza to na domyślnych ustawieniach Windows, na laptopie przy żądaniu
  zasilania trzymanym przez pomocnika i na stacjonarnym po ustawieniu wygaszacza z powrotem na „(Brak)”); zablokowany
  ekran nie kończy bloku pasywnego z tą opcją. Zamknięcie pokrywy laptopa usypia go mimo blokady. Blokadę usypiania
  trzyma pomocnik (żądania zasilania systemu i wykonania), a aplikacja tylko żądanie ekranu, bo żądania Electrona nie
  chronią przed uśpieniem laptopa z nowoczesnym trybem wstrzymania; aplikacja wysyła pomocnikowi żądany stan przy każdym
  jego starcie i co 15 s, a pomocnik potwierdza, co trzyma; bez potwierdzenia w ciągu 2 s, także gdy pomocnik jest
  niedostępny, aplikacja trzyma blokadę sama, a wtedy przy trzymanym ekranie działa tylko żądanie ekranu (Electron
  trzyma jeden rodzaj naraz). Pomocnik działający w tle, który przez 30 kolejnych tyknięć co 1 s nie dostaje stanu od
  aplikacji (przerwa ponad 5 s między tyknięciami, np. po wybudzeniu, zaczyna liczenie od nowa; wejście czyta osobny
  wątek), zwalnia wszystko i kończy się; takie wyjście nie liczy się jako awaria, a reguła nie dotyczy pomocnika
  instalacji, który działa przy zamkniętej aplikacji. Strażnik trzyma swoje żądanie, aż pomocnik uruchomionej przez
  niego aplikacji potwierdzi blokadę nazwanym mutexem (tworzy go i zamyka razem z żądaniem systemu jeden wątek
  pomocnika, a strażnik tylko sprawdza, czy istnieje), najwyżej 60 s. E4a sprawdza to przez powercfg /requests (jako
  administrator) oraz na baterii z wygaszaniem ekranu po 1 min (blok 30 min i Win+L w czasie nagrywania), a także zabija
  pomocnika w trakcie bloku: w ciągu 10 s blokada systemu jest znowu trzymana. Na baterii taki laptop i tak może zasnąć
  kilka minut po czasie uśpienia z ustawień Windows, więc pasek pokazuje wtedy raz na blok cichą linię „Na baterii
  laptop może zasnąć · podłącz zasilanie” (D190), także jako cichą kopię z nazwą laptopa na komputerze z obecnością
  (stan zasilania jest w obecności); tylko dla laptopa, który trzyma blokadę z powodu bloku (komputer nagrywający albo
  komputer startu), sprawdzane przy starcie bloku i przy przejściu na baterię (zdarzenia zasilania Electrona).
- Warianty kategorii (np. słuchanie, sposoby regeneracji, dojazd) należą do swojej kategorii: zmiana wariantu nie jest zmianą kategorii. Każda podkategoria może mieć warianty (D510); „sposoby regeneracji” to warianty podkategorii „Regeneracja” w drzewie (osobnej sekcji w Ustawieniach nie ma). Gdy dwa bloki stałe zaplanowane na pierwszym planie, o równej sumie kosztów, wypadają naraz, na pierwszym planie jest ten z trybem zajęć, a potem ten, który zaczął się wcześniej.
- Kategorie, typy dni, osoby, sposoby regeneracji i elementy pokoju mają stałe identyfikatory. Usunięcie to archiwizacja: pozycja znika z wyboru, ale zostaje w historii, licznikach i eksporcie. Wyjątek: podkategoria, której dodanie jeszcze czeka na datę (nic się z nią nie liczyło), znika całkiem – razem ze zmianą, która ją dodaje (UX14, T2353).

**Bloki w tle**

- Na pierwszym planie biegnie jeden blok, w tle dowolnie wiele.
- Stałe bloki w tle zaczynają się i kończą same, o czasie z planu (sesja zaczyna się tylko po „Zacznij”, D192); widget ma przy każdym z nich przyciski „Skończyłem: <nazwa>” (dawniej „Zakończ teraz”, D680; przy sesji jak D203) i „Przedłuż”. Elastyczne włączasz i kończysz ręcznie.
- Gdy w tym samym czasie wypadają dwa bloki stałe zaplanowane na pierwszym planie, na pierwszym planie jest ten o wyższej sumie kosztów (suma kosztów czterech pul, T1526), a drugi biegnie w tle z pełnym kosztem, nawet jeśli jego kategoria nie biegnie w tle (sesja w tle nic nie kosztuje, D202); plan ostrzega o takim nakładaniu się. Blok stały zaplanowany w tle biegnie obok z kosztem tła.
- **Blok obok z własnym startem (D963, D965, 1.55):** blok grupy równoległej (D492) może zaczynać się później niż jej pierwszy blok – nowy blok z kolumny godzin „Dziś” na zajętej godzinie (D953 b) stoi obok bloku, który tam trwa, od klikniętej godziny. Trzyma odstęp od startu pierwszego bloku grupy (minuty zegara – także w dobie 23 i 25 h, T5298) i jedzie z nim (przesunięcie, opóźnienie w prognozie, przeniesienie grupy z nim, T5293); prognoza, energia i timer liczą go jak blok obok (D493), a start grupy nie zaczyna go przed chwilą, w której grupa naprawdę ruszyła (jej pierwszy blok, a bez niego najwcześniej zaczęty blok grupy mniej swojego odstępu – kilka zaczętych jednym kliknięciem: największy odstęp, T5305), + odstęp (D970, T5285); póki grupa biegnie (także pierwszy blok zaczęty sam, zanim dodano blok obok – od pierwszego startu bloku jego grupy to grupa jak zaczęta razem, także dla „Start” bloku grupy przy nim, T5303, T5308, T5311–T5313), o tej chwili zaczyna się sam, w tle (`block.start`, reguła `besideStart`, z „Cofnij” – cofnięty sam już nie wraca, T5302; nie, gdy grupa skończyła się do tej chwili, także koniec zapisany później – zamknięcie aplikacji, stały o planowanym końcu, T5309; przy „Odcinam się” i prośbie czeka do ich końca, T5310; pasek: „<nazwa> zaczęty o HH:MM (w grupie, o swojej godzinie)”, T5299). Poza swoim oknem nie trzyma osi (blok za grupą idzie za blokiem z przodu, a po luce w grupie łańcuch przeskakuje jego okno, T5294). Nowy blok obok staje od klikniętej godziny względem pierwszego bloku tak, jak rysuje go oś, nigdy przed teraz (T5295). Zmiana jego miejsca wyjmuje go z grupy jak każdy blok grupy (D497, D498, D970, T5283); pierwszy blok, który znika, zastępuje blok obok o najmniejszym odstępie, a bloki zachowują swoje godziny (T5282). Starsza wersja pokazuje go od startu pierwszego bloku (T5280); gdy ruszy jego albo pierwszy blok, odstęp nie wraca – blok zostaje ze startem grupy (T5296).

**Przejścia**

- Przy zmianie kategorii bloku na pierwszym planie plan wstawia 5-minutowy bufor. Bufor nie jest blokiem, nie zużywa budżetu ani energii. Długość ustawiasz, 0 wyłącza bufor.
- Blok zakotwiczony do końca innego bloku zaczyna się bez bufora.

**Wymiana**

- Blok pracy dodany po zatwierdzeniu granicy, który przesuwa prognozowany koniec pracy za granicę albo przekracza budżet pracy, dostaje propozycję wymiany: listę bloków pracy, które mogłyby ustąpić mu miejsca, i koszt dodania bez wymiany. Przyciski „Wymień” i „Dodaj bez wymiany” są równorzędne. Blok, który mieści się przed granicą i w budżecie, oraz blok dopisany po fakcie propozycji nie dostają.
- Przy wymianie ustępujące bloki są parkowane, a ich licznik przeniesień rośnie o 1. Wymiana jest pełna, gdy ustępujące bloki trwają razem co najmniej tyle co nowy.
- Kosztem dodania bez wymiany albo niepełnej wymiany są tylko minuty, o które prognozowany koniec pracy wychodzi poza
  granicę; są zwykłym przedłużeniem. „Dodaj bez wymiany” jest już ich potwierdzeniem, więc gdy te minuty nadejdą,
  aplikacja nie pyta drugi raz, a blok zaczyna się pierwszym kliknięciem. Gdy blok mieści się przed granicą, a
  przekracza tylko budżet, „Dodaj bez wymiany” nic nie kosztuje poza ostrzeżeniem o budżecie pracy. Gdy dodanie wychodzi
  poza maksimum, drugie potwierdzenie jest w tym samym oknie dodawania. Gdy żaden blok pracy nie może ustąpić miejsca,
  okno pokazuje tylko koszt i „Dodaj”.

**Przerwania**

- Prośba „zrobione teraz” i prośba pilna pauzują elastyczny blok na pierwszym planie. Po „Koniec” prośby przerwany blok wznawia się sam (widoczne w liście „zrobione automatycznie”), chyba że wznowienie tworzyłoby niepotwierdzone minuty po zatwierdzonej granicy: wtedy czeka w pasku jako „Wznów · Zaparkuj” (Model dnia, Przedłużenie). Prośba dopisana po fakcie, która nachodzi na blok elastyczny, dzieli go na dwie części.
- Blok stały nie jest pauzowany: na czas prośby przechodzi w tło z pełnym kosztem (sesja bez kosztu, D202) i wraca na pierwszy plan po jej końcu, jeśli jeszcze trwa.
- W trybach ciszy przyciski próśb działają bez okna; w pasku są przyciski 3 najczęstszych osób, a każda inna jest
  zapisywana jako „osoba: ?” do uzupełnienia później albo w rytuale. Prośba pilna dostaje wtedy domyślny szacunek 15
  min; obie, pilna i „zrobione teraz”, kończą się wtedy według reguły bloków „poza komputerem” (rozdział Timer: przy
  pierwszym użyciu komputera po co najmniej 2 min bez wejścia, o efektywnej porze snu albo 60 min po starcie, „Prośba 12
  min · popraw”), a pytanie po powrocie z „jeszcze trwa” (przed minięciem limitu prośby) pokazuje się cicho w pasku
  (D242); w „Odcinam się” zamiast pytania jest „Koniec prośby” w zasobniku (D245).

**Rodzaje szczególne**

- **Rutyna** to blok z sekwencją kroków i czasem każdego kroku, w dwóch wersjach: zwykłej i na gorsze dni. Wersję
  wybierasz jednym kliknięciem przy odhaczaniu kroków. Poranna rutyna idzie za pobudką dnia (Model dnia). Jako blok
  bez komputera zaczyna się sama o swojej godzinie, gdy od 10 min nie ma wejścia na żadnym komputerze (D475, D487),
  także przed pierwszym użyciem komputera (D488), i liczy się tam, gdzie stoi na osi. Gdy jest pierwszym blokiem dnia
  (zwykle), o późnym wstaniu mówisz, przesuwając ją: co najmniej 20 min później niż w planie, rano przed 12:00, pada
  „Wstałeś później?”, a resztę poranka przesuwa dopiero „Tak” (D488, D489, „Późne wstanie” w Modelu dnia). Aplikacja nigdy nie zmienia kolejności
  kroków, najwyżej przesuwa całą rutynę w czasie. Kroki odhaczasz po powrocie do komputera, wszystkie naraz albo
  pojedynczo. Wybór rutyny w panelu bloku tylko ją wskazuje (z długością) – kroków nie kopiuje; blok, który ma własne
  kroki (także kopię z 1.20–1.21), zostaje z nimi (D480, „Podzadania” w specyfikacji rozszerzeń). Blok z rutyną bez własnych kroków (także z
  szablonu i serii) pokazuje w „Krokach” kroki rutyny – wersję zwykłą albo, jednym kliknięciem, na gorsze dni; odhaczenia
  zapisują się w dniu, a zmiana rutyny zmienia kroki bloków, w których tego dnia nic nie odhaczono (D473). Wybór wersji (na pasku –
  od razu, D481) i odhaczenia są jedne dla panelu bloku, karty rutyny w „Dziś” i paska; odhaczenie wszystkich kroków zapisuje rutynę (D479).
  Odhaczenie ostatniego kroku każdego bloku kończy go jako skończony – „Skończono: <nazwa> · Cofnij” (D474).
  Rutyna ma opcjonalny własny koszt bloku (całego, D695; głowa, emocje, bodźce, ciało, od −100 do 100) albo „jak podkategoria” (D512): widać go i
  zmienia się w „Rutynach” tym samym napisem i okienkiem co koszt na kafelku (bez kosztu rutyny napis mówi koszt kategorii rutyn,
  a przycisk okienka wraca do „jak podkategoria”). Blok kategorii rodzaju „rutyna” z rutyną bez własnego kosztu kosztuje tyle co
  rutyna – przed wariantem i podkategorią (rutyna zostawiona na bloku, którego kategorię zmieniono, nic nie kosztuje); blok zaczęty
  liczy koszt rutyny z chwili startu, a zmiana kosztu rutyny – w „Rutynach”, w oknie ✎ (D514), przywróceniem wersji z Historii albo
  kopii, odpowiedzią na pytanie o konflikt, także na drugim komputerze – liczy się w nim od chwili, w której trafiła do pliku rutyny,
  do końca – minione minuty po staremu (jak okienko kafelka, D501); jego własny koszt zostaje, a „Jak rutyna” wraca do nowego kosztu
  rutyny. Blok zaczęty po takiej zmianie liczy koszt rutyny ze swojego startu – na komputerze, do którego nowy plik rutyny jeszcze
  nie dotarł, dotychczasowy, do następnej zmiany. Usunięcie rutyny nie zmienia kosztu bloku już zaczętego, a blok skończony pokazuje
  koszt, z którym biegł. Blok zaczęty przez starszą wersję – bez kosztu rutyny do chwili takiej zmiany. Rutyna, której
  pliku chwilowo nie da się odczytać, liczy się tak, jak ją ostatnio odczytano; nieodczytana od uruchomienia – bez kosztu, a blok
  zaczęty w tym czasie bierze jej koszt, gdy plik znów da się odczytać. Starsza wersja na innym komputerze czyta rutynę z kosztem (pole pomija i
  zachowuje przy zmianie rutyny) i liczy bez niego; nowa wersja przejmuje od niej prowadzenie.
- **Prośba** ma osobę wybraną z listy (z „+ dodaj osobę”), szacunek czasu i jeden z trzech trybów:
  - **do kolejki:** wybierasz ją rano w planie;
  - **zrobione teraz:** jedno kliknięcie z osobą, bez szacunku, czas liczy się do „Koniec” po powrocie, a bez niego do
    pierwszego użycia komputera po co najmniej 2 min bez wejścia albo do efektywnej pory snu, najdłużej 60 min;
    odpowiedź „jeszcze trwa” w pytaniu po powrocie przedłuża ją do „Koniec”, najdłużej do 60 min od startu, a ikona ma
    do tego czasu kropkę (D242, D247, rozdział Timer); po minięciu tego limitu pytanie ma tylko „trwał do teraz”, które
    znosi limit, i „skończył się o…” (D263); w „Odcinam się” zamiast pytania jest „Koniec prośby” w zasobniku (D245);
  - **pilne:** przerwanie z szacunkiem czasu, więc prognoza i ewentualny znacznik wariantów są znane od razu.
- Prośbę można też dopisać po fakcie, w tym z pytania o bezczynność. Prośby nie dostają propozycji wymiany.
- **Blok próśb pokazuje treść prośby (D671):** blok z jedną prośbą nazywa się „Prośba: <osoba> – <notatka>” (notatka w jednym
  wierszu; kafelek tnie ją do swojej szerokości; bez notatki – „Prośba: <osoba>”, bez osoby – „osoba: ?”), z kilkoma – „Prośby:
  <osoby>” (każda raz); tak samo w pasku, rytuale i CSV. Panel bloku ma listę jego próśb: osoba, szacunek („bez szacunku”, gdy go nie
  ma) i pełna notatka z jej wierszami.
- **Przeniesienie** bloku na inny dzień zachowuje jego identyfikator. Licznik przeniesień rośnie tylko przy przeniesieniach, które robisz sam (także przez wymianę); parkowanie z wariantów, zmiany typu, późnego wstania i „Koniec pracy” się nie liczy.
- Licznik przeniesień jest widoczny przy bloku („przeniesiony 3×”); aplikacja o niego nie pyta (D201) i go nie zeruje.
- Jeśli po synchronizacji ten sam blok jest w dwóch dniach, zostaje jedna kopia o tym identyfikatorze: z dnia zamrożonego, a gdy żaden nie jest zamrożony, ta zapisana później.

## Zakres 1.0

Wersja 1.0 zawiera wszystko, co działa jako hamulec w czasie i energii, wraz z grą i infrastrukturą, którą w ICTTJ i FI dopisywano po wydaniu.

**Moduły**

- Plan, timer, granica, czas wolny i rytuał działają zawsze. Moduły włączasz i wyłączasz sam w ustawieniach: energia i sygnały, prośby, projekty, gra oraz przypomnienie o wodzie. Na start wszystkie są włączone.
- Włączenie albo wyłączenie modułu działa od razu. Wyłączony moduł niczego nie pokazuje i o nic nie pyta (wyjątki:
  komunikat o twardym końcu, Model dnia, i linia „Prośba 12 min · popraw” po wyłączeniu modułu próśb), a jego nagrody z
  dnia zmiany nie liczą się w żadną stronę. Wyłączenie modułu próśb w trakcie prośby kończy ją w tej chwili („Prośba 12
  min · popraw”). Wyjątkiem jest gra: wyłączona po starcie pierwszego bloku pracy (w dniu, który w chwili wyłączenia
  jest dniem bez pracy, po pobudce) daje dniowi wyłączenia zwykły status i nuty, a nie liczy się od następnego dnia;
  dzień ponownego włączenia gry jest poza grą. Wyłączenie i ponowne włączenie gry tego samego dnia przywraca ten dzień.
- Reguły czasu (pula, twardy koniec, minimum regeneracji) liczą się zawsze; moduł wyłącza tylko widoki.
- Ocena dnia liczy się także przy wyłączonej grze, bo korzysta z niej pomiar w „Stronie B tygodnia”. Dni z wyłączoną grą są poza grą: nie dają nut i nie wpływają na passę.

**Start i szablony**

- Kreator pierwszego komputera (od kroku po folderze także „Zakończ z domyślnymi”, UX15): folder danych (pusty folder wymaga potwierdzenia „to pierwszy komputer”), typy dni i ich
  przypisanie do tygodnia, warstwa sesji, sesje, plan wykładów, terminy zjazdów w kalendarzu, godziny pobudki, pory snu
  i docelowy sen, maksima, budżety, minimum regeneracji, limity projektów, lista osób, lista sposobów
  regeneracji, koszty kategorii (z pytaniami jednym kliknięciem, czy zajęcia zdalne to kontakt z ludźmi oraz czy
  słuchanie nauki i posiłki są przy komputerze (pasywnie), czy z dala od niego, D214, oraz czy na zajęciach
  stacjonarnych używasz tego komputera, D224), moduły, pasek pulpitu i jego miejsce oraz pokazanie ikony przy zegarze
  (D229) i jedna propozycja dodania aplikacji do powiadomień priorytetowych Windows: przycisk otwiera to ustawienie, a
  włączasz je sam (D233). Dane wspólne zapisują się dopiero przy „Zakończ”, a podglądy liczą te same funkcje co silnik.
- Kreator kolejnego komputera: dołączenie do istniejących danych. Ustawia tylko ustawienia tego komputera, w tym autostart, pasek pulpitu i jego miejsce, pokazanie ikony przy zegarze, propozycję powiadomień priorytetowych (D233), pytanie, czy używasz tego komputera na zajęciach stacjonarnych (D224), i jasność, i niczego wspólnego nie nadpisuje.
- Dzień, w którym przechodzisz kreator pierwszego komputera, jest poza grą; gra liczy od następnego dnia logicznego.
- Szablony dnia z datą obowiązywania, kopiowanie dnia i szablonu („Skopiuj ten dzień do…”).

**Plan poranny**

- Kolejność: niezamknięte dni, w poniedziałek „Strona B tygodnia”, „Cele na <miesiąc>” (dopóki cele miesiąca nie są ustawione albo krok pominięty, D360), pytania o objawy, plan. Każdy krok można pominąć.
- Plan: dzień ze szkicu z wyjątkami, pobudka tego dnia, bloki przeniesione z wczoraj („z wczoraj +2 h 10”), pytania warstwy sesji i świąt, wybór próśb z kolejki, „Rozłóż w luki” (D624, niżej), wariant „Ułóż pod energię” (D369, D374, D377 – „Konwencje interfejsu”), propozycja granicy, prognoza czasu i energii.
- Wyjątek granicy na dni z danymi makro, propozycja lżejszego dnia po zjeździe stacjonarnym, zapowiedź tygodnia przesunięcia sesji.
- Blok elastyczny biegnący w tle z poprzedniego dnia bez końca (D715): karta „„X” biegnie w tle od wczoraj HH:MM · Skończyłem o planowanym
  końcu · Zostaw” (HH:MM – start). „Skończyłem o planowanym końcu” zapisuje mu koniec tamtego dnia o planowanym końcu (start i długość, nigdy
  przed startem), zrobiony – jak „Zakończ o…” z datą dnia bloku, z linią „Zakończono o HH:MM · Cofnij”; „Zostaw” – nic się nie kończy,
  odpowiedź w pliku dnia, karta znika. Nic nie kończy się samo; blok stały – bez karty. Gdy dziś coś się już zaczęło, ta sama karta pyta też
  o wczorajszy blok z przodu, który dalej biegnie: „„X” biegnie od wczoraj HH:MM · Skończyłem o planowanym końcu · Zostaw”.
  Drugie kliknięcie (D949): po udanym zapisie przyciski karty są nieczynne do odświeżenia dnia (najdłużej 5 s), a gdy pod kursor wskakuje
  karta następnego bloku, przez 0,4 s pomijane jest kliknięcie w tym samym miejscu; blok już zakończony (przed chwilą albo gdzie indziej) –
  szary dymek „Ten blok jest już zakończony.”, nie błąd. Tak samo czeka „Zastosuj” karty „Wstałeś później?”.
- „Gorszy dzień” (D570, D587): przycisk w nagłówku planu porannego – zawsze, w każdym kroku. Przyjęcie jednym kliknięciem przełącza
  każdą rutynę dnia, która się nie zaczęła, nie minęła (jej planowany koniec jest jeszcze przed Tobą) i ma wersję na gorsze dni, na tę wersję (jak
  przełącznik wersji, D473); propozycja granicy staje wcześniej o ustawienie „O ile wcześniej kończyć pracę w gorszy dzień” (60 min),
  a zatwierdzona granica – nowym zatwierdzeniem o tyle samo; nigdy przed chwilą przyjęcia (zaokrągloną w górę do pełnej minuty i do
  5 min). Dymek mówi, co zmieniono („Gorszy dzień: 2 rutyny na gorsze dni, granica 16:00 → 15:00 · Cofnij”; zatwierdzenie, którego nie
  udało się zapisać – „granica 16:00 bez zmian – nie zapisano zatwierdzenia”; zapisane, ale bez powiązania ze znakiem – „… – granicę
  cofniesz ręcznie w karcie granicy”), a w nagłówku zamiast przycisku stoi znak „Gorszy dzień”
  z „Cofnij”; karta granicy mówi, o ile propozycja jest teraz wcześniej. „Cofnij” (z dymku albo ze znaku, także później i na innym
  komputerze) przywraca tylko to, co od przyjęcia się nie zmieniło: rutynę nadal na gorsze dni, której od tego czasu nie zacząłeś,
  nie zaparkowałeś, nie odwołałeś ani nie zapisałeś; granicę – tylko póki obowiązuje zatwierdzenie z przyjęcia – do zatwierdzenia sprzed
  niego (D588, „Model dnia”, „Granica i koniec pracy”); resztę zostawia i mówi o tym (inne zatwierdzenie – „zostaje: granica 15:00 –
  zmienisz ją w karcie granicy”). Minuty od przyjęcia do „Cofnij”
  zostają ocenione według wcześniejszej propozycji (gorszy dzień nie znika z historii dnia), a propozycja nie wraca tego dnia. Z
  ustawieniem „Proponuj „Gorszy dzień” po check-inie” (domyślnie wyłączone) po check-inie z gorszym stanem w co najmniej dwóch pulach
  (wynik puli 65 albo niżej – jedno „tak” albo dwa razy „trochę”) plan ma linię „Gorszy dzień? Check-in: gorzej – głowa, bodźce ·
  Przyjmij · ×” („×” – nie dziś). Nic nie jest blokowane.
- **„Rozłóż w luki” (D624, N5):** przycisk przy wyborze spraw, póki „Dziś” ma sprawę bez bloku. Niezaplanowane zadania i prośby z „Dziś” (prośby tylko z modułem próśb), w kolejności listy, idą po kolei w pierwszą wolną lukę dnia, która mieści cały szacunek; luka kurczy się za każdą, a sprawa, która nie mieści się nigdzie, jest pominięta i policzona – kolejne dalej szukają. Luka to wolne miejsce prognozy na pierwszym planie (to samo, które znajduje „następne wolne miejsce”; blok w tle jej nie zajmuje), od teraz (minuta zaokrąglona w górę do 5 min, nie przed pobudką) do maksimum dnia (z przesunięciem sesją, wykładem albo wyjątkiem; nie dalej niż pora snu). Start na siatce 5 min; sprawa staje tylko tam, gdzie prognoza ją pokaże, a żaden inny blok się nie przesunie – bez rozsuwania (D367); prognoza to sztywna oś (D708): blok elastyczny leżący na stałym stoi obok niego i zajmuje swoje miejsce, a bufor przejścia między kategoriami nie odsuwa sprawy; sprawa kategorii zaczynanej w tle staje na początku pierwszej luki i jej nie zmniejsza. Przy włączonych buforach dekompresji (N7) bufor ciężkiej sprawy też musi zmieścić się w luce, nie przesuwając innych bloków. Zadanie to blok swojej kategorii, prośba – blok próśb (jak „Zaplanuj”). Miejsca liczą się w chwili zapisu na pliku dnia przeczytanym właśnie wtedy (blok dopisany na innym komputerze się liczy), a sprawa zaplanowana w międzyczasie albo na dniu, którego nie da się teraz odczytać, jest pominięta („już zaplanowana” – jej blok zostaje na miejscu), zdjęta z „Dziś” – „nie na Dziś”. Jedna zmiana pliku dnia i spraw; linia „Dziś” „Zaplanowano 3 sprawy w lukach · 1 się nie zmieściła · najniższa energia 52 → 44 · Cofnij” („Cofnij” zdejmuje bloki, sprawy wracają na „Dziś” bez bloku); nic nie zaplanowano – dymek „Żadna sprawa nie mieści się w lukach dnia” (albo „Nic nie zaplanowano w lukach · pominięto 1: już zaplanowana”), bez linii i zapisu.
- „Strona B tygodnia” trwa minutę i jest wstępna, dopóki niedziela nie jest zamrożona. Pokazuje pomiar „czy to pomaga”:
  liczbę użyć „Odcinam się” i sygnałów przeciążenia, dotrzymane granice (x z y), godziny projektów (osobno nauka i
  journaling liczone jak projekt, D195) i przesunięcia pory snu, każde w porównaniu z poprzednim tygodniem. Bez oceny
  pokazuje też czas używania komputera poza blokami po końcu pracy (bez odcinków oznaczonych w rytuale jako odpoczynek),
  projekty po porze snu i ostatnie użycie komputera po porze snu. Miara z dni, w których jej moduł był wyłączony, ma
  dopisek „brak pomiaru” zamiast zera. Do tego regeneracja i prośby według osób.
- Przypomnienie o planie porannym przychodzi 30 min po pobudce, ale nie później niż 20 min przed pierwszym blokiem stałym pracy i nigdy w sesji; gdy ta chwila wypada przed pobudką, przychodzi w chwili pobudki.
  Przypomnienia planu porannego i rytuału (UX13, D565 P21): każde to cicha linia na końcu paska (bez kropki) – „Plan
  poranny czeka · Otwórz · nie dziś” i „Pora snu o 22:00 – rytuał zamknięcia · Rytuał · nie dziś” – i jedno ciche
  powiadomienie Windows prowadzącego (kliknięcie otwiera panel ikony na tej linii; „Otwórz” i „Rytuał” otwierają okno
  główne na „Dziś” albo rytuale – tylko Twoim kliknięciem, D229). Linia planu porannego trwa 3 h od swojej chwili, póki
  plan czeka: granica zaproponowana i niezatwierdzona – zatwierdzenie (także samym startem pierwszego bloku pracy)
  kończy przypomnienie („Plan dnia czeka w oknie głównym.”; karta pisze „zatwierdzony” tylko przy Twoim zatwierdzeniu); tylko w dniu bez granicy do zatwierdzenia – check-in przy
  włączonej energii, bez check-inu i bez „Pomiń” („Pytania o objawy czekają w oknie głównym.”). „Pomiń” pomija check-in od
  razu, a w tle zapisuje się w logu dnia: karta nie pyta ponownie po restarcie ani na innym komputerze; dymek „Pominięto
  pytania o objawy.” ma „Cofnij”; odmowa zapisu – tylko dymek „Nie zapisano pominięcia – przypomnienie może jeszcze wrócić.”. Linia rytuału – od swojej
  chwili do pory snu, póki rytuał jest dostępny (jak przycisk „Rytuał”: nie biegnie praca) i dzień niezamknięty. „nie
  dziś” zamyka linię do końca dnia. Obie tylko dziś, nigdy w ciszy nocnej i w „Odcinam się”, a w sesji i zajęciach
  według faktów dnia (blok sesji trwa albo czeka na „Zacznij”, trwa blok z trybem zajęć albo dojazd), także gdy ten
  komputer ma tryb sesji albo zajęć wyłączony – linia czeka na koniec, póki jest aktualna. W „mniej pytań” sama linia;
  „mniej pytań” w minucie przypomnienia – bez powiadomienia także po „Jest lepiej” (jak twardy koniec, D134).
  Powiadomienie przychodzi najwyżej 60 min po chwili przypomnienia (nigdy godziny po czasie, np. po późnym włączeniu
  aplikacji); linia zobaczona w panelu, oknie albo przez kliknięcie powiadomienia nie ponawia powiadomienia. Godziny liczy ustawienie „Przypomnienia” obowiązujące teraz; 0 „po pobudce” albo „przed porą snu” wyłącza
  przypomnienie, 0 „najpóźniej przed blokiem stałym” – tylko tę granicę.
- Późne wstanie (D488, D489, zastępuje wyzwalacz pierwszego użycia komputera z D199): bloki bez komputera – także poranna
  rutyna – zaczynają się same, również zanim włączysz komputer, więc o późnym wstaniu mówisz, przesuwając pierwszy blok
  dnia (zwykle rutynę: „Cofnij” jej automatycznego startu na liście „Zrobione automatycznie” i przeciągnięcie na osi).
  Gdy rano – przed 12:00 – stoi on co najmniej 20 min później niż w planie (z pobudką dnia), pada pytanie „Wstałeś później? · Tak · Nie”; samo pierwsze użycie komputera o nic nie pyta. W trybie sesji, także
  gdy sesja czeka na „Zacznij”, propozycja czeka do jego końca. Granica zostaje. „Nie” zamyka ją bez zmian, a „Tak”
  pokazuje resztę poranka – rutyny, opiekę i posiłki przed pierwszym blokiem stałym, a od D708 także elastyczne bloki pracy
  o własnej godzinie przed nim (sztywno, jak „Przesuń resztę dnia o…”) – przesuniętą o to samo opóźnienie
  (blok, który rozsuwanie przeciągnięcia przesunęło dalej, zostaje; blok, który stanie na bloku stałym, zostaje obok niego – jego linia
  mówi „· nakłada się na stały (HH:MM)”, nic nie jest przez to przycinane, D701, T3346), a każdy blok przed pierwszym blokiem stałym, który
  aplikacja zaczęła sama, gdy spałeś – także dojazd i regeneracja – ma cofnięty start i też idzie (D490) oraz skrócenie albo zaparkowanie bloków pracy; plan zmienia się dopiero po
  akceptacji, a bloki stałe, które minęły przed nową godziną pierwszego bloku, są wtedy oznaczone do potwierdzenia. Raz
  pokazane pytanie czeka na odpowiedź (albo rytuał): godzina, na którą przesunięto pierwszy blok, zapisuje się w logu przy
  pierwszym pokazaniu i kolejne przesunięcie jej nie zmienia (D337).

**W ciągu dnia**

- Bloki z timerem, bloki w tle, bufory przejść, pasek z ikoną przy zegarze i powiadomienia (D229, D230), przycisk „Koniec pracy”.
- Budżet pracy i prognoza energii; dodawanie bloków pracy z propozycją wymiany.
- Przedłużenie z kosztem i przekroczenie z drugim potwierdzeniem.
- Sygnały przeciążenia, propozycja i tryb „mniej pytań”, „Odcinam się”, przypomnienie o wodzie, propozycja regeneracji po 90 min i sugestia samotności po kontakcie.
- Prośby: do kolejki, zrobione teraz, pilne, wieczorne i dopisane po fakcie. Licznik liczby i minut: dziś, w tygodniu i dla każdej osoby.
- Typy dni: regeneracyjny (przełączany także w trakcie dnia), dzień bez sesji, odwołana pojedyncza sesja, zjazd stacjonarny z planem jako zapisem, wolne.

**Warianty zmiany planu**

- Znacznik wariantów pojawia się w pasku przy jednym z dwóch warunków: prognozowany koniec pracy wypada po granicy albo pula energii zeszła do rezerwy. Sprawdzają go prośba, blok, przy którym odliczanie doszło do 0 i przez 2 min nie było reakcji, blok elastyczny, który trafił na stały, spadek energii i rozsuwanie bloków w oknie (D367 – na komputerze, na którym je zrobiono). Dla jednej przyczyny znacznik pojawia się raz.
- Panel wariantów otwierasz sam, klikając znacznik („◆ warianty”); „Przestaw plan” (w „⋯”) otwiera go także bez znacznika, a gdy plan się mieści i nie ma wariantu „Ułóż pod energię” (D369, D374, D377 – „Konwencje interfejsu”), pasek mówi „Plan się mieści – nie ma czego przestawiać.”; z samym „Ułóż pod energię” panel ma ten wariant i „Zostaw plan”, a przy znaczniku stoi on przed ostatnim „Zostaw”. Znacznik znika, gdy plan znów się mieści albo gdy go zamkniesz. Kliknięcie wariantu zmienia plan od razu, a w pasku zostaje na 15 min „Przestawiono: … · Cofnij” (Cofnij przywraca pliki dni, a regenerację zaczętą przez wariant kończy w tej chwili, T502); „Zostaw” zamyka panel i znacznik (D313).
- Wariantów jest 2–3 i są wyliczane deterministycznie. Przy brakującym czasie skracają albo przenoszą elastyczne bloki
  pracy: najpierw z tej samej przerwy między blokami stałymi, potem najpóźniej zaplanowane. Każdy wariant jest oceniany
  ponownym policzeniem dnia (elastyczny blok, który nie mieści się przed stałym, prognoza stawia w całości za nim, więc
  skrócenie nie zawsze zmienia koniec pracy): gdy koniec pracy dalej wypada po granicy, cięcie przechodzi na blok, który
  go wyznacza (najwyżej do 15 min bloku), a przeniesienie na jutro obejmuje kolejne bloki, najwyżej w ok. 8
  przeliczeniach dnia. Etykieta mówi o cięciu faktycznym („o N min”), a wariant, który nie poprawia końca pracy, zostaje
  z prawdziwym końcem pracy (D340). Przy brakującej energii dodają regenerację i przenoszą na jutro blok najdroższy
  w wyczerpanej puli (blok „nie przenosić na jutro” – sama regeneracja); propozycji „<blok> krócej o połowę” nie ma –
  krótszy blok kosztuje tyle samo (koszt całego bloku, D697). Nigdy nie ruszają bloków chronionych. Gdy kandydatów brakuje, wariantów jest mniej.
- Panel otwiera się w pasku i sam nie zabiera fokusu (w panelu ikony fokus ma już ten panel, otwarty Twoim kliknięciem). W trybie sesji i zajęć znacznik pojawia się dopiero po ich końcu.

**Wieczór**

- Wieczór po końcu pracy: bloki życia i opieki, regeneracja i czas bez bloku i projekty (wieczorny blok pracy otwiera pracę ponownie, D467). Projekty mają timer, ostrzeżenia, propozycję przerwy po 90 minutach, limit dzienny i twardy koniec z jednym komunikatem.
- Rutyny krok po kroku, w tym wieczorne przygotowanie poranka.

**Rytuał zamknięcia**

- Korekta realnych czasów, oznaczenie bloków skończonych i niedokończonych, potwierdzenie pominiętych bloków („odbył się”: start według
  planu i koniec „zrobione” w godzinach z planu – bez próbki czasu i nuty trafności; to samo pisze „Potwierdź minione wg planu” nad osią
  „Dziś”, D655, D664, „Odbył się wg planu” w panelu bloku i w menu kafelka minionego niezaczętego bloku dziś (te same bloki co ten
  przycisk, a także blok, którego czas częściowo albo cały zajął inny blok w swoim planowanym czasie – nakładanie z planu, D674; nie
  przy przesunięciu, prośbie ani „Odcinam się”) – także w tle, także bez modułu energii, z „Cofnij”, D670 – i „Dodaj jako zrealizowane”, D547), bloków
  stałych do potwierdzenia, minut bloków stałych po granicy bez „Potwierdź”, bloków bez odpowiedzi na „Dalej?”
  (zakończonych progiem bezczynności albo po dwóch pytaniach, D231, D238) razem z czasem do wyjaśnienia po nich w jednym
  wierszu zbiorczym (D246, np. „Bez odpowiedzi na Dalej?: 3 bloki, razem +2 h 10, w tym 1 h do wyjaśnienia · ✓
  nadgodziny jak zapisano, czas do wyjaśnienia po pracy, oglądaniu i słuchaniu odpoczynek, po projekcie projekt ·
  skutek: granica dotrzymana zamiast bez danych · Rozwiń”): ✓ zostawia minuty bloków tak, jak zapisano, a na czas do
  wyjaśnienia odpowiada po bloku pracy (w znaczeniu z Modelu dnia, D266) „odpoczynek”, jak poranne „Koniec pracy o … ✓”
  (D249), a po projekcie „projekt” (D254); skutek ✓ dla dnia liczy ta sama funkcja oceny co zamrożenie, wobec dnia z tym
  wierszem bez odpowiedzi, a wieczorem z prognozą planu do pory snu (z dopiskiem „prognoza”), i wymienia każdą nagrodę
  albo pulę, którą zmienia, np. „granica dotrzymana zamiast bez danych” albo „projekty +1 h 10 z limitu 4 h”; „bez
  zmian” znaczy, że ✓ nie zmienia żadnej nagrody ani puli; po rozwinięciu jest po jednym wierszu na blok, od planowanego
  końca do końca używania komputera po nim, np. „Journaling 17:30–19:30 bez odpowiedzi (widziane 18:30) · skończył się o
  … · praca · projekt · odpoczynek · popraw”, a po końcu progiem bezczynności blok i czas od powrotu są osobno, np.
  „Projekt 20:30–20:50 · do wyjaśnienia 21:40–22:30 · praca · projekt · odpoczynek · popraw”, bo odpowiedź dotyczy tylko
  czasu od powrotu; blok zapisany z końcem o planowanym końcu i bez czasu do wyjaśnienia w tym wierszu się nie
  pokazuje), zaparkowane bloki zakotwiczone do bloków, które minęły, opcjonalne oznaczenie odcinka wieczoru albo czasu w
  „Odcinam się”, który nie był odpoczynkiem (z gotowym wierszem „Po końcu pracy · odpoczynek ✓ · Zaznacz odcinek”, bez
  liczby godzin przy komputerze i bez nowego pytania; liczby są tylko w „Stronie B tygodnia”, D197), osoby przy prośbach
  z „osoba: ?”, bloki przerwane zamknięciem aplikacji, o które nie odpowiedziałeś przy starcie („skończył się przy
  wyłączeniu”), bloki „poza komputerem” zakończone bez Twojej odpowiedzi limitem albo o porze snu („Zakupy 10:00–11:30,
  30 min ponad plan · trwały do … · popraw”, „Słuchanie 16:30–17:00, do planu · trwało do … · popraw”, „Rutyna
  21:00–21:15, ostatnia przed snem, do planu · popraw”, D251, D258, D259, D261), bloki nagrania, oglądania albo
  słuchania doliczone do planu przy zablokowanym ekranie bez Twojej odpowiedzi („Nagranie wykładu 18:00–19:30, ekran
  zablokowany od 18:40, do planu · trwało do … · popraw”, D267, D274), bloki pracy albo projektu zakończone w chwili
  odejścia (bez odpowiedzi albo z odpowiedzią, która tylko nazywa nieobecność, D275) albo z nieobecnością odliczoną bez
  odpowiedzi na pytanie o nieobecność („Nauka 15:00–15:20, nieobecność do 17:40, 17:40–19:00 do wyjaśnienia · ✓ ·
  popraw”, „Nauka 11:00–13:00, nieobecność 11:20–12:05 odliczona · ✓ · popraw”, D256, D260; ✓ kliknięty przy wierszu w
  rytuale, wieczorem albo rano przez „Popraw”, jest Twoją odpowiedzią: przy odliczeniu „odlicz”, które przywraca nutę za
  trafność i kalibrację, a przy bloku zakończonym w chwili odejścia odpowiada na czas od powrotu, który ten wiersz
  pokazuje, po projekcie „projekt”, a po bloku pracy (w znaczeniu z Modelu dnia, D266) „odpoczynek”, z „Pracowałem do …”
  obok, D249, D264, D271, D272; wiersze limitów i nieobecności pokazują skutek tak jak wiersz zbiorczy), opcjonalny
  odczuwany koszt, zaparkowanie niezrobionych, szkic jutra.
- Rytuał zamyka dzień do swojej chwili. Zamknięcie (rytuałem albo „Jak zapisano”), gdy praca nie biegnie ani nie czeka
  na koniec prośby, potwierdza koniec pracy tam, gdzie praca stanęła, także przy zapauzowanym bloku, i kończy
  zapauzowane bloki pracy tak jak „Koniec pracy” (niedokończone, z „Cofnij”); „Koniec pracy” i „Koniec pracy?” wracają
  potem tylko po nowej pracy. Wiersz, którego w rytuale nie ruszysz, przyjmuje się przy zamknięciu rytuału jak „Jak
  zapisano” (bez nuty za trafność i próbki kalibracji przy odliczeniu), a rytuał mówi to przed zamknięciem („2 wiersze
  bez wyboru · zostaną jak zapisano · Wróć”). Późniejsze zdarzenia tego dnia są przyjmowane tak, jak zapisano, i rano
  widać je w jednym wierszu informacji; bloki bez odpowiedzi na „Dalej?” z czasem do wyjaśnienia (wiersz zbiorczy,
  D246), bloki „poza komputerem” zakończone o porze snu albo limitem (D251, D258, D261) i bloki zakończone w chwili
  odejścia albo z odliczoną nieobecnością (D256, D260, D275) mają w nim te same odpowiedzi co w rytuale.
- Rytuał można zrobić kiedykolwiek przed snem albo rano. Rano aplikacja pokazuje wszystkie niezamknięte dni naraz, z
  wyborem „Jak zapisano”, „Popraw”, „Wolne” albo „Nie pamiętam”, które daje dzień bez danych. „Jak zapisano” stosuje ✓
  każdego wiersza zbiorczego i wiersza nieobecności (D249, D254), ale nuty za trafność ani próbki kalibracji przy
  odliczeniu nie przywraca (D272), i potwierdza koniec pracy jak „Koniec pracy o … ✓”, a wiersz dnia pokazuje łączny
  skutek przed kliknięciem. Dzień bez potwierdzonego końca pracy ma w tym wierszu jedno kliknięcie „Koniec pracy o 16:45
  ✓” z końcem ostatniego bloku pracy; gdy po nim został czas do wyjaśnienia po bloku pracy (w znaczeniu z Modelu dnia,
  D266), ✓ odpowiada na niego „odpoczynek”, a obok jest „Pracowałem do 17:45” (po bloku pasywnym liczonym jak projekt
  „Projekt do 17:45”); czas po projekcie rozstrzyga wiersz zbiorczy albo wiersz nieobecności (D254, D272). Dzień bez
  obecności (Model dnia), o który nie odpowiesz, zamraża się jako „wolne”, poza dniem zjazdu stacjonarnego. Dni sprzed
  pierwszej wersji z rytuałem (0.x przed E6) zamykają się same jako „Jak zapisano”, także dni bez obecności; rytuał
  działa od dnia instalacji wersji z jego ekranem, z jedną datą dla wszystkich komputerów (D320). Wieczorem rytuał to
  karta „Rytuał zamknięcia” na ekranie „Dziś” po końcu pracy, a w pasku cicha pozycja „Rytuał” (bez kropki, także w
  „Odcinam się”, nie w ciszy nocnej) otwiera okno na tej karcie; wiersze stoją jedną listą po godzinach dnia, pod nią
  odczuwany koszt, niezrobione, szkic jutra i „Zamknij dzień” (D318). Odczuwany koszt (z modułem energii, gdy dzień ma
  bloki albo prośby, które trwały) to jedno nieobowiązkowe pytanie „Jak minął dzień? lżej · jak zwykle · ciężej” wobec kosztów
  w ustawieniach (D907, zastępuje wiersz na każdą kategorię z D319); klik w wybraną odpowiedź ją zdejmuje. Dopóki nikt nie odpowiedział,
  wybrana wygląda odpowiedź domyślna „jak zwykle” z małym dopiskiem „domyślnie” (D928; czytnik ekranu słyszy go jako opis przycisku);
  klik w nią zapisuje ją jako Twoją odpowiedź (dopisek znika), klik w Twoją wybraną ją zdejmuje i wraca domyślna (D933). Dzień
  zamknięty rytuałem („Zamknij dzień”) z włączonym modułem energii i blokami do oceny liczy za pytanie bez Twojej odpowiedzi (nieruszone albo zdjęte – także po
  zamknięciu) domyślne „jak zwykle” – kalibracja bierze je jak potwierdzenie kosztów (D929); „Cofnij” zamknięcia je zdejmuje; zamknięcia rano
  („Jak zapisano”, „Wolne”, „Nie pamiętam”), zamknięcie z wyłączonym modułem i dni zamknięte przed 1.53.0 – bez niego. Domyślna nigdy nie
  zastępuje Twojej odpowiedzi (także klikniętej w chwili zamykania albo na drugim komputerze). Zamknięcie zapisuje przy tym znacznik
  (T5160), a przy pytaniu bez odpowiedzi także linię „jak zwykle”, którą czyta 1.52 na drugim komputerze; odpowiedź zdjęta po zamknięciu
  to tam „bez odpowiedzi”. Na dniu zamkniętym bez znacznika karta nie pokazuje wybranej domyślnej ani „domyślnie” – nic nie jest wybrane,
  notka „2 z 6 bloków ocenione” (T5164, T5166); tak samo „Jak poszło?” w panelu bloku na komputerze i telefonie – wybrana z „domyślnie”
  tylko ocena kategorii sprzed 1.52 albo Twoja odpowiedź dnia, bo tylko one się tam liczą (T5175). Odpowiedź trafia do
  kalibracji jako ocena bloków dnia bez własnej oceny – oceniony osobno blok (z paska, z panelu bloku albo z rozwinięcia) zostaje
  przy swojej (D909); notka mówi, ile bloków już ma ocenę („„jak zwykle” trafi do bloków bez własnej oceny · 2 z 6 ocenione”, bez
  Twojej odpowiedzi „2 z 6 bloków ocenione z biegu · reszta domyślnie”, bez żadnej oceny „6 bloków · domyślnie” – D937). „Rozwiń bloki ▸” pokazuje bloki i prośby dnia (godziny, nazwa,
  kategoria, „z paska 11:02” przy ocenie z paska, „3 z 6 bloków ocenione”), każdy z własnym „lżej · jak zwykle · ciężej”; blok bez
  własnej oceny pokazuje jako wybraną swoją domyślną z dopiskiem „domyślnie” – ocenę kategorii sprzed 1.52, inaczej odpowiedź dnia, inaczej
  „jak zwykle” (D928; klik w nią – własna ocena bloku). „Wszystkie domyślnie” (D937) obok podsumowania zdejmuje jednym zapisem własne oceny
  wszystkich bloków listy – wracają do domyślnej; dymek „3 bloki wróciły do domyślnej oceny · Cofnij” (też Ctrl+Z) przywraca je
  (z paska – z godziną paska), poza blokami ocenionymi albo zdjętymi od tej pory jeszcze raz; nieaktywny, gdy żaden blok nie ma własnej oceny (D931).
  Na dniu zamkniętym bez znacznika (T5166, T5175), gdy po zdjęciu nic nie zostaje wybrane (bez klikniętej odpowiedzi dnia i bez oceny kategorii
  sprzed 1.52 za zdejmowanym wierszem – wtedy wiersz wraca do niej z „domyślnie”) przycisk nazywa się „Zdejmij oceny”, a dymek
  „2 oceny zdjęte · Cofnij” („1 ocena zdjęta”, „5 ocen zdjętych”) (D950, T5230).
  Zdejmuje bloki pokazane w karcie z ocenami sprzed chwili (także daną z paska po ostatnim odświeżeniu karty), nigdy ocenę klikniętą przed
  chwilą, która jeszcze się zapisuje; gdy przez to nie ma czego zdjąć – szary dymek „Nic do zdjęcia – oceny jeszcze się zapisują.”; drugi
  klik w trakcie nic nie robi (T5155, T5156, T5161, T5162, T5165). Blok bez
  własnej oceny, którego kategorię oceniono w rytuale sprzed 1.52, ma notkę „kategoria: ciężej (przed 1.52)” i liczy się jako oceniony; hurtem
  (D910): pole przy wierszu, „Wszystkie”, przycisk kategorii, Shift+klik – zakres, Ctrl+A w liście; „Zaznaczone: N → lżej · jak
  zwykle · ciężej” daje jedną ocenę zaznaczonym, a gdy wszystkie już ją mają – zdejmuje ją (zaznaczenie zostaje do zwinięcia). Przy
  co najmniej dwóch pytaniach „Zadanie zrobione?” bez odpowiedzi stoi „Wszystkie zrobione (N)”: odpowiada „Tak” na wszystkie
  pozostałe (wyjątki „Wraca na listę” klika się najpierw) jednym zapisem, potem dymek „3 zadania zrobione · Cofnij” (także Ctrl+Z),
  z pominiętymi i powodem („· pominięto 1: zrobiona”) (D912). Klawiatura na komputerze, gdy fokus jest w karcie i nie w polu (D912; pod tytułem „↑ ↓ wiersz · Enter zgadza się · 1 2 3
  ocena · Ctrl+Enter zamknij”): ↑ ↓ – wiersz (do wyboru i rozwiniętej listy, obwódka), Enter – „Zgadza się” (✓) wiersza z fokusem,
  1 / 2 / 3 – lżej / jak zwykle / ciężej zaznaczonym w liście, wierszowi listy z fokusem, inaczej odpowiedź „Jak minął dzień?”,
  Spacja – zaznacza wiersz listy, Ctrl+Enter – „Zamknij dzień” tą samą drogą co przycisk (przy wierszach bez wyboru najpierw
  pytanie, drugi Ctrl+Enter zamyka); przytrzymany klawisz działa raz (poza ↑ ↓), a ocena, ✓ i zamknięcie w toku liczą się od razu –
  kolejne naciśnięcie czyta je, nie stan sprzed chwili; po ✓ (także kliknięciem) i po pytaniu „Zamknij dzień” fokus zostaje w karcie
  (wiersz, przycisk potwierdzenia), więc klawisze działają dalej bez klikania; Ctrl+A w karcie poza listą bloków nic nie robi; telefon – ta sama
  karta bez klawiszy. Rano niezamknięte dni stoją przed planem
  porannym; „Popraw” otwiera rytuał tego dnia, a po „Zamknij dzień” wraca do planu porannego (D318). Po „Jak zapisano”,
  „Wolne” albo „Nie pamiętam” toast mówi „Zamknięto piątek 13.11.2026: jak zapisano / wolny / bez danych · Cofnij”;
  „Cofnij” cofa dokładnie zdarzenia tego zamknięcia (samo zamknięcie, a po „Jak zapisano” też potwierdzony nim koniec
  pracy i zakończone nim zapauzowane bloki pracy) i dzień wraca na listę. Odmowa ze słowami: dzień już zamrożony,
  zamknięcie już cofnięte albo nieobecne w logu, dzień zamknięty też innym zamknięciem (np. na innym komputerze) (D468).
  „Zamknij dzień” z rytuału mówi to samo: „Zamknięto piątek 13.11.2026: po rytuale · Cofnij” przez 10 s, „Cofnij” tak samo
  cofa zdarzenia tego zamknięcia, a dzień wraca do niezamkniętych, dopóki nie jest zamrożony (D563). Drugie kliknięcie w to samo
  (D942–D947): wiersz rytuału i dzień porannej listy przyjmuje jedno kliknięcie odpowiedzi naraz, aż zapis i odświeżenie listy się
  skończą (najdłużej 5 s) – nie zmienia przy tym wyglądu, drugie kliknięcie jest po cichu pomijane (D946); odpowiedź na wiersz, którego
  już nie ma (załatwiony przed chwilą albo na innym urządzeniu), kończy się po cichu – lista się odświeża, bez dymka (D947); „Zamknij
  dzień” na dniu już zamkniętym to zwykły szary dymek „Ten dzień jest już zamknięty.”, nie błąd (D942), a gdy zniknęła tylko pozycja
  wiersza „Bez odpowiedzi na »Dalej?«” – „Ta pozycja jest już rozstrzygnięta – nic nie trzeba robić.” (D945); pytanie „N wierszy bez wyboru” i „Zapisz” edytora godziny nie przyjmują kliknięcia przez
  0,4 s od pokazania, a lista przez 0,4 s po odświeżeniu pomija kliknięcie w tym samym miejscu co poprzednie (8 px dla myszy, 24 px dla
  palca); drugie kliknięcie dwukliku systemu jest tam pomijane także wtedy, gdy jest wolniejsze – przepada najwyżej jedno (dwuklik nie
  zamyka dnia bez pytania, nie zapisuje domyślnej godziny i nie trafia w sąsiedni wiersz; Enter na wierszu, Enter w polu godziny i
  Ctrl+Enter działają od razu, Enter na przycisku pytania czeka te same 0,4 s). „Potwierdź minione wg planu” i „Odbył
  się wg planu” na blokach już tak potwierdzonych kończą się po cichu, a oś czyta dzień od nowa zaraz po zapisie; gdy potwierdzić się nie
  da z innego powodu – szary dymek „Tych bloków nie ma już do potwierdzenia – oś jest aktualna.” (D943). „Zapisz” odcinka („Zaznacz odcinek” wiersza
  odpoczynku) też nie przyjmuje kliknięcia przez 0,4 s od pokazania (T5226). Przyciski rytuału i listy
  niezamkniętych dni zaczynają się wielką literą („Zostaw”, „Usuń”, „Rozwiń”, „Anuluj”, „Otwórz jutro”). Pole godziny
  odpowiedzi („Pracowałem do …”, „Skończył się o …”, „Projekt do …”, „Od” i „Do” odcinka) zapisuje się Enterem, jak „Zapisz”
  (tekst odrzucony nie zapisuje się, powód zostaje pod polem); pierwszy Esc wyrzuca wpisany tekst, następny zamyka edytor bez
  zapisu. Granicę zatwierdza jedno słowo: „Zatwierdź” – rano przy propozycji granicy i wieczorem w wierszu „Granica do
  zatwierdzenia”.

**Gra i infrastruktura**

- Grywalizacja według regulaminu poniżej, z okresem kalibracji na starcie.
- Historia zmian i Cofnij po usunięciu dla każdego rekordu, eksport CSV, log błędów z przyciskiem „Otwórz logi”, codzienne kopie zapasowe z ekranem przywracania.
- Start z Windows, zasobnik, automatyczne aktualizacje, ekran „Co nowego”.

## Timer, widget i powiadomienia

Te zachowania w ICTTJ i FI dopisywano po wydaniu, więc tutaj są ustalone z góry. Progi z macierzy ustawień można zmienić, a 0 wyłącza pytanie tam, gdzie macierz to przewiduje; pozostałe liczby w tym rozdziale są stałe.

**Działania automatyczne**

- Każde działanie, które aplikacja wykonuje sama, trafia na listę „zrobione automatycznie” w pasku i w podsumowaniu po
  trybie ciszy, widoczną na każdym komputerze. Działania zgodne z planem są zgrupowane w jednym wierszu (np. „bloki
  stałe według planu: 6”), który rozwija się na kliknięcie w listę tych działań, każde z „Cofnij” (D350); osobno, każde
  we własnym wierszu z „Cofnij”, widać te, które zmieniają liczenie czasu (np. blok elastyczny, który przy starcie
  bloku stałego poszedł w tło – D701, „X w tle od HH:MM (obok bloku stałego)”; jego „Cofnij” cofa też start stałego). Nagłówek listy („Zrobione automatycznie:”) nie ma liczby.
- Każde ma „Cofnij” do zamrożenia dnia; cofnięcie zapisuje zdarzenie „korekta”. Wyjątki: automatyczna instalacja aktualizacji, koniec „Odcinam się” o 04:00 i zamrożenie dnia (także jako „wolne”) są tylko informacją, a „Cofnij” przy usunięciu duplikatu zostawia drugą kopię zamiast obu. Czasy zamrożonego dnia możesz dalej poprawiać (rozdział Grywalizacja).
- Należą tu m.in.: zatwierdzenie granicy, start i koniec bloków stałych (bloki czekające na „Zacznij”, czyli stałe
  sesje, zaczynają się tylko po nim), odwołanie bloków
  zakotwiczonych razem z blokiem stałym, wznowienie przerwanego bloku, koniec sesji przy ostatnim wejściu (D193, D210),
  pauza bloku przez „Odcinam się” i koniec tego trybu o 04:00, koniec bloku po dwóch pytaniach bez odpowiedzi albo
  progiem bezczynności (D231), koniec regeneracji przy komputerze o planowanym końcu (D667, D699 – zapisuje go komputer, przy którym jesteś), parkowanie bloków przez „Koniec pracy”, ponowne wydanie migawki dnia, przesunięcie
  pobudki w tygodniu przesunięcia sesji, usunięcie duplikatu po synchronizacji, zamrożenie dnia i automatyczna
  instalacja aktualizacji.

**Timer**

- Start, Dalej i Pauza. Czas pauzy nie liczy się do bloku. „Dalej” kończy blok na pierwszym planie, z oznaczeniem
  skończony albo niedokończony, i uruchamia następny zaplanowany blok elastyczny (gdy tworzy niepotwierdzone minuty po
  granicy, dopiero drugim kliknięciem, Model dnia), a po regeneracji, za którą czeka blok stały inny niż blok czekający
  na „Zacznij”, ten blok stały (rozdział Bloki); blok czekający na „Zacznij” (sesja) czeka wtedy dalej. Nigdy nie zaczyna wcześniej bloku stałego ani bloku pracy po potwierdzonym końcu pracy. „Start”
  bloku życia i opieki (np. posiłku) przy biegnącym bloku pracy pauzuje pracę, jak regeneracja i prośba – po nim „Wznów:
  …”; „Start” innego bloku pracy albo projektu dalej kończy biegnący (D335). Koszt startu w panelu bloku brzmi tak samo
  jak w pasku: „przedłużenie · −N min puli”, przy pustej puli „pora snu +N min” (D339).
- „Skończyłem: <nazwa>” (D666, 1.39.0) ma każdy blok na pierwszym planie – w wierszu paska (nazwa tnie się jak w „Dalej:
  <nazwa>”; zastępuje dawne „Skończyłem” sesji), w panelu bloku okna głównego i w menu jego kafelka w „Dziś” (D669): kończy
  ten blok w tej chwili jako zrobiony, przed planowanym końcem i po nim, niczego nie zaczyna i niczego nie parkuje; pasek mówi
  „Skończono: <nazwa> · Cofnij”, a zwolniony czas to zwykła linia luki (D368). Blok w tle ma to samo „Skończyłem: <nazwa>” w „⋯”
  paska (dawniej „Zakończ teraz”, D680) i w menu swojego kafelka (D675). Gdy blok na pierwszym planie trwa 15 min po planowanym
  końcu (od zera odliczania), pasek pokazuje cichą linię „<nazwa> trwa dłużej niż plan” (D668) – bez kropki i dźwięku i bez własnego
  przycisku (kończy go „Skończyłem: <nazwa>” wiersza, D681); nie przy otwartym „Dalej?” (ono już pyta o ten blok), nie w ciszy nocnej
  ani w „Odcinam się”.
- Ocena z biegu (D911, 1.52.0): gdy blok się skończy („Skończyłem” albo sam; nie zaparkowany, nie odwołany), biegł co najmniej
  minutę i ma kategorię (bufor dekompresji zaczęty przez 1.42 – nie), pasek pyta jedną cichą linią „Jak poszło: <nazwa>?” z „lżej” ·
  „jak zwykle” · „ciężej” · „×” („Pomiń”) – zawsze o ostatnio skończony blok, nigdy dwie; na wybraną wygląda odpowiedź, która się
  liczy (D928; na pasku bez dopisku): bez własnej oceny – domyślna (odpowiedź kategorii sprzed 1.52, inaczej „Jak minął dzień?”,
  inaczej „jak zwykle”; czytnik ekranu: „jak zwykle (domyślnie)”), w pytaniu z „Zmień” – własna ocena („lżej (wybrane)”); klik w nią
  zapisuje ją jak każda odpowiedź (nic nie zdejmuje). „Oceń jednak” i „Zmień” działają tylko, póki stoi ich linia (10 s, pasek
  nie schowany „Odcinam się” ani nie w nocy, D938). Linia stoi do odpowiedzi, „×”, końca następnego bloku albo 10 min od końca bloku (D930, zastępuje D913; koniec zapisany
  później – od zapisu; pytanie przywrócone „Zmień” / „Oceń jednak” – od tego kliknięcia) – wtedy znika sama, bez dymku i zapisu („jak
  zwykle” zapisze zamknięcie dnia) i nie wraca, także po ponownym starcie aplikacji ani jako pytanie o wcześniejszy blok; pytanie
  zastąpione już nie wraca (także gdy następny blok znów biegnie). Blok „odbył się” wg planu (potwierdzenie minionych,
  szablon) ani blok zapisany po nieobecności (posiłek, regeneracja) nie pyta i nie zastępuje pytania. Blok przez 04:00 skończony po 04:00 – pasek dzisiejszego dnia pyta o niego, póki dziś nic
  nie skończyło się później; ocena idzie do dnia bloku. Nie w ciszy nocnej, „Odcinam się”, bez modułu energii, w dniu zamkniętym lub
  zamrożonym ani o blok już oceniony. Po linii pytań i silnika, w trybie cichym w „⋯”. Odpowiedź zapisuje ocenę bloku (`block.felt`,
  z paska) – przez 10 s „<nazwa>: lżej · Zmień” („Zmień” pyta jeszcze raz); „×” nic nie zapisuje – przez 10 s „Bez oceny – zapytam
  w rytuale. · Oceń jednak”, pytanie o ten blok nie wraca na tym pasku (pamięć wczoraj i dziś; po ponownym starcie aplikacji może
  wrócić). Panel skończonego bloku w „Dziś” (komputer i telefon) ma wiersz „Jak poszło?” z tymi trzema przełącznikami – także dla bloku
  „odbył się”; ocena z paska zaznaczona, obok „z paska HH:MM”; klik w wybraną zdejmuje ocenę; bez własnej oceny wybrana wygląda domyślna
  bloku z dopiskiem „domyślnie”, jak w rytuale i na pasku – ta sama reguła (D928, D933, D938; na dniu zamkniętym bez znacznika – jak karta,
  T5175); nie w dniu zamrożonym ani bez modułu energii (T5060–T5071, T5152, T5153, T5170–T5175).
- „Zaparkuj” biegnącego bloku (D682 – w panelu bloku okna głównego i w menu kafelka, także przy kilku zaznaczonych; z przodu i w tle)
  zatrzymuje go od razu, jak zaparkowanie zapauzowanego: przebiegnięty czas zostaje, reszta jest niezrobiona i idzie do rytuału,
  nic się nie zaczyna; z panelu pasek mówi „Zaparkowano: <nazwa> · Cofnij”, z menu – linia zmiany grupowej z „Cofnij” (blok wraca do
  biegu, póki od tej chwili nic innego się nie zaczęło). Bloku stałego i sesji w biegu się nie parkuje („blok stały się nie parkuje –
  „Skończyłem” go kończy”). Zaczęty i zaparkowany blok to koniec (niezrobiony, bez wznowienia); rytuał wieczorny ma dla niego wiersz
  „<nazwa> zaparkowany w trakcie (HH:MM–HH:MM) – reszta niezrobiona · Zostaw” (D714), także blok zaczęty spoza planu („Pracuję”, „Przerwa”);
  blok planu potem zdjęty z planu (usunięty, odwołany na dzień albo przeniesiony na inny dzień) – bez wiersza.
- „Pauza” / „Wznów” (D714) – w panelu bloku „Dziś” (obok „Skończyłem” i „Zaparkuj”) i w menu kafelka (jeden zaznaczony): „Pauza” dla bloku biegnącego
  z przodu, który nie jest stały ani sesją, poza ciszą nocną – te same warunki i ta sama akcja co „Pauza” paska (z nazwą bloku: gdy z przodu biegnie
  już inny, odmowa); „Wznów” dla zapauzowanego (panel – przycisk „Wznów” w miejscu „Start”), w menu tylko tam, gdzie pasek ma „Wznów · Zaparkuj”: nic
  z przodu, bez „Odcinam się”, poza ciszą nocną; biegnąca prośba zabiera je blokowi, który przerwała (wróci po „Koniec”; przy kilku prośbach – każdemu przerwanemu, także w pasku). Odmowa „Skończyłem”, „Zaparkuj” i „Pauza” z panelu albo menu – dymek w oknie
  z tymi samymi słowami co pasek (pasek bywa schowany); po zapisie okno czyta dane od razu (1.43.0).
- „Zakończ o…” (D700, D706, 1.42.0) – w panelu biegnącego bloku (z przodu i w tle) i w menu jego kafelka w „Dziś” (jeden zaznaczony), nigdy na
  pasku pulpitu: pole godziny od startu bloku do teraz (najpierw planowany koniec, najwyżej teraz; inna godzina – „Wpisz godzinę od 9:00 do
  10:40.”). Blok zapisuje się jako zrobiony z tym końcem (stały po swoim oknie – w oknie, jak „Skończyłem”); jego przebiegi po tej godzinie
  (wznowienie, przejście w tło) znikają; niczego nie zaczyna, niczego nie parkuje i nic się nie przesuwa – zostaje luka. Energia liczy blok
  do tej minuty, a resztę kosztu całości schodkiem w minucie końca (D696) – stan przed „teraz” liczy się od nowa. Nad osią linia
  „Zakończono o HH:MM · Cofnij”; „Cofnij” – blok biegnie dalej, póki od kliknięcia nic innego się nie zaczęło.
- Pytania i ostrzeżenia dotyczą tylko bloku na pierwszym planie; bloki stałe w tle mają tylko swoje przyciski.
- Na koniec elastycznego bloku widget pyta „Dalej?”; przy ostatnim zaplanowanym bloku pracy (poza blokiem liczonym jak projekt, D195, D209, który ma zwykłe odpowiedzi) pytanie ma odpowiedzi „Dalej” i „Koniec pracy”. Bez reakcji blok trwa wstępnie jako nadgodzina (Model dnia). Aplikacja nigdy sama nie przechodzi do następnego bloku planu.
- **Regeneracja przy komputerze (D667, D686, D687, D692, D699, D705; nowy mechanizm po D693):** Elastyczna regeneracja na pierwszym
  planie z miejscem „przy komputerze” (wariantu, inaczej kategorii – np. „Gra, film”; nie „pasywnie przy komputerze” ani bufor dekompresji – do 1.42; D712: regeneracja po bloku jak każdy blok)
  kończy się sama o planowanym końcu (z „Przedłuż” i pauzami; w chwili, gdy odliczanie paska dochodzi do 0:00, z sekundami kliknięcia startu)
  jako zrobiona – bez pytania „Dalej?” i nie biegnie dalej. Koniec zapisuje komputer, przy którym jesteś (D699): ten, na którym w 5 min przed
  zerem był ruch myszy albo klawiatury (D705; liczy się jego własne wejście do chwili zera, po ostatnim uśpieniu – wejście po zerze, np.
  kliknięcie „Dalej?” albo klawisz, który go wybudził, ani wejście sprzed snu po samoczynnym wybudzeniu się nie liczy; aplikacja sprawdza
  wejście co 5 s i w samej chwili zera, a przerwa w tym sprawdzaniu przez zero to sen; ustalone raz dla tego zera; nie wejście innego
  komputera), i tylko „na żywo” – w chwili zera, najpóźniej minutę po nim według zegara w chwili zapisu, przez działającą aplikację, prowadzący
  czy nie, bez czekania na inne komputery. Jego pasek nie pyta wtedy „Dalej?”; drugi komputer tylko pokazuje: bez
  wejścia pyta „Dalej?” od zera, dopóki koniec do niego nie dojdzie. Gdy w chwili zera komputer spał (także tylko przez samo zero), aplikacja była
  zamknięta albo stała, albo nikogo przy nim nie było (np. film bez dotykania myszy) – nic nie kończy się samo ani wstecz: „Dalej?” jak przed
  1.39.0, z progiem bezczynności i drugim pytaniem jak dla każdego bloku przy komputerze (prowadzący czeka z nimi minutę po zerze na koniec
  z komputera, przy którym jesteś). Koniec sam wymaga też, żeby po nim nic w bloku się nie zmieniło: zero wypada później niż zapis
  wszystkiego, co dotyczy bloku (start, wznowienie, pauza, „Przedłuż”, skrócenie, „Potwierdź”, korekta startu, prośba, która go przerwała albo
  podzieliła – też dopisana po fakcie – odpowiedź o nim, „Cofnij” jego zdarzenia). Nic więc nie kończy się w chwili kliknięcia ani wstecz:
  wznowienie regeneracji, której planowany koniec już minął (pauza tuż przed zerem i „Wznów” później), i „Przedłuż” kliknięte, gdy nowe zero
  już minęło, zostawiają ją z „Dalej?” (D686, D692); wznowienie z czasem w zapasie i „Przedłuż” z zerem w przyszłości kończą ją samą o nowym
  zerze (D687). Koniec zapisany bez „Przedłuż”, pauzy albo prośby, które drugi komputer zapisał wcześniej, a które do piszącego jeszcze nie
  doszły – albo taki, po którym drugi komputer, jeszcze go nie znając, zapisał „Przedłuż”, pauzę albo prośbę (np. „Przedłuż” potwierdzone tam
  chwilę po zerze) – prowadzący cofa (sprawdzenie, nie Twoje „Cofnij”): regeneracja biegnie dalej, jak mówią te zdarzenia, i może skończyć się
  sama o nowym zerze, także w tej samej minucie. Po samoczynnym końcu blok przy komputerze nigdy nie zaczyna się sam (D705) – „jednym ciągiem przy komputerze” (D570)
  regeneracji nie dotyczy; blok poza komputerem zaczyna się sam, gdy odejdziesz (jak dotąd, D475); blok stały, który na nią czekał, zaczyna
  się jak dotąd w chwili jej końca. Lista „zrobione automatycznie” ma wiersz „Skończono: <nazwa>” z „Cofnij”: blok biegnie dalej i do swojego końca
  już sam się nie kończy – pyta „Dalej?” jak przed 1.39.0, także po „Przedłuż”, korekcie startu i pauzach (D686, D692). Po starcie innego
  bloku, prośbie albo „Odcinam się” po tym końcu „Cofnij” odmawia. Pasek ma przez 10 s jako pierwszą linię „Skończono: <nazwa> · Cofnij” (to
  samo „Cofnij”; zobaczony ponad minutę po zapisie końca – tylko na liście). „Przedłuż” czekające na drugie kliknięcie wstrzymuje koniec na
  tym komputerze.
- Gdy po „Dalej?” przez 30 min od chwili, gdy je zobaczysz (zobaczone według powiadomień niżej, D231), nie ma
  odpowiedzi, pasek cicho pyta drugi raz. Gdy i po nim przez 30 min nie ma odpowiedzi, blok kończy się w chwili
  ostatniej odpowiedzi, ale nie wcześniej niż o planowanym końcu (razem z potwierdzonym „Przedłuż” o podaną liczbę
  minut), a blok aktywny przy komputerze nie wcześniej niż w chwili, gdy zobaczyłeś pierwsze pytanie, i trafia na listę
  „zrobione automatycznie”; po bloku pracy albo projektu czas po nim jest do wyjaśnienia (Model dnia, D238, D250). Od
  zobaczenia pytania liczą się czasem: używanie komputera nie jest odpowiedzią i nie przedłuża bloku. Dopóki pytania
  nikt nie zobaczył, blok aktywny „przy komputerze” trwa jako nadgodzina (minuty projektu od razu jako projekt, także w
  ciszy nocnej), a kończy go dopiero próg bezczynności: próg bezczynności bez wejścia na żadnym komputerze (wejście,
  które Windows liczy jako aktywność: mysz, klawiatura, dotyk, pióro; pad do gier się nie liczy, a program symulujący
  ruch myszy podtrzymuje blok; próg z ustawień, domyślnie 10 min), w chwili ostatniego wejścia, ale nie wcześniej niż o
  planowanym końcu (blok pracy albo projektu, od którego odszedłeś przed planowanym końcem na dłużej niż próg pytania o
  nieobecność, kończy się albo odlicza nieobecność według tego pytania, D256, D260, a ten koniec wygrywa z końcem
  progiem bezczynności), jako działanie automatyczne z „popraw” (D231); po bloku pracy albo projektu dalsze używanie
  komputera po powrocie jest czasem do wyjaśnienia po tym bloku (D271, Model dnia), inny czas po nim liczy się według
  zwykłych reguł, a „Koniec pracy?” po takim końcu nie pada. Ten koniec zapisuje tylko prowadzący, po tej samej bramce
  co koniec sesji przy ostatnim wejściu, z zapisanych przerw w wejściu i odcinków obserwacji; log, który przyjdzie
  później i pokaże wejście w tym progu, go unieważnia, a zobaczenie pytania sprzed tego końca tylko wtedy, gdy dotrze do
  prowadzącego, zanim koniec zapisze; z dwóch końców jednego bloku według różnych reguł wygrywa późniejszy, a wiersz
  rytuału wspomina zobaczenie („widziane 18:10 na laptopie”, rozdział Dane). Gra albo inny odpoczynek zaczęty wtedy bez
  kliknięcia liczy się jako ten blok, a rytuał pokazuje go w wierszu zbiorczym (D246; po rozwinięciu „Projekt
  17:30–21:30 bez odpowiedzi · praca · projekt · odpoczynek · popraw”), tak samo jak niezobaczoną część bloku
  zakończonego po dwóch pytaniach; bez odpowiedzi do zamrożenia minuty liczą się tak, jak zapisano (praca po granicy jak
  przedłużenie, Model dnia). Pytanie zobaczone po raz pierwszy co najmniej 10 min po planowanym końcu ma też odpowiedź
  „Skończył się o 17:30 · o …”, a „Dalej” i „Koniec pracy” potwierdzają minuty do kliknięcia, przy czym minuty sprzed
  kliknięcia są odpowiedzią po fakcie i nigdy nie przesuwają pory snu (Model dnia, D253). Blok pasywny (wykład,
  oglądanie, słuchanie) liczy pytania od ich zadania, jak dotąd (D239). Bloki „poza komputerem” zamiast tego mają
  pytanie po powrocie.
- Blok stały na pierwszym planie, bez reakcji 10 min po swoim końcu, kończy się o czasie z planu. Dłużej trwa tylko
  przez „Przedłuż”, które działa także po takim końcu, najwyżej 30 min po planowanym końcu (przy sesji jako cicha linia,
  D227), liczone od końca bloku. Bez potwierdzonego „Przedłuż” kliknięcie po planowanym końcu („Dalej”, „Koniec pracy”)
  kończy go o planowanym końcu: następny blok liczy się od kliknięcia, a „Koniec pracy” potwierdza planowany koniec.
  Tryb sesji kończy się o planowanym końcu sesji, także gdy dalej używasz komputera (D227).
- Gdy koniec pracy nie jest potwierdzony, żaden blok pracy nie biegnie, a w planie nie zostaje blok stały pracy, pasek raz cicho pyta „Koniec pracy?” („Tak” · „Przerwa” · „Pracuję”): od razu po końcu ostatniego
  zaplanowanego bloku pracy (inaczej niż przez „Koniec pracy” w pytaniu „Dalej?”), a gdy w planie zostają elastyczne
  albo czekające w pasku bloki pracy, 15 min po początku następnego (przy linii „Zacznij · Zaparkuj” albo „Wznów ·
  Zaparkuj” od jej pojawienia się, a po bloku „poza komputerem” zakończonym limitem od pierwszego użycia komputera po
  nim, a bez użycia do efektywnej pory snu od samego końca) albo po jego „Zaparkuj”, jeśli się nie zaczął. Nigdy nie
  pyta po bloku zakończonym po dwóch pytaniach bez odpowiedzi, progiem bezczynności albo w chwili odejścia bez
  odpowiedzi na pytanie o nieobecność albo z odpowiedzią, która tylko nazywa nieobecność (D231, D256, D275) ani przed
  pierwszym blokiem pracy dnia; po bloku stałym pyta w chwili jego końca, a w trybie sesji po końcu tego trybu. Po
  odpowiedzi „Dalej” na „Dalej?” ostatniego bloku pracy pyta 15 min później, jeśli w tym czasie nie zaczął się żaden
  blok pracy. „Tak” działa jak przycisk „Koniec pracy” w chwili końca ostatniego bloku pracy: potwierdza koniec i
  parkuje niezaczęte elastyczne bloki pracy, poza blokami z opcją „po końcu pracy jak projekt” (Model dnia). „Przerwa”
  zamyka pytanie bez zmian i odkłada regułę 15 min (Model dnia) do chwili ustalonej przy kliknięciu: późniejszej z
  dwóch, kliknięcie plus 60 min albo planowany koniec pozostałych bloków pracy według planu z chwili kliknięcia. Do tej chwili czas bez bloku liczy się przy twardym końcu wstępnie jak odpoczynek, więc twardy koniec nie
  mija; potem reguła działa wstecz, bez pytania, i nigdy nie odbiera policzonej regeneracji. „Pracuję” zaczyna
  30-minutowy blok „Inne obowiązki”, który możesz potem zmienić, i znosi koniec pracy wyliczony z reguły 15 min tylko od
  chwili startu tego bloku: regeneracja policzona wcześniej zostaje. Gdy blok nie tworzy niepotwierdzonych minut po
  granicy, zaczyna się od pierwszego kliknięcia, a inaczej jak każde takie działanie (Model dnia, Przedłużenie):
  pierwsze kliknięcie pokazuje w pasku koszt, a drugie zaczyna blok, nigdy oknem ani propozycją wymiany. „Dalej?” tego
  bloku ma odpowiedzi „Przedłuż +30” i „Koniec pracy”, a po nim „Koniec pracy?” już nie pada. Pytanie wraca dopiero po
  kolejnym bloku pracy (blok liczony jak projekt się tu nie liczy, D195), a bez odpowiedzi do nocy trafia do rytuału.
- **Propozycja przerwy po 90 min:** po 90 min ciągłej pracy na pierwszym planie (bloki pracy i projektów jeden po
  drugim, bez przerwy bez pracy dłuższej niż 10 min) widget raz proponuje przerwę (z kropką na ikonie, D240, bez
  powiadomienia Windows, D234). Wybór: „Przerwa” (15-minutowy blok regeneracji sposobem dobranym do najniższej puli,
  przy projektach przerwa od ekranu), „Kontynuuję” albo „Blok skończył się o…”. Propozycja zastępuje dawne pytanie
  „Nadal pracujesz?”; w trybie sesji i zajęć czeka do ich końca (przy projekcie w trybie sesji nie czeka, D228) i znika,
  gdy w ciągu 5 min po ich końcu nie zaczyna się kolejny blok pracy albo projektu, a w „mniej pytań” jest cichą ikoną.
- Po kontakcie z ludźmi dłuższym niż 30 min (blok kategorii z kontaktem albo kilka próśb z rzędu) widget raz sugeruje chwilę samotności.
- Koniec bloku sesji pokazuje bloki zakotwiczone do sesji jako „Zacznij · Zaparkuj” (Model dnia, D194), także obok „Zacznij jeszcze raz”; po „Odcinam się” dopiero po „Wracam”, a po „Koniec pracy”, które parkuje (nie jest tylko przerwą, D216), tylko bloki z opcją „po końcu pracy jak projekt”, bo pozostałe parkuje (Model dnia). Tryb sesji kończy się według reguły wyżej.
- Blok trwający przez 04:00 należy do dnia, w którym się zaczął.
- Pasek pulpitu i jego kliknięcia (bez wskazanego dnia) dotyczą poprzedniego dnia tylko wtedy, gdy biegnie w nim blok z przodu, a dziś nic się
  jeszcze nie zaczęło (po końcu dzisiejszego bloku pasek nie wraca na wczoraj; dzisiejszy log chwilowo nieczytelny – ostatnia znana odpowiedź,
  a bez niej pasek zostaje na dziś); blok w tle z poprzedniego dnia nie trzyma paska – pasek pokazuje
  dziś (D715). Tak samo blokada usypiania i „blok biegnie” (np. dla instalacji aktualizacji) liczą wczorajszy blok tylko, gdy trzyma pasek. Taki
  blok nie kończy się sam: pyta o niego plan poranny.
- Zamknięcie aplikacji kończy księgowanie biegnącego bloku. Pytanie o niego pojawia się przy następnym starcie, poza trybami ciszy, bez kropki na ikonie i z domyślną odpowiedzią „skończył się przy wyłączeniu” (D252), a bez odpowiedzi trafia do rytuału; gdy przerwany blok to sesja, a jej planowany czas trwa, pytanie jest cichą linią w pasku z kropką, a tryb sesji trwa do odpowiedzi albo do planowanego końca.

**Woda**

- Ikona wody pojawia się w pasku, ze znakiem kropli na ikonie przy zegarze (D232), 45 min po ostatnim „wypite”, od pobudki do pory snu. Pojawia się też przy przejściu między blokami, gdy od ostatniego „wypite” minęło co najmniej 30 min.
- Kliknięcie oznacza „wypite”. Ikonę można zignorować; nic się wtedy nie dzieje, a ikona po prostu zostaje.
- Odstęp ustawiasz; przypomnienie wyłącza moduł wody. W trybie „Odcinam się” i w ciszy nocnej ikony nie ma.

**Bezczynność i nieobecność**

- Bezczynność dotyczy tylko nadgodzin w blokach „przy komputerze”: gdy na żadnym komputerze nie ma wejścia co najmniej
  przez próg bezczynności (domyślnie 10 min, D231), także przez uśpienie, księgowanie nadgodziny kończy się w chwili
  ostatniego wejścia, a blok, którego „Dalej?” nikt nie zobaczył, kończy się wtedy sam, nie wcześniej niż o planowanym
  końcu (D231; blok pracy albo projektu porzucony przed planowanym końcem według pytania o nieobecność, D256, D260), a
  po bloku pracy albo projektu używanie komputera po powrocie jest czasem do wyjaśnienia (D271).
- Nieobecność liczy się względem wszystkich komputerów: praca na drugim komputerze nie jest nieobecnością. Nieobecność
  krótsza niż próg pytania o nieobecność (domyślnie 30 min), także z blokadą ekranu albo uśpieniem, nie wywołuje
  pytania: liczy się jak „zostaw” i trafia na listę „zrobione automatycznie”. Po dłuższej nieobecności przy powrocie do
  wyboru: odliczyć nieobecność, zakończyć blok w chwili odejścia, zostawić, „byłem na prośbie (od kogo)”, „posiłek”
  (nieobecność jest wtedy posiłkiem, który nie liczy się do regeneracji; niezaczęty posiłek z planu, który nachodzi na
  nieobecność albo zaczyna się najwyżej 45 min po jej końcu, a z kilku takich najwcześniejszy, jest oznaczony jako
  skończony z czasami nieobecności, a jego planowany czas zwalnia się w prognozie, bez nuty za trafność i bez próbki
  kalibracji, z linijką „Obiad 13:00 zjedzony 12:00–12:45 · Cofnij”; inaczej żaden posiłek nie jest odhaczany, D268,
  D273, D277) albo „regeneracja”; to pytanie jest bez kropki i czeka w pasku do Twojej odpowiedzi albo do rytuału, a bez
  odpowiedzi blok pracy albo projektu, do którego wracasz po jego planowanym końcu (z potwierdzonym „Przedłuż”), kończy
  się w chwili odejścia (jak „skończył się przy wyłączeniu”, D256; czas od powrotu, gdy używasz komputera, jest czasem
  do wyjaśnienia po tym bloku, D264, D271, Model dnia), a gdy wracasz przed planowanym końcem, trwa dalej, a nieobecność
  się odlicza i jest czasem bez bloku (D260), w obu razach z wierszem w rytuale; blok regeneracji i inny blok zostają
  jak przy krótszej nieobecności („zostaw”), a wszystkie te działania trafiają na listę „zrobione automatycznie” z
  „popraw” (D252). Po powrocie po planowanym końcu „posiłek”, „regeneracja” i „byłem na prośbie” mówią tylko, czym była
  nieobecność: blok kończy się w chwili odejścia, a po bloku pracy albo projektu czas od powrotu, gdy używasz komputera,
  jest czasem do wyjaśnienia po tym bloku, jak bez odpowiedzi (D275, D280). Wznawia go tylko „odliczyć” (nieobecność
  jest wtedy czasem bez bloku): projekt, inny blok elastyczny i blok pracy, którego wznowienie nie tworzy
  niepotwierdzonych minut po granicy, trwają od powrotu (z „Dalej?” od zobaczenia), blok pracy, który by je tworzył,
  czeka w pasku jako „Wznów · Zaparkuj” z kosztem, jak po prośbie (Model dnia, Przedłużenie), a blok stały się nie
  wznawia i kończy się w chwili odejścia (D275). „Zakończyć” kończy blok w chwili odejścia, a czas od powrotu liczy się
  według zwykłych reguł, bez czasu do wyjaśnienia (D276); „zostawić” liczy nieobecność do bloku (blok stały do jego
  planowanego końca). Chwila odejścia nigdy nie jest wcześniejsza niż start albo wznowienie bloku. Koniec i odliczenie
  bez odpowiedzi zapisuje prowadzący po bramce, z chwilą odejścia z zapisów wszystkich komputerów: koniec w chwili
  odejścia, gdy tylko planowany koniec minął, a nieobecność trwa dłużej niż próg (każdy powrót będzie wtedy po
  planowanym końcu; blok nagrania, oglądania albo słuchania przy samym zablokowanym ekranie trwa zamiast tego do planu,
  D267, D274), a odliczenie przy powrocie; log, który przyjdzie później i pokaże wejście w tej nieobecności, je
  unieważnia (rozdział Dane).
- W blokach pasywnych (wykład online, oglądanie, zajęcia zdalne, słuchanie) liczy się tylko uśpienie i zablokowany
  ekran, a przy samym zablokowanym ekranie (bez uśpienia) blok nagrania, oglądania albo słuchania bez Twojej odpowiedzi
  trwa do planowanego końca, jak słuchanie z dala od komputera (D267), a w zajęciach zdalnych nieobecność z blokadą
  odlicza się jak w innych blokach (D274). Sesja (stały blok kategorii „Sesja tradingowa”, także wieczorny) zaczyna się
  dopiero po „Zacznij” (D192). Pracą w niej jest analiza i otwarcie pozycji, więc kończy się sama w chwili ostatniego wejścia
  (to, co Windows liczy jako aktywność, niżej) poza Regulated Day (poza czasem fokusu okna głównego albo panelu ikony i
  10 s wokół kliknięcia w pasek pulpitu albo w ikonę), na którymkolwiek komputerze, także krótkiego (D210), gdy przez 30
  min nie ma obecności na żadnym komputerze (D193; 30 min to stała, niezależna od progu pytania o nieobecność), bez
  pytania po powrocie; trafia wtedy na listę „zrobione automatycznie” z „Popraw”. Najpóźniej kończy się o planowanym
  końcu (z potwierdzonym „Przedłuż”). Sesja na pierwszym planie ma w pasku „Skończyłem: <nazwa>” (jak każdy blok, D666; sesja w
  tle – ta sama akcja w „⋯”, D680): kończy sesję w tej chwili, niczego nie zaczyna i niczego nie parkuje (D203). Po końcu sesji przed planowanym końcem (przy ostatnim wejściu, przez
  „Skończyłem”, a po „Odcinam się” od „Wracam”, D206) pasek do planowanego końca pokazuje cicho „NY · Zacznij jeszcze
  raz”, które zaczyna kolejny odcinek tej samej sesji (D207). Odpoczynek zaczęty w czasie sesji (blok regeneracji, także
  gra) liczy się jako odpoczynek, a sesja biegnie w tle, bez kosztu, i ten czas nie jest pracą (D191, D202); inny blok
  zaczęty w czasie sesji liczy się raz, jako ten blok. Gdy taki blok odpoczynku skończy się sam (po dwóch pytaniach albo
  progiem bezczynności), sesja kończy się w chwili jego startu, a pasek do planowanego końca sesji pokazuje „Zacznij
  jeszcze raz”.
- Przy blokach „poza komputerem” (spacer, posiłek, rutyna, sprawy domowe, prośba, słuchanie z dala od komputera według
  kreatora, D214) aplikacja nie pyta w trakcie. Taki blok (poza dojazdem i zajęciami stacjonarnymi, których koniec jest
  z planu albo z odpowiedzi „Tak”, D224, i poza poranną rutyną sprzed pierwszego użycia, która liczy się według
  rozdziału Bloki) kończy się wstępnie przy pierwszym użyciu komputera po co najmniej 2 min bez wejścia, w każdym
  trybie, jak w trybach ciszy. Posiłek, rutyna (także opieka nad zwierzętami) i sprawy domowe trwają przy tym bez Twojej
  odpowiedzi najdłużej swoją planowaną długość od rzeczywistego startu plus 30 min, także gdy do efektywnej pory snu
  nikt nie użyje komputera (D258; poza ostatnim blokiem przed porą snu, niżej), a słuchanie z dala od komputera (praca
  albo blok liczony jak projekt) najdłużej swoją planowaną długość od startu (D259); dalej czas liczy się według
  zwykłych reguł: jako czas bez bloku albo blok, który wtedy biegnie (D248, D251). Gdy do efektywnej pory snu nikt nie
  użyje komputera, inny blok (np. spacer) i ostatni blok przed porą snu (blok, po którym do pory snu nie zaczął się
  żaden inny blok na pierwszym planie, także stały; bloki zaplanowane po nim, których nikt nie zaczął, się nie liczą),
  także posiłek, rutyna i sprawy domowe (D261), kończą się po swojej planowanej długości od rzeczywistego startu (z
  linią i pytaniem w porannym wierszu). Koniec o porze snu i koniec limitem zapisuje tylko prowadzący po bramce, koniec
  limitem dopiero przy pierwszym użyciu komputera albo starcie innego bloku na pierwszym planie po limicie (wcześniej
  blok może okazać się ostatnim przed porą snu), z tym samym identyfikatorem co koniec przy pierwszym użyciu, a
  późniejszy log z użyciem przed tą chwilą go zastępuje: koniec przy takim wcześniejszym pierwszym użyciu wygrywa
  zawsze, bez względu na zegar logiczny (rozdział Dane). Każda prośba („zrobione teraz”, pilna, z kolejki i wieczorna)
  kończy się przy „Koniec”, a bez niego przy pierwszym użyciu komputera po co najmniej 2 min bez wejścia, o efektywnej
  porze snu albo 60 min po starcie (przy szacunku dłuższym niż 30 min po szacunku plus 30 min), cokolwiek nastąpi
  pierwsze; w „Odcinam się” zamiast pytania po powrocie jest przycisk „Koniec prośby” w zasobniku, a podsumowanie po
  „Wracam” ma przy niej „popraw” (D245). Po powrocie pasek pyta krótko: „trwał do teraz” albo „skończył się o…”, a przy
  prośbie także „jeszcze trwa”, po którym prośba trwa do „Koniec”, najdłużej do swojego limitu (60 min od startu, a przy
  szacunku dłuższym niż 30 min szacunek plus 30 min, D263), a ikona ma do tego czasu kropkę (D242, D247); „trwał do
  teraz” znosi też każdy limit (30 min ponad plan, planowany koniec słuchania i limit prośby), a po minięciu limitu
  prośby pasek pyta tylko „trwał do teraz” albo „skończył się o…”; bez odpowiedzi zostaje ten koniec, jako działanie
  automatyczne z linią „Spacer do 18:15 · popraw”. Blok zakończony bez Twojej odpowiedzi limitem albo o porze snu (także
  ostatni blok przed porą snu, D261) nie trafia do kalibracji i ma wiersz w rytuale. Gdy taki koniec przesuwa start
  następnego bloku, reguła 15 min i „Koniec pracy?” liczą się dla niego od pierwszego użycia komputera po tym końcu, a
  gdy do efektywnej pory snu nikt nie użyje komputera, od samego końca. Regeneracja zakończona przy pierwszym użyciu
  komputera uruchamia czekający blok stały tak jak odpowiedź „skończył się o…”, a koniec o porze snu nie dotyczy
  regeneracji, na którą czeka blok stały (rozdział Bloki).
- **Bloki poza komputerem jednym ciągiem (D553–D556, ustawienie w „Pytaniach w ciągu dnia”, domyślnie wyłączone):** każdy
  blok „poza komputerem” z planu (posiłek, rutyna, sprawy domowe, prośby domowe, regeneracja, słuchanie z dala od
  komputera; zaczęty sam albo kliknięciem; poza dojazdem i zajęciami stacjonarnymi, które mają swoje reguły) kończy się
  przy pierwszym użyciu komputera po co najmniej 2 min bez wejścia, a najpóźniej o swoim planowanym końcu (z pauzami, nie
  po porze snu; regeneracja – do swojego planowanego końca) – jako skończony, bez limitu 30 min ponad plan.
  Liczy się ustawienie z chwili startu bloku: zmiana „od dziś” nie zmienia bloków zaczętych wcześniej. Następny blok poza
  komputerem zaczyna się wtedy sam, od razu: po końcu według planu, gdy od tamtej chwili nie wróciłeś, wystarczą 2 min jego czasu bez wejścia (D554); pierwszy
  blok ciągu (także rano przed pierwszym użyciem) i dojazd czekają jak dotąd 10 min; przerwa w planie między blokami
  zostaje – następny zaczyna się o swojej godzinie. Powrót w trakcie bloku kończy
  go jak dotąd, z krótkim pytaniem „trwał do teraz · skończył się o…”. Koniec według planu nie ma pytania po powrocie ani
  wiersza w rytuale: każdy start i koniec jest na liście „zrobione automatycznie” („Posiłek skończony o 12:30 (według
  planu, jednym ciągiem)”) z „Cofnij” (D555). „Cofnij” takiego końca cofa też bloki, które aplikacja zaczęła po nim przed
  Twoim powrotem (nie zaczną się już same tego dnia), a blok kończy się według zwykłych reguł (pierwsze użycie, limit);
  gdy któryś z nich zmieniłeś po starcie albo w tym czasie zaczął się inny blok (np. stały), „Cofnij” odmawia (lista go
  nie pokazuje). „Cofnij” końca przy pierwszym użyciu (nie wróciłeś) – liczy się następny powrót, najpóźniej planowany koniec. Późniejszy
  log z wejściem w czasie bloku zastępuje koniec według planu końcem przy pierwszym użyciu. Ciąg zrywa tylko użycie
  komputera (samo dotknięcie myszy nie). Tak samo (D557) „Cofnij” każdego automatycznego końca bloku
  poza komputerem zaczętego przy włączonym ustawieniu cofa bloki zaczęte po nim same przed powrotem albo odmawia. Przykład: posiłek 12:00–12:30
  i spacer 12:30–13:30, odejście 11:50, powrót 14:00 – posiłek 12:00–12:30, spacer 12:30–13:30, oba skończone, bez
  pytania; powrót o 13:00 – spacer do 13:00 z pytaniem; bez ustawienia – posiłek do 13:00 (limit), spacer 13:00–14:00
  z pytaniem.
- **Bloki przy komputerze jednym ciągiem (D570, D620, D621, ustawienie w „Pytaniach w ciągu dnia”, domyślnie wyłączone):**
  blok przy komputerze (elastyczny, na pierwszym planie, nie w grupie równoległej; nie regeneracja przy komputerze – ta kończy się sama
  i nic po niej samo przy komputerze się nie zaczyna, D705) dobiega planowanego końca (chwila zera
  odliczania), a Ty jesteś aktywny – wejście z klawiatury albo myszy na którymkolwiek komputerze w ostatnich 2 min (drugi
  komputer liczy się do swojego ostatniego „obserwacja trwa”) – i następny blok, który zacząłby „Dalej”, jest elastyczny,
  przy komputerze, z planu, niezaczęty i zaczyna się (swoja godzina, bez niej miejsce w prognozie) najpóźniej 5 min
  później: bieżący kończy się o planowanym końcu jako zrobiony, następny zaczyna się w tej samej chwili, zamiast pytania
  „Dalej?”. Liczy się ustawienie z minuty końca. Pasek mówi „Dalej: <nazwa> · Cofnij” przez 10 s (na każdym komputerze,
  który zobaczy start najpóźniej 60 s po nim), a lista „zrobione automatycznie” ma oba wiersze („Analiza skończony o
  10:30 (według planu, jednym ciągiem przy komputerze)”, „Raport zaczęty o 10:30 (jednym ciągiem przy komputerze)”).
  „Cofnij” któregokolwiek przywraca oba bloki – bieżący biegnie dalej, następny się nie zaczął – póki następnego nie
  zmieniłeś (pauza, „Przedłuż”, prośba, inny start); potem odmawia. Po Twoim „Cofnij” ciąg dla tego startu bloku już
  nie wraca, także po „Przedłuż”. Jak dotąd („Dalej?”) przy bezczynności, przy wyłączonym ustawieniu, przy „Przedłuż”
  czekającym na drugie kliknięcie, gdy start następnego miałby koszt jak przy „Dalej” (za zatwierdzoną granicą albo
  maksimum), po ostatnim bloku pracy (pytanie ma „Koniec pracy”), gdy po bloku stoi bufor dekompresji (bufor wygrywa; od D712 buforów nie ma – regeneracja po bloku to zwykły blok),
  gdy okno sesji, wykładu, zajęć zjazdu, dojazdu albo bloku stałego sięga od końca do 5 min po nim (albo któryś czeka
  na „Zacznij”), od efektywnej pory snu, w „Odcinam się” i przy prośbie. Ciąg rusza tylko do 60 s po końcu – tyle
  „Dalej?” na niego czeka; później (prowadzący spóźniony) zostaje „Dalej?”, a pytanie raz zobaczone wyłącza ciąg.
  Nieobecność odliczona wcześniej w bloku przesuwa jego planowany koniec jak dotąd, a ciąg liczy się od nowego końca.
  Późniejszy log z przerwą w wejściu w tych 2 min (drugi komputer) cofa ciąg, póki następnego bloku nie zmieniłeś.
  „Dalej” i „Przedłuż” (także odpowiedzi na „Dalej?” i potwierdzenie kosztu) kliknięte na pasku, który pokazywał
  jeszcze poprzedni blok, nic nie robią – pasek mówi „Już biegnie: <nazwa>” (D621); gdy pokazany blok skończył się
  gdzie indziej, a z przodu nic nie biegnie, „Dalej” zaczyna następny (linia „Zaczęto: <nazwa> · Cofnij”), a „Przedłuż” mówi „ten blok
  już się skończył”; zapauzowany gdzie indziej – oba mówią „ten blok jest teraz zapauzowany”. „Przedłuż” czekające na drugie
  kliknięcie wstrzymuje ciąg tylko na komputerze, który prowadzi; na innym ciąg rusza, potwierdzenie odmawia „Już
  biegnie: <nazwa>”, a „Cofnij” linii ciągu przywraca blok – potem „Przedłuż” działa. Przykład: Analiza 10:00–10:30,
  Raport od 10:30, pisanie do 10:29 – o 10:30 Analiza skończona, Raport biegnie; bez wejścia od 10:27 – „Dalej?” jak dotąd.
- Gdy aplikacja była zamknięta albo się zawiesiła przy biegnącym bloku, przy starcie zadaje te same pytania, z odpowiedzią „skończył się przy wyłączeniu” jako pierwszą.
- **Użycie komputera** to ciąg wejścia trwający co najmniej 30 s: co 5 s sprawdzana jest bezczynność systemu, próbka z
  bezczynnością poniżej 5 s jest wejściem (wejście to to, co Windows liczy jako aktywność: mysz, klawiatura, dotyk,
  pióro, także program symulujący ruch myszy; pad do gier nie), a próbki z przerwami do 15 s łączą się w jeden ciąg. Nie
  liczy się obsługa samej aplikacji: czas, gdy okno główne albo panel ikony ma fokus, i 10 s wokół kliknięcia w pasek
  pulpitu albo w ikonę. Użycie komputera decyduje o pierwszym bloku pracy i blokach „do potwierdzenia” (o późnym
  wstaniu – przesunięcie pierwszego bloku dnia, D488),
  a o nadgodzinach i końcu bloku bez zobaczonego „Dalej?” decyduje wejście (próg bezczynności, D231); samo nigdy nie
  odbiera regeneracji, poza czasem do wyjaśnienia po projekcie (do pierwszej przerwy od 30 min, Model dnia, D250, D281;
  po bloku pracy wstępnie odpoczynek, a przy zamrożeniu bez odpowiedzi odpoczynek, D262, D265). Pierwsze użycie
  komputera w dniu to pierwsze użycie po najpóźniejszej z trzech chwil: końcu ostatniej przerwy w użyciu na wszystkich
  komputerach, która trwała co najmniej 3 h i zaczęła się przed pobudką, godzinie 1 h przed pobudką (nie wcześniej niż
  04:00) i końcu bloku poprzedniego dnia trwającego przez 04:00. Nocne kodowanie po 04:00 nie jest więc pierwszym
  użyciem, a noc bez takiej przerwy liczy pierwsze użycie od godziny 1 h przed pobudką. Gdy po pierwszym użyciu zacznie
  się jeszcze taka przerwa (np. krótkie użycie o 05:10, potem sen do 09:00), pierwsze użycie przesuwa się na później, a
  części „do potwierdzenia” liczą się raz od nowa (późne wstanie nie zależy od pierwszego użycia, D488). Tej samej
  definicji używa okno korekty. Każdy
  komputer dopisuje do logu dnia przerwy w wejściu od 2 min (każde wejście, także w aplikacji, z ostatnim wejściem poza
  aplikacją przed przerwą) i przerwy w użyciu od 2 min (według definicji wyżej): przerwę zapisuje, gdy dojdzie do 2 min,
  a zamyka przy następnym wejściu albo użyciu, a przerwę przez 04:00 dzieli między oba dni. Dopisuje też odcinki
  obserwacji („obserwacja od” przy starcie i wybudzeniu, „do” przy wyjściu i uśpieniu, a po awarii przy następnym
  starcie z ostatniego lokalnego znacznika życia) i co 5 min wpis „obserwacja trwa”: otwarty odcinek liczy się tylko do
  ostatniego takiego wpisu, a dalej czas jest nieznany i liczy się jak brak wejścia; czas poza odcinkami nigdy nie jest
  wejściem ani użyciem. Reguły, które potrzebują wejścia albo użycia na innych komputerach (czas do wyjaśnienia,
  pierwsze użycie dnia, bezczynność nadgodzin i koniec bloku progiem bezczynności, koniec sesji przy ostatnim wejściu,
  końce bloków „poza komputerem” przy pierwszym użyciu, limitem i o porze snu, końce i odliczenia przy nieobecności
  (D256, D260), minięcie twardego końca przy pierwszym wejściu, czasy sesji potwierdzonej po fakcie, przeliczenia i
  zamrażanie), czytają w tych regułach te zapisy, a nie stan obecności; symulator E1 sprawdza komputer wyłączony przy
  wstrzymanej synchronizacji, laptop uśpiony w torbie z działającą aplikacją, awarię i używanie tylko okna aplikacji.
- **Obecność przy komputerze** to każde wejście, także w oknach aplikacji i w widgecie. Decyduje o tym, który komputer prowadzi, i o dniu bez obecności (Model dnia); każdy komputer zapisuje w logu dnia zdarzenie „pierwsza obecność dnia”. Telefon nie daje obecności przy komputerze, ale Twoje działanie w aplikacji na nim (dotknięcie, kliknięcie, zmiana – nie samo otwarcie) jest obecnością w dniu: przy pierwszym w dniu telefon zapisuje to samo zdarzenie. Liczy się do dnia bez obecności, okna korekty i jako pierwsze użycie dla „Reakcji na rezerwę”, nie do energii, regeneracji z używania komputera ani ciągu przy komputerze (D822, D825).
- Blokadę ekranu aplikacja odczytuje z systemu przy starcie i przy każdym sprawdzeniu, bo zdarzenie blokady nie przychodzi, gdy ekran był zablokowany już przed startem. Włączony wygaszacz ekranu system zgłasza tak samo jak blokadę.
- Pyta tylko komputer prowadzący; wyjątkiem jest cicha kopia pytania: od razu na komputerze dźwięku i na komputerze z obecnością, gdy przy prowadzącym przez 2 min nie było obecności (rozdział Dane).

**Terminy**

- Wszystkie terminy liczy proces główny aplikacji jako godziny bezwzględne: ostrzeżenia, koniec sesji, propozycje po 90 min, woda, przypomnienia, kopia zapasowa i zamrażanie dni.
- Proces główny ustawia dokładny zegar na najbliższy termin i dodatkowo sprawdza wszystko co 15 s, nigdy w ukrytym
  oknie. Przerwa ponad 45 s między sprawdzeniami na którymkolwiek zegarze to uśpienie; rozjazd zegara ściennego i
  monotonicznego bez takiej przerwy to zmiana zegara. Aplikacja słucha też zdarzeń uśpienia, wybudzenia, blokady i
  odblokowania, ale na nich nie polega. Przy każdym sprawdzeniu porównuje czasy modyfikacji plików obecności i logów
  otwartych dni, więc zmiany z innych komputerów widzi najpóźniej po 15 s, także gdy nie przyjdzie zdarzenie obserwatora
  plików. Zdarzenie obserwatora odświeża tylko dotknięty podfolder (w FI pełne skanowanie trwało 1–6 s); zdarzenie bez
  nazwy pliku (przepełniony bufor obserwatora, np. przy pierwszej synchronizacji drugiego komputera) wywołuje pełne
  skanowanie w procesie pomocniczym; naraz biegnie najwyżej jedno, a zdarzenia w tym czasie dają najwyżej jedno
  czekające, jak w FI. Czasy porównuje tylko na różność, bo OneDrive ustawia je według zegara drugiego komputera.
- Ukryte okno główne zatrzymuje swoje odliczanie i animacje; terminy liczy tylko proces główny.
- O 04:00 i po wybudzeniu proces główny ogłasza zmianę dnia. Widoki „dziś” przechodzą na nowy dzień, poza dniem biegnącego bloku, który zostaje z informacją. Formularze biorą „teraz” w chwili otwarcia.
- Silnik przelicza stan na zdarzenia i raz na minutę; co sekundę odświeża się tylko odliczanie.
- Okno główne czyta dane od nowa na każdy sygnał zmiany z procesu głównego i po każdym swoim zapisie (edycja planu, kliknięcie timera z panelu
  albo menu – nie czeka na sygnał). Nieudany odczyt dnia (plik chwilowo zajęty, np. przez OneDrive tuż po zapisie) ponawia po 1 s i po 3 s,
  póki widok go potrzebuje (1.43.0). Proces główny wpisuje do logu ponowiony odczyt dnia i sprawdzenie zmian dla okien dłuższe niż 2 s (bez
  danych dnia).
- Proces główny nigdy nie blokuje się dłużej niż na około 50 ms: nadrabianie wielu dni, zamrażanie, kopia ZIP i eksport
  CSV biegną w osobnym procesie pomocniczym Electrona, a kliknięcie w widget jest potwierdzane, zanim cokolwiek się
  przelicza. Proces pomocniczy nie zapisuje rekordów danych, robi to proces główny, a własne pliki wynikowe (ZIP, CSV)
  zapisuje przez plik tymczasowy i zmianę nazwy; ma limit czasu, po awarii albo zawieszeniu startuje ponownie z wpisem w
  logu, dostaje tę samą wielkość puli wątków i jest przerywany przy wyjściu.
- Lokalny znacznik życia w danych aplikacji na tym komputerze (nie na OneDrive) co 30 s (zapis przez plik tymczasowy
  z fsync i zmianą nazwy – po twardym resecie zostaje stary albo nowy plik, nigdy pusty; znacznik, który jest, ale nie da
  się go odczytać, daje „nieznane”, nie „pierwsze uruchomienie”, T542) pozwala po starcie odróżnić
  awarię od zwykłego zamknięcia: awarią jest koniec bez ważnego zapisu zamknięcia w tej samej sesji logowania albo nowy
  zrzut awarii procesu głównego (crashReporter bez wysyłania; zrzut liczy się tylko z adnotacją process\_type „browser”,
  bo w tym samym folderze lądują zrzuty renderera i GPU). Tę samą sesję logowania rozpoznaje ulotny klucz rejestru
  użytkownika z identyfikatorem uruchomienia aplikacji i LogonId, który pomocnik zakłada przy starcie aplikacji i który
  znika przy wylogowaniu i ponownym starcie, także przy szybkim uruchamianiu Windows; bez pomocnika koniec bez zapisu
  zamknięcia nie jest awarią (wtedy także zamknięcie w Menedżerze zadań nie jest rozpoznawane). Zapis zamknięcia jest
  ważny tylko wtedy, gdy po nim nie ma już znacznika życia (wylogowanie anulowane). Zamknięcie aplikacji w Menedżerze
  zadań jest awarią (D181). Nie są nią zamknięcia przez instalator: skrypt instalatora (customCheckAppRunning, zamiast
  standardowego zamykania) zapisuje znacznik „zamknięte przez instalator” z czasem tylko wtedy, gdy znajdzie działającą
  aplikację, tuż przed jej zamknięciem, a znacznik liczy się tylko, gdy jego czas wypada w ostatnim oknie znacznika
  życia; a aplikacja przed startem instalatora albo pomocnika instalacji zapisuje zamknięcie, a pomocnik czeka na koniec
  jej procesu. Skrypt najpierw prosi aplikację o zamknięcie (taskkill bez /F – WM\_CLOSE do ukrytych okien procesu
  głównego), czeka do 15 s (nie krócej niż jej własne wyjście; przy samych procesach pomocniczych 2 s) na koniec
  wszystkich procesów spod folderu instalacji i dopiero potem zabija to, co zostało; gdy coś nadal działa, przed
  komunikatem „Nie można zamknąć” zapisuje ich listę (nazwa, PID, rodzic, start, wiersz poleceń – bez nazwy konta)
  w `logs\installer-check.log`. Aplikacja zamknięta tak przez instalator nie instaluje przy tym wyjściu pobranej wersji,
  a jej zapis zamknięcia mówi „installer” (T541). Awaria po ważnym zapisie zamknięcia (w trakcie zamykania) trafia tylko do lokalnego logu, nie do awarii
  wersji w obecności, więc nie wstrzymuje innych komputerów.

**Widget**

- Aplikacja nigdy nie pokazuje niczego nad oknami innych aplikacji (D229): żadne jej okno, także pomocnika i strażnika,
  nie jest zawsze na wierzchu i nie wychodzi samo przed inne okna; wyjątkiem są tylko powiadomienia Windows (D230) i
  okna, które otwierasz kliknięciem. Drugi wyjątek wybierasz sam na każdym komputerze (D291): „Zawsze na wierzchu” –
  wyłączone (domyślnie; wtedy obowiązuje wszystko poniżej), pasek pulpitu albo pasek pulpitu i panel ikony (panel
  zostaje wtedy na wierzchu, dopóki go nie zamkniesz); nad oknem na pełnym ekranie pasek się chowa i wraca po wyjściu z
  niego, a pasek dalej nie zabiera fokusu i nie aktywuje się po kliknięciu. Szczegóły (pomocnik i kolejność okien w tym
  trybie, testy CI) ustala E4b. „Widget” to w tej specyfikacji pasek i ikona: tę samą treść (pasek) widać u góry okna
  głównego, w panelu ikony i na pasku pulpitu. Ikona aplikacji w obszarze powiadomień przy zegarze ma kolor paska (klasa
  bloku na pierwszym planie, kolor rezerwy, ocieplenie przy 15 min i stopień przy 5 i 0 min), kropkę tylko wtedy, gdy
  bez Twojego kliknięcia coś stoi („Zacznij · Odwołaj”, „Zacznij · Zaparkuj”, „Wznów · Zaparkuj”, „Dalej?”, „Koniec
  pracy?”, przerwana sesja, która trzyma tryb sesji (D252), prośba po „jeszcze trwa” do „Koniec” (D247), koszt po
  pierwszym kliknięciu czekający 10 s na drugie, propozycja przerwy; D240), osobny mały znak kropli (innego kształtu niż
  kropka, czytelny przy 16 px), gdy czeka ikona wody, i podpowiedź z blokiem, czasem do końca i następnym blokiem
  stałym; linie informacyjne (także pytanie o przekroczenie i koszt bloku stałego z „Potwierdź”, bo blok i tak biegnie),
  linie poprawek („popraw”, „Cofnij”, „Przywróć”, „Odwołaj”, „Zacznij jeszcze raz”, „Nie przedłużono · Przedłuż”),
  pytanie po powrocie (ma już domyślny koniec), pytanie o nieobecność i o blok przerwany zamknięciem aplikacji (mają
  domyślną odpowiedź z „popraw”, D252) i lista „zrobione automatycznie” niczego na ikonie nie zapalają (D232, D240).
  Proces główny rysuje ją jako plik .ico z rozmiarami 16, 20, 24, 28 i 32 px (skale 100–200%) dla każdego stanu, bo
  ikona zasobnika z obrazu PNG używa tylko rozmiaru podstawowego. Kliknięcie ikony albo powiadomienia otwiera przy
  ikonie panel ikony – „pilot” aplikacji (D564): nagłówek „Regulated Day” z „×”, pasek jak w oknie i na pulpicie, stopka „↗ Otwórz okno główne · ▣ Pasek pulpitu: pokaż / schowaj · ⏻ Zakończ aplikację” (według Twojego wyboru, nie tego, co widać: pasek włączony i nieschowany „×” – „schowaj”, które chowa go jak jego „×”, także gdy chwilowo ukrywa go „Odcinam się”, brak pomocnika albo pełny ekran; inaczej „pokaż”: schowany pokazuje znowu, wyłączony w ustawieniach włącza na tym komputerze); ponownie otwarty panel nie pokazuje niczego rozwiniętego sprzed schowania (także panelu wariantów otwartego w nim), a otwarty i poproszony jeszcze raz (kliknięcie powiadomienia) niczego nie zwija (gdy położenia ikony nie da się odczytać, także gdy Windows poda pusty prostokąt albo
  prostokąt poza paskiem zadań, przy kursorze, zawsze w obszarze roboczym ekranu), który znika przy zmianie okna na
  pierwszym planie, także po kliknięciu gdzie indziej (poza oknami powłoki: paskiem zadań, strzałką ukrytych ikon i
  oknem powiadomień, i poza pierwszymi 500 ms po otwarciu; sama utrata fokusu panelu zamyka go tylko wtedy, gdy pomocnik
  nie działa, i też nie w pierwszych 500 ms), po kliknięciu ikony przy otwartym panelu, po Esc, po „×” w jego
  nagłówku (aplikacja działa dalej w zasobniku; „×” z Shift kończy aplikację jak „Zakończ aplikację” w menu, D558) albo po 60 s bez
  dotknięcia, liczonych tylko wtedy, gdy kursor jest poza panelem, a warianty ani długości „Przedłuż” nie są rozwinięte
  i nigdy nie otwiera się sam (kliknięcie ikony tuż po takim zamknięciu go nie otwiera ponownie); prawy przycisk
  pokazuje menu zasobnika („Otwórz okno główne”, „Pasek pulpitu” i „Zakończ aplikację” – te same nazwy co w stopce panelu, D564; „Pasek pulpitu” jest zawsze, także przy pasku wyłączonym w ustawieniach i po nieudanym położeniu, z ptaszkiem według Twojego wyboru jak „schowaj” w stopce – zaznaczony chowa pasek jak jego „×”, niezaznaczony pokazuje schowany, a wyłączony włącza na tym komputerze, D564 P16), a dwuklik ikony zawsze otwiera okno główne (D559). Kliknięcie w wolne pole panelu (poza przyciskiem, polem, linkiem, etykietą, nagłówkiem i stopką; nie drugie kliknięcie dwukliku zaczętego na przycisku; nie przy rozwiniętym
  elemencie ani koszcie do potwierdzenia) otwiera okno główne (D558). Dwuklik w panelu gdziekolwiek poza przyciskiem i polem otwiera okno główne zawsze, także przy rozwiniętym elemencie (D559). Dwuklik w przycisk paska (w oknie, panelu i na pulpicie) działa raz: drugie kliknięcie dwukliku nic nie robi, także na innym przycisku, który stanął na miejscu pierwszego; kroki ±5 min liczą każde kliknięcie (D564). Pasek pulpitu ma 504 px przy 100% (480 px treści i 24 px po prawej na „↗” i „×”): „↗” u góry otwiera okno główne jednym kliknięciem (D564), „×” pod nim chowa pasek (aplikacja działa w zasobniku) do „Pasek pulpitu” w menu ikony, „pokaż” w panelu, włączenia paska albo wyboru jego miejsca w ustawieniach albo kolejnego uruchomienia; pasek schowany „×” nie jest „włączony”: panel ikony i ustawienia mówią „Pasek pulpitu schowany · Pokaż pasek” (jedno kliknięcie go pokazuje), przełącznik w ustawieniach – „schowany”, a jedno jego kliknięcie (dwuklik działa raz) albo wybór miejsca paska – w ustawieniach i rogu w kreatorze – pokazuje pasek (w nowym miejscu; wyłączony zostaje wyłączony, a samo zakończenie kreatora „×” nie zdejmuje, D564 P16); „×” z Shift kończy aplikację jak „Zakończ aplikację” (D559). Pojedyncze kliknięcie w wolne miejsce paska pulpitu nic nie robi (D564 P14). Przełącznik „Pasek wraca z oknem głównym” (na tym komputerze, domyślnie włączony) pokazuje pasek schowany „×” znowu po minimalizacji i po zamknięciu okna głównego; dwuklik w wolne miejsce paska pulpitu (poza przyciskiem, polem, linkiem, etykietą i uchwytem; wciśnięcie zaczęte na przycisku się nie liczy) otwiera okno główne (D560). Pasek pulpitu to okno narzędziowe bez aktywacji, bez miejsca na pasku zadań i w Alt+Tab, z
  nieprzezroczystym tłem, które leży pod innymi oknami: widać je tylko tam, gdzie nic go nie zasłania, samo nigdy nie
  zmienia kolejności okien, pokazywane jest zawsze bez aktywacji, a jego przyciski działają na puszczenie przycisku
  myszy, więc kliknięcie go nie aktywuje (domyślnie włączone, do wyłączenia na każdym komputerze; zachowanie przy „Pokaż
  pulpit” i na pulpitach wirtualnych ustala próba w E0, a gdy okno wtedy znika, ograniczenie jest opisane w aplikacji).
  Gdy reguła mówi, że widget jest ukryty, pasek pulpitu znika, a ikona jest szara, bez kroków koloru i bez kropki; lewe
  kliknięcie otwiera wtedy panel tylko z linią stanu („Zajęcia do 15:00”, „Odcinam się od 15:10 · Wracam”, „Prośba ▸”,
  „Prośba: <osoba> · Koniec”, gdy prośba trwa) i z pytaniem, które czeka (np. „Zajęcia skończyły się wcześniej?”
  na komputerze, na którym użyto komputera, bez kropki, D240), a przy pasku schowanym „×” także z linią „Pasek pulpitu schowany · Pokaż po „Wracam”” (zdejmuje „×” od razu, pasek wraca po „Wracam”, D564 P16). Pasek pulpitu przy każdym pokazaniu pomocnik kładzie tuż
  nad pulpitem, pod wszystkimi oknami, zanim się pokaże (SetWindowPos wywołane synchronicznie, bez SWP\_ASYNCWINDOWPOS,
  w osobnym wątku z limitem 2 s, wprost nad najwyższym oknem pulpitu – Progman, WorkerW z ikonami pulpitu
  (SHELLDLL\_DefView) albo widoczne, nieukryte przez system WorkerW z powierzchnią, które nachodzi na pasek; ukryte okna
  WorkerW Eksploratora, także na szczycie kolejności, i okna innych programów z SHELLDLL\_DefView (okno pliku) nie są
  oknem pulpitu (D229, T540) – a nie na
  samo dno; potwierdzenie dopiero po sprawdzeniu migawki kolejności okien z EnumWindows: potwierdzony jest pasek, pod
  którym leżą wszystkie okna pulpitu najwyższego poziomu (Progman, WorkerW i okno z SHELLDLL\_DefView), a nie leży żadne
  inne widoczne, nieukryte przez system (DWMWA\_CLOAKED) i niezminimalizowane okno nachodzące na niego). Okna pod
  najniższym oknem pulpitu nigdy się nie liczą, okna pulpitu daleko od paska nie muszą leżeć pod nim, a okna pod
  widocznym oknem pulpitu, które zakrywa cały pasek, się nie liczą („Pokaż pulpit”: na pierwszym planie pulpit, pasek
  zadań, Start albo program uruchomiony nad pulpitem) – chyba że okno pierwszego planu spoza pulpitu leży pod nim
  (przezroczyste okno pulpitu): wtedy pasek nigdy nie leży nad pokazanym oknem nachodzącym na niego, a gdy nad nim
  zostaje okno pulpitu, próby kończą się komunikatem, a nie paskiem nad oknami. Gdy okno pulpitu leży nad widocznymi oknami spoza
  pulpitu, a na pierwszym planie jest okno pulpitu (Progman albo WorkerW; „Pokaż pulpit”), pomocnik nie rusza paska i
  nie liczy próby, tylko sprawdza ponownie, gdy pulpit wróci na swoje miejsce, a sam pasek liczy się wtedy jak okno pod
  pulpitem, więc nie trafia na wierzch także przy wszystkich oknach zminimalizowanych; gdy na pierwszym planie jest
  zwykłe okno, a okno pulpitu wciąż leży nad paskiem (np. przez program tapet), działają zwykłe próby z komunikatem po
  ostatniej; E0 zapisuje, czy pasek widać w czasie „Pokaż pulpit”, a aplikacja opisuje wynik. Pomocnik sprawdza to w
  osobnym wątku z pętlą komunikatów (funkcja zwrotna zdarzeń jest trzymana w polu statycznym, bo inaczej zbiera ją
  odśmiecanie pamięci i pomocnik pada) po zdarzeniach okien (zmiana okna na pierwszym planie, minimalizacja, pokazanie i
  ukrycie, ukrycie przez system, koniec przeciągania; zebrane w 200 ms), co 1 s i po restarcie Eksploratora (zmiana okna
  powłoki), a kładzie pasek ponownie tylko wtedy, gdy sprawdzenie nie wychodzi, najwyżej 3 razy w 10 s (gdy nie ma okna
  powłoki, np. w czasie restartu Eksploratora, czeka i nie liczy próby); potem pasek się chowa z komunikatem „Paska
  pulpitu nie udało się położyć pod oknami (inny program trzyma okno na dole)” tylko w panelu ikony, oknie głównym i
  ustawieniach, bez powiadomienia, z przyciskiem „Pokaż pasek”, i próbuje ponownie sam co 5 min (D341) oraz przy zmianie
  okna powłoki, zmianie ekranów, odblokowaniu ekranu, wybudzeniu i następnym pokazaniu, najwyżej raz na 5 min (przycisk
  działa zawsze, D270); po nieudanych próbach pomocnik zapisuje w swoim logu 8 górnych okien (klasa, program, widoczność,
  prostokąt – bez tytułów), w jednym ciągu niepowodzeń tylko wtedy, gdy się zmieniły. E0 sprawdza to także z pokazem slajdów tapety. Bez potwierdzenia pasek pulpitu zostaje ukryty, a ustawienia
  pokazują osobno „Pasek pulpitu ukryty: pomocnik nie działa” albo „Paska pulpitu nie udało się położyć pod oknami”.
  Aplikacja zmienia ten pasek tylko przez jedną funkcję, która zna showInactive, hide, setBounds i setContentProtection
  (zmienia tylko widoczność na nagraniach, nie kolejność okien), i nigdy nie wywołuje na nim focus, blur, setFocusable,
  moveTop, moveAbove, show, restore, setAlwaysOnTop (także z false) ani setParentWindow, bo każde z nich podnosi okno
  albo aktywuje inne; pasek powstaje bez możliwości maksymalizacji, minimalizacji i zmiany rozmiaru, bo okno
  zmaksymalizowane albo przyciągnięte do krawędzi Windows pokazuje z podniesieniem, a okno zminimalizowane przez Win+M
  Windows przywraca z podniesieniem. Pasek pulpitu nie ma podpowiedzi (atrybut title), list rozwijanych, systemowych
  wyborów daty ani koloru, menu kontekstowego ani okien dialogowych, bo każde z nich jest osobnym oknem Chromium na
  wierzchu; podpowiedzi rysuje w sobie albo są tylko w panelu ikony, a CI i E0 najeżdżają prawdziwym kursorem
  (SendInput) na każdy przycisk paska i sprawdzają, że nie powstaje nowe okno, a kolejność okien się nie zmienia, z
  próbą kontrolną: pasek testowy z jednym atrybutem title musi dać nowe okno; CI odrzuca też title (także element title
  w SVG), select, pola daty i koloru oraz alert, confirm i prompt w komponentach paska, a preload paska usuwa atrybuty
  title i ustawia pusty tekst węzła wewnątrz elementów title przez nodeValue (nie usuwa elementów ani węzła przez
  textContent, bo React przy następnej zmianie by się wywrócił). Okno postępu nocnej instalacji kładzie tak samo
  pomocnik instalacji, zanim je pokaże bez aktywacji, a po wyjściu i „Zainstaluj teraz” jest ono oknem otwartym Twoim
  kliknięciem (rozdział Dane). Strażnik przy starcie z autostartu jest tylko ikoną, a jego okna po starcie ręcznym albo
  po kliknięciu jego ikony są oknami otwartymi kliknięciem, z przyciskiem na pasku zadań. CI sprawdza kolejność okien,
  nie tylko fokus, a E0 powtarza wiele razy kliknięcia ikony i powiadomienia. Windows 11 chowa nowe ikony pod strzałką,
  więc kreator jednym przyciskiem otwiera ustawienia paska zadań z prośbą o pokazanie ikony; aplikacja sama tego nie
  zmienia (D72). Proces główny ustawia ikonę ponownie po restarcie Eksploratora i po zmianie ekranów. Domyślnie panel
  ikony i pasek pulpitu nie pojawiają się na nagraniach i udostępnianiu ekranu (przed Windows 10 2004 są tam czarnym
  prostokątem, co mówi opis ustawienia); dla każdego komputera można to wyłączyć, np. do zrzutu ekranu z błędem.
- Pasek pokazuje aktywny blok, odliczanie, bloki w tle (z przyciskami „Skończyłem: <nazwa>”, D680, i „Przedłuż”), stan energii, ikonę wody, znacznik wariantów i listę „zrobione automatycznie” oraz przyciski: Dalej, Pauza, Przedłuż, Koniec pracy („Kończę pracę na dziś” w „⋯”, D960), „Skończyłem: <nazwa>” bloku na pierwszym planie (D666), sygnały, ocena względna, „Mniej pytań” albo „Jest lepiej”, + Prośba, Zrobione teraz, Pilne i Odcinam się.
- W widgecie wszystko wybiera się kliknięciem: przyciski osób, gotowe długości i kroki ±5 min (przy „Przedłuż” ±15 min). Gdy trzeba coś wpisać (nowa osoba, notatka), poza trybami ciszy otwiera się okno główne, a w trybach ciszy wpis czeka jako „do uzupełnienia”.
- Panel wariantów rozwija pasek w obrębie obszaru roboczego ekranu: w panelu ikony w stronę środka ekranu, na pasku pulpitu w górę, a gdy pasek stoi u góry, w dół.
- Ostrzeżenia 15 · 5 · 0 min przed końcem bloku i przed startem bloku stałego są wizualne: przy 15 min ociepla się kolor, przy 5 i 0 min pasek i ikona zmieniają kolor o stopień, bez ruchu (D225; pulsowanie paska można włączyć w ustawieniach, a przy wyłączonych animacjach zostaje sam kolor). Dźwięk jest domyślnie wyłączony; po włączeniu gra cicho tylko przy 5 i 0 min.
- Odliczanie bloku elastycznego biegnie od chwili, w której zaczął albo wznowił bieg (kliknięcie, powrót), nie od pełnej minuty, od której blok liczy dzień (T412): blok 15 min zaczęty o 10:46:32 liczy się w dniu od 10:47, a pasek odlicza od 15:00 do 11:01:32. Z tej samej chwili są ostrzeżenia 15 · 5 · 0 min, pulsowanie i dźwięk, a „Dalej?” pasek pokazuje dopiero przy 0:00 (E4a.1); blok stały kończy się z końcem swojego okna.
- Dźwięki gra ukryte okno dźwięku, które nigdy się nie pokazuje; działa bez blokady autoodtwarzania, także po przeładowaniu okna bez kliknięcia. Przed każdym dźwiękiem okno wznawia odtwarzanie, bo po uśpieniu albo zmianie urządzenia wyjścia bywa ono zatrzymane.
- **Pomocnik:** mały program C# budowany w CI i dołączony do instalatora (bez modułów natywnych Node). Odczytuje stan
  powiadomień (wspólny dla całej sesji Windows; decyduje o ponownym wysłaniu wstrzymanego powiadomienia i o nocnej
  instalacji, ale nie o tym, czy coś zobaczyłeś; stan „aplikacja ze Sklepu” liczy się tylko wtedy, gdy okno na pierwszym
  planie zakrywa cały monitor, a pomocnik ma świadomość DPI PerMonitorV2, więc prostokąty okna i monitora mają te same
  jednostki), proces OneDrive w bieżącej sesji i atrybuty przypięcia folderu, śledzi oszczędzanie baterii (powiadomienie
  GUID\_POWER\_SAVING\_STATUS, a w Windows 11 24H2 także GUID\_ENERGY\_SAVER\_STATUS, którego nieudana rejestracja na
  starszym Windows nie jest awarią, bo Electron nie ma takiego zdarzenia), trzyma żądania zasilania systemu i wykonania
  dla blokady usypiania (rozdział Bloki), a okno postępu instalacji i żądanie zasilania w jej czasie, żeby system się
  nie uśpił (zamknięcie pokrywy laptopa i tak go usypia), należą do właściciela instalacji: pomocnika instalacji,
  osobnego programu startowanego przed instalatorem, a przy starcie Windows strażnika (rozdział Dane). Kroki, których
  Node bez modułów natywnych nie zrobi (nazwa programu i czas startu procesu przed jego zamknięciem, zapis i usunięcie
  wpisu Run strażnika bez zmiany StartupApproved, stan autostartu, nowoczesny tryb wstrzymania, zasilanie z sieci,
  oszczędzanie baterii i ustawienia blokady po zgaśnięciu ekranu (D220)), robi strażnik w osobnych trybach, które
  wypisują jeden wiersz JSON (każdy wyjątek w takim trybie daje wiersz {"ok": false} i nigdy nie uruchamia nowego
  strażnika); aplikacja nigdy nie czyta tekstu z narzędzi systemowych (tasklist, reg, powercfg), bo zależy on od języka
  Windows. Startuje jako proces potomny z folderem roboczym w danych aplikacji, wysyła stan liniami JSON i sygnał życia,
  a po awarii startuje ponownie po 5 s, potem coraz rzadziej, do 5 min. Po 3 awariach w 10 min jest „niedostępny”:
  powiadomienia uznaje się wtedy za przyjęte przez Windows, a nocna instalacja się nie odbywa. Aktualizacja przy wyjściu
  i „Zainstaluj teraz” działają wtedy ścieżką z FI: instalator startuje odłączony z parametrami „--updated /S”, a
  „--force-run” dostaje tylko przy „Zainstaluj teraz”, bo tylko ono uruchamia aplikację ponownie (jak installerArgs w
  FI), nowa wersja sprawdza plik „uruchomiono wersję X” przy następnym starcie, a ustawienia pokazują przyczynę; ta
  ścieżka nie ma właściciela zadania ani żądania zasilania i nie dopisuje wpisu autostartu strażnika, co ustawienia
  mówią, ale ma okno stanu („Instaluję X…”, przy „Zainstaluj teraz” po 180 s bez pliku „uruchomiono wersję X” z
  identyfikatorem tej próby „Uruchom ręcznie”, które pokazuje się dopiero, gdy instalator już nie żyje (koniec procesu
  albo 10 min czuwania), a wcześniej okno mówi „Instalator jeszcze działa”; sukcesem jest ten plik, nigdy pojawienie się
  okna, a przy wyjściu okno zamyka się po końcu instalatora): skrypt bez pomocnika C# czeka na koniec procesu aplikacji
  i dopiero wtedy pokazuje okno WPF bez aktywacji (ShowActivated false), nie zawsze na wierzchu, z przyciskiem na pasku
  zadań, jako okno otwarte Twoim kliknięciem (D257); okna stanu z FI nie kopiuje, bo jest zawsze na wierzchu, zabiera
  fokus i nie ma przycisku, a gdy okna nie da się pokazać (np. w trybie ograniczonego języka PowerShell), skrypt działa
  dalej bez niego, jak w FI. Przed startem instalatora aplikacja zapisuje plik zadania ze stanem „FI”, a po starcie
  dopisuje identyfikator procesu instalatora; instalator żyje, gdy proces o tym identyfikatorze istnieje, a plik
  instalatora w update\\\<X> nie daje się otworzyć do zapisu (otwieranie tylko do odczytu i zapisu, bez obcinania); stan
  „FI” bez identyfikatora, młodszy niż 60 s, liczy się jak żywy instalator, a żywy instalator liczy się najwyżej 10 min
  czuwania od zapisu pliku zadania, potem jak martwy. Start w tym czasie rozstrzyga sekwencja startu (rozdział Dane):
  przy żywym instalatorze starsza wersja i wersja X bez „--updated” kończą się w ciągu 1 s, bez dotykania folderu
  instalacji, a inaczej wersja nowsza niż X kończy zadanie bez porównania z manifestem X, a wersja X tylko przy
  rozmiarach plików zgodnych z manifestem. CI sprawdza tę ścieżkę z usuniętym pomocnikiem i strażnikiem: po „Zainstaluj
  teraz” działa X bez banera, a przycisk okna stanu na pasku zadań test szuka po tytule okna albo po słowie „PowerShell”
  (przy łączeniu przycisków nazwą jest opis programu „Windows PowerShell”, który nie ma wspólnego słowa z tytułem).
  Pomocnik jest budowany dla .NET Framework 4 (supportedRuntime v4.0, bez wymagania wersji 4.8, bo Windows 10 1809 i
  LTSC 2019 mają 4.7.2), ma wejście i wyjście w UTF-8 i dostaje ścieżki jako JSON; w CI na Linuksie zastępuje go
  podmieniony pomocnik wybierany zmienną RD\_\*.
- Akcje widgetu wykonuje proces główny i zapisuje je jako zdarzenia w logu, więc działają także przy zamkniętym albo uszkodzonym oknie głównym. Podwójne kliknięcie nie tworzy dwóch wpisów. Po awarii pasek pulpitu (pod oknami) i ikona odtwarzają się same, a panel ikony zostaje zamknięty.
- Pasek pulpitu stoi domyślnie w lewym dolnym rogu obszaru roboczego wybranego ekranu (nad paskiem zadań), a kreator
  pyta, czy go chcesz i gdzie. Pozycja jest zapamiętana dla każdego komputera i stosowana ponownie po zmianie ekranów
  albo skalowania. Po odłączeniu monitora okno, także główne, wraca na widoczny ekran. Przy przenoszeniu między
  monitorami o różnej skali proces główny ustawia najpierw położenie, potem rozmiar, i stosuje je ponownie po zmianie
  parametrów ekranu; monitor rozpoznaje po nazwie i granicach, nie po numerze. Skalę interfejsu, jasność i ustawienia
  komputera proces główny stosuje we wszystkich oknach naraz.
- Zamknięcie głównego okna chowa aplikację do zasobnika, a ikona i pasek pulpitu działają dalej. Wyjście z aplikacji zamyka wszystkie okna.

**Cisza**

- **Cisza nocna**, od efektywnej pory snu do pobudki: bez powiadomień, pytań i ikony wody, poza pytaniem „Dalej?”
  biegnącego bloku; widget pokazuje tylko godzinę i biegnący blok z przyciskami Dalej, Przedłuż i Koniec pracy oraz
  „Prośba ▸” (prośbę da się zacząć przed 04:00, D346) i końcówkę sesji do 30 min po jej planowanym końcu („Przedłuż”,
  „Nie przedłużono · Przedłuż”, D227), a ostrzeżenia kolorem i linie „Cofnij” i „Przywróć” z ostatnich 15 min zostają.
  „Odcinam się” jest wtedy w zasobniku. Pytania i propozycje, które czekały na koniec ciszy nocnej, o 04:00 przechodzą
  do rytuału poprzedniego dnia.
- **Tryb sesji** działa, gdy biegnie blok kategorii sesji (także wieczorny), na pierwszym planie albo w tle, a
  także od planowanego startu takiego bloku, dopóki czeka jego pierwsze „Zacznij · Odwołaj”, i po restarcie aplikacji w
  czasie sesji, dopóki czeka pytanie o przerwany blok (rozdział Timer); po „Skończyłem”, po końcu przy ostatnim wejściu
  i o planowanym końcu sesji (z potwierdzonym „Przedłuż”) kończy się od razu, także gdy dalej używasz komputera, a
  „Zacznij jeszcze raz” i „Przedłuż” po planowanym końcu są zwykłymi cichymi liniami (D217, D227). **Tryb zajęć** działa
  w czasie bloku kategorii z trybem zajęć.
- **Tryb „mniej pytań”** to stan dnia na wszystkich komputerach, jak „Odcinam się”. Włączasz go przyciskiem „Mniej
  pytań” albo jednym kliknięciem w propozycji „Włączyć mniej pytań?”. Pasek pokazuje propozycję raz dziennie dla każdego
  rodzaju sygnału przeciążenia (okulary, zatyczki, więcej bujania, drażnią pytania), nigdy, gdy tryb już działa,
  najwyżej jedną naraz, i chowa ją po 15 min bez kliknięcia; sygnał, który przyjdzie, gdy propozycja jest pokazana, albo
  w ciągu 60 min od jej schowania, nie pokazuje nowej propozycji, tylko liczy się jako pokazany; po odpowiedzi „tak” w
  check-inie na „Drażnią mnie pytania i rozmowy?” propozycja jest tylko w samym check-inie. Sam nigdy się nie włącza.
  Kończy go „Jest lepiej” na dowolnym komputerze, a sam kończy się o 04:00. Wycisza wszystkie dźwięki, a pasek pokazuje
  znaczek wyciszonego dźwięku. Komunikat o twardym końcu, propozycja przerwy po 90 min, sugestia samotności, komunikat
  rezerwy, przypomnienie o rytuale i „Koniec pracy?” pokazują się w nim jako cicha ikona w pasku, bez okna. Wyłączenie
  modułu energii nie kończy tego trybu.
- W trybach ciszy (sesja, zajęcia, „mniej pytań”) pasek jest zwarty i przygaszony, bez przezroczystych przerw, a ikona jest ciemniejsza, ale zachowuje kolor, kroki koloru i kropkę; kliknięcie w pasek nigdy nie trafia w okno pod spodem.
- Wiersz bloku pracy (D564 P17, wariant A): „Dalej: <nazwa>” (nazwa bloku, który „Dalej” zacznie; bez takiego – samo „Dalej”, P20), Pauza, Przedłuż, „Skończyłem: <nazwa>” bloku na pierwszym planie (D666), „+ Do Skrzynki” (D961 – jedna nazwa szybkiego zapisu: okienko „Do Skrzynki”, arkusz telefonu, skrót, ustawienia) i „⋯” (D960: bez „Koniec pracy” – w „⋯” stoi „Kończę pracę na dziś”, wiersz bloku zostaje „Skończyłem: <nazwa>”; w ciszy nocnej, bez „⋯”, „Koniec pracy” zostaje w wierszu) – na pasku pulpitu w jednym wierszu przy 100 %, gdy stoi w nim jedna nazwa (za długa skraca się); z „Dalej: <nazwa>” i „Skończyłem: <nazwa>” naraz wiersz może przejść do drugiej linii, a obie nazwy są całe, dopóki mieszczą się w linii (D673, zastępuje tę część P17; pasek rośnie o tę linię). Odcinam się, „Prośba ▸”, „Sygnały ▸” i – gdy na pierwszym planie jest zaczęty i nieskończony blok, także w pauzie (blok, który wznowi „Wznów”), nigdy blok w tle – „Koszt ▸” stoją na początku „⋯” (w ciszy nocnej, bez „⋯”, „Prośba ▸” stoi w wierszu, D346); „Prośba ▸”, „Sygnały ▸” i „Koszt ▸” rozwijają się w miejscu „⋯”, z „‹ Wstecz” na górze – jedno kliknięcie wraca do „⋯” (D984). Pod „Odcinam się” stoi szara linia „Pasek znika, bez pytań, powiadomień i dźwięków; „<nazwa>” pauzuje – do „Wracam”, najdłużej do 04:00” (część o pauzie tylko przy bloku, który Pauza zatrzyma; D984). „Koszt ▸” (D585) to okienko kosztu kafelka dla tego bloku w samym pasku: „Koszt bloku: <nazwa>” (D696 – liczba to koszt całego bloku; mniejsza niż już zużyte oddaje różnicę od razu), głowa · emocje · bodźce · ciało, każda [−] liczba [+] (±1, z Shift ±10 – także na pasku pulpitu, bez fokusu; szybkie kliknięcia liczą się każde, na brzegu −100 i 100 przycisk jest nieaktywny), „Jak podkategoria (…)” / „Jak wariant (…)” / „Jak rutyna (…)” jak na kafelku i „Gotowe”; w pasku okna głównego i w panelu ikony między [−] i [+] jest pole liczby (liczba spoza −100…100 odrzucona z powodem pod polem), pasek pulpitu pola nie ma (D229). Każde kliknięcie zapisuje od razu nowy koszt od tej chwili do końca bloku (zdarzenie `block.cost`, jak zaczęty blok na kafelku – minione minuty po staremu, prognoza od teraz), po kolei, każde nad tym, co już zapisane; blok serii zmienia się tylko w tym dniu, bez pytania o zakres; bez linii „Cofnij” – okienko samo pozwala wrócić. Pod liczbami spoza −5…5 stoi to samo ostrzeżenie o komputerze ze starszą wersją co w okienku kafelka (D568), także na pasku pulpitu. Blok dnia minionego (zaczęty wczoraj, trwający po 04:00 – pasek zostaje na jego dniu) nie ma „Koszt ▸”, jak jego kafelek („Nie zapisano: ten dzień już minął”). Gdy blok w międzyczasie się skończył, przeszedł w tło albo na pierwszy plan wszedł inny, rozwinięcie się zwija, a kliknięcie nic nie zapisuje („Nie zapisano: ten blok nie trwa teraz na pasku”); nieudany zapis mówi powód w pasku i nie rusza kosztu czekającego na „Potwierdź”. Przy pytaniu „Dalej?” wiersz pod nim nie powtarza jego odpowiedzi (C5): bez „Dalej”, „Przedłuż” i – gdy pytanie je ma – „Koniec pracy”; odpowiedź „Dalej” pytania też mówi „Dalej: <nazwa>” (długa nazwa skraca się, „Przedłuż” i „Koniec pracy” pytania zostają w pasku). Uchwyt ⠿ paska pulpitu jest zawsze widoczny, szary (kontrast co najmniej 3:1 przy każdej jasności, D982), „↗” i „×” mają pole 24 × 24 px, a kursor nad „↗”, „×”, ⠿ i „⋯” rysuje w samym pasku, w pierwszej linii, podpowiedź słowami stopki panelu: „Otwórz okno główne”, „Schowaj pasek pulpitu (z Shift – zakończ aplikację)”, „Przeciągnij, żeby przesunąć pasek · dwuklik – okno główne”, „Więcej działań” (bez okna, bez `title` i bez zmiany wysokości, C6, D229, D982). Blok w pauzie, gdy nic nie stoi na pierwszym planie: nagłówek paska mówi „Pauza: <nazwa> · 12 min” (od pauzy, bloku, który wznowi „Wznów”; bez znanej chwili pauzy – samo „Pauza: <nazwa>”) zamiast „Bez bloku”, a „Wznów” stoi raz – w linii „<nazwa> · Wznów · Zaparkuj”; wiersz nie powtarza „Wznów: <nazwa>”, póki ta linia stoi pod nim; gdy czeka w „⋯”, „Wznów: <nazwa>” zostaje w wierszu, a linia w rozwiniętym „⋯” ma tylko „Zaparkuj” – otwarcie „⋯” nie przesuwa wiersza (D983). Po „Dalej”, „Skończyłem” (także bloku w tle, D680), „Koniec pracy” („Kończę pracę na dziś”), „Mniej pytań” albo „Jest lepiej” z „⋯” (D984; kliknięcie, które niczego nie zmienia – tryb już taki, np. przełączony w oknie albo na innym komputerze – nic nie zapisuje i nie daje linii) i sygnale albo ocenie puli z „Sygnały ▸” pasek przez 10 s ma jako pierwszą linię „<akcja> · Cofnij” („Skończono: Pisanie, zaczęto: Raport”, „Koniec pracy”, „Włączono „Mniej pytań””, „Wyłączono „Mniej pytań””, „Sygnał: okulary”, „Głowa: gorzej”; P18, B7; „Cofnij” przy „Mniej pytań” przełącza tryb z powrotem, gdy nikt go w międzyczasie nie zmienił) – „Cofnij” cofa dokładnie to, co zapisało to kliknięcie (także start po „Potwierdź” kosztu „Dalej”), a gdy po kliknięciu coś się zaczęło, skończyła się prośba albo „Odcinam się” albo zmieniło się coś przy jego bloku, mówi „tego już nie cofniesz” i linia znika (chwilowa odmowa – np. log nieczytelny – zostawia linię do ponowienia); nowsze takie kliknięcie zastępuje linię, a „Cofnij” starszej nic nie cofa. Sygnał albo ocena, które jeszcze można cofnąć, nie dają przez te 10 s zarejestrowanego zejścia do rezerwy. Odliczanie zostaje mm:ss (P19). Reszta
  jest w grupach rozwijanych w samym pasku: „Prośba ▸” (D311: „Zrobione teraz:” i „Pilne:” z 3 osobami najczęściej
  proszącymi w ostatnich 28 dniach i „inna…” – poza trybami ciszy otwiera ekran Prośby, w nich zapisuje „osoba: ?”;
  „Pilne” po osobie pyta o szacunek 5 · 15 · 30 · 60 min, ±5, „Zacznij” – w trybach ciszy bez pytania, 15 min; „+ Prośba
  do kolejki” otwiera ekran Prośby), „Sygnały ▸” (sygnały i ocena względna) i „⋯” (bloki w tle ze „Skończyłem: <nazwa>”, D680, i
  „Przedłuż”, „Kończę pracę na dziś” (D960), „Mniej pytań” albo „Jest lepiej”, „Przestaw plan”, lista „zrobione automatycznie”; „Wypite” – zawsze jedną drogą: kropla w wierszu, gdy woda jest należna, inaczej przycisk na końcu „⋯” (po „Przestaw plan”, nigdy obok „Kończę pracę na dziś”; jego miejsce zostaje puste, gdy stoi kropla – nic się nie przesuwa), nigdy oba naraz, a przy wodzie wyłączonej – żadne, D81, D984, D987). Trwająca
  prośba stoi w miejscu bloku: „Pilne · Mama · 0:12 z 30 min · Koniec” albo „Prośba: Ola · 0:04 · Koniec” (D564 P20),
  także prośba sprzed 04:00 w pasku nowego dnia (jej „Koniec” trafia do jej dnia); przerwany blok jest pod nią cichą
  linią („Nauka – pauza, wróci po „Koniec””), bez kropki i bez „Koniec pracy?” do jej końca (D312, T503); żaden blok przerwany przez
  biegnącą prośbę (także wcześniejszą) nie ma linii „Wznów · Zaparkuj”; w „Odcinam
  się” panel ikony ma tę linię z „Koniec” i „Prośba ▸” (D245). Pytanie „Dalej?” ma stałe miejsce na początku paska;
  pozostałe pytania i ciche ikony stoją na końcu, a gdy się nie mieszczą, zbierają się w „⋯” z licznikiem. Szerokość
  paska to mniejsza z wartości: 480 DIP razy skala interfejsu albo szerokość obszaru roboczego minus 16 DIP.
- Nic nie otwiera się samo nad platformą, zajęciami ani żadną inną aplikacją (D229): potwierdzenia są drugim kliknięciem w samym pasku, nigdy osobnym oknem.
- Wyłączenie trybu sesji albo zajęć w ustawieniach komputera oznacza, że w tym czasie widget zachowuje się zwyczajnie.

| Zdarzenie w trybie ciszy | Zachowanie |
| --- | --- |
| Ostrzeżenia końca sesji lub zajęć, start bloku stałego | pasek i ikona; powiadomienie Windows 5 min przed startem według D230, jeśli jest włączone, ale nie w trybie zajęć (D236); dźwięk przy 5 i 0 min tylko w trybie sesji i tylko, jeśli jest włączony |
| Ostrzeżenia innych bloków, rezerwa energii w trybie sesji i zajęć, 15 min do granicy | tylko kolor paska i ikony |
| „Dalej?”, pytanie o przekroczenie w trakcie bloku, koszt przy dwóch kliknięciach, „Wznów · Zaparkuj”, „Koniec pracy o 17:30 · Pracowałem do 18:30”, cicha kopia pytania z innego komputera, „Sesja NY o 14:00 zostaje · Odwołaj”, „Sesja NY czeka do 17:00 · Odwołaj”, „Sesja NY 14:00 · Zacznij · Odwołaj”, „Sesja NY · Zacznij jeszcze raz”, „Zacznij · Zaparkuj”, „Przywróć” przy blokach odwołanych z blokiem stałym, „Nie przedłużono · Przedłuż”, koszt bloku stałego z „Potwierdź”, „Prośba 12 min · popraw”, „Spacer do 18:15 · popraw”, „Projekt 17:30–21:30 bez odpowiedzi · popraw”, pytanie po powrocie z bloku „poza komputerem”, „Drzemka do 14:00 · popraw”, pytanie o sesję przerwaną zamknięciem aplikacji, „Na baterii laptop może zasnąć · podłącz zasilanie”, propozycja „Włączyć mniej pytań?”, ikona wody, lista „zrobione automatycznie”; w trybie „mniej pytań” także znacznik wariantów, twardy koniec, przerwa po 90 min, sugestia samotności, komunikat rezerwy, przypomnienie o rytuale i „Koniec pracy?” | cicho w pasku, bez powiadomienia (kropkę zapalają tylko linie, bez których coś stoi, D240) |
| Nadgodzina bez reakcji | liczona wstępnie, a pytania liczą się od zobaczenia (D231; w bloku pasywnym od zadania, D239), jak poza trybem; po dwóch pytaniach bez odpowiedzi blok kończy się sam, a czas po bloku pracy albo projektu jest do wyjaśnienia (D238, D250); niezobaczone – blok aktywny trwa do progu bezczynności, a używanie komputera po powrocie po bloku pracy albo projektu jest do wyjaśnienia (D271) |
| Przyciski: Dalej, Pauza, Przedłuż, Koniec pracy, Odcinam się, „Skończyłem: <nazwa>”, a w grupach paska „Skończyłem: <nazwa>” bloku w tle, wypite, sygnały, „Mniej pytań” albo „Jest lepiej”, + Prośba z 3 najczęstszymi osobami, Zrobione teraz, Pilne | działają bez otwierania okien; inna osoba to „osoba: ?” |
| Wszystko inne: propozycje, pytania, komunikaty, przypomnienia, ostrzeżenia o kopii, aktualizacja, „Co nowego”, lista problemów, świętowanie | czeka i pokazuje się po końcu trybu w jednym podsumowaniu; o 04:00 nieaktualne propozycje znikają, a rzeczy do uzupełnienia trafiają do rytuału |
| Twardy koniec projektów (przy biegnącym projekcie albo w czasie do wyjaśnienia po projekcie) i propozycja przerwy po 90 min przy biegnącym projekcie w trybie sesji, poza „mniej pytań” (np. gdy sesja czeka na „Zacznij” albo biegnie w tle) | nie czekają: linia w pasku (propozycja przerwy z kropką na ikonie, bez powiadomienia, D234; twardy koniec – „Twardy koniec projektów – regeneracja do snu”, bez przycisków i bez kropki, także przy wyłączonym powiadomieniu, D352), a przy twardym końcu także powiadomienie Windows, jeśli jest włączone (D228, D230); w trybie zajęć oba czekają do jego końca, póki twardy koniec jest aktualny (D355) |

**Odcinam się**

- Jedno kliknięcie w widgecie. Na tym komputerze od razu, a na pozostałych po synchronizacji, jest pełna cisza: widget znika, nie ma pytań, powiadomień, dźwięków ani ikony wody. Komputer, który startuje albo się budzi, trzyma widget ukryty, dopóki się nie ustali (rozdział Dane), jeśli ostatni znany stan to „Odcinam się”; gdy przy ostatniej synchronizacji przy innym komputerze była obecność w ostatnich 10 min, widget do ustalenia jest zwartym paskiem.
- Elastyczny blok na pierwszym planie pauzuje, a po „Wracam” czeka w pasku jako „Wznów · Zaparkuj”; nic nie jest
  parkowane i reszta planu zostaje (D198; granica przesuwa się według D123). Biegnący blok czekający na „Zacznij”
  (sesja) kończy się w chwili kliknięcia (D206); po „Wracam”, gdy według planu jeszcze trwa, pasek pokazuje „Zacznij
  jeszcze raz”, a bloki do nich zakotwiczone czekają jako „Zacznij · Zaparkuj”. Inny
  biegnący blok stały (zajęcia zdalne, na pierwszym planie albo w tle) jest od tej chwili „do potwierdzenia”, a bloki do
  niego zakotwiczone się nie zaczynają; nagrywanie wykładu biegnie dalej. Inne bloki stałe przypadające w tym czasie się
  nie zaczynają i są „do potwierdzenia”; po „Wracam” taki blok, który jeszcze trwa, biegnie od tej chwili, a blok
  czekający na „Zacznij” pokazuje „Zacznij · Odwołaj”, bez czasu do potwierdzenia. Czas do powrotu liczy się jako
  regeneracja, także gdy używasz komputera; nie liczą się tylko bloki stałe, które potem potwierdzisz jako pracę.
  Blokada usypiania jest zwalniana, poza nagrywaniem wykładu; w tym trybie blokada chroni tylko przed uśpieniem systemu,
  a ekran może się wygasić, poza komputerem nagrywającym w czasie wykładu, na którym ekran świeci (D184). W zasobniku
  jest wtedy „Prośba ▸” z 3 najczęstszymi osobami i „Zrobione teraz”, która nie kończy trybu; dopóki taka prośba trwa, w
  zasobniku jest „Koniec prośby”, a bez niego prośba kończy się przy pierwszym użyciu komputera po co najmniej 2 min bez
  wejścia, o efektywnej porze snu albo 60 min po starcie (rozdział Timer); podsumowanie po „Wracam” pokazuje „Prośba 40
  min · popraw” (D245).
- Tryb trwa do kliknięcia „Wracam” w zasobniku albo w oknie głównym, najdłużej do 04:00; wtedy kończy się sam, a nowy dzień zaczyna się normalnie. W zasobniku i w oknie głównym widać cichą linię „Odcinam się od 15:10 · Wracam”. Start bloku z okna głównego w tym trybie pyta „Wracam i zaczynam?”. Po powrocie nic nie pyta; zaległe rzeczy czekają w jednym podsumowaniu, które otwierasz, kiedy chcesz.

**Powiadomienia i dźwięki**

- Zdarzenia: ostrzeżenia bloku, 5 min przed startem bloku czekającego na „Zacznij”, zajęć i dojazdu, pytanie „Dalej?”, start bloku stałego, koniec sesji, propozycja przerwy po 90 min, sugestia samotności, woda, pula na poziomie rezerwy, 15 min do granicy, twardy koniec projektów, pytanie „Koniec pracy?”, przypomnienie o planie porannym i o rytuale, brak kopii zapasowej, gotowa aktualizacja, świętowanie.
- Każde zdarzenie ma własne przełączniki powiadomienia Windows i dźwięku. Domyślnie włączone są tylko powiadomienia 5
  min przed startem bloku czekającego na „Zacznij” (stała sesja, także wieczorna, np. o 19:55; analizy tygodniowej już
  nie ma, D467), zajęć zdalnych i stacjonarnych (nie przed wykładem online, D237) i dojazdu, o twardym końcu
  projektów i o puli na poziomie rezerwy (D230) oraz przypomnienia o planie porannym i o rytuale (jeden przełącznik
  „przypomnienia: plan poranny i rytuał”, D565 P21 – „Plan poranny”); 5-minutowe nie przychodzą w trybie zajęć (D236) ani w czasie zajęć
  stacjonarnych i dojazdu (zjazd). Pozostałe, także świętowanie, i wszystkie dźwięki są wyłączone, a wszystko pokazuje
  pasek (kropka na ikonie według D232); włączony dźwięk ma własną głośność. Start bloku czekającego na „Zacznij”
  domyślnie nie ma powiadomienia: pokazują go kolor i kropka ikony, a „Zacznij · Odwołaj” czeka w pasku. „Cicho w pasku”
  znaczy bez powiadomienia (kropka według D232): dźwięk włączony dla pytań biegnącego bloku gra także w trybie sesji i w
  ciszy nocnej, ale nigdy w „mniej pytań”. Na komputerze nagrywającym w czasie wykładu nie ma powiadomień Windows ani
  dźwięków widgetu; pominięty dźwięk pokazuje znaczek wyciszenia. Ustawienia są osobne na każdym komputerze. Godzina
  przypomnienia nigdy nie wypada w ciszy nocnej. W dniu zjazdu stacjonarnego aplikacja nie gra żadnych dźwięków.
- Powiadamia tylko komputer prowadzący. Każde powiadomienie i pytanie ma stały identyfikator (dzień, reguła, blok, próg)
  zapisany w logu dnia (znacznikiem powiadomienia Windows jest 32-znakowy skrót tego identyfikatora, bo znacznik dłuższy
  niż 64 znaki Windows odrzuca, a grupa ma stałą krótką nazwę z liter i cyfr ASCII), więc pokazuje się raz, także po
  restarcie i po przejęciu przez inny komputer; odpowiedź na jednym komputerze zamyka je na pozostałych. Komunikat albo
  pytanie liczy się jako zobaczone dopiero wtedy, gdy było w otwartym panelu ikony albo w oknie głównym na pierwszym
  planie przy obecności przy tym komputerze (pozycja zebrana w „⋯” dopiero po jego rozwinięciu), albo kliknąłeś jego
  powiadomienie (samo powiadomienie się nie liczy, bo stan powiadomień nie pokazuje „Nie przeszkadzać”, a pasek pulpitu
  też nie, bo mogą go zasłaniać okna, D229); inaczej linia czeka w pasku tam, gdzie jesteś. Powiadomienie, którego
  Windows nie przyjął (stan powiadomień), przychodzi jeszcze raz (z tym samym identyfikatorem, więc zastępuje
  poprzednie; 5-minutowe podaje wtedy godzinę startu, np. „NY o 14:00”), jeden raz, gdy stan znów je przyjmuje i jest
  obecność, ale tylko póki jest aktualne: 5-minutowe do startu bloku, twardy koniec, dopóki biegnie projekt albo trwa
  czas do wyjaśnienia po projekcie, rezerwa, dopóki pula ma kolor rezerwy, a komunikatu nikt nie zobaczył, najdłużej do
  efektywnej pory snu. Zobaczenie decyduje też o odliczaniu pytań „Dalej?” (D231), a kliknięcie w pasek pulpitu liczy
  się jako zobaczenie wszystkiego, co pasek wtedy pokazuje. Zobaczenie zapisuje w logu dnia komputer, na którym je widać
  (identyfikator komunikatu albo pytania i sposób: panel, okno główne, powiadomienie, pasek pulpitu), a reguły zależne
  od zobaczenia (D231, D238, D241) czytają je z logu; zobaczenie nie jest odpowiedzią (rozdział Dane). Po uśpieniu
  zaległe zdarzenia pokazują się raz, jako podsumowanie.
- Dźwięk, jeśli jest włączony, gra okno dźwięku, także przy „Nie przeszkadzać”. Powiadomienia Windows są ciche i nigdy
  nie są jedynym miejscem informacji, bo Windows wstrzymuje je przy „Nie przeszkadzać” i zwykle nad grą i oknem na
  pełnym ekranie; wszystko pokazuje też pasek (kropka według D232). Opis ustawień i kreator (jeden raz, D233) mówią, że
  powiadomienia aplikacji, także o twardym końcu, mogą przejść przez „Nie przeszkadzać” i nad oknem na pełnym ekranie
  tylko wtedy, gdy dodasz Regulated Day do powiadomień priorytetowych Windows (wtedy także nad grą; w Windows 10 reguła
  automatyczna z ustawieniem „Tylko alarmy” ich nie przepuści), i otwierają ustawienia powiadomień Windows jednym
  przyciskiem (ms-settings:quiethours poniżej kompilacji 22621, czyli w Windows 10 i Windows 11 21H2, gdzie lista
  priorytetowa jest w Asystencie koncentracji, a od tej kompilacji ms-settings:notifications; do samej listy nie ma
  bezpośredniego adresu); aplikacja sama niczego tam nie zmienia (D72, D228).
- Kliknięcie powiadomienia, także z Centrum akcji po restarcie aplikacji, otwiera panel ikony z właściwą linią (dzień
  albo blok, którego dotyczy) i niczego nie resetuje; powiadomienie ma w tym celu aktywację przez adres regulatedday://,
  jedyną drogę kliknięcia, także po restarcie. Adres regulatedday:// tylko otwiera widok, nigdy niczego nie zmienia;
  instalator go rejestruje, deinstalator usuwa, a aplikacja przyjmuje z linii poleceń tylko adres w ścisłym formacie.
  Powiadomienie jest ciche w swoim XML, bo inaczej Windows gra własny dźwięk; Electron przy pierwszym powiadomieniu
  zapisuje w rejestrze użytkownika klucz aktywatora powiadomień (gałąź CLSID z identyfikatorem aktywatora) i wpisuje ten
  identyfikator do skrótu w menu Start, więc aplikacja ustawia identyfikator aplikacji i stały identyfikator aktywatora
  (setToastActivatorCLSID) w pierwszych liniach procesu głównego, przed jakimkolwiek użyciem powiadomień; Electron
  bierze jednak identyfikator zapisany już w skrócie, więc wersja deweloperska (każde uruchomienie bez znacznika
  instalacji: npm start, electron . i win-unpacked; zainstalowany znaczy app.isPackaged i plik znacznika, który
  instalator zapisuje w customInstall, a deinstalator usuwa, nigdy porównanie ścieżek, a uruchomienie spakowane bez
  znacznika, zanim przyjmie tożsamość deweloperską, czyta plik zadania w folderze update tożsamości produkcyjnej i przy
  trwającej instalacji (żywy instalator, stan „FI” albo żywy strażnik) kończy się w ciągu 1 s, niczego nie zapisując, bo
  od deinstalacji starej wersji do customInstall znacznika nie ma, a pomocnik porównuje potem ścieżkę exe z
  InstallLocation wpisu nsis.guid i niezgodność tylko zapisuje w logu; uruchomienie bez znacznika ze zmienną
  RD\_USER\_DATA, jak FI\_USER\_DATA w FI, ma osobną tożsamość testową „Regulated Day Test”, która czyta i zapisuje
  folder danych podany przez test i poza tym działa jak produkcyjna, z adresem regulatedday-test:// tylko po
  przełączniku CI i bez aktualizacji (test aktualizacji uruchamia zainstalowany exe); zainstalowany exe z RD\_USER\_DATA
  tylko przenosi folder danych aplikacji i zostaje produkcyjny, jak w teście aktualizacji FI, a CI sprawdza zgłaszaną
  tożsamość: zainstalowany – produkcyjna, win-unpacked – deweloperska, win-unpacked z RD\_USER\_DATA – testowa) ustawia
  w osobnym punkcie wejścia, zanim cokolwiek odczyta ścieżki albo dotknie powiadomień (dwa wejścia bundlera: start
  importuje tylko electron i moduły Node, ustawia tożsamość i synchronicznie ładuje resztę przez require, a CI sprawdza,
  że start nie importuje niczego innego), własną nazwę („Regulated Day Dev”), własny folder danych aplikacji,
  identyfikator aplikacji i identyfikator aktywatora, jak wersja testowa w ICTTJ; nie używa modułu powiadomień Electrona
  (wszystkie wywołania idą przez jedną funkcję, bo już sprawdzenie, czy powiadomienia działają, zapisuje skrót i klucz;
  uprawnienie „notifications” rendererów jest odrzucane w każdej sesji każdej wersji, także produkcyjnej, a lint odrzuca
  powiadomienia w rendererze; pasek i tak pokazuje wszystko), a wpisu Run, adresu i powiadomień nie ma też w tożsamości
  testowej, chyba że włączy je zmienna RD\_\* ustawiana w CI, nie rejestruje adresu, nigdy nie zapisuje autostartu ani
  wpisu strażnika i się nie aktualizuje, a nazwy mutexów i kluczy pomocnika zawierają tożsamość aplikacji; domyślnie
  otwiera folder testowy, a każdy inny folder tylko czyta: nie zapisuje obecności, logów ani kolejki, nie prowadzi, nie
  pyta i nie wykonuje działań automatycznych, więc reguły prowadzenia, zamrażania i aktualizacji jej nie widzą, a
  przycisk „Skopiuj do folderu testowego” kopiuje dane do jej folderu testowego; CI na Windows przed instalacją zapisuje
  stan folderu „Regulated Day” w folderze danych aplikacji Windows (Environment.GetFolderPath, nie zmienna APPDATA),
  skrótów w folderze Programy, wpisów Run, klucza Classes\\regulatedday i kluczy CLSID użytkownika, uruchamia npm start
  i npm run dev, porównuje ten stan i sprawdza, że folder danych wersji deweloperskiej kończy się na „Regulated Day
  Dev”, a CI na Linuksie ustawia pusty XDG\_CONFIG\_HOME; skrót leży bezpośrednio w folderze Programy z nazwą aplikacji
  (bez podfolderu, inaczej powstałby drugi wpis w Start), a deinstalator poza aktualizacją usuwa ten klucz i każdy inny
  klucz CLSID użytkownika, którego LocalServer32 wskazuje Regulated Day.exe w folderze instalacji (najpierw zbiera
  pasujące klucze, potem je usuwa, a porównuje bez względu na wielkość liter tekst w cudzysłowach, gdy wartość je ma, a
  inaczej całą wartość, bo Electron zapisuje ścieżkę ze spacją bez cudzysłowów), i zostawia klucz ustawień powiadomień,
  który zapisuje Windows, bo są w nim Twoje wybory (D72); E0 sprawdza jeden skrót instalacji i brak klucza wskazującego
  folder instalacji po deinstalacji, także po instalacji na profilu, na którym wcześniej działała wersja deweloperska.
  Pomocnik odczytuje ustawienie powiadomień aplikacji w Windows (ToastNotifier.Setting) przy starcie i przy otwarciu
  ustawień (wyjątek przy odczycie daje „nie wiadomo”, nie awarię), a nieudane powiadomienie (rozpoznane po kodzie błędu,
  nie po tekście) odświeża je od razu; gdy powiadomienia są w Windows wyłączone, ustawienia to pokazują. Nieudane
  powiadomienie Windows trafia do logu błędów. Świętowanie czeka na otwarcie głównego okna i nigdy nie pokazuje się nad
  innymi aplikacjami.

## Grywalizacja

Gra nagradza pięć zachowań, które realnie chronią przed przeciążeniem, i nigdy nie karze. Jest modułem, który można wyłączyć. Regulamin jest ustalony przed budową, bo w FI reguły dobierane w trakcie karały za niewłaściwe rzeczy.

**Nagrody**

| Zachowanie | Warunek | Nuty |
| --- | --- | --- |
| Dotrzymana granica | 0 minut przedłużenia, potwierdzony koniec pracy najpóźniej o zatwierdzonej granicy i żaden czas do wyjaśnienia po bloku pracy (nie liczonym jak projekt) po granicy bez odpowiedzi (po projekcie bez znaczenia, D243; ✓ wiersza zbiorczego albo wiersza nieobecności to odpowiedź „odpoczynek”, D249, D272), także po ponownym otwarciu pracy; w dniu bez pracy także wtedy, gdy dodane bloki pracy skończyły się w swojej granicy | 3 |
| Wykorzystana regeneracja | regeneracja dnia (sprzed pierwszego końca pracy albo późniejszej granicy najwyżej jedna trzecia minimum typu dnia, D208, D218) co najmniej równa wymaganemu minimum (Model dnia: minimum typu dnia, po przełączeniu na dzień regeneracyjny najwyżej minimum sprzed przełączenia, po każdej zmianie skracającej dzisiejszy wieczór najwyżej najmniejsza z wartości regeneracji możliwej do zebrania w chwilach takich zmian, pomniejszone o usprawiedliwione prośby, najmniej 0), gdy minimum typu dnia przed tymi ograniczeniami wynosi co najmniej 30 min | 3 |
| Reakcja na rezerwę | żadna pula nie zeszła do rezerwy w całym przebiegu dnia albo po każdym zejściu do rezerwy regeneracja trwająca nieprzerwanie co najmniej 10 min zaczęła się po zejściu i najpóźniej 60 min po pierwszym zobaczeniu komunikatu, kiedykolwiek ono nastąpi (zobaczone według rozdziału Timer, D241; także taka, która trwa w chwili zobaczenia, D244), albo trwała już w chwili zejścia; nagrody nie odbiera zejście, którego komunikatu nie zobaczyłeś najpóźniej 10 min przed efektywną porą snu, zejście, przy którym komunikat był w „mniej pytań” tylko cichą ikoną (także po jej otwarciu i także zejście sprzed włączenia „mniej pytań”, D157), ani zejście tej puli powtórzone tego dnia, a „Jest lepiej” tego nie zmienia; tylko przy pierwszym check-inie przed pierwszym blokiem pracy (gdy blok zaczął się przed pierwszym użyciem komputera w dniu, liczy się chwila tego użycia; pierwsze działanie na telefonie liczy się jak pierwsze użycie, D825) | 2 |
| Trafne szacowanie | skończony elastyczny blok pracy albo życia i opieki (D200) o długości z chwili startu co najmniej 20 min, z realnym startem i końcem z kliknięcia albo z odpowiedzi po powrocie (nie z planu), zaczęty i skończony na jednym komputerze (poza blokiem „poza komputerem”), niezmieniony przez warianty, niezakończony automatycznie (także w chwili odejścia po odpowiedzi, która tylko nazywa nieobecność, D275), nieodhaczony odpowiedzią „posiłek” (D277) i bez nieobecności odliczonej bez Twojej odpowiedzi (D269), którego realny czas (bez pauz) mieści się w tolerancji trafności tej długości (ustawienie dnia obowiązujące przy starcie bloku – zmiana „od dziś” zapisana przed startem, także w tej samej minucie; domyślnie 15%, UX13), nie mniej niż 5 min, w obie strony | 1 za blok, najwyżej 3 dziennie |
| Wymiana zamiast dokładania | pełna wymiana przy dodaniu bloku pracy po zatwierdzeniu granicy; oba bloki co najmniej 15 min, ustępujący zaplanowany przed zatwierdzeniem i niebędący cofnięciem wcześniejszej wymiany | 1, najwyżej raz dziennie |

- Potwierdzenia wymagają tylko dwie nagrody. Granica potrzebuje potwierdzonego końca pracy (kliknięcie „Koniec pracy”,
  „Tak” na „Koniec pracy?”, „Odwołaj” przy bloku stałym, koniec bloku stałego zostawionego po „Koniec pracy”, rytuał,
  poranne „Koniec pracy o … ✓”, „Pracowałem do …” przy czasie do wyjaśnienia, „Odcinam się” albo przełączenie na dzień
  regeneracyjny bez późniejszej pracy); dzień bez pracy i zjazd stacjonarny potwierdzają się same. Trafność potrzebuje
  oznaczenia „skończony”, a przy bloku „poza komputerem” daje je odpowiedź po powrocie.
- W dniu zjazdu stacjonarnego liczą się tylko granica i regeneracja, obie według planu i poprawek z rytuału; nie ma nagród za trafność, wymianę i rezerwę.

**Statusy dni i passa**

- Każdy dzień ma jeden status, sprawdzany w tej kolejności:
  1. **poza grą:** dzień typu „wolne”, dzień z grą wyłączoną przed jego pierwszym blokiem pracy (w dniu, który w chwili wyłączenia jest dniem bez pracy, przed pobudką), dzień ponownego włączenia gry (oba poza dniem, w którym grę wyłączono i włączono z powrotem, D176), dzień kreatora pierwszego komputera, dzień sprzed wydania z grą i dzień jego instalacji;
  2. **niedotrzymany:** minuty przedłużenia większe od zera, także przyjęte przy zamrożeniu, z potwierdzonym końcem pracy albo bez;
  3. **bez danych:** przy zamrożeniu nie ma potwierdzonego końca pracy, np. po „Nie pamiętam”, albo zostaje czas do wyjaśnienia po bloku pracy (nie liczonym jak projekt) po zatwierdzonej granicy bez odpowiedzi (po projekcie nie, D243);
  4. **dotrzymany:** każdy inny dzień, także regeneracyjny.
- Przyjęcie danych przy zamrożeniu nigdy nie potwierdza końca pracy. Nagroda za regenerację liczy się wtedy od pierwszego końca pracy według zapisu (Model dnia).
- Dzień poza grą nie przerywa passy, nie wydłuża jej i nie liczy się do limitu dni bez danych.
- Dzień bez danych nie przerywa passy i jej nie wydłuża, najwyżej 2 razy w tygodniu. Kolejny liczy się jak niedotrzymany i może go zastąpić dzień ochronny.
- Passa to liczba kolejnych dotrzymanych dni, liczona w porządku dat i przeliczana przy każdej zmianie.
- W tygodniu (od poniedziałku) jeden dzień ochronny zastępuje pierwszy niedotrzymany dzień: passa trwa, ale się nie wydłuża. Niewykorzystany nie przechodzi dalej.

**Progresja**

- Nuty odblokowują elementy pokoju lo-fi: roślina rośnie, pojawiają się płyty, lampki i plakaty. Raz odblokowany element zostaje na zawsze.
- Każdy tydzień zamyka się kasetą na półce po zamrożeniu niedzieli. Okładka jest neutralna: zależy od pory roku i ulubionej regeneracji tygodnia.
- Mała naklejka na kasecie pojawia się, gdy co najmniej 70% dni dotrzymanych i liczonych jako niedotrzymane to dni dotrzymane. Tydzień bez takich dni nie ma naklejki.
- Do zamrożenia dnia nuty są oznaczone „w toku”, bo poprawka w oknie korekty może je zmienić. Po zamrożeniu nic ich nie odbiera.

**Świętowanie**

- Codzienne nagrody: krótka animacja w widoku dnia, przy zamrożeniu dnia albo przy wzroście nut; dźwięk tylko, jeśli go włączysz.
- Pełny ekran przy passie 7, 14, 30, 60 i 100 dni, tylko jeśli w ostatnich 30 dniach nie skończyła się passa co najmniej tej długości, oraz raz przy każdym nowym elemencie pokoju. Trwa najwyżej 5 s, bez błysków, znika po dowolnym klawiszu, czeka na otwarcie okna głównego i nigdy nie pojawia się w trybach ciszy ani w trybie „Odcinam się”.

**Ocena dnia**

- Dzień przechodzi przez stany: otwarty, wstępnie oceniony, zamrożony.
- Okno korekty trwa 24 h od otwarcia dnia po jego końcu, czyli od pierwszego użycia komputera w dniu (rozdział Timer), pierwszego Twojego działania na telefonie (D822) albo otwarcia okna głównego po 04:00, i najwyżej 72 h od końca dnia.
- Zamraża tylko komputer prowadzący, który się synchronizuje, ma wersję reguł nie starszą niż najnowsza bez zapisanej awarii widziana w obecności, i tylko po synchronizacji:
  - każdy komputer, który pisał do folderu w ostatnich 7 dniach, ma obecność nowszą niż koniec dnia albo zapisane czyste zamknięcie aplikacji; komputer, którego ostatnia widziana obecność i ostatnie użycie są sprzed początku dnia, jest oczekiwany najwyżej 24 h od końca dnia;
  - obecność każdego komputera podaje ostatnie zdarzenie, jakie zapisał dla tego dnia, i to zdarzenie jest już widoczne w jego logu;
  - w plikach, które czyta ocena tego dnia, nie ma kopii konfliktowych, a pliki tego dnia nie zmieniają się od 1 min po przeskanowaniu folderu, także po wybudzeniu.
- Po 72 h od końca dnia aplikacja zamraża bez czekania i zapisuje, których komputerów zapisów brakowało. Dzień bez obecności (Model dnia), o który nie odpowiesz, zamraża się jako „wolne” na każdej ścieżce zamrażania, poza dniem zjazdu stacjonarnego.
- Zdarzenie zamrożenia zapisuje ostatnie uwzględnione zdarzenie każdego komputera; ocena liczy się tylko do nich. Gdyby dwa komputery zamroziły dzień różnie, zostaje ocena według nowszej wersji reguł bez zapisanej awarii, a przy tej samej wersji ocena z większą liczbą uwzględnionych zdarzeń; druga trafia do historii. Dzień zamrożony przez wersję sprzed 1.38.1 (reguły przed 22) nie jest oceniany od nowa nowszymi regułami – jego energia, gra i ocena zostają, jakie były (D654); nowe zasady energii (D640, D647, D650, D651) liczą się od pierwszego uruchomienia 1.38.1. Twoja zmiana takiego dnia („Zastosuj szablon w…”, D550) ocenia go regułami w mocy.
- Przy zamrożeniu niepotwierdzone dane przyjmowane są tak, jak zapisano (czas do wyjaśnienia po bloku pracy bez
  odpowiedzi jak odpoczynek, D265). Czas bloków stałych sprzed pierwszego użycia komputera w dniu, bloków, które
  „Odcinam się” zrobiło „do potwierdzenia”, bloków stałych innych niż bloki czekające na „Zacznij”, czekających za
  blokiem regeneracji i bloków oznaczonych przy późnym wstaniu bez potwierdzenia nigdy nie staje się pracą (poza dniem
  zjazdu stacjonarnego). Blok stały, który przy zamrożeniu w całości zostaje „do potwierdzenia”, liczy się jak odwołany,
  więc koniec pracy przed nim nie jest już przerwą; z bloku potwierdzonego w części liczy się jako praca tylko
  potwierdzona część.
- Spóźnione zdarzenia z innego komputera są zachowane i oznaczone „poza oceną”; nie zmieniają statusu ani nut zamrożonego dnia.
- Ocena zamrożonego dnia wygrywa przy scalaniu i nie da się jej przywrócić z historii. Czasy zamrożonego dnia możesz dalej poprawiać; poprawka jest korektą, która nie zmienia statusu ani nut.
- Zapisywana jest tylko ocena dnia z numerem wersji reguł; passa, nuty, pokój i kasety są z niej wyliczane. Starsza wersja aplikacji nie przelicza oceny zapisanej według nowszych reguł.
- Liczą się tylko potwierdzone dane, poza przyjętymi przy zamrożeniu. Domyślne „teraz” przy edycji nigdy nie odbiera nagrody.

**Kalibracja**

- Okres kalibracji obejmuje pierwsze 14 dni kwalifikujących się, czyli z zamkniętym rytuałem, bez zjazdów stacjonarnych, dni regeneracyjnych i wolnych, ale trwa najwyżej 28 dni kalendarzowych. Gra, jeśli już jest, działa w nim normalnie, a reakcje energii tylko informują.
- Dzień po końcu okresu plan poranny proponuje przegląd z „Nie teraz” bez limitu; po trzecim odroczeniu przestaje pytać, a przegląd czeka w ustawieniach. Ekran przeglądu pokazuje plan wobec realnego czasu i kosztu dla każdej kategorii, z propozycjami zatwierdzanymi pojedynczo.
- Propozycja czasu dla kategorii powstaje z co najmniej 5 skończonych bloków: mnożnik to mediana realnego czasu przez
  planowany (bez bloków zakończonych bez Twojej odpowiedzi limitem, o porze snu, w chwili odejścia, z odliczoną
  nieobecnością albo przy wyłączeniu, D251, D256, D258–D261, także w chwili odejścia po odpowiedzi, która tylko nazywa
  nieobecność, D275, bez bloków pasywnych liczonych do planu przy zablokowanym ekranie, D267, bez posiłków odhaczonych
  odpowiedzią „posiłek”, D277, i bez czasu do wyjaśnienia, do którego nie wybrałeś klasy bloku, bo ✓ i „Jak zapisano”
  jej nie wybierają, Model dnia; blok z odliczoną nieobecnością wraca do kalibracji i nuty za trafność po Twojej
  odpowiedzi „odlicz” w pytaniu albo ✓ klikniętym przy wierszu w rytuale, wieczorem albo rano przez „Popraw”, D269,
  D272), a nowe długości w szablonach są zaokrąglane do 5 min. Propozycja kosztu powstaje z sygnałów i porannych
  odpowiedzi z co najmniej 5 dni z daną kategorią; odczuwany koszt, jeśli go wpisujesz, jest dodatkowym
  źródłem. Ocenia się bloki (D908): ocena kategorii w dniu to średnia ocen jej bloków i próśb ważona minutami (lżej −1,
  jak zwykle 0, ciężej +1; poniżej −0,5 – lżej, powyżej 0,5 – ciężej, inaczej jak zwykle). Blok bez własnej oceny bierze
  odpowiedź kategorii z rytuału sprzed 1.52, a bez niej odpowiedź „Jak minął dzień?” (D909); bez żadnej się nie liczy.
  Kategoria z odpowiedzią sprzed 1.52 bez bloków ją zachowuje, więc dawne dni znaczą to samo. Ta sama ocena liczy
  kategorie z „ciężej” w Statystykach. Dzień, w którym kategoria ma tylko domyślne „jak zwykle” dnia zamkniętego rytuałem (żaden
  jej blok nie dostał oceny kliknięciem – D929), waży w liczbach „odczuwany w rytuale” przy propozycji kosztu połowę („jak zwykle 2,5 …
  (3 dni tylko domyślnie – liczone w połowie)”); Statystyki podają osobno odpowiedzi kliknięte i domyślne (D932, D934), a w „Udziale” ważą dzień tylko domyślny połową
  (nota pod tabelą: „„Domyślnie” – dzień zamknięty rytuałem bez Twojej odpowiedzi (żaden blok kategorii nie dostał oceny kliknięciem);
  domyślne liczone w połowie.”, T5158, T5163); kategoria
  wchodzi do rankingu od 3 odpowiedzi danych kliknięciem (D939).
- Przegląd może też zmienić tolerancję trafności, minimum regeneracji i punktację. Zmiana reguł gry dostaje nowy numer wersji reguł.
- Zmiany obowiązują od daty przeglądu i nie przeliczają dni przeszłych.
- Przed etapem gry akceptujesz listę elementów pokoju, progi nut i wygląd naklejek.

## Etap 2

Etap 2 zaczyna się po kilku tygodniach używania wersji 1.0, gdy są już dane o czasie i energii.

- **Uczenie się kosztów:** ciągłe propozycje korekty kosztów kategorii na podstawie check-inów i odczuwanego kosztu oraz mnożników czasu dla kategorii (np. studia ×1,4), po jednorazowym przeglądzie kalibracji. Część czasu jest przed przeglądem: podpowiedź długości z historii (N6, D569, D625 – „Konwencje interfejsu”, „Długość z historii”); koszty – po K.
- **Horyzont:** widok tygodnia i cele miesięczne w trzech obszarach: studia, regeneracja, dyscyplina tradingowa – w 1.2.0 (D356, D360, D361): strona „Tydzień” (podgląd, dni minione jak ocena, dziś na żywo, przyszłe z planu); cele „x z y” bez oceny – studia: minuty bloków „Nauka” i „Oglądanie wykładu”; regeneracja: dni z osiągniętym minimum (dzień bez obecności, poza zjazdem stacjonarnym – „brak danych”, nie liczy się); dyscyplina: sesje z planu bez przedłużenia (każdy blok kategorii rodzaju sesja), obok „przedłużone” i „poza planem”; wstępne – dziś i dni niezamrożone od pierwszego rytuału (T552–T555).
- **Import zjazdów:** wczytanie PDF z terminami zjazdów z uczelni i automatyczny dobór szablonu dnia – w 1.1.0 (D357, D359; reguły w „Model dnia”, plan wykładów).
- **Statystyki:** wzorce energii, trafność szacowania, czas próśb na osobę, dotrzymane granice – w 1.3.0 (D358, D362): tylko dni zamrożone (każdy do `know`, „jak zapisano”), okno kroczące 28 / 91 dni albo od początku; energia – średnia pul check-inu (25–100; cztery pule, check-in starszej wersji bez ciała – trzy, T1522) w przedziałach 2 h od 04:00 i według dnia tygodnia, kategorie z „ciężej” (od 3 odpowiedzi; „Odpowiedzi” z domyślnymi – „5 (klikiem 3 · domyślnie 2)” i nota, D934); trafność – bloki spełniające warunki nagrody „Trafne szacowanie” poza tolerancją i limitem dziennym, mediana realnie/plan i odsetek trafnych (trafny według tolerancji swojego dnia; nota podaje tolerancję bloków okresu, przy dniach z różną – zakres, bez bloków – dzisiejszą, UX13); prośby – minuty i liczba na osobę; granice – tygodniami (dotrzymane, niedotrzymane, bez danych, wolne); moduł wyłączony – „brak pomiaru”; mniej niż 3 dni – „za mało danych” (T556–T558). Nota nad wykresami wyjaśnia, kiedy aplikacja zamraża dzień: po oknie korekty (24 h od otwarcia następnego dnia, najpóźniej 72 h po końcu dnia; D472).

## Wygląd i nazwy

Wygląd to motyw „Pokój lo-fi” z mockupu, wyłącznie ciemny: nocny pokój z deszczem za oknem, lampką i roślinką, bez postaci i bez nagości. W nagłówku jest nazwa „Regulated Day”; napis „side b” z mockupu był tylko roboczy.

- **Ton tekstów:** ciepły, wspierający, krótki, zawsze z konkretnymi liczbami i godzinami. Komunikaty proponują i informują; nie wydają poleceń i nie oceniają Ciebie.
- **Nazwy sesji (D338):** blok z warstwy sesji (Ustawienia → Sesje) nazywa się „Sesja <nazwa>” („Sesja NY”, „Sesja Londyn”) w pasku, na osi, w rytuale, w powiadomieniach i w CSV; blok kategorii z szablonu i ręcznie dodany zostają „Sesja tradingowa”.
- **W interfejsie tylko prawdziwe nazwy:** blok, plan, rytuał zamknięcia. Metafory lo-fi zostają wyłącznie w grafice pokoju i w nagrodach. W FI metafory bez prawdziwych nazw były osobną klasą niespójności.
- **Ruch:** w oknie głównym delikatny, ciągły ruch pokoju (deszcz, lampka); w pasku i ikonie nie ma ruchu: ostrzeżenia zmieniają kolor o stopień (D225), a pulsowanie paska można włączyć w ustawieniach. Animacje można wyłączyć; zostaje wtedy sam kolor.
- **Typografia (czcionki dołączone do aplikacji, bez sieci, a nazwy tokenów CSS takie jak w FI):** Outfit dla tekstu, DM Mono dla czasów i liczb.
- **Dostępność:** kontrast tekstu co najmniej 4,5:1 przy każdej jasności, bo suwak jasności 50–100% przyciemnia tylko tło, grafikę i akcenty; minimalne okno 1024×700, a na mniejszym obszarze roboczym cały ten obszar z przewijaniem w pionie, skalowanie interfejsu 90–150%.
- **Format polski:** daty „21.10.2026”, czas 24-godzinny, tysiące oddzielone spacją, przecinek dziesiętny, polskie formy liczby mnogiej.
- **Nawigacja:** menu boczne z nazwami ekranów; u góry okna nazwa „Regulated Day” i pasek (D287). Menu to jedna lista: „Ustawienia” zaraz pod „Historią”, „Próba” pod „Ustawieniami” (D306).
- **Ikony:** ikona aplikacji to sylwetka lampki biurkowej w kolorze lampki na zaokrąglonym kwadracie w kolorze tła (D288); ikona przy zegarze to pełne kółko w kolorze paska, z kropką w prawym górnym rogu (ciemna obwódka) i kroplą w prawym dolnym (D289).

| Rola | Kolor |
| --- | --- |
| Tło | #211B23 |
| Powierzchnia kart | #2B232E |
| Obramowania | #3B3140 |
| Aktywny blok (tło) | #3A3042 |
| Tekst | #EEE3D6 |
| Tekst przygaszony | #B8AAB0 |
| Akcent: lampka | #F2B66D |
| Akcent: róż (przekroczenia) | #D49A97 |
| Akcent: morski | #79AFAB |

**Nazwy w grze**

| Nazwa | Znaczenie |
| --- | --- |
| Nuty | punkty gry |
| Pokój | postęp w grze: odblokowane elementy |
| Kaseta | zamknięty tydzień na półce |
| Strona B tygodnia | poniedziałkowe podsumowanie tygodnia z pomiarem „czy to pomaga” |

## Dane, komputery i ustawienia

Stack jest taki sam jak w ICTTJ i FI, ale bazą kodu jest FI. Poprawki po wydaniu (konfiguracja, log, zasobnik, położenie okien, scalanie) trafiły tylko do FI, a ICTTJ wciąż ma pierwotne błędy.

**Baza kodu i technika**

- Moduły przenoszone z FI w wersji de81f2b: warstwa plików z postępem i przywracaniem, aktualizacje, zasobnik, konfiguracja, log, położenie okien, scalanie, konflikty i zmiany zdalne. Każdy przeniesiony plik ma nagłówek „adapted from FI <ścieżka> @ \<hash>”.
- Jedna świadoma zmiana względem FI: timer, terminy i zapisy z widgetu należą do procesu głównego, a nie do okna głównego. Okno główne ma wyłączone dławienie w tle, bo pracuje też ukryte w zasobniku.
- Electron, React, TypeScript, Vite, Tailwind; walidacja zod, stan zustand, czas luxon. Przypięta wersja Node i
  budowanie na Windows jednym plikiem, jak w ICTTJ; ten sam plik buduje pomocnika C# kompilatorem wbudowanym w .NET
  Framework (csc.exe), bez osobnej instalacji. Ten kompilator zna tylko C# 5 (bez interpolacji napisów, ?., nameof,
  krotek i out var), więc CLAUDE.md zapisuje „pomocnik: C# 5”, a CI na Linuksie kompiluje pomocnika Roslynem z
  -langversion:5 przeciw zestawom referencyjnym .NET Framework 4.7.2, bo nowsze API skompilowane w CI nie działałoby na
  LTSC 2019. Wszystkie czasy wymieniane między aplikacją, pomocnikiem, strażnikiem i skryptem instalatora są liczbą
  milisekund UTC (w NSIS z GetSystemTimeAsFileTime, nigdy z czasu lokalnego), a pomocnik i strażnik ustawiają kulturę
  niezmienną, więc polski format dat i liczb nigdy nie trafia do wspólnych plików. Czas czuwania pomocnik, strażnik i
  pomocnik instalacji mierzą jednym sposobem: sumą tyknięć co 1 s, w której przerwa ponad 5 s się nie liczy
  (QueryUnbiasedInterruptTime liczy także nowoczesny tryb wstrzymania, T318).
- Silnik (dzień, budżet, energia, warianty, gra) to czyste funkcje bez zależności od Electrona, z podmienialnym zegarem. Pliki obsługuje osobna warstwa. Dzięki temu port FI na telefon zajął 0,15–0,3 planowanego czasu.
- Aplikacja nie korzysta z sieci poza sprawdzaniem aktualizacji.

**Pliki na OneDrive** (domyślnie folder OneDrive\\RegulatedDay)

| Plik | Zawartość |
| --- | --- |
| rd.json | ustawienia wspólne z datą obowiązywania (także warianty podkategorii, w tym sposoby regeneracji); listy podkategorii, typów dni i osób; kategorie drzewa `categoryGroups` i przynależność podkategorii `categories.<id>.group` (D510, T1310 – od razu, bez daty); cele miesięczne `goals.RRRR-MM` (T552) |
| templates/\<id>.json | szablony dnia |
| schedule/\<id>.json | plan wykładów jako bloki cykliczne |
| days/RRRR/RRRR-MM-DD.json | Twoje edycje planu dnia, także przyszłych dni, i pobudka dnia; pisze go okno główne, także ukryte w zasobniku, a import zjazdów z PDF – proces główny jedną partią kolejki (typ dnia, zajęcia, `classImport` do cofnięcia, T546) |
| log/RRRR/RRRR-MM-DD/\<komputer>.jsonl | dopisywany log zdarzeń dnia z tego komputera: utworzenie dnia z migawką, start, pauza, dalej, przedłużenie, check-in, sygnał, prośba, alarm, działania automatyczne, zobaczenie komunikatu albo pytania (identyfikator, sposób), zatwierdzenie granicy, zamrożenie z oceną dnia, korekta, pierwsza obecność dnia, przerwy w wejściu i w użyciu od 2 min, odcinki obserwacji, odcinki klasyfikacji minut, przeliczenia pory snu i każda akcja widgetu; pisze go tylko proces główny |
| requests/\<id>.json | sprawy (D383): zadania własne i prośby – rodzaj, tytuł, osoba, szacunek, kategoria, notatka, lista, blok, chwila zrobienia, powtarzanie zadania (`repeat`, D465; następne zadanie ma identyfikator wyliczony z poprzedniego – T1041); pliki próśb sprzed „Spraw” czytane bez migracji, pole `state` w kroku dla starszych wersji (T750) |
| routines/\<id>.json | rutyny |
| allday/\<id>.json | wydarzenia całodniowe i wielodniowe (D405): tytuł, daty od–do, kolor, notatka, „To wolne”; tylko informacja – silnik dnia ich nie czyta |
| attachments/\<id>.json, attachments/\<id>/\<plik> | załączniki bloków (D410): plik skopiowany do folderu albo link (tytuł, ikona strony), właściciel – blok dnia, blok szablonu albo seria; usunięty zostaje 30 dni, potem prowadzący komputer kasuje plik i rekord (T800–T806; telefon nie – T4438); z blokiem szablonu i serią – D415 |
| .presence/\<komputer>.json | obecność każdego komputera: wersja aplikacji i reguł, 10 ostatnich wersji z pierwszym i ostatnim uruchomieniem i awariami na każdej, „instaluję wersję X”, ostatnia obecność, ostatnie użycie, ostatnie wejście poza aplikacją, stan (używany, bezczynny, „Odcinam się”, „mniej pytań”, zamknięty), stan blokady ekranu, zasilanie (sieć, bateria, oszczędzanie baterii), widziany prowadzący, stan synchronizacji i ostatnie zdarzenie zapisane dla każdego otwartego dnia, także bez zdarzeń |
| .history/ | poprzednie wersje rekordów |
| grades/RRRR/\<komputer>.jsonl | oceny dni zamrożonych przez ten komputer; plik pochodny, da się go odtworzyć z logów |

- Stan timera, realne czasy i energia są wyliczane z logu. Poprawka czasu w rytuale albo w edycji to zdarzenie „korekta”, które nie usuwa wcześniejszych zdarzeń; przywrócenie takiej wartości z historii też jest korektą i widać je w historii bloku.
- Wszystko, co uruchamia proces główny (działania automatyczne, zatwierdzenie granicy, utworzenie dnia, zamrożenie z oceną, warianty wybrane w widgecie), to zdarzenie w logu, nigdy zapis pliku dnia. Fakty, które ustawiasz Ty i proces główny (zatwierdzenie granicy, start i koniec bloku), są tylko w logu.
- Zdarzenie trafia do logu dnia logicznego, którego dotyczy, np. poprawka z rytuału robionego rano do wczorajszego dnia. Zdarzenie startu bloku zapisuje planowaną długość, kategorię, koszty i miejsce z tej chwili; późniejsza edycja planu ich nie zmienia. Blok zdjęty z planu po starcie (D336) ma wszędzie tę samą nazwę: kategoria i wariant ze startu, a pochodzenie, rutyna i prośby z migawki dnia, w której zostaje odwołany, gdy kategoria się zgadza („Sesja NY”, D338, T543); własny blok wyjęty z planu – tylko kategoria i wariant ze startu.
- Logi z różnych komputerów łączą się jako suma zdarzeń po identyfikatorach, więc przesiadka między komputerami nie tworzy konfliktów. Rekordy pochodne mają identyfikatory wyliczone z danych.
- Każde zdarzenie ma dwa czasy: czas zegara komputera, poprawiany zegarem monotonicznym w trakcie działania aplikacji i
  używany do długości, oraz zegar logiczny (większy z zegara komputera i ostatniego widzianego zdarzenia plus 1 ms,
  odtwarzany przy starcie z lokalnego dziennika), używany tylko do kolejności. Zdarzenia innego komputera z czasem o
  ponad 24 h przed zegarem tego komputera nie przesuwają zegara logicznego; przy takim rozjeździe (np. rozładowana
  bateria zegara) działania automatyczne czekają, a pasek pokazuje ostrzeżenie o zegarze. Pełna kolejność to zegar
  logiczny, identyfikator komputera i numer zdarzenia.
- Zdarzenie wskazuje blok i stany, w których działa: koniec działa przy bloku biegnącym albo zapauzowanym, pauza przy
  biegnącym, wznowienie przy zapauzowanym; sprzeczne są tylko dwa starty albo dwa końce tego samego bloku. Kliknięcie ze
  starego widoku, które już nie pasuje, niczego nie zmienia, ale pokazuje się raz w pasku, np. „Pauza z PC B nie
  zadziałała — blok skończył się na PC A o 10:30 · Zastosuj teraz”. Działania automatyczne mają identyfikatory wyliczone
  z dnia, reguły i bloku, więc dwa komputery zapisują to samo zdarzenie; gdy zapiszą je z inną treścią, wygrywa zapis
  według nowszej wersji reguł, a przy tej samej wersji zapis z mniejszym zegarem logicznym. Koniec sesji przy ostatnim
  wejściu (D193) zapisuje tylko prowadzący, po tej samej bramce co minuty (niżej: każdy komputer ze świeżą obecnością
  zapisał obecność po chwili końca plus 30 min), z podstawą: zapisane przerwy w wejściu i odcinki obserwacji każdego
  komputera; log, który przyjdzie później i pokaże jakiekolwiek wejście (obecność) na którymkolwiek komputerze w oknie
  ciszy, które uzasadniło koniec (30 min bez obecności, rozdział Timer), unieważnia go, a prowadzący liczy koniec od
  nowa z zapisanych przerw i ostatnich wejść poza aplikacją. Tak samo, z oknem równym progowi bezczynności, prowadzący
  zapisuje koniec bloku progiem bezczynności (D231), a z porą snu albo limitem koniec bloku „poza komputerem” o porze
  snu albo limitem (D258): log, który przyjdzie później i pokaże wejście w tym progu (przy porze snu albo limicie:
  użycie przed tą chwilą), unieważnia taki koniec, a zobaczenie pytania sprzed końca progiem tylko wtedy, gdy dotrze do
  prowadzącego przed zapisaniem końca; gdy dwa komputery zapiszą jednemu blokowi końce według różnych reguł (próg
  bezczynności i dwa pytania), wygrywa późniejszy. Koniec przy pierwszym użyciu wcześniejszym niż limit albo pora snu
  wygrywa z nimi bez względu na zegar logiczny, a koniec limitem prowadzący zapisuje dopiero przy pierwszym użyciu albo
  starcie innego bloku na pierwszym planie po limicie (wcześniej blok może okazać się ostatnim przed porą snu, D261).
  Tak samo prowadzący zapisuje koniec w chwili odejścia (gdy planowany koniec minął, a nieobecność przekroczyła próg) i
  odliczenie nieobecności przy powrocie bez odpowiedzi (D256, D260), a blok nagrania, oglądania albo słuchania przy
  samym zablokowanym ekranie do jego planowanego końca (D267, D274), z chwilą odejścia z zapisów wszystkich komputerów:
  log, który przyjdzie później i pokaże wejście w tej nieobecności, je unieważnia, a koniec według pytania o nieobecność
  wygrywa z końcem tego bloku progiem bezczynności. Działania zależne od Twojej odpowiedzi (koniec bloku po pytaniach)
  zapisuje tylko prowadzący, z podstawą (identyfikator pytania i „brak odpowiedzi”); każde Twoje zdarzenie dotyczące
  tego bloku albo pytania, z dowolnego komputera, z czasem najpóźniej 5 min po tym działaniu, unieważnia je bez względu
  na kolejność zapisu; zobaczenie nie jest takim zdarzeniem, bo ustala tylko chwilę, od której liczą się pytania (D231).
  Klasyfikację minut zapisuje komputer prowadzący w danej minucie, jako odcinki z jawnym początkiem i końcem, a przy
  przesiadce zapis przechodzi razem z prowadzeniem. Minuta jest zapisywana dopiero wtedy, gdy każdy komputer ze świeżą
  obecnością zapisał obecność po tej minucie, a ostatnie zdarzenie, które ta obecność podaje, jest już widoczne w jego
  logu (jak przy zamrażaniu); komputer nieużywany zapisuje obecność co 5 min, więc minuty nie czekają na jego zdarzenia.
  Wcześniej minuta jest wstępna i liczy się od nowa. Każdy odcinek zapisuje stan wiedzy: ostatnie uwzględnione zdarzenie
  każdego komputera. Odcinek zapisany według nowszej wersji reguł wygrywa zawsze; przy tej samej wersji wygrywa ten,
  którego stan wiedzy obejmuje cały stan drugiego; gdy żaden nie obejmuje drugiego, prowadzący liczy te minuty od nowa
  ze wszystkich zdarzeń i zapisuje nowy odcinek. Odcinki można zastępować do zamrożenia dnia.
- Każde zdarzenie trafia najpierw do lokalnego dziennika w danych aplikacji, zapisanego na dysk w chwili powstania, a
  potem do logu na OneDrive, z ponowieniem, gdy plik jest zajęty. Przed dopisaniem aplikacja kończy linię, jeśli plik
  nie kończy się znakiem nowej linii. Czytający pomija uciętą ostatnią linię; uszkodzoną linię w środku pomija i
  dopisuje do listy problemów, a plik zostaje zapisywalny. Kopie konfliktowe logu są łączone po cichu, jako suma zdarzeń
  po identyfikatorach, i do swojego pliku łączy je tylko komputer, do którego log należy. Lokalny dziennik trzyma
  zdarzenia do zamrożenia dnia plus 7 dni. Przy starcie i przy każdym sprawdzeniu co 15 s aplikacja porównuje swój log
  na OneDrive z dziennikiem i dopisuje zdarzenia, których tam brakuje, bo OneDrive może podmienić plik w trakcie pracy.
- Komputer ma losowy identyfikator zapisany w osobnym pliku w danych aplikacji, z kopią w config.json, i nazwę do wyświetlania; nieczytelny config.json nie tworzy nowego identyfikatora. Ustawienia mają „Zapomnij komputer” dla komputera, którego już nie używasz: zamrażanie przestaje na niego czekać. Obecność zapisuje też identyfikator Windows komputera; gdy się nie zgadza (np. po skopiowaniu danych aplikacji), aplikacja tworzy nowy identyfikator.
- Nazwy plików nie zawierają pól, które można edytować. Dzień ma stały identyfikator: swoją datę.
- Zapis jest atomowy, z ponowieniem przy blokadzie OneDrive albo antywirusa. Uszkodzony plik trafia na listę problemów,
  nigdy nie zostaje nadpisany i można go przywrócić z historii. Plik, którego nie da się odczytać (błąd dysku, chmury
  albo blokady), jest czytany ponownie; tylko błąd składni oznacza plik uszkodzony, a nieczytelny nigdy nie jest
  traktowany jak pusty. Log, który się skrócił, jest czytany od początku. Błąd odczytu listy plików folderu oznacza
  „nieznane”, nigdy pusty folder (w FI pusta lista z błędu odczytu dawała pusty dzień), więc dzień nie zamraża się z
  tego powodu jako bez danych ani „wolne”. Z FI przenoszona jest też większa pula wątków wejścia-wyjścia, bo pliki
  dostępne tylko w chmurze blokowały wątki.
- Kopie konfliktowe OneDrive są porównywane po treści. Różnice scalane są na poziomie pól, a elementy list po identyfikatorach; obie wersje trafiają do historii, a zbiorcze „Przyjmij nowsze” rozwiązuje wiele naraz. Usunięcie na jednym komputerze przy edycji na drugim zawsze kończy się pytaniem, a zapis nigdy po cichu nie przywraca rekordu usuniętego gdzie indziej. Kopia `-IPHONE-` rekordu, którego pliku nie ma w folderze danych (przeniesiony albo usunięty poza RD), też go nie przywraca: zmiana z telefonu trafia do Historii rekordu, okno mówi o tym krótko z przyciskiem „Historia” (D889). Historia jest wspólna z telefonem: telefon wysyła swoje wersje i pobiera wersje rekordu na żądanie (D837). Wyjątek bez pytania (D732 p.2, T3501): szkic, liczby skali i podpowiedź konfiguratora kosztów – zmienione na dwóch komputerach naraz zostają takie, jak zapisał później zapisujący; w kopii konfliktowej zostaje wersja pliku. Telefon przy konflikcie zostawia swoją wersję obok jako kopię `-IPHONE-<czas>`; w pytaniu o nią na telefonie wersja telefonu jest „moja”, a wartości i przyciski są podpisane nazwą urządzenia („ten telefon” / nazwa komputera; „Zostaw: ten telefon” zostawia zmianę telefonu, „Przyjmij: <komputer>” – komputera; obie wersje tego telefonu – plik „ten telefon (teraz)”), okno i pasek pytań na telefonie nie mówią „innego komputera”; na komputerze pytanie bez zmian – plik „tutaj”, kopia „tam”, „Zostaw moje” / „Przyjmij z innego komputera” (D836, D884, T4654).
- Schematy są tolerancyjne, a nieznane wartości zachowywane. W wersjach 1.x pliki dni i logów nie zmieniają numeru schematu. Migracje nigdy nie przepisują logów: starsze zdarzenia są tłumaczone przy odczycie według swojej wersji.
- Każde zdarzenie podaje, czego dotyczy (timer, energia, gra). Starsza wersja pomija nieznane zdarzenia innych
  komputerów, a jej własny log zostaje zapisywalny. Gdy nieznane zdarzenie dotyczy timera, przestaje pytać tylko o blok,
  którego to zdarzenie dotyczy, i pokazuje przy nim „liczony przez nowszą wersję”; każdy nowy rodzaj zdarzenia ma też
  zapis zastępczy, który starsza wersja umie odczytać (np. start, koniec, tryb ciszy). Plik dnia jest tylko do odczytu
  wyłącznie wtedy, gdy zawiera wartość, której ta wersja nie umie przedstawić. Komputer, który widzi nowszą wersję w
  obecności, od razu sprawdza aktualizacje i pokazuje „Zainstaluj teraz”. Sprawdzanie aktualizacji odbywa się najwyżej
  raz na 10 min na komputer, a po odmowie serwera (limit zapytań GitHub) kolejna próba czeka coraz dłużej.
- Historia zapisuje migawki tylko przy Twoich edycjach i usunięciach, łącząc zmiany z jednej minuty. Foldery historii, obecności i kopii nie są skanowane przy starcie, a historii i obecności nie ma w kopiach. Twoja edycja dnia, która zdejmuje bloki z planu (wyjęcie z pliku, odwołanie bloku szablonu; nie przeniesienie), dopisuje do historii (po zapisaniu pliku dnia) jeden plik `.history/.removed/<czas>_delete_<los>.json` (chwila edycji, dzień, bloki w zapisie z pliku dnia, odwołanie tak/nie, id zdjętych z nimi załączników) dla „Ostatnio usuniętych” (N24); wersja zapisana przy usunięciu rekordu ma też chwilę Twojej edycji i id zdjętych z nim załączników, a archiwizacja serii („Usuń serię”) zapisuje wersję sprzed niej zawsze (powód `archive`, w Historii „przed usunięciem”, bez łączenia z edycjami tej minuty; nie `delete` – plik serii zostaje, więc jej kopia konfliktowa przy brakującym pliku wraca jako plik); pliki starsze niż 30 dni usuwa najbliższe takie zapisanie. Starsza wersja tego folderu nie czyta.
- Przy starcie aplikacja czyta rd.json, szablony, logi otwartych dni i zapisane oceny zamrożonych dni z pliku pochodnego grades/RRRR/\<komputer>.jsonl (każdy komputer dopisuje oceny dni, które zamroził; plik da się odtworzyć z logów), przez lokalną pamięć podręczną sprawdzaną po rozmiarze i czasie modyfikacji; logi zamrożonych dni czyta dopiero, gdy ich potrzebuje. Przeliczenie co minutę obejmuje tylko dzisiejszy dzień, a nadrabianie po długiej nieobecności biegnie w tle z postępem.
- Edycje plików dni, ustawień i rekordów trafiają najpierw do lokalnej trwałej kolejki w danych aplikacji, a potem do
  folderu, z ponowieniem. Wpis kolejki to zmiana pól z wartościami bazowymi tych pól i numerem schematu, scalana z
  aktualnym plikiem jak kopie konfliktowe: pola zmienione po obu stronach dają zwykłe pytanie, rekord usunięty gdzie
  indziej daje pytanie, nigdy ciche przywrócenie, „od jutra” liczy się od chwili edycji, a edycja dnia zamrożonego w
  międzyczasie staje się korektą. Kolejka, lokalny dziennik, szkic pola i config.json mają numer formatu, który w
  wersjach 1.x się nie zmienia: zmieniają się tylko przez dopisywanie pól, a każda wersja przy zapisie zachowuje pola,
  których nie zna, na każdym poziomie (kod konfiguracji z FI je gubi, więc jest zmieniony). Zmiana, której starsza
  wersja nie odczyta, trafia do nowego pliku obok starego, z nowym numerem (np. journal.v2); nowsza wersja przy każdym
  starcie dopisuje do swojego pliku wpisy, które starsza dopisała do starego (po identyfikatorach, bez podwójnych), więc
  wersja cofnięta przez bramkę wydania dalej zapisuje swój plik i nic nie ginie. Starsza wersja, która widzi plik z
  nowszym numerem, go nie zmienia. Zmiana, która czeka na plik w nowszym formacie, pokazuje „czeka na aktualizację”.
  Zamknięcie, wyjście i aktualizacja najpierw zatwierdzają aktywne pole i czekają na zapis lokalny. Gdy folder jest
  niedostępny, pokazują „N zmian zapisze się po powrocie folderu” i nie czekają dłużej, a kolejka zapisuje się przy
  następnym starcie; nic nie udaje sukcesu.
- Aktywne pole jest na bieżąco kopiowane do lokalnego szkicu. Przy wylogowaniu i zamykaniu Windows aplikacja nigdy nie
  wstrzymuje systemu: od razu, na zapytanie o koniec sesji Windows i na sam koniec sesji w każdym oknie (okna paska
  pulpitu, panelu ikony i dźwięku nigdy nie są niszczone, tylko ukrywane), dopisuje do lokalnego dziennika jedną linię
  „zamknięcie systemu” zapisem synchronicznym bez fsync (Windows może zakończyć proces zaraz po tym zdarzeniu), a przy
  następnym starcie proponuje przywrócenie szkicu pola i zadaje pytania o przerwany blok. Instalator nigdy nie startuje
  przy zamykaniu Windows.

**Kopie zapasowe**

- Kopia ZIP powstaje raz na dzień logiczny, po 12:00. Tworzy ją komputer prowadzący: co godzinę, przy starcie i po wybudzeniu sprawdza, czy kopia z tego dnia już jest, i tworzy ją przy pierwszej okazji. Kopia jest odporna na zapisy w trakcie pakowania.
- Domyślnie trafia do podfolderu backups/ w folderze danych; każdy komputer może wskazać dodatkowe miejsce poza OneDrive i sam kopiuje tam najnowszą kopię, także gdy nie prowadzi. Przechowywanych jest 14 kopii dziennych i 8 tygodniowych.
- Nieudana kopia daje ostrzeżenie w widgecie od razu, a po 3 dniach bez kopii także w oknie głównym.
- Załączniki (D410): lista załączników jest w każdej kopii, ich pliki tylko w tygodniowej i w kopii przed aktualizacją;
  przywrócenie kopii bez plików niczego nie usuwa, a przywrócone rekordy biorą z kopii pliki, których w folderze brak (T809).
- Przywracanie w aplikacji: wybrane rekordy albo cały folder do nowego folderu – w Ustawieniach → „Dane” razem z
  eksportem CSV (zakres dat, domyślnie bieżący miesiąc): lista kopii od najnowszej, przy każdej „Wybrane rekordy…”
  (rekordy nazwane jak w interfejsie, zaznaczone wracają do tego folderu jako Twoja zmiana) i „Cały folder do nowego…”
  (nowy, pusty folder, w którym ten komputer zaczyna pracować; folder poza OneDrive najpierw ostrzega i pyta). Eksport
  do folderu z plikami poprzedniego eksportu najpierw pyta „zastąpić?”. Komputer, którego folder przeniesiono, pokazuje
  w oknie głównym baner „Dane przeniesiono do … (komputer, data) · Przejdź · Nie teraz” – bez kropki w pasku i nigdy sam
  się nie przełącza (D321); „Nie teraz” chowa go do ponownego uruchomienia (D323).

**Kilka komputerów**

- Na jednym komputerze działa jedna kopia aplikacji. Drugie uruchomienie z autostartu nie pokazuje okna.
- Komputer prowadzący to ten z ostatnią obecnością przy komputerze (rozdział Timer) według zsynchronizowanej obecności;
  zablokowany ekran oznacza brak obecności. Prowadzący zostaje nim, dopóki sam nie odda prowadzenia, także gdy nikt nic
  nie robi. O tym, co jest nowsze, decyduje lokalny czas, w którym ten komputer zobaczył zmianę pola „ostatnia obecność”
  w pliku drugiego (zapis co 5 min bez używania jej nie zmienia), a nie zegar drugiego komputera. Prowadzący oddaje
  prowadzenie sam, według własnej obecności: gdy przez co najmniej 150 s nie ma przy nim obecności, a widzi nowszą
  obecność innego komputera; dzięki temu dwa komputery używane naraz nie przekazują go sobie co chwilę. Komputer z
  wersją reguł starszą niż najnowsza widziana w obecności prowadzi tylko wtedy, gdy przy żadnym komputerze z najnowszą
  wersją reguł nie było obecności w ostatnich 10 min albo gdy taki komputer oddał mu prowadzenie (wskazał go w obecności
  jako widzianego prowadzącego); komputer z nowszymi regułami oddaje mu prowadzenie jak każdy inny, po 150 s bez
  obecności przy sobie. Taki komputer pyta, powiadamia, tworzy dzień i robi kopię, ale nie zamraża dni, a jego odcinki
  klasyfikacji ustępują odcinkom komputera z nowszymi regułami. „Zainstaluj teraz” jest wtedy zawsze w zasobniku, a
  pierwszy prowadzący z nowszymi regułami liczy otwarte dni od nowa. Wersja z zapisaną awarią nie liczy się jako
  najnowsza w regułach prowadzenia i zamrażania. Przy pierwszym odczycie po starcie, gdy zmiany jeszcze nie widział,
  wiek obecności to teraz minus czas zapisany w jej treści (nie mniej niż 0, z ostrzeżeniem o zegarze).
- Po przesiadce nowy komputer przejmuje zadania prowadzącego dopiero, gdy obecność poprzedniego wskaże go jako
  widzianego prowadzącego (poprzedni oddał prowadzenie), gdy poprzedni zapisał stan „zamknięty”, albo gdy nie odświeżył
  obecności od 10 min (uśpiony, wyłączony). Przez ten czas, zwykle do kilku minut, nikt nie pyta ani nie powiadamia
  (poza cichą kopią pytania niżej), ale widget na nowym komputerze działa normalnie, więc pytania i alarmy nigdy nie
  wychodzą podwójnie. Odliczanie pytań „Dalej?” biegnie dalej, a pytanie, którego termin minął w tym czasie, nowy
  prowadzący zadaje od razu, z tym samym identyfikatorem. Gdy prowadzący zadał pytanie, a przy nim przez 2 min nie było
  obecności, komputer z obecnością pokazuje to samo pytanie cicho w pasku, bez powiadomienia, z tym samym
  identyfikatorem; odpowiedź na którymkolwiek zamyka je na obu. Włączony dźwięk gra na jednym komputerze: spośród
  komputerów nieuśpionych (plik obecności odświeżony w ostatnich 10 min, bez stanu „zamknięty”) na tym z najnowszą
  obecnością, bez względu na jej wiek, ale nigdy na komputerze nagrywającym w czasie wykładu; tylko przy tym wyborze w
  czasie bloku pasywnego liczy się jak obecność także samo odblokowanie ekranu na komputerze, który dostał blokadę
  usypiania tego bloku (rozdział Bloki), a przy remisie gra prowadzący. Dźwięk pytania gra raz, w chwili zadania, na tak
  wybranym komputerze; gdy to nie prowadzący, ten komputer od razu pokazuje cichą kopię pytania, a późniejsze kopie są
  bez dźwięku. Obecność zapisuje też stan blokady ekranu.
- Po starcie, wybudzeniu, blokadzie dłuższej niż 10 min albo powrocie sieci komputer jest „nieustalony”, dopóki nie
  przeskanuje folderu i nie zobaczy 60 s bez nadchodzących zmian. Po starcie i wybudzeniu trwa to co najmniej 3 min i
  liczy się od chwili, gdy działa proces OneDrive, najdłużej 10 min; po blokadzie i powrocie sieci najdłużej 3 min. W
  tym czasie nie wykonuje zadań prowadzącego, a pytania czekają – z jednym wyjątkiem (D345): blok, który biegł przy
  zamknięciu aplikacji (albo awarii), pasek od razu kończy wstępnie w chwili zamknięcia (przestaje się liczyć) i od razu
  pokazuje linię „… przerwany zamknięciem aplikacji o …”, bez zapisu; koniec zapisuje prowadzący po ustaleniu, jak przy
  każdym działaniu automatycznym. Kliknięcie i odpowiedź w pasku albo panelu ikony (i każde inne kliknięcie timera, np.
  „Start” w panelu bloku), wiersze i zamknięcie rytuału oraz sygnały energii liczą się w tym czasie na dniu, jaki
  pokazuje pasek, i zapisują najpierw ten koniec, a potem swoje zdarzenia – zostaje tak, jak było widać; zapisy okna
  głównego wprost do logu dnia (np. zmiana typu dnia, plan poranny) liczą się jak dotąd, bez wstępnego końca. Wstępnego
  końca nie ma (pasek czeka na ustalenie, jak dotąd) wtedy, gdy prowadzący też by go jeszcze nie zapisał – bez pełnego
  odczytu logów dnia (i dzisiejszych, gdy blok jest z poprzedniego dnia), przy zegarze innego komputera ponad 24 h z
  przodu, przed odczytem obecności innych komputerów po starcie albo wybudzeniu, dla dnia starszego niż wczorajszy – i
  wtedy, gdy przed zamknięciem był należny, a niezapisany start bloku stałego, który wysyła przerwany blok w tło (D701; blok już po planowanym końcu pauzuje – D350, T3346). Gdy bez
  kliknięcia log innego komputera, który przyjdzie później, pokaże, że aplikacja działała wtedy tam, linia znika, a blok
  liczy się dalej. Blok z poprzedniego dnia, przerwany w ten sposób, nie trzyma paska na tamtym dniu; kliknięcie na
  pasku dzisiejszego dnia zapisuje najpierw także jego koniec. Widget działa normalnie i pokazuje dzień wyliczony tą
  samą funkcją, a bloki stałe zaczynają się w nim o czasie. Zdarzenie utworzenia dnia i starty bloków stałych komputer
  zapisuje dopiero po ustaleniu, z czasem z planu. Widget ukryty w „Odcinam się” zostaje ukryty do końca tego czasu.
- Aplikacja sprawdza, czy folder danych leży w OneDrive (według ścieżek UserFolder kont osobistego i firmowych OneDrive
  w rejestrze użytkownika, także bibliotek SharePoint synchronizowanych poza nimi, porównanych po rozwiązaniu ścieżki,
  bez rozróżniania wielkości liter); gdy nie leży, reguły o OneDrive go nie dotyczą. Gdy komputer od 5 min nie widzi
  działającego procesu OneDrive (sprawdzane co 5 min, a w stanie nieustalonym co 10 s), pokazuje „OneDrive nie działa na
  tym komputerze”. Dopóki tak jest, nie uznaje innych komputerów za uśpione z powodu braku zmian, ale gdy już prowadzi,
  prowadzi dalej, także bez obecności, a przejmuje prowadzenie, gdy sam ma obecność w ostatnich 150 s, a przy żadnym
  innym komputerze nie było obecności w ostatnich 10 min, licząc od lokalnej chwili, w której ostatnio zobaczył zmianę
  jego obecności; pasek pokazuje wtedy cicho „Pytania mogą pojawić się też na PC B”. Jedyny działający komputer pyta
  więc i powiadamia dalej. Gdy komputer ze świeżą obecnością przestaje ją odświeżać bez stanu „zamknięty”, po 10 min
  jest traktowany jak uśpiony, a pasek pokazuje cicho „Brak zmian z PC A od 14:20”. Gdy żaden inny komputer nie ma
  świeżej obecności, ten zostaje prowadzącym. Wstrzymanej albo wylogowanej synchronizacji OneDrive aplikacja nie potrafi
  wykryć (laptop na baterii z włączonym oszczędzaniem energii, przy którym według Microsoftu OneDrive może nie
  synchronizować, pokazuje raz dziennie cicho „Oszczędzanie baterii może wstrzymać OneDrive”; na zasilaniu z sieci tej
  linii nie ma, choć w Windows 11 24H2 oszczędzanie może działać i wtedy, co zapisuje E4a); wtedy dwa komputery mogą
  pytać naraz, ale stałe identyfikatory pytań i działań nie dają podwójnych zapisów.
- Obecność zapisuje się przy każdej zmianie stanu, co 60 s przy używaniu i co 5 min bez używania, nie częściej niż co 15 s. Świeża obecność to plik obecności odświeżony w ostatnich 10 min, także przez komputer nieużywany; o prowadzeniu decyduje jednak obecność przy komputerze (wejście), nie sam plik.
- Gdy dane z innego komputera nie są jeszcze zsynchronizowane, widok pokazuje znacznik, np. „dane z PC A sprzed 40 s”.
- Różnica zegarów do 5 min nie psuje danych ani oceny: kolejność wyznacza zegar logiczny, a długość bloku liczy się z zegara komputera, na którym trwał. Blok zaczęty na jednym, a skończony na drugim komputerze może mieć długość obarczoną różnicą zegarów, nigdy ujemną, i nie liczy się do nagrody za trafność. Gdy czas w obecności innego komputera wyprzedza chwilę jej nadejścia o ponad 2 min, aplikacja pokazuje ostrzeżenie o zegarze.
- Kreator każdego komputera proponuje jednym kliknięciem „Zawsze przechowuj na tym urządzeniu” dla folderu danych (bez
  uprawnień administratora); przypięcie obejmuje cały folder poza backups/, żeby każdy komputer nie pobierał wszystkich
  kopii. Pomocnik przy starcie i raz dziennie sprawdza, bez pobierania plików, atrybut przypięcia folderu i podfolderów
  days i log oraz pliki dostępne tylko w chmurze, a aplikacja ostrzega, gdy coś nie jest przypięte. Pierwsze otwarcie na
  nowym komputerze pokazuje postęp z możliwością przerwania.
- Gdy przy starcie OneDrive nie jest gotowy, aplikacja w zasobniku sama ponawia otwarcie co 30 s i pokazuje ikonę „czekam na folder”. W niedostępnym folderze niczego nie tworzy. Gdy folder przestaje być czytelny w trakcie pracy, widget i timer działają dalej z ostatniego stanu i lokalnego dziennika, a zapisy czekają w kolejce.
  Czeka zmiana zapisu, którego wersję aplikacja zna z tego uruchomienia, nowy rekord z nowym id (prośba, rutyna,
  szablon) i nowy plik, o którym wiadomo, że go nie było; zmiana zapisu bez znanej wersji dostaje odmowę „folder danych
  jest niedostępny” (D343, T539).
- Zmiana folderu danych działa jak w FI: najpierw otwiera nowy folder, a stary zamyka dopiero po sukcesie, z postępem. Lokalny dziennik, kolejka edycji, znacznik życia i miejsce kopii są osobne dla każdego folderu; zmiana folderu zapisuje zamknięcie w znaczniku starego, a sprawdzenie awarii przy starcie dotyczy tylko folderu poprzedniego uruchomienia. Przywrócenie całego folderu do nowego zapisuje w starym znacznik „przeniesiono do …”, a pozostałe komputery proponują przejście.
- Podział zadań między komputerami:

| Kto | Co |
| --- | --- |
| Każdy komputer | pasek, ikona, kolory i odliczanie; własne kliknięcia jako zdarzenia; blokada usypiania na komputerze wskazanym dla bloku i przy sesji na komputerach z obecnością w jej czasie i w 30 min przed nią (ekran tylko z wejściem w ostatnich 10 min, D211); cicha kopia pytania prowadzącego (od razu na komputerze dźwięku, inaczej po 2 min bez obecności przy prowadzącym); dźwięk na jednym komputerze według reguły dźwięku (nieuśpiony z najnowszą obecnością, nigdy nagrywający w czasie wykładu); kopia do własnego dodatkowego miejsca |
| Tylko prowadzący | pytania, powiadomienia, tworzenie dnia, kopia zapasowa w folderze danych, zapis klasyfikacji minut, zamrażanie (tylko z wersją reguł nie starszą niż najnowsza bez zapisanej awarii, D163, D171, T242) |

**Skala**

- Cel: 3 lata danych (około 1 100 dni, 15 000 bloków, 3 000 próśb). Otwarcie folderu poniżej 3 s, codzienne operacje poniżej 0,1 s; limity w testach są liczone względem zmierzonej szybkości dysku. Syntetyczny zestaw danych tej wielkości powstaje w E1.
- Animacje pokoju działają tylko w widocznym oknie głównym z fokusem; w zasobniku, za innymi oknami i przy zasilaniu z baterii są wstrzymane.

**Instalacja, aktualizacje i log**

- Tylko instalator dla użytkownika, bez uprawnień administratora i bez wersji portable. Identyfikator aplikacji app.regulatedday.desktop (także dla powiadomień), nazwa „Regulated Day”, plik Regulated-Day-Setup.exe, wpis autostartu o stałej nazwie „Regulated Day” (stan przełącznika odczytany ze ścieżką programu w cudzysłowie – folder ze spacją, T542). Identyfikator, nazwa pakietu i folder danych aplikacji nie zmieniają się nigdy.
- Ustawienia pokazują rzeczywisty stan autostartu, także wyłączonego w Menedżerze zadań, a aplikacja nigdy go sama nie
  włącza z powrotem: swój wpis autostartu zapisuje tylko przy zmianie tego ustawienia (wtedy jako włączony albo
  wyłączony, według przełącznika) albo ścieżki programu (wtedy z bieżącym stanem włączenia), a przy starcie tylko go
  czyta (kod autostartu z FI zapisuje wpis przy każdym starcie i włącza go ponownie, więc jest zmieniony). Wpis
  strażnika pisze i usuwa strażnik (tryb z wierszem JSON), bezpośrednio w rejestrze, bez zmiany StartupApproved. E3
  sprawdza, że autostart wyłączony w Menedżerze zadań zostaje wyłączony po dwóch restartach. Własny adres
  regulatedday:// pozwala otworzyć z powiadomienia panel ikony z właściwą linią, także po restarcie aplikacji.
- Publiczne repozytorium Clatir/RegulatedDay, wydania w GitHub Releases z sumami SHA-256, bez tokena. Dane użytkownika nigdy nie trafiają do repozytorium, a osobiste treści specyfikacji (rozdział „Potrzeby z wywiadu” i osobiste przykłady) też nie, bo repozytorium jest publiczne (D279).
- Aktualizacja instaluje się:
  - przy pełnym wyjściu albo przy starcie Windows, ale nigdy w trakcie bloku sesji ani zajęć;
  - po kliknięciu „Zainstaluj teraz” w zasobniku albo w cichym banerze, który pokazuje się poza trybami ciszy;
  - sama w nocy, w ciszy nocnej, gdy ekran jest zablokowany albo od 30 min nikt nie używa komputera, komputer jest
    zasilany z sieci, nie biegnie żaden blok, a stan powiadomień Windows nie wskazuje gry, prezentacji, zajętości ani
    okna aplikacji ze Sklepu zakrywającego cały monitor (można to wyłączyć). Pierwszy komputer instaluje nową wersję bez
    czekania, a każdy kolejny w nocy dopiero wtedy, gdy inny komputer działa na niej co najmniej 24 h. Pierwszym jest
    ten, który zobaczy wydanie, gdy żaden inny nie zapisał w obecności „instaluję wersję X”; każdy przed instalacją
    czeka losowo 0–30 min, a przy remisie pierwszeństwo ma niższy identyfikator komputera. 24 h to czas zegarowy od
    pierwszego uruchomienia wersji X na innym komputerze, według jego obecności; awaria na tej wersji zapisana w tym
    czasie wstrzymuje kolejne komputery do następnego wydania. Gdy w tym czasie wyjdzie kolejne wydanie, komputer
    instaluje najnowsze wydanie, które spełnia ten warunek, z listy wydań: bez szkiców, wersji testowych i wydań bez
    instalatora albo sum SHA-256, pobieranej z per\_page=20 i nagłówkiem If-None-Match. Komputer, który widzi nieznane
    mu zdarzenia timera, instaluje bez czekania 24 h najnowsze wydanie, na którym nie zapisano awarii. Na laptopie z
    nowoczesnym trybem wstrzymania, który przy blokadzie wygasza ekran i usypia się, instalacja w nocy zaczyna się od
    razu po zablokowaniu ekranu, przy zasilaniu z sieci, a pomocnik instalacji trzyma wtedy żądanie zasilania
    (sprawdzane w E4a przez powercfg /requests). Limity czasu instalacji (10 min na instalator, 180 s na potwierdzenie
    startu nowej wersji) liczą się w czasie czuwania komputera (suma tyknięć co 1 s, jak w pomocniku), nie zegarowym
    (E4a zamyka pokrywę laptopa w czasie nocnej instalacji i oczekuje jej dokończenia po otwarciu, a nie stanu
    „nieudane”), a przerwanie instalatora obejmuje cały obiekt zadania, także starego deinstalatora. Na czas pobierania
    żądanie zasilania trzyma pomocnik, a na czas instalacji jej właściciel (pomocnik instalacji albo strażnik), żeby
    system się nie uśpił (zamknięcie pokrywy i tak go usypia).
- Instalator startuje dopiero po zapisaniu wszystkiego i działa po cichu, jak w FI. Przy wyjściu, „Zainstaluj teraz” i w
  nocy postęp pokazuje małe okno pomocnika instalacji („Instaluję…”), bo aplikacja jest wtedy zamknięta: po wyjściu i
  „Zainstaluj teraz” jest ono oknem otwartym Twoim kliknięciem (pokazuje się na wierzchu, bez zabierania fokusu, D257;
  pomocnik instalacji tworzy je dopiero po zakończeniu procesu aplikacji i pokazuje bez aktywacji (SW\_SHOWNOACTIVATE,
  bez stylu WS\_EX\_NOACTIVATE, żeby kliknięcie okna i jego przycisku na pasku zadań je podnosiło; żadne okno pomocnika,
  strażnika ani skryptu nie pokazuje się pierwszy raz przez SW\_SHOW, SW\_SHOWNORMAL ani SW\_SHOWDEFAULT, bo Node
  uruchamia procesy ze STARTF\_USESHOWWINDOW), z przyciskiem na pasku zadań, bo okno utworzone wcześniej przykryłoby
  okno, które Windows aktywuje po zamknięciu aplikacji, a CI sprawdza to z próbnym oknem, które test robi oknem na
  pierwszym planie kliknięciem prawdziwym kursorem (SendInput) i sprawdza przez GetForegroundWindow, potem po pojawieniu
  się okna postępu klika próbne okno jeszcze raz, sprawdza, że je zasłania, i dopiero wtedy klika przycisk okna postępu
  na pasku zadań, znaleziony przez UI Automation po słowie wspólnym dla opisu pliku programu i tytułu okna (brak
  przycisku jest błędem testu), po czym okno postępu jest na wierzchu), a w nocy pomocnik instalacji sam kładzie je pod
  oknami, zanim je pokaże bez aktywacji, bo pomocnik działający w tle jest wtedy zatrzymany. Przed instalacją aplikacja
  kopiuje pomocnika, strażnika i instalator do danych aplikacji (update\\\<X>) i uruchamia je stamtąd, bo instalator
  podmienia folder instalacji; pomocnik działający w tle zatrzymuje się przed startem instalatora, a pomocnik instalacji
  startuje jako osobny, odłączony proces (to program okienkowy, więc działa odłączony, w przeciwieństwie do PowerShell w
  ICTTJ). Przed startem instalatora aplikacja zapisuje w update\\\<X> plik zadania (wersja X, stan, ścieżka wpisu
  deinstalacji ze stałego nsis.guid, sposób startu aplikacji, ustawienie autostartu) i dopisuje wpis autostartu
  strażnika (Run w rejestrze użytkownika), wskazujący jego kopię; polecenie ma mniej niż 260 znaków, a parametry są w
  pliku zadania. Aplikacja odświeża też lokalny plik bloków sesji i zajęć na 7 najbliższych dni logicznych, z czasami
  bezwzględnymi, przy tworzeniu dnia i każdej zmianie planu; strażnik go czyta, a gdy plik nie obejmuje chwili jego
  uruchomienia, przy logowaniu nie zaczyna instalacji. Wydanie zawiera manifest plików instalacji z folderu
  win-unpacked, bez deinstalatora tworzonego przez instalator (rozmiary i SHA-256), kopiowany razem z instalatorem.
  Każde porównanie z manifestem sprawdza tylko pliki z manifestu, a pliki, które instalator dopisuje sam (deinstalator,
  jego ikona, plik package-type w folderze resources), pomija; CI sprawdza, że świeża instalacja jest zgodna z
  manifestem. „Zainstalowano X” znaczy: DisplayVersion z wpisu deinstalacji użytkownika wyższy niż X albo równy X przy
  plikach zgodnych z manifestem; strażnik albo pomocnik sprawdza rozmiary wszystkich plików przy każdym sprawdzeniu, a
  SHA-256 (SHA256Cng) raz po instalacji, i dopiero wtedy zapisuje w zadaniu „zakończono”. Brak wpisu deinstalacji
  oznacza brak instalacji. Instalator electron-buildera w trybie cichym po pięciu nieudanych próbach podmiany
  zablokowanego pliku nadpisuje resztę z pominięciem błędów i kończy się sukcesem, dlatego o sukcesie nigdy nie decyduje
  sam kod wyjścia. Strażnik przy każdym uruchomieniu działa tak samo, a przed każdym krokiem instalacji czyta ponownie
  plik zadania i wpis deinstalacji: gdy zainstalowano X albo nowszą wersję, dowolną drogą, zapisuje „zakończono”, usuwa
  swój wpis i plik zadania; gdy instalacja się nie zaczęła, a plik planu wskazuje biegnący albo zaczynający się w ciągu
  30 min blok sesji lub zajęć, zapisuje w zadaniu „odłożono” i nie instaluje (instalacja czeka na wyjście albo noc); gdy
  instalacja się zaczęła i nie skończyła albo pliki nie zgadzają się z manifestem, instaluje X ponownie z oknem postępu
  („Naprawiam instalację…”); po dwóch nieudanych próbach dla X (próbę liczy zapis w pliku zadania przed każdym startem
  instalatora; przed każdym startem właściciel sprawdza co 2 s, najwyżej 60 s, czy istnieje mutex instalatora nazwany
  według nsis.guid (tylko go otwiera i od razu zamyka, nigdy go nie tworzy ani na niego nie czeka); instalator, który
  kończy się w ciągu 5 s z kodem 2, nie jest próbą tylko wtedy, gdy ten mutex w tej chwili istnieje (kod 2 daje też
  stary deinstalator przy zajętym pliku), a takie nieliczone ponowienia trwają najwyżej 10 min czuwania; mutexy
  strażnika i potwierdzenia pomocnika mają inne nazwy) przestaje, usuwa swój wpis i pokazuje „Aktualizacja do X nie
  udała się · Spróbuj ponownie · Pobierz”, a gdy brakuje instalatora, pokazuje to samo okno od razu. Stan „nieudane” dla
  X wstrzymuje na tym komputerze automatyczną instalację X; wznawia ją tylko „Spróbuj ponownie” (zapisuje nowy plik
  zadania z licznikami od zera) albo nowsze wydanie. Okna strażnika nigdy nie zabierają fokusu (są pokazywane bez
  aktywacji, SW\_SHOWNOACTIVATE, bez stylu WS\_EX\_NOACTIVATE, a po starcie ręcznym albo kliknięciu ikony liczą się jako
  okna otwarte kliknięciem i mają przycisk na pasku zadań, D229) i pokazują się tylko przy starcie uruchomionym ręcznie
  albo po kliknięciu ikony strażnika; przy starcie z autostartu, a w czasie bloku sesji albo zajęć i 30 min przed nim
  zawsze, są tylko ikoną w zasobniku z kropką; strażnik trzyma wtedy żądania zasilania i ekranu od swojego startu, aż
  pomocnik aplikacji, którą uruchomił, potwierdzi blokadę (rozdział Bloki), najwyżej 60 s, i nigdy w „Odcinam się”.
  Każdy start właściciela zadania (z aplikacji, z autostartu, z ręki albo ponowny) zwiększa w pliku zadania licznik
  startów zaraz po wzięciu mutexu właściciela, więc jedno logowanie z dwoma strażnikami liczy się raz; licznik liczy
  tylko kolejne starty bez czystego końca, a zeruje go tylko znacznik „czysty koniec”, który właściciel zapisuje tuż
  przed zwykłym wyjściem (po „odłożono”, „zakończono” albo przekazaniu startu żywemu właścicielowi); start z --after
  nigdy go nie zeruje, a CI sprawdza strażnika, który pada zaraz po zapisie „odłożono”. Przy liczniku 4 właściciel nie
  instaluje i nie uruchamia nowego strażnika, tylko zapisuje „nieudane”, usuwa swój wpis Run i uruchamia aplikację z
  banerem, a gdy zadanie pokazuje, że instalator już ruszył, i pliki nie zgadzają się z manifestem, zamiast startu
  pokazuje „Aktualizacja do X nie udała się · Spróbuj ponownie · Pobierz”; aplikacja, która widzi licznik 4, robi to
  samo. Nieobsłużony wyjątek strażnika w roli właściciela zadania zapisuje log, zamyka obiekt zadania (z
  KILL\_ON\_JOB\_CLOSE, więc instalator kończy się razem z nim) i zwalnia blokady, uruchamia nowego strażnika z tym
  samym zadaniem oraz identyfikatorem i czasem startu swojego procesu w parametrze --after, odłączonego i poza obiektem
  zadania, i kończy się przez TerminateProcess, bez okna błędu i bez raportu błędów Windows; nowy strażnik najpierw
  czeka na koniec tamtego procesu, a gdy zapis licznika się nie udał, nowego strażnika nie ma. Tak samo działa pomocnik
  instalacji. Gdy wpis strażnika jest wyłączony w Menedżerze zadań (StartupApproved), aplikacja instaluje tylko przy
  wyjściu i w nocy i mówi to w ustawieniach. Każda gałąź strażnika kończy się startem aplikacji, jeśli nie działa i ma
  kompletne pliki, chyba że strażnik wystartował z autostartu, a autostart aplikacji jest wyłączony. Wpis strażnika
  usuwa też nowa wersja przy pierwszym starcie, a deinstalator (customUnInstall poza aktualizacją) najpierw zamyka
  strażnika po nazwie jego programu, a potem usuwa wpisy strażnika i folder update, więc strażnik nigdy nie instaluje
  aplikacji usuniętej ręcznie. Instalator startuje wstrzymany (CREATE\_SUSPENDED), trafia do obiektu zadania strażnika
  albo pomocnika i dopiero wtedy rusza; nigdy sam nie uruchamia aplikacji (bez --force-run, poza ścieżką z FI przy
  niedostępnym pomocniku), bo proces potomny dziedziczy obiekt zadania; aplikację uruchamia strażnik albo pomocnik, poza
  tym obiektem. Gdy przypisania do obiektu zadania nie da się zrobić, przerwanie zamyka drzewo procesów po
  identyfikatorze. Aplikacja uruchamia strażnika i pomocnika jako procesy odłączone, bo inaczej zamknęłyby się razem z
  nią. Instalator jest przerywany po 10 min. Aplikacja nigdy nie czeka w folderze instalacji: przy starcie, jeszcze
  przed blokadą jednej kopii i bez pomocnika, czyta w update tylko plik zadania (a przy stanie „FI” otwiera też plik
  instalatora, tylko do odczytu i zapisu, bez obcinania). Plik zadania ma numer formatu; gdy go nie ma, jest
  nieczytelny, ma nieznany numer albo stan „odłożono” lub „nieudane”, aplikacja startuje normalnie, bez opóźnienia
  (nieczytelny plik zapisuje w logu). Stan „FI” (ścieżka bez pomocnika, rozdział Timer) rozstrzyga sama aplikacja: przy
  żywym instalatorze (według rozdziału Timer, najwyżej 10 min czuwania) starsza wersja i wersja X uruchomiona bez
  „--updated” kończą się w ciągu 1 s; inaczej aplikacja najpierw bierze blokadę jednej kopii, a dopiero potem zapisuje
  stan: wersja nowsza niż X „zakończono” bez porównania z manifestem X, wersja X przy rozmiarach plików zgodnych z
  manifestem „zakończono” i startuje normalnie, a przy niezgodnych „nieudane” z cichym banerem „Aktualizacja do X nie
  dokończyła się · Spróbuj ponownie · Pobierz”, który wraca przy każdym starcie X po każdym nieudanym zadaniu X, aż
  „Spróbuj ponownie” naprawi instalację albo pliki znów zgodzą się z manifestem (wtedy „zakończono” i usunięty wpis
  strażnika, D316), a starsza „nieudane” z banerem „Aktualizacja do X nie udała się · Spróbuj ponownie · Pobierz”. Gdy
  działa wersja wyższa niż X, kończy zadanie i usuwa wpis strażnika; gdy działa X, robi to tylko przy stanie
  „zakończono”. W pozostałych przypadkach sprawdza plik update\\\<X>\\guard.lock, który strażnik trzyma otwarty do
  zapisu, z dostępem innych tylko do odczytu, i w którym jego główna pętla co 5 s zapisuje identyfikator procesu i
  sygnał życia z licznikiem, który rośnie przy każdym zapisie; żywy znaczy, że licznik się zmienił, bez porównywania
  zegarów, a nieczytelny odczyt jest ponawiany; aplikacja próbuje otworzyć plik do zapisu (zajęty znaczy, że strażnik go
  trzyma) i czyta sygnał; jeden odczyt trwa kilka ms, a rozstrzygnięcie, czy strażnik żyje, wymaga dwóch odczytów w
  odstępie 6 s. Gdy strażnik żyje (licznik zmienił się między dwoma odczytami w odstępie 6 s), aplikacja dopisuje linię
  z argumentami swojego startu (--hidden, adres regulatedday:// albo brak) do pliku update\\\<X>\\handover.jsonl i w
  ciągu 1 s się zamyka; strażnik bierze widoczny start przed ukrytym i ostatni adres. Strażnik zapisuje sygnał także
  między krokami i co 32 MB przy liczeniu SHA-256; sygnał rośnie tylko, gdy bieżący krok postępuje, a każdy krok ma
  termin (instalator 10 min czuwania, inne kroki 60 s), po którym sygnał ustaje, więc aplikacja traktuje strażnika jak
  zawieszonego. Po zajęciu guard.lock strażnik najpierw go czyści i zapisuje identyfikator i czas startu swojego procesu
  oraz sygnał; aplikacja przed zamknięciem zawieszonego strażnika sprawdza nazwę programu i czas startu tego procesu.
  Gdy plik jest zajęty, a licznik nie zmienił się przez 30 s (odczyty co 10 s), strażnik się zawiesił: aplikacja zamyka
  jego proces (obiekt zadania zamyka wtedy instalator) i uruchamia nowego strażnika, który naprawia instalację. Gdy plik
  jest wolny, aplikacja uruchamia strażnika z tym plikiem przekazania i czeka najwyżej 60 s, aż dowolny strażnik zajmie
  plik, a licznik jego sygnału się zmieni (koniec uruchomionego przez nią strażnika kończy czekanie tylko wtedy, gdy
  guard.lock jest wolny przy dwóch próbach w odstępie 1 s, bo inny strażnik, np. ten z autostartu przy logowaniu, mógł
  go już zająć); inaczej usuwa wpis strażnika, porównuje rozmiary plików z manifestem i – gdy działa X z plikami
  zgodnymi z manifestem – zapisuje „zakończono” bez banera (D316), a w pozostałych przypadkach zapisuje „nieudane” i
  startuje normalnie z cichym banerem „Aktualizacja do X nie dokończyła się · Spróbuj ponownie · Pobierz”, więc nigdy
  nie zamyka się bez śladu; awaria przy plikach niezgodnych z manifestem nie liczy się jako awaria wydania. Proces,
  który uruchomił instalator (strażnik przy starcie Windows, a przy wyjściu, „Zainstaluj teraz” i w nocy pomocnik
  instalacji), trzyma nazwany mutex i guard.lock do swojego końca, także przez czekanie na potwierdzenie startu nowej
  wersji, więc działa najwyżej jeden; porzucony mutex (strażnik zginął) liczy się jak wolny. Pomocnik instalacji jako
  właściciel działa jak strażnik: zapisuje w guard.lock rolę, identyfikator i czas startu procesu i sygnał z licznikiem,
  czyta handover.jsonl, a widoczny start przekazany w czasie instalacji przy wyjściu uruchamia aplikację po instalacji;
  sprawdzenie przed zamknięciem zawieszonego właściciela przyjmuje oba programy. Ikonę w zasobniku „Trwa aktualizacja do
  X od 03:12 · Uruchom mimo to” pokazuje wtedy strażnik, a przy starcie uruchomionym ręcznie (bez --hidden) także małe
  widoczne okno bez fokusu z tym samym tekstem, bo Windows 11 chowa nowe ikony zasobnika; „Uruchom mimo to” przerywa
  zadanie instalatora, sprawdza pliki według manifestu i przy niepełnych najpierw je naprawia, a potem uruchamia
  aplikację z argumentami z pliku przekazania. Przy pierwszym starcie nowej wersji aplikacja porównuje swoją wersję i
  wersję Electrona z manifestem; niezgodność uruchamia strażnika jak przerwana instalacja. Po uzyskaniu blokady jednej
  kopii aplikacja usuwa foldery update\\\<v> wersji nie nowszych niż działająca, w których nie ma pliku zadania w stanie
  innym niż „zakończono” ani zajętego guard.lock, z pominięciem zablokowanych plików, które próbuje usunąć przy
  następnym starcie; pobrane, jeszcze niezainstalowane wydanie czeka w update\\\<X>\\download i nie jest usuwane. Plik
  zadania i inne pliki wspólne aplikacji, pomocnika i strażnika są zapisywane przez plik tymczasowy i zamianę nazwy (w
  C# przez zmianę nazwy z semantyką POSIX, a gdy system jej nie ma, przez MoveFileEx z zastąpieniem i zapisem na dysk, z
  ponawianiem do 2 s, bo zwykła zamiana nie udaje się, dopóki ktoś czyta plik), otwierane do odczytu z dzieleniem zapisu
  i usuwania, a czytający ponawia odczyt zajętego pliku 3 razy w ciągu 1 s, a brak pliku znaczy brak, bez czekania;
  sygnał w guard.lock jest pisany w miejscu przez trzymany strumień. Instalator jest jednym kliknięciem, tylko dla
  użytkownika i bez wyboru folderu (oneClick, perMachine: false, stały nsis.guid), więc nigdy nie pyta „dla mnie czy dla
  wszystkich” ani o uprawnienia administratora.
- Po nocnej instalacji znacznik w danych aplikacji każe nowej wersji wystartować ukrytej w zasobniku, a „Co nowego”
  czeka na pierwsze otwarcie okna głównego (D229). Udaną instalację potwierdza plik „uruchomiono wersję X” (w danych
  aplikacji, poza folderem update, z identyfikatorem próby z pliku zadania, więc plik z wcześniejszej próby się nie
  liczy) zapisany przez nową wersję w ciągu 180 s (inaczej właściciel zadania pokazuje „Uruchom ręcznie”), a przy
  instalacji przy wyjściu kod wyjścia instalatora i zainstalowana wersja; nigdy pojawienie się okna. Test aktualizacji w
  CI sprawdza cztery ścieżki: z oknem, ukrytą, przy starcie Windows i przerwaną; dwie ostatnie są symulowane, bo na
  maszynie CI nie da się zalogować do Windows. Zadania CI na Windows (jedno budowanie, testy równolegle na kilku
  maszynach, T4833) przechodzą ścieżki aktualizacji i samotest pomocnika po ustawieniu strefy „Central European
  Standard Time” i kultury pl-PL. CI uruchamia też naraz dwóch
  strażników i aplikację, w obu kolejnościach, robi 10 000 równoległych zapisów i odczytów pliku zadania między C# i
  Node bez ani jednego braku pliku i sprawdza, że widoczny start strażnika i wymuszony wyjątek nie zmieniają okna na
  pierwszym planie. Zadanie CI w strefie środkowoeuropejskiej przechodzi też ścieżkę ręcznie uruchomionego instalatora i
  sprawdza, że jego znacznik różni się od zegara o mniej niż 5 s (czas w NSIS liczony 64-bitowo). CI sprawdza też, że
  przy otwarciu aplikacji w czasie instalacji prowadzonej przez pomocnika instalator biegnie raz i nic nie jest
  zamykane, a wyjątek w strażniku w trakcie kopiowania plików i przed startem instalatora kończy się zainstalowaną i
  uruchomioną aplikacją bez ponownego logowania, wyjątek powtarzany przy każdym starcie i nieudany zapis licznika kończą
  się najpóźniej przy czwartym starcie stanem „nieudane” i uruchomioną aplikacją, cztery logowania z „odłożono” kończą
  się uruchomioną aplikacją i późniejszą instalacją X, mutex instalatora trzymany przez test nie zatrzymuje instalacji
  na zawsze, plik zablokowany przed deinstalacją kończy się po dwóch próbach banerem „nie udała się”, tryb strażnika z
  identyfikatorem procesu, który właśnie się skończył, wypisuje {"ok": false}, a instalator spowolniony zmienną RD\_\*
  do 60 s instaluje się do końca; test 10 000 zapisów liczy też zapisy, którym skończyły się ponowienia, i nieczytelne
  odczyty. Nieudane pobranie nowszej wersji zachowuje wersję pobraną wcześniej. Opis zmian z CHANGELOG pokazuje się jako
  „Co nowego”.
- Log błędów i awarii rotuje w trakcie działania i ogranicza powtarzane błędy. Zawieszone, zamknięte albo uszkodzone okno jest obsłużone dla każdego okna. Przycisk „Otwórz logi”.

**Domyślne ustawienia typów dni** (propozycje do zmiany w kreatorze; minimum regeneracji wszędzie 90 min, w dniu regeneracyjnym 150 min; bazowa pora snu to wcześniejsza z pory snu typu i pobudki następnego dnia minus docelowy sen)

| Typ dnia | Budżet pracy | Maksimum granicy | Pobudka | Pora snu | Limit projektów | Sesje |
| --- | --- | --- | --- | --- | --- | --- |
| Zwykły | 9 h | 19:00 | 06:00 | 22:00 | 4 h | tak (pon–pt) |
| Weekend | 3 h | 16:00 | 08:00 | 00:00 | 5 h | nie |
| Zjazd stacjonarny | 10 h | 20:00 | 06:00 | 22:00 | 2 h | nie |
| Zjazd zdalny | 9 h | 18:00 | 07:30 | 23:30 | 3 h | pytaj |
| Regeneracyjny | 2 h | 14:00 | 08:00 | 23:00 | 2 h | nie |
| Wolne (liczby tylko do prognozy, dzień poza grą) | 0 h | 16:00 | 08:00 | 00:00 | 5 h | nie |

**Macierz ustawień**

| Ustawienie | Domyślnie | Zakres | Gdzie |
| --- | --- | --- | --- |
| Ustawienia typów dni (tabela wyżej) | jak w tabeli | budżet 0–16 h, maksimum 12:00–23:59, pobudka 04:00–12:00, także pobudka dnia (przesunięcie w tygodniu przesunięcia sesji nie schodzi przed 04:00), pora snu 20:00–03:59, minimum regeneracji 0–240 min, limit projektów 0–8 h | wspólne, z datą obowiązywania |
| Docelowy sen | 8 h | 6–10 h | wspólne, z datą obowiązywania |
| Warstwa sesji dla typu i dnia tygodnia | jak w tabeli wyżej | tak, nie, pytaj | wspólne, z datą obowiązywania |
| Godziny i strefy sesji | Londyn 02:00–05:00 i NY 08:00–11:00 czasu NY | dowolne | wspólne, z datą obowiązywania |
| Kategorie: klasa, koszty, miejsce, tło, „nie licz do energii, gdy niezaczęta w tle” (D648), ochrona, nie usypiaj, kontakt, tryb zajęć, nie przerywa regeneracji | tabele w Modelu energii i Blokach | koszty od −100 do 100 (D568) | wspólne, z datą obowiązywania |
| Rezerwa energii | 15 | 0–20 | wspólne, z datą obowiązywania |
| Bufor przejścia | 5 min | 0–30 min, 0 = wyłączony | wspólne, z datą obowiązywania |
| Bufor propozycji granicy | 15 min | 0–60 min | wspólne, z datą obowiązywania |
| Tolerancja trafności (nagroda „Trafne szacowanie” i Statystyki, UX13) | 15%, nie mniej niż 5 min | 5–50% | wspólne, z datą obowiązywania |
| Przesunięcie pory snu | do 2 h na noc | 0–2 h | wspólne, z datą obowiązywania |
| Wyjątek granicy | do +3 h; ostrzeżenie od 3. wyjątku w miesiącu | próg ostrzeżenia 1–10 | wspólne, z datą obowiązywania |
| Przypomnienia | plan poranny 30 min po pobudce, najpóźniej 20 min przed pierwszym blokiem stałym pracy, nie przed pobudką; rytuał 30 min przed efektywną porą snu | 0–120 min, 0 = wyłączone (przy „najpóźniej przed blokiem stałym” – bez tej granicy); zawsze poza ciszą nocną i trybem sesji; cicha linia w pasku i ciche powiadomienie Windows („Plan poranny”, UX13) | wspólne, z datą obowiązywania |
| Moduły: energia i sygnały, prośby, projekty, gra, woda | wszystkie włączone | włączony, wyłączony | wspólne, działa od razu |
| Przypomnienie o wodzie | co 45 min, przy przejściu po 30 min | 15–120 min, przy przejściu zawsze 2/3 odstępu; wyłącza je moduł wody | wspólne |
| Propozycja przerwy po ciągłej pracy | po 90 min, przerwa 15 min | 30–240 min, 0 = wyłączona; przerwa 5–60 min | wspólne |
| Sugestia samotności po kontakcie | 30 min | 10–180 min, 0 = wyłączona | wspólne |
| Skutki sygnałów | okulary i zatyczki: bodźce −10; więcej bujania: głowa, emocje i bodźce −5 (ciało nie, D522); drażnią pytania: emocje −10 | 0–30 | wspólne, z datą obowiązywania |
| Próg bezczynności (nadgodziny i koniec bloku bez zobaczonego „Dalej?”, D231; z wejścia, a program symulujący ruch myszy podtrzymuje blok) | 10 min | 5–60 min | wspólne, z datą obowiązywania |
| Pytanie o nieobecność | po 30 min | 10–120 min | wspólne, z datą obowiązywania |
| Bloki poza komputerem jednym ciągiem (D553) | wyłączone | włączone, wyłączone | wspólne, z datą obowiązywania |
| Bloki przy komputerze jednym ciągiem (D570, D620) | wyłączone | włączone, wyłączone | wspólne, z datą obowiązywania (liczone w minucie planowanego końca bloku) |
| Podpowiedzi długości z historii (N6, D569, D625; „Plan dnia”): „zwykle trwa … · Przyjmij” przy „Długość” bloku i „Szacunek” sprawy | włączone; od 5 bloków, różnica od 20 % i co najmniej 10 min | włączone, wyłączone; 3–30 bloków; 5–100%; 5–60 min | wspólne, działa od razu |
| Regeneracja po bloku (D386, D569, D708 p. 5, D711, D712 – do 1.42 „Bufory dekompresji”; „Plan dnia”): po bloku od progu długości (plan z „Przedłuż”), którego koszt całego bloku w którejkolwiek puli jest równy progowi tej puli albo wyższy (cztery progi – G, E, B, C, D711), aplikacja proponuje regenerację nad osią „Dziś” (dziś i dni przyszłe): „Regeneracja po „X” (N min) · Wstaw” – nigdy nie wstawia się sama (D708 p. 5); długość z kosztu całego bloku (najwyższy z głowy, emocji i bodźców: 5 min na każde 6 punktów, 5–20 min, D696; długość bloku jej nie zmienia); linia mówi o propozycji po bloku, który kończy się najwcześniej, i o długości, którą „Wstaw” zapisze (przyciętej do miejsca przed najbliższym blokiem stałym, który nie biegnie, i przed porą snu; bez miejsca – bez linii). „Wstaw” (D712) zapisuje ZWYKŁY blok kategorii Regeneracja „po bloku” X – ten sam rodzaj co „Wstaw regenerację tutaj” (N3), sposób dobrany jak w N3 (najtańszy w puli, której koszt bloku najwyższy spośród pul ponad progiem) – i rozsuwa kolejne bloki jak każde wstawianie (dziś według prognozy na żywo; po niej bez bufora przejścia – regeneracja sama jest przerwą, D713); blok „po bloku” X stoi po tej regeneracji, „Koniec pracy” jej nie parkuje, a „Usuń” odwołuje ją na dzień (propozycja nie wraca); linia „Wstawiono regenerację po „X” · Cofnij”. Bez propozycji po bloku, po którym stoi już regeneracja „po bloku” albo którą usunąłeś. Przełącznik „Regeneracja po bloku: auto / zawsze / nigdy” (D711, D713) – przy bloku (panel „Dziś”, nowy blok, „Szablony”, serie; w „Tygodniu” i „3 dniach” w okienku kosztu kafelka i w okienku nowego bloku), przy rutynie, wariancie i podkategorii („Ustawienia” → „Kategorie”, od dziś) jako domyślny dla bloków bez własnego (blok: własny → rutyny (tylko blok kategorii rutyn) → wariantu → podkategorii → „auto”; grupa drzewa – bez pozycji; seria przekazuje swoją wystąpieniom): „zawsze” – propozycja niezależnie od kosztu i progu długości (poniżej każdego progu kosztu – 5 min), „nigdy” – bez propozycji mimo kosztu; wyłączone propozycje w Ustawieniach wyłączają wszystko. Bufory zapisane przez 1.42 (pole `origin: "decompress"` w pliku dnia) – bez przepisywania pliku: czytane jako Twoje bloki Regeneracji swojej długości (kafelek, kolor, nazwa kategorii albo sposobu, energia, edycja, przesuwanie, „Równolegle” – jak każdy blok) | wyłączone; próg 45 min; progi G/E/B/C po 9 (całego bloku) | włączone, wyłączone; długość 15 min – 4 h; każdy próg 1–100 (zapisany przez 1.42 jeden próg „koszt od” – ×3 we wszystkich czterech pulach, najwyżej 100) | wspólne, z datą obowiązywania (progi liczone w chwili planowanego końca bloku) |
| „Gorszy dzień” (D570, D587; „Plan dnia”): propozycja po check-inie z gorszym stanem (wynik puli ≤ 65) w co najmniej dwóch pulach; o ile wcześniej kończyć pracę w gorszy dzień (przycisk w planie porannym jest zawsze) | propozycja wyłączona; 60 min | włączona, wyłączona; 0–4 h | wspólne, z datą obowiązywania (minuty – w chwili przyjęcia) |
| Pasek pulpitu pod oknami (D229) i jego miejsce, pulsowanie paska przy 5 i 0 min (D225), tryb sesji, tryb zajęć | włączony, lewy dolny róg, wyłączone, tak, tak | — | ten komputer |
| Zawsze na wierzchu (D291) | wyłączone | wyłączone, pasek pulpitu, pasek pulpitu i panel ikony | ten komputer |
| Powiadomienia Windows i dźwięki dla każdego zdarzenia (także świętowania), głośność | powiadomienia włączone tylko według D230, dźwięk wyłączony, głośność 50% | 0–100% | ten komputer |
| Panel ikony i pasek pulpitu niewidoczne na nagraniach i udostępnianiu ekranu | włączone | — | ten komputer |
| Automatyczna instalacja aktualizacji w nocy | włączona | — | ten komputer |
| Start z Windows, zasobnik | włączone | — | ten komputer |
| Folder danych, miejsce kopii zapasowych | wybór w kreatorze | — | ten komputer |
| Skala interfejsu | 100% | 90–150% | ten komputer |
| Jasność tła, grafiki i akcentów okna głównego i widgetu; tekst zostaje czytelny | 100% | 50–100% | ten komputer |
| Animacje okna głównego | włączone | — | ten komputer |
| Używam tego komputera na zajęciach stacjonarnych (D224) | według kreatora | — | ten komputer |

- Ustawienia wspólne są w rd.json, a ustawienia komputera w jego config.json.
- Każda zmiana ustawienia czytanego przez silnik albo grę działa domyślnie od jutra. „Od dziś” dopisuje do dnia nową migawkę z chwilą zmiany, a ocena dnia zawsze używa migawek zapisanych w dniu. Wyjątkiem są moduły, które działają od razu, i pora snu, która zależy od jutrzejszej pobudki, więc zmiana od jutra przelicza dzisiejszą porę snu według reguł z Modelu dnia.
- Gdy przy tych ustawieniach minimum regeneracji nie zmieściłoby się przed porą snu (ta sama funkcja co twardy koniec), ustawienia pokazują ostrzeżenie, ale zapis jest możliwy. Tylko wartości spoza zakresu schematu są odrzucane, z komunikatem.
- Nieczytelny config.json nigdy nie jest nadpisywany: aplikacja wstrzymuje wtedy tylko zapisy ustawień tego komputera, także autostartu, i ponawia odczyt co 15 s. Dane wspólne zapisują się normalnie.
- Każdy limit w schemacie ma taki sam limit w polu edycji. Tekst generowany przez aplikację jest przycinany, a nie odrzucany.
- Liczby spoza tej macierzy (np. drugie pytanie „Dalej?” po 30 min, histereza rezerwy plus 5, koszt przełączenia 2, mapowanie objawów) są stałymi; zmienia je tylko przegląd kalibracji albo nowa wersja reguł.

## Konwencje interfejsu

Te zasady obowiązują każdy ekran i każdy typ rekordu: blok, prośbę, szablon, rutynę i ustawienie. W ICTTJ audyt znalazł około 90 miejsc, gdzie moduły robiły to samo inaczej.

| Konwencja | Zasada |
| --- | --- |
| Tworzenie | Ctrl+N tworzy rekord w bieżącym widoku: blok w planie, zadanie w „Sprawach” (Skrzynka, D383), szablon wśród szablonów; w „Tygodniu”, „3 dniach” i Kalendarzu – okienko nowego bloku (niżej, „Pamięć okresu i klawisze okresów”) |
| Usuwanie | zawsze z przyciskiem „Cofnij” przez 10 s; usunięty rekord zostaje w historii; „Usuń” przy zaczętym bloku kończy go w tej chwili i zdejmuje z planu, a jego przebieg zostaje w dniu jako „poza planem” i liczy się do budżetu i energii (D336) |
| Del | usuwa zaznaczony element po pytaniu (D462, niżej); Backspace i Del w polu tekstowym nic takiego nie robią |
| Zaznaczanie wielu | Ctrl+klik, Shift+klik, Shift+strzałki, Ctrl+A, Esc; prawy przycisk – menu „Zmień N …”; zmiana od razu, linia z „Cofnij” (D527–D531, niżej) |
| Historia | każdy rekord ma historię zmian z przywracaniem; „Historia” przy rekordzie (panel bloku dnia – historia jego dnia, panel serii – edytowanej części serii; menu „…” i rozwinięcie sprawy; nagłówek edytora szablonu i rutyny) otwiera ekran „Historia” z tym rekordem wybranym (filtr i szukanie czyszczone), rekord bez wersji – dymek „Ten rekord nie ma jeszcze wersji w historii.”; gdy odczytu historii nie udało się zrobić – dymek błędu i zdanie „Nie udało się odczytać historii – spróbuj za chwilę.” zamiast „pusta”; lista ma szukanie po słowach w nazwie rekordu (każde słowo musi pasować; dzień także po dacie RRRR-MM-DD), filtr rodzajów z liczbami i licznik „x z y” (UX18, D565 P26). **„Ostatnio usunięte” (N24):** przycisk „Usunięte · 30 dni” (także przy pustej historii; niezapamiętywany – Historia otwiera się na wersjach) pokazuje zamiast rekordów to, co usunięto w ostatnich 30 dniach (liczonych od chwili usunięcia – Twojej edycji, także zapisanej później przy niedostępnym folderze) i czego nadal nie ma: bloki dni (Twój blok wyjęty z planu i blok szablonu odwołany na dzień; przeniesiony na inny dzień nie jest usunięty), sprawy, rutyny, szablony, serie (usunięta = zarchiwizowana, D381; seria bez pliku, np. po „Cofnij” jej utworzenia, nie jest usunięta) i wydarzenia – pogrupowane, z nazwą jak w reszcie okna, przy bloku dzień i godziny, „usunięto <data godzina>”, z tym samym szukaniem, filtrem rodzajów i „x z y”. „Przywróć” odkłada dokładnie dawny zapis: blok na te same godziny swojego dnia bez rozsuwania innych (nakładanie się dozwolone, D72; blok szablonu – odwołanie zdjęte), rekord taki, jak przed usunięciem (seria – z archiwum, z końcem sprzed usunięcia, tylko póki jest w archiwum), razem z dokładnie tymi załącznikami, które zabrało to usunięcie (ich id zapisane z usunięciem; te zdjęte wcześniej osobno zostają w koszu; listy załączników nie da się teraz odczytać – „Przywróć” wyłączone z powodem „Nie udało się teraz odczytać załączników – spróbuj za chwilę”); potem znika z listy, tak samo jak rzecz odtworzona inaczej („Cofnij”, drugi komputer); dymek „Przywrócono: <nazwa>” ma „Cofnij” przez 10 s. Blok dnia zamrożonego – „Przywróć” wyłączone z powodem „Dzień zamrożony – nie można zmienić”; blok, który stał zaraz po bloku, którego nie ma już w planie – wyłączone z powodem „…przywróć albo przenieś z powrotem najpierw tamten”. Blok liczy się na dniu swojego ostatniego usunięcia (starsze z innych dni nic nie mówią); blok przeniesiony potem na inny dzień, blok, którego przeniesienie cofnięto (dzień, z którego go przeniesiono, już nie mówi, że poszedł tutaj), bloki zdjęte z dni zmianą serii („Powtarzaj” – blok staje się pierwszym wystąpieniem, „Zakończ serię”, „Cała seria”, „Usuń serię”; pojedyncze wystąpienie odwołane na dzień – tak), blok, którego usunięcie cofnięto (znowu w pliku dnia albo bez odwołania – także gdy zszedł potem z planu z innego powodu), rekord (także seria), którego usunięcie czeka jeszcze w kolejce, i blok szablonu, z którego zdjęto tylko Twoją zmianę (stoi dalej z szablonu), nie są usunięte; godziny bloku szablonu – jak stanie po zdjęciu odwołania (dzień policzony od nowa: pobudka dnia, D334, miejsce serii, D401). Lista czyta się ponownie po zmianie danych najwyżej co 30 s i od razu po „Przywróć” i „Cofnij”; szukanie znajduje blok też po dniu (RRRR-MM-DD, DD.MM.RRRR); nieudany ponowny odczyt mówi „Nie udało się odczytać usuniętych – spróbuj za chwilę.” nad dotychczasową listą. Blok zakotwiczony pokazuje godziny, od których stanie po przywróceniu. Część danych nieczytelna – zdanie „lista może być niepełna” zamiast „Nic nie zostało usunięte…”. Bloki usunięte przed wersją z N24 nie są na liście (nie zapisano ich usunięcia) |
| Edycja pól | zapis przy opuszczeniu pola albo Enterze, nie przy każdym klawiszu; Esc anuluje edycję, kolejny Esc zamyka okno; jeden porządek obsługi Esc |
| Szkice | nowy blok nie ma „Dodaj” (D461): zapisuje się przy pierwszym zatwierdzonym polu albo gdy go opuścisz; niezapisany formularz (nowy blok czekający na wymianę, krok kreatora) przetrwa przejście na inny ekran. Karta wydarzenia całodniowego: klik obok zapisuje, gdy tytuł niepusty, pusty (albo bez zmian) zamyka bez zapisu, Esc i „Anuluj” odrzucają (D563 P4, zmienia D405). Niezapisana reguła serii („Zapisz zmianę serii”) albo powtarzania sprawy („Zapisz powtarzanie”) przy wyborze innej pozycji pyta „Zapisać zmianę serii?” / „Zapisać zmianę powtarzania?” · Zapisz · Odrzuć (Esc zostaje; D563 P5). „Pomiń” pierwszego check-inu, jego wpisane odpowiedzi i „Pomiń” niezamkniętych dni zostają do końca dnia przy zmianie ekranu, inny dzień zaczyna od czysta (D563 B5) |
| Tylko do odczytu | wyraźne oznaczenie; brak komunikatów o sukcesie zapisu |
| Dymki | zwykły dymek znika sam (5 s, z „Cofnij” 10 s) i ma `role="status"`; dymek błędu (zapis, folder, odczyt) zostaje, dopóki go nie zamkniesz „×” (`role="alert"`); wyjątek, który znika sam: błąd z „Cofnij” (jego czas); odmowa wartości pola nie daje dymka – jej powód stoi tylko pod polem, w oknie na komputerze i na telefonie (D959, zastępuje część D347 o komunikacie w rogu); wyjątek (D981): odmowa pola okienka „Nowy blok” „Tygodnia” albo panelu bloku „Dziś” w zatwierdzeniu, które zamyka okno (klik poza okienkiem, zmiana ekranu, „Zamknij”, tło i „×” arkusza, przesunięcie arkusza, inny blok, nowy szkic, ekran ze szkicem), mówi powód także jednym czerwonym dymkiem z czasem 6 s; powód, który już stał pod polem, klik obok szkicu (panel zostaje), „Anuluj”, „Odrzuć”, Esc, „po bloku”, panele „Szablonów” i serii – bez dymka (T5325); odmowa, przy której nic nie trzeba naprawiać, nie jest błędem: wiersz rytuału, którego już nie ma – bez dymka (D947); dzień już zamknięty, pozycja wiersza już rozstrzygnięta, bloki, których nie ma już do potwierdzenia – zwykły dymek (D942, D943, D945); każdy dymek błędu zostawia wiersz w `main.log` („okno: czerwony dymek – <ekran>: <tekst>”, bez nazw i ścieżek – T5203, T5208, T5210–T5214); identyczny dymek (ten sam tekst i rodzaj, bez „Cofnij”) się nie dubluje; limit 4 dotyczy zwykłych dymków bez „Cofnij” (przy nadmiarze odpada najstarszy z nich) – błąd, który stoi, i dymek z „Cofnij” nie odpadają nigdy (stos bywa wtedy dłuższy); jeden dymek „Cofnij” naraz: nowy zastępuje stojący (wcześniejsza zmiana zostaje na stosie – Ctrl+Z, „⋯ → Cofnij ostatnią zmianę”), na telefonie jeden dymek naraz – nowy „Cofnij” albo nowy zwykły dymek zamyka też stojący zwykły dymek bez przycisku, byle nie z tej samej czynności (młodszy niż 1 s zostaje, np. ostrzeżenie o nałożeniu obok „Dodano blok · Cofnij”; „Cofnij” i czerwony błąd, który czeka na „×”, i błąd z „Cofnij” – ponowienie kroku – zostają), a przesunięcie dymka palcem w bok go zamyka (D976) (UX18, D565 P26) |
| Listy i filtry | filtry pokazują liczby wyników i dają się wyczyścić jednym przyciskiem; zapamiętywane w jeden sposób, na danym komputerze |
| Puste stany | wyjaśniają, dlaczego nic nie widać, i proponują akcję; „Szablony”, lista serii i „Rutyny” mówią jednym zdaniem, czym jest szablon, seria i rutyna; lista serii jest widoczna zawsze (bez serii – podpowiedź „Powtarzaj” w panelu bloku); rutyna mówi, w których szablonach i seriach jest użyta (F9, D565 P24) |
| Liczniki | jeden format „x z y” wszędzie poza kafelkiem osi i paskiem pulpitu (D565 P24, D440 zostaje): kroki w panelu bloku i w wierszu sprawy „✓ 1 z 4”, dzień wydarzenia „(2 z 3)”; kafelek „✓ 1/4” i pasek „krok 1/4” bez zmian |
| Eksport CSV | bloki, prośby i check-iny; średnik, BOM, przecinek dziesiętny, polskie daty |
| Skróty | zapisywane „Ctrl+K”, „Ctrl+klik”, „Shift+klik” (D565 P24); „Prośba” tylko jako rodzaj sprawy, „Sprawa” – nazwa ogólna; „Zaplanuj…” na stronie Spraw otwiera formularz, w panelu stawia od razu; przypisane do klawiszy fizycznych, bez Ctrl+Alt, sprawdzone na polskim układzie; lista skrótów w aplikacji; Ctrl+K – wyszukiwarka (niżej) |
| Szybkie kliknięcia | zapis zawsze z najnowszej wartości, zapisy w kolejce; podwójne kliknięcie nie duplikuje |
| Pierwsze wyświetlenie | bez mignięcia niewłaściwego widoku |

- **Zatwierdzanie przed przejściem:** każda zmiana widoku albo dnia, akcja z widgetu, Ctrl+S i zamknięcie najpierw zatwierdzają aktywne pole.
- **Czas i długość:** godzina 00:00–03:59 w dniu logicznym dostaje oznaczenie „+1”. Długość można wpisać jako „90”, „1:30” albo „1h30”. Data jest wszędzie DD.MM.RRRR (D565 P24: także w Historii, Pokoju i oknie dni szablonu; „21.11.2026 14:30” przy chwili), a każde pole daty przyjmuje „.”, „-”, „/” albo spację, jedno- i dwucyfrowy dzień i miesiąc, osiem cyfr („21112026”) i „2026-11-21”; data wpisana bez roku („3.01”) oznacza najbliższą przyszłą taką datę; w polu daty cyfry to zawsze data (nigdy godzina): cztery („2111” = 21.11, jak „21.11”), trzy („311” = 3.11 – tylko podział D + MM, „131” to „Nie ma takiego dnia.”) i sześć („211126” = 21.11.2026, rok 20RR), a słowa „dziś”, „jutro”, „pojutrze”, dzień tygodnia („pt” – najbliższy od jutra, w piątek następny piątek; tylko w polach eksportu minionych dni – ostatni przed dziś) i „+3” / „-3” (za 3 dni / 3 dni temu, „+0” = dziś, najwyżej 999 dni) dają datę od dziś (D660; szybki zapis tych cyfr nie bierze za datę); dni tygodnia mają jeden skrót („pn wt śr cz pt sb nd”); pola liczb całkowitych odrzucają ułamki. Przy każdej godzinie początku bloku stoi pole „Koniec” (D464; panel bloku w „Dziś”, „Więcej”, szablony i serie, okienko „Nowy blok” w „Tygodniu”, „Postaw na osi” w Sprawach, wykłady w ustawieniach i w kreatorze): wpisany koniec zmienia długość (początek zostaje), nowa długość zmienia koniec; koniec nie później niż początek to następna doba, z dopiskiem „+1 dzień” (22:00, koniec 9:00 – blok 11 h; koniec równy początkowi – 24 h; koniec krótszy niż 5 min po początku albo dłuższy niż doba – odrzucony z komunikatem); przy bloku „po bloku” koniec to napis „ok. 15:20” z prognozy. Błędna wartość jest odrzucana z komunikatem w rogu okna i z tym samym powodem pod polem, dopóki wartość pozostaje odrzucona (do kolejnej zmiany pola albo Esc) – we wszystkich polach, także w godzinie wpisywanej w odpowiedzi o dniu (D347).
- **Długość bloku na osi dnia (D365):** na osi „Dziś” i „Szablonów” blok z własną godziną, który się nie zaczął, ma uchwyty na krawędziach (pasek 6 px, po najechaniu jaśnieje, kursor pionowej zmiany rozmiaru): dolna zmienia koniec, górna start przy tym samym końcu, co 5 min, najkrócej 5 min. W trakcie przeciągania obok krawędzi widać godziny i długość; zapis jak w polu „Długość” (te same ostrzeżenia, nic nie blokuje – D72). Kliknięcie bez ruchu (próg 4 px) dalej otwiera blok do edycji (D305). Trwający blok ma tylko uchwyt dolny (jego działanie – „Przedłużenie i przekroczenie”); sesja, wykład i zjazd – żadnego (blok z dawnym oznaczeniem drugiej zmiany ma uchwyt jak każdy blok swojej kategorii, D467).
- **Długość z historii (N6, D569, D625; część E9 – tylko czas):** pod polem „Długość” panelu bloku (też nowy blok, „Szablony” i serie; nie w panelu dnia minionego ani bloku zaczętego, nie przy sesji, wykładzie i zajęciach zjazdu – ich długość daje harmonogram; D712: regeneracja wstawiona po bloku – jak każdy blok) i pod wierszem sprawy („Szacunek”, nie przy zrobionej) spokojna linia „zwykle trwa 45 min · Przyjmij” (długość jak wszędzie – „1 h 15 min”; tytuł „mediana z 7 bloków w 90 dniach”), gdy mediana faktycznego czasu co najmniej 5 zakończonych bloków tej podkategorii z ostatnich 90 dni (bez dziś) zaokrąglona do 5 min różni się od wpisanej o co najmniej 20 % i co najmniej 10 min (oba progi naraz). Faktyczny czas to minuty, w których blok biegł (od startu do końca, bez pauz); liczą się tylko bloki zakończone Twoją reakcją („Skończyłem”, „Dalej”, „Koniec pracy”, ostatni krok, odpowiedź na pytanie) – nie te, które aplikacja skończyła sama o planowanym końcu (blok stały, sesja, dojazd według planu, ciąg poza komputerem, blok z tyłu grupy) ani blok stały kliknięty po planowanym końcu (koniec przycięty do planu), chyba że koniec poprawiłeś („Skończył się o …”); nie trwające, odwołane, zaparkowane, skończone nieobecnością, zamknięciem aplikacji albo bezczynnością, wiersz rytuału „odbył się” ani bufor dekompresji (jego długość daje ustawienie); cały log dnia, także z poprawkami po zamrożeniu. Zadanie porównuje się z blokami swojej podkategorii (bez niej – „Inne”), prośba – z blokami próśb, w których była jedna prośba (prośba bez wpisanego szacunku – bez podpowiedzi). Nic nie zmienia się samo: „Przyjmij” zapisuje medianę tak jak wpisanie jej w pole, potem linia znika. Progi i wyłącznik – Ustawienia → „Plan dnia” (działają od razu).
- **Nowy blok z siatki (D366, D371):** przeciągnięcie po pustym miejscu osi („Dziś”, „Szablony”, kolumna dnia w „Tygodniu”) ustawia od razu początek i koniec nowego bloku (co 5 min, najkrócej 5 min, próg 4 px; w trakcie widać pasmo z godzinami i długością). W „Dziś” i „Szablonach” po puszczeniu otwiera się panel edycji nowego bloku z tym początkiem i długością (w „Szablonach” tak samo jak po zwykłym kliknięciu pustej osi – blok godzinny na pełnym kwadransie), a w „Dziś” do czasu zapisu blok stoi na osi jako szkic (D466: kafelek z przerywaną ramką i godzinami, idzie za początkiem, końcem i długością z panelu; znika po odrzuceniu, po zapisie jest zwykłym kafelkiem); samo kliknięcie osi bloku nie tworzy – w „Dziś” goły klik w puste miejsce osi nie robi niczego, ani szkicu, ani panelu, a nowy blok daje tylko przeciągnięcie (D496; w „Szablonach” klik dalej daje blok na kwadrans, zapisany od razu – dymek „Dodano blok · Cofnij” przez 10 s zdejmuje go po identyfikatorze – także gdy w tym czasie wpisano nazwę, bez pytania o konflikt; blok już usunięty – „nie ma czego cofać”, D563; blok, który rozsunął inne, ma zamiast dymku linię „Przesunięto N bloków · Cofnij”, D367); kolumna godzin przy osi działa jak oś – poza „Dziś”: tam klik (dotknięcie) kolumny godzin pokazuje przy tej godzinie (co 15 min) przycisk „+ Blok 9:15” (D953 b, wyjątek od D496 na komputerze), a na telefonie także dotknięcie wolnego miejsca osi (D952, ZP-3; przewijanie, przytrzymanie i tryb „Zaznacz” bez zmian); dotknięcie przycisku otwiera szkic o tej godzinie jak „+ Blok” (D461, D845), a na godzinie zajętej przez blok (kolumna godzin) – szkic nowego bloku obok niego od tej godziny (D963, „Blok obok z własnym startem” w rozdziale „Bloki”, „Bloki w tle”); klik gdzie indziej, przewinięcie albo Esc chowa przycisk. W „Tygodniu” klik w pusty fragment kolumny dnia (albo przeciągnięcie) otwiera w tym miejscu małe okienko nowego bloku obok kolumny: kategoria (ostatnio dodana z okienka albo z panelu nowego bloku w „Dziś”, za pierwszym razem „Inne”; pamięć tego okna na tym komputerze), początek, koniec i długość (godzina albo długość przeciągnięcia; D464), bez „Dodaj” (D461): Enter w nazwie albo klik poza okienkiem zapisuje blok w tym dniu o tej godzinie (dla dziś z wymianą jak w „Dziś”), Esc i „Anuluj” odrzucają go, „Więcej” – pełna edycja w „Dziś” z blokiem jeszcze niezapisanym (szkic jak niżej). Przeciągnięcie przez kilka dni (w obie strony, w obrębie tygodnia; bez ruchu w górę i w dół – godzina od miejsca startu, jak klik) daje zakres wielodniowy: pasmo w każdej kolumnie, jedno okienko („Nowy blok · wt–cz 10:00–11:30”), zapis (Enter w nazwie, klik poza okienkiem) wstawia osobny blok w każdym dniu o tych godzinach (dzień z nieczytelnym plikiem – komunikat z jego nazwą, reszta zapisana, w okienku zostają tylko te, które się nie zapisały); „Więcej” jest wtedy ukryte; wymiana tylko dla dzisiejszego bloku, przed zapisem pozostałych. Dzień, który już minął, jest ostrzeżeniem w okienku („Ten dzień już minął.”, w zakresie z nazwami dni) – zapis dalej możliwy (D72). Dzień w „Tygodniu” otwiera klik w nagłówek dnia albo w blok (blok jest wtedy zaznaczony w „Dziś”, D462), nie w pustą kolumnę.
- **Nowy blok zapisuje się sam (D461):** w panelu nowego bloku w „Dziś” (przeciągnięcie po osi, „+ Blok”, Ctrl+N, „Więcej” z „Tygodnia”) nie ma „Dodaj” ani „Anuluj”. Blok jest szkicem, dopóki nie zatwierdzisz pierwszego pola (Nazwa – także Enter, Kategoria, Początek, Koniec, Długość, rutyna, notatka; wpisane i zatwierdzone pole liczy się także wtedy, gdy ma wartość, którą już pokazywało); wtedy zapisuje się z tym polem (zwykły blok „Inne” z godziną i długością szkicu) – dla dziś z wymianą jak dotąd (okno wymiany pojawia się od razu), a panel zostaje na zapisanym już bloku i dalej zapisuje każde pole przy opuszczeniu, jak w istniejącym. Szkic zrobiony z zamiarem – przeciągnięciem po osi, „+ Blok”, Ctrl+N albo „Więcej” z „Tygodnia” – zapisuje się też takim, jaki jest, gdy klikniesz gdzie indziej poza panelem (w oś, kafelek innego bloku, przycisk, nagłówek), „Zamkniesz” panel, otworzysz inny blok albo nowy szkic, zmienisz dzień albo ekran (menu, Ctrl+cyfra, wyszukiwarka). Goły klik osi szkicu nie robi (D496); Esc (po wpisanym tekście – drugi) odrzuca nietknięty szkic, którego zapis się jeszcze nie zaczął; szkic ruszony (zmienione pole albo dodany krok) albo już zapisywany Esc zostawia jak „Zamknij” – zapisany, jaki jest, panel się zamyka. Zapis sam mówi „Dodano blok · Cofnij” (10 s; „Cofnij” zdejmuje blok; po zapisie z rozsunięciem bloków cofa je pasek albo linia Tygodnia). Czekająca wymiana (okno bez odpowiedzi) zostawia szkic w oknie jak dotąd (A6-17). Pole albo krok zmienione w czasie trwającego pierwszego zapisu czeka na jego koniec i zapisuje się zaraz po nim – każda zmiana osobno, po kolei, z własnym wynikiem (odmowa albo pytanie po konflikcie dotyczy tego pola); pierwszy zapis odmówiony – zmiany zostają w szkicu. Przykłady (testy `tests/e2e/block-autosave.spec.ts`, `tests/web/block-end.test.ts`, `tests/web/draft-save.test.ts`): kliknięcie osi – bez kafelka i panelu, plik dnia bez zmian; „+ Blok” – kafelek z przerywaną ramką i godzinami; Esc – kafelek i panel znikają; „+ Blok” i „Zamknij” – blok „Inne” na godzinę w pliku; „+ Blok”, Początek 20:00 Enter – blok „Inne” 20:00–21:00 w pliku, panel dalej otwarty, Koniec 22:30 Enter – długość 2 h 30 min; „+ Blok” o 02:20 przy bloku pracy o 03:00 (szkic na 03:30 +1), po zatwierdzeniu planu Początek 3:30 Enter – okno wymiany od razu, jak za dnia; „+ Blok”, wpisana nazwa bez opuszczenia pola, klik w tytuł dnia – blok z tą nazwą. W okienku „Nowy blok” w „Tygodniu” zapis robi Enter w nazwie albo klik poza okienkiem (blok w każdym z wybranych dni, z godzinami wpisanymi w polach, także jeszcze niezatwierdzonymi; okienko otwarte gołym kliknięciem siatki i nietknięte – klik poza nim nic nie zapisuje; po przeciągnięciu albo zmianie pola – zapisuje, „Dodano 3 bloki · Cofnij”), a Esc i „Anuluj” odrzucają; zmiana tygodnia klawiaturą zamyka okienko bez zapisu. Klik poza okienkiem, który musi poczekać, nie robi nic więcej (nie otwiera nowego okienka, dnia ani ekranu – okienko zostaje): gdy dzisiejszy blok wymaga wymiany, otwiera okno wymiany; gdy dzisiejszy dzień jeszcze się liczy, zapis idzie, gdy się policzy, a gdy nie policzy się w 10 s – komunikat „Nie dodano bloku – dzisiejszego dnia nie da się teraz policzyć. Spróbuj za chwilę.” (testy `tests/web/week-new-leave.test.ts`). **Na telefonie (D845, zastępuje tu D461):** nowy blok z „+ Blok” ma „Dodaj” i „Odrzuć”; pierwsze zatwierdzone pole go nie zapisuje – „×”, tło i ściągnięcie arkusza odrzucają szkic nietknięty, a zmieniony zapisują (jak w „Tygodniu”); „Dodaj” zapisuje go takim, jaki jest, „Odrzuć” odrzuca zawsze.
- **Dwa szablony na ten sam typ i dzień tygodnia (D563, P3; D72 – bez blokady):** dzień bierze szablon swojego typu z dniem tygodnia, a gdy go nie ma – domyślny typu (bez dni); gdy pasuje kilka, cicho wygrywa ten o mniejszym identyfikatorze (reguła zostaje – dlatego okno to mówi). Edytor szablonu pokazuje wtedy ramkę: „Ten sam dzień ma też inny szablon – pn, wt: szablon „Poranek” wygrywa – tych dni ten szablon nie tworzy”, a w szablonie, który wygrywa – „pn: ten szablon wygrywa z „Wieczór””; dwa domyślne dla typu zderzają się jak dzień tygodnia („domyślny dla typu”), domyślny i szablon dnia tygodnia – nie, zarchiwizowany i inny typ – nie. Lista szablonów dopisuje „· nieużywany” przy szablonie, który przegrywa na wszystkich swoich dniach. „+ Szablon” przy istniejącym domyślnym dnia zwykłego zaczyna od pierwszego dnia tygodnia, którego nie ma żaden szablon tego typu (nie od zajętego poniedziałku); gdy wszystkie dni są zajęte – bez dni tygodnia (drugi domyślny, który przegrywa, dopóki nie dostanie dni); bez domyślnego – jako domyślny. Identyfikator nowego szablonu jest zawsze większy od identyfikatorów istniejących, więc nowy nigdy nie przejmuje po cichu dni starszego.
- **Del usuwa zaznaczony element (D462):** kliknięcie zaznacza element (dostaje fokus i obwódkę jak zaznaczony blok osi), a Del – nie Backspace – otwiera okno „Usunąć „<nazwa>”?” z przyciskami „Usuń” (domyślny, Enter) i „Anuluj” (Esc); po potwierdzeniu idzie ten sam kod co przycisk elementu, więc „Cofnij” przez 10 s i słowa przycisku zostają: blok odwołany z szablonu pyta „Odwołać „<nazwa>” na ten dzień?” z przyciskiem „Odwołaj”. Dotyczy: bloków w „Dziś” i „Szablonach”, wydarzeń całodniowych (karta otwarta klikiem w pasek), spraw (wiersz), kroków bloku i zadania, kroków rutyny, załączników, rutyn, szablonów i serii z list (klik w pozycję listy). Blok serii nie pyta drugi raz: pytanie o zakres („Tylko to · To i następne · Cała seria”) jest potwierdzeniem (tak samo krok bloku serii, dopóki zakres zmian w otwartym panelu nie jest wybrany). Po „Usuń” usuwa się element taki, jaki jest w tej chwili (blok rozpoczęty w czasie pytania kończy timer); zniknął w tym czasie – nic; zmieniła się jego nazwa – pytanie wraca z nową. Rutyna, szablon i seria na liście – tylko pozycja kliknięta (zaznaczona), nie ta, do której doszedł Tab. Del w polu tekstowym (pole, notatka bloku), w liście wyboru, przy otwartym oknie, z Ctrl, Alt, Shift i przy przytrzymanym klawiszu nic nie robi poza zwykłym działaniem klawisza; przyciski „Usuń” i „×” działają jak dotąd – od razu, z „Cofnij”. W „Tygodniu”, „3 dniach” i „Agendzie” klik w blok otwiera jego dzień w „Dziś” z blokiem zaznaczonym (D366, jak w „Agendzie”) – Del działa tam; miesiąc nie ma zaznaczanych pozycji. Przykłady (testy `tests/e2e/delete-key.spec.ts`, `tests/web/delete-key.test.ts`): klik w kafelek „Drugi” w „Dziś”, Del – „Usunąć „Drugi”?”, Esc – blok zostaje, Del i Enter – blok znika, „Cofnij” przywraca go; klik w blok w „Tygodniu”, Del, „Usuń” – blok usunięty z dnia; klik w pole „Nazwa” bloku i Del – kasuje znak, bez pytania; klik w brzeg wiersza w „Sprawach”, Del, Enter – sprawa usunięta, „Cofnij” ją przywraca.
- **Zaznaczanie wielu i zmiany grupowe (D527–D531, ciąg Z, 1.28.0):** dotyczy Spraw (listy i panel „Sprawy” przy osi), osi „Dziś” i „Szablonów”, „Tygodnia”, „3 dni”, Kalendarza i drzewa „Kategorii” w Ustawieniach (D608 – „Zaznaczanie w „Kategoriach”” niżej); pasek pulpitu bez zaznaczania; „Agenda” i paski bloków w komórkach miesiąca – na końcu tego punktu (N18, D596, D597). **Zaznaczanie:** klik jak dotąd (D462) – zaznacza tylko kliknięty element i go otwiera (w „Tygodniu” i „3 dniach” – dzień w „Dziś”); Ctrl+klik (bez ruchu, próg 4 px – z ruchem to kopia) dokłada albo zdejmuje element bez otwierania; Shift+klik dokłada zakres od kotwicy – ostatnio klikniętego elementu (na osi i w widokach wielodniowych w kolejności początku, przez kilka dni; w Sprawach w obrębie jednej listy, w jej kolejności; w Kalendarzu dni po kolei); Shift+strzałki przesuwają koniec zakresu od kotwicy; Ctrl+A zaznacza wszystko widoczne (dzień albo szablon, cały „Tydzień” albo „3 dni”, lista Spraw, w której jest kotwica); Esc najpierw zatwierdza pole i zamyka panel (jeden porządek Esc), potem czyści zaznaczenie. W Sprawach Ctrl+klik łączy sprawy z różnych list. Zmiana dnia, tygodnia, szablonu albo ekranu czyści zaznaczenie; element, który zniknął (usunięty na drugim komputerze), wypada z zaznaczenia. Przy dwóch i więcej zaznaczonych nad widokiem stoi „Zaznaczone: 4 · 3 h 20 min · energia −18 G · −6 E · −4 B · −2 C” (łączny czas bloków albo szacunków; koszt – suma kosztów całych bloków (D695), w punktach pul, zużycie z minusem, regeneracja z plusem; Kalendarz – „Zaznaczone dni: 7”). **Menu (D528):** prawy przycisk na zaznaczonym elemencie – „Zmień 4 bloki” (sprawy, dni) dla całego zaznaczenia; na elemencie spoza zaznaczenia – zaznacza tylko jego i otwiera menu; Shift+F10 i klawisz menu – na zaznaczeniu z fokusem; na pustej osi nic. Menu jest oknem aplikacji w HTML (nie systemowym), strzałki i Enter wybierają, Esc zamyka; podmenu dla list wyboru. ✓ przy wartości wszystkich zaznaczonych, „—” przy części; pozycja, która do żadnego nie pasuje, jest wyłączona z powodem w podpowiedzi („Żaden blok nie jest niezaczęty”). W „Dziś” (dzień bieżący) menu zaczyna się od pozycji chwili: „Skończyłem: <nazwa>” na kafelku bloku biegnącego – na pierwszym planie albo w tle (D675) –, gdy zaznaczony jest tylko on (D669), i „Odbył się wg planu” dla zaznaczonych minionych niezaczętych bloków (także kilku – pozostałe zostają, D670); gdy nie pasują, ich nie ma. „Zaparkuj” bierze też biegnący blok (poza stałym i sesją) i zapauzowany (D682), „Odwołaj” – tylko niezaczęte. Pozycje – bloki: podkategoria i wariant, koszt (okienko jak na kafelku z „Jak podkategoria”), rutyna, „Przesuń o…” (wcześniej / później o 5, 15, 30, 60 min i pole na własną długość: „45”, „1:30”), „Przesuń resztę dnia o…” (te same kroki dla bloków elastycznych od zaznaczonych do końca dnia – niżej, N17), „Przenieś na dzień…” (kalendarz, każdy blok zachowuje godzinę, rozsuwanie w dniu docelowym D367), „Odwołaj”, „Zaparkuj” (pod każdą szara linijka – co stanie się z blokiem, D967; powód wyłączonej pozycji stoi pod nią także na komputerze); na górze menu „Start” pojedynczego niezaczętego bloku dzisiejszego „Dziś” (D869), zaraz pod nim (bez „Start” – na górze) „Dodaj blok równolegle” pojedynczego bloku „Dziś” (D953 a: szkic nowego bloku z domyślną długością w grupie równoległej bloku, od jej startu – jak blok upuszczony na niego, D492; pełna grupa – zaraz po niej z notą; blok miniony, skończony albo zdjęty z planu – pozycja wyłączona z powodem), na telefonie dalej „Zaznacz”; „Usuń” – ostatnia pozycja, po kresce, w kolorze ostrzeżenia (D967; menu otwarte myszą albo Shift+F10 nie stoi na „Start”, „Dodaj blok równolegle”, „Zaznacz” ani „Usuń” – Enter od razu nic nie usuwa ani nie startuje, T4653; fokus idzie za wskaźnikiem tylko, gdy ten się rusza – menu przycięte do okna albo przesunięte otwarciem podmenu pod stojącym wskaźnikiem nie oddaje fokusu pozycji pod nim, T4830); w „Szablonach” bez trzech działań dnia; sprawy: „Przenieś na listę” (Skrzynka, Dziś, W tym tygodniu, Kiedyś / Może), kategoria, szacunek, „Zrobione” / „Przywróć”, „Zaplanuj…”, „Usuń”; Kalendarz: działania, które zaznaczone dni już mają (typ dnia, kopia dnia, zjazd). Del na zaznaczeniu – jedno pytanie „Usunąć 4 bloki?” (Enter usuwa, Esc anuluje); jeden blok zaznaczony Ctrl+klikiem w „Tygodniu” – „Usunąć „<nazwa>”?” (UX17); zaznaczenie z blokiem serii – zasada „Tylko to”. **Zapis i skutek (D529):** zmiana zapisuje się od razu jedną zmianą każdego dotkniętego pliku dnia (szablonu, spraw); bez podglądu. Linia „Zmieniono 4 bloki · najniższa energia 52 → 44 · Cofnij” (energia – gdy zmiana dotyka dziś albo dnia z prognozą energii i ją zmienia) stoi przez 15 min w oknie (T1541, nie w pasku pulpitu): nad osią „Dziś”, nad kolumnami „Tygodnia” i „3 dni”, na stronie szablonu, w Sprawach i w Kalendarzu; kolejna zmiana grupowa zastępuje linię. Typ jednego dnia w Kalendarzu nie ma linii grupy, tylko dymek „Typ dnia 14.12.2026: Wolne · Cofnij” (10 s; D563): „Cofnij” przywraca typ i zajęcia zjazdu, które zmiana typu zdjęła, a dzień zmieniony od tego czasu zostaje z komunikatem (jak linia). Dzień, którego zapis spotkał pytanie o zmianę z innego komputera albo został odrzucony (uszkodzony plik), nie liczy się w linii ani w „Cofnij”: linia dopisuje „1 dzień czeka na odpowiedź” / „1 dzień niezapisany” (dlaczego – komunikat zapisu). „Cofnij” przywraca tylko zmienione pola wszystkich elementów naraz; element zmieniony od tego czasu zostaje, jaki jest, z komunikatem (D313); dzień, którego „Cofnij” teraz nie zapisało (odmowa, plik nieczytelny), czeka z linią na kolejne „Cofnij”, które robi już tylko jego; dzień, którego cofnięcie spotkało pytanie, rozstrzyga odpowiedź (komunikat „1 dzień czeka na odpowiedź”, nie wysyłany drugi raz). Koszt zaczętego bloku (zdarzenie dnia, D501) zapisuje się niezależnie od pliku dnia. Bloki zaczęte, sesje z warstwy sesji, wykłady, zajęcia zjazdu i bloki zakotwiczone są pomijane przy zmianach, których nie przyjmują jako pojedynczy blok (przesunięcie, przeniesienie, odwołanie, parkowanie; podkategoria i koszt – jak w panelu bloku), i policzone w linii: „Zmieniono 3 · pominięto 2: zaczęty, sesja”. Blok serii zmienia się jak „Tylko to”, w linii dopisek „bloki serii – tylko te dni”. **Sprawy na osi (D530):** „Zaplanuj…” otwiera okienko „Od której?” – dzień (domyślnie dziś) i godzina (podpowiedź: początek najbliższego wolnego miejsca od teraz w tym dniu); Enter stawia sprawy jedna za drugą w kolejności listy, każda jak „Zaplanuj” jednej (rozsuwanie D367), linia „Zaplanowano 3 · Cofnij” zdejmuje wszystkie bloki. **Miejsca pod polami (D659):** w okienku „Od której?” i w formularzu „Zaplanuj…” jednej sprawy na stronie Spraw pod polami dnia i godziny stoją najwyżej 3 przyciski z najbliższymi lukami 7 dni (dziś od teraz), w których mieści się sprawa albo cała grupa jedna za drugą – „dziś 15:40”, „jutro 09:00”, „cz 13:30”. Luka i start jak w „Rozłóż w luki” (D624: siatka 5 min, od teraz i pobudki do maksimum i pory snu, bez przesuwania innych bloków; jedna luka – jedno miejsce, jej pierwszy start); własny niezaczęty blok planowanej sprawy nie zajmuje miejsca. Kolejność: najpierw miejsca, które najmniej obniżają najniższą energię dnia (ta sama liczba co „najniższa energia 52 → 44” w linii po zmianie; bez energii – bez różnicy), potem najbliższe. Podpowiedź przycisku: pełna data, godziny i „najniższa energia 52 → 48” (dzień bez check-inu – „· przyjęte”). Klik wpisuje dzień i godzinę w pola tak, jak wpisane ręcznie – planuje dopiero „Zaplanuj” („Postaw na osi”). Żadnego miejsca w 7 dniach – szary napis „Brak wolnych miejsc w 7 dniach”; dzień, którego nie da się teraz odczytać, jest pominięty (bez miejsc – wtedy bez napisu). Przyciski pojawiają się, gdy dni są policzone – okienko na nie nie czeka; miejsce dzisiejsze, którego start minął (10:00 o 10:00:01), znika od razu i klik w nie nic nie wpisuje, a szukanie rusza od następnego punktu siatki. **Mini-„Dziś” pod polami (D658, D694):** pod przyciskami miejsc stoi mała pionowa oś dnia z pola „Dzień” – jak oś „Dziś”, ale tylko do wyboru (bez przeciągania, zaznaczania i edycji): godziny po lewej, bloki dnia z nazwami i godzinami w kolorach kategorii (równoległe i w tle obok siebie, w pasach jak w „Dziś”), okno ok. 3 godzin wokół godziny z pola „od”, przewijane po całym dniu; wolne miejsca (te same luki co „Rozłóż w luki” i przyciski D659, dziś od teraz; własny niezaczęty blok planowanej sprawy w dniu dzisiejszym albo późniejszym nie zajmuje miejsca i jest pokazany jako schodzący z osi – przerywany, razem z niezaczętymi blokami ustawionymi „po:” nim, które zapis też zdejmuje – zaczęty (biegnący, przerwany, skończony) blok „po:” nim nigdy nie znika: zostaje w dniu z własnym startem tam, gdzie stał w planie dnia (gdy plan nie daje mu godziny w dobie – od chwili, w której się zaczął), bez „po:”, a bloki „po:” nim zostają przy nim (T3140), tak samo przy każdym ponownym planowaniu sprawy; w dniu minionym stary blok zostaje, jak zostawia go zapis), miejsca z przycisków zaznaczone (cienka kreska przy lewej krawędzi), część minionej doby przyciemniona z linią „teraz”. Cień sprawy (grupy – każdej jedna za drugą) stoi tam, gdzie stanie przy dniu i godzinie z pól, a bloki, które rozsunie (D367), na nowych miejscach ze starym miejscem przerywanym – to ten sam rachunek co zapis „Postaw na osi” / „Zaplanuj”; pod osią „Stanie 09:15–09:45 · przesunie 2 bloki” (grupa – „Staną …”; liczba ta sama co „Przesunięto N bloków” paska po zapisie – blok „po:” przesuniętym idzie za nim, ale się nie liczy). Cień na bloku, którego nie da się rozsunąć (stały, zaczęty, sesja), jest różowy z „nachodzi na „…””, zapis jak dotąd (D72). Klik w wolne miejsce wpisuje godzinę klikniętego punktu (siatka 5 min, przesunięta tak, by cała sprawa albo grupa mieściła się w luce; luka krótsza – jej początek; Enter na luce – jej początek) – jak wpisana ręcznie, planuje dopiero przycisk; klik w miejsce dziś już minione, w cień albo w blok przesunięty na podglądzie nad luką nic nie zmienia. **Klik w blok (D694)** otwiera menu (prawy przycisk i Shift+F10 też; strzałki, Enter, Esc): „Godzina tutaj” wpisuje start bloku do pola „od” (jak klik w lukę), a „Równolegle z „<nazwa>”” stawia sprawę (grupę – wszystkie) obok tego bloku jak upuszczenie na niego (D492): staje w grupie bloku, zaczyna z nią i ma własną długość, blok zostaje na pierwszym planie, sprawa w tle; grupa pełna (do „Najwięcej bloków naraz”) – sprawa zaraz po grupie z notą „Najwyżej N bloki naraz – zmienisz w Ustawieniach”, grupa spraw – do limitu obok, reszta jedna po drugiej zaraz po grupie; blok zaczęty – obok od teraz, sprawa czeka na „Zacznij” (nic nie startuje sama, D72); sprawa już w grupie bloku z inną długością w polu dostaje nową długość (ten sam blok), z tą samą – „Już razem – bez zmian”. Podgląd liczony od razu tym samym rachunkiem co zapis (cień obok bloku w osobnym pasie, bez „nachodzi na”; w polu „od” godzina, na której sprawa stanie; pod osią „Stanie 09:30–10:00 · Równolegle z „…””); blok wybrany jest obrysowany. Pozycja „Równolegle” jest wyłączona z powodem przy buforze dekompresji i bloku minionym, a na bloku tej sprawy – z podpowiedzią „To blok tej sprawy” (T3346). Wybór „obok” puszcza się po wpisaniu godziny w „od”, kliknięciu w lukę albo zmianie dnia (także przyciskiem miejsca); nic nie jest zapisane przed „Postaw na osi” / „Zaplanuj”, a po zapisie dymek mówi „Równolegle z …”, notę pełnej grupy albo „Już razem – bez zmian”; blok, który zniknął z planu w międzyczasie – „Obok tego bloku nie da się już postawić – nic nie zapisano.”. Zmiana dnia albo wybór przycisku przestawia oś na ten dzień i cień na tę godzinę. Dzień jeszcze nieodczytany – „Liczę dzień…”, nieczytelny albo taki, którego odczyt się nie udał – „Nie mogę teraz odczytać tego dnia.” zamiast osi (także gdy wcześniej był odczytany) i wtedy „Zaplanuj” / „Postaw na osi” są wyłączone z tym powodem w podpowiedzi, bez proponowanej godziny – nic nie zapisują ani na nic nie czekają; w trakcie nowego odczytu oś pokazuje dzień, jak był ostatnio odczytany (jak całe okno). Dzień jeszcze nigdy nieodczytany: „Postaw na osi” wyłączone z podpowiedzią „Liczę dzień…”, „Zaplanuj” okienka zostaje i czeka na odczyt (podpowiedź „Liczę dzień…”); bez godziny w polu i bez propozycji – „Brak wolnego miejsca tego dnia – wpisz godzinę.”. Proponowana godzina (pole „od” przed wpisaniem) i „Zaplanuj” wiersza panelu „Sprawy” przy „Dziś” i w „Tygodniu” liczone są na tym samym dniu co luki – bez własnego starego bloku planowanych spraw (od dziś). Panel „Sprawy” przy „Dziś” i w „Tygodniu”: „Zaplanuj” jednej sprawy nie ma pól (stawia w najbliższym wolnym miejscu), „Zaplanuj…” zaznaczonych – to samo okienko „Od której?” z mini-„Dziś”. Przeciągnięcie zaznaczonych spraw z panelu „Sprawy” na oś stawia pierwszą w miejscu upuszczenia, kolejne zaraz za nią; z Ctrl – kopie spraw. **Przeciąganie grupy (D531):** przeciągnięcie zaznaczonego bloku przesuwa wszystkie zaznaczone, które da się przeciągnąć (D305), o tę samą różnicę czasu i dni; w trakcie każdy stoi na swoim nowym miejscu z przerywaną obwódką, Esc odwołuje; bloki, które trafiłyby na dzień miniony albo poza widok, zostają; niezaznaczone stoją – zajęte miejsca nie rozsuwają się same (D708, zastępuje D367 przy przesuwaniu: linia „Nakłada się na N bloków · Rozsuń”); Ctrl – kopia grupy (oryginały zostają; kopie stoją na swoich godzinach jak wklejanie D707, linia ostrzega o nakładaniu). Linia „Przeniesiono 3 · 1 został – już trwa · Cofnij”; jedno „Cofnij” przywraca wszystkie dni (dzień zmieniony od tego czasu zostaje z komunikatem). Upuszczenie, gdy pod wskaźnikiem dzień miniony – odrzucone (kursor zakazu). Przykłady (testy ciągu Z): Ctrl+klik „A” i „C” w „Dziś”, Shift+klik „E” – zaznaczone A, C, D, E (kotwica C); klik „B” – zaznaczony tylko B i otwarty jego panel; Esc przy otwartym panelu – panel się zamyka, B zostaje zaznaczony, drugi Esc – nic zaznaczone; zaznaczone 4 bloki, w tym zaczęty, prawy przycisk → podkategoria „Analiza” – 3 zmienione, linia „Zmieniono 3 bloki · pominięto 1: zaczęty · Cofnij”, „Cofnij” – podkategoria wraca, inne pola zostają; 3 sprawy w Skrzynce, „Przenieś na listę → Dziś” – w „Dziś”, „Cofnij” – w Skrzynce; 3 sprawy (30, 15, 30 min), „Zaplanuj…” 14:00 – bloki 14:00, 14:30, 14:45; „Przesuń o… → później 15 min” na 2 blokach 10:00 i 11:00 – 10:15 i 11:15; bloki poniedziałku 9:00 i 10:00 przeciągnięte na środę 10:00 – środa 10:00 i 11:00, kolejne bloki środy zostają (D708: „Nakłada się na N bloków · Rozsuń”), „Cofnij” – oba dni jak przed; Kalendarz (klik w dzień dalej go otwiera): Ctrl+klik 7.12, Shift+klik 13.12, prawy przycisk → „Wolne” – 7 dni, jedno „Cofnij”. **„Agenda” i paski miesiąca (N18, D596, D597):** „Agenda” – Ctrl+klik w blok zaznacza go bez otwierania (zwykły klik otwiera blok w jego dniu jak dotąd), Shift+klik zaznacza zakres w kolejności listy (dzień, potem godzina), Ctrl+A – wszystkie bloki pokazanych dni (nie z pola), Esc czyści; zaznaczone mają obwódkę, nad listą stoi „Zaznaczone: 3 · 2 h” (bez energii – „Agenda” jej nie liczy), prawy przycisk i Shift+F10 na bloku – „Zmień N bloków” (zaznaczony – całe zaznaczenie, niezaznaczony – tylko on), Del przy ≥ 2 – „Usunąć N bloków?”; zmiany idą tą samą linią „Zmieniono N bloków · Cofnij” co „Tydzień”, a inny okres („Następne 7 dni”) zaczyna bez zaznaczenia. Miesiąc – na pasku bloku (nie wydarzenia całodniowego, nie „+N”) w komórce Ctrl+klik zaznacza blok i nie dochodzi do komórki (dzień się nie zaznacza), Shift+klik zaznacza zakres po dacie i godzinie wśród pasków widocznych w miesiącu, zwykły klik w pasek otwiera dzień jak dotąd; Ctrl i Shift na pasku bloku zaznaczają blok, w pozostałej części komórki (numer dnia, puste miejsce) – dzień, jak dotąd; zaznaczenie bloków i dni wykluczają się (zaznaczenie jednego zdejmuje drugie); Ctrl+A przy zaznaczonym bloku bierze wszystkie paski bloków miesiąca, bez zaznaczonego bloku – dni miesiąca jak dotąd; Esc czyści najpierw bloki; prawy przycisk na pasku zaznaczonego bloku – „Zmień N bloków”, na pasku niezaznaczonym i na komórce – menu dnia jak dotąd (pasek nie bierze fokusu klawiatury, więc Shift+F10 działa na komórce); w pasku działań Kalendarza obok „Zaznaczone dni: N” stoi „Zaznaczone: 3 bloki · 2 h”; zmiany idą linią Kalendarza „Zmieniono N bloków · Cofnij”. Agenda i miesiąc nie liczą kosztów kafelków (T2608, T954), więc napis nie ma energii, a pozycja „Koszt…” w ich menu jest wyłączona z podpowiedzią „Koszt zmienisz w „Tygodniu”, „3 dniach” albo w „Dziś”” (okno pokazałoby fałszywe zera i nadpisało prawdziwy koszt; T2614) – w „Tygodniu”, „3 dniach” i „Dziś” zostaje czynna.
- **Zastosuj i odwołaj szablon w wybrane dni (D540–D552, 1.29.0):** w edytorze szablonu przyciski „Zastosuj do…” i „Odwołaj w…”, każdy z menu „Dziś”, „Jutro”, „Wybierz dni…”. Okno dni: miesiąc (klik – dzień, Ctrl+klik – dokłada albo zdejmuje, Shift+klik – zakres od ostatniego, przeciągnięcie – zakres) i pola „Od”, „Do” w formie DD.MM.RRRR (jak każde pole daty: „.”, „-”, „/”, „3.01”; D565 P24); osiem cyfr bez znaków rozdzielenia staje się datą od razu („19112026” → „19.11.2026”); najwyżej 366 dni. To samo okno (`DaysDialog`) wybiera dni w „Skopiuj ten dzień do…” – z polami „Od” i „Do”, dzień kopiowany oznaczony „ten dzień” i nigdy celem. „Zastosuj” kopiuje bloki wersji szablonu obowiązującej w danym dniu (dla dnia przed pierwszą wersją – pierwszej) do planu dnia w godzinach szablonu; sesje szablonu przychodzą jako sesje dnia; typ, budżet, maksimum i pobudka dnia zostają; późniejsza edycja szablonu tych dni nie zmienia. Kolizja – nakładanie się w czasie (bloki w tle nie kolidują). Dni bez bloków szablonu, w których coś koliduje, pytają raz: „Uzupełnij luki” (tylko bloki mieszczące się w wolnym czasie; zakotwiczony do pominiętego – też pominięty; blok równoległy stoi zawsze w czasie pierwszego bloku swojej grupy: bloki jednej grupy nie kolidują ze sobą, gdy pierwszy wypada, bloki obok też – „pominięto N (obok pominiętego)”, chyba że grupa jest już w planie innym blokiem; ponad „Najwięcej bloków naraz” – „pominięto N (grupa pełna)”, bloki grupy nigdy nie są odwoływane) albo „Nadpisz plan” (kolidujące bloki dnia odwołane); sesje, wykłady, zajęcia zjazdu i bloki zaczęte nigdy nie są odwoływane – blok szablonu na nich jest pominięty. Dzień z blokami szablonu uzupełnia luki bez pytania; ponowne zastosowanie nie dubluje bloków. „Odwołaj” zdejmuje bloki szablonu (skopiowane i własne dnia tego szablonu), zaczęte zostają; sesje szablonu – tylko w dniu tego szablonu albo przyniesione przez „Zastosuj”; „Odwołaj” w dniach minionych jak w innych. **Dziś i dni minione przy „Zastosuj” (D546–D549):** gdy wśród dni jest dziś albo dzień miniony, przed zastosowaniem okno „Zastosuj „…” do dziś” (albo „… do N dni”) z dwiema grupami wyboru, przy każdym otwarciu od pierwszej pozycji – „Godziny dziś” (tylko z dziś): „Wg planu – godziny szablonu” / „W czasie rzeczywistym – od teraz”; „Minione bloki”: „Dodaj jako zrealizowane” / „Nie dodawaj minionych”; potem pytanie kolizji na godzinach po wyborze. „Jutro” i same dni przyszłe – bez okna. „Od teraz” przesuwa cały szablon o tyle samo, by jego pierwszy blok elastyczny zaczął się teraz (odstępy i kolejność zostają; sesje, wykłady, zajęcia i bloki stałe – na swoich godzinach; zakotwiczone za kotwicą); blok, który wychodzi poza dobę planu (start przed 04:00 albo koniec po 04:00 następnej nocy), jest pominięty. Blok miniony – planowany koniec (na osi planu) już minął, albo każdy blok dnia minionego; blok, który według planu trwa, nie jest miniony (dochodzi niezaczęty); godziny bloków – jak pokaże je dzień (blok migawki wraca z przesunięciem pobudki). „Dodaj jako zrealizowane” – w godzinach szablonu z faktami jak „Odbyło się” w rytuale (start według planu, koniec zrobiony), liczy się jak zrobiony; nachodzący na rzeczywisty bieg innego bloku (pierwszy plan; fakty mają pierwszeństwo) – pominięty; z planem koliduje tylko z blokami jeszcze niezaczętymi. Plan i fakty zapisują się jednym krokiem: dzień, którego zmiany nie zapisano, nie dostaje faktów, a blok, którego aplikacja w chwili zapisu nie zaliczy, zostaje w planie i linia mówi „N bez zaliczenia (powód)”; dzień stoi w całości (bloki i fakty) albo go nie ma: zmiany, która spotkała zmianę z innego komputera (albo trafiła na plik uszkodzony, pytanie przed nią), nie zapisano – nic z niej nie zostaje, linia mówi „<data>: nie zapisano (<powód>) – zastosuj jeszcze raz”; gdy folder jest niedostępny albo plik dnia zajęty, zmiana czeka w kolejce, a zaliczenia dopisują się, gdy wejdzie do folderu (D552: „N dni czeka na folder – zaliczenia dopiszą się po zapisie”; „Cofnij” wycofuje czekającą zmianę); przy „Cofnij” taki dzień zostaje, jaki jest, w linii do kolejnego „Cofnij”, a blok, który mimo cofnięcia został w planie, zachowuje zaliczenie („został”). Dzień zamknięty rytuałem albo zamrożony (D550): bloki i fakty trafiają do dnia, punkty i ocena dnia przeliczają się, linia mówi „dzień był zamknięty – punkty przeliczono”; „Cofnij” przelicza z powrotem. „Nie dodawaj minionych” – minione nie dochodzą (dzień miniony – nic). Linia na stronie szablonu („„Trening” – 5 dni: dodano 12 bloków (w tym 2 zrealizowane) · odwołano 2 · pominięto 3 (kolizja) · pominięto 1 (minione) · Cofnij”; też „pominięto N (w tym czasie coś trwało)”, „pominięto N (poza dobą)”) przez 15 min; jedno „Cofnij” dla wszystkich dni (pliki i fakty razem; gdy któregoś dnia cofnąć się nie da – nic nie wraca, linia zostaje), dzień zmieniony od tego czasu i blok zmieniony od tego czasu (poprawka, przedłużenie, ponowny start) zostają. Przykłady (testy): jutro z własnym blokiem 22:45–23:15 i szablonem 22:30–23:30, 00:00–00:30 – pytanie, „Uzupełnij luki” dodaje tylko 00:00; drugi raz bez pytania; „Nadpisz plan” – własny blok odwołany, cały szablon; „19112026” w polu – „19.11.2026”; „31112026” – nie jest datą; dziś o 10:00 szablon 06:00–07:00, za nim 15 min, 21:00–22:00 – wg planu i „Dodaj jako zrealizowane”: trzy bloki, dwa pierwsze zrealizowane; „Nie dodawaj minionych”: tylko 21:00; o 11:00 „od teraz”: 11:00, za nim, 02:00–03:00; bieg innego bloku 06:30–06:50 – pierwsze dwa pominięte.
- **Skopiuj tydzień do… (N16, D630–D634):** w „Tygodniu” przycisk „Skopiuj tydzień do…” w nagłówku (widok „Tydzień” – pokazany tydzień, wszystkie jego bloki) i pozycja „Skopiuj do tygodni…” w menu zaznaczenia (prawy przycisk, D528; „Tydzień” i „3 dni” – tylko zaznaczone bloki), każde z wyborem „Następny tydzień” · „2 następne tygodnie” · „4 następne tygodnie” · „Wybierz tygodnie…”. Okno tygodni to okno dni (`DaysDialog`) w całych tygodniach: klik dnia – jego tydzień pn–nd, Ctrl+klik – tydzień więcej albo mniej, Shift+klik i przeciągnięcie – tygodnie zakresu, pola „Od” / „Do” – tygodnie, których dotyka zakres; tydzień, z którego kopiuję, oznaczony „ten tydzień” i nigdy celem (zaznaczenie z dwóch tygodni: dzień źródła w późniejszym tygodniu oznaczony „źródło”, ten tydzień może być celem – o tydzień później); najwyżej 52 tygodnie („Zakres dłuższy niż 52 tygodnie – wybierz krótszy.”). Blok dnia D trafia na ten sam dzień tygodnia: D + 7 dni × liczba tygodni od tygodnia źródła (pn → pn, także dla zaznaczenia z dwóch tygodni), w tych samych godzinach (doba 25 h i 23 h – godzina jak zegar). Kopiowane: własne bloki i bloki szablonu, które są w planie (zaczęte i zrobione – jako plan); nie: sesje, wykłady, zajęcia zjazdu, wystąpienia serii i bufory dekompresji (dzień docelowy ma je z własnych planów; bufory liczą się same), bloki odwołane i zaparkowane. Kopia jest Twoja: nazwa, notatka, koszt, wariant, rutyna i kroki (nieodhaczone) zostają; bez sprawy, próśb i załączników (D631); kotwice i grupy idą za kopiami, blok zakotwiczony do bloku, którego się nie kopiuje, dostaje własną godzinę. Typ dnia, pobudka i budżet dni docelowych zostają (także inny typ dnia – kopia mimo to, D72). Blok, który dzień docelowy już ma (ta sama podkategoria, wariant, nazwa i godziny – np. blok tego samego szablonu – albo wcześniejsza kopia), nie jest kopiowany i nie koliduje (D632); ponowna kopia niczego nie dubluje. Kopia, którą dzień docelowy odwołał albo zaparkował (log dnia; także usunięta potem z planu), i ten sam blok odwołany tam w ten sposób nie wracają – „pominięto N (odwołane lub zaparkowane w tym dniu)”, kopie zakotwiczone do nich – „pominięto N (zakotwiczone do odwołanych)”; kopia nie dostaje odhaczeń kroków ani listy rutyny, które dzień zostawił dla usuniętej kopii o tym samym id (kopia odwołana w pliku i przywracana zachowuje swoje). Kolizje jak w „Zastosuj do…” (D541): dni, w których kopia nachodzi na blok planu, pytają raz – „Uzupełnij luki” / „Nadpisz plan” (sesje, wykłady, zjazdy i bloki zaczęte nigdy nie są odwoływane – kopia na nich jest pominięta); pozostałe dni bez pytania uzupełniają luki. Dni przed dziś zostają bez zmian, dziś – bloki, których planowany koniec minął, pominięte (bez okna godzin, D633). Jeden zapis wszystkich dni i linia nad kolumnami „Skopiowano tydzień 30.11–06.12.2026 na 2 tygodnie: dodano 14 bloków · odwołano 2 · pominięto 3 (kolizja) · pominięto 2 (minione) · już w planie: 4 · Cofnij” (z menu: „Skopiowano 3 bloki na 1 tydzień: …”) przez 15 min; jedno „Cofnij” przywraca wszystkie dni, dzień zmieniony od tego czasu zostaje. Przykłady (testy): tydzień na 2 następne – poniedziałkowe bloki na oba poniedziałki, środowe na środy; oba poniedziałki z blokiem w miejscu kopii – jedno pytanie z oboma dniami, „Uzupełnij luki” pomija kolidującą kopię, „Nadpisz plan” odwołuje blok dnia; „Cofnij” – wszystkie dni jak przed kopią; kopia z poprzedniego tygodnia na bieżący w czwartek o 10:00 – poniedziałek bez zmian, blok czwartku 06:00 pominięty, 21:00 skopiowany.
- **„Zapisz jako szablon / rutynę…” (N15, D615–D619):** w menu „Zmień N bloków” („Dziś”, „Tydzień”, „3 dni”; bloki jednego dnia – przy blokach kilku dni obie pozycje są wyłączone z powodem „Szablon i rutynę zapiszesz z bloków jednego dnia”) i w menu dnia („⋯” w „Dziś”, prawy przycisk na nagłówku dnia w „Tygodniu” i „3 dniach” – cały plan dnia). **Szablon:** okno z wyborem szablonu (lista po typach dnia; na starcie szablon, z którego powstał ten dzień, inaczej pierwszy szablon jego typu), „Zastąp bloki szablonu” (domyślnie) albo „Dołóż” i polem „Od” (domyślnie jutro, a dla dnia jutrzejszego i późniejszego – dzień po nim; nigdy przed jutrem, bo dziś już powstało). Zapis to nowa wersja szablonu od tej daty, jak zmiana w „Szablonach”: dni przed nią się nie zmieniają, późniejsze wersje zostają. Do szablonu idą bloki planu w godzinach szablonu: blok z szablonu, którego dzień nie zmienił, zawsze w swojej godzinie z szablonu (z wersji, z której powstał dzień, gdy blok jest w niej taki sam, a godzina różni się najwyżej przesunięciem przez serię; inaczej – godzina z chwili, gdy dzień powstał), każdy inny – w planowanej godzinie przeliczonej jak zmiana na osi „Szablonów” (poranek, który przesunęła pobudka dnia – własna albo tydzień przesunięcia sesji – wraca o tę różnicę; bloki stałe i te od pierwszego stałego bloku wersji po zapisie – sesja szablonu w godzinie, jaką ma w tym dniu – zostają), zaczęte i zrobione – jak zaplanowane, bez faktów, z podkategorią, wariantem, rutyną, własnym kosztem, nazwą (blok sprawy – tytuł sprawy), notatką, krokami (bez odhaczeń), stałością i tłem; blok zakotwiczony stoi za swoją kotwicą, gdy ta też idzie albo jest sesją szablonu („po sesji NY”), inaczej w godzinie, którą daje mu plan; blok obok innego (D492) – w swojej godzinie, bez grupy. Pominięte i policzone w oknie („Pominięto 2 bloki (seria, sesja)”): wystąpienia serii, sesje, wykłady, zajęcia zjazdu (pochodzą z innych rekordów), bloki zdjęte z planu (zaparkowane, odwołane) i blok bez miejsca w planie razem z zakotwiczonymi do niego („bez godziny”). Blok, który dał temu dniu ten sam szablon, zostaje w szablonie sobą (jego załączniki szablonu zostają), a „Dołóż” nie dodaje go drugi raz („1 blok już w szablonie”). „Zastąp”: bloki wersji ustępują blokom dnia, sesje szablonu zostają; blok, który przez to znika z szablonu, zabiera swoje załączniki do kosza (D415, wracają z „Cofnij”); gdy listy załączników nie da się teraz odczytać, „Zastąp”, które zdejmuje choć jeden blok z wersji, nic nie zapisuje (komunikat), „Dołóż” – zapisuje. Gdy zapisywany dzień od wybranej daty powstaje z tego szablonu z wersji, którą zapisuje ten zapis (także dzień, który dopiero przez zapis przechodzi na ten szablon; nie – gdy obowiązuje w nim już późniejsza wersja), a któryś zapisywany blok zostaje w nim jako własny blok dnia (z pliku dnia, nie blok tego szablonu), okno mówi, że jego bloki staną w nim drugi raz (bez blokady, D72). Okno zamyka się po zapisie, przy „bez zmian” (także gdy wersja od tej daty byłaby taka, jak obowiązująca) i przy pytaniu o zmianę z innego komputera (rozstrzyga odpowiedź, drugi zapis nie idzie); zostaje z wyborem tylko, gdy nic nie zapisano (plik nieczytelny, lista załączników, odmowa folderu) – tak samo okno rutyny. Nowy blok szablonu nigdy nie dostaje identyfikatora, który szablon miał w którejkolwiek wersji. „Od” nigdy nie jest przed jutrem – także w oknie otwartym przed 04:00. Linia „Zapisano 3 bloki w szablonie „Roboczy” od 25.11 · Cofnij” (15 min, nad osią „Dziś” albo nad kolumnami); „Cofnij” przywraca wersję od tej daty taką, jaka była (albo ją usuwa), dopóki stoi tak, jak zapis ją zostawił – zmieniona od tego czasu zostaje z komunikatem. **Rutyna:** okno „Zapisz jako rutynę” – nazwa (na starcie nazwa pierwszego bloku) i kroki w edytorze „Rutyn”: nazwa bloku taka, jak ją widać, i długość planowana, w kolejności startu (te same pominięcia poza „bez godziny” – blok bez godziny jest krokiem po pozostałych, w kolejności planu; krok najwyżej 4 h, najwyżej 40 kroków), bez kosztu własnego („jak podkategoria”); bloki dnia się nie zmieniają. Linia „Zapisano rutynę „Poranek” · 4 kroki · Cofnij” – „Cofnij” usuwa rutynę, dopóki jest taka, jaką zapisano. Przykład (testy `tests/fs/save-as.test.ts`, `tests/e2e/save-as.spec.ts`): plan dziś z blokiem szablonu 07:30 i własnymi 10:00 „Raport” i 18:00 „Trening” zapisany jako „Roboczy” od jutra – za trzy dni dzień zwykły ma te same trzy bloki w tych samych godzinach, dziś i wczoraj bez zmian; „Cofnij” – szablon bez wersji od jutra.
- **„Zapisz koszty na stałe w źródłach” (D657):** w menu „Zmień N bloków” w „Dziś”, „Tygodniu” i „3 dniach”, zaraz po „Koszt…”: każdy zaznaczony blok z własnym kosztem innym niż jego źródła zapisuje go do źródła naraz – jak „Zapisz na stałe w <źródło>” w okienku kosztu (szablon – od dnia bloku, podkategoria i wariant – od dziś jak w Ustawieniach, rutyna – jej koszt), jednym zapisem. Kilka bloków jednego źródła z tym samym kosztem – jeden zapis (szablon od najwcześniejszego z ich dni); z różnymi kosztami – wszystkie pominięte („różne koszty”). Blok szablonu zapisuje się tylko wtedy, gdy jego koszt zmieniono w dniu (inny niż ten, który dzień dostał z szablonu); szablon zmieniony po utworzeniu dnia nie jest cofany. Pominięte i policzone w linii: „bez zmiany”, „bez zmiany w dniu” (blok szablonu z kosztem, jaki dał mu szablon), „bez własnego kosztu” (blok szablonu przestawiony w dniu na „Jak …”), „bez źródła” (seria, bufor, blok poza planem, rzecz w archiwum), „bez kosztu”, „późniejsza zmiana” (zapis od dziś nie sięga dnia bloku), „miniony”, „skończony”, „zdjęty”, „nie do zmiany”. Linia liczy bloki. Linia mówi ile i gdzie: „Zapisano 3 koszty: 2 w szablonie „Dzień zwykły”, 1 w podkategorii „Analiza” · pominięto 1: bez zmiany · Cofnij”; „Cofnij” przywraca naraz to, co od tego czasu się nie zmieniło, i mówi, ile zostało. Nic do zapisania – pozycja wyłączona z powodem. Długość nie wchodzi (przycisk w panelu, D649).
- **„+ Nowa…” na liście wyboru (D463):** listy „Rutyna”, „Wariant” i „Podkategoria” w panelu bloku (w „Dziś” – także w nowym bloku, „Więcej”, „Szablonach” i seriach; nie w panelu tylko do odczytu) kończą się pozycją „+ Nowa…”. Otwiera okno na środku ekranu (styl okien aplikacji) ze wszystkimi polami tej rzeczy: rutyna – nazwa oraz kroki wersji zwykłej i na gorsze dni z czasem (ten sam edytor co w „Rutynach”); wariant – nazwa i koszt (włącznik „koszt jak podkategoria”, domyślnie włączony, albo cztery liczby – głowa, emocje, bodźce, ciało; jak wiersz wariantu w „Kategoriach”, gdzie przy każdym polu stoi nazwa puli – D525); podkategoria – nazwa, kategoria (domyślnie kategoria podkategorii bloku), klasa, koszty, miejsce, kolor, kalendarz i własności (jak wiersz w „Kategoriach”). „Zapisz” (Enter w nazwie) tworzy rzecz tą samą drogą co jej ekran i wybiera ją w bloku jak pole zatwierdzone (rutyna – z jej długością, a kroki pokazuje z rutyny bez kopii, D480; w nowym bloku z „Dziś” zapisuje szkic, D461); „Anuluj” i Esc zostawiają blok bez zmian. Wariant i podkategoria obowiązują od dziś, bez względu na „od kiedy” w Ustawieniach (nic wcześniejszego nie może z nich korzystać) – dlatego w panelu bloku dnia, który już minął, „+ Nowa…” jest tylko na liście „Rutyna”; blok dostaje nowy wariant albo podkategorię, gdy dane dnia już je mają (okno czeka na to chwilę). Przykład (`tests/e2e/delete-key.spec.ts`, `tests/web/new-thing.test.ts`): blok z kategorii „Rutyny i opieka nad zwierzętami”, lista „Rutyna” – „+ Nowa…”, nazwa „Wieczór”, krok „Woda” 10 min, „Zapisz” – w bloku rutyna „Wieczór”, długość 10 min i krok „Woda”; Esc w oknie – blok bez zmian.
- **Szybka edycja ✎ z panelu bloku (D514):** obok list „Podkategoria”, „Wariant” i „Rutyna” w panelu bloku stoi przycisk ✎ („Edytuj podkategorię” / „Edytuj wariant” / „Edytuj rutynę”), gdy na liście coś jest wybrane – w „Dziś”, nowym bloku, „Szablonach” i seriach, tam gdzie „+ Nowa…”; w panelu tylko do odczytu go nie ma, a w panelu dnia, który już minął, nie ma go przy podkategorii i wariancie (zmiana działa od dziś – jak „+ Nowa…”, D463); przy rutynie jest zawsze (rutyna nie ma daty); przy podkategorii i wariancie jest tylko wtedy, gdy ta rzecz istnieje już dziś (podkategoria albo wariant dodane w Ustawieniach od późniejszej daty – w panelu dnia przyszłego albo szablonu – nie mają ✎: okno pokazuje i zapisuje ustawienia z tej chwili). ✎ otwiera okno na środku ekranu, to samo co „+ Nowa…”, wypełnione polami wybranej rzeczy i z tytułem „Podkategoria <nazwa>” / „Wariant <nazwa>” / „Rutyna <nazwa>”: podkategoria – wszystkie pola jak wiersz w „Kategoriach” (nazwa, kategoria, klasa, koszty, miejsce, kolor, kalendarz, własności), wariant – nazwa, koszt (trzy liczby albo „koszt jak podkategoria”) i miejsce, rutyna – nazwa, koszt na godzinę (ten sam napis i okienko co w „Rutynach”, D512; zmiana w okienku czeka w oknie na „Zapisz”) i kroki wersji zwykłej i na gorsze dni. „Zapisz” (Enter w nazwie) zapisuje tylko to, co zmieniono; „Anuluj” i Esc nie zmieniają nic, blok zostaje przy swoim wyborze. Gdy przy otwartym oknie wybór bloku się zmieni (np. z innego komputera), okno się zamyka bez zapisu – zmiana jednej rzeczy nie trafia do innej. Gdy zmiany wariantu nie da się zapisać, okno zostaje otwarte i mówi dlaczego: „Nie zapisano: tego wariantu już nie ma.”, „Nic nie zapisano: wariant jest już taki, jak w oknie – zmieniono go w międzyczasie.” albo „Nie zapisano zmiany wariantu. Spróbuj jeszcze raz albo zamknij okno.” (powód podaje wtedy komunikat w rogu); „Anuluj” je zamyka. Ustawienia z datą (klasa, koszty, miejsce i własności podkategorii, lista wariantów) zmieniają się **od dziś, bez względu na „Od kiedy” w Ustawieniach** – jak „od dziś” tamże, z chwilą zmiany: blok zaczęty liczy nowy koszt od tej chwili, minione minuty po staremu (D501); pola bez daty (nazwa, kolor, kategoria i kalendarz podkategorii, nazwa i kroki rutyny) zmieniają się od razu, także w dniach minionych, i okno mówi o tym pod liczbą; koszt rutyny nie ma daty, ale minionych dni nie zmienia – blok zaczęty liczy go od tej chwili (minione minuty po staremu), a każdy inny od dziś. Okno mówi, ile bloków zmieni: „Zmieni N bloków od dziś” – każdy blok raz: bloki szablonów i serii w wersji obowiązującej dziś i w każdej późniejszej (blok szablonu albo serii liczy się raz, choć wraca w wielu dniach, także gdy jest w kilku wersjach albo zmieniono go w którymś dniu) i bloki w plikach dni od dziś (dziś i 61 następnych dni); przy zmianie samego kosztu tylko te, których koszt to jest – w kolejności własny bloku, rutyny, wariantu, podkategorii (D512): bez własnego kosztu, przy kosztach podkategorii i wariantu – bez bloków, których rutyna ma własny koszt (przy kosztach podkategorii – i bez wariantu z własnym kosztem), przy koszcie rutyny – tylko bloki kategorii rodzaju „rutyna” – i bez dzisiejszych już skończonych (ich minuty zostają po staremu; zaczęty się liczy – zmienia się od teraz), przy innej zmianie wszystkie z tą podkategorią, wariantem albo rutyną; bloków sesji, wykładów i zjazdów nie liczy; gdy wpis zrobiony wcześniej w Ustawieniach od późniejszej daty nadpisuje te same ustawienia, liczy tylko do tej daty i mówi o tym („do 19.11.2026: od 20.11.2026 tę zmianę zastępuje wpis z Ustawień”); dzień z nieczytelnym plikiem jest nazwany („Nie policzono K nieczytelnych dni”), a pod liczbą mała linia pokazuje jej skład. Pliki dni okno czyta dopiero przy pierwszej zmianie pola i tylko raz. Przykład (`tests/e2e/edit-thing.spec.ts`, `tests/web/edit-thing.test.ts`): blok „Inne obowiązki” (koszt 1·1·1) w „Dziś”, ✎ przy „Podkategoria”, okno „Podkategoria Inne obowiązki”, koszt głowy 4 – linia „Zmieni N bloków od dziś”, „Zapisz” – kafelek bloku od razu pokazuje 4·1·1, choć „Od kiedy” w Ustawieniach to jutro; Esc w oknie – nic się nie zmienia.
- **Rozsuwanie (D367; przy przesuwaniu – D708):** przesunięcie nie rozsuwa samo – przeciągnięcie bloku (D305, także krawędzią D365 i na inny blok D492) albo zaznaczonych (D531) w „Dziś”, „Tygodniu” i „3 dniach”, także na inny dzień, „Przenieś na…” oraz „Przesuń o…” ruszają tylko to, co wybrane, sztywno, z zachowaniem odstępów; bloki „po bloku”, których nie wybrano, zostają tam, gdzie stały – w swoim dniu (kotwica zamienia się w godzinę; zastępuje D424 dla niewybranych; przy „Przesuń o…” i przeciągnięciu zaznaczonych w obrębie dnia wybrany blok za takim niewybranym – łańcuch – przesuwa się o tyle samo co reszta wybranych, z godziną, T3467, chyba że wypadłby poza dobę – wtedy zostaje i jest policzony jako „poza dniem”, T3471; za blokiem, który idzie za kotwicą dalej – zaczęty, zaparkowany, odwołany – zostaje za nim, T3472; przy przeniesieniu na inny dzień i „Przenieś na…” taki wybrany blok zostaje w swoim dniu i jest policzony jako „zakotwiczony”), a reszta grupy równoległej, której pierwszy blok ruszono, zostaje grupą (nowy pierwszy). Gdy ruszone leżą na innych, linia (po zmianie) mówi „Nakłada się na N bloków” (na stałym – „nakłada się na stały (HH:MM)”, D701) z przyciskiem „Rozsuń” – to rozsuwanie poniżej na kliknięcie, osobna zmiana z „Przesunięto N bloków · Cofnij” (gdy plan zmienił się od ruchu – przesuwane nie stoją tam, gdzie były, albo ruszone nie stoją tam, gdzie je postawił ruch (także gdy ruszonego nie ma już w dniu – „Cofnij” bloku z szablonu albo z innego dnia, „Usuń”), albo mają inną długość – nic, „Plan zmienił się od tej zmiany – zostaje tak, jak jest teraz.”). Kopia z Ctrl (D513, także grupy) stoi na swoich godzinach jak wklejanie (D707) – bez rozsuwania, dymek albo linia ostrzega o nakładaniu. Wstawianie rozsuwa jak dotąd: nowy blok zapisany (D461), „Zaplanuj…” sprawy, „Wstaw regenerację tutaj”, „Rozłóż w luki” i „Wstaw” regeneracji po bloku (D712) zapisują w pliku dnia nowe godziny kolejnych bloków elastycznych – tam, gdzie po zmianie stawia je prognoza (za blokiem przed nimi, z buforem przejścia; elastyczny, który trafiłby na stały, przeskakuje go). Wstawiony blok liczy się przy tym na swojej godzinie (tak samo pozostałe bloki wstawiane razem z nim – grupa spraw): leżący na stałym zostaje obok niego (D701), a kolejne idą za nim, nie za stały; przesuwa tylko bloki, które oś pokazuje od jego miejsca (blok czekający pod biegnącym elastycznym – od końca biegnącego; obok biegnącego stałego blok nie czeka, D701), i z nich tylko te, na które wstawiony (albo blok już przesunięty) nachodzi – reszta stoi; wcześniejszy – także leżący na stałym, na innym bloku albo zaległy – zostaje; po zapisie „Dodaj” (także w „Tygodniu”) i „Zaplanuj…” sprawy mówią „nakłada się na stały (HH:MM)” – także na stałym, który właśnie biegnie (od jego startu; nie wchodzi do „Rozsuń”, T3346) (dymek – przy „Zaplanuj…” w tym samym dymku co „Zaplanowano…” albo „Równolegle z …”, D698; grupa spraw – w linii zmiany). Bloki stałe, czekające na „Zacznij”, chronione, zaczęte, zakotwiczone (idą za swoją kotwicą), w tle i bez własnej godziny zostają. W trakcie przeciągania przesuwane bloki stoją na nowych miejscach z przerywaną obwódką. Zmiana i przesunięcia to jedna edycja pliku dnia; zapisane godziny to te, które prognoza pokaże po zapisie (blok chroniony albo zaczęty zostaje w kolejności, przesunięte idą za nim; w dobie 25-godzinnej druga 02:xx nie ma własnej godziny w planie – blok dostaje 03:00, a oś rysuje ten dzień jak zegar, bez nakładania bloków po sobie; blokom za ostatnią minutą doby plan daje najpóźniejsze starty, jakie mieści – w kolejności, bez nakładania, gdzie się da). W pasku na 15 min „Przesunięto N bloków · Cofnij” (jak D313: „Cofnij” przywraca plik dnia sprzed zmiany, a pole zmienione od tego czasu zostaje z komunikatem) – obok „Przestawiono: … · Cofnij” wariantu, każda linia ze swoim „Cofnij”; kolejne rozsuwanie zastępuje tylko poprzednią linię rozsuwania. Pytania i ostrzeżenia dnia stoją w pasku przed tymi liniami; z linii zmian widać najwyżej jedną (nowszą), druga czeka w „⋯” z działającym „Cofnij”. Nadmiar za zatwierdzoną granicą sprawdza znacznik wariantów – przesunięcie jest jego wyzwalaczem, warunki znacznika bez zmian. Na osi „Szablonów” (D372) tak samo przeciągnięcie, krawędź i nowy blok z siatki – liczone na dniu, który robi wersja, zapisane w godzinach szablonu; blok „po bloku”, którego kotwicę przeciągasz (ciałem albo krawędzią), zamieniasz (D720), przesuwasz „Przesuń o…” albo przeciągnięciem zaznaczonych, a sam nie jest wybrany, zostaje tam, gdzie stał – kotwica zamienia się w godzinę, w miejscu, które dzień pokaże (D721, jak w „Dziś”); a reszta grupy równoległej, której pierwszy blok przeciągasz, zostaje grupą na swoim miejscu (T3468) (także gdy pobudka dnia przesuwa poranek – oś zostaje z tym przesunięciem; godzina tuż przed pierwszym stałym, której taki dzień nie pokaże, staje się najbliższą, którą pokaże: przy przeciągnięciu i przesunięciu start stałego, przy górnej krawędzi wcześniejsza – koniec zostaje, blok ma co najmniej 5 min; podgląd i podpowiedź pokazują to miejsce) jedną zmianą wersji; „Przesunięto N bloków · Cofnij” stoi wtedy na stronie szablonu (15 min albo do następnej zmiany szablonu; „Cofnij” przywraca szablon sprzed zmiany), bez znacznika wariantów. „Tydzień” (D400): „Dodaj” z karty nowego bloku rozsuwa w każdym dniu zakresu od dziś wzwyż – ten sam silnik co w „Dziś”, dni minione dostają tylko blok (jak dotąd, z ostrzeżeniem); wszystkie dni to jeden zapis, a nad kolumnami stoi linia „Przesunięto N bloków w K dniach · Cofnij” (K – dni, w których coś przesunięto; 15 min od zapisu – także po zmianie strony i powrocie na „Tydzień” – albo dopóki któryś dzień stoi tak jak po zmianie; kolejne rozsuwanie zastępuje linię; dni, których „Cofnij” nie dotknęło – nieczytelne albo z pytaniem o konflikt – zostają w linii do ponowienia, także gdy same dostały tylko nowy blok: linia mówi wtedy „Nowy blok w K dniach · Cofnij”). Jedno „Cofnij” przywraca wszystkie dni, które stoją tak jak po „Dodaj” (nowy blok znika, godziny wracają), dzień zmieniony później zostaje z komunikatem jak w pasku. Dzisiaj w zakresie zapala znacznik wariantów jak rozsuwanie w „Dziś”, bez drugiej linii w pasku; wymiana dzisiejszego bloku – bez dodatkowego rozsuwania (D372). Bez rozsuwania: pola panelu edycji, wymiana i krawędź trwającego bloku (jego koniec przesuwa timer, kolejne – prognoza).
- **Domykanie luk (D368, D373, D375):** gdy dziś blok skończy się przed planem („Dalej”, „Skończyłem”, koniec automatyczny), zostanie usunięty (także zaczęty; razem z blokami zakotwiczonymi do niego), odwołany albo zaparkowany (także zaczęty, zapauzowany – luka najwyżej o tyle, ile z niego nie zrobiono), albo skrócony (dolna krawędź, pole „Długość”, krawędź trwającego) i przed kolejnym blokiem elastycznym stoi co najmniej 10 min wolnego, pasek cicho (bez kropki, powiadomienia i dźwięku) pyta „Luka 20 min · Przesuń resztę wcześniej · Zostaw”. Luka stoi przed pierwszym blokiem, który czeka na swoją godzinę (bloki należne albo idące za innymi przesuwa sama prognoza – gdy godzina następnego bloku już minęła, luka stoi przed blokiem za nim), liczy się od teraz albo od końca poprzedniego bloku (co później) i nie jest dłuższa niż czas zwolniony, który jeszcze został: minuty bez bloku od zdarzenia (czekanie, pauza, sesja albo zajęcia w tle) i minuty przedłużenia bloków po nim go zużywają – przerwa zaplanowana wcześniej zostaje. Liczba w pasku to tyle, o ile „Przesuń” naprawdę przesunie blok (bufor przejścia między kategoriami zostaje). Gdy luka stoi przed blokiem stałym, chronionym albo zaczętym – bez pytania. W trybie sesji i zajęć, w ciszy nocnej i w „Odcinam się” pytanie czeka do ich końca (jeśli luka nadal jest). Pytanie czeka do startu kolejnego bloku po luce albo do jej zapełnienia (blok zaczęty w luce, mniej niż 10 min wolnego) i znika samo; bez odpowiedzi nic się nie zmienia. Po „Dalej” – i tak samo po ręcznym „Start” następnego bloku planu (po „Skończyłem”, także gdy jego godzina minęła, także kolejnymi blokami po sobie) – pytanie dotyczy luki przed blokiem za nim; ich pauza i wznowienie luki nie zapełniają; „Start” innego bloku – także z pominięciem bloku należnego, którego godzina minęła – lukę wypełnia (D376). Kilka zdarzeń przed jednym blokiem – jedno pytanie; kilka luk naraz – jedno pytanie o najbliższą, po odpowiedzi o następną. „Przesuń resztę wcześniej” zapisuje nowe godziny bloków elastycznych od luki do najbliższego bloku stałego (sesja, zajęcia) – każdy o tyle wcześniej, nigdy przed bieżącą chwilą ani przed blokiem przed nim; za stałym nic się nie zmienia, chronione i zaczęte zostają, reszta je omija – jedną zmianą pliku dnia, z „Przesunięto N bloków · Cofnij” w pasku jak po rozsuwaniu. „Zostaw” – pytanie o tę lukę nie wraca; „Przesuń”, którego zapis się nie udał, zostawia pytanie. „Cofnij” usunięcia albo wydłużenie skróconego bloku z powrotem kończy pytanie (przeniesienie bloku nie pyta); ponowne usunięcie albo skrócenie liczy zwolniony czas raz. Skrócony blok, który się spóźnia albo zaczyna później, pytania nie kończy. Wszystko, z czego pytanie powstaje, i odpowiedź są w logu dnia – także usunięcie i skrócenie w oknie (zdarzenie „zwolniony czas”): pytają paski obu komputerów, także po ponownym uruchomieniu aplikacji, a po odpowiedzi na jednym to samo pytanie znika na drugim. Dni przyszłe – bez pytania.
- **Przesuń resztę dnia o… (N17, D584, D672, D677, D678, D684, D736–D739, D742, D743):** w menu bloku i zaznaczenia (prawy przycisk, D528) w „Dziś”, „Tygodniu” i „3 dniach” (nie w „Szablonach”) – „Później o…” / „Wcześniej o…” o 5, 15, 30, 60 min albo własną liczbę („45”, „1:30”). Reszta dnia zaczyna się od najwcześniejszego zaznaczonego bloku danego dnia (blok każdego rodzaju – zaczęty, także poza planem, sesja, wykład, zajęcia czy dojazd tylko wyznacza początek; dziś na osi prognozy, trwający – od teraz; w innych dniach – według planu, więc blok zaplanowany przed zaznaczonym do reszty nie należy, choć prognoza pokazuje go za nim); w „Tygodniu” każdy dzień od swojego zaznaczonego. Przesuwają się wszystkie bloki od tego miejsca do końca dnia, każdego rodzaju (D736 – zastępuje „tylko elastyczne” z D584, D672, D677): zaznaczony i wszystkie po nim – elastyczne, stałe, chronione (także sen i posiłki) i w tle, także bez własnej godziny („po bloku”, D672, D677; liczy się od miejsca, w którym rysuje go oś – za buforem po kotwicy, T3707); zostają tylko sesje giełdowe (także Twoje bloki kategorii sesji, w tym czekające na „Zacznij”, D737), wykłady (także bloki kategorii wykładu), zajęcia zjazdu, zajęcia zdalne (w każdy dzień, D739) i bloki kategorii „Dojazd, zajęcia stacjonarne” (dojazd i „Zajęcia”, w każdy dzień, D738) oraz bloki zaczęte (trwające, skończone), zaparkowane i odwołane; taki blok ustawiony „po bloku” bloku reszty (także łańcuchem – przez regenerację po bloku, blok w tle, zdjęty blok; zaczęty łańcuch przerywa) jedzie z nim, bez zapisu i bez liczenia w „Przesunięto N” („po bloku” znaczy „zaraz po X”, D742, T3739), a gdy tamten blok naprawdę się rusza, liczy się z resztą tak, jak pokazuje go dzień (dziś według prognozy, w innym dniu według planu – za zdjętym blokiem w łańcuchu wcale, zaparkowany albo odwołany sam też nie; blok obok niego razem z nim): przy „Wcześniej” kolejny blok staje dopiero za nim, a ostrzeżenia sprawdzają i jego (T3740, T3741, T3743, T3745); za blokiem reszty, który zostaje na miejscu (spóźniony, niezaczęty), kolejne stają dopiero za tym, co oś pokazuje po nim „po bloku” (regeneracja, dojazd), i za blokami jego grupy, które zostają poza resztą (np. dojazd obok niego), z tym, co po nich – bez nakładania i bez ostrzeżenia, nawet jeśli przesuwają się o mniej niż N (D743, T3746, T3749); dziś blok w tle liczy się według planu, a gdy jego plan już minął – zostaje (T3705). Bufor dekompresji i regeneracja wstawiona po bloku (D712) „po bloku” idą za swoim blokiem (T3700), a z własną godziną jadą o N jak każdy blok reszty (T3713); grupa bloków równoległych jedzie cała (blok obok zaczęty, zaparkowany, odwołany, sesja, wykład, zajęcia albo dojazd zostaje – tam, gdzie stała grupa, najwyżej 03:59, T3716, T3720). Sztywno w obie strony (D672 – „Później”, D677 – „Wcześniej”; zastępują sposób z D584): każdy dokładnie o N od miejsca, w którym stoi na osi (dziś – z prognozy, w innych dniach – z planu; doba 25-godzinna – minuta z własnym numerem), więc przerwy między nimi zostają; blok bez własnej godziny dostaje godzinę = to miejsce ± N (przestaje być „po bloku”); nic innego się nie rusza – sesja, wykład, zajęcia, dojazd i zaczęty zostają, a blok reszty może się na nie nałożyć, przy „Wcześniej” także na blok przed resztą (ostrzeżenie – tylko przy stałym, także sesji, wykładzie, zajęciach i dojeździe, i chronionym, niżej). Oś „Dziś” pokazuje blok nachodzący na stały za nim, a kolejne za nim – prognoza bez zmian, zapisane godziny zostają ± N (D683). „Później”: bloki, które przesunięcie kładzie na ostatni start doby (03:59) albo za niego, dostają kolejne minuty przed nim w swojej kolejności, nie przed blokiem, który tam zostaje, nigdy później niż 03:59 ani wcześniej niż przed zmianą (dzień pokazuje je po sobie za 04:00, z ostrzeżeniem; gdy minut zabraknie, ostatnie dzielą 03:59). Bufor dekompresji, który po przesunięciu ma więcej miejsca (albo pojawia się), przesuwa kolejny blok – ten zapisuje się tam, gdzie pokaże go dzień, i liczy się w linii (D583). „Wcześniej”: nigdy przed bieżącą chwilą (dziś) ani przed 04:00 – blok, który by tę granicę przekroczył, staje na niej, a kolejne, które by ją przekroczyły albo weszły na niego, tuż za nim, w swojej kolejności (bez nakładania na siebie); nigdy na godzinę późniejszą niż w planie – taki blok zostaje (także „po bloku”), a przy granicy kolejne idą za miejscem, w którym stoi; tak samo stały i chroniony (D736), a blok w tle staje najwyżej na granicy, ale nie trzyma kolejnych za sobą (T3701). Zmiana to jedna edycja pliku dnia każdego dnia; linia zmian grupowych (T1541) „Przesunięto 4 bloki · Cofnij” – liczba bloków, którym zapisano nowe godziny; „Cofnij” przywraca je wszystkie (blok zmieniony od tego czasu zostaje z komunikatem, D313); dziś przesunięcie jest też wyzwalaczem znacznika wariantów (jak D367). Gdy przesunięcie wypycha coś za granicę dnia albo kładzie blok na inny, linia ostrzega i nic nie blokuje (D72) – pierwsze z: „2 bloki za końcem doby (04:00)” („Później”), „1 blok nakłada się na stały (12:30)”, „1 blok nakłada się na chroniony (13:00)” (blok reszty, którego godziny w planie zaczęły zachodzić na stały albo chroniony blok z przodu, który zostaje – od D736 blok sprzed reszty, zaczęty, sesja, wykład, zajęcia, dojazd (te cztery – także elastyczne – liczą się jak stały, D739, chyba że jadą „po bloku” bloku reszty, który się rusza, T3740; blok zaczęty poza planem – także chroniony – jak zaczęty, bez ostrzeżenia, T3723, T3730); ten według planu, zaczęty tam, gdzie biegnie, a dziś blok, który jechałby z resztą, gdyby nie zdjęty blok w łańcuchu (np. dojazd obok odwołanego) – tam, gdzie stawia go prognoza (T3748); tylko nowe nakładanie, liczba i godziny z nowych; godzina – jego start; kilka – „2 bloki nakładają się na stałe (12:30, 15:00)”; nakładanie na zaczęty i na blok przed resztą – bez ostrzeżenia; D672, D677, D678, D684), a przy „Później” „praca kończy się po maksimum (19:00)”, „koniec pracy 17:30 – po granicy 17:00” (zatwierdzona granica dziś), „plan do 22:15 – po porze snu 22:00” (koniec doby i pora snu liczą bloki reszty bez snu – chronionej kategorii życia rodzaju „inne” –, posiłków i regeneracji – stoją za nimi z natury; rutyny i inne chronione kategorie się liczą, D737, T3715); tylko wtedy, gdy przesunięcie to pogorszyło; kilka dni z ostrzeżeniem – „ostrzeżenia w 2 dniach”. Pozycja jest wyłączona z powodem, gdy po zaznaczonych nie ma bloku do przesunięcia – „Po tych blokach nie ma bloków do przesunięcia (zaczęte, sesje, wykłady, zajęcia i dojazdy zostają)” (D739) (w „Tygodniu” i „3 dniach” – według tego, co pokazują kolumny) – albo wszystkie są z minionych dni; nic nie przesunięte – w rogu „Bez zmian – nie ma czego przesunąć”. Przykład (testy, D736): dziś o 09:10 trwa blok 09:00–09:30, potem elastyczne 10:00 (60 min), 11:00 (75 min), stały 12:30–13:30, elastyczne 13:30 i 15:00 (po 30 min); „+30 min” z trwającego – 10:30, 11:30, stały 13:00, 14:00, 15:30, trwający na miejscu, „Przesunięto 5 bloków” (nic nie nachodzi na stały); „−45 min” od bloku 11:00 – 10:15 (na bloku 10:00 przed resztą – bez ostrzeżenia), stały 11:45, 12:45, 14:15, „Przesunięto 4 bloki”; „−120 min” od bloku 10:00 – 09:10 (teraz), 10:10 (tuż za nim), stały 11:25 i 12:25 (weszłyby na poprzedni – tuż za nim), 13:00. Ten sam dzień z wykładem 12:30–13:30 zamiast stałego: „+30 min” – 10:30, 11:30 (do 12:45 – na wykładzie), 14:00, 15:30, wykład na miejscu, „Przesunięto 4 bloki · 1 blok nakłada się na stały (12:30)”.
- **Ułóż pod energię (D369, D374, D377–D379):** dla dnia bieżącego panel wariantów („Przestaw plan” i znacznik) i plan poranny (krok planu, po check-inie) mają wariant „Ułóż pod energię – najniższa energia dnia 35 → 52” z listą zmian kolejności („Analiza 10:00 → 08:00”, każdy blok, który zmienia miejsce, w nowej kolejności), gdy najniższa energia dnia – najniższy stan z trzech pul od teraz do końca osi dnia (także po porze snu – ten sam zakres co ostrzeżenie, D690), jak w prognozie energii – jest poniżej 60, a inna kolejność bloków elastycznych podnosi ją o co najmniej 5 (liczby jak na ekranie, T608); także w okresie kalibracji. Kolejność zmienia się tylko w obrębie jednej przerwy między blokami stałymi (i czekającymi na „Zacznij”); przestawiane są wszystkie elastyczne bloki planu z własną godziną, także z kategorii chronionych (regeneracja, posiłki, rutyny – ochrona dalej chroni je przed usunięciem i skróceniem przez warianty). Zaczęte, zakotwiczone, w tle i te, do których coś jest zakotwiczone, zostają tam, gdzie pokazuje je prognoza – przestawiany blok może je minąć w swojej przerwie, ale nigdy ich nie przesuwa ani nie przeskakuje bloku stałego (T611). Przerwy zaplanowane między blokami (odstęp dłuższy niż bufor przejścia) zostają na swoich miejscach w kolejności, bufory przejścia liczą się od nowa; zapisane godziny to te, które prognoza pokaże po zmianie (T610). Wariant jest deterministyczny i oceniany ponownym policzeniem dnia i energii jak inne warianty (D340). Dopóki granica dnia nie jest zatwierdzona, nowa kolejność może przesunąć koniec pracy za proponowaną granicę, byle w maksimum dnia (D378, T617); po zatwierdzeniu nie dodaje przedłużenia ani nie przesuwa końca pracy za granicę, która się mieściła. Dzień bez takiej poprawy, z najniższą energią 60 i więcej, bez check-inu albo z wyłączonym modułem energii – bez wariantu. Kliknięcie (w pasku wariant, w planie porannym „Ułóż”) zmienia plan od razu jedną zmianą pliku dnia, a w pasku zostaje na 15 min „Przestawiono: Ułóż pod energię – … · Cofnij” (D313; „Cofnij” przywraca plik dnia sprzed zmiany). „Zostaw” na karcie planu porannego chowa ją do końca dnia (odpowiedź w pliku dnia, na każdym komputerze); panel w pasku dalej ma wariant (T612). Wybór „Ułóż pod energię” w panelu otwartym znacznikiem nie gasi znacznika – nie naprawia jego przyczyny, więc znacznik zostaje, póki ta trwa (gaśnie, gdy plan się zmieści, po wariancie, który ją naprawia, albo po „Zostaw”); „Ułóż” w planie porannym zamyka otwarty panel wariantów w pasku (D379, T614). Wybór „Ułóż pod energię”, gdy plan jest już tak ułożony (np. zmieniony tak samo na drugim komputerze), zamyka panel z uwagą w pasku „Plan już jest tak ułożony.” i niczego nie zapisuje (D378, T618); „Ułóż” na karcie w takim planie – dymek „Plan już jest tak ułożony.” i karta znika (D379, T622). Zapis idzie tylko wtedy, gdy plan dnia policzony z pliku w chwili zapisu – tak samo, jak liczy go okno (szablon, serie, odpowiedzi sesji, odwołane i przeniesione bloki, kotwice; bez buforów dekompresji) – jest tym, na którym liczono kolejność; gdy jest już planem po tym „Ułóż” – „Plan już jest tak ułożony.”; inny (wcześniejsze kliknięcie innej propozycji, zmiana na innym komputerze) – „Ułóż” niczego nie zapisuje, dymek „Plan zmienił się od tej zmiany – zostaje tak, jak jest teraz.” (T2927). Wariant przyczyny (skrócenie, przeniesienie) w planie już tak zmienionym zamyka znacznik jak dotąd, bez uwagi (T623). Przestawienie nie oznacza bloków jako zmienionych wariantem (długości zostają, nuta za trafność bez zmian). Przeszukiwanie (T609, T613): w każdej przerwie wszystkie kolejności do 6 bloków (720), większa przerwa do 12 bloków – zamiany po dwa, każda ułożona prognozą dnia i oszacowana kosztami bloków, czasem wolnym, przełączeniami i kontaktem od końca bloków przed przerwą; szacunek (z przełączeniem w blok stały za przerwą, T620) tylko porządkuje – 2 najlepsze kolejności każdej przerwy liczone są ponownie (dzień i energia), potem najlepsze z przerw z poprawą razem, najwyżej 4 przeliczenia; pierwszy blok przerwy staje najwcześniej za blokiem przed nią z buforem (T619); plan poranny szuka od nowa tylko przy zmianie dnia i najwyżej co 5 min zegara (T616).
- **Najtańsza zamiana (N22, D598, T2621–T2643):** gdy prognoza energii dnia schodzi do rezerwy (ostrzeżenie „Prognoza energii na poziomie rezerwy”), przy tym ostrzeżeniu – w panelu bocznym „Dziś” i w panelu bloku, nigdy w pasku pulpitu (D229) – stoi jedna linia „Najtańsza zamiana: Leżenie, drzemka ↔ Analiza – najniższa energia dnia 13 → 24 · Zamień”: dwa elastyczne bloki tej samej przerwy między blokami stałymi zamieniają się miejscami, a zamiana jest tą, która najbardziej podnosi najniższą energię dnia, o co najmniej 5 (próg „Ułóż pod energię”). Reguły jak w „Ułóż pod energię”: te same bloki mogą się ruszyć (zaczęte, zakotwiczone, w tle i stałe stoją, T611), zamiana jest ułożona prognozą dnia jak kolejność „Ułóż” – od pierwszego z dwóch bloków do końca przerwy bloki stają jeden za drugim, więc przy różnych długościach przesuwają się też bloki między nimi i za nimi (T610, T2631) – i oceniana ponownym policzeniem dnia i energii z tymi samymi warunkami końca pracy (D340, D378); deterministycznie: przy równej najniższej energii na ekranie (liczby całe) wygrywa wcześniejsza przerwa, potem wcześniejszy pierwszy blok, potem wcześniejszy drugi (T2622, T2629). Bez ostrzeżenia (także gdy najniższa energia jest poniżej 60, ale nad rezerwą), bez poprawy o 5, bez check-inu, z wyłączonym modułem energii i w dniu minionym – bez linii (T2623); dzień przyszły ma ją tylko wtedy, gdy ma swoje ostrzeżenie energii. „Zamień” zapisuje nowe godziny jedną zmianą pliku dnia (jak „Ułóż”, ta sama reguła planu dnia policzonego z pliku w chwili zapisu: plan zmieniony w międzyczasie – nic nie zapisuje, dymek „Plan zmienił się od tej zmiany – zostaje tak, jak jest teraz.”, a linia wraca; już po tej zamianie – „Plan już jest tak ułożony.”, T2927) – od kliknięcia ta zamiana (te dwa bloki i te same nowe godziny) jest zrobiona i żadna linia tego dnia jej nie pokazuje, także po nowym pliku czy kroku zegara w czasie zapisu; wraca tylko, gdy zapis się nie uda albo „Cofnij” ją cofnie – wtedy od razu (T2638, T2643) –, potem dymek „Zamieniono: … ↔ … · Cofnij” (10 s, Ctrl+Z): „Cofnij” przywraca wszystkie przestawione bloki, a gdy któryś zmienił się w międzyczasie – zostaje, jak jest, z uwagą „Plan zmienił się od tej zmiany – zostaje tak, jak jest teraz.” (T2625); bloki odznaczonego kalendarza wśród przestawionych dymek nazywa jak rozsuwanie (D428, T2630, T2637): ukryty blok pary – przy parze („Zamieniono: … ↔ … (1 ukryty)”), ukryte wśród innych przesuniętych – „· Przesunięto 1 blok (w tym 1 ukryty)”, liczone bez pary; plan już tak zmieniony – dymek „Plan już jest tak ułożony.” i ta zamiana też jest zrobiona – w każdym panelu (T2628, T2634, T2643). Szukanie: każda zamiana dwóch bloków każdej przerwy (do 12 bloków, jak w „Ułóż”) oszacowana jak w „Ułóż”, najwyżej 3 najlepsze liczone ponownie; okno liczy od nowa tylko przy zmianie dnia (także kosztu rutyny, T2627) i najwyżej co 5 min zegara, po narysowaniu – do tego czasu linia pokazuje zamianę, którą pokazywała, z nieaktywnym „Zamień”, o ile oba jej bloki są nadal w planie (T2621, T2624, T2632, T2633, T2635, T2639); szukanie, które się nie uda, daje „brak” dla tej zmiany dnia (T2641). Blok z „Nie licz do energii” (D648) nigdy nie wchodzi do zamiany; „Ułóż” szacuje kolejność bez jego kosztu i przełączenia, a wariant przy rezerwie nie bierze go za najdroższy blok puli. To tylko propozycja – nic nie blokuje (D72).
- **Wstaw regenerację tutaj (N3, D599, T2644–T2649):** przy tym samym ostrzeżeniu („Prognoza energii na poziomie rezerwy”), w tych samych miejscach co „Najtańsza zamiana” (panel boczny „Dziś” i panel bloku, pod nią; nigdy w pasku pulpitu – D229), stoi linia „Leżenie, drzemka 15 min przed Analiza · głowa 12 → 14 · Wstaw regenerację tutaj”: blok regeneracji na 15 min (jak „Zacznij” komunikatu rezerwy) przed blokiem, który ma obwódkę przyczyny (N20 – ten sam model: pierwsze zejście puli od teraz i blok, który w minucie przed nim kosztuje w tej puli najwięcej, z przodu albo w tle, D691; kilka pul – ta, która schodzi najwcześniej; w tej samej minucie – kolejność głowa, emocje, bodźce, ciało; pula, która już teraz jest na rezerwie, się nie liczy – ma komunikat rezerwy; gdy najwcześniejsza pula nie daje propozycji, liczy się następna, najwyżej dwa przeliczenia dnia, T2871), sposobem, który komunikat rezerwy proponuje tej puli (najniższy koszt w tej puli, przy remisie pierwszy z Twojej listy – dla ciała ze startowych „Leżenie, drzemka”), a liczby to najniższy stan tej puli od teraz do końca osi (D690) przed i po wstawieniu. Blok, który rozsuwanie może przesunąć (elastyczny, niezaczęty, niechroniony, z własną godziną), oddaje regeneracji swoje miejsce na osi i idzie za nią razem z kolejnymi elastycznymi – jak przy nowym bloku na zajętym miejscu (D367: stałe, chronione, zaczęte i zakotwiczone zostają, elastyczny, który trafiłby na stały, przeskakuje go); przed blokiem stałym, czekającym, chronionym albo zakotwiczonym regeneracja kończy się na jego starcie, a gdy tam się nie mieści (prognoza postawiłaby ją za nim) – bez linii. Nigdy przed końcem bieżących 5 min: gdy blok z zejściem już trwa albo jego miejsce wypada przed najbliższą pełną 5 min po teraz, regeneracja staje o niej (T2873), najpóźniej w minucie zejścia – trwający blok prognoza i tak dokończy, więc wtedy linii zwykle nie ma. Propozycja jest oceniona jednym ponownym policzeniem dnia i energii i stoi tylko, gdy najniższy stan puli (liczby całe) rośnie, a żadna inna pula nie spada na ekranie w strefę „uwaga” paska (poniżej rezerwy + 15 – pula wyżej może stracić kilka punktów) ani nie schodzi do rezerwy (T2874, T2876); warunków granicy nie sprawdza – jak rozsuwanie, zostawia to znacznikowi wariantów (T2645). Bez ostrzeżenia, bez check-inu, z wyłączonym modułem energii i w dniu minionym – bez linii; dzień przyszły ma ją tylko przy swoim ostrzeżeniu energii. Przycisk zapisuje blok i nowe godziny przesuniętych jedną zmianą pliku dnia (jak „Dodaj” z rozsuwaniem) – te, które propozycja pokazała, z tym samym id bloku (T2649, T2872), i tylko gdy plan dnia policzony z pliku w chwili zapisu (jak „Ułóż”) jest tym, na którym ją liczono; gdy jest już planem po tym wstawieniu – nic nie zapisuje, „Plan już jest tak ułożony.”; inaczej (wcześniejsze „Zamień”, zmiana na innym komputerze, ta sama propozycja kliknięta wcześniej na innym komputerze – jej regeneracja ma inny identyfikator) nic nie zapisuje, mówi „Plan zmienił się od tej zmiany – zostaje tak, jak jest teraz.” i linia wraca (T2927); kliknięcie po minięciu startu propozycji (okno jej jeszcze nie przeliczyło) też nic nie zapisuje – dymek „Ta propozycja już minęła.”, a linia znika do ponownego policzenia dnia (T2879, T2925). Przy buforach dekompresji (D386) – jak „Dodaj”: regeneracja położona na buforze zabiera go tą samą zmianą (D582; bufor zaczęty przed kliknięciem albo zmieniony przez Ciebie – nic nie zapisuje, T2926, T2928), bufory układają się od nowa, a bloki, które przesuwają, wchodzą do tej samej zmiany (D583); propozycja jest oceniona na dniu, jaki da ten zapis, a plan porównuje się bez buforów, tak jak zapisuje go plik dnia (T2877, T2927) – i mówi w oknie „Wstawiono regenerację: Leżenie, drzemka 15 min · przesunięto 2 bloki · Cofnij” (10 s, Ctrl+Z; przesunięte z odznaczonego kalendarza – „(w tym 1 ukryty)”, D428): „Cofnij” zdejmuje blok i przywraca przesunięte, a gdy plik zmienił się w międzyczasie – zostaje z uwagą „Plan zmienił się od tej zmiany – zostaje tak, jak jest teraz.”; pasek pulpitu nie ma drugiej linii „Przesunięto … · Cofnij” – przesunięcie sprawdza tylko znacznik wariantów (jak „Dodaj” z „Tygodnia”, D400). Od kliknięcia ta propozycja (ta pula, ten blok, ten sposób) jest zrobiona i tego dnia żadna linia jej nie pokazuje – także w nowym miejscu bloku po przesunięciu, i kolejna wstawiona propozycja jej nie odsłania (T2647, T2878); wraca od razu po nieudanym zapisie albo „Cofnij”. Okno liczy ją tak jak „Najtańszą zamianę”: po narysowaniu, od nowa tylko przy zmianie dnia i najwyżej co 5 min zegara, w czasie liczenia linia trzyma ostatnią propozycję z nieaktywnym przyciskiem, póki jej start jest przed nami (T2648, T2873). Ta sama propozycja stoi też w podpowiedzi kafelka bloku, przed którym staje regeneracja (obwódka N20, dla jej puli): te same słowa, przycisk i zapis, jedno oznaczenie „zrobione” dla obu miejsc – w „Dziś” i w kolumnie dnia bieżącego „3 dni” i „Tygodnia”; kolumna dnia przyszłego ma tylko krzywą z przyjętego check-inu, bez ostrzeżenia, więc i bez tej propozycji (T2960–T2965). To tylko propozycja – nic nie blokuje (D72).
- **Widoki wielodniowe (SNT1, D417, D418, D422, D424, D426, D429, T900–T919, T950–T969, T980–T986):** „3 dni” to wczoraj · dziś · jutro (strzałki o dzień), „Agenda” – 7 dni od dziś; każdy dzień liczony jak kolumna „Tygodnia”. Między kolumnami „Tygodnia” i „3 dni” przeciągasz tylko blok, który da się przeciągnąć w „Dziś” (D305: niezaczęty, niezdjęty z dnia, z własną godziną – nie sesja z warstwy sesji, wykład, zajęcia zjazdu ani zakotwiczony – i nieminiony; miniony blok dnia bieżącego – na „teraz” albo później, D706, „Przeciąganie minionych”), tylko z dnia od dziś na dzień od dziś („dziś” z zegara w chwili upuszczenia, T916); dni minione zostają bez zmian. Upuszczenie na innym dniu to „Przenieś na…” z godziną upuszczenia (identyfikator zostaje, licznik przeniesień +1, dzień, z którego przyszedł; blok szablonu staje się Twoim, wystąpienie serii zostaje wystąpieniem – w źródle `movedTo`; notatka, kroki z odhaczeniami, własne załączniki i pola nieznane tej wersji idą z blokiem, T901; niezaczęte, aktywne i przenośne bloki zakotwiczone do niego idą razem i zostają zakotwiczone, a zaczęty albo zrobiony, zaparkowany, odwołany, sesja (także własna kategorii sesji), wykład, zajęcia zjazdu i blok kategorii „nie przenosić na jutro” albo chronionej zostaje w swoim dniu z własną godziną, bez kotwicy – D424, D426, T951, T961, T980; blok, którego dzień już nie ma w planie, nie przenosi się (T983); tak samo „Przenieś na…” (dzień liczony w chwili zapisu, potem dymek „Przeniesiono: … · Cofnij” jak linia „Tygodnia”, T964) i wariant „na jutro” (zakotwiczony nigdy osobnym ruchem, cała grupa znakowana jako zmieniona wariantem, etykieta liczy bloki, które jadą, T962, T963, T985; oba dni jedną zmianą – jutro najpierw, T969)). Na tym samym dniu – przeciągnięcie jak w „Dziś” (D422, D424: bez sprawdzania zakotwiczonych, idą za nim, T955): bez rozsunięcia tylko nowa godzina, bez linii; z rozsunięciem linia „Przesunięto N bloków w 1 dniu · Cofnij” (T917). Na zajętym miejscu dzień docelowy rozsuwa kolejne elastyczne (D367, jak „Dodaj” w „Tygodniu”); oba dni to jedna zmiana, w której dzień źródłowy oddaje blok dopiero po zapisaniu docelowego – blok nigdy nie zostaje w żadnym dniu (pytanie o konflikt w docelowym – nic z niego się nie zapisuje, źródło czeka na odpowiedź, a „ich” zostawia blok tylko w jego dniu; w źródłowym – blok już tylko w docelowym, T952, T960). Nad kolumnami linia „Przeniesiono: <nazwa> na <dzień> · Cofnij” (dzień jak nagłówek kolumny, przy zakotwiczonym, który został, „ · <nazwa> został – już trwa” (zakończony – „już zrobiony”, zaparkowany – „zaparkowany”, odwołany – „odwołany”, nieprzenośny – „został w swoim dniu”; kilka – liczba mnoga, T965), przy rozsunięciu „ · przesunięto N bloków”, D422, D424, T915, T951), jedno „Cofnij” przywraca oba dni albo żaden (gdy któryś zmienił się od przeniesienia – oba zostają, komunikat jak w pasku, linia znika; nieczytelny – linia czeka). Blok, który w międzyczasie się zaczął, albo dzień, którego logu nie da się teraz przeczytać, nie przenosi się („Nie zapisano: …”); dzień docelowy, którego nie da się policzyć, dostaje blok bez rozsuwania. Rozsunięcie w dniu dzisiejszym zapala znacznik wariantów. Cienka krzywa energii w tle kolumny – ten sam silnik co oś „Dziś”: dzień miniony z logu, tylko z check-inem, z modułem energii takim, jaki był tamtego dnia (z oceny dnia i jego logu, T950); dziś na żywo – przed check-inem i po „Pomiń” od przyjętego check-inu jak dzień przyszły (T2430); „Agenda” krzywych nie ma (T954); dzień przyszły z planu od przyjętego check-inu „nie” na wszystkie pytania (100 / 100 / 100 od 04:00, D422, T903) – rysowany jaśniej, z podpisem „przyjęte”; moduł energii wyłączony – bez krzywej; liczona od nowa po każdym zapisie dnia. Komórka miesiąca: do 3 pasków – najpierw wydarzenia całodniowe, potem bloki stałe (stała godzina, bez sesji, bez zdjętych z dnia) po godzinie, potem bloki elastyczne po godzinie (bez zdjętych z dnia, niewykonanych i działających w tle; „poza planem” ma pasek; sesje – bloki kategorii rodzaju sesja – nie mają paska) – wszystko inne, co dzień ma (pozostałe wydarzenia i każdy blok bez paska, także sesje, niewykonane i w tle; bez zaparkowanych i odwołanych), jako „+N” z rodzajem – „+2 sesje”, „+1 blok”, „+1 wydarzenie”, a przy kilku rodzajach „+3 pozycje” z rozbiciem w podpowiedzi („1 sesja, 2 bloki”; P7, D563, T2002); wysokość komórki bez zmian; podpowiedź paska bloku: nazwa · godziny · stan jak w „Tygodniu” (D422, D429, T910, T1013–T1016); kropka obciążenia: praca dnia (zrobiona i w prognozie; miniony – jak zapisano) wobec budżetu – poniżej 80 %, 80–100 %, powyżej 100 % (T904; dzień bez budżetu: bez pracy najniższy, z pracą najwyższy; dzień miniony bez Twojej obecności – bez kropki, T918); obok niej, na lewo, kropka energii tej samej wielkości (N21, D595, T2600–T2606; bez kropki obciążenia stoi na tym samym miejscu; kolor puli, w odcieniu stanu i obwódce w pełnym kolorze puli, przyjęta jeszcze jaśniejsza; podpowiedź „Energia: najsłabsza bodźce 18 · na rezerwie albo niżej (rezerwa 20)”, przy przyjętej z dopiskiem „ · przyjęte”; kreator i kopia dnia jej nie mają, filtr kalendarzy jej nie zmienia): najsłabsza pula dnia w najciemniejszej minucie paska kolumny „Tygodnia” – minucie z najniższą liczbą na ekranie (remis: głowa, emocje, bodźce, ciało, potem wcześniejsza minuta) – w trzech odcieniach paska (na rezerwie albo niżej · uwaga – mniej niż 15 nad rezerwą · dobrze), liczona tym samym przejściem po minutach co pasek (T2607), z tej samej krzywej co kolumna: dzień miniony z faktów i z modułem energii tamtego dnia, tylko z check-inem; dziś przed check-inem i dzień przyszły z przyjętego check-inu – przygaszona; moduł energii wyłączony (dziś i dni przyszłe – teraz, miniony – tamtego dnia) albo dzień miniony bez check-inu – bez kropki; miesiąc dostaje tylko pulę, wartość, odcień, rezerwę i „przyjęte”, nie krzywą. „Agenda”: w każdym dniu wydarzenia całodniowe, potem bloki po godzinie (bez zaparkowanych i odwołanych, T906). Ekrany (T936–T939): nagłówek strony „Tydzień” ma przełącznik „Tydzień · 3 dni · Agenda”, zapamiętany na tym komputerze; „3 dni” ma kolumny w większej skali z tymi samymi nagłówkami, pasem całodniowych i klikaniem w siatkę co „Tydzień”; przeciągany blok pokazuje w kolumnie pod wskaźnikiem miejsce, które by zajął (godzina z krokiem 5 min), nad dniem minionym miejsce jest odrzucone (kursor zakazu, puszczenie nic nie zmienia), Esc odwołuje, klik bez ruchu otwiera dzień jak dotąd. „Agenda”: wiersz bloku – godzina, nazwa, długość, kategoria; dzień bez niczego to jedna linia „nic”; klik otwiera dzień. Ctrl+klik i Shift+klik zaznaczają bloki listy, w komórce miesiąca – paski bloków (N18, D596, D597; reguły w „Zaznaczanie wielu i zmiany grupowe”). W komórce miesiąca paski noszą nazwy bloków i wydarzeń, kropka obciążenia ma trzy odcienie i podpowiedź „Praca 5 h 10 min z 6 h”, kropka energii – kolor najsłabszej puli w odcieniu paska i podpowiedź z jej wartością (N21).
- **Kopia Ctrl + przeciągnięciem (D513):** wszędzie, gdzie przeciąganie planuje albo przenosi blok – oś „Dziś” (dziś i dni przyszłe), „3 dni” i „Tydzień” (także na inny dzień, tylko na dziś i dni przyszłe, jak D417; D707, 1.42.0: z Ctrl chwyta się każdy blok planu – także dnia minionego, biegnący i „po bloku” – i tylko kopiuje; bez Ctrl pasmo mówi „tylko kopia (Ctrl)” tam, gdzie kopia byłaby dozwolona, a inaczej dlaczego nie), „Szablony”, pas wydarzeń całodniowych, panel „Sprawy” przy osi – Ctrl wciśnięty w chwili puszczenia zostawia oryginał bez zmian i stawia kopię w miejscu upuszczenia; póki Ctrl jest wciśnięty, kursor ma „+”, a kopię widać (przerywany kafelek z „+” na osi, pasmo w „Tygodniu”, „+” przed tytułem sprawy). Kopia rozsuwa kolejne bloki elastyczne jak nowy blok (D367), a oryginał nigdy się nie zmienia – w rozsuwaniu stoi jak blok stały (kolejne elastyczne go przeskakują); kopia, rozsunięcie, nowe sprawy i kopie plików to jedno „Cofnij” w dymku „Skopiowano: <nazwa>[ na <dzień>][ · przesunięto N bloków]” (pasek „Dziś” dostaje tylko wyzwalacz znacznika wariantów, bez własnej linii; plan zmieniony po kopii – „Cofnij” nic nie cofa i mówi to); wymiany (spec „Wymiana”) kopia nie proponuje. Kopia bloku to nowy blok Twój: nowe id, notatka, nazwa, koszt, rutyna i kroki (nieodhaczone) zostają, a historia nie – bez startów, odhaczeń, licznika przeniesień, dnia, z którego przyszedł, i znaku wariantu; kopia bloku serii to pojedynczy blok poza serią, kopia bloku szablonu w „Szablonach” – nowy blok szablonu. Kopia bloku zadania albo próśb i kopia z panelu „Sprawy” to nowa sprawa (prośba) o tej samej treści z własnym stanem (niezrobiona, zaplanowana tylko w kopii, bez odhaczeń i bez „Powtarzaj” – kopia zadania powtarzanego jest jednorazowa; zrobiona trafia do „Skrzynki”), oryginał zostaje na swojej liście. Kopia bierze kopie plików i linków załączników, które blok widzi (także z szablonu i serii) – nowe pliki w folderze danych, nigdy wspólne: usunięcie kopii nie rusza pliku oryginału i odwrotnie. Z Ctrl kopia idzie zawsze na godzinę pod wskaźnikiem (nie obok innego bloku, D492); upuszczenie w miejscu oryginału nic nie robi. Wydarzenie całodniowe: kopia przesunięta o tyle dni, o ile kolumn przeciągnięto belkę (w „Dziś” – ten sam dzień), tak samo długa; bez Ctrl przeciągnięcie belki nic nie zmienia. Miesiąc i „Agenda” – bez kopiowania (w miesiącu Ctrl dalej zaznacza dni).
- **Przeciąganie minionych (D706, 1.42.0):** na osi „Dziś” dnia bieżącego (i w jego kolumnie „Tygodnia” i „3 dni”) każdy blok z własną godziną albo „po bloku”, którego czas minął – niezaczęty po końcu z planu (także stały po swoim oknie), zaczęty w pauzie po końcu z planu albo skończony (także zaparkowany po starcie); blok „po bloku” dostaje przy przeniesieniu własną godzinę (jak D708 p. 3) – przeciąga się za ciało na „teraz” (krok 5 min, w którym jest „teraz”) albo później i tam przenosi; upuszczenie wcześniej niż „teraz” niczego nie zmienia (blok wraca), bez uchwytów krawędzi i bez upuszczenia na inny blok. Blok biegnący, zapauzowany przed końcem z planu (przepracowany czas nigdy nie znika), zdjęty z dnia przed startem, bez godziny oraz sesja, wykład i zajęcia zjazdu (D712: regeneracja wstawiona po bloku i bufor 1.42 z pliku – jak każdy blok) (do potwierdzenia u użytkownika – D706 mówi „każdy”) – jak dotąd. Kopia z Ctrl bloku, który się nie przenosi (miniony, a w „Tygodniu” i „3 dniach” też tylko-do-kopii), staje dziś najwcześniej „teraz”: wcześniej pasmo kopii jest odmówione („przed „teraz””), a w „Dziś” puszczenie mówi „Kopia minionego bloku staje najwcześniej „teraz”.”. Zaczęty albo skończony staje się w nowym miejscu niezaczęty, a jego przebieg znika z dnia: każde zdarzenie jego przebiegu (start, pauzy, wznowienia, przejścia w tło, „Przedłuż”, koniec) dostaje „korektę” (`undo`) – energia, oceny i gra liczą dzień jak bez niego. Najpierw zapis planu, potem przebieg; gdy dzień (źródłowy albo docelowy) ma czekające pytanie o zmianę z innego komputera (sprawdzane w chwili zapisu), przeniesienie zaczętego albo skończonego bloku jest odrzucane – dymek „Najpierw odpowiedz na pytanie o ten dzień – potem przeniesiesz blok.” (pytanie o dzień docelowy – „… o dzień <data · dzień tygodnia> …”); przebieg schodzi tylko wtedy, gdy przeniesienie faktycznie zapisało się w pliku dnia – inaczej zostaje w dniu, ani teraz, ani później nie schodzi sam, z jednym dymkiem: „Przeniesienie czeka na zapis – przebieg został w dniu.” (pytanie albo zmiana czekająca w kolejce), „Nie wiem, czy przeniesienie się zapisało – przebieg został w dniu.” (wynik nieznany), „Blok już stoi w tym miejscu – przebieg został w dniu.” (plan ma już tę godzinę – bez linii z „Cofnij”); bez dymku zapisu o pytaniu obok, błędy zapisu (uszkodzony plik) mówione jak zawsze (w „Dziś” i „Tygodniu” jednakowo); blok, którego start cofnięto w międzyczasie, przenosi się z linią „Przeniesiono: <nazwa>”; linia nad osią „Przeniesiono: <nazwa> · przebieg zdjęty z dnia[ · Nakłada się …][ · Rozsuń] · Cofnij” (na czym leży – liczone na dniu bez jego przebiegu); „Cofnij” przywraca przebieg (korekty korekt), potem plan – nie, gdy blok zaczął się od nowa po przeniesieniu. W „Tygodniu” i „3 dniach” taki blok przenosi się pojedynczo także na dzień przyszły (jak przeniesienie – D417, na godzinę upuszczenia), wcześniej niż „teraz” dziś miejsce jest odrzucone; zaczęty traci przebieg tak samo, linia nad kolumnami „Przeniesiono: <nazwa>[ na <dzień>] · przebieg zdjęty z dnia · Cofnij” („Cofnij” – przebieg, potem oba dni). Grupa zaznaczonych przeciąga się jak dotąd (minione zostają – „minął”, „już zrobiony”). Wersja reguł 28 (koniec „Zakończ o…” przycina przebiegi; starsza wersja ustępuje prowadzenia).
- **Zamiana przeciągnięciem (D720):** o geście decyduje miejsce chwytu przeciąganego bloku (ciałem, lewym przyciskiem) – na osi „Dziś” i „Szablonów”, w „Tygodniu” i „3 dniach” (także między dniami, od dziś wzwyż jak D417); kreator – bez zamiany. Chwyt w lewej połowie kafelka – przeciągnięcie jak dotąd (godzina, D492, D513, D531). Chwyt w prawej połowie (kursor ⇄; nie nad blokiem zaznaczenia dwóch i więcej, T3462) i upuszczenie na inny blok – gdziekolwiek na jego kafelku, także na prawej części, którą D492 daje blokom równoległym – zamienia oba bloki miejscami; nad takim celem ramka i podpis „⇄ Zamień z „X””. Para trzyma brzegi: z dwóch miejsc wcześniejsze (dzień, potem godzina startu) zachowuje start, późniejsze – koniec; długości bez zmian (A 9:00–10:00 i B 10:00–10:30 → B 9:00–9:30, A 9:30–10:30). Ruszają się tylko te dwa bloki (D708) – nakładanie na inne widać jak przy każdym przesunięciu. W zamianie biorą udział tylko bloki, które da się przeciągnąć ciałem (D305; miniony dzisiejszy – D706, także zaczęty albo skończony – tylko na „teraz” albo później, dziś albo na dzień przyszły; przebieg zaczętego schodzi z dnia jak przy przeciągnięciu minionego: najpierw zapis planu, potem przebieg, te same odmowy przy czekającym pytaniu o dzień i te same dymki, linia „Zamieniono: A ↔ B · przebieg zdjęty z dnia · Cofnij”, której „Cofnij” przywraca najpierw przebieg, potem plan – nie, gdy blok zaczął się od nowa; T3454), nie dwa bloki jednej grupy równoległej (T3452); każdy wychodzi ze swojej grupy, a blok „po bloku” któregoś z nich zostaje ze swoją godziną (D708 p. 3, w „Szablonach” tak samo – D721); cel, z którym zamiana nie jest możliwa (także blok tej samej grupy), i puste miejsce – zwykłe przesunięcie na godzinę, nigdy blok równoległy (D492 tylko przy chwycie z lewej, T3460); Ctrl wciśnięty i puszczony nad celem – znowu zamiana (T3464). Grupa zaznaczonych i Ctrl (kopia) – bez zamiany, połowa chwytu nie gra roli. Zamiana to jedna zmiana z dymkiem „Zamieniono: A ↔ B · Cofnij” (oba dni „Tygodnia” – jednym „Cofnij”); gdy zamienione leżą na innych blokach – linia „Zamieniono: A ↔ B · Nakłada się na N bloków · Rozsuń · Cofnij” jak po przesunięciu (D708, T3453, T3457). W trakcie przeciągany zostaje pod wskaźnikiem, cel w swoim miejscu (T3455); próba energii (N19) – tylko w „Dziś” (T3456).
- **Kopiowanie Ctrl+C / Ctrl+V (D707, 1.42.0):** Ctrl+C na zaznaczonych blokach (także jednym otwartym, także hurtem z kilku dni) w „Dziś”, „Tygodniu” i „3 dniach” kładzie je w schowek aplikacji (dymek „Skopiowano do schowka: 2 bloki”; w schowku systemu – ich godziny i nazwy jako tekst); zaznaczony tekst na stronie Ctrl+C kopiuje jak tekst. Ctrl+V wkleja na wybrany dzień: w „Dziś” – dzień widoku (fokus gdziekolwiek na stronie poza polem tekstu), w „Tygodniu” i „3 dniach” – dzień pod kursorem (kolumna albo jej nagłówek; ostatni, nad którym był kursor; żaden – „Wskaż kursorem dzień, na który wkleić bloki.”); dzień miniony – „Na miniony dzień nie wkleisz – wybierz dzisiejszy albo późniejszy.”. Każdy blok wkleja się w godzinę ze swojego planu (blok „po bloku” i blok grupy – tam, gdzie stawia go plan) jako kopia jak przy Ctrl + przeciągnięciu (D513): wszystko poza przebiegiem – nazwa, kategoria, wariant, koszt, długość, godzina, kroki odznaczone, notatka, linki i kopie załączników, sprawy bloku jako nowe – zwykły blok (nie seria, nie szablon); pominięte: sesja, wykład, zajęcia zjazdu, blok bez godziny i blok, którego już nie ma w planie. Wklejone stoją na swoich godzinach bez rozsuwania (D708 p. 4); jedna linia „Wklejono N bloków[ · pominięto …][ · najniższa energia X → Y][ · Nakłada się na …] · Cofnij”; „Cofnij” zdejmuje kopie, póki dzień stoi tak, jak go zostawiło wklejenie. Gdy w schowku systemu jest coś nowszego (np. link skopiowany w przeglądarce), Ctrl+V należy do strony (załączniki otwartego bloku), nie do bloków. Schowek aplikacji trwa do zamknięcia okna; Ctrl+C nowych bloków go zastępuje.
- **Pamięć okresu i klawisze okresów (UX8, D2, D6, D563 P8, P9, T2010–T2019):** „Tydzień”, „3 dni” (dzień środkowy), „Agenda” (pierwszy dzień) i Kalendarz (miesiąc) pamiętają wybrany okres do końca sesji okna (nie na dysku; „bieżący” zostaje bieżącym, gdy czas idzie dalej): po przejściu do „Dziś” i powrocie – z menu albo przyciskiem – strona stoi na tym samym okresie, a oś ustawia się jak przy otwarciu widoku (P6). Dzień otwarty z „Tygodnia” (także „3 dni”, „Agendy”) albo z Kalendarza ma w nagłówku „Dziś” przycisk „← Tydzień” / „← Kalendarz”, który tam wraca; zostaje przez kolejne dni otwarte strzałkami w „Dziś”, znika po przejściu z menu, paska albo wyszukiwarki z innego ekranu. PgUp / PgDn – poprzedni / następny okres, Home – dziś (dzień, tydzień, miesiąc): w „Dziś” o dzień, w „Tygodniu” o tydzień, w „3 dniach” o dzień, w Kalendarzu o miesiąc, w „Agendzie” o 7 dni (nie przed dziś); nie w polu, nie z modyfikatorem, nie pod otwartym oknem ani przy otwartym okienku nowego bloku; klawiatura numeryczna bez NumLock (PageUp, PageDown, Home) działa tak samo; strzałki nie przewijają osi. „Agenda” ma strzałki ‹ › o 7 dni (‹ wyłączona na dziś), nagłówek „7 dni od dziś” / „7 dni od <dzień>” i „Dziś”. Przycisk „dziś” jest na każdym ekranie okresów (w „Dziś” – „Dziś”, w „Tygodniu” – „Ten tydzień”, w „3 dniach” i Kalendarzu – „Dziś”) i zawsze widoczny, wyłączony, gdy już jesteś w bieżącym okresie. Dzień „Agendy” bez niczego ma obok „nic” przycisk „+ Blok”: otwiera plan tego dnia z nowym blokiem (jak Ctrl+N tam). Ctrl+N w „Tygodniu”, „3 dniach” i Kalendarzu otwiera okienko nowego bloku (to samo co po kliknięciu siatki, bez przeciągnięcia): dziś, a gdy dziś nie ma w widoku – w pierwszym widocznym dniu od dziś (w Kalendarzu – dziś, gdy komórka dziś jest w siatce, także w sąsiednim miesiącu; inaczej pierwszym dniu oglądanego miesiąca od dziś); godzina to najbliższe wolne miejsce na godzinę tego dnia (dziś od następnego kwadransa po teraz, nie przed pobudką; inny dzień – godzinę po pobudce, a gdy pobudka dnia nie jest znana – pobudkę z typu dnia w ustawieniach; bloki w tle, zaparkowane i odwołane nie zajmują miejsca, bloki ukrytych kalendarzy zajmują – ta sama reguła co Ctrl+N w „Dziś”); widok z samymi dniami minionymi – nic, dymek „W tym widoku nie ma dnia od dziś – wróć do bieżącego okresu (Home).”; przy otwartym okienku kolejny Ctrl+N nic nie robi. Testy: `tests/web/ux8-keys-new.test.ts`, `ux8-pages.test.ts`, `ux8-calendar.test.ts`, E2E `week.spec.ts`.
- **Pomysły ergonomiczne (UX19, D565 P27–P29, T2070–T2099):** (1) „Tydzień” i „3 dni” mają przycisk „Sprawy ▸” (nie „Agenda” – lista bez kolumn); panel „Sprawy” – te same listy „Dziś” i „Skrzynka” co przy osi „Dziś”, własne zaznaczenie, menu i „Zaplanuj” – stoi po prawej od kolumn, zwinięty, dopóki go nie otworzysz; stan zapamiętuje ten komputer (zmienia D384). Sprawę (albo zaznaczone dwie i więcej) przeciągasz na kolumnę dnia: pasmo miejsca pod wskaźnikiem (godzina na siatce 5 min), puszczenie stawia blok w tym dniu jak „Zaplanuj” w „Dziś” (te same rozsunięcia, D367; Ctrl – kopia, D513; linia „Zaplanowano 3 · Cofnij” nad kolumnami, dla jednej sprawy dymek „Cofnij”); dzień miniony odmawia słowami „Dni minionych nie zmieniasz przeciąganiem.” i nic nie zapisuje; „Zaplanuj” w wierszu – dziś w najbliższym wolnym miejscu od teraz. (2) „Zastosuj szablon ▸” – ostatnia pozycja menu zaznaczonych dni Kalendarza i menu prawego przycisku na nagłówku dnia w „Tygodniu” i „3 dniach” (jeden dzień; tydzień nie zaznacza dni): podmenu z szablonami niezarchiwizowanymi (nazwa i typ dnia, w kolejności „Szablonów”), wybór idzie tą samą drogą co „Zastosuj do…” (okno godzin dziś i minionych bloków, pytanie o kolizje, „Cofnij” w linii); zaznaczenie dni Kalendarza znika dopiero po rzeczywistym zapisie szablonu (nie po otwarciu okna godzin ani pytania o kolizje, nie po „Anuluj”) i tylko gdy to nadal te same dni, jak po „Typ dnia”. Upuszczenie sprawy nad przyklejonymi nagłówkami dni i pasem całodniowym albo poza widocznym polem przewijania (pod paskiem górnym i banerami) nic nie robi (kolumna pod nimi ma godzinę, której nie widać). (3) Okno dni (`DaysDialog`) ma szybkie wybory „pn–pt tego miesiąca” i „każdy: pn wt śr cz pt sb nd” – dni pokazanego w oknie miesiąca zastępują zaznaczenie, pola „Od”/„Do” pokazują pierwszy i ostatni. (4) Panel celów nad „Tygodniem” zwija się do tytułu i linii postępu (przycisk „▾ Zwiń” / „▸ Rozwiń”, stan zapamiętuje ten komputer). (5) Ctrl+Z w oknie głównym cofa zmiany z „Cofnij” – po kolei, ze stosu okna, także gdy dymek albo linia już zniknęły; Ctrl+Y i Ctrl+Shift+Z ponawiają (punkt „Stos Ctrl+Z i Ctrl+Y”, N23 – zastępuje „ostatnie widoczne „Cofnij”” z D565 P29). Testy: `tests/web/ux19-*.test.ts`, E2E `week.spec.ts`, `template-apply.spec.ts`, `group-select.spec.ts`, `cases.spec.ts`.
- **Stos Ctrl+Z i Ctrl+Y (N23, D635–D639, T2810–T2816, T2818–T2822, T2824–T2828, T2830–T2849):** każda zmiana, przy której okno główne pokazuje „Cofnij” (dymek w rogu, linia zmiany grupowej, „Przesunięto N bloków”, linie wydarzeń całodniowych, linia szablonu, linie „Zapisz jako szablon / rutynę…”, „Skopiowano tydzień…” i dymki „Przywrócono” z „Ostatnio usuniętych”), trafia w chwili pokazania na stos tego okna – tylko na czas jego sesji (do zamknięcia albo przeładowania okna, nic na dysku; wybór innego folderu danych czyści stos, a dymki i linie „Cofnij” poprzedniego folderu znikają albo są wyłączone), najwyżej 20 zmian, najstarsze odpadają. Ctrl+Z cofa najnowszą niecofniętą zmianę – także gdy jej dymek albo linia już zniknęły; kolejne Ctrl+Z – kolejne, starsze. Cofnięcie to ten sam kod co „Cofnij” tej zmiany (widoczny przycisk znika jak po kliknięciu), a kliknięcie „Cofnij” to ten sam krok stosu (bez nowego dymku – widać, że zniknęło). Po Ctrl+Z dymek „Cofnięto: <opis> · Ponów” (opis – słowa dymku albo linii do pierwszego „ · ”); dymek stosu stoi naraz jeden (poprzedni znika, jego zmiana jest dalej pod Ctrl+Y). Ctrl+Y i Ctrl+Shift+Z ponawiają zmianę cofniętą ostatnio – dymek „Ponowiono: <opis> · Cofnij”, a ponowiona zmiana jest znowu na stosie; nowa zmiana z „Cofnij” kończy ponawianie (zwykła reguła stosu, także gdy przyszła w trakcie cofania). W trakcie cofania albo ponawiania klawisze nic nie robią, a przyciski „Cofnij” i „Ponów” zmian stosu są wyłączone. Ponowienie odwraca dokładnie to, co zapisało cofnięcie (te pola i pliki, nic poza nimi – zmiana z innego komputera w tym samym pliku zostaje), jednym zapisem z tym samym porządkiem co cofnięcie (pytanie o plik, za którym idą inne, wstrzymuje je, jak przy przeniesieniu między dniami i załącznikach) – tylko gdy każde z tych pól stoi tak, jak cofnięcie je zostawiło, log dni tej zmiany (do dziś) się nie zmienił (np. blok się nie zaczął, granica nie została zatwierdzona; zdarzenia, które przychodzą co minutę, się nie liczą; gdy logu nie da się odczytać zaraz po cofnięciu, dymek ma samo „Cofnięto: …”, bez „Ponów”), żaden z tych plików nie jest uszkodzony (uszkodzony – nic nie zapisuje, „Plik jest uszkodzony i nie jest nadpisywany – przywróć go z historii.” i zmiana schodzi ze stosu; chwilowo nieczytelny – „Nie ponowiono – plik tej zmiany jest teraz nieczytelny…” i zmiana zostaje) i to wciąż ten sam dzień logiczny; inaczej nic nie zapisuje, dymek „Nie ponowiono – od cofnięcia to się zmieniło; zostaje tak, jak jest teraz.” i zmiana schodzi ze stosu (tak samo ponowne cofnięcie ponowionej: „Nie cofnięto – od ponowienia to się zmieniło…”). Cofnięcie zmiany zmienionej w międzyczasie mówi to, co mówi jej „Cofnij” (np. „Plan zmienił się od tej zmiany – zostaje tak, jak jest teraz.”), bez „Cofnięto”, i zmiana schodzi ze stosu; tak samo, gdy cofnięcie spotkało pytanie o zmianę z innego komputera (odpowiada baner) albo zapis odmówiono (plik uszkodzony) – także gdy samo miejsce zostawiłoby zmianę na później. Cofnięcie, którego zapis nie doszedł do kolejki, albo z plikiem nieczytelnym (także gdy jego dymek błędu proponuje „Cofnij” jeszcze raz: to ta sama zmiana, a jego „Cofnij” zamyka ten dymek) albo zostawiające część na później zostaje na stosie do następnej próby. Linia szablonu „Przesunięto N bloków” cofana ze stosu, gdy już zniknęła, pisze tylko wtedy, gdy szablon stoi tak, jak go zostawiła zmiana – inaczej (usunięty albo inny) „Szablon zmienił się od tej zmiany – zostaje tak, jak jest.” i zmiana schodzi ze stosu; szablon uszkodzony – nic nie zapisuje, komunikat o uszkodzonym pliku i zmiana schodzi; szablonu nie da się teraz odczytać – dymek błędu „Nie cofnięto – szablonu nie da się teraz odczytać. Spróbuj za chwilę.” z „Cofnij” i zmiana zostaje (D638). Dymek błędu z „Cofnij” nigdy nie jest nową zmianą stosu: znika przy następnej próbie tej zmiany i gdy ona schodzi ze stosu, a gdy zmiany na stosie już nie ma, jego „Cofnij” tylko go zamyka. W trakcie cofania wyłączone są tylko przyciski zmian stosu – przyciski innych dymków działają. Ponowić można zmiany, których cofnięcie to same zmiany plików przez kolejkę zapisów okna; nie ponawiają się (dymek po Ctrl+Z bez „Ponów”, a gdy cofnięcie nie pisze przez tę kolejkę – bez dymku): usunięcie bloku, który biegł (cofnięcie otwiera go timerem), „Odwołaj” i „Zaparkuj” grupy, zmiana grupowa kosztu zaczętego bloku, „Przelicz koszty ×N” i zmiany drzewa kategorii (linia Ustawień; ich dymek „Cofnięto” – tak), „Pominięto pytania o objawy”, zamknięcie dnia z listy niezamkniętych, „Skończono” i „Zapisano rutynę” z kroków, granica po zmianie typu dnia, kopia Ctrl + przeciągnięciem (jej dymek „Cofnięto” – tak; dzień nieczytelny – dymek błędu z „Cofnij”, zmiana zostaje), zastosowanie szablonu w dni (dymek „Cofnięto” – tak), import zjazdów, zmiany serii, zapomniany komputer, „Przywrócono” z „Ostatnio usuniętych”. Klawisze idą za literą układu (QWERTZ – Z i Y na swoich miejscach), nie działają w polu tekstowym (jego własne cofanie i ponawianie), pod oknem i przy otwartym menu; pusty stos – klawisz zostaje przeglądarce; przytrzymany klawisz to jeden krok. Poza stosem jak dotąd (T2071): „Cofnij zatwierdzenie” karty planu porannego i akcje automatyczne paska. Przykład (test E2E `tests/e2e/undo-stack.spec.ts`): trzy bloki usunięte w „Dziś”, trzy razy Ctrl+Z – plik dnia znowu ma wszystkie trzy (najpierw ostatni usunięty), dwa razy Ctrl+Y – nie ma dwóch cofniętych ostatnio; blok przemianowany po Ctrl+Z – Ctrl+Y mówi „Nie ponowiono…” i nic nie zapisuje. Testy: `tests/web/undo-stack.test.ts`, `tests/web/undo-redo.test.ts`, `tests/web/undo-review.test.ts`, `tests/web/ux19-undo.test.ts`. **Jedna reguła „Cofnij” (UX-WSP-2, D975):** każda zmiana planu jednym ruchem kończy się dymkiem „co się stało · Cofnij” (ta sama zmiana na stosie okna – klik i Ctrl+Z to ten sam krok): przeniesienie bloku przeciągnięciem („Przeniesiono „Raport” na 18:30”; w „Tygodniu” i „3 dni” na inny dzień – „Przeniesiono „Raport” na wt 06.01 12:00”), zmiana długości krawędzią bloku niezaczętego („Zmieniono długość „Raport”: 18:30–19:45”), usunięcie, szybki wpis do Skrzynki z telefonu („Dodano do Skrzynki: X · Cofnij” – cofnięcie zdejmuje wpis); komputer 10 s, telefon 20 s. Przeniesienie, które kładzie blok na inne, zostaje linią nad osią z „Rozsuń” i „Cofnij” (D708) – bez drugiego dymka; przeniesienie z rozsunięciem i z blokami, które zostały (zaczęte zakotwiczone), zmiany grupowe i rozsunięcia – linie jak dotąd. Zmiana długości trwającego bloku (przez zegar) i okno szybkiego wpisu komputera nie mają „Cofnij” w dymku.
- **Oś przy otwarciu i napisy granicy (UX7, D563 P6, T2000–T2005):** „Dziś”, „Tydzień” i „3 dni” po otwarciu strony (i po powrocie na nią; w „Tygodniu” i „3 dniach” także po zmianie widoku, nie przy strzałkach) przewijają oś: gdy w widoku jest dziś – linia „teraz” stoi na 1/3 widocznej wysokości (w „Tygodniu” i „3 dniach” pod przyklejonym nagłówkiem dni), w innym dniu albo zakresie bez dziś oś zaczyna się od godziny przed pobudką (najwcześniejszą z widocznych dni); gdy oś i tak zaczyna się o tej godzinie albo później, strona zostaje u góry, z kartami nad osią. W „Dziś” przewinięcie nigdy nie wychodzi ponad górę pierwszej karty, która o coś prosi (plan poranny niezatwierdzony przez Ciebie, „Wstałeś później?”, niezamknięte dni, rytuał) – jej początek zostaje widoczny. Oś idzie za treścią, która zmieni się nad nią po otwarciu (pasek wydarzeń, karta-prośba, która przyjdzie z wolnego odczytu), do pierwszego działania: kółka nad stroną, kliknięcia gdziekolwiek w oknie, klawisza albo każdego przewinięcia, którego oś nie zrobiła sama (karta wydarzenia po Ctrl K, rytuał z paska) – najwyżej 60 s; w tym czasie przeglądarka nie przesuwa strony sama (`overflow-anchor`). W „Dziś” dalsze dni przez strzałki i „Dziś” ustawiają oś tak samo (zmiana doby logicznej pod otwartą stroną nie ustawia osi od nowa: „Dziś” wraca na ostatnie przewinięcie, „Tydzień” i „3 dni” zostają tam, gdzie były; widok zdjęty, zanim cokolwiek zrobiłeś – np. folder chwilowo niedostępny – ustawia oś od nowa); powrót z „Agendy” do „Tygodnia” albo „3 dni” to nowe otwarcie widoku. Gdy granica (propozycja albo zatwierdzona) i maksimum wypadają o tej samej godzinie, oś ma jedną linię z jednym napisem: „propozycja · maksimum 19:00” albo „granica · maksimum 19:00” (zamiast dwóch napisów jeden nad drugim).
- **„Dziś” lżej (UX9, D3, D4, D7, D8, D10, D563 P10, P11, T2040–T2049):** nad osią „Dziś” zostają tylko karty, które o coś pytają (plan poranny, „Wstałeś później?”, dni niezamknięte, rytuał); karty rutyn stoją w panelu bocznym, a legenda energii jest zwinięta pod „?” przy linii budżetu (na telefonie linia budżetu stoi we własnym wierszu na całą szerokość, „Potwierdź minione wg planu” i „?” pod nią przy prawej krawędzi – T4760; nagłówek karty planu porannego zawija się – „Gorszy dzień” i „Zatwierdź” schodzą pod nazwę, gdy się obok nie mieszczą, słowa nigdy się nie łamią – T4814; rozwinięta legenda mówi też, że liczby przy kafelkach to „koszt całego bloku, od −100 do 100; 1 = 1 punkt energii” – tym samym zdaniem otwiera się okienko kosztu na kafelku). Ostrzeżenia dnia (praca po maksimum z godziną maksimum, minimum regeneracji, budżet z liczbami i podpowiedzią, co zrobić, oraz prognoza energii na poziomie rezerwy; na dniu minionym bez rady, co zrobić) stoją tylko w panelu bocznym i – gdy go zastępuje – w panelu bloku, nie w planie porannym; panel bloku mówi też (także o rutynie otwartego bloku – panel nie ma „Zakończ rutynę”) „Rutyna „X” czeka na kroki” z przyciskiem „Pokaż kartę” (zamyka panel), bo karty rutyn stoją w panelu bocznym. Panel nowego bloku ma nagłówek „Nowy blok” i linię „Zapisze się, gdy opuścisz panel · Esc – odrzuć” (po zmianie pola albo rozpoczętym zapisie – sama pierwsza część, bo Esc już go nie odrzuci); okienko nowego bloku w „Tygodniu” – „Zapisze się po Enter w nazwie albo po kliknięciu poza okienkiem · Esc – odrzuć”, a „Tydzień” i „3 dni” nad siatką mówią, co robi klik, przeciągnięcie i Ctrl. Przycisk rutyny w karcie to „Zakończ rutynę (3 z 5)”; plan poranny ma „Zatwierdź” w nagłówku (obok tego na dole karty), gdy jest propozycja granicy i pokazany jest plan, nie pytania przed nim. Okienko kosztu na kafelku ma nagłówek „Koszt bloku” z tym samym zdaniem o jednostce i zakresie; wiersze „Dzień w liczbach” i linia budżetu mają podpowiedzi (granica, maksimum, twardy koniec projektów, pula projektów…). Pasek narzędzi notatki mówi „Esc – cofnij zmiany”, a w trybie „Powiększ” „Esc – pomniejsz” (Esc dalej cofa niezapisane zmiany, a powiększoną notatkę tylko pomniejsza, P11).
- **Chowanie paneli „Dziś” (D883, TELN4, T4490–T4499, T4690–T4698, T4810–T4814):** w „Dziś” da się schować wszystko poza osią dnia, wierszem dnia (data; na telefonie jedna linia – D848) i kartami, które o coś pytają (plan poranny, rytuał, „Wstałeś później?”, dni niezamknięte, pytania o konflikt); banery u góry zostają. Komputer: góra okna (nazwa i pasek „Teraz”), menu boczne, panel „Dzień”; telefon: góra (pasek „Teraz” ze stanem synchronizacji w jego wierszu – D898), pas pul energii G E B C obok osi, dolne menu. Każdy panel ma na krawędzi uchwyt ze strzałką (bursztynowa ramka na ciemnym tle; komputer – kwadrat 22 px, telefon – przy pulach pigułka 22×44 z polem dotyku co najmniej 44 pt, góra i dolne menu według D898 niżej – dotknięcie uchwytu nie trafia w linię paska „Teraz”, „Zwiń”, „+”, oś ani pod pasek stanu): kliknięcie albo przeciągnięcie uchwytu w stronę strzałki chowa panel; na telefonie także przesunięcie palcem samego panelu w stronę najbliższej krawędzi (góra – w górę, pule – w prawo, menu – w dół). Gest zaczyna się tylko na panelu albo uchwycie, nigdy na osi – przewijanie, przytrzymanie i przeciąganie bloków bez zmian. Schowany panel zostawia uchwyt przy krawędzi: komputer – pasek 16 px u góry z uchwytem pośrodku, szyna 16 px menu i szyna 34 px „Dzień” (uchwyt, pionowy napis „Dzień”, liczba ostrzeżeń dnia na różowo, bursztynowa kropka, gdy rutyna czeka na kroki; kliknięcie w szynę pokazuje panel); telefon – ikona ⌄ w wierszu daty (różowa kropka – błąd synchronizacji, bursztynowa – zmiany czekają na wysłanie; D898), uchwyt 26×64 przy prawej krawędzi z czterema kropkami pul – obok osi, w środku widocznej części dnia, nigdy wyżej niż początek osi (nie zasłania kart ani linii budżetu nad osią; oś zajmuje miejsce pasa poza odstępem na pole dotyku uchwytu), okrągły przycisk w prawym dolnym rogu nad wskaźnikiem „do domu” (D898). Na komputerze uchwyt menu stoi tuż obok jego prawej krawędzi, a uchwyt panelu „Dzień” na jego krawędzi z odstępem od osi – żaden nie leży na pasku przewijania. Powrót: dotknięcie uchwytu albo przeciągnięcie go do środka. Uchwyt użyty klawiszem (Enter, Spacja) przekazuje fokus uchwytowi, który zostaje po drugiej stronie; uchwyty mówią czytnikowi ekranu, czy panel jest pokazany. Chowany panel zatwierdza pole, które edytujesz, a schowana góra zachowuje to, co było w pasku „Teraz” (wpisywany tekst, otwarte pole kosztu, rozwinięcia), ale nie jest na widoku: Esc jej nie zwija (idzie do tego, co widać), a pytania paska („Dalej?”) nie liczą się jako zobaczone (D231) – od pokazania góry znowu tak; rozwinięty pasek „Teraz” na telefonie przewija się palcem – przesunięcie w górę chowa górę tylko przy pasku zwiniętym. Schowane zostaje schowane (także po ponownym uruchomieniu), aż je pokażesz – pamięć tego urządzenia, nie folder danych; niezależnie od D830 (przewijanie chowa tylko górę widoczną; pokazana uchwytem wraca widoczna). Chowanie dotyczy tylko „Dziś”: inne ekrany (i na telefonie „Więcej” oraz ustawienia telefonu) pokazują wszystko bez uchwytów. Panel bloku otwiera się jak dotąd także przy schowanym „Dzień”. Komputer: Ctrl+\ chowa naraz górę okna, menu boczne i panel „Dzień” (gdy któryś z tych na widoku jest widoczny – panel „Dzień” zastąpiony panelem bloku się nie liczy), a gdy wszystkie na widoku są schowane – pokazuje je; nie przy otwartym oknie dialogowym ani w polu do pisania. Pasek pulpitu (D229) bez zmian.
- **Telefon: góra i dolne menu bez pustych pasów (D898, D900; T4900–T4905):** pasek „Teraz” to jeden wiersz 40 px – linia paska i po niej krótki stan synchronizacji („✓ 9:10” po przebiegu, „↑ 2” – zmiany czekają, „Bez sieci”, „↻ …” – przebieg trwa, „⚠ Błąd”, „⚠ Zaloguj”, „⚠ 2 pliki” – pliki odrzucone przez OneDrive; kolor jak linii synchronizacji, dotknięcie – ustawienia telefonu, pełny tekst problemu – baner pod górą jak dotąd); osobna linia synchronizacji zostaje tylko w „Więcej” i w ustawieniach telefonu. Wiersz daty 40 px: „[← powrót] ‹ data › … [⌃] ⋯” – strzałki i „⋯” bez ramek 32×32, data 14,5 px; ikona ⌃ (32×32, lekkie tło w ramce) chowa górę, schowana góra zostawia w tym miejscu ikonę ⌄ z kropką stanu synchronizacji – pod wycięciem ekranu zostaje sam bezpieczny margines. Dolne menu 56 px: kreska 28×4 na górnej krawędzi w pasie 8 px (jej pole dotyku to ten pas – nie zabiera dotyku ikonom), wiersz 48 px (sześć równych miejsc; ikony 20 px, podpisy 10 px; „+ Dodaj” to zwykła pozycja – ikona i podpis w kolorze akcentu, bez koła, D951); schowane – okrągły przycisk 40 px w prawym dolnym rogu nad treścią, 8 px nad wskaźnikiem „do domu” (pasek zaznaczania i dymki stoją nad nim). Gesty jak przy D883: przesunięcie paska w górę chowa górę, przesunięcie menu w dół – menu; przeciągnięcie ikony albo przycisku w stronę strzałki działa jak dotknięcie. Tryb skupienia (D900): dwukrotne dotknięcie pustej części wiersza daty (odstęp między › a ikoną, co najmniej 24 px – długa data skraca się pierwsza) chowa naraz górę i dolne menu, kolejne pokazuje oba; gdy schowane jest tylko jedno – pokazuje oba; pas pul bez zmian. Pojedyncze dotknięcie daty dalej wraca do dziś (D895); dotknięcia daty i strzałek nigdy nie są dwukrotnym dotknięciem wiersza; dwukrotne dotknięcie nie powiększa strony.
- **Telefon: klawiatura i „Szukaj” pod belką (D954, D962, UX-TEL-8; T5240–T5245):** gdy wysuwa się klawiatura, nad nią podnosi się tylko arkusz „+” („Do Skrzynki”, D961), szkic bloku, panel bloku z notatką, okienko nowego bloku w „Tygodniu” i okna-arkusze; oś i listy stoją w miejscu, a pole z kursorem jest przewijane w widok wewnątrz arkusza. Ekran bez arkusza kończy się nad klawiaturą. Wymaga pliku aplikacji z wtyczką klawiatury (AltStore); bez niej (przeglądarka) działa zapasowo przez `visualViewport`. Pod „Szukaj” dolne menu zostaje widoczne (aktywna pozycja „Szukaj”), „Zamknij” w rogu zostaje, dotknięcie innej pozycji zamyka szukanie i przechodzi tam; lista wyników kończy się nad menu albo nad klawiaturą.
- **Telefon: reszta miejsca (przegląd intuicyjności, D989–D996; T5440–T5448):** „Kalendarz” po wejściu ma rozwiniętą listę dzisiejszego dnia pod siatką, a dotknięcie dnia nie przewija ekranu (nazwa miesiąca i „‹ ›” zostają); „Więcej” ma tytuł u góry i listę dosuniętą do dołu, tuż nad belką (przy długiej liście – zwykłe przewijanie); w check-inie planu porannego jedno pytanie to jeden wiersz (nazwa po lewej, „nie / trochę / tak” obok siebie, przy wąskim ekranie pod nazwą, nigdy jedno pod drugim), a krok z „Zapisz” i „Pomiń” mieści się na jednym ekranie; „Zamknij dzień” w rytuale jest przyklejone u dołu nad belką z napisem „Zamknij dzień · 3 do potwierdzenia”, gdy wiersze czekają; „Zaplanuj…” w „Sprawach” otwiera arkusz od dołu (nigdy pod belką); przycisk karty bloku trwającego dłużej mówi „Przesuń resztę +60 min” i zawija się w przycisku; w „Tygodniu” i „3 dniach” kafelek, na którym cztery liczby kosztu się nie mieszczą, pokazuje cztery słupki pul (liczby – w panelu bloku); w pasku „Teraz” bez bloku „Bez bloku ▾” ma szerokość napisu, a „Start: <nazwa>” obok dostaje resztę wiersza (D993). Komputer bez zmian.
- **Czytelna energia (D500):** obok osi „Dziś” energia to cztery wąskie pasy G · E · B · C (głowa, emocje, bodźce, ciało – D520), każdy od 0 do 100, z wypełnionym słupkiem; rezerwa to kreska w każdym pasie, słupek na rezerwie i poniżej niej jest jaśniejszy (D689), a przy kresce „teraz” stoją cztery aktualne liczby. W „Tygodniu” i „3 dniach” energię dnia pokazuje wąski pionowy pasek przy lewej krawędzi kolumny w kolorze najsłabszej puli w danej chwili: dobrze, uwaga (najsłabsza pula mniej niż 15 nad rezerwą, np. przy rezerwie 30 – poniżej 45) i na rezerwie albo niżej (dokładna wartość – D689; tak też mówi legenda); pod blokami nic nie leży. Dzień przyszły (liczony od przyjętych 100/100/100/100 o 04:00, D422) i dziś przed check-inem albo po „Pomiń” (T2430) są jaśniejsze (połowa krycia) z podpisem „przyjęte” – w kolumnie „Tygodnia” i „3 dni” oraz przy osi „Dziś” (pod literami G · E · B · C; liczby przy kresce „teraz” przygaszone); po check-inie pełne, podpis znika; dzień miniony bez check-inu – bez energii. Przyjęty check-in służy tylko do rysowania – nigdy nie trafia do logu ani do pliku dnia. Dziś bloki planu niezaczęte, nieodwołane i niezaparkowane, których planowany start minął, liczą się w rysunku energii (pasy „Dziś”, pasek kolumny dnia bieżącego w „Tygodniu” i „3 dniach”) tak, jakby odbyły się według planu (D641): w swoim miejscu w planie (elastyczny nie przesuwa się na „teraz”), raz – ich odcinek prognozy znika; minuty, w których według logu z przodu biegł inny blok, była prośba albo „Odcinam się”, liczą się z logu, a blok, któremu log zabrał wszystkie minuty przed „teraz”, zostaje w prognozie (przy „teraz”); tak samo niezaczęte sesje czekające na „Zacznij” (D643); blok po buforze dekompresji, którego nie ma (odwołany, zaparkowany, jego chwila minęła), stoi zaraz po swojej kotwicy, jak w prognozie. W linii nad osią „Dziś”, obok „?” legendy, stoi wtedy przycisk „Potwierdź minione wg planu (N)” (D655, D664 – pełny napis z liczbą bloków, przy odznaczonych „(2 z 3)”; tylko gdy są takie bloki; nie w pasku pulpitu): jedno kliknięcie zapisuje wszystkie zakładane bloki, których planowany koniec minął i których miejsca nie zajął żaden fakt z przodu (także w tle, stałe bez startu i z „Nie licz do energii”), jako „odbył się” rytuału – start według planu na miejscu z planu, w tle w tle, i koniec „zrobione”; „▸” rozwija ich listę z polami wyboru – odznaczony zostaje zakładany; dymek „Potwierdzono wg planu: N bloków · Cofnij” (Ctrl+Z; blok, którego nie było już do potwierdzenia, dopisuje „· 1 bloku nie było już do potwierdzenia”) cofa całą partię, a blok zmieniony od tego czasu zostaje, jak jest. Potwierdzenie nie zmienia kosztów bloków (blok grupy zaczyna się z grupą, bufor dekompresji – w swojej długości) ani krzywej do „teraz”: linia „zakładana” liczy minioną część dnia tak, jakby te bloki były już potwierdzone (D665) – także czas wolny między nimi i po nich (regeneracja przerw ≥ 30 min liczy się z faktów, więc bez tego przerwa przed kliknięciem i po nim liczyłaby się inaczej). Od „teraz” krzywa liczy według prawdziwej prognozy, tam gdzie stoją kafelki (np. elastyczny blok po niepotwierdzonych zaczyna się później); po kliknięciu kafelki i krzywa za „teraz” przesuwają się razem. Blok z „Nie licz do energii” potwierdzony wg planu (tu, w rytuale albo „Dodaj jako zrealizowane”) dalej nie liczy się do energii (na napisie kosztu ta sama przekreślona błyskawica co przy niezaczętym, D661, z podpowiedzią „Nie liczy się do energii (odbył się wg planu)”), a jego minuty – i minione minuty niezaczętego – nic nie zmieniają; liczy go dopiero start podany przez Ciebie – od „Zacznij jeszcze raz” (wcześniejszy przebieg wg planu dalej się nie liczy), poprawiony start (cały blok), posiłek po nieobecności z prawdziwymi czasami. Fakty „odbył się” nie są dowodem kosztów w kalibracji (posiłek i regeneracja po nieobecności – prawdziwe czasy – zostają dowodem, choć próbki czasu nie dają); bufor dekompresji bez miejsca przed swoją ostatnią minutą nie ma wiersza w rytuale, a „Dodaj jako zrealizowane” pomija go z powodem „bufor nie miał miejsca”. Kafelek takiego bloku stoi na miejscu z planu, tam gdzie liczy go energia (D642; w „Dziś” i w kolumnie dnia bieżącego „Tygodnia” i „3 dni”, przy włączonym module energii – „Agenda” i miesiąc zostają z prognozy), z przerywaną ramką „zakładany”, nieprzygaszony (D644, D646 – także stały bez startu; przygaszone są tylko bloki, które się odbyły: zaczęte albo „odbył się”); da się go zacząć, odwołać i przeciągnąć jak dotąd – dolna krawędź liczy długość od miejsca widocznego, przeciągnięcie zaznaczenia i „Przesuń o” – od miejsca kafelka, upuszczenie obok grupy pokazuje blok tam, gdzie stanie, a przełączenie „po bloku” → „o godzinie” zostawia go tam, gdzie stoi; wolna godzina Ctrl+N, „ok. HH:MM” w panelu bloku, upuszczenie na pełną grupę i „Przesuń resztę dnia o…” biorą miejsce z prognozy; po starcie – tam, gdzie naprawdę biegł. Odcinki krzywej (do „teraz”), w których z przodu stoi zakładany blok, są jaśniejsze z przerywaną krawędzią, na pasku kolumny przerywane (stały blok planu w tle sam ich nie zaznacza); liczby przy „teraz” w takim odcinku są przygaszone; najechanie dopisuje „ · zakładane”, podpowiedź przyczyny – „ · zakładane” (z godzinami planu, gdy kafelek stoi gdzie indziej); legenda: „przerywane – zakładane (blok planu niezaczęty)”. Niezaczęty elastyczny blok w tle (kategoria „zaczyna w tle”, np. rutyny, regeneracja, posiłek – prognoza dnia go nie stawia) liczy się w rysunku energii na miejscu z planu w pełnym koszcie, także obok bloku z przodu – z planu, z logu czy biegnącego (koszty się sumują; przerywa go tylko prośba i „Odcinam się”); w jego minutach bez niczego z przodu czas wolny nie dodaje „gra, film”; przed „teraz” – zakładany i przerywany jak wyżej (D647), od „teraz” i w dniach przyszłych liczy się w energii dnia zawsze – w prognozie, ostrzeżeniu o rezerwie, „Ułóż pod energię”, „Najtańszej zamianie”, „Wstaw regenerację tutaj” i kropce dnia w miesiącu, bez przerywania (D652). Blok z „Nie licz do energii” (D648) – własnym (okienko kosztu na kafelku, każdy niezaczęty blok) albo, tylko w tle, swojej rutyny lub podkategorii („Nie licz do energii, gdy niezaczęta w tle” w „Rutynach” i w „więcej” podkategorii, z datą „Od kiedy”) – nie liczy się w żadnej energii, dopóki się nie zacznie (rysunek, prognoza, ostrzeżenia, „Ułóż”, kropka miesiąca): jego minuty bez niczego z przodu niczego nie zmieniają (bez kosztu i bez „gra, film”); zaczęty liczy się z faktów jak każdy. Własny przełącznik bloku wygrywa z rutyną i podkategorią (wyłączony na bloku – blok się liczy). Energia na żywo (N19) i linie „najniższa energia X → Y” po zmianach (grupowych, „Zaplanuj…”, „Rozłóż w luki”) dziś liczą tak samo (D645). Dziś od teraz jedna energia (D688, zastępuje część D641): ostrzeżenie dnia, „Wstaw regenerację tutaj” (N3), „Najtańsza zamiana” (N22), „Ułóż pod energię” i ich liczby „X → Y” oraz kolor i linia rezerwy paska pulpitu (i jej powiadomienie) liczą tak jak pasy – z zakładanymi minionymi blokami. Kropka dnia w miesiącu, gra, oceny, zamrażanie, statystyki, kalibracja, zejścia do rezerwy (zapis prowadzącego, nagroda, warianty przy zejściu) liczą bez zakładania minionych bloków – z faktów. Najechanie na pas albo pasek pokazuje godzinę i cztery wartości („10:30 · głowa 71 · emocje 66 · bodźce 41 · ciało 80”); kształt jest wygładzony, ale nigdy nie wychodzi ponad ani pod wartości prognozy. Legenda mówi „energia 0–100” i nazywa odcienie paska. Obwódka przy przyczynie (N20, T2560–T2573, D592, D689–D691): kafelek bloku, w którego czasie pula po raz pierwszy od teraz schodzi do rezerwy (z powyżej rezerwy na rezerwę albo niżej – dokładna wartość, ten sam próg co ostrzeżenie i pasek, D689; ten sam zakres co ostrzeżenie dnia – od teraz do końca osi, także po porze snu; dziś zejście, które już minęło, nie daje obwódki ani swojemu, ani późniejszemu blokowi, a pula, która teraz jest na rezerwie albo niżej, ma obwódkę na bloku, który teraz kosztuje w niej najwięcej (bez takiego bloku – bez obwódki), a gdy potem wzrośnie powyżej rezerwy i znów zejdzie – też na bloku tego zejścia, D690; przyczyną jest blok, który w minucie przed zejściem kosztuje w tej puli najwięcej – z przodu albo w tle; blok z kosztem całości – jego udział tej minuty, D691, zastępuje T2562; blok biegnie według silnika – dla dnia przyszłego z prognozy, więc blok pod stałą sesją, który prognoza wykonuje po niej, ma obwódkę na kafelku w planowanym miejscu, a podpowiedź dopisuje na końcu „ · w prognozie 17:00–18:30” (albo „ · biegł 10:00–10:20” dla biegu z logu, np. po zamianie przy „Zacznij”) – tylko gdy bieg bloku w ogóle nie nachodzi na jego kafelek (przesunięcie o kilka minut, krótsza sesja, przycięcie do końca dnia nic nie dopisują; dwie pule tego samego biegu – miejsce raz); biegi bloku, które się stykają (log do teraz i prognoza od teraz), liczą się jako jeden, więc „28 → 19” nie zależy od tego, kiedy jest „teraz”; dzień zaczynający się na rezerwie albo poniżej nie ma przyczyny, dopóki pula nie wzrośnie powyżej rezerwy i znów nie zejdzie), ma obwódkę w kolorze tej puli i – po najechaniu – podpowiedź „Tu głowa schodzi do rezerwy (28 → 19)” (poziom puli na początku bloku → najniższy w bloku; dwie pule w jednym bloku: obwódka pierwszej w czasie, podpowiedź wymienia obie; zejście, w którego minucie żaden blok nie kosztuje w tej puli, nie ma obwódki; przy równym koszcie bierze pierwszy plan, potem później zaczęty, potem mniejsze id; bloki zaparkowane, odwołane i minione niezaczęte nie są przyczyną – poza minionymi, które dzisiejsza krzywa zakłada według planu, D641); w „Dziś”, „3 dniach” i „Tygodniu” – dzień całkiem miniony zachowuje obwódkę na bloku pierwszego zejścia każdej puli (historia dnia, blok jak wyżej – D691; późniejsze zejścia tego dnia obwódki nie dają, T-e3), dzień przyszły – od początku swojej krzywej; podpowiedź otwiera się po najechaniu i z fokusem na kafelku (nie w trakcie przeciągania bloku), Tab z kafelka przenosi fokus do przycisku w podpowiedzi, jeśli ją ma; takim przyciskiem jest „Wstaw regenerację tutaj” (N3), gdy propozycja z ostrzeżeń dnia staje przed blokiem tego kafelka dla jego puli – w „Dziś” i w kolumnie dnia bieżącego „3 dni” i „Tygodnia” (T2961–T2963). Energia na żywo (N19, D593, D594, T2579–T2585): w trakcie przeciągania bloku lub grupy (także z Ctrl – kopii), zmiany długości krawędzią i w okienku kosztu na kafelku, zanim cokolwiek zapiszesz, obok miejsca stoi podpis „najniższa energia 52 → 44 (G)” (najniższa energia dnia przed zmianą i z nią, litera puli, w której jest najniższa po zmianie – ta sama liczba co w linii po zmianie grupowej, D529) policzony próbnie z planu po zmianie; przy dniu przyszłym i dziś przed check-inem z dopiskiem „przyjęte”; gdy najniższa się nie zmienia, podpisu nie ma (także przy zmianie długości – koszt całego bloku zostaje, więc zwykle bez podpisu, D697); liczy się dopiero, gdy wskaźnik chwilę spocznie, w tym czasie stoi poprzedni wynik przygaszony (oś nie zacina się); Esc w trakcie przeciągania odwołuje je i niczego nie zapisuje, podpis znika też po puszczeniu. W „Tygodniu” i „3 dniach” podpis stoi pod pasmem bloku trzymanego nad kolumną i mówi o dniu, na który blok by stanął.
- **Koszt na kafelku (D501):** kafelek każdego bloku, także regeneracji, ma w prawym dolnym rogu koszt całego bloku (D695) czterema liczbami w kolorach pul, zawsze w kolejności G · E · B · C, także gdy ciało ma 0 (D524: „3 · 1 · 1 · 0”; regeneracja z minusem, „−1 · −2 · −3 · −1”) – własny koszt bloku, a bez niego koszt rutyny, wariantu albo kategorii (D512). Kliknięcie napisu otwiera przy kafelku okienko tylko dla tego bloku: głowa, emocje, bodźce i ciało z polem do wpisania liczby całkowitej między przyciskami [−] i [+] (od −100 do 100, D568; liczba spoza zakresu jest odrzucana z powodem pod polem; kółko myszy nad polem zmienia liczbę o 1, z Shiftem o 10, w tym zakresie (pole pokazuje własną liczbę podczas obrotów i zapisuje ją raz na gest – 0,4 s po ostatnim obrocie, od razu po wyjściu z pola albo zamknięciu okienka; zapis jak [−] / [+]; w formularzach, które zapisuje dopiero „Zastosuj” / „Zapisz” – okno „Koszt…” grupy, okna ✎ i „+ Nowa…” – każdy obrót od razu zmienia liczbę formularza), a nad polem strona się nie przewija; trwające przewijanie strony ma pierwszeństwo (kółko nad polem krócej niż 0,4 s po kółku poza nim przewija stronę, nie zmienia liczby), jeden krok to jeden ząbek myszy (także przy skalowaniu ekranu; touchpad – co 100 px sumy przesunięć), z Ctrl / Meta kółko powiększa jak zawsze – tak samo nad polami kosztu w „Koszcie…” grupy bloków, w okienku kosztu rutyny („Rutyny”, ✎ rutyny), w Ustawieniach i w oknach ✎ / „+ Nowa…”, nie w kreatorze) oraz „Jak podkategoria (3·1·1·0)” – „Jak wariant (…)”, gdy wariant bloku ma własny koszt (D510), a „Jak rutyna (…)”, gdy koszt idzie z rutyny (D512) – które usuwa własny koszt bloku; zmiana zapisuje własny koszt bloku i przelicza prognozę; blok serii pyta o zakres („Tylko to / To i następne / Cała seria”) w każdym widoku, raz na otwarte okienko; na bloku zaczętym nowa liczba to koszt całego bloku (D696): brakująca część rozkłada się na resztę bloku, a liczba mniejsza niż to, co blok już zużył, oddaje różnicę od razu (minione minuty bez zmian) (to samo okienko ma trwający blok paska – „⋯” → „Koszt ▸”, D585, rozdział „Widget”), a zaczęty blok serii zmienia się bez pytania tylko on; starsza wersja na drugim komputerze, która zobaczy taką zmianę, od razu proponuje instalację nowej, blok skończony i dzień miniony pokazują sam napis. Na niskim kafelku napis stoi na końcu wiersza nazwy, a gdy i tam brak miejsca – pokazuje się po najechaniu. Tak samo w „Dziś”, „3 dniach” i „Tygodniu” (w „Tygodniu” skrócony „3·1·1·0”) oraz w „Szablonach” (D512): kafelek bloku szablonu ma ten sam napis i okienko, a zmiana zapisuje własny koszt bloku w wersji szablonu od daty „Zmiany od” (bez pytania o zakres serii); kafelki spoza szablonu (sesje, wykłady) – sam napis. W „Dziś”, „3 dniach” i „Tygodniu” okienko ma przycisk „Zapisz na stałe w <źródło>” (D649) dla najbliższego źródła kosztu bloku według kolejności D512 – jeden: blok szablonu (szablonu dnia albo kopii „Zastosuj szablon w…”) – szablon, inaczej blok rodzaju „rutyna” – rutyna, inaczej wariant, inaczej podkategoria (bez przycisku przy wystąpieniu serii i buforze). Blok spoza szablonu ma przycisk następnego źródła. Podkategoria i wariant zapisują się jak w Ustawieniach od dziś (dni wcześniejsze bez zmian, dymek „Zapisano na stałe w podkategorii „X” od dziś · Cofnij”; gdy późniejszy wpis ustawień nadpisuje koszt – „od dziś do DD.MM”), rutyna – jej koszt (przebiegi i energia dni minionych bez zmian, zaczęte bloki od tej chwili; dymek „Zapisano na stałe w rutynie „X” · Cofnij”); rutyna albo wariant w archiwum, które dalej dają blokowi koszt – bez przycisku. Przy bloku dnia przyszłego przycisk podkategorii albo wariantu jest tylko wtedy, gdy zapis od dziś da temu dniowi ten koszt (późniejsza zmiana w Ustawieniach od wcześniejszej daty go zakrywa – bez przycisku). Szablon (D640) – „Zapisz na stałe w szablonie „<nazwa>””: zapisuje koszt, który okienko pokazuje („Jak podkategoria” – szablon też bez własnego kosztu), do bloku wersji szablonu obowiązującej w dzień bloku – w tej samej wersji, od dnia bloku (nigdy przed dziś); dni wcześniejsze tej wersji liczą koszt, który miały (blok wersji pamięta koszty do dat – kolejne kliknięcie w późniejszym dniu nie zmienia dni przed nim; w „Szablonach” notka „Koszt bloku – do DD.MM: …; od DD.MM: …”; zmiana kosztu w „Szablonach” daje znów jeden koszt, „Przelicz koszty ×N” przelicza też koszty do dat), wersje późniejsze z dawnym kosztem bloku dostają nowy, zmienione ręcznie zostają. Dymek podaje dzień, od którego zmiana wchodzi. Kliknięcie idzie po poprzednich zmianach okienka i bierze to, co dzień zapisał (kliknięcie tuż po zapisie dnia, który skończył się pytaniem albo nieznanym wynikiem – „Szablonu nie zmieniono – zapis kosztu dnia czeka na rozstrzygnięcie.”; następne kliknięcie zapisuje); dymek „Zapisano koszt na stałe w szablonie „X” od dziś · Cofnij” (albo „od DD.MM”) przywraca szablon sprzed kliknięcia. Przycisk jest wyłączony, gdy szablon ma już ten koszt; nie ma go przy blokach spoza szablonu, przy szablonie w archiwum i przy bloku, którego wersja już nie ma. Przyciski okienka zawijają się w jego szerokości (długie liczby i nazwy nie wychodzą poza ramkę). Pod liczbami i przyciskami bloku niezaczętego stoi osobny wiersz „Nie licz do energii” (D648; pole wyboru pokazuje, czy blok się teraz liczy – także z rutyny albo podkategorii): zmiana zapisuje własny przełącznik bloku w pliku dnia (blok serii pyta o zakres jak przy koszcie, raz na okienko), dymek „Blok nie liczy się do energii · Cofnij” („Blok liczy się do energii”) przywraca stan sprzed; blok zaczęty nie ma tego wiersza. Długość bloku szablonu (D649): w panelu bloku „Dziś” pod „Długość” przycisk „Zapisz długość na stałe w szablonie „<nazwa>””, gdy długość bloku w ten dzień zmienił dzień i różni się od szablonu (po zmianie pola, „Koniec”, krawędzi na osi, rutyny; nie po wariancie dnia); zapisuje długość, którą dzień ma w chwili zapisu (także wpisaną i zostawioną kliknięciem), dymek „Zapisano długość na stałe w szablonie „X” od dziś · Cofnij” – ta sama reguła co koszt: w tej samej wersji, od dnia bloku, dni wcześniejsze zostają z długością, jaką miały; w „Szablonach” notka „Długość bloku – do DD.MM: …”. Znak „zmieniony” (D656): kafelek, którego koszt różni się od tego, co daje mu jego źródło (to samo najbliższe źródło co „Zapisz na stałe”; szablon – koszt bloku szablonu tego dnia), albo blok szablonu, którego długość różni się od długości szablonu tego dnia (nie po wariancie dnia), ma przed liczbami kosztu znak „*” w kolorze lampki; po najechaniu podpowiedź mówi, co i od czego się różni („Zmieniony – koszt inny niż w podkategorii „Analiza” (3 · 1 · 1 · 0)”; gdy dzień ma koszt, jaki dostał z szablonu, a szablon zmieniono potem – „Zmieniony – koszt w szablonie „X” zmieniony po utworzeniu dnia (teraz …)”). Dzień przyszły, który ma to, co dał mu szablon, znaku nie ma (idzie za szablonem); blok, który dostał koszt z dniem (np. sesja z szablonu), też nie – dopóki koszt jest ten, z którym przyszedł. Znaku nie ma na kafelkach, których kosztu już nie zmienisz (skończone, zdjęte z planu, minione, dzień miniony), na wystąpieniu serii, buforze i bloku poza planem. W okienku kosztu bloku szablonu, którego blok ma w ten dzień własny koszt, przycisk „Przywróć z szablonu „<nazwa>” (3·1·1·0)” wpisuje ten koszt do dnia, z dymkiem „Przywrócono koszt z szablonu „X” · Cofnij”; dla podkategorii, wariantu, rutyny i szablonu bez kosztu drogą powrotu jest „Jak podkategoria / wariant / rutyna (…)”. W panelu bloku szablonu, którego długość różni się od szablonu tego dnia, przycisk „Przywróć długość z szablonu „<nazwa>” (1 h)” zapisuje długość szablonu jak pole „Długość”, z dymkiem „Przywrócono długość z szablonu „X” · Cofnij”.
- **Przelicz koszty ×N (D566, D567):** w Ustawieniach, w sekcji „Kategorie”, przycisk „Przelicz koszty ×N…” (także polecenie w Ctrl K) otwiera okno: mnożnik 0,5–3 co 0,25 (domyślnie ×2, zapis „×1,5”) albo „Własny…” – pole na liczbę większą od 0, z przecinkiem albo kropką („1,3”; zła wartość – komunikat, bez podglądu, „Przelicz” nieaktywne, T2431), pule G · E · B · C (domyślnie wszystkie), zakres – podkategorie, warianty z własnym kosztem, rutyny, własne koszty bloków (dni zaplanowane i serie), szablony (domyślnie wszystko) – i podgląd „przed → po” każdego kosztu, który się zmieni (cztery liczby; licznik; koszt bez zmiany pominięty, przycięty do ±100 oznaczony). Wartość: v × N, zaokrąglone do całości połówkami od zera (1,5 → 2, −1,5 → −2), potem przycięte do −100…100 (D568); zapisane wartości zmieniają się wprost – silnik nie zna mnożnika. Podkategorie i warianty – jeden wpis ustawień od daty z paska „od jutra / od dziś / od daty” („od dziś” – z migawką dnia); szablony i serie – wersja od tej daty (późniejsza wersja też, gdy jej blok ma nadal dawny koszt); bloki – pliki dni od tej daty („od dziś” – także dzisiejsze niezaczęte, których czas nie minął); dni minione, bloki zaczęte, zaparkowane i odwołane – bez zmian; rutyna ma jeden koszt bez dat – zmienia się od razu (okno to mówi; zaczęty dziś blok rutyny liczy nowy koszt od tej minuty, jak przy zmianie kosztu rutyny). „Przelicz” (nieaktywne, gdy nic się nie zmienia) – jeden zapis i linia „Przeliczono N kosztów ×2 · Cofnij” w sekcji; „Cofnij” przywraca tylko koszty, które nadal są takie jak po przeliczeniu (ustawienia – nowym wpisem od tej samej daty i chwili), o pozostałych mówi „Cofnięto · 2 koszty zmienione w międzyczasie – zostały”.
- **Zaznaczanie w „Kategoriach” (D608, D609, N13):** w drzewie Ustawień zaznaczasz podkategorie i warianty (widoczne – warianty podkategorii rozwiniętej „więcej”) jak sprawy i bloki: klik w wiersz (poza jego polami, listami, przełącznikami i przyciskami – te działają jak dotąd i nie zmieniają zaznaczenia) zaznacza tylko jego, Ctrl+klik dokłada albo zdejmuje, Shift+klik dokłada zakres w kolejności widocznej (podkategorie i warianty razem), Ctrl+A – wszystkie widoczne, Esc i klik obok – nic; kategorie (grupy) się nie zaznaczają. Przy dwóch i więcej nad drzewem stoi „Zaznaczone: 6” z przyciskiem „Zmień 6 ▾”; prawy przycisk albo Shift+F10 na wierszu otwiera to samo menu „Zmień 6 podkategorii” (na wierszu spoza zaznaczenia – tylko dla niego): „Koszt…”, „Miejsce ▸” (✓ / „—”), „Przenieś do kategorii ▸”, „Usuń”. Okno „Koszt…”: każda pula G · E · B · C z ✓ i wspólną wartością albo „—” (różne, pole puste); [−] [+] i wpisana liczba (−100…100, D568) ustawiają pulę wszystkim zaznaczonym, pule nieruszone zostają każdemu, jakie są (podkategoria – zapis od daty i „Cofnij” dotyczą tylko ruszonych pul; wariant zapisuje się od daty w całości, jak każda zmiana wariantu); „Zapisz” jest zawsze aktywne i bierze też liczbę wpisaną bez Enter; bez zmian (także pula ruszona i przywrócona do wspólnej wartości) – zamyka okno. Pozycja, która nie dotyczy części zaznaczenia, działa na resztę i mówi, ile pominięto (D72): „Przenieś do kategorii” – tylko podkategorie („pominięto 2: warianty zostają przy swojej podkategorii”; same warianty – pozycja wyłączona z tym powodem); „Usuń” – jak usunięcie jednej pozycji (archiwum; podkategoria dodana od daty, która jeszcze nie obowiązuje – znika całkiem), już w archiwum – pominięte; „Koszt…” i „Miejsce” – podkategorie i warianty (wariant „jak podkategoria” dostaje własny koszt albo miejsce). Koszt, miejsce i usunięcie wariantu działają od daty z paska „od jutra / od dziś / od daty” (jedna zmiana ustawień; „od dziś” – z migawką dnia), przeniesienie i usunięcie podkategorii – od razu. Jeden zapis, linia „Zmieniono 6 podkategorii · Cofnij” (15 min, w sekcji – tam, gdzie linia „Przelicz koszty ×N”); „od dziś”, gdy dzisiejszego dnia nie da się odczytać, zapisuje się tylko to, co działa od razu, a dymek mówi, że koszty, miejsca i warianty nie zostały zapisane; „Cofnij” przywraca tylko wartości nadal takie jak po zmianie (część z datą – nowym wpisem od tej samej daty i chwili), zmienione w międzyczasie zostają: „Cofnięto · 2 zostały, bo się zmieniły”. Przykład (test N13): Ctrl+klik sześciu podkategorii z ciałem 0, „Zmień 6” → „Koszt…” (ciało ✓ 0, głowa „—”) → ciało 2 → „Zapisz” – od jutra ciało 2, dziś 0; „Cofnij” – od jutra znowu 0.
- **„Uzupełnij ciało” (D623, N14, rekomendacja bez pytania):** nad drzewem „Kategorii” stoi linia „6 podkategorii ma ciało 0 · Uzupełnij · ×” (tam, gdzie „Zaznaczone: 6”; przy 0 pozycji jej nie ma). Liczą się Twoje podkategorie (nie zarchiwizowane) z ciałem 0 w ustawieniach daty paska „od jutra / od dziś / od daty” i Twoje warianty z własnym kosztem o ciele 0; wariant „jak podkategoria” idzie za podkategorią i się nie liczy; podkategorie i warianty startowe też nie – D523 dał każdej własne ciało (zero tam jest wartością), luką jest dopiero 0 w tym, co dodasz (zaczyna od 0). „×” chowa linię na zawsze: znacznik we wspólnych ustawieniach (`rd.json` `bodyFillHidden`, bez daty – na każdym komputerze), dymek „Cofnij” go zdejmuje; nowe luki jej nie przywracają. „Uzupełnij” otwiera okno z listą w kolejności drzewa: przy każdej pozycji głowa · emocje · bodźce (tylko odczyt) i pole ciała od 0 z [−] [+] (wpisywanie jak w „Koszt…”, −100…100, D568); „Zapisz” bierze też liczbę wpisaną bez Enter, zapisuje jednym wpisem od daty paska pozycje z ciałem ≠ 0 (pozostałe zostają) i pokazuje linię „Uzupełniono ciało: 3 podkategorie · Cofnij” w sekcji; liczba spoza zakresu – odmowa, okno zostaje; Esc i „Anuluj” – nic. Zapis tylko uzupełnia: pozycja, która w czasie otwartego okna dostała ciało (inny komputer) albo przestała mieć własny koszt, zostaje jak jest i linia mówi, ile pominięto („pominięto 1: ciało już ustawione”). „×” przeżywa przywrócenie starszego `rd.json` z kopii. Po uzupełnieniu linia znika. Przykład (test N14): trzy podkategorie „Alfa”, „Beta”, „Gamma” z ciałem 0 → „3 podkategorie mają ciało 0” → „Uzupełnij” → 1, 2, 3 → „Zapisz” – od jutra ciało 1, 2, 3, linia znika; „Cofnij” – znowu 0 i linia wraca.

- **Ustawienia: jedna strona ze spisem (UX14, D565 P22, T2300–T2309):** po lewej spis i pole „Szukaj w ustawieniach”, po prawej sekcje. Sześć grup w stałej kolejności: Dzień i energia (Moduły, Typy dni, Sen, Granica i przejścia, Plan dnia, Energia, Trafność planu, Pytania w ciągu dnia, Przypomnienia, Przerwy / woda / samotność, Kalibracja) · Kategorie i kalendarze (Kategorie, Kalendarze, Plan wykładów) · Sprawy i szablony (Sprawy) · Pasek i powiadomienia (Pasek pulpitu, Powiadomienia i dźwięk, Ten komputer) · Dane i kopie (Dane, Komputery) · O aplikacji (Aktualizacje, Informacje; lista skrótów jest pod F1 i „Skróty” w menu, UX15); każda sekcja jest jednym kliknięciem w spisie (przewija jej początek), nagłówek grupy też. Bez otwartego folderu danych spis i strona mają tylko sekcje, które istnieją bez niego (pasek, powiadomienia, ten komputer, dane z folderem do wybrania, aktualizacje, informacje). **Od kiedy działa zmiana:** jeden pasek „od jutra / od dziś / od daty” stoi nad ciągiem sekcji z datą (od „Typów dni” do „Kategorii”; kategorie: koszty i właściwości od daty, nazwy, kolory i archiwum od razu – mówi to opis sekcji), nie nad resztą; sekcje bez daty (Moduły, Plan dnia, Przerwy, Sprawy, Kalendarze, Pasek, Powiadomienia, Ten komputer) mają znacznik „od razu”. Pod paskiem lista „Zaplanowane zmiany”: każda zmiana z datą po dzisiejszej jako „od <data>” z polami i wartościami, które zmienia, i z przyciskiem „Wycofaj”: zmiana znika z ustawień jednym zapisem, więc od jej daty obowiązuje to, co przed nią (późniejsze zmiany zostają); dymek „Wycofano zaplanowaną zmianę od <data>.” z „Cofnij” (10 s). Zmiany, której data nadeszła (także „od dziś”), nie da się wycofać – dni z nią policzone zostają; nie wycofuje się też zmiany, której wartość trzyma późniejsza zmiana tej samej listy na miejscu, które ona zmieniła (pozycja typów dni tygodnia, wariant podkategorii albo jego pole – dymek każe wycofać najpierw tamtą); zmiana, która dodaje podkategorię, nie ma „Wycofaj” – wiersz odsyła do „Kategorii”, gdzie „Usuń” takiej podkategorii usuwa jednym zapisem ją, zmianę dodającą i jej części w późniejszych zmianach (dymek z „Cofnij”); zmiana sesji przeniesionych do szablonów nie ma „Wycofaj” (sesje zmienia się w „Szablonach”). Zmiana wycofana w tym czasie na innym komputerze to nic, zmieniona – pytanie, jak przy każdej zmianie ustawień. **Jedno miejsce na rzecz:** „Wersja” jest jedna (w „Informacjach”, z rodzajem instalacji), folder danych i dodatkowe miejsce kopii – w „Dane” razem z listą kopii i eksportem CSV; folder konfiguracji i logów komputera to „Folder programu”; „Tolerancja trafności” ma własną sekcję „Trafność planu”. **Pasek:** pola tylko paska (powrót z oknem głównym, miejsce, pulsowanie) stoją zawsze na swoich miejscach, przy wyłączonym pasku są wyłączone razem z jednym wyjaśnieniem (nigdy chowane po jednym); „Zawsze na wierzchu” i tryby sesji i zajęć działają bez względu na pasek. **Szukanie:** pole „Szukaj w ustawieniach” i Ctrl K znają sekcje i pola po etykietach (jeden spis, `settingsIndex`); wynik przewija do pola (na środek) i obwodzi je na 2 s (bez animacji, widać także przy wyłączonych animacjach); Enter w polu otwiera pierwszy wynik, Esc czyści pole.
- **Pojęcia i pierwsze kroki (UX15, D565 P23, T2360–T2369):** żadne pole Ustawień nie jest bez opisu (każde pole ze spisu pól – to samo, które znajduje Ctrl K – ma zdanie, co robi; nazwa nie jest opisem). Okno „Jak to działa” tłumaczy pojęcia definicjami ze specyfikacji, krótko: pule G · E · B · C, rezerwa, granica, bufor propozycji granicy, wyjątek granicy, maksimum granicy, minimum regeneracji, pula projektów, twardy koniec projektów, koszt bloku w tle, próg bezczynności, nuty, dzień ochronny i dzień „bez danych”; otwiera je pozycja „Jak to działa” i każde pojęcie w Ctrl K (Enter – okno na tym pojęciu), „?” przy polu Ustawień z pojęciem (rezerwa, bufor i wyjątek granicy, maksimum, minimum regeneracji, limit projektów, koszt w tle, próg bezczynności, moduły Energia i Gra) oraz „?” w nocie „Pokoju”, który mówi też, za co są nuty, co to dzień ochronny i „bez danych” (każdy dzień ostatnich dni ma podpowiedź statusu). **Skróty:** lista skrótów (pełna: także F1, Enter, Esc, Del, Ctrl+przeciągnięcie, Shift+× paska, Alt+↑ ↓ kroków) jest oknem pod klawiszem F1 (jeszcze raz F1 albo Esc zamyka) i pozycją „Skróty” u dołu menu bocznego, pod „Szukaj”; nie ma jej już na dole Ustawień. F1 działa jak Ctrl K: z otwartym oknem strony albo z kreatorem na wierzchu – nic. Oba okna otwierają się tylko Twoim klawiszem lub kliknięciem. **Kreator:** od kroku po folderze obok „Dalej” stoi „Zakończ z domyślnymi” (zapisuje to, co już ustawiono, reszta zostaje domyślna – kreator kończy się w dwóch ekranach); podsumowanie ma przy każdej pozycji link „Zmień” do jej kroku; maksimum granicy opisane bez błędnego koła („najpóźniejsza godzina, jaką może mieć koniec pracy dnia”); zajęcia stacjonarne, przypięcie folderu w OneDrive i położenie paska pod oknami mają w kreatorze te same słowa co w Ustawieniach. **Pierwszy dzień:** po kreatorze pierwszego komputera nad oknem stoi lista „Pierwszy dzień” z czterema drogami (plan poranny w „Dziś”, pasek i ikona, „Jak to działa”, skróty) do „Zamknij”; kolejny komputer jej nie dostaje.
- **Wyszukiwarka Ctrl K (SNT6, D387, T650–T653):** tylko w oknie głównym (pasek pulpitu bez zmian, bez skrótu globalnego), klawisz fizyczny K z Ctrl, bez Alt, Shift i Meta, albo pozycja „Szukaj · Ctrl+K” u dołu menu bocznego (D469; nie jest ekranem – bez cyfry, nigdy „bieżąca”, te same zabezpieczenia co skrót); w edytowanym polu najpierw zatwierdza edycję, przy otwartym oknie dialogowym i nad kreatorem nic nie robi (jak Ctrl 1…9). Okno nad bieżącym ekranem: fokus w polu, strzałki góra/dół (zawijają), Enter albo kliknięcie otwiera wynik, Esc albo kliknięcie obok zamyka (jeden porządek Esc). Szuka w nazwach i notatkach bloków wszystkich dni z plikiem (cały plan dnia tak, jak widzi go „Dziś”: także bloki szablonu, których plik dnia nie zmienił; minionych i zaplanowanych – proces główny czyta pliki dni przy otwarciu okna; to, czego nie da się w tej chwili odczytać, daje uwagę „część dni jest nieczytelna”, nigdy „brak wyniku”), w szablonach (nazwa, bloki wersji obowiązującej od jutra), prośbach (osoba, notatka, także zrealizowane), rutynach (nazwa, kroki), kategoriach, ekranach, sekcjach i polach ustawień (po etykietach, np. „rezerwa” → „Rezerwa energii”) i poleceniach („Nowy blok”, „Nowa prośba”, „Nowe zadanie” – jak Ctrl N w „Sprawach”, „Jutro”, „Wczoraj”, „Rytuał” – tylko nawigacja). Dopasowanie bez ogonków (także „ł”) i wielkości liter; każde wpisane słowo musi być początkiem jakiegoś słowa rekordu (tytuł, notatka albo słowa dodatkowe), bez tolerancji literówek. Grupy w stałej kolejności (polecenia, ekrany i ustawienia, kategorie, bloki, szablony, prośby, rutyny) po 5 wyników i „Pokaż jeszcze N”; bloki: dziś, potem przyszłe od najbliższych, potem minione od najnowszych; przy bloku data i fragment notatki z podświetloną frazą. Puste pole: do 5 ostatnio wybranych wyników (pamięć tego komputera w `localStorage` okna; rekord, którego już nie ma, jest pomijany) i polecenia. Enter otwiera i zaznacza: blok – „Dziś” na jego dniu z otwartym panelem bloku (jak kliknięcie bloku, także na dniu minionym), szablon i jego blok – szablon (blok otwarty, gdy należy do wersji pokazanej), prośba – lista bez filtrów, które ją ukrywają, z jej wierszem zaznaczonym i polem notatki aktywnym, rutyna – rutyna do edycji, kategoria – jej wiersz otwarty w Ustawieniach, sekcja – przewinięta na górę, pole ustawień – przewinięte na środek okna i na chwilę obwiedzione, pojęcie (grupa „Pojęcia”, UX15) – okno „Jak to działa” na nim. Polecenia „Jak to działa” i „Skróty klawiszowe” (F1) otwierają te okna.
- **Historia i konflikty:** widok pokazuje nazwy pól i wartości tak jak w interfejsie, nigdy klucze, identyfikatory, UTC ani milisekundy.
- **Słowniki:** osoby, podkategorie (w kategoriach drzewa), typy dni i sposoby regeneracji (warianty „Regeneracji”) wybiera się z listy z „+ dodaj”, a nie wpisuje tekstem. Usunięcie to archiwizacja.
- **Słowa z objaśnieniem i puste stany (UX-WSP-3, UX-PC-3/8/9, UX-TEL-16–18, D997–D1003, 1.60.0):** „G · E · B · C”, „przyjęte”, granica i liczby kosztu mają objaśnienie w miejscu z hasła słownika (`Term`: `title` na komputerze, dotknięcie na telefonie); lista F1 ma część „Mysz”, F2 i Ctrl+C / Ctrl+V; licznik próśb w „Sprawach” mówi „Prośby – dziś: …”; pod czterema przyciskami „Niezamknięte dni” jest zdanie o skutku; puste stany telefonu wskazują „+” i „Dotknij kolumny godzin”; „Więcej” ma „Jak to działa”; prośba bez osoby to „bez osoby”, bez przedrostka „osoba: ?:” (`slowa-objasnienia.md`).

## Jakość i protokół pracy

W FI zakres ze specyfikacji był gotowy po 2 dniach, a poprawki po przeglądzie zajęły około 2,4 raza więcej czasu niż budowa. Dlatego stabilizacja jest osobnym etapem przed 1.0, a nie po wydaniu.

**Protokół**

- Przed każdym etapem komunikat „Przed etapem N”: co trzeba wiedzieć, pytania z propozycją, co przygotować, model i poziom thinking.
- Po etapie lista „do sprawdzenia” na Windows, pauza i Twoje „dalej”. Do gałęzi main pisze naraz tylko jedna sesja, a po scaleniu sprawdzam, że zadanie Windows w CI opublikowało wydanie. Pytania do Ciebie zawsze w formie klikalnej.
- Każde zachowanie widoczne dla Ciebie zmienia się tylko po pytaniu, nigdy zgodą hurtem.

**Dokumenty w repozytorium**

- Krótki CLAUDE.md jako indeks, bez mapy kodu (w ICTTJ urósł do około 157 KB, w FI do 123 KB).
- docs/specyfikacja.md z aktualnymi regułami (bez osobistych treści z wywiadu, D279; pełna wersja zostaje w dokumencie specyfikacji poza repozytorium), docs/decyzje.md z numerami D (Twoje) i docs/decyzje-techniczne.md z numerami T (techniczne, D308; T1–T399 w docs/decyzje-techniczne-T1-T399.md, T535; T400–T499 w docs/decyzje-techniczne-T400-T499.md, T840), w których nowa decyzja wskazuje, którą zastępuje, oraz docs/plan.md i docs/postep.md.
- CHANGELOG to opis zmian dla Ciebie, pokazywany w aplikacji jako „Co nowego”. Lista „do sprawdzenia” jest w docs/odbior.md (D307). Także postep.md i decyzje.md mają limit rozmiaru, a decyzje zastąpione trafiają do archiwum.

**Testy**

- Każdy przykład z tej specyfikacji jest testem, w szczególności przykłady z Modelu dnia i Modelu energii.
- Testy zmiany czasu (marzec, październik, tygodnie przesunięcia sesji NY), północy i godziny 04:00. Podmienialny zegar i czekanie na warunek zamiast stałych opóźnień; funkcje pomocnicze E2E z FI i zmienne RD\_\* dla każdego opóźnienia, zegara i bezczynności.
- Testy kalendarza świąt w horyzoncie 3 lat, m.in.: NYSE otwarta 31.12.2027 mimo soboty 1.01.2028, Juneteenth 2027 w sobotę (NYSE zamknięta 18.06.2027), święta brytyjskie 27–28.12.2027, 24.12.2027 (NYSE zamknięta, Wigilia), Wielki Piątek w CME i NYSE.
- E2E na Windows od E0, także przy minimalnym oknie 1024×700 ze skalą interfejsu 150% i na obszarze roboczym 1280×672 (laptop 14" przy skali Windows 150%), ustawianym zmienną RD\_\*, bo ekran maszyny CI ma 1024 px szerokości (ICTTJ), oraz przejście przez każde ustawienie z poprawnymi i błędnymi wartościami.
- Samotest prawdziwego pomocnika w CI na Windows (mutex, przerwanie przez obiekt zadania, DisplayVersion po prawdziwej
  instalacji i odczyt wpisu w rejestrze użytkownika, ścieżki z polskimi literami, stan powiadomień, atrybuty plików,
  odczyt nowoczesnego trybu wstrzymania z testem układu struktury SYSTEM\_POWER\_CAPABILITIES, bo maszyny CI zgłaszają
  go jako wyłączony) i co najmniej jeden test E2E na Windows z prawdziwym pomocnikiem. Symulacja przerwanej instalacji w
  CI uruchamia aplikację razem ze strażnikiem. Ścieżki CI obejmują też plik aplikacji zablokowany w czasie instalacji
  (naprawa według manifestu), ręczną deinstalację przy wpisie strażnika, „Uruchom mimo to” w czasie kopiowania plików,
  brak programu strażnika (aplikacja startuje z banerem), zawieszonego strażnika (zamknięty, instalacja naprawiona),
  wersję X+1 zainstalowaną ręcznie przy zadaniu X (bez cofania wersji), zamknięcie przez ręcznie uruchomiony instalator
  i awarie renderera i GPU (nie są awarią) oraz awarię procesu głównego (jest awarią), a także otwarcie aplikacji w
  czasie instalacji prowadzonej przez pomocnika i adnotację process\_type na prawdziwym zrzucie.
- Każda poprawka ma test, który na starym kodzie nie przechodzi. Test skali na zestawie 3 lat danych w E1, E7 i E8.
- Przy każdym etapie lista ręcznych sprawdzeń na Windows: ikona i panel, pasek pulpitu, okna pełnoekranowe, kilka monitorów, zasobnik, autostart, powiadomienia, dźwięki, uśpienie i wybudzenie, dwa komputery.

**Przed wydaniem 1.0**

- Wieloaspektowy przegląd (błędy, niespójności, wydajność), przegląd przypadków brzegowych każdego modułu, odbiór względem specyfikacji i test przywracania kopii.
- Bramka każdego wydania: nowa wersja uruchomiona na profilu i folderze poprzedniej, potem powrót do poprzedniej bez utraty danych, zmiana ustawienia w poprzedniej i znów nowa wersja, która ma wszystkie swoje ustawienia i wpisy.

## Plan budowy

Wersja 1.0 to etapy E0–E8, z czego E8 to stabilizacja i odbiór. Po okresie kalibracji jest przegląd K, a etap 2 obejmuje E9–E12. Czas mierzę na każdym etapie zamiast podawać szacunki, bo w ICTTJ i FI plany były kilkukrotnie zawyżone.

| Etap | Zakres | Model i thinking | Gotowe, gdy |
| --- | --- | --- | --- |
| E0 | Repozytorium i dokumenty, szkielet z modułami z FI, motyw lo-fi, nawigacja, wspólne komponenty konwencji interfejsu, zasobnik, autostart, jedna kopia aplikacji, log błędów, instalator, aktualizacje, CI na Windows; próba ikony, panelu i paska pulpitu przy TradingView w przeglądarce (okno zmaksymalizowane) i platformie brokera: nic nie wychodzi nad ich okna (D229), kolor, kropka i podpowiedź ikony, panel przy ikonie, także pod strzałką ukrytych ikon i przy kursorze, zamykanie panelu po kliknięciu gdzie indziej, pasek pulpitu pod oknami bez aktywacji po kliknięciu, ponowne pokazanie paska pulpitu pod oknami (start, po „Odcinam się”, po zjeździe, po awarii) i kolejność okien, panel ikony po kliknięciu powiadomienia, gdy Windows nie odda mu fokusu, kliknięcia i kółko myszy, brak w Alt+Tab, wiele monitorów i zmiana skalowania, pokazanie pulpitu, blokada i uśpienie, restart Eksploratora (ikona wraca), pulpity wirtualne, zamknięcie pokrywy laptopa, powiadomienia Windows (aktywacja regulatedday:// po restarcie aplikacji, wstrzymanie przy „Nie przeszkadzać” i nad pełnym ekranem, lista priorytetowa), zwarty pasek trybów ciszy w panelu przy skali 90–150% (mieści się w szerokości z rozdziału Timer: 480 DIP × skala, najwyżej obszar roboczy minus 16 DIP), także z najdłuższymi tekstami kosztu, długościami i krokami „Przedłuż” i „Pracowałem do …”, rozwijanie panelu wariantów, wykrywanie pełnego ekranu przez pomocnika (także stan powiadomień przy Ustawieniach, Zdjęciach i wideo ze Sklepu), nagrywanie wykładu przy wygaszonym ekranie (D184) | Opus 5.5 · xhigh | instalator z Releases sam się aktualizuje w automatycznym teście CI (wersja N → N+1, dane nietknięte, cztery ścieżki: z oknem, ukryta, przy starcie Windows, przerwana; potwierdzenie plikiem „uruchomiono wersję X”), E2E na Windows przechodzi, próba ikony, panelu i paska pulpitu i przerwana instalacja z wylogowaniem i ponownym zalogowaniem odhaczone na Twoim komputerze |
| E1 | Dane i silnik czasu: warstwa plików, log zdarzeń z dwoma zegarami, historia rekordów, kopie zapasowe, obecność, komputer prowadzący, szkielet terminów w procesie głównym, lokalny znak życia, tworzenie dnia, dzień logiczny, sesje w strefach, kalendarz świąt, typy dni, szablony, plan wykładów, klasy bloków, budżet, granica, przedłużenie, przekroczenie, regeneracja, pula, twardy koniec; generator danych z 3 lat; symulator synchronizacji (dwa foldery, losowe opóźnienia plików, zmiana kolejności, ucięta końcówka logu, kopie konfliktowe, własny log podmieniony przez OneDrive, zmiana nazwy widziana jako usunięcie i utworzenie, przejściowe błędy odczytu listy plików, czasy modyfikacji z zegara drugiego komputera, 90 min wstrzymanej synchronizacji jednego komputera) | Opus 5.5 · xhigh | przykład z Modelu dnia, testy zmiany czasu, test punktu stałego (minuty i prośby klasyfikowane raz), test skali i test dwóch komputerów z opóźnioną synchronizacją przechodzą |
| E2 | Model energii: pule, pytania o objawy, sygnały, koszty, tło, przełączenia, koszt kontaktu, prognoza, rezerwa | Opus 5.5 · xhigh | przykład z Modelu energii przechodzi jako test |
| E3 | Kreator pierwszego i kolejnego komputera, ekran ustawień z modułami, plan poranny, prośby i kolejka, rutyny w dwóch wersjach, druga zmiana i analiza tygodniowa w szablonach (usunięte w 1.20.0, D467), propozycja wymiany z licznikiem przeniesień, wyjątek granicy, późne wstanie, zmiana typu dnia, kopiowanie dnia i szablonu, ekran historii z przywracaniem; pierwsza wersja 0.x na Twoich danych | Opus 5.5 · high | dzień planuje się od zera w kreatorze, drugi komputer dołącza bez zmian w danych, każde ustawienie przechodzi test poprawnych i błędnych wartości |
| E4a | Timer i terminy w procesie głównym: dokładne terminy z zapasowym sprawdzaniem, uśpienie i zmiana zegara, zdarzenie zmiany dnia o 04:00, bezczynność i użycie komputera, blokada uśpienia, przejęcie prowadzenia, działania automatyczne z Cofnij, powiadomienia z identyfikatorem aplikacji; wersja w obecności i nocna instalacja na kolejnych komputerach (D162), wykrywanie OneDrive i przypięcia folderu | Opus 5.5 · xhigh | testy terminów, uśpienia, przesiadki między komputerami i bezczynności przechodzą, a w symulatorze dwóch komputerów: czekanie 24 h, awaria wstrzymująca kolejne komputery, wersja z awarią nienajnowsza, instalacja bez czekania przy nieznanych zdarzeniach i zamknięcie z szybkim uruchamianiem, które nie jest awarią; ręcznie sprawdzone na laptopie z nowoczesnym trybem wstrzymania i z blokadą ekranu z zasad Windows, a także zamknięcie z szybkim uruchamianiem, wylogowanie, zamknięcie w Menedżerze zadań i ręcznie uruchomiony instalator |
| E4b | Pasek, ikona i powiadomienia według próby z E0, tryby ciszy (sesja, zajęcia, „mniej pytań”), cisza nocna, „Odcinam się”, woda, propozycje przerwy i samotności, jasność, dźwięki | Opus 5.5 · xhigh | lista ręcznych sprawdzeń Windows odhaczona, w tym ikona, panel i powiadomienia przy TradingView i platformie brokera |
| E5 | Prośby w widgecie (zrobione teraz, pilne, po fakcie), przerwania, liczniki, znacznik i panel wariantów zmiany planu | Opus 5.5 · xhigh | warianty dla prośby, przeciągniętego bloku i rezerwy energii przechodzą testy |
| E6 | Wieczór i rytuały: projekty z limitem i twardym końcem, rytuał zamknięcia, rytuał za niezamknięte dni, stany dnia i zamrażanie (bez oceny gry do E7), eksport CSV, ekran przywracania kopii | Opus 5.5 · high | pełny dzień przechodzi od szkicu do zamrożenia, kopia przywraca się do nowego folderu |
| E7 | Gra: nuty, statusy dni, passa, pokój, kasety, „Strona B tygodnia” z pomiarem „czy to pomaga”, świętowanie, wersja reguł, ekran przeglądu kalibracji. Przed etapem akceptujesz listę elementów pokoju | Opus 5.5 · xhigh | regulamin z rozdziału Grywalizacja jest pokryty testami, test skali przechodzi z grą |
| E8 | Stabilizacja: przegląd wieloaspektowy, przypadki brzegowe, odbiór względem specyfikacji, test kopii, test skali, bramka wydania | Opus 5.5 · xhigh | wydanie 1.0 |
| K | Przegląd kalibracji: długości, koszty, tolerancja, minimum, punktacja | Opus 5.5 · high | nowe wartości obowiązują od daty przeglądu |
| E9–E12 | Etap 2: ciągłe uczenie się kosztów i czasu, tydzień i cele, import PDF zjazdów, statystyki | Opus 5.5 · high | według osobnego planu po 1.0 |

- Każdy etap kończy się pauzą i Twoją akceptacją, jak w ICTTJ i FI.
- Na E0 plan przewiduje co najmniej 15 rund CI na Windows dla ścieżek aktualizacji (około dwóch na każdą część
  działającą tylko na Windows: protokół strażnika i guard.lock, przekazanie, manifest, stany zadania, skrypty
  instalatora, obiekt zadania, ulotny klucz, rozpoznawanie zrzutów): w ICTTJ jedna ścieżka zajęła cztery rundy i
  poprawkę po wydaniu, a tu są cztery ścieżki, strażnik, pomocnik i własny skrypt instalatora NSIS, który da się
  skompilować tylko w CI na Windows. E0 buduje od razu docelowe formaty i kod rozpoznawania awarii oraz pliku planu dla
  strażnika; E1 i E4a tylko dostarczają do nich dane (znacznik życia, obecność, bloki sesji, zasady D162), a E4a ma
  jeszcze około 4 rund CI na Windows.
- Plan liczy też czas Twoich ręcznych sprawdzeń i ponowień zadania Windows w CI (w FI wersje 1.6.5 i 1.6.6 scalono bez wydania). Testy Playwrighta na Windows mają jedno automatyczne ponowienie i dziennik niestabilnych testów w każdym zadaniu.
- E8 to kilka osobnych PR-ów poprawek, każdy z własnym wydaniem 0.x, bo w FI poprawki po przeglądzie zajęły około 2,4 raza więcej czasu niż budowa i szły w kilkunastu grupach; rytm przeglądów się nie zmienia.
- Testy, które pilnują reguł z tej specyfikacji: kontrast każdej pary tekst i tło przy każdym kroku jasności, kolejność zdarzeń przy różnicy zegarów do 5 min, zamrożenie dopiero po dotarciu logów każdego komputera, brak podwójnych pytań i alarmów przy przesiadce.

**Wersje 0.x na prawdziwych danych**

- Od E3 kolejne wydania 0.x działają na Twoim prawdziwym folderze. Każda zmiana formatu w 0.x ma migrację, test na kopii Twojego folderu i kopię zapasową przed aktualizacją; aktualizacja nigdy nie kasuje danych.
- Dni sprzed wydania z rytuałem (E6) zamykają się same „jak zapisano”, więc pierwszy poranek z rytuałem nie pokazuje tygodni niezamkniętych dni.
- Dni sprzed wydania z grą (E7) są poza grą: nie mają statusu, nie liczą się do passy ani do limitu dni bez danych, a zamrożone wcześniej dni zostają bez oceny.
- Okres kalibracji liczy się od pierwszego zamkniętego rytuału (E6). Przegląd K odbywa się po jego końcu, najwcześniej z wydaniem E7, więc może wypaść jeszcze przed 1.0.

## Poza zakresem i rejestr decyzji

**Nigdy:** asystent AI w aplikacji.

**Nie w 1.0** (każda rzecz wraca tylko jako osobna decyzja): integracje z Google Calendar, Notion i ICTTJ; telefon (architektura jest na niego gotowa); jasny motyw; kanał beta; sieć poza aktualizacjami; globalny skrót klawiszowy, bo prośby dodaje się przyciskiem w pasku albo w panelu ikony.

**Odrzucone w wywiadzie:** samoocena energii w skali 1–5, stałe okno próśb, reguły nauki w aplikacji, przyciemnianie ekranu przy twardym końcu.

**Twoje decyzje (D)**, zatwierdzone 21–25.10.2026, D33–D282 w rundach audytu, wywiadu i przeglądów wersji 5–28

| Nr | Decyzja |
| --- | --- |
| D1 | Nazwa Regulated Day; Windows, interfejs po polsku, bez integracji |
| D2 | Motyw Pokój lo-fi, tylko ciemny; ciepły, wspierający ton; pełna grywalizacja; obsługa 10–15 min dziennie (metafory według D78) |
| D3 | Wymiana zamiast dokładania (jako propozycja według D84) |
| D4 | Przedłużenie: jedno potwierdzenie, minuty z puli projektów |
| D5 | Przekroczenie (pusta pula albo po maksimum): podwójne potwierdzenie; minuty najpierw z puli, przy pustej puli przesuwają porę snu (porę snu przesuwają tylko minuty potwierdzone z góry według D253) |
| D6 | Minimum regeneracji 90 min, zmieniane w ustawieniach; chroni je twardy koniec projektów (zob. D52) |
| D7 | Bazowa pora snu dla typu dnia; efektywna przesuwa się przy przekroczeniu (uzupełnione przez D70) |
| D8 | Regeneracja = bloki regeneracji + wolny wieczór bez aktywności na komputerach albo potwierdzony w rytuale (zastąpione przez D142) |
| D9 | Projekty są czasem wolnym z nadwyżki, z timerem, ostrzeżeniami i twardym końcem |
| D10 | Sesje przeliczane automatycznie przy zmianie czasu; bloki zakotwiczone idą za sesją |
| D11 | Otwarta pozycja na koniec sesji: koszty jak przy zwykłym przedłużeniu i przekroczeniu, bez wyjątków; tylko potwierdzenie bez podawania minut (zapomniane potwierdzenie według D106; druga zmiana według D100; zastąpione przez D187: pozycja nie jest pracą) |
| D12 | Typy dni: zwykły, weekend, zjazd stacjonarny, zjazd zdalny, regeneracyjny; budżet i maksimum ustawiane dla każdego; szósty typ „wolne” według D110 |
| D13 | Prośby: wybór rano, pilne jako przerwanie z wariantami, osoba z licznikiem, dodawanie przyciskiem w widgecie (warianty według D79) |
| D14 | Bezczynność: pytanie po powrocie (bez pytania do 30 min według D117) |
| D15 | Zjazd stacjonarny: dzień bez timerów (plan jako zapis według D111) |
| D16 | Energia w 1.0: trzy pule, koszt na godzinę (regeneracja ujemny), poranny check-in (forma według D73) |
| D17 | Prognoza poniżej rezerwy tylko ostrzega; realna rezerwa uruchamia regenerację i warianty (aplikacja tylko proponuje, D72) |
| D18 | Bloki w tle bez limitu, kategorie ustawialne, koszt energii także w tle |
| D19 | Bufor 5 min przy zmianie kategorii |
| D20 | Posiłki to elastyczne bloki |
| D21 | Ostrzeżenia 15 · 5 · 0 min, widget z odliczaniem, tryb minimalny w sesji (dźwięk według D77) |
| D22 | Zmiana planu przez 2–3 warianty |
| D23 | Rytuał zamknięcia; bez rytuału krótki rytuał rano; korekta przez 24 h |
| D24 | Niezrobione widoczne wyraźnie, bez kar |
| D25 | Pięć nagród; granica tylko bez żadnego przedłużenia; trafność 15% w obie strony; łagodna passa; duże świętowanie przy dużych osiągnięciach; kalibracja po 14 dniach (statusy według D108, przegląd kalibracji według D119) |
| D26 | Horyzont tydzień + cele miesięczne w etapie 2; terminy zjazdów z PDF w etapie 2 |
| D27 | Kilka komputerów; start z Windows i zasobnik |
| D28 | Publiczne repozytorium Clatir/RegulatedDay, aktualizacje bez tokena (bez osobistych treści specyfikacji według D279) |
| D29 | Telefon później, architektura gotowa od początku |
| D30 | W 1.0: historia i Cofnij, kopiowanie dnia i szablonu, eksport CSV, log błędów |
| D31 | Protokół: etap, pauza, akceptacja; pełna stabilizacja przed 1.0 |
| D32 | Bez asystenta AI, nigdy |
| D33 | Trzy klasy bloków: praca, życie i opieka, wolne |
| D34 | Dwa kroki: „Koniec pracy” w widgecie i rytuał kiedykolwiek przed snem albo rano |
| D35 | Prośba wieczorna bez potwierdzeń i bez wpływu na nagrodę |
| D36 | Twardy koniec projektów (forma według D85); wieczór jako regeneracja tylko bez aktywności albo po potwierdzeniu (wieczór według D142) |
| D37 | Energia łagodniej: 3·k, lepsza regeneracja poznawcza, leżenie i drzemka, komunikat raz na pulę, w kalibracji tylko informacja |
| D38 | Koszt bloku w tle domyślnie 50%, suma do 5 na pulę (sesja w tle bez kosztu według D202) |
| D39 | Studia: nauka z NotebookLM, wykład nagrywany i słuchany jednym uchem, oglądanie okazjonalnie |
| D40 | Trafność w obie strony |
| D41 | Dzień bez danych neutralny, najwyżej 2 w tygodniu (kolejność statusów według D108) |
| D42 | Projekty: bloki do 90 min z przerwą, dzienny limit na typ dnia |
| D43 | Dzień regeneracyjny w trakcie chroni passę tylko przed granicą i bez przedłużeń (zastąpione przez D108: dzień regeneracyjny jest dotrzymany) |
| D44 | Późne wstanie: granica zostaje; godzina pobudki dla typu dnia (pobudka dnia według D137, rutyna według D154; najpierw pytanie według D199) |
| D45 | Każda sesja ma własną strefę, domyślnie czas NY (killzones ICT) |
| D46 | Wyjątek granicy w planie porannym (wielkość według D59; od trzeciego w miesiącu tylko ostrzeżenie według D72) |
| D47 | Wbudowany kalendarz świąt USA, Wielkiej Brytanii i Polski z sugestiami |
| D48 | Dzień po zjeździe stacjonarnym: propozycja lżejszego dnia |
| D49 | Neutralna kaseta tygodnia i „Strona B tygodnia” w poniedziałek |
| D50 | Pora snu przesuwa się najwyżej o 2 h na noc |
| D51 | Check-in w ciągu dnia względny: gorzej, tak samo, lepiej (uzupełnione przez D63 i D74) |
| D52 | Projekty po twardym końcu zjadają minimum regeneracji: nagroda za regenerację przepada, pora snu bez zmian (przycisk „+15 min” zastąpiony przez D85) |
| D53 | Blok pracy po „Koniec pracy” otwiera pracę ponownie z normalnymi potwierdzeniami; nagroda za granicę rozstrzyga się od nowa, liczą się tylko minuty pracy po granicy |
| D54 | Niepotwierdzona nadgodzina po maksimum: bez przyciemnienia, tylko zapis (częstotliwość pytania według D96) |
| D55 | Przedłużenie zawsze zmniejsza pulę projektów: pula to mniejsza z wartości limit − minuty przedłużenia − projekty dnia oraz dostępny czas |
| D56 | Granica stała; po każdej prośbie (każdy tryb, także dopisanej po fakcie) z prognozą końca pracy po granicy raz pojawia się znacznik wariantów (D79) |
| D57 | Prośba po twardym końcu projektów jest usprawiedliwiona: zmniejsza wymagane minimum regeneracji, pora snu bez zmian (zawężone przez D135) |
| D58 | Dzień regeneracyjny i zjazd stacjonarny domyślnie bez sesji; warstwa sesji tak / nie / pytaj dla typu i dnia tygodnia; zostawiona albo dodana sesja przesuwa maksimum do swojego końca bez wyjątku i bez utraty neutralności; zjazd stacjonarny bez dźwięków (neutralność zastąpiona przez D108) |
| D59 | Wyjątek granicy do +3 h (zastępuje +2 h z D46) |
| D60 | Tydzień przesunięcia sesji: pobudka i pora snu tymczasowo o 1 h wcześniej, powrót automatyczny, zapowiedź tydzień wcześniej (zastąpione przez D102) |
| D61 | Koszt sesji 2 / 2 / 2; nagroda za rezerwę wymaga pierwszego check-inu przed pierwszym blokiem pracy |
| D62 | Nagroda „Reakcja na rezerwę”: żadna pula nie zeszła do rezerwy albo regeneracja z propozycji zaczęła się w ciągu 60 min (zastąpione przez D104) |
| D63 | Check-in w ciągu dnia: wybór głowa / emocje / bodźce, dwa kliknięcia bez okna |
| D64 | Stały koszt kontaktu: 2 psychiczne za prośbę, plus zwykłe przełączenie przy powrocie (tylko do pracy albo projektu według D205) |
| D65 | Trafność: skończony albo niedokończony przy „Dalej” albo w rytuale; nuta tylko za skończone bloki od 20 min, najwyżej 3 dziennie; reszta jako powiązana kontynuacja, kalibracja sumuje realny czas |
| D66 | Nagroda za wymianę najwyżej raz dziennie |
| D67 | Opcja kategorii „Nie usypiaj komputera”, domyślnie dla nagrywania wykładu i sesji (jeden komputer według D116) |
| D68 | „Strona B” w poniedziałek wstępna, kaseta po zamrożeniu niedzieli; rano kolejno: niezamknięte dni, Strona B, check-in, plan |
| D69 | Szablon może od daty nadpisać maksimum i budżet; bloki stałe z planu wykładów i zjazdów same przesuwają maksimum dnia (realne przekroczenie wykładu i zjazdu według D107) |
| D70 | Pora snu = wcześniejsza z pory snu typu i pobudki następnego dnia minus docelowy sen (8 h, ustawiany) |
| D71 | Ostrzeżenie 15 min tylko wizualne; tryb zajęć na żywo jak tryb sesji, bez dźwięków (dźwięk według D77) |
| D72 | Zasada nadrzędna: aplikacja nigdy nie kontroluje; tylko ostrzega, odradza i sugeruje, niczego twardo nie blokuje i nie decyduje za Ciebie |
| D73 | Pierwszy check-in: 6 pytań o objawy, po dwa na pulę, nie / trochę / tak, przeliczane na stan pul |
| D74 | W ciągu dnia przyciski sygnałów (okulary, zatyczki, więcej bujania, drażnią pytania) obok oceny gorzej / lepiej |
| D75 | Sygnał przeciążenia od razu włącza tryb „mniej pytań”: tylko kolor paska, pytania czekają; koniec po „Jest lepiej” albo z końcem dnia (zmienione przez D158: tylko propozycja; ciche ikony według D134 i D147) |
| D76 | „Odcinam się”: pełna cisza na wszystkich komputerach, widget znika, zero pytań, czas liczy się jako regeneracja; koniec tylko po „Wracam” (koniec o 04:00 według D105) |
| D77 | Ostrzeżenia tylko wizualne; dźwięk domyślnie wyłączony, do włączenia dla każdego zdarzenia |
| D78 | Teksty ciepłe i wspierające, w interfejsie tylko prawdziwe nazwy; metafory wyłącznie w grafice pokoju i nagrodach |
| D79 | Warianty: znacznik w pasku, panel otwierany kliknięciem |
| D80 | Pokój z delikatnym ruchem ciągłym w oknie głównym |
| D81 | Woda: ikona w pasku domyślnie co 45 min i przy przejściach; odstęp ustawiany, można wyłączyć; kliknięcie = wypite, można zignorować (znak kropli na ikonie przy zegarze według D232) |
| D82 | Po 90 min ciągłego bloku propozycja regeneracji, w miejsce „Nadal pracujesz?” |
| D83 | Po kontakcie z ludźmi dłuższym niż 30 min sugestia chwili samotności |
| D84 | Wymiana: propozycja i równorzędne „Dodaj bez wymiany” z widocznym kosztem (koszt według D103, propozycja tylko według D127) |
| D85 | Twardy koniec projektów: jeden komunikat, potem cisza; bez przyciemnienia i bez automatycznego zakończenia (kiedy komunikat: D143) |
| D86 | Przedłużenie z jednym potwierdzeniem, przekroczenie z drugim, jako ostrzeżenie |
| D87 | Działania automatyczne zostają, ale każde jest widoczne w pasku i ma „Cofnij” (Cofnij do zamrożenia dnia według D118; wyjątki według D140) |
| D88 | Sesja NY 08:00–11:00 czasu NY |
| D89 | Druga zmiana 20:00–21:00 w dni robocze: blok pracy w budżecie, który nie jest przedłużeniem i nie zmienia granicy (przekroczenie i kategoria według D100 i D101) (zastąpione przez D467) |
| D90 | Analiza tygodniowa w sobotę 9:00–10:00, przy zjeździe w sobotę propozycja piątku 20:00–21:00 (zastąpione przez D467) |
| D91 | Bez reguł nauki w aplikacji |
| D92 | Pobudka w dzień roboczy 06:00 |
| D93 | Rutyna poranna: stała kolejność kroków, wersja zwykła i na gorsze dni (wersja przy odhaczaniu według D139) |
| D94 | Moduły włączane i wyłączane w ustawieniach (energia i sygnały, prośby, projekty, gra, woda), na start wszystkie włączone; plan, timer i granica zawsze (moduł „projekty” obejmuje też projekty w ciągu dnia) |
| D95 | Pomiar w „Stronie B”: użycia „Odcinam się” i sygnały przeciążenia, dotrzymane granice, godziny projektów, przesunięcia pory snu |
| D96 | Nadgodzina: jedno pytanie, potem tylko kolor paska |
| D97 | Bez stałego okna próśb; wystarczy kolejka |
| D98 | Suwak jasności okna głównego i widgetu, osobno na każdym komputerze (działanie jasności według D112) |
| D99 | Kalibracja kosztów z sygnałów i porannych odpowiedzi; odczuwany koszt opcjonalnie w rytuale |
| D100 | Przekroczenie drugiej zmiany to zwykłe przedłużenie z jednym potwierdzeniem; nagroda za granicę przepada, a przy pustej puli przesuwa się pora snu (porę snu przesuwają tylko minuty potwierdzone z góry według D253) (zastąpione przez D467) |
| D101 | Druga zmiana to blok stały kategorii Sesja tradingowa (tryb sesji, „Przedłuż — pozycja otwarta”); nigdy nie przesuwa maksimum ani granicy (przycisk pozycji usunięty przez D187; start po „Zacznij” według D192) (zastąpione przez D467) |
| D102 | Tydzień przesunięcia sesji: tylko pobudka o 1 h wcześniej |
| D103 | Dodanie bez wymiany kosztuje tylko minuty, o które koniec pracy wychodzi poza granicę; przed granicą tylko ostrzeżenie o budżecie |
| D104 | Reakcja na rezerwę: liczy się każda regeneracja zaczęta w ciągu 60 min; komunikat, który się nie pokazał, nie odbiera nagrody (doprecyzowane przez D148) (60 min od pierwszego zobaczenia według D241) |
| D105 | „Odcinam się” kończy się samo o 04:00 |
| D106 | Zapomniany blok (pozycja otwarta, „Dalej?”) kończy się po 2 pytaniach bez odpowiedzi, widoczny w liście „zrobione automatycznie” z Cofnij (pytania liczą się czasem według D145; pozycja usunięta przez D187) (od zobaczenia według D231 i D238) |
| D107 | Realne przekroczenie wykładu albo zjazdu przesuwa maksimum i granicę bez kosztu |
| D108 | Dzień regeneracyjny bez przedłużeń jest dotrzymany; kolejność statusów: poza grą, bez danych, niedotrzymany, dotrzymany (kolejność według D125) |
| D109 | Dni z wyłączoną grą są poza grą (wyjątki: D160, D170, D176) |
| D110 | Dzień bez komputera (wyjazd, choroba) to typ „wolne”, poza grą; zaznaczany z góry albo w rytuale (bez odpowiedzi według D124) |
| D111 | Zjazd stacjonarny: plan jest zapisem i potwierdza się sam (widget według D129) |
| D112 | Jasność przyciemnia tło, grafikę i akcenty; tekst zostaje czytelny |
| D113 | Pasek w trybach ciszy jest zwarty i nie przepuszcza kliknięć |
| D114 | Widget sprawdzany nad TradingView w przeglądarce (okno zmaksymalizowane) i nad platformą brokera (zastąpione przez D229: nic nad ich oknami; sprawdzane ikona, panel i pasek pulpitu) |
| D115 | Przesiadka: nowy komputer przejmuje prowadzenie po potwierdzeniu poprzedniego, najwyżej po 10 min; bez podwójnych pytań i alarmów |
| D116 | „Nie usypiaj” działa na jednym komputerze: przy wykładzie na wskazanym jako nagrywający, przy sesji na prowadzącym (dla sesji zmienione przez D150) |
| D117 | Nieobecność do 30 min bez pytania |
| D118 | Cofnij działań automatycznych działa do zamrożenia dnia (wyjątki według D140) |
| D119 | Przegląd kalibracji: „Nie teraz” bez limitu; po trzecim odroczeniu aplikacja przestaje pytać, a przegląd czeka w ustawieniach |
| D120 | Aktualizacje instalują się także same w nocy, przy bezczynności komputera (do wyłączenia) |
| D121 | Przeglądy w trakcie budowy jak w planie: pauza i akceptacja po każdym etapie, przegląd wieloaspektowy w E8 |
| D122 | Odpoczynek przy komputerze bez klawiatury i myszy (np. film): pytanie w rytuale, czy liczy się jako regeneracja (zastąpione przez D142) |
| D123 | Odpoczynek z propozycji aplikacji (przerwa po 90 min, sugestia samotności, komunikat rezerwy) i „Odcinam się” przed końcem pracy przesuwają granicę o swoją długość, najwyżej do maksimum (o ile opóźniają koniec pracy, według T149) |
| D124 | Dzień bez żadnej obecności komputera czeka w niezamkniętych dniach; bez odpowiedzi zamraża się jako „wolne” (obecność i ścieżki według T142) |
| D125 | Zaksięgowane minuty przedłużenia zawsze dają „niedotrzymany”; „Odcinam się” albo przełączenie na dzień regeneracyjny bez późniejszej pracy to potwierdzony koniec pracy |
| D126 | Czasy zamrożonego dnia można poprawiać; korekta nie zmienia statusu ani nut |
| D127 | Propozycja wymiany tylko, gdy nowy blok przesuwa koniec pracy za granicę albo przekracza budżet; „Dodaj bez wymiany” jest potwierdzeniem przedłużenia; bloki dopisane po fakcie bez propozycji |
| D128 | Blok pracy dodany w dniu bez pracy dostaje zwykłą propozycję granicy, bez kosztu (po maksimum według D153) |
| D129 | Zjazd stacjonarny: widget ukryty tylko w czasie zajęć i dojazdu |
| D130 | Oznaczenie „druga zmiana” zmienia tylko liczenie granicy; zachowanie bloku wynika z kategorii (piątkowa analiza jak zwykła analiza; start po „Zacznij” według D212) (zastąpione przez D467) |
| D131 | Samo nagrywanie wykładu po „Koniec pracy” nie otwiera pracy ponownie i nie jest przedłużeniem; czas wolny w tym czasie to regeneracja |
| D132 | Bez ostrzeżenia, gdy komputer nagrywający śpi przed wykładem |
| D133 | Powiadomienia Windows domyślnie wszystkie wyłączone; wszystko pokazuje widget (zmienione przez D230: domyślnie włączone 5 min przed sesją i zajęciami, twardy koniec i rezerwa) |
| D134 | W „mniej pytań” twardy koniec, propozycja przerwy i sugestia samotności jako cicha ikona w pasku; znaczek wyciszonego dźwięku (rozszerzone przez D147) |
| D135 | Minimum regeneracji obniżają tylko prośby, które zabrały odpoczynek: po twardym końcu w czasie, który byłby regeneracją, oraz przerywające regenerację albo „Odcinam się” (uściślone przez T145) |
| D136 | Komunikat o twardym końcu pokazuje się raz także przy wyłączonym module projektów (kiedy: D143) |
| D137 | Pobudka dla pojedynczego dnia w planie i kalendarzu (rutyna według D154) |
| D138 | Zmiana jutrzejszego dnia wieczorem od razu przelicza dzisiejszą porę snu, twardy koniec i pulę; minuty już sklasyfikowane bez zmian (granice przeliczenia według T143) |
| D139 | Poranna rutyna sprzed pierwszego użycia komputera liczy się według planu (zastąpione przez D488: zaczyna się sama także przed pierwszym użyciem i liczy się tam, gdzie stoi na osi); wersja przy odhaczaniu (przy późnym wstaniu według T155) |
| D140 | Automatyczna instalacja aktualizacji bez „Cofnij”, tylko informacja (tak samo koniec „Odcinam się” o 04:00 i zamrożenie dnia, T146) |
| D141 | Bez dodatkowej próby na prawdziwych danych po E4; plan bez zmian |
| D142 | Używanie komputera nie wyklucza regeneracji (np. gra): czas wolny po końcu pracy jest regeneracją, poza blokami pracy, projektów, życia i opieki oraz prośbami; w rytuale można oznaczyć odcinek, który nie był odpoczynkiem (od pierwszego końca pracy według D144; wyjątek: czas do wyjaśnienia, D166 i D172) |
| D143 | Komunikat o twardym końcu tylko, gdy w jego chwili biegnie projekt albo projekt zaczyna się po nim; przy zebranym minimum go nie ma; twardy koniec, który minął, nie wraca tego dnia (kiedy mija: T168, D164, T212 i D175) (po projekcie także w czasie do wyjaśnienia według D250 i D255; chwila minięcia według T363) |
| D144 | Czas bez bloku po pierwszym końcu pracy zostaje regeneracją, także gdy praca wróci później (granice według T170) |
| D145 | Pytania „Dalej?” i „Pozycja nadal otwarta?” liczą się czasem: po dwóch bez odpowiedzi blok kończy się o planowanym końcu albo przy ostatniej odpowiedzi, także przy używaniu komputera (zmienia D106; czas po takim końcu według D155 i D166; pytanie o pozycję usunięte przez D187) (od zobaczenia według D231, po zobaczeniu według D238, bloki pasywne według D239) |
| D146 | Czas bez bloku po końcu pracy odnawia energię jak wariant „gra, film” (−1 / −1 / 0 na godzinę) |
| D147 | W „mniej pytań” także komunikat rezerwy, przypomnienie o rytuale i „Koniec pracy?” jako cicha ikona w pasku (rozszerza D134) |
| D148 | Reakcja na rezerwę: odpoczynek co najmniej 10 min, zaczęty w ciągu 60 min albo trwający w chwili zejścia (doprecyzowuje D104; ikona w „mniej pytań” według D157) (od zejścia do 60 min po pierwszym zobaczeniu, także trwający w chwili zobaczenia, według D241 i D244) |
| D149 | „Odcinam się” w trakcie sesji: blokada usypiania zostaje do planowanego końca sesji; sesja od tej chwili „do potwierdzenia”, bloki zakotwiczone się nie zaczynają (przedłużenie z pozycją według D159, usunięte przez D187; ekran według T263 i T281; zastąpione przez D206) |
| D150 | Blokada usypiania przy sesji zostaje na komputerze, na którym sesja się zaczęła, do jej końca (zmienia D116 dla sesji; komputer startu według T174; także komputery z obecnością według T263, ekran według T281 i D188; ekran według D211) |
| D151 | Zwarty pasek trybów ciszy: zawsze Dalej, Pauza, Przedłuż, Koniec pracy i Odcinam się; grupy „Prośba ▸”, „Sygnały ▸” i „⋯” rozwijane w pasku; najwyżej ok. 480 punktów przy skali 100% (układ i szerokość według T177) |
| D152 | Po przełączeniu na dzień regeneracyjny minimum to mniejsza z wartości: minimum dnia regeneracyjnego (domyślnie 150 min) albo regeneracja zebrana plus cały czas, który do pory snu może jeszcze być regeneracją (dolna granica i liczenie według T153, T172 i D168; próg nagrody według D173) |
| D153 | Blok pracy dodany w dniu bez pracy: przed maksimum zwykła granica bez kosztu, po maksimum przekroczenie z drugim potwierdzeniem; regeneracja zebrana wcześniej zostaje |
| D154 | Poranna rutyna i bloki przed pierwszym blokiem stałym idą za pobudką dnia, także w tygodniu przesunięcia sesji |
| D155 | Czas po bloku, który skończył się sam po dwóch pytaniach, od planowanego końca do pierwszej przerwy w używaniu komputera ponad 10 min, jest „do wyjaśnienia” w rytuale (praca · projekt · odpoczynek); bez odpowiedzi nie jest ani pracą, ani odpoczynkiem; taki blok nie daje nagrody za trafność (granice według D166, granica dnia według D167, tylko po pracy i sesji według D172, początek według T214) (także po projekcie według D238, granica po projekcie według D243, wiersz zbiorczy według D246) (bez limitu 60 min według D250, ✓ według D249) (po bloku pracy wstępnie jak odpoczynek, przy zamrożeniu odpoczynek według D262 i D265) (po końcu progiem bezczynności albo w chwili odejścia czas od powrotu według D271 i D275) |
| D156 | Biegnąca regeneracja zostaje na pierwszym planie, gdy ma się zacząć blok stały; blok stały jest do jej końca „do potwierdzenia” (po planowanym końcu odwołany według T262 i T275; zajęcia zdalne według D189; sesje według D192) |
| D157 | W „mniej pytań” cicha ikona rezerwy nie liczy się jako pokazany komunikat: zejście do rezerwy nie odbiera wtedy nagrody (zobaczenie według T333, nagroda według D241) |
| D158 | „Mniej pytań” nigdy nie włącza się samo: po sygnale przeciążenia i po „tak” w check-inie na „Drażnią mnie pytania i rozmowy?” pasek raz proponuje włączenie (zmienia D75; propozycja według T222, tryb na wszystkich komputerach według D169) |
| D159 | „Odcinam się” przy przedłużeniu z otwartą pozycją: blokada usypiania trwa jeszcze 60 min od kliknięcia (zastąpione przez D187) |
| D160 | Dzień, w którym wyłączasz grę po starcie pierwszego bloku pracy, ma zwykły status; gra nie liczy się od następnego dnia (doprecyzowane przez D170) |
| D161 | E0 zostaje jednym etapem |
| D162 | Pierwszy komputer instaluje nową wersję bez czekania, każdy kolejny w nocy dopiero po 24 h działania nowej wersji na innym komputerze (prowadzenie według D163, szczegóły według T219) |
| D163 | Komputer ze starszymi regułami prowadzi, gdy żaden komputer z najnowszymi regułami nie ma świeżej obecności; nie zamraża dni, a jego zapisy ustępują nowszym (zmienia T189; obecność według D171, przejęcie po oddaniu według T264) |
| D164 | Zmiana planu w ciągu dnia nie sprawia, że twardy koniec mija od razu: mija dopiero, gdy zegar do niego dojdzie bez odpoczynku; wcześniej brak miejsca to tylko ostrzeżenie, a „Cofnij” wszystko przywraca (doprecyzowuje D143) |
| D165 | „Koniec pracy?” tylko po bloku pracy, bez bloku stałego pracy w planie i nigdy po bloku, który skończył się sam; odpowiedzi „Tak · Przerwa · Pracuję”, a „Pracuję” zaczyna od kliknięcia 30-minutowy blok „Inne obowiązki” z pytaniem „Dalej?” (zmienia T207; „sam” i szczegóły według T250; start po granicy i regeneracja według T260) („sam” obejmuje koniec w chwili odejścia bez odpowiedzi albo po odpowiedzi, która tylko nazywa nieobecność według T383 i T386) |
| D166 | Czas do wyjaśnienia trwa najwyżej 60 min; kończy go też start bloku albo prośby, „Odcinam się”, „Koniec pracy”, pora snu i 04:00; potem obowiązują zwykłe reguły (doprecyzowuje D155; przełączenie na dzień regeneracyjny według T284) (bez limitu 60 min według D250) |
| D167 | Czas do wyjaśnienia po zatwierdzonej granicy, bez odpowiedzi do zamrożenia: granica tego dnia „bez danych”, bez nagrody, a passa się nie przerywa (tylko po bloku pracy według D243) (granica po bloku pasywnym liczonym jak projekt – tak jak po projekcie według T377) |
| D168 | Przełączenie na dzień regeneracyjny nigdy nie odbiera nagrody za regenerację: gdy stare minimum jest spełnione, nowe nie jest wyższe od regeneracji już zebranej (doprecyzowuje D152 i T172; zmienione przez D173) |
| D169 | „Mniej pytań” jest stanem dnia na wszystkich komputerach; kończy go „Jest lepiej” na dowolnym komputerze albo 04:00 |
| D170 | Gra wyłączona w dniu bez pracy po pobudce: dzień liczy się normalnie; dzień ponownego włączenia gry jest poza grą (doprecyzowuje D160; wyjątek: D176) |
| D171 | Prowadzi komputer, przy którym siedzisz: do prowadzenia liczy się obecność przy komputerze w ostatnich 10 min, także przy starszych regułach; taki komputer nie zamraża dni (doprecyzowuje D163; przejęcie po oddaniu według T264) |
| D172 | Czas do wyjaśnienia tylko po bloku pracy albo sesji; po grze, projekcie i innych blokach obowiązują zwykłe reguły (zawęża D155; sesja kończy się według D193, bez czasu do wyjaśnienia) (zmienione przez D238: także po projekcie) |
| D173 | Po przełączeniu na dzień regeneracyjny nagroda za regenerację wymaga najwyżej minimum sprzed przełączenia; wyższe minimum jest celem w planie (zmienia D168; próg 30 min według T258) |
| D174 | Odpowiedź „praca” dla czasu do wyjaśnienia po granicy liczy się jak przedłużenie; brak odpowiedzi daje „bez danych” w limicie dni bez danych (potwierdza D167) (po projekcie bez odpowiedzi granica bez zmian według D243) (granica po bloku pasywnym liczonym jak projekt – tak jak po projekcie według T377) |
| D175 | Twardy koniec nie mija w czasie odłożenia po „Przerwa” ani dopóki reguła 15 min nie rozstrzygnie: czas bez bloku liczy się wtedy wstępnie jak odpoczynek; twardy koniec nie wraca (D143 bez zmian, zastępuje powrót z T249) |
| D176 | Wyłączenie i ponowne włączenie gry tego samego dnia: dzień liczy się normalnie (wyjątek od D170) |
| D177 | Przełączenie na typ z późniejszym maksimum (np. z regeneracyjnego na zwykły): granica liczy się od nowa według nowego typu, bez kosztu; przełączenie pokazuje energię i typ z rana (bloki nowego typu i minimum według D179 i D180) |
| D178 | Wcześniejsza pobudka jutra ustawiona wieczorem: nagroda za regenerację wymaga najwyżej regeneracji możliwej do zebrania w chwili zmiany (jak D173; rozszerzone przez T273 i T284) |
| D179 | Przełączenie na typ z późniejszym maksimum pokazuje brakujące bloki nowego typu na resztę dnia (sesje, druga zmiana), zaznaczone, z „Dodaj” jednym kliknięciem; granica liczy się dopiero po tym wyborze (uzupełnia D177; zamknięcie panelu według D185, szczegóły według T283) (część o drugiej zmianie i analizie tygodniowej zastąpiona przez D467) |
| D180 | Po takim przełączeniu wszystko liczy się według nowego typu, także minimum regeneracji; przełączenie pokazuje zmianę minimum („150 → 90”) |
| D181 | Zamknięcie aplikacji w Menedżerze zadań liczy się jako awaria wersji i wstrzymuje nocną instalację na kolejnych komputerach (bez pomocnika nierozpoznawane, T286) |
| D182 | Blok stały pasywny na pierwszym planie bez żadnej obecności od startu do końca jest w całości „do potwierdzenia” (jeden wiersz w rytuale), bez pytań w ciągu dnia (do rytuału jak zaplanowany według T282; od D192 tylko zajęcia zdalne) |
| D183 | „Przedłuż — pozycja otwarta” działa od pierwszego kliknięcia, a pasek pokazuje potem koszt z „Cofnij”; inne przedłużenia po granicy zostają na dwa kliknięcia (wyjątek od T271; zastąpione przez D187) |
| D184 | Na komputerze nagrywającym ekran świeci przez cały wykład, także w „Odcinam się”; E0 sprawdza nagrywanie przy wygaszonym ekranie i jeśli działa, ekran może gasnąć |
| D185 | Zamknięcie panelu przełączenia bez wyboru niczego nie dodaje, a granica liczy się z planu; sesje, druga zmiana i bloki do nich zakotwiczone dodane później tego dnia przeliczają granicę bez kosztu (część o drugiej zmianie i analizie tygodniowej zastąpiona przez D467) |
| D186 | Gdy opcja „nie usypiaj” trzyma ekran (sesja, druga zmiana, nagrywanie), Windows sam go nie zablokuje (Win+L działa); ustawienia mówią to wprost; sprawdzenie w E4a (na zasilaniu z sieci, bateria według D190; blokada po zgaśnięciu ekranu według D220) (część o drugiej zmianie i analizie tygodniowej zastąpiona przez D467) |
| D187 | Otwarta pozycja nie jest pracą: aplikacja nie pyta o nią, nie mierzy i nie zapisuje czasu jej trwania; sesja trwa dłużej tylko przez „Przedłuż” o podaną liczbę minut, a czas po niej liczy się jak czas bez bloku; bez przycisku „Przedłuż — pozycja otwarta”, pytań „Pozycja nadal otwarta?” i blokady usypiania dla pozycji (zastępuje D11, D159 i D183 oraz części D101, D106, D145 i D149) |
| D188 | W czasie sesji i drugiej zmiany ekran trzyma też komputer, na którym blok się zaczął, dopóki na którymkolwiek komputerze była obecność w ostatnich 10 min (bez preferencji, przyjęta propozycja; cofnięte przez T303) |
| D189 | Blok pasywny wstrzymany regeneracją „poza komputerem”, gdy do jego końca nie ma odpowiedzi na pytanie po powrocie, liczy się jak blok bez obecności (D182): do rytuału jak zaplanowany (bez preferencji, przyjęta propozycja; od D192 tylko zajęcia zdalne, koniec regeneracji według T298) |
| D190 | Na baterii laptop z nowoczesnym trybem wstrzymania może zasnąć mimo „nie usypiaj”; pasek pokazuje wtedy raz na blok cichą linię „Na baterii laptop może zasnąć · podłącz zasilanie” |
| D191 | Odpoczynek zaczęty w czasie sesji (blok regeneracji, także gra) liczy się jako odpoczynek, a sesja biegnie w tle i ten czas nie jest pracą |
| D192 | Sesje (Londyn, NY, druga zmiana) zaczynają się tylko po „Zacznij”; o czasie z planu pasek pokazuje „Zacznij · Odwołaj”, a niezaczęta sesja liczy się jak odwołana (część o drugiej zmianie i analizie tygodniowej zastąpiona przez D467) |
| D193 | Pracą w sesji jest analiza i otwarcie pozycji: sesja kończy się sama w chwili ostatniego użycia komputera, gdy przez 30 min nie ma obecności na żadnym komputerze, z „Popraw” w liście „zrobione automatycznie” (ostatnie wejście według D210) |
| D194 | Blok zakotwiczony do innego bloku (np. journaling po sesji) nigdy nie zaczyna się sam: czeka jako „Zacznij · Zaparkuj” i liczy się od kliknięcia (ustalone według D192 i D193 po odpowiedzi, że po otwarciu pozycji nie patrzysz na wykres) |
| D195 | Nauka, wykłady i journaling zaczęte po końcu pracy liczą się jak projekt: zmniejszają pulę projektów, ale nie łamią granicy i nie otwierają pracy ponownie (od pierwszego końca pracy, także z reguły 15 min, i zaplanowane według D209; szczegóły T307) |
| D196 | Czas bez bloku w przerwie w ciągu dnia trwający co najmniej 30 min jest odpoczynkiem, jak wieczorem, także przy komputerze (do minimum najwyżej jedna trzecia według D208) |
| D197 | Czas przy komputerze poza blokami i ostatnie użycie po porze snu tylko w „Stronie B tygodnia”; rytuał bez liczby godzin |
| D198 | „Odcinam się” niczego nie parkuje: biegnący blok pauzuje, po „Wracam” plan biegnie dalej (sesja kończy się według D206) |
| D199 | Późne wstanie zaczyna się od pytania „Wstałeś później? · Tak · Nie”; „Nie” zamyka propozycję bez zmian (wyzwalacz – pierwsze użycie komputera po końcu rutyny – zastąpiony przez D488: pytanie pada po przesunięciu pierwszego bloku dnia) |
| D200 | Nuta za trafne szacowanie także za bloki życia i opieki, nadal najwyżej 3 dziennie (bez preferencji, przyjęta propozycja; tylko bloki z realnym startem i końcem według T312) (blok z odliczoną nieobecnością według D269 i D272) |
| D201 | Przy trzecim przeniesieniu bez pytania; licznik przeniesień widoczny przy bloku (bez preferencji, przyjęta propozycja; licznik bez zerowania według T312) |
| D202 | Sesja w tle za innym blokiem (np. grą albo nauką) nic nie kosztuje; liczy się tylko blok na pierwszym planie |
| D203 | W pasku biegnącej sesji jest „Skończyłem”: kończy sesję w tej chwili, niczego nie zaczyna i niczego nie parkuje |
| D204 | Nowa kategoria startowa „Sprawy domowe”: życie i opieka, poza komputerem, bez ochrony, koszt 1 / 1 / 1; zakupy, sprzątanie i wyjazdy inne niż na uczelnię (wariant przy komputerze według D222) |
| D205 | Koszt przełączenia (2 jednostki poznawcze) tylko przy wejściu w blok pracy albo projektu; regeneracja, posiłek, rutyna i opieka zaczynają się bez kosztu |
| D206 | „Odcinam się” w trakcie sesji kończy ją w chwili kliknięcia i zwalnia blokadę; czas odcięcia jest odpoczynkiem, a po „Wracam”, gdy sesja według planu jeszcze trwa, pasek znów pokazuje „Zacznij” (zastępuje D149) |
| D207 | Po końcu sesji przed planowanym końcem (przy ostatnim wejściu, „Skończyłem”, po „Odcinam się”) pasek do planowanego końca pokazuje cicho „Zacznij jeszcze raz” |
| D208 | Regeneracja sprzed pierwszego końca pracy liczy się do minimum najwyżej do jednej trzeciej (przy 90 min: 30 min), więc co najmniej dwie trzecie minimum przypada po końcu pracy; do energii liczy się cała (zawęża D196; od granicy według D218) |
| D209 | Nauka i journaling zaplanowane co najmniej 30 min po ostatnim innym bloku pracy liczą się jak projekt, a granica liczy się bez nich; journaling zakotwiczony do sesji zostaje pracą (oznaczenie „po pracy” według T321; zaczęty po pierwszym końcu pracy jak projekt według T307) (część o drugiej zmianie i analizie tygodniowej zastąpiona przez D467) |
| D210 | Sesja kończy się przy ostatnim ruchu myszy albo klawiatury poza Regulated Day, na którymkolwiek komputerze, także krótkim (doprecyzowuje D193) (wejście według T345) |
| D211 | Ekran w czasie bloku z opcją „nie usypiaj” trzyma tylko komputer z wejściem w ostatnich 10 min; potem ekran gaśnie według ustawień Windows, a system dalej nie zasypia (zawęża T303; blokada według D220) |
| D212 | Każdy blok z oznaczeniem drugiej zmiany (np. piątkowa analiza przed zjazdem) zaczyna się dopiero po „Zacznij”, jak sesja (zmienia D130; zakotwiczone według D194) (zastąpione przez D467) |
| D213 | Po końcu pracy nad oknem na pełnym ekranie widget jest zwartym, przygaszonym paskiem bez ikony wody i koloru rezerwy; „Zacznij” drugiej zmiany zostaje, a przypomnienie o rytuale czeka do wyjścia z pełnego ekranu albo do rana (także w ciągu dnia według D223) (zastąpione przez D229: nic nad oknami innych aplikacji) |
| D214 | Kreator pyta jednym kliknięciem, czy słuchanie nauki i posiłki są przy komputerze, czy z dala od niego |
| D215 | Przed polskim świętem bez podpowiedzi „rodzina będzie w domu”; zostaje pytanie o wykłady |
| D216 | „Koniec pracy”, które jest tylko przerwą (w planie zostaje blok stały pracy), niczego nie parkuje (zmienia T152) |
| D217 | Po „Skończyłem” albo samoczynnym końcu sesji tryb sesji kończy się od razu, a „Zacznij jeszcze raz” jest zwykłą cichą linią; przed pierwszym „Zacznij” cisza zostaje (koniec przy ostatnim wejściu; o planowanym końcu według D227) |
| D218 | Dwie trzecie minimum regeneracji liczą się od późniejszej z chwil: koniec pracy albo granica z planu (zmienia D208) |
| D219 | Prognoza energii, budżetu i końca projektów liczy sesję typową długością Twoich sesji (na start całym oknem); okno z planu zostaje czasem, w którym możesz zacząć |
| D220 | Aplikacja uczciwie mówi, czy Windows zablokuje zgaszony ekran, i podpowiada wygaszacz z hasłem; sama niczego w Windows nie zmienia (doprecyzowuje D211) |
| D221 | Analiza tygodniowa (sobotnia i przeniesiona na piątek) czeka na „Zacznij”, a spóźnione „Zacznij” przesuwa ją na teraz z tą samą długością, bez kosztu (zastąpione przez D467) |
| D222 | „Sprawy domowe” mają wariant „przy komputerze” (opłaty, zamówienia, umawianie wizyt) |
| D223 | Zwarty pasek nad pełnym ekranem także w przerwach w ciągu dnia, gdy nie biegnie blok pracy (rozszerza D213) (zastąpione przez D229) |
| D224 | Kreator pyta, czy na zajęciach stacjonarnych używasz laptopa; jeśli tak, na nim nie ma pytania „Zajęcia skończyły się wcześniej?”, a koniec zajęć jest z planu (ustawienie każdego komputera według T329) |
| D225 | Ostrzeżenia 5 i 0 min bez ruchu: pasek i ikona zmieniają kolor o stopień; pulsowanie paska do włączenia w ustawieniach |
| D226 | Sobotnia analiza tygodniowa czeka na „Zacznij” do ostatniej chwili, w której zmieści się przed maksimum (w szablonie soboty do 15:00); spóźnione „Zacznij” przesuwa ją bez kosztu (rozszerza D221) (zastąpione przez D467) |
| D227 | Tryb sesji kończy się o planowanym końcu sesji (z potwierdzonym „Przedłuż”), także gdy dalej używasz komputera; „Przedłuż” zostaje jeszcze 30 min cichą linią (zmienia T111) |
| D228 | Komunikat o twardym końcu projektów i propozycja przerwy po 90 min przy projekcie nie czekają na koniec trybu sesji (np. gdy druga zmiana czeka na „Zacznij” albo biegnie w tle): linia tekstu w pasku z kropką na ikonie i powiadomienie według D230 (kropka według D232, przerwa bez powiadomienia według D234) (bez kropki według D240) |
| D229 | Nic nad oknami innych aplikacji: zamiast okna zawsze na wierzchu pasek u góry okna głównego, w panelu ikony przy zegarze otwieranym kliknięciem i na pasku pulpitu pod oknami; ikona pokazuje kolor paska i kropkę, gdy coś czeka (zastępuje D114, D213, D223) (kropka według D232 i D240) |
| D230 | Powiadomienia Windows domyślnie włączone tylko 5 min przed startem sesji, analizy tygodniowej, zajęć i dojazdu, przy twardym końcu projektów i przy rezerwie energii; start sesji bez powiadomienia (zmienia D133) (poza trybem zajęć według D236, bez wykładu online według D237) (część o drugiej zmianie i analizie tygodniowej zastąpiona przez D467) |
| D231 | „Dalej?”, którego nikt nie zobaczył, liczy się od zobaczenia; do tego czasu blok aktywny przy komputerze trwa (projekt jako projekt) i kończy go dopiero 10 min bez użycia; gra zaczęta bez kliknięcia – poprawka w rytuale (z wejścia, nie z użycia, według T345; dwa końce według T344) (nie wcześniej niż o planowanym końcu według T352) (blok porzucony przed planowanym końcem według D256, D260 i T364) (czas od powrotu po bloku pracy albo projektu według D271) |
| D232 | Kropka na ikonie tylko przy rzeczach czekających na Twoje kliknięcie („Zacznij”, „Dalej?”, „Koniec pracy?” i podobne); woda ma osobny mały znak kropli, linie informacyjne nic nie zapalają (doprecyzowane przez D240) |
| D233 | Kreator raz proponuje dodanie aplikacji do powiadomień priorytetowych Windows: przycisk otwiera to ustawienie, włączasz je sam |
| D234 | Propozycja przerwy po 90 min bez powiadomienia Windows, tylko kropka na ikonie |
| D235 | Komputer nagrywający w czasie wykładu dalej bez powiadomień Windows (bez zmian) |
| D236 | W trybie zajęć na żywo bez powiadomień Windows; zbliżający się blok widać tylko po kolorze ikony |
| D237 | Bez powiadomienia 5 min przed wykładem online; tylko przed zajęciami zdalnymi i stacjonarnymi |
| D238 | „Dalej?” zobaczone i bez odpowiedzi: godzinę po zobaczeniu blok się kończy (nie wcześniej niż w chwili zobaczenia), a czas po nim, najwyżej 60 min, jest do wyjaśnienia w rytuale (praca · projekt · odpoczynek), także po projekcie; komunikat o twardym końcu wtedy nie przychodzi (zmienia D172) (granica po projekcie według D243, wiersz zbiorczy według D246, twardy koniec według T343) (bez limitu 60 min i z komunikatem przy używaniu komputera według D250) |
| D239 | Bloki oglądania i słuchania liczą pytania „Dalej?” od zadania, jak dotąd |
| D240 | Kropka na ikonie tylko wtedy, gdy bez kliknięcia coś stoi („Zacznij · Odwołaj”, „Wznów · Zaparkuj”, „Dalej?”, „Koniec pracy?”, koszt do potwierdzenia, propozycja przerwy); linie poprawek i pytanie po powrocie bez kropki (doprecyzowuje D232) (pytanie o nieobecność i o blok przerwany zamknięciem, koszt po pierwszym kliknięciu według T349; prośba po „jeszcze trwa” według D247) (pytania po zamknięciu aplikacji i o nieobecność bez kropki według D252) |
| D241 | „Reakcja na rezerwę”: 60 min od pierwszego zobaczenia komunikatu, kiedykolwiek ono nastąpi; komunikat niezobaczony do końca dnia nagrody nie odbiera (zmienia D104 i D148) (odpoczynek trwający w chwili zobaczenia według D244, zobaczenie tuż przed porą snu według T346) |
| D242 | Prośba przy komputerze: w pytaniu po powrocie odpowiedź „jeszcze trwa”, po której prośba trwa do „Koniec”, najdłużej 60 min od startu (kropka według D247, w „Odcinam się” według D245) („jeszcze trwa” do limitu prośby według D263) |
| D243 | Czas do wyjaśnienia po projekcie bez odpowiedzi nie zmienia granicy: dzień może być dotrzymany, a ten czas nie jest ani projektem, ani odpoczynkiem, dopóki go nie wyjaśnisz („bez danych” tylko po bloku pracy; zmienia D167 i D174) (granica po bloku pasywnym liczonym jak projekt – tak jak po projekcie według T377) |
| D244 | „Reakcja na rezerwę”: liczy się każdy odpoczynek od 10 min zaczęty po zejściu, najpóźniej 60 min po pierwszym zobaczeniu komunikatu, także trwający w chwili zobaczenia (doprecyzowuje D148 i D241) |
| D245 | Prośba w „Odcinam się”: w zasobniku „Koniec prośby”, dopóki trwa; bez kliknięcia koniec przy pierwszym użyciu komputera albo po 60 min, z „popraw” w podsumowaniu po „Wracam” (zastępuje 15 min z T253) (także o porze snu, po 2 min bez wejścia, według T352) |
| D246 | Bloki bez odpowiedzi na „Dalej?” i czas do wyjaśnienia po nich w rytuale jednym wierszem zbiorczym („3 bloki, razem +2 h 10 · jak zapisano ✓ · rozwiń”), przyciski praca · projekt · odpoczynek po rozwinięciu (✓ = odpoczynek według D249, skutek dla dnia według T350) |
| D247 | Prośba po „jeszcze trwa”: kropka na ikonie, dopóki trwa, bo przerwany blok na nią czeka |
| D248 | Posiłek, rutyna i sprawy domowe bez Twojej odpowiedzi trwają najwyżej 30 min dłużej niż w planie, a dalej czas jest odpoczynkiem (zakres według D251, od rzeczywistego startu według T352) (dalej według zwykłych reguł, także bez użycia komputera do pory snu, według T352 i D258) (ostatni blok przed porą snu według D261) |
| D249 | ✓ w wierszu zbiorczym rytuału odpowiada na czas do wyjaśnienia „odpoczynek”, jak poranne „Koniec pracy o … ✓” i kliknięcie „Koniec pracy”; wiersz mówi to wprost, a „praca” wybierasz po rozwinięciu (po projekcie ✓ = projekt według D254) (✓ wiersza nieobecności, po pracy „odpoczynek”, także rano przez „Popraw”, według T383) |
| D250 | Po końcu bloku bez odpowiedzi cały dalszy ciąg używania komputera, do pierwszej przerwy ponad 10 min, czeka na wyjaśnienie (bez limitu 60 min); bez odpowiedzi ani projekt, ani odpoczynek; gdy w minucie twardego końca używasz komputera, przychodzi zwykły komunikat (zmienia D238) (zmienia też D166; po bloku pracy bez komunikatu według D255; chwila minięcia według T357) (po bloku pracy wstępnie jak odpoczynek według D262) (przy zamrożeniu po bloku pracy jak odpoczynek według D265) (po projekcie kończy go przerwa od 30 min według D281) |
| D251 | Limit 30 min ponad plan bez Twojej odpowiedzi dla każdego bloku „poza komputerem” poza regeneracją i prośbą, także słuchania z dala od komputera (rozszerza D248) (słuchanie do planu według D259) (ostatni blok przed porą snu według D261) |
| D252 | Pytanie po zamknięciu aplikacji i pytanie o nieobecność bez kropki, z domyślną odpowiedzią i „popraw”; kropka tylko, gdy przerwana sesja trzyma tryb sesji (doprecyzowuje D240) (bez odpowiedzi blok pracy albo projektu kończy się w chwili odejścia według D256) (przy powrocie przed planowanym końcem według D260) |
| D253 | Porę snu przesuwa tylko praca potwierdzona z góry dwoma kliknięciami z kosztem; minuty sprzed kliknięcia potwierdzone odpowiedzią na „Dalej?” nigdy jej nie przesuwają, a nadgodziny widać jako niedotrzymaną granicę i przekroczenie (lista potwierdzeń z góry według T358) („Potwierdź” bloku stałego jednym kliknięciem, z widocznym kosztem, według T363) |
| D254 | Po projekcie ✓ wiersza zbiorczego odpowiada na czas do wyjaśnienia „projekt”, jak przy pytaniu, którego nikt nie zobaczył; „Odcinam się”, przełączenie na dzień regeneracyjny i „Koniec pracy” tego czasu nie zmieniają; „odpoczynek” po rozwinięciu (doprecyzowuje D249) (po bloku pasywnym ✓ = odpoczynek według D266) |
| D255 | Po bloku pracy w czasie do wyjaśnienia nie ma komunikatu o twardym końcu, a twardy koniec przesuwa się z nim jak przy odpoczynku; komunikat zostaje po projekcie (doprecyzowuje D250) (także przy puli według D262) |
| D256 | Blok pracy albo projektu bez odpowiedzi na pytanie o nieobecność kończy się w chwili odejścia, z „popraw” i wierszem w rytuale; blok regeneracji trwa do planu (zmienia domyślną odpowiedź z D252) (powrót przed planowanym końcem według D260) (po projekcie czas od powrotu do wyjaśnienia według D264) (blok pasywny przy blokadzie według D267 i D274; czas od powrotu po każdym samym końcu według D271) (odpowiedzi po powrocie po planowanym końcu według D275 i D276) |
| D257 | Okno „Instaluję…” po wyjściu i po „Zainstaluj teraz” na wierzchu, bez zabierania fokusu, jak dotąd |
| D258 | Posiłek, rutyna i sprawy domowe bez Twojej odpowiedzi zawsze planowana długość plus 30 min, także gdy do pory snu nikt nie użyje komputera (ostatni blok przed porą snu według D261) |
| D259 | Słuchanie nauki z dala od komputera bez Twojej odpowiedzi kończy się o planowanym końcu (zmienia D251) (zablokowany ekran w bloku pasywnym według D267) |
| D260 | Blok pracy albo projektu, do którego wracasz przed planowanym końcem, bez odpowiedzi na pytanie o nieobecność trwa dalej z odliczoną nieobecnością (czas bez bloku); po powrocie po planowanym końcu koniec w chwili odejścia (doprecyzowuje D256) (blok pasywny przy blokadzie według D267 i D274; zapis według T371) |
| D261 | Ostatni blok przed porą snu (po nim w planie do pory snu nie ma bloku), gdy do pory snu nikt nie użyje komputera, kończy się o planie, także posiłek, rutyna i sprawy domowe; w ciągu dnia dalej plan plus 30 min (zmienia D258) (ostatni = po nim nie zaczął się żaden inny blok według T372) |
| D262 | Czas do wyjaśnienia po bloku pracy do Twojej odpowiedzi liczy się wstępnie jak odpoczynek także przy puli i twardym końcu; „praca” liczy dzień od nowa, ale minięty twardy koniec nie wraca (zmienia T351 dla bloków pracy, doprecyzowuje D255) (przy zamrożeniu według D265) |
| D263 | „Jeszcze trwa” przy prośbie do „Koniec”, najpóźniej do limitu tej prośby: 60 min, a przy szacunku ponad 30 min szacunek plus 30 min (zmienia D242) (po minięciu limitu tylko „trwał do teraz” albo „skończył się o…” według T372) |
| D264 | Po powrocie po planowanym końcu projektu, który bez odpowiedzi skończył się w chwili odejścia, dalsze używanie komputera do pierwszej przerwy ponad 10 min jest czasem do wyjaśnienia po projekcie: ✓ = projekt, komunikat o twardym końcu jak po projekcie (doprecyzowuje D256) (każdy blok, który skończył się sam, według D271) |
| D265 | Czas do wyjaśnienia po bloku pracy bez odpowiedzi przy zamrożeniu liczy się do minimum i nagrody za regenerację jak odpoczynek; granica zostaje „bez danych” (doprecyzowuje D262) |
| D266 | Po bloku pasywnym liczonym jak projekt (wykład, oglądanie, słuchanie) czas do wyjaśnienia idzie za regułami po bloku pracy: ✓ = odpoczynek, bez komunikatu; po nauce przy komputerze i po projekcie bez zmian (zmienia T363) (granica po bloku pasywnym jak po projekcie, „Projekt do …” według T377) |
| D267 | Blok pasywny przy samym zablokowanym ekranie bez odpowiedzi trwa do planowanego końca, jak słuchanie z dala od komputera (doprecyzowuje D256 i D260) (nie w zajęciach zdalnych według D274) (wiersz w rytuale według T383) |
| D268 | Pytanie o nieobecność ma też odpowiedź „posiłek”: nieobecność jest wtedy posiłkiem i nie liczy się do regeneracji; bez odpowiedzi odliczenie jak przerwa (posiłek z planu oznaczony według D273) (posiłek z planu według D277) |
| D269 | Blok z nieobecnością odliczoną bez Twojej odpowiedzi nie daje nuty za trafność ani próbki kalibracji; „odlicz” w pytaniu albo rytuale przywraca oba (✓ w wieczornym rytuale według D272) |
| D270 | Ukryty pasek pulpitu: przycisk „Pokaż pasek” przy komunikacie i ponowna próba także po odblokowaniu ekranu i wybudzeniu |
| D271 | Po każdym bloku pracy albo projektu, który skończył się sam (progiem bezczynności albo bez odpowiedzi w chwili odejścia), dalsze używanie komputera po powrocie jest czasem do wyjaśnienia: po projekcie ✓ = projekt i komunikat, po pracy ✓ = odpoczynek (rozszerza D264) (także po odpowiedzi, która tylko nazywa nieobecność, według D275; nie po „zakończyć” według D276) |
| D272 | ✓ przy wierszu nieobecności w wieczornym rytuale jest odpowiedzią „odlicz” (nuta za trafność i kalibracja wracają; czas po powrocie z projektu = projekt); poranne „Jak zapisano” zostawia odliczenie bez nuty (doprecyzowuje D269) (✓ przy wierszu także rano przez „Popraw”, nietknięty wiersz przy zamknięciu rytuału jak „Jak zapisano”, według T383) |
| D273 | Odpowiedź „posiłek” oznacza najbliższy niezaczęty posiłek z planu jako zrobiony, z „Cofnij” (doprecyzowuje D268) (zawężone przez D277) |
| D274 | W zajęciach zdalnych nieobecność z zablokowanym ekranem odlicza się jak w innych blokach; do planu przy blokadzie tylko nagrania, oglądanie i słuchanie (zawęża D267) |
| D275 | Po powrocie po planowanym końcu „posiłek”, „regeneracja” i „byłem na prośbie” tylko nazywają nieobecność: blok kończy się w chwili odejścia, a czas od powrotu jest czasem do wyjaśnienia jak bez odpowiedzi; wznawia go tylko „odliczyć” (projekt i praca bez nowych minut po granicy od powrotu, praca po granicy przez „Wznów · Zaparkuj” z kosztem, blok stały się nie wznawia) (zmienia T378) (czas od powrotu tylko po bloku pracy albo projektu, „odliczyć” wznawia też inny blok elastyczny, według T386) |
| D276 | „Zakończyć” w pytaniu o nieobecność: czas od powrotu liczy się według zwykłych reguł, bez czasu do wyjaśnienia; czas do wyjaśnienia zostaje bez odpowiedzi i po odpowiedzi, która tylko nazywa nieobecność (zmienia T378) (doprecyzowane przez D280) |
| D277 | „Posiłek” odhacza tylko posiłek z planu, który nachodzi na nieobecność albo zaczyna się najwyżej 45 min po niej, z czasami nieobecności i linijką „Obiad 13:00 zjedzony 12:00–12:45 · Cofnij”; inaczej żaden (zmienia D273) |
| D278 | Koniec iteracji specyfikacji: v28 z odpowiedziami i poprawkami rundy 27, krótkie sprawdzenie tych zmian, potem „Przed etapem E0”; repozytorium dopiero po Twojej zgodzie |
| D279 | Repozytorium publiczne jak FinancialIntel (darmowe CI, aktualizacje bez tokena), ale bez osobistych treści: rozdział „Potrzeby z wywiadu” i osobiste przykłady zostają w dokumencie specyfikacji poza repozytorium (doprecyzowuje D28) |
| D280 | Po powrocie po planowanym końcu „posiłek”, „regeneracja” i „byłem na prośbie” zostawiają czas od powrotu do wyjaśnienia (po pracy ✓ = odpoczynek, po projekcie ✓ = projekt); zwykłe reguły od powrotu daje tylko „zakończyć” (potwierdza D275, doprecyzowuje D276) |
| D281 | Po projekcie czas do wyjaśnienia kończy dopiero przerwa od 30 min; krótsza przerwa jest odpoczynkiem, a czas do wyjaśnienia trwa po niej dalej (zmienia D250 dla projektów) |
| D282 | Start E0: repozytorium Clatir/RegulatedDay zakładam sam, jeśli mam uprawnienia |

**Decyzje techniczne (T)**, zaakceptowane 21.10.2026; szczegóły są w rozdziałach powyżej

| Nr | Decyzja |
| --- | --- |
| T1 | Dzień logiczny 04:00–04:00, tydzień od poniedziałku, jedna funkcja „jaki to dzień” |
| T2 | Chwile w UTC, wyświetlanie w Europe/Warsaw, timer ze znaczników czasu |
| T3 | Podmienialny zegar; tolerancja różnicy zegarów do 5 min |
| T4 | Koniec elastycznego bloku: pytanie „Dalej?”, bez automatycznego przejścia, bez wyjątków (jedyne automatyczne przejścia to działania z listy „zrobione automatycznie”, T86) |
| T5 | Pytanie po zamknięciu i awarii, propozycja regeneracji po 90 min, bezczynność tylko w blokach przy komputerze, progi z 0 = wyłączone (próg według T75 i D117) |
| T6 | Nakładające się bloki liczą się w budżecie raz, energia się sumuje (sesja w tle bez kosztu według D202) |
| T7 | Tolerancja trafności nie mniejsza niż 5 min; bloki stałe poza trafnością |
| T8 | Wszystko jest blokiem, bez listy zadań; decyzja przy trzecim przeniesieniu (bez pytania według D201) |
| T9 | Jednostki energii: 0–100, check-in 25–100, rezerwa 15, koszt przełączenia 2 (tylko przy wejściu w pracę albo projekt według D205) |
| T10 | Komputer prowadzący to ten z ostatnim użyciem klawiatury albo myszy; zawsze dokładnie jeden (zastąpione przez D115) |
| T11 | Jedna kopia aplikacji na komputer; zapis atomowy; log zdarzeń osobno dla komputera; scalanie po polach i identyfikatorach |
| T12 | Ustawienia i szablony z datą obowiązywania, domyślnie od jutra |
| T13 | Rekord z nowszej wersji tylko do odczytu; nieznane pola zachowane (doprecyzowane w T79) |
| T14 | Codzienna kopia ZIP przy pierwszej okazji po stałej godzinie, 30 dni, przywracanie w aplikacji (zastąpione przez T81) |
| T15 | Tylko instalator, identyfikator app.regulatedday.desktop, jeden kanał, okno postępu aktualizacji (postęp według T80) |
| T16 | Widget: nie zabiera fokusu, akcje w procesie głównym, pozycja na komputer, powrót na ekran, odtwarzanie po awarii (fokus panelu ikony i pasek pulpitu według D229, T324, T336) |
| T17 | Terminy w procesie głównym; alarm raz (zapis w logu dnia), podsumowanie po uśpieniu; dźwięk z widgetu, ciche powiadomienia systemowe |
| T18 | Skróty według klawiszy fizycznych, bez Ctrl+Alt; minimalne okno 1024×700 |
| T19 | Statusy dni; passa liczona w porządku dat; jeden dzień ochronny w tygodniu bez przenoszenia |
| T20 | Gra liczy tylko potwierdzone dane; świętowanie z progiem z ostatnich 30 dni |
| T21 | Ocena dnia z wersją reguł; stany otwarty, wstępny, zamrożony; zamraża komputer prowadzący po synchronizacji |
| T22 | Pliki projektu i zasady dokumentacji jak w rozdziale Jakość |
| T23 | Testy i ręczne sprawdzenia jak w rozdziale Jakość |
| T24 | Silnik bez zależności od Electrona |
| T25 | Baza kodu z FI w wersji de81f2b, nie z ICTTJ |
| T26 | Klasa, miejsce, tło i ochrona jako właściwości kategorii; usunięcie pozycji słownika to archiwizacja |
| T27 | Koniec pracy, minuty przedłużenia, twardy koniec i pula liczone wzorami z Modelu dnia |
| T28 | Nadgodzina bez reakcji księgowana automatycznie (od D145 tylko wstępnie, do drugiego pytania bez odpowiedzi); blok stały bez reakcji kończy się o czasie z planu (koniec progiem bezczynności według D231) |
| T29 | Szkic dnia o 04:00 z migawką ustawień (zob. T47) (przyszłe dni według T83) |
| T30 | Szablon według typu i dnia tygodnia; warstwa sesji; plan wykładów jako bloki cykliczne |
| T31 | Tryby ciszy (sesja, zajęcia, „mniej pytań”): pytania czekają do końca i pokazują się w jednym podsumowaniu |
| T32 | Warianty deterministyczne, nigdy nie ruszają bloków chronionych |
| T33 | Okno korekty 24 h od otwarcia dnia, najwyżej 72 h; rytuał dla wszystkich niezamkniętych dni |
| T34 | Nagrody za trafność i wymianę z zabezpieczeniami przed nadużyciem |
| T35 | Check-in jako kotwica; bez pierwszego check-inu energia nieznana |
| T36 | Pliki: rd.json, plan i log osobno, obecność komputerów; godzina 00:00–03:59 z „+1” |
| T37 | Zamknięcie czeka na wszystkie zapisy; nieczytelny config.json nigdy nie jest nadpisany |
| T38 | Start przed OneDrive: ponawianie co 30 s; pusty folder wymaga potwierdzenia |
| T39 | CHANGELOG jako „Co nowego”, lista „do sprawdzenia” w postep.md, sprawdzenie publikacji po scaleniu |
| T40 | Czcionki dołączone lokalnie, nazwy tokenów CSS jak w FI, zmienne RD\_\* w testach |
| T41 | Przypomnienie o planie porannym 30 min po pobudce, najpóźniej 20 min przed pierwszym blokiem stałym pracy, nigdy w sesji; granica zatwierdza się sama przy starcie pierwszego bloku pracy; późne wstanie = pierwsze użycie później niż godzinę po pobudce bez planu (zastąpione przez D488, T1144); pierwszy check-in dnia zawsze bezwzględny (późne wstanie według T92 i D199) |
| T42 | Bloki stałe w tle z przyciskami „Zakończ teraz” i „Przedłuż”; koniec sesji kończy tryb sesji i uruchamia bloki zakotwiczone (warunki według T224, T259, T271 i T280; od D194 bloki zakotwiczone zawsze czekają) |
| T43 | Przerwania: obie prośby natychmiastowe pauzują blok elastyczny, który potem wznawia się sam (po granicy według T271); blok stały przechodzi w tło z pełnym kosztem i wraca (sesja bez kosztu według D202); z dwóch bloków stałych na pierwszym planie droższy; w sesji „osoba: ?” (pierwszy plan według T85) |
| T44 | Definicje statusów dni; dzień kreatora bez danych; mianownik naklejki = dni dotrzymane i liczone jako niedotrzymane; bloki stałe bez użycia komputera „do potwierdzenia” (zawężone przez T155 i T213); księgowanie nadgodzin zatrzymują bezczynność, uśpienie i blokada (dzień kreatora poza grą według T116) |
| T45 | Otwarcie dnia = pierwsze użycie albo okno główne po 04:00; zamrożenie czeka na obecność komputerów aktywnych w 7 dniach (najwyżej do 72 h); spóźnione logi nie zmieniają zamrożonego dnia |
| T46 | Porządek zdarzeń: znacznik nie wcześniejszy niż ostatnie widziane zdarzenie + 1 ms; akcje widgetu i procesu głównego to zdarzenia, poprawki to zdarzenia „korekta”; pliki dni pisze tylko okno główne (kolejność według T67, pisanie według T69) |
| T47 | Jedna deterministyczna funkcja tworzenia dnia, tylko na komputerze prowadzącym, z migawką z chwili utworzenia; zmiana typu dodaje drugą migawkę, granica = wcześniejsza z zatwierdzonej i nowego maksimum (granica przy zmianie typu nie wcześniejsza niż teraz; typ z późniejszym maksimum według D177) |
| T48 | Wymiana pełna, gdy ustępujące bloki są co najmniej tak długie jak nowy; brak to przedłużenie; ustępujące parkowane z licznikiem +1 (koszt według D103) |
| T49 | Warianty: jeden warunek, kandydaci najpierw z tej samej przerwy między blokami stałymi, chroniony blok życia nie przeskakuje bloku stałego, panel w widgecie bez fokusu (dwa warunki znacznika według rozdziału Zakres) (panel ikony z fokusem od kliknięcia według T336) |
| T50 | Rytuał za niezamknięte dni: „Jak zapisano”, „Popraw”, „Nie pamiętam” (= bez danych) |
| T51 | Regeneracja wieczorna = przerwy co najmniej równe progowi bezczynności bez użycia żadnego komputera; obsługa samej aplikacji nie przerywa (zastąpione przez D142) |
| T52 | Minuty ponad limit przesunięcia pory snu zapisywane jako „poza limitem”; blok przez 04:00 nie jest zamykany; „Pozycja nadal otwarta?” co 30 min (zapomniana pozycja według D106; usunięte przez D187) |
| T53 | Kalibracja: 14 dni kwalifikujących się, najwyżej 28 kalendarzowych; propozycje czasu z co najmniej 5 skończonych bloków (mediana realny ÷ plan, długości do 5 min), kosztów z co najmniej 5 odczuwanych; zmiana reguł = nowa wersja reguł (koszty z sygnałów i porannych odpowiedzi według D99) |
| T54 | Kategorie Zajęcia zdalne 2 / 2 / 2 i wariant „słuchanie”; święta USA według NYSE i CME ze skróconymi sesjami, Polska z 24.12; blok zakotwiczony idzie z odwołaną sesją; bez odpowiedzi o święto sesja zostaje |
| T55 | Dzień bez pracy: koniec pracy = pobudka |
| T56 | Plan budowy: historia i kopie w E1, prośby i ekran ustawień w E3, ekran przeglądu kalibracji w E7, test skali w E1, E7 i E8; wersje 0.x na prawdziwych danych z migracjami (zmienione przez T91) |
| T57 | Widget domyślnie w lewym dolnym rogu, miejsce wybierane w kreatorze; w trybie sesji i zajęć przepuszcza kliknięcia poza przyciskami (pasek według D113) |
| T58 | Maksimum + wyjątek + minimum regeneracji po porze snu daje ostrzeżenie; nieczytelny config.json wstrzymuje tylko zapisy ustawień komputera; duplikat przeniesionego bloku usuwany po identyfikatorze (ostrzeżenie liczone funkcją twardego końca, rozdział Dane) |
| T59 | Czas bez bloku i bufor nie zmieniają energii (od D146 poza czasem będącym regeneracją); regeneracja z komunikatu rezerwy odejmuje się od minut przedłużenia (regeneracja z propozycji przesuwa granicę według D123) |
| T60 | Nazwy w grze: nuty, pokój, kaseta, „Strona B tygodnia”; interfejs bez metafor |
| T61 | Twardy koniec = najpóźniejsza chwila, po której przerwy bez bloków (każda co najmniej równa progowi bezczynności) do pory snu pokrywają brakującą część minimum (algorytm według T82; próg bezczynności zastąpiony przez D142) |
| T62 | Przeliczenie objawów: suma odpowiedzi puli (nie 0, trochę 1, tak 2) 0–4 → stan 100 / 85 / 65 / 45 / 25; skutki sygnałów ustawiane |
| T63 | Woda: 45 min od ostatniego „wypite”, przy przejściu po co najmniej 30 min; bez ikony w „Odcinam się” |
| T64 | „Odcinam się” kończy elastyczny blok jako niedokończony, bloki stałe w tym czasie są „do potwierdzenia”; „Wracam” w zasobniku i oknie głównym; po powrocie jedno podsumowanie bez pytań (elastyczny blok pauzuje według D198, sesja kończy się według D206) |
| T65 | Wyłączony moduł nic nie pokazuje i nie liczy nagród; ocena dnia liczy się także przy wyłączonej grze (pomiar w „Stronie B”; wyjątki gry: D160, D170, D176) |
| T66 | Druga zmiana ma własną granicę równą planowanemu końcowi; granica dnia i koniec pracy liczone z bloków przed drugą zmianą (doprecyzowane przez D100 i D101: minuty poza planowanym czasem drugiej zmiany to zwykłe przedłużenie) |
| T67 | Każde zdarzenie ma dwa czasy: zegar komputera z poprawką zegarem monotonicznym (długości) i zegar logiczny (kolejność) |
| T68 | Zdarzenie wskazuje blok i jego oczekiwany stan; spóźnione kliknięcie ze starego widoku nic nie zmienia (zgodność akcji według T128) |
| T69 | Plik dnia zawiera tylko Twoje edycje z okna głównego; wszystko z procesu głównego to zdarzenia; okno główne bez dławienia w tle |
| T70 | Log JSONL zapisywany na dysk przy każdym zdarzeniu; ucięta ostatnia linia pomijana; losowy identyfikator komputera i nazwa do wyświetlania |
| T71 | Obecność: stan, widziany prowadzący, ostatnie zdarzenie dla każdego otwartego dnia; zapis przy zmianie stanu, co 60 s przy używaniu, co 5 min bez, nie częściej niż co 15 s |
| T72 | Zamrożenie po obecności komputerów z 7 dni, dotarciu logów do ostatnich zgłoszonych zdarzeń i 1 min bez zmian plików dnia; po 72 h bez czekania (doprecyzowane przez T106) |
| T73 | Terminy: dokładny timer do najbliższego terminu i sprawdzanie co 15 s; uśpienie i zmiana zegara z rozjazdu zegarów; lokalny znak życia co 30 s |
| T74 | Zdarzenie „zmiana dnia” o 04:00 i po wybudzeniu; widoki „dziś” idą za nim, poza dniem biegnącego bloku; „teraz” w formularzu czytane przy otwarciu |
| T75 | Użycie komputera to odcinki wejścia od 30 s, próbkowane co 5 s, bez wejścia w samą aplikację; blokada ekranu z systemu (nie wpływa na regenerację, D142, poza czasem do wyjaśnienia, D166; definicje według T94) |
| T76 | Widget: tylko kliknięcia, rośnie w górę w obszarze roboczym wybranego monitora, rozmiar w DIP, ochrona treści przed nagrywaniem ekranu (w części zastąpione przez D229: pasek pulpitu i panel ikony) |
| T77 | Wylogowanie: zatwierdzenie pola i zapis, wstrzymanie zamknięcia systemu tylko na czas zapisów, zdarzenie „zamknięcie systemu” (zastąpione przez T104) |
| T78 | Powiadomienia z identyfikatorem app.regulatedday.desktop, adres regulatedday:// do otwarcia dnia z Centrum akcji, stałe identyfikatory, nic tylko w powiadomieniu (kliknięcie otwiera panel ikony według T325) |
| T79 | Tylko do odczytu wyłącznie przy wartości, której wersja nie umie przedstawić; „Zainstaluj teraz”; bez instalacji w trakcie sesji i zajęć |
| T80 | Postęp aktualizacji pokazuje okno instalatora; test aktualizacji w CI sprawdza, że nowe okno się pojawiło (zastąpione przez T105) |
| T81 | Kopia po 12:00 robiona przez prowadzącego, w backups/ poza skanem, 14 dziennych i 8 tygodniowych, dodatkowe miejsce dla komputera |
| T82 | Twardy koniec liczony wstecz od efektywnej pory snu po czasie bez bloku i blokach regeneracji (D142); brakująca część 0 = pora snu; bez miejsca = minął, pula 0 do końca dnia (D143; zmienione przez T168, D164 i T212); prośby klasyfikowane według twardego końca w chwili ich startu |
| T83 | Przyszły dzień przechowuje tylko Twoje edycje; szablon i ustawienia jego daty stosuje tworzenie dnia o 04:00 |
| T84 | Minuty przedłużenia to minuty zegarowe pracy po granicy, liczone raz; klasyfikacja każdej minuty zamrażana w logu |
| T85 | Blok stały na pierwszym planie startuje sam, elastyczny pauzuje, chroniony blok życia zostaje; remis stałych: tryb zajęć, potem wcześniejszy start; czas przed pierwszym użyciem „do potwierdzenia” (sesje i bloki z oznaczeniem drugiej zmiany po „Zacznij” według D192 i D212) |
| T86 | Działania automatyczne na liście „zrobione automatycznie”; Cofnij to zdarzenie „korekta” widoczne na wszystkich komputerach |
| T87 | Tryby ciszy: wszystko, czego nie ma w tabeli, czeka; „mniej pytań” wycisza dźwięki i kończy się o 04:00 |
| T88 | Jasność skaluje tło, grafikę i akcenty, tekst nie schodzi poniżej kontrastu 4,5:1; test każdej pary tekst i tło |
| T89 | Animacje tylko w widocznym oknie głównym z fokusem, wstrzymane na baterii; bez ruchu ostrzeżenia 5 i 0 min zmieniają kolor |
| T90 | Kalendarz świąt: reguły i lista wyjątków w wydaniach, FX według CME; nieplanowane zamknięcia przez odwołanie sesji |
| T91 | Plan budowy: obecność, prowadzący, szkielet terminów i znak życia w E1; E4 podzielony na E4a i E4b; próba widgetu w E0 |
| T92 | Późne wstanie: pierwsze użycie ponad 30 min po planowanym końcu rutyny (zastąpione przez D488, T1144: przesunięcie pierwszego bloku dnia o co najmniej 20 min); propozycja czeka na koniec sesji (najpierw pytanie według D199) |
| T93 | Zamknięcie aplikacji kończy księgowanie; przy starcie pytanie z odpowiedzią „skończył się przy wyłączeniu” |
| T94 | Obecność przy komputerze (każde wejście, także w aplikacji) wybiera prowadzącego; użycie komputera (wejście poza aplikacją) decyduje o pierwszym bloku pracy, późnym wstaniu (zastąpione przez D488, T1144), blokach „do potwierdzenia” i nadgodzinach (o nadgodzinach i końcu bloku bez odpowiedzi decyduje wejście według T345) |
| T95 | Komputer „nieustalony” po starcie, wybudzeniu, blokadzie ponad 10 min i powrocie sieci: do 60 s bez nadchodzących zmian, najdłużej 3 min, bez zadań prowadzącego (po starcie i wybudzeniu według T124) |
| T96 | „Nowsza obecność” według lokalnego czasu zobaczenia zmiany pliku; stan „zamknięty” to natychmiastowe przejęcie; ostrzeżenie o zegarze przy różnicy ponad 2 min (pierwszy odczyt według T123) |
| T97 | Wykrywanie braku synchronizacji (ponad 15 min bez zmian obecności innych przy używaniu albo brak OneDrive): ostrzeżenie i oddanie zadań prowadzącego (zastąpione przez T122) |
| T98 | Podział zadań: każdy komputer ma widget i własne zdarzenia, blokadę usypiania ma wskazany; tylko prowadzący pyta, powiadamia, gra dźwięki, tworzy dzień, robi kopię i zamraża (zamrażanie tylko z najnowszymi regułami, D163; pytanie niewidziane i dźwięk według T264 i T274) |
| T99 | Pełna kolejność zdarzeń: zegar logiczny, komputer, numer; odrzucone kliknięcie pokazuje się raz z „Zastosuj teraz”; działania automatyczne z identyfikatorami z dnia, reguły i bloku |
| T100 | Zdarzenie startu zapisuje planowaną długość, kategorię, koszty i miejsce; klasyfikację minut zapisuje komputer bloku, przy sprzeczności wygrywa wcześniejsze zdarzenie (zmienione przez T131 i T187) |
| T101 | Lokalny dziennik z zapisem na dysk, potem log na OneDrive z ponowieniem; dokończenie linii; uszkodzona linia w środku pominięta i na liście problemów; kopie konfliktowe logu łączone po identyfikatorach |
| T102 | Migracje nie przepisują logów, zdarzenia tłumaczone przy odczycie; starsza wersja pomija nieznane zdarzenia innych komputerów, a przy zdarzeniu timera pokazuje „dzień liczony przez nowszą wersję” (zawężone przez T247) |
| T103 | Start czyta otwarte dni i zapisane oceny; logi zamrożonych dni na żądanie; przeliczenie co minutę tylko dla dzisiejszego dnia |
| T104 | Wylogowanie bez wstrzymywania systemu (szczegóły według T241): zdarzenie zapisane synchronicznie, lokalny szkic aktywnego pola, instalator nigdy przy zamykaniu Windows |
| T105 | Instalator po cichu jak w FI, z małym oknem postępu aplikacji; noc tylko przy zablokowanym albo wygaszonym ekranie, bez multimediów, nie na baterii, bez usypiania w trakcie; start ukryty, „Co nowego” rano (zastąpione przez T129) |
| T106 | Zamraża prowadzący, który się synchronizuje i ma najnowszą wersję reguł; czyste zamknięcie liczy się jak obecność; liczą się tylko konflikty w plikach oceny; zapis ostatniego uwzględnionego zdarzenia każdego komputera; z dwóch ocen zostaje ta z większą liczbą zdarzeń (najpierw wersja reguł według T269) |
| T107 | Uśpienie: przerwa ponad 45 s między sprawdzeniami; zmiana zegara: rozjazd zegarów bez przerwy; blokada odczytywana przy starcie i przy każdym sprawdzeniu; ukryte okno bez odliczania |
| T108 | Widget: ponawianie „zawsze na wierzchu”, ochrona przed nagrywaniem do wyłączenia na komputerze, panel w dół u góry ekranu, potwierdzenia w trybach ciszy drugim kliknięciem w pasku (zastąpione przez D229: brak okna zawsze na wierzchu) |
| T109 | Lista „zrobione automatycznie” grupuje działania zgodne z planem |
| T110 | Zapomniany blok: pytania w 30. i 60. min, koniec nie wcześniej niż planowany; w ciszy nocnej pytania liczą się jako zadane (pytania liczą się czasem według D145) (pytania od zobaczenia według D231, w bloku pasywnym od zadania według D239) |
| T111 | Tryb sesji trwa do 30 min po końcu sesji, dopóki komputer jest używany (po „Skończyłem” i samoczynnym końcu kończy się od razu według D217) (zmienione przez D227: tryb sesji kończy się o planowanym końcu) |
| T112 | Nieobecność względem wszystkich komputerów, do 30 min także z blokadą bez pytania; próg bezczynności tylko dla nadgodzin, z końcem w chwili ostatniego użycia (próg z wejścia, także koniec bloku według D231 i T345) |
| T113 | Zejście do rezerwy: pierwsze tego dnia albo po wzroście powyżej rezerwy plus 5; zejście bez komunikatu nie odbiera nagrody |
| T114 | Bloki uczelni nigdy nie są przedłużeniem; przeciągnięcie na pierwszym planie przesuwa maksimum i granicę o czas przeciągnięcia |
| T115 | Klasyfikacja minut: w granicy, po granicy, po maksimum, przy pustej puli; minuty przedłużenia obejmują przekroczenie; wartości dla wpisów po fakcie odtwarzane ze zdarzeń sprzed nich |
| T116 | Dzień kreatora poza grą; dzień wolny z liczbami weekendu (budżet pracy 0 h) tylko do prognozy |
| T117 | Zmiana folderu jak w FI; znacznik „przeniesiono do …” po przywróceniu całego folderu |
| T118 | E0 z rozszerzoną listą prób widgetu, E1 z symulatorem synchronizacji, E4a z laptopem z nowoczesnym wstrzymaniem |
| T119 | Adres regulatedday:// tylko otwiera widok; nieudane powiadomienia trafiają do logu |
| T120 | Liczby spoza macierzy ustawień są stałe |
| T121 | Koszt przełączenia tylko przy zmianie bloku na pierwszym planie (i tylko przy wejściu w pracę albo projekt według D205); blok stały, który zaczyna się przy biegnącym bloku, startuje w tle; regeneracja do puli o najniższym koszcie, przy remisie pierwsza z listy (miejsce startu i koszt według T140) |
| T122 | Synchronizacja: brak procesu OneDrive (co 5 min) to ostrzeżenie, bez uznawania innych za uśpione, a prowadzenie zostaje, gdy nikt inny nie miał świeżej obecności; komputer ze świeżą obecnością, który milknie, po 10 min jest uśpiony, z cichą informacją; jedyny działający komputer zawsze prowadzi; wstrzymanej synchronizacji nie da się wykryć (prowadzenie bez OneDrive według T264 i T274) |
| T123 | Pierwszy odczyt obecności po starcie: wiek z czasu w treści, nie mniej niż 0, z ostrzeżeniem o zegarze |
| T124 | „Nieustalony” po starcie i wybudzeniu co najmniej 3 min od działającego OneDrive plus 60 s ciszy, najdłużej 10 min; migawka dnia wydawana ponownie z „Cofnij” przed pierwszą sklasyfikowaną minutą, potem jako propozycja „od teraz” |
| T125 | Lokalna trwała kolejka edycji; wyjście i aktualizacja czekają tylko na zapis lokalny, z informacją o zmianach czekających na folder |
| T126 | Kreator proponuje „Zawsze przechowuj na tym urządzeniu”; ostrzeżenie o nieprzypiętym folderze; przy nieczytelnym folderze widget i timer działają z ostatniego stanu |
| T127 | Okno na pełnym ekranie w trybie wyłącznym: widget niewidoczny, komunikaty jednorazowe czekają; stan z powiadomień Windows przez stałego pomocnika PowerShell (zastąpione przez D229) |
| T128 | Zgodność akcji: koniec przy bloku biegnącym albo zapauzowanym, pauza przy biegnącym, wznowienie przy zapauzowanym; sprzeczne tylko dwa starty albo dwa końce |
| T129 | Instalacja nocna: zablokowany ekran albo 30 min bez użycia, zasilanie z sieci, cisza nocna, bez bloku, bez gry i prezentacji; okno postępu pomocnika; znacznik startu ukrytego; plik „uruchomiono wersję X”; wpis RunOnce (zastąpiony przez T239 i T266); CI z czterema ścieżkami |
| T130 | E8 jako kilka PR-ów poprawek, każdy z wydaniem 0.x |
| T131 | Klasyfikacja minut w logu jako odcinki; zapisuje ją prowadzący w danej minucie |
| T132 | Zmiany innych komputerów wykrywane także porównaniem czasów modyfikacji obecności i logów otwartych dni co 15 s |
| T133 | Zegar logiczny odtwarzany z lokalnego dziennika; zdarzenia ponad 24 h w przód go nie przesuwają, a działania automatyczne czekają |
| T134 | Lokalny dziennik do zamrożenia dnia plus 7 dni; przy starcie dopisuje brakujące zdarzenia; kopie konfliktowe logu łączy jego właściciel |
| T135 | Kopię do dodatkowego miejsca robi każdy komputer sam |
| T136 | Sprawdzanie aktualizacji najwyżej co 10 min na komputer, z coraz dłuższym czekaniem po odmowie serwera |
| T137 | Dźwięk widgetu bez blokady autoodtwarzania |
| T138 | Pulpity wirtualne i zamknięcie pokrywy laptopa opisane i sprawdzane w próbie E0 |
| T139 | E2E przy oknie 1024×700 ze skalą interfejsu 150% |
| T140 | Domyślne miejsce kategorii (w tle tylko nagrywanie wykładu); blok stały zaczyna się w miejscu z planu; pełny koszt drugiego bloku stałego tylko przy obu na pierwszym planie; powrót po prośbie kosztuje przełączenie (zastępuje część T121; tylko powrót do pracy albo projektu według D205, sesja w tle bez kosztu według D202) |
| T141 | Pierwszy koniec pracy dla regeneracji na bieżąco: kliknięcie, „Tak” na „Koniec pracy?”, przełączenie typu albo koniec bloku pracy bez niezaczętych bloków pracy przed drugą zmianą; regeneracja dopisuje się wstecz, nigdy nie znika (według T170, T216 i T217) |
| T142 | Dzień bez obecności = brak obecności przy żadnym komputerze, z logu „pierwsza obecność dnia”; „wolne” na każdej ścieżce zamrażania, poza dniem zjazdu stacjonarnego (działanie na telefonie to obecność w dniu według D822) |
| T143 | Przeliczona pora snu nie wcześniej niż chwila zmiany; zebrana regeneracja zostaje; po nadejściu pory snu zmiany jutra jej nie przesuwają; przeliczenie w logu (nagroda po skróceniu wieczoru według D178, rozszerzone przez T273) |
| T144 | Pobudka 04:00–12:00, przesunięcie nie przed 04:00; przypomnienie wypadające przed pobudką pokazuje się przy pobudce |
| T145 | Usprawiedliwiona prośba = prośba, która zabrała odpoczynek; prośba w czasie bez bloku przed twardym końcem zjada pulę |
| T146 | Bez „Cofnij”, tylko informacja: instalacja aktualizacji, koniec „Odcinam się” o 04:00, zamrożenie dnia |
| T147 | Przyjęcie danych przy zamrożeniu nie potwierdza końca pracy; nagroda za regenerację od zapisanego końca |
| T148 | Nazwa „czas bez bloku po końcu pracy” zamiast drugiego znaczenia „czasu wolnego” |
| T149 | Odpoczynek z propozycji i „Odcinam się” przesuwają granicę o opóźnienie prognozowanego końca pracy, bez czasu potwierdzonego jako praca; praca po „Wracam” przed granicą nie otwiera pracy ponownie |
| T150 | Cisza nocna zostawia biegnącemu blokowi Dalej, Przedłuż i Koniec pracy; plan ostrzega, gdy pora snu wypada nie później niż koniec drugiej zmiany |
| T151 | Blok „nie przerywa regeneracji” liczy się tylko do budżetu: nie jest pierwszym blokiem pracy ani końcem pracy, nie przesuwa granicy ani maksimum; „Koniec pracy” kończy tylko blok na pierwszym planie |
| T152 | „Koniec pracy” parkuje pozostałe elastyczne bloki pracy i zakotwiczone, z „Cofnij”, i pyta o bloki stałe; „Dalej” nie zaczyna bloku stałego ani pracy po potwierdzonym końcu; pytanie „Koniec pracy?” po ostatnim bloku pracy (według D165, T215 i T261; „Dalej” po granicy według T271; kliknięcie będące tylko przerwą bez parkowania według D216, bloki z opcją „po końcu pracy jak projekt” zostają według T307) |
| T153 | Przełączenie na dzień regeneracyjny: biegnący blok liczy się jak zostawiony; minimum nie niższe niż przed przełączeniem |
| T154 | Przesunięte maksimum = koniec bloku plus bufor granicy |
| T155 | Pierwsze użycie komputera w dniu nie wcześniej niż 1 h przed pobudką i poza blokiem poprzedniego dnia; rutyna przy późnym wstaniu według odpowiedzi na propozycję (zastąpione przez D488–D490: rutyna zaczyna się sama i stoi tam, gdzie ją przesunąłeś, a „Tak” przesuwa resztę poranka); jedna definicja części „do potwierdzenia” (pierwsze użycie według T213) |
| T156 | Bloki zakotwiczone do drugiej zmiany mają jej oznaczenie; wcześniejszy start drugiej zmiany z jednym pytaniem „Przesunąć drugą zmianę na teraz?” (zastąpione przez „Przesuń na teraz” przy koszcie, T271) |
| T157 | Skrócona sesja kończy się o wcześniejszej z godzin; przed polskim świętem pytanie o wykłady |
| T158 | Komputer nagrywający bez dźwięków widgetu w czasie wykładu |
| T159 | Prośba pilna w trybach ciszy kończy się przy pierwszym użyciu komputera (limity według T265, T275 i T284) (w każdym trybie według T335, „jeszcze trwa” według D242) |
| T160 | Po „Cofnij” automatycznego zatwierdzenia granicy brak drugiego automatycznego zatwierdzenia |
| T161 | Dodawanie poza maksimum: drugie potwierdzenie w oknie dodawania; bez kandydatów do wymiany tylko koszt |
| T162 | Pytanie o przeniesienie analizy sobotniej raz, w pierwszym miejscu; „zaplanuj na dzień” zeruje licznik przeniesień (licznik bez zerowania według T312) |
| T163 | Godziny podwójne i nieistniejące przy zmianie czasu; bezczynność względem wszystkich komputerów |
| T164 | Komputer bez obecności i użycia od przed początku dnia oczekiwany przy zamrażaniu najwyżej 24 h; „Zajęcia skończyły się wcześniej?” w dniu zjazdu; wyłączenie energii nie kończy „mniej pytań” (laptop na zajęciach według D224) |
| T165 | Rytuał z gotowym wierszem o używaniu komputera poza blokami po końcu pracy i w „Odcinam się”; w „Stronie B” czas używania komputera po końcu pracy, projekty i ostatnie użycie po porze snu (w rytuale bez liczby według D197) |
| T166 | Przykłady z założeniami dopisanymi wprost (koniec wykładu, koniec trybu sesji, przerwa na kolację, chwila potwierdzenia) i z wariantem ponownego otwarcia pracy |
| T167 | Doprecyzowania: przełączenie najwyżej raz na minutę, remis według Twojej listy sposobów, przypomnienia i woda w macierzy, przerwa 15 min |
| T168 | Twardy koniec mija tylko, gdy był przed nami, a teraz żadna chwila nie wystarcza; prognoza bez miejsca przy liczeniu to ostrzeżenie planu; odpoczynek w chwili twardego końca przesuwa go razem z sobą; minięty wygrywa z brakującą częścią 0 (kiedy mija: zastąpione przez T212 i T249) |
| T169 | „Blok pracy” w regułach granicy, końca pracy, maksimum, prognozy i dnia bez pracy to blok bez opcji „nie przerywa regeneracji” |
| T170 | Pierwszy koniec pracy: chwila potwierdzona (kliknięcie, „Tak”, „Odcinam się”, rytuał, przełączenie) albo koniec bloku bez bloków pracy, które mogą się zacząć; blok elastyczny po 15 min bez startu się nie liczy; koniec z blokiem stałym pracy w planie to przerwa; czas między końcem a powrotem pracy zostaje regeneracją (reguła 15 min według T216, potwierdzenia według T217) |
| T171 | „Koniec pracy” przy bloku stałym pracy w planie przed drugą zmianą: pytanie „Odwołaj”, bez odwołania przerwa, a start bloku stałego nie otwiera pracy; bez pytania o drugą zmianę i bloki „nie przerywa regeneracji” |
| T172 | Minimum po przełączeniu: większa z wartości minimum sprzed przełączenia albo mniejsza z minimum dnia regeneracyjnego i regeneracji możliwej do zebrania, policzonej raz funkcją twardego końca; prośby pomniejszają wynik; koniec pracy przy przełączeniu to rzeczywisty koniec; biegnący blok elastyczny przesuwa maksimum do swojego planowanego końca |
| T173 | Po końcu bloku stałego przerwany blok elastyczny czeka jako następny i wznawia go „Dalej” albo start |
| T174 | Blokada usypiania sesji na komputerze prowadzącym w chwili startu (ze zdarzenia startu) i na każdym, który poprowadzi w czasie sesji; „Odcinam się” obejmuje sesję w tle i drugą zmianę (także komputery z obecnością według T263, ekran według T281; „Odcinam się” kończy sesję według D206) |
| T175 | „Pozycja nadal otwarta?”: koniec po 90 min bez odpowiedzi; planowany koniec obejmuje potwierdzone „Przedłuż”; po automatycznym końcu bloku sesji blokada i zwarty pasek do 30 min bez użycia, z „Przywróć”; bloki zakotwiczone od chwili automatycznego końca (zastąpione przez T259: czekają; pytania o pozycję usunięte przez D187) |
| T176 | Reakcja na rezerwę: 10 min od późniejszej z chwil, zmiana formy nie przerywa; cisza nocna i ikona w „mniej pytań” nie odbierają nagrody; przy bloku sprzed pierwszego użycia liczy się chwila tego użycia |
| T177 | Zwarty pasek: „Mniej pytań” i „Jest lepiej” w „⋯”; stałe miejsce pytań bloku; szerokość mniejsza z 480 DIP razy skala albo obszaru roboczego minus 16 DIP |
| T178 | Dzień bez pracy: dodany blok nie otwiera pracy ponownie, a koniec po nim potwierdza się sam w granicy |
| T179 | Przykład dnia: przeliczenie twardego końca o 20:00 i jego przesuwanie z porą snu; komunikat także przy bloku kończącym się w minucie twardego końca; dzienne projekty kończą się przed blokiem stałym tylko przed końcem pracy |
| T180 | Przypomnienia poza ciszą nocną; jednostka DIP; adnotacje D75, D152, T59, T100 |
| T181 | Bufory po końcu pracy odnawiają energię jak „gra, film”; sygnały działają poza ciszą nocną |
| T182 | Znacznik wariantów po 2 min bez reakcji przy 0; rutyna przesuwa się o różnicę pobudek, w dniu bez bloków stałych wszystkie bloki elastyczne; pobudka ustawiona ręcznie wygrywa z przesunięciem o 1 h |
| T183 | RunOnce z „!” i strażnikiem wersji, usuwany przez udany instalator; aplikacja zamyka się w czasie pracy strażnika; potwierdzenie instalacji na każdej ścieżce; dwie ścieżki CI symulowane (zamykanie i warunek wersji zastąpione przez T231 i T232, potem przez T266) |
| T184 | Tylko gra Direct3D na pełnym ekranie oznacza niewidoczny widget i wstrzymuje „zawsze na wierzchu”; pozostałe stany pełnego ekranu wstrzymują tylko nocną instalację (zastępuje część T127) (zastąpione przez D229; stan powiadomień decyduje o ponownym wysłaniu powiadomień i nocnej instalacji według T340) |
| T185 | Pomocnik jako mały program C# z CI: stan powiadomień, OneDrive, przypięcie, okno instalacji; ponawianie z coraz dłuższą przerwą i stan „niedostępny” (zastępuje pomocnika PowerShell z T127 i T129; blokada usypiania i tryby JSON według T301) |
| T186 | Działania zależne od odpowiedzi zapisuje tylko prowadzący, z podstawą; Twoje zdarzenie je unieważnia; komputer nieustalony pokazuje dzień i startuje bloki stałe, a zapisuje je po ustaleniu |
| T187 | Odcinki klasyfikacji z jawnym zakresem; minuta zapisana dopiero po zdarzeniach wszystkich świeżych komputerów; przy sprzeczności wygrywa nowszy stan wiedzy (zastąpione przez T220) |
| T188 | Kolejka edycji jako zmiany pól scalane trójstronnie; usunięcie gdzie indziej to pytanie; edycja dnia zamrożonego w międzyczasie to korekta |
| T189 | Prowadzenie: zmiana pola „ostatnia obecność”, 60 s histerezy, komputer ze starszymi regułami nie prowadzi (zmienione przez D163 i T218) |
| T190 | Proces główny bez blokad dłuższych niż ok. 50 ms; nadrabianie, zamrażanie, ZIP i CSV w procesie pomocniczym |
| T191 | Minimalne okno ograniczone do obszaru roboczego; E2E na 1280×672 |
| T192 | Reguły OneDrive tylko dla folderu w OneDrive; sprawdzanie co 10 s w stanie nieustalonym; przypięcie folderu, days, log i pliki tylko w chmurze |
| T193 | Plan liczy ręczne sprawdzenia i ponowienia CI; jedno automatyczne ponowienie z dziennikiem niestabilnych testów |
| T194 | Plik nieczytelny nie jest ani uszkodzony, ani pusty; skrócony log czytany od początku; czasy modyfikacji tylko na różność; pula wątków z FI |
| T195 | Widget między monitorami: położenie, potem rozmiar; monitor po nazwie i granicach; zmienna RD\_\* wyłącza ochronę przed nagrywaniem w testach; ograniczenie pulpitów wirtualnych opisane, gdy próba E0 się nie uda |
| T196 | Wektory testowe świąt w horyzoncie 3 lat |
| T197 | Data bez roku to najbliższa przyszła; pola całkowite odrzucają ułamki |
| T198 | Wygaszacz jak blokada; identyfikator Windows przeciw podwojonym identyfikatorom; wznowienie dźwięku przed każdym odtworzeniem |
| T199 | Wstępna nadgodzina nie przesuwa pory snu i nie mija twardego końca; znika z pełnym przeliczeniem |
| T200 | Plan poranny po automatycznym zatwierdzeniu przesuwa granicę najwyżej do prognozy bloków z planu; bloki dodane później z propozycją wymiany |
| T201 | Pierwsze użycie komputera po co najmniej 3 h bez użycia; ta sama definicja w oknie korekty (zastąpione przez T213) |
| T202 | Prośba trwająca przez twardy koniec dzielona w tej chwili; biegnąca „zrobione teraz” w prognozie kończona teraz |
| T203 | Zmiana przesuwająca porę snu na mniej niż 30 min od teraz: linia z „Cofnij”, 15 min na pełne przywrócenie |
| T204 | „Odcinam się” parkuje elastyczne bloki pracy dnia; start bloku z okna głównego pyta „Wracam i zaczynam?” (parkowanie usunięte przez D198) |
| T205 | „Przesunąć drugą zmianę na teraz?” (zastąpione przez T271), pytanie o przekroczenie w trakcie bloku i propozycja „mniej pytań” cicho w pasku w trybach ciszy |
| T206 | Oznaczenie drugiej zmiany tylko dla bloków zakotwiczonych z szablonu albo sprzed zatwierdzenia granicy (rozszerzone przez T292 i T299) |
| T207 | „Dalej?” ostatniego bloku pracy z „Koniec pracy”; „Koniec pracy?” także po 15 min bez startu następnego bloku; „Jeszcze pracuję” zaczyna blok „Inne obowiązki” (zmienione przez D165 i T215) |
| T208 | Pasek zjazdu raz na blok, z „Nie” i osobnymi słowami dla dojazdu |
| T209 | „Przedłuż” po automatycznym końcu bloku stałego w czasie trybu sesji; bezczynność w nadgodzinie wygrywa z nieobecnością do 30 min (do 30 min po planowanym końcu według D227) |
| T210 | Pytanie przy skróconej sesji; znaczek wyciszenia na komputerze nagrywającym; dni bez obecności sprzed E6 „jak zapisano”; dzień instalacji E7 poza grą; zostawione bloki bez ostrzeżenia o budżecie |
| T211 | Kategoria „Projekty” dostępna także przy wyłączonym module projektów |
| T212 | Twardy koniec mija tylko, gdy zegar dojdzie do wyliczonego twardego końca bez odpoczynku; przy braku miejsca w regułach próśb i komunikatu twardym końcem jest teraz; prognoza pory snu z minutami już potwierdzonymi; po minięciu twardym końcem jest chwila minięcia (zastępuje część T82 i T168; czas wstępnego odpoczynku według D175) |
| T213 | Pierwsze użycie komputera po najpóźniejszej z chwil: koniec ostatniej przerwy w użyciu co najmniej 3 h zaczętej przed pobudką, godzina 1 h przed pobudką, koniec bloku poprzedniego dnia przez 04:00 (zastępuje T201, doprecyzowuje T155) |
| T214 | Czas do wyjaśnienia od zapisanego końca bloku, bez zmiany energii; odpowiedź klasyfikuje minuty zwykłymi regułami; dla twardego końca wstępnie czas bez bloku; odpowiedzi także w porannym wierszu (przy „Koniec pracy” i ✓ według T261); kalibracja tylko po „praca” albo „projekt”; dotyczy też bloku sesji po pytaniach o pozycję, którego minuty po końcu przestają być przedłużeniem (pytania o pozycję usunięte przez D187; tylko po pracy i sesji według T251; „Odcinam się” i przełączenie według T273) (także po projekcie według D238, granica według D243) (dla twardego końca nie jest regeneracją według D250 i T351) (po bloku pracy według D262 i D265) (odpowiedź tylko na minuty od powrotu według T383) (kalibracja po wyborze klasy, także „Pracowałem do …” i „Projekt do …”, nie po ✓, według T383) |
| T215 | „Koniec pracy?”: po ostatnim bloku pracy albo 15 min po niezaczętym następnym, nigdy przed pierwszym blokiem pracy; „Tak” jak przycisk; „Przerwa” i „Pracuję” znoszą koniec wyliczony z reguły 15 min; bez odpowiedzi do nocy do rytuału (realizuje D165; „Przerwa” odkłada, a „Pracuję” znosi od kliknięcia według T250, T260 i T261) |
| T216 | Reguła 15 min liczona od początku przesuniętego rzeczywistym końcem poprzednika; w prognozie blok najwcześniej teraz; blok zapauzowany przez blok stały liczy od końca bloku stałego |
| T217 | Przerwa przy bloku stałym pracy w planie dotyczy każdego potwierdzenia; „Odwołaj” potwierdza koniec z chwili kliknięcia; pytanie także w trybach ciszy, znika przy starcie bloku stałego; jego koniec bez innej pracy jest potwierdzonym końcem pracy (blok niezaczęty do planowanego końca odwołany według T262) |
| T218 | Prowadzący oddaje prowadzenie sam po 150 s bez obecności przy nim; zaległe pytanie nowy prowadzący zadaje od razu z tym samym identyfikatorem; „Zainstaluj teraz” zawsze w zasobniku przy starszych regułach (realizuje D163) |
| T219 | Instalacja na kolejnych komputerach: pierwszy według „instaluję wersję X”, losowo 0–30 min, remis według identyfikatora; 24 h zegarowo od pierwszego uruchomienia na innym komputerze; awaria wstrzymuje; najnowsze wydanie spełniające warunek; nowoczesny tryb wstrzymania: instalacja po blokadzie |
| T220 | Klasyfikacja minut: zapis po obecności każdego świeżego komputera po minucie z widocznym ostatnim zdarzeniem; stan wiedzy jako ostatnie zdarzenie każdego komputera; przy nieporównywalnych prowadzący liczy od nowa; odcinki do zastąpienia do zamrożenia (zastępuje część T187) |
| T221 | Działania automatyczne o tym samym identyfikatorze i innej treści: wygrywa mniejszy zegar logiczny; unieważnia je Twoje zdarzenie z czasem najpóźniej 5 min po działaniu (najpierw wersja reguł według T247) |
| T222 | Propozycja „mniej pytań” raz dziennie na rodzaj sygnału, nigdy przy działającym trybie, jedna naraz, znika po 15 min; po check-inie tylko w check-inie (łączenie sygnałów według T265) |
| T223 | „Odcinam się”: opóźnienie granicy względem prognozy sprzed kliknięcia, „Przywróć plan” w podsumowaniu; w zasobniku „Pozycja otwarta · nie usypiaj 60 min” i „Prośba ▸” („Przywróć plan” usunięte przez D198, „Nie usypiaj 60 min” przez T299) |
| T224 | Blok zakotwiczony nie zaczyna się sam po maksimum, po porze snu ani bez obecności od 10 min; czeka jako „Zacznij · Zaparkuj” (po automatycznym końcu zawsze, T259; zastąpione przez D194: zawsze czekają) |
| T225 | Skrócona sesja nie skraca drugiej zmiany; pytanie przed świętem z godziną zamknięcia rynku |
| T226 | Blok stały czekający za regeneracją: tryb sesji i zajęć według planu, koniec regeneracji uruchamia czekający blok stały (blokada według T254 i T263, po planowanym końcu odwołany według T275; sesje według T306) |
| T227 | Minuty po maksimum przy pierwszym potwierdzeniu są przekroczeniem od razu; pytanie w pasku to tylko ostrzeżenie |
| T228 | Komunikat rezerwy liczy się jako pokazany tylko wtedy, gdy pojawił się jako komunikat w chwili zejścia; ikona, „Jest lepiej” i późniejsze pokazanie nie odbierają nagrody (pokazany = na komputerze z obecnością w ostatnich 2 min, T275, T284 i T292) (zobaczenie według T333, 60 min od pierwszego zobaczenia według D241) |
| T229 | „Cicho” znaczy bez okna; dźwięk pytań biegnącego bloku gra też w trybie sesji i w ciszy nocnej, nigdy w „mniej pytań”; edycja przywracająca wartość w 15 min działa jak „Cofnij”; pytania z ciszy nocnej o 04:00 do rytuału; ogon bloku sesji najwyżej 60 min i do pory snu (ogon usunięty przez D187) |
| T230 | Dzień bez pracy: kolejny blok pracy po końcu pierwszego dodanego otwiera pracę ponownie |
| T231 | Instalacja z kopii pomocnika, strażnika i instalatora w danych aplikacji; pomocnik instalacji odłączony; mutex strażnika, limit 10 min, „Uruchom mimo to” zamiast cichego zamknięcia aplikacji (zastąpione przez T238) |
| T232 | Ścieżka z FI przy niedostępnym pomocniku; pomocnik na .NET Framework 4.8, UTF-8 i JSON, w CI podmieniony; RunOnce: wersja starsza niż X według DisplayVersion, strażnik działa tak samo przy każdym uruchomieniu, polecenie poniżej 260 znaków, pierwszeństwo przed autostartem, brak instalatora (RunOnce zastąpione przez T239; start i wersja według T266, T267, T276 i T277; .NET według T278) |
| T233 | Błąd listy plików = nieznane; własny log porównywany z dziennikiem co 15 s; identyfikator komputera w osobnym pliku i „Zapomnij komputer”; kolejka z wartościami bazowymi pól; numer formatu lokalnych magazynów |
| T234 | Proces pomocniczy tylko liczy, z limitem czasu i ponownym startem; obserwator odświeża tylko dotknięty podfolder; zamknięcie systemu na zdarzenie końca sesji Windows, zapis asynchroniczny (zapis zastąpiony przez T241) |
| T235 | OneDrive według UserFolder kont osobistego i firmowych; przypięcie sprawdza pomocnik bez pobierania plików; „Zawsze przechowuj” poza backups/; powiadomienia z aktywacją regulatedday:// |
| T236 | E2E 1280×672 przez zmienną RD\_\*; rundy CI na Windows w E0; ręczne sprawdzenie przerwanej instalacji z wylogowaniem; D162 i OneDrive w E4a; zachowania OneDrive w symulatorze E1 |
| T237 | Doprecyzowania: wyjątki startu bloku stałego, nagroda za regenerację od pierwszego końca pracy, nieobecność według progu z macierzy, „Jest lepiej” w widgecie i pasku, prośba kończona przy najbliższym użyciu (według T284 po 2 min bez wejścia), DIP w E0, blokada usypiania do końca bloku z potwierdzonym „Przedłuż” |
| T238 | Aplikacja nigdy nie czeka w folderze instalacji: plik przekazania i wyjście w 1 s przed blokadą jednej kopii; ikona „Trwa aktualizacja” należy do strażnika; „Uruchom mimo to” przerywa instalator; każda gałąź strażnika kończy się startem aplikacji (zastępuje część T231; sprawdzanie przy starcie i naprawa według T266 i T267) |
| T239 | Strażnik we wpisie Run użytkownika do zainstalowania co najmniej X zamiast RunOnce; brak wpisu deinstalacji = brak instalacji; brak instalatora = okno strażnika z odnośnikiem; instalator jednym kliknięciem tylko dla użytkownika, bez wyboru folderu (zastępuje część T232; koniec strażnika i warunek „zainstalowano” według T266) |
| T240 | Limity czasu instalacji w czasie czuwania komputera; przerwanie przez obiekt zadania; żądanie zasilania sprawdzane w E4a |
| T241 | Zamknięcie systemu: jedna linia zapisana synchronicznie bez fsync na zapytanie o koniec i koniec sesji; awaria tylko bez zapisu zamknięcia i bez ponownego startu systemu (zastępuje zapis z T234; definicja awarii zastąpiona przez T268) |
| T242 | Obecność z 10 ostatnimi wersjami; lista wydań bez szkiców, wersji testowych i niekompletnych wydań, z If-None-Match; wersja z awarią nie jest najnowszą; komputer z nieznanymi zdarzeniami timera instaluje bez czekania 24 h |
| T243 | Oceny zamrożonych dni w pliku pochodnym grades/RRRR/\<komputer>.jsonl i lokalnej pamięci podręcznej (szczegóły w E1) |
| T244 | Zdarzenie obserwatora bez nazwy pliku = pełne skanowanie w procesie pomocniczym; proces pomocniczy zapisuje tylko własne pliki wynikowe, przez plik tymczasowy; mutex sprawdzany przez pomocnika do 2 s (zastąpione przez T267) |
| T245 | Pomocnik budowany w jednym pliku budowania kompilatorem .NET Framework; samotest prawdziwego pomocnika w CI na Windows i E2E z prawdziwym pomocnikiem |
| T246 | Świeża obecność = plik odświeżony w 10 min; prowadzenie według obecności przy komputerze w 10 min (D171); prowadzący oddaje sam, nowy przejmuje po wskazaniu w obecności poprzedniego; pierwszy prowadzący z nowszymi regułami liczy otwarte dni od nowa |
| T247 | Pierwszeństwo zapisów: wersja reguł, potem stan wiedzy, potem zegar logiczny; starsza wersja przestaje pytać tylko o blok z nieznanym zdarzeniem; nowe zdarzenia mają zapis zastępczy |
| T248 | Prognoza pory snu: potwierdzone minuty liczone po kolei; lista potwierdzeń; nowy opis kroku 21:00 w przykładzie dnia |
| T249 | Twardy koniec nie mija przy prośbie, wraca, gdy reguła 15 min zaliczy czas do regeneracji (powrót zastąpiony przez D175); komunikat w stanie bez miejsca przed pierwszym końcem pracy według prognozowanego końca pracy |
| T250 | „Koniec pracy?”: „sam” = po dwóch pytaniach bez odpowiedzi; po bloku stałym w chwili końca albo po trybie sesji; po „Dalej” tylko reguła 15 min; „Pracuję” z kosztem i drugim kliknięciem w pasku, „Dalej?” z „Przedłuż +30 · Koniec pracy”; „Przerwa” odkłada regułę 15 min najmniej o 60 min; poranne „Koniec pracy o … ✓” (start po granicy według T260, „Przerwa” i ✓ według T261) (także po końcu progiem bezczynności, D231) („sam” także koniec progiem bezczynności i w chwili odejścia bez odpowiedzi albo po odpowiedzi, która tylko nazywa nieobecność według T383 i T386) |
| T251 | Czas do wyjaśnienia tylko po pracy i sesji (D172; sesja według D193); przerwa na wszystkich komputerach; odpowiedź nie zmienia energii; trafność nigdy, kalibracja tylko przy odpowiedzi klasą bloku; „praca” po granicy jak przedłużenie (D174) (także po projekcie według D238, granica według D243) |
| T252 | Bloki zakotwiczone po automatycznym końcu czekają; druga zmiana bez sprawdzania maksimum; obecność po bloku pasywnym; „Zacznij” od kliknięcia; parkowanie o porze snu; bez „Koniec pracy?” w czasie czekania (doprecyzowane przez T259; „Zacznij” po granicy według T271 i T280; zawsze czekają według D194; „Koniec pracy?” według T308) |
| T253 | „Odcinam się” bez biegnącej pracy potwierdza koniec ostatniego bloku pracy; blok stały „do potwierdzenia” przy zamrożeniu = odwołany (od planowanego końca według T262); prośba z zasobnika kończy się po 15 min albo przy najbliższym użyciu (po 2 min bez wejścia według T284) (prośba w „Odcinam się” z „Koniec prośby” według D245) |
| T254 | Blok stały za regeneracją: blokada usypiania według planu, po minięciu planowanego końca już się nie zaczyna (bez blokady ekranu według T263; sesje według T306) |
| T255 | Zjazd stacjonarny bez późnego wstania i bez zależności od pierwszego użycia; pierwsze użycie przesunięte później liczy się raz od nowa, bez nowych pytań (propozycja późnego wstania według T265) |
| T256 | Doprecyzowania: tabela nagród i przykład energii według T228, 60 min od pierwszego pokazania, potwierdzenia końca pracy w regulaminie, tabela trybów ciszy, gra wyłączona i włączona tego samego dnia, propozycja przerwy znika po sesji bez dalszej pracy, kolejna propozycja „mniej pytań” czeka (zastąpione przez T265), adnotacje rejestru (od zejścia do 60 min po pierwszym zobaczeniu według D241 i D244) |
| T257 | Pula pomniejszona też o potwierdzoną albo prognozowaną pracę w oknie poza planowanym czasem drugiej zmiany; pula pusta = 0 albo mniej; prognoza pory snu liczy pulę na początku każdej minuty |
| T258 | Próg 30 min nagrody za regenerację według minimum typu dnia przed ograniczeniami z D173 i D178; wymagane minimum po prośbach najmniej 0 |
| T259 | Bloki zakotwiczone po automatycznym końcu (dwa pytania; pytania o pozycję usunięte przez D187) zawsze czekają; po każdym innym końcu, także bloku stałego o czasie, według maksimum, pory snu i obecności (zastąpione przez D194: zawsze czekają) |
| T260 | Start pracy po granicy (Start, „Zacznij”, „Dalej” do następnego bloku, „Pracuję”, wznowienie): koszt w pasku po pierwszym kliknięciu, start po drugim w 10 s, po maksimum to samo kliknięcie jako oba potwierdzenia; „Pracuję” znosi regułę 15 min od startu bloku, regeneracja policzona wcześniej zostaje (rozszerzone przez T271) |
| T261 | „Koniec pracy” i poranne ✓ przy czasie do wyjaśnienia odpowiadają „odpoczynek”, z „Pracowałem do …”; „Koniec pracy?” 15 min po „Dalej” ostatniego bloku pracy; koniec odłożenia po „Przerwa” ustalony przy kliknięciu (kliknięcie + 60 min albo planowany koniec pracy) (✓ wiersza zbiorczego tak samo według D249) (czasu po projekcie nie zmienia według D254) |
| T262 | Blok stały niezaczęty albo w całości niepotwierdzony do planowanego końca liczy się od tej chwili jak odwołany, a potwierdzenie go przywraca; przy zamrożeniu z bloku potwierdzonego w części liczy się tylko potwierdzona część |
| T263 | Blokada usypiania przy regeneracji przed blokiem stałym i w „Odcinam się” bez blokady wygaszania ekranu (poza nagrywającym według D184); blokada sesji także na komputerach z obecnością w czasie bloku |
| T264 | Komputer ze starszymi regułami przejmuje prowadzenie też po oddaniu przez nowszy; pytanie prowadzącego niewidziane 2 min cicho na komputerze z obecnością; dźwięk tylko przy obecności w 2 min; bez OneDrive prowadzenie według lokalnej chwili ostatniej widzianej zmiany, po 10 min z notatką (dźwięk i prowadzący bez OneDrive według T274) (kopia według obecności, T333) |
| T265 | Prośba w trybie ciszy kończy się najpóźniej po 60 min, o porze snu albo z końcem trybu; sygnały „mniej pytań” w 60 min łączone; propozycja późnego wstania po przesunięciu pierwszego użycia, jeśli się nie pokazała (nieaktualne od D488 – późne wstanie nie zależy od pierwszego użycia); bloki zaparkowane przez „Odcinam się” w propozycji granicy (parkowanie usunięte przez D198) (prośby w każdym trybie według T335 i T339) |
| T266 | Instalacja: plik zadania ze stanem, manifest plików z SHA-256, „zainstalowano X” = DisplayVersion i zgodność z manifestem; strażnik usuwa się sam, odkłada przy sesji i zajęciach, naprawia, przestaje po 2 próbach; deinstalator usuwa strażnika i update; instalator bez --force-run w obiekcie zadania; stały nsis.guid (zastępuje części T238, T239; zakończenie i strażnik według T277) |
| T267 | Start aplikacji: odczyt pliku zadania bez pomocnika i bez opóźnienia, guard.lock z sygnałem życia co 5 s, plik przekazania z argumentami startu, porzucony mutex wolny, zgodność wersji z manifestem; limity 10 min i 180 s (zastępuje sprawdzanie mutexu z T244; guard.lock i zawieszony strażnik według T276) |
| T268 | Awaria: brak ważnego zapisu zamknięcia w tej samej sesji logowania (ulotny klucz rejestru) albo nowy zrzut procesu głównego; zapis zamknięcia nieważny, gdy po nim jest znacznik życia; zdarzenia końca sesji w każdym oknie, okno widgetu nigdy nie jest niszczone (zastępuje definicję z T241; zrzuty i instalator według T278) |
| T269 | Pomocnik w C# 5, w CI na Linuksie Roslyn z -langversion:5, czas czuwania z QueryUnbiasedInterruptTime; najwyżej jedno pełne skanowanie naraz i jedno czekające; grades w tabeli plików; dwie oceny według wersji reguł; instalacja bez czekania tylko wydania bez awarii (czas czuwania z tyknięć 1 s według T331) |
| T270 | Plan: E0 na xhigh i co najmniej 6 rund CI na Windows (15 według T279), ścieżki CI z zablokowanym plikiem, ręczną deinstalacją i „Uruchom mimo to” w czasie kopiowania; testy zasad instalacji na kolejnych komputerach w symulatorze E4a |
| T271 | Jedno potwierdzenie przedłużenia = drugie kliknięcie w pasku dla każdego działania tworzącego minuty po granicy (start, wznowienie, „Przedłuż”, pozycja otwarta, wcześniejsza druga zmiana z „Przesuń na teraz”); automatyczne starty i wznowienia czekają jako „Zacznij/Wznów · Zaparkuj”; minuty potwierdzone przy dodaniu albo „Przedłuż” bez drugiego pytania; tryb ciszy i układ paska bez zmian między kliknięciami; prognoza pory snu z planowaną długością; odpowiedzi po fakcie nie przesuwają pory snu (rozszerza T260, zastępuje pytanie z T156 i T205; kryterium według T280, pozycja usunięta przez D187) |
| T272 | Bloki biegnące i zostawione przy zmianie typu przesuwają granicę najwyżej do granicy i maksimum sprzed przełączenia; przełączenie na późniejsze maksimum według D179 i D180, nie wcześniej niż chwila zmiany, nie dalej niż granica tego typu z tego dnia, przed zatwierdzeniem jako propozycja; kalibracja według ostatniej migawki (ograniczenie tylko przy wcześniejszym albo tym samym maksimum według T283) |
| T273 | „Odcinam się” i przełączenie na dzień regeneracyjny odpowiadają na czas do wyjaśnienia „odpoczynek”; reguły skrócenia wieczoru (D178) przy każdej zmianie, także typu i ustawień od dziś; pierwsze użycie nie wcześniej niż 04:00 (nagroda według najmniejszej wartości, T284) (czasu po projekcie nie zmieniają według D254) |
| T274 | Dźwięk na komputerze z najnowszą obecnością, blok pasywny na odblokowanym komputerze jak obecność; cicha kopia pytania jako wyjątek od „pyta tylko prowadzący”; bez OneDrive prowadzący zostaje, przejęcie z obecnością w 150 s; ekran przy blokadzie tylko na komputerze z najnowszą obecnością od pierwszego użycia, w „Odcinam się” nigdy (dźwięk i ekran zastąpione przez T281) |
| T275 | Blok pasywny bez obecności w całości „do potwierdzenia” (D182); po bloku pasywnym blok zakotwiczony wymaga obecności w jego ostatnich 30 min; blok stały po planowanym końcu odwołany razem z zakotwiczonymi, z „Przywróć”; prośba w ciszy kończy się z końcem „mniej pytań”; komunikat rezerwy pokazany na komputerze z obecnością; D176 w obu częściach statusu; energia włączona w ciągu dnia bez komunikatu rezerwy (blok bez obecności według T282) (komunikat rezerwy według T333 i D241) (prośby w trybach ciszy według T335, T339 i T352) |
| T276 | Start aplikacji przy zadaniu: guard.lock do zapisu z odczytem dla innych, {pid, sygnał} z głównej pętli, sprawdzenie w kilka ms; zawieszony strażnik zamykany; 5 s na start strażnika, inaczej „nieudane” i zwykły start z banerem; numer formatu pliku zadania; handover.jsonl; widoczne okno bez fokusu przy starcie z ręki (zastępuje część T267; 60 s i właściciel instalatora według T285; dwa odczyty w odstępie 6 s według T309) |
| T277 | Zakończenie zadania: wersja wyższa niż X bez manifestu, X tylko przy „zakończono” po sprawdzeniu; rozmiary zawsze, SHA-256 raz po instalacji, manifest z win-unpacked; „nieudane” wstrzymuje automatyczną instalację X; plik planu na 7 dni; okna strażnika bez fokusu, w sesji tylko w zasobniku, żądanie ekranu do końca sesji; deinstalator zamyka strażnika; ponowny odczyt zadania przed każdym krokiem; instalator wstrzymany do przypisania do obiektu zadania; procesy odłączone; sprzątanie update (zastępuje część T266; sprzątanie według T285, ekran według T281 i T309) |
| T278 | Awaria: zrzut tylko procesu głównego (process\_type „browser”), ulotny klucz z identyfikatorem uruchomienia i LogonId, zamknięcie w Menedżerze zadań jest awarią (D181), zamknięcia przez instalator nie (znacznik z customInit, zapis zamknięcia przed instalatorem); pomocnik na .NET 4 bez wymagania 4.8; zamrażanie według najnowszej wersji bez awarii (zastępuje część T268; znacznik instalatora według T286) |
| T279 | Plan: co najmniej 15 rund CI na Windows, nowe ścieżki CI (brak i zawieszenie strażnika, X+1 przy zadaniu X, ręczny instalator, zrzuty renderera i GPU), ręczne sprawdzenia E4a (szybkie uruchamianie, wylogowanie, Menedżer zadań, ręczny instalator), test mieszczenia najdłuższych tekstów paska; adnotacje rejestru |
| T280 | Jedno kryterium drugiego kliknięcia: niepotwierdzone minuty po granicy, także przy starcie przed granicą z planem za nią; potwierdzone = „Dodaj bez wymiany”, „Przedłuż”, start dwoma kliknięciami do planowanej długości; „Przedłuż” z gotowymi długościami (kroki według T289); koszt przy pustej puli „pora snu +N min”; pierwsze kliknięcie bez drugiego nie kończy trybu sesji i nie jest reakcją („Nie przedłużono · Przedłuż”); blok stały zawsze o czasie, niepotwierdzone minuty wstępnie z „Potwierdź”; odpowiedzi po fakcie bez drugiego kliknięcia; linie czekające z „Koniec pracy” i bez „Koniec pracy?”, parkowanie o porze snu, zaparkowany blok zakotwiczony do rytuału (rozszerza T271; „Koniec pracy?” według T308) |
| T281 | Dźwięk spośród nieuśpionych komputerów na tym z najnowszą obecnością, nigdy na nagrywającym w czasie wykładu; blok pasywny jako obecność tylko na komputerze z jego blokadą; remis = prowadzący; dźwięk pytania tam, gdzie pytanie widać; obecność ze stanem blokady ekranu; ekran przy obecności od 30 min przed blokiem, na nagrywającym przez cały wykład (D184); sesja trzyma ekran bez automatycznej blokady (D186); strażnik trzyma ekran tylko do startu aplikacji (zastępuje część T274 i T277; ekran sesji według D188, dźwięk pytania według T291; ekran według D211 i T309) |
| T282 | Blok pasywny bez obecności (D182) do rytuału liczy się jak zaplanowany, bloki zakotwiczone czekają, „Zacznij” potwierdza; bez potwierdzenia przy zamrożeniu odwołany; pytanie po powrocie z regeneracji „poza komputerem” cicho także w trybie sesji, „skończył się o …” uruchamia czekający blok stały (bez sesji, według T306) |
| T283 | Przełączenie na późniejsze maksimum: oferta także z blokami zakotwiczonymi i trwającą sesją od teraz; zamknięcie bez wyboru nic nie dodaje (D185), panel zamyka się po 15 min; migawka i granica od wyboru; biegnące bloki w nowej propozycji; bloki dodane później tego dnia przeliczają granicę bez kosztu; ograniczenie z T272 tylko przy wcześniejszym albo tym samym maksimum |
| T284 | Nagroda po każdym skróceniu wieczoru według najmniejszej regeneracji możliwej do zebrania; przełączenie na regeneracyjny kończy czas do wyjaśnienia; energia po ponownym włączeniu od ostatniego check-inu, bez znacznika wariantów; komunikat rezerwy pokazany przy obecności w 2 min; cisza nocna pokazuje „Cofnij” i „Przywróć” z 15 min; prośba w ciszy kończy się przy użyciu po 2 min bez wejścia; wyłączenie modułu próśb kończy prośbę; blok dopisany po fakcie w dniu bez pracy z własną propozycją granicy; „Przesuń na teraz” zaczyna drugą zmianę (komunikat rezerwy według T333 i D241) |
| T285 | Sprzątanie update po blokadzie jednej kopii, tylko wersji nie nowszych, bez zadania i bez zajętego guard.lock; pobrane wydanie w update\\\<X>\\download; plik zadania przez plik tymczasowy; właściciel instalatora (strażnik albo pomocnik) trzyma mutex i guard.lock; czekanie na strażnika do 60 s, dopóki żyje; rozmiary plików przed zwykłym startem; awaria na niezgodnej instalacji nie liczy się; zawieszenie po dwóch odczytach w 10 s, sygnał między krokami i co 32 MB; StartupApproved; baner z „Spróbuj ponownie” (zastępuje część T276 i T277) |
| T286 | Znacznik instalatora w customCheckAppRunning, z czasem, tylko przy znalezionej aplikacji i w oknie znacznika życia; awaria po ważnym zapisie zamknięcia nie wstrzymuje innych komputerów; bez pomocnika zamknięcie w Menedżerze zadań nierozpoznawane (doprecyzowuje T278 i D181) |
| T287 | Lokalne formaty w 1.x tylko przez dopisywanie, zmiana nieodczytywalna dla starszej wersji w nowym pliku obok (np. journal.v2); kolejka edycji osobna dla każdego folderu |
| T288 | Plan: E0 buduje docelowe formaty i kod rozpoznawania awarii i pliku planu, E1 i E4a tylko dostarczają dane; E4a z około 4 rundami CI na Windows; ścieżki CI z otwarciem aplikacji w czasie instalacji przez pomocnika i z adnotacją prawdziwego zrzutu; długości „Przedłuż” w teście mieszczenia paska |
| T289 | Przedłużenie: kroki ±15 min przed drugim kliknięciem, każdy z nowym kosztem i 10 s; otwarcie długości, kroki i pierwsze kliknięcie bez drugiego nie są kliknięciem w widget ani reakcją, „Dalej” zawsze kończy blok; „Zacznij” od chwili startu (od kliknięcia według D194); blok stały nie czeka na potwierdzenie, jego niepotwierdzone minuty do rytuału, przy zamrożeniu jak przedłużenie, w tabeli trybów ciszy; cisza nocna pokazuje końcówkę sesji z 30 min (rozszerza T280) (tryb sesji według D227) |
| T290 | Ekran i usypianie: komputer nagrywający świeci także w „Odcinam się” i przy regeneracji przed blokiem stałym; blokadę usypiania trzyma pomocnik (zasilanie systemu i wykonanie), aplikacja tylko ekran, bez pomocnika całość aplikacja; E4a z powercfg /requests i na baterii; opis D186 „na zasilaniu z sieci”; linia baterii według D190 |
| T291 | Dźwięk: odblokowany ekran jako obecność tylko przy wyborze komputera do dźwięku; dźwięk pytania raz, w chwili zadania, na komputerze dźwięku, który wtedy od razu pokazuje cichą kopię, późniejsze kopie bez dźwięku; stan blokady w pliku obecności; tabela zadań komputerów (zastępuje część T281) |
| T292 | Dzień: minuty w czasie otwartego panelu przełączenia klasyfikowane przy wyborze; bloki dopisane po fakcie w kolejności czasu, sesje i druga zmiana dopisane po fakcie jak dodane w chwili startu; druga zmiana z panelu z oznaczeniem; panel oferuje też bloki zaparkowane wcześniejszym przełączeniem (według D179); energia bez check-inu „nieznana”; obecność w 2 min w obu częściach nagrody za rezerwę; blok pasywny niepotwierdzony w rytuale odwołany; „skończył się o …” nie wcześniej niż planowany start; linia prośby po wyłączeniu modułu; rytuał z nowymi wierszami (pokazany komunikat według T333 i D241) |
| T293 | Instalacja: aplikacja czeka na dowolnego strażnika z sygnałem nowszym niż jej start; strażnik czyści guard.lock i zapisuje swój proces z czasem startu, aplikacja sprawdza proces przed zamknięciem; pliki wspólne w C# przez MoveFileEx, odczyt z dzieleniem i ponowieniem; właściciel instalatora trzyma guard.lock do końca, plik „uruchomiono” poza update; okna strażnika bez aktywacji i bez okna błędu; testy CI dwóch strażników, 10 000 zapisów i okna na pierwszym planie (rozszerza T285) |
| T294 | Czasy między procesami w milisekundach UTC (NSIS bez czasu lokalnego), kultura niezmienna w pomocniku i strażniku, zadanie CI w strefie środkowoeuropejskiej i kulturze pl-PL, kompilacja pomocnika przeciw zestawom 4.7.2 |
| T295 | Autostart nigdy nie wraca sam: wpis aplikacji zapisywany tylko przy zmianie ustawienia albo ścieżki, z bieżącym stanem włączenia; wpis strażnika bez zmiany StartupApproved; test E3 z dwoma restartami (z D72) |
| T296 | Formaty lokalne: numer formatu w 1.x bez zmian, nieznane pola zachowywane na każdym poziomie (kod konfiguracji z FI zmieniony), nowsza wersja dopisuje wpisy starszej po identyfikatorach, bramka N → N−1 → zmiana ustawienia → N; zmiana folderu zapisuje zamknięcie w znaczniku starego; awaria w trakcie zamykania tylko w logu lokalnym (zastępuje część T287) |
| T297 | Sesja w Timerze: start po „Zacznij”, koniec przy ostatnim użyciu (wejściu według D210) po 30 min bez obecności, najpóźniej o planowanym końcu z potwierdzonym „Przedłuż”, kategoria „przy komputerze”; inny blok w czasie sesji liczy się raz; blok pasywny bez obecności (D182) i wstrzymany regeneracją (D189) tylko dla zajęć zdalnych; kliknięcie po planowanym końcu bloku stałego bez „Przedłuż” kończy go o planowanym końcu |
| T298 | Po D189 regeneracja kończy się wstecz o planowanym starcie bloku, z „Cofnij” i linią „Drzemka do 14:00 · popraw”, a jej pytanie przechodzi do rytuału; „skończył się o …” nie wcześniej niż planowany start |
| T299 | Bloki zakotwiczone zawsze czekają (D194); tylko sesje z warstwy sesji przesuwają maksimum, inny blok sesji dodany ręcznie to zwykła praca; panel przełączenia z kosztem zaparkowanych bloków i zaznaczeniem tylko bez kosztu, otwierany ponownie z „⋯” do końca dnia; „Nie usypiaj 60 min” usunięte; kategorie Analiza i Journaling osobno, opcja „po końcu pracy jak projekt”; kreator pyta, czy zajęcia zdalne to kontakt |
| T300 | Ciche linie: ogólne pytanie po powrocie z bloku „poza komputerem” we wszystkich trybach ciszy, „NY 14:00 · Zacznij · Odwołaj”, „Drzemka do 14:00 · popraw”; czas do wyjaśnienia tylko po bloku pracy; cisza nocna z końcówką sesji, dopóki trwa jej tryb; kroki ±15 min przy „Przedłuż”; kopia pytania od razu na komputerze dźwięku; „Potwierdź” bez wiersza przy bloku w całości do potwierdzenia (do 30 min po planowanym końcu według D227) (czas do wyjaśnienia także po projekcie według D238) |
| T301 | Blokada usypiania: stan wysyłany pomocnikowi przy jego starcie i co 15 s, z potwierdzeniem; bez potwierdzenia w 2 s blokadę trzyma aplikacja (przy ekranie tylko ekran); pomocnik bez stanu przez 30 s zwalnia wszystko; strażnik trzyma żądanie do potwierdzenia pomocnika, najwyżej 60 s; E4a zabija pomocnika w trakcie bloku; tryby strażnika z wierszem JSON zamiast tekstu narzędzi systemowych (reguła 30 s i potwierdzenie według T309) |
| T302 | Instalacja: licznik w sygnale zamiast porównania zegarów; czekanie na strażnika do zmiany licznika, koniec czekania przy wolnym guard.lock w dwóch próbach; pomocnik instalacji jako właściciel z tym samym protokołem; wyjątek uruchamia nowego strażnika, próba liczona przed startem instalatora; zamiana nazwy z semantyką POSIX, ponawianie tylko przy zajętym pliku; identyfikator próby w „uruchomiono wersję X”; testy CI ręcznego instalatora w strefie środkowoeuropejskiej, właściciela pomocnika i wyjątku w trakcie kopiowania (rozszerza T293 i T294; ponowne starty i mutex instalatora według T310) |
| T303 | Ekran przy sesji trzyma tylko komputer z najnowszą obecnością, a komputer z platformą, przy którym Cię nie ma, gaśnie według ustawień Windows i blokuje się według D220 (cofa D188 po D193, bo odblokowany ekran z platformą zostawałby bez nadzoru); blokada systemu także na komputerach z obecnością w 30 min przed startem; linia baterii także jako kopia na komputerze z obecnością, tylko dla laptopa z blokadą z powodu bloku (ekran tylko z wejściem w 10 min według D211) |
| T304 | Autostart: przełącznik w aplikacji zapisuje swój stan, zmiana ścieżki zachowuje bieżący; wpis strażnika pisze strażnik bez zmiany StartupApproved (rozszerza T295) |
| T305 | Plan dnia: przerwy bez bloku od 30 min w przykładzie dnia wyłączone, żeby liczby się zgadzały; rytuał bez liczby godzin przy komputerze (D197) |
| T306 | Sesja i blok z oznaczeniem drugiej zmiany nigdy nie czekają za regeneracją ani „Odcinam się” jako „do potwierdzenia”: „Zacznij · Odwołaj” do planowanego końca, także po drzemce i po „Wracam”; blokada usypiania od kliknięcia, tryb sesji od planowanego startu, dopóki czeka „Zacznij”, i po restarcie z pytaniem o przerwaną sesję; „Wstałeś później?” czeka w trybie sesji (zawęża T226, T254 i T282; tryb sesji po „Skończyłem” według D217) |
| T307 | Nauka, oglądanie wykładu i journaling jak projekt od pierwszego końca pracy, także z reguły 15 min, i w planie z oznaczeniem „po pracy” (D209); „Koniec pracy” i „Tak” ich nie parkują; blok zaczęty albo wznowiony po „Wracam” przed granicą jest pracą; oznaczenie drugiej zmiany wygrywa; komunikat twardego końca obejmuje je; w „Stronie B” osobno |
| T308 | Linia „Zacznij · Zaparkuj” z „Koniec pracy”; „Koniec pracy?” raz po „Zaparkuj” albo 15 min po pojawieniu się linii (także przy „Wznów · Zaparkuj”); reguła 15 min także dla bloków czekających w pasku; elastyczne bloki nigdy przed planowanym początkiem |
| T309 | Blokada usypiania do rzeczywistego końca bloku, bez 30 min po planowanym końcu; ekran tylko na komputerze z wejściem w ostatnich 10 min (D211); pomocnik w tle kończy się po 30 tyknięciach bez stanu (T318) (nie awaria, nie dotyczy pomocnika instalacji); strażnik trzyma żądania do potwierdzenia nazwanym mutexem pomocnika, najwyżej 60 s, nie do planowanego końca sesji; jeden odczyt guard.lock trwa kilka ms, rozstrzygnięcie po dwóch odczytach w odstępie 6 s (zastępuje część T301 i T303) |
| T310 | Strażnik: licznik ponownych startów w pliku zadania, przy 2 „nieudane”, usunięcie wpisu Run i start aplikacji; zamknięcie obiektu zadania z KILL\_ON\_JOB\_CLOSE, --after i TerminateProcess; czekanie do 60 s na mutex instalatora, kod 2 w 5 s nie jest próbą; tryby JSON bez ponownego startu; CI: wyjątek przed instalatorem i przy każdym starcie, martwy identyfikator procesu, instalator spowolniony do 60 s (rozszerza T302; mutex instalatora i licznik startów według T316 i T317) |
| T311 | Koniec sesji przy ostatnim wejściu zapisuje tylko prowadzący po bramce minut, a późniejsza obecność z wejściem w oknie 30 min go unieważnia; ostatnie wejście i zasilanie w obecności; oszczędzanie baterii w trybie zasilania strażnika z cichą linią o OneDrive; test układu struktury zdolności zasilania w CI (podstawa i unieważnienie z zapisanych przerw i odcinków obserwacji według T315 i T330, oszczędzanie baterii według T318) |
| T312 | Przypadki brzegowe: pauza i linie czekające w pasku to czas bez bloku; nagroda za reakcję na rezerwę także za przerwę od 30 min w ciągu dnia; trafność tylko z realnym startem i końcem (odpowiedź po powrocie oznacza „skończony”, bez warunku jednego komputera dla bloków „poza komputerem”); licznik przeniesień bez zerowania; „Odcinam się” poza listą parkowania |
| T313 | Sesja potwierdzona albo dopisana po fakcie z czasami z zapisanego wejścia, bez dnia bez pracy i bez nowej propozycji granicy; „Zacznij jeszcze raz” jako kolejny odcinek tej samej sesji; bloki zakotwiczone po „Odcinam się” dopiero po „Wracam”, a po „Koniec pracy” tylko z opcją „po końcu pracy jak projekt”; 30 min końca sesji jako stała (zapisane wejście według T315) |
| T314 | Przykłady jako testy: „Zacznij” o czasie z planu i obecność do końca sesji; przykład dnia według D208 (spacer 30 min, twardy koniec 19:45, wariant pracy do 19:10 z analizą po journalingu, warianty bez komunikatu, gdy w minucie twardego końca nie biegnie projekt); przykład energii według D202 i D205 (rezerwa o 16:45); pozostałości D194 i D198 w regułach i rejestrze; sesje z warstwy sesji przy przeliczaniu granicy |
| T315 | Przerwy w wejściu od 2 min w logu dnia każdego komputera (początek, koniec, ostatnie wejście poza aplikacją); reguły międzykomputerowe (czas do wyjaśnienia, pierwsze użycie, bezczynność nadgodzin, koniec sesji, czasy sesji po fakcie, przeliczenia, zamrażanie) czytają je zamiast stanu obecności; unieważnienie końca sesji późniejszym logiem z wejściem w 30 min po końcu; symulator E1 z 90 min wstrzymanej synchronizacji (zastępuje część T311) |
| T316 | Mutex instalatora tylko sprawdzany (otwarcie i zamknięcie, nigdy tworzenie ani czekanie), co 2 s do 60 s; kod 2 w 5 s nie jest próbą tylko przy istniejącym mutexie (inaczej to stary deinstalator przy zajętym pliku), nieliczone ponowienia najwyżej 10 min czuwania; mutexy strażnika i potwierdzenia pod innymi nazwami; CI z mutexem trzymanym przez test i plikiem zablokowanym przed deinstalacją (zastępuje część T310) |
| T317 | Licznik każdego startu właściciela zadania, przy 4 „nieudane”, wpis Run usunięty i start aplikacji, a przy plikach niezgodnych z manifestem okno „nie udała się”; --after z identyfikatorem i czasem startu procesu; bez ponownego startu po nieudanym zapisie licznika; „Spróbuj ponownie” z licznikami od zera; sygnał strażnika tylko przy postępie kroku, z terminami kroków (zastępuje część T310) |
| T318 | Pomocnik: cisza liczona 30 tyknięciami co 1 s (przerwa ponad 5 s zeruje) zamiast czasu czuwania; mutex potwierdzenia tworzy i zamyka jeden wątek, strażnik tylko sprawdza istnienie; oszczędzanie baterii z powiadomienia GUID\_POWER\_SAVING\_STATUS; stan „aplikacja ze Sklepu” jako pełny ekran tylko przy oknie zakrywającym monitor, E0 zapisuje stany (zastępuje część T309 i T311) |
| T319 | Sesja w tle bez kosztu także za prośbą, chronionym blokiem życia i drugim blokiem stałym (D202); „Zakończ teraz” przy sesji jak „Skończyłem”; blokada systemu do rozpoznania końca przy ostatnim wejściu; blok odpoczynku w sesji zakończony sam kończy sesję w chwili swojego startu (także po końcu progiem bezczynności, D231) |
| T320 | Pierwszy koniec pracy: sesja z samym „Zacznij jeszcze raz” nie zostaje w planie, a jej kolejny odcinek po potwierdzonym końcu otwiera pracę ponownie; dzień, w którym jedyna praca to niezaczęte sesje, ma do rytuału pierwszy koniec o planowanym końcu ostatniej; po „Odcinam się” i pracy przed granicą pierwszym końcem jest koniec tej pracy (każdy blok czekający na „Zacznij” według T349) |
| T321 | Bloki liczone jak projekt bez czasu do wyjaśnienia i bez „Koniec pracy?” (D172); oznaczenie „po pracy” ustalane przy zatwierdzeniu granicy albo dodaniu bloku i poza budżetem; zakotwiczone z oznaczeniem drugiej zmiany czekają według D194; odpowiedź D214 „przy komputerze” = pasywnie przy komputerze; „Koniec pracy” będący tylko przerwą niczego nie parkuje, a zakotwiczone czekają według D194 (czas do wyjaśnienia także po blokach liczonych jak projekt według D238) |
| T322 | Zwarty pasek nad pełnym ekranem poza pracą (D223): twardy koniec, przerwa po 90 min, samotność i „Koniec pracy?” jako cicha ikona, komunikat rezerwy czeka do wyjścia z pełnego ekranu bez utraty nagrody; wiersz w tabeli trybów ciszy (zastąpione przez D229) |
| T323 | Przykład dnia: wiersz 183 z analizą dodaną po zatwierdzeniu granicy (potwierdzenia w oknie dodawania), wiersz 187 według D218 (pula 1 h); typowa długość sesji w prognozie od pięciu sesji (D219); adnotacje rejestru (T6, T43, T111, T140, T162, T174, T252, T276, T277, T280, T281, D64, D150, D198, D209) |
| T324 | Pasek i ikona zamiast okna zawsze na wierzchu (D229): pasek u góry okna głównego, panel ikony przy zegarze otwierany kliknięciem ikony albo powiadomienia, pasek pulpitu pod oknami bez aktywacji; „widget” = pasek i ikona, ukryty widget = brak paska pulpitu i przygaszona ikona; kreator pokazania ikony; okno dźwięku; okna pomocnika i strażnika nigdy na wierzchu; zobaczone = panel albo okno główne przy obecności albo kliknięcie powiadomienia według T333 (zastępuje T108, T127, T184, T322 i część T16, T76) (zobaczone według T340 i T344) |
| T325 | Powiadomienia domyślnie według D230, kliknięcie otwiera panel ikony; opis „Nie przeszkadzać” i listy priorytetowej Windows; nagroda za reakcję na rezerwę przy linii bez powiadomienia albo powiadomieniu nieprzyjętym; jedna lista stanów nocnej instalacji; bez powiadomień w czasie zajęć stacjonarnych i dojazdu; E0 i E4b z próbą ikony, panelu i powiadomień (nagroda według T333 i D241) |
| T326 | D219: typowa długość w prognozie energii, budżetu, twardego końca, puli i końca pracy; okno w propozycji granicy, jej przesunięciach, maksimum, znaczniku wariantów i kosztach; mediana z sumy odcinków od „Zacznij” bez odwołanych i niezaczętych; sesja przed „Zacznij” od planowanego startu, po nim najwcześniej od teraz |
| T327 | Bloki czekające na „Zacznij” (sesja, druga zmiana, analiza tygodniowa) jedną nazwą w „Odcinam się”, „Dalej” i działaniach automatycznych; oznaczenie „analiza tygodniowa” w bloku; przesunięcie granicy D221 w zamkniętej liście, sobota o opóźnienie końca pracy, piątek bez zmiany granicy; czekanie sobotniej analizy według D226 |
| T328 | Zapasowy pierwszy koniec pracy bez drugiej zmiany; D218 wobec granicy obowiązującej w minucie regeneracji; „Dalej?” bloku liczonego jak projekt bez „Koniec pracy”; „Zacznij jeszcze raz” do planowanego końca po odpoczynku zakończonym sam; przykład dnia: „Koniec pracy” o 19:00 w wierszu 187 |
| T329 | D224 jako ustawienie każdego komputera z pytaniem w kreatorze każdego komputera i wierszem macierzy; D227 w Timerze i ciszy nocnej; D228 w regule komunikatu o twardym końcu, propozycji przerwy i nowym wierszu tabeli trybów ciszy; D225 w widgecie i Wyglądzie |
| T330 | Log: przerwy w wejściu i w użyciu od 2 min zapisywane, gdy się zaczną, zamykane przy następnym wejściu, dzielone na 04:00; odcinki obserwacji (poza nimi nigdy wejście); koniec sesji unieważnia wejście na dowolnym komputerze w oknie ciszy, które go uzasadniło; symulator E1 z wyłączonym komputerem przy wstrzymanej synchronizacji, awarią i samym oknem aplikacji |
| T331 | Strażnik: licznik kolejnych startów bez czystego końca, zwiększany po wzięciu mutexu właściciela; przy limicie manifest tylko po starcie instalatora; porównanie tylko plików z manifestu; jeden zegar czuwania z tyknięć 1 s dla limitów instalacji; CI z czterema odłożonymi logowaniami i świeżą instalacją zgodną z manifestem |
| T332 | D220: odczyt pliku i czasu wygaszacza oraz opóźnienia logowania po zgaśnięciu ekranu, opis z czasem blokady, E4a na laptopie i po „(Brak)”; linia o OneDrive tylko na baterii; pomocnik PerMonitorV2; adnotacje rejestru (D81, D114, D133, D211, D213, D223, D224, T108, T111, T127, T184, T209, T303, T309, T311, T321, T322) |
| T333 | D231: pytania „Dalej?” liczone od zobaczenia, blok aktywny trwa do progu bezczynności (działanie automatyczne z „popraw”, wiersz rytuału), blok pasywny jak dotąd; zobaczone = panel ikony albo okno główne przy obecności albo kliknięcie powiadomienia, bo stan powiadomień nie pokazuje „Nie przeszkadzać”; nagroda za reakcję na rezerwę według zobaczenia; cicha kopia pytania według obecności (zobaczone według T340 i T344, nagroda według D244) |
| T334 | D232 (kropka, znak kropli), ikona w trybach ciszy ciemniejsza z kolorem i kropką, szara przy ukrytym widgecie; panel ukrytego widgetu z linią stanu i pytaniem zjazdu; D233 w kreatorach; D234–D237 w powiadomieniach i tabeli trybów ciszy; ponowne wysłanie wstrzymanego powiadomienia jeden raz, póki aktualne; 5-minutowe także dla drugiej zmiany o 19:55 i analizy raz, nie w czasie zjazdu |
| T335 | Bloki czekające na „Zacznij” w „Odcinam się” i przy zamrażaniu; czekająca sobotnia analiza w prognozie najwcześniej od teraz, a granica i znacznik z planowanego czasu; „NY czeka do 17:00 · Odwołaj”, samoczynne odwołanie potwierdza kliknięty koniec pracy; bloki „poza komputerem” kończą się wstępnie przy pierwszym użyciu po 2 min bez wejścia (prośby najpóźniej po 60 min) (prośby według T339, w „Odcinam się” według D245) |
| T336 | Okna bez kliknięcia tuż nad pulpitem (pasek pulpitu jako okno narzędziowe bez aktywacji z przyciskami na puszczenie, okna strażnika tylko przy starcie ręcznym albo po kliknięciu jego ikony, okno postępu), CI z kolejnością okien; panel ikony zamyka się przy zmianie okna na pierwszym planie i po 60 s; ikona .ico w kilku rozmiarach; pusta pozycja ikony; po awarii panel zamknięty; „Co nowego” przy otwarciu okna głównego; E0 z ponownym pokazaniem paska |
| T337 | Odcinki obserwacji z wpisem co 5 min; licznik startów strażnika zerowany tylko znacznikiem czystego końca, nie przy --after; GUID\_ENERGY\_SAVER\_STATUS; zamknięcie pokrywy a żądanie zasilania; powiadomienia ciche w XML, rejestracja regulatedday:// i ścisłe parsowanie; ochrona przed nagrywaniem przed Windows 10 2004; resztki (143, 211, 277, 405, 711, 866, nagłówek rejestru) i adnotacje (D81, D217, D228, D230, T16, T49, T76, T78, T264, T269, T289, T300) |
| T338 | D231 doprecyzowane: próg bezczynności z wejścia (10 min bez myszy i klawiatury, próg z ustawień), koniec zapisuje prowadzący po bramce, unieważniany późniejszym logiem z wejściem albo zobaczeniem pytania; minuty projektu od razu jako projekt; „Koniec pracy?” nie pada; wiersz rytuału i porannej informacji; „Skończył się o …” przy późno zobaczonym pytaniu, „Dalej” i „Koniec pracy” potwierdzają minuty; koniec po dwóch pytaniach nie wcześniej niż w chwili zobaczenia (D238); listy zakończeń i tabela trybów ciszy (wejście według T345) |
| T339 | Bloki „poza komputerem”: bez dojazdu i zajęć stacjonarnych (D224); koniec o planowanym końcu, gdy do pory snu nikt nie użyje komputera; regeneracja zakończona przy użyciu uruchamia czekający blok stały; prośba w „Odcinam się” po 15 min; „jeszcze trwa” (D242) (prośba w „Odcinam się” według D245, posiłek według D248, koniec o porze snu według T344) (koniec i limit według T352, D251, D258 i D259) („jeszcze trwa” według D263) |
| T340 | Zobaczenie: tabela nagród i nagroda według D241; stan powiadomień decyduje tylko o ponownym wysłaniu i nocnej instalacji; kliknięcie w pasek pulpitu = zobaczenie; ponownie wysłane powiadomienie z tym samym identyfikatorem i godziną startu; „w oknie głównym na pierwszym planie” |
| T341 | Okna: pomocnik kładzie pasek pulpitu na dół, zanim się pokaże, a bez potwierdzenia pasek zostaje ukryty; okna strażnika po starcie ręcznym albo kliknięciu ikony jak otwarte kliknięciem; panel ikony pomija okna powłoki i pierwsze 500 ms, 60 s tylko z kursorem poza panelem; .ico 16–32 px, kropka i kropla różnym kształtem; E0 powtarza kliknięcia ikony i powiadomienia (położenie i sprawdzenie według T361 i T366) |
| T342 | Powiadomienia „mogą przejść” (lista priorytetowa, Windows 10 „Tylko alarmy”, brak bezpośredniego adresu), klucz rejestru Electrona usuwany przez deinstalator, stan „wyłączone w Windows” w ustawieniach; nieudana rejestracja GUID\_ENERGY\_SAVER\_STATUS nie jest awarią; pytanie zjazdu w panelu bez kropki; „Zacznij jeszcze raz” przy analizie tygodniowej; adnotacje rejestru (D104, D106, D145, D172, D229, D232, T28, T110, T159, T184, T228, T250, T265, T275, T284, T292, T319, T321, T324, T325) |
| T343 | Późna odpowiedź na „Dalej?” dla minut sprzed jego zobaczenia jest odpowiedzią po fakcie: klasa jak zapisano, nigdy nie przesuwa pory snu; po zobaczeniu minuty projektu wstępnie jako projekt, twardy koniec nie mija, a jego komunikat czeka na odpowiedź i znika przy końcu po pytaniach (D238) (porę snu przesuwa tylko potwierdzenie z góry według D253; komunikat przy końcu po pytaniach według D250) |
| T344 | Zobaczenie w logu dnia (identyfikator, sposób, komputer), nie jest odpowiedzią; koniec progiem bezczynności i koniec bloku „poza komputerem” o porze snu zapisuje prowadzący po bramce; zobaczenie sprzed końca unieważnia go tylko przed zapisem; z dwóch końców według różnych reguł wygrywa późniejszy; pozycja w „⋯” zobaczona po rozwinięciu; definicje „zobaczone” odsyłają do rozdziału Timer (wyjątki według T364 i T365) |
| T345 | Próg bezczynności liczony z wejścia (to, co Windows liczy jako aktywność: mysz, klawiatura, dotyk, pióro; program symulujący ruch myszy podtrzymuje blok, pad do gier nie) we wszystkich miejscach i w ustawieniach; E0 gra z padem |
| T346 | Rezerwa: ponowne wysłanie, dopóki pula ma kolor rezerwy i komunikat jest niezobaczony, najdłużej do pory snu; komunikat zobaczony po raz pierwszy później niż 10 min przed porą snu albo po niej liczy się jak niezobaczony; tabela nagród z wyjątkami („mniej pytań”, zejście powtórzone); przykład energii według D241 i D244 |
| T347 | Powiadomienia: stały CLSID aktywatora przed pierwszym powiadomieniem, deinstalator usuwa tylko ten klucz i zostawia ustawienia powiadomień Windows, skrót Start bez podfolderu; znacznik = 32-znakowy skrót identyfikatora, stała grupa; pomocnik odczytuje ToastNotifier.Setting; adresy ms-settings dla Windows 10 i 11; aktywacja regulatedday:// bez nieaktualnego uzasadnienia (identyfikatory w pierwszych liniach, wersja deweloperska, ms-settings według kompilacji według T353) |
| T348 | Okna: SetWindowPos synchronicznie i potwierdzenie po sprawdzeniu kolejności, nigdy focus, moveTop ani setParentWindow na pasku pulpitu, „Pasek pulpitu ukryty: pomocnik nie działa”; okno postępu kładzie pomocnik instalacji; strażnik przy autostarcie tylko ikoną, jego okna z przyciskiem na pasku zadań; panel ikony zamyka zmiana okna na pierwszym planie, utrata fokusu tylko bez pomocnika, kliknięcie ikony przy otwartym panelu (jedna funkcja, sprawdzenie do końca listy, bez podpowiedzi i list rozwijanych według T354) |
| T349 | „Zacznij jeszcze raz” przy każdym bloku czekającym na „Zacznij”; „Projekt do …” i kalibracja klasą „praca” albo „projekt”; prośby w trybach ciszy według rozdziału Timer; regeneracja kończy się przy pierwszym użyciu, nie o porze snu, gdy czeka na nią blok stały; kropka: pytanie o nieobecność i o blok przerwany zamknięciem, koszt po pierwszym kliknięciu (bez kropki: pytanie o przekroczenie, koszt bloku stałego z „Potwierdź”); adnotacje rejestru (D148, D155, D157, D167, D174, D228, D231, D238, D240–D242, T94, T112, T214, T251, T253, T256, T300, T324, T333, T335, T339) (pytania po zamknięciu aplikacji i o nieobecność bez kropki według D252) |
| T350 | Wiersz zbiorczy: ✓ zostawia minuty bloków jak zapisano i odpowiada na czas do wyjaśnienia „odpoczynek”, skutek ✓ dla dnia z funkcji oceny („granica niedotrzymana (+45 min po granicy)”, „regeneracja 75 z 90 min”, „bez zmian”), bez bloków zakończonych o planowanym końcu bez czasu do wyjaśnienia; „Projekt do …” rano; „po bloku pracy (nie liczonym jak projekt)” w regule bez danych (po projekcie ✓ = projekt, a czas po projekcie rozstrzyga wiersz zbiorczy według D254) (przykład skutku według T379) |
| T351 | Czas do wyjaśnienia bez odpowiedzi nie jest zebraną regeneracją także przy twardym końcu i puli; twardy koniec mija w nim tylko przy używaniu komputera, z komunikatem, także w chwili końca bloku po pytaniach; wstępne minuty i odpowiedzi po fakcie nie sprawiają, że twardy koniec mija wstecz, a po potwierdzeniu mija w chwili odpowiedzi (minięcie przy pierwszym wejściu według T357; po bloku pracy według D255) (po bloku pracy wstępnie jak odpoczynek według D262) |
| T352 | Bloki „poza komputerem”: limit od rzeczywistego startu plus planowana długość i 30 min, dalej zwykłe reguły; koniec o porze snu też od rzeczywistego startu; reguła 15 min i „Koniec pracy?” następnego bloku od pierwszego użycia; blok zakończony limitem poza kalibracją, z wierszem w rytuale; poranna rutyna według rozdziału Bloki; prośba jedną regułą (Koniec, pierwsze użycie po 2 min bez wejścia, pora snu, 60 min); „Koniec prośby” w panelu ukrytego widgetu; koniec progiem bezczynności nie wcześniej niż o planowanym końcu; lista reguł czytających logi (posiłek, rutyna i sprawy domowe także bez użycia komputera według D258, słuchanie według D259, każda prośba według T356) (reguła 15 min według T365, ostatni blok według D261) |
| T353 | Powiadomienia: identyfikator aplikacji i aktywatora w pierwszych liniach procesu głównego, wersja deweloperska z własną nazwą i identyfikatorami, deinstalator usuwa też klucze CLSID wskazujące exe w folderze instalacji, E0 na profilu po wersji deweloperskiej; ms-settings według kompilacji 22621; wyjątek ToastNotifier.Setting = „nie wiadomo”; grupa z liter i cyfr ASCII |
| T354 | Pasek pulpitu: jedna funkcja zmian (showInactive, hide, setBounds), zakaz focus, moveTop, moveAbove, show, restore, setAlwaysOnTop i setParentWindow; sprawdzenie kolejności do końca listy w osobnym wątku z limitem 2 s, ponowne położenie przy EVENT\_OBJECT\_REORDER i restarcie Eksploratora, dwa komunikaty w ustawieniach; bez podpowiedzi title, list rozwijanych, systemowych wyborów, menu kontekstowego i okien dialogowych, test najechania w CI i E0 (sprawdzenie i ponowne położenie według T361 i T366) |
| T355 | Okno postępu i żądanie zasilania instalacji należą do pomocnika instalacji (przy wyjściu, „Zainstaluj teraz” i w nocy); po Twoim kliknięciu okno otwarte kliknięciem, w nocy pod oknami; „wejście” w regułach sesji i użycia komputera; adnotacje rejestru (D155, D210, D231, D238, D240, D245, D246, D248, T261, T275, T320, T338, T343, T347, T348) |
| T356 | Każda prośba (także z kolejki i wieczorna): „Koniec”, pierwsze użycie po 2 min bez wejścia, pora snu albo 60 min, a przy szacunku ponad 30 min szacunek plus 30 min; „zrobione teraz” z porą snu; koniec limitem i o porze snu zapisuje prowadzący po bramce, późny log go zastępuje; bloki zakończone o porze snu poza kalibracją, z wierszem w rytuale; reguła 15 min i „Koniec pracy?” po końcu limitem od pierwszego użycia („jeszcze trwa” według D263; reguła 15 min bez użycia do pory snu według T365) |
| T357 | Twardy koniec w czasie do wyjaśnienia po projekcie mija przy pierwszym wejściu znanym prowadzącemu od chwili, gdy minąłby (po dwóch pytaniach od zamknięcia bloku), przerwa przesuwa go tylko na później, minięcie zapisane, późny log go nie cofa; komunikat ponawiany po wyjściu z pełnego ekranu także w tym czasie; czas do wyjaśnienia kończy tylko blok na pierwszym planie albo prośba (przerwa w używaniu wszystkich komputerów i minięcie w biegnącym bloku według T363) |
| T358 | Jedna lista potwierdzeń z góry, które przesuwają porę snu: minuty po kliknięciu „Przedłuż”, start albo wznowienie drugim kliknięciem, „Dodaj bez wymiany”, potwierdzone ponowne otwarcie pracy, blok stały po „Potwierdź”; późne „Przedłuż” z kosztem tylko minut po kliknięciu; kwalifikator w zasadach, regułach przekroczenia i przykładzie dnia |
| T359 | Wiersz zbiorczy: skutek wobec dnia z wierszem bez odpowiedzi, wieczorem z prognozą do pory snu, z listą zmienianych nagród, „bez zmian” zdefiniowane; poranne „Jak zapisano” stosuje ✓ wierszy zbiorczych i potwierdza koniec pracy (wiersze nieobecności i nietknięte wiersze według T383) |
| T360 | Wersja deweloperska: nazwa, folder danych, identyfikator aplikacji, aktywatora i adres w pierwszym module, bez autostartu, wpisu strażnika, adresu i aktualizacji, tożsamość w nazwach mutexów i kluczy, folder testowy, obecność „(dev)” pomijana przez reguły; deinstalator zbiera klucze CLSID przed usuwaniem i porównuje ścieżkę bez cudzysłowów (na innym folderze tylko do odczytu według T367) (punkt wejścia i wykrywanie według T367 i T374, deinstalator według T368) |
| T361 | Pasek pulpitu: wątek z pętlą komunikatów i zdarzeniami okien, sprawdzenie co 1 s, restart Eksploratora przez zmianę okna powłoki, ponowne położenie tylko po nieudanym sprawdzeniu, wprost nad oknem pulpitu, migawka EnumWindows z oknami nachodzącymi, najwyżej 3 razy w 10 s, potem ukrycie z komunikatem; bez maksymalizacji i zmiany rozmiaru; zakaz także blur i setFocusable; test najechania prawdziwym kursorem z próbą kontrolną, reguła CI i preload bez title (sprawdzenie i ponowna próba według T366) |
| T362 | Instalacja: właściciel zadania na każdej ścieżce (start Windows strażnik; wyjście, „Zainstaluj teraz” i noc pomocnik instalacji), zasilanie przy pobieraniu pomocnik, przy instalacji jej właściciel; okno postępu tworzone po zakończeniu procesu aplikacji, z przyciskiem na pasku zadań, test w CI; adnotacje rejestru (D5, D100, D166, D248–D253, T214, T339, T349, T351, T352) (okna bez stylu bez aktywacji według T368) |
| T363 | Czas do wyjaśnienia i twardy koniec: blok liczony jak projekt idzie za regułami „po projekcie”; czas do wyjaśnienia kończy przerwa w używaniu wszystkich komputerów ponad 10 min; w biegnącym bloku twardy koniec mija przy pierwszym wejściu od swojej minuty, po nieobecności przy powrocie, z nieobecnością jak czas bez bloku; od zobaczenia „Dalej?” bloku pracy nie mija; wejście z późnego logu najwcześniej w chwili przyjścia; komunikat w chwili minięcia, w trybie sesji także w czasie do wyjaśnienia po projekcie; „potwierdzone z góry, z widocznym kosztem”; odwołania do rozdziałów zamiast numerów wierszy (blok pasywny według D266; wejście należące do użycia według T370) |
| T364 | Nieobecność: koniec według pytania o nieobecność wygrywa z końcem progiem bezczynności; koniec i odliczenie bez odpowiedzi zapisuje prowadzący po bramce z chwilą odejścia ze wszystkich komputerów, późny log z wejściem w nieobecności je unieważnia; wiersz rytuału tylko przy bloku pracy albo projektu |
| T365 | Limity i kalibracja: koniec przy wcześniejszym pierwszym użyciu wygrywa z limitem i porą snu bez względu na zegar logiczny; reguła 15 min i „Koniec pracy?” bez użycia do pory snu od samego końca; „trwał do teraz” znosi każdy limit; słuchanie także liczone jak projekt; kalibracja bez bloków zakończonych limitem, o porze snu, w chwili odejścia, z odliczoną nieobecnością i przy wyłączeniu; wiersze limitów i nieobecności ze skutkiem i przykładem słuchania; przykład dnia: koniec kolacji i rutyny (koniec limitem i ostatni blok według T372) |
| T366 | Pasek pulpitu: potwierdzony, gdy pod nim są wszystkie okna pulpitu najwyższego poziomu, a nie ma widocznego, nieukrytego, niezminimalizowanego okna nachodzącego; bez okna powłoki czeka; po ukryciu komunikat tylko w panelu, oknie i ustawieniach i ponowna próba najwyżej raz na 5 min; bez minimalizacji; setContentProtection w jedynej funkcji; lint i preload także dla title w SVG, confirm i prompt; funkcja zwrotna zdarzeń w polu statycznym („Pokaż pulpit” i „Pokaż pasek” według T373 i D270) |
| T367 | Wersja deweloperska: electron-vite dev (ELECTRON\_RENDERER\_URL), osobny punkt wejścia z tożsamością, bez powiadomień Windows i adresu; na innym folderze niż testowy tylko do odczytu, z „Skopiuj do folderu testowego”; test CI z pustym APPDATA; E0 liczy tylko skrót i klucze instalacji (każde niespakowane uruchomienie według T374) |
| T368 | Instalacja: okna postępu i strażnika pokazywane SW\_SHOWNOACTIVATE bez stylu WS\_EX\_NOACTIVATE; test CI z oknem próbnym na pierwszym planie i kliknięciem przycisku na pasku zadań; właściciel instalacji w opisie pomocnika; ścieżka z FI bez właściciela zadania; deinstalator porównuje tekst w cudzysłowach albo całą wartość (ścieżka z FI i test paska zadań według T375) |
| T369 | Adnotacje rejestru: D143, D242, D250, D252, D253, D255, D256, D258, T261, T273, T341, T350, T351, T354, T356, T357, T360, T361, T362 |
| T370 | Czas do wyjaśnienia i twardy koniec: „po projekcie” bez bloków pasywnych, granica po nich jak po projekcie; minięcie po projekcie tylko przy wejściu należącym do użycia; blok „poza komputerem” po planie bez odpowiedzi wstępnie zakończony o planie, twardy koniec nie mija do rozstrzygnięcia końca i nie mija wstecz; w bloku pasywnym w minucie także przy blokadzie, po uśpieniu przy powrocie; rezerwa po odpowiedzi „odpoczynek”; czas bez bloku i zamrożenie według D265 |
| T371 | Nieobecność: odpowiedź „posiłek”; planowany koniec z potwierdzonym „Przedłuż”; chwila odejścia nie wcześniej niż start albo wznowienie; koniec w chwili odejścia zapisany, gdy planowany koniec minął i nieobecność przekroczyła próg, odliczenie przy powrocie |
| T372 | Limity: ostatni blok przed porą snu to blok, po którym nie zaczął się żaden inny; koniec limitem zapisany dopiero przy pierwszym użyciu albo starcie innego bloku; „trwał do teraz” znosi też limit prośby, a po jego minięciu pytanie tylko „trwał do teraz” albo „skończył się o…”; wiersz rytuału z ostatnią rutyną; przykład skutku ✓ bez regeneracji; nuta za trafność i kalibracja po „odlicz” |
| T373 | Pasek pulpitu: przy „Pokaż pulpit” pomocnik nie rusza paska i nie liczy próby, okna pod pulpitem nie są nachodzące, E0 zapisuje wynik; „Pokaż pasek” i ponowna próba po odblokowaniu i wybudzeniu; preload opróżnia elementy title zamiast je usuwać (pasek pod pulpitem i nodeValue według T381) („Pokaż pulpit” tylko przy oknie pulpitu na pierwszym planie według T384) |
| T374 | Wersja deweloperska: każde uruchomienie niespakowane bez RD\_USER\_DATA; dwa wejścia bundlera, start synchronicznie przez require i test, że nie importuje niczego innego; bez modułu powiadomień; CI porównuje folder danych Windows, skróty i klucze CLSID przed i po npm start i npm run dev, na Linuksie pusty XDG\_CONFIG\_HOME (tożsamość testowa i win-unpacked według T381) |
| T375 | Instalacja: ścieżka z FI z plikiem zadania „FI” (start aplikacji w tym czasie kończy się w ciągu 1 s) i oknem stanu jak w FI; test CI przycisku na pasku zadań z próbnym oknem na wierzchu i UI Automation (stan „FI” w sekwencji startu i okno stanu według T380) |
| T376 | Adnotacje rejestru: D155, D231, D248, D250, D251, D254, D256, D259, D261, D262, D263, T339, T344, T352, T360, T363, T365–T368 |
| T377 | Czas do wyjaśnienia i twardy koniec: w bloku pasywnym od planowanego końca twardy koniec nie mija i bez komunikatu (także przy końcu po pytaniach); po bloku pasywnym liczonym jak projekt „Projekt do …”, granica jak po projekcie; rezerwa przy zamrożeniu po bloku pracy jak odpoczynek; minięcie po projekcie zapisane, gdy prowadzący rozpozna ciąg użycia; start innego bloku na pierwszym planie |
| T378 | Nieobecność: odpowiedzi po powrocie po planowanym końcu („odliczyć”, „posiłek”, „regeneracja”, „prośba” – blok trwa od powrotu; „zakończyć” – koniec w chwili odejścia z czasem do wyjaśnienia; „zostawić”); blok pasywny przy blokadzie do planu zapisuje prowadzący; kalibracja bez takich bloków (zmienione przez D275 i D276) |
| T379 | Rytuał: przykład skutku ✓ (granica zamiast bez danych, projekty z limitu) i nagłówek wiersza zbiorczego z oglądaniem i słuchaniem; wiersze nieobecności z ✓ i czasem od powrotu; „zrobione teraz” po limicie tylko „trwał do teraz” i „skończył się o…” (✓ wiersza nieobecności, po pracy „odpoczynek”, także rano przez „Popraw”, według T383) |
| T380 | Instalacja: stan „FI” w sekwencji startu (wersja X albo nowsza kończy zadanie, starsza przy żywym instalatorze kończy się w 1 s, przy martwym „nieudane”), plik zadania przed startem instalatora, identyfikator procesu po starcie, żywy instalator = proces i zablokowany plik; okno stanu WPF po końcu aplikacji, bez aktywacji, nie na wierzchu, z przyciskiem; okna pomocników nigdy pierwszy raz przez SW\_SHOW, SW\_SHOWNORMAL ani SW\_SHOWDEFAULT; przycisk w teście CI po wspólnym słowie (manifest, limit 10 min, „nieudane” po blokadzie jednej kopii, „--force-run” tylko przy „Zainstaluj teraz” i test CI według T384) |
| T381 | Tożsamość: produkcyjna tylko zainstalowanego exe; npm start, electron . i win-unpacked deweloperska; testy E2E „Regulated Day Test”; Run, adres i powiadomienia tylko po przełączniku RD\_\* w CI; uprawnienie „notifications” odrzucane, lint renderera. Pasek pulpitu przy „Pokaż pulpit” liczy się jak okno pod pulpitem; preload zmienia tekst title przez nodeValue (znacznik instalacji i zakres tożsamości testowej według T384) |
| T382 | Adnotacje rejestru: D200, D256, D260, D264, D266–D269, T214, T350, T373–T375 |
| T383 | Czas do wyjaśnienia i rytuał: odpowiedź klasyfikuje tylko minuty od powrotu (nieobecność zostaje jak zapisano), a wiersz rozwinięty pokazuje blok i czas od powrotu osobno; po końcu w chwili odejścia wiersz nieobecności z ✓ (po pracy „odpoczynek” z „Pracowałem do …”, po projekcie „projekt”); ✓ przy wierszu w każdym rytuale, także rano przez „Popraw”, a nietknięty wiersz przy zamknięciu rytuału jak „Jak zapisano”, z zapowiedzią; kalibracja tylko po wybraniu klasy, nie po ✓ ani „Jak zapisano”; wiersz bloku pasywnego do planu przy blokadzie i wyjątek u prowadzącego; „Koniec pracy?” nie pada po końcu w chwili odejścia bez „zakończyć”; zajęcia zdalne na liście bloków pasywnych; posiłek odhaczony z czasami nieobecności, bez nuty i kalibracji, zwalnia planowany czas; reakcja na rezerwę także w czasie do wyjaśnienia jak odpoczynek |
| T384 | Instalacja i tożsamość: w stanie „FI” przy żywym instalatorze (najwyżej 10 min, stan bez identyfikatora młodszy niż 60 s jak żywy) starsza wersja i X bez „--updated” kończą się w 1 s, a inaczej stan po blokadzie jednej kopii, „zakończono” tylko przy rozmiarach zgodnych z manifestem; „--force-run” tylko przy „Zainstaluj teraz”; okno stanu czeka na plik „uruchomiono wersję X” i bez okna skrypt działa dalej; plik instalatora bez obcinania; test CI tej ścieżki. Zainstalowany = app.isPackaged i znacznik z customInstall, nigdy porównanie ścieżek; RD\_USER\_DATA na zainstalowanym exe tylko przenosi dane; tożsamość testowa tylko bez znacznika, z folderem testu i adresem regulatedday-test://; CI sprawdza tożsamość każdego rodzaju uruchomienia i stan Run oraz Classes\\regulatedday; uprawnienie „notifications” odrzucane w każdej wersji. Pasek pulpitu: „Pokaż pulpit” tylko przy oknie pulpitu na pierwszym planie (znacznik w oknie kopiowania, manifest wersji nowszej, „Uruchom ręcznie”, wpis strażnika, test PowerShell i aktualizacje tożsamości testowej według T386) |
| T385 | Adnotacje rejestru: D155, D165, D167, D174, D231, D243, D256, D267, D268, D271–D273, T214, T250, T359, T373, T378, T380, T381 |
| T386 | Przegląd zmian v28: uruchomienie spakowane bez znacznika najpierw czyta plik zadania tożsamości produkcyjnej i przy trwającej instalacji kończy się w 1 s; wersja nowsza niż X kończy zadanie bez manifestu X; „Uruchom ręcznie” dopiero przy martwym instalatorze; ścieżka z FI bez wpisu strażnika; test przycisku po tytule albo „PowerShell”; tożsamość testowa bez aktualizacji; „Koniec pracy?” – „sam” to koniec w chwili odejścia bez odpowiedzi albo z odpowiedzią, która tylko nazywa nieobecność; D275 tylko po bloku pracy albo projektu, „odliczyć” wznawia też inny blok elastyczny; takie bloki poza kalibracją i trafnością; drobne sformułowania |
| T387 | Adnotacje rejestru: D28, D165, D167, D174, D243, D249, D250, D275, D276, T214, T250, T379, T384 |
