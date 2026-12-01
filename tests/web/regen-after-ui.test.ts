// @vitest-environment jsdom
/**
 * D711, D712: the switch „Regeneracja po bloku: auto / zawsze / nigdy” in the panel of a block (its subcategory's default shown when it has none
 * of its own), the four thresholds G · E · B · C in „Plan dnia”, the line „Regeneracja po „X” (N min) · Wstaw”. D710: „Odcinam się” over the lanes
 * of G · E · B · C (grey, hatched; the hover „odcięcie – koszty stoją”).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EnergyTrack } from '@shared/engine/energyTrack'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS, type RulesSettings } from '@shared/model/settings'
import { BlockEditor } from '@renderer/features/plan/BlockEditor'
import { EnergyLanes } from '@renderer/features/plan/EnergyLanes'
import { CUTOFF_HOVER, cutoffAt, cutoffText, hoverText } from '@renderer/features/plan/energyDraw'
import { FieldsSection } from '@renderer/features/settings/SharedSettings'
import { installEscape } from '@renderer/lib/escape'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollIntoView ??= () => undefined
})
let root: Root | null = null
let host: HTMLElement | null = null
let offEscape: (() => void) | null = null
beforeEach(() => {
  localStorage.clear()
  offEscape = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  offEscape?.()
})
const mount = async (node: ReturnType<typeof createElement>) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const q = (id: string, from: ParentNode = document) => from.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })))
const radio = (group: HTMLElement, label: string) => [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent === label)!

const namesWith = (settings: RulesSettings) => ({ rd: rdFrom({}), settings, routines: [], requests: [] })
const work = (o: Partial<PlanBlock> = {}) => planBlock({ id: 'b1', categoryId: 'analiza', startMin: 9 * 60, durationMin: 60, origin: 'user', ...o })
const editor = (block: PlanBlock, onChange: (p: Partial<PlanBlock>) => void, settings = DEFAULT_SETTINGS) =>
  createElement(BlockEditor, { block, plan: [], names: namesWith(settings), computers: [], onChange, onClose: () => undefined })

describe('D711: „Regeneracja po bloku” w panelu bloku', () => {
  it('auto domyślnie; „zawsze” – zapis pola bloku', async () => {
    const onChange = vi.fn()
    await mount(editor(work(), onChange))
    const sw = q('block-regen-after')!
    expect(sw.getAttribute('aria-label')).toBe('Regeneracja po bloku')
    expect([...sw.querySelectorAll('[role="radio"]')].map((b) => b.textContent)).toEqual(['auto', 'zawsze', 'nigdy'])
    expect(radio(sw, 'auto').getAttribute('aria-checked')).toBe('true')
    await click(radio(sw, 'zawsze'))
    expect(onChange).toHaveBeenCalledWith({ regenAfter: 'always' })
  })

  it('bez własnej – pozycja podkategorii z podpowiedzią „Jak podkategoria.”; własna – bez podpowiedzi', async () => {
    const settings = { ...DEFAULT_SETTINGS, categories: { ...DEFAULT_SETTINGS.categories, analiza: { ...DEFAULT_SETTINGS.categories.analiza!, regenAfter: 'never' as const } } }
    await mount(editor(work(), vi.fn(), settings))
    expect(radio(q('block-regen-after')!, 'nigdy').getAttribute('aria-checked')).toBe('true')
    expect(document.body.textContent).toContain('Jak podkategoria.')
    await act(async () => root!.render(editor(work({ regenAfter: 'auto' }), vi.fn(), settings)))
    expect(radio(q('block-regen-after')!, 'auto').getAttribute('aria-checked')).toBe('true')
    expect(document.body.textContent).not.toContain('Jak podkategoria.')
  })

  it('blok regeneracji – bez przełącznika', async () => {
    await mount(editor(work({ categoryId: 'regeneracja' }), vi.fn()))
    expect(q('block-regen-after')).toBeNull()
  })
})

describe('D711: progi w „Plan dnia”', () => {
  it('cztery pola – G, E, B, C – zamiast jednego progu', async () => {
    await mount(createElement(FieldsSection, { group: 'plan' }))
    expect(q('field-decompress.minCost')).toBeNull()
    expect(['head', 'emotions', 'senses', 'body'].map((p) => q(`field-decompress.minCosts.${p}`)?.textContent ?? '')).toEqual([
      expect.stringContaining('Proponuj regenerację po bloku, gdy koszt G ≥'),
      expect.stringContaining('Proponuj regenerację po bloku, gdy koszt E ≥'),
      expect.stringContaining('Proponuj regenerację po bloku, gdy koszt B ≥'),
      expect.stringContaining('Proponuj regenerację po bloku, gdy koszt C ≥')
    ])
    expect(q('field-decompress.on')?.textContent ?? q('setting-decompress.on')?.closest('[data-testid]')?.textContent).toContain('Proponuj regenerację po bloku')
  })
})

describe('D710: „Odcinam się” na pasach G · E · B · C', () => {
  const s = (at: number) => ({ at, head: 80, emotions: 70, senses: 60, body: 50 })
  const track: EnergyTrack = { samples: [s(360), s(390), s(420)], reserve: 15, cutoffs: [{ from: 380, to: 400 }] }

  it('szary, kreskowany pas przez cztery pasy w czasie odcięcia; podpis „Odcięcie HH:MM–HH:MM”', async () => {
    await mount(createElement(EnergyLanes, { track, lo: 360, ppm: 1, height: 60, nowAt: null, nowColor: '#EEE3D6' }))
    const band = q('energy-cutoff')!
    expect(band.getAttribute('y')).toBe('20')
    expect(band.getAttribute('height')).toBe('20')
    expect(band.getAttribute('width')).toBe('63')
    expect(band.getAttribute('fill')).toMatch(/^url\(#.*-cutoff\)$/)
    expect(band.textContent).toBe('Odcięcie 06:20–06:40')
    expect(cutoffText({ from: 600, to: 645 })).toBe('Odcięcie 10:00–10:45')
  })

  it('dymek w czasie odcięcia dopisuje „odcięcie – koszty stoją”; poza nim – nie', () => {
    expect(cutoffAt(track.cutoffs, 380)).toBe(true)
    expect(cutoffAt(track.cutoffs, 400)).toBe(false)
    expect(cutoffAt(track.cutoffs, 379)).toBe(false)
    expect(hoverText(390, s(390), false, true)).toBe(`06:30 · głowa 80 · emocje 70 · bodźce 60 · ciało 50 · ${CUTOFF_HOVER}`)
    expect(CUTOFF_HOVER).toBe('odcięcie – koszty stoją')
  })
})
