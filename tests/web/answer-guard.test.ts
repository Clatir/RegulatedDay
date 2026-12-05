// @vitest-environment jsdom
/**
 * T5202, T5204: one click at a time for a key (a row of the ritual, a day of the morning's list) – told at once, without waiting for a render
 * (the second click of a double click comes before it); and a read again that can be awaited – it answers once a read begun after the call
 * ended (one begun again meanwhile takes over its waiters). T5206: a press in the same spot right after a key let go is not taken.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DAY_CLOSED_TEXT, guardClock, guardPointer, HOLD_MAX_MS, ITEM_GONE_TEXT, keyGuard, ReadWaiters, ROW_GONE_TEXT, SAME_SPOT_PX, SETTLE_MS, type Spot, TOUCH_SPOT_PX, watchPresses } from '@renderer/features/ritual/answerGuard'

afterEach(() => {
  vi.useRealTimers()
})

function deferred() {
  let resolve!: () => void
  let reject!: (e: unknown) => void
  const promise = new Promise<void>((a, b) => ((resolve = a), (reject = b)))
  return { promise, resolve, reject }
}

/** Every microtask done (the guard's `finally`, the waiters' answers). */
const settle = () => new Promise((r) => setTimeout(r, 0))

describe('jedno kliknięcie naraz na klucz (T5202)', () => {
  it('dwa wywołania tego samego klucza naraz – `fn` raz; inny klucz – oba; po zakończeniu klucz znowu wolny', async () => {
    const seen: string[][] = []
    const guard = keyGuard((held) => seen.push([...held]))
    const first = deferred()
    let runs = 0
    const a1 = guard.run('a', () => (runs++, first.promise))
    const a2 = guard.run('a', async () => void runs++)
    const b = guard.run('b', async () => void runs++)
    expect(runs).toBe(2)
    expect(guard.busy('a')).toBe(true)
    await a2
    await b
    expect(guard.busy('b')).toBe(false)
    expect(guard.busy('a')).toBe(true)
    first.resolve()
    await a1
    expect(guard.busy('a')).toBe(false)
    await guard.run('a', async () => void runs++)
    expect(runs).toBe(3)
    // What the window draws: taken and let go, each change once.
    expect(seen).toEqual([['a'], ['a', 'b'], ['a'], [], ['a'], []])
  })

  it('`fn`, które rzuca – klucz i tak wolny, błąd idzie dalej', async () => {
    const guard = keyGuard()
    const failed = deferred()
    const run = guard.run('a', () => failed.promise)
    failed.reject(new Error('IPC'))
    await expect(run).rejects.toThrow('IPC')
    expect(guard.busy('a')).toBe(false)
  })

  it('po zwolnieniu klucza przez 400 ms nie zaczyna się akcja w tym samym miejscu (8 px) – wiersz, który wskoczył pod kursor; inne miejsce i klawiatura – tak (T5206)', async () => {
    expect([SETTLE_MS, SAME_SPOT_PX]).toEqual([400, 8])
    let now = 1000
    let at: { x: number; y: number } | null = { x: 100, y: 200 }
    const guard = keyGuard(undefined, () => now, () => at)
    const did: string[] = []
    const act = (key: string) => guard.run(key, async () => void did.push(key))
    // 'a' pressed at (100, 200), let go at 1000.
    await act('a')
    // The row that moved under the pointer, clicked again in the same spot (within 8 px each way) at 1399 – nothing, answered at once.
    now = 1399
    at = { x: 108, y: 192 }
    await act('b')
    expect(did).toEqual(['a'])
    expect(guard.busy('b')).toBe(false)
    // A click elsewhere (9 px aside, or 40 px lower – the next row on purpose) – it goes; let go at 1399 at (100, 240).
    at = { x: 109, y: 200 }
    await act('c')
    at = { x: 100, y: 240 }
    await act('d')
    expect(did).toEqual(['a', 'c', 'd'])
    // The keyboard (no place) – it goes; the keys let go before it still guard their spots ('d' at (100, 240) let go at 1399).
    now = 1500
    at = null
    await act('e')
    at = { x: 100, y: 240 }
    await act('f')
    expect(did).toEqual(['a', 'c', 'd', 'e'])
    now = 1798
    await act('f')
    expect(did).toHaveLength(4)
    now = 1799
    await act('f')
    expect(did).toEqual(['a', 'c', 'd', 'e', 'f'])
    // 'f' let go at 1799 at (100, 240): the same spot at 2198 – nothing; at 2199 – it goes.
    now = 2198
    await act('g')
    expect(did).toHaveLength(5)
    now = 2199
    await act('g')
    expect(did).toEqual(['a', 'c', 'd', 'e', 'f', 'g'])
  })

  it('pamięta każde zwolnienie z ostatnich 400 ms, nie tylko ostatnie: powrót w miejsce wcześniejszego klucza – nic, aż minie jego okno', async () => {
    let now = 1000
    let at: Spot | null = { x: 100, y: 200 }
    const guard = keyGuard(undefined, () => now, () => at)
    const did: string[] = []
    const act = (key: string) => guard.run(key, async () => void did.push(key))
    // 'a' let go at 1000 at (100, 200); 'b' – elsewhere on purpose – let go at 1100 at (100, 260).
    await act('a')
    now = 1100
    at = { x: 100, y: 260 }
    await act('b')
    // Back on the spot of 'a' while its window lasts: the row there is new – nothing.
    now = 1399
    at = { x: 100, y: 200 }
    await act('c')
    expect(did).toEqual(['a', 'b'])
    now = 1400
    await act('c')
    expect(did).toEqual(['a', 'b', 'c'])
  })

  it('dotyk i pióro: „to samo miejsce” do 24 px w każdą stronę; mysz – 8 px', async () => {
    expect(TOUCH_SPOT_PX).toBe(24)
    let now = 1000
    let at: Spot | null = { x: 100, y: 200, touch: true }
    const guard = keyGuard(undefined, () => now, () => at)
    const did: string[] = []
    const act = (key: string) => guard.run(key, async () => void did.push(key))
    await act('a')
    // A finger 24 px away each way – the same spot: nothing; 25 px – elsewhere: it goes (let go at (125, 200)).
    now = 1100
    at = { x: 124, y: 176, touch: true }
    await act('b')
    expect(did).toEqual(['a'])
    at = { x: 125, y: 200, touch: true }
    await act('c')
    expect(did).toEqual(['a', 'c'])
    // The mouse keeps its 8 px: 9 px from where 'c' was let go – it goes.
    now = 1200
    at = { x: 134, y: 200 }
    await act('d')
    expect(did).toEqual(['a', 'c', 'd'])
  })

  it('kliknięcie serii (dwuklik, `detail` > 1), której poprzednie naciśnięcie było przed zwolnieniem – nic, także po 400 ms; seria zaczęta po zwolnieniu – idzie', async () => {
    let now = 1000
    let at: Spot | null = { x: 100, y: 200 }
    const guard = keyGuard(undefined, () => now, () => at)
    const did: string[] = []
    const act = (key: string) => guard.run(key, async () => void did.push(key))
    // 'a' – the first click of a double click at 990, let go at 1000; the second click comes at 1450 (a slow double click).
    await act('a')
    now = 1450
    at = { x: 101, y: 201, seriesFrom: 990 }
    await act('b')
    expect(did).toEqual(['a'])
    // A double click begun after the key was let go (the button did not move between its presses) – it goes.
    at = { x: 101, y: 201, seriesFrom: 1010 }
    await act('b')
    expect(did).toEqual(['a', 'b'])
  })

  it('koniec odczytu listy, na który czekała akcja: przez 400 ms od niego nic w miejscu ostatniego naciśnięcia sprzed niego; odczyt bez czekających – nic nie zmienia', async () => {
    let now = 1000
    let at: Spot | null = { x: 100, y: 200 }
    const guard = keyGuard(undefined, () => now, () => at)
    const w = new ReadWaiters()
    w.open()
    const stop = w.listen(guard.readEnded)
    const did: string[] = []
    const act = (key: string) => guard.run(key, async () => void did.push(key))
    // A read nobody waits for (the minute's, another device's change): no window.
    w.begin().end()
    await act('a')
    expect(did).toEqual(['a'])
    // A read an action waits for ends at 6000 (long after the key was let go): the press before it was at (100, 200).
    void w.wait()
    const read = w.begin()
    now = 6000
    read.end()
    now = 6399
    await act('b')
    expect(did).toEqual(['a'])
    now = 6400
    await act('b')
    expect(did).toEqual(['a', 'b'])
    // Not heard any more once stopped (the component gone).
    stop()
    void w.wait()
    const later = w.begin()
    now = 7000
    later.end()
    at = { x: 100, y: 200 }
    now = 7001
    await act('c')
    expect(did).toEqual(['a', 'b', 'c'])
  })

  it('kliknięcie ocenia się po chwili jego naciśnięcia: wciśnięte przed końcem odczytu, puszczone po nim – idzie; wciśnięte po nim w miejscu odpowiedzi – nic', async () => {
    let now = 1000
    let at: Spot | null = { x: 100, y: 200, at: 1000 }
    const guard = keyGuard(undefined, () => now, () => at)
    const w = new ReadWaiters()
    w.open()
    w.listen(guard.readEnded)
    const did: string[] = []
    // Row 1 answered at A (100, 200): its key holds until the list is read again.
    const row1 = guard.run('row1', async () => {
      did.push('row1')
      await w.wait()
    })
    const read = w.begin()
    // Row 3's button at C (100, 300) pressed at 1250; the read ends at 1300 (the last press before it – C); the click comes at 1330.
    now = 1250
    at = { x: 100, y: 300, at: 1250 }
    now = 1300
    read.end()
    await row1
    now = 1330
    await guard.run('row3', async () => void did.push('row3'))
    expect(did).toEqual(['row1', 'row3'])
    // A press at A begun after the read ended (1350) – the row that moved under it is not answered.
    now = 1350
    at = { x: 100, y: 200, at: 1350 }
    await guard.run('row2', async () => void did.push('row2'))
    expect(did).toEqual(['row1', 'row3'])
  })

  it('naciśnięcia z okna: dotyk i pióro (`pointerType`), początek serii kliknięć (`click` z `detail` > 1)', () => {
    const real = guardClock.now
    let t = 500
    guardClock.now = () => t
    try {
      watchPresses()
      window.dispatchEvent(new PointerEvent('pointerdown', { clientX: 1, clientY: 2, pointerType: 'pen' }))
      expect(guardPointer.last).toMatchObject({ x: 1, y: 2, touch: true })
      window.dispatchEvent(new PointerEvent('pointerdown', { clientX: 3, clientY: 4, pointerType: 'touch' }))
      expect(guardPointer.last?.touch).toBe(true)
      // The mouse: its first click at 600, the second of the series at 800 – it knows the press before it.
      t = 600
      window.dispatchEvent(new PointerEvent('pointerdown', { clientX: 5, clientY: 6, pointerType: 'mouse' }))
      window.dispatchEvent(new MouseEvent('click', { detail: 1 }))
      expect(guardPointer.last).toEqual({ x: 5, y: 6, at: 600 })
      t = 800
      window.dispatchEvent(new PointerEvent('pointerdown', { clientX: 5, clientY: 6, pointerType: 'mouse' }))
      window.dispatchEvent(new MouseEvent('click', { detail: 2 }))
      expect(guardPointer.last).toEqual({ x: 5, y: 6, at: 800, seriesFrom: 600 })
      // A click with no press of its own (a screen reader, voice control, `element.click()` – `detail` 0 or 1) is no part of that series.
      window.dispatchEvent(new MouseEvent('click', { detail: 0 }))
      expect(guardPointer.last?.seriesFrom).toBeUndefined()
      expect(guardPointer.last).toMatchObject({ x: 5, y: 6 })
      window.dispatchEvent(new PointerEvent('pointerdown', { clientX: 5, clientY: 6, pointerType: 'mouse' }))
      window.dispatchEvent(new MouseEvent('click', { detail: 2 }))
      window.dispatchEvent(new MouseEvent('click', { detail: 1 }))
      expect(guardPointer.last?.seriesFrom).toBeUndefined()
    } finally {
      guardClock.now = real
    }
  })

  it('miejsce naciśnięcia z okna: `pointerdown` – punkt, `keydown` – klawiatura (null); bez żadnego naciśnięcia – null', () => {
    guardPointer.last = null
    watchPresses()
    watchPresses()
    expect(guardPointer.last).toBeNull()
    window.dispatchEvent(new MouseEvent('pointerdown', { clientX: 12, clientY: 34 }))
    expect(guardPointer.last).toMatchObject({ x: 12, y: 34 })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(guardPointer.last).toBeNull()
  })

  it('słowa dymków (D941, D942, D945)', () => {
    expect(ROW_GONE_TEXT).toBe('Tego wiersza nie ma już na liście – nic nie trzeba robić.')
    expect(ITEM_GONE_TEXT).toBe('Ta pozycja jest już rozstrzygnięta – nic nie trzeba robić.')
    expect(DAY_CLOSED_TEXT).toBe('Ten dzień jest już zamknięty.')
  })
})

describe('odczyt z obietnicą (T5204)', () => {
  it('czekający przechodzi na odczyt zaczęty po wywołaniu; odczyt zastąpiony nowszym (nowe dane) oddaje go temu nowszemu', async () => {
    const w = new ReadWaiters()
    w.open()
    // A read already going when you ask: not yours.
    const before = w.begin()
    let done = false
    void w.wait().then(() => (done = true))
    before.end()
    await settle()
    expect(done).toBe(false)
    // The next read begins, a change of the data begins another before it ends: the first one is dropped, the second one answers.
    const first = w.begin()
    first.drop()
    const second = w.begin()
    first.end()
    await settle()
    expect(done).toBe(false)
    second.end()
    await settle()
    expect(done).toBe(true)
  })

  it('odczyt, który się nie udał, też kończy czekanie (`end` po błędzie); zamknięcie (odmontowanie) puszcza wszystkich', async () => {
    const w = new ReadWaiters()
    w.open()
    let a = false
    let b = false
    void w.wait().then(() => (a = true))
    const read = w.begin()
    void w.wait().then(() => (b = true))
    read.end()
    await settle()
    expect([a, b]).toEqual([true, false])
    w.close()
    await settle()
    expect(b).toBe(true)
    // Closed: a new wait answers at once; open again – it waits for a read.
    await w.wait()
    w.open()
    let c = false
    void w.wait().then(() => (c = true))
    await settle()
    expect(c).toBe(false)
    const dropped = w.begin()
    w.close()
    dropped.drop()
    await settle()
    expect(c).toBe(true)
  })

  it('odczyt, który nie odpowiada – czekanie kończy się po 5 s (T5207, D72: nic nie trzyma na stałe)', async () => {
    expect(HOLD_MAX_MS).toBe(5000)
    vi.useFakeTimers()
    const w = new ReadWaiters()
    w.open()
    let done = false
    void w.wait().then(() => (done = true))
    w.begin()
    await vi.advanceTimersByTimeAsync(HOLD_MAX_MS - 1)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
    // A read that answers in time leaves no timer behind.
    void w.wait()
    w.begin().end()
    await vi.advanceTimersByTimeAsync(0)
    expect(vi.getTimerCount()).toBe(0)
  })
})
