// P-46 (review of the phone, T-6): the data folder's scope changed on OneDrive. Real OneDrive Personal (3.12): a folder moved
// in comes in the delta without its files, a folder back from the recycle bin – with them, a file moved out never comes (no
// `deleted`, no foreign parent). The fake's `restore`/`rename` change only the item itself (`restoreSubtreeQuietly` – its
// children quietly back). A folder new to the mirror whose files the delta lacks is listed (`children`); the whole folder is
// listed at least once a day (`FULL_EVERY_MS`) – a file moved out leaves the mirror then.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http } from '../../src/mobile/sync/http'
import { FULL_EVERY_MS, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const dec = new TextDecoder()
const NOW = placeLogical(DAY, 10 * 60 + 15)
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string
/** The phone's clock (a day later – the daily listing of the whole folder). */
let now: number

async function engineFor(http?: Http): Promise<SyncEngine> {
  const graph = new GraphClient({ http: http ?? drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => now })
  await engine.init()
  return engine
}

beforeEach(async () => {
  now = NOW
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  drive.put('Inne/plik.json', '{}')
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
  rootId = drive.find(FOLDER)!.id
})

const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

/** Children of a folder brought back with it, unchanged (OneDrive's delta reporting only the folder – the premise of T-6). */
function restoreSubtreeQuietly(folderId: string): void {
  const stack = [folderId]
  while (stack.length) {
    const id = stack.pop()!
    for (const it of drive.items.values())
      if (it.parentId === id && it.deleted) {
        it.deleted = false
        stack.push(it.id)
      }
  }
}

describe('P-46 (T-6): zmiany zakresu folderu danych', () => {
  it('kontrola: folder przywrócony z Kosza, delta podaje też jego pliki – plik wraca do lustra', async () => {
    const engine = await engineFor()
    await engine.pull()
    const fileId = drive.find(`${FOLDER}/${REQ}`)!.id
    const dirId = drive.find(`${FOLDER}/requests`)!.id
    drive.remove(`${FOLDER}/requests`)
    await engine.pull()
    expect(local(REQ)).toBeNull()
    drive.restore(dirId)
    drive.restore(fileId)
    await engine.pull()
    expect(local(REQ)).toBe(record('a'))
  })

  it('folder przywrócony z Kosza (delta podaje tylko folder): jego pliki wracają do lustra', async () => {
    const engine = await engineFor()
    await engine.pull()
    const dirId = drive.find(`${FOLDER}/requests`)!.id
    drive.remove(`${FOLDER}/requests`)
    await engine.pull()
    expect(local(REQ)).toBeNull()
    drive.restore(dirId)
    restoreSubtreeQuietly(dirId)
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('a'))
    await engine.pull()
    expect(local(REQ)).toBe(record('a'))
  })

  it('folder przywrócony z Kosza: po ponownym uruchomieniu (nowy silnik, ten sam stan) pliku nadal brak', async () => {
    let engine = await engineFor()
    await engine.pull()
    const dirId = drive.find(`${FOLDER}/requests`)!.id
    drive.remove(`${FOLDER}/requests`)
    await engine.pull()
    drive.restore(dirId)
    restoreSubtreeQuietly(dirId)
    await engine.pull()
    engine = await engineFor()
    await engine.pull()
    expect(local(REQ)).toBe(record('a'))
  })

  it('folder przeniesiony z zewnątrz do folderu danych: jego pliki przychodzą', async () => {
    // The folder outside existed before the phone's last pull (only the move comes after it).
    drive.put(`Kopia/requests/r1.json`, record('z kopii'))
    const engine = await engineFor()
    await engine.pull()
    drive.remove(`${FOLDER}/requests`)
    await engine.pull()
    drive.rename('Kopia/requests', `${FOLDER}/requests`)
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('z kopii'))
    await engine.pull()
    expect(local(REQ)).toBe(record('z kopii'))
  })

  it('plik przeniesiony poza folder danych, delta podaje go z rodzicem spoza drzewa (nie na prawdziwym koncie): zostaje do pełnej listy, potem znika z lustra', async () => {
    let inject: Record<string, unknown> | null = null
    const http: Http = async (req) => {
      const res = await drive.http(req)
      if (inject && /\/delta(\?|$)/.test(new URL(req.url).pathname + new URL(req.url).search) && res.json) {
        ;(res.json as { value: unknown[] }).value.push(inject)
        inject = null
      }
      return res
    }
    const engine = await engineFor(http)
    await engine.pull()
    expect(local(REQ)).toBe(record('a'))
    const id = drive.find(`${FOLDER}/${REQ}`)!.id
    drive.rename(`${FOLDER}/${REQ}`, 'Inne/r1.json')
    const item = await drive.http({ method: 'GET', url: `${drive.base}/me/drive/items/${id}`, headers: { Authorization: `Bearer ${drive.token}` } })
    inject = item.json as Record<string, unknown>
    expect((inject.parentReference as { id: string }).id).toBe(drive.find('Inne')!.id)
    await engine.pull()
    expect(inject).toBeNull()
    // In no known place (P-8): kept, the delta's link where it was.
    expect(local(REQ)).toBe(record('a'))
    now += FULL_EVERY_MS
    await engine.pull()
    expect(local(REQ)).toBeNull()
    expect(drive.read('Inne/r1.json')).toBe(record('a'))
  })

  it('plik przeniesiony poza folder danych, delta go nie podaje (jak prawdziwe konto): znika z lustra przy pełnej liście po dobie', async () => {
    const engine = await engineFor()
    await engine.pull()
    drive.rename(`${FOLDER}/${REQ}`, 'Inne/r1.json')
    await engine.pull()
    now += FULL_EVERY_MS - 60_000
    await engine.pull()
    expect(local(REQ)).toBe(record('a'))
    now += 60_000
    await engine.pull()
    expect(local(REQ)).toBeNull()
  })

  it('duch pliku przeniesionego na zewnątrz: po dobie zdjęty z lustra – nic nie wraca do folderu danych', async () => {
    const engine = await engineFor()
    await engine.pull()
    drive.rename(`${FOLDER}/${REQ}`, 'Inne/r1.json')
    await engine.pull()
    now += FULL_EVERY_MS
    await engine.pull()
    expect(vfs.get(absOf(REQ))).toBeUndefined()
    await engine.push()
    // The file the user moved out stays where it went; nothing comes back into the data folder.
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(drive.read('Inne/r1.json')).toBe(record('a'))
  })

  it('folder nowy dla lustra z wszystkimi plikami w delcie (nowy dzień logów, folder z Kosza z plikami): bez listy jego dzieci', async () => {
    const engine = await engineFor()
    await engine.pull()
    drive.put(`${FOLDER}/requests2/r9.json`, record('nowy'))
    const before = drive.log.filter((l) => /\/children/.test(l)).length
    await engine.pull()
    expect(local('requests2/r9.json')).toBe(record('nowy'))
    expect(drive.log.filter((l) => /\/children/.test(l)).length).toBe(before)
  })

  it('folder przeniesiony do środka z podfolderem: pliki obu przychodzą, folder kopii zapasowych nie jest listowany', async () => {
    drive.put('Kopia/requests/r1.json', record('z kopii'))
    drive.put('Kopia/requests/sub/r2.json', record('głębiej'))
    drive.put('Stare/daily/2026-01-01.zip', 'zip')
    const engine = await engineFor()
    await engine.pull()
    drive.remove(`${FOLDER}/requests`)
    await engine.pull()
    drive.rename('Kopia/requests', `${FOLDER}/requests`)
    drive.rename('Stare/daily', `${FOLDER}/backups/daily`)
    const listed = drive.log.length
    await engine.pull()
    expect(local(REQ)).toBe(record('z kopii'))
    expect(local('requests/sub/r2.json')).toBe(record('głębiej'))
    const children = drive.log.slice(listed).filter((l) => /\/children/.test(l))
    expect(children).toHaveLength(2)
    expect(children.some((l) => l.includes(drive.find(`${FOLDER}/backups/daily`)!.id))).toBe(false)
  })
})
