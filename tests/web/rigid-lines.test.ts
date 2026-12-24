// @vitest-environment jsdom
/**
 * D708 in „Dziś”: the lines above the axis – „Nachodzi na „X” · Przesuń resztę o N min” (a block running into the next one, today) and „Bufor po „X” ·
 * Wstaw” (a buffer of decompression proposed – never laid by itself, today and later). Nothing on the day moves without a click.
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
import { CompactContext } from '@renderer/components/compact'
import { RigidLines } from '@renderer/features/today/RigidLines'
import * as groupRun from '@renderer/features/plan/groupRun'
import { useData } from '@renderer/store/data'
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

const SAT = '2026-10-31'
const ON: SettingsChange = { id: 'dek', from: '2026-10-01', at: null, made: 1, patch: { decompress: { on: true } } }
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const flex = (id: string, at: string, min: number, name: string): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), name })

/** The day of `plan` (its file) as the window counts it at `now`, with the log of `s`. */
function model(plan: PlanBlock[], now: string, s: Scenario): DayModel {
  const inputs: PlanInputs = { changes: [ON], templates: [], lectures: [], series: [], routines: [] }
  const file = dayFileFrom({ schema: 1, date: SAT, dayType: 'weekend', blocks: plan }, SAT)
  const at = placeLogical(SAT, lm(now))
  const ctx = dayContextOf(inputs, { date: SAT, events: s.events.filter((e) => e.t <= at), dayFile: file, nextFile: null }, marketDay, at)
  const state = computeDay(ctx)
  return { date: SAT, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }), data: { dayFile: file }, dayFile: file } as unknown as DayModel
}

describe('D708 – linie nad osią „Dziś”', () => {
  it('blok zaczęty później nachodzi na następny: „Nachodzi na „Raport” · Przesuń resztę o 20 min”; bufor po spotkaniu – „Bufor po „Spotkanie” · Wstaw”', () => {
    const meeting: PlanBlock = { ...flex('meet', '09:00', 90, 'Spotkanie'), costs: { head: 0, emotions: 18, senses: 0, body: 0 } }
    const plan = [meeting, flex('r', '10:30', 30, 'Raport')]
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan }).observe('07:00', null).start('meet', '09:20')
    useData.setState({ rd: { ...rdFrom({}), settings: [ON] } })
    const m = model(plan, '10:05', s)
    act(() => root.render(createElement(RigidLines, { model: m, seen: null, isToday: true, ahead: true, nameOf: (b: PlanBlock) => b.name ?? b.id })))
    expect(q('overrun-line')!.textContent).toContain('Nachodzi na „Raport”')
    expect(q('overrun-line-act')!.textContent).toBe('Przesuń resztę o 20 min')
    expect(q('buffer-proposal')!.textContent).toContain('Regeneracja po „Spotkanie” (15 min)')
    expect(q('buffer-proposal-insert')!.textContent).toBe('Wstaw')
    // Nothing moved by itself: the report at its hour, no buffer in the plan.
    expect(m.ctx.plan.some((b) => b.origin === 'decompress')).toBe(false)
    expect(m.ctx.plan.find((b) => b.id === 'r')?.startMin).toBe(lm('10:30'))
  })

  it('T6089: blok po swojej godzinie rysowany na miejscu z planu (moduł energii) – minuty od miejsca kafla, nie od „teraz”', () => {
    // 11:28: „run” (60 min) began 10:35, paused, resumed now – ends 12:27; „Raport” planned 11:15 not begun: its tile at 11:15, the forecast holds it at now.
    const plan = [flex('run', '10:46', 60, 'Nauka'), flex('r', '11:15', 55, 'Raport')]
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan }).observe('07:00', null).start('run', '10:35').pause('run', '10:36').resume('run', '11:28')
    useData.setState({ rd: { ...rdFrom({}), settings: [] } })
    const m = { ...model(plan, '11:28', s), energy: { enabled: true } } as unknown as DayModel
    act(() => root.render(createElement(RigidLines, { model: m, seen: null, isToday: true, ahead: false, nameOf: (b: PlanBlock) => b.name ?? b.id })))
    expect(q('overrun-line')!.textContent).toContain('Nachodzi na „Raport”')
    expect(q('overrun-line-act')!.textContent).toBe('Przesuń resztę o 72 min')
  })

  it('D1115: blok trwający po swoim końcu – linia dalej stoi, minuty rosną z opóźnieniem (ta sama liczba co na pasku); klik wysyła przesunięcie od godzin z planu', async () => {
    const runs = vi.spyOn(groupRun, 'runBlockGroup').mockResolvedValue(null)
    const plan = [flex('run', '10:00', 60, 'Nauka'), flex('r', '11:00', 30, 'Raport')]
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan }).observe('07:00', null).start('run', '10:00')
    useData.setState({ rd: { ...rdFrom({}), settings: [] } })
    const show = (at: string) => act(() => root.render(createElement(RigidLines, { model: model(plan, at, s), seen: null, isToday: true, ahead: false, nameOf: (b: PlanBlock) => b.name ?? b.id })))
    show('11:04')
    expect(q('overrun-line')).toBeNull()
    show('11:20')
    expect(q('overrun-line')!.textContent).toBe('Nachodzi na „Raport”Przesuń resztę o 20 min')
    await act(async () => q('overrun-line-act')!.click())
    expect(runs.mock.calls).toEqual([['today', ['r'], { kind: 'shiftRest', minutes: 20, late: true }, { date: SAT }]])
    runs.mockRestore()
  })

  it('dzień przyszły: bez linii „Nachodzi”, propozycja bufora jest; dzień miniony – nic', () => {
    const meeting: PlanBlock = { ...flex('meet', '09:00', 90, 'Spotkanie'), costs: { head: 0, emotions: 18, senses: 0, body: 0 } }
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan: [meeting] })
    useData.setState({ rd: { ...rdFrom({}), settings: [ON] } })
    const m = model([meeting], '08:00', s)
    act(() => root.render(createElement(RigidLines, { model: m, seen: null, isToday: false, ahead: true, nameOf: (b: PlanBlock) => b.name ?? b.id })))
    expect(q('overrun-line')).toBeNull()
    expect(q('buffer-proposal')).not.toBeNull()
    act(() => root.render(createElement(RigidLines, { model: m, seen: null, isToday: false, ahead: false, nameOf: (b: PlanBlock) => b.name ?? b.id })))
    expect(q('buffer-proposal')).toBeNull()
  })

  it('kilka propozycji: linia mówi o najbliższej – po bloku, który kończy się najwcześniej (nie pierwszym w pliku dnia)', () => {
    const heavy = (id: string, at: string, name: string): PlanBlock => ({ ...flex(id, at, 90, name), costs: { head: 0, emotions: 18, senses: 0, body: 0 } })
    // The file holds the afternoon meeting first.
    const plan = [heavy('late', '13:00', 'Popołudnie'), heavy('early', '09:00', 'Rano')]
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan })
    useData.setState({ rd: { ...rdFrom({}), settings: [ON] } })
    const m = model(plan, '08:00', s)
    act(() => root.render(createElement(RigidLines, { model: m, seen: null, isToday: false, ahead: true, nameOf: (b: PlanBlock) => b.name ?? b.id })))
    expect(q('buffer-proposal')!.getAttribute('data-source')).toBe('early')
    expect(q('buffer-proposal')!.textContent).toContain('Regeneracja po „Rano”')
  })

  it('dziś: najbliższa według prognozy – spotkanie zaczęte wcześniej niż w planie kończy się przed drugim', () => {
    const heavy = (id: string, at: string, name: string): PlanBlock => ({ ...flex(id, at, 90, name), costs: { head: 0, emotions: 18, senses: 0, body: 0 } })
    // „b” planned first (09:00), „a” at 09:30 – but „a” began at 08:00 and ends at 09:30, „b” not begun yet ends at 10:30.
    const plan = [heavy('b', '09:00', 'Drugie'), heavy('a', '09:30', 'Pierwsze')]
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan }).observe('07:00', null).start('a', '08:00')
    useData.setState({ rd: { ...rdFrom({}), settings: [ON] } })
    const m = model(plan, '08:30', s)
    act(() => root.render(createElement(RigidLines, { model: m, seen: null, isToday: true, ahead: true, nameOf: (b: PlanBlock) => b.name ?? b.id })))
    expect(q('buffer-proposal')!.getAttribute('data-source')).toBe('a')
  })

  it('telefon (D995): przycisk „Przesuń resztę +20 min”, zawija się w przycisku; linia na całą szerokość, nazwa zawija się obok; komputer – jak dotąd', () => {
    const meeting: PlanBlock = { ...flex('meet', '09:00', 90, 'Spotkanie'), costs: { head: 0, emotions: 18, senses: 0, body: 0 } }
    const plan = [meeting, flex('r', '10:30', 30, 'Przygotowanie prezentacji na spotkanie zespołu projektowego – wersja robocza')]
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan }).observe('07:00', null).start('meet', '09:20')
    useData.setState({ rd: { ...rdFrom({}), settings: [ON] } })
    const m = model(plan, '10:05', s)
    const draw = (compact: boolean) => act(() => root.render(createElement(CompactContext.Provider, { value: compact }, createElement(RigidLines, { model: m, seen: null, isToday: true, ahead: false, nameOf: (b: PlanBlock) => b.name ?? b.id }))))
    draw(true)
    const act_ = q('overrun-line-act')!
    expect(act_.textContent).toBe('Przesuń resztę +20 min')
    expect(act_.className).toContain('whitespace-normal')
    expect(act_.className).toContain('max-w-full')
    expect(q('overrun-line')!.className).toContain('flex-wrap')
    expect(q('overrun-line')!.className).toContain('self-stretch')
    draw(false)
    expect(q('overrun-line-act')!.textContent).toBe('Przesuń resztę o 20 min')
    expect(q('overrun-line-act')!.className).not.toContain('whitespace-normal')
    expect(q('overrun-line')!.className).toContain('self-start')
  })
})
