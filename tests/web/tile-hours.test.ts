// @vitest-environment jsdom
/**
 * D1009 (UX-PC-7): the hours of a tile of „Tydzień” – whole or not at all (`TileHours`). The observer of the width calls the measure of the latest render:
 * the room the cost keeps in the corner (`padRight`) of a tile that got its cost later is not the one of the first render.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { TileHours } from '@renderer/features/week/TileHours'

const watchers: Array<() => void> = []
class FakeObserver {
  constructor(private cb: () => void) {
    watchers.push(cb)
  }
  observe(): void {}
  disconnect(): void {}
}

/** The width of the hours (60 px) and of the row (`row.width`), as the browser would measure them. */
const row = { width: 100 }
let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  watchers.length = 0
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  row.width = 100
})

async function show(padRight?: number) {
  vi.stubGlobal('ResizeObserver', FakeObserver)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const width = this.hasAttribute('data-tile-time') ? 60 : row.width
    return { width, height: 14, top: 0, left: 0, right: width, bottom: 14, x: 0, y: 0, toJSON: () => ({}) }
  })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  const render = (p?: number) => act(async () => root!.render(createElement(TileHours, { clock: '09:00–09:45', kind: 'Analiza', padRight: p, testId: 'h' })))
  await render(padRight)
  return render
}
const hidden = () => host!.querySelector('[data-tile-time]')!.hasAttribute('data-hidden')

describe('godzina kafelka „Tygodnia”', () => {
  it('mieści się (z miejscem kosztu) – jest; nie mieści się – znika, rodzaj zostaje', async () => {
    const render = await show(0)
    expect(hidden()).toBe(false)
    expect(host!.querySelector('[data-testid="h"]')!.textContent).toBe('09:00–09:45 · Analiza')
    await render(50)
    expect(hidden()).toBe(true)
    expect(host!.querySelector('[data-testid="h"]')!.textContent).toContain('Analiza')
  })

  it('obserwator mierzy z miejscem kosztu z ostatniego renderu (kafelek, który dostał koszt później), nie z pierwszego', async () => {
    const render = await show(undefined)
    expect(hidden()).toBe(false)
    await render(50)
    expect(hidden()).toBe(true)
    // Okno zmienia szerokość bez nowego renderu, ale wynik się nie zmienia (60 px godziny + 50 px kosztu w 100 px): godzina nie mruga – z miejscem kosztu pierwszego renderu
    // (brak kosztu) obserwator pokazałby ją na chwilę (zmiana atrybutu), zanim następny render ją schowa.
    const changes: string[] = []
    const seen = new MutationObserver((list) => list.forEach((m) => changes.push(m.attributeName ?? '')))
    seen.observe(host!, { attributes: true, subtree: true, attributeFilter: ['data-hidden', 'class'] })
    await act(async () => watchers.forEach((w) => w()))
    seen.takeRecords().forEach((m) => changes.push(m.attributeName ?? ''))
    seen.disconnect()
    expect(changes).toEqual([])
    expect(hidden()).toBe(true)
    // Szerzej – mieści się.
    row.width = 130
    await act(async () => watchers.forEach((w) => w()))
    expect(hidden()).toBe(false)
  })
})
