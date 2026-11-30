/**
 * D655 in „Zastosuj szablon” (D547): the runs in front the window judges „coś trwało” on (`readApplyDays` → `runsOf`) leave out the runs „odbył
 * się” of a block „Nie licz do energii” – one rule with the energy's mask and the main process' `dayRuns` (`foregroundRuns` with the day's blocks).
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { DataView, DayData, RdApi } from '@shared/api'
import { computeDay } from '@shared/engine/day'
import { confirmPastDrafts } from '@shared/engine/confirmPast'
import { simEvents } from '@shared/engine/sim'
import type { PlanBlock } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { readApplyDays } from '@renderer/features/templates/applyDays'
import { useData } from '@renderer/store/data'
import { Scenario, block } from '../unit/engine/dsl'

const DAY = '2026-11-16'
const AT = placeLogical('2026-11-20', 10 * 60)
const data = useData.getState()
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
})

describe('„Zastosuj szablon”: przebieg „odbył się” bloku „nie licz” nie jest faktem z przodu (D655)', () => {
  it('dzień sprzed wczoraj: `runsOf` liczy przebiegi z blokami dnia – blok „nie licz” potwierdzony wg planu wypada, zwykły zostaje', async () => {
    const plan: PlanBlock[] = [{ ...block({ id: 'n', cat: 'inne', at: '08:00', min: 60 }), origin: 'user', noEnergy: true }, { ...block({ id: 'k', cat: 'inne', at: '10:00', min: 60 }), origin: 'user' }]
    const s = new Scenario({ date: DAY, plan }).ran('k', '10:00', '11:00')
    const ctx = s.contextAt(s.at('12:00'))
    const events = [...ctx.events, ...simEvents(ctx, confirmPastDrafts(ctx, computeDay(ctx), ['n']).drafts, ctx.now, { c: 'pca', n: 1000 })]
    const rd: Partial<RdApi> = {
      dayData: async (date) => ({ date, dayFile: { schema: 1, date, blocks: plan }, nextFile: null, prevFile: null, events, complete: true, unknown: false, away: false }) as unknown as DayData,
      dataView: async () => ({ today: '2026-11-20' }) as DataView
    }
    ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
    const { days } = await readApplyDays([DAY], AT)
    expect((days[0]!.runs ?? []).map((r) => r.block).sort()).toEqual(['k'])
  })
})
