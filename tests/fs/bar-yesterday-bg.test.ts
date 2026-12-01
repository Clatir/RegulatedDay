/**
 * D715 (1), the error of „pusty pasek”: a flexible block begun yesterday IN THE BACKGROUND (nothing ends it – D708) held the bar on yesterday
 * (`barActiveDay`: `t.bg.length`), past its bedtime – the night: an empty bar, today's block begun in the window not seen. Now: a block running today
 * – the bar shows today; yesterday's block behind never holds the bar; yesterday's block in front through 04:00 holds it until something runs today.
 * The clicks of the bar without a day choose the same way (`timerClick`).
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { timerNow } from '@shared/engine/timer'
import { engineView } from '@shared/engineView'
import { RULES_VERSION } from '@shared/model/events'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'

const Y = '2026-11-30'
const T = '2026-12-01'
let root: string
afterEach(() => rmSync(root, { recursive: true, force: true }))

const day = (date: string, blocks: object[]) => JSON.stringify({ schema: 1, date, blocks })
// A lecture records on this computer (it holds sleep here whoever leads).
const flex = (id: string, startMin: number, durationMin: number, categoryId = 'inne') => ({ id, categoryId, startMin, durationMin, fixed: false, origin: 'user', name: id, ...(categoryId === 'wyklad' ? { recorder: 'pca' } : {}) })
const planned = (durationMin: number, categoryId = 'inne') => ({ name: null, task: null, routine: null, requests: [], categoryId, variantId: null, durationMin, fixed: false, costs: null, routineCosts: null, bgCostPct: null })

/**
 * Yesterday's block `wy` (of `cat`; „inne” – nothing against sleep) begun at `y` (behind or in front), today's `dz` begun at `t` (or not) and ended at
 * `tEnd` (or not); the folder at `now`.
 */
async function folderWith(o: { y: number; bg: boolean; t: number | null; tEnd?: number; now: number; cat?: string }) {
  root = mkdtempSync(join(tmpdir(), 'rd-bgy-'))
  const dir = join(root, 'data')
  mkdirSync(join(dir, 'days', '2026'), { recursive: true })
  writeFileSync(join(dir, paths.day(Y)), day(Y, [flex('wy', 20 * 60, 15, o.cat)]))
  writeFileSync(join(dir, paths.day(T)), day(T, [flex('dz', 10 * 60, 60)]))
  let n = 0
  const line = (date: string, e: object, at: number) => JSON.stringify({ id: `pca-${n}`, c: 'pca', n: n++, t: at, l: at, v: RULES_VERSION, day: date, dom: 'timer', ...e })
  mkdirSync(join(dir, paths.logDir(Y)), { recursive: true })
  writeFileSync(join(dir, paths.log(Y, 'pca')), `${line(Y, { k: 'block.start', block: 'wy', at: o.y, bg: o.bg, planned: planned(15, o.cat), confirmUntil: null, how: 'click' }, o.y)}\n`)
  if (o.t != null) {
    mkdirSync(join(dir, paths.logDir(T)), { recursive: true })
    const end = o.tEnd != null ? `${line(T, { k: 'block.end', block: 'dz', at: o.tEnd, done: true, rule: null }, o.tEnd)}\n` : ''
    writeFileSync(join(dir, paths.log(T, 'pca')), `${line(T, { k: 'block.start', block: 'dz', at: o.t, bg: false, planned: planned(60), confirmUntil: null, how: 'click' }, o.t)}\n${end}`)
  }
  const now = o.now
  return DataFolder.open({ fs: nodeFs, dataDir: dir, stateDir: join(root, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '1.43.0', clock: { wall: () => now, mono: () => now }, holidays: marketDay, oneDriveRunning: () => true })
}

const viewOf = (m: Awaited<ReturnType<DataFolder['widgetModel']>>, now: number) =>
  engineView({ ctx: m.ctx, state: m.state, energy: m.energy, activity: m.activity, now, name: (b) => b.name ?? '', care: { waterOn: false, waterEveryMin: 60, breakAfterMin: 0, solitudeAfterMin: 0 }, modePrefs: { sessionMode: false, classMode: false } as never, pending: null })

describe('D715 (1): dzień paska po 04:00', () => {
  it('blok w tle z wczoraj nie zasłania dzisiejszego bloku w pasku', async () => {
    const tAt = placeLogical(T, 10 * 60 + 23)
    const now = tAt + 5 * 60_000
    const folder = await folderWith({ y: placeLogical(Y, 19 * 60 + 15), bg: true, t: tAt, now })
    const m = await folder.widgetModel(now)
    const t = timerNow(m.state)
    const v = viewOf(m, now)
    expect(m.state.grid.date).toBe(T)
    expect(t.fg?.info.id).toBe('dz')
    expect(v.night).toBe(false)
    expect(v.block?.name).toBe('dz')
    expect(v.buttons.pause).toBe(true)
    // A click of the bar without a day – the same day: „Pauza” pauses today's block.
    expect((await folder.timerClick({ a: 'pause' })).ok).toBe(true)
    expect(timerNow((await folder.widgetModel(now)).state).fg).toBeNull()
  })

  it('blok w tle z wczoraj, dziś nic nie biegnie – pasek pokazuje dziś (blok w tle nie trzyma paska)', async () => {
    const now = placeLogical(T, 9 * 60)
    const folder = await folderWith({ y: placeLogical(Y, 19 * 60 + 15), bg: true, t: null, now })
    const m = await folder.widgetModel(now)
    expect(m.state.grid.date).toBe(T)
    expect(viewOf(m, now).night).toBe(false)
  })

  it('blok z przodu z wczoraj przez 04:00 trzyma pasek, dopóki dziś nic nie biegnie', async () => {
    const now = placeLogical(T, 4 * 60 + 20)
    const held = await folderWith({ y: placeLogical(Y, 23 * 60 + 30), bg: false, t: null, now })
    const m = await held.widgetModel(now)
    expect(m.state.grid.date).toBe(Y)
    expect(timerNow(m.state).fg?.info.id).toBe('wy')
    rmSync(root, { recursive: true, force: true })
    const begun = await folderWith({ y: placeLogical(Y, 23 * 60 + 30), bg: false, t: placeLogical(T, 4 * 60 + 10), now })
    expect((await begun.widgetModel(now)).state.grid.date).toBe(T)
  })

  it('przegląd xhigh r4: wczorajszy z przodu od 23:30, dziś start 04:20 i koniec 10:00 – pasek dalej na dziś (nie wraca na wczoraj)', async () => {
    const now = placeLogical(T, 10 * 60 + 30)
    const folder = await folderWith({ y: placeLogical(Y, 23 * 60 + 30), bg: false, t: placeLogical(T, 4 * 60 + 20), tEnd: placeLogical(T, 10 * 60), now })
    expect((await folder.widgetModel(now)).state.grid.date).toBe(T)
    // Nothing of now on the day before (it holds no bar): no block running for the app (`anyBlockRunning`).
    expect(await folder.anyBlockRunning(now)).toBe(false)
  })
})

describe('D715 (przegląd xhigh r4): wczorajszy blok, który nie trzyma paska, nie jest blokiem „teraz” (`anyBlockRunning`, `powerNeed`)', () => {
  it('wczorajszy blok w tle (wykład – trzymałby uśpienie) – nic nie biegnie, nic nie trzyma uśpienia', async () => {
    const now = placeLogical(T, 9 * 60)
    const folder = await folderWith({ y: placeLogical(Y, 19 * 60 + 15), bg: true, t: null, now, cat: 'wyklad' })
    expect(await folder.anyBlockRunning(now)).toBe(false)
    expect(await folder.powerNeed(null, now)).toMatchObject({ system: false, display: false })
  })

  it('wczorajszy wykład z przodu przez 04:00, dziś nic – biegnie i trzyma uśpienie', async () => {
    const now = placeLogical(T, 4 * 60 + 20)
    const folder = await folderWith({ y: placeLogical(Y, 23 * 60 + 30), bg: false, t: null, now, cat: 'wyklad' })
    expect(await folder.anyBlockRunning(now)).toBe(true)
    expect((await folder.powerNeed(null, now)).system).toBe(true)
  })
})

describe('D715 (kontrola high): nieczytelny log dziś nie przełącza paska na wczoraj', () => {
  /** The day the bar chooses now (`barActiveDay`). */
  const barDayOf = async (folder: DataFolder, now: number) => (await (folder as unknown as { barActiveDay: (n: number) => Promise<{ day: string }> }).barActiveDay(now)).day

  it('dziś coś się zaczęło, potem odczyt dzisiejszego logu się nie udaje – pasek zostaje na dziś (ostatnia znana odpowiedź)', async () => {
    const now = placeLogical(T, 10 * 60 + 30)
    const folder = await folderWith({ y: placeLogical(Y, 23 * 60 + 30), bg: false, t: placeLogical(T, 4 * 60 + 20), tEnd: placeLogical(T, 10 * 60), now })
    expect(await barDayOf(folder, now)).toBe(T)
    const read = folder.log.readDay.bind(folder.log)
    folder.log.readDay = (d) => (d === T ? Promise.reject(new Error('EBUSY')) : read(d))
    expect(await barDayOf(folder, now)).toBe(T)
  })

  it('odczyt dzisiejszego logu nie udaje się od początku – pasek na dziś, nie na wczoraj', async () => {
    const now = placeLogical(T, 4 * 60 + 30)
    const folder = await folderWith({ y: placeLogical(Y, 23 * 60 + 30), bg: false, t: null, now })
    const read = folder.log.readDay.bind(folder.log)
    folder.log.readDay = (d) => (d === T ? Promise.reject(new Error('EBUSY')) : read(d))
    expect(await barDayOf(folder, now)).toBe(T)
  })

  it('dziś nic się nie zaczęło (odczyt udany), potem odczyt się nie udaje – wczoraj trzyma pasek jak przed chwilą', async () => {
    const now = placeLogical(T, 4 * 60 + 30)
    const folder = await folderWith({ y: placeLogical(Y, 23 * 60 + 30), bg: false, t: null, now })
    expect(await barDayOf(folder, now)).toBe(Y)
    const read = folder.log.readDay.bind(folder.log)
    folder.log.readDay = (d) => (d === T ? Promise.reject(new Error('EBUSY')) : read(d))
    expect(await barDayOf(folder, now)).toBe(Y)
  })
})
