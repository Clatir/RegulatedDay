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
  useUi.setState({ page: 'today', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY, focus: null, checkinUnfolded: null, checkinSaved: null, checkinAnswers: null, checkinSkipped: null })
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
function model(checkinAt: number | null = 1, date = DATE): DayModel {
  const s = new Scenario({ date, plan: [dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 60 })] })
  const state = s.state('07:00')
  return { date, state, ctx: s.contextAt(s.at('07:00')), snapshot: { dayType: 'zwykly' }, dayFile: null, data: { dayFile: null }, energy: { checkinAt, warnings: [] } } as unknown as DayModel
}
/** The plan approved by you (not by the first work block). */
function approved(m: DayModel): DayModel {
  return { ...m, state: { ...m.state, boundary: { ...m.state.boundary, approved: 9 * 60, auto: false } } } as DayModel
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
  it('inny dzień: zwinięcie poprzedniego dnia nie wyłącza samoczynnego rozwinięcia (przegląd TELN3)', async () => {
    vi.mocked(sessionQuestions).mockReturnValue([{ id: 'ny', name: 'NY' }] as never)
    await render(phone(model()))
    await act(async () => q('morning-toggle')!.click())
    expect(open()).toBe('false')
    await act(async () => root!.render(phone(model(1, '2026-10-22'))))
    expect(open()).toBe('true')
  })
  it('plan zatwierdzony: pytanie planu (np. święto za kilka dni) nie rozwija karty; czekający check-in – tak (przegląd TELN3)', async () => {
    vi.mocked(sessionQuestions).mockReturnValue([{ id: 'ny', name: 'NY' }] as never)
    await render(phone(approved(model())))
    expect(open()).toBe('false')
    await act(async () => root!.render(phone(approved(model(null)))))
    expect(open()).toBe('true')
  })
  it('rozwinięta przez czekający check-in: krok check-inu, nie „Cele” ani „Strona B” (przegląd TELN3)', async () => {
    await render(phone(model(null)))
    expect(open()).toBe('true')
    expect(q('checkin')).not.toBeNull()
    expect(q('goals-step')).toBeNull()
  })
  it('rozwinięta: pytania planu i wczorajszy dzień czytane raz – nie drugi raz dla kroku planu (przegląd TELN3)', async () => {
    const w = window as unknown as { rd: Record<string, unknown> & { dayFiles: (d: string[]) => Promise<unknown>; dayData: (d: string) => Promise<unknown> } }
    const files = vi.fn(w.rd.dayFiles)
    const days = vi.fn(w.rd.dayData)
    // The plan's step asks the window of more (calibration, …): nothing to say.
    const base: Record<string, unknown> = { ...w.rd, dayFiles: files, dayData: days }
    w.rd = new Proxy(base, { get: (t, k: string) => t[k] ?? (async () => null) }) as typeof w.rd
    const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
    const reads = () => [files.mock.calls.filter(([d]) => d.length === 9).length, days.mock.calls.filter(([d]) => d === '2026-10-20').length]
    await render(phone(approved(model())))
    await settle()
    const folded = reads()
    expect(folded[0]).toBeGreaterThan(0)
    await act(async () => q('morning-toggle')!.click())
    expect(q('morning-steps')).not.toBeNull()
    await settle()
    // The plan's step takes what the folded card read already – no second read of the week's files, nor of yesterday.
    expect(reads()).toEqual(folded)
  })
  it('komputer: bez zmian – rozwinięta, gdy plan niezatwierdzony', async () => {
    await render(createElement(CompactContext.Provider, { value: false }, createElement(MorningPlan, { model: model(), names })))
    expect(open()).toBe('true')
  })
})

describe('check-in na telefonie – jedno pytanie = jeden wiersz (D991)', () => {
  it('wiersz: nazwa bierze resztę (zawija się), „nie / trochę / tak” obok siebie i nie kurczą się; przy braku miejsca schodzą pod nazwę, ale w rzędzie; osiem pytań', async () => {
    await render(createElement(CompactContext.Provider, { value: true }, createElement(MorningPlan, { model: model(null), names })))
    expect(q('checkin')).not.toBeNull()
    // D1068: the phone's card starts with the row too – „Coś jest inaczej ▸” shows the questions.
    expect(q('checkin-name-0')).toBeNull()
    await act(async () => q('checkin-unfold')!.click())
    for (let i = 0; i < 8; i++) {
      const name = q(`checkin-name-${i}`)!
      expect(name.className).toContain('phone:flex-[1_1_9rem]')
      expect(name.className).toContain('phone:min-w-0')
      const row = name.parentElement!
      expect(row.className).toContain('phone:flex-wrap')
      const group = q(`checkin-${i}`)!
      expect(group.parentElement).toBe(row)
      expect(row.className).toContain('phone:[&>[role=radiogroup]]:flex-nowrap')
      expect(row.className).toContain('phone:[&>[role=radiogroup]]:shrink-0')
      expect(group.querySelectorAll('[role=radio]')).toHaveLength(3)
    }
    expect(q('checkin-save')).not.toBeNull()
    expect(q('checkin-skip')).not.toBeNull()
  })
})

describe('„pytania ▸” paska – karta check-inu rozwinięta (D1069)', () => {
  const card = (compact: boolean, m: DayModel) => createElement(CompactContext.Provider, { value: compact }, createElement(MorningPlan, { model: m, names }))
  it('komputer: karta zwinięta (plan zatwierdzony) otwiera się na pytaniach check-inu', async () => {
    await render(card(false, approved(model(null))))
    expect(q('morning-toggle')!.getAttribute('aria-expanded')).toBe('false')
    await act(async () => useUi.setState({ focus: 'checkin' }))
    expect(q('morning-toggle')!.getAttribute('aria-expanded')).toBe('true')
    expect(useUi.getState().checkinUnfolded).toBe(DATE)
    expect(q('checkin-0')).not.toBeNull()
    expect(q('checkin-usual-save')).toBeNull()
  })
  it('telefon: zwinięta przez Ciebie karta otwiera się na pytaniach check-inu', async () => {
    await render(card(true, model(null)))
    await act(async () => q('morning-toggle')!.click())
    expect(q('morning-toggle')!.getAttribute('aria-expanded')).toBe('false')
    await act(async () => useUi.setState({ focus: 'checkin' }))
    expect(q('morning-toggle')!.getAttribute('aria-expanded')).toBe('true')
    expect(q('checkin-0')).not.toBeNull()
  })
})
