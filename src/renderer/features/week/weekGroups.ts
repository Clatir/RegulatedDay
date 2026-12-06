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

/**
 * D1023, D1025 (T5637): the words of a group's rows. Today (`behind` given – the ids behind by the timer): a block behind says „w tle” (never „z przodu”), and „z przodu” is the one the timer has in
 * front while the group runs (the running block that is neither behind nor planned in the background); nothing behind – the group does not run in parts, the plan's words (`rowState`). Another day – `behind` null: the plan's.
 */
export function rowStates(g: Pick<PhoneGroup, 'ids' | 'front' | 'frontLabel'>, blocks: ReadonlyMap<string, Pick<HorizonBlock, 'id' | 'state' | 'background'>>, behind: ReadonlySet<string> | null): Map<string, 'front' | 'background' | null> {
  const out = new Map<string, 'front' | 'background' | null>()
  const timer = behind != null && g.ids.some((id) => behind.has(id))
  const inFront = timer ? g.ids.find((id) => !behind.has(id) && blocks.get(id)?.state === 'running' && !blocks.get(id)?.background) : undefined
  for (const id of g.ids) {
    const b = blocks.get(id)
    if (!b) continue
    out.set(id, timer ? (behind.has(id) ? 'background' : id === inFront ? 'front' : b.background ? 'background' : null) : rowState(g, b))
  }
  return out
}

/** The top of row `i` (0 – the front block) of a group drawn as `rows`, in pixels from the top of the column. */
export function rowTop(g: Pick<PhoneGroup, 'startMin'>, i: number, lo: number, ppm: number): number {
  return axisY(g.startMin, lo, ppm) + GROUP_TOP_PX + GROUP_HEAD_PX + i * (GROUP_ROW_PX + GROUP_GAP_PX)
}

/** The room the name line of a row keeps at its right for the icon „↑” (T5636): the button's width in em (it scales with the text) and its gap – the hours and the bar keep the whole row. */
export const ROW_FRONT_EM = 1.6
export const ROW_FRONT_ROOM = `calc(${ROW_FRONT_EM}em + 4px)`

/** The width the front block's tile loses to the strip: the strip, its gap, and the 1 px the tile keeps at its edge. */
export const STRIP_ROOM_PX = GROUP_STRIP_PX + STRIP_GAP_PX

/**
 * D1025 (T5637): a block that runs behind its group – by the timer, not the plan: `behind` are the ids of the widget view's `background` entries with `group` (the bar's „+K w tle” and „Na pierwszy plan”,
 * D494); the block started last is in front, the earlier ones go behind (T1194), so the plan's order says nothing. Today's column only (the caller).
 */
export function runsBehind(b: Pick<HorizonBlock, 'id'>, behind: ReadonlySet<string>): boolean {
  return behind.has(b.id)
}

/** The ids behind a group as one string (a stable value for a store's selector – the view is sent every 15 s), and the set it makes. */
export const behindKeyOf = (background: ReadonlyArray<{ id: string; group?: boolean }> | undefined): string => (background ?? []).filter((b) => b.group).map((b) => b.id).join('\n')
export const behindSetOf = (key: string): ReadonlySet<string> => new Set(key ? key.split('\n') : [])
