/**
 * „Sztywna oś” in „Dziś” (D708): the lines of what the app no longer does by itself – each only on a click.
 * - p. 1: a block running into the next one – „Nachodzi na „X” · Przesuń resztę o N min” (today): the rigid „Przesuń resztę dnia o…” (D672) from
 *   that block by those minutes, with its own line and „Cofnij” (`runBlockGroup`).
 * - p. 5, D711, D712: a regeneration after a block – „Regeneracja po „X” (N min) · Wstaw” (today and later, the nearest one): an ordinary block of
 *   Regeneracja put in as any insertion (the blocks it moves later written with it, D367), the line „Wstawiono regenerację po „X” · Cofnij”.
 */
import { useMemo, useState } from 'react'
import { cx } from '../../components/ui'
import { putBlock } from '@shared/data/dayEdits'
import { plannedSpan } from '@shared/engine/blocks'
import { assumedSpansOf } from '@shared/engine/groupEdit'
import { bufferProposals, insertedBuffer, type BufferProposal } from '@shared/engine/context'
import { pushedText } from '@shared/engine/pushApart'
import { BUFFER_INSERT_LABEL, bufferProposalText, overrunAction, overrunActionShort, overrunOf, overrunText } from '@shared/engine/rigid'
import type { PlanBlock } from '@shared/model/plan'
import type { RawRecord } from '@shared/api'
import { useCompact } from '../../components/compact'
import { isSaved, useData } from '../../store/data'
import type { DayModel } from '../../store/day'
import { showGroupLine } from '../../store/groupLine'
import { runBlockGroup } from '../plan/groupRun'
import { pushDayBlocks, undoEditAnswer, type PushedStart } from './dayActions'

/** The line after „Wstaw” (D708 p. 5, D712): „Wstawiono regenerację po „Analiza””, with the blocks it moved. */
export const bufferInsertedText = (name: string, moved: number): string => `Wstawiono regenerację po „${name}”${moved ? ` · ${pushedText(moved).replace(/^P/, 'p')}` : ''}`

/**
 * The proposals in the order the line asks them (D708 p. 5): the nearest first – after the block that ends first where the axis shows it (today the
 * forecast, a block over at its end; another day – its plan), then the file's order; the line says the first one „Wstaw” has room for (T3383).
 */
export function proposalsByEnd(model: DayModel, proposals: readonly BufferProposal[], isToday: boolean): BufferProposal[] {
  const st = model.state
  const placed = isToday ? new Map(st.forecast.map((p) => [p.block.id, p.to])) : null
  const byId = new Map(st.blocks.map((b) => [b.id, b]))
  const endOf = (id: string): number => {
    const shown = placed?.get(id) ?? (isToday ? st.facts.blocks.get(id)?.endedAt : null)
    if (shown != null) return shown
    const info = byId.get(id)
    return (info ? plannedSpan(info, byId)?.end : null) ?? Number.POSITIVE_INFINITY
  }
  return proposals.map((p, k) => ({ p, k, end: endOf(p.source) })).sort((x, y) => x.end - y.end || x.k - y.k).map((x) => x.p)
}

/**
 * „Wstaw” of the buffer after `source` (D708 p. 5): the buffer and the blocks it moves later in one edit of the day's file, in its turn (as the
 * plan the window counted – the proposal gone meanwhile: nothing); the line of „Dziś” with „Cofnij”. Today the buffer's place and the moved
 * starts come from the forecast now (`insertedBuffer` with the day's state). True – written.
 */
export async function insertBuffer(model: DayModel, seen: RawRecord | null, source: string, name: string): Promise<boolean> {
  const r = insertedBuffer(model.ctx, useData.getState().rd.settings, model.dayFile, source, model.state)
  if (!r) return false
  const byId = new Map(model.ctx.plan.map((b) => [b.id, b]))
  const pushed: PushedStart[] = r.starts.flatMap((s) => (byId.has(s.id) ? [{ block: byId.get(s.id)!, startMin: s.startMin }] : []))
  const sent: { entry: Parameters<typeof undoEditAnswer>[1] | null; made: RawRecord | null } = { entry: null, made: null }
  const out = await pushDayBlocks(model.date, seen, (raw) => putBlock(raw, r.buffer), pushed, sent, false)
  if (!isSaved(out) || !sent.entry) return false
  const entry = sent.entry
  showGroupLine('today', { text: bufferInsertedText(name, pushed.length), undo: () => undoEditAnswer(model.date, entry, sent.made), redo: true })
  return true
}

export function RigidLines({ model, seen, isToday, ahead, nameOf }: { model: DayModel; seen: RawRecord | null; isToday: boolean; ahead: boolean; nameOf: (b: PlanBlock) => string }) {
  const changes = useData((s) => s.rd.settings)
  const compact = useCompact()
  const [busy, setBusy] = useState(false)
  // T6089: the minutes from where the axis draws the block run into (assumed at its plan's place, D642) – what the rest of the day moves it from.
  const overrun = useMemo(() => (isToday ? overrunOf(model.state, assumedSpansOf(model, model.date)) : null), [isToday, model])
  // D712, T3383: the nearest proposal with room – the minutes it says are those „Wstaw” writes (cut to the room now, as `insertBuffer`); none – no line.
  const found = useMemo(() => {
    if (!ahead) return null
    for (const p of proposalsByEnd(model, bufferProposals(model.ctx, changes, model.dayFile), isToday)) {
      const r = insertedBuffer(model.ctx, changes, model.dayFile, p.source, model.state)
      if (r) return { proposal: p, put: r }
    }
    return null
  }, [ahead, model, isToday, changes])
  const proposal = found?.proposal ?? null
  const put = found?.put ?? null
  const byId = new Map(model.ctx.plan.map((b) => [b.id, b]))
  const onto = overrun ? byId.get(overrun.onto) : undefined
  const source = proposal && put ? byId.get(proposal.source) : undefined
  if (!(overrun && onto) && !source) return null
  return (
    <div className="flex flex-col gap-1">
      {overrun && onto && (
        // D995 (phone): the line is the screen's width, the name takes what the button leaves (it wraps); the button's words wrap in it when the line is narrower – nothing leaves the button or the screen.
        <div className={cx('flex items-center gap-2 rounded border border-line bg-raised px-3 py-1.5 text-[12.5px]', compact ? 'flex-wrap self-stretch' : 'self-start')} data-testid="overrun-line">
          <span role="status" className={compact ? 'min-w-0 flex-[1_1_9rem]' : undefined}>{overrunText(nameOf(onto))}</span>
          <button
            type="button"
            className={cx('btn', compact && 'h-auto max-w-full whitespace-normal py-1 text-left')}
            disabled={busy}
            data-testid="overrun-line-act"
            onClick={() => {
              setBusy(true)
              void runBlockGroup('today', [overrun.onto], { kind: 'shiftRest', minutes: overrun.minutes }, { date: model.date }).finally(() => setBusy(false))
            }}
          >
            {compact ? overrunActionShort(overrun.minutes) : overrunAction(overrun.minutes)}
          </button>
        </div>
      )}
      {source && proposal && (
        <div className="flex items-center gap-2 self-start rounded border border-line bg-raised px-3 py-1.5 text-[12.5px]" data-testid="buffer-proposal" data-source={proposal.source}>
          <span role="status">{bufferProposalText(nameOf(source), put!.buffer.durationMin)}</span>
          <button
            type="button"
            className="btn"
            disabled={busy}
            data-testid="buffer-proposal-insert"
            onClick={() => {
              setBusy(true)
              void insertBuffer(model, seen, proposal.source, nameOf(source)).finally(() => setBusy(false))
            }}
          >
            {BUFFER_INSERT_LABEL}
          </button>
        </div>
      )}
    </div>
  )
}
