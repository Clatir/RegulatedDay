// @vitest-environment jsdom
/**
 * D715 (2) in the morning plan: a flexible block of the day before left running behind with no end – the card „„X” biegnie w tle od wczoraj HH:MM ·
 * Skończyłem o planowanym końcu · Zostaw”. „Skończyłem…” – „Zakończ o…” with the block's day at its planned end; „Zostaw” – the answer in today's
 * `asked`, nothing of the block written.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { RULES_VERSION, type AnyEvent } from '@shared/model/events'
import { dayFileFrom } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { placeLogical } from '@shared/time/day'
import { BehindBefore } from '@renderer/features/today/MorningPlan'
import { useData } from '@renderer/store/data'
import { clearDayReads, type DayModel } from '@renderer/store/day'

const Y = '2026-11-30'
const T = '2026-12-01'
const yFile: RawRecord = { schema: 1, date: Y, blocks: [{ id: 'w', categoryId: 'inne', startMin: 20 * 60, durationMin: 15, fixed: false, origin: 'user', name: 'Pranie' }] }
const startAt = (at: number, bg: boolean) => ({ id: 'pca-1', c: 'pca', n: 1, t: at, l: at, v: RULES_VERSION, day: Y, dom: 'timer', k: 'block.start', block: 'w', at, bg, planned: { name: null, task: null, routine: null, requests: [], categoryId: 'inne', variantId: null, durationMin: 15, fixed: false, costs: null, routineCosts: null, bgCostPct: null }, confirmUntil: null, how: 'click' }) as unknown as AnyEvent
const started = startAt(placeLogical(Y, 19 * 60 + 15), true)

let root: Root | null = null
let host: HTMLElement | null = null
const data = useData.getState()
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  useData.setState(data, true)
})

/** `begunToday` – today's day has a block begun (yesterday's block in front is asked of then too). */
async function mount(events: AnyEvent[], begunToday = false) {
  clearDayReads()
  const sent: EditEntry[][] = []
  const rd: Partial<RdApi> = {
    dayData: async (date) => ({ date, dayFile: date === Y ? yFile : null, nextFile: null, prevFile: null, events: date === Y ? events : [], complete: true, unknown: false, away: false }),
    dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, null])),
    edit: vi.fn(async (entries: EditEntry[]) => {
      sent.push(entries)
      return entries.map(() => ({ status: 'applied' as const }))
    }),
    timer: vi.fn(async () => ({ ok: true, why: null, confirm: null })),
    dataView: async () => ({ status: 'open' }) as unknown as DataView
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
  useData.setState({ view: { status: 'open', seriesDays: {} } as unknown as DataView, rd: rdFrom({}) })
  const blocks = new Map(begunToday ? [['dz', { startedAt: 10 }]] : [])
  const model = { date: T, dayFile: dayFileFrom({ schema: 1, date: T }, T), data: { dayFile: null }, state: { facts: { blocks } } } as unknown as DayModel
  const names = { rd: rdFrom({}), settings: rdFrom({}).settings, routines: [], requests: [] } as never
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(BehindBefore, { model, names })))
  await act(async () => undefined)
  return { rd, sent }
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('D715 (2): plan poranny – blok w tle z wczoraj bez końca', () => {
  it('karta z nazwą i godziną startu; „Skończyłem o planowanym końcu” – „Zakończ o…” z datą dnia bloku', async () => {
    const { rd } = await mount([started])
    expect(q('ask-behind-w')!.textContent).toContain('„Pranie” biegnie w tle od wczoraj 19:15')
    await act(async () => void q('ask-behind-finish')!.click())
    expect(rd.timer).toHaveBeenCalledWith({ a: 'finishAt', block: 'w', day: Y, to: placeLogical(Y, 19 * 60 + 30) })
  })
  it('„Zostaw” – odpowiedź w pliku dzisiejszego dnia, blok bez zapisu', async () => {
    const { rd, sent } = await mount([started])
    await act(async () => void q('ask-behind-keep')!.click())
    expect(rd.timer).not.toHaveBeenCalled()
    expect(JSON.stringify(sent)).toContain(`behind:${Y}:w`)
  })
  it('przegląd xhigh r4: blok z przodu z wczoraj – karta dopiero, gdy dziś coś się zaczęło, bez „w tle”', async () => {
    const front = startAt(placeLogical(Y, 23 * 60 + 30), false)
    await mount([front])
    expect(q('ask-behind-w')).toBeNull()
    act(() => root!.unmount())
    host!.remove()
    await mount([front], true)
    expect(q('ask-behind-w')!.textContent).toContain('„Pranie” biegnie od wczoraj 23:30')
  })
  it('bez bloku w tle z wczoraj – bez karty', async () => {
    await mount([])
    expect(q('ask-behind-w')).toBeNull()
  })
})
