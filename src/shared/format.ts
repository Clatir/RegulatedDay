// adapted from FI src/shared/format.ts @ de81f2b and src/renderer/lib/format.ts @ de81f2b
/**
 * The Polish formats of the interface (spec „Wygląd i nazwy”, „Konwencje interfejsu”): dates „21.10.2026”, the 24-hour
 * clock, thousands split by a space, a decimal comma, Polish plurals; and the parsing of what is typed into the fields
 * (durations „90”, „1:30”, „1h30”, a date without its year, whole numbers). Pure – the main process, the windows and the
 * tests share it.
 */
import { MAX_BLOCK_MIN } from './model/plan'
import { PL_ZONE, addDays, isIsoDate, weekday } from './time/zone'
import { WEEKDAY_WORDS } from './weekdayWords'

/** No-break space: a number never breaks between its thousands. */
export const NBSP = ' '
const MINUS = '−'

/**
 * Polish plural form of the noun after a number: 1 → `one`, 2–4 (except 12–14) → `few`, otherwise `many`;
 * a fractional number takes `fraction` (genitive singular: „2,5 godziny”), by default the `few` form.
 */
export function plural(n: number, one: string, few: string, many: string, fraction = few): string {
  if (!Number.isFinite(n)) return many
  const abs = Math.abs(n)
  if (!Number.isInteger(abs)) return fraction
  if (abs === 1) return one
  const last = abs % 10
  const lastTwo = abs % 100
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many
}

/** „3 bloki”, „5 bloków”, „1 blok”. */
export function countLabel(n: number, one: string, few: string, many: string, fraction?: string): string {
  return `${formatNumber(n)} ${plural(n, one, few, many, fraction)}`
}

/** 12345.5 → „12 345,5” (the places as given, at most `places`); the minus is U+2212. */
export function formatNumber(n: number, places = 0): string {
  const fixed = Math.abs(n).toFixed(places)
  const [int, frac] = fixed.split('.') as [string, string | undefined]
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP)
  const negative = n < 0 && Number(fixed) !== 0
  return `${negative ? MINUS : ''}${grouped}${frac ? `,${frac}` : ''}`
}

/** The one format of counters (spec „Liczniki”): „3 z 12”. */
export const ofLabel = (x: number, y: number): string => `${formatNumber(x)} z ${formatNumber(y)}`

const pad2 = (n: number) => String(n).padStart(2, '0')

/** 'RRRR-MM-DD' → „21.10.2026”. */
export const plDate = (date: string): string => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`

/** A moment → „21.11.2026 14:30” – a moment as a date and the 24-hour clock of Warsaw (the one format of „Historia” and the lists of versions, D565 P24). */
export const plDateTime = (ms: number): string => {
  // A time no date can show (`at: 1e20` of a damaged version): the number as it is – the formatter would throw.
  if (!Number.isFinite(new Date(ms).getTime())) return String(ms)
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('pl-PL', { timeZone: PL_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map((x) => [x.type, x.value])
  ) as Record<string, string>
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`
}

/** The names of the months (the nominative, lower case). */
export const MONTH_NAMES = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'] as const

/** A month's name alone („Cele na listopad”; the names are the same in the nominative and the accusative) – `m`: „2026-11”. */
export const monthName = (m: string): string => MONTH_NAMES[Number(m.slice(5, 7)) - 1]!

/** The names of the weekdays, Monday first (the nominative, lower case). */
export const WEEKDAY_NAMES = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'] as const

/** The short names of the weekdays, Monday first („pn”, „wt”, … – the settings' table, the badges of „Sprawy”). */
export const WEEKDAY_SHORT = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'] as const

/** The abbreviated names of the weekdays with a dot („pon.”, „wt.”, … „niedz.”) – the phone's day heading when the full one does not fit (D1005). */
export const WEEKDAY_ABBR = ['pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.', 'niedz.'] as const

/** The names of the weekdays as „po zamknięciu piątku” says them. */
export const WEEKDAY_OF = ['poniedziałku', 'wtorku', 'środy', 'czwartku', 'piątku', 'soboty', 'niedzieli'] as const

/** 'RRRR-MM-DD' → „12.10.2030 · sobota” (the date with the day of the week). */
export const plDateWithWeekday = (date: string): string => `${plDate(date)} · ${WEEKDAY_NAMES[weekday(date) - 1]}`

/** 'RRRR-MM-DD' → „21.10” (a short date). */
export const plDayMonth = (date: string): string => `${date.slice(8, 10)}.${date.slice(5, 7)}`

/**
 * D1005 (UX-TEL-12): the shorter forms of the day's heading for a narrow row (the phone at a „Rozmiar tekstu” of 115 / 130 %), from the longer to the shortest:
 * „Dziś, niedz. 6.12” – „Dziś 6.12” (today) or „niedz. 6.12” – „6.12” (another day). The full one („Dziś, niedziela 06.12.2026”) is the caller's own.
 */
export function dayTitleShorter(date: string, isToday: boolean): string[] {
  const short = `${Number(date.slice(8, 10))}.${Number(date.slice(5, 7))}`
  const day = WEEKDAY_ABBR[weekday(date) - 1]!
  return isToday ? [`Dziś, ${day} ${short}`, `Dziś ${short}`] : [`${day} ${short}`, short]
}

/** Minutes since midnight → „07:05” (24-hour clock, the day wraps). */
export function clock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`
}

/** The logical day starts at 04:00 (spec „Model dnia”): a time before it belongs to the night after the date. */
export const LOGICAL_DAY_START_MIN = 4 * 60

/**
 * A time of the logical day (minutes since 00:00 of its date, 0 – 28:00) as the interface shows it (spec „Czas
 * i długość”): 00:00–03:59 of the night after gets „+1”.
 */
export function logicalClock(minutes: number): string {
  return minutes >= 1440 ? `${clock(minutes - 1440)} +1` : clock(minutes)
}

/** Minutes → „45 min”, „1 h”, „1 h 30 min”, „12 h 05 min” (a duration, never negative here). */
export function durationLabel(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest ? `${h} h ${pad2(rest)} min` : `${h} h`
}

/** Why a typed value was refused – the message the field shows (spec „Błędna wartość jest odrzucana z komunikatem”). */
export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string }

const ok = <T>(value: T): Parsed<T> => ({ ok: true, value })
const refuse = (message: string): Parsed<never> => ({ ok: false, message })

/**
 * A duration typed (spec „Czas i długość”): „90” (minutes), „1:30”, „1h30”, also „1h”, „1 h 30 min”, „45 min”, „45m”.
 * Whole minutes only – „1,5” is refused, as every field of whole numbers refuses a fraction.
 */
export function parseDuration(text: string, max = MAX_BLOCK_MIN): Parsed<number> {
  const t = text.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!t) return refuse('Wpisz długość, np. 90, 1:30 albo 1h30.')
  // „1,5” or „1,30” – hours with a fraction or a typo of 1:30: never guessed.
  if (/[.,]/.test(t)) return refuse('Długość podaje się w pełnych minutach albo jako 1:30.')
  let minutes: number | null = null
  let m: RegExpExecArray | null
  if ((m = /^(\d{1,4}) ?(?:m|min)?$/.exec(t))) minutes = Number(m[1])
  else if ((m = /^(\d{1,2}):(\d{2})$/.exec(t))) minutes = Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null
  else if ((m = /^(\d{1,2}) ?h(?: ?(\d{1,2}) ?(?:m|min)?)?$/.exec(t))) minutes = m[2] == null || Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2] ?? 0) : null
  if (minutes == null) return refuse('Nie rozumiem tej długości – wpisz np. 90, 1:30 albo 1h30.')
  if (minutes <= 0) return refuse('Długość musi być dłuższa niż 0 min.')
  if (minutes > max) return refuse(`Najdłużej ${durationLabel(max)}.`)
  return ok(minutes)
}

/** A whole number typed into a field (spec: the fields of whole numbers refuse fractions). */
export function parseInteger(text: string, min: number, max: number): Parsed<number> {
  const t = text.trim().replace(/[\s ]/g, '').replace(MINUS, '-')
  if (!t) return refuse('Wpisz liczbę.')
  if (/^[-+]?\d+[.,]\d*$/.test(t)) return refuse('Tu wpisuje się liczbę całkowitą, bez części ułamkowej.')
  if (!/^[-+]?\d+$/.test(t)) return refuse('To nie jest liczba.')
  const n = Number(t)
  if (n < min || n > max) return refuse(`Wpisz liczbę od ${formatNumber(min)} do ${formatNumber(max)}.`)
  return ok(n)
}

/** 'RRRR-MM-DD' of a real day; null = no such day (31.02, 29.02 of a common year, a year that has not four digits – it would not be an ISO date). */
export function isoDay(y: number, mo: number, d: number): string | null {
  if (!Number.isInteger(y) || y < 1000 || y > 9999) return null
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null
  return `${y}-${pad2(mo)}-${pad2(d)}`
}

/** A year outside 1000–9999 is no year of a date (four digits were typed or not): the message says it, not „Nie ma takiego dnia.”. */
const yearRefusal = (y: number): Parsed<never> | null => (y < 1000 || y > 9999 ? refuse('Rok musi być między 1000 a 9999.') : null)

/** The examples every refusal of a date gives (D660): the forms are listed in one place. */
export const DATE_EXAMPLES = 'np. 21.10.2026, 2110, jutro, pt albo +3'

/** What a date counted from today answers while there is no today yet (the view has not loaded). */
const NO_TODAY = 'Dzisiejsza data nie jest jeszcze znana.'

/** The most days „+N” / „-N” may count (D660). */
const MAX_DAYS_OFFSET = 999

/**
 * A date typed (spec „Czas i długość”, D565 P24, D660 – the same in every field of a date): „21.10.2026”, with dots, dashes, slashes or
 * spaces (`21-10-2026`, `21/10/2026`), one-digit day or month, eight digits `21102026`, `2026-10-21`, or without its year – „3.01”
 * is the nearest such date from `today` on (today included: a plan for today is typed as today), 29.02 the nearest leap year's (T392);
 * with `past` the nearest one up to today (a range of past days, e.g. the CSV export). Digits only are always a date (never an hour):
 * four „2111” = 21.11 (DDMM, as „21.11”), three „311” = 3.11 (D + MM only, „131” is no day – no guessing 13.1), six „211126” =
 * 21.11.2026 (DDMMRR, the year 20RR). Words: „dziś”, „jutro”, „pojutrze”, a weekday („pt” – the nearest from tomorrow on, with
 * `back` the last one before today – only the export asks for it, a card of an event wants „pt” ahead even with `past`), „+3” – in three days, „-3” – three days ago, „+0” today, up to 999 days.
 */
export function parseDate(text: string, today: string, o: { past?: boolean; back?: boolean } = {}): Parsed<string> {
  const t = text.trim()
  if (!t) return refuse(`Wpisz datę, ${DATE_EXAMPLES}.`)
  const word = t.toLowerCase()
  const wd = WEEKDAY_WORDS.get(word)
  const counted = /^[-+−]\d+$/.test(t)
  // The words of days and „+N” count from today: no (ISO) today yet – the view has not loaded – is no answer, not a wrong date.
  if ((wd != null || counted || ['dziś', 'dzis', 'jutro', 'pojutrze'].includes(word)) && !isIsoDate(today)) return refuse(NO_TODAY)
  if (word === 'dziś' || word === 'dzis') return ok(today)
  if (word === 'jutro') return ok(addDays(today, 1))
  if (word === 'pojutrze') return ok(addDays(today, 2))
  if (wd != null) {
    // From tomorrow on – or, with `back`, the last such day before today: today itself is neither (T856).
    const diff = (wd - weekday(today) + 7) % 7
    return ok(addDays(today, o.back ? (diff ? diff - 7 : -7) : diff || 7))
  }
  let m: (string | undefined)[] | null = /^([-+−])(\d+)$/.exec(t)
  if (m) {
    const n = Number(m[2])
    if (n > MAX_DAYS_OFFSET) return refuse(`Najwyżej ${MAX_DAYS_OFFSET} dni od dziś.`)
    return ok(addDays(today, m[1] === '+' ? n : -n))
  }
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  if (m) return yearRefusal(Number(m[1])) ?? (isoDay(Number(m[1]), Number(m[2]), Number(m[3])) ? ok(isoDay(Number(m[1]), Number(m[2]), Number(m[3]))!) : refuse('Nie ma takiego dnia.'))
  // Digits only: 8 = DDMMRRRR, 6 = DDMMRR (year 20RR), 4 = DDMM, 3 = D + MM (the only split of three, D660).
  const six = /^(\d{2})(\d{2})(\d{2})$/.exec(t)
  m =
    /^(\d{2})(\d{2})(\d{4})$/.exec(t) ??
    (six ? [six[0], six[1], six[2], `20${six[3]}`] : null) ??
    /^(\d{2})(\d{2})$/.exec(t) ??
    /^(\d)(\d{2})$/.exec(t) ??
    /^(\d{1,2})[./ -](\d{1,2})(?:[./ -](\d{4}))?\.?$/.exec(t)
  if (!m) return refuse(`Nie rozumiem tej daty – wpisz ${DATE_EXAMPLES}.`)
  const d = Number(m[1])
  const mo = Number(m[2])
  const year = m[3]
  if (year) {
    const bad = yearRefusal(Number(year))
    if (bad) return bad
    const day = isoDay(Number(year), mo, d)
    return day ? ok(day) : refuse('Nie ma takiego dnia.')
  }
  // Without the year: the nearest such day from today on – or, for a date of the past (an export), back from today.
  if (!isIsoDate(today)) return refuse(NO_TODAY)
  const thisYear = Number(today.slice(0, 4))
  for (let i = 0; i <= 8; i++) {
    const day = isoDay(o.past ? thisYear - i : thisYear + i, mo, d)
    if (day && (o.past ? day <= today : day >= today)) return ok(day)
  }
  return refuse('Nie ma takiego dnia.')
}

/**
 * The refusal of a time typed for a day that its clock skips (spec „Dzień i czas”, T422: the hour moved on from 2:00 to 3:00) – one
 * wording for every field of a day's time (`skippedHourOf` in `time/day.ts`) and the quick capture's reason.
 */
export const SKIPPED_HOUR = 'Tej godziny nie ma w tym dniu – zegar przesunięto z 2:00 na 3:00'

/**
 * A time of the logical day typed (spec „Czas i długość”): „7:05”, „705”, „07.05”, „7”; 00:00–03:59 is the night after
 * the date („+1”, minutes 1440–1679). Answers minutes since 00:00 of the logical day's date.
 */
export function parseLogicalTime(text: string): Parsed<number> {
  const t = text.trim().replace(/\s*\+1$/, '').replace(/[.,;h ]/g, ':')
  let h: number
  let mi: number
  let m: RegExpExecArray | null
  if ((m = /^(\d{1,2}):(\d{2})$/.exec(t))) {
    h = Number(m[1])
    mi = Number(m[2])
  } else if (/^\d{3,4}$/.test(t)) {
    h = Number(t.slice(0, -2))
    mi = Number(t.slice(-2))
  } else if (/^\d{1,2}$/.test(t)) {
    h = Number(t)
    mi = 0
  } else return refuse('Nie rozumiem tej godziny – wpisz np. 7:05.')
  if (h > 23 || mi > 59) return refuse('Nie ma takiej godziny.')
  const minutes = h * 60 + mi
  return ok(minutes < LOGICAL_DAY_START_MIN ? minutes + 1440 : minutes)
}
