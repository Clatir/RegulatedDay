/**
 * The phone's bar folded to one line (D827, D831): its one button – a cost waiting for its second click first (C6: it stands in place of
 * the button clicked, the click must be seen to do something), „Wracam” of „Odcinam się”, a request's „Koniec” (D312 – the line names the
 * request), then with a block running in front „Skończyłem” (D831 – the word alone, the block's name stands beside it; „Dalej: <nazwa>”
 * waits in the unfolded bar); otherwise in the full bar's own order: the answer of „Dalej?” (its fixed place at the start, D564), then the
 * morning's „Jak się czujesz?” with nothing in front (D1069: „jak zwykle”, after a short night „pytania ▸”; then „Cofnij” of „Check-in: jak zwykle” – the line's
 * words name it), then the row – Dalej · Pauza · „Kończę pracę na dziś” (D987) · Start/Wznów · Rytuał (D564 P17). A click that only unfolds something in the full bar („Prośba ▸”,
 * „+ Do Skrzynki”, „⋯”) is never the line's – the line has no room for an unfold –, nor is „Przedłuż +15” (D1100): what adds to it and takes it back stands in the
 * full bar. Pure – the labels are the bar's (`nextLabel`, `finishedLabel`), the actions the same `widgetAction`s.
 */
import type { WidgetAction } from '@shared/api'
import { DAY_LINE, END_WORK_TODAY_TEXT, finishedLabel, nextLabel, type BarLine, type BarPending, type WidgetView } from '@shared/widget'

/**
 * The line's button: the confirmation of a cost waiting (with „Anuluj”, C6), or one action of the bar (`id` – which, for the tests; `aria` –
 * its whole name where the label is shorter: „Skończyłem: <nazwa>”; `whole` – fixed words drawn whole, not fitted to the room left).
 */
export type PhoneMain = { kind: 'confirm'; text: string } | { kind: 'act'; id: string; label: string; aria?: string; action: WidgetAction; arg?: string; accent: boolean; whole?: true; text?: string }

const own = (id: string, label: string, action: WidgetAction, arg?: string): PhoneMain => ({ kind: 'act', id, label, action, ...(arg != null ? { arg } : {}), accent: false })

/**
 * D1097: the day's line under the folded bar – while blocks „bez zapisu” wait for the close („9 bloków bez zapisu · Według planu i zamknij dzień · Otwórz”, or
 * „Jak minął dzień?” with „9 według planu ▸”) and after its click („Dzień zamknięty …”, „Niezrobione z „Dziś”: N”). Otherwise the folded bar stays one row
 * (D898): „Jak minął dzień?” alone waits in the unfolded bar, as before. Taken from all the lines of the view (T6396): the two rows of the unfolded bar, and the
 * one of a quiet mode, are not this line's – here nothing else stands beside it.
 */
export function phoneDayLines(view: WidgetView): BarLine[] {
  if (view.hidden || view.day == null) return []
  return view.lines.filter((l) => DAY_LINE.test(l.id) && (!l.id.startsWith('dayFelt:') || l.actions.some((a) => a.id === 'byPlan')))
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
  // D1069: „Jak się czujesz?” (`remind:<dzień>:checkin`) or „Check-in: jak zwykle · Cofnij” after it – its first answer, the line's words in place of
  // „Bez bloku” (`text`); only with nothing in front nor paused (their lines name the block – the unfolded bar has the line then).
  const checkin = !view.block && !view.paused ? view.lines.find((l) => l.id.startsWith('checkinDone:') || (l.id.startsWith('remind:') && l.id.endsWith(':checkin'))) : undefined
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
