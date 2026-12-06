// @vitest-environment jsdom
/**
 * The phone's folded bar line and the blocks of a parallel group (D1024, D1025; D494, D1020, D1023): the line says „+K w tle” (K – the blocks behind as a
 * group, as the unfolded bar's „bar-parallel” counts them; not at 0); a tap of it opens the sheet „Równolegle z „<z przodu>”” – the block in front first,
 * then the others as the bar has them – and neither unfolds the bar nor acts; a tap of a row opens the block in „Dziś”, a block running behind has
 * „Na pierwszy plan” (the unfolded bar's `front` action). The computer's bar has none of it.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { Bar } from '@renderer/widget/Bar'
import { usePhoneChrome } from '@renderer/store/phoneChrome'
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
/** „Pisanie” in front, „Nauka” and „Muzyka” behind it as its group, „Sesja NY” behind with no group (never counted). */
const grouped = (over: Partial<WidgetView> = {}) =>
  base({
    block: { id: 'a', name: 'Pisanie', className: 'praca', endsAt: END },
    buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: true },
    background: [
      { id: 'b', name: 'Nauka', endsAt: END + 30 * 60_000, group: true },
      { id: 'c', name: 'Muzyka', endsAt: END + 90 * 60_000, group: true },
      { id: 's', name: 'Sesja NY', endsAt: END + 120 * 60_000 }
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
  usePhoneChrome.setState({ barOpen: false, hidden: false })
  useUi.setState({ page: 'today', day: null, pick: null, from: null })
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
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, detail: 1 })))
const head = (view: WidgetView) => render(createElement(WindowHead, { compact: true, view }))

describe('„+K w tle” w zwiniętej linii telefonu (D1024)', () => {
  it('K bloków grupy w tle – dopisek w linii, liczony jak przycisk „bar-parallel” pełnego paska (blok bez grupy nie wlicza się)', async () => {
    await head(grouped())
    const more = q('bar-phone-parallel')!
    expect(more.textContent).toBe('+2 w tle')
    expect(more.closest('[data-testid="bar-phone-line"]')).not.toBeNull()
    // Its own button – not inside the one that unfolds the bar, nor the line's main one.
    expect(more.closest('[data-testid="bar-phone-open"]')).toBeNull()
    expect(more.closest('[data-testid="bar-phone-main"]')).toBeNull()
    // The same number as the unfolded bar's button.
    click(q('bar-phone-open')!)
    expect(q('bar-parallel')!.textContent).toContain('+2 w tle')
  })

  it('0 bloków grupy w tle (także samo „Sesja NY” bez grupy): bez dopisku', async () => {
    await head(grouped({ background: [{ id: 's', name: 'Sesja NY', endsAt: END }] }))
    expect(q('bar-phone-parallel')).toBeNull()
    act(() => root!.render(createElement(WindowHead, { compact: true, view: grouped({ background: [] }) })))
    expect(q('bar-phone-parallel')).toBeNull()
  })

  it('dotknięcie dopisku: arkusz, bez rozwijania paska i bez akcji; przycisk główny i linia działają po staremu', async () => {
    await head(grouped())
    expect(sheet('parallel-sheet')).toBeNull()
    click(q('bar-phone-parallel')!)
    expect(sheet('parallel-sheet')).not.toBeNull()
    expect(usePhoneChrome.getState().barOpen).toBe(false)
    expect(widgetAction).not.toHaveBeenCalled()
    click(sheet('parallel-sheet')!)
    expect(sheet('parallel-sheet')).toBeNull()
    click(q('bar-phone-main')!)
    expect(widgetAction.mock.calls.map(([a]) => a)).toEqual(['finished'])
    click(q('bar-phone-open')!)
    expect(usePhoneChrome.getState().barOpen).toBe(true)
  })
})

describe('arkusz bloków równoległych z paska (D1020, D1023, D1025)', () => {
  it('tytuł z nazwą bloku z przodu; wiersze: z przodu, potem grupa w tle (kolejność paska, bez „Sesja NY”); nazwa, godzina końca, stan', async () => {
    await head(grouped())
    click(q('bar-phone-parallel')!)
    expect(sheet('parallel-sheet')!.querySelector('[aria-label="Równolegle z „Pisanie”"]')).not.toBeNull()
    const rows = [...sheet('parallel-sheet')!.querySelectorAll<HTMLElement>('[data-parallel-row]')]
    expect(rows.map((r) => r.dataset.parallelRow)).toEqual(['a', 'b', 'c'])
    expect(rows.map((r) => r.dataset.state)).toEqual(['front', 'background', 'background'])
    expect(rows[0]!.textContent).toBe('Pisanie' + 'do 12:00 · z przodu · trwa')
    expect(rows[1]!.textContent).toBe('Nauka' + 'do 12:30 · w tle · trwa')
    expect(rows[2]!.textContent).toBe('Muzyka' + 'do 13:30 · w tle · trwa')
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

  it('„Na pierwszy plan” tylko przy bloku w tle; ta sama akcja `front` co w rozwiniętym pasku; arkusz zamknięty (odmowę mówi pasek)', async () => {
    await head(grouped())
    click(q('bar-phone-parallel')!)
    expect(sheet('parallel-front-a')).toBeNull()
    expect(sheet('parallel-front-b')!.textContent).toBe('Na pierwszy plan')
    click(sheet('parallel-front-c')!)
    expect(widgetAction.mock.calls).toEqual([['front', 'c']])
    expect(sheet('parallel-sheet')).toBeNull()
    expect(useUi.getState().pick).toBeNull()
    // The refusal is what the bar says in its line in place of the name (`note`), as after the unfolded list's „Na pierwszy plan”.
    act(() => root!.render(createElement(WindowHead, { compact: true, view: grouped({ note: { text: 'Ten blok już nie trwa', left: 5_000 } }) })))
    expect(q('bar-phone-text')!.textContent).toBe('Ten blok już nie trwa')
  })

  it('rozwinięty pasek telefonu: dotychczasowa lista „bar-parallel-list”, bez dopisku linii', async () => {
    await head(grouped())
    click(q('bar-phone-open')!)
    expect(q('bar-phone-parallel')).toBeNull()
    click(q('bar-parallel')!)
    expect(q('bar-parallel-list')!.querySelectorAll('[data-testid^="bar-front-"]')).toHaveLength(2)
    click(q('bar-front-b')!)
    expect(widgetAction.mock.calls).toEqual([['front', 'b']])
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
