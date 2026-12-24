/**
 * The day's one line of the bar in the evening (D1096, D1097, D1106), on a real data folder: „Jak minął dzień?” with the blocks „bez zapisu” going by their
 * plan and „jeszcze pracuję ▸” in place of „Koniec pracy?”; „N bloków bez zapisu” when there is nothing to rate; after the close „Niezrobione z „Dziś”: N ·
 * Wszystkie jutro (N)” with its „Cofnij” – both always on view, in a quiet mode and beside „Zadanie zrobione?” too.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { RITUAL_CASES_PAGE } from '@shared/engine/cases'
import { unrecordedBlocks, type CloseOptions } from '@shared/engine/ritual'
import type { FeltCost } from '@shared/model/events'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { CONFIRM_PAST_KEPT_TEXT } from '@shared/groupText'
import { barLines, CLICK_UNDO_MS, CLOSE_BY_PLAN_PHONE_TEXT, CLOSE_BY_PLAN_TEXT, CLOSE_WITHOUT_TEXT, dayClosedText, STILL_WORKING_TEXT, type WidgetView } from '@shared/widget'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'

const DAY = '2026-10-21'
const NEXT = addDays(DAY, 1)
let root: string
let dataDir: string

const put = (rel: string, value: unknown): void => {
  const at = join(dataDir, rel)
  mkdirSync(join(at, '..'), { recursive: true })
  writeFileSync(at, JSON.stringify(value))
}
const flex = (id: string, startMin: number, durationMin = 60, more: { task?: string } = {}) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', ...more })
/** The day without the layer's sessions: „a” 10:00, „b” 12:00, „late” 17:40–18:40 (due and not begun at 18:00, its place not over). */
const seedDay = (blocks = [flex('a', 10 * 60), flex('b', 12 * 60), flex('late', 17 * 60 + 40)]) => put(paths.day(DAY), { schema: 1, date: DAY, sessions: { londyn: 'no', ny: 'no' }, blocks })
const task = (id: string, more: Record<string, unknown> = {}) =>
  put(paths.record('request', id), { schema: 1, id, kind: 'task', title: `Zadanie ${id}`, categoryId: 'inne', createdAt: 1, state: 'queued', list: 'today', listDay: DAY, listSetDay: DAY, ...more })

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-bar-day-line-'))
  dataDir = join(root, 'data')
  seedDay()
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

async function make(o: { phone?: boolean; undoFails?: () => boolean; edit?: (write: () => ReturnType<DataFolder['edit']>) => ReturnType<DataFolder['edit']> } = {}) {
  const clock = { wall: placeLogical(DAY, 10 * 60), mono: 0 }
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '1.71.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true, ritualFrom: DAY })
  const closes: Array<{ feel: FeltCost | null; o?: CloseOptions }> = []
  const opened: string[] = []
  const w = new WidgetEngine({
    folder: () => folder,
    timer: async (c) => {
      const r = await folder.timerClick(c as never)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm }
    },
    edit: (entries) => (o.edit ? o.edit(() => folder.edit(entries)) : folder.edit(entries)),
    answer: async (id, answer, value) => {
      const r = await folder.answer(id, answer, value)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm }
    },
    seen: (ids, how) => folder.markSeen(ids, how),
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: false, hardEnd: false, reserve: false, reminders: false }),
    notify: () => false,
    showMain: (page) => void opened.push(page ?? ''),
    emit: () => undefined,
    log: () => undefined,
    now: () => clock.wall,
    mono: () => clock.mono,
    ...(o.phone ? { phone: true } : {}),
    closeDayFelt: async (day, feel, opts) => {
      closes.push({ feel, ...(opts ? { o: opts } : {}) })
      if (feel) await folder.userEvents([{ k: 'day.felt', day, at: clock.wall, feel }])
      const r = await folder.closeDay(day, 'ritual', opts)
      return r.ok ? { ok: true, why: null, written: r.written, ...(r.confirmed ? { confirmed: r.confirmed.length } : {}) } : { ok: false, why: r.why, written: [], ...(r.code ? { code: r.code } : {}) }
    },
    undoCloseDay: async (day, ids) => {
      if (o.undoFails?.()) return { ok: false, why: 'folder zajęty' }
      const r = await folder.undoClose(day, ids)
      return r.ok ? { ok: true, why: null, ...(r.kept ? { kept: r.kept.length } : {}) } : { ok: false, why: r.why }
    }
  })
  const to = (min: number) => {
    const ms = placeLogical(DAY, min) - clock.wall
    clock.wall += ms
    clock.mono += ms
    return w.refresh()
  }
  return { folder, w, to, clock, closes, opened }
}
type Made = Awaited<ReturnType<typeof make>>

const line = (v: WidgetView, prefix: string) => v.lines.find((l) => l.id.startsWith(prefix)) ?? null
const labels = (v: WidgetView, prefix: string) => line(v, prefix)?.actions.map((a) => a.label)
const click = (t: Made, id: string, act: string) => {
  t.clock.mono += 1_000
  return t.w.act('line', `${id}|${act}`, 'bar')
}

/** „a” 10:00–11:00 run and ended by „Skończyłem”, nothing after it: at 18:00 „Koniec pracy?” waits, „b” has no record, „late” still has its place. */
async function evening(t: Made) {
  await t.w.refresh()
  await t.w.act('start', undefined, 'bar')
  await t.to(11 * 60)
  await t.folder.timerClick({ a: 'finish', block: 'a' })
  await t.to(18 * 60)
}

describe('jedna linia dnia (D1097, D1106)', () => {
  it('„Koniec pracy?” i „Jak minął dzień?” to jedna linia: ocena, „1 według planu ▸”, „jeszcze pracuję ▸” (Przerwa · Pracuję) – z kropką i na miejscu pytania', async () => {
    const t = await make()
    await evening(t)
    const v = t.w.current()
    expect(line(v, 'workEnd:')).toBeNull()
    const l = line(v, 'dayFelt:')!
    expect(l.actions.map((a) => a.label)).toEqual(['lżej', 'jak zwykle', 'ciężej', '1 według planu ▸', STILL_WORKING_TEXT])
    expect(l.actions.find((a) => a.id === 'byPlan')!.more!.map((a) => a.label)).toEqual([CLOSE_BY_PLAN_TEXT, CLOSE_WITHOUT_TEXT, 'Otwórz'])
    expect(l.actions.find((a) => a.id === 'still')!.more!.map((a) => a.label)).toEqual(['Przerwa', 'Pracuję'])
    expect(l.dot).toBe(true)
    expect(v.dot).toBe(true)
    expect(l.asks).toMatch(new RegExp(`^workEnd:${DAY}:`))
    expect(v.lines[0]!.id).toBe(l.id)
    // Its sighting is the question's: written with the bar's click, also from a quiet mode's only row.
    expect(t.w.shownQuestions()).toContain(l.asks)
    expect(barLines(v.lines, true).shown.map((x) => x.id)).toEqual([l.id])
  })

  it('ocena: blok bez zapisu według planu, koniec pracy, praca przed nami do „Zaparkowane”, dzień zamknięty – jedno „Cofnij” cofa wszystko poza oceną', async () => {
    const t = await make()
    await evening(t)
    await click(t, `dayFelt:${DAY}`, 'heavier')
    expect(t.closes).toEqual([{ feel: 'heavier', o: { byPlan: ['b'], endWork: true } }])
    let st = await t.folder.dayState(DAY)
    expect(st.facts.closed).not.toBeNull()
    expect(st.facts.blocks.get('b')).toMatchObject({ startHow: 'plan', finished: true })
    expect(st.facts.blocks.get('late')!.parkedAt).not.toBeNull()
    expect(line(t.w.current(), 'dayClosed:')!.text).toBe(dayClosedText('heavier', 1))
    expect(dayClosedText('heavier', 1)).toBe('Dzień zamknięty · ciężej · 1 według planu')
    await click(t, `dayClosed:${DAY}`, 'undo')
    st = await t.folder.dayState(DAY)
    expect(st.facts.closed).toBeNull()
    expect(unrecordedBlocks(st)).toEqual(['b'])
    expect(st.facts.blocks.get('late')?.parkedAt ?? null).toBeNull()
    expect(line(t.w.current(), 'dayFelt:')!.asks).toBeDefined()
    expect((await t.folder.ritual(DAY)).feel.day).toBe('heavier')
  })

  it('„Zamknij bez nich”: zamyka bez potwierdzania i bez oceny; „Otwórz” otwiera rytuał w oknie i niczego nie zapisuje', async () => {
    const t = await make()
    await evening(t)
    await click(t, `dayFelt:${DAY}`, 'open')
    expect(t.opened).toEqual(['ritual'])
    expect(t.closes).toEqual([])
    await click(t, `dayFelt:${DAY}`, 'without')
    expect(t.closes).toEqual([{ feel: null, o: { endWork: true } }])
    expect(line(t.w.current(), 'dayClosed:')!.text).toBe('Dzień zamknięty')
    expect(unrecordedBlocks(await t.folder.dayState(DAY))).toEqual(['b'])
  })

  it('„1 według planu ▸ Według planu i zamknij”: bloki według planu i zamknięcie bez oceny (też telefon – „… zamknij dzień”)', async () => {
    const t = await make()
    await evening(t)
    await click(t, `dayFelt:${DAY}`, 'plan')
    expect(t.closes).toEqual([{ feel: null, o: { byPlan: ['b'], endWork: true } }])
    expect(line(t.w.current(), 'dayClosed:')!.text).toBe('Dzień zamknięty · 1 według planu')
    expect(unrecordedBlocks(await t.folder.dayState(DAY))).toEqual([])
    expect((await t.folder.ritual(DAY)).feel.day).toBeNull()

    rmSync(root, { recursive: true, force: true })
    mkdirSync(dataDir, { recursive: true })
    seedDay()
    const u = await make({ phone: true })
    await evening(u)
    expect(line(u.w.current(), 'dayFelt:')!.actions.find((a) => a.id === 'byPlan')!.more![0]).toEqual({ id: 'plan', label: CLOSE_BY_PLAN_PHONE_TEXT, accent: true })
  })

  it('„Cofnij” zamknięcia mówi o bloku zmienionym od tego czasu – zostaje, dzień się otwiera (T6397)', async () => {
    const t = await make()
    await evening(t)
    await click(t, `dayFelt:${DAY}`, 'usual')
    // The end of „b” corrected on another computer since.
    const at = t.clock.wall + 5_000
    const fix = { k: 'block.fix', block: 'b', at, start: null, end: placeLogical(DAY, 12 * 60 + 40), id: 'pcb-0', c: 'pcb', n: 0, t: at, l: at, v: 31, day: DAY, dom: 'timer' }
    writeFileSync(join(dataDir, paths.log(DAY, 'pcb')), JSON.stringify(fix) + '\n')
    t.clock.wall += 6_000
    await click(t, `dayClosed:${DAY}`, 'undo')
    const st = await t.folder.dayState(DAY)
    expect(st.facts.closed).toBeNull()
    expect(st.facts.blocks.get('b')!.startedAt).not.toBeNull()
    expect(t.w.current().note).toMatchObject({ text: CONFIRM_PAST_KEPT_TEXT, ok: true })
  })

  it('„Przerwa” odpowiada na „Koniec pracy?” – pytania nie ma, dzień otwarty, linia zostaje bez „jeszcze pracuję ▸”; „Pracuję” zaczyna pracę', async () => {
    const t = await make()
    await evening(t)
    await click(t, `dayFelt:${DAY}`, 'break')
    expect(t.closes).toEqual([])
    expect((await t.folder.readDay(DAY)).events.filter((e) => e.k === 'question.answer')).toMatchObject([{ answer: 'break' }])
    expect(labels(t.w.current(), 'dayFelt:') ?? []).not.toContain(STILL_WORKING_TEXT)

    rmSync(root, { recursive: true, force: true })
    mkdirSync(dataDir, { recursive: true })
    seedDay([flex('a', 10 * 60)])
    const u = await make()
    await evening(u)
    await click(u, `dayFelt:${DAY}`, 'working')
    if (u.w.current().pending) await u.w.act('confirm', undefined, 'bar').then(() => ((u.clock.mono += 1_000), u.w.act('confirm', undefined, 'bar')))
    expect(u.w.current().block).not.toBeNull()
    expect(line(u.w.current(), 'dayFelt:')).toBeNull()
  })

  it('nic do oceny (nic nie zaczęte): „3 bloki bez zapisu · Według planu i zamknij · Otwórz”; telefon – „… zamknij dzień”', async () => {
    for (const phone of [false, true]) {
      const t = await make({ phone })
      await t.to(20 * 60)
      const l = line(t.w.current(), 'dayPlan:')!
      expect(l).toMatchObject({ text: '3 bloki bez zapisu', dot: false })
      expect(l.actions.map((a) => a.label)).toEqual([phone ? CLOSE_BY_PLAN_PHONE_TEXT : CLOSE_BY_PLAN_TEXT, 'Otwórz'])
      expect(l.actions[0]!.accent).toBe(true)
      expect(line(t.w.current(), 'dayFelt:')).toBeNull()
      if (phone) continue
      await click(t, `dayPlan:${DAY}`, 'plan')
      expect(line(t.w.current(), 'dayClosed:')!.text).toBe('Dzień zamknięty · 3 według planu')
      expect(unrecordedBlocks(await t.folder.dayState(DAY))).toEqual([])
      await click(t, `dayClosed:${DAY}`, 'undo')
      expect(unrecordedBlocks(await t.folder.dayState(DAY))).toEqual(['a', 'b', 'late'])
    }
  })

  it('bez bloków bez zapisu i bez oceny – żadnej linii; „Koniec pracy?” potwierdzone wcześniej – linia bez „jeszcze pracuję ▸”, na końcu i w ciszy w „⋯”', async () => {
    seedDay([flex('a', 10 * 60)])
    const t = await make()
    await evening(t)
    await t.folder.timerClick({ a: 'workEnd' })
    await t.w.refresh()
    const v = t.w.current()
    expect(labels(v, 'dayFelt:')).toEqual(['lżej', 'jak zwykle', 'ciężej'])
    expect(line(v, 'dayFelt:')).toMatchObject({ dot: false })
    expect(barLines(v.lines, true).shown.map((x) => x.id)).not.toContain(`dayFelt:${DAY}`)
  })
})

describe('niezrobione z „Dziś” przy „Dzień zamknięty” (D1096)', () => {
  const record = (id: string) => JSON.parse(readFileSync(join(dataDir, paths.record('request', id)), 'utf8')) as Record<string, unknown>

  it('„Niezrobione z „Dziś”: 3 · Wszystkie jutro (2) · Pokaż ▸” – jedno kliknięcie daje „Wykonać” na jutro; sprawa z własną późniejszą datą zostaje', async () => {
    task('t1')
    task('t2')
    task('own', { doDate: '2026-10-30' })
    task('done', { state: 'done', list: 'done', doneAt: 1 })
    const t = await make()
    await evening(t)
    expect(line(t.w.current(), 'dayCases:')).toBeNull()
    await click(t, `dayFelt:${DAY}`, 'usual')
    const l = line(t.w.current(), 'dayCases:')!
    expect(l.text).toBe('Niezrobione z „Dziś”: 3')
    expect(l.actions.map((a) => a.label)).toEqual(['Wszystkie jutro (2)', 'Pokaż ▸'])
    // Beside „Dzień zamknięty”: both on view.
    expect(barLines(t.w.current().lines, false).shown.map((x) => x.id)).toEqual([`dayClosed:${DAY}`, `dayCases:${DAY}`])
    await click(t, `dayCases:${DAY}`, 'open')
    expect(t.opened).toEqual([RITUAL_CASES_PAGE])
    const before = record('t1')
    await click(t, `dayCases:${DAY}`, 'tomorrow')
    expect(['t1', 't2', 'own'].map((id) => record(id).doDate)).toEqual([NEXT, NEXT, '2026-10-30'])
    expect((await t.folder.casesRitual(DAY)).back.map((r) => r.id)).toEqual(['own'])
    expect((await t.folder.casesRitual(NEXT, placeLogical(NEXT, 8 * 60))).back.map((r) => r.id).sort()).toEqual(['t1', 't2'])
    expect(line(t.w.current(), 'dayCases:')).toMatchObject({ text: '2 sprawy na jutro', actions: [{ id: 'undo', label: 'Cofnij' }] })
    await click(t, `dayCases:${DAY}`, 'undo')
    const back = record('t1')
    expect([back.list, back.listDay, back.doDate ?? null]).toEqual([before.list, before.listDay, null])
    expect(line(t.w.current(), 'dayCases:')).toBeNull()
  })

  it('„Cofnij” spraw na jutro, którego nie udało się zapisać: mówi dlaczego, a linia stoi dalej i drugie „Cofnij” je przywraca (T6466)', async () => {
    task('t1')
    let fail = false
    const t = await make({ edit: (write) => (fail ? Promise.reject(new Error('folder zajęty')) : write()) })
    await evening(t)
    await click(t, `dayFelt:${DAY}`, 'usual')
    await click(t, `dayCases:${DAY}`, 'tomorrow')
    expect(record('t1').doDate).toBe(NEXT)
    fail = true
    await click(t, `dayCases:${DAY}`, 'undo')
    expect(t.w.current().note?.text).toBe('Nie zapisano: folder zajęty')
    expect(record('t1').doDate).toBe(NEXT)
    expect(line(t.w.current(), 'dayCases:')).toMatchObject({ text: '1 sprawa na jutro', actions: [{ id: 'undo', label: 'Cofnij' }] })
    fail = false
    await click(t, `dayCases:${DAY}`, 'undo')
    expect(record('t1').doDate ?? null).toBeNull()
    expect(line(t.w.current(), 'dayCases:')).toBeNull()
  })

  it('„Cofnij” zamknięcia, którego nie udało się zapisać: mówi dlaczego, obie linie stoją dalej, a drugie „Cofnij” otwiera dzień (T6466)', async () => {
    task('t1')
    let fail = false
    const t = await make({ undoFails: () => fail })
    await evening(t)
    await click(t, `dayFelt:${DAY}`, 'usual')
    fail = true
    await click(t, `dayClosed:${DAY}`, 'undo')
    expect(t.w.current().note?.text).toBe('folder zajęty')
    expect(line(t.w.current(), 'dayClosed:')?.actions).toEqual([{ id: 'undo', label: 'Cofnij' }])
    expect(line(t.w.current(), 'dayCases:')?.text).toBe('Niezrobione z „Dziś”: 1')
    fail = false
    await click(t, `dayClosed:${DAY}`, 'undo')
    expect(line(t.w.current(), 'dayClosed:')).toBeNull()
    expect(line(t.w.current(), 'dayCases:')).toBeNull()
    expect(line(t.w.current(), 'dayFelt:')).not.toBeNull()
  })

  const both = [`dayClosed:${DAY}`, `dayCases:${DAY}`]

  it('potwierdzone bloki z zadaniami pytają „Zadanie zrobione?” – „Cofnij” zamknięcia i „Wszystkie jutro” stoją mimo to na widoku (T6395)', async () => {
    seedDay([flex('a', 10 * 60), flex('p', 15 * 60 + 30, 60, { task: 't1' }), flex('q', 16 * 60 + 30, 60, { task: 't2' })])
    task('t1', { block: 'p', day: DAY, state: 'planned' })
    task('t2', { block: 'q', day: DAY, state: 'planned' })
    task('t3')
    const t = await make()
    await evening(t)
    await click(t, `dayFelt:${DAY}`, 'heavier')
    const v = t.w.current()
    expect(v.lines.filter((l) => l.id.startsWith('task:'))).toHaveLength(2)
    expect(line(v, 'dayClosed:')!.text).toBe('Dzień zamknięty · ciężej · 2 według planu')
    expect(line(v, 'dayCases:')!.text).toBe('Niezrobione z „Dziś”: 1')
    const { shown, extra } = barLines(v.lines, v.quiet)
    expect(shown.map((l) => l.id)).toEqual(both)
    expect(extra.filter((l) => l.id.startsWith('task:'))).toHaveLength(2)
    // After its 10 s the questions have the rows.
    t.clock.mono += CLICK_UNDO_MS + 1
    await t.w.refresh()
    expect(barLines(t.w.current().lines, false).shown.every((l) => l.id.startsWith('task:'))).toBe(true)
  })

  it('„Mniej pytań”: wynik kliknięcia stoi tam, gdzie klikałeś – obie linie na widoku, nie w „⋯” (T6395)', async () => {
    task('t1')
    const t = await make()
    await evening(t)
    await t.w.act('fewer', undefined, 'bar')
    const before = t.w.current()
    expect(before.quiet).toBe(true)
    expect(barLines(before.lines, before.quiet).shown.map((l) => l.id)).toContain(`dayFelt:${DAY}`)
    await click(t, `dayFelt:${DAY}`, 'heavier')
    const v = t.w.current()
    expect(v.quiet).toBe(true)
    expect(barLines(v.lines, v.quiet).shown.map((l) => l.id).filter((id) => !id.startsWith('clickUndo:'))).toEqual(both)
  })

  it('stoi tyle, co „Dzień zamknięty”; „Cofnij” zamknięcia zdejmuje ją; bez kliknięcia sprawy wracają jak dotąd (D383)', async () => {
    task('t1')
    const t = await make()
    await evening(t)
    await click(t, `dayFelt:${DAY}`, 'usual')
    await click(t, `dayClosed:${DAY}`, 'undo')
    expect(line(t.w.current(), 'dayCases:')).toBeNull()
    await click(t, `dayFelt:${DAY}`, 'usual')
    expect(line(t.w.current(), 'dayCases:')).not.toBeNull()
    t.clock.mono += CLICK_UNDO_MS + 1
    await t.w.refresh()
    expect(line(t.w.current(), 'dayCases:')).toBeNull()
    expect(record('t1')).toMatchObject({ list: 'today' })
    expect(record('t1').doDate ?? null).toBeNull()
  })

  it('nic niezrobionego na „Dziś” – bez linii', async () => {
    const t = await make()
    await evening(t)
    await click(t, `dayFelt:${DAY}`, 'usual')
    expect(line(t.w.current(), 'dayClosed:')).not.toBeNull()
    expect(line(t.w.current(), 'dayCases:')).toBeNull()
  })
})
