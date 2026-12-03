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
import { useVfs } from './node/fs'
import { MemoryPersistence, Vfs } from './vfs/vfs'
import { IdbSyncPersistence, IdbVfsPersistence, openPhoneDb } from './vfs/idb'
import { MemorySyncPersistence, type SyncPersistence } from './sync/state'
import { AuthError, GraphClient, GraphError } from './sync/graph'
import { NetworkError } from './sync/http'
import { SyncEngine, syncedPath } from './sync/engine'
import { SyncScheduler, type SyncStatus } from './sync/scheduler'
import { SignInError, TokenSource, authorizeUrl, codeFromRedirect, exchangeCode, pkce, randomString, type AuthStore, type SavedAuth } from './sync/auth'
import { clientIdReady } from './sync/config'
import { findDataFolders, type FoundFolder } from './sync/folders'
import type { PhoneHost } from './host/host'
import type { Platform } from './platform'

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
  busy: boolean
}

const AUTH_KEY = 'rd.phone.auth'
const FOLDER_KEY = 'rd.phone.folder'

const IDLE: SyncStatus = { state: 'idle', pending: 0, lastSync: null, message: null, progress: null, copies: [], failed: [] }

export const usePhone = create<PhoneState>(() => ({ phase: 'starting', account: null, clientReady: false, folder: null, found: null, searching: false, sync: IDLE, version: null, message: null, busy: false }))

interface Ctx {
  host: PhoneHost
  platform: Platform
  vfs: Vfs
  state: SyncPersistence
  tokens: TokenSource
  graph: GraphClient
  engine: SyncEngine | null
  scheduler: SyncScheduler | null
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

/** The mirror's own storage: IndexedDB, or memory when the browser refuses it (a private window). */
async function storage(): Promise<{ files: Vfs; state: SyncPersistence }> {
  try {
    const db = await openPhoneDb()
    return { files: new Vfs(new IdbVfsPersistence(db), { synced: syncedPath }), state: new IdbSyncPersistence(db) }
  } catch (e) {
    console.warn('IndexedDB niedostępne – lustro tylko w pamięci', e)
    return { files: new Vfs(new MemoryPersistence(), { synced: syncedPath }), state: new MemorySyncPersistence() }
  }
}

/** The start: the mirror, the account and the folder as they were; the folder opens from the mirror at once (also offline). */
export async function startPhone(host: PhoneHost, platform: Platform): Promise<void> {
  const { files, state } = await storage()
  await files.load()
  useVfs(files)
  await host.load()
  const auths = authStore(platform)
  const tokens = new TokenSource(platform.tokenHttp, `${platform.authority}/token`, auths)
  const graph = new GraphClient({ http: platform.graphHttp, token: () => tokens.token(), renew: () => tokens.renew(), base: platform.graphBase })
  ctx = { host, platform, vfs: files, state, tokens, graph, engine: null, scheduler: null }
  // A change made here goes up after a moment (the scheduler of the folder open now).
  files.onLocalChange(() => ctx?.scheduler?.kick())
  host.versionOut.on((version) => set({ version }))
  // A touch keeps the phone „used” on the foreground (T4011).
  document.addEventListener('pointerdown', () => host.touch(), { capture: true, passive: true })
  platform.onForeground((front) => void foreground(front))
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

/** iOS: the app in front or not (T4011). */
async function foreground(front: boolean): Promise<void> {
  const c = need()
  if (front) {
    c.host.toForeground()
    c.scheduler?.start()
    void c.host.check()
    return
  }
  // Going to the background: idle and the presence written, the mirror stored, the changes sent while iOS still lets the app run.
  try {
    await c.host.toBackground()
    await c.vfs.flushed()
    await c.scheduler?.syncNow()
  } finally {
    c.scheduler?.stop()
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

function startSync(folder: PhoneFolder): void {
  const c = need()
  c.scheduler?.stop()
  const engine = new SyncEngine({ vfs: c.vfs, graph: c.graph, state: c.state, rootId: folder.id, apply: c.host.applyExternal })
  c.engine = engine
  // T4063: a day's logs older than the mirror's window, fetched before the day is read.
  c.host.fetchDayLogs = (dir) => engine.fetchDir(dir)
  // TEL5, T4265: an attachment's file fetched when it is opened.
  c.host.fetchFile = (rel) => engine.fetchFile(rel)
  const scheduler = new SyncScheduler(engine, {
    onStatus: (sync) => {
      // A presence silent while OneDrive cannot be reached is no absence (the folder's `oneDriveRunning`).
      c.host.online = sync.state !== 'offline' && sync.state !== 'auth' && sync.state !== 'error'
      set({ sync })
    }
  })
  c.scheduler = scheduler
  void engine.init().then(() => {
    set({ sync: { ...scheduler.status, pending: engine.pending() } })
    if (c.host.foreground) scheduler.start()
  })
}

/** The folder in the mirror opened as this phone's (the window's data), the sync started. */
async function openFolder(folder: PhoneFolder): Promise<boolean> {
  const c = need()
  startSync(folder)
  const ok = await c.host.open()
  if (!ok) {
    set({ phase: 'ready', message: c.host.hub?.error ? `Folder danych nie otworzył się: ${c.host.hub.error}` : 'Folder danych nie otworzył się.' })
    return false
  }
  set({ phase: 'ready', message: null })
  return true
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
      /* the name is for the screen; the account is checked when Graph answers */
    }
    const account = me?.userPrincipalName ?? me?.mail ?? me?.displayName ?? null
    const before = await authStore(c.platform).get()
    const kept = usePhone.getState().folder
    // Signed in again with another account: the folder (its OneDrive id) and the changes waiting on the phone are the
    // first account's – kept, nothing sent to the other OneDrive.
    if (kept && before?.accountId && me?.id && me.id !== before.accountId) {
      set({
        busy: false,
        message: `Zalogowano kontem ${account ?? 'innym'}, a folder „${kept.name}” jest na koncie ${before.account ?? 'poprzednim'}. Zaloguj się tamtym kontem – albo wyloguj (kopia folderu zniknie z telefonu).`
      })
      return false
    }
    await c.tokens.adopt(id, tokens, account, me?.id ?? before?.accountId ?? null)
    set({ account })
    c.scheduler?.resume()
    if (kept && c.host.hasFolder()) {
      set({ busy: false })
      if (!c.host.hub) await openFolder(kept)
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
  set({ searching: true, message: null })
  try {
    const found = await findDataFolders(c.graph)
    set({ found, searching: false })
  } catch (e) {
    set({ searching: false, message: messageOf(e) })
  }
}

/** The folder confirmed (D811): another one before – its copy goes first; then the first copy and the folder opens. */
export async function chooseFolder(found: FoundFolder): Promise<boolean> {
  const c = need()
  set({ busy: true, message: null })
  try {
    const prev = usePhone.getState().folder
    if (prev && prev.id !== found.id) await forgetMirror()
    const folder: PhoneFolder = { id: found.id, name: found.name, path: found.path }
    await c.platform.kv.set(FOLDER_KEY, JSON.stringify(folder))
    set({ folder, busy: false })
    return firstSync(folder)
  } catch (e) {
    set({ busy: false, message: messageOf(e) })
    return false
  }
}

/** The first copy of the folder with its progress; then the app opens it. */
async function firstSync(folder: PhoneFolder): Promise<boolean> {
  const c = need()
  set({ phase: 'first-sync', message: null, sync: { ...IDLE, state: 'syncing', progress: { done: 0, total: 0 } } })
  const engine = new SyncEngine({ vfs: c.vfs, graph: c.graph, state: c.state, rootId: folder.id })
  try {
    await engine.init()
    await engine.pull((done, total) => set({ sync: { ...IDLE, state: 'syncing', progress: { done, total } } }))
    if (!c.host.hasFolder()) throw new Error('Po pobraniu w folderze nie ma pliku rd.json – sprawdź folder na komputerze.')
    set({ sync: { ...IDLE, lastSync: new Date().toISOString() } })
    return openFolder(folder)
  } catch (e) {
    set({ sync: { ...IDLE, state: e instanceof NetworkError ? 'offline' : 'error', message: messageOf(e) }, message: messageOf(e) })
    return false
  }
}

/** Again after a failed first copy. */
export function retryFirstSync(): Promise<boolean> {
  const folder = usePhone.getState().folder
  return folder ? firstSync(folder) : Promise.resolve(false)
}

export function syncNow(): Promise<void> {
  return need().scheduler?.syncNow() ?? Promise.resolve()
}

/** The copy and the sync's state forgotten (another folder; signed out). */
async function forgetMirror(): Promise<void> {
  const c = need()
  c.scheduler?.stop()
  c.scheduler = null
  c.engine = null
  c.host.fetchDayLogs = null
  c.host.fetchFile = null
  await c.host.close()
  await c.vfs.reset()
  await c.state.clear()
}

/** Changes not on OneDrive yet (signing out would lose them). */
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
  set({ phase: 'folder', message: null })
  void searchFolders()
}
