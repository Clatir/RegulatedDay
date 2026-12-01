/**
 * The counts behind the mini-„Dziś” under the fields of „Zaplanuj…” (D658, D694), made once for the form and its axis (`PlanAxis`): what planning
 * puts into the day (`plannedOf` – the write's own count, with the block chosen for „Równolegle z „…”” when asked), the free gaps, the day as
 * the axis draws it (`axisPreview`, the shadows beside a block without an overlap – `withBesideShadows`). The form reads from it the start the
 * sprawa gets beside a block (`besideStart`), the axis everything it draws. A count that fails gives no shadow, never the form's end (T3066);
 * said once for the same sprawy, day and count (T3075).
 */
import { useMemo, useRef } from 'react'
import type { RequestRecord } from '@shared/model/requests'
import { useNow } from '../../lib/clock'
import { useData } from '../../store/data'
import { dayUsable, type DayModel } from '../../store/day'
import type { Names } from '../plan/blockView'
import type { BlockSpan } from '../plan/Timeline'
import type { BesideAsk } from './besidePlan'
import { ownBlockIds } from './besideText'
import { searchStep } from './gapSlots'
import { withBesideShadows } from './planBeside'
import { axisGaps, axisPreview, plannedOf, type AxisPreview, type Planned } from './planPreview'

/**
 * The count of a preview, never the form's end: a record the count cannot make a block of – no shadow (T3066); the failure goes to `said`,
 * a count that went well to `well` (T3075: the console of a development build, once till the same count goes well again).
 */
function safely<T>(count: () => T, say: { said: (e: unknown) => void; well: () => void }): T | null {
  try {
    const out = count()
    say.well()
    return out
  } catch (e) {
    say.said(e)
    return null
  }
}

export interface PlanAxisInput {
  /** The day of the field „Dzień” as `useDay` counts it (null – not read yet). */
  model: DayModel | null
  /** The last read of the day failed (`useDayCount`, T3073): it cannot be read now – never „being read”. */
  failed?: boolean
  date: string
  today: string
  /** The sprawy planned, in their order (a group: the ones „Zaplanuj” puts on the axis). */
  records: readonly RequestRecord[]
  /** The hour of the field (typed or proposed); null – none yet: no shadow (but beside a block – its group's hour, `startMin` not used). */
  startMin: number | null
  /** One sprawa's length typed (D464); left out – its estimate. */
  lengthMin?: number | undefined
  group?: boolean
  /** D694: the id of the block chosen for „Równolegle z „…””; null – none. */
  beside?: string | null | undefined
}

/** What the form and its axis share (`usePlanAxis`). */
export interface PlanAxisState extends Required<Pick<PlanAxisInput, 'failed' | 'date' | 'today' | 'group'>> {
  /** The day of the field as read (null – not read yet). */
  model: DayModel | null
  /** The day when it is readable and is the day of the field; else null. */
  ready: DayModel | null
  records: readonly RequestRecord[]
  startMin: number | null
  lengthMin: number | undefined
  names: Names | null
  planned: Planned | null
  preview: AxisPreview | null
  /** The block asked beside, with „Najwięcej bloków naraz”; null – none. */
  ask: BesideAsk | null
  /** „Najwięcej bloków naraz” (`rd.general.parallelMax`). */
  max: number
  now: number
  /** D694: where the first block of the planning stands beside the block chosen (the group's start, a begun group – now); null – not beside, no place, nothing new. */
  besideStart: number | null
  /** D694: whether a place beside block `id` exists as the day is now (the menu offers „Równolegle” only then – a buffer of decompression, a block past, a block of the sprawa itself: no). */
  canBeside: (id: string) => boolean
  /** Block `id` is the sprawa's own (its reason in the menu – `OWN_BLOCK_TEXT`, not the one of no place). */
  ownBlock: (id: string) => boolean
}

export function usePlanAxis(o: PlanAxisInput): PlanAxisState {
  const { model, date, today, records, startMin, lengthMin } = o
  const failed = o.failed ?? false
  const group = o.group ?? false
  const now = useNow(30_000)
  const rd = useData((s) => s.rd)
  const routines = useData((s) => s.routines)
  const requests = useData((s) => s.requests)
  const max = rd.general.parallelMax
  const ready = !failed && model && model.date === date && dayUsable(model.data) ? model : null
  // The sprawy by what makes their blocks (a new array each draw of the form must not count the day again).
  const what = records.map((r) => [r.id, r.kind, r.estimateMin, r.categoryId, r.day, r.block, r.title].join(':')).join('|')
  const latest = useRef(records)
  latest.current = records
  // T3075: a failed count said once for the same sprawy, day and count – not at each count of the day again (every 30 s), nor when another
  // day or count failed between; the same count gone well forgets it (a failure after it is said again, the set never grows for ever).
  const warned = useRef(new Set<string>())
  const said = (count: string) => {
    const key = `${count}#${date}#${what}`
    return {
      said: (e: unknown) => {
        if (warned.current.has(key)) return
        warned.current.add(key)
        if (import.meta.env?.DEV) console.warn('oś dnia pod „Zaplanuj…”: liczenie podglądu nie powiodło się', e)
      },
      well: () => void warned.current.delete(key)
    }
  }
  const target = o.beside ?? null
  const ask = useMemo<BesideAsk | null>(() => (target ? { target, max } : null), [target, max])
  const names = useMemo(() => (ready ? { rd, settings: ready.state.settings, routines, requests } : null), [ready, rd, routines, requests])
  const planned: Planned | null = useMemo(
    () =>
      ready && (startMin != null || ask)
        ? safely(() => plannedOf(ready, today, latest.current, startMin ?? 0, { group, ...(lengthMin != null ? { lengthMin } : {}), ...(ask ? { beside: ask } : {}) }), said('plan'))
        : null,
    [ready, today, what, startMin, group, lengthMin, ask]
  )
  // The gaps from now on: counted again at each point of the grid of 5 min (as the search of D659).
  const step = searchStep(now)
  const gaps = useMemo<BlockSpan[]>(() => (ready ? (safely(() => axisGaps(ready, latest.current, today, Date.now()), said('gaps')) ?? []) : []), [ready, today, what, step])
  const preview = useMemo(() => {
    const p = ready && names ? safely(() => axisPreview(ready, today, names, planned, gaps, now), said('axis')) : null
    return p ? withBesideShadows(p, planned) : null
  }, [ready, today, names, planned, gaps, now])
  const besideStart = ask && planned?.beside && !planned.beside.refused ? (planned.blocks[0]?.startMin ?? null) : null
  const ownBlock = (id: string): boolean => ready != null && ownBlockIds(ready.ctx.plan, latest.current).has(id)
  const canBeside = (id: string): boolean => {
    if (!ready) return false
    // D694: never beside a block of the sprawa itself (its task's, a block of requests with this one only – begun or not).
    if (ownBlock(id)) return false
    try {
      return plannedOf(ready, today, latest.current, startMin ?? 0, { group, ...(lengthMin != null ? { lengthMin } : {}), beside: { target: id, max } })?.beside?.refused === false
    } catch {
      return false
    }
  }
  return { failed, date, today, group, model, ready, records, startMin, lengthMin, names, planned, preview, ask, max, now, besideStart, canBeside, ownBlock }
}
