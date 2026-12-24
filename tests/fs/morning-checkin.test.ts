/**
 * D1108 (T6493): the check-in „Zatwierdź” of the morning plan writes – with the answers of its row – in the folder's turn: one check-in a day (a second one, from
 * another device's click, is refused with `done`), only of today, taken back by its own id; and what the API of the windows lets through (`dataApi`): the
 * answers complete and of the scale, the options of a close.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { checkinPools } from '@shared/engine/checkin'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { checkinAnswers, dataApi } from '../../src/main/data/dataApi'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'

const DAY = '2026-10-21'
const SHORT = checkinPools([0, 2, 0, 0, 0, 0, 0, 0])
let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-morning-checkin-'))
  mkdirSync(join(root, 'data', 'days', '2026'), { recursive: true })
  writeFileSync(join(root, 'data', paths.day(DAY)), JSON.stringify({ schema: 1, date: DAY, blocks: [{ id: 'a', categoryId: 'inne', startMin: 600, durationMin: 60, fixed: false, origin: 'user' }] }))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

async function make(computer = 'pca') {
  const now = placeLogical(DAY, 7 * 60)
  return DataFolder.open({ fs: nodeFs, dataDir: join(root, 'data'), stateDir: join(root, `state-${computer}`), computer, computerName: computer, appVersion: '1.72.0', clock: { wall: () => now, mono: () => now }, holidays: marketDay, oneDriveRunning: () => true })
}
const checkins = async (f: DataFolder) => (await f.readDay(DAY)).events.filter((e) => e.k === 'energy.checkin').map((e) => (e as unknown as { answers: unknown }).answers)

describe('check-in „Zatwierdź” planu porannego', () => {
  it('zapisuje odpowiedzi wiersza („krótko spałem”); energia dnia jest znana; drugi raz – `done`, bez drugiego check-inu', async () => {
    const f = await make()
    const r = await f.checkin(DAY, SHORT)
    expect(r).toMatchObject({ ok: true, written: [expect.any(String)] })
    expect(await checkins(f)).toEqual([SHORT])
    expect(await f.checkin(DAY, checkinPools([]))).toMatchObject({ ok: false, code: 'done', written: [] })
    expect(await checkins(f)).toEqual([SHORT])
  })

  it('zapisany na innym urządzeniu – `done`: jego odpowiedzi zostają', async () => {
    const other = await make('pcb')
    expect((await other.checkin(DAY, SHORT)).ok).toBe(true)
    const here = await make('pca')
    expect(await here.checkin(DAY, checkinPools([]))).toMatchObject({ ok: false, code: 'done' })
    expect(await checkins(here)).toEqual([SHORT])
  })

  it('„Cofnij” cofa ten check-in (dzień znów o niego pyta); drugie „Cofnij” – odmowa ostateczna (`clickGone`)', async () => {
    const f = await make()
    const r = await f.checkin(DAY, SHORT)
    expect(await f.barCheckinUndo(DAY, r.written)).toEqual({ ok: true, why: null })
    expect(await f.barCheckinUndo(DAY, r.written)).toMatchObject({ ok: false, code: 'clickGone' })
    expect((await f.checkin(DAY, checkinPools([]))).ok).toBe(true)
  })

  it('tylko dzisiejszy dzień: wczoraj i jutro – `gone`, nic nie zapisane', async () => {
    const f = await make()
    for (const d of [addDays(DAY, -1), addDays(DAY, 1), 'x']) expect(await f.checkin(d, SHORT)).toMatchObject({ ok: false, code: 'gone', written: [] })
    expect(await checkins(f)).toEqual([])
  })
})

describe('co przepuszcza API okien', () => {
  it('odpowiedzi check-inu: po dwie z każdej puli, 0–2; niepełne albo spoza skali – odmowa bez zapisu', async () => {
    expect(checkinAnswers(SHORT)).toEqual(SHORT)
    for (const bad of [null, 'x', {}, { ...SHORT, body: undefined }, { ...SHORT, head: [0] }, { ...SHORT, head: [0, 3] }, { ...SHORT, head: [0, '2'] }]) expect(checkinAnswers(bad)).toBeNull()
    const checkin = vi.fn(async () => ({ ok: true, why: null, written: ['a'] }))
    const api = dataApi({ hub: () => ({ checkin }) as never, log: () => undefined } as never)
    expect(await api.checkin(DAY, { ...SHORT, head: [0, 3] } as never)).toMatchObject({ ok: false, written: [] })
    expect(checkin).not.toHaveBeenCalled()
    await api.checkin(DAY, SHORT)
    expect(checkin).toHaveBeenCalledWith(DAY, SHORT)
  })

  it('zamknięcie dnia: godzina końca z wiersza i „pracowałem do …” przechodzą, śmieci – nie', async () => {
    const closeDay = vi.fn(async (..._a: unknown[]) => ({ ok: true }))
    const api = dataApi({ hub: () => ({ closeDay }) as never, log: () => undefined } as never)
    const options = async (o: unknown) => {
      await api.closeDay(DAY, 'asWritten', o as never)
      return closeDay.mock.calls.at(-1)![2]
    }
    expect(await options({ end: 820 })).toEqual({ end: 820 })
    expect(await options({ end: null })).toEqual({ end: null })
    expect(await options({ until: { choice: 'workedUntil', at: 5 } })).toEqual({ until: { choice: 'workedUntil', at: 5 } })
    expect(await options({ end: '820', until: { choice: 'cokolwiek', at: 5 } })).toEqual({})
    expect(await options({ until: { choice: 'projectUntil', at: Number.NaN } })).toEqual({})
    expect(await options(undefined)).toEqual({})
  })
})
