/**
 * D694: „Równolegle z „…”” of „Zaplanuj…” – a sprawa planned beside a block of the day, by the rule of a block dropped onto it (D492,
 * `parallelDrop`): in the target's group (at the group's start, with its own length; a group begun – from now, nothing starts), right after a
 * full group (one after another for a group of sprawy), nothing changes when it is there already (`same`), nothing beside a buffer of
 * decompression or a block past. The rule (`besidePlace`, `besideSame`) and the write (`casePlan` with `beside`).
 */
import { describe, expect, it } from 'vitest'
import type { RawRecord } from '@shared/api'
import { casePlan } from '@shared/engine/cases'
import { besideLength, besidePlace, besideSame, type BesideSpec } from '@shared/engine/parallel'
import { dayFileFrom, planBlock, type PlanBlock } from '@shared/model/plan'
import { newTask } from '@shared/model/requests'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { block, lm } from './dsl'

const D = '2099-03-02'
const own = (id: string, at: string, min: number, o: { alongside?: string; task?: string; origin?: PlanBlock['origin'] } = {}): PlanBlock =>
  planBlock({ ...block({ id, cat: 'inne', at, min, origin: o.origin ?? 'user' }), ...(o.alongside ? { alongside: o.alongside } : {}), ...(o.task ? { task: o.task } : {}) })
/** The facts of the day: every block ends where its plan ends, none begun nor past – but the ones given. */
const spec = (plan: readonly PlanBlock[], target: string, o: { max?: number; begun?: string[]; past?: string[]; ends?: Record<string, string> } = {}): BesideSpec => ({
  target,
  max: o.max ?? 3,
  endOf: (id) => {
    if (o.ends?.[id]) return lm(o.ends[id])
    const b = plan.find((x) => x.id === id)
    return b?.startMin != null ? b.startMin + b.durationMin : null
  },
  begun: (id) => o.begun?.includes(id) ?? false,
  past: (id) => o.past?.includes(id) ?? false
})
const task = (id: string, estimateMin: number, planned?: string): RawRecord => ({
  ...newTask(id, placeLogical(D, 300), D, { title: `zadanie ${id}`, estimateMin, list: 'today' })!,
  ...(planned ? { day: D, block: planned, state: 'planned' } : {})
})
const fileOf = (blocks: PlanBlock[]): RawRecord => ({ schema: 1, date: D, blocks: blocks.map((b) => ({ ...b })) })
const at = (hhmm: string) => placeLogical(D, lm(hhmm))
const written = (days: Record<string, RawRecord>, taskId: string) => dayFileFrom(days[D]!, D).blocks.find((b) => b.task === taskId)

describe('`besidePlace` – reguła upuszczenia na blok (D492) dla nowego bloku (D694)', () => {
  const X = own('X', '10:00', 60)
  const C = own('C', '11:00', 30)

  it('join: w grupie celu, na jej start (pierwszy blok), obok pierwszego bloku', () => {
    const plan = [X, C]
    expect(besidePlace(plan, spec(plan, 'X'), lm('08:00'))).toEqual({ kind: 'join', root: 'X', startMin: lm('10:00'), alongside: 'X' })
  })

  it('cel to blok obok innego: dołącza do pierwszego bloku jego grupy', () => {
    const plan = [X, own('Y', '10:00', 45, { alongside: 'X' }), C]
    expect(besidePlace(plan, spec(plan, 'Y'), lm('08:00'))).toEqual({ kind: 'join', root: 'X', startMin: lm('10:00'), alongside: 'X' })
  })

  it('full: grupa ma „Najwięcej bloków naraz” – blok własny zaraz po grupie (koniec najdłuższego na osi)', () => {
    const plan = [X, own('Y', '10:00', 90, { alongside: 'X' }), C]
    expect(besidePlace(plan, spec(plan, 'X', { max: 2, ends: { Y: '11:30' } }), lm('08:00'))).toEqual({ kind: 'full', root: 'X', startMin: lm('11:30'), alongside: null })
  })

  it('grupa spraw: dołączony nowy blok liczy się w grupie (limit i jej koniec), kolejne „po grupie” stoją jedna po drugiej', () => {
    const t1 = own('t1', '10:00', 90, { alongside: 'X' })
    const plan1 = [X, C, t1]
    // t1 (made, 90 min) joined: the group X + t1 is full at max 2 and ends at 11:30 (`endOf` does not know t1 – its own place).
    const s = spec([X, C], 'X', { max: 2 })
    const first = besidePlace(plan1, s, lm('08:00'), ['t1'])
    expect(first).toEqual({ kind: 'full', root: 'X', startMin: lm('11:30'), alongside: null })
    const t2 = own('t2', '11:30', 15)
    expect(besidePlace([...plan1, t2], s, lm('08:00'), ['t1', 't2'])).toEqual({ kind: 'full', root: 'X', startMin: lm('11:45'), alongside: null })
  })

  it('grupa zaczęta (cel albo jej pierwszy blok): obok od teraz, nie od startu z planu', () => {
    const plan = [own('X', '11:00', 60), own('Y', '11:00', 30, { alongside: 'X' })]
    expect(besidePlace(plan, spec(plan, 'X', { begun: ['X'] }), lm('10:05'))).toEqual({ kind: 'join', root: 'X', startMin: lm('10:05'), alongside: 'X' })
    expect(besidePlace(plan, spec(plan, 'Y', { begun: ['X'] }), lm('10:05'))?.startMin).toBe(lm('10:05'))
  })

  it('przegląd: grupa zaczęta przez inny blok niż cel i pierwszy (Z obok X) – też obok od teraz', () => {
    const plan = [own('X', '11:00', 60), own('Y', '11:00', 30, { alongside: 'X' }), own('Z', '11:00', 20, { alongside: 'X' })]
    expect(besidePlace(plan, spec(plan, 'Y', { begun: ['Z'], max: 4 }), lm('10:05'))).toEqual({ kind: 'join', root: 'X', startMin: lm('10:05'), alongside: 'X' })
  })

  it('odmowa: bufor dekompresji, blok miniony, blok spoza planu', () => {
    const buffer = own('buf', '11:00', 20, { origin: 'decompress' })
    const plan = [X, buffer]
    expect(besidePlace(plan, spec(plan, 'buf'), lm('08:00'))).toBeNull()
    expect(besidePlace(plan, spec(plan, 'X', { past: ['X'] }), lm('12:00'))).toBeNull()
    expect(besidePlace(plan, spec(plan, 'nope'), lm('08:00'))).toBeNull()
  })

  it('`besideLength`: ta sama długość – null (bez zmian); inna – blok z nią', () => {
    const old = own('old', '10:00', 30, { alongside: 'X', task: 't1' })
    expect(besideLength(old, 30)).toBeNull()
    expect(besideLength(old, 45)).toEqual({ ...old, durationMin: 45 })
  })

  it('grupa spraw: własny blok przy celu z nową długością liczy się w końcu grupy od jej startu', () => {
    const old = own('old', '10:00', 75, { alongside: 'X', task: 't1' })
    const plan = [X, old, C]
    // `endOf` knows the old block as it was (30 min, to 10:30) – the planning gave it 75 min: the group ends at 11:15.
    const s = spec(plan, 'X', { max: 2, ends: { old: '10:30' } })
    expect(besidePlace(plan, s, lm('08:00'), ['old'])).toEqual({ kind: 'full', root: 'X', startMin: lm('11:15'), alongside: null })
  })

  it('`besideSame`: blok zabierany (stary blok sprawy) jest celem albo w jego grupie – „już razem”', () => {
    const plan = [X, own('old', '10:00', 30, { alongside: 'X', task: 't1' }), C]
    expect(besideSame(plan, 'X', new Set(['old']))).toBe(true)
    expect(besideSame(plan, 'old', new Set(['old']))).toBe(true)
    expect(besideSame(plan, 'C', new Set(['old']))).toBe(false)
    expect(besideSame(plan, 'X', new Set())).toBe(false)
  })
})

describe('`casePlan` z `beside` – zapis (D694)', () => {
  const rules = DEFAULT_SETTINGS.categories
  const X = own('X', '10:00', 60)
  const C = own('C', '11:00', 30)
  const plan = (input: { record: RawRecord; blocks: PlanBlock[]; s: BesideSpec; now?: string; begun?: string[]; durationMin?: number }) =>
    casePlan({
      record: input.record,
      date: D,
      startMin: lm('15:00'),
      files: { [D]: fileOf(input.blocks) },
      rules,
      at: at(input.now ?? '08:00'),
      begun: (_d, id) => input.begun?.includes(id) ?? false,
      beside: input.s,
      ...(input.durationMin != null ? { durationMin: input.durationMin } : {})
    })

  it('join: blok sprawy obok X (start grupy, własna długość, `alongside`), godzina z pola nieużyta', () => {
    const p = plan({ record: task('t1', 30), blocks: [X, C], s: spec([X, C], 'X') })
    if (!p || 'refused' in p) throw new Error('not planned')
    expect(p.beside).toEqual({ kind: 'join', root: 'X' })
    expect(written(p.days, 't1')).toMatchObject({ startMin: lm('10:00'), durationMin: 30, alongside: 'X', anchor: null })
    // The length typed (D464) is its own.
    const q = plan({ record: task('t1', 30), blocks: [X, C], s: spec([X, C], 'X'), durationMin: 75 })
    if (!q || 'refused' in q) throw new Error('not planned')
    expect(written(q.days, 't1')).toMatchObject({ startMin: lm('10:00'), durationMin: 75, alongside: 'X' })
  })

  it('full: grupa pełna – blok własny zaraz po grupie, bez `alongside`', () => {
    const blocks = [X, own('Y', '10:00', 45, { alongside: 'X' }), C]
    const p = plan({ record: task('t1', 30), blocks, s: spec(blocks, 'X', { max: 2 }) })
    if (!p || 'refused' in p) throw new Error('not planned')
    expect(p.beside).toEqual({ kind: 'full', root: 'X' })
    expect(written(p.days, 't1')).toMatchObject({ startMin: lm('11:00'), alongside: null })
  })

  it('cel zaczęty: start = teraz, plik dnia bez żadnego startu (to tylko plan)', () => {
    const blocks = [own('X', '11:00', 60), C]
    const p = plan({ record: task('t1', 30), blocks, s: spec(blocks, 'X', { begun: ['X'] }), now: '10:05', begun: ['X'] })
    if (!p || 'refused' in p) throw new Error('not planned')
    expect(written(p.days, 't1')).toMatchObject({ startMin: lm('10:05'), alongside: 'X' })
    expect(Object.keys(p.days)).toEqual([D])
  })

  it('same: stary blok sprawy (niezaczęty) już stoi w grupie X – nic się nie zmienia', () => {
    const blocks = [X, own('old', '10:00', 30, { alongside: 'X', task: 't1' }), C]
    expect(plan({ record: task('t1', 30, 'old'), blocks, s: spec(blocks, 'X') })).toEqual({ refused: 'same' })
    expect(plan({ record: task('t1', 30, 'old'), blocks, s: spec(blocks, 'old') })).toEqual({ refused: 'same' })
  })

  it('stary blok sprawy już w grupie X, inna długość (wpisana albo szacunek): zostaje w grupie z nową długością – ten sam blok, rekord bez zmian', () => {
    const old = own('old', '10:00', 30, { alongside: 'X', task: 't1' })
    const blocks = [X, old, C]
    const record = task('t1', 30, 'old')
    // The length typed (D464).
    const p = plan({ record, blocks, s: spec(blocks, 'X'), durationMin: 45 })
    if (!p || 'refused' in p) throw new Error('not planned')
    expect(p.beside).toEqual({ kind: 'join', root: 'X' })
    expect(p.block).toMatchObject({ id: 'old', startMin: lm('10:00'), durationMin: 45, alongside: 'X' })
    expect(p.record).toBe(record)
    const after = dayFileFrom(p.days[D]!, D).blocks
    expect(after.filter((b) => b.task === 't1').map((b) => [b.id, b.durationMin, b.alongside])).toEqual([['old', 45, 'X']])
    // No length typed: the sprawa's estimate (75) is not the block's (30) – the block gets it; the target its own block – the same.
    const q = plan({ record: task('t1', 75, 'old'), blocks, s: spec(blocks, 'old') })
    if (!q || 'refused' in q) throw new Error('not planned')
    expect(q.block).toMatchObject({ id: 'old', durationMin: 75, alongside: 'X' })
  })

  it('stary blok sprawy gdzie indziej: wychodzi z dnia, nowy blok staje obok X', () => {
    const blocks = [X, C, own('old', '14:00', 30, { task: 't1' })]
    const p = plan({ record: task('t1', 30, 'old'), blocks, s: spec(blocks, 'X') })
    if (!p || 'refused' in p) throw new Error('not planned')
    const after = dayFileFrom(p.days[D]!, D).blocks
    expect(after.some((b) => b.id === 'old')).toBe(false)
    expect(written(p.days, 't1')).toMatchObject({ startMin: lm('10:00'), alongside: 'X' })
  })

  it('przegląd: sprawa już w grupie minionego celu – odmowa, także z inną długością (nie zmienia bloku w skończonej grupie)', () => {
    const blocks = [X, own('old', '10:00', 30, { alongside: 'X', task: 't1' }), C]
    const s = spec(blocks, 'X', { past: ['X'] })
    expect(plan({ record: task('t1', 30, 'old'), blocks, s, now: '11:30', durationMin: 45 })).toEqual({ refused: 'beside' })
    expect(plan({ record: task('t1', 30, 'old'), blocks, s, now: '11:30' })).toEqual({ refused: 'beside' })
  })

  it('odmowa: bufor dekompresji, blok miniony – nic do zapisu', () => {
    const blocks = [X, own('buf', '11:00', 20, { origin: 'decompress' })]
    expect(plan({ record: task('t1', 30), blocks, s: spec(blocks, 'buf') })).toEqual({ refused: 'beside' })
    expect(plan({ record: task('t1', 30), blocks, s: spec(blocks, 'X', { past: ['X'] }), now: '12:00' })).toEqual({ refused: 'beside' })
  })
})
