/**
 * Where the pointer reads the axis of „Dziś” for the bands B+ (D1031, T5715–T5717): the mouse over the axis of a computer (the minute under it, or the
 * block under it) and the finger held on a block of the phone (that block). One small store for the window – the axis writes it on a move, the bands
 * and the dashed line of the axis read it; `DayView` (the whole day) never renders for it. Only a view: nothing here changes the day.
 */
import { create } from 'zustand'
import type { TimelineItem } from '../plan/Timeline'

/**
 * What the axis says of the pointer (`Timeline.cursor.onMove`): the minute under the mouse (on the 5-min grid) and the block under it (null – an empty
 * place of the axis); `held` – a finger holds that block (the phone): its end, never the minute.
 */
export interface AxisPointer {
  minute: number
  blockId: string | null
  held?: boolean
}

/** The moment the bands show (T5716): a block under the pointer – its end where the axis draws it, with its name; an empty place – the minute. */
export interface AxisMoment {
  minute: number
  /** The block's name (the tile's title) – null: an empty place of the axis. */
  title: string | null
  held: boolean
}

export const useAxisCursor = create<{ at: AxisPointer | null }>(() => ({ at: null }))

/** A new place of the pointer – the store changes only when the place does (a move within the same 5 min renders nothing). */
export function setAxisCursor(at: AxisPointer | null): void {
  const was = useAxisCursor.getState().at
  if (was === at || (was && at && was.minute === at.minute && was.blockId === at.blockId && !!was.held === !!at.held)) return
  useAxisCursor.setState({ at })
}

/**
 * T5716: the moment of a pointer on the axis drawn from `items` – over a block (the mouse on its tile, the finger holding it) the end of the block where
 * its tile stands (the mock-up bp-2: the cursor on „Sesja NY” – „koniec o 17:30”), else the minute under the mouse; a block no longer on the axis – none.
 */
export function axisMomentOf(at: AxisPointer | null, items: readonly Pick<TimelineItem, 'id' | 'endMin' | 'title'>[]): AxisMoment | null {
  if (!at) return null
  if (at.blockId == null) return at.held ? null : { minute: at.minute, title: null, held: false }
  const item = items.find((i) => i.id === at.blockId)
  return item ? { minute: item.endMin, title: item.title, held: at.held === true } : null
}
