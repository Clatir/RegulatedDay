// @vitest-environment jsdom
/**
 * The felt cost of the ritual's card (D907, D909, D910; T5100–T5106): one question „Jak minął dzień?” instead of a row for every
 * category (a click on the chosen answer takes it off), its note, and under „Rozwiń bloki ▸” the day's blocks each with its own
 * rating – one at a time or many at once (the box of a row, „Wszystkie”, a category, Shift+click – a range, Ctrl+A in the list),
 * one `block.felt` for the selected. Shown only with the energy module on and blocks to rate.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CloseResult, EventIn } from '@shared/api'
import type { FeltItem } from '@shared/engine/felt'
import type { RitualView } from '@shared/engine/ritual'
import type { FeltCost } from '@shared/model/events'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { CompactContext } from '@renderer/components/compact'
import { RitualPanel } from '@renderer/features/ritual/RitualPanel'
import { installEscape } from '@renderer/lib/escape'
import type { DayModel } from '@renderer/store/day'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const DAY = '2026-11-13'
const at = (h: number, m = 0) => placeLogical(DAY, h * 60 + m)
const block = (id: string, category: string, from: number, to: number, own: FeltItem['own'] = null, legacy: FeltItem['legacy'] = null): FeltItem => ({ id, kind: 'block', category, person: null, from, to, minutes: Math.round((to - from) / 60_000), own, legacy })
const ITEMS: FeltItem[] = [
  block('a', 'analiza', at(8, 30), at(10)),
  block('b', 'analiza', at(10, 15), at(11), { feel: 'heavier', at: at(11, 2), src: 'bar' }),
  block('c', 'inne', at(13), at(15, 10)),
  { id: 'r', kind: 'request', category: 'prosby', person: null, from: at(16), to: at(16, 20), minutes: 20, own: null, legacy: null }
]
const NAMES: Record<string, string> = { a: 'Rozdział 3', b: 'Spotkanie zespołu', c: 'Raport kwartalny' }
const model = {
  date: DAY,
  ctx: { date: DAY, plan: [], snapshot: { settings: { sessions: [] }, blocks: [] } },
  state: { facts: { blocks: new Map(Object.entries(NAMES).map(([id, name]) => [id, { planned: { categoryId: 'analiza', name } }])) }, now: 0 }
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
const data = useData.getState()
beforeEach(() => {
  logged = []
  view = { rows: [], effects: {}, asWritten: { changes: [], forecast: false }, closed: null, feel: { day: null, items: ITEMS } }
  offEscape = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  offEscape?.()
  useUi.setState({ toasts: [] })
  useData.setState(data, true)
})

/** The log as the folder lays it: the answers of the day and of the blocks change the view the ritual reads again. */
function lay(events: EventIn[]) {
  logged.push(events)
  for (const e of events as unknown as Array<{ k: string; ids?: string[]; feel: FeltCost | null; src?: string; at: number; byDefault?: true }>) {
    // The view's answer of the day is the one you gave (`clickedDayFelt`) – a default is none.
    if (e.k === 'day.felt' && e.byDefault !== true) view = { ...view, feel: { ...view.feel, day: e.feel } }
    if (e.k === 'block.felt') view = { ...view, feel: { ...view.feel, items: view.feel.items.map((x) => (e.ids!.includes(x.id) ? { ...x, own: { feel: e.feel, at: e.at, src: 'ritual' } } : x)) } }
  }
}

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
async function mount(compact = false) {
  const rd = {
    ritual: vi.fn(async () => view),
    casesRitual: vi.fn(async () => ({ back: [], questions: [], someday: null })),
    closeDay: vi.fn(async (): Promise<CloseResult> => ({ ok: true, why: null, confirm: null, written: [] })),
    logEvents: vi.fn(async (events: EventIn[]) => void lay(events)),
    dataView: vi.fn(async () => Promise.reject(new Error('no folder')))
  }
  ;(window as unknown as { rd: unknown }).rd = rd
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(RitualPanel, { model, names }))))
  await flush()
  // D1063: the card starts folded – these tests are of the rows and the blocks' list, so they unfold it first.
  await act(async () => void document.querySelector<HTMLElement>('[data-testid="ritual-unfold"]')?.click())
  return rd
}
const el = (testId: string, inside: ParentNode = document) => inside.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
const all = (testId: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)]
const row = (id: string) => document.querySelector<HTMLElement>(`[data-testid="ritual-feel-item"][data-item="${id}"]`)!
const click = async (node: HTMLElement, init: MouseEventInit = {}) => {
  await act(async () => void node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init })))
  await flush()
}
const press = async (node: HTMLElement, key: string, code: string, init: KeyboardEventInit = {}) => {
  await act(async () => void node.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true, ...init })))
  await flush()
}
const pressed = (testId: string) => el(testId)!.getAttribute('aria-pressed')
const lastFelt = () => logged.at(-1)![0] as unknown as Record<string, unknown>

describe('„Jak minął dzień?” zamiast wierszy kategorii (D907, D909)', () => {
  it('jedno pytanie z trzema przełącznikami i podpisem; żadnego wiersza kategorii', async () => {
    await mount()
    expect(el('ritual-day')!.textContent).toContain('Jak minął dzień?')
    // D1063: the answer closes the day – said beside the question.
    expect(el('ritual-day-hint')!.textContent).toBe('odpowiedź zamyka dzień')
    expect(['lighter', 'usual', 'heavier'].map((k) => el(`ritual-feel-day-${k}`)!.textContent)).toEqual(['Lżej1', 'Jak zwykle2', 'Ciężej3'])
    // D928: nobody answered – „jak zwykle” looks chosen, „domyślnie” beside it.
    expect(['lighter', 'usual', 'heavier'].map((k) => pressed(`ritual-feel-day-${k}`))).toEqual(['false', 'true', 'false'])
    expect(document.querySelector('[data-testid^="ritual-felt"]')).toBeNull()
    expect(el('ritual-feel-note')!.textContent).toBe('1 z 4 bloków oceniony z biegu · reszta domyślnie')
  })

  it('D1063: na dniu otwartym klik zapisuje day.felt i zamyka dzień (jedno kliknięcie)', async () => {
    const rd = await mount()
    await click(el('ritual-feel-day-heavier')!)
    expect(rd.logEvents).toHaveBeenCalledTimes(1)
    expect(lastFelt()).toMatchObject({ k: 'day.felt', day: DAY, feel: 'heavier' })
    expect(typeof lastFelt().at).toBe('number')
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
    expect(rd.closeDay).toHaveBeenCalledWith(DAY, 'ritual')
    // The default clicked is an answer of its own too – and closes as well (never „taken off” on an open day).
    act(() => root?.unmount())
    view = { ...view, feel: { day: 'usual', items: ITEMS } }
    logged = []
    const again = await mount()
    await click(el('ritual-feel-day-usual')!)
    expect(lastFelt()).toMatchObject({ k: 'day.felt', feel: 'usual' })
    expect(again.closeDay).toHaveBeenCalledTimes(1)
  })

  it('D1063: zapis odpowiedzi się nie udał – dzień zostaje otwarty', async () => {
    const rd = await mount()
    rd.logEvents.mockImplementationOnce(async () => Promise.reject(new Error('dysk')))
    await click(el('ritual-feel-day-lighter')!)
    expect(rd.closeDay).not.toHaveBeenCalled()
  })

  it('dzień zamknięty: klik zmienia odpowiedź bez zamykania; klik w wybraną – zdejmuje (feel null); notka mówi, dokąd trafi odpowiedź', async () => {
    view = { ...view, closed: { at: 21 * 60, how: 'ritual' } }
    const rd = await mount()
    expect(el('ritual-day-hint')!.textContent).toBe('dzień zamknięty – odpowiedź można zmienić')
    await click(el('ritual-feel-day-usual')!)
    expect(rd.logEvents).toHaveBeenCalledTimes(1)
    expect(lastFelt()).toMatchObject({ k: 'day.felt', day: DAY, feel: 'usual' })
    expect(pressed('ritual-feel-day-usual')).toBe('true')
    expect(el('ritual-feel-note')!.textContent).toBe('„jak zwykle” trafi do bloków bez własnej oceny · 1 z 4 oceniony')
    await click(el('ritual-feel-day-heavier')!)
    expect(lastFelt()).toMatchObject({ k: 'day.felt', feel: 'heavier' })
    await click(el('ritual-feel-day-heavier')!)
    expect(lastFelt()).toMatchObject({ k: 'day.felt', feel: null })
    expect(pressed('ritual-feel-day-heavier')).toBe('false')
    // Taken off: the default again (D933).
    expect(pressed('ritual-feel-day-usual')).toBe('true')
    expect(el('ritual-feel-day-default')).not.toBeNull()
    expect(rd.closeDay).not.toHaveBeenCalled()
  })

  it('bez modułu energii albo bez bloków do oceny – pytania nie ma', async () => {
    useData.setState({ rd: { ...rdFrom({}), general: { ...rdFrom({}).general, modules: { ...rdFrom({}).general.modules, energy: false } } } })
    await mount()
    expect(el('ritual')).not.toBeNull()
    expect(el('ritual-feel')).toBeNull()
    act(() => root!.unmount())
    useData.setState(data, true)
    view = { ...view, feel: { day: null, items: [] } }
    await mount()
    expect(el('ritual-feel')).toBeNull()
  })
})

describe('„Rozwiń bloki ▸” – własna ocena bloku (D907, D910)', () => {
  it('wiersz: godziny od–do, nazwa, kategoria, „z paska HH:MM” przy ocenie z paska; podsumowanie K z M; „Zwiń ▴”', async () => {
    await mount()
    expect(el('ritual-feel-unfold')!.textContent).toBe('Rozwiń bloki ▸')
    expect(el('ritual-feel-list')).toBeNull()
    await click(el('ritual-feel-unfold')!)
    expect(el('ritual-feel-unfold')!.textContent).toBe('Zwiń ▴')
    expect(all('ritual-feel-item').map((x) => x.dataset.item)).toEqual(['a', 'b', 'c', 'r'])
    expect(row('a').textContent).toContain('08:30–10:00')
    expect(row('a').textContent).toContain('Rozdział 3')
    expect(row('a').textContent).toContain('Analiza')
    expect(row('r').textContent).toContain('Prośby domowe')
    expect(row('r').textContent).toContain('16:00–16:20')
    expect(el('ritual-feel-bar', row('b'))!.textContent).toBe('z paska 11:02')
    expect(el('ritual-feel-bar', row('a'))).toBeNull()
    expect(el('ritual-feel-item-heavier', row('b'))!.getAttribute('aria-pressed')).toBe('true')
    expect(el('ritual-feel-rated')!.textContent).toBe('1 z 4 bloków oceniony')
    await click(el('ritual-feel-unfold')!)
    expect(el('ritual-feel-list')).toBeNull()
  })

  it('odpowiedź kategorii sprzed 1.52 (cost.felt): wiersz bez własnej oceny ma notkę „kategoria: … (przed 1.52)”, notka karty liczy go jako oceniony', async () => {
    view = { ...view, feel: { day: null, items: [block('a', 'analiza', at(8, 30), at(10), null, 'heavier'), block('b', 'analiza', at(10, 15), at(11), { feel: 'lighter', at: at(11, 2), src: 'ritual' }, 'heavier'), block('c', 'inne', at(13), at(15, 10))] } }
    await mount()
    expect(el('ritual-feel-note')!.textContent).toBe('2 z 3 bloków ocenione · reszta domyślnie')
    await click(el('ritual-feel-unfold')!)
    expect(el('ritual-feel-legacy', row('a'))!.textContent).toBe('kategoria: ciężej (przed 1.52)')
    // Its own rating first: no note; none at all – none.
    expect(el('ritual-feel-legacy', row('b'))).toBeNull()
    expect(el('ritual-feel-legacy', row('c'))).toBeNull()
    // D928: without its own rating the toggles show what counts – the category's answer of before 1.52 – as the default.
    expect(el('ritual-feel-item-heavier', row('a'))!.getAttribute('aria-pressed')).toBe('true')
    expect(el('ritual-feel-item-default', row('a'))).not.toBeNull()
    expect(el('ritual-feel-item-lighter', row('b'))!.getAttribute('aria-pressed')).toBe('true')
    expect(el('ritual-feel-item-default', row('b'))).toBeNull()
    expect(el('ritual-feel-rated')!.textContent).toBe('2 z 3 bloków ocenione')
  })

  it('ocena jednego bloku: block.felt z jego id i src ritual; klik w wybraną – zdejmuje', async () => {
    await mount()
    await click(el('ritual-feel-unfold')!)
    await click(el('ritual-feel-item-lighter', row('a'))!)
    expect(lastFelt()).toMatchObject({ k: 'block.felt', day: DAY, ids: ['a'], feel: 'lighter', src: 'ritual' })
    expect(el('ritual-feel-item-lighter', row('a'))!.getAttribute('aria-pressed')).toBe('true')
    expect(el('ritual-feel-rated')!.textContent).toBe('2 z 4 bloków ocenione')
    await click(el('ritual-feel-item-heavier', row('b'))!)
    expect(lastFelt()).toMatchObject({ k: 'block.felt', ids: ['b'], feel: null, src: 'ritual' })
  })

  it('hurtem: pola przy wierszach, „Zaznaczone: N →”, jedna ocena dla zaznaczonych jednym zdarzeniem; te same jeszcze raz – zdejmuje', async () => {
    await mount()
    await click(el('ritual-feel-unfold')!)
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznacz bloki →')
    expect((el('ritual-feel-group-usual') as HTMLButtonElement).disabled).toBe(true)
    await click(el('ritual-feel-check', row('a'))!)
    await click(el('ritual-feel-check', row('c'))!)
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznaczone: 2 →')
    expect((el('ritual-feel-check', row('a')) as HTMLInputElement).checked).toBe(true)
    await click(el('ritual-feel-group-heavier')!)
    expect(logged).toHaveLength(1)
    expect(lastFelt()).toMatchObject({ k: 'block.felt', ids: ['a', 'c'], feel: 'heavier', src: 'ritual' })
    // The selection stays: the same rating again takes it off both.
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznaczone: 2 →')
    await click(el('ritual-feel-group-heavier')!)
    expect(lastFelt()).toMatchObject({ k: 'block.felt', ids: ['a', 'c'], feel: null })
  })

  it('„Wszystkie”, kategoria, Shift+klik – zakres', async () => {
    await mount()
    await click(el('ritual-feel-unfold')!)
    await click(el('ritual-feel-all')!)
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznaczone: 4 →')
    expect((el('ritual-feel-all') as HTMLInputElement).checked).toBe(true)
    await click(el('ritual-feel-all')!)
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznacz bloki →')
    expect(el('ritual-feel-cat-analiza')!.textContent).toBe('Analiza (2)')
    await click(el('ritual-feel-cat-analiza')!)
    expect(all('ritual-feel-check').map((x) => (x as HTMLInputElement).checked)).toEqual([true, true, false, false])
    expect(el('ritual-feel-cat-analiza')!.getAttribute('aria-pressed')).toBe('true')
    await click(el('ritual-feel-cat-analiza')!)
    expect(all('ritual-feel-check').map((x) => (x as HTMLInputElement).checked)).toEqual([false, false, false, false])
    // Shift+click: the range from the last box clicked.
    await click(el('ritual-feel-check', row('b'))!)
    await click(el('ritual-feel-check', row('r'))!, { shiftKey: true })
    expect(all('ritual-feel-check').map((x) => (x as HTMLInputElement).checked)).toEqual([false, true, true, true])
    await click(el('ritual-feel-group-lighter')!)
    expect(lastFelt()).toMatchObject({ ids: ['b', 'c', 'r'], feel: 'lighter' })
  })

  it('Ctrl+A w liście zaznacza wszystkie; poza listą (karta, oś) – nie', async () => {
    await mount()
    await click(el('ritual-feel-unfold')!)
    await press(el('ritual-feel-day-usual')!, 'a', 'KeyA', { ctrlKey: true })
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznacz bloki →')
    row('c').focus()
    await press(row('c'), 'a', 'KeyA', { ctrlKey: true })
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznaczone: 4 →')
    // Esc in the list clears it (the base layer of the selection).
    await press(row('c'), 'Escape', 'Escape')
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznacz bloki →')
  })

  it('zwinięcie czyści zaznaczenie', async () => {
    await mount()
    await click(el('ritual-feel-unfold')!)
    await click(el('ritual-feel-all')!)
    await click(el('ritual-feel-unfold')!)
    await click(el('ritual-feel-unfold')!)
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznacz bloki →')
  })
})

describe('telefon (D907, D910 w CompactContext)', () => {
  it('ta sama karta bez klawiszy: przyciski bez cyfr, bez podpowiedzi klawiszy; pole przy wierszu i „Wszystkie” działają', async () => {
    await mount(true)
    expect(['lighter', 'usual', 'heavier'].map((k) => el(`ritual-feel-day-${k}`)!.textContent)).toEqual(['Lżej', 'Jak zwykle', 'Ciężej'])
    expect(el('ritual')!.querySelector('.kbd')).toBeNull()
    expect(el('ritual')!.textContent).not.toMatch(/Ctrl|Enter|Spacja|Shift/)
    await click(el('ritual-feel-unfold')!)
    expect(el('ritual')!.querySelector('.kbd')).toBeNull()
    expect(el('ritual')!.textContent).not.toMatch(/Ctrl|Spacja|Shift/)
    await click(el('ritual-feel-check', row('a'))!)
    await click(el('ritual-feel-check', row('b'))!)
    await click(el('ritual-feel-group-usual')!)
    expect(lastFelt()).toMatchObject({ k: 'block.felt', ids: ['a', 'b'], feel: 'usual', src: 'ritual' })
    await click(el('ritual-feel-all')!)
    expect(el('ritual-feel-selected')!.textContent).toBe('Zaznaczone: 4 →')
  })
})

describe('domyślne „jak zwykle” (D928, D931, D933)', () => {
  const describedBy = (node: HTMLElement) => document.getElementById(node.getAttribute('aria-describedby') ?? '')

  it('„Jak minął dzień?” bez odpowiedzi: „jak zwykle” wybrane (aria-pressed), obok „domyślnie” – opis przycisku dla czytnika; klik zapisuje je jako własne', async () => {
    const rd = await mount()
    const usual = el('ritual-feel-day-usual')!
    expect(usual.getAttribute('aria-pressed')).toBe('true')
    expect(el('ritual-feel-day-default')!.textContent).toBe('domyślnie')
    expect(describedBy(usual)).toBe(el('ritual-feel-day-default'))
    expect(el('ritual-feel-day-lighter')!.hasAttribute('aria-describedby')).toBe(false)
    // The click on the default: an answer of its own, the note says where it goes; the „domyślnie” goes.
    await click(usual)
    expect(rd.logEvents).toHaveBeenCalledTimes(1)
    expect(lastFelt()).toMatchObject({ k: 'day.felt', feel: 'usual' })
    expect(lastFelt()).not.toHaveProperty('byDefault')
    expect(el('ritual-feel-day-default')).toBeNull()
    expect(el('ritual-feel-day-usual')!.hasAttribute('aria-describedby')).toBe(false)
    expect(el('ritual-feel-note')!.textContent).toBe('„jak zwykle” trafi do bloków bez własnej oceny · 1 z 4 oceniony')
  })

  it('wiersz bez własnej oceny: domyślna to odpowiedź dnia, bez niej „jak zwykle”; „domyślnie” w wierszu; klik w domyślną – własna ocena tej wartości', async () => {
    await mount()
    await click(el('ritual-feel-unfold')!)
    expect(el('ritual-feel-item-usual', row('a'))!.getAttribute('aria-pressed')).toBe('true')
    expect(describedBy(el('ritual-feel-item-usual', row('a'))!)).toBe(el('ritual-feel-item-default', row('a')))
    // Its own rating: no „domyślnie”.
    expect(el('ritual-feel-item-default', row('b'))).toBeNull()
    await click(el('ritual-feel-day-heavier')!)
    expect(el('ritual-feel-item-heavier', row('a'))!.getAttribute('aria-pressed')).toBe('true')
    expect(el('ritual-feel-item-usual', row('a'))!.getAttribute('aria-pressed')).toBe('false')
    await click(el('ritual-feel-item-heavier', row('a'))!)
    expect(lastFelt()).toMatchObject({ k: 'block.felt', ids: ['a'], feel: 'heavier', src: 'ritual' })
    expect(el('ritual-feel-item-default', row('a'))).toBeNull()
    // The own one clicked again – taken off, the default again.
    await click(el('ritual-feel-item-heavier', row('a'))!)
    expect(lastFelt()).toMatchObject({ k: 'block.felt', ids: ['a'], feel: null })
    expect(el('ritual-feel-item-default', row('a'))).not.toBeNull()
  })

  it('domyślna z zamknięcia (widok: odpowiedź dnia null) – karta jak bez odpowiedzi', async () => {
    view = { ...view, closed: { at: 0, how: 'ritual' }, feel: { day: null, items: ITEMS } }
    await mount()
    expect(pressed('ritual-feel-day-usual')).toBe('true')
    expect(el('ritual-feel-day-default')).not.toBeNull()
  })

  it('T5160: odpowiedź dnia zdjęta na dniu zamkniętym rytuałem – sam null (domyślną liczy silnik ze znacznika zamknięcia); karta „domyślnie”', async () => {
    view = { ...view, closed: { at: 21 * 60, how: 'ritual' }, feel: { day: 'heavier', items: ITEMS } }
    await mount()
    expect(pressed('ritual-feel-day-heavier')).toBe('true')
    await click(el('ritual-feel-day-heavier')!)
    expect(logged).toEqual([[{ k: 'day.felt', day: DAY, at: expect.any(Number), feel: null }]])
    expect(pressed('ritual-feel-day-usual')).toBe('true')
    expect(el('ritual-feel-day-default')).not.toBeNull()
  })

  it('zdjęcie odpowiedzi na dniu zamkniętym rytuałem albo rano – sam null', async () => {
    view = { ...view, closed: { at: 21 * 60, how: 'ritual' }, feel: { day: 'heavier', items: ITEMS } }
    await mount()
    await click(el('ritual-feel-day-heavier')!)
    expect(logged).toEqual([[{ k: 'day.felt', day: DAY, at: expect.any(Number), feel: null }]])
    act(() => root?.unmount())
    view = { ...view, closed: { at: 21 * 60, how: 'asWritten' }, feel: { day: 'heavier', items: ITEMS } }
    logged = []
    await mount()
    await click(el('ritual-feel-day-heavier')!)
    expect(logged).toEqual([[{ k: 'day.felt', day: DAY, at: expect.any(Number), feel: null }]])
  })

  it('T5166: dzień zamknięty bez znacznika (rano, bez modułu, 1.52) – bez wybranej domyślnej: żaden przycisk, bez „domyślnie”, notka bez „domyślnie”', async () => {
    view = { ...view, closed: { at: 21 * 60, how: 'asWritten' }, feel: { day: null, items: ITEMS, noDefault: true } }
    await mount()
    expect(['lighter', 'usual', 'heavier'].map((k) => pressed(`ritual-feel-day-${k}`))).toEqual(['false', 'false', 'false'])
    expect(el('ritual-feel-day-default')).toBeNull()
    expect(el('ritual-feel-note')!.textContent).toBe('1 z 4 bloków oceniony z biegu')
    await click(el('ritual-feel-unfold')!)
    expect(['lighter', 'usual', 'heavier'].map((k) => el(`ritual-feel-item-${k}`, row('a'))!.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false'])
    expect(el('ritual-feel-item-default', row('a'))).toBeNull()
    // A click is an answer of your own – as on any day.
    await click(el('ritual-feel-day-usual')!)
    expect(logged).toEqual([[{ k: 'day.felt', day: DAY, at: expect.any(Number), feel: 'usual' }]])
  })

  // D950: „Zdejmij oceny” only when nothing is left chosen after it – a day closed without the marker, no answer of the day, no rating of before 1.52 behind a row.
  const takeAll = async (feel: RitualView['feel'], closed: RitualView['closed']) => {
    view = { ...view, closed, feel }
    useUi.setState({ toasts: [] })
    logged = []
    await mount()
    await click(el('ritual-feel-unfold')!)
    const name = el('ritual-feel-all-usual')!.textContent
    await click(el('ritual-feel-all-usual')!)
    const t = useUi.getState().toasts.at(-1)!
    expect(t.action?.label).toBe('Cofnij')
    act(() => root?.unmount())
    return { name, text: t.text }
  }
  const CLOSED = { at: 21 * 60, how: 'asWritten' } as const

  it('D950: dzień zamknięty bez znacznika, bez odpowiedzi dnia i oceny sprzed 1.52 – „Zdejmij oceny”, dymek „1 ocena zdjęta · Cofnij”', async () => {
    expect(await takeAll({ day: null, items: ITEMS, noDefault: true }, CLOSED)).toEqual({ name: 'Zdejmij oceny', text: '1 ocena zdjęta' })
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: expect.any(Number), ids: ['b'], feel: null, src: 'ritual' }]])
  })

  it('D950: dzień bez znacznika, ale z klikniętą odpowiedzią dnia – wiersz wraca do niej z „domyślnie”: „Wszystkie domyślnie”, „1 blok wrócił do domyślnej oceny”', async () => {
    expect(await takeAll({ day: 'heavier', items: ITEMS, noDefault: true }, CLOSED)).toEqual({ name: 'Wszystkie domyślnie', text: '1 blok wrócił do domyślnej oceny' })
  })

  it('D950: dzień bez znacznika, ocena kategorii sprzed 1.52 za zdejmowanym wierszem – „Wszystkie domyślnie”; za innym wierszem – „Zdejmij oceny”', async () => {
    const own = { feel: 'heavier', at: at(11, 2), src: 'bar' } as const
    const behind = [block('a', 'analiza', at(8, 30), at(10)), block('b', 'analiza', at(10, 15), at(11), own, 'lighter')]
    expect(await takeAll({ day: null, items: behind, noDefault: true }, CLOSED)).toEqual({ name: 'Wszystkie domyślnie', text: '1 blok wrócił do domyślnej oceny' })
    const elsewhere = [block('a', 'analiza', at(8, 30), at(10), null, 'lighter'), block('b', 'analiza', at(10, 15), at(11), own)]
    expect(await takeAll({ day: null, items: elsewhere, noDefault: true }, CLOSED)).toEqual({ name: 'Zdejmij oceny', text: '1 ocena zdjęta' })
  })

  it('D950: dzień zamknięty ze znacznikiem i dzień otwarty – „Wszystkie domyślnie”, „1 blok wrócił do domyślnej oceny”', async () => {
    expect(await takeAll({ day: null, items: ITEMS }, CLOSED)).toEqual({ name: 'Wszystkie domyślnie', text: '1 blok wrócił do domyślnej oceny' })
    expect(await takeAll({ day: null, items: ITEMS }, null)).toEqual({ name: 'Wszystkie domyślnie', text: '1 blok wrócił do domyślnej oceny' })
  })

  it('„Wszystkie domyślnie” (D931, D937): zdejmuje własne oceny bloków listy jednym block.felt, dymek z „Cofnij” przywraca je (z paska – z jego chwilą)', async () => {
    await mount()
    await click(el('ritual-feel-unfold')!)
    expect(el('ritual-feel-all-usual')!.textContent).toBe('Wszystkie domyślnie')
    await click(el('ritual-feel-item-lighter', row('c'))!)
    logged = []
    await click(el('ritual-feel-all-usual')!)
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: expect.any(Number), ids: ['b', 'c'], feel: null, src: 'ritual' }]])
    expect(el('ritual-feel-rated')!.textContent).toBe('0 z 4 bloków ocenionych')
    expect(['b', 'c'].map((id) => el('ritual-feel-item-default', row(id)) != null)).toEqual([true, true])
    const t = useUi.getState().toasts.at(-1)!
    expect(t.text).toBe('2 bloki wróciły do domyślnej oceny')
    expect(t.action?.label).toBe('Cofnij')
    expect((el('ritual-feel-all-usual') as HTMLButtonElement).disabled).toBe(true)
    logged = []
    await act(async () => void (await t.action!.run()))
    await flush()
    expect(logged).toEqual([
      [
        { k: 'block.felt', day: DAY, at: at(11, 2), ids: ['b'], feel: 'heavier', src: 'bar' },
        { k: 'block.felt', day: DAY, at: expect.any(Number), ids: ['c'], feel: 'lighter', src: 'ritual' }
      ]
    ])
  })

  it('„Cofnij” „Wszystkie domyślnie” (T5149): oceny czytane świeżo w chwili cofania – blok oceniony od tej pory (pasek, inny komputer) zostaje przy nowej', async () => {
    const rd = await mount()
    await click(el('ritual-feel-unfold')!)
    await click(el('ritual-feel-item-lighter', row('c'))!)
    await click(el('ritual-feel-all-usual')!)
    const t = useUi.getState().toasts.at(-1)!
    // „b” rated on the bar since – the card has not read it yet (no change of the data reached it).
    view = { ...view, feel: { ...view.feel, items: view.feel.items.map((x) => (x.id === 'b' ? { ...x, own: { feel: 'lighter' as const, at: at(21), src: 'bar' as const } } : x)) } }
    const reads = rd.ritual.mock.calls.length
    logged = []
    await act(async () => void (await t.action!.run()))
    await flush()
    expect(rd.ritual.mock.calls.length).toBeGreaterThan(reads)
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: expect.any(Number), ids: ['c'], feel: 'lighter', src: 'ritual' }]])
  })

  it('„Wszystkie domyślnie” (T5155): ocena właśnie kliknięta (zapis w toku, bez odczytu po nim) zostaje – ani nie zdjęta, ani przywracana z „Cofnij”', async () => {
    const rd = await mount()
    await click(el('ritual-feel-unfold')!)
    // The reads of the ritual after this one wait: „c” rated, written, and not read back yet.
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const fresh = view
    rd.ritual.mockImplementationOnce(async () => {
      await gate
      return view
    })
    await click(el('ritual-feel-item-lighter', row('c'))!)
    expect(el('ritual-feel-item-lighter', row('c'))!.getAttribute('aria-pressed')).toBe('true')
    // The reset's own read (just before it writes) comes back with the log as it was before „c” – the write is still the card's.
    rd.ritual.mockImplementationOnce(async () => fresh)
    logged = []
    await click(el('ritual-feel-all-usual')!)
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: expect.any(Number), ids: ['b'], feel: null, src: 'ritual' }]])
    release()
    await flush()
    expect(el('ritual-feel-item-lighter', row('c'))!.getAttribute('aria-pressed')).toBe('true')
    logged = []
    await act(async () => void (await useUi.getState().toasts.at(-1)!.action!.run()))
    await flush()
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: at(11, 2), ids: ['b'], feel: 'heavier', src: 'bar' }]])
  })

  it('„Wszystkie domyślnie” (T5156): oceny do „Cofnij” czytane świeżo tuż przed zdjęciem – pasek zmienił „ciężej” na „lżej” po ostatnim odczycie karty, wraca „lżej”', async () => {
    const rd = await mount()
    await click(el('ritual-feel-unfold')!)
    expect(el('ritual-feel-item-heavier', row('b'))!.getAttribute('aria-pressed')).toBe('true')
    // The bar changed „b” since the card read the ritual – no change of the data reached the card.
    view = { ...view, feel: { ...view.feel, items: view.feel.items.map((x) => (x.id === 'b' ? { ...x, own: { feel: 'lighter' as const, at: at(21), src: 'bar' as const } } : x)) } }
    const reads = rd.ritual.mock.calls.length
    logged = []
    await click(el('ritual-feel-all-usual')!)
    expect(rd.ritual.mock.calls.length).toBeGreaterThan(reads)
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: expect.any(Number), ids: ['b'], feel: null, src: 'ritual' }]])
    logged = []
    await act(async () => void (await useUi.getState().toasts.at(-1)!.action!.run()))
    await flush()
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: at(21), ids: ['b'], feel: 'lighter', src: 'bar' }]])
  })

  it('„Cofnij” „Wszystkie domyślnie” (T5161): zaraz po zdjęciu, zanim karta odczytała je z powrotem (zapis resetu dalej „w toku”) – przywraca', async () => {
    const rd = await mount()
    await click(el('ritual-feel-unfold')!)
    // The reset's own read first, then the card's read after the write – waits.
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    rd.ritual
      .mockImplementationOnce(async () => view)
      .mockImplementationOnce(async () => {
        await gate
        return view
      })
    await click(el('ritual-feel-all-usual')!)
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: expect.any(Number), ids: ['b'], feel: null, src: 'ritual' }]])
    logged = []
    await act(async () => void (await useUi.getState().toasts.at(-1)!.action!.run()))
    await flush()
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: at(11, 2), ids: ['b'], feel: 'heavier', src: 'bar' }]])
    release()
    await flush()
  })

  it('„Cofnij” „Wszystkie domyślnie” (T5156): blok oceniony w karcie po zdjęciu, zapis jeszcze w toku – „Cofnij” go nie nadpisuje', async () => {
    const rd = await mount()
    await click(el('ritual-feel-unfold')!)
    await click(el('ritual-feel-all-usual')!)
    const t = useUi.getState().toasts.at(-1)!
    // „b” rated again in the card: its write still going (the log does not have it yet).
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    rd.logEvents.mockImplementationOnce(async (events: EventIn[]) => {
      await gate
      lay(events)
    })
    await click(el('ritual-feel-item-lighter', row('b'))!)
    expect(el('ritual-feel-item-lighter', row('b'))!.getAttribute('aria-pressed')).toBe('true')
    logged = []
    await act(async () => void (await t.action!.run()))
    await flush()
    expect(logged).toEqual([])
    release()
    await flush()
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: expect.any(Number), ids: ['b'], feel: 'lighter', src: 'ritual' }]])
  })

  it('„Wszystkie domyślnie” (T5162): zdejmuje tylko bloki pokazane w karcie – ocena ze świeżego odczytu, blok spoza karty (doszedł od jej odczytu) zostaje', async () => {
    const rd = await mount()
    await click(el('ritual-feel-unfold')!)
    // Since the card's read a block „x” ended and was rated on the bar – the card does not show it yet.
    const fresh = { ...view, feel: { ...view.feel, items: [...view.feel.items, block('x', 'inne', at(17), at(17, 30), { feel: 'lighter', at: at(17, 31), src: 'bar' })] } }
    rd.ritual.mockImplementationOnce(async () => fresh)
    logged = []
    await click(el('ritual-feel-all-usual')!)
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: expect.any(Number), ids: ['b'], feel: null, src: 'ritual' }]])
    expect(useUi.getState().toasts.at(-1)!.text).toBe('1 blok wrócił do domyślnej oceny')
  })

  it('„Wszystkie domyślnie” (T5162): nic do zdjęcia, bo jedyna ocena jeszcze się zapisuje – szary dymek zamiast ciszy, nic nie zapisane', async () => {
    view = { ...view, feel: { day: null, items: ITEMS.map((x) => ({ ...x, own: null })) } }
    const rd = await mount()
    await click(el('ritual-feel-unfold')!)
    // „c” rated in the card: its write still going.
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    rd.logEvents.mockImplementationOnce(async (events: EventIn[]) => {
      await gate
      lay(events)
    })
    await click(el('ritual-feel-item-lighter', row('c'))!)
    expect((el('ritual-feel-all-usual') as HTMLButtonElement).disabled).toBe(false)
    logged = []
    useUi.setState({ toasts: [] })
    await click(el('ritual-feel-all-usual')!)
    expect(logged).toEqual([])
    expect(useUi.getState().toasts.map((t) => [t.text, t.kind])).toEqual([['Nic do zdjęcia – oceny jeszcze się zapisują.', 'info']])
    release()
    await flush()
  })

  it('„Wszystkie domyślnie” (T5165): drugi klik w trakcie (odczyt przed zdjęciem jeszcze trwa) nic nie robi – jeden odczyt, jeden zapis, jeden dymek', async () => {
    const rd = await mount()
    await click(el('ritual-feel-unfold')!)
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    rd.ritual.mockImplementationOnce(async () => {
      await gate
      return view
    })
    const reads = rd.ritual.mock.calls.length
    logged = []
    useUi.setState({ toasts: [] })
    await click(el('ritual-feel-all-usual')!)
    await click(el('ritual-feel-all-usual')!)
    expect(rd.ritual.mock.calls.length).toBe(reads + 1)
    release()
    await flush()
    await flush()
    expect(logged).toEqual([[{ k: 'block.felt', day: DAY, at: expect.any(Number), ids: ['b'], feel: null, src: 'ritual' }]])
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual(['1 blok wrócił do domyślnej oceny'])
  })

  it('„Wszystkie domyślnie” nieaktywne, gdy żaden blok nie ma własnej oceny (stara ocena kategorii to nie własna)', async () => {
    view = { ...view, feel: { day: null, items: [block('a', 'analiza', at(8, 30), at(10), null, 'heavier'), block('c', 'inne', at(13), at(15, 10))] } }
    await mount()
    await click(el('ritual-feel-unfold')!)
    expect((el('ritual-feel-all-usual') as HTMLButtonElement).disabled).toBe(true)
  })

  it('telefon: „domyślnie” i „Wszystkie domyślnie” też', async () => {
    await mount(true)
    expect(el('ritual-feel-day-default')).not.toBeNull()
    await click(el('ritual-feel-unfold')!)
    expect(el('ritual-feel-item-default', row('a'))).not.toBeNull()
    expect((el('ritual-feel-all-usual') as HTMLButtonElement).disabled).toBe(false)
  })
})
