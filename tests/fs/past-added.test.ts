/**
 * T6667, T6668 na prawdziwym folderze danych: blok dopisany wstecz ma przebieg taki, jak jego wpis w planie – cokolwiek zmieni wpis (panel, nazwa w miejscu, menu,
 * „Cofnij”, starsza wersja na drugim komputerze) – bo energia, statystyki i historia czytają `block.start.planned`. „Coś innego” da się cofnąć także po
 * usunięciu dopisanego bloku. Na końcu losowe ciągi zmian: po każdej plan = przebieg, a „Cofnij” po kolei oddaje plik dnia i log co do bloku.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { patchedBlock, takeBlock, type Raw } from '@shared/data/dayEdits'
import { inverseEdit, recordEdit } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { USUAL_ANSWERS } from '@shared/engine/checkin'
import { blockDurations } from '@shared/engine/durationHistory'
import { addedPast, PAST_TEXT, pastUndoFrom, type PastAct, type PastUndo } from '@shared/engine/pastFix'
import { ritualAnswer, ritualRows } from '@shared/engine/ritual'
import { dayFileFrom, planBlock, type PlanBlock } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'

const DAY = '2026-10-21'
const rec = (id: string, startMin: number, durationMin: number, more: Record<string, unknown> = {}) => ({ id, categoryId: 'analiza', startMin, durationMin, fixed: false, origin: 'user', ...more })
// „Analiza” 09:00–10:30 of the plan, one still to come.
const FILE = { schema: 1, date: DAY, sessions: { londyn: 'no', ny: 'no' }, blocks: [rec('an', 540, 90), rec('po', 18 * 60, 30)] }
const NEW: PlanBlock = planBlock({ id: 'zak', categoryId: 'inne', name: 'Trening', startMin: 660, durationMin: 60, origin: 'user' })
const costs = (head: number) => ({ head, emotions: 0, senses: 0, body: 0 })

let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-added-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(FILE))
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

const raw = (): Raw => JSON.parse(readFileSync(join(dataDir, paths.day(DAY)), 'utf8')) as Raw
const entry = (id: string): PlanBlock | undefined => dayFileFrom(raw(), DAY).blocks.find((b) => b.id === id)
/** The blocks of the day's file as they stand there, without the stamps of a save. */
const blocks = () => raw().blocks

/** A computer on the folder, its leader's passes every 5 min in the half-hour to `until`. */
async function computer(until = 14 * 60, id = 'pca', clock = { wall: placeLogical(DAY, until - 30), mono: 0 }, dir = dataDir) {
  const folder = await DataFolder.open({ fs: nodeFs, dataDir: dir, stateDir: join(root, `state-${id}`), idleSeconds: () => 0, computer: id, computerName: id, appVersion: '1.73.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
  const pass = async (minutes: number) => {
    for (let i = 0; i < minutes; i += 5) {
      clock.wall += 5 * 60_000
      clock.mono += 5 * 60_000
      await folder.check()
    }
  }
  await folder.check()
  while (clock.wall < placeLogical(DAY, until)) await pass(5)
  const state = async () => folder.dayState(DAY, undefined, clock.wall)
  const fact = async (block: string) => (await state()).facts.blocks.get(block)
  /** [start, end] in minutes of the clock; null – it did not run. */
  const ran = async (block: string) => {
    const f = await fact(block)
    return f?.startedAt == null ? null : [f.startedAt + 240, f.endedAt == null ? null : f.endedAt + 240]
  }
  const past = async (act: PastAct): Promise<PastUndo> => {
    const r = await folder.pastChange(DAY, act)
    if (!r.ok || !r.undo) throw new Error(r.ok ? 'nic do cofnięcia' : r.why)
    // As the window gives it back: over the bridge.
    return pastUndoFrom(JSON.parse(JSON.stringify(r.undo)))!
  }
  /** A field of a block written straight into the day's file, as every other way of the window does (F2, the menu of a selection, „Tydzień”). */
  const edit = async (block: string, patch: Partial<PlanBlock>) => {
    const before = raw()
    const e = recordEdit(paths.day(DAY), before, patchedBlock(before, DAY, entry(block)!, patch))!
    const out = await folder.edit([e])
    expect(out.map((o) => o.status)).toEqual(['applied'])
    return () => folder.edit([inverseEdit(e, raw(), null)!])
  }
  return { folder, clock, pass, state, fact, ran, past, edit }
}
type Computer = Awaited<ReturnType<typeof computer>>

/** What no longer agrees between the plan and what the blocks put in after the fact ran (the start's own fields, their hours, in front or behind). */
async function apart(d: Computer): Promise<unknown[]> {
  const st = await d.state()
  const file = dayFileFrom(raw(), DAY)
  return file.blocks.flatMap((b) => {
    const f = st.facts.blocks.get(b.id)
    if (!f || !addedPast(f)) return []
    const info = st.blocks.find((x) => x.id === b.id)!
    const p = f.planned!
    const plan = [b.name ?? null, b.task ?? null, b.routine ?? null, b.categoryId, b.variantId, b.durationMin, b.fixed, b.costs, b.bgCostPct, info.bg, info.start ?? f.startedAt, b.durationMin]
    const run = [p.name ?? null, p.task ?? null, p.routine ?? null, p.categoryId, p.variantId, p.durationMin, p.fixed, p.costs ?? null, p.bgCostPct ?? null, f.runs[0]!.bg, f.startedAt, f.endedAt! - f.startedAt!]
    return JSON.stringify(plan) === JSON.stringify(run) ? [] : [{ id: b.id, plan, run }]
  })
}

describe('T6667 – blok dopisany wstecz: przebieg idzie za wpisem', () => {
  it('podkategoria wybrana w panelu po zapisie nazwy: start niesie ją, historia i energia liczą ją, jedno „Cofnij” oddaje obie', async () => {
    const d = await computer(10 * 60)
    expect(await d.folder.checkin(DAY, USUAL_ANSWERS)).toMatchObject({ ok: true })
    await d.pass(150)
    await d.past({ k: 'add', block: NEW })
    expect((await d.fact('zak'))!.planned!.categoryId).toBe('inne')
    const u = await d.past({ k: 'fields', block: 'zak', fields: { categoryId: 'trening', variantId: null } })
    expect(entry('zak')).toMatchObject({ categoryId: 'trening', startMin: 660, durationMin: 60 })
    const f = (await d.fact('zak'))!
    expect([f.planned!.categoryId, f.addedPast, await d.ran('zak')]).toEqual(['trening', true, [660, 720]])
    const history = blockDurations(DAY, (await d.folder.readDay(DAY)).events)
    expect(history.filter((s) => s.category === 'trening')).toHaveLength(1)
    expect(history.some((s) => s.category === 'inne')).toBe(false)
    // The energy counts it as one put in as „Trening” from the start.
    const energy = async () => (await d.folder.energyState(DAY, undefined, d.clock.wall)).energy.now!
    const changed = await energy()
    const removed = await d.past({ k: 'remove', blocks: ['zak'] })
    const made = await d.past({ k: 'add', block: { ...NEW, id: 'zak2', categoryId: 'trening' } })
    expect(await energy()).toEqual(changed)
    expect(await d.folder.undoPastChange(made)).toEqual({ ok: true, why: null })
    expect(await d.folder.undoPastChange(removed)).toEqual({ ok: true, why: null })
    expect(await energy()).toEqual(changed)
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
    expect([entry('zak')!.categoryId, (await d.fact('zak'))!.planned!.categoryId, await d.ran('zak')]).toEqual(['inne', 'inne', [660, 720]])
    expect(await energy()).not.toEqual(changed)
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: false, why: PAST_TEXT.undone, code: 'clickGone' })
  })

  it('każde pole, które niesie start: nazwa, wariant, koszt, tło, sprawa, „Rodzaj”, „Nie licz” – oraz godziny razem z polem w jednym kroku', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    const asks: Array<Partial<PlanBlock>> = [
      { name: 'Siłownia' },
      { variantId: 'ciezki', categoryId: 'trening' },
      { costs: costs(-10) },
      { bgCostPct: 30 },
      { background: true },
      { noEnergy: true },
      { task: 'z1' },
      { fixed: true },
      { autoStart: false },
      { startMin: 670, durationMin: 40, background: null }
    ]
    const shots = [JSON.stringify([blocks(), (await d.fact('zak'))!.planned])]
    const undos: PastUndo[] = []
    for (const fields of asks) {
      undos.push(await d.past({ k: 'fields', block: 'zak', fields }))
      expect(await apart(d), JSON.stringify(fields)).toEqual([])
      expect(entry('zak')).toMatchObject(fields)
      shots.push(JSON.stringify([blocks(), (await d.fact('zak'))!.planned]))
    }
    expect((await d.fact('zak'))!.planned).toMatchObject({ noEnergy: true })
    expect(await d.ran('zak')).toEqual([670, 710])
    for (const u of undos.reverse()) {
      shots.pop()
      expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
      expect(JSON.stringify([blocks(), (await d.fact('zak'))!.planned])).toBe(shots.at(-1))
    }
  })

  it('zmiana wprost w planie (nazwa w miejscu, menu zaznaczonych, „Tydzień”) i jej „Cofnij”; pole, którego start nie niesie, nie pisze nic', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    const events = async () => (await d.folder.readDay(DAY)).events.filter((e) => 'block' in e && e.block === 'zak').length
    const n = await events()
    await d.edit('zak', { note: 'nogi' })
    expect(await events()).toBe(n)
    const back = await d.edit('zak', { categoryId: 'trening', name: 'Bieg' })
    expect((await d.fact('zak'))!.planned).toMatchObject({ categoryId: 'trening', name: 'Bieg' })
    expect(await apart(d)).toEqual([])
    await back()
    expect((await d.fact('zak'))!.planned).toMatchObject({ categoryId: 'inne', name: 'Trening' })
    // A block of the plan that ran is its start's as ever: what it began with stays.
    await d.folder.timerClick({ a: 'start', block: 'an' })
    await d.folder.timerClick({ a: 'finish', block: 'an' })
    await d.edit('an', { categoryId: 'trening' })
    expect((await d.fact('an'))!.planned!.categoryId).toBe('analiza')
  })

  it('nieudany log: zmiana wprost w planie wraca, a zmiana z panelu nie zostawia samego pliku', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    const before = blocks()
    const writeOn = vi.spyOn(d.folder as unknown as { writeOn: () => Promise<unknown> }, 'writeOn')
    writeOn.mockRejectedValueOnce(new Error('dysk zajęty'))
    await expect(d.edit('zak', { categoryId: 'trening' })).rejects.toThrow('dysk zajęty')
    writeOn.mockRejectedValueOnce(new Error('dysk zajęty'))
    await expect(d.folder.pastChange(DAY, { k: 'fields', block: 'zak', fields: { categoryId: 'trening' } })).rejects.toThrow('dysk zajęty')
    expect(blocks()).toEqual(before)
    expect((await d.fact('zak'))!.planned!.categoryId).toBe('inne')
  })

  it('dzień miniony i zamknięty: podkategoria i godziny jak dziś, „Cofnij” po kolei', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    await d.folder.closeDay(DAY, 'ritual')
    d.clock.wall += 20 * 3_600_000
    d.clock.mono += 20 * 3_600_000
    const before = blocks()
    const u1 = await d.past({ k: 'fields', block: 'zak', fields: { categoryId: 'trening' } })
    const u2 = await d.past({ k: 'hours', block: 'zak', startMin: 1200, endMin: 1260 })
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.categoryId, entry('zak')!.startMin]).toEqual([[1200, 1260], 'trening', 1200])
    // Out of order: another field changed since stays, and refuses nothing.
    expect(await d.folder.undoPastChange(u1)).toEqual({ ok: true, why: null })
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.categoryId]).toEqual([[1200, 1260], 'inne'])
    expect(await d.folder.undoPastChange(u2)).toEqual({ ok: true, why: null })
    expect([await d.ran('zak'), blocks()]).toEqual([[660, 720], before])
  })

  it('grupa dwóch dopisanych: inna godzina wyprowadza blok z grupy razem z przebiegiem, drugi stoi; „Cofnij” oddaje grupę', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    await d.past({ k: 'add', block: planBlock({ id: 'pod', categoryId: 'posilek', startMin: 660, durationMin: 30, origin: 'user', alongside: 'zak' }) })
    const before = blocks()
    for (const id of ['zak', 'pod']) {
      const u = await d.past({ k: 'hours', block: id, startMin: 720, endMin: 750 })
      expect(await apart(d)).toEqual([])
      expect([await d.ran(id), await d.ran(id === 'zak' ? 'pod' : 'zak')]).toEqual([[720, 750], id === 'zak' ? [660, 690] : [660, 720]])
      expect([entry('zak')!.alongside, entry('pod')!.alongside]).toEqual([null, null])
      expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
      expect(blocks()).toEqual(before)
      expect([await d.ran('zak'), await d.ran('pod')]).toEqual([[660, 720], [660, 690]])
    }
    // Only its end: it stays in the group.
    await d.past({ k: 'hours', block: 'pod', startMin: 660, endMin: 700 })
    expect([entry('pod')!.alongside, entry('pod')!.durationMin, await d.ran('pod')]).toEqual(['zak', 40, [660, 700]])
  })

  it('dopisany „po bloku”: długość i pole w planie i w przebiegu, miejsce zostaje', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: planBlock({ id: 'zak', categoryId: 'inne', anchor: 'an', durationMin: 60, origin: 'user' }) })
    const at = (await d.ran('zak'))![0]!
    const u = await d.past({ k: 'hours', block: 'zak', startMin: at, endMin: at + 40 })
    expect([entry('zak')!.anchor, entry('zak')!.durationMin, await d.ran('zak')]).toEqual(['an', 40, [at, at + 40]])
    await d.edit('zak', { categoryId: 'trening' })
    expect([(await d.fact('zak'))!.planned!.categoryId, await d.ran('zak')]).toEqual(['trening', [at, at + 40]])
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
    expect([entry('zak')!.durationMin, await d.ran('zak'), await apart(d)]).toEqual([60, [at, at + 60], []])
  })

  it('zmieniony, gdy przebiegu nie było („Nie odbył się”): „Cofnij” oddaje przebieg już z nowym polem', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    const off = await d.past({ k: 'off', block: 'zak' })
    await d.edit('zak', { categoryId: 'trening' })
    expect(await d.ran('zak')).toBeNull()
    expect(await d.folder.undoPastChange(off)).toEqual({ ok: true, why: null })
    expect([(await d.fact('zak'))!.planned!.categoryId, await d.ran('zak'), await apart(d)]).toEqual(['trening', [660, 720], []])
  })

  it('przeciągnięty na później (D706) jest zwykłym blokiem planu: pole nie wskrzesza przebiegu, a „Cofnij” przeciągnięcia oddaje go zgodny z planem', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    const back = await d.edit('zak', { startMin: 960 })
    // Its hours lie after now: what it ran is off the day by the click that follows, never moved ahead.
    expect(await d.ran('zak')).toEqual([660, 720])
    await d.folder.timerClick({ a: 'unrun', block: 'zak' })
    await d.edit('zak', { categoryId: 'trening' })
    expect(await d.ran('zak')).toBeNull()
    await d.folder.timerClick({ a: 'rerun', block: 'zak' })
    await back()
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.categoryId, await apart(d)]).toEqual([[660, 720], 'trening', []])
  })

  it('starsza wersja na drugim komputerze zmieniła sam plik: prowadzący pisze przebieg od nowa po 5 min, raz; dziś i wczoraj', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    for (const [id, name] of [['trening', 'Bieg'], ['inne', 'Rower']] as const) {
      writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(patchedBlock(raw(), DAY, entry('zak')!, { categoryId: id, name })))
      await d.pass(5)
      expect((await d.fact('zak'))!.planned!.name).not.toBe(name)
      await d.pass(10)
      expect((await d.fact('zak'))!.planned).toMatchObject({ categoryId: id, name })
      expect(await apart(d)).toEqual([])
      const written = async () => (await d.folder.readDay(DAY)).events.filter((e) => 'block' in e && e.block === 'zak').length
      const n = await written()
      await d.pass(20)
      expect(await written()).toBe(n)
      // The next time – the day after: it is yesterday now.
      if (id === 'inne') break
      d.clock.wall += 14 * 3_600_000
      d.clock.mono += 14 * 3_600_000
      await d.pass(10)
    }
  })

  it('dwa komputery zapisały przebieg od nowa obok siebie: liczy się jeden, następna zmiana zdejmuje oba, a „Cofnij” oddaje stan sprzed niej', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    const before = new Set((await d.folder.readDay(DAY)).events.map((e) => e.id))
    await d.edit('zak', { categoryId: 'trening' })
    // The same events once more, as the leader wrote them on another computer before this one's log came.
    const twins = (await d.folder.readDay(DAY)).events.filter((e) => !before.has(e.id)).map((e, i) => ({ ...e, id: `pcb-${i}`, c: 'pcb', n: i, l: e.l + 1 }))
    expect(twins.map((e) => e.k)).toEqual(['undo', 'undo', 'block.start', 'block.end'])
    writeFileSync(join(dataDir, paths.log(DAY, 'pcb')), twins.map((e) => JSON.stringify(e)).join('\n') + '\n')
    await d.pass(5)
    expect([await d.ran('zak'), addedPast(await d.fact('zak')), await apart(d)]).toEqual([[660, 720], true, []])
    const u = await d.past({ k: 'fields', block: 'zak', fields: { name: 'Bieg', startMin: 670 } })
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.name, await apart(d)]).toEqual([[670, 730], 'Bieg', []])
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned, await apart(d)]).toEqual([[660, 720], expect.objectContaining({ name: 'Trening', categoryId: 'trening' }), []])
    expect(await d.folder.pastChange(DAY, { k: 'remove', blocks: ['zak'] })).toMatchObject({ ok: true })
    expect(await d.ran('zak')).toBeNull()
  })
})

describe('T6674 – godziny dopisanego bloku zmienia tylko to, co ktoś o nich powiedział', () => {
  const EVENING = 19 * 60
  /** 20:30, no work since the morning: „Raport” put in 19:00–20:00 and fixed – its minutes after the boundary are a row of the ritual. */
  const evening = async () => {
    const d = await computer(20 * 60 + 30)
    await d.past({ k: 'add', block: planBlock({ id: 'zak', categoryId: 'analiza', name: 'Raport', startMin: EVENING, durationMin: 60, origin: 'user' }) })
    await d.past({ k: 'fields', block: 'zak', fields: { fixed: true } })
    const row = async () => (await d.folder.ritual(DAY, d.clock.wall)).rows.find((x) => x.kind === 'fixedMinutes' && x.block === 'zak')
    return { ...d, row }
  }
  const HALF = [EVENING, EVENING + 30]
  /** The hours of the block: what it ran, the entry of the plan, the length its start carries. */
  const hours = async (d: Computer) => [await d.ran('zak'), entry('zak')!.startMin, entry('zak')!.durationMin, (await d.fact('zak'))!.planned!.durationMin]
  const written = async (d: Computer) => (await d.folder.readDay(DAY)).events.filter((e) => 'block' in e && e.block === 'zak').length
  const byOlder = (patch: Partial<PlanBlock>) => writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(patchedBlock(raw(), DAY, entry('zak')!, patch)))

  it('rytuał „Skończył się o …”: wpis planu i przebieg w jednym kroku; zostaje po przejściach prowadzącego, F2 i polu z panelu', async () => {
    const d = await evening()
    expect(await d.row()).toMatchObject({ minutes: 60 })
    const id = (await d.row())!.id
    expect(await d.folder.ritualAnswer(DAY, id, 'endedAt', placeLogical(DAY, EVENING + 30))).toMatchObject({ ok: true })
    expect(await hours(d)).toEqual([HALF, EVENING, 30, 30])
    expect(await d.row()).toMatchObject({ minutes: 30 })
    const n = await written(d)
    await d.pass(15)
    expect([await hours(d), await written(d)]).toEqual([[HALF, EVENING, 30, 30], n])
    const back = await d.edit('zak', { name: 'Raport kwartalny' })
    expect([await hours(d), await apart(d)]).toEqual([[HALF, EVENING, 30, 30], []])
    await back()
    const u = await d.past({ k: 'fields', block: 'zak', fields: { categoryId: 'nauka' } })
    expect(await hours(d)).toEqual([HALF, EVENING, 30, 30])
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
    expect([await hours(d), (await d.fact('zak'))!.planned!.categoryId, await apart(d)]).toEqual([[HALF, EVENING, 30, 30], 'analiza', []])
    // The very end it has: an answer all the same, and nothing moves.
    expect(await d.folder.ritualAnswer(DAY, id, 'endedAt', placeLogical(DAY, EVENING + 30))).toMatchObject({ ok: true })
    await d.pass(15)
    expect(await hours(d)).toEqual([HALF, EVENING, 30, 30])
    // A row that is not there any more, an end after now: refused, nothing is written.
    const m = await written(d)
    expect(await d.folder.ritualAnswer(DAY, id.replace('zak', 'xyz'), 'endedAt', placeLogical(DAY, EVENING + 20))).toMatchObject({ ok: false, code: 'gone' })
    expect(await d.folder.ritualAnswer(DAY, id, 'endedAt', placeLogical(DAY, 22 * 60))).toMatchObject({ ok: false })
    expect([await hours(d), await written(d)]).toEqual([[HALF, EVENING, 30, 30], m])
  })

  it('nieudany zapis przebiegu po odpowiedzi rytuału: wpis planu wraca', async () => {
    const d = await evening()
    const before = blocks()
    vi.spyOn(d.folder as unknown as { writeOn: () => Promise<unknown> }, 'writeOn').mockRejectedValueOnce(new Error('dysk zajęty'))
    await expect(d.folder.ritualAnswer(DAY, (await d.row())!.id, 'endedAt', placeLogical(DAY, EVENING + 30))).rejects.toThrow('dysk zajęty')
    expect([blocks(), await hours(d)]).toEqual([before, [[EVENING, EVENING + 60], EVENING, 60, 60]])
  })

  /** What the ritual of a version without D1114 writes for that answer: the correction of the end alone, in the other computer's log. */
  const olderRitual = async (d: Computer) => {
    const st = await d.state()
    const row = ritualRows(st, null).find((x) => x.kind === 'fixedMinutes' && x.block === 'zak')!
    const drafts = ritualAnswer(st, row, 'endedAt', d.clock.wall, placeLogical(DAY, EVENING + 30))!
    expect(drafts.map((x) => x.k)).toEqual(['block.fix'])
    const last = (await d.folder.readDay(DAY)).events.at(-1)!
    writeFileSync(join(dataDir, paths.log(DAY, 'pcb')), drafts.map((x, i) => JSON.stringify({ ...x, id: `pcb-${i}`, c: 'pcb', n: i, t: d.clock.wall, l: last.l + 1 + i, v: last.v, day: DAY, dom: 'timer' })).join('\n') + '\n')
    expect(await d.ran('zak')).toEqual(HALF)
  }

  it('rytuał starszej wersji na drugim komputerze (sama poprawka końca): wpis dogania przebieg, nigdy odwrotnie', async () => {
    const d = await evening()
    await olderRitual(d)
    await d.pass(5)
    expect(await hours(d)).toEqual([HALF, EVENING, 60, 60])
    await d.pass(10)
    expect([await hours(d), await apart(d)]).toEqual([[HALF, EVENING, 30, 30], []])
    const n = await written(d)
    await d.pass(20)
    expect(await written(d)).toBe(n)
  })

  it.each(['F2', 'panel'])('to samo i zaraz potem nazwa (%s): koniec z rytuału zostaje, „Cofnij” oddaje samą nazwę', async (how) => {
    const d = await evening()
    await olderRitual(d)
    if (how === 'F2') {
      const back = await d.edit('zak', { name: 'Raport kwartalny' })
      expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.name]).toEqual([HALF, 'Raport kwartalny'])
      await back()
    } else {
      const u = await d.past({ k: 'fields', block: 'zak', fields: { name: 'Raport kwartalny' } })
      expect([await hours(d), (await d.fact('zak'))!.planned!.name]).toEqual([[HALF, EVENING, 30, 30], 'Raport kwartalny'])
      expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
    }
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.name, entry('zak')!.name]).toEqual([HALF, 'Raport', 'Raport'])
    await d.pass(15)
    expect([await hours(d), await apart(d)]).toEqual([[HALF, EVENING, 30, 30], []])
  })

  it.each([
    ['początek na 15:00', { startMin: 15 * 60 }],
    ['koniec na 16:00', { durationMin: 300 }],
    ['początek na 10:00, która już minęła', { startMin: 600 }]
  ] as Array<[string, Partial<PlanBlock>]>)('starsza wersja zmieniła godziny samego planu (%s): przebieg stoi, także gdy one miną', async (_what, patch) => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    byOlder({ ...patch, categoryId: 'trening' })
    await d.pass(15)
    // What it is goes with the entry, when it was does not.
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.categoryId]).toEqual([[660, 720], 'trening'])
    await d.pass(150)
    expect(await d.ran('zak')).toEqual([660, 720])
    const n = await written(d)
    await d.pass(10)
    expect(await written(d)).toBe(n)
    // A name given on the tile is no change of its hours; the panel shows those it ran – the entry is set right with it.
    await d.edit('zak', { name: 'Bieg' })
    expect([await d.ran('zak'), (await d.fact('zak'))!.planned!.name]).toEqual([[660, 720], 'Bieg'])
    const u = await d.past({ k: 'fields', block: 'zak', fields: { name: 'Rower' } })
    expect([await hours(d), await apart(d)]).toEqual([[[660, 720], 660, 60, 60], []])
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
    expect([await hours(d), entry('zak')!.name, await apart(d)]).toEqual([[[660, 720], 660, 60, 60], 'Bieg', []])
  })

  it('godziny podane na dwóch komputerach naraz (OneDrive złączył pola pliku): przebieg idzie za plikiem, bo ktoś je podał', async () => {
    const d = await computer()
    await d.past({ k: 'add', block: NEW })
    // The other computer on its own copy of the folder: the same day, a change of its own.
    const other = join(root, 'data-b')
    cpSync(dataDir, other, { recursive: true })
    const b = await computer(14 * 60, 'pcb', { ...d.clock }, other)
    expect(await b.folder.pastChange(DAY, { k: 'hours', block: 'zak', startMin: 660, endMin: 705 })).toMatchObject({ ok: true })
    await d.past({ k: 'hours', block: 'zak', startMin: 690, endMin: 750 })
    writeFileSync(join(dataDir, paths.log(DAY, 'pcb')), readFileSync(join(other, paths.log(DAY, 'pcb'))))
    byOlder({ durationMin: 45 })
    await d.pass(15)
    expect([await hours(d), await apart(d)]).toEqual([[[690, 735], 690, 45, 45], []])
    const n = await written(d)
    await d.pass(15)
    expect(await written(d)).toBe(n)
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
    await d.past({ k: 'fields', block: 'pos', fields: { categoryId: 'trening' } })
    const removed = await d.past({ k: 'remove', blocks: ['pos'] })
    expect(await d.folder.undoPastChange(removed)).toEqual({ ok: true, why: null })
    expect([await d.ran('pos'), (await d.fact('pos'))!.planned!.categoryId]).toEqual([[540, 630], 'trening'])
    expect(await d.folder.undoPastChange(u)).toEqual({ ok: true, why: null })
    await stands(d, before)
  })

  it('dopisany blok usunął drugi komputer – ta wersja (z przebiegiem) i starsza (sam wpis planu)', async () => {
    const d = await computer()
    const { before, u } = await instead(d)
    const b = await computer(14 * 60, 'pcb', d.clock)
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

describe('T6667, T6668 – losowe ciągi zmian', () => {
  /** mulberry32 – the same sequence for a seed. */
  const random = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
  const SEEDS = Array.from({ length: Number(process.env.RD_PAST_SEEDS ?? 8) }, (_, i) => i + Number(process.env.RD_PAST_FROM ?? 1))
  const STEPS = 9

  it.each(SEEDS)('ciąg %i: po każdym kroku plan = przebieg; „Cofnij” po kolei oddaje plik i log', async (seed) => {
    const next = random(seed)
    const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!
    const d = await computer(13 * 60)
    await d.past({ k: 'hours', block: 'an', startMin: 540, endMin: 630 })
    if (seed % 4 === 0) {
      await d.folder.closeDay(DAY, 'ritual')
      d.clock.wall += 18 * 3_600_000
      d.clock.mono += 18 * 3_600_000
    }
    const shot = async () => {
      const st = await d.state()
      // Without the group a run was begun in: read only of a block that runs, and written with the next change of it once the others left.
      const facts = [...st.facts.blocks.values()]
        .filter((f) => f.startedAt != null || f.cancelledAt != null)
        .map((f) => ({ id: f.id, at: [f.startedAt, f.endedAt], runs: f.runs.map((r) => [r.from, r.to, r.bg]), planned: f.planned, done: f.done, gone: f.cancelledAt, added: f.addedPast === true }))
        .sort((a, b) => a.id.localeCompare(b.id))
      // The place in the list is none of a block's: one put back („Cofnij” of „Usuń”) stands last.
      return JSON.parse(JSON.stringify({ blocks: (blocks() as Raw[]).toSorted((a, b) => String(a.id).localeCompare(String(b.id))), facts })) as unknown
    }
    const field = (): Partial<PlanBlock> =>
      pick<() => Partial<PlanBlock>>([
        () => ({ categoryId: pick(['trening', 'posilek', 'inne', 'nauka']), variantId: null }),
        () => ({ name: pick(['Bieg', 'Obiad', 'Rower']) }),
        () => ({ background: pick([true, false, null]) }),
        () => ({ costs: pick([null, costs(-20), costs(15)]) }),
        () => ({ bgCostPct: pick([null, 20, 70]) }),
        () => ({ fixed: next() < 0.5 }),
        () => ({ note: pick(['a', 'b']) }),
        () => ({ durationMin: pick([20, 45]), categoryId: pick(['trening', 'inne']) })
      ])()
    const stack: Array<{ what: string; before: unknown; back: () => Promise<unknown> }> = []
    const said: string[] = []
    for (let i = 0; i < STEPS; i++) {
      const before = await shot()
      const st = await d.state()
      const added = dayFileFrom(raw(), DAY).blocks.filter((b) => addedPast(st.facts.blocks.get(b.id)))
      const some = added.length ? pick(added) : null
      const id = `n${i}`
      const startMin = 640 + Math.floor(next() * 12) * 5
      const act: PastAct | null = pick<() => PastAct | null>([
        () => ({ k: 'add', block: planBlock({ id, categoryId: 'inne', startMin, durationMin: 30, origin: 'user', background: next() < 0.3 ? true : null }) }),
        () => some && { k: 'add', block: planBlock({ id, categoryId: 'posilek', startMin: some.startMin ?? startMin, durationMin: 25, origin: 'user', alongside: some.alongside ?? some.id }) },
        () => ({ k: 'instead', block: some && next() < 0.5 ? some.id : 'an', with: planBlock({ id, categoryId: 'inne', startMin: 540, durationMin: 60, origin: 'user' }) }),
        () => some && { k: 'fields', block: some.id, fields: field() },
        () => some && { k: 'hours', block: some.id, startMin, endMin: startMin + 5 * (1 + Math.floor(next() * 8)) },
        () => ({ k: 'hours', block: 'an', startMin: 540 + 5 * Math.floor(next() * 4), endMin: 600 + 5 * Math.floor(next() * 4) }),
        () => some && { k: 'off', block: some.id },
        () => some && { k: 'remove', blocks: [some.id] },
        () => null
      ])()
      if (act) {
        const r = await d.folder.pastChange(DAY, act)
        said.push(`${JSON.stringify(act)} → ${r.ok ? 'ok' : r.why}`)
        // A refusal writes nothing.
        if (!r.ok || !r.undo) expect(await shot(), said.join('\n')).toEqual(before)
        else {
          const u = pastUndoFrom(JSON.parse(JSON.stringify(r.undo)))!
          stack.push({ what: act.k, before, back: async () => expect(await d.folder.undoPastChange(u), said.join('\n')).toEqual({ ok: true, why: null }) })
        }
      } else if (some) {
        const patch = field()
        const e = recordEdit(paths.day(DAY), raw(), patchedBlock(raw(), DAY, some, patch))
        said.push(`plan ${some.id} ${JSON.stringify(patch)}`)
        if (e) {
          await d.folder.edit([e])
          stack.push({ what: 'plan', before, back: () => d.folder.edit([inverseEdit(e, raw(), null)!]) })
        }
      }
      expect(await apart(d), said.join('\n')).toEqual([])
    }
    // The plan and what ran agree, so the leader's look has nothing to write – now or later.
    const logOf = async () => (await d.folder.readDay(DAY)).events.filter((e) => e.k.startsWith('block.') || e.k === 'undo').length
    const quiet = await logOf()
    await d.pass(15)
    expect(await logOf(), said.join('\n')).toBe(quiet)
    for (const x of stack.reverse()) {
      await x.back()
      expect(await shot(), `Cofnij ${x.what}\n${said.join('\n')}`).toEqual(x.before)
      expect(await apart(d), `Cofnij ${x.what}\n${said.join('\n')}`).toEqual([])
    }
  })
})
