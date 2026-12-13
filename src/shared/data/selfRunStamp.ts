/**
 * T6040: the instant a day's block's own „Zaczyna się sam” / „Kończy się sam” changed, stamped on the block (`autoEndSetAt`, ms) – an end by the plan
 * switched on after the block began is then never before it (`auto.ts` `late`). `recordEdit` stamps every edit of a day's file with it: the window, the
 * phone (the same window and data layer), group changes and the app's own edits. Pure.
 */

/** The block's field the instant goes to. */
export const SELF_SET_AT = 'autoEndSetAt'

type Raw = Record<string, unknown>

const isPlain = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
/** As the block reads it (`selfRunFrom`): true / false, anything else – none. */
const selfOf = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null)

/**
 * The day's file `after` with the instant `now` on every block of `before` (the same id) whose own „Zaczyna się sam” or „Kończy się sam” it
 * changes; a new block, or one changed otherwise – as it is. The same object when there is none.
 */
export function stampSelfRun(before: Raw, after: Raw, now: number): Raw {
  if (!Array.isArray(before.blocks) || !Array.isArray(after.blocks)) return after
  const was = new Map(before.blocks.filter(isPlain).map((b) => [b.id, b]))
  let changed = false
  const blocks = after.blocks.map((b) => {
    const w = isPlain(b) && typeof b.id === 'string' ? was.get(b.id) : undefined
    if (!w || !isPlain(b) || (selfOf(w.autoStart) === selfOf(b.autoStart) && selfOf(w.autoEnd) === selfOf(b.autoEnd))) return b
    changed = true
    return { ...b, [SELF_SET_AT]: now }
  })
  return changed ? { ...after, blocks } : after
}
