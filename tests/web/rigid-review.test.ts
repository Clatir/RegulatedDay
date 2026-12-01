/**
 * „Sztywna oś” (D708, D701) w oknie – poprawki po przeglądzie r1: zaplanowanie sprawy (jednej, grupy) i „Dodaj” w „Tygodniu” na bloku stałym
 * mówi „nakłada się na stały (HH:MM)” (D701, jak „Dodaj” w „Dziś”); „Rozsuń” nic nie zapisuje, gdy ruszone bloki nie stoją już tam, gdzie je
 * postawił ruch. Każdy test pada na 3cc9a338.
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { computeDay } from '@shared/engine/day'
import { marketDay } from '@shared/calendar/holidays'
import { createDay } from '@shared/engine/createDay'
import { dayFileFrom, templateFrom, type PlanBlock } from '@shared/model/plan'
import { newTask, requestFrom } from '@shared/model/requests'
import { plDateWithWeekday } from '@shared/format'
import { placeLogical } from '@shared/time/day'
import { showCasesLine } from '@renderer/features/cases/groupActions'
import { planningOfGroup } from '@renderer/features/cases/groupPlan'
import { planningOf } from '@renderer/features/cases/planOnAxis'
import { changeDayGroup, daySpread, spreadDays, SPREAD_CHANGED_TEXT } from '@renderer/features/today/groupActions'
import { dragChange, moveOverlap, moveSpread, planAfter } from '@renderer/features/today/dayPush'
import { addWeekBlocks } from '@renderer/features/week/weekActions'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { block, lm, Scenario } from '../unit/engine/dsl'

// Far ahead of the real clock; „today” of the window before the days used.
const TODAY = '2098-12-31'
const D1 = '2099-01-05'
const AT = placeLogical(TODAY, 5 * 60)
const flex = (id: string, at: string, min: number): PlanBlock => block({ id, cat: 'inne', at, min, origin: 'user' })
const fixed = (id: string, at: string, min: number): PlanBlock => block({ id, cat: 'inne', at, min, fixed: true, origin: 'user' })
const fileOf = (date: string, plan: readonly PlanBlock[]): RawRecord => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })
const dateOf = (rel: string) => /(\d{4}-\d{2}-\d{2})\.json$/.exec(rel)![1]!
const startsOf = (raw: RawRecord | null | undefined, date: string) => Object.fromEntries(dayFileFrom(raw ?? {}, date).blocks.map((b) => [b.id, b.startMin]))

const data = useData.getState()
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
})

/** The folder behind the window: the day files change as the edits apply. */
function stub(start: Record<string, RawRecord | null>) {
  const files: Record<string, RawRecord | null> = { ...start }
  const sent: EditEntry[][] = []
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.filter((d) => d in files).map((d) => [d, files[d] ?? null])),
    dayData: async (date) => ({ date, dayFile: files[date] ?? null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }),
    edit: async (entries) => {
      sent.push(entries)
      return entries.map((e) => {
        const date = dateOf(e.rel)
        files[date] = e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (files[date] ?? {}))
        return { status: 'applied' as const }
      })
    },
    planPushed: async () => undefined,
    logEvents: async () => undefined,
    dataView: async () => ({ today: TODAY }) as DataView
  }
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
  useData.setState({ view: { today: TODAY } as DataView })
  return { files, sent }
}

/** A day to come (`D1`) with a fixed block 12:00–13:00, as the window counts it. */
function dayModel(): DayModel {
  const sc = new Scenario({ date: D1, plan: [fixed('f', '12:00', 60), flex('z', '15:00', 30)] })
  const ctx = sc.contextAt(sc.at('08:00'))
  return { date: D1, ctx, state: computeDay(ctx), data: { dayFile: null }, dayFile: null } as unknown as DayModel
}
const task = (id: string, min: number) => requestFrom(newTask(id, placeLogical(TODAY, 300), TODAY, { title: id, estimateMin: min, list: 'today' })!)!

describe('6. D701 – zaplanowanie elastycznego na stały: „nakłada się na stały (HH:MM)”', () => {
  it('„Zaplanuj…” jednej sprawy 11:30 (60 min) na stałym 12:00 – fixedAt 12:00 (dymek po zapisie); obok stałego – null', () => {
    const m = dayModel()
    // Before: no word of it – `fixedAt` undefined.
    expect(planningOf(m, TODAY, task('t', 60), lm('11:30')).fixedAt).toBe(lm('12:00'))
    expect(planningOf(m, TODAY, task('t', 60), lm('10:00')).fixedAt).toBeNull()
  })

  it('grupa spraw od 11:00 (30 + 60 min) – druga leży na stałym: fixedAt 12:00; linia „Zaplanowano 2 sprawy · nakłada się na stały (12:00)”', () => {
    const m = dayModel()
    const p = planningOfGroup(m, TODAY, [task('a', 30), task('b', 60)], lm('11:00'))
    expect(p.fixedAt).toBe(lm('12:00'))
    showCasesLine('today', 'Zaplanowano', { saved: true, changed: 2, skipped: [], undo: [], fixedAt: p.fixedAt })
    expect(useGroupLine.getState().lines.today?.text).toBe('Zaplanowano 2 sprawy · nakłada się na stały (12:00)')
  })

  it('przegląd całości 1.42.0: stały 10:00–11:30 biegnie, „Zaplanuj…” 10:45 – fixedAt 10:00 (ostrzeżenie; biegnący nie do „Rozsuń”)', () => {
    const sc = new Scenario({ date: D1, plan: [fixed('f', '10:00', 90)] }).observe('07:00', null).start('f', '10:00')
    const ctx = sc.contextAt(sc.at('10:20'))
    const m = { date: D1, ctx, state: computeDay(ctx), data: { dayFile: null }, dayFile: null } as unknown as DayModel
    expect(planningOf(m, D1, task('t', 30), lm('10:45')).fixedAt).toBe(lm('10:00'))
  })

  it('„Dodaj” w „Tygodniu” na stałym – dymek „nakłada się na stały (12:00)” po zapisie', async () => {
    stub({ [D1]: fileOf(D1, [fixed('f', '12:00', 60)]) })
    const r = await addWeekBlocks([{ date: D1, block: flex('x', '11:30', 60) }], TODAY)
    expect(r.saved).toEqual([D1])
    expect(useUi.getState().toasts.map((t) => t.text)).toContain('nakłada się na stały (12:00)')
  })
})

describe('9. „Rozsuń” – ruszone bloki muszą stać tam, gdzie je postawił ruch', () => {
  it('„Przesuń o +15”, potem „Cofnij” ruchu: „Rozsuń” nic nie zapisuje – „Plan zmienił się…”', async () => {
    const plan = [flex('a', '11:00', 60), flex('b', '12:00', 60), flex('c', '13:00', 30)]
    const s = stub({ [TODAY]: fileOf(TODAY, plan) })
    const r = await changeDayGroup(TODAY, ['a', 'b'], { k: 'shift', minutes: 15 }, { at: AT })
    expect(r.spread?.map((d) => d.pushed.map((p) => [p.id, p.startMin]))).toEqual([[['c', lm('13:15')]]])
    expect(await r.undo!()).toEqual({ saved: true, restored: 2, kept: 0 })
    expect(startsOf(s.files[TODAY], TODAY)).toEqual({ a: lm('11:00'), b: lm('12:00'), c: lm('13:00') })
    // Before: „c” still at 13:00 – pushed to 13:15 behind blocks that are no longer there.
    expect(await spreadDays('today', r.spread!, AT)).toBe(SPREAD_CHANGED_TEXT)
    expect(startsOf(s.files[TODAY], TODAY)).toEqual({ a: lm('11:00'), b: lm('12:00'), c: lm('13:00') })
  })
})

describe('przegląd r2 – „Rozsuń” po „Cofnij”, oś w `moveOverlap`, dymek „Tygodnia” z dniami', () => {
  const D2 = '2099-01-06'

  it('przeniesienie na inny dzień, „Cofnij”, „Rozsuń”: ruszonych nie ma już w pliku dnia – nic nie zapisane', async () => {
    const s = stub({ [D1]: fileOf(D1, [flex('x', '11:00', 60), flex('y', '12:00', 60)]), [D2]: fileOf(D2, [flex('a', '11:30', 30), flex('b', '13:00', 30)]) })
    const r = await changeDayGroup(D1, ['x', 'y'], { k: 'moveTo', date: D2 }, { at: AT })
    expect(r.spread?.[0]?.pushed.length).toBe(2)
    expect(await r.undo!()).toEqual({ saved: true, restored: 2, kept: 0 })
    // Before: x and y gone from the file – read as the plan's own blocks („stand”), a and b pushed behind blocks no longer there.
    expect(await spreadDays('today', r.spread!, AT)).toBe(SPREAD_CHANGED_TEXT)
    expect(startsOf(s.files[D2], D2)).toEqual({ a: lm('11:30'), b: lm('13:00') })
  })

  it('wydłużenie dolną krawędzią, potem „Cofnij” (długość wróciła, start ten sam): „Rozsuń” nic nie zapisuje', async () => {
    const plan = [flex('x', '11:00', 60), flex('c', '12:00', 30)]
    const s = stub({ [D1]: fileOf(D1, plan) })
    const sc = new Scenario({ date: D1, plan })
    const ctx = sc.contextAt(sc.at('08:00'))
    const d = { ctx, state: computeDay(ctx) }
    const span = (a: string, b: string) => ({ startMin: lm(a), endMin: lm(b) })
    const c = dragChange(d, 'x', span('11:00', '12:30'), 'end', span('11:00', '12:00'), true)!
    const spread = moveSpread(d, c)
    expect(spread.map((p) => [p.id, p.startMin])).toEqual([['c', lm('12:30')]])
    // The file as „Cofnij” left it: x back to 60 min at the same start. Before: only the start compared – c pushed behind an end no longer there.
    expect(await spreadDays('today', [daySpread(D1, planAfter(ctx.plan, c), spread, ['x'])], AT)).toBe(SPREAD_CHANGED_TEXT)
    expect(startsOf(s.files[D1], D1)).toEqual({ x: lm('11:00'), c: lm('12:00') })
  })

  it('`moveOverlap` z osią: dzień przyszły z sesją o typowej długości – plan (14:00–17:00) widzi stały pod blokiem, prognoza (14:00–15:00) nie', () => {
    const plan = [block({ id: 'ny', cat: 'sesja', at: '14:00', min: 180, fixed: true, origin: 'session', source: 'ny' }), flex('x', '10:00', 60)]
    const sc = new Scenario({ date: D1, plan })
    const ctx = sc.contextAt(sc.at('08:00'), { typicalSessionMin: { ny: 60 } })
    const d = { ctx, state: computeDay(ctx) }
    const c = dragChange(d, 'x', { startMin: lm('16:00'), endMin: lm('17:00') }, null, { startMin: lm('10:00'), endMin: lm('11:00') }, true)!
    expect(moveOverlap(d, c, 'forecast').fixedAt).toBeNull()
    // Before: the axis ignored – the forecast's always.
    expect(moveOverlap(d, c, 'plan').fixedAt).toBe(lm('14:00'))
  })

  it('„Dodaj” w „Tygodniu” na stałym w dwóch dniach: jeden dymek z dniami', async () => {
    stub({ [D1]: fileOf(D1, [fixed('f', '12:00', 60)]), [D2]: fileOf(D2, [fixed('g', '12:15', 60)]) })
    const r = await addWeekBlocks(
      [D1, D2].map((date) => ({ date, block: flex('x', '11:30', 60) })),
      TODAY
    )
    expect(r.saved).toEqual([D1, D2])
    // Before: „nakłada się na stały (12:00) · nakłada się na stały (12:15)” – without the days.
    expect(useUi.getState().toasts.map((t) => t.text)).toContain(`${plDateWithWeekday(D1)}: nakłada się na stały (12:00) · ${plDateWithWeekday(D2)}: nakłada się na stały (12:15)`)
  })
})

describe('przegląd r3 – „Rozsuń” po przesunięciu bloków z szablonu', () => {
  it('blok z szablonu „po” innym: „Przesuń o +30” obu, „Rozsuń” zapisuje (czego nie ma w pliku dnia, liczy się jak plan – `blockNow`)', async () => {
    const tpl = templateFrom({ id: 't', dayType: 'zwykly', versions: [{ from: '2020-01-01', blocks: [{ id: 'a', categoryId: 'inne', startMin: lm('11:00'), durationMin: 30 }, { id: 'z', categoryId: 'inne', startMin: null, anchor: 'a', durationMin: 30 }] }] })!
    const ids = createDay({ date: D1, changes: [], templates: [tpl], lectures: [], series: [], dayFile: null, holidays: marketDay, at: null }).blocks.filter((b) => b.origin === 'template').map((b) => b.id)
    expect(ids).toHaveLength(2)
    const s = stub({ [D1]: fileOf(D1, [flex('c', '12:15', 30)]) })
    useData.setState({ templates: [tpl] })
    const r = await changeDayGroup(D1, ids, { k: 'shift', minutes: 30 }, { at: AT })
    expect(r.spread?.map((d) => d.pushed.map((p) => [p.id, p.startMin]))).toEqual([[['c', lm('12:30')]]])
    // Before: a block not in the day's file read as „gone” – „Plan zmienił się…”, nothing written.
    expect(await spreadDays('today', r.spread!, AT)).toBeUndefined()
    expect(startsOf(s.files[D1], D1).c).toBe(lm('12:30'))
  })
})

describe('przegląd r3 – dymek „Dodaj” w „Tygodniu”', () => {
  it('dwa dni zapisane, stały tylko w jednym: dymek z datą tego dnia', async () => {
    const D2 = '2099-01-06'
    stub({ [D1]: fileOf(D1, [fixed('f', '12:00', 60)]), [D2]: fileOf(D2, []) })
    const r = await addWeekBlocks(
      [D1, D2].map((date) => ({ date, block: flex('x', '11:30', 60) })),
      TODAY
    )
    expect(r.saved).toEqual([D1, D2])
    // Before: without the date – which of the two days is not said.
    expect(useUi.getState().toasts.map((t) => t.text)).toContain(`${plDateWithWeekday(D1)}: nakłada się na stały (12:00)`)
  })
})

describe('przegląd r4 – „Rozsuń” po „Cofnij” bloku z szablonu i po „Usuń” ruszonego', () => {
  const tplOf = () => templateFrom({ id: 't', dayType: 'zwykly', versions: [{ from: '2020-01-01', blocks: [{ id: 'a', categoryId: 'inne', startMin: lm('11:00'), durationMin: 30 }] }] })!
  const templateId = (tpl: ReturnType<typeof tplOf>) => createDay({ date: D1, changes: [], templates: [tpl], lectures: [], series: [], dayFile: null, holidays: marketDay, at: null }).blocks.find((b) => b.origin === 'template')!.id

  it('blok szablonu 11:00 + c 11:45: „Przesuń o +30”, „Cofnij”, „Rozsuń” – nic nie zapisane', async () => {
    const tpl = tplOf()
    const a = templateId(tpl)
    const s = stub({ [D1]: fileOf(D1, [flex('c', '11:45', 30)]) })
    useData.setState({ templates: [tpl] })
    const r = await changeDayGroup(D1, [a], { k: 'shift', minutes: 30 }, { at: AT })
    expect(r.spread?.map((d) => d.pushed.map((p) => [p.id, p.startMin]))).toEqual([[['c', lm('12:00')]]])
    await r.undo!()
    // Before: the block of the template gone from the file read as the plan after the move – „stands”, c pushed behind a block back at 11:00.
    expect(await spreadDays('today', r.spread!, AT)).toBe(SPREAD_CHANGED_TEXT)
    expect(startsOf(s.files[D1], D1).c).toBe(lm('11:45'))
  })

  it('przeciągnięcie jednego bloku szablonu („Dziś”, `liesOf`), potem „Cofnij” (plik bez niego): „Rozsuń” nic nie zapisuje', async () => {
    const tpl = tplOf()
    const a = templateId(tpl)
    const s = stub({ [D1]: fileOf(D1, [flex('c', '11:45', 30)]) })
    useData.setState({ templates: [tpl] })
    const plan = [...createDay({ date: D1, changes: [], templates: [tpl], lectures: [], series: [], dayFile: null, holidays: marketDay, at: null }).blocks, flex('c', '11:45', 30)]
    const sc = new Scenario({ date: D1, plan })
    const ctx = sc.contextAt(sc.at('08:00'))
    const d = { ctx, state: computeDay(ctx) }
    const c = dragChange(d, a, { startMin: lm('11:30'), endMin: lm('12:00') }, null, { startMin: lm('11:00'), endMin: lm('11:30') }, true)!
    const spread = moveSpread(d, c)
    expect(spread.map((p) => [p.id, p.startMin])).toEqual([['c', lm('12:00')]])
    expect(await spreadDays('today', [daySpread(D1, planAfter(ctx.plan, c), spread, [a])], AT)).toBe(SPREAD_CHANGED_TEXT)
    expect(startsOf(s.files[D1], D1).c).toBe(lm('11:45'))
  })

  it('„Przesuń o +30” bloku użytkownika, potem „Usuń” go: „Rozsuń” nic nie zapisuje', async () => {
    const s = stub({ [D1]: fileOf(D1, [flex('x', '11:00', 30), flex('c', '11:45', 30)]) })
    const r = await changeDayGroup(D1, ['x'], { k: 'shift', minutes: 30 }, { at: AT })
    expect(r.spread?.[0]?.pushed.map((p) => p.id)).toEqual(['c'])
    s.files[D1] = fileOf(D1, [flex('c', '11:45', 30)])
    expect(await spreadDays('today', r.spread!, AT)).toBe(SPREAD_CHANGED_TEXT)
    expect(startsOf(s.files[D1], D1)).toEqual({ c: lm('11:45') })
  })
})
