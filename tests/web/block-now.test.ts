// @vitest-environment jsdom
/**
 * 1.39.0 in the block's panel of „Dziś” (D666, D670): the block running in front has „Skończyłem: <nazwa>” – the bar's action with the block's id
 * (its „Skończono: … · Cofnij” stands in the bar); a block of today gone by not begun – also behind, also with the energy module off – has
 * „Odbył się wg planu”, the write of „Potwierdź minione wg planu” with one „Cofnij” in the toast. Another day – neither.
 */
import { readFileSync } from 'node:fs'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import type { PlanBlock } from '@shared/model/plan'
import { BlockNowActions, blockNowOf, frontBlock } from '@renderer/features/today/blockNow'
import { HAPPENED_LABEL } from '@renderer/features/plan/groupMenu'
import type { DayModel } from '@renderer/store/day'
import { useUi } from '@renderer/store/ui'
import { block, Scenario } from '../unit/engine/dsl'

const DATE = '2026-11-30'
const plan: PlanBlock[] = [
  { ...block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), origin: 'user' },
  { ...block({ id: 'w', cat: 'inne', at: '08:30', min: 30, bg: true }), origin: 'user' },
  { ...block({ id: 'b', cat: 'inne', at: '10:00', min: 60 }), origin: 'user' },
  { ...block({ id: 'c', cat: 'inne', at: '13:00', min: 60 }), origin: 'user' }
]

function model(now: string, o: { energy?: boolean; started?: string; behind?: string; parked?: string } = {}): DayModel {
  const s = new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
  if (o.parked) s.raw({ k: 'block.park', block: 'a', at: s.at(o.parked), rule: 'user' }, o.parked)
  if (o.started) s.start('b', o.started)
  if (o.behind) s.start('c', o.behind, { bg: true })
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  const energy = computeEnergy(ctx, state, { moduleOn: o.energy !== false })
  return { date: DATE, ctx, state, energy } as unknown as DayModel
}

let root: Root | null = null
let host: HTMLElement | null = null
const rd = {
  widgetAction: vi.fn(async () => undefined),
  confirmPast: vi.fn(async (_day: string, ids: string[]) => ({ ok: true, why: null, confirm: null, written: ids.flatMap((id) => [`${id}-s`, `${id}-e`]), taken: ids, skipped: [] as string[] })),
  undoConfirmPast: vi.fn(async () => ({ ok: true, why: null, confirm: null, restored: ['a'], kept: [] as string[] }))
}
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  rd.widgetAction.mockClear()
  rd.confirmPast.mockClear()
  rd.undoConfirmPast.mockClear()
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd as unknown as Partial<RdApi>
  useUi.setState({ toasts: [] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})
async function mount(props: Parameters<typeof BlockNowActions>[0]) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(BlockNowActions, props)))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('panel bloku „Dziś” (D666, D670)', () => {
  it('blockNowOf: blok z przodu; minione niezaczęte – także w tle i bez modułu energii; inny dzień – nic', () => {
    const m = model('10:30', { started: '10:00' })
    const pause = { pausable: 'b', resumable: new Set(), toFront: new Set() }
    expect(blockNowOf(m, DATE)).toEqual({ front: 'b', behind: new Set(), parkable: new Set(['b']), past: new Set(['a', 'w']), endAt: expect.any(Map), ...pause })
    expect(blockNowOf(model('10:30', { started: '10:00', energy: false }), DATE)).toEqual({ front: 'b', behind: new Set(), parkable: new Set(['b']), past: new Set(['a', 'w']), endAt: expect.any(Map), ...pause })
    expect(blockNowOf(m, '2026-12-01')).toEqual({ front: null, behind: new Set(), parkable: new Set(), past: new Set(), endAt: new Map(), pausable: null, resumable: new Set(), toFront: new Set() })
    // D675: a block running behind; a block parked before its hour gets no „Odbył się wg planu”.
    expect(blockNowOf(model('10:30', { started: '10:00', behind: '10:10', parked: '07:00' }), DATE)).toEqual({ front: 'b', behind: new Set(['c']), parkable: new Set(['b', 'c']), past: new Set(['w']), endAt: expect.any(Map), pausable: 'b', resumable: new Set(), toFront: new Set() })
  })

  it('„Skończyłem: <nazwa>” bloku z przodu – akcja paska z id bloku', async () => {
    const now = blockNowOf(model('10:30', { started: '10:00' }), DATE)
    await mount({ now, id: 'b', name: 'Pisanie raportu', date: DATE })
    expect(q('block-finish')!.textContent).toBe('Skończyłem: Pisanie raportu')
    expect(q('block-happened')).toBeNull()
    await act(async () => void q('block-finish')!.click())
    expect(rd.widgetAction).toHaveBeenCalledWith('finished', 'b')
    // D682: „Zaparkuj” of the running block – the bar's action with its id („Zaparkowano: … · Cofnij” in the bar).
    expect(q('block-park')!.textContent).toBe('Zaparkuj')
    await act(async () => void q('block-park')!.click())
    expect(rd.widgetAction).toHaveBeenLastCalledWith('park', 'b')
  })

  it('„Odbył się wg planu” minionego niezaczętego – zapis jak „Potwierdź minione wg planu”, dymek z „Cofnij”', async () => {
    const now = blockNowOf(model('10:30', { started: '10:00' }), DATE)
    await mount({ now, id: 'w', name: 'W tle', date: DATE })
    expect(q('block-finish')).toBeNull()
    expect(q('block-park')).toBeNull()
    expect(q('block-happened')!.textContent).toBe(HAPPENED_LABEL)
    await act(async () => void q('block-happened')!.click())
    expect(rd.confirmPast).toHaveBeenCalledWith(DATE, ['w'])
    const t = useUi.getState().toasts.at(-1)!
    expect(t.text).toBe('Potwierdzono wg planu: 1 blok')
    expect(t.action?.label).toBe('Cofnij')
    await act(async () => void (await t.action!.run()))
    expect(rd.undoConfirmPast).toHaveBeenCalledWith(DATE, ['w-s', 'w-e'])
  })

  it('blok przyszły – żadnego z przycisków', async () => {
    await mount({ now: blockNowOf(model('10:30', { started: '10:00' }), DATE), id: 'c', name: 'Później', date: DATE })
    expect(q('block-finish')).toBeNull()
    expect(q('block-happened')).toBeNull()
  })

  it('„Dziś” podaje je panelowi bloku i menu kafelka', () => {
    const page = readFileSync('src/renderer/features/today/TodayPage.tsx', 'utf8')
    expect(page).toMatch(/<BlockNowActions /)
    expect(page).toMatch(/blockNowOf\(model, today\)/)
    expect(readFileSync('src/renderer/features/plan/BlockGroupMenu.tsx', 'utf8')).toMatch(/finish: finishBlock/)
  })
})

describe('D714: „Pauza” / „Wznów” w panelu bloku', () => {
  it('blok z przodu – „Pauza” (akcja paska `pause` z id bloku); blok w tle i inny – bez niej', async () => {
    const now = blockNowOf(model('10:30', { started: '10:00', behind: '10:10' }), DATE)
    expect(now.pausable).toBe('b')
    await mount({ now, id: 'b', name: 'Raport', date: DATE })
    expect(q('block-pause')!.textContent).toBe('Pauza')
    await act(async () => void q('block-pause')!.click())
    expect(rd.widgetAction).toHaveBeenLastCalledWith('pause', 'b')
    act(() => root!.unmount())
    host!.remove()
    await mount({ now, id: 'c', name: 'W tle', date: DATE })
    expect(q('block-pause')).toBeNull()
  })

  it('zapauzowany – na liście „Wznów” (`resumable`); po nocy (pora snu) i bez bloku z przodu – bez „Pauzy”', () => {
    const s = new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null).start('b', '10:00').pause('b', '10:20')
    const ctx = s.contextAt(s.at('10:30'))
    const state = computeDay(ctx)
    const m = { date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel
    const now = blockNowOf(m, DATE)
    expect(now.pausable).toBeNull()
    expect(now.resumable).toEqual(new Set(['b']))
  })
})

describe('D714, przegląd xhigh r3: „Wznów” menu kafelka tylko na warunkach paska (`resumable`)', () => {
  const pausedAt = (now: string, more: (s: Scenario) => Scenario = (s) => s) => {
    const s = more(new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null).start('b', '10:00').pause('b', '10:20'))
    const ctx = s.contextAt(s.at(now))
    const state = computeDay(ctx)
    return blockNowOf({ date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel, DATE)
  }
  it('zapauzowany bez niczego z przodu – „Wznów”', () => {
    expect(pausedAt('10:30').resumable).toEqual(new Set(['b']))
  })
  it('biegnie prośba, która przerwała blok – bez „Wznów” (wróci po „Koniec”); prośba, która go nie przerwała – „Wznów” jak w pasku', () => {
    const interrupting = (s: Scenario) => s.raw({ k: 'request.start', request: 'r1', at: s.at('10:25'), mode: 'now', person: null, estimateMin: null, hardEndAt: null, interrupts: 'b' }, '10:25')
    expect(pausedAt('10:30', interrupting).resumable).toEqual(new Set())
    expect(pausedAt('10:30', (s) => s.request('r1', '10:25', null)).resumable).toEqual(new Set(['b']))
  })
  it('otwarte „Odcinam się” – bez „Wznów”', () => {
    expect(pausedAt('10:30', (s) => s.disconnect('10:25', null)).resumable).toEqual(new Set())
  })
  it('inny blok z przodu – bez „Wznów” zapauzowanego', () => {
    expect(pausedAt('10:30', (s) => s.start('a', '10:25')).resumable).toEqual(new Set())
  })
  it('noc (po porze snu) – bez „Wznów”', () => {
    expect(pausedAt('22:30').resumable).toEqual(new Set())
  })
  it('po porze snu blok z przodu – bez „Pauzy” (`pausable` null)', () => {
    const s = new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null).start('c', '21:30')
    const ctx = s.contextAt(s.at('22:30'))
    const state = computeDay(ctx)
    const now = blockNowOf({ date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel, DATE)
    expect(now.front).toBe('c')
    expect(now.pausable).toBeNull()
  })
})

describe('„Na pierwszy plan” (D1025)', () => {
  /** A group begun at 10:00: `b` in front, `c` behind as a block of the group; `w` (in the background by its nature) and `x` (outside the group) behind too. */
  function grouped(o: { at?: string; now?: string; more?: (s: Scenario) => Scenario } = {}): DayModel {
    const at = o.at ?? '10:00'
    const extra = { ...block({ id: 'x', cat: 'inne', at: '10:00', min: 60, bg: true }), origin: 'user' as const }
    const s = new Scenario({ date: DATE, plan: [...plan, extra], wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
    const t = s.at(at)
    const planned = { categoryId: 'inne', variantId: null, durationMin: 120, fixed: false, costs: null, bgCostPct: null }
    s.write(['b', 'c', 'w'].map((id) => ({ k: 'block.start', block: id, at: t, bg: id !== 'b', planned, confirmUntil: null, how: 'click', group: 'b' })), t)
    s.start('x', at, { bg: true })
    o.more?.(s)
    const ctx = s.contextAt(s.at(o.now ?? '10:30'))
    const state = computeDay(ctx)
    return { date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel
  }

  it('tylko blok grupy biegnący w tle grupy z przodu (warunek paska): nie blok spoza grupy, nie blok z przodu', () => {
    const now = blockNowOf(grouped(), DATE)
    expect(now.front).toBe('b')
    expect(now.toFront.has('c')).toBe(true)
    expect(now.toFront.has('x')).toBe(false)
    expect(now.toFront.has('b')).toBe(false)
  })

  it('jak pasek (T5640): otwarte „Odcinam się” i noc (po porze snu) – nigdzie', () => {
    expect(blockNowOf(grouped({ more: (s) => s.disconnect('10:20', null) }), DATE).toFront).toEqual(new Set())
    const night = blockNowOf(grouped({ at: '21:30', now: '22:30' }), DATE)
    expect(night.front).toBe('b')
    expect(night.toFront).toEqual(new Set())
    expect(blockNowOf(grouped({ at: '21:30', now: '21:45' }), DATE).toFront).toEqual(new Set(['c']))
  })

  it('`frontBlock` – akcja paska `front` z id bloku; odmowa – dymek z jej słowami', async () => {
    rd.widgetAction.mockResolvedValueOnce({ ok: false, why: 'na pierwszym planie biegnie blok spoza tej grupy' } as never)
    expect(await frontBlock('c')).toBe(false)
    expect(rd.widgetAction).toHaveBeenCalledWith('front', 'c')
    expect(useUi.getState().toasts.at(-1)?.text).toBe('na pierwszym planie biegnie blok spoza tej grupy')
  })
})
