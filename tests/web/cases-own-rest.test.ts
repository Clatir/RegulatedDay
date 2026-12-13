// @vitest-environment jsdom
/**
 * D1040 (T5958): the window's own blocks of a sprawa (`ownBlocksOf` – what planning it again takes out, so the preview, the places of „Zaplanuj…” and the
 * proposed hour count the day without it) find the block as `scheduledOf` does: the rest's own block when the rest of the record's begun block went to this
 * day – never a block of the task merely moved under an id of its own.
 */
import { describe, expect, it } from 'vitest'
import { restBlockId } from '@shared/engine/restBlock'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { newTask, requestFrom, type RequestRecord } from '@shared/model/requests'
import { ownBlocksOf } from '@renderer/features/cases/gapSlots'
import type { DayModel } from '@renderer/store/day'

const DAY = '2026-11-18'
const NEXT = '2026-11-19'
const record = (): RequestRecord => requestFrom({ ...newTask('t1', 1, DAY, { title: 'Wdrożenie' })!, day: DAY, block: 'tb', state: 'planned' })!
const model = (plan: PlanBlock[]) => ({ date: NEXT, ctx: { plan }, state: { facts: { blocks: new Map() } } }) as unknown as Pick<DayModel, 'date' | 'ctx' | 'state'>
const own = (id: string) => planBlock({ id, categoryId: 'inne', startMin: 600, durationMin: 30, origin: 'user', task: 't1', movedFrom: DAY, moves: 1 })

describe('ownBlocksOf – blok reszty zaczętego bloku sprawy (T5958)', () => {
  it('reszta bloku rekordu w tym dniu – jego własny blok (planowanie od nowa go zdejmie)', () => {
    const rest = restBlockId(DAY, 'tb')
    expect([...ownBlocksOf(model([own(rest)]), [record()], DAY)]).toEqual([rest])
  })

  it('T6053: reszta przenoszona dalej (`movedFrom` – dzień, który właśnie opuściła; zaczęty blok na innym dniu niż dzień rekordu) – po `restOf`', () => {
    const rest = { ...own(restBlockId('2026-11-17', 'tb')), movedFrom: '2026-11-18', restOf: 'tb' }
    expect([...ownBlocksOf(model([rest]), [{ ...record(), day: '2026-11-16' }], DAY)]).toEqual([rest.id])
  })

  it('zwykły przeniesiony blok tego zadania z własnym id – nie', () => {
    expect([...ownBlocksOf(model([own('inny')]), [record()], DAY)]).toEqual([])
  })
})
