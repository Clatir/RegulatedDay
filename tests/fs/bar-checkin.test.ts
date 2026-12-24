/**
 * D1069: the bar's „Jak się czujesz? · jak zwykle · pytania ▸” in the morning plan's reminder window while the check-in is to do: „jak zwykle” writes the
 * check-in of eight „nie” without the window – the same event the card's „Zapisz” writes at eight „nie” (`checkinEvent(day, USUAL_ANSWERS)`); then
 * „Check-in: jak zwykle · Cofnij” for `CLICK_UNDO_MS`, its „Cofnij” takes the check-in back (`undo`: the energy is „nieznana” again, the line asks again).
 * With the boundary still to approve the morning plan's line stands under it („Plan poranny czeka”; its „Zatwierdź” – D1109, `bar-morning.test.ts`: here the
 * engine has no `morning`, so the line only opens the card). „pytania ▸” opens the card's
 * questions in the main window; after a short night (D571) the line has only „pytania ▸”.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { CHECKIN_DONE_TEXT, CHECKIN_PAGE, checkinEvent, USUAL_ANSWERS } from '@shared/engine/checkin'
import { RULES_VERSION } from '@shared/model/events'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { CLICK_UNDO_MS, FELT_NO_ENERGY_TEXT, type WidgetView } from '@shared/widget'
import { DataHub } from '../../src/main/data/hub'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'

/** A Wednesday: wake 06:00, the reminder at 06:30 (30 min after it), its line until 09:30; the fixed session at 14:00 – a boundary to approve. */
const DAY = '2026-10-21'
const LINE = `remind:${DAY}:checkin`
let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-bar-checkin-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify({ schema: 1, date: DAY, blocks: [{ id: 'a', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user' }] }))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

async function make(o: { minute?: number; dir?: string; logs?: string[] } = {}) {
  const dir = o.dir ?? dataDir
  const clock = { wall: placeLogical(DAY, o.minute ?? 6 * 60 + 35), mono: 0 }
  const folder = await DataFolder.open({ fs: nodeFs, dataDir: dir, stateDir: join(dir, '..', 'state'), computer: 'pca', computerName: 'PC A', appVersion: '1.66.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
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
    log: (_level, msg) => void o.logs?.push(msg),
    now: () => clock.wall,
    mono: () => clock.mono
  })
  const later = (ms: number) => {
    clock.wall += ms
    clock.mono += ms
  }
  const checkins = async () => (await folder.readDay(DAY)).events.filter((e) => e.k === 'energy.checkin')
  return { folder, w, later, opened, checkins, clock }
}

const line = (v: WidgetView, prefix: string) => v.lines.find((l) => l.id.startsWith(prefix)) ?? null
const pick = (e: object) => {
  const { k, day, dom, answers } = e as Record<string, unknown>
  return { k, day, dom, answers }
}

describe('„Jak się czujesz?” w pasku (D1069)', () => {
  it('linia check-inu ma pierwszeństwo przed planem porannym; „jak zwykle” pisze check-in ośmiu „nie” – to samo, co „Zapisz” okna', async () => {
    const t = await make()
    await t.w.refresh()
    const v = t.w.current()
    expect(line(v, LINE)).toEqual({ id: LINE, text: 'Jak się czujesz?', actions: [{ id: 'usual', label: 'jak zwykle' }, { id: 'questions', label: 'pytania ▸' }], dot: false })
    // Without the plan counted (`morning`, D1109) its line waits for the check-in: „Otwórz” is the card's, which asks the check-in first.
    expect(line(v, `remind:${DAY}:morning`)).toBeNull()
    expect((await t.folder.widgetModel(t.clock.wall)).energy.known).toBe(false)
    await t.w.act('line', `${LINE}|usual`, 'bar')
    const written = await t.checkins()
    expect(written).toHaveLength(1)
    expect(pick(written[0]!)).toEqual({ ...checkinEvent(DAY, USUAL_ANSWERS), dom: 'energy' })
    expect((await t.folder.widgetModel(t.clock.wall)).energy.known).toBe(true)

    // The window's „Zapisz” at eight „nie” (hub → `userEvents`) on another folder: the very same event.
    const other = join(root, 'other', 'data')
    mkdirSync(join(other, 'days', '2026'), { recursive: true })
    writeFileSync(join(other, paths.day(DAY)), JSON.stringify({ schema: 1, date: DAY, blocks: [] }))
    const win = await make({ dir: other })
    await win.folder.userEvents([checkinEvent(DAY, USUAL_ANSWERS)])
    expect((await win.checkins()).map(pick)).toEqual(written.map(pick))
  })

  it('po „jak zwykle” 10 s „Check-in: jak zwykle · Cofnij” w miejscu pytania, pod nim od razu „Plan poranny czeka · Otwórz · nie dziś” (granica czeka)', async () => {
    const t = await make()
    await t.w.refresh()
    await t.w.act('line', `${LINE}|usual`, 'bar')
    const v = t.w.current()
    expect(line(v, 'checkinDone:')).toEqual({ id: `checkinDone:${DAY}`, text: 'Check-in: jak zwykle', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false })
    // The plan's line stands under it at once (D1109) – the check-in's question alone is gone.
    expect(v.lines.map((l) => l.id)).toEqual([`checkinDone:${DAY}`, `remind:${DAY}:morning`])
    // A second click of the line gone writes nothing.
    await t.w.act('line', `${LINE}|usual`, 'bar')
    expect(await t.checkins()).toHaveLength(1)
    t.later(CLICK_UNDO_MS + 1)
    await t.w.refresh()
    const after = t.w.current()
    expect(line(after, 'checkinDone:')).toBeNull()
    expect(line(after, LINE)).toBeNull()
    expect(line(after, `remind:${DAY}:morning`)).toEqual({ id: `remind:${DAY}:morning`, text: 'Plan poranny czeka', actions: [{ id: 'open', label: 'Otwórz' }, { id: 'notToday', label: 'nie dziś' }], dot: false })
  })

  it('„Cofnij” cofa check-in (undo): energia znowu nieznana, „Jak się czujesz?” wraca; po 10 s „Cofnij” nic nie robi', async () => {
    const t = await make()
    await t.w.refresh()
    await t.w.act('line', `${LINE}|usual`, 'bar')
    const [c] = await t.checkins()
    await t.w.act('line', `checkinDone:${DAY}|undo`, 'bar')
    const undos = (await t.folder.readDay(DAY)).events.filter((e) => e.k === 'undo')
    expect(undos.map((e) => (e as unknown as { target: string }).target)).toEqual([c!.id])
    expect((await t.folder.widgetModel(t.clock.wall)).energy.known).toBe(false)
    expect(line(t.w.current(), 'checkinDone:')).toBeNull()
    expect(line(t.w.current(), LINE)).not.toBeNull()
    // Again – and „Cofnij” past its 10 s takes nothing back.
    await t.w.act('line', `${LINE}|usual`, 'bar')
    expect(await t.checkins()).toHaveLength(2)
    t.later(CLICK_UNDO_MS + 1)
    await t.w.act('line', `checkinDone:${DAY}|undo`, 'bar')
    expect((await t.folder.readDay(DAY)).events.filter((e) => e.k === 'undo')).toHaveLength(1)
    expect((await t.folder.widgetModel(t.clock.wall)).energy.known).toBe(true)
  })

  it('„pytania ▸” otwiera kartę check-inu w oknie głównym, nic nie pisze', async () => {
    const t = await make()
    await t.w.refresh()
    await t.w.act('line', `${LINE}|questions`, 'bar')
    expect(t.opened).toEqual([CHECKIN_PAGE])
    expect(await t.checkins()).toEqual([])
    expect(line(t.w.current(), LINE)).not.toBeNull()
  })

  it('check-in zapisany w oknie tuż przed kliknięciem: drugiego nie ma, pasek mówi spokojnie, linia znika', async () => {
    const t = await make()
    await t.w.refresh()
    await t.folder.userEvents([checkinEvent(DAY, USUAL_ANSWERS)])
    await t.w.act('line', `${LINE}|usual`, 'bar')
    expect(await t.checkins()).toHaveLength(1)
    const v = t.w.current()
    expect(v.note?.text).toBe(CHECKIN_DONE_TEXT.charAt(0).toUpperCase() + CHECKIN_DONE_TEXT.slice(1))
    expect(line(v, 'checkinDone:')).toBeNull()
    expect(line(v, LINE)).toBeNull()
  })

  it('moduł energii wyłączony: bez linii check-inu (jest plan poranny); zapis z paska odmówiony', async () => {
    writeFileSync(join(dataDir, paths.settings), JSON.stringify({ general: { modules: { energy: false } } }))
    const t = await make()
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).toBeNull()
    expect(line(t.w.current(), `remind:${DAY}:morning`)).not.toBeNull()
    expect(await t.folder.barCheckin(DAY)).toEqual({ ok: false, why: FELT_NO_ENERGY_TEXT, written: [], code: 'gone' })
    expect(await t.checkins()).toEqual([])
  })

  it('zapis z paska tylko dla dzisiejszego dnia; poza oknem przypomnienia (09:31) bez linii', async () => {
    const t = await make({ minute: 9 * 60 + 31 })
    await t.w.refresh()
    expect(line(t.w.current(), LINE)).toBeNull()
    expect((await t.folder.barCheckin(addDays(DAY, -1))).code).toBe('gone')
    expect(await t.checkins()).toEqual([])
  })

  it('kliknięcie paska: zapis „zobaczone”, który się nie udał, idzie do logu – bez nieobsłużonego odrzucenia (T6255)', async () => {
    const logs: string[] = []
    const t = await make({ logs })
    await t.w.refresh()
    expect(t.w.shownQuestions()).toEqual([LINE])
    // The folder's write fails (a folder gone in the meantime – the teardown race of these tests on Windows, ENOENT).
    let failed!: () => void
    const done = new Promise<void>((r) => (failed = r))
    t.folder.markSeen = async () => {
      failed()
      throw new Error('ENOENT: journal.v1.jsonl')
    }
    await t.w.act('line', `${LINE}|questions`, 'bar')
    await done
    await vi.waitFor(() => expect(logs).toEqual(['pasek: zobaczenie pytań nie zapisało się']))
    expect(t.opened).toEqual([CHECKIN_PAGE])
  })

  it('po krótkiej nocy (D571) linia ma tylko „pytania ▸”', async () => {
    // The day before: the computer used from 20:00 up to its close at 01:30 – input 3.5 h past the bedtime 22:00.
    const before = addDays(DAY, -1)
    mkdirSync(join(dataDir, paths.logDir(before)), { recursive: true })
    const ev = (n: number, e: object, at: number) => JSON.stringify({ id: `pca-${n}`, c: 'pca', n, t: at, l: at, v: RULES_VERSION, day: before, dom: 'meta', ...e })
    const from = placeLogical(before, 20 * 60)
    const to = placeLogical(DAY, 60 + 30)
    writeFileSync(join(dataDir, paths.log(before, 'pca')), `${ev(0, { k: 'observe.from', at: from, why: 'start' }, from)}\n${ev(1, { k: 'observe.to', at: to, why: 'quit' }, to)}\n`)
    const t = await make()
    await t.w.refresh()
    expect(line(t.w.current(), LINE)?.actions).toEqual([{ id: 'questions', label: 'pytania ▸' }])
    // „jak zwykle” of a line without it writes nothing.
    await t.w.act('line', `${LINE}|usual`, 'bar')
    expect(await t.checkins()).toEqual([])
  })
})

describe('DataHub.barCheckin (D1069)', () => {
  it('zapis folderu, potem okna słyszą zmianę i prowadzący liczy od razu; odmowa – bez zmiany', async () => {
    const hub = new DataHub({ userData: join(root, 'appdata'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.66.0', runId: 'run-checkin', holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
    const results = [
      { ok: true, why: null, written: ['pca-7'] },
      { ok: false, why: CHECKIN_DONE_TEXT, written: [], code: 'done' as const }
    ]
    const folder = { barCheckin: vi.fn(async () => results.shift()!), barCheckinUndo: vi.fn(async () => ({ ok: true, why: null })) }
    const tick = vi.fn(async () => undefined)
    hub.service = { folder, tick } as never
    const changed = vi.spyOn(hub, 'changed').mockResolvedValue(undefined)
    expect(await hub.barCheckin(DAY)).toEqual({ ok: true, why: null, written: ['pca-7'] })
    expect(changed).toHaveBeenCalledTimes(1)
    expect(await hub.barCheckin(DAY)).toMatchObject({ ok: false, code: 'done' })
    expect(changed).toHaveBeenCalledTimes(1)
    expect(await hub.undoBarCheckin(DAY, ['pca-7'])).toEqual({ ok: true, why: null })
    expect(folder.barCheckinUndo).toHaveBeenCalledWith(DAY, ['pca-7'])
    expect(changed).toHaveBeenCalledTimes(2)
    expect(tick).toHaveBeenCalledTimes(2)
  })
})
