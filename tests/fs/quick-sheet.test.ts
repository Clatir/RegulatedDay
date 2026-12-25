/**
 * The phone's sheet „Dodaj” in the data folder (D1125): „Ważne” is the priority P2 of a task or a request; „Na oś” puts the sprawa at the place
 * given with the save – a block of the day by the rules of „@15:00” – and one „Cofnij” takes both back.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { quickExtraFrom } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { dayFileFrom } from '@shared/model/plan'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { logicalDayOf, placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataHub } from '../../src/main/data/hub'

let root: string
let dir: string
let hub: DataHub
const today = () => logicalDayOf(Date.now())
beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'rd-sheet-'))
  dir = join(root, 'data')
  mkdirSync(dir, { recursive: true })
  vi.useFakeTimers({ toFake: ['Date'], now: placeLogical(today(), 15 * 60) })
  const day = { rel: paths.day(today()), value: { schema: 1, date: today(), dayType: 'zwykly', wakeMin: 7 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [] } }
  await DataHub.createFirst(dir, [{ rel: 'rd.json', value: { schema: 1, people: [{ id: 'ola', name: 'Ola', archived: false }] } }, day], 'pca', 0)
  hub = new DataHub({ userData: join(root, 'appdata'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.72.0', runId: 'run', holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
  expect(await hub.open(dir)).toBe(true)
})
afterEach(async () => {
  await hub.close('quit')
  vi.useRealTimers()
  rmSync(root, { recursive: true, force: true })
})

const file = (rel: string) => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as Record<string, unknown>
const saved = (id: string) => file(paths.record('request', id))
const blocks = (date: string) => (existsSync(join(dir, paths.day(date))) ? dayFileFrom(file(paths.day(date)), date).blocks : [])

describe('arkusz „Dodaj” telefonu w folderze danych (D1125)', () => {
  it('„Ważne”: priorytet P2 zadania i prośby; bez niego – bez priorytetu', async () => {
    const task = await hub.quickAdd('Kupić baterie', { priority: 'p2' })
    expect(saved(task.id!)).toMatchObject({ kind: 'task', priority: 'p2' })
    const request = await hub.quickAdd('Ola: umowa', { priority: 'p2' })
    expect(saved(request.id!)).toMatchObject({ kind: 'request', person: 'ola', priority: 'p2' })
    const plain = await hub.quickAdd('Chleb')
    expect(saved(plain.id!).priority).toBeNull()
  })

  it('„Na oś”: blok dziś na podanej godzinie, długości ze słowa; „Cofnij” zdejmuje sprawę razem z blokiem', async () => {
    const r = await hub.quickAdd('Kupić baterie 15m', { undo: true, at: { date: today(), startMin: 15 * 60 + 30 } })
    expect(r).toMatchObject({ ok: true, placed: 'dziś 15:30' })
    expect(r.notPlaced).toBeUndefined()
    const [block] = blocks(today())
    expect(block).toMatchObject({ startMin: 930, durationMin: 15, task: r.id })
    expect(saved(r.id!)).toMatchObject({ title: 'Kupić baterie', day: today(), block: block!.id, doDate: null })
    expect(await hub.quickUndo(r.batch)).toEqual({ ok: true, error: null, undone: 1, kept: 0 })
    expect(blocks(today())).toEqual([])
    expect(existsSync(join(dir, paths.record('request', r.id!)))).toBe(false)
  })

  it('„Na oś” na jutro („Jutro” w tytule): „Wykonać” jutro i blok jutro; godzina już miniona – zapisane bez bloku z powodem', async () => {
    const tomorrow = addDays(today(), 1)
    const r = await hub.quickAdd('Umowa @jutro', { at: { date: tomorrow, startMin: 9 * 60 } })
    expect(saved(r.id!)).toMatchObject({ doDate: tomorrow, day: tomorrow })
    expect(blocks(tomorrow)).toHaveLength(1)
    const late = await hub.quickAdd('Spóźnione', { at: { date: today(), startMin: 9 * 60 } })
    expect(late).toMatchObject({ ok: true, notPlaced: 'ta godzina już minęła' })
    expect(blocks(today())).toEqual([])
  })

  it('z mostu telefonu bierze tylko pola właściwego rodzaju', () => {
    expect(quickExtraFrom({ priority: 'p2', at: { date: '2026-11-12', startMin: 930 } })).toEqual({ priority: 'p2', at: { date: '2026-11-12', startMin: 930 } })
    expect(quickExtraFrom({ priority: 'p9', at: { date: 'jutro', startMin: 930 } })).toBeUndefined()
    expect(quickExtraFrom({ at: { date: '2026-11-12', startMin: 9.5 } })).toBeUndefined()
    expect(quickExtraFrom(undefined)).toBeUndefined()
  })
})
