/**
 * T5202, T5204: one click at a time for a key (a row of the ritual, a day of the morning's list) – told at once, without waiting for a render
 * (the second click of a double click comes before it); and a read again that can be awaited – it answers once a read begun after the call
 * ended (one begun again meanwhile takes over its waiters).
 */
import { describe, expect, it } from 'vitest'
import { DAY_CLOSED_TEXT, keyGuard, ReadWaiters, ROW_GONE_TEXT } from '@renderer/features/ritual/answerGuard'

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
})
