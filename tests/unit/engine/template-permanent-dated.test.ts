/**
 * „Na stałe w szablonie” (D1119) na szablonie, w którym inne bloki zmieniają się od dat w środku wersji (T6656–T6658): blok, który idzie za odwołanym albo
 * przesuniętym dopiero od późniejszej daty, zostaje w planie; godzina zapisana komuś od daty – zostaje; dwa bloki nigdy nie idą za sobą nawzajem.
 * Na końcu próba losowa: szablony z krokami od dat i zapisy na stałe – plan każdego dnia przed i po różni się tylko o to, co mówi przycisk i dymek.
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { patchedBlock, setCancelled } from '@shared/data/dayEdits'
import { dayContextOf } from '@shared/engine/context'
import { templateBlockId } from '@shared/engine/createDay'
import { groupOf, groupRootOf, plannedStart } from '@shared/engine/parallel'
import { addedBlockId, dayFrameOf, dayMaker, hourToSave, releasedInDay, templateWithAdded, templateWithHour, templateWithoutBlock, type LaterDays, type PermanentChange } from '@shared/engine/templatePermanent'
import { templateJson } from '@shared/model/defaults'
import { dayFileFrom, planBlock, templateBlocksOn, templateFrom, withPlaceSteps, type BlockPlace, type PlaceStep, type PlanBlock, type Template, type TemplateVersion } from '@shared/model/plan'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'

const TODAY = '2026-11-16'
const on = (n: number) => addDays(TODAY, n)
const h = (hh: number, mm = 0) => hh * 60 + mm
const at = (startMin: number): BlockPlace => ({ startMin, anchor: null, alongside: null, besideMin: 0 })
const after = (anchor: string): BlockPlace => ({ startMin: null, anchor, alongside: null, besideMin: 0 })
const beside = (alongside: string, besideMin = 0): BlockPlace => ({ startMin: h(10), anchor: null, alongside, besideMin })
const block = (id: string, o: Partial<PlanBlock> = {}): PlanBlock => planBlock({ id, categoryId: 'inne', startMin: h(10), durationMin: 60, origin: 'template', name: id, ...o })
/** The block at `place`, before each of `steps` where the step says. */
const placed = (b: PlanBlock, place: BlockPlace, steps: PlaceStep[] = []): PlanBlock => withPlaceSteps(b, place, steps)
const version = (from: string, blocks: PlanBlock[]): TemplateVersion => ({ from, blocks, budgetMin: null, maxMin: null })
const template = (...versions: TemplateVersion[]): Template => ({ id: 'rob', name: 'Roboczy', dayType: 'zwykly', weekdays: [], archived: false, versions })
const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
type Raw = Record<string, unknown>
const rawDay = (date: string, o: Raw = {}): Raw => ({ schema: 1, date, dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [], ...o })

/** The day `date` as the app counts it: made from the template, with its file. */
function day(t: Template, date: string, raw: Raw = rawDay(date)) {
  const dayFile = dayFileFrom(raw, date)
  const ctx = dayContextOf({ changes: [], templates: [t], lectures: [], series: [], routines: [] }, { date, events: [], dayFile, nextFile: null }, marketDay, placeLogical(date, h(5)))
  const plan = ctx.plan
  const map = new Map(plan.map((b) => [b.id, b]))
  return { date, raw, plan, map, frame: dayFrameOf(ctx.snapshot, dayFile, date), of: (id: string) => map.get(templateBlockId(date, 'rob', id)), starts: () => Object.fromEntries(plan.map((b) => [b.name!, plannedStart(b, map)])) }
}
type Day = ReturnType<typeof day>
const changed = (r: PermanentChange | string): PermanentChange => {
  if (typeof r === 'string') throw new Error(r)
  return r
}
/** The template as its file gives it back. */
const fromFile = (t: Template): Template => templateFrom(JSON.parse(JSON.stringify(templateJson(t))) as Raw)!
const stored = (r: PermanentChange | string) => ({ ...changed(r), template: fromFile(changed(r).template) })
/** The day with the template's block `id` moved alone to `place` (as the panel and a drag do: what followed it stays at its hour – D708). */
function moved(t: Template, date: string, id: string, place: BlockPlace): Day {
  const d = day(t, date)
  const b = d.of(id)!
  let raw = d.raw
  for (const p of releasedInDay(d.plan, b.id)) raw = patchedBlock(raw, date, d.map.get(p.id)!, p.patch)
  const ref = (x: string | null) => (x == null ? null : templateBlockId(date, 'rob', x))
  return day(t, date, patchedBlock(raw, date, b, { startMin: place.anchor ? null : place.startMin, anchor: ref(place.anchor), alongside: ref(place.alongside), besideOf: place.besideMin ? ref(place.alongside)! : undefined, besideMin: place.besideMin || undefined }))
}
const saveHour = (t: Template, d: Day, id: string) => stored(templateWithHour(t, d.of(id)!, d.plan, d.frame, id, TODAY))

describe('odwołany na stałe, a blok idzie za nim dopiero od późniejszej daty (T6656)', () => {
  it('Twój blok „po A” zapisany na stałe od jutra, potem A odwołany od dziś: zostaje we wszystkich dniach o swojej godzinie, dymek go liczy', () => {
    const t0 = template(version(on(-20), [block('A')]))
    const mine = planBlock({ id: 'm', categoryId: 'inne', startMin: null, anchor: templateBlockId(TODAY, 'rob', 'A'), durationMin: 30, origin: 'user', name: 'B' })
    const d = day(t0, TODAY, rawDay(TODAY, { blocks: [mine] }))
    const added = stored(templateWithAdded(t0, d.map.get('m')!, d.plan, d.frame)).template
    expect(day(added, on(1)).starts()).toEqual({ A: h(10), B: h(11) })
    const r = stored(templateWithoutBlock(added, 'A', TODAY))
    expect([on(-1), TODAY, on(1), on(9)].map((x) => day(r.template, x).starts())).toEqual([{ A: h(10), B: h(11) }, {}, { B: h(11) }, { B: h(11) }].map((x, i) => (i === 0 ? { A: h(10) } : x)))
    expect(r.stayed).toEqual([addedBlockId(t0, 'm', on(1)).id])
    // Nothing but its hour: no step says of days it does not have.
    expect(r.template.versions[0]!.blocks.find((b) => b.name === 'B')).toMatchObject({ startMin: h(11), anchor: null, since: on(1) })
    expect(r.template.versions[0]!.blocks.find((b) => b.name === 'B')).not.toHaveProperty('placeFrom')
  })

  it('krok miejsca „po A” i „obok A” od późniejszej daty – każdy zostaje tam, gdzie stał w swoich dniach', () => {
    const t = template(version(on(-20), [block('A'), placed(block('B'), after('A'), [{ until: on(5), place: at(h(15)) }]), placed(block('C', { durationMin: 30 }), beside('A', 15), [{ until: on(8), place: at(h(18)) }])]))
    const r = stored(templateWithoutBlock(t, 'A', TODAY))
    expect([on(1), on(6), on(9)].map((x) => day(r.template, x).starts())).toEqual([{ B: h(15), C: h(18) }, { B: h(11), C: h(18) }, { B: h(11), C: h(10, 15) }])
    expect(r.stayed).toEqual(['B', 'C'])
    expect(day(r.template, on(-1)).starts()).toEqual(day(t, on(-1)).starts())
  })

  it('A odwołany w środku wersji ma od daty inną długość i godzinę: blok po nim zostaje w każdym okresie tam, gdzie stał', () => {
    const a: PlanBlock = { ...placed(block('A', { durationMin: 90 }), at(h(12)), [{ until: on(4), place: at(h(10)) }]), durationFrom: { steps: [{ until: on(7), durationMin: 60 }], after: 90 } }
    const t = template(version(on(-20), [a, placed(block('B'), after('A'))]))
    expect([on(1), on(5), on(8)].map((x) => day(t, x).starts().B)).toEqual([h(11), h(13), h(13, 30)])
    const r = stored(templateWithoutBlock(t, 'A', TODAY))
    expect([on(1), on(5), on(8)].map((x) => day(r.template, x).starts())).toEqual([{ B: h(11) }, { B: h(13) }, { B: h(13, 30) }])
  })
})

describe('godzina, którą blok ma już zapisaną od późniejszej daty (T6657)', () => {
  const t = template(version(on(-20), [block('A'), placed(block('B'), at(h(14)), [{ until: on(5), place: after('A') }])]))

  it('odwołanie A: blok po nim – dawna godzina tylko do tej daty, od niej zostaje zapisana', () => {
    const r = stored(templateWithoutBlock(t, 'A', TODAY))
    expect([on(1), on(4), on(5), on(9)].map((x) => day(r.template, x).starts())).toEqual([{ B: h(11) }, { B: h(11) }, { B: h(14) }, { B: h(14) }])
    expect(r.stayed).toEqual(['B'])
  })

  it('przesunięcie A: tak samo; w późniejszej wersji, w której A stoi gdzie indziej, blok dalej idzie za nim', () => {
    const later = template(...t.versions, version(on(10), [placed(block('A'), at(h(17)), [{ until: on(15), place: at(h(10)) }]), block('B', { startMin: null, anchor: 'A' })]))
    const r = saveHour(later, moved(later, TODAY, 'A', at(h(12))), 'A')
    expect([on(1), on(5), on(11), on(16)].map((x) => day(r.template, x).starts())).toEqual([{ A: h(12), B: h(11) }, { A: h(12), B: h(14) }, { A: h(12), B: h(11) }, { A: h(17), B: h(18) }])
    expect(r.stayed).toEqual(['B'])
  })
})

describe('godzina w miejscu „obok” (T6675)', () => {
  it('dwa kroki „obok A” o różnych godzinach to dwa kroki: dzień bez bloku, obok którego stał, ma godzinę ze swojego okresu – także po odwołaniu A', () => {
    const [ten, noon] = [beside('A'), { ...beside('A'), startMin: h(12) }]
    expect(placed(block('B'), noon, [{ until: on(5), place: ten }]).placeFrom).toEqual({ steps: [{ until: on(5), place: ten }], after: noon })
    expect(placed(block('B'), ten, [{ until: on(5), place: ten }])).not.toHaveProperty('placeFrom')
    const t = template(version(on(-20), [placed(block('A'), at(h(12)), [{ until: on(5), place: at(h(10)) }]), placed(block('B'), beside('A')), placed(block('C'), beside('A'))]))
    const r = stored(templateWithoutBlock(t, 'A', TODAY)).template
    for (const [n, start] of [[0, h(10)], [4, h(10)], [5, h(12)], [12, h(12)]] as const) {
      expect(day(r, on(n)).starts(), on(n)).toEqual({ B: start, C: start })
      for (const [gone, left] of [['B', 'C'], ['C', 'B']] as const) expect(day(r, on(n), setCancelled(rawDay(on(n)), templateBlockId(on(n), 'rob', gone), true)).starts(), `${on(n)} bez ${gone}`).toEqual({ [left]: start })
    }
  })
})

describe('„po bloku” zapisane na stałe nie zamyka koła (T6658)', () => {
  it('B idzie za A od późniejszej daty, a dziś A staje po B: od tej daty A ma godzinę, B dalej za nim – oba w planie', () => {
    const t = template(version(on(-20), [block('A'), placed(block('B'), after('A'), [{ until: on(5), place: at(h(14)) }])]))
    const r = saveHour(t, moved(t, TODAY, 'A', after('B')), 'A')
    expect([TODAY, on(4), on(5), on(9)].map((x) => day(r.template, x).starts())).toEqual([{ A: h(15), B: h(14) }, { A: h(15), B: h(14) }, { A: h(15), B: h(16) }, { A: h(15), B: h(16) }])
    expect(day(r.template, on(1)).of('A')!.anchor).toBe(templateBlockId(on(1), 'rob', 'B'))
    expect(r.stayed).toEqual([])
  })

  it('to samo przez trzeci blok, „obok” i w późniejszej wersji', () => {
    const steps: PlaceStep[] = [{ until: on(5), place: at(h(14)) }]
    const t = template(version(on(-20), [block('A'), placed(block('B'), after('C'), steps), block('C', { startMin: h(17) })]), version(on(10), [block('A'), block('B', { startMin: null, anchor: 'C' }), block('C', { alongside: 'A' })]))
    // From on(5) „B” follows „C”; from on(10) „C” stands beside „A”: A after B would wait for itself there.
    const r = saveHour(t, moved(t, TODAY, 'A', after('B')), 'A')
    expect([on(1), on(6), on(11)].map((x) => day(r.template, x).starts())).toEqual([{ A: h(15), B: h(14), C: h(17) }, { A: h(19), B: h(18), C: h(17) }, { A: h(15), B: h(16), C: h(15) }])
    const s = saveHour(t, moved(t, TODAY, 'A', beside('B', 20)), 'A')
    expect([on(1), on(6), on(11)].map((x) => day(s.template, x).starts())).toEqual([{ A: h(14, 20), B: h(14), C: h(17) }, { A: h(18, 20), B: h(18), C: h(17) }, { A: h(14, 20), B: h(15, 20), C: h(14, 20) }])
  })

  it('blok, za którym staje, odwołany od późniejszej daty: do niej „po” nim, potem o swojej godzinie; ten sam klik drugi raz nic nie zmienia', () => {
    const t = template(version(on(-20), [block('A'), block('B', { startMin: h(14), until: on(5) })]))
    const d = moved(t, TODAY, 'A', after('B'))
    const r = saveHour(t, d, 'A')
    expect([on(4), on(5)].map((x) => day(r.template, x).starts())).toEqual([{ A: h(15), B: h(14) }, { A: h(15) }])
    expect(hourToSave([r.template], d.of('A')!, d.plan, d.frame, TODAY)).toBe(false)
  })

  it('od późniejszej daty dni nie mają A (szło za E) ani D za nim, a dziś A staje po B, które przez C stoi obok D: od tej daty A ma godzinę – D wraca razem z nim i żaden nie czeka na siebie', () => {
    const t = template(version(on(-20), [block('E', { startMin: h(8), until: on(5) }), block('A', { startMin: null, anchor: 'E' }), block('D', { startMin: null, anchor: 'A' }), block('C', { alongside: 'D' }), block('B', { startMin: null, anchor: 'C' })]))
    expect(day(t, on(5)).starts()).toEqual({ C: h(10), B: h(11) })
    const r = saveHour(t, moved(t, TODAY, 'A', after('B')), 'A')
    expect(day(r.template, on(4)).starts()).toEqual({ E: h(8), D: h(10), C: h(10), B: h(11), A: h(12) })
    expect(day(r.template, on(5)).starts()).toEqual({ A: h(12), D: h(13), C: h(13), B: h(14) })
  })

  it('zamiana kolejności: B szło za A, dziś A po B (B został o swojej godzinie) – w szablonie tak samo i przycisk znika', () => {
    const t = template(version(on(-20), [block('A'), block('B', { startMin: null, anchor: 'A' })]))
    const d = moved(t, TODAY, 'A', after('B'))
    const r = saveHour(t, d, 'A')
    expect(day(r.template, on(1)).starts()).toEqual({ A: h(12), B: h(11) })
    expect(day(r.template, on(1)).of('A')!.anchor).toBe(templateBlockId(on(1), 'rob', 'B'))
    expect(hourToSave([r.template], d.of('A')!, d.plan, d.frame, TODAY)).toBe(false)
  })
})

// ─── A random check ───

/** A small seeded generator (mulberry32) – a failure names its seed. */
function random(seed: number) {
  let a = seed
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (n: number) => Math.floor(next() * n)
  return { int, chance: (p: number) => next() < p, pick: <T,>(l: readonly T[]): T => l[int(l.length)]! }
}
type Random = ReturnType<typeof random>
const IDS = ['A', 'B', 'C', 'D', 'E'] as const
const LAST = 26
/** How many templates each check judges (the seeds that make no such template or change are passed over). */
const JUDGED = 120
const DATES = Array.from({ length: LAST + 20 }, (_, i) => on(i - 5))
/** A place among the blocks: an hour, after one, beside one – possibly none that works (the day then does not have the block; it is not judged). */
const somePlace = (r: Random, id: string): BlockPlace => {
  const other = r.pick(IDS.filter((x) => x !== id))
  return r.chance(0.45) ? at(h(6) + r.int(60) * 15) : r.chance(0.6) ? after(other) : beside(other, r.int(3) * 10)
}
/**
 * A day of the version no app writes: blocks that wait for each other, or a group „obok” without its first block (its hours are the copies the app keeps with
 * each block – none here).
 */
function broken(v: TemplateVersion, date: string): boolean {
  const byId = new Map(templateBlocksOn(v, date).map((b) => [b.id, b]))
  const next = (b: PlanBlock) => byId.get(b.anchor ?? b.alongside ?? '')
  const loops = (b: PlanBlock): boolean => {
    const seen = new Set<PlanBlock>([b])
    for (let y = next(b); y; y = next(y)) {
      if (seen.has(y)) return true
      seen.add(y)
    }
    return false
  }
  const d = day(template(v), date)
  return [...byId.values()].some(loops) || d.plan.some((b) => b.alongside != null && !d.map.has(b.alongside) && d.plan.some((c) => c !== b && (c.alongside === b.id || c.alongside === b.alongside)))
}
function someTemplate(r: Random): Template | null {
  const starts = [-20, ...(r.chance(0.5) ? [2 + r.int(8)] : []), ...(r.chance(0.35) ? [11 + r.int(8)] : [])]
  const t = fromFile(template(
    ...starts.map((from, i) =>
      version(
        on(from),
        IDS.filter(() => i === 0 || r.chance(0.85)).map((id) => {
          const days = [...new Set(Array.from({ length: r.int(3) }, () => from + 1 + r.int(LAST + 4 - from)))].sort((a, b) => a - b)
          const b = placed(block(id, { durationMin: 15 * (1 + r.int(6)) }), somePlace(r, id), days.map((d) => ({ until: on(d), place: somePlace(r, id) })))
          const since = r.chance(0.12) ? from + 1 + r.int(20) : null
          const until = r.chance(0.12) ? (since ?? from) + 1 + r.int(20) : null
          const long = r.chance(0.15) ? { durationFrom: { steps: [{ until: on(from + 1 + r.int(25)), durationMin: 15 * (1 + r.int(6)) }], after: b.durationMin } } : {}
          return { ...b, ...long, ...(since != null ? { since: on(since) } : {}), ...(until != null ? { until: on(until) } : {}) }
        })
      )
    )
  ))
  return t.versions.some((v) => DATES.some((x) => broken(v, x))) ? null : t
}
const starts = (t: Template, date: string) => day(t, date).starts()
/** The blocks whose place goes by `id` in the day, through any chain („po”, „obok”). */
function followersOf(d: Day, id: string): Set<string> {
  const goes = (b: PlanBlock, seen: Set<string>): boolean => {
    const next = groupRootOf(d.map, b.id) ?? b.anchor
    if (next == null || seen.has(next)) return false
    return d.map.get(next)?.name === id || goes(d.map.get(next)!, seen.add(next))
  }
  return new Set(d.plan.filter((b) => goes(b, new Set([b.id]))).map((b) => b.name!))
}

/** The day `x` changed by hand once more (null – it has no such block): a note, a block put elsewhere (what stood by it stays or follows), called off, yours beside one. */
function byHand(r: Random, t: Template, x: string, raw0?: Raw): Raw | null {
  const was = day(t, x, raw0)
  const b = was.of(r.pick(IDS))
  if (!b || plannedStart(b, was.map) == null) return null
  let raw = was.raw
  const release = () => {
    for (const p of releasedInDay(was.plan, b.id)) raw = patchedBlock(raw, x, was.map.get(p.id)!, p.patch)
  }
  const kind = r.pick(['note', 'hour', 'hour', 'off', 'mine'])
  if (kind === 'note') return patchedBlock(raw, x, b, { note: 'inna' })
  if (kind === 'mine') return patchedBlock(raw, x, planBlock({ id: 'y', categoryId: 'inne', name: 'Y', durationMin: 30, origin: 'user', startMin: h(3), alongside: groupRootOf(was.map, b.id) ?? b.id }), {})
  if (kind === 'off' || r.chance(0.5)) release()
  return kind === 'off' ? setCancelled(raw, b.id, true) : patchedBlock(raw, x, b, { startMin: h(5) + r.int(60) * 5, anchor: null, alongside: null, besideOf: undefined, besideMin: undefined })
}
/** The file of a later day once its block `id` is called off for good (`features/plan/permanent.ts` `daysAfterBlock`, checked on a real folder in tests/fs). */
function rawWithout(d: Day, id: string): Raw {
  const own = new Set(dayFileFrom(d.raw, d.date).blocks.map((b) => b.id))
  const a = templateBlockId(d.date, 'rob', id)
  return own.has(a) ? d.raw : releasedInDay(d.plan, a).reduce((raw, p) => (own.has(p.id) ? patchedBlock(raw, d.date, d.map.get(p.id)!, p.patch) : raw), d.raw)
}
/** The later days with these files, as the save reads them; `off` – the block called off for good. */
const laterOf = (t: Template, raws: ReadonlyMap<string, Raw>, off?: string): LaterDays => ({
  files: new Map([...raws].map(([x, raw]) => [x, { before: dayFileFrom(raw, x), after: dayFileFrom(off ? rawWithout(day(t, x, raw), off) : raw, x) }])),
  made: dayMaker({ changes: [], templates: [t], lectures: [], series: [], holidays: marketDay, at: 0 })
})

describe('reszta grupy w dniach następnych zmienionych ręcznie (T6664)', () => {
  // Which block of a tie is the first goes by the day's ids – several days, so both orders come up.
  const DAYS = [1, 2, 3, 4, 5, 6, 7, 8].map(on)
  const files = (t: Template, id: string, patch: Partial<PlanBlock>) => new Map(DAYS.map((x) => [x, patchedBlock(rawDay(x), x, day(t, x).of(id)!, patch)]))
  const names = (d: Day, id: string) => groupOf(d.plan, d.of(id)!.id).map((x) => d.map.get(x)!.name).sort()

  it('A odwołany, B z tej grupy ma w dniu tylko notatkę: B i C dalej razem, każdy o swojej godzinie (też z własnym początkiem w grupie)', () => {
    for (const min of [0, 20]) {
      const t = template(version(on(-20), [block('A'), placed(block('B'), beside('A', min)), placed(block('C'), beside('A'))]))
      const raws = files(t, 'B', { note: 'inna' })
      const r = stored(templateWithoutBlock(t, 'A', TODAY, laterOf(t, raws, 'A')))
      for (const x of DAYS) {
        const now = day(r.template, x, rawWithout(day(t, x, raws.get(x)), 'A'))
        expect(now.starts(), x).toEqual({ B: h(10, min), C: h(10) })
        expect(names(now, 'C'), x).toEqual(['B', 'C'])
      }
    }
  })

  it('A idzie za G, które dzień ma wcześniej: B i C, które stały obok A, zostają razem o godzinie z tego dnia', () => {
    const t = template(version(on(-20), [block('G'), placed(block('A'), after('G')), placed(block('B'), beside('A')), placed(block('C'), beside('A'))]))
    const raws = files(t, 'G', { startMin: h(7) })
    const r = stored(templateWithoutBlock(t, 'A', TODAY, laterOf(t, raws, 'A')))
    for (const x of DAYS) {
      const now = day(r.template, x, raws.get(x))
      expect(now.starts(), x).toEqual({ G: h(7), B: h(8), C: h(8) })
      expect(names(now, 'C'), x).toEqual(['B', 'C'])
    }
    expect(day(r.template, on(10)).starts()).toEqual({ G: h(10), B: h(11), C: h(11) })
  })

  it('dzień, którego plik nic z grupy nie rusza albo ma tylko odwołany blok: bez osobnego kroku w szablonie', () => {
    const t = template(version(on(-20), [block('A'), placed(block('B'), beside('A')), placed(block('C'), beside('A')), block('G', { startMin: h(17) })]))
    const plain = changed(templateWithoutBlock(t, 'A', TODAY)).template
    const off = new Map(DAYS.map((x) => [x, setCancelled(rawDay(x), templateBlockId(x, 'rob', 'B'), true)]))
    for (const raws of [files(t, 'G', { note: 'inna' }), off]) expect(changed(templateWithoutBlock(t, 'A', TODAY, laterOf(t, raws, 'A'))).template).toEqual(plain)
    const r = fromFile(plain)
    for (const x of DAYS) expect(day(r, x, off.get(x)).starts(), x).toEqual({ C: h(10), G: h(17) })
  })

  it('A idzie w szablonie za E, a w dniu E stoi „po A”: zapisany na stałe idzie za A także w tym dniu – koła nie ma, a przycisk „Zapisz godzinę” znika (T6677)', () => {
    const t = template(version(on(-20), [block('E'), placed(block('A'), after('E'))]))
    const d = moved(t, on(3), 'E', after('A'))
    expect(d.starts()).toEqual({ A: h(11), E: h(12) })
    const r = stored(templateWithHour(t, d.of('E')!, d.plan, d.frame, 'E', TODAY, laterOf(t, new Map([[d.date, d.raw]]))))
    for (const x of [on(3), on(4)]) expect(templateBlocksOn(r.template.versions[0]!, x).map((b) => [b.name, b.anchor])).toEqual([['E', 'A'], ['A', null]])
    expect(day(r.template, d.date, d.raw).starts()).toEqual(d.starts())
    expect(hourToSave([r.template], d.of('E')!, d.plan, d.frame, TODAY)).toBe(false)
  })

  it('B stoi w pliku dnia obok C, a C zapisany na stałe obok B: w tym dniu żaden nie czeka na drugi – C ma godzinę, B dalej obok niego (T6677)', () => {
    const t = template(version(on(-20), [placed(block('B'), beside('C')), block('C')]))
    const d = moved(t, TODAY, 'C', beside('B', 20))
    const raws = files(t, 'B', { note: 'inna' })
    const r = stored(templateWithHour(t, d.of('C')!, d.plan, d.frame, 'C', TODAY, laterOf(t, raws)))
    for (const x of DAYS) {
      const now = day(r.template, x, raws.get(x))
      expect([now.of('B')!.alongside, now.of('C')!.alongside, now.starts()], x).toEqual([now.of('C')!.id, null, { B: h(10, 20), C: h(10, 20) }])
    }
  })
})

describe('próba losowa: plan każdego dnia przed zapisem na stałe i po nim', { timeout: 60_000 }, () => {
  it('odwołany na stałe: przed datą nic, od niej znika tylko on – każdy inny blok zostaje o swojej godzinie; dymek liczy właśnie te, które szły za nim', () => {
    let judged = 0
    for (let seed = 1; judged < JUDGED; seed++) {
      const r = random(seed)
      const t = someTemplate(r)
      if (!t) continue
      const date = on(r.int(6))
      if (!day(t, date).of('A')) continue
      const out = stored(templateWithoutBlock(t, 'A', date))
      const released = new Set<string>()
      for (const x of DATES) {
        const was = day(t, x)
        const want = was.starts()
        if (x >= date) {
          delete want.A
          for (const b of was.plan) if (b.name !== 'A' && was.of('A') && [b.anchor, b.alongside, groupRootOf(was.map, b.id)].includes(was.of('A')!.id)) released.add(b.name!)
        }
        expect(starts(out.template, x), `${seed} ${x}`).toEqual(want)
      }
      expect([...out.stayed].sort(), String(seed)).toEqual([...released].sort())
      expect(changed(templateWithoutBlock(out.template, 'A', date)).template, String(seed)).toBe(out.template)
      judged++
    }
  })

  it('godzina na stałe: przed datą nic; żaden blok nie znika ani nie dochodzi; inną godzinę ma tylko A i to, co w szablonie dalej za nim idzie; drugi klik nic nie zmienia', () => {
    let judged = 0
    for (let seed = 1; judged < JUDGED; seed++) {
      const r = random(10_000 + seed)
      const t = someTemplate(r)
      if (!t) continue
      const date = on(r.int(6))
      const first = day(t, date)
      if (first.of('A') == null || plannedStart(first.of('A')!, first.map) == null) continue
      const place = somePlace(r, 'A')
      if ((place.anchor ?? place.alongside) != null && !first.of((place.anchor ?? place.alongside)!)) continue
      const d = moved(t, date, 'A', place)
      const a = d.of('A')
      // A move the day itself could not hold (after a block that waits for it) is none the panel makes.
      if (!a || plannedStart(a, d.map) == null || d.plan.length !== first.plan.length || d.plan.some((b) => (plannedStart(b, d.map) == null) !== (plannedStart(first.map.get(b.id)!, first.map) == null))) continue
      const out = saveHour(t, d, 'A')
      expect(hourToSave([t], a, d.plan, d.frame, TODAY), String(seed)).toBe(changed(templateWithHour(t, a, d.plan, d.frame, 'A', TODAY)).template !== t)
      const stayed = new Set<string>()
      for (const x of DATES) {
        const [was, now] = [day(t, x), day(out.template, x)]
        const label = `${seed} ${x}`
        if (x < date) {
          expect(now.starts(), label).toEqual(was.starts())
          continue
        }
        const free = new Set([...followersOf(now, 'A'), 'A'])
        const [s0, s1] = [was.starts(), now.starts()]
        expect(Object.values(s1), label).not.toContain(null)
        for (const name of Object.keys(s0)) free.has(name) ? expect(s1, `${label} ${name}`).toHaveProperty(name) : expect(s1[name], `${label} ${name}`).toBe(s0[name])
        // One the template had no day of (after a block that is not there) comes only with „A”, which has an hour now.
        for (const name of Object.keys(s1)) if (!free.has(name)) expect(s0, `${label} ${name}`).toHaveProperty(name)
        for (const b of now.plan) {
          const old = was.of(b.name!)
          if (!old) continue
          if (b.name !== 'A' && groupOf(was.plan, old.id).join() + old.anchor !== groupOf(now.plan, b.id).join() + b.anchor && !groupOf(now.plan, b.id).includes(now.of('A')!.id) && was.of('A') && [old.anchor, old.alongside].includes(was.of('A')!.id)) stayed.add(b.name!)
        }
      }
      // The day of the save made again from the template is the day you see (no wake shift here).
      expect(day(out.template, date).starts().A, `${seed}`).toBe(plannedStart(a, d.map))
      for (const id of stayed) expect(out.stayed, `${seed}`).toContain(id)
      expect(hourToSave([out.template], a, d.plan, d.frame, TODAY), `${seed}`).toBe(false)
      judged++
    }
  })

  it('nowy blok na stałe: każdy inny blok bez zmian, a on jest w każdym dniu od następnego; potem odwołany – plan jak przed zapisem', () => {
    let judged = 0
    for (let seed = 1; judged < JUDGED; seed++) {
      const r = random(20_000 + seed)
      const t = someTemplate(r)
      if (!t) continue
      const date = on(r.int(6))
      const place = somePlace(r, 'N')
      const to = place.anchor ?? place.alongside
      if (to != null && !day(t, date).of(to)) continue
      const ref = (x: string | null) => (x == null ? null : templateBlockId(date, 'rob', x))
      const mine = planBlock({ id: 'n', categoryId: 'inne', name: 'N', durationMin: 30, origin: 'user', startMin: place.startMin, anchor: ref(place.anchor), alongside: ref(place.alongside), ...(place.besideMin ? { besideOf: ref(place.alongside)!, besideMin: place.besideMin } : {}) })
      const d = day(t, date, rawDay(date, { blocks: [mine] }))
      if (!d.map.has('n') || plannedStart(d.map.get('n')!, d.map) == null) continue
      const out = stored(templateWithAdded(t, d.map.get('n')!, d.plan, d.frame))
      for (const x of DATES) {
        const { N, ...rest } = starts(out.template, x)
        expect(rest, `${seed} ${x}`).toEqual(starts(t, x))
        expect(N != null, `${seed} ${x}`).toBe(x > date)
      }
      const id = addedBlockId(t, 'n', on(6)).id
      const gone = stored(templateWithoutBlock(out.template, id, addDays(date, 1 + r.int(4)))).template
      for (const x of DATES) if (x > addDays(date, 5)) expect(starts(gone, x), `${seed} ${x}`).toEqual(starts(t, x))
      judged++
    }
  })

  it('dni następne zmienione ręcznie (blok zmieniony albo odwołany w dniu): po zapisie godziny i nowego bloku w żadnym z nich blok nie znika (T6664)', () => {
    let judged = 0
    for (let seed = 1; judged < JUDGED; seed++) {
      const r = random(30_000 + seed)
      const t = someTemplate(r)
      if (!t) continue
      const date = on(r.int(6))
      const first = day(t, date)
      const added = r.chance(0.3)
      const place = somePlace(r, added ? 'N' : 'A')
      const to = place.anchor ?? place.alongside
      if (to == null || !first.of(to) || (!added && (!first.of('A') || plannedStart(first.of('A')!, first.map) == null))) continue
      // Two of the later days with a block changed there – its copy stands where the day had it – or called off (what followed it at its hour).
      const files = new Map<string, Raw>()
      for (let i = 0; i < 2; i++) {
        const x = addDays(date, 1 + r.int(12))
        const was = day(t, x, files.get(x))
        const b = was.of(r.pick(IDS.filter((id) => id !== 'A')))
        if (!b) continue
        let raw = was.raw
        if (r.chance(0.6)) raw = patchedBlock(raw, x, b, { note: 'inna' })
        else {
          for (const p of releasedInDay(was.plan, b.id)) raw = patchedBlock(raw, x, was.map.get(p.id)!, p.patch)
          raw = setCancelled(raw, b.id, true)
        }
        files.set(x, raw)
      }
      if (!files.size) continue
      const later = laterOf(t, files)
      const ref = (x: string | null) => (x == null ? null : templateBlockId(date, 'rob', x))
      const mine = { id: 'n', categoryId: 'inne', name: 'N', durationMin: 30, origin: 'user' as const, startMin: place.startMin, anchor: ref(place.anchor), alongside: ref(place.alongside) }
      const d = added ? day(t, date, rawDay(date, { blocks: [planBlock(mine)] })) : moved(t, date, 'A', place)
      const b = added ? d.map.get('n') : d.of('A')
      if (!b || plannedStart(b, d.map) == null || (!added && d.plan.length !== first.plan.length)) continue
      const out = stored(added ? templateWithAdded(t, b, d.plan, d.frame, later) : templateWithHour(t, b, d.plan, d.frame, 'A', TODAY, later))
      for (const [x, raw] of files) {
        const [was, now] = [day(t, x, raw), day(out.template, x, raw)]
        const label = `${seed} ${x}`
        const [names, had] = [now, was].map((y) => new Set(y.plan.filter((c) => plannedStart(c, y.map) != null).map((c) => c.name!))) as [Set<string>, Set<string>]
        for (const name of had) expect(names, label).toContain(name)
        if (added) expect(names, label).toContain('N')
      }
      // The days not changed by hand – as without those files.
      const plain = stored(added ? templateWithAdded(t, b, d.plan, d.frame) : templateWithHour(t, b, d.plan, d.frame, 'A', TODAY)).template
      for (const x of DATES) if (!files.has(x)) expect(starts(out.template, x), `${seed} ${x}`).toEqual(starts(plain, x))
      judged++
    }
  })

  it('dni następne zmienione ręcznie, blok odwołany na stałe albo jego godzina zapisana: nic, czego ten dzień nie ma u siebie, się w nim nie rusza – także reszta grupy równoległej (T6664)', () => {
    const seen = { off: 0, hour: 0, group: 0 }
    for (let seed = 1; Math.min(seen.off, seen.hour) < JUDGED; seed++) {
      const r = random(40_000 + seed)
      const t = someTemplate(r)
      if (!t) continue
      const date = on(r.int(6))
      const first = day(t, date)
      if (!first.of('A') || plannedStart(first.of('A')!, first.map) == null) continue
      const files = new Map<string, Raw>()
      for (let i = 0; i < 3; i++) {
        const x = addDays(date, 1 + r.int(20))
        const raw = byHand(r, t, x, files.get(x))
        if (raw) files.set(x, raw)
      }
      if (!files.size) continue
      const off = r.chance(0.5)
      const later = laterOf(t, files, off ? 'A' : undefined)
      const place = somePlace(r, 'A')
      const d = off ? first : moved(t, date, 'A', place)
      const a = d.of('A')
      if (!a || plannedStart(a, d.map) == null || d.plan.length !== first.plan.length) continue
      const out = stored(off ? templateWithoutBlock(t, 'A', date, later) : templateWithHour(t, a, d.plan, d.frame, 'A', TODAY, later))
      for (const [x, raw] of files) {
        const was = day(t, x, raw)
        const now = day(out.template, x, off ? rawWithout(was, 'A') : raw)
        const label = `${seed} ${x} ${off ? 'odwołany' : 'godzina'}`
        const own = later.files.get(x)!.before.blocks.map((b) => b.id)
        const kept = was.of('A') != null && own.includes(was.of('A')!.id)
        // A file no app writes: its block beside „A”, which itself stands beside another one (a drop always names the first of the group).
        if (!kept && was.of('A')?.alongside && was.plan.some((b) => own.includes(b.id) && b.alongside === was.of('A')!.id)) continue
        const [s0, s1] = [was.starts(), now.starts()]
        // The hour of one the day keeps its own copy of – the day is the same; one called off – no block but „A” moved, and the others stand together as they did.
        const others = (y: Day) => new Set(y.plan.map((b) => groupOf(y.plan, b.id).map((id) => y.map.get(id)!.name!).filter((n) => (kept && !off) || n !== 'A').sort().join()).filter(Boolean))
        if (off || kept) {
          for (const [name, at0] of Object.entries(s0)) if ((kept || name !== 'A') && at0 != null) expect(s1[name], `${label} ${name}`).toBe(at0)
          if (!was.plan.some((b) => b.origin === 'user')) expect(others(now), label).toEqual(others(was))
        } else {
          // Those that went with „A” there and stay behind on a day without a file (the toast counts them) – each where it stood that day.
          const plain = day(out.template, x)
          const behind = was.plan.filter((b) => !own.includes(b.id) && [b.anchor, b.alongside].includes(was.of('A')?.id ?? '') && plain.map.has(b.id) && !followersOf(plain, 'A').has(b.name!))
          for (const b of behind) expect(s1[b.name!], `${label} ${b.name}`).toBe(s0[b.name!])
          if (behind.some((b) => b.alongside)) seen.group++
        }
      }
      // The days not changed by hand – as without those files.
      const plain = stored(off ? templateWithoutBlock(t, 'A', date) : templateWithHour(t, a, d.plan, d.frame, 'A', TODAY)).template
      for (const x of DATES) if (!files.has(x)) expect(starts(out.template, x), `${seed} ${x}`).toEqual(starts(plain, x))
      seen[off ? 'off' : 'hour']++
    }
    expect(seen.group).toBeGreaterThan(0)
  })
})
