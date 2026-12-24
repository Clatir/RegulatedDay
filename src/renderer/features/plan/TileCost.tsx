/**
 * The cost of the whole block on its tile (D501, D695 – 1 = 1 point, not an hour): four numbers in the colours of the pools, always all four, G · E · B · C (D524: „3 · 1 · 1 · 0”, a regeneration „−1 · −2 · −3 · −1”,
 * „3·1·1·0” in the week) and, on a click, a small window beside the tile for this block alone – „głowa”, „emocje”, „bodźce”, „ciało” with a field
 * to type the number in between [−] and [+] (−100…100, D568), and „Jak podkategoria (3·1·1·0)” – „Jak wariant (…)” when its variant has a cost of its own (D510, `resetLabel`) –,
 * which gives the block's own cost up. The tile places the label (`className`);
 * a press and a click on it stop here, so they neither drag the block nor open its panel. The window stands over the page (a portal,
 * the tile clips what is inside it), closes with Esc, a press elsewhere, a scroll and a resize; while a question of a series' scope is open
 * it steps aside (it would stand over the question) and comes back after it. Its clicks are saved one after another, each as what it
 * does (a step of a pool, a typed number, „Jak podkategoria”) over what is saved when its turn comes – a click is never lost, a save that did not surely
 * write (refused, a question, unknown) leaves the window at what is saved. A block of a series asks its scope once while the window is
 * open (`CostAsk`, D501): the next clicks use it. „Zapisz na stałe w <źródło>” (D640, D649, `source` – `CostSourceButton`): one more click of the queue,
 * which writes what the day has saved when its turn comes to the source of the block's cost (the wheel's numbers not sent yet go before it); the buttons
 * of the window wrap inside it (`POP_BUTTON` – its width is fixed). D656: the label of a tile whose cost or length is not its source's has the mark
 * `CHANGED_MARK` before the numbers (`changed` – its words); the window of a template's block whose template has a cost of its own that day – „Przywróć z
 * szablonu „X” (…)” (`TileSource.restore`, one more click of the queue: that cost into the day, with „Cofnij”).
 * D661: a block that does not count to the energy (`TileCost.noEnergy`, D648) has a small struck-through bolt (`NoEnergyIcon`) first on the label, with the words `NO_ENERGY_TEXT`.
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { NoEnergyIcon } from './NoEnergyIcon'
import { NO_ENERGY_KEPT_TEXT, NoEnergyRow } from './NoEnergyRow'
import { REGEN_AFTER_NAME, RegenAfterChoice } from './RegenAfterField'
import type { RegenAfter } from '@shared/model/categories'
import { createPortal } from 'react-dom'
import type { TrialChange, TrialDay } from '@shared/engine/trialEnergy'
import { COST_MAX, COST_MIN, costNumber, costSet, costStep, costsText, resetLabel, sameCosts, type TileCost as TileCostInfo } from '@shared/model/blockCosts'
import { POOLS as POOL_ORDER, type Costs, type Pool } from '@shared/model/categories'
import { cx } from '../../components/ui'
import { useCompact } from '../../components/compact'
import { termById } from '../help/glossary'

import { commitActiveField } from '../../lib/commit'
import { useEscapeLayer } from '../../lib/escape'
import { useOutsidePointer } from '../../lib/outside'
import type { SaveAnswer } from '../../store/data'
import { useScopeAsked } from '../series/scopeAsk'
import { toast, undoToast } from '../../store/ui'
import { OnScaleButton } from '../costWizard/OnScaleButton'
import type { OnScaleOpen } from '../costWizard/onScaleStore'
import { CostInput, useWideCostWarning } from './CostInput'
import type { CostAsk } from './costSave'
import { CostRestoreButton, CostSourceButton, POP_BUTTON, sourceWaitsText } from './CostSourceButton'
import type { TileSource } from './costSourceSave'
import { COST_SCALE_TEXT, poolColor, POOL_NAME } from './energyDraw'
import { NO_GRID } from './gridDrag'
import { TrialCaption, trialText } from './TrialCaption'
import { useTrialLowest } from './trialEnergy'
import { useNow } from '../../lib/clock'
import { useData } from '../../store/data'
import { useFeature } from '../../store/features'
import { useTheme } from '../../store/machine'

/** What the window shows: four costs and whether they are the block's own; `mixed` – saved, but not one cost on all the version's days (D640). */
interface Shown {
  costs: Costs
  own: boolean
  mixed?: boolean
}
const sameShown = (a: Shown, b: Shown): boolean => !a.mixed && !b.mixed && a.own === b.own && sameCosts(a.costs, b.costs)
/**
 * The energy on trial of a tile's window (N19): `day` – the day counted with its energy, asked when the window is open and again as the data change
 * („Dziś” has it at hand – a value; a column of „Tydzień” counts its own, once for the grid – a promise; null – nothing to say) and `change` – what the
 * tile's cost `costs` (null – „Jak podkategoria”) would write on that day (`costTrial`).
 */
export interface CostTrial {
  day: () => TrialDay | null | Promise<TrialDay | null>
  change: (day: TrialDay, costs: Costs | null) => TrialChange | null
}

/**
 * The line of the window with the lowest energy before and with the cost it shows now (`costs`; undefined – it shows what is saved: nothing to say): the
 * trial alone (`trialLowest`, the two numbers of one instant), for as long as the numbers differ from the saved ones – clicks on their way to the save,
 * a number the wheel turned. Once the save is read back they are the saved ones: the line goes (D594 – the change is in the day already). It has a place of
 * its own in the window, a fixed height (two lines, empty without words): its coming and going never moves the window nor takes it off the screen.
 */
function CostEnergy({ trial, id, costs }: { trial: CostTrial; id: string; costs: Costs | null | undefined }) {
  const stamp = useData((s) => s.stamp)
  // The day is counted again as the window counts it (half a minute) – asked again then.
  const tick = useNow(30_000)
  const got = trial.day()
  const [read, setRead] = useState<{ from: Promise<TrialDay | null>; day: TrialDay | null } | null>(null)
  useEffect(() => {
    if (!(got instanceof Promise)) return
    let alive = true
    // A read that failed (null) does not wipe the day that was counted: it stands until a good one comes.
    void got.then((day) => alive && setRead((was) => (was?.from === got && was.day === (day ?? was.day) ? was : { from: got, day: day ?? was?.day ?? null })))
    return () => {
      alive = false
    }
  }, [got, stamp, tick])
  const day = got instanceof Promise ? (read?.day ?? null) : got
  const key = costs === undefined ? null : `cost|${id}|${costs ? POOL_ORDER.map((p) => costs[p]).join(',') : 'base'}`
  const said = useTrialLowest(day, key && day ? { key, change: () => trial.change(day, costs ?? null) } : null)
  return (
    <div className="h-[30px] overflow-hidden text-[11px] leading-[15px]" data-testid="cost-pop-energy-slot">
      {trialText(said) && (
        <p role="note" data-testid="cost-pop-energy">
          <TrialCaption shown={said} />
        </p>
      )}
    </div>
  )
}

/**
 * A click of the window: a step of a pool, a typed number, „Jak podkategoria” / „Jak wariant”, or „Też w szablonie” (D640 – the cost saved then, to the
 * source the button had at the click, `target`; it changes nothing the window shows), or „Przywróć z szablonu” (D656 – the template's cost of the day as the
 * block's own; `name` – the template's, for its toast); `ask` – the memory of the window it was made in.
 */
type Op = ({ k: 'step'; pool: Pool; by: 1 | -1 } | { k: 'set'; pool: Pool; value: number } | { k: 'reset' } | { k: 'source'; target: TileSource } | { k: 'restore'; costs: Costs; name: string }) & { ask: CostAsk }

/**
 * D656 (T3084): the mark of a tile whose cost (a template's block – also its length) is not its source's, before the numbers in the lamp's colour. Not ✎:
 * that is the button of the panel beside the axis that edits the subcategory, the variant or the routine (D514) – a tile's ✎ would read as „edit”; „•” and
 * „·” are the label's own separators. An asterisk – the plain „changed” of a title – takes one character.
 */
export const CHANGED_MARK = '*'
/** D661: the words of the struck-through bolt on the label of a block that does not count to the energy (its `title`, and what a reader of the screen hears). */
export const NO_ENERGY_TEXT = 'Nie liczy się do energii'
/**
 * D656: „Przywróć z szablonu” of the window – while the tile does not count the template's cost of its day (own or not, przegląd 2); one rule for the button and
 * the window's first height (przegląd 3).
 */
export const shownRestore = (src: TileSource | undefined, cost: Pick<TileCostInfo, 'costs'>): TileSource['restore'] => (src?.restore && !sameCosts(cost.costs, src.restore.costs) ? src.restore : undefined)

/** What „Przywróć z szablonu” said after its save (D656) – „Cofnij” writes the cost before it. */
export const restoredText = (name: string): string => `Przywrócono koszt z szablonu „${name}”`

/** D997 (r2): the numbers of a tile are explained in the label's title – the glossary's text „Liczby kosztu” (one source, `termById`). */
const NUMBERS_HINT = termById('cost')?.text ?? ''

/** The size the window is first placed by: its width is fixed, its height is an estimate (the heading – the title and its sentence, which wraps to two lines –, four rows and the button); once drawn, it is placed again by the height it has. */
const POP_W = 232
const POP_H = 236
/** D640: a click of „Zapisz na stałe w szablonie” after a save of the day that became a question – not written. */
export const TEMPLATE_WAITS_TEXT = sourceWaitsText('template')
/** About the height „Zapisz na stałe w …” adds (D640, D649) to the first estimate. */
const POP_SOURCE_H = 34
/** About the height the row „Nie licz do energii” (D648) adds to the first estimate – under the buttons of the source. */
const POP_NO_ENERGY_H = 22
/** D713: the row „Regeneracja po bloku”. */
const POP_REGEN_H = 30
/** D735 p. 3: the row „Pokaż na skali”. */
const POP_SCALE_H = 22
const GAP = 4
const MARGIN = 8
/** How long a press in the window keeps it over a question of the series' scope when no click follows its release (T2440). */
const HOLD_MS = 600

/** The room the label of one- and two-digit costs takes (−5 at most): with spaces („−5 · −5 · −5 · −5”) and the week's tight one („−5·−5·−5·−5”). */
const ROOM_PX = { spaced: 108, tight: 74 } as const
/** About the width of one character of the label (11 px, tabular digits) and of the label's own frame (its padding, the corner's offset). */
const ROOM_CHAR_PX = 6
const ROOM_FRAME_PX = 6
/** The mark „zmieniony” (D656): one character and its gap before the numbers. */
export const ROOM_MARK_PX = ROOM_CHAR_PX + 2
/** The struck-through bolt (D661): its 10 px and the gap after it. */
export const ROOM_NO_ENERGY_PX = 10 + 2

/**
 * The room (px, the right padding) the label in the tile's corner takes from the row of the hours beside it (that row ends with an ellipsis
 * before it): the label with spaces („Dziś” and „3 dni”) is wider than the week's tight one; a cost of three digits (D568: −100…100) widens it.
 */
export const costRoom = (tight: boolean, costs: Costs, changed = false, noEnergy = false): number =>
  Math.max(tight ? ROOM_PX.tight : ROOM_PX.spaced, costsText(costs, tight).length * ROOM_CHAR_PX + ROOM_FRAME_PX) + (changed ? ROOM_MARK_PX : 0) + (noEnergy ? ROOM_NO_ENERGY_PX : 0)

/**
 * D661, D655: whether the label has the struck-through bolt – a block not begun that counts in no energy (`noEnergy`) or one begun only „według planu”
 * that still does not (`noEnergyKept`): one mark, one room (`costRoom`'s `noEnergy`).
 */
export const noEnergyMarked = (c: Pick<TileCostInfo, 'noEnergy' | 'noEnergyKept'>): boolean => c.noEnergy === true || c.noEnergyKept === true

/** D735 p. 3: what „Pokaż na skali” opens for – a block's or a form's numbers are those the window shows now (clicks on their way to the save too); an item – as it is. */
export function scaled(o: OnScaleOpen | undefined, shown: { costs: Costs; own: boolean }): OnScaleOpen | undefined {
  if (!o || o.target.kind === 'item') return o
  return { ...o, target: o.target.kind === 'block' ? { ...o.target, costs: shown.costs, own: shown.own } : { ...o.target, costs: shown.costs } }
}

/** The label's box the window is placed by. */
type PopAnchor = { left: number; right: number; top: number; bottom: number }

/** Where the window stands: under the label, its right edge at the label's, kept inside the screen; above the label when there is no room below. */
export function popPlace(anchor: PopAnchor, view: { width: number; height: number }, height = POP_H): { left: number; top: number } {
  const left = Math.max(MARGIN, Math.min(anchor.right - POP_W, view.width - POP_W - MARGIN))
  const below = anchor.bottom + GAP
  const top = below + height + MARGIN <= view.height ? below : Math.max(MARGIN, anchor.top - GAP - height)
  return { left, top }
}

/** The words the label says to a hand that hovers it (and to a reader of the screen). */
export function costTitle(cost: TileCostInfo, editable: boolean): string {
  const c = cost.costs
  const said = `Koszt bloku: głowa ${costNumber(c.head)}, emocje ${costNumber(c.emotions)}, bodźce ${costNumber(c.senses)}, ciało ${costNumber(c.body)}`
  return `${said}${cost.own ? ' (własny koszt bloku)' : ''}${editable ? ' – kliknij, aby zmienić' : ''}`
}

export function TileCost({
  cost,
  id,
  testId,
  tight = false,
  className,
  place: at,
  trial,
  source,
  changed,
  scale,
  onNoEnergy,
  regenAfter,
  onRegenAfter,
  onChange,
  tabStop = true
}: {
  cost: TileCostInfo
  /** What the label and its window belong to together (a press on either is „inside”). */
  id: string
  testId: string
  /** „3·1·1·0” – no spaces (the week). */
  tight?: boolean
  /** Where the tile puts it (and how it hides); the look of the label is its own. */
  className?: string
  /** Where the tile put it: in the corner, at the end of the name's row, or shown only while the pointer is over the tile. */
  place?: 'corner' | 'row' | 'hover'
  /** N19: the lowest energy before and with the cost the window shows but has not saved yet (left out – the window says nothing of energy). */
  trial?: CostTrial
  /**
   * D640, D649: the source of the block's cost – „Zapisz na stałe w <źródło>” writes the cost the day has to it (left out – no button); asked only while
   * the window is open (a tile's render never counts it).
   */
  source?: () => TileSource | undefined
  /**
   * D735 p. 3: „Pokaż na skali” – what the window opens for (asked at the click; a block's or a form's costs are the ones the window shows then); left out –
   * no button.
   */
  scale?: () => OnScaleOpen | undefined
  /** D656: the words of the mark „zmieniony” (`sourceDiffText` – what is not the source's); left out – no mark. */
  changed?: string
  /**
   * D648: „Nie licz do energii” of a block not begun (`cost.noEnergy` given) – a row of its own; `ask` – the same memory of the window as the
   * cost's (a series asked once). Left out – no row.
   */
  onNoEnergy?: (on: boolean, ask: CostAsk) => void | Promise<SaveAnswer>
  /** D713: „Regeneracja po bloku” of the block as shown (its own, else where it comes from – `hint`); with `onRegenAfter` – a row of its own. */
  regenAfter?: { mode: RegenAfter; hint?: string }
  onRegenAfter?: (mode: RegenAfter, ask: CostAsk) => void | Promise<SaveAnswer>
  /**
   * The block's own cost, or null – the category's again; `ask` – the memory of this open window (the scope of a series picked by its
   * first change). Left out: no window (the label only says).
   */
  onChange?: (costs: Costs | null, ask: CostAsk) => void | Promise<SaveAnswer>
  /** D1011: false – the label is no stop of Tab (the axis of „Dziś” is one stop; a click works as ever). Only the tile that is the axis' stop keeps its label reachable by Tab – the block's panel has no field of its cost, so that is the keyboard's way to the window (T5543). */
  tabStop?: boolean
}) {
  const theme = useTheme()
  const routinesOn = useFeature('routines')
  // The phone (TEL6): a tap on a tile's cost is the tap of the tile (its sheet has the cost) – the label on a tile only says; off a tile (a routine) it opens.
  const compact = useCompact()
  const editable = cost.edit && onChange != null && !(compact && at != null)
  const label = useRef<HTMLSpanElement>(null)
  const [place, setPlace] = useState<({ left: number; top: number } & { anchor: PopAnchor }) | null>(null)
  const pop = useRef<HTMLDivElement>(null)
  const open = place != null
  const close = () => setPlace(null)
  /** The window's own field that has the focus commits (it is left); a field elsewhere on the page is not touched. */
  const blurInside = () => {
    const a = document.activeElement
    if (a instanceof HTMLElement && pop.current?.contains(a)) commitActiveField()
  }
  // What is saved (`base`: the tile's, or what a save just wrote) and the clicks not saved yet (`ops`, the first one on its way); the
  // window shows the clicks over what is saved.
  const saved = (c: TileCostInfo): Shown => ({ costs: c.costs, own: c.own, ...(c.mixed ? { mixed: true } : {}) })
  const latest = useRef(cost)
  latest.current = cost
  // D640: a save of the day before a click of the source that became a question – the source waits for the answer (said, not written).
  const askedDay = useRef(false)
  const base = useRef<Shown>(saved(cost))
  const ops = useRef<Op[]>([])
  const running = useRef(false)
  const ask = useRef<CostAsk>({ scope: null })
  const [shown, setShown] = useState<Shown>(() => saved(cost))
  // N19: the numbers the wheel turned in the window and has not sent yet (`SettingNumber onShown`) – over what the window shows, they are the intent too.
  const [turn, setTurn] = useState<Partial<Record<Pool, number>>>({})
  const turned = (pool: Pool) => (n: number | null) =>
    setTurn((t) => {
      if ((t[pool] ?? null) === n) return t
      const next = { ...t }
      if (n == null) delete next[pool]
      else next[pool] = n
      return next
    })
  // The warning about an older computer under the numbers (D568, T2440) – shown or not, also when the folder's computers change.
  const warned = useWideCostWarning([shown.costs])
  const apply = (v: Shown, op: Op): Shown =>
    op.k === 'source'
      ? v
      : op.k === 'reset'
        ? { costs: latest.current.base, own: false }
        : op.k === 'restore'
          ? { costs: op.costs, own: true }
          : { costs: op.k === 'set' ? costSet(v.costs, op.pool, op.value) : costStep(v.costs, op.pool, op.by), own: true }
  const showNow = () => setShown(ops.current.reduce(apply, base.current))
  useEffect(() => {
    if (running.current) return
    base.current = saved(cost)
    // D640: what the tile says now is saved – a question of an earlier save of the day was answered.
    askedDay.current = false
    showNow()
  }, [cost.costs.head, cost.costs.emotions, cost.costs.senses, cost.costs.body, cost.own, cost.mixed])
  // D648: „Nie licz do energii” as the window shows it – the intent of a change on its way (null: none) over what the tile says; kept here, not in
  // the row, so the window back after a series' question shows it. Cleared when the tile says something new (unless a save is on its way), when
  // the save ends otherwise than saved (refused, a question – 'asked') or the tile already says it, and when the window opens again.
  const [noEnergyWant, setNoEnergyWant] = useState<boolean | null>(null)
  // D713: the switch's choice while its save runs (the tile says it after).
  const [regenWant, setRegenWant] = useState<RegenAfter | null>(null)
  const changeRegenAfter = async (mode: RegenAfter) => {
    if (!onRegenAfter) return
    setRegenWant(mode)
    try {
      await onRegenAfter(mode, ask.current)
    } finally {
      setRegenWant(null)
    }
  }
  const noEnergyBusy = useRef(0)
  // The number of the latest click: only its own end clears the intent (an earlier click's answer never undoes a later one).
  const noEnergySeq = useRef(0)
  useEffect(() => {
    if (!noEnergyBusy.current) setNoEnergyWant(null)
  }, [cost.noEnergy])
  const changeNoEnergy = async (next: boolean) => {
    if (!onNoEnergy) return
    setNoEnergyWant(next)
    noEnergyBusy.current++
    const mine = ++noEnergySeq.current
    try {
      // A handler that answers nothing has saved (as `drain`).
      const answer = (await onNoEnergy(next, ask.current)) ?? true
      if (mine === noEnergySeq.current && (answer !== true || latest.current.noEnergy === next)) setNoEnergyWant(null)
    } catch {
      if (mine === noEnergySeq.current) setNoEnergyWant(null)
    } finally {
      noEnergyBusy.current--
    }
  }
  // A question of a series' scope is open: the window steps aside for it (it would stand over the question) and comes back after it.
  const asked = useScopeAsked()
  // A press in the window that blurs a typed number (its save may ask the series' scope at once): the window stays until the press is
  // over, so its click (a step, „Jak podkategoria”) is not lost under the question (T2440). Over: after the click that follows (a touch
  // sends its mousedown – the blur – and the click after its pointerup), or `HOLD_MS` after the release when no click comes.
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!held) return
    let late: ReturnType<typeof setTimeout> | undefined
    const done = () => setTimeout(() => setHeld(false), 0)
    const up = () => {
      clearTimeout(late)
      late = setTimeout(() => setHeld(false), HOLD_MS)
    }
    window.addEventListener('click', done, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    return () => {
      clearTimeout(late)
      window.removeEventListener('click', done, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
    }
  }, [held])
  // Stepping aside: a number being typed in the window (a question started by an earlier save in the queue may open while you type)
  // is committed first – blurred while the window is still there – and only then the window goes (T2440: unmounted, it lost the text).
  const [hidden, setHidden] = useState(false)
  useLayoutEffect(() => {
    const aside = asked && !held
    if (aside) blurInside()
    setHidden(aside)
  }, [asked, held])
  useEscapeLayer(open, close)
  // N19: the cost the window shows and the tile has not saved (clicks on their way to the save, a number the wheel turned and has not sent): the lowest
  // energy with it – counted off the clicks (`useTrialLowest`), nothing written; nothing differs – no trial.
  const intent: Shown = { costs: { ...shown.costs, ...turn }, own: shown.own || Object.keys(turn).length > 0 }
  const tried = !sameShown(intent, saved(cost)) ? (intent.own ? intent.costs : null) : undefined
  useEffect(() => {
    if (!open) setTurn((t) => (Object.keys(t).length ? {} : t))
  }, [open])
  useOutsidePointer(open && !hidden, `[data-cost-of="${id}"]`, close)
  useEffect(() => {
    if (!open) return
    // A scroll of the page closes the window – a typed number first commits (like a click beside it); a scroll inside the window (a long
    // text in a field) is the field's own.
    const scroll = (e: Event) => {
      if (e.target instanceof Node && pop.current?.contains(e.target)) return
      blurInside()
      close()
    }
    const resize = () => {
      blurInside()
      close()
    }
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', resize)
    }
  }, [open])
  // The window drawn: placed again by the height it really has (the heading wraps by the width of the text, not by a count), once per opening
  // and when the warning about an older computer (a cost past ±5, T2440) comes or goes – it makes the window taller while open.
  useLayoutEffect(() => {
    const h = pop.current?.offsetHeight
    if (!place || !h) return
    const next = popPlace(place.anchor, { width: window.innerWidth, height: window.innerHeight }, h)
    if (next.left !== place.left || next.top !== place.top) setPlace({ ...place, ...next })
  }, [place?.anchor, warned != null])
  // The tile became one that may not be changed (it ended, its day went by): its window goes.
  useLayoutEffect(() => {
    if (!editable) setPlace(null)
  }, [editable])

  const toggle = () => {
    if (open) return close()
    const r = label.current?.getBoundingClientRect()
    if (!r) return
    // Opened again: a new memory of the scope, and what the tile says (unless clicks are still being saved – then them over it).
    ask.current = { scope: null }
    if (!noEnergyBusy.current) setNoEnergyWant(null)
    if (!running.current) askedDay.current = false
    if (!running.current) base.current = saved(cost)
    showNow()
    const anchor = { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
    const src = source?.()
    setPlace({ ...popPlace(anchor, { width: window.innerWidth, height: window.innerHeight }, POP_H + (src ? POP_SOURCE_H : 0) + (shownRestore(src, cost) ? POP_SOURCE_H : 0) + (onNoEnergy && cost.noEnergy !== undefined ? POP_NO_ENERGY_H : 0) + (onRegenAfter && regenAfter ? POP_REGEN_H : 0) + (scale?.() ? POP_SCALE_H : 0)), anchor })
  }
  /** The clicks one after another, each over what is saved when its turn comes; the first one is sent at once. */
  const drain = async () => {
    running.current = true
    while (ops.current.length) {
      const op = ops.current[0]!
      const next = apply(base.current, op)
      if (op.k === 'source') {
        // D640, D649: what the day has saved now (a refused click before it left it as it was) – to the source; a failure is the save's own toast. A save
        // of the day that became a question: the source is not changed until it is answered (what the day will have is not known yet).
        const saving = base.current
        // Once: the click right after such a save; every later one writes what is saved then.
        if (askedDay.current) {
          askedDay.current = false
          toast(sourceWaitsText(op.target.kind), 'info', 8000)
        } else
          try {
            await op.target.save(saving.own ? saving.costs : null)
          } catch {
            // Said by the save; the window stays as it is.
          }
      } else if (!sameShown(next, base.current) && onChange) {
        const was = base.current
        let answer: SaveAnswer
        try {
          // A save that answers nothing (`void`) is taken as written; one that throws – as refused.
          answer = (await onChange(next.own ? next.costs : null, op.ask)) ?? true
        } catch {
          answer = false
        }
        if (answer === true) base.current = next
        askedDay.current = answer === 'asked'
        // D656 (T3085): „Przywróć z szablonu” written – „Cofnij” writes the cost the day had before it (its own, or none); no „Ponów” (a begun block's is an
        // event of the timer, D639).
        if (answer === true && op.k === 'restore') {
          const change = onChange
          // Only while the block still has the template's cost as its own – judged in the turn of the save (`CostAsk.expect`, przegląd 2): a change made
          // since stays (`COST_KEPT_TEXT`).
          undoToast(restoredText(op.name), () => change(was.own ? was.costs : null, { scope: null, expect: op.costs }))
        }
      }
      ops.current.shift()
      showNow()
    }
    running.current = false
  }
  const push = (op: Op) => {
    const now = ops.current.reduce(apply, base.current)
    if (op.k === 'source' ? ops.current.at(-1)?.k === 'source' : sameShown(apply(now, op), now)) return
    ops.current.push(op)
    showNow()
    if (!running.current) void drain()
  }
  const step = (pool: Pool, by: 1 | -1) => push({ k: 'step', pool, by, ask: ask.current })
  // A typed number (D568): the field took it in the range – the window counts it like a step to it.
  const set = (pool: Pool, value: number) => push({ k: 'set', pool, value, ask: ask.current })
  /** D640: the numbers the wheel turned and has not sent yet go first (as their gesture would), then the source's click. */
  const src = open ? source?.() : undefined
  const toSource = () => {
    if (!src) return
    for (const p of POOL_ORDER) if (turn[p] != null) set(p, turn[p]!)
    push({ k: 'source', target: src, ask: ask.current })
  }
  // The source gives what the window shows from the block's day on already: nothing to do (the button is off, it says why) – asked only while it is open.
  const holds = src ? src.holds(intent.own ? intent.costs : null) : false
  // D656: „Przywróć z szablonu” while the tile does not count the template's cost of its day (own or not – przegląd 2); off while the window shows it already.
  const restore = shownRestore(src, cost)
  const restoring = restore != null && intent.own && sameCosts(intent.costs, restore.costs)

  const c = cost.costs
  const sep = tight ? '·' : ' · '
  const numbers = (
    <>
      {POOL_ORDER.map((p, k) => (
        <span key={p}>
          {k > 0 && <span className="text-muted">{sep}</span>}
          <span style={{ color: poolColor(p, theme) }}>{costNumber(c[p])}</span>
        </span>
      ))}
    </>
  )
  // D656: the mark's words after what the label says (its `title`, and what a reader of the screen hears).
  // D661: and the bolt's words after them – D655: of a block begun only „według planu” its own (it counts in no energy, read only).
  const noEnergy = noEnergyMarked(cost)
  const noEnergyWords = cost.noEnergyKept ? NO_ENERGY_KEPT_TEXT : NO_ENERGY_TEXT
  // D997 (r1): the label is a button – its explanation of the numbers goes into its title (no `Term` here: it would replace this title).
  // r3: the numbers' explanation is in the title only; the accessible name (`aria-label`) keeps what the label says without it.
  const extra = [...(changed ? [changed] : []), ...(noEnergy ? [noEnergyWords] : [])]
  const labelTitle = [costTitle(cost, editable), NUMBERS_HINT, ...extra].filter(Boolean).join(' · ')
  const labelName = [costTitle(cost, editable), ...extra].filter(Boolean).join(' · ')
  return (
    <>
      <span
        ref={label}
        // A tile that may be changed: the press is the label's (it neither drags the block nor starts a gesture of the axis), the click opens the window.
        {...(editable
          ? {
              role: 'button',
              tabIndex: tabStop ? 0 : -1,
              onPointerDown: (e: PointerEvent) => e.stopPropagation(),
              onClick: (e: MouseEvent) => {
                e.stopPropagation()
                toggle()
              },
              onKeyDown: (e: KeyboardEvent) => {
                if (e.key !== 'Enter' && e.key !== ' ') return
                e.preventDefault()
                e.stopPropagation()
                toggle()
              }
            }
          : // D661 (review 1): a label that only says, with words of its own (the bolt, the mark „zmieniony”) – an image of them, so a reader of the
            // screen reads its `aria-label` (a generic span's is not read).
            changed || noEnergy
            ? { role: 'img' }
            : {})}
        {...NO_GRID}
        data-cost-of={id}
        data-testid={testId}
        data-place={at}
        data-own={cost.own ? 'true' : undefined}
        data-editable={editable ? 'true' : undefined}
        data-changed={changed ? 'true' : undefined}
        data-no-energy={noEnergy ? 'true' : undefined}
        title={labelTitle}
        aria-label={editable || changed || noEnergy ? labelName : undefined}
        className={cx('num max-w-full overflow-hidden text-ellipsis whitespace-nowrap rounded-sm bg-bg px-1 text-[11px] leading-[14px]', editable ? 'cursor-pointer hover:ring-1 hover:ring-line-strong' : 'cursor-default', editable && !at && 'phone:inline-flex phone:min-h-[44px] phone:min-w-[44px] phone:items-center phone:justify-center', className)}
      >
        {noEnergy && (
          <span className="mr-0.5 inline-block align-[-1px] text-muted" title={noEnergyWords} data-testid={`${testId}-no-energy`}>
            <NoEnergyIcon />
          </span>
        )}
        {changed && (
          <span className="mr-0.5 text-lamp" title={changed} data-testid={`${testId}-changed`}>
            {CHANGED_MARK}
          </span>
        )}
        {numbers}
      </span>
      {/* Stepped aside while a question of a series' scope is open – it comes back where it stood after it. */}
      {place &&
        !hidden &&
        createPortal(
          <div
            ref={pop}
            role="dialog"
            aria-label="Koszt bloku"
            data-cost-of={id}
            data-testid="cost-pop"
            className="num fixed z-50 flex flex-col gap-1.5 rounded border border-line-strong bg-panel p-2 text-[12px]"
            style={{ left: place.left, top: place.top, width: POP_W }}
            // The portal's events travel up the tile's tree: nothing that happens here is the tile's (a drag, a selection).
            onPointerDown={(e) => {
              e.stopPropagation()
              setHeld(true)
            }}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {/* D7: what the numbers are – the unit and the range. */}
            <div className="flex flex-col leading-tight" data-testid="cost-pop-head">
              <span className="text-fg">Koszt bloku</span>
              <span className="text-[11px] text-muted">{COST_SCALE_TEXT}</span>
            </div>
            {POOL_ORDER.map((p) => (
              <div key={p} className="flex items-center gap-2">
                <span className="w-[58px] shrink-0" style={{ color: poolColor(p, theme) }}>
                  {POOL_NAME[p]}
                </span>
                <button type="button" className="btn px-2 py-0" disabled={shown.costs[p] <= COST_MIN} onClick={() => step(p, -1)} aria-label={`${POOL_NAME[p]}: mniej`} data-testid={`cost-pop-${p}-minus`}>
                  −
                </button>
                <CostInput pool={p} value={shown.costs[p]} onCommit={(v) => set(p, v)} onShown={turned(p)} testId={`cost-pop-${p}-value`} wheel="gesture" />
                <button type="button" className="btn px-2 py-0" disabled={shown.costs[p] >= COST_MAX} onClick={() => step(p, 1)} aria-label={`${POOL_NAME[p]}: więcej`} data-testid={`cost-pop-${p}-plus`}>
                  +
                </button>
              </div>
            ))}
            {/* N19: what these numbers do to the lowest energy of the day, before they are saved. */}
            {trial && <CostEnergy trial={trial} id={id} costs={tried} />}
            {warned && (
              <p role="note" className="text-[11px] leading-snug text-lamp" data-testid="cost-pop-old">
                {warned}
              </p>
            )}
            <button type="button" className={POP_BUTTON} aria-pressed={!shown.own} onClick={() => push({ k: 'reset', ask: ask.current })} data-testid="cost-pop-reset">
              {resetLabel(cost, routinesOn)}
            </button>
            {restore && src && <CostRestoreButton name={src.name} label={restore.label} done={restoring} onClick={() => push({ k: 'restore', costs: restore.costs, name: src.name, ask: ask.current })} />}
            {src && (src.reaches?.(intent.own ? intent.costs : null) ?? true) && <CostSourceButton kind={src.kind} name={src.name} label={src.label} holds={holds} onClick={toSource} />}
            {/* D648: a row of its own. */}
            {onNoEnergy && cost.noEnergy !== undefined && <NoEnergyRow on={noEnergyWant ?? cost.noEnergy} onChange={(on) => void changeNoEnergy(on)} />}
            {/* D735 p. 3: the event on the scale of the others – the numbers the window shows now go with a block or a form (an item has its own). */}
            {scale?.() && <OnScaleButton className="self-start" open={() => scaled(scale(), intent)} after={close} />}
            {/* D713: „Regeneracja po bloku” – a row of its own („Tydzień”, „3 dni”). */}
            {onRegenAfter && regenAfter && (
              <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted" title={regenAfter.hint} data-testid="cost-pop-regen-after">
                {REGEN_AFTER_NAME}
                <RegenAfterChoice value={regenWant ?? regenAfter.mode} onChange={(mode) => void changeRegenAfter(mode)} testId="tile-regen-after" />
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  )
}
