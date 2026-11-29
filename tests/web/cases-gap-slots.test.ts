// @vitest-environment jsdom
/**
 * The places of „Zaplanuj…” (D659) in the window: under the fields of the day and the hour of „Zaplanuj” of one sprawa (the page „Sprawy”)
 * and of „Od której?” (a group) up to three buttons with the nearest gaps of the next 7 days that hold the sprawa – or the whole group one
 * after another; a click puts the day and the hour into the fields (as typed) and plans nothing until „Zaplanuj”; none in 7 days – a grey
 * line; a day that cannot be read – no line.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { paths } from '@shared/data/paths'
import { caseItems } from '@shared/engine/cases'
import type { GapSlot } from '@shared/engine/gapSlots'
import { plDate } from '@shared/format'
import { rdFrom } from '@shared/model/rd'
import { newTask, requestFrom } from '@shared/model/requests'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { logicalDayOf, placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { CasesPage } from '@renderer/features/cases/CasesPage'
import { NO_SLOTS_TEXT, searchStep, slotLabel, slotsCurrent, slotTitle } from '@renderer/features/cases/gapSlots'
import { PlanGroupDialog } from '@renderer/features/cases/PlanGroupDialog'
import { useData } from '@renderer/store/data'
import { useGroupLine } from '@renderer/store/groupLine'
import { closeToast, useUi } from '@renderer/store/ui'
import { block, lm } from '../unit/engine/dsl'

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
  // „Now” is 08:00 of today for the window and for the search.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(AT)
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useGroupLine.setState({ lines: {} })
  delete (window as unknown as { rd?: unknown }).rd
  useData.setState(data, true)
  vi.useRealTimers()
})

const own = (id: string, at: string, min: number) => block({ id, cat: 'inne', at, min, origin: 'user' })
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
/** In two days: a gap 13:30–14:30. */
const laterGap = () => fileOf(day(2), [own('p', '06:00', 450), own('q', '14:30', 270)])

const task = (id: string, estimateMin: number, age = 1) => newTask(id, Date.now() - age * 1000, TODAY, { title: `zadanie ${id}`, estimateMin, list: 'today' })!

/** The folder behind the window: the days' files and logs (`unread` – days it cannot read now), the edits collected and laid. */
function stub(records: RawRecord[], days: Record<string, RawRecord | null>, o: { unread?: string[] } = {}) {
  const sent: EditEntry[][] = []
  const read: string[] = []
  const state = { records: [...records], days: { ...days } }
  const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: state.records, routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.filter((d) => d in state.days).map((d) => [d, state.days[d] ?? null])),
    caseDays: async (dates) => {
      const known = dates.filter((d) => d in state.days)
      return { files: Object.fromEntries(known.map((d) => [d, state.days[d] ?? null])), gone: Object.fromEntries(known.map((d) => [d, []])), begun: Object.fromEntries(known.map((d) => [d, []])) }
    },
    dayData: async (date) => {
      read.push(date)
      if (o.unread?.includes(date)) throw new Error('away')
      return { date, dayFile: state.days[date] ?? null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }
    },
    edit: async (entries) => (sent.push(entries), entries.map(() => ({ status: 'applied' as const }))),
    dataView: async () => view(),
    requestCounters: async () => ({ today: { count: 0, minutes: 0 }, week: { count: 0, minutes: 0 }, byPerson: {}, complete: true })
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
  // The energy off: the places go by the hour (their order by energy – `tests/unit/engine/gap-slots.test.ts`).
  useData.setState({ view: view(), rd: rdFrom({ general: { modules: { energy: false } } }), requests: state.records.map((r) => requestFrom(r)!) })
  return { sent, read }
}

const q = <T extends HTMLElement = HTMLElement>(id: string, el: ParentNode = document) => el.querySelector<T>(`[data-testid="${id}"]`)
const slots = (el: ParentNode = document) => [...el.querySelectorAll<HTMLButtonElement>('[data-testid="gap-slot"]')]
const render = async (node: Parameters<Root['render']>[0]) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
/** The blocks of sprawy an edit of a day's file writes (wherever its paths put them): `[task, startMin]`. */
function caseBlocksOf(entry: EditEntry | undefined): Array<[string, number]> {
  const out: Array<[string, number]> = []
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!v || typeof v !== 'object') return
    const o = v as Record<string, unknown>
    if (typeof o.task === 'string' && typeof o.startMin === 'number') out.push([o.task, o.startMin])
    else Object.values(o).forEach(walk)
  }
  for (const e of entry?.edits ?? []) walk(e.value)
  return out
}
/** The window's answers that follow an action (reads of days, the turns of the search) settled. */
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
/** Waits (turn by turn) until `ok` – the search runs over several turns. */
async function until(ok: () => boolean) {
  for (let i = 0; i < 200 && !ok(); i++) await settle()
  expect(ok()).toBe(true)
}

describe('D659 – podpis i podpowiedź miejsca', () => {
  const slot = (date: string, at: string, lowest: GapSlot['lowest'] = null): GapSlot => ({ date, startMin: lm(at), endMin: lm(at) + 60, lowest, drop: 0 })

  it('„dziś 15:40”, „jutro 09:00”, dalej skrót dnia tygodnia („cz 13:30”); po północy – „+1”', () => {
    const today = '2026-11-30' // a Monday
    expect(slotLabel(slot(today, '15:40'), today)).toBe('dziś 15:40')
    expect(slotLabel(slot('2026-12-01', '09:00'), today)).toBe('jutro 09:00')
    expect(slotLabel(slot('2026-12-03', '13:30'), today)).toBe('cz 13:30')
    expect(slotLabel(slot('2026-12-06', '00:30'), today)).toBe('nd 00:30 +1')
  })

  it('title – pełna data z dniem tygodnia, godziny i energia (z „przyjęte” dla dnia bez check-inu); bez energii – sama data i godziny', () => {
    expect(slotTitle(slot('2026-12-03', '13:30'))).toBe('03.12.2026 · czwartek, 13:30–14:30')
    expect(slotTitle(slot('2026-12-03', '13:30', { before: 52, after: 48, pool: 'head', beforePool: 'head', assumed: true }))).toBe('03.12.2026 · czwartek, 13:30–14:30 · najniższa energia 52 → 48 · przyjęte')
    expect(slotTitle(slot('2026-12-03', '13:30', { before: 52, after: 52, pool: 'head', beforePool: 'head', assumed: false }))).toBe('03.12.2026 · czwartek, 13:30–14:30 · najniższa energia 52 → 52')
    expect(NO_SLOTS_TEXT).toBe('Brak wolnych miejsc w 7 dniach')
  })
})

describe('D659 – „Zaplanuj” jednej sprawy na stronie „Sprawy”', () => {
  it('pod polami 3 najbliższe miejsca (dziś 10:00, dziś 12:00, jutro 09:00); klik ustawia dzień i godzinę, nic nie planuje; „Postaw na osi” – tam', async () => {
    const s = stub([task('t1', 30)], week({ [TODAY]: todayTwoGaps(), [day(1)]: tomorrowGap() }))
    await render(createElement(CasesPage))
    const row = document.querySelector<HTMLElement>('[data-testid="case-row"][data-case="t1"]')!
    await act(async () => q('case-plan-open', row)!.click())
    await until(() => slots(row).length > 0)
    expect(slots(row).map((b) => b.textContent)).toEqual(['dziś 10:00', 'dziś 12:00', 'jutro 09:00'])
    expect(slots(row)[2]!.title).toBe(`${plDate(day(1))} · ${['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'][(new Date(`${day(1)}T12:00:00Z`).getUTCDay() + 6) % 7]}, 09:00–09:30`)
    // Three places from today and tomorrow: the days after them are not read for the places.
    expect(s.read.filter((d) => d > day(1))).toEqual([])
    await act(async () => slots(row)[2]!.click())
    expect(q<HTMLInputElement>('case-plan-date', row)!.value).toBe(plDate(day(1)))
    await until(() => q<HTMLInputElement>('case-plan-end', row)?.value === '09:30')
    expect(q<HTMLInputElement>('case-plan-start', row)!.value).toBe('09:00')
    expect(slots(row)[2]!.getAttribute('aria-pressed')).toBe('true')
    expect(slots(row)[0]!.getAttribute('aria-pressed')).toBe('false')
    expect(s.sent).toEqual([])
    await act(async () => q('case-plan-save', row)!.click())
    await settle()
    expect(caseBlocksOf(s.sent[0]!.find((e) => e.rel === paths.day(day(1))))).toEqual([['t1', lm('09:00')]])
  })

  it('żadnego miejsca w 7 dniach – szary napis „Brak wolnych miejsc w 7 dniach”, bez przycisków', async () => {
    stub([task('t1', 30)], week({}))
    await render(createElement(CasesPage))
    const row = document.querySelector<HTMLElement>('[data-testid="case-row"][data-case="t1"]')!
    await act(async () => q('case-plan-open', row)!.click())
    await until(() => q('gap-slots-none', row) != null)
    expect(q('gap-slots-none', row)!.textContent).toBe(NO_SLOTS_TEXT)
    expect(slots(row)).toEqual([])
  })

  it('dzień, którego nie da się teraz odczytać, pominięty: miejsca z innych dni są; bez żadnego miejsca – bez napisu (nie wiadomo)', async () => {
    stub([task('t1', 30)], week({ [day(1)]: tomorrowGap() }), { unread: [TODAY] })
    await render(createElement(CasesPage))
    const row = document.querySelector<HTMLElement>('[data-testid="case-row"][data-case="t1"]')!
    await act(async () => q('case-plan-open', row)!.click())
    await until(() => slots(row).length > 0)
    expect(slots(row).map((b) => b.textContent)).toEqual(['jutro 09:00'])
    act(() => root!.unmount())
    host!.remove()
    const s2 = stub([task('t1', 30)], week({}), { unread: [TODAY] })
    await render(createElement(CasesPage))
    const row2 = document.querySelector<HTMLElement>('[data-testid="case-row"][data-case="t1"]')!
    await act(async () => q('case-plan-open', row2)!.click())
    await until(() => Array.from({ length: 7 }, (_, i) => day(i)).every((d) => s2.read.includes(d)))
    await settle()
    expect(q('gap-slots-none', row2)).toBeNull()
    expect(slots(row2)).toEqual([])
  })
})

describe('D659 – „Od której?” grupy', () => {
  it('miejsca, w których mieści się cała grupa jedna za drugą (30 + 15 min): dziś 12:00 i za 2 dni 13:30 – mniej niż 3; klik ustawia pola, „Zaplanuj” stawia tam', async () => {
    const records = [task('a', 30, 1), task('b', 15, 2)]
    const s = stub(records, week({ [TODAY]: todayTwoGaps(), [day(1)]: tomorrowGap(), [day(2)]: laterGap() }))
    const items = caseItems(
      records.map((r) => requestFrom(r)!),
      TODAY,
      () => null
    )
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await until(() => slots().length > 0 && s.read.includes(day(6)))
    await settle()
    const weekday = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'][(new Date(`${day(2)}T12:00:00Z`).getUTCDay() + 6) % 7]
    expect(slots().map((b) => b.textContent)).toEqual(['dziś 12:00', `${weekday} 13:30`])
    expect(slots()[1]!.title).toContain('13:30–14:15')
    await act(async () => slots()[1]!.click())
    expect(q<HTMLInputElement>('plan-group-date')!.value).toBe(plDate(day(2)))
    expect(q<HTMLInputElement>('plan-group-start')!.value).toBe('13:30')
    expect(s.sent).toEqual([])
    await act(async () => q('plan-group-save')!.click())
    await until(() => s.sent.length > 0)
    expect(caseBlocksOf(s.sent[0]!.find((e) => e.rel === paths.day(day(2))))).toEqual([
      ['a', lm('13:30')],
      ['b', lm('14:00')]
    ])
  })

  it('sama zrobiona – nic do zaplanowania: ani przycisków, ani napisu „Brak wolnych miejsc”', async () => {
    const done = newTask('d', Date.now() - 1000, TODAY, { title: 'zrobione', estimateMin: 30, list: 'done' })!
    stub([done], week({ [TODAY]: todayTwoGaps() }))
    const items = caseItems([requestFrom(done)!], TODAY, () => null)
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    for (let i = 0; i < 20; i++) await settle()
    expect(slots()).toEqual([])
    expect(q('gap-slots-none')).toBeNull()
  })
})

describe('D659 – miejsca nieaktualne nie stoją (przegląd r1)', () => {
  const twoTasks = () => [task('a', 15, 1), task('b', 10, 2)]
  /** Today: a gap from now to 10:30 (nothing before it), the rest of the day taken. */
  const gapToHalfPast = () => fileOf(TODAY, [own('b', '10:30', 510)])

  it('minuta po starcie miejsca dziś (09:58 → „dziś 10:00”, potem 10:01): stare miejsce znika od razu, nowe liczone od 10:05', async () => {
    vi.setSystemTime(placeLogical(TODAY, lm('09:58')))
    const records = twoTasks()
    stub(records, week({ [TODAY]: gapToHalfPast() }))
    const items = caseItems(
      records.map((r) => requestFrom(r)!),
      TODAY,
      () => null
    )
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await until(() => slots().length > 0)
    expect(slots().map((b) => b.textContent)).toEqual(['dziś 10:00'])
    vi.setSystemTime(placeLogical(TODAY, lm('10:01')))
    // Anything that draws the dialog again (here: the data changed) – the place gone by is not shown while the new count runs.
    act(() => useData.setState((st) => ({ stamp: st.stamp + 1 })))
    expect(slots().map((b) => b.textContent)).toEqual([])
    await until(() => slots().length > 0)
    expect(slots().map((b) => b.textContent)).toEqual(['dziś 10:05'])
  })

  it('nowe szukanie, gdy przesuwa się punkt siatki, od którego rusza (ceil 5 min z minuty): 10:00 – od 10:00, 10:01 – już od 10:05', async () => {
    const at = (hhmm: string) => placeLogical(TODAY, lm(hhmm))
    expect(searchStep(at('09:56'))).toBe(searchStep(at('10:00')))
    expect(searchStep(at('10:01'))).toBe(searchStep(at('10:05')))
    expect(searchStep(at('10:01'))).not.toBe(searchStep(at('10:00')))
    vi.setSystemTime(at('10:00'))
    const records = twoTasks()
    stub(records, week({ [TODAY]: gapToHalfPast() }))
    const items = caseItems(
      records.map((r) => requestFrom(r)!),
      TODAY,
      () => null
    )
    const dialog = () => createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined })
    await render(dialog())
    await until(() => slots().length > 0)
    expect(slots().map((b) => b.textContent)).toEqual(['dziś 10:00'])
    // 10:01, the dialog drawn again (the clock of the window) with the data as they were: counted again from 10:05.
    vi.setSystemTime(at('10:01'))
    await act(async () => root!.render(dialog()))
    await until(() => slots().length > 0)
    expect(slots().map((b) => b.textContent)).toEqual(['dziś 10:05'])
  })

  it('nowy dzień (04:00): miejsca dawnego „dziś” znikają od razu – nie stoją z nowymi słowami „dziś / jutro”', async () => {
    const records = twoTasks()
    stub(records, week({ [TODAY]: todayTwoGaps(), [day(1)]: tomorrowGap() }))
    const items = caseItems(
      records.map((r) => requestFrom(r)!),
      TODAY,
      () => null
    )
    await render(createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined }))
    await until(() => slots().length > 0)
    expect(slots()[0]!.textContent).toBe('dziś 10:00')
    await act(async () => root!.render(createElement(PlanGroupDialog, { items, today: day(1), view: 'cases', onClose: () => undefined })))
    expect(slots().filter((b) => b.getAttribute('data-date') === TODAY)).toEqual([])
  })
})

describe('D659 – miejsca nieaktualne nie stoją (przegląd r2)', () => {
  const at = (hhmm: string) => placeLogical(TODAY, lm(hhmm))
  const twoTasks = () => [task('a', 15, 1), task('b', 10, 2)]
  const itemsOf = (records: RawRecord[]) => caseItems(records.map((r) => requestFrom(r)!), TODAY, () => null)
  const dialogOf = (items: ReturnType<typeof itemsOf>) => createElement(PlanGroupDialog, { items, today: TODAY, view: 'cases', onClose: () => undefined })
  /** Today: a gap from now to 10:30 (nothing before it), the rest of the day taken. */
  const gapToHalfPast = () => fileOf(TODAY, [own('b', '10:30', 510)])

  it('zmiana danych: miejsca policzone na starych danych nie stoją, póki nowe nie policzone', async () => {
    const records = twoTasks()
    stub(records, week({ [TODAY]: todayTwoGaps(), [day(1)]: tomorrowGap() }))
    await render(dialogOf(itemsOf(records)))
    await until(() => slots().length > 0)
    act(() => useData.setState((st) => ({ stamp: st.stamp + 1 })))
    expect(slots()).toEqual([])
    await until(() => slots().length > 0)
    expect(slots()[0]!.textContent).toBe('dziś 10:00')
  })

  it('przeliczenie odrzucone: stare miejsca znikają (nie zostają po cichu), kolejny krok siatki liczy od nowa', async () => {
    const records = twoTasks()
    stub(records, week({ [TODAY]: todayTwoGaps(), [day(1)]: tomorrowGap() }))
    const items = itemsOf(records)
    await render(dialogOf(items))
    await until(() => slots().length > 0)
    // The same sprawy (the same key of what), but a record the count cannot make a block of: the count throws.
    const broken = items.map((x) => ({ ...x, record: { ...x.record, steps: undefined as unknown as typeof x.record.steps } }))
    vi.setSystemTime(at('08:06'))
    await act(async () => root!.render(dialogOf(broken)))
    for (let i = 0; i < 20; i++) await settle()
    expect(slots()).toEqual([])
    vi.setSystemTime(at('08:11'))
    await act(async () => root!.render(dialogOf(items)))
    await until(() => slots().length > 0)
    // Counted again at 08:11: the block of 8:00 not begun stands from now (to 10:11) – the first gap that holds 25 min is 12:00.
    expect(slots()[0]!.textContent).toBe('dziś 12:00')
  })

  it('start, który właśnie minął, już nie trzyma: 10:00:00 – tak, 10:00:01 – nie (minuta zaokrąglona w górę)', () => {
    const slot = (date: string, hhmm: string): GapSlot => ({ date, startMin: lm(hhmm), endMin: lm(hhmm) + 30, lowest: null, drop: 0 })
    const f = { today: TODAY, found: { slots: [slot(TODAY, '10:00'), slot(day(1), '09:00')], unread: 0 } }
    expect(slotsCurrent(f, TODAY, at('10:00'))).toBe(true)
    expect(slotsCurrent(f, TODAY, at('10:00') + 1000)).toBe(false)
    expect(slotsCurrent({ today: TODAY, found: { slots: [slot(day(1), '09:00')], unread: 0 } }, TODAY, at('10:00') + 1000)).toBe(true)
    // The search starts from the minute rounded up too: 10:00:01 – from 10:05.
    expect(searchStep(at('10:00') + 1000)).toBe(searchStep(at('10:05')))
  })

  it('klik w miejsce, którego start minął, nie ustawia pól (dzień i godzina zostają)', async () => {
    vi.setSystemTime(at('09:58'))
    const records = twoTasks()
    stub(records, week({ [TODAY]: gapToHalfPast(), [day(1)]: tomorrowGap() }))
    await render(dialogOf(itemsOf(records)))
    await until(() => slots().length > 1)
    expect(slots().map((b) => b.textContent)).toEqual(['dziś 10:00', 'jutro 09:00'])
    await act(async () => slots()[1]!.click())
    expect(q<HTMLInputElement>('plan-group-date')!.value).toBe(plDate(day(1)))
    vi.setSystemTime(at('10:00') + 30_000)
    await act(async () => slots()[0]!.click())
    expect(q<HTMLInputElement>('plan-group-date')!.value).toBe(plDate(day(1)))
    expect(q<HTMLInputElement>('plan-group-start')!.value).toBe('09:00')
  })

  it('na granicy minuty okno rysuje się samo: „dziś 10:00” znika zaraz po 10:00:00, potem „dziś 10:05”', async () => {
    vi.setSystemTime(at('10:00') - 10)
    const records = twoTasks()
    stub(records, week({ [TODAY]: gapToHalfPast() }))
    await render(dialogOf(itemsOf(records)))
    await until(() => slots().length > 0)
    expect(slots().map((b) => b.textContent)).toEqual(['dziś 10:00'])
    vi.setSystemTime(at('10:00') + 500)
    // No change of data and no tick of the clock of 15 s: only the minute's border draws it again.
    await until(() => !slots().some((b) => b.textContent === 'dziś 10:00'))
    await until(() => slots().length > 0)
    expect(slots().map((b) => b.textContent)).toEqual(['dziś 10:05'])
  })
})

