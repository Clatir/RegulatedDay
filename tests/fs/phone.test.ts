/**
 * The data folder opened on the phone (D800, D809, T4001): one more „computer” of the folder with its own log and presence – „device: phone” –
 * yet never a presence at the computer: no observation, no input outside the app, no presence at a regeneration's zero; a PC reading the
 * folder finds no use of a computer in the phone's files. Its first presence of the day it writes (D822): a day you acted on the phone is a
 * day with your presence. The PC shows it as „iPhone” and a phone off the foreground is no „Brak zmian z …”.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { readLogText } from '@shared/data/logText'
import { paths } from '@shared/data/paths'
import { activityOf } from '@shared/engine/activity'
import { decideLeader } from '@shared/sync/leader'
import { presenceFrom } from '@shared/sync/presence'
import type { AnyEvent } from '@shared/model/events'
import { dayStart, placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { DataService, stateDirFor } from '../../src/main/data/service'

const DAY = '2026-12-02'
const PH = 'iphone-a1b2c3'
/**
 * Kinds that say a computer was observed or had input or use (spec „Użycie komputera”) – never the phone's. Its first presence of the day is
 * no use of a computer (D822): the phone writes it.
 */
const AT_COMPUTER = new Set(['observe.from', 'observe.alive', 'observe.to', 'gap.open', 'gap.close'])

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
  const open = (computer: string, device: 'pc' | 'phone', o: { idleSeconds?: () => number; oneDriveRunning?: () => boolean; ritualFrom?: string; log?: (level: 'info' | 'warn' | 'error', msg: string) => void } = {}) =>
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

const logOf = (computer: string, day = DAY): AnyEvent[] => {
  try {
    return readLogText(readFileSync(join(dataDir, paths.log(day, computer)), 'utf8')).events
  } catch {
    return []
  }
}
const presenceFile = (computer: string) => JSON.parse(readFileSync(join(dataDir, paths.presence(computer)), 'utf8')) as Record<string, unknown>

describe('telefon w folderze danych nie jest obecnością przy komputerze (D809)', () => {
  it('log telefonu bez obserwacji i przerw, z jedną pierwszą obecnością dnia (D822); obecność z „device: phone”, bez użycia komputera', async () => {
    const w = world()
    const phone = await w.open(PH, 'phone')
    const first = w.now + 60_000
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
    expect(logOf(PH).filter((e) => e.k === 'presence.first').map((e) => (e as { at: number }).at)).toEqual([first])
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

describe('dzień, w którym działałeś na telefonie, jest dniem z obecnością (D822)', { timeout: 120_000 }, () => {
  const H = 3_600_000
  const firsts = (computer: string, day = DAY) => logOf(computer, day).filter((e) => e.k === 'presence.first')
  /** Checks of `f` every minute for `minutes` from `from` (ms): the days frozen. */
  const checks = async (w: ReturnType<typeof world>, f: DataFolder, from: number, minutes: number): Promise<string[]> => {
    const out: string[] = []
    for (let i = 0; i <= minutes; i++) {
      w.now = from + i * 60_000
      out.push(...(await f.check()).frozen)
    }
    return out
  }

  it('telefon na pierwszym planie zapisuje pierwszą obecność dnia raz w dobie – nie samo otwarcie folderu, nie drugi raz po ponownym otwarciu', async () => {
    const w = world()
    const phone = await w.open(PH, 'phone')
    await phone.check()
    expect(firsts(PH)).toEqual([])
    const first = w.now
    for (let i = 0; i < 5; i++) {
      phone.noteInput(w.now, false)
      await phone.check()
      w.now += 60_000
    }
    expect(firsts(PH).map((e) => (e as { at: number }).at)).toEqual([first])
    // iOS ended the app; opened again the same day – no second one (its journal remembers).
    await phone.close()
    const again = await w.open(PH, 'phone')
    again.noteInput(w.now, false)
    await again.check()
    expect(firsts(PH)).toHaveLength(1)
    // The next day – its own.
    w.now = placeLogical(addDays(DAY, 1), 9 * 60)
    again.noteInput(w.now, false)
    await again.check()
    expect(firsts(PH, addDays(DAY, 1)).map((e) => (e as { at: number }).at)).toEqual([w.now])
  })

  it('samo bycie na pierwszym planie (`firstPresence: false`) odświeża obecność „used”, bez pierwszej obecności dnia; działanie – raz (D822)', async () => {
    const w = world()
    const phone = await w.open(PH, 'phone')
    phone.noteInput(w.now, false, { firstPresence: false })
    expect(phone.presence.own).toMatchObject({ state: 'used', lastPresence: w.now })
    await phone.check()
    expect(firsts(PH)).toEqual([])
    w.now += 1000
    phone.noteFirstPresence(w.now)
    phone.noteFirstPresence(w.now + 1000)
    await phone.check()
    expect(firsts(PH).map((e) => (e as { at: number }).at)).toEqual([w.now])
  })

  it('dziennik odmówił zapisu pierwszej obecności: obecność telefonu już „used”, wpis w logu aplikacji, bez wyjątku – zapisze ją następne działanie (D822)', async () => {
    const w = world()
    const said: string[] = []
    const phone = await w.open(PH, 'phone', { log: (_level, msg) => void said.push(msg) })
    const append = vi.spyOn(phone, 'append').mockImplementationOnce(() => {
      throw new Error('EIO: dziennik niedostępny')
    })
    expect(() => phone.noteInput(w.now, false)).not.toThrow()
    expect(phone.presence.own).toMatchObject({ state: 'used', lastPresence: w.now })
    expect(said.some((m) => m.includes('pierwsza obecność dnia') && m.includes('EIO'))).toBe(true)
    expect(phone.log.ownEvents(DAY).filter((e) => e.k === 'presence.first')).toEqual([])
    append.mockRestore()
    w.now += 60_000
    phone.noteInput(w.now, false)
    await phone.check()
    expect(firsts(PH).map((e) => (e as { at: number }).at)).toEqual([w.now])
  })

  it('dzień tylko z telefonem (PC zamknięty): niezamknięty z obecnością, w tygodniu nie wolny, na Stronie B z miarą, zamraża się nie jako wolny', async () => {
    const w = world()
    const phone = await w.open(PH, 'phone')
    for (let i = 0; i < 3; i++) {
      phone.noteInput(w.now, false)
      await phone.check()
      w.now += 60_000
    }
    await phone.close()
    // The next morning at the PC.
    w.now = placeLogical(addDays(DAY, 1), 8 * 60)
    const pc = await w.open('pca', 'pc', { ritualFrom: DAY })
    pc.noteInput(w.now, true)
    await pc.check()
    // The ritual's unclosed days: with your presence (not „free unless you say otherwise”).
    expect(await pc.unclosedDays(DAY)).toEqual([{ date: DAY, presence: true }])
    // The week: not free, with its regeneration.
    const col = (await pc.weekView(DAY)).days.find((d) => d.date === DAY)!
    expect(col.boundary).not.toBe('free')
    expect(col.regen).not.toBeNull()
    // The „Strona B” of its week (seen the week after) measures it.
    expect((await pc.sideB(placeLogical('2026-12-08', 9 * 60))).days.map((d) => d.date)).toContain(DAY)
    // Frozen after the window of corrections (24 h from the PC's opening of the next day) – not as free.
    expect(await checks(w, pc, placeLogical(addDays(DAY, 2), 8 * 60), 12)).toContain(DAY)
    const freeze = (await pc.readDay(DAY)).events.find((e) => e.k === 'day.freeze') as unknown as { grade: { free: boolean } }
    expect(freeze.grade.free).toBe(false)
  })

  it('okno korekty dnia otwiera działanie na telefonie następnego dnia, gdy przy PC nikogo nie ma', async () => {
    const w = world()
    const pc = await w.open('pca', 'pc', { ritualFrom: DAY })
    pc.noteInput(w.now, true)
    await pc.check()
    // The next morning only the phone in your hand; the PC on, nobody at it.
    w.now = placeLogical(addDays(DAY, 1), 8 * 60)
    const opened = w.now
    const phone = await w.open(PH, 'phone')
    phone.noteInput(w.now, false)
    await phone.check()
    await phone.close()
    // 24 h from that action (not 72 h from the day's end).
    expect(await checks(w, pc, opened + 23 * H, 10)).toEqual([])
    expect(await checks(w, pc, opened + 24 * H, 12)).toContain(DAY)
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
