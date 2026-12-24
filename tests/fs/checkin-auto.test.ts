/**
 * D1111: „Check-in „jak zwykle” przyjmuje się sam” in the data folder and in the bar: the leader writes one `energy.checkinAuto` at the start of the day's
 * first block of work – only with the setting on (off by default), never after an answer, a „Pomiń”, a short night or a start taken back; two computers write the
 * same event; your own answer (the bar's, the card's) takes its place; the bar says „Check-in przyjęty: jak zwykle · Zmień · ×”.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { CHECKIN_PAGE, checkinEvent, checkinPools, checkinSkipId, USUAL_ANSWERS } from '@shared/engine/checkin'
import { RULES_VERSION } from '@shared/model/events'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import type { WidgetView } from '@shared/widget'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'

/** A Wednesday; the block of work „a” at 09:00, wake 06:00. */
const DAY = '2026-10-21'
const LINE = `checkinAuto:${DAY}`
let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-checkin-auto-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  dayFile()
  settings({ checkinAuto: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

/** The day's file: the block of work „a” at 09:00 (flexible – it waits for a click), no sessions. */
const dayFile = (a: Record<string, unknown> = {}) => writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify({ schema: 1, date: DAY, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((x) => [x.id, 'no'])), blocks: [{ id: 'a', categoryId: 'inne', startMin: 9 * 60, durationMin: 120, fixed: false, origin: 'user', ...a }] }))
const settings = (general: Record<string, unknown>) => writeFileSync(join(dataDir, paths.settings), JSON.stringify({ general }))
/** The day before: the computer used from 20:00 up to its close at 01:30 – input 3.5 h past the bedtime 22:00 (a short night, D571). */
function shortNight(): void {
  const before = addDays(DAY, -1)
  mkdirSync(join(dataDir, paths.logDir(before)), { recursive: true })
  const ev = (n: number, e: object, at: number) => JSON.stringify({ id: `pca-${n}`, c: 'pca', n, t: at, l: at, v: RULES_VERSION, day: before, dom: 'meta', ...e })
  const from = placeLogical(before, 20 * 60)
  const to = placeLogical(DAY, 60 + 30)
  writeFileSync(join(dataDir, paths.log(before, 'pca')), `${ev(0, { k: 'observe.from', at: from, why: 'start' }, from)}\n${ev(1, { k: 'observe.to', at: to, why: 'quit' }, to)}\n`)
}

const clock = { wall: 0 }
beforeEach(() => void (clock.wall = placeLogical(DAY, 8 * 60 + 40)))

async function computer(id = 'pca') {
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, `state-${id}`), computer: id, computerName: id, appVersion: '1.72.0', clock: { wall: () => clock.wall, mono: () => clock.wall }, holidays: marketDay, oneDriveRunning: () => true })
  const opened: string[] = []
  const w = new WidgetEngine({
    folder: () => folder,
    timer: async (c) => {
      const r = await folder.timerClick(c as never)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm }
    },
    edit: async () => [],
    answer: async () => ({ ok: true, why: null, confirm: null }),
    seen: (ids, how) => folder.markSeen(ids, how),
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: false, hardEnd: false, reserve: false, reminders: false }),
    notify: () => false,
    showMain: (page) => void opened.push(page ?? ''),
    emit: () => undefined,
    log: () => undefined,
    now: () => clock.wall,
    mono: () => clock.wall
  })
  /** The checks of the running app (every 15 s) up to `minute` of the day – also how a computer just started settles. */
  const until = async (minute: number) => {
    const to = placeLogical(DAY, minute)
    while (clock.wall < to) {
      clock.wall = Math.min(to, clock.wall + 15_000)
      const r = await folder.check()
      expect(r.problems).toEqual([])
    }
  }
  const of = async (k: string) => (await folder.readDay(DAY)).events.filter((e) => e.k === k)
  const start = async () => {
    const r = await folder.timerClick({ a: 'start', block: 'a' })
    expect(r.ok).toBe(true)
    return r
  }
  const energy = async () => (await folder.widgetModel(clock.wall)).energy
  return { folder, w, opened, until, of, start, energy }
}
const line = (v: WidgetView, prefix: string) => v.lines.find((l) => l.id.startsWith(prefix)) ?? null

describe('przyjęcie przy starcie pierwszego bloku pracy', () => {
  it('włączone: jedno zdarzenie z chwilą startu, nic przed nim; energia liczy się od „jak zwykle”', async () => {
    const t = await computer()
    await t.until(9 * 60)
    expect(await t.of('energy.checkinAuto')).toEqual([])
    await t.start()
    await t.until(9 * 60 + 5)
    const written = await t.of('energy.checkinAuto')
    expect(written).toHaveLength(1)
    expect(written[0]).toMatchObject({ dom: 'energy', at: placeLogical(DAY, 9 * 60), answers: USUAL_ANSWERS })
    expect(await t.of('energy.checkin')).toEqual([])
    expect(await t.energy()).toMatchObject({ known: true, accepted: true })
  })

  it('domyślnie (bez ustawienia) i przy wyłączonym module energii: nic nie zapisuje', async () => {
    for (const general of [{}, { checkinAuto: false }, { checkinAuto: true, modules: { energy: false } }]) {
      clock.wall = placeLogical(DAY, 8 * 60 + 40)
      rmSync(join(dataDir, paths.logDir(DAY)), { recursive: true, force: true })
      rmSync(join(root, 'state-pca'), { recursive: true, force: true })
      settings(general)
      const t = await computer()
      await t.until(9 * 60)
      await t.start()
      await t.until(9 * 60 + 5)
      expect(await t.of('energy.checkinAuto'), JSON.stringify(general)).toEqual([])
    }
  })

  it('start cofnięty od razu niczego nie przyjmuje; następny start – tak', async () => {
    const t = await computer()
    await t.until(9 * 60)
    // A start just before its minute rounds up: the leader's pass within its 10 s already sees a minute of work.
    clock.wall += 25_000
    const began = await t.start()
    clock.wall += 8_000
    await t.folder.check()
    expect((await t.folder.widgetModel(clock.wall)).state.firstWorkStart).not.toBeNull()
    expect((await t.folder.timerClick({ a: 'undoClick', ids: began.wrote!.ids, day: DAY })).ok).toBe(true)
    await t.until(9 * 60 + 5)
    expect(await t.of('energy.checkinAuto')).toEqual([])
    await t.start()
    await t.until(9 * 60 + 9)
    expect((await t.of('energy.checkinAuto')).map((e) => (e as unknown as { at: number }).at)).toEqual([placeLogical(DAY, 9 * 60 + 5)])
  })

  it('start cofnięty długo po przyjęciu (lista „Zrobione automatycznie”): pytanie wraca, a następny start przyjmuje ze swoją godziną (T6540)', async () => {
    // The block has its hour of its own: it begins by itself (D1041) – as a click on „Cofnij” of that list finds it.
    dayFile({ fixed: true, origin: 'user', autoStart: true })
    const t = await computer()
    await t.until(9 * 60 + 5)
    const start = async () => (await t.folder.widgetModel(clock.wall)).state.facts.autos.find((a) => a.k === 'block.start' && a.block === 'a')
    const began = (await start())!
    expect(began.rule).toBeTruthy()
    expect(await t.of('energy.checkinAuto')).toHaveLength(1)
    expect(await t.energy()).toMatchObject({ accepted: true })
    clock.wall += 60_000
    expect((await t.folder.timerClick({ a: 'undo', target: began.id })).ok).toBe(true)
    // Before the leader's next pass already: no energy from a start that never was, the question again.
    expect((await t.energy()).known).toBe(false)
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).toBeNull()
    expect(line(t.w.current(), `remind:${DAY}:checkin`)?.actions.map((a) => a.id)).toEqual(['usual', 'questions'])
    await t.until(10 * 60)
    // One `undo` of it, by the app itself – not again at each pass, and no answer of yours in the way of „Cofnij”.
    const [first] = await t.of('energy.checkinAuto')
    const backs = (await t.folder.readDay(DAY)).events.filter((e) => e.k === 'undo' && (e as unknown as { target: string }).target === first!.id)
    expect(backs).toHaveLength(1)
    expect(backs[0]).toMatchObject({ dom: 'energy', autoRule: 'revalidate' })
    await t.start()
    await t.until(10 * 60 + 5)
    const all = (await t.of('energy.checkinAuto')) as unknown as Array<{ id: string; at: number }>
    expect(all.map((e) => e.at)).toEqual([placeLogical(DAY, 9 * 60), placeLogical(DAY, 10 * 60)])
    expect(await t.energy()).toMatchObject({ known: true, accepted: true, checkinAt: 6 * 60 })
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).not.toBeNull()
  })

  it('po cofnięciu startu wyłączone ustawienie: następny start niczego nie przyjmuje', async () => {
    const t = await computer()
    await t.until(9 * 60)
    await t.start()
    await t.until(9 * 60 + 5)
    expect(await t.of('energy.checkinAuto')).toHaveLength(1)
    const id = (await t.of('block.start'))[0]!.id
    expect((await t.folder.timerClick({ a: 'undoClick', ids: [id], day: DAY })).ok).toBe(true)
    settings({ checkinAuto: false })
    await t.until(9 * 60 + 8)
    await t.start()
    await t.until(9 * 60 + 15)
    expect(await t.of('energy.checkinAuto')).toHaveLength(1)
    expect((await t.energy()).known).toBe(false)
  })

  it('nikt nie prowadził od startu przez półtorej godziny: przyjęcie zapisuje się później, a linia i tak stoi godzinę (T6541)', async () => {
    const t = await computer()
    await t.until(9 * 60)
    await t.start()
    // Asleep right after it: no pass of the leader up to 10:30.
    clock.wall = placeLogical(DAY, 10 * 60 + 30)
    await t.until(10 * 60 + 35)
    const e = (await t.of('energy.checkinAuto'))[0] as unknown as { at: number; t: number }
    expect(e.at).toBe(placeLogical(DAY, 9 * 60))
    expect(e.t).toBeGreaterThanOrEqual(placeLogical(DAY, 10 * 60 + 30))
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).toMatchObject({ actions: [{ id: 'change' }, { id: 'close' }] })
    clock.wall = e.t + 61 * 60_000
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).toBeNull()
  })

  it('ustawienie włączone w południe, praca od rana: przyjmuje od razu i mówi o tym', async () => {
    settings({ checkinAuto: false })
    const t = await computer()
    await t.until(9 * 60)
    await t.start()
    await t.until(9 * 60 + 5)
    clock.wall = placeLogical(DAY, 13 * 60)
    await t.until(13 * 60 + 5)
    expect(await t.of('energy.checkinAuto')).toEqual([])
    settings({ checkinAuto: true })
    await t.until(13 * 60 + 8)
    expect(await t.of('energy.checkinAuto')).toHaveLength(1)
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).not.toBeNull()
  })

  it('po krótkiej nocy pyta dalej: nic nie przyjęte, energia nieznana, odpowiedź z pytań zapisuje się jak zawsze', async () => {
    shortNight()
    const t = await computer()
    await t.until(9 * 60)
    await t.start()
    await t.until(9 * 60 + 5)
    expect(await t.of('energy.checkinAuto')).toEqual([])
    expect((await t.energy()).known).toBe(false)
    await t.w.refresh()
    expect(line(t.w.current(), `remind:${DAY}:checkin`)?.actions).toEqual([{ id: 'questions', label: 'pytania ▸' }])
    expect((await t.folder.checkin(DAY, checkinPools([0, 2, 0, 0, 0, 0, 0, 0]))).ok).toBe(true)
  })

  it('po Twojej odpowiedzi i po „Pomiń” nic nie przyjmuje', async () => {
    const t = await computer()
    await t.folder.userEvents([checkinEvent(DAY, checkinPools([1, 1, 1, 1, 1, 1, 1, 1]))])
    await t.until(9 * 60)
    await t.start()
    await t.until(9 * 60 + 5)
    expect(await t.of('energy.checkinAuto')).toEqual([])
    rmSync(join(dataDir, paths.logDir(DAY)), { recursive: true, force: true })
    clock.wall = placeLogical(DAY, 8 * 60 + 40)
    const u = await computer('pcb')
    await u.folder.timerClick({ a: 'mark', question: checkinSkipId(DAY), answer: 'skip' })
    await u.until(9 * 60)
    await u.start()
    await u.until(9 * 60 + 5)
    expect(await u.of('energy.checkinAuto')).toEqual([])
  })

  it('okno nie zapisze przyjętego check-inu samo (`userEvents`)', async () => {
    const t = await computer()
    await expect(t.folder.userEvents([{ k: 'energy.checkinAuto', day: DAY, answers: USUAL_ANSWERS } as never])).rejects.toThrow(/nie pochodzi z okna/)
  })
})

describe('„Check-in przyjęty: jak zwykle · Zmień · ×” w pasku', () => {
  async function accepted() {
    const t = await computer()
    await t.until(9 * 60)
    await t.start()
    await t.until(9 * 60 + 2)
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).toMatchObject({ text: 'Check-in przyjęty: jak zwykle', actions: [{ id: 'change', label: 'Zmień' }, { id: 'close', label: '×' }] })
    expect(line(t.w.current(), `remind:${DAY}:checkin`)).toBeNull()
    return t
  }

  it('„Zmień” otwiera pytania w oknie, nic nie pisze; odpowiedź z karty zastępuje przyjętą, linia znika', async () => {
    const t = await accepted()
    await t.w.act('line', `${LINE}|change`, 'bar')
    expect(t.opened).toEqual([CHECKIN_PAGE])
    expect(await t.of('energy.checkin')).toEqual([])
    const own = checkinPools([2, 0, 0, 0, 0, 0, 0, 0])
    expect((await t.folder.checkin(DAY, own)).ok).toBe(true)
    expect(await t.energy()).toMatchObject({ known: true })
    expect((await t.energy()).accepted).toBeUndefined()
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).toBeNull()
    // One check-in a day stays the rule (T6493): the second answer is refused.
    expect(await t.folder.checkin(DAY, own)).toMatchObject({ ok: false, code: 'done' })
  })

  it('„×” zamyka linię na dziś, przyjęty check-in zostaje; bez kliknięcia linia znika po godzinie', async () => {
    const t = await accepted()
    await t.w.act('line', `${LINE}|close`, 'bar')
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).toBeNull()
    expect(await t.energy()).toMatchObject({ accepted: true })
  })

  it('bez kliknięcia linia stoi godzinę od przyjęcia', async () => {
    const t = await accepted()
    const written = (await t.of('energy.checkinAuto'))[0]!.t
    clock.wall = written + 59 * 60_000
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).not.toBeNull()
    clock.wall = written + 61 * 60_000
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).toBeNull()
  })
})

describe('dwa komputery', () => {
  it('drugi komputer widzi to samo zdarzenie i nie dopisuje swojego, także gdy to on przejmie prowadzenie', async () => {
    const a = await computer('pca')
    await a.until(9 * 60)
    await a.start()
    await a.until(9 * 60 + 3)
    const [mine] = await a.of('energy.checkinAuto')
    const b = await computer('pcb')
    await b.until(9 * 60 + 20)
    expect((await b.of('energy.checkinAuto')).map((e) => e.id)).toEqual([mine!.id])
    expect(await b.energy()).toMatchObject({ accepted: true })
  })
})
