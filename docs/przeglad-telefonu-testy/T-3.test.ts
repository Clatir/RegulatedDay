// Przegląd telefonu T-3 – docelowy katalog: tests/mobile/ (importy względne jak stamtąd; atrapa tests/mobile/fakeIdb.ts
// bez zmian – utratę połączenia daje Proxy na trzymanym IDBDatabase; po poprawce warto ją przenieść do fakeIdb jako lose()).
// Uruchomienie: npx vitest run tests/mobile/t3-idb-utracone.test.ts --reporter=dot
// Na fa5417cc padają oba testy:
//   1) AssertionError: zapis /rd/b.json zginął bez śladu; w bazie: ["/rd/a.json"]: expected false to be true
//   2) AssertionError: promise rejected "UnknownError: Connection to Indexed Datab…" instead of resolving
//      (IdbVfsPersistence.write src/mobile/vfs/idb.ts:46 – transakcja zawsze na this.db, bez ponownego otwarcia)
// Duplikat przyczyny FV-1 (ten sam błąd na poziomie phone.ts); tu na poziomie lustra i trwałości.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IdbVfsPersistence, PHONE_DB, openPhoneDb } from '../../src/mobile/vfs/idb'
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

afterEach(() => vi.restoreAllMocks())

describe('T-3: połączenie z IndexedDB utracone (iOS)', () => {
  it('zapis folderu po utracie połączenia trafia do bazy po ponownym otwarciu albo zostaje zgłoszony', async () => {
    const reported: unknown[] = []
    vi.spyOn(console, 'error').mockImplementation((...a) => void reported.push(a))
    vi.spyOn(console, 'warn').mockImplementation((...a) => void reported.push(a))
    const factory = new FakeIdb() as unknown as IDBFactory
    const { db, lose } = holdable(await openPhoneDb(PHONE_DB, factory))
    // As phone.ts storage(): the mirror over the one connection, no onPersistError.
    const vfs = new Vfs(new IdbVfsPersistence(db), { synced: syncedPath })
    await vfs.load()
    vfs.mkdirSync('/rd', { recursive: true })
    void vfs.writeFileSync('/rd/a.json', 'a')
    await vfs.flushed()

    lose()
    // The data folder's synchronous write (the journal, the queue, a record) – the screen takes it.
    void vfs.writeFileSync('/rd/b.json', 'b')
    await expect(vfs.flushed()).resolves.toBeUndefined()
    expect(vfs.existsSync('/rd/b.json')).toBe(true)

    // The app closed and opened again (a new connection works).
    const again = new Vfs(new IdbVfsPersistence(await openPhoneDb(PHONE_DB, factory)), { synced: syncedPath })
    await again.load()
    const kept = again.files().includes('/rd/b.json')
    expect(kept || reported.length > 0, `zapis /rd/b.json zginął bez śladu; w bazie: ${JSON.stringify(again.files())}`).toBe(true)
  })

  it('trwałość lustra sama otwiera bazę ponownie, gdy trzymane połączenie przepadło', async () => {
    const factory = new FakeIdb() as unknown as IDBFactory
    const { db, lose } = holdable(await openPhoneDb(PHONE_DB, factory))
    const persistence = new IdbVfsPersistence(db)
    lose()
    // A fresh open works (WebKit 309386 fixed, or a later moment) – the held connection does not.
    await expect(openPhoneDb(PHONE_DB, factory)).resolves.toBeTruthy()
    await expect(persistence.write([{ path: '/rd/b.json', data: new TextEncoder().encode('b'), mtimeMs: 1, dirty: 1, meta: null }], [])).resolves.toBeUndefined()
  })
})
