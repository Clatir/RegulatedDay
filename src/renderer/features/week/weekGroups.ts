/**
 * The phone's parallel blocks in the columns of „3 dni” and „Tydzień” (D1020, D1021, D1023, D1025; T5630–T5639): which groups a column has (`phoneGroups` of its blocks, as `laneLayout`
 * lays them), how each is drawn and where its rows stand. Pure, without a DOM; the computer draws lanes as before (`DayColumn` asks only on the phone).
 */
import type { HorizonBlock } from '@shared/engine/week'
import { GROUP_GAP_PX, GROUP_HEAD_PX, GROUP_ROW_PX, GROUP_STRIP_PX, phoneGroups, type PhoneGroup, type PhoneGroups } from '../plan/phoneGroups'
import { axisY } from './weekLayout'

/** How a group is drawn: `rows` – one group tile with a row for each block („3 dni”, the rows fit); `strip` – the front block's tile and a strip beside it („3 dni”, they do not); `badge` – the front block's tile with „+N” („Tydzień”, T5631). */
export type GroupDraw = 'rows' | 'strip' | 'badge'

/** T5630: the gap between the front block's tile and the strip (the tile's own 1 px at each edge stays). */
export const STRIP_GAP_PX = 2
/** T5630: the group tile's padding above its head (the 3 of `GROUP_PAD_PX`; 2 are below, 1 px is the axis'). */
export const GROUP_TOP_PX = 3
/** T5630: the margin between a group tile's edge and its rows. */
export const GROUP_SIDE_PX = 3
/** T5631: „Tydzień” – the badge „+N” is 18 px (its touch area, 44 px, is `phone.css`'s `data-hit`). */
export const BADGE_PX = 18

/** The groups of a column's blocks (empty where the computer draws it: `phone` false). */
export function columnGroups(blocks: readonly HorizonBlock[], ppm: number, phone: boolean): PhoneGroups {
  if (!phone) return { groups: [], byId: new Map() }
  return phoneGroups(
    blocks.map((b) => ({ id: b.id, startMin: b.startMin, endMin: b.endMin, background: b.background })),
    { ppm }
  )
}

export function groupDraw(g: Pick<PhoneGroup, 'fits'>, mode: 'week' | '3days'): GroupDraw {
  return mode === 'week' ? 'badge' : g.fits ? 'rows' : 'strip'
}

/** What a row says of its block (D1023): the front block of a group „z przodu”, a block planned in the background „w tle”, another – nothing. */
export function rowState(g: Pick<PhoneGroup, 'front' | 'frontLabel'>, b: Pick<HorizonBlock, 'id' | 'background'>): 'front' | 'background' | null {
  if (b.id === g.front && g.frontLabel) return 'front'
  return b.background ? 'background' : null
}

/** The top of row `i` (0 – the front block) of a group drawn as `rows`, in pixels from the top of the column. */
export function rowTop(g: Pick<PhoneGroup, 'startMin'>, i: number, lo: number, ppm: number): number {
  return axisY(g.startMin, lo, ppm) + GROUP_TOP_PX + GROUP_HEAD_PX + i * (GROUP_ROW_PX + GROUP_GAP_PX)
}

/** The width the front block's tile loses to the strip: the strip, its gap, and the 1 px the tile keeps at its edge. */
export const STRIP_ROOM_PX = GROUP_STRIP_PX + STRIP_GAP_PX

/**
 * D1025: a block that runs behind its group – only what the horizon knows: it runs now, is not planned in the background (such a block never comes to the front, T1192) and is not the group's front by plan,
 * while that front runs too (two blocks of a group running – one is behind). The horizon does not say which of two running blocks the timer has in front (T5637); the main process refuses the other.
 */
export function runsBehind(g: Pick<PhoneGroup, 'front'>, b: Pick<HorizonBlock, 'id' | 'state' | 'background'>, front: Pick<HorizonBlock, 'state'> | undefined): boolean {
  return b.state === 'running' && !b.background && b.id !== g.front && front?.state === 'running'
}
