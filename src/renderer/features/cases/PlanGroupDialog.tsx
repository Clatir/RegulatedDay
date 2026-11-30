/**
 * „Zaplanuj…” of a selection of sprawy (D530): the window „Od której?” – the day (by default today) and the hour, proposed as the beginning of
 * the nearest free place of that day from now that takes the whole group (`groupFreeStart`). Enter in the hour, or „Zaplanuj”, puts the sprawy
 * on the axis one after another from it (`planGroupOnAxis`, each as „Zaplanuj” of one sprawa, pushing apart as D367 says) with the line
 * „Zaplanowano 3 · najniższa energia 52 → 44 · Cofnij”; Esc closes. The fields are those of „Zaplanuj” of one sprawa (`DateField`, `TimeField`):
 * a text typed is taken when the field is left – by Enter or by the press on „Zaplanuj” – and the plan waits for the day it names (read when
 * the day is taken), never lost and never on the day before; an hour typed stays when the day changes (only the proposal follows the day).
 * Under the fields (D659) up to three places of the next 7 days where the whole group fits one after another (`useGapSlots`) – a click puts
 * the day and the hour into the fields, as typed; under them (D658, D694) the mini-„Dziś” of the day (`PlanAxis`): the shadows of the sprawy one after
 * another from the hour, the blocks they push apart moved – the count of „Zaplanuj” (`planningOfGroup`); a click on a gap puts its hour in, a click
 * on a block opens its menu – „Godzina tutaj” or „Równolegle z „…”” (`beside`: the sprawy beside that block as blocks dropped onto it – D492: up to
 * „Najwięcej bloków naraz” together, the rest one after another right after the group with the note; typing an hour, a day or a click on a gap lets the block go).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CaseItem } from '@shared/engine/cases'
import { groupCount } from '@shared/groupText'
import { logicalMinuteOf } from '@shared/time/day'
import { DateField, TimeField } from '../../components/fields'
import { Dialog } from '../../components/Dialog'
import { useBusy } from '../../lib/busy'
import { useNow } from '../../lib/clock'
import { toast } from '../../store/ui'
import { SKIP } from '@shared/engine/casesGroup'
import { PARALLEL_SAME_TEXT } from '@shared/engine/parallel'
import { useDayCount } from '../../store/day'
import type { GroupView } from '../../store/groupLine'
import { CASE_VERB, showCasesLine } from './groupActions'
import { GapSlotButtons } from './GapSlotButtons'
import { PlanAxis } from './PlanAxis'
import { besideGroupSuffix, ownBlockIds, partnerNameOf } from './besideText'
import { usePlanAxis } from './usePlanAxis'
import { AXIS_COUNTING_TEXT, AXIS_UNREADABLE_TEXT } from './planPreview'
import { useGapSlots } from './gapSlots'
import { groupFreeStart, planGroupOnAxis, plannableOf } from './groupPlan'

export function PlanGroupDialog({ items, today, view, onClose }: { items: readonly CaseItem[]; today: string; view: GroupView; onClose: () => void }) {
  const now = useNow(60_000)
  const [date, setDate] = useState(today)
  // The hour typed; null – the proposal (it follows the day and the group, until an hour is typed).
  const [start, setStart] = useState<number | null>(null)
  // „Zaplanuj” asked: done as soon as the day is read (a day typed a moment ago is being read).
  const [asked, setAsked] = useState(false)
  const [busy, run] = useBusy()
  const { model, failed } = useDayCount(date)
  const plan = plannableOf(items)
  const records = plan.map((x) => x.record)
  const slots = useGapSlots(records, today)
  // Counted again only when the day, the sprawy or the clock change (the day without their own blocks may be counted for it – T3077).
  const what = records.map((r) => [r.id, r.kind, r.estimateMin, r.day, r.block].join(':')).join('|')
  // T3078: no proposal on a day that cannot be read now, nor on the memory of an earlier read (`useDayCount` gives no model then).
  const proposed = useMemo(() => (model && model.date === date && !failed ? groupFreeStart(model, today, { isToday: date === today, nowMin: logicalMinuteOf(date, now), wakeMin: model.ctx.wakeMin }, items) : null), [model, failed, date, today, now, what])
  // D694: the block chosen for „Równolegle z „…””; null – none (the hour of the fields counts).
  const [beside, setBeside] = useState<string | null>(null)
  const planAt = start ?? proposed
  const axis = usePlanAxis({ model, failed, date, today, records, startMin: planAt, group: true, beside })
  // Beside a block the field shows where the first of the sprawy stands there.
  const at = axis.besideStart ?? planAt
  const pickStart = (m: number) => (setBeside(null), setStart(m))
  // The hour field refused its text on this Enter: the plan is not asked for.
  const refused = useRef(false)
  const canPlan = plan.length > 0 && !busy
  // What the plan asked for is read at the moment it is done (the day may be read later than the click – the sprawy and the block chosen change meanwhile).
  const latest = useRef({ items, records, axis, view, today, onClose })
  latest.current = { items, records, axis, view, today, onClose }
  useEffect(() => {
    if (!asked) return
    if (!canPlan) return setAsked(false)
    // T3078: a day that cannot be read now – the click waits for nothing (the axis says why); a later read never plans by itself.
    if (failed) return setAsked(false)
    if (!model || model.date !== date || (at == null && !beside)) return
    setAsked(false)
    void run(async () => {
      const { items, records, axis, view, today, onClose } = latest.current
      const res = await planGroupOnAxis(model, today, items, at ?? 0, false, axis.ask ?? undefined)
      // D698: beside a block the count line says where they stand – „Zaplanowano 3 sprawy: 2 równolegle z „Y”, 1 po „Y” – Najwyżej 2 bloki naraz · Cofnij”; every one of them beside it
      // already (nothing written, and no other reason to leave any out): „Już razem – bez zmian”.
      if (res.saved && axis.ask && !res.beside && res.skipped.length > 0 && res.skipped.every((s) => s.reason === SKIP.same)) toast(PARALLEL_SAME_TEXT)
      else {
        // Never the sprawa itself is named: its own blocks (the ones it plans – done ones are left out) are not partners.
        const own = ownBlockIds(model.ctx.plan, records)
        showCasesLine(view, CASE_VERB.planned, res, res.energy, besideGroupSuffix(res.beside, partnerNameOf(model.ctx.plan, axis.names, { root: res.beside?.root, target: axis.ask?.target, own }), axis.max))
      }
      if (res.saved) onClose()
    })
  }, [asked, canPlan, failed, model, date, at, beside])
  return (
    <Dialog
      title="Od której?"
      onClose={onClose}
      data-testid="plan-group"
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Anuluj
          </button>
          {/* T3078: off with its reason on a day that cannot be read now; a day not read yet keeps it on (D530: the plan waits for the read) – said. */}
          <button
            type="button"
            className="btn btn-accent"
            disabled={!canPlan || failed}
            title={failed ? AXIS_UNREADABLE_TEXT : !model || model.date !== date ? AXIS_COUNTING_TEXT : undefined}
            onClick={() => setAsked(true)}
            data-testid="plan-group-save"
          >
            Zaplanuj
          </button>
        </>
      }
    >
      <p className="text-[12.5px] text-muted">
        {groupCount(plan.length, 'case')} jedna za drugą, w kolejności listy – każda jak „Zaplanuj” jednej sprawy.
        {plan.length < items.length ? ' Zrobione zostają poza osią.' : ''}
      </p>
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <span className="text-muted">Dzień</span>
        <DateField value={date} today={today} onCommit={(d) => (setDate(d), setBeside(null))} shellClassName="w-[130px]" aria-label="Dzień" data-testid="plan-group-date" />
        <span className="text-muted">od</span>
        {/* Enter leaves the field (taking the hour) and asks for the plan – on the same conditions as the button, and not after a refusal. */}
        <span
          onKeyDownCapture={(e) => {
            if (e.key === 'Enter') refused.current = false
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !refused.current && canPlan && !failed) setAsked(true)
          }}
        >
          <TimeField value={at} onCommit={pickStart} commitSame onReject={() => void (refused.current = true)} shellClassName="w-[76px]" aria-label="Początek" data-testid="plan-group-start" />
        </span>
      </div>
      <GapSlotButtons
        found={slots}
        today={today}
        chosen={{ date, startMin: start }}
        onPick={(s) => {
          setDate(s.date)
          setStart(s.startMin)
          setBeside(null)
        }}
      />
      <PlanAxis state={axis} slots={slots} onPick={pickStart} onBeside={setBeside} />
    </Dialog>
  )
}
