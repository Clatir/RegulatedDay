// Review of TELN1 group 2 (P-12, P-13) and D885: a record moved or removed on a computer while the phone changed or removed it.
// The push before the pull (the background, a pull that failed) finds the file by its id, not by its path: moved within the
// data folder – the change (or the removal) goes over it there; moved out of the data folder or into the recycle bin – the
// phone's change never brings it back: kept as a copy `-IPHONE-` in the data folder, with a word to the user (D885).
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const MOVED = 'requests/archiwum/r1.json'
const COPY = 'requests/r1-IPHONE-20261021T101500.json'
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine

const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}
const copiesHere = () =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .filter((p) => p.includes('-IPHONE-'))

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  drive.put('Inne/x.json', '{}')
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => NOW })
  await engine.init()
  await engine.pull()
})

describe('wysłanie przed pobraniem: plik przeniesiony w folderze danych', () => {
  it('usunięcie z telefonu idzie na przeniesiony plik – nie wraca', async () => {
    await vfs.rm(absOf(REQ))
    drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/${MOVED}`)
    await engine.push()
    expect(drive.read(`${FOLDER}/${MOVED}`)).toBeNull()
    await engine.pull()
    await engine.push()
    expect(local(MOVED)).toBeNull()
    expect(local(REQ)).toBeNull()
    expect(engine.pending()).toBe(0)
  })

  it('zmiana z telefonu idzie na przeniesiony plik (po pobraniu w tym samym przebiegu) – bez kopii, bez pliku pod starą ścieżką', async () => {
    await vfs.writeFile(absOf(REQ), record('telefon'))
    drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/${MOVED}`)
    // The background's run: push, pull, push (P-13).
    const first = await engine.push()
    const pulled = await engine.pull()
    const second = await engine.push()
    expect([...first.copies, ...pulled.copies, ...second.copies]).toEqual([])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(drive.read(`${FOLDER}/${MOVED}`)).toBe(record('telefon'))
    expect(local(MOVED)).toBe(record('telefon'))
    expect(engine.pending()).toBe(0)
  })
})

describe('D885: rekord przeniesiony poza folder danych albo do kosza, zmieniony na telefonie', () => {
  for (const [how, away] of [
    ['przeniesiony poza folder danych', () => drive.rename(`${FOLDER}/${REQ}`, 'Inne/r1.json')],
    ['usunięty do kosza', () => drive.remove(`${FOLDER}/${REQ}`)]
  ] as const) {
    it(`${how}, wysłanie przed pobraniem: nie wraca – zmiana zostaje kopią -IPHONE- z komunikatem`, async () => {
      await vfs.writeFile(absOf(REQ), record('telefon'))
      away()
      const res = await engine.push()
      expect(res.left).toEqual([{ rel: REQ, copy: COPY }])
      expect(local(REQ)).toBeNull()
      expect(local(COPY)).toBe(record('telefon'))
      await engine.pull()
      await engine.push()
      expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
      expect(drive.read(`${FOLDER}/${COPY}`)).toBe(record('telefon'))
      expect(copiesHere()).toEqual([COPY])
    })
  }

  it('usunięty do kosza, najpierw pobranie (zwykły przebieg): nie wraca – kopia -IPHONE- z komunikatem', async () => {
    await vfs.writeFile(absOf(REQ), record('telefon'))
    drive.remove(`${FOLDER}/${REQ}`)
    const pulled = await engine.pull()
    expect(pulled.left).toEqual([{ rel: REQ, copy: COPY }])
    await engine.push()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(drive.read(`${FOLDER}/${COPY}`)).toBe(record('telefon'))
  })

  it('usunięty tutaj, a przeniesiony poza folder na komputerze: usunięcie zostaje (nic nie wraca, plik poza folderem nietknięty)', async () => {
    await vfs.rm(absOf(REQ))
    drive.rename(`${FOLDER}/${REQ}`, 'Inne/r1.json')
    const res = await engine.push()
    expect(res.left).toEqual([])
    expect(engine.pending()).toBe(0)
    expect(drive.read('Inne/r1.json')).toBe(record('a'))
    await engine.pull()
    expect(local(REQ)).toBeNull()
  })
})
