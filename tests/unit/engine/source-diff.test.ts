/**
 * D656 – the mark of a tile whose cost (a template's block: also its length) differs from its source (`sourceDiff`, T3080, T3081), its words (T3084)
 * and the day's index of the templates (T3082); D657 – what „Zapisz koszty na stałe w źródłach” writes for a selection (`planSourceSaves`, T3087–T3090).
 */
import { describe, expect, it } from 'vitest'
import { planSourceSaves, sourceDiff, sourceDiffText, sourceReaches, templateIndexOn, type SourceBlock, type SourceSavesFrom } from '@shared/engine/costSource'
import { templateBlockId } from '@shared/engine/createDay'
import type { TileCost } from '@shared/model/blockCosts'
import type { Costs } from '@shared/model/categories'
import { planBlock, type CostStep, type PlanBlock, type Template, type TemplateVersion } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import type { Routine } from '@shared/model/routines'
import { settingsOn, type SettingsChange } from '@shared/model/settings'

const C = (head: number, emotions = 1, senses = 1, body = 0): Costs => ({ head, emotions, senses, body })
const TODAY = '2026-11-18'
const rd = rdFrom({})
const categories = settingsOn(rd.settings, TODAY).categories
const base = categories.analiza!.costs
const routine: Routine = { id: 'r1', name: 'Poranek', normal: [], worse: [], archived: false, costs: C(4) }
const tplBlock = (o: Partial<PlanBlock> = {}): PlanBlock => planBlock({ id: 'b1', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template', ...o })
const version = (from: string, blocks: PlanBlock[]): TemplateVersion => ({ from, blocks, budgetMin: null, maxMin: null })
const template = (blocks: PlanBlock[], o: Partial<Template> = {}): Template => ({ id: 'zwykly', name: 'Dzień zwykły', dayType: 'zwykly', weekdays: [], archived: false, versions: [version('2026-11-01', blocks)], ...o })
const lookup = (templates: Template[] = [template([tplBlock({ costs: C(2) })])]) => ({ templates, routines: [routine], categories, rd })
/** A day's block of the template `zwykly` (its block `b1`). */
const ofTemplate = (date = TODAY, o: Partial<PlanBlock> = {}) => ({ ...planBlock({ id: templateBlockId(date, 'zwykly', 'b1'), categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template', sourceId: 'b1' }), ...o })
/** The block of the template as its day got it (its snapshot): the template's cost and length then. */
const madeAs = (costs: Costs | null, date = TODAY, durationMin = 60) => ({ ...ofTemplate(date), made: { costs, durationMin } })
const own = (o: Partial<PlanBlock> = {}) => ({ ...planBlock({ id: 'x', categoryId: 'analiza', startMin: 600, durationMin: 60 }), ...o })
const tile = (costs: Costs | null, o: Partial<TileCost> = {}): TileCost => ({ costs: costs ?? base, base, own: costs != null, edit: true, ...o })

describe('znak „zmieniony” kafelka (`sourceDiff`, D656, T3080)', () => {
  it('podkategoria: własny koszt inny niż jej – znak z kosztem źródła; równy albo bez własnego – brak', () => {
    expect(sourceDiff(own(), tile(C(5)), TODAY, lookup())).toMatchObject({ source: { kind: 'category' }, cost: base })
    expect(sourceDiff(own(), tile(base), TODAY, lookup())).toBeNull()
    expect(sourceDiff(own(), tile(null), TODAY, lookup())).toBeNull()
    // Without an own cost a subcategory's block counts its source's (`base`) – never a mark, whatever the tile says (an older view).
    expect(sourceDiff(own(), { costs: C(5), base, own: false, edit: true }, TODAY, lookup())).toBeNull()
  })

  it('szablon: porównanie z kosztem bloku szablonu tego dnia; szablon bez kosztu – z podstawą; dzień bez własnego, a szablon z kosztem – znak', () => {
    expect(sourceDiff(ofTemplate(), tile(C(2)), TODAY, lookup())).toBeNull()
    expect(sourceDiff(ofTemplate(), tile(C(5)), TODAY, lookup())).toMatchObject({ source: { kind: 'template' }, cost: C(2) })
    expect(sourceDiff(ofTemplate(), tile(null), TODAY, lookup())).toMatchObject({ cost: C(2) })
    const plain = lookup([template([tplBlock()])])
    expect(sourceDiff(ofTemplate(), tile(base), TODAY, plain)).toBeNull()
    expect(sourceDiff(ofTemplate(), tile(C(5)), TODAY, plain)).toMatchObject({ cost: base })
    // A step of the template's cost (D640): the day before it reads the step's cost.
    const stepped = lookup([template([{ ...tplBlock({ costs: C(2) }), costsFrom: { steps: [{ until: TODAY, costs: C(4) } as CostStep], after: C(2) } }])])
    expect(sourceDiff(ofTemplate('2026-11-17'), tile(C(4)), '2026-11-17', stepped)).toBeNull()
  })

  it('długość tylko szablonu: inna niż szablonu tego dnia – znak; ustawiona przez wariant – nigdy; bez długości planu – nic', () => {
    expect(sourceDiff({ ...ofTemplate(), durationMin: 45 }, tile(C(2)), TODAY, lookup())).toMatchObject({ durationMin: 60 })
    expect(sourceDiff({ ...ofTemplate(), durationMin: 45, byVariant: true }, tile(C(2)), TODAY, lookup())).toBeNull()
    expect(sourceDiff({ ...ofTemplate(), durationMin: 60 }, tile(C(2)), TODAY, lookup())).toBeNull()
    expect(sourceDiff({ ...own(), durationMin: 45 }, tile(base), TODAY, lookup())).toBeNull()
  })

  it('bez znaku: kafelek, którego kosztu nie zmienisz (`edit`), seria, bufor, podkategoria w archiwum', () => {
    expect(sourceDiff(own(), tile(C(5), { edit: false }), TODAY, lookup())).toBeNull()
    expect(sourceDiff(own({ origin: 'series', sourceId: 's' }), tile(C(5)), TODAY, lookup())).toBeNull()
    expect(sourceDiff(own({ origin: 'decompress' }), tile(C(5)), TODAY, lookup())).toBeNull()
    const archived = { ...lookup(), rd: { categories: { ...rd.categories, analiza: { ...rd.categories.analiza!, archived: true } } } }
    expect(sourceDiff(own(), tile(C(5)), TODAY, archived)).toBeNull()
    expect(sourceDiff(null, tile(C(5)), TODAY, lookup())).toBeNull()
  })

  it('indeks szablonów dnia daje to samo źródło co wyszukiwanie po szablonach (T3082); szablon w archiwum i wpis sesji – poza nim', () => {
    const o = lookup()
    const index = templateIndexOn(o.templates, TODAY)
    expect(index.get(ofTemplate().id)?.block.id).toBe('b1')
    expect(sourceDiff(ofTemplate(), tile(C(5)), TODAY, { ...o, index })).toEqual(sourceDiff(ofTemplate(), tile(C(5)), TODAY, o))
    expect(templateIndexOn([template([tplBlock()], { archived: true })], TODAY).size).toBe(0)
    expect(templateIndexOn([template([tplBlock({ session: { zone: 'America/New_York', markets: [], days: [] } as unknown as PlanBlock['session'], startMin: 900 })])], TODAY).size).toBe(0)
    // A day's block with no block of the index (a copy, a template archived): the next source.
    expect(sourceDiff(ofTemplate(), tile(C(5)), TODAY, { ...o, index: new Map() })).toMatchObject({ source: { kind: 'category' } })
  })

  it('przegląd 1, uwaga 1: szablon zmieniony po utworzeniu dnia – znak zostaje (koszt różni się od źródła), ale słowa mówią prawdę', () => {
    const later = sourceDiff(madeAs(C(3)), tile(C(3)), TODAY, { ...lookup(), today: TODAY })!
    expect(later).toMatchObject({ cost: C(2), costLater: true })
    expect(sourceDiffText(later)).toBe('Zmieniony – koszt w szablonie „Dzień zwykły” zmieniony po utworzeniu dnia (teraz 2 · 1 · 1 · 0)')
    const length = sourceDiff({ ...madeAs(C(2), TODAY, 45), durationMin: 45 }, tile(C(2)), TODAY, lookup())!
    expect(sourceDiffText(length)).toBe('Zmieniony – długość w szablonie „Dzień zwykły” zmieniona po utworzeniu dnia (teraz 1 h)')
    // Changed in the day: the words of a change.
    expect(sourceDiffText(sourceDiff(madeAs(C(3)), tile(C(5)), TODAY, lookup())!)).toBe('Zmieniony – koszt inny niż w szablonie „Dzień zwykły” (2 · 1 · 1 · 0)')
  })

  it('przegląd 1, uwaga 5: dzień przyszły ma to, co dał mu szablon (widok sprzed zmiany szablonu) – bez znaku; zmieniony w dniu – znak', () => {
    const day = '2026-11-20'
    const o = { ...lookup(), today: TODAY }
    expect(sourceDiff(madeAs(C(3), day), tile(C(3)), day, o)).toBeNull()
    expect(sourceDiff({ ...madeAs(C(2), day, 45), durationMin: 45 }, tile(C(2)), day, o)).toBeNull()
    expect(sourceDiff(madeAs(C(3), day), tile(C(5)), day, o)).toMatchObject({ cost: C(2) })
    // Today the snapshot stays: the template changed since – the mark.
    expect(sourceDiff(madeAs(C(3)), tile(C(3)), TODAY, o)).toMatchObject({ costLater: true })
  })

  it('słowa znaku (T3084): koszt, długość, oba', () => {
    expect(sourceDiffText(sourceDiff(own(), tile(C(5)), TODAY, lookup())!)).toBe(`Zmieniony – koszt inny niż w podkategorii „Analiza” (${base.head} · ${base.emotions} · ${base.senses} · ${base.body})`)
    expect(sourceDiffText(sourceDiff({ ...ofTemplate(), durationMin: 45 }, tile(C(2)), TODAY, lookup())!)).toBe('Zmieniony – długość inna niż w szablonie „Dzień zwykły” (1 h)')
    expect(sourceDiffText(sourceDiff({ ...ofTemplate(), durationMin: 90 }, tile(C(5)), TODAY, lookup())!)).toBe('Zmieniony – koszt inny niż w szablonie „Dzień zwykły” (2 · 1 · 1 · 0), długość inna niż w nim (1 h)')
  })
})

describe('„Zapisz koszty na stałe w źródłach” (`planSourceSaves`, D657, T3087–T3090)', () => {
  const from = (o: Partial<SourceSavesFrom> = {}): SourceSavesFrom => ({ templates: lookup().templates, routines: [routine], rd, categoriesOn: (d) => settingsOn(rd.settings, d).categories, settings: rd.settings, today: TODAY, at: Date.UTC(2026, 10, 18, 9), ...o })
  const pick = (key: string, block: SourceBlock['block'], cost: SourceBlock['cost'], o: Partial<SourceBlock> = {}): SourceBlock => ({ key, date: TODAY, block, cost, state: 'open', ...o })
  const v = categories.regeneracja!.variants[0]!

  it('jedno źródło na zapis, rodzaje razem: szablon, rutyna, wariant, podkategoria', () => {
    const r = planSourceSaves(
      [pick('a', madeAs(C(2)), tile(C(5))), pick('b', own({ categoryId: 'rutyny', routine: 'r1' }), tile(C(6))), pick('c', own({ categoryId: 'regeneracja', variantId: v.id }), tile(C(7))), pick('d', own(), tile(C(8)))],
      from()
    )
    expect(r.skipped).toEqual([])
    expect(r.saves.map((s) => [s.source.kind, s.target, s.costs.head, s.keys])).toEqual([
      ['template', 'template|zwykly|2026-11-01|b1', 5, ['a']],
      ['routine', 'routine|r1', 6, ['b']],
      ['variant', `variant|regeneracja|${v.id}`, 7, ['c']],
      ['category', 'category|analiza', 8, ['d']]
    ])
  })

  it('ten sam koszt jednego źródła – jeden zapis (szablon od najwcześniejszego dnia); różne koszty – pominięte wszystkie bloki tego źródła', () => {
    const later = '2026-11-20'
    const same = planSourceSaves([pick('t2', madeAs(C(2), later), tile(C(5)), { date: later }), pick('t1', madeAs(C(2)), tile(C(5))), pick('x', own(), tile(C(8))), pick('y', own({ id: 'y' }), tile(C(9)))], from())
    expect(same.saves).toHaveLength(1)
    expect(same.saves[0]).toMatchObject({ date: TODAY, keys: ['t2', 't1'] })
    expect(same.skipped).toEqual([
      { key: 'x', why: 'różne koszty' },
      { key: 'y', why: 'różne koszty' }
    ])
  })

  it('pominięte z powodem: bez zmiany, bez zmiany w dniu, bez źródła, bez kosztu, kafelek bez zmiany kosztu – zdjęty, skończony, miniony, inny – nie do zmiany', () => {
    const r = planSourceSaves(
      [
        pick('same', own(), tile(base)),
        pick('none', madeAs(C(3)), tile(C(3))),
        pick('series', own({ origin: 'series', sourceId: 's' }), tile(C(5))),
        pick('off', own(), tile(C(5), { edit: false }), { state: 'off' }),
        pick('ended', own(), tile(C(5), { edit: false }), { state: 'begun' }),
        pick('past', own(), tile(C(5), { edit: false }), { state: 'past' }),
        pick('passed', own(), tile(C(5), { edit: false }), { state: 'open' }),
        pick('nocost', own(), undefined)
      ],
      from()
    )
    expect(r.saves).toEqual([])
    expect(r.skipped.map((s) => s.why)).toEqual(['bez zmiany', 'bez zmiany w dniu', 'bez źródła', 'zdjęty', 'skończony', 'miniony', 'nie do zmiany', 'bez kosztu'])
  })

  it('przegląd 1, uwaga 1: blok szablonu z kosztem, który dzień dostał z szablonu (migawka), a szablon zmieniono potem – pominięty, zapis nie cofa zmiany szablonu', () => {
    // The day was made with the template's 3·1·1·0 (its snapshot) – the template has 2·1·1·0 since; the day's block holds the copy, as its own.
    const r = planSourceSaves([pick('copy', madeAs(C(3)), tile(C(3)))], from())
    expect(r.saves).toEqual([])
    expect(r.skipped).toEqual([{ key: 'copy', why: 'bez zmiany w dniu' }])
    // Changed in the day (another cost than the snapshot's) – written; a block not in the snapshot – never (nothing to tell a change by).
    expect(planSourceSaves([pick('own', madeAs(C(3)), tile(C(5)))], from()).saves.map((x) => x.costs)).toEqual([C(5)])
    expect(planSourceSaves([pick('free', ofTemplate(), tile(C(5)))], from()).skipped).toEqual([{ key: 'free', why: 'bez zmiany w dniu' }])
  })

  it('przegląd 2, uwaga 5: blok szablonu przestawiony w dniu na „Jak …” (bez własnego kosztu, koszt inny niż szablonu) – „bez własnego kosztu”', () => {
    // The day got the template's 2·1·1·0, then „Jak podkategoria” in the day: it counts the subcategory's 3·1·1·0.
    const r = planSourceSaves([pick('back', madeAs(C(2)), tile(null))], from())
    expect(r.saves).toEqual([])
    expect(r.skipped).toEqual([{ key: 'back', why: 'bez własnego kosztu' }])
  })

  it('przegląd 3, uwaga 1: sesja z szablonu (koszt wpisu skopiowany do dnia, źródło – podkategoria) – bez znaku, grupa ją pomija; zmieniona w dniu – znak i zapis', () => {
    // A session's block: of the template, but no block of its version (an entry of the sessions) – its source is its subcategory; the day got 5·1·1·0 with it.
    const session = { ...planBlock({ id: 'ses', categoryId: 'analiza', startMin: 900, durationMin: 60, origin: 'template', sourceId: 'ny' }), made: { costs: C(5), durationMin: 60 } }
    expect(sourceDiff(session, tile(C(5)), TODAY, lookup())).toBeNull()
    expect(planSourceSaves([pick('ses', session, tile(C(5)))], from()).skipped).toEqual([{ key: 'ses', why: 'bez zmiany w dniu' }])
    expect(sourceDiff(session, tile(C(6)), TODAY, lookup())).toMatchObject({ source: { kind: 'category' }, cost: base })
    expect(planSourceSaves([pick('ses', session, tile(C(6)))], from()).saves.map((x) => x.target)).toEqual(['category|analiza'])
    // A block of your own (not in the snapshot) – as before.
    expect(sourceDiff(own(), tile(C(5)), TODAY, lookup())).toMatchObject({ cost: base })
  })

  it('przegląd 2, uwaga 3: źródło porównane z rekordami w turze, nie z podstawą widoku z chwili menu – zapisane już źródło to „bez zmiany”', () => {
    // The view's base still says 3·1·1·0; the subcategory has 8·1·1·0 now (the first write).
    const settings: SettingsChange[] = [...rd.settings, { id: 'w', from: TODAY, at: null, made: 1, patch: { categories: { analiza: { costs: C(8) } } } }]
    const r = planSourceSaves([pick('d', own(), tile(C(8)))], from({ settings, categoriesOn: (d) => settingsOn(settings, d).categories }))
    expect(r.saves).toEqual([])
    expect(r.skipped).toEqual([{ key: 'd', why: 'bez zmiany' }])
    // The routine's record of the turn: its cost is the block's now.
    const routineNow = planSourceSaves([pick('b', own({ categoryId: 'rutyny', routine: 'r1' }), tile(C(6)))], from({ routines: [{ ...routine, costs: C(6) }] }))
    expect(routineNow.skipped).toEqual([{ key: 'b', why: 'bez zmiany' }])
  })

  it('podkategoria albo wariant, których dziś nie ma (od późniejszej daty) – bez źródła', () => {
    const now = settingsOn(rd.settings, TODAY).categories
    const { analiza: _gone, ...rest } = now
    const r = planSourceSaves([pick('d', own(), tile(C(8)), { date: '2026-11-25' })], from({ categoriesOn: (d) => (d === TODAY ? rest : now) }))
    expect(r.skipped).toEqual([{ key: 'd', why: 'bez źródła' }])
  })

  it('późniejsza zmiana ustawień pisze nad dniem bloku – blok pominięty; źródło bez żadnego osiągniętego bloku – bez zapisu (T3090)', () => {
    const later: SettingsChange = { id: 'p', from: '2026-11-22', at: null, made: 1, patch: { categories: { analiza: { costs: C(1) } } } }
    const settings = [...rd.settings, later]
    const o = from({ settings, categoriesOn: (d) => settingsOn(settings, d).categories })
    expect(sourceReaches(settings, { kind: 'category', name: 'Analiza', categoryId: 'analiza' }, C(8), '2026-11-25', TODAY, o.at)).toBe(false)
    expect(sourceReaches(settings, { kind: 'category', name: 'Analiza', categoryId: 'analiza' }, C(8), '2026-11-20', TODAY, o.at)).toBe(true)
    const both = planSourceSaves([pick('near', own(), tile(C(8)), { date: '2026-11-20' }), pick('far', own({ id: 'far' }), tile(C(8)), { date: '2026-11-25' })], o)
    expect(both.saves.map((s) => s.keys)).toEqual([['near']])
    expect(both.skipped).toEqual([{ key: 'far', why: 'późniejsza zmiana' }])
    expect(planSourceSaves([pick('far', own(), tile(C(8)), { date: '2026-11-25' })], o).saves).toEqual([])
  })
})
