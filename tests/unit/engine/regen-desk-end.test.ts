/**
 * D667 (na D666): regeneracja przy komputerze (elastyczna, na pierwszym planie, miejsce „przy komputerze” – wariant „Gra, film”) kończy się
 * sama o planowanym końcu (z „Przedłuż”) jako zrobiona – działanie automatyczne `regenPlan` z „Cofnij” na liście „zrobione automatycznie”
 * („Skończono: <nazwa>”); bez pytania „Dalej?” i nie biegnie dalej, dopóki nie zacznie się inny blok. „Cofnij” – blok biegnie dalej, „Dalej?”
 * jak dotąd; po starcie innego bloku „Cofnij” odmawia.
 * D693: w 1.39.0 wyłączone (`REGEN_AUTO_END`); te testy włączają przełącznik dla tego pliku (`vi.mock`), żeby reguła na 1.40.0 nie zgniła –
 * zachowanie domyślne: `regen-auto-end-off.test.ts`.
 */
import { describe, expect, it, vi } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { autoActions, nextDeadline, questionsOf, REGEN_LIVE_MS, REGEN_PLAN_RULE, type AutoEvent } from '@shared/engine/auto'
import { computeDay, type DayContext } from '@shared/engine/day'
import { csvOf } from '@shared/engine/csv'
import { requestAction } from '@shared/engine/requests'
import { endsAtOf, timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import { autoText, engineView } from '@shared/engineView'
import { RULES_VERSION } from '@shared/model/events'
import { SILENT_MS } from '@shared/sync/leader'
import { FRESH_MS, PRESENCE_IDLE_EVERY_MS } from '@shared/sync/presence'
import { derivedId } from '@shared/model/ids'
import type { PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { block, Scenario } from './dsl'

// D693: the rule behind its switch, on for this file only (each test file has its own modules).
vi.mock('@shared/engine/regenAutoEnd', () => ({ REGEN_AUTO_END: true }))

const DATE = '2026-10-28' // a Wednesday

/** Gra, film – regeneracja przy komputerze (wariant z miejscem „przy komputerze”). */
const gra = (id: string, at: string, min = 30, o: { fixed?: boolean } = {}) => block({ id, cat: 'regeneracja', variant: 'gra', at, min, ...o })
const inne = (id: string, at: string, min = 30) => block({ id, cat: 'inne', at, min })

/** At the computer from 07:00 (input all the time unless a gap says otherwise), the regeneration begun at 14:00 by a click. */
function day(plan: PlanBlock[] = [gra('r', '14:00'), inne('w', '15:00')], settings: Record<string, unknown> = {}, first = 'r'): Scenario {
  return new Scenario({ date: DATE, plan, settings }).observe('07:00', null).start(first, '14:00')
}

const activityAt = (ctx: DayContext, t: number) => activityOf(ctx.events, computeDay(ctx).grid.start, t, 'pca')

function leaderAt(s: Scenario, t: number, o: { hold?: ReadonlySet<string>; gate?: number } = {}): AutoEvent[] {
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  const out = autoActions({ ctx, state, activity: activityAt(ctx, t), now: t, gate: o.gate ?? t, ...(o.hold ? { hold: o.hold } : {}) })
  s.write(out, t)
  return out.filter((e) => e.autoRule !== 'boundary')
}
const leader = (s: Scenario, time: string, o: { hold?: ReadonlySet<string>; gate?: string } = {}) => leaderAt(s, s.at(time), { ...(o.hold ? { hold: o.hold } : {}), ...(o.gate ? { gate: s.at(o.gate) } : {}) })
const regenEnds = (list: AutoEvent[]) => list.filter((e) => e.autoRule === REGEN_PLAN_RULE)

function click(s: Scenario, time: string, act: TimerAction) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const r = timerAction(ctx, computeDay(ctx), act, t, activityAt(ctx, t))
  if (r.ok) s.write(r.events, t)
  return r
}

const asksNext = (s: Scenario, time: string) => {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  return questionsOf({ ctx, state, activity: activityAt(ctx, t), now: t }).some((q) => q.kind === 'next' || q.kind === 'next2')
}
const asksNextAt = (s: Scenario, t: number) => {
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  return questionsOf({ ctx, state, activity: activityAt(ctx, t), now: t }).some((q) => q.kind === 'next' || q.kind === 'next2')
}
const fgAt = (s: Scenario, time: string) => timerNow(s.state(time)).fg?.info.id ?? null

function autoList(s: Scenario, time: string) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  const care = { waterOn: false, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 30 }
  return engineView({ ctx, state, energy: null, activity: activityAt(ctx, t), now: t, name: () => 'Gra, film', care, modePrefs: { sessionMode: true, classMode: true }, pending: null }).autos
}

const endId = (s: Scenario, time: string, block = 'r') => derivedId(DATE, 'auto', REGEN_PLAN_RULE, 'block.end', block, s.at(time))

describe('regeneracja przy komputerze kończy się sama o planowanym końcu (D667)', () => {
  it('o 14:30: koniec zrobiony (`fin`), reguła `regenPlan`, id z bloku i chwili; wcześniej nic; zapisany raz', () => {
    const s = day()
    expect(regenEnds(leader(s, '14:29'))).toEqual([])
    const out = regenEnds(leader(s, '14:30'))
    const at = s.at('14:30')
    expect(out).toEqual([{ id: endId(s, '14:30'), autoRule: REGEN_PLAN_RULE, k: 'block.end', block: 'r', at, done: true, rule: REGEN_PLAN_RULE, fin: true }])
    expect(regenEnds(leader(s, '14:31'))).toEqual([])
    expect(s.state('14:31').facts.blocks.get('r')).toMatchObject({ finished: true, done: true, endRule: REGEN_PLAN_RULE })
  })

  it('nie biegnie dalej: po końcu nic na pierwszym planie, następny blok się nie zaczyna sam', () => {
    const s = day()
    leader(s, '14:30')
    expect(fgAt(s, '14:40')).toBeNull()
    expect(s.state('14:40').facts.blocks.get('w')?.startedAt ?? null).toBeNull()
    expect(leader(s, '14:40')).toEqual([])
  })

  it('bez „Dalej?” – także zanim prowadzący zapisze koniec (bramka)', () => {
    const s = day()
    expect(asksNext(s, '14:30')).toBe(false)
    expect(regenEnds(leader(s, '14:31', { gate: '14:29' }))).toEqual([])
    expect(asksNext(s, '14:31')).toBe(false)
    expect(regenEnds(leader(s, '14:32'))).toMatchObject([{ block: 'r', at: s.at('14:30') }])
  })

  it('z „Przedłuż”: koniec o nowym planowanym końcu (14:45)', () => {
    const s = day().extend('r', 15, '14:20')
    expect(regenEnds(leader(s, '14:30'))).toEqual([])
    expect(asksNext(s, '14:35')).toBe(false)
    expect(regenEnds(leader(s, '14:45'))).toMatchObject([{ id: endId(s, '14:45'), block: 'r', at: s.at('14:45') }])
  })

  it('z pauzą: planowany koniec przesunięty o pauzę', () => {
    const s = day().pause('r', '14:10').resume('r', '14:20')
    expect(regenEnds(leader(s, '14:30'))).toEqual([])
    expect(regenEnds(leader(s, '14:40'))).toMatchObject([{ block: 'r', at: s.at('14:40') }])
  })

  it.each([20, 45])('start w środku minuty (14:00:%i): koniec w chwili zera odliczania paska (z sekundami), nie w minucie planowanego końca – także termin i id (T3209)', (sec) => {
    const s = new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null)
    // :20 – the day counts the block from 14:00 (its minute's end 14:30:00 came 20 s before the zero); :45 – from 14:01 (14:31:00, 15 s after it).
    const from = s.at('14:00') + sec * 1000
    s.write([{ k: 'block.start', block: 'r', at: from, bg: false, planned: { categoryId: 'regeneracja', variantId: 'gra', durationMin: 30, fixed: false, costs: null, bgCostPct: null }, confirmUntil: null, how: 'click' }], from)
    // The bar counts down to the instant its countdown reaches 0:00 (`block.endsAt`, E4a.1, T412): 30 min after the click.
    const t0 = s.at('14:10')
    const ctx0 = s.contextAt(t0)
    const state0 = computeDay(ctx0)
    const care = { waterOn: false, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 30 }
    const zero = engineView({ ctx: ctx0, state: state0, energy: null, activity: activityAt(ctx0, t0), now: t0, name: () => 'Gra, film', care, modePrefs: { sessionMode: true, classMode: true }, pending: null }).block!.endsAt!
    expect(zero).toBe(from + 30 * 60_000)
    // The leader's exact timer reaches the zero (after the minute of the planned end, when that comes first).
    const first = nextDeadline(state0, t0)!
    expect(first < zero ? nextDeadline(s.stateAt(first), first) : first).toBe(zero)
    // Not a second before the zero (the bar still counts down), at the zero – with it as its instant; its id from the minute of the planned
    // end (T3210: 14:30 for :20, 14:31 for :45).
    for (const t of [s.at('14:30'), zero - 1_000]) expect(regenEnds(leaderAt(s, t))).toEqual([])
    const out = regenEnds(leaderAt(s, zero))
    expect(out).toMatchObject([{ id: derivedId(DATE, 'auto', REGEN_PLAN_RULE, 'block.end', 'r', s.at(sec < 30 ? '14:30' : '14:31')), block: 'r', at: zero, done: true, fin: true }])
    expect(timerNow(s.stateAt(zero + 1_000)).fg).toBeNull()
    expect(regenEnds(leaderAt(s, s.at('14:31') + 5_000))).toEqual([])
    // No „Dalej?” in the minute after the zero either; „Cofnij” of that end – the block runs on and the end never comes back (its id taken).
    expect(asksNext(s, '14:31')).toBe(false)
    const ctx = s.contextAt(zero + 20_000)
    const r = timerAction(ctx, computeDay(ctx), { a: 'undo', target: out[0]!.id }, zero + 20_000, activityAt(ctx, zero + 20_000))
    expect(r.ok).toBe(true)
    if (r.ok) s.write(r.events, zero + 20_000)
    expect(regenEnds(leaderAt(s, zero + 30_000))).toEqual([])
    expect(timerNow(s.stateAt(zero + 30_000)).fg?.info.id).toBe('r')
    expect(asksNext(s, '14:32')).toBe(true)
  })

  it('termin prowadzącego: planowany koniec regeneracji', () => {
    const s = day()
    const t = s.at('14:10')
    expect(nextDeadline(s.stateAt(t), t)).toBe(s.at('14:30'))
  })

  it('„Przedłuż” czekające na drugie kliknięcie na tym komputerze (`hold`) wstrzymuje koniec; po zwolnieniu – o planowanym końcu', () => {
    const s = day()
    expect(regenEnds(leader(s, '14:30', { hold: new Set(['r']) }))).toEqual([])
    expect(regenEnds(leader(s, '14:31'))).toMatchObject([{ block: 'r', at: s.at('14:30') }])
  })

  it('bez „Cofnij”: Pauza w ostatnich sekundach odliczania i Wznów po czasie – biegnie dalej, „Dalej?”, nic nie kończy się w chwili kliknięcia (D686, T3214)', () => {
    const s = new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null)
    const ms = (time: string, sec: number) => s.at(time) + sec * 1000
    s.write([{ k: 'block.start', block: 'r', at: ms('14:00', 20), bg: false, planned: { categoryId: 'regeneracja', variantId: 'gra', durationMin: 30, fixed: false, costs: null, bgCostPct: null }, confirmUntil: null, how: 'click' }], ms('14:00', 20))
    // Paused 15 s before its zero (14:30:20): 30 whole minutes ran; resumed at 14:45:10 – its zero falls at the resume itself (14:45:10).
    s.write([{ k: 'block.pause', block: 'r', at: ms('14:30', 5) }], ms('14:30', 5))
    expect(regenEnds(leaderAt(s, ms('14:30', 30)))).toEqual([])
    s.write([{ k: 'block.resume', block: 'r', at: ms('14:45', 10), confirmUntil: null }], ms('14:45', 10))
    expect(endsAtOf(s.stateAt(ms('14:45', 15)), timerNow(s.stateAt(ms('14:45', 15))).fg!)).toBe(ms('14:45', 10))
    expect(regenEnds(leaderAt(s, ms('14:45', 15)))).toEqual([])
    expect(regenEnds(leaderAt(s, s.at('14:50')))).toEqual([])
    expect(fgAt(s, '14:50')).toBe('r')
    expect(asksNext(s, '14:46')).toBe(true)
  })

  /** Begun 14:00:20, paused 14:30:05 (15 s before its zero), resumed 14:45:10 – its zero at the resume (D686). */
  function resumedLate(settings: Record<string, unknown> = {}, plan: PlanBlock[] = [gra('r', '14:00'), inne('w', '15:00')]) {
    const s = new Scenario({ date: DATE, plan, settings }).observe('07:00', null)
    const ms = (time: string, sec: number) => s.at(time) + sec * 1000
    s.write([{ k: 'block.start', block: 'r', at: ms('14:00', 20), bg: false, planned: { categoryId: 'regeneracja', variantId: 'gra', durationMin: 30, fixed: false, costs: null, bgCostPct: null }, confirmUntil: null, how: 'click' }], ms('14:00', 20))
    s.write([{ k: 'block.pause', block: 'r', at: ms('14:30', 5) }], ms('14:30', 5))
    s.write([{ k: 'block.resume', block: 'r', at: ms('14:45', 10), confirmUntil: null }], ms('14:45', 10))
    return { s, ms }
  }

  it('D687: wznowienie po czasie, potem „Przedłuż 15” na czas (14:50) – koniec sam o nowym zerze 15:00:10', () => {
    const { s, ms } = resumedLate()
    expect(asksNext(s, '14:46')).toBe(true)
    expect(click(s, '14:50', { a: 'extend', minutes: 15 }).ok).toBe(true)
    expect(regenEnds(leaderAt(s, ms('15:00', 5)))).toEqual([])
    expect(regenEnds(leaderAt(s, ms('15:00', 10)))).toMatchObject([{ block: 'r', at: ms('15:00', 10) }])
  })

  it('wznowienie po czasie, potem spóźnione „Przedłuż 15” (15:20, nowe zero 15:00:10): bez końca wstecz – „Dalej?” (T3216)', () => {
    const { s } = resumedLate()
    expect(click(s, '15:20', { a: 'extend', minutes: 15 }).ok).toBe(true)
    expect(regenEnds(leaderAt(s, s.at('15:20') + 5_000))).toEqual([])
    expect(fgAt(s, '15:21')).toBe('r')
    expect(asksNext(s, '15:21')).toBe(true)
  })

  it('„Przedłuż” z `hold` przy zerze, potwierdzone później niż jego minuty (14:50, koniec 14:45): bez końca wstecz – „Dalej?” (T3216)', () => {
    const s = day()
    expect(regenEnds(leader(s, '14:30', { hold: new Set(['r']) }))).toEqual([])
    expect(click(s, '14:50', { a: 'extend', minutes: 15 }).ok).toBe(true)
    expect(regenEnds(leaderAt(s, s.at('14:50') + 5_000))).toEqual([])
    expect(asksNext(s, '14:51')).toBe(true)
  })

  it('„jednym ciągiem przy komputerze”: wznowienie po czasie nie kończy bloku w chwili kliknięcia ani nie zaczyna następnego (D686, T3216)', () => {
    const { s, ms } = resumedLate({ deskChain: true }, [gra('r', '14:00'), inne('w', '14:47')])
    expect(leaderAt(s, ms('14:45', 15))).toEqual([])
    expect(fgAt(s, '14:46')).toBe('r')
    expect(asksNext(s, '14:46')).toBe(true)
  })

  it('bez „Cofnij”: pauza w trakcie i wznowienie z czasem w zapasie – koniec sam o nowym zerze (D686 tylko dla końca, który minął)', () => {
    const s = day().pause('r', '14:10').resume('r', '14:25')
    expect(regenEnds(leader(s, '14:44'))).toEqual([])
    expect(asksNext(s, '14:44')).toBe(false)
    expect(regenEnds(leader(s, '14:45'))).toMatchObject([{ block: 'r', at: s.at('14:45') }])
  })

  it('tylko na żywo (D692, T3219, T3249): okno opóźnień synchronizacji (15 min) – do Z + okno koniec o zerze; Z + okno + 1 s – nic, „Dalej?” jak przed 1.39.0', () => {
    // The window: a leader asleep is taken over after `SILENT_MS`, a gate held by a presence up to `FRESH_MS`, an idle presence every 5 min.
    expect(REGEN_LIVE_MS).toBe(Math.max(SILENT_MS, FRESH_MS) + PRESENCE_IDLE_EVERY_MS)
    expect(REGEN_LIVE_MS).toBe(15 * 60_000)
    const late = day()
    expect(regenEnds(leaderAt(late, late.at('14:30') + REGEN_LIVE_MS))).toMatchObject([{ block: 'r', at: late.at('14:30'), done: true }])
    const later = day()
    const after = later.at('14:30') + REGEN_LIVE_MS + 1_000
    expect(regenEnds(leaderAt(later, after))).toEqual([])
    expect(timerNow(later.stateAt(after + 1_000)).fg?.info.id).toBe('r')
    expect(asksNextAt(later, after)).toBe(true)
  })

  it('aplikacja uśpiona przez zero: 8 min bez reakcji – po wybudzeniu koniec o zerze; 30 min – „Dalej?”, nie koniec wstecz (D692, T3249)', () => {
    const short = day()
    expect(regenEnds(leader(short, '14:29'))).toEqual([])
    // Nobody wrote anything from 14:29 to 14:38 (the computer asleep).
    expect(regenEnds(leader(short, '14:38'))).toMatchObject([{ block: 'r', at: short.at('14:30'), done: true }])
    const long = day()
    expect(regenEnds(leader(long, '14:29'))).toEqual([])
    expect(regenEnds(leader(long, '15:00'))).toEqual([])
    expect(fgAt(long, '15:01')).toBe('r')
    expect(asksNext(long, '15:01')).toBe(true)
  })

  it.each([false, true])('bramka prowadzącego za zerem (14:27 do 14:32:30): koniec `regenPlan` o 14:30 zrobiony, gdy bramka dojdzie – bez końca `idle` (przerwa w wejściu: %s, T3249)', (gap) => {
    const s = day()
    // A film without input from 14:15 (no question, so no end by the idle threshold either).
    if (gap) s.gap('14:15', null)
    for (const time of ['14:30', '14:31', '14:32']) expect([time, leaderAt(s, s.at(time), { gate: s.at('14:27') })]).toEqual([time, []])
    const t = s.at('14:32') + 30_000
    expect(leaderAt(s, t)).toMatchObject([{ autoRule: REGEN_PLAN_RULE, block: 'r', at: s.at('14:30'), done: true, fin: true }])
    expect(s.stateAt(t + 1_000).facts.blocks.get('r')).toMatchObject({ done: true, endRule: REGEN_PLAN_RULE })
  })

  it('komputer, który nie prowadzi, o 14:32:05 bez zdarzenia końca: bez „Dalej?” (koniec prowadzącego zwykle dojdzie w oknie, T3249)', () => {
    const s = day()
    expect(asksNextAt(s, s.at('14:32') + 5_000)).toBe(false)
    expect(asksNextAt(s, s.at('14:44'))).toBe(false)
  })

  it('prośba po fakcie dzieląca przebieg, zapisana po nowym zerze (14:45, zero 14:44): bez końca wstecz – „Dalej?” (T3246)', () => {
    const s = day().pause('r', '14:10').resume('r', '14:20')
    // No pass at 14:40 (another leader late); at 14:45 a request after the fact 14:30–14:34 over the run – the zero moves to 14:44.
    const t = s.at('14:45')
    const r = requestAction(s.stateAt(t), { a: 'requestAfter', request: 'q1', person: null, from: s.at('14:30'), to: s.at('14:34') }, t)
    if (!r.ok) throw new Error(r.why)
    s.write(r.events, t)
    const st = s.stateAt(t + 5_000)
    expect(endsAtOf(st, timerNow(st).fg!)).toBe(s.at('14:44'))
    expect(regenEnds(leaderAt(s, t + 5_000))).toEqual([])
    expect(fgAt(s, '14:46')).toBe('r')
    expect(asksNext(s, '14:46')).toBe(true)
  })

  it('odpowiedź zapisana później z chwilą wstecz („Skończyła się o 14:12” – o 14:38, zero 14:37): bez końca wstecz – „Dalej?” (T3246)', () => {
    const s = day()
    // A request at 14:05 interrupting the regeneration; its end and the resume at 14:12 written only at 14:38 (an answer after the fact).
    const at5 = s.at('14:05')
    const r = requestAction(s.stateAt(at5), { a: 'requestNow', request: 'q1', person: null }, at5)
    if (!r.ok) throw new Error(r.why)
    s.write(r.events, at5)
    expect(fgAt(s, '14:06')).toBeNull()
    const t = s.at('14:38')
    s.write([{ k: 'request.end', request: 'q1', at: s.at('14:12') }, { k: 'block.resume', block: 'r', at: s.at('14:12'), confirmUntil: null, autoRule: 'requestResume' }], t)
    const st = s.stateAt(t + 5_000)
    expect(endsAtOf(st, timerNow(st).fg!)).toBe(s.at('14:37'))
    expect(regenEnds(leaderAt(s, t + 5_000))).toEqual([])
    expect(asksNext(s, '14:39')).toBe(true)
  })

  it('wersja reguł: starsza wersja ustępuje prowadzenia (nie zna końca `regenPlan`)', () => {
    expect(RULES_VERSION).toBeGreaterThanOrEqual(25)
  })
})

describe('tylko regeneracja przy komputerze, elastyczna – inne jak dotąd', () => {
  it('blok pracy przy komputerze: „Dalej?”, bez końca samego o planowanym końcu', () => {
    const s = day([inne('a', '14:00'), inne('w', '15:00')], {}, 'a')
    expect(regenEnds(leader(s, '14:30'))).toEqual([])
    expect(asksNext(s, '14:30')).toBe(true)
    expect(fgAt(s, '14:31')).toBe('a')
  })

  it('regeneracja poza komputerem (spacer): bez `regenPlan` – kończy ją powrót do komputera', () => {
    const s = day([block({ id: 'r', cat: 'regeneracja', variant: 'spacer', at: '14:00', min: 30 }), inne('w', '15:00')])
    expect(regenEnds(leader(s, '14:30'))).toEqual([])
  })

  it('stała regeneracja przy komputerze: jak blok stały (koniec według planu), nie `regenPlan`', () => {
    const s = new Scenario({ date: DATE, plan: [gra('r', '14:00', 30, { fixed: true }), inne('w', '15:00')] }).observe('07:00', null)
    leader(s, '14:00')
    expect(regenEnds(leader(s, '14:30'))).toEqual([])
    expect(regenEnds(leader(s, '14:41'))).toEqual([])
    expect(s.state('14:42').facts.blocks.get('r')?.endRule).toBe('fixedNoReaction')
  })

  it('„jednym ciągiem przy komputerze” (D570) wygrywa: koniec i start następnego w tej samej chwili', () => {
    const s = day([gra('r', '14:00'), inne('w', '14:30')], { deskChain: true })
    const out = leader(s, '14:30')
    expect(out.map((e) => `${e.autoRule} ${e.k} ${e.block}`)).toEqual(['deskChain block.end r', 'deskChain block.start w'])
  })
})

describe('„Cofnij” końca (D667)', () => {
  it('lista „zrobione automatycznie”: „Skończono: <nazwa>” z „Cofnij”', () => {
    const s = day()
    leader(s, '14:30')
    const items = autoList(s, '14:31').items.filter((x) => x.id === endId(s, '14:30'))
    expect(items).toEqual([{ id: endId(s, '14:30'), text: 'Skończono: Gra, film', undo: true }])
    expect(autoText({ id: 'x', k: 'block.end', rule: REGEN_PLAN_RULE, block: 'r', request: null, at: 0, c: 'pca' }, 'Gra, film', '14:30')).toBe('Skończono: Gra, film')
  })

  it('„Cofnij”: blok biegnie dalej, „Dalej?” jak przed 1.39.0; „Przedłuż” na czas – już nie kończy się sam o nowym zerze (D686, T3213)', () => {
    const s = day()
    leader(s, '14:30')
    expect(click(s, '14:32', { a: 'undo', target: endId(s, '14:30') }).ok).toBe(true)
    expect(fgAt(s, '14:33')).toBe('r')
    expect(regenEnds(leader(s, '14:33'))).toEqual([])
    expect(asksNext(s, '14:33')).toBe(true)
    expect(click(s, '14:34', { a: 'extend', minutes: 15 }).ok).toBe(true)
    // The planned end with the extension (14:45): no end by itself there – „Dalej?” at it, as before 1.39.0.
    expect(regenEnds(leader(s, '14:45'))).toEqual([])
    expect(regenEnds(leader(s, '14:50'))).toEqual([])
    expect(fgAt(s, '14:50')).toBe('r')
    expect(asksNext(s, '14:45')).toBe(true)
  })

  it('po „Cofnij” korekta startu o minutę wcześniej (planowany koniec 14:29) – bez końca wstecz, „Dalej?” (D686, T3213)', () => {
    const s = day()
    leader(s, '14:30')
    expect(click(s, '14:32', { a: 'undo', target: endId(s, '14:30') }).ok).toBe(true)
    s.write([{ k: 'block.fix', block: 'r', at: s.at('14:33'), start: s.at('13:59'), end: null }], s.at('14:33'))
    expect(timerNow(s.state('14:34')).fg?.plannedEnd).toBe(s.state('14:34').facts.blocks.get('r')!.startedAt! + 30)
    expect(regenEnds(leader(s, '14:34'))).toEqual([])
    expect(fgAt(s, '14:35')).toBe('r')
    expect(asksNext(s, '14:35')).toBe(true)
  })

  it('termin prowadzącego po „Cofnij” i „Przedłuż” (`nextDeadline(…, events)`): drugie „Dalej?” 30 min po zobaczeniu', () => {
    const s = day()
    leader(s, '14:30')
    expect(click(s, '14:32', { a: 'undo', target: endId(s, '14:30') }).ok).toBe(true)
    // „Przedłuż” on time: the planned end 14:45 – another id, its „Cofnij” only in the day's events.
    expect(click(s, '14:34', { a: 'extend', minutes: 15 }).ok).toBe(true)
    const q = (() => {
      const t = s.at('14:46')
      const ctx = s.contextAt(t)
      const state = computeDay(ctx)
      return questionsOf({ ctx, state, activity: activityAt(ctx, t), now: t }).find((x) => x.kind === 'next')!
    })()
    s.seen(q.id, '14:46')
    // After 14:55 (the planned end + 10 min, a deadline of every running block).
    const t = s.at('14:56')
    const ctx = s.contextAt(t)
    const state = computeDay(ctx)
    // The second ask 30 min after the first was seen (15:16) – within the zero's window (15 min) only with the day's events: without them the
    // „Cofnij” is unknown and the regeneration seems to end by itself (no question, no deadline left) – `folder.ts` gives them.
    expect(nextDeadline(state, t, ctx.events)).toBe(s.at('15:16'))
    expect(nextDeadline(state, t)).not.toBe(s.at('15:16'))
  })

  it('drugi komputer widzi „Cofnij” przed samym końcem (jest tylko `undo`): „Dalej?”, nie zawieszony blok (T3217)', () => {
    const s = day()
    // The leader's end has not reached this computer yet – only your „Cofnij” of it (an `undo` of its id).
    s.write([{ k: 'undo', at: s.at('14:31'), target: endId(s, '14:30'), reason: 'user' }], s.at('14:31'), 'pcb')
    expect(fgAt(s, '14:32')).toBe('r')
    expect(asksNext(s, '14:32')).toBe(true)
    expect(regenEnds(leader(s, '14:32'))).toEqual([])
  })

  it('„Cofnij” ciągu przy komputerze, który zakończył regenerację: bez końca `regenPlan` wstecz – „Dalej?” (T3216)', () => {
    const s = day([gra('r', '14:00'), inne('w', '14:30')], { deskChain: true })
    const chain = leader(s, '14:30')
    expect(chain.map((e) => `${e.autoRule} ${e.k} ${e.block}`)).toEqual(['deskChain block.end r', 'deskChain block.start w'])
    expect(click(s, '14:31', { a: 'undo', target: chain[1]!.id }).ok).toBe(true)
    expect(fgAt(s, '14:31')).toBe('r')
    expect(regenEnds(leaderAt(s, s.at('14:31') + 5_000))).toEqual([])
    expect(fgAt(s, '14:32')).toBe('r')
    expect(asksNext(s, '14:32')).toBe(true)
  })

  it('sprawdzanie prowadzącego (`revalidate`) cofa ciąg o 14:31 – to nie Twoja reakcja: koniec sam o 14:30, bo w oknie; o 14:46 – poza nim, „Dalej?” (T3247, T3249)', () => {
    for (const [when, ends] of [['14:31', true], ['14:46', false]] as const) {
      const s = day([gra('r', '14:00'), inne('w', '14:30')], { deskChain: true })
      const chain = leader(s, '14:30')
      expect(chain.map((e) => `${e.autoRule} ${e.k} ${e.block}`)).toEqual(['deskChain block.end r', 'deskChain block.start w'])
      const t = s.at(when)
      s.write(chain.map((e) => ({ id: derivedId(DATE, 'auto', 'revalidate', e.id), k: 'undo', at: t, target: e.id, reason: 'later log', autoRule: 'revalidate' })), t)
      expect(fgAt(s, when)).toBe('r')
      const out = regenEnds(leaderAt(s, t + 5_000))
      if (ends) expect([when, out]).toMatchObject([when, [{ block: 'r', at: s.at('14:30') }]])
      else {
        expect([when, out]).toEqual([when, []])
        expect(asksNext(s, '14:47')).toBe(true)
      }
    }
  })

  it('„Cofnij” ciągu przy komputerze, potem „Przedłuż” na czas: bez końca samego o nowym zerze – „Dalej?” (D692, T3247)', () => {
    const s = day([gra('r', '14:00'), inne('w', '14:30')], { deskChain: true })
    const chain = leader(s, '14:30')
    expect(click(s, '14:31', { a: 'undo', target: chain[1]!.id }).ok).toBe(true)
    expect(click(s, '14:32', { a: 'extend', minutes: 15 }).ok).toBe(true)
    expect(leader(s, '14:45')).toEqual([])
    expect(fgAt(s, '14:46')).toBe('r')
    expect(asksNext(s, '14:45')).toBe(true)
  })

  it('drugi komputer: samo `undo` końca 14:30 (końca jeszcze nie ma), potem „Przedłuż” – bez końca samego o nowym zerze (T3247)', () => {
    const s = day()
    s.write([{ k: 'undo', at: s.at('14:31'), target: endId(s, '14:30'), reason: 'user' }], s.at('14:31'), 'pcb')
    expect(click(s, '14:32', { a: 'extend', minutes: 15 }).ok).toBe(true)
    expect(regenEnds(leader(s, '14:45'))).toEqual([])
    expect(fgAt(s, '14:46')).toBe('r')
    expect(asksNext(s, '14:45')).toBe(true)
  })

  it('korekta startu wcześniej (o 14:15 start na 13:40, plan do 14:10): bez końca wstecz – „Dalej?” (T3216)', () => {
    const s = day()
    s.write([{ k: 'block.fix', block: 'r', at: s.at('14:15'), start: s.at('13:40'), end: null }], s.at('14:15'))
    expect(timerNow(s.state('14:16')).fg?.plannedEnd).toBe(s.state('14:16').facts.blocks.get('r')!.startedAt! + 30)
    expect(regenEnds(leaderAt(s, s.at('14:15') + 5_000))).toEqual([])
    expect(fgAt(s, '14:16')).toBe('r')
    expect(asksNext(s, '14:16')).toBe(true)
  })

  it('po „Cofnij” Pauza i Wznów w jednej minucie (inne sekundy przebiegu) nie przywracają cofniętego końca (T3210)', () => {
    const s = new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null)
    const ms = (time: string, sec: number) => s.at(time) + sec * 1000
    s.write([{ k: 'block.start', block: 'r', at: ms('14:00', 20), bg: false, planned: { categoryId: 'regeneracja', variantId: 'gra', durationMin: 30, fixed: false, costs: null, bgCostPct: null }, confirmUntil: null, how: 'click' }], ms('14:00', 20))
    const [end] = regenEnds(leaderAt(s, ms('14:30', 20)))
    expect(end).toMatchObject({ block: 'r', at: ms('14:30', 20) })
    const undoAt = ms('14:30', 40)
    const ctx = s.contextAt(undoAt)
    const r = timerAction(ctx, computeDay(ctx), { a: 'undo', target: end!.id }, undoAt, activityAt(ctx, undoAt))
    if (!r.ok) throw new Error(r.why)
    s.write(r.events, undoAt)
    // 0 min of pause: the planned end stays 14:30, the open run now begun at 14:40:25.
    s.write([{ k: 'block.pause', block: 'r', at: ms('14:40', 10) }], ms('14:40', 10))
    s.write([{ k: 'block.resume', block: 'r', at: ms('14:40', 25), confirmUntil: null }], ms('14:40', 25))
    expect(regenEnds(leaderAt(s, ms('14:40', 30)))).toEqual([])
    expect(timerNow(s.stateAt(ms('14:40', 40))).fg?.info.id).toBe('r')
    expect(asksNext(s, '14:41')).toBe(true)
  })

  it('po „Cofnij” pauzy i „Przedłuż” – do końca bloku bez końca samego, „Dalej?” jak dotąd (D686, T3213)', () => {
    const s = day()
    leader(s, '14:30')
    expect(click(s, '14:32', { a: 'undo', target: endId(s, '14:30') }).ok).toBe(true)
    // Pause 14:50–14:52: the planned end moves by 2 min to 14:32 – before the resume.
    s.pause('r', '14:50').resume('r', '14:52')
    expect(regenEnds(leader(s, '14:53'))).toEqual([])
    expect(fgAt(s, '14:54')).toBe('r')
    expect(asksNext(s, '14:54')).toBe(true)
    // „Przedłuż” 15 and 30 min – the planned end 15:17, after the run: still no end by itself (the block's end was taken back).
    expect(click(s, '14:55', { a: 'extend', minutes: 15 }).ok).toBe(true)
    expect(click(s, '14:57', { a: 'extend', minutes: 30 }).ok).toBe(true)
    expect(regenEnds(leader(s, '15:17'))).toEqual([])
    expect(asksNext(s, '15:17')).toBe(true)
    expect(fgAt(s, '15:18')).toBe('r')
  })

  it('po „Cofnij” spóźnione „Przedłuż” (planowany koniec już minął): bez końca wstecz – „Dalej?” jak dotąd (T3212)', () => {
    const s = day()
    leader(s, '14:30')
    expect(click(s, '14:32', { a: 'undo', target: endId(s, '14:30') }).ok).toBe(true)
    // +15 at 14:50: the planned end 14:45 – before the click.
    expect(click(s, '14:50', { a: 'extend', minutes: 15 }).ok).toBe(true)
    expect(regenEnds(leaderAt(s, s.at('14:50') + 5_000))).toEqual([])
    expect(fgAt(s, '14:51')).toBe('r')
    expect(asksNext(s, '14:51')).toBe(true)
  })

  it('po „Cofnij” korekta sekund startu (ten sam przebieg, inne zero odliczania): cofnięty koniec nie wraca – id z minuty planowanego końca (T3210)', () => {
    const s = new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null)
    const ms = (time: string, sec: number) => s.at(time) + sec * 1000
    s.write([{ k: 'block.start', block: 'r', at: ms('14:00', 20), bg: false, planned: { categoryId: 'regeneracja', variantId: 'gra', durationMin: 30, fixed: false, costs: null, bgCostPct: null }, confirmUntil: null, how: 'click' }], ms('14:00', 20))
    const [end] = regenEnds(leaderAt(s, ms('14:30', 20)))
    const undoAt = ms('14:30', 40)
    const ctx = s.contextAt(undoAt)
    const r = timerAction(ctx, computeDay(ctx), { a: 'undo', target: end!.id }, undoAt, activityAt(ctx, undoAt))
    if (!r.ok) throw new Error(r.why)
    s.write(r.events, undoAt)
    // The start corrected to 14:00:10 – the same minute: the planned end stays 14:30, the countdown's zero is 14:30:10 now.
    s.write([{ k: 'block.fix', block: 'r', at: ms('14:31', 0), start: ms('14:00', 10), end: null }], ms('14:31', 0))
    const st = s.stateAt(ms('14:31', 5))
    const fg = timerNow(st).fg!
    // The open run began before the planned end (no reaction since the end you took back), its zero moved by the correction.
    expect(fg.fact.runs.at(-1)!.from).toBeLessThan(fg.plannedEnd)
    expect(endsAtOf(st, fg)).toBe(ms('14:30', 10))
    expect(regenEnds(leaderAt(s, ms('14:31', 5)))).toEqual([])
    expect(fgAt(s, '14:32')).toBe('r')
  })

  it('po starcie innego bloku „Cofnij” odmawia, a lista nie ma przy nim „Cofnij”', () => {
    const s = day()
    leader(s, '14:30')
    expect(click(s, '14:35', { a: 'start', block: 'w' }).ok).toBe(true)
    const r = click(s, '14:36', { a: 'undo', target: endId(s, '14:30') })
    expect(r.ok).toBe(false)
    expect(autoList(s, '14:37').items.find((x) => x.id === endId(s, '14:30'))?.undo).toBe(false)
    expect(fgAt(s, '14:37')).toBe('w')
  })

  it('CSV: uwaga „koniec według planu”', () => {
    const s = day()
    leader(s, '14:30')
    const names = { rd: rdFrom({}), settings: s.settings, routines: [], requests: [] }
    const rows = csvOf([{ ctx: s.contextAt(s.at('14:40')), names }])['bloki.csv']
    expect(rows.split('\n').find((l) => l.includes('Gra, film'))).toContain('koniec według planu')
  })
})
