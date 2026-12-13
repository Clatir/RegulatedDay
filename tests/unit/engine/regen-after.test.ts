/**
 * D711, D712 – „Regeneracja po bloku”: the thresholds G · E · B · C (each pool its own, 9 by default; the old one threshold `minCost` read ×3 into
 * the four), the switch „auto / zawsze / nigdy” of a block, its routine and its subcategory (`regenAfterOf`), „Wstaw” – an ordinary block of
 * Regeneracja, a buffer of a file read as one. D710 – the spans of „Odcinam się” (`cutoffSpans`).
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { bufferProposals, dayContextOf, insertedBuffer, type PlanInputs } from '@shared/engine/context'
import { computeDay } from '@shared/engine/day'
import { decompressBlockId, regenAfterOf, regenCall } from '@shared/engine/decompress'
import { cutoffSpans } from '@shared/engine/energyTrack'
import { suggestRegen } from '@shared/engine/reserve'
import { blockJson } from '@shared/data/dayEdits'
import { dayFileFrom, planBlockFrom, type DayFile, type PlanBlock } from '@shared/model/plan'
import { routineFrom, type Routine } from '@shared/model/routines'
import { regenWaysOf } from '@shared/engine/progress'
import { timerAction, timerNow } from '@shared/engine/timer'
import { nightAt, pausableFront } from '@shared/engine/modes'
import { ritualAnswer, ritualRows } from '@shared/engine/ritual'
import { activityOf } from '@shared/engine/activity'
import { leavesByCancel } from '@shared/engine/planEdit'
import { seriesBlockFrom, seriesBlockOf } from '@shared/model/series'
import { occurrenceBlock } from '@shared/engine/series'
import { decompressOn, DEFAULT_SETTINGS, patchOf, settingsOn, type SettingsChange } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { block, hhmm, lm, Scenario, type BlockSpec } from './dsl'
import { changeVariant } from '@shared/model/categoryTree'
import { settingsFrom } from '@shared/model/settings'

const SAT = '2026-10-31'
const ON = { decompress: { on: true } }

type Pools = Partial<Record<'head' | 'emotions' | 'senses' | 'body', number>>
const own = (s: BlockSpec & { costs?: Pools; regenAfter?: PlanBlock['regenAfter']; routine?: string }): PlanBlock => {
  const b = block({ ...s, origin: 'user' })
  return { ...b, ...(s.costs ? { costs: { head: 0, emotions: 0, senses: 0, body: 0, ...s.costs } } : {}), ...(s.regenAfter ? { regenAfter: s.regenAfter } : {}), ...(s.routine ? { routine: s.routine } : {}) }
}
/** 90 min at 10:00, the whole cost given. */
const work = (costs: Pools, o: Partial<Parameters<typeof own>[0]> = {}) => own({ id: 'w', cat: 'inne', at: '10:00', min: 90, costs, ...o })

/** The proposals of a day of `plan` with `patch` (and more changes) from the day's start. */
function proposals(plan: PlanBlock[], patch: Record<string, unknown> = ON, o: { routines?: Routine[]; more?: Record<string, unknown> } = {}) {
  const changes: SettingsChange[] = [{ id: 'c1', from: SAT, at: null, made: 1, patch }, ...(o.more ? [{ id: 'c2', from: SAT, at: null, made: 2, patch: o.more }] : [])]
  const inputs: PlanInputs = { changes, templates: [], lectures: [], series: [], routines: o.routines ?? [] }
  const file: DayFile = { ...dayFileFrom({}, SAT), dayType: 'weekend', blocks: plan }
  const ctx = dayContextOf(inputs, { date: SAT, events: [], dayFile: file, nextFile: null }, marketDay, placeLogical(SAT, lm('08:00')))
  return { ctx, changes, file, list: bufferProposals(ctx, changes, file).map((p) => [p.source, p.buffer.durationMin] as const) }
}

describe('D711 (1): a threshold for each pool', () => {
  it('9 in each pool by default: the body alone at 9 calls for it, 8 in every pool – none', () => {
    expect(proposals([work({ body: 9 })]).list).toEqual([['w', 5]])
    expect(proposals([work({ head: 8, emotions: 8, senses: 8, body: 8 })]).list).toEqual([])
    expect(proposals([work({ senses: 9 })]).list).toEqual([['w', 10]])
  })

  it('each threshold of its own: the head at 20 – a head of 12 no more, the emotions of 9 still', () => {
    const at20 = { decompress: { on: true, minCosts: { head: 20 } } }
    expect(proposals([work({ head: 12 })], at20).list).toEqual([])
    expect(proposals([work({ emotions: 9 })], at20).list).toEqual([['w', 10]])
  })

  it('the old one threshold (`minCost`, ≤ 1.42) – ×3 into all four, cut to 100; a later change of one pool over it', () => {
    const old: SettingsChange[] = [{ id: 'c1', from: SAT, at: null, made: 1, patch: { decompress: { on: true, minCost: 4 } } }]
    expect(decompressOn(old, SAT).minCosts).toEqual({ head: 12, emotions: 12, senses: 12, body: 12 })
    expect(settingsOn(old, SAT).decompress.minCosts).toEqual({ head: 12, emotions: 12, senses: 12, body: 12 })
    expect(patchOf({ decompress: { minCost: 50 } })).toEqual({ decompress: { minCosts: { head: 100, emotions: 100, senses: 100, body: 100 } } })
    const later = [...old, { id: 'c2', from: SAT, at: null, made: 2, patch: { decompress: { minCosts: { head: 15 } } } }]
    expect(decompressOn(later, SAT).minCosts).toEqual({ head: 15, emotions: 12, senses: 12, body: 12 })
    // An older version's change after this version's: its one threshold wins in all four (the later change).
    const back = [...later, { id: 'c3', from: SAT, at: null, made: 3, patch: { decompress: { minCost: 2 } } }]
    expect(settingsOn(back, SAT).decompress.minCosts).toEqual({ head: 6, emotions: 6, senses: 6, body: 6 })
    // The day: the old 4 (×3 = 12) – a head of 11 calls for nothing, of 12 – for a regeneration.
    expect(proposals([work({ head: 11 })], { decompress: { on: true, minCost: 4 } }).list).toEqual([])
    expect(proposals([work({ head: 12 })], { decompress: { on: true, minCost: 4 } }).list).toEqual([['w', 10]])
    // Left untouched in the file (an older version reads its own field there).
    expect(DEFAULT_SETTINGS.decompress.minCosts).toEqual({ head: 9, emotions: 9, senses: 9, body: 9 })
  })
})

describe('D711 (2): „Regeneracja po bloku: auto / zawsze / nigdy”', () => {
  it('„zawsze” – after a cheap block too, the shortest (5 min); „nigdy” – none after a costly one', () => {
    expect(proposals([work({ head: 1 }, { regenAfter: 'always' })]).list).toEqual([['w', 5]])
    expect(proposals([work({ emotions: 18 }, { regenAfter: 'never' })]).list).toEqual([])
    expect(proposals([work({ emotions: 18 }, { regenAfter: 'auto' })]).list).toEqual([['w', 15]])
    // „zawsze” above a threshold – the length from the cost as „auto”.
    expect(proposals([work({ emotions: 18 }, { regenAfter: 'always' })]).list).toEqual([['w', 15]])
  })

  it('the subcategory’s default for its blocks without one of their own; the block’s own wins', () => {
    const always = { categories: { inne: { regenAfter: 'always' } } }
    expect(proposals([work({ head: 1 })], ON, { more: always }).list).toEqual([['w', 5]])
    expect(proposals([work({ head: 1 }, { regenAfter: 'auto' })], ON, { more: always }).list).toEqual([])
    expect(proposals([work({ emotions: 18 })], ON, { more: { categories: { inne: { regenAfter: 'never' } } } }).list).toEqual([])
    // „auto” of the subcategory again – none of its own.
    expect(settingsOn([{ id: 'a', from: SAT, at: null, made: 1, patch: always }, { id: 'b', from: SAT, at: null, made: 2, patch: { categories: { inne: { regenAfter: 'auto' } } } }], SAT).categories.inne!.regenAfter).toBeUndefined()
  })

  it('the routine’s default between the block’s and the subcategory’s', () => {
    const r = routineFrom({ id: 'r1', name: 'Rano', normal: [], worse: [], regenAfter: 'always' })!
    expect(r.regenAfter).toBe('always')
    // T3382: only a block of a routine's category takes its routine's position (as its cost).
    expect(proposals([own({ id: 'w', cat: 'rutyny', at: '10:00', min: 90, costs: { head: 1 }, routine: 'r1' })], ON, { routines: [r] }).list).toEqual([['w', 5]])
    expect(proposals([work({ head: 1 }, { routine: 'r1' })], ON, { routines: [r] }).list).toEqual([])
    expect(regenAfterOf({ routine: 'r1' }, { kind: 'routine', regenAfter: 'never' }, { r1: 'always' })).toBe('always')
    expect(regenAfterOf({ routine: 'r1' }, { kind: 'other', regenAfter: 'never' }, { r1: 'always' })).toBe('never')
    expect(regenAfterOf({ routine: 'r1', regenAfter: 'auto' }, { kind: 'routine', regenAfter: 'never' }, { r1: 'always' })).toBe('auto')
    expect(regenAfterOf({ routine: null }, undefined)).toBe('auto')
  })

  it('the pool the regeneration is for – the costliest of those at their threshold („zawsze” below every one – the costliest of all)', () => {
    const rules = { minCosts: { head: 9, emotions: 9, senses: 9, body: 9 } }
    expect(regenCall({ head: 10, emotions: 0, senses: 0, body: 30 }, 'auto', rules)).toEqual({ cost: 10, pool: 'body' })
    expect(regenCall({ head: 2, emotions: 4, senses: 0, body: 0 }, 'always', rules)).toEqual({ cost: 0, pool: 'emotions' })
    expect(regenCall({ head: 2, emotions: 4, senses: 0, body: 0 }, 'auto', rules)).toBeNull()
  })

  it('the block’s field read and written; a version without it keeps it (the file’s unknown fields stay)', () => {
    const b = planBlockFrom({ id: 'a', categoryId: 'inne', startMin: 600, durationMin: 60, regenAfter: 'never' })!
    expect(b.regenAfter).toBe('never')
    expect(planBlockFrom({ id: 'a', categoryId: 'inne', startMin: 600, durationMin: 60, regenAfter: 'sometimes' })!.regenAfter).toBeUndefined()
    expect(blockJson({ ...b, regenAfter: 'always' }, { id: 'a', categoryId: 'inne', startMin: 600, durationMin: 60, regenAfter: 'never' }).regenAfter).toBe('always')
    // A version that does not know the field writes the block over the raw one – its field stays (A3-16).
    const { regenAfter: _unknown, ...older } = b
    expect(blockJson({ ...older, note: 'x' }, { id: 'a', categoryId: 'inne', startMin: 600, durationMin: 60, regenAfter: 'never' }).regenAfter).toBe('never')
  })
})

describe('D712: „Wstaw” – an ordinary block of Regeneracja; a buffer of a file read as one', () => {
  it('„Wstaw” puts a block of Regeneracja after the block, its way for the costliest pool (as N3)', () => {
    const p = proposals([work({ body: 20 })])
    const r = insertedBuffer(p.ctx, p.changes, p.file, 'w')!
    expect(r.buffer).toMatchObject({ origin: 'user', categoryId: 'regeneracja', anchor: 'w', name: null, sourceId: null, durationMin: 5 })
    expect(r.buffer.variantId).toBe(suggestRegen(DEFAULT_SETTINGS, 'body'))
  })

  it('a buffer of 1.42 in a file: yours, named by Regeneracja, its length; no proposal after its block', () => {
    const raw = { id: 'dek-1', categoryId: 'regeneracja', anchor: 'w', durationMin: 25, origin: 'decompress', sourceId: 'w', name: 'Dekompresja' }
    const b = dayFileFrom({ blocks: [raw] }, SAT).blocks[0]!
    expect(b).toMatchObject({ origin: 'user', name: null, sourceId: null, durationMin: 25 })
    // A name you gave it stays.
    expect(planBlockFrom({ ...raw, name: 'Herbata' })!.name).toBe('Herbata')
    const p = proposals([work({ emotions: 18 }), b])
    expect(p.list).toEqual([])
    const st = computeDay(p.ctx)
    expect(st.blocks.find((x) => x.id === 'dek-1')).toMatchObject({ isRegen: true })
    expect(st.blocks.find((x) => x.id === 'dek-1')?.decompress).toBeUndefined()
  })
})

describe('D710: the spans of „Odcinam się”', () => {
  it('a closed one at its minutes, one going on – up to now', () => {
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan: [] }).observe('08:00', null).disconnect('10:00', '10:45').disconnect('12:00', null)
    expect(cutoffSpans(s.state('12:20'))).toEqual([
      { from: lm('10:00'), to: lm('10:45') },
      { from: lm('12:00'), to: lm('12:20') }
    ])
    expect(cutoffSpans(s.state('09:00'))).toEqual([])
  })
})

describe('D713: „zawsze” i próg długości, wyłącznik, wariant, przerwa po regeneracji', () => {
  it('„zawsze” – także po bloku krótszym niż próg długości; „auto” – nie', () => {
    expect(proposals([work({ emotions: 18 }, { min: 20, regenAfter: 'always' })]).list).toEqual([['w', 15]])
    expect(proposals([work({ emotions: 18 }, { min: 20 })]).list).toEqual([])
  })

  it('wyłączone w Ustawieniach – nic, także przy „zawsze”', () => {
    expect(proposals([work({ emotions: 18 }, { regenAfter: 'always' })], { decompress: { on: false } }).list).toEqual([])
  })

  it('wariant między rutyną a podkategorią: blok → rutyna → wariant → podkategoria → auto', () => {
    const rules = { kind: 'routine' as const, regenAfter: 'never' as const, variants: [{ id: 'v1', name: 'V', regenAfter: 'always' as const }] }
    expect(regenAfterOf({ routine: null, variantId: 'v1' }, rules)).toBe('always')
    expect(regenAfterOf({ routine: null, variantId: null }, rules)).toBe('never')
    expect(regenAfterOf({ routine: 'r1', variantId: 'v1' }, rules, { r1: 'never' })).toBe('never')
    expect(regenAfterOf({ routine: null, variantId: 'v1', regenAfter: 'auto' }, rules)).toBe('auto')
    // In the settings: a variant's own, „auto” (null) gives it up; the list edited keeps it.
    const s = settingsFrom({ categories: { inne: { variants: [{ id: 'v1', name: 'V', regenAfter: 'always' }] } } })
    expect(s.categories.inne!.variants.find((v) => v.id === 'v1')?.regenAfter).toBe('always')
    const list = changeVariant(s.categories.inne!.variants, 'v1', { name: 'W' })!
    expect(list.find((v) => v.id === 'v1')?.regenAfter).toBe('always')
    expect(changeVariant(list, 'v1', { regenAfter: null })!.find((v) => v.id === 'v1')?.regenAfter).toBeNull()
    expect(proposals([work({ head: 1 }, { variant: 'v1' })], ON, { more: { categories: { inne: { variants: [{ id: 'v1', name: 'V', regenAfter: 'always' }] } } } }).list).toEqual([['w', 5]])
  })

  it('regeneracja wstawiona po bloku (jej id z bloku) – przerwa sama w sobie (`restAfter`, bez bufora przejścia po niej); zwykła – nie', () => {
    const regen = (id: string): PlanBlock => block({ id, cat: 'regeneracja', after: 'w', min: 15, origin: 'user' })
    const put = regen(decompressBlockId(SAT, 'w'))
    const st = new Scenario({ date: SAT, dayType: 'weekend', plan: [work({ emotions: 18 }), put, regen('r')] }).state('08:00')
    expect(st.blocks.find((b) => b.id === put.id)?.restAfter).toBe(true)
    expect(st.blocks.find((b) => b.id === 'r')?.restAfter).toBeUndefined()
    expect(hhmm(st, st.forecast.find((p) => p.block.id === put.id)!.from)).toBe('11:30')
  })
})

describe('przegląd r1 (T3376–T3384)', () => {
  const put = (source: string, min = 15): PlanBlock => block({ id: decompressBlockId(SAT, source), cat: 'regeneracja', after: source, min, origin: 'user' })

  it('T3376: blok „po bloku” drogiego stoi po jego regeneracji (jak po buforze, D583) – bez przejścia po niej', () => {
    const j = own({ id: 'j', cat: 'inne', after: 'w', min: 20 })
    const st = new Scenario({ date: SAT, dayType: 'weekend', plan: [work({ emotions: 18 }), j, put('w')] }).state('08:00')
    const at = (id: string) => hhmm(st, st.forecast.find((p) => p.block.id === id)!.from)
    expect(at(decompressBlockId(SAT, 'w'))).toBe('11:30')
    expect(at('j')).toBe('11:45')
    expect(st.blocks.find((b) => b.id === 'j')?.after).toBe(decompressBlockId(SAT, 'w'))
  })

  it('T3379: „Koniec pracy” przy drogim bloku nie parkuje jego regeneracji (dawny test 7)', () => {
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan: [work({ emotions: 18 }), put('w')] }).observe('08:00', null).start('w', '10:00')
    const t = s.at('11:00')
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const r = timerAction(ctx, state, { a: 'workEnd' }, t, activityOf(ctx.events, state.grid.start, t, 'pca'))
    expect(r.ok).toBe(true)
    expect(r.ok ? r.events.filter((e) => e.k === 'block.park' && e.block === decompressBlockId(SAT, 'w')) : ['refused']).toEqual([])
  })

  it('T3380: „Usuń” regeneracji wstawionej po bloku – odwołana na dzień (propozycja nie wraca); zwykły blok – wyjęty z pliku', () => {
    const file = { blocks: [work({ emotions: 18 }), put('w'), own({ id: 'x', cat: 'regeneracja', at: '13:00', min: 15 })] }
    const snapshot = { blocks: [] }
    expect(leavesByCancel(decompressBlockId(SAT, 'w'), snapshot, file, { date: SAT, plan: file.blocks })).toBe(true)
    expect(leavesByCancel('x', snapshot, file, { date: SAT, plan: file.blocks })).toBe(false)
    const p = proposals([work({ emotions: 18 })])
    const cancelled = { ...p.file, cancelled: [decompressBlockId(SAT, 'w')] }
    expect(bufferProposals(p.ctx, p.changes, cancelled)).toEqual([])
  })

  it('T3378: seria trzyma „Regeneracja po bloku” – zmiana serii i jej wystąpienia', () => {
    const sb = seriesBlockFrom({ categoryId: 'inne', startMin: 600, durationMin: 60, regenAfter: 'always' })!
    expect(sb.regenAfter).toBe('always')
    expect(occurrenceBlock({ root: 'r' }, sb, SAT).regenAfter).toBe('always')
    expect(seriesBlockOf({ ...work({}), regenAfter: 'never' }).regenAfter).toBe('never')
  })

  it('T3381: dzień miniony z buforem 1.42 zaczętym – Regeneracja w sposobach i w minimum regeneracji', () => {
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan: [work({ emotions: 18 })] }).observe('08:00', null).ran('w', '10:00', '11:30')
    const id = decompressBlockId(SAT, 'w')
    s.raw({ k: 'block.start', block: id, at: s.at('11:30'), bg: false, planned: { categoryId: 'regeneracja', variantId: null, durationMin: 15, fixed: false, decompress: true }, confirmUntil: null, how: 'auto' }, '11:30')
    s.raw({ k: 'block.end', block: id, at: s.at('11:45'), done: true, rule: null }, '11:45')
    const st = s.state('12:00')
    expect(regenWaysOf(st).regeneracja).toBe(15)
    expect(st.blocks.find((b) => b.id === id)?.decompress).toBeUndefined()
    expect(st.regen.towardMinMin).toBeGreaterThanOrEqual(15)
  })
})

describe('przegląd r2 (T3385, T3387)', () => {
  const put = (source: string, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id: decompressBlockId(SAT, source), cat: 'regeneracja', after: source, min: 15, origin: 'user' }), ...o })

  it('T3385: regeneracja po W w tle – blok „po W” stoi zaraz po W (nie znika z prognozy)', () => {
    const j = own({ id: 'j', cat: 'inne', after: 'w', min: 20 })
    const st = new Scenario({ date: SAT, dayType: 'weekend', plan: [work({ emotions: 18 }), j, put('w', { background: true })] }).state('08:00')
    const p = st.forecast.find((x) => x.block.id === 'j')
    expect(p && hhmm(st, p.from)).toBe('11:30')
    expect(st.blocks.find((b) => b.id === 'j')?.after).toBeUndefined()
  })

  it('T3387: „Usuń” regeneracji po sesji dodanej odpowiedzią „tak” (sesja tylko w planie dnia) – odwołanie', () => {
    const regen = put('sess')
    const file = { blocks: [regen] }
    expect(leavesByCancel(regen.id, { blocks: [] }, file, { date: SAT, plan: [{ id: 'sess' }, regen] })).toBe(true)
    expect(leavesByCancel(regen.id, { blocks: [] }, file, { date: SAT, plan: [regen] })).toBe(false)
  })
})

describe('D714: „Pauza” – jedna reguła; zaczęty i zaparkowany blok w rytuale', () => {
  it('`pausableFront`: blok z przodu – tak; stały, sesja, noc, nic z przodu – nie', () => {
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan: [work({ emotions: 18 }), own({ id: 'f', cat: 'inne', at: '12:00', min: 30, fixed: true })] }).observe('08:00', null).start('w', '10:00')
    const st = s.state('10:30')
    const t = timerNow(st)
    expect(pausableFront(t.fg, false)).toBe(true)
    expect(pausableFront(t.fg, true)).toBe(false)
    expect(pausableFront(null, false)).toBe(false)
    expect(pausableFront(t.fg ? { ...t.fg, info: { ...t.fg.info, fixed: true } } : null, false)).toBe(false)
    expect(nightAt(st, s.at('10:30'))).toBe(false)
  })

  it('akcja `pause` z id bloku: ten z przodu – pauza; inny z przodu – odmowa (jak „Dalej”)', () => {
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan: [work({ emotions: 18 })] }).observe('08:00', null).start('w', '10:00')
    const t = s.at('10:30')
    const ctx = s.contextAt(t)
    const st = s.stateAt(t)
    const ok = timerAction(ctx, st, { a: 'pause', shown: 'w' }, t)
    expect(ok.ok && ok.events.map((e) => [e.k, (e as { block?: string }).block])).toEqual([['block.pause', 'w']])
    const no = timerAction(ctx, st, { a: 'pause', shown: 'other' }, t)
    expect(no.ok).toBe(false)
  })

  it('T3390 (log sprzed 1.64, D1040): zaczęty i zaparkowany („Zaparkuj” – koniec niezrobiony) – wiersz rytuału „reszta niezrobiona”, „Zostaw” go zamyka', () => {
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan: [work({ emotions: 18 })], v: 29 }).observe('08:00', null).start('w', '10:00')
    s.raw({ k: 'block.end', block: 'w', at: s.at('10:40'), done: false, rule: 'park' }, '10:40')
    const st = s.state('22:00')
    const row = ritualRows(st, null).find((r) => r.kind === 'parkedBegun')
    expect(row).toMatchObject({ kind: 'parkedBegun', block: 'w', answered: false })
    const out = ritualAnswer(st, row!, 'ok', s.at('22:00'))
    expect(out?.length).toBe(1)
    // A block ended done – no such row.
    const done = new Scenario({ date: SAT, dayType: 'weekend', plan: [work({ emotions: 18 })], v: 29 }).observe('08:00', null).start('w', '10:00').end('w', '10:40')
    expect(ritualRows(done.state('22:00'), null).some((r) => r.kind === 'parkedBegun')).toBe(false)
  })

  it('przegląd xhigh r3 (D1040 – wiersz „zaparkowany”): zaczęty i zaparkowany, potem zdjęty z planu (odwołany na dzień albo przeniesiony – `gone`) – bez wiersza', () => {
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan: [work({ emotions: 18 })] }).observe('08:00', null).start('w', '10:00')
    s.raw({ k: 'block.end', block: 'w', at: s.at('10:40'), done: false, rule: 'park' }, '10:40')
    expect(ritualRows(s.state('22:00'), null).some((r) => r.kind === 'parked')).toBe(true)
    // Cancelled for the day or moved away after its start (the day file's `cancelled` / `movedTo` – `DayContext.gone`): the day's plan has it no more.
    const off = s.state('22:00', { plan: [], gone: ['w'] })
    expect(ritualRows(off, null, ['w']).some((r) => r.kind === 'parked')).toBe(false)
    // Its rest sent to another day (`restMoved`) – no row either.
    expect(ritualRows(s.state('22:00'), null, [], ['w']).some((r) => r.kind === 'parked')).toBe(false)
  })

  it('kontrola high: Twój blok zaczęty z planu, zaparkowany, potem „Usuń” (wyjęty z pliku – bez śladu w `cancelled`/`movedTo`) – bez wiersza', () => {
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan: [work({ emotions: 18 })] }).observe('08:00', null)
    const click = (time: string, act: Parameters<typeof timerAction>[2]) => {
      const t = s.at(time)
      const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
      expect(r.ok).toBe(true)
      s.write(r.ok ? r.events : [], t)
    }
    click('10:00', { a: 'start', block: 'w', confirm: true })
    click('10:40', { a: 'park', block: 'w' })
    expect(ritualRows(s.state('22:00'), null).some((r) => r.kind === 'parked')).toBe(true)
    expect(ritualRows(s.state('22:00', { plan: [] }), null).some((r) => r.kind === 'parked')).toBe(false)
  })

  it('przegląd xhigh r4: blok zaczęty spoza planu („Pracuję”), potem „Przerwa”, potem „Zaparkuj” – wiersz „reszta niezrobiona” jest', () => {
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan: [] }).observe('08:00', null)
    const click = (time: string, act: Parameters<typeof timerAction>[2]) => {
      const t = s.at(time)
      const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
      expect(r.ok).toBe(true)
      s.write(r.ok ? r.events : [], t)
    }
    click('10:00', { a: 'startNew', block: 'praca', categoryId: 'inne', durationMin: 60, confirm: true })
    click('10:20', { a: 'startNew', block: 'przerwa', categoryId: 'regeneracja', durationMin: 15, confirm: true })
    click('10:25', { a: 'park', block: 'praca' })
    const st = s.state('22:00')
    expect(st.blocks.find((b) => b.id === 'praca')?.inPlan).toBe(false)
    expect(ritualRows(st, null).find((r) => r.kind === 'parked')).toMatchObject({ kind: 'parked', block: 'praca', how: 'begun', restMin: 40 })
  })
})
