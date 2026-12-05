/**
 * D953, D963 (T5284, T5288): where the draft of a new block beside a block of „Dziś” stands – „Dodaj blok równolegle” (with the block, offset 0)
 * and „+ Blok 9:15” of the column of hours over a block (from the minute tapped, its offset from the group's first block as the axis draws it);
 * a full group – right after it, with the note (D492, limit N).
 */
import { describe, expect, it } from 'vitest'
import { besideDraft, hourTarget } from '@renderer/features/today/besideDraft'
import type { PlanBlock } from '@shared/model/plan'
import { block, lm } from '../unit/engine/dsl'

const flex = (id: string, at: string, min: number) => block({ id, cat: 'inne', at, min, origin: 'user' })
const along = (b: PlanBlock, root: string): PlanBlock => ({ ...b, alongside: root })
const tile = (b: PlanBlock, o: { shift?: number; dim?: boolean } = {}) => ({ id: b.id, startMin: b.startMin! + (o.shift ?? 0), endMin: b.startMin! + (o.shift ?? 0) + b.durationMin, ...(o.dim ? { dim: true } : {}) })

describe('kolumna godzin: blok pod dotkniętą minutą (D953 b, D963)', () => {
  const x = flex('x', '09:00', 60)
  const c = flex('c', '10:00', 30)
  it('wolna godzina – nic; zajęta – blok i odstęp od startu pierwszego bloku grupy (jak rysuje oś)', () => {
    const plan = [x, c]
    expect(hourTarget(plan, [tile(x), tile(c)], lm('08:30'))).toBeNull()
    expect(hourTarget(plan, [tile(x), tile(c)], lm('09:15'))).toEqual({ target: 'x', offsetMin: 15 })
    // The end of a block is no more its time: 10:00 – „C”.
    expect(hourTarget(plan, [tile(x), tile(c)], lm('10:00'))).toEqual({ target: 'c', offsetMin: 0 })
    // The axis draws „X” later (the forecast): the offset from where it is drawn.
    expect(hourTarget(plan, [tile(x, { shift: 30 }), tile(c, { shift: 30 })], lm('09:45'))).toEqual({ target: 'x', offsetMin: 15 })
  })

  it('blok przygaszony (minął, zdjęty) i kafelek spoza planu – godzina wolna', () => {
    expect(hourTarget([x], [tile(x, { dim: true })], lm('09:15'))).toBeNull()
    expect(hourTarget([], [tile(x)], lm('09:15'))).toBeNull()
  })

  it('blok obok w grupie (dłuższy od pierwszego): odstęp liczy się od pierwszego bloku grupy', () => {
    const short = flex('s', '09:00', 30)
    const long = along(flex('l', '09:00', 60), 's')
    expect(hourTarget([short, long], [tile(short), tile(long)], lm('09:45'))).toEqual({ target: 'l', offsetMin: 45 })
  })
})

describe('szkic obok bloku (D953 a, D963)', () => {
  const x = flex('x', '09:00', 60)
  const endOf = (id: string) => ({ x: lm('10:00'), y: lm('10:00'), z: lm('10:30') })[id] ?? null

  it('z blokiem (0) – w jego grupie, od jego startu; z odstępem – od 9:15 z parą `besideOf`/`besideMin`', () => {
    expect(besideDraft([x], 'x', 3, endOf)).toEqual({ startMin: lm('09:00'), patch: { startMin: lm('09:00'), anchor: null, alongside: 'x', besideOf: undefined, besideMin: undefined }, full: false })
    expect(besideDraft([x], 'x', 3, endOf, 15)).toEqual({ startMin: lm('09:15'), patch: { startMin: lm('09:15'), anchor: null, alongside: 'x', besideOf: 'x', besideMin: 15 }, full: false })
  })

  it('pełna grupa (limit N): blok własny zaraz po grupie (koniec najdłuższego), bez pola grupy – z notą', () => {
    const plan = [x, along(flex('y', '09:00', 60), 'x'), along(flex('z', '09:00', 90), 'x')]
    const d = besideDraft(plan, 'y', 3, endOf, 15)!
    expect(d.full).toBe(true)
    expect(d.startMin).toBe(lm('10:30'))
    expect(d.patch.alongside).toBeNull()
    expect(d.patch.besideOf).toBeUndefined()
  })

  it('blok spoza planu – brak miejsca', () => {
    expect(besideDraft([x], 'nie-ma', 3, endOf)).toBeNull()
  })
})
