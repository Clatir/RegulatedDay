/**
 * The phone's sheet of the blocks running in parallel, opened by „+K w tle” of the folded bar line (D1024; the sheet and its rows – D1020, D1022, D1023, D1025): „Równolegle
 * z „<blok z przodu>”” – the block in front first („z przodu”), then the blocks behind as its group in the order the bar keeps them (`view.background` – the bar knows no
 * start, so no start-sorting of its own, T5623). The bar's view has only the end of a block: its hours say „do 12:00”. A tap of a row opens the block in „Dziś” (as the search
 * does – `openPick`); a block behind has „Na pierwszy plan” (the unfolded bar's `front` action – a refusal stands in the bar's line, as after its list). A hold does nothing
 * special (the block's menu needs the day's model the bar does not have, T5626). Phone only: the computer's bar has no such sheet.
 */
import { useEffect, useMemo } from 'react'
import type { WidgetView } from '@shared/widget'
import { settingsOn } from '@shared/model/settings'
import { ParallelSheet, type ParallelRow } from '../features/plan/ParallelSheet'
import { parallelSheetTitle } from '../features/plan/phoneGroups'
import { blockColor } from '../features/plan/blockView'
import { openPick } from '../store/ui'
import { useData } from '../store/data'
import { clockOf } from '../widget/Bar'

export function PhoneParallel({ view, onClose }: { view: WidgetView; onClose: () => void }) {
  const rd = useData((s) => s.rd)
  const front = view.block
  const day = view.day
  const rows = useMemo<ParallelRow[]>(() => {
    if (!front || day == null) return []
    const names = { rd, settings: settingsOn(rd.settings, day) }
    // A view without the category (made elsewhere) – the colour of the default class, as a block with an unknown category has it.
    const color = (categoryId: string | undefined) => blockColor(categoryId ?? '', names)
    const open = (id: string | undefined) => () => {
      onClose()
      if (id) openPick({ page: 'today', day }, { kind: 'block', id, date: day }, false)
    }
    const hours = (endsAt: number | null) => (endsAt == null ? '' : `do ${clockOf(endsAt)}`)
    const idle = () => undefined
    return [
      { id: front.id ?? 'front', name: front.name, hours: hours(front.endsAt), state: 'front', color: color(front.categoryId), running: true, onOpen: open(front.id), onMenu: idle },
      ...view.background
        .filter((b) => b.group)
        .map<ParallelRow>((b) => ({
          id: b.id,
          name: b.name,
          hours: hours(b.endsAt),
          state: 'background',
          color: color(b.categoryId),
          running: true,
          onOpen: open(b.id),
          onMenu: idle,
          // D1025: the unfolded bar's list does the same – the action, then the sheet (the list) folds; the refusal is the bar's `note`.
          onFront: () => {
            void window.rd.widgetAction('front', b.id)
            onClose()
          }
        }))
    ]
  }, [front, day, view.background, rd, onClose])
  // Nothing of a group left behind (it ended, another block came in front): the sheet goes and does not wait to come back with the next group.
  const alone = rows.length < 2
  useEffect(() => {
    if (alone) onClose()
  }, [alone, onClose])
  if (alone) return null
  return <ParallelSheet title={parallelSheetTitle(front!.name)} rows={rows} onClose={onClose} />
}
