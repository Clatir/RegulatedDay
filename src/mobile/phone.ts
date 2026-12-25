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
import { IdbSyncPersistence, IdbVfsPersistence, PhoneDb, StorageError, deletePhoneDb, openPhoneDb } from './vfs/idb'
import { MemorySyncPersistence, type SyncPersistence } from './sync/state'
import { AuthError, GraphClient, GraphError, SCREEN_WAIT_MAX_S, Sleeper, idOf } from './sync/graph'
import { NetworkError } from './sync/http'
import { RootGoneError, SyncEngine, UnkeptPushError, syncedPath } from './sync/engine'
import { FRONT_ASK_EVERY_MS, SyncScheduler, type SyncState, type SyncStatus } from './sync/scheduler'
import { SignInError, TokenSource, authorizeUrl, codeFromRedirect, exchangeCode, pkce, randomString } from './sync/auth'
import { clientIdReady } from './sync/config'
import { findDataFolders, type FoundFolder } from './sync/folders'
import type { KeyValue, PhoneHost } from './host/host'
import { linkEmpty, linkSaved } from './app/quickAdded'
import { quickLinks, type QuickLinks } from './quickLinks'
import { authStore as keptAuth, settleSecret, type PhoneAuthStore } from './authStore'
import { changesLost } from './changeText'
import { SyncShow } from './syncShow'
import type { Platform } from './platform'
import { SYNC_LOG_KEY, SyncLog, useSyncLog } from './syncLog'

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
  /** D834: the red bar of the phone's storage that does not work (`STORAGE_RESTART`) – its own, beside `message`. */
  storageBar: string | null
  busy: boolean
  /** Another folder chosen while changes made here could not go up: they would be lost – asked first (T4178). */
  discard: { id: string; pending: number } | null
  /** The folder's screen opened from the open folder („Inny folder”): „Wróć” goes back to it (T4178). */
  back: boolean
  /** The sign-in refused on the connecting screens – the search, the first copy (D841): „Zaloguj ponownie” there. */
  expired: boolean
  /**
   * Failed starts in a row (D890): from the second the failed start's screen offers „Inny folder” and „Wyloguj” too. A copy read too slowly
   * (`SlowLoadError`, T4821) is none of them – 0: its screen offers „Spróbuj ponownie” alone.
   */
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
/**
 * The copy's read at the start waits this long at most (T4804, T4821): a big mirror on a slow phone loads well within it – only a read that
 * never answers fails the start, and never as a counted failure (`SlowLoadError`: no give-up of the copy offered for it).
 */
export const LOAD_WAIT_MS = 60_000
/** Giving the copy up waits this long at most for the folder to close (T4671): a close that hangs never keeps the screen waiting. */
export const GIVE_UP_CLOSE_MS = 5_000
/**
 * The run before signing out or another folder waits for OneDrive this long at most (`syncWithin` – FI T574/R2 of 1.22.0): a `Retry-After`
 * never holds the question for minutes; the changes left after it are counted (and asked about).
 */
export const SIGN_OUT_WAIT_MS = 15_000
/** Signing out waits this long at most for iOS to remove the notices it showed (a plugin that never answers never holds it). */
export const CLEAR_DELIVERED_MS = 5_000
/** A link that may put a block on the axis waits this long at most for the first run after the start or the return to the front (D1128). */
export const LINK_RUN_WAIT_MS = 5_000
/** The app leaving the front waits this long at most for the links' save (D1128) – the changes still have to go up. */
export const LINK_LEAVE_MS = 1_000
/** The copy in memory alone (T4733) – said, never silent. */
export const MEMORY_ONLY_TEXT = 'Pamięć aplikacji jest niedostępna – kopia folderu jest tymczasowa: zmiany niewysłane na OneDrive przepadną po zamknięciu aplikacji.'
/**
 * The folder (its id) whose first copy went through on this phone (D851): kept outside IndexedDB (Preferences) – a mirror found
 * empty under it means iOS took the copy away.
 */
const COPIED_KEY = 'rd.phone.copied'
/** The copy found gone and made again (D851): said once it is there again (kept – the app may be closed on the way). */
const COPY_GONE_KEY = 'rd.phone.copyGone'

/** D851: the copy of the folder vanished from the phone's storage (iOS removed it) – made again; changes not sent before it may be lost. */
export const COPY_GONE = 'Kopia folderu zniknęła z pamięci telefonu (usunął ją iOS) i została pobrana od nowa z OneDrive. Zmiany niewysłane przed tym mogły przepaść.'

/**
 * D834: the phone's storage does not work (iOS took it away and it would not open again, or it did not open at the start)
 * and nothing waits to go up any more – the red bar asks for a restart.
 */
export const STORAGE_RESTART = 'Pamięć telefonu nie działa – zmiany zapisują się tylko na OneDrive. Nic już nie czeka na wysłanie: zamknij aplikację i otwórz ją ponownie.'

const IDLE: SyncStatus = { state: 'idle', pending: 0, lastSync: null, message: null, progress: null, copies: [], failed: [], left: [] }

export const usePhone = create<PhoneState>(() => ({ phase: 'starting', account: null, clientReady: false, folder: null, found: null, searching: false, sync: IDLE, version: null, message: null, storageBar: null, busy: false, discard: null, back: false, expired: false, startFailures: 0, memoryOnly: false }))

interface Ctx {
  host: PhoneHost
  platform: Platform
  vfs: Vfs
  state: SyncPersistence
  /** The connection to the phone's storage (null – memory only since the start). */
  db: PhoneDb | null
  tokens: TokenSource
  graph: GraphClient
  engine: SyncEngine | null
  scheduler: SyncScheduler | null
  /** Each change of the foreground counts: a background's end that a return to the front overtook stops nothing (T4177). */
  turn: number
  /** The message of a folder that did not open – it goes once the hub's own retry opens it (T4185). */
  openMessage: string | null
  /** The phone's storage: works, its access lost (a write failed even over a new connection), memory only since the start. */
  storage: 'ok' | 'lost' | 'memory'
  /** The log of the sync's errors (P-16, D840). */
  log: SyncLog
  /** The first copy under way (P-11, D855: one at a time – the start, „Spróbuj ponownie”, the return to the app, the network back). */
  firstRun: Promise<boolean> | null
  /** The waits for OneDrive of the first copy under way (`Retry-After`) – cut short when a sync over the mirror stops (`stopSync`, TE-2). */
  firstSleeper: Sleeper | null
  /** OneDrive's answers so far (any status – the connection works): a run that got one reached OneDrive (D868, T4803). */
  answers: number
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

const inMemory = (): { db: null; files: Vfs; state: SyncPersistence } => ({ db: null, files: new Vfs(new MemoryPersistence(), { synced: syncedPath }), state: new MemorySyncPersistence() })

/**
 * The mirror over the phone's database: one connection opened again when iOS takes it away (`PhoneDb`, P-1), a write that fails even
 * over a new one said (`storageFailed`, D834); iOS asked to keep the storage (D851). Also the connection a given-up copy was cleared
 * on, or the new database after its deletion (T4782).
 */
function inDb(raw: IDBDatabase): { db: PhoneDb; files: Vfs; state: SyncPersistence } {
  const db = new PhoneDb(raw, () => openPhoneDb())
  askPersistent()
  return { db, files: new Vfs(new IdbVfsPersistence(db), { synced: syncedPath, onPersistError: storageFailed }), state: new IdbSyncPersistence(db) }
}

/**
 * The mirror's storage and a given-up copy's fate (D890): `cleared` – its files and the sync's state gone, `memory` – neither cleared
 * nor deleted (or the database not opened): the mark stays. Its days' marks and iOS's plan go once the host has loaded (`start`, T4737).
 */
interface Storage {
  /** The connection to the phone's database (null – the copy in memory alone, `memoryOnly`). */
  db: PhoneDb | null
  files: Vfs
  state: SyncPersistence
  dropped: 'cleared' | 'memory' | null
}

/**
 * The mirror's own storage: IndexedDB, or memory when it does not open (a private window; no answer in `DB_WAIT_MS` – T4744) – said
 * on every screen (`memoryOnly`, T4739). A copy given up on the failed start's screen (D890) is cleared first, never read – its files
 * never mix with another folder's first copy. A clearing that fails (or never ends – T4744) fails the start (T4672: the failed start's
 * screen, the mark kept for the next one); failing again – the database deleted whole (`dropCopy`, T4733); not deleted either – the
 * copy in memory, said on every screen, the mark kept: never a given-up copy read. A database that opened works over `PhoneDb` (P-1):
 * its later loss is the storage's own bar (`storageBar`, D834) – the copy in memory since the start only `memoryOnly` (D896, T4779).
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
  if (!dropping) return { ...inDb(db), dropped: null }
  const cleared = await dropCopy(db, kv)
  if (!cleared) {
    set({ memoryOnly: true })
    return { ...inMemory(), dropped: 'memory' }
  }
  return { ...inDb(cleared), dropped: 'cleared' }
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

/**
 * D851: iOS asked to keep the app's storage (IndexedDB) – not removed when space runs low. Never waited for: a refusal or a WebView
 * without the call changes nothing (a copy found gone is said – `COPY_GONE`).
 */
function askPersistent(): void {
  try {
    const storage = (globalThis.navigator as { storage?: { persist?: () => Promise<boolean> } } | undefined)?.storage
    void storage?.persist?.().catch((e: unknown) => console.warn('trwała pamięć niedostępna', e))
  } catch (e) {
    console.warn('trwała pamięć niedostępna', e)
  }
}

/** The phone's storage gone even over a new connection (`StorageError.lost`; a push whose marks it did not keep for that). */
const storageLost = (e: unknown): boolean => (e instanceof UnkeptPushError ? storageLost(e.cause) : e instanceof StorageError && e.lost)

/** A write of the phone's storage failed even over a new connection (`Vfs` `onPersistError`): its access is gone (D834). */
function storageFailed(e: unknown): void {
  console.error('pamięć telefonu nie zapisała zmian', e)
  ctx?.log.add(e)
  if (ctx && storageLost(e)) ctx.storage = 'lost'
}

/** An error of the sync in its log (P-16, D840) – never in `usePhone` (its state has only the Polish words). */
function noteError(e: unknown, rel?: string): void {
  ctx?.log.add(e instanceof UnkeptPushError ? e.cause : e, rel)
}

/**
 * D834: the storage does not work – once nothing waits to go up, its own red bar asks for a restart (`storageBar` – the
 * connecting screens' messages never hide nor clear it); a run that went through (`ended` idle – its changes kept, the
 * storage works again) takes it away – not the line's other updates (a change made here, `kick`).
 */
function showStorage(c: Ctx, sync: SyncStatus, ended: boolean): void {
  if (sync.state === 'syncing') return
  if (ended && sync.state === 'idle' && c.storage === 'lost') c.storage = 'ok'
  // The copy in memory since the start has its own banner on every screen (`memoryOnly`, D896) – never the bar too (T4779).
  const bar = c.storage === 'lost' && sync.pending === 0 ? STORAGE_RESTART : null
  if (usePhone.getState().storageBar !== bar) set({ storageBar: bar })
}

/** The start: the mirror, the account and the folder as they were; the folder opens from the mirror at once (also offline). */
export async function startPhone(host: PhoneHost, platform: Platform): Promise<void> {
  boot = { host, platform }
  // D1128: before anything that may wait or fail – the link the app was started with is kept from its first moment.
  listenForLinks(host, platform)
  await start(host, platform)
  // Started: the failed starts' count goes (D890).
  await platform.kv.remove(START_FAILS_KEY).catch((e: unknown) => console.warn('licznik nieudanych startów nie wyczyścił się', e))
}

/**
 * D1128: the app's link „add to Skrzynka”. Saved once the folder is open and the app in front – till then (the connecting screens, a folder not
 * opened yet) it waits, and goes when that changes.
 */
let links: QuickLinks | null = null
/**
 * The first run after the start or the return to the front is under way (its number; null – over): the mirror may lack a computer's change
 * of a day's file, and a block written into the old one would part with it into a copy (`-IPHONE-`, D1061). Only a link that may name an
 * hour („@…”) waits for it, `LINK_RUN_WAIT_MS` at most; any other makes a file of its own.
 */
let linkRun: number | null = null
let linkRuns = 0

function linksAwait(run: Promise<unknown>): void {
  const n = ++linkRuns
  linkRun = n
  void within(run.catch(() => undefined), LINK_RUN_WAIT_MS).then(() => {
    if (linkRun !== n) return
    linkRun = null
    void links?.flush()
  })
}

function listenForLinks(host: PhoneHost, platform: Platform): void {
  if (!platform.onLink) return
  const queue = quickLinks({
    kv: platform.kv,
    ready: (link) => usePhone.getState().phase === 'ready' && !usePhone.getState().busy && host.canAddFromLink() && (linkRun == null || !link.text.includes('@')),
    save: (link) => host.addFromLink(link),
    stands: (id) => host.linkStands(id),
    saved: linkSaved,
    empty: linkEmpty
  })
  links = queue
  platform.onLink((url) => void queue.receive(url))
  usePhone.subscribe((s, was) => {
    if (s.phase !== was.phase || s.busy !== was.busy) void queue.flush()
  })
  // A folder opened later by the hub's own retry.
  host.openedOut.on(() => void queue.flush())
}

/** The copy's read gave no answer in `LOAD_WAIT_MS` (T4821): a copy maybe only slow – its failed start is not counted (D890). */
class SlowLoadError extends Error {}

/** The start failed only on a copy read too slowly (T4821) – no failure of the web app (its own update gives no verdict on it, T4525). */
export function slowStart(e: unknown): boolean {
  return e instanceof SlowLoadError
}

async function start(host: PhoneHost, platform: Platform): Promise<void> {
  const { db, files, state, dropped } = await storage(platform.kv)
  // A read of the copy that never ends fails the start (D852, T4804) – never „Uruchamianie…” for good; never counted (T4821).
  await timed(files.load(), LOAD_WAIT_MS, 'IndexedDB: kopia folderu nie wczytała się w ciągu minuty', SlowLoadError)
  useVfs(files)
  await host.load()
  if (dropped) {
    // The given-up copy's days' marks and iOS's plan (a give-up's close the reload cut off – T4732) go only now: `load` read the marks
    // first and the signature's date – the emptied plan keeps its notice (D861, T4737). Its mark goes after them: a start stopped
    // before clears the (empty) copy and forgets them again.
    await host.forgetCopy()
    // Nor is its first copy any more (D851, T4780): a first copy of the same folder chosen again is no copy gone.
    await platform.kv.remove(COPIED_KEY).catch((e: unknown) => console.warn('znak kopii folderu nie zniknął', e))
    await platform.kv.remove(COPY_GONE_KEY).catch((e: unknown) => console.warn('znak zniknięcia kopii nie zniknął', e))
    if (dropped === 'cleared') {
      await platform.kv.remove(DROP_FAILS_KEY).catch((e: unknown) => console.warn('licznik nieudanych czyszczeń kopii nie zniknął', e))
      await platform.kv.remove(DROP_COPY_KEY)
    }
  }
  const auths = authStore(platform)
  const tokens = new TokenSource(platform.tokenHttp, `${platform.authority}/token`, auths)
  // Every answer of OneDrive counted (T4803): a run the phone's storage failed after it still reached OneDrive (D868).
  const http: typeof platform.graphHttp = (req) =>
    platform.graphHttp(req).then((res) => {
      if (ctx) ctx.answers++
      return res
    })
  // Its own requests (the folders' search and choice) – nothing cuts their waits short: `SCREEN_WAIT_MAX_S` in all (TE-2, FI T687); a
  // sync's and a first copy's client (`withSleep`) – their `Sleeper`, cut short when they stop.
  const graph = new GraphClient({ http, token: () => tokens.token(), renew: () => tokens.renew(), base: platform.graphBase, maxWaitS: SCREEN_WAIT_MAX_S })
  const log = new SyncLog(platform.kv)
  await log.load()
  ctx = { host, platform, vfs: files, state, db, tokens, graph, engine: null, scheduler: null, turn: 0, openMessage: null, storage: db ? 'ok' : 'memory', log, firstRun: null, firstSleeper: null, answers: 0 }
  // A change made here goes up after a moment (the scheduler of the folder open now).
  files.onLocalChange(() => ctx?.scheduler?.kick())
  host.versionOut.on((version) => set({ version }))
  // The folder that did not open at the start opened later (the hub's own retry): its message goes.
  host.openedOut.on(() => {
    const c = need()
    const late = c.openMessage != null
    if (c.openMessage && usePhone.getState().message === c.openMessage) set({ message: null })
    c.openMessage = null
    // Opened only now: the copy that vanished, kept unsaid while the opening's message stood, is said now (D851, T4717).
    if (late) void sayCopyGone(c)
  })
  // A touch keeps the phone „used” on the foreground (T4011).
  document.addEventListener('pointerdown', () => host.touch(), { capture: true, passive: true })
  platform.onForeground((front) => void foreground(front))
  // P-37: a sign-in of a version before moved to the keychain, one left there by a removed install forgotten.
  await settleSecret(platform.kv, platform.secret)
  // D855: the network back – a first copy broken off goes on by itself.
  platform.onOnline?.(() => resumeFirstSync())
  const saved = await auths.get()
  const folder = await readFolder(platform)
  set({ account: saved?.account ?? null, clientReady: clientIdReady(platform.clientId), folder })
  if (!saved) return set({ phase: 'signin' })
  if (!folder) {
    set({ phase: 'folder' })
    void searchFolders()
    return
  }
  // A folder copied before: the app works from the mirror at once (also offline), the sync catches up. A first copy broken off
  // (no pull went through yet – P-11, D838): its screen again, finished before „Dziś”. A copy gone from the storage (D851): made again, said.
  if (await copyDone(files, state, host)) {
    if ((await copiedOf(platform)) !== folder.id) await mark(platform, COPIED_KEY, folder.id)
    // A copy made again earlier whose word was not said then (the folder did not open – T4717): said now.
    if (await openFolder(folder)) await sayCopyGone(need())
    return
  }
  if (db && !files.files().length && (await copiedOf(platform)) === folder.id) {
    console.warn('kopia folderu zniknęła z pamięci telefonu – pobieram od nowa')
    await mark(platform, COPY_GONE_KEY, folder.id)
    await platform.kv.remove(COPIED_KEY).catch((e: unknown) => console.warn('znak kopii folderu nie zniknął', e))
  }
  await runFirstSync(folder)
}

/**
 * The marks of the first copy (D851) – `rd.phone.copied`, `rd.phone.copyGone` – kept in the phone's values: one that does not write or read
 * only loses the word of a copy gone (T4800) – never a failed start (D852, whose giving up would lose the changes) nor a first copy said failed.
 */
async function mark(platform: Platform, key: string, value: string): Promise<void> {
  await platform.kv.set(key, value).catch((e: unknown) => console.warn(`znak ${key} nie zapisał się`, e))
}

async function copiedOf(platform: Platform): Promise<string | null> {
  return platform.kv.get(COPIED_KEY).catch((e: unknown) => {
    console.warn('znak kopii folderu nieczytelny', e)
    return null
  })
}

/**
 * The mirror holds the whole folder (P-11): `rd.json` there and a pull went through (`lastPull` – kept only at a pull's end; a
 * first copy broken off has none). The sync's state not readable now (also no answer in `DB_WAIT_MS` – T4804) – as before, by `rd.json`
 * alone (the folder opens).
 */
async function copyDone(files: Vfs, state: SyncPersistence, host: PhoneHost): Promise<boolean> {
  if (!host.hasFolder()) return false
  try {
    // A read that never ends is one not readable (T4804).
    return (await timed(state.get<string>('lastPull'), DB_WAIT_MS, 'IndexedDB: stan synchronizacji nie wczytał się')) != null
  } catch (e) {
    console.warn('stan synchronizacji nieczytelny – folder z lustra', e)
    return files.files().length > 0
  }
}

/** The first copy – one at a time (P-11, D855): a second ask while one runs waits for it. */
function runFirstSync(folder: PhoneFolder): Promise<boolean> {
  const c = need()
  c.firstRun ??= firstSync(folder).finally(() => {
    c.firstRun = null
  })
  return c.firstRun
}

/** D855: a first copy broken off (its screen, failed) goes on by itself – at the return to the app and when the network is back. */
function resumeFirstSync(): void {
  const s = usePhone.getState()
  if (!ctx || ctx.firstRun || s.phase !== 'first-sync' || !s.folder || s.busy) return
  if (s.sync.state !== 'offline' && s.sync.state !== 'error') return
  void runFirstSync(s.folder)
}

/**
 * The start failed (D852): said with its cause; nothing of the copy is touched. Counted (D890) – the second in a row offers
 * „Inny folder” and „Wyloguj” too; the folder chosen (`rd.phone.folder`) – the screen says its copy stays. A copy read too slowly
 * (`SlowLoadError`, T4821) is not counted – a healthy copy is never offered to be given up: „Spróbuj ponownie” alone.
 */
export async function startFailed(e: unknown): Promise<void> {
  const message = e instanceof Error ? e.message : String(e)
  const platform = boot?.platform
  const slow = e instanceof SlowLoadError
  let startFailures = slow ? 0 : 1
  let folder: PhoneFolder | null = null
  if (platform) {
    if (!slow) {
      try {
        startFailures = (Number(await platform.kv.get(START_FAILS_KEY)) || 0) + 1
        await platform.kv.set(START_FAILS_KEY, String(startFailures))
      } catch (err) {
        console.warn('licznik nieudanych startów nie zapisał się', err)
      }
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
    // Signed out: the sync's log goes with the sign-in (T4806) – „Inny folder” keeps it.
    await (ctx ? ctx.log.clear() : kv.remove(SYNC_LOG_KEY))
      .catch((e: unknown) => console.warn('dziennik synchronizacji nie zniknął', e))
      .finally(() => useSyncLog.setState({ entries: [] }))
    // The links' texts and the notices shown go with the sign-in, as `signOut`'s.
    await links?.clear()
    await clearDelivered(b.platform)
  }
  // Given up: the count of failed starts goes with the copy (a failure here only shows the screen's later buttons a start sooner).
  await kv.remove(START_FAILS_KEY).catch((e: unknown) => console.warn('licznik nieudanych startów nie wyczyścił się', e))
  location.reload()
  return true
}

/**
 * Signed out: the notices iOS showed already – the blocks' names and the folder's day, on the lock screen too – go from the lock
 * screen and the notification centre (the planned ones went with the folder's close); `CLEAR_DELIVERED_MS` at most, a refusal only
 * logged – the sign-out goes on.
 */
// adapted from FI src/mobile/phone.ts @ 8ebcf98 (signOut – clearDelivered)
function clearDelivered(platform: Platform): Promise<void> {
  return within(
    platform.notifications.clearDelivered().catch((e: unknown) => console.warn('wylogowanie: dostarczone powiadomienia nie zniknęły', e)),
    CLEAR_DELIVERED_MS
  )
}

/** A promise waited for `ms` at most (then the caller goes on – its work, if any, goes on unawaited). */
function within(p: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race([p.then(() => undefined), new Promise<void>((r) => (timer = setTimeout(r, ms)))]).finally(() => clearTimeout(timer))
}

/** A promise that fails with `message` (an `error` of it) when it has not settled in `ms`. */
function timed<T>(p: Promise<T>, ms: number, message: string, error: new (message: string) => Error = Error): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race([p, new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new error(message)), ms)))]).finally(() => clearTimeout(timer))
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
    // Back in front: the phone's storage gone before is tried again at its first write (D834).
    c.db?.retry()
    c.host.toForeground()
    // D1061: the screen shows the mirror of before the background – „Sprawdzam zmiany…” at once, until the first run after the return ended.
    const first = c.scheduler?.start()
    if (first) {
      const n = show.back()
      void first.catch(() => undefined).finally(() => show.backDone(n))
      linksAwait(first)
    }
    void c.host.check()
    searchAgain()
    // A first copy broken off goes on (D855).
    resumeFirstSync()
    // A link that came just before the app was in front, or whose save failed (D1128).
    void links?.flush()
    return
  }
  // A link still waiting for the first run goes in before the app leaves: the next return may be hours away (D1128).
  if (linkRun != null) {
    linkRun = null
    if (links?.waiting()) {
      await within(links.flush(), LINK_LEAVE_MS)
      // Back in front meanwhile: nothing to leave.
      if (turn !== c.turn) return
    }
  }
  // Going to the background: idle and the presence written, the mirror stored, the changes sent while iOS still lets the app run.
  const scheduler = c.scheduler
  try {
    await c.host.toBackground()
    // A write IndexedDB refused never keeps the changes from going up (P-3: it is tried again with the next one).
    await c.vfs.flushed().catch(() => undefined)
    // Another folder or signing out stopped this sync meanwhile: its own last run sends these (never a second over the
    // copy being cleared). The changes and the presence go up before the pull (P-13): iOS may suspend the app any moment – a pull
    // under way gives way to them (TE-5). Back in front meanwhile (a quick switch): a run as any asked for now – the front's pull
    // under way goes on.
    if (scheduler && c.scheduler === scheduler) await scheduler.syncNow(true, turn === c.turn)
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
  c.host.touchFiles = null
  c.host.historySource = null
  c.host.syncedAt = null
  // A day's logs or an attachment's file it fetches now writes nothing into the mirror after this (P-20).
  await engine?.endFetches()
  // A first copy waiting for OneDrive (`Retry-After`) ends its wait too (TE-2); the scheduler's own – `stop()`.
  c.firstSleeper?.halt()
  c.firstSleeper = null
  await scheduler?.stop()
  show.reset()
  return scheduler
}

async function startSync(folder: PhoneFolder): Promise<void> {
  const c = need()
  await stopSync()
  // Its own waits for OneDrive (`Retry-After`): cut short when it stops (TE-2, FI T574).
  const sleeper = new Sleeper()
  const engine = new SyncEngine({ vfs: c.vfs, graph: c.graph.withSleep(sleeper.sleep), state: c.state, rootId: folder.id, apply: c.host.applyExternal, computer: c.host.computerId })
  c.engine = engine
  // T4063: a day's logs older than the mirror's window, fetched before the day is read.
  c.host.fetchDayLogs = (dir) => engine.fetchDir(dir)
  // TEL5, T4265: an attachment's file fetched when it is opened.
  c.host.fetchFile = (rel) => engine.fetchFile(rel)
  // D844: what was fetched on demand stays 30 days from its last opening.
  c.host.touchFiles = (rels) => engine.touch(rels)
  // D837: the history of records on OneDrive – its names as listed, a record's versions fetched on demand.
  c.host.historySource = { names: (kind, id) => engine.historyNames(kind, id), all: () => engine.historyRecords(), fetch: (kind, id) => engine.fetchHistory(kind, id), known: () => engine.historyKnown() }
  // The sync's state read before every run until it was read once – a failed read is said and tried again by the next run
  // as any failure of a run (T4186).
  let ready: Promise<void> | null = null
  const init = (): Promise<void> =>
    (ready ??= engine.init().catch((e: unknown) => {
      ready = null
      // The phone's storage in its own words (D834: the run still sends, the bar knows it).
      if (e instanceof StorageError) throw e
      throw new Error(`Stan synchronizacji nie wczytał się: ${messageOf(e)}`)
    }))
  // The state of the status before this one: a run that ended well is a „syncing” turned „idle”.
  let was: SyncState = 'idle'
  // OneDrive's answers when the run began (T4803).
  let answersAtStart = c.answers
  const scheduler = new SyncScheduler(engine, {
    intervalMs: FRONT_ASK_EVERY_MS,
    sleeper,
    // Each run tries the phone's storage gone again (a new connection – once, `PhoneDb`), then reads the sync's state.
    beforeRun: () => {
      c.db?.retry()
      return init()
    },
    // The sync's state not read for the phone's storage: the changes made here go up all the same (D834); for anything else
    // nothing is sent on an engine whose state was never read.
    sendsUnready: (e) => e instanceof StorageError,
    // The storage gone, found by the sync's own state too (its read or write – no write of the mirror may follow, D834); every
    // error in the sync's log (P-16).
    onError: (e, rel) => {
      noteError(e, rel)
      if (storageLost(e)) c.storage = 'lost'
    },
    onStatus: (sync) => {
      // A presence silent while OneDrive cannot be reached is no absence (the folder's `oneDriveRunning`). Back only once a
      // run reached OneDrive (D868, T4652): a retry still without the connection („syncing” after „offline”) or the
      // „idle” of signing in again keep it down – the line of the connection closed by „×” never comes back meanwhile.
      // Read from the scheduler's own states – the screens' (`show`, D881) may hold a short run back.
      if (sync.state === 'syncing' && was !== 'syncing') answersAtStart = c.answers
      // A run ends when it leaves „syncing” (the storage's bar, D834).
      const ended = was === 'syncing' && sync.state !== 'syncing'
      const through = ended && sync.state === 'idle'
      // A run the phone's storage failed (D834) says nothing of the connection (T4803): reached once OneDrive answered it (its changes
      // sent), else – no request made – the connection as it was.
      const storageRun = ended && sync.state === 'error' && c.storage === 'lost'
      const reached = through || (storageRun && c.answers > answersAtStart)
      // Only a run's end says it (T4820): the statuses between the runs – a change made here (`kick`), signing in again (`resume`) – keep it.
      if (ended) c.host.online = reached || (storageRun && c.host.online)
      if (through && !sync.failed.length && sync.lastSync) c.host.syncedAt = Date.parse(sync.lastSync)
      was = sync.state
      show.feed(sync)
      // A run that went through: the sign-in works – a refusal said by the folders' search or the first copy is past (T4677).
      if (through && usePhone.getState().expired) set({ expired: false })
      showStorage(c, sync, ended)
    }
  })
  // The time of the last run that went through (the first copy just made, the folder's sync before) stays until this sync's own (T4808).
  scheduler.status = { ...scheduler.status, lastSync: usePhone.getState().sync.lastSync }
  c.engine = engine
  c.scheduler = scheduler
  // T4063: a day's logs older than the mirror's window, fetched before the day is read.
  c.host.fetchDayLogs = (dir) => engine.fetchDir(dir)
  // What the screens show goes through `show` (D881, T4808): the next short run holds this, never an older state.
  const first = init().then(
    () => {
      // Replaced meanwhile (another folder, signed out): this one never starts.
      if (c.scheduler !== scheduler) return
      show.feed({ ...scheduler.status, pending: engine.pending() })
      if (c.host.foreground) return scheduler.start()
    },
    (e: unknown) => {
      if (c.scheduler !== scheduler) return
      console.error('stan synchronizacji nie wczytał się', e)
      noteError(e)
      if (storageLost(e)) c.storage = 'lost'
      // Said, never „zsynchronizowano”; the first run reads it again (`beforeRun`) – its failure retried after a pause.
      show.note({ ...usePhone.getState().sync, state: 'error', progress: null, message: e instanceof Error ? e.message : String(e) })
      if (c.host.foreground) return scheduler.start()
    }
  )
  linksAwait(first)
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

/**
 * The folder gone from OneDrive, said on the connecting screens (the first copy – D841, T4793): their own „Inny folder”, never the phone's
 * settings they do not reach (`RootGoneError`'s own text is for the window's banner).
 */
export const ROOT_GONE_TEXT = 'Folderu danych nie ma już na OneDrive (usunięty albo przeniesiony do Kosza) – dotknij „Inny folder”.'

/** What signing out would lose (D835): the changes waiting (D873 – „1 zmiana przepadnie”, T4747), or the copy alone. */
const lostText = (pending: number): string => (pending > 0 ? changesLost(pending) : 'kopia folderu zniknie z telefonu')

/** A failure in the connecting screens' words (they reach no settings – D841). */
function messageOf(e: unknown): string {
  if (e instanceof NetworkError) return 'Brak połączenia z internetem – połącz się i spróbuj ponownie.'
  if (e instanceof AuthError || e instanceof SignInError) return e.message
  if (e instanceof RootGoneError) return ROOT_GONE_TEXT
  if (e instanceof GraphError) return `OneDrive: ${e.message}`
  return e instanceof Error ? e.message : String(e)
}

/**
 * A failure outside the scheduler's runs (the folders' search, the first copy, the choice of a folder) that says the sign-in expired: the state the
 * banner „Zaloguj ponownie” and the buttons of the connection screens read (`sync.state` „auth”, D867, T4776) – the scheduler sets it in its runs by
 * itself – and `expired` (D841), which stays until signed in again or a run goes through (T4677, T4746): a later run's „offline” never hides it.
 * Through `show` (T4797): a short run after it holds this „auth” in the line, never the state before the refusal. Returns whether it was one.
 */
function authLost(e: unknown): boolean {
  if (!isExpired(e)) return false
  show.note({ ...usePhone.getState().sync, state: 'auth', progress: null, pending: pendingChanges() })
  set({ expired: true })
  return true
}

/**
 * The sign-in works again (signed in, a search went through – T4790): an „auth” set outside the scheduler's runs (`authLost`) goes, through `show`
 * (T4797). `ownToo` – also the scheduler's own (signing in: its `resume` follows); else that one stays until signed in, and any other state of
 * the scheduler (its last run's „offline”, an error) is the line's again (T4823) – „idle” only without one or while its run is under way.
 */
function authBack(ownToo: boolean): void {
  const c = need()
  const now = usePhone.getState().sync
  const own = c.scheduler?.status
  if (now.state === 'auth' && (ownToo || own?.state !== 'auth'))
    show.note(!ownToo && own && own.state !== 'syncing' ? { ...own, pending: c.engine?.pending() ?? own.pending } : { ...now, state: 'idle', message: null })
  set({ expired: false })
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
    // Who signed in – asked with this token alone, nothing kept yet; its waits `SCREEN_WAIT_MAX_S` in all (nothing cancels them – TE-2).
    const probe = new GraphClient({ http: c.platform.graphHttp, token: async () => tokens.accessToken, renew: async () => false, base: c.platform.graphBase, maxWaitS: SCREEN_WAIT_MAX_S })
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
        message: `Zalogowano kontem ${account ?? 'innym'}, a folder „${kept.name}” jest na koncie ${before.account ?? 'poprzednim'}. Zaloguj się tamtym kontem – albo wyloguj (${lostText(pendingChanges() + linksWaiting())}).`
      })
      return false
    }
    await c.tokens.adopt(id, tokens, account, me?.id ?? null)
    // Signed in again: a refusal said outside the scheduler's runs (`authLost`, D841) goes – the scheduler's own „auth” goes in its `resume`.
    set({ account })
    authBack(true)
    c.scheduler?.resume()
    if (kept && c.host.hasFolder()) {
      set({ busy: false })
      // A first copy broken off (P-11): finished before the folder opens.
      if (!c.host.hub) await ((await copyDone(c.vfs, c.state, c.host)) ? openFolder(kept) : runFirstSync(kept))
      // Signed in again on the folder's screen (the changes that could not go up before another folder, T4194): the choice
      // goes on there, asked again once the changes had their run.
      else if (usePhone.getState().phase === 'folder') {
        set({ discard: null })
        // The search refused with the sign-in (D841): searched again now.
        if (usePhone.getState().found == null) void searchFolders()
      } else set({ phase: 'ready' })
      return true
    }
    // Signed in again on the first copy's screen (D841): the copy goes on from what it fetched (one at a time – P-11, D855).
    if (kept && usePhone.getState().phase === 'first-sync') {
      set({ busy: false })
      void runFirstSync(kept)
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

/** Each search counts (T4791): the answer of one a newer search overtook (signed in meanwhile, „Szukaj ponownie”) is not taken. */
let searchTurn = 0

/**
 * The account's folders with `rd.json` (D811): each with its name, place and devices. Found: the sign-in works – a refusal said outside the
 * scheduler's runs goes (T4790). Failed: its reason; a refusal said before stays (no network, OneDrive's error say nothing of the sign-in – T4790).
 */
export async function searchFolders(): Promise<void> {
  const c = need()
  const turn = ++searchTurn
  set({ searching: true, message: null, discard: null })
  try {
    const found = await findDataFolders(c.graph)
    if (turn !== searchTurn) return
    authBack(false)
    set({ found, searching: false })
  } catch (e) {
    if (turn !== searchTurn) return
    authLost(e)
    set({ searching: false, message: messageOf(e) })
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
      // Its first copy broken off (P-11, D838 – the folder never opened): finished first, never a half-copied mirror opened (T4801).
      if (!c.host.hub && !(await copyDone(c.vfs, c.state, c.host))) {
        set({ folder, busy: false, discard: null, back: false })
        return runFirstSync(folder)
      }
      set({ folder, busy: false, discard: null, back: false, phase: 'ready', message: readyMessage(c) })
      return c.host.hub ? true : openFolder(folder)
    }
    if (prev && idOf(prev.id) !== idOf(found.id)) {
      if (!opts.discard) {
        // The whole run asked for now (not the one under way): what was made up to this moment goes up first (T4093) – OneDrive's
        // waits `SIGN_OUT_WAIT_MS` at most.
        await syncBeforeLeaving()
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
    return runFirstSync(folder)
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
    // Its waits for OneDrive its own – cut short once a sync over the mirror stops (`stopSync`: another folder, signing out – TE-2).
    const sleeper = new Sleeper()
    c.firstSleeper = sleeper
    const engine = new SyncEngine({ vfs: c.vfs, graph: c.graph.withSleep(sleeper.sleep), state: c.state, rootId: folder.id, computer: c.host.computerId })
    await engine.init()
    const res = await engine.pull((done, total) => set({ sync: { ...IDLE, state: 'syncing', progress: { done, total } } }))
    // `rd.json` listed, but OneDrive did not give it: its own reason, not „check the folder on the computer”.
    const refused = res.failed.find((f) => f.rel === SETTINGS_FILE)
    if (!c.host.hasFolder()) throw new Error(refused ? `Nie udało się pobrać rd.json: ${refused.message}` : 'Po pobraniu w folderze nie ma pliku rd.json – sprawdź folder na komputerze.')
    // The copy went through: the sign-in works (T4677).
    set({ sync: { ...IDLE, lastSync: new Date().toISOString() }, expired: false })
    await mark(c.platform, COPIED_KEY, folder.id)
    const opened = await openFolder(folder)
    // D851: the copy that vanished is here again – said once (the possible loss of changes not sent before).
    if (opened) await sayCopyGone(c)
    return opened
  } catch (e) {
    noteError(e)
    // The sign-in refused (D841, D867, T4776): „auth” as the scheduler says it (T4182) – the screen offers „Zaloguj ponownie”, not a
    // retry that would fail the same way. A refusal said before (the folders' search) stays: no network, OneDrive's error say nothing
    // of the sign-in (T4790, T4822) – through `show`, as `authLost` (T4797).
    const expired = isExpired(e) || usePhone.getState().expired
    const message = messageOf(e)
    show.note({ ...IDLE, state: expired ? 'auth' : e instanceof NetworkError ? 'offline' : 'error', message })
    set({ message, expired })
    return false
  }
}

/**
 * D851: the copy found gone and made again is said in `message` – only once the folder is open and no other message stands
 * (T4717): its key goes only then, else it waits for the next opening (the hub's own retry, the next start).
 */
async function sayCopyGone(c: Ctx): Promise<void> {
  try {
    if ((await c.platform.kv.get(COPY_GONE_KEY)) == null || usePhone.getState().message) return
    set({ message: COPY_GONE })
    await c.platform.kv.remove(COPY_GONE_KEY)
  } catch (e) {
    console.warn('informacja o zniknięciu kopii nie została zapisana', e)
  }
}

/** Again after a failed first copy. */
export function retryFirstSync(): Promise<boolean> {
  const folder = usePhone.getState().folder
  return folder ? runFirstSync(folder) : Promise.resolve(false)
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
 * The run before the copy may go (signing out, another folder): as „Synchronizuj teraz”, its waits for OneDrive cut after
 * `SIGN_OUT_WAIT_MS` (adapted from FI src/mobile/phone.ts @ 8ebcf98 – `syncWithin`); the changes left are counted after it.
 */
async function syncBeforeLeaving(): Promise<void> {
  show.demand()
  try {
    await need().scheduler?.syncWithin(SIGN_OUT_WAIT_MS)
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
    await c.vfs.flushed().catch(() => undefined)
    await scheduler.syncNow()
    // Nothing of this sync runs once the copy is cleared (a run someone holding it asked for meanwhile ended first).
    await scheduler.stop()
  }
  // The marks of its first copy go first (T4802): a start after the app was killed mid-way never takes the cleared mirror for one iOS
  // removed (D851) – and the folder still chosen copies it anew.
  await c.platform.kv.remove(COPIED_KEY)
  await c.platform.kv.remove(COPY_GONE_KEY)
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

/** The links' texts not saved yet (D1128): signing out loses them beside `pendingChanges` – another folder takes them, another account must not. */
export const linksWaiting = (): number => links?.waiting() ?? 0

/**
 * Signed out: the account, the folder, the copy, the sync's log (T4806) and the links (D1128) gone from the phone; the app starts afresh. `lose` – the changes the question
 * said would be lost (D835): the whole run asked for now goes first, and more left after it – nothing signed out, their number
 * back to ask again (as `chooseFolder`).
 */
export async function signOut(opts: { lose?: number } = {}): Promise<number | null> {
  const c = need()
  if (opts.lose != null && c.scheduler) {
    await syncBeforeLeaving()
    const pending = pendingChanges() + linksWaiting()
    if (pending > opts.lose) return pending
  }
  await forgetMirror()
  await c.tokens.forget()
  await authStore(c.platform).set(null)
  await c.platform.kv.remove(FOLDER_KEY)
  // The sync's log names the account's files (T4806): it goes with the sign-in – another folder keeps it.
  await c.log.clear().catch((e: unknown) => console.warn('dziennik synchronizacji nie zniknął', e))
  // The links' texts too (D1128): never saved into the next account's folder.
  await links?.clear()
  await clearDelivered(c.platform)
  location.reload()
  return null
}

/**
 * A sign-out that failed (the copy not cleared, the sign-in not removed – T4742): its cause on the screen – the connecting screens' message,
 * the window's red line (T4794) –, never only in the console.
 */
export function signOutFailed(e: unknown): void {
  console.error('wylogowanie nie udało się', e)
  set({ message: `Nie udało się wylogować: ${messageOf(e)}` })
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
