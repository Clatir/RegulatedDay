/**
 * „Na stałe w szablonie” (D1119) na prawdziwym folderze danych, przez zapis okna (`features/plan/permanent.ts`): godzina, nowy i odwołany blok w szablonie od
 * daty, dymek ze słowami i „Cofnij” dopiero po zapisie; „Cofnij” oddaje całość (szablon, dzień, załącznik) także po późniejszej zmianie innego bloku; zapis
 * spotkany ze zmianą z innego komputera nie zostawia dnia bez bloku; ta sama zmiana na drugim komputerze – bez pytania. „Dziś” jest założone przez
 * prowadzącego (`day.create` w logu, jak po 4:00), dni następne powstają z szablonu. Zegar stoi zawsze na tym samym dniu (przed tygodniem, w którym sesje USA
 * zaczynają się godzinę wcześniej, i zmianą czasu), więc każdy przebieg jest taki sam; `RD_PROBE_SEEDS=<ile>` – prawdziwa data i tyle ziaren próby losowej.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { EditEntry, EditOutcome, RawRecord, RdApi } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { createDay, templateBlockId } from '@shared/engine/createDay'
import { groupOf, plannedStart } from '@shared/engine/parallel'
import { copiedTemplate } from '@shared/engine/planEdit'
import { horizonDay } from '@shared/engine/week'
import { plDayMonth } from '@shared/format'
import { attachmentJson, attachmentRel } from '@shared/model/attachment'
import { templateJson } from '@shared/model/defaults'
import { dayFileFrom, PLAN_MAX, templateBlocksOn, type PlanBlock, type Template } from '@shared/model/plan'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { shiftDate } from '@shared/shiftDate'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import type { DayContext, DayState } from '@shared/engine/day'
import { parkedItems } from '@shared/engine/parked'
import { DataHub } from '../../src/main/data/hub'
import { probe, type ProbeCount } from './permanentProbe'

/** The seeds of the probe asked for (with the real date); 0 – the test's own. */
const SEEDS = Number(process.env.RD_PROBE_SEEDS ?? 0)
// The clock of the app's test runs (ZT1), before anything reads it: Wednesday 21.10.2026, 10:00.
if (!SEEDS) shiftDate(Date.parse('2026-10-21T10:00:00+02:00') - Date.now())

// The window's modules (typed by the web project, not this one – loaded by path, with the few types used here).
const load = <T,>(rel: string): Promise<T> => import(/* @vite-ignore */ rel) as Promise<T>
interface Toast {
  text: string
  kind?: string
  action?: { label: string; run: () => unknown }
}
interface DayModel {
  ctx: DayContext
  state: DayState
}
type Offer = { kind: string; label: string; run: () => Promise<boolean | 'asked'> }
const { reloadData, saveRecord, updateRecord, useData } = await load<{
  reloadData: () => Promise<void>
  saveRecord: (rel: string, before: RawRecord | null, after: RawRecord | null) => Promise<unknown>
  updateRecord: (rel: string, fn: (raw: RawRecord) => RawRecord) => Promise<unknown>
  useData: { getState: () => { templates: Template[] } }
}>('../../src/renderer/store/data')
const { countedDay } = await load<{ countedDay: (date: string, base: RawRecord | null) => Promise<DayModel | null> }>('../../src/renderer/store/day')
const { useUi } = await load<{ useUi: { getState: () => { toasts: Toast[] }; setState: (s: { toasts: Toast[] }) => void } }>('../../src/renderer/store/ui')
const { patchDayBlock, removeDayBlock } = await load<{
  patchDayBlock: (date: string, seen: RawRecord | null, b: PlanBlock, patch: Partial<PlanBlock>) => Promise<unknown>
  removeDayBlock: (date: string, seen: RawRecord | null, b: PlanBlock, inSnapshot: boolean, name: string) => Promise<boolean>
}>('../../src/renderer/features/today/dayActions')
const { permanentOfDay, permanentOffers } = await load<{
  permanentOfDay: (model: DayModel, b: PlanBlock, today: string, state: string, templates: Template[]) => object
  permanentOffers: (j: object, ask: { date: string; id: string; state: string; today: string }) => Offer[]
}>('../../src/renderer/features/plan/permanent')
const { datedBlocks } = await load<{ datedBlocks: (blocks: readonly PlanBlock[], shownFrom: string, next?: Template['versions'][number] | null) => Array<{ block: PlanBlock; date: string; out: boolean }> }>('../../src/renderer/features/plan/templateCost')
const { removeTemplateBlock } = await load<{ removeTemplateBlock: (templateId: string, from: string, block: Pick<PlanBlock, 'id'>, name: string) => Promise<boolean> }>('../../src/renderer/features/templates/templateActions')

const TPL = 'roboczy'
const REL = paths.record('template', TPL)
const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
const H = 60
const ofTemplate = (id: string, startMin: number | null, o: Record<string, unknown> = {}) => ({ id, name: id, categoryId: 'inne', startMin, durationMin: 60, fixed: false, origin: 'template', ...o })
let root: string
let dir: string
const hubs: DataHub[] = []
/** What the edits of the window meet: written, or a question about the entry `rel` (a change on another computer) – the entries that go with it wait. */
let asks: string | null = null
/** Every edit of the window, as it was sent. */
let sent: EditEntry[][] = []

async function computer(id: string): Promise<DataHub> {
  const hub = new DataHub({
    userData: join(root, `appdata-${id}`),
    computer: () => id,
    computerName: id,
    appVersion: '1.75.0',
    runId: `run-${id}-${Math.random()}`,
    holidays: marketDay,
    idleSeconds: () => 0,
    log: () => undefined,
    writeGuardPlan: false,
    extraBackupDir: () => null,
    previousVersion: () => null,
    onChange: () => undefined
  })
  expect(await hub.open(dir)).toBe(true)
  hubs.push(hub)
  return hub
}
/** The window of `hub` (its data as they are when it is made). */
async function sit(hub: DataHub): Promise<void> {
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = {
    rd: {
      dataView: () => hub.view(),
      dayFiles: (dates) => hub.dayFiles(dates),
      dayDatesFrom: (from) => hub.dayDatesFrom(from),
      dayData: (date) => hub.day(date),
      edit: async (entries) => {
        sent.push(entries)
        if (asks && entries.some((e) => e.rel === asks)) return entries.map((e): EditOutcome => ({ status: e.rel === asks || e.after ? 'conflict' : 'applied' }))
        return hub.edit(entries)
      },
      logEvents: (events) => hub.events(events)
    }
  }
  await reloadData()
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'rd-permanent-'))
  dir = join(root, 'data')
  mkdirSync(dir, { recursive: true })
  asks = null
  sent = []
  useUi.setState({ toasts: [] })
  write(REL, {
    schema: 1,
    id: TPL,
    name: 'Roboczy',
    dayType: 'zwykly',
    weekdays: [],
    archived: false,
    versions: { '2026-01-01': { blocks: [ofTemplate('obiad', 12 * H, { fixed: true }), ofTemplate('spacer', 13 * H), ofTemplate('kawa', null, { anchor: 'spacer', durationMin: 30 })], budgetMin: null, maxMin: null } }
  })
  const t = logicalDayOf(Date.now())
  for (let i = -1; i <= 4; i++) write(paths.day(addDays(t, i)), { schema: 1, date: addDays(t, i), dayType: 'zwykly', sessions: NO_SESSIONS, blocks: i === 0 ? [{ id: 'm1', name: 'Czytanie', categoryId: 'inne', startMin: 20 * H, durationMin: 45, fixed: true, origin: 'user' }] : [] })
  await sit(await computer('pca'))
  await makeToday()
})
afterEach(async () => {
  for (const h of hubs.splice(0)) await h.close('quit')
  delete (globalThis as { window?: unknown }).window
  rmSync(root, { recursive: true, force: true })
})

const today = () => logicalDayOf(hubs[0]!.service!.folder.clock.now())
/** Today made by the leader from the template (its snapshot in the log), as on any day after 4:00 with the app running. */
async function makeToday(): Promise<void> {
  const folder = hubs[0]!.service!.folder
  const t = today()
  const made = async () => (await hubs[0]!.day(t)).events.some((e) => (e as { k?: string }).k === 'day.create')
  if (await made()) return
  const snapshot = createDay({ date: t, changes: [], templates: useData.getState().templates, lectures: [], series: [], dayFile: dayFileFrom(read(paths.day(t)), t), holidays: marketDay, at: folder.clock.now() })
  folder.append({ day: t, dom: 'timer', k: 'day.create', snapshot })
  await folder.log.flush()
  expect(await made()).toBe(true)
}
const write = (rel: string, v: unknown) => {
  mkdirSync(join(dir, rel, '..'), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(v))
}
const read = (rel: string) => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as Record<string, unknown>
const fileOf = async (date: string) => (await window_().dayFiles([date]))[date] ?? null
const window_ = () => (globalThis as unknown as { window: { rd: RdApi } }).window.rd
const dayOf = async (date: string): Promise<DayModel> => (await countedDay(date, await fileOf(date)))!
/** The hours of a day by the names of its blocks („po X” – after that block). */
async function hours(date: string): Promise<Record<string, number | string | null>> {
  const { plan } = (await dayOf(date)).ctx
  return Object.fromEntries(plan.map((b) => [b.name ?? b.id, b.anchor ? `po ${plan.find((x) => x.id === b.anchor)?.name}` : b.startMin]))
}
const DAY = { obiad: 12 * H, spacer: 13 * H, kawa: 'po spacer' }
/** What the panel of the block offers on the day as it is now (the same judgement and the same save as its buttons and the menu's entries). */
async function offers(date: string, id: string, state = 'open'): Promise<Offer[]> {
  const model = await dayOf(date)
  const b = model.ctx.plan.find((x) => x.id === id)!
  return permanentOffers(permanentOfDay(model, b, today(), state, useData.getState().templates), { date, id, state, today: today() })
}
const pick = async (date: string, id: string, kind: string, state = 'open') => {
  const o = (await offers(date, id, state)).find((x) => x.kind === kind)
  if (!o) throw new Error(`brak przycisku „${kind}”`)
  return o.run()
}
const move = async (date: string, id: string, patch: Partial<PlanBlock>) => {
  const b = (await dayOf(date)).ctx.plan.find((x) => x.id === id)!
  await patchDayBlock(date, await fileOf(date), b, patch)
}
const toasts = () => useUi.getState().toasts
const undo = async () => toasts().findLast((t) => t.action?.label === 'Cofnij')!.action!.run()
const of = (date: string, id: string) => templateBlockId(date, TPL, id)
const spacer = (date: string) => of(date, 'spacer')
/** The blocks that stand together in the day, by their names. */
async function together(date: string): Promise<string[]> {
  const { plan } = (await dayOf(date)).ctx
  const map = new Map(plan.map((b) => [b.id, b]))
  return [...new Set(plan.map((b) => groupOf(plan, b.id).map((x) => map.get(x)!.name!).sort().join(' + ')))].sort()
}
/** Where each block starts, whatever it follows. */
async function starts(date: string): Promise<Record<string, number | null>> {
  const { plan } = (await dayOf(date)).ctx
  const map = new Map(plan.map((b) => [b.id, b]))
  return Object.fromEntries(plan.map((b) => [b.name!, plannedStart(b, map)]))
}
/** The template with these blocks (its one version). */
const withBlocks = (blocks: Array<Record<string, unknown>>) =>
  updateRecord(REL, (raw) => ({ ...raw, versions: { '2026-01-01': { ...(raw.versions as Record<string, object>)['2026-01-01'], blocks } } }))
/** The day's file changed as another version or computer leaves it. */
async function put(date: string, o: Record<string, unknown>): Promise<void> {
  write(paths.day(date), { ...read(paths.day(date)), ...o })
  await hubs[0]!.service!.folder.check()
  await reloadData()
}

/** What was written, read from its file again (until then the window keeps what it sent). */
async function readAgain(): Promise<void> {
  await hubs[0]!.service!.folder.check()
  await reloadData()
}

/** Where the template alone has its blocks on the day (`Szablony`, a day made anew): an hour, „po X”, „obok X”. */
const inTemplate = (date: string) => {
  const v = useData.getState().templates.find((t) => t.id === TPL)!.versions.findLast((x) => x.from <= date)!
  return Object.fromEntries(templateBlocksOn(v, date).map((b) => [b.id, b.anchor ? `po ${b.anchor}` : b.alongside ? `obok ${b.alongside}` : b.startMin]))
}

describe('godzina na stałe w szablonie (D1119)', () => {
  it('przycisk dopiero po zmianie godziny; następne dni mają nową, wczoraj dawną, dzień zmieniony ręcznie swoją; „Cofnij” oddaje szablon', async () => {
    const t = today()
    const raw = read(REL)
    expect((await offers(t, spacer(t))).map((o) => o.kind)).toEqual(['cancel'])
    await move(addDays(t, 2), spacer(addDays(t, 2)), { startMin: 9 * H })
    await move(t, spacer(t), { startMin: 15 * H })
    const [hour] = await offers(t, spacer(t))
    expect(hour!.label).toBe('Zapisz godzinę na stałe w szablonie „Roboczy” od dziś')
    expect(await hour!.run()).toBe(true)
    expect(toasts().at(-1)!.text).toBe('Zapisano godzinę na stałe w szablonie „Roboczy” od dziś')
    expect(await hours(addDays(t, -1))).toEqual(DAY)
    expect(await hours(addDays(t, 1))).toEqual({ ...DAY, spacer: 15 * H })
    expect(await hours(addDays(t, 2))).toEqual({ ...DAY, spacer: 9 * H })
    // Written – the button has nothing to do; the day itself is as it was.
    expect((await offers(t, spacer(t))).map((o) => o.kind)).toEqual(['cancel'])
    await undo()
    expect((read(REL).versions as object)).toEqual(raw.versions)
    expect(await hours(addDays(t, 1))).toEqual(DAY)
    expect(await hours(t)).toMatchObject({ spacer: 15 * H })
  })

  it('po zapisie dzień już nie mówi, że blok ma inną godzinę – „Dziś”, „Tydzień” i miesiąc jednakowo (dzień założony ma w logu dawną)', async () => {
    const t = today()
    const told = async () => horizonDay((await dayOf(t)).ctx, 'today').blocks.flatMap((b) => (b.hourChanged ? [b.id] : []))
    await move(t, spacer(t), { startMin: 15 * H })
    expect(await told()).toEqual([spacer(t)])
    await pick(t, spacer(t), 'hour')
    expect(await told()).toEqual([])
    await undo()
    expect(await told()).toEqual([spacer(t)])
  })

  it('godziny zapisane od różnych dat i zamiana kolejności: dwa bloki nigdy nie idą za sobą nawzajem, a godzina od daty zostaje – także po odwołaniu (T6656–T6658)', async () => {
    const t = today()
    const kawa = (d: string) => templateBlockId(d, TPL, 'kawa')
    const from = addDays(t, 2)
    // „Kawa” at 17:00 from today, „po Spacerze” again from the day after tomorrow, then „Spacer” after „Kawa” from today – each kept for good on its day.
    await move(t, kawa(t), { startMin: 17 * H, anchor: null })
    expect(await pick(t, kawa(t), 'hour')).toBe(true)
    await move(from, kawa(from), { startMin: null, anchor: spacer(from) })
    expect(await pick(from, kawa(from), 'hour')).toBe(true)
    await move(t, spacer(t), { startMin: null, anchor: kawa(t) })
    expect(await pick(t, spacer(t), 'hour')).toBe(true)
    expect(toasts().at(-1)!.text).toBe('Zapisano godzinę na stałe w szablonie „Roboczy” od dziś')
    const days = () => Promise.all([1, 2, 3, 4].map((i) => hours(addDays(t, i))))
    const later = { obiad: 12 * H, spacer: 17 * H + 30, kawa: 'po spacer' }
    expect(await days()).toEqual([{ obiad: 12 * H, spacer: 'po kawa', kawa: 17 * H }, later, later, later])
    expect((await offers(t, spacer(t))).map((o) => o.kind)).toEqual(['cancel'])
    // Called off: „Kawa” keeps 17:00 until then and its own end of „Spacer” from then.
    expect(await pick(t, spacer(t), 'cancel')).toBe(true)
    expect(toasts().at(-1)!.text).toContain(' · 1 blok po nim z dawną godziną')
    const alone = { obiad: 12 * H, kawa: 18 * H + 30 }
    expect(await days()).toEqual([{ obiad: 12 * H, kawa: 17 * H }, alone, alone, alone])
    await undo()
    expect(await days()).toEqual([{ obiad: 12 * H, spacer: 'po kawa', kawa: 17 * H }, later, later, later])
  })

  it('dzień następny zmieniony ręcznie, w którym „Kawa” idzie dalej za „Spacerem” albo jej nie ma: „Spacer” „po Kawie” ma tam godzinę – żaden nie znika (T6664)', async () => {
    const t = today()
    const kawa = (d: string) => templateBlockId(d, TPL, 'kawa')
    const [noted, off, away] = [addDays(t, 1), addDays(t, 2), addDays(t, 3)]
    await move(noted, kawa(noted), { note: 'z mlekiem' })
    write(paths.day(off), { ...read(paths.day(off)), cancelled: { [kawa(off)]: true } })
    write(paths.day(away), { ...read(paths.day(away)), movedTo: { [kawa(away)]: addDays(t, 6) } })
    await hubs[0]!.service!.folder.check()
    await reloadData()
    await move(t, kawa(t), { startMin: 10 * H, anchor: null })
    await move(t, spacer(t), { startMin: null, anchor: kawa(t) })
    const raw = read(REL)
    expect(await pick(t, spacer(t), 'hour')).toBe(true)
    expect(await hours(noted)).toEqual({ obiad: 12 * H, spacer: 10 * H + 30, kawa: 'po spacer' })
    expect(await hours(off)).toEqual({ obiad: 12 * H, spacer: 10 * H + 30 })
    expect(await hours(away)).toEqual({ obiad: 12 * H, spacer: 10 * H + 30 })
    expect(await hours(addDays(t, 4))).toEqual({ obiad: 12 * H, spacer: 'po kawa', kawa: 14 * H })
    // Nothing left to save; „Cofnij” – the template as it was.
    expect((await offers(t, spacer(t))).map((o) => o.kind)).toEqual(['cancel'])
    await undo()
    expect(read(REL).versions).toEqual(raw.versions)
    // A new block „po Kawie” the same: the days without „Kawa” have it at its hour.
    await move(t, 'm1', { startMin: null, anchor: kawa(t), fixed: false })
    expect(await pick(t, 'm1', 'add')).toBe(true)
    expect(await hours(off)).toEqual({ obiad: 12 * H, spacer: 13 * H, Czytanie: 10 * H + 30 })
    expect(await hours(addDays(t, 4))).toMatchObject({ Czytanie: 'po kawa' })
    expect((await offers(t, 'm1')).map((o) => o.kind)).toEqual([])
  })

  it('z menu bloku, gdy szablon ma już tę godzinę (zapisana na drugim komputerze): nic do zapisu i słowo o tym', async () => {
    const t = today()
    await move(t, spacer(t), { startMin: 15 * H })
    const [first, second] = [(await offers(t, spacer(t)))[0]!, (await offers(t, spacer(t)))[0]!]
    await first.run()
    expect(await second.run()).toBe(true)
    expect(toasts().at(-1)!.text).toBe('Szablon „Roboczy” ma już tę godzinę.')
  })
})

describe('nowy blok na stałe w szablonie (D1119)', () => {
  it('od jutra w każdym dniu szablonu, dziś raz; „Cofnij” – szablon bez niego', async () => {
    const t = today()
    const [add] = await offers(t, 'm1')
    expect(add!.label).toBe(`Zapisz blok na stałe w szablonie „Roboczy” od ${plDayMonth(addDays(t, 1))}`)
    expect(await add!.run()).toBe(true)
    expect(toasts().at(-1)!.text).toBe(`Zapisano blok na stałe w szablonie „Roboczy” od ${plDayMonth(addDays(t, 1))}`)
    expect(await hours(addDays(t, 1))).toEqual({ ...DAY, Czytanie: 20 * H })
    expect((await dayOf(t)).ctx.plan.filter((b) => b.name === 'Czytanie')).toHaveLength(1)
    expect(await hours(addDays(t, -1))).toEqual(DAY)
    // The template has it: no button any more.
    expect(await offers(t, 'm1')).toEqual([])
    await undo()
    expect(await hours(addDays(t, 1))).toEqual(DAY)
    expect((await offers(t, 'm1')).map((o) => o.kind)).toEqual(['add'])
  })
})

describe('odwołany na stałe w szablonie (D1119)', () => {
  it('dziś: blok znika z dnia i z następnych, „po bloku” zostaje z godziną; „Cofnij” oddaje dzień i szablon', async () => {
    const t = today()
    const cancel = (await offers(t, spacer(t))).find((o) => o.kind === 'cancel')!
    expect(cancel.label).toBe('Odwołaj na stałe w szablonie „Roboczy” od dziś')
    expect(await cancel.run()).toBe(true)
    // One edit: the template owns it, the day goes with it.
    expect(sent.at(-1)!.map((e) => [e.rel, e.after])).toEqual([
      [REL, undefined],
      [paths.day(t), [0]]
    ])
    expect(toasts().at(-1)!.text).toBe('Odwołano na stałe w szablonie „Roboczy” od dziś · 1 blok po nim z dawną godziną')
    const without = { obiad: 12 * H, kawa: 14 * H }
    expect(await hours(t)).toEqual({ ...without, Czytanie: 20 * H })
    expect(await hours(addDays(t, 1))).toEqual(without)
    expect(await hours(addDays(t, -1))).toEqual(DAY)
    await undo()
    expect(await hours(t)).toEqual({ ...DAY, Czytanie: 20 * H })
    expect(await hours(addDays(t, 1))).toEqual(DAY)
    expect(Object.keys((read(paths.day(t)).cancelled as object | undefined) ?? {})).toEqual([])
  })

  it('dzień przyszły: dni do niego mają blok; dzień zmieniony ręcznie, od którego odwołujesz, traci go, inny – zachowuje', async () => {
    const t = today()
    const [from, other] = [addDays(t, 2), addDays(t, 3)]
    await move(from, spacer(from), { startMin: 9 * H })
    await move(other, spacer(other), { durationMin: 90 })
    const cancel = (await offers(from, spacer(from))).find((o) => o.kind === 'cancel')!
    expect(cancel.label).toBe(`Odwołaj na stałe w szablonie „Roboczy” od ${plDayMonth(from)}`)
    expect(await cancel.run()).toBe(true)
    expect(Object.keys(await hours(addDays(t, 1)))).toContain('spacer')
    expect(Object.keys(await hours(from))).not.toContain('spacer')
    expect(Object.keys(await hours(other))).toContain('spacer')
    expect(Object.keys(await hours(addDays(t, 4)))).toEqual(['obiad', 'kawa'])
    await undo()
    expect(await hours(from)).toMatchObject({ spacer: 9 * H, kawa: 'po spacer' })
    expect(await hours(addDays(t, 4))).toEqual(DAY)
  })

  it('zaczęty dziś: ten dzień bez zmian, szablon i dni zmienione – od jutra', async () => {
    const t = today()
    const next = addDays(t, 1)
    await move(next, templateBlockId(next, TPL, 'kawa'), { note: 'z mlekiem' })
    await pick(t, spacer(t), 'cancel', 'begun')
    expect(sent.at(-1)!.map((e) => e.rel)).toEqual([REL, paths.day(next)])
    expect(toasts().at(-1)!.text).toContain(`od ${plDayMonth(addDays(t, 1))}`)
    expect(await hours(t)).toMatchObject(DAY)
    expect(await hours(next)).toEqual({ obiad: 12 * H, kawa: 14 * H })
  })

  it('dni następne, w których bloki po odwołanym zmieniono albo dodano: zostają o swojej godzinie, dymek je liczy; „Cofnij” oddaje i te dni', async () => {
    const t = today()
    const [edited, own, kept] = [addDays(t, 2), addDays(t, 3), addDays(t, 4)]
    const kawa = (d: string) => templateBlockId(d, TPL, 'kawa')
    // „Kawa” with a note of that day; a block of yours „po Spacerze” and one beside it; a day that keeps its own „Spacer”.
    await move(edited, kawa(edited), { note: 'z mlekiem' })
    const mine = (d: string) => [
      { id: `po-${d}`, name: 'Mój po spacerze', categoryId: 'inne', startMin: null, anchor: spacer(d), durationMin: 20, fixed: false, origin: 'user' },
      { id: `obok-${d}`, name: 'Podcast', categoryId: 'inne', startMin: 13 * H, alongside: spacer(d), durationMin: 30, fixed: false, origin: 'user' }
    ]
    write(paths.day(own), { ...read(paths.day(own)), blocks: mine(own) })
    write(paths.day(kept), { ...read(paths.day(kept)), blocks: mine(kept) })
    await hubs[0]!.service!.folder.check()
    await reloadData()
    await move(kept, spacer(kept), { startMin: 10 * H })
    const blocks = () => [edited, own, kept].map((d) => dayFileFrom(read(paths.day(d)), d).blocks)
    const before = blocks()
    const plans = async () => Promise.all([edited, own, kept].map(hours))
    const was = await plans()
    expect(was[1]).toEqual({ ...DAY, 'Mój po spacerze': 'po spacer', Podcast: 13 * H })

    expect(await pick(t, spacer(t), 'cancel')).toBe(true)
    expect(toasts().at(-1)!.text).toBe('Odwołano na stałe w szablonie „Roboczy” od dziś · 3 bloki po nim z dawną godziną')
    // One edit: the days go with the template's change.
    expect(sent.at(-1)!.map((e) => [e.rel, e.after])).toEqual([[REL, undefined], ...[t, edited, own].map((d) => [paths.day(d), [0]])])
    expect(await hours(edited)).toEqual({ obiad: 12 * H, kawa: 14 * H })
    expect((await dayOf(edited)).ctx.plan.find((b) => b.id === kawa(edited))).toMatchObject({ note: 'z mlekiem' })
    expect(await hours(own)).toEqual({ obiad: 12 * H, kawa: 14 * H, 'Mój po spacerze': 14 * H, Podcast: 13 * H })
    // The day that keeps its own „Spacer” is not written: „Kawa” of the template stands there at the hour it had.
    expect(was[2]).toMatchObject({ spacer: 10 * H, kawa: 'po spacer', 'Mój po spacerze': 'po spacer' })
    expect(await hours(kept)).toEqual({ ...was[2], kawa: 11 * H })
    expect(blocks()[2]).toEqual(before[2])
    await undo()
    expect(await plans()).toEqual(was)
    expect(blocks()).toEqual(before)
  })

  it('dnia następnego nie da się odczytać: nic nie zapisane, powód z datą', async () => {
    const t = today()
    const raw = read(REL)
    write(paths.day(addDays(t, 2)), '{"schema": 1, ')
    await hubs[0]!.service!.folder.check()
    await reloadData()
    expect(await pick(t, spacer(t), 'cancel')).toBe(false)
    expect(toasts().at(-1)!.text).toContain(plDayMonth(addDays(t, 2)))
    expect(read(REL)).toEqual(raw)
    expect(await hours(t)).toMatchObject(DAY)
  })

  it('blok po odwołanym zaczęty przed nim: zostaje w planie ze swoją godziną, dalej trwa; „Cofnij” – znów „po bloku”', async () => {
    const t = today()
    const kawa = templateBlockId(t, TPL, 'kawa')
    expect((await hubs[0]!.timer({ a: 'start', block: kawa, day: t, confirm: true })).ok).toBe(true)
    expect(await pick(t, spacer(t), 'cancel')).toBe(true)
    expect(await hours(t)).toEqual({ obiad: 12 * H, kawa: 14 * H, Czytanie: 20 * H })
    const day = await dayOf(t)
    expect(day.state.blocks.find((b) => b.id === kawa)).toMatchObject({ inPlan: true })
    expect((await hubs[0]!.service!.folder.timer(t)).fg?.info.id).toBe(kawa)
    await undo()
    expect(await hours(t)).toEqual({ ...DAY, Czytanie: 20 * H })
  })

  it('blok po odwołanym zaparkowany przed startem: zostaje w „Zaparkowanych”', async () => {
    const t = today()
    const kawa = templateBlockId(t, TPL, 'kawa')
    expect((await hubs[0]!.groupLog(t, 'park', [kawa])).taken).toEqual([kawa])
    const parked = async () => {
      const d = await dayOf(t)
      return parkedItems(d.ctx, d.state).map((x) => x.id)
    }
    expect(await parked()).toEqual([kawa])
    expect(await pick(t, spacer(t), 'cancel')).toBe(true)
    expect(await parked()).toEqual([kawa])
    await undo()
    expect(await parked()).toEqual([kawa])
    expect(await hours(t)).toEqual({ ...DAY, Czytanie: 20 * H })
  })

  it('„Cofnij” po zmianie innego bloku i nazwy szablonu – wraca odwołany blok, późniejsze zmiany zostają', async () => {
    const t = today()
    await pick(t, spacer(t), 'cancel')
    await updateRecord(REL, (raw) => ({ ...raw, name: 'Roboczy 2' }))
    await move(t, 'm1', { startMin: 21 * H })
    await undo()
    expect(await hours(t)).toEqual({ ...DAY, Czytanie: 21 * H })
    expect(await hours(addDays(t, 1))).toEqual(DAY)
    expect(read(REL).name).toBe('Roboczy 2')
  })

  it('załącznik bloku dnia i załącznik bloku szablonu idą z odwołaniem i wracają z „Cofnij”', async () => {
    const t = today()
    const at = (id: string, owner: object) => write(attachmentRel(id), attachmentJson({ id, kind: 'link', name: id, link: { url: 'https://example.com', title: null, iconDataUrl: null, domain: 'example.com' }, file: null, addedAt: 1, removedAt: null, owner } as never))
    at('zal-dnia', { scope: 'day', date: t, blockId: spacer(t) })
    at('zal-szablonu', { scope: 'template', templateId: TPL, blockId: 'spacer' })
    await hubs[0]!.service!.folder.check()
    await reloadData()
    const removed = () => ['zal-dnia', 'zal-szablonu'].map((id) => read(attachmentRel(id)).removedAt != null)
    await pick(t, spacer(t), 'cancel')
    expect(removed()).toEqual([true, true])
    await undo()
    expect(removed()).toEqual([false, false])
  })

  it('załącznik dnia następnego: zostaje tam, gdzie dzień ma swój blok (zmieniony ręcznie, przełożony, odwołany w tym dniu) – z odwołaniem na stałe i z „Usuń z szablonu” (T6660)', async () => {
    const t = today()
    const [plain, own, moved, off] = [addDays(t, 1), addDays(t, 2), addDays(t, 3), addDays(t, 4)]
    await move(own, spacer(own), { startMin: 9 * H })
    write(paths.day(moved), { ...read(paths.day(moved)), movedTo: { [spacer(moved)]: addDays(t, 8) } })
    await move(off, spacer(off), { note: 'może' })
    write(paths.day(off), { ...read(paths.day(off)), cancelled: { [spacer(off)]: true } })
    const days = { plain, own, moved, off }
    for (const [id, date] of Object.entries(days)) write(attachmentRel(id), attachmentJson({ id, kind: 'link', name: id, link: { url: 'https://example.com', title: null, iconDataUrl: null, domain: 'example.com' }, file: null, addedAt: 1, removedAt: null, owner: { scope: 'day', date, blockId: spacer(date) } } as never))
    await hubs[0]!.service!.folder.check()
    await reloadData()
    const removed = () => Object.keys(days).filter((id) => read(attachmentRel(id)).removedAt != null)
    await pick(t, spacer(t), 'cancel')
    expect(Object.keys(await hours(own))).toContain('spacer')
    expect(Object.keys(await hours(plain))).not.toContain('spacer')
    expect(removed()).toEqual(['plain'])
    await undo()
    expect(removed()).toEqual([])
    expect(await removeTemplateBlock(TPL, addDays(t, 1), { id: 'spacer' }, 'spacer')).toBe(true)
    expect(Object.keys(await hours(own))).toContain('spacer')
    expect(removed()).toEqual(['plain'])
    await undo()
    expect(removed()).toEqual([])
    // Called off from the day that has its own block: that day loses it, with its attachment; the later ones keep theirs.
    await pick(own, spacer(own), 'cancel')
    expect(Object.keys(await hours(own))).not.toContain('spacer')
    expect(removed()).toEqual(['own'])
    await undo()
    expect(removed()).toEqual([])
    expect(Object.keys(await hours(own))).toContain('spacer')
  })

  it('Twój blok „po Spacerze” zapisany na stałe od jutra, potem „Spacer” odwołany od dziś: zostaje w każdym dniu o swojej godzinie, dymek go liczy; „Cofnij” oddaje szablon (T6656)', async () => {
    const t = today()
    await move(t, 'm1', { startMin: null, anchor: spacer(t), fixed: false })
    expect(await pick(t, 'm1', 'add')).toBe(true)
    const before = read(REL).versions
    expect(await hours(addDays(t, 1))).toEqual({ ...DAY, Czytanie: 'po spacer' })
    expect(await pick(t, spacer(t), 'cancel')).toBe(true)
    // „Kawa” and yours – each once, though the day has yours by another id than the template.
    expect(toasts().at(-1)!.text).toBe('Odwołano na stałe w szablonie „Roboczy” od dziś · 2 bloki po nim z dawną godziną')
    for (const i of [0, 1, 4]) expect(await hours(addDays(t, i)), String(i)).toEqual({ obiad: 12 * H, kawa: 14 * H, Czytanie: 14 * H })
    await undo()
    expect(read(REL).versions).toEqual(before)
    expect(await hours(addDays(t, 1))).toEqual({ ...DAY, Czytanie: 'po spacer' })
    expect(await hours(t)).toEqual({ ...DAY, Czytanie: 'po spacer' })
  })

  it('szablon zmieniony na innym komputerze (pytanie): dzień czeka razem z nim, nic nie mówi „odwołano”', async () => {
    const t = today()
    asks = REL
    expect(await pick(t, spacer(t), 'cancel')).toBe('asked')
    expect(toasts().filter((x) => x.action?.label === 'Cofnij')).toEqual([])
    expect(await hours(t)).toMatchObject(DAY)
  })
})

describe('grupa równoległa a dni następne zmienione ręcznie (T6664)', () => {
  /** „Spacer” 13:00, obok niego „Kawa” i „Radio” (i to, co w `more`). */
  const group = (more: Array<Record<string, unknown>> = []) => withBlocks([ofTemplate('spacer', 13 * H), ...['kawa', 'radio'].map((id) => ofTemplate(id, 13 * H, { alongside: 'spacer' })), ...more])
  const wash = ofTemplate('pranie', 13 * H, { alongside: 'spacer' })

  it('drugi z grupy przestawiony ręcznie pojutrze: po odwołaniu i po zapisie godziny pierwszego trzeci stoi pojutrze tam, gdzie stał', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    await group()
    await move(own, of(own, 'kawa'), { startMin: 9 * H, alongside: null })
    const [plan, was] = [await starts(next), await starts(own)]
    expect(was).toEqual({ spacer: 13 * H, radio: 13 * H, kawa: 9 * H })
    const before = read(REL).versions

    expect(await pick(next, of(next, 'spacer'), 'cancel')).toBe(true)
    expect(toasts().at(-1)!.text).toContain(' · 2 bloki po nim z dawną godziną')
    expect(await starts(own)).toEqual({ radio: 13 * H, kawa: 9 * H })
    for (const d of [next, addDays(t, 3)]) {
      expect(await starts(d)).toEqual({ radio: 13 * H, kawa: 13 * H })
      expect(await together(d)).toEqual(['kawa + radio'])
    }
    await undo()
    expect(read(REL).versions).toEqual(before)
    expect([await starts(next), await starts(own)]).toEqual([plan, was])

    // The first one alone at another hour (what stood beside it stays – as the panel does), kept for good.
    await move(next, of(next, 'kawa'), { startMin: 13 * H, alongside: null })
    await move(next, of(next, 'radio'), { startMin: 13 * H, alongside: of(next, 'kawa') })
    await move(next, of(next, 'spacer'), { startMin: 16 * H })
    expect(await pick(next, of(next, 'spacer'), 'hour')).toBe(true)
    expect(await starts(own)).toEqual({ spacer: 16 * H, radio: 13 * H, kawa: 9 * H })
    expect(await starts(addDays(t, 3))).toEqual({ spacer: 16 * H, radio: 13 * H, kawa: 13 * H })
    expect(await together(addDays(t, 3))).toEqual(['kawa + radio', 'spacer'])
    await undo()
    expect(await starts(own)).toEqual(was)
  })

  it('z czterech zostają pojutrze razem te, których ten dzień nie zmienił; zmieniona tylko notatka – cała reszta grupy razem', async () => {
    const t = today()
    const [away, noted] = [addDays(t, 1), addDays(t, 2)]
    await group([wash])
    await move(away, of(away, 'kawa'), { startMin: 9 * H, alongside: null })
    for (const id of ['kawa', 'radio', 'pranie']) {
      await move(noted, of(noted, id), { note: 'inna' })
      expect(await pick(t, of(t, 'spacer'), 'cancel')).toBe(true)
      expect(await starts(away), id).toEqual({ kawa: 9 * H, radio: 13 * H, pranie: 13 * H })
      expect(await together(away), id).toEqual(['kawa', 'pranie + radio'])
      expect(await starts(noted), id).toEqual({ kawa: 13 * H, radio: 13 * H, pranie: 13 * H })
      expect(await together(noted), id).toEqual(['kawa + pranie + radio'])
      await undo()
      expect(await together(noted), id).toEqual(['kawa + pranie + radio + spacer'])
    }
  })

  it('godzina zapisana w dniu, z którego grupy inny blok już wyszedł: ten dzień się nie zmienia', async () => {
    const t = today()
    const own = addDays(t, 2)
    await group()
    await move(own, of(own, 'kawa'), { startMin: 9 * H, alongside: null })
    await move(own, of(own, 'spacer'), { startMin: 16 * H })
    const was = await starts(own)
    expect(was).toEqual({ spacer: 16 * H, radio: 16 * H, kawa: 9 * H })
    expect(await pick(own, of(own, 'spacer'), 'hour')).toBe(true)
    expect(await starts(own)).toEqual(was)
    expect((await offers(own, of(own, 'spacer'))).map((o) => o.kind)).toEqual(['cancel'])
    expect(await starts(addDays(t, 3))).toEqual({ spacer: 16 * H, radio: 13 * H, kawa: 13 * H })
  })

  it('dzień, w którym sam pierwszy blok grupy jest zmieniony ręcznie: po odwołaniu każdy blok stoi tam o tej samej godzinie, po zapisie godziny z innego dnia nie zmienia się nic', async () => {
    const t = today()
    const [from, own, noted] = [addDays(t, 1), addDays(t, 2), addDays(t, 3)]
    await group([ofTemplate('pranie', null, { anchor: 'spacer' })])
    await move(own, of(own, 'spacer'), { startMin: 9 * H })
    await move(noted, of(noted, 'spacer'), { note: 'z psem' })
    await move(noted, of(noted, 'kawa'), { startMin: 18 * H, alongside: null })
    const days = async () => Promise.all([own, noted].map(async (d) => [await hours(d), await starts(d), await together(d)]))
    const [was, files] = [await days(), [own, noted].map((d) => read(paths.day(d)).blocks)]
    expect(was[0]!.slice(1)).toEqual([{ spacer: 9 * H, kawa: 9 * H, radio: 9 * H, pranie: 10 * H }, ['kawa + radio + spacer', 'pranie']])
    expect(was[1]![1]).toEqual({ spacer: 13 * H, kawa: 18 * H, radio: 13 * H, pranie: 14 * H })
    expect(await pick(from, of(from, 'spacer'), 'cancel')).toBe(true)
    const now = await days()
    expect(now.map((d) => d[1])).toEqual(was.map((d) => d[1]))
    expect(now[0]![0]).toMatchObject({ pranie: 10 * H })
    // „Spacer” is that day's own now; the rest of its group stands together without it.
    expect(now.map((d) => d[2])).toEqual([['kawa + radio', 'pranie', 'spacer'], ['kawa', 'pranie', 'radio', 'spacer']])
    expect([own, noted].map((d) => read(paths.day(d)).blocks)).toEqual(files)
    expect(await starts(from)).toEqual({ kawa: 13 * H, radio: 13 * H, pranie: 14 * H })
    await undo()
    expect(await days()).toEqual(was)
    expect([own, noted].map((d) => read(paths.day(d)).blocks)).toEqual(files)

    for (const [id, patch] of [['kawa', { startMin: 13 * H, alongside: null }], ['radio', { startMin: 13 * H, alongside: of(from, 'kawa') }], ['pranie', { startMin: 14 * H, anchor: null }], ['spacer', { startMin: 16 * H }]] as const) await move(from, of(from, id), patch)
    expect(await pick(from, of(from, 'spacer'), 'hour')).toBe(true)
    expect(await days()).toEqual(was)
    expect(await starts(addDays(t, 4))).toEqual({ spacer: 16 * H, kawa: 13 * H, radio: 13 * H, pranie: 14 * H })
  })

  it('blok przed odwołanym przestawiony ręcznie pojutrze: blok po odwołanym zostaje pojutrze o godzinie z tego dnia', async () => {
    const t = today()
    const own = addDays(t, 2)
    await withBlocks([ofTemplate('obiad', 12 * H), ofTemplate('spacer', null, { anchor: 'obiad' }), ofTemplate('kawa', null, { anchor: 'spacer' })])
    await move(own, of(own, 'obiad'), { startMin: 9 * H })
    expect(await starts(own)).toEqual({ obiad: 9 * H, spacer: 10 * H, kawa: 11 * H })
    expect(await pick(t, of(t, 'spacer'), 'cancel')).toBe(true)
    expect(await starts(own)).toEqual({ obiad: 9 * H, kawa: 11 * H })
    expect(await starts(addDays(t, 3))).toEqual({ obiad: 12 * H, kawa: 14 * H })
  })

  it('dnia następnego nie da się odczytać: godzina, która zostawia grupę, się nie zapisuje – powód z datą; bez grupy zapisuje się jak dotąd', async () => {
    const t = today()
    await group()
    const raw = read(REL)
    write(paths.day(addDays(t, 3)), '{"schema": 1, ')
    await hubs[0]!.service!.folder.check()
    await reloadData()
    const next = addDays(t, 1)
    await move(next, of(next, 'kawa'), { startMin: 13 * H, alongside: null })
    await move(next, of(next, 'radio'), { startMin: 13 * H, alongside: of(next, 'kawa') })
    await move(next, of(next, 'spacer'), { startMin: 16 * H })
    expect(await pick(next, of(next, 'spacer'), 'hour')).toBe(false)
    expect(toasts().at(-1)!.text).toContain(plDayMonth(addDays(t, 3)))
    expect(read(REL)).toEqual(raw)
    const other = addDays(t, 2)
    await move(other, of(other, 'spacer'), { startMin: 16 * H })
    expect(await pick(other, of(other, 'spacer'), 'hour')).toBe(true)
  })
})

/** Seeds of the probe that find each of the mistakes of the reviews on the day the clock stands at (a change of `permanentProbe.ts` makes new ones). */
const PROBE_SEEDS = [22, 35, 45, 84, 223, 475, 605, 1025, 1290, 1423, 1741, 2414, 4754]

describe('dzień następny zmieniony ręcznie: każdy inny blok jest w nim dokładnie wtedy, gdy był, i stoi o tej samej godzinie (T6664)', () => {
  const chain = (...ids: string[]) => ids.map((id, i) => ofTemplate(id, i ? null : 8 * H, i ? { anchor: ids[i - 1] } : {}))

  it('dzień o innej pobudce z notatką pierwszego bloku łańcucha: blok po odwołanym i po przesuniętym stoi tam, gdzie stał', async () => {
    const t = today()
    const [next, later, later2] = [addDays(t, 1), addDays(t, 2), addDays(t, 3)]
    await withBlocks(chain('g', 'a', 'b'))
    for (const [d, shift] of [[later, H], [later2, 2 * H]] as const) {
      await put(d, { wakeMin: 6 * H + shift })
      await move(d, of(d, 'g'), { note: 'z psem' })
    }
    const was = [await starts(later), await starts(later2)]
    expect(was).toEqual([{ g: 9 * H, a: 10 * H, b: 11 * H }, { g: 10 * H, a: 11 * H, b: 12 * H }])
    const raw = read(REL).versions
    expect(await pick(next, of(next, 'a'), 'cancel')).toBe(true)
    expect([await starts(later), await starts(later2)]).toEqual([{ g: 9 * H, b: 11 * H }, { g: 10 * H, b: 12 * H }])
    await undo()
    expect(read(REL).versions).toEqual(raw)
    expect([await starts(later), await starts(later2)]).toEqual(was)
    // The hour the same: „B” left at its hour, „A” alone at 13:00.
    await move(next, of(next, 'b'), { startMin: 10 * H, anchor: null })
    await move(next, of(next, 'a'), { startMin: 13 * H, anchor: null })
    expect(await pick(next, of(next, 'a'), 'hour')).toBe(true)
    expect([await starts(later), await starts(later2)]).toEqual([{ g: 9 * H, b: 11 * H, a: 14 * H }, { g: 10 * H, b: 12 * H, a: 15 * H }])
  })

  it('pierwszy blok grupy ma od daty inną godzinę: w dniu przed nią, w którym drugi jest odwołany, trzeci zostaje o dawnej – także odwołany potem (T6675)', async () => {
    const t = today()
    const [own, late] = [addDays(t, 2), addDays(t, 4)]
    await withBlocks([ofTemplate('spacer', 10 * H), ...['kawa', 'radio'].map((id) => ofTemplate(id, 10 * H, { alongside: 'spacer' }))])
    await move(late, of(late, 'spacer'), { startMin: 12 * H })
    expect(await pick(late, of(late, 'spacer'), 'hour')).toBe(true)
    await put(own, { cancelled: { [of(own, 'kawa')]: true } })
    expect([await starts(own), await starts(late)]).toEqual([{ spacer: 10 * H, radio: 10 * H }, { spacer: 12 * H, kawa: 12 * H, radio: 12 * H }])
    expect(await pick(t, of(t, 'spacer'), 'cancel')).toBe(true)
    expect(await starts(own)).toEqual({ radio: 10 * H })
    const other = addDays(t, 3)
    await put(other, { cancelled: { [of(other, 'kawa')]: true } })
    expect(await starts(other)).toEqual({ radio: 10 * H })
  })

  it('blok i nowy blok „po” bloku z łańcucha, którego dzień nie ma: tam o swojej godzinie, a nie nigdzie', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    await withBlocks([ofTemplate('a', 8 * H), ofTemplate('g1', 10 * H), ofTemplate('g2', null, { anchor: 'g1' }), ofTemplate('g3', null, { anchor: 'g2' })])
    await put(own, { cancelled: { [of(own, 'g1')]: true } })
    expect(await starts(own)).toEqual({ a: 8 * H })
    await move(next, of(next, 'a'), { startMin: null, anchor: of(next, 'g3') })
    expect(await pick(next, of(next, 'a'), 'hour')).toBe(true)
    expect(await starts(own)).toEqual({ a: 13 * H })
    expect(await hours(addDays(t, 3))).toMatchObject({ a: 'po g3' })
    await undo()
    expect(await starts(own)).toEqual({ a: 8 * H })
    await put(next, { blocks: [{ id: 'm2', name: 'Czytanie', categoryId: 'inne', startMin: null, anchor: of(next, 'g3'), durationMin: 45, fixed: false, origin: 'user' }] })
    expect(await pick(next, 'm2', 'add')).toBe(true)
    expect(await starts(own)).toEqual({ a: 8 * H, Czytanie: 13 * H })
    expect(await hours(addDays(t, 3))).toMatchObject({ Czytanie: 'po g3' })
  })

  it('blok, którego dzień nie ma razem z poprzednim: nie wraca po odwołaniu poprzedniego ani po zapisie jego godziny – także dalej w łańcuchu', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    await put(own, { cancelled: { [spacer(own)]: true } })
    expect(await starts(own)).toEqual({ obiad: 12 * H })
    expect(await pick(t, spacer(t), 'cancel')).toBe(true)
    expect(await starts(own)).toEqual({ obiad: 12 * H })
    expect(await starts(addDays(t, 3))).toEqual({ obiad: 12 * H, kawa: 14 * H })
    await undo()

    await withBlocks(chain('spacer', 'b', 'c'))
    expect(await starts(own)).toEqual({})
    for (const [id, startMin] of [['b', 9 * H], ['spacer', 16 * H]] as const) await move(next, of(next, id), { startMin, anchor: null })
    expect(await pick(next, spacer(next), 'hour')).toBe(true)
    expect(await starts(own)).toEqual({})
    expect(await starts(addDays(t, 3))).toEqual({ spacer: 16 * H, b: 9 * H, c: 10 * H })
  })

  it('dwa odwołania po kolei, a pierwszy z bloków ma w dniu notatkę: drugi znika także z tego dnia, a plik dnia nie dostaje bloków szablonu', async () => {
    const t = today()
    const own = addDays(t, 2)
    await withBlocks([ofTemplate('spacer', 10 * H), ofTemplate('kawa', null, { anchor: 'spacer' })])
    await move(own, spacer(own), { note: 'z psem' })
    const file = read(paths.day(own))
    expect(await pick(t, spacer(t), 'cancel')).toBe(true)
    expect(await starts(own)).toEqual({ spacer: 10 * H, kawa: 11 * H })
    expect(await pick(t, of(t, 'kawa'), 'cancel')).toBe(true)
    for (const [d, left] of [[own, { spacer: 10 * H }], [addDays(t, 1), {}], [addDays(t, 3), {}]] as const) expect(await starts(d), d).toEqual(left)
    expect(read(paths.day(own))).toEqual(file)
  })

  it('dwa Twoje bloki obok odwołanego, jeden 20 min po nim: zostają o swoich godzinach, a „Cofnij” oddaje też odstęp (T6679)', async () => {
    const t = today()
    const own = addDays(t, 2)
    // Beside „Spacer” since it stood earlier: the hours the file keeps of them are of then.
    const mine = (id: string, name: string, startMin: number, min: number) => ({ id, name, categoryId: 'inne', startMin, alongside: spacer(own), durationMin: 30, fixed: false, origin: 'user', ...(min ? { besideOf: spacer(own), besideMin: min, besideStart: startMin } : {}) })
    await put(own, { blocks: [mine('m1', 'Podcast', 13 * H + 20, 0), mine('m2', 'Telefon', 10 * H, 20)] })
    const was = await starts(own)
    expect(was).toMatchObject({ spacer: 13 * H, Podcast: 13 * H, Telefon: 13 * H + 20 })
    expect(await pick(t, spacer(t), 'cancel')).toBe(true)
    expect(await starts(own)).toEqual({ obiad: 12 * H, kawa: 14 * H, Podcast: 13 * H, Telefon: 13 * H + 20 })
    await undo()
    expect(await starts(own)).toEqual(was)
    expect(await together(own)).toContain('Podcast + Telefon + spacer')
  })

  it('Twój blok 20 min po odwołanym, a obok nich blok, którego ten dzień nie ma: Twój i trzeci z grupy zostają co do minuty (T6664)', async () => {
    const t = today()
    const own = addDays(t, 2)
    const later = (id: string, min: number) => ({ alongside: id, besideOf: id, besideMin: min, besideStart: 13 * H + min })
    await withBlocks([ofTemplate('spacer', 13 * H), ofTemplate('kawa', 13 * H, { alongside: 'spacer' }), ofTemplate('radio', 13 * H + 10, later('spacer', 10))])
    await put(own, { cancelled: { [of(own, 'kawa')]: true }, blocks: [{ id: 'm1', name: 'Podcast', categoryId: 'inne', startMin: 13 * H + 20, durationMin: 30, fixed: false, origin: 'user', ...later(spacer(own), 20) }] })
    const was = await starts(own)
    expect(was).toEqual({ spacer: 13 * H, radio: 13 * H + 10, Podcast: 13 * H + 20 })
    expect(await pick(t, spacer(t), 'cancel')).toBe(true)
    expect(await starts(own)).toEqual({ radio: 13 * H + 10, Podcast: 13 * H + 20 })
    expect(await starts(addDays(t, 3))).toEqual({ kawa: 13 * H, radio: 13 * H + 10 })
    await undo()
    expect(await starts(own)).toEqual(was)
    // „Spacer” itself called off that day, yours beside „Radio”: another block kept for good at another hour moves neither.
    const next = addDays(t, 1)
    await withBlocks([ofTemplate('spacer', 13 * H), ofTemplate('radio', 13 * H + 10, later('spacer', 10)), ofTemplate('lektura', 18 * H)])
    await put(own, { cancelled: { [spacer(own)]: true }, blocks: [{ id: 'm1', name: 'Podcast', categoryId: 'inne', startMin: 13 * H + 30, durationMin: 30, fixed: false, origin: 'user', ...later(of(own, 'radio'), 30) }] })
    const without = await starts(own)
    expect(without).toEqual({ radio: 13 * H + 10, Podcast: 13 * H + 30, lektura: 18 * H })
    await move(next, of(next, 'lektura'), { startMin: 19 * H })
    expect(await pick(next, of(next, 'lektura'), 'hour')).toBe(true)
    expect(await starts(own)).toEqual({ ...without, lektura: 19 * H })
  })

  it('dwa bloki razem obok bloku, którego szablon od tej daty już nie ma: godzina innego bloku na stałe ich nie rozdziela (T6664)', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    await withBlocks([ofTemplate('spacer', 13 * H, { until: t }), ofTemplate('kawa', 13 * H, { alongside: 'spacer' }), ofTemplate('radio', 13 * H, { alongside: 'kawa' }), ofTemplate('lektura', 18 * H)])
    await put(own, { wakeMin: 7 * H })
    expect(await together(own)).toEqual(['kawa + radio', 'lektura'])
    await move(next, of(next, 'lektura'), { startMin: 19 * H })
    expect(await pick(next, of(next, 'lektura'), 'hour')).toBe(true)
    expect(await together(own)).toEqual(['kawa + radio', 'lektura'])
    expect(inTemplate(own)).toMatchObject({ kawa: 'obok spacer', radio: 'obok kawa' })
    await undo()
    // „Radio” called off that day: beside „Kawa” in the template still.
    await put(own, { cancelled: { [of(own, 'radio')]: true } })
    const { kawa } = await starts(own)
    expect(await pick(next, of(next, 'lektura'), 'hour')).toBe(true)
    expect(await starts(own)).toMatchObject({ kawa })
    expect(inTemplate(own)).toMatchObject({ kawa: 'obok spacer', radio: 'obok kawa' })
    await undo()
    // „Spacer” in the template and called off that day: the two go on together there as they did.
    await withBlocks([ofTemplate('spacer', 13 * H), ofTemplate('kawa', 13 * H, { alongside: 'spacer' }), ofTemplate('radio', 13 * H, { alongside: 'kawa' }), ofTemplate('lektura', 18 * H)])
    await put(own, { cancelled: { [spacer(own)]: true } })
    expect(await pick(next, of(next, 'lektura'), 'hour')).toBe(true)
    expect(await together(own)).toEqual(['kawa + radio', 'lektura'])
  })

  it('odwołany blok, którego dzień nie ma, a obok niego stały w tym dniu blok szablonu i Twój: oba dalej razem o tej samej godzinie (T6679)', async () => {
    const t = today()
    const own = addDays(t, 2)
    await withBlocks([ofTemplate('spacer', 13 * H), ofTemplate('kawa', 13 * H, { alongside: 'spacer' })])
    // Its place in the file is an hour it stood at once – beside the block that is not there it goes with „Kawa”.
    await put(own, { cancelled: { [spacer(own)]: true }, blocks: [{ id: 'm1', name: 'Podcast', categoryId: 'inne', startMin: 9 * H, alongside: spacer(own), besideOf: spacer(own), besideMin: 10, besideStart: 9 * H, durationMin: 30, fixed: false, origin: 'user' }] })
    const was = await starts(own)
    expect(was).toEqual({ kawa: 13 * H, Podcast: 13 * H + 10 })
    expect(await pick(t, spacer(t), 'cancel')).toBe(true)
    expect(await starts(own)).toEqual(was)
    await undo()
    expect(await starts(own)).toEqual(was)
  })

  it('godzina zapisana z dnia, w którym drugi blok ma już własną: szablon ma go od tego dnia o dawnej godzinie, a nie dalej „po” przesuniętym ani obok', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    const obiad = ofTemplate('obiad', 12 * H, { fixed: true })
    for (const [kawa, at] of [[ofTemplate('kawa', null, { anchor: 'spacer' }), 14 * H], [ofTemplate('kawa', 13 * H, { alongside: 'spacer' }), 13 * H]] as const) {
      await withBlocks([obiad, ofTemplate('spacer', 13 * H), kawa])
      for (const d of [next, own]) await put(d, { blocks: [] })
      // A later day whose file has both of them, only noted: „Kawa” goes with „Spacer” there, by the file.
      for (const id of ['spacer', 'kawa']) await move(own, of(own, id), { note: 'inna' })
      await move(next, of(next, 'kawa'), { startMin: at, anchor: null, alongside: null })
      await move(next, spacer(next), { startMin: 16 * H })
      const was = [await starts(next), await starts(own)]
      expect(was[0]).toEqual({ obiad: 12 * H, spacer: 16 * H, kawa: at })
      expect(await pick(next, spacer(next), 'hour')).toBe(true)
      expect([await starts(next), await starts(own)]).toEqual(was)
      for (const d of [next, own, addDays(t, 3)]) expect(inTemplate(d), d).toEqual({ obiad: 12 * H, spacer: 16 * H, kawa: at })
      await undo()
    }
  })

  it('grupa w szablonie dnia zmienionego ręcznie nigdy nie stoi obok bloku, który sam stoi obok innego: blok z pliku i przesunięty mają tam godzinę', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    await withBlocks([ofTemplate('spacer', 13 * H), ...['kawa', 'radio'].map((id) => ofTemplate(id, 13 * H, { alongside: 'spacer' })), ofTemplate('lektura', 18 * H)])
    // „Radio” alone at 11:00; „Kawa” goes with „Spacer” that day, and stays without it on the others.
    await move(next, of(next, 'radio'), { startMin: 11 * H, alongside: null })
    await move(next, spacer(next), { startMin: 16 * H })
    expect(await pick(next, spacer(next), 'hour')).toBe(true)
    expect(await starts(next)).toEqual({ spacer: 16 * H, kawa: 16 * H, radio: 11 * H, lektura: 18 * H })
    expect(inTemplate(next)).toEqual({ spacer: 16 * H, kawa: 'obok spacer', radio: 13 * H, lektura: 18 * H })
    expect(inTemplate(own)).toEqual({ spacer: 16 * H, kawa: 13 * H, radio: 'obok kawa', lektura: 18 * H })
    await undo()
    // „Spacer” beside „Lektura” for good; a day whose file has „Spacer” with a note keeps the others beside it.
    for (const d of [next, own]) await put(d, { blocks: [] })
    await move(own, spacer(own), { note: 'z psem' })
    const was = await starts(own)
    await move(next, spacer(next), { startMin: 18 * H, alongside: of(next, 'lektura') })
    expect(await pick(next, spacer(next), 'hour')).toBe(true)
    expect([await starts(own), await together(own)]).toEqual([was, ['kawa + radio + spacer', 'lektura']])
    expect(inTemplate(own)).toEqual({ spacer: 18 * H, kawa: 'obok spacer', radio: 'obok spacer', lektura: 18 * H })
    expect(inTemplate(addDays(t, 3))).toMatchObject({ spacer: 'obok lektura' })
    await undo()
    // A day without „Spacer”: the two stand there at the hour the template keeps of them – also after „Spacer” went on with them, and then without them.
    await withBlocks([ofTemplate('spacer', 14 * H), ...['kawa', 'radio'].map((id) => ofTemplate(id, 13 * H, { alongside: 'spacer' }))])
    for (const d of [next, own]) await put(d, { blocks: [] })
    await put(own, { cancelled: { [spacer(own)]: true } })
    expect(await starts(own)).toEqual({ kawa: 13 * H, radio: 13 * H })
    await move(next, of(next, 'kawa'), { startMin: 14 * H, alongside: null })
    await move(next, of(next, 'radio'), { startMin: 14 * H, alongside: of(next, 'kawa') })
    await move(next, spacer(next), { startMin: 16 * H })
    expect(await pick(next, spacer(next), 'hour')).toBe(true)
    expect(await starts(own)).toEqual({ kawa: 13 * H, radio: 13 * H })
    expect(inTemplate(own)).toEqual({ spacer: 16 * H, kawa: 'obok spacer', radio: 'obok spacer' })
    expect(inTemplate(addDays(t, 3))).toEqual({ spacer: 16 * H, kawa: 14 * H, radio: 'obok kawa' })
    await undo()
    // „Radio” called off there too: at its hour of the other days, not beside „Kawa”, which stays beside „Spacer”.
    await put(own, { cancelled: { [spacer(own)]: true, [of(own, 'radio')]: true } })
    expect(await pick(next, spacer(next), 'hour')).toBe(true)
    expect(await starts(own)).toEqual({ kawa: 13 * H })
    expect(inTemplate(own)).toEqual({ spacer: 16 * H, kawa: 'obok spacer', radio: 14 * H })
    await undo()
    // The file has „Kawa” beside „Spacer”, the template beside „Lektura”: „Radio” goes with „Kawa” of the file.
    await withBlocks([ofTemplate('spacer', 13 * H), ofTemplate('lektura', 18 * H), ofTemplate('kawa', 18 * H, { alongside: 'lektura' }), ofTemplate('radio', 13 * H + 20, { alongside: 'spacer', besideOf: 'spacer', besideMin: 20, besideStart: 13 * H + 20 })])
    await put(own, { cancelled: {}, blocks: [] })
    await move(own, of(own, 'kawa'), { startMin: 13 * H, alongside: spacer(own) })
    expect(await pick(next, spacer(next), 'cancel')).toBe(true)
    expect([await starts(own), await together(own)]).toEqual([{ lektura: 18 * H, kawa: 13 * H, radio: 13 * H + 20 }, ['kawa + radio', 'lektura']])
    expect(inTemplate(own)).toEqual({ lektura: 18 * H, kawa: 18 * H, radio: 'obok kawa' })
  })

  it('dwie wersje szablonu, a dzień ma po odwołaniu własną godzinę bloku: nowa godzina na stałe dochodzi i do tego dnia, i z niego do późniejszej wersji', async () => {
    const t = today()
    const [own, late] = [addDays(t, 3), addDays(t, 4)]
    for (const [from, date] of [[2, addDays(t, 1)], [4, own]] as const) {
      const blocks = chain('g', 'a', 'b')
      await updateRecord(REL, (raw) => ({ ...raw, versions: Object.fromEntries(['2026-01-01', addDays(t, from)].map((v) => [v, { blocks, budgetMin: null, maxMin: null }])) }))
      for (let i = 1; i <= 4; i++) await put(addDays(t, i), { blocks: [] })
      await move(own, of(own, 'g'), { startMin: 9 * H + 30 })
      expect(await pick(addDays(t, 1), of(addDays(t, 1), 'a'), 'cancel')).toBe(true)
      expect([await starts(own), await starts(late)]).toEqual([{ g: 9 * H + 30, b: 11 * H + 30 }, { g: 8 * H, b: 10 * H }])
      await move(date, of(date, 'b'), { startMin: 14 * H, anchor: null })
      expect(await pick(date, of(date, 'b'), 'hour')).toBe(true)
      expect([await starts(own), await starts(late)], date).toEqual([{ g: 9 * H + 30, b: 14 * H }, { g: 8 * H, b: 14 * H }])
    }
  })

  it('późniejsza wersja, w której blok stoi inaczej, zostaje – także gdy każdy dzień, w którym tak stoi, ma plik (sam rodzaj dnia) albo jest zmieniony ręcznie', async () => {
    const t = today()
    const day = (n: number) => addDays(t, n)
    const at = (startMin: number, o: Record<string, unknown> = {}) => ({ blocks: [ofTemplate('obiad', 12 * H, { fixed: true }), ofTemplate('spacer', startMin, o)], budgetMin: null, maxMin: null })
    const saved = async () => {
      expect(await pick(day(1), spacer(day(1)), 'hour')).toBe(true)
      await readAgain()
      return Promise.all([1, 2, 3, 4].map(async (n) => (await starts(day(n))).spacer! / H))
    }
    await updateRecord(REL, (raw) => ({ ...raw, versions: { '2026-01-01': at(13 * H), [day(2)]: at(16 * H), [day(5)]: at(13 * H) } }))
    await move(day(1), spacer(day(1)), { startMin: 14 * H })
    expect(await saved()).toEqual([14, 16, 16, 16])
    expect(inTemplate(day(5)).spacer).toBe(14 * H)
    await undo()
    for (const n of [2, 3, 4]) await move(day(n), of(day(n), 'obiad'), { note: 'z rodziną' })
    expect(await saved()).toEqual([14, 16, 16, 16])
    expect(inTemplate(day(5)).spacer).toBe(14 * H)
    await undo()
    // From a date inside the later version: two days of 16:00, then as before.
    for (const n of [2, 3, 4]) await put(day(n), { blocks: [] })
    const place = (startMin: number) => ({ startMin, anchor: null, alongside: null, besideMin: 0 })
    await updateRecord(REL, (raw) => ({ ...raw, versions: { '2026-01-01': at(13 * H), [day(2)]: at(13 * H, { placeFrom: { steps: [{ until: day(4), place: place(16 * H) }], after: place(13 * H) } }) } }))
    expect(await saved()).toEqual([14, 16, 16, 14])
  })

  it('odwołany blok stoi w dniu następnym późno w nocy: blok po nim ma tam ostatnią minutę dnia, a pozostałe dni swoją godzinę – także po odczycie z pliku', async () => {
    const t = today()
    const day = (n: number) => addDays(t, n)
    await withBlocks([ofTemplate('spacer', 10 * H, { durationMin: 120 }), ofTemplate('kawa', null, { anchor: 'spacer' })])
    await move(day(2), spacer(day(2)), { startMin: 26 * H + 30 })
    await move(day(4), spacer(day(4)), { startMin: 8 * H })
    expect((await starts(day(2))).kawa).toBe(28 * H + 30)
    expect(await pick(day(1), spacer(day(1)), 'cancel')).toBe(true)
    await readAgain()
    expect(await Promise.all([1, 2, 3, 4].map((n) => starts(day(n))))).toEqual([{ kawa: 12 * H }, { spacer: 26 * H + 30, kawa: PLAN_MAX }, { kawa: 12 * H }, { spacer: 8 * H, kawa: 10 * H }])
    // The template itself has it so late, and so does the day it is called off on: the block after it stays – in the day's file and in the template.
    await undo()
    await withBlocks([ofTemplate('spacer', 26 * H + 30, { durationMin: 120 }), ofTemplate('kawa', null, { anchor: 'spacer' })])
    for (const n of [2, 4]) await put(day(n), { blocks: [] })
    await put(day(1), { blocks: [{ id: 'm2', name: 'Czytanie', categoryId: 'inne', startMin: null, anchor: spacer(day(1)), durationMin: 45, fixed: false, origin: 'user' }] })
    expect(await pick(day(1), spacer(day(1)), 'cancel')).toBe(true)
    await readAgain()
    expect(await starts(day(1))).toEqual({ Czytanie: PLAN_MAX, kawa: PLAN_MAX })
    expect(await starts(day(3))).toEqual({ kawa: PLAN_MAX })
  })

  it('odwołany blok ma w dniu następnym własny wpis i idzie tam „po” innym, odwołanym w tym dniu: blok „po” nim wraca, gdy oddasz dniu ten drugi', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    await withBlocks([ofTemplate('d', 8 * H), ofTemplate('e', null, { anchor: 'd' }), ofTemplate('b', null, { anchor: 'e' }), ofTemplate('a', 18 * H)])
    await move(own, of(own, 'e'), { startMin: null, anchor: of(own, 'a') })
    const raw = await fileOf(own)
    expect(await starts(own)).toEqual({ d: 8 * H, a: 18 * H, e: 19 * H, b: 20 * H })
    await put(own, { ...raw, cancelled: { [of(own, 'a')]: true } })
    expect(await pick(next, of(next, 'e'), 'cancel')).toBe(true)
    await readAgain()
    expect([await starts(own), await starts(addDays(t, 3))]).toEqual([{ d: 8 * H }, { d: 8 * H, b: 10 * H, a: 18 * H }])
    await put(own, { ...raw, cancelled: {} })
    expect(await starts(own)).toEqual({ d: 8 * H, a: 18 * H, e: 19 * H, b: 19 * H })
  })

  it('blok zapisany na stałe „po” innym, który w dniu następnym idzie z Twojej zmiany „po” nim, a obu tam nie ma: ma na ten dzień godzinę, więc oba są, gdy oddasz dniu blok, na który czekały', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    await withBlocks([ofTemplate('a', 8 * H), ofTemplate('b', null, { anchor: 'a' }), ofTemplate('c', 14 * H)])
    await move(own, of(own, 'c'), { startMin: null, anchor: of(own, 'b') })
    const raw = await fileOf(own)
    await put(own, { ...raw, cancelled: { [of(own, 'a')]: true } })
    expect(await starts(own)).toEqual({})
    await move(next, of(next, 'b'), { startMin: null, anchor: of(next, 'c') })
    expect(await pick(next, of(next, 'b'), 'hour')).toBe(true)
    await readAgain()
    expect(await starts(addDays(t, 3))).toEqual({ a: 8 * H, b: 15 * H, c: 14 * H })
    expect(await starts(own)).toEqual({ b: 15 * H, c: 16 * H })
    await put(own, { ...raw, cancelled: {} })
    expect(await starts(own)).toEqual({ a: 8 * H, b: 15 * H, c: 16 * H })
  })

  it('przestawiony blok w dniu następnym jest odwołany razem z blokiem „po” nim: ten drugi tam nie wraca, najwyżej przesuwa się wystąpienie serii', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    await saveRecord('series/seria.json', null, { schema: 1, id: 'seria', root: 'seria', start: t, until: null, count: null, archived: false, versions: [{ from: t, special: 'held', rule: { kind: 'daily' }, block: { categoryId: 'inne', name: 'Seria', startMin: 12 * H + 30, durationMin: 45, fixed: false } }] })
    const fixed = { fixed: true, durationMin: 90 }
    await withBlocks([ofTemplate('d', 7 * H + 30, { durationMin: 30 }), ofTemplate('e', null, { ...fixed, anchor: 'd' }), ofTemplate('a', null, { ...fixed, anchor: 'e' }), ofTemplate('b', 10 * H, { durationMin: 30, alongside: 'a', besideMin: 10 })])
    await move(own, of(own, 'b'), { startMin: 18 * H, alongside: null })
    await put(own, { ...(await fileOf(own)), wakeMin: 5 * H + 15, cancelled: { [of(own, 'e')]: true } })
    const was = await starts(own)
    expect(was).toEqual({ d: 6 * H + 45, b: 18 * H, Seria: 11 * H + 45 })
    await move(next, of(next, 'a'), { startMin: 9 * H + 30, anchor: null })
    await move(next, of(next, 'e'), { startMin: null, anchor: of(next, 'b') })
    expect(await pick(next, of(next, 'e'), 'hour')).toBe(true)
    await readAgain()
    // The hour of „e” there is a fixed one before the occurrence: the morning the earlier wake moved ends before it.
    expect(await starts(own)).toEqual({ ...was, Seria: 12 * H + 30 })
  })

  it('blok „po” odwołanym czeka w dniu też na wcześniejszy, którego dzień nie ma: wraca, gdy oddasz mu ten blok', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    await withBlocks(chain('a', 'b', 'c'))
    await put(own, { cancelled: { [of(own, 'a')]: true } })
    expect(await starts(own)).toEqual({})
    expect(await pick(next, of(next, 'b'), 'cancel')).toBe(true)
    await readAgain()
    expect(await starts(own)).toEqual({})
    expect(await starts(addDays(t, 3))).toEqual({ a: 8 * H, c: 10 * H })
    await put(own, { cancelled: {} })
    expect(await starts(own)).toEqual({ a: 8 * H, c: 9 * H })
    // The same of one the day's file holds (a note): its file has it after the block that comes back.
    await undo()
    await move(own, of(own, 'c'), { note: 'z mlekiem' })
    await put(own, { cancelled: { [of(own, 'a')]: true } })
    const file = read(paths.day(own))
    expect(await starts(own)).toEqual({})
    expect(await pick(next, of(next, 'b'), 'cancel')).toBe(true)
    await readAgain()
    expect(await starts(own)).toEqual({})
    await put(own, { cancelled: {} })
    expect(await starts(own)).toEqual({ a: 8 * H, c: 9 * H })
    await put(own, { cancelled: file.cancelled })
    await undo()
    await readAgain()
    expect((read(paths.day(own)).blocks as Array<{ anchor: string }>).map((b) => b.anchor)).toEqual([of(own, 'b')])
  })

  it('dzień, którego plik mówi tylko o rodzaju dnia, to nie dzień zmieniony ręcznie: nie dostaje osobnego miejsca, więc nowa godzina na stałe dochodzi i do niego – także w późniejszej wersji i w tygodniu z sesją USA godzinę wcześniej; odpowiedź o sesji szablonu to zmiana', async () => {
    const t = today()
    const day = (n: number) => addDays(t, n)
    const session = ofTemplate('sesja', 15 * H + 30, { categoryId: 'sesja', durationMin: 90, fixed: true, session: { id: 'proba', zone: 'America/New_York', markets: ['NYSE'], days: Array(7).fill('yes') } })
    const blocks = [session, ofTemplate('nagranie', null, { anchor: 'session:proba' }), ofTemplate('spacer', null, { anchor: 'nagranie' })]
    await updateRecord(REL, (raw) => ({ ...raw, versions: Object.fromEntries(['2026-01-01', day(2)].map((from) => [from, { blocks, budgetMin: null, maxMin: null }])) }))
    // The files of the days say their type; one more – no session that day.
    for (let n = 1; n <= 6; n++) write(paths.day(day(n)), { schema: 1, date: day(n), dayType: 'zwykly', blocks: [], ...(n === 3 ? { sessions: { proba: 'no' } } : {}) })
    await readAgain()
    const at = () => Promise.all([1, 2, 3, 4, 5, 6].map(async (n) => (await starts(day(n))).spacer))
    expect(await at()).toEqual([18 * H, 18 * H, undefined, 17 * H, 17 * H, 17 * H])
    expect(await pick(day(1), of(day(1), 'nagranie'), 'cancel')).toBe(true)
    await readAgain()
    expect(await at()).toEqual([18 * H, 18 * H, undefined, 18 * H, 18 * H, 18 * H])
    await move(day(1), spacer(day(1)), { startMin: 19 * H })
    expect(await pick(day(1), spacer(day(1)), 'hour')).toBe(true)
    await readAgain()
    expect(await at()).toEqual(Array(6).fill(19 * H))
  })

  it('dzień z samą inną pobudką i dzień z samym odwołanym blokiem to dni zmienione ręcznie: w późniejszej wersji mają osobne miejsce od aplikacji, a nowa godzina na stałe dochodzi i do nich', async () => {
    const t = today()
    const day = (n: number) => addDays(t, n)
    const blocks = [ofTemplate('g', 11 * H), ofTemplate('a', null, { anchor: 'g', durationMin: 30 }), ofTemplate('obiad', 12 * H, { fixed: true, durationMin: 30 }), ofTemplate('b', null, { anchor: 'a' })]
    await updateRecord(REL, (raw) => ({ ...raw, versions: Object.fromEntries(['2026-01-01', day(2)].map((from) => [from, { blocks, budgetMin: null, maxMin: null }])) }))
    await put(day(3), { wakeMin: 7 * H + 30 })
    await put(day(4), { cancelled: { [of(day(4), 'g')]: true } })
    const at = () => Promise.all([1, 2, 3, 4].map(async (n) => (await starts(day(n))).b))
    const was = await at()
    expect(was).toEqual([12 * H + 30, 12 * H + 30, 14 * H, undefined])
    expect(await pick(day(1), of(day(1), 'a'), 'cancel')).toBe(true)
    await readAgain()
    expect(await at()).toEqual(was)
    await move(day(1), of(day(1), 'b'), { startMin: 16 * H })
    expect(await pick(day(1), of(day(1), 'b'), 'hour')).toBe(true)
    await readAgain()
    expect(await at()).toEqual(Array(4).fill(16 * H))
  })

  it('dzień ma własną kopię odwołanego bloku (notatkę): blok „po” nim czeka dalej na nią, a nie na wcześniejszy – po „Cofnij” usunięcia wcześniejszego wracają oba, jeden po drugim', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    await withBlocks(chain('a', 'b', 'c'))
    for (const id of ['b', 'c']) await move(own, of(own, id), { note: 'inna' })
    await removeDayBlock(own, await fileOf(own), (await dayOf(own)).ctx.plan.find((x) => x.id === of(own, 'a'))!, true, 'a')
    const back = toasts().findLast((x) => x.action?.label === 'Cofnij')!.action!
    const file = await fileOf(own)
    expect(await starts(own)).toEqual({})
    expect(await pick(next, of(next, 'b'), 'cancel')).toBe(true)
    await readAgain()
    expect(await fileOf(own)).toEqual(file)
    await back.run()
    await readAgain()
    expect(await starts(own)).toEqual({ a: 8 * H, b: 9 * H, c: 10 * H })
  })

  it('odwołany blok czekał w dniu na sesję z odpowiedzią „nie”: blok „po” nim – z szablonu i z notatką tego dnia – wraca z odpowiedzią „tak”', async () => {
    const t = today()
    const [next, own] = [addDays(t, 1), addDays(t, 2)]
    const session = ofTemplate('sesja', 15 * H + 30, { categoryId: 'sesja', durationMin: 90, fixed: true, session: { id: 'proba', zone: 'America/New_York', markets: ['NYSE'], days: Array(7).fill('yes') } })
    for (const [noted, anchor] of [[false, 'session:proba'], [true, 'session:proba'], [true, 'sesja']] as const) {
      await withBlocks([session, ofTemplate('b', null, { anchor }), ofTemplate('c', null, { anchor: 'b' })])
      await put(own, { blocks: [], sessions: NO_SESSIONS })
      if (noted) await move(own, of(own, 'c'), { note: 'z mlekiem' })
      await put(own, { sessions: { ...NO_SESSIONS, proba: 'no' } })
      expect(await starts(own)).toEqual({})
      expect(await pick(next, of(next, 'b'), 'cancel')).toBe(true)
      await readAgain()
      expect(await starts(own)).toEqual({})
      await put(own, { sessions: { ...NO_SESSIONS, proba: 'yes' } })
      expect((await starts(own)).c, `${anchor}, ${noted ? 'notatka' : 'z szablonu'}`).toBe(17 * H)
      await undo()
    }
  })

  it('odpowiedź o sesji z Ustawień (nie szablonu), po której stoi blok szablonu, to też zmiana ręczna: po odwołaniu tego bloku następny stoi w tym dniu tam, gdzie stał', async () => {
    const t = today()
    const own = addDays(t, 2)
    const { id } = DEFAULT_SESSIONS[0]!
    await withBlocks([ofTemplate('b', null, { anchor: `session:${id}` }), ofTemplate('c', null, { anchor: 'b' })])
    await put(own, { sessions: { ...NO_SESSIONS, [id]: 'yes' } })
    const was = (await starts(own)).c
    expect(was).toBe(12 * H)
    expect(await pick(own, of(own, 'b'), 'cancel')).toBe(true)
    await readAgain()
    expect((await starts(own)).c).toBe(was)
  })

  it('jutro nie ma ani odwołanego, ani bloku po nim: „Szablony” od jutra mówią, od kiedy ten blok (i dalszy w łańcuchu) jest', async () => {
    const t = today()
    const next = addDays(t, 1)
    await withBlocks([ofTemplate('obiad', 12 * H, { fixed: true }), ofTemplate('spacer', 13 * H), ofTemplate('kawa', null, { anchor: 'spacer' }), ofTemplate('radio', null, { anchor: 'kawa' })])
    await put(next, { cancelled: { [spacer(next)]: true } })
    expect(await pick(t, spacer(t), 'cancel')).toBe(true)
    await readAgain()
    expect(await starts(next)).toEqual({ obiad: 12 * H })
    expect(await starts(addDays(t, 2))).toEqual({ obiad: 12 * H, kawa: 14 * H, radio: 15 * H })
    const { blocks } = useData.getState().templates.find((x) => x.id === TPL)!.versions[0]!
    const says = (from: string) => datedBlocks(blocks, from).map((x) => [x.block.name, x.date, x.out])
    expect(says(next)).toEqual([['kawa', addDays(t, 2), false], ['radio', addDays(t, 2), false]])
    expect(says(addDays(t, 2))).toEqual([])
  })

  it('dzień bez odwołanego i bez bloku po nim jest ostatnim dniem wersji: „Szablony” podają pierwszy dzień następnej wersji, która ten blok ma', async () => {
    const t = today()
    const [last, later] = [addDays(t, 2), addDays(t, 3)]
    const blocks = [ofTemplate('spacer', 13 * H), ofTemplate('kawa', null, { anchor: 'spacer' })]
    await updateRecord(REL, (raw) => ({ ...raw, versions: Object.fromEntries(['2026-01-01', later].map((from) => [from, { blocks, budgetMin: null, maxMin: null }])) }))
    await put(last, { cancelled: { [spacer(last)]: true } })
    expect(await pick(addDays(t, 1), spacer(addDays(t, 1)), 'cancel')).toBe(true)
    await readAgain()
    expect([await starts(last), await starts(later)]).toEqual([{}, { kawa: 14 * H }])
    const [shown, after] = useData.getState().templates.find((x) => x.id === TPL)!.versions
    const says = (next: typeof after) => datedBlocks(shown!.blocks, last, next).map((x) => [x.block.name, x.date, x.out])
    expect(says(after)).toEqual([['kawa', later, false]])
    // A next version without it: no day to name.
    expect(says({ ...after!, blocks: after!.blocks.filter((b) => b.id !== 'kawa') })).toEqual([])
  })

  it('kopia szablonu z miejscem „po” bloku, którego wersja już nie ma: te same dni co oryginał – także po odczycie z pliku', async () => {
    const t = today()
    const day = (n: number) => addDays(t, n)
    const kawa = (steps: Array<{ until: string; anchor: string }>) => ({ placeFrom: { steps: steps.map((s) => ({ until: s.until, place: { startMin: null, anchor: s.anchor, alongside: null, besideMin: 0 } })), after: { startMin: 9 * H, anchor: null, alongside: null, besideMin: 0 } } })
    const blocks = [ofTemplate('spacer', 13 * H), ofTemplate('kawa', 9 * H, kawa([{ until: day(4), anchor: 'spacer' }]))]
    await updateRecord(REL, (raw) => ({ ...raw, versions: { '2026-01-01': { blocks: [ofTemplate('spacer', 13 * H)], budgetMin: null, maxMin: null }, [day(2)]: { blocks, budgetMin: null, maxMin: null } } }))
    await put(day(3), { cancelled: { [spacer(day(3))]: true } })
    expect(await pick(day(1), spacer(day(1)), 'cancel')).toBe(true)
    await readAgain()
    const template = (id: string) => useData.getState().templates.find((x) => x.id === id)!
    await saveRecord(paths.record('template', 'kopia'), null, templateJson(copiedTemplate(template(TPL), 'kopia', 'Kopia')))
    await readAgain()
    /** The blocks a day of the template alone has, with their hours. */
    const made = (id: string, date: string) => createDay({ date, changes: [], templates: [{ ...template(id), archived: false }], lectures: [], series: [], dayFile: dayFileFrom({ dayType: 'zwykly', sessions: NO_SESSIONS }, date), holidays: marketDay, at: null }).blocks.map((b) => [b.name, b.startMin])
    for (const id of [TPL, 'kopia']) expect([2, 3, 4].map((n) => made(id, day(n))), id).toEqual([[['kawa', 14 * H]], [], [['kawa', 9 * H]]])
  })

  it('próba losowa: jedna–trzy zmiany na stałe pod rząd, w każdym dniu zmienionym ręcznie plan przed i po; potem „Cofnij”', { timeout: Math.max(120_000, SEEDS * 2_000) }, async () => {
    const count: ProbeCount = { changes: { hour: 0, add: 0, cancel: 0 }, days: 0, hidden: 0, series: 0, headless: 0 }
    const folder = hubs[0]!.service!.folder
    await saveRecord(REL, read(REL), null)
    const known = (rel: string) => (existsSync(join(dir, rel)) ? read(rel) : null)
    const app = {
      today: today(),
      // Today is made already (`makeToday`) from another template.
      withToday: false,
      read: known,
      // A record of a list by the app itself (the folder trusts what it wrote), a day's file as another computer writes it.
      write: (rel: string, v: Record<string, unknown>) => (rel.startsWith('days/') ? write(rel, v) : saveRecord(rel, known(rel), v)),
      settle: async () => {
        await folder.check()
        await reloadData()
      },
      day: async (d: string) => ({ ctx: (await dayOf(d)).ctx, file: await fileOf(d) }),
      pick,
      undo
    }
    const seeds = SEEDS ? Array.from({ length: SEEDS }, (_, i) => i + 1) : PROBE_SEEDS
    const problems: string[] = []
    for (const seed of seeds) problems.push(...(await probe(app, seed, count)))
    expect(problems).toEqual([])
    if (!SEEDS) expect(Math.min(...Object.values(count.changes)), JSON.stringify(count)).toBeGreaterThan(5)
  })
})

describe('drugi komputer (D1119)', () => {
  it('ta sama zmiana z dawnego widoku na drugim komputerze: godzina, blok i odwołanie – bez pytania, w pliku raz', async () => {
    const t = today()
    const b = await computer('pcb')
    for (const kind of ['hour', 'add', 'cancel']) {
      await sit(hubs[0]!)
      if (kind === 'hour') await move(t, spacer(t), { startMin: 15 * H })
      const id = kind === 'add' ? 'm1' : spacer(t)
      // B looks at the day before A writes – and clicks after it.
      await b.service!.folder.check()
      await sit(b)
      const late = (await offers(t, id)).find((o) => o.kind === kind)!
      const rdB = window_()
      await sit(hubs[0]!)
      expect(await pick(t, id, kind)).toBe(true)
      const after = JSON.stringify((read(REL).versions as object))
      ;(globalThis as unknown as { window: { rd: RdApi } }).window = { rd: rdB }
      expect(await late.run()).toBe(true)
      expect(JSON.stringify(read(REL).versions as object)).toBe(after)
      await b.service!.folder.check()
      expect(b.service!.folder.queue.questions()).toEqual([])
      expect(b.service!.folder.copyConflicts.size).toBe(0)
    }
    expect(toasts().filter((x) => x.kind === 'error')).toEqual([])
  })
})
