// @vitest-environment jsdom
/**
 * „Wstałeś później?” (D488; D708, D701 – przegląd całości 1.42.0): blok pracy, który opóźnienie stawia na pierwszym stałym, zostaje obok
 * niego – propozycja mówi to w jego linii („· nakłada się na stały (08:30)”), nic nie przycina. Od D1113 jedno pytanie: karta od razu mówi, co zrobi
 * „Zastosuj”, a po nim jest jedno „Cofnij”.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, LateWakeResult, RdApi } from '@shared/api'
import { computeDay } from '@shared/engine/day'
import { detectLateWake, type LateWake } from '@shared/engine/lateWake'
import type { LateWakeUndo } from '@shared/engine/lateWakeApply'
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

describe('„Wstałeś później?” – pytanie z propozycją (D1113)', () => {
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
    // One step: the question, what „Zastosuj” would do and the two answers are there at once.
    const card = document.querySelector('[data-testid="late-wake"]')!
    expect(card.textContent).toContain('Wstałeś później?')
    expect([...card.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Zastosuj', 'Nie'])
    const items = [...document.querySelectorAll('[data-testid="late-wake"] li')].map((x) => x.textContent)
    expect(items.find((t) => t?.includes('08:15'))).toMatch(/07:30 → 08:15 · nakłada się na stały \(08:30\)$/)
  })
})

describe('„Zastosuj” i jego „Cofnij” (D1113; D949, T5224)', () => {
  // A start the app made while you slept (D490): „Zastosuj” takes it back with the rest, in the main process.
  const ru = block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 45 })
  const lw: LateWake = { first: ru, plannedMin: lm('06:00'), movedMin: lm('06:45'), wakeMin: lm('06:00'), delayMin: 45, waitUntilMin: null, shifts: [{ block: ru, toStartMin: lm('06:45'), undo: 'auto-1' }], shortens: [], parks: [], passed: [] }
  const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
  const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: [], routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView
  /** The day as the window counted it (the model): a new read of the day – a new `data`. */
  const modelOf = () => ({ date: DATE, data: { date: DATE, dayFile: null }, dayFile: null }) as unknown as DayModel
  const change = { day: DATE, fields: [], blocks: ['ru'], written: ['u1'], parks: [] } as LateWakeUndo

  async function card(o: { lw?: LateWake; undo?: RdApi['undoLateWake'] } = {}) {
    let done = false
    const rd: Partial<RdApi> = {
      lateWake: vi.fn(async (): Promise<LateWakeResult> => {
        if (done) return { ok: false, why: 'plan poranka zmienił się w międzyczasie', confirm: null, code: 'gone', text: '', undo: null }
        done = true
        return { ok: true, why: null, confirm: null, text: 'Przesunięto 1 blok o 45 min', undo: change }
      }),
      undoLateWake: vi.fn(o.undo ?? (async () => ({ ok: true, why: null, confirm: null }))),
      dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, null])),
      edit: vi.fn(async (entries: EditEntry[]) => entries.map(() => ({ status: 'applied' as const }))),
      dataView: async () => view()
    }
    ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
    useData.setState({ view: view(), rd: rdFrom({}) })
    const show = (model: DayModel) => act(async () => root.render(createElement(LateWakeCard, { model, lw: o.lw ?? lw, names })))
    await show(modelOf())
    return { rd, show }
  }
  const click = (id: string) => act(async () => void document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.click())
  const apply = () => click('late-wake-apply')
  const toasts = () => useUi.getState().toasts.map((t) => ({ kind: t.kind, text: t.text }))
  const undo = () => act(async () => void useUi.getState().toasts.find((t) => t.action?.label === 'Cofnij')!.action!.run())

  it('jeden klik robi dokładnie to, co karta wypisała; dymek mówi co, z jednym „Cofnij”', async () => {
    const { rd } = await card()
    await apply()
    expect(rd.lateWake).toHaveBeenCalledExactlyOnceWith(DATE, { byMin: 45, moves: [{ id: 'ru', from: lm('06:00'), to: lm('06:45') }], shortens: [], parks: [] })
    expect(rd.edit).not.toHaveBeenCalled()
    expect(toasts().map((t) => t.text)).toEqual(['Przesunięto 1 blok o 45 min'])
    await undo()
    expect(rd.undoLateWake).toHaveBeenCalledExactlyOnceWith(change)
    expect(toasts().filter((t) => t.kind === 'error')).toEqual([])
  })

  it('„Cofnij”, którego nie dało się teraz zapisać, zostaje z ponowieniem; odmowa na stałe – tylko powód', async () => {
    let n = 0
    const { rd } = await card({ undo: async () => (++n === 1 ? { ok: false, why: 'dysk zajęty', confirm: null } : { ok: false, why: 'przesunięty blok zmienił się od tamtej pory', confirm: null, code: 'clickGone' }) })
    await apply()
    await undo()
    const again = useUi.getState().toasts.find((t) => t.text === 'Nie cofnięto: dysk zajęty')!
    expect(again.action?.label).toBe('Cofnij')
    await act(async () => void again.action!.run())
    expect(rd.undoLateWake).toHaveBeenCalledTimes(2)
    expect(useUi.getState().toasts.find((t) => t.text === 'Nie cofnięto: przesunięty blok zmienił się od tamtej pory')!.action).toBeUndefined()
  })

  it('„Nie” zapisuje tylko odpowiedź; gdy reszta mieści się bez zmian – samo „OK”', async () => {
    const { rd } = await card({ lw: { ...lw, shifts: [] } })
    expect(document.querySelector('[data-testid="late-wake-apply"]')).toBeNull()
    const ok = document.querySelector('[data-testid="late-wake-no"]')!
    expect(ok.textContent).toBe('OK')
    await click('late-wake-no')
    expect(rd.edit).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(vi.mocked(rd.edit!).mock.calls[0]![0])).toContain('"no"')
    expect(rd.lateWake).not.toHaveBeenCalled()
  })

  it('zapisane, model dnia jeszcze stary (karta stoi): drugi klik nic nie robi i nic nie mówi; nowy model – przycisk znowu czynny', async () => {
    const { rd, show } = await card()
    await apply()
    expect(rd.lateWake).toHaveBeenCalledTimes(1)
    await apply()
    expect(rd.lateWake).toHaveBeenCalledTimes(1)
    expect(toasts().filter((t) => t.kind === 'error')).toEqual([])
    // The day read again (here: still with the card – nothing hides it for good).
    await show(modelOf())
    expect(document.querySelector<HTMLButtonElement>('[data-testid="late-wake-apply"]')!.disabled).toBe(false)
  })

  it('nowy model nie przychodzi: przycisk znowu czynny po 5 s (D72); odmowa mówi powód', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { rd } = await card()
    await apply()
    await act(async () => void vi.advanceTimersByTime(4900))
    await apply()
    expect(rd.lateWake).toHaveBeenCalledTimes(1)
    await act(async () => void vi.advanceTimersByTime(100))
    await apply()
    expect(rd.lateWake).toHaveBeenCalledTimes(2)
    expect(toasts().filter((t) => t.kind === 'error')).toEqual([{ kind: 'error', text: 'Nie przesunięto poranka: plan poranka zmienił się w międzyczasie' }])
  })
})
