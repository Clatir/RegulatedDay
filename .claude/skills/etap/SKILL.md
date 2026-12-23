---
name: etap
description: Rytm etapu Regulated Day – komunikat „Przed etapem N”, zamknięcie etapu (testy, /code-review, commit, wpis w docs/postep.md, lista do odbioru w docs/odbior.md), PR, scalanie (D285), wydanie i czekanie na CI. Użyj przed rozpoczęciem i po zakończeniu każdego etapu oraz przed wydaniem.
---

# Etap – Regulated Day

Wszystkie wiadomości do użytkownika po polsku. Pytania zawsze klikalne (AskUserQuestion), z rekomendacją na pierwszym miejscu;
brak odpowiedzi = rekomendacja, praca nie staje. Co pytać, a co rozstrzygać samemu – skill `profil-decyzji` (D1084).

## Przed etapem N (zapisz skrót w `docs/postep.md`)
1. **Co trzeba wiedzieć** – zakres z `docs/plan.md`, stan poprzedniego etapu, rzeczy otwarte, ryzyka.
2. **Pytania** – tylko klasa (c) profilu, jedną serią; pod nią lista „Rozstrzygam sam według profilu” (co · wybór ·
   reguła). Sprawy techniczne rozstrzygnij sam jako T-decyzję. Na początku paczki: lista „Do przejrzenia” z poprzedniej
   (pozycje bez odpowiedzi → „zostaw”, `.claude/profil-projektu.md` „Zapis”).
3. **Co przygotować** – sprzęt, programy, uprawnienia, czas na ręczne sprawdzenia.
4. **Model i thinking** – główna sesja Opus · high (D351); test i poprawkę pisze wykonawca z kolumny „Wykonawca”
   w `docs/plan.md` (agenty globalne `~/.claude/agents/` + `.claude/wykonawca.md`, D349; brak `~/.claude/agents/`, np. w chmurze – `general-purpose` z `model` i `effort` z `.claude/wykonawca.md`, sekcja „Który wykonawca”, i poleceniem przeczytania tego pliku); szacunek z planu, a po etapie czas faktyczny w postępie.
   W ciągu (D317) „Przed etapem” tylko na jego początku – pytania o wygląd całego ciągu z góry.

## Po etapie
1. Testy: w trakcie tylko powiązany plik (`--reporter=dot`); przed commitem raz `npm run typecheck`, `npm test`,
   `npm run build`, `npm run lint`, `npx playwright test`. Każda poprawka z testem, który bez niej pada.
2. `/code-review` według zasad przeglądu niżej (D351).
3. Commit, push gałęzi `claude/<wersja>-<opis>`, PR z opisem po polsku.
4. Wpis w `docs/postep.md`: zakres, decyzje (D… / T…; decyzje według profilu także w „Do przejrzenia”), testy, czas faktyczny, „Uwagi na później”, rzeczy otwarte –
   zwięźle; reguła albo pułapka modułu → `.claude/rules/<moduł>.md`; zmiany dla użytkownika → `CHANGELOG.md` (sekcja
   nowej wersji; czytaj tylko początek pliku – `Read` z `limit` ok. 60).
5. Punkty do odbioru na Windows w `docs/odbior.md` (`E<n>.<k>`). Pełny opis w „Wszystkie punkty” przy swoim etapie,
   po numerze (`#### E<n>.<k> Tytuł (wersja)`): pole `- [ ] Odebrane`, linia **Automatycznie:** (które testy już to
   sprawdzają – Ty: rzut oka) albo **Tylko Ty:** (czego testy nie widzą: pulpit, powiadomienia, OneDrive, sprzęt)
   i trzy części: **Jak sprawdzić** (kroki), **Oczekiwany efekt** (wprost, co ma się stać), **Nie przechodzi, gdy** (2–4
   konkretne błędy, które blokują odbiór). W „Do odebrania” krótki wpis `- [ ] E<n>.<k> Tytuł` w pasującej grupie
   kolejności, a punkt „Tylko Ty” także na tej liście. Odebrany: `- [x] Odebrane <data>` na miejscu, znika z „Do
   odebrania”; przy zamknięciu etapu opisy odebranych przenieś do `docs/archiwum/odbior-odebrane.md` pod nagłówek ich
   etapu (T536, numer się nie zmienia); w `docs/postep.md` tylko odnośnik.
6. Pauza do „dalej” (w ciągu z `docs/plan.md` dopiero na jego końcu albo przy bramie – D317) – z informacją, czy `/clear` jest teraz bezpieczny (zasada w `CLAUDE.md`): PR-y w toku i CI zapisane
   w `docs/postep.md`, wszystko wypchnięte. Po każdym scalonym PR zaproponuj `/clear` (D351).

## PR, scalanie (D285), wydanie
- Po wydaniu paczki (i w raporcie po nieobecności) pokaż listę „Do przejrzenia” z `docs/postep.md` (profil, rozdz. 7):
  „zostaw wszystko” albo wskazanie pozycji do zmiany; korekty → dziennik w `.claude/profil-projektu.md`.
- **Paczki (D413):** wydanie po 2–3 gotowych zadaniach sesji (np. raz na noc). Zadanie: pełne testy lokalne (lista wyżej)
  i `/code-review`, potem `git merge` do gałęzi paczki `claude/paczka-<opis>` – bez PR i bez CI; wpis w postępie i punkty
  odbioru jak dotąd (wersja – ta paczki). Paczka: `version` raz, jedna sekcja `CHANGELOG.md` dla wszystkich zadań, jeden PR
  do `main` z pełnym CI (Linux i Windows) i zasady scalania niżej bez zmian.
- Nowa wersja: `version` w `package.json` + sekcja `## X.Y.Z` w `CHANGELOG.md` (CI sprawdza `scripts/release-notes.mjs`).
- PR scalam sam, gdy CI na Linuksie i Windows jest zielone, nie ma konfliktu ani otwartych uwag i nic nie czeka na decyzję
  użytkownika. Po scaleniu sprawdzam, że zadanie Windows na `main` opublikowało wydanie (czerwone E2E na `main` = brak wydania).
- Na CI czekam jednym poleceniem w tle (`gh run watch <id> --exit-status`), nie wielokrotnym sprawdzaniem. Nowy push
  na gałąź PR przerywa bieżącą rundę (concurrency) – pushuję, gdy runda dała już wynik albo testuje stary kod.
- Kształt CI (T4833–T4837): Linux, Windows i iPhone ruszają razem; wynik i wydanie – job „Windows (instalator, pomocnik,
  E2E, aktualizacje)”. Czerwony Linux w PR przerywa cały bieg („cancelled” – przyczyna w adnotacji „Padło zadanie …”).
  Push na `main` z drzewem, które przeszło w PR, pomija testy – tylko buduje i wydaje.
- Windows CI: testy `tests/update` instalują aplikację – tylko w CI, nigdy na komputerze użytkownika.

## Przegląd i oszczędzanie tokenów (D351)
- Poziom `/code-review` według ryzyka: **xhigh** – silnik dnia, folder danych i synchronizacja, pasek pulpitu i okna,
  instalator i aktualizacje (zadania G); **high** – reszta kodu; **medium** – same dokumenty i konfiguracja.
- **Najwyżej trzy rundy na PR (D551):** pierwsza na całym diffie, druga i trzecia tylko na diffie poprawek z rundy
  poprzedniej. Czwarta tylko, gdy trzecia znalazła critical albo high – znowu tylko na nowych poprawkach. Poprawki po przeglądzie robi ten sam
  wykonawca (SendMessage – jego kontekst zostaje).
- **Co poprawiamy:** critical i high zawsze, z testem; medium – gdy da się napisać test, który bez poprawki pada
  (w dokumentach: oczywisty błąd). Reszta (low, nit, medium bez testu) → „Uwagi na później” we wpisie w postępie.
  Z przeglądu nie wchodzi zmiana zachowania widocznego dla użytkownika bez pytania. Fable tylko jako druga opinia
  przy znalezisku critical.
- Dobór modelu (relatywnie: Fable 5.1 ≈ 2,5× Opus 5.5 ≈ 5× Sonnet 5.5; Haiku 5.5 ≈ 1/40 Opus). Model zmieniaj tylko
  na granicy etapu razem z `/clear` – pamięć podręczna promptu jest osobna dla każdego modelu, stan przenosi
  `docs/postep.md`.
- `docs/postep.md` ≤ 20 KB (sprawdza `check-context`): stan, kolejka, wpis bieżącego zadania; po scaleniu PR wpis do
  `docs/archiwum/postep-ciag-<X>.md`, w postępie jedna linia w tabeli ciągu.
- Pełne testy przed commitem raz; w trakcie tylko powiązany plik. `npm test` lokalnie wypisuje kropki (T538).

## Lista „gotowe, gdy” – `docs/gotowe.json` (D1060)
- Na starcie etapu / paczki sesja główna wpisuje „gotowe, gdy” jako `items` (`id`, `opis`, `test`, `passes: false`), każdy z testem, który to sprawdza (brak testu → `"test": null`).
- Zmienia się tylko `passes` na `true` – po wyniku testu z tej sesji (sesja główna albo wykonawca); wpisów się nie usuwa, testów i opisów nie zmienia.
- Po wydaniu lista idzie do `docs/archiwum/gotowe-<wersja>.json`, w `docs/gotowe.json` zostaje `"items": []`. Bramka Stop pilnuje tych reguł.
