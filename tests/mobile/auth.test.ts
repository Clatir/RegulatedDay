// adapted from FI tests/mobile/auth.test.ts @ adfd8dd
// Signing in to OneDrive (T4000, D807): PKCE, the sign-in page's address, the redirect's code, the token kept and renewed –
// a refused refresh token asks to sign in again, Microsoft's passing trouble and no network do not; the app's registration
// (`VITE_RD_CLIENT_ID` of the build, a placeholder until the user registers the app).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { REDIRECT_URI, SCOPES, SignInError, TokenSource, authorizeUrl, codeFromRedirect, exchangeCode, pkce, type AuthStore, type SavedAuth } from '../../src/mobile/sync/auth'
import { NetworkError, type Http, type HttpRequest, type HttpResponse } from '../../src/mobile/sync/http'
import { APP_BUNDLE_ID, AZURE_CLIENT_ID_PLACEHOLDER, RD_AZURE_CLIENT_ID, clientIdFrom, clientIdReady } from '../../src/mobile/sync/config'

const TOKEN_URL = 'https://login.example/token'

function memoryStore(initial: SavedAuth | null): AuthStore & { saved: SavedAuth | null } {
  const store = {
    saved: initial,
    get: async () => store.saved,
    set: async (a: SavedAuth | null) => {
      store.saved = a
    }
  }
  return store
}

/** The token endpoint answering from a list (and counting the calls). */
function endpoint(answers: Array<HttpResponse | Error>): Http & { calls: HttpRequest[] } {
  const calls: HttpRequest[] = []
  const http = (async (req: HttpRequest) => {
    calls.push(req)
    const a = answers.shift()
    if (!a) throw new Error('no answer')
    if (a instanceof Error) throw a
    return a
  }) as Http & { calls: HttpRequest[] }
  http.calls = calls
  return http
}

const ok = (access: string, refresh?: string): HttpResponse => ({ status: 200, headers: {}, json: { access_token: access, refresh_token: refresh, expires_in: 3600 } })

describe('logowanie do OneDrive', () => {
  it('PKCE: wyzwanie = SHA-256 weryfikatora (base64url bez dopełnienia)', async () => {
    const { verifier, challenge } = await pkce()
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{64}$/)
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
    expect(challenge).toBe(Buffer.from(digest).toString('base64url'))
  })

  it('strona logowania: konto osobiste, kod z PKCE, przekierowanie do aplikacji, zakresy', () => {
    const url = new URL(authorizeUrl('client-1', 'chal', 'state-1'))
    expect(url.origin + url.pathname).toBe('https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'client-1',
      response_type: 'code',
      redirect_uri: REDIRECT_URI,
      scope: SCOPES,
      state: 'state-1',
      code_challenge: 'chal',
      code_challenge_method: 'S256'
    })
  })

  it('aplikacja RD: przekierowanie regulatedday://auth, zakresy jak FI', () => {
    expect(REDIRECT_URI).toBe('regulatedday://auth')
    expect(SCOPES).toBe('Files.ReadWrite offline_access User.Read')
    expect(APP_BUNDLE_ID).toBe('app.regulatedday.ios')
  })

  it('kod z przekierowania; inna próba, odmowa i brak kodu – czytelny błąd', () => {
    expect(codeFromRedirect(`${REDIRECT_URI}?code=abc&state=s1`, 's1')).toBe('abc')
    expect(() => codeFromRedirect(`${REDIRECT_URI}?code=abc&state=other`, 's1')).toThrow(/nie pasuje do tej próby/)
    expect(() => codeFromRedirect(`${REDIRECT_URI}?error=access_denied&error_description=Anulowano&state=s1`, 's1')).toThrow('Anulowano')
    expect(() => codeFromRedirect(`${REDIRECT_URI}?state=s1`, 's1')).toThrow(SignInError)
  })

  it('wymiana kodu: formularz z weryfikatorem; odmowa Microsoft – SignInError z pierwszą linią opisu', async () => {
    const http = endpoint([ok('a1', 'r1'), { status: 400, headers: {}, json: { error: 'invalid_grant', error_description: 'AADSTS54005: code already redeemed.\r\nTrace ID: x' } }])
    const t = await exchangeCode(http, TOKEN_URL, 'client-1', 'code-1', 'ver-1', 1000)
    expect(t).toEqual({ accessToken: 'a1', refreshToken: 'r1', expiresAt: 1000 + 3600_000 })
    const form = new URLSearchParams(http.calls[0]?.body as string)
    expect(Object.fromEntries(form)).toMatchObject({ grant_type: 'authorization_code', code: 'code-1', code_verifier: 'ver-1', redirect_uri: REDIRECT_URI })
    await expect(exchangeCode(http, TOKEN_URL, 'client-1', 'code-1', 'ver-1')).rejects.toThrow('Microsoft odmówił: AADSTS54005: code already redeemed.')
  })

  it('token trzymany do 5 minut przed końcem, potem odnowiony; nowy token odświeżania zapisany', async () => {
    let now = 0
    const store = memoryStore({ clientId: 'client-1', refreshToken: 'r0', account: 'Ty' })
    const http = endpoint([ok('a1', 'r1'), ok('a2', 'r2')])
    const src = new TokenSource(http, TOKEN_URL, store, () => now)
    expect(await src.token()).toBe('a1')
    expect(store.saved?.refreshToken).toBe('r1')
    now = 3600_000 - 6 * 60_000
    expect(await src.token()).toBe('a1')
    expect(http.calls).toHaveLength(1)
    now = 3600_000 - 4 * 60_000
    expect(await src.token()).toBe('a2')
    expect(store.saved).toEqual({ clientId: 'client-1', refreshToken: 'r2', account: 'Ty' })
  })

  it('odnawianie raz naraz; token odświeżania odrzucony – false (zaloguj ponownie)', async () => {
    const store = memoryStore({ clientId: 'client-1', refreshToken: 'r0', account: null })
    const refused: HttpResponse = { status: 400, headers: {}, json: { error: 'invalid_grant' } }
    const http = endpoint([ok('a1'), refused, refused])
    const src = new TokenSource(http, TOKEN_URL, store)
    const [a, b] = await Promise.all([src.renew(), src.renew()])
    expect([a, b]).toEqual([true, true])
    expect(http.calls).toHaveLength(1)
    // The old refresh token kept when Microsoft gives none.
    expect(store.saved?.refreshToken).toBe('r0')
    expect(await src.renew()).toBe(false)
    await src.forget()
    await expect(src.token()).rejects.toThrow(SignInError)
  })

  it('chwilowa awaria Microsoft i brak sieci nie wylogowują – błąd do ponowienia', async () => {
    const store = memoryStore({ clientId: 'client-1', refreshToken: 'r0', account: null })
    const http = endpoint([{ status: 503, headers: {}, json: undefined }, { status: 429, headers: {}, json: { error: 'too_many' } }, new NetworkError('offline'), ok('a1')])
    const src = new TokenSource(http, TOKEN_URL, store)
    await expect(src.renew()).rejects.toThrow(/chwilowo nie odpowiada/)
    await expect(src.renew()).rejects.toThrow(/błąd 429/)
    await expect(src.renew()).rejects.toThrow(NetworkError)
    expect(await src.renew()).toBe(true)
    expect(store.saved?.refreshToken).toBe('r0')
  })

  it('wylogowanie w trakcie odnawiania: wynik starego odnawiania odrzucony – konto nie wraca, token nie zostaje', async () => {
    const store = memoryStore({ clientId: 'client-1', refreshToken: 'r0', account: 'Ty' })
    const answers: Array<(r: HttpResponse) => void> = []
    let asked!: () => void
    const called = new Promise<void>((r) => (asked = r))
    const http: Http = () =>
      new Promise<HttpResponse>((r) => {
        answers.push(r)
        asked()
      })
    const src = new TokenSource(http, TOKEN_URL, store)
    const renewing = src.renew()
    await called
    await src.forget()
    await store.set(null)
    answers[0]!(ok('a1', 'r1'))
    expect(await renewing).toBe(false)
    expect(store.saved).toBeNull()
    await expect(src.token()).rejects.toThrow(SignInError)
  })

  it('nowe logowanie w trakcie starego odnawiania: zostaje nowe konto, odnowienie po nim nie czeka na stare', async () => {
    const store = memoryStore({ clientId: 'client-1', refreshToken: 'r0', account: 'Stare' })
    const answers: Array<(r: HttpResponse) => void> = []
    let asked!: () => void
    let called = new Promise<void>((r) => (asked = r))
    const http: Http = () =>
      new Promise<HttpResponse>((r) => {
        answers.push(r)
        asked()
      })
    const src = new TokenSource(http, TOKEN_URL, store)
    const stale = src.renew()
    await called
    await src.forget()
    await src.adopt('client-1', { accessToken: 'n1', refreshToken: 'nr1', expiresAt: Date.now() + 3600_000 }, 'Nowe')
    called = new Promise<void>((r) => (asked = r))
    const fresh = src.renew()
    expect(fresh).not.toBe(stale)
    await called
    answers[0]!(ok('a-stare', 'r-stare'))
    // The old renewal's tokens dropped; its answer is the new sign-in's (it has a token – the caller goes on with it).
    expect(await stale).toBe(true)
    expect(await src.token()).toBe('n1')
    expect(store.saved).toEqual({ clientId: 'client-1', refreshToken: 'nr1', account: 'Nowe', accountId: null })
    answers[1]!(ok('n2', 'nr2'))
    expect(await fresh).toBe(true)
    expect(await src.token()).toBe('n2')
    expect(store.saved?.refreshToken).toBe('nr2')
  })

  it('odnowienie sprzed zalogowania kończy się po nowym logowaniu: token bieżącego konta, nie „zaloguj ponownie” (przegląd TEL2, runda 2)', async () => {
    const store = memoryStore({ clientId: 'client-1', refreshToken: 'r0', account: 'Stare' })
    const answers: Array<(r: HttpResponse) => void> = []
    let asked!: () => void
    const called = new Promise<void>((r) => (asked = r))
    const http: Http = () =>
      new Promise<HttpResponse>((r) => {
        answers.push(r)
        asked()
      })
    const src = new TokenSource(http, TOKEN_URL, store)
    const waiting = src.token()
    await called
    await src.adopt('client-1', { accessToken: 'n1', refreshToken: 'nr1', expiresAt: Date.now() + 3600_000 }, 'Nowe')
    answers[0]!(ok('a-stare', 'r-stare'))
    expect(await waiting).toBe('n1')
    expect(store.saved?.refreshToken).toBe('nr1')
  })

  it('wylogowanie w trakcie zapisu nowego tokenu odświeżania: „zaloguj ponownie”, nie błąd odczytu pustego tokenu (przegląd TEL2, runda 2)', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    let setCalled!: () => void
    const setting = new Promise<void>((r) => (setCalled = r))
    const store: AuthStore & { saved: SavedAuth | null } = {
      saved: { clientId: 'client-1', refreshToken: 'r0', account: 'Ty' },
      get: async () => store.saved,
      set: async (a) => {
        setCalled()
        await gate
        store.saved = a
      }
    }
    const src = new TokenSource(endpoint([ok('a1', 'r1')]), TOKEN_URL, store)
    const waiting = src.token()
    await setting
    // The sign-out waits for the write under way (dryf FI #7): done once it is let go.
    const forgetting = src.forget()
    release()
    await forgetting
    await expect(waiting).rejects.toThrow(SignInError)
  })

  it('bez zapisanego konta – false bez pytania Microsoft', async () => {
    const http = endpoint([])
    expect(await new TokenSource(http, TOKEN_URL, memoryStore(null)).renew()).toBe(false)
    expect(http.calls).toHaveLength(0)
  })
})

// adapted from FI tests/mobile/auth.test.ts @ 8ebcf98 (przegląd R1 1.24.0 pkt 2; przegląd całości telefonu 1.24.0)
describe('zapis odnowionego tokenu odświeżania a wylogowanie i nowe logowanie (dryf FI #7, #17)', () => {
  /** The store whose writes of a sign-in wait to be let go (in order); a removal (`null`) goes at once. */
  function heldStore(initial: SavedAuth): AuthStore & { saved: SavedAuth | null; held: Array<() => void> } {
    const store = {
      saved: initial as SavedAuth | null,
      held: [] as Array<() => void>,
      get: async () => store.saved,
      set: async (a: SavedAuth | null) => {
        if (a) await new Promise<void>((resolve) => store.held.push(resolve))
        store.saved = a
      }
    }
    return store
  }

  it('zapis nowego tokenu odświeżania już w toku: wylogowanie czeka na niego – usunięcie logowania przychodzi po nim', async () => {
    const store = heldStore({ clientId: 'client-1', refreshToken: 'r0', account: 'Ty' })
    const src = new TokenSource(endpoint([ok('a1', 'r1')]), TOKEN_URL, store)
    const renewing = src.renew()
    await vi.waitFor(() => expect(store.held).toHaveLength(1))
    let forgotten = false
    const signingOut = (async () => {
      await src.forget()
      forgotten = true
      await store.set(null)
    })()
    await new Promise((r) => setTimeout(r, 20))
    expect(forgotten).toBe(false)
    store.held[0]!()
    await signingOut
    expect(await renewing).toBe(false)
    expect(store.saved).toBeNull()
    await expect(src.token()).rejects.toThrow(SignInError)
  })

  it('odnowienie rozpoczęte w trakcie czekania wylogowania też jest sprzed wylogowania – jego zapis nie przychodzi po usunięciu logowania', async () => {
    const store = heldStore({ clientId: 'client-1', refreshToken: 'r0', account: 'Ty' })
    const src = new TokenSource(endpoint([ok('a1', 'r1'), ok('a2', 'r2')]), TOKEN_URL, store)
    const first = src.renew()
    await vi.waitFor(() => expect(store.held).toHaveLength(1))
    const signingOut = (async () => {
      await src.forget()
      await store.set(null)
    })()
    // The sync asks for a token while the sign-out waits: a renewal of its own, its write held too.
    const second = src.token()
    await vi.waitFor(() => expect(store.held).toHaveLength(2))
    store.held[0]!()
    await new Promise((r) => setTimeout(r, 20))
    expect(store.saved?.refreshToken).toBe('r1')
    store.held[1]!()
    await signingOut
    await first
    await second.catch(() => undefined)
    expect(store.saved).toBeNull()
    await expect(src.token()).rejects.toThrow(SignInError)
  })

  it('nowe logowanie w trakcie zapisu odnowionego tokenu: zapisuje się po nim – w magazynie i w pamięci nowe konto', async () => {
    const store = heldStore({ clientId: 'client-1', refreshToken: 'r0', account: 'Stare' })
    const src = new TokenSource(endpoint([ok('a-stare', 'r-stare')]), TOKEN_URL, store)
    const renewing = src.renew()
    await vi.waitFor(() => expect(store.held).toHaveLength(1))
    const adopting = src.adopt('client-1', { accessToken: 'n1', refreshToken: 'nr1', expiresAt: Date.now() + 3600_000 }, 'Nowe', 'user-1')
    await new Promise((r) => setTimeout(r, 20))
    // The new sign-in's write waits for the renewal's: only one write held.
    expect(store.held).toHaveLength(1)
    store.held[0]!()
    await vi.waitFor(() => expect(store.held).toHaveLength(2))
    store.held[1]!()
    await adopting
    expect(await renewing).toBe(true)
    expect(store.saved).toEqual({ clientId: 'client-1', refreshToken: 'nr1', account: 'Nowe', accountId: 'user-1' })
    expect(await src.token()).toBe('n1')
  })
})

describe('rejestracja aplikacji w Azure (D807)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('identyfikator z buildu to VITE_RD_CLIENT_ID (zmienna repozytorium RD_CLIENT_ID w CI): GUID – aplikacja się loguje, inaczej zastępczy', async () => {
    const guid = '3f2a9c1e-1b2c-4d5e-8f90-a1b2c3d4e5f6'
    vi.stubEnv('VITE_RD_CLIENT_ID', ` ${guid} `)
    vi.resetModules()
    let cfg = await import('../../src/mobile/sync/config')
    expect(cfg.RD_AZURE_CLIENT_ID).toBe(guid)
    expect(cfg.clientIdReady()).toBe(true)
    vi.stubEnv('VITE_RD_CLIENT_ID', 'wpisz-tutaj')
    vi.resetModules()
    cfg = await import('../../src/mobile/sync/config')
    expect(cfg.RD_AZURE_CLIENT_ID).toBe(AZURE_CLIENT_ID_PLACEHOLDER)
    expect(cfg.clientIdReady()).toBe(false)
  })

  it('bez identyfikatora z buildu – zastępczy, z którym aplikacja się nie loguje', () => {
    expect(RD_AZURE_CLIENT_ID).toBe(AZURE_CLIENT_ID_PLACEHOLDER)
    expect(clientIdReady()).toBe(false)
  })

  it('identyfikator z buildu: tylko GUID (bez spacji); cokolwiek innego – zastępczy', () => {
    expect(clientIdFrom(' 3f2a9c1e-1b2c-4d5e-8f90-a1b2c3d4e5f6 ')).toBe('3f2a9c1e-1b2c-4d5e-8f90-a1b2c3d4e5f6')
    expect(clientIdReady('3f2a9c1e-1b2c-4d5e-8f90-a1b2c3d4e5f6')).toBe(true)
    expect(clientIdFrom('')).toBe(AZURE_CLIENT_ID_PLACEHOLDER)
    expect(clientIdFrom('wpisz-tutaj')).toBe(AZURE_CLIENT_ID_PLACEHOLDER)
    expect(clientIdFrom(undefined)).toBe(AZURE_CLIENT_ID_PLACEHOLDER)
  })
})

describe('komunikaty telefonu wskazują miejsce naprawy (D876, przegląd TELN3)', () => {
  it('wygasłe logowanie: baner „Zaloguj ponownie” u góry ekranu (D867, T4775), nie „Więcej → Telefon i synchronizacja”; folder usunięty z OneDrive: „Więcej → Telefon i synchronizacja”, nigdy „Ustawienia telefonu”', async () => {
    const { AuthError } = await import('../../src/mobile/sync/graph')
    const { RootGoneError } = await import('../../src/mobile/sync/engine')
    const src = new TokenSource(endpoint([{ status: 400, headers: {}, json: { error: 'invalid_grant' } }]), TOKEN_URL, memoryStore({ clientId: 'client-1', refreshToken: 'r0', account: null }))
    await expect(src.token()).rejects.toThrow('Zaloguj się ponownie do OneDrive – dotknij „Zaloguj ponownie”.')
    expect(new AuthError().message).toBe('Zaloguj się ponownie do OneDrive – dotknij „Zaloguj ponownie”.')
    expect(new RootGoneError().message).toBe('Folderu danych nie ma już na OneDrive (usunięty albo przeniesiony do Kosza). Wybierz folder ponownie w Więcej → Telefon i synchronizacja.')
  })
})
