// Pliki załączników na telefonie (TEL5, T4265, poprawki przeglądu T4267): lustro przed siecią, podgląd i rozmiar przed pobraniem,
// „Otwórz wszystko” z limitem huba i podglądem ‹ › bez pobierania wszystkich naraz.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { attachmentJson, extOf } from '@shared/model/attachment'
import { placeLogical } from '@shared/time/day'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { ATTACH_MAX } from '../../src/main/data/attachments'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost, type KeyValue } from '../../src/mobile/host/host'
import { NO_PREVIEW_TEXT, PREVIEW_MAX_BYTES, type PreviewFile } from '../../src/mobile/host/preview'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine
let now: number
let host: PhoneHost | null
let shown: PreviewFile[]
let asked: string[]
let offline: boolean

const store = (): KeyValue => {
  const kv = new Map<string, string>()
  return { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) }
}
const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })

/** An attachment of a file on OneDrive: its record (the size as the record says) and the bytes of the file. */
function attach(id: string, fileName: string, bytes: string, size = bytes.length): void {
  const a = { id, kind: 'file' as const, name: fileName, file: { fileName, size, ext: extOf(fileName) }, link: null, owner: { scope: 'day' as const, date: DAY, blockId: 'w1' }, addedAt: 1, removedAt: null }
  drive.put(`${FOLDER}/attachments/${id}.json`, JSON.stringify(attachmentJson(a)))
  drive.put(`${FOLDER}/attachments/${id}/${fileName}`, bytes)
}

async function openHost(): Promise<PhoneHost> {
  await engine.pull()
  host = new PhoneHost({
    version: '1.48.0',
    kv: store(),
    notifications: { show: async () => true, permissionState: async () => 'granted', plan: async () => undefined, onTap: () => undefined },
    openUrl: async () => undefined,
    now: () => now,
    start,
    log: () => undefined,
    newId: () => 'iphone-a1b2c3',
    showFile: (f) => void shown.push(f)
  })
  await host.load()
  expect(await host.open()).toBe(true)
  host.fetchFile = async (rel) => {
    asked.push(rel)
    if (offline) throw new Error('offline')
    return engine.fetchFile(rel)
  }
  return host
}

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  shown = []
  asked = []
  offline = false
  host = null
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/${paths.day(DAY)}`, JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [{ id: 'w1', categoryId: 'inne', startMin: 660, durationMin: 60, fixed: false, origin: 'user' }] }))
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
  await engine.init()
})

afterEach(async () => {
  await host?.close()
})

describe('plik załącznika na telefonie – lustro, podgląd, rozmiar (T4267)', () => {
  it('plik już w lustrze otwiera się bez sieci – pobranie tylko, gdy go brak', async () => {
    attach('a1', 'foto.png', 'PNGBYTES')
    const h = await openHost()
    // The first open fetches it (the file is only on OneDrive).
    expect((await h.api.openAttachment('a1')).ok).toBe(true)
    expect(asked).toEqual(['attachments/a1/foto.png'])
    // Now it is in the mirror: no connection, the file is shown all the same.
    offline = true
    shown = []
    asked = []
    const again = await h.api.openAttachment('a1')
    expect(again).toMatchObject({ ok: true, how: 'opened' })
    expect(asked).toEqual([])
    expect(shown.map((f) => f.name)).toEqual(['foto.png'])
    // A file not in the mirror and no connection: the words of why.
    attach('a2', 'inne.png', 'X')
    await engine.pull()
    expect(await h.api.openAttachment('a2')).toMatchObject({ ok: false, code: 'failed', text: expect.stringContaining('połącz się z internetem') })
  })

  it('plik bez podglądu (zip, docx, exe) – odpowiedź „bez podglądu” przed pobraniem, program nie „pokazany w folderze”', async () => {
    attach('a1', 'archiwum.zip', 'ZIP')
    attach('a2', 'raport.docx', 'DOCX')
    attach('a3', 'program.exe', 'MZ')
    const h = await openHost()
    for (const id of ['a1', 'a2', 'a3']) expect(await h.api.openAttachment(id), id).toMatchObject({ ok: false, how: null, code: 'refused', text: NO_PREVIEW_TEXT })
    expect(asked).toEqual([])
    expect(shown).toEqual([])
  })

  it('plik większy niż limit podglądu – odmowa przed pobraniem, na podstawie rozmiaru z rekordu', async () => {
    attach('a1', 'duze.pdf', 'PDF', PREVIEW_MAX_BYTES + 1)
    attach('a2', 'granica.png', 'PNG', PREVIEW_MAX_BYTES)
    const h = await openHost()
    expect(await h.api.openAttachment('a1')).toMatchObject({ ok: false, code: 'refused', text: expect.stringContaining('za duży') })
    expect(asked).toEqual([])
    expect((await h.api.openAttachment('a2')).ok).toBe(true)
    expect(asked).toEqual(['attachments/a2/granica.png'])
  })
})

describe('„Otwórz wszystko” na telefonie (T4267)', () => {
  it('limit ATTACH_MAX jak w hubie: odpowiedzi tylko dla pierwszych', async () => {
    const h = await openHost()
    const ids = Array.from({ length: ATTACH_MAX + 10 }, (_, i) => `n${i}`)
    expect(await h.api.openAttachments(ids)).toHaveLength(ATTACH_MAX)
  })

  it('pierwszy obsługiwany plik w podglądzie z ‹ ›, reszta pobierana przy wejściu na plik; bez podglądu pominięte z powodem', async () => {
    attach('a1', 'archiwum.zip', 'ZIP')
    attach('a2', 'foto.png', 'PNG2')
    attach('a3', 'notatki.txt', 'trzeci')
    attach('a4', 'skan.pdf', 'PDF4')
    const h = await openHost()
    const out = await h.api.openAttachments(['a1', 'a2', 'a3', 'a4', 'brak'])
    expect(out.map((r) => [r.id, r.ok])).toEqual([
      ['a1', false],
      ['a2', true],
      ['a3', true],
      ['a4', true],
      ['brak', false]
    ])
    expect(out[0]).toMatchObject({ code: 'refused', text: NO_PREVIEW_TEXT })
    expect(out[4]).toMatchObject({ code: 'gone' })
    // One preview, the first file that can be shown; the others not downloaded yet.
    expect(shown).toHaveLength(1)
    expect(shown[0]).toMatchObject({ name: 'foto.png', kind: 'image' })
    expect(asked).toEqual(['attachments/a2/foto.png'])
    const nav = shown[0]!.nav!
    expect(nav.names).toEqual(['foto.png', 'notatki.txt', 'skan.pdf'])
    expect(nav.index).toBe(0)
    // „Następny”: the file is fetched on entering it.
    const next = await nav.load(1)
    expect(next).toMatchObject({ name: 'notatki.txt', kind: 'text' })
    expect(new TextDecoder().decode(next.bytes)).toBe('trzeci')
    expect(asked).toEqual(['attachments/a2/foto.png', 'attachments/a3/notatki.txt'])
    // No connection on entering a file: the words of why, the others still reachable.
    offline = true
    await expect(nav.load(2)).rejects.toThrow('połącz się z internetem')
    // Nothing else was shown meanwhile (the preview is one, its own buttons move it).
    expect(shown).toHaveLength(1)
  })

  it('wczytania nakładają się (szybkie ‹ ›, pojedynczy załącznik w trakcie): każde dostaje swój plik, nic nie ginie (przegląd TEL3, runda 3)', async () => {
    attach('a1', 'foto.png', 'PNG1')
    attach('a2', 'notatki.txt', 'drugi')
    attach('a3', 'trzeci.txt', 'trzeci')
    attach('a4', 'osobny.png', 'PNG4')
    const h = await openHost()
    await h.api.openAttachments(['a1', 'a2', 'a3'])
    const nav = shown[0]!.nav!
    // The third file waits for OneDrive; the second comes at once – while the third is still loading.
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const real = h.fetchFile!
    h.fetchFile = async (rel) => {
      if (rel.includes('a3/')) await gate
      return real(rel)
    }
    const second = nav.load(1)
    const third = nav.load(2)
    await expect(second).resolves.toMatchObject({ name: 'notatki.txt' })
    // A single attachment opened meanwhile goes to the app's preview, not to a load under way.
    expect(await h.api.openAttachment('a4')).toMatchObject({ ok: true })
    expect(shown.map((f) => f.name)).toEqual(['foto.png', 'osobny.png'])
    release()
    const got = await third
    expect(got.name).toBe('trzeci.txt')
    expect(new TextDecoder().decode(got.bytes)).toBe('trzeci')
    expect(shown).toHaveLength(2)
  })

  it('jeden obsługiwany plik – podgląd bez przycisków ‹ ›', async () => {
    attach('a1', 'foto.png', 'PNG')
    const h = await openHost()
    expect((await h.api.openAttachments(['a1']))[0]).toMatchObject({ ok: true })
    expect(shown).toHaveLength(1)
    expect(shown[0]!.nav).toBeUndefined()
  })

  it('pierwszy plik się nie pobrał – podgląd zaczyna od następnego, błąd pierwszego w odpowiedzi', async () => {
    attach('a1', 'foto.png', 'PNG')
    attach('a2', 'notatki.txt', 'tekst')
    const h = await openHost()
    const real = h.fetchFile!
    h.fetchFile = async (rel) => {
      if (rel.includes('a1')) throw new Error('offline')
      return real(rel)
    }
    const out = await h.api.openAttachments(['a1', 'a2'])
    expect(out[0]).toMatchObject({ ok: false, code: 'failed' })
    expect(out[1]).toMatchObject({ ok: true })
    expect(shown[0]).toMatchObject({ name: 'notatki.txt' })
    expect(shown[0]!.nav).toMatchObject({ names: ['foto.png', 'notatki.txt'], index: 1 })
  })
})
