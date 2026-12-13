// @vitest-environment jsdom
/**
 * D1041–D1043 (stream S2u): „Zaczyna się sam” / „Kończy się sam” on the screens – the block's panel (day, „Szablony”, a series, the phone's sheet: one
 * `AutoFields`), the row of a subcategory in „Kategorie” (`CategoryAutoFields`): the value of the subcategory („jak podkategoria”) against the block's own,
 * the way back (`null`), „Zaczyna się sam” locking „Kończy się sam” on, the defaults of a kind in words, the page's help and search.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import type { CategoryRules } from '@shared/model/categories'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS, type RulesSettings } from '@shared/model/settings'
import { CompactContext } from '@renderer/components/compact'
import { BlockEditor } from '@renderer/features/plan/BlockEditor'
import { AUTO_BEGUN_REASON, AUTO_LOCK_REASON, autoDefaultText } from '@renderer/features/plan/AutoFields'
import { autoOf, categoryAutoDefaults } from '@renderer/features/plan/autoFallback'
import { GLOSSARY } from '@renderer/features/help/glossary'
import { CategoryRow } from '@renderer/features/settings/CategoryRow'
import { saveSettingsFrom } from '@renderer/features/settings/settingsStore'
import { SETTING_FIELDS } from '@renderer/features/settings/settingsIndex'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'

vi.mock('@renderer/features/settings/settingsStore', async (orig) => ({ ...(await orig<typeof import('@renderer/features/settings/settingsStore')>()), saveSettingsFrom: vi.fn(async () => true) }))

const TODAY = '2026-12-14'
let root: Root | null = null
let host: HTMLElement | null = null
let offEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollIntoView ??= () => undefined
})
beforeEach(() => {
  localStorage.clear()
  offEscape = installEscape()
  vi.mocked(saveSettingsFrom).mockClear()
  useData.setState({ rd: rdFrom({}), templates: [], routines: [], view: { today: TODAY, computers: [], problems: [] } as unknown as DataView })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  offEscape?.()
})
const mount = async (node: ReturnType<typeof createElement>) => {
  act(() => root?.unmount())
  host?.remove()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const radio = (id: string, label: string) => [...q(id)!.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent === label)!
const checked = (id: string) => [...q(id)!.querySelectorAll<HTMLButtonElement>('[role="radio"]')].filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.textContent)
const click = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })))

/** The fields the engine adds to a block and to the rules of a subcategory – not in this tree's model until the streams are merged. */
type Auto = { autoStart?: boolean | null; autoEnd?: boolean | null }
const names = (settings: RulesSettings) => ({ rd: rdFrom({}), settings, routines: [], requests: [] })
const withRules = (id: string, extra: Record<string, unknown>): RulesSettings => ({ ...DEFAULT_SETTINGS, categories: { ...DEFAULT_SETTINGS.categories, [id]: { ...DEFAULT_SETTINGS.categories[id]!, ...extra } } })
const block = (o: Partial<PlanBlock> & Auto = {}) => planBlock({ id: 'b1', categoryId: 'analiza', startMin: 9 * 60, durationMin: 60, origin: 'user', ...o } as Parameters<typeof planBlock>[0])
const editor = (b: PlanBlock, onChange: (p: Partial<PlanBlock>) => void, settings = DEFAULT_SETTINGS, extra: Record<string, unknown> = {}) =>
  createElement(BlockEditor, { block: b, plan: [], names: names(settings), computers: [], onChange, onClose: () => undefined, ...extra })
/** A block with the fields of the engine (cast: the model of this tree has none yet). */
const own = (o: Auto & Partial<PlanBlock>): PlanBlock => ({ ...block(), ...o }) as PlanBlock

describe('panel bloku: wartość podkategorii a własna', () => {
  it('elastyczny blok bez wartości: oba przełączniki „jak podkategoria”, podpowiedź mówi, co daje podkategoria (nie / nie)', async () => {
    await mount(editor(block({ fixed: false }), vi.fn()))
    expect(checked('block-auto-start')).toEqual(['jak podkategoria'])
    expect(checked('block-auto-end')).toEqual(['jak podkategoria'])
    expect(q('block-auto-start-field')!.textContent).toContain('Jak podkategoria: nie.')
    expect(q('block-auto-end-field')!.textContent).toContain('Jak podkategoria: nie.')
  })

  it('stały blok bez wartości: podkategoria daje „tak” – start włączony, więc koniec zablokowany z powodem', async () => {
    await mount(editor(block({ fixed: true }), vi.fn()))
    expect(checked('block-auto-start')).toEqual(['jak podkategoria'])
    expect(q('block-auto-start-field')!.textContent).toContain('Jak podkategoria: tak.')
    expect(checked('block-auto-end')).toEqual(['tak'])
    expect(q('block-auto-end-field')!.textContent).toContain(AUTO_LOCK_REASON)
    for (const b of q('block-auto-end')!.querySelectorAll('button')) expect(b.disabled).toBe(true)
  })

  it('blok sesji: podkategoria daje start „nie” i koniec „tak” (czeka na „Zacznij”)', async () => {
    await mount(editor(block({ categoryId: 'sesja', fixed: true }), vi.fn()))
    expect(q('block-auto-start-field')!.textContent).toContain('Jak podkategoria: nie.')
    expect(q('block-auto-end-field')!.textContent).toContain('Jak podkategoria: tak.')
    expect(checked('block-auto-end')).toEqual(['jak podkategoria'])
    for (const b of q('block-auto-end')!.querySelectorAll('button')) expect(b.disabled).toBe(false)
  })

  it('wartość ustawiona w podkategorii (Ustawienia → Kategorie) jest widoczna w bloku jako odziedziczona', async () => {
    await mount(editor(block({ fixed: false }), vi.fn(), withRules('analiza', { autoEnd: true })))
    expect(q('block-auto-start-field')!.textContent).toContain('Jak podkategoria: nie.')
    expect(q('block-auto-end-field')!.textContent).toContain('Jak podkategoria: tak.')
    expect(checked('block-auto-end')).toEqual(['jak podkategoria'])
  })
})

describe('panel bloku: zapis', () => {
  it('„tak” i „nie” zapisują własną wartość; „jak podkategoria” wraca do podkategorii zapisem null', async () => {
    const onChange = vi.fn()
    await mount(editor(block({ fixed: false }), onChange))
    await click(radio('block-auto-start', 'tak'))
    expect(onChange).toHaveBeenLastCalledWith({ autoStart: true })
    await click(radio('block-auto-end', 'nie'))
    expect(onChange).toHaveBeenLastCalledWith({ autoEnd: false })
    await mount(editor(own({ fixed: false, autoEnd: false }), onChange))
    expect(checked('block-auto-end')).toEqual(['nie'])
    await click(radio('block-auto-end', 'jak podkategoria'))
    expect(onChange).toHaveBeenLastCalledWith({ autoEnd: null })
    expect(q('block-auto-end-field')!.textContent).toContain('Podkategoria: nie.')
  })

  it('własny start „tak” włącza koniec i go blokuje: „tak” zaznaczone, nieaktywne, z powodem; klik niczego nie zapisuje', async () => {
    const onChange = vi.fn()
    await mount(editor(own({ fixed: false, autoStart: true, autoEnd: false }), onChange))
    expect(checked('block-auto-start')).toEqual(['tak'])
    expect(checked('block-auto-end')).toEqual(['tak'])
    expect(q('block-auto-end-field')!.textContent).toContain(AUTO_LOCK_REASON)
    await click(radio('block-auto-end', 'nie'))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('własny start „nie” zwalnia koniec: sam „Kończy się sam” może być włączony bez „Zaczyna się sam”', async () => {
    const onChange = vi.fn()
    await mount(editor(own({ fixed: true, autoStart: false, autoEnd: true }), onChange))
    expect(checked('block-auto-start')).toEqual(['nie'])
    expect(checked('block-auto-end')).toEqual(['tak'])
    expect(radio('block-auto-end', 'nie').disabled).toBe(false)
    await click(radio('block-auto-end', 'nie'))
    expect(onChange).toHaveBeenCalledWith({ autoEnd: false })
  })

  it('panel tylko do odczytu: oba przełączniki nieaktywne; blok już zaczęty – nieaktywny tylko start, z powodem', async () => {
    const onChange = vi.fn()
    await mount(editor(block({ fixed: false }), onChange, DEFAULT_SETTINGS, { readOnly: true }))
    for (const id of ['block-auto-start', 'block-auto-end']) for (const b of q(id)!.querySelectorAll('button')) expect(b.disabled, id).toBe(true)
    await click(radio('block-auto-start', 'tak'))
    expect(onChange).not.toHaveBeenCalled()
    await mount(editor(block({ fixed: false }), onChange, DEFAULT_SETTINGS, { begun: true }))
    for (const b of q('block-auto-start')!.querySelectorAll('button')) expect(b.disabled).toBe(true)
    expect(q('block-auto-start-field')!.textContent).toContain(AUTO_BEGUN_REASON)
    expect(radio('block-auto-end', 'tak').disabled).toBe(false)
  })

  it('telefon: ten sam komponent w arkuszu bloku (CompactContext) – te same pola i zapis', async () => {
    const onChange = vi.fn()
    await mount(createElement(CompactContext.Provider, { value: true }, editor(block({ fixed: false }), onChange)))
    expect(q('block-auto-start')).not.toBeNull()
    expect(q('block-auto-end')).not.toBeNull()
    await click(radio('block-auto-start', 'tak'))
    expect(onChange).toHaveBeenCalledWith({ autoStart: true })
  })
})

describe('Ustawienia → Kategorie: domyślne podkategorii', () => {
  const row = async (id: string, extra: Record<string, unknown> = {}) => {
    const rules = { ...DEFAULT_SETTINGS.categories[id]!, ...extra } as CategoryRules
    await mount(createElement(CategoryRow, { id, rules, rd: rdFrom({}), settings: DEFAULT_SETTINGS, groups: [], open: false, onToggle: () => undefined, save: async () => true, showArchived: false }))
  }

  it('podkategoria bez wartości: „domyślnie” przy obu; opis pokazuje domyślne rodzaju (blok stały – oba, elastyczny – żadne)', async () => {
    await row('analiza')
    expect(checked('category-auto-start')).toEqual(['domyślnie'])
    expect(checked('category-auto-end')).toEqual(['domyślnie'])
    expect(q('field-auto-run')!.getAttribute('data-hint')).toContain('blok stały zaczyna się i kończy sam, elastyczny nie zaczyna się ani nie kończy sam')
  })

  it('podkategoria rodzaju „sesja”: domyślnie tylko koniec (start po „Zacznij”)', async () => {
    await row('sesja')
    expect(q('field-auto-run')!.getAttribute('data-hint')).toContain('Domyślnie: blok zaczyna się po „Zacznij”, kończy sam.')
    expect(autoDefaultText({ kind: 'session' })).toBe('Domyślnie: blok zaczyna się po „Zacznij”, kończy sam.')
  })

  it('wybór zapisuje od dziś: „tak” – true, „nie” – false, „domyślnie” – null', async () => {
    await row('analiza')
    await click(radio('category-auto-end', 'tak'))
    expect(saveSettingsFrom).toHaveBeenLastCalledWith({ categories: { analiza: { autoEnd: true } } }, { from: TODAY, at: expect.any(Number) })
    await click(radio('category-auto-start', 'nie'))
    expect(saveSettingsFrom).toHaveBeenLastCalledWith({ categories: { analiza: { autoStart: false } } }, expect.objectContaining({ from: TODAY }))
    await row('analiza', { autoStart: false, autoEnd: true })
    expect(checked('category-auto-start')).toEqual(['nie'])
    expect(checked('category-auto-end')).toEqual(['tak'])
    await click(radio('category-auto-end', 'domyślnie'))
    expect(saveSettingsFrom).toHaveBeenLastCalledWith({ categories: { analiza: { autoEnd: null } } }, expect.objectContaining({ from: TODAY }))
  })

  it('„Zaczyna się sam: tak” w podkategorii włącza „Kończy się sam” i go blokuje', async () => {
    await row('analiza', { autoStart: true })
    expect(checked('category-auto-end')).toEqual(['tak'])
    for (const b of q('category-auto-end')!.querySelectorAll('button')) expect(b.disabled).toBe(true)
    expect(q('field-auto-run')!.innerHTML).toContain(AUTO_LOCK_REASON)
    const before = vi.mocked(saveSettingsFrom).mock.calls.length
    await click(radio('category-auto-end', 'nie'))
    expect(vi.mocked(saveSettingsFrom).mock.calls.length).toBe(before)
  })
})

describe('te same reguły co silnik (kopia tymczasowa)', () => {
  it('autoOf: własna wartość przed podkategorią przed domyślną; start włącza koniec', () => {
    expect(autoOf({ fixed: true }, { kind: 'other' })).toEqual({ start: true, end: true, startOwn: false, endOwn: false })
    expect(autoOf({ fixed: false }, { kind: 'other' })).toEqual({ start: false, end: false, startOwn: false, endOwn: false })
    expect(autoOf({ fixed: true }, { kind: 'session' })).toMatchObject({ start: false, end: true })
    expect(autoOf({ fixed: false, autoEnd: true }, { kind: 'other' })).toMatchObject({ start: false, end: true, endOwn: true })
    expect(autoOf({ fixed: false, autoStart: true, autoEnd: false }, { kind: 'other' })).toMatchObject({ start: true, end: true })
    expect(autoOf({ fixed: true, autoStart: null }, { kind: 'other', autoStart: false })).toMatchObject({ start: false, startOwn: false })
    expect(categoryAutoDefaults({ kind: 'other' })).toEqual({ start: false, end: false })
    expect(categoryAutoDefaults({ kind: 'other' }, true)).toEqual({ start: true, end: true })
    expect(categoryAutoDefaults({ kind: 'session' }, true)).toEqual({ start: false, end: true })
  })
})

describe('pomoc i szukanie', () => {
  it('„Jak to działa” ma pojęcie, a spis ustawień (Ctrl K, „Szukaj w ustawieniach”) – pole podkategorii', () => {
    const term = GLOSSARY.find((t) => t.id === 'selfRun')!
    expect(term.text).toContain('Zaczyna się sam')
    expect(term.text).toContain('Kończy się sam')
    expect(SETTING_FIELDS.some((f) => f.id === 'field-auto-run' && f.section === 'settings-categories')).toBe(true)
  })
})
