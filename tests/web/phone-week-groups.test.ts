// @vitest-environment jsdom
/**
 * D1020–D1023, D1025 (telefon, „3 dni” i „Tydzień”): bloki równoległe w kolumnach. „3 dni”: grupa, której wiersze się mieszczą (`groupFits`), to jeden kafelek grupy
 * z nagłówkiem „N naraz · od–do” i wierszem na blok (z przodu, potem po starcie); grupa, która się nie mieści – kafelek bloku z przodu zwężony o pasek z liczbą,
 * dotknięcie paska otwiera arkusz „Równolegle z „…””. „Tydzień”: kafelek bloku z przodu na całą szerokość i „+N” w rogu, dotknięcie – ten sam arkusz.
 * Wiersz działa jak kafelek (dotknięcie – panel, przytrzymanie – chwyt, puszczone – menu); „Na pierwszy plan” tylko dla bloku w tle i tylko w dzisiejszej kolumnie.
 * Komputer – pasy bez zmian.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import { CompactContext } from '@renderer/components/compact'
import { DayGrid } from '@renderer/features/week/DayGrid'
import { THREE_DAYS_PPM, WEEK_PPM } from '@renderer/features/week/weekLayout'
import { columnGroups, groupDraw, rowState, runsBehind } from '@renderer/features/week/weekGroups'
import { installEscape } from '@renderer/lib/escape'
import { HOLD_MS } from '@renderer/lib/usePressGesture'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const TODAY = '2026-11-18'
const DATES = ['2026-11-17', TODAY, '2026-11-19']
const named = (name: string) => ({ categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', name, origin: 'user' as const, sourceId: null })
const block = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named: named(id.toUpperCase()), categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, ...o })
const day = (date: string, blocks: HorizonBlock[]): HorizonDay => ({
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
  budget: null
})

let root: Root | null = null
let host: HTMLElement | null = null
let offEsc: () => void = () => undefined
const capture = ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture'] as const
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.useFakeTimers()
  offEsc = installEscape()
  for (const name of capture) Object.defineProperty(Element.prototype, name, { value: name === 'hasPointerCapture' ? () => false : () => undefined, configurable: true, writable: true })
  Element.prototype.scrollIntoView = () => undefined
  useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
  useUi.setState({ page: 'week', day: null, pick: null, toasts: [] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  offEsc()
  for (const name of capture) Reflect.deleteProperty(Element.prototype, name)
  vi.restoreAllMocks()
  vi.useRealTimers()
  useData.setState({ view: null })
})

/** One block (`blocks`) of every column of the days given – the group is on the day `on`. */
function mount(mode: 'week' | '3days', blocks: HorizonBlock[], on = TODAY, compact = true): void {
  const ppm = mode === 'week' ? WEEK_PPM : THREE_DAYS_PPM
  const days = DATES.map((d) => day(d, d === on ? blocks : []))
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(DayGrid, { days, from: 360, to: 1320, ppm, mode, openCard: null, onCardOpened: () => undefined }))))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const tile = (id: string, date = TODAY) => q(`week-block-${date}-${id}`)
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
function touch(target: EventTarget, type: string, x = 20, y = 30, pointerId = 1): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1 })
  Object.defineProperties(e, { pointerId: { value: pointerId }, pointerType: { value: 'touch' } })
  act(() => void target.dispatchEvent(e))
}
const hold = () => act(() => void vi.advanceTimersByTime(HOLD_MS))
const top = (el: HTMLElement) => parseFloat(el.style.top)

/** 09:00–12:30 „W” in the background, 09:20–10:40 „Q” (the earliest in front), 09:40–10:30 „P”: 210 min – 252 px at 1.2 px a minute, three rows need 158 px. */
const trio = () => [block('w', 540, 750, { background: true }), block('q', 560, 640), block('p', 580, 630)]
/** Two blocks over 60 min (72 px at 1.2): two rows need 112 px – the rows do not fit. */
const pair = () => [block('a', 600, 660), block('b', 610, 650)]

describe('„3 dni” na telefonie – grupa, której wiersze się mieszczą (D1020, D1023)', () => {
  it('jeden kafelek grupy z nagłówkiem „N naraz · od–do” i wiersz na blok: z przodu pierwszy, potem po starcie', () => {
    mount('3days', trio())
    expect(q(`week-group-head-${TODAY}-q`)!.textContent).toBe('3 naraz · 09:00–12:30')
    const rows = ['q', 'w', 'p'].map((id) => tile(id)!)
    expect(rows.every((r) => r != null)).toBe(true)
    expect(top(rows[0]!)).toBeLessThan(top(rows[1]!))
    expect(top(rows[1]!)).toBeLessThan(top(rows[2]!))
    // The rows stand one under another inside the group tile, never side by side (no lane of 1/3).
    expect(rows.every((r) => r.style.width.includes('100%') && !r.style.width.includes('33'))).toBe(true)
    expect(q(`week-group-strip-${TODAY}-q`)).toBeNull()
    expect(q(`week-group-badge-${TODAY}-q`)).toBeNull()
  })
  it('wiersz: nazwa i mały napis „z przodu” / „w tle” (blok, który nie jest ani przodem, ani w tle – bez napisu), pasek mini-osi', () => {
    mount('3days', trio())
    expect(tile('q')!.textContent).toContain('Q')
    expect(tile('q')!.textContent).toContain('z przodu')
    expect(tile('w')!.textContent).toContain('w tle')
    expect(tile('p')!.textContent).not.toMatch(/z przodu|w tle/)
    expect(tile('q')!.querySelector('[data-testid="week-row-bar"]')).not.toBeNull()
  })
  it('dotknięcie wiersza – panel tego bloku, jak kafelek', () => {
    mount('3days', trio())
    click(tile('p')!)
    expect(useUi.getState().pick).toMatchObject({ kind: 'block', id: 'p', date: TODAY })
    expect(useUi.getState().page).toBe('today')
  })
  it('przytrzymanie wiersza – chwyt tego bloku, puszczony bez ruchu – menu bloku', () => {
    mount('3days', [block('w', 540, 750, { background: true }), block('q', 560, 640, { movable: true }), block('p', 580, 630, { movable: true })])
    const row = tile('p')!
    touch(row, 'pointerdown')
    hold()
    expect(row.getAttribute('data-held')).toBe('true')
    touch(row, 'pointerup')
    expect(row.getAttribute('data-held')).toBeNull()
    expect(q('block-menu')).not.toBeNull()
  })
  it('„Na pierwszy plan” w wierszu tylko przy bloku z grupy, który biegnie w tle – i tylko w dzisiejszej kolumnie', () => {
    const running = [block('q', 560, 700, { state: 'running' }), block('p', 580, 690, { state: 'running' }), block('w', 540, 750, { state: 'planned', background: true })]
    mount('3days', running)
    expect(q(`week-row-front-${TODAY}-p`)).not.toBeNull()
    expect(q(`week-row-front-${TODAY}-q`)).toBeNull()
    expect(q(`week-row-front-${TODAY}-w`)).toBeNull()
    act(() => root?.unmount())
    host?.remove()
    mount('3days', running, DATES[2]!)
    expect(q(`week-row-front-${DATES[2]}-p`)).toBeNull()
  })
  it('„Na pierwszy plan” – `timer({ a: front })`, odświeżenie danych po zapisie', async () => {
    const timer = vi.fn(async () => ({ ok: true, why: null, confirm: null }))
    ;(window as unknown as { rd: unknown }).rd = { timer }
    mount('3days', [block('q', 560, 700, { state: 'running' }), block('p', 580, 690, { state: 'running' }), block('w', 540, 750, { background: true })])
    await act(async () => q(`week-row-front-${TODAY}-p`)!.click())
    expect(timer).toHaveBeenCalledWith({ a: 'front', block: 'p' })
  })
})

describe('„3 dni” na telefonie – grupa, której wiersze się nie mieszczą (D1020)', () => {
  it('kafelek bloku z przodu zwężony o pasek (36 px + odstęp) z liczbą i odcinkami; pozostałe bloki bez kafelków', () => {
    mount('3days', pair())
    const strip = q(`week-group-strip-${TODAY}-a`)!
    expect(strip.textContent).toBe('+1')
    expect(strip.style.width).toBe('36px')
    expect(strip.querySelectorAll('[data-testid="week-strip-segment"]')).toHaveLength(1)
    expect(tile('a')!.style.width).toBe('calc(100% - 40px)')
    expect(tile('b')).toBeNull()
    expect(q(`week-group-head-${TODAY}-a`)).toBeNull()
  })
  it('dotknięcie paska – arkusz „Równolegle z „A””, wiersze: A (z przodu), B', () => {
    mount('3days', pair())
    click(q(`week-group-strip-${TODAY}-a`)!)
    const sheet = q('parallel-sheet')!
    expect(sheet.textContent).toContain('Równolegle z „A”')
    expect(q('parallel-row-a')!.getAttribute('data-state')).toBe('front')
    expect(q('parallel-row-b')).not.toBeNull()
  })
  it('dotknięcie wiersza arkusza – panel bloku i zamknięcie arkusza', () => {
    mount('3days', pair())
    click(q(`week-group-strip-${TODAY}-a`)!)
    click(q('parallel-row-b')!)
    expect(useUi.getState().pick).toMatchObject({ kind: 'block', id: 'b', date: TODAY })
    expect(q('parallel-sheet')).toBeNull()
  })
  it('wiersz arkusza ma „Na pierwszy plan” tylko dla biegnącego w tle', () => {
    mount('3days', [block('a', 600, 660, { state: 'running' }), block('b', 610, 650, { state: 'running' })])
    click(q(`week-group-strip-${TODAY}-a`)!)
    expect(q('parallel-front-b')).not.toBeNull()
    expect(q('parallel-front-a')).toBeNull()
  })
})

describe('„Tydzień” na telefonie (D1021)', () => {
  it('kafelek bloku z przodu na całą szerokość kolumny, „+N” w rogu; pozostałe bloki bez kafelków', () => {
    mount('week', trio())
    expect(tile('q')!.style.width).toBe('calc(100% - 2px)')
    const badge = q(`week-group-badge-${TODAY}-q`)!
    expect(badge.textContent).toBe('+2')
    expect(badge.hasAttribute('data-hit')).toBe(true)
    expect(parseFloat(badge.style.height)).toBeGreaterThanOrEqual(18)
    expect(tile('w')).toBeNull()
    expect(tile('p')).toBeNull()
    expect(q(`week-group-strip-${TODAY}-q`)).toBeNull()
  })
  it('dotknięcie „+N” – arkusz z wierszami wszystkich bloków; dotknięcie kafelka – panel jak dotąd', () => {
    mount('week', trio())
    click(q(`week-group-badge-${TODAY}-q`)!)
    expect(q('parallel-sheet')!.textContent).toContain('Równolegle z „Q”')
    expect(['q', 'w', 'p'].every((id) => q(`parallel-row-${id}`) != null)).toBe(true)
    click(q('parallel-sheet')!.querySelector('button[aria-label="Zamknij"]')!)
    expect(q('parallel-sheet')).toBeNull()
    click(tile('q')!)
    expect(useUi.getState().pick).toMatchObject({ kind: 'block', id: 'q', date: TODAY })
  })
})

describe('komputer – pasy bez zmian', () => {
  it('bez paska, znaczka i kafelka grupy; oba bloki jako pasy', () => {
    mount('3days', pair(), TODAY, false)
    expect(q(`week-group-strip-${TODAY}-a`)).toBeNull()
    expect(q(`week-group-badge-${TODAY}-a`)).toBeNull()
    expect(q(`week-group-head-${TODAY}-a`)).toBeNull()
    expect(tile('a')!.style.width).toBe('calc(50% - 2px)')
    expect(tile('b')!.style.width).toBe('calc(50% - 2px)')
  })
  it('„Tydzień” komputera: oba pasy', () => {
    mount('week', pair(), TODAY, false)
    expect(q(`week-group-badge-${TODAY}-a`)).toBeNull()
    expect(tile('b')).not.toBeNull()
  })
})

describe('weekGroups – logika', () => {
  it('sposób rysowania: „Tydzień” – znaczek zawsze, „3 dni” – wiersze albo pasek', () => {
    expect(groupDraw({ fits: true }, 'week')).toBe('badge')
    expect(groupDraw({ fits: true }, '3days')).toBe('rows')
    expect(groupDraw({ fits: false }, '3days')).toBe('strip')
  })
  it('grupy kolumny tylko na telefonie', () => {
    expect(columnGroups(pair(), THREE_DAYS_PPM, false).groups).toHaveLength(0)
    expect(columnGroups(pair(), THREE_DAYS_PPM, true).groups).toHaveLength(1)
  })
  it('napis wiersza i blok w tle grupy', () => {
    const g = { front: 'a', frontLabel: true }
    expect(rowState(g, { id: 'a', background: false })).toBe('front')
    expect(rowState(g, { id: 'b', background: true })).toBe('background')
    expect(rowState(g, { id: 'c', background: false })).toBeNull()
    expect(runsBehind(g, { id: 'b', state: 'running', background: false }, { state: 'running' })).toBe(true)
    expect(runsBehind(g, { id: 'a', state: 'running', background: false }, { state: 'running' })).toBe(false)
    expect(runsBehind(g, { id: 'b', state: 'running', background: true }, { state: 'running' })).toBe(false)
    expect(runsBehind(g, { id: 'b', state: 'running', background: false }, { state: 'planned' })).toBe(false)
  })
})
