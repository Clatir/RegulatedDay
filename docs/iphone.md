# Regulated Day na iPhonie

Aplikacja na iPhone'a (od 1.48.0, D800) czyta i zapisuje **ten sam folder danych na OneDrive** co Regulated Day na
Windows. Zmiana na telefonie jest widoczna na komputerze i odwrotnie. Telefon jest dla folderu kolejnym komputerem –
widać go na liście komputerów jako „iPhone”. Instaluje się bez App Store i **bez Maca**: plik `.ipa` buduje GitHub
(Actions), a podpisuje go AltStore Twoim darmowym Apple ID (D801).

Do instalacji potrzebujesz: komputera z Windows, iPhone'a z iOS 16 lub nowszym, kabla USB, darmowego Apple ID i konta
Microsoft, na którego OneDrive jest folder danych RD. Kroki 1 i 2 robisz raz; krok 3 – przy pierwszej instalacji.

## 1. Raz: rejestracja aplikacji w Microsoft Entra (D807)

Telefon loguje się do OneDrive aplikacją zarejestrowaną na **Twoim** koncie Microsoft. Identyfikator takiej aplikacji
nie jest tajny (jest jawny w publicznym repozytorium, D807), a sekretu klienta nie ma wcale – aplikacja jest
publiczna, a logowanie używa PKCE.

1. Wejdź na portal.azure.com (konto Microsoft z OneDrive) → **Microsoft Entra ID** → **Rejestracje aplikacji** →
   **Nowa rejestracja**.
2. Nazwa: „Regulated Day (telefon)”. Obsługiwane typy kont: **Konta osobiste Microsoft** (w niektórych wersjach portalu
   pełna nazwa to „Dowolny katalog organizacji i konta osobiste Microsoft” – ona też działa z osobistym OneDrive;
   jeśli masz wybór, bierz tę pierwszą, węższą).
3. Identyfikator URI przekierowania: platforma **Aplikacje mobilne i klasyczne** (dawniej „Klient publiczny/natywny”),
   wartość `regulatedday://auth`. Wpisz ją w polu „Niestandardowy identyfikator URI przekierowania”, jeśli portal pokazuje
   gotowe adresy do zaznaczenia. Zarejestruj.
4. **Uwierzytelnianie** → „Zezwalaj na przepływy klienta publicznego” → **Tak**. Zapisz.
5. **Uprawnienia interfejsu API** → Dodaj uprawnienie → Microsoft Graph → **Uprawnienia delegowane**: `Files.ReadWrite`,
   `offline_access`, `User.Read`. Bez sekretu klienta i bez „zgody administratora” – dla konta osobistego zgodę dajesz
   sam przy pierwszym logowaniu na telefonie.
6. Na stronie „Przegląd” skopiuj **Identyfikator aplikacji (klienta)** – GUID, np. `0a1b2c3d-…`.

Portal może odpowiedzieć, że tworzenie aplikacji poza katalogiem jest niedostępne. Wtedy załóż darmowe konto Azure
(karta służy tylko do weryfikacji, nic nie kosztuje), które tworzy katalog, i wróć do kroku 1.

**Jak identyfikator trafia do aplikacji.** Telefon nie ma pola do jego wpisania – musi być wbudowany w `.ipa` w chwili
budowania. Masz dwie drogi:

- **Najprościej:** napisz go Claude'owi w rozmowie – wpisze go jako zmienną repozytorium i przebuduje aplikację.
- **Sam:** w repozytorium na GitHubie → Settings → Secrets and variables → Actions → zakładka **Variables** → New
  repository variable: nazwa `RD_CLIENT_ID`, wartość – skopiowany identyfikator.

Zrób to **przed** wydaniem z telefonem. Budowa zapisuje w artefakcie znacznik, czy w chwili budowy zmienna była
identyfikatorem. Zadanie wydania nie dołączy `.ipa` bez tego znacznika (plik bez identyfikatora nie umiałby się
zalogować) i pokaże błąd „ustaw zmienną `RD_CLIENT_ID` i uruchom ponownie WSZYSTKIE zadania”. Po ustawieniu zmiennej
uruchom więc ponownie **wszystkie** zadania ostatniego przebiegu CI (Actions → przebieg na `main` → **Re-run all
jobs**): samo ponowienie zadania wydania nie wystarczy, bo `.ipa` trzeba zbudować od nowa z identyfikatorem.

## 2. Raz: AltStore na Windows i iPhonie (D801)

1. Zainstaluj **iTunes** i **iCloud** ze **strony Apple** (apple.com – pobierz wersje dla Windows). **Nie** z Microsoft
   Store: AltServer rozmawia z iPhone'em przez składniki wersji ze strony Apple, a wersje ze Sklepu go nie obsługują
   (AltStore zgłosi, że nie znajduje iTunes albo iCloud).
2. Zainstaluj **AltServer** ze strony altstore.io i uruchom go – pojawi się ikona w zasobniku (przy zegarze). Zostaw
   AltServer uruchomiony; będzie odnawiał podpis (część 4).
3. Podłącz iPhone'a **kablem**, odblokuj go i dotknij „Ufaj temu komputerowi”. W iTunes wybierz ikonę iPhone'a →
   Podsumowanie → zaznacz **„Synchronizuj z tym iPhone'em przez Wi-Fi”** i zatwierdź (Zastosuj). To jest **wymagane**:
   bez tej opcji AltServer na Windows nie widzi iPhone'a w sieci i odnowi podpis (część 4) tylko po podłączeniu kabla.
4. Kliknij ikonę AltServer w zasobniku → **Install AltStore** → wybierz swój iPhone. Podaj swoje Apple ID i hasło (do
   podpisywania; AltServer wysyła je tylko do Apple). Gdy Apple prosi o hasło aplikacji lub kod, podaj go.
5. Na iPhonie włącz **Tryb dewelopera** (iOS 16 i nowszy): Ustawienia → Prywatność i ochrona → Tryb dewelopera → włącz.
   Telefon uruchomi się ponownie; po restarcie potwierdź „Włącz”. Opcja pojawia się dopiero po pierwszej instalacji
   aplikacji spoza App Store – jeśli jej nie ma, zainstaluj najpierw AltStore (krok 4) i wróć tu.
6. Zaufaj profilowi: Ustawienia → Ogólne → **VPN i zarządzanie urządzeniem** → Twoje Apple ID → **Ufaj**. Dopiero wtedy
   AltStore się otworzy.

## 3. Instalacja Regulated Day

**Z wydania (gdy jest już wydanie z telefonem):**

1. Na iPhonie otwórz AltStore → zakładka **Sources** → **+** (AltStore 2.x; w starszym układzie 1.x: **Browse** →
   **Sources** → **+**) i dodaj źródło:

   `https://github.com/Clatir/RegulatedDay/releases/download/altstore/altstore.json`

   Adres jest stały: wskazuje osobne wydanie „Źródło AltStore” (tag `altstore`, oznaczone jako wersja wstępna – nie jest
   wersją aplikacji i nie dotyczy aktualizacji na komputerze). Plik `.ipa` AltStore pobiera z wydania danej wersji.

2. W źródle „Regulated Day” wybierz **Free** (albo **Install**). AltStore pobierze `.ipa` z wydania na GitHubie, podpisze
   ją Twoim Apple ID i zainstaluje.
3. Nowe wersje pokazuje AltStore → **My Apps** → **Update**. Wydanie ma instalator `.exe` dla Windows z manifestem i
   `SHA256SUMS.txt` (sumy plików dla Windows) oraz `Regulated-Day.ipa` dla iPhone'a z sumą w osobnym pliku
   `SHA256SUMS-ipa.txt`; ta sama suma jest w polu `sha256` źródła AltStore.

**Przed pierwszym wydaniem (próbna wersja z CI):**

1. Na komputerze: GitHub → repozytorium → **Actions** → przebieg CI (zielony) → sekcja **Artifacts** → pobierz
   `Regulated-Day-ipa-<sha>` (to ZIP z `Regulated-Day.ipa`; artefakty żyją 7 dni; wymaga zalogowania do GitHuba).
   Rozpakuj ZIP (poza `.ipa` jest w nim mały plik `client-id-ok` – znacznik budowy, zignoruj go).
2. Zainstaluj plik przez AltStore – wtedy aplikacja jest w **My Apps** i AltStore odnawia ją sam (część 4): zapisz
   `Regulated-Day.ipa` na iPhone'a (np. na OneDrive i otwórz go w aplikacji Pliki, albo AirDrop) i w AltStore:
   **My Apps** → **+** → wybierz plik. Zapasowo, gdy to nie zadziała: ikona AltServer w zasobniku →
   **Sideload .ipa…** → wskaż `Regulated-Day.ipa` → swój iPhone. Uwaga: aplikacja zainstalowana przez „Sideload .ipa”
   nie pojawia się w My Apps, AltStore jej nie odnawia ani nie aktualizuje – po 7 dniach przestaje się uruchamiać i
   trzeba ją zainstalować ponownie, ręcznie.

Aplikacja ma ikonę „Regulated Day” na ekranie głównym iPhone'a.

## 4. Odnawianie podpisu co 7 dni

Darmowe Apple ID podpisuje aplikacje na **7 dni**. Po tym czasie aplikacja przestaje się uruchamiać (dane są
bezpieczne – leżą na OneDrive i w pamięci aplikacji).

- AltStore odnawia podpis **sam**, gdy AltServer działa na komputerze, a komputer i iPhone są w tej samej sieci Wi-Fi
  **i** w iTunes jest włączone „Synchronizuj z tym iPhone'em przez Wi-Fi” (część 2, krok 3) – inaczej AltServer na
  Windows odnowi podpis tylko przy podłączonym kablu. Komputer musi być włączony; zostaw AltServer w zasobniku
  (autostart: menu AltServer → **Launch at Login**).
- Ręcznie: AltStore → **My Apps** → **Refresh All** (ten sam warunek: AltServer w zasobniku, ta sama sieć, synchronizacja przez Wi-Fi w iTunes). Zrób to
  w dniu, w którym zobaczysz „1 dzień” przy aplikacji, nie dopiero po wygaśnięciu.
- Aplikacja sama pokazuje termin: **Więcej → Telefon i synchronizacja → „Podpis ważny do …”** (na czerwono w ostatniej dobie)
  i dobę przed nim daje powiadomienie „Podpis RD może wygasnąć jutro – jeśli AltStore go nie odświeżył, otwórz AltStore” (gdy
  powiadomienia telefonu są włączone i iOS na nie zezwala). Termin czyta z profilu, którym AltStore ją podpisał, przy każdym
  otwarciu i powrocie aplikacji na ekran – po odświeżeniu w AltStore nowy termin widać od razu.
- **Dotyczy aplikacji z AltStore.** Aplikacja zainstalowana przez AltServer „Sideload .ipa” nie jest w **My Apps**
  i nie jest odnawiana – trzeba ją co 7 dni instalować ponownie; dlatego instaluj przez **My Apps** → **+** (część 3).
- **Drugi komputer (np. laptop obok PC):** podpis może odnawiać każdy komputer z AltServerem – Apple ID i podpis trzyma
  AltStore na iPhonie, AltServer tylko wykonuje odnowienie. Odnawia ten, który AltStore znajdzie w sieci; gdy włączone
  są oba, nic się nie gryzie. Uwaga na podobne nazwy: **AltServer** to program na komputerze (ikona przy zegarze),
  **AltStore** to aplikacja na iPhonie – tę już masz. Na drugim komputerze zrób z części 2 tylko kroki 1–3: iTunes
  i iCloud ze strony Apple, **zainstaluj program AltServer** (z **Launch at Login**), kabel → „Ufaj temu komputerowi”
  → **„Synchronizuj z tym iPhone'em przez Wi-Fi”**. W menu ikony AltServer na drugim komputerze **nie** klikaj
  **Install AltStore** (krok 4 – wgrywa aplikację AltStore na iPhone'a od nowa): ponowna instalacja z innego komputera
  może unieważnić obecny podpis – aplikacje przestaną się uruchamiać do odświeżenia. Gdyby AltServer przy
  pierwszym odnowieniu zapytał o Apple ID, podaj to samo konto. Sprawdzenie: wyłącz AltServer na pierwszym komputerze
  i na iPhonie AltStore → **My Apps** → **Refresh All**. Limit 3 aplikacji i 7 dni się nie zmienia.
- **Limit:** darmowe Apple ID pozwala na **3 aplikacje** podpisane naraz; sam AltStore liczy się jako jedna, więc
  Regulated Day to druga. Jeśli instalujesz inne aplikacje przez AltStore, usuń te, których nie używasz.

## 5. Pierwsze uruchomienie aplikacji

1. **Logowanie Microsoft (krok 1 z 2).** „Zaloguj w Microsoft” otwiera stronę logowania. Zaloguj się kontem, na którego
   OneDrive jest folder danych RD, i zaakceptuj zgodę (pliki OneDrive, dostęp offline). Po zalogowaniu iOS zapyta, czy
   otworzyć Regulated Day – potwierdź. Gdy zamiast przycisku jest tekst „Ta wersja aplikacji nie ma jeszcze rejestracji
   w Azure”, `.ipa` zbudowano bez identyfikatora – patrz część 1 i „Kłopoty”.
2. **Folder danych (krok 2 z 2, D811).** Telefon sam szuka folderów z `rd.json` na Twoim OneDrive i pokazuje nazwę oraz
   komputery, które w nim pracują. Przy jednym folderze sprawdź, że to ten z komputera, i dotknij **Połącz z tym
   folderem**; przy kilku wybierz właściwy z listy. Folderu nie zakładasz na telefonie – zakłada go komputer.
3. **Pierwsza kopia.** Telefon pobiera folder (plan, ustawienia, ostatnie 98 dni dzienników); pasek pokazuje postęp.
   Starsze dni i załączniki pobiera na żądanie. Potem otwiera się „Dziś”. Od tej chwili aplikacja startuje z kopii
   w telefonie, także bez sieci. Gdy pierwsza kopia się przerwie (zamknięta aplikacja, brak sieci), po ponownym
   uruchomieniu wraca jej ekran z postępem i kończy pobieranie przed „Dziś”; bez sieci – „Spróbuj ponownie”, a po powrocie
   do aplikacji albo sieci kopia wznawia się sama (D838, D855). Telefon prosi iOS o trwałą pamięć; gdy iOS mimo to usunie
   kopię, telefon pobiera ją od nowa i mówi, że zmiany niewysłane wcześniej mogły przepaść (D851).
4. **Powiadomienia (D806, D819, D842).** W Więcej → **Telefon i synchronizacja** → „Powiadomienia na telefonie” – włącz; gdy iOS jeszcze nie pytał,
   karta z przyciskiem „Włącz powiadomienia” wywoła jego pytanie o zgodę. Po odmowie iOS pod przełącznikiem stoi zdanie z drogą:
   Ustawienia iOS › Powiadomienia › Regulated Day (iOS pyta tylko raz). O zgodę pyta tylko ta karta; bez zgody aplikacja
   nie planuje powiadomień (D892).
   Telefon planuje z wyprzedzeniem zwykłe powiadomienia (np. „za 5 min” przed blokiem); plan odświeża się przy
   każdym przejściu w tło i co 10 minut na pierwszym planie, więc **otwórz aplikację co kilka dni**. Dźwięk jest tylko
   na jednym urządzeniu: gdy któryś komputer jest obecny, telefon powiadamia **bez dźwięku**; powiadomienia
   zaplanowane dalej niż 12 godzin naprzód są zawsze ciche (telefon nie wie, czy komputer będzie wtedy obecny).
5. **Telefon jako pilot (D809).** Zmieniasz plan, timer, wpisy i ustawienia jak na komputerze, ale telefon nie daje
   obecności „przy komputerze”, regeneracji z używania komputera ani „ciągu przy komputerze”. Dzień spędzony tylko z
   telefonem bez odpowiedzi w rytuale i bez zamknięcia dnia zamraża się jak dzień bez obecności (D814).
6. **Prowadzenie dnia (D805).** Gdy żaden komputer nie jest włączony, telefon prowadzi dzień sam – tworzy go, uruchamia
   działania automatyczne i kończy blok – ale tylko wtedy, gdy aplikacja jest na pierwszym planie. Gdy komputer jest
   obecny, zawsze on prowadzi.

### Co jest inne niż na komputerze

- Dolne menu: **Dziś · Tydzień · + · Sprawy · Szukaj · Więcej** (D823). „+” to „Do Skrzynki” (szybki zapis do Skrzynki); „Więcej” – pozostałe ekrany
  i „Telefon i synchronizacja” (konto, folder, synchronizacja, powiadomienia, rozmiar tekstu, dziennik).
- **Więcej miejsca w „Dziś” (D883):** górę ekranu (linia synchronizacji i pasek „Teraz”), pas pul energii G E B C obok osi
  i dolne menu chowasz bursztynowym uchwytem ze strzałką albo przesunięciem palcem samego panelu do krawędzi (góra w górę, pule
  w prawo, menu w dół). Zostaje mały uchwyt przy krawędzi – dotknij go albo pociągnij do środka, a panel wróci. Uchwyt schowanej
  góry ma kropkę: różową przy błędzie synchronizacji, bursztynową, gdy zmiany czekają na wysłanie. Telefon pamięta, co schowałeś;
  inne ekrany pokazują wszystko. Przy rozwiniętym pasku „Teraz” przesunięcie palcem w górę przewija pasek – górę chowasz wtedy
  uchwytem pod nim.
- Panel bloku i okna otwierają się jako arkusze od dołu. Gesty: przytrzymanie bloku (menu i zaznaczanie), przeciąganie
  i rozciąganie bloków na osi. Cofanie: „Cofnij” w dymku (na telefonie stoi 20 s) albo „⋯” dnia →
  „Cofnij ostatnią zmianę” (D862).
- W Ustawieniach sekcje **tylko komputera** (pasek pulpitu, autostart, kopie, aktualizacje, Dane, Informacje) zastępuje
  jedna linia „Na komputerze: …” (D812, D818). Wersję aplikacji znajdziesz w Więcej → Telefon i synchronizacja.
- Tylko na komputerze (D817): dodawanie załączników z plików i „Pokaż w folderze”, eksport CSV, import zjazdów (PDF).
  Załączniki obejrzysz w aplikacji (obraz, PDF, tekst).
- Telefon nie jest do wyboru jako „Komputer nagrywający” (D816).
- **Ostrzeżenie o wersji (D810, D815):** gdy na komputerze jest nowsza wersja RD niż na telefonie albo komputer ma wersję
  sprzed obsługi telefonu (sprzed 1.48.0), telefon pokazuje stały baner, ale zapisuje dalej. Zaktualizuj telefon
  (AltStore → My Apps → Update) albo komputer.

## 6. Synchronizacja

- Telefon wysyła i pobiera zmiany przy otwarciu aplikacji, co 30 sekund, gdy jest otwarta, chwilę po każdej
  zmianie i przy przejściu do tła. Zmiana z telefonu dociera na komputer po synchronizacji OneDrive (zwykle do minuty),
  a zmiana z komputera na telefon – po następnym przebiegu synchronizacji telefonu.
- Bez sieci zmiany zapisują się w telefonie i wysyłają, gdy sieć wróci. Przed zmianą folderu telefon ostrzega o
  zmianach, które nie zdążyły wyjść.
- **Konflikt:** gdy plik zmienił się na OneDrive, a telefon ma swoją zmianę, nic nie przepada – wersja z telefonu
  trafia obok jako kopia z końcówką `-IPHONE-<czas>`, a RD pyta, którą wersję zostawić – na telefonie i na komputerze,
  odpowiedź na jednym wystarczy. Na telefonie wersje są podpisane „ten telefon” i nazwą komputera, a „Zostaw moje”
  zostawia zmianę z telefonu; na komputerze „tutaj” to wersja komputera, a „tam” – telefonu. Gdy rekordu
  nie ma już w folderze danych (przeniesiony albo usunięty poza RD), komputer nie przywraca go z takiej kopii – zmiana
  z telefonu trafia do Historii rekordu, z krótką informacją (D885, D889).
- **Historia (D837):** ta sama na telefonie i komputerach – telefon wysyła swoje wersje na OneDrive, a wersje rekordu
  pobiera, gdy je otwierasz (Historia, „Ostatnio usunięte”, przywracanie). Bez sieci wersji, których telefon jeszcze nie
  ma, nie otworzysz, a łączenie kopii konfliktowej rekordu, którego pliku nie ma, czeka na sieć.
- **Miejsce w telefonie (D844):** załączniki i dni starsze niż 98 dni, nieotwierane na telefonie od 30 dni, znikają
  z telefonu (nie z OneDrive) i pobierają się znowu przy otwarciu, gdy jest sieć.
- **Błędy:** błąd zapisu w pamięci telefonu podaje przyczynę (np. „Brak miejsca w pamięci telefonu – zwolnij miejsce,
  zmiany czekają”, D853). Więcej → **Telefon i synchronizacja** → „Dziennik synchronizacji” – ok. 200 ostatnich błędów
  synchronizacji (bez tokenów i treści plików) z przyciskiem „Kopiuj” do schowka (D840).

## 7. Nowe wersje bez AltStore (D833)

- Większość nowych wersji zmienia tylko **ekrany** (wszystko, co widzisz w aplikacji). Te telefon pobiera sam z wydania
  na GitHubie – bez komputera i bez AltStore: sprawdza przy otwarciu i powrocie na ekran (najwyżej co 6 godzin) albo od
  razu po **Sprawdź teraz** w Więcej → Telefon i synchronizacja → „Wersja ekranów”.
- Pobraną wersję telefon sprawdza (podpis cyfrowy RD, rozmiar, suma SHA-256) i włącza ją dopiero **przy następnym
  uruchomieniu**: „Nowa wersja RD włączy się przy następnym uruchomieniu”. Nic nie restartuje się samo. Paczka, która
  nie przeszła sprawdzenia, jest pomijana do następnej wersji; **Sprawdź teraz** pobiera ją ponownie.
- **Powrót:** gdy nowa wersja nie wystartuje (pusty ekran przez 20 sekund na ekranie, błąd przy starcie, aplikacja
  zamknięta przed pierwszym ekranem), telefon wraca do poprzedniej dobrej wersji – od razu albo przy następnym
  uruchomieniu. Gdy poprzednia wystartuje, nowej już nie pobiera i czeka na następną. Gdy poprzednia też nie wystartuje,
  winne są dane albo pamięć telefonu, nie nowa wersja – telefon spróbuje jej znowu przy następnym uruchomieniu. Wersja
  wbudowana w aplikację jest zawsze dostępna.
- **Aktualizuj automatycznie** (domyślnie włączone): wyłączone – telefon nic nie pobiera i od następnego uruchomienia
  używa wersji wbudowanej w aplikację. Gdy coś działa źle po aktualizacji ekranów, wyłącz i uruchom aplikację ponownie.
- Linia „Wersja ekranów” mówi, która wersja działa: pobrana (z numerem) albo wbudowana.
- **AltStore jest nadal potrzebny**, gdy wersja zmienia część natywną aplikacji (logowanie, pęk kluczy, powiadomienia,
  wygląd ikony) – telefon pokaże wtedy „Nowa wersja X wymaga aktualizacji w AltStore (My Apps → Update)” – oraz do
  odnawiania podpisu co 7 dni (część 4). Wersję z AltStore telefon uznaje za najnowszą, gdy jest co najmniej tak nowa
  jak pobrana; starsze pobrane usuwa.
- Dane i logowanie zostają przy każdej zmianie wersji ekranów (ten sam schowek aplikacji).

## Prywatność

Dane są tylko w telefonie (kopia folderu w pamięci aplikacji) i na Twoim OneDrive – jak na komputerze. Aplikacja łączy
się z Microsoft (logowanie, OneDrive) i – gdy „Aktualizuj automatycznie” jest włączone – z GitHubem, skąd pobiera opis
najnowszej wersji ekranów i jej paczkę (bez wysyłania jakichkolwiek danych; część 7). Token odświeżania jest w pęku kluczy iOS (Keychain), tylko na tym
iPhonie; po usunięciu i ponownej instalacji aplikacji (i po przeniesieniu kopii zapasowej na inny iPhone) trzeba zalogować się
od nowa – przy zachowanym folderze tym samym kontem, do którego należy folder. „Wyloguj” (Więcej → Telefon i synchronizacja albo ekran
wyboru folderu) usuwa z telefonu konto i kopię folderu (nie rusza OneDrive). Wylogowuje dopiero drugie dotknięcie;
pierwsze mówi, ile niewysłanych zmian telefonu przepadnie, i daje „Anuluj” (D876).

## Kłopoty

| Objaw | Co zrobić |
| --- | --- |
| Aplikacja nie startuje po tygodniu | Wygasł podpis. Najpewniej: podłącz iPhone'a kablem, AltServer w zasobniku → AltStore → My Apps → Refresh All. Żeby się nie powtarzało: w iTunes włącz „Synchronizuj z tym iPhone'em przez Wi-Fi” (część 2, krok 3) i trzymaj komputer w tej samej sieci Wi-Fi co iPhone. Nie traci się danych. Jeśli aplikacji nie ma w My Apps (zainstalowano ją przez AltServer „Sideload .ipa”), AltStore jej nie odnowi: zainstaluj `.ipa` ponownie przez My Apps → + (część 3). |
| AltStore zgłasza brak iTunes / iCloud | Zainstalowano wersje z Microsoft Store. Odinstaluj je i zainstaluj wersje ze strony Apple (część 2). |
| Brak opcji „Tryb dewelopera” | Zainstaluj najpierw AltStore na iPhonie (część 2, krok 4); opcja pojawia się dopiero po aplikacji spoza App Store. |
| „Ta wersja aplikacji nie ma jeszcze rejestracji w Azure” | `.ipa` zbudowano bez identyfikatora. Ustaw `RD_CLIENT_ID` (część 1), uruchom ponownie wszystkie zadania przebiegu CI (Re-run all jobs) i zainstaluj nową `.ipa`. |
| Logowanie kończy się błędem „AADSTS…” albo „redirect URI” | W rejestracji sprawdź adres przekierowania `regulatedday://auth` (platforma „Aplikacje mobilne i klasyczne”) i „Zezwalaj na przepływy klienta publicznego” = Tak (część 1, kroki 3–4). |
| Logowanie wraca bez zalogowania | Odrzuciłeś zgodę albo wybrałeś inne konto Microsoft niż to z OneDrive z danymi – wyloguj się i zaloguj właściwym. |
| „Na tym koncie nie znalazłem folderu z plikiem rd.json” | To inne konto Microsoft niż na komputerze albo OneDrive jeszcze nie zaindeksował nowego folderu (kilka minut) – „Szukaj ponownie”. Folder zakłada komputer; sprawdź go w Ustawieniach komputera. |
| „Zaloguj ponownie” na pasku | Microsoft unieważnił logowanie (zmiana hasła, długa przerwa). Dotknij „Zaloguj ponownie” na banerze u góry ekranu (D867); Więcej → Telefon i synchronizacja mówi tylko stan. Na ekranie wyboru folderu i pierwszego pobierania ten sam przycisk stoi pod tekstem – po zalogowaniu aplikacja wraca do przerwanego kroku (D841). |
| „Nie udało się wczytać kopii folderu” | Pamięć aplikacji nie dała się odczytać przy starcie. „Spróbuj ponownie”; kopia folderu i niewysłane zmiany zostają na telefonie. Gdy i druga próba się nie uda, ekran daje też „Inny folder” i „Wyloguj” – oba usuwają kopię folderu z telefonu, więc niewysłane zmiany mogą przepaść; pierwsze dotknięcie tylko pyta, drugie usuwa (D890). Gdy pamięć tylko nie odpowiedziała przez minutę (przyczyna „…nie wczytała się w ciągu minuty”), ekran daje sam „Spróbuj ponownie” – taka próba się nie liczy (T4821). |
| „Pamięć aplikacji jest niedostępna – kopia folderu jest tymczasowa…” | Pamięci aplikacji (IndexedDB) nie da się użyć (także gdy nie otwiera się przy starcie) albo usuwanej kopii folderu nie dało się wyczyścić. Aplikacja działa na kopii tylko do zamknięcia – zmiany, które nie zdążą się wysłać na OneDrive, przepadną. Przy następnym uruchomieniu spróbuje znowu; gdy komunikat wraca, usuń aplikację i zainstaluj ją ponownie (D896, T4733). |
| „Pamięć telefonu nie działa – zmiany zapisują się tylko na OneDrive…” | iOS odciął aplikacji pamięć w trakcie pracy i nie dała się otworzyć ponownie. Zmiany i tak poszły na OneDrive; gdy nic już nie czeka, zamknij aplikację i otwórz ją ponownie. Pasek znika sam, gdy pamięć znowu działa (D834). Gdy pamięć nie otworzyła się już przy starcie – zamiast paska stoi komunikat „Pamięć aplikacji jest niedostępna…” (D896). |
| „Kopia folderu zniknęła z pamięci telefonu…” | iOS usunął kopię folderu (mało miejsca); telefon pobrał ją od nowa z OneDrive. Zmiany niewysłane przed tym mogły przepaść – sprawdź ostatnie zmiany z telefonu (D851). |
| Brak powiadomień | Gdy iOS jeszcze nie pytał: karta „Włącz powiadomienia” w Więcej → Telefon i synchronizacja – tylko ona wywołuje pytanie iOS, a bez zgody aplikacja nic nie planuje (D892). Po odmowie: Ustawienia iOS → Regulated Day → Powiadomienia (zezwól). Do tego włącznik w Więcej → Telefon i synchronizacja i otwarcie aplikacji, żeby zaplanowała kolejne dni. Cisza przy obecnym komputerze jest zamierzona (D806). |
| Kopie `-IPHONE-` w folderze | Konflikt z komputerem – RD pyta o niego na komputerze (pasek „…spotkała się ze zmianą z innego komputera” → „Pokaż”) i na telefonie (baner „…spotkała się z inną zmianą” → okno „Zmiany do rozstrzygnięcia”); wybierz wersję albo „Przyjmij nowsze”. Kopia znika po odpowiedzi. |
| „Jest już wydanie, ale w AltStore brak aplikacji” | Wydanie dostaje `.ipa` po zakończeniu budowy telefonu, po wydaniu na Windows; odczekaj i odśwież źródło (AltStore 2.x: zakładka Sources → pociągnij w dół; w 1.x: Browse → Sources). Źródło zmienia się dopiero po dołączeniu `.ipa`; gdy zadanie wydania jest czerwone, sprawdź w nim komunikat (najczęściej brak `RD_CLIENT_ID`, część 1). |
| Po nowej wersji ekranów coś działa źle | Więcej → Telefon i synchronizacja → „Wersja ekranów”: wyłącz **Aktualizuj automatycznie** i uruchom aplikację ponownie – wraca wersja wbudowana w aplikację; dane zostają (część 7). Gdy nowa wersja nie wystartuje, telefon sam wraca do poprzedniej. |
| „Ta wersja aplikacji nie aktualizuje jeszcze ekranów sama” | Aplikacja bez klucza podpisu wersji ekranów (np. sprzed tej funkcji) – nowe wersje instalujesz w AltStore (My Apps → Update), jak dotąd. |
