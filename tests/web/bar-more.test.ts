// @vitest-environment jsdom
/**
 * The bar's „⋯” after the review of intuitiveness (packet D, 1.58.0): „Koniec pracy” leaves the row of a block of work for „⋯” as „Kończę pracę na dziś”
 * – „Skończyłem: <nazwa>” stays in the row (D960; in the night's quiet, without „⋯”, it stays in the row as before); under „Odcinam się” a grey line says
 * what it does and until when; „Wypite” one way only (D987) – the drop in the row while water is due, else in „⋯”; from what unfolded out of „⋯” („Prośba ▸”, „Ocena puli ▸”, „Koszt ▸”) one
 * click („‹ Wstecz”) goes back to „⋯” (D984). D1070: the four signals stand at the top of „⋯” (two clicks – one writes its signal and folds „⋯”); the pools'
 * assessment waits under „Ocena puli ▸” (it took the place of „Sygnały ▸”).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { Bar, type BarMode } from '@renderer/widget/Bar'
import { ALL_BUTTONS, noFolderView, type BarLine, type WidgetView } from '@shared/widget'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

/** A block of work in front (Dalej begins „Nauka”), „Skończyłem: Pisanie”, the energy on (signals). */
const work = (over: Partial<WidgetView> = {}): WidgetView => ({
  ...noFolderView(),
  day: '2026-11-21',
  block: { name: 'Pisanie', className: 'praca', endsAt: Date.UTC(2026, 10, 21, 11, 0) },
  buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: true },
  signals: true,
  requests: { people: [{ id: 'mama', name: 'Mama' }], running: null, interrupted: null },
  lines: [],
  ...over
})

let root: Root | null = null
let host: HTMLElement | null = null
let widgetAction: ReturnType<typeof vi.fn<RdApi['widgetAction']>>
const hadObserver = 'ResizeObserver' in globalThis

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-21T10:30:00Z'))
  widgetAction = vi.fn<RdApi['widgetAction']>(() => Promise.resolve())
  const api: Partial<RdApi> = { widgetAction, seen: vi.fn(), showMain: vi.fn(), barAction: vi.fn(() => Promise.resolve()), barClose: vi.fn(), barLayout: vi.fn(), panelTouch: () => undefined, barDrag: () => undefined, onBarDragOver: () => () => undefined, quickToday: () => Promise.resolve({ today: '2026-11-21', nowMin: null }) }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  if (!hadObserver)
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      observe() {}
      disconnect() {}
    }
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  vi.useRealTimers()
  delete (window as unknown as { rd?: unknown }).rd
  if (!hadObserver) delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver
})

async function bar(view: WidgetView, mode: BarMode = 'panel'): Promise<void> {
  act(() => root?.unmount())
  host?.remove()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Bar, { view, mode })))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, detail: 1 })))
const rowIds = () => [...q('bar-buttons')!.querySelectorAll('button')].map((b) => b.getAttribute('data-testid'))
const moreTexts = () => [...q('bar-unfold-more')!.querySelectorAll('button')].map((b) => b.textContent)
/** The buttons of „⋯” one sees – not the hidden place of „Wypite” (the drop stands in the row). */
const shownMore = () => [...q('bar-unfold-more')!.querySelectorAll('button')].filter((b) => !b.closest('.invisible')).map((b) => b.textContent)
/** A click as the bar takes it: the desktop bar acts on the button's release (each a while after the last – never the second of a double click, C8). */
function press(el: Element, mode: BarMode): void {
  vi.setSystemTime(Date.now() + 600)
  act(() => void el.dispatchEvent(new MouseEvent(mode === 'desktop' ? 'pointerup' : 'click', { bubbles: true, cancelable: true, button: 0, detail: 1 })))
}
const acts = () => widgetAction.mock.calls.map(([a, arg]) => (arg == null ? a : `${a}|${arg}`))

describe('D960: „Koniec pracy” w „⋯” jako „Kończę pracę na dziś”', () => {
  it('wiersz bloku pracy bez „Koniec pracy” – „Skończyłem: <nazwa>” zostaje; w „⋯” „Kończę pracę na dziś” wysyła endWork (okno, panel, pasek pulpitu)', async () => {
    for (const mode of ['main', 'panel', 'desktop'] as const) {
      await bar(work(), mode)
      expect(rowIds(), mode).toEqual(['bar-next', 'bar-pause', 'bar-park', 'bar-extend', 'bar-finished', 'bar-quick', 'bar-group-more'])
      expect(q('bar-buttons')!.textContent, mode).not.toContain('Koniec pracy')
      expect(q('bar-finished')!.textContent).toBe('Skończyłem: Pisanie')
    }
    await bar(work())
    click(q('bar-group-more')!)
    const end = q('bar-end-work')!
    expect(end.textContent).toBe('Kończę pracę na dziś')
    expect(q('bar-unfold-more')!.contains(end)).toBe(true)
    click(end)
    expect(acts()).toEqual(['endWork'])
  })

  it('nic z przodu, praca skończona, koniec niezapisany (workEnd bez bloku): też tylko w „⋯”', async () => {
    await bar(work({ block: null, buttons: { ...ALL_BUTTONS, next: false, pause: false, park: false, extend: false, finished: false, start: 'Start: Nauka' } }))
    expect(rowIds()).toEqual(['bar-start', 'bar-quick', 'bar-group-more'])
    click(q('bar-group-more')!)
    expect(q('bar-end-work')!.textContent).toBe('Kończę pracę na dziś')
  })

  it('„Dalej?” z „Koniec pracy” – odpowiedź pytania; „⋯” jej nie powtarza (C5)', async () => {
    const question: BarLine = { id: 'next:2026-11-21:a:0', text: 'Dalej?', dot: true, actions: [{ id: 'next', label: 'Dalej: Nauka' }, { id: 'extend', label: 'Przedłuż +15' }, { id: 'workEnd', label: 'Koniec pracy' }] }
    await bar(work({ question }))
    expect(rowIds()).toEqual(['bar-pause', 'bar-park', 'bar-finished', 'bar-quick', 'bar-group-more'])
    click(q('bar-group-more')!)
    expect(q('bar-end-work')).toBeNull()
  })

  it('bez pracy (workEnd false) – w „⋯” nie ma „Kończę pracę na dziś”', async () => {
    await bar(work({ buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: true, workEnd: false } }))
    click(q('bar-group-more')!)
    expect(q('bar-end-work')).toBeNull()
  })

  it('cisza nocna (bez „⋯”): „Koniec pracy” zostaje w wierszu jak dotąd (D346)', async () => {
    await bar(work({ night: true, buttons: { ...ALL_BUTTONS, pause: false, park: false, cutOff: false, nextName: null, finished: false } }))
    expect(rowIds()).toEqual(['bar-next', 'bar-extend', 'bar-end-work', 'bar-group-request', 'bar-quick'])
    expect(q('bar-end-work')!.textContent).toBe('Koniec pracy')
  })
})

describe('D984: menu „⋯” paska', () => {
  it('pod „Odcinam się” szara linijka – co zrobi i do kiedy; blok z przodu, który pauzuje, z nazwy', async () => {
    await bar(work())
    click(q('bar-group-more')!)
    const hint = q('bar-cut-off-hint')!
    expect(hint.textContent).toBe('Pasek znika, bez pytań, powiadomień i dźwięków; „Pisanie” pauzuje – do „Wracam”, najdłużej do 04:00')
    expect(hint.className).toContain('text-muted')
    // Right under its button, before the rest of „⋯”.
    expect(q('bar-cut-off')!.nextElementSibling).toBe(hint)
    // A block that does not pause (a fixed one, a session – no „Pauza”): no word of a pause.
    await bar(work({ buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: true, pause: false } }))
    click(q('bar-group-more')!)
    expect(q('bar-cut-off-hint')!.textContent).toBe('Pasek znika, bez pytań, powiadomień i dźwięków – do „Wracam”, najdłużej do 04:00')
  })

  it('„Wypite” jedną drogą (D987): kropla w wierszu, gdy woda należna; bez niej „Wypite” w „⋯” – ostatnie, nigdy obok „Kończę pracę na dziś”', async () => {
    await bar(work({ drop: false, waterOn: true }))
    expect(q('bar-drop')).toBeNull()
    click(q('bar-group-more')!)
    expect(shownMore()).toEqual(['okulary', 'zatyczki', 'więcej bujania', 'drażnią pytania', 'Odcinam się', 'Prośba ▸', 'Ocena puli ▸', 'Kończę pracę na dziś', 'Mniej pytań', 'Przestaw plan', 'Wypite'])
    click(q('bar-water')!)
    expect(acts()).toEqual(['water'])
    await bar(work({ drop: true, waterOn: true }))
    click(q('bar-drop')!)
    expect(acts()).toEqual(['water', 'water'])
  })

  it('woda staje się należna przy otwartym „⋯”: „Wypite” gaśnie w swoim miejscu (zostaje niewidoczne) – żaden przycisk nie przesuwa się pod kursor', async () => {
    await bar(work({ drop: false, waterOn: true }))
    click(q('bar-group-more')!)
    const before = moreTexts()
    // The refresh (≤ 15 s) brings the drop: the same bar, „⋯” still open.
    await act(async () => root!.render(createElement(Bar, { view: work({ drop: true, waterOn: true }), mode: 'panel' })))
    expect(q('bar-drop')).not.toBeNull()
    expect(moreTexts()).toEqual(before)
    const slot = q('bar-water')!.closest('[aria-hidden="true"]')!
    expect(slot.className).toContain('invisible')
    expect(shownMore()).not.toContain('Wypite')
    // Hidden, it does nothing (a click that came through all the same).
    click(q('bar-water')!)
    expect(acts()).toEqual([])
  })

  it('woda wyłączona w ustawieniach (D81): ani kropli, ani „Wypite” w „⋯”', async () => {
    await bar(work({ drop: false, waterOn: false }))
    click(q('bar-group-more')!)
    expect(q('bar-water')).toBeNull()
    expect(moreTexts()).not.toContain('Wypite')
  })

  it('kolejność „⋯”: sygnały na górze (D1070), Odcinam się z linijką, Prośba ▸ · Ocena puli ▸, potem Kończę pracę na dziś · Mniej pytań · Przestaw plan (· Wypite)', async () => {
    await bar(work({ drop: true, waterOn: true }))
    click(q('bar-group-more')!)
    expect(shownMore()).toEqual(['okulary', 'zatyczki', 'więcej bujania', 'drażnią pytania', 'Odcinam się', 'Prośba ▸', 'Ocena puli ▸', 'Kończę pracę na dziś', 'Mniej pytań', 'Przestaw plan'])
  })

  it('z rozwinięcia („Prośba ▸”, „Ocena puli ▸”, „Koszt ▸”) wraca się do „⋯” jednym kliknięciem „‹ Wstecz”', async () => {
    const costs = { head: 10, emotions: 0, senses: 0, body: 0 }
    await bar(work({ cost: { block: 'a', name: 'Pisanie', costs, base: costs, own: false } }))
    for (const [open, unfolded] of [['bar-group-request', 'bar-request-group'], ['bar-group-assess', 'bar-assess'], ['bar-group-cost', 'bar-cost']] as const) {
      click(q('bar-group-more')!)
      click(q(open)!)
      expect(q(unfolded), open).not.toBeNull()
      expect(q('bar-unfold-more')).toBeNull()
      click(q('bar-more-back')!)
      expect(q('bar-unfold-more'), open).not.toBeNull()
      expect(q(unfolded)).toBeNull()
      // „⋯” itself still folds everything with one click.
      click(q('bar-group-more')!)
      expect(q('bar-unfold-more')).toBeNull()
    }
    expect(acts()).toEqual([])
  })

  it('„Prośba ▸” w ciszy nocnej (z wiersza, bez „⋯”) nie ma „‹ Wstecz”', async () => {
    await bar(work({ night: true, buttons: { ...ALL_BUTTONS, pause: false, park: false, cutOff: false, nextName: null, finished: false } }))
    click(q('bar-group-request')!)
    expect(q('bar-request-group')).not.toBeNull()
    expect(q('bar-more-back')).toBeNull()
  })
})

describe('D1070: sygnały od razu w „⋯”, ocena puli pod „Ocena puli ▸”', () => {
  it('cztery sygnały stoją na górze „⋯” (przed „Odcinam się”) z szarym „Sygnał:”; kliknięcie zapisuje sygnał i zwija „⋯” – dwa kliknięcia (okno, panel, pasek pulpitu)', async () => {
    for (const mode of ['main', 'panel', 'desktop'] as const) {
      widgetAction.mockClear()
      await bar(work(), mode)
      press(q('bar-group-more')!, mode)
      const actions = q('bar-more-actions')!
      const first = actions.firstElementChild!
      expect(first.getAttribute('data-testid'), mode).toBe('bar-signals')
      expect(first.textContent).toBe('Sygnał:okularyzatyczkiwięcej bujaniadrażnią pytania')
      expect([...first.querySelectorAll('[data-testid^="bar-signal-"]')].map((b) => b.getAttribute('data-testid'))).toEqual(['bar-signal-glasses', 'bar-signal-earplugs', 'bar-signal-rocking', 'bar-signal-questions'])
      // No group of the signals any more – they are the first thing of „⋯”.
      expect(q('bar-group-signals')).toBeNull()
      press(q('bar-signal-earplugs')!, mode)
      expect(acts(), mode).toEqual(['signal|earplugs'])
      expect(q('bar-unfold-more'), mode).toBeNull()
    }
  })

  it('„Ocena puli ▸” rozwija tylko ocenę pul (gorzej · tak samo · lepiej) z „‹ Wstecz” do „⋯”; kliknięcie zapisuje ocenę i zwija', async () => {
    await bar(work())
    click(q('bar-group-more')!)
    const group = q('bar-group-assess')!
    expect(group.textContent).toBe('Ocena puli ▸')
    click(group)
    expect(q('bar-unfold-more')).toBeNull()
    expect(q('bar-unfold-assess')).not.toBeNull()
    expect(q('bar-more-back')).not.toBeNull()
    // The signals stay in „⋯” – none here.
    expect(q('bar-signal-glasses')).toBeNull()
    const pools = [...q('bar-assess')!.querySelectorAll<HTMLElement>('span.inline-flex')].map((s) => [...s.childNodes].map((n) => n.textContent).join('|'))
    expect(pools).toEqual(['głowa|gorzej|tak samo|lepiej', 'emocje|gorzej|tak samo|lepiej', 'bodźce|gorzej|tak samo|lepiej', 'ciało|gorzej|tak samo|lepiej'])
    click(q('bar-more-back')!)
    expect(q('bar-unfold-more')).not.toBeNull()
    click(q('bar-group-assess')!)
    click(q('bar-assess-senses-10')!)
    expect(acts()).toEqual(['relative|senses|10'])
    expect(q('bar-unfold-assess')).toBeNull()
    expect(q('bar-unfold-more')).toBeNull()
  })

  it('„Ocena puli” schowana w „Czego nie używasz?” (D1130): sygnały zostają, przycisku nie ma; schowana przy otwartym rozwinięciu – ono się zwija', async () => {
    for (const mode of ['main', 'panel', 'desktop'] as const) {
      await bar(work({ noAssess: true }), mode)
      press(q('bar-group-more')!, mode)
      expect(q('bar-signals'), mode).not.toBeNull()
      expect(q('bar-group-request'), mode).not.toBeNull()
      expect(q('bar-group-assess'), mode).toBeNull()
    }
    await bar(work())
    click(q('bar-group-more')!)
    click(q('bar-group-assess')!)
    expect(q('bar-unfold-assess')).not.toBeNull()
    await act(async () => root!.render(createElement(Bar, { view: work({ noAssess: true }), mode: 'panel' })))
    expect(q('bar-unfold-assess')).toBeNull()
  })

  it('moduł energii wyłączony (`signals` false): ani sygnałów, ani „Ocena puli ▸” w „⋯”', async () => {
    await bar(work({ signals: false }))
    click(q('bar-group-more')!)
    expect(q('bar-signals')).toBeNull()
    expect(q('bar-group-assess')).toBeNull()
    expect(shownMore()[0]).toBe('Odcinam się')
  })
})
