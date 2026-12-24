/**
 * D1044, D1046 (T5996, T5999) – pasek pulpitu z prawdziwym folderem danych: „Dalej?” bloku w tle po „Cofnij” jego końca według planu („Skończyłem”
 * kończy ten blok, nie ten z przodu) i zapowiedź startu samoczynnego z „Nie zaczynaj” / „Cofnij”. Pomocnik `make` – jak w `regen-line.test.ts`.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs, type DataFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'

const DAY = '2026-10-21'
let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-self-run-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const writeDay = (blocks: unknown[]) => writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify({ schema: 1, date: DAY, sessions: { londyn: 'no', ny: 'no' }, blocks }))

/** The bar of computer „pca” over the data folder, with a wall clock the test sets (the monotonic one goes with it). */
async function make(o: { from?: number; fs?: (clock: { now: number }) => DataFs; idle?: { s: number } } = {}) {
  const clock = {
    wall: o.from ?? placeLogical(DAY, 10 * 60),
    mono: 0,
    get now(): number {
      return this.wall
    },
    set now(v: number) {
      this.mono += Math.max(0, v - this.wall)
      this.wall = v
    }
  }
  const idle = o.idle ?? { s: 0 }
  const folder = await DataFolder.open({ idleSeconds: () => idle.s, fs: o.fs ? o.fs(clock) : nodeFs, dataDir, stateDir: join(root, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '0.4.0', clock: { wall: () => clock.now, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
  const w = new WidgetEngine({
    folder: () => folder,
    timer: async (c) => {
      const r = await folder.timerClick(c as never)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(!r.ok && r.code ? { code: r.code } : {}), ...(!r.ok && r.front ? { front: r.front } : {}), ...(r.wrote ? { wrote: r.wrote } : {}) }
    },
    edit: async (entries) => (await folder.edit(entries.map((e) => ({ ...e, edits: e.edits.map((x) => ({ ...x, path: x.path.map(String) })) })))).map((x) => ({ status: x.status })),
    answer: async (id, a, v) => {
      const r = await folder.answer(id, a, v)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(!r.ok && r.code ? { code: r.code } : {}) }
    },
    seen: (ids, how) => folder.markSeen(ids, how),
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: true, hardEnd: true, reserve: true, reminders: true }),
    notify: () => true,
    showMain: () => undefined,
    emit: () => undefined,
    log: () => undefined,
    now: () => clock.now,
    mono: () => clock.mono,
    batterySaver: () => false,
    backup: () => null
  })
  return { folder, clock, w, idle, at: (min: number) => (clock.now = placeLogical(DAY, min)) }
}

describe('D1044 – „Dalej?” bloku w tle w pasku', () => {
  it('po „Cofnij” końca wykładu w tle: linia „Wykład – Dalej?”; „Skończyłem” kończy wykład, blok z przodu biegnie dalej', async () => {
    writeDay([
      { id: 'a', categoryId: 'inne', name: 'Maile', startMin: 9 * 60 + 30, durationMin: 150, fixed: false, origin: 'user' },
      { id: 'L', categoryId: 'wyklad', name: 'Wykład', startMin: 10 * 60, durationMin: 60, fixed: true, origin: 'user' }
    ])
    const { w, folder, at, clock } = await make({ from: placeLogical(DAY, 9 * 60 + 30) })
    await folder.timerClick({ a: 'start', block: 'a' })
    at(10 * 60)
    await folder.check()
    at(11 * 60 + 1)
    await folder.check()
    const end = (await folder.readDay(DAY)).events.find((e) => e.k === 'block.end' && (e as { block?: string }).block === 'L' && (e as { autoRule?: string }).autoRule === 'plan')!
    at(11 * 60 + 5)
    expect((await folder.timerClick({ a: 'undo', target: end.id })).ok).toBe(true)
    clock.now += 1_000
    await w.refresh()
    const line = w.current().lines.find((l) => l.id.startsWith(`next:${DAY}:L:`))
    expect(line).toMatchObject({ text: 'Wykład – Dalej?', actions: [{ id: 'finish', label: 'Skończyłem' }, { id: 'extend', label: 'Przedłuż +15' }], dot: true })
    // The bar's own „Dalej?” stays the one of the block in front (none yet – its planned end is ahead).
    expect(w.current().question).toBeNull()
    await w.act('line', `${line!.id}|finish`, 'bar')
    const t = await folder.timer(DAY)
    expect(t.fg?.info.id).toBe('a')
    expect(t.bg.map((b) => b.info.id)).toEqual([])
  })
})

describe('D1046 – zapowiedź startu samoczynnego w pasku', () => {
  it('5 min przed: cicha linia z „Nie zaczynaj”; kliknięta – „nie zacznie się sam · Cofnij”; „Cofnij” – znów zapowiedź', async () => {
    writeDay([{ id: 'b', categoryId: 'inne', name: 'Maile', startMin: 10 * 60, durationMin: 30, fixed: false, origin: 'user', autoStart: true }])
    const { w, clock } = await make({ from: placeLogical(DAY, 9 * 60 + 56) })
    await w.refresh()
    const id = `autoStart:${DAY}:b`
    const line = () => w.current().lines.find((l) => l.id === id) ?? null
    expect(line()).toMatchObject({ text: 'Maile – zacznie się sam o 10:00', actions: [{ id: 'skip', label: 'Nie zaczynaj' }], dot: false })
    await w.act('line', `${id}|skip`, 'bar')
    expect(line()).toMatchObject({ text: 'Maile – nie zacznie się sam o 10:00', actions: [{ id: 'unskip', label: 'Cofnij' }] })
    clock.now += 2_000
    await w.act('line', `${id}|unskip`, 'bar')
    expect(line()?.text).toBe('Maile – zacznie się sam o 10:00')
  })
})
