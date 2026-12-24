---
paths:
  - "src/shared/engine/dragRest.ts"
  - "src/shared/engine/shiftRest.ts"
  - "src/renderer/features/plan/restDrag.ts"
  - "src/renderer/features/plan/groupDrag.ts"
  - "src/renderer/features/plan/Timeline.tsx"
  - "src/renderer/features/week/DayGrid.tsx"
  - "src/renderer/features/week/weekActions.ts"
  - "src/renderer/features/week/WeekPushLine.tsx"
  - "src/renderer/features/today/groupActions.ts"
  - "src/renderer/components/GroupLine.tsx"
  - "src/renderer/components/Toasts.tsx"
  - "tests/unit/engine/drag-rest.test.ts"
  - "tests/web/drag-rest.test.ts"
  - "tests/e2e/drag-rest.spec.ts"
  - "tests/e2e-mobile/drag-rest-phone.spec.ts"
---

# Reszta dnia przeciągnięciem (D1117, T6605–T6613, T6621–T6623)

Źródło prawdy: specyfikacja „Konwencje interfejsu” – „Reszta dnia przeciągnięciem”. Reguła reszty (co jedzie i dokąd): `zmiany-grupowe.md`, `shiftedRestDay`.

- **Jeden licznik** – `engine/dragRest.ts`, nic nie układa bloków po swojemu: `restGrabs` (czy Shift w ogóle bierze resztę), `restDragPreview` (dzień w trakcie), `restBeside` (czy przycisk ma co ruszyć), `restAfterDrag`
  (dzień po zwykłym przeciągnięciu z resztą). `shiftedRestDay(…, dragged)` dokłada trzymany blok, który reguła reszty zostawia, a przeciągnięcie rusza (dojazd, zajęcia – `withDragged`).
- **Shift** – `restDrag` w `Timeline` (prop z `TodayPage`; bez niego gest nie istnieje – „Szablony”) i `restOn` w `DayGrid`. Liczy się klawisz z ostatniego zdarzenia: `keydown` / `keyup` ponawia `dragMove` w tym samym miejscu. Warunek: ciało bloku,
  nie palec, bez Ctrl, w kolumnie swojego dnia. Z Shiftem nie ma celu zamiany ani „równolegle”. Podgląd = `drop` (ten sam licznik), kafle reszty `data-rest-moved`, napis `rest-hint` (`restHintText`).
- **Przycisk** – `AlsoAction { label, run }` obok „Cofnij”: dymek (`Toast.also`, `alsoToast`), linia (`showGroupLine({ also })`, `alsoGroupLine`; `WeekPushLine`, `week-pushed-also`). `run` oddaje `true` tylko po zapisie: wtedy znika dymek albo linia,
  a jej zmiana schodzi ze stosu (`mergedUndo`) – „Cofnij” nowej linii oddaje obie. Tekst – dlaczego nic nie zapisano; `false` albo wyjątek – dymek zostaje na cały swój czas. Póki biegnie, oba przyciski i Ctrl+Z są wyłączone.
- **Zapis po zwykłym przeciągnięciu** – `changeDaysGroup(…, { drag: { wrote } })`: `beforeDrag` cofa w pamięci edycję przeciągnięcia (także pliku, który ono utworzyło i do którego coś doszło), liczy resztę na dniu sprzed niego i pisze jedną
  edycję na dzień; kilka dni – wszystkie albo żaden (`stale` → `SPREAD_CHANGED_TEXT`). Dlatego Shift i przycisk dają ten sam plik.
- **Minuty** – `RestShifted.by` (o ile naprawdę idzie każdy blok: od miejsca, z którego liczy `shifted`, do startu po zmianie), nigdy różnica wskaźnika: reszta staje na „teraz”, 04:00 i 03:59. `restByText(by)` – jedna liczba albo
  „−115 do −145 min”; podgląd ma `by`, przycisk listę z `restBeside` (bloki poza przeciągniętym, na dniu z modułem energii jak przy kliknięciu). Zapis dostaje dalej minuty wskaźnika.
- **„Tydzień”** – oba przyciski linii przez `pressWeekPush(seq, 'act' | 'also')`: `going` wyłącza przyciski i Ctrl+Z (`UNDO_KEPT` w `showWeekLine`) i trzyma linię po terminie; po „Rozsuń” zostaje samo „Cofnij” z `within`
  (druga „reszta” przesunęłaby te same bloki dwa razy – w „Dziś” linia znika). `rest-hint` stoi nad paskiem miejsca (`DropBand`), nie w nim.
- **Kiedy nie ma przycisku**: `restBeside` puste (nic obok albo nic nie ruszy się o minutę), po „Rozsuń”, inny dzień, „równolegle”, zamiana, kopia, blok zaczęty albo miniony. Nie dodawaj przycisku tam, gdzie menu mówi, że nie ma czego przesunąć.
- **Linia nad przewiniętą osią** – `useFreshLine(at, view)`: `UNDO_MS` od pokazania (w „Tygodniu” z dwóch linii tylko nowsza) `sticky` pod nagłówkiem („Dziś” – `--sticky-head`, kolumny – `--line-top` z `useStickyHead(…, LINE_TOP_VAR)` w `DayGrid`), potem na swoim miejscu. Dotyczy każdej nowej
  linii tych dwóch widoków (też „Rozsuń” i poprawek przeszłości), nie „Spraw”, Kalendarza i szablonu.
- **Telefon**: tylko przycisk. Dymek z `also` ma tekst w swoim wierszu (`phone:block`), linia zawija przyciski z `gap-y-3.5` – dwa rzędy po 30 px mają wtedy po 44 px dla palca. Test: 390, 320 i 130 %.
