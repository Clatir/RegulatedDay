/**
 * Which of the bar's own buttons stand now – one rule for the full bar (`BarView`) and the phone's sheet „Teraz” (D1127, `app/PhoneNow.tsx`): neither says a button of its own.
 * The buttons themselves are the engine's (`WidgetView.buttons`); here only what the bar leaves out, because the same thing stands beside it. Pure.
 */
import type { BarLine, BarPending, WidgetView } from '@shared/widget'

export interface BarRules {
  /** „Dalej: <nazwa>”. */
  next: boolean
  /** „Przedłuż +15”. */
  extend: boolean
  /** „⋯” stands (not in the night's quiet): the signals (D1070), Odcinam się, „Prośba ▸” and „Ocena puli ▸” wait in it (D564 P17). */
  more: boolean
  /** „Ocena puli ▸” in it – with the signals, unless put away in „Czego nie używasz?” (D1130). */
  assess: boolean
  /** The end of the day's work: „Koniec pracy” in the row at night, „Kończę pracę na dziś” of „⋯” else (D960). */
  rowWorkEnd: boolean
  moreWorkEnd: boolean
  /** D983: the line „<nazwa> · Wznów · Zaparkuj” of the paused block is on view – no „Wznów: <nazwa>” beside it. */
  resumeShown: boolean
  /** … it is not: the button resumes the block, and its line in „⋯” goes without its own „Wznów”. */
  rowResumes: boolean
}

/** What „Dalej?” answers itself: the row under it leaves that out (C5). */
export const askedBy = (question: Pick<BarLine, 'actions'> | null): ReadonlySet<string> => new Set(question?.actions.map((a) => a.id) ?? [])

/**
 * `shown` – the lines on view; `asked` – the answers standing at „Dalej?” (in the phone's sheet only those its big buttons are not already). The cost of „Przedłuż +15” (past the
 * boundary, D86) stands in the row, in its place, also beside „Dalej?”.
 */
export function barRules(view: WidgetView, pending: BarPending | null, shown: readonly BarLine[], asked: ReadonlySet<string> = askedBy(view.question)): BarRules {
  const workEnd = view.buttons.workEnd && !asked.has('workEnd')
  // D960: the end of the day's work waits in „⋯” as „Kończę pracę na dziś” – the row keeps „Skończyłem: <nazwa>”, the end of the block; in the
  // night's quiet (no „⋯”, D346) it stays in the row as „Koniec pracy”.
  const more = !view.night
  const resumeShown = !!view.paused?.resumes && shown.some((l) => l.id === `paused:${view.paused!.block}`)
  return {
    next: view.buttons.next && !asked.has('next'),
    extend: view.buttons.extend && (!asked.has('extend') || pending?.button === 'extend'),
    more,
    assess: more && view.signals && !view.noAssess,
    rowWorkEnd: workEnd && !more,
    moreWorkEnd: workEnd && more,
    resumeShown,
    rowResumes: !!view.paused?.resumes && !resumeShown && !!view.buttons.start
  }
}
