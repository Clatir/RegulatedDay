// EN-1: a check-in between two anchors of the same minute must start the window anew (no shared window across it).
import { describe, expect, it } from 'vitest'
import { costEvidence } from '@shared/engine/calibration'
import type { Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import { dayEnd } from '@shared/time/day'
import { block, Scenario } from '../../unit/engine/dsl'

const DATE = '2026-10-28'
const MID: Record<Pool, [Answer, Answer]> = { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] }
const at = dayEnd(DATE)
const evidence = (s: Scenario) => costEvidence({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }), true)
const base = () => new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } })

describe('EN-1 check-in między kotwicami z tej samej minuty', () => {
  it('EN-1: sygnał po check-inie z tej samej minuty nie dzieli okna z sygnałem sprzed check-inu', () => {
    // Control: without the check-in in between, the two anchors share the window (−10 each → −20).
    const shared = base().checkin('08:00', MID).ran('a', '09:00', '10:00').signal('glasses', '10:00').signal('earplugs', '10:00')
    expect(evidence(shared)!.residual.analiza!.senses).toBe(-20)
    // With a check-in in between: only the first signal is evidence for 09:00–10:00 (the second's window starts at the check-in – empty).
    const s = base().checkin('08:00', MID).ran('a', '09:00', '10:00').signal('glasses', '10:00').checkin('10:00', MID).signal('earplugs', '10:00')
    expect(evidence(s)!.residual.analiza!.senses).toBe(-10)
  })
})
