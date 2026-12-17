# Postęp – 1.63.0–1.66.1 (11–15.12.2026)

Przeniesione z `docs/postep.md` 17.12.2026 (limit 20 KB, D351).

## Punkty „Teraz” z 13–15.12

- **Stan 15.12.2026:** `main` = v1.66.0; w toku 1.66.1 – „Przesuń resztę dnia o…” z miejsca kafla (T6089), gałąź `claude/project-thread-kusys2`,
  jeden PR z pełnym CI, po zielonym – scalenie i wydanie. Następne numery: D1068, T6090.
- **15.12 – 1.66.1 (zgłoszenie użytkownika: reszta dnia przesuwa o złą liczbę minut):** dziś blok rysowany na miejscu z planu (D642) liczył się od
  „teraz” z prognozy – odtworzone na danych syntetycznych (blok po trwającym szedł o +73 zamiast +60). Do odbioru: 1.66.1-RD.1. Pytanie do użytkownika:
  bloki po swojej godzinie, których oś nie rysuje na miejscu z planu (stoją razem na „teraz”), po przesunięciu dalej stoją razem – ułożyć je po kolei?
  W kontenerze Linux jako root pada `tests/unit/config.test.ts` „nieudany zapis nowego identyfikatora…” (chmod nie działa) – nie dotyczy zmiany.
- **15.12 – 1.66.0 (makiety https://claude.ai/artifact/Ubax7Wv8RsbZgZtSrE74uZ, zgoda użytkownika „zgadzam się na wdrożenie… wydaj wszystko”):**
  rytuał zwinięty na jednym ekranie (skutek, „Wpływa na wynik dnia”, „Jak minął dzień?” – odpowiedź zamyka dzień), „Pokaż wszystkie
  wydarzenia ▸” – grupy z „Zgadza się na wszystkie (N)”, „Zamknij dzień” bez „Wróć”, pasek / panel ikony / telefon – linia „Jak minął
  dzień?” zamyka dzień. Do odbioru: 1.66.0-RD.1–4, 1.66.0-TEL.1. Uwagi na później: przy zmianie wersji rytuału na drugim komputerze
  (1.65 i starsze) dzień zamknięty z paska nowego komputera wygląda tam zwykle (zamknięcie to te same zdarzenia). `axis-offer.spec.ts` padał rano też na `main`: linia „Plan poranny czeka” podnosi pasek i 13:00 wypada pod oknem – test przewija oś (T6088).
- **14.12 – wydanie 1.65.0 (PR #167 D1061, #168 D1062; gałąź `claude/project-thread-8hqg53`):** telefon pyta OneDrive co 10 s i po powrocie
  mówi „Sprawdzam zmiany…”; podmenu reszty dnia „Resztę później o…” / „Resztę wcześniej o…”. Do odbioru: 1.65.0-RD.1, 1.65.0-TEL.1 w `docs/odbior.md`.
- **Zrobione 13.12:** cztery usprawnienia pracy (D1060, T6081; PR #164, także FI #94, TJ #58): bramka Stop (typecheck + lint
  + testy powiązane), deny (force-push, foldery danych), SessionStart, `docs/gotowe.json`, wykonawcy globalni
  + `.claude/wykonawca.md`; konfiguracja `~/.claude` w prywatnym repo `Clatir/claude-config`. **Dalej:** 1.65.0 według `docs/plan.md`.

## Kolejka 33–35

33. **1.63.0 – rewamp graficzny 6a „Bliźniak z kategorią” + pasy energii B+ (D1030–D1035; od 11.12 wieczór, tryb autonomiczny ~20 h):** gałąź paczki
    `claude/1.63-rewamp`; prompt i materiały – `RD-rewamp-6a/` (lokalnie, wykluczone z gita). Decyzje 5 pytań przyjęte bez pytania wg rekomendacji (D1032–D1035).
    Etap F (równolegle): F1 rdzeń motywu jasny/ciemny (drzewo `r63f1`, T5651–T5679), F2 Inter + niełamliwe całości (`r63f2`, T5680–T5689),
    F3 silnik „przebieg dnia” (`r63f3`, T5690–T5709). Potem strumienie A1 PC Dziś + B+ (T5710–T5749), A2 reszta okien PC (T5750–T5789),
    B pasek pulpitu (T5790–T5809), C iPhone (T5810–T5849); przegląd funkcjonalny wieloagentowy + poprawki (T5850+); jeden PR, CI, v1.63.0, Setup.exe do Pobranych.
    **Stan 12.12 rano:** F, A1, A2, B, C i D1036 scalone. Przegląd funkcjonalny (Workflow): 47 znalezisk, 44 potwierdzone; poprawki w 5 grupach
    równolegle (G1 Dziś T5850–T5862, G2 wspólne T5870–T5876, G3 widoki T5890–T5899, G4p pasek T5910–T5914, G4t telefon T5920–T5923) scalone;
    `/code-review` runda 1 – 3 uwagi poprawione (T5930), runda 2 czysto. Lokalne E2E zielone (PC 214, telefon 210). **PR #158 scalony 12.12, v1.63.0 wydane (Latest).**
    Dalej: odbiór 1.63.0-WY.1–6 i TEL-22.1–2, odpowiedzi na „Pytania na później”. Niestabilny w CI (Node 26): `tests/fs/horizon.test.ts` „każdy dzień liczony raz”. Następne numery: D1037, T5931.
    Na później: P27 (folder danych 768–880 px, sprzed paczki), P31 (okna instalatora w starych kolorach), P34 (natywne tło paska przy zmianie trybu, D229).
34. **1.63.1 – rytuał dnia bez pracy + kontrast (D1037–D1039, T5931–T5933; 13.12):** gałąź `claude/rytual-dzien-bez-pracy`. Rytuał w dniu bez pracy
    wieczorem albo po ostatnim bloku (D1037), wiersz „Dzień bez pracy · odpoczynek” (D1038); audyt kontrastu (wykonawca, statyczny): aktywny tekst wszędzie ≥ 4,5 : 1,
    słabe: chipy dni Szablonów, wykres Statystyk, wyłączone przełączniki i przyciski – użytkownik wybrał tylko chipy (D1039, wykonawca Sonnet). `/code-review` xhigh
    runda 1 – 3 uwagi poprawione (T5933), runda 2 czysto. **PR #160 scalony 13.12** (CI za drugim razem – niestabilny E2E niżej), wydanie v1.63.1;
    Setup.exe 1.63.1 w Pobranych (kod jak w PR). Dalej: odbiór 1.63.1-RD.1–3. Następne numery: D1040, T5934.
    Uwagi na później: niestabilny E2E `smoke.spec.ts` „konwencje: długość „1h30”…” (Linux CI 13.12: szacunek pierwszej z trzech nowych spraw
    wrócił do „15 min” po Enter; lokalnie 5/5) – prawdopodobnie wyścig zapisu szacunku z zapisami tworzenia spraw; słabe miejsca kontrastu niewybrane w D1039
    (wykres Statystyk, wyłączone przełączniki i przyciski, ramki pól 6a).
35. **1.64.0 – „Zaparkuj” jak parking + „Zaczyna się sam / Kończy się sam” – WYDANE 13.12 (v1.64.0, PR #162):** D1040–D1059, T5934–T6080.
    Strumienie S1/S1u (parking) i S2/S2u (samoczynność), drzewa RD-164-* usunięte. `/code-review` xhigh: S1 – 4 rundy, S2 – 7 rund (ponad limit 3,
    bo liczenie czasu; koniec włączony po terminie – zdarzenie `selfend.seen`, T6074–T6076), S2u zmiana grupowa – 1 runda. Lokalny Setup.exe zbudowany.
    **Przyjęte bez pytania (wg rekomendacji, do potwierdzenia):** D1056 (ciąg poza komputerem: koniec, który otwiera ciąg – bez pytania i wiersza);
    T6074–T6076 (koniec włączony po terminie liczy się od pierwszego przebiegu, który widział go wyłączonego ≥ 5 min po terminie; włączony 1–5 min
    po terminie kończy o planowanym końcu; dzień prowadzony przez starszą wersję – też o planowanym końcu).
    **Odbiór:** `docs/odbior.md` 1.64.0-ZP.1–8 i SS.1–10. **Uwagi na później:** okienko nowego bloku w „Tygodniu” – sprawdzić wysokość po D1059;
    E2E pasów B+ (`pasy-warstwy.spec.ts`) pomija się w CI po ok. 18:10 UTC (oś za krótka) – do przemyślenia stała godzina w teście; ryzyko D706
    (przeciąganie zaparkowanego) niesprawdzone; `.claude/rules/timer.md` opisuje usunięte `decompressStarts` (T3375) – poprawić; stare drzewa
    w `.claude/worktrees/` (1.18–1.48) do przejrzenia i usunięcia. Cztery usprawnienia pracy – zrobione 13.12 (D1060, PR #164); testy zależne od pory – T6082 (PR #166). Następne numery: D1061, T6083.

