// @vitest-environment jsdom
/**
 * Podpis energii na żywo (N19, `TrialCaption`) w wąskiej kolumnie (P08, T5862): całe zdanie nie jest jedną całością bez łamania (`.num` na całym
 * podpisie – nowrap ucinał „→ 44 (G)” i „· przyjęte” w kolumnie „Tygodnia”); całością są tylko liczby „52 → 44 (G)” (`<Whole>` z `num`),
 * reszta zawija się między słowami. Tekst bez zmian (`trialText`).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { TrialCaption, trialText } from '@renderer/features/plan/TrialCaption'
import type { TrialShown } from '@renderer/features/plan/trialEnergy'

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})

const shown = (assumed: boolean) => ({ before: 52, after: 44, pool: 'head', assumed, fresh: true }) as unknown as TrialShown

function render(t: TrialShown): HTMLElement {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(TrialCaption, { shown: t })))
  return host.querySelector<HTMLElement>('[data-testid="energy-trial"]')!
}

describe('podpis energii na żywo – zawija się między słowami (T5862)', () => {
  it('podpis bez `num` (nie jest jedną całością); liczby „52 → 44 (G)” – całość z `num`; tekst jak `trialText`', () => {
    for (const assumed of [false, true]) {
      const caption = render(shown(assumed))
      expect(caption.className.split(' ')).not.toContain('num')
      const numbers = caption.querySelector<HTMLElement>('[data-whole]')!
      expect(numbers.textContent).toBe('52 → 44 (G)')
      expect(numbers.className).toBe('num')
      expect(caption.textContent).toBe(trialText(shown(assumed)))
      act(() => root!.unmount())
      host!.remove()
      root = host = null
    }
  })
})
