// @vitest-environment jsdom
// D898, D899: „Gęstość” in the phone's settings – „Gęsta” (the default) or „Zwykła”, kept on the phone (`rd.phone.density`), read before the first
// screen, put on `<html data-density>` (the style sheet's rules) and in `useDensity` (the screens' sizes in code: the axis' scale, the lanes, the tiles).
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KeyValue, PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { PhoneSettings } from '../../src/mobile/app/PhoneSettings'
import { applyDensity, DENSITY_WAIT_MS, densityOf, loadDensity, resetDensity, setDensity } from '../../src/mobile/density'
import { useDensity } from '../../src/renderer/store/density'

let kv: Map<string, string>
const store = (): KeyValue => ({ get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) })
const attr = () => document.documentElement.dataset.density

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({ computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.48.0', phoneOut: { on: () => () => undefined }, setNotify: async () => undefined, refreshNoticePermission: () => undefined } as unknown as PhoneHost)
})
beforeEach(() => {
  kv = new Map()
  resetDensity()
})
let root: Root | null = null
let el: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  el?.remove()
  root = el = null
})

describe('gęstość telefonu (D898, D899)', () => {
  it('zapamiętana wartość: „Zwykła” tylko dla „normal”, wszystko inne (też brak) – „Gęsta”', () => {
    expect(densityOf('normal')).toBe('normal')
    expect(densityOf('dense')).toBe('dense')
    expect(densityOf(null)).toBe('dense')
    expect(densityOf('1')).toBe('dense')
  })

  it('start bez zapisu: „Gęsta” na <html> i w store przed pierwszym ekranem', async () => {
    expect(attr()).toBeUndefined()
    await loadDensity(store())
    expect(attr()).toBe('dense')
    expect(useDensity.getState().density).toBe('dense')
  })

  it('start z zapamiętaną „Zwykłą”', async () => {
    kv.set('rd.phone.density', 'normal')
    await loadDensity(store())
    expect(attr()).toBe('normal')
    expect(useDensity.getState().density).toBe('normal')
  })

  it('odczyt bez odpowiedzi: start czeka chwilę i stoi „Gęsta”; późna „Zwykła” ją zastępuje, chyba że wybrano w międzyczasie', async () => {
    vi.useFakeTimers()
    try {
      let answer!: (v: string | null) => void
      const slow: KeyValue = { ...store(), get: () => new Promise<string | null>((r) => (answer = r)) }
      const loading = loadDensity(slow)
      await vi.advanceTimersByTimeAsync(DENSITY_WAIT_MS)
      await loading
      expect(attr()).toBe('dense')
      answer('normal')
      await vi.advanceTimersByTimeAsync(0)
      expect(attr()).toBe('normal')
      resetDensity()
      const again = loadDensity(slow)
      await vi.advanceTimersByTimeAsync(DENSITY_WAIT_MS)
      await again
      setDensity('dense')
      answer('normal')
      await vi.advanceTimersByTimeAsync(0)
      expect(attr()).toBe('dense')
    } finally {
      vi.useRealTimers()
    }
  })

  it('wybór od razu na stronie i w pamięci telefonu (rd.phone.density)', async () => {
    await loadDensity(store())
    setDensity('normal')
    expect(attr()).toBe('normal')
    expect(useDensity.getState().density).toBe('normal')
    await act(async () => undefined)
    expect(kv.get('rd.phone.density')).toBe('normal')
    applyDensity('dense')
    expect(attr()).toBe('dense')
  })

  it('pole „Gęstość” w ustawieniach: Gęsta / Zwykła, domyślnie „Gęsta”; wybór zmienia stronę i zostaje zapamiętany', async () => {
    await loadDensity(store())
    el = document.createElement('div')
    document.body.append(el)
    root = createRoot(el)
    act(() => root!.render(createElement(PhoneSettings)))
    const pick = el.querySelector('[data-testid="phone-density-pick"]')!
    expect([...pick.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Gęsta', 'Zwykła'])
    expect(pick.querySelector('[aria-checked="true"]')!.textContent).toBe('Gęsta')
    act(() => [...pick.querySelectorAll('button')][1]!.click())
    expect(attr()).toBe('normal')
    expect(pick.querySelector('[aria-checked="true"]')!.textContent).toBe('Zwykła')
    await act(async () => undefined)
    expect(kv.get('rd.phone.density')).toBe('normal')
  })
})
