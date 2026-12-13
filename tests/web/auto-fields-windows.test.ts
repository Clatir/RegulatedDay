// @vitest-environment jsdom
/**
 * D1041–D1043, D1042 (stream S2u): „Zaczyna się sam” / „Kończy się sam” in the other places a block or a subcategory is made or edited – the window of a
 * new block of „Tydzień” (`NewBlockPopover`), the windows „+ Nowa podkategoria” and ✎ „Podkategoria <nazwa>” of a block's panel (`CategoryFields`; the same
 * `CategoryAutoFields` as the row of „Kategorie”), and what the ✎ window saves (`categoryChange`: `null` – „domyślnie”).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS, type RulesSettings } from '@shared/model/settings'
import { BlockEditor } from '@renderer/features/plan/BlockEditor'
import { categoryChange } from '@renderer/features/plan/editChanges'
import type { CategoryForm } from '@renderer/features/plan/thingForms'
import { NewBlockPopover } from '@renderer/features/week/NewBlockPopover'
import { saveSettingsFrom, useSettingsFrom } from '@renderer/features/settings/settingsStore'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import { closeToast, useUi } from '@renderer/store/ui'

vi.mock('@renderer/store/data', async (orig) => ({
  ...(await orig<typeof import('@renderer/store/data')>()),
  saveRecord: vi.fn(async () => [{ status: 'applied' }]),
  saveRd: vi.fn(async () => [{ status: 'applied' }]),
  updateRecord: vi.fn(async () => [{ status: 'applied' }]),
  tryUpdateRecord: vi.fn(async () => [{ status: 'applied' }])
}))
vi.mock('@renderer/features/settings/settingsStore', async (orig) => {
  const saveSettingsFrom = vi.fn(async (..._a: unknown[]) => true)
  const saveSettingsFromOutcome = vi.fn(async (...a: unknown[]) => {
    const ok = await saveSettingsFrom(...a)
    return { saved: ok, snapshot: ok }
  })
  return { ...(await orig<typeof import('@renderer/features/settings/settingsStore')>()), saveSettingsFrom, saveSettingsFromOutcome }
})
vi.mock('@renderer/features/week/weekActions', async (orig) => ({ ...(await orig<typeof import('@renderer/features/week/weekActions')>()), addWeekBlocks: vi.fn(async () => ({ saved: [], failed: [], pending: [], unknown: false, push: null })) }))

const TODAY = '2026-11-18'
const rd = rdFrom({})
const withRules = (id: string, extra: Record<string, unknown>): RulesSettings => ({ ...DEFAULT_SETTINGS, categories: { ...DEFAULT_SETTINGS.categories, [id]: { ...DEFAULT_SETTINGS.categories[id]!, ...extra } } })
const namesOf = (settings: RulesSettings) => ({ rd, settings, routines: [], requests: [] })

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
  Element.prototype.scrollIntoView ??= () => undefined
})
beforeEach(() => {
  ;(window as unknown as { rd: unknown }).rd = {
    pathForFile: (f: File) => `C:/${f.name}`,
    dayFiles: vi.fn(async (dates: string[]) => Object.fromEntries(dates.map((d) => [d, null]))),
    dayData: vi.fn(async (date: string) => ({ date, dayFile: null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false })),
    logEvents: vi.fn(async () => undefined)
  }
  useData.setState({ view: { today: TODAY } as never, rd, routines: [], templates: [], seriesPlans: [] })
  useSettingsFrom.setState({ mode: 'tomorrow', date: null })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  for (const t of useUi.getState().toasts) closeToast(t.id)
  vi.mocked(saveSettingsFrom).mockClear()
})
const mount = async (node: ReturnType<typeof createElement>) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const radio = (id: string, label: string) => [...q(id)!.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent === label)!
const checked = (id: string) => [...q(id)!.querySelectorAll<HTMLButtonElement>('[role="radio"]')].filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.textContent)
const click = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })))
const clickId = (id: string) => act(async () => void q(id)!.click())

describe('okienko nowego bloku w „Tygodniu”', () => {
  const popover = (settings: RulesSettings, onMore: (b: PlanBlock) => void) =>
    createElement(NewBlockPopover, { dates: ['2026-11-18'], startMin: 9 * 60, durationMin: 60, today: TODAY, namesOf: () => namesOf(settings), place: { left: 0, top: 0 }, dragged: false, onClose: () => undefined, onDates: () => undefined, onMore })

  it('te same dwa pola co panel bloku; bez wyboru – „jak podkategoria” z wartością podkategorii, blok nic nie zapisuje', async () => {
    const onMore = vi.fn()
    await mount(popover(DEFAULT_SETTINGS, onMore))
    expect(checked('block-auto-start')).toEqual(['jak podkategoria'])
    expect(checked('block-auto-end')).toEqual(['jak podkategoria'])
    expect(q('block-auto-start-field')!.textContent).toContain('Jak podkategoria: nie.')
    await clickId('week-new-more')
    const block = onMore.mock.calls[0]![0] as PlanBlock
    expect('autoStart' in block).toBe(false)
    expect('autoEnd' in block).toBe(false)
  })

  it('„tak” w starcie: blok ma własny start, koniec zablokowany na „tak”; „jak podkategoria” zdejmuje własną wartość', async () => {
    const onMore = vi.fn()
    await mount(popover(DEFAULT_SETTINGS, onMore))
    await click(radio('block-auto-start', 'tak'))
    expect(checked('block-auto-end')).toEqual(['tak'])
    expect(radio('block-auto-end', 'nie').disabled).toBe(true)
    await clickId('week-new-more')
    expect(onMore.mock.calls[0]![0]).toMatchObject({ autoStart: true })
    await click(radio('block-auto-start', 'jak podkategoria'))
    await click(radio('block-auto-end', 'tak'))
    await clickId('week-new-more')
    const block = onMore.mock.calls[1]![0] as PlanBlock
    expect('autoStart' in block).toBe(false)
    expect(block).toMatchObject({ autoEnd: true })
  })

  it('podkategoria z ustawionym końcem – podpowiedź ją pokazuje', async () => {
    // The subcategory the window starts with is not named here: every one of them has the end set.
    const all: RulesSettings = { ...DEFAULT_SETTINGS, categories: Object.fromEntries(Object.entries(DEFAULT_SETTINGS.categories).map(([id, c]) => [id, { ...c!, autoEnd: true }])) }
    await mount(popover(all, vi.fn()))
    expect(q('block-auto-end-field')!.textContent).toContain('Jak podkategoria: tak.')
  })
})

describe('okna podkategorii panelu bloku', () => {
  const block = planBlock({ id: 'b1', categoryId: 'analiza', startMin: 9 * 60, durationMin: 60, origin: 'user' })
  const panel = (settings: RulesSettings) => createElement(BlockEditor, { block, plan: [], names: namesOf(settings), computers: [], onChange: () => undefined, onClose: () => undefined })

  it('„+ Nowa podkategoria”: te same przełączniki co wiersz „Kategorii”, wybór trafia do reguł nowej podkategorii (od dziś)', async () => {
    await mount(panel(DEFAULT_SETTINGS))
    await act(async () => {
      const el = q('block-category') as HTMLSelectElement
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(el, '__new__')
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(checked('category-auto-start')).toEqual(['domyślnie'])
    expect(q('field-auto-run')!.getAttribute('data-hint')).toContain('blok stały zaczyna się i kończy sam')
    await act(async () => {
      const el = q('new-category-name') as HTMLInputElement
      el.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, 'Ogród')
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.blur()
    })
    await click(radio('category-auto-start', 'tak'))
    expect(checked('category-auto-end')).toEqual(['tak'])
    expect(radio('category-auto-end', 'nie').disabled).toBe(true)
    await clickId('new-thing-save')
    const [patch] = vi.mocked(saveSettingsFrom).mock.calls[0]!
    const rules = Object.values((patch as { categories: Record<string, Record<string, unknown>> }).categories)[0]!
    expect(rules).toMatchObject({ kind: 'other', autoStart: true })
    expect('autoEnd' in rules).toBe(false)
  })

  it('„+ Nowa podkategoria” bez wyboru – reguły bez pól (jak przed 1.64)', async () => {
    await mount(panel(DEFAULT_SETTINGS))
    await act(async () => {
      const el = q('block-category') as HTMLSelectElement
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(el, '__new__')
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await act(async () => {
      const el = q('new-category-name') as HTMLInputElement
      el.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, 'Ogród')
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.blur()
    })
    await clickId('new-thing-save')
    const [patch] = vi.mocked(saveSettingsFrom).mock.calls[0]!
    const rules = Object.values((patch as { categories: Record<string, Record<string, unknown>> }).categories)[0]!
    expect('autoStart' in rules || 'autoEnd' in rules).toBe(false)
  })

  it('✎ „Podkategoria <nazwa>”: przełączniki w oknie, zmiana zapisuje tylko zmienione pola od dziś (bez zmiany – nic)', async () => {
    // The initial values come from `rd.settings` through `settingsFrom` (the engine's model, stream S2) – here none: „domyślnie”.
    await mount(panel(DEFAULT_SETTINGS))
    await clickId('edit-category')
    expect(checked('category-auto-start')).toEqual(['domyślnie'])
    expect(checked('category-auto-end')).toEqual(['domyślnie'])
    await clickId('new-thing-save')
    expect(saveSettingsFrom).not.toHaveBeenCalled()
    await clickId('edit-category')
    await click(radio('category-auto-start', 'nie'))
    await click(radio('category-auto-end', 'tak'))
    await clickId('new-thing-save')
    expect(saveSettingsFrom).toHaveBeenCalledTimes(1)
    const [patch, when] = vi.mocked(saveSettingsFrom).mock.calls[0]!
    expect(patch).toEqual({ categories: { analiza: { autoStart: false, autoEnd: true } } })
    expect(when).toMatchObject({ from: TODAY })
  })
})

describe('`categoryChange` – zapis okna ✎', () => {
  const was: CategoryForm = { name: 'Analiza', group: 'g', cls: 'work', place: 'computer', color: null, calendar: 'default', costs: { head: 9, emotions: 3, senses: 3, body: 0 }, flags: {}, defaultMin: null, autoStart: null, autoEnd: true }

  it('zmienione pole trafia do wzoru (null – „domyślnie”), nietknięte – nie; brak pól w formularzu = null', () => {
    expect(categoryChange(was, { ...was, autoEnd: null })).toMatchObject({ patch: { autoEnd: null }, what: 'all' })
    expect(categoryChange(was, { ...was, autoStart: false })).toMatchObject({ patch: { autoStart: false } })
    expect(categoryChange(was, { ...was })).toMatchObject({ patch: null, what: null })
    const bare: CategoryForm = { ...was }
    delete bare.autoStart
    expect(categoryChange({ ...was, autoEnd: null }, { ...bare, autoEnd: null })).toMatchObject({ patch: null })
  })
})
