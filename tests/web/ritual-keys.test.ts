// @vitest-environment jsdom
/**
 * The keys of the ritual's card (D912; T5107–T5110), on the computer only and only with the focus in the card and not in a field –
 * no listener of the window: ↑ ↓ – a row (the rows to choose and the rows of the unfolded list, one order), Enter – „Zgadza się” of
 * the row with the focus, 1 / 2 / 3 – the rating (the selected, the row of the list, else „Jak minął dzień?”), Space – select the
 * row, Ctrl+Enter – „Zamknij dzień” the way its button goes (with the question about the rows not chosen). The hint under the title.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CloseResult, EventIn } from '@shared/api'
import type { FeltItem } from '@shared/engine/felt'
import type { RitualRow, RitualView } from '@shared/engine/ritual'
import type { FeltCost } from '@shared/model/events'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { CompactContext } from '@renderer/components/compact'
import { RitualPanel } from '@renderer/features/ritual/RitualPanel'
import { installEscape } from '@renderer/lib/escape'
import { SHORTCUTS } from '@renderer/lib/shortcuts'
import type { DayModel } from '@renderer/store/day'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const DAY = '2026-11-13'
const at = (h: number, m = 0) => placeLogical(DAY, h * 60 + m)
const ROWS: RitualRow[] = [
  { id: 'w', kind: 'workEnd', end: 780, confirmed: false, explain: null, afterClose: false } as unknown as RitualRow,
  { id: 's', kind: 'rest', from: 800, to: 900, marked: [], answered: false, noWork: false, afterClose: false } as unknown as RitualRow
]
const block = (id: string, from: number, to: number): FeltItem => ({ id, kind: 'block', category: 'analiza', person: null, from, to, minutes: Math.round((to - from) / 60_000), own: null, legacy: null })
const ITEMS = [block('a', at(8), at(9)), block('b', at(10), at(11)), block('c', at(12), at(13))]
const model = {
  date: DAY,
  ctx: { date: DAY, plan: [], snapshot: { settings: { sessions: [] }, blocks: [] } },
  state: { facts: { blocks: new Map() }, now: 0 }
} as unknown as DayModel
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
let view: RitualView
let logged: EventIn[][] = []
let offEscape: (() => void) | null = null
beforeEach(() => {
  logged = []
  view = { rows: ROWS, effects: {}, asWritten: { changes: [], forecast: false }, closed: null, feel: { day: null, items: ITEMS } }
  offEscape = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  offEscape?.()
  useUi.setState({ toasts: [] })
})

function lay(events: EventIn[]) {
  logged.push(events)
  for (const e of events as unknown as Array<{ k: string; ids?: string[]; feel: FeltCost | null; at: number }>) {
    if (e.k === 'day.felt') view = { ...view, feel: { ...view.feel, day: e.feel } }
    if (e.k === 'block.felt') view = { ...view, feel: { ...view.feel, items: view.feel.items.map((x) => (e.ids!.includes(x.id) ? { ...x, own: { feel: e.feel, at: e.at, src: 'ritual' } } : x)) } }
  }
}

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
async function mount(compact = false) {
  const rd = {
    ritual: vi.fn(async () => view),
    casesRitual: vi.fn(async () => ({ back: [], questions: [], someday: null })),
    ritualAnswer: vi.fn(async (_day: string, _row: string, ..._rest: unknown[]): Promise<{ ok: boolean; why: null; confirm: null }> => ({ ok: true, why: null, confirm: null })),
    closeDay: vi.fn(async (): Promise<CloseResult> => ((view = { ...view, closed: { at: 900, how: 'ritual' } }), { ok: true, why: null, confirm: null, written: ['pca-1'] })),
    logEvents: vi.fn(async (events: EventIn[]) => void lay(events)),
    dataView: vi.fn(async () => Promise.reject(new Error('no folder')))
  }
  ;(window as unknown as { rd: unknown }).rd = rd
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(RitualPanel, { model, names }))))
  await flush()
  return rd
}
const el = (testId: string, inside: ParentNode = document) => inside.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
const feltRow = (id: string) => document.querySelector<HTMLElement>(`[data-testid="ritual-feel-item"][data-item="${id}"]`)!
const click = async (node: HTMLElement) => {
  await act(async () => void node.click())
  await flush()
}
/** A key on the element with the focus (as the browser sends it); the event, to read whether it was taken. */
const press = async (key: string, code: string, init: KeyboardEventInit = {}) => {
  const target = (document.activeElement as HTMLElement | null) ?? document.body
  const ev = new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true, ...init })
  await act(async () => void target.dispatchEvent(ev))
  await flush()
  return ev
}
const focused = () => document.activeElement as HTMLElement
/** A promise the test settles itself (a write still going). */
function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}
const lastFelt = () => logged.at(-1)?.[0] as unknown as Record<string, unknown> | undefined

describe('klawiatura w rytuale (D912)', () => {
  it('podpowiedź pod tytułem i Ctrl+Enter przy „Zamknij dzień”; skróty w liście F1', async () => {
    await mount()
    expect(el('ritual-keys')!.textContent).toBe('↑↓ wiersz · Enter zgadza się · 123 ocena · Ctrl+Enter zamknij')
    expect([...el('ritual-keys')!.querySelectorAll('.kbd')].map((k) => k.textContent)).toEqual(['↑', '↓', 'Enter', '1', '2', '3', 'Ctrl+Enter'])
    expect(el('ritual-close')!.querySelector('.kbd')!.textContent).toBe('Ctrl+Enter')
    const keys = SHORTCUTS.map(([k]) => k)
    for (const k of ['↑ ↓ w rytuale', 'Enter w rytuale', '1 / 2 / 3 w rytuale', 'Spacja w rytuale', 'Ctrl+Enter w rytuale']) expect(keys).toContain(k)
  })

  it('↑ ↓ – fokus po wierszach do wyboru, potem po wierszach rozwiniętej listy; klawisz zabrany (nie przewija, nie idzie do okna)', async () => {
    await mount()
    el('ritual')!.focus()
    let ev = await press('ArrowDown', 'ArrowDown')
    expect(focused().dataset.testid).toBe('ritual-row-workEnd')
    expect(ev.defaultPrevented).toBe(true)
    await press('ArrowDown', 'ArrowDown')
    expect(focused().dataset.testid).toBe('ritual-row-rest')
    // The list folded: no more rows – the key is the page's.
    ev = await press('ArrowDown', 'ArrowDown')
    expect(ev.defaultPrevented).toBe(false)
    expect(focused().dataset.testid).toBe('ritual-row-rest')
    await click(el('ritual-feel-unfold')!)
    focused().blur()
    el('ritual-row-rest')!.focus()
    await press('ArrowDown', 'ArrowDown')
    expect(focused()).toBe(feltRow('a'))
    await press('ArrowDown', 'ArrowDown')
    expect(focused()).toBe(feltRow('b'))
    await press('ArrowUp', 'ArrowUp')
    await press('ArrowUp', 'ArrowUp')
    expect(focused().dataset.testid).toBe('ritual-row-rest')
  })

  it('Enter – „Zgadza się” wiersza z fokusem; Enter na przycisku wiersza zostaje przyciskowi', async () => {
    const rd = await mount()
    el('ritual-row-workEnd')!.focus()
    const ev = await press('Enter', 'Enter')
    expect(ev.defaultPrevented).toBe(true)
    expect(rd.ritualAnswer).toHaveBeenCalledWith(DAY, 'w', 'ok', null, null)
    rd.ritualAnswer.mockClear()
    el('ritual-workEnd-workedUntil')!.focus()
    expect((await press('Enter', 'Enter')).defaultPrevented).toBe(false)
    expect(rd.ritualAnswer).not.toHaveBeenCalled()
  })

  it('1 / 2 / 3: na wierszu dnia – „Jak minął dzień?” (ta sama cyfra zdejmuje); na wierszu listy – ten blok; z zaznaczeniem – zaznaczone', async () => {
    await mount()
    el('ritual-row-workEnd')!.focus()
    await press('2', 'Digit2')
    expect(lastFelt()).toMatchObject({ k: 'day.felt', feel: 'usual' })
    await press('2', 'Digit2')
    expect(lastFelt()).toMatchObject({ k: 'day.felt', feel: null })
    await click(el('ritual-feel-unfold')!)
    feltRow('b').focus()
    await press('3', 'Digit3')
    expect(lastFelt()).toMatchObject({ k: 'block.felt', ids: ['b'], feel: 'heavier', src: 'ritual' })
    // Space selects the row with the focus; then 1 rates the selected.
    feltRow('a').focus()
    await press(' ', 'Space')
    await press('ArrowDown', 'ArrowDown')
    await press('ArrowDown', 'ArrowDown')
    await press(' ', 'Space')
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznaczone: 2 →')
    await press('1', 'Digit1')
    expect(lastFelt()).toMatchObject({ k: 'block.felt', ids: ['a', 'c'], feel: 'lighter', src: 'ritual' })
    // With the focus outside the list, the digit answers the day.
    el('ritual-row-rest')!.focus()
    await press('3', 'Digit3')
    expect(lastFelt()).toMatchObject({ k: 'day.felt', feel: 'heavier' })
  })

  it('Ctrl+Enter – „Zamknij dzień” jak przycisk: najpierw pytanie o wiersze bez wyboru, drugi raz zamyka', async () => {
    const rd = await mount()
    el('ritual-row-rest')!.focus()
    const ev = await press('Enter', 'Enter', { ctrlKey: true })
    expect(ev.defaultPrevented).toBe(true)
    expect(el('ritual-close-left')!.textContent).toContain('2 wiersze bez wyboru')
    expect(rd.closeDay).not.toHaveBeenCalled()
    expect(el('ritual-close-confirm')!.querySelector('.kbd')!.textContent).toBe('Ctrl+Enter')
    el('ritual-close-back')!.focus()
    await press('Enter', 'Enter', { ctrlKey: true })
    expect(rd.closeDay).toHaveBeenCalledWith(DAY, 'ritual')
    expect(useUi.getState().toasts.at(-1)).toMatchObject({ action: { label: 'Cofnij' } })
  })

  it('przytrzymany Ctrl+Enter nie zamyka bez potwierdzenia; w toku zamknięcia kolejne Ctrl+Enter i klik nic nie wysyłają', async () => {
    const rd = await mount()
    el('ritual-row-rest')!.focus()
    await press('Enter', 'Enter', { ctrlKey: true })
    expect(el('ritual-close-left')).not.toBeNull()
    // The same press held: its repeats are swallowed – the question stays, nothing closes.
    for (let i = 0; i < 3; i++) expect((await press('Enter', 'Enter', { ctrlKey: true, repeat: true })).defaultPrevented).toBe(true)
    expect(rd.closeDay).not.toHaveBeenCalled()
    expect(el('ritual-close-left')).not.toBeNull()
    // The close going (its answer not here yet): neither the keys nor the button start a second one, nor ask again.
    const d = deferred<CloseResult>()
    rd.closeDay.mockImplementation(() => d.promise)
    await press('Enter', 'Enter', { ctrlKey: true })
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
    await press('Enter', 'Enter', { ctrlKey: true })
    await press('Enter', 'Enter', { ctrlKey: true })
    if (el('ritual-close-confirm')) await click(el('ritual-close-confirm')!)
    if (el('ritual-close')) await click(el('ritual-close')!)
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
    view = { ...view, closed: { at: 900, how: 'ritual' } }
    d.resolve({ ok: true, why: null, confirm: null, written: ['pca-1'] })
    await flush()
    await flush()
    expect(el('ritual-left')!.textContent).toContain('dzień zamknięty o')
  })

  it('przytrzymana cyfra pisze raz; druga cyfra przed odczytem rytuału czyta ocenę w toku (zdejmuje ją), nie stary widok', async () => {
    const rd = await mount()
    const d = deferred<void>()
    rd.logEvents.mockImplementation(async (events: EventIn[]) => {
      await d.promise
      lay(events)
    })
    const sent = () => rd.logEvents.mock.calls.map((c) => (c[0] as unknown as Array<Record<string, unknown>>)[0]!)
    el('ritual-row-workEnd')!.focus()
    await press('1', 'Digit1')
    expect((await press('1', 'Digit1', { repeat: true })).defaultPrevented).toBe(true)
    expect(sent()).toHaveLength(1)
    // Shown at once (the write going), before the ritual is read again.
    expect(el('ritual-feel-day-lighter')!.getAttribute('aria-pressed')).toBe('true')
    await press('1', 'Digit1')
    expect(sent().map((e) => [e.k, e.feel])).toEqual([
      ['day.felt', 'lighter'],
      ['day.felt', null]
    ])
    expect(el('ritual-feel-day-lighter')!.getAttribute('aria-pressed')).toBe('false')
    // A row of the list the same way.
    await click(el('ritual-feel-unfold')!)
    feltRow('b').focus()
    await press('3', 'Digit3')
    await press('3', 'Digit3', { repeat: true })
    await press('3', 'Digit3')
    expect(sent().slice(2).map((e) => [e.k, e.ids, e.feel])).toEqual([
      ['block.felt', ['b'], 'heavier'],
      ['block.felt', ['b'], null]
    ])
    // Space held: one selection, not a toggle per repeat.
    feltRow('a').focus()
    await press(' ', 'Space')
    expect((await press(' ', 'Space', { repeat: true })).defaultPrevented).toBe(true)
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznaczone: 1 →')
    d.resolve()
    await flush()
    await flush()
    expect(view.feel.day).toBeNull()
    expect(el('ritual-feel-day-lighter')!.getAttribute('aria-pressed')).toBe('false')
    expect(feltRow('b').querySelector('[data-testid="ritual-feel-item-heavier"]')!.getAttribute('aria-pressed')).toBe('false')
  })

  it('Enter przytrzymany i Enter w toku odpowiedzi – ✓ idzie raz', async () => {
    const rd = await mount()
    const d = deferred<{ ok: boolean; why: null; confirm: null }>()
    rd.ritualAnswer.mockImplementation(() => d.promise)
    el('ritual-row-workEnd')!.focus()
    await press('Enter', 'Enter')
    expect((await press('Enter', 'Enter', { repeat: true })).defaultPrevented).toBe(true)
    await press('Enter', 'Enter')
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(1)
    d.resolve({ ok: true, why: null, confirm: null })
    await flush()
  })

  it('cyfra w rozwiniętej liście bez zaznaczenia, poza wierszem (pole „Wszystkie”, kategoria) – połknięta, dzień bez oceny', async () => {
    await mount()
    await click(el('ritual-feel-unfold')!)
    for (const id of ['ritual-feel-all', 'ritual-feel-cat-analiza']) {
      el(id)!.focus()
      expect((await press('2', 'Digit2')).defaultPrevented).toBe(true)
    }
    expect(logged).toEqual([])
  })

  it('mysz: „Zamknij dzień” z pytaniem – fokus na potwierdzeniu, drugi Ctrl+Enter bez klikania zamyka; „Wróć” – fokus na „Zamknij dzień”', async () => {
    const rd = await mount()
    // The button had the focus (a click in Chromium gives it) and goes away with the question.
    el('ritual-close')!.focus()
    await click(el('ritual-close')!)
    expect(el('ritual-close-left')).not.toBeNull()
    expect(focused()).toBe(el('ritual-close-confirm'))
    await click(el('ritual-close-back')!)
    expect(focused()).toBe(el('ritual-close'))
    // A click without the focus (jsdom, a touch pad): the same.
    focused().blur()
    await click(el('ritual-close')!)
    expect(focused()).toBe(el('ritual-close-confirm'))
    await press('Enter', 'Enter', { ctrlKey: true })
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
  })

  it('mysz: ✓ wiersza – fokus na tym wierszu (✓ zniknął), ↓ i Enter działają bez klikania; wiersz, który zniknął – następny', async () => {
    const rd = await mount()
    rd.ritualAnswer.mockImplementation(async (_day: string, id: string) => {
      view = { ...view, rows: view.rows.map((r) => (r.id === id ? ({ ...r, confirmed: true, answered: true } as unknown as RitualRow) : r)) }
      return { ok: true, why: null, confirm: null }
    })
    await click(el('ritual-workEnd-ok')!)
    expect(el('ritual-workEnd-ok')).toBeNull()
    expect(focused().dataset.testid).toBe('ritual-row-workEnd')
    await press('ArrowDown', 'ArrowDown')
    expect(focused().dataset.testid).toBe('ritual-row-rest')
    await press('Enter', 'Enter')
    expect(rd.ritualAnswer).toHaveBeenLastCalledWith(DAY, 's', 'ok', null, null)
    expect(focused().dataset.testid).toBe('ritual-row-rest')
  })

  it('wiersz po ✓ znika z listy – fokus na następnym wierszu, bez wierszy – na karcie', async () => {
    const rd = await mount()
    rd.ritualAnswer.mockImplementation(async (_day: string, id: string) => {
      view = { ...view, rows: view.rows.filter((r) => r.id !== id) }
      return { ok: true, why: null, confirm: null }
    })
    await click(el('ritual-workEnd-ok')!)
    expect(focused().dataset.testid).toBe('ritual-row-rest')
    await click(el('ritual-rest-ok')!)
    expect(focused()).toBe(el('ritual'))
    // The card still hears its keys.
    expect((await press('Enter', 'Enter', { ctrlKey: true })).defaultPrevented).toBe(true)
  })

  it('Ctrl+A w karcie poza listą bloków – nic (nie zaznacza tekstu strony); w polu i w rozwiniętej liście – ich', async () => {
    await mount()
    el('ritual')!.focus()
    expect((await press('a', 'KeyA', { ctrlKey: true })).defaultPrevented).toBe(true)
    el('ritual-row-workEnd')!.focus()
    expect((await press('a', 'KeyA', { ctrlKey: true })).defaultPrevented).toBe(true)
    await click(el('ritual-feel-unfold')!)
    feltRow('a').focus()
    await press('a', 'KeyA', { ctrlKey: true })
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznaczone: 3 →')
    await click(el('ritual-workEnd-workedUntil')!)
    const field = el('ritual')!.querySelector<HTMLInputElement>('input')!
    field.focus()
    expect((await press('a', 'KeyA', { ctrlKey: true })).defaultPrevented).toBe(false)
  })

  it('Ctrl+Enter bez wierszy do wyboru zamyka od razu', async () => {
    view = { ...view, rows: [] }
    const rd = await mount()
    el('ritual')!.focus()
    await press('Enter', 'Enter', { ctrlKey: true })
    expect(rd.closeDay).toHaveBeenCalledWith(DAY, 'ritual')
  })

  it('w polu tekstowym klawisze zostają polu (cyfra, strzałka, Enter, Ctrl+Enter)', async () => {
    const rd = await mount()
    await click(el('ritual-workEnd-workedUntil')!)
    const field = el('ritual')!.querySelector<HTMLInputElement>('input')!
    field.focus()
    for (const [k, c] of [['1', 'Digit1'], ['ArrowDown', 'ArrowDown'], [' ', 'Space']] as const) {
      const ev = await press(k, c)
      expect(ev.defaultPrevented).toBe(false)
    }
    expect(logged).toEqual([])
    expect(document.activeElement).toBe(field)
    // Ctrl+Enter in the field is the field's Enter (it writes the time typed) – never „Zamknij dzień”.
    await press('Enter', 'Enter', { ctrlKey: true })
    expect(rd.closeDay).not.toHaveBeenCalled()
    expect(el('ritual-close-left')).toBeNull()
  })

  it('Ctrl+1 i inne skróty okna nie są karty (nie zabrane)', async () => {
    await mount()
    el('ritual-row-workEnd')!.focus()
    expect((await press('1', 'Digit1', { ctrlKey: true })).defaultPrevented).toBe(false)
    expect((await press('z', 'KeyZ', { ctrlKey: true })).defaultPrevented).toBe(false)
    expect((await press('PageDown', 'PageDown')).defaultPrevented).toBe(false)
    expect(logged).toEqual([])
  })
})

describe('telefon: bez klawiszy (D912 tylko PC)', () => {
  it('bez podpowiedzi i klawisza w „Zamknij dzień”; wiersze bez fokusu; klawisze nic nie robią', async () => {
    const rd = await mount(true)
    expect(el('ritual-keys')).toBeNull()
    expect(el('ritual-close')!.querySelector('.kbd')).toBeNull()
    expect(el('ritual-close')!.textContent).toBe('Zamknij dzień · 2 do potwierdzenia')
    expect(el('ritual-row-workEnd')!.hasAttribute('tabindex')).toBe(false)
    el('ritual-close')!.focus()
    for (const [k, c, init] of [['2', 'Digit2', {}], ['ArrowDown', 'ArrowDown', {}], ['Enter', 'Enter', { ctrlKey: true }]] as const) {
      expect((await press(k, c, init)).defaultPrevented).toBe(false)
    }
    expect(logged).toEqual([])
    expect(rd.closeDay).not.toHaveBeenCalled()
  })
})

describe('telefon: „Zamknij dzień” przyklejone u dołu (D992)', () => {
  it('pasek zamknięcia stoi przyklejony nad belką, a przycisk mówi, ile wierszy czeka; komputer – zwykły pasek i sam „Zamknij dzień”', async () => {
    await mount(true)
    const bar = el('ritual-close-bar')!
    expect(bar.className).toContain('sticky')
    expect(bar.className).toContain('bottom-0')
    expect(el('ritual-close')!.textContent).toBe('Zamknij dzień · 2 do potwierdzenia')
    act(() => root?.unmount())
    host?.remove()
    await mount(false)
    expect(el('ritual-close-bar')!.className).not.toContain('sticky')
    expect(el('ritual-close')!.textContent).toBe('Zamknij dzieńCtrl+Enter')
  })
  it('bez wierszy do potwierdzenia sam „Zamknij dzień”', async () => {
    view = { ...view, rows: [] }
    await mount(true)
    expect(el('ritual-close')!.textContent).toBe('Zamknij dzień')
    expect(el('ritual-close-bar')!.className).toContain('sticky')
  })
})
