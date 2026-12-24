/**
 * „Na stałe w szablonie” (D1119) na prawdziwym folderze danych, przez zapis okna (`features/plan/permanent.ts`): godzina, nowy i odwołany blok w szablonie od
 * daty, dymek ze słowami i „Cofnij” dopiero po zapisie; „Cofnij” oddaje całość (szablon, dzień, załącznik) także po późniejszej zmianie innego bloku; zapis
 * spotkany ze zmianą z innego komputera nie zostawia dnia bez bloku; ta sama zmiana na drugim komputerze – bez pytania. „Dziś” jest założone przez
 * prowadzącego (`day.create` w logu, jak po 4:00), dni następne powstają z szablonu.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { EditEntry, EditOutcome, RawRecord, RdApi } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { createDay, templateBlockId } from '@shared/engine/createDay'
import { groupOf, plannedStart } from '@shared/engine/parallel'
import { horizonDay } from '@shared/engine/week'
import { plDayMonth } from '@shared/format'
import { attachmentJson, attachmentRel } from '@shared/model/attachment'
import { dayFileFrom, type PlanBlock, type Template } from '@shared/model/plan'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import type { DayContext, DayState } from '@shared/engine/day'
import { parkedItems } from '@shared/engine/parked'
import { DataHub } from '../../src/main/data/hub'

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
const { reloadData, updateRecord, useData } = await load<{
  reloadData: () => Promise<void>
  updateRecord: (rel: string, fn: (raw: RawRecord) => RawRecord) => Promise<unknown>
  useData: { getState: () => { templates: Template[] } }
}>('../../src/renderer/store/data')
const { countedDay } = await load<{ countedDay: (date: string, base: RawRecord | null) => Promise<DayModel | null> }>('../../src/renderer/store/day')
const { useUi } = await load<{ useUi: { getState: () => { toasts: Toast[] }; setState: (s: { toasts: Toast[] }) => void } }>('../../src/renderer/store/ui')
const { patchDayBlock } = await load<{ patchDayBlock: (date: string, seen: RawRecord | null, b: PlanBlock, patch: Partial<PlanBlock>) => Promise<unknown> }>('../../src/renderer/features/today/dayActions')
const { permanentOfDay, permanentOffers } = await load<{
  permanentOfDay: (model: DayModel, b: PlanBlock, today: string, state: string, templates: Template[]) => object
  permanentOffers: (j: object, ask: { date: string; id: string; state: string; today: string }) => Offer[]
}>('../../src/renderer/features/plan/permanent')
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
const spacer = (date: string) => templateBlockId(date, TPL, 'spacer')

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
    expect(sent.at(-1)!.map((e) => [e.rel, e.after])).toEqual([[REL, undefined], ...[t, edited, own, kept].map((d) => [paths.day(d), [0]])])
    expect(await hours(edited)).toEqual({ obiad: 12 * H, kawa: 14 * H })
    expect((await dayOf(edited)).ctx.plan.find((b) => b.id === kawa(edited))).toMatchObject({ note: 'z mlekiem' })
    expect(await hours(own)).toEqual({ obiad: 12 * H, kawa: 14 * H, 'Mój po spacerze': 14 * H, Podcast: 13 * H })
    // The day that keeps its own „Spacer” stays whole – „Kawa” still after it (its file takes it over).
    expect(was[2]).toMatchObject({ spacer: 10 * H, kawa: 'po spacer', 'Mój po spacerze': 'po spacer' })
    expect(await hours(kept)).toEqual(was[2])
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
  async function group(more: Array<Record<string, unknown>> = []): Promise<void> {
    await updateRecord(REL, (raw) => ({
      ...raw,
      versions: { '2026-01-01': { ...(raw.versions as Record<string, object>)['2026-01-01'], blocks: [ofTemplate('spacer', 13 * H), ...['kawa', 'radio'].map((id) => ofTemplate(id, 13 * H, { alongside: 'spacer' })), ...more] } }
    }))
  }
  const of = (d: string, id: string) => templateBlockId(d, TPL, id)
  const wash = ofTemplate('pranie', 13 * H, { alongside: 'spacer' })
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

  it('dzień, w którym sam pierwszy blok grupy jest zmieniony ręcznie, nie zmienia się wcale – po odwołaniu i po zapisie godziny z innego dnia', async () => {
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
    expect(await days()).toEqual(was)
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
    await updateRecord(REL, (raw) => ({
      ...raw,
      versions: { '2026-01-01': { ...(raw.versions as Record<string, object>)['2026-01-01'], blocks: [ofTemplate('obiad', 12 * H), ofTemplate('spacer', null, { anchor: 'obiad' }), ofTemplate('kawa', null, { anchor: 'spacer' })] } }
    }))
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
