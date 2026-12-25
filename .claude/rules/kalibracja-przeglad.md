---
paths:
  - "src/renderer/features/calibration/*.ts*"
  - "src/shared/engine/calibration.ts"
  - "tests/web/side-b-calibration.test.ts"
  - "tests/web/calibration-bulk.test.ts"
---

# Przegląd kalibracji w oknie (D119, D1073)

Źródło prawdy: specyfikacja „Kalibracja” (przegląd z propozycjami czasu i kosztu).

- `CalibrationReview` – każda propozycja ma „Zatwierdź” (`applyTime` / `applyCost` z `apply.ts`: zapis szablonów albo wpis ustawień „od dziś”, potem `remember` w `rd.json` `calibrationReview.applied`) i „Pomiń” (tylko w oknie, nic nie zapisuje).
- D1073 „Zatwierdź wszystkie (N)”: `bulkApproveLabel` – od dwóch propozycji bez odpowiedzi (nie `applied`, nie pominiętych, bez „kategorii już nie ma”); gdy cokolwiek rozstrzygnięte – „Zatwierdź pozostałe (M)”. `approveAll` woła
  te same `applyTime` / `applyCost` co pojedyncze „Zatwierdź”, po kolei (szablon i ustawienia czytane w kolejce przy każdym zapisie, T517); pierwsza odmowa zatrzymuje – zatwierdzone zostają, komunikat „Zatwierdzono k z N”.
- „Cofnij” (linia `calibration-bulk-line` do `UNDO_LINE_MS` i wpis stosu okna – `registerUndo`, Ctrl+Z po zamknięciu karty): `undoApproved(made)` – tylko propozycje tego kliknięcia (`Approved`: szablony przed/po, koszt poprzedni +
  `from`/`at` wpisu); szablon wraca (jeden wpis na szablon), gdy nadal jest jak po zatwierdzeniu (`templateFrom` równy); propozycje czasu idą od najnowszej łańcuchem (każda porównywana ze stanem po cofnięciu późniejszych tego kliku), koszt – wpisem „od dziś” z tą samą datą `from`, ale z nową chwilą `at` późniejszą niż każde zatwierdzenie kliku (rosnącą co wpis – łatka wariantu zapisuje całą listę, więc wpis o chwili zatwierdzenia leżałby pod późniejszym zatwierdzeniem drugiego wariantu), czytając ustawienia ze wszystkimi dzisiejszymi wpisami, gdy ustawienie nadal ma koszt z propozycji; zmienione od tego czasu zostaje zatwierdzone (komunikat „Cofnięto k z N”); na końcu klucze znikają z `applied` jednym zapisem `rd.json` (przegląd otwarty znów proponuje je od nowa).
- D1129 (T6875): `timeProposals(…, { since, usual })` – `since` (pierwszy dzień okresu): blok z długością ustawioną od późniejszego dnia nie jest proponowany, a propozycja bez innych bloków znika – chyba że zatwierdzona w tym przeglądzie (`approved` z `calibrationReview.applied`: wiersz mówi „zatwierdzone”). Pyta o to `lengthSetSince` (T6887) po długościach wszystkich wersji szablonu od `since`, nigdy same `durationSteps` obowiązującej: każda nowa wersja (`versionCopy`) gubi minione kroki długości, a zmiana w „Szablonach” ich nie ma; próbki: `since`, początki wersji, własny początek bloku w wersji (`PlanBlock.since`, D1119, T6898) i końce kroków; `usual` – liczba podpowiedzi „zwykle trwa …”, gdy mówi tę samą zmianę co mnożnik (`sameLength` – progi `WEEK_FIX`).
