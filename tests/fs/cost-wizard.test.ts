/**
 * Konfigurator kosztów na prawdziwym folderze danych (D729, D730, D732 p.2; T3482, T3485): szkic jako pole `costWizard.draft` rd.json (inne pola
 * rd.json – też nieznane tej wersji – zostają; pole zmienione na drugim komputerze obok – bez pytania), jeden zapis kosztów (zmiana ustawień od
 * jutra, rekord rutyny, szkic usunięty i podpowiedź – jedno `edit`), „Cofnij” z linii; „od dziś” – migawka dnia po wpisie ustawień.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { EditEntry, RdApi } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataHub } from '../../src/main/data/hub'
import { nodeFs } from '../../src/main/data/fsio'
import { RecordHistory } from '../../src/main/data/history'
import { RecordStore } from '../../src/main/data/records'

// The window's modules (typed by the web project, not this one – loaded by path, with the few types used here).
const load = <T,>(rel: string): Promise<T> => import(/* @vite-ignore */ rel) as Promise<T>
type Costs = { head: number; emotions: number; senses: number; body: number }
type Draft = Record<string, unknown>
type Item = { key: string }
const { reloadData, useData, saveRd } = await load<{ reloadData: () => Promise<void>; saveRd: (fn: (raw: Record<string, unknown>) => Record<string, unknown>) => Promise<Array<{ status: string }>>; useData: { getState: () => { rd: { settings: unknown[] }; routines: unknown[] } } }>('../../src/renderer/store/data')
const { saveDraft, saveScale, dropDraft, applyWizard } = await load<{ saveDraft: (d: Draft) => Promise<boolean>; saveScale: (s: number[]) => Promise<boolean>; dropDraft: () => Promise<boolean>; applyWizard: (items: Item[], d: Draft) => Promise<number | null> }>('../../src/renderer/features/costWizard/costWizardSave')
const { wizardItems, wizardSourcesOf } = await load<{ wizardItems: (src: unknown) => Item[]; wizardSourcesOf: (s: unknown, rd: unknown, r: unknown) => unknown }>('../../src/shared/engine/costWizard')
const { settingsOn } = await load<{ settingsOn: (c: unknown[], d: string, at?: number | null) => unknown }>('../../src/shared/model/settings')
const { useSettingsFrom, resetSettingsFrom } = await load<{ useSettingsFrom: { setState: (s: { mode: 'today' }) => void }; resetSettingsFrom: () => void }>('../../src/renderer/features/settings/settingsStore')
const { useGroupLine } = await load<{ useGroupLine: { getState: () => { lines: Record<string, { text: string; undo: () => Promise<unknown> } | undefined> } } }>('../../src/renderer/store/groupLine')

const c = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })
const noPatterns = () => ({ head: { light: null, heavy: null, regen: null }, emotions: { light: null, heavy: null, regen: null }, senses: { light: null, heavy: null, regen: null }, body: { light: null, heavy: null, regen: null } })
const draft = (over: Draft = {}): Draft => ({ v: 1, begun: new Date().toISOString(), step: 1, scale: [3, 6, 10, 15, 25, 40], patterns: noPatterns(), values: {}, choices: {}, unticked: [], ...over })

let root: string
let dir: string
let hub: DataHub
let edits: EditEntry[][]
const today = logicalDayOf(Date.now())
const tomorrow = addDays(today, 1)

const write = (rel: string, v: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(v))
}
const read = (rel: string) => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as Record<string, unknown>
const lastChange = () => (read(paths.settings).settings as Array<{ from: string; at: number | null; patch: { categories: Record<string, { costs?: Costs; variants?: Array<{ id: string; costs?: Costs | null }> }> } }>).at(-1)!
const itemsNow = (from = tomorrow): Item[] => {
  const s = useData.getState()
  return wizardItems(wizardSourcesOf(settingsOn(s.rd.settings, from), s.rd, s.routines))
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'rd-wizard-'))
  dir = join(root, 'data')
  mkdirSync(dir, { recursive: true })
  write(paths.settings, { schema: 1, settings: [], nowsze: { pole: 'zostaje' } })
  write(paths.record('routine', 'r1'), { schema: 1, id: 'r1', name: 'Poranek', normal: [{ id: 's1', name: 'kawa', min: 15 }], worse: [], extra: 'zostaje' })
  hub = new DataHub({ userData: join(root, 'appdata'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.45.0', runId: `run-${Math.random()}`, holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
  expect(await hub.open(dir)).toBe(true)
  edits = []
  resetSettingsFrom()
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = {
    rd: {
      dataView: () => hub.view(),
      dayFiles: (dates) => hub.dayFiles(dates),
      dayData: (date) => hub.day(date),
      edit: (entries) => {
        edits.push(entries)
        return hub.edit(entries)
      },
      logEvents: (events) => hub.events(events)
    }
  }
  await reloadData()
})
afterEach(async () => {
  await hub.close('quit')
  rmSync(root, { recursive: true, force: true })
})

describe('szkic w rd.json (T3482)', () => {
  it('pole `costWizard.draft` na dysku; nieznane pola rd.json zostają; skala zmieniona na drugim komputerze obok – bez pytania', async () => {
    const d1 = draft({ values: { 'c:inne': { head: 7 } } })
    expect(await saveDraft(d1)).toBe(true)
    expect(read(paths.settings)).toMatchObject({ nowsze: { pole: 'zostaje' }, costWizard: { draft: d1 } })
    // The other computer writes the scale (another field of `costWizard`) – this one saves the draft over a view without it.
    write(paths.settings, { ...read(paths.settings), costWizard: { ...(read(paths.settings).costWizard as object), scale: [2, 4, 8, 16, 32, 64] } })
    const d2 = { ...d1, step: 2 }
    expect(await saveDraft(d2)).toBe(true)
    expect(read(paths.settings).costWizard).toEqual({ draft: d2, scale: [2, 4, 8, 16, 32, 64] })
    expect(await saveScale([3, 6, 10, 15, 25, 50])).toBe(true)
    expect(read(paths.settings).costWizard).toEqual({ draft: d2, scale: [3, 6, 10, 15, 25, 50] })
    expect(read(paths.settings).nowsze).toEqual({ pole: 'zostaje' })
  })
})

describe('jeden zapis kosztów (T3485)', () => {
  const run = () => draft({ values: { 'c:inne': { emotions: 8 }, 'v:sprawy/przy-komputerze': { head: 10 }, 'r:r1': { head: -2 } } })

  it('jedno `edit` kosztów (ustawienia od jutra, rekord rutyny), po nim szkic usunięty i podpowiedź; „Cofnij” przywraca wszystko', async () => {
    await saveDraft(run())
    edits.length = 0
    expect(await applyWizard(itemsNow(), run())).toBe(3)
    // The costs in one edit, the draft and the hint after them (T3535).
    expect(edits.map((l) => l.map((e) => e.rel))).toEqual([[paths.settings, paths.record('routine', 'r1')], [paths.settings]])
    const ch = lastChange()
    expect([ch.from, ch.at, ch.patch.categories.inne?.costs]).toEqual([tomorrow, null, c(3, 8, 3, 3)])
    expect(ch.patch.categories.sprawy?.variants?.[0]?.costs).toEqual(c(10, 3, 3, 3))
    expect(read(paths.record('routine', 'r1'))).toMatchObject({ costs: c(-2, 0, 3, 3), extra: 'zostaje' })
    const cw = read(paths.settings).costWizard as Record<string, unknown>
    expect(cw.draft).toBeUndefined()
    expect((cw.hint as { values: unknown }).values).toEqual(run().values)
    expect(read(paths.settings).nowsze).toEqual({ pole: 'zostaje' })
    expect(useGroupLine.getState().lines.settings?.text).toBe('Zapisano koszty 3 wydarzeń')

    expect(typeof (await useGroupLine.getState().lines.settings!.undo())).toBe('symbol')
    expect(edits).toHaveLength(3)
    const back = lastChange()
    expect([back.from, back.at, back.patch.categories.inne?.costs, back.patch.categories.sprawy?.variants?.[0]?.costs]).toEqual([tomorrow, null, c(3, 3, 3, 3), null])
    expect('costs' in read(paths.record('routine', 'r1'))).toBe(false)
    expect(read(paths.record('routine', 'r1')).extra).toBe('zostaje')
  })

  it('„od dziś”: wpis ustawień z chwilą zmiany i migawka dnia po nim', async () => {
    useSettingsFrom.setState({ mode: 'today' })
    const before = Date.now()
    expect(await applyWizard(itemsNow(today), run())).toBe(3)
    const ch = lastChange()
    expect(ch.from).toBe(today)
    expect(ch.at).toBeGreaterThanOrEqual(before)
    const snaps = ((await hub.day(today)).events as Array<{ k: string; at: number; reason: string }>).filter((e) => e.k === 'day.snapshot')
    expect(snaps.some((e) => e.at === ch.at && e.reason === 'today')).toBe(true)
  })
})

describe('T3501 (D732 p.2): pola konfiguratora – późniejszy zapis wygrywa, bez pytania; inne pola rd.json – jak dotąd', () => {
  const cw = () => read(paths.settings).costWizard as Record<string, { step?: number } | unknown>
  /** Another computer writes rd.json meanwhile (its file over this one's view). */
  const elsewhere = (fn: (raw: Record<string, unknown>) => Record<string, unknown>) => write(paths.settings, fn(read(paths.settings)))
  const questions = async () => ((await hub.view()) as unknown as { questions: unknown[] }).questions

  it('szkic zmieniony na drugim komputerze między odczytem a zapisem: zapis bez pytania, jego szkic na dysku; następne zapisy nie czekają', async () => {
    expect(await saveDraft(draft({ step: 1 }))).toBe(true)
    elsewhere((raw) => ({ ...raw, costWizard: { ...(raw.costWizard as object), draft: draft({ step: 4 }) } }))
    expect(await saveDraft(draft({ step: 2 }))).toBe(true)
    expect(await questions()).toEqual([])
    expect((cw().draft as { step: number }).step).toBe(2)
    expect(await saveDraft(draft({ step: 3 }))).toBe(true)
    expect((cw().draft as { step: number }).step).toBe(3)
  })

  it('skala i porzucenie szkicu nad zmianą z drugiego komputera – też bez pytania', async () => {
    await saveDraft(draft({ step: 1 }))
    await saveScale([3, 6, 10, 15, 25, 40])
    elsewhere((raw) => ({ ...raw, costWizard: { draft: draft({ step: 5 }), scale: [2, 4, 8, 16, 32, 64] } }))
    expect(await saveScale([3, 6, 10, 15, 25, 50])).toBe(true)
    expect(await dropDraft()).toBe(true)
    expect(await questions()).toEqual([])
    expect(cw()).toEqual({ scale: [3, 6, 10, 15, 25, 50] })
  })

  it('sąsiednie pola rd.json – pytanie jak dotąd (pole spoza konfiguratora i inne pole `costWizard`)', async () => {
    await saveRd((raw) => ({ ...raw, costWizard: { future: 'a' } }))
    elsewhere((raw) => ({ ...raw, nowsze: { pole: 'drugi' }, costWizard: { future: 'b' } }))
    const out = await saveRd((raw) => ({ ...raw, nowsze: { pole: 'ten' }, costWizard: { future: 'c' } }))
    expect(out.map((o) => o.status)).toEqual(['conflict'])
    const qs = (await questions()) as Array<{ fields?: Array<{ path: string[] }> }>
    expect(qs).toHaveLength(1)
    expect(read(paths.settings)).toMatchObject({ nowsze: { pole: 'drugi' }, costWizard: { future: 'b' } })
  })

  describe('kopia konfliktowa OneDrive rd.json', () => {
    const store = () => {
      const now = Date.now()
      const history = new RecordHistory({ fs: nodeFs, dataDir: dir, computer: 'pca', now: () => now })
      return new RecordStore({ fs: nodeFs, dataDir: dir, computer: 'pca', history, now: () => now })
    }

    it('pola konfiguratora: wygrywa plik (cały), bez pytania – także szkic, którego plik już nie ma', async () => {
      const mine = { schema: 1, settings: [], note: 'a', costWizard: { scale: [3, 6, 10, 15, 25, 40], hint: { saved: '2026-12-01T10:00:00.000Z', values: { 'c:inne': { head: 7 } } } } }
      write(paths.settings, mine)
      write('rd-LAPTOP.json', { schema: 1, settings: [], note: 'a', costWizard: { draft: draft({ step: 3 }), scale: [2, 4, 8, 16, 32, 64], hint: { saved: '2026-12-01T11:00:00.000Z', values: { 'c:inne': { head: 9, body: 2 } } } } })
      const r = await store().joinCopy('rd-LAPTOP.json', paths.settings)
      expect(r).toEqual({ joined: true, conflicts: [] })
      expect(read(paths.settings).costWizard).toEqual(mine.costWizard)
    })

    it('sąsiednie pole różne na obu – pytanie jak dotąd (tylko o nie)', async () => {
      write(paths.settings, { schema: 1, settings: [], note: 'a', costWizard: { scale: [3, 6, 10, 15, 25, 40] } })
      write('rd-LAPTOP.json', { schema: 1, settings: [], note: 'b', costWizard: { scale: [2, 4, 8, 16, 32, 64] } })
      const r = await store().joinCopy('rd-LAPTOP.json', paths.settings)
      expect(r.joined).toBe(false)
      expect(r.conflicts.map((c) => c.path)).toEqual([['note']])
    })
  })
})

describe('T3534: historia rd.json – zapisy samego konfiguratora jej nie zapełniają', () => {
  const make = () => {
    let now = Date.parse('2026-12-01T08:00:00Z')
    const history = new RecordHistory({ fs: nodeFs, dataDir: dir, computer: 'pca', now: () => now })
    const records = new RecordStore({ fs: nodeFs, dataDir: dir, computer: 'pca', history, now: () => now })
    return { records, history, tick: () => (now += 61_000) }
  }
  const versions = async (history: RecordHistory) => (await history.list('settings', 'rd')).map((v) => (v.record as { nowsze?: { pole: string } }).nowsze?.pole)

  it('45 zapisów szkicu (co minutę) nie wypycha starszych wersji; zwykła zmiana ustawień – migawka jak dotąd', async () => {
    const { records, history, tick } = make()
    const rd = (pole: string, extra: Record<string, unknown> = {}) => ({ schema: 1, settings: [], nowsze: { pole }, ...extra })
    await records.write(paths.settings, rd('a'))
    tick()
    await records.write(paths.settings, rd('b'))
    tick()
    await records.write(paths.settings, rd('c'))
    expect(await versions(history)).toEqual(['b', 'a', 'zostaje'])
    for (let i = 0; i < 45; i++) {
      tick()
      await records.write(paths.settings, rd('c', { costWizard: { draft: draft({ step: i % 6 }), scale: [3, 6, 10, 15, 25, 40 + i] }, updatedAt: i }))
    }
    expect(await versions(history)).toEqual(['b', 'a', 'zostaje'])
    tick()
    await records.write(paths.settings, rd('d', { costWizard: { draft: draft({ step: 5 }) } }))
    expect(await versions(history)).toEqual(['c', 'b', 'a', 'zostaje'])
  })

  it('na folderze: zapisy szkicu i skali przez kolejkę nie robią migawki rd.json', async () => {
    const count = async () => (await hub.historyVersions('settings', 'rd')).length
    await saveDraft(draft({ step: 1 }))
    await saveDraft(draft({ step: 2 }))
    await saveScale([2, 4, 8, 16, 32, 64])
    expect(await count()).toBe(0)
  })
})
