/**
 * The cost of a tall tile on the phone's „Dziś” (D973, D957): four small bars in the colours of the pools (G · E · B · C) instead of the numbers „3 · 3 · 3 · 3” – a bar
 * is the taller the higher the pool's cost (3 px at 0 up to 14 px from about 9); a regeneration (a negative cost) is a hollow bar. The tile puts it in its bottom right
 * corner (`className`); the numbers are its name (`title`, `aria-label`) and the panel of the block. It only says – a tap on it is the tap of the tile. D656, D661: the
 * marks „zmieniony” and „nie liczy się do energii” stay before the bars.
 */
import { costNumber, type TileCost as TileCostInfo } from '@shared/model/blockCosts'
import { POOLS as POOL_ORDER } from '@shared/model/categories'
import { cx } from '../../components/ui'
import { NoEnergyIcon } from './NoEnergyIcon'
import { poolColor } from './energyDraw'
import { NO_GRID } from './gridDrag'
import { NO_ENERGY_KEPT_TEXT } from './NoEnergyRow'
import { CHANGED_MARK, costTitle, NO_ENERGY_TEXT, noEnergyMarked, ROOM_MARK_PX, ROOM_NO_ENERGY_PX } from './TileCost'
import { useTheme } from '../../store/machine'

/** The bars' room beside a tile's text: 4 × 4 px + 3 × 2 px and the corner's offset. */
export const BARS_ROOM_PX = 28
/** The bars' room with the marks drawn before them (`changed` – „zmieniony”, `noEnergy` – „nie liczy się”), as `costRoom` counts them for the numbers (D996, T5446). */
export const barsRoom = (changed = false, noEnergy = false): number => BARS_ROOM_PX + (changed ? ROOM_MARK_PX : 0) + (noEnergy ? ROOM_NO_ENERGY_PX : 0)
/** T5649: of that room the bars themselves take this much less (6 px are the name's air) – a tile narrower than the bars says no cost. */
export const BARS_EDGE_PX = 6
const BAR_MIN_PX = 3
const BAR_MAX_PX = 14

/** The height of the bar of a pool's cost `v` (D973: 0 → 3 px, 3 → about 7, 9 and more → 14). */
export const barHeight = (v: number): number => Math.min(BAR_MAX_PX, Math.round(BAR_MIN_PX + Math.abs(v) * ((BAR_MAX_PX - BAR_MIN_PX) / 9)))

export function TileCostBars({ cost, testId, className, changed }: { cost: TileCostInfo; testId: string; className?: string; changed?: string }) {
  const theme = useTheme()
  const noEnergy = noEnergyMarked(cost)
  const words = [costTitle(cost, false), ...(changed ? [changed] : []), ...(noEnergy ? [cost.noEnergyKept ? NO_ENERGY_KEPT_TEXT : NO_ENERGY_TEXT] : [])].join(' · ')
  return (
    <span {...NO_GRID} role="img" aria-label={words} title={words} data-testid={testId} data-place="bars" className={cx('pointer-events-none inline-flex items-end gap-0.5 leading-none', className)}>
      {noEnergy && (
        <span className="mr-0.5 self-center text-muted" data-testid={`${testId}-no-energy`}>
          <NoEnergyIcon />
        </span>
      )}
      {changed && (
        <span className="mr-0.5 self-center text-[11px] text-lamp" data-testid={`${testId}-changed`}>
          {CHANGED_MARK}
        </span>
      )}
      {POOL_ORDER.map((p) => {
        const v = cost.costs[p]
        return <span key={p} className="w-1 rounded-[1px]" style={{ height: barHeight(v), ...(v < 0 ? { border: `1px solid ${poolColor(p, theme)}` } : { background: poolColor(p, theme) }) }} data-pool={p} data-value={costNumber(v)} />
      })}
    </span>
  )
}
