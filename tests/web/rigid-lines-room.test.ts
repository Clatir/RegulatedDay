// @vitest-environment jsdom
/**
 * T3383: the line „Regeneracja po „X” (N min) · Wstaw” says the nearest proposal „Wstaw” has room for – a nearer one without room (`insertedBuffer`
 * null) is passed over, not the line hidden.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { dayContextOf, type PlanInputs } from '@shared/engine/context'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import type { SettingsChange } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { RigidLines } from '@renderer/features/today/RigidLines'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { block, lm, Scenario } from '../unit/engine/dsl'

// The block „early” has no room for its regeneration now (as when the day today runs otherwise than its plan); the real count for the rest.
vi.mock('@shared/engine/context', async (orig) => {
  const real = await orig<typeof import('@shared/engine/context')>()
  return { ...real, insertedBuffer: vi.fn((...a: Parameters<typeof real.insertedBuffer>) => (a[3] === 'early' ? null : real.insertedBuffer(...a))) }
})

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

const SAT = '2026-10-31'
const ON: SettingsChange = { id: 'dek', from: '2026-10-01', at: null, made: 1, patch: { decompress: { on: true } } }
const heavy = (id: string, at: string, name: string): PlanBlock => ({ ...block({ id, cat: 'inne', at, min: 90, origin: 'user' }), name, costs: { head: 0, emotions: 18, senses: 0, body: 0 } })

describe('T3383: najbliższa propozycja z miejscem', () => {
  it('najbliższa bez miejsca, późniejsza z miejscem – linia mówi o późniejszej', () => {
    const plan = [heavy('early', '09:00', 'Rano'), heavy('late', '13:00', 'Popołudnie')]
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan })
    useData.setState({ rd: { ...rdFrom({}), settings: [ON] } })
    const inputs: PlanInputs = { changes: [ON], templates: [], lectures: [], series: [], routines: [] }
    const file = dayFileFrom({ schema: 1, date: SAT, dayType: 'weekend', blocks: plan }, SAT)
    const at = placeLogical(SAT, lm('08:00'))
    const ctx = dayContextOf(inputs, { date: SAT, events: s.events.filter((e) => e.t <= at), dayFile: file, nextFile: null }, marketDay, at)
    const state = computeDay(ctx)
    const m = { date: SAT, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }), data: { dayFile: file }, dayFile: file } as unknown as DayModel
    act(() => root.render(createElement(RigidLines, { model: m, seen: null, isToday: false, ahead: true, nameOf: (b: PlanBlock) => b.name ?? b.id })))
    const line = document.querySelector<HTMLElement>('[data-testid="buffer-proposal"]')
    expect(line?.getAttribute('data-source')).toBe('late')
    expect(line?.textContent).toContain('Regeneracja po „Popołudnie”')
  })
})
