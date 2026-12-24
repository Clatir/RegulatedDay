/**
 * A request from „Do Skrzynki” in the data folder (D1122): „Imię: treść” saved as a request of that person with its „Cofnij”, nothing new for an
 * unknown name, „+ Prośba do kolejki” (`asRequest`), the block of „@jutro 15:00”, a pasted list; the bar's field through the widget's actions.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { dayFileFrom } from '@shared/model/plan'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { logicalDayOf, placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { barLines, CLICK_UNDO_MS } from '@shared/widget'
import { DataHub } from '../../src/main/data/hub'
import { WidgetEngine } from '../../src/main/widget'

let root: string
let dir: string
let hub: DataHub
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-request-'))
  dir = join(root, 'data')
  mkdirSync(dir, { recursive: true })
})
afterEach(async () => {
  await hub.close('quit')
  vi.useRealTimers()
  rmSync(root, { recursive: true, force: true })
})

const PEOPLE = [{ id: 'ola', name: 'Ola', archived: false }, { id: 'old', name: 'Basia', archived: true }]

/** `plain` – 15:00 of an ordinary day without blocks and sessions, at whatever hour the test runs: the lines of the day are the test's own. */
async function open(rd: Record<string, unknown> = {}, plain = false): Promise<DataHub> {
  if (plain) vi.useFakeTimers({ toFake: ['Date'], now: placeLogical(today(), 15 * 60) })
  const day = { rel: paths.day(today()), value: { schema: 1, date: today(), dayType: 'zwykly', wakeMin: 7 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [] } }
  await DataHub.createFirst(dir, [{ rel: 'rd.json', value: { schema: 1, people: PEOPLE, ...rd } }, ...(plain ? [day] : [])], 'pca', 0)
  hub = new DataHub({ userData: join(root, 'appdata'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.72.0', runId: 'run', holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
  expect(await hub.open(dir)).toBe(true)
  return hub
}

const file = (rel: string) => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as Record<string, unknown>
const saved = (id: string) => file(paths.record('request', id))
const requests = (): Array<Record<string, unknown>> => {
  const folder = join(dir, paths.record('request', 'x'), '..')
  return existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(folder, f), 'utf8')) as Record<string, unknown>) : []
}
const today = () => logicalDayOf(Date.now())

/** The bar's engine over the hub, as the main process has it; `lines` – two quiet lines of the day before anything else (a failed backup, the battery). */
function engine(o: { lines?: boolean; phone?: boolean } = {}) {
  const opened: string[] = []
  const clock = { now: Date.now(), away: false }
  const w = new WidgetEngine({
    folder: () => (clock.away ? null : hub.service!.folder),
    timer: (click) => hub.timer(click),
    edit: (entries) => hub.edit(entries),
    answer: (id, a, value) => hub.answer(id, a, value),
    seen: async () => 0,
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: true, hardEnd: true, reserve: true, reminders: true }),
    notify: () => true,
    showMain: () => undefined,
    emit: () => undefined,
    log: () => undefined,
    now: () => clock.now,
    mono: () => clock.now,
    batterySaver: () => o.lines === true,
    backup: () => (o.lines ? { failed: { error: 'plik zajęty' } } : null),
    quickAdd: (title, like, asRequest) => hub.quickAdd(title, { like, asRequest }),
    quickUndo: (batch) => hub.quickUndo(batch),
    quickAsRequest: () => opened.push('prośba'),
    openQuick: () => opened.push('okienko'),
    ...(o.phone ? { phone: true } : {})
  })
  return { w, clock, opened }
}

describe('szybki zapis: prośba „Imię: treść”', () => {
  it('„Ola: sprawdzić umowę 10m @jutro” – prośba Oli w „Skrzynce”, „Cofnij” zdejmuje ją w całości', async () => {
    await open()
    const r = await hub.quickAdd('Ola: sprawdzić umowę 10m @jutro')
    expect(r).toMatchObject({ ok: true, request: true, title: 'Ola – sprawdzić umowę' })
    expect(r.batch).toBeTruthy()
    expect(saved(r.id!)).toMatchObject({ kind: 'request', person: 'ola', note: 'sprawdzić umowę', estimateMin: 10, doDate: addDays(today(), 1), list: 'inbox', state: 'queued' })
    expect(await hub.quickUndo(r.batch)).toEqual({ ok: true, error: null, undone: 1, kept: 0 })
    expect(requests()).toEqual([])
  })

  it('bez czasu – 15 min jak „+ Prośba”; nieznane i zarchiwizowane imię – zadanie, na listę osób nic nie dochodzi', async () => {
    await open()
    const ola = await hub.quickAdd('Ola: klucze')
    expect(saved(ola.id!)).toMatchObject({ kind: 'request', estimateMin: 15 })
    for (const title of ['Kasia: oddać książkę', 'Basia: kot', 'Uwaga: gaz', '10:30 dentysta', 'https://example.com/a']) {
      const r = await hub.quickAdd(title)
      expect(r).not.toHaveProperty('request')
      expect(r).not.toHaveProperty('batch')
      expect(saved(r.id!)).toMatchObject({ kind: 'task', title, person: null })
    }
    expect(file('rd.json').people).toEqual(PEOPLE)
  })

  it('samo imię – nic nie zapisane; pole prośby („+ Prośba do kolejki”) – prośba bez osoby; moduł „Prośby” wyłączony – zadanie', async () => {
    await open({ general: { modules: { requests: false } } })
    expect(await hub.quickPeople()).toEqual({ on: false, people: [{ id: 'ola', name: 'Ola' }] })
    const task = await hub.quickAdd('Ola: klucze')
    expect(saved(task.id!)).toMatchObject({ kind: 'task', title: 'Ola: klucze' })
    expect(await hub.quickAdd('Ola:', { asRequest: true })).toMatchObject({ ok: false, error: 'Wpisz, co zapisać.' })
    const none = await hub.quickAdd('paczka', { asRequest: true })
    expect(saved(none.id!)).toMatchObject({ kind: 'request', person: null, note: 'paczka' })
    expect(none).toMatchObject({ request: true, title: 'bez osoby – paczka' })
  })

  it('„Ola: telefon @jutro 15:00” – prośba z blokiem na osi jutra; „Cofnij” zdejmuje obie rzeczy', async () => {
    await open()
    const day = addDays(today(), 1)
    const r = await hub.quickAdd('Ola: telefon @jutro 15:00')
    expect(r).toMatchObject({ ok: true, request: true, placed: 'jutro 15:00' })
    const blocks = () => (existsSync(join(dir, paths.day(day))) ? dayFileFrom(file(paths.day(day)), day).blocks : [])
    expect(blocks()).toMatchObject([{ startMin: 900, requests: [r.id] }])
    await hub.quickUndo(r.batch)
    expect(blocks()).toEqual([])
    expect(requests()).toEqual([])
  })

  it('wklejona lista: linie z imieniem to prośby, reszta zadania', async () => {
    await open()
    expect(await hub.quickAddMany(['Ola: klucze', 'Chleb'])).toMatchObject({ ok: true, count: 2 })
    expect(requests().map((x) => [x.kind, x.person ?? null]).sort()).toEqual([['request', 'ola'], ['task', null]])
  })

  it('pole paska: prośba z linią „Cofnij”; „quickAsRequest” idzie tylko z tytułem wysłanym zaraz po niej; okienko z paska pulpitu tylko z kliknięcia paska', async () => {
    await open()
    const { w, clock, opened } = engine()
    await w.refresh()
    await w.act('quickAsRequest', undefined, 'main')
    await w.act('quickAdd', 'paczka', 'main')
    const line = w.current().lines.find((l) => l.id.startsWith('clickUndo:request:'))!
    expect(line).toMatchObject({ text: 'Dodano prośbę: bez osoby – paczka', actions: [{ id: 'undo', label: 'Cofnij' }] })
    expect(requests()).toMatchObject([{ kind: 'request', person: null, note: 'paczka' }])
    await w.act('line', `${line.id}|undo`, 'main')
    expect(requests()).toEqual([])
    clock.now += 1_000
    await w.act('quickAdd', 'Chleb', 'main')
    expect(requests()).toMatchObject([{ kind: 'task', title: 'Chleb' }])
    await w.act('quickOpen', 'request', 'main')
    expect(opened).toEqual([])
    clock.now += 1_000
    await w.act('quickOpen', 'request', 'bar')
    expect(opened).toEqual(['prośba', 'okienko'])
    clock.now += 1_000
    await w.act('quickOpen', undefined, 'bar')
    expect(opened).toEqual(['prośba', 'okienko', 'okienko'])
  })

  it('pole paska przy dwóch liniach dnia i w „Mniej pytań”: „Dodano prośbę: … · Cofnij” stoi pierwsze przez 10 s, potem na swoim miejscu; nowsze kliknięcie przed nią', async () => {
    await open({}, true)
    const { w, clock } = engine({ lines: true })
    await w.refresh()
    const day = w.current().lines.map((l) => l.id)
    expect(barLines(w.current().lines, false).shown.map((l) => l.id)).toEqual(['sync:backup', expect.stringMatching(/^battery:/)])
    await w.act('quickAdd', 'Chleb', 'main')
    expect(w.current().note).toMatchObject({ text: 'Dodano do Skrzynki: Chleb' })
    await w.act('quickAdd', 'Ola: klucze', 'main')
    expect(w.current().note).toBeNull()
    const [fresh] = w.current().lines
    expect(fresh).toMatchObject({ id: expect.stringMatching(/^clickUndo:request:/), text: 'Dodano prośbę: Ola – klucze', actions: [{ id: 'undo', label: 'Cofnij' }] })
    expect(barLines(w.current().lines, false).shown[0]).toBe(fresh)
    // „Mniej pytań” – one row only: the newer click's own line, then the request's.
    clock.now += 1_000
    await w.act('fewer', undefined, 'main')
    expect(w.current().quiet).toBe(true)
    expect(w.current().lines.slice(0, 2).map((l) => l.id)).toEqual([expect.stringMatching(/^clickUndo:fewer:/), fresh!.id])
    clock.now += 1_000
    await w.act('quickAdd', 'Ola: paczka', 'main')
    expect(barLines(w.current().lines, true).shown.map((l) => l.text)).toEqual(['Dodano prośbę: Ola – paczka'])
    // Its 10 s over: after the day's lines, its „Cofnij” still working there.
    clock.now += CLICK_UNDO_MS
    await w.refresh()
    const rest = w.current().lines.map((l) => l.id)
    expect(rest).toEqual([...day, expect.stringMatching(/^quick:/)])
    await w.act('line', `${rest.at(-1)}|undo`, 'main')
    expect(requests().map((r) => r.note || r.title).sort()).toEqual(['Chleb', 'klucze'])
    expect(w.current().lines.map((l) => l.id)).toEqual(day)
  })

  it('„Odcinam się”: prośba z pola ma linię z „Cofnij” (tylko ją), po „Wracam” linia stoi dalej; bez policzonego dnia mówi to pasek', async () => {
    await open({}, true)
    const { w, clock } = engine({ lines: true })
    await w.refresh()
    await w.act('cutOff', undefined, 'main')
    expect(w.current()).toMatchObject({ hidden: true, lines: [] })
    for (const title of ['klucze', 'paczka']) {
      clock.now += 1_000
      await w.act('quickAsRequest', undefined, 'main')
      await w.act('quickAdd', title, 'main')
    }
    expect(w.current().lines.map((l) => l.text)).toEqual(['Dodano prośbę: bez osoby – paczka'])
    await w.act('line', `${w.current().lines[0]!.id}|undo`, 'main')
    expect(w.current()).toMatchObject({ hidden: true, lines: [], note: { text: 'Cofnięto 1 sprawę', ok: true } })
    expect(requests()).toMatchObject([{ note: 'klucze' }])
    clock.now += 1_000
    await w.act('quickAdd', 'Ola: rower', 'main')
    clock.now += CLICK_UNDO_MS
    await w.refresh()
    expect(w.current().lines).toEqual([])
    await w.act('back', undefined, 'main')
    expect(w.current().lines.at(-1)).toMatchObject({ id: expect.stringMatching(/^quick:/), text: 'Dodano prośbę: Ola – rower' })

    clock.away = true
    await w.refresh()
    await w.act('quickAdd', 'Ola: rower', 'main')
    expect(w.current()).toMatchObject({ day: null, note: { text: 'Dodano prośbę: Ola – rower', ok: true } })
  })

  it('telefon: linia prośby mówi, kiedy ją dodano (`said` – wiersz pod zwiniętą linią), przez 10 s – także w „Odcinam się”', async () => {
    await open({}, true)
    const { w, clock } = engine({ phone: true })
    await w.refresh()
    const said = () => w.current().lines.filter((l) => l.said != null).map((l) => [l.text, l.said])
    await w.act('quickAdd', 'Ola: klucze', 'main')
    expect(said()).toEqual([['Dodano prośbę: Ola – klucze', clock.now]])
    clock.now += CLICK_UNDO_MS
    await w.refresh()
    expect(said()).toEqual([])
    await w.act('cutOff', undefined, 'main')
    clock.now += CLICK_UNDO_MS
    await w.act('quickAdd', 'Ola: paczka', 'main')
    expect(w.current().hidden).toBe(true)
    expect(said()).toEqual([['Dodano prośbę: Ola – paczka', clock.now]])
  })

  it('dwie osoby o tym samym imieniu bez polskich znaków i nazwa z dwukropkiem: prośba idzie do tej, której imię stoi w polu', async () => {
    const people = [{ id: 'l1', name: 'Łukasz', archived: false }, { id: 'l2', name: 'Lukasz', archived: false }, { id: 'f', name: 'Firma: Marek', archived: false }]
    await open({ people })
    for (const [title, person] of [['Lukasz: rower', 'l2'], ['Łukasz: rower', 'l1'], ['Firma: Marek: paczka', 'f']] as const) {
      const r = await hub.quickAdd(title)
      expect([title, saved(r.id!).kind, saved(r.id!).person]).toEqual([title, 'request', person])
    }
  })
})
