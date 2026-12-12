// @vitest-environment jsdom
/**
 * Poprawki po przeglądzie rewampu 6a, grupa G3 – „Tydzień” (P13, P14, P16, P42, P43, P44, P08):
 * ramka kolumny leży we wnętrzu kolumny (overflow-hidden ucina to, co poza nim); przełącznik widoków nie ucina pola dotyku (bez overflow-hidden);
 * kafel nie traci koloru krawędzi po zniknięciu „zakładany” (bez mieszania skrótu z pojedynczymi właściwościami); nagłówek dni nad liniami wnętrza kolumny;
 * plakietka „Zwykły” bez bursztynu; trzymany kafel inny niż zaznaczony; pudełka tekstu bez dziedziczonego nowrap.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { BlockBox, DayGrid, DropBand } from '@renderer/features/week/DayGrid'
import { SEG_GROUP } from '@renderer/features/week/segStyle'
import { WEEK_PPM } from '@renderer/features/week/weekLayout'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import { startLook, useMachine } from '@renderer/store/machine'
import { useUi } from '@renderer/store/ui'

const TODAY = '2026-11-18'
const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
const block = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, ...o })
const day = (date: string, blocks: HorizonBlock[], o: Partial<HorizonDay> = {}): HorizonDay => ({
  date,
  when: date < TODAY ? 'past' : date === TODAY ? 'today' : 'future',
  read: 'full',
  dayType: null,
  templateId: null,
  frozen: false,
  blocks,
  wakeMin: null,
  bedtimeMin: null,
  boundary: null,
  extensionMin: 0,
  regen: null,
  studyMin: 0,
  sessions: { clean: 0, extended: 0, outsidePlan: 0 },
  energy: null,
  budget: null,
  ...o
})
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }

let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  removeEscape = installEscape()
})
afterAll(() => removeEscape?.())
let root: Root | null = null
let host: HTMLElement | null = null
beforeEach(() => {
  useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
  useUi.setState({ page: 'week', day: null, toasts: [] })
  Element.prototype.scrollIntoView = () => undefined
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  vi.restoreAllMocks()
  useData.setState({ view: null })
  useMachine.setState({ prefs: DEFAULT_MACHINE_PREFS })
  startLook()
})
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
const open = () => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
}
const grid = (list: HorizonDay[]) => createElement(DayGrid, { days: list, from: 360, to: 1320, ppm: WEEK_PPM, mode: 'week', openCard: null, onCardOpened: () => undefined })
const tile = (b: HorizonBlock, extra: Record<string, unknown> = {}) => createElement(BlockBox, { block: b, lo: 360, lane: 0, lanes: 1, names, brightness: 1, date: TODAY, attach: 0, ...extra })

const zOf = (el: Element | null): number => Number(/(?:^|\s)(?:[\w-]+:)?z-\[?(\d+)\]?(?:\s|$)/.exec(el?.className ?? '')?.[1])

describe('ramka kolumny (P13)', () => {
  it('nakładka leży we wnętrzu kolumny: bez ujemnego odsunięcia, które overflow-hidden kolumny ucina', async () => {
    open()
    await act(async () => root!.render(grid([day(TODAY, [block('a', 600, 660)])])))
    const edge = q(`week-col-${TODAY}`).querySelector<HTMLElement>('[data-column-edge]')!
    expect(edge.className).not.toMatch(/(^|\s)-inset/)
    expect(edge.className).toMatch(/(^|\s)inset-0(\s|$)/)
  })
})

describe('przełącznik widoków (P14)', () => {
  it('grupa przycisków nie przycina (overflow-hidden ucina pole dotyku i obwódkę fokusu); skrajne przyciski są same zaokrąglone', () => {
    expect(SEG_GROUP).not.toContain('overflow-hidden')
  })
})

describe('kafel bloku – krawędź (P16)', () => {
  it('po zniknięciu „zakładany” kolor górnej, prawej i dolnej krawędzi zostaje w kolorze linii (bez ostrzeżenia Reacta o konflikcie właściwości)', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    open()
    await act(async () => root!.render(tile(block('a', 600, 660, { supposed: true }))))
    const t = q(`week-block-${TODAY}-a`)
    expect(t.getAttribute('style')).toContain('dashed')
    await act(async () => root!.render(tile(block('a', 600, 660))))
    const style = t.getAttribute('style')!
    for (const side of ['top', 'right', 'bottom']) expect(style, side).toMatch(new RegExp(`border-${side}(-color)?: (1px solid )?var\\(--color-line\\)`))
    expect(style).not.toContain('dashed')
    const warned = errors.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('conflicting property'))
    expect(warned).toEqual([])
  })
})

describe('trzymany kafel (P44)', () => {
  const grab = (held: boolean) => ({ down: () => undefined, consumed: () => false, dragging: false, held })
  it('trzymany – przerywany obrys (nie pierścień jak zaznaczony); zaznaczony – pierścień', async () => {
    open()
    await act(async () => root!.render(tile(block('a', 600, 660), { grab: grab(true) })))
    const held = q(`week-block-${TODAY}-a`)
    expect(held.className).toContain('outline-dashed')
    expect(held.className).not.toContain('ring-lamp')
    await act(async () => root!.render(tile(block('a', 600, 660), { grab: grab(false), marked: true })))
    const marked = q(`week-block-${TODAY}-a`)
    expect(marked.className).toContain('ring-lamp')
    expect(marked.className).not.toContain('outline-dashed')
  })
})

describe('warstwy kolumny a przyklejony nagłówek (P42)', () => {
  it('nagłówek dni jest nad ramką kolumny i nad linią „teraz”; oś godzin telefonu – też', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T10:00:00Z') })
    try {
      open()
      await act(async () => root!.render(grid([day(TODAY, [block('a', 600, 660)])])))
      const head = zOf(q('week-head'))
      const edge = zOf(q(`week-col-${TODAY}`).querySelector('[data-column-edge]'))
      const now = zOf(q(`week-now-${TODAY}`))
      const axis = zOf(q('week-body').firstElementChild)
      expect(head).toBeGreaterThan(Math.max(edge, now))
      expect(axis).toBeGreaterThan(Math.max(edge, now))
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('plakietka typu dnia (P43)', () => {
  it('„Zwykły” bez bursztynu – jak komórka dnia zwykłego (panel z linią); inny typ – tło koloru typu', async () => {
    open()
    await act(async () => root!.render(grid([day(TODAY, [], { dayType: 'zwykly' }), day('2026-11-19', [], { dayType: 'weekend' })])))
    const plain = q(`week-type-${TODAY}`)
    expect(plain.style.background).toBe('var(--color-panel)')
    expect(plain.getAttribute('style')).toContain('border-color: var(--color-line)')
    expect(q('week-type-2026-11-19').style.background).not.toBe('var(--color-panel)')
  })
})

describe('pudełka tekstu przy przeciąganiu (P08)', () => {
  it('pasmo upuszczenia nie niesie klasy „num” (jej nowrap dziedziczy cały tekst i kolumna go ucina): powód zawija się w kolumnie', async () => {
    open()
    const range = { startMin: 600, endMin: 660 }
    await act(async () => root!.render(createElement(DropBand, { range, lo: 360, ppm: WEEK_PPM, denied: true, why: 'dzień minął', note: 'Równolegle z „Raport tygodniowy”' })))
    const band = q('week-drop')
    expect(band.className.split(/\s+/)).not.toContain('num')
    expect(band.textContent).toContain('dzień minął')
  })
})
