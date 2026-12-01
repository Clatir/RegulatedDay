---
paths:
  - "src/shared/engine/auto.ts"
  - "src/shared/engine/timer.ts"
  - "src/main/data/folder.ts"
  - "src/main/data/service.ts"
  - "src/main/widget.ts"
  - "tests/unit/engine/regen-desk-end.test.ts"
  - "tests/unit/engine/regen-desk-writer.test.ts"
  - "tests/fs/regen-line.test.ts"
---

# Regeneracja przy komputerze – samoczynny koniec (R1)

Źródło prawdy: D667, D686, D687, D692, D699, D705 (`docs/decyzje.md`), specyfikacja „Timer, widget i powiadomienia” (Grep `regenPlan`
albo „przy którym jesteś”). Przeniesione z `timer.md` (limit 20 KB).

- Regeneracja przy komputerze (D667, D686, D687, D692, D699, D705, T3200–T3204, T3209–T3210, T3246–T3247, R1 – T3290–T3299, T3313, T3347): `regenAtDesk`
  (`timer.ts`: regeneracja elastyczna, nie bufor, miejsce `computer` – nie `passive`) z przodu może skończyć się sama w zerze `regenZero` – `endsAtOf`
  (z sekundami, T3209), gdy zero jest później niż chwila ZAPISU (`max(at, t)`) każdego zdarzenia o bloku (`regenLog`: zdarzenia bloku poza końcami,
  `request.start`/`end` prośby, która go przerwała albo podzieliła, `question.answer` pytań o blok, `undo` jego zdarzeń i końców – nie
  `autoRule: 'revalidate'`) i żaden jego samoczynny koniec (`regenPlan` – `isRegenEndId`, id minut od startu bloku do max(minuta `undo`,
  `plannedEnd`) + 1, najwyżej dzień po siatce; pamięć id z minutą, odpowiedź w granicach wywołania; `deskChain` sprzed R1) nie był cofnięty. Jedna reguła „koniec czeka” `regenPending` (biegnie z przodu, nie grupa przejmująca przód, `regenZero`, wolne id) – dla piszącego, jego
  paska i prowadzącego. Id (`regenEndId`): pierwsze z `autoEndIds` minuty `plannedEnd` nie cofnięte (po `revalidate` – następne, najwyżej 4 razy).
  Koniec (`REGEN_PLAN_RULE` `regenPlan`, `done: true`, `fin`) pisze KOMPUTER, PRZY KTÓRYM JESTEŚ: `regenEndOf(inp)` z `inp.present(zero)` –
  `DataFolder.regenPresent(zero)` (T3313, T3347): odczyty wejścia (`noteSample` z `DataService.sample` co 5 s i w zerze – `sampleAt`,
  `noteInput`; czas zegara zdarzeń, 10 min; kasowane przy śnie, wybudzeniu, `clockChanged` – ta przesuwa też `awakeSince` o skok zegara, a `sleptAt` tylko w przód, T3347) – obudzony w zerze (`awakeSince` ≤ zero i bicie
  odczytów przez zero bez przerwy > 15 s; uśpiony – nic, D699) i wejście ≥ zero − 5 min, po ostatnim śnie (`sleptAt`, D705), do zera albo do 1 s po
  nim w odczycie w zerze; po tym (klik w „Dalej?”, klawisz budzący) – nie. Odczyt teraz (`idleSeconds`) jest jednym z nich. Ustalone raz przy
  odczycie w zerze albo 5 s po nim – ta sama obecność dla piszącego, paska, `questions` i `answer`; `dayAhead`/brak folderu – false (bez pamięci). Wejście innego komputera się nie liczy. Przebieg najwyżej `REGEN_WRITE_MS` = 60 s po zerze
  (`folder.ts` `regenLive` – zegar w chwili zapisu), nie przy `hold`, bez bramki. Prowadzący – w `autoActions` (`AutoInput.present`, `autoTasks`),
  inny komputer albo nieustalony – `folder.ts` `regenTasks` (najpierw tanio `regenZerosOf` z faktów – dzień liczony tylko ±1 min od zera; termin
  `regenDeadline` → dokładny timer). Reguły prowadzącego bez odpowiedzi czekają do `due(zero + REGEN_WRITE_MS)`, póki `regenPending`;
  `nextDeadline` ma ten termin. „Dalej?”: `nextQuestions(…, who)` – bez pytania tylko na komputerze, który sam pisze; `questionsOf` bierze
  `inp.present` (pasek – `engineView` `writerPresent`, `folder.ts` `questions`/`answer`), bez niego pyta zawsze. `deskChainOf` – nigdy dla `regenAtDesk` (D705; poza komputerem – `awayStarts`, D475). Sprawdzenie prowadzącego (`regenEndEarly`, T3297,
  pamięć po id końca i zdarzeniach bloku, próśb i każdym `undo`): koniec bez zdarzenia innego komputera sprzed niego w kolejności logu (fakty sprzed
  końca: blok nie biegł albo zero później) albo z `RUNNING_ONLY` (extend, shorten, pause, fg, confirm; prośba przerywająca) innego komputera po nim,
  nie cofniętym ani odrzuconym w foldzie, gdy zmienia blok: fold bez końca wobec foldu bez końca i bez tych zdarzeń – inne zatrzymanie albo
  późniejsze zero (r3) – `revalidate`
  (nie `takenBack`), póki `regenPlanUndoable`. Regeneracja nie zaczyna się jeszcze raz (`restart` tylko dla `waits`). „Cofnij” – `regenPlanUndoable`
  (odmowa `REGEN_PLAN_GONE` po przebiegu innego bloku z przodu, prośbie, „Odcinam się” od końca); `autoText` „Skończono: <nazwa>”; linia paska –
  spóźnienie od `t` zdarzenia (`widget.ts` `regenPlanView`). `RULES_VERSION` 26 (z K1, T3295; od 1.42 – 27, sztywna oś). Przełącznik `REGEN_AUTO_END` i `REGEN_LIVE_MS`
  usunięte (T3296). Testy: `regen-desk-end`, `regen-desk-writer`, `tests/fs/regen-line`.
