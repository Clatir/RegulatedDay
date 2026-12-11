/**
 * Wholes that never break between lines (D1031, rewamp 6a): a number with its unit („40 min”, „3 h 10”, „1 h 30 min”), a
 * label with its value („o 17:30: 15”, „po pracy 15”, „min 15”, „Bodźce 36”), a range („13:30–15:00”). `whole` glues them
 * with no-break spaces (U+00A0, `NBSP` of `format.ts`) and word joiners (U+2060) at the en dash; a line breaks only between
 * wholes. Pure and idempotent; it changes no other space and no other character. The renderer's `<Whole>` is the same
 * promise for a piece of markup (`white-space: nowrap`).
 */
import { NBSP } from './format'

/** U+2060 – no line break on either side of it (the en dash of a range would allow one after it). */
export const WORD_JOINER = '⁠'

/** The pools by their names on screen (`POOL_TEXT` of `engineView.ts`; the pure helper keeps its own list). */
const POOL_NAMES = ['Głowa', 'Emocje', 'Bodźce', 'Ciało']
/** The words that stand in front of a value of a pool: „po pracy 15”, „koniec dnia 12”, „min 15”, „rezerwa 15”, „teraz 40”. */
const LABELS = ['po pracy', 'koniec dnia', 'min', 'rezerwa', 'teraz']
/** The units after a number: minutes, hours, seconds, days, weeks. */
const UNITS = ['min', 'h', 'godz\\.?', 's', 'dni', 'dzień', 'tyg\\.?']

// A number and its unit: „40 min”, „3 h”.
const NUMBER_UNIT = new RegExp(`(\\d) (${UNITS.join('|')})(?![\\p{L}\\p{N}])`, 'gu')
// The minutes after the hours without a unit („3 h 10”, „1 h 30 min”) – after `NUMBER_UNIT` has glued the hours.
const HOURS_MINUTES = new RegExp(`(\\d${NBSP}h) (\\d{1,2})(?![\\p{L}\\p{N}:])`, 'gu')
// „o 17:30” and its value after the colon: „o 17:30: 15”.
const AT_CLOCK = /(^|[^\p{L}\p{N}])o (\d{1,2}:\d{2})(?:: (\d))?/gu
// A label or a pool and its value: „po pracy 15”, „Bodźce 36”.
const LABEL_VALUE = new RegExp(`(^|[^\\p{L}\\p{N}])(${[...POOL_NAMES, ...LABELS].join('|')}) (\\d)`, 'gu')
// The dash of a range: „13:30–15:00”, „9–17”.
const RANGE = /(\d)–(?=\d)/gu

/** Glues the wholes of `text`; everything else stays as it is. */
export function whole(text: string): string {
  return text
    .replace(LABEL_VALUE, (_m, before: string, label: string, digit: string) => `${before}${label.replaceAll(' ', NBSP)}${NBSP}${digit}`)
    .replace(AT_CLOCK, (_m, before: string, clock: string, value: string | undefined) => `${before}o${NBSP}${clock}${value === undefined ? '' : `:${NBSP}${value}`}`)
    .replace(NUMBER_UNIT, `$1${NBSP}$2`)
    .replace(HOURS_MINUTES, `$1${NBSP}$2`)
    .replace(RANGE, `$1${WORD_JOINER}–${WORD_JOINER}`)
}
