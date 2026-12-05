/**
 * T5208: one line of a log from words that came from elsewhere – a value a caller gave the main process (`hub.ts` `logValue`) or the words of a
 * red toast (`errorToast.ts`). Nothing in them may start a line of its own (a forged entry of main.log) nor move the terminal's cursor: every
 * line break (`\n`, `\r`, U+2028, U+2029, U+0085, a vertical tab, a form feed) and a tab, with the white space around it, is one space; every
 * other control character (C0, DEL, C1 – ESC too) goes; the ends are trimmed.
 */

/** A line break or a tab with the white space around it. */
const BREAK = /\s*[\t\n\v\f\r\u0085\u2028\u2029]+\s*/g
/** Any other control character: C0, DEL, C1. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g

/** The words in one line: breaks – one space, control characters – gone, the ends trimmed. */
export function oneLine(text: string): string {
  return text.replace(BREAK, ' ').replace(CONTROL, '').trim()
}
