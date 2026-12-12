// @vitest-environment jsdom
/**
 * Pasy energii B+ nad osią „Dziś” (D1031, T5710–T5719): liczby z `dayCourse` (ta sama krzywa co pasy przy osi), ochra na rezerwie albo niżej, okienko
 * „<pula> – przebieg dnia” (najechanie i klik na komputerze, Enter/Spacja, Esc, wyjście myszy; telefon: dotknięcie, drugie dotknięcie, dotknięcie obok),
 * kursor osi (`axisCursor.ts`: minuta albo koniec bloku pod wskaźnikiem, przytrzymany blok telefonu) – znacznik i „o 17:30: 15” w każdym pasie, linia
 * „Kursor na osi: …”, przerywana linia na osi.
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
import { installEscape } from '@renderer/lib/escape'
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
      expect(q(`band-${p}`)!.getAttribute('aria-label')).toBe(`${BAND_NAME[p]} ${pc.now!.value} – przebieg dnia`)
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
    enter(head)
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
