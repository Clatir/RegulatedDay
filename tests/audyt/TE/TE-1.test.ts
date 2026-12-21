// TE-1: the token's requests on the phone (`capacitorHttp`) must give up for no answer as `fetchHttp` does (P-14, T4417, T4720)
// – Capacitor 8.5.2's own limit with no `connectTimeout` / `readTimeout` is 600 s (HttpRequestHandler.swift:204).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { REPLY_MS, TimeoutError, capacitorHttp } from '../../../src/mobile/sync/http'

afterEach(() => vi.useRealTimers())

describe('TE-1', () => {
  it('TE-1: capacitorHttp gives Capacitor a limit (connectTimeout / readTimeout)', async () => {
    let seen: Record<string, unknown> = {}
    const http = capacitorHttp(async (opts) => {
      seen = opts
      return { status: 200, headers: { 'content-type': 'application/json' }, data: '{"access_token":"a"}' }
    })
    await http({ method: 'POST', url: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token', body: 'grant_type=refresh_token' })
    expect(typeof seen.connectTimeout === 'number' || typeof seen.readTimeout === 'number').toBe(true)
  })

  it('TE-1: no answer to the token request – TimeoutError after REPLY_MS, not a wait without end', async () => {
    vi.useFakeTimers()
    const http = capacitorHttp(() => new Promise(() => undefined))
    let outcome: unknown = 'pending'
    void http({ method: 'POST', url: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token', body: 'grant_type=refresh_token' }).then(
      () => (outcome = 'answered'),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(REPLY_MS + 5_000)
    expect(outcome).toBeInstanceOf(TimeoutError)
  })
})
