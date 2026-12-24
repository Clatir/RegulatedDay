/**
 * The data layer on a real folder: names of files and conflict copies, the log's text, the event log with its journal
 * (OneDrive swapping the own log, conflict copies of it, other computers' logs, a failed listing, a log that got shorter),
 * records (broken never written over, conflict copies joined), the queue of edits and the presence files.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { classify, paths } from '@shared/data/paths'
import { deepEqual, recordEdit } from '@shared/data/merge'
import { dayFileFrom } from '@shared/model/plan'
import { eventLine, mergeEvents, readLogText } from '@shared/data/logText'
import { AHEAD_LIMIT_MS, EventClock } from '@shared/data/clock'
import type { AnyEvent } from '@shared/model/events'
import { nodeFs, type DataFs } from '../../src/main/data/fsio'
import { EventLog } from '../../src/main/data/eventLog'
import { KEPT_MARK, MAX_PER_RECORD, RecordHistory } from '../../src/main/data/history'
import { RecordStore } from '../../src/main/data/records'
import { EditQueue, type KeepGone } from '../../src/main/data/editQueue'
import { PresenceStore } from '../../src/main/data/presenceStore'

let root: string
let dataDir: string
let stateDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-data-'))
  dataDir = join(root, 'OneDrive', 'RegulatedDay')
  stateDir = join(root, 'appdata', 'folders', 'x')
  mkdirSync(dataDir, { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const clockAt = (start: number) => {
  let wall = start
  let mono = 0
  const src = { wall: () => wall, mono: () => mono }
  return { src, advance: (ms: number) => ((wall += ms), (mono += ms)), jumpWall: (ms: number) => (wall += ms) }
}

const ev = (c: string, n: number, extra: Record<string, unknown> = {}): AnyEvent =>
  ({ id: `${c}-${n}`, c, n, t: 1000 + n, l: 1000 + n, v: 1, day: '2026-10-21', dom: 'timer', k: 'disconnect.start', at: 1000 + n, ...extra }) as AnyEvent

describe('nazwy plików', () => {
  it('rozpoznaje pliki danych i kopie konfliktowe OneDrive', () => {
    expect(classify('days/2026/2026-10-21.json')).toMatchObject({ kind: 'day', conflict: false, date: '2026-10-21' })
    expect(classify('days/2026/2026-10-21-DESKTOP-ABC12.json')).toMatchObject({ kind: 'day', conflict: true, canonical: 'days/2026/2026-10-21.json' })
    expect(classify('log/2026/2026-10-21/a1b2c3.jsonl')).toMatchObject({ kind: 'log', conflict: false, computer: 'a1b2c3' })
    expect(classify('log/2026/2026-10-21/a1b2c3-LAPTOP.jsonl')).toMatchObject({ kind: 'log', conflict: true, canonical: 'log/2026/2026-10-21/a1b2c3.jsonl' })
    expect(classify('templates/szablon-sobota.json')).toMatchObject({ kind: 'template', conflict: false, id: 'szablon-sobota' })
    expect(classify('templates/szablon-sobota-DESKTOP-1.json')).toMatchObject({ kind: 'template', conflict: true, canonical: 'templates/szablon-sobota.json' })
    expect(classify('templates/abc (1).json')).toMatchObject({ conflict: true, canonical: 'templates/abc.json' })
    expect(classify('rd-DESKTOP-ABC.json')).toMatchObject({ kind: 'settings', conflict: true })
    expect(classify('.presence/pca.json')).toMatchObject({ kind: 'presence', computer: 'pca' })
    expect(classify('days/2026/.2026-10-21.json.tmp-abcd')).toBeNull()
    expect(classify('notes.txt')).toBeNull()
  })
})

describe('tekst logu', () => {
  it('pomija uciętą ostatnią linię, uszkodzoną w środku zgłasza, plik zostaje do dopisywania', () => {
    const text = eventLine(ev('a', 0)) + '{"broken"\n' + eventLine(ev('a', 2)) + eventLine(ev('a', 3)).slice(0, 20)
    const r = readLogText(text)
    expect(r.events.map((e) => e.n)).toEqual([0, 2])
    expect(r.problems).toEqual([{ line: 2, why: 'składnia' }])
    expect(r.cutTail).toBe(true)
    expect(r.endsWithNewline).toBe(false)
  })

  it('zachowuje nieznane zdarzenia i pola innych wersji', () => {
    const line = JSON.stringify({ ...ev('b', 1), k: 'future.kind', extra: { x: 1 } })
    const [e] = readLogText(`${line}\n`).events
    expect(e && 'unknown' in e).toBe(true)
    expect(JSON.parse(eventLine(e!))).toMatchObject({ k: 'future.kind', extra: { x: 1 } })
  })

  it('suma po identyfikatorach; ten sam identyfikator: nowsza wersja reguł, potem mniejszy zegar logiczny', () => {
    const a = { ...ev('a', 1), id: 'auto-x', v: 1, l: 50 } as AnyEvent
    const b = { ...ev('b', 1), id: 'auto-x', v: 1, l: 40 } as AnyEvent
    const c = { ...ev('b', 2), id: 'auto-x', v: 2, l: 90 } as AnyEvent
    expect(mergeEvents([a], [b]).map((e) => e.c)).toEqual(['b'])
    expect(mergeEvents([a], [b], [c])[0]!.v).toBe(2)
  })
})

describe('zegar zdarzeń', () => {
  it('zegar logiczny rośnie, długości liczy zegar monotoniczny mimo skoku zegara ściennego', () => {
    const k = clockAt(Date.parse('2026-10-21T08:00:00Z'))
    const clock = new EventClock(k.src)
    const first = clock.stamp()
    k.advance(60_000)
    k.jumpWall(-3_600_000)
    const second = clock.stamp()
    expect(second.t - first.t).toBe(60_000)
    expect(second.l).toBeGreaterThan(first.l)
    expect(second.n).toBe(first.n + 1)
  })

  it('zdarzenie innego komputera ponad 24 h do przodu nie przesuwa zegara logicznego i daje ostrzeżenie', () => {
    const k = clockAt(Date.parse('2026-10-21T08:00:00Z'))
    const clock = new EventClock(k.src, { lastN: 9, lastL: 0 })
    expect(clock.observe(clock.now() + AHEAD_LIMIT_MS + 1)).toBe(false)
    expect(clock.aheadSeen).toBe(true)
    expect(clock.observe(clock.now() + 5 * 60_000)).toBe(true)
    const s = clock.stamp()
    expect(s.n).toBe(10)
    expect(s.l).toBe(clock.now() + 5 * 60_000 + 1)
  })
})

describe('log zdarzeń z lokalnym dziennikiem', () => {
  const make = (computer = 'pca', fs: DataFs = nodeFs) => {
    const k = clockAt(Date.parse('2026-10-21T08:00:00Z'))
    const restored = EventLog.readJournal(stateDir)
    const clock = new EventClock(k.src, restored)
    const log = new EventLog({ fs, dataDir, stateDir, computer, clock, rulesVersion: 1 })
    log.open()
    return { log, clock, k }
  }
  const own = () => join(dataDir, paths.log('2026-10-21', 'pca'))

  it('zdarzenie trafia najpierw do dziennika, potem do logu na OneDrive', async () => {
    const { log } = make()
    const e = log.append({ day: '2026-10-21', dom: 'timer', k: 'disconnect.start', at: 1 })
    expect(readFileSync(join(stateDir, 'journal.v1.jsonl'), 'utf8')).toContain(e.id)
    expect(existsSync(own())).toBe(false)
    await log.flush()
    expect(readLogText(readFileSync(own(), 'utf8')).events.map((x) => x.id)).toEqual([e.id])
  })

  it('log podmieniony przez OneDrive na starszy dostaje brakujące zdarzenia przy sprawdzeniu', async () => {
    const { log } = make()
    const a = log.append({ day: '2026-10-21', dom: 'timer', k: 'disconnect.start', at: 1 })
    await log.flush()
    const older = readFileSync(own(), 'utf8')
    const b = log.append({ day: '2026-10-21', dom: 'timer', k: 'disconnect.end', at: 2 })
    await log.flush()
    writeFileSync(own(), older)
    await log.ensure('2026-10-21')
    expect(readLogText(readFileSync(own(), 'utf8')).events.map((x) => x.id).sort()).toEqual([a.id, b.id].sort())
  })

  it('zapis i sprawdzenie logu naraz nie dopisują tego samego zdarzenia dwa razy', async () => {
    const { log } = make()
    const e = log.append({ day: '2026-10-21', dom: 'timer', k: 'disconnect.start', at: 1 })
    await Promise.all([log.flush(), log.ensure('2026-10-21'), log.ensure('2026-10-21')])
    const lines = readFileSync(own(), 'utf8').split('\n').filter(Boolean)
    expect(lines.filter((l) => l.includes(e.id))).toHaveLength(1)
  })

  it('przed dopisaniem kończy linię, gdy plik nie kończy się znakiem nowej linii', async () => {
    const { log } = make()
    mkdirSync(join(dataDir, paths.logDir('2026-10-21')), { recursive: true })
    writeFileSync(own(), eventLine(ev('pca', 100)).slice(0, -1))
    log.append({ day: '2026-10-21', dom: 'timer', k: 'disconnect.start', at: 1 })
    await log.flush()
    const r = readLogText(readFileSync(own(), 'utf8'))
    expect(r.events).toHaveLength(2)
    expect(r.problems).toEqual([])
  })

  it('kopie konfliktowe własnego logu łączy tylko jego komputer, jako sumę po identyfikatorach', async () => {
    const { log } = make()
    const a = log.append({ day: '2026-10-21', dom: 'timer', k: 'disconnect.start', at: 1 })
    await log.flush()
    const copy = join(dataDir, paths.logDir('2026-10-21'), 'pca-LAPTOP.jsonl')
    writeFileSync(copy, eventLine(ev('pca', 50)))
    await log.ensure('2026-10-21')
    expect(existsSync(copy)).toBe(false)
    expect(readLogText(readFileSync(own(), 'utf8')).events.map((x) => x.id).sort()).toEqual([a.id, 'pca-50'].sort())
    // Another computer leaves a copy of someone else's log alone.
    const other = join(dataDir, paths.logDir('2026-10-21'), 'pcb-DESKTOP.jsonl')
    writeFileSync(other, eventLine(ev('pcb', 1)))
    await log.ensure('2026-10-21')
    expect(existsSync(other)).toBe(true)
    const day = await log.readDay('2026-10-21')
    expect(day.events.map((x) => x.id)).toContain('pcb-1')
  })

  it('czyta logi wszystkich komputerów; błąd listy plików to „nieznane”, nigdy pusty dzień', async () => {
    const { log } = make()
    mkdirSync(join(dataDir, paths.logDir('2026-10-21')), { recursive: true })
    writeFileSync(join(dataDir, paths.log('2026-10-21', 'pcb')), eventLine(ev('pcb', 0)) + eventLine(ev('pcb', 1)))
    const ok = await log.readDay('2026-10-21')
    expect(ok.complete).toBe(true)
    expect(ok.lastByComputer.pcb).toBe(1)
    const failing: DataFs = { ...nodeFs, list: async () => Promise.reject(new Error('EIO')) }
    const log2 = new EventLog({ fs: failing, dataDir, stateDir, computer: 'pca', clock: new EventClock(clockAt(0).src), rulesVersion: 1 })
    const unknown = await log2.readDay('2026-10-21')
    expect(unknown.complete).toBe(false)
    // The same log object keeps what it had read: still not empty.
    const cachedFail = await new EventLog({ fs: { ...nodeFs, list: (p) => (p.includes('log') ? Promise.reject(new Error('EIO')) : nodeFs.list(p)) }, dataDir, stateDir, computer: 'pca', clock: new EventClock(clockAt(0).src), rulesVersion: 1 }).readDay('2026-10-21')
    expect(cachedFail.complete).toBe(false)
  })

  it('log, który się skrócił, jest czytany od początku', async () => {
    const { log } = make()
    const file = join(dataDir, paths.log('2026-10-21', 'pcb'))
    mkdirSync(join(dataDir, paths.logDir('2026-10-21')), { recursive: true })
    writeFileSync(file, eventLine(ev('pcb', 0)) + eventLine(ev('pcb', 1)) + eventLine(ev('pcb', 2)))
    expect((await log.readDay('2026-10-21')).events).toHaveLength(3)
    writeFileSync(file, eventLine(ev('pcb', 5)))
    const again = await log.readDay('2026-10-21')
    expect(again.events.map((e) => e.id)).toEqual(['pcb-5'])
  })

  it('po restarcie dziennik odtwarza numer zdarzenia i zegar logiczny', async () => {
    const first = make()
    first.log.append({ day: '2026-10-21', dom: 'timer', k: 'disconnect.start', at: 1 })
    const e2 = first.log.append({ day: '2026-10-21', dom: 'timer', k: 'disconnect.end', at: 2 })
    const second = make()
    const e3 = second.log.append({ day: '2026-10-21', dom: 'timer', k: 'disconnect.start', at: 3 })
    expect(e3.n).toBe(e2.n + 1)
    expect(e3.l).toBeGreaterThan(e2.l)
    expect(second.log.pendingDays).toContain('2026-10-21')
  })
})

describe('rekordy, historia i kolejka edycji', () => {
  const make = (fs: DataFs = nodeFs) => {
    let now = Date.parse('2026-10-21T08:00:00Z')
    const history = new RecordHistory({ fs, dataDir, computer: 'pca', now: () => now })
    const records = new RecordStore({ fs, dataDir, computer: 'pca', history, now: () => now })
    return { records, history, tick: (ms: number) => (now += ms) }
  }

  it('uszkodzony plik trafia na listę problemów i nigdy nie jest nadpisywany', async () => {
    const { records } = make()
    mkdirSync(join(dataDir, 'templates'), { recursive: true })
    writeFileSync(join(dataDir, 'templates/t1.json'), '{"id": "t1", ')
    expect((await records.read('templates/t1.json')).status).toBe('broken')
    await expect(records.write('templates/t1.json', { id: 't1' })).rejects.toThrow(/Uszkodzony/)
    expect(readFileSync(join(dataDir, 'templates/t1.json'), 'utf8')).toBe('{"id": "t1", ')
    expect(records.problems.has('templates/t1.json')).toBe(true)
  })

  it('historia: edycje z jednej minuty dają jedną migawkę', async () => {
    const { records, history, tick } = make()
    await records.write('templates/t1.json', { id: 't1', name: 'a' })
    await records.write('templates/t1.json', { id: 't1', name: 'b' })
    tick(20_000)
    await records.write('templates/t1.json', { id: 't1', name: 'c' })
    tick(61_000)
    await records.write('templates/t1.json', { id: 't1', name: 'd' })
    const versions = await history.list('template', 't1')
    expect(versions.map((v) => (v.record as { name: string }).name)).toEqual(['c', 'a'])
  })

  it('kopia konfliktowa: ta sama treść znika, dopisania łączą się, różne wartości zostają pytaniem', async () => {
    const { records } = make()
    await records.write('days/2026/2026-10-21.json', { date: '2026-10-21', wakeMin: 360, blocks: [{ id: 'a', durationMin: 30 }] })
    writeFileSync(join(dataDir, 'days/2026/2026-10-21-LAPTOP.json'), JSON.stringify({ date: '2026-10-21', wakeMin: 360, blocks: [{ id: 'a', durationMin: 30 }] }))
    expect(await records.joinCopy('days/2026/2026-10-21-LAPTOP.json', 'days/2026/2026-10-21.json')).toEqual({ joined: true, conflicts: [] })
    writeFileSync(join(dataDir, 'days/2026/2026-10-21-LAPTOP.json'), JSON.stringify({ date: '2026-10-21', wakeMin: 360, blocks: [{ id: 'a', durationMin: 30 }, { id: 'b', durationMin: 15 }] }))
    expect((await records.joinCopy('days/2026/2026-10-21-LAPTOP.json', 'days/2026/2026-10-21.json')).joined).toBe(true)
    const day = (await records.read('days/2026/2026-10-21.json')) as { status: 'ok'; value: { blocks: unknown[] } }
    expect(day.value.blocks).toHaveLength(2)
    writeFileSync(join(dataDir, 'days/2026/2026-10-21-LAPTOP.json'), JSON.stringify({ date: '2026-10-21', wakeMin: 330, blocks: [{ id: 'a', durationMin: 30 }, { id: 'b', durationMin: 15 }] }))
    const asked = await records.joinCopy('days/2026/2026-10-21-LAPTOP.json', 'days/2026/2026-10-21.json')
    expect(asked.joined).toBe(false)
    expect(asked.conflicts.map((c) => c.path.join('.'))).toEqual(['wakeMin'])
    expect(await records.conflictCopies('days/2026')).toEqual([{ copy: 'days/2026/2026-10-21-LAPTOP.json', canonical: 'days/2026/2026-10-21.json' }])
  })

  it('kolejka: zmiana pól z wartościami bazowymi; zmiana po obu stronach to pytanie, usunięty gdzie indziej – nigdy cicho przywracany', async () => {
    const { records } = make()
    await records.write('templates/t1.json', { id: 't1', name: 'a', note: 'x' })
    const q = new EditQueue({ stateDir, computer: 'pca' })
    q.add({ id: 'e1', rel: 'templates/t1.json', at: 1, schema: 1, edits: [{ path: ['name'], base: 'a', value: 'b' }] })
    // The queue is on disk: a new start sees it.
    const q2 = new EditQueue({ stateDir, computer: 'pca' })
    q2.load()
    expect(q2.pending).toHaveLength(1)
    expect((await q2.apply(records))[0]!.status).toBe('applied')
    q2.add({ id: 'e2', rel: 'templates/t1.json', at: 2, schema: 1, edits: [{ path: ['note'], base: 'y', value: 'z' }, { path: ['name'], base: 'b', value: 'c' }] })
    const out = await q2.apply(records)
    expect(out[0]).toMatchObject({ status: 'conflict', fields: [{ path: ['note'], now: 'x' }] })
    expect(((await records.read('templates/t1.json')) as unknown as { value: { name: string } }).value.name).toBe('c')
    expect(q2.pending[0]!.edits.map((e) => e.path[0])).toEqual(['note'])
    q2.add({ id: 'e3', rel: 'templates/gone.json', at: 3, schema: 1, edits: [{ path: ['name'], base: 'a', value: 'b' }] })
    expect((await q2.apply(records)).find((o) => o.id === 'e3')!.status).toBe('removedElsewhere')
    expect(existsSync(join(dataDir, 'templates/gone.json'))).toBe(false)
  })

  it('D1095: ta sama sprawa odhaczona tu i na drugim urządzeniu (kolejka i kopia konfliktowa) – wcześniejsze odhaczenie bez pytania, także z dwóch dni; Twoja późniejsza zmiana godziny nie ginie', async () => {
    const REL = 'requests/r1.json'
    const COPY = 'requests/r1-LAPTOP.json'
    const { records } = make()
    const open = { id: 'r1', kind: 'task', title: 'Raport', state: 'planned', list: 'today', doneAt: null, listSetDay: '2026-10-20' }
    const done = (doneAt: number, listSetDay: string) => ({ ...open, state: 'done', list: 'done', doneAt, listSetDay })
    const [early, late] = [done(1_000, '2026-10-21'), done(2_000, '2026-10-22')]
    const file = async () => {
      const { updatedAt: _a, updatedBy: _b, ...rest } = ((await records.read(REL)) as { value: Record<string, unknown> }).value
      return rest
    }
    const edit = (id: string, from: Record<string, unknown>, to: Record<string, unknown>) => ({ id, at: 1, schema: 1, rel: REL, edits: recordEdit(REL, from, to)!.edits })
    let n = 0
    for (const [theirs, mine] of [[early, late], [late, early]]) {
      // The queue: the edit made over the open task meets the tick of the other device.
      await records.write(REL, theirs!)
      const q = new EditQueue({ stateDir, computer: 'pca' })
      q.add(edit(`e${++n}`, open, mine!))
      expect((await q.apply(records)).map((o) => o.status)).toEqual(['applied'])
      expect(q.pending).toEqual([])
      expect(await file()).toEqual(early)
      // The copy OneDrive (or the phone) put beside the file.
      await records.write(REL, theirs!)
      writeFileSync(join(dataDir, COPY), JSON.stringify(mine))
      expect(await records.joinCopy(COPY, REL)).toEqual({ joined: true, conflicts: [] })
      expect(await file()).toEqual(early)
    }
    // Nobody changed it elsewhere: your own edit of the moment is laid as it is (an older version brought back).
    const q = new EditQueue({ stateDir, computer: 'pca' })
    q.add(edit('own', early, late))
    expect((await q.apply(records)).map((o) => o.status)).toEqual(['applied'])
    expect(await file()).toEqual(late)
    // Taken back there – not the same thing: a question.
    await records.write(REL, { ...open, list: 'week', state: 'queued', listSetDay: '2026-10-21' })
    q.add(edit('back', { ...open, listSetDay: '2026-10-19' }, early))
    expect((await q.apply(records)).map((o) => o.status)).toEqual(['conflict'])
  })

  it('DA-1: edycja nowego pola bloku usuniętego gdzie indziej – pytanie, nigdy element bez id; „Zostaw moje” kończy pytanie, zmiana – w historii dnia', async () => {
    const { records, history } = make()
    const REL = 'days/2026/2026-10-21.json'
    const b1 = { id: 'b1', categoryId: 'praca', startMin: 540, durationMin: 60 }
    const b2 = { id: 'b2', categoryId: 'spacer', startMin: 660, durationMin: 30 }
    const seen = { schema: 1, date: '2026-10-21', blocks: [b1, b2] }
    await records.write(REL, seen)
    // This computer adds a note to b1 – as recordEdit makes it: the path blocks/#b1/note, no base.
    const e = recordEdit(REL, seen, { ...seen, blocks: [{ ...b1, note: 'ważne' }, b2] })!
    expect(e.edits).toEqual([{ path: ['blocks', '#b1', 'note'], base: undefined, value: 'ważne' }])
    // Meanwhile another computer removed b1 (the version before it kept in the history).
    await records.write(REL, { ...seen, blocks: [b2] })
    const q = new EditQueue({ stateDir, computer: 'pca' })
    q.add({ id: 'e1', rel: e.rel, at: 1, schema: 1, edits: e.edits })
    const file = async () => ((await records.read(REL)) as { value: Record<string, unknown> }).value
    // A question, as for a field with a base (its value there now none) – never „applied” with an item without its id.
    expect((await q.apply(records))[0]).toMatchObject({ status: 'conflict', fields: [{ path: ['blocks', '#b1', 'note'], value: 'ważne', now: undefined }] })
    expect((await file()).blocks).toEqual([b2])
    expect(dayFileFrom(await file(), '2026-10-21').blocks.map((b) => b.id)).toEqual(['b2'])
    // The window sees the day as the folder has it (no item without its id laid over it – its next edit of b2 stays one of b2's fields).
    expect(q.overlay(REL, await file())!.blocks).toEqual([b2])
    // „Zostaw moje” with nowhere to keep the change: the question stays as it is.
    expect(await q.resolve('e1', 'mine')).toBe(false)
    expect(q.questions().map((x) => x.edit.id)).toEqual(['e1'])
    // „Zostaw moje”: the question ends – the next run asks nothing – the day stays without the block, your version is in its history
    // (the day as it was before the removal, with your note: „Przywróć” brings it back).
    // The day's history listed before the queue's turn (as `hub.resolve` lists it – never from inside one).
    const versions = (await history.list('day', '2026-10-21')).map((v) => v.record)
    const keep: KeepGone = (x, fields) => records.keepGone(x.rel, fields, versions)
    expect(await q.resolve('e1', 'mine', undefined, keep)).toBe(true)
    expect((await q.apply(records)).map((o) => o.status)).toEqual(['applied'])
    expect(q.questions()).toEqual([])
    expect(q.pending).toEqual([])
    expect(await q.apply(records)).toEqual([])
    expect((await file()).blocks).toEqual([b2])
    const kept = (await history.list('day', '2026-10-21')).filter((v) => v.reason === 'conflict')
    expect(kept.map((v) => (v.record as { blocks: unknown[] }).blocks)).toEqual([[{ ...b1, note: 'ważne' }, b2]])
    expect(kept[0]!.file).toContain(`_conflict_${KEPT_MARK}`)
  })

  it('DA-1: wersja zachowana przez „Zostaw moje” nie wypada z historii przy kolejnych edycjach rekordu (poza limitem MAX_PER_RECORD wersji edycji)', async () => {
    const { records, history, tick } = make()
    const REL = 'days/2026/2026-10-23.json'
    await records.write(REL, { schema: 1, date: '2026-10-23', blocks: [] })
    expect(await records.keepGone(REL, [{ path: ['blocks', '#b1', 'note'], value: 'ważne' }], [])).toEqual([['blocks', '#b1', 'note']])
    // A busy day: far more edits than the versions a record keeps.
    for (let i = 0; i < MAX_PER_RECORD + 5; i++) {
      tick(61_000)
      await records.write(REL, { schema: 1, date: '2026-10-23', blocks: [], wakeMin: 300 + i })
    }
    const versions = await history.list('day', '2026-10-23')
    expect(versions.filter((v) => v.reason === 'edit')).toHaveLength(MAX_PER_RECORD)
    expect(versions.filter((v) => v.reason === 'conflict').map((v) => (v.record as { blocks: unknown[] }).blocks)).toEqual([[{ id: 'b1', note: 'ważne' }]])
  })

  it('DA-1: „Zostaw moje” pola z bazą bloku usuniętego – wersja w historii; bloku nie było w żadnej wersji – z id; blok wrócił w międzyczasie – pole się kładzie; „Przyjmij…” – wpis znika', async () => {
    const { records, history, tick } = make()
    const REL = 'days/2026/2026-10-22.json'
    const day = (blocks: unknown[]) => ({ schema: 1, date: '2026-10-22', blocks })
    const blocksNow = async () => ((await records.read(REL)) as { value: Record<string, unknown> }).value.blocks
    const conflictVersions = async () => (await history.list('day', '2026-10-22')).filter((v) => v.reason === 'conflict').map((v) => (v.record as { blocks: unknown[] }).blocks)
    // The day's history listed before each answer (as `hub.resolve` lists it – before the queue's turn, never from inside one).
    const keep = async (): Promise<KeepGone> => {
      const versions = (await history.list('day', '2026-10-22')).map((v) => v.record)
      return (x, fields) => records.keepGone(x.rel, fields, versions)
    }
    const b1 = { id: 'b1', categoryId: 'praca', startMin: 540, durationMin: 60, note: 'stara' }
    await records.write(REL, day([b1]))
    const q = new EditQueue({ stateDir, computer: 'pca' })
    q.add({ id: 'e1', rel: REL, at: 1, schema: 1, edits: [{ path: ['blocks', '#b1', 'note'], base: 'stara', value: 'nowa' }] })
    await records.write(REL, day([]))
    expect((await q.apply(records))[0]!.status).toBe('conflict')
    expect(await q.resolve('e1', 'mine', undefined, await keep())).toBe(true)
    expect((await q.apply(records)).map((o) => o.status)).toEqual(['applied'])
    expect(await blocksNow()).toEqual([])
    expect(await conflictVersions()).toEqual([[{ ...b1, note: 'nowa' }]])
    // A block no version had (added and removed elsewhere within a minute): the file now with the block made with its id.
    tick(61_000)
    q.add({ id: 'e2', rel: REL, at: 2, schema: 1, edits: [{ path: ['blocks', '#b9', 'note'], base: undefined, value: 'x' }] })
    expect((await q.apply(records))[0]!.status).toBe('conflict')
    expect(await q.resolve('e2', 'mine', undefined, await keep())).toBe(true)
    expect((await q.apply(records)).map((o) => o.status)).toEqual(['applied'])
    expect((await conflictVersions()).some((b) => deepEqual(b, [{ id: 'b9', note: 'x' }]))).toBe(true)
    // The block back in the file before the answer: „Zostaw moje” lays the field on it (nothing to keep elsewhere).
    q.add({ id: 'e3', rel: REL, at: 3, schema: 1, edits: [{ path: ['blocks', '#b5', 'note'], base: undefined, value: 'y' }] })
    expect((await q.apply(records))[0]!.status).toBe('conflict')
    const b5 = { id: 'b5', categoryId: 'praca', startMin: 700, durationMin: 30 }
    await records.write(REL, day([b5]))
    expect(await q.resolve('e3', 'mine', undefined, await keep())).toBe(true)
    expect((await q.apply(records)).map((o) => o.status)).toEqual(['applied'])
    expect(await blocksNow()).toEqual([{ ...b5, note: 'y' }])
    // „Przyjmij z innego komputera”: the entry goes, nothing kept, the day as it is.
    q.add({ id: 'e4', rel: REL, at: 4, schema: 1, edits: [{ path: ['blocks', '#b7', 'note'], base: undefined, value: 'z' }] })
    expect((await q.apply(records))[0]!.status).toBe('conflict')
    const before = (await conflictVersions()).length
    expect(await q.resolve('e4', 'theirs', undefined, await keep())).toBe(true)
    expect(q.pending).toEqual([])
    expect((await conflictVersions()).length).toBe(before)
    // A block added (the whole item) and then a field of it: laid as ever.
    const b3 = { id: 'b3', categoryId: 'praca', startMin: 600, durationMin: 30 }
    q.add({ id: 'e5', rel: REL, at: 5, schema: 1, edits: [{ path: ['blocks', '#b3'], base: undefined, value: b3 }] })
    q.add({ id: 'e6', rel: REL, at: 6, schema: 1, edits: [{ path: ['blocks', '#b3', 'note'], base: undefined, value: 'nowy' }] })
    expect((await q.apply(records)).map((o) => o.status)).toEqual(['applied', 'applied'])
    expect(await blocksNow()).toEqual([{ ...b5, note: 'y' }, { ...b3, note: 'nowy' }])
  })

  it('DA-2: kopia konfliktowa rekordu usuniętego nie przywraca go, gdy historii nie da się teraz wylistować (EBUSY); po odczycie – do historii', async () => {
    const REL = 'requests/r1.json'
    const COPY = 'requests/r1-DESKTOP-B.json'
    expect(classify(COPY)).toMatchObject({ conflict: true, canonical: REL })
    // Computer A wrote and then removed r1 (its last version kept in the history as a deletion).
    const a = make()
    await a.records.write(REL, { id: 'r1', note: 'prośba', updatedAt: 1 })
    await a.records.remove(REL, Date.parse('2026-10-21T08:00:00Z'))
    expect(existsSync(join(dataDir, REL))).toBe(false)
    // A conflict copy of B's version is in the folder.
    writeFileSync(join(dataDir, COPY), JSON.stringify({ id: 'r1', note: 'prośba z B', updatedAt: 2 }))
    // The history's folder held for a moment (OneDrive, an antivirus): listing it fails.
    let held = true
    const busy: DataFs = {
      ...nodeFs,
      list: async (abs) => {
        if (held && abs.includes('.history')) throw Object.assign(new Error('zasób zajęty'), { code: 'EBUSY' })
        return nodeFs.list(abs)
      }
    }
    const b = make(busy)
    // The removal may be there: the copy waits (not joined, no question), the record never comes back without a question.
    expect(await b.records.joinCopy(COPY, REL)).toEqual({ joined: false, conflicts: [] })
    expect(existsSync(join(dataDir, REL))).toBe(false)
    expect(existsSync(join(dataDir, COPY))).toBe(true)
    // The history readable again: the removal found – the copy's content goes to the history, the record stays removed.
    held = false
    expect((await b.records.joinCopy(COPY, REL)).joined).toBe(true)
    expect(existsSync(join(dataDir, REL))).toBe(false)
    expect(existsSync(join(dataDir, COPY))).toBe(false)
    expect((await b.history.list('request', 'r1')).some((s) => s.reason === 'conflict' && (s.record as { note: string }).note === 'prośba z B')).toBe(true)
  })

  it('DA-3: po łączeniu starszej kopii konfliktowej updatedAt pliku się nie cofa (i updatedBy – z nowszej wersji); nowsza kopia przesuwa oba', async () => {
    const { records } = make()
    const REL = 'requests/r1.json'
    const value = async () => ((await records.read(REL)) as { value: Record<string, unknown> }).value
    await records.write(REL, { id: 'r1', note: 'nowsza', updatedAt: 2000, updatedBy: 'pca' })
    writeFileSync(join(dataDir, 'requests/r1-DESKTOP-B.json'), JSON.stringify({ id: 'r1', note: 'nowsza', person: 'Ala', updatedAt: 1000, updatedBy: 'pcb' }))
    expect((await records.joinCopy('requests/r1-DESKTOP-B.json', REL)).joined).toBe(true)
    expect(await value()).toEqual({ id: 'r1', note: 'nowsza', person: 'Ala', updatedAt: 2000, updatedBy: 'pca' })
    writeFileSync(join(dataDir, 'requests/r1-DESKTOP-B.json'), JSON.stringify({ id: 'r1', note: 'nowsza', person: 'Ala', place: 'dom', updatedAt: 3000, updatedBy: 'pcb' }))
    expect((await records.joinCopy('requests/r1-DESKTOP-B.json', REL)).joined).toBe(true)
    expect(await value()).toMatchObject({ place: 'dom', updatedAt: 3000, updatedBy: 'pcb' })
  })
})

describe('obecność', () => {
  it('zapis co 60 s przy używaniu, co 5 min bez, przy zmianie stanu od razu, nie częściej niż co 15 s', async () => {
    let now = 0
    const store = new PresenceStore(
      { fs: nodeFs, dataDir, computer: 'pca', now: () => now },
      { format: 1, name: 'PC A', windowsId: null, appVersion: '0.1.1', rulesVersion: 1, versions: [], installing: null, lastPresence: 0, lastUse: 0, lastOutsideInput: 0, state: 'used', locked: false, power: null, seenLeader: null, settled: false, lastEvents: {} }
    )
    expect(await store.tick()).toBe(true)
    now = 30_000
    expect(await store.tick()).toBe(false)
    now = 60_000
    expect(await store.tick()).toBe(true)
    store.update({ state: 'idle' })
    now = 65_000
    expect(await store.tick()).toBe(false)
    now = 75_000
    expect(await store.tick()).toBe(true)
    now = 75_000 + 4 * 60_000
    expect(await store.tick()).toBe(false)
    now = 75_000 + 5 * 60_000
    expect(await store.tick()).toBe(true)
  })

  it('cudzą obecność śledzi czasem tego komputera: kiedy zobaczył zmianę pliku i pola „ostatnia obecność”', async () => {
    let now = 1_000_000
    const base = { format: 1, name: 'x', windowsId: null, appVersion: '0.1.1', rulesVersion: 1, versions: [], installing: null, lastUse: 0, lastOutsideInput: 0, state: 'used' as const, locked: false, power: null, seenLeader: null, settled: true, lastEvents: {} }
    const a = new PresenceStore({ fs: nodeFs, dataDir, computer: 'pca', now: () => now }, { ...base, lastPresence: now })
    const b = new PresenceStore({ fs: nodeFs, dataDir, computer: 'pcb', now: () => now + 7 * 60_000 }, { ...base, lastPresence: now + 7 * 60_000 })
    await b.tick()
    const first = (await a.scan())[0]!
    expect(first.presenceSeenAt).toBeNull()
    expect(first.fileSeenAt).toBe(now)
    now += 30_000
    b.update({ lastPresence: now + 7 * 60_000, state: 'idle' })
    await b.tick(true)
    const second = (await a.scan())[0]!
    expect(second.presenceSeenAt).toBe(now)
    expect(second.fileSeenAt).toBe(now)
  })

  it('własna obecność niesie urządzenie – bez podanego PC; cudza obecność telefonu czytana z „device: phone” (T4001)', async () => {
    const now = 1_000_000
    const base = { format: 1, name: 'x', windowsId: null, appVersion: '1.48.0', rulesVersion: 1, versions: [], installing: null, lastPresence: now, lastUse: null, lastOutsideInput: null, state: 'used' as const, locked: false, power: null, seenLeader: null, settled: true, lastEvents: {} }
    const a = new PresenceStore({ fs: nodeFs, dataDir, computer: 'pca', now: () => now }, base)
    const ph = new PresenceStore({ fs: nodeFs, dataDir, computer: 'iphone-a1b2c3', now: () => now }, { ...base, device: 'phone' })
    expect(a.own.device).toBe('pc')
    await a.tick()
    await ph.tick()
    expect(JSON.parse(readFileSync(join(dataDir, '.presence', 'pca.json'), 'utf8'))).toMatchObject({ device: 'pc' })
    expect((await a.scan()).map((p) => [p.presence.computer, p.presence.device])).toEqual([['iphone-a1b2c3', 'phone']])
    expect((await ph.scan()).map((p) => [p.presence.computer, p.presence.device])).toEqual([['pca', 'pc']])
  })

  it('zegar innego komputera z przodu o ponad 2 min – także przy pierwszym odczycie – zapamiętany do ostrzeżenia (A8-02)', async () => {
    let now = 1_000_000
    let skew = 7 * 60_000
    const base = { format: 1, name: 'x', windowsId: null, appVersion: '0.1.1', rulesVersion: 1, versions: [], installing: null, lastUse: 0, lastOutsideInput: 0, state: 'used' as const, locked: false, power: null, seenLeader: null, settled: true, lastEvents: {} }
    const a = new PresenceStore({ fs: nodeFs, dataDir, computer: 'pca', now: () => now }, { ...base, lastPresence: now })
    const b = new PresenceStore({ fs: nodeFs, dataDir, computer: 'pcb', now: () => now + skew }, { ...base, lastPresence: now })
    await b.tick()
    await a.scan()
    expect(a.clockAhead.get('pcb')).toBe(7 * 60_000)
    // Its clock set right: the next file it writes takes the warning away (a delay of sync is no clock ahead).
    now += 60_000
    skew = 0
    await b.tick(true)
    await a.scan()
    expect(a.clockAhead.has('pcb')).toBe(false)
  })
})
