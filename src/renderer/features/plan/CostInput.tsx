/**
 * One pool's cost of the whole block typed in (D568, D695): a whole number in `RANGES.cost` (−100…100), „−” / „-” both taken; a refused text says why
 * under the field and the saved value comes back (the common handling of `SettingNumber`); the mouse wheel over it changes the number
 * (N8: ±1, with Shift ±10 – `SettingNumber wheel`, as in `CostNumbers`; `wheel` says how it saves: `'step'` every turn at once – the group's window with its own state, `'gesture'` once per gesture – the tile's window, T2551). The windows of a tile's cost and of a group's
 * cost put it between their „−” and „+”.
 */
import { RANGES } from '@shared/model/settings'
import { WIDE_COST_FROM, wideCostWarning } from '@shared/model/blockCosts'
import type { Costs, Pool } from '@shared/model/categories'
import { olderComputers } from '@shared/model/note'
import { useData } from '../../store/data'
import { SettingNumber, type WheelMode } from '../settings/SettingNumber'
import { POOL_NAME } from './energyDraw'

/** The field of a pool's cost: an integer in the schema's range. */
export const COST_FIELD = { kind: 'integer', range: RANGES.cost } as const

export function CostInput({ pool, value, onCommit, testId, wheel, onShown }: { pool: Pool; value: number; onCommit: (v: number) => void; testId: string; wheel: WheelMode; onShown?: (v: number | null) => void }) {
  return <SettingNumber field={{ ...COST_FIELD, label: `${POOL_NAME[pool]}: koszt bloku` }} value={value} onCommit={onCommit} className="w-[52px]" wheel={wheel} onShown={onShown} data-testid={testId} />
}

/** The text of `WideCostWarning` for these costs (null – none): the computers of the folder's view. */
export function useWideCostWarning(costs: readonly Costs[]): string | null {
  const computers = useData((s) => s.view?.computers)
  return wideCostWarning(olderComputers(computers ?? [], WIDE_COST_FROM), costs)
}

/**
 * Under costs past ±5 while a computer of an older version is in the folder (D568, T2440 – like a long note, `LONG_NOTE_FROM`): it reads
 * such a cost as none and an edit there may write the default over it (a subcategory's variants go as a whole list).
 */
export function WideCostWarning({ costs, testId }: { costs: readonly Costs[]; testId: string }) {
  const text = useWideCostWarning(costs)
  return text ? (
    <p role="note" className="text-[11px] leading-snug text-lamp" data-testid={testId}>
      {text}
    </p>
  ) : null
}
