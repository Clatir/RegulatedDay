/**
 * D1104: the lighter day after a stationary „zjazd” is proposed only when today is not a day of the zjazd (nor free, nor already one of
 * regeneration) and was not answered. And when the „Cofnij” of its change of type is refused (`typeChangeUndo`).
 */
import { describe, expect, it } from 'vitest'
import { setAsked, setDayField, dayRaw } from '@shared/data/dayEdits'
import { lighterDay, type MorningInputs } from '@shared/engine/morning'
import { TYPE_UNDO_TEXT, typeChangeUndo } from '@shared/engine/typeChange'
import { dayFileFrom } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import type { DayTypeId } from '@shared/model/settings'
import { block, Scenario } from './dsl'

const DATE = '2026-10-19'
const YESTERDAY = '2026-10-18'

const inputs = (today: Record<string, unknown> | null = null): MorningInputs => ({
  date: DATE,
  changes: rdFrom({}).settings,
  templates: [],
  lectures: [],
  series: [],
  holidays: () => ({ closed: false, earlyClose: null, names: [] }),
  files: (d) => (d === YESTERDAY ? dayFileFrom(setDayField(dayRaw(null, d), 'dayType', 'zjazd-stacjonarny'), d) : d === DATE && today ? dayFileFrom(today, d) : null)
})

describe('propozycja lżejszego dnia po zjeździe (D48, D1104)', () => {
  it('dzień zwykły i weekend po zjeździe stacjonarnym – tak', () => {
    for (const t of ['zwykly', 'weekend'] as DayTypeId[]) expect(lighterDay(inputs(), t)).toBe(true)
  })
  it('drugi dzień zjazdu, dzień regeneracyjny i wolny – nie', () => {
    for (const t of ['zjazd-stacjonarny', 'zjazd-zdalny', 'regeneracyjny', 'wolne'] as DayTypeId[]) expect(lighterDay(inputs(), t)).toBe(false)
  })
  it('odpowiedziane („Zostaw”) – nie pyta drugi raz', () => {
    expect(lighterDay(inputs(setAsked(dayRaw(null, DATE), 'lighterDay', 'seen')), 'zwykly')).toBe(false)
  })
})

describe('„Cofnij” zmiany typu dnia (D1104)', () => {
  const day = '2026-10-21'
  const changed = () => {
    const s = new Scenario({ date: day, plan: [block({ id: 'p', cat: 'analiza', at: '07:00', min: 60, origin: 'user' })] })
    s.start('p', '07:00').pause('p', '07:30')
    s.raw({ k: 'day.snapshot', reason: 'type', dayType: 'regeneracyjny', at: s.at('08:00') }, '08:00')
    s.raw({ k: 'block.end', block: 'p', done: false, rule: 'type', at: s.at('08:00') }, '08:00')
    const ids = s.contextAt(s.at('08:00')).events.slice(-2).map((e) => e.id)
    return { s, ids }
  }
  const undo = (s: Scenario, ids: string[], time = '09:00', computer = 'pca', at = s.at(time)) => typeChangeUndo(s.state(time), s.contextAt(s.at(time)).events, ids, computer, at)

  it('oba zdarzenia dostają „undo”', () => {
    const { s, ids } = changed()
    expect(undo(s, ids)).toMatchObject(ids.map((target) => ({ k: 'undo', target })))
  })
  it('blok wstrzymany, od tamtej pory zaczęty od nowa – jego koniec zostaje', () => {
    const { s, ids } = changed()
    s.raw({ k: 'block.restart', block: 'p', at: s.at('08:30') }, '08:30')
    expect(undo(s, ids)).toMatchObject([{ k: 'undo', target: ids[0] }])
  })
  it('dzień, który minął, cudze zdarzenia i brakujące – odmowa', () => {
    const { s, ids } = changed()
    expect(undo(s, ids, '09:00', 'pca', s.at('09:00') + 86_400_000)).toBe(TYPE_UNDO_TEXT.past)
    expect(undo(s, ids, '09:00', 'pcb')).toBe(TYPE_UNDO_TEXT.foreign)
    expect(undo(s, ['pca-999'])).toBe(TYPE_UNDO_TEXT.gone)
  })
})
