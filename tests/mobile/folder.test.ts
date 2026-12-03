// The proof of TEL2 (D800, D804, T4000–T4002): the data folder of the computers (`DataFolder` with its journal, queue,
// logs, records and presence) runs unchanged over the phone's mirror of OneDrive – opened and checked, an edit through the
// queue goes up with the version it replaces, a day a computer wrote comes in and the folder sees it, a record changed on
// both sides leaves the phone's version as a copy `-IPHONE-` the computers join.
import { beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { readLogText, eventLine } from '@shared/data/logText'
import { classify, paths } from '@shared/data/paths'
import type { AnyEvent } from '@shared/model/events'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const PHONE = 'iphone-abc123'
/** The phone's own state of the folder (journal, queue): in the mirror's database, outside the data folder – never synced. */
const STATE = '/state/rd'
const REQ = paths.record('request', 'r1')
const dec = new TextDecoder()

let drive: FakeDrive
let vfs: Vfs
let persistence: MemoryPersistence
let engine: SyncEngine
let now: number

const pcEvent = (n: number, at: number, k = 'observe.alive'): AnyEvent => ({ id: `pca-${n}`, c: 'pca', n, t: at, l: at, v: 1, day: DAY, dom: 'meta', k, at }) as unknown as AnyEvent

const pcPresence = (at: number) => JSON.stringify({ format: 1, computer: 'pca', name: 'PC A', appVersion: '1.47.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: 'pca', settled: true, lastEvents: {}, writtenAt: at })

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  drive = new FakeDrive()
  const at = placeLogical(DAY, 9 * 60)
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/.presence/pca.json`, pcPresence(at - 3 * 3_600_000))
  drive.put(`${FOLDER}/${REQ}`, JSON.stringify({ schema: 1, id: 'r1', note: 'a' }))
  drive.put(`${FOLDER}/${paths.day(DAY)}`, JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [] }))
  drive.put(`${FOLDER}/${paths.log(DAY, 'pca')}`, eventLine(pcEvent(0, at)))
  drive.put(`${FOLDER}/${paths.log('2026-06-01', 'pca')}`, eventLine(pcEvent(0, placeLogical('2026-06-01', 600))))
  drive.put(`${FOLDER}/${paths.grades('2026', 'pca')}`, '{"day":"2026-10-01"}\n')
  drive.put(`${FOLDER}/.history/.removed/20261020T100000Z_ab12cd34.json`, '{}')
  drive.put(`${FOLDER}/.history/request/r1/20261020T100000Z_edit_ab.json`, '{}')
  drive.put(`${FOLDER}/backups/daily/2026-10-20.zip`, 'zip')
  drive.put(`${FOLDER}/attachments/a1.json`, JSON.stringify({ schema: 1, id: 'a1' }))
  drive.put(`${FOLDER}/attachments/a1/zdjecie.jpg`, 'jpeg')
  persistence = new MemoryPersistence()
  vfs = new Vfs(persistence, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
  await engine.init()
})

/** The folder opened on the phone as the phone's data folder (`device: 'phone'`, T4010). */
function open(): Promise<DataFolder> {
  return DataFolder.open({
    fs: nodeFs,
    dataDir: MIRROR,
    stateDir: STATE,
    computer: PHONE,
    device: 'phone',
    computerName: 'iPhone',
    appVersion: '1.48.0',
    clock: { wall: () => now, mono: () => now },
    holidays: marketDay,
    oneDriveRunning: () => true
  })
}

const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}
const onDrive = (rel: string) => drive.read(`${FOLDER}/${rel}`)
const events = (text: string | null) => readLogText(text ?? '').events

describe('telefon: folder danych komputera nad lustrem OneDrive', () => {
  it('pierwsza kopia: rekordy, logi z 98 dni, oceny, obecność i notatki usunięć – bez kopii, reszty historii, starszych logów i plików załączników', async () => {
    await engine.pull()
    const files = vfs
      .files()
      .map((p) => p.slice(MIRROR.length + 1))
      .sort()
    expect(files).toEqual(['.history/.removed/20261020T100000Z_ab12cd34.json', '.presence/pca.json', 'attachments/a1.json', paths.day(DAY), paths.grades('2026', 'pca'), paths.log(DAY, 'pca'), 'rd.json', REQ].sort())
  })

  it('DataFolder.open i check() na lustrze: dziennik w stanie telefonu, obecność i własny log idą na OneDrive w całości', async () => {
    await engine.pull()
    const folder = await open()
    const r = await folder.check()
    expect(r.problems).toEqual([])
    // The phone writes no observation of its own (T4015, D809) – an event of the phone's goes through the journal.
    expect((await folder.readDay(DAY)).events.some((e) => e.c === PHONE)).toBe(false)
    folder.append({ day: DAY, dom: 'meta', k: 'observe.alive', at: now })
    await folder.check()
    // The journal lives in the phone's state – never a file to upload.
    expect(vfs.get(`${STATE}/journal.v1.jsonl`)?.data?.length).toBeGreaterThan(0)
    expect(vfs.dirtyEntries().every((e) => e.path.startsWith(`${MIRROR}/`))).toBe(true)
    // The computer's day is read from the mirror.
    const day = await folder.readDay(DAY)
    expect(day.complete).toBe(true)
    expect(day.events.some((e) => e.c === 'pca')).toBe(true)
    expect(day.events.some((e) => e.c === PHONE && e.k === 'observe.alive')).toBe(true)

    await engine.push()
    // The version for PCs before the phone never a release's (T4443); its own field holds it.
    expect(JSON.parse(onDrive(paths.presence(PHONE))!)).toMatchObject({ computer: PHONE, device: 'phone', name: 'iPhone', appVersion: '1.48.0+iphone', phoneVersion: '1.48.0', versions: [] })
    const first = events(onDrive(paths.log(DAY, PHONE)))
    expect(first.map((e) => e.k)).toContain('observe.alive')

    // More events: the whole file goes again (Graph does not append), over the version there.
    now += 61_000
    folder.append({ day: DAY, dom: 'meta', k: 'observe.alive', at: now })
    await folder.check()
    await engine.push()
    const second = events(onDrive(paths.log(DAY, PHONE)))
    expect(second.length).toBeGreaterThan(first.length)
    expect(second.map((e) => e.id)).toEqual(events(local(paths.log(DAY, PHONE))).map((e) => e.id))
    expect(engine.pending()).toBe(0)
    await folder.close()
  })

  it('edycja przez kolejkę zapisuje plik w lustrze, a synchronizacja wysyła go na OneDrive', async () => {
    await engine.pull()
    const folder = await open()
    const [out] = await folder.edit([{ rel: REQ, edits: [{ path: ['note'], base: 'a', value: 'z telefonu' }] }])
    expect(out!.status).toBe('applied')
    expect(JSON.parse(local(REQ)!)).toMatchObject({ note: 'z telefonu' })
    expect(vfs.dirtyEntries().map((e) => e.path)).toContain(absOf(REQ))
    await engine.push()
    expect(JSON.parse(onDrive(REQ)!)).toMatchObject({ note: 'z telefonu' })
    // Its echo in the next delta is the version just sent: nothing is downloaded.
    drive.log.length = 0
    await engine.pull()
    expect(drive.log.filter((l) => l.includes('__download'))).toEqual([])
    await folder.close()
  })

  it('dzień i log zapisane przez komputer trafiają do lustra, a DataFolder je widzi', async () => {
    await engine.pull()
    const folder = await open()
    await folder.check()
    expect((await folder.dayFile(DAY))?.blocks).toEqual([])
    const at = placeLogical(DAY, 9 * 60 + 30)
    drive.put(`${FOLDER}/${paths.day(DAY)}`, JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [{ id: 'w', categoryId: 'inne', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user', recorder: 'pca' }] }))
    drive.put(`${FOLDER}/${paths.log(DAY, 'pca')}`, eventLine(pcEvent(0, placeLogical(DAY, 9 * 60))) + eventLine(pcEvent(1, at)))
    drive.put(`${FOLDER}/${REQ}`, JSON.stringify({ schema: 1, id: 'r1', note: 'z komputera' }))
    const res = await engine.pull()
    expect(res.changed.sort()).toEqual([paths.day(DAY), paths.log(DAY, 'pca'), REQ].sort())
    expect((await folder.dayFile(DAY))?.blocks.map((b) => b.id)).toEqual(['w'])
    expect((await folder.readDay(DAY)).events.filter((e) => e.c === 'pca').map((e) => e.n)).toEqual([0, 1])
    expect(await folder.recordView(REQ)).toMatchObject({ note: 'z komputera' })
    await folder.close()
  })

  it('ten sam rekord zmieniony na komputerze i na telefonie: wersja komputera zostaje, telefonu idzie obok jako kopia -IPHONE-, którą folder łączy', async () => {
    await engine.pull()
    const folder = await open()
    await folder.edit([{ rel: REQ, edits: [{ path: ['note'], base: 'a', value: 'telefon' }] }])
    drive.put(`${FOLDER}/${REQ}`, JSON.stringify({ schema: 1, id: 'r1', note: 'komputer' }))
    const first = await engine.push()
    const copy = 'requests/r1-IPHONE-20261021T100000.json'
    expect(first.copies).toEqual([copy])
    expect(JSON.parse(local(REQ)!)).toMatchObject({ note: 'komputer' })
    expect(JSON.parse(local(copy)!)).toMatchObject({ note: 'telefon' })
    // The computers take it for a conflict copy of the record (T4001).
    expect(classify(copy)).toMatchObject({ kind: 'request', conflict: true, canonical: REQ })
    await engine.push()
    expect(JSON.parse(onDrive(copy)!)).toMatchObject({ note: 'telefon' })
    expect(JSON.parse(onDrive(REQ)!)).toMatchObject({ note: 'komputer' })
    // The folder on the phone joins it like OneDrive's copies: a field different on both sides is a question.
    now += 61_000
    await folder.check()
    expect(folder.copyConflicts.get(copy)?.canonical).toBe(REQ)
    expect(folder.copyConflicts.get(copy)?.conflicts.map((c) => c.path)).toEqual([['note']])
    await folder.close()
  })

  it('folder otwarty ponownie po restarcie aplikacji (IndexedDB): dziennik, kolejka i lustro są te same', async () => {
    await engine.pull()
    const folder = await open()
    await folder.edit([{ rel: REQ, edits: [{ path: ['note'], base: 'a', value: 'przed restartem' }] }])
    const own = (await folder.readDay(DAY)).events.filter((e) => e.c === PHONE).map((e) => e.id)
    await folder.close()
    await vfs.flushed()
    const again = new Vfs(persistence, { synced: syncedPath })
    await again.load()
    useVfs(again)
    vfs = again
    now += 5 * 60_000
    const reopened = await open()
    expect(await reopened.recordView(REQ)).toMatchObject({ note: 'przed restartem' })
    const after = (await reopened.readDay(DAY)).events.filter((e) => e.c === PHONE).map((e) => e.id)
    expect(after.slice(0, own.length)).toEqual(own)
    expect(again.dirtyEntries().map((e) => e.path)).toContain(absOf(REQ))
    await reopened.close()
  })
})

describe('telefon: własna kopia -IPHONE- rekordu, którego plik zniknął (D885, D889)', () => {
  it('folder telefonu nie łączy jej w rekord – kopia czeka na komputer (ten zapisze ją w historii)', async () => {
    await engine.pull()
    const copy = 'requests/r9-IPHONE-20261021T095900.json'
    await nodeFs.writeAtomic(`${MIRROR}/${copy}`, JSON.stringify({ schema: 1, id: 'r9', note: 'z telefonu' }))
    const folder = await open()
    await folder.check()
    now += 61_000
    await folder.check()
    expect(local(paths.record('request', 'r9'))).toBeNull()
    expect(local(copy)).not.toBeNull()
    await engine.push()
    expect(onDrive(paths.record('request', 'r9'))).toBeNull()
    expect(onDrive(copy)).not.toBeNull()
    await folder.close()
  })
})
