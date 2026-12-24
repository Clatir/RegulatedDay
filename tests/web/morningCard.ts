/**
 * The morning plan's card (D1108) over a day counted by the engine (`Scenario`) – without a data folder: `window.rd` that answers what the card reads with
 * nothing (no sprawy, no days not closed), and takes the check-in. A test gives its own answers over it. The whole folder – `morningFolder.ts`.
 */
import { createElement } from 'react'
import { vi } from 'vitest'
import type { DataView, DayData, RdApi } from '@shared/api'
import { monthOfDate } from '@shared/model/goals'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { CompactContext } from '@renderer/components/compact'
import type { Names } from '@renderer/features/plan/blockView'
import { MorningPlan } from '@renderer/features/today/MorningPlan'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { morningOf, NO_MEMORY, useUi } from '@renderer/store/ui'
import type { Scenario } from '../unit/engine/dsl'

/** The names of the window with the goals of the day's month settled (`goals` – left to set: a row of the list more). */
export function morningNames(date: string, o: { goals?: boolean } = {}): Names {
  const rd = rdFrom(o.goals ? {} : { goals: { [monthOfDate(date)]: { skipped: true } } })
  return { rd, settings: DEFAULT_SETTINGS, routines: [], requests: [] }
}

/** The day the card shows, counted at `now`; `checkinAt` – the instant of its check-in (null – to do; the energy is not counted here), `approved` – by you at `now`. */
export function morningModel(s: Scenario, date: string, now = '07:00', o: { checkinAt?: number | null; approved?: boolean } = {}): DayModel {
  if (o.approved) s.approve(now, now)
  const state = s.state(now)
  return {
    date,
    state,
    ctx: s.contextAt(s.at(now)),
    snapshot: s.snapshot,
    dayFile: null,
    data: { date, dayFile: null, nextFile: null, prevFile: null, events: s.events, complete: true, unknown: false, away: false },
    energy: { checkinAt: o.checkinAt === undefined ? 1 : o.checkinAt, warnings: [] }
  } as unknown as DayModel
}

/** `window.rd` of the card and the clean stores of the day `today`. */
export function stubMorning(today: string, over: Partial<RdApi> = {}): { rd: Partial<RdApi>; checkin: ReturnType<typeof vi.fn> } {
  const checkin = vi.fn(async () => ({ ok: true, why: null, written: ['pcw-1'] }))
  const rd = {
    dayFiles: async () => ({}),
    dayData: async (date: string): Promise<DayData> => ({ date, dayFile: null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }),
    caseDays: async () => ({ files: {}, gone: {}, begun: {} }),
    unclosedDays: async () => [],
    durationHistory: async () => Promise.reject(new Error('bez folderu')),
    checkin,
    logEvents: async (list: unknown[]) => list.map((_, i) => `pcw-log-${i}`),
    ...over
  } as unknown as Partial<RdApi>
  ;(window as unknown as { rd: unknown }).rd = new Proxy(rd as Record<string, unknown>, { get: (t, k: string) => t[k] ?? (async () => null), set: (t, k: string, v) => ((t[k] = v), true) })
  useData.setState({ rd: rdFrom({}), view: { status: 'open', today, allDay: [], computers: [] } as unknown as DataView, allDay: [] })
  useUi.setState({ page: 'today', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY, focus: null, morning: null, checkinAnswers: null, checkinSkipped: null, unclosedSkipped: null })
  return { rd, checkin }
}

/** The card itself; `compact` – the phone's. */
export const morningCard = (model: DayModel, o: { compact?: boolean; names?: Names } = {}) =>
  createElement(CompactContext.Provider, { value: o.compact === true }, createElement(MorningPlan, { model, names: o.names ?? morningNames(model.date) }))

/** Your answers of the list so far. */
export const chosen = (date: string): Readonly<Record<string, string>> => morningOf(useUi.getState().morning, date).picks.choice ?? {}
