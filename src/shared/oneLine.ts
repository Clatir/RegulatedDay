/**
 * T5208: one line of a log from words that came from elsewhere – a value a caller gave the main process (`hub.ts` `logValue`) or the words of a
 * red toast (`errorToast.ts`). Nothing in them may start a line of its own (a forged entry of main.log) nor move the terminal's cursor: every
 * line break (`\n`, `\r`, U+2028, U+2029, U+0085, a vertical tab, a form feed) and a tab, with the white space around it, is one space; every
 * other control character (C0, DEL, C1 – ESC too) goes; the ends are trimmed.
 */

/** A line break or a tab. */
const BREAK = /[\t\n\v\f\r\u0085\u2028\u2029]/
/** Any other control character: C0, DEL, C1. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g

/** The words in one line: breaks – one space, control characters – gone, the ends trimmed. */
export function oneLine(text: string): string {
  // The parts between breaks, each trimmed, the empty ones dropped – not one expression with white space on both sides of a break: that one
  // goes over a run of spaces again from each of them (200 000 spaces – seconds).
  const parts = text.split(BREAK).map((part) => part.trim())
  return parts.filter(Boolean).join(' ').replace(CONTROL, '').trim()
}
