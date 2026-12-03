// @vitest-environment jsdom
// Docelowy katalog: tests/web/ (np. tests/web/phone-keys-text.test.ts; importy przez aliasy @renderer/@shared jak w tests/web/phone-screens.test.ts)
// Uruchomienie: npx.cmd vitest run tests/web/<plik>.test.ts --reporter=dot
// Na fa5417cc pada:
//   1) AssertionError: expected 'ZamknijPoleceniaNowy blokCtrl+N w „Dz…' not to contain 'Skróty klawiszowe'
//      (pusta lista Palette.tsx renderuje surowe COMMANDS, z pominięciem filtra phone w searchRecords – T4258)
//   2) AssertionError: expected 'Jak to działaPojęcia aplikacji własny…' not to contain 'Ctrl'
//      (HelpDialog.tsx:80 „Znajdziesz je też w Ctrl+K.” bez wariantu useCompact() – T4259)
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DataView, RdApi } from '@shared/api'
import { rdFrom } from '@shared/model/rd'
import { CompactContext } from '@renderer/components/compact'
import { HelpHost } from '@renderer/features/help/HelpDialog'
import { Palette } from '@renderer/features/search/Palette'
import { openSearch, useSearch } from '@renderer/features/search/searchStore'
import { useData } from '@renderer/store/data'
import { closeHelp, showHelp } from '@renderer/store/help'
import { useUi } from '@renderer/store/ui'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const mount = async (node: ReactNode, compact: boolean) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
  await act(async () => undefined)
}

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

describe('FX-6: teksty klawiatury na telefonie (T4258, T4259)', () => {
  it('pusta paleta „Szukaj” na telefonie: bez „Skróty klawiszowe” i bez podpowiedzi Ctrl/F1', async () => {
    openSearch()
    await mount(createElement(Palette), true)
    const text = q('search')?.textContent ?? ''
    expect(text).toContain('Nowy blok')
    expect(text).not.toContain('Skróty klawiszowe')
    expect(text).not.toMatch(/Ctrl|F1/)
  })

  it('„Jak to działa” na telefonie: bez „Ctrl+K”', async () => {
    showHelp('concepts')
    await mount(createElement(HelpHost), true)
    expect(q('help-concepts')).not.toBeNull()
    expect(q('help-concepts')?.textContent).not.toContain('Ctrl')
  })
})
