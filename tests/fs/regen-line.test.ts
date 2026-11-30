/**
 * „Skończono: <nazwa> · Cofnij” po samoczynnym końcu regeneracji przy komputerze (D667) – pasek pulpitu z prawdziwym folderem danych.
 * D693: w 1.39.0 samoczynny koniec jest wyłączony (`REGEN_AUTO_END`); ten plik włącza przełącznik dla siebie (`vi.mock`), żeby linia paska
 * na 1.40.0 nie zgniła. Pomocnik `make` – okrojony z `widget.test.ts`.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'

// D693: the rule behind its switch, on for this file only (each test file has its own modules).
vi.mock('@shared/engine/regenAutoEnd', () => ({ REGEN_AUTO_END: true }))

const DAY = '2026-10-21'
let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-regen-line-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

/** The bar of computer „pca” over the data folder, with a wall clock the test sets (the monotonic one goes with it). */
async function make(o: { from?: number } = {}) {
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
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '0.4.0', clock: { wall: () => clock.now, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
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
  return { folder, clock, w, at: (min: number) => (clock.now = placeLogical(DAY, min)) }
}

describe('„Skończono: <nazwa> · Cofnij” po samoczynnym końcu regeneracji przy komputerze (D667)', () => {
  /** „Gra” (a regeneration at the computer – the variant „gra”) 14:00–14:30, „Maile” at 15:00. */
  const regenDay = () =>
    writeFileSync(
      join(dataDir, paths.day(DAY)),
      JSON.stringify({
        schema: 1,
        date: DAY,
        sessions: { londyn: 'no', ny: 'no' },
        blocks: [
          { id: 'r', categoryId: 'regeneracja', variantId: 'gra', name: 'Gra', startMin: 14 * 60, durationMin: 30, fixed: false, origin: 'user' },
          { id: 'w', categoryId: 'inne', name: 'Maile', startMin: 15 * 60, durationMin: 30, fixed: false, origin: 'user' }
        ]
      })
    )
  const regenLine = (w: WidgetEngine) => w.current().lines.find((l) => l.id.startsWith('regenPlan:')) ?? null

  it('o planowanym końcu: linia „Skończono: Gra · Cofnij” pierwsza; „Cofnij” – regeneracja biegnie dalej, linia znika', async () => {
    regenDay()
    const { w, folder, at, clock } = await make({ from: placeLogical(DAY, 14 * 60) })
    await folder.timerClick({ a: 'start', block: 'r' })
    at(14 * 60 + 30)
    await folder.check()
    expect((await folder.timer(DAY)).fg).toBeNull()
    await w.refresh()
    expect(w.current().lines[0]).toEqual({ id: expect.stringMatching(/^regenPlan:/), text: 'Skończono: Gra', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false })
    clock.now += 2_000
    await w.act('line', `${regenLine(w)!.id}|undo`, 'bar')
    expect((await folder.timer(DAY)).fg?.info.id).toBe('r')
    expect(regenLine(w)).toBeNull()
  })

  it('linia stoi do 10 s; po starcie innego bloku jej nie ma (koniec zostaje)', async () => {
    regenDay()
    const { w, folder, at, clock } = await make({ from: placeLogical(DAY, 14 * 60) })
    await folder.timerClick({ a: 'start', block: 'r' })
    at(14 * 60 + 30)
    await folder.check()
    await w.refresh()
    expect(regenLine(w)?.text).toBe('Skończono: Gra')
    clock.now += 9_000
    await w.refresh()
    expect(regenLine(w)).not.toBeNull()
    // Another block begun: „Cofnij” would run the regeneration beside it – no line.
    await folder.timerClick({ a: 'start', block: 'w' })
    await w.refresh()
    expect(regenLine(w)).toBeNull()
    expect((await folder.readDay(DAY)).events.some((e) => e.k === 'block.end' && (e as { autoRule?: string }).autoRule === 'regenPlan')).toBe(true)
  })

  it('linia znika po 10 s; koniec zobaczony ponad 60 s po nim (restart, synchronizacja) – bez linii, tylko na liście', async () => {
    regenDay()
    const { w, folder, at, clock } = await make({ from: placeLogical(DAY, 14 * 60) })
    await folder.timerClick({ a: 'start', block: 'r' })
    at(14 * 60 + 30)
    await folder.check()
    await w.refresh()
    clock.now += 10_001
    await w.refresh()
    expect(regenLine(w)).toBeNull()
    // Another bar that sees it first 2 min after it.
    const late = await make({ from: placeLogical(DAY, 14 * 60 + 32) })
    await late.w.refresh()
    expect(regenLine(late.w)).toBeNull()
    expect(late.w.current().autos.items.some((x) => x.text === 'Skończono: Gra')).toBe(true)
  })
})
