/**
 * A PC and the phone share the data folder through the simulated OneDrive (D800, D805, D809, T4001; delays of the sync, no faults – the
 * faults are the two computers' test): the phone leads only on the foreground with no PC present – it makes the day while the PC is
 * closed, the PC back takes the lead over from it (once the phone has handed it over, never two at once) and makes no second day; a phone
 * in the background leads nothing and the PC, started later, makes the day itself; the phone's files are no use of a computer – only its
 * first presence of the day (D822).
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { activityOf } from '@shared/engine/activity'
import { DataFolder, type CheckResult } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { planBlock, type Template } from '@shared/model/plan'
import { dayStart, placeLogical } from '@shared/time/day'
import { OneDriveSim, rng, type Side } from './onedrive'

const DATE = '2026-12-02'
const PH = 'iphone-a1b2c3'
const at = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number]
  return placeLogical(DATE, h * 60 + m)
}
/**
 * Kinds that say a computer was observed or had input or use (spec „Użycie komputera”) – never the phone's. Its first presence of the day is
 * no use of a computer (D822): the phone writes it.
 */
const AT_COMPUTER = new Set(['observe.from', 'observe.alive', 'observe.to', 'gap.open', 'gap.close'])

const template: Template = {
  id: 'zwykly',
  name: 'Zwykły',
  dayType: 'zwykly',
  weekdays: [],
  archived: false,
  versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [planBlock({ id: 'a1', categoryId: 'analiza', startMin: 9 * 60, durationMin: 60, origin: 'template' })] }]
}

/** The limit of each run (the disk is the slow part: much slower on a Windows desktop with an antivirus, as in two-computers.test.ts). */
const LIMIT_MS = process.env.CI ? 240_000 : 1_500_000

const roots: string[] = []
afterAll(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true })
})

interface Dev {
  side: Side
  device: 'pc' | 'phone'
  stateDir: string
  folder: DataFolder | null
  /** In use: the PC – input at it; the phone – on the foreground. */
  used: boolean
  results: Array<{ at: number; r: CheckResult }>
}

function world(seed: number) {
  const root = mkdtempSync(join(tmpdir(), 'rd-sim-phone-'))
  roots.push(root)
  let now = at('06:40')
  const mk = (name: string, host: string, device: 'pc' | 'phone'): Dev => ({
    side: { name, host, dir: join(root, name, 'RegulatedDay'), skew: 0 },
    device,
    stateDir: join(root, name, 'state'),
    folder: null,
    used: false,
    results: []
  })
  const pc = mk('pca', 'DESKTOP-A', 'pc')
  const phone = mk(PH, 'IPHONE', 'phone')
  for (const d of [pc, phone]) mkdirSync(d.side.dir, { recursive: true })
  writeFileSync(join(pc.side.dir, paths.settings), JSON.stringify({ schema: 1, settings: [{ id: 's1', from: '2026-01-01', at: null, patch: { transitionBufferMin: 0 } }] }))
  mkdirSync(join(pc.side.dir, 'templates'), { recursive: true })
  writeFileSync(join(pc.side.dir, paths.record('template', 'zwykly')), JSON.stringify(template))
  const sync = new OneDriveSim(pc.side, phone.side, { delay: [2_000, 20_000], cutTail: 0, swapOwnLog: 0, renameGap: 0 }, rng(seed))

  const open = async (d: Dev, previousRun: { lastAt: number; clean: boolean } | null = null) => {
    d.folder = await DataFolder.open({
      fs: nodeFs,
      dataDir: d.side.dir,
      stateDir: d.stateDir,
      computer: d.side.name,
      computerName: d.device === 'phone' ? 'iPhone' : 'PC A',
      appVersion: '1.48.0',
      clock: { wall: () => now, mono: () => now },
      holidays: (m, day) => marketDay(m, day),
      oneDriveRunning: () => true,
      previousRun,
      device: d.device
    })
  }
  /** The phone leaves the foreground: its presence says so at once (the host writes it before the app is suspended). */
  const background = async (d: Dev) => {
    d.used = false
    d.folder!.noteIdle()
    await d.folder!.presence.tick(true)
  }
  /** Time runs to `until` (ms): input every 30 s at the devices in use, the sync, every minute the checks of the open devices (side by side). */
  const run = async (until: number) => {
    for (; now <= until; now += 30_000) {
      for (const d of [pc, phone]) {
        if (!d.folder) continue
        if (d.used) d.folder.noteInput(now, d.device === 'pc')
        else if (d.device === 'pc') d.folder.noteIdle()
      }
      sync.tick(now)
      if (now % 60_000 === 0) {
        const devs = [pc, phone].filter((d) => d.folder)
        const rs = await Promise.all(devs.map((d) => d.folder!.check()))
        devs.forEach((d, i) => d.results.push({ at: now, r: rs[i]! }))
      }
    }
  }
  /** Quiet until everything has arrived. */
  const settleSync = async () => {
    for (let i = 0; i < 20 && !(sync.idle && i > 4); i++) {
      now += 30_000
      sync.tick(now)
    }
  }
  return {
    pc,
    phone,
    sync,
    open,
    background,
    run,
    settleSync,
    get now() {
      return now
    },
    set now(v: number) {
      now = v
    }
  }
}

const leads = (d: Dev, t: number) => d.results.find((x) => x.at === t)?.r.leader.iLead === true

describe('PC i telefon w jednym folderze (D805, D809)', () => {
  it('PC zamknięty – telefon na pierwszym planie tworzy dzień; PC wraca i przejmuje prowadzenie po oddaniu, bez drugiego dnia; potem prowadzi PC', { timeout: LIMIT_MS }, async () => {
    const w = world(20261202)
    const { pc, phone } = w
    // The PC runs for two minutes (not settled: no day) and is closed.
    await w.open(pc)
    await w.run(at('06:42'))
    await pc.folder!.close()
    pc.folder = null
    await w.run(at('06:45'))
    // The phone on the foreground: the only device present – it leads and makes the day.
    await w.open(phone)
    phone.used = true
    const front = w.now
    await w.run(at('07:05'))
    const phoneDay = (await phone.folder!.readDay(DATE)).events.filter((e) => e.k === 'day.create')
    expect(phoneDay).toHaveLength(1)
    expect(phoneDay[0]!.c).toBe(PH)
    expect(phone.results.filter((x) => x.at >= at('06:55')).every((x) => x.r.leader.iLead)).toBe(true)

    // The PC comes back (nobody at it: no presence there at all); the phone stays on the foreground.
    const back = w.now
    await w.open(pc, { lastAt: at('06:42'), clean: true })
    pc.used = false
    await w.run(at('07:40'))
    // Never two leading at once – the PC takes the lead only once the phone pointed at it.
    const both = pc.results.filter((x) => x.at >= back && leads(phone, x.at) && x.r.leader.iLead).map((x) => x.at)
    expect(both).toEqual([])
    // Waiting first (the phone leads), then the PC leads to the end; the phone never again.
    expect(pc.results.find((x) => x.at >= back)?.r.leader).toMatchObject({ leader: PH, iLead: false })
    const took = pc.results.find((x) => x.at >= back && x.r.leader.iLead)!.at
    expect(took - back).toBeLessThan(5 * 60_000)
    expect(pc.results.filter((x) => x.at >= took).every((x) => x.r.leader.iLead)).toBe(true)
    expect(phone.results.filter((x) => x.at >= took).some((x) => x.r.leader.iLead)).toBe(false)
    expect(phone.results.at(-1)!.r.leader.leader).toBe('pca')
    // The PC present, nobody at it for 30 min, the phone in your hand: still the PC (D805).
    expect(pc.folder!.presence.own.lastPresence).toBeNull()

    await w.settleSync()
    await w.run(w.now + 2 * 60_000)
    // One day, made by the phone; the PC wrote none.
    for (const d of [pc, phone]) {
      const evs = (await d.folder!.readDay(DATE)).events.filter((e) => e.k === 'day.create')
      expect(evs).toHaveLength(1)
      expect(evs[0]!.c).toBe(PH)
    }
    // The phone's log: no use of a computer, only its first presence of the day (D822) – its first moment on the foreground; the PC's
    // activity has only the PC (D809).
    const read = await pc.folder!.readDay(DATE)
    expect(read.events.filter((e) => e.c === PH && AT_COMPUTER.has(e.k))).toEqual([])
    expect(read.events.filter((e) => e.c === PH && e.k === 'presence.first').map((e) => (e as { at: number }).at)).toEqual([front])
    expect(read.events.some((e) => e.c === 'pca' && e.k === 'observe.from')).toBe(true)
    expect(activityOf(read.events, dayStart(DATE), w.now, 'pca').computers.map((c) => c.c)).toEqual(['pca'])
    // The phone's presence: on the foreground the whole time, never an input outside the app.
    expect(phone.folder!.presence.own).toMatchObject({ device: 'phone', state: 'used', lastUse: null, lastOutsideInput: null })
  })

  it('telefon w tle bez PC – nikt nie prowadzi i dzień nie powstaje; PC uruchomiony później prowadzi od razu i tworzy dzień', { timeout: LIMIT_MS }, async () => {
    const w = world(42)
    const { pc, phone } = w
    await w.open(phone)
    phone.used = true
    await w.run(at('06:41'))
    await w.background(phone)
    // The phone's host may still run a check in the background (a refresh): it leads nothing.
    await w.run(at('07:10'))
    expect(phone.results.filter((x) => x.at > at('06:41')).every((x) => !x.r.leader.iLead && x.r.leader.leader === null)).toBe(true)
    expect((await phone.folder!.readDay(DATE)).events.some((e) => e.k === 'day.create')).toBe(false)
    // The PC starts: the phone off the foreground holds nothing – the PC leads at once and makes the day once settled.
    await w.open(pc)
    await w.run(at('07:20'))
    expect(pc.results.every((x) => x.r.leader.iLead)).toBe(true)
    await w.settleSync()
    await w.run(w.now + 2 * 60_000)
    for (const d of [pc, phone]) {
      const evs = (await d.folder!.readDay(DATE)).events.filter((e) => e.k === 'day.create')
      expect(evs).toHaveLength(1)
      expect(evs[0]!.c).toBe('pca')
    }
  })

  it('PC obecny i telefon na pierwszym planie od początku – prowadzi PC, telefon nigdy', { timeout: LIMIT_MS }, async () => {
    const w = world(7)
    const { pc, phone } = w
    await w.open(pc)
    await w.run(at('06:45'))
    await w.open(phone)
    phone.used = true
    // Nobody at the PC (its presence still refreshed every 5 min), the phone in your hand for half an hour.
    await w.run(at('07:15'))
    expect(pc.results.every((x) => x.r.leader.iLead)).toBe(true)
    expect(phone.results.some((x) => x.r.leader.iLead)).toBe(false)
    expect(phone.results.at(-1)!.r.leader.leader).toBe('pca')
    const evs = (await pc.folder!.readDay(DATE)).events.filter((e) => e.k === 'day.create')
    expect(evs).toHaveLength(1)
    expect(evs[0]!.c).toBe('pca')
  })
})
