// @vitest-environment jsdom
/**
 * The look 6a of the columns of „Tydzień” (D1030): a tile of a block – the panel's ground, a 1 px line, the category's stripe 4 px on the left
 * (`categoryStrong` of the mode); the running block on the accent's soft ground with the accent's edge; a block taken off on the hover's ground with the dim
 * stripe; today's column on the accent's soft ground with the accent's edge, the other ones on the panel; the heading of today – the day in an accent pill.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import { blockEdgeDim, categoryStrong, hexToRgb } from '@shared/theme'
import { DayGrid } from '@renderer/features/week/DayGrid'
import { tileLook } from '@renderer/features/week/tileLook'
import { axisY, WEEK_PPM } from '@renderer/features/week/weekLayout'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { startLook, useMachine } from '@renderer/store/machine'
import { useUi } from '@renderer/store/ui'

const TODAY = '2026-11-18'
const DATES = ['2026-11-17', TODAY, '2026-11-19']
const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
const block = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, ...o })
const day = (date: string, blocks: HorizonBlock[]): HorizonDay => ({
  date,
  when: date < TODAY ? 'past' : date === TODAY ? 'today' : 'future',
  read: 'full',
  dayType: null,
  templateId: null,
  frozen: false,
  blocks,
  wakeMin: null,
  bedtimeMin: null,
  boundary: null,
  extensionMin: 0,
  regen: null,
  studyMin: 0,
  sessions: { clean: 0, extended: 0, outsidePlan: 0 },
  energy: null,
  budget: null
})
const days = (): HorizonDay[] => [
  day(DATES[0]!, [block('p', 540, 600)]),
  day(TODAY, [block('r', 600, 660, { state: 'running' }), block('x', 700, 760, { state: 'missed' }), block('n', 800, 860)]),
  day(DATES[2]!, [block('f', 840, 900, { fixed: true })])
]

let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  removeEscape = installEscape()
})
afterAll(() => removeEscape?.())
let root: Root | null = null
let host: HTMLElement | null = null
beforeEach(() => {
  useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
  useUi.setState({ page: 'week', day: null, toasts: [] })
  Element.prototype.scrollIntoView = () => undefined
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  vi.restoreAllMocks()
  useData.setState({ view: null })
  useMachine.setState({ prefs: DEFAULT_MACHINE_PREFS })
  startLook()
})
async function mount(theme: 'light' | 'dark', list: HorizonDay[] = days(), from = 360, to = 1320): Promise<void> {
  useMachine.setState({ prefs: { ...DEFAULT_MACHINE_PREFS, theme } })
  startLook()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(DayGrid, { days: list, from, to, ppm: WEEK_PPM, mode: 'week', openCard: null, onCardOpened: () => undefined })))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
const rgb = (hex: string) => {
  const { r, g, b } = hexToRgb(hex)
  return `rgb(${r}, ${g}, ${b})`
}
/** The colour of the category „inne” as the tile draws it (the palette's, `blockColor`): taken from the stripe of the code's own function. */
const INNE = '#F2B66D'

describe('kafel bloku w kolumnach – 6a (D1030)', () => {
  it('czysta reguła: panel + linia + pasek kategorii; bieżący w akcencie miękkim z obwódką akcentu; zdjęty na tle wskazanego z przygaszonym paskiem', () => {
    for (const theme of ['light', 'dark'] as const) {
      expect(tileLook(INNE, theme, { dim: false, running: false })).toEqual({ background: 'var(--color-panel)', border: 'var(--color-line)', stripe: categoryStrong(INNE, theme) })
      expect(tileLook(INNE, theme, { dim: false, running: true })).toEqual({ background: 'var(--color-accent-soft)', border: 'var(--color-accent)', stripe: categoryStrong(INNE, theme) })
      expect(tileLook(INNE, theme, { dim: true, running: false })).toEqual({ background: 'var(--color-hover)', border: 'var(--color-line)', stripe: blockEdgeDim(INNE, theme) })
    }
  })

  it.each(['light', 'dark'] as const)('kafel w kolumnie (%s): tło panelu, pasek 4 px w kolorze kategorii trybu, linia 1 px', async (theme) => {
    await mount(theme)
    const tile = q(`week-block-${TODAY}-n`)
    expect(tile.className).toContain('border-l-4')
    expect(tile.className).not.toContain('border-l-[3px]')
    expect(tile.style.background).toBe('var(--color-panel)')
    expect(tile.style.borderLeftColor).toBe(rgb(categoryStrong(INNE, theme)))
    for (const side of ['top', 'right', 'bottom']) expect(tile.getAttribute('style')).toMatch(new RegExp(`border-${side}(-color)?: (1px solid )?var\\(--color-line\\)`))
  })

  it('bieżący blok: akcent miękki i obwódka akcentu (bez pierścienia); niezaczęty minionego dnia / zdjęty – wskazany z przygaszonym paskiem', async () => {
    await mount('light')
    const running = q(`week-block-${TODAY}-r`)
    expect(running.style.background).toBe('var(--color-accent-soft)')
    expect(running.getAttribute('style')).toMatch(/border-top(-color)?: (1px solid )?var\(--color-accent\)/)
    expect(running.className).not.toContain('ring-lamp')
    const missed = q(`week-block-${TODAY}-x`)
    expect(missed.style.background).toBe('var(--color-hover)')
    expect(missed.style.borderLeftColor).toBe(rgb(blockEdgeDim(INNE, 'light')))
  })

  it('kolumna dzisiejsza: akcent miękki z obwódką akcentu; inne – panel z linią; układ kolumny bez zmian (obwódka jest nakładką)', async () => {
    await mount('light')
    const today = q(`week-col-${TODAY}`)
    const other = q(`week-col-${DATES[2]}`)
    expect(today.className).toContain('bg-accent-soft')
    expect(other.className).toContain('bg-panel')
    expect(today.querySelector('[data-column-edge]')!.className).toContain('border-accent')
    expect(other.querySelector('[data-column-edge]')!.className).toContain('border-line')
    // No border of its own on top or bottom: the tiles keep the places the grid computes for them.
    expect(today.className).not.toMatch(/(^|\s)border(\s|$)/)
  })

  it('nagłówek dzisiejszego dnia: dzień w pastylce akcentu; inny dzień – zwykły tekst', async () => {
    await mount('light')
    const pill = q(`week-day-${TODAY}`).querySelector('[data-today-pill]')!
    expect(pill.className).toContain('bg-accent')
    expect(pill.className).toContain('text-on-accent')
    expect(q(`week-day-${DATES[2]}`).querySelector('[data-today-pill]')).toBeNull()
  })
})

describe('linia „teraz” w dzisiejszej kolumnie (T5778)', () => {
  const at = (iso: string) => vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) })
  afterEach(() => vi.useRealTimers())

  it('dziś w widoku: linia w akcencie na minucie „teraz” (11:00 czasu polskiego), bez kliknięć i bez przesuwania kafli', async () => {
    at('2026-11-18T10:00:00Z')
    await mount('light')
    const line = q(`week-now-${TODAY}`)
    expect(line).not.toBeNull()
    expect(line.style.top).toBe(`${axisY(660, 360, WEEK_PPM)}px`)
    expect(line.className).toContain('pointer-events-none')
    expect(line.querySelector('.border-accent')).not.toBeNull()
    // The tile keeps its place: the line is a layer, not a row.
    expect(q(`week-block-${TODAY}-r`).style.top).toBe(`${axisY(600, 360, WEEK_PPM)}px`)
    // Only today's column has it.
    expect(host!.querySelectorAll('[data-testid^="week-now-"]')).toHaveLength(1)
  })

  it('„teraz” poza zakresem osi albo inny tydzień (bez dnia dzisiejszego) – bez linii', async () => {
    at('2026-11-18T03:00:00Z')
    await mount('light')
    expect(host!.querySelector('[data-testid^="week-now-"]')).toBeNull()
    act(() => root?.unmount())
    host?.remove()
    vi.useRealTimers()
    at('2026-11-18T10:00:00Z')
    await mount('light', days().filter((d) => d.when !== 'today'))
    expect(host!.querySelector('[data-testid^="week-now-"]')).toBeNull()
  })
})
