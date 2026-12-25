---
paths:
  - "src/main/data/**"
  - "src/main/engine/**"
  - "src/shared/data/**"
  - "src/shared/sync/**"
  - "tests/fs/**"
  - "tests/sim/**"
  - "tests/scale/**"
---

# Dane: „Ostatnio usunięte” (N24) i „nieznane” to nie „nie ma” (T6892)

Wydzielone z `dane.md` (limit reguł 20 KB); reszta folderu danych – tam.

- **„Nie da się teraz odczytać” nigdy nie udaje „nie ma”** (T6892): listy do pokazania (`collection`) pomijają plik nieczytelny, a bloki i dni wskazują rutynę i szablon samym id. Widok mówi więc
  o brakach sam: `DataView.unread` (pliki pominięte przez listy, `rd.json`, cała lista nieodczytana – `folder.unreadRecords()`; `listUnread`) i `DataView.gone` (`folder.goneRecords(nazwane)` – szablony i
  rutyny, o których coś mówi, że ich nie ma: usunięcie w Twojej kolejce, ostatnia wersja historii `delete`, albo 10 min – `NAMED_WAIT_MS` – bez pliku przy ustalonym folderze i działającym OneDrive, dla
  folderu z kopii bez `.history`). Id spoza list i spoza `gone` jest **nieznane** (`mayBeThere`): nic się z niego nie liczy ani nie zapisuje. `gone` = null (widok bez tej wiadomości) – jak dawniej.
  Nowe miejsce, które bierze rekord po id: pytaj `mayBeThere` / `listUnread`, nigdy samego `find`. Testy: `tests/fs/named-records.test.ts`.
- „Ostatnio usunięte” (N24): `RecordStore.write` (powód `edit`) dnia → `shared/data/removed.ts` `dayRemovals` (wyjęty z pliku bez
  `movedTo`, nowe odwołanie; edycja, która zmienia też serię – `QueuedEdit.series` – nie daje notatki) → po udanym `put`
  `history.removal` z chwilą edycji (`edit.at`) i `taken` (załączniki zdjęte z wpisem – `removalMarks` w `enqueue`, id → `removedAt`,
  `QueuedEdit.taken`, właściciel-blok – `takenBy`; to samo w migawce `delete` rekordu – `RecordStore.remove(rel, at, taken)` – i `archive`
  serii: nigdy `delete`, bo `joinCopy` uznałby brak pliku za usunięcie celowe) – jeden plik na
  edycję w `.history/.removed/` (kropka: `records()` go pomija), starsze niż `REMOVED_MS` (30 dni) sprząta następny zapis.
  `folder.removedItems` (IPC `historyRemoved`): `history.records(unread, REMOVED_KINDS)` – brak pliku (nie usunięcie czekające w kolejce; seria – `archived` w pliku)
  + najnowsza wersja bez kopii konfliktowych to `delete` (chwila – `Snapshot.at`); seria tylko `archived` – rekord teraz bez archiwum z
  `until`/`count` najnowszej wersji niezarchiwizowanej; bloki – najnowsza notatka każdego id ze wszystkich dni, gdy bloku nie ma w planie
  `ownContext` ani w `movedTo`, bez cofniętego usunięcia (blok znowu w pliku, odwołanie zdjęte), bez zdjętego samego wpisu bloku migawki
  (`snapshotEntries`) i bez bloku z `movedFrom`, gdy plik dnia
  źródłowego nie ma `movedTo[id]` = ten dzień; wartość, `startMin` i `anchorGone` z `ownContext` policzonego od nowa z plikiem po
  `restoredDay` (nie stanąłby z innego powodu – pominięty), `frozen` z `day.freeze`; załączniki – `removedWith(…, taken)` (id z
  usunięcia, `removedAt` bez zmian, właściciel), lista nieczytelna – `attachmentsUnknown`; nieczytelne (też historia: `unread` w
  `records`/`list`/`removals`) → `complete: false`. Okno: `features/history/RemovedList.tsx` (odczyt po zmianie danych najwyżej co
  `REMOVED_REREAD_MS`, od razu po `useRemovedChanges`; „nic” tylko przy `complete`), `removedText.ts` (`restoreOff`),
  `removedActions.ts` (`restoredDay` / `removedAgain`; rekord – `editOf` w turze, seria tylko w archiwum; `RemovedItem.attachments` –
  `restoreEdits` z `withOwner`, „Cofnij” – `removalEdits`; bez wpisu właściciela – nic).
