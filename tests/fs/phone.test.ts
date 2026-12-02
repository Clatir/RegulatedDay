/**
 * The data folder opened on the phone (D800, D809, T4001): one more „computer” of the folder with its own log and presence – „device: phone” –
 * yet never a presence at the computer: no observation, no first presence of the day, no input outside the app, no presence at a
 * regeneration's zero; a PC reading the folder finds no use of a computer in the phone's files. The PC shows it as „iPhone” and a phone off
 * the foreground is no „Brak zmian z …”.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { readLogText } from '@shared/data/logText'
import { paths } from '@shared/data/paths'
import { activityOf } from '@shared/engine/activity'
import { decideLeader } from '@shared/sync/leader'
import { presenceFrom } from '@shared/sync/presence'
import type { AnyEvent } from '@shared/model/events'
import { dayStart, placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { DataService, stateDirFor } from '../../src/main/data/service'

const DAY = '2026-12-02'
const PH = 'iphone-a1b2c3'
/** Kinds that say a computer was observed, had input or use, or its first presence of the day (spec „Użycie komputera”). */
const AT_COMPUTER = new Set(['observe.from', 'observe.alive', 'observe.to', 'gap.open', 'gap.close', 'presence.first'])

let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-phone-'))
  dataDir = join(root, 'data')
  mkdirSync(dataDir, { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

/** Both devices on one folder and one clock (the sync with delays – tests/sim/pc-phone.test.ts). */
function world(at = '10:00') {
  let now = placeLogical(DAY, Number(at.split(':')[0]) * 60 + Number(at.split(':')[1]))
  const open = (computer: string, device: 'pc' | 'phone', o: { idleSeconds?: () => number; oneDriveRunning?: () => boolean } = {}) =>
    DataFolder.open({
      fs: nodeFs,
      dataDir,
      stateDir: join(root, `state-${computer}`),
      computer,
      computerName: device === 'phone' ? 'iPhone Testowy' : 'PC A',
      appVersion: '1.48.0',
      clock: { wall: () => now, mono: () => now },
      holidays: marketDay,
      oneDriveRunning: () => true,
      device,
      ...o
    })
  return {
    open,
    get now() {
      return now
    },
    set now(v: number) {
      now = v
    }
  }
}

const logOf = (computer: string): AnyEvent[] => {
  try {
    return readLogText(readFileSync(join(dataDir, paths.log(DAY, computer)), 'utf8')).events
  } catch {
    return []
  }
}
const presenceFile = (computer: string) => JSON.parse(readFileSync(join(dataDir, paths.presence(computer)), 'utf8')) as Record<string, unknown>

describe('telefon w folderze danych nie jest obecnością przy komputerze (D809)', () => {
  it('log telefonu bez obserwacji, przerw i pierwszej obecności dnia; obecność z „device: phone”, bez użycia komputera', async () => {
    const w = world()
    const phone = await w.open(PH, 'phone')
    for (let i = 0; i < 12; i++) {
      w.now += 60_000
      phone.noteInput(w.now, true)
      await phone.check()
    }
    // A sleep and a wake of the phone (the app back on the foreground), then its close.
    phone.suspend()
    w.now += 60_000
    phone.unsettle('wake', w.now - 60_000)
    phone.noteInput(w.now, true)
    await phone.check()
    await phone.close()
    expect(logOf(PH).filter((e) => AT_COMPUTER.has(e.k))).toEqual([])
    const file = presenceFile(PH)
    expect(file).toMatchObject({ computer: PH, device: 'phone', lastOutsideInput: null, state: 'closed' })
    // T4021: its time on the foreground in its own field – „lastPresence” stays empty for PCs of versions before the phone; T4032: „lastUse”
    // holds the same time for their freezing (it waits for the phone used that day). In memory – no use of a computer.
    expect(file).toMatchObject({ lastPresence: null, phonePresence: w.now, lastUse: w.now })
    expect(phone.presence.own).toMatchObject({ lastPresence: w.now, lastUse: null })
  })

  it('PC sprzed obsługi telefonu (czyta plik telefonu jak PC) nie oddaje prowadzenia telefonowi; nowy PC widzi obecność telefonu (T4021)', async () => {
    const w = world()
    const pc = await w.open('pca', 'pc')
    pc.noteInput(w.now, true)
    await pc.check()
    // Nobody at the PC for 3 min, the phone in your hand.
    const phone = await w.open(PH, 'phone')
    for (let i = 0; i < 3; i++) {
      w.now += 60_000
      phone.noteInput(w.now, false)
      await phone.presence.tick(true)
      await pc.check()
    }
    expect(pc.leader).toMatchObject({ leader: 'pca', iLead: true })
    expect((await pc.computerList()).find((c) => c.id === PH)?.lastPresence).toBe(w.now)
    // A version before the phone knows no „device”: it takes the file for a PC's – the rules of leading of PCs, as that version has them.
    const raw = presenceFile(PH)
    delete raw.device
    const asOld = presenceFrom(raw)!
    expect(asOld.lastPresence).toBeNull()
    const old = decideLeader({ now: w.now, self: { computer: 'pca', rulesVersion: 1, crashed: false, lastPresence: w.now - 3 * 60_000, oneDriveRunning: true }, peers: [{ presence: asOld, presenceSeenAt: null, fileSeenAt: w.now, crashed: false }], current: 'pca', currentClaimed: true })
    expect(old).toMatchObject({ leader: 'pca', iLead: true })
  })

  it('PC zapisuje w obecności „device: pc”', async () => {
    const w = world()
    const pc = await w.open('pca', 'pc')
    await pc.check()
    expect(presenceFile('pca')).toMatchObject({ device: 'pc' })
    expect(pc.device).toBe('pc')
  })

  it('wejście na telefonie nigdy nie jest obecnością w zerze regeneracji przy komputerze', async () => {
    const w = world()
    let idle = 0
    const phone = await w.open(PH, 'phone', { idleSeconds: () => idle })
    const pc = await w.open('pca', 'pc', { idleSeconds: () => idle })
    const zero = w.now + 10_000
    for (const f of [phone, pc]) {
      f.noteSample(0, zero - 4_000)
      f.noteInput(zero - 3_000, true)
    }
    w.now = zero + 1_000
    idle = 4
    // The same input, the same heartbeat: the PC was at it, the phone never is.
    expect(pc.regenPresent(zero)).toBe(true)
    expect(phone.regenPresent(zero)).toBe(false)
  })

  it('PC czytający folder nie widzi w plikach telefonu używania komputera (D142, ciąg przy komputerze)', async () => {
    const w = world()
    const phone = await w.open(PH, 'phone')
    for (let i = 0; i < 10; i++) {
      w.now += 60_000
      phone.noteInput(w.now, true)
      await phone.check()
    }
    const pc = await w.open('pca', 'pc')
    await pc.check()
    const read = await pc.readDay(DAY)
    expect(read.events.some((e) => e.c === PH)).toBe(true)
    // Only the PC is observed: from its start on, nothing before it – the phone's 10 min in use are no input nor use.
    const a = activityOf(read.events, dayStart(DAY), w.now, 'pca')
    expect(a.computers.map((c) => c.c)).toEqual(['pca'])
    expect(a.unused.some((x) => x.from <= w.now - 9 * 60_000 && x.to >= w.now - 60_000)).toBe(true)
  })

  it('PC widzi telefon jako „iPhone” z urządzeniem; telefon w tle nie daje „Brak zmian z …”', async () => {
    const w = world()
    const phone = await w.open(PH, 'phone')
    phone.noteInput(w.now, false)
    await phone.check()
    const pc = await w.open('pca', 'pc')
    await pc.check()
    const row = (await pc.computerList()).find((c) => c.id === PH)
    expect(row).toMatchObject({ name: 'iPhone', device: 'phone', self: false })
    expect((await pc.computerList())[0]).toMatchObject({ id: 'pca', name: 'PC A', device: 'pc', self: true })
    expect(pc.computers.find((c) => c.id === PH)).toMatchObject({ name: 'iPhone', device: 'phone', appVersion: '1.48.0' })
    expect((await phone.computerList())[0]).toMatchObject({ id: PH, name: 'iPhone', device: 'phone', self: true })
    // The phone leaves the foreground (its presence written at once) and stays there: no line about it on the PC's bar.
    phone.noteIdle()
    await phone.presence.tick(true)
    for (let i = 0; i < 15; i++) {
      w.now += 60_000
      pc.noteInput(w.now, true)
      await pc.check()
    }
    expect(pc.syncState().asleep).toEqual([])
  })

  it('telefon na pierwszym planie, który przestał odświeżać obecność (iOS uśpił go, zanim zapisał „w tle”), nie daje „Brak zmian z iPhone” (T4028)', async () => {
    const w = world()
    const phone = await w.open(PH, 'phone')
    phone.noteInput(w.now, false)
    await phone.presence.tick(true)
    const pc = await w.open('pca', 'pc')
    const laptop = await w.open('lap', 'pc')
    await laptop.presence.tick(true)
    for (let i = 0; i < 15; i++) {
      w.now += 60_000
      pc.noteInput(w.now, true)
      await pc.check()
    }
    // A PC that stopped refreshing its presence – as ever „Brak zmian z …”; the phone – never.
    expect(pc.syncState().asleep.map((a) => a.id)).toEqual(['lap'])
  })

  it('lista komputerów: telefon milczący od 10 min jest milczący (`phoneSilent`) tylko przy działającym tu OneDrive; PC – nigdy (T4037)', async () => {
    const w = world()
    const phone = await w.open(PH, 'phone')
    phone.noteInput(w.now, false)
    await phone.presence.tick(true)
    let oneDrive = true
    const lap = await w.open('lap', 'pc')
    await lap.presence.tick(true)
    const pc = await w.open('pca', 'pc', { oneDriveRunning: () => oneDrive })
    await pc.check()
    const rows = async () => Object.fromEntries((await pc.computerList()).map((c) => [c.id, c]))
    expect(await rows()).toMatchObject({ [PH]: { state: 'used', phoneSilent: false }, lap: { phoneSilent: false }, pca: { self: true } })
    w.now += 10 * 60_000
    expect(await rows()).toMatchObject({ [PH]: { phoneSilent: true }, lap: { phoneSilent: false } })
    // Without OneDrive here nobody is taken for asleep for lack of changes – the phone shows as a PC does.
    oneDrive = false
    expect((await rows())[PH]).toMatchObject({ phoneSilent: false })
  })
})

describe('dźwięk na telefonie (T4027)', () => {
  it('telefon bez PC gra na pierwszym planie, w tle – nie (`soundHere` podaje własny stan)', async () => {
    const w = world()
    const phone = await w.open(PH, 'phone')
    phone.noteInput(w.now, false)
    await phone.check()
    expect(phone.soundHere([])).toBe(true)
    phone.noteIdle()
    expect(phone.soundHere([])).toBe(false)
    phone.noteInput(w.now + 5_000, false)
    expect(phone.soundHere([], w.now + 5_000)).toBe(true)
  })
})

describe('usługa folderu na telefonie (D809)', () => {
  it('bez przerw w wejściu w dzienniku; obecność z „device: phone” (na PC te same próbki dają przerwy)', async () => {
    const run = async (computer: string, device: 'pc' | 'phone') => {
      const clock = { now: placeLogical(DAY, 10 * 60) }
      let idle = 0
      const userData = join(root, `appdata-${computer}`)
      const s = await DataService.start({
        dataDir,
        userData,
        computer,
        computerName: computer,
        appVersion: '1.48.0',
        runId: `run-${computer}`,
        holidays: marketDay,
        idleSeconds: () => idle,
        log: () => undefined,
        writeGuardPlan: false,
        clock: { wall: () => clock.now, mono: () => clock.now },
        timers: { set: () => null, clear: () => undefined },
        device
      })
      s.sample()
      // Three minutes without input: a PC writes the gaps in input and in use.
      clock.now += 3 * 60_000
      idle = 180
      s.sample()
      await s.tick()
      const journal = readLogText(readFileSync(join(stateDirFor(userData, dataDir), 'journal.v1.jsonl'), 'utf8')).events
      await s.stop('quit')
      return journal
    }
    expect((await run('pca', 'pc')).some((e) => e.k === 'gap.open')).toBe(true)
    expect((await run(PH, 'phone')).filter((e) => AT_COMPUTER.has(e.k))).toEqual([])
    expect(presenceFile(PH)).toMatchObject({ device: 'phone', state: 'closed' })
  })
})
