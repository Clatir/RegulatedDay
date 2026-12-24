// @vitest-environment jsdom
/**
 * The phone's folded bar line and the blocks of a parallel group (D1024, D1025; D494, D1020, D1023): the line says „+K w tle” (K – the blocks behind as a
 * group, those with „Na pierwszy plan” in the sheet „Teraz”; not at 0); a tap of it opens the sheet „Równolegle z „<z przodu>”” – the block in front first,
 * then the others as the bar has them – and neither opens „Teraz” (D1127) nor acts; a tap of a row opens the block in „Dziś”, a block running behind has
 * „Na pierwszy plan” (the bar's `front` action). The computer's bar has none of it.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { Bar } from '@renderer/widget/Bar'
import { closeNow, openNow, usePhoneChrome } from '@renderer/store/phoneChrome'
import { useDayPanels } from '@renderer/store/dayPanels'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'
import { WindowHead } from '@renderer/app/App'
import { ALL_BUTTONS, noFolderView, type WidgetView } from '@shared/widget'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const END = Date.UTC(2026, 10, 21, 11, 0)
const base = (over: Partial<WidgetView> = {}): WidgetView => ({
  ...noFolderView(),
  day: '2026-11-21',
  lines: [],
  requests: { people: [{ id: 'mama', name: 'Mama' }], running: null, interrupted: null },
  ...over
})
const MIN = 60_000
/**
 * „Pisanie” in front, „Nauka” and „Muzyka” behind it as its group – the bar lists „Muzyka” first, but „Nauka” began earlier (D1023: the sheet sorts by the start) –,
 * „Sesja NY” behind with no group (never counted).
 */
const grouped = (over: Partial<WidgetView> = {}) =>
  base({
    block: { id: 'a', name: 'Pisanie', className: 'praca', endsAt: END, startsAt: END - 60 * MIN },
    buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: true },
    background: [
      { id: 'c', name: 'Muzyka', endsAt: END + 90 * MIN, group: true, startsAt: END - 30 * MIN },
      { id: 'b', name: 'Nauka', endsAt: END + 30 * MIN, group: true, startsAt: END - 45 * MIN },
      { id: 's', name: 'Sesja NY', endsAt: END + 120 * MIN }
    ],
    ...over
  })

let root: Root | null = null
let host: HTMLElement | null = null
let widgetAction: ReturnType<typeof vi.fn<RdApi['widgetAction']>>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-21T10:30:00Z'))
  widgetAction = vi.fn<RdApi['widgetAction']>(() => Promise.resolve())
  const api: Partial<RdApi> = { widgetAction, showMain: vi.fn(), seen: vi.fn(), barAction: vi.fn(() => Promise.resolve()), barLayout: vi.fn(), panelTouch: () => undefined, quickToday: () => Promise.resolve({ today: '2026-11-21', nowMin: null }) }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  usePhoneChrome.setState({ now: null, hidden: false })
  useUi.setState({ page: 'today', day: null, pick: null, from: null })
  useDayPanels.setState({ hidden: [] })
  useData.setState({ view: null })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  vi.useRealTimers()
  delete (window as unknown as { rd?: unknown }).rd
})

async function render(node: Parameters<Root['render']>[0]): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
/** The sheet is a portal over the page – it stands in the body, not in the bar's host. */
const sheet = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element, detail = 1) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, detail })))
/** A pointer's event (jsdom has no PointerEvent: a mouse event with the pointer's id and type). */
function pointer(target: EventTarget, type: string, x: number, y: number): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 })
  Object.defineProperties(e, { pointerId: { value: 2 }, pointerType: { value: 'touch' }, isPrimary: { value: true } })
  act(() => void target.dispatchEvent(e))
}
/** A finger's swipe from (100, 300) by (`dx`, `dy`) in four moves. */
function swipe(target: Element, dx: number, dy: number): void {
  pointer(target, 'pointerdown', 100, 300)
  for (let k = 1; k <= 4; k++) pointer(target, 'pointermove', 100 + (dx * k) / 4, 300 + (dy * k) / 4)
  pointer(target, 'pointerup', 100 + dx, 300 + dy)
}
const head = (view: WidgetView) => render(createElement(WindowHead, { compact: true, view }))

describe('„+K w tle” w zwiniętej linii telefonu (D1024)', () => {
  it('K bloków grupy w tle – dopisek w linii, liczony jak „Na pierwszy plan” w arkuszu „Teraz” (blok bez grupy nie wlicza się)', async () => {
    await head(grouped())
    const more = q('bar-phone-parallel')!
    expect(more.textContent).toBe('+2 w tle')
    expect(more.closest('[data-testid="bar-phone-line"]')).not.toBeNull()
    // Its own button – not inside the one that opens „Teraz”, nor the line's main one.
    expect(more.closest('[data-testid="bar-phone-open"]')).toBeNull()
    expect(more.closest('[data-testid="bar-phone-main"]')).toBeNull()
    // Grey words, no border: the look it had before the double-tap guard.
    expect(more.className).toContain('text-muted')
    expect(more.className).toContain('rounded-md')
    expect(more.className).not.toMatch(/border/)
    // The same blocks have „Na pierwszy plan” in the sheet „Teraz”; „Sesja NY” stands there without it.
    click(q('bar-phone-open')!)
    expect([...document.querySelectorAll('[data-testid^="bar-front-"]')].map((e) => e.getAttribute('data-testid'))).toEqual(['bar-front-c', 'bar-front-b'])
    expect(sheet('bar-bg-s')).not.toBeNull()
  })

  it('0 bloków grupy w tle (także samo „Sesja NY” bez grupy): bez dopisku', async () => {
    await head(grouped({ background: [{ id: 's', name: 'Sesja NY', endsAt: END }] }))
    expect(q('bar-phone-parallel')).toBeNull()
    act(() => root!.render(createElement(WindowHead, { compact: true, view: grouped({ background: [] }) })))
    expect(q('bar-phone-parallel')).toBeNull()
  })

  it('dotknięcie dopisku: jego arkusz, nie „Teraz”, i bez akcji; przycisk główny działa po staremu, linia otwiera „Teraz” (D1127)', async () => {
    await head(grouped())
    expect(sheet('parallel-sheet')).toBeNull()
    click(q('bar-phone-parallel')!)
    expect(sheet('parallel-sheet')).not.toBeNull()
    expect(usePhoneChrome.getState().now).toBeNull()
    expect(widgetAction).not.toHaveBeenCalled()
    click(sheet('parallel-sheet')!)
    expect(sheet('parallel-sheet')).toBeNull()
    click(q('bar-phone-main')!)
    expect(widgetAction.mock.calls.map(([a]) => a)).toEqual(['finished'])
    click(q('bar-phone-open')!)
    expect(sheet('phone-now')).not.toBeNull()
  })
})

describe('arkusz bloków równoległych z paska (D1020, D1023, D1025)', () => {
  it('tytuł z nazwą bloku z przodu; wiersze: z przodu, potem grupa w tle po starcie (D1023, bez „Sesja NY”); nazwa, godziny, stan', async () => {
    await head(grouped())
    click(q('bar-phone-parallel')!)
    expect(sheet('parallel-sheet')!.querySelector('[aria-label="Równolegle z „Pisanie”"]')).not.toBeNull()
    const rows = [...sheet('parallel-sheet')!.querySelectorAll<HTMLElement>('[data-parallel-row]')]
    expect(rows.map((r) => r.dataset.parallelRow)).toEqual(['a', 'b', 'c'])
    expect(rows.map((r) => r.dataset.state)).toEqual(['front', 'background', 'background'])
    expect(rows[0]!.textContent).toBe('Pisanie' + '11:00–12:00 · z przodu · trwa')
    expect(rows[1]!.textContent).toBe('Nauka' + '11:15–12:30 · w tle · trwa')
    expect(rows[2]!.textContent).toBe('Muzyka' + '11:30–13:30 · w tle · trwa')
  })

  it('bez początku w widoku: „do 12:00”, taki blok po tych z początkiem; remis początku – po nazwie, potem po id', async () => {
    const v = grouped({
      block: { name: 'Pisanie', className: 'praca', endsAt: END },
      background: [
        { id: 'z', name: 'Zeta', endsAt: END + 30 * MIN, group: true },
        { id: 'y2', name: 'Beta', endsAt: END + 30 * MIN, group: true, startsAt: END },
        { id: 'y1', name: 'Beta', endsAt: END + 30 * MIN, group: true, startsAt: END },
        { id: 'x', name: 'Alfa', endsAt: END + 30 * MIN, group: true, startsAt: END }
      ]
    })
    await head(v)
    click(q('bar-phone-parallel')!)
    const rows = [...sheet('parallel-sheet')!.querySelectorAll<HTMLElement>('[data-parallel-row]')]
    expect(rows.map((r) => r.dataset.parallelRow)).toEqual(['front', 'x', 'y1', 'y2', 'z'])
    expect(rows[0]!.textContent).toBe('Pisanie' + 'do 12:00 · z przodu · trwa')
    expect(rows[1]!.textContent).toBe('Alfa' + '12:00–12:30 · w tle · trwa')
    expect(rows[4]!.textContent).toBe('Zeta' + 'do 12:30 · w tle · trwa')
  })

  it('dotknięcie wiersza: arkusz zamknięty, blok otwarty w „Dziś” tego dnia (jak z wyszukiwarki)', async () => {
    await head(grouped())
    click(q('bar-phone-parallel')!)
    click(sheet('parallel-row-b')!)
    expect(sheet('parallel-sheet')).toBeNull()
    expect(useUi.getState().page).toBe('today')
    expect(useUi.getState().pick).toEqual({ kind: 'block', id: 'b', date: '2026-11-21' })
    // The block in front opens the same way.
    click(q('bar-phone-parallel')!)
    click(sheet('parallel-row-a')!)
    expect(useUi.getState().pick).toEqual({ kind: 'block', id: 'a', date: '2026-11-21' })
  })

  it('dzień dzisiejszy otwiera się jako `null` „Dziś” (jak z wyszukiwarki i Agendy), inny – swoją datą', async () => {
    useData.setState({ view: { today: '2026-11-21' } as never })
    await head(grouped())
    click(q('bar-phone-parallel')!)
    click(sheet('parallel-row-b')!)
    expect(useUi.getState().day).toBeNull()
    act(() => root!.render(createElement(WindowHead, { compact: true, view: grouped({ day: '2026-11-20' }) })))
    click(q('bar-phone-parallel')!)
    click(sheet('parallel-row-b')!)
    expect(useUi.getState().day).toBe('2026-11-20')
    expect(useUi.getState().pick).toEqual({ kind: 'block', id: 'b', date: '2026-11-20' })
  })

  it('pociągnięcie arkusza w górę nie chowa góry ekranu (zdarzenia portalu płyną drzewem Reacta – arkusz stoi poza obszarem przesunięcia paska)', async () => {
    await head(grouped())
    // The control: the same swipe on the folded line hides the top.
    swipe(q('bar-phone-open')!, 0, -120)
    expect(useDayPanels.getState().hidden).toEqual(['top'])
    act(() => useDayPanels.setState({ hidden: [] }))
    click(q('bar-phone-parallel')!)
    swipe(sheet('parallel-row-b')!, 0, -120)
    swipe(sheet('parallel-sheet')!, 0, -120)
    expect(useDayPanels.getState().hidden).toEqual([])
  })

  it('jeden arkusz naraz: „Teraz” zamyka ten arkusz (i po swoim zamknięciu go nie oddaje); widok, który znika – też nie wraca sam', async () => {
    await head(grouped())
    click(q('bar-phone-parallel')!)
    expect(sheet('parallel-sheet')).not.toBeNull()
    act(() => openNow())
    expect(sheet('phone-now')).not.toBeNull()
    expect(sheet('parallel-sheet')).toBeNull()
    act(() => closeNow())
    expect(sheet('parallel-sheet')).toBeNull()
    click(q('bar-phone-parallel')!)
    expect(sheet('parallel-sheet')).not.toBeNull()
    act(() => root!.render(createElement(WindowHead, { compact: true, view: null })))
    expect(sheet('parallel-sheet')).toBeNull()
    act(() => root!.render(createElement(WindowHead, { compact: true, view: grouped() })))
    expect(sheet('parallel-sheet')).toBeNull()
  })

  it('podwójne dotknięcie „+K w tle”: drugi klik nic nie robi (arkusz nie migocze) – ani na przycisku, ani na tle arkusza zaraz po otwarciu (do 500 ms)', async () => {
    let mono = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => mono)
    try {
      await head(grouped())
      click(q('bar-phone-parallel')!, 2)
      expect(sheet('parallel-sheet')).toBeNull()
      click(q('bar-phone-parallel')!)
      expect(sheet('parallel-sheet')).not.toBeNull()
      // The second tap of the pair lands on the dark backdrop that has come under the finger.
      mono = 300
      click(sheet('parallel-sheet')!, 2)
      expect(sheet('parallel-sheet')).not.toBeNull()
      // A double tap of the backdrop later closes it – only the pair that opened it is ignored.
      mono = 600
      click(sheet('parallel-sheet')!, 2)
      expect(sheet('parallel-sheet')).toBeNull()
      click(q('bar-phone-parallel')!)
      click(sheet('parallel-sheet')!)
      expect(sheet('parallel-sheet')).toBeNull()
    } finally {
      clock.mockRestore()
    }
  })

  it('dzień bez widoku danych: „dziś” z zegara komputera (`todayOf`, jak w wyszukiwarce) – dzień paska równy dzisiejszemu to `null`', async () => {
    expect(useData.getState().view).toBeNull()
    await head(grouped())
    click(q('bar-phone-parallel')!)
    click(sheet('parallel-row-b')!)
    expect(useUi.getState().day).toBeNull()
  })

  it('blok z przodu z początkiem, bez końca: „od 11:00”', async () => {
    await head(grouped({ block: { id: 'a', name: 'Pisanie', className: 'praca', endsAt: null, startsAt: END - 60 * MIN } }))
    click(q('bar-phone-parallel')!)
    expect(sheet('parallel-row-a')!.textContent).toBe('Pisanie' + 'od 11:00 · z przodu · trwa')
  })

  it('„Na pierwszy plan” tylko przy bloku w tle; ta sama akcja `front` co w pasku; arkusz zamknięty (odmowę mówi pasek)', async () => {
    await head(grouped())
    click(q('bar-phone-parallel')!)
    expect(sheet('parallel-front-a')).toBeNull()
    expect(sheet('parallel-front-b')!.textContent).toBe('Na pierwszy plan')
    click(sheet('parallel-front-c')!)
    expect(widgetAction.mock.calls).toEqual([['front', 'c']])
    expect(sheet('parallel-sheet')).toBeNull()
    expect(useUi.getState().pick).toBeNull()
    // The refusal is what the bar says in its line in place of the name (`note`), as after the bar's own „Na pierwszy plan”.
    act(() => root!.render(createElement(WindowHead, { compact: true, view: grouped({ note: { text: 'Ten blok już nie trwa', left: 5_000 } }) })))
    expect(q('bar-phone-text')!.textContent).toBe('Ten blok już nie trwa')
  })

  it('arkusz „Teraz” (D1127): bloki w tle od razu, każdy ze „Skończyłem”, „Przedłuż +15” i – z grupy – „Na pierwszy plan”; wybór zamyka arkusz', async () => {
    await head(grouped())
    click(q('bar-phone-open')!)
    // The line stays with its „+K w tle”.
    expect(q('bar-phone-parallel')).not.toBeNull()
    expect(document.querySelectorAll('[data-testid^="bar-bg-finish-"]')).toHaveLength(3)
    expect(document.querySelectorAll('[data-testid^="bar-bg-extend-"]')).toHaveLength(3)
    expect(document.querySelectorAll('[data-testid^="bar-front-"]')).toHaveLength(2)
    await act(async () => sheet('bar-front-b')!.click())
    expect(widgetAction.mock.calls).toEqual([['front', 'b']])
    expect(sheet('phone-now')).toBeNull()
  })
})

describe('komputer – pasek bez zmian (D1024 tylko telefon)', () => {
  it('pasek bez `fold` i nagłówek komputera: bez dopisku linii i bez arkusza; „bar-parallel” jak dotąd', async () => {
    await render(createElement(Bar, { view: grouped(), mode: 'main', grows: 'down' }))
    expect(q('bar-phone-parallel')).toBeNull()
    expect(q('bar-parallel')!.textContent).toContain('+2 w tle')
    click(q('bar-parallel')!)
    expect(q('bar-parallel-list')).not.toBeNull()
    expect(sheet('parallel-sheet')).toBeNull()
    act(() => root!.render(createElement(WindowHead, { compact: false, view: grouped() })))
    expect(q('bar-phone-parallel')).toBeNull()
    expect(q('bar-phone-line')).toBeNull()
  })
})
