/**
 * Energia na sztywnej osi (D708, D701 × D695–D697, D688): prognoza energii liczy te same minuty co dzień (`day.ts` `underRunning`) – elastyczny
 * niezaczęty, który na osi czeka o swojej godzinie pod biegnącym z przodu, nie jest wtedy z przodu (z przodu biegnący); liczy się poza nim.
 * Pada przed poprawką scalenia energii ze sztywną osią (z przodu stawał droższy czekający).
 */
import { describe, expect, it } from 'vitest'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday
const checkin: Parameters<Scenario['checkin']>[1] = { head: [2, 2], emotions: [2, 2], senses: [2, 2] }
const day = (plan: ReturnType<typeof block>[]) => new Scenario({ date: DATE, plan }).observe('07:00', null).checkin('07:30', checkin)
/** The index of a minute of the grid (the day from 04:00). */
const idx = (h: number, m = 0) => (h - 4) * 60 + m

describe('D708 × energia: czekający pod biegnącym', () => {
  it('„Inne” biegnie 08:00–09:00, „Analiza” 08:30 (niezaczęta) czeka pod nim: 08:30–09:00 z przodu „Inne” – głowa spada jak bez „Analizy”', () => {
    const c = block({ id: 'c', cat: 'inne', at: '08:00', min: 60, origin: 'user' })
    const a = block({ id: 'a', cat: 'analiza', at: '08:30', min: 60, origin: 'user' })
    const both = day([c, a]).start('c', '08:00')
    const alone = day([c]).start('c', '08:00')
    // On the rigid axis „Analiza” stands at its hour, under „Inne”.
    const st = both.state('08:10')
    expect(st.forecast.find((p) => p.block.id === 'a')!.from).toBe(idx(8, 30))
    const slope = (s: Scenario) => {
      const head = s.energy('08:10').series.head
      return head[idx(8, 55)]! - head[idx(8, 35)]!
    }
    expect(slope(both)).toBe(slope(alone))
    // Its cost is not lost: after „Inne” it costs (the head lower at its end than without it).
    expect(both.energy('08:10').series.head[idx(9, 30)]!).toBeLessThan(alone.energy('08:10').series.head[idx(9, 30)]!)
  })
})
