// @vitest-environment jsdom
/**
 * „Zakończ o…” (D700, D706) in the window: the panel of a running block of today (in front or behind) and the menu of its tile have a field of an hour
 * from the block's start to now (first: the planned end, at most now); the block ends there (the timer's `finishAt` – never the bar), the line of „Dziś”
 * says „Zakończono o HH:MM · Cofnij” (its „Cofnij” – `undoFinishAt`); an hour outside the range – the field says from when to when.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi, TimerIn, TimerResult } from '@shared/api'
import { END_AT_LABEL, endAtLineText, endAtWritten, parseEndAt } from '@shared/blockEnd'
import { SKIPPED_HOUR } from '@shared/format'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import type { PlanBlock } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { BlockNowActions, blockNowOf, endBlockAt } from '@renderer/features/today/blockNow'
import { blockMenu, type MenuCtx } from '@renderer/features/plan/groupMenu'
import type { DayModel } from '@renderer/store/day'
import { UndoNotDone, useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { block, lm, Scenario } from '../unit/engine/dsl'

const DATE = '2026-11-30'
const plan: PlanBlock[] = [
  { ...block({ id: 'b', cat: 'inne', at: '10:00', min: 30 }), origin: 'user' },
  { ...block({ id: 'c', cat: 'inne', at: '13:00', min: 60 }), origin: 'user' }
]

function model(now: string, o: { behind?: string } = {}): DayModel {
  const s = new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
  s.start('b', '10:00')
  if (o.behind) s.start('c', o.behind, { bg: true })
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  return { date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel
}

let root: Root | null = null
let host: HTMLElement | null = null
const timer = vi.fn(async (_req: TimerIn): Promise<TimerResult> => ({ ok: true, why: null, confirm: null }))
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  timer.mockClear()
  ;(window as unknown as { rd: Partial<RdApi> }).rd = { timer } as unknown as Partial<RdApi>
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(placeLogical(DATE, lm('10:40'))))
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  vi.useRealTimers()
})
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
function type(el: HTMLInputElement, text: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  set.call(el, text)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('„Zakończ o…” – pole godziny (D700)', () => {
  it('od startu bloku do teraz; najpierw planowany koniec (najwyżej teraz); poza zakresem – od kiedy do kiedy', () => {
    const now = blockNowOf(model('10:40', { behind: '10:10' }), DATE)
    expect(now.endAt.get('b')).toEqual({ from: lm('10:00'), to: lm('10:40'), initial: lm('10:30'), cap: null, gaps: [] })
    // A block behind (D675) too; its planned end after now – now.
    expect(now.endAt.get('c')).toEqual({ from: lm('10:10'), to: lm('10:40'), initial: lm('10:40'), cap: null, gaps: [] })
    const range = now.endAt.get('b')!
    expect(parseEndAt('10:15', range)).toEqual({ ok: true, value: lm('10:15') })
    expect(parseEndAt('1015', range)).toEqual({ ok: true, value: lm('10:15') })
    expect(parseEndAt('9:59', range)).toEqual({ ok: false, message: 'Wpisz godzinę od 10:00 do 10:40.' })
    expect(parseEndAt('10:41', range)).toEqual({ ok: false, message: 'Wpisz godzinę od 10:00 do 10:40.' })
    expect(parseEndAt('jutro', range).ok).toBe(false)
    expect(endAtLineText(lm('10:15'))).toBe('Zakończono o 10:15')
  })

  it('CZ-3: godzina, której zegar dnia nie ma (27.03.2027, 2:00–2:59) – odmowa słowami pól godziny, nie cichy koniec o 3:00', () => {
    const night = { from: 1500, to: 1650 }
    expect(parseEndAt('2:30', night, '2027-03-27')).toEqual({ ok: false, message: SKIPPED_HOUR })
    expect(parseEndAt('3:00', night, '2027-03-27')).toEqual({ ok: true, value: 1620 })
    expect(parseEndAt('1:59', night, '2027-03-27')).toEqual({ ok: true, value: 1559 })
    // The autumn's doubled hour is there (its first occurrence); out of the range – the range's words first.
    expect(parseEndAt('2:30', night, '2026-10-24')).toEqual({ ok: true, value: 1590 })
    expect(parseEndAt('0:30', night, '2027-03-27')).toEqual({ ok: false, message: 'Wpisz godzinę od 01:00 do 03:30.' })
  })

  it('panel: „Zakończ o…” – pole, Enter – koniec o tej godzinie, linia „Zakończono o 10:15 · Cofnij”, „Cofnij” – blok biegnie dalej', async () => {
    const now = blockNowOf(model('10:40'), DATE)
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(BlockNowActions, { now, id: 'b', name: 'Pisanie', date: DATE })))
    expect(q('block-end-at')!.textContent).toBe(END_AT_LABEL)
    await act(async () => void q('block-end-at')!.click())
    const field = q('block-end-at-field') as HTMLInputElement
    expect(field.value).toBe('10:30')
    await act(async () => type(field, '9:30'))
    await act(async () => void q('block-end-at-ok')!.click())
    expect(q('block-end-at-why')!.textContent).toBe('Wpisz godzinę od 10:00 do 10:40.')
    expect(timer).not.toHaveBeenCalled()
    await act(async () => type(q('block-end-at-field') as HTMLInputElement, '10:15'))
    await act(async () => void q('block-end-at-ok')!.click())
    expect(timer).toHaveBeenCalledWith({ a: 'finishAt', block: 'b', day: DATE, to: placeLogical(DATE, lm('10:15')) })
    const line = useGroupLine.getState().lines.today!
    expect(line.text).toBe('Zakończono o 10:15')
    expect(q('block-end-at-form')).toBeNull()
    await act(async () => void (await line.undo()))
    expect(timer).toHaveBeenLastCalledWith({ a: 'undoFinishAt', block: 'b', day: DATE })
  })

  it('„Cofnij” odmówione: na dobre (`clickGone`) – linia schodzi ze słowami; bez kodu (log nieczytelny teraz) – zostaje do kolejnej próby', async () => {
    expect(await endBlockAt(DATE, 'b', lm('10:15'))).toBe(true)
    const line = useGroupLine.getState().lines.today!
    timer.mockResolvedValueOnce({ ok: false, why: 'log dnia jest chwilowo nieczytelny', confirm: null })
    await expect((async () => line.undo())()).rejects.toBeInstanceOf(UndoNotDone)
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual(['Nie cofnięto: log dnia jest chwilowo nieczytelny'])
    timer.mockResolvedValueOnce({ ok: false, why: 'tego już nie cofniesz', confirm: null, code: 'clickGone' })
    expect(await line.undo()).toBe('Nie cofnięto: tego już nie cofniesz')
  })

  it('linia mówi koniec zapisany: w pauzie – jej początek, stały – najwyżej planowany koniec (przegląd r1)', async () => {
    const s = new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
    s.start('b', '10:00').pause('b', '10:10').resume('b', '10:20')
    const ctx = s.contextAt(s.at('10:40'))
    const state = computeDay(ctx)
    const m = { date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel
    const range = blockNowOf(m, DATE).endAt.get('b')!
    expect(range.gaps).toEqual([{ from: lm('10:10'), to: lm('10:20') }])
    expect(endAtWritten(range, lm('10:15'))).toBe(lm('10:10'))
    expect(endAtWritten(range, lm('10:25'))).toBe(lm('10:25'))
    expect(endAtWritten({ cap: lm('11:00'), gaps: [] }, lm('11:20'))).toBe(lm('11:00'))
    await endBlockAt(DATE, 'b', lm('10:15'), range)
    expect(useGroupLine.getState().lines.today!.text).toBe('Zakończono o 10:10')
  })

  it('menu kafelka: „Zakończ o…” biegnącego (jeden zaznaczony) – pole w podmenu; zła godzina – powód, dobra – zakończenie', () => {
    const now = blockNowOf(model('10:40'), DATE)
    const ctx = { groups: [], variantsOf: () => [], kindOf: () => undefined, routines: [], now: { running: new Map([['b', 'Pisanie']]), past: new Set<string>(), endAt: now.endAt } } as unknown as MenuCtx
    const finishAt = vi.fn((_id: string, text: string) => (text === '9:00' ? 'Wpisz godzinę od 10:00 do 10:40.' : undefined))
    const one = [{ id: 'b', categoryId: 'inne', variantId: null, routine: null, costs: null, state: 'begun' as const, movable: false }]
    const entries = blockMenu(one, ctx, { action: () => undefined, cost: () => undefined, moveTo: () => undefined, finish: () => undefined, finishAt })
    const item = entries.find((e) => 'testId' in e && e.testId === 'block-menu-end-at') as { label: string; submenu: Array<{ kind: string; initial: string; onSubmit: (t: string) => string | void }> }
    expect(item.label).toBe('Zakończ o…')
    const field = item.submenu[0]!
    expect(field).toMatchObject({ kind: 'field', initial: '10:30' })
    expect(field.onSubmit('9:00')).toBe('Wpisz godzinę od 10:00 do 10:40.')
    expect(field.onSubmit('10:15')).toBeUndefined()
    expect(finishAt).toHaveBeenLastCalledWith('b', '10:15')
    // Two selected – none (a tile alone).
    const two = blockMenu([...one, { ...one[0]!, id: 'c' }], ctx, { action: () => undefined, cost: () => undefined, moveTo: () => undefined, finishAt })
    expect(two.some((e) => 'testId' in e && e.testId === 'block-menu-end-at')).toBe(false)
  })
})
