/**
 * Where the sign-in is kept (P-37): its refresh token reaches the whole OneDrive for up to 90 days – on the iPhone in the
 * keychain (`Platform.secret`, this device only), never in Capacitor's Preferences (UserDefaults: a plist that goes into
 * iCloud and iTunes backups). Whose it is (the account's name and id) – with the token (the token's own, T4675) and in the
 * phone's values: they come back with a restored backup together with the folder, the keychain's item does not, and the
 * account check of a kept folder (T4183) needs them (T4458). Without a keychain (the browser, the tests) – the phone's values
 * as before.
 */
import type { KeyValue } from './host/host'
import type { AuthStore, SavedAuth } from './sync/auth'

/**
 * The sign-in's token (`clientId`, `refreshToken`, whose it is – T4675): in the keychain; in the phone's values only before P-37,
 * when the keychain refused the newest write (then the values' copy is the one read – T4459), and for a moment while signing in
 * again after a sign-out the keychain refused to remove (T4674).
 */
export const AUTH_KEY = 'rd.phone.auth'
/**
 * This install's mark in the phone's values (P-37): those go with the app, the keychain stays after it is removed – a sign-in
 * there without the mark is a removed install's, forgotten at the start.
 */
export const SECRET_MARK_KEY = 'rd.phone.secret'
/** Whose the sign-in is (`KeptAccount`) – in the phone's values (T4458): read when the token's item does not say it. */
export const ACCOUNT_KEY = 'rd.phone.account'
/**
 * Signed out while the keychain refused to remove the token (T4660): the keychain's token is no sign-in – never read, removed at
 * the next start. Only the keychain's: the values' copy is always newer (read before the mark; signing out writes the mark first,
 * then removes the copy – T4735; signing in again writes the new token there before the mark goes – T4674).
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

/** The token's item says whose it is (T4675; a build before T4458 too) – one of T4458 holds the token alone. */
const saysWho = (a: SavedAuth): boolean => 'accountId' in a || 'account' in a

function parsedAccount(raw: string | null): KeptAccount | null {
  try {
    const a = raw ? (JSON.parse(raw) as Partial<KeptAccount>) : null
    return a ? { account: a.account ?? null, accountId: a.accountId ?? null } : null
  } catch {
    return null
  }
}

const accountOf = (a: SavedAuth): KeptAccount => ({ account: a.account ?? null, accountId: a.accountId ?? null })
/** The token's item: whose it is goes with it (T4675) – a write of the account's alone stopped midway never pairs another's token. */
const tokenOf = (a: SavedAuth): string => JSON.stringify({ clientId: a.clientId, refreshToken: a.refreshToken, ...accountOf(a) })

const warn = (msg: string, e: unknown): void => console.warn(msg, e)

/**
 * The sign-in read and written. The token: in the keychain; in the phone's values only when the keychain refused its newest
 * write – read first then (the keychain's copy is older, T4459). Whose it is: the token's item's own, the phone's values when the
 * item does not say it (T4458, T4675). Signing out never fails for the keychain: the mark `SIGNED_OUT_KEY` comes first and stays
 * over the keychain's token when it refuses to remove it (T4660, T4735); a mark that does not write fails it only with the keychain
 * refusing too (T4742).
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
  /** The token's item: the values' copy is newer than the keychain's and than a sign-out (T4459, T4674); the keychain's – unless signed out (T4660). */
  const token = async (): Promise<SavedAuth | null> => {
    const own = parsed(await kv.get(AUTH_KEY))
    if (own) return own
    if ((await kv.get(SIGNED_OUT_KEY)) != null) return null
    return parsed(
      await secret.get(AUTH_KEY).catch((e: unknown) => {
        warn('pęk kluczy nie dał logowania', e)
        return null
      })
    )
  }
  const get = async (): Promise<SavedAuth | null> => {
    const t = await token()
    if (!t) return null
    // Whose it is: the token's own (T4675); an item of T4458 (the token alone) – the phone's values.
    const who = saysWho(t) ? accountOf(t) : ((await kept()) ?? accountOf(t))
    return { clientId: t.clientId, refreshToken: t.refreshToken, ...who }
  }
  return {
    get,
    set: async (a) => {
      if (!a) {
        // The mark first (T4735): from here the keychain's token – older than the values' copy, maybe another account's – is no
        // sign-in, wherever the sign-out stops; the values' copy (read before the mark) next, then the keychain. The mark goes only
        // once the keychain removed the token – refused, it stays over it (T4660). A mark that does not write (T4742) is needed only
        // when the keychain refuses: the keychain goes first then, the values' (newer) copy after it – a stop between leaves the newer
        // token, never the keychain's; the keychain refusing too – the sign-out fails, the sign-in kept whole (whose it is too).
        let markError: Error | null = null
        try {
          await kv.set(SIGNED_OUT_KEY, '1')
        } catch (e) {
          warn('znak wylogowania nie zapisał się', e)
          markError = e instanceof Error ? e : new Error(String(e))
        }
        if (!markError) await kv.remove(AUTH_KEY)
        const removed = await secret.remove(AUTH_KEY).then(
          () => true,
          (e: unknown) => {
            warn('pęk kluczy nie usunął logowania – zostaje znak wylogowania', e)
            return false
          }
        )
        if (markError) {
          if (!removed) throw markError
          await kv.remove(AUTH_KEY)
        }
        // A mark left over an empty keychain is harmless: the next start or sign-in takes it.
        else if (removed) await kv.remove(SIGNED_OUT_KEY).catch((e: unknown) => warn('znak wylogowania nie zniknął', e))
        await kv.remove(ACCOUNT_KEY)
        return
      }
      // Whose it is first: a token is never kept without it (the account check of a kept folder, T4183); the token's item says it
      // too – a stop before the token never pairs this account with the token before (T4675).
      await kv.set(ACCOUNT_KEY, JSON.stringify(accountOf(a)))
      const raw = tokenOf(a)
      // Signed out with the keychain refusing the removal (T4660): the new token in the values first (read before the mark), then the
      // mark goes – a stop between the keychain's write and the mark's removal never leaves the mark over the new token (T4674).
      if ((await kv.get(SIGNED_OUT_KEY)) != null) {
        await kv.set(AUTH_KEY, raw)
        await kv.remove(SIGNED_OUT_KEY)
      }
      try {
        await secret.set(AUTH_KEY, raw)
      } catch (e) {
        warn('pęk kluczy nie przyjął logowania – zostaje w pamięci aplikacji', e)
        await kv.set(AUTH_KEY, raw)
        // The keychain's older token goes when the keychain lets it (the values' copy is read first anyway).
        await secret.remove(AUTH_KEY).catch(() => undefined)
        return
      }
      await kv.remove(AUTH_KEY)
    },
    account: async () => {
      // The token's own while it is here (T4675); gone (a backup restored – no keychain) – the phone's values (T4458).
      const t = await token()
      if (t && saysWho(t)) return accountOf(t)
      return (await kept()) ?? (t ? accountOf(t) : null)
    }
  }
}

/** Whose the sign-in is, in the phone's values (T4458) – written only when it changes. */
async function keepAccount(kv: KeyValue, who: KeptAccount): Promise<void> {
  const raw = JSON.stringify(who)
  if ((await kv.get(ACCOUNT_KEY)) !== raw) await kv.set(ACCOUNT_KEY, raw)
}

/**
 * The sign-in's place settled once at the start (P-37), before it is read: one in the phone's values (a version before P-37,
 * one the keychain refused, or one signing in again after a refused removal left there – T4674) moves to the keychain, and no mark
 * of a signed-out token stands over it then; without this install's mark a sign-in in the keychain is a removed install's (iOS
 * keeps the keychain after the app is deleted) – forgotten, the app starts signed out; signed out while the keychain refused the
 * removal – removed now (T4660). Whose the token is – in the phone's values too (T4458; from the token's item when they lack it or
 * say another, T4676). A failure changes nothing (tried again at the next start).
 */
export async function settleSecret(kv: KeyValue, secret: KeyValue | undefined): Promise<void> {
  if (!secret) return
  try {
    if ((await kv.get(SIGNED_OUT_KEY)) != null) {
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
    // The values' copy is the newest: nothing after P-37 writes there unless the keychain refused it (or for a moment, T4674).
    if (saved) {
      const who = saysWho(saved) ? accountOf(saved) : (parsedAccount(await kv.get(ACCOUNT_KEY)) ?? accountOf(saved))
      await keepAccount(kv, who)
      await secret.set(AUTH_KEY, tokenOf({ ...saved, ...who }))
      // The keychain holds the values' newer token now: a mark of a signed-out one stands over it no more (T4674).
      await kv.remove(SIGNED_OUT_KEY)
    } else if (!marked) await secret.remove(AUTH_KEY)
    if (!marked) await kv.set(SECRET_MARK_KEY, '1')
    if (old) await kv.remove(AUTH_KEY)
    else if (marked && (await kv.get(SIGNED_OUT_KEY)) == null) {
      // T4676: the keychain's item says whose it is (a build before T4458; a stop between the account's write and the token's) –
      // the phone's values say the same, for the account check after a restored backup (T4183).
      const item = parsed(await secret.get(AUTH_KEY))
      if (item && saysWho(item)) await keepAccount(kv, accountOf(item))
    }
  } catch (e) {
    warn('logowanie nie przeniosło się do pęku kluczy', e)
  }
}
