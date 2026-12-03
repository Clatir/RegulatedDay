// Docelowo: tests/mobile/ (np. tests/mobile/sync-delta-repeat.test.ts albo dopisać do tests/mobile/sync.test.ts – ta sama atrapa FakeDrive)
// Uruchomienie: npx vitest run tests/mobile/sync-delta-repeat.test.ts --reporter=dot
// Na fa5417cc pada w obu przypadkach:
//   AssertionError: expected [ 'requests/r1.json', …(1) ] to deeply equal [ 'requests/r2.json' ]
//   + "requests/r1.json" (duch pod starą nazwą, meta z id elementu r2.json)
// (drugi przypadek: duch zostaje także po pełnej liście po 410 – seen ma jego id OneDrive).
// Przegląd T-5: ten sam element dwa razy w jednej delcie (Graph: „The same item may appear more than once in a delta feed…
// You should use the last occurrence you see”). Plik zmieniony, potem przemianowany na komputerze w trakcie stronicowania delty:
// wcześniejsza strona podaje go pod starą nazwą z nową treścią, późniejsza – pod nową nazwą.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http } from '../../src/mobile/sync/http'
import { MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const REQ2 = paths.record('request', 'r2')
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()
const record = (id: string, note: string) => `${JSON.stringify({ schema: 1, id, note })}\n`

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string

function engineFor(http: Http): Promise<SyncEngine> {
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  return engine.init().then(() => engine)
}

const mirrorFiles = () =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .sort()
const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

/** Delta z tokenem: przed ostatnim wystąpieniem elementu `name` – jego wcześniejsza postać pod nazwą `was` (inny eTag). */
const repeatEarlier =
  (name: string, was: string): Http =>
  async (req) => {
    const res = await drive.http(req)
    const url = new URL(req.url)
    if (!/\/delta$/.test(url.pathname) || !url.searchParams.get('token') || url.searchParams.get('token') === 'latest-full') return res
    const j = res.json as { value?: Array<Record<string, unknown>> } | undefined
    const at = j?.value?.findIndex((v) => v.name === name) ?? -1
    if (j?.value && at >= 0) {
      const last = j.value[at]!
      j.value.splice(at, 0, { ...last, name: was, eTag: `${String(last.eTag)}-earlier` })
    }
    return res
  }

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('r1', 'a'))
  const persistence = new MemoryPersistence()
  vfs = new Vfs(persistence, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
  rootId = drive.find(FOLDER)!.id
})

describe('przegląd T-5: ten sam element dwa razy w delcie', () => {
  it('przemianowany i zmieniony (wcześniejsze wystąpienie pod starą nazwą): jeden plik pod ostatnią ścieżką', async () => {
    const engine = await engineFor(repeatEarlier('r2.json', 'r1.json'))
    await engine.pull()
    expect(mirrorFiles().filter((f) => f.startsWith('requests/'))).toEqual([REQ])
    drive.put(`${FOLDER}/${REQ}`, record('r1', 'b'))
    drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/${REQ2}`)
    await engine.pull()
    expect(local(REQ2)).toBe(record('r1', 'b'))
    // Na OneDrive jest tylko requests/r2.json – telefon nie może trzymać ducha pod starą nazwą.
    expect(mirrorFiles().filter((f) => f.startsWith('requests/'))).toEqual([REQ2])
  })

  it('duch przeżywa pełną listę po 410 w tym samym silniku', async () => {
    const engine = await engineFor(repeatEarlier('r2.json', 'r1.json'))
    await engine.pull()
    drive.put(`${FOLDER}/${REQ}`, record('r1', 'b'))
    drive.rename(`${FOLDER}/${REQ2.replace('r2', 'r1')}`, `${FOLDER}/${REQ2}`)
    await engine.pull()
    drive.expireBefore = Number.MAX_SAFE_INTEGER
    await engine.pull()
    expect(mirrorFiles().filter((f) => f.startsWith('requests/'))).toEqual([REQ2])
  })
})
