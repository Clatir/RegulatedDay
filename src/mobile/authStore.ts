/**
 * Where the sign-in is kept (P-37): its refresh token reaches the whole OneDrive for up to 90 days – on the iPhone in the
 * keychain (`Platform.secret`, this device only), never in Capacitor's Preferences (UserDefaults: a plist that goes into
 * iCloud and iTunes backups). Without a keychain (the browser, the tests) – the phone's values as before.
 */
import type { KeyValue } from './host/host'
import type { AuthStore, SavedAuth } from './sync/auth'

/** The sign-in (`SavedAuth`): in the keychain; in the phone's values only before P-37, or when the keychain refused it. */
export const AUTH_KEY = 'rd.phone.auth'
/**
 * This install's mark in the phone's values (P-37): those go with the app, the keychain stays after it is removed – a sign-in
 * there without the mark is a removed install's, forgotten at the start.
 */
export const SECRET_MARK_KEY = 'rd.phone.secret'

function parsed(raw: string | null): SavedAuth | null {
  try {
    return raw ? (JSON.parse(raw) as SavedAuth) : null
  } catch {
    return null
  }
}

const warn = (msg: string, e: unknown): void => console.warn(msg, e)

/**
 * The sign-in read and written: the keychain first; the phone's values hold it only when the keychain refused a write (the
 * app keeps working, as before P-37) – a write that went to the keychain takes it out of them.
 */
export function authStore(kv: KeyValue, secret: KeyValue | undefined): AuthStore {
  if (!secret)
    return {
      get: async () => parsed(await kv.get(AUTH_KEY)),
      set: async (a) => (a ? kv.set(AUTH_KEY, JSON.stringify(a)) : kv.remove(AUTH_KEY))
    }
  return {
    get: async () => {
      const held = await secret.get(AUTH_KEY).catch((e: unknown) => {
        warn('pęk kluczy nie dał logowania', e)
        return null
      })
      return parsed(held ?? (await kv.get(AUTH_KEY)))
    },
    set: async (a) => {
      if (!a) {
        await secret.remove(AUTH_KEY).catch((e: unknown) => warn('pęk kluczy nie usunął logowania', e))
        await kv.remove(AUTH_KEY)
        return
      }
      const raw = JSON.stringify(a)
      try {
        await secret.set(AUTH_KEY, raw)
      } catch (e) {
        warn('pęk kluczy nie przyjął logowania – zostaje w pamięci aplikacji', e)
        await kv.set(AUTH_KEY, raw)
        return
      }
      await kv.remove(AUTH_KEY)
    }
  }
}

/**
 * The sign-in's place settled once at the start (P-37), before it is read: one in the phone's values (a version before P-37,
 * or one the keychain refused) moves to the keychain; without this install's mark a sign-in in the keychain is a removed
 * install's (iOS keeps the keychain after the app is deleted) – forgotten, the app starts signed out. A failure changes
 * nothing (tried again at the next start).
 */
export async function settleSecret(kv: KeyValue, secret: KeyValue | undefined): Promise<void> {
  if (!secret) return
  try {
    const marked = (await kv.get(SECRET_MARK_KEY)) === '1'
    const old = await kv.get(AUTH_KEY)
    // The values' copy is the newest: nothing after P-37 writes there unless the keychain refused it.
    if (old) await secret.set(AUTH_KEY, old)
    else if (!marked) await secret.remove(AUTH_KEY)
    if (!marked) await kv.set(SECRET_MARK_KEY, '1')
    if (old) await kv.remove(AUTH_KEY)
  } catch (e) {
    warn('logowanie nie przeniosło się do pęku kluczy', e)
  }
}
