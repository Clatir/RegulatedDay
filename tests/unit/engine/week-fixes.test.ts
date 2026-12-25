/**
 * D1129: „Co poprawić” from the days of a week (`weekFixes`) – its thresholds and what it never offers – and the template with the fixes ticked
 * (`templateWithFixes`: the changes of D640, D649, D1119 from a date). What the days say of the logs themselves: `tests/fs/week-fixes.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import type { DurationHistory } from '@shared/engine/durationHistory'
import { durationHint } from '@shared/durationHint'
import { templateDayBlocks } from '@shared/engine/createDay'
import { templateWithStart } from '@shared/engine/templatePermanent'
import { fixChange, templateWithFixes, usualStart, WEEK_FIX, weekBears, weekFixes, type HabitBlock, type HabitDay, type WeekFix } from '@shared/engine/weekFixes'
import { planBlock, templateBlockIn, templateDurationOn, templatePlaceOn, templateVersionOn, type PlanBlock, type Template } from '@shared/model/plan'

const H = 60
const FROM = '2026-10-20'
const RULES = { blocks: 3, pct: 20, min: 10 }
const own = (id: string, startMin: number | null, durationMin = 60, o: Partial<PlanBlock> = {}): PlanBlock => planBlock({ id, name: id, categoryId: 'inne', origin: 'template', startMin, durationMin, ...o })
const template = (blocks: PlanBlock[], o: Partial<Template> = {}): Template => ({ id: 't', name: 'Roboczy', dayType: 'zwykly', weekdays: [], archived: false, versions: [{ from: '2026-01-01', blocks, budgetMin: null, maxMin: null }], ...o })
const history = (minutes: number[], category = 'inne'): DurationHistory => ({ byCategory: { [category]: minutes }, oneRequest: [], from: '', to: '', days: 90, unreadable: 0, missing: 0 })

const day = (block: string, o: Partial<HabitBlock> = {}): HabitBlock => ({ template: 't', block, startMin: 13 * H, durationMin: 60, planned: true, at: null, minutes: null, used: true, ...o })
/** Monday, Tuesday … with what each says of its blocks. */
const week = (...days: Array<HabitBlock[] | { odd: HabitBlock[] }>): HabitDay[] => days.map((d, i) => ({ date: `2026-10-1${2 + i}`, ordinary: Array.isArray(d), blocks: Array.isArray(d) ? d : d.odd }))
const at = (...starts: Array<number | null>): HabitDay[] => week(...starts.map((s) => [day('obiad', { at: s })]))
const fixes = (days: HabitDay[], blocks: PlanBlock[] = [own('obiad', 13 * H)], o: Partial<Parameters<typeof weekFixes>[0]> = {}): WeekFix[] =>
  weekFixes({ days, templates: [template(blocks)], history: null, rules: RULES, from: FROM, nameOf: (b) => b.name ?? b.id, ...o })
const texts = (list: readonly WeekFix[]) => list.map((f) => f.text)

describe('godziny (D1129)', () => {
  it('najmniej trzy dni blisko nowej godziny i więcej niż połowa dni z blokiem; godzina co 5 min', () => {
    expect(texts(fixes(at(14 * H, 14 * H + 4, 14 * H - 3, 14 * H, 13 * H)))).toEqual(['obiad: 4 z 5 dni około 14:00'])
    expect(texts(fixes(at(14 * H, 14 * H, 14 * H, null, null)))).toEqual(['obiad: 3 z 5 dni około 14:00'])
    expect(fixes(at(14 * H, 14 * H, null, null, null))).toEqual([])
    // Three of six (a sixth day by a file of its own) – no habit.
    expect(fixes(at(14 * H, 14 * H, 14 * H, null, null, null))).toEqual([])
    expect(fixes(at(12 * H, 13 * H, 14 * H, 15 * H, 16 * H))).toEqual([])
  })

  it('różnica mniejsza niż próg – bez propozycji; równo z progiem – jest', () => {
    const near = WEEK_FIX.startDiffMin
    expect(texts(fixes(at(13 * H + near, 13 * H + near, 13 * H + near)))).toEqual(['obiad: 3 z 3 dni około 13:15'])
    expect(fixes(at(13 * H + near - 5, 13 * H + near - 5, 13 * H + near - 5))).toEqual([])
  })

  it('dzień niezwykły się nie liczy, a dzień z inną godziną szablonu (zmienioną w tygodniu) – też nie', () => {
    const odd = { odd: [day('obiad', { at: 14 * H })] }
    expect(fixes(week([day('obiad', { at: 14 * H })], [day('obiad', { at: 14 * H })], odd, odd))).toEqual([])
    const changed = at(14 * H, 14 * H, 14 * H, 14 * H).map((d) => ({ ...d, blocks: d.blocks.map((b) => ({ ...b, startMin: 12 * H })) }))
    expect(fixes(changed)).toEqual([])
    expect(usualStart(changed.flatMap((d) => d.blocks), 12 * H)).toEqual({ to: 14 * H, n: 4, of: 4 })
  })

  it('„po bloku” i obok innego bloku nie mają godziny do zmiany; sesji, bloku odwołanego i szablonu z archiwum nie ma', () => {
    const days = at(14 * H, 14 * H, 14 * H, 14 * H)
    expect(fixes(days, [own('inny', 9 * H), own('obiad', null, 60, { anchor: 'inny' })])).toEqual([])
    expect(fixes(days, [own('inny', 9 * H), own('obiad', null, 60, { alongside: 'inny' })])).toEqual([])
    expect(fixes(days, [own('obiad', 13 * H, 60, { session: 'ny' as never })])).toEqual([])
    expect(fixes(days, [own('obiad', 13 * H, 60, { until: FROM })])).toEqual([])
    expect(fixes(days, undefined, { templates: [template([own('obiad', 13 * H)], { archived: true })] })).toEqual([])
  })
})

describe('długości (D1129) – ta sama liczba co „zwykle trwa …” (D625)', () => {
  const ran = (...minutes: Array<number | null>) => week(...minutes.map((m) => [day('analiza', { minutes: m, startMin: 9 * H })]))
  const blocks = [own('analiza', 9 * H, 60, { categoryId: 'analiza' })]
  it('długość podpowiedzi, gdy potwierdza ją ten tydzień; bez historii, z wyłączonymi podpowiedziami i poniżej ich progów – nic', () => {
    const h = history([75, 74, 76, 70, 80], 'analiza')
    const list = fixes(ran(75, 75, 70, 80, null), blocks, { history: h })
    expect(texts(list)).toEqual(['analiza: zwykle trwa 1 h 15 min'])
    expect(list[0]!.to).toBe(durationHint(h.byCategory.analiza, 60, RULES)!.minutes)
    expect(fixChange(list[0]!)).toEqual({ was: '1 h', to: '1 h 15 min' })
    expect(fixes(ran(75, 75, 70, 80, null), blocks)).toEqual([])
    expect(fixes(ran(75, 75, 70, 80, null), blocks, { history: h, rules: null })).toEqual([])
    expect(fixes(ran(66, 66, 66), blocks, { history: history([66, 66, 66], 'analiza') })).toEqual([])
  })
  it('90 dni mówi jedno, a tydzień drugie – nic: jeden długi tydzień dawno temu nie zmienia szablonu', () => {
    expect(fixes(ran(60, 60, 60, 75), blocks, { history: history([75, 75, 75, 75, 75], 'analiza') })).toEqual([])
    expect(weekBears(ran(75, 75, null).flatMap((d) => d.blocks), 60, 75)).toBe(false)
  })
  it('więcej niż połowa dni z tym blokiem – także tych, w których go nie zmierzono (jak przy godzinie)', () => {
    const h = history([75, 75, 75, 75, 75], 'analiza')
    // A block of every day of the week, measured on three of its seven: no habit; on three of five – one.
    expect(fixes(ran(75, 75, 75, null, null, null, null), blocks, { history: h })).toEqual([])
    expect(texts(fixes(ran(75, 75, 75, null, null), blocks, { history: h }))).toEqual(['analiza: zwykle trwa 1 h 15 min'])
    // A day without it in the plan (called off) is no day of it.
    const off = week(...[75, 75, 75].map((minutes) => [day('analiza', { minutes, startMin: 9 * H })]), ...[1, 2, 3, 4].map(() => [day('analiza', { startMin: 9 * H, planned: false, used: null })]))
    expect(texts(fixes(off, blocks, { history: h }))).toEqual(['analiza: zwykle trwa 1 h 15 min'])
  })
})

describe('„usuń z szablonu” (D1129)', () => {
  const not = (n: number) => week(...Array.from({ length: n }, () => [day('spacer', { used: false })]))
  const blocks = [own('spacer', 17 * H)]
  it('0 z N dni – nigdy zaznaczone z góry; za mało dni, dzień bez wiadomości – nic albo mniej', () => {
    const [f] = fixes(not(5), blocks)
    expect(f).toMatchObject({ kind: 'remove', text: 'spacer: 0 z 5 dni', preset: false })
    expect(fixChange(f!)).toEqual({ words: 'usuń z szablonu' })
    expect(fixes(not(2), blocks)).toEqual([])
    expect(texts(fixes([...not(4), ...week([day('spacer', { used: null })])], blocks))).toEqual(['spacer: 0 z 4 dni'])
  })
  it('choć jeden dzień z tym blokiem – także niezwykły albo przeniesiony na inny dzień – to nie jest blok nieużywany', () => {
    expect(fixes([...not(4), ...week([day('spacer')])], blocks)).toEqual([])
    expect(fixes([...not(4), ...week({ odd: [day('spacer')] })], blocks)).toEqual([])
  })
})

describe('dwa bloki o tej samej nazwie w szablonie (D1129)', () => {
  const rest = (id: string, startMin: number | null, o: Partial<PlanBlock> = {}) => own(id, startMin, 20, { name: 'Regeneracja', ...o })
  const unused = (...ids: string[]) => week(...[1, 2, 3, 4, 5].map(() => ids.map((id) => day(id, { durationMin: 20, used: false }))))
  it('każdy wiersz ma godzinę swojego bloku z szablonu; „po bloku” – godzinę, o której wypada; bez powtórki – sama nazwa', () => {
    const blocks = [rest('a', 10 * H), own('obiad', 13 * H, 45), rest('b', null, { anchor: 'obiad' }), rest('c', 16 * H), own('spacer', 17 * H)]
    const list = fixes(unused('a', 'b', 'c', 'spacer'), blocks)
    expect(Object.fromEntries(list.map((f) => [f.block, f.text]))).toEqual({
      a: 'Regeneracja 10:00: 0 z 5 dni',
      b: 'Regeneracja 13:45: 0 z 5 dni',
      c: 'Regeneracja 16:00: 0 z 5 dni',
      spacer: 'spacer: 0 z 5 dni'
    })
    // The refusal names the same block.
    const later = templateWithStart(template(blocks), 'c', 16 * H + 30, FROM)
    if (typeof later === 'string') throw new Error(later)
    expect(templateWithFixes(later.template, [{ ...list.find((f) => f.block === 'c')!, kind: 'start', was: 16 * H, to: 15 * H }], FROM)).toMatch(/^blok „Regeneracja 16:00” w szablonie „Roboczy”/)
  })
  it('drugi blok tej nazwy bez poprawki albo już usunięty z szablonu: godzina tylko, gdy oba w nim są', () => {
    expect(texts(fixes(unused('a'), [rest('a', 10 * H), rest('c', 16 * H)]))).toEqual(['Regeneracja 10:00: 0 z 5 dni'])
    expect(texts(fixes(unused('a'), [rest('a', 10 * H), rest('c', 16 * H, { until: FROM })]))).toEqual(['Regeneracja: 0 z 5 dni'])
  })
})

describe('szablon z przyjętymi poprawkami (D640, D649, D1119)', () => {
  const blocks = [own('analiza', 9 * H), own('obiad', 13 * H, 30), own('kawa', null, 15, { anchor: 'obiad' }), own('spacer', 17 * H, 30), own('list', null, 10, { anchor: 'spacer' })]
  const fix = (kind: WeekFix['kind'], block: string, was: number | null, to: number | null): WeekFix => ({ id: `${kind}:${block}`, kind, template: 't', templateName: 'Roboczy', block, name: block, text: '', was, to, preset: true })
  const ALL = [fix('remove', 'spacer', null, null), fix('start', 'obiad', 13 * H, 14 * H), fix('length', 'analiza', 60, 75)]
  const dayOf = (t: Template, date: string) => {
    const list = templateDayBlocks('t', templateVersionOn(t, date)!, date, () => null)
    return Object.fromEntries(list.map((b) => [b.sourceId, [b.startMin, list.find((x) => x.id === b.anchor)?.sourceId ?? null, b.durationMin]]))
  }

  it('wszystkie naraz od jutra: dni wcześniejsze bez zmian, „po bloku” idzie za zmienioną godziną, a blok po usuniętym zostaje ze swoją', () => {
    const t = template(blocks)
    const r = templateWithFixes(t, ALL, FROM)
    if (typeof r === 'string') throw new Error(r)
    expect(r.done).toEqual(['start:obiad', 'length:analiza', 'remove:spacer'])
    expect(r.stayed).toEqual(['list'])
    expect(dayOf(r.template, '2026-10-19')).toEqual(dayOf(t, '2026-10-19'))
    expect(dayOf(r.template, FROM)).toEqual({ analiza: [9 * H, null, 75], obiad: [14 * H, null, 30], kawa: [null, 'obiad', 15], list: [17 * H + 30, null, 10] })
  })

  it('późniejsza wersja dostaje zmianę tam, gdzie ma tę samą wartość; inną zostawia', () => {
    const later = [own('analiza', 9 * H, 90), own('obiad', 13 * H, 30)]
    const t = { ...template(blocks), versions: [...template(blocks).versions, { from: '2026-11-02', blocks: later, budgetMin: null, maxMin: null }] }
    const r = templateWithFixes(t, ALL, FROM)
    if (typeof r === 'string') throw new Error(r)
    expect(dayOf(r.template, '2026-11-03')).toEqual({ analiza: [9 * H, null, 90], obiad: [14 * H, null, 30] })
  })

  it('ta sama zmiana już w szablonie (inny komputer) – nic do zapisania; inna wartość – powód i nic z całości', () => {
    const once = templateWithFixes(template(blocks), ALL, FROM)
    if (typeof once === 'string') throw new Error(once)
    const again = templateWithFixes(once.template, ALL, FROM)
    expect(typeof again !== 'string' && again.template === once.template && again.done.length === 0).toBe(true)
    const moved = templateWithStart(template(blocks), 'obiad', 15 * H, FROM)
    if (typeof moved === 'string') throw new Error(moved)
    expect(templateWithFixes(moved.template, ALL, FROM)).toMatch(/^blok „obiad” w szablonie „Roboczy” zmienił się od tego czasu/)
  })

  it('przyjęta poprawka nie wraca: te same dni na szablonie po zmianie nie dają listy', () => {
    const days = week(...[0, 1, 2, 3].map(() => [day('obiad', { at: 14 * H, durationMin: 30 }), day('analiza', { startMin: 9 * H, minutes: 75 }), day('spacer', { startMin: 17 * H, durationMin: 30, used: false })]))
    const inp = { days, templates: [template(blocks)], history: history([75, 75, 75, 75], 'inne'), rules: RULES, from: FROM, nameOf: (b: PlanBlock) => b.id }
    const list = weekFixes(inp).filter((f) => ['obiad', 'analiza', 'spacer'].includes(f.block))
    expect(texts(list)).toEqual(['obiad: 4 z 4 dni około 14:00', 'analiza: zwykle trwa 1 h 15 min', 'spacer: 0 z 4 dni'])
    const r = templateWithFixes(inp.templates[0]!, list, FROM)
    if (typeof r === 'string') throw new Error(r)
    expect(weekFixes({ ...inp, templates: [r.template] })).toEqual([])
    const v = templateVersionOn(r.template, FROM)!.blocks
    expect(templatePlaceOn(v.find((b) => b.id === 'obiad')!, FROM).startMin).toBe(14 * H)
    expect(templateDurationOn(v.find((b) => b.id === 'analiza')!, FROM)).toBe(75)
    expect(templateBlockIn(v.find((b) => b.id === 'spacer')!, FROM)).toBe(false)
  })
})
