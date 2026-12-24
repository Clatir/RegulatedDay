/**
 * The phone's bar folded to one line (D827, D831): its one button – a cost waiting for its second click first (C6: it stands in place of
 * the button clicked, the click must be seen to do something), „Wracam” of „Odcinam się”, a request's „Koniec” (D312 – the line names the
 * request), then with a block running in front „Skończyłem” (D831 – the word alone, the block's name stands beside it; „Dalej: <nazwa>”
 * waits in the sheet „Teraz”, D1127); otherwise in the full bar's own order: the answer of „Dalej?” (its fixed place at the start, D564), then the
 * morning's „Jak się czujesz?” with nothing in front (D1069: „jak zwykle”, after a short night „pytania ▸”), then the row – Dalej · Pauza · „Kończę pracę na dziś” (D987) · Start/Wznów · Rytuał (D564 P17). A click that only unfolds something in the full bar („Prośba ▸”,
 * „+ Do Skrzynki”, „⋯”) is never the line's – the line has no room for an unfold –, nor is „Przedłuż +15” (D1100): the sheet has it (D1127). Pure – the labels are the bar's (`nextLabel`, `finishedLabel`), the actions the same `widgetAction`s.
 *
 * Under it, when something asks, one row (D1126, `phoneRow`): one question with the bar's own answers, and after an answer – or after a click of the line itself – what it did
 * with its „Cofnij” for 10 s in the same place; then the row is gone.
 */
import type { WidgetAction } from '@shared/api'
import { DAY_DONE_LINE, END_WORK_TODAY_TEXT, finishedLabel, foldsInQuiet, nextLabel, type BarLine, type BarPending, type WidgetView } from '@shared/widget'

/**
 * The line's button: the confirmation of a cost waiting (with „Anuluj”, C6), or one action of the bar (`id` – which, for the tests; `aria` –
 * its whole name where the label is shorter: „Skończyłem: <nazwa>”; `whole` – fixed words drawn whole, not fitted to the room left).
 */
export type PhoneMain = { kind: 'confirm'; text: string } | { kind: 'act'; id: string; label: string; aria?: string; action: WidgetAction; arg?: string; accent: boolean; whole?: true; text?: string }

const own = (id: string, label: string, action: WidgetAction, arg?: string): PhoneMain => ({ kind: 'act', id, label, action, ...(arg != null ? { arg } : {}), accent: false })

/**
 * D1126: what the bar asks – its „Dalej?” and the lines that wait for an answer of yours: a block waiting for its start or anchored to one that ended, „Dalej?”
 * of a block behind, „Koniec pracy?” (also as „Jak minął dzień?”, D1106), the questions after a request, a return, an absence or a closed app, „Przerwa?”,
 * „chwila samotności?”, the reserve, a gap, a routine to tick off, „Zadanie zrobione?”, „Jak poszło?”, the check-in – also „Check-in przyjęty · Zmień” (D1111,
 * the last of all) – the block in front running into the next one (D1115) and the morning plan with its „Zatwierdź” (D1109).
 * Not here – the sheet „Teraz” has them (D1127): what only says something, with or without a button („… zacznie się sam”, „nie przedłużono”, the computers'
 * lines, a pasted list), a paused block (the line itself names it), and the reminders that only open a card (the plan's too while it has no „Zatwierdź”).
 */
const ASKS = /^(wait|anchor|next2?|workEnd|return|absence|shutdown|request|break|solitude|reserve|gap|overlap|routine|task|dayFelt|dayPlan|felt|checkinAuto):|^remind:.+:checkin$/
const CHECKIN = /^remind:.+:checkin$/
/** D1109: the morning plan's line that can be approved here (or is being written) – with what „Zatwierdź” writes. */
const isPlan = (l: BarLine): boolean => /^remind:.+:morning$/.test(l.id) && l.actions.some((a) => a.id === 'approve' || a.id === 'writing')
/** The lines after a click that stand their 10 s in the bar anyway; one that stands longer there is a result only while it says when (`BarLine.said`). */
const RESULT = /^(clickUndo|dayClosed|dayCases|feltSaid|feltSkip|checkinDone|morningDone):/

/** The day's line with blocks „bez zapisu”: its answer writes them too (D1097). */
const withBlocks = (l: BarLine): boolean => l.id.startsWith('dayPlan:') || (l.id.startsWith('dayFelt:') && l.actions.some((a) => a.id === 'byPlan'))

/** In a quiet mode what the bar folds into „⋯” stays there – but the day's line with blocks „bez zapisu” and the lines after its close (T6395, T6396). */
const kept = (view: WidgetView, l: BarLine): boolean => !view.quiet || !foldsInQuiet(l) || DAY_DONE_LINE.test(l.id) || withBlocks(l)

/**
 * T6450: the row holds one question where the bar has room for two, so what stands for hours and has no „×” lets the others go first: a routine to tick off,
 * „Zadanie zrobione?” (3 h after their block), „Nachodzi na „X”” (D1115 – as long as the block runs), „Check-in przyjęty” (an hour, D1111) and „Jak minął
 * dzień?” alone (until the day is closed). Else a routine nobody ticked off hides „Jak poszło?” for good (it stands 10 min), the morning's check-in (D1069) and
 * the day's line with blocks „bez zapisu” (T6396). Within both groups – the bar's order.
 */
const lasting = (l: BarLine): boolean => /^(overlap|routine|task|checkinAuto):/.test(l.id) || (l.id.startsWith('dayFelt:') && !l.asks && !withBlocks(l))

/** The questions open now, in their order: „Dalej?” (its fixed place at the start, D564), then the bar's lines (`linesLast` – all of them, T6396: not only the two rows of a computer's bar), those that stand for hours last (`lasting`). */
export function phoneQuestions(view: WidgetView): BarLine[] {
  if (view.hidden || view.day == null) return []
  const lines = view.lines.filter((l) => (ASKS.test(l.id) || isPlan(l)) && l.actions.length > 0 && kept(view, l))
  return [...(view.question ? [view.question] : []), ...lines.filter((l) => !lasting(l)), ...lines.filter(lasting)]
}

/** The one row under the phone's folded bar (D1126): a question with its answers, or what the last click did with its „Cofnij”. */
export interface PhoneRow {
  kind: 'question' | 'result'
  /** One line – two only after the close of the day: „Dzień zamknięty …” and the sprawy left of „Dziś” (D1096). */
  lines: BarLine[]
}

/**
 * D1126: the row under the folded bar – always one thing at a time. First the newest result (10 s: `BarLine.said`), then the first question open (`phoneQuestions`); null – none,
 * the folded bar is one row again. While the line itself asks (its button answers „Dalej?”, the check-in, a cost waiting for „Potwierdź”) the row asks
 * nothing: the next question waits for that answer – but the morning plan's „Zatwierdź” stands under the check-in the line asks (D1109: it answers both).
 * „Odcinam się” asks nothing (`phoneQuestions`) – its only results are its own clicks: a request begun or ended (D1127), one just added (D1122), a pasted list.
 */
export function phoneRow(view: WidgetView, pending: BarPending | null): PhoneRow | null {
  if (view.day == null) return null
  const results = view.lines.filter((l) => (RESULT.test(l.id) || l.said != null) && kept(view, l)).sort((a, b) => (b.said ?? 0) - (a.said ?? 0))
  const newest = results[0]
  if (newest) return { kind: 'result', lines: DAY_DONE_LINE.test(newest.id) ? view.lines.filter((l) => DAY_DONE_LINE.test(l.id)) : [newest] }
  if (pending) return null
  const asked = phoneQuestions(view)
  const inLine = lineAsks(phoneMain(view, pending))
  const first = !inLine ? asked[0] : inLine === 'checkin' ? asked.find(isPlan) : undefined
  return first ? { kind: 'question', lines: [first] } : null
}

/** What the line says – the one state on now (a refusal of a click, `note`, stands over all of them): the layout of the row and the header of the sheet „Teraz” (D1127) follow it too. */
export type PhoneKind = 'hidden' | 'free' | 'request' | 'block' | 'night' | 'paused' | 'idle'
export const phoneKind = (view: WidgetView): PhoneKind =>
  view.hidden ? 'hidden' : view.day == null ? 'free' : view.requests.running ? 'request' : view.block ? 'block' : view.night ? 'night' : view.paused ? 'paused' : 'idle'

/** The question the line's button is itself an answer to („Dalej?” – `q:…`, the check-in – `checkin:…`); null – none. */
const lineAsks = (main: PhoneMain | null): 'q' | 'checkin' | null => (main?.kind === 'act' ? ((/^(q|checkin):/.exec(main.id)?.[1] as 'q' | 'checkin' | undefined) ?? null) : null)

/** The icon's dot (D240) in the folded line: something waits for a click that neither the line nor the row under it shows. */
export function phoneDot(view: WidgetView, row: PhoneRow | null): boolean {
  if (!view.dot || row?.kind !== 'question') return view.dot
  return [...(view.question ? [view.question] : []), ...view.lines].some((l) => l.dot && !row.lines.includes(l))
}

/** `pending` – the view's cost while its term holds (the bar counts it on its own clock); null – none or gone. */
export function phoneMain(view: WidgetView, pending: BarPending | null): PhoneMain | null {
  if (pending) return { kind: 'confirm', text: pending.text }
  if (view.hidden) return { kind: 'act', id: 'back', label: 'Wracam', action: 'back', accent: true }
  // Without a day the bar has its line and the way to the window – the window itself needs no way to the window (D327).
  if (view.day == null) return null
  if (view.requests.running) return { kind: 'act', id: 'requestEnd', label: 'Koniec', action: 'requestEnd', accent: true }
  const b = view.buttons
  // D831: a block running in front – „Skończyłem” (not in the night's quiet: the bar has no such button then, D346).
  if (b.finished && view.block) return { kind: 'act', id: 'finished', label: finishedLabel(null), aria: finishedLabel(view.block.name), action: 'finished', accent: false }
  const q = view.question
  const answer = q?.actions.find((a) => a.id !== 'extend')
  if (q && answer) return { kind: 'act', id: `q:${answer.id}`, label: answer.label, action: 'line', arg: `${q.id}|${answer.id}${answer.id === 'endedAt' && q.at != null ? `|${q.at}` : ''}`, accent: true }
  // D1069: „Jak się czujesz?” (`remind:<dzień>:checkin`) – its first answer, the line's words in place of „Bez bloku” (`text`); only with nothing in front nor
  // paused (their lines name the block) and no question before it (`phoneQuestions` – a routine to tick off never is, T6450) – else the row under the line asks it in its turn (D1126).
  const ahead = !view.block && !view.paused ? phoneQuestions(view)[0] : undefined
  const checkin = ahead && CHECKIN.test(ahead.id) ? ahead : undefined
  const first = checkin?.actions[0]
  if (checkin && first) return { kind: 'act', id: `checkin:${first.id}`, label: first.label, action: 'line', arg: `${checkin.id}|${first.id}`, accent: true, text: checkin.text }
  // „Dalej?” answers „Dalej” and „Koniec pracy” itself: the row leaves them out (C5) – here too.
  const asked = new Set(q?.actions.map((a) => a.id) ?? [])
  if (b.next && !asked.has('next')) return own('next', nextLabel(b.nextName), 'next')
  if (b.pause) return own('pause', 'Pauza', 'pause')
  // D987: the end of the day's work in the words of „⋯” of the full bar (D960) – the line has no room to say it is not the block's end.
  // `whole`: fixed words, never cut (shrink-0) – the name beside them is cut instead (T5374).
  if (b.workEnd && !asked.has('workEnd')) return { kind: 'act', id: 'workEnd', label: END_WORK_TODAY_TEXT, action: 'endWork', accent: false, whole: true }
  if (b.finished) return own('finished', finishedLabel(view.block?.name ?? null), 'finished')
  if (b.start) return own('start', b.start, 'start')
  if (view.ritual) return own('ritual', 'Rytuał', 'openMain', 'ritual')
  return null
}
