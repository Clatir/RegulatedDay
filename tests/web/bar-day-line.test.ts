// @vitest-environment jsdom
/**
 * The day's one line in the bar's renderer (D1096, D1097, D1106): an answer with „▸” unfolds its own answers in the line and sends nothing; the line in place of
 * „Koniec pracy?” writes that question's sighting and keeps the row in a quiet mode; the phone's folded bar shows the line under its row while blocks „bez
 * zapisu” wait and after the close, never „Jak minął dzień?” alone.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { Bar } from '@renderer/widget/Bar'
import { phoneDayLines } from '@renderer/widget/phoneLine'
import { ALL_BUTTONS, barLines, CLOSE_BY_PLAN_PHONE_TEXT, CLOSE_BY_PLAN_TEXT, noFolderView, seenIds, STILL_WORKING_TEXT, type BarLine, type WidgetView } from '@shared/widget'

const DAY = '2026-11-21'
const ASKS = `workEnd:${DAY}:-:1020`
const RATED: BarLine['actions'] = [
  { id: 'lighter', label: 'lżej' },
  { id: 'usual', label: 'jak zwykle', chosen: 'default', aria: 'jak zwykle (domyślnie)' },
  { id: 'heavier', label: 'ciężej' }
]
const BY_PLAN = { id: 'byPlan', label: '9 według planu ▸', more: [{ id: 'plan', label: CLOSE_BY_PLAN_TEXT, accent: true as const }, { id: 'without', label: 'Zamknij bez nich' }, { id: 'open', label: 'Otwórz' }] }
const STILL = { id: 'still', label: STILL_WORKING_TEXT, more: [{ id: 'break', label: 'Przerwa' }, { id: 'working', label: 'Pracuję' }] }
const dayLine = (more: Partial<BarLine> = {}): BarLine => ({ id: `dayFelt:${DAY}`, text: 'Jak minął dzień?', actions: [...RATED, BY_PLAN, STILL], dot: true, asks: ASKS, ...more })
const planLine: BarLine = { id: `dayPlan:${DAY}`, text: '9 bloków bez zapisu', actions: [{ id: 'plan', label: CLOSE_BY_PLAN_PHONE_TEXT, accent: true }, { id: 'open', label: 'Otwórz' }], dot: false }
const view = (lines: BarLine[], over: Partial<WidgetView> = {}): WidgetView => ({ ...noFolderView(), day: DAY, lines, block: null, buttons: { ...ALL_BUTTONS, next: false, pause: false, extend: false, workEnd: false, finished: false }, requests: { people: [], running: null, interrupted: null }, ...over })

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
let widgetAction: ReturnType<typeof vi.fn<RdApi['widgetAction']>>
let seen: ReturnType<typeof vi.fn<RdApi['seen']>>
let toggle: ReturnType<typeof vi.fn<(open: boolean) => void>>
beforeEach(() => {
  widgetAction = vi.fn<RdApi['widgetAction']>(() => Promise.resolve())
  seen = vi.fn<RdApi['seen']>()
  const api: Partial<RdApi> = { widgetAction, seen, showMain: vi.fn(), barAction: vi.fn(() => Promise.resolve()), barLayout: vi.fn(), barDrag: () => undefined, onBarDragOver: () => () => undefined, panelTouch: () => undefined, quickToday: () => Promise.resolve({ today: DAY, nowMin: null }) }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  toggle = vi.fn<(open: boolean) => void>()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  delete (window as unknown as { rd?: unknown }).rd
  vi.restoreAllMocks()
})
async function render(v: WidgetView, mode: 'desktop' | 'panel' | 'phone') {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Bar, { view: v, mode: mode === 'phone' ? 'main' : mode, ...(mode === 'phone' ? { fold: { open: false, toggle } } : {}) })))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
/** A click as the bar hears it: the desktop bar by the release of the button, the others by the click. */
let stamp = 0
const press = (id: string) =>
  act(async () => {
    stamp += 1_000
    const up = new MouseEvent('pointerup', { bubbles: true, button: 0, screenX: stamp })
    Object.defineProperty(up, 'timeStamp', { value: stamp })
    q(id)!.dispatchEvent(up)
    q(id)?.click()
  })

describe('jedna linia dnia w pasku (D1097, D1106)', () => {
  it.each(['desktop', 'panel'] as const)('%s: „jeszcze pracuję ▸” i „9 według planu ▸” rozwijają swoje odpowiedzi w linii i niczego nie wysyłają – naraz jedno', async (mode) => {
    await render(view([dayLine()]), mode)
    expect(q('bar-act-dayFelt-break')).toBeNull()
    await press('bar-act-dayFelt-still')
    expect(widgetAction).not.toHaveBeenCalled()
    expect(q('bar-act-dayFelt-still')!.getAttribute('aria-pressed')).toBe('true')
    expect([q('bar-act-dayFelt-break')!.textContent, q('bar-act-dayFelt-working')!.textContent]).toEqual(['Przerwa', 'Pracuję'])
    await press('bar-act-dayFelt-byPlan')
    expect(q('bar-act-dayFelt-break')).toBeNull()
    expect(q('bar-more-of-byPlan')!.textContent).toBe(`${CLOSE_BY_PLAN_TEXT}Zamknij bez nichOtwórz`)
    await press('bar-act-dayFelt-byPlan')
    expect(q('bar-more-of-byPlan')).toBeNull()
    expect(widgetAction).not.toHaveBeenCalled()
    await press('bar-act-dayFelt-byPlan')
    await press('bar-act-dayFelt-without')
    expect(widgetAction.mock.calls.map((c) => c.slice(0, 2))).toEqual([['line', `dayFelt:${DAY}|without`]])
    expect(q('bar-more-of-byPlan')).toBeNull()
  })

  it('linia w miejscu „Koniec pracy?” zapisuje zauważenie tego pytania i w trybie cichym zostaje na widoku; sama ocena – w „⋯”', async () => {
    expect(seenIds(null, [dayLine()])).toEqual([ASKS])
    expect(seenIds(null, [{ id: `dayFelt:${DAY}` }])).toEqual([])
    expect(barLines([dayLine()], true)).toEqual({ shown: [dayLine()], extra: [] })
    const { asks: _none, ...alone } = dayLine()
    expect(barLines([alone, planLine], true)).toEqual({ shown: [], extra: [alone, planLine] })
    await render(view([dayLine()]), 'panel')
    expect(seen).toHaveBeenCalledWith([ASKS])
  })
})

describe('telefon: linia dnia pod zwiniętym paskiem (D1097)', () => {
  it('„9 bloków bez zapisu” z „Według planu i zamknij dzień” i „Otwórz” pod wierszem – jedno dotknięcie, bez rozwijania', async () => {
    await render(view([planLine]), 'phone')
    expect(q('bar-phone-open')).not.toBeNull()
    expect(q('bar-phone-day')!.textContent).toBe(`9 bloków bez zapisu${CLOSE_BY_PLAN_PHONE_TEXT}Otwórz`)
    await press('bar-act-dayPlan-plan')
    expect(widgetAction.mock.calls.map((c) => c.slice(0, 2))).toEqual([['line', `dayPlan:${DAY}|plan`]])
    expect(toggle).not.toHaveBeenCalled()
  })

  it('ocena z blokami bez zapisu – linia i jej pytanie zauważone; sama ocena – jeden wiersz jak dotąd (D898)', async () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    await render(view([dayLine()]), 'phone')
    expect(q('bar-phone-day')).not.toBeNull()
    expect(seen).toHaveBeenCalledWith([ASKS])
    const plain = dayLine({ actions: [...RATED, STILL] })
    expect(phoneDayLines(view([plain]))).toEqual([])
    expect(phoneDayLines(view([dayLine()], { hidden: true }))).toEqual([])
  })

  it('stoi także wtedy, gdy rozwinięty pasek oddałby jej wiersz innym liniom, i w trybie cichym (T6396)', () => {
    const task = (id: string): BarLine => ({ id: `task:${id}`, text: `Zadanie zrobione: ${id}?`, actions: [{ id: 'done', label: 'Tak' }], dot: false })
    const { asks: _none, ...confirmed } = dayLine({ actions: [...RATED, BY_PLAN], dot: false })
    const lines = [task('t1'), task('t2'), confirmed]
    expect(barLines(lines, false).shown).not.toContain(confirmed)
    expect(phoneDayLines(view(lines))).toEqual([confirmed])
    expect(phoneDayLines(view([confirmed], { quiet: true }))).toEqual([confirmed])
    expect(phoneDayLines(view([planLine], { quiet: true }))).toEqual([planLine])
  })

  it('wynik zamknięcia zawsze na widoku: przed pytaniami, w ciszy oba wiersze; tylko „Cofnij” nowszego kliknięcia stoi przed nim (T6395)', () => {
    const l = (id: string): BarLine => ({ id, text: id, actions: [], dot: false })
    const done = [l(`dayClosed:${DAY}`), l(`dayCases:${DAY}`)]
    const other = [l('task:t1'), l(`return:${DAY}:1`)]
    for (const quiet of [false, true]) expect(barLines([...other, ...done], quiet).shown).toEqual(done)
    expect(barLines([...other, done[0]!], false).shown).toEqual([done[0], other[0]])
    const click = l('clickUndo:end:1')
    expect(barLines([click, ...other, ...done], false)).toEqual({ shown: [click, ...done], extra: other })
  })

  it('po zamknięciu: „Dzień zamknięty · …” i „Niezrobione z „Dziś”: 2” (D1096)', () => {
    const closed: BarLine = { id: `dayClosed:${DAY}`, text: 'Dzień zamknięty · 9 według planu', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }
    const cases: BarLine = { id: `dayCases:${DAY}`, text: 'Niezrobione z „Dziś”: 2', actions: [{ id: 'tomorrow', label: 'Wszystkie jutro (2)' }, { id: 'open', label: 'Pokaż ▸' }], dot: false }
    expect(phoneDayLines(view([closed, cases]))).toEqual([closed, cases])
  })
})
