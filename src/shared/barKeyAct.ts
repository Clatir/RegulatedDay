/**
 * The global shortcuts of the bar (D1116) without a window: which button of the desktop bar a pressed one clicks, and what the icon's tooltip says of it
 * while the bar is not on the screen. The keys themselves – `machine.ts` (`barKeys`), their registration – `src/main/barKeys.ts`, the click – `WidgetEngine.key`.
 */
import type { WidgetAction } from './api'
import type { BarKey } from './machine'
import { EXTEND_LABEL, EXTEND_MIN, shortTitle, type WidgetView } from './widget'

/** The shortcuts' names in the settings – the words of the buttons they click. */
export const BAR_KEY_LABEL: Readonly<Record<BarKey, string>> = { main: 'Główna akcja', next: 'Dalej', extend: EXTEND_LABEL }

export interface BarKeyClick {
  action: WidgetAction
  arg?: string
}

/**
 * The click a shortcut stands for on the view shown now – exactly the button on view, null: none of it now (nothing to do). „Główna akcja”: a cost waiting for
 * „Potwierdź”, else the first of the row – „Koniec” of a request, „Skończyłem”, the answer of „Dalej?”, „Dalej” (the night), „Koniec pracy” (the night – by day it waits
 * in „⋯”), „Start” / „Wznów”, „Rytuał”; the order of the phone's one button (`phoneMain` – a test keeps them alike). „Dalej” and „Przedłuż +15”: their button, or the same
 * answer of „Dalej?” in its place (C5). `waiting` – the shortcut whose click left the cost: pressed again it confirms it. While „Odcinam się” hides the bar and without
 * a day – nothing. The answers of the lines are not here: a shortcut writes no answer you did not see asked.
 */
export function barKeyClick(key: BarKey, view: WidgetView, waiting: BarKey | null = null): BarKeyClick | null {
  if (view.hidden || view.day == null) return null
  if (view.pending && (key === 'main' || key === waiting)) return { action: 'confirm' }
  const b = view.buttons
  const q = view.question
  const answer = (pick: (id: string) => boolean): BarKeyClick | null => {
    const a = q?.actions.find((x) => pick(x.id))
    return q && a ? { action: 'line', arg: `${q.id}|${a.id}${a.id === 'endedAt' && q.at != null ? `|${q.at}` : ''}` } : null
  }
  if (key === 'next') return answer((id) => id === 'next') ?? (b.next ? { action: 'next' } : null)
  if (key === 'extend') return answer((id) => id === 'extend') ?? (b.extend ? { action: 'extend', arg: String(EXTEND_MIN) } : null)
  if (view.requests.running) return { action: 'requestEnd' }
  if (b.finished && view.block) return { action: 'finished' }
  const asked = answer((id) => id !== 'extend')
  if (asked) return asked
  if (b.next) return { action: 'next' }
  if (b.workEnd && view.night) return { action: 'endWork' }
  if (b.start) return { action: 'start' }
  return view.ritual ? { action: 'openMain', arg: 'ritual' } : null
}

/** The room of the icon's tooltip (Windows cuts it at 127 characters with the app's name) for what a shortcut did. */
const TIP_CHARS = 74

/** What the icon's tooltip says of a shortcut's click: what it did, with where its „Cofnij” stands; a cost waiting – how to confirm it; a refusal – why. */
export const keySaidText = (text: string, kind: 'undo' | 'cost' | 'note'): string =>
  `${shortTitle(text, TIP_CHARS)}${kind === 'undo' ? ' · „Cofnij” w panelu tej ikony' : kind === 'cost' ? ' · ten sam skrót potwierdzi' : ''}`

/**
 * The icon's tooltip: as always – and, while the desktop bar is not on the screen (off, hidden, no helper), first what the last shortcut did (D1116): the quietest
 * way there is – no notification, no window over the others (D229).
 */
export const iconTip = (view: Pick<WidgetView, 'tooltip' | 'keySaid'>, barOnScreen: boolean): string => (view.keySaid && !barOnScreen ? `${view.keySaid}\n${view.tooltip}` : view.tooltip)
