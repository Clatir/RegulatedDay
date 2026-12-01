/**
 * R1 (D699, D705; na D667, D686, D687, D692): samoczynny koniec regeneracji przy komputerze – nowy mechanizm. Koniec o zerze odliczania
 * zapisuje komputer, przy którym jesteś: wejście myszy/klawiatury na nim w 5 min przed zerem (D705), zapis na żywo – jego przebieg w oknie
 * `REGEN_WRITE_MS` po zerze, bez bramki prowadzącego; drugi komputer tylko pokazuje (bez wejścia – „Dalej?”, dopóki koniec do niego nie
 * dojdzie). Komputer uśpiony albo bez nikogo w chwili zera – nic się nie kończy wstecz, po powrocie „Dalej?” (D686, D692, D699). Po
 * samoczynnym końcu blok przy komputerze nigdy nie zaczyna się sam, blok poza komputerem – gdy odejdziesz (D705, D475).
 * Przypadki sprzeczności rund 1–8 (T3245, T3249): krótkie okno prowadzącego psuło dwa komputery, długie – uśpienie i 15 min ciszy paska.
 */
import { describe, expect, it, vi } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { autoActions, questionsOf, regenDeadline, regenEndOf, REGEN_PLAN_RULE, REGEN_PRESENT_MIN, REGEN_WRITE_MS, type AutoEvent } from '@shared/engine/auto'
import { computeDay } from '@shared/engine/day'
import * as timerModule from '@shared/engine/timer'
import { timerNow } from '@shared/engine/timer'
import { derivedId } from '@shared/model/ids'
import type { PlanBlock } from '@shared/model/plan'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday
const SEC = 1_000

const gra = (id: string, at: string, min = 30) => block({ id, cat: 'regeneracja', variant: 'gra', at, min })
const inne = (id: string, at: string, min = 30) => block({ id, cat: 'inne', at, min })
const spacer = (id: string, at: string, min = 30) => block({ id, cat: 'regeneracja', variant: 'spacer', at, min })

/** Two computers on from 07:00 („pcb” writes „obserwacja trwa” every 5 min), the regeneration begun at 14:00 by a click; input on both unless a gap says otherwise. */
function two(plan: PlanBlock[] = [gra('r', '14:00'), inne('w', '15:00')], settings: Record<string, unknown> = {}): Scenario {
  return new Scenario({ date: DATE, plan, settings }).observe('07:00', null).using('07:00', '16:00', 'pcb').start('r', '14:00')
}

/** A gap in input on a computer from an instant in ms (seconds too), still open. */
function gapFrom(s: Scenario, from: number, computer = 'pca'): void {
  s.write([{ dom: 'meta', k: 'gap.open', gap: `${computer}-input-${from}`, kind: 'input', from, lastOutside: from }], from, computer)
}

const activityFor = (s: Scenario, t: number, computer: string) => {
  const ctx = s.contextAt(t)
  return activityOf(ctx.events, computeDay(ctx).grid.start, t, computer)
}

/**
 * A computer's presence at a regeneration's zero (R1, T3290 after review r3 – `DataFolder.regenPresent`), told explicitly by each case: its
 * last input up to the zero (ms; null – none), asleep at the zero when awake only from `awakeFrom`. `atDesk` – input all the time.
 */
const lastBefore = (last: number | null, o: { awakeFrom?: number } = {}) => (zero: number) => last != null && last <= zero && last >= zero - REGEN_PRESENT_MIN * 60_000 && (o.awakeFrom ?? Number.NEGATIVE_INFINITY) <= zero
const atDesk = () => true
const desks = new WeakMap<Scenario, Map<string, (zero: number) => boolean>>()
/** Says how `computer` is present at the zeros of `s` (every helper asks; none said – an error). */
function desk(s: Scenario, computer: string, present: (zero: number) => boolean): Scenario {
  const m = desks.get(s) ?? new Map<string, (zero: number) => boolean>()
  m.set(computer, present)
  desks.set(s, m)
  return s
}
function presentOf(s: Scenario, computer: string): (zero: number) => boolean {
  const p = desks.get(s)?.get(computer)
  if (!p) throw new Error(`presence of ${computer} not given`)
  return p
}

/** What computer `computer` writes as the one at which you are (R1), at `t`. */
function writerAt(s: Scenario, t: number, computer = 'pca', o: { hold?: ReadonlySet<string>; write?: boolean } = {}): AutoEvent[] {
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  const e = regenEndOf({ ctx, state, activity: activityFor(s, t, computer), now: t, present: presentOf(s, computer), ...(o.hold ? { hold: o.hold } : {}) })
  const out = e ? [e] : []
  if (o.write !== false) s.write(out, t, computer)
  return out
}

/** The leader's pass on computer `self` (its own input judged as the writer's). */
function leaderAt(s: Scenario, t: number, o: { self?: string; gate?: number } = {}): AutoEvent[] {
  const self = o.self ?? 'pca'
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  const out = autoActions({ ctx, state, activity: activityFor(s, t, self), now: t, gate: o.gate ?? t, present: presentOf(s, self) })
  s.write(out, t, self)
  return out.filter((e) => e.autoRule !== 'boundary')
}

const regenEnds = (list: AutoEvent[]) => list.filter((e) => e.autoRule === REGEN_PLAN_RULE)

/** pca writes the end at the zero without pcb's events from `hidden` on (they have not reached it yet). */
function writerWithout(s: Scenario, t: number, hidden: number): AutoEvent[] {
  const ctx = s.contextAt(t)
  const seen = { ...ctx, events: ctx.events.filter((e) => e.c !== 'pcb' || e.t < hidden) }
  const e = regenEndOf({ ctx: seen, state: computeDay(seen), activity: activityFor(s, t, 'pca'), now: t, present: presentOf(s, 'pca') })
  const out = e ? [e] : []
  s.write(out, t, 'pca')
  return out
}


/** „Dalej?” on the bar of computer `computer` at `t`. */
function asks(s: Scenario, t: number, computer = 'pca'): boolean {
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  return questionsOf({ ctx, state, activity: activityFor(s, t, computer), now: t, present: presentOf(s, computer) }).some((q) => q.kind === 'next' || q.kind === 'next2')
}

const fgAt = (s: Scenario, t: number) => timerNow(s.stateAt(t)).fg?.info.id ?? null
const endId = (s: Scenario, time = '14:30', b = 'r') => derivedId(DATE, 'auto', REGEN_PLAN_RULE, 'block.end', b, s.at(time))

describe('koniec zapisuje komputer, przy którym jesteś (D699, D705)', () => {
  it('stałe: „przy komputerze” = wejście w 5 min przed zerem; zapis na żywo do 60 s po zerze', () => {
    expect(REGEN_PRESENT_MIN).toBe(5)
    expect(REGEN_WRITE_MS).toBe(60 * SEC)
  })

  it('wejście tylko na pcb: pcb zapisuje koniec o zerze; prowadzący pca bez wejścia nic nie pisze, jego pasek pyta „Dalej?” (bez 15 min ciszy), pasek pcb – nie', () => {
    const s = two()
    gapFrom(s, s.at('13:00'))
    desk(desk(s, 'pca', lastBefore(s.at('13:00'))), 'pcb', atDesk)
    const z = s.at('14:30')
    expect(regenEnds(leaderAt(s, z))).toEqual([])
    expect(writerAt(s, z, 'pca')).toEqual([])
    // pcb's end has not reached pca yet: pca's bar asks „Dalej?” at once, pcb's (it writes the end) does not.
    expect(asks(s, z + 5 * SEC, 'pca')).toBe(true)
    expect(asks(s, z + 5 * SEC, 'pcb')).toBe(false)
    const out = writerAt(s, z + 5 * SEC, 'pcb')
    expect(out).toEqual([{ id: endId(s), autoRule: REGEN_PLAN_RULE, k: 'block.end', block: 'r', at: z, done: true, rule: REGEN_PLAN_RULE, fin: true }])
    // Once it came: the block ended on both, „Dalej?” gone, the leader writes nothing more.
    expect(fgAt(s, z + 10 * SEC)).toBeNull()
    expect(asks(s, z + 10 * SEC, 'pca')).toBe(false)
    expect(leaderAt(s, z + 20 * SEC)).toEqual([])
  })

  it('prowadzący z wejściem pisze koniec o zerze bez czekania na bramkę (inny komputer uśpiony trzyma ją za zerem)', () => {
    const s = two()
    gapFrom(s, s.at('13:00'), 'pcb')
    desk(desk(s, 'pca', atDesk), 'pcb', lastBefore(s.at('13:00')))
    const z = s.at('14:30')
    expect(regenEnds(leaderAt(s, z + SEC, { gate: s.at('14:20') }))).toMatchObject([{ id: endId(s), block: 'r', at: z, done: true, fin: true }])
  })

  it('wejście na obu: oba piszą ten sam koniec (jedno id) – liczy się raz', () => {
    const s = desk(desk(two(), 'pca', atDesk), 'pcb', atDesk)
    const z = s.at('14:30')
    // Neither has the other's end yet (both judge the log before it).
    const a = writerAt(s, z + SEC, 'pca', { write: false })
    const b = writerAt(s, z + SEC, 'pcb', { write: false })
    expect(a.map((e) => e.id)).toEqual([endId(s)])
    expect(b).toEqual(a)
    s.write(a, z + SEC, 'pca').write(b, z + 2 * SEC, 'pcb')
    expect(s.stateAt(z + 3 * SEC).facts.blocks.get('r')).toMatchObject({ done: true, endRule: REGEN_PLAN_RULE, endId: endId(s) })
    expect(writerAt(s, z + 4 * SEC, 'pca')).toEqual([])
  })

  it('granica 5 min: ostatnie wejście 14:25:00 – koniec; 14:24:59 – nikogo nie było, „Dalej?” (D705)', () => {
    const on = new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null).start('r', '14:00')
    gapFrom(on, on.at('14:25'))
    desk(on, 'pca', lastBefore(on.at('14:25')))
    expect(writerAt(on, on.at('14:30') + SEC)).toMatchObject([{ id: endId(on), at: on.at('14:30') }])
    const off = new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null).start('r', '14:00')
    gapFrom(off, off.at('14:25') - SEC)
    desk(off, 'pca', lastBefore(off.at('14:25') - SEC))
    expect(writerAt(off, off.at('14:30') + SEC)).toEqual([])
    expect(asks(off, off.at('14:30') + 2 * SEC)).toBe(true)
  })

  it('film bez wejścia od 14:24: nic się samo nie kończy – ani u prowadzącego; „Dalej?”, potem próg bezczynności jak dotąd (D705)', () => {
    const s = new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null).start('r', '14:00')
    s.gap('14:24', null)
    desk(s, 'pca', lastBefore(s.at('14:24')))
    for (const t of [s.at('14:30'), s.at('14:30') + 30 * SEC, s.at('14:32')]) expect(leaderAt(s, t)).toEqual([])
    expect(fgAt(s, s.at('14:33'))).toBe('r')
    expect(asks(s, s.at('14:33'))).toBe(true)
    // „Dalej?” nobody saw and 10 min without input (14:34): the end by the idle threshold at the planned end – as for any block at the computer.
    expect(leaderAt(s, s.at('14:34'))).toMatchObject([{ autoRule: 'idle', block: 'r', at: s.at('14:30'), done: null }])
  })

  it('okno zapisu: przebieg 60 s po zerze – koniec o zerze; 61 s (aplikacja stała) – nic, „Dalej?” (bez końca wstecz)', () => {
    const late = desk(new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null).start('r', '14:00'), 'pca', atDesk)
    expect(writerAt(late, late.at('14:30') + 60 * SEC)).toMatchObject([{ at: late.at('14:30') }])
    const later = desk(new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null).start('r', '14:00'), 'pca', atDesk)
    const t = later.at('14:30') + 61 * SEC
    expect(writerAt(later, t)).toEqual([])
    expect(regenEnds(leaderAt(later, t))).toEqual([])
    expect(fgAt(later, t + SEC)).toBe('r')
    expect(asks(later, t + SEC)).toBe(true)
  })

  it('pasek komputera, który pisze: bez „Dalej?” w oknie zapisu; po oknie bez końca – „Dalej?”', () => {
    const s = desk(new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null).start('r', '14:00'), 'pca', atDesk)
    expect(asks(s, s.at('14:30') + 30 * SEC)).toBe(false)
    expect(asks(s, s.at('14:30') + 61 * SEC)).toBe(true)
  })
})

describe('uśpienie i powrót – nic nie kończy się wstecz (D699, D686, D692)', () => {
  /** pca alone: at the computer from 07:00, asleep from `sleep`, awake again at `wake` (the next observation). */
  function slept(sleep: number, wake: number): Scenario {
    const s = new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null).start('r', '14:00')
    s.write([{ dom: 'meta', k: 'observe.to', at: sleep, why: 'suspend' }], sleep, 'pca')
    s.write([{ dom: 'meta', k: 'observe.from', at: wake, why: 'wake' }], wake, 'pca')
    // Input just before the sleep; awake again only from `wake` (asleep at a zero before it – nothing, D699).
    return desk(s, 'pca', lastBefore(sleep - 5 * SEC, { awakeFrom: wake }))
  }

  it('uśpiony 14:28–14:36: po wybudzeniu bez końca o 14:30 – „Dalej?” (dawniej koniec wstecz w oknie 15 min)', () => {
    const base = new Scenario({ date: DATE, plan: [] })
    const s = slept(base.at('14:28'), base.at('14:36'))
    const t = s.at('14:36') + 2 * SEC
    expect(writerAt(s, t)).toEqual([])
    expect(leaderAt(s, t)).toEqual([])
    expect(fgAt(s, t + SEC)).toBe('r')
    expect(asks(s, t + SEC)).toBe(true)
  })

  it('uśpiony dłużej niż próg bezczynności (14:25–14:38): bez końca `regenPlan` – koniec progiem bezczynności jak dla każdego bloku przy komputerze', () => {
    const base = new Scenario({ date: DATE, plan: [] })
    const s = slept(base.at('14:25'), base.at('14:38'))
    const t = s.at('14:38') + 2 * SEC
    expect(writerAt(s, t)).toEqual([])
    expect(leaderAt(s, t)).toMatchObject([{ autoRule: 'idle', block: 'r', at: s.at('14:30'), done: null }])
  })

  it('uśpiony w chwili zera (14:29:50–14:30:20), wejście tuż przed, przebieg w oknie zapisu: nic – „Dalej?” (D699 dosłownie, review r3)', () => {
    const base = new Scenario({ date: DATE, plan: [] })
    const s = slept(base.at('14:29') + 50 * SEC, base.at('14:30') + 20 * SEC)
    const t = s.at('14:30') + 21 * SEC
    expect(writerAt(s, t)).toEqual([])
    expect(regenEnds(leaderAt(s, t))).toEqual([])
    expect(asks(s, t + SEC)).toBe(true)
  })

  it('pcb uśpiony przez zero, pca z wejściem: koniec pisze pca; pcb po wybudzeniu go tylko pokazuje', () => {
    const s = new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null).observe('07:00', null, 'pcb').start('r', '14:00')
    s.write([{ dom: 'meta', k: 'observe.to', at: s.at('14:20'), why: 'suspend' }], s.at('14:20'), 'pcb')
    desk(desk(s, 'pca', atDesk), 'pcb', lastBefore(s.at('14:19'), { awakeFrom: s.at('14:40') }))
    const z = s.at('14:30')
    expect(writerAt(s, z + SEC, 'pca')).toMatchObject([{ id: endId(s), at: z }])
    s.write([{ dom: 'meta', k: 'observe.from', at: s.at('14:40'), why: 'wake' }], s.at('14:40'), 'pcb')
    expect(writerAt(s, s.at('14:40') + SEC, 'pcb')).toEqual([])
    expect(fgAt(s, s.at('14:41'))).toBeNull()
    expect(asks(s, s.at('14:41'), 'pcb')).toBe(false)
  })
})

describe('prowadzący bez wejścia nie wyprzedza komputera, który pisze', () => {
  it('próg bezczynności 5 min, wejście tylko na pcb do 14:25: prowadzący pca czeka z końcem `idle` do okna zapisu – potem (pcb nic nie zapisał) koniec jak dotąd', () => {
    const s = two(undefined, { idleThresholdMin: 5 })
    gapFrom(s, s.at('13:00'))
    gapFrom(s, s.at('14:25'), 'pcb')
    desk(desk(s, 'pca', lastBefore(s.at('13:00'))), 'pcb', lastBefore(s.at('14:25')))
    const z = s.at('14:30')
    expect(leaderAt(s, z + 30 * SEC)).toEqual([])
    expect(fgAt(s, z + 31 * SEC)).toBe('r')
    // pcb wrote nothing within the window (it hung, say): the rules before 1.39.0 – the idle threshold at the last input, not before the planned end.
    expect(leaderAt(s, z + 61 * SEC)).toMatchObject([{ autoRule: 'idle', block: 'r', at: z }])
  })

  it('ten sam dzień, pcb zapisał koniec w oknie: prowadzący widzi go za bramką – `regenPlan` wygrywa, bez `idle`', () => {
    const s = two(undefined, { idleThresholdMin: 5 })
    gapFrom(s, s.at('13:00'))
    gapFrom(s, s.at('14:25'), 'pcb')
    desk(desk(s, 'pca', lastBefore(s.at('13:00'))), 'pcb', lastBefore(s.at('14:25')))
    const z = s.at('14:30')
    expect(writerAt(s, z + 2 * SEC, 'pcb')).toMatchObject([{ id: endId(s) }])
    expect(leaderAt(s, z + 61 * SEC)).toEqual([])
    expect(s.stateAt(z + 62 * SEC).facts.blocks.get('r')).toMatchObject({ done: true, endRule: REGEN_PLAN_RULE })
  })
})

describe('„Przedłuż” z drugiego komputera, który jeszcze nie doszedł (T3297)', () => {
  it('„Przedłuż 15” na pcb o 14:29:40, koniec pca o 14:30 bez niego: prowadzący cofa koniec (sprawdzenie, nie Twoje „Cofnij”) – regeneracja biegnie i kończy się sama o 14:45', () => {
    const s = desk(desk(two(), 'pca', atDesk), 'pcb', atDesk)
    const z = s.at('14:30')
    s.write([{ k: 'block.extend', block: 'r', at: z - 20 * SEC, minutes: 15 }], z - 20 * SEC, 'pcb')
    expect(writerWithout(s, z + SEC, z - 30 * SEC)).toMatchObject([{ id: endId(s), at: z }])
    // The log's order: the extension (pcb's clock) before the end – the end stands on the facts until the leader's check.
    expect(fgAt(s, z + 2 * SEC)).toBeNull()
    const out = leaderAt(s, z + 30 * SEC)
    expect(out).toMatchObject([{ k: 'undo', target: endId(s), autoRule: 'revalidate' }])
    expect(fgAt(s, z + 31 * SEC)).toBe('r')
    expect(leaderAt(s, z + 40 * SEC)).toEqual([])
    // Not your „Cofnij”: at the new zero it ends by itself (an id of its own minute).
    expect(regenEnds(writerAt(s, s.at('14:45') + SEC, 'pcb'))).toMatchObject([{ id: endId(s, '14:45'), at: s.at('14:45') }])
  })

  it('pauza na pcb przed zerem, koniec pca bez niej: prowadzący cofa koniec – blok stoi zapauzowany', () => {
    const s = desk(desk(two(), 'pca', atDesk), 'pcb', atDesk)
    const z = s.at('14:30')
    s.write([{ k: 'block.pause', block: 'r', at: z - 20 * SEC }], z - 20 * SEC, 'pcb')
    expect(writerWithout(s, z + SEC, z - 30 * SEC)).toMatchObject([{ id: endId(s) }])
    expect(leaderAt(s, z + 30 * SEC)).toMatchObject([{ k: 'undo', target: endId(s), autoRule: 'revalidate' }])
    const f = s.stateAt(z + 31 * SEC).facts.blocks.get('r')!
    expect(f.endedAt).toBeNull()
    expect(timerNow(s.stateAt(z + 31 * SEC)).fg?.running ?? false).toBe(false)
  })

  it('zwykły koniec (wszystko doszło): prowadzący go nie rusza', () => {
    const s = desk(desk(two([gra('r', '14:00'), inne('w', '15:00')]), 'pca', atDesk), 'pcb', atDesk)
    const z = s.at('14:30')
    expect(writerAt(s, z + SEC, 'pca')).toMatchObject([{ id: endId(s) }])
    expect(leaderAt(s, z + 30 * SEC)).toEqual([])
    expect(leaderAt(s, z + 50 * SEC)).toEqual([])
    expect(fgAt(s, z + 51 * SEC)).toBeNull()
  })

  it('„Przedłuż” potwierdzone na pca po końcu z pcb, zanim koniec do pca doszedł (review r1): prowadzący cofa koniec – regeneracja biegnie, sama kończy się o 14:45', () => {
    // At pcb to 14:26, then at pca: „Przedłuż” clicked there 14:29:57 (its hold only there), confirmed 14:30:03 – pcb (input < 5 min) wrote the end 14:30:01.
    const s = two()
    const z = s.at('14:30')
    gapFrom(s, s.at('13:00'))
    s.write([{ dom: 'meta', k: 'gap.close', gap: `pca-input-${s.at('13:00')}`, to: s.at('14:26') }], s.at('14:26'), 'pca')
    gapFrom(s, s.at('14:26'), 'pcb')
    desk(desk(s, 'pca', atDesk), 'pcb', lastBefore(s.at('14:26')))
    expect(writerAt(s, z + SEC, 'pca', { hold: new Set(['r']) })).toEqual([])
    expect(writerAt(s, z + SEC, 'pcb')).toMatchObject([{ id: endId(s), at: z }])
    // pca's extension: written after the end in the log's order (pca had not got it yet – the timer refuses „Przedłuż” of an ended block).
    s.write([{ k: 'block.extend', block: 'r', at: z + 3 * SEC, minutes: 15 }], z + 3 * SEC, 'pca')
    expect(fgAt(s, z + 4 * SEC)).toBeNull()
    expect(leaderAt(s, z + 30 * SEC)).toMatchObject([{ k: 'undo', target: endId(s), autoRule: 'revalidate' }])
    expect(fgAt(s, z + 31 * SEC)).toBe('r')
    expect(asks(s, z + 31 * SEC)).toBe(false)
    expect(regenEnds(writerAt(s, s.at('14:45') + SEC, 'pca'))).toMatchObject([{ id: endId(s, '14:45'), at: s.at('14:45') }])
  })

  it('po starcie innego bloku koniec zostaje, choć „Przedłuż” z drugiego komputera przyszło później', () => {
    const s = desk(desk(two([gra('r', '14:00'), inne('w', '15:00')]), 'pca', atDesk), 'pcb', atDesk)
    const z = s.at('14:30')
    expect(writerAt(s, z + SEC, 'pca')).toMatchObject([{ id: endId(s) }])
    s.start('w', '14:31')
    s.write([{ k: 'block.extend', block: 'r', at: z + 40 * SEC, minutes: 15 }], z + 40 * SEC, 'pcb')
    expect(leaderAt(s, s.at('14:32'))).toEqual([])
    expect(fgAt(s, s.at('14:32'))).toBe('w')
  })

  it('nowe zero po sprawdzeniu w tej samej minucie (korekta startu na pcb o 20 s, 14:29:50): koniec jeszcze raz, z innym id; do tego czasu bez „Dalej?” (review r1)', () => {
    const s = desk(desk(two(), 'pca', atDesk), 'pcb', atDesk)
    const z = s.at('14:30')
    s.write([{ k: 'block.fix', block: 'r', at: z - 10 * SEC, start: s.at('14:00') + 20 * SEC, end: null }], z - 10 * SEC, 'pcb')
    expect(writerWithout(s, z + SEC, z - 30 * SEC)).toMatchObject([{ id: endId(s), at: z }])
    expect(leaderAt(s, z + 10 * SEC)).toMatchObject([{ k: 'undo', target: endId(s), autoRule: 'revalidate' }])
    // The zero with the corrected seconds (14:30:20), the minute of the planned end the same (14:30): the id the check took back is not reused.
    expect(asks(s, z + 15 * SEC)).toBe(false)
    const out = writerAt(s, z + 21 * SEC, 'pca')
    expect(out).toMatchObject([{ k: 'block.end', block: 'r', at: z + 20 * SEC, autoRule: REGEN_PLAN_RULE }])
    expect(out[0]!.id).not.toBe(endId(s))
    expect(fgAt(s, z + 22 * SEC)).toBeNull()
  })
})

describe('„przy komputerze” – obecność w chwili zera (reviews r2, r3, T3290)', () => {
  const one = () => new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null).start('r', '14:00')
  const write = (s: Scenario, t: number, present?: (zero: number) => boolean) => {
    const ctx = s.contextAt(t)
    return regenEndOf({ ctx, state: computeDay(ctx), activity: activityFor(s, t, 'pca'), now: t, ...(present ? { present } : {}) })
  }

  it('ostatnie wejście przed zerem 4 min – koniec; 6 min – nic; obecność nie podana – nic', () => {
    const s = one()
    const z = s.at('14:30')
    expect(write(s, z + SEC, lastBefore(z - 4 * 60 * SEC))).toMatchObject({ block: 'r', at: z })
    expect(write(s, z + SEC, lastBefore(z - 6 * 60 * SEC))).toBeNull()
    expect(write(s, z + SEC)).toBeNull()
  })

  it('wejście tylko po zerze (ostatnie przed nim 14:20): bez końca, pasek pyta „Dalej?” – także po kliknięciu (obecność z chwili zera)', () => {
    const s = desk(one(), 'pca', lastBefore(new Scenario({ date: DATE, plan: [] }).at('14:20')))
    const z = s.at('14:30')
    expect(writerAt(s, z + 30 * SEC)).toEqual([])
    expect(asks(s, z + 31 * SEC)).toBe(true)
  })
})

describe('sprawdzenie prowadzącego tylko, gdy zdarzenie zmienia blok (review r2, T3297)', () => {
  /** The end `regenPlan` at the zero 14:30 written by pca (as the computer at which you are). */
  function ended(): { s: Scenario; z: number } {
    const s = two()
    const z = s.at('14:30')
    s.write([{ id: endId(s), autoRule: REGEN_PLAN_RULE, k: 'block.end', block: 'r', at: z, done: true, rule: REGEN_PLAN_RULE, fin: true }], z + SEC, 'pca')
    return { s, z }
  }
  /** The leader's pass (pca) with no input of its own given – it writes no end itself. */
  function check(s: Scenario, t: number): AutoEvent[] {
    const ctx = s.contextAt(t)
    const out = autoActions({ ctx, state: computeDay(ctx), activity: activityFor(s, t, 'pca'), now: t, gate: t })
    s.write(out, t, 'pca')
    return out.filter((e) => e.autoRule !== 'boundary')
  }
  const undo = (s: Scenario, target: string, t: number, c = 'pcb') => {
    const id = `${c}-u-${t}`
    s.write([{ id, k: 'undo', at: t, target, reason: 'user' }], t, c)
    return id
  }

  it('„Potwierdź” na pcb po końcu (nie zmienia zera ani nie zatrzymuje): koniec zostaje', () => {
    const { s, z } = ended()
    s.write([{ k: 'block.confirm', block: 'r', at: z + 5 * SEC }], z + 5 * SEC, 'pcb')
    expect(check(s, z + 30 * SEC)).toEqual([])
    expect(fgAt(s, z + 31 * SEC)).toBeNull()
  })

  it('„Przedłuż” na pcb po końcu, cofnięte: koniec zostaje; cofnięcie tego cofnięcia – prowadzący cofa koniec (pamięć liczy też `undo`)', () => {
    const { s, z } = ended()
    s.write([{ id: 'pcb-ext', k: 'block.extend', block: 'r', at: z + 5 * SEC, minutes: 15 }], z + 5 * SEC, 'pcb')
    const u = undo(s, 'pcb-ext', z + 8 * SEC)
    expect(check(s, z + 30 * SEC)).toEqual([])
    expect(fgAt(s, z + 31 * SEC)).toBeNull()
    undo(s, u, z + 40 * SEC)
    expect(check(s, z + 50 * SEC)).toMatchObject([{ k: 'undo', target: endId(s), autoRule: 'revalidate' }])
    expect(fgAt(s, z + 51 * SEC)).toBe('r')
  })
})

describe('cofnięcia i id końca – granice (review r3)', () => {
  /** The end `regenPlan` at the zero 14:30 written by pca. */
  function ended(): { s: Scenario; z: number } {
    const s = two()
    const z = s.at('14:30')
    s.write([{ id: endId(s), autoRule: REGEN_PLAN_RULE, k: 'block.end', block: 'r', at: z, done: true, rule: REGEN_PLAN_RULE, fin: true }], z + SEC, 'pca')
    return { s, z }
  }
  /** The leader's pass (pca) writing no end itself. */
  function check(s: Scenario, t: number): AutoEvent[] {
    const ctx = s.contextAt(t)
    const out = autoActions({ ctx, state: computeDay(ctx), activity: activityFor(s, t, 'pca'), now: t, gate: t })
    s.write(out, t, 'pca')
    return out.filter((e) => e.autoRule !== 'boundary')
  }
  /** „Dalej?” on pca's bar, pca at the computer at the zero. */
  const asksHere = (s: Scenario, t: number) => {
    const ctx = s.contextAt(t)
    return questionsOf({ ctx, state: computeDay(ctx), activity: activityFor(s, t, 'pca'), now: t, present: atDesk }).some((q) => q.kind === 'next')
  }

  it('„Cofnij” końca z komputera z zegarem 2 min do tyłu (14:28): koniec cofnięty na dobre – po „Przedłuż” na czas „Dalej?”, nie koniec sam', () => {
    const { s, z } = ended()
    s.write([{ id: 'pcb-u', k: 'undo', at: s.at('14:28'), target: endId(s), reason: 'user' }], s.at('14:28'), 'pcb')
    expect(fgAt(s, z + 5 * SEC)).toBe('r')
    s.write([{ k: 'block.extend', block: 'r', at: z + 10 * SEC, minutes: 15 }], z + 10 * SEC, 'pca')
    expect(asksHere(s, s.at('14:45') + 5 * SEC)).toBe(true)
  })

  it('„Cofnij” z zegarem trzy lata do przodu przy biegnącej regeneracji: liczy id najwyżej do dnia po siatce, nie lat minut (praca, nie czas)', () => {
    const s = two()
    const t = s.at('14:10')
    const far = t + 3 * 365 * 24 * 3_600_000
    s.write([{ id: 'pcb-u', k: 'undo', at: far, target: 'nie-koniec', reason: 'user' }], t, 'pcb')
    const ids = vi.spyOn(timerModule, 'autoEndIds')
    try {
      check(s, t + 10 * SEC)
      const grid = s.stateAt(t).grid
      expect(ids.mock.calls.length).toBeGreaterThan(0)
      expect(ids.mock.calls.length).toBeLessThanOrEqual(grid.length + 24 * 60 + 10)
    } finally {
      ids.mockRestore()
    }
  })

  it('odpowiedź o id końca nie zależy od wcześniejszych sprawdzeń: po „Cofnij” z zegarem 2 dni do przodu (pamięć do dnia po siatce) „Cofnij” celujące w id końca 15:30, zanim mógł być – nie cofa niczego, koniec o 14:30', () => {
    const before = two()
    const t = before.at('14:10')
    before.write([{ id: 'pcb-u', k: 'undo', at: t + 2 * 24 * 3_600_000, target: 'nie-koniec', reason: 'user' }], t, 'pcb')
    check(before, t + 10 * SEC)
    // Another day of the same date and block (the memory of ids is by day and block): an undo of 14:10 aimed at the id of an end of 15:30.
    const s = desk(two(), 'pca', atDesk)
    s.write([{ id: 'pcb-u2', k: 'undo', at: t, target: endId(s, '15:30'), reason: 'user' }], t, 'pcb')
    expect(regenEnds(writerAt(s, s.at('14:30') + SEC))).toMatchObject([{ id: endId(s), at: s.at('14:30') }])
  })

  it('„Potwierdź” z pcb po końcu i korekta startu o 20 s później (nie „po końcu bez wiedzy”): koniec zostaje – zmienia go korekta, nie zdarzenie po nim', () => {
    const { s, z } = ended()
    s.write([{ k: 'block.confirm', block: 'r', at: z + 5 * SEC }], z + 5 * SEC, 'pcb')
    s.write([{ k: 'block.fix', block: 'r', at: z + 6 * SEC, start: s.at('14:00') + 20 * SEC, end: null }], z + 6 * SEC, 'pca')
    expect(check(s, z + 30 * SEC)).toEqual([])
    expect(fgAt(s, z + 31 * SEC)).toBeNull()
  })
})

describe('po samoczynnym końcu: następny blok (D705)', () => {
  it('blok przy komputerze nie zaczyna się sam – także z „jednym ciągiem przy komputerze” (D570 nie dotyczy regeneracji)', () => {
    const s = desk(new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '14:30')], settings: { deskChain: true } }).observe('07:00', null).start('r', '14:00'), 'pca', atDesk)
    const out = leaderAt(s, s.at('14:30'))
    expect(out.map((e) => `${e.autoRule} ${e.k} ${e.block}`)).toEqual([`${REGEN_PLAN_RULE} block.end r`])
    expect(leaderAt(s, s.at('14:40'))).toEqual([])
    expect(s.state('14:41').facts.blocks.get('w')?.startedAt ?? null).toBeNull()
  })

  it('blok poza komputerem (spacer o 14:30) zaczyna się sam, gdy odejdziesz – od chwili odejścia (D475)', () => {
    const s = desk(new Scenario({ date: DATE, plan: [gra('r', '14:00'), spacer('s', '14:30')] }).observe('07:00', null).start('r', '14:00'), 'pca', atDesk)
    expect(regenEnds(leaderAt(s, s.at('14:30')))).toMatchObject([{ block: 'r' }])
    s.gap('14:32', null)
    expect(leaderAt(s, s.at('14:42'))).toMatchObject([{ autoRule: 'awayStart', k: 'block.start', block: 's', at: s.at('14:32') }])
  })
})

describe('termin komputeru, który nie prowadzi (R1)', () => {
  it('zero odliczania regeneracji, która może skończyć się sama; po zerze – brak', () => {
    const s = new Scenario({ date: DATE, plan: [gra('r', '14:00'), inne('w', '15:00')] }).observe('07:00', null).start('r', '14:00')
    const at = (t: number) => regenDeadline(s.stateAt(t), s.contextAt(t).events, t)
    expect(at(s.at('14:10'))).toBe(s.at('14:30'))
    expect(at(s.at('14:30') + SEC)).toBeNull()
  })
})
