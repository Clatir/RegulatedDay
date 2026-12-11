/**
 * The phone's parallel blocks in the columns (D1020–D1023, D1025; T5630–T5639): the head of a group tile „3 naraz · od–do” behind its rows („3 dni”, the rows fit), the strip beside the front block's tile
 * („3 dni”, they do not), the badge „+N” on it („Tydzień”), „Na pierwszy plan” of a block running behind – and the sheet „Równolegle z „…”” they open. The rows themselves are the grid's own tiles
 * (`BlockBox` with `row`): a tap, a hold and a drag are the tile's, so a row is no new kind of target.
 */
import { useEffect } from 'react'
import { logicalClock } from '@shared/format'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import type { TimerResult } from '@shared/api'
import { NO_GRID } from '../plan/gridDrag'
import { blockColor, blockName, type Names } from '../plan/blockView'
import { categoryStrong } from '@shared/theme'
import { useTheme } from '../../store/machine'
import { barOf, GROUP_ROW_PX, GROUP_STRIP_PX, groupHeadText, parallelSheetTitle, type PhoneGroup } from '../plan/phoneGroups'
import { ParallelSheet, type ParallelRow } from '../plan/ParallelSheet'
import { reloadData } from '../../store/data'
import { openDay, openPick, toast } from '../../store/ui'
import { blockSpan } from './weekLayout'
import { BADGE_PX, columnGroups, GROUP_SIDE_PX, ROW_FRONT_EM, rowStates, rowTop, runsBehind } from './weekGroups'
import type { WeekGroup } from './weekSelect'

/** What a tap on a block does in the columns (D462): its panel with it selected, a block outside the plan only opens its day. */
export function openBlockOf(date: string, b: Pick<HorizonBlock, 'id' | 'outsidePlan'>): void {
  if (b.outsidePlan) openDay(date)
  else openPick({ page: 'today', day: date }, { kind: 'block', id: b.id, date })
}

/** T5637 (D1025): the words when the click never reached the main process. */
export const FRONT_FAILED_TEXT = 'Nie przeniesiono na pierwszy plan – sprawdź oś.'

/** D1025: „Na pierwszy plan” – the timer's own click `front` (the bar's, D494); a refusal is said in its words; after a write the window reads the data again. True – written. */
export async function frontBlock(id: string): Promise<boolean> {
  let r: TimerResult
  try {
    r = await window.rd.timer({ a: 'front', block: id })
  } catch (e) {
    console.warn('okno: Na pierwszy plan', e)
    toast(FRONT_FAILED_TEXT, 'error')
    return false
  }
  if (!r.ok) {
    toast(r.why ?? FRONT_FAILED_TEXT, r.why ? 'info' : 'error', 8000)
    return false
  }
  await reloadData()
  return true
}

/** D1025: the text of the button inside a row (the sheet has the full words, `FRONT_TEXT`; a row is ~100 px wide). */
export const ROW_FRONT_TEXT = '↑ przód'
const ROW_FRONT_TITLE = 'Na pierwszy plan'

/** The head of a group tile behind its rows (D1020): „3 naraz · 09:00–10:30”, the tile's frame; the head and the gaps between the rows are a button that opens the sheet (never a new block under a finger). */
export function GroupHead({ group, date, lo, ppm, onOpen }: { group: PhoneGroup; date: string; lo: number; ppm: number; onOpen: () => void }) {
  const { top, height } = blockSpan(group, lo, ppm)
  return (
    <button
      type="button"
      onClick={onOpen}
      {...NO_GRID}
      data-dense=""
      title="Pokaż bloki równolegle"
      className="absolute right-px left-px overflow-hidden rounded-[3px] border border-line-strong bg-black/20 px-1.5 pt-[3px] text-left"
      style={{ top, height, touchAction: 'pan-x pan-y', WebkitTouchCallout: 'none' }}
      data-testid={`week-group-${date}-${group.front}`}
      data-group-fits="true"
      data-count={group.ids.length}
    >
      <span className="num block truncate text-[12px] leading-[14px] text-muted" data-testid={`week-group-head-${date}-${group.front}`}>
        {groupHeadText(group)}
      </span>
    </button>
  )
}

/** The mini-axis bar under a row (D1020): where the block stands in the group's time. */
export function RowBar({ member, group }: { member: Pick<HorizonBlock, 'startMin' | 'endMin'>; group: PhoneGroup }) {
  const { leftPct, widthPct } = barOf(member, group)
  return (
    <span className="pointer-events-none absolute right-1.5 bottom-[3px] left-1.5 block h-1 rounded-full bg-black/25" aria-hidden="true">
      <span className="absolute inset-y-0 rounded-full bg-fg/70" style={{ left: `${leftPct}%`, width: `${Math.max(widthPct, 4)}%` }} data-testid="week-row-bar" />
    </span>
  )
}

/** D1020: the strip beside the front block's tile when the rows do not fit – the count of the others and their segments in the group's time; a tap opens the sheet. */
export function GroupStrip({ group, date, others, names, lo, ppm, height, onOpen }: { group: PhoneGroup; date: string; others: readonly HorizonBlock[]; names: Names; lo: number; ppm: number; height: number; onOpen: () => void }) {
  const span = blockSpan(group, lo, ppm)
  const theme = useTheme()
  // A finger's area: the strip is never lower than 44 px (it may reach under its group – the column ends where it ends).
  const h = Math.min(Math.max(span.height, GROUP_ROW_PX), Math.max(GROUP_ROW_PX, height - span.top))
  const text = `${others.length} ${others.length === 1 ? 'blok' : 'bloki'} równolegle – pokaż`
  return (
    <button
      type="button"
      onClick={onOpen}
      {...NO_GRID}
      data-dense=""
      title={text}
      aria-label={text}
      data-testid={`week-group-strip-${date}-${group.front}`}
      data-count={group.ids.length}
      className="absolute z-10 overflow-hidden rounded-[3px] border border-line-strong bg-panel text-left"
      style={{ top: span.top, height: h, right: 1, width: GROUP_STRIP_PX, touchAction: 'pan-x pan-y', WebkitTouchCallout: 'none' }}
    >
      <span className="num block text-center text-[11px] leading-[16px] text-fg">+{others.length}</span>
      <span className="absolute inset-x-[5px] top-[17px] bottom-[3px] block" aria-hidden="true">
        {others.map((b) => {
          const { leftPct, widthPct } = barOf(b, group)
          return <span key={b.id} className="absolute inset-x-0 block rounded-[1px]" style={{ top: `${leftPct}%`, height: `${widthPct}%`, minHeight: 3, background: categoryStrong(blockColor(b.categoryId, names), theme) }} data-testid="week-strip-segment" data-of={b.id} />
        })}
      </span>
    </button>
  )
}

/** D1021 (T5631): „Tydzień” – „+N” in the top right corner of the front block's tile; its touch area is `phone.css`'s (`data-hit`, 44 px). The button is in a span of its own: `phone.css` makes it `position: relative`. */
export function GroupBadge({ group, date, front, lo, ppm, onOpen }: { group: PhoneGroup; date: string; front: HorizonBlock; lo: number; ppm: number; onOpen: () => void }) {
  const { top } = blockSpan(front, lo, ppm)
  const others = group.ids.length - 1
  const text = `${others} ${others === 1 ? 'blok' : 'bloki'} równolegle – pokaż`
  return (
    <span className="absolute z-10" style={{ top: top + 1, right: 1 }}>
      <button
        type="button"
        onClick={onOpen}
        {...NO_GRID}
        data-hit=""
        title={text}
        aria-label={text}
        data-testid={`week-group-badge-${date}-${group.front}`}
        data-count={group.ids.length}
        className="num block rounded-full border border-line-strong bg-bg text-center text-[10px] leading-none font-medium text-fg"
        style={{ minWidth: BADGE_PX, height: BADGE_PX, lineHeight: `${BADGE_PX - 2}px`, paddingInline: 3, touchAction: 'pan-x pan-y', WebkitTouchCallout: 'none' }}
      >
        +{others}
      </button>
    </span>
  )
}

/**
 * D1025: „Na pierwszy plan” in a row of the group tile – a block running behind: „↑ przód” as in „Dziś” (an aria-label and a title say the words) at the right end of the row's name line, beside the row's tile (a button
 * does not stand in a button). Only the name line keeps its room (`ROW_FRONT_ROOM`); the hours and the bar have the whole row. The wrapper and the button are as high as the row, the icon at its top: the touch area
 * is 44 px wide by `phone.css` (`data-row-front`) and never leaves the row. Sizes in em: they follow the text.
 */
export function RowFront({ group, index, id, date, lo, ppm }: { group: PhoneGroup; index: number; id: string; date: string; lo: number; ppm: number }) {
  return (
    <span className="absolute z-20" style={{ top: rowTop(group, index, lo, ppm), height: GROUP_ROW_PX, right: GROUP_SIDE_PX + 2, width: `${ROW_FRONT_EM}em`, fontSize: 11 }} data-testid={`week-row-front-box-${date}-${id}`}>
      <button
        type="button"
        onClick={() => void frontBlock(id)}
        {...NO_GRID}
        data-dense=""
        title={ROW_FRONT_TITLE}
        aria-label={ROW_FRONT_TITLE}
        data-testid={`week-row-front-${date}-${id}`}
        data-row-front=""
        className="relative flex h-full w-full items-start justify-center"
        style={{ touchAction: 'pan-x pan-y', WebkitTouchCallout: 'none' }}
      >
        <span className="block h-[1.4em] w-full rounded-[3px] border border-line-strong bg-bg text-center text-[1em] leading-[1.2em] font-medium whitespace-nowrap text-fg" aria-hidden="true">{ROW_FRONT_TEXT}</span>
      </button>
    </span>
  )
}

/** The sheet a strip, a badge or the bar „Teraz” opens: the group of block `id` of `date`, its rows in the order of D1023; it closes when the group is gone. */
export function WeekGroupSheet({ days, ppm, open, namesOf, today, group, behind, onClose }: { days: readonly HorizonDay[]; ppm: number; open: { date: string; id: string }; namesOf: (date: string) => Names; today: string; group: WeekGroup; behind: ReadonlySet<string>; onClose: () => void }) {
  const day = days.find((d) => d.date === open.date)
  const g = day ? columnGroups(day.blocks, ppm, true).byId.get(open.id) : undefined
  // The group is gone (its blocks moved, ended or were removed meanwhile): the sheet goes with it.
  const gone = !day || !g
  useEffect(() => {
    if (gone) onClose()
  }, [gone])
  if (!day || !g) return null
  const names = namesOf(day.date)
  const byId = new Map(day.blocks.map((b) => [b.id, b]))
  const front = byId.get(g.front)
  const states = rowStates(g, byId, day.date === today ? behind : null)
  const rows: ParallelRow[] = g.ids.flatMap((id) => {
    const b = byId.get(id)
    if (!b) return []
    const isBehind = day.date === today && runsBehind(b, behind)
    return [
      {
        id,
        name: blockName(b.named, names),
        hours: `${logicalClock(b.startMin)}–${logicalClock(b.endMin)}`,
        state: states.get(id) ?? null,
        color: blockColor(b.categoryId, names),
        running: b.state === 'running',
        // D1022: a tap – the block's panel (the sheet goes); a hold – its menu (the sheet stays under it).
        onOpen: () => {
          onClose()
          openBlockOf(day.date, b)
        },
        onMenu: (at) => group.context(day.date, id, at),
        ...(isBehind
          ? {
              onFront: () => {
                onClose()
                void frontBlock(id)
              }
            }
          : {})
      }
    ]
  })
  return <ParallelSheet title={parallelSheetTitle(blockName(front?.named ?? byId.get(g.ids[0]!)!.named, names))} rows={rows} onClose={onClose} />
}
