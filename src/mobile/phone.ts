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
import { IdbSyncPersistence, IdbVfsPersistence, PhoneDb, StorageError } from './vfs/idb'
import { MemorySyncPersistence, type SyncPersistence } from './sync/state'
import { AuthError, GraphClient, GraphError, idOf } from './sync/graph'
import { NetworkError } from './sync/http'
import { SyncEngine, UnkeptPushError, syncedPath } from './sync/engine'
import { SyncScheduler, type SyncState, type SyncStatus } from './sync/scheduler'
import { SignInError, TokenSource, authorizeUrl, codeFromRedirect, exchangeCode, pkce, randomString, type AuthStore, type SavedAuth } from './sync/auth'
import { clientIdReady } from './sync/config'
import { findDataFolders, type FoundFolder } from './sync/folders'
import type { PhoneHost } from './host/host'
import type { Platform } from './platform'
import { SyncLog } from './syncLog'

export type PhonePhase = 'starting' | 'signin' | 'folder' | 'first-sync' | 'ready'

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
}

const AUTH_KEY = 'rd.phone.auth'
const FOLDER_KEY = 'rd.phone.folder'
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

export const usePhone = create<PhoneState>(() => ({ phase: 'starting', account: null, clientReady: false, folder: null, found: null, searching: false, sync: IDLE, version: null, message: null, storageBar: null, busy: false, discard: null, back: false }))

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
}

let ctx: Ctx | null = null

function need(): Ctx {
  if (!ctx) throw new Error('Telefon jeszcze się uruchamia.')
  return ctx
}

const set = (patch: Partial<PhoneState>) => usePhone.setState(patch)

function authStore(platform: Platform): AuthStore {
  return {
    get: async () => {
      const raw = await platform.kv.get(AUTH_KEY)
      try {
        return raw ? (JSON.parse(raw) as SavedAuth) : null
      } catch {
        return null
      }
    },
    set: async (a) => {
      if (a) await platform.kv.set(AUTH_KEY, JSON.stringify(a))
      else await platform.kv.remove(AUTH_KEY)
    }
  }
}

/**
 * The mirror's own storage: IndexedDB over one connection opened again when iOS takes it away (`PhoneDb`, P-1), or memory
 * when the browser refuses it (a private window) – said like a lost storage (D834).
 */
async function storage(): Promise<{ db: PhoneDb | null; files: Vfs; state: SyncPersistence }> {
  try {
    const db = await PhoneDb.open()
    askPersistent()
    return { db, files: new Vfs(new IdbVfsPersistence(db), { synced: syncedPath, onPersistError: storageFailed }), state: new IdbSyncPersistence(db) }
  } catch (e) {
    console.warn('IndexedDB niedostępne – lustro tylko w pamięci', e)
    return { db: null, files: new Vfs(new MemoryPersistence(), { synced: syncedPath }), state: new MemorySyncPersistence() }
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
  const bar = c.storage !== 'ok' && sync.pending === 0 ? STORAGE_RESTART : null
  if (usePhone.getState().storageBar !== bar) set({ storageBar: bar })
}

/** The start: the mirror, the account and the folder as they were; the folder opens from the mirror at once (also offline). */
export async function startPhone(host: PhoneHost, platform: Platform): Promise<void> {
  const { db, files, state } = await storage()
  await files.load()
  useVfs(files)
  await host.load()
  const auths = authStore(platform)
  const tokens = new TokenSource(platform.tokenHttp, `${platform.authority}/token`, auths)
  const graph = new GraphClient({ http: platform.graphHttp, token: () => tokens.token(), renew: () => tokens.renew(), base: platform.graphBase })
  const log = new SyncLog(platform.kv)
  await log.load()
  ctx = { host, platform, vfs: files, state, db, tokens, graph, engine: null, scheduler: null, turn: 0, openMessage: null, storage: db ? 'ok' : 'memory', log, firstRun: null }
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
  // D855: the network back – a first copy broken off goes on by itself.
  platform.onOnline?.(() => resumeFirstSync())
  const saved = await auths.get()
  const folder = await readFolder(platform)
  set({ account: saved?.account ?? null, clientReady: clientIdReady(platform.clientId), folder })
  // The storage did not open: said at once (nothing waits yet – D834), the app works from memory and OneDrive.
  if (!db) set({ storageBar: STORAGE_RESTART })
  if (!saved) return set({ phase: 'signin' })
  if (!folder) {
    set({ phase: 'folder' })
    void searchFolders()
    return
  }
  // A folder copied before: the app works from the mirror at once (also offline), the sync catches up. A first copy broken off
  // (no pull went through yet – P-11, D838): its screen again, finished before „Dziś”. A copy gone from the storage (D851): made again, said.
  if (await copyDone(files, state, host)) {
    if ((await platform.kv.get(COPIED_KEY)) !== folder.id) await platform.kv.set(COPIED_KEY, folder.id)
    // A copy made again earlier whose word was not said then (the folder did not open – T4717): said now.
    if (await openFolder(folder)) await sayCopyGone(need())
    return
  }
  if (db && !files.files().length && (await platform.kv.get(COPIED_KEY)) === folder.id) {
    console.warn('kopia folderu zniknęła z pamięci telefonu – pobieram od nowa')
    await platform.kv.set(COPY_GONE_KEY, folder.id)
    await platform.kv.remove(COPIED_KEY)
  }
  await runFirstSync(folder)
}

/**
 * The mirror holds the whole folder (P-11): `rd.json` there and a pull went through (`lastPull` – kept only at a pull's end; a
 * first copy broken off has none). The sync's state not readable now – as before, by `rd.json` alone (the folder opens).
 */
async function copyDone(files: Vfs, state: SyncPersistence, host: PhoneHost): Promise<boolean> {
  if (!host.hasFolder()) return false
  try {
    return (await state.get<string>('lastPull')) != null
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

/** iOS: the app in front or not (T4011). */
async function foreground(front: boolean): Promise<void> {
  const c = need()
  const turn = ++c.turn
  if (front) {
    // Back in front: the phone's storage gone before is tried again at its first write (D834).
    c.db?.retry()
    c.host.toForeground()
    c.scheduler?.start()
    void c.host.check()
    // A first copy broken off goes on (D855).
    resumeFirstSync()
    return
  }
  // Going to the background: idle and the presence written, the mirror stored, the changes sent while iOS still lets the app run.
  const scheduler = c.scheduler
  try {
    await c.host.toBackground()
    // A write IndexedDB refused never keeps the changes from going up (P-3: it is tried again with the next one).
    await c.vfs.flushed().catch(() => undefined)
    // Another folder or signing out stopped this sync meanwhile: its own last run sends these (never a second over the
    // copy being cleared). The changes and the presence go up before the pull (P-13): iOS may suspend the app any moment.
    if (scheduler && c.scheduler === scheduler) await scheduler.syncNow(true, true)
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
  c.scheduler = null
  c.engine = null
  c.host.fetchDayLogs = null
  c.host.fetchFile = null
  c.host.touchFiles = null
  c.host.historySource = null
  await scheduler?.stop()
  return scheduler
}

async function startSync(folder: PhoneFolder): Promise<void> {
  const c = need()
  await stopSync()
  const engine = new SyncEngine({ vfs: c.vfs, graph: c.graph, state: c.state, rootId: folder.id, apply: c.host.applyExternal, computer: c.host.computerId })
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
  // The line's state before its update: a run ends when it leaves „syncing”.
  let was: SyncState = 'idle'
  const scheduler = new SyncScheduler(engine, {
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
      const ended = was === 'syncing' && sync.state !== 'syncing'
      was = sync.state
      // A presence silent while OneDrive cannot be reached is no absence (the folder's `oneDriveRunning`).
      c.host.online = sync.state !== 'offline' && sync.state !== 'auth' && sync.state !== 'error'
      set({ sync })
      showStorage(c, sync, ended)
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
      noteError(e)
      if (storageLost(e)) c.storage = 'lost'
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

function messageOf(e: unknown): string {
  if (e instanceof NetworkError) return 'Brak połączenia z internetem – połącz się i spróbuj ponownie.'
  if (e instanceof AuthError || e instanceof SignInError) return e.message
  if (e instanceof GraphError) return `OneDrive: ${e.message}`
  return e instanceof Error ? e.message : String(e)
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
    const before = await authStore(c.platform).get()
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
        message: `Zalogowano kontem ${account ?? 'innym'}, a folder „${kept.name}” jest na koncie ${before.account ?? 'poprzednim'}. Zaloguj się tamtym kontem – albo wyloguj (kopia folderu zniknie z telefonu).`
      })
      return false
    }
    await c.tokens.adopt(id, tokens, account, me?.id ?? null)
    set({ account })
    c.scheduler?.resume()
    if (kept && c.host.hasFolder()) {
      set({ busy: false })
      // A first copy broken off (P-11): finished before the folder opens.
      if (!c.host.hub) await ((await copyDone(c.vfs, c.state, c.host)) ? openFolder(kept) : runFirstSync(kept))
      // Signed in again on the folder's screen (the changes that could not go up before another folder, T4194): the choice
      // goes on there, asked again once the changes had their run.
      else if (usePhone.getState().phase === 'folder') set({ discard: null })
      else set({ phase: 'ready' })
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
    set({ found, searching: false })
  } catch (e) {
    set({ searching: false, message: messageOf(e) })
  }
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
    return runFirstSync(folder)
  } catch (e) {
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
    const engine = new SyncEngine({ vfs: c.vfs, graph: c.graph, state: c.state, rootId: folder.id, computer: c.host.computerId })
    await engine.init()
    const res = await engine.pull((done, total) => set({ sync: { ...IDLE, state: 'syncing', progress: { done, total } } }))
    // `rd.json` listed, but OneDrive did not give it: its own reason, not „check the folder on the computer”.
    const refused = res.failed.find((f) => f.rel === SETTINGS_FILE)
    if (!c.host.hasFolder()) throw new Error(refused ? `Nie udało się pobrać rd.json: ${refused.message}` : 'Po pobraniu w folderze nie ma pliku rd.json – sprawdź folder na komputerze.')
    set({ sync: { ...IDLE, lastSync: new Date().toISOString() } })
    await c.platform.kv.set(COPIED_KEY, folder.id)
    const opened = await openFolder(folder)
    // D851: the copy that vanished is here again – said once (the possible loss of changes not sent before).
    if (opened) await sayCopyGone(c)
    return opened
  } catch (e) {
    noteError(e)
    set({ sync: { ...IDLE, state: e instanceof NetworkError ? 'offline' : 'error', message: messageOf(e) }, message: messageOf(e) })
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

export function syncNow(): Promise<void> {
  return need().scheduler?.syncNow() ?? Promise.resolve()
}

/**
 * The copy and the sync's state forgotten (another folder; signed out). The sync's run in progress ends first (nothing
 * of it lands in the cleared mirror); the folder closes (the phone's presence „closed”), and that and the last changes go
 * up in one more run before the copy goes (T4179).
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
  await c.vfs.reset()
  await c.state.clear()
  await c.platform.kv.remove(COPIED_KEY)
  await c.platform.kv.remove(COPY_GONE_KEY)
}

/**
 * Changes not on OneDrive yet (signing out, another folder would lose them) – the sync engine's one count, the same the sync's
 * line shows (T4365). The phone's own file of presence (`.presence/`) is not one – it is written again at every opening (a touch writes it
 * any moment, T4192); the day's first presence, a line of its log, is (D825, T4044).
 */
export function pendingChanges(): number {
  return need().engine?.pending() ?? 0
}

/** Signed out: the account, the folder and the copy gone from the phone; the app starts afresh. */
export async function signOut(): Promise<void> {
  const c = need()
  await forgetMirror()
  c.tokens.forget()
  await authStore(c.platform).set(null)
  await c.platform.kv.remove(FOLDER_KEY)
  location.reload()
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
