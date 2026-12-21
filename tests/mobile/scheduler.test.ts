// When the phone syncs (T4000): at the start and every 30 s while the app is in front, 1,5 s after a change made here (several
// changes – one run), one run at a time; without a connection it waits longer each time, a sign-in needed stops it until the
// user signs in again (Microsoft's passing trouble never does – `auth.test.ts`), a folder gone stops it with its message.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthError, GraphError, SleepCut, Sleeper, UPLOAD_TIMEOUT, graphErrorText } from '../../src/mobile/sync/graph'
import { NetworkError } from '../../src/mobile/sync/http'
import { PullCutError, RootGoneError, UnkeptPushError, type FailedFile, type SyncEngine } from '../../src/mobile/sync/engine'
import { SyncScheduler, type SyncStatus } from '../../src/mobile/sync/scheduler'

class StubEngine {
  runs = 0
  fail: Error[] = []
  failed: Array<{ rel: string; message: string }> = []
  waiting = 0
  gate: Promise<void> | null = null
  /** The engine's calls in their order. */
  calls: string[] = []
  async pull() {
    this.runs++
    this.calls.push('pull')
    if (this.gate) await this.gate
    const e = this.fail.shift()
    if (e) throw e
    return { changed: [] as string[], copies: ['requests/r1-IPHONE-20261021T101500.json'], failed: [] as Array<{ rel: string; message: string }>, left: [] as Array<{ rel: string; copy: string }> }
  }
  async push(): Promise<{ sent: number; copies: string[]; failed: Array<{ rel: string; message: string }>; left: Array<{ rel: string; copy: string }> }> {
    this.calls.push('push')
    return { sent: 0, copies: [], failed: this.failed, left: [] }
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
  it('tik interwału w trakcie trwającego przebiegu jest pominięty – bez przebiegów jeden za drugim (T6083)', async () => {
    let open!: () => void
    engine.gate = new Promise<void>((r) => (open = r))
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.runs).toBe(1)
    // A run of 75 s: the ticks at 30 and 60 s fall into it.
    await vi.advanceTimersByTimeAsync(75_000)
    engine.gate = null
    open()
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.runs).toBe(1)
    // The next tick (90 s) runs as usual.
    await vi.advanceTimersByTimeAsync(15_000)
    expect(engine.runs).toBe(2)
  })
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
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.runs).toBe(1)
    engine.gate = null
    open()
    await first
    // The one asked for during the run: right after it – its promise with it (T4093).
    await second
    expect(engine.runs).toBe(2)
  })

  it('prośba o przebieg w trakcie przebiegu, który się nie udał: następny dopiero po przerwie, nie od razu (przegląd TEL2, runda 2)', async () => {
    let open!: () => void
    engine.gate = new Promise<void>((r) => (open = r))
    engine.fail = [new NetworkError()]
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    // The interval's or a change's run (not forced).
    void sched.syncNow(false)
    engine.gate = null
    open()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status.state).toBe('offline')
    expect(engine.runs).toBe(1)
    await vi.advanceTimersByTimeAsync(9_999)
    expect(engine.runs).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(engine.runs).toBe(2)
    expect(sched.status.state).toBe('idle')
  })

  it('przebieg wymuszony („teraz”, powrót na pierwszy plan) zamówiony w trakcie nieudanego: od razu po nim, bez czekania na przerwę (przegląd TEL2, runda 3)', async () => {
    let open!: () => void
    engine.gate = new Promise<void>((r) => (open = r))
    engine.fail = [new NetworkError()]
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    void sched.syncNow()
    engine.gate = null
    open()
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.runs).toBe(2)
    expect(sched.status.state).toBe('idle')
  })

  it('zatrzymanie czeka na trwający przebieg; prośba zamówiona w jego trakcie już nie rusza (przegląd TEL3)', async () => {
    let open!: () => void
    engine.gate = new Promise<void>((r) => (open = r))
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    void sched.syncNow()
    let stopped = false
    const stop = sched.stop().then(() => (stopped = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(stopped).toBe(false)
    engine.gate = null
    open()
    await stop
    expect(engine.runs).toBe(1)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(engine.runs).toBe(1)
  })

  it('harmonogram zatrzymany: przebieg zamówiony w trakcie ostatniego już nie rusza po nim (przegląd TEL3, runda 2)', async () => {
    let open!: () => void
    engine.gate = new Promise<void>((r) => (open = r))
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    const stop = sched.stop()
    // A caller holding this scheduler from before its stop (the background's last send) asks for a run meanwhile.
    const late = sched.syncNow()
    engine.gate = null
    open()
    await stop
    await late
    await vi.advanceTimersByTimeAsync(60_000)
    expect(engine.runs).toBe(1)
  })

  it('„teraz” w trakcie przebiegu: obietnica kończy się dopiero z przebiegiem zamówionym, nie z trwającym (przegląd TEL3, runda 2)', async () => {
    let open1!: () => void
    let open2!: () => void
    engine.gate = new Promise<void>((r) => (open1 = r))
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    let done = false
    const asked = sched.syncNow().then(() => (done = true))
    engine.gate = new Promise<void>((r) => (open2 = r))
    open1()
    await vi.advanceTimersByTimeAsync(0)
    // The run in progress ended: the one asked for runs now – the promise waits for it.
    expect(engine.runs).toBe(2)
    expect(done).toBe(false)
    engine.gate = null
    open2()
    await asked
    expect(done).toBe(true)
  })

  it('bez sieci: stan „offline” i ponowienia po 10, 30, 60, 120 s – co-30-sekundowe pytanie i zmiana tutaj czekają na przerwę; z siecią – zwykły rytm', async () => {
    engine.fail = [new NetworkError(), new NetworkError(), new NetworkError()]
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status.state).toBe('offline')
    expect(sched.status.message).toMatch(/Brak połączenia/)
    expect(engine.runs).toBe(1)
    // t = 10 s: the second try (fails – the next one after 30 s, at 40 s).
    await vi.advanceTimersByTimeAsync(10_000)
    expect(engine.runs).toBe(2)
    // t = 30 s: the interval's turn waits for the pause.
    await vi.advanceTimersByTimeAsync(20_000)
    expect(engine.runs).toBe(2)
    // A change here meanwhile: it goes with the try at 40 s.
    sched.kick()
    await vi.advanceTimersByTimeAsync(9_999)
    expect(engine.runs).toBe(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(engine.runs).toBe(3)
    // t = 40 s, the third failure: the next try after 60 s (the interval at 60 and 90 s waits).
    await vi.advanceTimersByTimeAsync(59_999)
    expect(engine.runs).toBe(3)
    await vi.advanceTimersByTimeAsync(1)
    expect(engine.runs).toBe(4)
    expect(sched.status.state).toBe('idle')
    // Through again: the interval's rhythm (120 s).
    await vi.advanceTimersByTimeAsync(20_000)
    expect(engine.runs).toBe(5)
  })

  it('logowanie potrzebne: stan „auth”, bez kolejnych przebiegów do ponownego zalogowania', async () => {
    engine.fail = [new AuthError()]
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status).toMatchObject({ state: 'auth', message: 'Zaloguj się ponownie do OneDrive – dotknij „Zaloguj ponownie”.' })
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
    engine.fail = [new GraphError(500, 'generalException', 'Something went wrong.')]
    await sched.syncNow()
    expect(sched.status.message).toBe('OneDrive chwilowo nie działa (błąd 500) – spróbuję ponownie.')
    // The second failure in a row: the next try after 30 s.
    await vi.advanceTimersByTimeAsync(30_000)
    expect(sched.status.state).toBe('idle')
    expect(states.some((st) => st.state === 'syncing')).toBe(true)
  })

  it('błąd OneDrive po polsku według kodu (nie angielski tekst Graph); surowy błąd tylko do dziennika (onError)', async () => {
    const logged: unknown[] = []
    sched = new SyncScheduler(engine as unknown as SyncEngine, { onStatus: (st) => states.push(st), onError: (e) => logged.push(e) })
    const raw = new GraphError(507, 'insufficientStorage', 'Insufficient Space Available')
    engine.fail = [raw]
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status).toMatchObject({ state: 'error', message: 'Brak miejsca na OneDrive – zwolnij miejsce, a zmiany pójdą same.' })
    expect(logged).toEqual([raw])
  })

  it('komunikaty błędów OneDrive według statusu i kodu', () => {
    const text = (status: number, code = `http${status}`) => graphErrorText(new GraphError(status, code, 'English text'))
    expect(text(400)).toBe('OneDrive odrzucił żądanie (błąd 400).')
    expect(text(403, 'accessDenied')).toBe('OneDrive odmówił dostępu – sprawdź, czy folder danych jest dalej udostępniony temu kontu.')
    expect(text(404)).toBe('Nie ma tego pliku albo folderu na OneDrive.')
    expect(text(409)).toBe('Na OneDrive jest już plik o tej nazwie.')
    expect(text(413)).toBe('Plik jest za duży, by wysłać go na OneDrive.')
    expect(text(423)).toBe('Plik jest zablokowany na OneDrive (otwarty gdzie indziej) – spróbuję ponownie.')
    expect(text(429)).toBe('OneDrive ogranicza liczbę żądań – spróbuję ponownie za chwilę.')
    expect(text(503)).toBe('OneDrive chwilowo nie działa (błąd 503) – spróbuję ponownie.')
    expect(text(507)).toBe('Brak miejsca na OneDrive – zwolnij miejsce, a zmiany pójdą same.')
    expect(text(403, 'quotaLimitReached')).toBe('Brak miejsca na OneDrive – zwolnij miejsce, a zmiany pójdą same.')
    expect(text(418)).toBe('OneDrive odpowiedział błędem 418.')
  })

  it('pliki pominięte w przebiegu (odrzucone przez OneDrive): stan „idle” z listą i komunikatem po polsku', async () => {
    engine.failed = [{ rel: 'requests/r2.json', message: 'Plik jest zablokowany na OneDrive (otwarty gdzie indziej) – spróbuję ponownie.' }]
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status).toMatchObject({ state: 'idle', failed: engine.failed, message: 'Nie udało się zsynchronizować 1 pliku: requests/r2.json – Plik jest zablokowany na OneDrive (otwarty gdzie indziej) – spróbuję ponownie.' })
    engine.failed = []
    await sched.syncNow()
    expect(sched.status).toMatchObject({ state: 'idle', failed: [], message: null })
  })

  it('P-12: pobieranie nieudane (błąd OneDrive, pamięć telefonu, inny) – zmiany i tak idą; bez sieci, logowania i folderu – nie', async () => {
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    for (const [e, sends] of [
      [new GraphError(500, 'generalException', 'boom'), true],
      [new Error('Stan synchronizacji nie wczytał się'), true],
      [new NetworkError(), false],
      [new AuthError(), false],
      [new RootGoneError(), false]
    ] as const) {
      sched.resume()
      await vi.advanceTimersByTimeAsync(0)
      engine.calls = []
      engine.fail = [e]
      await sched.syncNow()
      expect({ error: e.name, calls: engine.calls }).toEqual({ error: e.name, calls: sends ? ['pull', 'push'] : ['pull'] })
      expect(sched.status.state).not.toBe('idle')
    }
  })

  it('P-13: zejście w tło – najpierw wysłanie, potem pobranie i wysłanie reszty; zamówione w trakcie przebiegu – w następnym', async () => {
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    engine.calls = []
    await sched.syncNow(true, true)
    expect(engine.calls).toEqual(['push', 'pull', 'push'])
    // Asked for during a run: the run after it sends first.
    let open!: () => void
    engine.gate = new Promise<void>((r) => (open = r))
    engine.calls = []
    const running = sched.syncNow()
    const background = sched.syncNow(true, true)
    engine.gate = null
    open()
    await running
    await background
    expect(engine.calls).toEqual(['pull', 'push', 'push', 'pull', 'push'])
  })

  it('TE-5: zejście w tło w trakcie pobierania – pobieranie ustępuje (sygnał cut), wysłanie od razu, bez błędu i przerwy; potem przebieg zamówiony', async () => {
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    engine.calls = []
    const states0 = states.length
    const pull = engine.pull.bind(engine)
    let cuts = 0
    engine.pull = (async (_progress?: unknown, _sink?: unknown, cut?: AbortSignal) => {
      if (cuts++ === 0)
        await new Promise<void>((_, reject) => cut!.addEventListener('abort', () => reject(new PullCutError()), { once: true }))
      return pull()
    }) as typeof engine.pull
    const running = sched.syncNow()
    await vi.advanceTimersByTimeAsync(0)
    // A plain „now” meanwhile cuts nothing.
    void sched.syncNow(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.calls).toEqual([])
    const background = sched.syncNow(true, true)
    await running
    await background
    expect(engine.calls).toEqual(['push', 'push', 'pull', 'push'])
    expect(states.slice(states0).map((s) => s.state)).not.toContain('error')
    expect(sched.status.state).toBe('idle')
    // No pause: the interval's next run as usual (30 s).
    engine.calls = []
    await vi.advanceTimersByTimeAsync(30_000)
    expect(engine.calls).toEqual(['pull', 'push'])
  })

  it('TE-2: stop() przerywa czekanie przebiegu na Retry-After (Sleeper) – kończy się od razu; start() pozwala czekać znowu', async () => {
    const sleeper = new Sleeper()
    const s2 = new SyncScheduler(engine as unknown as SyncEngine, { sleeper })
    let cut: unknown = null
    engine.pull = (async () => {
      engine.calls.push('pull')
      // The engine's request waits 100 s for OneDrive (`Retry-After`) through the sync's sleeper.
      await sleeper.sleep(100_000).catch((e: unknown) => {
        cut = e
        throw new GraphError(429, 'activityLimitReached', 'limit', 100)
      })
      return { changed: [] as string[], copies: [] as string[], failed: [] as FailedFile[], left: [] as Array<{ rel: string; copy: string }> }
    }) as unknown as typeof engine.pull
    void s2.start()
    await vi.advanceTimersByTimeAsync(0)
    let stopped = false
    void s2.stop().then(() => (stopped = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(stopped).toBe(true)
    expect(cut).toBeInstanceOf(SleepCut)
    // Stopped: no wait at all; started again – waits as before.
    await expect(sleeper.sleep(1)).rejects.toBeInstanceOf(SleepCut)
    void s2.start()
    const after = sleeper.sleep(1)
    await vi.advanceTimersByTimeAsync(1)
    await expect(after).resolves.toBeUndefined()
    await s2.stop()
  })

  // adapted from FI tests/mobile/odpornosc-fixes.test.ts @ 8ebcf98 (przegląd R3 pkt 7 – syncWithin)
  for (const own of [false, true])
    it(`syncWithin (wylogowanie, inny folder): przebieg czeka 100 s na Retry-After – koniec po terminie, czekanie przerwane; potem czeka znowu${own ? ' (harmonogram bez podanego Sleepera)' : ''}`, async () => {
      const sleeper = new Sleeper()
      const s2 = new SyncScheduler(engine as unknown as SyncEngine, own ? {} : { sleeper })
      let cut: unknown = null
      let waits = 0
      let slow = false
      engine.pull = (async () => {
        engine.calls.push('pull')
        if (!slow) return { changed: [] as string[], copies: [] as string[], failed: [] as FailedFile[], left: [] as Array<{ rel: string; copy: string }> }
        waits++
        // The engine's request waits 100 s for OneDrive (`Retry-After`) through the sync's sleeper.
        const sleep = own ? (s2 as unknown as { sleeper: Sleeper }).sleeper.sleep : sleeper.sleep
        await sleep(100_000).catch((e: unknown) => {
          cut = e
          throw new GraphError(429, 'activityLimitReached', 'limit', 100)
        })
        return { changed: [] as string[], copies: [] as string[], failed: [] as FailedFile[], left: [] as Array<{ rel: string; copy: string }> }
      }) as unknown as typeof engine.pull
      // The folder open, its sync running (its first run went through).
      void s2.start()
      await vi.advanceTimersByTimeAsync(0)
      slow = true
      let done = false
      void s2.syncWithin(15_000).then(() => (done = true))
      await vi.advanceTimersByTimeAsync(14_999)
      expect(done).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      expect(done).toBe(true)
      expect(cut).toBeInstanceOf(SleepCut)
      // The run ended (refused): the sleeper waits again for the next run.
      if (!own) {
        const after = sleeper.sleep(1)
        await vi.advanceTimersByTimeAsync(1)
        await expect(after).resolves.toBeUndefined()
      }
      expect(waits).toBe(1)
      await s2.stop()
    })

  it('syncWithin: przebieg krótszy niż termin – koniec z przebiegiem', async () => {
    let done = false
    void sched.syncWithin(15_000).then(() => (done = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toBe(true)
    expect(engine.calls).toEqual(['pull', 'push'])
  })

  it('P-13: wysłanie przed pobraniem nieudane – bez drugiej próby w tym przebiegu, stan błędu', async () => {
    engine.push = async () => {
      engine.calls.push('push')
      throw new GraphError(503, 'serviceNotAvailable', 'down')
    }
    await sched.syncNow(true, true)
    expect(engine.calls).toEqual(['push'])
    expect(sched.status).toMatchObject({ state: 'error', message: 'OneDrive chwilowo nie działa (błąd 503) – spróbuję ponownie.' })
  })

  it('rekordy zostawione jako kopie (D885) z pobrania i wysłania – w stanie przebiegu; następny przebieg bez nich ich nie ma', async () => {
    const fromPull = { rel: 'requests/r1.json', copy: 'requests/r1-IPHONE-20261021T101500.json' }
    const fromPush = { rel: 'requests/r2.json', copy: 'requests/r2-IPHONE-20261021T101500.json' }
    const pull = engine.pull.bind(engine)
    engine.pull = async () => ({ ...(await pull()), left: [fromPull] })
    engine.push = async () => (engine.calls.push('push'), { sent: 1, copies: [fromPush.copy], failed: [], left: [fromPush] })
    await sched.syncNow()
    expect(sched.status).toMatchObject({ state: 'idle', left: [fromPull, fromPush] })
    engine.pull = pull
    engine.push = async () => (engine.calls.push('push'), { sent: 0, copies: [], failed: [], left: [] })
    await sched.syncNow()
    expect(sched.status.left).toEqual([])
  })

  it('pobieranie ograniczone przez OneDrive (429, 503 z Retry-After): bez wysłania w tym przebiegu; 503 bez Retry-After – wysłanie idzie', async () => {
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    for (const [e, sends] of [
      [new GraphError(429, 'activityLimitReached', 'slow down', 30), false],
      [new GraphError(503, 'serviceNotAvailable', 'busy', 60), false],
      [new GraphError(503, 'serviceNotAvailable', 'down'), true]
    ] as const) {
      sched.resume()
      await vi.advanceTimersByTimeAsync(0)
      engine.calls = []
      engine.fail = [e]
      await sched.syncNow()
      expect({ status: e.status, calls: engine.calls }).toEqual({ status: e.status, calls: sends ? ['pull', 'push'] : ['pull'] })
    }
  })

  it('stan synchronizacji nie wczytał się (beforeRun): bez wysłania – chyba że opcja mówi inaczej (pamięć telefonu, D834)', async () => {
    let fail: Error | null = new Error('Stan synchronizacji nie wczytał się: zepsuty')
    const lost = Object.assign(new Error('Pamięć telefonu nie zapisuje zmian'), { name: 'StorageError' })
    sched = new SyncScheduler(engine as unknown as SyncEngine, {
      beforeRun: async () => {
        if (fail) throw fail
      },
      sendsUnready: (e) => e === lost
    })
    engine.calls = []
    await sched.syncNow()
    expect(engine.calls).toEqual([])
    expect(sched.status.state).toBe('error')
    fail = lost
    sched.resume()
    await vi.advanceTimersByTimeAsync(0)
    engine.calls = []
    await sched.syncNow()
    expect(engine.calls).toEqual(['push'])
  })

  describe('pamięć telefonu odmawia (D834): wysłanie mimo to', () => {
    const STORAGE = 'Pamięć telefonu nie zapisała zmian (brak miejsca?) – zmiany idą na OneDrive.'
    const storage = () => Object.assign(new Error(STORAGE), { name: 'StorageError' })
    const COPY = 'requests/r1-IPHONE-20261021T101600.json'
    const locked: FailedFile = { rel: 'requests/r2.json', message: 'Plik jest zablokowany na OneDrive (otwarty gdzie indziej) – spróbuję ponownie.', error: new GraphError(423, 'locked', 'locked') }
    let errors: unknown[]

    beforeEach(() => {
      errors = []
      sched = new SyncScheduler(engine as unknown as SyncEngine, { onStatus: (st) => states.push(st), onError: (e) => errors.push(e) })
    })

    it('pobranie nieudane, wysłanie po nim: jego kopie i pominięte pliki w stanie błędu (i w dzienniku)', async () => {
      engine.push = async () => {
        engine.calls.push('push')
        return { sent: 2, copies: [COPY], failed: [locked], left: [] }
      }
      engine.fail = [storage()]
      await sched.syncNow()
      expect(sched.status).toMatchObject({ state: 'error', message: STORAGE, copies: [COPY], failed: [locked] })
      expect(errors).toContain(locked.error)
    })

    it('wysłanie doszło, jego znaki niezapisane (koniec odrzucony): kopie i pominięte pliki w stanie błędu', async () => {
      engine.push = async () => {
        engine.calls.push('push')
        throw new UnkeptPushError(storage(), { sent: 2, copies: [COPY], failed: [locked], left: [] })
      }
      await sched.syncNow()
      expect(sched.status).toMatchObject({ state: 'error', message: STORAGE, failed: [locked] })
      expect(sched.status.copies).toEqual(['requests/r1-IPHONE-20261021T101500.json', COPY])
    })

    it('wysłanie po nieudanym pobraniu bez sieci albo bez logowania: ten stan, nie błąd pobrania', async () => {
      for (const [e, state] of [
        [new NetworkError(), 'offline'],
        [new AuthError(), 'auth']
      ] as const) {
        sched.resume()
        engine.fail = [storage()]
        engine.push = async () => {
          throw e
        }
        await sched.syncNow()
        expect({ error: e.name, state: sched.status.state }).toEqual({ error: e.name, state })
      }
    })
  })
})

describe('przegląd TELN1, runda 2: harmonogram', () => {
  const slow = (rel: string): FailedFile => ({ rel, message: 'Plik nie zdążył się wysłać (wolne połączenie) – spróbuję ponownie.', error: new GraphError(499, UPLOAD_TIMEOUT, `${rel}: x`) })

  it('1: przebieg, w którym tylko duże pliki nie zdążyły się wysłać – przerwa rośnie jak po błędzie (nie co 30 s od nowa)', async () => {
    engine.failed = [slow('attachments/a1/foto.jpg')] as never
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.runs).toBe(1)
    expect(sched.status).toMatchObject({ state: 'idle', failed: [{ rel: 'attachments/a1/foto.jpg' }] })
    // The pause after it (10 s), then 30 s: the interval's 30 s waits for it.
    await vi.advanceTimersByTimeAsync(10_000)
    expect(engine.runs).toBe(2)
    await vi.advanceTimersByTimeAsync(29_999)
    expect(engine.runs).toBe(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(engine.runs).toBe(3)
    // Through: the usual rhythm again.
    engine.failed = []
    await vi.advanceTimersByTimeAsync(60_000)
    expect(engine.runs).toBe(4)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(engine.runs).toBe(5)
  })

  it('2: rekordy zostawione jako kopie (D885) w przebiegu, który padł po nich – w stanie przebiegu', async () => {
    const leftOne = { rel: 'requests/r1.json', copy: 'requests/r1-IPHONE-20261021T101500.json' }
    engine.pull = async (_progress?: unknown, sink?: { copies: string[]; left: Array<{ rel: string; copy: string }> }) => {
      engine.runs++
      sink?.copies.push(leftOne.copy)
      sink?.left.push(leftOne)
      throw new NetworkError()
    }
    await sched.syncNow()
    expect(sched.status).toMatchObject({ state: 'offline', left: [leftOne], copies: [leftOne.copy] })
  })

  it('7: plik odrzucony w wysłaniu przed pobraniem i po nim (zejście w tło) – raz, z ostatnim błędem', async () => {
    const first = { rel: 'requests/r1.json', message: 'pierwszy', error: new GraphError(403, 'accessDenied', 'x') }
    const second = { rel: 'requests/r1.json', message: 'drugi', error: new GraphError(403, 'accessDenied', 'y') }
    let pushes = 0
    engine.push = async () => (engine.calls.push('push'), { sent: 0, copies: [], failed: [++pushes === 1 ? first : second], left: [] })
    await sched.syncNow(true, true)
    expect(sched.status.failed.map((f) => f.message)).toEqual(['drugi'])
  })

  it('11: OneDrive ogranicza żądania (429 z Retry-After 300 s): następny przebieg nie wcześniej niż po 300 s', async () => {
    engine.fail = [new GraphError(429, 'tooManyRequests', 'x', 300)]
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.runs).toBe(1)
    await vi.advanceTimersByTimeAsync(299_999)
    expect(engine.runs).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(engine.runs).toBeGreaterThanOrEqual(2)
  })
})
