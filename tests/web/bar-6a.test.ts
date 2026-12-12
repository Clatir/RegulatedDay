// @vitest-environment jsdom
/**
 * The bar in 6a (D1030, D1035; 1.63.0): the panel of the mode, the 1 px line, the 8 px corners (not on the desktop bar – a window), the tone as a dot and a stripe, the name and
 * the time in 600 with tabular figures, the line of progress in the accent on the track of the line, „Skończyłem” the accent's fill, „+ Do Skrzynki” the accent's outline, the rest the
 * panel with the line. The steps of the warning 15 · 5 · 0 min stay readable in both modes: the countdown's colour and the stripe's width say them, with no motion; the text of the
 * bar is ≥ 4.5 : 1 on every ground of it in both modes (the dark one at every brightness). A change of the mode in flight repaints the bar without a word to its window (D229).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { BRIGHTNESS_STEPS, DEFAULT_MACHINE_PREFS, type MachinePrefs } from '@shared/machine'
import { barBackground, contrast, ENGINE_TONE_SET, THEME_TOKENS, themeVars, TONE_SETS, TONES, toneColor, type Theme, type Tone, type WarnStep } from '@shared/theme'
import { ALL_BUTTONS, noFolderView, WINDOW_EDGE, type WidgetView } from '@shared/widget'
import { Bar, blockProgress, countdownColor, type BarMode } from '@renderer/widget/Bar'
import { loadMachinePrefs } from '@renderer/store/machine'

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
let pushPrefs: ((p: MachinePrefs) => void) | null = null
let widgetCalls: string[] = []
const hadObserver = 'ResizeObserver' in globalThis
const prefsOf = (over: Partial<MachinePrefs>): MachinePrefs => ({ ...DEFAULT_MACHINE_PREFS, ...over })

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(NOW))
  widgetCalls = []
  const api: Partial<RdApi> = {
    prefs: () => Promise.resolve(prefsOf({ theme: 'light' })),
    onPrefs: (cb) => ((pushPrefs = cb), () => undefined),
    widgetAction: vi.fn(() => Promise.resolve()),
    showMain: vi.fn(),
    barAction: vi.fn(() => Promise.resolve()),
    barClose: vi.fn(),
    barLayout: vi.fn(() => void widgetCalls.push('barLayout')),
    panelTouch: () => undefined,
    barDrag: vi.fn(),
    onBarDragOver: () => () => undefined,
    quickToday: () => Promise.resolve({ today: '2026-11-21', nowMin: null })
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
  vi.useRealTimers()
  delete (window as unknown as { rd?: unknown }).rd
  if (!hadObserver) delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver
})

async function bar(view: WidgetView, mode: BarMode = 'desktop'): Promise<void> {
  act(() => root?.unmount())
  host?.remove()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Bar, { view, mode })))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const mode = (theme: Theme, brightness = 1) => act(() => pushPrefs!(prefsOf({ theme, brightness })))
const WARNS: WarnStep[] = ['none', 'warm', 'five', 'zero']

describe('pasek 6a: ground, line, corners', () => {
  it('okno główne i panel: karta 8 px; pasek pulpitu: bez zaokrągleń (okno) – linia 1 px jako wewnętrzny pierścień, nie obramowanie (wysokość okna ta sama)', async () => {
    await bar(work(), 'main')
    expect(q('bar-main')!.className).toContain('rounded-lg')
    expect(q('bar-main')!.className).toContain('border-line')
    await bar(work(), 'panel')
    expect(q('bar-panel')!.className).toContain('rounded-lg')
    expect(q('bar-panel')!.style.boxShadow).toContain('var(--color-line)')
    await bar(work(), 'desktop')
    expect(q('bar-desktop')!.className).not.toMatch(/\brounded/)
    expect(q('bar-desktop')!.className).not.toMatch(/\bborder\b/)
    expect(q('bar-desktop')!.style.boxShadow).toContain(`inset 0 0 0 1px ${WINDOW_EDGE}`)
  })

  it('tło paska = ton na panelu trybu (jasny i ciemny, ciemny przy każdej jasności)', async () => {
    for (const [theme, steps] of [['light', [1]], ['dark', BRIGHTNESS_STEPS]] as const)
      for (const b of steps) {
        mode(theme, b)
        await bar(work({ warn: 'warm' }))
        expect(q('bar-desktop')!.style.background.toLowerCase(), `${theme}/${b}`).toBe(hexToRgbCss(barBackground('praca', 'warm', false, theme, b, TONE_SETS[work().toneSet].tones)))
      }
  })

  it('pas tonu: 3 px, przy 5 min 4 px, przy 0 min 6 px (stopnie bez ruchu)', async () => {
    const widths = ['none', 'warm', 'five', 'zero'].map((w) => w)
    const px: number[] = []
    for (const warn of widths as WarnStep[]) {
      await bar(work({ warn, color: toneColor('praca', warn) }))
      px.push(Number(/inset (\d+)px 0 0 /.exec(q('bar-desktop')!.style.boxShadow)?.[1]))
    }
    expect(px).toEqual([3, 3, 4, 6])
  })

  it('kropka w kolorze tonu przy nazwie bloku; bez bloku jej nie ma', async () => {
    await bar(work({ color: '#112233' }))
    expect(q('bar-dot')!.style.background).toBe('rgb(17, 34, 51)')
    await bar(work({ block: null }))
    expect(q('bar-dot')).toBeNull()
  })

  it('nazwa bloku i czas: 600 (`font-medium`), czas tabelaryczny (`num`)', async () => {
    await bar(work())
    expect(q('bar-block')!.className).toContain('font-medium')
    expect(q('bar-countdown')!.className).toContain('font-medium')
    expect(q('bar-countdown')!.className).toContain('num')
  })
})

describe('pasek 6a: przyciski', () => {
  it('„Skończyłem” – pełny akcent z tekstem na akcencie; „+ Do Skrzynki” – obrys akcentu; reszta – panel z linią', async () => {
    for (const m of ['desktop', 'panel', 'main'] as const) {
      await bar(work(), m)
      const finished = q('bar-finished')!.className
      expect(finished, m).toContain('bg-accent')
      expect(finished, m).toContain('text-on-accent')
      const quick = q('bar-quick')!.className
      expect(quick, m).toContain('border-accent')
      expect(quick, m).toContain('bg-panel')
      expect(quick, m).not.toContain('bg-accent ')
      for (const id of ['bar-pause', 'bar-extend', 'bar-group-more']) {
        const c = q(id)!.className
        expect(c, `${m}/${id}`).toContain('bg-panel')
        expect(c, `${m}/${id}`).toContain('border-line')
        expect(c, `${m}/${id}`).not.toMatch(/bg-transparent|border-line-strong|border-lamp/)
        expect(c, `${m}/${id}`).toContain('rounded-lg')
      }
    }
  })
})

describe('pasek 6a: linia postępu bloku', () => {
  it('liczona od początku do planowanego końca; stoi w przerwie pod pierwszym wierszem (absolutnie – wysokość paska bez zmian)', async () => {
    await bar(work())
    const line = q('bar-progress')!
    expect(line.dataset.progress).toBe('25')
    expect(line.className).toContain('absolute')
    expect(line.className).toContain('bg-line')
    expect((line.firstElementChild as HTMLElement).className).toContain('bg-accent')
    expect((line.firstElementChild as HTMLElement).style.width).toBe('25%')
    expect(q('bar-head')!.contains(line)).toBe(true)
  })

  it('bez początku albo końca, bez bloku – jej nie ma; po końcu – pełna', async () => {
    await bar(work({ block: { name: 'X', className: 'praca', endsAt: NOW + 5 * MIN } }))
    expect(q('bar-progress')).toBeNull()
    await bar(work({ block: null }))
    expect(q('bar-progress')).toBeNull()
    await bar(work({ block: { name: 'X', className: 'praca', startsAt: NOW - 60 * MIN, endsAt: NOW - 5 * MIN } }))
    expect(q('bar-progress')!.dataset.progress).toBe('100')
  })

  it('blockProgress: ograniczone do 0–1, pusty zakres – nic', () => {
    expect(blockProgress(NOW, NOW + 10 * MIN, NOW - MIN)).toBe(0)
    expect(blockProgress(NOW, NOW + 10 * MIN, NOW + 5 * MIN)).toBe(0.5)
    expect(blockProgress(NOW, NOW, NOW)).toBeNull()
    expect(blockProgress(undefined, NOW, NOW)).toBeNull()
    expect(blockProgress(NOW, null, NOW)).toBeNull()
  })
})

describe('pasek 6a: stopnie ostrzeżeń 15 · 5 · 0 min (D225, D1035)', () => {
  it('kolor odliczania: tekst → ostrzeżenie (15) → niebezpieczeństwo (5, 0 i po końcu); w oknie, panelu i na pasku', async () => {
    expect(WARNS.map((w) => countdownColor(w, false))).toEqual(['text-fg', 'text-warn', 'text-rose', 'text-rose'])
    expect(countdownColor('none', true)).toBe('text-rose')
    for (const m of ['desktop', 'panel', 'main'] as const)
      for (const [warn, cls] of [['none', 'text-fg'], ['warm', 'text-warn'], ['five', 'text-rose'], ['zero', 'text-rose']] as const) {
        await bar(work({ warn }), m)
        expect(q('bar-countdown')!.className, `${m}/${warn}`).toContain(cls)
        expect(q(`bar-${m}`)!.dataset.warn).toBe(warn)
      }
  })

  it('po końcu: „+N min” w niebezpieczeństwie, w jednym kawałku (`data-whole`)', async () => {
    await bar(work({ warn: 'zero', block: { name: 'X', className: 'praca', startsAt: NOW - 60 * MIN, endsAt: NOW - 3 * MIN } }))
    expect(q('bar-countdown')!.className).toContain('text-rose')
    expect(q('bar-countdown')!.querySelector('[data-whole]')!.textContent).toBe('+3 min')
  })

  it('kontrast: tekst, przygaszony, ostrzeżenie (15 min) i niebezpieczeństwo (5, 0 min, po końcu) ≥ 4,5 : 1 na tle każdego stopnia paska – oba tryby, ciemny przy każdej jasności', () => {
    const set = TONE_SETS[ENGINE_TONE_SET].tones
    for (const theme of ['light', 'dark'] as const)
      for (const b of theme === 'light' ? [1] : [...BRIGHTNESS_STEPS])
        for (const tone of Object.keys(TONES) as Tone[])
          for (const warn of WARNS)
            for (const quiet of [false, true]) {
              const bg = barBackground(tone, warn, quiet, theme, b, set)
              const t = THEME_TOKENS[theme]
              const at = `${theme}/${b}/${tone}/${warn}/${quiet}`
              expect(contrast(t.fg, bg), `tekst ${at}`).toBeGreaterThanOrEqual(4.5)
              expect(contrast(t.muted, bg), `przygaszony ${at}`).toBeGreaterThanOrEqual(4.5)
              expect(contrast(t.danger, bg), `niebezpieczeństwo ${at}`).toBeGreaterThanOrEqual(4.5)
              if (warn === 'warm' || warn === 'none') expect(contrast(t.warn, bg), `ostrzeżenie ${at}`).toBeGreaterThanOrEqual(4.5)
            }
  })

  it('kontrast przycisków: tekst na akcencie („Skończyłem”), tekst na panelu, na tle wskazanym i na miękkim akcencie (wciśnięty) – oba tryby', () => {
    for (const theme of ['light', 'dark'] as const)
      for (const b of theme === 'light' ? [1] : [...BRIGHTNESS_STEPS]) {
        const t = THEME_TOKENS[theme]
        expect(contrast(t.onAccent, t.accent), `${theme} na akcencie`).toBeGreaterThanOrEqual(4.5)
        const v = themeVars(theme, b)
        for (const [name, bg] of [['panel', v['--color-panel']], ['wskazany', v['--color-hover']], ['miękki akcent', v['--color-accent-soft']]] as const) expect(contrast(t.fg, bg!), `${theme}/${b} tekst na ${name}`).toBeGreaterThanOrEqual(4.5)
      }
  })
})

describe('pasek 6a: zmiana trybu w locie', () => {
  it('tło paska i linia idą za trybem bez słowa do okna: tylko `barLayout` (rozmiar z treści), żadnego innego wołania okna', async () => {
    mode('light')
    await bar(work())
    const light = q('bar-desktop')!.style.background
    widgetCalls = []
    mode('dark')
    await act(async () => undefined)
    const dark = q('bar-desktop')!.style.background
    expect(dark).not.toBe(light)
    expect(dark.toLowerCase()).toBe(hexToRgbCss(barBackground('praca', 'none', false, 'dark', 1, TONE_SETS[work().toneSet].tones)))
    expect(document.documentElement.dataset.theme).toBe('dark')
    // The line is the style sheet's variable – it follows the mode with the page, the bar's markup has no colour of it.
    expect(q('bar-desktop')!.style.boxShadow).toContain('var(--color-line)')
    expect(widgetCalls.filter((c) => c !== 'barLayout')).toEqual([])
    mode('light')
  })
})

/** `#RRGGBB` as the DOM writes it back (`rgb(r, g, b)`). */
function hexToRgbCss(hex: string): string {
  const n = (i: number) => parseInt(hex.slice(i, i + 2), 16)
  return `rgb(${n(1)}, ${n(3)}, ${n(5)})`
}

