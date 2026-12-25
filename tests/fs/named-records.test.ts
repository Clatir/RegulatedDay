/**
 * Records named by their id (T6892): a block names its routine, a day its template, so one that is not among the records is „gone” only when something says so – its
 * removal in your queue, the last version its history keeps, or ten minutes since the first look that missed its file (kept over a restart, T6899), said by a folder that is
 * there, listed now and settled, with OneDrive running – on a phone by a whole sync that long after it. A file held now, or one OneDrive has not brought yet, is unknown –
 * and what a list for showing could not read is told, never left out without a word.
 */
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { recordEdit } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { DataFolder, NAMED_WAIT_MS } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'

const R1 = paths.record('routine', 'r1')
const R2 = paths.record('routine', 'r2')
const T1 = paths.record('template', 't1')
const NAMED = [R1, R2, T1]
const routine = (id: string) => ({ schema: 1, id, name: id, normal: [{ id: 'woda', name: 'woda', min: 2 }], worse: [], archived: false })
let root: string
let dir: string
const open: DataFolder[] = []
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-nazwane-'))
  dir = join(root, 'data')
  for (const of of ['routines', 'templates']) mkdirSync(join(dir, of), { recursive: true })
})
afterEach(async () => {
  vi.restoreAllMocks()
  for (const f of open.splice(0)) await f.close('quit')
  rmSync(root, { recursive: true, force: true })
})
const put = (rel: string, value: unknown) => writeFileSync(join(dir, rel), JSON.stringify(value))

/** The time of all the runs: a run opened later goes on from the one before. */
let now = 0
beforeEach(() => void (now = placeLogical('2026-10-21', 10 * 60)))

/** `syncedAt` – a phone (its last whole sync). */
async function make(computer = 'pca', oneDrive = () => true, syncedAt?: () => number | null) {
  const folder = await DataFolder.open({ fs: nodeFs, dataDir: dir, stateDir: join(root, computer), computer, computerName: computer, ...(syncedAt ? { device: 'phone', syncedAt } : {}), appVersion: '1.76.0', clock: { wall: () => now, mono: () => now }, holidays: marketDay, oneDriveRunning: () => true, oneDriveProcess: oneDrive })
  open.push(folder)
  const look = async () => {
    await folder.collection('template')
    await folder.collection('routine')
    return folder.goneRecords(NAMED)
  }
  return {
    folder,
    /** The lists read as the window reads them after each check, `min` minutes on. */
    gone: async (min = 0) => {
      for (let i = 0; i < min; i++) {
        now += 60_000
        folder.noteInput(now, true)
        await folder.check()
        await look()
      }
      return look()
    },
    close: () => (open.splice(open.indexOf(folder), 1), folder.close('quit'))
  }
}

describe('rekordy wskazane po id: „usunięte” tylko, gdy coś o tym mówi (T6892)', () => {
  it('usunięte tutaj – od razu, na drugim komputerze – z historii; przywrócone – znowu są', async () => {
    put(R1, routine('r1'))
    put(R2, routine('r2'))
    put(T1, { schema: 1, id: 't1', name: 'T', dayType: 'zwykly', weekdays: [], archived: false, versions: {} })
    const a = await make()
    expect(await a.gone()).toEqual([])
    const [before] = (await a.folder.collection('routine')) as [Record<string, unknown>]
    expect((await a.folder.edit([recordEdit(R1, before, null)!])).map((o) => o.status)).toEqual(['applied'])
    expect(await a.gone()).toEqual([R1])
    const b = await make('pcb')
    expect(await b.gone()).toEqual([R1])
    put(R1, before)
    expect([await a.gone(), await b.gone()]).toEqual([[], []])
  })

  it('usunięcie, które czeka w kolejce (folder zajęty), znaczy „usunięte” na tym komputerze', async () => {
    put(R1, routine('r1'))
    put(R2, routine('r2'))
    put(T1, {})
    const a = await make()
    await a.gone()
    const real = nodeFs.remove.bind(nodeFs)
    vi.spyOn(nodeFs, 'remove').mockImplementation((abs) => (abs === join(dir, R1) ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : real(abs)))
    expect((await a.folder.edit([recordEdit(R1, routine('r1'), null)!])).map((o) => o.status)).toEqual(['waiting'])
    expect(await a.gone()).toEqual([R1])
  })

  it('pliku nie ma i nic o nim nie wiadomo: nieznane przez 10 minut od pierwszego odczytu – dłużej, póki OneDrive nie działa', async () => {
    put(R1, routine('r1'))
    let running = false
    const a = await make('pca', () => running)
    expect(await a.gone()).toEqual([])
    expect(await a.gone(30)).toEqual([])
    running = true
    expect(await a.gone(NAMED_WAIT_MS / 60_000 - 1)).toEqual([])
    expect(await a.gone(5)).toEqual([R2, T1].sort())
    // It came after all.
    put(R2, routine('r2'))
    expect(await a.gone()).toEqual([T1])
  })

  it('OneDrive rusza 9 minut po aplikacji: „usunięte” dopiero po 10 minutach jego działania, nie aplikacji (T6899)', async () => {
    put(R1, routine('r1'))
    let running = false
    const a = await make('pca', () => running)
    expect(await a.gone(9)).toEqual([])
    running = true
    expect(await a.gone(NAMED_WAIT_MS / 60_000 - 1)).toEqual([])
    expect(await a.gone(2)).toEqual([R2, T1].sort())
  })

  it('zegar cofnięty: chwila zapamiętana z przyszłości nie odracza werdyktu bez końca (T6899)', async () => {
    put(R1, routine('r1'))
    put(T1, {})
    now += 30 * 24 * 3_600_000
    const before = await make()
    await before.gone(1)
    await before.close()
    now -= 30 * 24 * 3_600_000
    expect(await (await make()).gone(NAMED_WAIT_MS / 60_000 + 1)).toEqual([R2])
  })

  it('folder danych zniknął, a proces OneDrive działa: nic nie uchodzi za usunięte, a po powrocie folderu czas liczy się od nowa (T6899)', async () => {
    put(R1, routine('r1'))
    const a = await make()
    expect(await a.gone(5)).toEqual([])
    renameSync(dir, `${dir}-odlaczony`)
    expect(await a.gone(NAMED_WAIT_MS / 60_000 + 5)).toEqual([])
    expect(a.folder.unavailable).toBe(true)
    renameSync(`${dir}-odlaczony`, dir)
    expect(await a.gone(NAMED_WAIT_MS / 60_000 - 1)).toEqual([])
    // OneDrive brings one of them after the return.
    put(T1, {})
    expect(await a.gone(5)).toEqual([R2])
  })

  it('listy rutyn nie da się teraz odczytać, choć folder jest: rutyny nikt nie uzna za usuniętą, szablon – tak (T6899)', async () => {
    put(R1, routine('r1'))
    const a = await make()
    expect(await a.gone(5)).toEqual([])
    const real = nodeFs.list.bind(nodeFs)
    let held = true
    vi.spyOn(nodeFs, 'list').mockImplementation((abs) => (held && abs === join(dir, 'routines') ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : real(abs)))
    expect(await a.gone(NAMED_WAIT_MS / 60_000)).toEqual([T1])
    held = false
    expect(await a.gone(NAMED_WAIT_MS / 60_000 - 1)).toEqual([T1])
    expect(await a.gone(3)).toEqual([R2, T1].sort())
  })

  it('telefon, aplikacja włączana na minutę (nigdy nie „ustalona”): mówi cała synchronizacja 10 minut po pierwszym braku, przez kolejne uruchomienia; bez sieci nic nie wiadomo, a czas zostaje; plik, który przyszedł, kończy jedno i drugie (T6899)', async () => {
    put(R1, routine('r1'))
    let synced: number | null = null
    const missed = () => (JSON.parse(readFileSync(join(root, 'iphone-a1b2c3', 'missed.json'), 'utf8')) as { missed: Array<[string, number | null]> }).missed
    /** One visit: the folder opened, its sync through (or no network), a minute in front. */
    const visit = async (online = true) => {
      synced = null
      const p = await make('iphone-a1b2c3', () => online, () => synced)
      const start = await p.gone()
      if (online) synced = now
      const said = [start, await p.gone(1)]
      await p.close()
      return said
    }
    expect(await visit()).toEqual([[], []])
    const since = missed()
    now += 2 * NAMED_WAIT_MS
    // Ten minutes passed, without the network: no list of OneDrive says it – and the moment stays.
    expect(await visit(false)).toEqual([[], []])
    expect(missed()).toEqual(since)
    // The sync through: said within a minute of the app – and at once at its next start.
    expect(await visit()).toEqual([[], [R2, T1].sort()])
    expect(await visit()).toEqual([[R2, T1].sort(), [R2, T1].sort()])
    // It came after all, the app closed: here again – and gone once more only after a wait of its own.
    put(R2, routine('r2'))
    expect(await visit()).toEqual([[T1], [T1]])
    rmSync(join(dir, R2))
    expect(await visit()).toEqual([[T1], [T1]])
    now += NAMED_WAIT_MS
    expect(await visit()).toEqual([[T1], [R2, T1].sort()])
  })

  it('plik jest, ale nie da się go teraz odczytać (albo listy folderu): nigdy „usunięte”, a widok wie, czego w nim brak', async () => {
    put(R1, routine('r1'))
    put(R2, routine('r2'))
    put(T1, {})
    const held = new Set([join(dir, R1), join(dir, 'templates')])
    for (const how of ['read', 'list'] as const) {
      const real = nodeFs[how].bind(nodeFs) as (abs: string) => Promise<never>
      vi.spyOn(nodeFs, how as 'read').mockImplementation((abs) => (held.has(abs) ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : real(abs)))
    }
    const a = await make()
    await expect(a.gone()).rejects.toThrow('EBUSY')
    await a.folder.collection('routine')
    expect(a.folder.unreadRecords()).toEqual([R1, 'templates'])
    expect(await a.folder.goneRecords(NAMED)).toEqual([])
    held.clear()
    expect([await a.gone(), a.folder.unreadRecords()]).toEqual([[], []])
  })

  it('telefon: historia na OneDrive jeszcze nieznana – nieznane; po jej odczycie – usunięte', async () => {
    put(R1, routine('r1'))
    put(T1, {})
    const a = await make('iphone-a1b2c3')
    const NAME = '2026-10-20T10-00-00-000Z_delete_ab12.json'
    let known = false
    // Its names on OneDrive are enough: nothing is fetched for it.
    a.folder.history.remote = { known: () => known, names: (_kind: string, id: string) => (known && id === 'r2' ? [NAME] : []), all: () => (known ? [{ kind: 'routine', id: 'r2', names: [NAME] }] : []), fetch: () => Promise.reject(new Error('bez pobierania')) }
    expect(await a.gone()).toEqual([])
    known = true
    expect(await a.gone()).toEqual([R2])
  })
})
