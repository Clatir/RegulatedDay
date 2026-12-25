/**
 * Steps in the data folder (SNT5, D440, T786–T793) on a copy of a folder: two computers ticking off steps of one block –
 * A and B each from the file as it was before the other's tick, and a conflict copy of OneDrive – nothing lost, no
 * question; the fields a version without steps does not know stay in the files it writes; the bar's step line with its
 * tick („☐ Napisać testy · krok 1/4”, then the next; the last ends the block – D474 – and its „Cofnij” shows „Wszystkie kroki ✓”), a task's block ticking the task
 * too – without a sound or a notification.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { EditEntry } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { putBlock } from '@shared/data/dayEdits'
import { recordEdit } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { blockStepsEdits, tickEdits } from '@shared/engine/steps'
import { createDay } from '@shared/engine/createDay'
import { seriesBlockId } from '@shared/engine/series'
import { RULES_VERSION } from '@shared/model/events'
import { dayFileFrom, planBlock, type PlanBlock } from '@shared/model/plan'
import { requestFrom } from '@shared/model/requests'
import type { Routine } from '@shared/model/routines'
import { seriesFrom, seriesJson, seriesPlans, typeOfDays, type Series } from '@shared/model/series'
import type { StepOp } from '@shared/model/steps'
import { dayStart, logicalDayOf, placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { ALL_STEPS_TEXT, barStepText } from '@shared/widget'
import { DataFolder } from '../../src/main/data/folder'
import { DataHub } from '../../src/main/data/hub'
import { nodeFs, type DataFs } from '../../src/main/data/fsio'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { WidgetEngine, type NotifyIn } from '../../src/main/widget'

const DAY = '2026-10-21'
const steps = [
  { id: 's1', title: 'Napisać testy', order: 0 },
  { id: 's2', title: 'Przygotować logikę', order: 1 },
  { id: 's3', title: 'Sprawdzić na Windowsie', order: 2 },
  { id: 's4', title: 'Zrobić commit', order: 3 }
]
const blockRaw = { id: 'wd', categoryId: 'inne', startMin: 10 * 60, durationMin: 90, fixed: false, origin: 'user', steps }

let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-steps-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  mkdirSync(join(dataDir, 'requests'), { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const write = (rel: string, v: unknown) => writeFileSync(join(dataDir, rel), JSON.stringify(v))
const read = (rel: string) => JSON.parse(readFileSync(join(dataDir, rel), 'utf8')) as Record<string, unknown>
const asEdits = (entries: EditEntry[]) => entries.map((e) => ({ ...e, edits: e.edits.map((x) => ({ ...x, path: x.path.map(String) })) }))

async function computer(id: string, clock: { now: number }, edit?: (entries: EditEntry[], real: (e: EditEntry[]) => Promise<Array<{ status: string }>>) => Promise<Array<{ status: string }>>) {
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, `state-${id}`), computer: id, computerName: id.toUpperCase(), appVersion: '1.14.0', clock: { wall: () => clock.now, mono: () => clock.now }, holidays: marketDay, oneDriveRunning: () => true })
  const shown: NotifyIn[] = []
  const w = new WidgetEngine({
    folder: () => folder,
    timer: async (c) => {
      const r = await folder.timerClick(c as never)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(!r.ok && r.code ? { code: r.code } : {}) }
    },
    edit: async (entries) => {
      const real = async (e: EditEntry[]) => (await folder.edit(asEdits(e))).map((x) => ({ status: x.status }))
      return (edit ? edit(entries, real) : real(entries)) as never
    },
    answer: async () => ({ ok: true, why: null, confirm: null }),
    seen: async () => 0,
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: true, hardEnd: true, reserve: true, reminders: true }),
    notify: (n) => (shown.push(n), true),
    showMain: () => undefined,
    emit: () => undefined,
    log: () => undefined,
    now: () => clock.now,
    mono: () => clock.now
  })
  return { folder, w, shown }
}

/** A tick as the window or the bar makes it, from the file as this computer saw it (`before`). */
async function tickFrom(folder: DataFolder, before: Record<string, unknown> | null, block: PlanBlock, stepId: string) {
  const out = tickEdits({ date: DAY, day: before, block, stepId, done: true, task: null })
  if ('error' in out) throw new Error(out.error)
  return folder.edit(asEdits([recordEdit(paths.day(DAY), before, out.day)!]))
}

describe('kroki na dwóch komputerach (T788)', () => {
  it('A i B odhaczają różne kroki, każdy z pliku sprzed odhaczenia drugiego: oba zostają, bez pytania', async () => {
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [blockRaw] })
    const clock = { now: placeLogical(DAY, 10 * 60) }
    const a = await computer('pca', clock)
    const b = await computer('pcb', clock)
    const seen = (await b.folder.recordView(paths.day(DAY)))!
    const block = dayFileFrom(seen, DAY).blocks[0]!
    expect((await tickFrom(a.folder, (await a.folder.recordView(paths.day(DAY)))!, block, 's1')).map((o) => o.status)).toEqual(['applied'])
    // B's tick made from the file before A's (the first tick of the block on both – the map is new on both sides).
    expect((await tickFrom(b.folder, seen, block, 's3')).map((o) => o.status)).toEqual(['applied'])
    expect(dayFileFrom(read(paths.day(DAY)), DAY).stepsDone.wd!.sort()).toEqual(['s1', 's3'])
    await a.folder.close('quit')
    await b.folder.close('quit')
  })

  it('kopia konfliktowa OneDrive: odhaczenia z obu stron łączą się same, bez pytania (odhaczony wygrywa)', async () => {
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [blockRaw], stepsDone: { wd: { s1: true } } })
    write(`days/2026/${DAY}-PCB.json`, { schema: 1, date: DAY, blocks: [blockRaw], stepsDone: { wd: { s2: true, s4: true } } })
    const clock = { now: placeLogical(DAY, 10 * 60) }
    const a = await computer('pca', clock)
    await a.folder.check()
    expect(a.folder.copyConflicts.size).toBe(0)
    expect(dayFileFrom(read(paths.day(DAY)), DAY).stepsDone.wd!.sort()).toEqual(['s1', 's2', 's4'])
    await a.folder.close('quit')
  })

  it('„Rutyny” schowane: A usuwa swój jedyny krok, B – z pliku sprzed tego, zapisem z kolejki albo kopią OneDrive – dopisuje drugi: kroki rutyny zostają w bloku dnia (T6894)', async () => {
    const routine: Routine = { id: 'r1', name: 'Poranna', archived: false, normal: [{ id: 'woda', name: 'woda', min: 2 }, { id: 'kot', name: 'kot', min: 8 }], worse: [] }
    const change = (raw: Record<string, unknown> | null, block: PlanBlock, op: StepOp) => {
      const out = blockStepsEdits({ date: DAY, day: raw, block, op, task: null, routines: [routine], away: true })
      if ('error' in out) throw new Error(out.error)
      return out
    }
    const mine = planBlock({ id: 'wd', categoryId: 'rutyny', startMin: 10 * 60, durationMin: 30, origin: 'user', routine: 'r1' })!
    const first = change({ schema: 1, date: DAY, blocks: [] }, mine, { op: 'add', id: 'leki', title: 'leki', after: null })
    for (const way of ['kolejka', 'kopia'] as const) {
      write(paths.day(DAY), first.day)
      const clock = { now: placeLogical(DAY, 10 * 60) }
      const a = await computer('pca', clock)
      const b = await computer('pcb', clock)
      const seen = (await b.folder.recordView(paths.day(DAY)))!
      const block = dayFileFrom(seen, DAY).blocks[0]!
      const added = change(seen, block, { op: 'add', id: 'kawa', title: 'kawa', after: null }).day
      const before = (await a.folder.recordView(paths.day(DAY)))!
      expect((await a.folder.edit(asEdits([recordEdit(paths.day(DAY), before, change(before, block, { op: 'remove', id: 'leki' }).day)!]))).map((o) => o.status)).toEqual(['applied'])
      if (way === 'kolejka') expect((await b.folder.edit(asEdits([recordEdit(paths.day(DAY), seen, added)!]))).map((o) => o.status)).toEqual(['applied'])
      else {
        write(`days/2026/${DAY}-PCB.json`, added)
        clock.now += 61_000
        await a.folder.check()
        expect(a.folder.copyConflicts.size).toBe(0)
      }
      const left = dayFileFrom(read(paths.day(DAY)), DAY).blocks[0]!.steps.map((s) => s.id)
      // A copy has no version before both: the step removed comes back with it, as in every list – none is lost.
      expect(left, way).toEqual(way === 'kolejka' ? ['woda', 'kot', 'kawa'] : ['woda', 'kot', 'leki', 'kawa'])
      await a.folder.close('quit')
      await b.folder.close('quit')
    }
  })

  it('starsza wersja (bez kroków) zachowuje listę i odhaczenia przy zapisie innego pola bloku, dnia i zadania', async () => {
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [{ ...blockRaw, later: 'pole nowszej wersji' }], stepsDone: { wd: { s1: true } } })
    const rel = paths.record('request', 't1')
    write(rel, { schema: 1, id: 't1', kind: 'task', title: 'Wdrożenie', estimateMin: 30, categoryId: 'inne', note: '', createdAt: 1, state: 'queued', day: null, block: null, list: 'today', listDay: DAY, doneAt: null, steps, stepsDone: { s2: true } })
    const clock = { now: placeLogical(DAY, 9 * 60) }
    const a = await computer('pca', clock)
    // As a version without steps writes: the fields it changed over the file as it is (`blockJson`, the raw record).
    const day = (await a.folder.recordView(paths.day(DAY)))!
    const blocks = day.blocks as Array<Record<string, unknown>>
    const before = (await a.folder.recordView(rel))!
    await a.folder.edit(asEdits([recordEdit(paths.day(DAY), day, { ...day, wakeMin: 7 * 60, blocks: [{ ...blocks[0]!, note: 'inna notatka' }] })!, recordEdit(rel, before, { ...before, note: 'zmiana starszej wersji' })!]))
    const file = read(paths.day(DAY))
    expect((file.blocks as Array<Record<string, unknown>>)[0]).toMatchObject({ note: 'inna notatka', steps, later: 'pole nowszej wersji' })
    expect(file.stepsDone).toEqual({ wd: { s1: true } })
    const task = requestFrom(read(rel))!
    expect(task.steps.map((s) => [s.id, s.done])).toEqual([
      ['s1', false],
      ['s2', true],
      ['s3', false],
      ['s4', false]
    ])
    await a.folder.close('quit')
  })
})

describe('rutyna na pasku – jedno odhaczenie z panelem (D473, D479, T1108)', () => {
  it('„✓ Wszystkie” odhacza kroki w dniu i zapisuje rutynę; „Cofnij” zdejmuje oba; ostatni krok linii kroku zapisuje rutynę i kończy blok', async () => {
    mkdirSync(join(dataDir, 'routines'), { recursive: true })
    write(paths.record('routine', 'r'), { schema: 1, id: 'r', name: 'Poranna', normal: [{ id: 'woda', name: 'woda', min: 2 }, { id: 'kot', name: 'kot', min: 8 }], worse: [] })
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [{ id: 'rut', categoryId: 'rutyny', startMin: 10 * 60, durationMin: 10, fixed: false, origin: 'user', routine: 'r' }] })
    const clock = { now: placeLogical(DAY, 10 * 60 + 5) }
    const a = await computer('pca', clock)
    await a.w.refresh()
    const line = `routine:${DAY}:rut`
    const lines = () => a.w.current().lines.map((l) => l.id)
    const done = async () => (await a.folder.readDay(DAY)).events.filter((e) => e.k === 'routine.done').length
    expect(lines()).toContain(line)
    // „✓ Wszystkie”: the steps ticked off in the day (the panel's state), the routine saved – the block not begun stays.
    await a.w.act('line', `${line}|all`, 'bar')
    expect(dayFileFrom(read(paths.day(DAY)), DAY).stepsDone.rut?.sort()).toEqual(['kot', 'woda'])
    expect(await done()).toBe(1)
    expect(a.w.current().lines.find((l) => l.id === 'routineSaved:rut')).toMatchObject({ text: 'Zapisano: Poranna (zwykła) – 2 z 2' })
    expect(lines()).not.toContain(line)
    // „Cofnij”: the routine waits again and its ticks are gone.
    clock.now += 1_000
    await a.w.act('line', 'routineSaved:rut|undo', 'bar')
    expect(dayFileFrom(read(paths.day(DAY)), DAY).stepsDone.rut).toBeUndefined()
    expect(lines()).toContain(line)
    // The block runs: the step line has the routine's steps; the last tick saves the routine and ends the block (D474).
    expect((await a.folder.timerClick({ a: 'start', block: 'rut', day: DAY } as never)).ok).toBe(true)
    clock.now += 60_000
    await a.w.refresh()
    expect(a.w.current().steps).toMatchObject({ block: 'rut', step: { id: 'woda', n: 1 }, total: 2 })
    await a.w.act('step', 'rut|woda', 'bar')
    clock.now += 1_000
    await a.w.act('step', 'rut|kot', 'bar')
    expect(a.w.current().lines.find((l) => l.id === 'stepsFinished:rut')).toMatchObject({ text: 'Skończono: Poranna' })
    expect(lines()).not.toContain(line)
    expect(await done()).toBe(2)
    expect(a.w.current().block).toBeNull()
    expect(a.w.current().note).toBeNull()
    await a.folder.close('quit')
  })
})

describe('wersja rutyny z paska (D481, T1110)', () => {
  it('`routineVersion` z „Kroki ▸” zapisuje wersję bloku w dniu od razu – panel i karta ją widzą; rutyna bez tej wersji – odmowa, nic', async () => {
    mkdirSync(join(dataDir, 'routines'), { recursive: true })
    write(paths.record('routine', 'r'), { schema: 1, id: 'r', name: 'Poranna', normal: [{ id: 'woda', name: 'woda', min: 2 }], worse: [{ id: 'leki', name: 'leki', min: 1 }] })
    write(paths.record('routine', 'p'), { schema: 1, id: 'p', name: 'Wieczór', normal: [{ id: 'k', name: 'kolacja', min: 20 }], worse: [] })
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [
      { id: 'rut', categoryId: 'rutyny', startMin: 10 * 60, durationMin: 10, fixed: false, origin: 'user', routine: 'r' },
      { id: 'wie', categoryId: 'rutyny', startMin: 10 * 60, durationMin: 20, fixed: false, origin: 'user', routine: 'p' }
    ] })
    const clock = { now: placeLogical(DAY, 10 * 60 + 5) }
    const a = await computer('pca', clock)
    await a.w.refresh()
    await a.w.act('routineVersion', 'rut|worse', 'bar')
    const file = () => dayFileFrom(read(paths.day(DAY)), DAY)
    expect(file().routineSteps?.rut).toMatchObject({ routine: 'r', version: 'worse', steps: [{ id: 'leki' }] })
    expect(a.w.current().routines.find((r) => r.block === 'rut')).toMatchObject({ version: 'worse' })
    // The block itself is never written; a routine without the worse days' version – the bar says why, nothing written.
    expect(file().blocks.find((b) => b.id === 'rut')!.steps).toEqual([])
    clock.now += 1_000
    await a.w.act('routineVersion', 'wie|worse', 'bar')
    expect(file().routineSteps?.wie).toBeUndefined()
    expect(a.w.current().note?.text).toBe('Ten blok nie ma kroków rutyny do wyboru wersji.')
    await a.folder.close('quit')
  })
})

describe('linia kroku na pasku (D440, T793)', () => {
  it('„☐ Napisać testy · krok 1/4”, klik odhacza i pokazuje następny, ostatni kończy blok (D474) – „Skończono · Cofnij”, po „Cofnij” „Wszystkie kroki ✓”; bez dźwięku i powiadomień', async () => {
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [blockRaw] })
    const clock = { now: placeLogical(DAY, 10 * 60) }
    const a = await computer('pca', clock)
    expect((await a.folder.timerClick({ a: 'start', block: 'wd', day: DAY } as never)).ok).toBe(true)
    clock.now += 60_000
    await a.w.refresh()
    const line = () => (a.w.current().steps ? barStepText(a.w.current().steps!) : null)
    expect(line()).toBe('Napisać testy · krok 1/4')
    await a.w.act('step', 'wd|s1', 'bar')
    expect(line()).toBe('Przygotować logikę · krok 2/4')
    expect(dayFileFrom(read(paths.day(DAY)), DAY).stepsDone.wd).toEqual(['s1'])
    // A double click is one click (0.5 s): the second step is not ticked by it.
    await a.w.act('step', 'wd|s2', 'bar')
    clock.now += 1_000
    await a.w.act('step', 'wd|s2', 'bar')
    for (const s of ['s3', 's4']) {
      clock.now += 1_000
      await a.w.act('step', `wd|${s}`, 'bar')
    }
    // D474: the last step ends the block now, done – „Skończono: Inne obowiązki · Cofnij” instead of the step line.
    expect(line()).toBeNull()
    const finished = () => a.w.current().lines.find((l) => l.id === 'stepsFinished:wd')
    expect(finished()).toMatchObject({ text: 'Skończono: Inne obowiązki', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false })
    expect(a.w.current().block).toBeNull()
    expect(dayFileFrom(read(paths.day(DAY)), DAY).stepsDone.wd!.sort()).toEqual(['s1', 's2', 's3', 's4'])
    // „Cofnij”: the block runs on, every step ticked off – „Wszystkie kroki ✓”, nothing to tick.
    clock.now += 1_000
    await a.w.act('line', 'stepsFinished:wd|undo', 'bar')
    expect(finished()).toBeUndefined()
    expect(line()).toBe(ALL_STEPS_TEXT)
    expect(a.w.current().steps!.step).toBeNull()
    expect(a.shown).toEqual([])
    // A step gone (removed on another computer): the bar says so, nothing written.
    clock.now += 1_000
    await a.w.act('step', 'wd|nie-ma', 'bar')
    expect(a.w.current().note?.text).toBe('Tego kroku już nie ma.')
    await a.folder.close('quit')
  })

  it('blok usunięty w międzyczasie (inny komputer, pasek jeszcze go pokazuje): „Tego bloku już nie ma w planie.”, nic nie zapisane (przegląd 2)', async () => {
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [blockRaw, { ...blockRaw, id: 'inny', startMin: 14 * 60 }] })
    const clock = { now: placeLogical(DAY, 10 * 60) }
    const a = await computer('pca', clock)
    expect((await a.folder.timerClick({ a: 'start', block: 'wd', day: DAY } as never)).ok).toBe(true)
    clock.now += 60_000
    await a.w.refresh()
    expect(a.w.current().steps?.block).toBe('wd')
    // Another computer took the block out of the day's file; the bar has not counted since.
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [{ ...blockRaw, id: 'inny', startMin: 14 * 60 }], updatedAt: 1 })
    await a.w.act('step', 'wd|s1', 'bar')
    expect(a.w.current().note?.text).toBe('Tego bloku już nie ma w planie.')
    expect(read(paths.day(DAY)).stepsDone).toBeUndefined()
    await a.folder.close('quit')
  })

  it('blok zadania: ptaszek na pasku odhacza krok w bloku i w zadaniu, jedną edycją', async () => {
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [{ ...blockRaw, task: 't1' }] })
    const rel = paths.record('request', 't1')
    write(rel, { schema: 1, id: 't1', kind: 'task', title: 'Wdrożenie', estimateMin: 90, categoryId: 'inne', note: '', createdAt: 1, state: 'planned', day: DAY, block: 'wd', list: 'today', listDay: DAY, doneAt: null, steps })
    const clock = { now: placeLogical(DAY, 10 * 60) }
    const a = await computer('pca', clock)
    expect((await a.folder.timerClick({ a: 'start', block: 'wd', day: DAY } as never)).ok).toBe(true)
    clock.now += 60_000
    await a.w.refresh()
    await a.w.act('step', 'wd|s1', 'bar')
    expect(requestFrom(read(rel))!.steps.map((s) => s.done)).toEqual([true, false, false, false])
    expect(dayFileFrom(read(paths.day(DAY)), DAY).stepsDone.wd).toEqual(['s1'])
    await a.folder.close('quit')
  })
})

describe('kroki serii w turze zapisu (przegląd, T790)', () => {
  it('dzisiejsze wystąpienie zaczęte: „Cała seria” + krok A, potem + krok B z tego samego panelu – seria ma oba', async () => {
    const today = logicalDayOf(Date.now())
    const start = addDays(today, -7)
    const series: Series = {
      id: 'ang',
      root: 'ang',
      start,
      until: null,
      count: null,
      versions: [{ from: start, block: { categoryId: 'inne', variantId: null, startMin: 22 * 60, durationMin: 60, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Angielski', routine: null, steps: [{ id: 's1', title: 'Słówka', order: 0, done: false }] }, rule: { kind: 'daily' }, special: 'held' }],
      archived: false
    }
    mkdirSync(join(dataDir, 'series'), { recursive: true })
    write(paths.record('series', 'ang'), seriesJson(series))
    // Today made and its occurrence begun (a start in the log): a change of the series leaves today's block as it is.
    const snapshot = createDay({ date: today, changes: [], templates: [], lectures: [], series: seriesPlans([series], typeOfDays([], () => null), marketDay), dayFile: null, holidays: marketDay, at: null })
    const id = seriesBlockId(today, 'ang')
    const t0 = dayStart(today)
    const base = { c: 'pcb', v: RULES_VERSION, day: today, dom: 'timer' }
    const lines = [
      { ...base, id: 'pcb-0', n: 0, t: t0, l: t0, k: 'day.create', snapshot },
      { ...base, id: 'pcb-1', n: 1, t: t0 + 60_000, l: t0 + 60_000, k: 'block.start', block: id, at: t0 + 60_000, bg: false, how: 'click', planned: { categoryId: 'inne', variantId: null, durationMin: 60, tag: null, fixed: false } }
    ]
    mkdirSync(join(dataDir, 'log', today.slice(0, 4), today), { recursive: true })
    writeFileSync(join(dataDir, paths.log(today, 'pcb')), `${lines.map((x) => JSON.stringify(x)).join('\n')}\n`)
    const hub = new DataHub({ userData: join(root, 'appdata'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.14.0', runId: `run-${Math.random()}`, holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
    try {
      expect(await hub.open(dataDir)).toBe(true)
      const target = { date: today, blockId: id }
      for (const [k, title] of [['A', 'Krok A'], ['B', 'Krok B']] as const) {
        const out = await hub.seriesChange(target, 'all', { stepsOp: { op: 'add', id: k, title, after: null } })
        expect([out.ok, out.error]).toEqual([true, null])
      }
      const onDisk = seriesFrom(read(paths.record('series', 'ang')))!
      expect(onDisk.versions.map((v) => [v.from, v.block.steps.map((x) => x.id)])).toEqual([
        [start, ['s1']],
        [today, ['s1', 'A', 'B']]
      ])
    } finally {
      await hub.close('quit')
    }
  })
})


describe('„Rutyny” schowane, krok zmieniony z zakresem serii: własny wpis dnia nie zwija się do rutyny (T6894)', () => {
  const open = async (id: string) => {
    const hub = new DataHub({ userData: join(root, id), computer: () => id, computerName: id, appVersion: '1.76.0', runId: `run-${id}-${Math.random()}`, holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
    expect(await hub.open(dataDir)).toBe(true)
    return hub
  }
  const routine: Routine = { id: 'r1', name: 'Poranna', archived: false, normal: [{ id: 'woda', name: 'woda', min: 2 }, { id: 'kot', name: 'kot', min: 8 }], worse: [] }
  const list = [{ id: 'woda', title: 'woda', order: 0, done: false, min: 2, fromRoutine: true as const }, { id: 'kot', title: 'kot', order: 1, done: false, min: 8, fromRoutine: true as const }, { id: 'leki', title: 'leki', order: 2, done: false }]
  /** The settings with „Rutyny” put away, the routine and a daily series with `steps`; its block. */
  const folderWith = (today: string, steps: typeof list) => {
    const start = addDays(today, -7)
    const block = { categoryId: 'inne', variantId: null, startMin: 22 * 60, durationMin: 60, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Angielski', routine: 'r1', steps }
    for (const of of ['routines', 'series']) mkdirSync(join(dataDir, of), { recursive: true })
    write(paths.settings, { schema: 1, general: { features: { routines: false } } })
    write(paths.record('routine', 'r1'), { schema: 1, ...routine })
    write(paths.record('series', 'ang'), seriesJson({ id: 'ang', root: 'ang', start, until: null, count: null, versions: [{ from: start, block, rule: { kind: 'daily' }, special: 'held' }], archived: false }))
    return block
  }
  // Days from today; the entry's hour – the series' own (written by the app) or moved on its day; no block in the target – the list of „Szablony”.
  it.each([
    { name: '„Cała seria” z dnia z przesuniętym wpisem', on: 2, scope: 'all', startMin: 21 * 60, from: 'dzień', left: [] },
    { name: '„To i następne” z dnia z przesuniętym wpisem', on: 2, scope: 'following', startMin: 21 * 60, from: 'dzień', left: [] },
    { name: '„Cała seria” z dziś, wpis jak w serii', on: 0, scope: 'all', startMin: 22 * 60, from: 'dzień', left: [] },
    { name: '„Cała seria” z „Szablonów”, dziś wpis jak w serii', on: 0, scope: 'all', startMin: 22 * 60, from: 'szablony', left: [] },
    { name: '„Tylko to”', on: 2, scope: 'only', startMin: 22 * 60, from: 'dzień', left: ['woda', 'kot', 'leki'] }
  ] as const)('$name: A usuwa swój krok, B – z pliku sprzed tego – dopisuje drugi; kroki rutyny zostają w dniu', async ({ on, scope, startMin, from, left }) => {
    const today = logicalDayOf(Date.now())
    const day = addDays(today, on)
    const block = folderWith(today, list)
    mkdirSync(join(dataDir, 'days', day.slice(0, 4)), { recursive: true })
    const occ = planBlock({ ...block, id: seriesBlockId(day, 'ang'), startMin, origin: 'series', sourceId: 'ang' })!
    const before = putBlock({ schema: 1, date: day, blocks: {} }, occ)
    write(paths.day(day), before)
    const added = blockStepsEdits({ date: day, day: before, block: occ, op: { op: 'add', id: 'kawa', title: 'kawa', after: null }, task: null, routines: [routine], away: true })
    if ('error' in added) throw new Error(added.error)
    const hubs = [await open('pca'), await open('pcb')] as const
    try {
      const ids = () => dayFileFrom(read(paths.day(day)), day).blocks.find((b) => b.id === occ.id)!.steps.map((s) => s.id)
      const out = await hubs[0].seriesChange(from === 'dzień' ? { date: day, blockId: occ.id } : { seriesId: 'ang' }, scope, { stepsOp: { op: 'remove', id: 'leki' } })
      expect([out.ok, out.error, ids()]).toEqual([true, null, ['woda', 'kot']])
      expect(seriesFrom(read(paths.record('series', 'ang')))!.versions.at(-1)!.block.steps.map((s) => s.id)).toEqual(left)
      expect((await hubs[1].edit([recordEdit(paths.day(day), before, added.day)!])).map((o) => o.status)).toEqual(['applied'])
      expect(ids()).toEqual(['woda', 'kot', 'kawa'])
    } finally {
      for (const h of hubs) await h.close('quit')
    }
  })

  it('seria w „Szablonach”: krok dopisany i usunięty – dziś zostają kroki rutyny, a następna zmiana serii (godzina, krok) dalej dotyczy też dziś', async () => {
    const today = logicalDayOf(Date.now())
    folderWith(today, [])
    const hub = await open('pca')
    try {
      const change = async (patch: Record<string, unknown>) => {
        expect(await hub.seriesChange({ seriesId: 'ang' }, 'all', patch)).toMatchObject({ ok: true, error: null })
        const b = dayFileFrom(read(paths.day(today)), today).blocks.find((x) => x.id === seriesBlockId(today, 'ang'))!
        return [b.startMin, b.steps.map((s) => s.id), seriesFrom(read(paths.record('series', 'ang')))!.versions.at(-1)!.block.steps.map((s) => s.id)]
      }
      expect(await change({ stepsOp: { op: 'add', id: 'leki', title: 'leki', after: null } })).toEqual([22 * 60, ['woda', 'kot', 'leki'], ['woda', 'kot', 'leki']])
      expect(await change({ stepsOp: { op: 'remove', id: 'leki' } })).toEqual([22 * 60, ['woda', 'kot'], []])
      expect(await change({ block: { startMin: 21 * 60 } })).toEqual([21 * 60, ['woda', 'kot'], []])
      expect(await change({ stepsOp: { op: 'add', id: 'kawa', title: 'kawa', after: null } })).toEqual([21 * 60, ['woda', 'kot', 'kawa'], ['woda', 'kot', 'kawa']])
    } finally {
      await hub.close('quit')
    }
  })
})

describe('dzień uszkodzony a nieczytelny w `caseDays` (przegląd 4, T792)', () => {
  it('plik dnia uszkodzony – w `broken`, nie w `files`; dzień czytelny – w `files`', async () => {
    const past = '2026-10-10'
    writeFileSync(join(dataDir, paths.day(past)), '{ to nie jest JSON')
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [blockRaw] })
    const hub = new DataHub({ userData: join(root, 'appdata-broken'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.16.0', runId: `run-${Math.random()}`, holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
    try {
      expect(await hub.open(dataDir)).toBe(true)
      const read = await hub.caseDays([past, DAY])
      expect(read.broken).toEqual([past])
      expect(past in read.files).toBe(false)
      expect(DAY in read.files).toBe(true)
      expect((await hub.caseDays([DAY])).broken).toBeUndefined()
    } finally {
      await hub.close('quit')
    }
  })

  it('plik dnia chwilowo nieczytelny (błąd odczytu albo `stat`, nie JSON) – nie w `broken`, nie w `files` (przegląd 5)', async () => {
    const locked = '2026-10-11'
    const statless = '2026-10-12'
    write(paths.day(locked), { schema: 1, date: locked, blocks: [] })
    write(paths.day(statless), { schema: 1, date: statless, blocks: [] })
    const busy = () => Object.assign(new Error('EBUSY: plik zajęty'), { code: 'EBUSY' })
    // The file held by another program: its read (or its `stat`) fails – for a moment, never „broken”.
    const fs: DataFs = {
      ...nodeFs,
      read: async (abs) => (abs.endsWith(`${locked}.json`) ? Promise.reject(busy()) : nodeFs.read(abs)),
      stat: async (abs) => (abs.endsWith(`${statless}.json`) ? Promise.reject(busy()) : nodeFs.stat(abs))
    }
    const hub = new DataHub({ userData: join(root, 'appdata-locked'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.16.0', runId: `run-${Math.random()}`, holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined, start: (o: ServiceOptions) => DataService.start({ ...o, fs }) })
    try {
      expect(await hub.open(dataDir)).toBe(true)
      const read = await hub.caseDays([locked, statless])
      expect(read.broken).toBeUndefined()
      expect(locked in read.files || statless in read.files).toBe(false)
    } finally {
      await hub.close('quit')
    }
  })
})

describe('rutyna na pasku – przegląd 1.22-A (uwagi 3, 8, 9)', () => {
  const seedRoutine = () => {
    mkdirSync(join(dataDir, 'routines'), { recursive: true })
    write(paths.record('routine', 'r'), { schema: 1, id: 'r', name: 'Poranna', normal: [{ id: 'woda', name: 'woda', min: 2 }, { id: 'kot', name: 'kot', min: 8 }], worse: [] })
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [
      { id: 'rut', categoryId: 'rutyny', startMin: 10 * 60, durationMin: 10, fixed: false, origin: 'user', routine: 'r' },
      { id: 'inny', categoryId: 'inne', startMin: 11 * 60, durationMin: 30, fixed: false, origin: 'user' }
    ] })
  }
  const line = `routine:${DAY}:rut`
  const ends = async (folder: DataFolder) => (await folder.readDay(DAY)).events.filter((e) => e.k === 'block.end' && (e as { rule?: string }).rule === 'steps').length

  it('3: zapis odhaczeń spotkał zmianę z innego komputera – „✓ Wszystkie” zapisuje rutynę, ale bloku nie kończy', async () => {
    seedRoutine()
    const clock = { now: placeLogical(DAY, 10 * 60 + 5) }
    const a = await computer('pca', clock, async (entries, real) => (entries.some((e) => e.rel === paths.day(DAY) && e.edits.some((x) => x.path[0] === 'stepsDone')) ? entries.map(() => ({ status: 'conflict' })) : real(entries)))
    expect((await a.folder.timerClick({ a: 'start', block: 'rut', day: DAY } as never)).ok).toBe(true)
    clock.now += 60_000
    await a.w.refresh()
    await a.w.act('line', `${line}|all`, 'bar')
    expect(await ends(a.folder)).toBe(0)
    expect(a.w.current().lines.find((l) => l.id === 'routineSaved:rut')).toMatchObject({ text: 'Zapisano: Poranna (zwykła) – 2 z 2' })
    await a.folder.close('quit')
  })

  it('8: „Cofnij” po zapisie, który skończył blok – po starcie innego bloku koniec się nie cofa, a zapis rutyny i odhaczenia zostają', async () => {
    seedRoutine()
    const clock = { now: placeLogical(DAY, 10 * 60 + 5) }
    const a = await computer('pca', clock)
    expect((await a.folder.timerClick({ a: 'start', block: 'rut', day: DAY } as never)).ok).toBe(true)
    clock.now += 60_000
    await a.w.refresh()
    await a.w.act('line', `${line}|all`, 'bar')
    expect(await ends(a.folder)).toBe(1)
    expect(a.w.current().lines.find((l) => l.id === 'stepsFinished:rut')).toBeTruthy()
    // Within the line's minute: another block begins.
    clock.now += 10_000
    expect((await a.folder.timerClick({ a: 'start', block: 'inny', day: DAY } as never)).ok).toBe(true)
    await a.w.refresh()
    clock.now += 1_000
    await a.w.act('line', 'stepsFinished:rut|undo', 'bar')
    expect(a.w.current().note?.text).toBe('tego już nie cofniesz – po zakończeniu zaczął się inny blok, prośba albo „Odcinam się”')
    const events = (await a.folder.readDay(DAY)).events
    expect(events.filter((e) => e.k === 'undo')).toHaveLength(0)
    expect(dayFileFrom(read(paths.day(DAY)), DAY).stepsDone.rut?.sort()).toEqual(['kot', 'woda'])
    await a.folder.close('quit')
  })

  it('9: „Cofnij” w trakcie zapisu odhaczeń nic nie cofa – linia z „Cofnij” przychodzi dopiero po całym zapisie', async () => {
    seedRoutine()
    const clock = { now: placeLogical(DAY, 10 * 60 + 5) }
    let release: () => void = () => undefined
    let started: () => void = () => undefined
    const writing = new Promise<void>((r) => (started = r))
    const a = await computer('pca', clock, async (entries, real) => {
      if (!entries.some((e) => e.rel === paths.day(DAY))) return real(entries)
      started()
      await new Promise<void>((r) => (release = r))
      return real(entries)
    })
    await a.w.refresh()
    const save = a.w.act('line', `${line}|all`, 'bar')
    await writing
    // The routine saved, its ticks still being written: no „Cofnij” yet – a click of an old line does nothing.
    clock.now += 1_000
    await a.w.act('line', 'routineSaved:rut|undo', 'bar')
    release()
    await save
    const events = (await a.folder.readDay(DAY)).events
    expect(events.filter((e) => e.k === 'undo')).toHaveLength(0)
    expect(events.filter((e) => e.k === 'routine.done')).toHaveLength(1)
    expect(a.w.current().lines.find((l) => l.id === 'routineSaved:rut')).toBeTruthy()
    await a.folder.close('quit')
  })
})

describe('rutyna na pasku – przegląd 1.22-A, runda 2 (uwagi 2, 5)', () => {
  const seedRoutine = () => {
    mkdirSync(join(dataDir, 'routines'), { recursive: true })
    write(paths.record('routine', 'r'), { schema: 1, id: 'r', name: 'Poranna', normal: [{ id: 'woda', name: 'woda', min: 2 }, { id: 'kot', name: 'kot', min: 8 }, { id: 'leki', name: 'leki', min: 1 }], worse: [] })
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [{ id: 'rut', categoryId: 'rutyny', startMin: 10 * 60, durationMin: 10, fixed: false, origin: 'user', routine: 'r' }] })
  }
  const line = `routine:${DAY}:rut`

  it('2: zapis odhaczeń rzuca wyjątek po zapisie rutyny – „Zapisano · Cofnij” zostaje i cofa zapis rutyny', async () => {
    seedRoutine()
    const clock = { now: placeLogical(DAY, 10 * 60 + 5) }
    const a = await computer('pca', clock, async (entries, real) => {
      if (entries.some((e) => e.rel === paths.day(DAY))) throw new Error('dysk niedostępny')
      return real(entries)
    })
    await a.w.refresh()
    await a.w.act('line', `${line}|all`, 'bar')
    const saved = a.w.current().lines.find((l) => l.id === 'routineSaved:rut')
    expect(saved?.actions).toEqual([{ id: 'undo', label: 'Cofnij' }])
    clock.now += 1_000
    await a.w.act('line', 'routineSaved:rut|undo', 'bar')
    const events = (await a.folder.readDay(DAY)).events
    expect([events.filter((e) => e.k === 'routine.done').length, events.filter((e) => e.k === 'undo').length]).toEqual([1, 1])
    expect(a.w.current().lines.map((l) => l.id)).toContain(line)
    await a.folder.close('quit')
  })

  it('5: „Kroki ▸” – krok odznaczony w rozwinięciu schodzi, odhaczony gdzie indziej po rozwinięciu zostaje; „N z M” liczy wynik', async () => {
    seedRoutine()
    // Unfolded with „woda” ticked; meanwhile „leki” ticked elsewhere (the file); the save: „woda” off, „kot” on.
    write(paths.day(DAY), { schema: 1, date: DAY, blocks: [{ id: 'rut', categoryId: 'rutyny', startMin: 10 * 60, durationMin: 10, fixed: false, origin: 'user', routine: 'r' }], stepsDone: { rut: { woda: true } } })
    const clock = { now: placeLogical(DAY, 10 * 60 + 5) }
    const a = await computer('pca', clock)
    await a.w.refresh()
    const file = read(paths.day(DAY))
    write(paths.day(DAY), { ...file, stepsDone: { rut: { woda: true, leki: true } } })
    await a.w.act('routine', 'rut|normal|ra.', 'bar')
    expect(dayFileFrom(read(paths.day(DAY)), DAY).stepsDone.rut?.sort()).toEqual(['kot', 'leki'])
    expect(a.w.current().lines.find((l) => l.id === 'routineSaved:rut')).toMatchObject({ text: 'Zapisano: Poranna (zwykła) – 2 z 3' })
    await a.folder.close('quit')
  })
})
