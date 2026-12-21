// TE-2: OneDrive limiting the requests (429 with `Retry-After`) – never asked again before the time it named (T4431, T4710).
import { describe, expect, it } from 'vitest'
import { GraphClient } from '../../../src/mobile/sync/graph'
import type { Http, HttpResponse } from '../../../src/mobile/sync/http'

function client(answer: () => HttpResponse) {
  const slept: number[] = []
  let calls = 0
  const http: Http = async () => (calls++, answer())
  const graph = new GraphClient({ http, token: async () => 't', renew: async () => false, base: 'https://graph.test/v1.0', sleep: async (ms) => void slept.push(ms) })
  return { graph, slept, calls: () => calls }
}

describe('TE-2', () => {
  it('TE-2: Retry-After 600 s – no request again before 600 s (never shortened to 120 s and asked again)', async () => {
    const c = client(() => ({ status: 429, headers: { 'retry-after': '600' }, json: { error: { code: 'activityLimitReached' } } }))
    await c.graph.request('GET', '/me/drive/root').catch(() => undefined)
    // Every repeat of the request before 600 s since the 429 is a request OneDrive asked not to get.
    const early = c.slept.filter((ms) => ms < 600_000)
    expect(early).toEqual([])
  })

  it('TE-2: Retry-After as an HTTP date is read (retryAfterOf can) – not the backoff of 1/2/4/8 s', async () => {
    const at = new Date(Date.now() + 90_000).toUTCString()
    const c = client(() => ({ status: 429, headers: { 'retry-after': at }, json: { error: { code: 'activityLimitReached' } } }))
    await c.graph.request('GET', '/me/drive/root').catch(() => undefined)
    expect(c.slept.every((ms) => ms >= 80_000)).toBe(true)
  })
})
