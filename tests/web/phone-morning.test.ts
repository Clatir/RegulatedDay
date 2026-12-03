// @vitest-environment jsdom
/**
 * D879 (X-9, T4608): the morning plan on the phone starts folded – „Plan poranny · do zrobienia ▸”; a tap opens it; its header on a computer keeps „▾”.
 * D888 (T4618): folded unless a check-in or a question of the plan waits – then it opens by itself (also when the question comes later), never against a fold of yours.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { rdFrom } from '@shared/model/rd'
import { CompactContext } from '@renderer/components/compact'
import { sessionQuestions } from '@shared/engine/morning'
import { MorningHeader, MorningPlan } from '@renderer/features/today/MorningPlan'
import { installEscape } from '@renderer/lib/escape'
import { logEvents, useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { NO_MEMORY, useUi } from '@renderer/store/ui'
import { block as dslBlock, Scenario } from '../unit/engine/dsl'

vi.mock('@shared/engine/morning', async (orig) => ({ ...(await orig<typeof import('@shared/engine/morning')>()), sessionQuestions: vi.fn(() => []) }))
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
  vi.mocked(sessionQuestions).mockReturnValue([])
  ;(window as unknown as { rd: unknown }).rd = {
    dayFiles: async () => ({}),
    dayData: async (date: string) => ({ date, dayFile: null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }),
    caseDays: async () => ({ files: {}, gone: {}, begun: {} })
  }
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
function model(checkinAt: number | null = 1): DayModel {
  const s = new Scenario({ date: DATE, plan: [dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 })] })
  const state = s.state('07:00')
  return { date: DATE, state, ctx: s.contextAt(s.at('07:00')), snapshot: { dayType: 'zwykly' }, dayFile: null, data: { dayFile: null }, energy: { checkinAt, warnings: [] } } as unknown as DayModel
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

describe('plan poranny na telefonie – czeka pytanie (D888)', () => {
  const phone = (m: DayModel) => createElement(CompactContext.Provider, { value: true }, createElement(MorningPlan, { model: m, names }))
  const open = () => q('morning-toggle')!.getAttribute('aria-expanded')
  it('czeka check-in: karta sama się rozwija i pokazuje pytania', async () => {
    await render(phone(model(null)))
    expect(open()).toBe('true')
    expect(q('morning-steps')).toBeNull()
    expect(document.body.querySelector('.border-t')).not.toBeNull()
  })
  it('czeka pytanie planu (sesja): rozwinięta', async () => {
    vi.mocked(sessionQuestions).mockReturnValue([{ id: 'ny', name: 'NY' }] as never)
    await render(phone(model()))
    expect(open()).toBe('true')
  })
  it('pytanie, które pojawia się później (po otwarciu ekranu): karta rozwija się sama', async () => {
    await render(phone(model()))
    expect(open()).toBe('false')
    vi.mocked(sessionQuestions).mockReturnValue([{ id: 'ny', name: 'NY' }] as never)
    await act(async () => root!.render(phone({ ...model() })))
    expect(open()).toBe('true')
  })
  it('zwinięta przez Ciebie przy czekającym pytaniu – zostaje zwinięta', async () => {
    vi.mocked(sessionQuestions).mockReturnValue([{ id: 'ny', name: 'NY' }] as never)
    await render(phone(model()))
    await act(async () => q('morning-toggle')!.click())
    expect(open()).toBe('false')
    await act(async () => root!.render(phone({ ...model() })))
    expect(open()).toBe('false')
  })
  it('nic nie czeka: zwinięta (D879)', async () => {
    await render(phone(model()))
    expect(open()).toBe('false')
  })
  it('komputer: bez zmian – rozwinięta, gdy plan niezatwierdzony', async () => {
    await render(createElement(CompactContext.Provider, { value: false }, createElement(MorningPlan, { model: model(), names })))
    expect(open()).toBe('true')
  })
})
