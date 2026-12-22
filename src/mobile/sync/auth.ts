// adapted from FI src/mobile/sync/auth.ts @ adfd8dd
/**
 * Signing in to OneDrive (T4000, D807): the Microsoft identity platform's authorization code with PKCE for a public client –
 * no secret, the app registered by the user (Entra, „Tylko osobiste konta Microsoft”, redirect `regulatedday://auth` –
 * `config.ts`). The refresh token stays on the phone (the app's own storage); the access token only in memory. Microsoft's
 * passing trouble (429, 5xx) and no network never sign out – only a refused refresh token does.
 */
import { REDIRECT_URI, SCOPES, SIGN_IN_AGAIN_TEXT } from './config'
import type { Http } from './http'

export const AUTHORITY = 'https://login.microsoftonline.com/consumers/oauth2/v2.0'
export { REDIRECT_URI, SCOPES }

export interface SavedAuth {
  clientId: string
  refreshToken: string
  /** The account's name for the screen. */
  account: string | null
  /** The account's id (Graph `me.id`): signing in again must be the same account – the folder is its. */
  accountId?: string | null
}

export interface AuthStore {
  get(): Promise<SavedAuth | null>
  set(auth: SavedAuth | null): Promise<void>
}

export interface Tokens {
  accessToken: string
  refreshToken: string
  /** ms since the epoch. */
  expiresAt: number
}

/** The sign-in was refused or the account must sign in again. */
export class SignInError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SignInError'
  }
}

function base64Url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function randomString(bytes = 32): string {
  const b = new Uint8Array(bytes)
  globalThis.crypto.getRandomValues(b)
  return base64Url(b)
}

/** The PKCE pair: the verifier kept here, its SHA-256 sent with the sign-in. */
export async function pkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomString(48)
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  return { verifier, challenge: base64Url(digest) }
}

export function authorizeUrl(clientId: string, challenge: string, state: string, authority = AUTHORITY): string {
  const q = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    response_mode: 'query',
    scope: SCOPES,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account'
  })
  return `${authority}/authorize?${q.toString()}`
}

/** The code (or the refusal) from the redirect `regulatedday://auth?code=…&state=…`. */
export function codeFromRedirect(url: string, state: string): string {
  const q = new URL(url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, 'https://redirect/')).searchParams
  if (q.get('error')) throw new SignInError(q.get('error_description') ?? `Logowanie przerwane (${q.get('error')}).`)
  if (q.get('state') !== state) throw new SignInError('Odpowiedź logowania nie pasuje do tej próby – spróbuj jeszcze raz.')
  const code = q.get('code')
  if (!code) throw new SignInError('Logowanie nie zwróciło kodu – spróbuj jeszcze raz.')
  return code
}

async function tokenRequest(http: Http, tokenUrl: string, form: Record<string, string>, now: number): Promise<Tokens> {
  const res = await http({
    method: 'POST',
    url: tokenUrl,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString()
  })
  const body = (res.json ?? {}) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string }
  // Microsoft's passing trouble (busy, down): tried again later – the account stays signed in.
  if (res.status === 429 || res.status >= 500) throw new Error(`Logowanie Microsoft chwilowo nie odpowiada (błąd ${res.status}) – spróbuj ponownie za chwilę.`)
  if (res.status !== 200 || !body.access_token) {
    const why = body.error_description?.split(/\r?\n/)[0] ?? body.error ?? `błąd ${res.status}`
    throw new SignInError(`Microsoft odmówił: ${why}`)
  }
  return { accessToken: body.access_token, refreshToken: body.refresh_token ?? form.refresh_token ?? '', expiresAt: now + (body.expires_in ?? 3600) * 1000 }
}

export function exchangeCode(http: Http, tokenUrl: string, clientId: string, code: string, verifier: string, now = Date.now()): Promise<Tokens> {
  return tokenRequest(http, tokenUrl, { client_id: clientId, grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI, code_verifier: verifier, scope: SCOPES }, now)
}

export function refreshTokens(http: Http, tokenUrl: string, clientId: string, refreshToken: string, now = Date.now()): Promise<Tokens> {
  return tokenRequest(http, tokenUrl, { client_id: clientId, grant_type: 'refresh_token', refresh_token: refreshToken, scope: SCOPES }, now)
}

/** Renew this long before the access token expires. */
const MARGIN_MS = 5 * 60_000

/**
 * The access token for Graph: kept while valid, renewed with the refresh token (the new refresh token kept). Signing out
 * (`forget`) and signing in (`adopt`) start a new generation: a renewal still on its way from before never brings its
 * tokens or the account back.
 */
export class TokenSource {
  private tokens: Tokens | null = null
  private renewing: Promise<boolean> | null = null
  private generation = 0
  // adapted from FI src/mobile/sync/auth.ts @ 8ebcf98 (TokenSource.writing – forget/adopt wait for it)
  /**
   * The store's write of a renewed refresh token under way: `forget` and `adopt` wait for it, so the sign-out's removal (or the new
   * sign-in) is the store's last write – a renewal's keychain write never lands after it.
   */
  private writing: Promise<void> | null = null

  constructor(
    private readonly http: Http,
    private readonly tokenUrl: string,
    private readonly store: AuthStore,
    private readonly now: () => number = Date.now
  ) {}

  /** Signed in now (a code exchanged): kept – after a renewal's write of the store under way (that one never overwrites it). */
  async adopt(clientId: string, tokens: Tokens, account: string | null, accountId: string | null = null): Promise<void> {
    await this.newGenerationAfterWrite()
    this.tokens = tokens
    await this.store.set({ clientId, refreshToken: tokens.refreshToken, account, accountId })
  }

  async token(): Promise<string> {
    const held = this.tokens
    if (held && held.expiresAt - MARGIN_MS > this.now()) return held.accessToken
    // Read after the renewal (signed out meanwhile – none): never a token that is not there.
    const fresh = (await this.renew()) ? this.tokens : null
    if (!fresh) throw new SignInError(SIGN_IN_AGAIN_TEXT)
    return fresh.accessToken
  }

  /**
   * A new access token; false = the refresh token no longer works (sign in again). Signed out or in while it was renewed
   * (a new generation): its outcome is not the account's now – the answer is whether the account now has a token (signed
   * in again – true, the caller goes on with it; signed out – false). Network and server errors are thrown.
   */
  renew(): Promise<boolean> {
    if (this.renewing) return this.renewing
    const generation = this.generation
    const replaced = () => generation !== this.generation
    const current = () => this.tokens != null
    this.renewing = (async () => {
      try {
        const saved = await this.store.get()
        if (replaced()) return current()
        if (!saved) return false
        let tokens: Tokens
        try {
          tokens = await refreshTokens(this.http, this.tokenUrl, saved.clientId, saved.refreshToken, this.now())
        } catch (e) {
          if (replaced()) return current()
          if (e instanceof SignInError) return false
          throw e
        }
        if (replaced()) return current()
        this.tokens = tokens
        if (tokens.refreshToken !== saved.refreshToken) {
          const write = this.store.set({ ...saved, refreshToken: tokens.refreshToken })
          this.writing = write
          try {
            await write
          } finally {
            if (this.writing === write) this.writing = null
          }
          // Signed out (or in) while it was kept: the generation now decides.
          if (replaced()) return current()
        }
        return true
      } finally {
        // One renewal at a time within a generation; a new one already let go of this one.
        if (generation === this.generation) this.renewing = null
      }
    })()
    return this.renewing
  }

  /**
   * Signed out: the token gone, a renewal on its way ignored; done once a renewal's write of the store under way has ended – the
   * sign-in's removal after this is the store's last write.
   */
  async forget(): Promise<void> {
    this.tokens = null
    await this.newGenerationAfterWrite()
    // A renewal begun while the write was waited for may have kept its token: of the earlier generation, gone too.
    this.tokens = null
  }

  private newGeneration(): void {
    this.generation++
    this.renewing = null
  }

  /**
   * A new generation once no renewal's write of the store is under way: a renewal begun while one was waited for is of the
   * earlier generation too (its outcome changes nothing, it writes nothing).
   */
  private async newGenerationAfterWrite(): Promise<void> {
    this.newGeneration()
    while (this.writing) {
      await this.writing.catch(() => undefined)
      this.newGeneration()
    }
  }
}
