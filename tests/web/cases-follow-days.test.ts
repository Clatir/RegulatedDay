/**
 * T6050: „Sprawy” reads the days of „zaplanowane” and then the days the sprawy's blocks went to – a move (`movedTo`) or the rest of a begun block (`restMoved`,
 * D1040) – so a sprawa followed there has its hour and its block parked there is seen (back on its list, T5948), never „as far as known” for good.
 */
import { describe, expect, it } from 'vitest'
import type { CaseDays, RawRecord } from '@shared/api'
import { dayRaw, putBlock, setMovedTo, setRestMoved } from '@shared/data/dayEdits'
import { caseDaysToFollow, scheduledOf } from '@shared/engine/cases'
import { restBlockId } from '@shared/engine/restBlock'
import { dayFileFrom, planBlock } from '@shared/model/plan'
import { newTask, requestFrom, type RequestRecord } from '@shared/model/requests'
import { followedCaseDays } from '@renderer/store/cases'

const D = '2026-11-18'
const E = '2026-11-19'
const F = '2026-11-20'
const task = (id: string, block: string): RequestRecord => requestFrom({ ...newTask(id, 1, D, { title: id })!, day: D, block, state: 'planned' })!
const own = (id: string, task: string, startMin: number, more: Record<string, unknown> = {}) => planBlock({ id, categoryId: 'inne', startMin, durationMin: 30, origin: 'user', task, ...more })

function files(): Record<string, RawRecord | null> {
  const rest = restBlockId(D, 'x')
  return {
    // x begun on D, its rest on E; y moved from D to F.
    [D]: setMovedTo(setRestMoved(putBlock(putBlock(dayRaw(null, D), own('x', 't1', 600)), own('y', 't2', 700)), 'x', E), 'y', F) as RawRecord,
    [E]: putBlock(dayRaw(null, E), own(rest, 't1', 540, { movedFrom: D, moves: 1 })) as RawRecord,
    [F]: putBlock(dayRaw(null, F), own('y', 't2', 660, { movedFrom: D, moves: 1 })) as RawRecord
  }
}

describe('dni „zaplanowanych” – także te, na które poszły bloki (T6050)', () => {
  it('po dniach rekordów czyta dni reszty (`restMoved`) i przeniesienia (`movedTo`) – sprawa ma tam godzinę', async () => {
    const all = files()
    const asked: string[][] = []
    const read = async (dates: string[]): Promise<CaseDays> => {
      asked.push(dates)
      return { files: Object.fromEntries(dates.filter((d) => d in all).map((d) => [d, all[d]!])), gone: {}, begun: {} }
    }
    const records = [task('t1', 'x'), task('t2', 'y')]
    const got = await followedCaseDays(read, records, [D])
    expect(asked).toEqual([[D], [E, F]])
    const fileOf = (d: string) => (d in got.files ? (got.files[d] ? dayFileFrom(got.files[d], d) : null) : undefined)
    expect(scheduledOf(records[0]!, fileOf)).toEqual({ day: E, block: restBlockId(D, 'x'), startMin: 540, known: true })
    expect(scheduledOf(records[1]!, fileOf)).toEqual({ day: F, block: 'y', startMin: 660, known: true })
  })

  it('nic do dalszego czytania – jedno czytanie; zrobione sprawy nie ciągną dni', async () => {
    const all = files()
    expect(caseDaysToFollow([task('t1', 'x')], { [D]: all[D]!, [E]: all[E]! })).toEqual([])
    expect(caseDaysToFollow([{ ...task('t1', 'x'), state: 'done' }], { [D]: all[D]! })).toEqual([])
    expect(caseDaysToFollow([task('t1', 'x'), task('t2', 'y')], { [D]: all[D]! })).toEqual([E, F])
  })
})
