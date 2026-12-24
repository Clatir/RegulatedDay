// @vitest-environment jsdom
/**
 * „Na jutro” at once (D1101): the block's menu has it beside „Przenieś na dzień…” – the same move of the selection without the window
 * (its line with „Cofnij”) – and the phone's sheet footer has it too, the move beside it then shorter („Inny dzień…”).
 */
import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { BlockGroupMenu } from '@renderer/features/plan/BlockGroupMenu'
import type { MenuBlock, MenuCtx } from '@renderer/features/plan/groupMenu'
import { runBlockGroup } from '@renderer/features/plan/groupRun'
import { SheetFooter } from '@renderer/features/today/TodayPage'

vi.mock('@renderer/features/plan/groupRun', async (load) => ({ ...(await load<typeof import('@renderer/features/plan/groupRun')>()), runBlockGroup: vi.fn(async () => true) }))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe(): void {}
    disconnect(): void {}
  }
})

let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  vi.mocked(runBlockGroup).mockClear()
})

async function render(el: ReactElement): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
}

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true })))

const CTX: MenuCtx = { groups: [], variantsOf: () => [], kindOf: () => 'other', routines: [] }
const block = (id: string): MenuBlock => ({ id, categoryId: 'analiza', variantId: null, routine: null, costs: null, state: 'open', movable: true })
const TODAY = '2030-03-04'

function menu(ids: string[], where?: { date: string }): ReactElement {
  return createElement(BlockGroupMenu, {
    view: where ? 'today' : 'week',
    menu: { ids, at: { x: 0, y: 0 } },
    onClose: () => undefined,
    blocksOf: (xs: readonly string[]) => xs.map(block),
    ctx: CTX,
    today: TODAY,
    ...(where ? { where } : {})
  })
}

describe('„Na jutro” w menu bloku (D1101)', () => {
  it('stoi zaraz za „Przenieś na dzień…” i przenosi na jutro bez okna', async () => {
    await render(menu(['a'], { date: TODAY }))
    const rows = [...document.querySelectorAll('[data-testid^="block-menu-"]')].map((e) => e.getAttribute('data-testid'))
    expect(rows.indexOf('block-menu-tomorrow')).toBe(rows.indexOf('block-menu-moveto') + 1)
    expect(q('block-menu-tomorrow')!.textContent).toContain('Na jutro')
    await click(q('block-menu-tomorrow')!)
    expect(runBlockGroup).toHaveBeenCalledExactlyOnceWith('today', ['a'], { kind: 'moveTo', date: '2030-03-05' }, { date: TODAY })
    expect(q('group-move')).toBeNull()
  })

  it('bloki już jutrzejsze (dzień osi i kolumny „Tygodnia”) – wyłączona z powodem', async () => {
    await render(menu(['a'], { date: '2030-03-05' }))
    expect(q('block-menu-tomorrow')!.getAttribute('aria-disabled')).toBe('true')
    await act(async () => root!.render(menu(['2030-03-05|a', '2030-03-05|b'])))
    expect(q('block-menu-tomorrow')!.getAttribute('aria-disabled')).toBe('true')
    await act(async () => root!.render(menu(['2030-03-05|a', '2030-03-06|b'])))
    expect(q('block-menu-tomorrow')!.getAttribute('aria-disabled')).not.toBe('true')
    await click(q('block-menu-tomorrow')!)
    expect(runBlockGroup).toHaveBeenCalledExactlyOnceWith('week', ['2030-03-05|a', '2030-03-06|b'], { kind: 'moveTo', date: '2030-03-05' }, undefined)
  })
})

describe('„Na jutro” w stopce bloku na telefonie (D1101)', () => {
  const props = { block: 'a', main: { kind: 'start' as const, label: 'Start' }, seen: [{}], onMain: () => Promise.resolve(true) }

  it('„Na jutro” i „Inny dzień…” – jedno dotknięcie przenosi, drugie w trakcie nic nie robi', async () => {
    let done: (ok: boolean) => void = () => undefined
    const onTomorrow = vi.fn(() => new Promise<boolean>((r) => (done = r)))
    const onMove = vi.fn()
    await render(createElement(SheetFooter, { ...props, onTomorrow, onMove }))
    const button = q('block-tomorrow') as HTMLButtonElement
    expect(button.textContent).toBe('Na jutro')
    expect(q('block-move')!.textContent).toBe('Inny dzień…')
    await click(button)
    await click(button)
    expect(onTomorrow).toHaveBeenCalledTimes(1)
    expect(onMove).not.toHaveBeenCalled()
    await act(async () => done(false))
    await click(q('block-move')!)
    expect(onMove).toHaveBeenCalledTimes(1)
  })
})
