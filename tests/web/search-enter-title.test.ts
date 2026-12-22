// @vitest-environment jsdom
/**
 * UX15.2 (machine acceptance RD-pc26): Ctrl K „twardy koniec” + Enter opens „Jak to działa” on the concept, not the field
 * „Powiadomienia Windows” whose keys only hold the phrase. The selection starts at the first result answered by its title;
 * the groups keep their order, and with no title match the first row is chosen as before.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DataView, RdApi } from '@shared/api'
import { rdFrom } from '@shared/model/rd'
import { search } from '@shared/search'
import { CompactContext } from '@renderer/components/compact'
import { HelpHost } from '@renderer/features/help/HelpDialog'
import { Palette } from '@renderer/features/search/Palette'
import { firstStop, rowsOf, selectable } from '@renderer/features/search/paletteLogic'
import { openSearch, useSearch } from '@renderer/features/search/searchStore'
import { useData } from '@renderer/store/data'
import { closeHelp, useHelp } from '@renderer/store/help'
import { useUi } from '@renderer/store/ui'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)

async function mount(compact: boolean) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(Palette), createElement(HelpHost))))
  await act(async () => undefined)
}

async function type(text: string) {
  const el = q('search-input') as HTMLInputElement
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, text)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const press = async (key: string) => act(async () => void q('search-input')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined
  useUi.setState({ page: 'today', day: null, focus: null, pick: null, toasts: [] })
  const api = new Proxy({ searchDays: () => new Promise(() => undefined) } as Record<string, unknown>, { get: (t, k: string) => t[k] ?? (() => Promise.resolve(null)) })
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api as never
  useData.setState({ view: { status: 'open', today: '2026-11-21', folder: '/rd' } as DataView, rd: rdFrom(undefined) })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  closeHelp()
  useSearch.setState({ open: false })
  delete (window as unknown as { rd?: unknown }).rd
  useData.setState({ view: null, rd: rdFrom(undefined) })
})

describe('UX15.2: Enter na pierwszym trafieniu palety', () => {
  it.each([false, true])('„twardy koniec” + Enter – „Jak to działa” na pojęciu, nie Ustawienia (telefon: %s)', async (compact) => {
    openSearch()
    await mount(compact)
    await type('twardy koniec')
    // The field of notices still stands above (its group comes first), but the selection is on the concept.
    const kinds = [...document.querySelectorAll<HTMLElement>('[data-testid="search-hit"]')].map((h) => h.dataset.kind)
    expect(kinds.indexOf('setting')).toBeLessThan(kinds.indexOf('help'))
    expect(document.querySelector('[aria-selected="true"]')?.textContent).toContain('Twardy koniec projektów')
    await press('Enter')
    expect(useHelp.getState()).toMatchObject({ open: 'concepts', term: 'hardEnd' })
    expect(q('concept-hardEnd')?.dataset.current).toBe('true')
    expect(useUi.getState().page).toBe('today')
  })

  it('strzałka po starcie liczy od wybranego trafienia; nowe wpisanie znów zaczyna od trafienia w tytule', async () => {
    openSearch()
    await mount(false)
    await type('twardy koniec')
    const selected = () => document.querySelector('[aria-selected="true"]')?.textContent ?? ''
    const first = selected()
    await press('ArrowUp')
    expect(selected()).not.toBe(first)
    await type('twardy konie')
    expect(selected()).toContain('Twardy koniec projektów')
  })

  it('bez trafienia w tytule – pierwszy wiersz (jak dotąd); trafienie w tytule w pierwszej grupie – też pierwszy', () => {
    const recs = [
      { kind: 'setting' as const, id: 'f', title: 'Powiadomienia Windows', keys: 'dojazd' },
      { kind: 'routine' as const, id: 'r', title: 'Rano', text: 'dojazd' }
    ]
    const rows = rowsOf(search(recs, 'dojazd', '2026-11-21'), new Set())
    expect(firstStop(rows, selectable(rows))).toBe(0)
    const titled = rowsOf(search([{ kind: 'setting', id: 'g', title: 'Dojazd' }, ...recs], 'dojazd', '2026-11-21'), new Set())
    expect(firstStop(titled, selectable(titled))).toBe(0)
    const later = rowsOf(search([...recs, { kind: 'help', id: 'h', title: 'Dojazd' }], 'dojazd', '2026-11-21'), new Set())
    expect(later[selectable(later)[firstStop(later, selectable(later))]!]).toMatchObject({ type: 'hit', record: { id: 'h' } })
  })
})
