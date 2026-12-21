/**
 * The places of „Zaplanuj…” (D659) in the window: the days of the next 7 (today from now) read one after another (`readDay` – the day as
 * `useDay` counts it; one that cannot be read now is left out), the places looked for on each by the engine (`findGapSlots`, between two
 * counts the window's turn – the form never waits), and their words: „dziś 15:40”, „jutro 09:00”, „cz 13:30” with the full date and the
 * energy in the title. A click puts the day and the hour into the form's fields (as typed – the plan waits for „Zaplanuj”). The sprawy's own
 * blocks of before (not begun) are out of their days for the search, as planning them again takes them out (`ownTakenBlock`). Without a DOM.
 */
import { useEffect, useRef, useState } from 'react'
import { caseBlock, oldBlockTakeable, ownTakenBlock } from '@shared/engine/cases'
import { GAP_STEP_MIN, type GapCase } from '@shared/engine/gapFill'
import { isRestOf } from '@shared/engine/restBlock'
import { findGapSlots, slotDates, SLOT_DAYS, withoutBlocks, type GapSlot, type SlotDay, type SlotsFound } from '@shared/engine/gapSlots'
import { logicalClock, plDateWithWeekday } from '@shared/format'
import { energyChangeText } from '@shared/groupText'
import type { RequestRecord } from '@shared/model/requests'
import { dayWord } from '@shared/quickDates'
import { ownLogicalMinuteOf, placeLogical } from '@shared/time/day'
import { useNow } from '../../lib/clock'
import { useData } from '../../store/data'
import { readDay, type DayModel } from '../../store/day'
import { ASSUMED_CAPTION } from '../plan/energyDraw'
import { nextFreeStart, type StartWhere } from './casesUi'

/** Said when none of the 7 days has a place (every day read – a day that could not be read says nothing of its places). */
export const NO_SLOTS_TEXT = `Brak wolnych miejsc w ${SLOT_DAYS} dniach`

/** „dziś 15:40”, „jutro 09:00”, „cz 13:30” – a day of the 7 by its weekday alone (one week: never two of a name). */
export function slotLabel(s: Pick<GapSlot, 'date' | 'startMin'>, today: string): string {
  return `${dayWord(s.date, today).split(' ')[0]} ${logicalClock(s.startMin)}`
}

/** „01.12.2026 · wtorek, 15:40–16:40 · najniższa energia 52 → 48” (with „ · przyjęte” for the assumed check-in); without energy known – the date and the hours. */
export function slotTitle(s: GapSlot): string {
  const when = `${plDateWithWeekday(s.date)}, ${logicalClock(s.startMin)}–${logicalClock(s.endMin)}`
  if (!s.lowest) return when
  return `${when} · ${energyChangeText(s.lowest.before, s.lowest.after)}${s.lowest.assumed ? ` · ${ASSUMED_CAPTION}` : ''}`
}

/** The sprawy as blocks of `day` (its categories, as „Zaplanuj” makes them – `caseBlock`); `lengthMin` – one sprawa's length typed (D464). */
export const slotCasesOf = (day: SlotDay, records: readonly RequestRecord[], lengthMin?: number): GapCase[] =>
  records.map((r) => ({ id: r.id, block: (startMin: number) => caseBlock(r, startMin, day.state.settings.categories, records.length === 1 ? lengthMin : undefined) }))

/**
 * The blocks of `records` on `model`'s day that planning them again takes out – the write's own rule (`casePlan`, T3079): their own
 * (`ownTakenBlock`), on a day `today` or later and not begun (`oldBlockTakeable` – a day gone by keeps its old blocks: history). The one
 * rule of the window for „Postaw na osi”, „Zaplanuj…”, the places of D659, the axis of D658 and the proposed hours. The block as `scheduledOf` finds it
 * (D1040, T5958): the rest's own block when the rest of the record's begun block went to this day (`isRestOf`).
 */
export function ownBlocksOf(model: Pick<DayModel, 'date' | 'ctx' | 'state'>, records: readonly RequestRecord[], today: string): Set<string> {
  const out = new Set<string>()
  for (const r of records) {
    const b = r.block ? model.ctx.plan.find((x) => x.id === r.block || isRestOf(x, r.block, r.day)) : undefined
    if (b && ownTakenBlock(b, r) && oldBlockTakeable(model.date, today, model.state.facts.blocks.get(b.id)?.startedAt != null)) out.add(b.id)
  }
  return out
}

/**
 * The logical minute of `today` at the instant `at` rounded up to the minute (10:00:00 – 10:00, 10:00:01 – 10:01); in the second pass of a doubled
 * hour – 03:00 (`ownLogicalMinuteOf`, CZ-1: a place in that hour means its first pass, gone by then).
 */
export const minuteUp = (today: string, at: number): number => Math.round(ownLogicalMinuteOf(today, Math.ceil(at / 60_000) * 60_000))

/**
 * `model`'s day without the sprawy's own blocks of before (as planning them again takes them out, with what is anchored to them), laid with
 * the settings (decompression): the day the places of D659, the gaps of the axis (D658) and the proposed hour of „Zaplanuj…” (T3077) are
 * all counted on.
 */
export function ownlessDay(model: DayModel, records: readonly RequestRecord[], today: string): SlotDay {
  return withoutBlocks({ ctx: model.ctx, state: model.state, energy: model.energy, laying: { changes: useData.getState().rd.settings, file: model.dayFile } }, ownBlocksOf(model, records, today))
}

/**
 * The nearest free place for `records` (`lengthMin` – one after another) on `model`'s day from `where` – today from the next quarter after
 * now, another day an hour after the wake (`nextFreeStart`) – on the day without their own blocks of before (`ownlessDay`, T3077, T3079):
 * the proposed hour of „Zaplanuj…” and the „Zaplanuj” of a row of the panels beside „Dziś” and in „Tydzień”. Never the end of a click: a
 * count of that day that failed gives the place on the day as it is (the proposal of before), said in the console of a development build;
 * that one failing too – null (no proposal, nothing put on the axis).
 */
export function caseFreeStart(model: DayModel, today: string, records: readonly RequestRecord[], where: StartWhere, lengthMin: number): number | null {
  try {
    return nextFreeStart(ownlessDay(model, records, today).state, where, lengthMin)
  } catch (e) {
    if (import.meta.env?.DEV) console.warn('„Zaplanuj”: liczenie dnia bez starego bloku sprawy nie powiodło się – miejsce z dnia, jaki jest', e)
  }
  try {
    return nextFreeStart(model.state, where, lengthMin)
  } catch (e) {
    if (import.meta.env?.DEV) console.warn('„Zaplanuj”: liczenie najbliższego wolnego miejsca nie powiodło się – bez propozycji', e)
    return null
  }
}

/**
 * `model`'s day as the search looks at it at the instant `at` (`ownlessDay`); today no place before the minute rounded up (`minuteUp`). The
 * axis under the fields (D658) finds its gaps on the very same day (T3062).
 */
export function slotDayOf(model: DayModel, records: readonly RequestRecord[], today: string, at: number): SlotDay {
  const day = ownlessDay(model, records, today)
  return model.date === today ? { ...day, fromMin: minuteUp(today, at) } : day
}

/** `date` for the search at the instant `at`: read and counted then (`readDay`), as `slotDayOf` has it. Null – unreadable. */
export async function readSlotDay(date: string, records: readonly RequestRecord[], today: string, at: number): Promise<SlotDay | null> {
  const model = await readDay(date, at)
  return model ? slotDayOf(model, records, today, at) : null
}

/** A turn of the window between two counts. */
const nextTurn = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/** The places of `records` (one after another) from `today` at the instant `at`; `alive` false – stopped. */
export const searchSlots = (records: readonly RequestRecord[], today: string, at: number, lengthMin?: number, alive?: () => boolean): Promise<SlotsFound> =>
  findGapSlots(slotDates(today), (date) => readSlotDay(date, records, today, at), (day) => slotCasesOf(day, records, lengthMin), { pause: nextTurn, ...(alive ? { alive } : {}) })

/**
 * The point of the grid the search starts from at the instant `at` – the minute rounded up (`minuteUp`), then up to 5 min (D624): a new
 * point, a new search.
 */
export const searchStep = (at: number): number => Math.ceil(Math.ceil(at / 60_000) / GAP_STEP_MIN)

/** A place of today whose start has gone by at `at` (before the minute rounded up – 10:00 at 10:00:01): a click on it sets nothing. */
export const slotGone = (s: Pick<GapSlot, 'date' | 'startMin'>, today: string, at: number): boolean => s.date === today && s.startMin < minuteUp(today, at)

/**
 * The places found still hold at `at`: found for this very `today` (after 04:00 the words „dziś / jutro” would name other days), and none
 * of today's gone by (`slotGone` – a click would plan into the past) – else none is shown till the new count.
 */
export function slotsCurrent(f: { today: string; found: SlotsFound }, today: string, at: number): boolean {
  return f.today === today && !f.found.slots.some((s) => slotGone(s, today, at))
}

/**
 * The places for `records` from `today` (D659), counted after the form opens and again when the sprawy, the length, the data or the point
 * of the grid the search starts from change (`searchStep`); null – not counted yet. While a later count runs for the same sprawy, length and
 * data (`stamp`), the last places stay (no flash) – only while they still hold (`slotsCurrent`); for other sprawy or data – none till
 * counted; a count that failed – none (the next point of the grid counts again); no sprawy – none (no search). Drawn again every 15 s and
 * at the instant the first of today's starts goes by (none is shown a moment after it).
 */
export function useGapSlots(records: readonly RequestRecord[], today: string, lengthMin?: number): SlotsFound | null {
  const stamp = useData((s) => s.stamp)
  useNow(15_000)
  const [tick, setTick] = useState(0)
  const at = Date.now()
  const what = [lengthMin ?? '', ...records.map((r) => [r.id, r.kind, r.estimateMin, r.categoryId, r.day, r.block].join(':'))].join('|')
  const key = `${what}#${today}#${stamp}#${searchStep(at)}`
  const [found, setFound] = useState<{ what: string; today: string; stamp: number; found: SlotsFound } | null>(null)
  const latest = useRef(records)
  latest.current = records
  useEffect(() => {
    // Nothing to plan (a group of done ones): no places and no line.
    if (!latest.current.length) return
    let alive = true
    searchSlots(latest.current, today, Date.now(), lengthMin, () => alive).then(
      (r) => {
        if (alive) setFound({ what, today, stamp, found: r })
      },
      () => {
        // Never the places of before in its stead: none, till the next count.
        if (alive) setFound(null)
      }
    )
    return () => {
      alive = false
    }
  }, [key])
  const shown = records.length > 0 && found && found.what === what && found.stamp === stamp && slotsCurrent(found, today, at) ? found.found : null
  // The first of today's starts shown: drawn again the instant it goes by (and again, while the clock has not passed it).
  const first = shown ? Math.min(...shown.slots.filter((s) => s.date === today).map((s) => s.startMin)) : Number.POSITIVE_INFINITY
  useEffect(() => {
    if (!Number.isFinite(first)) return
    const ms = Math.max(1, placeLogical(today, first) - Date.now() + 1)
    const t = setTimeout(() => setTick((n) => n + 1), ms)
    return () => clearTimeout(t)
  }, [first, today, tick])
  return shown
}
