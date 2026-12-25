// @vitest-environment jsdom
/**
 * D1130: the other places of the window that name a routine – with „Rutyny” put away none of them does, with them shown each still does (one check of both per
 * place, so a place that forgets the list fails): „Tydzień” (the day's menu, its hint, the tile's counter), „Nowy blok”, the panels of „Dziś”, „Szablony” and
 * the series, the selection's menu, the configurator and „Na skali”, the list of shortcuts, Ctrl K.
 */
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { newSeries } from '@shared/engine/series'
import { daysViewOf, weekDates, weekViewOf, type HorizonDay } from '@shared/engine/week'
import { planSourceSaves, type SourceBlock } from '@shared/engine/costSource'
import { planBlock, templateFrom, type PlanBlock } from '@shared/model/plan'
import { rdFrom, type RdFile } from '@shared/model/rd'
import type { Routine } from '@shared/model/routines'
import type { SeriesBlock } from '@shared/model/series'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import type { Step } from '@shared/model/steps'
import type { PastBlock } from '@shared/similar'
import { weekStart } from '@shared/time/day'
import { PAGE_LABEL, pageKeys } from '@renderer/app/pages'
import { CompactContext } from '@renderer/components/compact'
import { OnScaleDialog } from '@renderer/features/costWizard/OnScaleDialog'
import { useWizardItems } from '@renderer/features/costWizard/useWizardItems'
import { HelpHost } from '@renderer/features/help/HelpDialog'
import { saveAsSource } from '@renderer/features/plan/BlockGroupMenu'
import { blockKey } from '@renderer/features/plan/groupMenu'
import { sourcesFrom, sourcesWhy } from '@renderer/features/plan/groupSources'
import { searchRecords } from '@renderer/features/search/records'
import { SeriesEditor } from '@renderer/features/series/SeriesEditor'
import { TemplatesPage } from '@renderer/features/templates/TemplatesPage'
import { BlockDayNotes } from '@renderer/features/today/DayNotes'
import { DayRail } from '@renderer/features/today/DayPanels'
import { WorseDayHead } from '@renderer/features/today/WorseDay'
import { NewBlockPopover } from '@renderer/features/week/NewBlockPopover'
import { WeekPage } from '@renderer/features/week/WeekPage'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { closeHelp, showHelp } from '@renderer/store/help'
import { useDaysView, useWeekView } from '@renderer/store/horizon'
import { NO_MEMORY, useUi } from '@renderer/store/ui'
import { block, Scenario } from '../unit/engine/dsl'

vi.mock('@renderer/store/horizon', () => ({ useWeekView: vi.fn(), useDaysView: vi.fn(), useGoalsView: vi.fn(() => ({ view: null, failed: false })), useMonthView: vi.fn(() => ({ view: null, failed: false })) }))

const TODAY = '2026-11-18'
const routine: Routine = { id: 'r1', name: 'Poranek', normal: [{ id: 'a', name: 'Prysznic', min: 10 }, { id: 'b', name: 'Śniadanie', min: 20 }], worse: [], archived: false, costs: { head: 4, emotions: 1, senses: 1, body: 0 }, regenAfter: 'always' }
const ON = rdFrom({})
const OFF = rdFrom({ general: { features: { routines: false } } })
const names = (rd: RdFile) => ({ rd, settings: DEFAULT_SETTINGS, routines: [routine], requests: [] })
/** A list of the block's own made of the routine's (T1102): both its steps and one more. */
const LIST: Step[] = [
  { id: 'a', title: 'Prysznic', order: 0, done: true },
  { id: 'b', title: 'Śniadanie', order: 1, done: false },
  { id: 'n', title: 'leki', order: 2, done: false }
]
const mine = (more: Partial<PlanBlock> = {}): PlanBlock => ({ ...planBlock({ id: 'rut', categoryId: 'rutyny', startMin: 480, durationMin: 45, origin: 'user', routine: 'r1' })!, ...more })

let root: Root | null = null
let host: HTMLElement | null = null
let offEscape: () => void = () => undefined
const START = useData.getState()
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollIntoView ??= () => undefined
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T10:00:00Z`))
  localStorage.clear()
  offEscape = installEscape()
  ;(window as unknown as { rd: unknown }).rd = new Proxy({ pastBlocks: async () => PAST, durationHistory: async () => Promise.reject(new Error('bez folderu')) } as Record<string, unknown>, { get: (t, k: string) => t[k] ?? (async () => null) })
  useUi.setState({ page: 'today', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY })
})
const clear = () => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
}
afterEach(() => {
  clear()
  closeHelp()
  offEscape()
  vi.useRealTimers()
  document.body.innerHTML = ''
  useData.setState(START, true)
})
async function mount(node: ReactNode): Promise<HTMLElement> {
  clear()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
  await act(async () => void (await new Promise((r) => setTimeout(r, 0))))
  return host
}
const store = (rd: RdFile, more: Partial<ReturnType<typeof useData.getState>> = {}) => {
  clear()
  useData.setState({ rd, routines: [routine], templates: [], requests: [], series: [], seriesPlans: [], allDay: [], view: { status: 'open', today: TODAY, allDay: [], computers: [], problems: [] } as unknown as DataView, ...more })
}
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const stepTitles = () => [...document.querySelectorAll<HTMLInputElement>('[data-testid="step-title"]')].map((i) => i.value)
const PAST: PastBlock[] = [{ name: 'Poranek', categoryId: 'rutyny', variantId: null, routine: 'r1', durationMin: 30, count: 5, last: '2026-11-17' }]

/** Today with a routine's block begun at 8:00 and ended – its steps not ticked off. */
function dayModel(): DayModel {
  const s = new Scenario({ date: TODAY, plan: [{ ...block({ id: 'rut', cat: 'rutyny', at: '08:00', min: 30, origin: 'user' }), routine: 'r1' }], wake: '07:00' })
  s.presence('07:00').start('rut', '08:00').end('rut', '08:30')
  const ctx = s.contextAt(s.at('09:00'))
  const state = computeDay(ctx)
  return { date: TODAY, ctx, state, snapshot: s.snapshot, dayFile: null, data: { date: TODAY, dayFile: null, nextFile: null, prevFile: null, events: s.events, complete: true, unknown: false, away: false }, energy: computeEnergy(ctx, state) } as unknown as DayModel
}

describe('„Dziś”: szyna „Dzień”, uwagi w panelu bloku i „Gorszy dzień”', () => {
  it('szyna bez kropki „rutyna czeka na kroki”', async () => {
    const dot = async (rd: RdFile) => {
      store(rd)
      await mount(createElement(DayRail, { model: dayModel(), routines: true, past: false }))
      return [q('day-rail-routine') != null, /rutyna/.test(q('day-rail')!.getAttribute('aria-label')!)]
    }
    expect(await dot(ON)).toEqual([true, true])
    expect(await dot(OFF)).toEqual([false, false])
  })

  it('panel bloku bez linii o rutynie, która czeka', async () => {
    const said = async (rd: RdFile) => {
      store(rd)
      return (await mount(createElement(BlockDayNotes, { model: dayModel(), names: names(rd), today: TODAY, onShow: () => undefined }))).textContent
    }
    expect(await said(ON)).toMatch(/Poranek/)
    expect(await said(OFF)).not.toMatch(/Poranek/)
  })

  it('podpowiedź „Gorszy dzień” nie obiecuje list na gorsze dni', async () => {
    const title = async (rd: RdFile) => {
      store(rd)
      await mount(createElement(WorseDayHead, { model: dayModel() }))
      return q('worse-day')!.title
    }
    expect(await title(ON)).toBe('Rutyny dnia w wersji na gorsze dni i wcześniejsza granica pracy – jedno „Cofnij”.')
    expect(await title(OFF)).toBe('Wcześniejsza granica pracy – jedno „Cofnij”.')
  })
})

describe('„Tydzień” i okienko „Nowy blok”', () => {
  const day = (date: string): HorizonDay =>
    ({
      date,
      when: date < TODAY ? 'past' : date === TODAY ? 'today' : 'future',
      read: 'full',
      dayType: null,
      templateId: null,
      frozen: false,
      blocks: date === '2026-11-20' ? [{ id: 'rut', named: { categoryId: 'rutyny', variantId: null, routine: 'r1', requests: [], note: '' }, categoryId: 'rutyny', startMin: 480, endMin: 600, state: 'planned', outsidePlan: false, background: false, steps: LIST }] : [],
      wakeMin: null,
      bedtimeMin: null,
      boundary: null,
      extensionMin: 0,
      regen: null,
      studyMin: 0,
      sessions: { clean: 0, extended: 0, outsidePlan: 0 },
      energy: null,
      budget: null
    }) as HorizonDay
  beforeEach(() => {
    vi.mocked(useWeekView).mockImplementation((date) => ({ view: weekViewOf(weekStart(date), TODAY, weekDates(weekStart(date)).map(day)), failed: false }))
    vi.mocked(useDaysView).mockImplementation((dates) => ({ view: daysViewOf(dates, TODAY, dates.map(day)), failed: false }))
  })

  it('menu nagłówka dnia (D1118) bez „Zapisz jako rutynę…”, podpowiedź nagłówka o rutynach nie mówi, licznik kafelka bez kroków rutyny', async () => {
    const week = async (rd: RdFile) => {
      store(rd)
      useUi.setState({ page: 'week' })
      await mount(createElement(WeekPage))
      const head = q('week-day-2026-11-20')!
      const title = head.title
      const tile = q('week-block-2026-11-20-rut')!.textContent!
      await act(async () => void head.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 200, clientY: 200 })))
      expect(q('week-day-menu-save-template')).not.toBeNull()
      return { menu: q('week-day-menu-save-routine') != null, title: /rutyn/.test(title), counter: /✓ (\d\/\d)/.exec(tile)?.[1] }
    }
    expect(await week(ON)).toEqual({ menu: true, title: false, counter: '1/3' })
    expect(await week(OFF)).toEqual({ menu: false, title: false, counter: '0/1' })
  })

  it('„Nowy blok” z podpowiedzianym blokiem rutyny: „Regeneracja po bloku” bez „Jak rutyna”', async () => {
    const hint = async (rd: RdFile) => {
      store(rd)
      const popover = createElement(NewBlockPopover, { dates: ['2026-11-19'], startMin: 540, durationMin: 60, today: TODAY, namesOf: () => names(rd), place: { left: 0, top: 0 }, dragged: false, onClose: () => undefined, onDates: () => undefined, onMore: () => undefined })
      await mount(createElement(CompactContext.Provider, { value: true }, popover))
      const item = [...document.querySelectorAll<HTMLElement>('[role="option"], [data-testid^="block-suggest"] button, [data-testid^="block-suggest-item"]')].find((x) => x.textContent!.includes('Poranek'))!
      await act(async () => void item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
      return document.body.textContent!.includes('Jak rutyna.')
    }
    expect(await hint(ON)).toBe(true)
    expect(await hint(OFF)).toBe(false)
  })
})

describe('„Szablony” i serie', () => {
  const template = templateFrom({ schema: 1, id: 't1', name: 'Dzień pracy', dayType: 'zwykly', weekdays: [], versions: { '2026-01-01': { blocks: [{ id: 'tb', categoryId: 'rutyny', startMin: 480, durationMin: 45, routine: 'r1', steps: LIST.map(({ done: _d, ...s }) => s) }] } } })!
  const seriesBlock: SeriesBlock = { categoryId: 'rutyny', variantId: null, startMin: 480, durationMin: 45, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: null, routine: 'r1', steps: LIST.map((s) => ({ ...s, done: false })) }
  const series = newSeries('s1', seriesBlock, '2026-01-01', { kind: 'daily' }, 'ask', { until: null, count: null })

  it('zdanie o szablonie, serii i rutynie mówi bez „Rutyn” tylko o dwóch pierwszych', async () => {
    const said = async (rd: RdFile) => {
      store(rd)
      return /rutyna – kroki/.test((await mount(createElement(TemplatesPage))).textContent!)
    }
    expect(await said(ON)).toBe(true)
    expect(await said(OFF)).toBe(false)
  })

  it('lista „Kroki” bloku szablonu i serii: bez kroków rutyny, własne zostają', async () => {
    const lists = async (rd: RdFile) => {
      store(rd, { templates: [template], series: [series], seriesPlans: [{ series, last: null }] })
      useUi.setState({ page: 'templates', pick: { kind: 'templateBlock', id: 'tb', parent: 't1' } as never })
      await mount(createElement(TemplatesPage))
      const ofTemplate = stepTitles()
      await mount(createElement(SeriesEditor, { series, today: TODAY, onClosed: () => undefined }))
      return [ofTemplate, stepTitles()]
    }
    expect(await lists(ON)).toEqual([LIST.map((s) => s.title), LIST.map((s) => s.title)])
    expect(await lists(OFF)).toEqual([['leki'], ['leki']])
  })

  it('Ctrl K: tekst bloku szablonu i serii bez kroków rutyny', () => {
    const texts = (rd: RdFile) =>
      searchRecords({ today: TODAY, rd, templates: [template], requests: [], routines: [routine], series: [{ series, last: null }], blocks: [], pageLabel: PAGE_LABEL, pageKeys })
        .filter((r) => r.kind === 'templateBlock' || r.kind === 'series')
        .map((r) => [/Prysznic/.test(r.text ?? ''), /leki/.test(r.text ?? '')])
    expect(texts(ON)).toEqual([[true, true], [true, true]])
    expect(texts(OFF)).toEqual([[false, true], [false, true]])
  })
})

describe('menu zaznaczonych bloków', () => {
  it('bloki z kilku dni: powód przy „Zapisz jako szablon…” nie wspomina o rutynie', () => {
    const why = (rd: RdFile) => (store(rd), (saveAsSource('week', [blockKey(TODAY, 'a'), blockKey('2026-11-19', 'b')]) as { why: string }).why)
    expect(why(ON)).toBe('Szablon i rutynę zapiszesz z bloków jednego dnia')
    expect(why(OFF)).toBe('Szablon zapiszesz z bloków jednego dnia')
  })

  it('„Zapisz koszty na stałe w źródłach” dla bloku rutyny: wyłączone z prawdziwym powodem – źródło jest, tylko ukryte', () => {
    const own = { head: 7, emotions: 1, senses: 1, body: 0 }
    const of = (rd: RdFile) => {
      store(rd)
      return planSourceSaves([{ key: 'rut', date: TODAY, block: mine({ costs: own }), cost: { costs: own, base: routine.costs!, own: true, edit: true }, state: 'open' } as SourceBlock], sourcesFrom())
    }
    expect(of(ON).saves.map((s) => s.source.kind)).toEqual(['routine'])
    const off = of(OFF)
    expect(off.saves).toEqual([])
    expect(off.skipped).toEqual([{ key: 'rut', why: 'z ukrytej rutyny' }])
    expect(sourcesWhy(off.skipped)).toBe('Koszt tych bloków daje rutyna, a „Rutyny” są ukryte – włączysz je w Ustawieniach → Moduły')
  })
})

describe('koszty na skali', () => {
  it('konfigurator nie pyta o koszty rutyn', async () => {
    let kinds: string[] = []
    const Probe = () => ((kinds = [...new Set(useWizardItems().map((i) => i.kind))]), null)
    const of = async (rd: RdFile) => (store(rd), await mount(createElement(Probe)), kinds.includes('routine'))
    expect(await of(ON)).toBe(true)
    expect(await of(OFF)).toBe(false)
  })

  it('„Na skali” bloku, który bierze koszt z rutyny: wiersz nie mówi „jak rutyna”', async () => {
    const said = async (rd: RdFile) => {
      store(rd)
      const costs = routine.costs!
      const target = { kind: 'block', name: 'Poranek', costs, own: false, typicalMin: 30, sourceKey: 'r:r1', base: costs, where: { where: 'day', ref: TODAY, version: null, block: { id: 'rut', durationMin: 45 } } }
      await mount(createElement(OnScaleDialog, { open: { target } as never, onClose: () => undefined }))
      return document.body.textContent!.includes('jak rutyna')
    }
    expect(await said(ON)).toBe(true)
    expect(await said(OFF)).toBe(false)
  })
})

describe('„Skróty” i „Jak to działa”', () => {
  it('lista skrótów i pojęcia nie mówią o rutynach ani „Pokoju”, gdy są schowane', async () => {
    const says = async (rd: RdFile) => {
      store(rd)
      showHelp('shortcuts')
      await mount(createElement(HelpHost))
      const keys = /rutyn/.test(q('shortcuts')!.textContent!)
      act(() => showHelp('concepts'))
      return [keys, /elementy pokoju/.test(q('concept-notes')!.textContent!)]
    }
    expect(await says(ON)).toEqual([true, true])
    expect(await says(rdFrom({ general: { features: { routines: false, room: false } } }))).toEqual([false, false])
  })
})
