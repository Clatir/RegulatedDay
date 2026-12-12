// @vitest-environment jsdom
/**
 * The look 6a of the month (D1030): the grid is one frame of 1 px lines (cells without radius), a day of the type „zwykły” on the panel and a day of another type
 * on a light tint of its colour in the mode (`dayTypeTone` – never the palette's raw colour); today – its number in an accent pill; a bar of a block is a dot of
 * the category's strong colour with the name (no fill, no stripe); a selected day – a ring inside the cell; outside the month – the muted number.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { MonthBlock, MonthDay } from '@shared/engine/calendarViews'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { DAY_TYPE_COLORS, dayTypeTone } from '@renderer/features/calendar/dayTypes'
import { MonthGrid } from '@renderer/features/calendar/MonthGrid'
import { emptyMonthDay, monthCellView } from '@renderer/features/calendar/monthCellView'
import { blockFill, categoryStrong, hexToRgb } from '@shared/theme'

const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
const block = (id: string, startMin: number): MonthBlock => ({ id, named, categoryId: 'inne', startMin, endMin: startMin + 60, fixed: false, session: false, state: 'planned', background: false, outsidePlan: false, movable: false })
const month = (date: string, o: Partial<MonthDay>): MonthDay => ({ ...emptyMonthDay(date), read: 'full', dayType: 'zwykly', ...o })
const rgb = (hex: string) => {
  const { r, g, b } = hexToRgb(hex)
  return `rgb(${r}, ${g}, ${b})`
}

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})
const D = '2026-11-18'
async function mount(selected: string[] = []): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  const days: Record<string, MonthDay> = { [D]: month(D, { blocks: [block('a', 540)] }) }
  await act(async () =>
    root!.render(
      createElement(MonthGrid, {
        month: '2026-11',
        today: D,
        selected: new Set(selected),
        onSelect: () => undefined,
        cell: (d: string) => ({ tone: null, marks: null, detail: monthCellView(days[d] ?? emptyMonthDay(d), [], names, 'light') })
      })
    )
  )
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)!

describe('kolor typu dnia w trybie (D1030)', () => {
  it('zwykły dzień bez tła; inne typy – jasne tło koloru typu w trybie, nie surowy kolor palety', () => {
    for (const theme of ['light', 'dark'] as const) {
      expect(dayTypeTone('zwykly', theme)).toBeNull()
      for (const type of ['weekend', 'zjazd-stacjonarny', 'zjazd-zdalny', 'regeneracyjny', 'wolne'] as const) {
        expect(dayTypeTone(type, theme, 1)).toBe(blockFill(DAY_TYPE_COLORS[type], theme, 1))
        expect(dayTypeTone(type, theme, 1)).not.toBe(DAY_TYPE_COLORS[type])
      }
    }
    expect(dayTypeTone('wolne', 'light')).not.toBe(dayTypeTone('wolne', 'dark'))
  })
})

describe('siatka miesiąca – 6a', () => {
  it('komórki w jednej ramce linii 1 px, bez promienia i bez przerywanej krawędzi', async () => {
    await mount()
    for (const id of [`day-${D}`, 'day-2026-10-30']) {
      const c = q(id)
      expect(c.className).toContain('border-line')
      expect(c.className).not.toMatch(/(^|\s)rounded(\s|$)/)
      expect(c.className).not.toContain('border-dashed')
    }
  })

  it('dzisiejszy dzień: numer w pastylce akcentu; inny – zwykły numer', async () => {
    await mount()
    const pill = q(`day-${D}`).querySelector('[data-today-pill]')!
    expect(pill.className).toContain('bg-accent')
    expect(pill.className).toContain('text-on-accent')
    expect(pill.textContent).toBe('18')
    expect(q('day-2026-11-19').querySelector('[data-today-pill]')).toBeNull()
  })

  it('pasek bloku: kropka w mocnym kolorze kategorii i nazwa, bez wypełnienia i paska', async () => {
    await mount()
    const bar = q(`month-bar-${D}`)
    expect(bar.className).not.toContain('border-l-2')
    expect(bar.style.background).toBe('')
    const dot = bar.querySelector<HTMLElement>('[data-dot]')!
    expect(dot.style.background).toBe(rgb(categoryStrong('#F2B66D', 'light')))
    expect(bar.textContent).toBe('Inne obowiązki')
  })

  it('zaznaczony dzień – pierścień wewnątrz komórki; dzień spoza miesiąca – przygaszony numer', async () => {
    await mount(['2026-11-19'])
    expect(q('day-2026-11-19').className).toContain('ring-inset')
    expect(q('day-2026-11-19').className).toContain('ring-lamp')
    expect(q(`day-${D}`).className).not.toContain('ring-lamp')
    expect(q('day-2026-10-30').className).toContain('text-muted')
  })
})
