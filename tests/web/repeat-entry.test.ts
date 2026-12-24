// @vitest-environment jsdom
/**
 * „Powtarzaj” in the block's menu (D1102): a series of one block at once – the rules of its day, „Seria ustawiona: …” with „Cofnij” of the
 * whole series; off with the reason for more blocks, for a block of requests, a session or outside the plan; a template's version has none.
 */
import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { BlockGroupMenu } from '@renderer/features/plan/BlockGroupMenu'
import type { MenuBlock, MenuCtx } from '@renderer/features/plan/groupMenu'
import { createSeries } from '@renderer/features/series/seriesActions'
import { blockNotSeries } from '@shared/engine/series'

vi.mock('@renderer/features/series/seriesActions', () => ({ createSeries: vi.fn(async () => ({ answer: true, seriesId: 's1' })) }))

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
  vi.mocked(createSeries).mockClear()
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
// 4 March 2030 is a Monday.
const MONDAY = '2030-03-04'
const block = (id: string, o: Partial<MenuBlock> = {}): MenuBlock => ({ id, categoryId: 'analiza', variantId: null, routine: null, costs: null, state: 'open', movable: true, ...o })

function menu(ids: string[], blocks: MenuBlock[], o: { view?: 'today' | 'week' | 'template' } = {}): ReactElement {
  const view = o.view ?? 'today'
  return createElement(BlockGroupMenu, {
    view,
    menu: { ids, at: { x: 0, y: 0 } },
    onClose: () => undefined,
    blocksOf: () => blocks,
    ctx: view === 'template' ? { ...CTX, template: true } : CTX,
    today: MONDAY,
    ...(view === 'today' ? { where: { date: MONDAY } } : {})
  })
}

const entry = () => q('block-menu-repeat')!
const openSub = () => click(entry())

describe('„Powtarzaj” w menu bloku (D1102)', () => {
  it('reguły od dnia bloku; wybór zakłada serię od razu, dymek mówi regułę', async () => {
    await render(menu(['a'], [block('a')]))
    await openSub()
    const labels = ['daily', 'workdays', 'weekly', 'biweekly', 'monthDay', 'monthWeekday'].map((k) => q(`block-menu-repeat-${k}`)!.textContent)
    expect(labels).toEqual(['codziennie', 'w dni robocze', 'co tydzień w poniedziałek', 'co 2 tygodnie w poniedziałek', '4. dnia każdego miesiąca', 'w pierwszy poniedziałek miesiąca'])
    await click(q('block-menu-repeat-biweekly')!)
    expect(createSeries).toHaveBeenCalledExactlyOnceWith(
      { date: MONDAY, blockId: 'a', rule: { kind: 'weekly', every: 2, days: [1], anchor: '' }, special: expect.any(String), until: null, count: null },
      'Seria ustawiona: co 2 tygodnie w poniedziałek'
    )
  })

  it('w kolumnach „Tygodnia” dzień i blok z klucza', async () => {
    await render(menu(['2030-03-06|b'], [block('2030-03-06|b')], { view: 'week' }))
    await openSub()
    await click(q('block-menu-repeat-daily')!)
    expect(vi.mocked(createSeries).mock.calls[0]![0]).toMatchObject({ date: '2030-03-06', blockId: 'b', rule: { kind: 'daily' } })
  })

  it('wyłączone z powodem: dwa bloki, blok próśb, blok poza planem, zdjęty z planu; szablon – bez pozycji', async () => {
    const reason = () => entry().textContent!
    await render(menu(['a', 'b'], [block('a'), block('b')]))
    expect(entry().getAttribute('aria-disabled')).toBe('true')
    expect(reason()).toContain('Serię zakładasz dla jednego bloku')
    const requests = blockNotSeries({ origin: 'user', requests: ['r1'], task: null })!.message
    for (const [b, why] of [
      [block('a', { notSeries: requests }), 'Blok próśb należy do jednego dnia'],
      [block('a', { notSeries: 'Blok zaczęty poza planem nie powtarza się w serii.' }), 'poza planem'],
      [block('a', { state: 'off' }), 'zdjęty z planu']
    ] as const) {
      await act(async () => root!.render(menu(['a'], [b])))
      expect(entry().getAttribute('aria-disabled'), why).toBe('true')
      expect(reason()).toContain(why)
    }
    await act(async () => root!.render(menu(['a'], [block('a')], { view: 'template' })))
    expect(q('block-menu-repeat')).toBeNull()
  })
})
