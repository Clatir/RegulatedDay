/**
 * T6051: the morning plan's write (`planMorning`) reads the days the sprawy's blocks went to (`movedTo`, `restMoved` – `followedCaseDays`) as the step's offer
 * does (`useCases`, T6050, T761): a sprawa whose rest of a begun block was cancelled on another day is offered and planned – never skipped as „planned meanwhile”.
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { dayRaw, putBlock, setRestMoved } from '@shared/data/dayEdits'
import { restBlockId } from '@shared/engine/restBlock'
import { planBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { newTask, requestFrom } from '@shared/model/requests'
import { placeLogical } from '@shared/time/day'
import { planMorning } from '@renderer/store/cases'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const D = '2099-03-02'
const M = '2099-03-03'
const F = '2099-03-05'
const data = useData.getState()
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
})

describe('plan poranny czyta dni, na które poszły bloki sprawy (T6051)', () => {
  it('reszta zaczętego bloku zadania odwołana na innym dniu – zadanie zaplanowane, nie pominięte', async () => {
    const task = { ...newTask('t1', placeLogical(D, 300), D, { title: 'Raport', estimateMin: 30, list: 'today' })!, day: D, block: 'x', state: 'planned' } as RawRecord
    const x = planBlock({ id: 'x', categoryId: 'inne', startMin: 600, durationMin: 60, origin: 'user', task: 't1' })
    const rest = planBlock({ ...x, id: restBlockId(D, 'x'), durationMin: 30, movedFrom: D, moves: 1 })
    const days: Record<string, RawRecord | null> = {
      [D]: setRestMoved(putBlock(dayRaw(null, D), x), 'x', F) as RawRecord,
      [M]: null,
      [F]: { ...(putBlock(dayRaw(null, F), rest) as RawRecord), cancelled: { [rest.id]: true } }
    }
    const sent: EditEntry[][] = []
    const files = (dates: string[]) => Object.fromEntries(dates.filter((d) => d in days).map((d) => [d, days[d] ?? null]))
    const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: [task], routines: [], series: [], seriesDays: {} }) as unknown as DataView
    const rd: Partial<RdApi> = {
      dayFiles: async (dates) => files(dates),
      caseDays: async (dates) => ({ files: files(dates), gone: {}, begun: Object.fromEntries(dates.filter((d) => d in days).map((d) => [d, ['x']])) }),
      edit: async (entries) => (sent.push(entries), entries.map(() => ({ status: 'applied' as const }))),
      dataView: async () => view(),
      planPushed: async () => undefined
    }
    ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
    useData.setState({ view: view(), rd: rdFrom({}), requests: [requestFrom(task)!] })
    const now = Date.now
    Date.now = () => placeLogical(M, 10 * 60)
    try {
      const r = await planMorning(M, null, { requests: [], tasks: ['t1'] }, 15 * 60)
      expect(r).toMatchObject({ saved: true, made: 1, skipped: [] })
    } finally {
      Date.now = now
    }
  })
})
