/**
 * D648: „Nie licz do energii” in the window of a tile's cost – a row of its own under the numbers (the block not begun counts in no energy, the
 * lanes, the strip, the forecast and the warnings alike, until you begin it). `on` – what the window shows: the intent of a change on its way over
 * what the tile says (`TileCost` keeps it – the window steps aside for a series' question and comes back with it).
 */
export const NO_ENERGY_TEXT = 'Nie licz do energii'
/** D655: the mark on the label of a block taken as done by its plan that still counts in no energy, and its words. */
export const NO_ENERGY_MARK = '⊘'
export const NO_ENERGY_KEPT_TEXT = 'nie liczy się do energii (odbył się wg planu)'

export function NoEnergyRow({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex items-center gap-1.5 text-[12px] text-fg" data-testid="cost-pop-no-energy-row">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.currentTarget.checked)} data-testid="cost-pop-no-energy" />
      {NO_ENERGY_TEXT}
    </label>
  )
}
