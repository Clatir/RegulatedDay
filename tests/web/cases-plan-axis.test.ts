// @vitest-environment jsdom
/**
 * The mini-„Dziś” under the fields of „Zaplanuj…” (D658, D694): the day of the field „Dzień” drawn small, vertically – its blocks,
 * its free gaps (D624, the ones the places of D659 are looked for in), and the shadow of the sprawa (of a group – each one after another)
 * where it would stand at the day and the hour of the fields, the blocks it pushes apart (D367) at their new places. The count is the
 * write's own (`plannedOf` = `planningOf` / `planningOfGroup`): what the axis shows is what „Postaw na osi” / „Zaplanuj” writes. A click
 * on a gap puts the hour into the field (as typed); on a place gone by – nothing; on a block (D694) – its menu: „Godzina tutaj” and „Równolegle z „…””.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { setAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { caseItems } from '@shared/engine/cases'
import { computeDay } from '@shared/engine/day'
import { decompressBlockId } from '@shared/engine/decompress'
import { computeEnergy } from '@shared/engine/energy'
import { plDate } from '@shared/format'
import { dayFileFrom, planBlock, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { newRequest, newTask, requestFrom } from '@shared/model/requests'
import { DEFAULT_SESSIONS, settingsOn } from '@shared/model/settings'
import { logicalDayOf, placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { CasesPage } from '@renderer/features/cases/CasesPage'
import { caseFreeStart } from '@renderer/features/cases/gapSlots'
import { planningOfGroup } from '@renderer/features/cases/groupPlan'
import { PlanGroupDialog } from '@renderer/features/cases/PlanGroupDialog'
import { NO_BESIDE_TEXT, OWN_BLOCK_TEXT } from '@renderer/features/cases/PlanAxis'
import { besideGroupSuffix, besideSingleText, ownBlockIds, targetNameOf } from '@renderer/features/cases/besideText'
import { besideNotes, dayText } from '@renderer/features/cases/planBeside'
import { AXIS_COUNTING_TEXT, AXIS_UNREADABLE_TEXT, gapStartAt, previewText } from '@renderer/features/cases/planPreview'
import { useData } from '@renderer/store/data'
import { clearDayReads, setDayRetries, useDay, type DayModel } from '@renderer/store/day'
import { useGroupLine } from '@renderer/store/groupLine'
import { closeToast, useUi } from '@renderer/store/ui'
import { planToday } from '@renderer/features/week/weekCaseDrop'
import { block, lm, Scenario } from '../unit/engine/dsl'

const TODAY = logicalDayOf(Date.now())
const AT = placeLogical(TODAY, lm('08:00'))
const day = (n: number) => addDays(TODAY, n)
const data = useData.getState()
let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  // „Now” is 08:00 of today for the window, the axis and the search.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(AT)
  // The window's memory of the days read: none from another test (T3078).
  clearDayReads()
  // A read that fails is tried again (1.43.0) – here at once: the form's „Nie mogę…” comes after the last try.
  setDayRetries([0, 0])
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  setDayRetries()
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useGroupLine.setState({ lines: {} })
  delete (window as unknown as { rd?: unknown }).rd
  useData.setState(data, true)
  vi.useRealTimers()
})

const own = (id: string, at: string, min: number, fixed = false) => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), fixed })
/** A day's file: an ordinary day without its sessions, `blocks` yours. */
const fileOf = (date: string, blocks: ReturnType<typeof own>[]): RawRecord => ({ schema: 1, date, dayType: 'zwykly', sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: blocks.map((b) => ({ ...b })) })
/** A day full from the wake to the maximum (6:00–19:00). */
const fullDay = (date: string) => fileOf(date, [own(`full-${date}`, '06:00', 780)])
/** The 7 days full, but the ones given. */
const week = (given: Record<string, RawRecord>) => Object.fromEntries(Array.from({ length: 7 }, (_, i) => day(i)).map((d) => [d, given[d] ?? fullDay(d)]))
/** Today at 08:00: gaps 10:00–10:30 and 12:00–12:45 (to the maximum 19:00 taken). */
const todayTwoGaps = () => fileOf(TODAY, [own('a', '08:00', 120), own('b', '10:30', 90), own('c', '12:45', 375)])
/** Tomorrow: a gap 9:00–9:30. */
const tomorrowGap = () => fileOf(day(1), [own('x', '06:00', 180), own('y', '09:30', 570)])
/** Tomorrow: a gap 9:00–9:30, then y 9:30–10:30 and z 10:30–11:30 (flexible – pushed apart), free from 11:30. */
const tomorrowPush = () => fileOf(day(1), [own('x', '06:00', 180), own('y', '09:30', 60), own('z', '10:30', 60)])

const task = (id: string, estimateMin: number, age = 1) => newTask(id, Date.now() - age * 1000, TODAY, { title: `zadanie ${id}`, estimateMin, list: 'today' })!

/**
 * The folder behind the window: the days' files (`unread` – a read that fails now, `unknown` – a day whose log is not known, `pending` – a read
 * that does not answer), the edits collected, the counts of the bar's line „Przesunięto N”.
 */
function stub(records: RawRecord[], days: Record<string, RawRecord | null>, o: { unread?: string[]; unknown?: string[]; pending?: string[]; max?: number; changes?: unknown[]; events?: unknown[]; begun?: string[] } = {}) {
  const sent: EditEntry[][] = []
  const pushedLines: number[] = []
  const state = { records: [...records], days: { ...days } }
  const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: state.records, routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.filter((d) => d in state.days).map((d) => [d, state.days[d] ?? null])),
    caseDays: async (dates) => {
      const known = dates.filter((d) => d in state.days)
      return { files: Object.fromEntries(known.map((d) => [d, state.days[d] ?? null])), gone: Object.fromEntries(known.map((d) => [d, []])), begun: Object.fromEntries(known.map((d) => [d, o.begun ?? []])) }
    },
    dayData: async (date) => {
      if (o.pending?.includes(date)) return new Promise<never>(() => undefined)
      if (o.unread?.includes(date)) throw new Error('away')
      const unknown = o.unknown?.includes(date) ?? false
      return { date, dayFile: state.days[date] ?? null, nextFile: null, prevFile: null, events: o.events ?? [], complete: !unknown, unknown, away: false }
    },
    edit: async (entries) => (sent.push(entries), entries.map(() => ({ status: 'applied' as const }))),
    // The bar's line „Przesunięto N bloków · Cofnij” after a push.
    planPushed: async (_date, n) => void pushedLines.push(n),
    dataView: async () => view(),
    requestCounters: async () => ({ today: { count: 0, minutes: 0 }, week: { count: 0, minutes: 0 }, byPerson: {}, complete: true })
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
  // The energy off (the order of the places by the hour – `cases-gap-slots.test.ts`).
  useData.setState({ view: view(), rd: rdFrom({ general: { modules: { energy: false }, ...(o.max != null ? { parallelMax: o.max } : {}) }, ...(o.changes ? { settings: o.changes } : {}) }), requests: state.records.map((r) => requestFrom(r)!) })
  return { sent, days: state.days, pushedLines }
}

const q = <T extends HTMLElement = HTMLElement>(id: string, el: ParentNode = document) => el.querySelector<T>(`[data-testid="${id}"]`)
const all = (id: string, el: ParentNode = document) => [...el.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)]
const slots = (el: ParentNode = document) => all('gap-slot', el) as HTMLButtonElement[]
const num = (el: Element, attr: string) => Number(el.getAttribute(attr))
const render = async (node: Parameters<Root['render']>[0]) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
async function until(ok: () => boolean) {
  for (let i = 0; i < 200 && !ok(); i++) await settle()
  expect(ok()).toBe(true)
}
/** Types into a field the way a hand does, and leaves it (the field takes its text when it is left). */
async function typeIn(el: HTMLInputElement, text: string) {
  await act(async () => el.focus())
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, text)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => el.blur())
}
/** A click at `clientY` on `el` (laid at 100…`100 + height` px – the axis is vertical, D694) – with the mouse (`detail` 1), as a hand clicks a place of the axis. */
async function clickAt(el: HTMLElement, clientY: number, height: number) {
  Object.defineProperty(el, 'getBoundingClientRect', { configurable: true, value: () => ({ left: 0, right: 300, width: 300, top: 100, bottom: 100 + height, height, x: 0, y: 100, toJSON: () => ({}) }) })
  await act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientY, detail: 1 })))
}
/** The day's file after the edit `entries` laid on `base` (what the folder would hold). */
function laid(base: RawRecord | null, entries: EditEntry[] | undefined, date: string) {
  let out: unknown = base ?? {}
  for (const e of entries ?? []) if (e.rel === paths.day(date)) for (const f of e.edits) out = setAt(out, f.path, f.value)
  return dayFileFrom(out, date).blocks
}
/** The axis: its blocks (id → start, and the start before the change for a moved one), its gaps and shadows. */
const axis = (el: ParentNode = document) => ({
  date: q('plan-axis', el)?.getAttribute('data-date') ?? null,
  blocks: all('plan-axis-block', el).map((b) => ({ id: b.getAttribute('data-id'), start: num(b, 'data-start'), was: b.hasAttribute('data-was-start') ? num(b, 'data-was-start') : null, gone: b.hasAttribute('data-gone') })),
  gaps: all('plan-axis-gap', el).map((g) => [num(g, 'data-start'), num(g, 'data-end')]),
  shadows: all('plan-axis-shadow', el).map((s) => [num(s, 'data-start'), num(s, 'data-end')]),
  slots: all('plan-axis-slot', el).map((s) => num(s, 'data-start'))
})
const openRow = async (id: string) => {
  const row = document.querySelector<HTMLElement>(`[data-testid="case-row"][data-case="${id}"]`)!
  await act(async () => q('case-plan-open', row)!.click())
  return row
}

describe('D658 – oś pod polami „Zaplanuj” jednej sprawy', () => {
  it('dziś 08:00: bloki dnia, luki od teraz (10:00–10:30, 12:00–12:45), cień w proponowanym miejscu 10:00–10:30', async () => {
    stub([task('t1', 30)], week({ [TODAY]: todayTwoGaps(), [day(1)]: tomorrowGap() }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => axis(row).shadows.length > 0 && axis(row).gaps.length === 2)
    const a = axis(row)
    expect(a.date).toBe(TODAY)
    expect(a.blocks.map((b) => [b.id, b.start, b.was])).toEqual([
      ['a', lm('08:00'), null],
      ['b', lm('10:30'), null],
      ['c', lm('12:45'), null]
    ])
    expect(a.gaps).toEqual([
      [lm('10:00'), lm('10:30')],
      [lm('12:00'), lm('12:45')]
    ])
    expect(a.shadows).toEqual([[lm('10:00'), lm('10:30')]])
    expect(q<HTMLInputElement>('case-plan-start', row)!.value).toBe('10:00')
    expect(q('plan-axis-text', row)!.textContent).toBe('Stanie 10:00–10:30')
  })

  it('klik w lukę 12:00–12:45 wpisuje godzinę klikniętego miejsca (siatka 5 min, cała sprawa w luce), cień idzie za nią; nic nie zapisane; Enter na luce – jej początek', async () => {
    const s = stub([task('t1', 30)], week({ [TODAY]: todayTwoGaps() }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => axis(row).gaps.length === 2)
    const gap = () => all('plan-axis-gap', row)[1]!
    // 45 min over 450 px: 10 px a minute – 50 px in is 12:05.
    await clickAt(gap(), 150, 450)
    expect(q<HTMLInputElement>('case-plan-start', row)!.value).toBe('12:05')
    await until(() => axis(row).shadows[0]?.[0] === lm('12:05'))
    // Near its end: the sprawa still fits in the gap (12:15–12:45).
    await clickAt(gap(), 540, 450)
    expect(q<HTMLInputElement>('case-plan-start', row)!.value).toBe('12:15')
    await until(() => axis(row).shadows[0]?.[0] === lm('12:15'))
    // The keyboard (a click without a point): the gap's beginning.
    await act(async () => all('plan-axis-gap', row)[0]!.click())
    expect(q<HTMLInputElement>('case-plan-start', row)!.value).toBe('10:00')
    expect(s.sent).toEqual([])
  })

  it('luka dziś, której czas minął (teraz–10:30 o 10:28), nieklikalna – godzina zostaje', async () => {
    vi.setSystemTime(placeLogical(TODAY, lm('10:10')))
    stub([task('t1', 15)], week({ [TODAY]: fileOf(TODAY, [own('b', '10:30', 510)]) }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => axis(row).gaps.some((g) => g[0] === lm('10:10')))
    const before = q<HTMLInputElement>('case-plan-start', row)!.value
    vi.setSystemTime(placeLogical(TODAY, lm('10:28')))
    await act(async () => all('plan-axis-gap', row).find((g) => num(g, 'data-start') === lm('10:10'))!.click())
    expect(q<HTMLInputElement>('case-plan-start', row)!.value).toBe(before)
  })

  it('zmiana dnia w polu przelicza oś: jutro – jego bloki, luka 9:00–9:30 i cień w jego propozycji', async () => {
    stub([task('t1', 30)], week({ [TODAY]: todayTwoGaps(), [day(1)]: tomorrowGap() }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => axis(row).date === TODAY && axis(row).shadows.length > 0)
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(1)))
    await until(() => axis(row).date === day(1) && axis(row).blocks.some((b) => b.id === 'x'))
    const a = axis(row)
    expect(a.blocks.map((b) => b.id)).toEqual(['x', 'y'])
    expect(a.gaps).toEqual([[lm('09:00'), lm('09:30')]])
    expect(a.shadows).toEqual([[lm('09:00'), lm('09:30')]])
  })

  it('podgląd = zapis: jutro 9:15 rozsuwa y (9:30 → 9:45) i z (10:30 → 10:45) – cień i przesunięte stoją tam, gdzie „Postaw na osi” je zapisuje', async () => {
    const s = stub([task('t1', 30)], week({ [day(1)]: tomorrowPush() }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(1)))
    await until(() => axis(row).date === day(1) && axis(row).blocks.length === 3)
    await typeIn(q<HTMLInputElement>('case-plan-start', row)!, '9:15')
    await until(() => axis(row).shadows[0]?.[0] === lm('09:15'))
    const a = axis(row)
    expect(a.shadows).toEqual([[lm('09:15'), lm('09:45')]])
    const moved = a.blocks.filter((b) => b.was != null).map((b) => [b.id, b.was, b.start])
    expect(moved).toEqual([
      ['y', lm('09:30'), lm('09:45')],
      ['z', lm('10:30'), lm('10:45')]
    ])
    // The old place of each moved block stays drawn (dashed).
    expect(all('plan-axis-was', row).map((w) => [w.getAttribute('data-of'), num(w, 'data-start')])).toEqual([
      ['y', lm('09:30')],
      ['z', lm('10:30')]
    ])
    expect(q('plan-axis-text', row)!.textContent).toBe('Stanie 09:15–09:45 · przesunie 2 bloki')
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => s.sent.length > 0)
    const after = laid(tomorrowPush(), s.sent[0], day(1))
    expect(after.filter((b) => b.task === 't1').map((b) => b.startMin)).toEqual([a.shadows[0]![0]])
    expect(Object.fromEntries(after.filter((b) => b.id === 'y' || b.id === 'z').map((b) => [b.id, b.startMin]))).toEqual(Object.fromEntries(moved.map(([id, , to]) => [id, to])))
  })

  it('przesunięty blok w nowym miejscu ma przerywany obrys w kolorze mocnej krawędzi (categoryStrong), nie w surowym kolorze kategorii (T5875)', async () => {
    stub([task('t1', 30)], week({ [day(1)]: tomorrowPush() }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(1)))
    await until(() => axis(row).date === day(1) && axis(row).blocks.length === 3)
    await typeIn(q<HTMLInputElement>('case-plan-start', row)!, '9:15')
    await until(() => axis(row).blocks.some((b) => b.was != null))
    const moved = all('plan-axis-block', row).filter((b) => b.hasAttribute('data-was-start'))
    expect(moved.length).toBeGreaterThan(0)
    for (const b of moved) {
      const m = /^1px dashed (.+)$/.exec(b.style.outline)
      expect(m, b.style.outline).not.toBeNull()
      // jsdom keeps the shorthand as written: the colour goes through a border to be compared with the block's own edge.
      const probe = document.createElement('i')
      probe.style.borderColor = m![1]!
      expect(probe.style.borderColor).toBe(b.style.borderColor)
    }
  })

  it('cień na bloku stałym – czerwonawy z „nachodzi na …”, nic nie zablokowane: „Postaw na osi” stawia go tam jak dotąd', async () => {
    const s = stub([task('t1', 30)], week({ [day(1)]: fileOf(day(1), [own('x', '06:00', 180), own('f', '10:00', 60, true)]) }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(1)))
    await until(() => axis(row).date === day(1) && axis(row).blocks.some((b) => b.id === 'f'))
    await typeIn(q<HTMLInputElement>('case-plan-start', row)!, '9:45')
    await until(() => axis(row).shadows[0]?.[0] === lm('09:45'))
    expect(q('plan-axis-shadow', row)!.getAttribute('data-clash')).toBe('true')
    expect(q('plan-axis-text', row)!.textContent).toMatch(/^Stanie 09:45–10:15 · nachodzi na „.+”$/)
    // The fixed block is not pushed.
    expect(axis(row).blocks.find((b) => b.id === 'f')).toMatchObject({ start: lm('10:00'), was: null })
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => s.sent.length > 0)
    expect(laid(null, s.sent[0], day(1)).filter((b) => b.task === 't1').map((b) => b.startMin)).toEqual([lm('09:45')])
  })

  it('sprawa zaplanowana już jutro 9:00: jej stary blok nie zajmuje miejsca (luka 9:00–9:30) i zejdzie z osi (przerywany); klik tam – tam stanie', async () => {
    const planned = { ...task('t1', 30), day: day(1), block: 'old', state: 'planned' }
    const file = fileOf(day(1), [own('x', '06:00', 180), { ...own('old', '09:00', 30), task: 't1' } as ReturnType<typeof own>, own('y', '09:30', 570)])
    const s = stub([planned], week({ [day(1)]: file }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => axis(row).date === day(1) && axis(row).shadows.length > 0)
    expect(axis(row).gaps).toEqual([[lm('09:00'), lm('09:30')]])
    expect(axis(row).blocks.find((b) => b.id === 'old')).toMatchObject({ gone: true })
    await act(async () => all('plan-axis-gap', row)[0]!.click())
    await until(() => axis(row).shadows[0]?.[0] === lm('09:00'))
    expect(axis(row).blocks.filter((b) => b.was != null)).toEqual([])
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => s.sent.length > 0)
    const after = laid(file, s.sent[0], day(1))
    expect(after.map((b) => [b.id === 'old' ? 'old' : b.task ?? b.id, b.startMin])).toEqual([
      ['x', lm('06:00')],
      ['y', lm('09:30')],
      ['t1', lm('09:00')]
    ])
  })

  it('dzień, którego log jest nieznany, i odczyt, który się nie udał – komunikat zamiast osi (bez bloków i luk); odczyt w toku – „Liczę dzień…”', async () => {
    stub([task('t1', 30)], week({ [day(2)]: tomorrowGap(), [day(3)]: tomorrowGap(), [day(4)]: tomorrowGap() }), { unknown: [day(2)], unread: [day(3)], pending: [day(4)] })
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(2)))
    await until(() => q('plan-axis-note', row)?.textContent === AXIS_UNREADABLE_TEXT)
    expect(axis(row)).toMatchObject({ date: null, blocks: [], gaps: [], shadows: [] })
    // The read of the day fails (review r1): not „Liczę dzień…” for ever – the day cannot be read now (T3073).
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(3)))
    await until(() => q('plan-axis-note', row)?.textContent === AXIS_UNREADABLE_TEXT)
    expect(axis(row)).toMatchObject({ date: null, blocks: [], gaps: [], shadows: [] })
    // A read that has not answered yet: still being read.
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(4)))
    await until(() => q('plan-axis-note', row)?.textContent === AXIS_COUNTING_TEXT)
    for (let i = 0; i < 10; i++) await settle()
    expect(q('plan-axis-note', row)!.textContent).toBe(AXIS_COUNTING_TEXT)
    expect(axis(row)).toMatchObject({ date: null, blocks: [], gaps: [], shadows: [] })
  })

  it('przycisk miejsca D659 przestawia oś na swój dzień i cień na swoją godzinę; miejsca z przycisków zaznaczone na osi', async () => {
    stub([task('t1', 30)], week({ [TODAY]: todayTwoGaps(), [day(1)]: tomorrowGap() }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => slots(row).length === 3 && axis(row).slots.length === 2)
    expect(axis(row).slots).toEqual([lm('10:00'), lm('12:00')])
    await act(async () => slots(row)[2]!.click())
    await until(() => axis(row).date === day(1) && axis(row).shadows[0]?.[0] === lm('09:00'))
    expect(axis(row).slots).toEqual([lm('09:00')])
    expect(axis(row).shadows).toEqual([[lm('09:00'), lm('09:30')]])
  })
})

describe('D658 – oś „Od której?” grupy', () => {
  it('cienie wszystkich spraw jedna za drugą, przesunięte bloki – podgląd = zapis „Zaplanuj”; klik w lukę wpisuje godzinę', async () => {
    const records = [task('a', 30, 1), task('b', 15, 2)]
    const s = stub(records, week({ [day(1)]: tomorrowPush() }))
    const items = caseItems(
      records.map((r) => requestFrom(r)!),
      TODAY,
      () => null
    )
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await typeIn(q<HTMLInputElement>('plan-group-date')!, plDate(day(1)))
    await until(() => axis().date === day(1) && axis().blocks.length === 3)
    // The gap 9:00–9:30 over 300 px: 10 px a minute – a click 10 px in is 9:01 → 9:00 on the grid.
    await clickAt(all('plan-axis-gap').find((g) => num(g, 'data-start') === lm('09:00'))!, 110, 300)
    expect(q<HTMLInputElement>('plan-group-start')!.value).toBe('09:00')
    await until(() => axis().shadows[0]?.[0] === lm('09:00'))
    const a = axis()
    expect(a.shadows).toEqual([
      [lm('09:00'), lm('09:30')],
      [lm('09:30'), lm('09:45')]
    ])
    const moved = a.blocks.filter((b) => b.was != null).map((b) => [b.id, b.was, b.start])
    expect(moved).toEqual([
      ['y', lm('09:30'), lm('09:45')],
      ['z', lm('10:30'), lm('10:45')]
    ])
    expect(q('plan-axis-text')!.textContent).toBe('Staną 09:00–09:45 · przesunie 2 bloki')
    expect(s.sent).toEqual([])
    await act(async () => q('plan-group-save')!.click())
    await until(() => s.sent.length > 0)
    const after = laid(tomorrowPush(), s.sent[0], day(1))
    expect(after.filter((b) => b.task).map((b) => [b.task, b.startMin])).toEqual([
      ['a', a.shadows[0]![0]],
      ['b', a.shadows[1]![0]]
    ])
    expect(Object.fromEntries(after.filter((b) => b.id === 'y' || b.id === 'z').map((b) => [b.id, b.startMin]))).toEqual(Object.fromEntries(moved.map(([id, , to]) => [id, to])))
  })
})

describe('D658 – miejsce z kliknięcia i podpis osi (czyste)', () => {
  const gap = { startMin: lm('12:00'), endMin: lm('12:45') }

  it('kliknięty punkt na siatce 5 min, przycięty tak, by cała sprawa stała w luce; luka krótsza od sprawy – jej początek', () => {
    expect(gapStartAt(gap, lm('12:06'), 30)).toBe(lm('12:05'))
    expect(gapStartAt(gap, lm('12:44'), 30)).toBe(lm('12:15'))
    expect(gapStartAt(gap, lm('11:00'), 30)).toBe(lm('12:00'))
    expect(gapStartAt(gap, lm('12:30'), 60)).toBe(lm('12:00'))
    // A gap that starts off the grid: its first point of the grid.
    expect(gapStartAt({ startMin: lm('10:07'), endMin: lm('11:00') }, lm('10:07'), 15)).toBe(lm('10:10'))
  })

  it('dziś nie przed teraz: część minionej luki odpada, luka cała minięta – nic', () => {
    expect(gapStartAt(gap, lm('12:00'), 15, lm('12:21'))).toBe(lm('12:25'))
    expect(gapStartAt(gap, lm('12:00'), 15, lm('12:43'))).toBeNull()
  })

  it('podpis: „Stanie 10:00–10:30”, grupa „Staną …”, przesunięte (tyle, ile zapis rozsuwa) i nachodzenie', () => {
    const shadow = (s: string, e: string, clash: string | null = null) => ({ id: s, title: 'x', color: '#fff', startMin: lm(s), endMin: lm(e), clash })
    const p = (shadows: ReturnType<typeof shadow>[], pushed = 0) => ({ shadows, pushed })
    expect(previewText(p([]))).toBe('')
    expect(previewText(p([shadow('10:00', '10:30')]))).toBe('Stanie 10:00–10:30')
    expect(previewText(p([shadow('10:00', '10:30'), shadow('10:30', '10:45')], 1))).toBe('Staną 10:00–10:45 · przesunie 1 blok')
    expect(previewText(p([shadow('09:45', '10:15', 'Sesja NY')]))).toBe('Stanie 09:45–10:15 · nachodzi na „Sesja NY”')
  })
})

describe('D658 – przegląd r1', () => {
  it('blok „po:” starym bloku sprawy schodzi z osi razem z nim (kaskada kotwic jak `dayPlan`) – jak plik po zapisie (T3070)', async () => {
    const planned = { ...task('t1', 30), day: day(1), block: 'old', state: 'planned' }
    const anchored = { ...block({ id: 'B', cat: 'inne', after: 'old', min: 30, origin: 'user' }), fixed: false } as ReturnType<typeof own>
    const file = fileOf(day(1), [own('x', '06:00', 180), { ...own('old', '09:00', 30), task: 't1' } as ReturnType<typeof own>, anchored])
    const s = stub([planned], week({ [day(1)]: file }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => axis(row).date === day(1) && axis(row).blocks.some((b) => b.id === 'B'))
    await typeIn(q<HTMLInputElement>('case-plan-start', row)!, '15:00')
    await until(() => axis(row).shadows[0]?.[0] === lm('15:00'))
    expect(axis(row).blocks.filter((b) => b.gone).map((b) => b.id)).toEqual(['old', 'B'])
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => s.sent.length > 0)
    // The day read again after the write: no „old”, and „B” – anchored to it – is not on the axis either.
    s.days[day(1)] = { ...file, blocks: laid(file, s.sent[0], day(1)) } as unknown as RawRecord
    act(() => useData.setState((st) => ({ stamp: st.stamp + 1 })))
    const again = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', again)!, plDate(day(1)))
    await until(() => axis(again).date === day(1) && axis(again).blocks.some((b) => b.id === 'x'))
    expect(axis(again).blocks.map((b) => b.id).filter((id) => id === 'B' || id === 'old')).toEqual([])
  })

  it('grupa dziś za biegnącym do 10:30 blokiem: a(30), b(15) od 10:00 – plan po zmianie ma nowe bloki na ich startach, jak zapis (T3071)', () => {
    const D = '2099-03-02'
    const sc = new Scenario({ date: D, plan: [block({ id: 'r', cat: 'inne', at: '09:00', min: 90, origin: 'user' }), block({ id: 'z', cat: 'inne', at: '11:00', min: 30, origin: 'user' })] }).observe('07:00', null).start('r', '09:00')
    const ctx = sc.contextAt(sc.at('10:00'))
    const model = { date: D, ctx, state: computeDay(ctx), data: { dayFile: null } } as unknown as DayModel
    const a = requestFrom(newTask('a', placeLogical(D, 600), D, { title: 'a', estimateMin: 30, list: 'today' })!)!
    const b = requestFrom(newTask('b', placeLogical(D, 600) - 1000, D, { title: 'b', estimateMin: 15, list: 'today' })!)!
    const p = planningOfGroup(model, D, [a, b], lm('10:00'))
    // The write: each sprawa from its start one after another (`planCases`), the pushed ones of the day at theirs – nothing else.
    expect(p.blocks.map((x) => x.startMin)).toEqual([lm('10:00'), lm('10:30')])
    const written = new Map([...p.blocks.map((x) => [x.id, x.startMin] as const), ...p.pushed.map((x) => [x.block.id, x.startMin] as const)])
    for (const x of p.after) expect([x.id, x.startMin]).toEqual([x.id, written.get(x.id) ?? model.ctx.plan.find((y) => y.id === x.id)!.startMin])
  })

  it('klik w lukę tam, gdzie po zmianie stoi przesunięty blok albo cień – nic; obok – godzina (T3072)', async () => {
    stub([task('t1', 30)], week({ [day(1)]: tomorrowPush() }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(1)))
    await until(() => axis(row).date === day(1) && axis(row).blocks.length === 3)
    await typeIn(q<HTMLInputElement>('case-plan-start', row)!, '9:15')
    await until(() => axis(row).blocks.some((b) => b.id === 'z' && b.start === lm('10:45')))
    const gapAt = (start: string) => all('plan-axis-gap', row).find((g) => num(g, 'data-start') === lm(start))!
    const start = () => q<HTMLInputElement>('case-plan-start', row)!.value
    // z pushed to 10:45–11:45 lies over the gap from 11:30 (to 19:00 – 450 min over 450 px): 11:40 is under it.
    await clickAt(gapAt('11:30'), 110, 450)
    expect(start()).toBe('09:15')
    // The shadow 9:15–9:45 lies over the gap 9:00–9:30 (300 px – 10 px a minute): 9:20 is under it; 9:05 is free – the sprawa of
    // 30 min stands in that gap from 9:00 only.
    await clickAt(gapAt('09:00'), 300, 300)
    expect(start()).toBe('09:15')
    await clickAt(gapAt('09:00'), 150, 300)
    expect(start()).toBe('09:00')
  })

  it('„przesunie N” – tyle, ile zapis rozsuwa (jak „Przesunięto N” paska), nie blok „po:”, który idzie za przesuniętym (T3074)', async () => {
    const tail = { ...block({ id: 'w', cat: 'inne', after: 'z', min: 30, origin: 'user' }), fixed: false } as ReturnType<typeof own>
    const file = fileOf(day(1), [own('x', '06:00', 180), own('y', '09:30', 60), own('z', '10:30', 60), tail])
    const s = stub([task('t1', 30)], week({ [day(1)]: file }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(1)))
    await until(() => axis(row).date === day(1) && axis(row).blocks.length === 4)
    await typeIn(q<HTMLInputElement>('case-plan-start', row)!, '9:15')
    await until(() => axis(row).shadows[0]?.[0] === lm('09:15'))
    expect(axis(row).blocks.filter((b) => b.was != null).map((b) => b.id)).toEqual(['y', 'z', 'w'])
    expect(q('plan-axis-text', row)!.textContent).toBe('Stanie 09:15–09:45 · przesunie 2 bloki')
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => s.pushedLines.length > 0)
    expect(s.pushedLines).toEqual([2])
  })

  it('liczenie podglądu, które się nie udało, mówi o tym w konsoli wersji deweloperskiej (T3075)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const records = [task('a', 15, 1)]
      stub(records, week({ [TODAY]: todayTwoGaps() }))
      // A record the count cannot make a block of.
      const items = caseItems(
        records.map((r) => requestFrom(r)!),
        TODAY,
        () => null
      ).map((x) => ({ ...x, record: { ...x.record, steps: undefined as unknown as typeof x.record.steps } }))
      await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
      await until(() => warn.mock.calls.some((c) => String(c[0]).includes('oś dnia')))
    } finally {
      warn.mockRestore()
    }
  })

  it('luka dziś, której początek idzie za zegarem, zostaje tym samym przyciskiem – fokus nie ucieka (T3076)', async () => {
    vi.setSystemTime(placeLogical(TODAY, lm('10:10')))
    stub([task('t1', 15)], week({ [TODAY]: fileOf(TODAY, [own('b', '10:30', 510)]) }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => axis(row).gaps.some((g) => g[0] === lm('10:10')))
    const gap = all('plan-axis-gap', row).find((g) => num(g, 'data-start') === lm('10:10'))!
    await act(async () => gap.focus())
    vi.setSystemTime(placeLogical(TODAY, lm('10:16')))
    act(() => useData.setState((st) => ({ stamp: st.stamp + 1 })))
    await until(() => axis(row).gaps.some((g) => g[0] === lm('10:20')))
    expect(document.activeElement).toBe(gap)
    expect(num(gap, 'data-start')).toBe(lm('10:20'))
  })

  it('propozycja godziny liczona bez własnego starego bloku sprawy – jak luki osi i miejsca D659 (T3077)', async () => {
    const planned = { ...task('t1', 30), day: day(1), block: 'old', state: 'planned' }
    // Tomorrow full from the wake but for the sprawa's own block 9:00–9:30.
    const file = fileOf(day(1), [own('x', '06:00', 180), { ...own('old', '09:00', 30), task: 't1' } as ReturnType<typeof own>, own('y', '09:30', 570)])
    stub([planned], week({ [day(1)]: file }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => axis(row).date === day(1) && axis(row).shadows.length > 0)
    expect(q<HTMLInputElement>('case-plan-start', row)!.value).toBe('09:00')
    act(() => root!.unmount())
    host!.remove()
    // The same for a group (`groupFreeStart`).
    const items = caseItems([requestFrom(planned)!], TODAY, () => null)
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await typeIn(q<HTMLInputElement>('plan-group-date')!, plDate(day(1)))
    await until(() => axis().date === day(1) && axis().shadows.length > 0)
    expect(q<HTMLInputElement>('plan-group-start')!.value).toBe('09:00')
  })
})

describe('D658 – przegląd r2', () => {
  /** The sprawa „t1” planned on `date` in its own block „old” at 7:00 (30 min, not begun). */
  const plannedOn = (date: string) => ({ ...task('t1', 30), day: date, block: 'old', state: 'planned' })
  const oldAt7 = (date: string) => ({ ...own('old', '07:00', 30), task: 't1' }) as ReturnType<typeof own>

  it('odczyt dnia, który się nie udał po wcześniej udanym – „Nie mogę teraz odczytać…”, nie stary dzień z pamięci (T3078)', async () => {
    const o: { unread?: string[] } = {}
    stub([task('t1', 30)], week({ [day(3)]: tomorrowGap() }), o)
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(3)))
    await until(() => axis(row).date === day(3) && axis(row).blocks.some((b) => b.id === 'x'))
    o.unread = [day(3)]
    act(() => useData.setState((st) => ({ stamp: st.stamp + 1 })))
    await until(() => q('plan-axis-note', row)?.textContent === AXIS_UNREADABLE_TEXT)
    expect(axis(row)).toMatchObject({ date: null, blocks: [], gaps: [], shadows: [] })
  })

  it('powrót na dzień, którego odczyt się nie udał: w trakcie nowego odczytu „Liczę dzień…”, nie „Nie mogę…” (T3078)', async () => {
    const o: { unread?: string[]; pending?: string[] } = { unread: [day(3)], pending: [day(4)] }
    stub([task('t1', 30)], week({}), o)
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(3)))
    await until(() => q('plan-axis-note', row)?.textContent === AXIS_UNREADABLE_TEXT)
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(4)))
    await until(() => q('plan-axis-note', row)?.textContent === AXIS_COUNTING_TEXT)
    // Back on the day: it is read again now (no answer yet).
    o.unread = []
    o.pending = [day(3), day(4)]
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(3)))
    for (let i = 0; i < 10; i++) await settle()
    expect(q('plan-axis-note', row)!.textContent).toBe(AXIS_COUNTING_TEXT)
  })

  it('„Zaplanuj” przy dniu, którego nie da się odczytać, nic nie odkłada: gdy dzień potem się odczyta – nic nie zapisane; „Postaw na osi” – też nic (T3078)', async () => {
    const records = [task('a', 30, 1)]
    const o: { unread?: string[] } = { unread: [day(3)] }
    const s = stub(records, week({ [day(3)]: tomorrowGap() }), o)
    const items = caseItems(
      records.map((r) => requestFrom(r)!),
      TODAY,
      () => null
    )
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await typeIn(q<HTMLInputElement>('plan-group-date')!, plDate(day(3)))
    await until(() => q('plan-axis-note')?.textContent === AXIS_UNREADABLE_TEXT)
    await act(async () => q('plan-group-save')!.click())
    // The day can be read again: nothing waited for it.
    o.unread = []
    act(() => useData.setState((st) => ({ stamp: st.stamp + 1 })))
    await until(() => axis().date === day(3))
    for (let i = 0; i < 10; i++) await settle()
    expect(s.sent).toEqual([])
    act(() => root!.unmount())
    host!.remove()
    // One sprawa: a day read before, its read failing now – „Postaw na osi” writes nothing.
    const o2: { unread?: string[] } = {}
    const s2 = stub([task('t1', 30)], week({ [day(3)]: tomorrowGap() }), o2)
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(3)))
    await until(() => axis(row).date === day(3))
    o2.unread = [day(3)]
    act(() => useData.setState((st) => ({ stamp: st.stamp + 1 })))
    await until(() => q('plan-axis-note', row)?.textContent === AXIS_UNREADABLE_TEXT)
    await act(async () => q('case-plan-save', row)!.click())
    for (let i = 0; i < 10; i++) await settle()
    expect(s2.sent).toEqual([])
  })

  it('dzień miniony: stary blok sprawy (wczoraj 7:00) nie schodzi z osi – zapis go zostawia (historia); podgląd = zapis (T3079)', async () => {
    const yesterday = day(-1)
    const file = fileOf(yesterday, [oldAt7(yesterday)])
    const s = stub([plannedOn(yesterday)], { ...week({}), [yesterday]: file })
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(yesterday))
    await until(() => axis(row).date === yesterday && axis(row).shadows.length > 0)
    expect(axis(row).blocks.find((b) => b.id === 'old')).toMatchObject({ gone: false, start: lm('07:00') })
    // A day gone by has no gaps (nothing from now on): none to click.
    expect(axis(row).gaps).toEqual([])
    await typeIn(q<HTMLInputElement>('case-plan-start', row)!, '8:00')
    await until(() => axis(row).shadows[0]?.[0] === lm('08:00'))
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => s.sent.length > 0)
    const after = laid(file, s.sent[0], yesterday)
    expect(after.map((b) => [b.id === 'old' ? 'old' : 'new', b.task, b.startMin])).toEqual([
      ['old', 't1', lm('07:00')],
      ['new', 't1', axis(row).shadows[0]?.[0] ?? lm('08:00')]
    ])
  })

  it('wspólna propozycja „Zaplanuj” (panele „Dziś” i „Tydzień”, formularz): bez własnego starego bloku tylko od dziś (T3079)', () => {
    const D = '2099-03-02'
    const sc = new Scenario({ date: D, plan: [{ ...block({ id: 'old', cat: 'inne', at: '07:00', min: 30, origin: 'user' }), task: 't1' }] }).observe('05:00', null)
    const ctx = sc.contextAt(sc.at('05:00'))
    const state = computeDay(ctx)
    const model = { date: D, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }), data: { dayFile: null }, dayFile: null } as unknown as DayModel
    const r = requestFrom({ ...newTask('t1', placeLogical(D, 300), D, { title: 'x', estimateMin: 30, list: 'today' })!, day: D, block: 'old', state: 'planned' })!
    const where = { isToday: false, nowMin: 0, wakeMin: lm('06:00') }
    // A day to come: the own block is taken out – its place 7:00 is free.
    expect(caseFreeStart(model, D, [r], where, 30)).toBe(lm('07:00'))
    // The same day gone by: the old block stays (history) – the place is after it.
    expect(caseFreeStart(model, addDays(D, 1), [r], where, 30)).toBe(lm('07:30'))
  })

  it('„Zaplanuj” wiersza panelu w „Tygodniu” (`planToday`): dziś w miejscu własnego starego bloku, jak formularz (T3079)', async () => {
    vi.setSystemTime(placeLogical(TODAY, lm('06:30')))
    // Today from 6:30: the sprawa's own block 6:30–7:00, then taken to 19:00 – its own place is the nearest free one.
    const file = fileOf(TODAY, [{ ...own('old', '06:30', 30), task: 't1' } as ReturnType<typeof own>, own('y', '07:00', 720)])
    const s = stub([plannedOn(TODAY)], week({ [TODAY]: file }))
    const [x] = caseItems([requestFrom(plannedOn(TODAY))!], TODAY, () => null)
    await act(async () => planToday(x!, TODAY))
    await until(() => s.sent.length > 0)
    expect(laid(file, s.sent[0], TODAY).filter((b) => b.task === 't1').map((b) => b.startMin)).toEqual([lm('06:30')])
  })

  it('ostrzeżenie w konsoli raz na tę samą porażkę liczenia, nie przy każdym przeliczeniu dnia (T3075)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const records = [task('a', 15, 1)]
      stub(records, week({ [TODAY]: todayTwoGaps() }))
      const items = caseItems(
        records.map((r) => requestFrom(r)!),
        TODAY,
        () => null
      ).map((x) => ({ ...x, record: { ...x.record, steps: undefined as unknown as typeof x.record.steps } }))
      await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
      const said = () => warn.mock.calls.filter((c) => String(c[0]).includes('oś dnia')).length
      await until(() => said() > 0)
      const once = said()
      // The day read and counted again (the data changed): the same failure – nothing said again.
      act(() => useData.setState((st) => ({ stamp: st.stamp + 1 })))
      for (let i = 0; i < 20; i++) await settle()
      expect(said()).toBe(once)
    } finally {
      warn.mockRestore()
    }
  })
})

describe('D658 – przegląd r3', () => {
  /** Day 3 read, then its read fails, then day 4 (being read), then day 3 again while its read does not answer yet. */
  async function backOnFailedDay(o: { unread?: string[]; pending?: string[] }, dateField: () => HTMLInputElement, note: () => string | null | undefined) {
    await typeIn(dateField(), plDate(day(3)))
    await until(() => axis().date === day(3))
    o.unread = [day(3)]
    act(() => useData.setState((st) => ({ stamp: st.stamp + 1 })))
    await until(() => note() === AXIS_UNREADABLE_TEXT)
    o.pending = [day(4)]
    await typeIn(dateField(), plDate(day(4)))
    await until(() => note() === AXIS_COUNTING_TEXT)
    o.unread = []
    o.pending = [day(3), day(4)]
    await typeIn(dateField(), plDate(day(3)))
    for (let i = 0; i < 10; i++) await settle()
  }

  it('powrót na dzień, którego odczyt zawiódł po udanym: kopia z pamięci (jak w całej aplikacji), dopóki nowy odczyt nie zawiedzie – wtedy komunikat (T3078)', async () => {
    const o: { unread?: string[]; pending?: string[] } = {}
    stub([task('t1', 30)], week({ [day(3)]: tomorrowGap() }), o)
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    const note = () => q('plan-axis-note', row)?.textContent
    await backOnFailedDay(o, () => q<HTMLInputElement>('case-plan-date', row)!, note)
    // Being read again: the day as last read stands meanwhile – its axis, its proposal.
    expect(axis(row).date).toBe(day(3))
    expect(axis(row).blocks.map((b) => b.id)).toEqual(['x', 'y'])
    expect(q<HTMLInputElement>('case-plan-start', row)!.value).toBe('09:00')
    // The new read fails: the line, not the old axis.
    o.pending = [day(4)]
    o.unread = [day(3)]
    act(() => useData.setState((st) => ({ stamp: st.stamp + 1 })))
    await until(() => note() === AXIS_UNREADABLE_TEXT)
    expect(axis(row).date).toBeNull()
    expect(q<HTMLButtonElement>('case-plan-save', row)!.disabled).toBe(true)
  })

  it('`useDay` jak przed D658: dzień z pamięci od razu i przy odczycie, który zawodzi – nie „Liczę dzień…” (ekrany „Dziś”, okienka) (T3078)', async () => {
    const o: { unread?: string[] } = {}
    stub([], week({ [day(3)]: tomorrowGap() }), o)
    const Probe = () => createElement('span', { 'data-testid': 'probe' }, useDay(day(3))?.date ?? 'brak')
    await render(createElement(Probe))
    await until(() => q('probe')!.textContent === day(3))
    act(() => root!.unmount())
    host!.remove()
    // Mounted again with its read failing now: the window's memory at once, and it stays.
    o.unread = [day(3)]
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    act(() => root!.render(createElement(Probe)))
    expect(q('probe')!.textContent).toBe(day(3))
    for (let i = 0; i < 10; i++) await settle()
    expect(q('probe')!.textContent).toBe(day(3))
  })

  it('„Od której?” dla dnia jeszcze nieczytanego: „Zaplanuj” włączone (plan czeka na dzień, D530), z podpowiedzią „Liczę dzień…” (T3078)', async () => {
    const records = [task('a', 30, 1)]
    stub(records, week({}), { pending: [day(4)] })
    const items = caseItems(
      records.map((r) => requestFrom(r)!),
      TODAY,
      () => null
    )
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await typeIn(q<HTMLInputElement>('plan-group-date')!, plDate(day(4)))
    await until(() => q('plan-axis-note')?.textContent === AXIS_COUNTING_TEXT)
    const plan = q<HTMLButtonElement>('plan-group-save')!
    expect([plan.disabled, plan.title]).toEqual([false, AXIS_COUNTING_TEXT])
  })

  it('ostrzeżenie wraca, gdy to samo liczenie po udanym znów zawiedzie (zbiór nie rośnie bez końca) (T3075)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const records = [task('a', 15, 1)]
      stub(records, week({ [TODAY]: todayTwoGaps() }))
      const good = caseItems(
        records.map((r) => requestFrom(r)!),
        TODAY,
        () => null
      )
      const broken = good.map((x) => ({ ...x, record: { ...x.record, steps: undefined as unknown as typeof x.record.steps } }))
      const dialog = (items: typeof good) => createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined })
      const said = () => warn.mock.calls.filter((c) => String(c[0]).includes('oś dnia')).length
      await render(dialog(broken))
      await until(() => said() === 1)
      // The same sprawy (the same key), counted well at another hour.
      await act(async () => root!.render(dialog(good)))
      await typeIn(q<HTMLInputElement>('plan-group-start')!, '9:00')
      await until(() => axis().shadows.length > 0)
      // And failing again: said again.
      await act(async () => root!.render(dialog(broken)))
      await typeIn(q<HTMLInputElement>('plan-group-start')!, '9:30')
      await until(() => said() === 2)
    } finally {
      warn.mockRestore()
    }
  })

  it('oba liczenia miejsca rzucają – bez propozycji (null), bez wyjątku z kliknięcia (T3079)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const D = '2099-03-02'
      const sc = new Scenario({ date: D, plan: [{ ...block({ id: 'old', cat: 'inne', at: '07:00', min: 30, origin: 'user' }), task: 't1' }] }).observe('05:00', null)
      const ctx = sc.contextAt(sc.at('05:00'))
      // No energy known (the day without the old block cannot be counted) and no state of the day (the place on it cannot either).
      const model = { date: D, ctx, state: undefined, data: { dayFile: null }, dayFile: null } as unknown as DayModel
      const r = requestFrom({ ...newTask('t1', placeLogical(D, 300), D, { title: 'x', estimateMin: 30, list: 'today' })!, day: D, block: 'old', state: 'planned' })!
      expect(caseFreeStart(model, D, [r], { isToday: false, nowMin: 0, wakeMin: lm('06:00') }, 30)).toBeNull()
      expect(warn.mock.calls.filter((c) => String(c[0]).includes('Zaplanuj')).length).toBe(2)
    } finally {
      warn.mockRestore()
    }
  })

  it('dzień, którego odczyt się nie udał: „Postaw na osi” i „Zaplanuj” wyłączone z „Nie mogę teraz odczytać tego dnia.”, bez propozycji godziny (T3078)', async () => {
    const o: { unread?: string[] } = {}
    stub([task('t1', 30)], week({ [day(3)]: tomorrowGap() }), o)
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(3)))
    await until(() => axis(row).date === day(3) && q<HTMLInputElement>('case-plan-start', row)!.value !== '')
    o.unread = [day(3)]
    act(() => useData.setState((st) => ({ stamp: st.stamp + 1 })))
    await until(() => q('plan-axis-note', row)?.textContent === AXIS_UNREADABLE_TEXT)
    const save = q<HTMLButtonElement>('case-plan-save', row)!
    expect([save.disabled, save.title]).toEqual([true, AXIS_UNREADABLE_TEXT])
    expect(q<HTMLInputElement>('case-plan-start', row)!.value).toBe('')
    act(() => root!.unmount())
    host!.remove()
    const records = [task('a', 30, 1)]
    const o2: { unread?: string[] } = { unread: [day(3)] }
    stub(records, week({ [day(3)]: tomorrowGap() }), o2)
    const items = caseItems(
      records.map((r) => requestFrom(r)!),
      TODAY,
      () => null
    )
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await typeIn(q<HTMLInputElement>('plan-group-date')!, plDate(day(3)))
    await until(() => q('plan-axis-note')?.textContent === AXIS_UNREADABLE_TEXT)
    const plan = q<HTMLButtonElement>('plan-group-save')!
    expect([plan.disabled, plan.title]).toEqual([true, AXIS_UNREADABLE_TEXT])
    expect(q<HTMLInputElement>('plan-group-start')!.value).toBe('')
  })

  it('ostrzeżenie o tej samej porażce nie wraca, gdy między nimi zawiodło liczenie innego dnia (T3075)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const records = [task('a', 15, 1)]
      stub(records, week({ [TODAY]: todayTwoGaps(), [day(1)]: tomorrowGap() }))
      const items = caseItems(
        records.map((r) => requestFrom(r)!),
        TODAY,
        () => null
      ).map((x) => ({ ...x, record: { ...x.record, steps: undefined as unknown as typeof x.record.steps } }))
      await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
      const said = () => warn.mock.calls.filter((c) => String(c[0]).includes('oś dnia')).length
      await until(() => said() === 1)
      // Tomorrow typed: its own failure (a second one), then today again – the first one, said already.
      await typeIn(q<HTMLInputElement>('plan-group-start')!, '9:00')
      await typeIn(q<HTMLInputElement>('plan-group-date')!, plDate(day(1)))
      await until(() => said() === 2)
      await typeIn(q<HTMLInputElement>('plan-group-date')!, plDate(TODAY))
      for (let i = 0; i < 20; i++) await settle()
      expect(said()).toBe(2)
    } finally {
      warn.mockRestore()
    }
  })

  it('„Zaplanuj” w panelu przy „Dziś” liczy miejsce `caseFreeStart` – bez własnego starego bloku (okablowanie strony; liczenie – testy wyżej) (T3079)', async () => {
    const { readFileSync } = await import('node:fs')
    const page = readFileSync('src/renderer/features/today/TodayPage.tsx', 'utf8')
    expect(page).toContain('const planCaseNext = (x: CaseItem) => {' + String.fromCharCode(10) + '    const start = caseFreeStart(model, today, [x.record], ')
    expect(page).toContain('if (start != null) planCaseOne(x.record.id, start)')
    expect(page).toContain('onPlan={planCaseNext}')
    const week = readFileSync('src/renderer/features/week/weekCaseDrop.ts', 'utf8')
    expect(week).toContain('const start = caseFreeStart(model, today, [x.record], ')
  })

  it('liczenie dnia bez starego bloku, które rzuca – miejsce z dnia, jaki jest (dawne), ostrzeżenie w konsoli; klik się nie kończy błędem (T3079)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const D = '2099-03-02'
      const sc = new Scenario({ date: D, plan: [{ ...block({ id: 'old', cat: 'inne', at: '07:00', min: 30, origin: 'user' }), task: 't1' }] }).observe('05:00', null)
      const ctx = sc.contextAt(sc.at('05:00'))
      // No energy known: the day without the old block cannot be counted again (`withoutBlocks` counts its energy).
      const model = { date: D, ctx, state: computeDay(ctx), data: { dayFile: null }, dayFile: null } as unknown as DayModel
      const r = requestFrom({ ...newTask('t1', placeLogical(D, 300), D, { title: 'x', estimateMin: 30, list: 'today' })!, day: D, block: 'old', state: 'planned' })!
      expect(caseFreeStart(model, D, [r], { isToday: false, nowMin: 0, wakeMin: lm('06:00') }, 30)).toBe(lm('07:30'))
      expect(warn.mock.calls.some((c) => String(c[0]).includes('Zaplanuj'))).toBe(true)
    } finally {
      warn.mockRestore()
    }
  })
})

const key = (target: Element, k: string) => {
  const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
  act(() => void target.dispatchEvent(ev))
  return ev
}

describe('D694 – mini-„Dziś”: klik w blok, „Równolegle z „…””', () => {
  const menu = () => q('plan-axis-menu')
  const item = (id: 'here' | 'beside') => q(`plan-axis-menu-${id}`)
  const tileOf = (row: ParentNode, id: string) => all('plan-axis-block', row).find((b) => b.getAttribute('data-id') === id)!
  const shadows = (row: ParentNode) => all('plan-axis-shadow', row)
  const toasts = () => useUi.getState().toasts.map((t) => t.text)
  /** Opens the menu of block `id` (a click without a point – the keyboard's) and waits for the axis to draw it first. */
  async function openMenu(row: ParentNode, id: string) {
    await until(() => all('plan-axis-block', row).some((b) => b.getAttribute('data-id') === id))
    await act(async () => tileOf(row, id).click())
    expect(menu()).not.toBeNull()
  }
  /** Chooses „Równolegle z „…”” of block `id`. */
  async function chooseBeside(row: ParentNode, id: string) {
    await openMenu(row, id)
    await act(async () => item('beside')!.click())
    expect(menu()).toBeNull()
  }
  const startField = (row: ParentNode) => q<HTMLInputElement>('case-plan-start', row)!

  it('klik w blok otwiera menu „Godzina tutaj · Równolegle z „…””; „Godzina tutaj” wpisuje start bloku do „od”, nic nie zapisane', async () => {
    const s = stub([task('t1', 30)], week({ [TODAY]: todayTwoGaps() }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await openMenu(row, 'b')
    const labels = [...document.querySelectorAll('[data-testid="plan-axis-menu"] [role="menuitem"]')].map((e) => e.textContent)
    expect(labels[0]).toBe('Godzina tutaj')
    expect(labels[1]).toMatch(/^Równolegle z „.+”$/)
    expect(item('beside')!.getAttribute('aria-disabled')).toBeNull()
    await act(async () => item('here')!.click())
    expect(menu()).toBeNull()
    expect(startField(row).value).toBe('10:30')
    await until(() => shadows(row)[0]?.getAttribute('data-start') === String(lm('10:30')))
    // Not beside it: the shadow lies over the block (as before) – no lane of its own.
    expect(shadows(row)[0]!.hasAttribute('data-beside')).toBe(false)
    expect(s.sent).toEqual([])
  })

  it('„Równolegle z „…””: podgląd od razu obok bloku (pas obok, bez „nachodzi na”, godzina grupy w „od”), nic nie zapisane; „Postaw na osi” zapisuje sprawę w grupie bloku (`alongside`) i mówi „Równolegle z …”', async () => {
    const file = todayTwoGaps()
    const s = stub([task('t1', 30)], week({ [TODAY]: file }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => axis(row).blocks.length === 3 && axis(row).shadows.length === 1)
    expect(startField(row).value).toBe('10:00')
    await chooseBeside(row, 'b')
    await until(() => shadows(row)[0]?.hasAttribute('data-beside') === true)
    const shadow = shadows(row)[0]!
    expect([num(shadow, 'data-start'), num(shadow, 'data-end'), shadow.getAttribute('data-clash')]).toEqual([lm('10:30'), lm('11:00'), 'false'])
    // Side by side: the block and the shadow in the two lanes of one cluster.
    expect([shadow.getAttribute('data-lane'), tileOf(row, 'b').getAttribute('data-lane')].sort()).toEqual(['0/2', '1/2'])
    expect(tileOf(row, 'b').hasAttribute('data-beside-target')).toBe(true)
    // The block stays where it is, nothing is pushed.
    expect(axis(row).blocks.filter((b) => b.was != null)).toEqual([])
    expect(startField(row).value).toBe('10:30')
    expect(q('plan-axis-text', row)!.textContent).toMatch(/^Stanie 10:30–11:00 · Równolegle z .+$/)
    expect(s.sent).toEqual([])
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => s.sent.length > 0)
    const written = laid(file, s.sent[0], TODAY).find((b) => b.task === 't1')!
    expect([written.startMin, written.durationMin, written.alongside]).toEqual([lm('10:30'), 30, 'b'])
    // D698: one toast – „Zaplanowano „…” równolegle z „…””, with „Cofnij”.
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0]).toMatch(/^Zaplanowano „zadanie t1” równolegle z „.+”$/)
    expect(useUi.getState().toasts[0]!.action?.label).toBe('Cofnij')
    // The form is closed with the write.
    await until(() => q('case-plan-form', row) == null)
  })

  it('wybór „obok” czyści się: klik w lukę, godzina wpisana w „od” i zmiana dnia puszczają blok – podgląd wraca do godziny z pól', async () => {
    stub([task('t1', 30)], week({ [TODAY]: todayTwoGaps(), [day(1)]: tomorrowGap() }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    const beside = () => shadows(row).some((x) => x.hasAttribute('data-beside'))
    await chooseBeside(row, 'b')
    await until(beside)
    // A click on a gap (its beginning – the keyboard's click).
    await act(async () => all('plan-axis-gap', row).find((g) => num(g, 'data-start') === lm('10:00'))!.click())
    await until(() => !beside() && shadows(row)[0]?.getAttribute('data-start') === String(lm('10:00')))
    expect(startField(row).value).toBe('10:00')
    expect(q('plan-axis-text', row)!.textContent).toBe('Stanie 10:00–10:30')
    // An hour typed by hand.
    await chooseBeside(row, 'b')
    await until(beside)
    await typeIn(startField(row), '12:10')
    await until(() => !beside() && shadows(row)[0]?.getAttribute('data-start') === String(lm('12:10')))
    // Another day: the block belonged to the first one.
    await chooseBeside(row, 'b')
    await until(beside)
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(1)))
    await until(() => axis(row).date === day(1) && shadows(row).length === 1)
    expect(beside()).toBe(false)
    expect(q('plan-axis-text', row)!.textContent).not.toMatch(/Równolegle/)
  })

  it('grupa już pełna („Najwięcej bloków naraz” 2): sprawa staje zaraz po grupie, podgląd i dymek mówią „Najwyżej 2 bloki naraz – zmienisz w Ustawieniach”', async () => {
    const g2 = { ...own('g2', '10:30', 30), alongside: 'g1' } as ReturnType<typeof own>
    const file = fileOf(TODAY, [own('g1', '10:30', 60), g2])
    const s = stub([task('t1', 30)], week({ [TODAY]: file }), { max: 2 })
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await chooseBeside(row, 'g1')
    await until(() => shadows(row).length === 1 && shadows(row)[0]!.getAttribute('data-start') === String(lm('11:30')))
    expect(q('plan-axis-text', row)!.textContent).toBe('Stanie 11:30–12:00 · Najwyżej 2 bloki naraz – zmienisz w Ustawieniach')
    expect(startField(row).value).toBe('11:30')
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => s.sent.length > 0)
    const written = laid(file, s.sent[0], TODAY).find((b) => b.task === 't1')!
    expect([written.startMin, written.alongside ?? null]).toEqual([lm('11:30'), null])
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0]).toMatch(/^Zaplanowano „zadanie t1” po „.+” – Najwyżej 2 bloki naraz$/)
    expect(useUi.getState().toasts[0]!.action?.label).toBe('Cofnij')
  })

  it('sprawa już w grupie bloku, w polu inna długość: ten sam blok dostaje nową długość – kafelek rysowany raz (przerywany), cień z nową długością, „Równolegle z …”', async () => {
    const old = { ...own('old', '10:30', 15), task: 't1', alongside: 'b' } as unknown as ReturnType<typeof own>
    const planned = { ...task('t1', 30), day: TODAY, block: 'old', state: 'planned' }
    const file = fileOf(TODAY, [own('a', '08:00', 120), own('b', '10:30', 90), old])
    const s = stub([planned], week({ [TODAY]: file }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await chooseBeside(row, 'b')
    await until(() => shadows(row).length === 1 && shadows(row)[0]!.hasAttribute('data-beside'))
    expect(all('plan-axis-block', row).filter((b) => b.getAttribute('data-id') === 'old')).toHaveLength(1)
    expect(tileOf(row, 'old').hasAttribute('data-gone')).toBe(true)
    expect([num(shadows(row)[0]!, 'data-start'), num(shadows(row)[0]!, 'data-end')]).toEqual([lm('10:30'), lm('11:00')])
    expect(q('plan-axis-text', row)!.textContent).toMatch(/Równolegle z/)
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => s.sent.length > 0)
    const after = laid(file, s.sent[0], TODAY).filter((b) => b.task === 't1')
    expect(after.map((b) => [b.id, b.durationMin, b.alongside])).toEqual([['old', 30, 'b']])
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0]).toMatch(/^Zaplanowano „zadanie t1” równolegle z „.+”$/)
  })

  it('sprawa już w grupie bloku z tą samą długością: „Już razem – bez zmian” (jeden dymek), nic nie zapisane, formularz się zamyka', async () => {
    const old = { ...own('old', '10:30', 30), task: 't1', alongside: 'b' } as unknown as ReturnType<typeof own>
    const planned = { ...task('t1', 30), day: TODAY, block: 'old', state: 'planned' }
    const s = stub([planned], week({ [TODAY]: fileOf(TODAY, [own('a', '08:00', 120), own('b', '10:30', 90), old]) }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await chooseBeside(row, 'b')
    await until(() => q('plan-axis-text', row)?.textContent?.includes('Już razem – bez zmian') === true)
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => q('case-plan-form', row) == null)
    expect(toasts()).toEqual(['Już razem – bez zmian'])
    expect(s.sent).toEqual([])
  })

  it('blok miniony: „Równolegle z „…”” wyłączone z powodem (nic nie wybiera), „Godzina tutaj” zostaje', async () => {
    vi.setSystemTime(placeLogical(TODAY, lm('11:30')))
    const file = fileOf(TODAY, [own('p', '08:00', 60, true), own('c', '12:45', 120)])
    stub([task('t1', 30)], week({ [TODAY]: file }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await openMenu(row, 'p')
    expect(item('here')).not.toBeNull()
    expect(item('beside')!.getAttribute('aria-disabled')).toBe('true')
    expect(item('beside')!.getAttribute('title')).toBe(NO_BESIDE_TEXT)
    await act(async () => item('beside')!.click())
    // Disabled: the menu stays, nothing is chosen.
    expect(menu()).not.toBeNull()
    expect(shadows(row).some((x) => x.hasAttribute('data-beside'))).toBe(false)
    key(menu()!, 'Escape')
    await openMenu(row, 'c')
    expect(item('beside')!.getAttribute('aria-disabled')).toBeNull()
  })

  it('D712: regeneracja po bloku (bufor 1.42 z pliku) – „Równolegle z „…”” dostępne jak przy każdym bloku', async () => {
    const meet = { ...own('meet', '10:00', 90), costs: { head: 0, emotions: 4, senses: 0, body: 0 } } as unknown as ReturnType<typeof own>
    // D708 p. 5: no buffer lays itself – the one after „meet” is in the day once put in („Wstaw” writes it in the day's file, yours).
    const put = { ...block({ id: decompressBlockId(day(1), 'meet'), cat: 'regeneracja', after: 'meet', min: 5, origin: 'decompress' as PlanBlock['origin'] }), sourceId: 'meet', name: 'Dekompresja', fixed: false }
    const file = { ...fileOf(day(1), [meet, put]), dayType: 'weekend' }
    stub([task('t1', 30)], week({ [day(1)]: file }), { changes: [{ id: 'c1', from: '2026-10-01', at: null, made: 1, patch: { decompress: { on: true } } }] })
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(1)))
    await until(() => axis(row).date === day(1) && axis(row).blocks.some((b) => b.id === 'meet'))
    const buffer = axis(row).blocks.find((b) => b.id !== 'meet')
    expect(buffer).toBeDefined()
    await openMenu(row, buffer!.id!)
    expect(item('beside')!.getAttribute('aria-disabled')).toBeNull()
    key(menu()!, 'Escape')
    await openMenu(row, 'meet')
    expect(item('beside')!.getAttribute('aria-disabled')).toBeNull()
  })

  it('klawiatura: Shift+F10 i Enter na bloku otwierają menu z fokusem na pierwszej pozycji, ↓ i Enter wybierają „Równolegle”, Esc zamyka i oddaje fokus blokowi', async () => {
    stub([task('t1', 30)], week({ [TODAY]: todayTwoGaps() }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => all('plan-axis-block', row).length === 3)
    const b = tileOf(row, 'b')
    act(() => b.focus())
    const f10 = new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true })
    act(() => void b.dispatchEvent(f10))
    expect(menu()).not.toBeNull()
    expect(document.activeElement).toBe(item('here'))
    key(document.activeElement!, 'Escape')
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(b)
    // The button's own click (Enter / space): the same menu.
    await act(async () => b.click())
    expect(document.activeElement).toBe(item('here'))
    key(document.activeElement!, 'ArrowDown')
    expect(document.activeElement).toBe(item('beside'))
    key(document.activeElement!, 'Enter')
    expect(menu()).toBeNull()
    await until(() => shadows(row)[0]?.hasAttribute('data-beside') === true)
    expect(startField(row).value).toBe('10:30')
  })

  it('„Od której?” grupy: klik w blok → „Równolegle” – sprawy obok bloku do limitu, reszta za grupą z notą; „Zaplanuj” zapisuje to, co podgląd, i mówi „Równolegle z … · Najwyżej 2 bloki…”', async () => {
    const records = [task('ra', 30, 1), task('rb', 15, 2)]
    const file = todayTwoGaps()
    const s = stub(records, week({ [TODAY]: file }), { max: 2 })
    const items = caseItems(
      records.map((r) => requestFrom(r)!),
      TODAY,
      () => null
    )
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await until(() => all('plan-axis-block').length === 3)
    await chooseBeside(document, 'b')
    // b is alone in its group: one sprawa joins it (2 together), the other stands right after the group (b to 12:00).
    await until(() => shadows(document).length === 2 && shadows(document)[0]!.hasAttribute('data-beside'))
    expect(shadows(document).map((x) => [num(x, 'data-start'), num(x, 'data-end')])).toEqual([
      [lm('10:30'), lm('11:00')],
      [lm('12:00'), lm('12:15')]
    ])
    expect(q('plan-axis-text')!.textContent).toMatch(/^Staną 10:30–12:15 · Równolegle z .+ · Najwyżej 2 bloki naraz – zmienisz w Ustawieniach$/)
    expect(q<HTMLInputElement>('plan-group-start')!.value).toBe('10:30')
    expect(s.sent).toEqual([])
    await act(async () => q('plan-group-save')!.click())
    await until(() => s.sent.length > 0)
    const after = laid(file, s.sent[0], TODAY).filter((x) => x.task)
    expect(after.map((x) => [x.task, x.startMin, x.alongside ?? null])).toEqual([
      ['ra', lm('10:30'), 'b'],
      ['rb', lm('12:00'), null]
    ])
    // D698: the count line says where they stand; no toast of its own.
    expect(useGroupLine.getState().lines.cases?.text).toMatch(/^Zaplanowano 2 sprawy: 1 równolegle z „.+”, 1 po „.+” – Najwyżej 2 bloki naraz$/)
    expect(toasts()).toEqual([])
  })
})

describe('D694 – słowa „obok” (czyste)', () => {
  it('dymek jednej sprawy (D698): join „Zaplanowano „X” równolegle z „Y””, full – „… po „Y” – Najwyżej N bloki naraz” (odmiana jak w nocie)', () => {
    expect(besideSingleText('Raport', 'join', 'Spotkanie', 3)).toBe('Zaplanowano „Raport” równolegle z „Spotkanie”')
    expect(besideSingleText('Raport', 'full', 'Spotkanie', 3)).toBe('Zaplanowano „Raport” po „Spotkanie” – Najwyżej 3 bloki naraz')
    expect(besideSingleText('Raport', 'full', 'Spotkanie', 5)).toBe('Zaplanowano „Raport” po „Spotkanie” – Najwyżej 5 bloków naraz')
    expect(besideSingleText('Raport', 'full', 'Spotkanie', 1)).toBe('Zaplanowano „Raport” po „Spotkanie” – Najwyżej 1 blok naraz')
  })

  it('grupa (D698): do limitu obok i reszta po grupie – jedno zdanie po liczbie; tylko jedno z dwojga – krócej; nic – pusto', () => {
    expect(besideGroupSuffix({ join: ['a', 'b'], full: ['c'] }, 'Y', 2)).toBe(': 2 równolegle z „Y”, 1 po „Y” – Najwyżej 2 bloki naraz')
    expect(besideGroupSuffix({ join: ['a'], full: [] }, 'Y', 2)).toBe(' równolegle z „Y”')
    expect(besideGroupSuffix({ join: [], full: ['a', 'b'] }, 'Y', 3)).toBe(' po „Y” – Najwyżej 3 bloki naraz')
    expect(besideGroupSuffix(undefined, 'Y', 2)).toBe('')
  })
})

describe('D694 – przegląd r1 mini-„Dziś”', () => {
  const menu = () => q('plan-axis-menu')
  const tileOf = (row: ParentNode, id: string) => all('plan-axis-block', row).find((b) => b.getAttribute('data-id') === id)!
  const hitOf = (row: ParentNode, id: string) => all('plan-axis-block-hit', row).find((b) => b.getAttribute('data-id') === id)!
  const px = (el: HTMLElement) => parseFloat(el.style.height)

  it('blok w tle nie zajmuje luki: kafelek nie łapie wskaźnika, tylko wąski pas przy brzegu otwiera menu – luka pod nim zostaje klikalna', async () => {
    const bg = { ...own('bg', '10:00', 60), background: true } as ReturnType<typeof own>
    stub([task('t1', 30)], week({ [TODAY]: fileOf(TODAY, [bg]) }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => all('plan-axis-block', row).length === 1)
    const tile = tileOf(row, 'bg')
    expect(tile.getAttribute('data-background')).toBe('true')
    expect(tile.className).toContain('pointer-events-none')
    // The strip at its edge is its own: it opens the menu.
    expect(hitOf(row, 'bg').className).toContain('w-[12px]')
    await act(async () => tile.click())
    expect(menu()).not.toBeNull()
    // The gap under it: a click puts the hour (the gap of the whole day from now, the background block does not cut it).
    expect(all('plan-axis-gap', row).some((g) => num(g, 'data-start') <= lm('10:00') && num(g, 'data-end') >= lm('11:00'))).toBe(true)
  })

  it('krótki blok: do kliknięcia tylko jego własna wysokość – nadmiar kafelka (min. wysokość) należy do luki po nim', async () => {
    const file = fileOf(TODAY, [own('s', '09:00', 5), own('w', '12:00', 120)])
    stub([task('t1', 15)], week({ [TODAY]: file }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => all('plan-axis-block', row).length === 2)
    expect(tileOf(row, 's').className).toContain('pointer-events-none')
    const short = px(hitOf(row, 's'))
    const tall = px(hitOf(row, 'w'))
    // 5 min is ~5.5 px of the axis – the tile is drawn 20 px high, the part that takes the pointer is not.
    expect(short).toBeLessThan(10)
    expect(tall).toBeCloseTo(120 * 1.1 - 1, 5)
    expect(px(tileOf(row, 's'))).toBeGreaterThanOrEqual(20)
  })

  it('„Godzina tutaj” na bloku, który już się zaczął albo minął, wpisuje najwcześniej minutę teraz (dziś, siatka 5 min – T3062); blok przed nami – swój start', async () => {
    vi.setSystemTime(placeLogical(TODAY, lm('10:12')))
    const file = fileOf(TODAY, [own('a', '08:00', 120), own('b', '13:00', 60)])
    stub([task('t1', 15)], week({ [TODAY]: file }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => all('plan-axis-block', row).length === 2)
    await act(async () => tileOf(row, 'a').click())
    await act(async () => q('plan-axis-menu-here')!.click())
    expect(q<HTMLInputElement>('case-plan-start', row)!.value).toBe('10:15')
    await act(async () => tileOf(row, 'b').click())
    await act(async () => q('plan-axis-menu-here')!.click())
    expect(q<HTMLInputElement>('case-plan-start', row)!.value).toBe('13:00')
  })

  it('menu zamyka się po zmianie dnia – nie zostaje przy kafelku starego dnia', async () => {
    stub([task('t1', 30)], week({ [TODAY]: todayTwoGaps(), [day(1)]: tomorrowGap() }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await until(() => all('plan-axis-block', row).length === 3)
    await act(async () => tileOf(row, 'b').click())
    expect(menu()).not.toBeNull()
    await typeIn(q<HTMLInputElement>('case-plan-date', row)!, plDate(day(1)))
    await until(() => q('plan-axis', row)?.getAttribute('data-date') === day(1) && all('plan-axis-block', row).some((b) => b.getAttribute('data-id') === 'x'))
    expect(menu()).toBeNull()
  })

  it('podgląd bez miejsca obok mówi NO_BESIDE_TEXT, nie „nic nie zapisano” (nic jeszcze nie próbowano zapisać)', () => {
    const refused = { refused: true, root: null, join: [], full: [], same: [] }
    expect(besideNotes(refused, null, 3)).toEqual([NO_BESIDE_TEXT])
    // Never „blok” in place of a name: no name – no „Równolegle z …”.
    expect(besideNotes({ refused: false, root: 'b', join: ['a'], full: [], same: [] }, null, 3)).toEqual([])
    expect(besideNotes({ refused: false, root: 'b', join: ['a'], full: [], same: [] }, 'Y', 3)).toEqual(['Równolegle z Y'])
    expect(dayText({ shadows: [], pushed: 0 }, { blocks: [], after: [], pushed: 0, beside: refused }, null, 3)).toBe(NO_BESIDE_TEXT)
    expect(dayText({ shadows: [], pushed: 0 }, { blocks: [], after: [], pushed: 0, beside: refused }, null, 3)).not.toMatch(/nic nie zapisano/)
  })
})

describe('D698 – przegląd', () => {
  const shadows = (row: ParentNode) => all('plan-axis-shadow', row)
  const toasts = () => useUi.getState().toasts.map((t) => t.text)
  async function chooseBeside(row: ParentNode, id: string) {
    await until(() => all('plan-axis-block', row).some((b) => b.getAttribute('data-id') === id))
    await act(async () => all('plan-axis-block', row).find((b) => b.getAttribute('data-id') === id)!.click())
    await act(async () => q('plan-axis-menu-beside')!.click())
  }
  /** `b` – 10:30 (90 min) beside the first block `old` of its group: the sprawa t1's own block planned there (15 min – its estimate is 30). */
  const ownRoot = () => {
    const old = { ...own('old', '10:30', 15), task: 't1' } as unknown as ReturnType<typeof own>
    const b = { ...own('b', '10:30', 90), alongside: 'old' } as unknown as ReturnType<typeof own>
    return { planned: { ...task('t1', 30), day: TODAY, block: 'old', state: 'planned' }, file: fileOf(TODAY, [own('a', '08:00', 120), old, b]) }
  }

  it('grupa: sprawa, której już nie ma (pominięta z innego powodu niż „bez zmiany”) – zwykła linia z powodem, nie „Już razem – bez zmian”', async () => {
    const records = [task('ra', 30)]
    const s = stub(records, week({ [TODAY]: todayTwoGaps() }))
    const items = caseItems(
      records.map((r) => requestFrom(r)!),
      TODAY,
      () => null
    )
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await until(() => all('plan-axis-block').length === 3)
    await chooseBeside(document, 'b')
    await until(() => all('plan-axis-shadow').some((x) => x.hasAttribute('data-beside')))
    // It was removed on another computer meanwhile.
    act(() => useData.setState((st) => ({ view: { ...st.view!, requests: [] } as DataView })))
    await act(async () => q('plan-group-save')!.click())
    await until(() => useGroupLine.getState().lines.cases != null)
    expect(toasts()).not.toContain('Już razem – bez zmian')
    expect(useGroupLine.getState().lines.cases!.text).toMatch(/nie ma jej/)
    expect(s.sent).toEqual([])
  })

  it('jedna sprawa, której własny stary blok jest pierwszym w grupie celu: podgląd i dymek nazywają kliknięty blok', async () => {
    const { planned, file } = ownRoot()
    const s = stub([planned], week({ [TODAY]: file }))
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    await chooseBeside(row, 'b')
    await until(() => /Równolegle z/.test(q('plan-axis-text', row)?.textContent ?? ''))
    // The preview names the block clicked – the one of the menu's „Równolegle z „Y””.
    expect(q('plan-axis-text', row)!.textContent).toContain('Równolegle z Inne obowiązki')
    await act(async () => q('case-plan-save', row)!.click())
    // After the write ended: the final toast with „Cofnij”, the form closed – then there is exactly one.
    await until(() => q('case-plan-form', row) == null && toasts().some((t) => t.startsWith('Zaplanowano ')))
    expect(s.sent.length).toBeGreaterThan(0)
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0]).toBe('Zaplanowano „zadanie t1” równolegle z „Inne obowiązki”')
  })

  it('grupa: tak samo – linia nazywa kliknięty blok', async () => {
    const { planned, file } = ownRoot()
    const s = stub([planned], week({ [TODAY]: file }))
    const items = caseItems([requestFrom(planned)!], TODAY, () => null)
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await until(() => all('plan-axis-block').length === 3)
    await chooseBeside(document, 'b')
    await until(() => /Równolegle z/.test(q('plan-axis-text')?.textContent ?? ''))
    expect(q('plan-axis-text')!.textContent).toContain('Równolegle z Inne obowiązki')
    await act(async () => q('plan-group-save')!.click())
    await until(() => useGroupLine.getState().lines.cases != null)
    expect(useGroupLine.getState().lines.cases!.text).toBe('Zaplanowano 1 sprawa równolegle z „Inne obowiązki”')
  })

  /** A block of two requests (the write leaves it – only takes this one out of it), the first of its group with 'b' beside it; r1 is planned in it. */
  const sharedRoot = () => {
    const shared = { ...own('req', '10:30', 30), requests: ['r1', 'r2'] } as unknown as ReturnType<typeof own>
    const b = { ...own('b', '10:30', 90), alongside: 'req' } as unknown as ReturnType<typeof own>
    const r1 = { ...newRequest('r1', Date.now() - 1000, { person: null, estimateMin: 15, note: 'zakupy' }), list: 'today', day: TODAY, block: 'req', state: 'planned' } as RawRecord
    const r2 = { ...newRequest('r2', Date.now() - 2000, { person: null, estimateMin: 15, note: 'poczta' }), list: 'today', day: TODAY, block: 'req', state: 'planned' } as RawRecord
    return { records: [r1, r2], file: fileOf(TODAY, [own('a', '08:00', 120), shared, b]) }
  }

  it('root grupy celu to blok wspólny kilku próśb: podgląd i dymek nazywają kliknięty blok (cel), nie root', async () => {
    const { records, file } = sharedRoot()
    const s = stub(records, week({ [TODAY]: file }))
    await render(createElement(CasesPage))
    const row = await openRow('r1')
    await chooseBeside(row, 'b')
    await until(() => /Równolegle z/.test(q('plan-axis-text', row)?.textContent ?? ''))
    expect(q('plan-axis-text', row)!.textContent).toContain('Równolegle z Inne obowiązki')
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => q('case-plan-form', row) == null && toasts().some((t) => t.startsWith('Zaplanowano ')))
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0]).toMatch(/^Zaplanowano „.+” równolegle z „Inne obowiązki”$/)
    expect(s.sent.length).toBeGreaterThan(0)
  })

  it('grupa: root to blok wspólny kilku próśb – podgląd i linia nazywają kliknięty blok', async () => {
    const { records, file } = sharedRoot()
    const s = stub(records, week({ [TODAY]: file }))
    const items = caseItems([requestFrom(records[0]!)!], TODAY, () => null)
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await until(() => all('plan-axis-block').length === 3)
    await chooseBeside(document, 'b')
    await until(() => /Równolegle z/.test(q('plan-axis-text')?.textContent ?? ''))
    expect(q('plan-axis-text')!.textContent).toContain('Równolegle z Inne obowiązki')
    await act(async () => q('plan-group-save')!.click())
    await until(() => useGroupLine.getState().lines.cases != null)
    expect(useGroupLine.getState().lines.cases!.text).toBe('Zaplanowano 1 sprawa równolegle z „Inne obowiązki”')
    expect(s.sent.length).toBeGreaterThan(0)
  })

  it('targetNameOf: nazwa klikniętego bloku z planu; ownBlockIds: blok zadania i blok próśb tylko z tą prośbą (zaczęty też), nie wspólny', () => {
    const rd = rdFrom({})
    const names = { rd, settings: settingsOn(rd.settings, TODAY), routines: [], requests: [] }
    const blk = (id: string, extra: Partial<PlanBlock> = {}): PlanBlock => planBlock({ ...block({ id, cat: 'inne', at: '10:00', min: 30, origin: 'user' }), ...extra })
    const plan = [blk('a'), blk('b', { alongside: 'a' })]
    expect(targetNameOf(plan, names, 'b')).toBeTruthy()
    expect(targetNameOf(plan, names, 'gone')).toBeNull()
    expect(targetNameOf(plan, null, 'b')).toBeNull()
    const task1 = requestFrom({ ...task('t1', 30), block: 'mine', day: TODAY })!
    const req1 = requestFrom({ ...newRequest('r1', Date.now(), { person: null, estimateMin: 15, note: 'x' }), block: 'one', day: TODAY })!
    const req2 = requestFrom({ ...newRequest('r2', Date.now(), { person: null, estimateMin: 15, note: 'y' }), block: 'shared', day: TODAY })!
    const own1 = [blk('mine', { task: 't1' }), blk('one', { requests: ['r1'] }), blk('shared', { requests: ['r2', 'r3'] }), blk('other')]
    expect([...ownBlockIds(own1, [task1, req1, req2])].sort()).toEqual(['mine', 'one'])
  })

  it('zaczęty własny blok sprawy jest pierwszym w grupie celu: podgląd i dymek nazywają kliknięty blok; na samym własnym bloku „Równolegle z „…”” jest nieaktywne', async () => {
    const old = { ...own('old', '07:30', 60), task: 't1' } as unknown as ReturnType<typeof own>
    const b = { ...own('b', '07:30', 120), alongside: 'old' } as unknown as ReturnType<typeof own>
    const planned = { ...task('t1', 30), day: TODAY, block: 'old', state: 'planned' }
    const sc = new Scenario({ date: TODAY, plan: [block({ id: 'old', cat: 'inne', at: '07:30', min: 60, origin: 'user' })] }).observe('07:00', null).start('old', '07:30')
    const file = fileOf(TODAY, [old, b])
    const s = stub([planned], week({ [TODAY]: file }), { events: sc.events.filter((e) => e.t <= Date.now()), begun: ['old'] })
    await render(createElement(CasesPage))
    const row = await openRow('t1')
    // The sprawa's own block (begun – the write keeps it): no „Równolegle z „…”” on it – the item is inactive with its own reason (review of 1.42.0).
    await until(() => all('plan-axis-block', row).length === 2)
    const mine = all('plan-axis-block', row).find((x) => x.getAttribute('data-id') === 'old')!
    await act(async () => mine.click())
    expect(q('plan-axis-menu-beside')!.getAttribute('aria-disabled')).toBe('true')
    expect(q('plan-axis-menu-beside')!.getAttribute('title')).toBe(OWN_BLOCK_TEXT)
    key(q('plan-axis-menu')!, 'Escape')
    await chooseBeside(row, 'b')
    await until(() => /Równolegle z/.test(q('plan-axis-text', row)?.textContent ?? ''))
    expect(q('plan-axis-text', row)!.textContent).toContain('Równolegle z Inne obowiązki')
    await act(async () => q('case-plan-save', row)!.click())
    await until(() => q('case-plan-form', row) == null && toasts().some((t) => t.startsWith('Zaplanowano ')))
    expect(s.sent.length).toBeGreaterThan(0)
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0]).toBe('Zaplanowano „zadanie t1” równolegle z „Inne obowiązki”')
  })
})
