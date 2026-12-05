// @vitest-environment jsdom
/**
 * „Wstałeś później? Tak” (D488; D708, D701 – przegląd całości 1.42.0): blok pracy, który opóźnienie stawia na pierwszym stałym, zostaje obok
 * niego – propozycja mówi to w jego linii („· nakłada się na stały (08:30)”), nic nie przycina.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RdApi, TimerResult } from '@shared/api'
import { computeDay } from '@shared/engine/day'
import { detectLateWake, type LateWake } from '@shared/engine/lateWake'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { LateWakeCard } from '@renderer/features/today/LateWakeCard'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { useUi } from '@renderer/store/ui'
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
  vi.useRealTimers()
  act(() => root.unmount())
  host.remove()
  useUi.setState({ toasts: [] })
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

describe('„Zastosuj” – drugie kliknięcie, zanim przyjdzie nowy model dnia (D949, T5224)', () => {
  // A start the app made while you slept (D490): „Zastosuj” takes it back first – a second „undo” of it is refused by the main process.
  const ru = block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 45 })
  const lw: LateWake = { first: ru, plannedMin: lm('06:00'), movedMin: lm('06:45'), wakeMin: lm('06:00'), delayMin: 45, waitUntilMin: null, shifts: [{ block: ru, toStartMin: lm('06:45'), undo: 'auto-1' }], shortens: [], parks: [], passed: [] }
  const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
  const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: [], routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView
  /** The day as the window counted it (the model): a new read of the day – a new `data`. */
  const modelOf = () => ({ date: DATE, data: { date: DATE, dayFile: null }, dayFile: null }) as unknown as DayModel

  async function card() {
    let undone = false
    const rd: Partial<RdApi> = {
      timer: vi.fn(async (): Promise<TimerResult> => {
        if (undone) return { ok: false, why: 'tego działania nie ma już na liście', confirm: null }
        undone = true
        return { ok: true, why: null, confirm: null }
      }),
      dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, null])),
      edit: vi.fn(async (entries: EditEntry[]) => entries.map(() => ({ status: 'applied' as const }))),
      dataView: async () => view()
    }
    ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
    useData.setState({ view: view(), rd: rdFrom({}) })
    const show = (model: DayModel) => act(async () => root.render(createElement(LateWakeCard, { model, lw, names })))
    await show(modelOf())
    await act(async () => document.querySelector<HTMLElement>('[data-testid="late-wake-yes"]')!.click())
    return { rd, show }
  }
  const apply = () => act(async () => void document.querySelector<HTMLElement>('[data-testid="late-wake-apply"]')!.click())
  const toasts = () => useUi.getState().toasts.map((t) => ({ kind: t.kind, text: t.text }))

  it('zapisane, model dnia jeszcze stary (karta stoi): drugi klik nic nie cofa i nic nie mówi; nowy model – przycisk znowu czynny', async () => {
    const { rd, show } = await card()
    await apply()
    expect(rd.timer).toHaveBeenCalledTimes(1)
    expect(rd.edit).toHaveBeenCalledTimes(1)
    await apply()
    expect(rd.timer).toHaveBeenCalledTimes(1)
    expect(rd.edit).toHaveBeenCalledTimes(1)
    expect(toasts()).toEqual([])
    // The day read again (here: still with the card – nothing hides it for good).
    await show(modelOf())
    expect(document.querySelector<HTMLButtonElement>('[data-testid="late-wake-apply"]')!.disabled).toBe(false)
  })

  it('nowy model nie przychodzi: przycisk znowu czynny po 5 s (D72); treść dymka odmowy bez zmian', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { rd } = await card()
    await apply()
    await act(async () => void vi.advanceTimersByTime(4900))
    await apply()
    expect(rd.timer).toHaveBeenCalledTimes(1)
    await act(async () => void vi.advanceTimersByTime(100))
    await apply()
    expect(rd.timer).toHaveBeenCalledTimes(2)
    expect(toasts()).toEqual([{ kind: 'error', text: 'Nie cofnięto startu: Rutyny i opieka nad zwierzętami – tego działania nie ma już na liście' }])
  })
})
