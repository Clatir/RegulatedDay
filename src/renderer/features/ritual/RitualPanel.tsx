/**
 * The closing ritual (spec „Rytuał zamknięcia”, D318, D907, D912): the day's rows as one list by the time of day – each with
 * its choices and what its ✓ changes for the day – then the felt cost („Jak minął dzień?” and the day's blocks, `FeltCard`), the blocks
 * not done, tomorrow's line (D1112) and „Zamknij dzień”. Rows left without a choice stay as written – but for the blocks „bez zapisu” (D1097): the main button
 * („Zamknij dzień · 9 według planu”, Ctrl+Enter) and the day's answer take them as done by their plan in the same write; „Zamknij bez nich” leaves them too.
 * The main process counts the ritual (its helper process) and writes every answer to the day's log.
 *
 * The keys of the card (D912, the computer only – not in `CompactContext`): heard by the card itself while the focus is in it and not in
 * a field (`onKey`; no listener of the window): ↑ ↓ – a row, Enter – „Zgadza się” of the row with the focus, 1 / 2 / 3 – the day's answer
 * (the list's rows and its selection take them first, `FeltCard`), Ctrl+Enter – „Zamknij dzień” the way its button goes.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { namingOf } from '@shared/engine/context'
import { namedById, type NamingDay } from '@shared/blockName'
import { feltItemName, type FeltItem } from '@shared/engine/felt'
import type { OutcomeChange } from '@shared/engine/outcome'
import type { RitualEffect, RitualRow, RitualValue, RitualView } from '@shared/engine/ritual'
import { atOf, gridOf } from '@shared/engine/grid'
import { countLabel, durationLabel, logicalClock, plural } from '@shared/format'
import { MAX_FELT_IDS, type FeltCost } from '@shared/model/events'
import { categoryName, NO_PERSON_WORD } from '@shared/model/rd'
import { ASK_CANCEL_TEXT, CARRIED_GONE, carriedWaits, parkedDetail, parkedItems } from '@shared/engine/parked'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { logicalDayOf, logicalMinuteOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import type { EventIn, RawRecord } from '@shared/api'
import { useCompact } from '../../components/compact'
import { cx } from '../../components/ui'
import { isEditable } from '../../lib/deleteKey'
import { modalOpen } from '../../lib/escape'
import { logEvents, useData } from '../../store/data'
import type { DayModel } from '../../store/day'
import { openDay, toast, undoToast, useUi } from '../../store/ui'
import { CLOSE_WITHOUT_TEXT, closeDayLabel } from '@shared/widget'
import { blockName, nameById, type Names } from '../plan/blockView'
import { PersonChoice } from '../cases/CasesPage'
import { CasesLeftLine, CasesRitualPart } from '../cases/CasesRitual'
import { guardClock, HOLD_MAX_MS, type ReadWaiters, sayRefused, SETTLE_MS, useKeyGuard, useReadWaiters, useSettled } from './answerGuard'
import { DayTime, typedOf, useTypedTime } from './dayTime'
import { FeltCard } from './FeltCard'
import { feltReset, feltResetText, NOTHING_TO_RESET_TEXT, feltRestoreEvents, pickedFeel, ritualKey, rowStep, takesOff } from './ritualCard'
import { offerUndo } from './UnclosedDays'
import { useWrites } from './useWrites'
import { bulkChoice, bulkLabel, changesOutcome, GROUP_ORDER, GROUP_TITLE, groupOf, foldedLine, happenedLabel, happenedRows, untouched, type RitualGroup } from './ritualGroups'
import { confirmedText, undoConfirmPast } from '../today/ConfirmPast'
import { DayClose } from './DayClose'
import { TomorrowLine } from './TomorrowLine'
import { MoveDialog } from '../today/MoveDialogs'
import { modelOf } from '../week/weekCaseDrop'
import { parkedMoveBlock } from '../today/ParkedList'

const BOUNDARY: Record<string, string> = { kept: 'dotrzymana', broken: 'niedotrzymana', noData: 'bez danych' }
/** The rows ↑ ↓ go over (D912): the rows to choose and the rows of the unfolded list of blocks, in the order of the card. */
const ROW = '[data-ritual-row]'
/** The focus of a row the keys moved to (D912): a ring of the lamp, outside the row – only from the keys (`focus-visible`). */
const ROW_FOCUS = 'rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lamp'

/** The focus went away with the element that had it (or was never in the page): nothing has it but the page itself. */
function focusLost(): boolean {
  const a = document.activeElement
  return !a || a === document.body || !a.isConnected
}

/** Where the focus goes back after an answer of a row or the close (T5123): its row, else the row now in its place, else the card. */
interface KeepFocus {
  row: string | null
  /** Its place among the card's rows when it was answered (-1 – none: the card). */
  index: number
  /** How many reads of the ritual had begun when the write ended (null – it goes): kept until a read after it. */
  after: number | null
}

/** What a ✓ changes for the day, in words (spec „wymienia każdą nagrodę albo pulę, którą zmienia”). */
function changeText(c: OutcomeChange): string {
  switch (c.kind) {
    case 'boundary':
      return `granica ${BOUNDARY[c.after]} zamiast ${BOUNDARY[c.before]}`
    case 'regen':
      return `regeneracja ${c.after ? 'osiągnięta' : 'nieosiągnięta'} (${durationLabel(c.towardMin)} z ${durationLabel(c.requiredMin)})`
    case 'projects':
      return `projekty ${c.deltaMin > 0 ? '+' : '−'}${durationLabel(Math.abs(c.deltaMin))} z limitu ${durationLabel(c.limitMin)}`
    case 'pool':
      return `pula ${c.deltaMin > 0 ? '+' : '−'}${durationLabel(Math.abs(c.deltaMin))}`
  }
}

/** What a close changes, in words without the label („granica dotrzymana …, projekty …”, „bez zmian”, „(prognoza)”). */
export function effectWords(e: RitualEffect | undefined): string | null {
  if (!e) return null
  return `${e.changes.length ? e.changes.map(changeText).join(', ') : 'bez zmian'}${e.forecast ? ' (prognoza)' : ''}`
}

/**
 * What the ritual's close changes (D1063, D1097): of the main button – with the blocks „bez zapisu” by their plan when there are any; „Zamknij bez nich” in
 * brackets when it changes something else („granica dotrzymana …; bez nich: bez zmian”).
 */
export function summaryWords(view: Pick<RitualView, 'asWritten' | 'byPlan'>): string {
  const without = effectWords(view.asWritten) ?? 'bez zmian'
  const main = view.byPlan ? effectWords(view.byPlan) : null
  return main == null || main === without ? without : `${main}; bez nich: ${without}`
}

/** D1000: „co się zmieni:” (the glossary's „Co się zmieni”) – what the close changes, before the click. */
export function effectText(e: RitualEffect | undefined): string | null {
  const words = effectWords(e)
  return words == null ? null : `co się zmieni: ${words}`
}

/** „dzień zamknięty o …” – the close's instant is a minute of the day (its index), never milliseconds. */
export const closedText = (date: string, idx: number): string => `dzień zamknięty o ${logicalClock(logicalMinuteOf(date, atOf(gridOf(date), idx)))}`

/** A row still waiting for your choice – `ritualGroups.ts` (the card's groups need it too). */
export { untouched }

/** How many days a carried block is followed by the moves of its days (`movedTo`) – a chain longer is named „blok”. */
const CARRIED_HOPS = 7

/** A carried block to name: its day after 04:00 and its id there (`RitualRow.carriedTo`, `carriedBlock`). */
export const carriedKey = (to: string, block: string): string => `${to}:${block}`

/**
 * 1.64.0-ZP.5: the carried rows whose block this day cannot name (D1051) – the move at 04:00 took a block of your own out of this day's file, so neither
 * its plan nor its snapshot names it any more; its new day (`carriedTo`) has it, or the day it was moved on to.
 */
export function carriedToName(rows: readonly RitualRow[], naming: NamingDay): Array<{ to: string; block: string }> {
  const out = new Map<string, { to: string; block: string }>()
  for (const r of rows) if (r.kind === 'parked' && r.carried && r.carriedTo && r.carriedBlock && namedById(r.block, naming) == null) out.set(carriedKey(r.carriedTo, r.carriedBlock), { to: r.carriedTo, block: r.carriedBlock })
  return [...out.values()].sort((a, b) => (carriedKey(a.to, a.block) < carriedKey(b.to, b.block) ? -1 : 1))
}

/**
 * The block `block` of the day `to` as its file has it – moved on from there (`movedTo`, the same id), on the day it went to; at most `CARRIED_HOPS` days,
 * never a day twice. `read` – a day's file (null – none, undefined – cannot be read now). Null – nowhere.
 */
export async function followCarried(read: (date: string) => Promise<RawRecord | null | undefined>, to: string, block: string): Promise<PlanBlock | null> {
  const seen = new Set<string>()
  let day: string | undefined = to
  while (day && !seen.has(day) && seen.size < CARRIED_HOPS) {
    seen.add(day)
    const raw = await read(day)
    if (raw == null) return null
    const file = dayFileFrom(raw, day)
    const b = file.blocks.find((x) => x.id === block)
    if (b) return b
    day = file.movedTo[block]
  }
  return null
}

/**
 * The name of a parked row's block (1.64.0-ZP.5): as everywhere on its day (`nameById`); a carried one this day cannot name – its block where 04:00 carried it
 * (`carried` – `followCarried` of `carriedToName`, by `carriedKey`), as that day's axis names it; neither – „blok”.
 */
export function parkedRowName(r: Extract<RitualRow, { kind: 'parked' }>, naming: NamingDay, names: Names, carried: ReadonlyMap<string, PlanBlock>): string {
  if (!r.carried || !r.carriedTo || !r.carriedBlock || namedById(r.block, naming) != null) return nameById(r.block, naming, names)
  const there = carried.get(carriedKey(r.carriedTo, r.carriedBlock))
  return there ? blockName(there, names) : nameById(r.block, naming, names)
}

const NO_CARRIED: ReadonlyMap<string, PlanBlock> = new Map()

/** The blocks of `wanted` where they are now (`followCarried` by `window.rd.dayFiles`) – read again with the data (`stamp`). */
function useCarriedBlocks(wanted: ReadonlyArray<{ to: string; block: string }>): ReadonlyMap<string, PlanBlock> {
  const stamp = useData((s) => s.stamp)
  const key = wanted.map((w) => carriedKey(w.to, w.block)).join(',')
  const [got, setGot] = useState<{ key: string; blocks: ReadonlyMap<string, PlanBlock> } | null>(null)
  useEffect(() => {
    if (!key) return
    let alive = true
    const read = async (date: string) => {
      const files = await window.rd.dayFiles([date])
      return date in files ? (files[date] ?? null) : undefined
    }
    void (async () => {
      const blocks = new Map<string, PlanBlock>()
      for (const w of wanted) {
        const b = await followCarried(read, w.to, w.block)
        if (b) blocks.set(carriedKey(w.to, w.block), b)
      }
      if (alive) setGot({ key, blocks })
    })().catch(() => undefined)
    return () => {
      alive = false
    }
    // `wanted` by its key: the same blocks read nothing again.
  }, [key, stamp])
  return got?.key === key ? got.blocks : NO_CARRIED
}

/** The day's ritual as the main process counts it, again after every change of the data and every minute. */
/**
 * The ritual of a day, counted by the helper: read again when the data change and every minute. A count that fails keeps
 * the last good view and says so (`failed`) – the card never vanishes quietly (A6-09). `read` – which read gave the view (counted from 1),
 * `begun` – how many reads have begun (the card's writes stand until a read begun after them, `useWrites`). `reload()` answers once a read
 * begun after it ended (T5204) – an answer holds its row until the list is new (D946); `waiters` – the same reads, for the guard of the rows.
 */
export function useRitual(date: string): [RitualView | null, () => Promise<void>, boolean, number, () => number, ReadWaiters] {
  const stamp = useData((s) => s.stamp)
  const reads = useRef(0)
  const [got, setGot] = useState<{ view: RitualView; read: number } | null>(null)
  const [failed, setFailed] = useState(false)
  const [tick, setTick] = useState(0)
  const waiters = useReadWaiters()
  const begun = useCallback(() => reads.current, [])
  useEffect(() => {
    setGot(null)
  }, [date])
  useEffect(() => {
    let alive = true
    const read = ++reads.current
    // The same read for the guard of the rows (T5204): who waits for it goes when it ends.
    const waited = waiters.begin()
    window.rd
      .ritual(date)
      .then((view) => alive && (setGot({ view, read }), setFailed(false)))
      .catch(() => alive && setFailed(true))
      .finally(waited.end)
    return () => {
      alive = false
      waited.drop()
    }
  }, [date, stamp, tick, waiters])
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 60_000)
    return () => clearInterval(t)
  }, [])
  const reload = () => {
    const read = waiters.wait()
    setTick((x) => x + 1)
    return read
  }
  return [got?.view ?? null, reload, failed, got?.read ?? 0, begun, waiters]
}

/** The rest row's words; a day with no work has no end of work to stand after – „Dzień bez pracy”, and no time (D1038). */
export function restText(r: Extract<RitualRow, { kind: 'rest' }>, t: (m: number) => string): string {
  const marked = r.marked.length ? ` · nie był odpoczynkiem: ${r.marked.map((m) => `${t(m.from)}–${t(m.to)}`).join(', ')}` : ''
  return `${r.noWork ? 'Dzień bez pracy' : 'Po końcu pracy'} · odpoczynek${marked}`
}

/** The minute of the day a row belongs to (the list goes by the time of day, D318); rows without one go last. */
export function rowAt(r: RitualRow): number {
  switch (r.kind) {
    case 'workEnd':
      return r.end
    case 'boundary':
      return r.proposal ?? Number.MAX_SAFE_INTEGER
    case 'silent':
      return Math.min(...r.items.map((x) => x.plannedEnd))
    case 'absence':
      return r.away
    case 'away':
      return r.start
    case 'shutdown':
      return r.at
    case 'rest':
      return r.noWork ? Number.MAX_SAFE_INTEGER : r.from
    case 'skipped':
    case 'person':
    case 'parkedBegun':
      return r.from
    case 'parked':
      // T5954: where the block was parked (an index of the grid, as `from`).
      return r.at
    default:
      return Number.MAX_SAFE_INTEGER
  }
}

interface Editing {
  row: string
  choice: string
  item: string | null
}

export function RitualPanel({ model, names, onClosed }: { model: DayModel; names: Names; onClosed?: () => void }) {
  const date = model.date
  const [view, reload, failed, read, begun, waiters] = useRitual(date)
  // A block taken out of the plan after it began (D336) keeps its name – as on the axis, in the CSV and the bar.
  const naming = useMemo(() => namingOf(model.ctx, model.state.facts), [model.ctx, model.state.facts])
  // 1.64.0-ZP.5: the blocks 04:00 carried away named from their new day.
  const carriedBlocks = useCarriedBlocks(useMemo(() => carriedToName(view?.rows ?? [], naming), [view, naming]))
  // D912 (T5115, T5116): what the card wrote and has not read back yet – the ratings shown at once and read by the next key, a ✓ and the
  // close not sent twice.
  const felt = useWrites<FeltCost | null>(read, begun)
  // The card's writes as of now – for what a press checks after waiting (a read, „Cofnij” later): `felt` of its render knows an older read.
  const feltNow = useRef(felt)
  feltNow.current = felt
  // „Wszystkie domyślnie” going (T5165).
  const resetting = useRef(false)
  const acts = useWrites<true>(read, begun)
  const { rd } = useData()
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<Editing | null>(null)
  const time = useTypedTime()
  const [stretch, setStretch] = useState<string | null>(null)
  const stretchFrom = useTypedTime()
  const stretchTo = useTypedTime()
  // D1063: the card folded (the rows that change the outcome, „Jak minął dzień?”) or unfolded – every row in its group (D1065). Each day starts folded.
  const [all, setAll] = useState(false)
  useEffect(() => setAll(false), [date])
  // D1096: „Pokaż ▸” of the line of the sprawy unfolds the card on them (they can stand far below its rows).
  const [toCases, setToCases] = useState(false)
  // The bar's „Pokaż ▸” of the same line (T6398) – the card unfolded; the screen brings the sprawy into view (`TodayPage`, its effect runs after this one).
  const focus = useUi((u) => u.focus)
  useEffect(() => {
    if (focus === 'ritualCases') setAll(true)
  }, [focus])
  // D1063: a day's answer closed the day at this instant (`guardClock`) – the rest of its double click is not a second answer (`rateAndClose`).
  const closedByAnswer = useRef(Number.NEGATIVE_INFINITY)
  // The day's answer going (written, then the close): a second answer meanwhile does nothing.
  const answering = useRef(false)
  // T6085: a row shown as changing the outcome stays in its place while the card is open (answered, it would jump to its group).
  const important = useRef<{ date: string; ids: Set<string> }>({ date, ids: new Set() })
  // D1040: „Inny dzień” of a parked block – the window of „Przenieś na…” (the block the day's list has now).
  // `model` – the day the block waits on (this day's, or the one 04:00 carried it to – D1051); `moved` – what follows a saved move (the row's answer `other`).
  const [moving, setMoving] = useState<{ model: DayModel; block: PlanBlock; moved?: () => void } | null>(null)
  const moveParked = (id: string) => {
    const it = parkedItems(model.ctx, model.state).find((x) => x.id === id)
    if (it) setMoving({ model, block: parkedMoveBlock(it, model.ctx.plan, model.date) })
    else toast('Tego bloku nie ma już w „Zaparkowanych”.')
  }
  // D1051: „Inny dzień” of a block 04:00 carried to its new day already – the window of „Przenieś na…” on THAT day, the answer `other` once it is saved.
  const moveCarried = async (r: Extract<RitualRow, { kind: 'parked' }>) => {
    const to = r.carriedTo
    const id = r.carriedBlock
    if (!to || !id) return
    // T5959: a day that cannot be read now – `modelOf` said it (`DAY_UNREADABLE`); „już nie czeka” only of a day read without the block on its list.
    const there = await modelOf(to)
    if (!there) return
    const block = there.ctx.plan.find((b) => b.id === id)
    if (!block || !carriedWaits(there.ctx, there.state, id)) return void toast(CARRIED_GONE, 'info')
    setMoving({ model: there, block, moved: () => void answer(r, 'other') })
  }
  // The same for „Zapisz” of a time: it comes up in place of „Pracowałem do …” (Enter in the field writes at once).
  const opened = useSettled()
  // T5226: and for „Zapisz” of a stretch – the row wraps by the card's width, so it can stand where „Zaznacz odcinek” was; a double click would write the
  // whole rest as not rest (Enter in its fields writes at once).
  const stretchOpened = useSettled()
  // D946 (T5202): one answer at a time for a row – and one close – held until the ritual is read again; a click meanwhile skipped quietly.
  const guard = useKeyGuard(waiters)
  const compact = useCompact()
  const card = useRef<HTMLElement>(null)
  // D912 (T5123): the keys go on without a click when the element with the focus goes away – the button of the close with its question
  // (the focus to the button now in its place), the ✓ of a row and its fields with the answer (`keep`: the row, the row in its place, the card).
  const keep = useRef<KeepFocus | null>(null)
  // D1063 (T5123): „Pokaż wszystkie wydarzenia ▸” / „Zwiń ▴” go away with their click – the keys go on: the focus to the other one, else the card.
  const folded = useRef(all)
  useEffect(() => {
    if (folded.current === all) return
    folded.current = all
    const c = card.current
    if (compact || !c || !focusLost()) return
    ;(c.querySelector<HTMLElement>(`[data-testid="${all ? 'ritual-fold' : 'ritual-unfold'}"]`) ?? c).focus()
  }, [all, compact])
  useEffect(() => {
    const k = keep.current
    const c = card.current
    if (!k || !c) return
    if (focusLost()) {
      const rows = [...c.querySelectorAll<HTMLElement>(ROW)]
      const at = k.index >= 0 ? (rows[k.index] ?? rows[k.index - 1]) : undefined
      ;(rows.find((r) => k.row != null && r.dataset.row === k.row) ?? at ?? c).focus()
    }
    if (k.after != null && read > k.after) keep.current = null
  }, [view, read])
  /** The focus to come back after this write (the computer only); the mark of its end set by the caller. */
  const keepFocus = (row: string | null): KeepFocus | null => {
    if (compact) return null
    const rows = [...(card.current?.querySelectorAll<HTMLElement>(ROW) ?? [])]
    const mark: KeepFocus = { row, index: row == null ? -1 : rows.findIndex((r) => r.dataset.row === row), after: null }
    keep.current = mark
    return mark
  }
  if (!view)
    return failed ? (
      <section className="flex flex-wrap items-center gap-2 rounded-lg border border-rose/40 bg-rose-soft px-4 py-3 text-[12.5px]" data-testid="ritual-failed">
        <span className="flex-1">Nie da się teraz policzyć rytuału tego dnia – spróbuj ponownie za chwilę.</span>
        <button type="button" className="btn" onClick={reload}>
          Spróbuj ponownie
        </button>
      </section>
    ) : null
  const grid = gridOf(date)
  const t = (idx: number) => logicalClock(logicalMinuteOf(date, atOf(grid, idx)))
  const tm = (ms: number) => logicalClock(logicalMinuteOf(date, ms))
  const instant = (idx: number) => atOf(grid, idx)
  const name = (id: string) => nameById(id, naming, names)
  const answer = (row: RitualRow, choice: string, value: RitualValue = null, item: string | null = null) => guard.run(row.id, () => answerNow(row, choice, value, item))
  const answerNow = async (row: RitualRow, choice: string, value: RitualValue, item: string | null) => {
    // A ✓ going (or written and not read back yet) is not sent again – a second Enter, a second click (T5116).
    const once = choice === 'ok' ? `ok:${row.id}` : null
    if (once && acts.live(once)) return
    const mark = keepFocus(row.id)
    setEditing(null)
    setStretch(null)
    const token = once ? acts.start([once], true) : null
    let written = false
    try {
      const r = await window.rd.ritualAnswer(date, row.id, choice, value, item)
      written = r.ok
      // D947: the row answered already – nothing said, the ritual read again; D945: an item gone – grey; others red.
      // D1051: the block of a carried row waits on its new day no more – grey, the row stays (nothing was changed).
      if (!r.ok) r.why === CARRIED_GONE ? toast(CARRIED_GONE, 'info') : sayRefused(r)
    } catch (e) {
      toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
    if (token != null) acts.end(token, written)
    if (mark) mark.after = begun()
    await reload()
  }
  // D1097: the blocks „bez zapisu” (the rows `skipped`) – the close takes them as done by their plan, unless you chose „Zamknij bez nich” (`without`).
  const happened = happenedRows(view.rows)
  const gone = happened.flatMap((r) => (r.kind === 'skipped' ? [r.block] : []))
  const close = (without = false) => guard.run(CLOSE_KEY, () => closeNow(without ? [] : gone))
  const closeNow = async (byPlan: readonly string[]) => {
    // One close at a time (T5117): a second Ctrl+Enter or click while it goes – nothing.
    if (acts.live('close')) return
    const mark = keepFocus(null)
    const token = acts.start(['close'], true)
    let written = false
    try {
      const r = await (byPlan.length ? window.rd.closeDay(date, 'ritual', { byPlan }) : window.rd.closeDay(date, 'ritual'))
      written = r.ok
      if (r.ok) {
        // The same „Zamknięto … · Cofnij” as the morning's list (D563 P1, D468): the day is among the days not closed again.
        offerUndo(date, 'ritual', r.written, undoRun, r.confirmed ?? 0)
        onClosed?.()
      } else sayRefused(r, r.why ?? 'Dzień się nie zamknął.')
    } catch (e) {
      toast(`Dzień się nie zamknął: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
    acts.end(token, written)
    if (mark) mark.after = begun()
    await reload()
  }
  /** „Cofnij” of the close: its refusal said as every other, the ritual read again. */
  const undoRun = async (what: () => Promise<{ ok: boolean; why: string | null }>) => {
    try {
      const r = await what()
      if (!r.ok && r.why) toast(r.why, 'error')
    } catch (e) {
      toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
    reload()
  }
  /**
   * The felt cost written (D907–D910): the day's answer (`day.felt`) or one rating of blocks (`block.felt`, src ritual); null takes it off.
   * Shown at once and read by the next press until the ritual read after it says it (`felt`, T5115). The write's token when written (the one its
   * keys stand with until read back – T5161), null – not written.
   */
  const writeFelt = async (keys: readonly string[], feel: FeltCost | null, events: EventIn[]): Promise<number | null> => {
    const token = felt.start(keys, feel)
    const ok = await logEvents(events)
    felt.end(token, ok)
    reload()
    return ok ? token : null
  }
  // Taken off – null only, also on a day closed by the ritual: its default counts from the close (`dayAnswer`, T5160).
  const rateDay = (feel: FeltCost | null) => void writeFelt(['day'], feel, [{ k: 'day.felt', day: date, at: Date.now(), feel }])
  /** One rating of items: `block.felt` src ritual, in portions of `MAX_FELT_IDS`, at the instant `at`. */
  const itemEvents = (ids: readonly string[], feel: FeltCost | null, at = Date.now()): EventIn[] => {
    const events: EventIn[] = []
    for (let i = 0; i < ids.length; i += MAX_FELT_IDS) events.push({ k: 'block.felt', day: date, at, ids: ids.slice(i, i + MAX_FELT_IDS), feel, src: 'ritual' })
    return events
  }
  const rateItems = (ids: readonly string[], feel: FeltCost | null) => {
    if (ids.length) void writeFelt(ids.map((id) => `item:${id}`), feel, itemEvents(ids, feel))
  }
  /**
   * „Wszystkie domyślnie” (D931, D937; T5143, T5149, T5155, T5156, T5161, T5162): every row's own rating taken off at once – all back to the default.
   * The rows the card shows, their ratings read afresh just before the write (`feltReset`: a rating the bar gave since the card's last read is the one
   * given back; a rating the card is still writing – just clicked – stays; nothing to take off for that reason – a grey message). The message „N bloków
   * wróciło do domyślnej oceny · Cofnij” (also Ctrl+Z, the window's stack) gives the ratings back as they were (`feltRestoreEvents`) – read afresh
   * again when it is clicked, only the rows still as the reset left them and not rated in the card since (a newer write still going – another token
   * than the reset's, whose own write may still stand when „Cofnij” comes at once). D950: the message from the same fresh read – „N ocen zdjętych” when
   * the day closed without the default's marker and no default is left chosen (`takesOff`: no answer of the day, no rating of before 1.52 behind the rows
   * taken off), else „N bloków wróciło do domyślnej oceny”; the button (`FeltCard`) says it by the same rule.
   */
  const allDefault = async () => {
    // One at a time (T5165): a second press while the read and the write go does nothing.
    if (resetting.current) return
    resetting.current = true
    try {
      await resetAll()
    } finally {
      resetting.current = false
    }
  }
  const resetAll = async () => {
    const live = (id: string) => feltNow.current.live(`item:${id}`) != null
    // The rows the card shows now – only they are taken off (T5162).
    const shown = view.feel.items
    let fresh: readonly FeltItem[]
    let freshFeel: RitualView['feel']
    try {
      freshFeel = (await window.rd.ritual(date)).feel
      fresh = freshFeel.items
    } catch (e) {
      toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error')
      return
    }
    const { ids, before } = feltReset(fresh, shown, live)
    if (!ids.length) {
      // Nothing to take off: a rating still being written – said (T5162); taken off elsewhere since the card's read – the card shows it.
      if (shown.some((x) => live(x.id))) toast(NOTHING_TO_RESET_TEXT)
      reload()
      return
    }
    const at = Date.now()
    const token = await writeFelt(ids.map((id) => `item:${id}`), null, itemEvents(ids, null, at))
    if (token == null) return
    const off = takesOff(freshFeel.noDefault === true, freshFeel.day, fresh.filter((x) => ids.includes(x.id)))
    undoToast(feltResetText(ids.length, off), async () => {
      let now: readonly FeltItem[]
      try {
        now = (await window.rd.ritual(date)).feel.items
      } catch (e) {
        toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error')
        return
      }
      // A newer write of the card (rated since, not read back yet) stays; the reset's own write still standing is no reason to skip (T5161).
      const newer = (id: string) => {
        const w = feltNow.current.live(`item:${id}`)
        return w != null && w.token !== token
      }
      const events = feltRestoreEvents(date, before.filter((b) => !newer(b.id)), now, at)
      if (events.length && (await logEvents(events))) reload()
    })
  }
  const dayWrite = felt.live('day')
  const dayFeel = dayWrite ? dayWrite.value : view.feel.day
  const feelItems = view.feel.items.map((x) => {
    const w = felt.live(`item:${x.id}`)
    return w ? { ...x, own: { feel: w.value, at: x.own?.at ?? x.from, src: 'ritual' as const } } : x
  })
  // D907: the question with the energy module on and blocks of the day to rate (the felt cost is the energy's).
  const feelShown = rd.general.modules.energy && view.feel.items.length > 0
  /**
   * „Zamknij dzień” (its button and Ctrl+Enter): at once – the card says beforehand that the rows not chosen go as written (D1066, replaces the question of T5117)
   * and how many blocks go by their plan (D1097); `without` – „Zamknij bez nich”; a close going – nothing.
   */
  const closeAsked = (without = false) => {
    if (acts.live('close')) return
    void close(without)
  }
  /**
   * D1063: „Jak minął dzień?” on a day not closed – the answer written, then the day closed (one click, with „Cofnij” of the close). On a closed day
   * the answer only changes (`rateDay`, a click on the chosen takes it off as ever). The answer not written – the day stays open.
   */
  const rateAndClose = async (feel: FeltCost, click?: { detail: number }) => {
    if (view.closed) {
      // The rest of a double click (or a second tap) after its first click closed the day: never a second answer that takes the first off (review
      // xhigh) – a click within `SETTLE_MS` of the close read back, or a click of a series begun before it, does nothing; keys go as ever (T5115).
      const since = guardClock.now() - closedByAnswer.current
      if (click && (since < SETTLE_MS || (click.detail > 1 && since < HOLD_MAX_MS))) return
      return rateDay(pickedFeel(dayFeel, feel))
    }
    if (answering.current || acts.live('close') || guard.busy.has(CLOSE_KEY)) return
    answering.current = true
    try {
      const token = await writeFelt(['day'], feel, [{ k: 'day.felt', day: date, at: Date.now(), feel }])
      if (token != null) {
        await close()
        closedByAnswer.current = guardClock.now()
      }
    } finally {
      answering.current = false
    }
  }
  /** D1065: a group's button – each row's ✓ („Jutro” for a parked block) one after another, the ritual read once at the end. */
  const answerAll = (key: string, rows: readonly RitualRow[]) =>
    guard.run(`group:${key}`, async () => {
      const mark = keepFocus(null)
      setEditing(null)
      setStretch(null)
      let refused = 0
      for (const r of rows) {
        const choice = bulkChoice(r)
        // A row whose own answer is going (its ✓, its guard) is not sent again (T5116, D946).
        if (!choice || guard.busy.has(r.id) || acts.live(`ok:${r.id}`)) continue
        try {
          const res = await window.rd.ritualAnswer(date, r.id, choice, null, null)
          if (res.ok) continue
          // As a row's own answer (D947, D945, D942, D1051): gone – nothing said; item gone, day closed, carried away – grey; the rest counted, red once.
          if (res.why === CARRIED_GONE) toast(CARRIED_GONE, 'info')
          else if (res.code === 'gone' || res.code === 'itemGone' || res.code === 'closed') sayRefused(res)
          else refused++
        } catch {
          refused++
        }
      }
      if (refused) toast(`Nie zapisano: ${countLabel(refused, 'wiersz', 'wiersze', 'wierszy')} ${plural(refused, 'zostanie', 'zostaną', 'zostanie')} jak zapisano.`, 'error')
      if (mark) mark.after = begun()
      await reload()
    })

  /**
   * D1075: „Wszystkie odbyły się wg planu (N)” – „Odbył się” of each block not begun (the very answer of its own button, `happened`), one after another, the
   * ritual read once at the end; refusals as `answerAll`'s. One toast „Potwierdzono wg planu: N bloków · Cofnij” – the words and the „Cofnij” of „Potwierdź
   * minione wg planu” over the axis (`undoConfirmPast`: the pairs of events „odbył się” wrote, a block changed since stays).
   */
  const happenedAll = (key: string, rows: readonly RitualRow[]) =>
    guard.run(`happened:${key}`, async () => {
      const mark = keepFocus(null)
      setEditing(null)
      setStretch(null)
      let refused = 0
      const written: string[] = []
      let taken = 0
      for (const r of happenedRows(rows)) {
        if (guard.busy.has(r.id)) continue
        try {
          const res = await window.rd.ritualAnswer(date, r.id, 'happened', null, null)
          if (res.ok) {
            taken++
            written.push(...(res.wrote?.ids ?? []))
            continue
          }
          if (res.code === 'gone' || res.code === 'itemGone' || res.code === 'closed') sayRefused(res)
          else refused++
        } catch {
          refused++
        }
      }
      if (refused) toast(`Nie zapisano: ${countLabel(refused, 'wiersz', 'wiersze', 'wierszy')} ${plural(refused, 'zostanie', 'zostaną', 'zostanie')} jak zapisano.`, 'error')
      if (taken && written.length) undoToast(confirmedText(taken), () => undoConfirmPast(date, written))
      if (mark) mark.after = begun()
      await reload()
    })

  /** „Zapisz” of a time: the instant typed, never the field's start after a refused text (A6-14, A8-09). */
  const saveTime = (row: RitualRow, choice: string, item: string | null) => {
    const at = time.take(date)
    if (at != null) void answer(row, choice, at, item)
  }
  /** „Zapisz” of the stretch that was not rest: both ends typed and accepted (Enter in „Do” writes it too). */
  const saveStretch = (r: Extract<RitualRow, { kind: 'rest' }>) => {
    const from = stretchFrom.take(date)
    const to = from == null ? null : stretchTo.take(date)
    if (from != null && to != null) void answer(r, 'notRest', { from, to })
  }
  const timeEditor = (row: RitualRow, choice: string, label: string, at: number, item: string | null = null) =>
    editing && editing.row === row.id && editing.choice === choice && editing.item === item ? (
      // The field only sets the time (its commit on leaving it); „Zapisz” writes it, „anuluj” writes nothing.
      <span className="inline-flex items-center gap-1.5">
        {time.shown && (
          <DayTime date={date} value={time.shown} onTyped={time.onTyped} onEnter={() => saveTime(row, choice, item)} onEscape={() => setEditing(null)} label={label} testId={`ritual-time-${choice}`} />
        )}
        <Act onClick={() => opened.ready() && saveTime(row, choice, item)} testId={`ritual-time-save-${choice}`}>
          Zapisz
        </Act>
        <button type="button" className="text-[12px] text-muted hover:text-fg" onClick={() => setEditing(null)}>
          Anuluj
        </button>
      </span>
    ) : (
      <Act onClick={() => (opened.shown(), time.start(typedOf(date, at)), setEditing({ row: row.id, choice, item }))} testId={`ritual-${row.kind}-${choice}`}>
        {label}
      </Act>
    )

  /** The text and the choices of a row. */
  const body = (r: RitualRow) => {
    switch (r.kind) {
      case 'workEnd':
        return {
          text: r.confirmed ? `Koniec pracy o ${t(r.end)} – potwierdzony` : `Koniec pracy o ${t(r.end)}`,
          acts: r.confirmed ? null : (
            <>
              <Act onClick={() => void answer(r, 'ok')} testId="ritual-workEnd-ok" label={OK_LABEL} ok>
                ✓
              </Act>
              {timeEditor(r, 'workedUntil', 'Pracowałem do …', instant(r.explain ? r.explain.from : r.end))}
              {r.explain?.asProject && timeEditor(r, 'projectUntil', 'Projekt do …', instant(r.explain.from))}
            </>
          )
        }
      case 'boundary':
        return {
          text: `Granica do zatwierdzenia${r.proposal != null ? `: ${t(r.proposal)}` : ''}`,
          acts: (
            <Act onClick={() => void answer(r, 'approve')} testId="ritual-boundary-approve">
              Zatwierdź
            </Act>
          )
        }
      case 'silent':
        return {
          text: `Bez odpowiedzi na „Dalej?”: ${countLabel(r.items.length, 'blok', 'bloki', 'bloków')}, razem +${durationLabel(r.extraMin)}${r.explainMin ? `, w tym ${durationLabel(r.explainMin)} do wyjaśnienia` : ''}`,
          acts: (
            <>
              {!r.answered && (
                <Act onClick={() => void answer(r, 'ok')} testId="ritual-silent-ok" label={OK_LABEL} ok>
                  ✓
                </Act>
              )}
              <Act onClick={() => setOpen((s) => toggled(s, r.id))} testId="ritual-silent-unfold">
                {open.has(r.id) ? 'Zwiń' : 'Rozwiń'}
              </Act>
            </>
          ),
          more: open.has(r.id) && (
            <ul className="mt-1 flex flex-col gap-1 border-l border-line pl-3">
              {r.items.map((x) => (
                <li key={x.block} className="flex flex-wrap items-center gap-1.5 text-[12.5px]" data-testid={`ritual-silent-item-${x.block}`}>
                  <span>
                    {name(x.block)} {t(x.plannedEnd)}–{t(x.end)} bez odpowiedzi
                    {x.seenAt != null ? ` (widziane ${tm(x.seenAt)}${x.seenOn ? ` na ${x.seenOn}` : ''})` : ''}
                  </span>
                  {timeEditor(r, 'endedAt', 'Skończył się o …', instant(x.end), x.block)}
                  {x.explain && (
                    <>
                      <Act onClick={() => void answer(r, 'work', null, x.block)}>Praca</Act>
                      <Act onClick={() => void answer(r, 'project', null, x.block)}>Projekt</Act>
                      <Act onClick={() => void answer(r, 'rest', null, x.block)}>Odpoczynek</Act>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      case 'absence':
        return {
          text:
            r.mode === 'counted'
              ? `${name(r.block)}: nieobecność ${t(r.away)}–${r.back != null ? t(r.back) : '…'} odliczona`
              : `${name(r.block)}: skończony w chwili odejścia o ${t(r.away)}${r.back != null ? `, od ${t(r.back)} do wyjaśnienia` : ''}`,
          acts: (
            <>
              {!r.answered && (
                <Act onClick={() => void answer(r, 'ok')} testId="ritual-absence-ok" label={OK_LABEL} ok>
                  ✓
                </Act>
              )}
              {r.mode === 'counted' ? (
                <>
                  <Act onClick={() => void answer(r, 'end')}>Zakończ w chwili odejścia</Act>
                  <Act onClick={() => void answer(r, 'leave')}>Nie odliczaj</Act>
                </>
              ) : (
                r.explain && (
                  <>
                    <Act onClick={() => void answer(r, 'work')}>Praca</Act>
                    <Act onClick={() => void answer(r, 'project')}>Projekt</Act>
                    <Act onClick={() => void answer(r, 'rest')}>Odpoczynek</Act>
                  </>
                )
              )}
            </>
          )
        }
      case 'away': {
        const over = r.end - r.plannedEnd
        return {
          text: `${name(r.block)} ${t(r.start)}–${t(r.plannedEnd)}, ${over > 0 ? `${durationLabel(over)} ponad plan` : 'do planu'} · trwał do ${t(r.end)}`,
          acts: (
            <>
              {!r.answered && (
                <Act onClick={() => void answer(r, 'ok')} testId="ritual-away-ok" label={OK_LABEL} ok>
                  ✓
                </Act>
              )}
              {timeEditor(r, 'endedAt', 'Skończył się o …', instant(r.end))}
            </>
          )
        }
      }
      case 'shutdown':
        return {
          text: `${name(r.block)} – skończył się przy wyłączeniu aplikacji o ${t(r.at)}`,
          acts: (
            <>
              {!r.answered && (
                <Act onClick={() => void answer(r, 'ok')} testId="ritual-shutdown-ok" label={OK_LABEL} ok>
                  ✓
                </Act>
              )}
              {timeEditor(r, 'endedAt', 'Skończył się o …', instant(r.at))}
            </>
          )
        }
      case 'fixedMinutes':
        return {
          text: `${name(r.block)}: ${durationLabel(r.minutes)} po granicy bez „Potwierdź”`,
          acts: (
            <>
              {!r.answered && (
                <Act onClick={() => void answer(r, 'ok')} testId="ritual-fixedMinutes-ok" label={OK_LABEL} ok>
                  ✓
                </Act>
              )}
              {timeEditor(r, 'endedAt', 'Skończył się o …', instant(model.state.now))}
            </>
          )
        }
      case 'skipped':
        return {
          text: `${name(r.block)} ${t(r.from)}–${t(r.to)} niezaczęty${r.used ? ` · było ${tm(r.used.from)}–${tm(r.used.to)}` : ''}`,
          acts: (
            <>
              <Act onClick={() => void answer(r, 'happened')} testId={`ritual-skipped-happened-${r.block}`}>
                {r.fixed ? 'Odbył się' : 'Był'}
              </Act>
              {!r.fixed && <Act onClick={() => void answer(r, 'park')}>Zaparkuj</Act>}
              <Act onClick={() => void answer(r, 'cancel')} testId={`ritual-skipped-cancel-${r.block}`}>
                {r.fixed ? 'Odwołany' : 'Nie było'}
              </Act>
            </>
          )
        }
      case 'parkedBegun':
        // D714 (D682): begun and parked – the rest not done comes here.
        return {
          text: `${name(r.block)} zaparkowany w trakcie (${t(r.from)}–${t(r.to)}) – reszta niezrobiona`,
          acts: <>{!r.answered && <Act onClick={() => void answer(r, 'ok')}>Zostaw</Act>}</>
        }
      case 'parked': {
        // D1051: a block 04:00 has carried to its new day already (the row of a day closed after 04:00) stays answered „Jutro – przeszedł na dziś”; „Inny dzień” (the
        // window of `carriedBlock` on `carriedTo`) and „Nie będzie” (the engine cancels it there) still change it.
        const carried = r.carried === true
        // D1040: every block of the list „Zaparkowane” – „Jutro” (the ✓ and Enter: the move at 04:00 takes it), „Inny dzień” (the window's „Przenieś na…”),
        // „Nie będzie” (off the list); moved the third time – „Odwołać?” (D1046).
        return {
          text: `${parkedRowName(r, naming, names, carriedBlocks)} zaparkowany · ${parkedDetail(r)}${r.askCancel ? ` · ${ASK_CANCEL_TEXT}` : ''}${carried ? ` · ${CARRIED_TEXT}` : ''}`,
          acts: (
            <>
              {!r.answered && (
                <Act onClick={() => void answer(r, 'tomorrow')} testId={`ritual-parked-tomorrow-${r.block}`} ok>
                  Jutro
                </Act>
              )}
              <Act onClick={() => (carried ? void moveCarried(r) : moveParked(r.block))} testId={`ritual-parked-other-${r.block}`}>
                Inny dzień
              </Act>
              <Act onClick={() => void answer(r, 'drop')} testId={`ritual-parked-drop-${r.block}`}>
                Nie będzie
              </Act>
            </>
          )
        }
      }
      case 'person':
        return {
          text: `Prośba ${t(r.from)}–${r.to === Number.POSITIVE_INFINITY || r.to == null ? '…' : t(r.to)} · ${NO_PERSON_WORD}`,
          // With „+ dodaj osobę…” (spec „Słowniki”): a new person is added here, not on the screen of requests (A6-18).
          acts: <PersonChoice value={null} onChange={(id) => id && void answer(r, 'person', id)} />

        }
      case 'rest':
        return {
          text: restText(r, t),
          acts: (
            <>
              {!r.answered && (
                <Act onClick={() => void answer(r, 'ok')} testId="ritual-rest-ok" label={OK_LABEL} ok>
                  ✓
                </Act>
              )}
              {stretch === r.id && stretchFrom.shown && stretchTo.shown ? (
                <span className="inline-flex items-center gap-1.5">
                  <DayTime date={date} value={stretchFrom.shown} onTyped={stretchFrom.onTyped} onEnter={() => saveStretch(r)} onEscape={() => setStretch(null)} label="Od" />
                  –
                  <DayTime date={date} value={stretchTo.shown} onTyped={stretchTo.onTyped} onEnter={() => saveStretch(r)} onEscape={() => setStretch(null)} label="Do" />
                  <Act onClick={() => stretchOpened.ready() && saveStretch(r)}>
                    Zapisz
                  </Act>
                </span>
              ) : (
                <Act
                  onClick={() => {
                    stretchOpened.shown()
                    stretchFrom.start(typedOf(date, instant(r.from)))
                    stretchTo.start(typedOf(date, instant(r.to)))
                    setStretch(r.id)
                  }}
                  testId="ritual-rest-mark"
                >
                  Zaznacz odcinek
                </Act>
              )}
            </>
          )
        }
    }
  }

  // D1063–D1065: the rows that change the outcome first (kept there while the card is open, T6085), the rest in their groups, each by the time of day.
  if (important.current.date !== date) important.current = { date, ids: new Set() }
  const seen = important.current.ids
  for (const r of view.rows) if (changesOutcome(r, view.effects[r.id])) seen.add(r.id)
  const present = new Set(view.rows.map((r) => r.id))
  for (const id of [...seen]) if (!present.has(id)) seen.delete(id)
  const groupRows = (g: RitualGroup) => view.rows.filter((r) => (seen.has(r.id) ? g === 'important' : g === groupOf(r))).sort((a, b) => rowAt(a) - rowAt(b))
  const left = view.rows.filter(untouched).length
  // The rows the folded card does not show and the close takes as written (D1063) – without the blocks „bez zapisu”, said beside them (D1097).
  const hidden = view.rows.filter((r) => untouched(r) && !seen.has(r.id) && !happened.includes(r)).length
  const tomorrow = addDays(date, 1)
  // D1112: the line of tomorrow – while that day is still to come (the ritual of today, also after midnight).
  const ahead = tomorrow > logicalDayOf(Date.now())
  // D912: the key of the close at its button (the computer only).
  const closeKey = !compact && <span className="kbd">Ctrl+Enter</span>

  /** The keys of the card (D912, the computer): only with the focus in it, never in a field nor under a dialog; a key it takes goes no further. */
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (compact || e.isDefaultPrevented() || modalOpen() || isEditable(e.target)) return
    // Ctrl+A outside the unfolded list (the card or a row with the focus – a click on the card gives it the focus): nothing, never all the
    // page's text (T5124); in the list it selects the blocks (`FeltCard`), in a field – the field's.
    if (e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && e.code === 'KeyA' && !(e.target instanceof Element && e.target.closest('[data-ritual-felt-list]'))) {
      e.preventDefault()
      return
    }
    const k = ritualKey(e.nativeEvent)
    const target = e.target instanceof HTMLElement ? e.target : null
    if (!k || !target) return
    switch (k.kind) {
      case 'move': {
        const rows = [...e.currentTarget.querySelectorAll<HTMLElement>(ROW)]
        const at = target.closest<HTMLElement>(ROW) ?? target
        const next = rowStep(rows, at, k.step, (a, b) => a !== b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)
        if (!next) return
        e.preventDefault()
        next.focus()
        return
      }
      case 'ok': {
        // Enter on a button, a link or a box is theirs; on a row – its „Zgadza się”.
        if (target.closest('button, a, input, select, textarea, label')) return
        const ok = target.closest(ROW)?.querySelector<HTMLElement>('[data-ritual-ok]')
        if (!ok) return
        e.preventDefault()
        ok.click()
        return
      }
      case 'close':
        if (view.closed) return
        e.preventDefault()
        closeAsked()
        return
      case 'rate':
        if (!feelShown) return
        e.preventDefault()
        void rateAndClose(k.feel)
        return
      case 'held':
        // A key of the card held down: one press did its part, its repeats nothing (T5114).
        e.preventDefault()
        return
      case 'select':
        return
    }
  }

  const row = (r: RitualRow) => {
    const b = body(r)
    const effect = effectText(view.effects[r.id])
    // D946: while its answer is saved and the list read again it looks as ever – a click on it is skipped by the guard (`aria-busy` only).
    const held = guard.busy.has(r.id)
    return (
      <li
        key={r.id}
        tabIndex={compact ? undefined : -1}
        data-ritual-row=""
        data-row={r.id}
        className={cx('flex flex-col gap-0.5', ROW_FOCUS)}
        aria-busy={held || undefined}
        data-testid={`ritual-row-${r.kind}`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="num w-[44px] shrink-0 text-[12px] text-muted">{rowAt(r) < Number.MAX_SAFE_INTEGER ? t(rowAt(r)) : ''}</span>
          <span className={cx('text-[13px]', untouched(r) ? 'text-fg' : 'text-muted')}>{b.text}</span>
          {b.acts}
        </div>
        {effect && <div className="pl-[50px] text-[12px] text-muted">{effect}</div>}
        {b.more && <div className="pl-[50px]">{b.more}</div>}
      </li>
    )
  }

  const group = (g: RitualGroup) => {
    const rows = groupRows(g)
    if (!rows.length) return null
    const bulk = rows.filter((r) => bulkChoice(r) != null)
    // D1075: blocks not begun – their own button (they have no ✓, so the group's button above does not take them).
    const happened = happenedRows(rows)
    const hot = g === 'important'
    return (
      <div key={g} className={cx('flex flex-col gap-1.5 rounded-md border px-2.5 py-2', hot ? 'border-rose/40 bg-rose-soft' : 'border-line')} data-testid={`ritual-group-${g}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-muted">
            {GROUP_TITLE[g]} · {rows.length}
          </span>
          {bulk.length >= 2 && (
            <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => void answerAll(g, bulk)} data-testid={`ritual-group-all-${g}`}>
              {bulkLabel(bulk)}
            </button>
          )}
          {happened.length >= 2 && (
            <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => void happenedAll(g, happened)} data-testid={`ritual-all-happened-${g}`}>
              {happenedLabel(happened.length)}
            </button>
          )}
        </div>
        <ul className="flex flex-col gap-1.5">{rows.map(row)}</ul>
      </div>
    )
  }
  const dayClose = feelShown && (
    <DayClose day={dayFeel} noDefault={view.feel.noDefault === true} closing={!view.closed} byPlan={gone.length} compact={compact} onPick={(k, click) => void rateAndClose(k, click)} />
  )

  return (
    <section ref={card} className="flex flex-col gap-2.5 rounded-lg border border-line bg-panel p-3 outline-none" tabIndex={compact ? undefined : -1} onKeyDown={onKey} data-testid="ritual" data-unfolded={all ? 'on' : 'off'}>
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="text-[14px] font-medium">Rytuał zamknięcia</h2>
        <span className="text-[12px] text-muted" data-testid="ritual-left">
          {view.closed ? closedText(date, view.closed.at) : left ? `${countLabel(left, 'wiersz', 'wiersze', 'wierszy')} do wyboru` : 'wszystko wybrane'}
        </span>
        <span className="flex-1" />
        {all && (
          <button type="button" className="text-[12.5px] text-lamp hover:underline" aria-expanded onClick={() => setAll(false)} data-testid="ritual-fold">
            Zwiń ▴
          </button>
        )}
      </div>
      {!compact && !view.closed && (
        // D912: the keys of the card, under its title (the computer only).
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-muted" data-testid="ritual-keys">
          {(all || groupRows('important').length > 0) && (
            <>
              <span className="kbd">↑</span>
              <span className="kbd">↓</span> wiersz · <span className="kbd">Enter</span> zgadza się ·{' '}
            </>
          )}
          {feelShown && (
            <>
              <span className="kbd">1</span>
              <span className="kbd">2</span>
              <span className="kbd">3</span> ocena i zamknięcie ·{' '}
            </>
          )}
          <span className="kbd">Ctrl+Enter</span> zamknij
        </div>
      )}
      {failed && <p className="text-[12px] text-rose" data-testid="ritual-stale">Nie da się teraz odświeżyć rytuału – widać stan sprzed chwili.</p>}
      {!view.closed && (
        // D1063: what the close changes for the day, before any click (the morning's „Jak zapisano” says it the same way).
        <p className="text-[12.5px] text-muted" data-testid="ritual-summary">
          {/* D1097: the main button's close – with the blocks by their plan; „Zamknij bez nich” said beside it when it changes something else. */}
          Po zamknięciu: {summaryWords(view)}
        </p>
      )}
      {all ? (
        <>
          {view.rows.length ? GROUP_ORDER.map(group) : <p className="text-[12.5px] text-muted">Nic z dnia nie czeka na wybór.</p>}
          <CasesRitualPart date={date} show={toCases} />
          {feelShown && (
            <FeltCard
              date={date}
              day={dayFeel}
              noDefault={view.feel.noDefault === true}
              items={feelItems}
              name={(x) => feltItemName(x, naming, names)}
              category={(id) => categoryName(rd, id)}
              clock={tm}
              onItems={rateItems}
              onAllDefault={() => void allDefault()}
              compact={compact}
            />
          )}
          {dayClose}
        </>
      ) : (
        <>
          {group('important')}
          {dayClose}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-[12.5px] text-muted">
            <span data-testid="ritual-rest">{view.closed ? '' : foldedLine(hidden, gone.length)}</span>
            <button type="button" className="text-[12.5px] font-medium text-lamp hover:underline" aria-expanded={false} onClick={() => (setToCases(false), setAll(true))} data-testid="ritual-unfold">
              {!view.closed && gone.length > 0 ? 'Pokaż ▸' : 'Pokaż wszystkie wydarzenia ▸'}
            </button>
          </div>
          {/* D1096: the one line of the folded card that does not change the day's outcome (the exception of D1064) – also on a day closed already. */}
          <CasesLeftLine date={date} onShow={() => (setToCases(true), setAll(true))} />
        </>
      )}
      {ahead && <TomorrowLine date={tomorrow} today={date} />}
      {(!view.closed || !ahead) && (
        <div
          className={cx('flex flex-wrap items-center gap-2', (!ahead || compact) && 'border-t border-line pt-2', compact && !view.closed && 'sticky bottom-0 z-10 -mx-3 -mb-3 rounded-b-md bg-panel px-3 pb-3')}
          data-testid="ritual-close-bar"
        >
          {/* A past day: the day after it is today, or gone – nothing of it is planned here. */}
          {!ahead && (
            <Act onClick={() => openDay(tomorrow)} testId="ritual-tomorrow">
              Otwórz jutro
            </Act>
          )}
          {!view.closed && (
            // D1063: with „Jak minął dzień?” its answer closes the day – this button closes it without one (the default counts, D928), so it is not the accent then.
            // D1097: with blocks „bez zapisu” it is the main one – the accent, with their number; „Zamknij bez nich” beside it (where the row has no room for
            // both they go to the next one together). The phone: the main one in a row of its own, last – full width, by the thumb.
            <div className={compact ? 'contents' : 'ml-auto flex flex-wrap items-center gap-2'}>
              <button type="button" className={cx('btn', (!feelShown || gone.length > 0) && 'btn-accent', compact && (gone.length > 0 ? 'order-last w-full justify-center' : 'ml-auto'))} onClick={() => closeAsked()} data-ritual-close="ask" data-testid="ritual-close">
                {closeDayLabel(gone.length)}
                {closeKey}
              </button>
              {gone.length > 0 && (
                <button type="button" className={cx('btn', compact && 'ml-auto')} onClick={() => closeAsked(true)} data-testid="ritual-close-without">
                  {CLOSE_WITHOUT_TEXT}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {moving && <MoveDialog model={moving.model} block={moving.block} names={names} today={logicalDayOf(Date.now())} onClose={() => setMoving(null)} {...(moving.moved ? { onMoved: moving.moved } : {})} />}
    </section>
  )
}

function toggled(s: Set<string>, id: string): Set<string> {
  const n = new Set(s)
  if (n.has(id)) n.delete(id)
  else n.add(id)
  return n
}

/** D1051: the answer of a parked block 04:00 carried to today already. */
export const CARRIED_TEXT = 'Jutro – przeszedł na dziś'

/** What the „✓” of a row says (F5): the row stays as it is written – nothing changes in it. */
const OK_LABEL = 'Zgadza się'

/** The key of „Zamknij dzień” in the guard of the card (rows have their ids). */
const CLOSE_KEY = 'close'

/** A choice of a row; `ok` – its „Zgadza się” (✓), the one Enter on the row presses (D912). */
function Act({ onClick, children, testId, pressed, label, ok }: { onClick: () => void; children: React.ReactNode; testId?: string; pressed?: boolean; label?: string; ok?: boolean }) {
  return (
    <button type="button" className="btn h-[24px] px-2 text-[12px]" aria-pressed={pressed} aria-label={label} title={label} onClick={onClick} data-testid={testId} data-ritual-ok={ok ? '' : undefined}>
      {children}
    </button>
  )
}
