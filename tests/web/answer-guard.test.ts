// @vitest-environment jsdom
/**
 * T5202, T5204: one click at a time for a key (a row of the ritual, a day of the morning's list) – told at once, without waiting for a render
 * (the second click of a double click comes before it); and a read again that can be awaited – it answers once a read begun after the call
 * ended (one begun again meanwhile takes over its waiters). T5206: a press in the same spot right after a key let go is not taken.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DAY_CLOSED_TEXT, guardPointer, HOLD_MAX_MS, keyGuard, ReadWaiters, ROW_GONE_TEXT, SAME_SPOT_PX, SETTLE_MS, watchPresses } from '@renderer/features/ritual/answerGuard'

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
    // The keyboard (no place) – it goes; and after it nothing has a place to compare with.
    now = 1500
    at = null
    await act('e')
    at = { x: 100, y: 240 }
    await act('f')
    expect(did).toEqual(['a', 'c', 'd', 'e', 'f'])
    // 'f' let go at 1500 at (100, 240): the same spot at 1899 – nothing; at 1900 – it goes.
    now = 1899
    await act('g')
    expect(did).toHaveLength(5)
    now = 1900
    await act('g')
    expect(did).toEqual(['a', 'c', 'd', 'e', 'f', 'g'])
  })

  it('miejsce naciśnięcia z okna: `pointerdown` – punkt, `keydown` – klawiatura (null); bez żadnego naciśnięcia – null', () => {
    guardPointer.last = null
    watchPresses()
    watchPresses()
    expect(guardPointer.last).toBeNull()
    window.dispatchEvent(new MouseEvent('pointerdown', { clientX: 12, clientY: 34 }))
    expect(guardPointer.last).toEqual({ x: 12, y: 34 })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(guardPointer.last).toBeNull()
  })

  it('słowa dymków (D941, D942)', () => {
    expect(ROW_GONE_TEXT).toBe('Tego wiersza nie ma już na liście – nic nie trzeba robić.')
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
