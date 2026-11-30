/**
 * D649 „Zapisz na stałe w <źródło>” (T3020–T3027): the nearest source of a day's block's cost by the order of D512 (the template → the routine → the
 * variant → the subcategory; P1 – one button), the blocks without one (P2); and the length of a template's block from dates (`durationFrom` – the rule of
 * D640's cost): one reader for a day (`templateDurationOn` in `templateDayBlocks`), every way a version's block becomes a day's through it, the write in
 * place (`templateWithDuration`), the file (`templateJson`: a split left dead never written, one this version cannot read kept, a live one untouched).
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { costSourceOf, sourceCosts, sourceLabel } from '@shared/engine/costSource'
import { createDay, dayPlan, templateBlockId, templateDayBlocks } from '@shared/engine/createDay'
import { copiedBlock } from '@shared/engine/planEdit'
import { wakeFrameOf } from '@shared/engine/saveAs'
import { judgeApply, type ApplyDay } from '@shared/engine/templateApply'
import { templateWithDuration, type TemplateCostChange } from '@shared/engine/templateCost'
import { copiesFor } from '@shared/engine/weekCopy'
import type { Costs } from '@shared/model/categories'
import { templateJson } from '@shared/model/defaults'
import type { DaySnapshot } from '@shared/model/events'
import { durationFromOf, planBlock, planBlockFrom, templateDurationOn, templateFrom, withOwnTemplateDuration, withTemplateVersion, type DurationStep, type PlanBlock, type Template, type TemplateVersion } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import type { Routine } from '@shared/model/routines'
import { settingsOn } from '@shared/model/settings'

const holidays = (m: Parameters<typeof marketDay>[0], d: string) => marketDay(m, d)
const C = (head: number, emotions = 1, senses = 1, body = 0): Costs => ({ head, emotions, senses, body })
const TODAY = '2026-11-18'
const S = (until: string, durationMin: number): DurationStep => ({ until, durationMin })
const block = (o: Partial<PlanBlock> = {}): PlanBlock => planBlock({ id: 'b1', categoryId: 'analiza', startMin: 10 * 60, durationMin: 60, origin: 'template', ...o })
const lengths = (durationMin: number, steps: DurationStep[], o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ durationMin, ...o }), durationFrom: { steps, after: durationMin } })
const version = (from: string, blocks: PlanBlock[]): TemplateVersion => ({ from, blocks, budgetMin: null, maxMin: null })
const template = (...versions: TemplateVersion[]): Template => ({ id: 'zwykly', name: 'Dzień zwykły', dayType: 'zwykly', weekdays: [], archived: false, versions })
const changed = (r: TemplateCostChange | string): TemplateCostChange => {
  if (typeof r === 'string') throw new Error(r)
  return r
}
const b1Of = (t: Template, from: string) => t.versions.find((v) => v.from === from)!.blocks.find((b) => b.id === 'b1')!

describe('najbliższe źródło kosztu bloku (`costSourceOf`, T3020, T3021)', () => {
  const rd = rdFrom({})
  const categories = settingsOn(rd.settings, TODAY).categories
  const routine: Routine = { id: 'r1', name: 'Poranek', normal: [], worse: [], archived: false, costs: C(4) }
  const tpl = template(version('2026-11-01', [block()]))
  const o = { templates: [tpl], routines: [routine], categories, rd }
  const day = (more: Partial<PlanBlock>) => ({ ...planBlock({ id: 'x', categoryId: 'analiza', startMin: 600, durationMin: 60 }), ...more })

  it('szablon → rutyna → wariant → podkategoria (kolejność D512, jeden przycisk)', () => {
    expect(costSourceOf({ id: templateBlockId(TODAY, 'zwykly', 'b1'), origin: 'template', sourceId: 'b1', categoryId: 'analiza', variantId: null, routine: null }, TODAY, o)).toMatchObject({ kind: 'template', name: 'Dzień zwykły' })
    expect(costSourceOf(day({ categoryId: 'rutyny', routine: 'r1' }), TODAY, o)).toMatchObject({ kind: 'routine', name: 'Poranek' })
    const v = categories.regeneracja!.variants[0]!
    expect(costSourceOf(day({ categoryId: 'regeneracja', variantId: v.id }), TODAY, o)).toMatchObject({ kind: 'variant', name: v.name, variantId: v.id })
    expect(costSourceOf(day({}), TODAY, o)).toMatchObject({ kind: 'category', categoryId: 'analiza' })
  })

  it('blok szablonu, którego szablonu nie ma (archiwum) – następne źródło; rutyna w archiwum albo kategoria nie rodzaju „rutyna” – wariant / podkategoria', () => {
    const b = { id: templateBlockId(TODAY, 'zwykly', 'b1'), origin: 'template' as const, sourceId: 'b1', categoryId: 'analiza', variantId: null, routine: null }
    expect(costSourceOf(b, TODAY, { ...o, templates: [{ ...tpl, archived: true }] })).toMatchObject({ kind: 'category' })
    expect(costSourceOf(day({ categoryId: 'rutyny', routine: 'r1' }), TODAY, { ...o, routines: [{ ...routine, archived: true, costs: null }] })).toMatchObject({ kind: 'category', categoryId: 'rutyny' })
    expect(costSourceOf(day({ routine: 'r1' }), TODAY, o)).toMatchObject({ kind: 'category', categoryId: 'analiza' })
  })

  it('bez przycisku: wystąpienie serii, bufor dekompresji, podkategoria w archiwum albo nieznana; warstwa (sesja, wykład) – jej podkategoria (P2)', () => {
    expect(costSourceOf(day({ origin: 'series', sourceId: 's' }), TODAY, o)).toBeNull()
    expect(costSourceOf(day({ origin: 'decompress' }), TODAY, o)).toBeNull()
    expect(costSourceOf(day({ categoryId: 'nie-ma' }), TODAY, o)).toBeNull()
    expect(costSourceOf(day({}), TODAY, { ...o, rd: { categories: { ...rd.categories, analiza: { ...rd.categories.analiza!, archived: true } } } })).toBeNull()
    expect(costSourceOf(day({ origin: 'lecture', sourceId: 'w' }), TODAY, o)).toMatchObject({ kind: 'category' })
    expect(costSourceOf(null, TODAY, o)).toBeNull()
  })

  it('co źródło daje blokowi bez własnego kosztu (`sourceCosts`) i słowa przycisku (T3022)', () => {
    expect(sourceCosts({ kind: 'routine', name: 'Poranek', routine, categoryId: 'rutyny', variantId: null }, categories)).toEqual(C(4))
    expect(sourceCosts({ kind: 'routine', name: 'Poranek', routine: { ...routine, costs: null }, categoryId: 'rutyny', variantId: null }, categories)).toEqual(categories.rutyny!.costs)
    expect(sourceCosts({ kind: 'category', name: 'Analiza', categoryId: 'analiza' }, categories)).toEqual(categories.analiza!.costs)
    expect(sourceLabel('template', 'X')).toBe('Zapisz na stałe w szablonie „X”')
    expect(sourceLabel('routine', 'X')).toBe('Zapisz na stałe w rutynie „X”')
    expect(sourceLabel('variant', 'X')).toBe('Zapisz na stałe w wariancie „X”')
    expect(sourceLabel('category', 'X')).toBe('Zapisz na stałe w podkategorii „X”')
  })
})

/** A version from 1.11 whose block lasts 45 min to 17.11 and 60 min from 18.11 (D649). */
const once = template(version('2026-11-01', [lengths(60, [S(TODAY, 45)])]))

describe('długość bloku szablonu od daty (`durationFrom`, T3024)', () => {
  it('jedna funkcja dnia: przed progiem – długość progu, od niego – `durationMin`; zmieniona inną drogą (strażnik `after`) – bez mocy', () => {
    const b = b1Of(once, '2026-11-01')
    expect([templateDurationOn(b, '2026-11-17'), templateDurationOn(b, TODAY)]).toEqual([45, 60])
    expect(templateDurationOn({ ...b, durationMin: 90 }, '2026-11-17')).toBe(90)
  })

  it('`templateDayBlocks`, `createDay`, „Zastosuj” w dniu minionym, kopia tygodnia – długość dnia, nigdy pole `durationFrom`', () => {
    const v = once.versions[0]!
    const day = templateDayBlocks('zwykly', v, '2026-11-17', () => null)[0]!
    expect(day.durationMin).toBe(45)
    expect(day).not.toHaveProperty('durationFrom')
    const made = (date: string) => createDay({ date, changes: [], templates: [once], lectures: [], series: [], dayFile: null, holidays, at: null })
    expect(made('2026-11-17').blocks.find((b) => b.sourceId === 'b1')!.durationMin).toBe(45)
    expect(made('2026-11-19').blocks.find((b) => b.sourceId === 'b1')!.durationMin).toBe(60)
    const date = '2026-11-16'
    const empty = createDay({ date, changes: [], templates: [], lectures: [], series: [], dayFile: null, holidays, at: null })
    const apply: ApplyDay = { date, plan: dayPlan(empty, null), snapshot: empty, raw: null, begun: new Set() }
    expect(judgeApply({ ...once, id: 'inny', weekdays: [3] }, apply).missing.map((m) => m.block.durationMin)).toEqual([45])
    const src = made(date)
    expect(copiesFor({ date, plan: dayPlan(src, null), off: new Set() }, '2026-11-23').map((b) => b.durationMin)).toEqual([45])
  })

  it('zapis w miejscu (`templateWithDuration`): wersja zaczęta wcześniej – próg dni przed; drugi klik później – nowy próg; od początku wersji – jedna długość', () => {
    const t = template(version('2026-11-01', [block()]))
    const first = changed(templateWithDuration(t, { date: TODAY, blockId: 'b1', today: TODAY }, 45))
    expect(b1Of(first.template, '2026-11-01')).toMatchObject({ durationMin: 45, durationFrom: { steps: [S(TODAY, 60)], after: 45 } })
    const later = changed(templateWithDuration(first.template, { date: '2026-11-20', blockId: 'b1', today: '2026-11-20' }, 30))
    expect(b1Of(later.template, '2026-11-01').durationFrom).toEqual({ steps: [S(TODAY, 60), S('2026-11-20', 45)], after: 30 })
    const whole = changed(templateWithDuration(template(version(TODAY, [block()])), { date: TODAY, blockId: 'b1', today: TODAY }, 45))
    expect(b1Of(whole.template, TODAY)).not.toHaveProperty('durationFrom')
    expect(changed(templateWithDuration(t, { date: TODAY, blockId: 'b1', today: TODAY }, 60)).template).toBe(t)
  })

  it('wersja późniejsza – jej okresy z dawną długością (dnia zmiany) dostają nową, ustawione ręcznie zostają', () => {
    const t = template(version('2026-11-01', [block()]), version('2026-11-25', [lengths(90, [S('2026-11-28', 60)])]))
    expect(b1Of(changed(templateWithDuration(t, { date: TODAY, blockId: 'b1', today: TODAY }, 45)).template, '2026-11-25')).toMatchObject({ durationMin: 90, durationFrom: { steps: [S('2026-11-28', 45)], after: 90 } })
  })

  it('odczyt: tylko blok wersji szablonu, pole nieczytelne w całości – brak (zostaje w pliku)', () => {
    const raw = { id: 'x', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template', durationFrom: { steps: [S(TODAY, 45)], after: 60 } }
    expect(planBlockFrom(raw)).not.toHaveProperty('durationFrom')
    expect(planBlockFrom(raw, 'template')!.durationFrom).toEqual({ steps: [S(TODAY, 45)], after: 60 })
    expect(durationFromOf({ steps: [{ until: TODAY, durationMin: 0 }], after: 60 })).toBeNull()
    expect(durationFromOf({ steps: [S('2026-11-20', 45), S(TODAY, 30)], after: 60 })).toBeNull()
    expect(durationFromOf({ steps: [S(TODAY, 45)] })).toBeNull()
  })

  it('kopia bloku (Ctrl) i zmiana długości w samym szablonie zdejmują progi; kopia wersji od daty – bez progów, które kończą się przed nią', () => {
    expect(copiedBlock(b1Of(once, '2026-11-01'), 700, { id: 'c', origin: 'template' })).not.toHaveProperty('durationFrom')
    expect(withOwnTemplateDuration(b1Of(once, '2026-11-01'), 30)).not.toHaveProperty('durationFrom')
    const t = template(version('2026-11-01', [lengths(60, [S(TODAY, 45), S('2026-11-25', 30)])]))
    expect(withTemplateVersion(t, '2026-11-19', {}).versions.find((v) => v.from === '2026-11-19')!.blocks[0]!.durationFrom).toEqual({ steps: [S('2026-11-25', 30)], after: 60 })
  })

  it('„Zapisz jako szablon” (`wakeFrameOf`): blok migawki porównany z blokiem wersji o koszcie i długości tamtego dnia', () => {
    const DATE = '2026-11-24'
    const made = template(version('2026-11-01', [{ ...lengths(60, [S('2026-12-01', 45)], { startMin: 9 * 60 }), costs: C(5), costsFrom: { steps: [{ until: '2026-12-01', costs: C(3) }], after: C(5) } }]))
    const id = templateBlockId(DATE, 'zwykly', 'b1')
    // The snapshot holds the version's 09:00 at 09:30 – pushed by an occurrence of a series; the day had 45 min and 3·1·1·0 then.
    const snapshot = {
      wakeMin: 6 * 60,
      templateWakeMin: 6 * 60,
      templateId: 'zwykly',
      templateFrom: '2026-11-01',
      holidays: [],
      blocks: [{ ...block({ id, startMin: 9 * 60 + 30, durationMin: 45, sourceId: 'b1', costs: C(3) }) }, planBlock({ id: 's', categoryId: 'inne', startMin: 9 * 60, durationMin: 30, origin: 'series', sourceId: 'root' })],
      settings: { sessions: [] }
    } as unknown as DaySnapshot
    expect(wakeFrameOf(snapshot, null, DATE, [made]).asMade.get(id)).toBe(9 * 60)
  })
})

describe('plik szablonu (`templateJson`, T3025)', () => {
  const raw = (b: Record<string, unknown>) => ({ schema: 1, id: 't', name: 'T', dayType: 'zwykly', weekdays: [], archived: false, versions: { '2026-01-01': { budgetMin: null, maxMin: null, blocks: [{ id: 'a', categoryId: 'inne', startMin: 540, durationMin: 60, fixed: false, origin: 'template', ...b }] } } })
  const blockOf = (r: unknown, from = '2026-01-01') => (r as { versions: Record<string, { blocks: Array<Record<string, unknown>> }> }).versions[from]!.blocks[0]!

  it('`durationFrom` w obie strony bez zmian; martwy podział (koszt albo długość zmienione inną drogą) przy zapisie znika', () => {
    const r = raw({ durationFrom: { steps: [S(TODAY, 45)], after: 60 } })
    const t = templateFrom(r)!
    expect(blockOf(templateJson(t, r)).durationFrom).toEqual({ steps: [S(TODAY, 45)], after: 60 })
    const v = t.versions[0]!
    const dead = { ...t, versions: [{ ...v, blocks: [{ ...v.blocks[0]!, durationMin: 90, costs: C(7), costsFrom: { steps: [{ until: TODAY, costs: C(3) }], after: C(5) } }] }] }
    const out = blockOf(templateJson(dead, r))
    expect(out).not.toHaveProperty('durationFrom')
    expect(out).not.toHaveProperty('costsFrom')
    expect(out.durationMin).toBe(90)
  })

  it('starszy kształt pliku (pole, którego ta wersja nie czyta) – zostaje, jaki był; żywy podział wersji, której model nie zmienił – nietknięty', () => {
    const old = raw({ costs: C(5), costsFrom: { from: TODAY, before: C(3), after: C(5) }, durationFrom: { from: TODAY, before: 45 } })
    const t = templateFrom(old)!
    expect(t.versions[0]!.blocks[0]).not.toHaveProperty('costsFrom')
    expect(t.versions[0]!.blocks[0]).not.toHaveProperty('durationFrom')
    const out = blockOf(templateJson(t, old))
    expect(out.costsFrom).toEqual({ from: TODAY, before: C(3), after: C(5) })
    expect(out.durationFrom).toEqual({ from: TODAY, before: 45 })
    // Two versions: a change of the second leaves the first's live split as it was.
    const live = { budgetMin: null, maxMin: null, blocks: [{ id: 'a', categoryId: 'inne', startMin: 540, durationMin: 60, fixed: false, origin: 'template', durationFrom: { steps: [S(TODAY, 45)], after: 60 } }] }
    const two = { ...raw({}), versions: { '2026-01-01': live, '2026-12-01': { budgetMin: null, maxMin: null, blocks: [{ id: 'b', categoryId: 'inne', startMin: 600, durationMin: 30, fixed: false, origin: 'template' }] } } }
    const tt = templateFrom(two)!
    const next = { ...tt, versions: tt.versions.map((x) => (x.from === '2026-12-01' ? { ...x, blocks: x.blocks.map((b) => ({ ...b, durationMin: 45 })) } : x)) }
    expect(blockOf(templateJson(next, two)).durationFrom).toEqual({ steps: [S(TODAY, 45)], after: 60 })
  })
})

describe('D649 przegląd 1, uwaga 3: rutyna albo wariant w archiwum (T3021)', () => {
  const rd = rdFrom({})
  const categories = settingsOn(rd.settings, TODAY).categories
  const day = (more: Partial<PlanBlock>) => ({ ...planBlock({ id: 'x', categoryId: 'analiza', startMin: 600, durationMin: 60 }), ...more })

  it('rutyna w archiwum, która dalej daje koszt – bez przycisku (nigdy źródło, którego blok nie używa); bez własnego kosztu – następne źródło', () => {
    const archived: Routine = { id: 'r1', name: 'Poranek', normal: [], worse: [], archived: true, costs: C(4) }
    const o = { templates: [], routines: [archived], categories, rd }
    expect(costSourceOf(day({ categoryId: 'rutyny', routine: 'r1' }), TODAY, o)).toBeNull()
    expect(costSourceOf(day({ categoryId: 'rutyny', routine: 'r1' }), TODAY, { ...o, routines: [{ ...archived, costs: null }] })).toMatchObject({ kind: 'category', categoryId: 'rutyny' })
  })

  it('wariant w archiwum z własnym kosztem – bez przycisku; bez własnego kosztu – podkategoria', () => {
    const v = categories.regeneracja!.variants[0]!
    const withVariant = (variant: object) => ({ ...categories, regeneracja: { ...categories.regeneracja!, variants: [{ ...v, ...variant }] } })
    const o = { templates: [], routines: [], rd }
    expect(costSourceOf(day({ categoryId: 'regeneracja', variantId: v.id }), TODAY, { ...o, categories: withVariant({ archived: true, costs: C(2) }) })).toBeNull()
    expect(costSourceOf(day({ categoryId: 'regeneracja', variantId: v.id }), TODAY, { ...o, categories: withVariant({ archived: true, costs: undefined }) })).toMatchObject({ kind: 'category', categoryId: 'regeneracja' })
  })
})
