/**
 * D1095: „Skończyłem” of a block of a task ticks the task off in the same click – also with steps not ticked –, the line „Skończono: <zadanie> · zadanie
 * zrobione · Wraca na listę · Cofnij”; „Cofnij” takes back the end, the tick and the next task of a repeat; „Zadanie zrobione?” stays for a block that
 * ended another way („Dalej”, by itself). The bar's engine over a data folder (`WidgetEngine` – one for the bar, the panel, the window and the phone).
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { EditEntry, EditOutcome } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { nextTaskId } from '@shared/engine/caseRepeat'
import { listedRaw, patchedRaw, taskQuestionId } from '@shared/engine/cases'
import { restBlockId } from '@shared/engine/restBlock'
import { newTask, requestFrom } from '@shared/model/requests'
import { placeLogical } from '@shared/time/day'
import { TICKED_TASK_CHANGED, type WidgetView } from '@shared/widget'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { CLICK_LINE_OLD, WidgetEngine } from '../../src/main/widget'

const DAY = '2026-11-16' // a Monday
let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-finished-task-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  mkdirSync(join(dataDir, 'requests'), { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const rel = (id: string) => paths.record('request', id)
const write = (r: string, v: unknown) => writeFileSync(join(dataDir, r), JSON.stringify(v))
const read = (id: string) => JSON.parse(readFileSync(join(dataDir, rel(id)), 'utf8')) as Record<string, unknown>
const task = (id = 't1') => requestFrom(read(id))!
const content = (id = 't1') => {
  const { updatedAt: _a, updatedBy: _b, ...rest } = read(id)
  return rest
}

/** „Raport” planned in the block `tb` (10:00–11:00) with two steps, neither ticked; `repeat` – every Monday and Thursday. */
function planned(repeat = false): Record<string, unknown> {
  const t = { ...newTask('t1', placeLogical('2026-11-14', 9 * 60), '2026-11-14', { title: 'Raport', doDate: DAY })!, steps: [{ id: 's1', text: 'szkic', done: false }, { id: 's2', text: 'wykres', done: false }] }
  const r = repeat ? patchedRaw(t, { repeat: { rule: { kind: 'weekly', every: 1, days: [1, 4], anchor: '' }, until: null, count: null } }, placeLogical('2026-11-14', 9 * 60)) : { raw: t }
  if ('error' in r) throw new Error(r.error)
  return { ...r.raw, state: 'planned', day: DAY, block: 'tb', list: 'today', listDay: DAY }
}
const block = (id: string, more: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', name: id === 'tb' ? 'Raport' : 'Poczta', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user', ...more })
const day = (...blocks: object[]) => write(paths.day(DAY), { schema: 1, date: DAY, sessions: { londyn: 'no', ny: 'no' }, blocks })

async function make(meanwhile: (entries: EditEntry[]) => EditOutcome[] | null = () => null, written: () => Promise<void> = async () => undefined) {
  const clock = { now: placeLogical(DAY, 10 * 60) }
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '1.71.0', clock: { wall: () => clock.now, mono: () => clock.now }, holidays: marketDay, oneDriveRunning: () => true })
  const views: WidgetView[] = []
  const w = new WidgetEngine({
    folder: () => folder,
    timer: async (c) => {
      const r = await folder.timerClick(c as never)
      // As the hub: the bar counts the day again right after the click, before the click's own work is done.
      if (c.a === 'finish') await w.refresh()
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(!r.ok && r.code ? { code: r.code } : {}), ...(r.wrote ? { wrote: r.wrote } : {}) }
    },
    edit: async (entries) => {
      const out = meanwhile(entries) ?? (await folder.edit(entries.map((e) => ({ ...e, edits: e.edits.map((x) => ({ ...x, path: x.path.map(String) })) })))).map((o) => ({ status: o.status }))
      await written()
      return out
    },
    answer: async () => ({ ok: true, why: null, confirm: null }),
    seen: async () => 0,
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: true, hardEnd: true, reserve: true, reminders: true }),
    notify: () => true,
    showMain: () => undefined,
    emit: (v) => views.push(v),
    log: () => undefined,
    now: () => clock.now,
    mono: () => clock.now
  })
  await w.refresh()
  const at = (min: number) => (clock.now = placeLogical(DAY, min))
  const line = () => w.current().lines.find((l) => l.id.startsWith('clickUndo:')) ?? null
  const act = async (id: string) => {
    clock.now += 1_000
    await w.act('line', `${line()!.id}|${id}`, 'bar')
  }
  const asked = () => w.current().lines.filter((l) => l.id.startsWith('task:')).map((l) => l.id)
  const front = async () => (await folder.timer(DAY)).fg?.info.id ?? null
  return { w, folder, clock, views, at, line, act, asked, front }
}

describe('„Skończyłem” odhacza zadanie bloku (D1095)', () => {
  it('blok z przodu, kroki nieodhaczone: linia „Skończono: Raport · zadanie zrobione · Wraca na listę · Cofnij”, pytania „Zadanie zrobione?” nie ma ani na chwilę', async () => {
    day(block('tb', { task: 't1' }))
    write(rel('t1'), planned())
    const { w, folder, views, at, line, asked, front } = await make()
    try {
      await w.act('start', undefined, 'bar')
      at(10 * 60 + 40)
      await w.refresh()
      views.length = 0
      await w.act('finished', undefined, 'bar')
      expect(await front()).toBeNull()
      expect(task()).toMatchObject({ list: 'done', state: 'done', doneAt: placeLogical(DAY, 10 * 60 + 40) })
      expect((read('t1').steps as Array<{ done: boolean }>).map((s) => s.done)).toEqual([false, false])
      expect(line()).toEqual({
        id: expect.stringMatching(/^clickUndo:finished:\d+$/),
        text: 'Skończono: Raport · zadanie zrobione',
        actions: [
          { id: 'back', label: 'Wraca na listę' },
          { id: 'undo', label: 'Cofnij' }
        ],
        dot: false
      })
      expect(asked()).toEqual([])
      expect(views.length).toBeGreaterThan(1)
      expect(views.some((v) => v.lines.some((l) => l.id === taskQuestionId(DAY, 'tb')))).toBe(false)
    } finally {
      await folder.close('quit')
    }
  })

  it('„Cofnij” cofa koniec, zadanie i następny termin zadania powtarzanego – plik zadania jak przed kliknięciem', async () => {
    day(block('tb', { task: 't1' }))
    write(rel('t1'), planned(true))
    const { w, folder, at, line, act, asked, front } = await make()
    try {
      const before = content()
      await w.act('start', undefined, 'bar')
      at(10 * 60 + 40)
      await w.act('finished', 'tb', 'main')
      expect(task()).toMatchObject({ state: 'done' })
      expect(task(nextTaskId('t1'))).toMatchObject({ doDate: '2026-11-19', state: 'queued' })
      await act('undo')
      expect(await front()).toBe('tb')
      expect(content()).toEqual(before)
      expect(existsSync(join(dataDir, rel(nextTaskId('t1'))))).toBe(false)
      expect(line()).toBeNull()
      expect(asked()).toEqual([])
      expect(w.current().note).toBeNull()
    } finally {
      await folder.close('quit')
    }
  })

  it('„Wraca na listę”: blok zostaje skończony, zadanie bez bloku, następnego terminu nie ma; linia ma samo „Cofnij” i nowe 10 s – ono cofa całe kliknięcie', async () => {
    day(block('tb', { task: 't1' }))
    write(rel('t1'), planned(true))
    const { w, folder, clock, at, line, act, asked, front } = await make()
    try {
      const before = content()
      await w.act('start', undefined, 'bar')
      at(10 * 60 + 40)
      await w.act('finished', undefined, 'bar')
      clock.now += 8_000
      await act('back')
      expect(await front()).toBeNull()
      expect(task()).toMatchObject({ state: 'queued', list: 'today', block: null, day: null, doneAt: null })
      expect(existsSync(join(dataDir, rel(nextTaskId('t1'))))).toBe(false)
      expect(line()).toMatchObject({ text: 'Skończono: Raport · zadanie wraca na listę', actions: [{ id: 'undo', label: 'Cofnij' }] })
      expect(asked()).toEqual([])
      clock.now += 8_000
      await w.refresh()
      expect(line()).not.toBeNull()
      await act('undo')
      expect(await front()).toBe('tb')
      expect(content()).toEqual(before)
    } finally {
      await folder.close('quit')
    }
  })

  it('„Skończyłem” bloku w tle z „⋯” i z „Dalej?” tego bloku – tak samo', async () => {
    day(block('a', { startMin: 10 * 60 }), block('tb', { task: 't1', background: true, durationMin: 30 }))
    write(rel('t1'), planned())
    const { w, folder, at, line, act, front } = await make()
    try {
      await folder.timerClick({ a: 'start', block: 'a', day: DAY } as never)
      await folder.timerClick({ a: 'start', block: 'tb', day: DAY } as never)
      at(10 * 60 + 20)
      await w.refresh()
      expect(w.current().background.map((b) => b.id)).toEqual(['tb'])
      await w.act('bgEnd', 'tb', 'panel')
      expect(await front()).toBe('a')
      expect(line()).toMatchObject({ id: expect.stringMatching(/^clickUndo:bgEnd:/), text: 'Skończono: Raport · zadanie zrobione' })
      expect(task()).toMatchObject({ state: 'done' })
      await act('undo')
      expect(task()).toMatchObject({ state: 'planned', block: 'tb' })
      expect((await folder.timer(DAY)).bg.map((b) => b.info.id)).toEqual(['tb'])
      // Its own „Dalej?” after the planned end: „Skończyłem” of that line.
      at(10 * 60 + 32)
      await w.refresh()
      const ask = w.current().lines.find((l) => l.id.startsWith(`next:${DAY}:tb:`))!
      expect(ask.text).toBe('Raport – Dalej?')
      await w.act('line', `${ask.id}|finish`, 'panel')
      expect(line()?.text).toBe('Skończono: Raport · zadanie zrobione')
      expect(task()).toMatchObject({ state: 'done' })
    } finally {
      await folder.close('quit')
    }
  })

  it('blok skończony inaczej („Dalej”) – zadanie nietknięte, „Zadanie zrobione?” pyta jak dotąd; blok bez zadania i zadanie już zrobione – zwykła linia', async () => {
    day(block('tb', { task: 't1' }), block('b', { startMin: 11 * 60 }))
    write(rel('t1'), planned())
    const { w, folder, at, line, asked } = await make()
    try {
      await w.act('start', undefined, 'bar')
      at(10 * 60 + 40)
      await w.act('next', undefined, 'bar')
      expect(task()).toMatchObject({ state: 'planned' })
      expect(line()).toMatchObject({ text: 'Skończono: Raport, zaczęto: Poczta', actions: [{ id: 'undo', label: 'Cofnij' }] })
      expect(asked()).toEqual([taskQuestionId(DAY, 'tb')])
      at(10 * 60 + 50)
      await w.act('finished', undefined, 'bar')
      expect(line()).toMatchObject({ text: 'Skończono: Poczta', actions: [{ id: 'undo', label: 'Cofnij' }] })
    } finally {
      await folder.close('quit')
    }
    write(rel('t1'), listedRaw(planned(), 'done', placeLogical(DAY, 9 * 60)))
    rmSync(join(dataDir, 'days'), { recursive: true, force: true })
    mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
    rmSync(join(dataDir, 'log'), { recursive: true, force: true })
    rmSync(join(root, 'state'), { recursive: true, force: true })
    day(block('tb', { task: 't1' }))
    const second = await make()
    try {
      await second.w.act('start', undefined, 'bar')
      second.at(10 * 60 + 40)
      await second.w.act('finished', undefined, 'bar')
      expect(second.line()).toMatchObject({ text: 'Skończono: Raport', actions: [{ id: 'undo', label: 'Cofnij' }] })
      expect(task().doneAt).toBe(placeLogical(DAY, 9 * 60))
    } finally {
      await second.folder.close('quit')
    }
  })

  it('reszta zaparkowanego bloku innego dnia (D1040): „Skończyłem” odhacza zadanie, którego zapis nazywa jeszcze zaczęty blok', async () => {
    const YESTERDAY = '2026-11-15'
    const rest = restBlockId(YESTERDAY, 'tb')
    day(block(rest, { name: 'Raport', task: 't1', movedFrom: YESTERDAY, restOf: 'tb' }))
    write(rel('t1'), { ...planned(), day: YESTERDAY })
    const { w, folder, at, line, act } = await make()
    try {
      await w.act('start', undefined, 'bar')
      at(10 * 60 + 40)
      await w.act('finished', undefined, 'bar')
      expect(line()?.text).toBe('Skończono: Raport · zadanie zrobione')
      expect(task()).toMatchObject({ state: 'done', block: 'tb' })
      await act('undo')
      expect(task()).toMatchObject({ state: 'planned', day: YESTERDAY, block: 'tb' })
    } finally {
      await folder.close('quit')
    }
  })

  it('„Cofnij” odmówione (po kliknięciu zaczął się inny blok): zadanie zostaje zrobione, następny termin też (D482); linia zostaje na nowe 10 s z samym „Wraca na listę”', async () => {
    day(block('tb', { task: 't1' }), block('b', { startMin: 11 * 60 }))
    write(rel('t1'), planned(true))
    const { w, folder, clock, at, line, act, front } = await make()
    try {
      await w.act('start', undefined, 'bar')
      at(10 * 60 + 40)
      await w.act('finished', undefined, 'bar')
      const { id } = line()!
      clock.now += 8_000
      // Begun in the window – no click of the bar: the line stands.
      await folder.timerClick({ a: 'start', block: 'b', day: DAY } as never)
      await act('undo')
      expect(await front()).toBe('b')
      expect(w.current().note?.text).toContain('tego już nie cofniesz')
      expect(task()).toMatchObject({ state: 'done' })
      expect(task(nextTaskId('t1'))).toMatchObject({ state: 'queued' })
      expect(line()).toEqual({ id, text: 'Skończono: Raport · zadanie zrobione', actions: [{ id: 'back', label: 'Wraca na listę' }], dot: false })
      clock.now += 8_000
      await act('back')
      expect(await front()).toBe('b')
      expect(task()).toMatchObject({ state: 'queued', list: 'today', block: null, doneAt: null })
      expect(existsSync(join(dataDir, rel(nextTaskId('t1'))))).toBe(false)
      expect(line()).toMatchObject({ id, text: 'Skończono: Raport · zadanie wraca na listę', actions: [] })
      clock.now += 10_000
      await w.refresh()
      expect(line()).toBeNull()
    } finally {
      await folder.close('quit')
    }
  })

  it('10 s linii mija w trakcie zapisu „Wraca na listę” – linia zostaje z „Cofnij”, które cofa całe kliknięcie', async () => {
    day(block('tb', { task: 't1' }))
    write(rel('t1'), planned())
    let during: (() => Promise<void>) | null = null
    const { w, folder, clock, at, line, act, front } = await make(() => null, async () => {
      const f = during
      during = null
      await f?.()
    })
    try {
      const before = content()
      await w.act('start', undefined, 'bar')
      at(10 * 60 + 40)
      await w.act('finished', undefined, 'bar')
      const { id } = line()!
      clock.now += 8_900
      during = async () => {
        clock.now += 200
        await w.refresh()
        expect(line()?.id).toBe(id)
      }
      await act('back')
      expect(during).toBeNull()
      expect(task()).toMatchObject({ state: 'queued', block: null })
      expect(line()).toMatchObject({ id, text: 'Skończono: Raport · zadanie wraca na listę', actions: [{ id: 'undo', label: 'Cofnij' }] })
      await act('undo')
      expect(await front()).toBe('tb')
      expect(content()).toEqual(before)
    } finally {
      await folder.close('quit')
    }
  })

  it('to samo „Skończyłem” na telefonie i na komputerze przed synchronizacją: jedna wersja z wcześniejszą godziną, bez pytania o konflikt', async () => {
    day(block('tb', { task: 't1' }))
    write(rel('t1'), planned())
    const { w, folder, clock, at } = await make()
    try {
      await w.act('start', undefined, 'bar')
      at(10 * 60 + 40)
      await w.act('finished', undefined, 'bar')
      const first = task().doneAt!
      // The phone ticked it off by its own click a minute later, then – the other way round – two minutes earlier.
      for (const [i, doneAt] of [first + 60_000, first - 120_000].entries()) {
        const copy = `requests/t1-IPHONE-20261116T1041${i}0.json`
        write(copy, { ...listedRaw(planned(), 'done', doneAt), updatedAt: doneAt, updatedBy: 'iphone' })
        clock.now += 61_000
        await folder.check()
        expect([...folder.copyConflicts.values()]).toEqual([])
        expect(existsSync(join(dataDir, copy))).toBe(false)
        expect(task()).toMatchObject({ state: 'done', doneAt: Math.min(first, doneAt) })
      }
      // Taken back to the list on the phone meanwhile: not the same thing – a question as ever.
      const copy = 'requests/t1-IPHONE-20261116T105000.json'
      write(copy, { ...listedRaw(planned(), 'week', first), updatedAt: first, updatedBy: 'iphone' })
      clock.now += 61_000
      await folder.check()
      expect(folder.copyConflicts.get(copy)?.conflicts.map((c) => c.path[0])).toContain('doneAt')
    } finally {
      await folder.close('quit')
    }
  })

  it('zadanie zmienione po kliknięciu: „Cofnij” oddaje blok, a zadanie zostawia i mówi o tym; zapis zadania, który spotkał zmianę – blok skończony, zwykła linia i pytanie', async () => {
    day(block('tb', { task: 't1' }))
    write(rel('t1'), planned())
    let refuse = false
    const { w, folder, at, line, act, asked, front, clock } = await make((entries) => (refuse ? entries.map((): EditOutcome => ({ status: 'conflict' })) : null))
    try {
      await w.act('start', undefined, 'bar')
      at(10 * 60 + 40)
      refuse = true
      await w.act('finished', undefined, 'bar')
      expect(await front()).toBeNull()
      expect(line()).toMatchObject({ text: 'Skończono: Raport', actions: [{ id: 'undo', label: 'Cofnij' }] })
      expect(asked()).toEqual([taskQuestionId(DAY, 'tb')])
      expect(w.current().note?.text).toContain('Zadanie spotkało się ze zmianą')
      refuse = false
      await act('undo')
      expect(await front()).toBe('tb')

      clock.now += 1_000
      await w.act('finished', undefined, 'bar')
      const old = line()!.id
      // Back to „W tym tygodniu” in the window meanwhile.
      const done = (await folder.recordView(rel('t1'))) as Record<string, unknown>
      const moved = listedRaw(done, 'week', clock.now)
      await folder.edit([{ rel: rel('t1'), edits: Object.keys(moved).filter((k) => JSON.stringify(moved[k]) !== JSON.stringify(done[k])).map((k) => ({ path: [k], base: done[k], value: moved[k] })) }])
      await act('undo')
      expect(await front()).toBe('tb')
      expect(task()).toMatchObject({ list: 'week' })
      expect(w.current().note?.text).toBe(TICKED_TASK_CHANGED)
      // „Wraca na listę” of a line already gone writes nothing.
      clock.now += 1_000
      await w.act('line', `${old}|back`, 'bar')
      expect(w.current().note?.text).toBe(CLICK_LINE_OLD)
      expect(task()).toMatchObject({ list: 'week' })
    } finally {
      await folder.close('quit')
    }
  })
})
