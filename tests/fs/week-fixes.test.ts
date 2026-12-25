/**
 * D1129: what the logs of a week say for „Co poprawić” – on weeks lived in the real data folder (`weekSeed`: the leader makes the days, the timer's clicks begin and
 * end the blocks, a drag moves them, the days are closed), read back by the hub as the card and the bar read them. The hours and the lengths come from what you
 * clicked or put elsewhere – never from what ran by the plan; a day unlike the others is no habit; the bar's „Zatwierdź” takes none of the fixes – nor closes a list
 * it cannot count, a log of the week not readable now.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DayData, RawRecord } from '@shared/api'
import type { Names } from '@shared/blockName'
import { marketDay } from '@shared/calendar/holidays'
import { recordEdit } from '@shared/data/merge'
import { parsedView } from '@shared/data/parsedView'
import { paths } from '@shared/data/paths'
import { durationHint, hintRulesOf } from '@shared/durationHint'
import { templateBlockId } from '@shared/engine/createDay'
import { fixesFrom, fixesNeedHistory, morningFixes, morningHabits, type MorningWorld } from '@shared/engine/morningInput'
import { morningBarDetail, type MorningWrite } from '@shared/engine/morningList'
import { templateWithDuration } from '@shared/engine/templateCost'
import { templateWithAdded } from '@shared/engine/templatePermanent'
import { fixChange, habitDates, templateWithFixes, type HabitDay, type WeekFix } from '@shared/engine/weekFixes'
import { allDayDraft, allDayJson } from '@shared/model/allDay'
import { templateJson } from '@shared/model/defaults'
import { durationSteps, planBlock, templateFrom, withTemplateVersion, type Template } from '@shared/model/plan'
import { DEFAULT_GENERAL, proposalKey } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { DataHub } from '../../src/main/data/hub'
import { forgetWeeks, longAnalysis, openFriday, seedWeek, walkMissed, WEEK_BLOCKS, WEEK_DAYS, WEEK_TEMPLATE, WEEK_TODAY, type WeekDayPlan } from '../e2e/weekSeed'

type Logged = Record<string, unknown> & { k: string }
const DEFAULT_RULES = hintRulesOf(DEFAULT_GENERAL)
const MON = addDays(WEEK_TODAY, -7)
let top: string
let dir: string
const open: DataHub[] = []
beforeEach(() => {
  top = mkdtempSync(join(tmpdir(), 'rd-poprawki-'))
  dir = join(top, 'data')
})
afterEach(async () => {
  for (const h of open.splice(0)) await h.close('quit')
  vi.useRealTimers()
  vi.restoreAllMocks()
  rmSync(top, { recursive: true, force: true })
})

afterAll(forgetWeeks)
// A week is lived in the first test that needs it.
vi.setConfig({ testTimeout: 90_000 })

/** `o` null – the folder is there already (the week lived before by the test). */
async function week(o: Parameters<typeof seedWeek>[1] | null, name?: string, pc = 'pca') {
  const seed = o ? await seedWeek(dir, o, name) : { today: WEEK_TODAY, week: MON, at: placeLogical(WEEK_TODAY, 8 * 60), template: paths.record('template', WEEK_TEMPLATE) }
  vi.useFakeTimers({ toFake: ['Date'], now: seed.at })
  const hub = new DataHub({ userData: join(top, pc), computer: () => pc, computerName: pc, appVersion: '1.75.0', runId: `run-${pc}`, holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, ritualScreens: true, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
  open.push(hub)
  expect(await hub.open(dir)).toBe(true)
  const view = await hub.view()
  const world: MorningWorld = { ...parsedView(view), calibration: false }
  const days: Record<string, DayData> = Object.fromEntries(await Promise.all(habitDates(seed.today).map(async (d) => [d, await hub.day(d)] as const)))
  const history = await hub.durationHistory()
  const names: Names = { rd: world.rd, settings: DEFAULT_SETTINGS, routines: world.routines, requests: world.requests }
  /** The days counted as the card counts them; `change` – another state of what they are read with. */
  const habits = (change: { file?: (d: string, raw: RawRecord) => RawRecord; events?: (d: string, list: Logged[]) => Logged[]; world?: Partial<MorningWorld> } = {}): HabitDay[] => {
    const { file = (_d, raw) => raw, events = (_d, list) => list } = change
    const read = Object.fromEntries(Object.entries(days).map(([d, x]) => [d, { ...x, dayFile: file(d, x.dayFile ?? {}), events: events(d, x.events as Logged[]) as DayData['events'] }]))
    return morningHabits(seed.today, read, { ...world, ...change.world }, seed.at)!
  }
  const fixes = (h: HabitDay[], w: Partial<MorningWorld> = {}): WeekFix[] => morningFixes(seed.today, h, { ...world, ...w }, names, history)!
  return { seed, hub, view, world, names, days, history, habits, fixes }
}
const said = (list: readonly WeekFix[]) =>
  list.map((f) => {
    const c = fixChange(f)
    return `${f.preset ? 'x' : '-'} ${f.text} | ${'words' in c ? c.words : `${c.was} → ${c.to}`}`
  })
/** The row „Strona B” left waiting – the days not closed wait beside it. */
const ofWeek = (m: { write: MorningWrite }) => m.write.waits.filter((x) => x.row === 'sideB')
const of = (h: readonly HabitDay[], block: string) => h.flatMap((d) => d.blocks.filter((b) => b.block === block))

describe('„Co poprawić” z prawdziwych zapisów tygodnia (D1129)', () => {
  it('makieta: „Obiad” 4 z 5 dni około 14:00, „Analiza” trwa 75 min, „Samotny spacer” 0 z 5 – usunięcie niezaznaczone, bez kosztów', async () => {
    const w = await week({})
    const h = w.habits()
    expect(h.map((d) => d.ordinary)).toEqual([true, true, true, true, true, false, false])
    expect(fixesNeedHistory(h, w.world)).toBe(true)
    expect(said(w.fixes(h))).toEqual(['x Obiad: 4 z 5 dni około 14:00 | 13:00 → 14:00', 'x Analiza: zwykle trwa 1 h 15 min | 1 h → 1 h 15 min', '- Samotny spacer: 0 z 5 dni | usuń z szablonu'])
    // The block „po bloku” has no hour of its own to change; a day outside the week (Saturday, Sunday – another template) says nothing of this one.
    expect(of(h, 'kawa').every((b) => b.startMin === null)).toBe(true)
    expect(w.fixes(h).every((f) => ['start', 'length', 'remove'].includes(f.kind))).toBe(true)
  })

  it('pasek liczy to samo: „Zatwierdź” mówi, co zostaje, i ani nie przyjmuje poprawek, ani nie zamyka listy', async () => {
    const w = await week({})
    const m = (await w.hub.morning!.list())!
    expect(m.write.waits).toEqual([{ row: 'sideB', label: '3 poprawki szablonu', why: 'przyjmuje je tylko „Przyjmij zaznaczone”' }])
    expect(morningBarDetail(m.write).whole).toMatch(/^Zapisze: check-in jak zwykle, wczoraj jak zapisano, granica \d\d:\d\d\. Bez odpowiedzi zostaje: 3 poprawki szablonu \(przyjmuje je tylko „Przyjmij zaznaczone”\)$/)
    const before = readFileSync(join(dir, w.seed.template), 'utf8')
    const why: string[] = []
    expect((await w.hub.morning!.approve(m, (x) => why.push(x)))?.text).toMatch(/^Zapisano 2 odpowiedzi/)
    expect(why).toEqual([])
    expect(readFileSync(join(dir, w.seed.template), 'utf8')).toBe(before)
    expect((JSON.parse(readFileSync(join(dir, paths.day(w.seed.today)), 'utf8')) as RawRecord).asked).toBeUndefined()
  })

  it('logu jednego dnia nie da się teraz odczytać: tydzień jest nieznany – „Zatwierdź” listy nie zamyka, a po odczycie wraca cała', async () => {
    // Friday's log of another computer, held by OneDrive for a moment.
    const held = join(dir, paths.log(addDays(MON, 4), 'pca'))
    let locked = true
    const read = nodeFs.read
    vi.spyOn(nodeFs, 'read').mockImplementation((abs) => (locked && abs === held ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : read(abs)))
    const w = await week({}, undefined, 'pcb')
    const days = async () => Object.fromEntries(await Promise.all(habitDates(w.seed.today).map(async (d) => [d, await w.hub.day(d)] as const)))
    expect((await days())[addDays(MON, 4)]).toMatchObject({ complete: false, away: false })
    expect(morningHabits(w.seed.today, await days(), w.world, w.seed.at)).toBeNull()
    const m = (await w.hub.morning!.list())!
    expect(m.write.rows).not.toContain('sideB')
    expect(m.write.waits).toEqual([{ row: 'sideB', label: 'Strona B tygodnia', why: 'poprawki szablonu nie są jeszcze policzone' }])
    expect((await w.hub.morning!.approve(m, () => undefined))?.text).toMatch(/^Zapisano/)
    expect((JSON.parse(readFileSync(join(dir, paths.day(w.seed.today)), 'utf8')) as RawRecord).asked).toBeUndefined()
    locked = false
    expect(said(morningFixes(w.seed.today, morningHabits(w.seed.today, await days(), w.world, w.seed.at), w.world, w.names, await w.hub.durationHistory())!)).toHaveLength(3)
  })

  describe('czegoś, z czego liczy się tydzień, ten komputer nie może teraz odczytać (T6892)', () => {
    const TEMPLATE = paths.record('template', WEEK_TEMPLATE)
    const TRIP = paths.record('allDay', 'wyjazd')
    const held = (rel: string, how: 'read' | 'list' = 'read') => () => {
      let on = true
      const real = nodeFs[how].bind(nodeFs) as (abs: string) => Promise<never>
      vi.spyOn(nodeFs, how as 'read').mockImplementation((abs: string) => (on && abs === join(dir, rel) ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : real(abs)))
      return () => void (on = false)
    }
    /** Not come from OneDrive yet: no file, and nothing says it was removed. */
    const notCome = () => {
      const was = readFileSync(join(dir, TEMPLATE), 'utf8')
      rmSync(join(dir, TEMPLATE))
      return () => writeFileSync(join(dir, TEMPLATE), was)
    }
    /**
     * Monday made by the computer of the week, with an all-day event that makes three days unlike the others (nothing to correct is left), and its bar's list; then this
     * computer opens the folder.
     */
    const other = async (input: () => () => void) => {
      const trip = { ...allDayDraft('wyjazd', addDays(MON, 1), addDays(MON, 3)), title: 'Wyjazd', free: true }
      await seedWeek(dir)
      mkdirSync(dirname(join(dir, TRIP)), { recursive: true })
      writeFileSync(join(dir, TRIP), JSON.stringify(allDayJson(trip)))
      let at = placeLogical(WEEK_TODAY, 7 * 60 + 45)
      const f = await DataFolder.open({ fs: nodeFs, dataDir: dir, stateDir: join(top, 'stan'), computer: 'pca', computerName: 'PC A', appVersion: '1.75.0', clock: { wall: () => at, mono: () => at }, holidays: marketDay, oneDriveRunning: () => true, ritualFrom: MON, gameFrom: MON })
      // The leader makes the day once the folder is settled.
      at += 10 * 60_000
      f.noteInput(at, true)
      await f.check()
      expect(((await f.readDay(WEEK_TODAY)).events as unknown as Logged[]).map((e) => e.k)).toContain('day.create')
      await f.close('quit')
      const a = await week(null)
      const drawn = (await a.hub.morning!.list())!
      expect(drawn.write.rows).toContain('sideB')
      await a.hub.close('quit')
      open.splice(0)
      const free = input()
      return { w: await week(null, undefined, 'pcb'), drawn, free }
    }
    const asked = () => (JSON.parse(readFileSync(join(dir, paths.day(WEEK_TODAY)), 'utf8')) as RawRecord).asked as Record<string, string> | undefined

    it.each([
      ['plik szablonu', held(TEMPLATE), true],
      ['szablon nie przyszedł jeszcze z OneDrive', notCome, false],
      ['lista szablonów', held('templates', 'list'), true],
      ['wydarzenie całodniowe', held(TRIP), false],
      ['lista wydarzeń całodniowych', held('allday', 'list'), false]
    ])('%s: wiersz „Strona B” czeka na pasku, a „Zatwierdź” go nie zamyka – także kliknięte w listę sprzed chwili; po odczycie – jak zwykle', async (_name, input, stops) => {
      const { w, drawn, free } = await other(input)
      const m = (await w.hub.morning!.list())!
      expect(m.write.rows).not.toContain('sideB')
      expect(ofWeek(m)).toEqual([{ row: 'sideB', label: 'Strona B tygodnia', why: 'poprawki szablonu nie są jeszcze policzone' }])
      const why: string[] = []
      const done = await w.hub.morning!.approve(drawn, (x) => why.push(x))
      // No check-in on a day whose own template is held: the whole click is refused.
      if (stops) expect([done, why.length]).toEqual([null, 1])
      else {
        expect(done?.text).toMatch(/^Zapisano \d z \d odpowiedzi – reszta czeka/)
        expect(why).toEqual(['Strona B tygodnia czeka: poprawki szablonu nie są jeszcze policzone.'])
      }
      expect(asked()?.sideB).toBeUndefined()
      free()
      const now = async () => {
        const view = await w.hub.view()
        const world: MorningWorld = { ...parsedView(view), calibration: false }
        const days = Object.fromEntries(await Promise.all(habitDates(WEEK_TODAY).map(async (d) => [d, await w.hub.day(d)] as const)))
        return { view, fixes: morningFixes(WEEK_TODAY, morningHabits(WEEK_TODAY, days, world, Date.now()), world, w.names, w.history) }
      }
      const { view, fixes } = await now()
      expect([view.unread, view.gone, fixes]).toEqual([[], [], []])
    })

    describe('plik uszkodzony na stałe (nie: nieczytelny przez chwilę) – mówi o nim już pasek „Nie mogę teraz odczytać” (`problems`)', () => {
      const broken = (rel: string) => () => {
        const was = existsSync(join(dir, rel)) ? readFileSync(join(dir, rel)) : null
        mkdirSync(dirname(join(dir, rel)), { recursive: true })
        writeFileSync(join(dir, rel), '{ "id": "urw')
        return () => (was ? writeFileSync(join(dir, rel), was) : rmSync(join(dir, rel)))
      }

      it.each([
        ['wydarzenie całodniowe sprzed roku', paths.record('allDay', 'dawne'), 'zapisze'],
        ['rutyna', paths.record('routine', 'dawna'), 'zapisze'],
        ['plik dnia sprzed miesiąca', paths.day(addDays(MON, -30)), 'zapisze'],
        // The day itself is made from the templates: a click on it says which file, the list is counted all the same.
        ['szablon spoza tego tygodnia', paths.record('template', 'dawny'), 'odmówi']
      ])('%s nie dotyczy tego tygodnia: „Co poprawić” policzone, wiersz zamyka się jak zwykle', async (_name, rel, click) => {
        const { w } = await other(broken(rel))
        const m = (await w.hub.morning!.list())!
        expect(m.write.rows).toContain('sideB')
        expect(ofWeek(m)).toEqual([])
        const why: string[] = []
        await w.hub.morning!.approve(m, (x) => why.push(x))
        if (click === 'zapisze') expect([why, asked()?.sideB]).toEqual([[], 'seen'])
        else expect([why.length, why[0], asked()?.sideB]).toEqual([1, expect.stringContaining(rel), undefined])
      })

      it('wydarzenie całodniowe tego tygodnia: jak wszędzie – tak, jakby go nie było; poprawki są na liście', async () => {
        const { w } = await other(broken(TRIP))
        const view = await w.hub.view()
        expect(view.problems.map((p) => p.slice(0, p.indexOf(':')))).toEqual([TRIP])
        expect(ofWeek((await w.hub.morning!.list())!)).toEqual([{ row: 'sideB', label: '3 poprawki szablonu', why: 'przyjmuje je tylko „Przyjmij zaznaczone”' }])
      })

      it('szablon dni tego tygodnia zatrzymuje listę, a `problems` mówi, który plik przywrócić; przywrócony – jak zwykle', async () => {
        await seedWeek(dir)
        const back = broken(TEMPLATE)()
        const w = await week(null, undefined, 'pcb')
        const count = async () => {
          const view = await w.hub.view()
          const world: MorningWorld = { ...parsedView(view), calibration: false }
          const days = Object.fromEntries(await Promise.all(habitDates(WEEK_TODAY).map(async (d) => [d, await w.hub.day(d)] as const)))
          return { problems: view.problems.map((p) => p.slice(0, p.indexOf(':'))), fixes: morningFixes(WEEK_TODAY, morningHabits(WEEK_TODAY, days, world, Date.now()), world, w.names, w.history)?.length ?? null }
        }
        expect(await count()).toEqual({ problems: [TEMPLATE], fixes: null })
        back()
        expect(await count()).toEqual({ problems: [], fixes: 3 })
      })
    })

    it('szablon usunięty (mówi to historia, także innemu komputerowi) – lista bez niego; bez śladu usunięcia – nieznana', async () => {
      await seedWeek(dir)
      const a = await week(null)
      const raw = JSON.parse(readFileSync(join(dir, TEMPLATE), 'utf8')) as RawRecord
      const count = async (w: Awaited<ReturnType<typeof week>>) => {
        const world: MorningWorld = { ...parsedView(await w.hub.view()), calibration: false }
        const days = Object.fromEntries(await Promise.all(habitDates(WEEK_TODAY).map(async (d) => [d, await w.hub.day(d)] as const)))
        return morningFixes(WEEK_TODAY, morningHabits(WEEK_TODAY, days, world, Date.now()), world, w.names, w.history)
      }
      expect(await count(a)).toHaveLength(3)
      expect((await a.hub.edit([recordEdit(a.seed.template, raw, null)!])).map((o) => o.status)).toEqual(['applied'])
      expect(await count(a)).toEqual([])
      await a.hub.close('quit')
      open.splice(0)
      // Another computer reads the same history …
      const b = await week(null, undefined, 'pcb')
      expect(await count(b)).toEqual([])
      await b.hub.close('quit')
      open.splice(0)
      // … a folder without any (restored from a backup) tells nothing.
      rmSync(join(dir, '.history'), { recursive: true })
      const c = await week(null, undefined, 'pcc')
      expect(await count(c)).toBeNull()
    })
  })

  describe('piątek otwarty jeszcze w poniedziałek (T6889)', () => {
    const asked = (w: Awaited<ReturnType<typeof week>>) => (JSON.parse(readFileSync(join(dir, paths.day(w.seed.today)), 'utf8')) as RawRecord).asked as Record<string, string> | undefined
    const FRI = addDays(MON, 4)

    it('dzień, który zamyka to samo „Zatwierdź”, liczy się w liście jak zamknięty: poprawka widoczna przed kliknięciem, wiersz czeka i po kliknięciu dalej stoi', async () => {
      const w = await week(openFriday(true), 'piatek-z-koncem')
      // As the logs have it now: Friday open – two days say nothing of the walk yet.
      expect(of(w.habits(), 'spacer').map((b) => b.used)).toEqual([false, false, null])
      const m = (await w.hub.morning!.list())!
      expect(m.write.closes.map((c) => [c.date, c.how])).toEqual([[FRI, 'asWritten']])
      expect(m.write.rows).not.toContain('sideB')
      expect(ofWeek(m)).toEqual([{ row: 'sideB', label: '1 poprawka szablonu', why: 'przyjmuje ją tylko „Przyjmij zaznaczone”' }])
      const why: string[] = []
      expect((await w.hub.morning!.approve(m, (x) => why.push(x)))?.text).toMatch(/^Zapisano 2 odpowiedzi/)
      expect(why).toEqual([])
      expect(asked(w)?.sideB).toBeUndefined()
      const days = Object.fromEntries(await Promise.all(habitDates(w.seed.today).map(async (d) => [d, await w.hub.day(d)] as const)))
      const after = morningHabits(w.seed.today, days, w.world, w.seed.at)!
      expect(of(after, 'spacer').map((b) => b.used)).toEqual([false, false, false])
      expect(said(w.fixes(after))).toEqual(['- Samotny spacer: 0 z 3 dni | usuń z szablonu'])
      // The very days the list had counted with: nothing of it changed by the click.
      expect(morningHabits(w.seed.today, days, w.world, w.seed.at, { [FRI]: 'free' })).toEqual(after)
    })

    it('piątek bez odpowiedzi albo dni pominięte: wiersz czeka na ten dzień; zamknięty jako „wolne” – bez poprawki, wiersz jak zwykle', async () => {
      const w = await week(openFriday(false), 'piatek-bez-konca')
      for (const skip of [false, true]) {
        const m = (await w.hub.morning!.list(skip))!
        expect(m.write.closes).toEqual([])
        expect(ofWeek(m)).toEqual([{ row: 'sideB', label: 'Strona B tygodnia', why: 'poprawki szablonu nie są jeszcze policzone' }])
        expect(m.write.waits.some((x) => x.row === `day:${FRI}`)).toBe(!skip)
      }
      const count = (how?: 'free' | 'unknown' | 'asWritten', world = w.world) =>
        morningFixes(w.seed.today, morningHabits(w.seed.today, w.days, world, w.seed.at, how ? { [FRI]: how } : {}), world, w.names, w.history)
      expect(count()).toBeNull()
      expect(count('asWritten')?.map((f) => f.kind)).toEqual(['remove'])
      expect(count('free')).toEqual([])
      expect(count('unknown')).toEqual([])
      // No ritual yet on that day: nobody ever closes it here – the row is not held for it.
      expect(count(undefined, { ...w.world, rd: { ...w.world.rd, ritualFrom: addDays(MON, 5) } })).toEqual([])
      expect(count(undefined, { ...w.world, rd: { ...w.world.rd, ritualFrom: null } })).toEqual([])
      // The click itself: the row stays, the rest goes in.
      const m = (await w.hub.morning!.list())!
      expect((await w.hub.morning!.approve(m, () => undefined))?.text).toMatch(/^Zapisano 1 odpowiedź/)
      expect(asked(w)?.sideB).toBeUndefined()
    })
  })

  it('log dnia sprzed sześciu dni dochodzi z innego komputera w tej samej minucie: pasek liczy od nowa (T6888), a kliknięcie w listę sprzed chwili wiersza nie zamyka (T6890)', async () => {
    // Tuesday's log is not here yet.
    const w0 = await seedWeek(dir, walkMissed, 'log-w-drodze')
    const log = dirname(join(dir, paths.log(addDays(w0.week, 1), 'pca')))
    const later = join(top, 'w-drodze')
    cpSync(log, later, { recursive: true })
    rmSync(log, { recursive: true })
    const w = await week(null, undefined, 'pcb')
    const before = (await w.hub.morning!.list())!
    expect(before.write.rows).toContain('sideB')
    expect(before.write.words).toContain('Strona B pominięta')
    cpSync(later, log, { recursive: true })
    const now = (await w.hub.morning!.list())!
    expect(now.write.rows).not.toContain('sideB')
    expect(ofWeek(now)).toEqual([{ row: 'sideB', label: '1 poprawka szablonu', why: 'przyjmuje ją tylko „Przyjmij zaznaczone”' }])
    // The line drawn a moment ago and clicked: what it said of the week is not so any more.
    const why: string[] = []
    const done = await w.hub.morning!.approve(before, (x) => why.push(x))
    expect(done?.text).toMatch(/^Zapisano \d z \d odpowiedzi – reszta czeka/)
    expect(why).toEqual(['Strona B tygodnia czeka: 1 poprawka szablonu.'])
    expect((JSON.parse(readFileSync(join(dir, paths.day(w.seed.today)), 'utf8')) as RawRecord).asked).toBeUndefined()
    expect(await w.hub.morning!.undo(done!, (x) => why.push(x))).toBe('all')
  })

  it('historia, która doszła między liczeniem a kliknięciem, daje długość: wiersz zostaje (T6890)', async () => {
    const w = await week(longAnalysis, 'dlugosc')
    expect(w.fixes(w.habits()).map((f) => f.kind)).toEqual(['length'])
    const none = vi.spyOn(w.hub.service!.folder, 'durationHistory').mockResolvedValue({ ...w.history, byCategory: {} })
    const m = (await w.hub.morning!.list())!
    expect(m.write.rows).toContain('sideB')
    none.mockRestore()
    const why: string[] = []
    await w.hub.morning!.approve(m, (x) => why.push(x))
    expect(why).toEqual(['Strona B tygodnia czeka: 1 poprawka szablonu.'])
    expect((JSON.parse(readFileSync(join(dir, paths.day(w.seed.today)), 'utf8')) as RawRecord).asked).toBeUndefined()
  })

  it('historii 90 dni nie da się odczytać, a tydzień ma długości – lista nieznana, nie lista bez nich; podpowiedź wyłączona – lista bez długości', async () => {
    const w = await week({})
    const h = w.habits()
    const count = (history: typeof w.history | null, world = w.world) => morningFixes(w.seed.today, h, world, w.names, history)
    expect(count(null)).toBeNull()
    // The folder away and nothing of it counted before.
    expect(count({ ...w.history, days: 0, unreadable: 90, missing: 90, byCategory: {} })).toBeNull()
    // Some days not read now but remembered – the history stands.
    expect(count({ ...w.history, days: 0, unreadable: 90, missing: 3 })).toHaveLength(3)
    vi.spyOn(w.hub.service!.folder, 'durationHistory').mockRejectedValue(new Error('EBUSY'))
    expect((await w.hub.morning!.list())!.write.waits.map((x) => x.why)).toEqual(['poprawki szablonu nie są jeszcze policzone'])
    const off = { ...w.world, rd: { ...w.world.rd, general: { ...w.world.rd.general, durationHints: false } } }
    expect(count(null, off)!.map((f) => f.kind)).toEqual(['start', 'remove'])
  })

  it('przegląd kalibracji mówi tę samą długość co lista, a po przyjęciu już jej nie proponuje', async () => {
    const w = await week({ days: WEEK_DAYS.map((d) => ({ ...d, close: 'ritual' })) }, 'rytual')
    const length = w.fixes(w.habits()).find((f) => f.kind === 'length')!
    const review = async () => (await w.hub.calibration()).time.flatMap((p) => p.blocks).filter((b) => b.template === WEEK_TEMPLATE)
    expect(await review()).toEqual([{ template: WEEK_TEMPLATE, block: 'analiza', fromMin: 60, toMin: length.to }])
    const raw = JSON.parse(readFileSync(join(dir, w.seed.template), 'utf8')) as RawRecord
    const r = templateWithFixes(templateFrom(raw)!, [length], fixesFrom(w.seed.today))
    if (typeof r === 'string') throw new Error(r)
    expect((await w.hub.edit([recordEdit(w.seed.template, raw, templateJson(r.template, raw))!])).map((o) => o.status)).toEqual(['applied'])
    expect(await review()).toEqual([])
  })

  it('długość ustawiona w trakcie pomiaru nie wraca w przeglądzie: także po następnej wersji szablonu, zmieniona w „Szablonach” i po cofnięciu – wraca (T6887)', async () => {
    const w = await week({ days: WEEK_DAYS.map((d) => ({ ...d, close: 'ritual' })) }, 'rytual')
    const template = join(dir, w.seed.template)
    const now = () => JSON.parse(readFileSync(template, 'utf8')) as RawRecord
    /** The review's line of „Analiza” (another category of the week, as long as planned, has a line without blocks). */
    const time = async () => (await w.hub.calibration()).time.filter((p) => p.category === 'analiza')
    const review = async () => (await time()).flatMap((p) => p.blocks.map((b) => [b.block, b.fromMin, b.toMin]))
    const save = async (t: Template | string) => {
      if (typeof t === 'string') throw new Error(t)
      expect((await w.hub.edit([recordEdit(w.seed.template, now(), templateJson(t, now()))!])).map((o) => o.status)).toEqual(['applied'])
    }
    const back = async (to: RawRecord) => expect((await w.hub.edit([recordEdit(w.seed.template, now(), to)!])).map((o) => o.status)).toEqual(['applied'])
    const first = now()
    const [asked] = await review()
    expect(asked).toEqual(['analiza', 60, 75])
    /** A change of a block on the page „Szablony”: a version from `from`. */
    const changed = (block: string, patch: object, from: string) => withTemplateVersion(templateFrom(now())!, from, (v) => ({ blocks: v.blocks.map((b) => (b.id === block ? { ...b, ...patch } : b)) }))

    // Accepted in „Co poprawić”, then on Wednesday another hour of „Obiad”: its new version keeps no steps of the lengths gone by.
    const length = w.fixes(w.habits()).find((f) => f.kind === 'length')!
    const r = templateWithFixes(templateFrom(now())!, [length], fixesFrom(w.seed.today))
    if (typeof r === 'string') throw new Error(r)
    await save(r.template)
    vi.setSystemTime(placeLogical(addDays(w.seed.today, 2), 8 * 60))
    await save(changed('obiad', { startMin: 14 * 60 }, addDays(w.seed.today, 2)))
    const lately = templateFrom(now())!.versions.at(-1)!.blocks.find((b) => b.id === 'analiza')!
    expect([lately.durationMin, durationSteps(lately).length]).toEqual([75, 0])
    expect(await time()).toEqual([])

    // The length changed in „Szablony” – a version without any steps; from the next Monday too.
    await back(first)
    expect(await review()).toEqual([asked])
    await save(changed('analiza', { durationMin: 90 }, addDays(w.seed.today, 1)))
    expect(await time()).toEqual([])
    await back(first)
    await save(changed('analiza', { durationMin: 90 }, addDays(w.seed.today, 7)))
    expect(await time()).toEqual([])
    // Another field of it changed there: the length is as measured.
    await back(first)
    await save(changed('analiza', { note: 'notatka' }, addDays(w.seed.today, 1)))
    expect(await review()).toEqual([asked])

    // Approved in this review (a version from today): opened again, it says so and asks no more.
    await back(first)
    await save(changed('analiza', { durationMin: 75 }, addDays(w.seed.today, 2)))
    const rd = JSON.parse(readFileSync(join(dir, paths.settings), 'utf8')) as RawRecord
    await w.hub.edit([recordEdit(paths.settings, rd, { ...rd, calibrationReview: { deferrals: 0, reviewed: null, applied: [proposalKey('time', 'analiza')] } })!])
    expect((await time()).map((p) => [p.category, p.blocks])).toEqual([['analiza', []]])
  })

  it('blok zapisany na stałe w trakcie pomiaru, potem zmieniona jego długość: przegląd nie wydłuża go drugi raz (T6898)', async () => {
    const w = await week({ days: WEEK_DAYS.map((d) => ({ ...d, close: 'ritual' })) }, 'rytual')
    const template = join(dir, w.seed.template)
    const now = () => JSON.parse(readFileSync(template, 'utf8')) as RawRecord
    /** The review opened at 8:00 of `date` (the folder's clock does not jump by days). */
    const review = async (date: string) => (await w.hub.service!.folder.calibration(placeLogical(date, 8 * 60))).time.filter((p) => p.category === 'analiza').flatMap((p) => p.blocks.map((b) => [b.block, b.fromMin, b.toMin]))
    const save = async (change: { template: Template } | string) => {
      if (typeof change === 'string') throw new Error(change)
      expect((await w.hub.edit([recordEdit(w.seed.template, now(), templateJson(change.template, now()))!])).map((o) => o.status)).toEqual(['applied'])
    }
    // „Zapisz blok na stałe w szablonie” of today's block: into the version in force, from that day on.
    const mine = planBlock({ id: 'nowy', name: 'Druga analiza', categoryId: 'analiza', startMin: 15 * 60, durationMin: 45, origin: 'user' })
    const from = addDays(w.seed.today, 1)
    await save(templateWithAdded(templateFrom(now())!, mine, [mine], { date: w.seed.today, delta: 0, holidays: [] }))
    const own = templateFrom(now())!.versions[0]!.blocks.find((b) => b.since === from)!
    expect(await review(from)).toEqual([['analiza', 60, 75], [own.id, 45, 55]])
    // Three days later „Na stałe” – 55 min.
    await save(templateWithDuration(templateFrom(now())!, { date: addDays(from, 3), blockId: own.id, today: addDays(from, 3) }, 55))
    expect(durationSteps(templateFrom(now())!.versions[0]!.blocks.find((b) => b.id === own.id)!)).toEqual([{ until: addDays(from, 3), durationMin: 45 }])
    expect(await review(addDays(from, 3))).toEqual([['analiza', 60, 75]])
  })

  it('co poszło samo według planu nie jest dowodem; godzina, na którą blok przesunięto, i blok, który się odbył – są', async () => {
    const H = 60
    const LUNCH = 14 * H
    const plan = (day: string, id: string) => templateBlockId(day, WEEK_TEMPLATE, id)
    const blocks = WEEK_BLOCKS().filter((b) => b.id !== 'kawa').map((b) => (b.id === 'analiza' ? { ...b, autoStart: true, fixed: true } : b.id === 'obiad' ? { ...b, autoStart: true } : b))
    // „Analiza” (fixed) begins by itself at 9:00 and is ended by a click at 9:40; „Obiad” put at 14:00 begins there by itself; „Spacer” – „odbył się” pressed at 18:30.
    const day = (move: boolean, type?: string): WeekDayPlan => ({
      ...(move ? { move: { obiad: LUNCH } } : {}),
      more: async (f, date, at) => {
        for (const [min, a] of [[9 * H, null], [9 * H + 10, null], [9 * H + 40, { a: 'finish', block: plan(date, 'analiza') }], [move ? LUNCH : 13 * H, null], [(move ? LUNCH : 13 * H) + 10, null], [(move ? LUNCH : 13 * H) + 25, { a: 'finish', block: plan(date, 'obiad') }]] as const) {
          at(min)
          f.noteInput(placeLogical(date, min), true)
          await f.check()
          if (a) expect((await f.timerClick({ ...a })).ok).toBe(true)
        }
        at(18 * H + 30)
        await f.check()
        expect((await f.confirmPast(date, [plan(date, 'spacer')])).ok).toBe(true)
        if (!type) return
        // The day's type changed in the evening – the event of its dialog (`applyTypeChange`).
        await f.userEvents([{ k: 'day.snapshot', day: date, at: Date.now(), dayType: type, reason: 'type', max: placeLogical(date, 21 * H), minRegen: null }])
      }
    })
    const w = await week({ blocks, days: [day(true), day(true), day(true), day(false, 'regeneracyjny'), day(false)] }, 'wedlug-planu')
    const h = w.habits().filter((d) => d.ordinary)
    expect(h.map((d) => d.date)).toEqual([0, 1, 2, 4].map((i) => addDays(MON, i)))
    // The hint itself counts them („zwykle trwa 40 min” – its own rule), the week does not: no length here.
    expect(durationHint(w.history.byCategory.analiza, 60, DEFAULT_RULES)?.minutes).toBe(40)
    expect(of(h, 'analiza').map((b) => [b.at, b.minutes, b.used])).toEqual(Array(4).fill([null, null, true]))
    expect(of(h, 'spacer').map((b) => [b.at, b.minutes, b.used])).toEqual(Array(4).fill([null, null, true]))
    expect(of(h, 'obiad').map((b) => b.at)).toEqual([LUNCH, LUNCH, LUNCH, null])
    expect(said(w.fixes(w.habits()))).toEqual(['x Obiad: 3 z 4 dni około 14:00 | 13:00 → 14:00'])
  })

  it('dzień niezwykły nie udaje nawyku: wolne, zmiana typu, gorszy dzień, „Wstałem teraz”, własna pobudka, święto, wyjazd', async () => {
    const free: WeekDayPlan[] = WEEK_DAYS.map((d, i) => (i === 3 ? { ...d, close: 'free' } : d))
    const w = await week({ days: free }, 'jeden-wolny')
    // Thursday closed as „wolne” in its evening: three days with the lunch about 14:00 are left of four.
    const h = w.habits()
    expect(h.map((d) => d.ordinary)).toEqual([true, true, true, false, true, false, false])
    expect(said(w.fixes(h))).toEqual(['x Obiad: 3 z 4 dni około 14:00 | 13:00 → 14:00', 'x Analiza: zwykle trwa 1 h 15 min | 1 h → 1 h 15 min', '- Samotny spacer: 0 z 4 dni | usuń z szablonu'])
    // A day neither closed nor frozen: what did not happen on it is not known; what did, is.
    const openDay = w.habits({ events: (d, list) => (d === MON ? list.filter((e) => e.k !== 'ritual.close' && e.k !== 'day.freeze') : list) })
    expect(of(openDay, 'spacer').map((b) => b.used)).toEqual([null, false, false, false, false])
    expect(of(openDay, 'obiad')[0]!.at).toBe(14 * 60)
    // Nothing of the day recorded by you: a day closed so says nothing of the blocks missing in it.
    const empty = w.habits({ events: (_d, list) => list.filter((e) => !e.k.startsWith('block.')) })
    expect(empty.flatMap((d) => d.blocks).every((b) => b.used === null && b.at === null && b.minutes === null)).toBe(true)
    expect(said(w.fixes(empty))).toEqual([])
    const only = (d: string) => (raw: RawRecord, more: RawRecord) => ({ ...raw, ...(d === MON ? more : {}) })
    const without = (more: RawRecord) => w.habits({ file: (d, raw) => only(d)(raw, more) })[0]!.ordinary
    expect(without({})).toBe(true)
    expect(without({ asked: { lateWake: 'yes' } })).toBe(false)
    expect(without({ asked: { lateWake: 'now' } })).toBe(false)
    expect(without({ asked: { lateWake: 'no' } })).toBe(true)
    expect(without({ wakeMin: 8 * 60 })).toBe(false)
    expect(without({ worseDay: { at: placeLogical(MON, 600), earlierMin: 60 } })).toBe(false)
    // Taken back – a day as the others.
    expect(without({ worseDay: { at: placeLogical(MON, 600), earlierMin: 60, undoneAt: placeLogical(MON, 610) } })).toBe(true)
    const trip = { ...allDayDraft('wyjazd', addDays(MON, 1), addDays(MON, 2)), title: 'Wyjazd', free: true }
    expect(w.habits({ world: { allDay: [trip] } }).map((d) => d.ordinary)).toEqual([true, false, false, false, true, false, false])
    expect(w.habits({ world: { allDay: [{ ...trip, free: false }] } }).map((d) => d.ordinary)).toEqual([true, true, true, false, true, false, false])
    // Two ordinary days with the lunch at 14:00 are too few.
    expect(said(w.fixes(w.habits({ world: { allDay: [trip] } })))).toEqual([])
  })
})
