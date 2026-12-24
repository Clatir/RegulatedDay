/**
 * D1081: the palette's actions counted for the day of today and the block selected on the axis – a probe in the open palette that gives its list up
 * (`paletteActions`). The morning's list (for „Zatwierdź plan”) is the card's own, whatever the plan's state: the command stands whenever the card's „Zatwierdź” does
 * (D1108 – also with the plan approved and a day or a sprawa still to decide).
 */
import { useEffect, useMemo, useRef } from 'react'
import type { Names } from '@shared/blockName'
import { useData } from '../../store/data'
import { useDay, type DayModel } from '../../store/day'
import { useDaySelection } from '../../store/daySelection'
import { setMorningQueue } from '../../store/ui'
import { useWidget } from '../../store/widget'
import { approveShown } from '../today/morningApprove'
import { useMorningList } from '../today/useMorningList'
import { paletteActions, type MorningApproval, type PaletteAction } from './actionList'

export function PaletteActions({ today, onActions }: { today: string; onActions: (actions: PaletteAction[]) => void }) {
  const model = useDay(today)
  const selection = useDaySelection()
  // Only one block selected has actions (two or more – none: the words name one block); another day than today's only when it is shown.
  const selectedId = selection.date != null && selection.ids.length === 1 ? selection.ids[0]! : null
  const selectedDate = selectedId != null ? selection.date : null
  const selectedModel = useDay(selectedDate ?? today)
  const view = useWidget((s) => s.view)
  const { rd, routines, requests } = useData()
  const names: Names | null = useMemo(() => (model ? { rd, settings: model.state.settings, routines, requests } : null), [rd, model, routines, requests])
  const selected = useMemo(() => (selectedId != null && selectedDate != null ? { date: selectedDate, id: selectedId, model: selectedModel?.date === selectedDate ? selectedModel : null } : null), [selectedId, selectedDate, selectedModel])
  const list = useMemo(() => (names ? paletteActions({ today, model, selected, names, view, morning: null }) : []), [today, model, selected, names, view])
  return model && names ? <WithMorning model={model} names={names} base={{ today, selected, view }} fallback={list} onActions={onActions} /> : <Give list={list} onActions={onActions} />
}

/**
 * The list given up once its rows change (the morning's questions are counted anew at every render – a new list each time would never settle); what Enter
 * runs is always the latest one's.
 */
function Give({ list, onActions }: { list: PaletteAction[]; onActions: (actions: PaletteAction[]) => void }) {
  const latest = useRef(list)
  latest.current = list
  const key = list.map((a) => [a.record.id, a.record.title, a.record.hint ?? ''].join('\u0001')).join('\u0002')
  const stable = useMemo(() => list.map((a): PaletteAction => ({ record: a.record, run: () => latest.current.find((x) => x.record.id === a.record.id)?.run() })), [key])
  useEffect(() => onActions(stable), [stable, onActions])
  return null
}

/** The morning's „Zatwierdź” as the card has it: its list with the answers chosen there (`useMorningList` – one source). */
function WithMorning({ model, names, base, fallback, onActions }: { model: DayModel; names: Names; base: { today: string; selected: Parameters<typeof paletteActions>[0]['selected']; view: Parameters<typeof paletteActions>[0]['view'] }; fallback: PaletteAction[]; onActions: (actions: PaletteAction[]) => void }) {
  const morningList = useMorningList(model, names)
  const queue = morningList.queueGo((r) => r.saved && r.made && setMorningQueue(model.date, null))
  const shown = approveShown(model, morningList.write) || queue != null
  const morning: MorningApproval | null = shown ? { model, names, write: morningList.write, queue, shown } : null
  const list = useMemo(() => (morning ? paletteActions({ ...base, model, names, morning }) : fallback), [morning, base.today, base.selected, base.view, model, names, fallback])
  return <Give list={list} onActions={onActions} />
}
