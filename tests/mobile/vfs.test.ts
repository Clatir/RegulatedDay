// adapted from FI tests/mobile/vfs.test.ts @ adfd8dd
// The phone's mirror of the data folder (T4000): the file system of `vfs/vfs.ts` behind `node:fs` and `node:fs/promises`
// (also the synchronous calls of the journal and the queue), kept in IndexedDB; SHA-1 and paths as in Node.
import { createHash as nodeHash } from 'crypto'
import nodePath from 'path'
import { beforeEach, describe, expect, it } from 'vitest'
import { promises as fsp, appendFileSync, closeSync, existsSync, fstatSync, fsyncSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, useVfs, writeFileSync, writeSync } from '../../src/mobile/node/fs'
import * as fsPromises from '../../src/mobile/node/fsPromises'
import { createHash, randomBytes, sha1Hex } from '../../src/mobile/node/crypto'
import * as path from '../../src/mobile/node/path'
import * as unsupported from '../../src/mobile/node/unsupported'
import { IdbSyncPersistence, IdbVfsPersistence, PHONE_DB, deletePhoneDb, openPhoneDb } from '../../src/mobile/vfs/idb'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { writeFileAtomic, sha1 } from '../../src/main/datastore/atomic'
import { nodeFs } from '../../src/main/data/fsio'
import { nodeAttachmentFiles } from '../../src/main/data/attachments'
import { FakeIdb } from './fakeIdb'

const ROOT = '/rd'
const text = (b: Uint8Array | null | undefined) => (b ? new TextDecoder().decode(b) : null)
const bytes = (s: string) => new TextEncoder().encode(s)

let persistence: MemoryPersistence
let vfs: Vfs

beforeEach(async () => {
  persistence = new MemoryPersistence()
  vfs = new Vfs(persistence, { synced: (p) => p.startsWith(`${ROOT}/`) })
  await vfs.load()
  useVfs(vfs)
})

describe('lustro folderu na telefonie: system plików', () => {
  it('katalogi, zapis, odczyt, lista i błędy jak w systemie', async () => {
    await expect(vfs.stat('/rd')).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(vfs.writeFile('/rd/a.json', '{}')).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await vfs.mkdir('/rd/days/2026', { recursive: true })).toBe('/rd')
    expect(await vfs.mkdir('/rd/days', { recursive: true })).toBeUndefined()
    await vfs.writeFile('/rd/rd.json', '{"a":1}')
    await vfs.writeFile('/rd/days/2026/x.json', 'ą')
    expect((await vfs.stat('/rd')).isDirectory()).toBe(true)
    const st = await vfs.stat('/rd/days/2026/x.json')
    expect(st.isFile()).toBe(true)
    expect(st.size).toBe(2)
    expect(await vfs.readdir('/rd')).toEqual(['days', 'rd.json'])
    const entries = await vfs.readdirEntries('/rd')
    expect(entries.map((e) => [e.name, e.isFile()])).toEqual([
      ['days', false],
      ['rd.json', true]
    ])
    await expect(vfs.readdir('/rd/rd.json')).rejects.toMatchObject({ code: 'ENOTDIR' })
    await expect(vfs.readdir('/rd/nie-ma')).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(vfs.mkdir('/rd/days')).rejects.toMatchObject({ code: 'EEXIST' })
    await expect(vfs.mkdir('/rd/rd.json/x', { recursive: true })).rejects.toMatchObject({ code: 'ENOTDIR' })
    await expect(vfs.rm('/rd/days')).rejects.toMatchObject({ code: 'EISDIR' })
    await expect(vfs.rm('/rd/nie-ma.json')).rejects.toMatchObject({ code: 'ENOENT' })
    await vfs.rm('/rd/nie-ma.json', { force: true })
    expect(text(await vfs.readFile('/rd/days/2026/x.json'))).toBe('ą')
  })

  it('czas pliku rośnie przy każdym zapisie, nawet w tej samej milisekundzie', async () => {
    await vfs.mkdir('/rd', { recursive: true })
    const times = new Set<number>()
    for (let i = 0; i < 20; i++) {
      await vfs.writeFile('/rd/a.json', 'x')
      times.add((await vfs.stat('/rd/a.json')).mtimeMs)
    }
    expect(times.size).toBe(20)
  })

  it('zmiana tutaj czeka na wysłanie; usunięcie pliku z OneDrive zostawia nagrobek, plik tymczasowy nigdy nie trafia do bazy', async () => {
    await vfs.mkdir('/rd', { recursive: true })
    const changes: string[] = []
    vfs.onLocalChange((c) => changes.push(`${c.removed ? '-' : '+'}${c.path}`))
    await vfs.writeFile('/rd/.a.json.tmp-1234', 'x')
    await vfs.rename('/rd/.a.json.tmp-1234', '/rd/a.json')
    await vfs.flushed()
    expect(changes).toEqual(['+/rd/a.json'])
    expect([...persistence.entries.keys()]).toEqual(['/rd/a.json'])
    expect(vfs.dirtyEntries().map((e) => e.path)).toEqual(['/rd/a.json'])
    // Never on OneDrive: removed here, nothing to send.
    await vfs.rm('/rd/a.json')
    expect(vfs.dirtyEntries()).toEqual([])
    // On OneDrive: a tombstone until the removal is sent.
    await vfs.applyRemote('/rd/b.json', bytes('b'), { id: 'B', eTag: 'e1', cTag: 'c1' })
    expect(vfs.dirtyEntries()).toEqual([])
    await vfs.rm('/rd/b.json')
    const [tomb] = vfs.dirtyEntries()
    expect(tomb).toMatchObject({ path: '/rd/b.json', data: null, meta: { id: 'B' } })
    await expect(vfs.stat('/rd/b.json')).rejects.toMatchObject({ code: 'ENOENT' })
    await vfs.markSynced('/rd/b.json', tomb!.dirty, null)
    expect(vfs.get('/rd/b.json')).toBeUndefined()
  })

  it('stan telefonu poza folderem danych zapisuje się w bazie, ale nigdy nie czeka na wysłanie', async () => {
    await vfs.mkdir('/state/rd', { recursive: true })
    const changes: string[] = []
    vfs.onLocalChange((c) => changes.push(c.path))
    await vfs.writeFile('/state/rd/queue.v1.json', '{}')
    await vfs.flushed()
    expect(changes).toEqual([])
    expect(vfs.dirtyEntries()).toEqual([])
    expect(persistence.entries.has('/state/rd/queue.v1.json')).toBe(true)
  })

  it('wysłana zmiana traci znak, chyba że plik zmienił się w trakcie wysyłania', async () => {
    await vfs.mkdir('/rd', { recursive: true })
    await vfs.writeFile('/rd/a.json', '1')
    const first = vfs.get('/rd/a.json')!.dirty
    await vfs.writeFile('/rd/a.json', '2')
    await vfs.markSynced('/rd/a.json', first, { id: 'A', eTag: 'e1', cTag: 'c1' })
    expect(vfs.get('/rd/a.json')).toMatchObject({ meta: { eTag: 'e1' } })
    expect(vfs.get('/rd/a.json')!.dirty).toBeGreaterThan(first)
    await vfs.markSynced('/rd/a.json', vfs.get('/rd/a.json')!.dirty, { id: 'A', eTag: 'e2', cTag: 'c2' })
    expect(vfs.dirtyEntries()).toEqual([])
  })

  it('stan zostaje między uruchomieniami, razem ze znakami do wysłania', async () => {
    await vfs.mkdir('/rd/requests', { recursive: true })
    await vfs.writeFile('/rd/requests/g.json', 'g')
    await vfs.applyRemote('/rd/rd.json', bytes('{}'), { id: 'F', eTag: 'e', cTag: 'c' })
    await vfs.flushed()
    const again = new Vfs(persistence, { synced: (p) => p.startsWith(`${ROOT}/`) })
    await again.load()
    expect(again.files().sort()).toEqual(['/rd/rd.json', '/rd/requests/g.json'])
    expect(again.dirtyEntries().map((e) => e.path)).toEqual(['/rd/requests/g.json'])
    expect(await again.readdir('/rd')).toEqual(['rd.json', 'requests'])
    // The order of the changes goes on from where it was.
    await again.writeFile('/rd/requests/h.json', 'h')
    expect(again.get('/rd/requests/h.json')!.dirty).toBeGreaterThan(again.get('/rd/requests/g.json')!.dirty)
  })

  it('nieudany zapis w bazie: zapis asynchroniczny dostaje błąd, synchroniczny idzie do onPersistError; kolejne zapisy działają', async () => {
    const failed: unknown[] = []
    vfs = new Vfs(persistence, { synced: (p) => p.startsWith(`${ROOT}/`), onPersistError: (e) => failed.push(e) })
    await vfs.mkdir('/rd', { recursive: true })
    persistence.failNext = new Error('QuotaExceededError')
    await expect(vfs.writeFile('/rd/a.json', '1')).rejects.toThrow('QuotaExceededError')
    persistence.failNext = new Error('QuotaExceededError 2')
    void vfs.appendFileSync('/rd/log.jsonl', 'x\n')
    await vfs.flushed()
    expect(failed.map(String)).toEqual(['Error: QuotaExceededError', 'Error: QuotaExceededError 2'])
    await vfs.writeFile('/rd/b.json', '2')
    await vfs.flushed()
    expect(persistence.entries.has('/rd/b.json')).toBe(true)
  })

  it('wyjątek w onPersistError nie zatrzymuje dalszych zapisów do bazy', async () => {
    vfs = new Vfs(persistence, {
      synced: (p) => p.startsWith(`${ROOT}/`),
      onPersistError: () => {
        throw new Error('handler')
      }
    })
    await vfs.mkdir('/rd', { recursive: true })
    persistence.failNext = new Error('QuotaExceededError')
    void vfs.appendFileSync('/rd/log.jsonl', 'x\n')
    await vfs.flushed()
    await vfs.writeFile('/rd/b.json', '2')
    await vfs.flushed()
    expect(persistence.entries.has('/rd/b.json')).toBe(true)
  })

  it('zmiana nazwy katalogu na siebie nic nie zmienia; do własnego podkatalogu – EINVAL; brak źródła – ENOENT', async () => {
    await vfs.mkdir('/rd/a', { recursive: true })
    await vfs.writeFile('/rd/a/x.json', '1')
    await vfs.flushed()
    const dirty = vfs.get('/rd/a/x.json')!.dirty
    await vfs.rename('/rd/a', '/rd/a')
    await vfs.rename('/rd/a/', '/rd/a')
    expect(text(await vfs.readFile('/rd/a/x.json'))).toBe('1')
    expect(vfs.get('/rd/a/x.json')!.dirty).toBe(dirty)
    await expect(vfs.rename('/rd/a', '/rd/a/b')).rejects.toMatchObject({ code: 'EINVAL' })
    expect(vfs.files()).toEqual(['/rd/a/x.json'])
    expect(existsSync('/rd/a/b')).toBe(false)
    await expect(vfs.rename('/rd/nie-ma', '/rd/nie-ma')).rejects.toMatchObject({ code: 'ENOENT' })
    await vfs.rename('/rd/a', '/rd/c')
    expect(vfs.files()).toEqual(['/rd/c/x.json'])
  })

  it('przeniesienia z OneDrive naraz (zamiana nazw, łańcuch): najpierw wszystkie źródła, potem cele – treść i znaczniki idą za plikiem, także po ponownym wczytaniu (przegląd TEL2, runda 2)', async () => {
    const meta = (id: string) => ({ id, eTag: `"${id}"`, cTag: null })
    await vfs.applyRemote('/rd/a.json', bytes('A'), meta('ia'))
    await vfs.applyRemote('/rd/b.json', bytes('B'), meta('ib'))
    await vfs.applyRemote('/rd/c.json', bytes('C'), meta('ic'))
    await vfs.moveEntries([
      { from: '/rd/a.json', to: '/rd/b.json' },
      { from: '/rd/b.json', to: '/rd/a.json' },
      { from: '/rd/c.json', to: '/rd/s/d.json' }
    ])
    expect(text(vfs.get('/rd/a.json')!.data)).toBe('B')
    expect(vfs.get('/rd/a.json')!.meta!.id).toBe('ib')
    expect(text(vfs.get('/rd/b.json')!.data)).toBe('A')
    expect(vfs.get('/rd/c.json')).toBeUndefined()
    expect(readdirSync('/rd/s')).toEqual(['d.json'])
    await vfs.flushed()
    const again = new Vfs(persistence)
    await again.load()
    expect(text(again.get('/rd/a.json')!.data)).toBe('B')
    expect(text(again.get('/rd/b.json')!.data)).toBe('A')
    expect(text(again.get('/rd/s/d.json')!.data)).toBe('C')
    expect(again.get('/rd/c.json')).toBeUndefined()
  })

  it('zmiana tutaj połączona z wersją z OneDrive (keepJoined): nowy znacznik do wysłania, wcześniejsze wysłanie go nie zdejmuje', async () => {
    await vfs.mkdir('/rd/log', { recursive: true })
    await vfs.writeFile('/rd/log/p.jsonl', 'a\n')
    const sent = vfs.get('/rd/log/p.jsonl')!.dirty
    await vfs.keepJoined('/rd/log/p.jsonl', bytes('a\nb\n'), { id: 'ip', eTag: '"2"', cTag: null })
    await vfs.markSynced('/rd/log/p.jsonl', sent, { id: 'ip', eTag: '"3"', cTag: null })
    expect(vfs.get('/rd/log/p.jsonl')!.dirty).toBeGreaterThan(sent)
    expect(text(vfs.get('/rd/log/p.jsonl')!.data)).toBe('a\nb\n')
  })
})

describe('telefon: node:fs i node:fs/promises nad lustrem', () => {
  it('dziennik: openSync „a”, writeSync, fsyncSync, closeSync, appendFileSync, ostatni bajt przez readSync', () => {
    expect(existsSync('/state')).toBe(false)
    expect(mkdirSync('/state/rd', { recursive: true })).toBe('/state')
    const journal = '/state/rd/journal.v1.jsonl'
    expect(existsSync(journal)).toBe(false)
    const fd = openSync(journal, 'a')
    expect(writeSync(fd, '{"n":0}\n')).toBe(8)
    fsyncSync(fd)
    closeSync(fd)
    appendFileSync(journal, '{"n":1}')
    expect(readFileSync(journal, 'utf8')).toBe('{"n":0}\n{"n":1}')
    // The last line cut by a power-off (`EventLog.open`): its last byte read through a file descriptor.
    const r = openSync(journal, 'r')
    const size = fstatSync(r).size
    const last = Buffer.alloc(1)
    expect(readSync(r, last, 0, 1, size - 1)).toBe(1)
    expect(last[0]).toBe('}'.charCodeAt(0))
    closeSync(r)
    expect(() => writeSync(r, 'x')).toThrow(/EBADF/)
    expect(() => openSync('/state/rd/nie-ma.json', 'r')).toThrow(/ENOENT/)
    expect(() => openSync('/state/brak/x.json', 'a')).toThrow(/ENOENT/)
  })

  it('kolejka: plik tymczasowy „w”, zmiana nazwy na miejsce; readdirSync, statSync, writeFileSync, rmSync, unlinkSync', () => {
    mkdirSync('/state/rd', { recursive: true })
    const tmp = '/state/rd/queue.v1.json.tmp-1'
    const fd = openSync(tmp, 'w')
    writeSync(fd, '{"entries":')
    writeSync(fd, '[]}')
    closeSync(fd)
    renameSync(tmp, '/state/rd/queue.v1.json')
    expect(existsSync(tmp)).toBe(false)
    expect(readFileSync('/state/rd/queue.v1.json', 'utf8')).toBe('{"entries":[]}')
    // 'w' empties a file that is there.
    closeSync(openSync('/state/rd/queue.v1.json', 'w'))
    expect(statSync('/state/rd/queue.v1.json').size).toBe(0)
    writeFileSync('/state/rd/life.json', '{}')
    expect(readdirSync('/state/rd')).toEqual(['life.json', 'queue.v1.json'])
    expect((readdirSync('/state', { withFileTypes: true }) as Array<{ name: string; isDirectory(): boolean }>).map((d) => [d.name, d.isDirectory()])).toEqual([['rd', true]])
    unlinkSync('/state/rd/life.json')
    rmSync('/state/rd/queue.v1.json', { force: true })
    rmSync('/state/rd/nie-ma.json', { force: true })
    expect(readdirSync('/state/rd')).toEqual([])
    // Bytes without an encoding are Node's Buffer (the data folder reads them with toString('utf8')).
    writeFileSync('/state/rd/b.json', 'ż')
    const b = readFileSync('/state/rd/b.json')
    expect(Buffer.isBuffer(b)).toBe(true)
    expect(b.toString('utf8')).toBe('ż')
  })

  it('obietnice: appendFile, readFile, readdir z typami, rm, rename, copyFile, access, open „w” i „r+”; node:fs/promises to samo', async () => {
    await fsp.mkdir('/rd/log/2026/2026-10-21', { recursive: true })
    const log = '/rd/log/2026/2026-10-21/iphone-abc123.jsonl'
    await fsp.appendFile(log, 'a\n', 'utf8')
    await fsPromises.appendFile(log, 'b\n')
    expect(await fsp.readFile(log, 'utf8')).toBe('a\nb\n')
    expect(((await fsp.readFile(log)) as Buffer).toString('utf8')).toBe('a\nb\n')
    const listed = (await fsPromises.readdir('/rd/log/2026', { withFileTypes: true })) as Array<{ name: string; isDirectory(): boolean }>
    expect(listed.map((d) => [d.name, d.isDirectory()])).toEqual([['2026-10-21', true]])
    await fsp.copyFile(log, '/rd/copy.jsonl')
    await fsp.rename('/rd/copy.jsonl', '/rd/moved.jsonl')
    await fsp.access('/rd/moved.jsonl')
    await expect(fsp.access('/rd/copy.jsonl')).rejects.toMatchObject({ code: 'ENOENT' })
    await fsPromises.rm('/rd/moved.jsonl', { force: true })
    expect((await fsPromises.stat(log)).size).toBe(4)
    const h = await fsp.open('/rd/x.json', 'w')
    await h.writeFile('{"x":')
    await h.write('1}')
    await h.sync()
    await h.close()
    expect(await fsp.readFile('/rd/x.json', 'utf8')).toBe('{"x":1}')
    const probe = await fsp.open('/rd/x.json', 'r+')
    await expect(probe.writeFile('y')).rejects.toMatchObject({ code: 'EBADF' })
    await probe.close()
    await expect(fsp.open('/rd/nie-ma.json', 'r')).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('realpath i rmdir (załączniki: realInside i sprzątanie po przerwanym kopiowaniu, przywracanie kopii)', async () => {
    await fsp.mkdir('/rd/attachments/a1', { recursive: true })
    await fsp.writeFile('/rd/attachments/a1/x.jpg', 'j')
    expect(await fsp.realpath('/rd/attachments/./a1/../a1/x.jpg')).toBe('/rd/attachments/a1/x.jpg')
    expect(await fsPromises.realpath('/rd/attachments/a1')).toBe('/rd/attachments/a1')
    await expect(fsp.realpath('/rd/nie-ma')).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await nodeAttachmentFiles.realInside('/rd', 'a1', 'x.jpg')).toBe('/rd/attachments/a1/x.jpg')
    expect(await nodeAttachmentFiles.realInside('/rd', 'a1', 'brak.jpg')).toBe('missing')
    await expect(fsp.rmdir('/rd/attachments/a1')).rejects.toMatchObject({ code: 'ENOTEMPTY' })
    await expect(fsp.rmdir('/rd/attachments/a1/x.jpg')).rejects.toMatchObject({ code: 'ENOTDIR' })
    await fsp.rm('/rd/attachments/a1/x.jpg')
    await fsPromises.rmdir('/rd/attachments/a1')
    expect(existsSync('/rd/attachments/a1')).toBe(false)
    expect(existsSync('/rd/attachments')).toBe(true)
    await expect(fsp.rmdir('/rd/attachments/a1')).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('zapis atomowy i DataFs komputera bez zmian: plik tymczasowy znika, czytanie, lista, dopisywanie, usunięcie', async () => {
    await writeFileAtomic('/rd/requests/r1.json', '{"id":"r1"}')
    expect(vfs.files()).toEqual(['/rd/requests/r1.json'])
    expect(sha1('{"id":"r1"}')).toBe(nodeHash('sha1').update('{"id":"r1"}').digest('hex'))
    expect((await nodeFs.read('/rd/requests/r1.json'))!.toString('utf8')).toBe('{"id":"r1"}')
    expect(await nodeFs.read('/rd/requests/nie-ma.json')).toBeNull()
    expect(await nodeFs.list('/rd')).toEqual([{ name: 'requests', dir: true }])
    expect(await nodeFs.list('/rd/nie-ma')).toEqual([])
    await nodeFs.append('/rd/log/2026/2026-10-21/pca.jsonl', 'x\n')
    expect((await nodeFs.stat('/rd/log/2026/2026-10-21/pca.jsonl'))!.size).toBe(2)
    await nodeFs.remove('/rd/requests/r1.json')
    expect(await nodeFs.stat('/rd/requests/r1.json')).toBeNull()
  })

  it('bez lustra każde wywołanie mówi „nie ma”; strumienie, obserwacja, kopie zapasowe i programy – „nie działa na telefonie”', async () => {
    useVfs(null)
    await expect(fsp.stat('/rd')).rejects.toMatchObject({ code: 'ENOENT' })
    expect(existsSync('/rd')).toBe(false)
    expect(() => unsupported.deflateRawSync()).toThrow('zlib nie działa na telefonie – kopie zapasowe robi komputer.')
    expect(() => unsupported.crc32()).toThrow(/nie działa na telefonie/)
    expect(() => unsupported.execFile()).toThrow('child_process nie działa na telefonie – kopie zapasowe robi komputer.')
    expect(() => unsupported.pipeline()).toThrow(/stream/)
    expect(() => new unsupported.Readable()).toThrow(/stream/)
    const fs = await import('../../src/mobile/node/fs')
    expect(() => fs.createReadStream()).toThrow(/nie działa na telefonie/)
    expect(() => fs.watch()).toThrow(/nie działa na telefonie/)
  })
})

describe('lustro w IndexedDB („rd-phone”)', () => {
  it('pliki ze znakami i metadanymi, foldery OneDrive i małe wartości przetrwają ponowne otwarcie bazy', async () => {
    const factory = new FakeIdb()
    const db = await openPhoneDb(PHONE_DB, factory as unknown as IDBFactory)
    expect(factory.names()).toEqual(['rd-phone'])
    const files = new IdbVfsPersistence(db)
    const store = new Vfs(files, { synced: (p) => p.startsWith(`${ROOT}/`) })
    await store.load()
    await store.mkdir('/rd', { recursive: true })
    await store.writeFile('/rd/a.json', 'a')
    await store.applyRemote('/rd/b.json', bytes('b'), { id: 'B', eTag: 'e', cTag: 'c' })
    await store.writeFile('/rd/c.json', 'c')
    await store.rm('/rd/c.json')
    await store.flushed()
    const sync = new IdbSyncPersistence(db)
    await sync.saveFolders([{ id: 'F1', name: 'days', parentId: 'ROOT' }], [])
    await sync.set('deltaLink', 'https://link')

    const db2 = await openPhoneDb(PHONE_DB, factory as unknown as IDBFactory)
    const again = new Vfs(new IdbVfsPersistence(db2))
    await again.load()
    expect(again.files().sort()).toEqual(['/rd/a.json', '/rd/b.json'])
    expect(again.get('/rd/b.json')).toMatchObject({ dirty: 0, meta: { id: 'B', eTag: 'e' } })
    expect(again.get('/rd/a.json')!.dirty).toBeGreaterThan(0)
    const sync2 = new IdbSyncPersistence(db2)
    expect(await sync2.loadFolders()).toEqual([{ id: 'F1', name: 'days', parentId: 'ROOT' }])
    expect(await sync2.get('deltaLink')).toBe('https://link')
    await sync2.set('deltaLink', undefined)
    expect(await sync2.get('deltaLink')).toBeUndefined()
    await sync2.clear()
    expect(await sync2.loadFolders()).toEqual([])
    await again.reset()
    expect(await new IdbVfsPersistence(db2).load()).toEqual([])
  })

  it('usuwanie bazy „zablokowane” (inne połączenie jeszcze się zamyka): czeka na koniec, nie pada od razu (T4741)', async () => {
    const factory = new FakeIdb()
    await openPhoneDb(PHONE_DB, factory as unknown as IDBFactory)
    factory.blockDelete = true
    await expect(deletePhoneDb(PHONE_DB, factory as unknown as IDBFactory)).resolves.toBeUndefined()
    expect(factory.names()).toEqual([])
  })

  it('przerwany zapis (brak miejsca) odrzuca obietnicę zapisu', async () => {
    const factory = new FakeIdb()
    const db = await openPhoneDb(PHONE_DB, factory as unknown as IDBFactory)
    // WebKit's abort of a full disk carries `QuotaExceededError` (D853 – its words).
    factory.abortNext = Object.assign(new Error('quota'), { name: 'QuotaExceededError' })
    await expect(new IdbVfsPersistence(db).write([{ path: '/rd/a.json', data: bytes('a'), mtimeMs: 1, dirty: 1, meta: null }], [])).rejects.toThrow(/Brak miejsca/)
  })
})

describe('telefon: skrót SHA-1, losowe bajty i ścieżki jak w Node', () => {
  it('SHA-1 jak node:crypto', () => {
    const samples = ['', 'a', 'abc', 'ą ę ó ł', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'y'.repeat(1000)]
    for (const s of samples) expect(sha1Hex(bytes(s))).toBe(nodeHash('sha1').update(s).digest('hex'))
    for (const s of samples) expect(createHash('sha1').update(s).digest('hex')).toBe(nodeHash('sha1').update(s).digest('hex'))
    const big = new Uint8Array(100_000).map((_, i) => (i * 31) % 256)
    expect(sha1Hex(big)).toBe(nodeHash('sha1').update(big).digest('hex'))
    expect(() => createHash('md5')).toThrow(/Nieobsługiwany/)
  })

  it('randomBytes jako Buffer (nazwy plików tymczasowych i wersji historii)', () => {
    expect(randomBytes(4).toString('hex')).toMatch(/^[0-9a-f]{8}$/)
    expect(randomBytes(4).toString('hex')).not.toBe(randomBytes(4).toString('hex'))
  })

  it('ścieżki POSIX jak node:path', () => {
    const cases: string[][] = [['/rd', 'days', '2026'], ['/rd/', '../x'], ['a', 'b/../c'], ['/a/b/', ''], ['/']]
    for (const c of cases) expect(path.join(...c)).toBe(nodePath.posix.join(...c))
    for (const p of ['/rd/a.json', '/rd/', 'a', '/', 'a/b/c.json', '/a//b']) {
      expect(path.dirname(p)).toBe(nodePath.posix.dirname(p))
      expect(path.basename(p)).toBe(nodePath.posix.basename(p))
      expect(path.extname(p)).toBe(nodePath.posix.extname(p))
      expect(path.normalize(p)).toBe(nodePath.posix.normalize(p))
    }
    expect(path.resolve('/rd', 'a/../b')).toBe(nodePath.posix.resolve('/rd', 'a/../b'))
    expect(path.relative('/rd', '/rd/days/2026/x.json')).toBe('days/2026/x.json')
    expect(path.relative('/rd/a', '/rd/b/c')).toBe(nodePath.posix.relative('/rd/a', '/rd/b/c'))
    expect(path.isAbsolute('/rd')).toBe(true)
    expect(path.sep).toBe('/')
  })
})
