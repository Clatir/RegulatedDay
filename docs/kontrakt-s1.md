# Kontrakt S1 (1.64.0) – „Zaparkuj” jak parking: silnik ↔ ekrany

Stan: zaimplementowane w drzewie `RD-164-s1` (gałąź `claude/1.64-s1`), testy silnika zielone. Nazwy poniżej są dokładne – ekrany piszą przeciw nim.
Decyzje: D1040, D1042, D1046, D1047; techniczne T5940–T5949 (rejestr dopisze S1).

## 1. Zdarzenia (log dnia, `RULES_VERSION` = 30, `PARK_LIST_FROM` = 30 w `src/shared/model/events.ts`)

| Co | Zdarzenia | Uwagi |
|---|---|---|
| „Zaparkuj” niezaczętego | `block.park { block, at, rule: 'user' }` | bez zmian |
| „Zaparkuj” zaczętego (biegnie / pauza) | `block.end { block, at, done: false, rule: 'park' }` | bez zmian w zdarzeniu; od v30 fold daje `parkedBegun` (lista), v < 30 = koniec na zawsze (D714) |
| „Zacznij” z listy – niezaczęty | `block.start` (zwykły start, z pytaniem o koszt jak zawsze) | zaparkowanie zostaje w widokach przed startem |
| „Zacznij” z listy – zaczęty | `block.restart { block, at, confirmUntil? }` (+ `block.fg`, gdy był w tle) | TEN SAM blok: przebiegi sumują się, koszt jeden, reszta = plan − przebiegło |
| Powrót na oś (przeciągnięcie) – niezaczęty | edycja pliku dnia `startMin` (kotwica zdjęta) + `undo { target: <id block.park>, reason: 'unpark' }` każdego żywego parku | |
| Powrót na oś – zaczęty | `block.restart { confirmUntil: null }` + `block.pause { place? }` | czeka zapauzowany w miejscu upuszczenia z resztą |
| „Odwołaj” / „Nie będzie” | `block.cancel { rule: 'user' / 'ritual' }` | zaczęty: przebieg zostaje, reszta niezrobiona |
| „Przenieś na…” niezaczętego | pliki dni jak dotąd (`moveBetweenDays`: to samo id, `moves`+1, `movedFrom`) | na dniu docelowym stoi na osi (nie na liście) |
| „Przenieś na…” zaczętego | plik źródła `restMoved[id] = data`, plik celu: nowy blok `restBlockId(źródło, id)` o długości reszty, `moves`+1 | zaczęty blok zostaje w swoim dniu z przebiegami |
| 04:00 (prowadzący) | jak „Przenieś na…” + `block.park { rule: 'carry', at: 04:00 nowego dnia }` z id `carryParkId` | dni do 3 wstecz, prosto na dziś; licznik `moves`+1 |
| „Cofnij” akcji z listy | `undo` każdego zdarzenia, które akcja zapisała (akcja timera `undoParked`) | |

## 2. Fakty (`src/shared/engine/facts.ts`)
- `BlockFact.parkedBegun: number | null` – indeks końca przez „Zaparkuj” zaczętego bloku (v ≥ 30); null – nie czeka na liście.
- `BlockFact.endV?: number` – wersja reguł końca. `parkedAt` (niezaczęty) bez zmian.
- `DayFile.restMoved?: Record<string, string>` (plan.ts), `DayContext.restMoved?: readonly string[]` (day.ts).

## 3. Czyste funkcje dla ekranów (`src/shared/engine/parked.ts`)
```ts
type ParkedHow = 'unstarted' | 'begun'
interface ParkedItem {
  id: string; info: BlockInfo; block: PlanBlock | null   // null – zaczęty spoza planu („Pracuję”, „Przerwa”)
  how: ParkedHow; restMin: number; ranMin: number; moves: number
  workEnd: boolean      // „przez Koniec pracy” (D1047)
  carried: boolean      // przyszedł o 04:00
  askCancel: boolean    // moves >= 3 → „Odwołać?” (D1046)
  at: number            // kiedy zaparkowany (indeks siatki)
}
parkedItems(ctx: Pick<DayContext,'plan'|'gone'|'restMoved'>, state: Pick<DayState,'blocks'|'facts'>): ParkedItem[]   // lista dnia, w kolejności parkowania
parkedHow(f: BlockFact | undefined): ParkedHow | null
parkedDetail(it: Pick<ParkedItem,'restMin'|'workEnd'|'moves'>): string   // „reszta 25 min · przez Koniec pracy · przeniesiony 2×”
ASK_CANCEL_TEXT = 'Odwołać?'
restBlockOf(item, plan, fromDate, at?): PlanBlock   // blok reszty (nazwa bloku spoza planu: blockName(restBlockOf(...)))
```
W oknie: `model.ctx` i `model.state` z `DayModel` dają `parkedItems(model.ctx, model.state)`.
„Tydzień”: `HorizonDay.parked?: HorizonParked[]` (`src/shared/engine/week.ts`) –
`{ id, named: NamedBlock, categoryId, how, restMin, moves, workEnd, askCancel }` (nazwa: `blockName(p.named, names)`; brak pola – pusta lista).

## 4. Okno – IPC i funkcje sklepu
IPC (`window.rd.timer(TimerIn)`, `TimerIn` w `src/shared/api.ts`; wynik `TimerResult` z `wrote.ids`):
- `{ a: 'start', block, day }` – „Zacznij” (oba rodzaje); `confirm` jak zawsze przy koszcie.
- `{ a: 'unpark', block, day, place? }` – powrót na oś; `place` = instant (ms) upuszczenia (tylko zaczęty).
- `{ a: 'cancel', block, day }` – „Odwołaj”.
- `{ a: 'park', block, day }` – „Zaparkuj” (niezaczęty i zaczęty; już zaparkowany → `code: 'parked'`).
- `{ a: 'undoParked', ids, day }` – „Cofnij” akcji listy (`ids` = `wrote.ids`). Odmowy: `code: 'notParked' | 'parked' | 'clickGone'`.

Gotowe funkcje okna (`src/renderer/features/today/parkedActions.ts` – można je wołać wprost; każda czyta dane od nowa i pokazuje toast z „Cofnij”):
```ts
startParked(date: string, id: string, name: string): Promise<boolean>
cancelParked(date: string, id: string, name: string): Promise<boolean>
dropParked(model: DayModel, item: Pick<ParkedItem,'id'|'how'|'block'>, minute: number, name: string): Promise<boolean>   // minute = minuta logiczna osi
moveParkedRest(model: DayModel, item: ParkedItem, to: string, name: string, at?: number): Promise<boolean>              // „Przenieś na…” zaczętego
undoParked(date: string, ids: readonly string[]): Promise<boolean>
parkedLine.{start,cancel,drop,moved}   // teksty toastów
```
„Przenieś na…” niezaczętego: bez zmian (`moveDayBlock` / `MoveDialog`). `MoveDialog` sam rozpoznaje zaczęty zaparkowany (`parkedItems` … `how === 'begun'`) i woła `moveParkedRest`.
„Tydzień” – upuszczenie na kolumnę: `dropParkedOnDay({ today, from, id, target: WeekDrop, namesOf })` (`src/renderer/features/week/WeekParked.tsx`; własny dzień → `dropParked`, inny → przeniesienie o tej godzinie).

Pasek i panel zasobnika: `BarButtons.park: boolean` (reguła „Pauzy” – `pausableFront`), przycisk `bar-park` → `act('park')`; main `widgetAction('park', arg?)` bez `arg` parkuje blok pokazany z przodu. Panel bloku: `blockNow.parkable` jak dotąd.

## 5. Rytuał (`src/shared/engine/ritual.ts`)
```ts
{ kind: 'parked'; block: string; how: ParkedHow; restMin: number; moves: number; askCancel: boolean; workEnd: boolean; answered: boolean;
  at: number;                                            // T5954: chwila zaparkowania (indeks siatki, jak `from` innych wierszy)
  carried?: boolean; carriedTo?: string; carriedBlock?: string }   // D1051
```
Id wiersza `ritual:<dzień>:parked:<blok>`. Odpowiedzi `ritualAnswer` / `window.rd.ritualAnswer(day, rowId, choice)`:
- `'tomorrow'` – „Jutro” (✓, Enter; zapisuje tylko znacznik – przeniesie 04:00),
- `'drop'` – „Nie będzie” (`block.cancel`),
- „Inny dzień” – NIE odpowiedź: okno otwiera `MoveDialog` (blok: `item.block ?? { ...restBlockOf(item, plan, date), id: item.id }`).
Tekst wiersza: `` `${nazwa} zaparkowany · ${parkedDetail(r)}` `` + `` ` · ${ASK_CANCEL_TEXT}` `` gdy `askCancel`.
Znika: wiersz `parkedAnchored` („Zostaw · Usuń”); jego odpowiedzi z dni zamkniętych liczą się jako odpowiedź nowego wiersza.
`parkedBegun` („Zostaw”) zostaje tylko dla końców przez „Zaparkuj” z logów sprzed v30.

**D1051 – rytuał po 04:00** (`carried: true`): blok już przeszedł do dnia `carriedTo` (tam ma id `carriedBlock` – zaczęty: blok reszty). Wiersz
`answered: true`, tekst odpowiedzi „Jutro – przeszedł na dziś” (gdy `carriedTo` to nie dziś: „Jutro – przeszedł na <dzień>”). Zmiana:
- „Nie będzie” – `ritualAnswer(day, rowId, 'drop')`: główny proces odwołuje `carriedBlock` w dniu `carriedTo`, potem wiersz znika. Odmowa
  (blok tam zaczęty / odwołany / przeniesiony dalej) – `{ ok: false, why: CARRIED_GONE }` bez `code` – pokaż `why`, wiersz zostaje.
- „Inny dzień” – `MoveDialog` bloku `carriedBlock` z dnia `carriedTo` (niezaczęty zaparkowany – zwykłe `moveBetweenDays`), po udanym
  przeniesieniu `ritualAnswer(day, rowId, 'other')` – wiersz znika.
- `'tomorrow'` na takim wierszu nic nie zapisuje (`[]`).

**D1048:** zaczęty i zapauzowany blok pracy zaparkowany przez „Koniec pracy” / zamknięcie dnia jest na liście jak zaczęty zaparkowany
(`how: 'begun'`, `workEnd: true` – dopisek „przez Koniec pracy”).

## 6. Pliki ekranów, które S1 już zmienił (do przejęcia przez wykonawcę UI)
`ParkedList.tsx` (nowy), `TodayPage.tsx` (lista w `SidePanel`, przeciąganie z listy na oś, `foldSummary` z `parkedItems`), `RitualPanel.tsx` (wiersz `parked`),
`MoveDialogs.tsx` (reszta zaczętego), `WeekParked.tsx` (nowy) + `DayGrid.tsx` (wiersz „Zaparkowane: N”), `weekCaseDrop.ts` (`modelOf` wyeksportowane).
Nietknięte: `groupMenu.ts` (PARK_NOTE), F1/skróty, telefon (arkusz), `LateWakeCard`, `ExchangeDialog`.
