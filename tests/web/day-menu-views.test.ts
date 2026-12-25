// @vitest-environment jsdom
/**
 * D1118: the one menu of a day – the same entries under the right button on a day in the calendar, on a heading of „Tydzień”, „3 dni” and „Agenda” and in the „⋯”
 * of „Dziś” (on the phone a finger held on the heading) – and what they do: the type of a day to come at once, today's through the window with its proposals,
 * the wake, „Skopiuj na jutro” in one click with „Cofnij” (asking first when tomorrow has a plan of its own), the copy to other days, the saves.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, DayData, EditEntry, EditOutcome, RawRecord, RdApi } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { marketDay } from '@shared/calendar/holidays'
import { createDay } from '@shared/engine/createDay'
import { daysViewOf, weekDates, weekViewOf, type HorizonDay } from '@shared/engine/week'
import type { AnyEvent } from '@shared/model/events'
import { dayFileFrom, type PlanBlock, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { placeLogical, weekStart } from '@shared/time/day'
import { CompactContext } from '@renderer/components/compact'
import type { MenuEntry, MenuItem } from '@renderer/components/ContextMenu'
import { CalendarPage } from '@renderer/features/calendar/CalendarPage'
import { dayMenu, ONE_DAY_WHY, TODAY_TYPE_NOTE, TOMORROW_WHY, TYPE_PAST_WHY, type DayMenuActions } from '@renderer/features/calendar/dayMenu'
import { arrangedWords, useDayMenu } from '@renderer/features/calendar/useDayMenu'
import { WeekPage } from '@renderer/features/week/WeekPage'
import { installEscape } from '@renderer/lib/escape'
import { HOLD_MS } from '@renderer/lib/usePressGesture'
import { resetUndoStack } from '@renderer/lib/undoStack'
import { useData } from '@renderer/store/data'
import { clearDayReads, countDay } from '@renderer/store/day'
import { useDaysView, useMonthView, useWeekView } from '@renderer/store/horizon'
import { NO_MEMORY, setMemory, useUi } from '@renderer/store/ui'
import { undoLast, undoSettled } from '@renderer/store/undo'
import { block, lm } from '../unit/engine/dsl'

vi.mock('@renderer/store/horizon', () => ({ useWeekView: vi.fn(), useDaysView: vi.fn(), useGoalsView: vi.fn(() => ({ view: null, failed: false })), useMonthView: vi.fn() }))

const TODAY = '2026-11-18'
const TOMORROW = '2026-11-19'
const D20 = '2026-11-20'
const TEMPLATES: Template[] = [{ id: 't-zwykly', name: 'Dzień pracy', dayType: 'zwykly', weekdays: [], versions: [], archived: false }]
/** What every view shows for one day to come, in this order. */
const LABELS = ['Typ dnia', 'Pobudka', 'Pobudka z typu', 'Zastosuj szablon', 'Skopiuj na jutro (cz 19.11)', 'Skopiuj ten dzień do…', 'Zapisz jako szablon…', 'Zapisz jako rutynę…']

const flex = (id: string, at: string, min: number): PlanBlock => block({ id, cat: 'inne', at, min, origin: 'user' })
const fileOf = (date: string, plan: PlanBlock[], more: RawRecord = {}): RawRecord => ({ schema: 1, date, ...more, blocks: plan.map((b) => blockJson(b)) })
const startsOf = (raw: RawRecord | null | undefined, date: string) => Object.fromEntries(dayFileFrom(raw ?? {}, date).blocks.map((b) => [b.name || b.id, b.startMin]))

const named = (entries: readonly MenuEntry[]) => entries.filter((e): e is Exclude<MenuEntry, { kind: 'separator' }> => e.kind !== 'separator')
const acts = (): DayMenuActions => ({ setType: vi.fn(), setWake: vi.fn(), applyTemplate: vi.fn(), copyTomorrow: vi.fn(), copyTo: vi.fn(), saveAs: vi.fn(), addTypeBlocks: vi.fn() })
const reasons = (entries: readonly MenuEntry[]) => Object.fromEntries(named(entries).map((e) => [e.label.replace(/ \(.*\)/, ''), e.disabled ?? null]))

describe('dayMenu (czyste)', () => {
  it('jeden dzień od pojutrza: osiem pozycji, wszystkie czynne; kopia i zapisy oddają ten dzień', () => {
    const act = acts()
    const entries = dayMenu([D20], new Map(), TODAY, false, act, TEMPLATES)
    expect(named(entries).map((e) => e.label)).toEqual(LABELS)
    expect(Object.values(reasons(entries))).toEqual(Array(8).fill(null))
    for (const label of LABELS.slice(4)) (named(entries).find((e) => e.label === label) as MenuItem).onPick!()
    expect([act.copyTomorrow, act.copyTo].map((f) => vi.mocked(f).mock.calls)).toEqual([[[D20]], [[D20]]])
    expect(vi.mocked(act.saveAs).mock.calls).toEqual([['template', D20], ['routine', D20]])
  })

  it('dziś: typ czynny (przez okno z propozycjami), po zmianie typu w trakcie – „Dodaj bloki typu…”; jutro – kopia na jutro wyłączona; miniony – typ i pobudka', () => {
    const today = dayMenu([TODAY], new Map(), TODAY, false, acts(), TEMPLATES, { testId: (k) => k, todayMade: true, addType: 'wolne' })
    expect(reasons(today)).toMatchObject({ 'Typ dnia': null, Pobudka: null, 'Skopiuj na jutro': null })
    expect(named(today)[0]).toMatchObject({ note: TODAY_TYPE_NOTE })
    expect(named(today).map((e) => e.label)).toContain('Dodaj bloki typu wolne…')
    expect(reasons(dayMenu([TOMORROW], new Map(), TODAY, false, acts()))).toMatchObject({ 'Typ dnia': null, 'Skopiuj na jutro': TOMORROW_WHY, 'Skopiuj ten dzień do…': null })
    const past = reasons(dayMenu(['2026-11-10'], new Map(), TODAY, false, acts(), TEMPLATES))
    expect([past['Typ dnia'], past['Pobudka'], past['Skopiuj na jutro'], past['Zastosuj szablon'], past['Zapisz jako szablon…']]).toEqual([TYPE_PAST_WHY, expect.any(String), null, null, null])
  })

  it('kilka dni: kopia i zapisy wyłączone z powodem, typ, pobudka i szablon jak dotąd', () => {
    const r = reasons(dayMenu([TOMORROW, D20], new Map(), TODAY, false, acts(), TEMPLATES))
    expect(r).toMatchObject({ 'Typ dnia': null, Pobudka: null, 'Zastosuj szablon': null, 'Skopiuj na jutro': ONE_DAY_WHY, 'Skopiuj ten dzień do…': ONE_DAY_WHY, 'Zapisz jako szablon…': ONE_DAY_WHY, 'Zapisz jako rutynę…': ONE_DAY_WHY })
  })

  it('co jutro już ma: bloki, własny typ (gdy kopia niesie inny), własna pobudka; sam szablon – nic', () => {
    const file = (o: RawRecord) => dayFileFrom({ schema: 1, date: TOMORROW, ...o }, TOMORROW)
    const copy = { dayType: 'zwykly', wakeMin: null }
    expect(arrangedWords(null, copy)).toBeNull()
    expect(arrangedWords(file({}), copy)).toBeNull()
    expect(arrangedWords(file({ dayType: 'wolne', wakeMin: 510, blocks: [blockJson(flex('x', '10:00', 30)), blockJson(flex('y', '11:00', 30))] }), copy)).toBe('2 bloki, typ Wolne, pobudka 08:30')
    // The copy brings no type – the day's own stays; the same wake – nothing goes away.
    expect(arrangedWords(file({ dayType: 'wolne', wakeMin: 510 }), { dayType: null, wakeMin: 510 })).toBeNull()
  })
})

let root: Root | null = null
let host: HTMLElement | null = null
let offEsc: () => void
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
const pick = async (id: string) => {
  await act(async () => q(id)!.click())
  await settle()
}
/** A window over a day opens once the day is read and counted. */
const opened = async (id: string) => {
  for (let i = 0; i < 20 && !q(id); i++) await settle()
  return q(id)!
}
const rightClick = async (el: Element) => {
  await act(async () => void el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 200, clientY: 200 })))
  await settle()
}

const day = (date: string): HorizonDay => ({ date, when: date < TODAY ? 'past' : date === TODAY ? 'today' : 'future', read: 'full', dayType: 'zwykly', templateId: null, frozen: false, blocks: [], wakeMin: null, bedtimeMin: null, boundary: null, extensionMin: 0, regen: null, studyMin: 0, sessions: { clean: 0, extended: 0, outsidePlan: 0 }, energy: null, budget: null })

/** The folder as the window sees it; `events` – the logs of the days, `unread` – days whose file cannot be read now. */
function stub(files: Record<string, RawRecord | null> = {}, events: Record<string, AnyEvent[]> = {}, unread: readonly string[] = []) {
  const s = { files: { ...files }, sent: [] as EditEntry[][] }
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.filter((d) => !unread.includes(d)).map((d) => [d, s.files[d] ?? null])),
    dayData: async (date) => ({ date, dayFile: s.files[date] ?? null, nextFile: null, prevFile: null, events: events[date] ?? [], complete: true, unknown: unread.includes(date), away: false }) as DayData,
    edit: async (entries) => {
      s.sent.push(entries)
      return entries.map((e): EditOutcome => {
        const date = /(\d{4}-\d{2}-\d{2})\.json$/.exec(e.rel)![1]!
        s.files[date] = e.remove ? null : e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (s.files[date] ?? {}))
        return { status: 'applied' }
      })
    },
    planPushed: async () => undefined,
    dataView: async () => useData.getState().view as DataView
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
  return s
}

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollIntoView = () => undefined
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(placeLogical(TODAY, 11 * 60))
  localStorage.clear()
  vi.mocked(useMonthView).mockReturnValue({ view: null, failed: false })
  vi.mocked(useWeekView).mockImplementation((date) => ({ view: weekViewOf(weekStart(date), TODAY, weekDates(weekStart(date)).map(day)), failed: false }))
  vi.mocked(useDaysView).mockImplementation((dates) => ({ view: daysViewOf(dates, TODAY, dates.map(day)), failed: false }))
  useData.setState({ rd: rdFrom({ schema: 1 }), templates: TEMPLATES, view: { today: TODAY, status: 'open', allDay: [], computers: [], folder: 'f' } as unknown as DataView, allDay: [] })
  useUi.setState({ page: 'week', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY })
  offEsc = installEscape()
  stub()
})
afterEach(() => {
  vi.useRealTimers()
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  offEsc()
  document.body.innerHTML = ''
  delete (window as { rd?: unknown }).rd
  clearDayReads()
  resetUndoStack()
  useData.setState({ view: null, allDay: [], templates: [], rd: rdFrom(undefined) })
})
async function mount(node: ReturnType<typeof createElement>): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
  await settle()
}

describe('ta sama lista w każdym widoku', () => {
  it('„Tydzień”, „3 dni”, „Agenda” i Kalendarz: prawy przycisk na dniu – te same pozycje i ten sam tytuł', async () => {
    for (const mode of ['week', '3days', 'agenda'] as const) {
      setMemory({ weekMode: mode } as Partial<ReturnType<typeof useUi.getState>['memory']>)
      await mount(createElement(WeekPage))
      if (!q(mode === 'agenda' ? `agenda-heading-${D20}` : `week-day-${TOMORROW}`)) await pick(`week-mode-${mode}`)
      const date = mode === '3days' ? TOMORROW : D20
      await rightClick(q(mode === 'agenda' ? `agenda-heading-${date}` : `week-day-${date}`)!)
      expect(q('week-day-menu')!.getAttribute('aria-label')).toBe(`Dzień ${date === D20 ? '20.11.2026' : '19.11.2026'}`)
      const keys = [...document.querySelectorAll('[data-testid^="week-day-menu-"]')].map((e) => e.getAttribute('data-testid')!.slice('week-day-menu-'.length)).filter((k) => !k.endsWith('-note'))
      expect(keys).toEqual(['type', 'wake', 'wake-default', 'apply', 'copy-tomorrow', 'copy', 'save-template', 'save-routine'])
      act(() => root!.unmount())
      host!.remove()
    }
    await mount(createElement(CalendarPage))
    await rightClick(q(`day-${D20}`)!)
    expect(q('calendar-menu')!.getAttribute('aria-label')).toBe('Dzień 20.11.2026')
    const keys = [...document.querySelectorAll('[data-testid^="calendar-menu-"]')].map((e) => e.getAttribute('data-testid')!.slice('calendar-menu-'.length)).filter((k) => !k.endsWith('-note'))
    expect(keys).toEqual(['type', 'wake', 'wake-default', 'apply', 'copy-tomorrow', 'copy', 'save-template', 'save-routine'])
  })

  it('telefon: przytrzymany nagłówek dnia otwiera to menu, dotknięcie – dzień', async () => {
    vi.useRealTimers()
    vi.useFakeTimers()
    vi.setSystemTime(placeLogical(TODAY, 11 * 60))
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    setMemory({ weekMode: 'agenda' } as Partial<ReturnType<typeof useUi.getState>['memory']>)
    await act(async () => root!.render(createElement(CompactContext, { value: true }, createElement(WeekPage))))
    if (!q(`agenda-heading-${D20}`)) await act(async () => q('week-mode-agenda')!.click())
    const finger = (el: EventTarget, type: string) => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 40, clientY: 40, button: 0 })
      Object.defineProperties(e, { pointerId: { value: 7 }, pointerType: { value: 'touch' }, isPrimary: { value: true } })
      act(() => void el.dispatchEvent(e))
    }
    const heading = q(`agenda-heading-${D20}`)!
    finger(heading, 'pointerdown')
    act(() => void vi.advanceTimersByTime(HOLD_MS + 10))
    expect(q('week-day-menu')).toBeNull()
    finger(heading, 'pointerup')
    await act(async () => void (await vi.advanceTimersByTimeAsync(10)))
    expect(q('week-day-menu')).not.toBeNull()
    expect(q('week-day-menu-copy-tomorrow')).not.toBeNull()
  })
})

/** The hook alone – what the entries do (the views only open it). */
let use: ReturnType<typeof useDayMenu>
function Probe() {
  use = useDayMenu('week', { testId: 'm' })
  return use.node
}
async function openMenu(date: string): Promise<void> {
  await mount(createElement(Probe))
  await act(async () => use.open([date], { x: 10, y: 10 }))
  await settle()
}
const undo = async () => {
  act(() => void undoLast())
  await act(() => undoSettled())
}
const toasts = () => useUi.getState().toasts.map((t) => t.text)

describe('typ i pobudka', () => {
  it('dzień od jutra: typ od razu, z „Cofnij”; ✓ przy typie, który dzień ma', async () => {
    const s = stub({ [D20]: fileOf(D20, [flex('x', '10:00', 30)]) })
    await openMenu(D20)
    await pick('m-type')
    expect(q('m-type-zwykly')!.getAttribute('aria-checked')).toBe('true')
    await pick('m-type-wolne')
    expect(s.files[D20]).toMatchObject({ dayType: 'wolne' })
    expect(useUi.getState().toasts.at(-1)).toMatchObject({ text: 'Typ dnia 20.11.2026: Wolne', action: { label: 'Cofnij' } })
    await undo()
    expect(dayFileFrom(s.files[D20]!, D20).dayType).toBeNull()
  })

  it('dziś już rozpisane: typ otwiera okno z propozycjami, nic nie zapisane; ten sam typ – nic', async () => {
    const plan = [flex('a', '13:00', 60)]
    const { rd, templates, lectures, seriesPlans } = useData.getState()
    const snapshot = createDay({ date: TODAY, changes: rd.settings, templates, lectures, series: seriesPlans, dayFile: dayFileFrom(fileOf(TODAY, plan), TODAY), holidays: marketDay, at: null })
    const at = placeLogical(TODAY, 7 * 60)
    const s = stub({ [TODAY]: fileOf(TODAY, plan) }, { [TODAY]: [{ id: 'e1', c: 'pca', n: 0, t: at, l: at, v: 1, day: TODAY, dom: 'timer', k: 'day.create', snapshot } as unknown as AnyEvent] })
    await openMenu(TODAY)
    expect(q('m-type-note')!.textContent).toBe(TODAY_TYPE_NOTE)
    await pick('m-type')
    await pick('m-type-zwykly')
    expect([q('type-change'), s.sent.length]).toEqual([null, 0])
    await act(async () => use.open([TODAY], { x: 10, y: 10 }))
    await settle()
    await pick('m-type')
    await pick('m-type-wolne')
    expect((await opened('type-change')).textContent).toContain('Zwykły → Wolne')
    expect(s.sent).toHaveLength(0)
  })

  it('pobudka wpisana w menu: bloki dnia idą z nią (D334), „Cofnij” przywraca; miniony dzień – pole wyłączone', async () => {
    const s = stub()
    await openMenu(D20)
    const input = document.querySelector<HTMLInputElement>('input[data-testid="m-wake"], [data-testid="m-wake"] input')!
    await act(async () => {
      input.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '8:30')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    })
    await settle()
    expect(s.files[D20]).toMatchObject({ wakeMin: 510 })
    await undo()
    expect(dayFileFrom(s.files[D20] ?? {}, D20).wakeMin).toBeNull()
  })
})

describe('„Skopiuj na jutro”', () => {
  const source = fileOf(D20, [flex('a', '10:00', 30), flex('b', '12:00', 60)])

  it('jutro bez własnego planu: jedno kliknięcie, dymek z „Cofnij”, które przywraca jutro', async () => {
    const s = stub({ [D20]: source })
    await openMenu(D20)
    await pick('m-copy-tomorrow')
    expect(q('copy-tomorrow-ask')).toBeNull()
    expect(Object.values(startsOf(s.files[TOMORROW], TOMORROW))).toEqual([lm('10:00'), lm('12:00')])
    expect(useUi.getState().toasts.at(-1)).toMatchObject({ text: 'Plan skopiowany do: 19.11.2026', action: { label: 'Cofnij' } })
    await undo()
    expect(startsOf(s.files[TOMORROW], TOMORROW)).toEqual({})
  })

  it('jutro już ułożone: najpierw pytanie, co kopia zastąpi; „Anuluj” – nic; „Zastąp plan jutra” – kopia, „Cofnij” przywraca plik jutra', async () => {
    const was = fileOf(TOMORROW, [flex('x', '09:00', 45)], { wakeMin: 510 })
    const s = stub({ [D20]: source, [TOMORROW]: was })
    await openMenu(D20)
    await pick('m-copy-tomorrow')
    expect(q('copy-tomorrow-ask')!.textContent).toContain('Jutro (cz 19.11) ma już swój plan: 1 blok, pobudka 08:30.')
    expect(s.sent).toHaveLength(0)
    await pick('copy-tomorrow-cancel')
    expect([q('copy-tomorrow-ask'), s.sent.length]).toEqual([null, 0])
    await act(async () => use.open([D20], { x: 10, y: 10 }))
    await settle()
    await pick('m-copy-tomorrow')
    await pick('copy-tomorrow-over')
    expect(q('copy-tomorrow-ask')).toBeNull()
    expect(Object.values(startsOf(s.files[TOMORROW], TOMORROW))).toEqual([lm('10:00'), lm('12:00')])
    await undo()
    expect(dayFileFrom(s.files[TOMORROW]!, TOMORROW)).toEqual(dayFileFrom(was, TOMORROW))
  })

  it('planu jutra nie da się teraz odczytać – nic nie zapisane, powiedziane', async () => {
    const s = stub({ [D20]: source }, {}, [TOMORROW])
    await openMenu(D20)
    await pick('m-copy-tomorrow')
    expect(s.sent).toHaveLength(0)
    expect(toasts().at(-1)).toMatch(/^Nie skopiowano: planu jutra nie da się teraz odczytać/)
  })
})

describe('okna menu', () => {
  it('„Skopiuj ten dzień do…” i „Zapisz jako szablon…” otwierają okna tego dnia', async () => {
    stub({ [D20]: fileOf(D20, [flex('a', '10:00', 30)]) })
    await openMenu(D20)
    await pick('m-copy')
    expect((await opened('copy-dialog')).textContent).toContain('Skopiuj 20.11.2026 do…')
    act(() => root!.unmount())
    host!.remove()
    await openMenu(D20)
    await pick('m-save-template')
    expect(document.querySelector('[role="dialog"]')!.textContent).toMatch(/szablon/i)
  })

  it('„⋯” w „Dziś” ma tę samą listę (entriesOf) – z dnia policzonego przez widok', async () => {
    stub()
    await mount(createElement(Probe))
    const { rd, templates, lectures, seriesPlans, routines } = useData.getState()
    const model = countDay(D20, { date: D20, dayFile: null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false } as unknown as DayData, { changes: rd.settings, templates, lectures, series: seriesPlans, routines }, Date.now(), false)
    expect(named(use.entriesOf(model)).map((e) => e.label)).toEqual(LABELS)
  })
})
