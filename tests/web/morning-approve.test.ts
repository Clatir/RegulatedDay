// @vitest-environment jsdom
/**
 * D1076: the morning plan's „Zatwierdź” (the header's and the card's) says beforehand what stays as it is – „Zatwierdź zostawi: Sesja NY – jak w planie ·
 * Terminy – pominięte” – and with one click writes the answer „bez zmian” of every card not answered (one save of the day's files), then approves the
 * boundary; one „Cofnij” of its toast takes back all that click wrote. A day without a boundary to approve: the cards' answers alone. A bare
 * approval – as before (no toast, „Cofnij zatwierdzenie” of the card).
 */
import { act, createElement, Fragment } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, EditOutcome, RawRecord, RdApi, TimerIn } from '@shared/api'
import { paths } from '@shared/data/paths'
import { morningKeep, type MorningKeepInput } from '@shared/engine/morningKeep'
import { dayRaw, setSessionAnswer } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { deadlineSkippedRaw } from '@shared/engine/caseDates'
import { seriesAnswerRaw } from '@shared/engine/series'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { rdFrom } from '@shared/model/rd'
import { CompactContext } from '@renderer/components/compact'
import { sessionQuestions } from '@shared/engine/morning'
import { Boundary, MorningHeader, MorningPlan } from '@renderer/features/today/MorningPlan'
import { approvedText } from '@renderer/features/today/morningApprove'
import { useBusy } from '@renderer/lib/busy'
import { installEscape } from '@renderer/lib/escape'
import { logEvents, useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { NO_MEMORY, useUi } from '@renderer/store/ui'
import { block as dslBlock, Scenario } from '../unit/engine/dsl'

vi.mock('@shared/engine/morning', async (orig) => ({ ...(await orig<typeof import('@shared/engine/morning')>()), sessionQuestions: vi.fn(() => []) }))
vi.mock('@renderer/store/data', async (orig) => ({ ...(await orig<typeof import('@renderer/store/data')>()), logEvents: vi.fn(async () => true) }))

const DATE = '2026-10-21'
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
const NONE: MorningKeepInput = { date: DATE, worseDay: false, behind: [], sessions: [], holidays: [], series: [], lighter: false, deadlines: [], energyOrder: false }
const KEEP = morningKeep({ ...NONE, sessions: [{ id: 'ny', name: 'NY' }], deadlines: ['t1'] })

let root: Root | null = null
let host: HTMLElement | null = null
let order: string[] = []
let sent: EditEntry[][] = []
let clicks: TimerIn[] = []
let files: Record<string, RawRecord | null> = {}
let outcome: EditOutcome['status'] = 'applied'
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
  Element.prototype.scrollIntoView ??= () => undefined
})
beforeEach(() => {
  order = []
  sent = []
  clicks = []
  files = {}
  outcome = 'applied'
  vi.mocked(sessionQuestions).mockReturnValue([])
  vi.mocked(logEvents)
    .mockClear()
    .mockImplementation(async (e) => (order.push(`log:${e.map((x) => x.k).join(',')}`), true))
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, files[d] ?? null])),
    dayData: async (date: string) => ({ date, dayFile: null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }),
    caseDays: async () => ({ files: {}, gone: {}, begun: {} }),
    edit: async (entries) => (order.push('edit'), sent.push(entries), entries.map(() => ({ status: outcome }) as EditOutcome)),
    timer: async (c) => (order.push(`timer:${c.a}`), clicks.push(c), { ok: true, why: null, confirm: null })
  }
  // The plan's step asks the window of more (the calibration, …): nothing to say.
  ;(window as unknown as { rd: unknown }).rd = new Proxy(rd as Record<string, unknown>, { get: (t, k: string) => t[k] ?? (async () => null) })
  useData.setState({ view: { today: DATE, allDay: [], computers: [] } as unknown as DataView, allDay: [] })
  // „Cele na październik” closed: the card's step is the plan.
  useUi.setState({ page: 'today', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY, focus: null, checkinUnfolded: null, goalsClosed: '2026-10' })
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
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
/** A file as the folder leaves it after one sent entry (its fields' edits laid over it). */
const applyEdit = (raw: RawRecord, e: EditEntry): RawRecord => e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, raw)

/** A day with work: the boundary proposed, not approved. */
function proposed(): DayModel {
  const s = new Scenario({ date: DATE, plan: [dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 })] })
  return { date: DATE, state: s.state('07:00'), ctx: s.contextAt(s.at('07:00')), snapshot: { dayType: 'zwykly' }, dayFile: null, data: { dayFile: null }, energy: { checkinAt: 1, warnings: [] } } as unknown as DayModel
}
/** A day without work: no boundary to approve. */
function noWork(): DayModel {
  const s = new Scenario({ date: DATE, plan: [] })
  return { date: DATE, state: s.state('07:00'), ctx: s.contextAt(s.at('07:00')), snapshot: { dayType: 'zwykly' }, dayFile: null, data: { dayFile: null }, energy: { checkinAt: 1, warnings: [] } } as unknown as DayModel
}
function both(model: DayModel, keep: typeof KEEP | null) {
  const Both = () => {
    const busy = useBusy()
    return createElement(Fragment, null, createElement(MorningHeader, { model, open: true, plan: true, onToggle: () => undefined, busy, keep }), createElement(Boundary, { model, lm: () => '17:00', approved: model.state.boundary.approved, proposal: model.state.boundary.proposal, busy, keep }))
  }
  return render(createElement(Both))
}

describe('„Zatwierdź” mówi z góry, co zostaje bez zmian (D1076)', () => {
  it('dół karty: „Zatwierdź zostawi: …”; nagłówek – te same słowa w podpowiedzi przycisku', async () => {
    const model = proposed()
    expect(model.state.boundary.proposal).not.toBeNull()
    await both(model, KEEP)
    expect(q('morning-keep')!.textContent).toBe('Zatwierdź zostawi: Sesja NY – jak w planie · Terminy – pominięte')
    expect(q('morning-approve')!.getAttribute('title')).toBe('Zatwierdź zostawi: Sesja NY – jak w planie · Terminy – pominięte')
  })

  it('jeden klik: najpierw odpowiedzi kart jedną edycją pliku dnia, potem zatwierdzenie; dymek „Plan zatwierdzony · 2 karty bez zmian · Cofnij”', async () => {
    await both(proposed(), KEEP)
    await click(q('boundary-approve')!)
    await settle()
    expect(order).toEqual(['edit', 'log:boundary.approve'])
    expect(sent).toHaveLength(1)
    expect(sent[0]!.map((e) => e.rel)).toEqual([paths.day(DATE)])
    expect(logEvents).toHaveBeenCalledWith([expect.objectContaining({ k: 'boundary.approve', day: DATE, auto: false, plan: ['a'] })])
    const toasts = useUi.getState().toasts
    expect(toasts.map((t) => [t.text, t.action?.label])).toEqual([[approvedText(2, true), 'Cofnij']])
    expect(approvedText(2, true)).toBe('Plan zatwierdzony · 2 karty bez zmian')
  })

  it('„Cofnij” dymka cofa wszystko, co klik zapisał: zatwierdzenie (undoApproval) i odpowiedzi kart', async () => {
    await both(proposed(), KEEP)
    await click(q('morning-approve')!)
    await settle()
    // The day's file now as the click left it (the folder answers it).
    files[DATE] = KEEP.files[0]!.edit(null).raw
    await act(async () => void (await useUi.getState().toasts[0]!.action!.run()))
    await settle()
    expect(order).toEqual(['edit', 'log:boundary.approve', 'timer:undoApproval', 'edit'])
    expect(clicks).toEqual([{ a: 'undoApproval', day: DATE }])
    expect(sent[1]!.map((e) => e.rel)).toEqual([paths.day(DATE)])
  })

  it('karta odpowiedziana po zbudowaniu opisu (widok stary): „Nie” sesji i „Odwołaj” serii zostają – zapis i dymek tylko dla reszty, „Cofnij” ich nie rusza', async () => {
    const keep = morningKeep({ ...NONE, sessions: [{ id: 'ny', name: 'NY' }], series: [{ blockId: 's1', name: 'Angielski' }], deadlines: ['t1'] })
    await both(proposed(), keep)
    expect(q('morning-keep')!.textContent).toBe('Zatwierdź zostawi: Sesja NY – jak w planie · Angielski – jak w planie · Terminy – pominięte')
    // Meanwhile the session's „Nie” and the series' „Odwołaj” are written (the view still the old one).
    files[DATE] = seriesAnswerRaw(setSessionAnswer(dayRaw(null, DATE), 'ny', 'no'), DATE, 's1', false)
    const answered = files[DATE]!
    await click(q('boundary-approve')!)
    await settle()
    expect(order).toEqual(['edit', 'log:boundary.approve'])
    const after = applyEdit(answered, sent[0]![0]!)
    expect(after.sessions).toEqual({ ny: 'no' })
    expect((after.asked as Record<string, string>)['series:s1']).toBe('no')
    expect(after.cancelled).toEqual(answered.cancelled)
    expect((after.asked as Record<string, string>)['deadline:t1']).toBe('skip')
    expect(useUi.getState().toasts.map((t) => [t.text, t.action?.label])).toEqual([['Plan zatwierdzony · 1 karta bez zmian', 'Cofnij']])
    // „Cofnij”: only the sprawa's skip goes – the session's and the series' answers stay as you gave them.
    files[DATE] = after
    await act(async () => void (await useUi.getState().toasts[0]!.action!.run()))
    await settle()
    expect(applyEdit(after, sent[1]![0]!)).toEqual(answered)
  })

  it('wszystkie karty odpowiedziane w międzyczasie: samo zatwierdzenie – bez edycji pliku i bez dymka', async () => {
    files[DATE] = deadlineSkippedRaw(setSessionAnswer(dayRaw(null, DATE), 'ny', 'no'), DATE, 't1')
    await both(proposed(), KEEP)
    await click(q('boundary-approve')!)
    await settle()
    expect(order).toEqual(['log:boundary.approve'])
    expect(useUi.getState().toasts).toEqual([])
  })

  it('odpowiedzi kart niezapisane (odmowa) – bez zatwierdzenia i bez dymka „Cofnij”', async () => {
    outcome = 'broken'
    await both(proposed(), KEEP)
    await click(q('boundary-approve')!)
    await settle()
    expect(order).toEqual(['edit'])
    expect(logEvents).not.toHaveBeenCalled()
    expect(useUi.getState().toasts.some((t) => t.action?.label === 'Cofnij')).toBe(false)
  })

  it('samo zatwierdzenie (żadnej karty): jak dotąd – bez edycji pliku, bez dymka', async () => {
    await both(proposed(), morningKeep(NONE))
    expect(q('morning-keep')).toBeNull()
    expect(q('morning-approve')!.getAttribute('title')).toBeNull()
    await click(q('morning-approve')!)
    await settle()
    expect(order).toEqual(['log:boundary.approve'])
    expect(useUi.getState().toasts).toEqual([])
  })

  it('dzień bez propozycji granicy, z kartami: „Zatwierdź” odpowiada na karty bez zatwierdzania („2 karty bez zmian · Cofnij”)', async () => {
    const model = noWork()
    expect(model.state.boundary.proposal).toBeNull()
    await both(model, KEEP)
    expect(q('morning-approve')).not.toBeNull()
    expect(q('boundary')!.textContent).toContain('Dzień bez pracy')
    expect(q('morning-keep')!.textContent).toBe('Zatwierdź zostawi: Sesja NY – jak w planie · Terminy – pominięte')
    await click(q('boundary-approve')!)
    await settle()
    expect(order).toEqual(['edit'])
    expect(useUi.getState().toasts.map((t) => [t.text, t.action?.label])).toEqual([['2 karty bez zmian', 'Cofnij']])
    // Nothing to answer either – no button.
    act(() => root!.unmount())
    await both(model, morningKeep(NONE))
    expect(q('morning-approve')).toBeNull()
    expect(q('boundary-approve')).toBeNull()
  })

  it('plan zatwierdzony: bez „Zatwierdź”, choćby karty czekały', async () => {
    const s = new Scenario({ date: DATE, plan: [dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 })] }).approve('09:30', '07:00')
    const model = { ...proposed(), state: s.state('07:30'), ctx: s.contextAt(s.at('07:30')) } as DayModel
    await both(model, KEEP)
    expect(q('morning-approve')).toBeNull()
    expect(q('boundary-approve')).toBeNull()
  })
})

describe('karta planu porannego liczy, co „Zatwierdź” zostawi (D1076)', () => {
  const card = (compact: boolean, m: DayModel) => createElement(CompactContext.Provider, { value: compact }, createElement(MorningPlan, { model: m, names }))

  it('sesja pytana: opis przy „Zatwierdź” na dole karty (komputer); zwinięta karta – pod nagłówkiem', async () => {
    vi.mocked(sessionQuestions).mockReturnValue([{ id: 'ny', name: 'NY' }] as never)
    await render(card(false, proposed()))
    await settle()
    expect(q('boundary')!.querySelector('[data-testid="morning-keep"]')!.textContent).toBe('Zatwierdź zostawi: Sesja NY – jak w planie')
    await click(q('morning-toggle')!)
    await settle()
    expect(q('morning-steps')).toBeNull()
    expect(q('morning-keep')!.textContent).toBe('Zatwierdź zostawi: Sesja NY – jak w planie')
    // One click of the header's „Zatwierdź”: the session's „Tak” in the day's file, then the approval.
    await click(q('morning-approve')!)
    await settle()
    expect(order).toEqual(['edit', 'log:boundary.approve'])
    expect(JSON.stringify(sent[0]![0])).toContain('"ny"')
  })

  it('telefon: ta sama karta i te same słowa (zwinięta – pod nagłówkiem)', async () => {
    vi.mocked(sessionQuestions).mockReturnValue([{ id: 'ny', name: 'NY' }] as never)
    await render(card(true, proposed()))
    await settle()
    await click(q('morning-toggle')!)
    await settle()
    expect(q('morning-keep')!.textContent).toBe('Zatwierdź zostawi: Sesja NY – jak w planie')
  })

  it('nic nie czeka: bez opisu', async () => {
    await render(card(false, proposed()))
    await settle()
    expect(q('morning-keep')).toBeNull()
    expect(q('boundary-approve')).not.toBeNull()
  })
})
