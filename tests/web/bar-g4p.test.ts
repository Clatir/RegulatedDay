// @vitest-environment jsdom
/**
 * Poprawki po przeglądzie rewampu 6a, grupa G4p (pasek pulpitu i okienka): P33 puls przy 5 i 0 min w kolorze niebezpieczeństwa (nie zielonego akcentu),
 * P35 krawędź okien bez ramki ≥ 3 : 1 do bieli w jasnym trybie, P36 wciśnięty przycisk `accent` rozpoznawalny po wypełnieniu akcentem.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { DEFAULT_MACHINE_PREFS, type MachinePrefs } from '@shared/machine'
import { contrast, mix, THEME_TOKENS, toneColor } from '@shared/theme'
import { ALL_BUTTONS, noFolderView, WINDOW_EDGE, WINDOW_EDGE_FG_PCT, type WidgetView } from '@shared/widget'
import { Bar, type BarMode } from '@renderer/widget/Bar'
import { PanelApp } from '@renderer/widget/PanelApp'
import { QuickApp } from '@renderer/widget/QuickApp'
import { loadMachinePrefs } from '@renderer/store/machine'
import { useWidget } from '@renderer/store/widget'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const NOW = Date.UTC(2026, 10, 21, 10, 30)
const MIN = 60_000
const work = (over: Partial<WidgetView> = {}): WidgetView => ({
  ...noFolderView(),
  day: '2026-11-21',
  tone: 'praca',
  color: toneColor('praca', 'none'),
  block: { name: 'Pisanie', className: 'praca', startsAt: NOW - 10 * MIN, endsAt: NOW + 30 * MIN },
  buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: true },
  requests: { people: [], running: null, interrupted: null },
  lines: [],
  ...over
})

let root: Root | null = null
let host: HTMLElement | null = null
const hadObserver = 'ResizeObserver' in globalThis
const prefsOf = (over: Partial<MachinePrefs>): MachinePrefs => ({ ...DEFAULT_MACHINE_PREFS, theme: 'light', ...over })

beforeEach(async () => {
  const api: Partial<RdApi> = {
    prefs: () => Promise.resolve(prefsOf({ barPulse: true })),
    onPrefs: () => () => undefined,
    widgetAction: vi.fn(() => Promise.resolve()),
    showMain: vi.fn(),
    barAction: vi.fn(() => Promise.resolve()),
    barClose: vi.fn(),
    barLayout: vi.fn(),
    panelTouch: () => undefined,
    onPanelTarget: () => () => undefined,
    barDrag: vi.fn(),
    onBarDragOver: () => () => undefined,
    quickToday: () => Promise.resolve({ today: '2026-11-21', nowMin: null }),
    quickCategories: () => Promise.resolve([]),
    onQuickShown: () => () => undefined
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  if (!hadObserver)
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      observe() {}
      disconnect() {}
    }
  await act(async () => loadMachinePrefs())
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  act(() => useWidget.setState({ view: null }))
  delete (window as unknown as { rd?: unknown }).rd
  if (!hadObserver) delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver
})

async function mount(el: ReturnType<typeof createElement>): Promise<void> {
  act(() => root?.unmount())
  host?.remove()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
}
const bar = (view: WidgetView, mode: BarMode = 'desktop') => mount(createElement(Bar, { view, mode }))
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('P33: puls paska przy 5 i 0 min', () => {
  it.each(['five', 'zero'] as const)('krok %s: obrys pulsu w kolorze niebezpieczeństwa (--color-lamp podmienione na --color-rose na czas uderzeń)', async (warn) => {
    await bar(work({ warn }))
    const el = q('bar-desktop')!
    expect(el.className).toContain(`rd-bar-pulse-${warn}`)
    expect(el.style.getPropertyValue('--color-lamp')).toBe('var(--color-rose)')
  })

  it('bez pulsu (krok 15 min) zmienna zostaje taka, jak w arkuszu stylów', async () => {
    await bar(work({ warn: 'warm' }))
    expect(q('bar-desktop')!.style.getPropertyValue('--color-lamp')).toBe('')
  })
})

describe('P35: krawędź okien bez ramki', () => {
  const light = THEME_TOKENS.light
  // The edge in sRGB, as `color-mix(in srgb, fg P%, line)`.
  const edge = mix(light.line, light.fg, WINDOW_EDGE_FG_PCT / 100)

  it('krawędź ≥ 3 : 1 do bieli (okno nad białym) i do tła strony', () => {
    expect(contrast(edge, '#FFFFFF')).toBeGreaterThanOrEqual(3)
    expect(contrast(edge, light.bg)).toBeGreaterThanOrEqual(3)
    expect(contrast(light.line, '#FFFFFF')).toBeLessThan(3)
  })

  it('pasek pulpitu: pierścień wewnętrzny 1 px w krawędzi okna; panel w oknie – bez zmian', async () => {
    await bar(work(), 'desktop')
    expect(q('bar-desktop')!.style.boxShadow).toContain(`inset 0 0 0 1px ${WINDOW_EDGE}`)
    await bar(work(), 'panel')
    expect(q('bar-panel')!.style.boxShadow).toContain('inset 0 0 0 1px var(--color-line)')
  })

  it('pasek pulpitu bez dnia (brak folderu): ta sama krawędź okna (T5930)', async () => {
    await bar(noFolderView(), 'desktop')
    expect(q('bar-desktop')!.dataset.day).toBe('none')
    expect(q('bar-desktop')!.style.boxShadow).toContain(`inset 0 0 0 1px ${WINDOW_EDGE}`)
  })

  it('okienko „Do Skrzynki” i panel ikony: obramowanie w krawędzi okna', async () => {
    await mount(createElement(QuickApp, {}))
    expect(q('quick')!.style.borderColor).toContain('color-mix')
    expect(q('quick')!.className).not.toContain('border-line')
    act(() => useWidget.setState({ view: work() }))
    await mount(createElement(PanelApp))
    expect(q('panel')!.style.borderColor).toContain('color-mix')
    expect(q('panel')!.className).not.toContain('border-line')
  })
})

describe('P36: wciśnięty przycisk accent', () => {
  it('„+ Do Skrzynki” wciśnięty dostaje wypełnienie akcentem; niewciśnięty – obrys', async () => {
    await bar(work(), 'main')
    expect(q('bar-quick')!.getAttribute('aria-pressed')).toBe('false')
    expect(q('bar-quick')!.className).toContain('bg-panel')
    expect(q('bar-quick')!.className).not.toContain('bg-accent')
    await act(async () => q('bar-quick')!.click())
    expect(q('bar-quick')!.getAttribute('aria-pressed')).toBe('true')
    expect(q('bar-quick')!.className).toContain('bg-accent text-on-accent')
    expect(q('bar-quick')!.className).not.toContain('bg-accent-soft')
  })
})
