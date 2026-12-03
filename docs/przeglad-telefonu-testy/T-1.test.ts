// Docelowo: tests/mobile/ (np. tests/mobile/sync-removal-412.test.ts albo dopisać do tests/mobile/sync.test.ts, describe „wersje i nagrobki”)
// Uruchomienie: npx vitest run tests/mobile/sync-removal-412.test.ts --reporter=dot
// Na fa5417cc padają (a) i (b); kontrole przechodzą:
//   (a) AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be null   ❯ expect(s.drive.read(`${FOLDER}/${REQ}`)).toBeNull()
//   (b) AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be null   ❯ expect(s.drive.read(`${FOLDER}/${REQ}`)).toBeNull()
// Przegląd T-1: SyncEngine.pushRemoval przy 412 zawsze przywraca wersję z OneDrive – nie ma gałęzi „ten sam cTag” z T4077
// (resolveConflict ma ją dla edycji). (a) zmiana samego eTag między pull a push jednego przebiegu (wąskie okno – harmonogram
// zawsze robi pull przed push, a pull przejmuje nowy eTag do nagrobka: kontrola przechodzi). (b) hipoteza T4373: znacznik
// Personal z delty w innej postaci (id małymi literami w base64) niż ten, z którym DELETE porównuje If-Match – usunięcie
// cofnięte przy pierwszej próbie, edycja w tych samych warunkach przechodzi (kontrola b). Czy (b) zachodzi – tylko na
// prawdziwym koncie (Graph Explorer, realCheck przeglądu).
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http } from '../../src/mobile/sync/http'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const dec = new TextDecoder()
const NOW = placeLogical(DAY, 10 * 60 + 15)
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

interface S {
  drive: FakeDrive
  vfs: Vfs
  state: MemorySyncPersistence
  rootId: string
  engine: SyncEngine
}
let s: S

async function engineFor(o: Omit<S, 'engine'>, http?: Http): Promise<SyncEngine> {
  const graph = new GraphClient({ http: http ?? o.drive.http, token: async () => o.drive.token, renew: async () => false, base: o.drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs: o.vfs, graph, state: o.state, rootId: o.rootId, now: () => NOW })
  await engine.init()
  return engine
}

/** Znaczniki jak OneDrive Personal (a + base64 „ID.wersja”); w delcie id w środku małymi literami (hipoteza T4373). */
function personalTags(drive: FakeDrive): void {
  const d = drive as unknown as { json: (it: unknown) => Record<string, unknown> }
  const json = d.json.bind(drive)
  // Element: id wielkimi literami z „!” jak Personal (`ITEM-00002!1`), cTag z przedrostkiem `t:`.
  const tag = (id: string, n: string, c: boolean) => `"a${btoa(`${c ? 't:' : ''}${id}!1.${n}`).replace(/=+$/, '')}"`
  d.json = (it: unknown) => {
    const v = json(it)
    const e = /,(\d+)"$/.exec(String(v.eTag))
    const c = /,(\d+)"$/.exec(String(v.cTag))
    return { ...v, eTag: e ? tag(String(v.id), e[1]!, false) : v.eTag, cTag: c ? tag(String(v.id), c[1]!, true) : v.cTag }
  }
  // Delta: znaczniki z id małymi literami (ponad tym, co daje json()).
  const delta = (drive as unknown as { delta: (f: string, u: URL) => { json: { value: Array<Record<string, unknown>> } } }).delta.bind(drive)
  ;(drive as unknown as { delta: typeof delta }).delta = (f: string, u: URL) => {
    const res = delta(f, u)
    const value = res.json?.value
    if (value)
      for (const v of value) {
        if (v.deleted || !v.eTag) continue
        for (const k of ['eTag', 'cTag'] as const) {
          const m = /^"a(.+)"$/.exec(String(v[k]))
          if (!m) continue
          const text = atob(m[1]!)
          v[k] = `"a${btoa(text.replace(/^(t:)?([^.]+)/, (_, p: string | undefined, id: string) => `${p ?? ''}${id.toLowerCase()}`)).replace(/=+$/, '')}"`
        }
      }
    return res
  }
}

beforeEach(async () => {
  const drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  const vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const state = new MemorySyncPersistence()
  const rootId = drive.find(FOLDER)!.id
  const o = { drive, vfs, state, rootId }
  s = { ...o, engine: await engineFor(o) }
})

const local = (rel: string) => {
  const e = s.vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

describe('T-1: usunięcie z telefonu przy 412 z samą zmianą eTag', () => {
  it('(a) zmiana samego eTag między pull a push tego samego przebiegu: usunięcie trafia do Kosza', async () => {
    await s.engine.pull()
    await s.vfs.rm(absOf(REQ))
    s.drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/requests/tmp.json`)
    s.drive.rename(`${FOLDER}/requests/tmp.json`, `${FOLDER}/${REQ}`)
    const res = await s.engine.push()
    expect(res.failed).toEqual([])
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(local(REQ)).toBeNull()
  })

  it('(kontrola) ta sama zmiana, ale pull przed push (kolejność harmonogramu): pull przejmuje nowy eTag do nagrobka', async () => {
    await s.engine.pull()
    await s.vfs.rm(absOf(REQ))
    s.drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/requests/tmp.json`)
    s.drive.rename(`${FOLDER}/requests/tmp.json`, `${FOLDER}/${REQ}`)
    await s.engine.pull()
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(local(REQ)).toBeNull()
  })

  it('(b) znaczniki Personal z id w innej wielkości liter w delcie: usunięcie trafia do Kosza (jak edycja – T4077)', async () => {
    s.drive.personal = true
    personalTags(s.drive)
    await s.engine.pull()
    // sanity: delta i element różnią się postacią znacznika
    const meta = s.vfs.get(absOf(REQ))!.meta!
    expect(meta.eTag).not.toBe((s.drive as unknown as { json: (it: unknown) => { eTag: string } }).json(s.drive.find(`${FOLDER}/${REQ}`)).eTag)
    await s.vfs.rm(absOf(REQ))
    await s.engine.pull()
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(local(REQ)).toBeNull()
  })

  it('(b-kontrola) te same znaczniki: edycja idzie (resolveConflict z sameTag), bez kopii', async () => {
    s.drive.personal = true
    personalTags(s.drive)
    await s.engine.pull()
    await s.vfs.writeFile(absOf(REQ), record('telefon'))
    await s.engine.pull()
    const res = await s.engine.push()
    expect(res.copies).toEqual([])
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon'))
  })
})
