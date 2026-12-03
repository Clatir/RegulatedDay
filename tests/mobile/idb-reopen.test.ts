// P-1 (review of the phone, T-3): the connection to the phone's IndexedDB lost (iOS killed WebKit's network process – every
// transaction of the held connection fails, a new `open` works): the mirror's storage opens the database again by itself
// (`PhoneDb`) – a write of the data folder after the loss is kept; no new connection – a Polish `StorageError`.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IdbSyncPersistence, IdbVfsPersistence, PHONE_DB, PhoneDb, StorageError, openPhoneDb } from '../../src/mobile/vfs/idb'
import { Vfs } from '../../src/mobile/vfs/vfs'
import { syncedPath } from '../../src/mobile/sync/engine'
import { FakeIdb } from './fakeIdb'

const LOST = 'Connection to Indexed Database server lost. Refresh the page to try again'

/** The connection held since the start; `lose()` – every transaction on it throws (as WebKit after its network process died). */
function holdable(db: IDBDatabase): { db: IDBDatabase; lose: () => void } {
  let lost = false
  const held = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === 'transaction')
        return (...a: Parameters<IDBDatabase['transaction']>) => {
          if (lost) throw Object.assign(new Error(LOST), { name: 'UnknownError' })
          return target.transaction(...a)
        }
      const v = Reflect.get(target, prop, receiver)
      return typeof v === 'function' ? v.bind(target) : v
    }
  })
  return { db: held, lose: () => void (lost = true) }
}

const entry = (path: string) => ({ path, data: new TextEncoder().encode('b'), mtimeMs: 1, dirty: 1, meta: null })

afterEach(() => vi.restoreAllMocks())

describe('P-1 (T-3): połączenie z IndexedDB utracone (iOS)', () => {
  it('zapis folderu po utracie połączenia trafia do bazy po ponownym otwarciu', async () => {
    const factory = new FakeIdb() as unknown as IDBFactory
    const { db, lose } = holdable(await openPhoneDb(PHONE_DB, factory))
    // As phone.ts storage(): the mirror and the sync's state over one connection, opened again when lost.
    const handle = new PhoneDb(db, () => openPhoneDb(PHONE_DB, factory))
    const vfs = new Vfs(new IdbVfsPersistence(handle), { synced: syncedPath })
    const state = new IdbSyncPersistence(handle)
    await vfs.load()
    vfs.mkdirSync('/rd', { recursive: true })
    void vfs.writeFileSync('/rd/a.json', 'a')
    await vfs.flushed()

    lose()
    // The data folder's synchronous write (the journal, the queue, a record) – the screen takes it.
    void vfs.writeFileSync('/rd/b.json', 'b')
    await expect(vfs.flushed()).resolves.toBeUndefined()
    expect(vfs.existsSync('/rd/b.json')).toBe(true)
    // The sync's state goes over the new connection too.
    await state.set('deltaLink', 'https://link')

    // The app closed and opened again (a new connection works).
    const again = new Vfs(new IdbVfsPersistence(await openPhoneDb(PHONE_DB, factory)), { synced: syncedPath })
    await again.load()
    expect(again.files().sort()).toEqual(['/rd/a.json', '/rd/b.json'])
    expect(await new IdbSyncPersistence(await openPhoneDb(PHONE_DB, factory)).get('deltaLink')).toBe('https://link')
  })

  it('trwałość lustra sama otwiera bazę ponownie, gdy trzymane połączenie przepadło', async () => {
    const factory = new FakeIdb() as unknown as IDBFactory
    const { db, lose } = holdable(await openPhoneDb(PHONE_DB, factory))
    const persistence = new IdbVfsPersistence(new PhoneDb(db, () => openPhoneDb(PHONE_DB, factory)))
    lose()
    // A fresh open works (WebKit 309386 fixed, or a later moment) – the held connection does not.
    await expect(openPhoneDb(PHONE_DB, factory)).resolves.toBeTruthy()
    await expect(persistence.write([entry('/rd/b.json')], [])).resolves.toBeUndefined()
  })

  it('połączenie zamknięte przez przeglądarkę (onclose): następny zapis idzie przez nowe', async () => {
    const factory = new FakeIdb() as unknown as IDBFactory
    const { db, lose } = holdable(await openPhoneDb(PHONE_DB, factory))
    let opened = 0
    const handle = new PhoneDb(db, () => (opened++, openPhoneDb(PHONE_DB, factory)))
    lose()
    ;(db as unknown as { onclose: (() => void) | null }).onclose?.()
    await new IdbVfsPersistence(handle).write([entry('/rd/b.json')], [])
    expect(opened).toBe(1)
    expect((await new IdbVfsPersistence(await openPhoneDb(PHONE_DB, factory)).load()).map((e) => e.path)).toEqual(['/rd/b.json'])
  })

  it('nowe połączenie też nie działa albo się nie otwiera: polski StorageError („lost”), bez tekstu WebKit', async () => {
    const factory = new FakeIdb() as unknown as IDBFactory
    const first = holdable(await openPhoneDb(PHONE_DB, factory))
    const second = holdable(await openPhoneDb(PHONE_DB, factory))
    second.lose()
    first.lose()
    const write = new IdbVfsPersistence(new PhoneDb(first.db, async () => second.db)).write([entry('/rd/b.json')], [])
    await expect(write).rejects.toBeInstanceOf(StorageError)
    await expect(write).rejects.toMatchObject({ lost: true, message: expect.stringMatching(/^Pamięć telefonu/) })
    // No answer to the open within the time: lost too.
    const hanging = new PhoneDb(first.db, () => new Promise<IDBDatabase>(() => undefined), 20)
    await expect(new IdbVfsPersistence(hanging).write([entry('/rd/c.json')], [])).rejects.toMatchObject({ name: 'StorageError', lost: true })
  })

  it('nowe połączenie się nie otwiera: pamiętane – kolejne prace odmawiają od razu, bez nowej próby; retry() albo czas – jedna nowa', async () => {
    const factory = new FakeIdb() as unknown as IDBFactory
    const { db, lose } = holdable(await openPhoneDb(PHONE_DB, factory))
    let opened = 0
    let works = false
    const handle = new PhoneDb(db, () => (opened++, works ? openPhoneDb(PHONE_DB, factory) : new Promise<IDBDatabase>(() => undefined)), 20, 60_000)
    lose()
    const files = new IdbVfsPersistence(handle)
    await expect(files.write([entry('/rd/a.json')], [])).rejects.toMatchObject({ name: 'StorageError', lost: true })
    expect(opened).toBe(1)
    // Every later work of the mirror and of the sync's state: refused at once (no 5 s each – the background has ~30 s).
    await expect(files.write([entry('/rd/b.json')], [])).rejects.toMatchObject({ name: 'StorageError', lost: true })
    await expect(new IdbSyncPersistence(handle).set('deltaLink', 'x')).rejects.toMatchObject({ name: 'StorageError', lost: true })
    expect(opened).toBe(1)
    // The next run of the sync (the return to the front) tries once more – the storage works again.
    works = true
    handle.retry()
    await expect(files.write([entry('/rd/c.json')], [])).resolves.toBeUndefined()
    expect(opened).toBe(2)
    // Without `retry()`: a new try once the pause is over.
    const timed = holdable(await openPhoneDb(PHONE_DB, factory))
    let again = 0
    const later = new PhoneDb(timed.db, () => (again++, new Promise<IDBDatabase>(() => undefined)), 5, 30)
    timed.lose()
    await expect(new IdbVfsPersistence(later).write([entry('/rd/d.json')], [])).rejects.toMatchObject({ lost: true })
    await expect(new IdbVfsPersistence(later).write([entry('/rd/d.json')], [])).rejects.toMatchObject({ lost: true })
    expect(again).toBe(1)
    await new Promise((r) => setTimeout(r, 40))
    await expect(new IdbVfsPersistence(later).write([entry('/rd/d.json')], [])).rejects.toMatchObject({ lost: true })
    expect(again).toBe(2)
  })

  it('zapis przerwany bez utraty połączenia (brak miejsca): StorageError bez „lost”, bez ponownego otwierania', async () => {
    const fake = new FakeIdb()
    const factory = fake as unknown as IDBFactory
    let opened = 0
    const handle = new PhoneDb(await openPhoneDb(PHONE_DB, factory), () => (opened++, openPhoneDb(PHONE_DB, factory)))
    // WebKit's abort of a full disk carries `QuotaExceededError` (D853 – its words).
    fake.abortNext = Object.assign(new Error('quota'), { name: 'QuotaExceededError' })
    await expect(new IdbVfsPersistence(handle).write([entry('/rd/b.json')], [])).rejects.toMatchObject({ name: 'StorageError', lost: false, message: expect.stringMatching(/Brak miejsca/) })
    expect(opened).toBe(0)
  })
})
