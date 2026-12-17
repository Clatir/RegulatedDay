// @vitest-environment jsdom
/**
 * D1075 (A10) – the ritual: with two or more blocks not begun in a group „Wszystkie odbyły się wg planu (N)” – „Odbył się” of each (the answer of its
 * own button, `happened`), one „Potwierdzono wg planu: N bloków · Cofnij” with the „Cofnij” of „Potwierdź minione wg planu” (`undoConfirmPast`).
 * Beside the group's „Zgadza się na wszystkie (N)” / „Wszystkie jutro (N)”, never in place of them; the same on the folded card and on the phone.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RitualRow, RitualView } from '@shared/engine/ritual'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { CompactContext } from '@renderer/components/compact'
import { RitualPanel } from '@renderer/features/ritual/RitualPanel'
import { bulkChoice, happenedLabel, happenedRows } from '@renderer/features/ritual/ritualGroups'
import { installEscape } from '@renderer/lib/escape'
import type { DayModel } from '@renderer/store/day'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const DAY = '2026-11-13'
const NY = (block: string, from: number, more: Record<string, unknown> = {}) => ({ id: `ritual:${DAY}:skipped:${block}`, kind: 'skipped', block, fixed: true, from, to: from + 60, used: null, afterClose: false, ...more }) as unknown as RitualRow
const P = (id: string, at: number) => ({ id: `ritual:${DAY}:parked:${id}`, kind: 'parked', block: id, how: 'unstarted', restMin: 25, moves: 0, askCancel: false, workEnd: false, answered: false, at, afterClose: false }) as unknown as RitualRow
const REST = { id: 'ritual:rest', kind: 'rest', from: 800, to: 900, marked: [], answered: false, noWork: false, afterClose: false } as unknown as RitualRow
const model = {
  date: DAY,
  ctx: { date: DAY, plan: [], snapshot: { settings: { sessions: [] }, blocks: [] } },
  state: { facts: { blocks: new Map() }, now: 0 }
} as unknown as DayModel
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
const BOUNDARY = { changes: [{ kind: 'boundary', before: 'noData', after: 'broken' }], forecast: false } as unknown as RitualView['asWritten']

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
let view: RitualView
let off: (() => void) | null = null
const data = useData.getState()
beforeEach(() => {
  view = { rows: [], effects: {}, asWritten: { changes: [], forecast: false }, closed: null, feel: { day: null, items: [] } }
  off = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  off?.()
  useUi.setState({ toasts: [] })
  useData.setState(data, true)
})

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
/** The ritual over a folder: an answer drops its row; `answer` may refuse some. */
async function mount(rows: RitualRow[], opts: { compact?: boolean; effects?: RitualView['effects']; answer?: (id: string) => unknown; unfolded?: boolean } = {}) {
  view = { ...view, rows, effects: opts.effects ?? {} }
  const rd = {
    ritual: vi.fn(async () => view),
    casesRitual: vi.fn(async () => ({ back: [], questions: [], someday: null })),
    ritualAnswer: vi.fn(async (day: string, id: string, choice: string, ..._rest: unknown[]) => {
      const refusal = opts.answer?.(id)
      if (refusal) return refusal
      view = { ...view, rows: view.rows.filter((r) => r.id !== id) }
      return { ok: true, why: null, confirm: null, wrote: { day, ids: [`${id}#start`, `${id}#end`] } }
    }),
    undoConfirmPast: vi.fn(async (..._args: unknown[]) => ({ ok: true, why: null, confirm: null, restored: [], kept: [] })),
    closeDay: vi.fn(),
    logEvents: vi.fn(),
    dataView: vi.fn(async () => Promise.reject(new Error('no folder')))
  }
  ;(window as unknown as { rd: unknown }).rd = rd
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: opts.compact === true }, createElement(RitualPanel, { model, names }))))
  await flush()
  if (opts.unfolded !== false && el('ritual-unfold')) await click(el('ritual-unfold')!)
  return rd
}
const el = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = async (node: HTMLElement) => {
  await act(async () => void node.click())
  await flush()
}
const rowIds = () => [...document.querySelectorAll<HTMLElement>('[data-ritual-row]')].map((x) => x.dataset.row)
const lastToast = () => useUi.getState().toasts.at(-1)

describe('D1075: „Wszystkie odbyły się wg planu (N)” w rytuale', () => {
  it('które wiersze i jakie słowa: tylko niezaczęte bez odpowiedzi; bez „Zgadza się” (bulkChoice null) – nie dubluje przycisku grupy', () => {
    const rows = [NY('a', 540), NY('b', 600), P('c', 700), REST]
    expect(happenedRows(rows).map((r) => (r as { block: string }).block)).toEqual(['a', 'b'])
    expect(rows.slice(0, 2).every((r) => bulkChoice(r) === null)).toBe(true)
    expect(happenedLabel(2)).toBe('Wszystkie odbyły się wg planu (2)')
  })

  it('dwa niezaczęte w grupie „Zaparkowane i niezrobione”: przycisk z liczbą, obok „Wszystkie jutro (2)” zaparkowanych; jeden niezaczęty – bez przycisku', async () => {
    await mount([NY('a', 540), NY('b', 600), P('c', 700), P('d', 710)])
    expect(el('ritual-all-happened-parked')!.textContent).toBe('Wszystkie odbyły się wg planu (2)')
    expect(el('ritual-group-all-parked')!.textContent).toBe('Wszystkie jutro (2)')
    act(() => root!.unmount())
    host!.remove()
    await mount([NY('a', 540), P('c', 700), P('d', 710)])
    expect(el('ritual-all-happened-parked')).toBeNull()
    expect(el('ritual-group-all-parked')!.textContent).toBe('Wszystkie jutro (2)')
  })

  it('klik: „Odbył się” każdego (happened, ta sama odpowiedź co przycisk wiersza), po kolei; zaparkowane nietknięte; jeden dymek z „Cofnij”', async () => {
    const rd = await mount([NY('a', 540), NY('b', 600), NY('c', 660), P('p', 700)])
    expect(el('ritual-all-happened-parked')!.textContent).toBe('Wszystkie odbyły się wg planu (3)')
    await click(el('ritual-all-happened-parked')!)
    expect(rd.ritualAnswer.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      [`ritual:${DAY}:skipped:a`, 'happened'],
      [`ritual:${DAY}:skipped:b`, 'happened'],
      [`ritual:${DAY}:skipped:c`, 'happened']
    ])
    expect(rowIds()).toEqual([`ritual:${DAY}:parked:p`])
    expect(useUi.getState().toasts.filter((t) => t.action?.label === 'Cofnij')).toHaveLength(1)
    expect(lastToast()).toMatchObject({ text: 'Potwierdzono wg planu: 3 bloki', action: { label: 'Cofnij' } })
  })

  it('wynik hurtem = jak pojedyncze: to samo wywołanie ritualAnswer co „Odbył się” wiersza', async () => {
    const one = await mount([NY('a', 540), NY('b', 600)])
    await click(el('ritual-skipped-happened-a')!)
    const single = one.ritualAnswer.mock.calls[0]
    act(() => root!.unmount())
    host!.remove()
    const bulk = await mount([NY('a', 540), NY('b', 600)])
    await click(el('ritual-all-happened-parked')!)
    expect(bulk.ritualAnswer.mock.calls[0]).toEqual(single)
  })

  it('„Cofnij”: undoConfirmPast z id zdarzeń wszystkich zapisanych odpowiedzi (jak „Cofnij” przycisku nad osią)', async () => {
    const rd = await mount([NY('a', 540), NY('b', 600)])
    await click(el('ritual-all-happened-parked')!)
    await act(async () => void (await lastToast()!.action!.run()))
    const a = `ritual:${DAY}:skipped:a`
    const b = `ritual:${DAY}:skipped:b`
    expect(rd.undoConfirmPast).toHaveBeenCalledWith(DAY, [`${a}#start`, `${a}#end`, `${b}#start`, `${b}#end`])
  })

  it('odmowa jednego: reszta zapisana, jeden czerwony komunikat, „Cofnij” tylko tego, co zapisano', async () => {
    const bad = `ritual:${DAY}:skipped:b`
    const rd = await mount([NY('a', 540), NY('b', 600), NY('c', 660)], { answer: (id) => (id === bad ? { ok: false, why: 'tego wyboru nie ma w tym wierszu', confirm: null } : null) })
    await click(el('ritual-all-happened-parked')!)
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(3)
    expect(useUi.getState().toasts.some((t) => t.kind === 'error' && t.text === 'Nie zapisano: 1 wiersz zostanie jak zapisano.')).toBe(true)
    expect(lastToast()).toMatchObject({ text: 'Potwierdzono wg planu: 2 bloki' })
    await act(async () => void (await lastToast()!.action!.run()))
    expect(rd.undoConfirmPast.mock.calls[0]![1]).toEqual([`ritual:${DAY}:skipped:a#start`, `ritual:${DAY}:skipped:a#end`, `ritual:${DAY}:skipped:c#start`, `ritual:${DAY}:skipped:c#end`])
  })

  it('wiersz już zniknął (kod gone): nic czerwonego, reszta zapisana', async () => {
    const gone = `ritual:${DAY}:skipped:a`
    await mount([NY('a', 540), NY('b', 600)], { answer: (id) => (id === gone ? { ok: false, why: 'tego wiersza już nie ma', confirm: null, code: 'gone' } : null) })
    await click(el('ritual-all-happened-parked')!)
    expect(useUi.getState().toasts.some((t) => t.kind === 'error')).toBe(false)
    expect(lastToast()).toMatchObject({ text: 'Potwierdzono wg planu: 1 blok' })
  })

  it('zwinięta karta: niezaczęte, które zmieniają wynik dnia, stoją w „Wpływa na wynik dnia” – tam jest przycisk', async () => {
    const a = NY('a', 540)
    const b = NY('b', 600)
    const rd = await mount([a, b, P('p', 700)], { effects: { [a.id]: BOUNDARY, [b.id]: BOUNDARY }, unfolded: false })
    expect(el('ritual')!.dataset.unfolded).toBe('off')
    expect(el('ritual-all-happened-important')!.textContent).toBe('Wszystkie odbyły się wg planu (2)')
    await click(el('ritual-all-happened-important')!)
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(2)
  })

  it('telefon (zwarty układ): ten sam przycisk i to samo działanie', async () => {
    const rd = await mount([NY('a', 540), NY('b', 600)], { compact: true })
    expect(el('ritual-all-happened-parked')!.textContent).toBe('Wszystkie odbyły się wg planu (2)')
    await click(el('ritual-all-happened-parked')!)
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(2)
    expect(lastToast()).toMatchObject({ text: 'Potwierdzono wg planu: 2 bloki' })
  })
})
