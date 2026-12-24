/** The words of a correction of the past (D1114) – the same on the axis, in the columns of „Tydzień” and „3 dni”, in the panel and on the phone. */
import type { PastHours } from './engine/pastFix'
import { logicalClock } from './format'

export const GAP_QUESTION = 'co tu było?'
export const GAP_TITLE = 'Co tu było?'
export const FREE_LABEL = 'Wolne'
export const OTHER_LABEL = 'Inne ▸'
export const STARTED_LABEL = 'Zaczął się'
export const ENDED_LABEL = 'Skończył się'
export const NOT_HAPPENED_LABEL = 'Nie odbył się'
export const SOMETHING_ELSE_LABEL = 'Coś innego ▸'
export const PAST_DONE_LABEL = 'Gotowe'
/** Said by „Dodano …” of a block put in at hours gone by. */
export const ADDED_DONE_TEXT = 'Dodano blok – odbyty'

export const hoursText = (h: PastHours): string => `${logicalClock(h.startMin)}–${logicalClock(h.endMin)}`
/** „Analiza 09:20–10:35”. */
export const pastText = (name: string, h: PastHours): string => `${name} ${hoursText(h)}`
/** Under the hours it ran at: „plan 09:00–10:30”. */
export const planText = (h: PastHours): string => `plan ${hoursText(h)}`

/** „nakłada się na „Poczta””, „nakłada się na „Poczta” i 2 inne”; null – on nothing. Said, never refused (D72). */
export function overlapText(names: readonly string[]): string | null {
  if (!names.length) return null
  const more = names.length - 1
  return `nakłada się na „${names[0]}”${more > 0 ? ` i ${more} ${more === 1 ? 'inny' : more < 5 ? 'inne' : 'innych'}` : ''}`
}

interface Tile extends PastHours {
  id: string
  title: string
  background?: boolean
}

/**
 * The blocks in front the new hours of a block lie on, that its hours before did not (blocks beside each other in a group, a run a request cut – they
 * stood so already). A block behind takes no place.
 */
export function newOverlaps(tiles: readonly Tile[], id: string, now: PastHours, was: PastHours | null): string[] {
  if (tiles.find((t) => t.id === id)?.background) return []
  const on = (t: Tile, h: PastHours) => t.startMin < h.endMin && t.endMin > h.startMin
  return tiles.filter((t) => t.id !== id && !t.background && on(t, now) && !(was && on(t, was))).map((t) => t.title)
}
