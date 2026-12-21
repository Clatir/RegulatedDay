// TE-2 (review 1.69.2; dryf #2, #5, #10 – adapted from FI tests/mobile/g5-sync-fixes.test.ts @ 8ebcf98, T574, T687): OneDrive limiting
// the requests (429 / 503 with `Retry-After`) – never asked again before the time it named (T4431, T4710): longer than
// `RETRY_WAIT_MAX_S` goes to the caller at once (its `GraphError.retryAfter` – the scheduler's pause), `Retry-After` as an HTTP date is
// read, a sync's waits (`Sleeper`) end at `halt()`, a screen's client waits `SCREEN_WAIT_MAX_S` in all.
import { describe, expect, it } from 'vitest'
import { GraphClient, GraphError, RETRY_WAIT_MAX_S, SCREEN_WAIT_MAX_S, SleepCut, Sleeper } from '../../src/mobile/sync/graph'
import type { Http, HttpResponse } from '../../src/mobile/sync/http'

function client(answer: (call: number) => HttpResponse, o: { sleep?: (ms: number) => Promise<void>; maxWaitS?: number } = {}) {
  const slept: number[] = []
  let calls = 0
  const http: Http = async () => answer(calls++)
  const graph = new GraphClient({ http, token: async () => 't', renew: async () => false, base: 'https://graph.test/v1.0', sleep: o.sleep ?? (async (ms) => void slept.push(ms)), maxWaitS: o.maxWaitS })
  return { graph, slept, calls: () => calls }
}

const limited = (after: string, status = 429): HttpResponse => ({ status, headers: { 'retry-after': after, 'content-type': 'application/json' }, json: { error: { code: 'activityLimitReached' } } })
const ok: HttpResponse = { status: 200, headers: { 'content-type': 'application/json' }, json: { id: 'root' } }

describe('TE-2: Retry-After nigdy nie skracany', () => {
  it('Retry-After 600 s – bez ponownego żądania przed 600 s (nie 4 × 120 s): odpowiedź od razu do wywołującego z retryAfter', async () => {
    const c = client(() => limited('600'))
    const e = await c.graph.itemByPath('').catch((x: unknown) => x)
    expect(c.slept).toEqual([])
    expect(c.calls()).toBe(1)
    expect(e).toBeInstanceOf(GraphError)
    expect(e).toMatchObject({ status: 429, retryAfter: 600 })
  })

  it('503 z Retry-After ponad limit – tak samo; inny 5xx – czeka najwyżej RETRY_WAIT_MAX_S i ponawia', async () => {
    const c = client(() => limited(String(RETRY_WAIT_MAX_S + 1), 503))
    expect((await c.graph.request('GET', '/me/drive/root')).status).toBe(503)
    expect(c.slept).toEqual([])
    const d = client((n) => (n < 1 ? limited('600', 502) : ok))
    expect((await d.graph.request('GET', '/me/drive/root')).status).toBe(200)
    expect(d.slept).toEqual([RETRY_WAIT_MAX_S * 1000])
  })

  it('Retry-After jako data HTTP jest czytany – nie przerwy 1/2/4/8 s', async () => {
    const at = new Date(Date.now() + 90_000).toUTCString()
    const c = client(() => limited(at))
    await c.graph.request('GET', '/me/drive/root')
    expect(c.slept.length).toBeGreaterThan(0)
    expect(c.slept.every((ms) => ms >= 80_000)).toBe(true)
  })

  it('w limicie – czeka tyle, ile OneDrive prosi, i ponawia', async () => {
    const c = client((n) => (n < 2 ? limited('60') : ok))
    const res = await c.graph.request('GET', '/me/drive/root')
    expect(res.status).toBe(200)
    expect(c.slept).toEqual([60_000, 60_000])
  })

  it('błąd serwera bez Retry-After – przerwy 1/2/4/8 s jak dotąd', async () => {
    const c = client(() => ({ status: 500, headers: {} }))
    expect((await c.graph.request('GET', '/me/drive/root')).status).toBe(500)
    expect(c.slept).toEqual([1000, 2000, 4000, 8000])
  })

  it('klient ekranów (maxWaitS = SCREEN_WAIT_MAX_S) – łącznie najwyżej 30 s, potem odpowiedź taka, jaka przyszła; withSleep – bez limitu sumy', async () => {
    const screen = client(() => limited('20'), { maxWaitS: SCREEN_WAIT_MAX_S })
    expect((await screen.graph.request('GET', '/me/drive/root')).status).toBe(429)
    expect(screen.slept).toEqual([20_000])
    const slept: number[] = []
    const sync = screen.graph.withSleep(async (ms) => void slept.push(ms))
    await sync.request('GET', '/me/drive/root')
    expect(slept).toEqual([20_000, 20_000, 20_000, 20_000])
  })
})

describe('TE-2: Sleeper – zatrzymana synchronizacja nie czeka na Retry-After', () => {
  it('halt() kończy trwające czekanie – żądanie oddaje ostatnią odpowiedź od razu; w zatrzymaniu nowe nie czekają, resume() – znowu tak', async () => {
    const sleeper = new Sleeper()
    const c = client(() => limited('100'), { sleep: sleeper.sleep })
    const pending = c.graph.request('GET', '/me/drive/root')
    await expect.poll(() => c.calls()).toBe(1)
    sleeper.halt()
    expect((await pending).status).toBe(429)
    expect(c.calls()).toBe(1)
    expect((await c.graph.request('GET', '/me/drive/root')).status).toBe(429)
    expect(c.calls()).toBe(2)
    await expect(sleeper.sleep(1)).rejects.toBeInstanceOf(SleepCut)
    sleeper.resume()
    await expect(sleeper.sleep(1)).resolves.toBeUndefined()
  })
})
