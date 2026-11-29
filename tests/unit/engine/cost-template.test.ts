/**
 * D640 „Też w szablonie „X”” (T2970–T2978): the cost of a day's block written to the block of the template's version that makes its day – in place, from the
 * block's day (never before today), the days before it keep theirs (`costsFrom.steps`). No click changes a day before its `from`. One reader of the field for a
 * day – `templateCostsOn` in `templateDayBlocks` – and every way a version's block becomes a day's block goes through it: the day made (`createDay`),
 * „Zastosuj szablon” on a day gone by, „Skopiuj tydzień” (it copies the plans the days were made with).
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { createDay, dayPlan, templateBlockId, templateDayBlocks } from '@shared/engine/createDay'
import { copiedBlock } from '@shared/engine/planEdit'
import { blockCostFrom, templateWithCost, tileTemplateOf, type TemplateCostChange } from '@shared/engine/templateCost'
import { judgeApply, type ApplyDay } from '@shared/engine/templateApply'
import { copiesFor } from '@shared/engine/weekCopy'
import type { Costs } from '@shared/model/categories'
import { RULES_VERSION } from '@shared/model/events'
import { costsFromOf, planBlock, planBlockFrom, templateCostsOn, withOwnTemplateCosts, withTemplateVersion, type CostStep, type PlanBlock, type Template, type TemplateVersion } from '@shared/model/plan'
import type { SettingsChange } from '@shared/model/settings'

const holidays = (m: Parameters<typeof marketDay>[0], d: string) => marketDay(m, d)
const C = (head: number, emotions = 1, senses = 1, body = 0): Costs => ({ head, emotions, senses, body })
const S = (until: string, costs: Costs | null): CostStep => ({ until, costs })
const TODAY = '2026-11-18'

const block = (costs: Costs | null, o: Partial<PlanBlock> = {}): PlanBlock => planBlock({ id: 'b1', categoryId: 'analiza', startMin: 10 * 60, durationMin: 60, origin: 'template', costs, ...o })
const split = (costs: Costs | null, steps: CostStep[], o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block(costs, o), costsFrom: { steps, after: costs } })
const version = (from: string, blocks: PlanBlock[]): TemplateVersion => ({ from, blocks, budgetMin: null, maxMin: null })
const template = (...versions: TemplateVersion[]): Template => ({ id: 'zwykly', name: 'Dzień zwykły', dayType: 'zwykly', weekdays: [], archived: false, versions })
const changed = (r: TemplateCostChange | string): TemplateCostChange => {
  if (typeof r === 'string') throw new Error(r)
  return r
}
const b1Of = (r: TemplateCostChange | string | Template, from: string): PlanBlock => {
  const t = typeof r === 'object' && 'template' in r ? r.template : (r as Template)
  return t.versions.find((v) => v.from === from)!.blocks.find((b) => b.id === 'b1')!
}
/** The cost the block gives each of the days. */
const costsOn = (b: PlanBlock, ...days: string[]) => days.map((d) => templateCostsOn(b, d))

/** A version from 1.11 whose block costs 3·1·1·0 to 17.11 and 5·1·1·0 from 18.11 (D640). */
const once = template(version('2026-11-01', [split(C(5), [S(TODAY, C(3))])]))

describe('jedna funkcja kosztu bloku szablonu na dzień (`templateCostsOn`)', () => {
  it('dzień przed progiem – koszt progu, kilka progów – pierwszy, przed którym jest dzień, od ostatniego – `costs`; bez pola – `costs`', () => {
    expect(costsOn(b1Of(once, '2026-11-01'), '2026-11-17', TODAY, '2026-12-01')).toEqual([C(3), C(5), C(5)])
    const two = split(C(6), [S(TODAY, C(3)), S('2026-11-20', C(5))])
    expect(costsOn(two, '2026-11-17', TODAY, '2026-11-19', '2026-11-20')).toEqual([C(3), C(5), C(5), C(6)])
    expect(templateCostsOn(block(C(5)), '2026-11-02')).toEqual(C(5))
  })

  it('koszt zmieniony przez starszą wersję (bez pola) – progi bez mocy: `costs` każdego dnia', () => {
    expect(templateCostsOn({ ...b1Of(once, '2026-11-01'), costs: C(7) }, '2026-11-17')).toEqual(C(7))
  })

  it('`templateDayBlocks`: blok dnia ma koszt swojej daty i nigdy nie niesie pola `costsFrom`', () => {
    const v = once.versions[0]!
    const before = templateDayBlocks('zwykly', v, '2026-11-17', () => null)[0]!
    const after = templateDayBlocks('zwykly', v, TODAY, () => null)[0]!
    expect([before.costs, after.costs]).toEqual([C(3), C(5)])
    expect(before).not.toHaveProperty('costsFrom')
    expect(after).not.toHaveProperty('costsFrom')
  })

  it('`createDay` (migawka dnia): dzień przed progiem – dawny koszt, od progu – nowy', () => {
    const own = (date: string) => createDay({ date, changes: [] as SettingsChange[], templates: [once], lectures: [], series: [], dayFile: null, holidays, at: null }).blocks.find((b) => b.id === templateBlockId(date, 'zwykly', 'b1'))!
    expect(own('2026-11-17').costs).toEqual(C(3))
    expect(own('2026-11-19').costs).toEqual(C(5))
    expect(own('2026-11-17')).not.toHaveProperty('costsFrom')
  })

  it('„Zastosuj szablon” w dniu minionym (D546) – blok z kosztem tamtego dnia', () => {
    const other: Template = { ...once, id: 'trening', name: 'Trening', weekdays: [3] }
    const date = '2026-11-16'
    const snapshot = createDay({ date, changes: [], templates: [], lectures: [], series: [], dayFile: null, holidays, at: null })
    const day: ApplyDay = { date, plan: dayPlan(snapshot, null), snapshot, raw: null, begun: new Set() }
    const j = judgeApply(other, day)
    expect(j.missing.map((m) => m.block.costs)).toEqual([C(3)])
    expect(j.missing[0]!.block).not.toHaveProperty('costsFrom')
  })

  it('„Skopiuj tydzień” kopiuje plan dnia z jego kosztem (dzień przed progiem – dawny)', () => {
    const date = '2026-11-16'
    const snapshot = createDay({ date, changes: [], templates: [once], lectures: [], series: [], dayFile: null, holidays, at: null })
    const copies = copiesFor({ date, plan: dayPlan(snapshot, null), off: new Set() }, '2026-11-23')
    expect(copies.map((b) => b.costs)).toEqual([C(3)])
    expect(copies[0]).not.toHaveProperty('costsFrom')
  })

  it('plik dnia nie czyta pola (tylko blok wersji szablonu ma `costsFrom`)', () => {
    const raw = { id: 'x', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template', costs: C(5), costsFrom: { steps: [S(TODAY, C(3))], after: C(5) } }
    expect(planBlockFrom(raw)).not.toHaveProperty('costsFrom')
    expect(planBlockFrom(raw, 'template')!.costsFrom).toEqual({ steps: [S(TODAY, C(3))], after: C(5) })
  })

  it('uwaga 11: pole nieczytelne w całości (koszt ani null, ani poprawny; próg bez daty; progi nie po kolei) – brak, zostaje w pliku', () => {
    expect(costsFromOf({ steps: [S(TODAY, null)], after: C(5) }, 'analiza', null)).toEqual({ steps: [S(TODAY, null)], after: C(5) })
    expect(costsFromOf({ steps: [{ until: TODAY, costs: { head: 'dużo' } }], after: C(5) }, 'analiza', null)).toBeNull()
    expect(costsFromOf({ steps: [S(TODAY, C(3))], after: { head: 500, emotions: 0, senses: 0, body: 0 } }, 'analiza', null)).toBeNull()
    expect(costsFromOf({ steps: [{ costs: C(3) }], after: C(5) }, 'analiza', null)).toBeNull()
    expect(costsFromOf({ steps: [S('2026-11-20', C(3)), S(TODAY, C(4))], after: C(5) }, 'analiza', null)).toBeNull()
  })

  it('uwaga 5: zmiana kosztu inną drogą (strona „Szablony”, grupa) i kopia bloku (Ctrl) zdejmują progi', () => {
    const b = withOwnTemplateCosts(b1Of(once, '2026-11-01'), C(8))
    expect(b.costs).toEqual(C(8))
    expect(b).not.toHaveProperty('costsFrom')
    const copy = copiedBlock(b1Of(once, '2026-11-01'), 700, { id: 'c', origin: 'template' })
    expect(copy.costs).toEqual(C(5))
    expect(copy).not.toHaveProperty('costsFrom')
  })

  it('uwaga 3: kopia wersji od daty (edytor) nie niesie progów, które kończą się przed nią; te, które sięgają jej dni – zostają', () => {
    const t = template(version('2026-11-01', [split(C(5), [S(TODAY, C(3)), S('2026-11-25', C(4))])]))
    const copy = withTemplateVersion(t, '2026-11-19', {}).versions.find((v) => v.from === '2026-11-19')!.blocks[0]!
    expect(copy.costsFrom).toEqual({ steps: [S('2026-11-25', C(4))], after: C(5) })
    const later = withTemplateVersion(t, '2026-11-26', {}).versions.find((v) => v.from === '2026-11-26')!.blocks[0]!
    expect(later).not.toHaveProperty('costsFrom')
  })
})

describe('który blok szablonu (`tileTemplateOf`)', () => {
  const t = template(version('2026-11-01', [block(C(3)), planBlock({ id: 'ses', categoryId: 'sesja', startMin: 8 * 60, durationMin: 60, origin: 'template', session: { zone: 'pl', markets: [], days: ['yes', 'yes', 'yes', 'yes', 'yes', 'yes', 'yes'] } })]), version('2026-12-01', [block(C(4))]))
  const ofDay = (date: string, sourceId = 'b1') => ({ id: templateBlockId(date, 'zwykly', sourceId), origin: 'template' as const, sourceId })

  it('blok szablonu dnia albo kopii „Zastosuj” (id z szablonu) – szablon i wersja jego dnia; dzień w późniejszej wersji – ta wersja', () => {
    expect(tileTemplateOf([t], ofDay(TODAY), TODAY)).toMatchObject({ template: { id: 'zwykly' }, version: { from: '2026-11-01' }, block: { id: 'b1' } })
    expect(tileTemplateOf([t], ofDay('2026-12-02'), '2026-12-02')!.version.from).toBe('2026-12-01')
  })

  it('bez przycisku: własny, seria, sesja (wpis sesji), id innego dnia, archiwum, blok, którego wersja już nie ma, szablon nieznany', () => {
    expect(tileTemplateOf([t], { id: 'own', origin: 'user', sourceId: null }, TODAY)).toBeNull()
    expect(tileTemplateOf([t], { id: 's', origin: 'series', sourceId: 'root' }, TODAY)).toBeNull()
    expect(tileTemplateOf([t], ofDay(TODAY, 'ses'), TODAY)).toBeNull()
    expect(tileTemplateOf([t], { ...ofDay('2026-11-17'), sourceId: 'b1' }, TODAY)).toBeNull()
    expect(tileTemplateOf([{ ...t, archived: true }], ofDay(TODAY), TODAY)).toBeNull()
    expect(tileTemplateOf([t], ofDay(TODAY, 'gone'), TODAY)).toBeNull()
    expect(tileTemplateOf([], ofDay(TODAY), TODAY)).toBeNull()
    expect(tileTemplateOf([t], null, TODAY)).toBeNull()
  })
})

describe('zapis kosztu w wersji (`templateWithCost`, T2971)', () => {
  const at = (date: string, today = TODAY) => ({ date, blockId: 'b1', today })

  it('wersja zaczyna się dniem bloku – zapis w miejscu, jeden koszt na wszystkie jej dni; zmiana od tego dnia', () => {
    const r = changed(templateWithCost(template(version(TODAY, [block(C(3))])), at(TODAY), C(5)))
    expect(r.template.versions.map((v) => v.from)).toEqual([TODAY])
    expect(b1Of(r, TODAY).costs).toEqual(C(5))
    expect(b1Of(r, TODAY)).not.toHaveProperty('costsFrom')
    expect(r.from).toBe(TODAY)
  })

  it('wersja zaczęta wcześniej – w miejscu (bez nowej wersji), dni przed dniem bloku zostają z dawnym kosztem', () => {
    const r = changed(templateWithCost(template(version('2026-11-01', [block(C(3))])), at(TODAY), C(5)))
    expect(r.template.versions.map((v) => v.from)).toEqual(['2026-11-01'])
    expect(b1Of(r, '2026-11-01')).toMatchObject({ costs: C(5), costsFrom: { steps: [S(TODAY, C(3))], after: C(5) } })
    expect(templateDayBlocks('zwykly', r.template.versions[0]!, '2026-11-17', () => null)[0]!.costs).toEqual(C(3))
  })

  it('„Jak podkategoria” – null także w szablonie; dawny koszt null zostaje null dniom wcześniejszym', () => {
    expect(b1Of(templateWithCost(template(version('2026-11-01', [block(C(3))])), at(TODAY), null), '2026-11-01')).toMatchObject({ costs: null, costsFrom: { steps: [S(TODAY, C(3))], after: null } })
    expect(b1Of(templateWithCost(template(version('2026-11-01', [block(null)])), at(TODAY), C(5)), '2026-11-01')).toMatchObject({ costs: C(5), costsFrom: { steps: [S(TODAY, null)], after: C(5) } })
  })

  it('blok jutra – od jutra (dziś zostaje); blok dnia minionego nigdy przed dziś', () => {
    const t = template(version('2026-11-01', [block(C(3))]))
    const tomorrow = changed(templateWithCost(t, at('2026-11-19'), C(5)))
    expect(b1Of(tomorrow, '2026-11-01').costsFrom!.steps).toEqual([S('2026-11-19', C(3))])
    expect(tomorrow.from).toBe('2026-11-19')
    expect(b1Of(templateWithCost(t, at('2026-11-10'), C(5)), '2026-11-01').costsFrom!.steps).toEqual([S(TODAY, C(3))])
  })

  it('uwaga 1: drugie kliknięcie w późniejszym dniu – nowy próg; dni przed nim zostają, jakie były (także te od pierwszego)', () => {
    const first = changed(templateWithCost(template(version('2026-11-01', [block(C(3))])), at(TODAY), C(5)))
    // The same day: the same step, the cost changes.
    expect(b1Of(templateWithCost(first.template, at(TODAY), C(6)), '2026-11-01')).toMatchObject({ costs: C(6), costsFrom: { steps: [S(TODAY, C(3))], after: C(6) } })
    // Two days later: 18.–19.11 keep 5·1·1·0.
    const later = changed(templateWithCost(first.template, at('2026-11-20', '2026-11-20'), C(6)))
    const b = b1Of(later, '2026-11-01')
    expect(b.costsFrom).toEqual({ steps: [S(TODAY, C(3)), S('2026-11-20', C(5))], after: C(6) })
    expect(costsOn(b, '2026-11-17', TODAY, '2026-11-19', '2026-11-20')).toEqual([C(3), C(5), C(5), C(6)])
    expect(later.from).toBe('2026-11-20')
  })

  it('uwaga 1: koszt równy kosztowi dni przed – progi się scalają, nigdy cały blok od nowa', () => {
    const first = changed(templateWithCost(template(version('2026-11-01', [block(C(3))])), at(TODAY), C(5)))
    // Back to 3·1·1·0 the same day: as before the first click.
    const back = b1Of(templateWithCost(first.template, at(TODAY), C(3)), '2026-11-01')
    expect(back.costs).toEqual(C(3))
    expect(back).not.toHaveProperty('costsFrom')
    // Back to 3·1·1·0 two days later: 18.–19.11 stay 5·1·1·0 (the old rule gave them 3·1·1·0 again).
    const b = b1Of(templateWithCost(first.template, at('2026-11-20', '2026-11-20'), C(3)), '2026-11-01')
    expect(costsOn(b, '2026-11-17', TODAY, '2026-11-19', '2026-11-20')).toEqual([C(3), C(5), C(5), C(3)])
  })

  it('blok dnia wcześniejszego niż próg – nowy próg przed nim (dni przed nim bez zmian)', () => {
    const friday = changed(templateWithCost(template(version('2026-11-01', [block(C(3))])), at('2026-11-20'), C(5)))
    const b = b1Of(templateWithCost(friday.template, at(TODAY), C(5)), '2026-11-01')
    expect(b.costsFrom).toEqual({ steps: [S(TODAY, C(3))], after: C(5) })
    expect(costsOn(b, '2026-11-17', TODAY, '2026-11-20')).toEqual([C(3), C(5), C(5)])
  })

  it('uwaga 3: nic się nie zmienia dla dni wersji – ten sam szablon (przycisk wyłączony, bez zapisu): ten sam koszt, progi bez mocy albo kończące się przed wersją', () => {
    const t = template(version('2026-11-01', [block(C(3))]))
    expect(changed(templateWithCost(t, at(TODAY), C(3))).template).toBe(t)
    expect(changed(templateWithCost(once, at(TODAY), C(5))).template).toBe(once)
    const dead = template(version('2026-11-01', [{ ...block(C(7)), costsFrom: { steps: [S('2026-11-10', C(3))], after: C(5) } }]))
    expect(changed(templateWithCost(dead, at(TODAY), C(7))).template).toBe(dead)
    const ended = template(version(TODAY, [split(C(5), [S('2026-11-10', C(3))])]))
    expect(changed(templateWithCost(ended, at(TODAY), C(5))).template).toBe(ended)
  })

  it('progi bez mocy (starsza wersja zmieniła koszt) liczą się jak brak: nowy próg z obecnym kosztem jako dawnym', () => {
    const stale = template(version('2026-11-01', [{ ...block(C(7)), costsFrom: { steps: [S('2026-11-10', C(3))], after: C(5) } }]))
    expect(b1Of(templateWithCost(stale, at(TODAY), C(9)), '2026-11-01').costsFrom).toEqual({ steps: [S(TODAY, C(7))], after: C(9) })
  })

  it('wersje późniejsze (P2): blok z kosztem wersji dostaje nowy (bez progów), zmieniony ręcznie zostaje', () => {
    const t = template(version('2026-11-01', [block(C(3)), block(C(3), { id: 'b2' })]), version('2026-12-01', [block(C(3))]), version('2027-01-01', [block(C(8))]))
    const r = changed(templateWithCost(t, at(TODAY), C(5)))
    expect(b1Of(r, '2026-12-01').costs).toEqual(C(5))
    expect(b1Of(r, '2026-12-01')).not.toHaveProperty('costsFrom')
    expect(b1Of(r, '2027-01-01').costs).toEqual(C(8))
    expect(r.template.versions[0]!.blocks[1]!.costs).toEqual(C(3))
  })

  it('runda 3, uwaga 2: wersja późniejsza – zmieniają się tylko jej okresy z dawnym kosztem (dnia zmiany), ustawione ręcznie zostają', () => {
    // V1 – A; V2 from 25.11 – by hand X, with a step to 28.11 at A (its days copied from V1).
    const A = C(3)
    const X = C(8)
    const t = template(version('2026-11-01', [block(A)]), version('2026-11-25', [split(X, [S('2026-11-28', A)])]))
    const r = changed(templateWithCost(t, at(TODAY), C(5)))
    expect(b1Of(r, '2026-11-25')).toMatchObject({ costs: X, costsFrom: { steps: [S('2026-11-28', C(5))], after: X } })
    // The old cost is the block's on the day of the change (a step of the version clicked, not its own from the last one).
    const v1 = version('2026-11-01', [split(C(6), [S('2026-11-20', A)])])
    const r2 = changed(templateWithCost(template(v1, version('2026-11-25', [block(A)])), at(TODAY), C(5)))
    expect(b1Of(r2, '2026-11-25').costs).toEqual(C(5))
  })

  it('dzień przed pierwszą wersją (kopia „Zastosuj”) – pierwsza wersja, w miejscu, bez progów; zmiana od początku wersji (uwaga 9)', () => {
    const r = changed(templateWithCost(template(version('2026-12-01', [block(C(3))])), at(TODAY), C(5)))
    expect(b1Of(r, '2026-12-01').costs).toEqual(C(5))
    expect(b1Of(r, '2026-12-01')).not.toHaveProperty('costsFrom')
    expect(r.from).toBe('2026-12-01')
  })

  it('uwaga 8: wersja według dnia zmiany (dzień bloku, nigdy przed dziś) – blok dnia minionego idzie do wersji dzisiejszej', () => {
    const t = template(version('2026-11-01', [block(C(3))]), version(TODAY, [block(C(4))]))
    const r = changed(templateWithCost(t, at('2026-11-10'), C(6)))
    expect(b1Of(r, '2026-11-01').costs).toEqual(C(3))
    expect(b1Of(r, TODAY)).toMatchObject({ costs: C(6) })
    expect(r.from).toBe(TODAY)
  })

  it('blok zniknął z wersji albo szablon trafił do archiwum – powód zamiast zapisu', () => {
    expect(templateWithCost(template(version('2026-11-01', [])), at(TODAY), C(5))).toBe('w szablonie „Dzień zwykły” nie ma już tego bloku.')
    expect(templateWithCost({ ...template(version('2026-11-01', [block(C(3))])), archived: true }, at(TODAY), C(5))).toBe('szablon „Dzień zwykły” jest w archiwum.')
  })

  it('`blockCostFrom` – od początku wersji zawsze jeden koszt (także zdejmuje progi)', () => {
    const whole = blockCostFrom(split(C(5), [S(TODAY, C(3))]), '2026-11-01', '2026-11-01', C(6))
    expect(whole.costs).toEqual(C(6))
    expect(whole).not.toHaveProperty('costsFrom')
  })
})

describe('wersja reguł (T2978)', () => {
  it('koszt bloku szablonu od daty zmienia migawkę dnia przed datą – starsza wersja ustępuje prowadzenia', () => {
    expect(RULES_VERSION).toBeGreaterThanOrEqual(22)
  })
})
