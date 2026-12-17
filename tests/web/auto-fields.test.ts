// @vitest-environment jsdom
/**
 * D1083 (replaces the two switches of D1041–D1043): „Zaczyna i kończy się sam” on the screens – the block's panel (day, „Szablony”, a series, the
 * phone's sheet: one `AutoFields`), the row of a subcategory in „Kategorie” (`CategoryAutoFields`): the value of the subcategory („jak podkategoria”)
 * against the block's own, the way back (`null`), a begun block (only its end), the defaults of a kind in words, the page's help and search.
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
import { AUTO_BEGUN_REASON, AUTO_RUN_NAME, autoDefaultText } from '@renderer/features/plan/AutoFields'
import { autoOf, categoryAutoDefaults } from '@shared/engine/blocks'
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

const names = (settings: RulesSettings) => ({ rd: rdFrom({}), settings, routines: [], requests: [] })
const withRules = (id: string, extra: Record<string, unknown>): RulesSettings => ({ ...DEFAULT_SETTINGS, categories: { ...DEFAULT_SETTINGS.categories, [id]: { ...DEFAULT_SETTINGS.categories[id]!, ...extra } } })
const block = (o: Partial<PlanBlock> = {}) => planBlock({ id: 'b1', categoryId: 'analiza', startMin: 9 * 60, durationMin: 60, origin: 'user', ...o })
const editor = (b: PlanBlock, onChange: (p: Partial<PlanBlock>) => void, settings = DEFAULT_SETTINGS, extra: Record<string, unknown> = {}) =>
  createElement(BlockEditor, { block: b, plan: [], names: names(settings), computers: [], onChange, onClose: () => undefined, ...extra })

describe('panel bloku: jeden przełącznik, wartość podkategorii a własna', () => {
  it('jeden przełącznik „Zaczyna i kończy się sam” – bez osobnego „Kończy się sam”', async () => {
    await mount(editor(block({ fixed: false }), vi.fn()))
    expect(q('block-auto-start')).not.toBeNull()
    expect(q('block-auto-end')).toBeNull()
    expect(q('block-auto-end-field')).toBeNull()
    expect(q('block-auto-start-field')!.textContent).toContain(AUTO_RUN_NAME)
    expect(document.body.textContent).not.toContain('Kończy się sam')
  })

  it('elastyczny blok bez wartości: „jak podkategoria”, podpowiedź mówi, co daje podkategoria (nie)', async () => {
    await mount(editor(block({ fixed: false }), vi.fn()))
    expect(checked('block-auto-start')).toEqual(['jak podkategoria'])
    expect(q('block-auto-start-field')!.textContent).toContain('Jak podkategoria: nie.')
  })

  it('stały blok bez wartości: podkategoria daje „tak”', async () => {
    await mount(editor(block({ fixed: true }), vi.fn()))
    expect(checked('block-auto-start')).toEqual(['jak podkategoria'])
    expect(q('block-auto-start-field')!.textContent).toContain('Jak podkategoria: tak.')
  })

  it('blok sesji: podkategoria daje koniec sam, start po „Zacznij”', async () => {
    await mount(editor(block({ categoryId: 'sesja', fixed: true }), vi.fn()))
    expect(q('block-auto-start-field')!.textContent).toContain('Jak podkategoria: kończy się sam, zaczyna po „Zacznij”.')
  })

  it('wartość ustawiona w podkategorii (Ustawienia → Kategorie) jest widoczna w bloku jako odziedziczona', async () => {
    await mount(editor(block({ fixed: false }), vi.fn(), withRules('analiza', { autoStart: true })))
    expect(q('block-auto-start-field')!.textContent).toContain('Jak podkategoria: tak.')
    expect(checked('block-auto-start')).toEqual(['jak podkategoria'])
  })
})

describe('panel bloku: zapis', () => {
  it('„tak” i „nie” zapisują własną wartość; „jak podkategoria” wraca do podkategorii zapisem null', async () => {
    const onChange = vi.fn()
    await mount(editor(block({ fixed: false }), onChange))
    await click(radio('block-auto-start', 'tak'))
    expect(onChange).toHaveBeenLastCalledWith({ autoStart: true })
    await click(radio('block-auto-start', 'nie'))
    expect(onChange).toHaveBeenLastCalledWith({ autoStart: false })
    await mount(editor(block({ fixed: true, autoStart: false }), onChange))
    expect(checked('block-auto-start')).toEqual(['nie'])
    expect(q('block-auto-start-field')!.textContent).toContain('Podkategoria: tak.')
    await click(radio('block-auto-start', 'jak podkategoria'))
    expect(onChange).toHaveBeenLastCalledWith({ autoStart: null })
  })

  it('panel tylko do odczytu: przełącznik nieaktywny', async () => {
    const onChange = vi.fn()
    await mount(editor(block({ fixed: false }), onChange, DEFAULT_SETTINGS, { readOnly: true }))
    for (const b of q('block-auto-start')!.querySelectorAll('button')) expect(b.disabled).toBe(true)
    await click(radio('block-auto-start', 'tak'))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('blok już zaczęty: przełącznik zostaje aktywny (zmienia tylko koniec), podpowiedź to mówi', async () => {
    const onChange = vi.fn()
    await mount(editor(block({ fixed: false }), onChange, DEFAULT_SETTINGS, { begun: true }))
    for (const b of q('block-auto-start')!.querySelectorAll('button')) expect(b.disabled).toBe(false)
    expect(q('block-auto-start-field')!.textContent).toContain(AUTO_BEGUN_REASON)
    expect(AUTO_BEGUN_REASON).toBe('Blok już się zaczął – zmiana dotyczy tylko końca.')
    await click(radio('block-auto-start', 'tak'))
    expect(onChange).toHaveBeenLastCalledWith({ autoStart: true })
  })

  it('telefon: ten sam komponent w arkuszu bloku (CompactContext) – to samo pole i zapis', async () => {
    const onChange = vi.fn()
    await mount(createElement(CompactContext.Provider, { value: true }, editor(block({ fixed: false }), onChange)))
    expect(q('block-auto-start')).not.toBeNull()
    expect(q('block-auto-end')).toBeNull()
    await click(radio('block-auto-start', 'tak'))
    expect(onChange).toHaveBeenCalledWith({ autoStart: true })
  })
})

describe('Ustawienia → Kategorie: domyślne podkategorii', () => {
  const row = async (id: string, extra: Record<string, unknown> = {}) => {
    const rules = { ...DEFAULT_SETTINGS.categories[id]!, ...extra } as CategoryRules
    await mount(createElement(CategoryRow, { id, rules, rd: rdFrom({}), settings: DEFAULT_SETTINGS, groups: [], open: false, onToggle: () => undefined, save: async () => true, showArchived: false }))
  }

  it('podkategoria bez wartości: „domyślnie”; opis pokazuje domyślne rodzaju (blok stały – tak, elastyczny – nie); bez osobnego „Kończy się sam”', async () => {
    await row('analiza')
    expect(checked('category-auto-start')).toEqual(['domyślnie'])
    expect(q('category-auto-end')).toBeNull()
    expect(q('field-auto-run')!.getAttribute('data-hint')).toContain('Domyślnie: blok stały zaczyna się i kończy sam, elastyczny nie.')
    expect(q('field-auto-run')!.textContent).toContain(AUTO_RUN_NAME)
  })

  it('podkategoria rodzaju „sesja”: domyślnie tylko koniec (start po „Zacznij”)', async () => {
    await row('sesja')
    expect(q('field-auto-run')!.getAttribute('data-hint')).toContain('Domyślnie: blok kończy się sam, zaczyna po „Zacznij”.')
    expect(autoDefaultText({ kind: 'session' })).toBe('Domyślnie: blok kończy się sam, zaczyna po „Zacznij”.')
  })

  it('wybór zapisuje od dziś z lustrem (T6251): „tak” – true, „nie” – false, „domyślnie” – null', async () => {
    await row('analiza')
    await click(radio('category-auto-start', 'tak'))
    expect(saveSettingsFrom).toHaveBeenLastCalledWith({ categories: { analiza: { autoStart: true, autoEnd: true } } }, { from: TODAY, at: expect.any(Number) })
    await click(radio('category-auto-start', 'nie'))
    expect(saveSettingsFrom).toHaveBeenLastCalledWith({ categories: { analiza: { autoStart: false, autoEnd: false } } }, expect.objectContaining({ from: TODAY }))
    await row('analiza', { autoStart: false })
    expect(checked('category-auto-start')).toEqual(['nie'])
    await click(radio('category-auto-start', 'domyślnie'))
    expect(saveSettingsFrom).toHaveBeenLastCalledWith({ categories: { analiza: { autoStart: null, autoEnd: null } } }, expect.objectContaining({ from: TODAY }))
  })
})

describe('te same reguły co silnik', () => {
  it('autoOf: własna wartość przed podkategorią przed domyślną; jedna wartość daje start i koniec', () => {
    expect(autoOf({ fixed: true }, { kind: 'other' })).toEqual({ start: true, end: true, own: false })
    expect(autoOf({ fixed: false }, { kind: 'other' })).toEqual({ start: false, end: false, own: false })
    expect(autoOf({ fixed: true }, { kind: 'session' })).toMatchObject({ start: false, end: true })
    expect(autoOf({ fixed: false, autoStart: true }, { kind: 'other' })).toEqual({ start: true, end: true, own: true })
    expect(autoOf({ fixed: true, autoStart: false }, { kind: 'session' })).toEqual({ start: false, end: false, own: true })
    expect(autoOf({ fixed: true, autoStart: null }, { kind: 'other', autoStart: false })).toEqual({ start: false, end: false, own: false })
    expect(categoryAutoDefaults({ kind: 'other' })).toEqual({ start: false, end: false })
    expect(categoryAutoDefaults({ kind: 'other' }, true)).toEqual({ start: true, end: true })
    expect(categoryAutoDefaults({ kind: 'session' }, true)).toEqual({ start: false, end: true })
  })
})

describe('pomoc i szukanie', () => {
  it('„Jak to działa” ma jedno pojęcie, a spis ustawień (Ctrl K, „Szukaj w ustawieniach”) – pole podkategorii', () => {
    const term = GLOSSARY.find((t) => t.id === 'selfRun')!
    expect(term.title).toBe(AUTO_RUN_NAME)
    expect(term.text).not.toContain('Kończy się sam')
    expect(term.text).toContain('tylko końca')
    expect(SETTING_FIELDS.some((f) => f.id === 'field-auto-run' && f.title === AUTO_RUN_NAME && f.section === 'settings-categories')).toBe(true)
  })
})
