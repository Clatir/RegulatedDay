// @vitest-environment jsdom
/**
 * D982 (UX-PC-10): every button of the bar without words has a hint on hover in the words of the icon's panel's footer – „↗” „Otwórz okno główne”, „×”
 * „Schowaj pasek pulpitu (z Shift – zakończ aplikację)”, the handle ⠿ „Przeciągnij, żeby przesunąć pasek · dwuklik – okno główne”, „⋯” „Więcej
 * działań”. A native tooltip is a window of its own over every other (D229) – the hint is drawn in the bar itself, over its first line (never over
 * the buttons beside the one under the cursor), one line, without changing the bar's height. The handle is always seen (the muted text, ≥ 3 : 1 –
 * no opacity), „↗” and „×” 24 × 24 px.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { Bar, type BarMode } from '@renderer/widget/Bar'
import { barBackground, contrast, THEME_TOKENS, TONE_SETS, TONES, type Tone, type WarnStep } from '@shared/theme'
import { ALL_BUTTONS, noFolderView, type WidgetView } from '@shared/widget'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const work = (over: Partial<WidgetView> = {}): WidgetView => ({
  ...noFolderView(),
  day: '2026-11-21',
  block: { name: 'Pisanie', className: 'praca', endsAt: Date.UTC(2026, 10, 21, 11, 0) },
  buttons: { ...ALL_BUTTONS, nextName: 'Nauka' },
  requests: { people: [], running: null, interrupted: null },
  lines: [],
  ...over
})

let root: Root | null = null
let host: HTMLElement | null = null
const hadObserver = 'ResizeObserver' in globalThis

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-21T10:30:00Z'))
  const api: Partial<RdApi> = { widgetAction: vi.fn(() => Promise.resolve()), showMain: vi.fn(), barAction: vi.fn(() => Promise.resolve()), barClose: vi.fn(), barLayout: vi.fn(), panelTouch: () => undefined, barDrag: vi.fn(), onBarDragOver: () => () => undefined, quickToday: () => Promise.resolve({ today: '2026-11-21', nowMin: null }) }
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

async function bar(view: WidgetView, mode: BarMode = 'desktop'): Promise<void> {
  act(() => root?.unmount())
  host?.remove()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Bar, { view, mode })))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const over = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('pointerover', { bubbles: true })))
const out = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body })))

const HINTS = [
  ['bar-open-main', 'Otwórz okno główne'],
  ['bar-close', 'Schowaj pasek pulpitu (z Shift – zakończ aplikację)'],
  ['bar-drag', 'Przeciągnij, żeby przesunąć pasek · dwuklik – okno główne'],
  ['bar-group-more', 'Więcej działań']
] as const

describe('D982: podpowiedzi przycisków paska', () => {
  it('kursor nad „↗”, „×”, ⠿ i „⋯” rysuje podpowiedź w samym pasku – nad pierwszą linią, nie w rogu przy sąsiadach; zjechanie ją chowa', async () => {
    for (const view of [work(), noFolderView()]) {
      await bar(view)
      for (const [id, text] of HINTS) {
        if (!q(id)) continue
        expect(q('bar-hint'), id).toBeNull()
        over(q(id)!)
        const hint = q('bar-hint')!
        expect(hint.textContent, id).toBe(text)
        expect(hint.className).toContain('absolute')
        expect(hint.className).toContain('pointer-events-none')
        expect(hint.className).toContain('truncate')
        expect(q('bar-corner')!.contains(hint), id).toBe(false)
        out(q(id)!)
        expect(q('bar-hint'), id).toBeNull()
      }
    }
  })

  it('„⋯” ma podpowiedź także w oknie głównym i w panelu', async () => {
    for (const mode of ['main', 'panel'] as const) {
      await bar(work(), mode)
      over(q('bar-group-more')!)
      expect(q('bar-hint')!.textContent, mode).toBe('Więcej działań')
    }
  })

  it('podpowiedź znika po puszczeniu, przerwaniu wskaźnika, utracie fokusu i schowaniu okna', async () => {
    await bar(work())
    for (const end of [
      () => q('bar-open-main')!.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0 })),
      () => q('bar-open-main')!.dispatchEvent(new MouseEvent('pointercancel', { bubbles: true })),
      () => window.dispatchEvent(new Event('blur')),
      () => document.dispatchEvent(new Event('visibilitychange'))
    ]) {
      over(q('bar-open-main')!)
      expect(q('bar-hint')).not.toBeNull()
      act(() => void end())
      expect(q('bar-hint')).toBeNull()
    }
  })

  it('przeciąganie zaczęte samym ruchem (wciśnięcie nie doszło do strony, T1500) chowa „Przeciągnij…”; w trakcie podpowiedź nie wraca', async () => {
    await bar(work())
    const grip = q('bar-drag')!
    const move = (buttons: number) => {
      const e = new MouseEvent('pointermove', { bubbles: true, buttons })
      Object.defineProperty(e, 'pointerType', { value: 'mouse' })
      Object.defineProperty(e, 'pointerId', { value: 1 })
      act(() => void grip.dispatchEvent(e))
    }
    over(grip)
    expect(q('bar-hint')!.textContent).toBe('Przeciągnij, żeby przesunąć pasek · dwuklik – okno główne')
    move(0)
    move(1)
    expect(window.rd.barDrag).toHaveBeenCalledWith('start', 'move')
    expect(q('bar-hint')).toBeNull()
    // The bar follows the cursor: the pointer comes over the handle again – no hint over the moving bar.
    out(grip)
    over(grip)
    expect(q('bar-hint')).toBeNull()
  })

  it('„↗” i „×” 24 × 24 px; uchwyt ⠿ stale widoczny bez przezroczystości – kolor przygaszonego tekstu', async () => {
    await bar(work())
    for (const id of ['bar-open-main', 'bar-close']) {
      expect(q(id)!.className, id).toContain('h-6')
      expect(q(id)!.className, id).toContain('w-6')
      expect(q(id)!.className, id).not.toContain('h-5')
    }
    const grip = q('bar-drag')!
    expect(grip.className).toContain('text-muted')
    expect(grip.className).not.toMatch(/(^|\s)(group-hover:)?opacity-/)
  })

  it('kontrast uchwytu (tekst przygaszony) ≥ 3 : 1 na każdym tle paska, w obu trybach (w ciemnym przy każdej jasności)', () => {
    for (const theme of ['light', 'dark'] as const)
      for (const brightness of [0.5, 0.75, 1])
        for (const set of Object.values(TONE_SETS))
          for (const tone of Object.keys(TONES) as Tone[])
            for (const warn of ['none', 'warm', 'five', 'zero'] as WarnStep[])
              for (const quiet of [false, true]) expect(contrast(THEME_TOKENS[theme].muted, barBackground(tone, warn, quiet, theme, brightness, set.tones)), `${theme}/${tone}/${warn}/${quiet}/${brightness}`).toBeGreaterThanOrEqual(3)
  })
})
