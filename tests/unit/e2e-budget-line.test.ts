/**
 * The E2E check „the day's budget line unchanged” (`tests/fixtures/budgetLine.ts`, T2885, T4360) at any hour: the lines are the app's own
 * (`daySummaryParts`) for the seed of `seedAwake` – with the pool, and late in the logical day without it (hard end beyond reach).
 */
import { describe, expect, it } from 'vitest'
import { budgetKept, poolMin, withoutPool } from '../fixtures/budgetLine'

const base = 'budżet pracy 1 h z 9 h · minimum regeneracji 1 h 30 min'

describe('budgetKept – linia budżetu dnia bez zmian (E2E wydarzeń)', () => {
  it('pula w godzinach i minutach, także z zerem z przodu', () => {
    expect(poolMin(`${base} · pula projektów 4 h`)).toBe(240)
    expect(poolMin(`${base} · pula projektów 3 h 05 min`)).toBe(185)
    expect(poolMin(`${base} · pula projektów 2 min`)).toBe(2)
    expect(poolMin(base)).toBeNull()
    expect(withoutPool(`${base} · pula projektów 3 h 12 min`)).toBe(base)
  })

  it('ta sama linia i pula mniejsza o minutę lub dwie – bez zmian', () => {
    expect(budgetKept(`${base} · pula projektów 3 h 12 min`, `${base} · pula projektów 3 h 12 min`)).toBe(true)
    expect(budgetKept(`${base} · pula projektów 3 h 12 min`, `${base} · pula projektów 3 h 11 min`)).toBe(true)
    expect(budgetKept(`${base} · pula projektów 1 h`, `${base} · pula projektów 58 min`)).toBe(true)
  })

  it('późno w dobie logicznej linia bez puli (twardy koniec poza zasięgiem) – bez zmian, gdy reszta ta sama (02:20 i 02:41)', () => {
    expect(budgetKept(base, base)).toBe(true)
  })

  it('ostatnie minuty puli mijają między odczytami – bez zmian; większa pula nie znika', () => {
    expect(budgetKept(`${base} · pula projektów 2 min`, base)).toBe(true)
    expect(budgetKept(`${base} · pula projektów 30 min`, base)).toBe(false)
    expect(budgetKept(base, `${base} · pula projektów 2 min`)).toBe(false)
  })

  it('zmiana budżetu, minimum albo puli o więcej niż 2 min (albo w górę) – zmiana', () => {
    expect(budgetKept(`${base} · pula projektów 3 h`, `budżet pracy 2 h z 9 h · minimum regeneracji 1 h 30 min · pula projektów 3 h`)).toBe(false)
    expect(budgetKept(base, 'budżet pracy 1 h z 9 h · minimum regeneracji 2 h')).toBe(false)
    expect(budgetKept(`${base} · pula projektów 3 h`, `${base} · pula projektów 2 h 57 min`)).toBe(false)
    expect(budgetKept(`${base} · pula projektów 3 h`, `${base} · pula projektów 3 h 01 min`)).toBe(false)
  })
})
