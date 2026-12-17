/**
 * T6246 (T6240): „Przesuń resztę dnia o…” in the columns of „Tydzień” counts the rest as „Dziś” does – from a selected begun block's plan's place
 * for the tiles drawn at their plan's place (D642), so the entry is never off where „Dziś” moves a block.
 */
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { restOf, type GroupDay } from '@shared/engine/groupEdit'
import { horizonDay } from '@shared/engine/week'
import type { PlanBlock } from '@shared/model/plan'
import { restLeftIn } from '@renderer/features/week/weekSelect'
import { block, lm, Scenario } from '../unit/engine/dsl'

const DATE = '2026-10-28'
const flex = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })

describe('T6246: kolumna „Tydzień” – reszta od miejsca planu zaczętego zaznaczonego (jak `restIn`, T6240)', () => {
  // „n1” (plan 08:55) begun an hour late, at 09:57; „med” (09:55, not begun) drawn at its plan's place – the only block left after „n1”.
  const plan = [flex('roz', '08:30', 20), flex('n1', '08:55', 60, { categoryId: 'nauka' }), flex('med', '09:55', 20, { categoryId: 'regeneracja' })]
  const s = new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
  s.ran('roz', '08:30', '08:50').start('n1', '09:57')
  const ctx = s.contextAt(s.at('10:20'), { snapshot: { ...s.snapshot, blocks: [] } })
  const day: GroupDay = { ctx, state: computeDay(ctx), energy: { enabled: true } }

  it('„Dziś” bierze „med”, a kolumna nie wyłącza pozycji (wcześniej – „nic do przesunięcia”)', () => {
    expect(restOf(day, ['n1'], DATE).take).toEqual(['med'])
    const h = horizonDay(ctx, 'today', null, { assumePlan: true })
    const n1 = h.blocks.find((b) => b.id === 'n1')!
    const med = h.blocks.find((b) => b.id === 'med')!
    expect(n1.restFrom).toBe(lm('08:55'))
    expect(med).toMatchObject({ startMin: lm('09:55'), supposed: true, pushable: true })
    expect(restLeftIn(h, ['n1'])).toBe(true)
  })

  it('kafel nierysowany na miejscu planu liczy się nadal od miejsca zaznaczonego (bez `supposed` – `restFrom` go nie dotyczy)', () => {
    const tile = (id: string, startMin: number, o: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, endMin: startMin + 20, state: 'planned' as const, named: { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }, ...o })
    const blocks = [tile('n1', lm('09:57'), { state: 'running', restFrom: lm('08:55') }), tile('x', lm('09:30'), { pushable: true })]
    expect(restLeftIn({ blocks }, ['n1'])).toBe(false)
    expect(restLeftIn({ blocks: [blocks[0]!, tile('x', lm('09:30'), { pushable: true, supposed: true })] }, ['n1'])).toBe(true)
  })
})
