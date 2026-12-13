/**
 * D1040, D1046 (T5944) in the data folder: the blocks still on the list „Zaparkowane” at 04:00 go to the new day's list – the leader moves them as
 * „Przenieś na…” does (one not begun keeps its id, one move more; a begun one – its rest as a block of the new day, the begun block stays with its runs)
 * and parks them there (`block.park` rule `carry`, a derived id); the next checks write nothing again.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { readLogText } from '@shared/data/logText'
import { paths } from '@shared/data/paths'
import { recordEdit } from '@shared/data/merge'
import { CARRIED_GONE, CARRY_RULE, parkedHow, restBlockId } from '@shared/engine/parked'
import { moveBetweenDays } from '@shared/engine/planEdit'
import { dayFileFrom } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'

const DAY = '2026-11-18'
const NEXT = '2026-11-19'
let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-carry-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  writeFileSync(join(dataDir, paths.settings), JSON.stringify({ schema: 1, settings: [] }))
  writeFileSync(
    join(dataDir, paths.day(DAY)),
    JSON.stringify({
      schema: 1,
      date: DAY,
      blocks: [
        { id: 'a', categoryId: 'analiza', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user' },
        { id: 'b', categoryId: 'analiza', startMin: 12 * 60, durationMin: 60, fixed: false, origin: 'user' }
      ]
    })
  )
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const file = (date: string) =>
  JSON.parse(readFileSync(join(dataDir, paths.day(date)), 'utf8')) as { blocks: Array<Record<string, unknown>>; movedTo?: Record<string, string>; restMoved?: Record<string, string>; carried?: Record<string, unknown> }
const logOf = (date: string) => {
  try {
    return readLogText(readFileSync(join(dataDir, paths.log(date, 'pca')), 'utf8')).events as unknown as Array<Record<string, unknown>>
  } catch {
    return []
  }
}

async function make() {
  let now = placeLogical(DAY, 9 * 60)
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '1.64.0', clock: { wall: () => now, mono: () => now }, holidays: marketDay, oneDriveRunning: () => true })
  const advance = async (min: number) => {
    let last = await folder.check()
    for (let i = 0; i < min; i++) {
      now += 60_000
      folder.noteInput(now, true)
      last = await folder.check()
    }
    return last
  }
  const at = (date: string, min: number) => void (now = placeLogical(date, min))
  return { folder, advance, at }
}

describe('D1040: zaparkowane przechodzą o 04:00 na listę nowego dnia', () => {
  it('niezaczęty z tym samym id (licznik +1), zaczęty – reszta jako blok jutra; parkowane jutro raz, kolejne sprawdzenia nic nie dopisują', async () => {
    const { folder, advance, at } = await make()
    try {
      const r = await advance(5)
      expect(r.leader.iLead && r.settled).toBe(true)
      expect((await folder.timerClick({ a: 'park', block: 'b', day: DAY })).ok).toBe(true)
      at(DAY, 10 * 60)
      expect((await folder.timerClick({ a: 'start', block: 'a', day: DAY, confirm: true })).ok).toBe(true)
      at(DAY, 10 * 60 + 20)
      expect((await folder.timerClick({ a: 'park', block: 'a', day: DAY })).ok).toBe(true)
      await advance(2)
      // Still today: nothing moved.
      expect(file(DAY).movedTo ?? {}).toEqual({})

      at(NEXT, 4 * 60 + 30)
      await advance(5)
      const rest = restBlockId(DAY, 'a')
      expect(file(DAY).movedTo).toEqual({ b: NEXT })
      expect(file(DAY).restMoved).toEqual({ a: NEXT })
      const next = file(NEXT)
      expect(next.blocks.find((x) => x.id === 'b')).toMatchObject({ movedFrom: DAY, moves: 1, startMin: 12 * 60 })
      expect(next.blocks.find((x) => x.id === rest)).toMatchObject({ movedFrom: DAY, moves: 1, durationMin: 40, categoryId: 'analiza' })
      const parks = logOf(NEXT).filter((e) => e.k === 'block.park')
      expect(parks.map((e) => [e.block, e.rule]).sort()).toEqual([
        ['b', CARRY_RULE],
        [rest, CARRY_RULE]
      ].sort())
      const st = await folder.dayState(NEXT)
      expect(parkedHow(st.facts.blocks.get('b'))).toBe('unstarted')
      expect(parkedHow(st.facts.blocks.get(rest))).toBe('unstarted')
      // The begun block stays on its day with its run, off its list.
      const was = await folder.dayState(DAY)
      expect(was.facts.blocks.get('a')!.runs.length).toBe(1)

      const before = JSON.stringify(file(NEXT))
      await advance(5)
      expect(logOf(NEXT).filter((e) => e.k === 'block.park').length).toBe(2)
      expect(JSON.stringify(file(NEXT))).toBe(before)
    } finally {
      await folder.close('quit')
    }
  })

  it('D1051: rytuał po 04:00 – wiersz przeniesionego zostaje („Jutro”), „Nie będzie” odwołuje blok w nowym dniu, zaczęty tam – odmowa', async () => {
    const { folder, advance, at } = await make()
    try {
      await advance(5)
      expect((await folder.timerClick({ a: 'park', block: 'b', day: DAY })).ok).toBe(true)
      at(DAY, 10 * 60)
      expect((await folder.timerClick({ a: 'start', block: 'a', day: DAY, confirm: true })).ok).toBe(true)
      at(DAY, 10 * 60 + 20)
      expect((await folder.timerClick({ a: 'park', block: 'a', day: DAY })).ok).toBe(true)
      at(NEXT, 4 * 60 + 30)
      await advance(5)
      const rest = restBlockId(DAY, 'a')
      expect(file(DAY).carried).toEqual({ b: { to: NEXT, block: 'b', restMin: 60, moves: 1, workEnd: false }, a: { to: NEXT, block: rest, restMin: 40, moves: 1, workEnd: false } })

      // Yesterday's ritual done now: both rows, answered by the move.
      const rows = (await folder.ritual(DAY)).rows.filter((r) => r.kind === 'parked')
      // In the order they were parked (b first).
      expect(rows.map((r) => (r.kind === 'parked' ? [r.block, r.answered, r.carried, r.carriedTo, r.carriedBlock] : null))).toEqual([
        ['b', true, true, NEXT, 'b'],
        ['a', true, true, NEXT, rest]
      ])

      // „Nie będzie” of b – the block of today cancelled, the row gone.
      expect((await folder.ritualAnswer(DAY, `ritual:${DAY}:parked:b`, 'drop')).ok).toBe(true)
      expect((await folder.dayState(NEXT)).facts.blocks.get('b')!.cancelledAt).not.toBeNull()
      expect((await folder.ritual(DAY)).rows.some((r) => r.kind === 'parked' && r.block === 'b')).toBe(false)

      // The rest of a begun today – „Nie będzie” refused, the row stays.
      at(NEXT, 9 * 60)
      expect((await folder.timerClick({ a: 'start', block: rest, day: NEXT, confirm: true })).ok).toBe(true)
      const r = await folder.ritualAnswer(DAY, `ritual:${DAY}:parked:a`, 'drop')
      expect(r).toMatchObject({ ok: false, why: CARRIED_GONE })
      expect((await folder.ritual(DAY)).rows.some((x) => x.kind === 'parked' && x.block === 'a')).toBe(true)
      // „Inny dzień” – the window moved it; the answer `other` takes the row off.
      expect((await folder.ritualAnswer(DAY, `ritual:${DAY}:parked:a`, 'other')).ok).toBe(true)
      expect((await folder.ritual(DAY)).rows.some((x) => x.kind === 'parked' && x.block === 'a')).toBe(false)
    } finally {
      await folder.close('quit')
    }
  })

  it('T5955: „Nie będzie” przeniesionego – odwołanie już zapisane, a zmiana wiersza nie (logi nieczytelne) – kolejna próba kończy odpowiedź; wiersz już zmieniony – nic nie odwołuje', async () => {
    const { folder, advance, at } = await make()
    try {
      await advance(5)
      expect((await folder.timerClick({ a: 'park', block: 'b', day: DAY })).ok).toBe(true)
      at(DAY, 10 * 60)
      expect((await folder.timerClick({ a: 'start', block: 'a', day: DAY, confirm: true })).ok).toBe(true)
      at(DAY, 10 * 60 + 20)
      expect((await folder.timerClick({ a: 'park', block: 'a', day: DAY })).ok).toBe(true)
      at(NEXT, 4 * 60 + 30)
      await advance(5)
      const rest = restBlockId(DAY, 'a')

      // The first try's cancel on the new day is in its log, the change of the row is not (as when the source day's logs could not be read).
      folder.append({ day: NEXT, dom: 'timer', k: 'block.cancel', block: 'b', at: placeLogical(NEXT, 4 * 60 + 31), rule: 'ritual' })
      await folder.log.flush()
      expect((await folder.ritual(DAY)).rows.some((r) => r.kind === 'parked' && r.block === 'b')).toBe(true)
      expect((await folder.ritualAnswer(DAY, `ritual:${DAY}:parked:b`, 'drop')).ok).toBe(true)
      expect((await folder.ritual(DAY)).rows.some((r) => r.kind === 'parked' && r.block === 'b')).toBe(false)
      expect(logOf(NEXT).filter((e) => e.k === 'block.cancel' && e.block === 'b').length).toBe(1)

      // The row changed already („Inny dzień” on another computer): „Nie będzie” is refused here and cancels nothing on the new day.
      expect((await folder.ritualAnswer(DAY, `ritual:${DAY}:parked:a`, 'other')).ok).toBe(true)
      expect(await folder.ritualAnswer(DAY, `ritual:${DAY}:parked:a`, 'drop')).toMatchObject({ ok: false, code: 'gone' })
      expect((await folder.dayState(NEXT)).facts.blocks.get(rest)!.cancelledAt).toBeNull()
    } finally {
      await folder.close('quit')
    }
  })

  it('T5959: blok przeniesiony o 04:00 wraca na swój dzień („Inny dzień”) – wpis `carried` znika, wiersz zwykły, „Nie będzie” odwołuje go tam', async () => {
    const { folder, advance, at } = await make()
    try {
      await advance(5)
      expect((await folder.timerClick({ a: 'park', block: 'b', day: DAY })).ok).toBe(true)
      at(NEXT, 4 * 60 + 30)
      await advance(5)
      expect(Object.keys(file(DAY).carried ?? {})).toEqual(['b'])
      // The window's „Przenieś na…” of b from its new day back to the day it came from.
      const nextRaw = file(NEXT) as unknown as Record<string, unknown>
      const dayRawNow = file(DAY) as unknown as Record<string, unknown>
      const plan = dayFileFrom(nextRaw, NEXT).blocks
      const two = moveBetweenDays(nextRaw, dayRawNow, plan.find((x) => x.id === 'b')!, plan, NEXT, DAY)
      await folder.edit([recordEdit(paths.day(DAY), dayRawNow, two.target)!, recordEdit(paths.day(NEXT), nextRaw, two.source)!])
      expect(file(DAY).carried?.b).toBeUndefined()
      const row = (await folder.ritual(DAY)).rows.find((r) => r.kind === 'parked' && r.block === 'b')
      expect(row).toMatchObject({ kind: 'parked', block: 'b' })
      expect(row && row.kind === 'parked' ? row.carried : 'brak').toBeUndefined()
      expect((await folder.ritualAnswer(DAY, `ritual:${DAY}:parked:b`, 'drop')).ok).toBe(true)
      expect((await folder.dayState(DAY)).facts.blocks.get('b')!.cancelledAt).not.toBeNull()
    } finally {
      await folder.close('quit')
    }
  })
})
