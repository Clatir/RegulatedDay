/**
 * D1111: „Check-in „jak zwykle” przyjmuje się sam” – the event of a derived id (`energy.checkinAuto`, rules 32) at the start of the day's first block of work,
 * the energy counted from it while the day has no check-in of yours, and everything it is not: no evidence of costs, no reward for the reserve, no row of
 * „Statystyki” nor of the CSV, no first check-in of „Gorszy dzień”. An older version keeps the event as an unknown one and asks on.
 */
import { describe, expect, it } from 'vitest'
import { costEvidence } from '@shared/engine/calibration'
import { acceptCheckinAt, acceptedCheckin, acceptedCheckinEvent, checkedIn, checkinAcceptedLineId, checkinDue, checkinEvent, checkinOpen, checkinSkipId, strandedCheckin, USUAL_ANSWERS } from '@shared/engine/checkin'
import { csvOf } from '@shared/engine/csv'
import { dayCourse } from '@shared/engine/dayCourse'
import { computeEnergy, energyNow } from '@shared/engine/energy'
import { energyTrack } from '@shared/engine/energyTrack'
import { lastEventsOf } from '@shared/engine/freeze'
import { activityOf } from '@shared/engine/activity'
import { morningHeadText, morningRows, morningWrite, type MorningListInput } from '@shared/engine/morningList'
import { reserveReaction } from '@shared/engine/reserve'
import { dayStats } from '@shared/engine/stats'
import { dayCheckin } from '@shared/engine/worseDay'
import { engineView } from '@shared/engineView'
import { idxOf } from '@shared/engine/grid'
import type { Pool } from '@shared/model/categories'
import { isKnown, parseEvent, RULES_VERSION, type Answer } from '@shared/model/events'
import { generalFrom, rdFrom } from '@shared/model/rd'
import { dayEnd } from '@shared/time/day'
import { block, hhmm, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday
const MID: Record<Pool, [Answer, Answer]> = { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] }
const FULL = { head: 100, emotions: 100, senses: 100, body: 100 }

const day = (plan = [block({ id: 'a', cat: 'inne', at: '09:00', min: 60 })]) => new Scenario({ date: DATE, plan, settings: { transitionBufferMin: 0 } }).observe('06:00', null).presence('06:00')
/** The event as the leader writes it (`folder.acceptCheckin`) – written at `at`, its instant the start of the first block of work. */
function accept(s: Scenario, at: string): Scenario {
  const { events } = s.contextAt(s.at(at))
  const when = acceptCheckinAt(events, s.stateAt(s.at(at)))
  if (when == null) throw new Error('nothing to accept')
  return s.write([{ ...acceptedCheckinEvent(events, DATE, when), dom: 'energy' }], s.at(at))
}
/** The day's work taken back as „Cofnij” writes it (an `undo` of the start), and the acceptance with it as the leader writes it. */
const undoStart = (s: Scenario, id: string, at: string): Scenario => s.raw({ k: 'undo', at: s.at(at), target: s.events.findLast((e) => e.k === 'block.start' && (e as { block?: unknown }).block === id)!.id, reason: 'user' }, at)
function takeBack(s: Scenario, at: string): Scenario {
  const e = strandedCheckin(s.contextAt(s.at(at)).events, s.stateAt(s.at(at)))
  if (!e) throw new Error('nothing to take back')
  return s.write([{ k: 'undo', at: s.at(at), target: e.id, reason: 'no work', autoRule: 'revalidate', dom: 'energy' }], s.at(at))
}
const acceptedOf = (s: Scenario, at: string) => acceptedCheckin(s.contextAt(s.at(at)).events, s.stateAt(s.at(at)))
const acceptAt = (s: Scenario, at: string) => {
  const when = acceptCheckinAt(s.contextAt(s.at(at)).events, s.stateAt(s.at(at)))
  return when == null ? null : hhmm(s.stateAt(s.at(at)), idxOf(s.stateAt(s.at(at)).grid, when))
}

describe('chwila przyjęcia (acceptCheckinAt)', () => {
  it('start pierwszego bloku pracy – nie wcześniej i nie po odpowiedzi ani „Pomiń”; raz na dzień', () => {
    const s = day()
    expect(acceptAt(s, '08:59')).toBeNull()
    s.start('a', '09:05')
    expect(acceptAt(s, '09:06')).toBe('09:05')
    expect(acceptAt(day().checkin('07:00', USUAL_ANSWERS).start('a', '09:05'), '09:06')).toBeNull()
    expect(acceptAt(day().mark('07:00', checkinSkipId(DATE), 'skip').start('a', '09:05'), '09:06')).toBeNull()
    // Two leaders write the same event (its id is of the day), and once.
    const { events } = s.contextAt(s.at('09:06'))
    expect(acceptedCheckinEvent(events, DATE, s.at('09:05'))).toEqual(acceptedCheckinEvent([...events].reverse(), DATE, s.at('09:05')))
    accept(s, '09:06')
    expect(acceptAt(s, '09:10')).toBeNull()
  })

  it('blok, który nie jest pracą, niczego nie przyjmuje', () => {
    const s = day([block({ id: 'm', cat: 'posilek', at: '08:00', min: 30 }), block({ id: 'a', cat: 'inne', at: '09:00', min: 60 })])
    s.ran('m', '08:00', '08:30')
    expect(acceptAt(s, '08:40')).toBeNull()
    s.start('a', '09:00')
    expect(acceptAt(s, '09:01')).toBe('09:00')
  })
})

describe('przyjęty check-in w energii', () => {
  it('pytanie znika, energia liczy się od „jak zwykle” w chwili startu pracy; to nie jest Twój check-in', () => {
    const s = accept(day().start('a', '09:00'), '09:01')
    const at = s.at('09:01')
    const { events } = s.contextAt(at)
    const state = s.stateAt(at)
    expect(checkinDue(events, state, true)).toBe(false)
    expect(checkinOpen(events, state, true)).toBe(true)
    expect(checkedIn(events, state.facts.undone)).toBe(false)
    expect(acceptedCheckin(events, state)).toMatchObject({ at: s.at('09:00'), said: s.at('09:01') })
    const e = s.energy('09:01')
    expect(e.known).toBe(true)
    expect(e.accepted).toBe(true)
    expect(e.checkinAt).toBe(idxOf(state.grid, s.at('09:00')))
    // Counted from the start itself: a minute of the work later still at the eight „nie”.
    expect(e.shown).toEqual(FULL)
  })

  it('Twoja odpowiedź zastępuje przyjętą w całości – także wcześniejsza z telefonu, która doszła później, i późniejsza', () => {
    const later = accept(day().start('a', '09:00'), '09:01').checkin('10:30', MID)
    const energy = later.energy('10:30')
    expect(energy.accepted).toBeUndefined()
    expect(energy.checkinAt).toBe(idxOf(later.stateAt(later.at('10:30')).grid, later.at('10:30')))
    expect(energy.shown).toEqual({ head: 65, emotions: 65, senses: 65, body: 65 })
    const s = day().start('a', '09:00')
    accept(s, '09:01').write([{ ...checkinEvent(DATE, MID), at: s.at('07:10'), dom: 'energy' }], s.at('09:20'))
    const e = s.energy('09:20')
    expect(e.accepted).toBeUndefined()
    expect(e.checkinAt).toBe(idxOf(s.stateAt(s.at('09:20')).grid, s.at('07:10')))
    expect(acceptedOf(s, '09:20')).toBeNull()
  })

  it('start cofnięty długo po przyjęciu: pytanie wraca, energia znów „nieznana”; następny start przyjmuje od nowa, ze swoją godziną (T6540)', () => {
    const s = accept(day().start('a', '09:00'), '09:01')
    undoStart(s, 'a', '09:06')
    // At once, before the leader writes anything.
    const open = (at: string) => checkinDue(s.contextAt(s.at(at)).events, s.stateAt(s.at(at)), true)
    expect(open('09:06')).toBe(true)
    expect(s.energy('09:06')).toMatchObject({ known: false })
    expect(acceptedOf(s, '09:06')).toBeNull()
    takeBack(s, '09:07')
    expect(strandedCheckin(s.contextAt(s.at('09:08')).events, s.stateAt(s.at('09:08')))).toBeNull()
    s.start('a', '10:00')
    // Not accepted by the start alone – the one taken back stays taken back; the leader accepts anew (its setting read then).
    expect(acceptedOf(s, '10:01')).toBeNull()
    expect(acceptAt(s, '10:01')).toBe('10:00')
    accept(s, '10:01')
    expect(new Set(s.events.filter((e) => e.k === 'energy.checkinAuto').map((e) => e.id)).size).toBe(2)
    expect(open('10:02')).toBe(false)
    const e = s.energy('10:02')
    expect(e).toMatchObject({ known: true, accepted: true, checkinAt: idxOf(s.stateAt(s.at('10:02')).grid, s.at('10:00')) })
    // Taken back again – another one after it still may be.
    undoStart(s, 'a', '10:05')
    takeBack(s, '10:06')
    s.start('a', '10:30')
    accept(s, '10:31')
    expect(s.energy('10:32').accepted).toBe(true)
  })

  it('start poprawiony na później: przyjęty zostaje, energia liczy się od poprawionej godziny – bez drugiego zdarzenia', () => {
    const s = accept(day().start('a', '09:00'), '09:01')
    s.raw({ k: 'block.fix', block: 'a', start: s.at('09:15'), end: null }, '09:40')
    expect(strandedCheckin(s.contextAt(s.at('09:41')).events, s.stateAt(s.at('09:41')))).toBeNull()
    expect(acceptAt(s, '09:41')).toBeNull()
    expect(s.energy('09:41')).toMatchObject({ accepted: true, checkinAt: idxOf(s.stateAt(s.at('09:41')).grid, s.at('09:15')) })
  })

  it('cofnięta Twoja odpowiedź: znów przyjęte „jak zwykle”, nie „nieznana”', () => {
    const s = accept(day().start('a', '09:00'), '09:01').checkin('09:30', MID)
    s.raw({ k: 'undo', at: s.at('09:31'), target: s.events.find((e) => e.k === 'energy.checkin')!.id, reason: 'user' }, '09:31')
    expect(s.energy('09:32').accepted).toBe(true)
  })

  it('panel „Energia dzisiaj” zna przyjęty check-in', () => {
    const s = accept(day().start('a', '09:00'), '09:01')
    const now = s.at('10:00')
    const ctx = s.contextAt(now)
    const state = s.stateAt(now)
    const energy = computeEnergy(ctx, state)
    const course = dayCourse({ day: { date: DATE, state, energy }, track: energyTrack(DATE, state.grid, energyNow(ctx, state, energy)), now, today: DATE })
    expect(course).toMatchObject({ accepted: true, assumed: false })
  })
})

describe('przyjęty check-in nie jest odpowiedzią', () => {
  const at = dayEnd(DATE)
  const work = (s: Scenario) => s.ran('a', '09:00', '10:00').relative('head', -10, '10:30')

  it('nie uczy kosztów – ten sam dzień z Twoim check-inem uczy', () => {
    const evidence = (s: Scenario) => costEvidence({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }), true)
    const auto = day().start('a', '09:00')
    accept(auto, '09:01').end('a', '10:00').relative('head', -10, '10:30')
    expect(evidence(auto)).toBeNull()
    expect(evidence(work(day().checkin('08:00', USUAL_ANSWERS)))).not.toBeNull()
  })

  it('nie daje nagrody za rezerwę i nie odbiera jej – ten sam dzień z Twoim „jak zwykle” daje', () => {
    const react = (s: Scenario, now: string) => {
      const { day: state, energy } = s.energyWithDay(now)
      return reserveReaction({ events: s.events.filter((e) => e.t <= s.at(now)), day: state, energy, seen: () => ({ seenAt: null, iconOnly: false }), over: true })
    }
    const auto = accept(day().start('a', '09:00'), '09:01').end('a', '10:00')
    expect(react(auto, '12:00')).toMatchObject({ verdict: 'none', why: 'check-in przyjęty sam' })
    expect(react(day().checkin('08:00', USUAL_ANSWERS).ran('a', '09:00', '10:00'), '12:00').verdict).toBe('reward')
  })

  it('nie wchodzi do „Statystyk”, CSV ani do „Gorszy dzień?”', () => {
    const s = accept(day().start('a', '09:00'), '09:01').end('a', '10:00')
    const ctx = { ...s.contextAt(at), now: at }
    expect(dayStats(ctx, lastEventsOf(s.events), { energy: true, projects: true, requests: true }, null).checkins).toEqual([])
    const csv = csvOf([{ ctx: s.contextAt(s.at('20:00')), names: { rd: rdFrom({}), settings: s.settings, routines: [], requests: [] } }])
    expect(csv['checkiny.csv'].slice(1).trim().split('\r\n')).toHaveLength(1)
    expect(dayCheckin(s.contextAt(at).events)).toBeNull()
  })
})

describe('starsza wersja', () => {
  it('zdarzenie zasad 32 jest poprawne; wersja, która go nie zna, trzyma je jako nieznane i liczy dzień bez check-inu', () => {
    expect(RULES_VERSION).toBeGreaterThanOrEqual(32)
    const s = accept(day().start('a', '09:00'), '09:01')
    const e = s.events.find((x) => x.k === 'energy.checkinAuto')!
    const read = parseEvent(JSON.stringify(e))
    expect(read).toMatchObject({ ok: true, event: { k: 'energy.checkinAuto', answers: USUAL_ANSWERS } })
    expect(read.ok && isKnown(read.event)).toBe(true)
    // As an older version sees it: a kind it does not know (what `parseEvent` keeps for such).
    const strange = parseEvent(JSON.stringify({ ...e, k: 'energy.unknownYet' }))
    expect(strange.ok && isKnown(strange.event)).toBe(false)
    const ctx = s.contextAt(s.at('09:01'))
    const old = { ...ctx, events: ctx.events.map((x) => (x.id === e.id && strange.ok ? strange.event : x)) }
    const state = s.stateAt(s.at('09:01'))
    expect(computeEnergy(old, state).known).toBe(false)
    expect(checkinDue(old.events, state, true)).toBe(true)
  })
})

describe('linia paska „Check-in przyjęty: jak zwykle · Zmień · ×”', () => {
  const LINE = { id: checkinAcceptedLineId(DATE), text: 'Check-in przyjęty: jak zwykle', actions: [{ id: 'change', label: 'Zmień' }, { id: 'close', label: '×', aria: 'Zamknij – zostaje „jak zwykle”' }], dot: false }
  function lines(s: Scenario, time: string, energyOn = true) {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const energy = { enabled: energyOn } as Parameters<typeof engineView>[0]['energy']
    const v = engineView({ ctx, state, energy, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: () => 'Inne', care: { waterOn: false, waterEveryMin: 45, breakAfterMin: 0, solitudeAfterMin: 0 }, modePrefs: { sessionMode: true, classMode: true }, pending: null, ritualFrom: DATE })
    return v.lines.filter((l) => l.id.startsWith('checkinAuto:') || l.id.endsWith(':checkin'))
  }

  it('stoi od przyjęcia przez godzinę, bez kropki, zamiast „Jak się czujesz?”', () => {
    const s = accept(day([block({ id: 'a', cat: 'inne', at: '09:00', min: 180 })]).start('a', '09:00'), '09:01')
    expect(lines(s, '09:01')).toEqual([LINE])
    expect(lines(s, '10:00')).toEqual([LINE])
    expect(lines(s, '10:01')).toEqual([])
    expect(lines(s, '09:01', false)).toEqual([])
  })

  it('przyjęcie zapisane długo po starcie (nikt nie prowadził, ustawienie włączone w południe): godzina od zapisu, energia od startu (T6541)', () => {
    const s = accept(day([block({ id: 'a', cat: 'inne', at: '09:00', min: 420 })]).start('a', '09:00'), '10:30')
    expect(s.energy('10:30').checkinAt).toBe(idxOf(s.stateAt(s.at('10:30')).grid, s.at('09:00')))
    expect(lines(s, '10:30')).toEqual([LINE])
    expect(lines(s, '11:29')).toEqual([LINE])
    expect(lines(s, '11:30')).toEqual([])
    const noon = accept(day([block({ id: 'a', cat: 'inne', at: '09:00', min: 420 })]).start('a', '09:00'), '13:00')
    expect(lines(noon, '13:00')).toEqual([LINE])
    expect(lines(noon, '14:00')).toEqual([])
  })

  it('przyjęcie zapisane późno, w sesji: godzina od końca sesji', () => {
    const s = accept(day([block({ id: 'a', cat: 'inne', at: '07:00', min: 60 }), block({ id: 'ny', cat: 'sesja', at: '08:30', min: 150, fixed: true })]).ran('a', '07:00', '08:00').start('ny', '08:30'), '10:20')
    expect(lines(s, '10:20')).toEqual([])
    s.end('ny', '11:00')
    expect(lines(s, '11:01')).toEqual([LINE])
    expect(lines(s, '12:00')).toEqual([])
  })

  it('znika po cofnięciu startu pracy, w jej miejscu wraca „Jak się czujesz?”', () => {
    const s = accept(day([block({ id: 'a', cat: 'inne', at: '07:00', min: 60 })]).start('a', '07:00'), '07:01')
    expect(lines(s, '07:04')).toEqual([LINE])
    undoStart(s, 'a', '07:06')
    expect(lines(s, '07:06').map((l) => l.id)).toEqual([`remind:${DATE}:checkin`])
  })

  it('znika po „×” i po Twojej odpowiedzi', () => {
    const s = accept(day().start('a', '09:00'), '09:01')
    expect(lines(s, '09:10')).toEqual([LINE])
    s.mark('09:10', checkinAcceptedLineId(DATE), 'close')
    expect(lines(s, '09:11')).toEqual([])
    expect(lines(accept(day().start('a', '09:00'), '09:01').checkin('09:10', MID), '09:11')).toEqual([])
  })

  it('w bloku sesji NY nie stoi (spec „Cisza”); po niej – godzinę, a po następnej, popołudniowej, już nie wraca', () => {
    const s = accept(day([block({ id: 'ny', cat: 'sesja', at: '08:00', min: 180, fixed: true }), block({ id: 'pm', cat: 'sesja', at: '14:30', min: 90, fixed: true })]).start('ny', '08:00'), '08:01')
    expect(lines(s, '08:01')).toEqual([])
    expect(lines(s, '10:59')).toEqual([])
    s.end('ny', '11:00')
    expect(lines(s, '11:01')).toEqual([LINE])
    expect(lines(s, '11:59')).toEqual([LINE])
    expect(lines(s, '12:00')).toEqual([])
    s.ran('pm', '14:30', '16:00')
    expect(lines(s, '16:01')).toEqual([])
  })
})

describe('karta planu porannego', () => {
  const NONE: MorningListInput = { date: DATE, checkin: null, days: [], worse: null, behind: [], sessions: [], holidays: [], series: [], dayType: 'zwykly', lighter: false, deadlines: [], order: null, sideB: null, goals: null, boundary: null }

  it('wiersz mówi, co przyjęto, i ma tylko „Zmień”; nie liczy się do „do decyzji N” i nic nie zapisuje', () => {
    const i: MorningListInput = { ...NONE, checkin: { shortNight: null, accepted: true }, boundary: '17:45' }
    const [row, ...rest] = morningRows(i)
    expect(rest).toEqual([])
    expect(row).toMatchObject({ kind: 'checkin', label: 'Check-in przyjęty: jak zwykle', info: true, preset: null })
    expect(row!.choices.map((c) => c.label)).toEqual(['Zmień'])
    expect(morningWrite(i, {}).checkin).toBeNull()
    // Asked – the ordinary row, whose „jak zwykle” „Zatwierdź” writes.
    expect(morningRows({ ...i, checkin: { shortNight: null } })[0]).toMatchObject({ label: 'Jak się czujesz?' })
  })

  it('nagłówek zwiniętej karty dopowiada „check-in przyjęty”', () => {
    expect(morningHeadText({ rows: 0, approved: 'you', toApprove: false, accepted: true })).toBe('zatwierdzony · check-in przyjęty')
    expect(morningHeadText({ rows: 0, approved: 'you', toApprove: false })).toBe('zatwierdzony')
  })
})

describe('ustawienie', () => {
  it('domyślnie wyłączone; zapisane „true” działa, śmieć – wyłączone', () => {
    expect(generalFrom({}).checkinAuto).toBe(false)
    expect(generalFrom({ checkinAuto: true }).checkinAuto).toBe(true)
    expect(generalFrom({ checkinAuto: 'tak' }).checkinAuto).toBe(false)
  })
})
