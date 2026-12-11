/**
 * The energy of a column of „Tydzień” and „3 dni” (D500): a narrow strip at the column's left edge, coloured by the weakest
 * pool at each minute in one of three shades – dobrze · uwaga (the weakest less than 15 above the reserve) · na rezerwie albo niżej
 * (`stripRuns`, T1281); the blocks stand right of it, nothing lies under them. A day to come is counted from the check-in
 * assumed for it (all pools 100 at 04:00, D422), and so is today before its own check-in (none yet, skipped – T2430) – its strip is
 * fainter, with the caption „przyjęte”. The pointer over the strip
 * shows the hour and the four values („10:30 · głowa 71 · emocje 66 · bodźce 41 · ciało 58”). Today's part that stands on blocks of the plan not
 * begun (D641, `track.supposed`) is fainter and dashed (`data-supposed`), its hover „ · zakładane”.
 */
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { EnergyTrack } from '@shared/engine/energyTrack'
import {
  ASSUMED_CAPTION,
  ASSUMED_FACTOR,
  ENERGY_SCALE,
  cutoffAt,
  cutoffText,
  hoverText,
  nearestSample,
  poolColor,
  POOL_LETTER,
  POOL_NAME,
  POOLS,
  STRIP_OPACITY,
  STRIP_STATE_NAME,
  stripRuns,
  SUPPOSED_DASH,
  SUPPOSED_FACTOR,
  SUPPOSED_LEGEND,
  supposedAt,
  supposedLabel,
  supposedRuns,
  WATCH_ABOVE_RESERVE,
  type StripState
} from '../plan/energyDraw'
import { useCompact } from '../../components/compact'
import { useDense } from '../../store/density'
import { axisY } from './weekLayout'
import { Term } from '../../components/Term'
import { NO_GRID } from '../plan/gridDrag'
import { useTheme } from '../../store/machine'


/** D997 (r1): the caption „przyjęte” of a column's strip – only the word takes the pointer (its explanation); the strip keeps its moves. */
export function StripAssumed({ date }: { date: string }) {
  return (
    <span className="pointer-events-none absolute top-0.5 right-1 text-[10px] leading-none text-muted" data-testid={`week-energy-assumed-${date}`}>
      {/* The word only, with `NO_GRID`: a press on it is no new block in the column (as the axis caption). */}
      <span className="pointer-events-auto" {...NO_GRID}>
        <Term id="assumed">{ASSUMED_CAPTION}</Term>
      </span>
    </span>
  )
}

export { ASSUMED_CAPTION, ASSUMED_FACTOR }
/** The strip's width; the blocks of the column start one pixel right of it (D500: nothing under them). */
export const STRIP_WIDTH = 5
/** The opacity of each shade – `plan/energyDraw.ts` (shared with the dot of the month, N21). */
export { STRIP_OPACITY }
const STATES: readonly StripState[] = ['ok', 'watch', 'low']
/** The room the hover takes beside the strip (its words are about 230 px); past the window's right edge it stands left. */
export const HOVER_ROOM = 260
const HOVER_GAP = 3
/** The least the hover keeps from the window's left edge. */
const HOVER_MARGIN = 4

/** Where the hover stands: `top` and `left` (right of the strip) or `right` (left of it). */
type Place = { top: number; left?: number; right?: number }

/**
 * Where the hover stands on the screen (T1287): right of the strip at the pointer's height – out of the column, which clips
 * what leaves it; when that would pass the window's right edge, left of the strip; when that would pass the left edge too
 * (a narrow window), from 4 px of it (T1292). `windowWidth` is the width of the page's content, without a scrollbar.
 */
export function hoverPlace(strip: { left: number; right: number }, y: number, windowWidth: number): Place {
  if (strip.right + HOVER_GAP + HOVER_ROOM <= windowWidth) return { top: y, left: strip.right + HOVER_GAP }
  if (strip.left - HOVER_GAP - HOVER_ROOM < HOVER_MARGIN) return { top: y, left: HOVER_MARGIN }
  return { top: y, right: windowWidth - strip.left + HOVER_GAP }
}

/** The hover's place for the sample at `at` – `strip` is the hit area on the screen now. */
const placeOf = (strip: DOMRect, at: number, lo: number, ppm: number): Place => hoverPlace(strip, strip.top + axisY(at, lo, ppm), document.documentElement.clientWidth)

export function EnergyStrip({ date, track, lo, ppm, height }: { date: string; track: EnergyTrack | null; lo: number; ppm: number; height: number }) {
  const theme = useTheme()
  // D641: cut where today's assumed part begins and ends.
  const runs = useMemo(() => supposedRuns(stripRuns(track), track?.supposed), [track])
  // No runs – nothing is drawn (the strip and the lanes read one span, T1286, T1290).
  const drawn = track != null && runs.length > 0
  const hitRef = useRef<HTMLDivElement>(null)
  // The state holds the sample's minute and the place; the words and the values are read from the current track at each
  // render (T1291).
  const [hover, setHover] = useState<{ at: number; place: Place } | null>(null)
  // The column loses its energy without a mouseleave (the hit area unmounts): the hover must not wait for its return (T1292).
  useEffect(() => {
    if (!drawn) setHover(null)
  }, [drawn])
  // The hover follows the strip: the place is counted again when the page scrolls (any scrolling part – the capture) or the
  // window is resized (T1292).
  const hoverAt = hover?.at
  useEffect(() => {
    if (hoverAt == null) return
    const follow = () => {
      const strip = hitRef.current
      if (strip) setHover((h) => (h ? { at: h.at, place: placeOf(strip.getBoundingClientRect(), h.at, lo, ppm) } : h))
    }
    window.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    return () => {
      window.removeEventListener('scroll', follow, true)
      window.removeEventListener('resize', follow)
    }
  }, [hoverAt, lo, ppm])
  if (!track || runs.length === 0) return null
  const assumed = track.assumed === true
  const sample = hover ? nearestSample(track, hover.at) : null
  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const s = nearestSample(track, lo + (e.clientY - r.top) / ppm)
    // A new state only when the pointer reaches another sample.
    setHover((h) => (s == null ? null : h?.at === s.at ? h : { at: s.at, place: placeOf(r, s.at, lo, ppm) }))
  }
  return (
    <>
      <div ref={hitRef} className="absolute top-0 bottom-0 left-0" style={{ width: STRIP_WIDTH + 1 }} onMouseMove={onMove} onMouseLeave={() => setHover(null)} data-testid={`week-energy-hit-${date}`}>
        <svg
          className="pointer-events-none absolute top-0 left-0"
          width={STRIP_WIDTH}
          height={height}
          role="img"
          aria-label={`Energia (${ENERGY_SCALE}) – najsłabsza pula${assumed ? ` – ${ASSUMED_CAPTION}` : ''}${track.supposed?.length ? `; ${supposedLabel(track)}` : ''}`}
          data-testid={`week-energy-${date}`}
          data-assumed={assumed ? 'true' : undefined}
        >
          {runs.map((r) => {
            const opacity = STRIP_OPACITY[r.state] * (assumed ? ASSUMED_FACTOR : 1)
            const top = axisY(r.from, lo, ppm)
            const h = Math.max(0, (r.to - r.from) * ppm)
            return (
              <g key={r.from}>
                <rect
                  x={0}
                  width={STRIP_WIDTH}
                  y={top}
                  height={h}
                  fill={poolColor(r.pool, theme)}
                  opacity={r.supposed ? opacity * SUPPOSED_FACTOR : opacity}
                  data-pool={r.pool}
                  data-state={r.state}
                  data-from={r.from}
                  data-to={r.to}
                  data-supposed={r.supposed ? 'true' : undefined}
                />
                {/* D641: the assumed part dashed – dashes as faint as the run under them (together never darker than a run of the log). */}
                {r.supposed && (
                  <line x1={STRIP_WIDTH / 2} x2={STRIP_WIDTH / 2} y1={top} y2={top + h} stroke={poolColor(r.pool, theme)} strokeWidth={STRIP_WIDTH} strokeDasharray={SUPPOSED_DASH} opacity={opacity * SUPPOSED_FACTOR} data-testid="week-energy-supposed-dash" />
                )}
              </g>
            )
          })}
          {/* D710: „Odcinam się” over the strip – grey, hatched (as on the lanes of „Dziś”). */}
          {track.cutoffs?.map((c) => (
            <rect key={`cut-${c.from}`} x={0} width={STRIP_WIDTH} y={axisY(c.from, lo, ppm)} height={Math.max(2, (c.to - c.from) * ppm)} style={{ fill: 'var(--color-cutoff-hatch)' }} data-testid="week-energy-cutoff" data-from={c.from} data-to={c.to}>
              <title>{cutoffText(c)}</title>
            </rect>
          ))}
        </svg>
      </div>
      {/* Out of the column (it clips what leaves it, T1287): on the page, at the strip's sample. */}
      {hover && sample &&
        createPortal(
          <div
            className="num pointer-events-none fixed z-50 -translate-y-1/2 rounded-sm border border-line bg-bg/95 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-fg"
            style={hover.place}
            data-testid={`week-energy-hover-${date}`}
          >
            {hoverText(sample.at, sample, supposedAt(track, sample.at), cutoffAt(track.cutoffs, sample.at))}
          </div>,
          document.body
        )}
      {assumed && <StripAssumed date={date} />}
    </>
  )
}

/** Where the phone's „Gęsta” draws the legend (D901, T4961, T4972): the „?” in the hint's row, the opened legend right under that row. Null until the element stands. */
export interface LegendSlots {
  toggle: HTMLElement | null
  body: HTMLElement | null
}

/**
 * The legend of the strip (D500): the scale, the colour of each pool, the three shades with what they mean. `slots` (the phone's „Gęsta”): the „?” goes into `slots.toggle`
 * and stays there open and folded, the legend itself into `slots.body` – nothing is drawn until both stand (the „?” was drawn in place first and then moved); none – in place.
 */
export function EnergyStripLegend({ slots = null }: { slots?: LegendSlots | null }) {
  const compact = useCompact()
  const dense = useDense()
  const [open, setOpen] = useState(false)
  if (dense && slots) {
    if (!slots.toggle || !slots.body) return null
    return (
      <>
        {createPortal(<LegendToggle open={open} onClick={() => setOpen(!open)} />, slots.toggle)}
        {open && createPortal(<LegendRows />, slots.body)}
      </>
    )
  }
  // The phone (D875, T4605): the legend folded under „?” – it took a screen of the grid's height.
  if (compact && !open) return <LegendToggle open={false} onClick={() => setOpen(true)} />
  return <LegendRows toggle={compact ? <LegendToggle open onClick={() => setOpen(false)} /> : null} />
}

function LegendRows({ toggle = null }: { toggle?: ReactNode }) {
  const theme = useTheme()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted" data-testid="week-energy-legend">
      {toggle}
      <span>{ENERGY_SCALE} · pasek: najsłabsza pula</span>
      {POOLS.map((p) => (
        <span key={p} className="inline-flex items-center gap-1">
          <span className="inline-block h-2.5 w-1.5 rounded-[1px]" style={{ background: poolColor(p, theme) }} />
          {POOL_LETTER[p]} {POOL_NAME[p]}
        </span>
      ))}
      {STATES.map((s) => (
        <span key={s} className="inline-flex items-center gap-1" data-testid={`week-energy-legend-${s}`}>
          <span className="inline-block h-2.5 w-1.5 rounded-[1px]" style={{ background: poolColor('head', theme), opacity: STRIP_OPACITY[s] }} />
          {s === 'watch' ? `${STRIP_STATE_NAME[s]} (mniej niż ${WATCH_ABOVE_RESERVE} nad rezerwą)` : STRIP_STATE_NAME[s]}
        </span>
      ))}
      {/* D641: today's part counted from blocks of the plan not begun. */}
      <span className="inline-flex items-center gap-1" data-testid="week-energy-legend-supposed">
        <span className="inline-block h-2.5 w-0 border-l-[3px] border-dashed" style={{ borderColor: poolColor('head', theme) }} />
        {SUPPOSED_LEGEND}
      </span>
    </div>
  )
}

function LegendToggle({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className="h-[20px] w-[20px] shrink-0 self-start rounded-full border border-line-strong text-[11px] leading-none text-muted hover:bg-hover hover:text-fg"
      aria-expanded={open}
      aria-label="Co znaczą pasy energii"
      title="Co znaczą pasy energii"
      onClick={onClick}
      data-testid="week-energy-legend-toggle"
    >
      ?
    </button>
  )
}
