/**
 * Selecting many blocks and changing them together (D527–D531, ciąg Z) – what the axes and the columns share: the entries of the menu of the
 * right button „Zmień 4 bloki” (`blockMenu`, pure – ✓ / „—”, an entry that fits none of the selected is disabled with the reason in its
 * tooltip), the question of Del („Usunąć 4 bloków?”), the line over the selection („Zaznaczone: 4 · 3 h 20 min · energia …”) and the keys of the
 * blocks of several days („Tydzień”, „3 dni”).
 *
 * The change itself is not here: every pick of the menu goes to `runBlockGroup(view, ids, action, where)` (`groupRun.ts`) – the one place the logic
 * of the group changes (Z4-A) is joined to the screens.
 */
import { featureOn } from '@shared/model/features'
import type { CategoryKind, Costs } from '@shared/model/categories'
import { END_AT_LABEL, type EndAtRange } from '@shared/blockEnd'
import { clock, parseDuration } from '@shared/format'
import { groupCount } from '@shared/groupText'
import { groupSummary } from '@shared/groupSummary'
import { routineMinutes } from '@shared/model/routines'
import { triState } from '@shared/selection'
import { finishedLabel, shortTitle } from '@shared/widget'
import type { MenuEntry } from '../../components/ContextMenu'
import type { DeleteTarget } from '../../lib/deleteKey'
import type { MenuRule, RuleVerdict } from '@shared/engine/groupEdit'
import type { PermanentJudged, PermanentKind } from '@shared/engine/templatePermanent'
import { groupedCategoryOptions, type Names } from './blockView'

/** What a group change of blocks asks for (D528): each is applied to every selected block it fits, the rest is left and counted in the line (D529). */
export type GroupAction =
  /** A subcategory – the variant is dropped (a variant belongs to its category). */
  | { kind: 'category'; categoryId: string; variantId: string | null }
  /** A variant of the (common) subcategory; null – none. */
  | { kind: 'variant'; variantId: string | null }
  /** The cost (of the whole block, D695) of each block (null – the category's again, „Jak podkategoria”). */
  | { kind: 'cost'; costs: Costs | null }
  /** A routine (null – none) with its length (null – the length stays). */
  | { kind: 'routine'; routine: string | null; minutes: number | null }
  /** D1058, D1083: „Zaczyna i kończy się sam” of every block (null – „Jak podkategoria”: the subcategory's again). */
  | { kind: 'autoStart'; value: boolean | null }
  /** Every block by this many minutes: negative – earlier. */
  | { kind: 'shift'; minutes: number }
  /** „Przesuń resztę dnia o…” (N17, D584): the flexible blocks from the earliest selected one on, by this many minutes (negative – earlier); `late` – the button of „Nachodzi na „X”” (D1115: from their planned hours). */
  | { kind: 'shiftRest'; minutes: number; late?: true }
  /** To another day, every block keeps its hour (D367 pushes apart there). */
  | { kind: 'moveTo'; date: string }
  | { kind: 'cancel' }
  | { kind: 'park' }
  | { kind: 'remove' }

/** Where the blocks of an axis are: the day of „Dziś”, the version of a template („Tydzień” and „3 dni” – in the keys of the blocks). */
export type GroupWhere = { date: string } | { templateId: string; from: string }

/** The id the selection of the columns of several days gives a block: its day and its id (an id may repeat from day to day). */
export const blockKey = (date: string, id: string): string => `${date}|${id}`
export function parseBlockKey(key: string): { date: string; id: string } {
  const i = key.indexOf('|')
  return { date: key.slice(0, i), id: key.slice(i + 1) }
}

/** Where a block is in its day (`MenuBlock.state`). */
export type MenuState = 'open' | 'begun' | 'past' | 'off'

/** What the menu needs to know of a selected block. */
export interface MenuBlock {
  id: string
  categoryId: string
  variantId: string | null
  routine: string | null
  /** D1058, D1083: its own „Zaczyna i kończy się sam” (null – the subcategory's); left out – not known (the columns of „Tydzień”: no ✓). */
  autoStart?: boolean | null
  /** The cost (of the whole block) it has now (null – not known). */
  costs: Costs | null
  /** Where the block is in its day: still to come (`open`), begun (running, ran – D305, D336: not moved, cancelled nor parked), past without a start, or taken off the plan (parked, cancelled). */
  state: MenuState
  /** Its hour may be changed (`movable`: own hour, not begun, not a session, a lecture, nor a class of a „zjazd”, not passed). */
  movable: boolean
  /** A block of another day than today (the columns of „Tydzień”): „Odwołaj” and „Zaparkuj” are today's actions (the timer's). */
  notToday?: boolean
  /** A block of a day gone by (the columns of „Tydzień”): the rest of its day is history – „Przesuń resztę dnia o…” leaves it. */
  pastDay?: boolean
  /** Its day has no block the rest of the day moves (D736–D739 – any but sessions, lectures, classes, commutes, begun and taken off ones, T3706) from the earliest selected one on (the columns, T2494 – no engine's verdict there). */
  restNone?: boolean
  /** D1102: why the block cannot be made a series (`blockNotSeries`, a block outside the plan); left out – it can. */
  notSeries?: string
  /** D1119: what the block may keep for good in its template (`judgePermanent`); left out – no such entries (a template's version). */
  permanent?: PermanentJudged
}

/**
 * How the rules of the menu's entries take the selected blocks – the engine's `ruleVerdicts` on the view's model, once for the menu opened: how
 * many each takes and the reason of each one it leaves out (D529). None (no model of the view – the columns of „Tydzień”): the states of
 * `MenuBlock` decide (T1720).
 */
export type MenuJudge = (ids: readonly string[]) => Partial<Record<MenuRule, RuleVerdict>>

/** The things the menu offers to choose from. */
export interface MenuCtx {
  /** The subcategories by category of the tree (`groupedCategoryOptions`). */
  groups: ReadonlyArray<{ group: string; label: string; options: ReadonlyArray<{ value: string; label: string }> }>
  /** The variants of a subcategory (not archived). */
  variantsOf: (categoryId: string) => ReadonlyArray<{ id: string; name: string }>
  /** The kind of a subcategory (a routine is chosen for the blocks of the kind „rutyna” only). */
  kindOf: (categoryId: string) => CategoryKind | undefined
  routines: ReadonlyArray<{ id: string; name: string; minutes: number }>
  /** „Rutyny” are put away (D1130): neither „Rutyna” nor „Zapisz jako rutynę…”. */
  noRoutines?: true
  /** A template's block: no day actions (cancel, park, move to a day). */
  template?: boolean
  /** The engine's judgement of the selection (see `MenuJudge`); left out – the states of the blocks. */
  judge?: MenuJudge
  /** The view counted no costs of its blocks („Agenda”, the month – N18, T2614): their `costs` are unknown, not none – „Koszt…” is off (the window would show a false 0 and save over the real cost). Default: known. */
  costsKnown?: boolean
  /** „Dziś” of today (D669, D670, D675): the blocks running and today's blocks gone by not begun (`blockNowOf`); left out – neither entry. */
  now?: MenuNow
}

/** What the menu of „Dziś” knows of today now (D669, D670, D674, D675). */
export interface MenuNow {
  /** The blocks running – in front and behind (D675) – by id with their names: „Skończyłem: <nazwa>” on the menu of such a tile alone. */
  running: ReadonlyMap<string, string>
  /** Today's blocks gone by not begun „Odbył się wg planu” takes (`pastHappened` – D655's and, D674, those another block overlapped as planned). */
  past: ReadonlySet<string>
  /** D700: the running blocks' ranges of „Zakończ o…” (`blockNowOf`); left out – no such entry. */
  endAt?: ReadonlyMap<string, EndAtRange>
  /** D714: the block in front „Pauza” stops (as the bar's – `pausableFront`); null – none. */
  pausable?: string | null
  /** D714: today's paused blocks „Wznów” resumes – on the bar's conditions (`blockNowOf` `resumable`). */
  resumable?: ReadonlySet<string>
  /** D869: today's blocks not begun „Start” starts (those the block's panel offers „Start” for – `canStart`, never begun). */
  startable?: ReadonlySet<string>
}

/** D1058, D1083: the words of the entry – the block's panel's (`AutoFields` `AUTO_RUN_NAME`; this module imports no component). */
export const AUTO_RUN_LABEL = 'Zaczyna i kończy się sam'

/** D869: the entry of the menu that starts a block not begun – the word of the block's panel. */
export const START_LABEL = 'Start'
/** The entry of the pick mode on the phone (TEL6). */
export const PICK_LABEL = 'Zaznacz'

/** D670: the entry of the menu and the button of the block's panel for a block gone by not begun. */
export const HAPPENED_LABEL = 'Odbył się wg planu'
/** D714: „Pauza” and „Wznów” – the bar's words, in the menu of a tile and in the block's panel of „Dziś”. */
export const PAUSE_LABEL = 'Pauza'
export const RESUME_LABEL = 'Wznów'
/** A name in the menu's „Skończyłem: <nazwa>” is cut to this many characters (the bar cuts its own to the row). */
const FINISH_NAME_CHARS = 40

/** What the menu does besides the plain actions: the two that need a window of their own. */
export interface BlockMenuOn {
  action: (a: GroupAction) => void
  /** „Koszt…”: the window of the cost (the four numbers and „Jak podkategoria”). */
  cost: () => void
  /** „Przenieś na dzień…”: the window of the day. */
  moveTo: () => void
  /** D1101: „Na jutro” – beside „Przenieś na dzień…”, the same move without the window; `why` – off with that reason. */
  tomorrow?: { run: () => void; why?: string }
  /**
   * D1102: „Powtarzaj” of a block alone – a series at once, no panel (no end, the special days asked); `why` – off with that reason. Left
   * out – no entry (a template's version).
   */
  repeat?: { choices: ReadonlyArray<{ kind: string; label: string; run: () => void }>; why?: string }
  /** „Skopiuj do tygodni…” (N16, D634): the next 1, 2 or 4 weeks, or the window of weeks; left out – the screen has no copy of weeks. */
  copyWeeks?: (weeks: CopyWeekStep | 'pick') => void
  /**
   * „Zapisz jako szablon…” / „Zapisz jako rutynę…” (N15, D615): the windows of the save – left out where there are none (a template's version,
   * „Agenda”, the month); `why` – both off with that reason (blocks of several days).
   */
  saveAs?: { pick: (kind: 'template' | 'routine') => void; why?: string }
  /**
   * „Zapisz koszty na stałe w źródłach” (D657): the selection's manual costs to their sources at once; `why` – off with that reason (nothing to write). Left out
   * – no entry (a template's version, „Agenda”, the month: no tile's cost there).
   */
  sources?: { run: () => void; why?: string }
  /**
   * „Na stałe w szablonie” of a block alone (D1119): „Zapisz godzinę…” or „Zapisz blok na stałe w szablonie „X” od …” with the costs' save, „Odwołaj na stałe
   * w szablonie „X” od …” with „Odwołaj”; `why` – one entry, off with that reason. Left out – no entry (a template's version).
   */
  permanent?: { offers: ReadonlyArray<{ kind: PermanentKind; label: string; run: () => void }>; why?: string }
  /** „Skończyłem: <nazwa>” of a running block (D669, D675, with `MenuCtx.now`): the bar's action – its „Cofnij” in the bar. */
  finish?: (id: string) => void
  /** „Odbył się wg planu” of the selected blocks gone by not begun (D670, with `MenuCtx.now`): one write, one „Cofnij”. */
  happened?: (ids: string[]) => void
  /** „Zakończ o…” of a running block (D700, with `MenuCtx.now.endAt`): the hour typed – a reason it is refused (the field stays), or nothing (done). */
  finishAt?: (id: string, text: string) => string | void
  /** D869: „Start” of a block not begun (`MenuCtx.now.startable`) – the panel's start. */
  start?: (id: string) => void
  /** The phone (TEL6): „Zaznacz” – the screen's pick mode; right after „Start” / „Usuń” (D869). Left out – no such entry. */
  pick?: () => void
  /** D714: „Pauza” of the block in front (`MenuCtx.now.pausable`) – the bar's action. */
  pause?: (id: string) => void
  /** D714: „Wznów” of a paused block (`MenuCtx.now.resumable`). */
  resume?: (id: string) => void
  /**
   * D953 a: „Dodaj blok równolegle” of a block alone – `add` opens a new block's draft in its group (as a block dropped onto it, D492); `why` – the
   * reason it is off (nothing may stand beside that block), else undefined. Left out – no entry (a screen without drafts there).
   */
  parallel?: { add: (id: string) => void; why: (id: string) => string | undefined }
}

/** D1101: the move to the day after today – the menu's entry and the button of the phone's sheet footer. */
export const TOMORROW_LABEL = 'Na jutro'
/** D1101: why „Na jutro” is off – every selected block is on that day. */
export const TOMORROW_THERE_TEXT = 'To już jest jutro'

/** D953 a: the entry of the menu that adds a block beside the block (in its parallel group). */
export const PARALLEL_LABEL = 'Dodaj blok równolegle'
/** D953 a: why „Dodaj blok równolegle” is off – the block is past, ended or taken off the plan (as „Zaplanuj…” beside it, D694). */
export const PARALLEL_OFF_TEXT = 'Obok tego bloku nic już nie stanie – minął albo jest zdjęty z planu'
/** D967: the grey line under „Odwołaj” – what happens with the block, in one sentence. */
export const CANCEL_NOTE = 'Blok zniknie z planu dnia – nie odbędzie się'
/** D967, D1040: the grey line under „Zaparkuj” – the block waits in the list „Zaparkowane” of the day (begun or not, with what is left of it): taken from there today, else it goes on to tomorrow at 04:00. */
export const PARK_NOTE = 'Blok czeka w „Zaparkowanych” – weźmiesz go stamtąd dziś albo przejdzie na jutro'

/**
 * D966: the main action of a block's panel on the phone (its sheet's footer) – the menu's, by the same conditions and words: „Skończyłem: <nazwa>”
 * of a running block (in front or behind), „Wznów” of one paused the bar would resume, „Start” of one not begun today; null – none.
 */
export function blockMainAction(now: MenuNow | undefined, id: string): { kind: 'finish' | 'resume' | 'start'; label: string } | null {
  const running = now?.running.get(id)
  if (running != null) return { kind: 'finish', label: finishedLabel(shortTitle(running, FINISH_NAME_CHARS)) }
  if (now?.resumable?.has(id)) return { kind: 'resume', label: RESUME_LABEL }
  if (now?.startable?.has(id)) return { kind: 'start', label: START_LABEL }
  return null
}

/** The entry of D657 (T3094) – right after „Koszt…”. */
export const SOURCES_LABEL = 'Zapisz koszty na stałe w źródłach'

/** D1119: the entry when a block keeps nothing in a template – off, with the reason. */
export const PERMANENT_LABEL = 'Na stałe w szablonie'

/** D1119: the entries of `kinds`, or (`off`) the one that is off when the block keeps nothing. */
function permanentEntries(on: BlockMenuOn['permanent'], kinds: readonly PermanentKind[], off = false): MenuEntry[] {
  if (!on) return []
  if (on.why) return off ? [{ label: PERMANENT_LABEL, disabled: on.why, testId: 'block-menu-permanent' }] : []
  return on.offers.filter((o) => kinds.includes(o.kind)).map((o): MenuEntry => ({ label: o.label, onPick: o.run, testId: `block-menu-permanent-${o.kind}` }))
}

/** The title of the menu: „Zmień 4 bloki”. */
export const blockMenuTitle = (n: number): string => `Zmień ${groupCount(n, 'block')}`

/** The question of Del for a selection of two or more: „Usunąć 4 bloki?” (Enter removes) – the target the screens give Del. */
export const removeBlocksTarget = (n: number, run: () => unknown): DeleteTarget => ({ title: `Usunąć ${groupCount(n, 'block')}?`, yes: 'Usuń', run })

/** The steps of „Przesuń o…” (minutes). */
export const SHIFT_STEPS = [5, 15, 30, 60] as const

/** The quick choices of „Skopiuj tydzień do…” and „Skopiuj do tygodni…” (N16): this many weeks after the week copied from. */
export const COPY_WEEK_STEPS = [1, 2, 4] as const
export type CopyWeekStep = (typeof COPY_WEEK_STEPS)[number]
/** „Następny tydzień”, „2 następne tygodnie”, „4 następne tygodnie”. */
export const copyStepLabel = (n: CopyWeekStep): string => (n === 1 ? 'Następny tydzień' : `${n} następne tygodnie`)

const NONE_BEGUN = 'Żaden blok nie jest niezaczęty'
const NONE_MOVABLE = 'Żaden blok nie ma godziny, którą da się przesunąć (zaczęte, sesje, wykłady i bloki za kotwicą zostają)'
const ALL_PAST = 'Wszystkie wybrane bloki już minęły'
const ALL_OFF = 'Wszystkie wybrane bloki są już zdjęte z planu (zaparkowane albo odwołane)'
const NONE_OPEN = 'Żaden z wybranych bloków nie jest do zrobienia (zaczęte, minione albo zdjęte z planu)'
const NOT_TODAY = 'Odwołać i zaparkować można tylko dzisiejsze bloki'
const COSTS_UNKNOWN = 'Koszt zmienisz w „Tygodniu”, „3 dniach” albo w „Dziś”'
const ROUTINE_ONLY = 'Rutynę wybierzesz tylko blokom podkategorii z rodzaju „rutyna”'
// D736–D739: the rest moves blocks of every kind – only these stay (`restStaysKind`: a session, a lecture, a class – of a „zjazd”, remote, stationary –, a commute).
const NONE_REST = 'Po tych blokach nie ma bloków do przesunięcia (zaczęte, sesje, wykłady, zajęcia i dojazdy zostają)'
const ALL_PAST_DAYS = 'Wszystkie wybrane bloki są z minionych dni'

/** The words of a menu's entry none of the blocks takes, by the one reason they all have (`SkipWhy` of the engine). */
const WHY_TEXT: Readonly<Record<string, string>> = {
  zaczęty: NONE_BEGUN,
  miniony: ALL_PAST,
  zdjęty: ALL_OFF,
  'nie dziś': NOT_TODAY,
  skończony: 'Wszystkie wybrane bloki już się skończyły',
  'nie rutyna': ROUTINE_ONLY,
  stały: 'Blok stały się nie parkuje – „Skończyłem” go kończy',
  'nie ma': 'Tych bloków nie ma już w planie dnia'
}

/**
 * Why a rule takes none of the selected blocks by the engine's verdict (undefined – it takes one, or no verdict): the reason they all share in words,
 * the blocks without an hour to move (`place`), else the reasons, once each.
 */
function verdictWhy(v: RuleVerdict | undefined, place = false): string | undefined {
  if (!v || v.take > 0) return undefined
  const whys = [...new Set(v.skipped)]
  if (whys.length === 1 && WHY_TEXT[whys[0]!]) return WHY_TEXT[whys[0]!]
  if (place) return NONE_MOVABLE
  return whys.length ? `Żaden z wybranych bloków jej nie przyjmie (${whys.join(', ')})` : 'Żaden z wybranych bloków jej nie przyjmie'
}

/** Why no selected block is open (the change of the hour, cancelling and parking fit only those): the reason that says what they all are. */
function noneOpenWhy(blocks: readonly MenuBlock[]): string {
  if (blocks.every((b) => b.state === 'begun')) return NONE_BEGUN
  if (blocks.every((b) => b.state === 'past')) return ALL_PAST
  if (blocks.every((b) => b.state === 'off')) return ALL_OFF
  return NONE_OPEN
}

/** D1102: the word of the panel's field. */
export const REPEAT_LABEL = 'Powtarzaj'
/** D1102: why „Powtarzaj” is off for a selection of more than one block. */
export const REPEAT_ONE_TEXT = 'Serię zakładasz dla jednego bloku'
/** D1102: why „Powtarzaj” is off for a block that is not in the plan (begun outside it) or taken off it. */
export const REPEAT_OUTSIDE_TEXT = 'Blok zaczęty poza planem nie powtarza się w serii.'
export const REPEAT_OFF_TEXT = 'Blok zdjęty z planu nie powtarza się w serii.'

function repeatEntry(on: BlockMenuOn['repeat']): MenuEntry[] {
  if (!on) return []
  if (on.why) return [{ label: REPEAT_LABEL, disabled: on.why, testId: 'block-menu-repeat' }]
  return [{ label: REPEAT_LABEL, testId: 'block-menu-repeat', submenu: on.choices.map((c): MenuEntry => ({ label: c.label, onPick: c.run, testId: `block-menu-repeat-${c.kind}` })) }]
}

/** D1101: „Na jutro” takes the blocks „Przenieś na dzień…” takes; off with its reason, else with its own. */
function tomorrowEntry(on: BlockMenuOn['tomorrow'], moveWhy: string | undefined): MenuEntry[] {
  if (!on) return []
  const why = moveWhy ?? on.why
  return [why ? { label: TOMORROW_LABEL, disabled: why, testId: 'block-menu-tomorrow' } : { label: TOMORROW_LABEL, onPick: on.run, testId: 'block-menu-tomorrow' }]
}

const checked = (values: boolean[]): { check?: 'all' | 'some' } => {
  const s = triState(values)
  return s === 'none' ? {} : { check: s }
}

/**
 * The entries of „Zmień N bloków” (D528) for the `blocks` selected: „Podkategoria” and „Wariant” (✓ for the value all of them have, „—” for some;
 * the variants of the one subcategory the blocks share), „Koszt…”, „Rutyna” (for the blocks of the kind „rutyna”), „Przesuń o…” (later / earlier
 * by 5, 15, 30, 60 min or a number of the hand), „Przesuń resztę dnia o…” (N17 – the same steps for the flexible blocks from the earliest selected one
 * on), „Przenieś na dzień…” with „Na jutro” beside it (D1101, `on.tomorrow`), „Odwołaj”, „Zaparkuj”, „Skopiuj do tygodni…” (N16 – only with `on.copyWeeks`), „Zapisz koszty na stałe w źródłach” (D657 – right after
 * „Koszt…”, only with `on.sources`), „Zapisz godzinę / blok na stałe w szablonie „X” od …” beside it and „Odwołaj na stałe…” under „Odwołaj” (D1119, `on.permanent`), „Zapisz jako szablon…” and „Zapisz jako rutynę…”
 * (N15 – where the screen gives `on.saveAs`) – a template has no rest of the day, cancelling, parking nor move to a day. Nothing is forbidden (D72): the blocks a change does not concern are left by it and counted in the line.
 * At the top (D869): „Start” of a block alone not begun today (`ctx.now.startable` with `on.start`) and „Dodaj blok równolegle” (D953 a, `on.parallel`), then the
 * phone's „Zaznacz” (`on.pick`); „Usuń” – the last entry, after a line, in the colour of a warning (D967, replaces D869's place of it); under „Odwołaj” and
 * „Zaparkuj” a grey line says what happens with the block (`note`).
 * Today's „Dziś” (`ctx.now` with `on.finish` / `on.happened`, 1.39.0) begins it with what the moment asks: „Skończyłem: <nazwa>” on a running tile
 * alone – in front or behind (D669, D675) – with „Zakończ o…” (D700: a field of an hour from its start to now in its submenu), and „Odbył się wg planu”
 * for the selected blocks gone by not begun (D670, D674).
 */
export function blockMenu(blocks: readonly MenuBlock[], ctx: MenuCtx, on: BlockMenuOn): MenuEntry[] {
  const categories = [...new Set(blocks.map((b) => b.categoryId))]
  const variants = categories.length === 1 ? ctx.variantsOf(categories[0]!) : []
  const routineBlocks = blocks.filter((b) => ctx.kindOf(b.categoryId) === 'routine')
  const open = blocks.filter((b) => b.state === 'open')
  const ids = blocks.map((b) => b.id)
  const noneWhy = noneOpenWhy(blocks)
  const statesMove = !open.length ? noneWhy : !open.some((b) => b.movable) ? NONE_MOVABLE : undefined
  const statesDay = !open.length ? noneWhy : !open.some((b) => !b.notToday) ? NOT_TODAY : undefined
  // The engine's verdicts on the view's model, one pass (T1720); without them – the states of the blocks.
  const v = ctx.judge?.(ids)
  const moveWhy = v ? verdictWhy(v.place, true) : statesMove
  const dayWhy = v ? verdictWhy(v.day) : statesDay
  // D682: „Zaparkuj” by its own verdict – it takes a running (not fixed) and a paused block too; without the engine's verdicts as „Odwołaj”.
  const parkWhy = v ? verdictWhy(v.park ?? v.day) : statesDay
  const fieldWhy = verdictWhy(v?.fields)
  const costWhy = ctx.costsKnown === false ? COSTS_UNKNOWN : verdictWhy(v?.cost)
  const routineWhy = verdictWhy(v?.routine)
  const autoWhy = verdictWhy(v?.autoStart)
  // The rest of the day (N17): any selected block says where it starts – only a day gone by, or no block of the rest after them (D736), leaves nothing.
  const restWhy = v
    ? v.rest && v.rest.take === 0
      ? v.rest.skipped.includes('miniony')
        ? ALL_PAST
        : NONE_REST
      : undefined
    : blocks.length && blocks.every((b) => b.pastDay)
      ? ALL_PAST_DAYS
      : blocks.length && blocks.every((b) => b.pastDay || b.restNone)
        ? NONE_REST
        : undefined

  const shiftBy = (kind: 'shift' | 'shiftRest', sign: 1 | -1, name: string, testId: string): MenuEntry => ({
    label: name,
    testId,
    submenu: [
      ...SHIFT_STEPS.map((m): MenuEntry => ({ label: `${m} min`, onPick: () => on.action({ kind, minutes: sign * m }), testId: `${testId}-${m}` })),
      {
        kind: 'field',
        label: 'Własna liczba minut',
        placeholder: 'np. 45, 1:30',
        onSubmit: (text) => {
          const p = parseDuration(text)
          if (!p.ok) return p.message
          on.action({ kind, minutes: sign * p.value })
        },
        testId: `${testId}-own`
      }
    ]
  })

  const categoryEntry: MenuEntry = fieldWhy
    ? { label: 'Podkategoria', disabled: fieldWhy, testId: 'block-menu-category' }
    : {
        label: 'Podkategoria',
        testId: 'block-menu-category',
        submenu: ctx.groups.map(
          (g): MenuEntry => ({
            label: g.label,
            testId: `block-menu-group-${g.group}`,
            submenu: g.options.map((o): MenuEntry => ({ label: o.label, ...checked(blocks.map((b) => b.categoryId === o.value)), onPick: () => on.action({ kind: 'category', categoryId: o.value, variantId: null }), testId: `block-menu-category-${o.value}` }))
          })
        )
      }
  const variantWhy = categories.length !== 1 ? 'Bloki mają różne podkategorie – wariant wybierzesz dla jednej' : (fieldWhy ?? (!variants.length ? 'Ta podkategoria nie ma wariantów' : undefined))
  const variantEntry: MenuEntry = variantWhy
    ? { label: 'Wariant', disabled: variantWhy, testId: 'block-menu-variant' }
    : {
        label: 'Wariant',
        testId: 'block-menu-variant',
        submenu: [
          { label: 'Bez wariantu', ...checked(blocks.map((b) => b.variantId == null)), onPick: () => on.action({ kind: 'variant', variantId: null }), testId: 'block-menu-variant-none' },
          ...variants.map((v): MenuEntry => ({ label: v.name, ...checked(blocks.map((b) => b.variantId === v.id)), onPick: () => on.action({ kind: 'variant', variantId: v.id }), testId: `block-menu-variant-${v.id}` }))
        ]
      }
  const sources = on.sources
  const routineDisabled = !routineBlocks.length ? ROUTINE_ONLY : routineWhy
  const routineEntry: MenuEntry = routineDisabled
    ? { label: 'Rutyna', disabled: routineDisabled, testId: 'block-menu-routine' }
    : {
        label: 'Rutyna',
        testId: 'block-menu-routine',
        submenu: [
          { label: 'Bez rutyny', ...checked(routineBlocks.map((b) => b.routine == null)), onPick: () => on.action({ kind: 'routine', routine: null, minutes: null }), testId: 'block-menu-routine-none' },
          ...ctx.routines.map((r): MenuEntry => ({ label: r.name, ...checked(routineBlocks.map((b) => b.routine === r.id)), onPick: () => on.action({ kind: 'routine', routine: r.id, minutes: r.minutes > 0 ? r.minutes : null }), testId: `block-menu-routine-${r.id}` }))
        ]
      }
  // D1058, D1083: „Zaczyna i kończy się sam” – „Jak podkategoria”, „Tak”, „Nie” (✓ only where the blocks' own values are known).
  const autoKnown = blocks.every((b) => b.autoStart !== undefined)
  const autoMark = (want: boolean | null) => (autoKnown ? checked(blocks.map((b) => (b.autoStart ?? null) === want)) : {})
  const autoEntry: MenuEntry = autoWhy
    ? { label: AUTO_RUN_LABEL, disabled: autoWhy, testId: 'block-menu-auto-start' }
    : {
        label: AUTO_RUN_LABEL,
        testId: 'block-menu-auto-start',
        submenu: [
          { label: 'Jak podkategoria', ...autoMark(null), onPick: () => on.action({ kind: 'autoStart', value: null }), testId: 'block-menu-auto-start-inherit' },
          { label: 'Tak', ...autoMark(true), onPick: () => on.action({ kind: 'autoStart', value: true }), testId: 'block-menu-auto-start-yes' },
          { label: 'Nie', ...autoMark(false), onPick: () => on.action({ kind: 'autoStart', value: false }), testId: 'block-menu-auto-start-no' }
        ]
      }
  const entries: MenuEntry[] = [
    categoryEntry,
    variantEntry,
    costWhy ? { label: 'Koszt…', disabled: costWhy, testId: 'block-menu-cost' } : { label: 'Koszt…', onPick: on.cost, testId: 'block-menu-cost' },
    ...(sources ? [sources.why ? { label: SOURCES_LABEL, disabled: sources.why, testId: 'block-menu-cost-sources' } : { label: SOURCES_LABEL, onPick: sources.run, testId: 'block-menu-cost-sources' }] : []),
    // D1119: the same for the hour of the block and for a block of yours.
    ...permanentEntries(on.permanent, ['hour', 'add'], true),
    ...(ctx.noRoutines ? [] : [routineEntry]),
    autoEntry,
    ...repeatEntry(on.repeat),
    { kind: 'separator' },
    moveWhy
      ? { label: 'Przesuń o…', disabled: moveWhy, testId: 'block-menu-shift' }
      : { label: 'Przesuń o…', testId: 'block-menu-shift', submenu: [shiftBy('shift', 1, 'Później o…', 'block-menu-later'), shiftBy('shift', -1, 'Wcześniej o…', 'block-menu-earlier')] }
  ]
  // D1062: the steps of the rest say „Resztę” – the same „Później o…” as „Przesuń o…” right above swapped unseen on the pointer's way (14.12).
  // D584: the rest of a day is for „Dziś”, „Tydzień” and „3 dni” – not a template nor „Agenda” and the month (no axis of the day; they count no costs – `costsKnown`).
  if (!ctx.template && ctx.costsKnown !== false) {
    entries.push(
      restWhy
        ? { label: 'Przesuń resztę dnia o…', disabled: restWhy, testId: 'block-menu-rest' }
        : { label: 'Przesuń resztę dnia o…', testId: 'block-menu-rest', submenu: [shiftBy('shiftRest', 1, 'Resztę później o…', 'block-menu-rest-later'), shiftBy('shiftRest', -1, 'Resztę wcześniej o…', 'block-menu-rest-earlier')] },
      moveWhy ? { label: 'Przenieś na dzień…', disabled: moveWhy, testId: 'block-menu-moveto' } : { label: 'Przenieś na dzień…', onPick: on.moveTo, testId: 'block-menu-moveto' },
      ...tomorrowEntry(on.tomorrow, moveWhy),
      // D967: a grey line under each – what happens with the block (a disabled one shows its reason there instead).
      dayWhy ? { label: 'Odwołaj', disabled: dayWhy, note: CANCEL_NOTE, testId: 'block-menu-cancel' } : { label: 'Odwołaj', note: CANCEL_NOTE, onPick: () => on.action({ kind: 'cancel' }), testId: 'block-menu-cancel' },
      parkWhy ? { label: 'Zaparkuj', disabled: parkWhy, note: PARK_NOTE, testId: 'block-menu-park' } : { label: 'Zaparkuj', note: PARK_NOTE, onPick: () => on.action({ kind: 'park' }), testId: 'block-menu-park' }
    )
  }
  // D1119: „Odwołaj” of every day from the date in it (under the day's own where the view has one).
  entries.push(...permanentEntries(on.permanent, ['cancel']))
  // N16 (D634): the copy of the selected blocks to other weeks – only where the screen gives it (the columns of „Tydzień” and „3 dni”); never disabled (D72), the line says what was not copied.
  const copyWeeks = on.copyWeeks
  if (copyWeeks) entries.push({ label: 'Skopiuj do tygodni…', testId: 'block-menu-copyweeks', submenu: [...COPY_WEEK_STEPS.map((n): MenuEntry => ({ label: copyStepLabel(n), onPick: () => copyWeeks(n), testId: `block-menu-copyweeks-${n}` })), { label: 'Wybierz tygodnie…', onPick: () => copyWeeks('pick'), testId: 'block-menu-copyweeks-pick' }] })
  const save = on.saveAs
  if (save) {
    const entry = (kind: 'template' | 'routine', label: string, testId: string): MenuEntry => (save.why ? { label, disabled: save.why, testId } : { label, onPick: () => save.pick(kind), testId })
    entries.push({ kind: 'separator' }, entry('template', 'Zapisz jako szablon…', 'block-menu-save-template'), ...(ctx.noRoutines ? [] : [entry('routine', 'Zapisz jako rutynę…', 'block-menu-save-routine')]))
  }
  // D869 (T4645) – at the top: „Start” of a block alone not begun (today's „Dziś”), reached without a scroll (the phone's sheet of the menu), right under it
  // D953 a's „Dodaj blok równolegle” (on top without „Start”); then the phone's „Zaznacz”, then what the moment asks. D967 (T5290): „Usuń” – the last entry,
  // after a line, in the colour of a warning. None of the top ones nor „Usuń” has the focus of a menu just opened (T4653): the right button or Shift+F10
  // and Enter on a computer never removes nor starts – it stands where it stood before D869.
  const top: MenuEntry[] = []
  const lone = blocks.length === 1 ? blocks[0]!.id : null
  const start = on.start
  if (lone != null && start && ctx.now?.startable?.has(lone) && !ctx.now.resumable?.has(lone)) top.push({ label: START_LABEL, onPick: () => start(lone), skipFocus: true, testId: 'block-menu-start' })
  const parallel = on.parallel
  if (lone != null && parallel) {
    const why = parallel.why(lone)
    top.push(why ? { label: PARALLEL_LABEL, disabled: why, skipFocus: true, testId: 'block-menu-parallel' } : { label: PARALLEL_LABEL, onPick: () => parallel.add(lone), skipFocus: true, testId: 'block-menu-parallel' })
  }
  const pick: MenuEntry[] = on.pick ? [{ label: PICK_LABEL, onPick: on.pick, skipFocus: true, testId: 'block-menu-pick' }] : []
  // D669, D670, D675 – then: what today's block is for now. „Skończyłem: <nazwa>” on a running tile alone (in front or behind); „Odbył się wg planu” for those of the
  // selected gone by not begun (the others are left – never off with a reason: an entry of today's moment, not of every block).
  const now = ctx.now
  const first: MenuEntry[] = []
  const one = blocks.length === 1 ? blocks[0]!.id : null
  const running = one != null ? now?.running.get(one) : undefined
  const finish = on.finish
  if (one != null && running != null && finish) first.push({ label: finishedLabel(shortTitle(running, FINISH_NAME_CHARS)), onPick: () => finish(one), testId: 'block-menu-finish' })
  // D714: „Pauza” of the tile alone running in front (the bar's rule), „Wznów” of one paused.
  const pause = on.pause
  if (one != null && now?.pausable === one && pause) first.push({ label: PAUSE_LABEL, onPick: () => pause(one), testId: 'block-menu-pause' })
  const resume = on.resume
  if (one != null && now?.resumable?.has(one) && resume) first.push({ label: RESUME_LABEL, onPick: () => resume(one), testId: 'block-menu-resume' })
  // D700: „Zakończ o…” of a running tile alone – the field of the hour, from its start to now (first: the planned end, at most now).
  const range = one != null ? now?.endAt?.get(one) : undefined
  const finishAt = on.finishAt
  if (one != null && range && finishAt) {
    const span = `${clock(range.from % 1440)}–${clock(range.to % 1440)}`
    first.push({ label: END_AT_LABEL, testId: 'block-menu-end-at', submenu: [{ kind: 'field', label: `Godzina końca (${span})`, initial: clock(range.initial % 1440), placeholder: span, onSubmit: (text) => finishAt(one, text), testId: 'block-menu-end-at-field' }] })
  }
  const past = now ? ids.filter((id) => now.past.has(id)) : []
  const happened = on.happened
  if (past.length && happened) first.push({ label: HAPPENED_LABEL, onPick: () => happened(past), testId: 'block-menu-happened' })
  const remove: MenuEntry = { label: 'Usuń', onPick: () => on.action({ kind: 'remove' }), danger: true, skipFocus: true, testId: 'block-menu-remove' }
  return [...[top, pick, first, entries].filter((g) => g.length).flatMap((g, i) => (i ? [{ kind: 'separator' } as MenuEntry, ...g] : g)), { kind: 'separator' }, remove]
}

/** The line over a selection of blocks (D527): „Zaznaczone: 4 · 3 h 20 min · energia −18 G · …” – null for fewer than two. `energy` – the module is on. */
export function blockSummary(tiles: ReadonlyArray<{ startMin: number; endMin: number; cost?: { costs: Costs } | null }>, energy: boolean): string | null {
  return groupSummary(
    tiles.map((t) => ({ minutes: t.endMin - t.startMin, costs: t.cost?.costs ?? null })),
    { energy }
  )
}

/** The ids by start (the order of Shift+click and Shift+arrows on an axis): ties keep the order they came in. */
export const byStart = <T extends { id: string; startMin: number }>(tiles: readonly T[]): T[] => [...tiles].sort((a, b) => a.startMin - b.startMin)

/**
 * The key of a column of days for the order of Shift (D527): the blocks of the days in the order of time – the day, then the start. The key of
 * each block is `blockKey(date, id)`.
 */
export function weekOrder(days: ReadonlyArray<{ date: string; blocks: ReadonlyArray<{ id: string; startMin: number }> }>): string[] {
  return days.flatMap((d) => byStart(d.blocks).map((b) => blockKey(d.date, b.id)))
}

/** What the menu offers to choose from, by the names of the screen: the subcategories by category, their variants, the routines not archived. */
export function menuCtxOf(names: Pick<Names, 'rd' | 'settings' | 'routines'>, template = false): MenuCtx {
  return {
    groups: groupedCategoryOptions(names),
    variantsOf: (categoryId) => (names.settings.categories[categoryId]?.variants ?? []).filter((v) => !v.archived).map((v) => ({ id: v.id, name: v.name })),
    kindOf: (categoryId) => names.settings.categories[categoryId]?.kind,
    routines: names.routines.filter((r) => !r.archived).map((r) => ({ id: r.id, name: r.name, minutes: routineMinutes(r) })),
    ...(featureOn(names.rd, 'routines') ? {} : { noRoutines: true as const }),
    template
  }
}

/**
 * The focus is on the axis, or on no element at all (the body): the keys of the selection of an axis are heard there – never from the panel beside it,
 * nor from what stands in the axis' root without being the axis (`data-no-axis`: the handle of the pools, D883 – T4697).
 */
export function onAxis(e: KeyboardEvent): boolean {
  const t = e.target
  return t === document.body || t === document.documentElement || (t instanceof Element && t.closest('[data-axis]') != null && t.closest('[data-no-axis]') == null)
}
