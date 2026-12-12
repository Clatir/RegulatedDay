// @vitest-environment jsdom
/**
 * Pas „Teraz” nad osią „Dziś” (D1030, T5720–T5723): „Teraz” (blok z przodu, „zostało N min” / „N min ponad plan”; nic nie trwa – następny kafelek),
 * „Do końca pracy” (`course.workEnd`, „—” bez końca pracy przed sobą – T5692), „Najniższa prognoza” („Bodźce 15 o 17:30”, ochra na rezerwie albo
 * niżej; bez energii – bez tej komórki).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { dayCourse } from '@shared/engine/dayCourse'
import { computeEnergy } from '@shared/engine/energy'
import type { Costs } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { dayAxis } from '@renderer/features/plan/dayItems'
import { leftText, NowStrip, nowStripOf, type NowStripView } from '@renderer/features/today/NowStrip'
import type { DayModel } from '@renderer/store/day'
import { block, lm, Scenario } from '../unit/engine/dsl'

const DATE = '2026-12-11'
const FULL: Record<'head' | 'emotions' | 'senses' | 'body', [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const own = (b: PlanBlock, costs: Costs): PlanBlock => ({ ...b, costs })
const PLAN = [
  own(block({ id: 'raport', cat: 'inne', at: '09:00', min: 180, origin: 'user' }), { head: 30, emotions: 5, senses: 20, body: 0 }),
  own(block({ id: 'przeglad', cat: 'inne', at: '13:30', min: 90, origin: 'user' }), { head: 14, emotions: 0, senses: 10, body: 1 }),
  own(block({ id: 'sesja', cat: 'inne', at: '15:30', min: 120, fixed: true, origin: 'user' }), { head: 10, emotions: 4, senses: 55, body: 0 })
]

function strip(time: string, o: { running?: boolean; energy?: boolean } = {}) {
  let s = new Scenario({ date: DATE, plan: PLAN, wake: '07:00', settings: { transitionBufferMin: 0 } }).checkin('08:20', FULL).ran('raport', '09:00', '12:00')
  if (o.running !== false) s = s.start('przeglad', '13:30')
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  const model = { date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: o.energy !== false }) } as unknown as DayModel
  const axis = dayAxis(model, { rd: rdFrom({}), settings: s.settings, routines: [], requests: [] }, t, DATE)
  const course = o.energy === false ? null : dayCourse({ day: model, track: axis.energy, now: t, today: DATE })
  return { axis, course, view: nowStripOf(model, axis.items, axis.markers.find((m) => m.now)!.at, course, () => 'poza planem') }
}

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})
function show(view: NowStripView): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(NowStrip, { view })))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const text = (id: string) => (q(id)!.textContent ?? '').replace(/ /g, ' ').replace(/⁠/g, '')

describe('pas „Teraz”', () => {
  it('blok z przodu – nazwa kafelka i „zostało 40 min”; do końca pracy – z `dayCourse`; najniższa prognoza w ochrze', () => {
    const { axis, course, view } = strip('14:20')
    show(view)
    expect(text('now-strip-block')).toBe(axis.items.find((i) => i.id === 'przeglad')!.title)
    expect(text('now-strip-left')).toBe('zostało 40 min')
    expect(course!.workEnd).toEqual({ at: lm('17:30'), leftMin: 190 })
    expect(text('now-strip-work')).toBe('3 h 10 min')
    expect(text('now-strip-lowest')).toBe(`Bodźce ${course!.lowest!.value} o 17:30`)
    expect(q('now-strip-lowest')!.dataset.low).toBe('true')
    expect(q('now-strip-lowest')!.className).toContain('text-warn')
  })

  it('bez końca pracy przed sobą – „—” (T5692); blok ponad plan – „N min ponad plan”', () => {
    const { course, view } = strip('18:00')
    expect(course!.workEnd).toBeNull()
    expect(view.workLeftMin).toBeNull()
    show(view)
    expect(text('now-strip-work')).toBe('—')
    expect(text('now-strip-left')).toBe('3 h ponad plan')
  })

  it('nic nie trwa – „nic nie trwa” i następny kafelek od teraz', () => {
    const { axis, view } = strip('12:20', { running: false })
    expect(view.now).toBeNull()
    show(view)
    expect(text('now-strip-block')).toBe('nic nie trwa')
    expect(text('now-strip-next')).toBe(`dalej 13:30 · ${axis.items.find((i) => i.id === 'przeglad')!.title}`)
  })

  it('bez energii – dwie komórki, koniec pracy z dnia', () => {
    const { view } = strip('14:20', { energy: false })
    expect(view).toMatchObject({ energy: false, lowest: null, workLeftMin: 190 })
    show(view)
    expect(q('now-strip-lowest')).toBeNull()
    expect(text('now-strip-work')).toBe('3 h 10 min')
  })

  it('`leftText`', () => {
    expect(leftText(0)).toBe('zostało 0 min')
    expect(leftText(-15)).toBe('15 min ponad plan')
  })
})
