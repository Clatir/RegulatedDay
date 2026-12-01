/**
 * D657 „Zapisz koszty na stałe w źródłach” na prawdziwym folderze danych (T3087–T3093): jeden zapis (jedno `edit`) – podkategoria i wariant w jednym wpisie
 * ustawień od dziś i tej chwili (migawka dnia po nim), rutyna (jej rekord), szablon (blok wersji od dziś, w miejscu); blok bez zmiany pominięty i policzony
 * w linii; „Cofnij” z linii przywraca wszystko jednym zapisem; wartość zmieniona w międzyczasie zostaje i „Cofnij” to mówi; dwa bloki jednego źródła z
 * różnymi kosztami – nic.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { EditEntry, RdApi } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { templateBlockId } from '@shared/engine/createDay'
import { templateJson } from '@shared/model/defaults'
import { planBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { settingsOn } from '@shared/model/settings'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataHub } from '../../src/main/data/hub'

// The window's modules (typed by the web project, not this one – loaded by path, with the few types used here).
const load = <T,>(rel: string): Promise<T> => import(/* @vite-ignore */ rel) as Promise<T>
type Costs = { head: number; emotions: number; senses: number; body: number }
type Pick = { key: string; date: string; block: Record<string, unknown> | null; cost: { costs: Costs; base: Costs; own: boolean; edit: boolean }; state: 'open' }
const { reloadData, updateRecord } = await load<{ reloadData: () => Promise<void>; updateRecord: (rel: string, fn: (raw: Record<string, unknown>) => Record<string, unknown>) => Promise<unknown> }>('../../src/renderer/store/data')
const { saveGroupSources } = await load<{ saveGroupSources: (view: 'today' | 'week', blocks: Pick[]) => Promise<{ saved: number } | null> }>('../../src/renderer/features/plan/groupSources')
const { useGroupLine, undoGroupLine } = await load<{ useGroupLine: { getState: () => { lines: Record<string, { text: string } | undefined> } }; undoGroupLine: (view: string) => Promise<unknown> }>('../../src/renderer/store/groupLine')
const { useUi } = await load<{ useUi: { getState: () => { toasts: Array<{ text: string }> }; setState: (s: object) => void } }>('../../src/renderer/store/ui')

const c = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })
const today = logicalDayOf(Date.now())
const first = addDays(today, -30)
const defaults = settingsOn(rdFrom({}).settings, today).categories
const variant = defaults.regeneracja!.variants[0]!

let root: string
let dir: string
let hub: DataHub
let edits: EditEntry[][]

const write = (rel: string, v: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(v))
}
const read = (rel: string) => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as Record<string, unknown>
const lastChange = () => (read(paths.settings).settings as Array<{ from: string; at: number | null; patch: { categories?: Record<string, { costs?: Costs; variants?: Array<{ id: string; costs?: Costs | null }> }> } }>).at(-1)!
const tplBlock = () => (read(paths.record('template', 't1')).versions as Record<string, { blocks: Array<{ costs: Costs; costsFrom?: unknown }> }>)[first]!.blocks[0]!
const nowCosts = () => settingsOn(rdFrom(read(paths.settings)).settings, today, Date.now()).categories

/**
 * The selected blocks of „Dziś”: a template's, a routine's, a variant's, a subcategory's with a cost of their own, and one at its subcategory's cost
 * (the starting costs of the whole block, D697 p. 3: „Analiza” 9 · 3 · 3 · 0, „Inne” 3 · 3 · 3 · 3).
 */
const picks = (): Pick[] => [
  // The template's block as the day got it (its snapshot – the template's 1·1·0·0), changed in the day to 5·1·0·0.
  { key: 'a', date: today, block: { id: templateBlockId(today, 't1', 'tb'), origin: 'template', sourceId: 'tb', categoryId: 'inne', variantId: null, routine: null, made: { costs: c(1, 1, 0, 0), durationMin: 30 } }, cost: { costs: c(5, 1, 0, 0), base: c(3, 3, 3, 3), own: true, edit: true }, state: 'open' },
  { key: 'r', date: today, block: { id: 'r', origin: 'user', sourceId: null, categoryId: 'rutyny', variantId: null, routine: 'r1' }, cost: { costs: c(6, 0, 0, 0), base: c(2, 1, 0, 0), own: true, edit: true }, state: 'open' },
  { key: 'v', date: today, block: { id: 'v', origin: 'user', sourceId: null, categoryId: 'regeneracja', variantId: variant.id, routine: null }, cost: { costs: c(-7, 1, 1, 0), base: c(-1, -2, -3, -1), own: true, edit: true }, state: 'open' },
  { key: 'k', date: today, block: { id: 'k', origin: 'user', sourceId: null, categoryId: 'analiza', variantId: null, routine: null }, cost: { costs: c(8, 1, 1, 0), base: c(9, 3, 3, 0), own: true, edit: true }, state: 'open' },
  { key: 's', date: today, block: { id: 's', origin: 'user', sourceId: null, categoryId: 'analiza', variantId: null, routine: null }, cost: { costs: c(9, 3, 3, 0), base: c(9, 3, 3, 0), own: true, edit: true }, state: 'open' }
]

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'rd-sources-'))
  dir = join(root, 'data')
  mkdirSync(dir, { recursive: true })
  write(paths.record('routine', 'r1'), { schema: 1, id: 'r1', name: 'Poranek', normal: [], worse: [], costs: c(2, 1, 0, 0), extra: 'zostaje' })
  const block = planBlock({ id: 'tb', categoryId: 'inne', durationMin: 30, startMin: 600, origin: 'template', costs: c(1, 1, 0, 0) })
  write(paths.record('template', 't1'), templateJson({ id: 't1', name: 'Zwykły', dayType: 'zwykly', weekdays: [1, 2, 3, 4, 5, 6, 7], archived: false, versions: [{ from: first, blocks: [block], budgetMin: null, maxMin: null }] }))
  hub = new DataHub({ userData: join(root, 'appdata'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.38.2', runId: `run-${Math.random()}`, holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
  expect(await hub.open(dir)).toBe(true)
  edits = []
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
  useUi.setState({ toasts: [] })
})
afterEach(async () => {
  await hub.close('quit')
  rmSync(root, { recursive: true, force: true })
})

describe('„Zapisz koszty na stałe w źródłach” na folderze danych (D657)', () => {
  it('jeden zapis: podkategoria i wariant (jeden wpis od dziś i tej chwili, migawka dnia), rutyna, szablon; linia mówi ile i gdzie; „Cofnij” przywraca wszystko', async () => {
    const before = Date.now()
    expect(await saveGroupSources('today', picks())).toEqual({ saved: 4 })
    expect(edits).toHaveLength(1)
    expect(edits[0]!.map((e) => e.rel).sort()).toEqual([paths.record('routine', 'r1'), paths.record('template', 't1'), paths.settings].sort())
    const ch = lastChange()
    expect(ch.from).toBe(today)
    expect(ch.at).toBeGreaterThanOrEqual(before)
    expect(ch.patch.categories?.analiza?.costs).toEqual(c(8, 1, 1, 0))
    expect(ch.patch.categories?.regeneracja?.variants?.find((v) => v.id === variant.id)?.costs).toEqual(c(-7, 1, 1, 0))
    expect(nowCosts().analiza!.costs).toEqual(c(8, 1, 1, 0))
    expect(read(paths.record('routine', 'r1'))).toMatchObject({ costs: c(6, 0, 0, 0), extra: 'zostaje' })
    // The template's version began before today: the days before it keep the cost (the steps of D640).
    expect(tplBlock()).toMatchObject({ costs: c(5, 1, 0, 0), costsFrom: { steps: [{ until: today, costs: c(1, 1, 0, 0) }], after: c(5, 1, 0, 0) } })
    const snaps = ((await hub.day(today)).events as Array<{ k: string; at: number; reason: string }>).filter((e) => e.k === 'day.snapshot')
    expect(snaps.some((e) => e.at === ch.at && e.reason === 'today')).toBe(true)
    expect(useGroupLine.getState().lines.today?.text).toBe('Zapisano 4 koszty: 1 w szablonie „Zwykły”, 1 w rutynie „Poranek”, 1 w wariancie „' + variant.name + '” (' + rdFrom({}).categories.regeneracja!.name + '), 1 w podkategorii „Analiza” · pominięto 1: bez zmiany')

    await undoGroupLine('today')
    expect(edits).toHaveLength(2)
    const back = lastChange()
    expect(back.from).toBe(today)
    expect(back.at).toBeGreaterThanOrEqual(ch.at!)
    expect(nowCosts().analiza!.costs).toEqual(c(9, 3, 3, 0))
    expect(nowCosts().regeneracja!.variants.find((v) => v.id === variant.id)?.costs ?? null).toEqual(variant.costs ?? null)
    expect(read(paths.record('routine', 'r1'))).toMatchObject({ costs: c(2, 1, 0, 0), extra: 'zostaje' })
    expect(tplBlock().costs).toEqual(c(1, 1, 0, 0))
    expect(tplBlock()).not.toHaveProperty('costsFrom')
  })

  it('zmienione w międzyczasie zostaje (rutyna), reszta wraca; „Cofnij” to mówi', async () => {
    await saveGroupSources('today', picks())
    await updateRecord(paths.record('routine', 'r1'), (raw) => ({ ...raw, costs: c(-1, 0, 0, 0) }))
    await undoGroupLine('today')
    expect(read(paths.record('routine', 'r1')).costs).toEqual(c(-1, 0, 0, 0))
    expect(nowCosts().analiza!.costs).toEqual(c(9, 3, 3, 0))
    expect(useUi.getState().toasts.some((t) => t.text.includes('1 koszt zmieniony w międzyczasie – został'))).toBe(true)
  })

  it('przegląd 2, uwaga 3: drugi przebieg z tym samym widokiem po pierwszym zapisie – nic nie pisze („Bez zmian”), pierwsze „Cofnij” dalej przywraca 3·3·3·3', async () => {
    const inne: Pick = { key: 'i', date: today, block: { id: 'i', origin: 'user', sourceId: null, categoryId: 'inne', variantId: null, routine: null }, cost: { costs: c(5, 1, 1, 1), base: c(3, 3, 3, 3), own: true, edit: true }, state: 'open' }
    expect(await saveGroupSources('today', [inne])).toEqual({ saved: 1 })
    expect(nowCosts().inne!.costs).toEqual(c(5, 1, 1, 1))
    // The menu judged with the view of before (its base 3·3·3·3): the turn reads the subcategory as it is now.
    expect(await saveGroupSources('today', [inne])).toEqual({ saved: 0 })
    expect(edits).toHaveLength(1)
    expect(useUi.getState().toasts.at(-1)?.text).toBe('Bez zmian · pominięto 1: bez zmiany')
    await undoGroupLine('today')
    expect(nowCosts().inne!.costs).toEqual(c(3, 3, 3, 3))
  })

  it('dwa bloki jednego źródła z różnymi kosztami – nic nie zapisane, dymek z powodem', async () => {
    const [, , , k] = picks()
    const other = { ...k!, key: 'k2', block: { ...k!.block!, id: 'k2' }, cost: { ...k!.cost, costs: c(9, 1, 1, 0) } }
    expect(await saveGroupSources('today', [k!, other])).toEqual({ saved: 0 })
    expect(edits).toHaveLength(0)
    expect(useUi.getState().toasts.at(-1)?.text).toBe('Bez zmian · pominięto 2: różne koszty')
  })
})
