// @vitest-environment jsdom
// Dryf FI #3, #6: każde okno komputera (`main.tsx` – okno główne, pasek pulpitu, panel ikony, „Do Skrzynki”, dźwięk) ma granicę błędów
// w korzeniu – wyjątek przy rysowaniu, którego nie wzięła granica wewnątrz, nie zostawia białego okna; pasek i panel – jedna linia
// z „Spróbuj ponownie” (D72).
import { act } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'

const broke = vi.hoisted(() => () => {
  throw new Error('widok pękł')
})
vi.mock('@renderer/widget/DesktopBarApp', () => ({ DesktopBarApp: broke }))
vi.mock('@renderer/widget/PanelApp', () => ({ PanelApp: broke }))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.resetModules()
})

async function start(view: 'bar' | 'panel'): Promise<HTMLElement> {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  document.body.innerHTML = '<div id="root"></div>'
  ;(window as unknown as { rd: RdApi }).rd = new Proxy({ view } as unknown as RdApi, {
    get: (t, name) => (name === 'view' ? view : String(name).startsWith('on') ? () => () => undefined : () => new Promise(() => undefined))
  })
  await act(async () => {
    await import('@renderer/main')
  })
  return document.getElementById('root')!
}

describe('dryf FI #3, #6: granica w korzeniu każdego okna komputera', () => {
  for (const view of ['bar', 'panel'] as const)
    it(`${view}: wyjątek przy rysowaniu – linia „Ten widok napotkał błąd” z „Spróbuj ponownie”, nie pusty korzeń`, async () => {
      const root = await start(view)
      expect(root.querySelector('[data-testid="error-boundary"]')?.textContent).toContain('Ten widok napotkał błąd')
      expect(root.querySelector('[data-testid="error-boundary-retry"]')).not.toBeNull()
    })
})
