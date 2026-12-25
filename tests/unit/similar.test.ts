/**
 * „Podobne z przeszłości” (D1120, D1121): what a new block and a new task are offered from what was added before – the blocks added by hand
 * (the six most frequent, from two letters the ones the words name; never a subcategory archived or gone), and the subcategory and estimate of
 * a task with a similar title (the words written in the title win).
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { putBlock } from '@shared/data/dayEdits'
import { createDay, dayPlan } from '@shared/engine/createDay'
import { copiedDay, moveBetweenDays, newUserBlock } from '@shared/engine/planEdit'
import { copiesFor } from '@shared/engine/weekCopy'
import { isDerivedId, madeId, newId } from '@shared/model/ids'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { dayFileFrom, planBlock, type LectureSeries, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { requestFrom, type RequestRecord } from '@shared/model/requests'
import { availableBlocks, likeArg, likeFrom, likeFromArg, offeredLike, pastBlocksOf, pastBlockSamples, pastTasksOf, similarTask, suggestBlocks, suggestedPatch, suggestionText, type PastBlockSample } from '@shared/similar'

const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
const sample = (name: string | null, categoryId: string, durationMin: number, more: Partial<PastBlockSample> = {}): PastBlockSample => ({ name, categoryId, variantId: null, routine: null, durationMin, ...more })
const blk = (id: string, more: Record<string, unknown> = {}) => ({ id, categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'user', ...more })

describe('dawne bloki z pliku dnia (D1120)', () => {
  it('tylko dodane ręcznie: bez szablonu, serii, sprawy, próśb, reszty zaparkowanego, odwołanego i przeniesionego; goły „Inne” nic nie mówi', () => {
    const file = dayFileFrom(
      {
        blocks: [
          blk('a', { name: 'Spacer', categoryId: 'regeneracja', durationMin: 20 }),
          blk('t', { origin: 'template', name: 'Szablon' }),
          blk('s', { origin: 'series', name: 'Seria' }),
          blk('k', { task: 'r1', name: 'Sprawa' }),
          blk('p', { requests: ['r2'], categoryId: 'prosby' }),
          blk('r', { restOf: 'x', name: 'Reszta' }),
          blk('c', { name: 'Odwołany' }),
          blk('m', { name: 'Przeniesiony' }),
          blk('i', { categoryId: 'inne' }),
          blk('n', { categoryId: 'analiza' })
        ],
        cancelled: ['c'],
        movedTo: { m: '2026-11-20' }
      },
      '2026-11-18'
    )
    expect(pastBlockSamples(file)).toEqual([sample('Spacer', 'regeneracja', 20), sample(null, 'analiza', 60)])
  })

  // A Wednesday of the engine itself: a template's block, the sessions of the layer and a lecture, with „Pranie” added by hand.
  const DAY = '2026-10-28'
  const NEXT = '2026-10-29'
  const template: Template = { id: 'zwykly', name: 'Zwykły', dayType: 'zwykly', weekdays: [], archived: false, versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [planBlock({ id: 'obiad', categoryId: 'posilek', name: 'Obiad z szablonu', startMin: 13 * 60, durationMin: 45, origin: 'template' })] }] }
  const lecture: LectureSeries = { id: 'w1', name: 'Wykład', categoryId: 'wyklad', variantId: null, weekday: 3, startMin: 17 * 60, durationMin: 90, from: '2026-10-01', to: '2027-01-31', exceptions: [], recorder: null, background: null, archived: false }
  const hand = newUserBlock('inne', 11 * 60, 20, undefined, { name: 'Pranie' })
  const raw = putBlock({ schema: 1, date: DAY }, hand)
  const plan = dayPlan(createDay({ date: DAY, changes: [], templates: [template], lectures: [lecture], series: [], dayFile: dayFileFrom(raw, DAY), holidays: marketDay, at: null }), dayFileFrom(raw, DAY))

  it('blok szablonu, sesji i wykładu przeniesiony na inny dzień (tam zapisany jako Twój) dalej się nie liczy; Twój przeniesiony – raz, w nowym dniu', () => {
    const layers = plan.filter((b) => b.origin !== 'user')
    expect([...new Set(layers.map((b) => b.origin))].sort()).toEqual(['lecture', 'session', 'template'])
    for (const b of layers) {
      const { target } = moveBetweenDays(raw, null, b, plan, DAY, NEXT)
      const there = dayFileFrom(target, NEXT)
      expect(there.blocks.map((x) => [x.id, x.origin])).toEqual([[b.id, 'user']])
      expect(pastBlockSamples(there)).toEqual([])
      // Moved on once more (parked till 04:00 again) – as before.
      expect(pastBlockSamples(dayFileFrom(moveBetweenDays(target, null, there.blocks[0]!, there.blocks, NEXT, '2026-10-30').target, '2026-10-30'))).toEqual([])
    }
    const mine = moveBetweenDays(raw, null, plan.find((b) => b.id === hand.id)!, plan, DAY, NEXT)
    expect(pastBlockSamples(dayFileFrom(mine.source, DAY))).toEqual([])
    expect(pastBlockSamples(dayFileFrom(mine.target, NEXT))).toEqual([sample('Pranie', 'inne', 20)])
  })

  it('kopia dnia i kopia tygodnia nie są blokami dodanymi ręcznie – liczy się tylko blok, który dodałeś', () => {
    const day = copiedDay(plan)
    expect(day.map((b) => b.name)).toEqual(expect.arrayContaining(['Pranie', 'Obiad z szablonu']))
    expect(pastBlockSamples({ blocks: day, cancelled: [], movedTo: {} })).toEqual([])
    const week = copiesFor({ date: DAY, plan, off: new Set() }, '2026-11-04')
    expect(week.length).toBeGreaterThan(1)
    expect(pastBlockSamples({ blocks: week, cancelled: [], movedTo: {} })).toEqual([])
    expect(pastBlockSamples(dayFileFrom(raw, DAY))).toEqual([sample('Pranie', 'inne', 20)])
    expect([isDerivedId(madeId()), isDerivedId(newId()), madeId() === madeId()]).toEqual([true, false, false])
  })

  it('jedna pozycja na nazwę (bez wielkości liter i polskich znaków) i podkategorię; długość najczęstsza, przy równej – ostatnia; kolejność: częstsze, potem nowsze', () => {
    const list = pastBlocksOf([
      { date: '2026-11-18', samples: [sample('ŁÓDŹ', 'analiza', 45)] },
      { date: '2026-11-10', samples: [sample('Łódź', 'analiza', 30), sample('Obiad', 'inne', 45), sample('Obiad', 'inne', 45)] },
      { date: '2026-11-11', samples: [sample('lodz', 'analiza', 30), sample('Obiad', 'inne', 60), sample('Obiad', 'inne', 40)] }
    ])
    expect(list.map((b) => [b.name, b.count, b.durationMin])).toEqual([
      ['Obiad', 4, 45],
      ['ŁÓDŹ', 3, 30]
    ])
    expect(pastBlocksOf([{ date: '2026-11-01', samples: [sample('A', 'inne', 20)] }, { date: '2026-11-02', samples: [sample('A', 'inne', 25)] }])[0]!.durationMin).toBe(25)
  })

  it('przed pisaniem (i po jednej literze) sześć najczęstszych; od dwóch liter te, których słowa zaczynają wpisane', () => {
    const past = pastBlocksOf([{ date: '2026-11-18', samples: ['Spacer', 'Spacer', 'Zakupy', 'Telefon', 'Obiad', 'Analiza SPX', 'Pranie', 'Sprzątanie'].map((n) => sample(n, 'inne', 20)) }])
    const all = availableBlocks(past, names)
    expect(suggestBlocks(all, '').mode).toBe('top')
    expect(suggestBlocks(all, '').items).toHaveLength(6)
    expect(suggestBlocks(all, 's').mode).toBe('top')
    expect(suggestBlocks(all, 'sp')).toMatchObject({ mode: 'list' })
    expect(suggestBlocks(all, 'sp').items.map((s) => s.title)).toEqual(['Spacer', 'Analiza SPX', 'Sprzątanie'])
    expect(suggestBlocks(all, 'sprza').items.map((s) => s.title)).toEqual(['Sprzątanie'])
    expect(suggestBlocks(all, 'qq').items).toEqual([])
  })

  it('usunięta i zarchiwizowana podkategoria nie wraca; archiwalny wariant odpada (blok nazwany tylko nim – cały)', () => {
    const rd = rdFrom({ categories: { regeneracja: { name: 'Regeneracja', color: '#123456', archived: true } } })
    const settings = { ...DEFAULT_SETTINGS, categories: { ...DEFAULT_SETTINGS.categories, nauka: { ...DEFAULT_SETTINGS.categories.nauka!, variants: DEFAULT_SETTINGS.categories.nauka!.variants.map((v) => ({ ...v, archived: true })) } } }
    const variant = DEFAULT_SETTINGS.categories.nauka!.variants[0]!.id
    const past = pastBlocksOf([{ date: '2026-11-18', samples: [sample('Spacer', 'regeneracja', 20), sample('Dawne', 'nie-ma-takiej', 20), sample(null, 'nauka', 30, { variantId: variant }), sample('Kurs', 'nauka', 30, { variantId: variant })] }])
    expect(availableBlocks(past, { ...names, rd, settings }).map((s) => [s.title, s.variantId])).toEqual([['Kurs', null]])
  })

  it('wiersz: „Spacer · Regeneracja · 20 min”, podkategoria raz; długość wpisana albo przeciągnięta zostaje', () => {
    const [spacer] = availableBlocks(pastBlocksOf([{ date: '2026-11-18', samples: [sample('Spacer', 'regeneracja', 20)] }]), names)
    expect(suggestionText(spacer!)).toBe('Spacer · Regeneracja · 20 min')
    expect(suggestionText(spacer!, false)).toBe('Spacer · Regeneracja')
    const [analiza] = availableBlocks(pastBlocksOf([{ date: '2026-11-18', samples: [sample(null, 'analiza', 60)] }]), names)
    expect(suggestionText(analiza!)).toBe('Analiza · 1 h')
    const now = { categoryId: 'inne', variantId: null, durationMin: 60 }
    expect(suggestedPatch(spacer!, now, names.settings.categories)).toMatchObject({ name: 'Spacer', categoryId: 'regeneracja', durationMin: 20 })
    expect(suggestedPatch(spacer!, now, names.settings.categories, { yours: true })).not.toHaveProperty('durationMin')
    expect(suggestedPatch(spacer!, { ...now, durationMin: 75 }, names.settings.categories)).not.toHaveProperty('durationMin')
    // The length another suggestion gave is not yours: the next one taken sets its own.
    expect(suggestedPatch(spacer!, { ...now, durationMin: 15 }, names.settings.categories, { given: 15 })).toMatchObject({ durationMin: 20 })
    expect(suggestedPatch(spacer!, { ...now, durationMin: 15 }, names.settings.categories, { given: 15, yours: true })).not.toHaveProperty('durationMin')
  })
})

const task = (id: string, title: string, categoryId: string, estimateMin: number, createdAt = 1): RequestRecord => requestFrom({ id, kind: 'task', title, categoryId, estimateMin, createdAt })!

describe('sprawa bierze czas i podkategorię z podobnej (D1121)', () => {
  const open = new Set(['zakupy', 'analiza', 'inne'])
  const past = pastTasksOf([task('1', 'Kupić mleko', 'zakupy', 15, 1), task('2', 'Kupić baterie', 'zakupy', 15, 2), task('3', 'Raport kwartalny dla banku', 'analiza', 90, 3), task('4', 'Zwykła sprawa', 'inne', 30, 4), task('5', 'Kupić stare', 'gone', 40, 5)], open)

  it('z podobnego tytułu; odmiana słowa i niedokończone ostatnie słowo też pasują', () => {
    expect(similarTask('Kupić baterie', past)).toEqual({ categoryId: 'zakupy', estimateMin: 15 })
    expect(similarTask('Kupić baterii', past)).toEqual({ categoryId: 'zakupy', estimateMin: 15 })
    expect(similarTask('Kupić bat', past)).toEqual({ categoryId: 'zakupy', estimateMin: 15 })
    expect(similarTask('Raport dla banku', past)).toEqual({ categoryId: 'analiza', estimateMin: 90 })
  })

  it('niepodobny tytuł, sprawa z samymi domyślnymi i z usuniętą podkategorią – bez podpowiedzi', () => {
    expect(similarTask('Zadzwonić do mamy', past)).toBeNull()
    expect(similarTask('Zwykła sprawa', past)).toBeNull()
    expect(similarTask('Kupić stare', past)).toEqual({ categoryId: 'zakupy', estimateMin: 15 })
    expect(similarTask('', past)).toBeNull()
    expect(past.map((p) => p.title)).not.toContain('Kupić stare')
  })

  it('to, co wpiszesz sam, wygrywa; sama wartość domyślna nie jest podpowiedzią', () => {
    const like = { categoryId: 'zakupy', estimateMin: 15 }
    expect(offeredLike(like, { categoryId: null, estimateMin: null })).toEqual(like)
    expect(offeredLike(like, { categoryId: null, estimateMin: 45 })).toEqual({ categoryId: 'zakupy' })
    expect(offeredLike(like, { categoryId: 'analiza', estimateMin: null })).toEqual({ estimateMin: 15 })
    expect(offeredLike(like, { categoryId: 'analiza', estimateMin: 45 })).toBeNull()
    expect(offeredLike({ categoryId: 'inne', estimateMin: 15 }, { categoryId: null, estimateMin: 45 })).toBeNull()
  })

  it('przez proces i pasek: tylko pola właściwego rodzaju', () => {
    expect(likeFromArg(likeArg({ categoryId: 'zakupy', estimateMin: 15 }))).toEqual({ categoryId: 'zakupy', estimateMin: 15 })
    expect(likeFromArg(likeArg({ categoryId: 'zakupy' }))).toEqual({ categoryId: 'zakupy' })
    expect(likeFromArg('byle co')).toBeUndefined()
    expect(likeFrom({ categoryId: 5, estimateMin: '3' })).toBeUndefined()
  })
})
