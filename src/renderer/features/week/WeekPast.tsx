/**
 * D1114 in the columns of „Tydzień” and „3 dni”: the edges of a block gone by (on a computer, under the pointer – the phone's tap opens the day, where the
 * block has its handles) and the gaps „co tu było?”. The rules, the card and the line with „Cofnij” are those of „Dziś” (`pastEdit.tsx`); here only the
 * gesture of an edge in a column and what a column has room to say.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import type { HoursAsk, PastHours } from '@shared/engine/pastFix'
import type { HorizonBlock } from '@shared/engine/week'
import { GAP_QUESTION, hoursText, pastText } from '@shared/pastText'
import { cx } from '../../components/ui'
import { dragStarted } from '../plan/gridCreate'
import { draggedEnd, draggedTopStart, EdgeGrip, type DragEdge } from '../plan/Timeline'
import { axisY } from './weekLayout'

/** The hours dropped stay drawn this long at most, should the day never show them. */
const HOLD_MS = 4000
/** Nearer to an end of the column than this, the hint stands on the other side of the edge. */
const HINT_ROOM_PX = 48
/** Up to this height a gap has room for its question only (its hours are in its hint). */
const GAP_TWO_LINES_PX = 30
/** Lower than this – no words at all, the dashed frame with its hint. */
const GAP_WORDS_PX = 14

interface EdgeHold {
  id: string
  edge: DragEdge
  pointer: number
  /** Where it was pressed, from the top of its column – the column may scroll under the pointer. */
  y0: number
  from: PastHours
  at: PastHours
  moved: boolean
  dropped: boolean
}

export interface WeekEdges {
  /** The edges of a block's tile; null – it has none. */
  of: (b: HorizonBlock) => ReactNode
  /** The block as its held edge has it. */
  shown: (b: HorizonBlock) => HorizonBlock
  /** The hours an edge would give – null when none is held. */
  held: { id: string; edge: DragEdge; hours: PastHours } | null
}

const columnTop = (el: Element): number => el.closest('[data-week-col]')?.getBoundingClientRect().top ?? 0

/** The edges of the blocks gone by of one column. `onHours` – the change asked for (false – not made: the tile goes back at once). */
export function useWeekEdges({ blocks, ppm, off, onHours }: { blocks: readonly HorizonBlock[]; ppm: number; off: boolean; onHours: (id: string, hours: HoursAsk) => Promise<boolean> }): WeekEdges {
  const [hold, setHold] = useState<EdgeHold | null>(null)
  const ref = useRef<EdgeHold | null>(null)
  const put = (next: EdgeHold | null) => {
    ref.current = next
    setHold(next)
  }
  // The release of a drag (one Esc ended too) ends in a click on the tile under it: it opens nothing.
  const swallow = useRef(false)
  const block = hold ? blocks.find((b) => b.id === hold.id) : undefined
  // Dropped: drawn where it was let go until the day says so itself (or says something else).
  const settled = hold?.dropped === true && (!block?.past || block.past.startMin !== hold.from.startMin || block.past.endMin !== hold.from.endMin)
  useEffect(() => {
    if (settled) put(null)
  }, [settled])
  const dropped = hold?.dropped === true
  useEffect(() => {
    if (!dropped) return
    const t = setTimeout(() => put(null), HOLD_MS)
    return () => clearTimeout(t)
  }, [dropped])
  const dragging = hold?.moved === true && !dropped
  useEffect(() => {
    if (!dragging) return
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      swallow.current = true
      put(null)
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [dragging])
  const handlers = (b: HorizonBlock, edge: DragEdge) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return
      // Neither the grab of the tile nor a new block's range of the column.
      e.stopPropagation()
      swallow.current = false
      e.currentTarget.setPointerCapture(e.pointerId)
      const from = { startMin: b.past!.startMin, endMin: b.past!.endMin }
      put({ id: b.id, edge, pointer: e.pointerId, y0: e.clientY - columnTop(e.currentTarget), from, at: from, moved: false, dropped: false })
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      const h = ref.current
      if (!h || h.dropped || h.pointer !== e.pointerId || !b.past) return
      if (e.buttons === 0) return put(null)
      const dy = e.clientY - columnTop(e.currentTarget) - h.y0
      if (!h.moved && !dragStarted(0, dy, 'y')) return
      const p = b.past
      const at =
        edge === 'top'
          ? { startMin: draggedTopStart(h.from.startMin, h.from.endMin, dy, ppm, { minStartMin: p.earliestStart, maxStartMin: p.latestStart }), endMin: h.from.endMin }
          : { startMin: h.from.startMin, endMin: draggedEnd(h.from.startMin, h.from.endMin, dy, { minEndMin: p.earliestEnd, maxEndMin: p.latestEnd }, ppm) }
      if (!h.moved || at.startMin !== h.at.startMin || at.endMin !== h.at.endMin) put({ ...h, at, moved: true })
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
      const h = ref.current
      if (!h || h.dropped || h.pointer !== e.pointerId) return
      swallow.current = h.moved
      if (!h.moved || (h.at.startMin === h.from.startMin && h.at.endMin === h.from.endMin)) return put(null)
      const next = { ...h, dropped: true }
      put(next)
      void onHours(h.id, edge === 'top' ? { startMin: h.at.startMin } : { endMin: h.at.endMin }).then((ok) => {
        if (!ok && ref.current === next) put(null)
      })
    },
    onPointerCancel: () => {
      if (ref.current && !ref.current.dropped) put(null)
    },
    onClick: (e: { stopPropagation: () => void }) => {
      if (swallow.current) e.stopPropagation()
      swallow.current = false
    }
  })
  return {
    of: (b) => {
      const p = b.past
      if (off || !p) return null
      const edgeOf = (edge: DragEdge) => (
        <span
          key={edge}
          data-edge={edge}
          data-testid={`week-edge-${edge}-${b.id}`}
          className={cx('absolute inset-x-0 z-30 h-[5px] cursor-ns-resize hover:bg-fg/25', edge === 'top' ? 'top-0' : 'bottom-0')}
          {...handlers(b, edge)}
        >
          <EdgeGrip edge={edge} held={hold?.id === b.id && hold.edge === edge} />
        </span>
      )
      return (
        <>
          {p.start && edgeOf('top')}
          {edgeOf('end')}
        </>
      )
    },
    shown: (b) => (hold?.moved && hold.id === b.id ? { ...b, ...hold.at } : b),
    held: dragging && block ? { id: hold.id, edge: hold.edge, hours: hold.at } : null
  }
}

/** What a held edge gives, beside it: the block with its hours, the plan's and what it lies on. */
export function WeekEdgeHint({ held, title, notes, lo, ppm, height }: { held: NonNullable<WeekEdges['held']>; title: string; notes: readonly string[]; lo: number; ppm: number; height: number }) {
  const y = axisY(held.edge === 'top' ? held.hours.startMin : held.hours.endMin, lo, ppm)
  const above = held.edge === 'top' ? y > HINT_ROOM_PX : y > height - HINT_ROOM_PX
  return (
    <div
      className={cx('tabular-nums pointer-events-none absolute right-0 left-0 z-40 rounded-[3px] border border-line-strong bg-panel px-1 py-0.5 text-[11px] leading-[14px] text-fg', above ? '-translate-y-full' : '')}
      style={{ top: above ? y - 3 : y + 3 }}
      data-testid="week-edge-hint"
    >
      <span className="block font-medium">{pastText(title, held.hours)}</span>
      {notes.map((n) => (
        <span key={n} className="block text-muted">
          {n}
        </span>
      ))}
    </div>
  )
}

/** A gap gone by in a column: dashed and quiet. A click asks (told from a new block's range by the column itself), so does Enter. */
export function WeekGap({ gap, date, lo, ppm, onAsk }: { gap: PastHours; date: string; lo: number; ppm: number; onAsk: (at: Element) => void }) {
  const height = Math.round((gap.endMin - gap.startMin) * ppm * 10) / 10 - 1
  const words = `${hoursText(gap)} · ${GAP_QUESTION}`
  return (
    <button
      type="button"
      data-dense=""
      data-gap={gap.startMin}
      data-gap-end={gap.endMin}
      data-testid={`week-gap-${date}-${gap.startMin}`}
      aria-label={words}
      title={words}
      className={cx('absolute right-px left-px overflow-hidden rounded-[5px] border border-dashed border-line-strong px-1 text-left text-[10.5px] leading-[13px] text-muted hover:bg-hover hover:text-fg', height < GAP_TWO_LINES_PX ? 'flex items-center' : 'flex items-start')}
      style={{ top: axisY(gap.startMin, lo, ppm), height }}
      onClick={(e) => {
        if (e.detail > 0) return
        e.stopPropagation()
        onAsk(e.currentTarget)
      }}
    >
      {height >= GAP_WORDS_PX && (
        <span className="flex min-w-0 flex-wrap gap-x-1 overflow-hidden" style={{ maxHeight: height < GAP_TWO_LINES_PX ? 13 : 26 }}>
          <span className="whitespace-nowrap">{GAP_QUESTION}</span>
          <span className="num">{hoursText(gap)}</span>
        </span>
      )}
    </button>
  )
}
