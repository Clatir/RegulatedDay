// When the phone syncs (T4000): at the start and every 30 s while the app is in front, 1,5 s after a change made here (several
// changes – one run), one run at a time; without a connection it waits longer each time, a sign-in needed stops it until the
// user signs in again (Microsoft's passing trouble never does – `auth.test.ts`), a folder gone stops it with its message.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthError, GraphError } from '../../src/mobile/sync/graph'
import { NetworkError } from '../../src/mobile/sync/http'
import { RootGoneError, type SyncEngine } from '../../src/mobile/sync/engine'
import { SyncScheduler, type SyncStatus } from '../../src/mobile/sync/scheduler'

class StubEngine {
  runs = 0
  fail: Error[] = []
  waiting = 0
  gate: Promise<void> | null = null
  async pull() {
    this.runs++
    if (this.gate) await this.gate
    const e = this.fail.shift()
    if (e) throw e
    return { changed: [], copies: ['requests/r1-IPHONE-20261021T101500.json'] }
  }
  async push() {
    return { sent: 0, copies: [] }
  }
  pending() {
    return this.waiting
  }
}

let engine: StubEngine
let states: SyncStatus[]
let sched: SyncScheduler

beforeEach(() => {
  vi.useFakeTimers()
  engine = new StubEngine()
  states = []
  sched = new SyncScheduler(engine as unknown as SyncEngine, { onStatus: (st) => states.push(st) })
})
afterEach(() => {
  sched.stop()
  vi.useRealTimers()
})

describe('harmonogram synchronizacji telefonu', () => {
  it('przy starcie od razu, potem co 30 s; w tle nic', async () => {
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.runs).toBe(1)
    expect(sched.status).toMatchObject({ state: 'idle', copies: ['requests/r1-IPHONE-20261021T101500.json'] })
    await vi.advanceTimersByTimeAsync(29_999)
    expect(engine.runs).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(engine.runs).toBe(2)
    sched.stop()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(engine.runs).toBe(2)
  })

  it('zmiana tutaj: 1,5 s po ostatniej z kilku, z liczbą czekających', async () => {
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    engine.waiting = 2
    sched.kick()
    await vi.advanceTimersByTimeAsync(1000)
    sched.kick()
    expect(sched.status.pending).toBe(2)
    await vi.advanceTimersByTimeAsync(1499)
    expect(engine.runs).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(engine.runs).toBe(2)
  })

  it('jeden przebieg naraz: prośba w trakcie – jeszcze jeden zaraz po nim', async () => {
    let open!: () => void
    engine.gate = new Promise<void>((r) => (open = r))
    sched.start()
    const first = sched.syncNow()
    const second = sched.syncNow()
    expect(second).toBe(first)
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.runs).toBe(1)
    engine.gate = null
    open()
    await first
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.runs).toBe(2)
  })

  it('bez sieci: stan „offline” i ponowienia po 10, 30, 60, 120 s; z siecią – zwykły rytm', async () => {
    engine.fail = [new NetworkError(), new NetworkError(), new NetworkError()]
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status.state).toBe('offline')
    expect(sched.status.message).toMatch(/Brak połączenia/)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(engine.runs).toBe(2)
    await vi.advanceTimersByTimeAsync(20_000)
    // The retry after 30 s and the 30 s interval meet: one run each.
    expect(engine.runs).toBeGreaterThanOrEqual(3)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(sched.status.state).toBe('idle')
  })

  it('logowanie potrzebne: stan „auth”, bez kolejnych przebiegów do ponownego zalogowania', async () => {
    engine.fail = [new AuthError()]
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status).toMatchObject({ state: 'auth', message: 'Zaloguj się ponownie do OneDrive (Ustawienia telefonu).' })
    await vi.advanceTimersByTimeAsync(90_000)
    expect(engine.runs).toBe(1)
    sched.kick()
    await vi.advanceTimersByTimeAsync(2000)
    expect(engine.runs).toBe(1)
    sched.resume()
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.runs).toBe(2)
    expect(sched.status.state).toBe('idle')
  })

  it('folder usunięty z OneDrive: błąd z komunikatem, bez ponowień; błąd Graph – komunikat i ponowienie', async () => {
    engine.fail = [new RootGoneError()]
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status).toMatchObject({ state: 'error', message: expect.stringMatching(/Folderu danych nie ma już na OneDrive/) })
    engine.fail = [new GraphError(500, 'generalException', 'Coś poszło nie tak.')]
    await sched.syncNow()
    expect(sched.status.message).toBe('OneDrive: Coś poszło nie tak.')
    // The second failure in a row: the next try after 30 s.
    await vi.advanceTimersByTimeAsync(30_000)
    expect(sched.status.state).toBe('idle')
    expect(states.some((st) => st.state === 'syncing')).toBe(true)
  })
})
