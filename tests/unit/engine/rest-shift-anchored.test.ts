/**
 * „Przesuń resztę dnia o…” – a block of the rest left behind (report of 17.12, 1.68.0): after „Przesuń o +60 min” of „Nauka 1” the rest of the day
 * was shifted and „Medytacja”, the block right after it, stayed. A synthetic day of the reported shape (no user data), through the entry points the
 * window uses: `judgeGroup` + `shiftedDay` („Przesuń o”), `restOf` + `shiftedRestDay` („Przesuń resztę dnia o…”), `autoActions` (the leader's starts).
 *
 * The cases that fail on 1.68.0 (no decision keeps the block there – D584: a running block starts the rest at now; D736: every block not begun, of
 * any kind, moves): the selected block runs (or ran) and began after the plan's place of a block not begun that its plan has after it – since T6089
 * (1.66.1) that block's tile, drawn before the running one's start and ended before now, counts as „before the rest”.
 * The cases a decision keeps (they pass – what the day does today): a block begun by itself (D736 – begun ones stay), a block the first move left
 * before the moved one (D584 – the rest starts at the selected block; D708 p. 3 – one beside it or „po bloku” stays at its hour).
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { blockJson, type Raw } from '@shared/data/dayEdits'
import { autoActions } from '@shared/engine/auto'
import { computeDay } from '@shared/engine/day'
import { judgeGroup, restDayOf, restOf, shiftedDay, type GroupDay } from '@shared/engine/groupEdit'
import { REST_AGAIN_TEXT, REST_BACK_REASON, restStartsAgain, restStartsDrafts } from '@shared/engine/restStarts'
import { shiftedRestDay } from '@shared/engine/shiftRest'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { block, lm, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday; „today” in every case
const flex = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
const ses = (id: string, at: string, min: number): PlanBlock => flex(id, at, min, { fixed: true, origin: 'session', categoryId: 'sesja' })
const fileOf = (plan: readonly PlanBlock[]): Raw => ({ schema: 1, date: DATE, blocks: plan.map((b) => blockJson(b)) })
const startsOf = (raw: Raw) => Object.fromEntries(dayFileFrom(raw, DATE).blocks.map((b) => [b.id, b.startMin]))
const startsAt = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([id, at]) => [id, lm(at)]))

/** The morning of the report's shape: „n1” (Nauka 1, 60 min), „med” (Medytacja, 20 min) right after it, then the rest; a session stays. */
const plan = (med: Partial<PlanBlock> = {}): PlanBlock[] => [
  flex('por', '06:35', 55),
  flex('roz', '08:30', 20),
  flex('n1', '08:55', 60, { categoryId: 'nauka' }),
  flex('med', '09:55', 20, { categoryId: 'regeneracja', ...med }),
  flex('n2', '10:15', 55, { categoryId: 'nauka' }),
  flex('reg', '11:10', 45, { categoryId: 'regeneracja' }),
  ses('ny', '12:45', 30),
  flex('dd', '13:20', 30),
  flex('kol', '18:45', 35)
]
type Prep = (s: Scenario) => unknown
const scenario = (p: PlanBlock[], prep: Prep = () => {}): Scenario => {
  const s = new Scenario({ date: DATE, plan: p, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
  s.ran('por', '06:35', '07:30').ran('roz', '08:30', '08:50')
  prep(s)
  return s
}
/** The day as „Dziś” has it with the module on (the axis draws a block not begun whose hour passed at its plan's place, D642). */
const dayOf = (s: Scenario, now: string, energy = true): GroupDay => {
  const ctx = s.contextAt(s.at(now), { snapshot: { ...s.snapshot, blocks: [] } })
  return { ctx, state: computeDay(ctx), energy: { enabled: energy } }
}
/** „Przesuń o” ±N of `ids` as the menu writes it: the plan after it. */
function shiftOf(p: PlanBlock[], prep: Prep, now: string, ids: string[], minutes: number): PlanBlock[] {
  const d = dayOf(scenario(p, prep), now)
  const j = judgeGroup(d, ids, { k: 'shift', minutes }, DATE)
  expect(j.take).toEqual(ids)
  return dayFileFrom(shiftedDay(d, fileOf(p), j.take, minutes, DATE, undefined, j.along).raw, DATE).blocks
}
const rest = (p: PlanBlock[], prep: Prep, now: string, from: string, minutes = 60, energy = true) => {
  const d = dayOf(scenario(p, prep), now, energy)
  return { take: restOf(d, [from], DATE).take, starts: startsOf(shiftedRestDay(d, fileOf(p), [from], minutes, DATE).raw) }
}
const STAY = { por: '06:35', roz: '08:30', ny: '12:45' }

describe('BŁĄD (T3705 → T6241): niezaczęty blok, którego prognoza już nie trzyma, a oś rysuje go na miejscu z planu – jedzie z resztą (zgłoszenie 17.12, zrzut)', () => {
  // The screenshot of 17.12: „Przesuń resztę dnia o +60” from „Nauka 1” (08:55, not begun) after the planned end of „Medytacja” (09:55–10:15,
  // not begun, drawn dashed) – „Nauka 1” went to 09:55, „Nauka 2” to 11:15, „Medytacja” stayed at 09:55.
  const cases: Array<[string, Partial<PlanBlock>]> = [
    ['stała czekająca na „Zacznij” („Zaczyna się sam: nie”)', { fixed: true, autoStart: false }],
    ['stała (start sam nie przyszedł – np. „Nie zaczynaj”)', { fixed: true }],
    ['w tle, plan minął', { background: true }]
  ]
  for (const [what, o] of cases) {
    it(`„Medytacja” ${what}: o 10:20 i 10:31 +60 z „Nauka 1” – jedzie na 10:55 jak reszta`, () => {
      for (const now of ['10:20', '10:31']) {
        const r = rest(plan(o), () => {}, now, 'n1')
        expect(r.take).toEqual(['n1', 'med', 'n2', 'reg', 'dd', 'kol'])
        expect(r.starts).toMatchObject(startsAt({ ...STAY, n1: '09:55', med: '10:55', n2: '11:15', reg: '12:10', dd: '14:20', kol: '19:45' }))
      }
    })

    it(`bez modułu energii: „Medytacja” ${what} (oś rysuje ją na miejscu z planu, przyciemnioną) – reszta od wcześniejszego „roz” ją bierze`, () => {
      // Without the module the axis draws the forecast: „Nauka 1” not begun stands at now (10:20), „Medytacja” – left by the forecast – at 09:55.
      const r = rest(plan(o), () => {}, '10:20', 'roz', 60, false)
      expect(r.take).toContain('med')
      expect(r.starts).toMatchObject(startsAt({ ...STAY, med: '10:55', reg: '12:10', dd: '14:20', kol: '19:45' }))
    })
  }

  it('kontrola: przed końcem jej planu (10:05) – jedzie tak samo, jak dotąd', () => {
    const r = rest(plan({ fixed: true, autoStart: false }), () => {}, '10:05', 'n1')
    expect(r.starts).toMatchObject(startsAt({ n1: '09:55', med: '10:55', n2: '11:15' }))
  })

  it('niezaczęty blok przed resztą (planowany przed „Nauka 1”) zostaje – reszta liczy się od zaznaczonego (D584)', () => {
    const p = [...plan(), flex('wcz', '08:00', 20, { fixed: true, autoStart: false })]
    const r = rest(p, () => {}, '10:20', 'n1')
    expect(r.take).not.toContain('wcz')
    expect(r.starts).toMatchObject(startsAt({ wcz: '08:00', n1: '09:55', med: '10:55' }))
  })
})

describe('BŁĄD (T6089, 1.66.1): z trwającego bloku zaczętego po godzinie następnego – niezaczęty blok po nim zostaje, reszta jedzie', () => {
  it('dwa kroki ze zgłoszenia: „Przesuń o +60” „n1” (08:52), „n1” zaczęty 09:57, o 10:20 „Przesuń resztę dnia o +60” z „n1” – „med” jedzie z resztą', () => {
    const moved = shiftOf(plan(), () => {}, '08:52', ['n1'], 60)
    // D708 p. 2: only „n1” moved – it stands at 09:55, where „med” starts.
    expect(startsOf(fileOf(moved))).toMatchObject(startsAt({ n1: '09:55', med: '09:55', n2: '10:15' }))
    const r = rest(moved, (s) => s.start('n1', '09:57'), '10:20', 'n1')
    // „med” was not begun and the plan has it no earlier than „n1”: a block of the rest (D584, D736) – exactly 60 min later, as every other.
    expect(r.take).toEqual(['med', 'n2', 'reg', 'dd', 'kol'])
    // („n2”: its plan's place is under the run of „n1” – not drawn there, it goes from now, 11:20 – T6089; not pinned here.)
    expect(r.starts).toMatchObject(startsAt({ ...STAY, n1: '09:55', med: '10:55', reg: '12:10', dd: '14:20', kol: '19:45' }))
  })

  it('jeden krok: „n1” (plan 08:55) zaczęty godzinę później, o 09:57; o 10:20 +60 z „n1” – „med” (09:55, niezaczęty) jedzie z resztą', () => {
    const r = rest(plan(), (s) => s.start('n1', '09:57'), '10:20', 'n1')
    expect(r.take).toEqual(['med', 'n2', 'reg', 'dd', 'kol'])
    expect(r.starts).toMatchObject(startsAt({ med: '10:55', reg: '12:10' }))
  })

  it('to samo, gdy „n1” już się skończył (09:57–10:20): reszta od bloku skończonego (D584) bierze niezaczęty „med”, który plan ma po nim', () => {
    const r = rest(plan(), (s) => s.ran('n1', '09:57', '10:20'), '10:25', 'n1')
    expect(r.take).toEqual(['med', 'n2', 'reg', 'dd', 'kol'])
  })

  it('kontrola (przechodzi): start „n1” w minucie startu „med” albo „teraz” jeszcze w kaflu „med” – „med” jedzie', () => {
    expect(rest(plan(), (s) => s.start('n1', '09:55'), '10:20', 'n1').take).toEqual(['med', 'n2', 'reg', 'dd', 'kol'])
    expect(rest(plan(), (s) => s.start('n1', '09:57'), '10:10', 'n1').take).toEqual(['med', 'n2', 'reg', 'dd', 'kol'])
  })
})

/** The leader's passes from 09:50 to `until`, minute by minute: what it began (`block rule`). */
function passes(s: Scenario, until: string): string[] {
  const log: string[] = []
  for (let m = lm('09:50'); m <= lm(until); m++) {
    const t = s.at(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
    const [ctx, state] = [s.contextAt(t), s.stateAt(t)]
    const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t })
    s.write(out, t)
    log.push(...out.filter((e) => e.k === 'block.start').map((e) => `${String(e.block)} ${String(e.autoRule)}`))
  }
  return log
}

describe('D1082: blok, który zaczął się sam i którego nie ruszałeś, wraca do „niezaczęty” i jedzie z resztą (zastępuje D736 dla takich bloków)', () => {
  it('„Zaczyna się sam” (D1041): „med” zaczęta sama o 09:55, o 10:00 +60 z „n1” – start cofnięty, „med” jedzie na 10:55', () => {
    const p = plan({ autoStart: true })
    const s = scenario(p)
    expect(passes(s, '10:00')).toEqual(['med autoStart'])
    const d = dayOf(s, '10:00')
    expect(restOf(restDayOf(d, ['n1'], DATE).day, ['n1'], DATE).take).toEqual(['n1', 'med', 'n2', 'reg', 'dd', 'kol'])
    expect(judgeGroup(d, ['n1'], { k: 'shiftRest', minutes: 60 }, DATE).take).toEqual(['n1', 'med', 'n2', 'reg', 'dd', 'kol'])
    const r = shiftedRestDay(d, fileOf(p), ['n1'], 60, DATE)
    expect(startsOf(r.raw)).toMatchObject(startsAt({ ...STAY, n1: '09:55', med: '10:55', n2: '11:15', reg: '12:10', dd: '14:20', kol: '19:45' }))
    expect(r.back.map((b) => b.block)).toEqual(['med'])
    expect(r.back[0]!.drafts).toEqual([expect.objectContaining({ k: 'undo', reason: REST_BACK_REASON })])
  })

  it('skończona sama (koniec według planu 10:15): o 10:31 start i koniec cofnięte, „med” jedzie na 10:55', () => {
    const p = plan({ autoStart: true })
    const s = scenario(p)
    passes(s, '10:31')
    const d = dayOf(s, '10:31')
    expect(d.state.facts.blocks.get('med')).toMatchObject({ endedAt: expect.any(Number) })
    const r = shiftedRestDay(d, fileOf(p), ['n1'], 60, DATE)
    expect(startsOf(r.raw)).toMatchObject(startsAt({ ...STAY, n1: '09:55', med: '10:55', n2: '11:15' }))
    expect(r.back.map((b) => b.block)).toEqual(['med'])
    expect(r.back[0]!.drafts).toHaveLength(2)
  })

  it('blok stały zaczęty sam o swojej godzinie (`fixedStart`) i skończony według planu – też wraca i jedzie', () => {
    const p = plan({ fixed: true })
    const s = scenario(p).using('09:40', '10:40')
    expect(passes(s, '10:31')).toEqual(['med fixedStart'])
    const d = dayOf(s, '10:31')
    expect(d.state.facts.blocks.get('med')).toMatchObject({ endedAt: expect.any(Number) })
    const r = shiftedRestDay(d, fileOf(p), ['n1'], 60, DATE)
    expect(r.back.map((b) => b.block)).toEqual(['med'])
    expect(r.back[0]!.drafts).toHaveLength(2)
    expect(startsOf(r.raw)).toMatchObject(startsAt({ ...STAY, n1: '09:55', med: '10:55', n2: '11:15' }))
  })

  it('zaczęta przez Ciebie – zostaje (D736); zaczęta sama, ale zapauzowana albo przedłużona – też zostaje', () => {
    const byYou = rest(plan({ autoStart: true }), (s) => s.start('med', '09:55'), '10:00', 'n1')
    expect(byYou.take).toEqual(['n1', 'n2', 'reg', 'dd', 'kol'])
    expect(byYou.starts).toMatchObject(startsAt({ n1: '09:55', med: '09:55', n2: '11:15' }))
    for (const touch of [(s: Scenario) => s.pause('med', '09:58'), (s: Scenario) => s.extend('med', 10, '09:58')]) {
      const p = plan({ autoStart: true })
      const s = scenario(p)
      passes(s, '09:57')
      touch(s)
      const r = shiftedRestDay(dayOf(s, '10:00'), fileOf(p), ['n1'], 60, DATE)
      expect(r.back).toEqual([])
      expect(startsOf(r.raw)).toMatchObject(startsAt({ med: '09:55' }))
    }
  })

  it('wcześniej (−30): blok zaczęty sam o swojej godzinie zostaje – wcześniej byłby w przeszłości (T6242)', () => {
    const p = plan({ autoStart: true })
    const s = scenario(p)
    passes(s, '10:00')
    const r = shiftedRestDay(dayOf(s, '10:00'), fileOf(p), ['n2'], -10, DATE)
    expect(r.back).toEqual([])
    expect(startsOf(r.raw)).toMatchObject(startsAt({ med: '09:55', n2: '10:05' }))
  })

  it('zaczęty sam przed resztą (plan przed zaznaczonym) – zostaje, nic się nie cofa', () => {
    const p = plan({ autoStart: true })
    const s = scenario(p)
    passes(s, '10:00')
    const r = shiftedRestDay(dayOf(s, '10:00'), fileOf(p), ['n2'], 60, DATE)
    expect(r.back).toEqual([])
    expect(startsOf(r.raw)).toMatchObject(startsAt({ med: '09:55', n2: '11:15' }))
  })

  it('proces główny: `restStartsDrafts` cofa start, „Cofnij” (`restStartsAgain`) daje go z powrotem; zaczęty od tego czasu – zostaje', () => {
    const p = plan({ autoStart: true })
    const s = scenario(p)
    passes(s, '10:00')
    const t = s.at('10:00')
    const begun = s.stateAt(t).facts.blocks.get('med')?.startedAt
    expect(begun).toEqual(expect.any(Number))
    const back = restStartsDrafts(s.contextAt(t), s.stateAt(t), ['med', 'n2'], t)
    expect(back).toMatchObject({ taken: ['med'], skipped: ['n2'] })
    const before = s.events.length
    s.write(back.drafts, t)
    const ids = s.events.slice(before).map((e) => e.id)
    const t2 = s.at('10:01')
    expect(s.stateAt(t2).facts.blocks.get('med')?.startedAt ?? null).toBeNull()
    // Its start by itself at 09:55 does not come back at the old hour (the id holds the planned start).
    expect(passes(s, '10:05')).toEqual([])
    const t3 = s.at('10:06')
    const again = restStartsAgain(s.stateAt(t3), s.contextAt(t3).events, ids, t3)
    expect(again).toMatchObject({ restored: ['med'], kept: [] })
    if (typeof again === 'string') throw new Error(again)
    s.write(again.drafts, t3)
    expect(s.stateAt(s.at('10:07')).facts.blocks.get('med')?.startedAt).toBe(begun)
    // Begun since by you: the „Cofnij” leaves it so.
    const s2 = scenario(p)
    passes(s2, '10:00')
    const b2 = restStartsDrafts(s2.contextAt(t), s2.stateAt(t), ['med'], t)
    const n = s2.events.length
    s2.write(b2.drafts, t)
    const ids2 = s2.events.slice(n).map((e) => e.id)
    s2.start('med', '10:03')
    const u2 = restStartsAgain(s2.stateAt(t3), s2.contextAt(t3).events, ids2, t3)
    expect(u2).toMatchObject({ drafts: [], restored: [], kept: ['med'] })
    expect(restStartsAgain(s2.stateAt(t3), s2.contextAt(t3).events, ['nope'], t3)).toBe(REST_AGAIN_TEXT.gone)
  })

  it('T6245: odwołana po przesunięciu – „Cofnij” nie daje jej startu z powrotem (nie byłaby „zrobiona” pod odwołaniem)', () => {
    const p = plan({ autoStart: true })
    const s = scenario(p)
    passes(s, '10:00')
    const t = s.at('10:00')
    const back = restStartsDrafts(s.contextAt(t), s.stateAt(t), ['med'], t)
    const n = s.events.length
    s.write(back.drafts, t)
    const ids = s.events.slice(n).map((e) => e.id)
    s.raw({ k: 'block.cancel', block: 'med', rule: 'user' }, '10:03')
    const t3 = s.at('10:06')
    expect(restStartsAgain(s.stateAt(t3), s.contextAt(t3).events, ids, t3)).toMatchObject({ drafts: [], restored: [], kept: ['med'] })
  })

  it('T6245: stały zaczęty sam zapauzował „n1” (po jego planowanym końcu, T3346); „n1” skończony po przesunięciu – „Cofnij” zostawia parę, jak stoi', () => {
    const p = plan({ fixed: true })
    const s = scenario(p, (x) => x.start('n1', '08:50')).using('08:40', '10:40')
    expect(passes(s, '09:57')).toEqual(['med fixedStart'])
    const t = s.at('09:57')
    expect(s.stateAt(t).facts.autos.filter((a) => a.rule === 'fixedStart').map((a) => `${a.k} ${String(a.block)}`)).toEqual(['block.pause n1', 'block.start med'])
    const back = restStartsDrafts(s.contextAt(t), s.stateAt(t), ['med'], t)
    // The pair goes back together: the start of „med” and the pause of „n1”.
    expect(back).toMatchObject({ taken: ['med'] })
    expect(back.drafts.length).toBeGreaterThanOrEqual(2)
    const n = s.events.length
    s.write(back.drafts, t)
    const ids = s.events.slice(n).map((e) => e.id)
    const t3 = s.at('10:06')
    // Untouched since: both come back.
    expect(restStartsAgain(s.stateAt(t3), s.contextAt(t3).events, ids, t3)).toMatchObject({ restored: ['med'], kept: [] })
    // „n1” ended since: its pause at 09:55 would come back under the end (09:55–10:04 lost) – the pair stays.
    s.end('n1', '10:04')
    expect(restStartsAgain(s.stateAt(t3), s.contextAt(t3).events, ids, t3)).toMatchObject({ drafts: [], restored: [], kept: ['med'] })
  })

  it('T6245: stały zaczęty sam posłał „n1” w tło (D701); „n1” skończony po przesunięciu – „Cofnij” daje start (tło przed końcem niczego nie gubi)', () => {
    const p = plan({ fixed: true })
    const s = scenario(p, (x) => x.start('n1', '09:00')).using('09:40', '10:40')
    expect(passes(s, '09:57')).toEqual(['med fixedStart'])
    const t = s.at('09:57')
    const back = restStartsDrafts(s.contextAt(t), s.stateAt(t), ['med'], t)
    expect(back.drafts.length).toBeGreaterThanOrEqual(2)
    const n = s.events.length
    s.write(back.drafts, t)
    const ids = s.events.slice(n).map((e) => e.id)
    s.end('n1', '10:04')
    const t3 = s.at('10:06')
    expect(restStartsAgain(s.stateAt(t3), s.contextAt(t3).events, ids, t3)).toMatchObject({ restored: ['med'], kept: [] })
  })

  it('T6244: blok zaczęty sam, którego reszta nie przesuwa (03:59 – brak miejsca), zachowuje start', () => {
    const p = [flex('n', '03:00', 10, { categoryId: 'regeneracja' }), flex('med', '03:59', 1, { categoryId: 'regeneracja', autoStart: true })]
    const s = new Scenario({ date: DATE, plan: p, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
    for (let m = lm('03:55'); m <= lm('03:59'); m++) {
      const t = s.at(`03:${String(m % 60).padStart(2, '0')}`)
      const [ctx, state] = [s.contextAt(t), s.stateAt(t)]
      s.write(autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t }), t)
    }
    const d = dayOf(s, '03:59')
    expect(d.state.facts.blocks.get('med')?.startedAt).toEqual(expect.any(Number))
    // The rest takes it back for the count – but laid at 03:59 it stays where it began: its start stays (no id at a new hour to begin it again).
    expect(restDayOf(d, ['n'], DATE).back.map((b) => b.block)).toEqual(['med'])
    const r = shiftedRestDay(d, fileOf(p), ['n'], 60, DATE)
    expect(r.moved).toEqual(['n'])
    expect(r.back).toEqual([])
  })
})

describe('Tak działa dziś z decyzji (przechodzi) – „Medytacja” zostaje, bo…', () => {
  it('D584: po „Przesuń o +60” „n1” krótszego niż 60 min „med” stoi przed „n1” – reszta od „n1” jej nie bierze (równy start – bierze)', () => {
    const short = plan().map((b) => (b.id === 'n1' ? { ...b, startMin: lm('09:05'), durationMin: 50 } : b))
    const moved = shiftOf(short, () => {}, '08:52', ['n1'], 60)
    expect(rest(moved, () => {}, '08:53', 'n1').take).toEqual(['n1', 'n2', 'reg', 'dd', 'kol'])
    // n1 08:55 (60 min) + 60 = 09:55, the start of „med”: both of the rest.
    const tie = shiftOf(plan(), () => {}, '08:52', ['n1'], 60)
    expect(rest(tie, () => {}, '08:53', 'n1').take).toEqual(['med', 'n1', 'n2', 'reg', 'dd', 'kol'])
  })

  it('D708 p. 3: „med” obok „n1” albo „po bloku” „n1” – „Przesuń o +60” „n1” zostawia ją z godziną; obok stoi potem przed „n1” i zostaje', () => {
    const beside = shiftOf(plan({ startMin: null, alongside: 'n1' }), () => {}, '08:52', ['n1'], 60)
    expect(beside.find((b) => b.id === 'med')).toMatchObject({ startMin: lm('08:55'), alongside: null })
    expect(rest(beside, () => {}, '08:53', 'n1').take).toEqual(['n1', 'n2', 'reg', 'dd', 'kol'])
    const after = shiftOf(plan({ startMin: null, anchor: 'n1' }), () => {}, '08:52', ['n1'], 60)
    expect(after.find((b) => b.id === 'med')).toMatchObject({ startMin: lm('09:55'), anchor: null })
    expect(rest(after, () => {}, '08:53', 'n1').take).toEqual(['med', 'n1', 'n2', 'reg', 'dd', 'kol'])
  })
})
