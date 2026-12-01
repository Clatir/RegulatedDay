// @vitest-environment jsdom
/**
 * „Wstałeś później? Tak” (D488; D708, D701 – przegląd całości 1.42.0): blok pracy, który opóźnienie stawia na pierwszym stałym, zostaje obok
 * niego – propozycja mówi to w jego linii („· nakłada się na stały (08:30)”), nic nie przycina.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { detectLateWake } from '@shared/engine/lateWake'
import { rdFrom } from '@shared/model/rd'
import { LateWakeCard } from '@renderer/features/today/LateWakeCard'
import type { DayModel } from '@renderer/store/day'
import { block, lm, Scenario } from '../unit/engine/dsl'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let host: HTMLDivElement
let root: Root
beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const DATE = '2026-10-28'

describe('„Wstałeś później?” – propozycja po „Tak”', () => {
  it('opóźnienie 45 min, „Analiza” 07:30 → 08:15 na stałym 08:30: „· nakłada się na stały (08:30)” w jej linii', async () => {
    const plan = [
      block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 45 }),
      block({ id: 'an', cat: 'analiza', at: '07:30', min: 60 }),
      block({ id: 'f', cat: 'zajecia-zdalne', at: '08:30', min: 60, fixed: true })
    ]
    const s = new Scenario({ date: DATE, plan, settings: { transitionBufferMin: 0 } })
    const ctx = s.contextAt(s.at('07:00'), { plan: plan.map((b) => (b.id === 'ru' ? { ...b, startMin: lm('06:45') } : b)) })
    const state = computeDay(ctx)
    const lw = detectLateWake(ctx, state, null)!
    const model = { date: DATE, ctx, state, data: { dayFile: null }, dayFile: null } as unknown as DayModel
    const names = { rd: rdFrom({}), settings: s.settings, routines: [], requests: [] }
    await act(async () => root.render(createElement(LateWakeCard, { model, lw, names })))
    await act(async () => document.querySelector<HTMLElement>('[data-testid="late-wake-yes"]')!.click())
    const items = [...document.querySelectorAll('[data-testid="late-wake"] li')].map((x) => x.textContent)
    expect(items.find((t) => t?.includes('08:15'))).toMatch(/07:30 → 08:15 · nakłada się na stały \(08:30\)$/)
  })
})
