# RegulatedDay (RD)

Osobista aplikacja na Windows (Electron, jak FinancialIntel i ICTTJ): planowanie dnia z modelem energii i regeneracji.
Interfejs po polsku. Repozytorium publiczne (`Clatir/RegulatedDay`) – bez danych użytkownika i osobistych treści (D279).
Kompas jest indeksem: bez mapy kodu, kroniki wydań i dziennika commitów.

## Zasady współpracy
- **Przed każdym etapem** komunikat „Przed etapem N”: co trzeba wiedzieć, pytania z rekomendacją (zawsze klikalne;
  brak odpowiedzi = rekomendacja), co przygotować, model i thinking. **Po etapie:** testy → `/code-review` → commit
  → wpis w `docs/postep.md` → lista „do sprawdzenia” na Windows → pauza do „dalej”. Bez „dalej” nie zaczynaj kolejnego
  etapu.
- **Zachowanie widoczne – skill `profil-decyzji`** (D1084; raz na sesję): sprawę, która przechodzi jego test,
  rozstrzygasz sam (także przy obecności użytkownika) z dopiskiem „wg profilu R… – do przejrzenia” i pozycją w
  `docs/postep.md` „Do przejrzenia”; strefy „zawsze pytaj” – pytanie. Część RD: `.claude/profil-projektu.md`.
  Sprawy techniczne rozstrzygaj sam i dopisz jako T-decyzję.
- PR-y otwieraj i scalaj bez pytania, gdy CI jest zielone i nic nie czeka na decyzję (D285, D333). Do `main` pisze
  naraz jedna sesja; po scaleniu sprawdź, że zadanie Windows w CI opublikowało wydanie. Wydanie po paczce 2–3 zadań
  (D413): zadanie – testy lokalne i `/code-review`, scalenie do gałęzi paczki bez CI; paczka – jeden PR z pełnym CI.
- Plan napraw (D349, D351): główna sesja na Opus 5.5 · high zleca test i poprawkę każdego zadania wykonawcy
  z agentów globalnych `~/.claude/agents/` (projektowe szczegóły: `.claude/wykonawca.md`) według kolumny „Wykonawca” w `docs/plan.md`, a sama sprawdza, robi `/code-review`, PR i scalanie.
- **Tokeny (D351):** `/code-review` według ryzyka (xhigh – silnik dnia, folder danych, pasek i okna, instalator;
  high – reszta kodu; medium – dokumenty), najwyżej trzy rundy (D551; druga i trzecia tylko na poprawkach), medium tylko z testem,
  reszta → „Uwagi na później”. Szczegóły: skill `etap`.
- Po wznowieniu (limit, nowa sesja) najpierw przeczytaj `docs/postep.md`.
- **`/clear`:** przy każdej pauzie i po każdym zamkniętym kroku powiedz wprost, czy można go teraz bezpiecznie wykonać.
  Bezpiecznie = wszystko jest w commitach wypchniętych na GitHuba, `docs/postep.md` mówi, co dalej (także PR do scalenia
  i CI w toku), i nic nie zależy tylko od pamięci rozmowy. Inaczej powiedz, czego brakuje i kiedy będzie można.
  Po każdym scalonym PR zaproponuj `/clear` (D351).

## Wspólne bramki (D1060)
- Bramka Stop (`~/.claude/hooks/stop-gate.mjs`): zmieniony kod musi przejść `npm run typecheck`, `npm run lint` i testy powiązane
  po nazwie; pominięcie raz: plik `<git-dir>/claude-stop-gate.skip`. Deny: force-push, zapisy do folderów danych OneDrive.
- SessionStart pokazuje sekcję „Teraz” z `docs/postep.md`; „gotowe, gdy” etapu – `docs/gotowe.json` (skill `etap`).
- Wykonawcy: globalni `wykonawca-{haiku,sonnet,opus}` + `.claude/wykonawca.md` (projektowe zasady).

## Zasady produktu (najważniejsze)
- Aplikacja nigdy nie kontroluje użytkownika: ostrzega, odradza, sugeruje, nic twardo nie blokuje (D72).
- Używanie komputera może być regeneracją (D142); czas otwartej pozycji nie jest pracą (D187).
- Żaden pasek ani okno nie wychodzi nad inne aplikacje (D229), chyba że włączysz „Zawsze na wierzchu” (D291, E4b).
  Brak asystenta AI.
- Kanał beta poza 1.0; „tożsamość testowa” tylko do CI (D283).
- **Spójność (D1042):** każde usprawnienie obejmuje całą aplikację – każde miejsce z tym samym pojęciem (okno, pasek pulpitu, panel
  ikony, telefon, rytuał, menu, skróty, szablony, specyfikacja, CHANGELOG). To samo słowo = to samo działanie wszędzie; plan etapu wymienia te miejsca.

## Dokumenty
- `docs/specyfikacja.md` – aktualne reguły (v30), ~420 KB. **Nie czytaj w całości:** Grep po nagłówku `##` albo
  identyfikatorze, potem `Read` z `offset`/`limit`. Rozdziały: Model dnia, Model energii, Bloki, Zakres 1.0, Timer,
  Grywalizacja, Wygląd, Dane i ustawienia, Konwencje interfejsu, Jakość i protokół, Plan budowy.
- `docs/decyzje.md` – decyzje D (użytkownik), `docs/decyzje-techniczne.md` – T5650 i nowsze, starsze T –
  `docs/decyzje-techniczne-T1-T399.md`, `-T400-T499.md`, `-T500-T599.md`, `-T600-T699.md`, `-T700-T999.md`, `-T1000-T1099.md`, `-T1100-T1999.md`, `-T1997-T2999.md`, `-T3000-T3999.md`, `-T4000-T4899.md`, `-T4900-T5649.md` (D308, T535, T840, T857, T935, T1210, T1967, T1997, T3412, T4390, T4899, T5729);
  D1–D399 i D400–D499 – `docs/archiwum/decyzje-D1-D399.md`, `-D400-D499.md`; czytaj Grepem po numerze. Nie zmieniaj D bez pytania; nowa decyzja wskazuje, którą zastępuje.
- `docs/plan.md` – tylko praca do zrobienia: ciągi, rodzaj, model, szacunek, „gotowe, gdy” (D317, D349).
  `docs/postep.md` – stan bieżący i kolejka (≤ 20 KB; zakończone wpisy → `docs/archiwum/postep-*.md`).
- `docs/odbior.md` – listy do odbioru na Windows (oczekiwany efekt i błędy blokujące każdego punktu); opisy
  odebranych → `docs/archiwum/odbior-odebrane.md` (T536).
- `docs/odbior-vm.md` – odbiór w maszynie wirtualnej (Cowork); raport nowego przebiegu trafi do
  `docs/vm/raport.md` (T529); przebieg z 3.11 i przyczyny jego niezgodności (ciąg F) – `docs/archiwum/vm/`.
- `CHANGELOG.md` – opis zmian dla użytkownika (pokazywany w aplikacji jako „Co nowego”); przy dopisywaniu wersji
  czytaj tylko początek (`Read` z `limit`).
- Wiedza modułów → `.claude/rules/*.md` z `paths:`. Historia → `docs/archiwum/`.

## FinancialIntel (wzorzec)
- Szkielet bierzemy z `Clatir/FinancialIntel` (lokalnie `C:\CC-Projekty\FinancialIntel`, **tylko odczyt**):
  kopiuj + dostosuj, na początku pliku `// adapted from FI <ścieżka> @ <hash>`. Nic nie zapisuj w repozytorium FI.

## Stos i architektura
- Electron 44, React 19, TypeScript (strict), electron-vite, Tailwind 4; zod, zustand, luxon. Wersje przypięte (T391).
  Node 24.21.0 z `.tools\` (T388) – w sesji: `$env:Path = "C:\CC-Projekty\RegulatedDay\.tools\node-v24.21.0-win-x64;$env:Path"`.
- `src/main/start.ts` ustala tożsamość (produkcyjna / deweloperska / testowa) i dopiero ładuje `index.ts`; start
  importuje tylko electron i Node (sprawdza `scripts/check-code.mjs`).
- `src/shared` – czyste funkcje (formaty, motyw, widget, pozycje okien, aktualizacje, plik zadania; czas, model danych,
  silnik dnia, kalendarz świąt, prowadzenie – reguły `silnik.md`); `src/main` – okna, zasobnik, pomocnik, aktualizacje,
  awarie, folder danych i terminy (reguły `dane.md`); `src/preload` – `window.rd`; `src/renderer` – okno główne, panel, pasek.
- **Pomocnik, strażnik i pomocnik instalacji: C# 5** (`helper/`, csc.exe z .NET Framework; w CI na Linuksie Roslyn
  z `-langversion:5` przeciw 4.7.2): bez interpolacji, `?.`, `nameof`, krotek i `out var`. Reguły: `.claude/rules/aktualizacje.md`.
- Pasek pulpitu zmienia tylko `DesktopBar.apply` (showInactive, hide, setBounds, setContentProtection) – D229.

## Komendy
```
npm ci
npm run dev                # tryb deweloperski (tożsamość „Regulated Day Dev”)
npm run typecheck
npx vitest run tests/unit/<plik>.test.ts --reporter=dot   # w trakcie zmiany – tylko powiązany plik
npm test                   # unit
npm run build && npm run lint   # out/ i sprawdzenia kodu (start, pasek, powiadomienia)
npx playwright test        # E2E (po build; z atrapą pomocnika); Linux: xvfb-run -a
npm run build:helper       # build/helper/*.exe (csc.exe)
npm run dist:win           # release/ – instalator i manifest
build-windows.cmd          # jednym plikiem, bez wymagań co do Node
node scripts/check-context.mjs  # limity CLAUDE.md, postep.md, rejestrów decyzji, reguł
```

## Testy
- Każdy przykład ze specyfikacji jest testem. Wolne zegary, brak stałych opóźnień (czekanie na warunek).
- Test zależny od godziny ustawia zegar aplikacji – `launch({ now })` na komputerze, `pinClock` na telefonie (ZT1) – nie pomija się po godzinie.
- Ciche reportery (`--reporter=dot`); w trakcie pracy tylko powiązany plik, pełny zestaw raz przed commitem.
- Każda poprawka ma test, który na starym kodzie nie przechodzi.
- Kolejność okien, powłokę, OneDrive i powiadomienia sprawdza tylko CI na Windows (lokalne narzędzia działają poza
  pulpitem). Instalacja i aktualizacje: `tests/update` (tylko CI – instalują aplikację).
