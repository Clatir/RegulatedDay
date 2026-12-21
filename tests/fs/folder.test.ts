/**
 * The data folder's own rules (fixes after the review of E1): a record that cannot be read never makes the day from
 * defaults, the journal keeps only its last days, a stale segment is written again, a far-ahead clock stops the
 * leader's tasks only while it lasts, the observation after a sleep, the queue held by an antivirus, the gate of minutes
 * with a lost copy of a derived event, and one pass of writes per check.
 */
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { eventLine, readLogText } from '@shared/data/logText'
import { paths } from '@shared/data/paths'
import { quitNotice } from '@shared/sync/syncLines'
import { RULES_VERSION, type AnyEvent } from '@shared/model/events'
import { logicalDayOf, placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataFolder, LIST_TRUST_MS, OWN_NUMBERS_SKIP } from '../../src/main/data/folder'
import { nodeFs, type DataFs } from '../../src/main/data/fsio'
import { EditQueue } from '../../src/main/data/editQueue'
import type { RecordStore } from '../../src/main/data/records'
import { EventLog } from '../../src/main/data/eventLog'
import { EventClock } from '@shared/data/clock'

const DAY = '2026-10-21'
let root: string
let dataDir: string
let stateDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-folder-'))
  dataDir = join(root, 'data')
  stateDir = join(root, 'state')
  mkdirSync(dataDir, { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

/** A folder on a fake clock, with an optional faulty file system. */
async function make(o: { fs?: DataFs; at?: string; oneDriveProcess?: () => boolean; log?: (level: 'info' | 'warn' | 'error', msg: string) => void } = {}) {
  let now = placeLogical(DAY, Number((o.at ?? '10:00').split(':')[0]) * 60 + Number((o.at ?? '10:00').split(':')[1]))
  const folder = await DataFolder.open({
    fs: o.fs ?? nodeFs,
    dataDir,
    stateDir,
    computer: 'pca',
    computerName: 'PC A',
    appVersion: '0.2.0',
    clock: { wall: () => now, mono: () => now },
    holidays: marketDay,
    oneDriveRunning: () => true,
    ...(o.oneDriveProcess ? { oneDriveProcess: o.oneDriveProcess } : {}),
    ...(o.log ? { log: o.log } : {})
  })
  const advance = async (min: number) => {
    let last = await folder.check()
    for (let i = 0; i < min; i++) {
      now += 60_000
      folder.noteInput(now, true)
      last = await folder.check()
    }
    return last
  }
  return { folder, advance, get now() { return now }, set now(v: number) { now = v } }
}

const PHONE = 'iphone-a1b2c3'

/** Another device's presence file written now (`writtenAt` – it changed: OneDrive brought it here). */
function peerPresence(computer: string, at: number, o: Record<string, unknown> = {}): void {
  mkdirSync(join(dataDir, '.presence'), { recursive: true })
  writeFileSync(join(dataDir, paths.presence(computer)), JSON.stringify({ format: 1, computer, name: computer, appVersion: '0.2.0', rulesVersion: RULES_VERSION, versions: [], lastPresence: null, lastUse: null, state: 'used', seenLeader: 'pca', settled: true, lastEvents: {}, writtenAt: at, ...o }))
}

/** `min` minutes of checks, `each` before every minute (e.g. a peer's presence refreshed). */
async function minutes(f: { advance: (min: number) => Promise<unknown> }, min: number, each?: () => void): Promise<void> {
  for (let i = 0; i < min; i++) {
    each?.()
    await f.advance(1)
  }
}

const events = (day = DAY, computer = 'pca'): AnyEvent[] => {
  try {
    return readLogText(readFileSync(join(dataDir, paths.log(day, computer)), 'utf8')).events
  } catch {
    return []
  }
}

describe('folder danych', () => {
  it('nieczytelny rd.json nie tworzy dnia z ustawień domyślnych; po odczycie dzień powstaje z jego ustawieniami', async () => {
    writeFileSync(join(dataDir, paths.settings), JSON.stringify({ schema: 1, settings: [{ id: 's', from: '2026-01-01', at: null, patch: { boundaryBufferMin: 25 } }] }))
    let fail = true
    const fs: DataFs = { ...nodeFs, read: async (abs) => (fail && abs.endsWith('rd.json') ? Promise.reject(Object.assign(new Error('EIO'), { code: 'EIO' })) : nodeFs.read(abs)) }
    const f = await make({ fs })
    const r = await f.advance(5)
    expect(r.leader.iLead && r.settled).toBe(true)
    expect(events().some((e) => e.k === 'day.create')).toBe(false)
    fail = false
    await f.advance(1)
    const created = events().find((e) => e.k === 'day.create') as { snapshot: { settings: { boundaryBufferMin: number } } } | undefined
    expect(created?.snapshot.settings.boundaryBufferMin).toBe(25)
  })

  it('dziennik trzyma ostatnie dni: starsze potwierdzone w folderze odpadają, niezapisane zostają', async () => {
    const f = await make()
    const old = addDays(DAY, -30)
    f.folder.append({ day: old, dom: 'meta', k: 'observe.alive', at: placeLogical(old, 600) })
    await f.advance(2)
    const journal = readFileSync(join(stateDir, 'journal.v1.jsonl'), 'utf8')
    expect(journal).not.toContain(`"day":"${old}"`)
    expect(events(old).length).toBe(1)
    expect(journal).toContain(`"day":"${DAY}"`)
  })

  it('odcinek unieważniony spóźnionym zdarzeniem prowadzący zapisuje od nowa', async () => {
    writeFileSync(join(dataDir, paths.settings), JSON.stringify({ schema: 1, settings: [] }))
    const f = await make({ at: '09:00' })
    f.folder.append({ day: DAY, dom: 'timer', k: 'block.start', block: 'x', at: f.now, bg: false, planned: { categoryId: 'analiza', variantId: null, durationMin: 600, tag: null, fixed: false }, confirmUntil: null, how: 'click' })
    await f.advance(10)
    const before = events().filter((e) => e.k === 'minutes').length
    expect(before).toBeGreaterThan(0)
    // The laptop's log arrives late with an event about the block at 09:02 the leader never saw: the minutes of the
    // segments after it are counted again and written again, now knowing the laptop's log.
    mkdirSync(join(dataDir, paths.logDir(DAY)), { recursive: true })
    const at = placeLogical(DAY, 9 * 60 + 2)
    appendFileSync(join(dataDir, paths.log(DAY, 'pcb')), eventLine({ id: 'pcb-0', c: 'pcb', n: 0, t: at, l: at, v: 1, day: DAY, dom: 'timer', k: 'block.confirm', block: 'x', at } as unknown as AnyEvent))
    await f.advance(1)
    const after = events().filter((e) => e.k === 'minutes') as unknown as Array<{ from: number; to: number; know: Record<string, number> }>
    expect(after.some((x) => x.know.pcb === 0 && x.from <= at + 60_000 && x.to > at)).toBe(true)
  })

  it('zdarzenie innego komputera ponad 24 h do przodu wstrzymuje zadania prowadzącego tylko, dopóki zegary się rozjeżdżają', async () => {
    const f = await make()
    mkdirSync(join(dataDir, paths.logDir(DAY)), { recursive: true })
    const ahead = f.now + 30 * 3_600_000
    appendFileSync(join(dataDir, paths.log(DAY, 'pcb')), eventLine({ id: 'pcb-0', c: 'pcb', n: 0, t: ahead, l: ahead, v: 1, day: DAY, dom: 'meta', k: 'observe.alive', at: ahead } as unknown as AnyEvent))
    const r = await f.advance(5)
    expect(r.problems.some((p) => p.startsWith('zegar'))).toBe(true)
    expect(events().some((e) => e.k === 'day.create')).toBe(false)
    // This computer's clock was the wrong one: once it is right (7 h later here), the tasks go on.
    f.now += 7 * 3_600_000
    await f.advance(4)
    expect(events().some((e) => e.k === 'day.create')).toBe(true)
  })

  it('odblokowanie ekranu przy nagrywanym wykładzie (blokada usypiania tego komputera) to obecność dla dźwięku (D331)', async () => {
    mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
    writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify({ schema: 1, date: DAY, blocks: [{ id: 'w', categoryId: 'wyklad', startMin: 10 * 60, durationMin: 90, fixed: true, origin: 'user', recorder: 'pca' }] }))
    const f = await make()
    await f.advance(1)
    // Before the lecture: no block of sleep – an unlock is no presence for the sound.
    await f.folder.powerNeed(null, f.now)
    f.folder.noteUnlock(f.now)
    expect(f.folder.presence.own.soundPresence ?? null).toBeNull()
    expect((await f.folder.timerClick({ a: 'start', block: 'w' })).ok).toBe(true)
    expect((await f.folder.powerNeed(null, f.now)).system).toBe(true)
    f.folder.noteUnlock(f.now)
    expect(f.folder.presence.own.soundPresence).toBe(f.now)
  })

  it('stan nieustalony liczy się od chwili, gdy proces OneDrive działa – nie od 5 min „nie działa” (przegląd 0.23.0)', async () => {
    let process = false
    const f = await make({ oneDriveProcess: () => process })
    const r = await f.advance(5)
    expect(r.settled).toBe(false)
    process = true
    expect((await f.advance(5)).settled).toBe(true)
  })

  it('folder danych znika w trakcie pracy: nic nie powstaje w jego miejscu, zapisy czekają i wracają z folderem (A3-01)', async () => {
    const f = await make()
    await f.advance(2)
    rmSync(dataDir, { recursive: true, force: true })
    const r = await f.advance(3)
    expect(r.problems.some((p) => p.startsWith('folder danych niedostępny'))).toBe(true)
    expect(r.settled).toBe(false)
    expect(existsSync(dataDir)).toBe(false)
    // Back (restored from the bin): the events written meanwhile reach it.
    mkdirSync(dataDir, { recursive: true })
    await f.advance(1)
    expect(events().some((e) => e.k === 'observe.alive' && (e as { at: number }).at > f.now - 3 * 60_000)).toBe(true)
  })

  it('„N zmian zapisze się”: liczy Twoje zmiany czekające na folder – nie dni, nie zapisy samej aplikacji (A3-07)', async () => {
    const f = await make()
    await f.advance(2)
    expect(f.folder.unsynced).toBe(0)
    rmSync(dataDir, { recursive: true, force: true })
    await f.advance(3)
    const day = logicalDayOf(f.now)
    for (let i = 0; i < 3; i++) f.folder.append({ day, dom: 'timer', k: 'water.drink', at: f.now + i })
    await f.folder.check()
    expect(f.folder.unavailable).toBe(true)
    // The observation's own lines of these minutes (observe.alive, gaps) are no change of yours.
    expect(f.folder.unsynced).toBe(3)
    expect(f.folder.syncState(f.now)).toMatchObject({ unsynced: 3, folderAway: true })
    mkdirSync(dataDir, { recursive: true })
    await f.advance(1)
    expect(f.folder.unsynced).toBe(0)
  })

  it('folder pod inną nazwą: okno widzi znane wersje, zmiany i nowe rekordy czekają, plik bez znanej wersji – odmowa; po powrocie zmiana z drugiego komputera zostaje (E8b.1, D343)', async () => {
    mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
    writeFileSync(join(dataDir, paths.settings), JSON.stringify({ schema: 1, settings: [] }))
    writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [] }))
    const f = await make()
    await f.advance(1)
    const tomorrow = addDays(DAY, 1)
    const far = addDays(DAY, 40)
    // The window looked at the day; tomorrow's file looked at and not there: known missing.
    expect(await f.folder.recordView(paths.day(DAY))).toMatchObject({ wakeMin: 420 })
    expect(await f.folder.recordView(paths.day(tomorrow))).toBeUndefined()
    // A file seen missing, then written by this computer and not read since: what it wrote.
    const written = addDays(DAY, 2)
    expect(await f.folder.recordView(paths.day(written))).toBeUndefined()
    expect((await f.folder.edit([{ rel: paths.day(written), create: true, edits: [{ path: ['date'], base: undefined, value: written }] }]))[0]!.status).toBe('applied')
    const hidden = `${dataDir}-ukryty`
    renameSync(dataDir, hidden)
    // What the window shows: the versions read before, a file known missing as missing, one never read – unknown.
    expect(await f.folder.recordView(paths.settings)).toMatchObject({ schema: 1 })
    expect(await f.folder.recordView(paths.day(DAY))).toMatchObject({ wakeMin: 420 })
    expect(await f.folder.recordView(paths.day(tomorrow))).toBeUndefined()
    await expect(f.folder.recordView(paths.day(far))).rejects.toThrow()
    expect(await f.folder.recordView(paths.day(written))).toMatchObject({ date: written, updatedBy: 'pca' })
    // The day's logs as last read (the journal with them) – a click may be judged on them; a day never read is unknown.
    expect(await f.folder.readDay(DAY)).toMatchObject({ complete: false, away: true })
    expect(await f.folder.readDay(far)).toMatchObject({ complete: false, away: false })
    const out = await f.folder.edit([
      { rel: paths.day(DAY), edits: [{ path: ['wakeMin'], base: 420, value: 450 }] },
      { rel: paths.record('request', 'r1'), create: true, edits: [{ path: ['id'], base: undefined, value: 'r1' }] },
      { rel: paths.day(tomorrow), create: true, edits: [{ path: ['date'], base: undefined, value: tomorrow }, { path: ['wakeMin'], base: undefined, value: 480 }] }
    ])
    expect(out.map((o) => o.status)).toEqual(['waiting', 'waiting', 'waiting'])
    await expect(f.folder.edit([{ rel: paths.day(far), create: true, edits: [{ path: ['date'], base: undefined, value: far }] }])).rejects.toThrow('folder danych jest niedostępny')
    await f.folder.check()
    expect(f.folder.unavailable).toBe(true)
    expect(f.folder.unsynced).toBe(3)
    // The window's banner and the quit's notification say the same number (main/index.ts: the folder looked at then).
    expect(f.folder.syncState(f.now)).toMatchObject({ unsynced: 3, folderAway: true })
    expect(quitNotice(f.folder.unsynced, existsSync(dataDir))).toBe('3 zmiany zapiszą się po powrocie folderu danych (przy następnym starcie).')
    // Meanwhile another computer changed the same field and made tomorrow's file (they come back with the folder).
    writeFileSync(join(hidden, paths.day(DAY)), JSON.stringify({ schema: 1, date: DAY, wakeMin: 400, blocks: [], updatedBy: 'pcb' }))
    writeFileSync(join(hidden, paths.day(tomorrow)), JSON.stringify({ schema: 1, date: tomorrow, wakeMin: 500, updatedBy: 'pcb' }))
    expect(existsSync(dataDir)).toBe(false)
    renameSync(hidden, dataDir)
    await f.advance(1)
    const file = (rel: string) => JSON.parse(readFileSync(join(dataDir, rel), 'utf8')) as Record<string, unknown>
    // The new record is written; the other computer's newer values are never written over – each is a question.
    expect(file(paths.record('request', 'r1'))).toMatchObject({ id: 'r1', updatedBy: 'pca' })
    expect(file(paths.day(DAY)).wakeMin).toBe(400)
    expect(file(paths.day(tomorrow)).wakeMin).toBe(500)
    expect(f.folder.queue.questions().map((q) => q.edit.rel).sort()).toEqual([paths.day(DAY), paths.day(tomorrow)].sort())
    expect(existsSync(join(dataDir, paths.day(far)))).toBe(false)
  })

  it('folder znika zaraz po zapisie tego komputera: okno widzi zapisaną wersję, usunięty rekord – brak (przegląd 1.0.5)', async () => {
    writeFileSync(join(dataDir, paths.settings), JSON.stringify({ schema: 1, settings: [] }))
    const f = await make()
    await f.advance(1)
    const made = paths.record('request', 'r1')
    const gone = paths.record('request', 'r2')
    expect(await f.folder.recordView(paths.settings)).toMatchObject({ schema: 1 })
    expect(await f.folder.recordView(made)).toBeUndefined()
    await f.folder.edit([{ rel: gone, create: true, edits: [{ path: ['id'], base: undefined, value: 'r2' }] }])
    expect(await f.folder.recordView(gone)).toMatchObject({ id: 'r2' })
    const outs = await f.folder.edit([
      { rel: paths.settings, edits: [{ path: ['note'], base: undefined, value: 'nowa' }] },
      { rel: made, create: true, edits: [{ path: ['id'], base: undefined, value: 'r1' }] },
      { rel: gone, remove: true, edits: [] }
    ])
    expect(outs.map((o) => o.status)).toEqual(['applied', 'applied', 'applied'])
    // None of them read again before the folder goes.
    renameSync(dataDir, `${dataDir}-ukryty`)
    expect(await f.folder.recordView(paths.settings)).toMatchObject({ note: 'nowa' })
    expect(await f.folder.recordView(made)).toMatchObject({ id: 'r1', updatedBy: 'pca' })
    expect(await f.folder.recordView(gone)).toBeUndefined()
  })

  it('nowy plik dnia, którego zapis się nie udał (plik zajęty), czeka – po zniknięciu folderu okno dalej widzi go z kolejki (przegląd 1.0.5)', async () => {
    const tomorrow = addDays(DAY, 1)
    let held = false
    const fs: DataFs = { ...nodeFs, writeAtomic: (p, t) => (held && p.endsWith(`${tomorrow}.json`) ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : nodeFs.writeAtomic(p, t)) }
    const f = await make({ fs })
    await f.advance(1)
    expect(await f.folder.recordView(paths.day(tomorrow))).toBeUndefined()
    held = true
    const out = await f.folder.edit([{ rel: paths.day(tomorrow), create: true, edits: [{ path: ['date'], base: undefined, value: tomorrow }, { path: ['wakeMin'], base: undefined, value: 480 }] }])
    expect(out[0]!.status).toBe('waiting')
    renameSync(dataDir, `${dataDir}-ukryty`)
    // Still not there (the write failed): the new file from the queue, never „unknown”.
    expect(await f.folder.recordView(paths.day(tomorrow))).toMatchObject({ wakeMin: 480 })
  })

  it('plik utworzony z kopii konfliktowej zna okno także po zniknięciu folderu (przegląd 1.0.5)', async () => {
    const rel = paths.record('request', 'r1')
    const f = await make()
    await f.advance(1)
    expect(await f.folder.recordView(rel)).toBeUndefined()
    mkdirSync(join(dataDir, 'requests'), { recursive: true })
    writeFileSync(join(dataDir, 'requests', 'r1-LAPTOP.json'), JSON.stringify({ schema: 1, id: 'r1', title: 'z laptopa' }))
    f.now += 61_000
    await f.folder.check()
    expect(existsSync(join(dataDir, rel))).toBe(true)
    renameSync(dataDir, `${dataDir}-ukryty`)
    expect(await f.folder.recordView(rel)).toMatchObject({ title: 'z laptopa' })
  })

  it('log usunięty od ostatniego pełnego odczytu nie wraca przy niedostępnym folderze (przegląd 1.0.5)', async () => {
    const f = await make()
    await f.advance(1)
    mkdirSync(join(dataDir, paths.logDir(DAY)), { recursive: true })
    const at = f.now
    const pcb = join(dataDir, paths.log(DAY, 'pcb'))
    appendFileSync(pcb, eventLine({ id: 'pcb-0', c: 'pcb', n: 0, t: at, l: at, v: 1, day: DAY, dom: 'meta', k: 'observe.alive', at } as unknown as AnyEvent))
    expect((await f.folder.readDay(DAY)).events.some((e) => e.id === 'pcb-0')).toBe(true)
    rmSync(pcb)
    expect(await f.folder.readDay(DAY)).toMatchObject({ complete: true })
    renameSync(dataDir, `${dataDir}-ukryty`)
    const read = await f.folder.readDay(DAY)
    expect(read).toMatchObject({ complete: false, away: true })
    expect(read.events.some((e) => e.id === 'pcb-0')).toBe(false)
  })

  it('nowy rekord nad plikiem zajętym przy obecnym folderze: odmowa jak dotąd, nie kolejka – decyduje ten odczyt (przegląd 1.0.5)', async () => {
    let held = false
    const rel = paths.record('request', 'r1')
    const fs: DataFs = {
      ...nodeFs,
      read: (abs) => (held && abs.endsWith('r1.json') ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : nodeFs.read(abs)),
      // The root looked at again just after that read would say „not there” (it went in between).
      stat: (abs) => (held && abs === dataDir ? Promise.resolve(null) : nodeFs.stat(abs))
    }
    const f = await make({ fs })
    await f.advance(1)
    held = true
    await expect(f.folder.edit([{ rel, create: true, edits: [{ path: ['id'], base: undefined, value: 'r1' }] }])).rejects.toThrow('plik jest teraz nieczytelny')
    expect(f.folder.queue.pending).toHaveLength(0)
  })

  it('lista do pokazania przy niedostępnym folderze: znane pliki bez sprawdzania przy każdym odświeżeniu (LIST_TRUST_MS, przegląd 1.0.5)', async () => {
    mkdirSync(join(dataDir, 'requests'), { recursive: true })
    for (const id of ['r1', 'r2']) writeFileSync(join(dataDir, paths.record('request', id)), JSON.stringify({ schema: 1, id }))
    let stats = 0
    const fs: DataFs = {
      ...nodeFs,
      stat: (abs) => {
        if (abs.includes('requests')) stats++
        return nodeFs.stat(abs)
      }
    }
    const f = await make({ fs })
    expect((await f.folder.collection('request')).map((r) => r.id)).toEqual(['r1', 'r2'])
    renameSync(dataDir, `${dataDir}-ukryty`)
    f.now += LIST_TRUST_MS + 1
    expect((await f.folder.collection('request')).map((r) => r.id)).toEqual(['r1', 'r2'])
    stats = 0
    expect((await f.folder.collection('request')).map((r) => r.id)).toEqual(['r1', 'r2'])
    expect(stats).toBe(0)
  })

  it('folder jest, ale plik zajęty: każda edycja tego pliku czeka (bez pytania) i po 5 min pasek to mówi (A3-07, przegląd 0.24.0)', async () => {
    let held = false
    const fs: DataFs = { ...nodeFs, writeAtomic: (p, t) => (held ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : nodeFs.writeAtomic(p, t)) }
    const f = await make({ fs })
    await f.advance(1)
    held = true
    const rel = 'requests/r1.json'
    for (let i = 0; i < 3; i++) expect((await f.folder.edit([{ rel, create: i === 0, edits: [{ path: [i === 0 ? 'id' : `note${i}`], base: undefined, value: 'r1' }] }]))[0]!.status).toBe('waiting')
    // Three edits of one held file: three changes waiting for it – never taken for ones behind a question.
    expect(f.folder.unsynced).toBe(3)
    expect(f.folder.syncState(f.now)).toMatchObject({ unsynced: 0, folderAway: false })
    f.now += 6 * 60_000
    expect(f.folder.syncState(f.now)).toMatchObject({ unsynced: 3, folderAway: false })
  })

  it('ucięta ostatnia linia dziennika (twarde wyłączenie) nie zabiera pierwszego zdarzenia po starcie (A3-12)', async () => {
    mkdirSync(stateDir, { recursive: true })
    writeFileSync(join(stateDir, 'journal.v1.jsonl'), '{"id":"pca-0","c":"pca","n":0,"t":1')
    await make()
    expect(EventLog.readJournal(stateDir).events.some((e) => e.k === 'observe.from')).toBe(true)
  })

  it('obecność po ponownym uruchomieniu znów podaje ostatnie zdarzenie dni sprzed niego (A8-06)', async () => {
    const f = await make()
    const yesterday = addDays(DAY, -1)
    const e = f.folder.append({ day: yesterday, dom: 'meta', k: 'observe.alive', at: placeLogical(yesterday, 23 * 60) })
    await f.advance(2)
    const again = await make({ at: '11:00' })
    expect(again.folder.presence.own.lastEvents[yesterday]).toBe(e.n)
  })

  it('kopia konfliktowa rekordu usuniętego celowo nie przywraca go po cichu – jej treść idzie do historii (A3-11)', async () => {
    const f = await make()
    const rel = paths.record('request', 'r1')
    await f.folder.edit([{ rel, create: true, edits: [{ path: ['id'], base: undefined, value: 'r1' }, { path: ['title'], base: undefined, value: 'zakupy' }] }])
    await f.advance(1)
    await f.folder.edit([{ rel, remove: true, edits: [] }])
    await f.advance(1)
    expect(existsSync(join(dataDir, rel))).toBe(false)
    writeFileSync(join(dataDir, 'requests', 'r1-LAPTOP.json'), JSON.stringify({ id: 'r1', title: 'zakupy i apteka' }))
    await f.advance(2)
    expect(existsSync(join(dataDir, rel))).toBe(false)
    expect(existsSync(join(dataDir, 'requests', 'r1-LAPTOP.json'))).toBe(false)
    expect((await f.folder.history.list('request', 'r1')).some((s) => s.reason === 'conflict' && (s.record as { title: string }).title === 'zakupy i apteka')).toBe(true)
    // A second copy coming later finds the deletion still (the first copy's version in the history does not count).
    writeFileSync(join(dataDir, 'requests', 'r1-LAPTOP2.json'), JSON.stringify({ id: 'r1', title: 'zakupy, apteka i poczta' }))
    f.now += 61_000
    await f.advance(1)
    expect(existsSync(join(dataDir, rel))).toBe(false)
  })

  it('D889: kopia -IPHONE- rekordu przeniesionego poza folder danych (bez „Usuń”) nie wskrzesza go – zmiana z telefonu idzie do historii z informacją', async () => {
    const f = await make()
    const rel = paths.record('request', 'r1')
    await f.folder.edit([{ rel, create: true, edits: [{ path: ['id'], base: undefined, value: 'r1' }, { path: ['title'], base: undefined, value: 'zakupy' }] }])
    await f.advance(1)
    // Moved out of the data folder in Explorer: no removal of RD, no `delete` in the history.
    renameSync(join(dataDir, rel), join(root, 'r1-wyniesiony.json'))
    const copy = 'requests/r1-IPHONE-20261021T101500.json'
    writeFileSync(join(dataDir, copy), JSON.stringify({ id: 'r1', title: 'zakupy i apteka' }))
    f.now += 61_000
    await f.advance(1)
    expect(existsSync(join(dataDir, rel))).toBe(false)
    expect(existsSync(join(dataDir, copy))).toBe(false)
    expect((await f.folder.history.list('request', 'r1')).some((s) => s.reason === 'conflict' && (s.record as { title: string }).title === 'zakupy i apteka')).toBe(true)
    expect(f.folder.keptFromPhone().map((k) => k.rel)).toEqual([rel])
    // OneDrive's own copy of a computer (no phone): as before – the record comes from it (no removal in the history).
    const rel2 = paths.record('request', 'r2')
    writeFileSync(join(dataDir, 'requests', 'r2-LAPTOP.json'), JSON.stringify({ id: 'r2', title: 'poczta' }))
    f.now += 61_000
    await f.advance(1)
    expect(JSON.parse(readFileSync(join(dataDir, rel2), 'utf8')).title).toBe('poczta')
    expect(f.folder.keptFromPhone().map((k) => k.rel)).toEqual([rel])
  })

  it('T4714: kopia -IPHONE- rekordu, którego ten komputer nie widział (plik jeszcze nie przyszedł z OneDrive), czeka – nie idzie do historii; po pliku – zwykłe łączenie', async () => {
    const f = await make()
    await f.advance(1)
    const rel = paths.record('request', 'r5')
    const copy = 'requests/r5-IPHONE-20261021T101500.json'
    mkdirSync(join(dataDir, 'requests'), { recursive: true })
    writeFileSync(join(dataDir, copy), JSON.stringify({ id: 'r5', title: 'z telefonu' }))
    f.now += 61_000
    await f.advance(1)
    expect(existsSync(join(dataDir, copy))).toBe(true)
    expect(existsSync(join(dataDir, rel))).toBe(false)
    expect(await f.folder.history.list('request', 'r5')).toEqual([])
    expect(f.folder.keptFromPhone()).toEqual([])
    // The record's file comes (OneDrive brought it after the copy): joined as any copy – a different field is a question.
    writeFileSync(join(dataDir, rel), JSON.stringify({ id: 'r5', title: 'z komputera' }))
    f.now += 61_000
    await f.advance(1)
    expect(f.folder.copyConflicts.get(copy)?.conflicts.map((c) => c.path)).toEqual([['title']])
    expect(f.folder.keptFromPhone()).toEqual([])
  })

  it('T4725: kopia -IPHONE- rekordu niewidzianego tu, którego historia ma tylko wersje edycji (telefon wysłał je przed kopią) – czeka; wersja archiwum – historia', async () => {
    const f = await make()
    await f.advance(1)
    const rel = paths.record('request', 'r5')
    const copy = 'requests/r5-IPHONE-20261021T101500.json'
    // The phone's edit sends the version before it first: the record's history came, its file not yet.
    await f.folder.history.snapshot('request', 'r5', { id: 'r5', title: 'stary' }, 'edit')
    mkdirSync(join(dataDir, 'requests'), { recursive: true })
    writeFileSync(join(dataDir, copy), JSON.stringify({ id: 'r5', title: 'z telefonu' }))
    f.now += 61_000
    await f.advance(1)
    expect(existsSync(join(dataDir, copy))).toBe(true)
    expect(f.folder.keptFromPhone()).toEqual([])
    expect((await f.folder.history.list('request', 'r5')).map((s) => s.reason)).toEqual(['edit'])
    // The record's file comes: joined as any copy (a different field is a question).
    writeFileSync(join(dataDir, rel), JSON.stringify({ id: 'r5', title: 'z komputera' }))
    f.now += 61_000
    await f.advance(1)
    expect(f.folder.copyConflicts.get(copy)?.conflicts.map((c) => c.path)).toEqual([['title']])
    // A series whose last version is its archiving (a removal – D381), its file gone: the phone's change goes to its history.
    const series = paths.record('series', 's1')
    const seriesCopy = 'series/s1-IPHONE-20261021T101500.json'
    await f.folder.history.snapshot('series', 's1', { id: 's1', title: 'seria' }, 'archive')
    mkdirSync(join(dataDir, 'series'), { recursive: true })
    writeFileSync(join(dataDir, seriesCopy), JSON.stringify({ id: 's1', title: 'seria z telefonu' }))
    f.now += 61_000
    await f.advance(1)
    expect(existsSync(join(dataDir, seriesCopy))).toBe(false)
    expect(existsSync(join(dataDir, series))).toBe(false)
    expect(f.folder.keptFromPhone().map((k) => k.rel)).toEqual([series])
  })

  it('T4727: kopia -IPHONE- rekordu niewidzianego, którego plik nie przychodzi – po 10 min ustalonego komputera zmiana idzie do historii z informacją i wpisem w dzienniku', async () => {
    const lines: string[] = []
    const f = await make({ log: (_level, msg) => lines.push(msg) })
    // The phone in use refreshes its presence every minute: OneDrive brings files here (T4753).
    const phone = () => peerPresence(PHONE, f.now, { device: 'phone', phonePresence: f.now })
    // Settled after the start first (at most 10 min): the wait is counted only then.
    for (let i = 0; i < 15; i++) {
      phone()
      if ((await f.advance(1)).settled) break
    }
    const rel = paths.record('request', 'r5')
    const copy = 'requests/r5-IPHONE-20261021T101500.json'
    mkdirSync(join(dataDir, 'requests'), { recursive: true })
    writeFileSync(join(dataDir, copy), JSON.stringify({ id: 'r5', title: 'z telefonu' }))
    // Seen at the next look of copies, 9 min after it: the copy still waits.
    await minutes(f, 10, phone)
    expect(existsSync(join(dataDir, copy))).toBe(true)
    expect(f.folder.keptFromPhone()).toEqual([])
    await minutes(f, 1, phone)
    expect(existsSync(join(dataDir, copy))).toBe(false)
    expect(existsSync(join(dataDir, rel))).toBe(false)
    expect((await f.folder.history.list('request', 'r5')).map((s) => [s.reason, (s.record as { title: string }).title])).toEqual([['conflict', 'z telefonu']])
    expect(f.folder.keptFromPhone().map((k) => k.rel)).toEqual([rel])
    expect(lines.some((l) => l.includes(copy) && l.includes('10 min'))).toBe(true)
  })

  it('T4753: czekanie kopii -IPHONE- liczy się tylko, gdy OneDrive coś tu przynosi (świeża obecność innego urządzenia) – bez tego kopia czeka dalej, po przerwie liczenie od nowa', async () => {
    const f = await make()
    for (let i = 0; i < 15 && !(await f.advance(1)).settled; i++);
    const rel = paths.record('request', 'r5')
    const copy = 'requests/r5-IPHONE-20261021T101500.json'
    mkdirSync(join(dataDir, 'requests'), { recursive: true })
    writeFileSync(join(dataDir, copy), JSON.stringify({ id: 'r5', title: 'z telefonu' }))
    // No other device's file changes here (the computer offline, OneDrive paused): 15 min – the copy stays.
    await minutes(f, 15)
    expect(existsSync(join(dataDir, copy))).toBe(true)
    expect(f.folder.keptFromPhone()).toEqual([])
    expect(await f.folder.history.list('request', 'r5')).toEqual([])
    // The phone's presence comes for 3 min, then nothing for 12 min: the wait starts again – the copy stays.
    const phone = () => peerPresence(PHONE, f.now, { device: 'phone', phonePresence: f.now })
    await minutes(f, 3, phone)
    await minutes(f, 12)
    expect(existsSync(join(dataDir, copy))).toBe(true)
    expect(f.folder.keptFromPhone()).toEqual([])
    // Delivering again: 10 min of it – then the change goes to the history.
    await minutes(f, 8, phone)
    expect(existsSync(join(dataDir, copy))).toBe(true)
    await minutes(f, 3, phone)
    expect(existsSync(join(dataDir, copy))).toBe(false)
    expect(f.folder.keptFromPhone().map((k) => k.rel)).toEqual([rel])
  })

  it('T4754: po czekaniu kopię -IPHONE- zachowuje w historii tylko prowadzący – inny komputer czeka dalej (bez podwójnych wersji)', async () => {
    const f = await make()
    // Another computer leads (its presence names itself, refreshed every minute – OneDrive brings files here).
    let state = 'used'
    const leader = () => peerPresence('pcb', f.now, { lastPresence: f.now, lastUse: f.now, seenLeader: 'pcb', state })
    for (let i = 0; i < 15; i++) {
      leader()
      if ((await f.advance(1)).settled) break
    }
    expect(f.folder.leader.leader).toBe('pcb')
    const rel = paths.record('request', 'r5')
    const copy = 'requests/r5-IPHONE-20261021T101500.json'
    mkdirSync(join(dataDir, 'requests'), { recursive: true })
    writeFileSync(join(dataDir, copy), JSON.stringify({ id: 'r5', title: 'z telefonu' }))
    await minutes(f, 15, leader)
    expect(existsSync(join(dataDir, copy))).toBe(true)
    expect(f.folder.keptFromPhone()).toEqual([])
    expect(await f.folder.history.list('request', 'r5')).toEqual([])
    // The leader closes: this computer leads – its wait is over, the change goes to the history.
    state = 'closed'
    await minutes(f, 2, leader)
    expect(f.folder.leader.iLead).toBe(true)
    expect(existsSync(join(dataDir, copy))).toBe(false)
    expect(f.folder.keptFromPhone().map((k) => k.rel)).toEqual([rel])
  })

  it('T4756: czekanie kopii -IPHONE- liczy się po ostatniej odpowiedzi o procesie OneDrive (jak stan nieustalony), nie po opóźnionym „OneDrive działa”', async () => {
    // The process stopped (its last answer); `oneDriveRunning` still says it runs (its 5 min).
    const f = await make({ oneDriveProcess: () => false })
    const phone = () => peerPresence(PHONE, f.now, { device: 'phone', phonePresence: f.now })
    for (let i = 0; i < 15; i++) {
      phone()
      if ((await f.advance(1)).settled) break
    }
    const copy = 'requests/r5-IPHONE-20261021T101500.json'
    mkdirSync(join(dataDir, 'requests'), { recursive: true })
    writeFileSync(join(dataDir, copy), JSON.stringify({ id: 'r5', title: 'z telefonu' }))
    await minutes(f, 15, phone)
    expect(existsSync(join(dataDir, copy))).toBe(true)
    expect(f.folder.keptFromPhone()).toEqual([])
  })

  it('T4757: wpis w dzienniku mówi, co rozstrzygnęło – rekord znany (wersja archiwum przyszła w ostatniej chwili) to nie „10 min czekania”', async () => {
    const lines: string[] = []
    const f = await make({ log: (_level, msg) => lines.push(msg) })
    const phone = () => peerPresence(PHONE, f.now, { device: 'phone', phonePresence: f.now })
    for (let i = 0; i < 15; i++) {
      phone()
      if ((await f.advance(1)).settled) break
    }
    const series = paths.record('series', 's1')
    const copy = 'series/s1-IPHONE-20261021T101500.json'
    mkdirSync(join(dataDir, 'series'), { recursive: true })
    writeFileSync(join(dataDir, copy), JSON.stringify({ id: 's1', title: 'seria z telefonu' }))
    await minutes(f, 10, phone)
    expect(existsSync(join(dataDir, copy))).toBe(true)
    // The series' archiving (a removal – D381) comes just before the look that ends the wait: the record is known – that decides.
    await f.folder.history.snapshot('series', 's1', { id: 's1', title: 'seria' }, 'archive')
    await minutes(f, 1, phone)
    expect(existsSync(join(dataDir, copy))).toBe(false)
    expect(f.folder.keptFromPhone().map((k) => k.rel)).toEqual([series])
    expect(lines.filter((l) => l.includes(copy))).toEqual([`kopia z telefonu ${copy}: rekordu nie ma w folderze danych – zmiana w historii (D889)`])
  })

  it('T4755: kopia -IPHONE- usunięta przez inny komputer w trakcie łączenia (przed migawką) – nic nie idzie do historii, nic nie jest zachowane', async () => {
    const f = await make()
    await f.advance(1)
    const rel = paths.record('request', 'r5')
    const copy = 'requests/r5-IPHONE-20261021T101500.json'
    mkdirSync(join(dataDir, 'requests'), { recursive: true })
    writeFileSync(join(dataDir, copy), JSON.stringify({ id: 'r5', title: 'z telefonu' }))
    // The other computer's removal comes while this one reads the record's history.
    const h = f.folder.history
    const lastReason = h.lastReason.bind(h)
    h.lastReason = async (...a: Parameters<typeof h.lastReason>) => {
      rmSync(join(dataDir, copy), { force: true })
      return lastReason(...a)
    }
    expect(await f.folder.records.joinCopy(copy, rel, undefined, true)).toEqual({ joined: false, conflicts: [] })
    expect(await h.list('request', 'r5')).toEqual([])
  })

  it('T4713: odpowiedź na pytanie o kopię -IPHONE- rekordu, który potem wyniesiono z folderu – zmiana w historii z informacją (D889)', async () => {
    const f = await make()
    const rel = paths.record('request', 'r1')
    await f.folder.edit([{ rel, create: true, edits: [{ path: ['id'], base: undefined, value: 'r1' }, { path: ['title'], base: undefined, value: 'zakupy' }] }])
    await f.advance(1)
    const copy = 'requests/r1-IPHONE-20261021T101500.json'
    writeFileSync(join(dataDir, copy), JSON.stringify({ id: 'r1', title: 'zakupy i apteka' }))
    f.now += 61_000
    await f.advance(1)
    expect(f.folder.copyConflicts.get(copy)?.conflicts.map((c) => c.path)).toEqual([['title']])
    renameSync(join(dataDir, rel), join(root, 'r1-wyniesiony.json'))
    await f.folder.resolveCopy(copy, 'theirs')
    expect(existsSync(join(dataDir, rel))).toBe(false)
    expect(existsSync(join(dataDir, copy))).toBe(false)
    expect(f.folder.keptFromPhone().map((k) => k.rel)).toEqual([rel])
  })

  it('stare zdarzenie innego komputera z zegara, który był rok z przodu, nie wstrzymuje zadań, gdy jego nowsze są zgodne', async () => {
    const f = await make()
    mkdirSync(join(dataDir, paths.logDir(DAY)), { recursive: true })
    const far = f.now + 365 * 24 * 3_600_000
    const line = (n: number, t: number) => eventLine({ id: `pcb-${n}`, c: 'pcb', n, t, l: Math.max(far, t) + n, v: 1, day: DAY, dom: 'meta', k: 'observe.alive', at: t } as unknown as AnyEvent)
    appendFileSync(join(dataDir, paths.log(DAY, 'pcb')), line(0, far) + line(1, f.now))
    const r = await f.advance(5)
    expect(r.problems.some((p) => p.startsWith('zegar'))).toBe(false)
    expect(events().some((e) => e.k === 'day.create')).toBe(true)
  })

  it('nowy rekord nad uszkodzonym plikiem: komunikat mówi, że trzeba go przywrócić z Historii (A3-18)', async () => {
    mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
    writeFileSync(join(dataDir, paths.day('2026-11-03')), '{"schema":1,')
    const f = await make()
    await expect(f.folder.edit([{ rel: paths.day('2026-11-03'), create: true, edits: [{ path: ['date'], base: undefined, value: '2026-11-03' }] }])).rejects.toThrow('uszkodzony')
  })

  it('dni zapisywane raz od dwóch prowadzących (kopia konfliktowa rd.json): wcześniejszy wygrywa bez pytania (A3-10)', async () => {
    writeFileSync(join(dataDir, paths.settings), JSON.stringify({ schema: 1, settings: [], gameFrom: '2026-11-16', note: 'a' }))
    writeFileSync(join(dataDir, 'rd-LAPTOP.json'), JSON.stringify({ schema: 1, settings: [], gameFrom: '2026-11-15', note: 'a' }))
    const f = await make()
    await f.advance(1)
    expect(f.folder.copyConflicts.size).toBe(0)
    expect(JSON.parse(readFileSync(join(dataDir, paths.settings), 'utf8')).gameFrom).toBe('2026-11-15')
    expect(existsSync(join(dataDir, 'rd-LAPTOP.json'))).toBe(false)
  })

  it('własny zegar rok do przodu i z powrotem: zegar logiczny wraca, zadania prowadzącego nie stają (A8-01)', async () => {
    const f = await make()
    const right = f.now
    f.now = right + 365 * 24 * 3_600_000
    f.folder.clock.rebase()
    f.folder.append({ day: DAY, dom: 'meta', k: 'observe.alive', at: f.now })
    f.now = right
    f.folder.clock.rebase()
    const r = await f.advance(5)
    expect(r.problems.some((p) => p.startsWith('zegar'))).toBe(false)
    expect(events().some((e) => e.k === 'day.create')).toBe(true)
    expect(f.folder.log.ownEvents(DAY).at(-1)!.l).toBeLessThan(right + 24 * 3_600_000)
  })

  it('obserwacja po uśpieniu: koniec przy uśpieniu, początek po wybudzeniu – raz, którakolwiek droga powie pierwsza', async () => {
    const f = await make()
    f.folder.suspend()
    f.folder.suspend()
    f.now += 20_000
    f.folder.unsettle('wake')
    f.folder.unsettle('wake')
    const own = f.folder.log.ownEvents(DAY)
    expect(own.filter((e) => e.k === 'observe.to').length).toBe(1)
    expect(own.filter((e) => e.k === 'observe.from' && (e as { why: string }).why === 'resume').length).toBe(1)
    // A sleep nobody announced (the scheduler's gap): the observation ends at the last check and starts again now.
    const last = f.now
    f.now += 3_600_000
    f.folder.unsettle('wake', last)
    const later = f.folder.log.ownEvents(DAY)
    expect(later.some((e) => e.k === 'observe.to' && (e as { at: number }).at === last)).toBe(true)
    expect(later.filter((e) => e.k === 'observe.from' && (e as { why: string }).why === 'resume').length).toBe(2)
  })

  it('jedno sprawdzenie listuje folder logu dnia dwa razy (własne kopie i odczyt), nie trzy', async () => {
    let lists = 0
    const fs: DataFs = { ...nodeFs, list: async (abs) => (abs.replace(/\\/g, '/').endsWith(paths.logDir(DAY)) && lists++, nodeFs.list(abs)) }
    const f = await make({ fs })
    await f.folder.check()
    // A click waits for the folder: the check writes it in one pass (no second comparison of the same log).
    f.folder.append({ day: DAY, dom: 'timer', k: 'disconnect.start', at: f.now })
    lists = 0
    await f.folder.check()
    expect(lists).toBe(2)
  })

  it('lista do pokazania (prośby): plik sprawdzony przed chwilą z pamięci; własna zmiana od razu, cudza najpóźniej po LIST_TRUST_MS', async () => {
    mkdirSync(join(dataDir, 'requests'), { recursive: true })
    const file = join(dataDir, paths.record('request', 'r1'))
    writeFileSync(file, JSON.stringify({ schema: 1, id: 'r1', createdAt: 1, state: 'queued', person: null, estimateMin: 15, note: 'a' }))
    let stats = 0
    const fs: DataFs = { ...nodeFs, stat: async (abs) => (abs.includes('requests') && stats++, nodeFs.stat(abs)) }
    const f = await make({ fs })
    const note = async () => ((await f.folder.collection('request')).find((r) => r.id === 'r1') as { note?: string } | undefined)?.note
    expect(await note()).toBe('a')
    stats = 0
    expect(await note()).toBe('a')
    expect(stats).toBe(0)
    // Another computer's change of the file: within the trust it is not looked at, after it – it is.
    writeFileSync(file, JSON.stringify({ schema: 1, id: 'r1', createdAt: 1, state: 'queued', person: null, estimateMin: 15, note: 'z laptopa' }))
    expect(await note()).toBe('a')
    f.now += LIST_TRUST_MS
    expect(await note()).toBe('z laptopa')
    // This computer's own edit: shown at once, also after the queue wrote it.
    await f.folder.edit([{ rel: paths.record('request', 'r1'), edits: [{ path: ['note'], base: 'z laptopa', value: 'moja' }], create: false, remove: false }])
    expect(await note()).toBe('moja')
    await f.folder.check()
    expect(await note()).toBe('moja')
    expect(JSON.parse(readFileSync(file, 'utf8')).note).toBe('moja')
    // A new file of another computer is looked at at once (the listing is read every time).
    writeFileSync(join(dataDir, paths.record('request', 'r2')), JSON.stringify({ schema: 1, id: 'r2', createdAt: 2, state: 'queued', person: null, estimateMin: 15, note: 'nowa' }))
    expect((await f.folder.collection('request')).map((r) => r.id)).toEqual(['r1', 'r2'])
  })
})

describe('kolejka edycji zablokowana przy starcie', () => {
  it('blokada pliku to nie uszkodzenie: kolejka nie jest odkładana ani nadpisywana i wraca po odczycie', async () => {
    mkdirSync(stateDir, { recursive: true })
    writeFileSync(join(stateDir, 'queue.v1.json'), JSON.stringify({ format: 1, entries: [{ id: 'e1', rel: 'templates/t.json', at: 1, schema: 1, edits: [{ path: ['name'], base: 'a', value: 'b' }] }] }))
    let busy = true
    const q = new EditQueue({ stateDir, computer: 'pca', read: (f) => (busy ? (() => { throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }) })() : readFileSync(f, 'utf8')) })
    q.load()
    q.add({ id: 'e2', rel: 'templates/t.json', at: 2, schema: 1, edits: [{ path: ['note'], base: undefined, value: 'x' }] })
    // Nothing set aside, nothing written over.
    expect(JSON.parse(readFileSync(join(stateDir, 'queue.v1.json'), 'utf8')).entries.map((e: { id: string }) => e.id)).toEqual(['e1'])
    busy = false
    q.load()
    expect(q.pending.map((e) => e.id)).toEqual(['e1', 'e2'])
    expect(JSON.parse(readFileSync(join(stateDir, 'queue.v1.json'), 'utf8')).entries.map((e: { id: string }) => e.id)).toEqual(['e1', 'e2'])
  })

  it('łączenie kopii konfliktowej idzie po przebiegu kolejki – nigdy między jego odczytem a zapisem (A3-03)', async () => {
    mkdirSync(stateDir, { recursive: true })
    const q = new EditQueue({ stateDir, computer: 'pca' })
    q.load()
    const order: string[] = []
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const records = {
      read: async () => {
        order.push('kolejka: odczyt')
        await gate
        order.push('kolejka: zapis')
        return { status: 'missing' }
      },
      write: async () => undefined,
      remove: async () => undefined
    } as unknown as RecordStore
    q.add({ id: 'e1', rel: 'requests/r.json', at: 1, schema: 1, create: true, edits: [{ path: ['id'], base: undefined, value: 'r' }] })
    const a = q.apply(records)
    const b = q.exclusive(async () => void order.push('kopia'))
    await new Promise((r) => setTimeout(r, 10))
    release()
    await Promise.all([a, b])
    expect(order).toEqual(['kolejka: odczyt', 'kolejka: zapis', 'kopia'])
  })

  it('wpis, którego nie udało się zapisać, nie zostaje w pamięci – nic go nie zapisze później (A3-15)', () => {
    mkdirSync(stateDir, { recursive: true })
    const q = new EditQueue({ stateDir, computer: 'pca' })
    q.load()
    // The queue's file is a folder: the write fails (not a lock – no retry).
    mkdirSync(join(stateDir, 'queue.v1.json'))
    expect(() => q.add({ id: 'e1', rel: 'templates/t.json', at: 1, schema: 1, edits: [{ path: ['name'], base: 'a', value: 'b' }] })).toThrow()
    expect(q.pending).toEqual([])
    // A save of several records is one write: none of them stays behind.
    expect(() => q.add({ id: 'e2', rel: 'templates/t.json', at: 2, schema: 1, edits: [] }, { id: 'e3', rel: 'rd.json', at: 2, schema: 1, edits: [] })).toThrow()
    expect(q.pending).toEqual([])
  })
})

describe('numery zdarzeń przy otwarciu z nieczytelnym własnym logiem (DA-5)', () => {
  const rel = paths.log(DAY, 'pca')
  const t0 = placeLogical(DAY, 9 * 60)
  /** This computer's log of today from before a reinstall: events n 0..4 (the new journal has none of them). */
  const oldLog = () => {
    mkdirSync(join(dataDir, rel, '..'), { recursive: true })
    writeFileSync(join(dataDir, rel), [0, 1, 2, 3, 4].map((n) => eventLine({ id: `pca-${n}`, c: 'pca', n, t: t0 + n, l: t0 + n, v: 1, day: DAY, dom: 'meta', k: 'observe.alive', at: t0 + n } as unknown as AnyEvent)).join(''))
  }
  /** The log's file failing its reads `times` times (OneDrive, an antivirus holding it). */
  const heldFs = (times: number): DataFs => ({
    ...nodeFs,
    read: async (abs) => {
      if (times > 0 && abs === join(dataDir, rel)) {
        times--
        throw Object.assign(new Error('zasób zajęty'), { code: 'EBUSY' })
      }
      return nodeFs.read(abs)
    }
  })
  const newEvents = (folder: DataFolder) => folder.log.ownEvents(DAY).filter((e) => e.t > t0 + 10)
  const inLog = () => new Set(readLogText(readFileSync(join(dataDir, rel), 'utf8')).events.map((e) => `${e.id}|${e.k}`))

  it('log zajęty chwilę przy otwarciu (nowy dziennik): czytany jeszcze raz – numery idą dalej od jego najwyższego, zdarzenia trafiają do logu', async () => {
    oldLog()
    const f = await make({ fs: heldFs(1) })
    await f.folder.check()
    const own = newEvents(f.folder)
    expect(own.length).toBeGreaterThan(0)
    expect(own.map((e) => e.n)).toEqual(own.map((_, i) => 5 + i))
    const ids = inLog()
    for (const e of own) expect(ids.has(`${e.id}|${e.k}`)).toBe(true)
  })

  it('log nieczytelny przez całe otwarcie (nowy dziennik): numery przeskakują daleko za znane (wpis w dzienniku), żaden się nie powtarza – zdarzenia trafiają do logu po odczycie', async () => {
    oldLog()
    const logged: string[] = []
    const f = await make({ fs: heldFs(2), log: (_level, msg) => void logged.push(msg) })
    expect(logged.some((m) => m.includes('nieczytelny przy otwarciu folderu z nowym dziennikiem'))).toBe(true)
    await f.folder.check()
    const own = newEvents(f.folder)
    expect(own.length).toBeGreaterThan(0)
    expect(own.every((e) => e.n >= OWN_NUMBERS_SKIP)).toBe(true)
    const ids = inLog()
    for (const e of own) expect(ids.has(`${e.id}|${e.k}`)).toBe(true)
  })

  it('dziennik z wcześniejszymi zdarzeniami: jego numer obejmuje log – nieczytelny log nie przesuwa numerów', async () => {
    oldLog()
    const first = await make()
    await first.folder.check()
    const before = first.folder.clock.last.n
    await first.folder.close('quit')
    const f = await make({ fs: heldFs(2) })
    expect(f.folder.clock.last.n).toBeGreaterThan(before)
    expect(f.folder.clock.last.n).toBeLessThan(OWN_NUMBERS_SKIP)
  })
})

describe('zejście do rezerwy (E2)', () => {
  it('prowadzący rejestruje zejście raz, z identyfikatorem wyliczonym z dnia, puli i chwili', async () => {
    writeFileSync(join(dataDir, paths.settings), JSON.stringify({ schema: 1, settings: [] }))
    const f = await make({ at: '08:00' })
    const yes = [2, 2] as const
    f.folder.append({ day: DAY, dom: 'energy', k: 'energy.checkin', at: f.now, answers: { head: yes, emotions: yes, senses: yes, body: yes } })
    const r = await f.advance(5)
    expect(r.leader.iLead && r.settled).toBe(true)
    // Głowa 25 → 15: rezerwa o 08:05.
    f.folder.append({ day: DAY, dom: 'energy', k: 'energy.relative', at: f.now, pool: 'head', delta: -10, before: { head: 25, emotions: 25, senses: 25, body: 25 } })
    const at = f.now
    // Minuta zejścia nie jest jeszcze zamknięta (zdarzenia do 30 s po niej też do niej należą): bez zapisu.
    await f.folder.check()
    expect(events().filter((e) => e.k === 'energy.reserve')).toEqual([])
    await f.advance(3)
    const reserve = events().filter((e) => e.k === 'energy.reserve')
    expect(reserve).toEqual([expect.objectContaining({ dom: 'energy', pool: 'head', at, silent: false })])
    const { energy } = await f.folder.energyState(DAY)
    expect(energy.descents.map((d) => d.recorded)).toEqual([true])
  })

  it('zejście z minuty sygnału, który jeszcze można cofnąć na pasku (10 s, D564 P18), czeka na koniec tych 10 s; cofnięty – nie ma zejścia', async () => {
    writeFileSync(join(dataDir, paths.settings), JSON.stringify({ schema: 1, settings: [] }))
    const f = await make({ at: '08:00' })
    const yes = [2, 2] as const
    f.folder.append({ day: DAY, dom: 'energy', k: 'energy.checkin', at: f.now, answers: { head: yes, emotions: yes, senses: yes, body: yes } })
    const r = await f.advance(5)
    expect(r.leader.iLead && r.settled).toBe(true)
    // Głowa 25 → 15 at 08:05:29 (its minute 08:05); at 08:05:31 the gate closes that minute – the assessment is 2 s old.
    const minute = f.now
    f.now = minute + 29_000
    const rel = f.folder.append({ day: DAY, dom: 'energy', k: 'energy.relative', at: f.now, pool: 'head', delta: -10, before: { head: 25, emotions: 25, senses: 25, body: 25 } })
    f.now = minute + 31_000
    await f.folder.check()
    expect(events().filter((e) => e.k === 'energy.reserve')).toEqual([])
    // Taken back within its 10 s: no descent then, nor later.
    f.folder.append({ day: DAY, dom: 'timer', k: 'undo', at: f.now, target: rel.id, reason: 'user' })
    f.now = minute + 45_000
    await f.folder.check()
    await f.advance(2)
    expect(events().filter((e) => e.k === 'energy.reserve')).toEqual([])
    // Another, not taken back: registered once its 10 s are over.
    const again = minute + 4 * 60_000 + 29_000
    f.now = again
    f.folder.append({ day: DAY, dom: 'energy', k: 'energy.relative', at: f.now, pool: 'head', delta: -10, before: { head: 25, emotions: 25, senses: 25, body: 25 } })
    f.now = again + 2_000
    await f.folder.check()
    expect(events().filter((e) => e.k === 'energy.reserve')).toEqual([])
    // Its 10 s and the margin for the write of a „Cofnij” clicked at their end (5 s): only then.
    f.now = again + 11_000
    await f.folder.check()
    expect(events().filter((e) => e.k === 'energy.reserve')).toEqual([])
    f.now = again + 16_000
    await f.folder.check()
    expect(events().filter((e) => e.k === 'energy.reserve')).toEqual([expect.objectContaining({ pool: 'head' })])
  })
})

describe('bramka minut i kopia zdarzenia o wyliczonym identyfikatorze', () => {
  it('numer przegranej kopii zdarzenia (dwa komputery zapisały to samo id) jest widoczny jako ostatni tego komputera', async () => {
    mkdirSync(join(dataDir, paths.logDir(DAY)), { recursive: true })
    const base = { day: DAY, dom: 'timer', k: 'hardend.pass', v: 1, id: 'auto-1' }
    writeFileSync(join(dataDir, paths.log(DAY, 'pca')), eventLine({ ...base, c: 'pca', n: 3, t: 10, l: 10, at: 10 } as unknown as AnyEvent))
    writeFileSync(join(dataDir, paths.log(DAY, 'pcb')), eventLine({ ...base, c: 'pcb', n: 7, t: 20, l: 20, at: 20 } as unknown as AnyEvent))
    const log = new EventLog({ fs: nodeFs, dataDir, stateDir, computer: 'pcc', clock: new EventClock({ wall: () => 1000, mono: () => 0 }), rulesVersion: 1 })
    const read = await log.readDay(DAY)
    expect(read.events).toHaveLength(1)
    expect(read.lastByComputer).toEqual({ pca: 3, pcb: 7 })
  })
})
