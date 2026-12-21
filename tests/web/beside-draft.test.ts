/**
 * D953, D963 (T5284, T5288): where the draft of a new block beside a block of „Dziś” stands – „Dodaj blok równolegle” (with the block, offset 0)
 * and „+ Blok 9:15” of the column of hours over a block (from the minute tapped, its offset from the group's first block as the axis draws it);
 * a full group – right after it, with the note (D492, limit N).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { axisEndOf, besideDraft, groupBase, hourTarget } from '@renderer/features/today/besideDraft'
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

describe('przegląd r1 – jedna baza: kafelek pierwszego bloku grupy na osi (D963, D970, T5295)', () => {
  const x = flex('x', '09:00', 60)
  const y = along({ ...flex('y', '09:15', 30), besideOf: 'x', besideMin: 15 }, 'x')
  const endOf = () => lm('10:00')

  it('pierwszy blok bez kafelka (albo przygaszony): baza z kafelka bloku grupy mniej jego odstępu', () => {
    expect(groupBase([x, y], [tile(x)], 'y')).toBe(lm('09:00'))
    expect(groupBase([x, y], [tile(y, { shift: 30 })], 'y')).toBe(lm('09:30'))
    expect(groupBase([x, y], [tile(x, { dim: true }), tile(y, { shift: 10 })], 'y')).toBe(lm('09:10'))
    expect(hourTarget([x, y], [tile(y)], lm('09:30'))).toEqual({ target: 'y', offsetMin: 30 })
  })

  it('pierwszy blok później w prognozie (9:30): „+ Blok 9:45” – szkic i plik o 9:45, odstęp 15 od miejsca na osi', () => {
    const at = hourTarget([x], [tile(x, { shift: 30 })], lm('09:45'))!
    expect(at).toEqual({ target: 'x', offsetMin: 15 })
    const d = besideDraft([x], 'x', 3, endOf, at.offsetMin, { base: lm('09:30'), nowMin: lm('09:30') })!
    expect([d.startMin, d.patch.alongside, d.patch.besideMin]).toEqual([lm('09:45'), 'x', 15])
  })

  it('grupa już biegnie (od 9:10): „Dodaj blok równolegle” o 9:40 – szkic od teraz, nie w przeszłości; z odstępem – od startu grupy + odstęp, nie wcześniej niż teraz', () => {
    const d = besideDraft([x], 'x', 3, endOf, 0, { base: lm('09:10'), nowMin: lm('09:40') })!
    expect([d.startMin, d.patch.alongside, d.patch.besideMin]).toEqual([lm('09:40'), 'x', undefined])
    const later = besideDraft([x], 'x', 3, endOf, 40, { base: lm('09:10'), nowMin: lm('09:40') })!
    expect([later.startMin, later.patch.besideMin]).toEqual([lm('09:50'), 40])
  })
})

describe('przegląd r1 – szkic obok liczony po opuszczeniu poprzedniego (T5297)', () => {
  // Two drafts beside one group one after another: the first one is saved when left – the second one is counted on the plan with it (limit N),
  // never on the plan from before the first one was saved; and from the group's place on the axis (`groupBase`), not before now.
  const page = readFileSync('src/renderer/features/today/TodayPage.tsx', 'utf8')
  const body = page.slice(page.indexOf('const besideNewDraft = '), page.indexOf('parallelAdd.current = '))

  it('najpierw `leaveDraft`, potem plan dnia z tej chwili (`dayFilesNow`), dopiero na nim `besideDraft`', () => {
    const leave = body.indexOf('await leaveDraft()')
    const read = body.indexOf('await dayFilesNow([date]')
    const count = body.indexOf('besideDraft(there, ')
    expect(leave).toBeGreaterThan(-1)
    expect(read).toBeGreaterThan(leave)
    expect(count).toBeGreaterThan(read)
    expect(body).toMatch(/const there = dayPlan\(model\.ctx\.snapshot, /)
    expect(body).toMatch(/base: groupBase\(plan, axisItems\.items, target\), nowMin: isToday \? ownLogicalMinuteOf\(date, Date\.now\(\)\) : null/)
    // Review r2: the end of the group with the draft just saved (the axis does not draw it yet) – `axisEndOf` on that plan; r3 (T5306): only that
    // draft (its id taken before it is left) counts by its plan, from the group's place on the axis.
    expect(body.indexOf('const fresh = draft?.id ?? null')).toBeGreaterThan(-1)
    expect(body.indexOf('const fresh = draft?.id ?? null')).toBeLessThan(leave)
    // r4 (T5314): also every block not in the plan the axis was drawn from (saved by an earlier tap).
    expect(body).toMatch(/const drawn = new Set\(plan\.map\(\(b\) => b\.id\)\)/)
    expect(body).toMatch(/besideDraft\(there, target, max, axisEndOf\(there, \(x\) => forecastEndOf\(axis\.items, x\), \(x\) => x === fresh \|\| !drawn\.has\(x\), at\)/)
  })
})

describe('przegląd r2 – koniec pełnej grupy ze szkicem właśnie zapisanym (T5297)', () => {
  it('blok bez kafelka (szkic zapisany przed chwilą, oś go jeszcze nie rysuje) – koniec z planu: nowy szkic po nim, nie na nim', () => {
    const x = flex('x', '09:00', 60)
    const saved = along(flex('s', '09:00', 90), 'x')
    const shown = (id: string) => (id === 'x' ? lm('10:00') : null)
    const d = besideDraft([x, saved], 'x', 2, axisEndOf([x, saved], shown, (id) => id === 's'), 15)!
    expect([d.full, d.startMin]).toEqual([true, lm('10:30')])
    // Drawn – the axis' end wins.
    expect(axisEndOf([x, saved], (id) => (id === 's' ? lm('10:45') : null), (id) => id === 's')('s')).toBe(lm('10:45'))
  })
})

describe('przegląd r2 – dotknięcie bloku obok przed kafelkiem pierwszego (stały w swoim oknie, T1261)', () => {
  it('minuta przed bazą grupy – godzina jak wolna (szkic o dotkniętej minucie, bez pary)', () => {
    const x = flex('x', '10:00', 60)
    const f = along(flex('f', '09:00', 60), 'x')
    expect(hourTarget([x, f], [tile(x), tile(f)], lm('09:30'))).toBeNull()
    expect(hourTarget([x, f], [tile(x), tile(f)], lm('10:15'))).toEqual({ target: 'x', offsetMin: 15 })
  })
})

describe('przegląd r3 – koniec pełnej grupy we współrzędnych osi (T5306)', () => {
  const x = flex('x', '09:00', 60)
  // Parked (or cancelled) – the axis does not draw it on purpose; the draft saved a moment ago – not drawn yet.
  const parked = along(flex('p', '09:00', 120), 'x')
  const saved = along({ ...flex('s', '09:15', 90), besideOf: 'x', besideMin: 15 }, 'x')
  // The axis draws the group 30 min later than the plan (it began 9:30): „X” ends 10:30.
  const shown = (id: string) => (id === 'x' ? lm('10:30') : null)

  it('blok celowo nierysowany (zaparkowany, odwołany) nie wydłuża grupy; szkic właśnie zapisany – od miejsca grupy na osi (baza + odstęp)', () => {
    const endOf = axisEndOf([x, parked, saved], shown, (id) => id === 's', { base: lm('09:30'), nowMin: lm('09:35') })
    expect(endOf('p')).toBeNull()
    expect(endOf('s')).toBe(lm('11:15'))
    const d = besideDraft([x, parked, saved], 'x', 3, endOf, 0)!
    expect([d.full, d.startMin]).toEqual([true, lm('11:15')])
    // Its hour gone by (now 9:50): from now, as the draft stood (`besideNew`).
    expect(axisEndOf([x, saved], shown, (id) => id === 's', { base: lm('09:30'), nowMin: lm('09:50') })('s')).toBe(lm('11:20'))
  })

  it('bez miejsca grupy na osi – szkic zapisany od swojego planu; rysowany – koniec z osi', () => {
    expect(axisEndOf([x, saved], shown, (id) => id === 's')('s')).toBe(lm('10:45'))
    expect(axisEndOf([x, saved], (id) => (id === 's' ? lm('11:00') : null), (id) => id === 's', { base: lm('09:30') })('s')).toBe(lm('11:00'))
  })
})

describe('przegląd r4 – koniec pełnej grupy z blokami, których oś jeszcze nie rysuje (T5314)', () => {
  it('blok zapisany wcześniejszym dotknięciem (nie ostatni szkic, poza planem osi) – od miejsca grupy na osi; zaparkowany z planu osi – bez końca', () => {
    const x = flex('x', '09:00', 60)
    const parked = along(flex('p', '09:00', 120), 'x')
    const earlier = along({ ...flex('e', '09:15', 120), besideOf: 'x', besideMin: 15 }, 'x')
    const saved = along({ ...flex('s', '09:20', 30), besideOf: 'x', besideMin: 20 }, 'x')
    const shown = (id: string) => (id === 'x' ? lm('10:30') : null)
    // The axis is drawn from the plan with „X” and „P” (parked – not drawn on purpose); „E” and „S” came after it.
    const drawn = new Set(['x', 'p'])
    const endOf = axisEndOf([x, parked, earlier, saved], shown, (id) => id === 's' || !drawn.has(id), { base: lm('09:30'), nowMin: lm('09:35') })
    expect(endOf('p')).toBeNull()
    expect(endOf('e')).toBe(lm('11:45'))
    expect(endOf('s')).toBe(lm('10:20'))
    const d = besideDraft([x, parked, earlier, saved], 'x', 4, endOf, 0)!
    expect([d.full, d.startMin]).toEqual([true, lm('11:45')])
  })
})
