# Ciąg N – CI końcowe (T2852)

PR #113, bieg 46256284014 (29.11, gałąź `claude/1.38.0` = a2f016c5). Czerwone: „Testy (Linux, Node 24)” i „E2E (Linux, Xvfb)”;
Node 22.12 i 26, pomocnik C# – zielone; Windows pominięty (czeka na Linux). Właściciel poprawia, scala do `claude/ciag-n`, odhacza.

- [x] **B2 (N22)** – `tests/web/cheapest-swap.test.ts` › „T2633: nowy klucz dnia – linia trzyma ostatnią zamianę tego dnia
  z „Zamień” wyłączonym, aż policzy; inny dzień – bez starej”: `AssertionError: expected false to be true` – tylko na Node 24
  (Node 22.12, 26 i lokalnie zielony) – najpewniej wyścig/czas w teście.
  **Poprawione (B2):** wyścig potwierdzony – odłożone szukanie (`setTimeout(0)`, T2635) mogło się wykonać w `act` przed sprawdzeniem wyłączonego „Zamień”; render nowego klucza pod fałszywym `setTimeout` (T2966).
- [x] **B2 (N21/N18 – komórka miesiąca)** – `tests/e2e/zjazdy.spec.ts:72` › „zjazdy z PDF…”, linia 133:
  `expect(day-<s3>).not.toContainText('zjazd')` – komórka dnia pominiętego w imporcie zawiera „zjazd” (nowy tekst w komórce
  miesiąca? kropka energii / zaznaczanie). Jeśli to nie Twoje – napisz koordynatorowi, czyje.
  **Poprawione (B2):** nie N21/N18 – błąd testu zależny od daty („element(s) not found”, nie tekst): gdy s1 i s2 leżą w ostatnim wierszu siatki miesiąca (dziś 5–6.12 w siatce listopada), `showMonthOf(s1)` zostaje na listopadzie, a s3 = 12.12 jest poza siatką. Test pokazuje miesiąc s3 przed jego sprawdzeniem (T2967); stara wersja pada dziś lokalnie, nowa przechodzi (zjazdy.spec 5/5).
- [x] **D (N23)** – dwa testy z przeglądu poprawek r4 (26f2350b).

## Runda 2 – bieg 46257517805 (34d44932)

Linux (unit 22.12/24/26, E2E Xvfb), pomocnik – zielone. Windows – jeden czerwony (2 próby):

- [x] **A1 (N1)** – `tests/e2e/bar-windows.spec.ts:712` › „ciąg przy komputerze na pasku pulpitu: „Dalej: Raport · Cofnij”
  o końcu bloku, prawdziwe „Cofnij” przywraca blok…” – l. 746: brak `[data-testid^="bar-line-deskChain:"]` (oczekiwany tekst
  „Dalej: Raport”), main.log bez błędów (pomocnik wersja 1, pasek confirmed). Test nigdy nie biegł lokalnie (tylko Windows CI).
  Ustal: błąd aplikacji (ciąg nie rusza z prawdziwym pomocnikiem – np. aktywność wejścia, zegar) czy założenie testu.
  **Poprawione (A1, T2968):** założenie testu – ciąg pisze tylko prowadzący, a ten po starcie jest „nieustalony” ≥ 3 min (`Settle`, `folder.check`: `iLead && settled`); blok 1 min kończył się ~1 min po starcie, okno ciągu to 60 s po końcu (T2863) – potem „Dalej?” (zrzut: „Dalej? · Dalej · Przedłuż”). Test czeka na `settled` w obecności (`leaderSettled`), potem zaczyna blok; sprawdzenie bez zmian, `src/` bez zmian.

## Runda 3 – bieg 46265493295 (9b9c4dc2)

- [x] **A1 (N1)** – `tests/e2e/bar-windows.spec.ts:731` › „ciąg przy komputerze…” – l. 769: brak linii „Dalej: Raport” (obie próby), prowadzący już ustalony (13:21:39 → „utworzony dzień” 13:24:42).
  **Poprawione (A1, T2969):** w odtworzeniu na `DataFolder` ciąg powstaje tylko, gdy wejście z `hover` zamknie przerwę wejścia otwartą po 2 min bez wejścia; bez niego – objaw z CI. Wejście aplikacja czyta z bezczynności systemu (GetLastInputInfo) – na runnerze `SendInput` najpewniej się tam nie liczy. Test mierzy bezczynność po `hover` (adnotacja „wejście” i linia „N1 E2E: bezczynność systemu po SendInput …” w logu CI); gdy system wejścia nie policzył – podstawia bezczynność 0; porażka dokleja log dnia. `src/` bez zmian.

## Runda 4 – bieg 46276234070 (4c8262b4)

E2E Linux, Node 26, pomocnik – zielone; Windows pominięty. Dwa testy jednostkowe, w rundach 2–3 zielone (niestabilne):

- [x] **B2 (N22)** – `tests/web/cheapest-swap.test.ts` › „T2639: przed policzeniem nowego klucza trzymana tylko zamiana, którą
  ta linia pokazała, i tylko gdy oba bloki są w planie” (Node 24): `expected <li …(2)>…(2)</li> to be null` – ten sam rodzaj
  wyścigu co T2633/T2966; przejrzyj wszystkie testy pliku z odłożonym szukaniem.
  **Poprawione (B2):** wyścig potwierdzony – z `setTimeout(0)` wykonanym od razu (szybki bieg) stara wersja pada na T2639, nowa przechodzi. Wszystkie testy pliku, które sprawdzają okno przed odłożonym szukaniem po nowym renderze (T2633, T2638, T2639, T2643 krok zegara), idą przez `rerenderHeld` – render pod fałszywym `setTimeout`, sprawdzenie, potem szukanie; w T2639 szukanie planu bez „Analizy” w ogóle nie biegnie, bo zmieniłoby ostatnią zamianę dnia (T2990). `regen-here.test.ts` (N3) tą samą sondą zielony.
- [x] **A2 (N12)** – `tests/fs/hub.test.ts` › „„Koszt ▸” paska (D585, T2503): zapis przez hub – okno dostaje zmianę od razu; nic
  niezapisane – nic nie mówi” (Node 22.12): `expected 7 to be 6` – licznik zdarzeń/zapisów zależny od czasu.
  Poprawione (T2995, tylko test): sprawdzenie folderu z otwarcia i z kliknięcia timera (`void tick()`, bez czekania) trwało jeszcze
  po ustaleniu licznika i ogłaszało swoją zmianę później. Test czeka na nie (`await service.tick()`), dopiero potem podmienia
  `tick` i liczy; wywołania `tick` liczone względem stanu sprzed kliknięcia. `src/` bez zmian.

## Runda 5 – bieg 46279597762 (1bbefa2d)

- [x] **A1 (N1)** – `tests/e2e/bar-windows.spec.ts:748` › „ciąg przy komputerze…” – brak linii „Dalej: Raport” (obie próby); sonda: bezczynność po SendInput 0 s, przerwa wejścia zamknięta.
  **Poprawione (A1, T2979):** błąd testu od rundy 2 – ułamkowe `startMin` w pliku dnia (`logicalMinuteOf` z `Date.now()`), model takiego bloku nie czyta: plan pusty, „Dalej?” z „Koniec pracy”, nic do ciągu. Ślad warunków `deskChainOf` w lokalnym przebiegu prawdziwej aplikacji: `isLastWork`, prognoza tylko z blokiem zaczętym. `Math.floor` + sprawdzenie, że „Dalej” zaczyna „Raport”; podstawienie bezczynności z T2969 zdjęte (wejście liczone). Lokalnie ciąg powstaje. Przerwa „use” bez znaczenia (`deskChainOf` czyta tylko wejście). `src/` bez zmian.
