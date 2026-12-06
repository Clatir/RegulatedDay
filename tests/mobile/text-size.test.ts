// @vitest-environment jsdom
// D863 (P-30): „Rozmiar tekstu” 100 / 115 / 130 % in the phone's settings – the viewport narrower by the size and scaled to the screen (the whole
// screen grows, every coordinate with it), kept on the phone (`rd.phone.textSize`), read before the first screen.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KeyValue, PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { PhoneSettings } from '../../src/mobile/app/PhoneSettings'
import { applyTextSize, loadTextSize, resetTextSize, setTextSize, TEXT_SIZE_WAIT_MS, textSizeOf, useTextSize, VIEWPORT_100, viewportContent } from '../../src/mobile/textSize'

const meta = () => document.querySelector<HTMLMetaElement>('meta[name="viewport"]')!
let kv: Map<string, string>
const store = (): KeyValue => ({ get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) })

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({ computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.48.0', phoneOut: { on: () => () => undefined }, setNotify: async () => undefined, refreshNoticePermission: () => undefined } as unknown as PhoneHost)
})
beforeEach(() => {
  kv = new Map()
  resetTextSize()
  document.head.innerHTML = `<meta name="viewport" content="${VIEWPORT_100}" />`
  Object.defineProperty(window.screen, 'width', { value: 390, configurable: true })
})
let root: Root | null = null
let el: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  el?.remove()
  root = el = null
})

describe('D1005: znacznik data-text-scaled na <html>', () => {
  it('applyTextSize ustawia go przy 115 / 130 % i zdejmuje przy 100 % – na przekazanym dokumencie', () => {
    const other = document.implementation.createHTMLDocument('inny')
    other.head.innerHTML = `<meta name="viewport" content="${VIEWPORT_100}" />`
    applyTextSize(1.3, other)
    expect(other.documentElement.hasAttribute('data-text-scaled')).toBe(true)
    expect(document.documentElement.hasAttribute('data-text-scaled')).toBe(false)
    applyTextSize(1.15, other)
    expect(other.documentElement.hasAttribute('data-text-scaled')).toBe(true)
    applyTextSize(1, other)
    expect(other.documentElement.hasAttribute('data-text-scaled')).toBe(false)
  })

  it('resetTextSize zdejmuje znacznik z dokumentu, który dostał (ten sam parametr co applyTextSize), a bez parametru – z document', () => {
    const other = document.implementation.createHTMLDocument('inny')
    applyTextSize(1.3, other)
    applyTextSize(1.3)
    expect(document.documentElement.hasAttribute('data-text-scaled')).toBe(true)
    resetTextSize(other)
    expect(other.documentElement.hasAttribute('data-text-scaled')).toBe(false)
    expect(document.documentElement.hasAttribute('data-text-scaled')).toBe(true)
    resetTextSize()
    expect(document.documentElement.hasAttribute('data-text-scaled')).toBe(false)
  })
})

describe('rozmiar tekstu telefonu (D863)', () => {
  it('viewport: 100 % – jak w index.html; 115 % i 130 % – węższy układ powiększony do szerokości ekranu', () => {
    expect(viewportContent(1, 390)).toBe(VIEWPORT_100)
    expect(viewportContent(1.15, 390)).toBe('width=339, initial-scale=1.1504, minimum-scale=1.1504, maximum-scale=1.1504, viewport-fit=cover')
    expect(viewportContent(1.3, 390)).toBe('width=300, initial-scale=1.3, minimum-scale=1.3, maximum-scale=1.3, viewport-fit=cover')
    expect(viewportContent(1.3, 375)).toBe('width=288, initial-scale=1.3021, minimum-scale=1.3021, maximum-scale=1.3021, viewport-fit=cover')
  })

  it('zapamiętana wartość: tylko jedna z trzech, inaczej 100 %', () => {
    expect(textSizeOf('1.3')).toBe(1.3)
    expect(textSizeOf('1.15')).toBe(1.15)
    expect(textSizeOf('2')).toBe(1)
    expect(textSizeOf(null)).toBe(1)
  })

  it('start: zapamiętany rozmiar na stronie przed pierwszym ekranem', async () => {
    kv.set('rd.phone.textSize', '1.3')
    await loadTextSize(store())
    expect(meta().content).toContain('width=300')
    expect(useTextSize.getState().size).toBe(1.3)
  })

  it('odczyt bez odpowiedzi: start czeka najwyżej chwilę (pierwszy ekran nie jest pusty); rozmiar przychodzi, gdy odczyt odpowie (T4792)', async () => {
    vi.useFakeTimers()
    try {
      let answer!: (v: string | null) => void
      const slow: KeyValue = { ...store(), get: () => new Promise<string | null>((r) => (answer = r)) }
      let started = false
      const loading = loadTextSize(slow).then(() => (started = true))
      await vi.advanceTimersByTimeAsync(TEXT_SIZE_WAIT_MS - 1)
      expect(started).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      await loading
      expect(started).toBe(true)
      expect(meta().content).toBe(VIEWPORT_100)
      answer('1.3')
      await vi.advanceTimersByTimeAsync(0)
      expect(meta().content).toContain('width=300')
      expect(useTextSize.getState().size).toBe(1.3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('odczyt odpowiada po wyborze w ustawieniach: wybór zostaje (T4792)', async () => {
    vi.useFakeTimers()
    try {
      let answer!: (v: string | null) => void
      const slow: KeyValue = { ...store(), get: () => new Promise<string | null>((r) => (answer = r)) }
      const loading = loadTextSize(slow)
      await vi.advanceTimersByTimeAsync(TEXT_SIZE_WAIT_MS)
      await loading
      setTextSize(1.15)
      answer('1.3')
      await vi.advanceTimersByTimeAsync(0)
      expect(useTextSize.getState().size).toBe(1.15)
      expect(meta().content).toContain('width=339')
    } finally {
      vi.useRealTimers()
    }
  })

  it('pole „Rozmiar tekstu” w ustawieniach telefonu: 100 / 115 / 130 %; wybór zmienia stronę od razu i zostaje zapamiętany', async () => {
    await loadTextSize(store())
    el = document.createElement('div')
    document.body.append(el)
    root = createRoot(el)
    act(() => root!.render(createElement(PhoneSettings)))
    const pick = el.querySelector('[data-testid="phone-text-size-pick"]')!
    expect([...pick.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['100 %', '115 %', '130 %'])
    expect(pick.querySelector('[aria-checked="true"]')!.textContent).toBe('100 %')
    act(() => [...pick.querySelectorAll('button')][1]!.click())
    expect(meta().content).toContain('width=339')
    expect(pick.querySelector('[aria-checked="true"]')!.textContent).toBe('115 %')
    await act(async () => undefined)
    expect(kv.get('rd.phone.textSize')).toBe('1.15')
    act(() => applyTextSize(1))
    expect(meta().content).toBe(VIEWPORT_100)
  })
})
