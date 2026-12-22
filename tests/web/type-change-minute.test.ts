/**
 * SE5 (machine acceptance RD-pc27): right after „Zmień typ” – still within the minute of the change – the attachments of a block come
 * from the template of the NEW type. The engine's `state.dayType` is the type in force at the minute (`settingsAtMinute`: a snapshot
 * counts from the next minute), so every place of the window that looks up the day's templates by its type takes the type of now
 * (`dayTypeNow` – the last snapshot, as the type button shows it); the week's column (`horizonDay`) – the same.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { horizonDay } from '@shared/engine/week'
import { planBlock } from '@shared/model/plan'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { dayTypeNow, type DayModel } from '@renderer/store/day'
import { lm, Scenario } from '../unit/engine/dsl'

const date = '2026-11-18'
const plan = [planBlock({ id: 'a', categoryId: 'inne', startMin: lm('08:00'), durationMin: 60, origin: 'user' })]

function changedAt(at: string, now: string) {
  const s = new Scenario({ date, dayType: 'zwykly', plan })
  s.raw({ k: 'day.snapshot', at: s.at(at), dayType: 'zjazd-zdalny', settings: DEFAULT_SETTINGS, reason: 'type', max: null, minRegen: null }, at)
  return s.contextAt(s.at(now))
}

describe('SE5: typ dnia w minucie zmiany typu', () => {
  it('w minucie zmiany: silnik liczy jeszcze stary typ, a „typ teraz” (przycisk, załączniki) – już nowy', () => {
    const ctx = changedAt('10:00', '10:00')
    const day = horizonDay(ctx, 'today', null, { curve: false })
    expect(day.dayType).toBe('zjazd-zdalny')
    // The window's model of the same minute: the type for the attachments.
    const s = new Scenario({ date, dayType: 'zwykly', plan })
    s.raw({ k: 'day.snapshot', at: s.at('10:00'), dayType: 'zjazd-zdalny', settings: DEFAULT_SETTINGS, reason: 'type', max: null, minRegen: null }, '10:00')
    const state = s.state('10:00')
    expect(state.dayType).toBe('zwykly')
    expect(dayTypeNow({ snapshot: ctx.snapshot, state } as unknown as DayModel)).toBe('zjazd-zdalny')
  })

  it('minutę później i na dniu minionym – ten sam typ co dotąd (nowy)', () => {
    expect(horizonDay(changedAt('10:00', '10:01'), 'today', null, { curve: false }).dayType).toBe('zjazd-zdalny')
    expect(horizonDay(changedAt('10:00', '10:01'), 'past', null, { curve: false }).dayType).toBe('zjazd-zdalny')
  })

  it('okno nie bierze typu dnia do szablonów i załączników z `state.dayType` (typ minuty), tylko `dayTypeNow`', () => {
    const sources = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? sources(`${d}/${f}`) : /\.tsx?$/.test(f) ? [`${d}/${f}`] : []))
    const offenders = sources('src/renderer').filter((f) => /\bstate\.dayType\b/.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
  })
})
