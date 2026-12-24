---
paths:
  - "src/shared/similar.ts"
  - "src/shared/model/ids.ts"
  - "src/renderer/features/today/regenActions.ts"
  - "src/renderer/features/plan/BlockSuggestions.tsx"
  - "src/renderer/features/cases/TaskLikeHint.tsx"
  - "src/renderer/store/pastBlocks.ts"
  - "src/renderer/features/plan/BlockEditor.tsx"
  - "src/renderer/features/week/NewBlockPopover.tsx"
  - "src/renderer/widget/QuickApp.tsx"
  - "src/renderer/widget/quickToday.ts"
  - "tests/unit/similar.test.ts"
  - "tests/fs/past-blocks.test.ts"
  - "tests/web/block-suggest.test.ts"
  - "tests/web/task-like.test.ts"
  - "tests/e2e/podobne.spec.ts"
  - "tests/e2e-mobile/podobne.spec.ts"
---

# „Podobne z przeszłości” (D1120, D1121)

Źródło prawdy: specyfikacja „Konwencje interfejsu” (Nowy blok podpowiada…, Nowa sprawa bierze…). Jeden moduł czysty
`shared/similar.ts` dla obu (T6700); nic w nim nie czyta plików.

- **Dane czyta się raz, gdy otwiera się pole – nigdy przy znaku.** Bloki: `DataFolder.pastBlocks` (same pliki dni
  z roku wstecz i przyszłe, `recordView`, bez logów i silnika; IPC `pastBlocks`, okno – `store/pastBlocks`). Sprawy:
  „Sprawy” liczą z `useData().requests`; pasek i „Do Skrzynki” – `hub.pastTasks` (IPC `pastTasks`) z listą w
  `useQuickToday` (też co 30 s z tekstem w polu i przy pokazaniu okna).
- **Nowe pole tytułu bloku albo sprawy** – te same części: `BlockEditor` prop `suggest` / `useBlockSuggest`
  (`field` rozkładane na `TextField`: `onType`, `onKey`, `handle.drop`, `combo`), `useTaskLike` (`onKey` przed Enterem).
- Lista bloków: chipy i wiersze `tabIndex=-1`, `onMouseDown` z `preventDefault` (kursor zostaje w „Nazwie” – inaczej
  wpisane litery zapisałyby się jako nazwa; w „Dziś” to od razu zapis bloku, D461). Wybór: `handle.drop()` przed
  `onPick`. Nic nie jest zaznaczone samo – Enter bez ↓ idzie starą drogą.
- Mysz wciśnięta poza listą zabiera kursor z „Nazwy” i lista by znikła przed puszczeniem – przycisk pod nią odskoczyłby
  spod myszy. Dlatego `held` trzyma ją do puszczenia (`mouseup`, ruch bez przycisku, klawisz; T6771) –
  poza `<select>`, który swoją listę otwiera już przy wciśnięciu.
- Długość (`takesLength`): podpowiedź zmienia ją tylko, gdy nie jest „Twoja” (`lengthYours` – zakres przeciągnięty, wpisana
  w okienku) i jest domyślną tego, co blok ma teraz (D662), albo tą z poprzedniej podpowiedzi (`given`).
- `taken` chowa podpowiedzi po wyborze tylko do następnej litery (`onType`) – szkic na telefonie i okienko zostają otwarte.
- `useTaskLike.onKey(e, shown)`: `shown` = podpowiedź jest teraz rysowana. Miejsce zajęte innym zdaniem (błąd, pytanie
  o listę, „Cofnij”) – `false`, Tab przechodzi dalej. Okno „Do Skrzynki” (440 × 92, jeden wiersz pod polem) rysuje ją
  obok nazwy okna, reszta pod polem w `flex-wrap` z podglądem słów – nigdy `truncate` na podglądzie.
- Sprawa: przyjęta podpowiedź idzie obok tytułu (`createTask({ title, ...like })`, `quickAdd(title, like)`; pasek –
  akcja `quickLike` tuż przed `quickAdd`, `widget.act` zapomina ją przy każdej innej). Słowa tytułu wygrywają:
  `offeredLike` w polu i `quickDraft` w procesie (kategoria z `like` tylko z `quickCategories`).
- Bloki w podpowiedziach: tylko `origin: 'user'` bez `sourceId` i bez id policzonego z danych (`isDerivedId`), bez sprawy,
  próśb, reszty zaparkowanego, odwołanych i przeniesionych; goły „Inne” bez nazwy, wariantu i rutyny nic nie mówi.
  Samo `origin` nie wystarcza: blok szablonu, sesji, wykładu przeniesiony na inny dzień (też o 04:00) jest tam `user`.
- **Blok, który zapisuje aplikacja** (propozycja, wariant, kopia dnia), dostaje id z `derivedId` albo `madeId()`, nigdy
  `newId()` – po tym poznaje się, że nie dodałeś go ręcznie. Ctrl z przeciągnięciem i Ctrl+V to Twoje dodanie (`newId`).
- Telefon, „Gęsta” (D898): chip i podpowiedź sprawy wyglądają na 30 px i sięgają palcem po 44 – zostaw im 7 px nad
  i pod (`in-data-[density=dense]:gap-y-3.5` / `py-[7px]`); lista `shrink-0` (w przewijanej kolumnie panelu inaczej
  znika) – test `tests/e2e-mobile/podobne.spec.ts` sprawdza zasięg dotyku i nieucięte słowa.
