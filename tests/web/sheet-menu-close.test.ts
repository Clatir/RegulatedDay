// @vitest-environment jsdom
/**
 * Arkusz menu na telefonie (P-25, D846): „×” w nagłówku zamyka bez wyboru, jest uchwyt do ściągnięcia w dół, nad arkuszem zostaje co
 * najmniej 44 pt tła (wysokość arkusza z odjętym paskiem stanu). Na komputerze – menu przy wskaźniku, bez tego.
 */
import { act, createElement, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { CompactContext } from '@renderer/components/compact'
import { ContextMenu, type MenuEntry } from '@renderer/components/ContextMenu'
import { SHEET_TOP_BACKDROP_PX } from '@renderer/components/sheet'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const entries = (picked: string[]): MenuEntry[] => [{ label: 'Odwołaj', onPick: () => picked.push('cancel'), testId: 'm-cancel' }]
function Host({ picked }: { picked: string[] }) {
  const [open, setOpen] = useState(true)
  return open ? createElement(ContextMenu, { title: 'Zmień 1 blok', at: { x: 10, y: 10 }, items: entries(picked), onClose: () => setOpen(false), testId: 'm' }) : null
}
function mount(compact: boolean, picked: string[]) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(Host, { picked }))))
}

describe('arkusz menu: „×”, uchwyt i 44 pt tła (D846)', () => {
  it('„×” (44 pt) zamyka menu bez wyboru; uchwyt do ściągnięcia jest', () => {
    const picked: string[] = []
    mount(true, picked)
    expect(q('sheet-grip')).not.toBeNull()
    expect(q('sheet-close')?.getAttribute('aria-label')).toBe('Zamknij')
    expect(q('sheet-close')!.className).toContain('h-[44px]')
    click(q('sheet-close')!)
    expect(q('m-sheet')).toBeNull()
    expect(picked).toEqual([])
  })

  it('wysokość arkusza zostawia co najmniej 44 pt tła nad nim i pasek stanu', () => {
    mount(true, [])
    const sheet = q('m-sheet')!.querySelector<HTMLElement>('[role="dialog"]')!
    // (jsdom's CSS parser garbles `env()` – the real layout is in `tel6.spec.ts`: the sheet's top ≥ 44.)
    expect(SHEET_TOP_BACKDROP_PX).toBe(44)
    expect(sheet.style.maxHeight).toContain('44px')
  })

  it('na komputerze menu nie jest arkuszem: bez „×” i uchwytu', () => {
    mount(false, [])
    expect(q('m-sheet')).toBeNull()
    expect(q('sheet-close')).toBeNull()
  })
})
