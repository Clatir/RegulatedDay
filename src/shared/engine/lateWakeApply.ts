/**
 * „Zastosuj” of „Wstałeś później?” (D488, D490; one step since D1113): exactly what the card showed (`LateWakeShown`) – the starts the app made by itself
 * while you slept taken back, the morning moved, the work shortened, the blocks that do not fit parked – or nothing of it, when the plan has changed
 * since. One „Cofnij” brings it all back, whole or not at all, as that of „Wstałem teraz” (`wokeNow.ts`).
 *
 * Judged in the main process on the day as it is at the click (`DataFolder.lateWake`), which writes the file and the events in one step.
 */
import { blockNow, dayRaw, putBlock, setAsked, type Raw } from '../data/dayEdits'
import { countLabel } from '../format'
import type { DayFile } from '../model/plan'
import { isPlain } from '../model/settings'
import { isIsoDate } from '../time/zone'
import type { DayContext, DayState } from './day'
import { fieldsUndoOf, undoFields, type FieldsUndo } from './groupEdit'
import type { LateWake } from './lateWake'
import { backDrafts, courseBack, type RestBack } from './restStarts'
import type { TimerDraft } from './timer'
import { morningMovedText, morningStartsAgain, WOKE_TEXT } from './wokeNow'

/** The proposal as the card listed it: each block with the hour or the length it had then and the one it gets. */
export interface LateWakeShown {
  byMin: number
  moves: Array<{ id: string; from: number; to: number }>
  shortens: Array<{ id: string; from: number; to: number }>
  parks: string[]
}

/** What the change left – for its „Cofnij”. */
export interface LateWakeUndo {
  day: string
  fields: FieldsUndo[]
  /** The blocks it moved or shortened. */
  blocks: string[]
  /** The events that took the starts back, and those that parked. */
  written: string[]
  parks: string[]
}

export const lateWakeShown = (lw: LateWake): LateWakeShown => ({
  byMin: lw.delayMin,
  moves: lw.shifts.map((s) => ({ id: s.block.id, from: s.block.startMin!, to: s.toStartMin })),
  shortens: lw.shortens.map((s) => ({ id: s.block.id, from: s.block.durationMin, to: s.toMin })),
  parks: lw.parks.map((b) => b.id)
})

/** The day's file with what was shown laid on it and the events that go with it; null – the plan is not as the card showed it. */
export function lateWakeChange(ctx: DayContext, state: DayState, file: DayFile | null, raw: Raw | null, shown: LateWakeShown): { after: Raw; drafts: TimerDraft[] } | null {
  if (state.facts.frozen || state.facts.closed || file?.asked.lateWake) return null
  const plan = new Map(ctx.plan.map((b) => [b.id, b]))
  const fact = (id: string) => state.facts.blocks.get(id)
  const inPlan = (id: string) => (fact(id)?.parkedAt == null && fact(id)?.cancelledAt == null ? plan.get(id) : undefined)
  const back: RestBack[] = []
  let after = dayRaw(raw, ctx.date)
  for (const m of shown.moves) {
    const b = inPlan(m.id)
    if (b?.startMin !== m.from) return null
    if (fact(m.id)?.startedAt != null) {
      const drafts = courseBack(ctx, state, m.id, ctx.now)
      if (!drafts) return null
      back.push({ block: m.id, drafts })
    }
    after = putBlock(after, { ...blockNow(after, ctx.date, b), startMin: m.to })
  }
  for (const s of shown.shortens) {
    const b = inPlan(s.id)
    if (b?.durationMin !== s.from || fact(s.id)?.startedAt != null) return null
    after = putBlock(after, { ...blockNow(after, ctx.date, b), durationMin: s.to })
  }
  if (shown.parks.some((id) => !inPlan(id) || fact(id)?.startedAt != null)) return null
  return {
    after: setAsked(after, 'lateWake', 'yes'),
    drafts: [...backDrafts(back), ...shown.parks.map((block): TimerDraft => ({ k: 'block.park', block, at: ctx.now, rule: 'lateWake' }))]
  }
}

/** What its „Cofnij” needs, from the file it was laid on and the events it wrote. */
export function lateWakeUndoOf(ctx: DayContext, raw: Raw | null, after: Raw, shown: LateWakeShown, events: ReadonlyArray<{ id: string; k: string }>): LateWakeUndo {
  return {
    day: ctx.date,
    fields: fieldsUndoOf(raw, after, ctx.date, ctx.plan),
    blocks: [...new Set([...shown.moves, ...shown.shortens].map((x) => x.id))],
    written: events.filter((e) => e.k === 'undo').map((e) => e.id),
    parks: events.filter((e) => e.k === 'block.park').map((e) => e.id)
  }
}

/** „Przesunięto 3 bloki o 30 min · 1 blok krócej · 1 blok zaparkowany”. */
export function lateWakeText(shown: LateWakeShown): string {
  const parts = [
    ...(shown.moves.length ? [morningMovedText(shown.moves.length, shown.byMin)] : []),
    ...(shown.shortens.length ? [`${countLabel(shown.shortens.length, 'blok', 'bloki', 'bloków')} krócej`] : []),
    ...(shown.parks.length ? [countLabel(shown.parks.length, 'blok zaparkowany', 'bloki zaparkowane', 'bloków zaparkowanych')] : [])
  ]
  return parts.join(' · ')
}

/** „Cofnij”: the day's file with the hours and the lengths as before and the events that go back; a text – refused, nothing is written. */
export function lateWakeBack(ctx: DayContext, state: DayState, raw: Raw | null, u: LateWakeUndo, at: number): { after: Raw; drafts: TimerDraft[] } | string {
  if (state.facts.frozen) return WOKE_TEXT.frozen
  const was = undoFields(raw, u.day, u.fields)
  if (was.kept.length) return WOKE_TEXT.hours
  // A block it parked that you have brought back since: its place is yours now.
  if (u.parks.some((id) => state.facts.undone.has(id) || !ctx.events.some((e) => e.id === id))) return WOKE_TEXT.begun
  const again = morningStartsAgain(ctx, state, u.blocks, u.written, at)
  if (typeof again === 'string') return again
  let after = was.raw
  if (isPlain(after.asked) && after.asked.lateWake === 'yes') {
    const { lateWake: _asked, ...asked } = after.asked
    after = { ...after, asked }
  }
  return { after, drafts: [...again.drafts, ...u.parks.map((target): TimerDraft => ({ k: 'undo', at, target, reason: 'user' }))] }
}

const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 500) : [])
const minute = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const steps = (v: unknown): LateWakeShown['moves'] => (Array.isArray(v) ? v : []).flatMap((m) => (isPlain(m) && typeof m.id === 'string' && minute(m.from) && minute(m.to) ? [{ id: m.id, from: m.from, to: m.to }] : []))

/** What the card showed, as a window sends it; null – not such a thing. */
export function lateWakeShownFrom(v: unknown): LateWakeShown | null {
  return isPlain(v) && minute(v.byMin) ? { byMin: v.byMin, moves: steps(v.moves), shortens: steps(v.shortens), parks: texts(v.parks) } : null
}

/** Only the hour and the length of a block go back through it – whatever a window sent. */
const fieldsOf = (v: unknown): FieldsUndo['before'] => (isPlain(v) ? { ...(minute(v.startMin) ? { startMin: v.startMin } : {}), ...(minute(v.durationMin) ? { durationMin: v.durationMin } : {}) } : {})

/** The change as a window gives it back for „Cofnij”; null – not such a change. */
export function lateWakeUndoFrom(v: unknown): LateWakeUndo | null {
  if (!isPlain(v) || !isIsoDate(v.day) || !Array.isArray(v.fields)) return null
  const fields = v.fields.flatMap((f): FieldsUndo[] => (isPlain(f) && typeof f.id === 'string' ? [{ id: f.id, before: fieldsOf(f.before), after: fieldsOf(f.after), ...(isPlain(f.added) ? { added: f.added } : {}) }] : []))
  return { day: v.day, fields, blocks: texts(v.blocks), written: texts(v.written), parks: texts(v.parks) }
}
