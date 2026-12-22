// @vitest-environment jsdom
/**
 * CZ-3 (spec „Dzień i czas”, T422): a time of a day typed in an hour its clock skips (27→28.03.2027, 02:00–02:59) is refused with its
 * message – the same words as the ritual's field (`SKIPPED_HOUR`) – in every field of a day's time: the block's panel („Godzina
 * początku”, „Koniec”), the small window of „Tydzień”, „Zaplanuj…” of a sprawa and of a group. Before, only the ritual refused it; the
 * others took 1590 in silence and the block landed at 03:00. A template's and a series' block has no day – nothing to refuse there.
 */
import { readFileSync } from 'node:fs'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, RawRecord, RdApi } from '@shared/api'
import { SKIPPED_HOUR } from '@shared/format'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { newTask, requestFrom } from '@shared/model/requests'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { logicalDayOf, skippedHourOf } from '@shared/time/day'
import { BlockEditor } from '@renderer/features/plan/BlockEditor'
import { NewBlockPopover } from '@renderer/features/week/NewBlockPopover'
import { CasesPage } from '@renderer/features/cases/CasesPage'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import { closeToast, useUi } from '@renderer/store/ui'

// The form of „Zaplanuj” reads its day by `useDayCount` – none here: the field stands empty, as before the day is counted.
vi.mock('@renderer/store/day', async (orig) => ({ ...(await orig<typeof import('@renderer/store/day')>()), useDay: () => null, useDayCount: () => ({ model: null, failed: false }) }))

const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
const MARCH = '2027-03-27'
const OCTOBER = '2026-10-24'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
  Element.prototype.scrollIntoView ??= () => undefined
})
beforeEach(() => {
  ;(window as unknown as { rd: unknown }).rd = { pathForFile: (f: File) => `C:/${f.name}` }
})
const data = useData.getState()
let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useData.setState(data, true)
})
const mount = async (node: ReturnType<typeof createElement>) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const el = (testId: string, from: ParentNode = host!) => from.querySelector<HTMLInputElement>(`[data-testid="${testId}"]`)!
const errorOf = (testId: string) => host!.querySelector(`[data-testid="${testId}-error"]`)?.textContent ?? null
/** Types `v` into the field and leaves it (the commit of the field). */
const typeLeave = (input: HTMLInputElement, v: string) =>
  act(async () => {
    input.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.blur()
  })

describe('CZ-3: godzina nieistniejąca w polach godziny dnia', () => {
  it('skippedHourOf: 02:00–02:59 w dniu zmiany na czas letni – SKIPPED_HOUR; godzina podwójna jesienią i zwykły dzień – null', () => {
    expect(skippedHourOf(MARCH, 1560)).toBe(SKIPPED_HOUR)
    expect(skippedHourOf(MARCH, 1619)).toBe(SKIPPED_HOUR)
    expect(skippedHourOf(MARCH, 1559)).toBeNull()
    expect(skippedHourOf(MARCH, 1620)).toBeNull()
    expect(skippedHourOf(OCTOBER, 1590)).toBeNull()
    expect(skippedHourOf('2027-03-26', 1590)).toBeNull()
  })

  const block = planBlock({ id: 'b1', categoryId: 'analiza', startMin: 1500, durationMin: 30, origin: 'user' })
  const editor = async (o: Partial<Parameters<typeof BlockEditor>[0]>) => {
    const onChange = vi.fn((_p: Partial<PlanBlock>) => undefined)
    await mount(createElement(BlockEditor, { block, plan: [], names, computers: [], onChange, onClose: () => undefined, ...o }))
    return onChange
  }

  it('panel bloku dnia: „2:30” w początku i w końcu – odmowa z komunikatem, nic nie zapisane; „3:00” – zapis', async () => {
    const onChange = await editor({ day: MARCH })
    await typeLeave(el('block-start'), '2:30')
    expect(errorOf('block-start')).toBe(SKIPPED_HOUR)
    await typeLeave(el('block-end'), '2:30')
    expect(errorOf('block-end')).toBe(SKIPPED_HOUR)
    expect(onChange).not.toHaveBeenCalled()
    await typeLeave(el('block-start'), '3:00')
    expect(errorOf('block-start')).toBeNull()
    expect(onChange).toHaveBeenLastCalledWith({ startMin: 1620 })
  })

  it('panel bloku: dzień z miejsca (place) też; jesienna godzina podwójna i blok szablonu (bez dnia) – bez odmowy', async () => {
    const onChange = await editor({ place: { scope: 'day', date: MARCH } as never })
    await typeLeave(el('block-start'), '2:30')
    expect(errorOf('block-start')).toBe(SKIPPED_HOUR)
    act(() => root?.unmount())
    host?.remove()
    const autumn = await editor({ day: OCTOBER })
    await typeLeave(el('block-start'), '2:30')
    expect(errorOf('block-start')).toBeNull()
    expect(autumn).toHaveBeenLastCalledWith({ startMin: 1590 })
    act(() => root?.unmount())
    host?.remove()
    const template = await editor({})
    await typeLeave(el('block-start'), '2:30')
    expect(errorOf('block-start')).toBeNull()
    expect(template).toHaveBeenLastCalledWith({ startMin: 1590 })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('okienko „Tygodnia”: jedna godzina dla wszystkich dni – nie ma jej w którymkolwiek z nich – odmowa', async () => {
    await mount(createElement(NewBlockPopover, { dates: ['2027-03-26', MARCH], startMin: 9 * 60, durationMin: 60, today: '2027-03-20', namesOf: () => names, place: { left: 0, top: 0 }, dragged: true, onClose: () => undefined, onDates: () => undefined, onMore: () => undefined }))
    await typeLeave(el('week-new-start'), '2:30')
    expect(errorOf('week-new-start')).toBe(SKIPPED_HOUR)
    expect(el('week-new-start').value).toBe('09:00')
    await typeLeave(el('week-new-end'), '2:30')
    expect(errorOf('week-new-end')).toBe(SKIPPED_HOUR)
    await typeLeave(el('week-new-start'), '3:00')
    expect(errorOf('week-new-start')).toBeNull()
    expect(el('week-new-start').value).toBe('03:00 +1')
  })

  it('„Zaplanuj…” sprawy: dzień 27.03.2027, „2:30” – odmowa; „3:00” – w polu', async () => {
    const TODAY = logicalDayOf(Date.now())
    const records: RawRecord[] = [newTask('t1', Date.now(), TODAY, { title: 'Raport', list: 'week' })!]
    const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: records, routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView
    const rd: Partial<RdApi> = {
      dayFiles: async () => ({}),
      caseDays: async () => ({ files: {}, gone: {}, begun: {} }),
      dataView: async () => view(),
      requestCounters: async () => ({ today: { count: 0, minutes: 0 }, week: { count: 0, minutes: 0 }, byPerson: {}, complete: true })
    }
    ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
    useData.setState({ view: view(), rd: rdFrom({}), requests: records.map((r) => requestFrom(r)!) })
    await mount(createElement(CasesPage))
    const row = host!.querySelector<HTMLElement>('[data-case="t1"]')!
    await act(async () => el('case-plan-open', row).click())
    await typeLeave(el('case-plan-date', row), '27.03.2027')
    await typeLeave(el('case-plan-start', row), '2:30')
    expect(errorOf('case-plan-start')).toBe(SKIPPED_HOUR)
    expect(el('case-plan-start', row).value).toBe('')
    await typeLeave(el('case-plan-start', row), '3:00')
    expect(errorOf('case-plan-start')).toBeNull()
    expect(el('case-plan-start', row).value).toBe('03:00 +1')
  })

  it('D1042: każde pole godziny z datą dnia sprawdza godzinę nieistniejącą tą samą regułą (pobudka 4:00–12:00, wykłady i kreator – bez dnia)', () => {
    const src = (f: string) => readFileSync(`src/renderer/features/${f}.tsx`, 'utf8')
    const fieldsOf = (text: string) => [...text.matchAll(/<(TimeField|EndField)\b[^]*?\/>/g)].map((m) => m[0])
    for (const f of ['plan/BlockEditor', 'week/NewBlockPopover', 'cases/CasesPage', 'cases/PlanGroupDialog', 'ritual/dayTime']) {
      const fields = fieldsOf(src(f))
      expect(fields.length, f).toBeGreaterThan(0)
      for (const field of fields) expect(field, f).toMatch(/check=\{/)
    }
    expect(src('ritual/dayTime')).toContain('skippedHourOf(date, m)')
    // „Zakończ o…” (panel and menu) gives the parser the block's day.
    expect(src('today/blockNow')).toContain('parseEndAt(text, liveEndAt(date, range), date)')
    expect(src('plan/BlockGroupMenu')).toContain('parseEndAt(text, liveEndAt(where.date, range), where.date)')
  })
})
