// @vitest-environment jsdom
/**
 * D1104 on a day already made: „zmień na regeneracyjny” of the morning's row after a „zjazd” logs the change of type (the future flexible work
 * parked), and „Cofnij” takes the whole change back – an „undo” of each event it wrote. The events go through the real data folder, which
 * takes from a window only its own kinds. „zostaw” – chosen beforehand (D1108) – only answers the row; the change goes in with „Zatwierdź”.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { act } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DataView, EditEntry, EditOutcome, EventIn, RawRecord, RdApi, TimerResult } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { putBlock } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { createDay } from '@shared/engine/createDay'
import { computeDay, type DayContext } from '@shared/engine/day'
import { daySnapshotOf, type AnyEvent } from '@shared/model/events'
import { derivedId } from '@shared/model/ids'
import { dayFileFrom } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { toRegenDay } from '@renderer/features/today/regenDay'
import { saveTypeChange } from '@renderer/features/today/typeChangeSave'
import { useData } from '@renderer/store/data'
import { PLAN_CHANGED_TEXT } from '@renderer/store/dayUndo'
import type { DayModel } from '@renderer/store/day'
import { NO_MEMORY, useUi } from '@renderer/store/ui'
import { block, Scenario } from '../unit/engine/dsl'
import { click as clickOn, openMorning, q as row, undoLast, until as untilDrawn, type Morning } from './morningFolder'

/** The real data folder of the main process – loaded by its path (its types belong to the node project, not this one's). */
interface Folder {
  userEvents(drafts: ReadonlyArray<Record<string, unknown>>): Promise<string[]>
  undoTypeChange(day: string, ids: readonly string[]): Promise<{ ok: boolean; why: string | null; code?: TimerResult['code'] }>
  readDay(day: string): Promise<{ events: AnyEvent[] }>
  append(e: Record<string, unknown>): void
}
const FOLDER = '../../src/main/data/folder'
const FSIO = '../../src/main/data/fsio'
const { DataFolder } = (await import(/* @vite-ignore */ FOLDER)) as { DataFolder: { open(o: Record<string, unknown>): Promise<Folder> } }
const { nodeFs } = (await import(/* @vite-ignore */ FSIO)) as { nodeFs: unknown }

const DATE = '2026-10-21'
const YESTERDAY = '2026-10-20'

let sent: EditEntry[][] = []
let logged: EventIn[][] = []
let files: Record<string, RawRecord | null> = {}
let dir = ''
let folder: Folder | null = null
let now = 0
let ctx: DayContext
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollIntoView ??= () => undefined
})
beforeEach(() => {
  sent = []
  logged = []
  // The folder's day files, as the edits leave them.
  files = { [YESTERDAY]: { schema: 1, date: YESTERDAY, dayType: 'zjazd-stacjonarny' } }
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, files[d] ?? null])),
    dayData: async (date: string) => ({ date, dayFile: null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }),
    caseDays: async () => ({ files: {}, gone: {}, begun: {} }),
    edit: async (entries) => {
      sent.push(entries)
      for (const e of entries)
        if (e.rel === paths.day(DATE)) files[DATE] = e.remove ? null : e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, files[DATE] ?? {})
      return entries.map(() => ({ status: 'applied' }) as EditOutcome)
    },
    logEvents: async (list) => (logged.push(list), folder!.userEvents(list as unknown as Array<Record<string, unknown>>)),
    undoTypeChange: async (day, ids) => {
      const r = await folder!.undoTypeChange(day, ids)
      return r.ok ? { ok: true, why: null, confirm: null } : { ok: false, why: r.why, confirm: null, ...(r.code ? { code: r.code } : {}) }
    }
  }
  ;(window as unknown as { rd: unknown }).rd = new Proxy(rd as Record<string, unknown>, { get: (t, k: string) => t[k] ?? (async () => null) })
  useData.setState({ rd: rdFrom({}), templates: [], lectures: [], seriesPlans: [], view: { today: DATE, allDay: [], computers: [] } as unknown as DataView, allDay: [] })
  useUi.setState({ page: 'today', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY, focus: null })
})
afterEach(() => {
  document.body.innerHTML = ''
  if (dir) rmSync(dir, { recursive: true, force: true })
  dir = ''
  folder = null
})

/** Waits for a condition (the folder reads and writes real files). */
async function until(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 400 && !ok(); i++) await act(async () => void (await new Promise((r) => setTimeout(r, 5))))
  expect(ok()).toBe(true)
}
const texts = () => useUi.getState().toasts.map((t) => t.text)
const undo = () => useUi.getState().toasts.filter((t) => t.action?.label === 'Cofnij').at(-1)!

/** The scenario's day in a real data folder, at `time`, and the model the window would show of it. */
async function made(s: Scenario, time: string): Promise<DayModel> {
  dir = mkdtempSync(join(tmpdir(), 'rd-regen-'))
  const log = join(dir, 'data', paths.log(DATE, 'pca'))
  mkdirSync(dirname(log), { recursive: true })
  now = s.at(time)
  ctx = s.contextAt(now)
  writeFileSync(log, ctx.events.map((e) => `${JSON.stringify(e)}\n`).join(''))
  folder = await DataFolder.open({ fs: nodeFs, dataDir: join(dir, 'data'), stateDir: join(dir, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '1.70.0', clock: { wall: () => now, mono: () => now }, holidays: marketDay, oneDriveRunning: () => true })
  return { date: DATE, fromLog: true, state: s.state(time), ctx, snapshot: ctx.snapshot, dayFile: null, data: { dayFile: null }, energy: { known: false, checkinAt: 1, warnings: [] } } as unknown as DayModel
}

/** The day as the folder's log says it now: the type, the maximum, the end of work, and per block parked / ended. */
async function dayNow() {
  const state = computeDay({ ...ctx, events: (await folder!.readDay(DATE)).events, now })
  return {
    type: state.facts.snapshots.at(-1)?.dayType ?? ctx.snapshot.dayType,
    max: state.boundary.max,
    workEnds: state.facts.workEnds.length,
    blocks: ['a', 'p'].map((id) => [id, state.facts.blocks.get(id)?.parkedAt ?? null, state.facts.blocks.get(id)?.endedAt ?? null])
  }
}
const plain = () => new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '14:00', min: 120, origin: 'user' })] })

/** The change of the row, on the day given (else the plain one at 07:00). */
async function change(model?: DayModel): Promise<void> {
  const m = model ?? (await made(plain(), '07:00'))
  await act(async () => void (await toRegenDay(m, rdFrom({}), [])))
  await until(() => texts().length > 0)
}

describe('dzień po zjeździe: zmiana typu na regeneracyjny (D1104)', () => {
  it('zmiana dnia już założonego: parkuje przyszłą pracę i zapisuje typ; „Cofnij” przywraca cały dzień', async () => {
    const m = await made(plain(), '07:00')
    const before = await dayNow()
    await change(m)
    expect(logged).toHaveLength(1)
    expect(logged[0]!.map((e) => e.k)).toEqual(expect.arrayContaining(['block.park', 'day.snapshot']))
    expect(logged[0]!.find((e) => e.k === 'day.snapshot')).toMatchObject({ day: DATE, dayType: 'regeneracyjny', reason: 'type' })
    expect((await dayNow()).type).toBe('regeneracyjny')
    const toast = undo()
    expect(toast.text.startsWith('Dzień regeneracyjny · zaparkowane bloki pracy: 1')).toBe(true)
    await act(async () => void (await toast.action!.run()))
    await until(() => texts().includes('Dzień przywrócony'))
    expect(await dayNow()).toEqual(before)
  })

  it('ze wstrzymanym blokiem pracy: zmiana zapisuje się w całości (także koniec tego bloku), „Cofnij” go przywraca', async () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'p', cat: 'analiza', at: '07:00', min: 60, origin: 'user' }), block({ id: 'a', cat: 'analiza', at: '14:00', min: 120, origin: 'user' })] })
    s.start('p', '07:00').pause('p', '07:30')
    const m = await made(s, '08:00')
    const before = await dayNow()
    await change(m)
    expect(texts().join()).not.toContain('Nie zapisano')
    const after = await dayNow()
    expect([after.type, after.workEnds, after.blocks[1]![2] != null]).toEqual(['regeneracyjny', 1, true])
    expect(logged[0]!.find((e) => e.k === 'block.end')).toMatchObject({ block: 'p', done: false, rule: 'type' })
    await act(async () => void (await undo().action!.run()))
    await until(() => texts().includes('Dzień przywrócony'))
    expect(await dayNow()).toEqual(before)
  })

  it('typ zmieniony jeszcze raz od tamtej pory: „Cofnij” mówi dlaczego i niczego nie rusza', async () => {
    await change()
    now += 60_000
    await folder!.userEvents([{ k: 'day.snapshot', day: DATE, dayType: 'zwykly', reason: 'type' }])
    const after = await dayNow()
    await act(async () => void (await undo().action!.run()))
    await until(() => texts().some((t) => t.startsWith('Nie cofnięto')))
    expect(texts().at(-1)).toBe('Nie cofnięto: typ albo ustawienia dnia zmieniły się od tamtej pory')
    expect(await dayNow()).toEqual(after)
  })

  it('zdarzeń nie da się zapisać: pliki zapisane przed nimi wracają (nic nie zostaje w połowie)', async () => {
    const window_ = window as unknown as { rd: Record<string, unknown> }
    const rd = window_.rd
    window_.rd = new Proxy({} as Record<string, unknown>, { get: (_t, k: string) => (k === 'logEvents' ? async () => Promise.reject(new Error('odmowa')) : rd[k]) })
    const before = { schema: 1, date: DATE, dayType: 'zwykly' }
    files[DATE] = before
    const put = putBlock(before, block({ id: 'n', cat: 'analiza', at: '18:00', min: 30, origin: 'user' }))
    const r = await saveTypeChange(DATE, before, { events: [{ k: 'day.snapshot', dayType: 'regeneracyjny', reason: 'type' }], blocks: [(put.blocks as Array<never>)[0]!], drop: [], sessionsYes: [], requestBlocks: [], boundary: null })
    expect(r).toBeNull()
    expect(sent).toHaveLength(2)
    expect(files[DATE]).toEqual(before)
  })

  /** „Zmień na regeneracyjny” of a day not made yet, then the day made as the leader makes it: `day.create` of its files (`createDay`), in the real log. */
  async function madeAfterClick(): Promise<void> {
    const m = await made(plain(), '07:00')
    const data = window as unknown as { rd: Record<string, unknown> }
    const rd = data.rd
    data.rd = new Proxy({} as Record<string, unknown>, { get: (_t, k: string) => (k === 'dayData' ? async () => ({ date: DATE, dayFile: files[DATE] ?? null, events: (await folder!.readDay(DATE)).events, complete: true }) : rd[k]) })
    await act(async () => void (await toRegenDay({ ...m, fromLog: false }, rdFrom({}), [])))
    await until(() => texts().length > 0)
    expect(files[DATE]).toMatchObject({ dayType: 'regeneracyjny' })
    now += 60_000
    const snapshot = createDay({ date: DATE, changes: [], templates: [], lectures: [], series: [], dayFile: dayFileFrom(files[DATE]!, DATE), holidays: marketDay, at: now })
    folder!.append({ id: derivedId(DATE, 'day.create'), day: DATE, dom: 'timer', k: 'day.create', snapshot })
    expect(daySnapshotOf((await folder!.readDay(DATE)).events)?.dayType).toBe('regeneracyjny')
  }

  it('dzień niezałożony przy kliknięciu, założony przed „Cofnij” jako regeneracyjny: plik zostaje, dymek mówi, gdzie zmienić typ (T6465)', async () => {
    await madeAfterClick()
    await act(async () => void (await undo().action!.run()))
    await until(() => texts().length > 0 && !texts().at(-1)!.startsWith('Dzień regeneracyjny'))
    expect(texts().at(-1)).toBe('Dzień jest już założony jako regeneracyjny – typ zmienisz przyciskiem typu u góry.')
    expect(files[DATE]).toMatchObject({ dayType: 'regeneracyjny' })
    expect(sent).toHaveLength(1)
  })

  it('założony jako regeneracyjny, a potem zmieniony na inny typ: „Cofnij” cofa sam zapis w pliku dnia', async () => {
    await madeAfterClick()
    now += 60_000
    await folder!.userEvents([{ k: 'day.snapshot', day: DATE, at: now, dayType: 'zwykly', reason: 'type', settings: DEFAULT_SETTINGS }])
    await act(async () => void (await undo().action!.run()))
    await until(() => texts().includes('Dzień przywrócony'))
    expect(files[DATE]?.dayType).toBeUndefined()
  })

  describe('przyjęta prośba wraca do kolejki', () => {
    const ask = { schema: 1, id: 'r1', kind: 'request', person: null, note: 'zakupy', createdAt: 1, state: 'planned', list: 'inbox', day: DATE, block: 'q' }
    const requestNow = () => (useData.getState().view as unknown as { requests: RawRecord[] }).requests.find((r) => r.id === 'r1')!
    const setRequest = (r: RawRecord) => useData.setState({ view: { ...useData.getState().view!, requests: [r] } as DataView })

    /** A day made with a request's block at 16:00; the records of the window follow the edits. */
    async function changed(): Promise<void> {
      const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '14:00', min: 120, origin: 'user' }), { ...block({ id: 'q', cat: 'inne', at: '16:00', min: 30, origin: 'user' }), requests: ['r1'] }] })
      setRequest(ask)
      const data = window as unknown as { rd: Record<string, unknown> }
      const rd = data.rd
      const edit = rd.edit as (entries: EditEntry[]) => Promise<EditOutcome[]>
      data.rd = new Proxy({} as Record<string, unknown>, {
        get: (_t, k: string) =>
          k !== 'edit'
            ? rd[k]
            : async (entries: EditEntry[]) => {
                for (const e of entries) if (e.rel === paths.record('request', 'r1')) setRequest(e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, requestNow()))
                return edit(entries)
              }
      })
      await change(await made(s, '08:00'))
      expect(requestNow()).toMatchObject({ state: 'queued', day: null, block: null })
      expect((await dayNow()).type).toBe('regeneracyjny')
    }

    it('nic się nie zmieniło – „Cofnij” oddaje jej blok i miejsce w planie', async () => {
      await changed()
      await act(async () => void (await undo().action!.run()))
      await until(() => texts().includes('Dzień przywrócony'))
      expect(requestNow()).toEqual(ask)
      expect((await dayNow()).type).toBe('zwykly')
    })

    it.each([
      ['zaplanowana na inny dzień', { state: 'planned', day: '2026-10-22', block: 'x' }],
      ['zrobiona', { state: 'done', list: 'done', doneAt: 5 }]
    ])('%s od tamtej pory – „Cofnij” niczego nie rusza i mówi dlaczego (T6463)', async (_name, since) => {
      await changed()
      act(() => setRequest({ ...requestNow(), ...since }))
      const [after, file, record, edits] = [await dayNow(), files[DATE], requestNow(), sent.length]
      await act(async () => void (await undo().action!.run()))
      await until(() => texts().includes(PLAN_CHANGED_TEXT))
      expect(texts()).not.toContain('Dzień przywrócony')
      expect(await dayNow()).toEqual(after)
      expect([files[DATE], requestNow(), sent.length]).toEqual([file, record, edits])
    })
  })
})

describe('wiersz „może lżejszy dzień?” planu porannego (D1104, D1108)', () => {
  let m: Morning
  afterEach(async () => {
    await m.close()
    document.body.innerHTML = ''
  })
  /** The morning after a stationary „zjazd” (yesterday's file says its type) – nothing else to decide than the check-in. */
  const open = async () => {
    m = await openMorning({
      sessions: false,
      days: false,
      due: false,
      prepare: (into, seed) => writeFileSync(join(into, paths.day(seed.yesterday)), JSON.stringify({ schema: 1, date: seed.yesterday, dayType: 'zjazd-stacjonarny' }))
    })
    await untilDrawn(() => row('ask-lighter') != null, 'wiersz')
  }
  const type = () => (JSON.parse(readFileSync(join(m.dir, paths.day(m.today)), 'utf8')) as { dayType?: string }).dayType

  it('dwie odpowiedzi, zaznaczone „zostaw”: „Zatwierdź” zapisuje samą odpowiedź, typ dnia bez zmian', async () => {
    await open()
    expect([...row('ask-lighter')!.querySelectorAll('button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['zostaw', 'true'],
      ['zmień na regeneracyjny', 'false']
    ])
    await clickOn('morning-approve')
    await untilDrawn(() => texts().includes('Zapisano 2 odpowiedzi'), 'dymek')
    expect((m.day(m.today).asked as Record<string, string>).lighterDay).toBe('seen')
    expect(type()).toBe('zwykly')
    expect(m.events(m.today, 'day.snapshot')).toEqual([])
  })

  it('„zmień na regeneracyjny” wchodzi dopiero z „Zatwierdź”; jedno „Cofnij” oddaje typ dnia razem z resztą', async () => {
    await open()
    await clickOn('ask-lighter-change')
    expect(type()).toBe('zwykly')
    expect(row('morning-words')!.textContent).toBe('Zapisze: check-in jak zwykle, granica po tych zmianach, dzień regeneracyjny')
    await clickOn('morning-approve')
    await untilDrawn(() => texts().includes('Zapisano 2 odpowiedzi'), 'dymek')
    const regen = () => type() === 'regeneracyjny' || m.events(m.today, 'day.snapshot').some((e) => e.dayType === 'regeneracyjny')
    expect(regen()).toBe(true)
    await undoLast()
    expect(regen()).toBe(false)
    expect(m.events(m.today, 'energy.checkin')).toEqual([])
  })
})
