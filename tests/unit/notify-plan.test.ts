// The phone's notifications planned ahead (D806, TEL3): the notices a day's plan foretells, as a computer words them at
// their moment (`main/widget.ts` – the same ids), then the plan for iOS – 7 days, at most 60, nothing in the past, silent
// when the sound is a computer's.
import { describe, expect, it } from 'vitest'
import { dayNotices, plannedNotices, PLANNED_MAX, SOUND_AHEAD_MS, start5Key, type NoticeCandidate } from '@shared/notifyPlan'
import { idxOfLogical, gridOf } from '@shared/engine/grid'
import { block, lm, Scenario } from './engine/dsl'

const DAY = '2026-10-21'

function scenario(): Scenario {
  return new Scenario({
    date: DAY,
    plan: [
      block({ id: 's1', cat: 'sesja', at: '15:30', min: 90, fixed: true }),
      block({ id: 'z1', cat: 'zajecia-zdalne', at: '10:00', min: 90, fixed: true }),
      block({ id: 'd1', cat: 'dojazd', at: '08:00', min: 30, fixed: true }),
      block({ id: 'i1', cat: 'inne', at: '12:00', min: 60 }),
      block({ id: 'a1', cat: 'zajecia-zdalne', after: 'i1', min: 30 })
    ]
  })
}

const notices = (s: Scenario) => dayNotices({ date: DAY, snapshot: s.snapshot, dayFile: null, events: s.events, name: (b) => `nazwa ${b.id}` })

describe('dayNotices – „za 5 min” z planu dnia', () => {
  it('stała sesja (czeka na „Zacznij”), zajęcia zdalne i dojazd – także zakotwiczone; zwykły blok nie', () => {
    const list = notices(scenario())
    const grid = gridOf(DAY)
    expect(list.map((n) => n.key).sort()).toEqual(
      [start5Key(DAY, 'd1', idxOfLogical(grid, lm('08:00'))), start5Key(DAY, 'z1', idxOfLogical(grid, lm('10:00'))), start5Key(DAY, 'a1', idxOfLogical(grid, lm('13:00'))), start5Key(DAY, 's1', idxOfLogical(grid, lm('15:30')))].sort()
    )
    const s = list.find((n) => n.key.includes(':s1:'))!
    expect(s).toMatchObject({ title: 'nazwa s1 o 15:30', body: 'Za 5 min – „Zacznij” czeka w pasku.', line: 'wait:s1', day: DAY })
    expect(s.at).toBe(scenario().at('15:25'))
    expect(list.find((n) => n.key.includes(':z1:'))).toMatchObject({ title: 'nazwa z1 o 10:00', body: 'Za 5 min.' })
  })

  it('bez bloków zaczętych, odwołanych i już pokazanych (`notice.shown` dnia)', () => {
    const s = scenario().start('d1', '08:00')
    const shown = start5Key(DAY, 'z1', idxOfLogical(gridOf(DAY), lm('10:00')))
    s.raw({ k: 'notice.shown', dom: 'meta', notice: shown, at: s.at('09:55') }, '09:55')
    const keys = notices(s).map((n) => n.key)
    expect(keys.some((k) => k.includes(':d1:'))).toBe(false)
    expect(keys).not.toContain(shown)
    expect(keys.some((k) => k.includes(':s1:'))).toBe(true)
  })
})

describe('plannedNotices – plan dla iOS', () => {
  const cand = (i: number, at: number): NoticeCandidate => ({ key: `k${String(i).padStart(3, '0')}`, day: DAY, at, title: `t${i}`, body: 'b', line: null })

  it('tylko przyszłe, od najbliższego, bez powtórzeń, najwyżej 60', () => {
    const now = 1_000_000
    const list = [cand(1, now - 1), cand(2, now), cand(3, now + 5), ...Array.from({ length: 70 }, (_, i) => cand(10 + i, now + 100 + i)), cand(3, now + 5)]
    const out = plannedNotices({ now, candidates: list.reverse(), on: true, sound: true })
    expect(out).toHaveLength(PLANNED_MAX)
    expect(out[0]).toMatchObject({ key: 'k003', at: now + 5, silent: false })
    expect(out.map((n) => n.at)).toEqual([...out.map((n) => n.at)].sort((a, b) => a - b))
    expect(new Set(out.map((n) => n.key)).size).toBe(out.length)
  })

  it('wyłączone w ustawieniach telefonu – nic; dźwięk na komputerze – ciche (D806)', () => {
    const now = 0
    expect(plannedNotices({ now, candidates: [cand(1, 10)], on: false, sound: true })).toEqual([])
    expect(plannedNotices({ now, candidates: [cand(1, 10)], on: true, sound: false })[0]!.silent).toBe(true)
  })

  it('dźwięk tylko w najbliższych 12 h – dalsze ciche: obecność komputera wtedy nieznana (D806, przegląd TEL3)', () => {
    const now = 0
    const out = plannedNotices({ now, candidates: [cand(1, SOUND_AHEAD_MS), cand(2, SOUND_AHEAD_MS + 1), cand(3, 3 * 86_400_000)], on: true, sound: true })
    expect(SOUND_AHEAD_MS).toBe(12 * 3_600_000)
    expect(out.map((n) => n.silent)).toEqual([false, true, true])
  })
})
