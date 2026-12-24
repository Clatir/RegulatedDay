// @vitest-environment jsdom
/**
 * „Na jutro” at once (D1101): the block's menu has it beside „Przenieś na dzień…” – the same move of the selection without the window
 * (its line with „Cofnij”) – and the phone's sheet footer has it too, the move beside it then shorter („Inny dzień…”), for the same blocks (T6460).
 */
import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { BlockGroupMenu } from '@renderer/features/plan/BlockGroupMenu'
import type { MenuBlock, MenuCtx } from '@renderer/features/plan/groupMenu'
import { judgeBlocks, runBlockGroup } from '@renderer/features/plan/groupRun'
import { tomorrowFor } from '@renderer/features/today/MoveDialogs'
import { SheetFooter } from '@renderer/features/today/TodayPage'
import type { DayModel } from '@renderer/store/day'
import { block as planned, Scenario } from '../unit/engine/dsl'
import { parkedModel, PARKED_DATE } from './parkedModel'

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

describe('„Na jutro” w stopce – te same bloki co w menu (T6460)', () => {
  const DATE = '2026-11-18'
  const NEXT = '2026-11-19'
  function model(date = DATE): DayModel {
    const s = new Scenario({
      date,
      plan: [
        planned({ id: 'run', cat: 'inne', at: '09:00', min: 60 }),
        planned({ id: 'wolny', cat: 'inne', at: '14:00', min: 60 }),
        planned({ id: 'po', cat: 'inne', after: 'wolny', min: 30 }),
        planned({ id: 'sesja', cat: 'sesja', at: '15:30', min: 60, fixed: true, origin: 'session' }),
        planned({ id: 'wyklad', cat: 'inne', at: '17:00', min: 60, fixed: true, origin: 'lecture' }),
        planned({ id: 'zjazd', cat: 'inne', at: '18:00', min: 60, fixed: true, origin: 'zjazd' }),
        planned({ id: 'odwolany', cat: 'inne', at: '20:00', min: 60 })
      ]
    }).start('run', '09:00')
    s.raw({ k: 'block.cancel', block: 'odwolany', at: s.at('09:10'), rule: 'user' }, '09:10')
    const now = s.at('09:30')
    return { date, ctx: s.contextAt(now), state: s.stateAt(now), data: { dayFile: null } } as unknown as DayModel
  }
  const inFooter = (m: DayModel, today: string) => m.ctx.plan.filter((b) => tomorrowFor(m, b, today) != null).map((b) => b.id)
  const inMenu = (m: DayModel, today: string) => m.ctx.plan.filter((b) => judgeBlocks(m, [b.id], today).place!.take > 0).map((b) => b.id)

  it('sesja, wykład, zajęcia zjazdu, blok odwołany, zaczęty i „po bloku” – bez „Na jutro”; zwykły blok – na jutro', () => {
    const m = model()
    expect(inFooter(m, DATE)).toEqual(['wolny'])
    expect(inMenu(m, DATE)).toEqual(['wolny'])
    expect(tomorrowFor(m, m.ctx.plan[1]!, DATE)).toBe(NEXT)
  })

  it('dzień miniony – żaden blok; dzień jutrzejszy – już tam stoją', () => {
    expect(inFooter(model(), NEXT)).toEqual([])
    expect(inMenu(model(), NEXT)).toEqual([])
    expect(inFooter(model(), '2026-11-17')).toEqual([])
  })

  it('blok z listy „Zaparkowane” (zaczęty i niezaczęty) – na jutro, jak jego „Przenieś na…”', () => {
    expect(inFooter(parkedModel(), PARKED_DATE)).toEqual(['a', 'b', 'c'])
    expect(inFooter(parkedModel({ cancelUnstarted: true }), PARKED_DATE)).toEqual(['a', 'c'])
  })
})
