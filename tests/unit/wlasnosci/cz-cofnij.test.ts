/**
 * Property tests of „Cofnij” on a day's plan (spec „Konwencje interfejsu” – „Stos Ctrl+Z i Ctrl+Y (N23)”, D529, D313, D635–D639; „Usuwanie”,
 * „Ostatnio usunięte” N24; rule `.claude/rules/cofanie.md`): a change and its „Cofnij” give the state of before; „Cofnij” puts back only
 * the fields and blocks the change touched, and a field or block changed since stays as it is now (also a change from another computer in
 * the same file); a second „Cofnij” does nothing. Blocks are made by the files' own reader (`planBlockFrom`, `dayFileFrom`) – valid records.
 * Fixed seed (FC_SEED overrides).
 */
import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import { dayFileFrom, planBlockFrom, PLAN_MAX, PLAN_MIN, type PlanBlock } from '@shared/model/plan'
import { fieldsUndoIn, fieldsUndoOf, undoFields, undoFieldsIn, undoRemoval, type RemovalUndo } from '@shared/engine/groupEdit'
import { dayRemovals, removedAgain, restoredDay } from '@shared/data/removed'
import { patchedBlock, setCancelled, takeBlock, type Raw } from '@shared/data/dayEdits'
import { deepEqual, editStands, inverseEdit, recordEdit, sameContentAs, setAt, valueAt } from '@shared/data/merge'
import type { EditEntry } from '@shared/api'

const SEED = Number(process.env.FC_SEED ?? 20261221)
const run = (numRuns: number) => ({ seed: SEED, numRuns })

const DAY = 86_400_000
/** A day of 2024–2030 (any season – the file's date only names it). */
const dateArb = fc.integer({ min: Date.UTC(2024, 0, 1) / DAY, max: Date.UTC(2030, 11, 31) / DAY }).map((n) => new Date(n * DAY).toISOString().slice(0, 10))

const CATS = ['praca', 'nauka', 'analiza', 'regeneracja', 'dom']
/** A raw block of a day's file as the app writes it (own start, no group – a group's start is the engine's, D963). */
const rawBlockArb = (id: string) =>
  fc
    .record(
      {
        categoryId: fc.constantFrom(...CATS),
        variantId: fc.option(fc.constantFrom('v1', 'v2'), { nil: undefined }),
        startMin: fc.integer({ min: PLAN_MIN, max: PLAN_MAX }),
        durationMin: fc.integer({ min: 5, max: 300 }),
        fixed: fc.boolean(),
        routine: fc.option(fc.constantFrom('r1', 'r2'), { nil: undefined }),
        note: fc.option(fc.string({ maxLength: 12 }), { nil: undefined }),
        name: fc.option(fc.constantFrom('Raport', 'Kolacja'), { nil: undefined }),
        autoStart: fc.option(fc.boolean(), { nil: undefined })
      },
      { requiredKeys: ['categoryId', 'startMin', 'durationMin'] }
    )
    .map((r) => JSON.parse(JSON.stringify({ id, ...r, origin: 'user' })) as Raw)

/** 1–6 blocks with distinct ids. */
const rawBlocksArb = fc.integer({ min: 1, max: 6 }).chain((n) => fc.tuple(...Array.from({ length: n }, (_, i) => rawBlockArb(`b${i}`))))
const parse = (raws: readonly Raw[]): PlanBlock[] => raws.map((r) => planBlockFrom(r)!).filter(Boolean)

/** The fields a group change sets (D529 – `UNDO_KEYS` the spec names: category, variant, routine, length, start, „Zaczyna i kończy się sam”). */
const patchArb = fc.record(
  {
    categoryId: fc.constantFrom(...CATS),
    variantId: fc.option(fc.constantFrom('v1', 'v3'), { nil: null }),
    routine: fc.option(fc.constantFrom('r1', 'r3'), { nil: null }),
    durationMin: fc.integer({ min: 5, max: 300 }),
    startMin: fc.integer({ min: PLAN_MIN, max: PLAN_MAX }),
    autoStart: fc.option(fc.boolean(), { nil: null })
  },
  { requiredKeys: [] }
) as fc.Arbitrary<Partial<PlanBlock>>

/** For each block: a patch of the change or none. */
const changeArb = (n: number) => fc.array(fc.option(patchArb, { nil: null }), { minLength: n, maxLength: n })
const sortById = <T extends { id: string }>(xs: readonly T[]) => [...xs].sort((a, b) => (a.id < b.id ? -1 : 1))
/** A record as the app reads it: a field null and a field absent are the same (`deepEqual` of `data/merge`, e.g. `autoStart`). */
const norm = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x != null).map(([k, x]) => [k, norm(x)])) : v

describe('D529: „Cofnij” zmiany pól bloków (lista – wersja szablonu)', () => {
  it('zmiana + „Cofnij” = stan wyjściowy', async () => {
    await fc.assert(
      fc.property(
        rawBlocksArb.chain((raws) => fc.tuple(fc.constant(parse(raws)), changeArb(raws.length))),
        ([before, patches]) => {
          const after = before.map((b, i) => (patches[i] ? { ...b, ...patches[i] } : b))
          const undo = undoFieldsIn(after, fieldsUndoIn(before, after))
          expect(norm(undo.blocks)).toEqual(norm(before))
          expect(undo.kept).toEqual([])
        }
      ),
      run(200)
    )
  })

  it('„Cofnij” nie rusza zmian z międzyczasu: inne pola i inne bloki zostają, blok zmieniony w polu zmiany zostaje cały (kept)', async () => {
    await fc.assert(
      fc.property(
        rawBlocksArb.chain((raws) => fc.tuple(fc.constant(parse(raws)), changeArb(raws.length), changeArb(raws.length), fc.array(fc.string({ maxLength: 6 }), { minLength: raws.length, maxLength: raws.length }))),
        ([before, patches, later, notes]) => {
          const after = before.map((b, i) => (patches[i] ? { ...b, ...patches[i] } : b))
          const items = fieldsUndoIn(before, after)
          // In the meantime: a note on every block, and fields of the change on some (another computer, another change).
          const mid = after.map((b, i) => ({ ...b, note: notes[i]!, ...(later[i] ?? {}) }))
          const extra = { ...before[0]!, id: 'nowy' }
          const undo = undoFieldsIn([...mid, extra], items)
          const out = new Map(undo.blocks.map((b) => [b.id, b]))
          expect(norm(out.get('nowy'))).toEqual(norm(extra))
          for (let i = 0; i < before.length; i++) {
            const id = before[i]!.id
            const item = items.find((u) => u.id === id)
            const got = out.get(id)!
            expect(got.note).toBe(notes[i])
            if (!item) {
              expect(norm(got)).toEqual(norm(mid[i]))
              continue
            }
            const stands = Object.entries(item.after).every(([k, v]) => JSON.stringify(norm(mid[i]![k as keyof PlanBlock]) ?? null) === JSON.stringify(norm(v) ?? null))
            if (stands) {
              expect(undo.restored).toContain(id)
              expect(norm(got)).toEqual(norm({ ...mid[i], ...item.before }))
            } else {
              expect(undo.kept).toContain(id)
              expect(norm(got)).toEqual(norm(mid[i]))
            }
          }
        }
      ),
      run(200)
    )
  })

  it('drugie „Cofnij” tej samej zmiany nic nie zmienia', async () => {
    await fc.assert(
      fc.property(
        rawBlocksArb.chain((raws) => fc.tuple(fc.constant(parse(raws)), changeArb(raws.length))),
        ([before, patches]) => {
          const after = before.map((b, i) => (patches[i] ? { ...b, ...patches[i] } : b))
          const items = fieldsUndoIn(before, after)
          const once = undoFieldsIn(after, items).blocks
          const twice = undoFieldsIn(once, items)
          expect(norm(twice.blocks)).toEqual(norm(once))
          expect(twice.restored).toEqual([])
        }
      ),
      run(200)
    )
  })
})

describe('D529: „Cofnij” zmiany pól na pliku dnia (także bloki migawki dopisane do pliku)', () => {
  it('zmiana + „Cofnij” = te same bloki pliku; blok migawki, którego wpis dopisała zmiana – znowu bez wpisu', async () => {
    await fc.assert(
      fc.property(
        dateArb,
        rawBlocksArb.chain((raws) => fc.tuple(fc.constant(raws), changeArb(raws.length), fc.integer({ min: 0, max: raws.length }))),
        (date, [raws, patches, own]) => {
          // The first `own` blocks are the file's (yours); the rest – of the day's snapshot (a template's), not in the file.
          const beforeRaw: Raw = { schema: 1, date, blocks: raws.slice(0, own) }
          const plan = parse(raws).map((b, i) => (i < own ? b : { ...b, origin: 'template' as const }))
          let afterRaw: Raw = beforeRaw
          plan.forEach((b, i) => {
            if (patches[i]) afterRaw = patchedBlock(afterRaw, date, b, patches[i]!)
          })
          const items = fieldsUndoOf(beforeRaw, afterRaw, date, plan)
          const undone = undoFields(afterRaw, date, items)
          expect(undone.kept).toEqual([])
          expect(norm(sortById(dayFileFrom(undone.raw, date).blocks))).toEqual(norm(sortById(dayFileFrom(beforeRaw, date).blocks)))
        }
      ),
      run(200)
    )
  })
})

describe('Usuwanie i „Przywróć” (N24) – ich „Cofnij”', () => {
  /** A day's file of own blocks and the ids of the snapshot (a template's) – some taken out / cancelled by a removal. */
  const removalArb = fc.tuple(
    dateArb,
    rawBlocksArb,
    fc.array(fc.constantFrom<string>('t1', 't2', 't3'), { maxLength: 3 }).map((xs) => [...new Set(xs)])
  ).chain(([date, raws, snap]) =>
    fc.tuple(fc.constant(date), fc.constant(raws), fc.constant(snap), fc.subarray(raws.map((r) => r.id as string)), fc.subarray(snap))
  )

  const removeAll = (raw: Raw, take: readonly string[], cancel: readonly string[]): Raw =>
    cancel.reduce((r, id) => setCancelled(r, id, true), take.reduce((r, id) => takeBlock(r, id), raw))

  it('dayRemovals widzi dokładnie usunięte; „Przywróć” każdego daje plik sprzed usunięcia, jego „Cofnij” – plik po usunięciu', async () => {
    await fc.assert(
      fc.property(removalArb, ([date, raws, , take, cancel]) => {
        const before: Raw = { schema: 1, date, blocks: raws }
        const after = removeAll(before, take, cancel)
        const removals = dayRemovals(before, after)
        expect(removals.map((r) => r.id).sort()).toEqual([...take, ...cancel].sort())
        for (const r of removals) expect(r.cancelled).toBe(cancel.includes(r.id))
        const back = removals.reduce((raw, r) => restoredDay(raw, { id: r.id, value: r.block, cancelled: r.cancelled }), after)
        const fileBack = dayFileFrom(back, date)
        const fileBefore = dayFileFrom(before, date)
        expect(norm(sortById(fileBack.blocks))).toEqual(norm(sortById(fileBefore.blocks)))
        expect(fileBack.cancelled.sort()).toEqual(fileBefore.cancelled.sort())
        const again = removals.reduce((raw, r) => removedAgain(raw, { id: r.id, value: r.block, cancelled: r.cancelled }), back)
        expect(norm(sortById(dayFileFrom(again, date).blocks))).toEqual(norm(sortById(dayFileFrom(after, date).blocks)))
        expect(dayFileFrom(again, date).cancelled.sort()).toEqual(dayFileFrom(after, date).cancelled.sort())
      }),
      run(200)
    )
  })

  it('„Cofnij” usunięcia (undoRemoval): wraca tylko to, czego wciąż nie ma; blok dodany z powrotem w międzyczasie i zmiany innych bloków zostają', async () => {
    await fc.assert(
      fc.property(removalArb, fc.boolean(), fc.string({ maxLength: 6 }), ([date, raws, , take, cancel], readd, note) => {
        const before: Raw = { schema: 1, date, blocks: raws }
        const after = removeAll(before, take, cancel)
        const items: RemovalUndo[] = [...take.map((id) => ({ id, raw: raws.find((r) => r.id === id)! })), ...cancel.map((id) => ({ id, raw: null }))]
        // In the meantime: another computer puts the first removed block back (changed), and a note on a block that stayed.
        const back = readd && take.length ? { ...raws.find((r) => r.id === take[0])!, note: 'z innego komputera' } : null
        const stayed = raws.find((r) => !take.includes(r.id as string))
        let mid = back ? { ...after, blocks: [...(after.blocks as Raw[]), back] } : after
        if (stayed) mid = { ...mid, blocks: (mid.blocks as Raw[]).map((r) => (r.id === stayed.id ? { ...r, note } : r)) }
        const undo = undoRemoval(mid, date, items)
        const file = dayFileFrom(undo.raw, date)
        expect(file.cancelled).toEqual([])
        for (const id of take) expect(file.blocks.some((b) => b.id === id)).toBe(true)
        if (back) {
          expect(undo.kept).toEqual([take[0]])
          expect(file.blocks.find((b) => b.id === take[0])!.note).toBe('z innego komputera')
        } else expect(undo.kept).toEqual([])
        if (stayed) expect(file.blocks.find((b) => b.id === stayed.id)!.note).toBe(note)
        // A second „Cofnij” brings nothing more.
        expect(undoRemoval(undo.raw, date, items).restored).toEqual([])
      }),
      run(200)
    )
  })
})

describe('N23: zapis zmiany, jej „Cofnij” i „Ponów” na pliku dnia (pola, nic poza nimi)', () => {
  /** A day's file as a computer holds it: own blocks, cancelled blocks of the snapshot, the wake, the answers of the day. */
  const dayArb = fc.tuple(dateArb, rawBlocksArb, fc.subarray(['t1', 't2', 't3']), fc.option(fc.integer({ min: 240, max: 720 }), { nil: undefined })).map(
    ([date, blocks, cancelled, wakeMin]) =>
      JSON.parse(JSON.stringify({ schema: 1, date, blocks, ...(cancelled.length ? { cancelled: Object.fromEntries(cancelled.map((id) => [id, true])) } : {}), wakeMin })) as Raw
  )
  /** A change of the window: fields of blocks, a block added or taken out, a cancel, the wake. */
  const editArb = (day: Raw) => {
    const ids = (day.blocks as Raw[]).map((b) => b.id as string)
    return fc
      .tuple(
        fc.array(fc.tuple(fc.constantFrom(...ids), patchArb), { maxLength: 3 }),
        fc.subarray(ids, { maxLength: Math.max(0, ids.length - 1) }),
        fc.option(rawBlockArb('nowy'), { nil: undefined }),
        fc.option(fc.constantFrom('t1', 't4'), { nil: undefined }),
        fc.option(fc.integer({ min: 240, max: 720 }), { nil: undefined })
      )
      .map(([patches, take, add, cancel, wake]) => {
        let blocks = (day.blocks as Raw[]).map((b) => ({ ...b }))
        for (const [id, p] of patches) blocks = blocks.map((b) => (b.id === id ? JSON.parse(JSON.stringify({ ...b, ...p })) : b))
        blocks = blocks.filter((b) => !take.includes(b.id as string))
        if (add) blocks.push(add)
        const out: Raw = { ...day, blocks }
        if (cancel) out.cancelled = { ...((day.cancelled as Raw) ?? {}), [cancel]: true }
        if (wake != null) out.wakeMin = wake
        return out
      })
  }
  /** The file with its blocks by id: the place of a block in the list is no field of it (a block put back goes to the end – `setAt`, `putRawBlock`). */
  const canon = (r: unknown): unknown => (r && typeof r === 'object' && Array.isArray((r as Raw).blocks) ? { ...(r as Raw), blocks: sortById((r as Raw).blocks as Array<{ id: string }>) } : r)
  const same = (a: unknown, b: unknown) => sameContentAs(canon(a), canon(b))
  /** The file with an entry laid on it, as the queue lays it (`setAt` field by field; a removal – none). */
  const laidOn = (now: Raw | null, e: EditEntry): Raw | null => {
    if (e.remove) return null
    let rec: unknown = e.create ? {} : (now ?? {})
    for (const x of e.edits) rec = setAt(rec, x.path, x.value)
    return rec as Raw
  }
  /** „Cofnij” / „Ponów” of one entry of a field change (spec N23): its inverse while every field stands as it left it, else nothing (changed). */
  const back = (e: EditEntry, now: Raw | null): EditEntry | 'changed' => (editStands(e, now, null) ? inverseEdit(e, now, null)! : 'changed')
  const rel = (day: Raw) => `days/${String(day.date).slice(0, 4)}/${day.date}.json`
  const related = (a: readonly string[], b: readonly string[]) => a.slice(0, Math.min(a.length, b.length)).every((x, i) => x === b[i])

  it('zmiana zapisana i położona daje plik po zmianie; „Cofnij” – plik sprzed zmiany; „Ponów” – znowu po zmianie', async () => {
    await fc.assert(
      fc.property(
        dayArb.chain((d) => fc.tuple(fc.constant(d), editArb(d))),
        ([before, after]) => {
          const e = recordEdit(rel(before), before, after)
          if (!e) {
            expect(sameContentAs(before, after)).toBe(true)
            return
          }
          expect(same(laidOn(before, e), after)).toBe(true)
          const undo = back(e, after)
          expect(undo).not.toBe('changed')
          const undone = laidOn(after, undo as EditEntry)
          expect(same(undone, before)).toBe(true)
          const redo = back(undo as EditEntry, undone)
          expect(redo).not.toBe('changed')
          expect(same(laidOn(undone, redo as EditEntry), after)).toBe(true)
          // „Cofnij” of the redone again – the file of before (the stack's „Cofnij” after „Ponów”).
          expect(same(laidOn(laidOn(undone, redo as EditEntry), back(redo as EditEntry, laidOn(undone, redo as EditEntry)) as EditEntry), before)).toBe(true)
        }
      ),
      run(200)
    )
  })

  it('zmiana z innego komputera w innym polu tego pliku zostaje po „Cofnij”; zmiana pola tej zmiany – „changed”, nic nie zapisane', async () => {
    await fc.assert(
      fc.property(
        dayArb.chain((d) => fc.tuple(fc.constant(d), editArb(d))),
        fc.constantFrom<string[]>(['wakeMin'], ['asked', 'q1'], ['cancelled', 't9'], ['blocks', '#b0', 'note'], ['blocks', '#b0', 'durationMin'], ['blocks', '#b1', 'startMin']),
        fc.integer({ min: 241, max: 719 }),
        ([before, after], path, value) => {
          const e = recordEdit(rel(before), before, after)
          if (!e) return
          // The other computer writes its field only on a block that is there.
          if (path[0] === 'blocks' && !(after.blocks as Raw[]).some((b) => `#${b.id}` === path[1])) return
          const theirs = path[0] === 'cancelled' ? true : path[0] === 'asked' ? 'z innego komputera' : value
          const mid = setAt(after, path, theirs) as Raw
          if (deepEqual(valueAt(mid, path), valueAt(after, path))) return
          const touches = e.edits.some((x) => related(x.path, path))
          const undo = back(e, mid)
          if (touches) {
            expect(undo).toBe('changed')
            return
          }
          expect(undo).not.toBe('changed')
          const undone = laidOn(mid, undo as EditEntry)
          expect(deepEqual(valueAt(undone, path), theirs)).toBe(true)
          // Everything else is the file of before.
          expect(same(undone, setAt(before, path, theirs))).toBe(true)
        }
      ),
      run(300)
    )
  })
})
