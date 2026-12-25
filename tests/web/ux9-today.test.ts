// @vitest-environment jsdom
/**
 * UX9 („Dziś” lżej: D3, D4, D7, D8, D10; D563 P10, P11): the panel of a new block says it is a draft („Nowy blok”, „Zapisze się, gdy
 * opuścisz panel · Esc – odrzuć”); the day's warnings stand only in the side panel and in the block's panel (never in the morning plan);
 * „Zatwierdź” of the morning plan stands once – at the end of its list, or in the header of the folded card (D1108); a routine's card ends with „Zakończ rutynę (3 z 5)”; the unit and the range of a cost
 * stand in the legend (under „?”) and in the small window of a tile; „Dzień w liczbach” explains its rows; „Tydzień” and the small
 * window of a new block say what the gestures do; the note's toolbar says what Esc does.
 */
import { readFileSync } from 'node:fs'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import { daysViewOf, weekDates, weekViewOf, type HorizonDay } from '@shared/engine/week'
import type { RoutineDue } from '@shared/engine/routineCheck'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { rdFrom } from '@shared/model/rd'
import { weekStart } from '@shared/time/day'
import { CompactContext } from '@renderer/components/compact'
import { EnergyLegendHelp } from '@renderer/features/plan/EnergyLanes'
import { COST_SCALE_TEXT } from '@renderer/features/plan/energyDraw'
import { BlockEditor } from '@renderer/features/plan/BlockEditor'
import { popPlace } from '@renderer/features/plan/TileCost'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { NoteEditor } from '@renderer/features/note/NoteEditor'
import { DayNumbers, DaySummary } from '@renderer/features/today/DayNumbers'
import { DayWarnings, dayWarningTexts } from '@renderer/features/today/DayWarnings'
import { RoutineCard, RoutinesWaiting } from '@renderer/features/today/RoutineCard'
import { BlockDayNotes } from '@renderer/features/today/DayNotes'
import { SidePanel } from '@renderer/features/today/TodayPage'
import type { Routine } from '@shared/model/routines'
import { NewBlockPopover } from '@renderer/features/week/NewBlockPopover'
import { WeekPage } from '@renderer/features/week/WeekPage'
import { installEscape } from '@renderer/lib/escape'
import { useCalendarFilter } from '@renderer/features/calendars/calendarFilter'
import { logEvents, useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { useDaysView, useWeekView } from '@renderer/store/horizon'
import { NO_MEMORY, useUi } from '@renderer/store/ui'
import { block as dslBlock, hourlyToWhole, Scenario } from '../unit/engine/dsl'
import { morningCard, morningModel, morningNames, stubMorning } from './morningCard'

vi.mock('@renderer/store/horizon', () => ({ useWeekView: vi.fn(), useDaysView: vi.fn(), useGoalsView: vi.fn(() => ({ view: null, failed: false })), useMonthView: vi.fn() }))
vi.mock('@renderer/store/data', async (orig) => ({ ...(await orig<typeof import('@renderer/store/data')>()), logEvents: vi.fn(async () => true) }))

const DATE = '2026-10-21'
const TODAY = '2026-11-18'
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
  Element.prototype.scrollIntoView ??= () => undefined
})
beforeEach(() => {
  ;(window as unknown as { rd: unknown }).rd = { pathForFile: (f: File) => `C:/${f.name}` }
  vi.mocked(logEvents).mockClear().mockResolvedValue(true)
  localStorage.clear()
  useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView, allDay: [] })
  useUi.setState({ page: 'week', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY })
  useCalendarFilter.setState({ hidden: [], revealed: null })
  const day = (date: string): HorizonDay =>
    ({ date, when: date < TODAY ? 'past' : date === TODAY ? 'today' : 'future', read: 'full', dayType: null, templateId: null, frozen: false, blocks: [], wakeMin: 7 * 60, bedtimeMin: null, boundary: null, extensionMin: 0, regen: null, studyMin: 0, sessions: { clean: 0, extended: 0, outsidePlan: 0 }, energy: null, budget: null }) as HorizonDay
  vi.mocked(useWeekView).mockImplementation((date) => {
    const week = weekStart(date)
    return { view: weekViewOf(week, TODAY, weekDates(week).map(day)), failed: false }
  })
  vi.mocked(useDaysView).mockImplementation((dates) => ({ view: daysViewOf(dates, TODAY, dates.map(day)), failed: false }))
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
})

async function render(node: Parameters<Root['render']>[0]): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))

/** A day with a work block that outruns the budget, the maximum and the minimum of regeneration (the engine warns). */
function overloaded() {
  const s = new Scenario({ date: DATE, plan: [hourlyToWhole(dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 13 * 60 })), dslBlock({ id: 'dz', cat: 'sesja', at: '21:30', min: 60, fixed: true })] })
  const state = s.state('07:00')
  return { s, state, model: { date: DATE, state, energy: { warnings: [] }, ctx: s.contextAt(s.at('07:00')), dayFile: null, data: { dayFile: null } } as unknown as DayModel }
}
/** A day with one work block: a proposal of the boundary, none approved. */
function proposed() {
  const s = new Scenario({ date: DATE, plan: [dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 })] })
  const state = s.state('07:00')
  return { state, model: { date: DATE, state, ctx: s.contextAt(s.at('07:00')), dayFile: null, data: { dayFile: null } } as unknown as DayModel }
}

describe('panel nowego bloku (D4)', () => {
  const open = (block = dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), o: Partial<Parameters<typeof BlockEditor>[0]> = {}) =>
    render(createElement(BlockEditor, { block, plan: [], names, computers: [], onChange: () => undefined, onClose: () => undefined, ...o }))

  it('szkic nietknięty: nagłówek „Nowy blok” i linia o zapisie przy opuszczeniu panelu i o Esc', async () => {
    await open(undefined, { newBlock: { add: () => undefined, discards: true } })
    expect(q('block-editor')!.querySelector('h3')!.textContent).toBe('Nowy blok')
    expect(q('block-draft-hint')!.textContent).toBe('Zapisze się, gdy opuścisz panel · Esc – odrzuć')
  })

  it('szkic ruszony albo z rozpoczętym zapisem: Esc go nie odrzuci – linia mówi tylko o zapisie', async () => {
    await open(undefined, { newBlock: { add: () => undefined, discards: false } })
    expect(q('block-draft-hint')!.textContent).toBe('Zapisze się, gdy opuścisz panel')
  })

  it('telefon (iPhone nie ma Esc): nietknięty szkic bez „Esc”, z „Dodaj” i „Odrzuć” (P-24, T4464, D845)', async () => {
    const calls: string[] = []
    const draft = { block: dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), plan: [], names, computers: [], onChange: () => undefined, onClose: () => undefined }
    await render(createElement(CompactContext.Provider, { value: true }, createElement(BlockEditor, { ...draft, newBlock: { add: () => undefined, discards: true, onAdd: () => void calls.push('add'), onDiscard: () => void calls.push('discard'), dropsUntouched: true } })))
    expect(q('block-draft-hint')!.textContent).toBe('Zamknięcie zapisze zmieniony blok, nietknięty zniknie')
    expect(q('block-draft-hint')!.textContent).not.toContain('Esc')
    expect(q('block-draft-add')!.textContent).toBe('Dodaj')
    expect(q('block-draft-discard')!.textContent).toBe('Odrzuć')
    click(q('block-draft-add')!)
    click(q('block-draft-discard')!)
    expect(calls).toEqual(['add', 'discard'])
  })

  it('telefon, szkic z „Więcej” (Tydzień, miesiąc – T4641): zamknięcie go zapisze, więc podpowiedź nie mówi, że nietknięty zniknie', async () => {
    await render(createElement(CompactContext.Provider, { value: true }, createElement(BlockEditor, { block: dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), plan: [], names, computers: [], onChange: () => undefined, onClose: () => undefined, newBlock: { add: () => undefined, discards: true, onAdd: () => undefined, onDiscard: () => undefined } })))
    expect(q('block-draft-hint')!.textContent).toBe('Zapisze się, gdy opuścisz panel')
    expect(q('block-draft-add')).not.toBeNull()
  })

  it('telefon: w trakcie zapisu „Dodaj” oba przyciski wyłączone – „Odrzuć” nie zgubi zapisywanego bloku (T4642)', async () => {
    const calls: string[] = []
    await render(createElement(CompactContext.Provider, { value: true }, createElement(BlockEditor, { block: dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), plan: [], names, computers: [], onChange: () => undefined, onClose: () => undefined, newBlock: { add: () => undefined, discards: false, onAdd: () => void calls.push('add'), onDiscard: () => void calls.push('discard'), saving: true, dropsUntouched: true } })))
    expect((q('block-draft-add') as HTMLButtonElement).disabled).toBe(true)
    expect((q('block-draft-discard') as HTMLButtonElement).disabled).toBe(true)
    click(q('block-draft-discard')!)
    expect(calls).toEqual([])
  })

  it('telefon bez wywołań „Dodaj” / „Odrzuć” (arkusz innego ekranu): sama podpowiedź jak dotąd, bez przycisków; komputer – nigdy przycisków', async () => {
    await render(createElement(CompactContext.Provider, { value: true }, createElement(BlockEditor, { block: dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), plan: [], names, computers: [], onChange: () => undefined, onClose: () => undefined, newBlock: { add: () => undefined, discards: true } })))
    expect(q('block-draft-hint')!.textContent).toBe('Zapisze się, gdy opuścisz panel')
    expect(q('block-draft-actions')).toBeNull()
    await open(undefined, { newBlock: { add: () => undefined, discards: true, onAdd: () => undefined, onDiscard: () => undefined } })
    expect(q('block-draft-actions')).toBeNull()
  })

  it('zapisany blok: jego nazwa w nagłówku i bez linii o szkicu', async () => {
    await open()
    expect(q('block-editor')!.querySelector('h3')!.textContent).not.toBe('Nowy blok')
    expect(q('block-draft-hint')).toBeNull()
  })
})

describe('ostrzeżenia dnia (D3, P10)', () => {
  it('teksty z planu porannego (godzina maksimum, liczby budżetu, co zrobić) – zostają, jedna lista dla obu paneli', () => {
    const { model, state } = overloaded()
    expect(state.warnings.length).toBeGreaterThan(0)
    const texts = dayWarningTexts(model)
    expect(texts).toHaveLength(3)
    expect(texts.join(' | ')).toMatch(/Praca kończy się po maksimum \(\d\d?:\d\d\)\. Możesz przenieść blok/)
    expect(texts.join(' | ')).toMatch(/Plan przekracza budżet pracy \(.+ z .+\)/)
    expect(texts.join(' | ')).toContain('Minimum regeneracji nie mieści się przed porą snu')
  })

  it('minimum regeneracji: dwa przypadki – dwa zdania (nieosiągalne vs twardy koniec przed końcem pracy)', () => {
    const { state, model } = proposed()
    const max = state.boundary.max
    const with_ = (hardEnd: { unreachable: boolean; at: number }) => ({ ...model, energy: { warnings: [] }, state: { ...state, forecastWorkEnd: max - 10, hardEnd } }) as unknown as DayModel
    const unreachable = dayWarningTexts(with_({ unreachable: true, at: 0 }))
    expect(unreachable).toEqual(['Minimum regeneracji nie mieści się przed porą snu.'])
    const early = dayWarningTexts(with_({ unreachable: false, at: max - 20 }))
    expect(early).toEqual(['Twardy koniec projektów wypada przed końcem pracy.'])
  })

  it('dzień miniony: bez rady „co zrobić” (neutralnie), liczby zostają', () => {
    const { model } = overloaded()
    const now = dayWarningTexts(model)
    const past = dayWarningTexts(model, true)
    expect(now.join(' ')).toContain('Możesz przenieść blok')
    expect(past.join(' ')).not.toContain('Możesz przenieść blok')
    expect(past[0]).toMatch(/^Praca kończy się po maksimum \(\d\d?:\d\d\)\.$/)
    expect(past).toHaveLength(now.length)
  })

  it('ostrzeżenie energii (rezerwa) też – po tekstach dnia, z wielką literą', () => {
    const { model } = overloaded()
    const withEnergy = { ...model, energy: { warnings: ['prognoza energii na poziomie rezerwy'], assumedPlan: true } } as unknown as DayModel
    expect(dayWarningTexts(withEnergy).at(-1)).toBe('Prognoza energii na poziomie rezerwy')
    const calm = new Scenario({ date: DATE, plan: [dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 })] })
    const quiet = { date: DATE, state: calm.state('07:00'), energy: { warnings: [], assumedPlan: true } } as unknown as DayModel
    expect(dayWarningTexts(quiet)).toEqual([])
    expect(dayWarningTexts({ ...quiet, energy: { warnings: ['prognoza energii na poziomie rezerwy'], assumedPlan: true } } as unknown as DayModel)).toEqual(['Prognoza energii na poziomie rezerwy'])
  })

  it('lista w komponencie; pusta – nic', async () => {
    await render(createElement(DayWarnings, { warnings: ['a', 'b'] }))
    expect([...q('day-warnings')!.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['a', 'b'])
    act(() => root!.unmount())
    await render(createElement(DayWarnings, { warnings: [] }))
    expect(q('day-warnings')).toBeNull()
  })

  it('panel bloku pokazuje je pod nagłówkiem (przekroczenie budżetu widać od razu przy otwartym bloku)', async () => {
    const { model } = overloaded()
    await render(
      createElement(BlockEditor, { block: dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), plan: [], names, computers: [], onChange: () => undefined, onClose: () => undefined, dayNotes: createElement(DayWarnings, { warnings: dayWarningTexts(model) }) })
    )
    expect(q('block-editor')!.querySelector('[data-testid="day-warnings"]')).not.toBeNull()
    expect(q('day-warnings')!.textContent).toContain('Plan przekracza budżet pracy')
  })
})

describe('„Zatwierdź” planu porannego: w nagłówku zwiniętej karty, na końcu listy rozwiniętej (D8, D1108)', () => {
  const open = async (model: DayModel, o: { goals?: boolean } = {}) => {
    const { checkin } = stubMorning(DATE, { dayData: async (d) => (d === DATE ? model.data : { ...model.data, date: d, events: [] }) })
    await render(morningCard(model, { names: morningNames(DATE, o) }))
    return { checkin }
  }
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
  const fold = async () => {
    await act(async () => click(q('morning-toggle')!))
    expect(q('morning-steps')).toBeNull()
  }
  const day = (o: Parameters<typeof morningModel>[3] = {}) => morningModel(new Scenario({ date: DATE, plan: [dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 })] }), DATE, '07:00', o)

  it('propozycja granicy bez zatwierdzenia: „Zatwierdź” nagłówka zwiniętej karty zatwierdza plan jak to na końcu listy', async () => {
    const model = day()
    expect(model.state.boundary.proposal).not.toBeNull()
    for (const folded of [false, true]) {
      vi.mocked(logEvents).mockClear()
      await open(model)
      if (folded) await fold()
      expect(q(folded ? 'morning-plan-head' : 'morning-foot')!.contains(q('morning-approve'))).toBe(true)
      expect(q('morning-approve')!.textContent).toBe('Zatwierdź')
      await act(async () => click(q('morning-approve')!))
      await settle()
      expect(logEvents).toHaveBeenCalledTimes(1)
      expect(logEvents).toHaveBeenCalledWith([expect.objectContaining({ k: 'boundary.approve', day: DATE, auto: false, plan: ['a'] })])
      act(() => root!.unmount())
      host!.remove()
    }
  })

  it('zawsze jedno „Zatwierdź”, nie w przycisku zwijania – klik nie zwija ani nie rozwija karty', async () => {
    await open(day())
    expect(document.querySelectorAll('[data-testid="morning-approve"]')).toHaveLength(1)
    await fold()
    expect(document.querySelectorAll('[data-testid="morning-approve"]')).toHaveLength(1)
    expect(q('morning-toggle')!.contains(q('morning-approve'))).toBe(false)
    vi.mocked(logEvents).mockResolvedValue(false)
    await act(async () => click(q('morning-approve')!))
    await settle()
    expect(q('morning-toggle')!.getAttribute('aria-expanded')).toBe('false')
  })

  it('w czasie zapisu cała karta jest „zajęta” („Zatwierdź”, odpowiedzi, „Gorszy dzień”) – drugi klik nie zatwierdza drugi raz', async () => {
    let finish: (v: boolean) => void = () => undefined
    vi.mocked(logEvents).mockImplementationOnce(() => new Promise<boolean>((r) => (finish = r)))
    const { checkin } = await open(day({ checkinAt: null }))
    await act(async () => click(q('morning-approve')!))
    await settle()
    expect(logEvents).toHaveBeenCalledTimes(1)
    for (const id of ['morning-approve', 'checkin-usual', 'worse-day']) expect((q(id) as HTMLButtonElement).disabled).toBe(true)
    await act(async () => click(q('morning-approve')!))
    await act(async () => finish(true))
    expect(logEvents).toHaveBeenCalledTimes(1)
    expect(checkin).toHaveBeenCalledTimes(1)
  })

  it('bez przycisku: plan zatwierdzony i nic do decyzji, dzień bez propozycji; zatwierdzony z wierszem listy – jest i nie zatwierdza drugi raz', async () => {
    await open(day({ approved: true }))
    expect(q('morning-approve')).toBeNull()
    expect(q('morning-plan-head')!.textContent).toContain('zatwierdzony')
    act(() => root!.unmount())
    host!.remove()
    const empty = morningModel(new Scenario({ date: DATE, plan: [] }), DATE)
    await open(empty)
    expect(empty.state.boundary.proposal).toBeNull()
    expect(q('morning-approve')).toBeNull()
    expect(q('morning-state')!.textContent).toBe('nic do decyzji')
    act(() => root!.unmount())
    host!.remove()
    const { checkin } = await open(day({ approved: true, checkinAt: null }))
    expect(q('morning-state')!.textContent).toBe('zatwierdzony · do decyzji 1')
    await act(async () => click(q('morning-approve')!))
    await settle()
    expect(checkin).toHaveBeenCalledTimes(1)
    expect(logEvents).not.toHaveBeenCalled()
  })
})

describe('karta rutyny (D8)', () => {
  const step = (id: string, done: boolean) => ({ id, title: id, order: 0, done })
  const card = (done: boolean[]) => {
    const steps = done.map((d, i) => step(`k${i}`, d))
    const due = { block: 'rut', normal: steps, worse: [], version: 'normal', steps, ticked: steps.filter((s) => s.done).map((s) => s.id), from: 0, to: 0 } as unknown as RoutineDue
    const model = { date: DATE, data: { dayFile: null } } as unknown as DayModel
    return render(createElement(RoutineCard, { model, due, block: dslBlock({ id: 'rut', cat: 'rutyny', at: '07:00', min: 10 }), name: 'Poranna' }))
  }

  it('„Zakończ rutynę (2 z 3)” – wiadomo, że to zamyka rutynę i ile kroków', async () => {
    await card([true, true, false])
    expect(q('routine-card-save')!.textContent).toBe('Zakończ rutynę (2 z 3)')
    expect((q('routine-card-save') as HTMLButtonElement).disabled).toBe(false)
  })

  it('nic nie odhaczone: „Zakończ rutynę (0 z 3)” wyłączone, „✓ Wszystkie” działa', async () => {
    await card([false, false, false])
    expect(q('routine-card-save')!.textContent).toBe('Zakończ rutynę (0 z 3)')
    expect((q('routine-card-save') as HTMLButtonElement).disabled).toBe(true)
    expect((q('routine-card-all') as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('rutyna w toku przy otwartym panelu bloku (D8, P10)', () => {
  const waiting = (due: Array<{ block: string }>, onShow = vi.fn()) => {
    const plan = due.map((d) => dslBlock({ id: d.block, cat: 'rutyny', at: '07:00', min: 10 }))
    const model = { date: DATE, ctx: { plan }, state: {}, dayFile: null } as unknown as DayModel
    return render(createElement(RoutinesWaiting, { due: due as unknown as RoutineDue[], model, names, onShow })).then(() => onShow)
  }

  it('jedna rutyna: „Rutyna „X” czeka na kroki” i przejście do karty (zamknięcie panelu)', async () => {
    const onShow = await waiting([{ block: 'rut' }])
    expect(q('routine-waiting')!.textContent).toContain('czeka na kroki')
    await act(async () => click(q('routine-waiting-show')!))
    expect(onShow).toHaveBeenCalledTimes(1)
  })

  it('kilka rutyn: liczba mnoga; żadna – nic', async () => {
    await waiting([{ block: 'a' }, { block: 'b' }])
    expect(q('routine-waiting')!.textContent).toContain('czekają na kroki')
    act(() => root!.unmount())
    await waiting([])
    expect(q('routine-waiting')).toBeNull()
  })
})

describe('legenda energii pod „?” (P10) i koszt (D7)', () => {
  it('zwinięta na starcie; „?” ją rozwija i zwija', async () => {
    await render(createElement(EnergyLegendHelp, { reserve: 30 }))
    expect(q('energy-legend')).toBeNull()
    const t = q('energy-legend-toggle')!
    expect(t.getAttribute('aria-expanded')).toBe('false')
    await act(async () => click(t))
    expect(q('energy-legend')).not.toBeNull()
    expect(t.getAttribute('aria-expanded')).toBe('true')
    await act(async () => click(t))
    expect(q('energy-legend')).toBeNull()
  })

  it('legenda mówi o koszcie: koszt całego bloku od −100 do 100, 1 = 1 punkt energii (D695)', async () => {
    await render(createElement(EnergyLegendHelp, { reserve: 30, open: true }))
    expect(q('energy-legend-cost')!.textContent).toContain('koszt całego bloku, od −100 do 100; 1 = 1 punkt energii')
  })

  const item = (cost: TimelineItem['cost']): TimelineItem => ({ id: 'a', startMin: 600, endMin: 660, title: 'Blok a', marks: [], color: '#F2B66D', categoryId: 'analiza', background: false, movable: true, cost })

  it('okienko kosztu na kafelku ma nagłówek z jednostką i zakresem', async () => {
    const c = { head: 3, emotions: 1, senses: 1, body: 0 }
    await render(createElement(Timeline, { items: [item({ costs: c, base: c, own: false, edit: true })], markers: [], selected: null, onSelect: vi.fn(), onCosts: vi.fn(), from: 6 * 60, to: 22 * 60 }))
    await act(async () => click(q('block-a-cost')!))
    // The same words as the legend's (one text).
    expect(q('cost-pop-head')!.textContent).toContain(COST_SCALE_TEXT)
    expect(COST_SCALE_TEXT).toBe('koszt całego bloku, od −100 do 100; 1 = 1 punkt energii')
  })
})

describe('„Dzień w liczbach” (D7)', () => {
  it('każdy wiersz ma podpowiedź (title) – maksimum, twardy koniec, granica, koniec pracy, pora snu', async () => {
    const { model } = overloaded()
    await render(createElement(DayNumbers, { model }))
    const rows = [...document.body.querySelectorAll('dt')]
    expect(rows.map((r) => r.textContent)).toEqual(['Granica', 'Maksimum', 'Koniec pracy (prognoza)', 'Twardy koniec projektów', 'Pora snu'])
    for (const r of rows) expect(r.getAttribute('title')!.length).toBeGreaterThan(20)
    expect(rows[1]!.getAttribute('title')).toContain('przekroczeni')
    expect(q('side-boundary')).not.toBeNull()
  })

  it('linia nad osią: ten sam tekst co dotąd, każda część z podpowiedzią (budżet, minimum, pula projektów)', async () => {
    const { model } = proposed()
    await render(createElement(DaySummary, { model }))
    const line = q('day-summary')!
    expect(line.textContent).toMatch(/^budżet pracy .+ z .+ · minimum regeneracji .+ · pula projektów .+$/)
    const parts = [...line.querySelectorAll<HTMLElement>('[title]')]
    expect(parts).toHaveLength(3)
    expect(parts[2]!.getAttribute('title')).toContain('limit projektów')
  })
})

describe('podpowiedzi gestów (D10)', () => {
  const mountWeek = async (mode: 'week' | '3days' | 'agenda') => {
    await render(createElement(WeekPage))
    await act(async () => click(q(`week-mode-${mode}`)!))
  }

  it('„Tydzień” i „3 dni”: linia o kliknięciu, przeciągnięciu, Ctrl i Shifcie (D1117); „Agenda” jej nie ma', async () => {
    await mountWeek('week')
    const text = q('week-hint')!.textContent!
    expect(text).toContain('Kliknij pustą godzinę')
    expect(text).toContain('przeciągnij blok')
    expect(text).toContain('z Ctrl – kopia · z Shiftem – z resztą dnia')
    await act(async () => click(q('week-mode-3days')!))
    expect(q('week-hint')).not.toBeNull()
    await act(async () => click(q('week-mode-agenda')!))
    expect(q('week-hint')).toBeNull()
  })

  it('okienko nowego bloku mówi, że zapisuje się samo, i że Esc odrzuca', async () => {
    await render(
      createElement(NewBlockPopover, { dates: [DATE], startMin: 9 * 60, durationMin: 60, today: TODAY, namesOf: () => names, place: { left: 0, top: 0 }, dragged: true, onClose: () => undefined, onDates: () => undefined, onMore: () => undefined })
    )
    expect(q('week-new-hint')!.textContent).toBe('Zapisze się po Enter w nazwie albo po kliknięciu poza okienkiem · Esc – odrzuć')
  })

  it('pasek narzędzi notatki mówi, co robi Esc (P11); notatka tylko do odczytu – bez napisu', async () => {
    await render(createElement(NoteEditor, { value: '', onCommit: () => undefined, olderComputers: [] }))
    expect(q('note-esc-hint')!.textContent).toBe('Esc – cofnij zmiany')
    // „Powiększ”: Esc only shrinks the note then (the unsaved text stays).
    await act(async () => click(q('note-expand')!))
    expect(q('note-esc-hint')!.textContent).toBe('Esc – pomniejsz')
    act(() => root!.unmount())
    await render(createElement(NoteEditor, { value: '', onCommit: () => undefined, olderComputers: [], readOnly: true }))
    expect(q('note-esc-hint')).toBeNull()
  })
})

/** A day with a routine begun at 07:00 (not ticked off), a work block past the maximum and the budget: the engine warns, a routine waits. */
function routineDay() {
  const routine: Routine = { id: 'r', name: 'Poranna', normal: [{ id: 'woda', name: 'woda', min: 2 }, { id: 'kot', name: 'kot', min: 8 }], worse: [], archived: false }
  const s = new Scenario({ date: DATE, plan: [{ ...dslBlock({ id: 'rut', cat: 'rutyny', at: '07:00', min: 10 }), routine: 'r' }, dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 13 * 60 }), dslBlock({ id: 'dz', cat: 'sesja', at: '21:30', min: 60, fixed: true })] }).observe('06:30', null)
  const t = s.at('07:30')
  const model = { date: DATE, state: s.stateAt(t), ctx: s.contextAt(t), energy: { warnings: [] }, dayFile: null, data: { dayFile: null } } as unknown as DayModel
  useData.setState({ routines: [routine] })
  return { model, names: { ...names, routines: [routine] } }
}

describe('panel boczny i panel bloku w „Dziś” (P10, D3, D8) – w DOM', () => {
  const side = (o: { routines: boolean; past: boolean }) => {
    const { model, names: n } = routineDay()
    return render(createElement(SidePanel, { model, names: n, routines: o.routines, past: o.past, onSelect: () => undefined, onMove: () => undefined }))
  }
  const notes = (today: string, onShow = vi.fn()) => {
    const { model, names: n } = routineDay()
    return render(createElement(BlockDayNotes, { model, names: n, today, onShow })).then(() => onShow)
  }

  it('panel boczny, dziś: karty rutyn w nim (nie nad osią), ostrzeżenia z radą', async () => {
    await side({ routines: true, past: false })
    expect(q('day-side')!.querySelector('[data-testid="routine-card"]')).not.toBeNull()
    expect(q('day-warnings')!.textContent).toContain('Możesz przenieść blok')
    expect(q('day-side')!.querySelector('[data-testid="side-boundary"]')).not.toBeNull()
  })

  it('panel boczny dnia minionego: bez kart rutyn i bez rady – same ostrzeżenia', async () => {
    await side({ routines: false, past: true })
    expect(q('routine-card')).toBeNull()
    expect(q('day-warnings')!.textContent).toContain('Praca kończy się po maksimum')
    expect(q('day-warnings')!.textContent).not.toContain('Możesz przenieść blok')
  })

  it('panel bloku, dziś: te same ostrzeżenia i linia o rutynie – także rutyny otwartego bloku (panel nie ma „Zakończ rutynę”), z przejściem do karty', async () => {
    const onShow = await notes(DATE)
    expect(q('day-warnings')!.textContent).toContain('Możesz przenieść blok')
    expect(q('routine-waiting')!.textContent).toBe('Rutyna „Poranna” czeka na krokiPokaż kartę')
    await act(async () => click(q('routine-waiting-show')!))
    expect(onShow).toHaveBeenCalledTimes(1)
  })

  it('panel bloku dnia minionego: ostrzeżenia bez rady, bez linii o rutynie', async () => {
    await notes('2026-10-30')
    expect(q('day-warnings')!.textContent).not.toContain('Możesz przenieść blok')
    expect(q('routine-waiting')).toBeNull()
  })

  it('plan poranny nie niesie ostrzeżeń dnia (jedyne miejsca: panel boczny i panel bloku)', () => {
    const morning = readFileSync('src/renderer/features/today/MorningPlan.tsx', 'utf8')
    expect(morning).not.toContain('morningWarnings(')
    expect(morning).not.toContain('warning-')
  })

  it('legenda energii tylko pod „?”; karty rutyn nie nad osią', () => {
    const page = readFileSync('src/renderer/features/today/TodayPage.tsx', 'utf8')
    const day = page.slice(0, page.indexOf('function SidePanel('))
    expect(day).toContain('<EnergyLegendHelp')
    expect(day).not.toContain('<EnergyLegend ')
    expect(day).not.toContain('<RoutineCards')
  })
})

describe('okienko kosztu: wysokość mierzona (D7)', () => {
  const item = (cost: TimelineItem['cost']): TimelineItem => ({ id: 'a', startMin: 600, endMin: 660, title: 'Blok a', marks: [], color: '#F2B66D', categoryId: 'analiza', background: false, movable: true, cost })
  const anchor = { left: 100, right: 200, top: 486, bottom: 500 }
  const view = { width: 1000, height: 768 }

  it('popPlace: wysokość okienka z pomiaru decyduje, czy stanie pod napisem, czy nad nim', () => {
    expect(popPlace(anchor, view)).toEqual({ left: 8, top: 504 })
    expect(popPlace(anchor, view, 300).top).toBe(486 - 4 - 300)
  })

  it('okienko wyższe niż przewidziano (nagłówek zawinięty): po narysowaniu staje nad napisem, nie wychodzi pod dół ekranu', async () => {
    const c = { head: 3, emotions: 1, senses: 1, body: 0 }
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ ...anchor, x: 100, y: 486, width: 100, height: 14, toJSON: () => ({}) } as DOMRect)
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300)
    Object.defineProperty(window, 'innerHeight', { value: 768, configurable: true })
    try {
      await render(createElement(Timeline, { items: [item({ costs: c, base: c, own: false, edit: true })], markers: [], selected: null, onSelect: vi.fn(), onCosts: vi.fn(), from: 6 * 60, to: 22 * 60 }))
      await act(async () => click(q('block-a-cost')!))
      expect(q('cost-pop')!.style.top).toBe(`${486 - 4 - 300}px`)
    } finally {
      rect.mockRestore()
      height.mockRestore()
    }
  })

  it('ostrzeżenie o starszym komputerze (T2440) podnosi okienko: po jego pojawieniu się staje na nowo według wysokości (nad napisem, gdy pod nim już się nie mieści)', async () => {
    const c = { head: 3, emotions: 1, senses: 1, body: 0 }
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ ...anchor, x: 100, y: 486, width: 100, height: 14, toJSON: () => ({}) } as DOMRect)
    // 200 px without the warning (fits below the label), 330 with it (does not).
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => (document.querySelector('[data-testid="cost-pop-old"]') ? 330 : 200))
    Object.defineProperty(window, 'innerHeight', { value: 768, configurable: true })
    useData.setState({ view: { computers: [{ name: 'Laptop', appVersion: '1.36.0' }] } as unknown as DataView })
    try {
      await render(createElement(Timeline, { items: [item({ costs: c, base: c, own: false, edit: true })], markers: [], selected: null, onSelect: vi.fn(), onCosts: vi.fn(), from: 6 * 60, to: 22 * 60 }))
      await act(async () => click(q('block-a-cost')!))
      expect(q('cost-pop-old')).toBeNull()
      expect(q('cost-pop')!.style.top).toBe('504px')
      const input = q('cost-pop-head-value') as HTMLInputElement
      await act(async () => {
        input.focus()
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '40')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.blur()
      })
      expect(q('cost-pop-old')).not.toBeNull()
      expect(q('cost-pop')!.style.top).toBe(`${486 - 4 - 330}px`)
    } finally {
      rect.mockRestore()
      height.mockRestore()
      useData.setState({ view: null })
    }
  })

  it('ostrzeżenie pojawia się, gdy do widoku dojdzie starszy komputer przy otwartym okienku z kosztem 40: okienko przeskakuje nad napis (także bez zmiany kosztu)', async () => {
    const c = { head: 40, emotions: 1, senses: 1, body: 0 }
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ ...anchor, x: 100, y: 486, width: 100, height: 14, toJSON: () => ({}) } as DOMRect)
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => (document.querySelector('[data-testid="cost-pop-old"]') ? 330 : 200))
    Object.defineProperty(window, 'innerHeight', { value: 768, configurable: true })
    useData.setState({ view: { computers: [] } as unknown as DataView })
    try {
      await render(createElement(Timeline, { items: [item({ costs: c, base: c, own: true, edit: true })], markers: [], selected: null, onSelect: vi.fn(), onCosts: vi.fn(), from: 6 * 60, to: 22 * 60 }))
      await act(async () => click(q('block-a-cost')!))
      expect(q('cost-pop-old')).toBeNull()
      expect(q('cost-pop')!.style.top).toBe('504px')
      await act(async () => useData.setState({ view: { computers: [{ name: 'Laptop', appVersion: '1.36.0' }] } as unknown as DataView }))
      expect(q('cost-pop-old')).not.toBeNull()
      expect(q('cost-pop')!.style.top).toBe(`${486 - 4 - 330}px`)
      // The computer gone (updated): the window comes down again.
      await act(async () => useData.setState({ view: { computers: [{ name: 'Laptop', appVersion: '1.37.0' }] } as unknown as DataView }))
      expect(q('cost-pop-old')).toBeNull()
      expect(q('cost-pop')!.style.top).toBe('504px')
    } finally {
      rect.mockRestore()
      height.mockRestore()
      useData.setState({ view: null })
    }
  })
})

describe('telefon: podpowiedź pustego dnia (D1001, r1)', () => {
  it('pusty plan, panel „Dzień” zwinięty: podpowiedź „Dotknij kolumny godzin…” widoczna poza panelem', async () => {
    const s = new Scenario({ date: DATE, plan: [] })
    const t = s.at('07:30')
    const model = { date: DATE, state: s.stateAt(t), ctx: s.contextAt(t), energy: { warnings: [] }, dayFile: null, data: { dayFile: null } } as unknown as DayModel
    await render(createElement(SidePanel, { model, names, routines: false, past: false, onSelect: () => undefined, onMove: () => undefined, compact: true }))
    expect(q('day-fold-body')).toBeNull()
    expect(q('empty-day-hint')!.textContent).toBe('Dotknij kolumny godzin albo „+ Blok”, żeby dodać pierwszy blok.')
  })
})
