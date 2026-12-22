/**
 * A day with blocks parked (D1040) for the screens' tests: the real engine, no stand-in model – „Raport” begun at 10:00 and parked at 10:20 (40 min of it wait),
 * „Spacer” parked before it began (an hour), „Obiad” never parked. `moves` – the counter of „Spacer” (3 – D1046 „Odwołać?”), `workEnd` – „Spacer” parked
 * by „Koniec pracy” (D1047), `cancelUnstarted` – „Spacer” then cancelled from the list.
 */
import { computeDay } from '@shared/engine/day'
import { timerAction } from '@shared/engine/timer'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import type { DayModel } from '@renderer/store/day'
import { block, Scenario } from '../unit/engine/dsl'

export const PARKED_DATE = '2026-11-18'
export const parkedNames = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }

export function parkedModel(o: { moves?: number; workEnd?: boolean; parkBegun?: boolean; parkUnstarted?: boolean; cancelUnstarted?: boolean } = {}): DayModel {
  const plan = [
    { ...block({ id: 'a', cat: 'inne', at: '10:00', min: 60 }), name: 'Raport', origin: 'user' as const },
    { ...block({ id: 'b', cat: 'inne', at: '12:00', min: 60 }), name: 'Spacer', origin: 'user' as const, moves: o.moves ?? 0 },
    { ...block({ id: 'c', cat: 'inne', at: '14:00', min: 30 }), name: 'Obiad', origin: 'user' as const }
  ]
  const s = new Scenario({ date: PARKED_DATE, plan }).using('07:00', '23:59')
  s.start('a', '10:00')
  if (o.parkBegun !== false) {
    const t = s.at('10:20')
    const r = timerAction(s.contextAt(t), s.stateAt(t), { a: 'park', block: 'a' }, t)
    if (!r.ok) throw new Error(r.why ?? 'park refused')
    s.write(r.events, t)
  }
  if (o.parkUnstarted !== false) s.raw({ k: 'block.park', block: 'b', at: s.at('11:00'), rule: o.workEnd ? 'workEnd' : 'user' }, '11:00')
  // „Odwołaj” of the list (D1040) – the parked block cancelled.
  if (o.cancelUnstarted) s.raw({ k: 'block.cancel', block: 'b', at: s.at('11:10'), rule: 'user' }, '11:10')
  const now = s.at('11:30')
  const ctx = s.contextAt(now)
  const state = computeDay(ctx)
  return { date: PARKED_DATE, ctx, state, energy: { warnings: [] }, dayFile: null, data: { dayFile: null } } as unknown as DayModel
}
