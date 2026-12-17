/**
 * D1081: the palette's actions counted for the day of today and the block selected on the axis – a probe in the open palette that gives its list up
 * (`paletteActions`). The plan's questions (for „Zatwierdź plan”) are read only while the plan may still be approved – the card's own hooks, one source.
 */
import { useEffect, useMemo, useRef } from 'react'
import type { Names } from '@shared/blockName'
import { useData } from '../../store/data'
import { useDay, type DayModel } from '../../store/day'
import { useDaySelection } from '../../store/daySelection'
import { useWidget } from '../../store/widget'
import { approveShown } from '../today/morningApprove'
import { usePlanAsks, useMorningKeep, useMorningStep } from '../today/MorningPlan'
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
  // The plan is read (its questions, the files of the week) only while the boundary is not approved – then a probe of its own.
  const asking = model != null && names != null && model.state.boundary.approved == null
  const selected = useMemo(() => (selectedId != null && selectedDate != null ? { date: selectedDate, id: selectedId, model: selectedModel?.date === selectedDate ? selectedModel : null } : null), [selectedId, selectedDate, selectedModel])
  const list = useMemo(() => (names ? paletteActions({ today, model, selected, names, view, morning: null }) : []), [today, model, selected, names, view])
  return asking ? <WithMorning model={model} names={names} base={{ today, selected, view }} fallback={list} onActions={onActions} /> : <Give list={list} onActions={onActions} />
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

/** The plan's „Zatwierdź” as the card has it: the questions of the plan, what stays „bez zmian”, the step the card is on. */
function WithMorning({ model, names, base, fallback, onActions }: { model: DayModel; names: Names; base: { today: string; selected: Parameters<typeof paletteActions>[0]['selected']; view: Parameters<typeof paletteActions>[0]['view'] }; fallback: PaletteAction[]; onActions: (actions: PaletteAction[]) => void }) {
  const asks = usePlanAsks(model)
  const keep = useMorningKeep(model, names, asks)
  const { planStep } = useMorningStep(model, names)
  const shown = planStep && approveShown(model, keep)
  const morning: MorningApproval | null = shown ? { model, keep, shown } : null
  const list = useMemo(() => (morning ? paletteActions({ ...base, model, names, morning }) : fallback), [morning, base.today, base.selected, base.view, model, names, fallback])
  return <Give list={list} onActions={onActions} />
}
