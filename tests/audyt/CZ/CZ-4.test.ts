// CZ-4: „Odbyło się” of a template step (`templateDoneDrafts`) must give the same run as „Potwierdź minione wg planu” (`confirmPastDrafts`)
// and as the engine plans it (D1042) – a block 01:30+1 of 120 min on 24.10.2026 (25 h) ran 120 min, not 180.
import { describe, expect, it } from 'vitest'
import { confirmPastDrafts } from '@shared/engine/energy'
import { templateDoneDrafts } from '@shared/engine/templateApply'
import { placeLogical } from '@shared/time/day'
import { block, Scenario } from '../../unit/engine/dsl'

const runOf = (drafts: ReadonlyArray<{ k: string; at?: number }>) => {
  const s = drafts.find((d) => d.k === 'block.start')!.at!
  const e = drafts.find((d) => d.k === 'block.end')!.at!
  return { start: s, min: (e - s) / 60_000 }
}

describe('CZ-4', () => {
  for (const [date, label] of [['2026-10-24', '25 h'], ['2027-03-27', '23 h']] as const) {
    it(`CZ-4: ${label} – the template's „odbyło się” and „Potwierdź minione” give the same run of 120 min`, () => {
      const s = new Scenario({ date, plan: [block({ id: 'x', cat: 'inne', at: '01:30+1', min: 120 })] })
      const at = placeLogical(date, 1679) + 120 * 60_000
      const ctx = s.contextAt(at)
      const state = s.stateAt(at)
      const tpl = templateDoneDrafts(ctx, state, ['x'], at)
      expect(tpl.taken).toEqual(['x'])
      const t = runOf(tpl.drafts as never)
      const c = confirmPastDrafts(ctx, state, ['x'])
      if (c.taken.length) expect(t).toEqual(runOf(c.drafts as never))
      expect(t.min).toBe(120)
    })
  }
})
