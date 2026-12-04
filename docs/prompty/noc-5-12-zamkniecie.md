# Sesja A (noc 4→5.12): lżejsze zamknięcie dnia – PC i telefon

Pracujesz w repozytorium Clatir/RegulatedDay. Działasz **w pełni autonomicznie przez 12 godzin** (od startu do ok. 10:30
czasu polskiego 5.12). Użytkownik śpi: nie zadawaj pytań i nie czekaj na „dalej”. Każdy wybór rozstrzygasz według
rekomendacji (opcja, którą sam postawiłbyś jako „Recommended”) i zapisujesz go jako decyzję „przyjętą bez pytania”
do potwierdzenia rano. Zasady z `CLAUDE.md` i skill `etap` obowiązują poza pauzą do „dalej” i pytaniami.

## Start
1. Gałąź startowa: `claude/intelligent-euler-jv28mb` (ma decyzje D907–D912 i wpis 26 w `docs/postep.md`). Utwórz z niej
   `claude/1.52-zamkniecie` i pracuj tam.
2. Przeczytaj `docs/postep.md` (punkt 26), D907–D912 w `docs/decyzje.md` (Grep po numerze), D319 i specyfikację
   „Rytuał zamknięcia” / „Kalibracja” (Grep po nagłówku, nie całość), reguły `.claude/rules/rytual.md`, `widget.md`,
   `widget-pulapki.md`, `telefon.md`, `telefon-ekrany.md`.
3. Makiety (wzór wyglądu i tekstów): https://claude.ai/artifact/9Xj7Xf5QoDkpgzy4itgxf8 – ekrany 1–3.

## Zakres (D907–D912)
- **D907, D909:** w rytuale zamiast wiersza na kategorię jedno pytanie „Jak minął dzień? lżej · jak zwykle · ciężej”
  (nieobowiązkowe); pod „Rozwiń bloki ▸” bloki dnia, każdy z oceną. Odpowiedź o dniu = ocena bloków bez własnej oceny.
- **D908:** ocena per blok; kalibracja składa ocenę kategorii z ocen bloków według minut. Stare zdarzenia `cost.felt`
  (per kategoria, od 29.10) muszą dalej się liczyć – nie gub danych, nie zmieniaj znaczenia zapisanych dni. Kształt
  zapisu (nowe zdarzenie czy pole) – Twoja T-decyzja; uwaga na `USER_EVENTS` w `folder.ts`, statystyki (`stats.ts`),
  `facts.ts`, podpowiedź z kalibracji (1.46.0) i starsze komputery/telefon czytające te same pliki.
- **D910:** rozwinięte bloki – zaznaczanie hurtem (pole, „Wszystkie”, kategoria, Shift+klik) i jedna ocena dla zaznaczonych.
- **D911:** po końcu bloku pasek: „Jak poszło? lżej · jak zwykle · ciężej · ×” – do odpowiedzi, „×” albo końca
  następnego bloku; nigdy dwie naraz. Ta sama ocena w panelu skończonego bloku w „Dziś”. Pasek zmienia tylko
  `DesktopBar.apply` (D229) – nic nad innymi aplikacjami.
- **D912:** „Wszystkie zrobione (N)” od 2 zadań, z „Cofnij”; klawiatura rytuału (↑↓, Enter, 1/2/3, Spacja, Ctrl+Enter)
  – nie koliduj z istniejącymi skrótami okna (sprawdź `lib/escape.ts`, paletę Ctrl K, Ctrl+1…).
- **Telefon (`src/mobile`, `CompactContext`):** to samo w rytuale telefonu; pasek nie istnieje – ocena z biegu po
  „Skończyłem” w panelu bloku nad osią (`phone-block-panel`); klawiatura tylko tam, gdzie ma sens; pola dotyku jak
  D898–D904. Testy Swift / symulator – jak przy 1.49–1.51.

## Sposób pracy
- Główna sesja: Opus 5.5 · high. Testy i kod pisze `wykonawca-opus` (silnik, kalibracja, pasek) – możesz podzielić na
  części (silnik + dane → rytuał w oknie → pasek → telefon). `/code-review` xhigh, najwyżej 3 rundy (D551).
- Każda zmiana z testem, który na starym kodzie pada. Pełne testy raz przed commitem (lista w skillu `etap`).
- Numery: decyzje **D913–D939**, techniczne **T5000–T5199** (druga sesja ma inne zakresy – nie wychodź poza swoje).
- Wersja **1.52.0** (CHANGELOG – czytaj tylko początek). Punkty odbioru `docs/odbior.md` (np. ZD.1…).
- `docs/postep.md`: swój wpis jako punkt 27 (nie ruszaj punktu 28 drugiej sesji); ≤ 20 KB.

## Koordynacja z sesją B (błąd „tego bloku już nie ma”)
- Do `main` pisze naraz jedna sesja. Przed scaleniem: `git fetch origin main`, scal `main` u siebie, rozwiąż konflikty
  (w `docs/postep.md`, `CHANGELOG.md`, `package.json` zostaw wpisy obu sesji), poczekaj, aż otwarty PR drugiej sesji
  nie ma CI w toku (`gh api "repos/Clatir/RegulatedDay/pulls?state=open"`). Jeśli B wydała już wersję ≥ 1.52.0,
  podnieś swoją ponad nią.
- PR otwierasz i scalasz sam, gdy CI (Linux + Windows + iPhone) zielone (D285); potem sprawdź wydanie `v1.52.0`.

## Raport na 7:00 (czas polski, 5.12)
- Do **6:30** opublikuj raport graficzny (artefakt, typ Design – `guide` z intent „design”): co zrobione, co w toku,
  decyzje przyjęte bez pytania, **alternatywy** każdej z nich. Dla każdej kwestii wizualnej makieta **primary**
  (wybrana) i **secondary** (alternatywy) obok siebie, w wyglądzie aplikacji (ciemny „Pokój lo-fi”, Outfit/DM Mono).
- Ten sam skrót tekstem w `docs/noc-5-12/sesja-a.md` (link do raportu, PR, wersja, testy, czas, uwagi na później),
  commit i push na swoją gałąź do 6:30.
- **Raport zbiorczy (6:45):** `git fetch origin claude/blok-nie-ma`, przeczytaj `docs/noc-5-12/sesja-b.md` z tej gałęzi
  (`git show origin/claude/blok-nie-ma:docs/noc-5-12/sesja-b.md`) i dodaj do swojego raportu graficznego pierwszą
  stronę „Noc 4→5.12 – obie sesje”: obie części (A i B) z linkami do PR, wersji i raportu B. Jeśli pliku B nie ma –
  napisz to wprost na tej stronie. Gotowe do 7:00; link do raportu zbiorczego dopisz do `docs/noc-5-12/sesja-a.md`.
- Po 7:00 pracuj dalej do końca okna i dopisuj zmiany do raportu i pliku.
