// @vitest-environment jsdom
/**
 * D879 (X-9, T4608): the morning plan on the phone starts folded – „Plan poranny · do zrobienia ▸”; a tap opens it; its header on a computer keeps „▾”.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { rdFrom } from '@shared/model/rd'
import { CompactContext } from '@renderer/components/compact'
import { MorningHeader, MorningPlan } from '@renderer/features/today/MorningPlan'
import { installEscape } from '@renderer/lib/escape'
import { logEvents, useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { NO_MEMORY, useUi } from '@renderer/store/ui'
import { block as dslBlock, Scenario } from '../unit/engine/dsl'

vi.mock('@renderer/store/data', async (orig) => ({ ...(await orig<typeof import('@renderer/store/data')>()), logEvents: vi.fn(async () => true) }))

const DATE = '2026-10-21'
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
  Element.prototype.scrollIntoView ??= () => undefined
})
beforeEach(() => {
  ;(window as unknown as { rd: unknown }).rd = {}
  useData.setState({ view: { today: DATE, allDay: [], computers: [] } as unknown as DataView, allDay: [] })
  useUi.setState({ page: 'today', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
})
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
async function render(node: Parameters<Root['render']>[0]): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
function model(): DayModel {
  const s = new Scenario({ date: DATE, plan: [dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 })] })
  const state = s.state('07:00')
  return { date: DATE, state, ctx: s.contextAt(s.at('07:00')), dayFile: null, data: { dayFile: null }, energy: { checkinAt: 1, warnings: [] } } as unknown as DayModel
}

describe('plan poranny na telefonie (D879)', () => {
  it('zaczyna zwinięty: nagłówek „Plan poranny · do zrobienia ▸”, bez treści; dotknięcie rozwija', async () => {
    await render(createElement(CompactContext.Provider, { value: true }, createElement(MorningPlan, { model: model(), names })))
    const toggle = q('morning-toggle')!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(toggle.textContent).toBe('Plan porannydo zrobienia▸')
    expect(document.body.querySelector('.border-t')).toBeNull()
    await act(async () => toggle.click())
    expect(q('morning-toggle')!.getAttribute('aria-expanded')).toBe('true')
    expect(q('morning-toggle')!.textContent).toContain('▴')
  })
  it('nagłówek na komputerze: zwinięty „▾”', async () => {
    await render(createElement(MorningHeader, { model: model(), open: false, plan: false, onToggle: () => undefined }))
    expect(q('morning-toggle')!.textContent).toContain('▾')
  })
})
