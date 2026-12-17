// @vitest-environment jsdom
/**
 * D1077 (T6191, T6198, T6199): „Szablony” – a click of the axis makes a block of the subcategory used last (never a session's); the subcategory chosen in the
 * panel of the block just made is „used last” only when that choice was saved.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, RawRecord } from '@shared/api'
import { templateJson } from '@shared/model/defaults'
import { planBlock, templateFrom, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { installEscape } from '@renderer/lib/escape'
import { TemplatesPage } from '@renderer/features/templates/TemplatesPage'
import { lastNewBlockCategory, rememberNewBlockCategory } from '@renderer/features/plan/lastCategory'
import { tryUpdateRecord, useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const records = new Map<string, RawRecord>()
let answer: 'applied' | 'broken' = 'applied'
vi.mock('@renderer/store/data', async (orig) => ({
  ...(await orig<typeof import('@renderer/store/data')>()),
  tryUpdateRecord: vi.fn(async (rel: string, fn: (raw: RawRecord) => RawRecord | null) => {
    const before = records.get(rel)
    if (!before) return []
    if (answer === 'broken') return [{ status: 'broken' }]
    const after = fn({ ...before })
    if (after) {
      records.set(rel, after)
      useData.setState({ templates: [templateFrom(after)!] })
    }
    return [{ status: 'applied' }]
  })
}))
vi.mock('@renderer/features/plan/Timeline', () => ({
  Timeline: (p: { onCreate?: (min: number) => void }) => createElement('button', { 'data-testid': 'fake-axis', onClick: () => p.onCreate?.(600) })
}))

let root: Root | null = null
let host: HTMLElement | null = null
let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  removeEscape = installEscape()
})
afterAll(() => removeEscape?.())
beforeEach(() => {
  localStorage.clear()
  answer = 'applied'
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
  records.clear()
  useUi.setState({ toasts: [] })
})

const REL = 'templates/t1.json'
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = async (el: Element | null) => act(async () => void (el as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
const t1: Template = { id: 't1', name: 'Pusty', dayType: 'zwykly', weekdays: [7], versions: [{ from: '2026-01-01', blocks: [planBlock({ id: 'old', categoryId: 'inne', startMin: 900, durationMin: 60, origin: 'template' })], budgetMin: null, maxMin: null }], archived: false }
const stored = () => templateFrom(records.get(REL)!)!.versions.flatMap((v) => v.blocks)

async function open() {
  records.set(REL, templateJson(t1))
  useData.setState({ templates: [t1], routines: [], series: [], seriesPlans: [], rd: rdFrom({}), view: { today: '2026-11-18', computers: [] } as unknown as DataView })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(TemplatesPage)))
  await click(q('template-item'))
}
const choose = async (id: string) => {
  await act(async () => {
    const el = q('block-category') as HTMLSelectElement
    el.value = id
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await act(async () => void (await new Promise((r) => setTimeout(r, 0))))
}

describe('„Szablony”: ostatnio użyta podkategoria (D1077, T6191)', () => {
  it('klik osi – blok z zapamiętaną podkategorią; wybór w panelu świeżego bloku po zapisie staje się ostatnio użytym', async () => {
    rememberNewBlockCategory('nauka')
    await open()
    await click(q('fake-axis'))
    expect(stored().filter((b) => b.id !== 'old').map((b) => b.categoryId)).toEqual(['nauka'])
    await choose('analiza')
    expect(lastNewBlockCategory()).toBe('analiza')
  })

  it('T6199: wybór, którego zapis się nie udał, nie zmienia ostatnio użytej podkategorii', async () => {
    rememberNewBlockCategory('nauka')
    await open()
    await click(q('fake-axis'))
    answer = 'broken'
    await choose('analiza')
    expect(lastNewBlockCategory()).toBe('nauka')
  })

  it('T6198: zapamiętana sesja – klik osi daje „Inne obowiązki”, nie blok sesji bez jej danych', async () => {
    rememberNewBlockCategory('sesja')
    await open()
    await click(q('fake-axis'))
    const made = stored().filter((b) => b.id !== 'old')
    expect(made.map((b) => b.categoryId)).toEqual(['inne'])
  })
})
