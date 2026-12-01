/**
 * „Skończono: <nazwa> · Cofnij” po samoczynnym końcu regeneracji przy komputerze (D667) – pasek pulpitu z prawdziwym folderem danych.
 * R1 (D699): koniec pisze komputer, przy którym jesteś – linia liczy spóźnienie od chwili zapisu końca. Pomocnik `make` – okrojony
 * z `widget.test.ts`.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { RULES_VERSION } from '@shared/model/events'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs, type DataFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'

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

  it('linia liczy spóźnienie od zapisu końca (R1): pierwszy przebieg 50 s po zerze, pasek widzi go 70 s po zerze – linia stoi', async () => {
    regenDay()
    const { w, folder, at, clock } = await make({ from: placeLogical(DAY, 14 * 60) })
    await folder.timerClick({ a: 'start', block: 'r' })
    at(14 * 60 + 30)
    // The scheduler's sample of input at the zero (`sampleAt`).
    folder.noteSample(0)
    clock.now += 50_000
    await folder.check()
    expect((await folder.timer(DAY)).fg).toBeNull()
    clock.now += 20_000
    await w.refresh()
    expect(regenLine(w)?.text).toBe('Skończono: Gra')
  })

  it('komputer, który nie prowadzi, zapisuje koniec sam (jest przy nim), a jego termin to zero odliczania (R1, D699)', async () => {
    regenDay()
    // pcb leads (newer rules, present all the time) – pca, where you are, does not.
    mkdirSync(join(dataDir, '.presence'), { recursive: true })
    const pcb = (t: number) =>
      writeFileSync(join(dataDir, '.presence', 'pcb.json'), JSON.stringify({ format: 1, computer: 'pcb', name: 'PC B', appVersion: '9.0.0', rulesVersion: RULES_VERSION + 1, versions: [], lastPresence: t, lastUse: t, state: 'used', seenLeader: 'pcb', settled: true, lastEvents: {}, writtenAt: t }))
    pcb(placeLogical(DAY, 14 * 60))
    const { folder, at, clock } = await make({ from: placeLogical(DAY, 14 * 60) })
    await folder.timerClick({ a: 'start', block: 'r' })
    at(14 * 60 + 10)
    pcb(clock.now)
    const before = await folder.check()
    expect(before.leader.iLead).toBe(false)
    expect(before.nextAt).toBe(placeLogical(DAY, 14 * 60 + 30))
    expect(before.sampleAt).toBe(placeLogical(DAY, 14 * 60 + 30))
    at(14 * 60 + 30)
    // The scheduler's sample of input at the zero (`sampleAt`).
    folder.noteSample(0)
    clock.now += 1_000
    pcb(clock.now)
    const r = await folder.check()
    expect(r.leader.iLead).toBe(false)
    expect((await folder.timer(DAY)).fg).toBeNull()
    expect((await folder.readDay(DAY)).events.filter((e) => e.k === 'block.end' && (e as { autoRule?: string }).autoRule === 'regenPlan').map((e) => e.c)).toEqual(['pca'])
  })

  /** pcb leads (newer rules, present at `t`) – pca, where you are, does not. */
  const pcbLeads = (t: number) => {
    mkdirSync(join(dataDir, '.presence'), { recursive: true })
    writeFileSync(join(dataDir, '.presence', 'pcb.json'), JSON.stringify({ format: 1, computer: 'pcb', name: 'PC B', appVersion: '9.0.0', rulesVersion: RULES_VERSION + 1, versions: [], lastPresence: t, lastUse: t, state: 'used', seenLeader: 'pcb', settled: true, lastEvents: {}, writtenAt: t }))
  }

  it('przebieg, który trwał ponad minutę po zerze (zegar w trakcie 14:31:11), nie pisze końca – liczy się zegar w chwili zapisu (review r1, T3291)', async () => {
    regenDay()
    let slow = false
    const { folder, at, clock } = await make({
      from: placeLogical(DAY, 14 * 60),
      fs: (c) => ({
        ...nodeFs,
        list: async (abs) => {
          if (slow && abs.replace(/\\/g, '/').endsWith(paths.logDir(DAY))) {
            slow = false
            c.now += 70_000
          }
          return nodeFs.list(abs)
        }
      })
    })
    await folder.timerClick({ a: 'start', block: 'r' })
    at(14 * 60 + 30)
    clock.now += 1_000
    slow = true
    await folder.check()
    expect((await folder.readDay(DAY)).events.some((e) => e.k === 'block.end')).toBe(false)
    expect((await folder.timer(DAY)).fg?.info.id).toBe('r')
  })

  it('komputer, który nie prowadzi, z biegnącym blokiem pracy: nie liczy dnia (tylko fakty) – review r1', async () => {
    regenDay()
    pcbLeads(placeLogical(DAY, 15 * 60))
    const { folder, at, clock } = await make({ from: placeLogical(DAY, 15 * 60) })
    await folder.timerClick({ a: 'start', block: 'w' })
    at(15 * 60 + 10)
    pcbLeads(clock.now)
    const days = vi.spyOn(folder as unknown as { dayContext: (...a: unknown[]) => unknown }, 'dayContext')
    const r = await folder.check()
    expect(r.leader.iLead).toBe(false)
    expect(days).not.toHaveBeenCalled()
  })

  it('komputer, który nie prowadzi, z regeneracją daleko od zera: nie liczy dnia, a termin to zero (z faktów)', async () => {
    regenDay()
    pcbLeads(placeLogical(DAY, 14 * 60))
    const { folder, at, clock } = await make({ from: placeLogical(DAY, 14 * 60) })
    await folder.timerClick({ a: 'start', block: 'r' })
    at(14 * 60 + 10)
    pcbLeads(clock.now)
    const days = vi.spyOn(folder as unknown as { dayContext: (...a: unknown[]) => unknown }, 'dayContext')
    const r = await folder.check()
    expect(r.nextAt).toBe(placeLogical(DAY, 14 * 60 + 30))
    expect(days).not.toHaveBeenCalled()
  })

  it('pasek przy zegarze innego komputera daleko z przodu (komputer nie pisze końca): „Dalej?” od zera, bez ukrywania (review r1)', async () => {
    regenDay()
    const { w, folder, at, clock } = await make({ from: placeLogical(DAY, 14 * 60) })
    await folder.timerClick({ a: 'start', block: 'r' })
    at(14 * 60 + 30)
    // The scheduler's sample of input at the zero (`sampleAt`).
    folder.noteSample(0)
    clock.now += 5_000
    ;(folder as unknown as { dayAhead: boolean }).dayAhead = true
    await w.refresh()
    expect(w.current().question?.text ?? null).toBe('Dalej?')
    ;(folder as unknown as { dayAhead: boolean }).dayAhead = false
    await w.refresh()
    expect(w.current().question?.text ?? null).toBeNull()
  })

  describe('„przy komputerze” – wejście systemowe w chwili zapisu (review r2, T3290)', () => {
    const ends = async (folder: DataFolder) => (await folder.readDay(DAY)).events.filter((e) => e.k === 'block.end' && (e as { autoRule?: string }).autoRule === 'regenPlan').length

    it('ostatnie wejście 4 min przed zerem: koniec', async () => {
      regenDay()
      const { folder, at, clock, idle } = await make({ from: placeLogical(DAY, 14 * 60) })
      await folder.timerClick({ a: 'start', block: 'r' })
      at(14 * 60 + 30)
      folder.noteSample(4 * 60)
      clock.now += 1_000
      idle.s = 4 * 60 + 1
      await folder.check()
      expect(await ends(folder)).toBe(1)
    })

    it('bez wejścia od 6 min (log bez luk): nic – pasek pyta „Dalej?”', async () => {
      regenDay()
      const { folder, w, at, clock, idle } = await make({ from: placeLogical(DAY, 14 * 60) })
      await folder.timerClick({ a: 'start', block: 'r' })
      at(14 * 60 + 30)
      clock.now += 1_000
      idle.s = 6 * 60 + 1
      await folder.check()
      expect(await ends(folder)).toBe(0)
      clock.now += 4_000
      await w.refresh()
      expect(w.current().question?.text ?? null).toBe('Dalej?')
    })

    it('wybudzony klawiszem 14:29 (uśpiony od 14:10) i praca: koniec o 14:30', async () => {
      regenDay()
      const { folder, at, clock, idle } = await make({ from: placeLogical(DAY, 14 * 60) })
      await folder.timerClick({ a: 'start', block: 'r' })
      at(14 * 60 + 29)
      folder.unsettle('wake', placeLogical(DAY, 14 * 60 + 10))
      at(14 * 60 + 30)
      folder.noteSample(1)
      clock.now += 1_000
      idle.s = 2
      await folder.check()
      expect(await ends(folder)).toBe(1)
    })
  })

  describe('obecność ustalona w chwili zera (review r3)', () => {
    const ends = async (folder: DataFolder) => (await folder.readDay(DAY)).events.filter((e) => e.k === 'block.end' && (e as { autoRule?: string }).autoRule === 'regenPlan').length

    it('wejście tylko po zerze (ostatnie przed nim 14:20, ruch myszy 14:30:30): nic – pasek pyta „Dalej?”', async () => {
      regenDay()
      const { folder, w, at, clock, idle } = await make({ from: placeLogical(DAY, 14 * 60) })
      await folder.timerClick({ a: 'start', block: 'r' })
      folder.noteInput(placeLogical(DAY, 14 * 60 + 20), true)
      at(14 * 60 + 30)
      clock.now += 31_000
      folder.noteInput(clock.now - 1_000, true)
      idle.s = 1
      await folder.check()
      expect(await ends(folder)).toBe(0)
      await w.refresh()
      expect(w.current().question?.text ?? null).toBe('Dalej?')
    })

    it('uśpiony w chwili zera (14:29:30–14:30:20), wybudzony klawiszem: nic, choć przebieg w 60 s po zerze (D699)', async () => {
      regenDay()
      const { folder, at, clock, idle } = await make({ from: placeLogical(DAY, 14 * 60) })
      await folder.timerClick({ a: 'start', block: 'r' })
      at(14 * 60 + 29)
      folder.noteInput(clock.now, true)
      clock.now += 30_000
      folder.suspend()
      at(14 * 60 + 30)
      clock.now += 20_000
      folder.unsettle('wake')
      folder.noteInput(clock.now, true)
      idle.s = 0
      clock.now += 1_000
      await folder.check()
      expect(await ends(folder)).toBe(0)
    })

    it('„Dalej?” w 60 s po zerze (nikogo przy zerze): kliknięcie odpowiedzi jest wejściem, a odpowiedź działa', async () => {
      regenDay()
      const { folder, w, at, clock, idle } = await make({ from: placeLogical(DAY, 14 * 60) })
      await folder.timerClick({ a: 'start', block: 'r' })
      folder.noteInput(placeLogical(DAY, 14 * 60 + 20), true)
      at(14 * 60 + 30)
      clock.now += 5_000
      idle.s = 10 * 60
      await w.refresh()
      const q = w.current().question
      expect(q?.text ?? null).toBe('Dalej?')
      // The click: input now.
      clock.now += 5_000
      folder.noteInput(clock.now, false)
      idle.s = 0
      const r = await folder.answer(q!.id, 'extend', 15)
      expect(r.ok).toBe(true)
      expect((await folder.timer(DAY)).fg?.info.id).toBe('r')
      expect(await ends(folder)).toBe(0)
    })
  })

  describe('czuwanie i wejście w chwili zera (review r4)', () => {
    const ends = async (folder: DataFolder) => (await folder.readDay(DAY)).events.filter((e) => e.k === 'block.end' && (e as { autoRule?: string }).autoRule === 'regenPlan').length
    /** The input tracker's reading (every 5 s): idle seconds now (a code without readings – nothing). */
    const sample = (folder: DataFolder, idle: number) => (folder as unknown as { noteSample?: (idle: number) => void }).noteSample?.(idle)

    it('sen bez „suspend” przez zero (ostatnie bicie 14:29:50, pierwsze po nim 14:30:40): nic – przerwa w biciu to sen', async () => {
      regenDay()
      const { folder, at, clock, idle } = await make({ from: placeLogical(DAY, 14 * 60) })
      await folder.timerClick({ a: 'start', block: 'r' })
      at(14 * 60 + 29)
      clock.now += 50_000
      folder.noteInput(clock.now, true)
      sample(folder, 0)
      clock.now += 50_000
      idle.s = 0
      await folder.check()
      expect(await ends(folder)).toBe(0)
    })

    it('wejście od 14:29:58 i dalej po zerze (bicie 14:29:56 bez wejścia, próbka w zerze 14:30:00,2 z wejściem): koniec', async () => {
      regenDay()
      const { folder, at, clock, idle } = await make({ from: placeLogical(DAY, 14 * 60) })
      await folder.timerClick({ a: 'start', block: 'r' })
      at(14 * 60 + 29)
      clock.now += 56_000
      sample(folder, 600)
      at(14 * 60 + 30)
      clock.now += 200
      folder.noteInput(clock.now, true)
      sample(folder, 0)
      clock.now += 850
      idle.s = 0
      await folder.check()
      expect(await ends(folder)).toBe(1)
    })

    it('zegar systemu cofnięty o godzinę (zegar zdarzeń bez zmiany): wejście 14:29:50 liczy się w czasie zdarzeń – koniec', async () => {
      regenDay()
      const { folder, at, clock, idle } = await make({ from: placeLogical(DAY, 14 * 60) })
      await folder.timerClick({ a: 'start', block: 'r' })
      at(14 * 60 + 29)
      clock.now += 50_000
      // The wall clock set back an hour – the monotonic one goes on (the folder's clock of events follows it).
      clock.wall -= 3_600_000
      folder.noteInput(clock.wall, true)
      sample(folder, 0)
      clock.mono += 11_000
      clock.wall += 11_000
      idle.s = 0
      await folder.check()
      expect(await ends(folder)).toBe(1)
    })

    it('przegląd r3: uśpiony 14:00:00, wybudzony 14:00:01, zegar cofnięty o 3 s – wejście z czasem nie późniejszym niż chwila snu się nie liczy: w zerze 14:01 nic', async () => {
      regenDay()
      const { folder, clock, idle } = await make({ from: placeLogical(DAY, 13 * 60 + 30) })
      clock.now = placeLogical(DAY, 13 * 60 + 31)
      await folder.timerClick({ a: 'start', block: 'r' })
      clock.now = placeLogical(DAY, 14 * 60)
      folder.suspend()
      clock.now = placeLogical(DAY, 14 * 60) + 1_000
      folder.unsettle('wake')
      // The wall clock goes back 3 s (the monotonic one does not); the scheduler tells it – the sleep's instant never moves back.
      clock.wall -= 3_000
      folder.clockChanged()
      clock.now = placeLogical(DAY, 13 * 60 + 59) + 59_000
      folder.noteInput(clock.now, true)
      const lastInput = clock.now
      for (let ms = 0; ms <= 75_000; ms += 5_000) {
        clock.now = placeLogical(DAY, 13 * 60 + 59) + 59_000 + ms
        idle.s = Math.floor((clock.now - lastInput) / 1_000)
        sample(folder, idle.s)
      }
      await folder.check()
      expect(await ends(folder)).toBe(0)
    })

    it('uśpiony 14:00, wybudzony zadaniem 14:02 bez wejścia, zegar przeskakuje o 3 s: wejście sprzed snu (13:59) dalej się nie liczy – w zerze 14:03 nic (D705)', async () => {
      regenDay()
      const { folder, clock, idle } = await make({ from: placeLogical(DAY, 13 * 60 + 30) })
      clock.now = placeLogical(DAY, 13 * 60 + 33)
      await folder.timerClick({ a: 'start', block: 'r' })
      clock.now = placeLogical(DAY, 13 * 60 + 59)
      folder.noteInput(clock.now, true)
      sample(folder, 0)
      clock.now = placeLogical(DAY, 14 * 60)
      folder.suspend()
      clock.now = placeLogical(DAY, 14 * 60 + 2)
      folder.unsettle('wake')
      // The wall clock jumps 3 s (the monotonic one does not); the scheduler tells it.
      clock.wall += 3_000
      folder.clockChanged()
      const lastInput = placeLogical(DAY, 13 * 60 + 59) + 3_000
      for (let ms = 5_000; ms <= 65_000; ms += 5_000) {
        clock.now = placeLogical(DAY, 14 * 60 + 2) + 3_000 + ms
        idle.s = Math.floor((clock.now - lastInput) / 1_000)
        sample(folder, idle.s)
      }
      await folder.check()
      expect(await ends(folder)).toBe(0)
    })

    it('zegar systemu cofnięty o 30 min (`clockChanged` – zegar zdarzeń bierze go od nowa) po starcie aplikacji 14:20: gra 13:50–14:10, wejście 14:09:50 – koniec', async () => {
      // „Gra” 20 min: started at 13:50 by the clock set back, its zero 14:10 – before the observation's beginning by the old clock (14:20).
      writeFileSync(
        join(dataDir, paths.day(DAY)),
        JSON.stringify({ schema: 1, date: DAY, sessions: { londyn: 'no', ny: 'no' }, blocks: [{ id: 'r', categoryId: 'regeneracja', variantId: 'gra', name: 'Gra', startMin: 14 * 60, durationMin: 20, fixed: false, origin: 'user' }] })
      )
      const { folder, clock, idle } = await make({ from: placeLogical(DAY, 14 * 60 + 20) })
      clock.wall -= 30 * 60_000
      folder.clockChanged()
      await folder.timerClick({ a: 'start', block: 'r' })
      for (const sec of [40, 45, 50, 55]) {
        clock.now = placeLogical(DAY, 14 * 60 + 9) + sec * 1_000
        if (sec === 50) folder.noteInput(clock.now, true)
        sample(folder, sec >= 50 ? sec - 50 : 30)
      }
      clock.now = placeLogical(DAY, 14 * 60 + 10) + 1_000
      idle.s = 11
      await folder.check()
      expect(await ends(folder)).toBe(1)
    })

    it('wejście sprzed snu (14:27), samoczynne wybudzenie 14:29 bez dotyku: nic – „przy komputerze” to nie wejście sprzed snu (D705)', async () => {
      regenDay()
      const { folder, at, clock, idle } = await make({ from: placeLogical(DAY, 14 * 60) })
      await folder.timerClick({ a: 'start', block: 'r' })
      at(14 * 60 + 27)
      folder.noteInput(clock.now, true)
      sample(folder, 0)
      at(14 * 60 + 28)
      folder.suspend()
      at(14 * 60 + 29)
      folder.unsettle('wake')
      for (const sec of [5, 30, 55]) {
        at(14 * 60 + 29)
        clock.now += sec * 1_000
        sample(folder, 120 + sec)
      }
      at(14 * 60 + 30)
      clock.now += 1_000
      idle.s = 181
      await folder.check()
      expect(await ends(folder)).toBe(0)
    })

    it('aplikacja uruchomiona 14:30:10 z wejściem teraz (idle 0): nic – nie działała w chwili zera', async () => {
      regenDay()
      const first = await make({ from: placeLogical(DAY, 14 * 60) })
      await first.folder.timerClick({ a: 'start', block: 'r' })
      await first.folder.close()
      const { folder, clock } = await make({ from: placeLogical(DAY, 14 * 60 + 30) + 10_000 })
      clock.now += 1_000
      await folder.check()
      expect(await ends(folder)).toBe(0)
    })

    it('aplikacja uruchomiona 14:20, ostatnie wejście 14:10: nic', async () => {
      regenDay()
      const first = await make({ from: placeLogical(DAY, 14 * 60) })
      await first.folder.timerClick({ a: 'start', block: 'r' })
      await first.folder.close()
      const idle = { s: 600 }
      const { folder, at, clock } = await make({ from: placeLogical(DAY, 14 * 60 + 20), idle })
      for (const sec of [40, 45, 50, 55]) {
        at(14 * 60 + 29)
        clock.now += sec * 1_000
        idle.s = 19 * 60 + sec
        sample(folder, idle.s)
        folder.noteIdle()
      }
      at(14 * 60 + 30)
      clock.now += 1_000
      idle.s = 20 * 60 + 1
      await folder.check()
      expect(await ends(folder)).toBe(0)
    })
  })
})
