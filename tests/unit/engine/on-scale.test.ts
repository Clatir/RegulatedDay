/**
 * „Pokaż na skali” (1.46.0, D734 p. 1, D735 p. 3; T3560–): the target's row on top (an item of the list, a block of a day / template / series, a form not
 * saved), the count of the button „Zapisz N wydarzeń” and the plan of the one save – the others as the configurator writes them (T3536: an item without
 * costs of its own left at its base's number writes nothing), the target: an item – as the others, a block – its own costs (`'block'`) or its numbers
 * to its source (`'source'`, the source counted once), a form – nothing written (its numbers go back to the form, counted).
 */
import { describe, expect, it } from 'vitest'
import { wizardItems, wizardSourcesOf, type WizardItem } from '@shared/engine/costWizard'
import { excludedKeys, onScaleCount, onScaleKey, onScalePlan, targetRow, type OnScaleTarget, type OnScaleValues } from '@shared/engine/onScale'
import type { Costs } from '@shared/model/categories'
import { rdFrom } from '@shared/model/rd'
import type { Routine } from '@shared/model/routines'
import { settingsOn } from '@shared/model/settings'

const c = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })
const routine: Routine = { id: 'r1', name: 'Poranek', normal: [{ id: 's1', name: 'kawa', min: 10 }], worse: [], archived: false, costs: null }
const items: WizardItem[] = wizardItems(wizardSourcesOf(settingsOn([], '2026-12-02'), rdFrom(undefined), [routine]))
const item = (key: string): WizardItem => items.find((i) => i.key === key)!

const block = (o: Partial<Extract<OnScaleTarget, { kind: 'block' }>> = {}): OnScaleTarget => ({
  kind: 'block',
  where: 'day',
  ref: '2026-12-03',
  version: null,
  blockId: 'x',
  name: 'Analiza rynku',
  sourceKey: 'c:analiza',
  costs: c(9, 3, 3, 0),
  own: false,
  typicalMin: 90,
  ...o
})
const form = (o: Partial<Extract<OnScaleTarget, { kind: 'form' }>> = {}): OnScaleTarget => ({ kind: 'form', name: 'Nowy blok', costs: c(3, 3, 3, 3), sourceKey: 'c:inne', typicalMin: 45, ...o })
const values = (self: OnScaleValues['self'], others: OnScaleValues['others'] = {}): OnScaleValues => ({ self, others })

describe('wiersz celu (T3560)', () => {
  it('pozycja – ta z listy', () => {
    expect(targetRow({ kind: 'item', key: 'c:analiza' }, items)).toBe(item('c:analiza'))
  })

  it('blok – jego nazwa, typowa długość i obecne koszty; grupa jego źródła; klucz nigdy klucz pozycji listy', () => {
    const row = targetRow(block(), items)
    expect(row).toMatchObject({ name: 'Analiza rynku', typicalMin: 90, typicalDefault: false, current: c(9, 3, 3, 0), origin: 'unset', baseKey: 'c:analiza', kind: 'category', groupId: item('c:analiza').groupId, parentKey: null })
    expect(items.some((i) => i.key === row.key)).toBe(false)
    expect(row.key).toBe(onScaleKey(block()))
    // Its own costs – „ustawione ręcznie”.
    expect(targetRow(block({ own: true, costs: c(12, 3, 3, 0) }), items)).toMatchObject({ origin: 'manual', current: c(12, 3, 3, 0) })
    // Two blocks of different places – two keys.
    expect(onScaleKey(block({ where: 'template', ref: 't1', version: '2026-12-03' }))).not.toBe(onScaleKey(block()))
  })

  it('T3579 formularz: edytowana pozycja (`sourceKey`) – jej pochodzenie z listy, bez bazy (wiersz nie mówi „jak podkategoria”); nowa rzecz – „ręcznie”; nowy blok z bazą (`base`) – za nią', () => {
    expect(targetRow(form({ sourceKey: 'c:inne' }), items)).toMatchObject({ name: 'Nowy blok', typicalMin: 45, current: c(3, 3, 3, 3), origin: 'default' })
    expect(targetRow(form({ sourceKey: 'c:inne' }), items).baseKey).toBeUndefined()
    // A variant without its own cost edited by its form: the form gives it numbers of its own – never „jak podkategoria”.
    const v = targetRow(form({ sourceKey: 'v:sprawy/przy-komputerze', name: 'Opłaty' }), items)
    expect([item('v:sprawy/przy-komputerze').origin, v.origin, v.baseKey, v.kind]).toEqual(['unset', 'manual', undefined, 'variant'])
    const none = targetRow(form({ sourceKey: null, name: 'Nowa podkategoria' }), items)
    expect([none.origin, none.baseKey]).toEqual(['manual', undefined])
    expect(items.some((i) => i.key === none.key)).toBe(false)
    expect(targetRow(form({ sourceKey: null, base: 'c:analiza' }), items)).toMatchObject({ origin: 'unset', baseKey: 'c:analiza', kind: 'category' })
  })
})

describe('„Zapisz N wydarzeń” – ile zapis zmienia', () => {
  it('pozycja: ona, gdy jej liczby inne, plus każda inna ze zmianą; jej wiersz w `others` się nie liczy (liczby celu – `self`)', () => {
    const t: OnScaleTarget = { kind: 'item', key: 'c:analiza' }
    expect(onScaleCount(t, items, values({}))).toBe(0)
    expect(onScaleCount(t, items, values({ head: 9 }))).toBe(0)
    expect(onScaleCount(t, items, values({ head: 12 }))).toBe(1)
    expect(onScaleCount(t, items, values({ head: 12 }, { 'c:inne': { senses: 6 }, 'c:projekty': { head: 9 } }))).toBe(2)
    expect(onScaleCount(t, items, values({}, { 'c:analiza': { head: 30 } }))).toBe(0)
  })

  it('T3536: wariant bez własnego kosztu ustawiony na liczbę podkategorii – nic nie pisze; inna liczba – pisze', () => {
    const t: OnScaleTarget = { kind: 'item', key: 'c:inne' }
    expect(onScaleCount(t, items, values({}, { 'v:sprawy/przy-komputerze': { head: 3 } }))).toBe(0)
    expect(onScaleCount(t, items, values({}, { 'v:sprawy/przy-komputerze': { head: 5 } }))).toBe(1)
  })

  it('blok „tylko ten blok”: jego liczby inne niż teraz – jeden; te same – zero', () => {
    expect(onScaleCount(block(), items, values({ head: 9 }))).toBe(0)
    expect(onScaleCount(block(), items, values({ head: 15 }))).toBe(1)
    expect(onScaleCount(block(), items, values({ head: 15 }, { 'c:inne': { head: 1 } }), 'block')).toBe(2)
  })

  it('blok „źródło”: jego liczby idą do źródła – źródło liczone raz, także gdy zmienione też na liście', () => {
    expect(onScaleCount(block(), items, values({ head: 15 }), 'source')).toBe(1)
    expect(onScaleCount(block(), items, values({ head: 15 }, { 'c:analiza': { senses: 8 } }), 'source')).toBe(1)
    expect(onScaleCount(block(), items, values({ head: 15 }, { 'c:inne': { head: 1 } }), 'source')).toBe(2)
  })

  it('formularz: jego liczby inne – liczy się (wracają do formularza), plus inne', () => {
    expect(onScaleCount(form(), items, values({}))).toBe(0)
    expect(onScaleCount(form(), items, values({ body: 10 }))).toBe(1)
    expect(onScaleCount(form(), items, values({ body: 10 }, { 'c:analiza': { head: 1 } }))).toBe(2)
  })
})

describe('plan zapisu', () => {
  it('blok „tylko ten blok”: tylko ruszone pule (T3577 – reszta z kosztu bloku w turze zapisu), w zakresie −100…100, całkowite', () => {
    const p = onScalePlan(block(), items, values({ head: 140.4, senses: -7.6 }), 'block')
    expect(p.block).toEqual({ head: 100, senses: -8 })
    expect(p.self).toEqual(c(100, 3, -8, 0))
    expect(p.selfChanged).toBe(true)
    expect(p.draft.values).toEqual({})
    expect(onScalePlan(block(), items, values({ head: 9 }), 'block').block).toBeNull()
  })

  it('blok „źródło”: liczby celu w wierszu źródła; jego liczby z listy się nie liczą (źródło poza listą – T3575); bez własnego kosztu bloku', () => {
    const p = onScalePlan(block(), items, values({ head: 15 }, { 'c:analiza': { head: 2, senses: 8 }, 'c:inne': { body: 1 } }), 'source')
    expect(p.block).toBeNull()
    expect(p.draft.values).toEqual({ 'c:analiza': { head: 15 }, 'c:inne': { body: 1 } })
    expect(p.rows.filter((r) => r.writes).map((r) => r.key)).toEqual(['c:analiza', 'c:inne'])
  })

  it('T3578: liczba celu cofnięta na obecną – nic nie pisze, także do źródła (blok z własnym kosztem)', () => {
    const own = block({ own: true, costs: c(20, 3, 3, 0) })
    // The block's own 20 put back where it was: never the source's head 20.
    const p = onScalePlan(own, items, values({ head: 20, senses: 3 }), 'source')
    expect(p.draft.values).toEqual({})
    expect(p.selfChanged).toBe(false)
    expect(onScaleCount(own, items, values({ head: 20 }), 'source')).toBe(0)
    expect(onScalePlan(own, items, values({ head: 20, body: 4 }), 'block').block).toEqual({ body: 4 })
  })

  it('T3603: cel-pozycja – liczby `self` bez filtra T3578 (`summaryRows` odrzuca prawdziwy brak zmiany); wariant bez kosztu zostawiony na 3, gdy podkategoria idzie na 10 – pisze 3 (T3536)', () => {
    const t: OnScaleTarget = { kind: 'item', key: 'v:sprawy/przy-komputerze' }
    const p = onScalePlan(t, items, values({ head: 3 }, { 'c:sprawy': { head: 10 } }), 'block')
    expect(p.rows.filter((r) => r.writes).map((r) => [r.key, r.after.head])).toEqual([
      ['c:sprawy', 10],
      ['v:sprawy/przy-komputerze', 3]
    ])
    expect(onScaleCount(t, items, values({ head: 3 }, { 'c:sprawy': { head: 10 } }))).toBe(2)
    // Its number as now and the base unmoved – nothing (the configurator's rule).
    expect(onScaleCount(t, items, values({ head: 3 }))).toBe(0)
    expect(onScalePlan({ kind: 'item', key: 'c:analiza' }, items, values({ head: 9, senses: 5 }), 'block').rows.filter((r) => r.writes).map((r) => r.changed)).toEqual([['senses']])
  })

  it('pozycja: liczby celu to jej wiersz; formularz – nic nie pisze, a pozycja, którą edytuje, jest poza zapisem okna (T3575)', () => {
    expect(onScalePlan({ kind: 'item', key: 'r:r1' }, items, values({ head: 5 }, { 'r:r1': { head: 50 } }), 'block').draft.values).toEqual({ 'r:r1': { head: 5 } })
    const f = onScalePlan(form(), items, values({ head: 5 }, { 'c:analiza': { head: 7 }, 'c:inne': { head: 7 } }), 'block')
    expect(f.block).toBeNull()
    expect(f.self).toEqual(c(5, 3, 3, 3))
    expect(f.draft.values).toEqual({ 'c:analiza': { head: 7 } })
  })
})

describe('T3575: co okno pomija (lista i zapis) – `excludedKeys`', () => {
  const variantsOf = (cat: string) => items.filter((i) => i.parentKey === `c:${cat}`).map((i) => i.key)

  it('pozycja – ona; blok – jego źródło; formularz podkategorii – ona i jej warianty bez własnego kosztu (biorą jej liczby)', () => {
    expect([...excludedKeys({ kind: 'item', key: 'c:analiza' }, items)]).toEqual(['c:analiza'])
    expect([...excludedKeys(block(), items)]).toEqual(['c:analiza'])
    expect([...excludedKeys(form({ sourceKey: 'c:sprawy' }), items)].sort()).toEqual(['c:sprawy', 'v:sprawy/przy-komputerze'])
    // Variants of their own (regeneration's) do not follow it: they stay on the list.
    expect([...excludedKeys(form({ sourceKey: 'c:regeneracja' }), items)]).toEqual(['c:regeneracja'])
    expect([...excludedKeys(form({ sourceKey: null }), items)]).toEqual([])
  })

  it('T3604: formularz podkategorii – każda pozycja bez własnego kosztu, która za nią idzie: także rutyna bez kosztu za podkategorią rodzaju „rutyna”', () => {
    expect(item('r:r1')).toMatchObject({ origin: 'unset', baseKey: 'c:rutyny' })
    expect([...excludedKeys(form({ sourceKey: 'c:rutyny' }), items)].sort()).toEqual(['c:rutyny', 'r:r1'])
  })

  it('formularz wariantu (✎ i nowy – `variantsOf`) – wszystkie warianty jego podkategorii: zapis okna nie pisze ich listy od daty „Zmiana od”', () => {
    expect([...excludedKeys(form({ sourceKey: 'v:regeneracja/drzemka' }), items)].sort()).toEqual(variantsOf('regeneracja').sort())
    expect([...excludedKeys(form({ sourceKey: null, variantsOf: 'c:regeneracja' }), items)].sort()).toEqual(variantsOf('regeneracja').sort())
  })

  it('zapis pomija wykluczone także z `others` (wartości spoza listy)', () => {
    const f = form({ sourceKey: 'v:regeneracja/drzemka', name: 'Drzemka', costs: c(-3, -1, -2, -3) })
    const p = onScalePlan(f, items, values({ head: -5 }, { 'v:regeneracja/spacer': { head: -4 }, 'c:inne': { head: 1 } }), 'block')
    expect(p.draft.values).toEqual({ 'c:inne': { head: 1 } })
    expect(onScaleCount(f, items, values({}, { 'v:regeneracja/spacer': { head: -4 } }))).toBe(0)
  })
})

