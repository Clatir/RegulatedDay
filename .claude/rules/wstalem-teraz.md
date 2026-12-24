---
paths:
  - "src/shared/engine/wokeNow.ts"
  - "src/shared/engine/lateWake.ts"
  - "src/shared/engine/lateWakeApply.ts"
  - "src/shared/engine/restStarts.ts"
  - "src/renderer/features/today/morningChange.ts"
  - "src/renderer/features/today/WokeNow.tsx"
  - "src/renderer/features/today/LateWakeCard.tsx"
  - "src/renderer/features/today/dayTypeEdit.ts"
  - "src/renderer/features/today/TypeChangeDialog.tsx"
  - "src/renderer/features/ritual/TomorrowLine.tsx"
  - "tests/fs/woke-now.test.ts"
  - "tests/fs/late-wake.test.ts"
---

# Pobudka: „Wstałem teraz”, „Wstałeś później?”, linia jutra (D1112, D1113)

Źródło prawdy: specyfikacja „Model dnia” – „Późne wstanie” i „Wstałem teraz”; „Zakres 1.0” – rytuał, „Linia jutra”.

## „Wstałem teraz” (D1113, T6550–T6555, T6564–T6568)
- `wokeNow(ctx, state, dayFile)` – jedna reguła dla każdego miejsca (przycisk okna, `view.wokeNow` paska, Ctrl K) i jeszcze raz w procesie głównym na dniu z chwili
  kliknięcia. null = nie ma przycisku: od 12:00 (`MORNING_END_MIN`), mniej niż `LATE_WAKE_MIN` po pobudce, coś zaczęte ręcznie (`begunByHand`: blok bez `appCourse`, prośba,
  „Odcinam się”), „wolne”, zjazd stacjonarny, `asked.lateWake` już jest albo stoi `detectLateWake`. Pobudka w dół do 5 min (T6551).
- Przesuwa ta sama reguła co pole „pobudka”: własne bloki `wakeChange`, bloki migawki `dayPlan`; `blocks` = te, których planowana godzina naprawdę się zmienia. Start
  samoczynny cofa `courseBack` (`REST_BACK_REASON` – o nowej godzinie zacznie się sam; `reason: 'user'` zabroniłby tego na zawsze). Blok, którego startu nie da się cofnąć, zostaje w `keep`.
- **„Tylko aplikacja” = `appCourse` (T6564), nie `untouched`:** każde zdarzenie przebiegu bloku ma `autoRule` spoza `YOUR_RULES` – także `block.fg` i `block.pause` reguły `fixedStart` oraz
  odliczona nieobecność. `untouched` ocenia „Cofnij” jednego startu (tam stały wraca razem z nim) i zostaje dla D1082. `courseBack` cofa cały przebieg; stały, który odesłał blok w tło, biegnie dalej.
- `taken` obejmuje też elastyczne po pierwszym stałym zaczęte przed nową pobudką (T6568): cofnięte bez zmiany godziny, wynik i podpowiedź to mówią (`backOnly`). Niezaczęte o przespanej godzinie nie
  zaczynają się same: `DayContext.sleptFrom` (`dayContextOf`: `asked.lateWake` + `morningBound`) → `sleptThrough` w `awayStarts` i `selfStartLists` (T6567) – inaczej prowadzący zapisałby start wstecz.
- `asked.lateWake = LATE_WAKE_NOW` („now”): karta nie pyta o poranek już przesunięty, a przycisk nie przesuwa go drugi raz.
- Zapis: `DataFolder.wokeNow` / `undoWokeNow` = `serial` + `planWrite` + `dayStep` (plik dnia, potem zdarzenia; log odmówił – plik wraca; T6552). Okno i pasek tylko wołają
  (`hub` → `window.rd.wokeNow`, `WidgetDeps.wokeNow`), nigdy dwoma zapisami. Po zapisie `service.tick()` – rutyna może być należna od razu.
- „Cofnij” – `wokeNowBack`: całość albo tekst odmowy (`WOKE_TEXT`, kod `clickGone` = ostateczna, dymek / linia znika; inny błąd – zostaje do ponowienia). To, co
  aplikacja sama zrobiła od tamtej pory, cofa się najpierw (`morningStartsAgain`, `restStartsAgain(…, gone)` – T6553); start ręczny, zaparkowanie, odwołanie = odmowa.
  `WokeNowUndo.blocks` = każdy ruszony blok z planowaną godziną po zmianie (porównanie z `dayPlan`, także dla bloków migawki); `follow` = te, które ruszyła sama pobudka: kopia w pliku dnia
  od tamtej pory = odmowa (nie wróciłaby z pobudką). `takenElsewhere` cofa też `undo` tych samych startów z innego urządzenia (T6565), a `behindSince` stawia przywrócony, jeszcze
  biegnący blok w tle za tym, co zaczęło się od tamtej pory (T6566).
- Pasek: `wokeNow` w `⋯` (`bar-woke-now` + słowa skutku), linia `wokeNow:<dzień>` w `CHANGE_LINE` (z `moved:` i `quick:` jeden wiersz, `UNDO_LINE_MS`; telefon – `said`).
- Telefon: przycisk stoi w `day-controls` w jednym wierszu z typem, pobudką i „+ Blok” (D898), na miejscu słowa „pobudka” (`useWokeNow`, T6573) – osobny wiersz zabierał osi godzinę co rano;
  notki (seria) idą wtedy pod wiersz. 30 px + zasięg 44 px, `pb-px` – pod nim karta z własnym zasięgiem.

## „Wstałeś później?” – jeden krok (T6554)
- Karta pokazuje od razu listę i „Zastosuj · Nie” (bez zmian: „OK”). „Zastosuj” wysyła to, co pokazano (`lateWakeShown`: przesunięcia, skrócenia, zaparkowane), a `lateWakeChange`
  bierze dokładnie to albo null (dzień zmienił się od pokazania → odmowa, karta liczy się od nowa). Jeden `dayStep`, jedno „Cofnij” (`lateWakeBack`).
- Lista przesunięć i `question.seen` – `lateWake.ts` (bez zmian: D488, D337, `interfejs.md`, `sztywna-os.md`).

## Linia jutra w rytuale (D1112, T6556–T6560)
- `TomorrowLine` liczy jutro `useDay(date)` – jak „Dziś” (`dayUsable` false → sama nazwa dnia i „Otwórz jutro”, żadnych liczb). `firstFixedAt` – planowany start najwcześniejszego stałego.
- Tylko gdy `dzień rytuału + 1` jest jeszcze przed nami; rytuał minionego dnia ma „Otwórz jutro” w pasku zamknięcia.
- Pobudka: `setDayWake([date], …, 'jutro')` – „Cofnij” zawsze, gdy zmiana coś zmieniła (także bez własnych bloków), wszędzie, gdzie zmienia się pobudka jednego dnia. Enter oddaje fokus karcie (Ctrl+Enter dalej zamyka dzień).
- Typ: `setDayType(date, seen, typ, słowa)` – to samo w oknie typu „Dziś” dla dnia, który się nie zaczął (typ dnia tygodnia = brak wpisu; `zjazdTypeRaw`; `undoDaysToast`). Dzisiejszy typ – dalej `TypeChangeDialog` z blokami.
- Dzisiejsza pora snu nie jest nigdzie zapisywana: liczy się z pliku jutra (`next` w kontekście dnia), więc „Cofnij” pliku jutra oddaje i ją.
