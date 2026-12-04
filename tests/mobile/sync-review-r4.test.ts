// Review of TELN1 group 3, round 3 (e2b43c7b..20681b22): the sync engine and the phone's database. A pull that fails after its
// state was written keeps in memory what was written; a phone's copy whose record's folder a computer removed goes to the record's
// history, never making the folder again (D897); a touch at the end of a write of the times of opening is not lost; the toast of
// a run says both copies and versions kept in the history; the lists of versions are read from IndexedDB by their prefix only.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient, idOf } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { leftText } from '../../src/mobile/sync/scheduler'
import { IdbSyncPersistence, openPhoneDb } from '../../src/mobile/vfs/idb'
import { FakeDrive } from './fakeGraph'
import { FakeIdb } from './fakeIdb'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const COPY = 'requests/r1-IPHONE-20261021T101500.json'
const NOW = placeLogical(DAY, 10 * 60 + 15)
/** A version kept by this phone in the record's history (`<time>_conflict_<rand>.json`). */
const KEPT = /^\.history\/request\/r1\/\d{8}T\d{9}Z_conflict_[0-9a-f]{4}\.json$/
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string

async function engineFor(): Promise<SyncEngine> {
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
  return engine
}

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  drive.put(`${FOLDER}/.history/request/r1/20261021T060000000Z_edit_aa11.json`, '{}')
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
  rootId = drive.find(FOLDER)!.id
})

const phoneCopies = () =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .filter((p) => p.includes('-IPHONE-'))

describe('pkt 2: pobranie pada po zapisie stanu', () => {
  it('T4726: lista wersji i drzewo folderów zapisane, potem błąd – pamięć jak zapisany stan (nie sprzed pobrania)', async () => {
    const engine = await engineFor()
    await engine.pull()
    drive.put(`${FOLDER}/.history/request/r1/20261021T090000000Z_edit_bb22.json`, '{}')
    drive.put(`${FOLDER}/requests/archiwum/r9.json`, record('b'))
    const set = state.set.bind(state)
    state.set = async (k, v) => {
      if (k === 'lastPull') throw new Error('zapis stanu')
      return set(k, v)
    }
    await expect(engine.pull()).rejects.toThrow('zapis stanu')
    const saved = (await engineFor()).historyNames('request', 'r1')
    expect(saved).toEqual(['20261021T060000000Z_edit_aa11.json', '20261021T090000000Z_edit_bb22.json'])
    expect(engine.historyNames('request', 'r1')).toEqual(saved)
    const archive = idOf(drive.find(`${FOLDER}/requests/archiwum`)!.id)
    expect(state.folders.has(archive)).toBe(true)
    expect((engine as unknown as { folders: Map<string, unknown> }).folders.has(archive)).toBe(true)
  })

  it('T4726: błąd przed zapisem stanu – pamięć wraca sprzed pobrania (T4712)', async () => {
    const engine = await engineFor()
    await engine.pull()
    drive.put(`${FOLDER}/.history/request/r1/20261021T090000000Z_edit_bb22.json`, '{}')
    state.setMany = async () => {
      throw new Error('zapis listy')
    }
    await expect(engine.pull()).rejects.toThrow('zapis listy')
    expect(engine.historyNames('request', 'r1')).toEqual(['20261021T060000000Z_edit_aa11.json'])
  })
})

describe('pkt 4 (D897): kopia telefonu, której folder zniknął przed wysłaniem', () => {
  it('T4728: kopia -IPHONE- czeka na wysłanie, komputer usuwa folder rekordu – zmiana w historii rekordu, folder nie wraca', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon'))
    drive.remove(`${FOLDER}/${REQ}`)
    const pulled = await engine.pull()
    expect(pulled.left).toEqual([{ rel: REQ, copy: COPY }])
    // The computer removes the record's folder before this phone's push.
    drive.remove(`${FOLDER}/requests`)
    const pushed = await engine.push()
    expect(drive.find(`${FOLDER}/requests`)).toBeFalsy()
    expect(phoneCopies()).toEqual([])
    expect(pushed.sent).toBe(0)
    expect(pushed.left).toHaveLength(1)
    expect(pushed.left[0]).toMatchObject({ rel: REQ, history: true })
    expect(pushed.left[0]!.copy).toMatch(KEPT)
    await engine.push()
    expect(drive.find(`${FOLDER}/requests`)).toBeFalsy()
    expect(JSON.parse(drive.read(`${FOLDER}/${pushed.left[0]!.copy}`)!)).toMatchObject({ reason: 'conflict', record: { schema: 1, id: 'r1', note: 'telefon' } })
    expect(drive.files(FOLDER).filter((p) => p.includes('-IPHONE-'))).toEqual([])
    expect(engine.pending()).toBe(0)
  })

  it('folder jest – kopia idzie obok rekordu jak dotąd; nowy plik bez folderu (nowy dzień) – folder powstaje', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon'))
    drive.remove(`${FOLDER}/${REQ}`)
    await engine.pull()
    await engine.push()
    expect(drive.read(`${FOLDER}/${COPY}`)).toBe(record('telefon'))
    const day = paths.day('2027-01-04')
    await vfs.mkdir(absOf('days/2027'), { recursive: true })
    await vfs.writeFile(absOf(day), '{"schema":1}\n')
    await engine.push()
    expect(drive.read(`${FOLDER}/${day}`)).toBe('{"schema":1}\n')
  })
})

describe('pkt 5: czasy otwarcia plików na żądanie', () => {
  it('T4729: dotknięcie w chwili, gdy zapis czasów otwarcia się kończy – zapisane (nie ginie w przerwie)', async () => {
    // The touch laid at every depth of the microtasks after the write's answer: one of them is the gap between the end of the
    // writing loop and the moment the write counts as done.
    for (let depth = 0; depth < 8; depth++) {
      state = new MemorySyncPersistence()
      const engine = await engineFor()
      const set = state.set.bind(state)
      let armed = true
      state.set = (k, v) => {
        const p = set(k, v)
        if (k === 'opened' && armed) {
          armed = false
          let chain: Promise<unknown> = p
          for (let i = 0; i < depth; i++) chain = chain.then(() => undefined)
          void chain.then(() => engine.touch(['attachments/b/foto.jpg']))
        }
        return p
      }
      engine.touch(['attachments/a/foto.jpg'])
      for (let i = 0; i < 50; i++) await Promise.resolve()
      expect(Object.keys((await state.get<Record<string, number>>('opened')) ?? {}).sort(), `głębokość ${depth}`).toEqual(['attachments/a/foto.jpg', 'attachments/b/foto.jpg'])
    }
  })
})

describe('pkt 7: komunikat przebiegu o rekordach, które zniknęły', () => {
  it('T4751: kopie i wersje w historii razem – komunikat mówi o obu', () => {
    const text = leftText([
      { rel: REQ, copy: COPY },
      { rel: 'days/2026/2026-10-21.json', copy: '.history/day/2026-10-21/20261021T101500000Z_conflict_ab12.json', history: true },
      { rel: 'days/2026/2026-10-22.json', copy: '.history/day/2026-10-22/20261021T101500000Z_conflict_cd34.json', history: true }
    ])!
    expect(text).toContain(`kopia ${COPY}`)
    expect(text).toContain('days/2026/2026-10-21.json zniknął z folderu danych na komputerze razem ze swoim folderem')
    expect(text).toContain('zmiana z telefonu jest w Historii rekordu (i 1 więcej)')
    // One kind only: as before.
    expect(leftText([{ rel: REQ, copy: COPY }])).toBe(`${REQ} zniknął z folderu danych na komputerze (przeniesiony albo usunięty) – zmiana z telefonu została jako kopia ${COPY}.`)
  })
})

describe('pkt 8: listy wersji z IndexedDB po prefiksie', () => {
  it('T4752: `getUnder` czyta tylko klucze z prefiksem (zakres kluczy), nie cały magazyn', async () => {
    const idb = new FakeIdb()
    const db = await openPhoneDb('rd-test', idb as unknown as IDBFactory)
    const sync = new IdbSyncPersistence(db)
    await sync.setMany([
      ['deltaLink', 'x'],
      ['historyIndex/request/r1', { a: '1.json' }],
      ['historyIndex/request/r2', { b: '2.json' }],
      ['historyListed', true],
      ['opened', { 'attachments/a/foto.jpg': 1 }]
    ])
    idb.rowsRead = 0
    const got = await sync.getUnder<Record<string, string>>('historyIndex/')
    expect([...got.keys()].sort()).toEqual(['historyIndex/request/r1', 'historyIndex/request/r2'])
    expect(got.get('historyIndex/request/r2')).toEqual({ b: '2.json' })
    // Two rows by their keys and two by their values – none of the other keys.
    expect(idb.rowsRead).toBe(4)
  })
})
