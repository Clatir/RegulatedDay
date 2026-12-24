// @vitest-environment jsdom
/**
 * D983 (UX-PC-12): a block paused, nothing in front – the bar's header says „Pauza: <nazwa> · 12 min” (how long it waits paused) in place of
 * „Bez bloku”; „Wznów” stands once: the line „<nazwa> · Wznów · Zaparkuj” right under the row has it, the row gives up its „Wznów: <nazwa>”
 * (only while that line is on view – folded into „⋯”, the row keeps it). The phone's folded line says the same header.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { Bar, type BarMode } from '@renderer/widget/Bar'
import { ALL_BUTTONS, noFolderView, pausedHead, type BarLine, type WidgetView } from '@shared/widget'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const NOW = Date.UTC(2026, 10, 21, 10, 30)
const pausedLine: BarLine = { id: 'paused:a', text: 'Pisanie', dot: true, actions: [{ id: 'start', label: 'Wznów' }, { id: 'park', label: 'Zaparkuj' }] }
/** „Pisanie” paused 12 min ago, nothing in front – „Wznów: Pisanie” would resume it. */
const paused = (over: Partial<WidgetView> = {}): WidgetView => ({
  ...noFolderView(),
  day: '2026-11-21',
  block: null,
  buttons: { ...ALL_BUTTONS, next: false, pause: false, extend: false, finished: false, workEnd: false, start: 'Wznów: Pisanie' },
  paused: { block: 'a', name: 'Pisanie', since: NOW - 12 * 60_000, resumes: true },
  requests: { people: [], running: null, interrupted: null },
  lines: [pausedLine],
  ...over
})

let root: Root | null = null
let host: HTMLElement | null = null
let widgetAction: ReturnType<typeof vi.fn<RdApi['widgetAction']>>
const hadObserver = 'ResizeObserver' in globalThis

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(NOW))
  widgetAction = vi.fn<RdApi['widgetAction']>(() => Promise.resolve())
  const api: Partial<RdApi> = { widgetAction, showMain: vi.fn(), barAction: vi.fn(() => Promise.resolve()), barClose: vi.fn(), barLayout: vi.fn(), panelTouch: () => undefined, barDrag: () => undefined, onBarDragOver: () => () => undefined, quickToday: () => Promise.resolve({ today: '2026-11-21', nowMin: null }) }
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

async function bar(view: WidgetView, mode: BarMode = 'panel', fold?: { opened: boolean; open: (steps?: string) => void }): Promise<void> {
  act(() => root?.unmount())
  host?.remove()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Bar, { view, mode, ...(fold ? { fold } : {}) })))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const all = (text: string) => [...host!.querySelectorAll('button')].filter((b) => b.textContent?.startsWith(text))

describe('D983: pasek w pauzie', () => {
  it('nagłówek „Pauza: <nazwa> · 12 min” zamiast „Bez bloku” (okno, panel, pasek pulpitu)', async () => {
    for (const mode of ['main', 'panel', 'desktop'] as const) {
      await bar(paused(), mode)
      expect(q('bar-block')!.textContent, mode).toBe('Pauza: Pisanie · 12 min')
    }
    // An hour and more – the length's words (`durationLabel`).
    await bar(paused({ paused: { block: 'a', name: 'Pisanie', since: NOW - 75 * 60_000, resumes: true } }))
    expect(q('bar-block')!.textContent).toBe('Pauza: Pisanie · 1 h 15 min')
  })

  it('„Wznów” tylko raz: linia „Pisanie · Wznów · Zaparkuj” ma go, wiersz nie ma „Wznów: Pisanie”', async () => {
    for (const mode of ['main', 'panel', 'desktop'] as const) {
      await bar(paused(), mode)
      expect(all('Wznów').map((b) => b.getAttribute('data-testid')), mode).toEqual(['bar-act-paused-start'])
      expect(q('bar-start')).toBeNull()
      expect(q('bar-act-paused-park')).not.toBeNull()
    }
  })

  it('linia pauzy w „⋯” (dwie inne linie przed nią) – wiersz zostawia „Wznów: Pisanie”, żeby wznowić bez rozwijania', async () => {
    const other = (id: string): BarLine => ({ id: `break:2026-11-21:${id}`, text: 'Przerwa?', dot: true, actions: [{ id: 'break', label: 'Przerwa' }] })
    await bar(paused({ lines: [other('1'), other('2'), pausedLine] }))
    expect(q('bar-start')!.textContent).toBe('Wznów: Pisanie')
    expect(q('bar-line-paused:a')).toBeNull()
  })

  it('linia pauzy w „⋯” – otwarcie „⋯” nie rusza wiersza: „Wznów: Pisanie” zostaje, linia w „⋯” bez drugiego „Wznów” (z „Zaparkuj”)', async () => {
    const other = (id: string): BarLine => ({ id: `break:2026-11-21:${id}`, text: 'Przerwa?', dot: true, actions: [{ id: 'break', label: 'Przerwa' }] })
    await bar(paused({ lines: [other('1'), other('2'), pausedLine] }))
    const row = () => [...q('bar-buttons')!.querySelectorAll('button')].map((b) => b.getAttribute('data-testid'))
    const folded = row()
    await act(async () => void q('bar-group-more')!.click())
    expect(row()).toEqual(folded)
    expect(q('bar-start')!.textContent).toBe('Wznów: Pisanie')
    expect(q('bar-line-paused:a')).not.toBeNull()
    expect(q('bar-act-paused-park')).not.toBeNull()
    expect(all('Wznów').map((b) => b.getAttribute('data-testid'))).toEqual(['bar-start'])
  })

  it('chwila pauzy nieznana (blok bez zakończonego biegu) – sam „Pauza: <nazwa>”, bez minut', async () => {
    expect(pausedHead({ name: 'Pisanie', since: null }, NOW)).toBe('Pauza: Pisanie')
    await bar(paused({ paused: { block: 'a', name: 'Pisanie', since: null, resumes: true } }))
    expect(q('bar-block')!.textContent).toBe('Pauza: Pisanie')
  })

  it('wiersz z „Start: <inny>” (pauza nie jest następna – resumes false) zostaje; nagłówek mówi pauzę', async () => {
    await bar(paused({ buttons: { ...ALL_BUTTONS, next: false, pause: false, extend: false, finished: false, workEnd: false, start: 'Start: Nauka' }, paused: { block: 'a', name: 'Pisanie', since: NOW - 3 * 60_000, resumes: false } }))
    expect(q('bar-block')!.textContent).toBe('Pauza: Pisanie · 3 min')
    expect(q('bar-start')!.textContent).toBe('Start: Nauka')
  })

  it('bez pauzy – „Bez bloku” jak dotąd', async () => {
    await bar(paused({ paused: null, lines: [] }))
    expect(q('bar-block')!.textContent).toBe('Bez bloku')
  })

  it('telefon, zwinięta linia: te same słowa nagłówka', async () => {
    await bar(paused(), 'main', { opened: false, open: () => undefined })
    expect(q('bar-phone-text')!.textContent).toBe('Pauza: Pisanie · 12 min')
  })
})
