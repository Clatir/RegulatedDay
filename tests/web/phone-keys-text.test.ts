// @vitest-environment jsdom
// P-39 (review FX-6, T4466): keyboard texts on the phone – the palette's empty list and its commands, and „Jak to działa” (completing T4258, T4259).
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DataView, RdApi } from '@shared/api'
import { rdFrom } from '@shared/model/rd'
import { CompactContext } from '@renderer/components/compact'
import { HelpHost } from '@renderer/features/help/HelpDialog'
import { PAGE_LABEL } from '@renderer/app/pages'
import { Palette } from '@renderer/features/search/Palette'
import { searchRecords } from '@renderer/features/search/records'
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

describe('P-39 (FX-6): teksty klawiatury na telefonie (T4258, T4259, T4466)', () => {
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

  it('polecenia na telefonie (też te znalezione wpisaniem): bez „Ctrl+N”, „F1” i „Skrótów klawiszowych”', () => {
    const rd = rdFrom(undefined)
    const input = { today: '2026-11-21', rd, templates: [], requests: [], routines: [], series: [], blocks: [], pageLabel: PAGE_LABEL, pageKeys: () => null }
    const commands = searchRecords({ ...input, phone: true }).filter((r) => r.kind === 'command')
    expect(commands.map((r) => r.id)).toContain('newBlock')
    expect(commands.map((r) => r.id)).not.toContain('shortcuts')
    expect(commands.map((r) => r.hint ?? '').join(' | ')).not.toMatch(/Ctrl|F1/)
    // The computer keeps its hints.
    expect(searchRecords({ ...input, pageKeys: () => null }).find((r) => r.id === 'newBlock')?.hint).toBe('Ctrl+N w „Dziś”')
  })

  it('„Jak to działa” na komputerze: wzmianka o Ctrl+K zostaje', async () => {
    showHelp('concepts')
    await mount(createElement(HelpHost), false)
    expect(q('help-concepts')?.textContent).toContain('Ctrl+K')
  })
})
