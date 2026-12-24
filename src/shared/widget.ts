/**
 * What the widget shows (spec „Widget”: the bar at the top of the main window, in the icon's panel and on the desktop,
 * and the icon by the clock): the engine's view (E4b) – without a data folder one neutral line (`noFolderView`, D327).
 */
import { eventsOn, type AllDayEvent } from './model/allDay'
import { costSet, sameCosts, type BlockCosts } from './model/blockCosts'
import { POOLS, type Costs, type Pool } from './model/categories'
import type { FeltCost } from './model/events'
import { countLabel, durationLabel } from './format'
import { ALL_DAY_COLOR_HEX, ENGINE_TONE_SET, iconColor, TONE_SETS, toneColor, type Tone, type ToneSetId, type WarnStep } from './theme'

/**
 * How long a line of a change of the plan with its „Cofnij” stays: „Przestawiono: …” after a variant (D313), „Przesunięto
 * N bloków” after a push in the bar (D367) and on the page of a template (D372).
 */
export const UNDO_LINE_MS = 15 * 60_000

/** „<akcja> · Cofnij” of a click of the bar (D564 P18) stays this long; the leader registers no descent to the reserve from a signal this young. */
export const CLICK_UNDO_MS = 10_000
/** The write of a „Cofnij” clicked at the end of those 10 s – the leader's hold of a descent waits that much longer. */
export const CLICK_UNDO_WRITE_MS = 5_000

/** A button of a line: its id goes back to the main process with the line's (`line` action, `<line>|<action>`). */
export interface BarAction {
  id: string
  label: string
  /** Its name for a screen reader when its label is a sign („×” of „Jak poszło?” – „Pomiń”, D911); absent – the label. */
  aria?: string
  /**
   * It looks chosen (D928, T5173 – the answer of „Jak poszło?” that counts now): 'own' – the block's own rating („Zmień” asks again), 'default' – what
   * counts without one. The chosen look and `data-chosen`, never `aria-pressed` – a click writes it (again), it takes nothing off; the reader hears it
   * from `aria` („lżej (wybrane)”, „jak zwykle (domyślnie)”).
   */
  chosen?: 'own' | 'default'
  /**
   * D1097, D1106: a word with „▸” – its click sends nothing, it unfolds these answers in the line itself („jeszcze pracuję ▸” – „Przerwa · Pracuję”); a second
   * click folds them. The line stays one row of the most used answers.
   */
  more?: BarAction[]
  /** The line's main answer (the accent's outline – „Według planu i zamknij”). */
  accent?: true
  /** D1115: a number the label says that goes with the click (`<line>|<action>|<value>`) – the minutes of „Przesuń resztę o 15 min”. */
  value?: number
}

export interface BarLine {
  id: string
  text: string
  /** The answers, each a button of the bar (confirmations are a second click in the bar, never a window – D229). */
  actions: BarAction[]
  /** Something stands without your click (D240): it lights the icon's dot. */
  dot: boolean
  /** The instant an answer „Skończył się o …” starts from (its steps of ±5 min), ms. */
  at?: number | null
  /**
   * D1106: the id of the question this line stands in place of („Koniec pracy?” in „Jak minął dzień?”) – its sighting is written with the line's (`seenIds`),
   * its place among the lines and in a quiet mode is the question's (`barLines`).
   */
  asks?: string
  /**
   * D1109: what the line's button writes, said under its words („Zapisze: wczoraj jak zapisano, granica 17:45.”) – small and muted, the first things only
   * („… i jeszcze 3 bez zmian” – all of it for a reader in the button's `aria`, for the eye on the card).
   */
  detail?: string
  /**
   * D1126, the phone only: the line answers a click – when that click was, on the main process's monotonic clock (ms), for its `CLICK_UNDO_MS`: the row under
   * the folded bar shows the newest one (`phoneRow`). A line that stands longer in the bar („Zapisano: … · Cofnij”) has it for those 10 s only.
   */
  said?: number
}

/** Which of the bar's own buttons stand now (spec „Cisza”: Dalej, Pauza, Przedłuż +15, Koniec pracy, Odcinam się; „Skończyłem: <nazwa>”, D666). */
export interface BarButtons {
  next: boolean
  /** The block „Dalej” begins now (D564 P20: „Dalej: <nazwa>”), null – it begins nothing (the last of the plan, its group goes on). */
  nextName: string | null
  pause: boolean
  /** D1040: „Zaparkuj” of the block in front – the rule of „Pauza” (`pausableFront`); it goes to the list „Zaparkowane” with the rest of its length. */
  park: boolean
  extend: boolean
  workEnd: boolean
  /** „Skończyłem: <nazwa>” (D666): a block runs in front (`WidgetView.block` names it) – it ends that block now, done, beginning nothing. */
  finished: boolean
  cutOff: boolean
  /** „Start: …” or „Wznów: …” when nothing runs (the label). */
  start: string | null
  /** The block `start` names (D1127 – the phone's sheet begins this very one, also when the plan changed since); absent – no `start`. */
  startBlock?: string
}

/** The cost a first click shows in place of its button: the second click within 10 s does it (spec „Przedłużenie”). */
export interface BarPending {
  /** The button it stands in place of (`next`, `extend`, `start`, a line's action …). */
  button: string
  text: string
  /** How long it still waits (ms) at the instant the view was made – the window counts it on its own monotonic clock, never against a wall clock set meanwhile. */
  left: number
  /** A length of „Przedłuż +15” past the boundary: steps of ±15 min stand beside it before the second click (T289). */
  steps?: boolean
}

/** An automatic action in the list; `undo`: it has „Cofnij” (the information-only ones do not). */
export interface AutoItem {
  id: string
  text: string
  undo: boolean
}

/** The row of the actions that went as the plan said, unfolding into them (newest first). */
export interface AutoGroup {
  id: string
  text: string
  items: AutoItem[]
}

/** The longest title the bar's all-day label shows (D405); a longer one ends in „…”. */
export const BAR_ALL_DAY_CHARS = 20

/**
 * The label of today's all-day events at the left of the desktop bar (D405, read only): the colour of the first one
 * (hex, a dot), its title shortened with „+N” for the others (`text`) and every title (`full`, shown on hover inside the
 * bar – a native tooltip would be a window of its own, D229).
 */
export interface BarAllDay {
  color: string
  text: string
  full: string
}

/** A title cut to `max` characters with an ellipsis (the cut never ends in a space). */
export function shortTitle(title: string, max = BAR_ALL_DAY_CHARS): string {
  const chars = Array.from(title.trim())
  return chars.length <= max ? chars.join('') : `${chars.slice(0, max - 1).join('').trimEnd()}…`
}

/** The bar's label for `today`: null when no event touches it (the bar then looks as before – no empty place). */
export function barAllDay(events: readonly AllDayEvent[], today: string): BarAllDay | null {
  const list = eventsOn(events, today)
  const first = list[0]
  if (!first) return null
  return { color: ALL_DAY_COLOR_HEX[first.color], text: `${shortTitle(first.title)}${list.length > 1 ? ` +${list.length - 1}` : ''}`, full: list.map((e) => e.title).join(' · ') }
}

/**
 * The edge of a window without a frame of its own (the icon's panel, „Do Skrzynki”, the desktop bar; P35): the line of the mode with `WINDOW_EDGE_FG_PCT` % of the
 * text colour in it – ≥ 3 : 1 on white in the light mode (the line alone was 1.3 : 1, and these windows have no shadow of the system). A border or an inner ring
 * of the same width: the window's size does not change.
 */
export const WINDOW_EDGE_FG_PCT = 45
export const WINDOW_EDGE = `color-mix(in srgb, var(--color-fg) ${WINDOW_EDGE_FG_PCT}%, var(--color-line))`

export interface WidgetView {
  /** A rule hides the widget („Odcinam się”, a class): no desktop bar, a grey icon without steps or a dot. */
  hidden: boolean
  /** The quiet modes (session, class, „mniej pytań”): the bar compact and dimmed, the icon darker. */
  quiet: boolean
  tone: Tone
  warn: WarnStep
  /** The bar's colour and the icon's (hex). */
  color: string
  iconColor: string
  dot: boolean
  drop: boolean
  /** The water's reminder on (D81 – `care.waterOn`): „Wypite” of „⋯” stands only then (D987); off – no drop and no „Wypite”. */
  waterOn: boolean
  /** D1113: „Wstałem teraz” of „⋯” – what it would do now („Pobudka 08:10, poranne bloki …”); absent – not offered. */
  wokeNow?: string
  /** `lengthMs` – how long the block runs from its start to `endsAt` with no pause (the line of progress: `1 − left / lengthMs`, P37); absent – from `startsAt`. */
  /** `id`, `categoryId`, `startsAt` (ms) – the phone's sheet of the group (D1024) opens the block, colours its row and says its hours by them; absent (a view made elsewhere) – no opening, the class's colour. */
  block: { id?: string; categoryId?: string; startsAt?: number; name: string; className: string; endsAt: number | null; lengthMs?: number } | null
  /** „Dalej?” has its fixed place at the start of the bar. */
  question: BarLine | null
  /** The other questions and silent icons at the end of the bar. */
  lines: BarLine[]
  /** A session is running (in front or behind). */
  session: boolean
  /** The line of the panel while the widget is hidden („Zajęcia do 15:00”). */
  stateLine: string | null
  /** The icon's tooltip: the block, the time to its end, the next fixed block. */
  tooltip: string
  /** D1116: what the last global shortcut of the bar did, while its line (or its cost, its refusal) stands – for the tooltip while the desktop bar is not on the screen (`iconTip`). */
  keySaid?: string
  /** Why the desktop bar is hidden although it is on (the panel, the main window and the settings say it, D270). */
  barNote: string | null
  /**
   * The desktop bar hidden by its „×”, the panel's „Pasek pulpitu: schowaj” or the icon's menu (D559, D564 P13, P16) – until
   * shown again, and only while it is on in the settings; the main process sets it (`widgetView`), the engine's view never knows it.
   */
  barClosed: boolean
  /** The bar's own buttons now. */
  buttons: BarButtons
  /** Blocks in the background with „Skończyłem: <nazwa>” (D680 – it was „Zakończ teraz”) and „Przedłuż” (in „⋯”). */
  /** `group` – behind as a block of a parallel group (D476, D494): „+K w tle” counts it and „Na pierwszy plan” brings it in front. */
  background: Array<{ id: string; name: string; endsAt: number; group?: boolean; categoryId?: string; startsAt?: number }>
  /**
   * „Zrobione automatycznie” (D350): the actions as the plan said them in one row that unfolds on a click into the list of
   * them, each with „Cofnij”; the rest (a flexible block's pause at a fixed start too) each in a row of its own.
   */
  autos: { groups: AutoGroup[]; items: AutoItem[] }
  /** „Mniej pytań” is on (the button says „Jest lepiej”). */
  fewer: boolean
  /** The signals and the relative assessment (the energy module on). */
  signals: boolean
  /** „Ocena puli ▸” is put away in „Czego nie używasz?” (D1130): the signals stand without it. */
  noAssess?: true
  /** The night's quiet: only the time and the running block with Dalej, Przedłuż, Koniec pracy and „Prośba ▸” (D346). */
  night: boolean
  /** The cost of a first click waiting for the second. */
  pending: BarPending | null
  /** The day the bar's actions concern (a block running through 04:00 keeps its day), null: no folder, no day. */
  day: string | null
  /** The set of tones (the engine's, D314). */
  toneSet: ToneSetId
  /** A sound may play now (not in „mniej pytań”, a day of stationary classes, on the recording computer in a lecture). */
  soundOk: boolean
  /** This computer records a lecture now: no notifications, no sounds. */
  recording: boolean
  /** The computers recording a lecture now – the tones never play on them (A8-04). */
  recorders: string[]
  /** Why a click did nothing (shown in the bar for a few seconds), null: nothing to say; `ok`: a confirmation (the quick capture, D470), not a refusal. */
  note: { text: string; left: number; ok?: true } | null
  /** „Prośba ▸” and the request running now (D311, D312). */
  requests: BarRequests
  /** The marker of variants and, while its panel is open, the variants (D313). */
  variants: BarVariants
  /** „Rytuał” in the bar (D318): after the end of work, the day not closed – a quiet item, no dot. */
  ritual: boolean
  /** The routines whose lines the bar shows (D328): „Kroki ▸” unfolds the steps of the line's routine. */
  routines: BarRoutine[]
  /** Today's all-day events as the desktop bar's label (D405), null: none today. */
  allDay: BarAllDay | null
  /** The steps of the block in the foreground (D440): its first step not ticked off, or all ticked; null – none. */
  steps: BarSteps | null
  /** „Koszt ▸” of „⋯” (D585): the cost per hour of the block in front, begun and not ended (also paused), now; null – none. */
  cost: BarCost | null
  /**
   * D983: a block waits paused and nothing is in front – the bar's header says „Pauza: <nazwa> · 12 min” (`pausedHead`) in place of „Bez bloku”;
   * null – nothing in front waits paused (also a block in front, the night's quiet, „Odcinam się”, a request running).
   */
  paused: BarPaused | null
}

/**
 * The paused block of the bar's header (D983): the one „Wznów: <nazwa>” of the row resumes (`resumes`), else the one paused last; `since` – when it
 * was paused (the minute of its last run's end, ms).
 */
export interface BarPaused {
  block: string
  name: string
  /** When it was paused (the end of its last run, ms); null – not known (no run ended): the header without the minutes. */
  since: number | null
  /** „Wznów: <nazwa>” of the row (`buttons.start`) resumes this block – while its line „<nazwa> · Wznów · Zaparkuj” is on view the row leaves it out. */
  resumes: boolean
}

/** D983: the header of the bar while a block waits paused – „Pauza: Pisanie · 12 min” (how long it waits; an hour and more – `durationLabel`). */
export function pausedHead(p: Pick<BarPaused, 'name' | 'since'>, now: number): string {
  return p.since == null ? `Pauza: ${p.name}` : `Pauza: ${p.name} · ${durationLabel(Math.max(0, Math.floor((now - p.since) / 60_000)))}`
}

/**
 * The cost of the bar's block (D585, N12): the block in front – or, with nothing in front, the paused one „Wznów” resumes –, begun and not
 * ended, as its tile counts it now (`begunCosts`: its start's cost changed from a minute on); `base` – what „Jak podkategoria” / „Jak
 * wariant” / „Jak rutyna” goes back to. Plain data: the view goes over IPC.
 */
export interface BarCost extends BlockCosts {
  block: string
  name: string
  /** The tile's warning under a cost past ±5 while a computer of an older version is in the folder (D568, `wideCostWarning`); absent – none. */
  warning?: string
  /** Its base is a routine's and „Rutyny” are put away (D1130): the button back to it names no routine (`resetLabel`). */
  noRoutine?: true
}

/** A click of „Koszt ▸” (D585): a step of a pool (±1, with Shift ±10), a typed number, „Jak podkategoria” – an intent over what is written. */
export type BarCostOp = { k: 'step'; pool: Pool; by: number } | { k: 'set'; pool: Pool; value: number } | { k: 'reset' }

/** The argument of the action `cost`: `<block>|<pool>|<±n>`, `<block>|<pool>|=<n>`, `<block>|reset`. */
export function barCostArg(block: string, op: BarCostOp): string {
  if (op.k === 'reset') return `${block}|reset`
  return op.k === 'set' ? `${block}|${op.pool}|=${op.value}` : `${block}|${op.pool}|${op.by < 0 ? op.by : `+${op.by}`}`
}

/** The action `cost`'s argument read back (`barCostArg`); anything else – null. */
export function barCostOp(arg: string): { block: string; op: BarCostOp } | null {
  const parts = arg.split('|')
  if (parts.length === 2 && parts[0] && parts[1] === 'reset') return { block: parts[0], op: { k: 'reset' } }
  if (parts.length !== 3 || !parts[0]) return null
  const [block, pool, n] = parts as [string, string, string]
  if (!(POOLS as readonly string[]).includes(pool)) return null
  const set = /^=(-?\d{1,4})$/.exec(n)
  if (set) return { block, op: { k: 'set', pool: pool as Pool, value: Number(set[1]) } }
  const step = /^[+-](1|10)$/.exec(n)
  return step ? { block, op: { k: 'step', pool: pool as Pool, by: Number(n) } } : null
}

/**
 * What a click of „Koszt ▸” makes of the cost written now (`now`): its own cost (null – none, „Jak podkategoria”), kept in −100…100 as the
 * tile's window keeps it (`costSet`); null – nothing changes (the end of the range, „Jak podkategoria” on a block without its own).
 */
export function barCostAfter(now: Pick<BlockCosts, 'costs' | 'own'>, op: BarCostOp): { costs: Costs | null } | null {
  if (op.k === 'reset') return now.own ? { costs: null } : null
  const costs = costSet(now.costs, op.pool, op.k === 'set' ? op.value : now.costs[op.pool] + op.by)
  return now.own && sameCosts(costs, now.costs) ? null : { costs }
}

/** Why the bar's „Koszt ▸” wrote nothing (D585): its block ended, went behind or another one came in front meanwhile – said after „Nie zapisano: ”. */
export const BAR_COST_GONE_TEXT = 'ten blok nie trwa teraz na pasku'

/**
 * Why the bar's „Koszt ▸” wrote nothing (T2513): the block's newest change comes from a clock more than `BAR_COST_AHEAD_MS` ahead of this
 * computer's – a change written after it would count only from its minute, maybe past the day's end.
 */
export const BAR_COST_AHEAD_TEXT = 'zegar innego komputera jest przed tym – koszt zmienisz, gdy nadejdzie chwila jego zmiany'
/** How far ahead of this computer's clock the block's last change may be for a click of „Koszt ▸” to go after it. */
export const BAR_COST_AHEAD_MS = 60_000

/** A click of „Koszt ▸” as the folder judges it in its turn (D585, T2503): the bar's day and block, the intent, the instant of the bar's clock. */
export interface BarCostClick {
  day: string
  block: string
  op: BarCostOp
  at: number
}

/** What the folder made of it: written (`wrote` false – nothing changes: the end of the range, „Jak podkategoria” without an own cost), or why not. */
export type BarCostResult = { ok: true; wrote: boolean } | { ok: false; why: string }

/**
 * The step line of the bar (D440): „☐ <krok> · krok 1/4” with its tick (the action `step` – `<block>|<step>`), after the
 * last one „Wszystkie kroki ✓” (no tick). No sound, no dot: it stands while the block runs in the foreground.
 */
export interface BarSteps {
  /** The block in the foreground the steps are of. */
  block: string
  /** The first step not ticked off (`n` – its place in the list, 1 = the first); null – all ticked off. */
  step: { id: string; title: string; n: number } | null
  total: number
}

/** The bar's words of its step line (D440). */
export const ALL_STEPS_TEXT = 'Wszystkie kroki ✓'
export function barStepText(s: BarSteps): string {
  return s.step ? `${s.step.title} · krok ${s.step.n}/${s.total}` : ALL_STEPS_TEXT
}

/** A routine to tick off (D328): its line, its block, and its steps in each version (`worse` empty: none to pick). */
export interface BarRoutine {
  line: string
  block: string
  name: string
  /** The steps of each version as the day shows them (T1108; a list of the block's own – `normal`, no `worse`); `min` 0 – no time. */
  normal: Array<{ id: string; name: string; min: number }>
  worse: Array<{ id: string; name: string; min: number }>
  /** The version the day picked for the block (D479) and the ids its day has ticked off – „Kroki ▸” starts from them. */
  version?: 'normal' | 'worse'
  done?: string[]
}

/** A request running now: its line in place of the block (D312); `day` – the day its „Koniec” goes to (also before 04:00). */
export interface RunningRequest {
  id: string
  day: string
  mode: 'now' | 'urgent'
  /** The person's name, „osoba: ?” without one. */
  person: string
  /** Its start (ms). */
  from: number
  estimateMin: number | null
}

export interface BarRequests {
  /** The 3 people asked most often (D311). */
  people: Array<{ id: string; name: string }>
  running: RunningRequest | null
  /** The block the running request interrupted: a quiet line under it („Nauka – pauza, wróci po „Koniec””). */
  interrupted: string | null
}

export interface BarVariants {
  /** The marker „◆ warianty” is in the bar (its cause holds). */
  marker: boolean
  /**
   * The panel is open: its 2–3 variants and „Ułóż pod energię” (D369) when it has one (the last one leaves the plan);
   * `details` – the changes said one by one under the label (the changes of order, D374).
   */
  open: Array<{ id: string; label: string; details?: string[] }> | null
  /**
   * The window whose click opened the panel (while the main process holds it – also when the view hides it, „Odcinam się”);
   * absent – no panel. The icon's panel closes only its own at its next opening (C8): one panel for every window.
   */
  by?: 'main' | 'panel' | 'bar'
}

export const NO_REQUESTS: BarRequests = { people: [], running: null, interrupted: null }
export const NO_VARIANTS: BarVariants = { marker: false, open: null }

export const ALL_BUTTONS: BarButtons = { next: true, nextName: null, pause: true, park: true, extend: true, workEnd: true, finished: false, cutOff: true, start: null }

/** „Dalej” with the block it begins (D564 P20) – the bar's button and the answer of „Dalej?”. */
export const nextLabel = (name: string | null): string => (name ? `Dalej: ${name}` : 'Dalej')

/**
 * „Skończyłem” with the block it ends (D666, D668, D669) – the bar's button, the line of a block past its plan, the block's panel and the menu of
 * its tile; null – the word alone.
 */
export const finishedLabel = (name: string | null): string => (name ? `Skończyłem: ${name}` : 'Skończyłem')

/**
 * The words of the bar's line after a block ended as done – „Skończono: <nazwa>” (its „· Cofnij” is the line's action): a click of the bar
 * („Dalej”, „Skończyłem” – of a block in front or behind, D564 P18, D666, D680), its last step ticked off (D474), an end by itself the line names (D667).
 */
export const finishedLineText = (name: string): string => `Skończono: ${name}`

/**
 * D1095: „Skończyłem” of a block of a task ticks its task off too – the line's words: „Skończono: <zadanie> · zadanie zrobione” with „Wraca na listę”
 * and „Cofnij”; after „Wraca na listę” (`back`) – „… · zadanie wraca na listę” with „Cofnij” alone.
 */
export const finishedTaskText = (name: string, back = false): string => `${finishedLineText(name)} · ${taskTickText(back)}`
/** What „Skończyłem” did with the task (D1095) – the bar's line and the one of „Dziś” after „Skończyłem o planowanym końcu”. */
export const taskTickText = (back = false): string => (back ? 'zadanie wraca na listę' : 'zadanie zrobione')

/** The task „Skończyłem” ticked off changed since (D1095): its „Cofnij” or „Wraca na listę” leaves it as it is now. */
export const TICKED_TASK_CHANGED = 'Zadanie zmieniło się w międzyczasie – zostaje, jak jest.'
/** … and in the window, when the block's end could not be taken back (D1095): the task it ticked off stays done too. */
export const TICKED_TASK_KEPT = 'zadanie zostaje zrobione'

/** One click of „Przedłuż +15” (minutes, D1100): it extends at once. */
export const EXTEND_MIN = 15
/** An extension by its length – the button's label and the cost past the boundary („Przedłuż +30: … · Potwierdź”). */
export const extendLabel = (minutes: number): string => `Przedłuż +${minutes}`
/** „Przedłuż +15” (D1100) – one label everywhere: the row, „Dalej?”, a block behind in „⋯”, „nie przedłużono”. */
export const EXTEND_LABEL = extendLabel(EXTEND_MIN)
/** D1127: „Przedłuż” at once in the phone's sheet „Teraz” – under the caption `EXTEND_CAPTION` the minutes alone („+30”). */
export const EXTEND_SHEET = [EXTEND_MIN, 30, 60] as const
export const EXTEND_CAPTION = 'Przedłuż'
/** The buttons of the line after it that add to the same extension (D1100): `add15`, `add30`. */
export const EXTEND_MORE = [
  { id: 'add15', label: '+15', minutes: 15 },
  { id: 'add30', label: '+30', minutes: 30 }
] as const
/** The line after „Przedłuż +15” (D1100): „Przedłużono do 11:30” – a block behind by its name; its end not known any more – the word alone. */
export const extendedLineText = (to: string | null, name: string | null = null): string => `Przedłużono${name ? ` „${name}”` : ''}${to ? ` do ${to}` : ''}`

/** The words of the bar's line after a running block parked from the window (D682): „Zaparkowano: <nazwa>” (with „· Cofnij”). */
export const parkedLineText = (name: string): string => `Zaparkowano: ${name}`
/** The words of an answer that began, or took off, a block (the phone's row, D1126): „Zaczęto: <nazwa>”, „Odwołano: <nazwa>”. */
export const startedLineText = (name: string): string => `Zaczęto: ${name}`
export const cancelledLineText = (name: string): string => `Odwołano: ${name}`
/** D1116: … and, after a global shortcut, that resumed a block or ended a request. */
export const resumedLineText = (name: string): string => `Wznowiono: ${name}`
export const requestEndedText = (person: string): string => `Skończono: prośba (${person})`
/** D1127: … and on the phone after the clicks a computer's bar leaves without a line: a pause, „Na pierwszy plan”, a request begun, „wypite”. */
export const pausedLineText = (name: string): string => `Pauza: ${name}`
export const frontLineText = (name: string): string => `Na pierwszym planie: ${name}`
export const requestStartedText = (person: string): string => `Zaczęto: prośba (${person})`
export const WATER_LINE_TEXT = 'Zapisano: wypite'
/** … and of the answer about a task: „„<tytuł>” – zadanie zrobione” (`taskTickText`). */
export const answeredTaskText = (title: string, back: boolean): string => `„${title}” – ${taskTickText(back)}`
/**
 * What the phone's row says after any other answer (D1126), for its „Cofnij”: the question up to its „?” and the answer in the button's words – „Przerwa? Kontynuuję”,
 * „Luka 20 min: Zostaw”, „Nauka – po powrocie: Skończył się o 11:05” (`clock` – the hour chosen in the line, in place of the one, or the „…”, of the button).
 */
export function answeredText(line: Pick<BarLine, 'text' | 'actions'>, action: string, clock: string | null = null): string {
  const label = line.actions.flatMap((a) => [a, ...(a.more ?? [])]).find((a) => a.id === action)?.label ?? ''
  const end = line.text.indexOf('?')
  const asked = end >= 0 ? line.text.slice(0, end + 1) : `${line.text.replace(/:$/, '')}:`
  return `${asked} ${clock ? label.replace(/ o (…|\d.*)$/, ` o ${clock}`) : label}`.trim()
}

/** Ocena z biegu (D911): the words of a felt cost – the bar's buttons, its line after an answer and the row „Jak poszło?” of the block's panel. */
export const FELT_TEXT: Readonly<Record<FeltCost, string>> = { lighter: 'lżej', usual: 'jak zwykle', heavier: 'ciężej' }
/**
 * D1067: the bar's „Jak minął dzień?” after the end of work (while „Rytuał” stands – `WidgetView.ritual` – with the energy module on and blocks of the
 * day to rate, as the ritual's card asks it): line `dayFelt:<dzień>`, its answers `FELT_TEXT`; the answer closes the day as the card's does („Cofnij”
 * on the line after it, `dayClosed:<dzień>`, for `CLICK_UNDO_MS`).
 */
export const DAY_FELT_TEXT = 'Jak minął dzień?'
/** The bar's answer when the day was closed elsewhere just before (D1067): the answer changed, no close of its own. */
export const DAY_FELT_CLOSED_TEXT = 'Dzień był już zamknięty – odpowiedź zmieniona.'
/** The same without an answer (D1097: „Zamknij bez nich”, „Według planu i zamknij”): nothing was written. */
export const DAY_ALREADY_CLOSED_TEXT = 'Dzień był już zamknięty – nic nie zapisano.'
/** D1097: „9 według planu” – the blocks „bez zapisu” the close takes as done by their plan (the ritual's button, the bar's line, the line after the close). */
export const byPlanText = (n: number): string => `${n} według planu`
/** D1097: „9 bloków bez zapisu” – blocks of the plan whose time has passed without a start (`unrecordedBlocks`). */
export const unrecordedText = (n: number): string => countLabel(n, 'blok bez zapisu', 'bloki bez zapisu', 'bloków bez zapisu')
/** D1097: the ritual's main button – „Zamknij dzień · 9 według planu”; with no block „bez zapisu” – „Zamknij dzień”. */
export const closeDayLabel = (n: number): string => (n > 0 ? `Zamknij dzień · ${byPlanText(n)}` : 'Zamknij dzień')
/** D1097: beside it (the bar: under „N według planu ▸”) – the close that leaves those blocks as they are. */
export const CLOSE_WITHOUT_TEXT = 'Zamknij bez nich'
/** D1097: the answer of the bar's line „N bloków bez zapisu”, and under „N według planu ▸” of „Jak minął dzień?” (the close without an answer); the phone has the room for its last word. */
export const CLOSE_BY_PLAN_TEXT = 'Według planu i zamknij'
export const CLOSE_BY_PLAN_PHONE_TEXT = 'Według planu i zamknij dzień'
/** D1106: „Przerwa” and „Pracuję” of „Koniec pracy?”, one click further in the day's one line. */
export const STILL_WORKING_TEXT = 'jeszcze pracuję ▸'
/** The line after the bar's close of the day (D1067, D1097): „Dzień zamknięty · ciężej · 9 według planu · Cofnij”; `feel` null – closed without an answer. */
export const dayClosedText = (feel: FeltCost | null, byPlan = 0): string => ['Dzień zamknięty', ...(feel ? [FELT_TEXT[feel]] : []), ...(byPlan > 0 ? [byPlanText(byPlan)] : [])].join(' · ')
/**
 * The day's one line (D1067, D1097, D1106; `dayFelt:<dzień>` with the answers of „Jak minął dzień?”, `dayPlan:<dzień>` – only blocks „bez zapisu”) and the lines
 * after its click („Dzień zamknięty …” – `dayClosed:<dzień>`, „Niezrobione z „Dziś”: N” – `dayCases:<dzień>`, D1096).
 */
export const DAY_LINE = /^(dayFelt|dayPlan|dayClosed|dayCases):/
/** Of them the ones that answer the close just clicked (its „Cofnij”, „Wszystkie jutro”) – on view for as long as they stand (`barLines`). */
export const DAY_DONE_LINE = /^(dayClosed|dayCases):/
/** D1113: the button of a morning later than planned – the same words in the window, „⋯” of every bar and Ctrl K. */
export const WOKE_NOW_LABEL = 'Wstałem teraz'
/** The lines of a change of the plan with their „Cofnij”: a push, a variant (`moved:` – D367, D313), „Wstałem teraz” (D1113), the rest of the day (D1115), a pasted list (N11) – one row at most (`barLines`). */
export const CHANGE_LINE = /^(moved|wokeNow|restLate|quick):/
/** The bar's question after a block ended (D911): „Jak poszło: <nazwa>?” – its buttons `FELT_TEXT` and „×” (`FELT_SKIP_LABEL`). */
export const feltAskText = (name: string): string => `Jak poszło: ${name}?`
/** The name of the question's „×” (D911): it rates nothing – the ritual asks of the block. */
export const FELT_SKIP_LABEL = 'Pomiń'
/**
 * D930: how long the question stands without a click – from its block's end (its writing when later; „Zmień” / „Oceń jednak” – from that click), then
 * gone by itself, never back; no note, nothing written (the day's close takes „jak zwykle”).
 */
export const FELT_LINE_MS = 10 * 60_000
/** D930 (T5171): the question „Zmień” or „Oceń jednak” of this bar brought back (`<dzień>:<blok>`) and when (ms) – its 10 min count from that click. */
export interface FeltBack {
  key: string
  at: number
}
/**
 * D928: the word of the default answer – one for every screen: beside the answer in the ritual's card and the block's panel (`FeltDefault`, re-exported
 * by `ritualCard.ts`), on the bar only in the name of its button for a screen reader (`feltChosenAria`; no room beside it).
 */
export const FELT_DEFAULT_TEXT = 'domyślnie'
/** D928 (T5173): the word of the block's own rating asked again by „Zmień” – the name of its button for a screen reader. */
export const FELT_CHOSEN_TEXT = 'wybrane'
/** The name of the answer of „Jak poszło?” that looks chosen (`BarAction.chosen`): „jak zwykle (domyślnie)”, „lżej (wybrane)”. */
export const feltChosenAria = (feel: FeltCost, byDefault: boolean): string => `${FELT_TEXT[feel]} (${byDefault ? FELT_DEFAULT_TEXT : FELT_CHOSEN_TEXT})`
/** The bar's line after an answer, with „Zmień” (`FELT_CHANGE_LABEL`) for `CLICK_UNDO_MS`: „<nazwa>: lżej”. */
export const feltSaidText = (name: string, feel: FeltCost): string => `${name}: ${FELT_TEXT[feel]}`
export const FELT_CHANGE_LABEL = 'Zmień'
/** The bar's line after „×”, with „Oceń jednak” (`FELT_RATE_LABEL`) for `CLICK_UNDO_MS`. */
export const FELT_SKIPPED_TEXT = 'Bez oceny – zapytam w rytuale.'
export const FELT_RATE_LABEL = 'Oceń jednak'
/** The row of the block's panel (D911) and, beside an answer given in the bar, „z paska HH:MM”. */
export const FELT_PANEL_TEXT = 'Jak poszło?'
export const feltFromBarText = (clock: string): string => `z paska ${clock}`
/**
 * Why the bar's answer wrote nothing (said after „Nie zapisano: ”, T5062, T5069): the day closed meanwhile (the ritual), the block runs again / its end
 * taken back, the day frozen, the energy module off.
 */
export const FELT_DAY_CLOSED_TEXT = 'ten dzień jest już zamknięty'
export const FELT_GONE_TEXT = 'ten blok nie jest już skończony'
export const FELT_DAY_FROZEN_TEXT = 'ten dzień jest już zamrożony'
export const FELT_NO_ENERGY_TEXT = 'moduł „Energia i sygnały” jest wyłączony'

/** An answer of the bar's „Jak poszło?” as the folder judges it in its turn (D911): the bar's day, the block, the answer, the bar's clock. */
export interface BarFeltClick {
  day: string
  block: string
  feel: FeltCost
  at: number
}

/** What the folder made of it: written, or why not. */
export type BarFeltResult = { ok: true; written: string[] } | { ok: false; why: string }

/** The signals at the top of „⋯” (D1070) as the bar names them (its buttons and the line „Sygnał: … · Cofnij”, D564 P18). */
export const SIGNAL_TEXT = { glasses: 'okulary', earplugs: 'zatyczki', rocking: 'więcej bujania', questions: 'drażnią pytania' } as const
/** The grey word before the signals in „⋯” (D1070) – the word of their line „Sygnał: … · Cofnij”. */
export const SIGNAL_LABEL = 'Sygnał:'
/** D1070: the group of „⋯” with the pools' relative assessment (it took the place of „Sygnały ▸”). */
export const ASSESS_GROUP_TEXT = 'Ocena puli ▸'
/** A pool's assessment of „Ocena puli ▸” (D1070): worse, the same, better. */
export const ASSESS_TEXT = { '-10': 'gorzej', '0': 'tak samo', '10': 'lepiej' } as const

/**
 * One name for the way to the main window (C7, D564 P13): the icon's menu, the panel's footer, the desktop bar's „↗” and the
 * line of the bar without a data folder.
 */
export const OPEN_MAIN_TEXT = 'Otwórz okno główne'
/** One name for the end of the app (D564 P13, P20): the icon's menu and the panel's footer. */
export const QUIT_APP_TEXT = 'Zakończ aplikację'

/**
 * D982 (UX-PC-10): the hints of the desktop bar's buttons without words, in the words of the icon's panel's footer – drawn in the bar itself while the
 * pointer is over the button (`BarHint`; a tooltip would be a window of its own, D229). „↗” – `OPEN_MAIN_TEXT`.
 */
export const BAR_HINT = {
  close: 'Schowaj pasek pulpitu (z Shift – zakończ aplikację)',
  drag: 'Przeciągnij, żeby przesunąć pasek · dwuklik – okno główne',
  more: 'Więcej działań'
} as const

/** D960 (UX-PC-11): „Koniec pracy” of the row of a block of work, moved into „⋯” – the end of the day's work, not of the block („Skończyłem: <nazwa>”). */
export const END_WORK_TODAY_TEXT = 'Kończę pracę na dziś'

/**
 * D984 (UX-PC-13): the grey line under „Odcinam się” in „⋯” – what it does and until when: the bar goes, no questions, notifications nor sounds; the block in
 * front pauses when it can (`pausing` – its name; a fixed block or a session runs on); it lasts until „Wracam”, at the longest to 04:00 (it ends by itself then).
 */
export function cutOffHint(pausing: string | null): string {
  return `Pasek znika, bez pytań, powiadomień i dźwięków${pausing ? `; „${pausing}” pauzuje` : ''} – do „Wracam”, najdłużej do 04:00`
}

/** The switch of the quiet mode – its button in „⋯” and, after a signal, in the signal's line beside „Cofnij” (D1098). */
export const FEWER_LABEL = 'Mniej pytań'
/** D984: the line of „Mniej pytań” switched in „⋯” or after a signal (with its „Cofnij”, `CLICK_UNDO_MS`): on – „Mniej pytań”, off – „Jest lepiej”. */
export const FEWER_LINE_TEXT = { fewer: 'Włączono „Mniej pytań”', better: 'Wyłączono „Mniej pytań”' } as const

export const BAR_NOTE_HELPER = 'Pasek pulpitu ukryty: pomocnik nie działa'
export const BAR_NOTE_FAILED = 'Paska pulpitu nie udało się położyć pod oknami (inny program trzyma okno na dole)'
/** The way back of a desktop bar not on the screen – beside its note (D270) and beside the bar hidden by its „×” (D564 P16). */
export const SHOW_BAR_TEXT = 'Pokaż pasek'
/** The line of the bar hidden by its „×” (D564 P16): in the icon's panel and in the settings, with „Pokaż pasek”. */
export const BAR_CLOSED_TEXT = 'Pasek pulpitu schowany'
/** Its button while the widget is hidden („Odcinam się”): the „×” goes at once, the bar comes back after „Wracam”. */
export const SHOW_BAR_AFTER_BACK_TEXT = 'Pokaż po „Wracam”'
/** The item of the icon's menu (P16): always there, ticked by your choice (`barChosen`). */
export const BAR_MENU_TEXT = 'Pasek pulpitu'

/**
 * The desktop bar by your choice, not by what is on the screen now (D564 P13, P16): on in the settings and not hidden by its
 * „×” – also while a rule, the helper or a full screen keeps it away. The panel's „schowaj”, the tick of „Pasek pulpitu” in the
 * icon's menu and the settings' switch say it.
 */
export const barChosen = (desktopBar: boolean, closed: boolean): boolean => desktopBar && !closed

/**
 * The bar without a data folder (the first start before the wizard, OneDrive not ready yet – D327, in place of the trial,
 * D286): one neutral line with the way to the window, no countdown, no other action.
 */
export function noFolderView(status: 'none' | 'opening' | 'failed' = 'none'): WidgetView {
  const tones = TONE_SETS[ENGINE_TONE_SET].tones
  // A folder chosen but not open yet (a start, OneDrive slow) is no „Brak folderu” – the window says the same.
  const text = status === 'opening' ? 'Otwieram folder danych…' : status === 'failed' ? 'Folder danych jest teraz niedostępny – ponawiam' : 'Brak folderu danych'
  return {
    hidden: false,
    quiet: false,
    tone: 'brak',
    warn: 'none',
    color: toneColor('brak', 'none', tones),
    iconColor: iconColor('brak', 'none', false, false, tones),
    dot: false,
    drop: false,
    waterOn: false,
    block: null,
    question: null,
    lines: [{ id: NO_FOLDER_LINE, text, actions: status === 'opening' ? [] : [{ id: 'open', label: OPEN_MAIN_TEXT }], dot: false }],
    session: false,
    stateLine: null,
    tooltip: status === 'none' ? 'Brak folderu danych – otwórz okno główne' : text,
    barNote: null,
    barClosed: false,
    buttons: { ...ALL_BUTTONS, next: false, nextName: null, pause: false, park: false, extend: false, workEnd: false, finished: false, cutOff: false, start: null },
    background: [],
    autos: { groups: [], items: [] },
    fewer: false,
    signals: false,
    night: false,
    pending: null,
    day: null,
    toneSet: ENGINE_TONE_SET,
    soundOk: false,
    recording: false,
    recorders: [],
    note: null,
    requests: NO_REQUESTS,
    variants: NO_VARIANTS,
    ritual: false,
    routines: [],
    allDay: null,
    steps: null,
    cost: null,
    paused: null
  }
}

/** The id of the line of the bar without a data folder (its „Otwórz okno główne” opens the main window). */
export const NO_FOLDER_LINE = 'nofolder'

/**
 * The lines whose sighting is written (the panel, the window in front, a click of the bar or of a notification): the
 * questions, the reserve's message (D231, D241) and the reminders (UX13: a reminder seen is not notified again – A4-07). One
 * place for the main process and the windows.
 */
export const SEEN_LINE = /^(next|next2|workEnd|return|absence|shutdown|reserve|remind):\d{4}-\d{2}-\d{2}:/

/** A line that in a quiet mode always waits in „⋯” (`barLines`; the phone's row under the folded bar – `phoneRow`). */
export const foldsInQuiet = (l: Pick<BarLine, 'id' | 'asks'>): boolean => /^(routine|task|checkinAuto):/.test(l.id) || /^felt(Said|Skip)?:/.test(l.id) || (DAY_LINE.test(l.id) && !l.asks)

/**
 * The lines on view and those gathered in „⋯”: in a quiet mode one fits, otherwise two; a routine's line (D328),
 * „Zadanie zrobione?” (D384) and „Jak poszło?” with its lines after an answer (D911, T5063) in a quiet mode always wait in „⋯” – never in the only
 * row beside the session's countdown. The lines of a change with its
 * „Cofnij” (`moved:`, after the day's own – its questions and warnings come first) take one row at most: the newest; the
 * other waits in „⋯”, its „Cofnij” working there. Only the lines on view count as seen (`seenIds`) – one rule for the bar's
 * renderer and the main process (a click of the desktop bar, the open icon's panel – OK-1). The day's line (`DAY_LINE`) folds as „Jak poszło?” does – but not
 * while it stands for „Koniec pracy?” (`asks`, D1106): the question had that row before. The lines after its click (`DAY_DONE_LINE`, 10 s) come first, all of
 * them on view, in a quiet mode too (T6395): the close may have written blocks that never were, and brings lines of its own („Zadanie zrobione?” of each task
 * confirmed) – its „Cofnij” never waits behind them. Only the line of a newer click („<akcja> · Cofnij”) stands before them.
 */
export function barLines<L extends Pick<BarLine, 'id' | 'asks'>>(lines: readonly L[], quiet: boolean): { shown: L[]; extra: L[] } {
  const fit = quiet ? 1 : 2
  const done = lines.filter((l) => DAY_DONE_LINE.test(l.id))
  const first = done.length ? [...lines.filter((l) => l.id.startsWith('clickUndo:')), ...done] : []
  const folds = (l: L) => quiet && foldsInQuiet(l)
  const moved = lines.filter((l) => CHANGE_LINE.test(l.id))
  const later = new Set([...lines.filter(folds), ...moved.slice(1)].filter((l) => !first.includes(l)))
  const front = [...first, ...lines.filter((l) => !later.has(l) && !first.includes(l))]
  const n = Math.max(fit, first.length)
  return { shown: front.slice(0, n), extra: [...front.slice(n), ...lines.filter((l) => later.has(l))] }
}

/** The ids whose sighting a view on show writes: „Dalej?” and the given lines (those on view – `barLines`; a line in place of a question – that one's), only `SEEN_LINE`. */
export const seenIds = (question: Pick<BarLine, 'id'> | null | undefined, lines: readonly Pick<BarLine, 'id' | 'asks'>[]): string[] =>
  [question?.id, ...lines.map((l) => l.asks ?? l.id)].filter((x): x is string => !!x && SEEN_LINE.test(x))
