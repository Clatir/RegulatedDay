/**
 * The charts of „Statystyki” in 6a (D1030): the bars in the accent (or the colour given – the pools'), the boundaries by the meaning of the colour – kept in the accent, broken in the
 * danger, no data and free in the lines' greys; the axes and the grid in the line's colour, numbers tabular, no gradient, no shadow, no hardcoded colour.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BarChart, BoundaryChart } from '@renderer/features/stats/Charts'
import { ENERGY_AXIS, meanBars, hourLabel } from '@renderer/features/stats/statsView'

const bars = meanBars([{ key: 2, checkins: 2, mean: 70 }], hourLabel)
const bar = (props: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(BarChart, { bars, axis: ENERGY_AXIS, format: String, label: 'Energia', testId: 'c', ...props }))
const boundary = () => renderToStaticMarkup(createElement(BoundaryChart, { weeks: [{ week: '2026-10-26', kept: 3, broken: 1, noData: 1, free: 2 }], testId: 'b' }))

describe('wykresy – 6a', () => {
  it('słupek w akcencie; kolor z zewnątrz (pula) zastępuje akcent', () => {
    expect(bar()).toMatch(/<rect[^>]*fill="var\(--color-accent\)"[^>]*data-testid="c-bar"/)
    expect(bar({ color: '#4d6a8a' })).toMatch(/<rect[^>]*fill="#4d6a8a"[^>]*data-testid="c-bar"/)
  })

  it('granice: dotrzymane – akcent, niedotrzymane – niebezpieczeństwo, bez danych i wolne – szarości linii (legenda tymi samymi kolorami)', () => {
    const html = boundary()
    const fills = [...html.matchAll(/fill="(var\(--color-[a-z-]+\))"/g)].map((m) => m[1]!)
    for (const f of ['var(--color-accent)', 'var(--color-danger)', 'var(--color-line-strong)', 'var(--color-line)']) expect(fills.filter((x) => x === f).length).toBeGreaterThanOrEqual(2)
    expect(html).not.toContain('--color-sea-fill')
  })

  it('liczby osi i słupków w cyfrach tabelarycznych; bez gradientu i cienia', () => {
    const html = bar()
    expect(html.match(/<text[^>]*class="[^"]*\bnum\b/g)!.length).toBeGreaterThanOrEqual(7)
    expect(html).not.toMatch(/gradient|shadow|filter/i)
  })
})
