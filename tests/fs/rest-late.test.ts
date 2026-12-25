/**
 * D1115 na prawdziwym folderze danych: spóźnienie nadrabiane z paska – od 5 min nakładania linia „Nachodzi na „X” · Przesuń resztę o N min” zamiast
 * „trwa dłużej niż plan”; klik przesuwa to samo co przycisk w „Dziś” (D736–D739, ze startami samoczynnymi z D1082), jednym zapisem pliku i logu. Jedno
 * „Cofnij” oddaje wszystko albo nic – także po starcie, który aplikacja sama zapisała potem. Zdarzenia robią tu prawdziwe kliknięcia i prawdziwy prowadzący.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { putBlock } from '@shared/data/dayEdits'
import { recordEdit } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { overrunOn } from '@shared/engine/groupEdit'
import { REST_LATE_GONE } from '@shared/engine/restLate'
import { shiftedRestDay } from '@shared/engine/shiftRest'
import { WOKE_TEXT } from '@shared/engine/wokeNow'
import { dayFileFrom } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { barLines, CLICK_UNDO_MS, UNDO_LINE_MS, type WidgetView } from '@shared/widget'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs, type DataFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'

/** A Wednesday: „ma” 9:00–10:00, „ra” right after it, a fixed one, a meal that begins by itself, a session. */
const DAY = '2026-10-21'
const own = (id: string, startMin: number, durationMin: number, more: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', name: id.toUpperCase(), ...more })
const BLOCKS = [
  own('ma', 9 * 60, 60),
  own('ra', 10 * 60, 30),
  own('st', 10 * 60 + 45, 30, { fixed: true }),
  own('sn', 11 * 60 + 30, 30, { categoryId: 'posilek', autoStart: true }),
  own('se', 13 * 60, 60, { categoryId: 'sesja', fixed: true, origin: 'session' })
]
const FILE = { schema: 1, date: DAY, sessions: { londyn: 'no', ny: 'no' }, blocks: BLOCKS }
let root: string
let dataDir: string
const put = (file: object) => writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(file))
/** An empty data folder with the day's file – also for a second case within a test. */
const roots: string[] = []
const anew = () => {
  root = mkdtempSync(join(tmpdir(), 'rd-rest-late-'))
  roots.push(root)
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  put(FILE)
}
beforeEach(anew)
afterEach(() => {
  vi.restoreAllMocks()
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true })
})

type Raw = Record<string, unknown> & { blocks: Array<{ id: string; startMin: number }> }
const file = () => JSON.parse(readFileSync(join(dataDir, paths.day(DAY)), 'utf8')) as Raw
const starts = () => Object.fromEntries(file().blocks.map((b) => [b.id, b.startMin]))
/** The blocks as read – a block given back is written with every field it may have. */
const plan = () => dayFileFrom(file(), DAY).blocks

/** The folder and its bar on a day you work at the computer, the leader checking every minute; `ma` begun by your click at `at`. */
async function late(o: { phone?: boolean; at?: number; until?: number; blocks?: object[]; computer?: string; click?: boolean } = {}) {
  if (o.blocks) put({ ...FILE, blocks: o.blocks })
  const clock = { wall: placeLogical(DAY, 8 * 60 + 50), mono: 0 }
  // Another computer's change of the day comes between the click's look at the file and its write.
  const clash = { with: null as object | null }
  const fs: DataFs = {
    ...nodeFs,
    read: async (abs) => {
      if (clash.with && abs.endsWith(`${DAY}.json`)) {
        put(clash.with)
        clash.with = null
      }
      return nodeFs.read(abs)
    }
  }
  const computer = o.computer ?? 'pca'
  const folder = await DataFolder.open({ fs, dataDir, stateDir: join(root, `state-${computer}`), idleSeconds: () => 0, computer, computerName: computer, appVersion: '1.72.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
  const said: string[] = []
  const w = new WidgetEngine({
    folder: () => folder,
    timer: async (c) => {
      const r = await folder.timerClick(c as never)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(r.wrote ? { wrote: r.wrote } : {}) }
    },
    edit: (entries) => folder.edit(entries),
    answer: async () => ({ ok: true, why: null, confirm: null }),
    seen: (ids, how) => folder.markSeen(ids, how),
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: false, hardEnd: false, reserve: false, reminders: false }),
    notify: () => false,
    showMain: () => undefined,
    emit: (v) => void (v.note && said.push(v.note.text)),
    log: () => undefined,
    now: () => clock.wall,
    mono: () => clock.mono,
    ...(o.phone ? { phone: true } : {})
  })
  const later = (ms: number) => {
    clock.wall += ms
    clock.mono += ms
  }
  const to = async (min: number) => {
    while (clock.wall < placeLogical(DAY, min)) {
      later(60_000)
      await folder.check()
    }
    await w.refresh()
  }
  await folder.check()
  if (o.click !== false) {
    await to(o.at ?? 9 * 60)
    expect((await folder.timerClick({ a: 'start', block: 'ma' })).ok).toBe(true)
  }
  await to(o.until ?? (o.at ?? 9 * 60) + 1)
  const model = () => folder.widgetModel(clock.wall)
  const begun = async () => [...(await model()).state.facts.blocks].filter(([, f]) => f.startedAt != null).map(([id, f]) => [id, f.startedAt, f.endedAt])
  const undos = async () => (await folder.readDay(DAY)).events.filter((e) => e.k === 'undo').length
  /** What „Dziś” shows for the same day: its own rule on the same model. */
  const inToday = async () => {
    const m = await model()
    return overrunOn(m, DAY)
  }
  return { folder, w, later, to, begun, undos, clash, said, clock, model, inToday }
}

const overlap = (v: WidgetView) => v.lines.find((l) => l.id.startsWith('overlap:')) ?? null
const overrun = (v: WidgetView) => v.lines.find((l) => l.id.startsWith('overrun:')) ?? null
const done = (v: WidgetView) => v.lines.find((l) => l.id === `restLate:${DAY}`) ?? null
const shiftArg = (v: WidgetView) => `${overlap(v)!.id}|shift|${overlap(v)!.actions[0]!.value}`

describe('D1115: „Nachodzi na „X” · Przesuń resztę o N min” na pasku', () => {
  it('zaczęte 20 min później: linia z liczbą z „Dziś”; klik przesuwa blok, stały i posiłek o 20 min, sesja zostaje – jak przycisk w „Dziś”; „Cofnij” oddaje plik', async () => {
    const t = await late({ at: 9 * 60 + 20 })
    const v = t.w.current()
    expect(overlap(v)).toEqual({ id: 'overlap:ra', text: 'Nachodzi na „RA”', actions: [{ id: 'shift', label: 'Przesuń resztę o 20 min', value: 20 }], dot: false })
    expect(await t.inToday()).toEqual({ block: 'ma', onto: 'ra', minutes: 20 })
    // Exactly what the button of „Dziś” writes.
    const m = await t.model()
    const same = shiftedRestDay(m, file(), ['ra'], 20, DAY, undefined, m.rd.settings, [], true)
    await t.w.act('line', shiftArg(v), 'bar')
    expect(starts()).toEqual({ ma: 540, ra: 620, st: 665, sn: 710, se: 780 })
    expect(plan()).toEqual(dayFileFrom(same.raw, DAY).blocks)
    const after = t.w.current()
    expect(overlap(after)).toBeNull()
    expect(done(after)).toEqual({ id: `restLate:${DAY}`, text: 'Przesunięto 3 bloki', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false })
    t.later(1_000)
    await t.w.act('line', `restLate:${DAY}|undo`, 'bar')
    expect(plan()).toEqual(dayFileFrom(FILE, DAY).blocks)
    expect(done(t.w.current())).toBeNull()
    expect(overlap(t.w.current())?.actions[0]?.value).toBe(20)
  })

  it('nic nie przesuwa się bez kliknięcia, a próg to 5 min: po 4 min nakładania pasek milczy („Dziś” już mówi), po 5 – linia', async () => {
    const t = await late({ at: 9 * 60 + 4 })
    expect((await t.inToday())?.minutes).toBe(4)
    expect(overlap(t.w.current())).toBeNull()
    anew()
    const u = await late({ at: 9 * 60 + 5 })
    expect(overlap(u.w.current())?.actions[0]?.value).toBe(5)
    expect(starts()).toEqual({ ma: 540, ra: 600, st: 645, sn: 690, se: 780 })
  })

  it('blok bez „Dalej?” 15 min po planie: następny zaraz po nim – tylko „Nachodzi na…”; następny dopiero za godzinę – tylko „trwa dłużej niż plan”; nigdy obie', async () => {
    const meal = own('ma', 9 * 60, 30, { categoryId: 'posilek' })
    const near = await late({ blocks: [meal, own('ra', 9 * 60 + 30, 30)], until: 9 * 60 + 46 })
    expect(near.w.current().question).toBeNull()
    expect(overlap(near.w.current())?.actions[0]?.value).toBe((await near.inToday())!.minutes)
    expect(overlap(near.w.current())!.actions[0]!.value).toBeGreaterThanOrEqual(15)
    expect(overrun(near.w.current())).toBeNull()
    anew()
    const far = await late({ blocks: [meal, own('ra', 10 * 60 + 30, 30)], until: 9 * 60 + 46 })
    expect(overlap(far.w.current())).toBeNull()
    expect(overrun(far.w.current())?.text).toBe('MA trwa dłużej niż plan')
  })

  it('prośba przez godzinę następnego bloku: po „Koniec” linia mówi całe spóźnienie i stoi dalej, gdy wznowiony blok mija swój koniec; klik stawia następny na końcu trwającego', async () => {
    const t = await late({ blocks: [own('ma', 9 * 60, 60, { categoryId: 'posilek' }), own('ra', 10 * 60, 20), own('st', 10 * 60 + 20, 60)], until: 9 * 60 + 50 })
    expect((await t.folder.timerClick({ a: 'requestNow', request: 'r1', person: null })).ok).toBe(true)
    await t.to(10 * 60 + 25)
    expect((await t.folder.timerClick({ a: 'requestEnd', request: 'r1' })).ok).toBe(true)
    // „ma” goes on until 10:35 (10 min of it left).
    await t.to(10 * 60 + 26)
    expect(t.w.current().block?.id).toBe('ma')
    expect(overlap(t.w.current())?.actions[0]).toEqual({ id: 'shift', label: 'Przesuń resztę o 35 min', value: 35 })
    for (let m = 10 * 60 + 30; m <= 10 * 60 + 55; m += 5) {
      await t.to(m)
      expect([overlap(t.w.current())?.id, overlap(t.w.current())?.actions[0]?.value, overrun(t.w.current())], String(m)).toEqual(['overlap:ra', Math.max(35, m - 600), null])
    }
    await t.w.act('line', shiftArg(t.w.current()), 'bar')
    expect(starts()).toEqual({ ma: 540, ra: 655, st: 675 })
    expect(overlap(t.w.current())).toBeNull()
    expect(done(t.w.current())?.text).toBe('Przesunięto 2 bloki')
    t.later(1_000)
    await t.w.act('line', `restLate:${DAY}|undo`, 'bar')
    expect(starts()).toEqual({ ma: 540, ra: 600, st: 620 })
    expect(overlap(t.w.current())?.actions[0]?.value).toBe(55)
  })

  it('obok otwartego „Dalej?” linia stoi, a „trwa dłużej niż plan” nie', async () => {
    const t = await late({ until: 10 * 60 + 20, blocks: [own('ma', 9 * 60, 60), own('ra', 10 * 60, 90), own('da', 12 * 60, 30)] })
    const v = t.w.current()
    expect(v.question?.text).toContain('Dalej?')
    expect(overlap(v)?.id).toBe('overlap:ra')
    expect(overrun(v)).toBeNull()
    // It has run on for 20 min: the next block stands from now, the rest 20 min later; still running after that – the line comes back from 5 min.
    expect(overlap(v)?.actions[0]?.value).toBe(20)
    await t.w.act('line', shiftArg(v), 'bar')
    expect(starts()).toEqual({ ma: 540, ra: 620, da: 740 })
    expect(overlap(t.w.current())).toBeNull()
    await t.to(10 * 60 + 24)
    expect(overlap(t.w.current())).toBeNull()
    await t.to(10 * 60 + 25)
    expect(overlap(t.w.current())?.actions[0]?.value).toBe(5)
  })

  it('blok reszty, który w tle zaczął się sam (prowadzący): start wraca, blok idzie z resztą (D1082); „Cofnij” oddaje godziny i ten sam start', async () => {
    const t = await late({ until: 10 * 60 + 8, blocks: [own('ma', 9 * 60, 60), own('ra', 10 * 60, 60), own('mu', 10 * 60 + 5, 60, { bg: true, autoStart: true })] })
    const before = await t.begun()
    expect(before.map(([id]) => id)).toEqual(['ma', 'mu'])
    const n = overlap(t.w.current())!.actions[0]!.value!
    await t.w.act('line', shiftArg(t.w.current()), 'bar')
    expect(starts()).toEqual({ ma: 540, ra: 600 + n, mu: 605 + n })
    expect((await t.begun()).map(([id]) => id)).toEqual(['ma'])
    // It begins by itself at its new hour (the leader's real event) – that is no change of yours.
    t.later(60_000)
    await t.to(605 + n + 1)
    expect((await t.begun()).map(([id]) => id)).toEqual(['ma', 'mu'])
    expect(done(t.w.current())).not.toBeNull()
    await t.w.act('line', `restLate:${DAY}|undo`, 'bar')
    expect(t.said.filter((x) => x.startsWith('Nie cofnięto'))).toEqual([])
    expect(starts()).toEqual({ ma: 540, ra: 600, mu: 605 })
    expect(await t.begun()).toEqual(before)
  })

  it('trwający z przodu zaczął się sam o tej samej godzinie, co blok, na który nachodzi: zostaje, jak biegnie – przesuwa się tylko reszta; „Cofnij” oddaje plik i nie rusza jego startu (T6659)', async () => {
    const fixed = own('ma', 9 * 60, 60, { fixed: true })
    // The fixed one alone; with a block beside it begun along; and with one in the background begun by itself too and a next one, all planned for 9:00.
    const cases: Array<{ more: object[]; begun: string[]; after: Record<string, number>; runs: string[] }> = [
      { more: [], begun: ['ma'], after: { ma: 540, ra: 600 }, runs: ['ma'] },
      { more: [own('g', 9 * 60, 30, { alongside: 'ma' })], begun: ['ma', 'g'], after: { ma: 540, ra: 600, g: 540 }, runs: ['ma', 'g'] },
      // D1082: the rest takes back the one in the background, begun by itself at the hour the rest starts from; the next one goes with it.
      { more: [own('mu', 9 * 60, 90, { bg: true, autoStart: true }), own('da', 9 * 60, 20)], begun: ['ma', 'mu'], after: { ma: 540, ra: 600, mu: 600, da: 600 }, runs: ['ma'] }
    ]
    for (const c of cases) {
      anew()
      const t = await late({ click: false, until: 9 * 60 + 10, blocks: [fixed, own('ra', 9 * 60, 60), ...c.more] })
      const before = await t.begun()
      expect(before.map(([id]) => id).sort()).toEqual([...c.begun].sort())
      expect(overlap(t.w.current())?.actions[0]).toEqual({ id: 'shift', label: 'Przesuń resztę o 60 min', value: 60 })
      const was = plan()
      // The button of „Dziś” (the same rule on the same day) moves and takes back the same.
      const m = await t.model()
      const today = shiftedRestDay(m, file(), ['ra'], 60, DAY, undefined, m.rd.settings, [], true)
      await t.w.act('line', shiftArg(t.w.current()), 'bar')
      expect(starts()).toEqual(c.after)
      expect(plan()).toEqual(dayFileFrom(today.raw, DAY).blocks)
      expect((await t.begun()).filter(([id]) => c.runs.includes(id as string))).toEqual(before.filter(([id]) => c.runs.includes(id as string)))
      expect((await t.begun()).map(([id]) => id).sort()).toEqual([...c.runs].sort())
      expect(t.w.current().block?.id).toBe('ma')
      expect(overlap(t.w.current())).toBeNull()
      t.later(1_000)
      await t.w.act('line', `restLate:${DAY}|undo`, 'bar')
      expect(plan()).toEqual(was)
      expect(await t.begun()).toEqual(before)
    }
  })

  it('przesunięty blok zacząłeś sam: „Cofnij” odmawia całe, mówi dlaczego i linia znika; plik i log bez zmian', async () => {
    const t = await late({ at: 9 * 60 + 20 })
    await t.w.act('line', shiftArg(t.w.current()), 'bar')
    t.later(60_000)
    expect((await t.folder.timerClick({ a: 'next' })).ok).toBe(true)
    expect((await t.begun()).map(([id]) => id)).toEqual(['ma', 'ra'])
    const [was, undos] = [file(), await t.undos()]
    await t.w.act('line', `restLate:${DAY}|undo`, 'bar')
    expect(t.w.current().note?.text).toBe(`Nie cofnięto: ${WOKE_TEXT.begun}`)
    expect(done(t.w.current())).toBeNull()
    expect(file()).toEqual(was)
    expect(await t.undos()).toBe(undos)
  })

  it('godzina przesuniętego bloku zmieniona od tamtej pory: „Cofnij” odmawia całe', async () => {
    const t = await late({ at: 9 * 60 + 20 })
    await t.w.act('line', shiftArg(t.w.current()), 'bar')
    const was = file()
    const st = dayFileFrom(was, DAY).blocks.find((b) => b.id === 'st')!
    await t.folder.edit([recordEdit(paths.day(DAY), was, putBlock(was, { ...st, startMin: 12 * 60 }))!])
    t.later(1_000)
    await t.w.act('line', `restLate:${DAY}|undo`, 'bar')
    expect(t.w.current().note?.text).toBe(`Nie cofnięto: ${WOKE_TEXT.hours}`)
    expect(done(t.w.current())).toBeNull()
    expect(starts()).toEqual({ ma: 540, ra: 620, st: 720, sn: 710, se: 780 })
  })

  it('drugi komputer z tą samą linią na ekranie: reszta nie przesuwa się drugi raz i nikt nie dostaje pytania', async () => {
    const t = await late({ at: 9 * 60 + 20 })
    const u = await late({ computer: 'pcb', click: false, until: 9 * 60 + 21 })
    const stale = shiftArg(u.w.current())
    await t.w.act('line', shiftArg(t.w.current()), 'bar')
    const was = file()
    await u.w.act('line', stale, 'bar')
    expect(file()).toEqual(was)
    expect(u.said).toContain(`Nie przesunięto: ${REST_LATE_GONE}`)
    expect(overlap(u.w.current())).toBeNull()
    expect([...t.folder.queue.questions(), ...u.folder.queue.questions()]).toEqual([])
  })

  it('zmiana dnia z innego komputera w tej samej chwili: nic nie zapisane, linia stoi dalej, bez pytania', async () => {
    const t = await late({ at: 9 * 60 + 20 })
    const other = { ...FILE, blocks: BLOCKS.map((b) => (b.id === 'ra' ? { ...b, startMin: 605 } : b)) }
    t.clash.with = other
    await t.w.act('line', shiftArg(t.w.current()), 'bar')
    expect(t.clash.with).toBeNull()
    expect(file().blocks).toEqual(other.blocks)
    expect(done(t.w.current())).toBeNull()
    expect(t.w.current().note?.text).toMatch(/^Nie przesunięto: /)
    expect(overlap(t.w.current())?.actions[0]?.value).toBe(15)
    expect(t.folder.queue.questions()).toEqual([])
  })

  it('nieudany log: plik wraca, bez linii; „Cofnij”, którego log się nie zapisał, zostawia linię i cofa przy następnej próbie', async () => {
    const t = await late({ until: 10 * 60 + 8, blocks: [own('ma', 9 * 60, 60), own('ra', 10 * 60, 60), own('mu', 10 * 60 + 5, 60, { bg: true, autoStart: true })] })
    const before = [plan(), await t.begun()]
    vi.spyOn(t.folder as unknown as { writeOn: () => Promise<unknown> }, 'writeOn').mockRejectedValueOnce(new Error('dysk zajęty'))
    await t.w.act('line', shiftArg(t.w.current()), 'bar')
    expect([plan(), await t.begun()]).toEqual(before)
    expect(done(t.w.current())).toBeNull()
    expect(t.w.current().note?.text).toBe('Nie przesunięto: dysk zajęty')
    t.later(1_000)
    await t.w.act('line', shiftArg(t.w.current()), 'bar')
    expect(done(t.w.current())).not.toBeNull()
    const moved = file().blocks
    vi.spyOn(t.folder as unknown as { writeOn: () => Promise<unknown> }, 'writeOn').mockRejectedValueOnce(new Error('dysk zajęty'))
    t.later(1_000)
    await t.w.act('line', `restLate:${DAY}|undo`, 'bar')
    expect(file().blocks).toEqual(moved)
    expect(done(t.w.current())).not.toBeNull()
    t.later(1_000)
    await t.w.act('line', `restLate:${DAY}|undo`, 'bar')
    expect([plan(), await t.begun()]).toEqual(before)
    expect(done(t.w.current())).toBeNull()
  })

  it('„mniej pytań” i tryb sesji: jedna cicha linia jak każda inna; „Odcinam się” – bez linii', async () => {
    const t = await late({ at: 9 * 60 + 20 })
    expect((await t.folder.timerClick({ a: 'fewer' })).ok).toBe(true)
    await t.w.refresh()
    const v = t.w.current()
    expect(v.quiet).toBe(true)
    expect(barLines(v.lines, v.quiet).shown.map((l) => l.id)).toEqual(['overlap:ra'])
    expect((await t.folder.timerClick({ a: 'cutOff' })).ok).toBe(true)
    await t.w.refresh()
    expect(overlap(t.w.current())).toBeNull()
  })

  it('linia „Przesunięto…” stoi 15 min; na telefonie jej wynik stoi 10 s w wierszu pod „Teraz”', async () => {
    const t = await late({ at: 9 * 60 + 20, phone: true })
    await t.w.act('line', shiftArg(t.w.current()), 'main')
    expect(done(t.w.current())?.said).toBeDefined()
    t.later(CLICK_UNDO_MS + 100)
    await t.w.refresh()
    expect(done(t.w.current())?.said).toBeUndefined()
    t.later(UNDO_LINE_MS - CLICK_UNDO_MS - 1_100)
    await t.w.refresh()
    expect(done(t.w.current())).not.toBeNull()
    t.later(2_000)
    await t.w.refresh()
    expect(done(t.w.current())).toBeNull()
  })
})
