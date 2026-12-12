/**
 * The energy beside the axis of „Dziś” (D500): four narrow lanes G · E · B · C (głowa, emocje, bodźce, ciało), each 0–100, a filled bar
 * of the smoothed forecast (`energyDraw.ts`, T1280), lighter where it stands below the reserve; the reserve is a tick in each
 * lane, the letters stay over the lanes while the axis scrolls, the four numbers of now stand at the line „teraz”, and the
 * pointer over the lanes shows the hour and the four values („10:30 · głowa 71 · emocje 66 · bodźce 41 · ciało 58”). Counted from the
 * assumed check-in (today before its own check-in, a day to come – T2430): the bars `ASSUMED_FACTOR` fainter, the numbers at „teraz”
 * at `ASSUMED_NOW_OPACITY`, the caption „przyjęte” under the letters. Today's parts that stand on blocks of the plan not begun (D641, `track.supposed`):
 * the bars `SUPPOSED_FACTOR` fainter with a dashed edge (`energy-supposed`), the hover „ · zakładane”, the numbers at „teraz” on such a part as fainter
 * as from the assumed check-in. D710: „Odcinam się” (`track.cutoffs`) – a grey band hatched across all four lanes (`energy-cutoff`), the hover
 * there adds „odcięcie – koszty stoją”.
 */
import { useId, useMemo, useState, type MouseEvent } from 'react'
import { create } from 'zustand'
import { useCompact } from '../../components/compact'
import { Term } from '../../components/Term'
import { NO_GRID } from './gridDrag'


import { useDense } from '../../store/density'
import type { EnergyTrack } from '@shared/engine/energyTrack'
import { useTheme } from '../../store/machine'
import {
  ASSUMED_CAPTION,
  ASSUMED_FACTOR,
  ASSUMED_NOW_OPACITY,
  COST_SCALE_TEXT,
  cutoffAt,
  cutoffText,
  ENERGY_SCALE,
  hoverText,
  laneAreaPath,
  laneEdgePath,
  nearestSample,
  poolCurves,
  poolColor,
  POOL_LETTER,
  POOL_NAME,
  POOLS,
  reserveColor,
  spansAbove,
  SUPPOSED_DASH,
  SUPPOSED_FACTOR,
  SUPPOSED_LEGEND,
  SUPPOSED_WORD,
  supposedAt,
  supposedLabel,
  valuesAt
} from './energyDraw'

/** The width of the column of lanes (the strip of all-day events leaves the same place free over it). */
export const LANES_WIDTH = 63
/** A lane's width and the gaps around the lanes (pixels): 3 + 12 + 3 + 12 + 3 + 12 + 3 + 12 + 3 = 63 (D520: four lanes). */
export const LANE_WIDTH = 12
const LANE_GAP = 3
/** The measures of the column: its width, a lane's width, the gap around the lanes. */
export interface LaneDims {
  readonly width: number
  readonly lane: number
  readonly gap: number
}
export const LANES_NORMAL: LaneDims = { width: LANES_WIDTH, lane: LANE_WIDTH, gap: LANE_GAP }
/** The phone's „Gęsta” (D898): 2 + 6 + 2 + 6 + 2 + 6 + 2 + 6 + 2 = 34. */
export const LANES_DENSE: LaneDims = { width: 34, lane: 6, gap: 2 }
/** The measures for this window: the phone's „Gęsta” has the narrow column, every other the one of 1.48.0. */
export function useLaneDims(): LaneDims {
  return useDense() ? LANES_DENSE : LANES_NORMAL
}
/** The left edge of a pool's lane. */
export const laneLeft = (i: number, d: LaneDims = LANES_NORMAL): number => d.gap + i * (d.lane + d.gap)
/** The opacity of the bar above the reserve, and at it or below it (D500: lighter; D689 – the one threshold). */
export const BAR_OPACITY = 0.85
export const BAR_BELOW_OPACITY = 0.3
/** The height of a number at „teraz”: it stands centred on the line (half above, half below). */
export const NOW_CHIP_HEIGHT = 12

/**
 * The box of the number at „teraz” of lane `i` on the line at `lineY`. Over the lanes of 12 px the number stands centred on the line; over the narrow ones
 * of „Gęsta” (a pitch of 8 px – two digits do not fit) they take turns: the 1st and 3rd just above the line, the 2nd and 4th just below it, 14 px wide each
 * (the same row never has two within 16 px), kept within the column.
 */
export function nowChipBox(i: number, lineY: number, d: LaneDims): { top: number; height: number; left: number; width: number } {
  if (d !== LANES_DENSE) return { top: lineY - NOW_CHIP_HEIGHT / 2, height: NOW_CHIP_HEIGHT, left: laneLeft(i, d) - 1, width: d.lane + 2 }
  const width = 14
  const centre = laneLeft(i, d) + d.lane / 2
  return { top: i % 2 === 0 ? lineY - NOW_CHIP_HEIGHT : lineY, height: NOW_CHIP_HEIGHT, left: Math.min(Math.max(centre - width / 2, 0), d.width - width), width }
}

/** D978: whether the legend of the lanes is open on the phone's „Dziś” – its letters „G E B C” over the lanes open and close it (`EnergyLegendRow` under the budget's line); only the window keeps it. */
export const useEnergyLegend = create<{ open: boolean }>(() => ({ open: false }))
export const toggleEnergyLegend = (): void => useEnergyLegend.setState((s) => ({ open: !s.open }))
const LEGEND_NAME = 'Co znaczą pasy energii i liczby kosztu'

/**
 * `nowColor` – the colour of the axis' line „teraz” (the tone of its marker in `Timeline`), the lanes draw it on. `legend` (the phone's „Dziś”, D978) – the letters
 * over the lanes are the button of the legend (`energy-legend-toggle`: it replaces the „?” of the budget's line there); its touch area is 44 px high down over the lanes
 * and out into the page's right padding, never up over the row above.
 */
export function EnergyLanes({ track, lo, ppm, height, nowAt, nowColor, legend = false }: { track: EnergyTrack; lo: number; ppm: number; height: number; nowAt: number | null; nowColor: string; legend?: boolean }) {
  const theme = useTheme()
  const clip = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  // The phone (D882, FX-23, T4611): the row of the letters hides the lanes' dashed reserve lines under it – at 85 % they cut through „G E B C” and „przyjęte”.
  const compact = useCompact()
  const dims = useLaneDims()
  const dense = dims === LANES_DENSE
  const { width: W, lane: LW } = dims
  const left = (i: number) => laneLeft(i, dims)
  const curves = useMemo(() => poolCurves(track), [track])
  const y = (min: number) => (min - lo) * ppm
  // The bars and their spans above the reserve (D689): counted once a track and a scale, not at every move of the pointer.
  const drawn = useMemo(() => {
    const yOf = (min: number) => (min - lo) * ppm
    return POOLS.map((p, i) => {
      const x0 = left(i)
      const x = (v: number) => x0 + (v / 100) * LW
      return { pool: p, x0, d: laneAreaPath(curves[p], x0, x, yOf), edge: laneEdgePath(curves[p], x, yOf), spans: spansAbove(curves[p], track.reserve) }
    })
  }, [curves, lo, ppm, track.reserve, dims])
  const now = nowAt == null ? null : valuesAt(curves, nowAt)
  // The state holds only the sample's minute; its words and values are read from the current track at each render, so a
  // forecast counted again under a standing pointer shows its new numbers (T1291).
  const [hover, setHover] = useState<number | null>(null)
  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const s = nearestSample(track, lo + (e.clientY - e.currentTarget.getBoundingClientRect().top) / ppm)
    // A new state only when the pointer reaches another sample.
    setHover(s?.at ?? null)
  }
  const sample = hover == null ? null : nearestSample(track, hover)
  const reserveX = (i: number) => left(i) + (track.reserve / 100) * LW
  const assumed = track.assumed === true
  const faint = assumed ? ASSUMED_FACTOR : 1
  // D641: the assumed parts – the plain bars stand outside them, inside them fainter with a dashed edge; the numbers at „teraz” on one – fainter.
  const supposed = track.supposed?.filter((x) => x.to > x.from) ?? []
  const nowSupposed = nowAt != null && supposedAt(track, nowAt)
  const legendOpen = useEnergyLegend((s) => s.open)
  const letters = POOLS.map((p, i) => (
    <span key={p} className="absolute top-0 text-center text-[9px] leading-3 font-medium" style={{ left: left(i), width: LW, color: poolColor(p, theme) }} title={POOL_NAME[p]}>
      {POOL_LETTER[p]}
    </span>
  ))
  return (
    <div className="relative shrink-0 border-l border-line" style={{ width: W, height }} onMouseMove={onMove} onMouseLeave={() => setHover(null)} data-testid="energy-track" data-assumed={assumed ? 'true' : undefined}>
      <svg width={W} height={height} className="absolute top-0 left-0" role="img" aria-label={`${ENERGY_SCALE}: ${POOLS.map((p) => POOL_NAME[p]).join(', ')}; rezerwa ${track.reserve}${assumed ? ` – ${ASSUMED_CAPTION}` : ''}${supposed.length ? `; ${supposedLabel(track)}` : ''}`}>
        <defs>
          {drawn.map(({ pool: p, spans }) => (
            <clipPath key={p} id={`${clip}-${p}`}>
              {spans.map(([a, b]) => (
                <rect key={a} x={0} width={W} y={y(a)} height={Math.max(0, y(b) - y(a))} data-from={a.toFixed(1)} data-to={b.toFixed(1)} />
              ))}
            </clipPath>
          ))}
          {supposed.length > 0 && (
            <>
              <clipPath id={`${clip}-facts`}>
                {/* Between the assumed parts: above the first, between each two, below the last. */}
                {[{ to: lo }, ...supposed].map((x, i) => {
                  const top = y(x.to)
                  const next = supposed[i]
                  const bottom = next ? y(next.from) : height
                  return <rect key={i} x={0} width={W} y={top} height={Math.max(0, bottom - top)} />
                })}
              </clipPath>
              <clipPath id={`${clip}-supposed`}>
                {supposed.map((x) => (
                  <rect key={x.from} x={0} width={W} y={y(x.from)} height={Math.max(0, y(x.to) - y(x.from))} data-from={x.from} data-to={x.to} />
                ))}
              </clipPath>
            </>
          )}
        </defs>
        {drawn.map(({ pool: p, x0, d }, i) => {
          return (
            <g key={p} data-testid={`energy-lane-${p}`}>
              <rect x={x0} width={LW} y={0} height={height} fill={poolColor(p, theme)} opacity={0.08} />
              <g clipPath={supposed.length ? `url(#${clip}-facts)` : undefined}>
                <path d={d} fill={poolColor(p, theme)} opacity={BAR_BELOW_OPACITY * faint} data-testid={`energy-bar-${p}`} />
                <path d={d} fill={poolColor(p, theme)} opacity={BAR_OPACITY * faint} clipPath={`url(#${clip}-${p})`} data-testid={`energy-bar-full-${p}`} />
              </g>
              <line x1={reserveX(i)} x2={reserveX(i)} y1={0} y2={height} stroke={reserveColor(theme)} strokeDasharray="2 3" strokeWidth={1} data-testid={`energy-reserve-${p}`} />
            </g>
          )
        })}
        {supposed.length > 0 && (
          <g clipPath={`url(#${clip}-supposed)`} data-testid="energy-supposed">
            {drawn.map(({ pool: p, d, edge }) => (
              <g key={p}>
                <path d={d} fill={poolColor(p, theme)} opacity={BAR_BELOW_OPACITY * faint * SUPPOSED_FACTOR} />
                <path d={d} fill={poolColor(p, theme)} opacity={BAR_OPACITY * faint * SUPPOSED_FACTOR} clipPath={`url(#${clip}-${p})`} />
                <path d={edge} fill="none" stroke={poolColor(p, theme)} strokeWidth={1} strokeDasharray={SUPPOSED_DASH} opacity={faint} data-testid={`energy-supposed-edge-${p}`} />
              </g>
            ))}
          </g>
        )}
        {/* D710: „Odcinam się” across the four lanes – grey, hatched (the theme's tokens). */}
        {(track.cutoffs?.length ?? 0) > 0 && (
          <>
            <pattern id={`${clip}-cutoff`} width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={7} height={7} style={{ fill: 'var(--color-cutoff)' }} />
              <line x1={0} y1={0} x2={0} y2={7} style={{ stroke: 'var(--color-cutoff-hatch)' }} strokeWidth={2} />
            </pattern>
            {track.cutoffs!.map((c) => (
              <rect key={c.from} x={0} width={W} y={y(c.from)} height={Math.max(2, y(c.to) - y(c.from))} fill={`url(#${clip}-cutoff)`} data-testid="energy-cutoff" data-from={c.from} data-to={c.to}>
                <title>{cutoffText(c)}</title>
              </rect>
            ))}
          </>
        )}
        {nowAt != null && <line x1={0} x2={W} y1={y(nowAt)} y2={y(nowAt)} stroke={nowColor} strokeWidth={1} data-testid="energy-now-line" />}
        {sample && <line x1={0} x2={W} y1={y(sample.at)} y2={y(sample.at)} stroke={nowColor} strokeOpacity={0.5} strokeWidth={1} />}
      </svg>
      {/* The letters over the lanes – they stay at the top while the axis scrolls (under a computer's sticky bands B+ – `--sticky-head`, T5852); counted from the assumed check-in, „przyjęte” under them. */}
      <div className={`sticky top-[var(--sticky-head,0px)] z-10 ${legend ? '' : 'pointer-events-none'} ${compact ? 'bg-bg' : 'bg-bg/85'} ${assumed ? 'h-[22px]' : 'h-3'}`} data-testid="energy-letters">
        {legend ? (
          <button
            type="button"
            data-dense=""
            className="absolute top-0 left-0 block h-3 w-full cursor-pointer after:absolute after:top-0 after:-right-[16px] after:-bottom-[32px] after:left-0 after:content-['']"
            aria-expanded={legendOpen}
            aria-label={LEGEND_NAME}
            title={LEGEND_NAME}
            onClick={toggleEnergyLegend}
            data-testid="energy-legend-toggle"
          >
            {letters}
          </button>
        ) : (
          letters
        )}
        {assumed && <AssumedCaption />}
      </div>
      {nowAt != null && now && (
        // Each number centred on the line „teraz”: its top half its height above the line.
        <div className="pointer-events-none absolute inset-0 z-10" style={assumed || nowSupposed ? { opacity: ASSUMED_NOW_OPACITY } : undefined} data-testid="energy-now" data-supposed={nowSupposed ? 'true' : undefined}>
          {POOLS.map((p, i) => (
            <span
              key={p}
              className={`num absolute rounded-[2px] bg-bg/90 text-center ${dense ? 'text-[8px]' : 'text-[9px]'}`}
              style={{ ...nowChipBox(i, y(nowAt), dims), lineHeight: `${NOW_CHIP_HEIGHT}px`, color: poolColor(p, theme) }}
              aria-label={`${POOL_NAME[p]} ${now[p]}${nowSupposed ? ` – ${SUPPOSED_WORD}` : ''}`}
              data-testid={`energy-now-${p}`}
            >
              {now[p]}
            </span>
          ))}
        </div>
      )}
      {sample && (
        <div className="num pointer-events-none absolute right-full z-30 mr-1 -translate-y-1/2 rounded-sm border border-line bg-bg/95 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-fg" style={{ top: y(sample.at) }} data-testid="energy-hover">
          {hoverText(sample.at, sample, supposedAt(track, sample.at), cutoffAt(track.cutoffs, sample.at))}
        </div>
      )}
    </div>
  )
}

/**
 * D997 (r1): the caption „przyjęte” under the letters. Only the word takes the pointer (for its explanation) – the caption's full width
 * stays out of it, so the enlarged field of the legend under it keeps its touches (T4903).
 */
export function AssumedCaption() {
  return (
    <span className="pointer-events-none absolute top-3 right-0 left-0 text-center text-[9px] leading-[10px] text-muted" data-testid="energy-assumed">
      {/* The word only: a press on it is its own (no new block, no move of the block under it – `NO_GRID`, as the axis labels). */}
      <span className="pointer-events-auto" {...NO_GRID}>
        <Term id="assumed">{ASSUMED_CAPTION}</Term>
      </span>
    </span>
  )
}

/** The legend of the lanes (D500): the scale, the four letters with their pools, the reserve, the lighter bar below it. */
export function EnergyLegend({ reserve }: { reserve: number }) {
  const theme = useTheme()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted" data-testid="energy-legend">
      <span>{ENERGY_SCALE}</span>
      {/* D997 (r2): one explanation for the row of the four pools. The entries are inline (not flex) so the underline runs under the text
          and the gaps are the entries' own margins – a flex child would lose both. */}
      <Term id="pools">
        {POOLS.map((p) => (
          <span key={p} className="whitespace-nowrap [&:not(:last-child)]:mr-3">
            <span className="mr-1 inline-block h-2.5 w-2.5 rounded-[2px] align-middle" style={{ background: poolColor(p, theme), opacity: BAR_OPACITY }} />
            {POOL_LETTER[p]} {POOL_NAME[p]}
          </span>
        ))}
      </Term>
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-3 w-0 border-l border-dashed" style={{ borderColor: reserveColor(theme) }} />
        rezerwa {reserve}
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: poolColor('head', theme), opacity: BAR_BELOW_OPACITY }} />
        jaśniej – na rezerwie albo niżej
      </span>
      {/* D641: today's part counted from blocks of the plan not begun. */}
      <span className="inline-flex items-center gap-1" data-testid="energy-legend-supposed">
        <span className="inline-block h-3 w-0 border-l border-dashed" style={{ borderColor: poolColor('head', theme) }} />
        {SUPPOSED_LEGEND}
      </span>
      {/* D7: the unit and the range of the cost numbers on the tiles. */}
      <span data-testid="energy-legend-cost">liczby przy kafelku: {COST_SCALE_TEXT}</span>
    </div>
  )
}

/** D978: the legend of the phone's „Dziś” – a row under the budget's line while the letters over the lanes have it open (`useEnergyLegend`). */
export function EnergyLegendRow({ reserve }: { reserve: number }) {
  const open = useEnergyLegend((s) => s.open)
  return open ? <EnergyLegend reserve={reserve} /> : null
}

/**
 * The legend folded under „?” (D563 P10): the line over the axis stays short, the legend opens on a click (and closes the same way).
 * `open` – where it starts (the window does not keep it).
 */
export function EnergyLegendHelp({ reserve, open: start = false }: { reserve: number; open?: boolean }) {
  const [open, setOpen] = useState(start)
  return (
    <div className="flex flex-col items-end gap-1" data-testid="energy-legend-help">
      <button
        type="button"
        className="h-[20px] w-[20px] rounded-full border border-line-strong text-[11px] leading-none text-muted hover:bg-hover hover:text-fg"
        aria-expanded={open}
        aria-label="Co znaczą pasy energii i liczby kosztu"
        title="Co znaczą pasy energii i liczby kosztu"
        onClick={() => setOpen(!open)}
        data-testid="energy-legend-toggle"
      >
        ?
      </button>
      {open && <EnergyLegend reserve={reserve} />}
    </div>
  )
}
