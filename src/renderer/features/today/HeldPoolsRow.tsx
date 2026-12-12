/**
 * The phone (D1036, T5726): a block held while the bands B+ are not on the screen (scrolled away, or the top of the day put away with them) – for the time
 * of the hold a narrow row over the axis says the four pools at the end of that block: „koniec 17:30: Głowa 35 · Emocje 81 · Bodźce 15 · Ciało 83” (a value
 * at the reserve or below in ochre – D689, `low`; each pool with its value one whole), the letters G E B C when the names do not fit. The row stands at the
 * top of the scrolled day, at its bottom when the held tile is under the top one, and never takes a touch – the hold, its menu and the grab go on as they
 * did. Bands wholly on the screen show the moment themselves (their markers) – no row. Only a view: the numbers are `courseAt` of the day's course.
 */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { courseAt, type DayCourse } from '@shared/engine/dayCourse'
import { logicalClock } from '@shared/format'
import type { Pool } from '@shared/model/categories'
import { cx } from '../../components/ui'
import { Whole } from '../../components/Whole'
import { POOLS } from '../plan/energyDraw'
import type { TimelineItem } from '../plan/Timeline'
import { axisMomentOf, useAxisCursor } from './axisCursor'
import { BAND_NAME } from './EnergyBands'

/** The height of the row – the held tile under this much of the day's top puts it at the bottom. */
export const HELD_ROW_PX = 24
/** The pools by their letters (the lanes' „G E B C”) – when the names do not fit the row. */
const BAND_LETTER: Record<Pool, string> = { head: 'G', emotions: 'E', senses: 'B', body: 'C' }

type Span = Pick<DOMRect, 'top' | 'bottom'>
export type HeldRowPlace = 'top' | 'bottom' | null

/**
 * Where the row stands (T5726): none – the bands wholly within the scrolled day (`view`); else at its top, at its bottom when the held tile reaches into
 * the top row and leaves the bottom one free. `bands` null – not drawn (the top put away).
 */
export function heldRowPlace(view: Span, bands: Span | null, tile: Span | null, rowPx = HELD_ROW_PX): HeldRowPlace {
  if (bands && bands.top >= view.top && bands.bottom <= view.bottom) return null
  const underTop = tile != null && tile.top < view.top + rowPx && tile.bottom > view.top
  const underBottom = tile != null && tile.bottom > view.bottom - rowPx && tile.top < view.bottom
  return underTop && !underBottom ? 'bottom' : 'top'
}

export function HeldPoolsRow({
  course,
  items,
  view,
  bands
}: {
  course: DayCourse
  items: readonly Pick<TimelineItem, 'id' | 'endMin' | 'title'>[]
  /** The scrolled day (`day-scroll`) – the row's screen. */
  view: RefObject<HTMLElement | null>
  /** The bands B+ (`EnergyBands` root) – null while they are not drawn. */
  bands: RefObject<HTMLElement | null>
}) {
  const at = useAxisCursor((s) => s.at)
  const moment = axisMomentOf(at, items)
  const held = moment?.held ? moment : null
  const values = held ? courseAt(course, held.minute) : null
  const key = held && values && at?.blockId != null ? `${at.blockId}@${held.minute}` : null
  const [place, setPlace] = useState<HeldRowPlace>(null)
  const [short, setShort] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  // Measured once a hold – the finger holds the day still (a move ends the hold's moment, `Timeline`: the first move of a drag – none).
  useLayoutEffect(() => {
    setShort(false)
    const box = view.current
    if (!key || !box) {
      setPlace(null)
      return
    }
    const id = key.slice(0, key.lastIndexOf('@'))
    const tile = [...box.querySelectorAll<HTMLElement>('[data-tile-id]')].find((el) => el.dataset.tileId === id) ?? null
    setPlace(heldRowPlace(box.getBoundingClientRect(), bands.current?.getBoundingClientRect() ?? null, tile?.getBoundingClientRect() ?? null))
  }, [key, view, bands])
  // The names wider than the row – the letters (measured after the names are drawn; a new hold starts with the names again).
  useLayoutEffect(() => {
    const el = row.current
    if (el && !short && el.scrollWidth > el.clientWidth + 1) setShort(true)
  })
  if (!key || !place || !values) return null
  return (
    <div
      ref={row}
      className={cx(
        'pointer-events-none absolute inset-x-0 z-30 flex items-center overflow-hidden bg-bg px-4 text-[12px] whitespace-nowrap text-muted',
        place === 'top' ? 'top-0 border-b border-line' : 'bottom-0 border-t border-line'
      )}
      style={{ height: HELD_ROW_PX }}
      data-testid="held-pools-row"
      data-place={place}
    >
      <Whole>{`koniec ${logicalClock(held!.minute)}:`}</Whole>
      {POOLS.map((p, i) => (
        <span key={p}>
          {i > 0 ? ' · ' : ' '}
          <Whole className={cx('num font-medium', values[p].low ? 'text-warn' : 'text-fg')} data-pool={p}>{`${short ? BAND_LETTER[p] : BAND_NAME[p]} ${values[p].value}`}</Whole>
        </span>
      ))}
    </div>
  )
}
