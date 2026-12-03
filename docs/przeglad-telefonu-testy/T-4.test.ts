// Docelowo: tests/mobile/ (np. tests/mobile/sync-ids.test.ts albo dopisać do tests/mobile/sync.test.ts; lepiej jako pokrętła
// FakeDrive `strictIds` / `driveZero` zamiast owijki http) – UWAGA: oba zachowania są HIPOTEZAMI o OneDrive Personal; włączyć
// do zestawu dopiero w postaci zgodnej z wynikiem sprawdzenia na prawdziwym koncie (Graph Explorer, przegląd T-4).
// Uruchomienie: npx vitest run tests/mobile/sync-ids.test.ts --reporter=dot
// Na fa5417cc padają oba:
//   A) AssertionError: expected { …(2) } to deeply equal { error: null, refused: [] }
//      "error": "RootGoneError: Folderu danych nie ma już na OneDrive (usunięty albo przeniesiony do Kosza). Wybierz folder ponownie w ustawieniach telefonu.",
//      "refused": [ "GET /v1.0/me/drive/items/item-00001/delta" ]
//      (rootId zamieniany przez idOf na małe litery i wysyłany tak w żądaniu delty – ścisły Graph dałby 404 → RootGoneError)
//   B) AssertionError: expected { error: null, files: [] } to deeply equal { error: null, files: [ …(3) ] }
//      (parentReference.id „0491ccdf831e17f8!n” ≠ id folderu „491ccdf831e17f8!n” – żaden plik nie znajduje folderu, lustro
//       puste, bez błędu; ten sam test bez zera w delcie przechodzi – owijka sama w sobie jest poprawna)
// Przegląd T-4: postać identyfikatorów w żądaniach i zera wiodące części dysku – atrapa (FakeDrive) przyjmuje id w każdej
// wielkości liter (canon) i nie zna postaci „491CCDF831E17F8!n” / „0491CCDF831E17F8!n”. Owijka http niżej odtwarza dwa
// HIPOTETYCZNE zachowania OneDrive Personal (żadne niesprawdzone na koncie):
//  A) Graph odrzuca (404) id w postaci, której punkt końcowy elementu nie podał (małe litery zamiast wielkich);
//  B) delta podaje parentReference.id z zerem wiodącym części dysku, a id elementów bez zera (Graph przyjmuje obie postacie).
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http, HttpRequest, HttpResponse } from '../../src/mobile/sync/http'
import { MIRROR, SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const NOW = placeLogical(DAY, 10 * 60 + 15)
/** The drive's part of the ids as one account on the rclone forum gave it (15 characters, its drive id `0491CCDF831E17F8`). */
const DRIVE = '491CCDF831E17F8'

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence

beforeEach(async () => {
  drive = new FakeDrive()
  drive.personal = true
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, `${JSON.stringify({ schema: 1, id: 'r1', note: 'a' })}\n`)
  drive.put(`${FOLDER}/.presence/pca.json`, '{"computer":"pca"}')
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
})

async function engineWith(http: Http, rootId: string): Promise<SyncEngine> {
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => {} })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
  return engine
}

const mirrorFiles = () =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .sort()

describe('przegląd T-4: postać identyfikatorów OneDrive Personal', () => {
  it('A) Graph ścisły co do wielkości liter w żądaniu: pierwsza kopia ma rd.json (hipoteza – dziś RootGoneError)', async () => {
    const seen: string[] = []
    // A server that takes an id only in the exact form its item endpoint gives (upper case – the fake's own keys).
    const strict: Http = async (req: HttpRequest): Promise<HttpResponse> => {
      const path = decodeURIComponent(new URL(req.url).pathname)
      const m = /\/me\/drive\/items\/([^/:?]+)/.exec(path)
      if (m && !drive.items.has(m[1]!)) {
        seen.push(`${req.method} ${path}`)
        return { status: 404, headers: { 'content-type': 'application/json' }, json: { error: { code: 'itemNotFound', message: 'Item does not exist' } } }
      }
      return drive.http(req)
    }
    const rootId = drive.find(FOLDER)!.id
    const engine = await engineWith(strict, rootId)
    let error: unknown = null
    try {
      await engine.pull()
    } catch (e) {
      error = e
    }
    expect({ error: error ? String(error) : null, refused: seen.slice(0, 3) }).toEqual({ error: null, refused: [] })
    expect(mirrorFiles()).toContain('rd.json')
  })

  it('B) delta: parentReference.id z zerem wiodącym części dysku, id elementów bez zera – pierwsza kopia ma rd.json (hipoteza)', async () => {
    const realOf = (fake: string, zero: boolean): string => {
      const m = /^item-(\d{5})$/i.exec(fake)
      const n = fake === 'DRIVE-ROOT' || fake === 'drive-root' ? 'root0' : m ? String(Number(m[1])) : null
      if (n == null) return fake
      const real = `${zero ? '0' : ''}${DRIVE}!${n}`
      return fake === fake.toLowerCase() ? real.toLowerCase() : real
    }
    const fakeOf = (n: string) => (n.toLowerCase() === 'root0' ? 'DRIVE-ROOT' : `ITEM-${n.padStart(5, '0')}`)
    const mapItem = (it: Record<string, unknown>, zeroParent: boolean): Record<string, unknown> => {
      const out = { ...it }
      if (typeof out.id === 'string') out.id = realOf(out.id, false)
      const p = out.parentReference as { id?: string } | undefined
      if (p?.id) out.parentReference = { ...p, id: realOf(p.id, zeroParent) }
      return out
    }
    // Graph takes both forms in a request (with the zero or without, either case) – only the answers differ.
    const zeroDelta: Http = async (req: HttpRequest): Promise<HttpResponse> => {
      const url = req.url.replace(/0?491ccdf831e17f8(?:!|%21)(\w+)/gi, (_, n: string) => fakeOf(n))
      const res = await drive.http({ ...req, url })
      const body = res.json as { value?: Array<Record<string, unknown>> } & Record<string, unknown> | undefined
      if (!body || typeof body !== 'object') return res
      const isDelta = /\/delta/.test(new URL(url).pathname)
      if (Array.isArray(body.value)) return { ...res, json: { ...body, value: body.value.map((it) => mapItem(it, isDelta)) } }
      if (typeof body.id === 'string') return { ...res, json: mapItem(body, false) }
      return res
    }
    const rootId = realOf(drive.find(FOLDER)!.id, false)
    expect(rootId).toMatch(/^491CCDF831E17F8!\d+$/)
    const engine = await engineWith(zeroDelta, rootId)
    let error: unknown = null
    try {
      await engine.pull()
    } catch (e) {
      error = e
    }
    expect({ error: error ? String(error) : null, files: mirrorFiles() }).toEqual({ error: null, files: ['.presence/pca.json', 'rd.json', REQ].sort() })
  })
})
