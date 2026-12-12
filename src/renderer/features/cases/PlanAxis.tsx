/**
 * The mini-„Dziś” under the fields of „Zaplanuj…” (D658, D694: it replaced the horizontal band of the day) – a vertical axis of the day as
 * „Dziś” draws it, small and for one choice (not `Timeline`: its drags, panels and edges would not fit a form): the hours on the left, the
 * day's blocks with their names and hours in the colours of their categories (one in the background and parallel ones side by side, the lanes
 * of `tileLanes` – D476), its free gaps (D624) – the places of D659's buttons marked in them –, the line „teraz” with the part gone by dimmed,
 * the shadow of the sprawa (of a group – each one after another) where it would stand at the day and the hour of the fields – beside the
 * first block of a group when it is asked „Równolegle z „…”” –, the blocks it pushes apart at their new places with their old places dashed
 * (`planPreview.ts` – the write's own count, T3060). The window is about 3 h high around the hour of the field and scrolls over the whole day.
 * A click on a gap puts the hour of that point into the field (`onPick`, as typed – nothing is planned until „Zaplanuj” / „Postaw na osi”);
 * a click on a block opens its menu (`ContextMenu`, the keys of the menu too): „Godzina tutaj” puts the block's start into the field,
 * „Równolegle z „…”” (`onBeside`) asks the sprawa to stand beside it (D492: in its group from its start with its own length, right after a
 * full group; a begun group – from now) – offered only while the preview finds a place beside that block (a buffer of decompression and a block
 * past – none). A shadow on a block it cannot push is rose, never refused (D72). A day not read yet – „Liczę dzień…”, one that cannot be
 * read (its log not known, its read failed – T3073) – its line, no axis guessed (T3065).
 */
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { groupBlockMinutes } from '@shared/engine/casesGroup'
import { GAP_STEP_MIN } from '@shared/engine/gapFill'
import type { SlotsFound } from '@shared/engine/gapSlots'
import { logicalClock } from '@shared/format'
import { blockEdgeDim, blockFill, blockFillDim, categoryStrong } from '@shared/theme'
import { ContextMenu, menuBind, menuPoint, type MenuEntry } from '../../components/ContextMenu'
import { cx } from '../../components/ui'
import { usePpm } from '../../store/density'
import { useMachine, useTheme } from '../../store/machine'
import { tileLanes } from '../plan/parallelDrag'
import type { BlockSpan } from '../plan/Timeline'
import { minuteUp, slotGone } from './gapSlots'
import { targetNameOf } from './besideText'
import { besideBlockIds, dayText, NO_BESIDE_TEXT, OWN_BLOCK_TEXT } from './planBeside'
import { AXIS_COUNTING_TEXT, AXIS_UNREADABLE_TEXT, coveredAt, gapStartAt, type AxisTile } from './planPreview'
import type { PlanAxisState } from './usePlanAxis'

/** The height of the window, minutes of the day (about 3 h around the hour of the field). */
const WINDOW_MIN = 180
/** The lowest a tile is drawn, pixels (as „Dziś”). */
const MIN_H = 20
/** The width of the column of hours, pixels. */
const HOURS_W = 38
export { NO_BESIDE_TEXT, OWN_BLOCK_TEXT }

export function PlanAxis({
  state,
  slots,
  onPick,
  onBeside,
  className
}: {
  state: PlanAxisState
  /** The places of D659's buttons – the ones of this day are marked on the axis. */
  slots?: SlotsFound | null
  /** A click on a gap, „Godzina tutaj” – the hour for the field of the form (it also lets go of a block chosen for „Równolegle”). */
  onPick: (startMin: number) => void
  /** „Równolegle z „…””: the block chosen (the sprawa stands beside it). */
  onBeside: (target: string) => void
  className?: string
}) {
  const { model, failed, date, today, records, planned, preview, ask, now, max, lengthMin, group } = state
  const brightness = useMachine((s) => s.prefs.brightness)
  const theme = useTheme()
  // D898: the axis' scale of this window (the phone's „Gęsta” – 44 px an hour), as the one of „Dziś”.
  const ppm = usePpm()
  const [menu, setMenu] = useState<{ id: string; at: { x: number; y: number }; items: MenuEntry[] } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  // The day the window was last centred on its shadow: later it follows the shadow only when that goes out of the window.
  const centred = useRef('')
  // Where the eye goes: the shadows (a group – all of them), else the block chosen, else now (today) or the day's beginning.
  const shown = preview?.shadows.length ? { start: Math.min(...preview.shadows.map((s) => s.startMin)), end: Math.max(...preview.shadows.map((s) => s.endMin)) } : null
  const focusTile = ask && preview ? preview.tiles.find((t) => t.id === ask.target) : undefined
  const focus = shown ?? (focusTile ? { start: focusTile.startMin, end: focusTile.endMin } : preview?.nowMin != null ? { start: preview.nowMin, end: preview.nowMin + 30 } : preview ? { start: preview.from, end: preview.from + 30 } : null)
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || !preview || !focus) return
    const top = (focus.start - preview.from) * ppm
    const bottom = (focus.end - preview.from) * ppm
    const first = centred.current !== preview.date
    centred.current = preview.date
    if (first || top < el.scrollTop || bottom > el.scrollTop + el.clientHeight) el.scrollTop = Math.max(0, (top + bottom) / 2 - el.clientHeight / 2)
  }, [preview?.date, preview?.from, focus?.start, focus?.end, ppm])
  // A menu belongs to the day and the tile it was opened on: another day, or a tile the count no longer has – closed (it would act on a block that is not there).
  const menuDate = useRef(preview?.date)
  useEffect(() => {
    const other = menuDate.current !== preview?.date
    menuDate.current = preview?.date
    if (menu && (other || !preview?.tiles.some((t) => t.id === menu.id))) setMenu(null)
  }, [preview, menu])
  if (failed) return <AxisNote text={AXIS_UNREADABLE_TEXT} className={className} />
  if (!model || model.date !== date) return <AxisNote text={AXIS_COUNTING_TEXT} className={className} />
  if (!state.ready) return <AxisNote text={AXIS_UNREADABLE_TEXT} className={className} />
  // A count that failed (T3066): no axis rather than a wrong one – the fields and the buttons stay.
  if (!preview) return null
  const span = Math.max(1, preview.to - preview.from)
  const y = (m: number) => (Math.min(preview.to, Math.max(preview.from, m)) - preview.from) * ppm
  const tall = (s: BlockSpan) => Math.max(0, Math.min(preview.to, s.endMin) - Math.max(preview.from, s.startMin)) * ppm
  const content = span * ppm
  const total = planned && planned.blocks.length ? planned.blocks.reduce((sum, b) => sum + b.durationMin, 0) : (lengthMin ?? groupBlockMinutes(records))
  const marked = (slots?.slots ?? []).filter((s) => s.date === date && !slotGone(s, today, now))
  const pick = (gap: BlockSpan, e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    // The keyboard (a click without a point) – the gap's beginning; the mouse – the minute under it.
    const keyboard = e.detail === 0 || rect.height <= 0
    const min = keyboard ? gap.startMin : gap.startMin + ((e.clientY - rect.top) / rect.height) * (gap.endMin - gap.startMin)
    // T3072: the mouse on a block moved there or on a shadow – a click on a block, nothing.
    if (!keyboard && coveredAt(preview, min)) return
    const at = gapStartAt(gap, min, total, date === today ? minuteUp(today, Date.now()) : Number.NEGATIVE_INFINITY)
    if (at != null) onPick(at)
  }
  /** D694: the menu of a block – „Godzina tutaj” and „Równolegle z „…”” (off with its reason where no place beside it). */
  const openMenu = (t: AxisTile, at: { x: number; y: number }) => {
    // T3062: today never before the minute now (on the grid of 5 min, as a click on a gap) – a block begun or past gives its place from now.
    const from = t.was?.startMin ?? t.startMin
    const notBefore = date === today ? Math.ceil(minuteUp(today, Date.now()) / GAP_STEP_MIN) * GAP_STEP_MIN : Number.NEGATIVE_INFINITY
    const here = Math.max(from, notBefore)
    setMenu({
      id: t.id,
      at,
      items: [
        { label: 'Godzina tutaj', onPick: () => onPick(here), testId: 'plan-axis-menu-here' },
        state.canBeside(t.id)
          ? { label: `Równolegle z „${t.title}”`, onPick: () => onBeside(t.id), testId: 'plan-axis-menu-beside' }
          : { label: `Równolegle z „${t.title}”`, disabled: state.ownBlock(t.id) ? OWN_BLOCK_TEXT : NO_BESIDE_TEXT, testId: 'plan-axis-menu-beside' }
      ]
    })
  }
  // The new blocks that stand in the group of the block chosen share a lane with it (D694); the others overlay what is under them, as before.
  const aside = besideBlockIds(planned)
  const lanes = tileLanes(
    [...preview.tiles.filter((t) => !t.gone).map((t) => ({ id: t.id, startMin: t.startMin, endMin: t.endMin })), ...preview.shadows.filter((s) => aside.has(s.id)).map((s) => ({ id: s.id, startMin: s.startMin, endMin: s.endMin }))],
    MIN_H / ppm
  )
  const place = (id: string) => {
    const lane = lanes.get(id) ?? { lane: 0, lanes: 1 }
    return { lane, left: `calc(${(lane.lane / lane.lanes) * 100}% + ${lane.lane ? 1 : 0}px)`, width: `calc(${100 / lane.lanes}% - ${lane.lanes > 1 ? 2 : 0}px)` }
  }
  const hours: number[] = []
  for (let h = Math.ceil(preview.from / 60) * 60; h < preview.to; h += 60) hours.push(h)
  const tile = (t: AxisTile) => {
    const { lane, left, width } = place(t.id)
    const narrow = lane.lanes >= 3
    const h = Math.max(MIN_H, tall(t) - 1)
    const tiny = h < 34
    const dim = t.dim && !t.supposed
    const style = {
      top: y(t.startMin),
      height: h,
      left: t.gone ? 0 : left,
      width: t.gone ? '100%' : width,
      background: t.gone ? 'transparent' : dim ? blockFillDim(t.color, theme, brightness) : blockFill(t.color, theme, brightness),
      borderColor: dim ? blockEdgeDim(t.color, theme) : categoryStrong(t.color, theme),
      // Pushed apart: at its new place, dashed round (its old place dashed too – `plan-axis-was`).
      ...(t.was ? { outline: `1px dashed ${categoryStrong(t.color, theme)}`, outlineOffset: -1 } : {})
    }
    const title = t.gone ? `${t.title} – zejdzie z osi` : t.was ? `${t.title}: ${logicalClock(t.was.startMin)} → ${logicalClock(t.startMin)}` : `${t.title} ${logicalClock(t.startMin)}–${logicalClock(t.endMin)}`
    const data = {
      'data-testid': 'plan-axis-block',
      'data-id': t.id,
      'data-start': t.startMin,
      'data-end': t.endMin,
      ...(t.was ? { 'data-was-start': t.was.startMin, 'data-was-end': t.was.endMin } : {}),
      ...(t.gone ? { 'data-gone': 'true' } : {}),
      ...(t.background ? { 'data-background': 'true' } : {}),
      ...(lane.lanes > 1 ? { 'data-lane': `${lane.lane}/${lane.lanes}` } : {}),
      ...(ask?.target === t.id ? { 'data-beside-target': 'true' } : {})
    }
    const classes = cx('absolute overflow-hidden rounded-[3px] border-l-[3px] px-1.5 text-left leading-tight', 'pointer-events-none', t.gone && 'border border-dashed', t.supposed && 'border-y border-r border-dashed', ask?.target === t.id && 'ring-2 ring-lamp')
    const body = (
      <>
        <div className={cx('flex min-w-0 items-baseline gap-1.5', tiny ? 'text-[11px]' : 'pt-0.5 text-[12px]')}>
          {!narrow && <span className="num shrink-0 text-[11px] text-muted">{logicalClock(t.startMin)}</span>}
          <span className="truncate text-fg">{t.title}</span>
        </div>
        {!tiny && !narrow && (
          <div className="num truncate text-[11px] text-muted">
            {logicalClock(t.startMin)}–{logicalClock(t.endMin)}
          </div>
        )}
      </>
    )
    if (t.gone)
      return (
        <div key={t.id} className={classes} style={style} title={title} {...data}>
          {body}
        </div>
      )
    const open = menuBind((at) => openMenu(t, at))
    // Only the part of the tile that is the block's own takes the pointer (the tile is drawn at least `MIN_H` high – the rest of it, the gap behind it, is the
    // gap's); a block in the background takes none of its place (the gap under it is free – D624): a narrow strip at its edge opens its menu. The keys go
    // through the button, the clicks of the strip bubble to it.
    const hit = Math.max(4, tall(t) - 1)
    return (
      <button key={t.id} type="button" className={classes} style={style} title={title} aria-haspopup="menu" onClick={(e) => openMenu(t, menuPoint(e.nativeEvent, e.currentTarget))} {...open} {...data}>
        {body}
        <span className={cx('pointer-events-auto absolute top-0 cursor-pointer', t.background ? 'right-0 w-[12px] bg-fg/10 hover:bg-fg/25' : 'right-0 left-0')} style={{ height: hit }} title={title} aria-hidden="true" data-testid="plan-axis-block-hit" data-id={t.id} />
      </button>
    )
  }
  // The block named is the one clicked (the same as the menu's „Równolegle z „Y””, the toast and the line after the write).
  const text = dayText(preview, planned, ask ? targetNameOf(state.ready.ctx.plan, state.names, ask.target) : null, max)
  return (
    <div className={cx('flex min-w-0 flex-col gap-0.5', className)} data-testid="plan-axis" data-date={preview.date} data-from={preview.from} data-to={preview.to} data-group={group ? 'true' : undefined}>
      <div ref={scroller} className="relative overflow-y-auto rounded-lg border border-line bg-bg" style={{ height: Math.min(content, WINDOW_MIN * ppm) }} aria-label={`Oś dnia ${logicalClock(preview.from)}–${logicalClock(preview.to)}`} data-testid="plan-axis-scroll">
        <div className="relative flex" style={{ height: content }}>
          <div className="num relative shrink-0 text-[10px] leading-[12px] text-muted" style={{ width: HOURS_W }} aria-hidden="true">
            {hours.map((h) => (
              <span key={h} className="absolute right-1" style={{ top: y(h) + 1 }}>
                {logicalClock(h)}
              </span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1 border-l border-line">
            {hours.map((h) => (
              <div key={h} className="pointer-events-none absolute right-0 left-0 border-t border-line/60" style={{ top: y(h) }} aria-hidden="true" />
            ))}
            {preview.gaps.map((g) => (
              <button
                // By its end (T3076): today its start follows the clock – the same button stays (the focus with it).
                key={`gap-${g.endMin}`}
                type="button"
                className="absolute right-0 left-0 cursor-pointer rounded-[2px] border border-sea/40 bg-sea-soft hover:bg-sea/30 focus-visible:bg-sea/30"
                style={{ top: y(g.startMin), height: tall(g) }}
                onClick={(e) => pick(g, e)}
                aria-label={`Wolne ${logicalClock(g.startMin)}–${logicalClock(g.endMin)}`}
                title={`Wolne ${logicalClock(g.startMin)}–${logicalClock(g.endMin)} – kliknij, by wpisać godzinę`}
                data-testid="plan-axis-gap"
                data-start={g.startMin}
                data-end={g.endMin}
              />
            ))}
            {preview.nowMin != null && preview.nowMin > preview.from && <div className="pointer-events-none absolute top-0 right-0 left-0 bg-cutoff" style={{ height: y(preview.nowMin) }} aria-hidden="true" />}
            {marked.map((s) => (
              <div key={`slot-${s.startMin}`} className="pointer-events-none absolute left-0 w-[3px] rounded-full bg-lamp" style={{ top: y(s.startMin), height: Math.max(3, tall(s)) }} aria-hidden="true" data-testid="plan-axis-slot" data-start={s.startMin} />
            ))}
            {preview.tiles.filter((t) => t.was).map((t) => (
              <div key={`was-${t.id}`} className="pointer-events-none absolute right-0 left-0 rounded-[3px] border border-dashed" style={{ top: y(t.was!.startMin), height: Math.max(MIN_H, tall(t.was!) - 1), borderColor: blockEdgeDim(t.color, theme) }} aria-hidden="true" data-testid="plan-axis-was" data-of={t.id} data-start={t.was!.startMin} data-end={t.was!.endMin} />
            ))}
            {preview.tiles.map(tile)}
            {preview.shadows.map((s, k) => {
              const { lane, left, width } = aside.has(s.id) ? place(s.id) : { lane: { lane: 0, lanes: 1 }, left: 0, width: '100%' }
              return (
                <div
                  key={`shadow-${k}`}
                  className={cx('pointer-events-none absolute z-10 overflow-hidden rounded-[3px] border-2 border-dashed px-1.5 leading-tight', s.clash ? 'border-rose bg-rose-soft' : 'border-lamp bg-lamp/20')}
                  style={{ top: y(s.startMin), height: Math.max(MIN_H, tall(s) - 1), left, width }}
                  title={`${s.title} ${logicalClock(s.startMin)}–${logicalClock(s.endMin)}${s.clash ? ` · nachodzi na „${s.clash}”` : ''}`}
                  data-testid="plan-axis-shadow"
                  data-start={s.startMin}
                  data-end={s.endMin}
                  data-clash={s.clash ? 'true' : 'false'}
                  {...(lane.lanes > 1 ? { 'data-lane': `${lane.lane}/${lane.lanes}` } : {})}
                  {...(aside.has(s.id) ? { 'data-beside': 'true' } : {})}
                >
                  {!s.clash && <div className="truncate text-[11.5px] text-fg">{s.title}</div>}
                </div>
              )
            })}
            {preview.nowMin != null && preview.nowMin >= preview.from && preview.nowMin <= preview.to && <div className="pointer-events-none absolute right-0 left-0 z-20 h-px bg-fg" style={{ top: y(preview.nowMin) }} aria-hidden="true" title="teraz" data-testid="plan-axis-now" />}
          </div>
        </div>
      </div>
      {text && (
        <span className="text-[11.5px] text-muted" data-testid="plan-axis-text">
          {text}
        </span>
      )}
      {menu && <ContextMenu title={preview.tiles.find((t) => t.id === menu.id)?.title ?? ''} at={menu.at} items={menu.items} onClose={() => setMenu(null)} testId="plan-axis-menu" />}
    </div>
  )
}

function AxisNote({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cx('text-[11.5px] text-muted', className)} data-testid="plan-axis-note">
      {text}
    </span>
  )
}
