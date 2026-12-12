// @vitest-environment jsdom
/**
 * Pasy energii B+ nad osią „Dziś” (D1031, T5710–T5719): liczby z `dayCourse` (ta sama krzywa co pasy przy osi), ochra na rezerwie albo niżej, okienko
 * „<pula> – przebieg dnia” (najechanie i klik na komputerze, Enter/Spacja, Esc, wyjście myszy; telefon: dotknięcie, drugie dotknięcie, dotknięcie obok),
 * kursor osi (`axisCursor.ts`: minuta albo koniec bloku pod wskaźnikiem, przytrzymany blok telefonu) – znacznik i „o 17:30: 15” w każdym pasie, linia
 * „Kursor na osi: …”, przerywana linia na osi; telefon (D1036, T5726): przytrzymany blok przy pasach poza ekranem – wiersz stanu pul nad osią.
 */
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { courseAt, dayCourse, type DayCourse } from '@shared/engine/dayCourse'
import { computeEnergy } from '@shared/engine/energy'
import { POOLS, type Costs } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { CompactContext } from '@renderer/components/compact'
import { dayAxis } from '@renderer/features/plan/dayItems'
import { axisMomentOf, setAxisCursor, useAxisCursor } from '@renderer/features/today/axisCursor'
import { AxisCursorLine, BAND_NAME, bandHead, COURSE_FOOT, cursorWords, EnergyBands, tipRows } from '@renderer/features/today/EnergyBands'
import { HELD_ROW_PX, HeldPoolsRow, heldRowPlace } from '@renderer/features/today/HeldPoolsRow'
import { installEscape, onEscapeLayer } from '@renderer/lib/escape'
import type { DayModel } from '@renderer/store/day'
import { block, lm, Scenario } from '../unit/engine/dsl'

const DATE = '2026-12-11'
const FULL: Record<'head' | 'emotions' | 'senses' | 'body', [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const own = (b: PlanBlock, costs: Costs): PlanBlock => ({ ...b, costs })
const PLAN = [
  own(block({ id: 'raport', cat: 'inne', at: '09:00', min: 180, origin: 'user' }), { head: 30, emotions: 5, senses: 20, body: 0 }),
  own(block({ id: 'mail', cat: 'inne', at: '12:30', min: 30, origin: 'user' }), { head: 6, emotions: 8, senses: 4, body: 0 }),
  own(block({ id: 'przeglad', cat: 'inne', at: '13:30', min: 90, origin: 'user' }), { head: 14, emotions: 0, senses: 10, body: 1 }),
  own(block({ id: 'sesja', cat: 'inne', at: '15:30', min: 120, fixed: true, origin: 'user' }), { head: 10, emotions: 4, senses: 55, body: 0 })
]

/** „Dziś” as `TodayPage` counts it – the axis and the course from the same model. */
function page(t?: number, today = DATE) {
  const s = new Scenario({ date: DATE, plan: PLAN, wake: '07:00', settings: { transitionBufferMin: 0 } }).checkin('08:20', FULL).ran('raport', '09:00', '12:00').start('przeglad', '13:30')
  const at = t ?? s.at('14:20')
  const ctx = s.contextAt(at)
  const state = computeDay(ctx)
  const model = { date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel
  const now = today === DATE ? at : null
  const axis = dayAxis(model, { rd: rdFrom({}), settings: s.settings, routines: [], requests: [] }, now, today)
  return { axis, course: dayCourse({ day: model, track: axis.energy, now, today })! }
}

const ITEMS = [{ id: 'sesja', endMin: lm('17:30'), title: 'Sesja NY' }]

let root: Root | null = null
let host: HTMLElement | null = null
let offEsc: () => void = () => undefined
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  offEsc = installEscape()
  useAxisCursor.setState({ at: null })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  offEsc()
  useAxisCursor.setState({ at: null })
})

function mount(node: ReactNode, compact = false): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
}
const bands = (course: DayCourse, compact = false) => mount(createElement(EnergyBands, { course, items: ITEMS }), compact)
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
/** The words as read – `whole` keeps a clock with its word by no-break spaces and joiners. */
const text = (id: string) => (q(id)!.textContent ?? '').replace(/ /g, ' ').replace(/⁠/g, '')
const mouse = (el: Element, type: string, init: MouseEventInit = {}) => act(() => void el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init })))
const click = (el: Element, detail = 1) => mouse(el, 'click', { detail })
const key = (k: string) => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })))
/** React's `onMouseLeave` listens to `mouseout` with the target left for one outside it. */
const leave = (el: Element) => mouse(el, 'mouseout', { relatedTarget: document.body })
const enter = (el: Element) => mouse(el, 'mouseover', { relatedTarget: document.body })
/** The mouse brought over `el` – its entry and a move (T5851: the move opens the hint). */
const hover = (el: Element) => {
  enter(el)
  mouse(el, 'mousemove')
}
const outside = () => {
  const e = new MouseEvent('pointerdown', { bubbles: true, cancelable: true })
  act(() => void document.body.dispatchEvent(e))
}

describe('pasy B+ – liczby z przebiegu dnia', () => {
  it('„Głowa 51”: liczba i słupek = stan teraz, znaczniki i podpis „po pracy” / koniec dnia z `dayCourse`', () => {
    const { course } = page()
    bands(course)
    for (const p of POOLS) {
      const pc = course.pools[p]
      expect(text(`band-${p}-head`)).toBe(`${BAND_NAME[p]} ${pc.now!.value}`)
      expect(q(`band-${p}-bar`)!.dataset.value).toBe(String(pc.now!.value))
      // T5853: the name a reader hears – the button's own words (no `aria-label` over them), „– przebieg dnia” as hidden words at the end.
      expect(q(`band-${p}`)!.getAttribute('aria-label')).toBeNull()
      expect(q(`band-${p}`)!.querySelector('.sr-only:last-child')!.textContent).toBe(' – przebieg dnia')
      if (pc.dayEnd) {
        expect(q(`band-${p}-end`)!.textContent).toContain(String(pc.dayEnd.value))
        expect(q(`band-${p}-end-mark`)!.style.left).toBe(`${pc.dayEnd.value}%`)
      }
      if (pc.afterWork) expect(text(`band-${p}-after`)).toBe(`po pracy ${pc.afterWork.value}`)
      else expect(q(`band-${p}-after`)).toBeNull()
    }
    expect(q('energy-bands')!.dataset.when).toBe('today')
  })

  it('na rezerwie albo niżej – ochra (D689: dokładna wartość), nad nią – kolor tekstu', () => {
    const { course } = page()
    bands(course)
    let lows = 0
    for (const p of POOLS) {
      const end = course.pools[p].dayEnd!
      const el = q(`band-${p}-end`)!
      expect(el.dataset.low).toBe(end.low ? 'true' : undefined)
      expect(el.querySelector('b')!.className).toContain(end.low ? 'text-warn' : 'text-fg')
      if (end.low) lows++
    }
    // The session (55 for the senses) takes them to the reserve – the fixture has a pool in ochre.
    expect(lows).toBeGreaterThan(0)
    expect(course.lowest).toMatchObject({ pool: 'senses', at: lm('17:30'), low: true })
  })

  it('dzień miniony – stan na koniec dnia („było”); przyszły – z przyjętego check-inu na początku wykresu', () => {
    const { course } = page()
    const past = { ...course, when: 'past' as const, now: null }
    expect(bandHead(past, 'head')).toEqual(course.pools.head.dayEnd)
    const future = { ...course, when: 'future' as const, now: null }
    expect(bandHead(future, 'head')!.at).toBe(course.from)
  })

  it('wiersze okienka: check-in, 12:00, teraz, najniższa, koniec dnia – po czasie, słowa „było / teraz / prognoza”, „rezerwa”', () => {
    const { course } = page()
    const rows = tipRows(course, 'senses')
    expect(rows.map((r) => r.at)).toEqual([...rows.map((r) => r.at)].sort((a, b) => a - b))
    expect(rows[0]!.words).toEqual(['było', 'check-in'])
    const now = rows.find((r) => r.now)!
    expect(now.at).toBe(course.now)
    expect(now.words[0]).toBe('teraz')
    const min = rows.find((r) => r.at === lm('17:30'))!
    // The session ends the work at 17:30 too – one row with both words.
    expect(min.words).toEqual(['prognoza', 'najniższa', 'koniec pracy', 'rezerwa'])
    expect(min.value).toBe(course.pools.senses.min!.value)
  })
})

describe('okienko „przebieg dnia”', () => {
  it('komputer: najechanie otwiera, wyjście myszy zamyka; aria-expanded i aria-controls', () => {
    bands(page().course)
    const head = q('band-head')!
    expect(q('band-tip')).toBeNull()
    expect(head.getAttribute('aria-expanded')).toBe('false')
    hover(head)
    const tip = q('band-tip')!
    expect(tip.dataset.pool).toBe('head')
    expect(tip.getAttribute('role')).toBe('tooltip')
    expect(head.getAttribute('aria-expanded')).toBe('true')
    expect(head.getAttribute('aria-controls')).toBe(tip.id)
    expect(q('band-tip-title')!.textContent).toBe('Głowa – przebieg dnia')
    expect(q('band-tip-foot')!.textContent).toBe(COURSE_FOOT)
    for (const part of ['band-tip-chart', 'band-tip-past', 'band-tip-forecast', 'band-tip-now', 'band-tip-reserve', 'band-tip-min']) expect(q(part), part).not.toBeNull()
    leave(head.parentElement!.parentElement!)
    expect(q('band-tip')).toBeNull()
  })

  it('komputer: klawiatura – Enter (klik bez myszy) otwiera i zamyka, Esc zamyka', () => {
    bands(page().course)
    const senses = q('band-senses')!
    click(senses, 0)
    expect(q('band-tip')!.dataset.pool).toBe('senses')
    click(senses, 0)
    expect(q('band-tip')).toBeNull()
    click(senses, 0)
    key('Escape')
    expect(q('band-tip')).toBeNull()
  })

  it('telefon: dotknięcie otwiera, drugie zamyka, dotknięcie obok zamyka; najechanie nic nie otwiera', () => {
    bands(page().course, true)
    const body = q('band-body')!
    enter(body)
    expect(q('band-tip')).toBeNull()
    click(body)
    expect(q('band-tip')!.dataset.pool).toBe('body')
    expect(q('band-tip')!.textContent).toContain('dotknij, by zamknąć')
    click(body)
    expect(q('band-tip')).toBeNull()
    click(body)
    outside()
    expect(q('band-tip')).toBeNull()
    click(body)
    key('Escape')
    expect(q('band-tip')).toBeNull()
  })
})

describe('okienko i pasy – poprawki po przeglądzie 6a (T5850–T5857)', () => {
  it('komputer: samo wejście wskaźnika (treść przesunięta pod nieruchomą mysz – fokus, przewinięcie) nie otwiera okienka; ruch myszy – tak (T5851)', () => {
    bands(page().course)
    const head = q('band-head')!
    enter(head)
    expect(q('band-tip')).toBeNull()
    // Esc nie ma czego zamknąć w pasach – idzie dalej (panel bloku pod nim, UX-PC-17).
    let below = 0
    const off = onEscapeLayer(() => below++)
    key('Escape')
    expect(below).toBe(1)
    off()
    mouse(head, 'mousemove')
    expect(q('band-tip')!.dataset.pool).toBe('head')
  })

  it('otwarte okienko opisuje przycisk paska (aria-describedby), zamknięte – nie (T5853)', () => {
    bands(page().course)
    const head = q('band-head')!
    expect(head.getAttribute('aria-describedby')).toBeNull()
    hover(head)
    expect(head.getAttribute('aria-describedby')).toBe(q('band-tip')!.id)
  })

  it('telefon: dotknięcie samego okienka („dotknij, by zamknąć”) zamyka je (T5855); komputer – klik w okienko go nie zamyka', () => {
    bands(page().course, true)
    click(q('band-head')!)
    click(q('band-tip-title')!)
    expect(q('band-tip')).toBeNull()
    act(() => root!.unmount())
    host!.remove()
    bands(page().course)
    hover(q('band-head')!)
    click(q('band-tip-title')!)
    expect(q('band-tip')).not.toBeNull()
  })

  it('wiersz „teraz” w tabelce – kolor tekstu i 600, bez przygaszenia; pozostałe przygaszone (T5857)', () => {
    const { course } = page()
    bands(course)
    hover(q('band-senses')!)
    const rows = tipRows(course, 'senses')
    for (const r of rows) {
      const cls = q(`band-tip-words-${r.at}`)!.className.split(' ')
      if (r.now) {
        expect(cls).toContain('text-fg')
        expect(cls).not.toContain('text-muted')
      } else expect(cls).toEqual(['text-muted'])
    }
  })

  it('tło wykresu w okienku – token dymku (`fill-panel`, przyciemniany jasnością), nie surowy kolor (T5856)', () => {
    bands(page().course)
    hover(q('band-head')!)
    const ground = q('band-tip-chart')!.querySelector('rect')!
    expect(ground.getAttribute('fill')).toBeNull()
    expect(ground.getAttribute('class')).toBe('fill-panel')
  })

  it('„o 17:30: N” niemieszczące się obok nazwy (130 %, wąski telefon) – sama wartość, godzina dla czytnika; mieszczące się – całe (T5854)', () => {
    const { course } = page()
    const sw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth')
    const cw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
    let tight = true
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      get(this: HTMLElement) {
        return this.dataset.testid === 'band-head-row' && tight ? 170 : 100
      }
    })
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 150 })
    try {
      bands(course, true)
      act(() => setAxisCursor({ minute: lm('17:30'), blockId: 'sesja', held: true }))
      const v = courseAt(course, lm('17:30'))!
      const at = q('band-head-at')!
      expect(at.dataset.short).toBe('true')
      expect(at.querySelector('.sr-only')!.textContent).toBe('o 17:30: ')
      expect(at.querySelector('b')!.textContent).toBe(String(v.head.value))
      // Inne pasy się mieszczą – całe.
      expect(q('band-emotions-at')!.dataset.short).toBeUndefined()
      expect(q('band-emotions-at')!.querySelector('.sr-only')).toBeNull()
      // Nowa chwila – mierzone od nowa całymi słowami.
      tight = false
      act(() => setAxisCursor({ minute: lm('11:00'), blockId: null }))
      expect(q('band-head-at')!.dataset.short).toBeUndefined()
      expect(text('band-head-at')).toBe(`o 11:00: ${courseAt(course, lm('11:00'))!.head.value}`)
    } finally {
      for (const [name, was] of [['scrollWidth', sw], ['clientWidth', cw]] as const) {
        if (was) Object.defineProperty(HTMLElement.prototype, name, was)
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name]
      }
    }
  })

  it('komputer: przyklejone pasy podają przewijanemu dniu swoją wysokość (`--sticky-head`); telefon – nie; zdjęte – znika (T5850)', () => {
    const oh = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.dataset.testid === 'energy-bands' ? 138 : 0
      }
    })
    try {
      const day = (compact: boolean) => {
        host = document.createElement('div')
        host.style.overflowY = 'auto'
        document.body.append(host)
        root = createRoot(host)
        act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement('div', null, createElement(EnergyBands, { course: page().course, items: ITEMS })))))
        return host
      }
      const box = day(false)
      expect(box.style.getPropertyValue('--sticky-head')).toBe('138px')
      act(() => root!.unmount())
      expect(box.style.getPropertyValue('--sticky-head')).toBe('')
      box.remove()
      expect(day(true).style.getPropertyValue('--sticky-head')).toBe('')
    } finally {
      if (oh) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', oh)
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetHeight
    }
  })
})

describe('kursor osi (T5715–T5718)', () => {
  it('pusty kawałek osi – minuta pod myszą: znacznik i „o 17:30: N” w każdym pasie, linia „Kursor na osi: o 17:30 · prognoza”', () => {
    const { course } = page()
    bands(course)
    expect(q('bands-cursor')).toBeNull()
    expect(q('band-senses-cursor')).toBeNull()
    act(() => setAxisCursor({ minute: lm('17:30'), blockId: null }))
    const at = courseAt(course, lm('17:30'))!
    for (const p of POOLS) {
      expect(text(`band-${p}-at`)).toBe(`o 17:30: ${at[p].value}`)
      expect(q(`band-${p}-cursor`)!.style.left).toBe(`${at[p].value}%`)
    }
    expect(q('band-senses-at')!.className).toContain('text-warn')
    expect(text('bands-cursor')).toBe('Kursor na osi: o 17:30 · prognoza')
    act(() => setAxisCursor(null))
    expect(q('bands-cursor')).toBeNull()
    expect(q('band-head-at')).toBeNull()
  })

  it('blok pod myszą – jego koniec (makieta: „Sesja NY · koniec o 17:30”); minuta przed teraz – „było”', () => {
    const { course } = page()
    bands(course)
    act(() => setAxisCursor({ minute: lm('16:05'), blockId: 'sesja' }))
    expect(text('bands-cursor')).toBe('Kursor na osi: Sesja NY · koniec o 17:30 · prognoza')
    expect(text('band-head-at')).toBe(`o 17:30: ${courseAt(course, lm('17:30'))!.head.value}`)
    act(() => setAxisCursor({ minute: lm('11:00'), blockId: null }))
    expect(text('bands-cursor')).toBe('Kursor na osi: o 11:00 · było')
  })

  it('telefon: przytrzymany blok – „Przytrzymany blok: …” nad pasami, wartości na jego koniec', () => {
    const { course } = page()
    bands(course, true)
    act(() => setAxisCursor({ minute: lm('17:30'), blockId: 'sesja', held: true }))
    expect(text('bands-cursor')).toBe('Przytrzymany blok: Sesja NY · koniec o 17:30 · prognoza')
    expect(text('band-emotions-at')).toBe(`o 17:30: ${courseAt(course, lm('17:30'))!.emotions.value}`)
  })

  it('`axisMomentOf`: blok – koniec z osi i nazwa; pusty – minuta; blok już nie na osi i przytrzymanie bez bloku – nic', () => {
    expect(axisMomentOf(null, ITEMS)).toBeNull()
    expect(axisMomentOf({ minute: 600, blockId: null }, ITEMS)).toEqual({ minute: 600, title: null, held: false })
    expect(axisMomentOf({ minute: 990, blockId: 'sesja' }, ITEMS)).toEqual({ minute: lm('17:30'), title: 'Sesja NY', held: false })
    expect(axisMomentOf({ minute: 990, blockId: 'sesja', held: true }, ITEMS)).toEqual({ minute: lm('17:30'), title: 'Sesja NY', held: true })
    expect(axisMomentOf({ minute: 990, blockId: 'gone' }, ITEMS)).toBeNull()
    expect(axisMomentOf({ minute: 990, blockId: null, held: true }, ITEMS)).toBeNull()
  })

  it('`setAxisCursor` – ta sama minuta i blok niczego nie zmieniają (ruch w tych samych 5 min nie renderuje)', () => {
    act(() => setAxisCursor({ minute: 600, blockId: null }))
    const was = useAxisCursor.getState().at
    act(() => setAxisCursor({ minute: 600, blockId: null }))
    expect(useAxisCursor.getState().at).toBe(was)
    act(() => setAxisCursor({ minute: 605, blockId: null }))
    expect(useAxisCursor.getState().at).not.toBe(was)
  })

  it('`cursorWords` bez wartości (minuta poza wykresem) – bez „było / prognoza”', () => {
    expect(cursorWords({ minute: 300, title: null, held: false }, null)).toEqual({ lead: 'Kursor na osi', title: null, at: 'o 05:00', when: null })
  })

  it('przerywana linia na osi – tam, gdzie kursor (koniec bloku), z godziną; bez kursora – nic', () => {
    mount(createElement('div', { style: { position: 'relative' } }, createElement(AxisCursorLine, { y: (m: number) => m - 360, items: ITEMS })))
    expect(q('axis-cursor')).toBeNull()
    act(() => setAxisCursor({ minute: 1000, blockId: 'sesja' }))
    const line = q('axis-cursor')!
    expect(line.dataset.minute).toBe(String(lm('17:30')))
    expect(line.style.top).toBe(`${lm('17:30') - 360}px`)
    expect(line.className).toContain('pointer-events-none')
    expect(line.textContent).toBe('17:30')
  })
})

/** A rect of the given top and bottom (jsdom lays nothing out). */
const placeAt = (el: HTMLElement, top: number, bottom: number) => {
  el.getBoundingClientRect = () => ({ top, bottom, left: 0, right: 390, width: 390, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect
  return el
}

describe('telefon: przytrzymany blok przy pasach poza ekranem – wiersz stanu pul nad osią (D1036, T5726)', () => {
  const VIEW = { top: 100, bottom: 700 }
  /** The scrolled day (100–700) with the held tile, and the bands where `bandsAt` puts them (null – not drawn: the top put away). */
  function row(course: DayCourse, bandsAt: [number, number] | null, tileAt: [number, number] = [400, 480]) {
    const view = placeAt(document.createElement('div'), VIEW.top, VIEW.bottom)
    const tile = placeAt(document.createElement('div'), ...tileAt)
    tile.dataset.tileId = 'sesja'
    view.append(tile)
    document.body.append(view)
    const bandsEl = bandsAt ? placeAt(document.createElement('div'), ...bandsAt) : null
    mount(createElement(HeldPoolsRow, { course, items: ITEMS, view: { current: view }, bands: { current: bandsEl } }), true)
  }
  const hold = () => act(() => setAxisCursor({ minute: lm('17:30'), blockId: 'sesja', held: true }))

  it('`heldRowPlace`: pasy całe na ekranie – nic; poza nim albo nienarysowane – u góry osi; przytrzymany kafelek pod górnym wierszem – na dole', () => {
    expect(heldRowPlace(VIEW, { top: 120, bottom: 220 }, { top: 400, bottom: 480 })).toBeNull()
    expect(heldRowPlace(VIEW, { top: 20, bottom: 120 }, { top: 400, bottom: 480 })).toBe('top')
    expect(heldRowPlace(VIEW, { top: -300, bottom: -200 }, { top: 400, bottom: 480 })).toBe('top')
    expect(heldRowPlace(VIEW, null, { top: 400, bottom: 480 })).toBe('top')
    expect(heldRowPlace(VIEW, null, { top: 110, bottom: 200 })).toBe('bottom')
    expect(heldRowPlace(VIEW, null, { top: 100 + HELD_ROW_PX - 1, bottom: 200 })).toBe('bottom')
    expect(heldRowPlace(VIEW, null, { top: 100 + HELD_ROW_PX, bottom: 200 })).toBe('top')
    // A tile over the whole screen – the row at the top, as it is anyway.
    expect(heldRowPlace(VIEW, null, { top: 50, bottom: 750 })).toBe('top')
  })

  it('góra schowana (pasów nie ma): „koniec 17:30: Głowa 35 · Emocje 81 · Bodźce 15 · Ciało 83” – wartości na koniec bloku, ochra na rezerwie, bez dotyku', () => {
    const { course } = page()
    row(course, null)
    expect(q('held-pools-row')).toBeNull()
    hold()
    const r = q('held-pools-row')!
    const v = courseAt(course, lm('17:30'))!
    expect(text('held-pools-row')).toBe(`koniec 17:30: Głowa ${v.head.value} · Emocje ${v.emotions.value} · Bodźce ${v.senses.value} · Ciało ${v.body.value}`)
    // This day's „Bodźce” end the session at the reserve or below (ochre), „Głowa” above it.
    expect(v.senses.low).toBe(true)
    expect(v.head.low).toBe(false)
    for (const p of POOLS) {
      const el = r.querySelector<HTMLElement>(`[data-pool="${p}"]`)!
      expect(el.className).toContain(v[p].low ? 'text-warn' : 'text-fg')
    }
    expect(r.className).toContain('pointer-events-none')
    expect(r.dataset.place).toBe('top')
    // Each „Głowa 35” and the clock with its word stay whole (`whole()` – no-break spaces).
    expect(r.textContent).toContain('Głowa ')
    act(() => setAxisCursor(null))
    expect(q('held-pools-row')).toBeNull()
  })

  it('pasy całe na ekranie – bez wiersza (ich znaczniki to mówią); przewinięte w górę – wiersz', () => {
    const { course } = page()
    row(course, [120, 220])
    hold()
    expect(q('held-pools-row')).toBeNull()
    act(() => root!.unmount())
    document.body.innerHTML = ''
    useAxisCursor.setState({ at: null })
    row(course, [-200, -100])
    hold()
    expect(q('held-pools-row')).not.toBeNull()
  })

  it('pasy w połowie za górną krawędzią – wiersz (cztery liczby nie są całe widoczne)', () => {
    const { course } = page()
    row(course, [60, 160])
    hold()
    expect(q('held-pools-row')!.dataset.place).toBe('top')
  })

  it('kursor myszy (nie przytrzymanie) – bez wiersza', () => {
    const { course } = page()
    row(course, null)
    act(() => setAxisCursor({ minute: lm('17:30'), blockId: 'sesja' }))
    expect(q('held-pools-row')).toBeNull()
  })

  it('przytrzymany kafelek pod górnym wierszem – wiersz na dole osi (nie zasłania bloku)', () => {
    const { course } = page()
    row(course, null, [110, 300])
    hold()
    expect(q('held-pools-row')!.dataset.place).toBe('bottom')
  })

  it('brak miejsca na nazwy – litery G E B C', () => {
    const { course } = page()
    // jsdom has them on `Element.prototype` (0) – own ones on `HTMLElement.prototype` for this test, removed after it.
    const sw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth')
    const cw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      get(this: HTMLElement) {
        return (this.textContent ?? '').includes('Głowa') ? 420 : 300
      }
    })
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 358 })
    try {
      row(course, null)
      hold()
      const v = courseAt(course, lm('17:30'))!
      expect(text('held-pools-row')).toBe(`koniec 17:30: G ${v.head.value} · E ${v.emotions.value} · B ${v.senses.value} · C ${v.body.value}`)
    } finally {
      for (const [name, was] of [['scrollWidth', sw], ['clientWidth', cw]] as const) {
        if (was) Object.defineProperty(HTMLElement.prototype, name, was)
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name]
      }
    }
  })
})
