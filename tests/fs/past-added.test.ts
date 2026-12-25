/**
 * T6667, T6668, T6672, T6693, T6694 na prawdziwym folderze danych: czym był blok dopisany wstecz, mówi jego wpis w planie, a kiedy – log. Cokolwiek zmieni wpis (panel,
 * nazwa w miejscu, „Tydzień”, Ctrl+Z, starsza wersja, odpowiedź na pytanie o konflikt, wcześniejsza wersja dnia), energia, statystyki, historia i nazwa liczą
 * nowy wpis bez żadnego zapisu do logu, a przebieg stoi tam, gdzie był. Na końcu losowe ciągi zmian: po każdej dzień = wpis + godziny logu, a „Cofnij” po
 * kolei oddaje plik dnia i skuteczny log.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { patchedBlock, takeBlock, type Raw } from '@shared/data/dayEdits'
import { diffRecords, inverseEdit, recordEdit } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { USUAL_ANSWERS } from '@shared/engine/checkin'
import type { DayContext } from '@shared/engine/day'
import { addedPast, PAST_TEXT, pastUndoFrom, type PastAct, type PastUndo } from '@shared/engine/pastFix'
import { ritualAnswer, ritualRows } from '@shared/engine/ritual'
import { dayStats } from '@shared/engine/stats'
import { ROUTINE_CATEGORY } from '@shared/model/categories'
import { dayFileFrom, planBlock, type PlanBlock } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import type { DayRead } from '../../src/main/data/eventLog'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs, type DataFs } from '../../src/main/data/fsio'

const DAY = '2026-10-21'
const rec = (id: string, startMin: number, durationMin: number, more: Record<string, unknown> = {}) => ({ id, categoryId: 'analiza', startMin, durationMin, fixed: false, origin: 'user', ...more })
// „Analiza” 09:00–10:30 of the plan, one still to come.
const FILE = { schema: 1, sessions: { londyn: 'no', ny: 'no' }, blocks: [rec('an', 540, 90), rec('po', 23 * 60, 30)] }
const NEW: PlanBlock = planBlock({ id: 'zak', categoryId: 'inne', name: 'Trening', startMin: 660, durationMin: 60, origin: 'user' })
const costs = (head: number) => ({ head, emotions: 0, senses: 0, body: 0 })
const RAN = [660, 720]
/** The routine „r1” with its cost of the head, as its file on the disk. */
const routine = (head: number, id = 'r1') => {
  mkdirSync(join(dataDir, 'routines'), { recursive: true })
  writeFileSync(join(dataDir, paths.record('routine', id)), JSON.stringify({ schema: 1, id, name: 'Porządki', normal: [], worse: [], archived: false, costs: costs(head) }))
}

let root: string
let dataDir: string
const seed = (day: string) => {
  mkdirSync(join(dataDir, 'days', day.slice(0, 4)), { recursive: true })
  writeFileSync(join(dataDir, paths.day(day)), JSON.stringify({ ...FILE, date: day }))
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-added-'))
  dataDir = join(root, 'data')
  seed(DAY)
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

const raw = (day = DAY): Raw => JSON.parse(readFileSync(join(dataDir, paths.day(day)), 'utf8')) as Raw
const entry = (id: string, day = DAY): PlanBlock | undefined => dayFileFrom(raw(day), day).blocks.find((b) => b.id === id)
/** The blocks of the day's file as they stand there, without the stamps of a save. */
const blocks = () => raw().blocks
/** The day's file as a version without D1114 (or OneDrive) writes it: straight to the disk. */
const byOlder = (id: string, patch: Partial<PlanBlock>) => writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(patchedBlock(raw(), DAY, entry(id)!, patch)))

/** A computer on the folder at `until` of `day`, its leader's passes every 5 min in the half-hour before. */
async function computer({ until = 14 * 60, day = DAY, id = 'pca', clock = { wall: placeLogical(day, until - 30), mono: 0 }, dir = dataDir, fs = nodeFs }: { until?: number; day?: string; id?: string; clock?: { wall: number; mono: number }; dir?: string; fs?: DataFs } = {}) {
  const folder = await DataFolder.open({ fs, dataDir: dir, stateDir: join(root, `state-${id}`), idleSeconds: () => 0, computer: id, computerName: id, appVersion: '1.73.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
  /** The time goes by, with nothing done meanwhile. */
  const later = (minutes: number) => {
    clock.wall += minutes * 60_000
    clock.mono += minutes * 60_000
  }
  const pass = async (minutes: number) => {
    for (let i = 0; i < minutes; i += 5) {
      later(5)
      await folder.check()
    }
  }
  await folder.check()
  while (clock.wall < placeLogical(day, until)) await pass(5)
  const state = async () => folder.dayState(day, undefined, clock.wall)
  const fact = async (block: string) => (await state()).facts.blocks.get(block)
  /** [start, end] in minutes of the clock; null – it did not run. */
  const ran = async (block: string) => {
    const f = await fact(block)
    return f?.startedAt == null ? null : [f.startedAt + 240, f.endedAt == null ? null : f.endedAt + 240]
  }
  const past = async (act: PastAct): Promise<PastUndo> => {
    const r = await folder.pastChange(day, act)
    if (!r.ok || !r.undo) throw new Error(r.ok ? 'nic do cofnięcia' : r.why)
    // As the window gives it back: over the bridge.
    return pastUndoFrom(JSON.parse(JSON.stringify(r.undo)))!
  }
  const back = async (u: PastUndo) => expect(await folder.undoPastChange(u)).toEqual({ ok: true, why: null })
  /** Fields of a block written into the day's file, as every way of the window does (the panel, F2, the menu of a selection, „Tydzień”); returns its Ctrl+Z. */
  const edit = async (block: string, patch: Partial<PlanBlock>) => {
    const e = recordEdit(paths.day(day), raw(day), patchedBlock(raw(day), day, entry(block, day)!, patch))!
    expect((await folder.edit([e])).map((o) => o.status)).toEqual(['applied'])
    return async () => expect((await folder.edit([inverseEdit(e, raw(day), null)!])).map((o) => o.status)).toEqual(['applied'])
  }
  /** Everything the logs of the day hold – a change of the plan alone writes nothing of a block there. */
  const written = async () => (await folder.readDay(day)).events.filter((e) => e.k.startsWith('block.') || e.k === 'undo').length
  return { folder, clock, later, pass, state, fact, ran, past, back, edit, written }
}
type Computer = Awaited<ReturnType<typeof computer>>

/** What the day says a block put in after the fact was (the facts every reader takes) against its entry in the plan and the hours of the log; [] – the same. */
async function apart(d: Computer, hours?: ReadonlyMap<string, readonly [number, number]>): Promise<unknown[]> {
  const st = await d.state()
  return dayFileFrom(raw(), DAY).blocks.flatMap((b): unknown[] => {
    const f = st.facts.blocks.get(b.id)
    if (!f?.addedPast || f.startedAt == null) return hours?.has(b.id) ? [{ id: b.id, ran: null, hours: hours.get(b.id) }] : []
    const info = st.blocks.find((x) => x.id === b.id)!
    const p = f.planned!
    const plan = [b.name ?? null, b.task ?? null, b.routine ?? null, b.requests ?? null, b.categoryId, b.variantId, b.fixed, b.costs, b.bgCostPct, info.bg, f.endedAt! - f.startedAt]
    const says = [p.name ?? null, p.task ?? null, p.routine ?? null, p.requests ?? null, p.categoryId, p.variantId, p.fixed, p.costs ?? null, p.bgCostPct ?? null, f.runs[0]?.bg ?? info.bg, p.durationMin]
    const at = [f.startedAt + 240, f.endedAt! + 240]
    return JSON.stringify(plan) === JSON.stringify(says) && (!hours || JSON.stringify(hours.get(b.id)) === JSON.stringify(at)) ? [] : [{ id: b.id, plan, says, at, hours: hours?.get(b.id) }]
  })
}

describe('T6667 – czym był blok dopisany wstecz, mówi jego wpis w planie, bez zapisu do logu', () => {
  /** Yesterday with „zak” put in 11:00–12:00 and rated: what is counted of it now. */
  const counted = async (d: Computer) => {
    const own = d.folder as unknown as { ownContext: (day: string, read: DayRead, at: number) => Promise<DayContext> }
    const read = await d.folder.readDay(DAY)
    const stats = dayStats(await own.ownContext(DAY, read, d.clock.wall), read.lastByComputer, { energy: true, projects: true, requests: true })
    const { energy, day } = await d.folder.energyState(DAY, undefined, placeLogical(DAY, 14 * 60))
    const p = day.facts.blocks.get('zak')!.planned!
    return { energy: energy.now, stats: [stats.felt, stats.feltMinutes], done: (await d.folder.durationHistory(placeLogical(addDays(DAY, 1), 600))).done, name: p.name, category: p.categoryId }
  }
  const AS = { categoryId: 'trening', variantId: null, name: 'Bieg' }
  const day = async (as: Partial<PlanBlock>) => {
    const d = await computer({ until: 10 * 60 })
    expect(await d.folder.checkin(DAY, USUAL_ANSWERS)).toMatchObject({ ok: true })
    d.later(225)
    await d.pass(15)
    await d.past({ k: 'add', block: { ...NEW, ...as } })
    await d.folder.userEvents([{ day: DAY, k: 'block.felt', at: d.clock.wall, ids: ['zak'], feel: 'heavier', src: 'panel' }])
    return d
  }
  const resolved = async (d: Computer) => {
    const q = d.folder.queue.questions()
    expect(q).toHaveLength(1)
    expect(await d.folder.queue.resolve(q[0]!.edit.id, 'mine')).toBe(true)
    await d.folder.check()
  }
  const WAYS: Array<[string, (d: Computer) => Promise<unknown>]> = [
    ['pole w panelu i nazwa w miejscu, osobno', async (d) => [await d.edit('zak', { categoryId: 'trening' }), await d.edit('zak', { name: 'Bieg' })]],
    ['Ctrl+Z zmiany na coś innego', async (d) => {
      await d.edit('zak', AS)
      const back = await d.edit('zak', { categoryId: 'nauka', name: 'Kurs' })
      await back()
    }],
    ['starsza wersja aplikacji (sam plik dnia)', async (d) => {
      byOlder('zak', AS)
      await d.pass(15)
    }],
    ['odpowiedź „Moja” na pytanie o konflikt', async (d) => {
      const e = recordEdit(paths.day(DAY), raw(), patchedBlock(raw(), DAY, entry('zak')!, AS))!
      byOlder('zak', { categoryId: 'nauka', name: 'Kurs' })
      expect((await d.folder.edit([e])).map((o) => o.status)).toEqual(['conflict'])
      expect((await counted(d)).category).toBe('nauka')
      await resolved(d)
    }],
    ['wcześniejsza wersja dnia z historii', async (d) => {
      await d.edit('zak', AS)
      await d.pass(5)
      await d.edit('zak', { categoryId: 'nauka', name: 'Kurs' })
      const old = (await d.folder.history.list('day', DAY)).find((v) => dayFileFrom(v.record, DAY).blocks.some((b) => b.id === 'zak' && b.name === 'Bieg'))!
      // As `hub.restoreEntry` makes it: the fields the version differs in.
      const e = { rel: paths.day(DAY), edits: diffRecords(raw(), old.record).map((c) => ({ path: c.path, base: c.before, value: c.after })) }
      expect((await d.folder.edit([e])).map((o) => o.status)).toEqual(['applied'])
    }]
  ]
  /** The same block put in as that from the start, counted once. */
  let asked: Awaited<ReturnType<typeof counted>> | null = null
  it.each(WAYS)('%s: energia, statystyki, historia i nazwa jak bloku wpisanego tak od razu', async (_what, way) => {
    if (!asked) {
      asked = await counted(await day(AS))
      rmSync(dataDir, { recursive: true, force: true })
      rmSync(join(root, 'state-pca'), { recursive: true, force: true })
      seed(DAY)
    }
    expect([asked.name, asked.category, asked.done]).toEqual(['Bieg', 'trening', { trening: 1 }])

    const d = await day({})
    const was = await counted(d)
    expect([was.name, was.category, was.done]).toEqual(['Trening', 'inne', { inne: 1 }])
    expect(was.energy).not.toEqual(asked.energy)
    expect(was.stats).not.toEqual(asked.stats)
    const n = await d.written()
    await way(d)
    expect(await counted(d)).toEqual(asked)
    expect([await d.ran('zak'), await d.written()]).toEqual([RAN, n])
  })

  describe('T6694: rutyna wybrana po dopisaniu kosztuje tyle, ile w chwili wyboru', () => {
    const WITH = { categoryId: ROUTINE_CATEGORY, routine: 'r1' }
    /** The routine's cost changed as „Rutyny” saves it (today's log gets `routine.cost`), or its file alone, as another computer's reaches the folder. */
    const dearer = {
      'w „Rutynach”': async (d: Computer) => {
        const rel = paths.record('routine', 'r1')
        const e = recordEdit(rel, JSON.parse(readFileSync(join(dataDir, rel), 'utf8')) as Raw, { ...(JSON.parse(readFileSync(join(dataDir, rel), 'utf8')) as Raw), costs: costs(90) })!
        expect((await d.folder.edit([e])).map((o) => o.status)).toEqual(['applied'])
      },
      'samym plikiem': async () => routine(90)
    }
    const WHEN: Array<[string, number]> = [['tego samego dnia', 10], ['następnego dnia', 24 * 60]]
    it.each(Object.entries(dearer).flatMap(([how, act]) => WHEN.map(([when, minutes]) => [how, when, act, minutes] as const)))('koszt rutyny zmieniony %s, %s: energia, statystyki i historia stoją – jak bloku dopisanego od razu z tą rutyną', async (_how, _when, act, minutes) => {
      routine(20)
      const twin = await counted(await day(WITH))
      rmSync(dataDir, { recursive: true, force: true })
      rmSync(join(root, 'state-pca'), { recursive: true, force: true })
      seed(DAY)
      routine(20)
      const d = await day({})
      const plain = await counted(d)
      const n = await d.written()
      const back = await d.edit('zak', WITH)
      const was = await counted(d)
      expect([was, await d.written()]).toEqual([{ ...twin, name: 'Trening' }, n])
      expect(was.energy).not.toEqual(plain.energy)
      d.later(minutes)
      await act(d)
      await d.pass(10)
      expect(await counted(d)).toEqual(was)
      expect((await d.fact('zak'))!.planned!.routineCosts).toEqual(costs(20))
      // Its hours given then keep it, and so does their „Cofnij”.
      const u = await d.past({ k: 'hours', block: 'zak', startMin: 670, endMin: 700 })
      expect((await d.fact('zak'))!.planned).toMatchObject({ routine: 'r1', routineCosts: costs(20), durationMin: 30 })
      await d.back(u)
      expect(await counted(d)).toEqual(was)
      // Another routine, and back: what it cost when it was first chosen.
      routine(5, 'r2')
      await d.edit('zak', { routine: 'r2' })
      expect((await d.fact('zak'))!.planned!.routineCosts).toEqual(costs(5))
      await d.edit('zak', WITH)
      expect(await counted(d)).toEqual(was)
      await back()
      expect(await counted(d)).toEqual(plain)
    })

    it('dopisany z rutyną: zmiana podkategorii i powrót zostawia koszt z chwili dopisania', async () => {
      routine(20)
      const d = await day(WITH)
      const was = await counted(d)
      d.later(24 * 60)
      routine(90)
      await d.edit('zak', { categoryId: 'inne' })
      expect((await d.fact('zak'))!.planned!.routineCosts).toBeNull()
      await d.edit('zak', { categoryId: ROUTINE_CATEGORY })
      expect(await counted(d)).toEqual(was)
    })

    it('zwykły blok planu, jeszcze nie zaczęty, nie dostaje tego pola; plik rutyny nieczytelny nie zatrzymuje zapisu', async () => {
      routine(20)
      const d = await computer()
      await d.edit('po', WITH)
      expect(entry('po')).not.toHaveProperty('chosenRoutineCosts')
      await d.past({ k: 'add', block: NEW })
      writeFileSync(join(dataDir, paths.record('routine', 'r3')), '{ "id": "r3"')
      await d.edit('zak', { ...WITH, routine: 'r3' })
      expect([entry('zak')!.routine, entry('zak')!.chosenRoutineCosts, (await d.fact('zak'))!.planned]).toEqual(['r3', undefined, expect.not.objectContaining({ routineCosts: expect.anything() as unknown })])
    })

    it('ta sama rutyna wybrana na dwóch komputerach, które znały inny jej koszt: zostaje pierwszy w pliku, bez pytania – kolejka i kopia konfliktowa', async () => {
      routine(20)
      const d = await computer()
      await d.past({ k: 'add', block: NEW })
      const file = raw()
      const theirs = patchedBlock(file, DAY, entry('zak')!, { ...WITH, chosenRoutineCosts: { r1: costs(12) } })
      const e = recordEdit(paths.day(DAY), file, patchedBlock(file, DAY, entry('zak')!, WITH))!
      writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(theirs))
      expect((await d.folder.edit([e])).map((o) => o.status)).toEqual(['applied'])
      expect([entry('zak')!.chosenRoutineCosts, d.folder.queue.questions()]).toEqual([{ r1: costs(12) }, []])
      // Written there while this one's edit waited in the queue: the same.
      const late = { rel: paths.day(DAY), edits: [{ path: ['blocks', '#zak', 'chosenRoutineCosts', 'r1'], base: undefined, value: costs(50) }, { path: ['blocks', '#zak', 'name'], base: 'Trening', value: 'Bieg' }] }
      expect((await d.folder.edit([late])).map((o) => o.status)).toEqual(['applied'])
      expect([entry('zak')!.chosenRoutineCosts, entry('zak')!.name, d.folder.queue.questions()]).toEqual([{ r1: costs(12) }, 'Bieg', []])
      writeFileSync(join(dataDir, 'days', DAY.slice(0, 4), `${DAY}-DESKTOP-ABC.json`), JSON.stringify(patchedBlock(raw(), DAY, entry('zak')!, { chosenRoutineCosts: { r1: costs(33), r2: costs(4) } })))
      await d.pass(10)
      expect(existsSync(join(dataDir, 'days', DAY.slice(0, 4), `${DAY}-DESKTOP-ABC.json`))).toBe(false)
      expect(entry('zak')!.chosenRoutineCosts).toEqual({ r1: costs(12), r2: costs(4) })
      expect((await d.fact('zak'))!.planned!.routineCosts).toEqual(costs(12))
    })
  })

  it('każde pole, które niesie start: nazwa, wariant, koszt, tło, sprawa, „Rodzaj”, „Nie licz” – i Ctrl+Z po kolei', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    const n = await d.written()
    const shot = async () => JSON.stringify([blocks(), (await d.fact('zak'))!.planned, (await d.fact('zak'))!.runs])
    const shots = [await shot()]
    const undos: Array<() => Promise<void>> = []
    for (const fields of [{ name: 'Siłownia' }, { variantId: 'ciezki', categoryId: 'trening' }, { costs: costs(-10) }, { bgCostPct: 30 }, { background: true }, { noEnergy: true }, { task: 'z1' }, { fixed: true }, { background: null }] as Array<Partial<PlanBlock>>) {
      undos.push(await d.edit('zak', fields))
      expect(await apart(d), JSON.stringify(fields)).toEqual([])
      shots.push(await shot())
    }
    expect((await d.fact('zak'))!.planned).toMatchObject({ noEnergy: true, durationMin: 60 })
    for (const back of undos.reverse()) {
      shots.pop()
      await back()
      expect(await shot()).toBe(shots.at(-1))
    }
    expect([await d.ran('zak'), await d.written()]).toEqual([RAN, n])
  })

  it('blok planu, który naprawdę biegł, zostaje przy tym, co niósł jego start', async () => {
    const d = await computer()
    await d.folder.timerClick({ a: 'start', block: 'an' })
    await d.folder.timerClick({ a: 'finish', block: 'an' })
    await d.edit('an', { categoryId: 'trening' })
    expect((await d.fact('an'))!.planned!.categoryId).toBe('analiza')
  })

  it('blok zdjęty z planu („Usuń” innej wersji zostawia przebieg): czym był, mówi jego start', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    await d.edit('zak', { categoryId: 'trening' })
    writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(takeBlock(raw(), 'zak')))
    expect([(await d.fact('zak'))!.planned!.categoryId, await d.ran('zak')]).toEqual(['inne', RAN])
  })

  it('zmieniony, gdy przebiegu nie było („Nie odbył się”): „Cofnij” oddaje przebieg, a dzień liczy nowe pole', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    const off = await d.past({ k: 'off', block: 'zak' })
    await d.edit('zak', { categoryId: 'trening' })
    expect(await d.ran('zak')).toBeNull()
    await d.back(off)
    expect([(await d.fact('zak'))!.planned!.categoryId, await d.ran('zak'), await apart(d)]).toEqual(['trening', RAN, []])
  })

  it('X7: przeciągnięty na później (D706) w trakcie przejścia prowadzącego, po zmianie starszą wersją: przebieg nie wraca, prowadzący nic nie pisze', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    const first = await d.written()
    byOlder('zak', { categoryId: 'trening' })
    await d.pass(5)
    d.later(5)
    const back = await d.edit('zak', { startMin: 16 * 60 })
    expect(await d.ran('zak')).toEqual(RAN)
    await Promise.all([d.folder.check(), d.folder.timerClick({ a: 'unrun', block: 'zak' })])
    const n = await d.written()
    // Only the two events of the run taken back, by the click: the leader's look had none of its own.
    expect(n - first).toBe(2)
    await d.pass(15)
    expect([await d.ran('zak'), await d.written()]).toEqual([null, n])
    await d.folder.timerClick({ a: 'rerun', block: 'zak' })
    await back()
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.categoryId, await apart(d)]).toEqual([RAN, 'trening', []])
  })
})

describe('T6669, T6672 – kiedy był, mówi tylko log', () => {
  it.each([
    ['początek na 15:00', { startMin: 15 * 60 }],
    ['koniec na 16:00', { durationMin: 300 }],
    ['początek na 10:00, która już minęła', { startMin: 600 }]
  ] as Array<[string, Partial<PlanBlock>]>)('godziny samego wpisu zmienione starszą wersją i zwykłą edycją (%s): przebieg stoi, także gdy one miną', async (_what, patch) => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    const n = await d.written()
    byOlder('zak', { ...patch, categoryId: 'trening' })
    await d.pass(15)
    expect([await d.ran('zak'), await apart(d)]).toEqual([RAN, []])
    await d.edit('zak', { startMin: 630, durationMin: 25 })
    await d.edit('zak', { name: 'Rower' })
    d.later(140)
    await d.pass(10)
    expect([await d.ran('zak'), await apart(d), await d.written()]).toEqual([RAN, [], n])
    // Its hours given on the axis: the entry goes with them, „Cofnij” gives both back as they were – apart.
    const file = blocks()
    const u = await d.past({ k: 'hours', block: 'zak', startMin: 690, endMin: 735 })
    expect([await d.ran('zak'), entry('zak')!.startMin, entry('zak')!.durationMin]).toEqual([[690, 735], 690, 45])
    await d.back(u)
    expect([await d.ran('zak'), blocks(), await apart(d)]).toEqual([RAN, file, []])
  })

  it('X1: „Nie odbył się”, „Usuń” i „Coś innego” bloku, którego wpis ma inną godzinę niż przebieg – „Cofnij” oddaje przebieg, który był', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    byOlder('zak', { startMin: 600 })
    await d.pass(10)
    const file = blocks()
    for (const act of [{ k: 'off', block: 'zak' }, { k: 'remove', blocks: ['zak'] }, { k: 'instead', block: 'zak', with: { ...NEW, id: 'inny' } }] as PastAct[]) {
      const u = await d.past(act)
      expect(await d.ran('zak'), act.k).toBeNull()
      await d.back(u)
      expect([await d.ran('zak'), blocks()], act.k).toEqual([RAN, file])
    }
  })

  it('X2: log drugiego komputera nieczytelny w chwili edycji godzin planu – przebieg stoi, zanim wróci i potem', async () => {
    const other = join('log', '2026', DAY, 'pcb.jsonl')
    let away = false
    const fs: DataFs = { ...nodeFs, read: (abs) => (away && abs.endsWith(other) ? Promise.reject(Object.assign(new Error('zajęty'), { code: 'EBUSY' })) : nodeFs.read(abs)) }
    const d = await computer({ fs })
    await d.past({ k: 'add', block: NEW })
    const seen = async (n: number, block: string) => {
      const last = (await d.folder.readDay(DAY)).events.at(-1)!
      const e = { id: `pcb-${n}`, c: 'pcb', n, t: d.clock.wall, l: last.l + 1, v: last.v, day: DAY, dom: 'energy', k: 'block.felt', at: d.clock.wall, ids: [block], feel: 'heavier' }
      writeFileSync(join(dataDir, other), `${JSON.stringify(e)}
`, { flag: 'a' })
    }
    await seen(0, 'an')
    await d.pass(5)
    await seen(1, 'zak')
    away = true
    expect((await d.folder.readDay(DAY)).complete).toBe(false)
    const back = await d.edit('zak', { startMin: 600, categoryId: 'trening' })
    expect(entry('zak')!.startMin).toBe(600)
    away = false
    // At once, and for good: the hours it ran, the subcategory of its entry.
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.categoryId, await apart(d)]).toEqual([RAN, 'trening', []])
    await d.pass(20)
    expect([await d.ran('zak'), await apart(d)]).toEqual([RAN, []])
    await back()
    expect([await d.ran('zak'), await apart(d)]).toEqual([RAN, []])
  })

  it('X3, X4: log, do którego nie da się pisać, nie psuje edycji planu – kilku dni naraz ani z polem, które jest pytaniem o konflikt', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    const next = addDays(DAY, 1)
    d.later(24 * 60)
    await d.pass(10)
    seed(next)
    expect(await d.folder.pastChange(next, { k: 'add', block: { ...NEW, id: 'dzis' } })).toMatchObject({ ok: true })
    const ran = async () => [await d.ran('zak'), await (async () => { const f = (await d.folder.dayState(next, undefined, d.clock.wall)).facts.blocks.get('dzis')!; return [f.startedAt! + 240, f.endedAt! + 240] })()]
    vi.spyOn(d.folder as unknown as { writeOn: () => Promise<unknown> }, 'writeOn').mockRejectedValue(new Error('dysk zajęty'))
    // One edit of two days (Ctrl+Z of a move between them, „To i następne”).
    const edits = [[DAY, 'zak'], [next, 'dzis']].map(([day, id]) => recordEdit(paths.day(day!), raw(day), patchedBlock(raw(day), day!, entry(id!, day)!, { startMin: 600, name: 'Bieg' }))!)
    expect((await d.folder.edit(edits)).map((o) => o.status)).toEqual(['applied', 'applied'])
    expect([entry('zak')!.startMin, entry('dzis', next)!.startMin, await ran()]).toEqual([600, 600, [RAN, RAN]])
    // The name met another one written elsewhere: a question; the length is laid, and what ran stands.
    const e = recordEdit(paths.day(DAY), raw(), patchedBlock(raw(), DAY, entry('zak')!, { durationMin: 45, name: 'Rower' }))!
    byOlder('zak', { name: 'Marsz' })
    expect((await d.folder.edit([e])).map((o) => o.status)).toEqual(['conflict'])
    expect([entry('zak')!.durationMin, entry('zak')!.name, await ran(), (await d.fact('zak'))!.planned!.name]).toEqual([45, 'Marsz', [RAN, RAN], 'Marsz'])
  })

  it('X6: plik dnia z blokami jako mapą po id – zmiana pola, Ctrl+Z i „Cofnij” godzin', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify({ ...raw(), blocks: Object.fromEntries((blocks() as Raw[]).map((b) => [b.id, b])) }))
    const back = await d.edit('zak', { categoryId: 'posilek' })
    expect([(await d.fact('zak'))!.planned!.categoryId, await apart(d)]).toEqual(['posilek', []])
    await back()
    expect([entry('zak')!.categoryId, (await d.fact('zak'))!.planned!.categoryId]).toEqual(['inne', 'inne'])
    const u = await d.past({ k: 'hours', block: 'zak', startMin: 670, endMin: 700 })
    expect([await d.ran('zak'), entry('zak')!.startMin, entry('zak')!.durationMin]).toEqual([[670, 700], 670, 30])
    await d.back(u)
    expect([await d.ran('zak'), entry('zak')!.startMin, entry('zak')!.durationMin]).toEqual([RAN, 660, 60])
  })

  it('godziny z panelu albo krawędzi zostawiają pola zmienione przed nimi i po nich', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    await d.edit('zak', { categoryId: 'trening' })
    const u = await d.past({ k: 'hours', block: 'zak', startMin: 700, endMin: 740 })
    await d.edit('zak', { name: 'Rower' })
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned, await apart(d)]).toEqual([[700, 740], expect.objectContaining({ categoryId: 'trening', name: 'Rower', durationMin: 40 }), []])
    await d.back(u)
    expect([await d.ran('zak'), entry('zak'), await apart(d)]).toEqual([RAN, expect.objectContaining({ categoryId: 'trening', name: 'Rower', startMin: 660, durationMin: 60 }), []])
  })

  it('dopisany obok innego albo „po bloku”: godziny zmieniają przebieg i długość wpisu, miejsce w planie zostaje', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    await d.past({ k: 'add', block: planBlock({ id: 'pod', categoryId: 'posilek', startMin: 660, durationMin: 30, origin: 'user', alongside: 'zak' }) })
    await d.past({ k: 'add', block: planBlock({ id: 'po-an', categoryId: 'inne', anchor: 'an', durationMin: 20, origin: 'user' }) })
    const before = blocks()
    const at = (await d.ran('po-an'))![0]!
    const u1 = await d.past({ k: 'hours', block: 'pod', startMin: 720, endMin: 750 })
    const u2 = await d.past({ k: 'hours', block: 'po-an', startMin: at, endMin: at + 10 })
    expect([await d.ran('pod'), await d.ran('zak'), await d.ran('po-an')]).toEqual([[720, 750], RAN, [at, at + 10]])
    expect([entry('pod'), entry('po-an')]).toEqual([expect.objectContaining({ alongside: 'zak', durationMin: 30 }), expect.objectContaining({ anchor: 'an', durationMin: 10 })])
    expect(await apart(d)).toEqual([])
    await d.back(u2)
    await d.back(u1)
    expect([blocks(), await d.ran('pod'), await d.ran('po-an')]).toEqual([before, [660, 690], [at, at + 20]])
  })

  it('dzień miniony, zamknięty: pole i godziny jak dziś, „Cofnij” także nie po kolei', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    await d.folder.closeDay(DAY, 'ritual')
    d.later(20 * 60)
    await d.pass(10)
    const before = blocks()
    const u = await d.past({ k: 'hours', block: 'zak', startMin: 1200, endMin: 1260 })
    const back = await d.edit('zak', { categoryId: 'trening' })
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.categoryId, entry('zak')!.startMin]).toEqual([[1200, 1260], 'trening', 1200])
    await d.back(u)
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.categoryId]).toEqual([RAN, 'trening'])
    await back()
    expect([await d.ran('zak'), blocks(), await apart(d)]).toEqual([RAN, before, []])
  })

  it('godziny podane na dwóch komputerach naraz (OneDrive złączył pola pliku): jeden przebieg z logu, następna zmiana zdejmuje oba', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    // The other computer on its own copy of the folder: the same day, a change of its own.
    const other = join(root, 'data-b')
    cpSync(dataDir, other, { recursive: true })
    const b = await computer({ id: 'pcb', clock: { ...d.clock }, dir: other })
    expect(await b.folder.pastChange(DAY, { k: 'hours', block: 'zak', startMin: 660, endMin: 705 })).toMatchObject({ ok: true })
    await d.past({ k: 'hours', block: 'zak', startMin: 690, endMin: 750 })
    writeFileSync(join(dataDir, paths.log(DAY, 'pcb')), readFileSync(join(other, paths.log(DAY, 'pcb'))))
    byOlder('zak', { durationMin: 45 })
    await d.pass(15)
    // Whichever of the two the log puts first – one run, the hours one of them gave, and the length with it.
    const ran = (await d.ran('zak'))!
    expect([[660, 705], [690, 750]]).toContainEqual(ran)
    expect([(await d.fact('zak'))!.runs.length, await apart(d)]).toEqual([1, []])
    const u = await d.past({ k: 'hours', block: 'zak', startMin: 700, endMin: 730 })
    expect([await d.ran('zak'), await apart(d)]).toEqual([[700, 730], []])
    await d.back(u)
    expect(await d.ran('zak')).toEqual(ran)
    await d.past({ k: 'remove', blocks: ['zak'] })
    expect(await d.ran('zak')).toBeNull()
  })
})

describe('T6669 – rytuał „Skończył się o …” dopisanego bloku', () => {
  const EVENING = 19 * 60
  const HALF = [EVENING, EVENING + 30]
  /** 20:30, no work since the morning: „Raport” put in 19:00–20:00 and fixed – its minutes after the boundary are a row of the ritual. */
  const evening = async (o: Parameters<typeof computer>[0] & { from?: number; length?: number } = {}) => {
    const d = await computer({ until: 20 * 60 + 30, ...o })
    await d.past({ k: 'add', block: planBlock({ id: 'zak', categoryId: 'analiza', name: 'Raport', startMin: o.from ?? EVENING, durationMin: o.length ?? 60, origin: 'user', fixed: true }) })
    const day = o.day ?? DAY
    const row = async () => (await d.folder.ritual(day, d.clock.wall)).rows.find((x) => x.kind === 'fixedMinutes' && x.block === 'zak')!
    return { ...d, row }
  }

  it('koniec zostaje po przejściach prowadzącego, nazwie, podkategorii, wpisie zmienionym starszą wersją i Ctrl+Z', async () => {
    const d = await evening()
    expect(await d.row()).toMatchObject({ minutes: 60 })
    const id = (await d.row()).id
    const file = blocks()
    expect(await d.folder.ritualAnswer(DAY, id, 'endedAt', placeLogical(DAY, EVENING + 30))).toMatchObject({ ok: true })
    // The entry of the plan is not the ritual's to write: the length of what happened is the run's.
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.durationMin, blocks(), await d.row()]).toEqual([HALF, 30, file, expect.objectContaining({ minutes: 30 })])
    const n = await d.written()
    await d.pass(15)
    const back = await d.edit('zak', { name: 'Raport kwartalny', categoryId: 'nauka' })
    expect([await d.ran('zak'), await apart(d)]).toEqual([HALF, []])
    await back()
    byOlder('zak', { durationMin: 90 })
    await d.pass(15)
    expect([await d.ran('zak'), await apart(d), await d.written()]).toEqual([HALF, [], n])
    // The very end it has: an answer all the same; a row that is not there, an end after now – refused, nothing is written.
    expect(await d.folder.ritualAnswer(DAY, id, 'endedAt', placeLogical(DAY, EVENING + 30))).toMatchObject({ ok: true })
    const m = await d.written()
    expect(await d.folder.ritualAnswer(DAY, id.replace('zak', 'xyz'), 'endedAt', placeLogical(DAY, EVENING + 20))).toMatchObject({ ok: false, code: 'gone' })
    expect(await d.folder.ritualAnswer(DAY, id, 'endedAt', placeLogical(DAY, 22 * 60))).toMatchObject({ ok: false })
    expect([await d.ran('zak'), await d.written()]).toEqual([HALF, m])
    // The edge after it: from the hours it has, and „Cofnij” back to them.
    const u = await d.past({ k: 'hours', block: 'zak', startMin: EVENING, endMin: EVENING + 45 })
    expect(await d.ran('zak')).toEqual([EVENING, EVENING + 45])
    await d.back(u)
    expect(await d.ran('zak')).toEqual(HALF)
  })

  it('rytuał starszej wersji na drugim komputerze (sama poprawka końca) liczy się tak samo, bez zapisu prowadzącego', async () => {
    const d = await evening()
    const st = await d.state()
    const drafts = ritualAnswer(st, ritualRows(st, null).find((x) => x.kind === 'fixedMinutes' && x.block === 'zak')!, 'endedAt', d.clock.wall, placeLogical(DAY, EVENING + 30))!
    expect(drafts.map((x) => x.k)).toEqual(['block.fix'])
    const last = (await d.folder.readDay(DAY)).events.at(-1)!
    writeFileSync(join(dataDir, paths.log(DAY, 'pcb')), drafts.map((x, i) => JSON.stringify({ ...x, id: `pcb-${i}`, c: 'pcb', n: i, t: d.clock.wall, l: last.l + 1 + i, v: last.v, day: DAY, dom: 'timer' })).join('\n') + '\n')
    const n = await d.written()
    await d.pass(20)
    expect([await d.ran('zak'), await apart(d), await d.written()]).toEqual([HALF, [], n])
    const back = await d.edit('zak', { name: 'Raport kwartalny' })
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.name]).toEqual([HALF, 'Raport kwartalny'])
    await back()
    expect([await d.ran('zak'), await apart(d)]).toEqual([HALF, []])
  })

  it('X8: w noc zmiany czasu koniec podany jako drugie 02:30 jest drugim 02:30', async () => {
    const autumn = '2026-10-24'
    seed(autumn)
    // 01:00–03:00 of the second time round: 3 h of the clock that says 02:30 twice.
    const d = await evening({ day: autumn, until: 27 * 60 + 20, from: 25 * 60, length: 180 })
    const second = placeLogical(autumn, 25 * 60) + 150 * 60_000
    expect(await d.folder.ritualAnswer(autumn, (await d.row()).id, 'endedAt', second)).toMatchObject({ ok: true })
    const f = (await d.fact('zak'))!
    const start = (await d.state()).grid.start
    expect([start + f.startedAt! * 60_000, start + f.endedAt! * 60_000, f.planned!.durationMin]).toEqual([placeLogical(autumn, 25 * 60), second, 150])
  })
})

describe('T6668 – „Cofnij” „Czegoś innego” po usunięciu dopisanego bloku', () => {
  const meal = planBlock({ id: 'pos', categoryId: 'posilek', startMin: 540, durationMin: 90, origin: 'user' })
  /** „Analiza” that ran 09:00–10:30, then „Coś innego ▸ Posiłek”. */
  const instead = async (d: Computer) => {
    await d.past({ k: 'hours', block: 'an', startMin: 540, endMin: 630 })
    const before = { blocks: blocks(), an: await d.ran('an') }
    expect(before.an).toEqual([540, 630])
    return { before, u: await d.past({ k: 'instead', block: 'an', with: meal }) }
  }
  const stands = async (d: Computer, before: { blocks: unknown; an: unknown }) => {
    const an = (await d.fact('an'))!
    expect([blocks(), await d.ran('an'), an.cancelledAt, an.done, await d.ran('pos')]).toEqual([before.blocks, before.an, null, true, null])
  }

  it('„Usuń”, potem „Cofnij” zmiany: „Analiza” wraca z przebiegiem, „Posiłek” nie; drugi raz – już cofnięte', async () => {
    const d = await computer()
    const { before, u } = await instead(d)
    await d.past({ k: 'remove', blocks: ['pos'] })
    expect((await d.fact('an'))!.cancelledAt).not.toBeNull()
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
    await stands(d, before)
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: false, why: PAST_TEXT.undone, code: 'clickGone' })
  })

  it('„Usuń” → „Cofnij” usunięcia → „Cofnij” zmiany (tak samo Ctrl+Z); także z podkategorią zmienioną po drodze', async () => {
    const d = await computer()
    const { before, u } = await instead(d)
    await d.edit('pos', { categoryId: 'trening' })
    const removed = await d.past({ k: 'remove', blocks: ['pos'] })
    expect(await d.folder.undoPastChange(removed)).toEqual({ ok: true, why: null })
    expect([await d.ran('pos'), (await d.fact('pos'))!.planned!.categoryId]).toEqual([[540, 630], 'trening'])
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
    await stands(d, before)
  })

  it('dopisany blok usunął drugi komputer – ta wersja (z przebiegiem) i starsza (sam wpis planu)', async () => {
    const d = await computer()
    const { before, u } = await instead(d)
    const b = await computer({ id: 'pcb', clock: d.clock })
    await b.past({ k: 'remove', blocks: ['pos'] })
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
    await stands(d, before)

    const again = await d.past({ k: 'instead', block: 'an', with: { ...meal, id: 'pos2' } })
    writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(takeBlock(raw(), 'pos2')))
    expect(await d.folder.undoPastChange(again)).toEqual({ ok: true, why: null })
    await stands(d, before)
    expect(await d.ran('pos2')).toBeNull()
  })

  it('dopisany w luce i usunięty: nie ma czego cofać, jak dotąd', async () => {
    const d = await computer()
    const u = await d.past({ k: 'add', block: NEW })
    await d.past({ k: 'remove', blocks: ['zak'] })
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: false, why: PAST_TEXT.undone, code: 'clickGone' })
  })
})

describe('T6667, T6668, T6672 – losowe ciągi zmian', () => {
  /** mulberry32 – the same sequence for a seed. */
  const random = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
  const SEEDS = Array.from({ length: Number(process.env.RD_PAST_SEEDS ?? 8) }, (_, i) => i + Number(process.env.RD_PAST_FROM ?? 1))
  const STEPS = 10
  const NOW = 21 * 60 + 30

  it.each(SEEDS)('ciąg %i: po każdym kroku dzień = wpis planu + godziny logu; „Cofnij” po kolei oddaje plik i log', async (seedOf) => {
    const next = random(seedOf)
    const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!
    routine(20)
    routine(6, 'r2')
    const d = await computer({ until: NOW })
    await d.past({ k: 'hours', block: 'an', startMin: 540, endMin: 630 })
    if (seedOf % 4 === 0) {
      await d.folder.closeDay(DAY, 'ritual')
      d.later(12 * 60)
    }
    /** The hours each block put in ran, by what was asked and answered – never read back from the day. */
    let hours = new Map<string, readonly [number, number]>()
    const shot = async () => {
      const facts = [...(await d.state()).facts.blocks.values()]
        .filter((f) => f.startedAt != null || f.cancelledAt != null)
        .map((f) => ({ id: f.id, at: [f.startedAt, f.endedAt], runs: f.runs.map((r) => [r.from, r.to, r.bg]), planned: f.planned, done: f.done, gone: f.cancelledAt, added: f.addedPast === true }))
        .sort((a, b) => a.id.localeCompare(b.id))
      // The place in the list is none of a block's: one put back („Cofnij” of „Usuń”) stands last.
      // What a routine cost when it was chosen stays noted (T6694): „Cofnij” of the choice takes the choice back.
      return JSON.parse(JSON.stringify({ blocks: (blocks() as Raw[]).map(({ chosenRoutineCosts: _noted, ...b }) => b).toSorted((a, b) => String(a.id).localeCompare(String(b.id))), facts, hours: [...hours].sort() })) as unknown
    }
    const field = (): Partial<PlanBlock> =>
      pick<() => Partial<PlanBlock>>([
        () => ({ categoryId: pick(['trening', 'posilek', 'inne', 'nauka', 'analiza']), variantId: null }),
        () => ({ name: pick(['Bieg', 'Obiad', 'Rower']) }),
        () => ({ categoryId: ROUTINE_CATEGORY, routine: pick(['r1', 'r2']) }),
        () => ({ background: pick([true, false, null]) }),
        () => ({ costs: pick([null, costs(-20), costs(15)]) }),
        () => ({ bgCostPct: pick([null, 20, 70]) }),
        () => ({ fixed: next() < 0.5 }),
        () => ({ note: pick(['a', 'b']) }),
        // The hours of the entry alone: they say nothing of the run.
        () => ({ durationMin: pick([20, 45]), categoryId: pick(['trening', 'inne']) }),
        () => ({ startMin: pick([600, 1170, 1290]) })
      ])()
    let stack: Array<{ what: string; before: unknown; hours: typeof hours; back: () => Promise<unknown> }> = []
    const said: string[] = []
    for (let i = 0; i < STEPS; i++) {
      const before = await shot()
      const was = new Map(hours)
      const st = await d.state()
      const added = dayFileFrom(raw(), DAY).blocks.filter((b) => addedPast(st.facts.blocks.get(b.id)))
      const some = added.length ? pick(added) : null
      const id = `n${i}`
      // After the boundary: minutes of fixed work there are the rows of the ritual.
      const startMin = 1140 + Math.floor(next() * 12) * 5
      const fixed = next() < 0.6 ? { categoryId: 'analiza', fixed: true } : { categoryId: 'inne' }
      const act = pick<() => PastAct | 'plan' | 'older' | 'ritual' | 'cost' | 'request'>([
        () => ({ k: 'add', block: planBlock({ id, ...fixed, startMin, durationMin: 30, origin: 'user', background: next() < 0.3 ? true : null }) }),
        () => (some ? { k: 'add', block: planBlock({ id, categoryId: 'posilek', startMin: some.startMin ?? startMin, durationMin: 25, origin: 'user', alongside: some.alongside ?? some.id }) } : 'plan'),
        () => ({ k: 'instead', block: some && next() < 0.5 ? some.id : 'an', with: planBlock({ id, ...fixed, startMin: 1150, durationMin: 60, origin: 'user' }) }),
        () => (some ? { k: 'hours', block: some.id, startMin, endMin: startMin + 5 * (1 + Math.floor(next() * 8)) } : 'plan'),
        () => ({ k: 'hours', block: 'an', startMin: 540 + 5 * Math.floor(next() * 4), endMin: 600 + 5 * Math.floor(next() * 4) }),
        () => (some ? { k: 'off', block: some.id } : 'plan'),
        () => (some ? { k: 'remove', blocks: [some.id] } : 'plan'),
        () => 'plan',
        () => 'plan',
        () => 'older',
        () => 'ritual',
        () => 'ritual',
        () => 'cost',
        () => 'request'
      ])()
      if (typeof act !== 'string') {
        const r = await d.folder.pastChange(DAY, act)
        said.push(`${JSON.stringify(act)} → ${r.ok ? JSON.stringify(r.hours) : r.why}`)
        // A refusal writes nothing.
        if (!r.ok || !r.undo) expect(await shot(), said.join('\n')).toEqual(before)
        else {
          if (act.k === 'off' || act.k === 'instead') hours.delete(act.block)
          if (act.k === 'remove') for (const x of act.blocks) hours.delete(x)
          if (act.k === 'hours' && act.block !== 'an') hours.set(act.block, [act.startMin, act.endMin])
          if (act.k === 'add' || act.k === 'instead') hours.set(id, [r.hours.startMin, r.hours.endMin])
          const u = pastUndoFrom(JSON.parse(JSON.stringify(r.undo)))!
          stack.push({ what: act.k, before, hours: was, back: async () => expect(await d.folder.undoPastChange(u), said.join('\n')).toEqual({ ok: true, why: null }) })
        }
      } else if (act === 'cost') {
        // A routine's cost changed since: what a block chose stays counted at the cost of then.
        routine(5 * Math.floor(next() * 18), pick(['r1', 'r2']))
        said.push('koszt rutyny')
        expect(await shot(), said.join('\n')).toEqual(before)
      } else if (act === 'request') {
        const r = await d.folder.timerClick({ a: 'requestAfter', request: `p${i}`, person: null, from: placeLogical(DAY, startMin), to: placeLogical(DAY, startMin + 10) } as never)
        said.push(`prośba ${startMin} → ${JSON.stringify(r)}`)
        // „Cofnij” of what was before it gives the runs back with it cut out of them.
        if (r.ok) stack = []
      } else if (act === 'ritual') {
        const rows = (await d.folder.ritual(DAY, d.clock.wall)).rows.flatMap((x) => (x.kind === 'fixedMinutes' && hours.has(x.block) ? [x] : []))
        const row = rows.length ? pick(rows) : null
        const ran = row && hours.get(row.block)!
        const end = ran && ran[0] + 5 * (1 + Math.floor(next() * Math.max(1, (ran[1] - ran[0]) / 5)))
        if (!row || !ran || !end) continue
        const r = await d.folder.ritualAnswer(DAY, row.id, 'endedAt', placeLogical(DAY, end))
        said.push(`rytuał ${row.block} ${end} → ${JSON.stringify(r)}`)
        expect(r, said.join('\n')).toMatchObject({ ok: true })
        hours.set(row.block, [ran[0], end])
        // The ritual has no „Cofnij”: what was done before its answer stays from here on.
        stack = []
      } else if (some) {
        const patch = field()
        const file = raw()
        const e = recordEdit(paths.day(DAY), file, patchedBlock(file, DAY, some, patch))
        said.push(`${act} ${some.id} ${JSON.stringify(patch)}`)
        if (e && act === 'plan') {
          await d.folder.edit([e])
          stack.push({ what: 'plan', before, hours: was, back: () => d.folder.edit([inverseEdit(e, raw(), null)!]) })
        } else if (e) {
          byOlder(some.id, patch)
          stack.push({ what: 'older', before, hours: was, back: async () => writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(file)) })
        }
      }
      expect(await apart(d, hours), said.join('\n')).toEqual([])
    }
    // Nothing is left to be written of them – now or later.
    const quiet = await d.written()
    await d.pass(15)
    expect(await d.written(), said.join('\n')).toBe(quiet)
    for (const x of stack.reverse()) {
      await x.back()
      hours = x.hours
      expect(await shot(), `Cofnij ${x.what}\n${said.join('\n')}`).toEqual(x.before)
      expect(await apart(d, hours), `Cofnij ${x.what}\n${said.join('\n')}`).toEqual([])
    }
  }, 90_000)
})
