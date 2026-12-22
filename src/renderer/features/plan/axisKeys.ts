/**
 * D1011 (UX-PC-17): the axis of „Dziś” as one stop of Tab and the arrows between its blocks. Pure: which tile of the axis is the stop (roving tabindex – 0 for it, -1 for the rest),
 * where ↑ / ↓ go, which key presses are the axis' own. Ctrl, Alt, Shift (it extends the selection, `useSelection`) and Meta keep their meaning; Home stays „back to today”.
 */

/** What the rules read of a tile. */
export interface AxisKeyItem {
  id: string
  startMin: number
  endMin: number
  /** Passed, parked or cancelled – not the block of „now”. */
  dim?: boolean
}

/** The ids in the order of the axis: by the start, an equal start by the end, then as listed. */
export function axisOrder(items: readonly AxisKeyItem[]): string[] {
  return items
    .map((i, at) => ({ i, at }))
    .sort((a, b) => a.i.startMin - b.i.startMin || a.i.endMin - b.i.endMin || a.at - b.at)
    .map((x) => x.i.id)
}

/**
 * The tile with the tabindex 0: the selected one, else the one with the focus in it (`focused` – 1.61.0-DW.3: Esc clears the selection, the focus stays on the tile and
 * Tab goes on to its cost, not to the block of „now”), else the one running now, else the first from now, else the first. `nowMin` – the logical minute of now (null –
 * another day: no „now”).
 */
export function tabStopOf(items: readonly AxisKeyItem[], selected: string | null, nowMin: number | null, focused: string | null = null): string | null {
  if (items.length === 0) return null
  for (const id of [selected, focused]) if (id != null && items.some((i) => i.id === id)) return id
  const ordered = axisOrder(items)
  const byId = new Map(items.map((i) => [i.id, i]))
  const live = ordered.map((id) => byId.get(id)!).filter((i) => !i.dim)
  if (nowMin != null) {
    const running = live.find((i) => i.startMin <= nowMin && nowMin < i.endMin)
    if (running) return running.id
    const next = live.find((i) => i.endMin > nowMin)
    if (next) return next.id
  }
  return ordered[0] ?? null
}

/** The tile an arrow of `step` (−1 up, 1 down) goes to from `from`; null – there is none (the ends of the axis, a tile that is not on it). */
export function arrowTarget(items: readonly AxisKeyItem[], from: string, step: -1 | 1): string | null {
  const ordered = axisOrder(items)
  const at = ordered.indexOf(from)
  return at < 0 ? null : (ordered[at + step] ?? null)
}

/** −1 / 1 for a bare ↑ / ↓; 0 for any other key press (also these with a modifier – they are the shortcuts of the selection and the window). */
export function axisKeyStep(e: { key: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }): -1 | 0 | 1 {
  if (e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return 0
  return e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
}
