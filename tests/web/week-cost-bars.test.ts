// @vitest-environment jsdom
/**
 * D996 (the phone's „Tydzień · 3 dni”): a tile of the columns whose four cost numbers do not fit its width says the cost as four bars of the pools (`TileCostBars`,
 * as „Dziś”, D973), the numbers stay for a tile they fit; a computer always has the numbers. jsdom has no layout: the widths are laid on the elements.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HorizonBlock } from '@shared/engine/week'
import type { TileCost } from '@shared/model/blockCosts'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { CompactContext } from '@renderer/components/compact'
import { barsRoom, BARS_ROOM_PX } from '@renderer/features/plan/TileCostBars'
import { ROOM_MARK_PX, ROOM_NO_ENERGY_PX } from '@renderer/features/plan/TileCost'
import { BlockBox } from '@renderer/features/week/DayGrid'

const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
const cost = (costs: TileCost['costs']): TileCost => ({ costs, edit: false, own: false }) as unknown as TileCost
const tile = (id: string, minutes: number, c: TileCost): HorizonBlock => ({ id, named: { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user', sourceId: null }, categoryId: 'inne', startMin: 9 * 60, endMin: 9 * 60 + minutes, state: 'planned', outsidePlan: false, background: false, cost: c })
const ID = 'week-block-2026-11-18-a-cost'

let root: Root | null = null
let host: HTMLElement | null = null
let width = 100
/** The widths the layout would give: the tile's inside and the numbers' label (its text is all it has – `scrollWidth`). */
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.getAttribute('data-testid')?.startsWith('week-block-') && !this.hasAttribute('data-cost-of') ? width : 0
  })
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    // „9 · 3 · 3 · 3” is the wide one (70 px), „1 · 1 · 1 · 1” and the tight „9·3·3·3” (without spaces) the narrow (40 px).
    const t = this.textContent ?? ''
    return this.hasAttribute('data-cost-of') ? (t.includes('9') && t.includes(' ') ? 70 : 40) : 0
  })
})
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  vi.restoreAllMocks()
})

async function render(b: HorizonBlock, compact: boolean, changed?: string, tight = false): Promise<void> {
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(BlockBox, { block: b, lo: 8 * 60, lane: 0, lanes: 1, names, brightness: 1, date: '2026-11-18', attach: 0, changed, tight }))))
}
async function mount(b: HorizonBlock, compact: boolean, changed?: string): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await render(b, compact, changed)
}
const hoursPad = () => host!.querySelector<HTMLElement>('[data-testid="week-hours-2026-11-18-a"]')!.style.paddingRight
const label = () => host!.querySelector<HTMLElement>(`[data-testid="${ID}"]`)

describe('koszt na kafelku „3 dni” – słupki, gdy liczby się nie mieszczą (D996)', () => {
  it('liczby się nie mieszczą (70 px na kafelku 60 px): cztery słupki pul zamiast liczb', async () => {
    width = 60
    await mount(tile('a', 90, cost({ head: 9, emotions: 3, senses: 3, body: 3 })), true)
    const bars = label()!
    expect(bars.getAttribute('data-place')).toBe('bars')
    expect(bars.querySelectorAll('[data-pool]')).toHaveLength(4)
    expect(bars.textContent).toBe('')
    expect(bars.getAttribute('aria-label')).toContain('9')
    expect(host!.querySelector('[data-cost-of]')).toBeNull()
  })
  it('liczby się mieszczą (kafelek 100 px): liczby jak dotąd', async () => {
    width = 100
    await mount(tile('a', 90, cost({ head: 9, emotions: 3, senses: 3, body: 3 })), true)
    expect(label()!.getAttribute('data-place')).toBe('corner')
    expect(label()!.textContent).toContain('9')
    expect(host!.querySelector('[data-place="bars"]')).toBeNull()
  })
  it('kafelek za wąski nawet na słupki (21 px obok paska grupy, 130 %) – bez kosztu, godziny bez miejsca na niego (T5649)', async () => {
    width = 18
    await mount(tile('a', 90, cost({ head: 9, emotions: 3, senses: 3, body: 3 })), true)
    expect(label()).toBeNull()
    expect(host!.querySelector('[data-place="bars"]')).toBeNull()
    expect(hoursPad()).toBe('')
  })
  it('kafelek, który urósł (obrót, mniejszy tekst) – wraca słupki (T5649)', async () => {
    width = 18
    await mount(tile('a', 90, cost({ head: 9, emotions: 3, senses: 3, body: 3 })), true)
    expect(label()).toBeNull()
    width = 60
    await act(async () => void window.dispatchEvent(new Event('resize')))
    await render(tile('a', 90, cost({ head: 9, emotions: 3, senses: 3, body: 3 })), true, undefined, true)
    expect(label()).not.toBeNull()
  })
  it('komputer: zawsze liczby, choćby się nie mieściły', async () => {
    width = 60
    await mount(tile('a', 90, cost({ head: 9, emotions: 3, senses: 3, body: 3 })), false)
    expect(label()!.getAttribute('data-place')).toBe('corner')
    expect(host!.querySelector('[data-place="bars"]')).toBeNull()
  })
  it('niski kafelek (< 30 px) – nadal bez kosztu (D957)', async () => {
    width = 60
    await mount(tile('a', 30, cost({ head: 9, emotions: 3, senses: 3, body: 3 })), true)
    expect(label()).toBeNull()
  })
  it('kafelek ze słupkami wraca do liczb, gdy koszt zmieni się na taki, który się mieści (przegląd r1)', async () => {
    width = 60
    await mount(tile('a', 90, cost({ head: 9, emotions: 3, senses: 3, body: 3 })), true)
    expect(label()!.getAttribute('data-place')).toBe('bars')
    await render(tile('a', 90, cost({ head: 1, emotions: 1, senses: 1, body: 1 })), true)
    expect(label()!.getAttribute('data-place')).toBe('corner')
    expect(label()!.textContent).toContain('1')
    await render(tile('a', 90, cost({ head: 9, emotions: 3, senses: 3, body: 3 })), true)
    expect(label()!.getAttribute('data-place')).toBe('bars')
  })
  it('zmiana `tight` przy słupkach: liczby mierzone od nowa – krótki zapis bez spacji się mieści, więc wracają (przegląd r2)', async () => {
    width = 60
    const wide = cost({ head: 9, emotions: 3, senses: 3, body: 3 })
    await mount(tile('a', 90, wide), true)
    expect(label()!.getAttribute('data-place')).toBe('bars')
    await render(tile('a', 90, wide), true, undefined, true)
    expect(label()!.getAttribute('data-place')).toBe('corner')
    expect(label()!.textContent).toBe('9·3·3·3')
    await render(tile('a', 90, wide), true, undefined, false)
    expect(label()!.getAttribute('data-place')).toBe('bars')
  })
  it('słupki: linia godzin ma miejsce także na znak „zmieniony” i ikonkę „nie liczy się” (przegląd r1)', async () => {
    width = 60
    const wide = { head: 9, emotions: 3, senses: 3, body: 3 }
    await mount(tile('a', 90, cost(wide)), true)
    expect(hoursPad()).toBe(`${BARS_ROOM_PX}px`)
    await render(tile('a', 90, cost(wide)), true, 'zmieniony')
    expect(hoursPad()).toBe(`${BARS_ROOM_PX + ROOM_MARK_PX}px`)
    await render(tile('a', 90, { ...cost(wide), noEnergy: true } as TileCost), true, 'zmieniony')
    expect(hoursPad()).toBe(`${BARS_ROOM_PX + ROOM_MARK_PX + ROOM_NO_ENERGY_PX}px`)
    expect(barsRoom(false, true)).toBe(BARS_ROOM_PX + ROOM_NO_ENERGY_PX)
  })
})
