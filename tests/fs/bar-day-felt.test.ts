/**
 * D1067: the bar's „Jak minął dzień? · lżej · jak zwykle · ciężej” after the end of work (while „Rytuał” stands, the energy module on, blocks of the day to
 * rate): the answer is the ritual card's – `day.felt`, then the close (`ritual`); „Dzień zamknięty · ciężej · Cofnij” for `CLICK_UNDO_MS`, its „Cofnij”
 * takes the close back (the line asks again). No line on a bar without the way to close, nor before the end of work.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import type { CloseOptions } from '@shared/engine/ritual'
import { placeLogical } from '@shared/time/day'
import { CLICK_UNDO_MS, CLOSE_BY_PLAN_TEXT, CLOSE_WITHOUT_TEXT, DAY_FELT_CLOSED_TEXT, DAY_FELT_TEXT, dayClosedText, type WidgetView } from '@shared/widget'
import { DataHub } from '../../src/main/data/hub'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'

const DAY = '2026-10-21'
let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-bar-day-felt-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify({ schema: 1, date: DAY, blocks: [{ id: 'a', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user' }] }))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

async function make(withClose = true) {
  const clock = { wall: placeLogical(DAY, 10 * 60), mono: 0 }
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '1.66.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true, ritualFrom: DAY })
  const closes: string[] = []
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
    showMain: () => undefined,
    emit: () => undefined,
    log: () => undefined,
    now: () => clock.wall,
    mono: () => clock.mono,
    ...(withClose
      ? {
          closeDayFelt: async (day: string, feel: 'lighter' | 'usual' | 'heavier' | null, o?: CloseOptions) => {
            closes.push(`${day}|${feel}`)
            if (feel) await folder.userEvents([{ k: 'day.felt', day, at: clock.wall, feel }])
            const r = await folder.closeDay(day, 'ritual', o)
            // As `hub.closeWithFelt` answers: the refusal's code with it.
            return r.ok ? { ok: true, why: null, written: r.written, ...(r.confirmed ? { confirmed: r.confirmed.length } : {}) } : { ok: false, why: r.why, written: [], ...(r.code ? { code: r.code } : {}) }
          },
          undoCloseDay: async (day: string, ids: string[]) => {
            const r = await folder.undoClose(day, ids)
            return r.ok ? { ok: true, why: null } : { ok: false, why: r.why }
          }
        }
      : {})
  })
  const later = (ms: number) => {
    clock.wall += ms
    clock.mono += ms
  }
  return { folder, w, later, closes }
}

const line = (v: WidgetView, prefix: string) => v.lines.find((l) => l.id.startsWith(prefix)) ?? null

/** „a” 10:00–11:00, „Koniec pracy”, then 21:00. */
async function workDone(t: Awaited<ReturnType<typeof make>>) {
  await t.w.refresh()
  await t.w.act('start', undefined, 'bar')
  expect(line(t.w.current(), 'dayFelt:')).toBeNull()
  t.later(60 * 60_000)
  await t.w.refresh()
  await t.folder.timerClick({ a: 'workEnd' })
  // The day's fixed session (14:00, the default settings) is over by 21:00.
  t.later(10 * 60 * 60_000)
  await t.w.refresh()
}

describe('„Jak minął dzień?” w pasku (D1067)', () => {
  it('po końcu pracy linia z trzema odpowiedziami; odpowiedź pisze day.felt i zamyka dzień; „Dzień zamknięty · ciężej · Cofnij” 10 s', async () => {
    const t = await make()
    await workDone(t)
    const v = t.w.current()
    expect(v.ritual).toBe(true)
    // The answer that counts looks chosen, as on the card (D928): nobody answered – „jak zwykle” by default.
    // D1097: the day's two sessions have no record – they go with the answer, said on the line and to a reader.
    expect(line(v, 'dayFelt:')).toEqual({
      id: `dayFelt:${DAY}`,
      text: DAY_FELT_TEXT,
      dot: false,
      actions: [
        { id: 'lighter', label: 'lżej', aria: 'lżej, 2 według planu' },
        { id: 'usual', label: 'jak zwykle', chosen: 'default', aria: 'jak zwykle (domyślnie), 2 według planu' },
        { id: 'heavier', label: 'ciężej', aria: 'ciężej, 2 według planu' },
        { id: 'byPlan', label: '2 według planu ▸', more: [{ id: 'plan', label: CLOSE_BY_PLAN_TEXT, accent: true }, { id: 'without', label: CLOSE_WITHOUT_TEXT }, { id: 'open', label: 'Otwórz' }] }
      ]
    })
    await t.w.act('line', `dayFelt:${DAY}|heavier`, 'bar')
    expect(t.closes).toEqual([`${DAY}|heavier`])
    const r = await t.folder.ritual(DAY)
    expect(r.closed).not.toBeNull()
    expect(r.feel.day).toBe('heavier')
    const after = t.w.current()
    expect(line(after, 'dayFelt:')).toBeNull()
    expect(after.ritual).toBe(false)
    expect(line(after, 'dayClosed:')).toMatchObject({ id: `dayClosed:${DAY}`, text: dayClosedText('heavier', 2), actions: [{ id: 'undo', label: 'Cofnij' }] })
    // A second click of the line gone does nothing.
    await t.w.act('line', `dayFelt:${DAY}|lighter`, 'bar')
    expect(t.closes).toHaveLength(1)
    t.later(CLICK_UNDO_MS + 1)
    await t.w.refresh()
    expect(line(t.w.current(), 'dayClosed:')).toBeNull()
  })

  it('„Cofnij” cofa zamknięcie – dzień znowu otwarty, pytanie wraca; po 10 s „Cofnij” nic nie robi', async () => {
    const t = await make()
    await workDone(t)
    await t.w.act('line', `dayFelt:${DAY}|usual`, 'bar')
    await t.w.act('line', `dayClosed:${DAY}|undo`, 'bar')
    expect((await t.folder.ritual(DAY)).closed).toBeNull()
    expect(line(t.w.current(), 'dayClosed:')).toBeNull()
    expect(line(t.w.current(), 'dayFelt:')).not.toBeNull()
    await t.w.act('line', `dayFelt:${DAY}|usual`, 'bar')
    t.later(CLICK_UNDO_MS + 1)
    await t.w.act('line', `dayClosed:${DAY}|undo`, 'bar')
    expect((await t.folder.ritual(DAY)).closed).not.toBeNull()
  })

  it('pasek bez sposobu zamknięcia – bez linii, zostaje „Rytuał”', async () => {
    const t = await make(false)
    await workDone(t)
    expect(t.w.current().ritual).toBe(true)
    expect(line(t.w.current(), 'dayFelt:')).toBeNull()
  })

  it('dzień zamknięty gdzie indziej tuż przed kliknięciem: odpowiedź zmieniona, bez komunikatu błędu i bez linii „Cofnij”', async () => {
    const t = await make()
    await workDone(t)
    await t.folder.closeDay(DAY, 'asWritten')
    await t.w.act('line', `dayFelt:${DAY}|lighter`, 'bar')
    const v = t.w.current()
    expect(v.note?.text).toBe(DAY_FELT_CLOSED_TEXT)
    expect(line(v, 'dayClosed:')).toBeNull()
  })
})

describe('DataHub.closeWithFelt (D1067)', () => {
  it('najpierw day.felt z zegara folderu, potem zamknięcie rytuałem; wynik zamknięcia oddany', async () => {
    const hub = new DataHub({ userData: join(root, 'appdata'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.66.0', runId: 'run-day-felt', holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
    const order: string[] = []
    const folder = {
      clock: { now: () => 12_345 },
      userEvents: vi.fn(async (e: unknown[]) => (order.push(`events:${JSON.stringify(e)}`), ['pca-1'])),
      closeDay: vi.fn(async (day: string, how: string) => (order.push(`close:${day}:${how}`), { ok: true, written: ['pca-2'] }))
    }
    hub.service = { folder, tick: vi.fn(async () => undefined) } as never
    vi.spyOn(hub, 'changed').mockResolvedValue(undefined)
    expect(await hub.closeWithFelt(DAY, 'heavier')).toEqual({ ok: true, why: null, confirm: null, written: ['pca-2'] })
    expect(order).toEqual([`events:${JSON.stringify([{ k: 'day.felt', day: DAY, at: 12_345, feel: 'heavier' }])}`, `close:${DAY}:ritual`])
  })

  it('„Cofnij” zamknięcia (`undoClose`): ile bloków „według planu” zostało, bo zmieniły się od tego czasu (T6397); żaden – bez liczby', async () => {
    const hub = new DataHub({ userData: join(root, 'appdata'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.66.0', runId: 'run-day-felt', holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
    const undoClose = vi.fn(async (_day: string, ids: string[]) => ({ ok: true, written: [], ...(ids.length > 1 ? { kept: ['b', 'c'] } : {}) }))
    hub.service = { folder: { undoClose }, tick: vi.fn(async () => undefined) } as never
    vi.spyOn(hub, 'changed').mockResolvedValue(undefined)
    expect(await hub.undoClose(DAY, ['pca-1', 'pca-2'])).toEqual({ ok: true, why: null, confirm: null, kept: 2 })
    expect(await hub.undoClose(DAY, ['pca-1'])).toEqual({ ok: true, why: null, confirm: null })
  })
})
