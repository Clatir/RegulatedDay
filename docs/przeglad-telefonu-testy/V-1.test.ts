// Docelowo: tests/mobile/ (np. tests/mobile/phone-storage.test.ts – prawdziwy phone.ts, idb.ts i atrapa OneDrive)
// Uruchomienie: npx vitest run tests/mobile/phone-storage.test.ts --reporter=dot
// Na fa5417cc padają oba przypadki:
//   1) AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be '{"schema":1,"id":"r1","note":"rano"}\n'
//      (przebieg pada na odczycie linku delty, push nie rusza; linia: „Connection to Indexed Database server lost.
//       Refresh the page to try again”)
//   2) AssertionError: expected [ …(2) ] to include '{"schema":1,"id":"r1","note":"rano"}\n'
//      (zmiany nie ma ani w IndexedDB, ani na OneDrive – następny start ją gubi)
// Kontrola: ten sam test bez `dead = true` przechodzi (różnica wyłącznie w utracie połączenia).
// Przegląd V-1: proces sieciowy WebKit (IndexedDB) zabity, gdy aplikacja była w tle (WebKit 277615 → 309386).
// Review V-1: WebKit's network process (IndexedDB) killed while the app was in the background – every later transaction of
// the connection opened at the start fails with „UnknownError: Connection to Indexed Database server lost”. A change made
// after the return to the front must still reach OneDrive (the mirror in memory has it) – and not live only in memory.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import type * as PhoneModule from '../../src/mobile/phone'
import type * as FsModule from '../../src/mobile/node/fs'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { IdbVfsPersistence, openPhoneDb } from '../../src/mobile/vfs/idb'
import { FakeDrive } from './fakeGraph'
import { FakeIdb } from './fakeIdb'

const A = 'Dokumenty/Regulated Day'
const B = 'Archiwum/RD stary'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'
const REQ = paths.record('request', 'r1')
const LOST = 'Connection to Indexed Database server lost. Refresh the page to try again'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let fs: typeof FsModule
let host: PhoneHost
let front: (f: boolean) => void
let fake: FakeIdb
let dead: boolean

const presence = (computer: string, state: string, at: number) => JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state, seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })
const lost = () => Object.assign(new Error(LOST), { name: 'UnknownError' })

/** A transaction of the connection whose server is gone: its requests and itself fail as WebKit's do. */
function deadTx(): unknown {
  const req = () => {
    const q: Record<string, unknown> = { result: undefined, error: null, onsuccess: null, onerror: null }
    setTimeout(() => {
      q.error = lost()
      ;(q.onerror as (() => void) | null)?.()
    }, 0)
    return q
  }
  const store = { put: req, delete: req, clear: req, get: req, getAll: req }
  const tx: Record<string, unknown> = { error: null, oncomplete: null, onerror: null, onabort: null, objectStore: () => store }
  setTimeout(() => {
    tx.error = lost()
    ;(tx.onerror as (() => void) | null)?.()
    ;(tx.onabort as (() => void) | null)?.()
  }, 0)
  return tx
}

/** The fake IndexedDB whose connections die once `dead` is set (a new `open` after it works – the fix of WebKit 309386). */
function killableIdb(): IDBFactory {
  return {
    open(name: string, version: number) {
      const r = fake.open(name, version) as unknown as Record<string | symbol, unknown>
      const wrap = (db: Record<string, unknown>) => {
        const born = dead
        return {
          get objectStoreNames() {
            return db.objectStoreNames
          },
          createObjectStore: (...a: unknown[]) => (db.createObjectStore as (...x: unknown[]) => unknown)(...a),
          transaction: (names: unknown, mode: unknown) => (dead && !born ? deadTx() : (db.transaction as (n: unknown, m: unknown) => unknown)(names, mode))
        }
      }
      let wrapped: unknown = null
      return new Proxy(r, {
        get(t, p) {
          if (p === 'result' && t.result) return (wrapped ??= wrap(t.result as Record<string, unknown>))
          return t[p]
        },
        set(t, p, v) {
          t[p] = v
          return true
        }
      })
    }
  } as unknown as IDBFactory
}

function platform(): Platform {
  return {
    native: false,
    version: '1.48.0',
    kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
    notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted', permission: async () => true },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    graphHttp: drive.http,
    tokenHttp: drive.http,
    graphBase: drive.base,
    authority: drive.base,
    signIn: async (url) => `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(new URL(url).searchParams.get('state') ?? '')}`,
    onForeground: (cb) => {
      front = cb
    },
    clientId: CLIENT
  }
}

const state = () => phone.usePhone.getState()
const settled = () => vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined }
  ;(globalThis as { location?: unknown }).location = { reload: vi.fn() }
  fake = new FakeIdb()
  dead = false
  ;(globalThis as { indexedDB?: unknown }).indexedDB = killableIdb()
  kv = new Map()
  drive = new FakeDrive()
  const at = Date.now() - 3 * 3_600_000
  for (const folder of [A, B]) {
    drive.put(`${folder}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    drive.put(`${folder}/.presence/pca.json`, presence('pca', 'idle', at))
  }
  drive.put(`${A}/${REQ}`, `${JSON.stringify({ schema: 1, id: 'r1', note: 'a' })}\n`)
  phone = await import('../../src/mobile/phone')
  fs = await import('../../src/mobile/node/fs')
  const { PhoneHost } = await import('../../src/mobile/host/host')
  const { DataService } = await import('../../src/main/data/service')
  host = new PhoneHost({
    version: '1.48.0',
    kv: platform().kv,
    notifications: platform().notifications,
    openUrl: async () => undefined,
    start: (o: ServiceOptions) => DataService.start({ ...o, timers: { set: () => 0, clear: () => undefined } }),
    log: () => undefined,
    newId: () => PHONE
  })
}, 60_000)

afterEach(async () => {
  front?.(false)
  await new Promise((r) => setTimeout(r, 50))
  vi.useRealTimers()
  vi.restoreAllMocks()
  delete (globalThis as { indexedDB?: unknown }).indexedDB
})

it('V-1: IndexedDB connection lost in the background – a change made after the return still goes to OneDrive and the line says it in Polish', async () => {
  await phone.startPhone(host, platform())
  expect(await phone.signIn()).toBe(true)
  await vi.waitFor(() => expect(state().found?.length).toBe(2))
  expect(await phone.chooseFolder(state().found!.find((f) => f.path === A)!)).toBe(true)
  await settled()
  // The mirror really lives in IndexedDB (no fallback to memory).
  expect(fake.names()).toContain('rd-phone')

  // The night in the background: iOS kills WebKit's network process – the connection opened at the start is gone.
  front(false)
  await vi.waitFor(() => expect(state().sync.state).toBe('idle'))
  dead = true
  front(true)

  // The morning: a change made here (the data folder's synchronous write).
  const changed = `${JSON.stringify({ schema: 1, id: 'r1', note: 'rano' })}\n`
  fs.writeFileSync(`/rd/${REQ}`, changed)
  await phone.syncNow()
  await phone.syncNow()

  const status = state().sync
  // On fa5417cc: the run fails at the delta link's read – the push never starts; the line shows WebKit's English text.
  expect(drive.read(`${A}/${REQ}`)).toBe(changed)
  expect(status.message ?? '').not.toContain('Refresh the page')
})

it('V-1: after the connection is lost, a change made here is neither in IndexedDB nor on OneDrive – the next start loses it', async () => {
  await phone.startPhone(host, platform())
  expect(await phone.signIn()).toBe(true)
  await vi.waitFor(() => expect(state().found?.length).toBe(2))
  expect(await phone.chooseFolder(state().found!.find((f) => f.path === A)!)).toBe(true)
  await settled()
  front(false)
  await vi.waitFor(() => expect(state().sync.state).toBe('idle'))
  dead = true
  front(true)

  const changed = `${JSON.stringify({ schema: 1, id: 'r1', note: 'rano' })}\n`
  fs.writeFileSync(`/rd/${REQ}`, changed)
  await phone.syncNow()
  await vi.waitFor(() => expect(state().sync.state).not.toBe('syncing'))

  // iOS ends the app; the next start opens a new connection (a new network process) and reads what was kept.
  const fresh = await openPhoneDb('rd-phone', killableIdb())
  const kept = (await new IdbVfsPersistence(fresh).load()).find((e) => e.path === `/rd/${REQ}`)
  const inDb = kept?.data ? new TextDecoder().decode(kept.data) : null
  const onDrive = drive.read(`${A}/${REQ}`)
  // The change survives in at least one place (IndexedDB or OneDrive).
  expect([inDb, onDrive]).toContain(changed)
})
