/**
 * D1114: the past corrected in the window – what the axis of „Dziś”, the columns of „Tydzień” and „3 dni”, the block's panel and the phone share: the
 * changes with their line „… · Cofnij” (`pastActsOf`), the card „Co tu było?” (`GapCard`: a gap answered at once, or what was instead of a block), the
 * fields „Zaczął się · Skończył się” of the panel and the phone's bar of a block picked on the axis. The rules are the engine's (`pastFix.ts`); here
 * nothing is refused but what it refuses, an overlap is only said.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { logicalClock } from '@shared/format'
import { EDGE_STEP_MIN, PAST_TEXT, type PastEdges, type PastHours } from '@shared/engine/pastFix'
import { newUserBlock } from '@shared/engine/planEdit'
import { pickTree } from '@shared/model/categoryTree'
import type { PlanBlock } from '@shared/model/plan'
import { categoryName } from '@shared/model/rd'
import {
  ENDED_LABEL,
  FREE_LABEL,
  GAP_TITLE,
  hoursText,
  newOverlaps,
  NOT_HAPPENED_LABEL,
  OTHER_LABEL,
  overlapText,
  PAST_DONE_LABEL,
  pastText,
  planText,
  SOMETHING_ELSE_LABEL,
  STARTED_LABEL
} from '@shared/pastText'
import { useCompact } from '../../components/compact'
import { menuPlace } from '../../components/ContextMenu'
import { TimeField } from '../../components/fields'
import { Sheet, SHEET_BACKDROP } from '../../components/sheet'
import { PHONE_NAV_VAR } from '../../components/touchBars'
import { cx, Field } from '../../components/ui'
import { onModal, useEscapeLayer } from '../../lib/escape'
import { DIALOG_BACKDROP, useOutsidePointer } from '../../lib/outside'
import { useDialogFocus } from '../../lib/useDialogFocus'
import { useDurationHistory } from '../../store/durationHistory'
import type { GroupView } from '../../store/groupLine'
import { changePast } from '../../store/past'
import { blockName, type Names } from './blockView'
import { NO_GRID } from './gridDrag'
import type { TimelinePast } from './Timeline'

/** A block as the view draws it: what a correction says and lies on. */
export interface PastTile extends PastHours {
  id: string
  title: string
  background?: boolean
  past?: PastEdges
}

const sameHours = (a: PastHours, b: PastHours): boolean => a.startMin === b.startMin && a.endMin === b.endMin

/** Under the hours an edge would give block `id`: the plan's, when they are others, and what they newly lie on. */
export function pastNotes(tiles: readonly PastTile[], id: string, hours: PastHours): string[] {
  const t = tiles.find((x) => x.id === id)
  const plan = t?.past?.planned
  const over = overlapText(newOverlaps(tiles, id, hours, t ?? null))
  return [...(plan && !sameHours(plan, hours) ? [planText(plan)] : []), ...(over ? [over] : [])]
}

/**
 * A block put in after the fact as its panel shows it (T6669): at the hours it ran, as the axis draws it – its entry of the plan may say others (the
 * ritual's „Skończył się o …”, another version). `ranMin` – how long it ran.
 */
export const asItRan = (b: PlanBlock, past: PastHours, ranMin: number): PlanBlock => ({ ...b, startMin: b.anchor == null ? past.startMin : null, durationMin: ranMin })

/**
 * What a change of its fields in that panel is: of its hour or length alone – the hours it had (`run`), corrected as by its edge; of any other – its entry
 * in the plan, as of every block, without the length a routine or a subcategory would bring („po bloku” is a place in the plan, no hour).
 */
export function addedChange({ startMin, durationMin, ...rest }: Partial<PlanBlock>, run: PastHours): { hours: PastHours } | { patch: Partial<PlanBlock> } {
  if (Object.keys(rest).length || (startMin == null && durationMin === undefined)) return { patch: startMin === undefined ? rest : { ...rest, startMin } }
  const from = startMin ?? run.startMin
  return { hours: { startMin: from, endMin: from + (durationMin ?? run.endMin - run.startMin) } }
}

export interface PastActs {
  /** The hours of a block gone by. */
  hours: (id: string, hours: PastHours) => Promise<boolean>
  /** „Nie odbył się”. */
  off: (id: string) => Promise<boolean>
  /** A subcategory for a gap, or what was in the place of a block. */
  fill: (ask: PastAsk, categoryId: string) => Promise<boolean>
  /** „Wolne”. */
  free: (gap: PastHours) => Promise<boolean>
}

/** What the card asks about: a gap (its hours), or the hours of a block that did not happen (`instead` – its id). */
export interface PastAsk extends PastHours {
  instead?: string
}

/** The corrections of the day `day` as the view `view` makes them – each at once, with its line and „Cofnij” there. */
export function pastActsOf(o: { view: GroupView; day: string; tiles: readonly PastTile[]; names: Names }): PastActs {
  const title = (id: string) => o.tiles.find((t) => t.id === id)?.title ?? 'Blok'
  const said = (text: string, id: string, now: PastHours): string => [text, overlapText(newOverlaps(o.tiles, id, now, o.tiles.find((t) => t.id === id) ?? null))].filter(Boolean).join(' · ')
  return {
    hours: (id, hours) => changePast(o.view, o.day, { k: 'hours', block: id, ...hours }, (h) => said(pastText(title(id), h), id, h)),
    off: (id) => changePast(o.view, o.day, { k: 'off', block: id }, () => `${title(id)} – nie odbył się`),
    fill: (ask, categoryId) => {
      const block = newUserBlock(categoryId, ask.startMin, ask.endMin - ask.startMin, o.names.settings.categories[categoryId])
      const name = blockName(block, o.names)
      return ask.instead
        ? changePast(o.view, o.day, { k: 'instead', block: ask.instead, with: block }, (h) => `${pastText(name, h)} zamiast: ${title(ask.instead!)}`)
        : changePast(o.view, o.day, { k: 'add', block }, (h) => pastText(name, h))
    },
    free: (gap) => changePast(o.view, o.day, { k: 'free', startMin: gap.startMin, endMin: gap.endMin }, (h) => pastText(FREE_LABEL, h))
  }
}

/** The kinds a gap never offers at once: they need more than their hours (a session's „Zacznij” – D192, the requests, the recording, the class). */
const NOT_OFFERED = new Set(['session', 'request', 'lecture', 'remoteClass'])
const OFFERED = 3

/**
 * The ready answers of a gap: the subcategories outside work you finished most often in the last 90 days, topped up in the order of the tree. Your own
 * („Zakupy”, „Telefon”) come first as you use them; work you did is planned or begun – it stands under „Inne ▸”. `done` – how many of each you
 * finished (`DurationHistory.done` – the answers given here count too, though they measure no time).
 */
export function gapChoices(names: Pick<Names, 'rd' | 'settings'>, done: Readonly<Record<string, number>> | null): string[] {
  const rules = names.settings.categories
  const ids = pickTree(names.rd, rules).flatMap((g) => g.categories.filter((id) => rules[id]!.cls !== 'work' && !NOT_OFFERED.has(rules[id]!.kind)))
  const times = (id: string) => done?.[id] ?? 0
  return ids
    .map((id, i) => ({ id, i }))
    .sort((a, b) => times(b.id) - times(a.id) || a.i - b.i)
    .slice(0, OFFERED)
    .map((x) => x.id)
}

/** `gapChoices` with the history of the folder, read while `on` (there is something to ask of) – so a card opened does not change under the pointer. */
export function useGapChoices(names: Names, on: boolean): string[] {
  const history = useDurationHistory(on)
  return on ? gapChoices(names, history?.done ?? null) : []
}

/** Where the card would like to stand: under the first line of what it was asked from. */
const cardPoint = (r: DOMRect | null): { left: number; top: number } => ({ left: (r?.left ?? 0) + 8, top: (r?.top ?? 0) + Math.min(r?.height ?? 0, 24) + 4 })

/**
 * „Co tu było?”: the ready answers, „Wolne” (a gap only) and „Inne ▸” – every subcategory, in the same card. One click answers and closes. A small card at
 * the gap (at most 320 px wide; `at` – what it was asked from), on the phone a sheet from the bottom. Esc, a press elsewhere and a scroll of what it stands
 * at close it with nothing written.
 */
export function GapCard({ at, ask, choices, names, onPick, onFree, onClose }: { at: Element | null; ask: PastAsk; choices: readonly string[]; names: Names; onPick: (categoryId: string) => void; onFree?: () => void; onClose: () => void }) {
  const compact = useCompact()
  const box = useRef<HTMLDivElement>(null)
  // As the card opened: the answers never move under the pointer.
  const [offered] = useState(choices)
  const [all, setAll] = useState(false)
  // Where it was asked from – as last seen: the gap may go from the axis while the card stands.
  const from = useRef<DOMRect | null>(null)
  // Never hidden while it is measured: a hidden card takes no focus, so Enter would go on asking at the gap instead of answering.
  const [place, setPlace] = useState(() => cardPoint(at?.getBoundingClientRect() ?? null))
  const closing = useRef(onClose)
  closing.current = onClose
  useEscapeLayer(true, () => (all ? setAll(false) : onClose()))
  useOutsidePointer(!compact, box, onClose)
  useDialogFocus(box)
  useEffect(() => {
    const modal = onModal()
    const away = (e: Event) => {
      if (e.target instanceof Node && box.current?.contains(e.target)) return
      // Only a scroll that moved what it was asked from: not the axis going to the block whose panel asked, nor the end of the scroll to a gap taken by Tab.
      if (e.type === 'scroll' && at && from.current) {
        const r = at.isConnected ? at.getBoundingClientRect() : from.current
        if (Math.abs(r.top - from.current.top) < 2 && Math.abs(r.left - from.current.left) < 2) return
      }
      closing.current()
    }
    if (!compact) {
      window.addEventListener('scroll', away, true)
      window.addEventListener('resize', away)
    }
    return () => {
      modal.off()
      window.removeEventListener('scroll', away, true)
      window.removeEventListener('resize', away)
    }
  }, [at, compact])
  // Under the gap's label, kept inside the window – again once „Inne ▸” made it taller.
  useLayoutEffect(() => {
    const el = box.current
    if (compact || !el) return
    if (at?.isConnected) from.current = at.getBoundingClientRect()
    const { left: x, top: y } = cardPoint(from.current)
    setPlace(menuPlace({ x, y }, { w: el.offsetWidth, h: el.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }))
  }, [at, all, compact])
  // „Inne ▸” and the step back take the pressed button away: the focus goes on to the answers that came in its place.
  useEffect(() => {
    const el = box.current
    if (el && !el.contains(document.activeElement)) (compact ? el : (el.querySelector('button') ?? el)).focus({ preventScroll: true })
  }, [all, compact])
  const button = (id: string, first = false) => (
    <button key={id} type="button" className="btn" autoFocus={first && !compact} onClick={() => onPick(id)} data-testid={`gap-pick-${id}`}>
      {categoryName(names.rd, id)}
    </button>
  )
  const answers = all ? (
    <div className="flex max-h-[280px] flex-col gap-2 overflow-y-auto" data-testid="gap-all">
      {pickTree(names.rd, names.settings.categories).map(({ group, categories }) => {
        const ids = categories.filter((id) => names.settings.categories[id]!.kind !== 'session')
        return (
          ids.length > 0 && (
            <div key={group.id} className="flex flex-col gap-1.5">
              <span className="text-[11.5px] text-muted">{group.name}</span>
              <div className={cx('flex flex-wrap', compact ? 'gap-2.5' : 'gap-1.5')}>{ids.map((id) => button(id))}</div>
            </div>
          )
        )
      })}
    </div>
  ) : (
    <div className={cx('flex flex-wrap', compact ? 'gap-2.5' : 'gap-1.5')} data-testid="gap-answers">
      {offered.map((id, i) => button(id, i === 0))}
      {onFree && (
        <button type="button" className="btn" onClick={onFree} data-testid="gap-free">
          {FREE_LABEL}
        </button>
      )}
      <button type="button" className="btn" autoFocus={!offered.length && !compact} onClick={() => setAll(true)} data-testid="gap-other">
        {OTHER_LABEL}
      </button>
    </div>
  )
  const hours = <span className="num text-[12px] font-normal text-muted">{hoursText(ask)}</span>
  if (compact)
    return createPortal(
      <div className={SHEET_BACKDROP} {...{ [DIALOG_BACKDROP]: '' }} {...NO_GRID} onClick={(e) => e.target === e.currentTarget && onClose()} data-testid="gap-sheet">
        <Sheet
          boxRef={box}
          aria-label={GAP_TITLE}
          title={
            <span className="flex items-baseline gap-2">
              {GAP_TITLE} {hours}
            </span>
          }
          onClose={onClose}
          data-testid="gap-card"
        >
          <div className="pb-[env(safe-area-inset-bottom)]">{answers}</div>
        </Sheet>
      </div>,
      document.body
    )
  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-label={GAP_TITLE}
      tabIndex={-1}
      className="fixed z-50 flex max-w-[320px] flex-col gap-2 rounded-lg border border-line-strong bg-panel p-2.5 text-[12.5px] outline-none"
      style={place}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      {...NO_GRID}
      data-testid="gap-card"
    >
      <div className="flex items-baseline gap-2 font-semibold">
        {GAP_TITLE} {hours}
      </div>
      {answers}
    </div>,
    document.body
  )
}

/** Why the hours typed cannot be, said under the field at once; null – they can (the same rules as `pastChange`, which judges again). */
export function pastRefusal(p: PastEdges, side: 'start' | 'end', value: number): string | null {
  const capital = (t: string) => `${t[0]!.toUpperCase()}${t.slice(1)}.`
  if (side === 'end') {
    const after = p.earliestEnd - EDGE_STEP_MIN
    if (value <= p.startMin) return capital(PAST_TEXT.order)
    return value <= after ? capital(PAST_TEXT.parked(logicalClock(after))) : value > p.latestEnd ? capital(PAST_TEXT.future) : null
  }
  if (value < p.earliestStart) return capital(PAST_TEXT.before)
  if (value >= p.endMin) return capital(PAST_TEXT.order)
  return value > Math.max(p.latestStart, p.startMin) ? capital(PAST_TEXT.pause(logicalClock(p.latestStart))) : null
}

/**
 * „Zaczął się · Skończył się” of the panel – the hours a block gone by really had, apart from those of its plan below. One changed leaves the other as it is.
 * A block of the plan nobody said anything of has the plan's hours here; a change of them says it happened.
 */
export function PastFields({ past, skipped, onHours }: { past: PastEdges; skipped?: (min: number) => string | null; onHours: (hours: PastHours) => void }) {
  const check = (side: 'start' | 'end') => (v: number) => skipped?.(v) ?? pastRefusal(past, side, v)
  const other = past.ran && past.planned && !sameHours(past.planned, past) ? planText(past.planned) : null
  return (
    <section className="flex flex-col gap-3 border-b border-line pb-3" data-testid="block-past">
      <Field label={STARTED_LABEL} labelWidth={92} hint={past.start ? undefined : 'Początku sesji nie da się cofnąć – zaczyna się po „Zacznij”.'}>
        {past.start ? (
          <TimeField value={past.startMin} onCommit={(startMin) => onHours({ startMin, endMin: past.endMin })} check={check('start')} errorPlacement="below" sayWhenGone aria-label="Godzina, o której się zaczął" data-testid="block-past-start" />
        ) : (
          <span className="num text-[12.5px]" data-testid="block-past-start-kept">
            {logicalClock(past.startMin)}
          </span>
        )}
      </Field>
      <Field label={ENDED_LABEL} labelWidth={92} hint={other ?? (past.ran ? undefined : 'Nic o nim nie wiadomo – zmiana godziny zapisze, że się odbył.')}>
        <TimeField value={past.endMin} onCommit={(endMin) => onHours({ startMin: past.startMin, endMin })} check={check('end')} errorPlacement="below" sayWhenGone aria-label="Godzina, o której się skończył" data-testid="block-past-end" />
      </Field>
    </section>
  )
}

/** „Nie odbył się” and „Coś innego ▸” of the panel (the phone's bar has them too). */
export function PastButtons({ onOff, onElse }: { onOff: () => void; onElse: (at: Element) => void }) {
  return (
    <>
      <button type="button" className="btn" onClick={onOff} data-testid="block-past-off">
        {NOT_HAPPENED_LABEL}
      </button>
      <button type="button" className="btn" onClick={(e) => onElse(e.currentTarget)} data-testid="block-past-else">
        {SOMETHING_ELSE_LABEL}
      </button>
    </>
  )
}

/**
 * The phone's bar of a block gone by picked on the axis (its handles show there): its name and hours – a tap opens its panel – and „Nie odbył się · Coś
 * innego ▸ · Gotowe”. Over the menu at the bottom, as the bar of a selection.
 */
export function PastBar({ title, hours, note, onOpen, onOff, onElse, onDone }: { title: string; hours: PastHours; note: string | null; onOpen?: () => void; onOff: () => void; onElse: (at: Element) => void; onDone: () => void }): ReactNode {
  useEscapeLayer(true, onDone)
  const words = (
    <>
      <span className="min-w-0 truncate font-medium text-fg">{title}</span>
      <span className="num shrink-0 text-muted">
        {hoursText(hours)}
        {note ? ` · ${note}` : ''}
      </span>
    </>
  )
  return createPortal(
    <div
      className="fixed inset-x-0 z-40 flex flex-col gap-2 border-t border-line-strong bg-panel px-3 pt-2"
      style={{ bottom: `var(${PHONE_NAV_VAR}, 0px)`, paddingBottom: `max(0.5rem, calc(env(safe-area-inset-bottom) - var(${PHONE_NAV_VAR}, 0px)))` }}
      role="toolbar"
      aria-label="Miniony blok"
      data-testid="past-bar"
    >
      {onOpen ? (
        <button type="button" className="flex min-h-[32px] min-w-0 items-baseline gap-2 text-left text-[13px]" onClick={onOpen} data-testid="past-bar-open">
          {words}
          <span className="ml-auto shrink-0 text-muted" aria-hidden="true">
            ›
          </span>
        </button>
      ) : (
        <div className="flex min-w-0 items-baseline gap-2 text-[13px]" data-testid="past-bar-text">
          {words}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn min-w-fit flex-1 justify-center" onClick={onOff} data-testid="past-bar-off">
          {NOT_HAPPENED_LABEL}
        </button>
        <button type="button" className="btn min-w-fit flex-1 justify-center" onClick={(e) => onElse(e.currentTarget)} data-testid="past-bar-else">
          {SOMETHING_ELSE_LABEL}
        </button>
        <button type="button" className="btn btn-accent min-w-fit flex-1 justify-center" onClick={onDone} data-testid="past-bar-done">
          {PAST_DONE_LABEL}
        </button>
      </div>
    </div>,
    document.body
  )
}

export interface PastEdit {
  acts: PastActs
  /** What the axis takes (`Timeline.past`). */
  axis: TimelinePast
  /** „Coś innego ▸” of block `id` in the place of its hours, the card at `at`. */
  askInstead: (id: string, hours: PastHours, at: Element) => void
  /** The phone: the block whose handles show – null, none. */
  picked: string | null
  pick: (id: string | null) => void
  /** The card and the phone's bar. */
  overlay: ReactNode
}

/**
 * The corrections of one day on a view: the state of its card and of the block picked on the phone, over `pastActsOf`. `onPick` – the phone's tap of a
 * block gone by (the screen leaves what it had open, then calls `pick`); `onOpen` – what opens its panel from the bar (left out – none to open). `off` –
 * nothing of it now (the selection by taps goes on).
 */
export function usePastEdit(o: { view: GroupView; day: string; tiles: readonly PastTile[]; gaps: readonly PastHours[]; names: Names; onPick?: (id: string) => void; onOpen?: (id: string) => (() => void) | undefined; off?: boolean }): PastEdit {
  const compact = useCompact()
  const [ask, setAsk] = useState<{ day: string; of: PastAsk; at: Element | null } | null>(null)
  const [held, setHeld] = useState<{ day: string; id: string } | null>(null)
  const gaps = o.off ? [] : o.gaps
  const choices = useGapChoices(o.names, gaps.length > 0 || o.tiles.some((t) => t.past != null))
  const acts = pastActsOf(o)
  // Another day, a block that began again or was cancelled meanwhile: nothing picked, nothing asked.
  const tile = !o.off && compact && held?.day === o.day ? o.tiles.find((t) => t.id === held.id && t.past) : undefined
  const asked = ask?.day === o.day && (ask.of.instead == null || o.tiles.some((t) => t.id === ask.of.instead)) ? ask : null
  const askInstead = (id: string, { startMin, endMin }: PastHours, at: Element) => setAsk({ day: o.day, of: { startMin, endMin, instead: id }, at })
  const close = () => setAsk(null)
  return {
    acts,
    axis: {
      gaps,
      onGap: (gap, at) => setAsk({ day: o.day, of: gap, at }),
      onHours: (id, hours) => void acts.hours(id, hours),
      notes: (id, hours) => pastNotes(o.tiles, id, hours),
      picked: tile?.id ?? null,
      onPick: o.off || !compact ? undefined : o.onPick
    },
    askInstead,
    picked: tile?.id ?? null,
    pick: (id) => setHeld(id == null ? null : { day: o.day, id }),
    overlay: (
      <>
        {tile?.past && !asked && (
          <PastBar
            title={tile.title}
            hours={tile.past}
            note={tile.past.planned && !sameHours(tile.past.planned, tile.past) ? planText(tile.past.planned) : null}
            onOpen={o.onOpen?.(tile.id)}
            onOff={() => void acts.off(tile.id).then((ok) => ok && setHeld(null))}
            onElse={(at) => askInstead(tile.id, tile.past!, at)}
            onDone={() => setHeld(null)}
          />
        )}
        {asked && (
          <GapCard
            at={asked.at}
            ask={asked.of}
            choices={choices}
            names={o.names}
            onPick={(categoryId) => {
              close()
              // What was picked did not happen: its „Cofnij” brings the block back, not its handles.
              void acts.fill(asked.of, categoryId).then((ok) => ok && asked.of.instead != null && setHeld(null))
            }}
            onFree={
              asked.of.instead == null
                ? () => {
                    close()
                    void acts.free(asked.of)
                  }
                : undefined
            }
            onClose={close}
          />
        )}
      </>
    )
  }
}
