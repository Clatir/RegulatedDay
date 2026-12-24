/**
 * The morning's row „Cele na <miesiąc>” (D356, D360, D72, D1108): it stands while the month has no goals and never blocks – „nie teraz” (chosen
 * beforehand) asks next time, „ustaw ▸” starts with the month before's numbers, cut to the new month's range; what it writes – `morning-list.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import type { MonthGoals } from '@shared/model/goals'
import { goalsStepOpen, stepPatch, suggestedGoals, suggestedGoalsOf } from '@renderer/features/today/goalsStepLogic'

const G = (o: Partial<MonthGoals> = {}): MonthGoals => ({ study: null, regen: null, trading: null, skipped: false, ...o })

describe('kiedy stoi wiersz „Cele”', () => {
  it('cele nieustawione i miesiąc niepominięty – jest; „nie teraz” dziś, plan zatwierdzony przez Ciebie, ustawione cele albo miesiąc pominięty – nie', () => {
    expect(goalsStepOpen(undefined, false, false)).toBe(true)
    expect(goalsStepOpen(G(), false, false)).toBe(true)
    expect(goalsStepOpen(G(), true, false)).toBe(false)
    expect(goalsStepOpen(G(), false, true)).toBe(false)
    expect(goalsStepOpen(G({ regen: 10 }), false, false)).toBe(false)
    expect(goalsStepOpen(G({ skipped: true }), false, false)).toBe(false)
  })
})

describe('liczby pól', () => {
  it('poprzedni miesiąc jako start; nic ustawionego przedtem – puste pola', () => {
    expect(suggestedGoalsOf('2026-11', { '2026-10': G({ study: 40, regen: 20 }), '2026-11': G({ study: 10 }) })).toEqual({ study: 40, regen: 20, trading: null })
    expect(suggestedGoalsOf('2026-12', { '2026-10': G({ study: 40 }) })).toEqual({ study: null, regen: null, trading: null })
    // January – December of the year before.
    expect(suggestedGoalsOf('2027-01', { '2026-12': G({ trading: 7 }) }).trading).toBe(7)
  })

  it('liczba ponad zakres nowego miesiąca (31 dni regeneracji w listopadzie) – przycięta do niego', () => {
    expect(suggestedGoals('2026-11', { regen: 31 }).regen).toBe(30)
    expect(suggestedGoals('2026-12', { regen: 31 }).regen).toBe(31)
  })

  it('zapisują się tylko ustawione liczby', () => {
    expect(stepPatch({ study: 30, regen: null, trading: 5 })).toEqual({ study: 30, trading: 5 })
    expect(stepPatch({ study: null, regen: null, trading: null })).toEqual({})
  })
})
