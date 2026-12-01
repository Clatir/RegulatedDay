/**
 * D721 i D708 p. 3 na osi „Szablonów” po przeglądzie r2: rozsunięty blok trzymany na godzinie zapisany w godzinach szablonu (T3465), trzymany blok
 * w miejscu, które dzień pokaże (T3466), zaznaczony blok za niezaznaczonym „po bloku” przesuwa się z resztą (T3467 – także „Dziś”), przeciągnięty
 * pierwszy blok grupy równoległej zostawia resztę grupy (T3468). Zawsze: to, co pokazał podgląd, dzień pokazuje po zapisie.
 */
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { shiftedPlan } from '@shared/engine/groupEdit'
import { planBlock, type PlanBlock, type Template, type TemplateVersion } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { placeLogical } from '@shared/time/day'
import { templateDrag, templateShift, withTemplateChange, type TemplatePatches } from '@renderer/features/templates/templatePush'
import { countDay } from '@renderer/store/day'
import { block, lm, Scenario } from '../unit/engine/dsl'

const tb = (id: string, at: string | null, min: number, o: Partial<PlanBlock> = {}): PlanBlock => planBlock({ id, categoryId: 'inne', startMin: at ? lm(at) : null, durationMin: min, origin: 'template', ...o })

/** The day a version of the ordinary day's template makes on `date` – as the page of templates counts it. */
function templateDay(date: string, blocks: PlanBlock[]) {
  const version: TemplateVersion = { from: '2000-01-01', blocks, budgetMin: null, maxMin: null }
  const t: Template = { id: 'zwykly', name: 'Dzień zwykły', dayType: 'zwykly', weekdays: [], versions: [version], archived: false }
  const day = countDay(date, { date, dayFile: { schema: 1, date, dayType: 'zwykly' }, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }, { changes: rdFrom(undefined).settings, templates: [t], lectures: [], series: [], routines: [] }, placeLogical(date, 4 * 60), false)
  return { day, version, dayId: (of: string) => day.ctx.plan.find((b) => b.sourceId === of)!.id }
}
const span = (from: string, to: string) => ({ startMin: lm(from), endMin: lm(to) })
/** The version after patches (merged by block, as the page writes them). */
const patched = (version: TemplateVersion, s: Pick<TemplatePatches, 'patches'>) => withTemplateChange(version, { put: null, patches: s.patches, span: span('00:00', '00:05'), durationMin: 0, preview: new Map(), pushed: 0 })
/** Where the day the changed version makes shows block `id` (logical minute). */
const shownAfter = (date: string, blocks: PlanBlock[], id: string) => templateDay(date, blocks).day.ctx.plan.find((b) => b.sourceId === id)!.startMin
const fields = (blocks: readonly PlanBlock[], ...ids: string[]) => Object.fromEntries(blocks.filter((b) => ids.includes(b.id)).map((b) => [b.id, [b.startMin, b.alongside ?? null, b.anchor ?? null]]))

// 10.03.2026: New York on summer time, Warsaw not yet – the day's wake an hour before the template's (delta −60): the morning shows an hour earlier.
const SHIFTED = '2026-03-10'
// A Sunday: no sessions.
const SUNDAY = '2026-11-15'

describe('T3465 – blok trzymany na godzinie (D721), potem rozsunięty: zapis w godzinach szablonu', () => {
  // m 05:00 (shown 04:00), k „po bloku” m (shown 04:30).
  const blocks = () => [tb('m', '05:00', 30), tb('k', null, 30, { anchor: 'm' })]

  it('dolna krawędź m na 04:45: k zostaje z godziną i jest rozsunięty za m – dzień pokazuje go tam, gdzie podgląd', () => {
    const { day, version } = templateDay(SHIFTED, blocks())
    expect(day.snapshot.wakeMin - day.snapshot.templateWakeMin).toBe(-60)
    const c = templateDrag(day, 'm', span('04:00', '04:45'), 'end', span('04:00', '04:30'))!
    const after = withTemplateChange(version, c)
    expect(after.find((b) => b.id === 'k')!.anchor ?? null).toBeNull()
    expect(c.preview.get('k')!.startMin).toBe(lm('04:45'))
    expect(shownAfter(SHIFTED, after, 'k')).toBe(c.preview.get('k')!.startMin)
  })

  it('„Przesuń o” +10 min m: k zostaje, rozsunięty – to samo miejsce w podglądzie i po zapisie', () => {
    const { day, version, dayId } = templateDay(SHIFTED, blocks())
    const s = templateShift(day, [dayId('m')], 10, { preview: true })
    const after = patched(version, s)
    expect(s.preview!.get('k')!.startMin).toBe(lm('04:40'))
    expect(shownAfter(SHIFTED, after, 'k')).toBe(s.preview!.get('k')!.startMin)
    expect(shownAfter(SHIFTED, after, 'm')).toBe(lm('04:10'))
  })
})

describe('T3466 – blok trzymany na godzinie stoi tam, gdzie dzień go pokaże (D372)', () => {
  it('stały f 05:00 przeciągnięty na 06:30: x „po bloku” f zostaje – zapis i podgląd to samo miejsce', () => {
    const { day, version } = templateDay(SHIFTED, [tb('f', '05:00', 60, { fixed: true }), tb('x', null, 30, { anchor: 'f' })])
    const before = day.ctx.plan.find((b) => b.sourceId === 'x')!
    const c = templateDrag(day, 'f', span('06:30', '07:30'), null, span('05:00', '06:00'))!
    const after = withTemplateChange(version, c)
    expect(after.find((b) => b.id === 'x')!.anchor ?? null).toBeNull()
    // Its place on the axis (06:00, f's old end) lies in the hour before the new first fixed block (f 06:30) no morning block shows at: the nearest place
    // the day shows it at is f's start (D372) – there in the preview and after the save (before: drawn at 06:00, shown at 06:30).
    expect(before.startMin).toBeNull()
    expect(c.preview.get('x')!.startMin).toBe(lm('06:30'))
    expect(shownAfter(SHIFTED, after, 'x')).toBe(c.preview.get('x')!.startMin)
  })
})

describe('T3467 – łańcuch p ← k ← c, zaznaczone p i c: k zostaje, c jedzie o tyle samo', () => {
  const chain = () => [tb('p', '18:00', 60), tb('k', null, 30, { anchor: 'p' }), tb('c', null, 30, { anchor: 'k' })]

  it('„Szablony” – „Przesuń o” −60: p 17:00, k zostaje 19:00 z godziną, c 18:30 z godziną; podgląd = zapis', () => {
    const { day, version, dayId } = templateDay(SUNDAY, chain())
    const s = templateShift(day, [dayId('p')], -60, { preview: true, along: [dayId('c')] })
    const after = patched(version, s)
    expect(fields(after, 'p', 'k', 'c')).toEqual({ p: [lm('17:00'), null, null], k: [lm('19:00'), null, null], c: [lm('18:30'), null, null] })
    expect(s.preview!.get('c')!.startMin).toBe(lm('18:30'))
    expect(shownAfter(SUNDAY, after, 'c')).toBe(lm('18:30'))
  })

  it('„Dziś” – ten sam łańcuch (`shiftedPlan`): c z godziną o 60 min wcześniej, k na swoim miejscu', () => {
    const plan = [block({ id: 'p', cat: 'inne', at: '18:00', min: 60, origin: 'user' }), block({ id: 'k', cat: 'inne', after: 'p', min: 30, origin: 'user' }), block({ id: 'c', cat: 'inne', after: 'k', min: 30, origin: 'user' })]
    const s = new Scenario({ date: '2099-01-05', plan }).observe('07:00', null)
    const ctx = s.contextAt(s.at('06:00'))
    const { after } = shiftedPlan({ ctx, state: computeDay(ctx) }, ['p'], -60, '2099-01-01', ['c'])
    expect(fields(after, 'p', 'k', 'c')).toEqual({ p: [lm('17:00'), null, null], k: [lm('19:00'), null, null], c: [lm('18:30'), null, null] })
  })
})

describe('T3468 – przeciągnięcie pierwszego bloku grupy równoległej w szablonie (D708 p. 3, T1166)', () => {
  it('r 09:00, m obok r; r na 12:00 – m zostaje 09:00 jako osobny blok', () => {
    const { day, version } = templateDay(SUNDAY, [tb('r', '09:00', 60), tb('m', '09:00', 30, { alongside: 'r' })])
    const c = templateDrag(day, 'r', span('12:00', '13:00'), null, span('09:00', '10:00'))!
    const after = withTemplateChange(version, c)
    expect(fields(after, 'r', 'm')).toEqual({ r: [lm('12:00'), null, null], m: [lm('09:00'), null, null] })
    expect(shownAfter(SUNDAY, after, 'm')).toBe(lm('09:00'))
  })
})
