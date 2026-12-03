// adapted from FI src/mobile/phone.ts @ adfd8dd
/**
 * The phone's start and connection (TEL3): the mirror loaded from IndexedDB, the account signed in (D807 – the app's own
 * registration in Azure), the data folder found on OneDrive and confirmed (D811), copied the first time, then opened as
 * this phone's folder (`PhoneHost`) with the sync running while the app is in front. Going to the background (T4011): idle,
 * the presence written, the mirror stored, the changes sent; back in front – the sync's pull and a check of the folder.
 * The screens follow `usePhone`.
 */
import { create } from 'zustand'
import type { PhoneVersionWarning } from '@shared/phoneVersion'
import { SETTINGS_FILE } from '@shared/data/paths'
import { useVfs } from './node/fs'
import { MemoryPersistence, Vfs } from './vfs/vfs'
import { IdbSyncPersistence, IdbVfsPersistence, deletePhoneDb, openPhoneDb } from './vfs/idb'
import { MemorySyncPersistence, type SyncPersistence } from './sync/state'
import { AuthError, GraphClient, GraphError, idOf } from './sync/graph'
import { NetworkError } from './sync/http'
import { SyncEngine, syncedPath } from './sync/engine'
import { SyncScheduler, type SyncState, type SyncStatus } from './sync/scheduler'
import { SignInError, TokenSource, authorizeUrl, codeFromRedirect, exchangeCode, pkce, randomString } from './sync/auth'
import { clientIdReady } from './sync/config'
import { findDataFolders, type FoundFolder } from './sync/folders'
import type { KeyValue, PhoneHost } from './host/host'
import { authStore as keptAuth, settleSecret, type PhoneAuthStore } from './authStore'
import { changesLost } from './changeText'
import { SyncShow } from './syncShow'
import type { Platform } from './platform'

/** `failed` – the start itself failed (the copy not read, D852): its cause and „Spróbuj ponownie”. */
export type PhonePhase = 'starting' | 'failed' | 'signin' | 'folder' | 'first-sync' | 'ready'

export interface PhoneFolder {
  /** The folder's OneDrive item (the sync's root). */
  id: string
  name: string
  /** Its place from the drive's root (null: OneDrive did not say). */
  path: string | null
}

export interface PhoneState {
  phase: PhonePhase
  account: string | null
  /** The build has the Azure registration's id (D807); without it no sign-in. */
  clientReady: boolean
  folder: PhoneFolder | null
  /** The folders with `rd.json` found on the account (D811); null – not looked for yet. */
  found: FoundFolder[] | null
  searching: boolean
  sync: SyncStatus
  /** D810, D815: a newer version elsewhere, an old computer present – a banner, never a stop. */
  version: PhoneVersionWarning | null
  /** The last problem of the connecting screens. */
  message: string | null
  busy: boolean
  /** Another folder chosen while changes made here could not go up: they would be lost – asked first (T4178). */
  discard: { id: string; pending: number } | null
  /** The folder's screen opened from the open folder („Inny folder”): „Wróć” goes back to it (T4178). */
  back: boolean
  /** The sign-in refused on the connecting screens – the search, the first copy (D841): „Zaloguj ponownie” there. */
  expired: boolean
  /** Failed starts in a row (D890): from the second the failed start's screen offers „Inny folder” and „Wyloguj” too. */
  startFailures: number
  /** The copy in memory alone – the given-up one neither cleared nor deleted (T4733): `MEMORY_ONLY_TEXT` on every screen. */
  memoryOnly: boolean
}

const FOLDER_KEY = 'rd.phone.folder'
/** Failed starts in a row (D890), kept over the reloads of „Spróbuj ponownie”; a start that went through takes it away. */
const START_FAILS_KEY = 'rd.phone.startFailures'
/** The copy given up on the failed start's screen (D890): cleared at the next start before it is read. */
const DROP_COPY_KEY = 'rd.phone.dropCopy'
/** The given-up copy's clearings failed in a row (T4733): from `DROP_CLEAR_TRIES` the database is deleted whole. */
const DROP_FAILS_KEY = 'rd.phone.dropFailures'
export const DROP_CLEAR_TRIES = 2
/** Deleting the database waits this long at most (T4733): IndexedDB in trouble may never answer – the start never hangs on it. */
export const DROP_DELETE_MS = 5_000
/** The start's opening of the database and a given-up copy's clearing wait this long at most (T4744) – as the deletion's. */
export const DB_WAIT_MS = 10_000
/** Giving the copy up waits this long at most for the folder to close (T4671): a close that hangs never keeps the screen waiting. */
export const GIVE_UP_CLOSE_MS = 5_000
/** The copy in memory alone (T4733) – said, never silent. */
export const MEMORY_ONLY_TEXT = 'Pamięć aplikacji jest niedostępna – kopia folderu jest tymczasowa: zmiany niewysłane na OneDrive przepadną po zamknięciu aplikacji.'

const IDLE: SyncStatus = { state: 'idle', pending: 0, lastSync: null, message: null, progress: null, copies: [], failed: [] }

export const usePhone = create<PhoneState>(() => ({ phase: 'starting', account: null, clientReady: false, folder: null, found: null, searching: false, sync: IDLE, version: null, message: null, busy: false, discard: null, back: false, expired: false, startFailures: 0, memoryOnly: false }))

interface Ctx {
  host: PhoneHost
  platform: Platform
  vfs: Vfs
  state: SyncPersistence
  tokens: TokenSource
  graph: GraphClient
  engine: SyncEngine | null
  scheduler: SyncScheduler | null
  /** Each change of the foreground counts: a background's end that a return to the front overtook stops nothing (T4177). */
  turn: number
  /** The message of a folder that did not open – it goes once the hub's own retry opens it (T4185). */
  openMessage: string | null
}

let ctx: Ctx | null = null
/** The start's host and platform – also when the start failed before `ctx` (the failed start's screen, D890). */
let boot: { host: PhoneHost; platform: Platform } | null = null

function need(): Ctx {
  if (!ctx) throw new Error('Telefon jeszcze się uruchamia.')
  return ctx
}

const set = (patch: Partial<PhoneState>) => usePhone.setState(patch)
/** What the screens read of the scheduler's runs: „Synchronizacja…” after a second (D881, T4610). */
const show = new SyncShow((sync) => set({ sync }))

/** The sign-in: in the iOS keychain on the iPhone (P-37), in the phone's values in the browser. */
const authStore = (platform: Platform): PhoneAuthStore => keptAuth(platform.kv, platform.secret)

const inMemory = (): { files: Vfs; state: SyncPersistence } => ({ files: new Vfs(new MemoryPersistence(), { synced: syncedPath }), state: new MemorySyncPersistence() })

/**
 * The mirror's storage and a given-up copy's fate (D890): `cleared` – its files and the sync's state gone, `memory` – neither cleared
 * nor deleted (or the database not opened): the mark stays. Its days' marks and iOS's plan go once the host has loaded (`start`, T4737).
 */
interface Storage {
  files: Vfs
  state: SyncPersistence
  dropped: 'cleared' | 'memory' | null
}

/**
 * The mirror's own storage: IndexedDB, or memory when it does not open (a private window; no answer in `DB_WAIT_MS` – T4744) – said
 * on every screen (`memoryOnly`, T4739). A copy given up on the failed start's screen (D890) is cleared first, never read – its files
 * never mix with another folder's first copy. A clearing that fails (or never ends – T4744) fails the start (T4672: the failed start's
 * screen, the mark kept for the next one); failing again – the database deleted whole (`dropCopy`, T4733); not deleted either – the
 * copy in memory, said on every screen, the mark kept: never a given-up copy read.
 */
async function storage(kv: KeyValue): Promise<Storage> {
  const db = await openWithin(DB_WAIT_MS).catch((e: unknown) => {
    console.warn('IndexedDB niedostępne – lustro tylko w pamięci', e)
    return null
  })
  // A given-up copy whose database did not open is not read either: its days' marks go all the same (T4739).
  const dropping = (await kv.get(DROP_COPY_KEY)) === '1'
  if (!db) {
    set({ memoryOnly: true })
    return { ...inMemory(), dropped: dropping ? 'memory' : null }
  }
  if (!dropping) return { files: new Vfs(new IdbVfsPersistence(db), { synced: syncedPath }), state: new IdbSyncPersistence(db), dropped: null }
  const cleared = await dropCopy(db, kv)
  if (!cleared) {
    set({ memoryOnly: true })
    return { ...inMemory(), dropped: 'memory' }
  }
  return { files: new Vfs(new IdbVfsPersistence(cleared), { synced: syncedPath }), state: new IdbSyncPersistence(cleared), dropped: 'cleared' }
}

/** The phone's database opened, `ms` at most (T4740, T4744); one opened later is closed – no start gone on holds it. */
function openWithin(ms: number): Promise<IDBDatabase> {
  const opening = openPhoneDb()
  return timed(opening, ms, 'IndexedDB: baza telefonu nie otworzyła się').catch((e: unknown) => {
    void opening.then(
      (late) => late.close(),
      () => undefined
    )
    throw e
  })
}

/**
 * A given-up copy cleared (D890): its files and the sync's state, `DB_WAIT_MS` at most (T4744). A clearing that fails fails the start
 * (T4672) – counted; the `DROP_CLEAR_TRIES`-th in a row – or a count that does not write (T4743) – deletes the database whole and
 * opens it anew (T4733, each `DROP_DELETE_MS` at most – T4740). Null – not deleted either.
 */
async function dropCopy(db: IDBDatabase, kv: KeyValue): Promise<IDBDatabase | null> {
  try {
    const clear = async (): Promise<void> => {
      await new IdbVfsPersistence(db).clear()
      await new IdbSyncPersistence(db).clear()
    }
    await timed(clear(), DB_WAIT_MS, 'IndexedDB: czyszczenie kopii nie skończyło się')
    return db
  } catch (e) {
    const fails = (Number(await kv.get(DROP_FAILS_KEY).catch(() => null)) || 0) + 1
    if (fails < DROP_CLEAR_TRIES) {
      const counted = await kv.set(DROP_FAILS_KEY, String(fails)).then(
        () => true,
        (err: unknown) => {
          console.warn('licznik nieudanych czyszczeń kopii nie zapisał się', err)
          return false
        }
      )
      // Not counted: the next start would count from nothing again – the failed start's screen for good; the database goes now.
      if (counted) throw e
    }
    console.warn('kopia porzucona znowu się nie wyczyściła – baza telefonu usuwana w całości', e)
  }
  db.close()
  try {
    await timed(deletePhoneDb(), DROP_DELETE_MS, 'IndexedDB: usuwanie bazy nie skończyło się')
    return await openWithin(DROP_DELETE_MS)
  } catch (e) {
    console.warn('baza telefonu nie usunęła się – kopia tylko w pamięci', e)
    return null
  }
}

/** The start: the mirror, the account and the folder as they were; the folder opens from the mirror at once (also offline). */
export async function startPhone(host: PhoneHost, platform: Platform): Promise<void> {
  boot = { host, platform }
  await start(host, platform)
  // Started: the failed starts' count goes (D890).
  await platform.kv.remove(START_FAILS_KEY).catch((e: unknown) => console.warn('licznik nieudanych startów nie wyczyścił się', e))
}

async function start(host: PhoneHost, platform: Platform): Promise<void> {
  const { files, state, dropped } = await storage(platform.kv)
  await files.load()
  useVfs(files)
  await host.load()
  if (dropped) {
    // The given-up copy's days' marks and iOS's plan (a give-up's close the reload cut off – T4732) go only now: `load` read the marks
    // first and the signature's date – the emptied plan keeps its notice (D861, T4737). Its mark goes after them: a start stopped
    // before clears the (empty) copy and forgets them again.
    await host.forgetCopy()
    if (dropped === 'cleared') {
      await platform.kv.remove(DROP_FAILS_KEY).catch((e: unknown) => console.warn('licznik nieudanych czyszczeń kopii nie zniknął', e))
      await platform.kv.remove(DROP_COPY_KEY)
    }
  }
  const auths = authStore(platform)
  const tokens = new TokenSource(platform.tokenHttp, `${platform.authority}/token`, auths)
  const graph = new GraphClient({ http: platform.graphHttp, token: () => tokens.token(), renew: () => tokens.renew(), base: platform.graphBase })
  ctx = { host, platform, vfs: files, state, tokens, graph, engine: null, scheduler: null, turn: 0, openMessage: null }
  // A change made here goes up after a moment (the scheduler of the folder open now).
  files.onLocalChange(() => ctx?.scheduler?.kick())
  host.versionOut.on((version) => set({ version }))
  // The folder that did not open at the start opened later (the hub's own retry): its message goes.
  host.openedOut.on(() => {
    const c = need()
    if (c.openMessage && usePhone.getState().message === c.openMessage) set({ message: null })
    c.openMessage = null
  })
  // A touch keeps the phone „used” on the foreground (T4011).
  document.addEventListener('pointerdown', () => host.touch(), { capture: true, passive: true })
  platform.onForeground((front) => void foreground(front))
  // P-37: a sign-in of a version before moved to the keychain, one left there by a removed install forgotten.
  await settleSecret(platform.kv, platform.secret)
  const saved = await auths.get()
  const folder = await readFolder(platform)
  set({ account: saved?.account ?? null, clientReady: clientIdReady(platform.clientId), folder })
  if (!saved) return set({ phase: 'signin' })
  if (!folder) {
    set({ phase: 'folder' })
    void searchFolders()
    return
  }
  // A folder copied before: the app works from the mirror at once (also offline), the sync catches up.
  if (host.hasFolder()) {
    await openFolder(folder)
    return
  }
  await firstSync(folder)
}

/**
 * The start failed (D852): said with its cause; nothing of the copy is touched. Counted (D890) – the second in a row offers
 * „Inny folder” and „Wyloguj” too; the folder chosen (`rd.phone.folder`) – the screen says its copy stays.
 */
export async function startFailed(e: unknown): Promise<void> {
  const message = e instanceof Error ? e.message : String(e)
  const platform = boot?.platform
  let startFailures = 1
  let folder: PhoneFolder | null = null
  if (platform) {
    try {
      startFailures = (Number(await platform.kv.get(START_FAILS_KEY)) || 0) + 1
      await platform.kv.set(START_FAILS_KEY, String(startFailures))
    } catch (err) {
      console.warn('licznik nieudanych startów nie zapisał się', err)
    }
    folder = await readFolder(platform).catch(() => null)
  }
  set({ phase: 'failed', message, startFailures, folder })
}

/**
 * The copy given up on the failed start's screen (D890, from the second failed start): „Inny folder” – the folder forgotten, the
 * sign-in kept; „Wyloguj” – the sign-in too. The copy – its changes not sent too (the screen warns) – is cleared at the next start
 * before it is read (`DROP_COPY_KEY`) with its days' marks and iOS's plan of its notices (`start` – `forgetCopy`, T4730, T4732, T4737;
 * `close` here waited for `GIVE_UP_CLOSE_MS` at most); the app starts afresh. The mark comes first (a folder forgotten without it would
 * have its first copy over the old one's files); the folder forgotten next – failing, the mark goes again (T4671): nothing given up,
 * „Spróbuj ponownie” reads the copy as it was. The sign-in only after the folder (T4731): a folder kept is never left without whose it
 * is (T4183); a sign-out that fails then keeps the mark – the copy goes, the cause on the screen. True – given up, the page reloads.
 */
export async function giveUpCopy(how: 'folder' | 'signout'): Promise<boolean> {
  const b = boot
  if (!b) return false
  const kv = b.platform.kv
  try {
    await kv.set(DROP_COPY_KEY, '1')
  } catch (e) {
    set({ message: messageOf(e) })
    return false
  }
  // A new give-up counts its clearings anew (T4743): a count left by an earlier one would delete the database at the first failure.
  await kv.remove(DROP_FAILS_KEY).catch((e: unknown) => console.warn('licznik nieudanych czyszczeń kopii nie zniknął', e))
  await within(b.host.close().catch((e: unknown) => console.warn('folder nie zamknął się', e)), GIVE_UP_CLOSE_MS)
  try {
    await kv.remove(FOLDER_KEY)
  } catch (e) {
    await kv.remove(DROP_COPY_KEY).catch((err: unknown) => console.warn('znak porzucenia kopii nie zniknął', err))
    set({ message: messageOf(e) })
    return false
  }
  // The folder forgotten: its copy goes at the next start whatever comes now – the screen no longer says it stays (D890).
  set({ folder: null })
  if (how === 'signout') {
    try {
      await authStore(b.platform).set(null)
    } catch (e) {
      set({ message: messageOf(e) })
      return false
    }
  }
  // Given up: the count of failed starts goes with the copy (a failure here only shows the screen's later buttons a start sooner).
  await kv.remove(START_FAILS_KEY).catch((e: unknown) => console.warn('licznik nieudanych startów nie wyczyścił się', e))
  location.reload()
  return true
}

/** A promise waited for `ms` at most (then the caller goes on – its work, if any, goes on unawaited). */
function within(p: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race([p.then(() => undefined), new Promise<void>((r) => (timer = setTimeout(r, ms)))]).finally(() => clearTimeout(timer))
}

/** A promise that fails with `message` when it has not settled in `ms`. */
function timed<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race([p, new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(message)), ms)))]).finally(() => clearTimeout(timer))
}

/** „Spróbuj ponownie” after a failed start: the app's start again, from nothing (no listener of the failed one stays). */
export function retryStart(): void {
  location.reload()
}

/** iOS: the app in front or not (T4011). */
async function foreground(front: boolean): Promise<void> {
  const c = need()
  const turn = ++c.turn
  if (front) {
    c.host.toForeground()
    c.scheduler?.start()
    void c.host.check()
    searchAgain()
    return
  }
  // Going to the background: idle and the presence written, the mirror stored, the changes sent while iOS still lets the app run.
  const scheduler = c.scheduler
  try {
    await c.host.toBackground()
    await c.vfs.flushed()
    // Another folder or signing out stopped this sync meanwhile: its own last run sends these (never a second over the
    // copy being cleared).
    if (scheduler && c.scheduler === scheduler) await scheduler.syncNow()
  } finally {
    // Back in front meanwhile (a quick switch): the front's asking goes on (T4177).
    if (turn === c.turn) await scheduler?.stop()
  }
}

async function readFolder(platform: Platform): Promise<PhoneFolder | null> {
  const raw = await platform.kv.get(FOLDER_KEY)
  try {
    const f = raw ? (JSON.parse(raw) as PhoneFolder) : null
    return f && typeof f.id === 'string' ? f : null
  } catch {
    return null
  }
}

/** The sync of the folder open now stopped – its run in progress ended first (one engine at a time over the mirror, T4179). */
async function stopSync(): Promise<SyncScheduler | null> {
  const c = need()
  const scheduler = c.scheduler
  const engine = c.engine
  c.scheduler = null
  c.engine = null
  c.host.fetchDayLogs = null
  c.host.fetchFile = null
  // A day's logs or an attachment's file it fetches now writes nothing into the mirror after this (P-20).
  await engine?.endFetches()
  await scheduler?.stop()
  show.reset()
  return scheduler
}

async function startSync(folder: PhoneFolder): Promise<void> {
  const c = need()
  await stopSync()
  const engine = new SyncEngine({ vfs: c.vfs, graph: c.graph, state: c.state, rootId: folder.id, apply: c.host.applyExternal })
  c.engine = engine
  // T4063: a day's logs older than the mirror's window, fetched before the day is read.
  c.host.fetchDayLogs = (dir) => engine.fetchDir(dir)
  // TEL5, T4265: an attachment's file fetched when it is opened.
  c.host.fetchFile = (rel) => engine.fetchFile(rel)
  // The sync's state read before every run until it was read once – a failed read is said and tried again by the next run
  // as any failure of a run (T4186).
  let ready: Promise<void> | null = null
  const init = (): Promise<void> =>
    (ready ??= engine.init().catch((e: unknown) => {
      ready = null
      throw new Error(`Stan synchronizacji nie wczytał się: ${messageOf(e)}`)
    }))
  // The state of the status before this one: a run that ended well is a „syncing” turned „idle”.
  let was: SyncState = 'idle'
  const scheduler = new SyncScheduler(engine, {
    beforeRun: init,
    onStatus: (sync) => {
      // A presence silent while OneDrive cannot be reached is no absence (the folder's `oneDriveRunning`). Back only once a
      // run reached OneDrive (D868, T4652): a retry still without the connection („syncing” after „offline”) or the
      // „idle” of signing in again keep it down – the line of the connection closed by „×” never comes back meanwhile.
      // Read from the scheduler's own states – the screens' (`show`, D881) may hold a short run back.
      const reached = sync.state === 'idle' && was === 'syncing'
      c.host.online = reached || ((sync.state === 'idle' || sync.state === 'syncing') && c.host.online)
      was = sync.state
      show.feed(sync)
      // A run that went through: the sign-in works – a refusal said by the folders' search or the first copy is past (T4677).
      if (reached && usePhone.getState().expired) set({ expired: false })
    }
  })
  c.engine = engine
  c.scheduler = scheduler
  // T4063: a day's logs older than the mirror's window, fetched before the day is read.
  c.host.fetchDayLogs = (dir) => engine.fetchDir(dir)
  void init().then(
    () => {
      // Replaced meanwhile (another folder, signed out): this one never starts.
      if (c.scheduler !== scheduler) return
      set({ sync: { ...scheduler.status, pending: engine.pending() } })
      if (c.host.foreground) scheduler.start()
    },
    (e: unknown) => {
      if (c.scheduler !== scheduler) return
      console.error('stan synchronizacji nie wczytał się', e)
      // Said, never „zsynchronizowano”; the first run reads it again (`beforeRun`) – its failure retried after a pause.
      set({ sync: { ...usePhone.getState().sync, state: 'error', progress: null, message: e instanceof Error ? e.message : String(e) } })
      if (c.host.foreground) scheduler.start()
    }
  )
}

/** The folder in the mirror opened as this phone's (the window's data), the sync started. */
async function openFolder(folder: PhoneFolder): Promise<boolean> {
  const c = need()
  await startSync(folder)
  const ok = await c.host.open()
  if (!ok && c.host.hub?.status !== 'open') {
    const message = c.host.hub?.error ? `Folder danych nie otworzył się: ${c.host.hub.error}` : 'Folder danych nie otworzył się.'
    c.openMessage = message
    set({ phase: 'ready', message })
    return false
  }
  c.openMessage = null
  set({ phase: 'ready', message: null })
  return true
}

/** The folder's screen left for the folder open: its message stays while it is still not open (T4185, T4195). */
function readyMessage(c: Ctx): string | null {
  return c.openMessage && c.host.hub?.status !== 'open' ? c.openMessage : null
}

/**
 * The sign-in refused – the token renewed no more (as the scheduler's 'auth', T4182). Its message is the sign-in's own (`SIGN_IN_AGAIN_TEXT`,
 * D867): it names the button of the screen, never the phone's settings the connecting screens do not reach (D841, T4745).
 */
const isExpired = (e: unknown): boolean => e instanceof AuthError || e instanceof SignInError

/**
 * The sign-in to be given again: refused by the scheduler's run („auth”) or outside it (`expired` – the folders' search, the first copy, D841).
 * One „Zaloguj ponownie” on every screen (D867, T4746): the banner of the window, the button of the connecting screens.
 */
export const signInNeeded = (s: PhoneState): boolean => s.sync.state === 'auth' || s.expired

/** What signing out would lose (D835): the changes waiting (D873 – „1 zmiana przepadnie”, T4747), or the copy alone. */
const lostText = (pending: number): string => (pending > 0 ? changesLost(pending) : 'kopia folderu zniknie z telefonu')

function messageOf(e: unknown): string {
  if (e instanceof NetworkError) return 'Brak połączenia z internetem – połącz się i spróbuj ponownie.'
  if (e instanceof AuthError || e instanceof SignInError) return e.message
  if (e instanceof GraphError) return `OneDrive: ${e.message}`
  return e instanceof Error ? e.message : String(e)
}

/**
 * A failure outside the scheduler's runs (the folders' search, the first copy, the choice of a folder) that says the sign-in expired: the state the
 * banner „Zaloguj ponownie” and the buttons of the connection screens read (`sync.state` „auth”, D867, T4666) – the scheduler sets it in its runs by
 * itself – and `expired` (D841), which stays until signed in again or a run goes through (T4677, T4746): a later run's „offline” never hides it.
 * Returns whether it was one.
 */
function authLost(e: unknown): boolean {
  if (!isExpired(e)) return false
  set({ sync: { ...usePhone.getState().sync, state: 'auth', progress: null, pending: pendingChanges() }, expired: true })
  return true
}

/** Microsoft's sign-in with the app's own registration (D807): the id built into the app. */
export async function signIn(): Promise<boolean> {
  const c = need()
  const id = c.platform.clientId
  if (!clientIdReady(id)) {
    set({ message: 'Ta wersja aplikacji nie ma jeszcze rejestracji w Azure – zbuduj ją z identyfikatorem klienta (instrukcja „Regulated Day na iPhonie”).' })
    return false
  }
  set({ busy: true, message: null })
  try {
    const { verifier, challenge } = await pkce()
    const state = randomString(16)
    const back = await c.platform.signIn(authorizeUrl(id, challenge, state, c.platform.authority))
    const code = codeFromRedirect(back, state)
    const tokens = await exchangeCode(c.platform.tokenHttp, `${c.platform.authority}/token`, id, code, verifier)
    // Who signed in – asked with this token alone, nothing kept yet.
    const probe = new GraphClient({ http: c.platform.graphHttp, token: async () => tokens.accessToken, renew: async () => false, base: c.platform.graphBase })
    let me: Awaited<ReturnType<GraphClient['me']>> | null = null
    try {
      me = await probe.me()
    } catch {
      /* the name is for the screen; with a folder kept the account must be known (below) */
    }
    const account = me?.userPrincipalName ?? me?.mail ?? me?.displayName ?? null
    // Whose the folder is: kept in the phone's values – also when the token is gone (a backup restored, T4458).
    const before = await authStore(c.platform).account()
    const kept = usePhone.getState().folder
    // A folder kept: who signed in must be known – the account of the new tokens is never taken from before (T4183).
    if (kept && !me?.id) {
      set({ busy: false, message: 'Nie udało się sprawdzić, które konto się zalogowało – spróbuj ponownie.' })
      return false
    }
    // Signed in again with another account: the folder (its OneDrive id) and the changes waiting on the phone are the
    // first account's – kept, nothing sent to the other OneDrive.
    if (kept && before?.accountId && me?.id && me.id !== before.accountId) {
      set({
        busy: false,
        message: `Zalogowano kontem ${account ?? 'innym'}, a folder „${kept.name}” jest na koncie ${before.account ?? 'poprzednim'}. Zaloguj się tamtym kontem – albo wyloguj (${lostText(pendingChanges())}).`
      })
      return false
    }
    await c.tokens.adopt(id, tokens, account, me?.id ?? null)
    // Signed in again: a refusal said outside the scheduler's runs (`authLost`, D841) goes – the scheduler's own „auth” goes in its `resume`.
    const now = usePhone.getState().sync
    set({ account, expired: false, ...(now.state === 'auth' ? { sync: { ...now, state: 'idle', message: null } } : {}) })
    c.scheduler?.resume()
    if (kept && c.host.hasFolder()) {
      set({ busy: false })
      if (!c.host.hub) await openFolder(kept)
      // Signed in again on the folder's screen (the changes that could not go up before another folder, T4194): the choice
      // goes on there, asked again once the changes had their run.
      else if (usePhone.getState().phase === 'folder') {
        set({ discard: null })
        // The search refused with the sign-in (D841): searched again now.
        if (usePhone.getState().found == null) void searchFolders()
      } else set({ phase: 'ready' })
      return true
    }
    // Signed in again on the first copy's screen (D841): the copy goes on from what it fetched.
    if (kept && usePhone.getState().phase === 'first-sync') {
      set({ busy: false })
      void firstSync(kept)
      return true
    }
    set({ phase: 'folder', busy: false })
    void searchFolders()
    return true
  } catch (e) {
    set({ busy: false, message: messageOf(e) })
    return false
  }
}

/** The account's folders with `rd.json` (D811): each with its name, place and devices. */
export async function searchFolders(): Promise<void> {
  const c = need()
  set({ searching: true, message: null, discard: null })
  try {
    const found = await findDataFolders(c.graph)
    set({ found, searching: false, expired: false })
  } catch (e) {
    set({ searching: false, message: messageOf(e), expired: authLost(e) })
  }
}

/** Back in front on the folder's screen whose search failed (no network, OneDrive's error): searched again by itself (D841). */
function searchAgain(): void {
  const s = usePhone.getState()
  if (s.phase === 'folder' && !s.searching && s.found == null && !s.expired) void searchFolders()
}

/**
 * The folder confirmed (D811). The folder open now chosen again – back to it (never a second sync over the same mirror).
 * Another one before: the changes made here go up first; those that cannot (offline, refused) would be lost – asked first
 * (`discard`, T4178); then its copy goes and the first copy of the new one is made.
 */
export async function chooseFolder(found: FoundFolder, opts: { discard?: boolean } = {}): Promise<boolean> {
  const c = need()
  set({ busy: true, message: null })
  try {
    const prev = usePhone.getState().folder
    const folder: PhoneFolder = { id: found.id, name: found.name, path: found.path }
    if (prev && idOf(prev.id) === idOf(found.id) && c.host.hasFolder()) {
      await c.platform.kv.set(FOLDER_KEY, JSON.stringify(folder))
      set({ folder, busy: false, discard: null, back: false, phase: 'ready', message: readyMessage(c) })
      return c.host.hub ? true : openFolder(folder)
    }
    if (prev && idOf(prev.id) !== idOf(found.id)) {
      if (!opts.discard) {
        // The whole run asked for now (not the one under way): what was made up to this moment goes up first (T4093).
        await syncNow()
        const pending = pendingChanges()
        if (pending > 0) {
          set({ busy: false, discard: { id: found.id, pending } })
          return false
        }
      }
      await forgetMirror()
    }
    await c.platform.kv.set(FOLDER_KEY, JSON.stringify(folder))
    set({ folder, busy: false, discard: null, back: false })
    return firstSync(folder)
  } catch (e) {
    authLost(e)
    set({ busy: false, message: messageOf(e) })
    return false
  }
}

/** The first copy of the folder with its progress; then the app opens it. */
async function firstSync(folder: PhoneFolder): Promise<boolean> {
  const c = need()
  set({ phase: 'first-sync', message: null, sync: { ...IDLE, state: 'syncing', progress: { done: 0, total: 0 } } })
  // A sync still running over the mirror (a first copy that failed and its folder's) ends first.
  await stopSync()
  try {
    // A copy whose earlier pull went through without `rd.json` (the ids in two cases, T4373; T4375): its delta link would
    // bring nothing again – the folder is listed whole and compared (files of the same version stay, nothing here is
    // cleared). A copy broken off (no delta link yet) goes on from what it fetched anyway.
    if (!c.host.hasFolder()) await c.state.set('deltaLink', undefined)
    const engine = new SyncEngine({ vfs: c.vfs, graph: c.graph, state: c.state, rootId: folder.id })
    await engine.init()
    const res = await engine.pull((done, total) => set({ sync: { ...IDLE, state: 'syncing', progress: { done, total } } }))
    // `rd.json` listed, but OneDrive did not give it: its own reason, not „check the folder on the computer”.
    const refused = res.failed.find((f) => f.rel === SETTINGS_FILE)
    if (!c.host.hasFolder()) throw new Error(refused ? `Nie udało się pobrać rd.json: ${refused.message}` : 'Po pobraniu w folderze nie ma pliku rd.json – sprawdź folder na komputerze.')
    // The copy went through: the sign-in works (T4677).
    set({ sync: { ...IDLE, lastSync: new Date().toISOString() }, expired: false })
    return openFolder(folder)
  } catch (e) {
    // The sign-in refused (D841, D867, T4666): „auth” as the scheduler says it (T4182) – the screen offers „Zaloguj ponownie”, not a
    // retry that would fail the same way.
    const auth = isExpired(e)
    const message = messageOf(e)
    set({ sync: { ...IDLE, state: auth ? 'auth' : e instanceof NetworkError ? 'offline' : 'error', message }, message, expired: auth })
    return false
  }
}

/** Again after a failed first copy. */
export function retryFirstSync(): Promise<boolean> {
  const folder = usePhone.getState().folder
  return folder ? firstSync(folder) : Promise.resolve(false)
}

export async function syncNow(): Promise<void> {
  // Asked for (the button, a change of folder): the line says „Synchronizacja…” at once, not after the second (D881).
  show.demand()
  try {
    await need().scheduler?.syncNow()
  } finally {
    show.release()
  }
}

/**
 * The copy and the sync's state forgotten (another folder; signed out). The sync's run in progress ends first (nothing
 * of it lands in the cleared mirror); the folder closes (the phone's presence „closed”), and that and the last changes go
 * up in one more run before the copy goes (T4179); its days' marks go once it is cleared (`forgetCopy`, T4730).
 */
async function forgetMirror(): Promise<void> {
  const c = need()
  const scheduler = await stopSync()
  await c.host.close()
  if (scheduler) {
    await c.vfs.flushed()
    await scheduler.syncNow()
    // Nothing of this sync runs once the copy is cleared (a run someone holding it asked for meanwhile ended first).
    await scheduler.stop()
  }
  await c.vfs.reset()
  await c.state.clear()
  await c.host.forgetCopy()
}

/**
 * Changes not on OneDrive yet (signing out, another folder would lose them): the sync engine's count – the one the sync's line
 * shows (T4365) – and the folder's own not in the mirror's files yet, the edits waiting in its queue (an answer too) and the
 * journal's events (D850). The phone's own file of presence (`.presence/`) is not one – it is written again at every opening (a
 * touch writes it any moment, T4192); the day's first presence, a line of its log, is (D825, T4044).
 */
export function pendingChanges(): number {
  const c = need()
  return (c.engine?.pending() ?? 0) + c.host.unsentHere()
}

/**
 * Signed out: the account, the folder and the copy gone from the phone; the app starts afresh. `lose` – the changes the question
 * said would be lost (D835): the whole run asked for now goes first, and more left after it – nothing signed out, their number
 * back to ask again (as `chooseFolder`).
 */
export async function signOut(opts: { lose?: number } = {}): Promise<number | null> {
  const c = need()
  if (opts.lose != null && c.scheduler) {
    await syncNow()
    const pending = pendingChanges()
    if (pending > opts.lose) return pending
  }
  await forgetMirror()
  c.tokens.forget()
  await authStore(c.platform).set(null)
  await c.platform.kv.remove(FOLDER_KEY)
  location.reload()
  return null
}

/** Another folder: back to the folder's screen (the copy goes once another folder is confirmed). */
export function changeFolder(): void {
  set({ phase: 'folder', message: null, discard: null, back: !!ctx?.host.hub })
  void searchFolders()
}

/** „Wróć” from the folder's screen: the folder open stays as it was (T4178); its message too, while it did not open (T4195). */
export function backToFolder(): void {
  if (!ctx?.host.hub) return
  set({ phase: 'ready', message: readyMessage(ctx), discard: null, back: false })
}

/** Another folder's card touched: the question about the changes that would be lost goes – asked again when one is chosen (T4196). */
export function dropDiscard(): void {
  if (usePhone.getState().discard) set({ discard: null })
}
