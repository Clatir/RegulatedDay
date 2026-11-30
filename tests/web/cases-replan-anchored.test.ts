/**
 * A sprawa planned again (D384, T761): its old block leaves its day, and with it the blocks set „po:” it (the cascade of anchors, `dayPlan`)
 * – but never one that has begun (T3140): a block running, paused or done „po:” the old block stays in the day with its own start (its anchor
 * taken off) at the place its plan had it; one not begun leaves as before. One rule for the write (`casePlan`, the day's file), the axis under
 * „Zaplanuj…” (`planningOf` – D658) and the search of places (`withoutBlocks` – D659); „Cofnij” brings the anchor back.
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { setAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { blockFactsOf, caseBlock, caseItems, casePlan, morningPlan } from '@shared/engine/cases'
import { marketDay } from '@shared/calendar/holidays'
import { dayContextOf, type PlanInputs } from '@shared/engine/context'
import { dayPlan } from '@shared/engine/createDay'
import { decompressBlockId } from '@shared/engine/decompress'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { withoutBlocks } from '@shared/engine/gapSlots'
import { dayFileFrom, planBlock, PLAN_MAX, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { newTask, requestFrom } from '@shared/model/requests'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { planningOfGroup } from '@renderer/features/cases/groupPlan'
import { planningOf } from '@renderer/features/cases/planOnAxis'
import { axisPreview, plannedOf } from '@renderer/features/cases/planPreview'
import { planCase, planMorning, undoCase } from '@renderer/store/cases'
import { planCases, type CaseFit } from '@renderer/store/casesGroup'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { useUi } from '@renderer/store/ui'
import { block, lm, Scenario } from '../unit/engine/dsl'

// A day far ahead of the real clock: today for the write is that day itself (`at` on it), never one gone by.
const D = '2099-03-02'
const data = useData.getState()
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
})

const own = (id: string, at: string | null, min: number, o: { after?: string; task?: string } = {}): PlanBlock =>
  planBlock({ ...block({ id, cat: 'inne', ...(at ? { at } : {}), ...(o.after ? { after: o.after } : {}), min, origin: 'user' }), ...(o.task ? { task: o.task } : {}) })
/** The day: the sprawa's old block 9:00–9:30, „B” after it (begun), „C” after it (not begun), „E” after „B” (not begun). */
const blocks = () => [own('old', '09:00', 30, { task: 't1' }), own('B', null, 45, { after: 'old' }), own('C', null, 15, { after: 'old' }), own('E', null, 20, { after: 'B' })]
const fileOf = (): RawRecord => ({ schema: 1, date: D, blocks: blocks().map((b) => ({ ...b })) })
const planned = () => ({ ...newTask('t1', placeLogical(D, 300), D, { title: 'Raport', estimateMin: 30, list: 'today' })!, day: D, block: 'old', state: 'planned' })
const byId = (bs: readonly PlanBlock[]) => Object.fromEntries(bs.map((b) => [b.id, { startMin: b.startMin, anchor: b.anchor }]))

describe('zapis (`casePlan`): zaczęty blok „po:” starym blokiem sprawy zostaje (T3140)', () => {
  it('biegnący albo skończony „B” – własny start 9:30 (gdzie stał), bez kotwicy; niezaczęty „C” jak dotąd – z kotwicą do zdjętego (dzień go zdejmuje); „E” przy „B”', () => {
    const p = casePlan({ record: planned(), date: D, startMin: lm('15:00'), files: { [D]: fileOf() }, rules: DEFAULT_SETTINGS.categories, at: placeLogical(D, lm('10:00')), begun: (_d, id) => id === 'B' })
    if (!p || 'refused' in p) throw new Error('not planned')
    const after = dayFileFrom(p.days[D], D).blocks
    expect(after.some((b) => b.id === 'old')).toBe(false)
    expect(byId(after)).toMatchObject({ B: { startMin: lm('09:30'), anchor: null }, C: { anchor: 'old' }, E: { anchor: 'B' } })
  })

  it('nic zaczętego – plik jak dotąd (stary blok wychodzi, zakotwiczone zostają z kotwicą – dzień je zdejmuje)', () => {
    const p = casePlan({ record: planned(), date: D, startMin: lm('15:00'), files: { [D]: fileOf() }, rules: DEFAULT_SETTINGS.categories, at: placeLogical(D, lm('10:00')), begun: () => false })
    if (!p || 'refused' in p) throw new Error('not planned')
    expect(byId(dayFileFrom(p.days[D], D).blocks)).toMatchObject({ B: { anchor: 'old' }, C: { anchor: 'old' }, E: { anchor: 'B' } })
  })
})

describe('plan poranny (`morningPlan`): stary zaparkowany blok sprawy wychodzi, zaczęty „po:” nim zostaje (T3140)', () => {
  it('„B” zaczęty – własny start 9:30 bez kotwicy; „C” niezaczęty – jak dotąd', () => {
    const out = morningPlan({ date: D, dayFile: fileOf(), requests: [], tasks: [planned()], startMin: lm('15:00'), rules: DEFAULT_SETTINGS.categories, at: placeLogical(D, lm('10:00')), goneOf: () => new Set(['old']), begun: (_d, id) => id === 'B' })
    const after = dayFileFrom(out.days[D], D).blocks
    expect(after.some((b) => b.id === 'old')).toBe(false)
    expect(byId(after)).toMatchObject({ B: { startMin: lm('09:30'), anchor: null }, C: { anchor: 'old' } })
  })
})

describe('okno: zapis „Postaw na osi” i jego „Cofnij” (T3140)', () => {
  /** The folder behind the window: the days' files as the edits lay them (the log says „B” began). */
  function stub(records: RawRecord[], days: Record<string, RawRecord | null>, gone: string[] = []) {
    const sent: EditEntry[][] = []
    const state = { days: { ...days } }
    const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: records, routines: [], series: [], seriesDays: {} }) as unknown as DataView
    const files = (dates: string[]) => Object.fromEntries(dates.filter((d) => d in state.days).map((d) => [d, state.days[d] ?? null]))
    const rd: Partial<RdApi> = {
      dayFiles: async (dates) => files(dates),
      caseDays: async (dates) => ({ files: files(dates), gone: Object.fromEntries(dates.filter((d) => d in state.days).map((d) => [d, gone])), begun: Object.fromEntries(dates.filter((d) => d in state.days).map((d) => [d, ['B']])) }),
      edit: async (entries) => {
        sent.push(entries)
        for (const e of entries) {
          const date = e.rel.startsWith('days/') ? Object.keys(state.days).find((d) => paths.day(d) === e.rel) : undefined
          if (!date) continue
          let out: unknown = state.days[date] ?? {}
          for (const f of e.edits) out = setAt(out, f.path, f.value)
          state.days[date] = out as RawRecord
        }
        return entries.map(() => ({ status: 'applied' as const }))
      },
      dataView: async () => view(),
      planPushed: async () => undefined
    }
    ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
    useData.setState({ view: view(), rd: rdFrom({}), requests: records.map((r) => requestFrom(r)!) })
    return { sent, state }
  }

  it('plan poranny (`planMorning`) liczy start „B” na planie dnia z migawką (`planOf` z „Dziś”) – stary zaparkowany blok „po:” bloku szablonu (T3149)', async () => {
    const X = planBlock({ ...block({ id: 'X', cat: 'inne', at: '08:00', min: 60, origin: 'template' }) })
    const old = own('old', null, 30, { after: 'X', task: 't1' })
    const B = own('B', null, 45, { after: 'old' })
    const { state } = stub([planned() as RawRecord], { [D]: { schema: 1, date: D, blocks: [old, B].map((b) => ({ ...b })) } }, ['old'])
    // „Now” on that day (the day of the step, not a day to come): the real clock moved there.
    const now = Date.now
    Date.now = () => placeLogical(D, lm('10:00'))
    try {
      const r = await planMorning(D, null, { requests: [], tasks: ['t1'] }, lm('15:00'), () => [X, old, B])
      expect(r.saved).toBe(true)
    } finally {
      Date.now = now
    }
    expect(byId(dayFileFrom(state.days[D], D).blocks)).toMatchObject({ B: { startMin: lm('09:30'), anchor: null } })
    // „Dziś” gives the plan of its day (its snapshot with the file).
    const { readFileSync } = await import('node:fs')
    expect(readFileSync('src/renderer/features/today/MorningPlan.tsx', 'utf8')).toContain('start, (d, file) => (d === date ? dayPlan(model.ctx.snapshot, file) : undefined))')
  })

  it('plik po zapisie: „B” z własnym startem bez kotwicy; „Cofnij” – kotwica wraca, stary blok też', async () => {
    const { state } = stub([planned() as RawRecord], { [D]: fileOf() })
    const r = await planCase('t1', D, lm('15:00'))
    expect(r.saved).toBe(true)
    const after = dayFileFrom(state.days[D], D).blocks
    expect(after.some((b) => b.id === 'old')).toBe(false)
    expect(byId(after)).toMatchObject({ B: { startMin: lm('09:30'), anchor: null } })
    expect((await undoCase(r.undo)).saved).toBe(true)
    const back = dayFileFrom(state.days[D], D).blocks
    expect(byId(back)).toMatchObject({ old: { startMin: lm('09:00'), anchor: null }, B: { anchor: 'old' }, C: { anchor: 'old' }, E: { anchor: 'B' } })
  })
})

describe('podgląd osi (`planningOf`, D658) i szukanie miejsc (`withoutBlocks`, D659) – ta sama reguła (T3140)', () => {
  /** The day at 10:00: „B” began at 9:30 (running), the rest not begun. */
  function model(): DayModel {
    const s = new Scenario({ date: D, plan: blocks() }).observe('07:00', null).start('B', '09:30')
    const ctx = s.contextAt(s.at('10:00'))
    const state = computeDay(ctx)
    return { date: D, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }), data: { dayFile: null, complete: true, unknown: false, away: false }, dayFile: null } as unknown as DayModel
  }
  const r = () => requestFrom(planned())!

  it('plan po zmianie = zapis: „B” zostaje z własnym startem 9:30 (nie „schodzi”), „C” schodzi, „E” zostaje przy „B”', () => {
    const m = model()
    const p = planningOf(m, D, r(), lm('15:00'))
    expect(byId(p.after)).toMatchObject({ B: { startMin: lm('09:30'), anchor: null }, E: { anchor: 'B' } })
    expect(p.after.some((b) => b.id === 'C' || b.id === 'old')).toBe(false)
    const names = { rd: rdFrom({}), settings: m.state.settings, routines: [], requests: [r()] }
    const axis = axisPreview(m, D, names, plannedOf(m, D, [r()], lm('15:00'), { group: false }), [], placeLogical(D, lm('10:00')))
    const tile = (id: string) => axis.tiles.find((t) => t.id === id)
    expect(tile('B')?.gone).toBeUndefined()
    expect(tile('C')?.gone).toBe(true)
    expect(tile('old')?.gone).toBe(true)
  })

  it('szukanie miejsc D659 widzi „B” jako zostający (bez starego bloku sprawy – z własnym startem)', () => {
    const m = model()
    const day = withoutBlocks({ ctx: m.ctx, state: m.state, energy: m.energy }, new Set(['old']))
    expect(byId(day.ctx.plan)).toMatchObject({ B: { startMin: lm('09:30'), anchor: null }, E: { anchor: 'B' } })
    expect(day.ctx.plan.some((b) => b.id === 'C' || b.id === 'old')).toBe(false)
  })
})

describe('przegląd r1 (T3145–T3148): start zostającego bloku – zawsze ważny, ten sam w zapisie i w podglądzie', () => {
  const rec = () => planned() as RawRecord
  const at10 = placeLogical(D, lm('10:00'))
  /** The file blocks after `casePlan` read again as the day's file reads them (`planBlockFrom` – a block it refuses is gone). */
  const write = (file: RawRecord, o: { begun: string[]; started?: Record<string, number>; plan?: PlanBlock[] }) => {
    const p = casePlan({
      record: rec(),
      date: D,
      startMin: lm('15:00'),
      files: { [D]: file },
      rules: DEFAULT_SETTINGS.categories,
      at: at10,
      begun: (_d, id) => o.begun.includes(id),
      started: (_d, id) => o.started?.[id],
      ...(o.plan ? { planOf: () => o.plan } : {})
    })
    if (!p || 'refused' in p) throw new Error('not planned')
    return dayFileFrom(JSON.parse(JSON.stringify(p.days[D])), D).blocks
  }

  it('stary blok sprawy „po:” bloku szablonu (tylko w migawce): zapis liczy start z planu dnia – „B” 9:30 bez kotwicy, jak podgląd (T3145)', () => {
    const X = planBlock({ ...block({ id: 'X', cat: 'inne', at: '08:00', min: 60, origin: 'template' }) })
    const old = own('old', null, 30, { after: 'X', task: 't1' })
    const B = own('B', null, 45, { after: 'old' })
    const file: RawRecord = { schema: 1, date: D, blocks: [old, B].map((b) => ({ ...b })) }
    const after = write(file, { begun: ['B'], started: { B: lm('09:31') }, plan: [X, old, B] })
    expect(byId(after)).toMatchObject({ B: { startMin: lm('09:30'), anchor: null } })
    // The axis under „Zaplanuj…” – the same.
    const s = new Scenario({ date: D, plan: [X, old, B] }).observe('07:00', null).start('B', '09:31')
    const ctx = s.contextAt(s.at('10:00'))
    const state = computeDay(ctx)
    const m = { date: D, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }), data: { dayFile: null }, dayFile: null } as unknown as DayModel
    expect(byId(planningOf(m, D, requestFrom(planned())!, lm('15:00')).after)).toMatchObject({ B: { startMin: lm('09:30'), anchor: null } })
  })

  it('start z łańcucha poza dobą (stary 03:00–04:00): start z faktów (01:00), „B” zostaje po ponownym odczycie pliku (T3146)', () => {
    const file: RawRecord = { schema: 1, date: D, blocks: [own('old', '03:00', 60, { task: 't1' }), own('B', null, 45, { after: 'old' })].map((b) => ({ ...b })) }
    const after = write(file, { begun: ['B'], started: { B: lm('01:00') } })
    expect(byId(after)).toMatchObject({ B: { startMin: lm('01:00'), anchor: null } })
  })

  it('łańcuch kotwic dłuższy niż 20: „B” zostaje z ważnym startem – z faktów (T3146)', () => {
    const chain = Array.from({ length: 22 }, (_, i) => own(`C${i + 1}`, null, 5, { after: i === 0 ? 'old' : `C${i}` }))
    const file: RawRecord = { schema: 1, date: D, blocks: [own('old', '09:00', 30, { task: 't1' }), ...chain, own('B', null, 45, { after: 'C22' })].map((b) => ({ ...b })) }
    const after = write(file, { begun: ['B'], started: { B: lm('09:40') } })
    expect(byId(after)).toMatchObject({ B: { startMin: lm('09:40'), anchor: null } })
  })

  it('bez startu z łańcucha i bez faktów: ostatnia minuta doby – blok ważny, zostaje (T3146)', () => {
    const file: RawRecord = { schema: 1, date: D, blocks: [own('old', '03:00', 60, { task: 't1' }), own('B', null, 45, { after: 'old' })].map((b) => ({ ...b })) }
    expect(byId(write(file, { begun: ['B'] }))).toMatchObject({ B: { startMin: PLAN_MAX, anchor: null } })
  })

  it('grupa: dwie sprawy, ich stare bloki w łańcuchu, zaczęty „B” „po:” drugim – plan po zmianie `planningOfGroup` = plik z `planCases` (T3147)', async () => {
    const t2 = { ...newTask('t2', placeLogical(D, 300) - 1000, D, { title: 'Drugie', estimateMin: 15, list: 'today' })!, day: D, block: 'old2', state: 'planned' }
    const plan = [own('old', '09:00', 30, { task: 't1' }), own('old2', null, 15, { after: 'old', task: 't2' }), own('B', null, 45, { after: 'old2' }), own('C', null, 15, { after: 'B' })]
    // The day as the window counts it (`dayContextOf` – the snapshot of no template, the blocks of the file), „B” begun at 9:45.
    const s = new Scenario({ date: D, plan }).observe('07:00', null).start('B', '09:45')
    const file = dayFileFrom({ schema: 1, date: D, blocks: plan.map((b) => ({ ...b })) }, D)
    const ctx = dayContextOf({ changes: [], templates: [], lectures: [], series: [], routines: [] }, { date: D, events: s.events, dayFile: file, nextFile: null }, marketDay, s.at('10:00'))
    const state = computeDay(ctx)
    const m = { date: D, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }), data: { dayFile: file }, dayFile: file } as unknown as DayModel
    const rs = [requestFrom(planned())!, requestFrom(t2)!]
    const preview = planningOfGroup(m, D, rs, lm('15:00'))
    expect(byId(preview.after)).toMatchObject({ B: { startMin: lm('09:45'), anchor: null }, C: { anchor: 'B' } })
    // The write of the group, its days as the folder holds them.
    const day: RawRecord = { schema: 1, date: D, blocks: plan.map((b) => ({ ...b })) }
    const folder = { days: { [D]: day } as Record<string, RawRecord> }
    const records = [planned() as RawRecord, t2 as RawRecord]
    const rd: Partial<RdApi> = {
      dayFiles: async (dates) => Object.fromEntries(dates.filter((d) => d in folder.days).map((d) => [d, folder.days[d]!])),
      caseDays: async (dates) => {
        const known = dates.filter((d) => d in folder.days)
        return { files: Object.fromEntries(known.map((d) => [d, folder.days[d]!])), gone: Object.fromEntries(known.map((d) => [d, []])), begun: Object.fromEntries(known.map((d) => [d, ['B']])), started: Object.fromEntries(known.map((d) => [d, { B: lm('09:45') }])) }
      },
      edit: async (entries) => {
        for (const e of entries) {
          if (e.rel !== paths.day(D)) continue
          let out: unknown = folder.days[D]
          for (const f of e.edits) out = setAt(out, f.path, f.value)
          folder.days[D] = out as RawRecord
        }
        return entries.map(() => ({ status: 'applied' as const }))
      },
      dataView: async () => ({ status: 'open', requests: records }) as unknown as DataView
    }
    ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
    useData.setState({ view: { status: 'open', requests: records } as unknown as DataView, rd: rdFrom({}), requests: records.map((r) => requestFrom(r)!) })
    const items = caseItems(rs, D, () => undefined)
    const r = await planCases(
      items.map((x) => x.record.id),
      D,
      lm('15:00'),
      // The plan of the day the window writes by (`planGroupOnAxis`): the snapshot with the file.
      { push: { blocks: preview.pushed, planOf: (f) => dayPlan(ctx.snapshot, f) } }
    )
    expect(r.saved).toBe(true)
    const written = dayFileFrom(folder.days[D], D).blocks
    expect(byId(written)).toMatchObject({ B: byId(preview.after).B, C: { anchor: 'B' } })
    expect(written.some((b) => b.id === 'old' || b.id === 'old2')).toBe(false)
  })
})

describe('przegląd r2 (T3145, T3146, T3148, T3149): jeden plan – bez buforów, jak plik', () => {
  const SAT = '2026-10-31'
  const inputs = (decompress: boolean): PlanInputs => ({ changes: decompress ? [{ id: 'c1', from: '2026-10-01', at: null, made: 1, patch: { decompress: { on: true } } }] : [], templates: [], lectures: [], series: [], routines: [] })
  const meeting: PlanBlock = { ...own('meet', '10:00', 90), costs: { head: 0, emotions: 4, senses: 0, body: 0 } }
  const satTask = () => ({ ...newTask('t1', placeLogical(SAT, 300), SAT, { title: 'Raport', estimateMin: 30, list: 'today' })!, day: SAT, block: 'old', state: 'planned' })
  /** The day's model as the window counts it (`dayContextOf` – the buffers laid when on), the log with „B” begun at 12:20. */
  function modelOf(date: string, blocksOf: PlanBlock[], decompress: boolean, start: { id: string; at: string }, now: string) {
    const sc = new Scenario({ date, plan: blocksOf }).observe('07:00', null).start(start.id, start.at)
    const file = dayFileFrom({ schema: 1, date, dayType: 'weekend', blocks: blocksOf.map((b) => ({ ...b })) }, date)
    const at = sc.at(now)
    const ctx = dayContextOf(inputs(decompress), { date, events: sc.events.filter((e) => e.t <= at), dayFile: file, nextFile: null }, marketDay, at)
    const state = computeDay(ctx)
    return { model: { date, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }), data: { dayFile: file }, dayFile: file } as unknown as DayModel, events: sc.events, at }
  }

  it('bufory dekompresji włączone: podgląd (`after`) i plik (`casePlan` z prawdziwym `dayPlan`) dają „B” ten sam start – z planu bez buforów (T3145)', () => {
    const blocksOf = [meeting, own('old', '11:30', 30, { task: 't1' }), own('B', null, 45, { after: 'old' })]
    const { model, at } = modelOf(SAT, blocksOf, true, { id: 'B', at: '12:20' }, '12:30')
    // D708 p. 5: no buffer lays itself – the plan of the axis is the file's (before 1.42 the buffers were laid over it).
    expect(model.ctx.basePlan).toBeUndefined()
    const preview = byId(planningOf(model, SAT, requestFrom(satTask())!, lm('15:00')).after).B
    const p = casePlan({
      record: satTask() as RawRecord,
      date: SAT,
      startMin: lm('15:00'),
      files: { [SAT]: { schema: 1, date: SAT, dayType: 'weekend', blocks: blocksOf.map((b) => ({ ...b })) } },
      rules: DEFAULT_SETTINGS.categories,
      at,
      begun: (_d, id) => id === 'B',
      started: (_d, id) => (id === 'B' ? lm('12:20') : undefined),
      planOf: (_d, file) => dayPlan(model.ctx.snapshot, file)
    })
    if (!p || 'refused' in p) throw new Error('not planned')
    const written = byId(dayFileFrom(p.days[SAT], SAT).blocks).B
    expect(written).toEqual({ startMin: lm('12:00'), anchor: null })
    expect(preview).toEqual(written)
  })

  it('szukanie miejsc D659 przy buforach – ten sam start „B” co zapis (plan bez buforów)', () => {
    const blocksOf = [meeting, own('old', '11:30', 30, { task: 't1' }), own('B', null, 45, { after: 'old' })]
    const { model } = modelOf(SAT, blocksOf, true, { id: 'B', at: '12:20' }, '12:30')
    const day = withoutBlocks({ ctx: model.ctx, state: model.state, energy: model.energy }, new Set(['old']))
    expect(byId(day.ctx.plan).B).toEqual({ startMin: lm('12:00'), anchor: null })
  })

  it('łańcuch bez startu w dobie (stary 03:00–04:00): podgląd bierze start z logu – `runsOf(state).startedAt` (01:00) (T3146)', () => {
    const { model } = modelOf(D, [own('old', '03:00', 60, { task: 't1' }), own('B', null, 45, { after: 'old' })], false, { id: 'B', at: '01:00' }, '01:30')
    expect(byId(planningOf(model, D, requestFrom(planned())!, lm('15:00')).after).B).toEqual({ startMin: lm('01:00'), anchor: null })
  })

  it('`blockFactsOf(...).started` – minuta logiczna startu; doba 25 h (24.10.2026): 03:30 po podwójnej godzinie to 03:30 (+1), nie godzina później (T3146)', () => {
    const date = '2026-10-24'
    const sc = new Scenario({ date, plan: [own('a', '09:00', 30), own('b', '03:30', 15)] }).observe('07:00', null).start('a', '09:31').start('b', '03:30')
    const f = blockFactsOf(date, sc.events)
    expect(f.started).toEqual({ a: lm('09:31'), b: lm('03:30') })
    // A day of 23 h (27.03.2027): a start after the lost hour.
    const spring = '2027-03-27'
    const sc2 = new Scenario({ date: spring, plan: [own('c', '03:15', 15)] }).observe('07:00', null).start('c', '03:15')
    expect(blockFactsOf(spring, sc2.events).started).toEqual({ c: lm('03:15') })
  })

  it('blok zostający spoza pliku (z migawki) – zapis go nie pisze kopią z planu (T3148)', () => {
    const old = own('old', '09:00', 30, { task: 't1' })
    const S = planBlock({ ...block({ id: 'S', cat: 'inne', after: 'old', min: 30, origin: 'template' }) })
    const p = casePlan({
      record: planned() as RawRecord,
      date: D,
      startMin: lm('15:00'),
      files: { [D]: { schema: 1, date: D, blocks: [{ ...old }] } },
      rules: DEFAULT_SETTINGS.categories,
      at: placeLogical(D, lm('10:00')),
      begun: (_d, id) => id === 'S',
      planOf: () => [old, S]
    })
    if (!p || 'refused' in p) throw new Error('not planned')
    expect(dayFileFrom(p.days[D], D).blocks.filter((b) => b.id === 'S' || b.id === 'old')).toEqual([])
  })
})

describe('przegląd r3 (T3140, T3145, T3148): podgląd jak zapis, „Rozłóż w luki” z planem dnia', () => {
  it('„Rozłóż w luki” (`planCases` z `fit`): start „B” z planu dnia, który liczy `gapFit` (stary zaparkowany „po:” bloku szablonu → B 9:30) (T3145)', async () => {
    const X = planBlock({ ...block({ id: 'X', cat: 'inne', at: '08:00', min: 60, origin: 'template' }) })
    const old = own('old', null, 30, { after: 'X', task: 't1' })
    const B = own('B', null, 45, { after: 'old' })
    const folder: { days: Record<string, RawRecord> } = { days: { [D]: { schema: 1, date: D, blocks: [old, B].map((b) => ({ ...b })) } } }
    const records = [planned() as RawRecord]
    const rd: Partial<RdApi> = {
      dayFiles: async (dates) => Object.fromEntries(dates.filter((d) => d in folder.days).map((d) => [d, folder.days[d]!])),
      caseDays: async (dates) => {
        const known = dates.filter((d) => d in folder.days)
        // „old” parked before it began: the sprawa is not „zaplanowane” – „Rozłóż w luki” takes it.
        return { files: Object.fromEntries(known.map((d) => [d, folder.days[d]!])), gone: Object.fromEntries(known.map((d) => [d, ['old']])), begun: Object.fromEntries(known.map((d) => [d, ['B']])) }
      },
      edit: async (entries) => {
        for (const e of entries) {
          if (e.rel !== paths.day(D)) continue
          let out: unknown = folder.days[D]
          for (const f of e.edits) out = setAt(out, f.path, f.value)
          folder.days[D] = out as RawRecord
        }
        return entries.map(() => ({ status: 'applied' as const }))
      },
      dataView: async () => ({ status: 'open', requests: records }) as unknown as DataView
    }
    ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
    useData.setState({ view: { status: 'open', requests: records } as unknown as DataView, rd: rdFrom({}), requests: records.map((r) => requestFrom(r)!) })
    const fit: CaseFit = async (_file, rs, rules) => ({ blocks: new Map(rs.map((r) => [r.id, caseBlock(r, lm('15:00'), rules)])), notFit: [], planOf: () => [X, old, B] })
    const r = await planCases(['t1'], D, 0, { fit })
    expect(r.saved).toBe(true)
    expect(byId(dayFileFrom(folder.days[D], D).blocks)).toMatchObject({ B: { startMin: lm('09:30'), anchor: null } })
    // `gapFit` gives the plan of the day it counts (its snapshot with the file).
    const { readFileSync } = await import('node:fs')
    expect(readFileSync('src/renderer/features/cases/gapFill.ts', 'utf8')).toContain('planOf: (f) => dayPlan(day.ctx.snapshot, f)')
  })

  it('zaczęty bufor dekompresji starego bloku sprawy – schodzi z nim w podglądzie, jak w zapisie (bufor ułożony od nowa bez starego) (T3140)', () => {
    const SAT = '2026-10-31'
    const old: PlanBlock = { ...own('old', '10:00', 90, { task: 't1' }), costs: { head: 0, emotions: 4, senses: 0, body: 0 } }
    // D708 p. 5: the buffer is in the day once put in („Wstaw” – written in the day's file, yours).
    const put = { ...block({ id: decompressBlockId(SAT, 'old'), cat: 'regeneracja', after: 'old', min: 15, origin: 'decompress' as PlanBlock['origin'] }), sourceId: 'old', name: 'Dekompresja' }
    const file = dayFileFrom({ schema: 1, date: SAT, dayType: 'weekend', blocks: [{ ...old }, { ...put }] }, SAT)
    const inputs: PlanInputs = { changes: [{ id: 'c1', from: '2026-10-01', at: null, made: 1, patch: { decompress: { on: true } } }], templates: [], lectures: [], series: [], routines: [] }
    const probe = dayContextOf(inputs, { date: SAT, events: [], dayFile: file, nextFile: null }, marketDay, placeLogical(SAT, lm('11:00')))
    const buffer = probe.plan.find((b) => b.origin === 'decompress')!
    expect(buffer.anchor).toBe('old')
    const sc = new Scenario({ date: SAT, plan: [...probe.plan] }).observe('07:00', null).start(buffer.id, '11:31')
    const at = sc.at('11:40')
    const ctx = dayContextOf(inputs, { date: SAT, events: sc.events.filter((e) => e.t <= at), dayFile: file, nextFile: null }, marketDay, at)
    const state = computeDay(ctx)
    const m = { date: SAT, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }), data: { dayFile: file }, dayFile: file } as unknown as DayModel
    const task = { ...newTask('t1', placeLogical(SAT, 300), SAT, { title: 'Raport', estimateMin: 30, list: 'today' })!, day: SAT, block: 'old', state: 'planned' }
    const after = planningOf(m, SAT, requestFrom(task)!, lm('15:00')).after
    expect(after.some((b) => b.id === buffer.id)).toBe(false)
  })

  it('zaczęty blok migawki „po:” starym blokiem (spoza pliku) – podgląd jak zapis: schodzi z kaskadą, nie zostaje (T3148)', () => {
    const old = own('old', '09:00', 30, { task: 't1' })
    const S = planBlock({ ...block({ id: 'S', cat: 'inne', after: 'old', min: 30, origin: 'template' }) })
    const sc = new Scenario({ date: D, plan: [old, S] }).observe('07:00', null).start('S', '09:30')
    const ctx = sc.contextAt(sc.at('10:00'))
    const state = computeDay(ctx)
    const file = dayFileFrom({ schema: 1, date: D, blocks: [{ ...old }] }, D)
    const m = { date: D, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }), data: { dayFile: file }, dayFile: file } as unknown as DayModel
    const preview = planningOf(m, D, requestFrom(planned())!, lm('15:00')).after
    expect(preview.some((b) => b.id === 'S')).toBe(false)
    const p = casePlan({ record: planned() as RawRecord, date: D, startMin: lm('15:00'), files: { [D]: { schema: 1, date: D, blocks: [{ ...old }] } }, rules: DEFAULT_SETTINGS.categories, at: sc.at('10:00'), begun: (_d, id) => id === 'S', planOf: () => [old, S] })
    if (!p || 'refused' in p) throw new Error('not planned')
    expect(dayFileFrom(p.days[D], D).blocks.some((b) => b.id === 'S')).toBe(false)
  })
})
