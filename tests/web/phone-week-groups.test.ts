// @vitest-environment jsdom
/**
 * D1020–D1023, D1025 (telefon, „3 dni” i „Tydzień”): bloki równoległe w kolumnach. „3 dni”: grupa, której wiersze się mieszczą (`groupFits`), to jeden kafelek grupy
 * z nagłówkiem „N naraz · od–do” i wierszem na blok (z przodu, potem po starcie); grupa, która się nie mieści – kafelek bloku z przodu zwężony o pasek z liczbą,
 * dotknięcie paska otwiera arkusz „Równolegle z „…””. „Tydzień”: kafelek bloku z przodu na całą szerokość i „+N” w rogu, dotknięcie – ten sam arkusz.
 * Wiersz działa jak kafelek (dotknięcie – panel, przytrzymanie – chwyt, puszczone – menu); „Na pierwszy plan” tylko dla bloku w tle i tylko w dzisiejszej kolumnie.
 * Komputer – pasy bez zmian.
 */
import { readFileSync } from 'node:fs'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import { CompactContext } from '@renderer/components/compact'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { BlockBox, DayGrid } from '@renderer/features/week/DayGrid'
import { moveWeekBlock } from '@renderer/features/week/weekMove'
import { THREE_DAYS_PPM, WEEK_PPM } from '@renderer/features/week/weekLayout'
import { behindKeyOf, behindSetOf, columnGroups, groupDraw, rowState, rowStates, runsBehind } from '@renderer/features/week/weekGroups'
import { installEscape } from '@renderer/lib/escape'
import { HOLD_MS } from '@renderer/lib/usePressGesture'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'
import { useWidget } from '@renderer/store/widget'
import type { WidgetView } from '@shared/widget'

vi.mock('@renderer/features/week/weekMove', async (orig) => ({ ...(await orig<typeof import('@renderer/features/week/weekMove')>()), moveWeekBlock: vi.fn(), copyDayBlock: vi.fn(), afterMoveWeek: vi.fn(async () => false) }))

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
  vi.mocked(moveWeekBlock).mockReset()
  useWidget.setState({ view: null })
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
  useWidget.setState({ view: null })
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
const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect

/** D1025: the widget view's blocks running behind a group (the bar's `background` with `group`) – the timer's word, not the plan's. */
const behindNow = (...ids: string[]) => useWidget.setState({ view: { background: ids.map((id) => ({ id, name: id.toUpperCase(), endsAt: 0, group: true })) } as unknown as WidgetView })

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
    behindNow('p')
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
    behindNow('p')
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
  it('dotknięcie paska – arkusz „Równolegle z „A””, wiersze: A, B; zwykła kolizja bez „z przodu” (T5611)', () => {
    mount('3days', pair())
    click(q(`week-group-strip-${TODAY}-a`)!)
    const sheet = q('parallel-sheet')!
    expect(sheet.textContent).toContain('Równolegle z „A”')
    expect(q('parallel-row-a')!.getAttribute('data-state')).toBeNull()
    expect(q('parallel-row-b')).not.toBeNull()
  })
  it('arkusz paska z blokiem w tle – A „z przodu”, B „w tle” (T5611)', () => {
    mount('3days', [block('a', 600, 660), block('b', 610, 650, { background: true })])
    click(q(`week-group-strip-${TODAY}-a`)!)
    expect(q('parallel-row-a')!.getAttribute('data-state')).toBe('front')
    expect(q('parallel-row-b')!.getAttribute('data-state')).toBe('background')
  })
  it('dotknięcie wiersza arkusza – panel bloku i zamknięcie arkusza', () => {
    mount('3days', pair())
    click(q(`week-group-strip-${TODAY}-a`)!)
    click(q('parallel-row-b')!)
    expect(useUi.getState().pick).toMatchObject({ kind: 'block', id: 'b', date: TODAY })
    expect(q('parallel-sheet')).toBeNull()
  })
  it('wiersz arkusza ma „Na pierwszy plan” tylko dla biegnącego w tle', () => {
    behindNow('b')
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

describe('przegląd 1.62-tydzień – poprawki', () => {
  it('„Na pierwszy plan” idzie za zegarem, nie za planem: B włączony po A – z tyłu jest A (blok z przodu wg planu)', () => {
    behindNow('q')
    mount('3days', [block('q', 560, 700, { state: 'running' }), block('p', 580, 690, { state: 'running' }), block('w', 540, 750, { background: true })])
    expect(q(`week-row-front-${TODAY}-q`)).not.toBeNull()
    expect(q(`week-row-front-${TODAY}-p`)).toBeNull()
    // The words follow the timer: the block behind says „w tle” (though it is the plan's front), the one the timer has in front says „z przodu”.
    expect(tile('q')!.textContent).toContain('w tle')
    expect(tile('q')!.textContent).not.toContain('z przodu')
    expect(tile('p')!.textContent).toContain('z przodu')
    expect(tile('w')!.textContent).toContain('w tle')
    // Nothing behind by the timer – no button, though two blocks run.
    act(() => root?.unmount())
    host?.remove()
    behindNow()
    mount('3days', [block('q', 560, 700, { state: 'running' }), block('p', 580, 690, { state: 'running' }), block('w', 540, 750, { background: true })])
    expect(q(`week-row-front-${TODAY}-p`)).toBeNull()
  })
  it('arkusz: „Na pierwszy plan” tylko przy bloku, który zegar ma z tyłu', () => {
    behindNow('a')
    mount('3days', [block('a', 600, 660, { state: 'running' }), block('b', 610, 650, { state: 'running' })])
    click(q(`week-group-strip-${TODAY}-a`)!)
    expect(q('parallel-front-a')).not.toBeNull()
    expect(q('parallel-front-b')).toBeNull()
    expect(q('parallel-row-a')!.getAttribute('data-state')).toBe('background')
    expect(q('parallel-row-b')!.getAttribute('data-state')).toBe('front')
  })
  it('„↑” w wierszu: miejsce tylko w linii nazwy (godziny i pasek – cały wiersz), podpis przycisku, pole dotyku w wierszu', () => {
    behindNow('p')
    mount('3days', [block('q', 560, 700, { state: 'running' }), block('p', 580, 690, { state: 'running' }), block('w', 540, 750, { background: true })])
    const row = tile('p')!
    const box = q(`week-row-front-box-${TODAY}-p`)!
    const button = q(`week-row-front-${TODAY}-p`)!
    // Only the name line keeps room, in em (it follows the text size); the tile, the hours and the bar are whole.
    expect(row.querySelector<HTMLElement>('[data-tile-name]')!.style.paddingRight).toContain('1.6em')
    expect(row.style.paddingRight).toBe('')
    expect(q(`week-row-hours-${TODAY}-p`)!.style.paddingRight).toBe('')
    expect(row.querySelector<HTMLElement>('[data-testid="week-row-bar"]')!.parentElement!.style.right).toBe('')
    expect(button.getAttribute('aria-label')).toBe('Na pierwszy plan')
    expect(button.getAttribute('title')).toBe('Na pierwszy plan')
    expect(button.textContent).toBe('↑')
    // The wrapper and the button are as high as the row, at its place; the width is ~1.6em, 44 px by phone.css's pseudo-element (horizontally only).
    expect(box.style.top).toBe(row.style.top)
    expect(box.style.height).toBe(row.style.height)
    expect(box.style.width).toBe('1.6em')
    expect(button.className).toContain('h-full')
    expect(button.hasAttribute('data-row-front')).toBe(true)
    const css = readFileSync('src/mobile/app/phone.css', 'utf8')
    const rule = css.slice(css.indexOf("button[data-row-front]::after"))
    const body = rule.slice(0, rule.indexOf('}'))
    expect(body).toContain('inset-block: 0;')
    expect(body).toContain('inset-inline:')
    // Another row keeps its whole name line.
    expect(tile('q')!.querySelector<HTMLElement>('[data-tile-name]')!.style.paddingRight).toBe('')
  })
  it('„z przodu” nie dostaje blok zaplanowany w tle, nawet gdy biegnie', () => {
    const g = { ids: ['q', 'w', 'p'], front: 'q', frontLabel: true }
    const blocks = new Map([
      ['q', { id: 'q', state: 'running' as const, background: false }],
      ['w', { id: 'w', state: 'running' as const, background: true }],
      ['p', { id: 'p', state: 'running' as const, background: false }]
    ])
    // q is behind (the timer's), w runs planned in the background, p is the timer's front.
    expect([...rowStates(g, blocks, new Set(['q']))]).toEqual([['q', 'background'], ['w', 'background'], ['p', 'front']])
    // Everything but the plan-background block behind – nobody is „z przodu” (w never is).
    expect(rowStates(g, blocks, new Set(['q', 'p'])).get('w')).toBe('background')
    expect([...rowStates(g, blocks, new Set(['q', 'p'])).values()]).not.toContain('front')
  })
  it('widok paska co 15 s: klucz zbioru bloków z tyłu jest stabilnym napisem, zbiór z niego – ten sam', () => {
    const a = behindKeyOf([{ id: 'x', group: true }, { id: 'y' }, { id: 'z', group: true }])
    expect(a).toBe(behindKeyOf([{ id: 'x', group: true }, { id: 'z', group: true }]))
    expect([...behindSetOf(a)]).toEqual(['x', 'z'])
    expect(behindSetOf(behindKeyOf([])).size).toBe(0)
  })
  it('słowa wierszy: dziś wg zegara, inny dzień wg planu; nic z tyłu – wg planu', () => {
    const g = { ids: ['q', 'w', 'p'], front: 'q', frontLabel: true }
    const blocks = new Map(trio().map((b) => [b.id, { ...b, state: b.id === 'w' ? ('planned' as const) : ('running' as const) }]))
    expect([...rowStates(g, blocks, new Set(['q']))]).toEqual([['q', 'background'], ['w', 'background'], ['p', 'front']])
    expect(rowStates(g, blocks, null).get('q')).toBe('front')
    expect(rowStates(g, blocks, new Set()).get('q')).toBe('front')
  })
  it('przeciągnięcie wiersza (trzeciego) bez ruchu w pionie nie zmienia startu – chwyt liczony od własnego miejsca bloku', () => {
    mount('3days', [block('w', 540, 750, { background: true }), block('q', 560, 640), block('p', 580, 630, { movable: true })])
    const col = q(`week-col-${TODAY}`)!
    const lo = Number(col.getAttribute('data-lo'))
    const colTop = 100
    const row = tile('p')!
    const rowTop = colTop + parseFloat(row.style.top)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const id = this.getAttribute('data-testid') ?? ''
      if (id === 'week-body') return rect(60, colTop, 400, 2000)
      const c = DATES.findIndex((d) => id === `week-col-${d}`)
      if (c >= 0) return rect(60 + c * 100, colTop, 96, 2000)
      if (id === `week-block-${TODAY}-p`) return rect(160, rowTop, 96, 44)
      return rect(0, 0, 0, 0)
    })
    expect(lo).toBeGreaterThan(0)
    touch(row, 'pointerdown', 200, rowTop + 20)
    hold()
    touch(row, 'pointermove', 205, rowTop + 20)
    touch(row, 'pointermove', 225, rowTop + 20)
    touch(row, 'pointerup', 225, rowTop + 20)
    expect(moveWeekBlock).not.toHaveBeenCalled()
  })
  it('wiersz mówi godziny pod nazwą (osobna linia), przed „z przodu” / „w tle”', () => {
    mount('3days', trio())
    expect(q(`week-row-hours-${TODAY}-q`)!.textContent).toBe('09:20–10:40')
    expect(q(`week-row-hours-${TODAY}-w`)!.textContent).toBe('09:00–12:30')
    expect(q(`week-row-state-${TODAY}-p`)).toBeNull()
  })
  it('liczba załączników 📎N stoi w linii nazwy wiersza', () => {
    const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    act(() => root!.render(createElement(BlockBox, { block: block('q', 560, 640), lo: 360, lane: 0, lanes: 1, names, brightness: 1, date: TODAY, attach: 2, place: { top: 100, height: 44 }, row: { state: 'front', bar: null } })))
    const name = q(`week-block-${TODAY}-q`)!.querySelector('[data-tile-name]')!
    expect(name.querySelector('[data-testid="attach-badge"]')).not.toBeNull()
  })
  it('dotknięcie nagłówka grupy otwiera arkusz i nie zaczyna nowego bloku', () => {
    mount('3days', trio())
    const head = q(`week-group-${TODAY}-q`)!
    expect(head.tagName).toBe('BUTTON')
    expect(head.hasAttribute('data-no-grid')).toBe(true)
    touch(head, 'pointerdown')
    touch(head, 'pointerup')
    click(head)
    expect(q('week-new')).toBeNull()
    expect(q('parallel-sheet')).not.toBeNull()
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
    const behind = behindSetOf(behindKeyOf([{ id: 'b', group: true }, { id: 'x' }]))
    expect(runsBehind({ id: 'b' }, behind)).toBe(true)
    expect(runsBehind({ id: 'a' }, behind)).toBe(false)
    // Only a block behind as a block of a group (not one planned in the background).
    expect(runsBehind({ id: 'x' }, behind)).toBe(false)
    expect(behindSetOf(behindKeyOf(undefined)).size).toBe(0)
  })
})
