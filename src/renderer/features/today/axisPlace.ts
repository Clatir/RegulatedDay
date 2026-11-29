/**
 * Where a block of the axis of „Dziś” stands for what reads it (D642): the tile may be drawn elsewhere than the forecast puts it (a block the
 * drawing assumes ran by its plan – at its plan's place, `TimelineItem.forecastAt`). The panel's start follows the tile, its end „ok. HH:MM” the
 * forecast; a drop on a full group (D492) goes after the group's end where the forecast puts it.
 */
import { forecastPlace } from '@shared/engine/energy'
import type { TimelineItem } from '../plan/Timeline'

type Placed = Pick<TimelineItem, 'id' | 'startMin' | 'endMin' | 'forecastAt'>

/**
 * What the panel of block `id` says of its place (`BlockEditor`): `start` – where the axis draws it (UX1: the switch „po bloku” → „o godzinie”
 * leaves it where it stands), `end` – where the forecast ends it („ok. HH:MM”). Undefined – not on the axis.
 */
export function panelPlace(items: readonly Placed[], id: string): { start: number; end: number } | undefined {
  const i = items.find((x) => x.id === id)
  return i && { start: i.startMin, end: forecastPlace(i).endMin }
}

/** Where block `id` ends for a drop on its group when the group is full (D492): where the forecast ends it; null – not on the axis. */
export function forecastEndOf(items: readonly Placed[], id: string): number | null {
  const i = items.find((x) => x.id === id)
  return i ? forecastPlace(i).endMin : null
}
