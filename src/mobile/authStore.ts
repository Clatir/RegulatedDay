/**
 * Where the sign-in is kept (P-37): its refresh token reaches the whole OneDrive for up to 90 days – on the iPhone in the
 * keychain (`Platform.secret`, this device only), never in Capacitor's Preferences (UserDefaults: a plist that goes into
 * iCloud and iTunes backups). Whose it is (the account's name and id) – in the phone's values: they come back with a
 * restored backup together with the folder, the keychain's item does not, and the account check of a kept folder (T4183)
 * needs them (T4458). Without a keychain (the browser, the tests) – the phone's values as before.
 */
import type { KeyValue } from './host/host'
import type { AuthStore, SavedAuth } from './sync/auth'

/**
 * The sign-in's token (`clientId`, `refreshToken`): in the keychain; in the phone's values only before P-37, or when the
 * keychain refused the newest write (then the values' copy is the one read – T4459).
 */
export const AUTH_KEY = 'rd.phone.auth'
/**
 * This install's mark in the phone's values (P-37): those go with the app, the keychain stays after it is removed – a sign-in
 * there without the mark is a removed install's, forgotten at the start.
 */
export const SECRET_MARK_KEY = 'rd.phone.secret'
/** Whose the sign-in is (`KeptAccount`) – in the phone's values (T4458). */
export const ACCOUNT_KEY = 'rd.phone.account'
/**
 * Signed out while the keychain refused to remove the token (T4660): a token there is no sign-in – never read, removed at the
 * next start; the next sign-in takes the mark away.
 */
export const SIGNED_OUT_KEY = 'rd.phone.signedOut'

/** Whose the sign-in kept is: the account's name for the screen and its id (Graph `me.id`). */
export interface KeptAccount {
  account: string | null
  accountId: string | null
}

/** The sign-in's store of the phone: also whose the sign-in kept is when its token is gone (a backup restored – no keychain). */
export interface PhoneAuthStore extends AuthStore {
  account(): Promise<KeptAccount | null>
}

function parsed(raw: string | null): SavedAuth | null {
  try {
    const a = raw ? (JSON.parse(raw) as SavedAuth) : null
    return a && typeof a.refreshToken === 'string' ? a : null
  } catch {
    return null
  }
}

function parsedAccount(raw: string | null): KeptAccount | null {
  try {
    const a = raw ? (JSON.parse(raw) as Partial<KeptAccount>) : null
    return a ? { account: a.account ?? null, accountId: a.accountId ?? null } : null
  } catch {
    return null
  }
}

const tokenOf = (a: SavedAuth): string => JSON.stringify({ clientId: a.clientId, refreshToken: a.refreshToken })
const accountOf = (a: SavedAuth): KeptAccount => ({ account: a.account ?? null, accountId: a.accountId ?? null })

const warn = (msg: string, e: unknown): void => console.warn(msg, e)

/**
 * The sign-in read and written. The token: in the keychain; in the phone's values only when the keychain refused its newest
 * write – read first then (the keychain's copy is older, T4459). Whose it is: in the phone's values (T4458). Signing out never
 * fails for the keychain: one that refuses to remove the token leaves the mark `SIGNED_OUT_KEY` (T4660).
 */
export function authStore(kv: KeyValue, secret: KeyValue | undefined): PhoneAuthStore {
  if (!secret) {
    const get = async (): Promise<SavedAuth | null> => parsed(await kv.get(AUTH_KEY))
    return {
      get,
      set: async (a) => (a ? kv.set(AUTH_KEY, JSON.stringify(a)) : kv.remove(AUTH_KEY)),
      account: async () => {
        const a = await get()
        return a ? accountOf(a) : null
      }
    }
  }
  const kept = async (): Promise<KeptAccount | null> => parsedAccount(await kv.get(ACCOUNT_KEY))
  const get = async (): Promise<SavedAuth | null> => {
    if ((await kv.get(SIGNED_OUT_KEY)) === '1') return null
    const token =
      parsed(await kv.get(AUTH_KEY)) ??
      parsed(
        await secret.get(AUTH_KEY).catch((e: unknown) => {
          warn('pęk kluczy nie dał logowania', e)
          return null
        })
      )
    if (!token) return null
    // A keychain's item of a build before T4458 holds whose it is too.
    const who = (await kept()) ?? accountOf(token)
    return { clientId: token.clientId, refreshToken: token.refreshToken, ...who }
  }
  return {
    get,
    set: async (a) => {
      if (!a) {
        await secret.remove(AUTH_KEY).catch(async (e: unknown) => {
          warn('pęk kluczy nie usunął logowania – zostaje znak wylogowania', e)
          await kv.set(SIGNED_OUT_KEY, '1')
        })
        await kv.remove(AUTH_KEY)
        await kv.remove(ACCOUNT_KEY)
        return
      }
      // Whose it is first: a token is never kept without it (the account check of a kept folder, T4183).
      await kv.set(ACCOUNT_KEY, JSON.stringify(accountOf(a)))
      const raw = tokenOf(a)
      try {
        await secret.set(AUTH_KEY, raw)
      } catch (e) {
        warn('pęk kluczy nie przyjął logowania – zostaje w pamięci aplikacji', e)
        await kv.set(AUTH_KEY, raw)
        // The keychain's older token goes when the keychain lets it (the values' copy is read first anyway).
        await secret.remove(AUTH_KEY).catch(() => undefined)
        await kv.remove(SIGNED_OUT_KEY)
        return
      }
      await kv.remove(AUTH_KEY)
      await kv.remove(SIGNED_OUT_KEY)
    },
    account: async () => {
      const who = await kept()
      if (who) return who
      const a = await get()
      return a ? accountOf(a) : null
    }
  }
}

/**
 * The sign-in's place settled once at the start (P-37), before it is read: one in the phone's values (a version before P-37,
 * or one the keychain refused) moves to the keychain – whose it is stays in the values (T4458); without this install's mark a
 * sign-in in the keychain is a removed install's (iOS keeps the keychain after the app is deleted) – forgotten, the app starts
 * signed out; signed out while the keychain refused the removal – removed now (T4660). A failure changes nothing (tried again at
 * the next start).
 */
export async function settleSecret(kv: KeyValue, secret: KeyValue | undefined): Promise<void> {
  if (!secret) return
  try {
    if ((await kv.get(SIGNED_OUT_KEY)) === '1') {
      await secret.remove(AUTH_KEY)
      await kv.remove(SIGNED_OUT_KEY)
    }
  } catch (e) {
    warn('logowanie nie zniknęło z pęku kluczy – zostaje znak wylogowania', e)
  }
  try {
    const marked = (await kv.get(SECRET_MARK_KEY)) === '1'
    const old = await kv.get(AUTH_KEY)
    const saved = parsed(old)
    // The values' copy is the newest: nothing after P-37 writes there unless the keychain refused it.
    if (saved) {
      if (!(await kv.get(ACCOUNT_KEY))) await kv.set(ACCOUNT_KEY, JSON.stringify(accountOf(saved)))
      await secret.set(AUTH_KEY, tokenOf(saved))
    } else if (!marked) await secret.remove(AUTH_KEY)
    if (!marked) await kv.set(SECRET_MARK_KEY, '1')
    if (old) await kv.remove(AUTH_KEY)
  } catch (e) {
    warn('logowanie nie przeniosło się do pęku kluczy', e)
  }
}
