// @vitest-environment jsdom
/**
 * D879 (X-9, T4608): the morning plan on the phone starts folded – „Plan poranny do zatwierdzenia ▸” (with a list – „· 5”, D1108); a tap opens it; its header on a computer keeps „▾”.
 * D888 (T4618): folded unless a check-in or a question of the plan waits – then it opens by itself (also when the question comes later), never against a fold of yours.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CompactContext } from '@renderer/components/compact'
import { sessionQuestions } from '@shared/engine/morning'
import { MorningHeader } from '@renderer/features/today/MorningPlan'
import { installEscape } from '@renderer/lib/escape'
import type { DayModel } from '@renderer/store/day'
import { useUi } from '@renderer/store/ui'
import { block as dslBlock, Scenario } from '../unit/engine/dsl'
import { chosen, morningCard, morningModel, morningNames, stubMorning } from './morningCard'

vi.mock('@shared/engine/morning', async (orig) => ({ ...(await orig<typeof import('@shared/engine/morning')>()), sessionQuestions: vi.fn(() => []) }))

const DATE = '2026-10-21'
let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
  Element.prototype.scrollIntoView ??= () => undefined
})
beforeEach(() => {
  vi.mocked(sessionQuestions).mockReturnValue([])
  stubMorning(DATE)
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
  return morningModel(s, date, '07:00', { checkinAt })
}
/** The plan approved by you (not by the first work block). */
function approved(m: DayModel): DayModel {
  return { ...m, state: { ...m.state, boundary: { ...m.state.boundary, approved: 9 * 60, auto: false } } } as DayModel
}

describe('plan poranny na telefonie (D879)', () => {
  it('zaczyna zwinięty: nagłówek „Plan poranny do zatwierdzenia ▸” z „Zatwierdź” obok, bez treści; dotknięcie rozwija', async () => {
    await render(morningCard(model(), { compact: true }))
    const toggle = q('morning-toggle')!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(toggle.textContent).toBe('Plan porannydo zatwierdzenia▸')
    expect(q('morning-steps')).toBeNull()
    // D1081's words of the folded card: what „Zatwierdź” beside the name writes.
    expect(q('morning-plan-head')!.contains(q('morning-approve'))).toBe(true)
    await act(async () => toggle.click())
    expect(q('morning-toggle')!.getAttribute('aria-expanded')).toBe('true')
    expect(q('morning-toggle')!.textContent).toContain('▴')
    // Open – one „Zatwierdź”, at the end of the list.
    expect(document.querySelectorAll('[data-testid="morning-approve"]')).toHaveLength(1)
    expect(q('morning-foot')!.contains(q('morning-approve'))).toBe(true)
  })
  it('nagłówek z listą: liczba spraw sama („· 3”), dla czytnika – całe słowa', async () => {
    await render(createElement(CompactContext.Provider, { value: true }, createElement(MorningHeader, { model: model(), rows: 3, open: true, onToggle: () => undefined, busy: [false, async (f) => f()], approve: null })))
    expect(q('morning-state')!.textContent).toBe('· 3')
    expect(q('morning-state')!.getAttribute('aria-label')).toBe('do decyzji 3')
  })
  it('nagłówek na komputerze: zwinięty „▾”', async () => {
    await render(createElement(MorningHeader, { model: model(), rows: 0, open: false, onToggle: () => undefined, busy: [false, async (f) => f()], approve: null }))
    expect(q('morning-toggle')!.textContent).toContain('▾')
  })
})

describe('plan poranny na telefonie – czeka pytanie (D888)', () => {
  const phone = (m: DayModel, goals = false) => morningCard(m, { compact: true, names: morningNames(m.date, { goals }) })
  const open = () => q('morning-toggle')!.getAttribute('aria-expanded')
  it('czeka check-in: karta sama się rozwija i pokazuje jego wiersz', async () => {
    await render(phone(model(null)))
    expect(open()).toBe('true')
    expect(q('morning-steps')!.contains(q('checkin'))).toBe(true)
    expect(q('morning-state')!.textContent).toBe('· 1')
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
  it('zwinięta przy czekającym pytaniu: jeden wiersz (D978) bez „Zatwierdź” – ono stoi w liście, obok słów, co zapisze (D1108); komputer ma słowa pod zwiniętym nagłówkiem', async () => {
    await render(phone(model(null)))
    expect(q('morning-foot')!.contains(q('morning-approve'))).toBe(true)
    expect(q('morning-words')!.textContent).toContain('check-in jak zwykle')
    await act(async () => q('morning-toggle')!.click())
    expect(open()).toBe('false')
    expect(q('morning-approve')).toBeNull()
    expect(q('morning-words')).toBeNull()
    await act(async () => root!.unmount())
    await render(morningCard(model(null), { compact: false, names: morningNames(DATE, { goals: false }) }))
    if (open() === 'true') await act(async () => q('morning-toggle')!.click())
    expect(q('morning-plan-head')!.contains(q('morning-approve'))).toBe(true)
    expect(q('morning-words')!.textContent).toContain('check-in jak zwykle')
  })
  it('zwinięta bez pytania do Ciebie (terminy, cele): „Zatwierdź” w nagłówku, jego słowa w podpowiedzi – wiersz zostaje jeden', async () => {
    await render(phone(model(), true))
    expect(open()).toBe('false')
    expect(q('morning-plan-head')!.contains(q('morning-approve'))).toBe(true)
    expect(q('morning-approve')!.title).toContain('cele nie teraz')
    expect(q('morning-words')).toBeNull()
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
  it('same „Cele” (i terminy) nie rozwijają karty – czekają zwinięte, z liczbą w nagłówku; rozwinięte stoją pod check-inem, ze zwiniętymi polami', async () => {
    await render(phone(model(), true))
    expect(open()).toBe('false')
    expect(q('morning-state')!.textContent).toBe('· 1')
    act(() => root!.unmount())
    await render(phone(model(null), true))
    expect([...document.querySelectorAll<HTMLElement>('[data-morning-row]')].map((r) => r.dataset.morningRow)).toEqual(['checkin', 'goals'])
    expect(q('goals-step')).toBeNull()
  })
  it('rozwinięta: pytania planu i wczorajszy dzień czytane raz – nie drugi raz dla kroku planu (przegląd TELN3)', async () => {
    const { rd } = stubMorning(DATE)
    const files = vi.fn(rd.dayFiles!)
    const days = vi.fn(rd.dayData!)
    Object.assign(window.rd, { dayFiles: files, dayData: days })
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
    await render(morningCard(model()))
    expect(open()).toBe('true')
  })
})

describe('check-in na telefonie – jedno pytanie = jeden wiersz (D991)', () => {
  it('wiersz: nazwa bierze resztę (zawija się), „nie / trochę / tak” obok siebie i nie kurczą się; przy braku miejsca schodzą pod nazwę, ale w rzędzie; osiem pytań', async () => {
    await render(morningCard(model(null), { compact: true }))
    expect(q('checkin')).not.toBeNull()
    // D1068, D1108: the phone's list has the row too – „pytania ▸” shows the questions.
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
    // They go with „Zatwierdź” – no „Zapisz” of their own.
    expect(q('checkin-save')).toBeNull()
    expect(q('checkin-skip')).not.toBeNull()
  })
})

describe('„pytania ▸” paska – karta check-inu rozwinięta (D1069)', () => {
  const card = (compact: boolean, m: DayModel) => morningCard(m, { compact })
  it('komputer: karta zwinięta (plan zatwierdzony) otwiera się na pytaniach check-inu', async () => {
    await render(card(false, approved(model(null))))
    expect(q('morning-toggle')!.getAttribute('aria-expanded')).toBe('false')
    await act(async () => useUi.setState({ focus: 'checkin' }))
    expect(q('morning-toggle')!.getAttribute('aria-expanded')).toBe('true')
    expect(chosen(DATE)).toEqual({ checkin: 'ask' })
    expect(q('checkin-0')).not.toBeNull()
    expect(q('checkin-unfold')!.getAttribute('aria-pressed')).toBe('true')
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
