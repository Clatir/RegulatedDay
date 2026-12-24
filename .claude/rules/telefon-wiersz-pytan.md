---
paths:
  - "src/renderer/widget/phoneLine.ts"
  - "src/renderer/widget/Bar.tsx"
  - "src/renderer/app/App.tsx"
  - "src/main/widget.ts"
  - "src/shared/widget.ts"
  - "src/shared/engine/clickUndo.ts"
  - "src/mobile/app/phone.css"
  - "tests/fs/phone-row.test.ts"
  - "tests/web/phone-row.test.ts"
  - "tests/e2e-mobile/wiersz-pytan.spec.ts"
---

# Telefon: jeden wiersz pytania pod zwiniętą linią (D1126, T6440–T6450)

Komputer bez zmian: wszystko za `fold` (renderer), `this.d.phone === true` (proces główny) i `phone.css`.

- **Jedna reguła** `phoneRow(view, pending)` (`phoneLine.ts`, T6440): najpierw najnowszy wynik (`BarLine.said`), potem pierwsze pytanie z `phoneQuestions` (`view.question`, dalej
  `view.lines` w ich kolejności – `linesLast`, nie `barLines` – z wyjątkiem T6450); `null` przy czekającym koszcie i gdy pyta sam przycisk linii (`phoneMain` z `q:`; przy check-inie w linii – tylko linia planu z „Zatwierdź”, D1109, `isPlan`). Nowa linia, która czeka na
  odpowiedź, wymaga wpisu w `ASKS`; linia tylko z informacją – nie. Drugiego miejsca na linie pod zwiniętym paskiem nie buduj.
- **Kolejność** (T6450): wiersz mieści jedno pytanie, pasek dwa, więc linie, które stoją godzinami i nie mają „×” (`lasting`: `overlap:` – D1115, `routine:`, `task:`, samo `dayFelt:`; także `checkinAuto:`, D1111), idą na koniec, za check-in –
  inaczej nieodhaczona rutyna zasłania `felt:` (10 min), check-in w linii (D1069) i linię dnia z blokami bez zapisu (`withBlocks`, T6396). Luka zostaje w kolejności paska (ma „Zostaw” i maleje z każdą minutą).
  Nowa linia bez „×”, która stoi godzinami – dopisz do `lasting`. Kolejność na prawdziwym widoku `WidgetEngine`: `tests/fs/phone-row.test.ts`.
- W ciszy – `foldsInQuiet` (ta sama co `barLines`) z wyjątkami linii dnia (`kept`: `dayPlan:`, `dayFelt:` z `byPlan`, wynik zamknięcia).
- **`said`** (T6441, `saidView` po `linesLast`): chwila kliknięcia (mono) przez `CLICK_UNDO_MS`. Linie stojące w pasku dłużej (`stepsUndo` – minuta, `moved:push` z odpowiedzi – `Moved.answer`)
  mają je tylko przez te 10 s (od D1127 także `moved:variant` wybrany w arkuszu i `quick:` – wklejona lista); osobny `saidTimer` odświeża widok na końcu. Komputer nie ma `said`.
- **Wynik odpowiedzi** (T6442): `answerWords` bierze słowa z linii sprzed kliknięcia (`answeredText`, `startedLineText`, `cancelledLineText`, `parkedLineText`), `answerDone` stawia
  `clickUndo:answer:<n>` z id wszystkich zapisanych zdarzeń (`wrote` z `timerClick`, `folder.answer`, `userEvents`). Koszt po odpowiedzi – `Pending.said` do „Potwierdź”.
  „Zadanie zrobione?” – `ClickUndo.record` (tylko rekord, `untickTask`). „Jak poszło?” – `FeltLine.written`, `feltUndo` (na telefonie „Cofnij” zamiast „Zmień”).
- **„Cofnij”** (T6443): `clickUndoEvents` zna `ANSWER_KINDS` i `CLICK_UNDOS` (`undo` z `reason` = odpowiedź: cofnięte, koniec sprzed niej stoi znowu); sama odpowiedź i ocena
  niczego nie blokują (`standsAlone`). `care.answered` pomija cofnięte odpowiedzi. Nowa odpowiedź pisząca inne zdarzenie – dopisz jej rodzaj.
- **Bez mignięcia** (T6444): widok policzony w trakcie zapisu kliknięcia czeka na jego koniec (`emitView`, najwyżej `HOLD_MS`) – inaczej następne pytanie stoi przez chwilę przed wynikiem.
- **Wygląd** (T6445): `Line row` – pytanie: słowa, „×” w kolumnie 44 px przy prawej krawędzi (pole dotyku nad żadną odpowiedzią), odpowiedzi `ROW_LOOK.answer`, krótkie (`ROW_SHORT_CHARS`) równe;
  wynik – słowa i „Cofnij” (`ROW_LOOK.undo`). `data-row="answers"` ma w „Gęstej” 14 px między rzędami (zasięg `::after` 44 px). Linia i wiersz to dwa elementy `phone-header`
  (`flex-wrap`), więc wiersz ma całą szerokość.
- **Oś zjeżdża** (T6446): `useRowGuard` – `html[data-row-fresh]` przez `ROW_GUARD_MS` 400 ms po zmianie wiersza (nie przy pierwszym rysowaniu ani przy schowanej górze, arkusz i okno w `main` przyjmują dotknięcia mimo blokady – T6483); nic dłuższego (D72).
- „Kroki ▸” (T6447, D1127): `fold.open(linia)` → `openNow` – arkusz „Teraz” od razu na krokach tej rutyny (`arkusz-teraz.md`); zamknięty nic nie zostawia.
- Zauważenie (T6448): `useSeen` dostaje pytanie z wiersza; góra przewinięta poza ekran nie jest na widoku (`OnView` w `PhoneHead`). Kropka – `phoneDot`: tylko to, czego nie widać.
