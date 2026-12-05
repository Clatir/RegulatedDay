# Sesja B (noc 4→5.12): błąd „tego bloku już nie ma” – czerwony dymek w prawym dolnym rogu

Pracujesz w repozytorium Clatir/RegulatedDay. Działasz **w pełni autonomicznie przez 12 godzin** (od startu do ok. 10:30
czasu polskiego 5.12). Użytkownik śpi: nie zadawaj pytań i nie czekaj na „dalej”. Każdy wybór rozstrzygasz według
rekomendacji i zapisujesz go jako decyzję „przyjętą bez pytania” do potwierdzenia rano. Zasady z `CLAUDE.md` i skill
`etap` obowiązują poza pauzą do „dalej” i pytaniami.

## Zgłoszenie (słowa użytkownika, 4.12)
„Czasem gdy chcę zamknąć dzień albo nacisnąć jakąś inną funkcję, to pokazuje się, że tego bloku już nie ma, czy jakiś
taki podobny błąd” – czerwony dymek (`toast(…, 'error')`) w prawym dolnym rogu okna. Nie wiadomo dokładnie, jaki tekst
ani przy którym działaniu – ustal to z kodu i testów.

## Start
1. Gałąź startowa: `claude/intelligent-euler-jv28mb` (wpis 26 w `docs/postep.md`). Utwórz z niej `claude/blok-nie-ma`.
2. Przeczytaj `docs/postep.md` (punkt 26) i reguły modułów, których dotkniesz (`.claude/rules/*.md` z `paths:`).

## Śledztwo
- Kandydaci (punkt wyjścia, nie lista zamknięta): `BLOCK_GONE` „Tego bloku już nie ma w planie.” w
  `src/main/widget.ts`; „tego wiersza już nie ma” w `src/main/data/folder.ts` (odpowiedź rytuału – `ritualAnswer` – na
  wiersz, którego już nie ma: widok rytuału nieaktualny, odświeżany co minutę i po zmianie danych); „tego bloku już
  nie ma” w `src/main/data/hub.ts` (`ownerAlive`); „…już nie ma w planie dnia” w `src/main/data/series.ts`;
  `STEP_GONE`, „Tej sprawy już nie ma.” w `src/shared/engine/steps.ts`. Znajdź wszystkie podobne teksty (Grep
  „już nie ma”, „nie ma już”) i każdą drogę, którą trafiają do czerwonego dymka.
- Szukaj przyczyn typowych: nieaktualny widok (id wiersza / bloku zmienia się po przeliczeniu, np. po zmianie minuty,
  po „Zgadza się” innego wiersza, po synchronizacji z drugim komputerem albo telefonem), wyścig dwóch kliknięć, blok
  usunięty / przeniesiony / zaparkowany, a okno albo pasek trzyma stary stan, zamknięcie dnia przy rytuale liczonym
  przed chwilą, dzień po 04:00 (dzień logiczny).
- Każdą potwierdzoną przyczynę odtwórz testem (unit / web / E2E), który na obecnym kodzie pada. Stałe id wierszy
  rytuału albo ponowne przeliczenie i ponowienie zamiast błędu – Twoja T-decyzja; zachowanie widoczne (np. cichy
  sukces zamiast dymka, inny tekst) – decyzja przyjęta bez pytania z alternatywami w raporcie. Zasada D72: nic nie
  blokuje, a błąd, którego użytkownik nie może naprawić, nie powinien straszyć czerwienią.
- Jeśli czegoś nie da się rozstrzygnąć bez danych użytkownika: dodaj ślad w `main.log` (które działanie, jakie id,
  stan widoku), żeby następne wystąpienie dało się zdiagnozować, i opisz w raporcie, co sprawdzić w logu.

## Sposób pracy
- **Model (wyjątek od D351 na prośbę użytkownika 4.12 – błąd może mieć głębszą przyczynę):** główna sesja na
  **Fable 5.2 · high** i **śledztwo prowadzi sama** – czyta przepływ od kliknięcia (okno / pasek / telefon) przez IPC,
  `DataHub`, kolejkę zapisów, synchronizację kopii do silnika dnia i z powrotem; nie zleca go wykonawcy. Hipotezy
  sprawdza testem, nie tylko czytaniem. Poprawki z testami pisze `wykonawca-opus` według jej diagnozy (jego kontekst
  zostaje na rundy przeglądu – SendMessage). `/code-review` xhigh, najwyżej 3 rundy (D551). Każda poprawka z testem,
  który bez niej pada; pełne testy raz przed commitem.
- Jeśli przyczyn jest kilka albo sięgają architektury (np. id wierszy / bloków niestabilne między przeliczeniami):
  napraw to, co bezpieczne w tę noc, a większą przebudowę opisz w raporcie jako plan z wariantami (primary /
  secondary) do decyzji rano – nie zaczynaj jej bez zgody.
- Numery: decyzje **D940–D959**, techniczne **T5200–T5299** (sesja A ma D913–D939 i T5000–T5199).
- Wersja: **1.51.1**, jeśli scalasz przed sesją A; jeśli A wydała już 1.52.0 – **1.52.1**. Odbiór w `docs/odbior.md`.
- `docs/postep.md`: swój wpis jako punkt 28 (nie ruszaj punktu 27 sesji A); ≤ 20 KB.

## Koordynacja z sesją A (lżejsze zamknięcie dnia, 1.52.0)
- Sesja A zmienia rytuał (`RitualPanel.tsx`, `engine/ritual.ts`, kalibracja, pasek). Trzymaj poprawki małe i lokalne,
  żeby scalenie było proste. Do `main` pisze naraz jedna sesja: przed scaleniem `git fetch origin main`, scal `main` u
  siebie, rozwiąż konflikty (wpisy obu sesji zostają), poczekaj, aż otwarty PR sesji A nie ma CI w toku.
- PR otwierasz i scalasz sam, gdy CI zielone (D285); potem sprawdź wydanie.

## Raport na 7:00 (czas polski, 5.12)
- Do **6:30** opublikuj raport graficzny (artefakt, typ Design – `guide` z intent „design”): przyczyny znalezione
  (z dowodem: test, plik:linia), co poprawione, co tylko zalogowane, decyzje przyjęte bez pytania i **alternatywy**.
  Dla każdej zmiany widocznej (tekst dymka, zachowanie) makieta **primary** i **secondary** obok siebie, w wyglądzie
  aplikacji (ciemny „Pokój lo-fi”, Outfit/DM Mono).
- Ten sam skrót tekstem w `docs/noc-5-12/sesja-b.md` (link do raportu, PR, wersja, testy, uwagi na później), commit i
  push na swoją gałąź (`claude/blok-nie-ma`) do 6:30 – sesja A o 6:45 czyta ten plik do raportu zbiorczego; nazwy
  gałęzi i ścieżki nie zmieniaj.
- Po 7:00 pracuj dalej do końca okna i dopisuj zmiany do raportu i pliku.
