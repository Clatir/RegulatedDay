/**
 * SNT1 część A w folderze danych (D417, D418): „3 dni” i „Agenda” (`daysView` – dni w podanej kolejności, każdy jak w
 * tygodniu, z krzywą energii kolumny i budżetem), miesiąc „Kalendarza” (`monthView` – wszystkie bloki dnia po godzinie i obciążenie każdego dnia, D429),
 * moduł energii z rd.json (wyłączony – bez krzywej; zmiana liczy dni od nowa), sprawdzanie wejścia w DataHub.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { blockJson } from '@shared/data/dayEdits'
import { recordEdit } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { moveBetweenDays } from '@shared/engine/planEdit'
import { threeDays } from '@shared/engine/week'
import { planBlock } from '@shared/model/plan'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { DataHub } from '../../src/main/data/hub'
import { nodeFs } from '../../src/main/data/fsio'
import { inProcess } from '../../src/main/worker/host'

const TUE = '2026-11-03'
const WED = '2026-11-04'
const THU = '2026-11-05'
let root: string
let dataDir: string
const day = (date: string, blocks: Array<Record<string, unknown>>) => writeFileSync(join(dataDir, paths.day(date)), JSON.stringify({ schema: 1, date, blocks }))
const rd = (v: Record<string, unknown>) => writeFileSync(join(dataDir, paths.settings), JSON.stringify({ schema: 1, ...v }))
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-multiday-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  rd({})
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

async function make() {
  const clock = { now: placeLogical(WED, 12 * 60) }
  const runs: string[] = []
  /** Each count of a day: its date and the module its curve was asked with (null – none). */
  const asked: Array<[string, boolean | null]> = []
  /** Each count of a day: its date and whether it was asked with the cost on the tiles (T2608). */
  const costs: Array<[string, boolean]> = []
  /** Each count of a day: its date and whether its curve assumes the plan's blocks not begun (D641 – today's strip). */
  const plans: Array<[string, boolean]> = []
  const run = (t: Parameters<typeof inProcess.run>[0]) => {
    runs.push(t.kind === 'horizon' ? `${t.kind}:${t.ctx.date}` : t.kind)
    if (t.kind === 'horizon') asked.push([t.ctx.date, t.curve === true ? (t.moduleOn !== false) : null])
    if (t.kind === 'horizon') costs.push([t.ctx.date, t.costs ?? t.curve === true])
    if (t.kind === 'horizon') plans.push([t.ctx.date, t.assumePlan === true])
    return inProcess.run(t)
  }
  const folder = await DataFolder.open({
    fs: nodeFs,
    dataDir,
    stateDir: join(root, 'state'),
    computer: 'pca',
    computerName: 'PC A',
    appVersion: '1.2.0',
    clock: { wall: () => clock.now, mono: () => clock.now },
    holidays: marketDay,
    oneDriveRunning: () => true,
    worker: { run: run as never },
    log: () => undefined
  })
  return { folder, runs, asked, costs, plans, clock }
}

describe('„3 dni” i „Agenda” w folderze danych', () => {
  it('dni w podanej kolejności (także przez granicę tygodnia), każdy liczony raz; przyszły – krzywa od przyjętego check-inu', async () => {
    day(THU, [{ id: 'a', categoryId: 'inne', startMin: 11 * 60, durationMin: 120, fixed: false, origin: 'user' }])
    const { folder, runs } = await make()
    const v = await folder.daysView(threeDays(WED))
    expect(v.today).toBe(WED)
    expect(v.days.map((d) => [d.date, d.when, d.read])).toEqual([
      [TUE, 'past', 'full'],
      [WED, 'today', 'full'],
      [THU, 'future', 'full']
    ])
    const thu = v.days[2]!
    expect(thu.blocks.find((b) => b.id === 'a')).toMatchObject({ movable: true, startMin: 11 * 60, endMin: 13 * 60 })
    expect(thu.energy).toMatchObject({ assumed: true })
    expect(thu.energy!.samples[0]).toEqual({ at: 240, head: 100, emotions: 100, senses: 100, body: 100 })
    // No check-in today: from the assumed check-in, as „Dziś” shows it (T2430).
    expect(v.days[1]!.energy).toMatchObject({ assumed: true })
    expect(thu.budget!.limitMin).toBe(DEFAULT_SETTINGS.dayTypes.zwykly.budgetMin)
    // Asked again without a change: from memory.
    const before = runs.length
    await folder.daysView(threeDays(WED))
    expect(runs.slice(before).filter((r) => r.startsWith('horizon:') && r !== `horizon:${WED}`)).toEqual([])
    // Monday and Sunday on both sides of a week's border.
    expect((await folder.daysView(threeDays('2026-11-09'))).days.map((d) => d.date)).toEqual(['2026-11-08', '2026-11-09', '2026-11-10'])
  })

  it('moduł energii wyłączony w rd.json – bez krzywej; włączony z powrotem – dzień liczony od nowa', async () => {
    rd({ general: { modules: { energy: false } } })
    const { folder } = await make()
    expect((await folder.daysView([THU])).days[0]!.energy).toBeNull()
    rd({ general: { modules: { energy: true } } })
    expect((await folder.daysView([THU])).days[0]!.energy).toMatchObject({ assumed: true })
  })

  it('po przeniesieniu bloku (zapis pliku dnia) krzywa dnia liczy się od nowa', async () => {
    // A Saturday: no sessions of the layer the forecast would put the block after.
    const SAT = '2026-11-07'
    day(SAT, [{ id: 'a', categoryId: 'analiza', startMin: 9 * 60, durationMin: 180, fixed: false, origin: 'user' }])
    const { folder } = await make()
    const was = (await folder.daysView([SAT])).days[0]!
    await folder.edit([{ rel: paths.day(SAT), edits: [{ path: ['blocks', '#a', 'startMin'], base: 9 * 60, value: 16 * 60 }] }])
    const now = (await folder.daysView([SAT])).days[0]!
    expect(now.blocks.find((b) => b.id === 'a')!.startMin).toBe(16 * 60)
    const at = (d: typeof was, min: number) => d.energy!.samples.find((s) => s.at === min)!.head
    // The analysis 09:00–12:00 no more: at 12:30 the head is higher, at 19:30 (after it) lower than at 15:30.
    expect(at(now, 12 * 60 + 30)).toBeGreaterThan(at(was, 12 * 60 + 30))
    expect(at(now, 19 * 60 + 30)).toBeLessThan(at(now, 15 * 60 + 30))
  })
})

describe('krzywa energii w folderze danych – moduł dnia i kto ją liczy (T914, T950, T954)', () => {
  it('dzień miniony: moduł z tamtego dnia (wyłączony dopiero dziś – krzywa jest), nie dzisiejsze ustawienie', async () => {
    rd({ general: { modules: { energy: false } } })
    const { folder } = await make()
    // Tuesday: you used it and gave a check-in; today at 08:00 the module went off (its state before: on).
    folder.append({ day: TUE, dom: 'meta', k: 'presence.first', at: placeLogical(TUE, 7 * 60) })
    folder.append({ day: TUE, dom: 'energy', k: 'energy.checkin', at: placeLogical(TUE, 7 * 60 + 30), answers: { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] } })
    folder.append({ day: WED, dom: 'energy', k: 'energy.module', at: placeLogical(WED, 8 * 60), on: false, was: true })
    const v = await folder.daysView([TUE, THU])
    expect(v.days[0]!.energy).not.toBeNull()
    // A day to come – as the settings have it now (off).
    expect(v.days[1]!.energy).toBeNull()
  })

  it('miesiąc liczy krzywą każdego dnia bez kosztów kafelków (N21, T2601, T2608); „3 dni” po nim liczy dzień od nowa z kosztami, potem miesiąc i cele – z pamięci', async () => {
    day(THU, [{ id: 'a', categoryId: 'inne', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user' }])
    const { folder, asked, costs } = await make()
    const memo = (folder as unknown as { horizonMemo: Map<string, { day: { blocks: Array<{ id: string; cost?: unknown }> } }> }).horizonMemo
    await folder.monthView('2026-11')
    expect(asked.length).toBe(30)
    expect(asked.every(([, e]) => e === true)).toBe(true)
    expect(costs.every(([, c]) => c === false)).toBe(true)
    expect(memo.get(THU)!.day.blocks.find((b) => b.id === 'a')!.cost).toBeUndefined()
    asked.length = 0
    costs.length = 0
    // A count without the tiles' costs never serves „3 dni” (its tiles show them): THU again, with them.
    const v = await folder.daysView([THU])
    expect(asked).toEqual([[THU, true]])
    expect(costs).toEqual([[THU, true]])
    expect(v.days[0]!.blocks.find((b) => b.id === 'a')!.cost).toBeDefined()
    expect(v.days[0]!.energy).toMatchObject({ assumed: true })
    asked.length = 0
    // …and one with them serves the month and the goals; „3 dni” again – from memory too.
    expect((await folder.monthView('2026-11')).days.find((d) => d.date === THU)!.energy).toMatchObject({ assumed: true })
    await folder.goalsView('2026-11')
    await folder.daysView([THU])
    expect(asked).toEqual([])
    // The goals alone (no curve): a day the month never counted is counted without one.
    await folder.goalsView('2026-10')
    expect(asked.length).toBe(31)
    expect(asked.every(([, e]) => e === null)).toBe(true)
  })

  it('dziś (D641): „3 dni” liczy pasek z zakładanymi blokami planu, miesiąc – kropkę z faktów; liczenie jednego nie służy drugiemu', async () => {
    day(WED, [{ id: 'm', categoryId: 'inne', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user' }])
    const { folder, plans } = await make()
    folder.append({ day: WED, dom: 'energy', k: 'energy.checkin', at: placeLogical(WED, 7 * 60 + 30), answers: { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] } })
    const v = await folder.daysView([WED])
    expect(plans).toEqual([[WED, true]])
    expect(v.days[0]!.energy!.supposed?.length).toBeGreaterThan(0)
    expect(v.days[0]!.energy!.runs!.find((r) => r.id === 'm')).toMatchObject({ startMin: 9 * 60, endMin: 10 * 60, supposed: true })
    // D642: its tile at its plan's place.
    expect(v.days[0]!.blocks.find((b) => b.id === 'm')).toMatchObject({ startMin: 9 * 60, endMin: 10 * 60 })
    plans.length = 0
    await folder.monthView('2026-11')
    expect(plans).toContainEqual([WED, false])
    expect(plans.every(([, p]) => !p)).toBe(true)
    plans.length = 0
    // The month's count never serves „3 dni” – nor the other way round; both stay remembered (a place each): „3 dni” again – from memory.
    await folder.daysView([WED])
    expect(plans).toEqual([])
    await folder.monthView('2026-11')
    expect(plans).toEqual([])
    // „Agenda” (no curve) takes the count of the strip – with every tile where the forecast puts it (D642): m at noon, not assumed.
    const agenda = await folder.daysView([WED], undefined, false)
    expect(plans).toEqual([])
    const m = agenda.days[0]!.blocks.find((b) => b.id === 'm')!
    expect(m).toMatchObject({ startMin: 12 * 60, endMin: 13 * 60 })
    expect(m.supposed).toBeUndefined()
    expect(m.forecastAt).toBeUndefined()
  })

  it('dziś (D642): „Agenda” zaraz po „3 dni” bierze ich liczenie – z każdym kafelkiem tam, gdzie go stawia prognoza', async () => {
    day(WED, [{ id: 'm', categoryId: 'inne', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user' }])
    const { folder, plans } = await make()
    folder.append({ day: WED, dom: 'energy', k: 'energy.checkin', at: placeLogical(WED, 7 * 60 + 30), answers: { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] } })
    expect((await folder.daysView([WED])).days[0]!.blocks.find((b) => b.id === 'm')).toMatchObject({ startMin: 9 * 60, supposed: true })
    plans.length = 0
    const agenda = await folder.daysView([WED], undefined, false)
    expect(plans).toEqual([])
    const m = agenda.days[0]!.blocks.find((b) => b.id === 'm')!
    expect(m).toMatchObject({ startMin: 12 * 60, endMin: 13 * 60 })
    expect(m.supposed).toBeUndefined()
  })

  it('dzień przyszły (D647, D652): „3 dni” i miesiąc – jedno liczenie (bloki w tle są w energii dnia), pasek liczy blok w tle', async () => {
    day(THU, [{ id: 'g', categoryId: 'regeneracja', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user', background: true }])
    const { folder, plans } = await make()
    const v = await folder.daysView([THU])
    expect(plans).toEqual([[THU, false]])
    expect(v.days[0]!.energy!.runs!.find((r) => r.id === 'g')).toMatchObject({ startMin: 10 * 60, endMin: 11 * 60 })
    plans.length = 0
    await folder.monthView('2026-11')
    expect(plans.some(([d]) => d === THU)).toBe(false)
  })

  it('„Agenda” bez krzywych (T954): dni liczone bez nich; przez DataHub – opcja `energy: false`', async () => {
    const { folder, asked } = await make()
    const v = await folder.daysView([THU], undefined, false)
    expect(asked).toEqual([[THU, null]])
    expect(v.days[0]!.energy).toBeNull()
  })

  it('kolumny minione nie czytają logów innych dni; nieczytelny log dziś nie gasi ich krzywych (T950)', async () => {
    const { folder } = await make()
    folder.append({ day: TUE, dom: 'meta', k: 'presence.first', at: placeLogical(TUE, 7 * 60) })
    folder.append({ day: TUE, dom: 'energy', k: 'energy.checkin', at: placeLogical(TUE, 7 * 60 + 30), answers: { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] } })
    const log = (folder as unknown as { log: { readDay: (d: string) => Promise<unknown> } }).log
    const read = log.readDay.bind(log)
    const reads: string[] = []
    log.readDay = async (d: string) => {
      reads.push(d)
      // Today's log not readable now (OneDrive still bringing it).
      if (d === WED) throw new Error('nieczytelny')
      return read(d)
    }
    const v = await folder.daysView([TUE])
    expect(v.days[0]!.energy).not.toBeNull()
    expect([...new Set(reads)]).toEqual([TUE])
  })
})

describe('miesiąc „Kalendarza” w folderze danych (D418, D429)', () => {
  it('każdy dzień miesiąca: wszystkie bloki dnia po godzinie (sesje z flagą) i obciążenie pracy wobec budżetu', async () => {
    day(THU, [
      { id: 'meet', categoryId: 'inne', startMin: 18 * 60, durationMin: 60, fixed: true, origin: 'user' },
      { id: 'flex', categoryId: 'inne', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user' }
    ])
    day('2026-11-06', [{ id: 'long', categoryId: 'inne', startMin: 18 * 60, durationMin: 600, fixed: false, origin: 'user' }])
    const { folder } = await make()
    const m = await folder.monthView('2026-11')
    expect(m).toMatchObject({ month: '2026-11', today: WED })
    expect(m.days).toHaveLength(30)
    expect(m.days[0]!.date).toBe('2026-11-01')
    const thu = m.days.find((d) => d.date === THU)!
    // Every block of the day by the hour (D429); the sessions of the layer (London, NY) are in it, flagged – they get no bar (T905, T1013).
    expect(thu.blocks.filter((b) => b.fixed && !b.session).map((b) => b.id)).toEqual(['meet'])
    expect(thu.blocks.find((b) => b.id === 'flex')).toMatchObject({ fixed: false, session: false, startMin: 11 * 60 })
    expect(thu.blocks.some((b) => b.session)).toBe(true)
    expect(thu.load).not.toBeNull()
    expect(m.days.find((d) => d.date === '2026-11-06')!.load).toBe('high')
  })
})

describe('kropka energii w miesiącu (N21, D595, T2600–T2602)', () => {
  const MON = '2026-11-02'
  const checkin = (folder: DataFolder, date: string, head: [0 | 1 | 2, 0 | 1 | 2] = [0, 0]) =>
    folder.append({ day: date, dom: 'energy', k: 'energy.checkin', at: placeLogical(date, 7 * 60 + 30), answers: { head, emotions: [0, 0], senses: [0, 0], body: [0, 0] } })

  it('dzień przyszły z długą analizą schodzi pod rezerwę – „poniżej”, z przyjętego check-inu; dziś bez check-inu – przyjęte', async () => {
    day(THU, [{ id: 'a', categoryId: 'analiza', startMin: 7 * 60, durationMin: 720, fixed: false, origin: 'user', costs: { head: 100, emotions: 0, senses: 0, body: 0 } }])
    const { folder } = await make()
    const m = await folder.monthView('2026-11')
    const thu = m.days.find((d) => d.date === THU)!
    expect(thu.energy).toMatchObject({ pool: 'head', state: 'low', reserve: DEFAULT_SETTINGS.reserve, assumed: true })
    expect(thu.energy!.value).toBeLessThan(DEFAULT_SETTINGS.reserve)
    // Only the summary goes to the month, never the curve (T2601).
    expect(Object.keys(thu.energy!).sort()).toEqual(['assumed', 'pool', 'reserve', 'state', 'value'])
    expect(m.days.find((d) => d.date === WED)!.energy).toMatchObject({ assumed: true })
    // Another day to come without such a block stays high.
    expect(m.days.find((d) => d.date === '2026-11-20')!.energy).toMatchObject({ state: 'ok', assumed: true })
  })

  it('dzień miniony: bez check-inu – brak kropki; z check-inem – z logu (nie przyjęte); bez zdarzeń – brak', async () => {
    const { folder } = await make()
    folder.append({ day: MON, dom: 'meta', k: 'presence.first', at: placeLogical(MON, 7 * 60) })
    folder.append({ day: TUE, dom: 'meta', k: 'presence.first', at: placeLogical(TUE, 7 * 60) })
    checkin(folder, TUE, [2, 2])
    const m = await folder.monthView('2026-11')
    expect(m.days.find((d) => d.date === MON)!.energy).toBeNull()
    expect(m.days.find((d) => d.date === TUE)!.energy).toMatchObject({ pool: 'head', assumed: false })
    expect(m.days.find((d) => d.date === TUE)!.energy!.value).toBeLessThanOrEqual(25)
    expect(m.days.find((d) => d.date === '2026-11-01')!.energy).toBeNull()
  })

  it('moduł energii wyłączony teraz: dziś i dni przyszłe bez kropki, dzień miniony – jak tamtego dnia (T950)', async () => {
    const { folder } = await make()
    folder.append({ day: TUE, dom: 'meta', k: 'presence.first', at: placeLogical(TUE, 7 * 60) })
    checkin(folder, TUE)
    expect((await folder.monthView('2026-11')).days.find((d) => d.date === THU)!.energy).not.toBeNull()
    rd({ general: { modules: { energy: false } } })
    const m = await folder.monthView('2026-11')
    expect(m.days.filter((d) => d.date >= WED).every((d) => d.energy === null)).toBe(true)
    expect(m.days.find((d) => d.date === TUE)!.energy).toMatchObject({ assumed: false })
  })
})

describe('przeniesienie na prawdziwej kolejce – właściciel w konflikcie nie kładzie niczego (T960)', () => {
  it('cel z polem spornym: bloku w celu nie ma, źródło czeka; „ich” – blok tylko w swoim dniu', async () => {
    const x = planBlock({ id: 'x', categoryId: 'inne', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user' })
    const fromFile = { schema: 1, date: THU, blocks: [blockJson(x)] }
    // The block once came to Thursday from Friday (Friday notes it): the move back takes that note off Friday.
    const FRI = '2026-11-06'
    const toFile = { schema: 1, date: FRI, movedTo: { x: THU } }
    day(THU, fromFile.blocks)
    writeFileSync(join(dataDir, paths.day(FRI)), JSON.stringify(toFile))
    const two = moveBetweenDays(fromFile, toFile, x, [x], THU, FRI, true, { startMin: 12 * 60 })
    const owner = recordEdit(paths.day(FRI), toFile, two.target)!
    const leave = { ...recordEdit(paths.day(THU), fromFile, two.source)!, after: [0] }
    // Meanwhile another computer noted another move of it on Friday: the owner's note meets that change.
    writeFileSync(join(dataDir, paths.day(FRI)), JSON.stringify({ ...toFile, movedTo: { x: '2026-11-20' } }))
    const { folder } = await make()
    const out = await folder.edit([owner, leave])
    expect(out.map((o) => o.status)).toEqual(['conflict', 'waiting'])
    const file = (d: string) => JSON.parse(readFileSync(join(dataDir, paths.day(d)), 'utf8')) as { blocks?: Array<{ id: string }>; movedTo?: Record<string, string> }
    // Nothing of the owner written: the block is not on Friday while the question waits.
    expect(file(FRI).blocks ?? []).toEqual([])
    expect(file(THU).blocks!.map((b) => b.id)).toEqual(['x'])
    // Nor shown so to the window (T967): a move asked again sees the block on its own day, never as already on Friday.
    expect(((await folder.recordView(paths.day(FRI))) as { blocks?: unknown[] } | undefined)?.blocks ?? []).toEqual([])
    expect(((await folder.recordView(paths.day(THU))) as { blocks?: Array<{ id: string }> }).blocks!.map((b) => b.id)).toEqual(['x'])
    // „Theirs”: both entries go – the block on its own day only.
    expect(await folder.queue.resolve(out[0]!.id, 'theirs')).toBe(true)
    await folder.edit([])
    expect(file(FRI).blocks ?? []).toEqual([])
    expect(file(THU).blocks!.map((b) => b.id)).toEqual(['x'])
    expect(file(THU).movedTo ?? {}).toEqual({})
  })

  it('wpis bez zależnych dalej kładzie pola niesporne (pytanie tylko o resztę) – jak dotąd', async () => {
    writeFileSync(join(dataDir, paths.day(THU)), JSON.stringify({ schema: 1, date: THU, wakeMin: 400, dayType: 'zwykly' }))
    const { folder } = await make()
    const out = await folder.edit([{ rel: paths.day(THU), edits: [{ path: ['wakeMin'], base: 300, value: 420 }, { path: ['dayType'], base: 'zwykly', value: 'wolne' }] }])
    expect(out.map((o) => o.status)).toEqual(['conflict'])
    expect(JSON.parse(readFileSync(join(dataDir, paths.day(THU)), 'utf8'))).toMatchObject({ wakeMin: 400, dayType: 'wolne' })
  })
})

describe('okno – „3 dni”, „Agenda” i miesiąc przez DataHub', () => {
  it('daty sprawdzone: lista 1–14 dat bez powtórzeń; miesiąc RRRR-MM', async () => {
    const dir = join(root, 'hub')
    await DataHub.createFirst(dir, [{ rel: 'rd.json', value: { schema: 1 } }], 'pca', 0)
    const hub = new DataHub({
      userData: join(root, 'appdata'),
      computer: () => 'pca',
      computerName: 'PC A',
      appVersion: '1.2.0',
      runId: 'run-multiday',
      holidays: marketDay,
      idleSeconds: () => 0,
      log: () => undefined,
      writeGuardPlan: false,
      extraBackupDir: () => null,
      previousVersion: () => null,
      onChange: () => undefined
    })
    try {
      expect(await hub.open(dir)).toBe(true)
      for (const bad of [null, '2026-11-04', [], ['2026-02-30'], [WED, WED], Array.from({ length: 15 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`)]) await expect(hub.daysView(bad)).rejects.toThrow('dni widoku')
      expect((await hub.daysView([THU, WED])).days.map((d) => d.date)).toEqual([THU, WED])
      // Without the curves only when asked so in so many words (T954) – a day to come of the hub's real clock.
      expect((await hub.daysView(['2099-01-05'], { energy: false })).days[0]!.energy).toBeNull()
      expect((await hub.daysView(['2099-01-05'], { energy: 'nie' })).days[0]!.energy).not.toBeNull()
      for (const bad of ['2026-13', '2026-1', 202611, null]) await expect(hub.monthView(bad)).rejects.toThrow('miesiąc kalendarza')
      expect((await hub.monthView('2026-02')).days).toHaveLength(28)
    } finally {
      await hub.close('quit')
    }
  })
})
