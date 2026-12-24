/**
 * „Sztywna oś” (D708, D701): nothing on the day moves by itself. The forecast keeps every block of its own hour at that hour (`forecast.ts`);
 * a move of the selected blocks („Przesuń o…”, a drag – one block or a group, „Dziś”, „Tydzień”, „3 dni”) moves only them, rigidly – the
 * others stay where they stand: the blocks anchored to a moved one („po bloku”) not moved themselves get their hour instead of the anchor
 * (`anchorsToHours`), the rest of a parallel group stays a group (`shiftPatches`, `leaveGroup`). What is left lying under the moved blocks
 * is said (`overlapAfter`: „Nakłada się na 2 bloki · Rozsuń”, a fixed block – „nakłada się na stały (12:30)”, D701), and „Rozsuń” is the push
 * apart of before (D367) on a click. A block running into the next one (`overrunOf`) – „Nachodzi na „X” · Przesuń resztę o N min” (the rigid
 * „Przesuń resztę dnia o…”, D672) on a click – since D736 the next block of any kind the rest moves (a fixed or protected one too, all the blocks
 * after it with it). Pure.
 */
import { countLabel, logicalClock } from '../format'
import type { PlanBlock } from '../model/plan'
import { logicalMinuteOf } from '../time/day'
import { blockInfos, plannedSpan, type BlockInfo } from './blocks'
import { routineCostsIn, settingsAtMinute, shownForecaster, type DayContext, type DayState } from './day'
import { OPEN, type DayFacts } from './facts'
import { atOf } from './grid'
import type { BlockPatch } from './parallel'
import { restShiftable } from './pushApart'

/** „Nakłada się na 2 bloki” – the line of a move that left blocks under the moved ones (D708 p. 2). */
export const overlapText = (n: number): string => `Nakłada się na ${countLabel(n, 'blok', 'bloki', 'bloków')}`

/** The button of the line: the push apart of before (D367) on a click (D708 p. 2). */
export const SPREAD_LABEL = 'Rozsuń'

/** D701: a flexible block moved onto a fixed one stays beside it – „nakłada się na stały (12:30)”. */
export const fixedOverlapText = (startMin: number): string => `nakłada się na stały (${logicalClock(startMin)})`

/** D708 p. 1: „Nachodzi na „Analiza”” – a block running into the next one. */
export const overrunText = (name: string): string => `Nachodzi na „${name}”`

/** D708 p. 1: its button – the rest of the day later by the minutes it runs into it („Przesuń resztę dnia o…”, D672). */
export const overrunAction = (minutes: number): string => `Przesuń resztę o ${minutes} min`

/** D995: the phone's shorter button – „Przesuń resztę +60 min” (the line is a narrow screen's width). */
export const overrunActionShort = (minutes: number): string => `Przesuń resztę +${minutes} min`

/** D708 p. 5, D712: „Regeneracja po „Analiza” (10 min)” – the regeneration the app proposes after a block (before: „Bufor po…”). */
export const bufferProposalText = (name: string, minutes: number): string => `Regeneracja po „${name}” (${minutes} min)`

/** D708 p. 5: its button – a block of Regeneracja put in, as any insertion (D712). */
export const BUFFER_INSERT_LABEL = 'Wstaw'

/** The words of what a move left under the moved blocks: „Nakłada się na 2 bloki”, „nakłada się na stały (12:30)” – null: nothing. */
export function overlapWords(o: Overlap | null | undefined): string | null {
  if (!o) return null
  const parts = [...(o.blocks.length ? [overlapText(o.blocks.length)] : []), ...(o.fixedAt != null ? [fixedOverlapText(o.fixedAt)] : [])]
  return parts.length ? parts.join(' · ') : null
}

/**
 * D708 p. 3: the blocks anchored („po bloku”) to a block a move takes (`moving` – the blocks moved and the selected ones that go with their
 * anchor) that are not moved themselves stay where they stand – their anchor becomes their hour (`startOf`: where the day shows them now,
 * logical minutes; null – it stays as it is); one begun, parked or cancelled (`facts`) keeps its plan. D712: a regeneration put in by „Regeneracja po
 * „X” · Wstaw” (or a buffer of a file, read as one) is a block as any – it stays too (before: a buffer went with its block).
 */
export function anchorsToHours(plan: readonly PlanBlock[], moving: ReadonlySet<string>, startOf: (id: string) => number | null, facts?: Pick<DayFacts, 'blocks'>): BlockPatch[] {
  const out: BlockPatch[] = []
  for (const b of plan) {
    if (moving.has(b.id) || b.anchor == null || !moving.has(b.anchor)) continue
    // One begun, parked or cancelled keeps its plan as it is (where it ran, or nothing to place).
    const f = facts?.blocks.get(b.id)
    if (f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null)) continue
    const at = startOf(b.id)
    if (at != null) out.push({ id: b.id, patch: { anchor: null, startMin: at } })
  }
  return out
}

/**
 * What the blocks `moved` lie on after a move (D708 p. 2, D701), on the axis the day shows (today – the forecast, another day – the plan):
 * `blocks` – the other blocks not begun, parked nor cancelled in the foreground (not of the moved block's parallel group), `fixedAt` – the
 * earliest start of a fixed block (or one waiting for „Zacznij”) among them, also one running now in front (its start; it is no block of
 * „Rozsuń”) – logical minutes; null – none.
 */
export interface Overlap {
  blocks: string[]
  fixedAt: number | null
}

export function overlapAfter(ctx: DayContext, state: DayState, plan: readonly PlanBlock[], moved: ReadonlySet<string>, axis: 'forecast' | 'plan'): Overlap {
  const g = state.grid
  const typeAt = (k: number) => settingsAtMinute(ctx.snapshot, state.facts, k).dayType
  const infos = blockInfos(g, plan, state.facts, ctx.snapshot.settings, routineCostsIn(ctx), typeAt)
  const byId = new Map(infos.map((b) => [b.id, b]))
  const spans: Array<{ b: BlockInfo; from: number; to: number }> =
    axis === 'forecast'
      ? shownForecaster(ctx, state)(infos)
          // A block of a parallel group behind (not „w tle” by its kind) holds the foreground with its group (T1162).
          // A fixed block running in front stays – for the warning only (D701: „nakłada się na stały”).
          .filter((p) => (!p.bg || (p.block.alongside != null && !p.block.bg)) && (!p.running || ((p.block.fixed || p.block.waits) && !p.bg)))
          .map((p) => ({ b: p.block, from: p.from, to: p.to }))
      : infos
          .filter((b) => b.inPlan && (!b.bg || b.alongside != null))
          .flatMap((b) => {
            const s = plannedSpan(b, byId)
            return s ? [{ b, from: s.start, to: s.end }] : []
          })
  const runningFixed = (x: { b: BlockInfo }) => {
    const f = state.facts.blocks.get(x.b.id)
    return (x.b.fixed || x.b.waits) && f?.startedAt != null && f.endedAt == null && f.runs.at(-1)?.to === OPEN
  }
  const live = spans.filter((x) => {
    const f = state.facts.blocks.get(x.b.id)
    return x.b.inPlan && (!f || (f.startedAt == null && f.parkedAt == null && f.cancelledAt == null) || runningFixed(x))
  })
  const rootOf = (b: BlockInfo) => b.alongside ?? b.id
  const mine = live.filter((x) => moved.has(x.b.id))
  const blocks: string[] = []
  let fixedAt: number | null = null
  for (const o of live) {
    if (moved.has(o.b.id)) continue
    if (!mine.some((x) => rootOf(x.b) !== rootOf(o.b) && x.from < o.to && x.to > o.from)) continue
    if (o.b.fixed || o.b.waits) {
      // A running one – from its start; one not begun – its planned start (the hour the warning names, not where the forecast waits for it now).
      const at = logicalMinuteOf(g.date, atOf(g, runningFixed(o) ? state.facts.blocks.get(o.b.id)!.startedAt! : (o.b.start ?? o.from)))
      fixedAt = fixedAt == null ? at : Math.min(fixedAt, at)
    } else blocks.push(o.b.id)
  }
  return { blocks, fixedAt }
}

/** D1115: from this many minutes the line „Nachodzi na „X”” stands in the bar – and in „Dziś” of a block past its planned end. */
export const LATE_FROM_MIN = 5

/** D708 p. 1: the block running in front (`block`) runs into `onto` by `minutes` on the axis. */
export interface Overrun {
  block: string
  onto: string
  minutes: number
}

/**
 * D708 p. 1: the block running in front whose end on the axis (its plan, „Przedłuż”, a late start) comes after the start of the next block of
 * its own hour in the foreground planned at or after its start – the first such block, and by how many minutes (from where the axis shows it:
 * what „Przesuń resztę dnia o…” moves it by to that end, D672). Since D736 a block of any kind the rest moves (`restShiftable` – a fixed, a
 * protected one too); one it does not move (a session – one waiting for „Zacznij” too –, a lecture, a class, a commute, a begun one) is no such
 * block; none – null. Nor is a buffer of decompression or the regeneration put in after a block with an hour of its own (T3722): the break after
 * a block is no block it runs into (as before T3713). `drawn` – where today's axis draws the blocks it assumes at their plan's place (T6089): the
 * minutes from there; one whose tile ended before now is no such block, unless the running block ran over it.
 *
 * D1115 (T6640): a block whose hour has come since the running one began – under its run or in a break of it (a pause, a request, another block) – waits
 * from now in the forecast (an extension puts it later still), so its place no longer says how late the day is: the minutes go on from its planned hour,
 * the very hour the button moves it from (`shiftedRestDay` `late`). A block past its planned end (it runs on until you end it) runs into the next one up to now – from
 * `LATE_FROM_MIN`: every block ends a minute or two late, and only the click says it did.
 * The rest is moved only by a click.
 */
export function overrunOf(state: DayState, drawn?: ReadonlyMap<string, { from: number; to: number }>): Overrun | null {
  const run = state.forecast.find((p) => p.running && !p.bg)
  if (!run) return null
  const fact = state.facts.blocks.get(run.block.id)
  const started = fact?.startedAt ?? run.from
  let onto: (typeof state.forecast)[number] | null = null
  const due = (p: (typeof state.forecast)[number]): boolean => (p.from <= state.now || run.to <= state.now) && p.block.start != null && p.block.start >= started && p.block.start < state.now
  const ranOver = (tile: { from: number; to: number }): boolean => (fact?.runs ?? []).some((r) => !r.bg && r.from < tile.to && (r.to === OPEN ? state.now : r.to) > tile.from)
  // T6089: a block the axis draws at its plan's place (`drawn` – `restTilesOf`, D642) is moved from there by „Przesuń resztę dnia o…”.
  const at = (p: (typeof state.forecast)[number]): number => drawn?.get(p.block.id)?.from ?? (due(p) ? p.block.start! : p.from)
  for (const p of state.forecast) {
    const b = p.block
    if (p.running || p.bg || b.id === run.block.id || b.anchor != null || b.start == null || b.start < started || b.decompress != null || b.restAfter === true) continue
    if (!restShiftable(b, state.facts) || (p.from >= run.to && !due(p))) continue
    // A tile that ended before now lies in the past: the running block runs into none there (a pause of hours would ask for a shift of hours) – unless
    // it ran over that very tile (D1115): the block it ran into is waiting still, and the delay grows.
    const tile = drawn?.get(b.id)
    if (tile && tile.to <= state.now && !ranOver(tile)) continue
    if (!onto || at(p) < at(onto)) onto = p
  }
  if (!onto) return null
  const minutes = Math.ceil(run.to - at(onto))
  return run.to <= state.now && minutes < LATE_FROM_MIN ? null : { block: run.block.id, onto: onto.block.id, minutes }
}
