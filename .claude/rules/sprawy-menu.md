---
paths:
  - "src/renderer/features/cases/rowMenu.ts"
  - "src/renderer/features/cases/groupActions.ts"
  - "src/renderer/features/cases/useCasesGroup.tsx"
  - "src/renderer/features/cases/CaseMenuButton.tsx"
  - "src/renderer/features/cases/CasesMatrix.tsx"
  - "src/shared/engine/casesGroup.ts"
---

# Menu sprawy (D1123)

- Jedno menu, `casesMenu` (`groupActions.ts`, czyste): dla jednej sprawy (`one`) pod „…” wiersza, pod prawym przyciskiem / Shift+F10 / przytrzymaniem i na karcie macierzy; dla kilku – „Zmień N spraw”. Nowa pozycja idzie do `casesMenu`, nie do ekranu. Wybory: `rowMenu.ts` (`priorityEntries`, `dateEntries` – daty z `DATE_PRESETS` / `presetDate`, liczone w chwili wyboru, „Wyczyść”).
- Jedna sprawa: „Zrobione”/„Przywróć” najpierw, listy razem ze „Zrobione”, do tego „Terminy…”, „Kroki…”, „Powtarzaj…”, „Historia”; zrobiona nie ma priorytetu, dat, „Zaplanuj…”. Identyfikatory testów: `case-menu-*` („…”, macierz), `cases-menu-*` (prawy przycisk).
- Co wiersz strony robi sam: `registerRow(id, ref)` (`RowForms`: formularze pod wierszem, jego „Usuń” i `ask` – pytanie o niezapisane powtarzanie przed zmianą, która przenosi sprawę na inną listę, także „Wykonać”, D454). Panel przy osi i macierz nie mają wiersza – bez „Terminy…”, „Kroki…”, „Powtarzaj…”; „Zaplanuj…” → `PlanGroupDialog`.
- Zapis: zawsze grupowy (`store/casesGroup.ts`: jedna zmiana, jedno „Cofnij”), także dla jednej; wartość, którą jedna sprawa już ma, nie zapisuje nic. Kilka: pominięte w linii z powodem (`SKIP`). Jedna sprawa – napis z jej nazwą („Zmieniono „X””; „Zrobione” zadania z powtarzaniem – dymek „Następne: …”, D465), na telefonie dymek z „Cofnij” zamiast linii na górze strony.
- `CaseMenuButton` buduje pozycje dopiero przy otwartym menu (wierszy jest dużo).
- Testy: `tests/web/cases-menu.test.ts`, `cases-select.test.ts`, `cases-ux17.test.ts`, `cases-repeat.test.ts`, `phone-cases.test.ts`.
