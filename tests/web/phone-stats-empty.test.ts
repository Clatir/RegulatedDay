// @vitest-environment jsdom
/**
 * Puste „Statystyki” na telefonie (D1001, odbiór maszynowy TEL-19.1): ekran mówi słowami interfejsu – nad prostym tekstem pustego stanu
 * nie stoi notka komputera „dni zamrożone: 0 … zamraża dzień po oknie korekty”. Komputer i telefon z dniami nieczytelnymi – bez zmian.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { StatsResult } from '@shared/engine/stats'
import { CompactContext } from '@renderer/components/compact'
import { StatsPage } from '@renderer/features/stats/StatsPage'
import { PLAIN_NO_DAYS_TEXT } from '@renderer/features/stats/statsView'

const empty = (over: Partial<StatsResult> = {}): StatsResult => ({
  period: '4w',
  days: 0,
  first: null,
  last: null,
  unreadable: 0,
  enough: false,
  energy: { checkins: 0, byHour: [], byWeekday: [], felt: [], missing: 0 },
  accuracy: { blocks: 0, accurate: 0, rows: [], tolerancePct: null },
  requests: { count: 0, minutes: 0, people: [], missing: 0 },
  boundaries: { weeks: [], totals: { kept: 0, broken: 0, noData: 0, free: 0 } },
  ...over
})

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
  delete (window as unknown as { rd?: unknown }).rd
})
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const mount = async (result: StatsResult, compact: boolean) => {
  ;(window as unknown as { rd: unknown }).rd = { stats: vi.fn(async () => result) }
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(StatsPage))))
  await act(async () => undefined)
}

describe('puste „Statystyki” na telefonie (D1001, TEL-19.1)', () => {
  it('telefon: sam prosty pusty stan, bez notki o dniach zamrożonych i oknie korekty', async () => {
    await mount(empty(), true)
    expect(q('stats-too-little')?.textContent).toContain(PLAIN_NO_DAYS_TEXT)
    expect(q('stats-days')).toBeNull()
    expect(q('stats')!.textContent).not.toMatch(/zamrożon|korekty/)
  })

  it('telefon, kilka dni liczonych: też bez notki silnika', async () => {
    await mount(empty({ days: 2, first: '2026-11-01', last: '2026-11-02' }), true)
    expect(q('stats-too-little')?.textContent).toContain('dni liczone')
    expect(q('stats-days')).toBeNull()
    expect(q('stats')!.textContent).not.toMatch(/zamrożon|korekty/)
  })

  it('komputer: notka zostaje', async () => {
    await mount(empty(), false)
    expect(q('stats-days')?.textContent).toContain('dni zamrożone: 0')
  })

  it('telefon z dniami nieczytelnymi: słowa komputera i notka zostają', async () => {
    await mount(empty({ unreadable: 2 }), true)
    expect(q('stats-days')?.textContent).toContain('nieczytelne: 2')
  })
})
