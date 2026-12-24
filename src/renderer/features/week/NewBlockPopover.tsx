/**
 * The small window of a new block on „Tydzień” (D366, D371): where the empty grid was clicked or dragged over – its name (D431:
 * on top, the cursor in it; empty – named as before), the category, the start, the end and the length (D464: the end changes the
 * length, the start stays – for each of the days). No „Dodaj” (D461): the block is saved in each of the days at that hour
 * by Enter in „Nazwa” or by a click outside the window when it was dragged out or a field was changed (a bare click on the grid
 * leaves nothing behind – D461; a change of the screen or the day – Ctrl 1…9, the search's pick, a click of the menu – leaves it the
 * same way through `onLeaveBlockDraft` of `store/ui`: the touched window saves, the untouched one closes); it says so with „Cofnij” (`newBlocksToast`). A click outside that has to wait – today's exchange asked, today still
 * counted – is held: the window stays, the click starts nothing below (T1049). „Anuluj” and Esc throw it away; „Więcej” (one day
 * only) takes it to the full editing of „Dziś” – the block still unsaved there, with its name, saved at its first field or when you
 * leave it. The days gone by among them are warned of, nothing is refused (D72).
 */
import type { RegenAfter } from '@shared/model/categories'
import { REGEN_AFTER_NAME, RegenAfterChoice, regenAfterOfBlock } from '../plan/RegenAfterField'
import { useEffect, useRef, useState } from 'react'
import { namedOf } from '@shared/blockName'
import { proposeExchange, type ExchangeProposal } from '@shared/engine/exchange'
import { chosenLength, newUserBlock } from '@shared/engine/planEdit'
import { logicalClock } from '@shared/format'
import { skippedHourOf } from '@shared/time/day'
import { endOf } from '@shared/blockEnd'
import { featureOn } from '@shared/model/features'
import { BLOCK_NAME_MAX, type PlanBlock } from '@shared/model/plan'
import { Choice, DurationField, EndField, TextField, TimeField } from '../../components/fields'
import { useCompact } from '../../components/compact'
import { Field } from '../../components/ui'
import { useBusy } from '../../lib/busy'
import { useEscapeLayer } from '../../lib/escape'
import { BARE_DIALOG, holdGesture, useOutsidePointer } from '../../lib/outside'
import { useDialogFocus } from '../../lib/useDialogFocus'
import { closingCommit } from '../../lib/closing'
import { useDay, type DayModel } from '../../store/day'
import { onLeaveBlockDraft, toast } from '../../store/ui'
import { blockName, groupedCategoryOptions, type Names } from '../plan/blockView'
import { newBlockStart, rememberNewBlockCategory } from '../plan/lastCategory'
import { useBlockSuggest } from '../plan/BlockSuggestions'
import { ExchangeDialog } from '../today/ExchangeDialog'
import { newBlocksToast } from '../today/dayActions'
import { addWeekBlocks, showWeekLine } from './weekActions'
import { NEW_BLOCK_WIDTH } from './weekLayout'
import { daysLabel, pastWarning } from './weekText'

/** How long a click outside waits for today to be counted (its exchange is asked from it) before it says nothing was added (T1049). */
export const TODAY_WAIT_MS = 10_000
export const TODAY_UNCOUNTED_TEXT = 'Nie dodano bloku – dzisiejszego dnia nie da się teraz policzyć. Spróbuj za chwilę.'
/** A change of the screen cannot ask today's exchange (the window goes with it): the block waits for no answer, and it is said so. */
export const EXCHANGE_UNASKED_TEXT = 'Nie dodano bloku – dzisiejszy dzień wymaga wymiany. Dodaj blok jeszcze raz w „Tygodniu” albo w „Dziś”.'

/** A block to be added to a day (the exchange of today's comes first, the rest after it). */
interface Entry {
  date: string
  block: PlanBlock
}

/** Counts today for the exchange (spec „Wymiana”) – mounted only while today is among the days: no other day is counted for it. */
function TodayModel({ date, onModel }: { date: string; onModel: (model: DayModel | null) => void }) {
  const model = useDay(date)
  useEffect(() => {
    onModel(model)
    return () => onModel(null)
  }, [model, onModel])
  return null
}

/** D662 (T3099): the subcategory the window of a new block starts with and the length it gives; Ctrl+N looks for a free place of that length (`freeHourStart`, przegląd 1). D1077: the rule lives in `plan/lastCategory.ts`, shared with „Dziś”. */
export { newBlockStart }

export function NewBlockPopover({
  dates,
  startMin,
  durationMin,
  dragged,
  ranged = dragged,
  today,
  namesOf,
  place,
  onClose,
  onDates,
  onMore
}: {
  /** The days in a row (one, or those a drag crossed – D371). */
  dates: readonly string[]
  startMin: number
  durationMin: number
  /** Dragged out over the grid (a range) – saved by a click outside even untouched; a bare click on the grid is not (D461). */
  dragged?: boolean
  /** The length is yours – dragged up or down (D662, T3098; a drag across days only is not – `rangedPick`); left out – as `dragged`. */
  ranged?: boolean
  today: string
  namesOf: (date: string) => Names
  place: { left: number; top: number }
  onClose: () => void
  /** Some days were not written: only they are left to add (the rest are in the plan, or wait for an answer to a question). */
  onDates: (dates: string[]) => void
  /** „Więcej” (one day): the block as it stands now, to be edited in the day (nothing saved). */
  onMore: (block: PlanBlock) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const names = namesOf(dates[0]!)
  // What the fields hold (committed on leaving a field or Enter): also in a ref, because a click outside saves with what it finds
  // there at once (D461) – a render later it would be the value from before the click blurred the field. The name (D431) empty – the
  // block is named as before.
  const [vals, setVals] = useState(() => {
    const first = newBlockStart(names)
    // D662 (T3099): no range dragged – the default length of the subcategory it starts with.
    return { name: '', categoryId: first.categoryId, variantId: null as string | null, routine: null as string | null, start: startMin, length: ranged ? durationMin : first.length, regenAfter: null as RegenAfter | null }
  })
  const held = useRef(vals)
  // A field committed: a block to be kept even when the window was only clicked open.
  const touched = useRef(false)
  const change = (patch: Partial<typeof vals>) => {
    touched.current = true
    held.current = { ...held.current, ...patch }
    setVals(held.current)
  }
  const { name, categoryId, variantId, routine, start, length, regenAfter } = vals
  // A length typed here (Koniec, Długość) is yours – a suggestion (D1120) keeps it.
  const [lengthSet, setLengthSet] = useState(false)
  const typedLength = (length: number) => {
    setLengthSet(true)
    change({ length })
  }
  // T422 (CZ-3): one hour for every day chosen – an hour the clock skips on any of them is refused with its message (as in the ritual).
  const skipped = (m: number): string | null => dates.map((d) => skippedHourOf(d, m)).find((r) => r != null) ?? null
  // D662 (T3098): another subcategory – its default length while the length is the one the subcategory before gave (never a range dragged).
  const lengthOf = (next: string): { length?: number } => {
    if (ranged) return {}
    const v = held.current
    const len = chosenLength({ categoryId: v.categoryId, variantId: v.variantId, durationMin: v.length }, { categoryId: next, variantId: null }, names.settings.categories)
    return len != null ? { length: len } : {}
  }
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => void (mounted.current = false)
  }, [])
  const [exchange, setExchange] = useState<{ entry: Entry; rest: Entry[]; proposal: ExchangeProposal } | null>(null)
  const [busy, run] = useBusy()
  const todayIn = dates.includes(today)
  // Today a work block added after the approval asks for the exchange (spec „Wymiana”): the day is counted for it.
  const [model, setModel] = useState<DayModel | null>(null)
  useEscapeLayer(true, onClose)
  const [grown, setGrown] = useState(false)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest' })
  }, [grown])
  const blockOn = (date: string, n = held.current.name): PlanBlock => {
    const v = held.current
    const b = newUserBlock(v.categoryId, v.start, v.length, namesOf(date).settings.categories[v.categoryId], { name: n || null, variantId: v.variantId, routine: v.routine })
    // D713: „Regeneracja po bloku” chosen here – the block's own (none chosen – its subcategory's, nothing written).
    // D1059, D1083: no „Zaczyna i kończy się sam” here – it lives in the block's panel („Więcej”); without a choice the block takes its subcategory's.
    return v.regenAfter ? { ...b, regenAfter: v.regenAfter } : b
  }
  /**
   * Saves the entries, all the days in one go; the days where nothing was written stay in the window (their toast said which),
   * the ones that wait for an answer to a question (a conflict) or whose outcome is not known do not – added again they
   * would make a second block.
   */
  const save = async (entries: readonly Entry[]) => {
    const { saved, failed, push } = await addWeekBlocks(entries, today)
    if (saved.length) rememberNewBlockCategory(held.current.categoryId)
    // Blocks pushed apart in the days written (D400): the window's one line with its „Cofnij” for them all.
    if (push) showWeekLine(push)
    // D461: saved by itself, it says so with „Cofnij” (a push has the line of the week).
    else newBlocksToast(saved.map((date) => ({ date, id: entries.find((e) => e.date === date)!.block.id })))
    // A click outside that began another window: this one is gone, what it asked is not asked again (the toast said what failed).
    if (!mounted.current) return
    if (failed.length) {
      onDates(failed)
      backToName()
    } else onClose()
  }
  /** The window stays open after Enter (days not written, the exchange left): the cursor back in „Nazwa” (T1028). */
  const backToName = () => ref.current?.querySelector<HTMLInputElement>('[data-testid="week-new-name"]')?.focus({ preventScroll: true })
  /**
   * Enter in „Nazwa” (the name just typed – `n`: this render's state does not have it yet), or a click outside the window (D461) –
   * `press`: that click, held when the exchange is asked (it would start another window, a day, a screen – and the dialog, in this
   * window, would go with it unanswered).
   */
  const add = (n = held.current.name, press?: PointerEvent, byScreen = false) =>
    run(async () => {
      const entries = dates.map((date) => ({ date, block: blockOn(date, n) }))
      const mine = entries.find((e) => e.date === today)
      if (mine && model) {
        const proposal = proposeExchange(model.ctx, model.state, mine.block)
        if (proposal.needed) {
          // The screen changes at once: no dialog to ask it in – nothing is saved, and the toast says so.
          if (byScreen) {
            toast(EXCHANGE_UNASKED_TEXT, 'error', 8000)
            return
          }
          // The exchange first: nothing is saved until today's block is decided; the other days follow it.
          if (press) holdGesture(press)
          setExchange({ entry: mine, rest: entries.filter((e) => e !== mine), proposal })
          return
        }
      }
      await save(entries)
    })
  // The phone (TEL5, T4254): a sheet over the bottom of the screen, with its own „Dodaj” (no Enter of a keyboard to count on).
  const compact = useCompact()
  useDialogFocus(ref, compact)
  const locked = busy || (todayIn && !model)
  // D1120: the blocks added before under „Nazwa”; one taken fills the window and – on a computer – is added as Enter does (not while today
  // is still counted). The phone adds it by „Dodaj”, as its other fields.
  const suggestions = useBlockSuggest({
    on: true,
    names,
    name,
    now: { categoryId, variantId, durationMin: length },
    lengthYours: ranged || lengthSet,
    onPick: (patch) => {
      const next = patch.name ?? ''
      change({ name: next, categoryId: patch.categoryId!, variantId: patch.variantId ?? null, routine: patch.routine ?? null, ...(patch.durationMin != null ? { length: patch.durationMin } : {}) })
      if (!compact && !locked) void add(next)
    }
  })
  const offered = suggestions.list != null
  useEffect(() => {
    if (offered) setGrown(true)
  }, [offered])
  const warning = pastWarning(dates, today)
  // A click outside waits for today to be counted (the exchange is asked from it): the window stays meanwhile (T1049).
  const [waiting, setWaiting] = useState(false)
  // D461: a click outside the window saves the block with what the fields hold (a field being typed in is committed first) – not
  // while the exchange dialog stands over it or a save runs (that save is the leave: it closes the window or says what failed).
  const leave = useRef((_press: PointerEvent) => undefined as void)
  leave.current = (press) => {
    if (busy || exchange) return
    // A bare click on the grid, nothing changed: no block (D461).
    if (!dragged && !touched.current) return onClose()
    if (todayIn && !model) {
      holdGesture(press)
      setWaiting(true)
      return
    }
    void add(undefined, press)
  }
  useOutsidePointer(true, ref, (press) => leave.current(press), () => !busy && !exchange)
  // A change of the screen or the day (`navigate`, `openDay`, `openPick`, `openRitual`) leaves the window as the screen's own draft is
  // left: touched – saved as it stands (the same `add`: saved / pending / failed as after a click outside), untouched – closed.
  const handedOn = useRef(false)
  const leaveScreen = useRef(() => undefined as void)
  leaveScreen.current = () => {
    // „Więcej” hands the block to the draft of „Dziś” and opens the day itself: that change of the day is not a leave of this window.
    if (handedOn.current || busy || exchange) return
    // D981: the screen changes – a refusal in the commit of the field being typed in is said (the window goes with the screen).
    closingCommit()
    if (!dragged && !touched.current) return onClose()
    if (todayIn && !model) {
      toast(TODAY_UNCOUNTED_TEXT, 'error', 8000)
      return onClose()
    }
    void add(undefined, undefined, true)
  }
  useEffect(() => onLeaveBlockDraft(() => leaveScreen.current()), [])
  // Today counted while a click outside waits: the leave goes on (an exchange asked stands in this window, still open).
  useEffect(() => {
    if (!waiting || !model) return
    setWaiting(false)
    void add()
  }, [waiting, model])
  // Today not counted in a while: nothing is saved, and it is said; the window stays (another click tries again, Esc closes it).
  useEffect(() => {
    if (!waiting) return
    const t = setTimeout(() => {
      setWaiting(false)
      toast(TODAY_UNCOUNTED_TEXT, 'error', 8000)
    }, TODAY_WAIT_MS)
    return () => clearTimeout(t)
  }, [waiting])
  return (
    <div
      ref={ref}
      className={compact ? 'fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-40 flex max-h-[min(85%,calc(100%-var(--kb-inset,0px)-44px))] flex-col gap-2 overflow-y-auto rounded-t-xl border border-b-0 border-line-strong bg-raised p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]' : 'absolute z-30 flex flex-col gap-2 rounded border border-line-strong bg-raised p-3'}
      style={compact ? undefined : { left: place.left, top: place.top, width: NEW_BLOCK_WIDTH }}
      data-sheet={compact ? 'sheet' : undefined}
      // D1007 (UX-TEL-14): on the phone the small window is a named dialog for a screen reader (the focus circles in it, `useDialogFocus`).
      {...(compact ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Nowy blok', tabIndex: -1, [BARE_DIALOG]: '' } : {})}
      data-testid="week-new"
      data-date={dates[0]}
      data-dates={dates.join(',')}
      data-start={start}
    >
      {todayIn && <TodayModel date={today} onModel={setModel} />}
      <h3 className="text-[13px] font-medium">
        Nowy blok · {daysLabel(dates)}{' '}
        <span className="num" data-testid="week-new-hours">
          {logicalClock(start)}–{logicalClock(endOf(start, length))}
        </span>
      </h3>
      <Field label="Nazwa" labelWidth={70}>
        <TextField
          value={name}
          max={BLOCK_NAME_MAX}
          placeholder={blockName(namedOf({ categoryId, variantId }, { routine }), names)}
          onCommit={(name) => change({ name })}
          // Not yet (today's day still counted, a save running): nothing – the cursor stays, Enter may come again.
          onEnter={(v) => {
            if (locked) return false
            void add(v)
          }}
          autoFocus
          errorPlacement="below"
          sayWhenGone
          aria-label="Nazwa bloku"
          data-testid="week-new-name"
          {...suggestions.field}
        />
      </Field>
      {suggestions.list}
      <Field label="Podkategoria" labelWidth={70}>
        <Choice value={categoryId} groups={groupedCategoryOptions(names, categoryId)} onChange={(categoryId) => change({ categoryId, variantId: null, routine: null, ...lengthOf(categoryId) })} aria-label="Podkategoria" data-testid="week-new-category" />
      </Field>
      <Field label="Początek" labelWidth={70}>
        <TimeField value={start} onCommit={(start) => change({ start })} check={skipped} aria-label="Godzina początku" errorPlacement="below" sayWhenGone data-testid="week-new-start" />
      </Field>
      <Field label="Koniec" labelWidth={70}>
        <EndField startMin={start} durationMin={length} onCommit={typedLength} check={skipped} aria-label="Godzina końca" errorPlacement="below" sayWhenGone data-testid="week-new-end" />
      </Field>
      <Field label="Długość" labelWidth={70}>
        <DurationField value={length} onCommit={typedLength} aria-label="Długość" errorPlacement="below" sayWhenGone data-testid="week-new-duration" />
      </Field>
      {/* D713: „Regeneracja po bloku” – the subcategory's until chosen (not for a regeneration). */}
      {names.settings.categories[categoryId]?.kind !== 'regen' && (
        <Field label={REGEN_AFTER_NAME} labelWidth={70} hint={regenAfter ? undefined : regenAfterOfBlock({ regenAfter: undefined, routine, variantId }, names.settings.categories[categoryId], names.routines, featureOn(names.rd, 'routines')).hint}>
          <RegenAfterChoice value={regenAfter ?? regenAfterOfBlock({ regenAfter: undefined, routine, variantId }, names.settings.categories[categoryId], names.routines).mode} onChange={(mode) => change({ regenAfter: mode })} testId="week-new-regen-after" />
        </Field>
      )}
      {/* D10: the window saves itself – it says when. */}
      <p className="text-[11.5px] text-muted" data-testid="week-new-hint">
        {compact ? 'Zapisze się po „Dodaj” albo po dotknięciu poza okienkiem' : 'Zapisze się po Enter w nazwie albo po kliknięciu poza okienkiem · Esc – odrzuć'}
      </p>
      {warning && (
        <p className="rounded-lg border border-rose/40 bg-rose-soft px-2 py-1.5 text-[12px]" role="status" data-testid="week-new-past">
          {warning}
        </p>
      )}
      <div className="flex gap-2 pt-1">
        {compact && (
          <button type="button" className="btn btn-accent" disabled={locked} onClick={() => void add()} data-testid="week-new-add">
            Dodaj
          </button>
        )}
        <button type="button" className="btn" onClick={onClose} data-testid="week-new-cancel">
          Anuluj
        </button>
        {dates.length === 1 && (
          <button type="button" className="btn" onClick={() => {
              handedOn.current = true
              onMore(blockOn(dates[0]!))
            }} data-testid="week-new-more">
            Więcej
          </button>
        )}
      </div>
      {exchange && model && (
        <ExchangeDialog
          model={model}
          names={namesOf(today)}
          block={exchange.entry.block}
          proposal={exchange.proposal}
          onClose={(added) => {
            const rest = exchange.rest
            setExchange(null)
            // Today's block is in (or the exchange was left): added – the other days follow, else everything stays as it was.
            if (!added) {
              backToName()
              return
            }
            rememberNewBlockCategory(held.current.categoryId)
            void run(async () => {
              if (rest.length) await save(rest)
              else onClose()
            })
          }}
        />
      )}
    </div>
  )
}
