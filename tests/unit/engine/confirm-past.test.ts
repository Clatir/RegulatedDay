/**
 * D655 „Potwierdź minione wg planu”: today's blocks of the plan assumed before now (the drawing's rule – `supposedOf`, with those left out of the
 * energy too) whose planned end passed and whose whole place no fact took – each taken as done by its plan with the very facts of the ritual's
 * „odbył się” (a start „według planu”, a done end; no sample of time, no note), its „Cofnij” – that of „Dodaj jako zrealizowane”. A block with
 * „Nie licz do energii” confirmed so stays out of the energy (T: the only start that keeps D648).
 */
import { describe, expect, it } from 'vitest'
import { blockEvidence } from '@shared/engine/game'
import { costEvidence, timeSamples } from '@shared/engine/calibration'
import { blockInfos } from '@shared/engine/blocks'
import { foldFacts, viewAt } from '@shared/engine/facts'
import { happenedDrafts } from '@shared/engine/happened'
import { horizonDay } from '@shared/engine/week'
import { applyJudged, foregroundRuns, judgeCands, placesOf, templateDoneDrafts, type ApplyDay } from '@shared/engine/templateApply'
import { POOLS } from '@shared/model/categories'
import { confirmPastDrafts, pastToConfirm } from '@shared/engine/confirmPast'
import { computeDay } from '@shared/engine/day'
import { computeEnergy, supposedOf } from '@shared/engine/energy'
import { atOf, gridOf, idxOf } from '@shared/engine/grid'
import { ritualActivity, ritualAnswer, ritualRows } from '@shared/engine/ritual'
import { simEvents } from '@shared/engine/sim'
import { templateDoneUndo } from '@shared/engine/templateApply'
import type { Pool } from '@shared/model/categories'
import { RULES_VERSION } from '@shared/model/events'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { dayEnd, logicalDayOf, ownLogicalMinuteOf, placeLogical, resolveLogical } from '@shared/time/day'
import { Scenario, block, lm } from './dsl'

const DATE = '2026-11-25'
const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const costs = (head: number) => ({ head, emotions: 0, senses: 0, body: 0 })
const own = (id: string, cat: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat, at, min, origin: 'user' }), ...o })
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
const sc = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0, categories: { rutyny: { startsInBackground: true } } } }).checkin('06:30', FULL)

/** The day at `now` and its context. */
function dayAt(s: Scenario, now: string) {
  const ctx = s.contextAt(s.at(now))
  return { ctx, state: computeDay(ctx) }
}

/** The day with `drafts` written at `now` (as the main process lays them – `simEvents`). */
function withDrafts(s: Scenario, now: string, drafts: Parameters<typeof simEvents>[1]) {
  const { ctx } = dayAt(s, now)
  const c = { ...ctx, events: [...ctx.events, ...simEvents(ctx, drafts, ctx.now, { c: 'pca', n: 1000 })] }
  return { ctx: c, state: computeDay(c) }
}

describe('D655 – co „Potwierdź minione wg planu” proponuje', () => {
  it('minione zakładane: z przodu, w tle (D647), stały bez startu (D646), „Nie licz do energii” (D648); bez: przez „teraz”, zaczętych, z faktem z przodu', () => {
    const plan = [
      own('a', 'inne', '08:00', 60),
      own('r', 'rutyny', '07:00', 30, { costs: costs(5) }),
      own('f', 'analiza', '10:00', 30, { fixed: true }),
      own('n', 'inne', '10:30', 30, { noEnergy: true }),
      own('x', 'inne', '11:00', 60),
      own('now', 'inne', '11:30', 60),
      own('b', 'inne', '09:00', 60),
      LATER
    ]
    // „x” was taken by a run of „b” begun late (11:00–11:20), „b” itself began – neither is offered.
    const s = sc(plan).ran('b', '11:00', '11:20')
    const { state } = dayAt(s, '12:00')
    expect(pastToConfirm(state).map((x) => [x.id, x.bg])).toEqual([
      ['r', true],
      ['a', false],
      ['f', false],
      ['n', false]
    ])
  })
})

describe('D655 – fakty jak „odbył się” rytuału', () => {
  const plan = [own('a', 'inne', '08:00', 60), own('r', 'rutyny', '07:00', 30, { costs: costs(5) }), own('f', 'analiza', '10:00', 30, { fixed: true }), LATER]

  it('te same zdarzenia co odpowiedź „odbył się” w rytuale (start „według planu” na miejscu z planu, koniec „zrobione”), w tle – w tle', () => {
    const s = sc(plan)
    const { ctx, state } = dayAt(s, '12:00')
    const d = confirmPastDrafts(ctx, state, ['a', 'r', 'f'])
    expect(d.taken).toEqual(['r', 'a', 'f'])
    expect(d.skipped).toEqual([])
    const rows = ritualRows(state, ritualActivity(ctx, state)).filter((x) => x.kind === 'skipped')
    const ritual = ['r', 'a', 'f'].flatMap((id) => ritualAnswer(state, rows.find((x) => x.kind === 'skipped' && x.block === id)!, 'happened', ctx.now, null, null, ctx.plan)!)
    expect(d.drafts).toEqual(ritual)
    expect(d.drafts.filter((e) => e.k === 'block.start').map((e) => [e.block, e.how, e.bg])).toEqual([
      ['r', 'plan', true],
      ['a', 'plan', false],
      ['f', 'plan', false]
    ])
  })

  it('gra, kalibracja, próbki czasu: jak po rytuale – bez próbki czasu i bez nuty trafności (czasy z planu, nie od Ciebie)', () => {
    const s = sc(plan)
    const { ctx, state } = dayAt(s, '12:00')
    const confirmed = withDrafts(s, '12:00', confirmPastDrafts(ctx, state, ['a', 'f']).drafts)
    const rows = ritualRows(state, ritualActivity(ctx, state))
    const happened = ['a', 'f'].flatMap((id) => ritualAnswer(state, rows.find((x) => x.kind === 'skipped' && x.block === id)!, 'happened', ctx.now, null, null, ctx.plan)!)
    const ritual = withDrafts(s, '12:00', happened)
    // Done, by the plan's times – no sample of time either way.
    expect(confirmed.state.facts.blocks.get('a')).toMatchObject({ startedAt: idxOf(confirmed.state.grid, s.at('08:00')), endedAt: idxOf(confirmed.state.grid, s.at('09:00')), done: true, startHow: 'plan' })
    expect(timeSamples(confirmed.ctx, confirmed.state)).toEqual([])
    expect(timeSamples(confirmed.ctx, confirmed.state)).toEqual(timeSamples(ritual.ctx, ritual.state))
    const evidence = (x: { ctx: typeof ctx; state: typeof state }) => blockEvidence(x.ctx, x.state).map((e) => ({ id: e.f.id, start: e.givenStart, end: e.givenEnd }))
    expect(evidence(confirmed)).toEqual(evidence(ritual))
    expect(evidence(confirmed).every((e) => !e.start && !e.end)).toBe(true)
  })

  it('„Cofnij”: undo obu faktów każdego bloku; blok zmieniony od tego czasu zostaje', () => {
    const s = sc(plan)
    const { ctx, state } = dayAt(s, '12:00')
    const written = withDrafts(s, '12:00', confirmPastDrafts(ctx, state, ['a', 'f']).drafts)
    const ids = written.ctx.events.filter((e) => e.c === 'pca' && e.n >= 1000).map((e) => e.id)
    const u = templateDoneUndo(written.state.facts, written.ctx.events, ids, 'pca', written.ctx.now)
    expect(typeof u).toBe('object')
    if (typeof u === 'string') return
    expect(u.undone.sort()).toEqual(['a', 'f'])
    expect(u.drafts.filter((e) => e.k === 'undo')).toHaveLength(4)
  })
})

describe('D655 – „Nie licz do energii” po potwierdzeniu wg planu', () => {
  it('blok „nie licz” potwierdzony wg planu dalej nie liczy się do energii; ten sam bez przełącznika – liczy się', () => {
    const run = (noEnergy: boolean) => {
      const s = sc([own('a', 'inne', '08:00', 60, { costs: costs(30), ...(noEnergy ? { noEnergy: true } : {}) }), LATER])
      const { ctx, state } = dayAt(s, '12:00')
      const done = withDrafts(s, '12:00', confirmPastDrafts(ctx, state, ['a']).drafts)
      expect(done.state.facts.blocks.get('a')!.startedAt).not.toBeNull()
      expect(done.state.blocks.find((b) => b.id === 'a')!.noEnergy === true).toBe(noEnergy)
      const e = computeEnergy(done.ctx, done.state, { moduleOn: true })
      return e.series.head[idxOf(done.state.grid, s.at('09:00'))]
    }
    expect(run(true)).toBe(100)
    expect(run(false)).toBe(70)
  })

  it('blok „nie licz” zaczęty kliknięciem (nie wg planu) liczy się z faktów jak dotąd', () => {
    const s = sc([own('a', 'inne', '08:00', 60, { costs: costs(30), noEnergy: true }), LATER]).ran('a', '08:00', '09:00')
    const { ctx, state } = dayAt(s, '12:00')
    expect(state.blocks.find((b) => b.id === 'a')!.noEnergy).toBeUndefined()
    expect(computeEnergy(ctx, state, { moduleOn: true }).series.head[idxOf(state.grid, s.at('09:00'))]).toBe(70)
    expect(lm('09:00')).toBe(9 * 60)
  })
})

/**
 * A day with a fact before the blocks (a block ran 06:40–07:00): the time without a block after the confirmed ones is free time either way – what
 * the day's engine makes of time free of facts (`rest`) is no part of what the confirmation may change (T).
 */
const EARLY = own('early', 'inne', '06:40', 20)
const scf = (plan: PlanBlock[]) => sc([EARLY, ...plan]).ran('early', '06:40', '07:00')

/** The drawn energy of the day at `now` (as the lanes: the plan's blocks assumed) before „Potwierdź minione wg planu” and after it (all offered, or `ids`). */
function beforeAfter(s: Scenario, now: string, ids?: string[]) {
  const { ctx, state } = dayAt(s, now)
  const before = computeEnergy(ctx, state, { moduleOn: true, assumePlan: true })
  const d = confirmPastDrafts(ctx, state, ids ?? pastToConfirm(state).map((x) => x.id))
  const done = withDrafts(s, now, d.drafts)
  const after = computeEnergy(done.ctx, done.state, { moduleOn: true, assumePlan: true })
  const head = (e: typeof before, hhmm: string) => e.series.head[idxOf(state.grid, s.at(hhmm))]
  return { before, after, taken: d.taken, head, done }
}
/**
 * The first minute up to now where two curves differ (null – none). From now on the day with the confirmation has the click of now in its log (you
 * are at the computer then – as any click), so only the past is the confirmation's.
 */
const firstDiff = (a: ReturnType<typeof computeEnergy>, b: ReturnType<typeof computeEnergy>, upTo: number) => {
  for (const p of POOLS) for (let k = 0; k <= upTo; k++) if (!Object.is(a.series[p][k], b.series[p][k])) return `${p}@${k}: ${a.series[p][k]} vs ${b.series[p][k]}`
  return null
}

describe('D655 – potwierdzenie wg planu nie zmienia krzywej energii (strażnicy)', () => {
  it('grupa równoległa: g 08–09 (30), m obok g (60) – start z grupą (`group` – jej pierwszy blok); krzywa przed = po', () => {
    const plan = [own('g', 'inne', '08:00', 60, { costs: costs(30) }), { ...own('m', 'inne', '08:00', 60, { costs: costs(60) }), alongside: 'g' }, LATER]
    const r = beforeAfter(scf(plan), '12:00')
    expect([...r.taken].sort()).toEqual(['g', 'm'])
    expect(r.done.ctx.events.filter((e) => e.k === 'block.start' && (e as unknown as { block: string }).block !== 'early').map((e) => (e as unknown as { group?: string }).group)).toEqual(['g', 'g'])
    // g in front (−30), m behind its group's first – its whole cost too (D696 p. 3; before 1.40.0 nothing, D476), the early block −3 (the starting
    // cost of „Inne”, D697 p. 3): 7 at 09:00.
    expect(r.head(r.after, '09:00')).toBe(7)
    expect(r.head(r.after, '09:30')).toBe(r.head(r.before, '09:30'))
    expect(firstDiff(r.after, r.before, r.done.state.now)).toBeNull()
  })

  it('„nie licz” przed potwierdzeniem: minione minuty pominiętego bloku neutralne jak po nim (blok drenujący 07:00–07:30, n 08–09)', () => {
    const plan = [own('d', 'inne', '07:00', 30, { costs: costs(30) }), own('n', 'inne', '08:00', 60, { costs: costs(30), noEnergy: true }), LATER]
    const r = beforeAfter(scf(plan), '12:00', ['n'])
    expect(r.taken).toEqual(['n'])
    expect(r.head(r.after, '09:30')).toBe(r.head(r.before, '09:30'))
    expect(firstDiff(r.after, r.before, r.done.state.now)).toBeNull()
  })

  it('przebieg potwierdzonego „nie licz” nie jest faktem z przodu: x 10:30–11:30 zachowuje całe miejsce i wciąż jest do potwierdzenia', () => {
    const plan = [own('f', 'inne', '10:00', 60, { noEnergy: true }), own('x', 'inne', '10:30', 60, { costs: costs(30) }), LATER]
    const r = beforeAfter(scf(plan), '12:00', ['f'])
    expect(r.taken).toEqual(['f'])
    expect(pastToConfirm(r.done.state).map((x) => x.id)).toEqual(['x'])
    expect(firstDiff(r.after, r.before, r.done.state.now)).toBeNull()
  })

  it('grupa z pierwszym blokiem zaparkowanym: M1 liczony z przodu, M2 „nie licz” za nim – jak w rysunku (jeden przebieg, wspólne `fronts`)', () => {
    const plan = [own('r', 'inne', '08:00', 60), { ...own('m1', 'inne', '08:00', 60, { costs: costs(30) }), alongside: 'r' }, { ...own('m2', 'inne', '08:00', 60, { noEnergy: true }), alongside: 'r' }, LATER]
    const base = scf(plan)
    const s = base.raw({ k: 'block.park', block: 'r', at: base.at('07:10'), rule: 'exchange' }, '07:10')
    expect(pastToConfirm(dayAt(s, '12:00').state).map((x) => [x.id, x.bg])).toEqual([
      ['m1', false],
      ['m2', true]
    ])
    const r = beforeAfter(s, '12:00')
    expect(firstDiff(r.after, r.before, r.done.state.now)).toBeNull()
  })

  it('bufor dekompresji: miejsce do jego ostatniej minuty (plan 30 min, `untilMin` 09:20 → koniec 09:20) – w rytuale; „Potwierdź” go nie proponuje (bufor bez miejsca w prognozie nie jest zakładany)', () => {
    const plan = [own('a', 'inne', '08:00', 60), { ...own('buf', 'regeneracja', '09:00', 30), origin: 'decompress' as const, sourceId: 'a', anchor: 'a', startMin: null, decompress: { cost: 2, untilMin: 9 * 60 + 20 } }, LATER]
    const s = sc(plan)
    const { ctx, state } = dayAt(s, '12:00')
    expect(pastToConfirm(state).map((x) => x.id)).not.toContain('buf')
    expect(confirmPastDrafts(ctx, state, ['buf']).skipped).toEqual(['buf'])
    const rows = ritualRows(state, ritualActivity(ctx, state))
    const happened = ritualAnswer(state, rows.find((x) => x.kind === 'skipped' && x.block === 'buf')!, 'happened', ctx.now, null, null, ctx.plan)!
    expect(happened.find((e) => e.k === 'block.end')!.at).toBe(s.at('09:20'))
    expect((happened[0] as unknown as { planned: { durationMin: number } }).planned.durationMin).toBe(20)
    const [plain] = happenedDrafts(state.blocks.find((b) => b.id === 'a')!, ctx.plan, s.at('08:00'), s.at('08:40'))
    expect((plain as unknown as { planned: { durationMin: number } }).planned.durationMin).toBe(60)
  })

  it('D665 – krótka przerwa między potwierdzonymi blokami: krzywa przed = po (rysunek liczy dzień tak, jakby były potwierdzone)', () => {
    // a 08:00–08:40 and b 09:00–10:00, a gap of 20 min: a gap between blocks under 30 min is no regeneration – before the click too.
    const plan = [own('a', 'inne', '08:00', 40, { costs: costs(20) }), own('b', 'inne', '09:00', 60, { costs: costs(30) }), LATER]
    const r = beforeAfter(scf(plan), '12:00')
    expect([...r.taken].sort()).toEqual(['a', 'b'])
    expect(r.head(r.before, '09:00')).toBe(r.head(r.before, '08:40'))
    expect(firstDiff(r.after, r.before, r.done.state.now)).toBeNull()
  })

  it('dowody kosztów („inne”) przed = po: fakty wg planu nie są dowodem (rytuał, D547, D655 – `costEvidence` jak `timeSamples`)', () => {
    const plan = [own('a', 'inne', '08:00', 60), LATER]
    const s = sc(plan).signal('glasses', '09:30')
    const { ctx, state } = dayAt(s, '12:00')
    const before = costEvidence(ctx, state, true)
    const done = withDrafts(s, '12:00', confirmPastDrafts(ctx, state, ['a']).drafts)
    expect(costEvidence(done.ctx, done.state, true)).toEqual(before)
  })
})

describe('D655 – kiedy start „wg planu” przestaje trzymać „nie licz”', () => {
  const plan = [own('a', 'inne', '08:00', 60, { costs: costs(30), noEnergy: true }), LATER]
  const infoOf = (s: Scenario, now: string) => {
    const { ctx, state } = dayAt(s, now)
    const facts = foldFacts(state.grid, ctx.events)
    return blockInfos(state.grid, ctx.plan, facts, ctx.snapshot.settings, {}).find((b) => b.id === 'a')!
  }
  const confirmed = () => {
    const s = sc(plan)
    const { ctx, state } = dayAt(s, '12:00')
    for (const e of simEvents(ctx, confirmPastDrafts(ctx, state, ['a']).drafts, ctx.now, { c: 'pca', n: 1000 })) s.events.push(e)
    return s
  }

  it('potwierdzony wg planu – dalej „nie licz”; „Zacznij jeszcze raz” i poprawiony start – start podany przez Ciebie, liczy się', () => {
    expect(infoOf(confirmed(), '12:30').noEnergy).toBe(true)
    const a = confirmed()
    const again = a.raw({ k: 'block.restart', block: 'a', at: a.at('12:10') }, '12:10')
    expect(infoOf(again, '12:30').noEnergy).toBeUndefined()
    const b = confirmed()
    const fixed = b.raw({ k: 'block.fix', block: 'a', at: b.at('12:10'), start: b.at('08:05'), end: null }, '12:10')
    expect(infoOf(fixed, '12:30').noEnergy).toBeUndefined()
  })

  it('posiłek po nieobecności (start „wg planu” z regułą, prawdziwe czasy) – start podany, liczy się', () => {
    const base = sc(plan)
    const s = base
      .raw({ k: 'block.start', block: 'a', at: base.at('08:00'), bg: false, planned: { categoryId: 'inne', variantId: null, durationMin: 60, fixed: false }, confirmUntil: null, how: 'plan', autoRule: 'absenceMeal' }, '09:30')
      .raw({ k: 'block.end', block: 'a', at: base.at('09:00'), done: true, rule: null }, '09:30')
    expect(infoOf(s, '12:30').noEnergy).toBeUndefined()
  })

  it('kafelek „Tygodnia”: potwierdzony wg planu blok „nie licz” ma znacznik na napisie kosztu (tylko do odczytu)', () => {
    const s = confirmed()
    const ctx = s.contextAt(s.at('12:30'))
    const day = horizonDay(ctx, 'today')
    expect(day.blocks.find((b) => b.id === 'a')!.cost).toMatchObject({ noEnergyKept: true, edit: false })
    expect(RULES_VERSION).toBeGreaterThanOrEqual(24)
  })
})

describe('D655 – runda 2: przebiegi wg planu, blok zdjęty z planu, fakt z przodu, dowody', () => {
  const plan = [own('a', 'inne', '08:00', 60, { costs: costs(30), noEnergy: true }), LATER]
  const confirmedDay = () => {
    const s = scf(plan)
    const { ctx, state } = dayAt(s, '12:00')
    for (const e of simEvents(ctx, confirmPastDrafts(ctx, state, ['a']).drafts, ctx.now, { c: 'pca', n: 1000 })) s.events.push(e)
    return s
  }

  it('„Zacznij jeszcze raz” o 12:10 po potwierdzeniu: przebieg 08–09 wg planu dalej poza energią (krzywa bez zmian), od 12:10 liczony', () => {
    const s = confirmedDay()
    const before = dayAt(s, '12:05')
    const kept = computeEnergy(before.ctx, before.state, { moduleOn: true })
    s.raw({ k: 'block.restart', block: 'a', at: s.at('12:10') }, '12:10').end('a', '12:40')
    const { ctx, state } = dayAt(s, '13:00')
    const e = computeEnergy(ctx, state, { moduleOn: true })
    const at = (h: string) => idxOf(state.grid, s.at(h))
    for (const h of ['08:30', '09:00', '10:00', '12:00']) expect(e.series.head[at(h)], h).toBe(kept.series.head[at(h)])
    // From 12:10 its whole 30 (D695): half over its 30 min (60 planned, the run by plan out of the energy), the rest at its end, 12:40.
    expect(e.series.head[at('12:10')]! - e.series.head[at('12:40')]!).toBe(30)
    expect(e.series.head[at('12:10')]! - e.series.head[at('12:39')]!).toBeCloseTo(14.5, 1)
    expect(state.facts.blocks.get('a')!.runs.map((r) => r.byPlan ?? null)).toEqual(['plan', null])
  })

  it('blok potwierdzony wg planu i zdjęty potem z planu – dalej „nie licz” (z `planned.noEnergy` startu)', () => {
    const s = confirmedDay()
    const { ctx } = dayAt(s, '12:30')
    const out = { ...ctx, plan: ctx.plan.filter((b) => b.id !== 'a') }
    const state = computeDay(out)
    const info = state.blocks.find((b) => b.id === 'a')!
    expect(info.inPlan).toBe(false)
    expect(info.noEnergy).toBe(true)
    // 100 less the early block's 3 (the starting cost of „Inne”, D697 p. 3; free time after it costs nothing, D696 p. 5).
    expect(computeEnergy(out, state, { moduleOn: true }).series.head[idxOf(state.grid, s.at('09:00'))]).toBe(97)
  })

  it('jedna reguła faktu z przodu: przebieg „odbył się” bloku „nie licz” nie jest przebiegiem z przodu „Dodaj jako zrealizowane” (D547 `foregroundRuns`)', () => {
    const s = confirmedDay()
    const { ctx, state } = dayAt(s, '12:30')
    expect(foregroundRuns(state.facts, DATE, state.blocks).some((r) => r.block === 'a')).toBe(false)
    expect(foregroundRuns(state.facts, DATE).some((r) => r.block === 'a')).toBe(true)
    // A block of the template in its place goes in as done (no fact in front took it).
    const x = { ...ctx, plan: [...ctx.plan, own('x', 'inne', '08:00', 60)] }
    const st = computeDay(x)
    expect(templateDoneDrafts(x, st, ['x'], ctx.now).taken).toEqual(['x'])
  })

  it('dowody kosztów: start automatyczny „wg planu” (posiłek po nieobecności, reguła, prawdziwe czasy) zostaje dowodem – inaczej niż `timeSamples`', () => {
    const base = scf([own('m', 'posilek', '08:00', 60), LATER]).signal('glasses', '09:30')
    const s = base
      .raw({ k: 'block.start', block: 'm', at: base.at('08:00'), bg: false, planned: { categoryId: 'posilek', variantId: null, durationMin: 60, fixed: false }, confirmUntil: null, how: 'plan', autoRule: 'absenceMeal' }, '09:00')
      .raw({ k: 'block.end', block: 'm', at: base.at('09:00'), done: true, rule: null }, '09:00')
    const { ctx, state } = dayAt(s, '12:00')
    const ev = costEvidence(ctx, state, true)
    expect(Object.keys(ev?.minutes ?? {}).some((k) => k.includes('posilek'))).toBe(true)
    expect(timeSamples(ctx, state).some((x) => x.category === 'posilek')).toBe(false)
  })
})

describe('D655 – runda 3: brzegi', () => {
  /** A day with a buffer of decompression after „a” (08:00–09:00): planned 30 min, its latest minute 09:20; „c” anchored after the buffer. */
  const bufferPlan = (aRan: boolean) => [
    own('a', 'inne', '08:00', 60),
    { ...own('buf', 'regeneracja', '09:00', 30), origin: 'decompress' as const, sourceId: 'a', anchor: 'a', startMin: null, decompress: { cost: 2, untilMin: 9 * 60 + 20 } },
    { ...own('c', 'inne', '09:30', 30), startMin: null, anchor: 'a' },
    LATER,
    ...(aRan ? [] : [])
  ]

  it('blok kliknięty, cały przebieg zabrany prośbą po fakcie: bez „nie licz” (pusty przebieg to nie „wg planu”)', () => {
    const base = sc([own('a', 'inne', '08:00', 60, { costs: costs(30), noEnergy: true }), LATER]).ran('a', '08:00', '09:00')
    const s = base
      .raw({ k: 'request.start', request: 'q', at: base.at('08:00'), mode: 'now', person: null, estimateMin: null, hardEndAt: null, splits: ['a'] }, '09:30')
      .raw({ k: 'request.end', request: 'q', at: base.at('09:00') }, '09:30')
    const { state } = dayAt(s, '12:00')
    expect(state.facts.blocks.get('a')!.runs).toEqual([])
    expect(state.blocks.find((b) => b.id === 'a')!.noEnergy).toBeUndefined()
  })

  it('rysunek: bufor przycięty do ostatniej minuty (09:00–09:20), blok zakotwiczony za nim od 09:20 (nie 09:30)', () => {
    const s = scf(bufferPlan(true)).ran('a', '08:00', '09:00')
    const { state } = dayAt(s, '09:10')
    const sup = supposedOf(state)
    const at = (h: string) => idxOf(state.grid, s.at(h))
    expect(sup.get('buf') && [sup.get('buf')!.from, sup.get('buf')!.to]).toEqual([at('09:00'), at('09:20')])
  })

  it('blok zakotwiczony za buforem, który biegł (ma miejsce): od końca bufora przyciętego do ostatniej minuty – 09:20, nie 09:30', () => {
    const s = scf(bufferPlan(true)).ran('a', '08:00', '09:00').ran('buf', '09:00', '09:20')
    const { state } = dayAt(s, '10:00')
    const at = (h: string) => idxOf(state.grid, s.at(h))
    const c = supposedOf(state).get('c')!
    expect([c.from, c.to]).toEqual([at('09:20'), at('09:50')])
  })

  it('„Dodaj jako zrealizowane” (D547): bufor do ostatniej minuty; bez miejsca – pominięty z powodem, nie w `taken`', () => {
    const s = scf(bufferPlan(false))
    const { ctx, state } = dayAt(s, '12:00')
    const d = templateDoneDrafts(ctx, state, ['a', 'buf'], ctx.now)
    expect(d.taken).toEqual(['a', 'buf'])
    expect(d.drafts.filter((e) => e.k === 'block.end' && e.block === 'buf').map((e) => e.at)).toEqual([s.at('09:20')])
    const tight = [own('a', 'inne', '08:00', 60), { ...own('buf', 'regeneracja', '09:00', 30), origin: 'decompress' as const, sourceId: 'a', anchor: 'a', startMin: null, decompress: { cost: 2, untilMin: 9 * 60 + 3 } }, LATER]
    const t = scf(tight)
    const day = dayAt(t, '12:00')
    const e = templateDoneDrafts(day.ctx, day.state, ['a', 'buf'], day.ctx.now)
    expect(e.taken).toEqual(['a'])
    expect(e.skipped).toEqual([{ id: 'buf', why: 'noRoom' }])
  })

  it('rytuał: bufor bez miejsca nie ma wiersza pominiętego (nie „odbył się”)', () => {
    const tight = [own('a', 'inne', '08:00', 60), { ...own('buf', 'regeneracja', '09:00', 30), origin: 'decompress' as const, sourceId: 'a', anchor: 'a', startMin: null, decompress: { cost: 2, untilMin: 9 * 60 + 3 } }, LATER]
    const { ctx, state } = dayAt(scf(tight), '12:00')
    const skipped = ritualRows(state, ritualActivity(ctx, state)).flatMap((r) => (r.kind === 'skipped' ? [r.block] : []))
    expect(skipped).toContain('a')
    expect(skipped).not.toContain('buf')
  })

  it('`viewAt`: przebieg otwarty w minucie widoku zachowuje znacznik „wg planu”', () => {
    const plan = [own('a', 'inne', '08:00', 60, { noEnergy: true }), LATER]
    const s = sc(plan)
    const { ctx, state } = dayAt(s, '12:00')
    const events = [...ctx.events, ...simEvents(ctx, confirmPastDrafts(ctx, state, ['a']).drafts, ctx.now, { c: 'pca', n: 1000 })]
    const facts = foldFacts(state.grid, events)
    const mid = viewAt(facts, idxOf(state.grid, s.at('08:30')))
    expect(mid.blocks.get('a')!.runs.map((r) => r.byPlan ?? null)).toEqual(['plan'])
  })
})

describe('D665 – linia zakładana liczy dzień tak, jakby minione bloki były potwierdzone', () => {
  /** The drawn energy (`assumePlan`) of the day at `now` without a fact before the blocks, before the click and after it, up to now. */
  const upToNow = (s: Scenario, now: string) => {
    const r = beforeAfter(s, now)
    return { ...r, diff: firstDiff(r.after, r.before, r.done.state.now) }
  }

  it('dzień bez faktów: czas wolny między nimi i po nich – przed = po do „teraz” (było: regeneracja tylko z faktów)', () => {
    // a 07:00–07:30, a gap of 1 h (free time after a block that ran – regeneration), b 08:30–09:30, now 12:00.
    const plan = [own('a', 'inne', '07:00', 30, { costs: costs(15) }), own('b', 'inne', '08:30', 60, { costs: costs(30) }), LATER]
    const s = sc(plan)
    const { ctx, state } = dayAt(s, '12:00')
    const r = upToNow(s, '12:00')
    expect([...r.taken].sort()).toEqual(['a', 'b'])
    expect(r.diff).toBeNull()
    // D696 p. 5: the gap after a costs nothing – in the drawing and in the day as it is (before it the drawing counted it as „gra, film”).
    const plain = countedBy(ctx, state)
    expect(r.head(r.before, '08:30')).toBe(r.head(r.before, '07:30')!)
    expect(plain.series.head[idxOf(state.grid, s.at('08:30'))]).toBe(plain.series.head[idxOf(state.grid, s.at('07:30'))])
  })

  it('rutyna w tle (D647), stały bez startu (D646), „nie licz” (D648), blok przez „teraz” i blok częściowo zabrany faktem – przed = po do „teraz”', () => {
    const plan = [
      own('r', 'rutyny', '07:00', 30, { costs: costs(5) }),
      own('a', 'inne', '08:00', 60, { costs: costs(30) }),
      own('f', 'analiza', '09:30', 30, { fixed: true }),
      own('n', 'inne', '10:00', 30, { noEnergy: true, costs: costs(30) }),
      own('x', 'inne', '10:30', 60, { costs: costs(30) }),
      own('now', 'inne', '11:45', 60, { costs: costs(30) }),
      LATER
    ]
    const s = sc(plan).ran('x', '11:00', '11:20')
    const r = upToNow(s, '12:00')
    expect([...r.taken].sort()).toEqual(['a', 'f', 'n', 'r'])
    expect(r.diff).toBeNull()
  })

  it('od „teraz” prawdziwa prognoza, jak kafelki: a 07:00–07:30 minione, c (koszt 60 za cały blok) po nim – c od 08:15 (a od teraz); po kliknięciu c od 08:00, razem z kafelkiem', () => {
    // a 07:00–07:30 not begun, c flexible 08:00–09:00 at a cost of 60 (the whole block, D695), now 07:45: the day's forecast lays a from now (07:45–08:15), c after it.
    const plan = [own('a', 'inne', '07:00', 30, { costs: costs(15) }), own('c', 'inne', '08:00', 60, { costs: costs(60) }), LATER]
    const s = sc(plan)
    const r = beforeAfter(s, '07:45')
    expect(r.taken).toEqual(['a'])
    const at = (hhmm: string) => idxOf(r.done.state.grid, s.at(hhmm))
    const runOf = (e: typeof r.before, id: string) => e.runs!.filter((x) => x.id === id && x.forecast).map((x) => [x.from, x.to])
    // Up to now the curve after the click.
    expect(firstDiff(r.after, r.before, r.done.state.now)).toBeNull()
    // From now on where the tiles stand: D708 – c at its hour 08:00–09:00 before the click too (before 1.42 the chain put it after a, 08:15–09:15).
    expect(runOf(r.before, 'c')).toEqual([[at('08:00'), at('09:00')]])
    expect(runOf(r.after, 'c')).toEqual([[at('08:00'), at('09:00')]])
    expect(r.head(r.after, '08:00')! - r.head(r.after, '09:00')!).toBe(60)
  })

  it('o „teraz”: po potwierdzanym a („inne”) start x („analiza”) o 07:45 – bez przełączenia (D696 p. 6), przed = po do „teraz” włącznie', () => {
    const plan = [own('a', 'inne', '07:00', 30, { costs: costs(15) }), own('x', 'analiza', '07:45', 60), LATER]
    const r = upToNow(sc(plan).start('x', '07:45'), '07:45')
    expect(r.taken).toEqual(['a'])
    expect(r.after.charges).toEqual([])
    expect(r.diff).toBeNull()
  })

  it('rysunek: potwierdzane dalej przerywane – ich przebiegi `supposed` z miejscem planu, ich minuty w `supposed`; po kliknięciu – fakty', () => {
    const plan = [own('a', 'inne', '08:00', 60, { costs: costs(30) }), own('n', 'inne', '09:00', 30, { noEnergy: true }), own('now', 'inne', '11:30', 60, { costs: costs(30) }), LATER]
    const s = sc(plan)
    const r = beforeAfter(s, '12:00')
    const at = (hhmm: string) => idxOf(r.done.state.grid, s.at(hhmm))
    expect(r.before.runs!.filter((x) => x.id === 'a')).toEqual([{ id: 'a', from: at('08:00'), to: at('09:00'), bg: false, forecast: false, supposed: true, plan: { from: at('08:00'), to: at('09:00') } }])
    // „now” through now stays assumed (D641) – its part before now joined after a's; „n” left out of the energy marks none.
    expect(r.before.supposed).toEqual([
      { from: at('08:00'), to: at('09:00') },
      { from: at('11:30'), to: at('12:00') }
    ])
    expect(r.after.runs!.filter((x) => x.id === 'a')).toEqual([{ id: 'a', from: at('08:00'), to: at('09:00'), bg: false, forecast: false }])
    expect(r.after.supposed).toEqual([{ from: at('11:30'), to: at('12:00') }])
  })

  it('koszt potwierdzanych liczony jawnie (nie tylko przed = po): rutyna w tle 07:00–07:30 (5) – 95 na jej końcu; grupa g 30 + m obok 60 – 10 o 09:00', () => {
    const r = beforeAfter(sc([own('r', 'rutyny', '07:00', 30, { costs: costs(5) }), LATER]), '12:00')
    expect(r.taken).toEqual(['r'])
    expect(r.head(r.before, '07:30')).toBe(95)
    expect(r.head(r.after, '07:30')).toBe(95)
    const g = beforeAfter(sc([own('g', 'inne', '08:00', 60, { costs: costs(30) }), { ...own('m', 'inne', '08:00', 60, { costs: costs(60) }), alongside: 'g' }, LATER]), '12:00')
    expect(g.head(g.before, '09:00')).toBe(10)
  })

  it('tylko rysunek: energia dnia (prowadzący, gra, oceny – bez `assumePlan`) bez zmian, w logu nic', () => {
    const plan = [own('a', 'inne', '07:00', 30, { costs: costs(15) }), own('b', 'inne', '08:30', 60, { costs: costs(30) }), LATER]
    const s = sc(plan)
    const { ctx, state } = dayAt(s, '12:00')
    const events = ctx.events.length
    const day = computeEnergy(ctx, state, { moduleOn: true })
    computeEnergy(ctx, state, { moduleOn: true, assumePlan: true })
    expect(ctx.events).toHaveLength(events)
    expect(computeEnergy(ctx, state, { moduleOn: true })).toEqual(day)
    // a not begun – in the day's energy where the forecast of time puts it (from now), never at its plan's place.
    expect(day.runs!.filter((x) => x.id === 'a').every((x) => x.forecast && x.from >= state.now)).toBe(true)
  })
})

/** The energy of the day as it is, without the drawing's assumptions. */
const countedBy = (ctx: ReturnType<typeof dayAt>['ctx'], state: ReturnType<typeof dayAt>['state']) => computeEnergy(ctx, state, { moduleOn: true })

describe('CZ-4: „Odbyło się” szablonu = „Potwierdź minione” w dniu 23 i 25 h (D1042)', () => {
  const runOf = (drafts: ReadonlyArray<{ k: string; at?: number }>) => {
    const s = drafts.find((d) => d.k === 'block.start')!.at!
    const e = drafts.find((d) => d.k === 'block.end')!.at!
    return { start: s, min: (e - s) / 60_000 }
  }
  for (const [date, label] of [['2026-10-24', '25 h'], ['2027-03-27', '23 h']] as const) {
    it(`${label}: blok 01:30+1 trwający 120 min – przebieg 120 min jak w silniku, ten sam co „Potwierdź minione”; blok „po bloku” za nim tam, gdzie oś`, () => {
      const plan = [block({ id: 'x', cat: 'inne', at: '01:30+1', min: 120 }), { ...block({ id: 'y', cat: 'inne', at: '01:30+1', min: 20 }), startMin: null, anchor: 'x' }]
      const s = new Scenario({ date, plan })
      const at = dayEnd(date) + 60 * 60_000
      const ctx = s.contextAt(at)
      const state = s.stateAt(at)
      const tpl = templateDoneDrafts(ctx, state, ['x', 'y'], at)
      expect(tpl.taken).toEqual(['x', 'y'])
      const x = runOf(tpl.drafts.filter((d) => d.block === 'x') as never)
      expect(x).toEqual({ start: placeLogical(date, lm('01:30+1')), min: 120 })
      const c = confirmPastDrafts(ctx, state, ['x'])
      if (c.taken.length) expect(x).toEqual(runOf(c.drafts as never))
      // The anchored block begins where the engine plans it: right after x's 120 minutes gone by.
      const y = runOf(tpl.drafts.filter((d) => d.block === 'y') as never)
      expect(y).toEqual({ start: x.start + 120 * 60_000, min: 20 })
    })
  }

  // Reviews r1, r2 (D547 – one rule for the window and the main process, D1042): A 10:00–11:00 of the template, the day's buffer of decompression after
  // it (15 min – laid by the day, no block of the template), B of the template anchored to A (60 min), the fixed C ran 12:00–13:00.
  const r2Blocks = () => {
    const a = own('a', 'inne', '10:00', 60, { origin: 'template', sourceId: 'a' })
    const b = { ...own('b', 'inne', '11:00', 60, { origin: 'template', sourceId: 'b' }), startMin: null, anchor: 'a' }
    const r = { ...own('r', 'regeneracja', '11:00', 15), origin: 'decompress' as const, sourceId: 'a', anchor: 'a', startMin: null, decompress: { cost: 2, untilMin: 11 * 60 + 15 } }
    const c = own('c', 'analiza', '12:00', 60, { fixed: true })
    return { a, b, r, c }
  }

  it('przegląd r1, r2: okno (judgeCands → applyJudged) i proces główny (templateDoneDrafts) biorą te same bloki jako odbyte, w tym samym miejscu – nigdy na fakcie', () => {
    const { a, b, r, c } = r2Blocks()
    // The main process: the day after the change (its buffer laid again), judged on the plan the folder holds.
    const after = scf([a, r, b, c, LATER]).ran('c', '12:00', '13:00')
    const { ctx, state } = dayAt(after, '23:00')
    const main = templateDoneDrafts(ctx, state, ['a', 'b'], ctx.now)
    // The window: the day before it (its plan without buffers – T2458) and the template's blocks.
    const before = scf([c, LATER]).ran('c', '12:00', '13:00')
    const d0 = dayAt(before, '23:00')
    const begun = new Set([...d0.state.facts.blocks].filter(([, f]) => f.startedAt != null).map(([id]) => id))
    const day: ApplyDay = { date: DATE, plan: d0.ctx.plan, snapshot: d0.ctx.snapshot, raw: null, begun, runs: foregroundRuns(d0.state.facts, DATE, d0.state.blocks) }
    const applied = applyJudged(day, 'fill', judgeCands([a, b], day, { hours: 'plan', past: 'done', today: DATE, nowMin: lm('23:00') }, false))
    expect([...applied.done].sort()).toEqual(['a', 'b'])
    expect([...main.taken].sort()).toEqual([...applied.done].sort())
    // B where both judged it – right after A (11:00–12:00), not after the buffer over C's run.
    const run = (id: string) => main.drafts.filter((e) => e.block === id).map((e) => e.at!)
    expect(run('b')).toEqual([after.at('11:00'), after.at('12:00')])
    for (const id of main.taken) {
      const [from, to] = run(id)
      expect(to! <= after.at('12:00') || from! >= after.at('13:00'), id).toBe(true)
    }
  })

  // Review r3 – the day of 25 h (24.10.2026): what meets what and what is gone by – on the grid and at instants, never by minutes of the clock.
  const AUTUMN = '2026-10-24'
  /** The window's judgement of the template's blocks `cands` on the day before them (`before` – without them). */
  const windowOf = (before: Scenario, at: number, cands: PlanBlock[]) => {
    const ctx = before.contextAt(at)
    const state = computeDay(ctx)
    const begun = new Set([...state.facts.blocks].filter(([, f]) => f.startedAt != null).map(([id]) => id))
    const day: ApplyDay = { date: AUTUMN, plan: ctx.plan, snapshot: ctx.snapshot, raw: null, begun, runs: foregroundRuns(state.facts, AUTUMN, state.blocks) }
    // As the window's `timingAt` takes now: today, its minute and the instant.
    const today = logicalDayOf(at)
    return applyJudged(day, 'fill', judgeCands(cands, day, { hours: 'plan', past: 'done', today, nowMin: Math.floor(ownLogicalMinuteOf(today, at)), at }, false))
  }

  it('przegląd r3 (1): blok 01:30+1 na 120 min (koniec w drugiej 02:30) nachodzi na bieg 02:35–02:55 pierwszego przejścia – „coś trwało” w oknie i w procesie głównym', () => {
    const x = own('x', 'inne', '01:30+1', 120, { origin: 'template', sourceId: 'x' })
    const y = own('y', 'analiza', '02:35+1', 20)
    const day = (plan: PlanBlock[]) => new Scenario({ date: AUTUMN, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).checkin('06:30', FULL).ran('y', '02:35+1', '02:55+1')
    const s = day([x, y])
    const at = dayEnd(AUTUMN) + 60 * 60_000
    const { ctx, state } = { ctx: s.contextAt(at), state: computeDay(s.contextAt(at)) }
    // The clock's minutes of x ([1530, 1590]) and y ([1595, 1615]) do not meet; on the grid x runs through y.
    expect(templateDoneDrafts(ctx, state, ['x'], at).skipped).toEqual([{ id: 'x', why: 'ran' }])
    const w = windowOf(day([y]), at, [x])
    expect(w.done).toEqual([])
    expect(w.left.ran).toBe(1)
  })

  it('przegląd r3 (2): o drugiej 02:10 blok 02:50+1 (pierwsze przejście) na 30 min kończy się w drugiej 02:20 – jeszcze nie minął (koniec nie w przyszłości)', () => {
    const b = own('b', 'inne', '02:50+1', 30, { origin: 'template', sourceId: 'b' })
    const r = resolveLogical(AUTUMN, lm('02:10'))
    const now = r.ok ? r.other! : 0
    const day = (plan: PlanBlock[]) => new Scenario({ date: AUTUMN, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).checkin('06:30', FULL)
    const ctx = day([b]).contextAt(now)
    const d = templateDoneDrafts(ctx, computeDay(ctx), ['b'], now)
    expect(d.skipped).toEqual([{ id: 'b', why: 'notPast' }])
    expect(d.drafts).toEqual([])
    // The window brings it in as a block to come, not as done.
    const w = windowOf(day([]), now, [b])
    expect(w.taken).toEqual(['b'])
    expect(w.done).toEqual([])
  })

  it('przegląd r3 (3): blok obok z odstępem 15 min, gdy pierwszy blok grupy startuje w drugim przejściu – 15 min po nim, nie w pierwszym przejściu', () => {
    const p = own('p', 'inne', '01:30+1', 100)
    const root = { ...own('r', 'inne', '01:30+1', 30), startMin: null, anchor: 'p' }
    const beside = { ...own('s', 'inne', '01:30+1', 30), startMin: null, alongside: 'r', besideOf: 'r', besideMin: 15 }
    const places = placesOf([p, root, beside], AUTUMN, true)
    const r = places.get('r')!
    // p 01:30 + 100 min gone by – the second 02:10; its group's block beside it 15 min later (the second 02:25), as `blockInfos` has it.
    const g = gridOf(AUTUMN)
    expect(atOf(g, r.start)).toBe(resolveLogical(AUTUMN, lm('02:10')).ok ? (resolveLogical(AUTUMN, lm('02:10')) as { other: number }).other : 0)
    expect(places.get('s')).toEqual({ start: r.start + 15, end: r.start + 45 })
  })

  it('druga 02:30 nocy 24/25.10.2026: blok 02:10–02:40 (pierwsze przejście) minął – „Odbyło się” go bierze; 02:50–03:20 też (koniec o drugiej 02:20); 03:00 – jeszcze nie', () => {
    const date = '2026-10-24'
    const r = resolveLogical(date, lm('02:30+1'))
    const now = r.ok ? r.other! : 0
    const plan = [block({ id: 'a', cat: 'analiza', at: '02:10+1', min: 30, origin: 'template' }), block({ id: 'b', cat: 'analiza', at: '02:50+1', min: 30, origin: 'template' }), block({ id: 'c', cat: 'analiza', at: '03:00+1', min: 30, origin: 'template' })]
    const state = new Scenario({ date, plan }).stateAt(now)
    const d = templateDoneDrafts({ date, plan }, state, ['a', 'b', 'c'], now)
    expect(d.taken).toEqual(['a', 'b'])
    expect(d.skipped).toEqual([{ id: 'c', why: 'notPast' }])
  })
})
