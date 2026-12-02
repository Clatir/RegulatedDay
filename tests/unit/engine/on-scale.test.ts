/**
 * „Pokaż na skali” (1.46.0, D734 p. 1, D735 p. 3; T3560–): the target's row on top (an item of the list, a block of a day / template / series, a form not
 * saved), the count of the button „Zapisz N wydarzeń” and the plan of the one save – the others as the configurator writes them (T3536: an item without
 * costs of its own left at its base's number writes nothing), the target: an item – as the others, a block – its own costs (`'block'`) or its numbers
 * to its source (`'source'`, the source counted once), a form – nothing written (its numbers go back to the form, counted).
 */
import { describe, expect, it } from 'vitest'
import { wizardItems, wizardSourcesOf, type WizardItem } from '@shared/engine/costWizard'
import { onScaleCount, onScaleKey, onScalePlan, targetRow, type OnScaleTarget, type OnScaleValues } from '@shared/engine/onScale'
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

  it('formularz – jego nazwa i liczby; bez źródła – bez bazy', () => {
    expect(targetRow(form(), items)).toMatchObject({ name: 'Nowy blok', typicalMin: 45, current: c(3, 3, 3, 3), baseKey: 'c:inne' })
    const none = targetRow(form({ sourceKey: null, name: 'Nowa podkategoria' }), items)
    expect(none.baseKey).toBeUndefined()
    expect(items.some((i) => i.key === none.key)).toBe(false)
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
  it('blok „tylko ten blok”: cztery liczby – pule nieruszone z jego obecnych, w zakresie −100…100, całkowite', () => {
    const p = onScalePlan(block(), items, values({ head: 140.4, senses: -7.6 }), 'block')
    expect(p.block).toEqual(c(100, 3, -8, 0))
    expect(p.self).toEqual(c(100, 3, -8, 0))
    expect(p.selfChanged).toBe(true)
    expect(p.draft.values).toEqual({})
    expect(onScalePlan(block(), items, values({ head: 9 }), 'block').block).toBeNull()
  })

  it('blok „źródło”: liczby celu nad liczbami źródła z listy; bez własnego kosztu bloku', () => {
    const p = onScalePlan(block(), items, values({ head: 15 }, { 'c:analiza': { head: 2, senses: 8 }, 'c:inne': { body: 1 } }), 'source')
    expect(p.block).toBeNull()
    expect(p.draft.values).toEqual({ 'c:analiza': { head: 15, senses: 8 }, 'c:inne': { body: 1 } })
    expect(p.rows.filter((r) => r.writes).map((r) => r.key)).toEqual(['c:analiza', 'c:inne'])
  })

  it('pozycja: liczby celu to jej wiersz; formularz – nic nie pisze', () => {
    expect(onScalePlan({ kind: 'item', key: 'r:r1' }, items, values({ head: 5 }, { 'r:r1': { head: 50 } }), 'block').draft.values).toEqual({ 'r:r1': { head: 5 } })
    const f = onScalePlan(form(), items, values({ head: 5 }, { 'c:inne': { head: 7 } }), 'block')
    expect(f.block).toBeNull()
    expect(f.self).toEqual(c(5, 3, 3, 3))
    expect(f.draft.values).toEqual({ 'c:inne': { head: 7 } })
  })
})
