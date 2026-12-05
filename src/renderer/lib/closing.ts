/**
 * D981, T5325: a refused value of a field is said under the field (D959) – and, when the same move closes the window the field is in, once in a
 * red message with a time: the words under a field that goes with the window would not be seen. One synchronous rule: the paths that CLOSE
 * a window (the new-block window of „Tydzień” – a click outside it, a change of the screen; the block panel and sheet of „Dziś” – „Zamknij”,
 * the backdrop, the swipe, another draft or screen with a draft open) commit the active field through `closingCommit`; a field that asked for it
 * (`sayWhenGone`) refusing its value in that commit says it (`sayRefusedWhileClosing`) – at most one message for one closing. A value refused before
 * (its reason already stood under the field and was seen) is not said again; a click away from a draft of „Dziś” that leaves the panel standing
 * (the draft saved is the block's panel now), „Anuluj”, „Odrzuć”, Esc, „po bloku”, Enter close nothing through here – no message.
 */
import { commitActiveField } from './commit'
import { goneFieldToast } from '../store/ui'

/** The closing being done now (null – none) and whether it has said a reason already. */
let closing: { said: boolean } | null = null

/** The active field committed (or `fn`, committing what it likes) as part of closing a window: the refusals in it are said (`sayRefusedWhileClosing`). */
export function closingCommit(fn: () => void = commitActiveField): void {
  const outer = closing
  closing = outer ?? { said: false }
  try {
    fn()
  } finally {
    closing = outer
  }
}

/** A field that asked for it refused `reason` – said when a closing commits it, the first one of the closing only. */
export function sayRefusedWhileClosing(reason: string): void {
  if (!closing || closing.said) return
  closing.said = true
  goneFieldToast(reason)
}
