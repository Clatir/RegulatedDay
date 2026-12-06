/**
 * D1009 (UX-PC-7): the hours row of a tile of „Tydzień” – „08:00–09:30 · Nauka”. The hours are shown whole or not at all: in a column too narrow for them (and
 * for the room the cost keeps in the corner, `padRight`) they give way to the rest of the row (the kind, the attachments) and stay in the tile's hint
 * (`title`), never cut as „08:0…”. The hours stay in the page, out of the way (`invisible absolute`), so their width is measured again when the column changes.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cx } from '../../components/ui'

export function TileHours({ clock, kind, attach, padRight, testId }: { clock: string; kind?: string | null; attach?: ReactNode; padRight?: number; testId: string }) {
  const box = useRef<HTMLSpanElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const [fits, setFits] = useState(true)
  const measure = () => {
    const b = box.current
    const t = time.current
    if (!b || !t) return
    setFits(t.getBoundingClientRect().width <= b.getBoundingClientRect().width - (padRight ?? 0) + 0.5)
  }
  // After every render (the hours or the room changed), and whenever the column or the hours change their width without one (the window, the lanes, the font).
  useLayoutEffect(measure)
  // The observer is made once; it calls the measure of the latest render (the room of the cost – `padRight` – may have changed since).
  const latest = useRef(measure)
  latest.current = measure
  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined' || !box.current || !time.current) return
    const watch = new ResizeObserver(() => latest.current())
    watch.observe(box.current)
    watch.observe(time.current)
    return () => watch.disconnect()
  }, [])
  const style: CSSProperties | undefined = padRight ? { paddingRight: padRight } : undefined
  return (
    <span ref={box} className="num relative flex min-w-0 items-baseline overflow-hidden whitespace-nowrap text-muted" style={style} data-testid={testId}>
      <span ref={time} className={cx('shrink-0', !fits && 'pointer-events-none invisible absolute')} data-tile-time="" data-hidden={fits ? undefined : 'true'}>
        {clock}
      </span>
      {kind && (
        // The space is the one of the text („09:00–09:45 · Analiza”); at the start of a flex item it takes no room – `ml-1` does.
        <span className={cx('min-w-0 truncate', fits && 'ml-1')}>{fits ? ` · ${kind}` : kind}</span>
      )}
      {attach}
    </span>
  )
}
