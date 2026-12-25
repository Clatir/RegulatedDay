/**
 * „Na stałe w szablonie” dla godziny, nowego i odwołanego bloku (D1119, T6625–T6633): szablon zmieniony w miejscu od daty – dni przed nią bez zmian
 * (`placeFrom`, `since`, `until`), późniejsza wersja według reguły D640; dzień zmieniony ręcznie zachowuje swoje bloki; blok „po bloku” zostaje ze swoją godziną.
 * Dni liczone tą samą drogą co w aplikacji (`dayContextOf`: migawka z szablonu i plik dnia).
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { patchedBlock, setCancelled } from '@shared/data/dayEdits'
import { dayContextOf } from '@shared/engine/context'
import { templateBlockId } from '@shared/engine/createDay'
import { monthDayOf } from '@shared/engine/calendarViews'
import { addedBlockId, cancelledFrom, dayFrameOf, hourToSave, judgePermanent, permanentLabel, releasedInDay, stayedWords, templateWithAdded, templateWithHour, templateWithoutBlock, type PermanentChange } from '@shared/engine/templatePermanent'
import { horizonDay } from '@shared/engine/week'
import { templateJson } from '@shared/model/defaults'
import { dayFileFrom, patchedPlace, placeFromOf, planBlock, templateBlocksOn, templateFrom, templatePlaceOn, withTemplateVersion, type PlanBlock, type Template, type TemplateVersion } from '@shared/model/plan'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import type { AnyEvent } from '@shared/model/events'

/** A Monday; the days after it are ordinary ones too (their files say the type). */
const TODAY = '2026-11-16'
const h = (hh: number, mm = 0) => hh * 60 + mm
const block = (id: string, startMin: number | null, o: Partial<PlanBlock> = {}): PlanBlock => planBlock({ id, categoryId: 'inne', startMin, durationMin: 60, origin: 'template', name: id, ...o })
const version = (from: string, blocks: PlanBlock[]): TemplateVersion => ({ from, blocks, budgetMin: null, maxMin: null })
const template = (...versions: TemplateVersion[]): Template => ({ id: 'rob', name: 'Roboczy', dayType: 'zwykly', weekdays: [], archived: false, versions })
const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
const rawDay = (date: string, o: Record<string, unknown> = {}) => ({ schema: 1, date, dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [], ...o })
type Raw = Record<string, unknown>

/** The day `date` as the app counts it: made from the templates, with its file. */
function day(templates: Template[], date: string, raw: Raw = rawDay(date)) {
  const dayFile = dayFileFrom(raw, date)
  const ctx = dayContextOf({ changes: [], templates, lectures: [], series: [], routines: [] }, { date, events: [], dayFile, nextFile: null }, marketDay, placeLogical(date, h(5)))
  return { ctx, raw, file: dayFile, frame: dayFrameOf(ctx.snapshot, dayFile, date), of: (id: string) => ctx.plan.find((b) => b.id === templateBlockId(date, 'rob', id)), hours: () => Object.fromEntries(ctx.plan.map((b) => [b.name ?? b.id, b.anchor ? `po ${ctx.plan.find((x) => x.id === b.anchor)?.name}` : b.startMin])) }
}
/** The day with a change of the template's block `id` (as its panel writes it). */
function edited(templates: Template[], date: string, id: string, patch: Partial<PlanBlock>) {
  const d = day(templates, date)
  return day(templates, date, patchedBlock(d.raw, date, d.of(id)!, patch))
}
const changed = (r: PermanentChange | string): PermanentChange => {
  if (typeof r === 'string') throw new Error(r)
  return r
}
/** The template as its file gives it back (the fields of D1119 through `templateJson` and `templateFrom`). */
const stored = (t: Template): Template => templateFrom(JSON.parse(JSON.stringify(templateJson(t))) as Raw)!

const T = template(version('2026-11-01', [block('spacer', h(13)), block('obiad', h(12), { fixed: true }), block('kawa', null, { anchor: 'spacer', durationMin: 30 })]))

describe('godzina na stałe (`templateWithHour`)', () => {
  it('od dnia bloku: ten i następne dni mają nową godzinę, wcześniejsze dawną; szablon czytany z pliku daje to samo', () => {
    const d = edited([T], TODAY, 'spacer', { startMin: h(14) })
    const r = changed(templateWithHour(T, d.of('spacer')!, d.ctx.plan, d.frame, 'spacer', TODAY))
    expect(r.from).toBe(TODAY)
    const t = stored(r.template)
    expect(t.versions).toHaveLength(1)
    expect(day([t], addDays(TODAY, -1)).hours()).toEqual({ spacer: h(13), obiad: h(12), kawa: 'po spacer' })
    expect(day([t], addDays(TODAY, 1)).hours()).toEqual({ spacer: h(14), obiad: h(12), kawa: 'po spacer' })
    // The day's plan never carries the dated field.
    expect(day([t], TODAY).of('spacer')).not.toHaveProperty('placeFrom')
  })

  it('dzień przyszły: dni między dziś a nim zostają po dawnemu', () => {
    const date = addDays(TODAY, 3)
    const d = edited([T], date, 'spacer', { startMin: h(15) })
    const t = stored(changed(templateWithHour(T, d.of('spacer')!, d.ctx.plan, d.frame, 'spacer', TODAY)).template)
    expect([TODAY, addDays(TODAY, 2), date, addDays(date, 4)].map((x) => day([t], x).of('spacer')!.startMin)).toEqual([h(13), h(13), h(15), h(15)])
  })

  it('dzień zmieniony ręcznie zachowuje swoją godzinę', () => {
    const other = addDays(TODAY, 1)
    const own = edited([T], other, 'spacer', { startMin: h(9) }).raw
    const d = edited([T], TODAY, 'spacer', { startMin: h(14) })
    const t = changed(templateWithHour(T, d.of('spacer')!, d.ctx.plan, d.frame, 'spacer', TODAY)).template
    expect(day([t], other, own).of('spacer')!.startMin).toBe(h(9))
  })

  it('późniejsza wersja: ta sama dawna godzina – nowa, przestawiona ręcznie – zostaje', () => {
    const same = version(addDays(TODAY, 10), [block('spacer', h(13))])
    const moved = version(addDays(TODAY, 20), [block('spacer', h(17))])
    const t0 = template(T.versions[0]!, same, moved)
    const d = edited([t0], TODAY, 'spacer', { startMin: h(14) })
    const t = changed(templateWithHour(t0, d.of('spacer')!, d.ctx.plan, d.frame, 'spacer', TODAY)).template
    expect(t.versions.map((v) => v.blocks.find((b) => b.id === 'spacer')!.startMin)).toEqual([h(14), h(14), h(17)])
    expect(t.versions[1]!.blocks[0]).not.toHaveProperty('placeFrom')
  })

  it('godzina poranna w dniu z późniejszą pobudką: szablon dostaje godzinę bez przesunięcia pobudki', () => {
    const t0 = template(version('2026-11-01', [block('joga', h(7)), block('obiad', h(12), { fixed: true })]))
    const late = rawDay(TODAY, { wakeMin: h(7) })
    const plain = day([t0], TODAY, late)
    const delta = plain.frame.delta
    expect(delta).not.toBe(0)
    expect(plain.of('joga')!.startMin).toBe(h(7) + delta)
    const d = day([t0], TODAY, patchedBlock(late, TODAY, plain.of('joga')!, { startMin: h(7) + delta + 30 }))
    const t = changed(templateWithHour(t0, d.of('joga')!, d.ctx.plan, d.frame, 'joga', TODAY)).template
    expect(day([t], addDays(TODAY, 1)).of('joga')!.startMin).toBe(h(7, 30))
    // The day itself shows the same hour as before the save – its file and its template agree.
    expect(hourToSave([t], d.of('joga')!, d.ctx.plan, d.frame, TODAY)).toBe(false)
  })

  it('„po bloku” dnia – także w szablonie; blok „po bloku”, który dzień zostawił z godziną, zostaje z nią', () => {
    const toAfter = edited([T], TODAY, 'spacer', { startMin: null, anchor: templateBlockId(TODAY, 'rob', 'obiad') })
    const t = stored(changed(templateWithHour(T, toAfter.of('spacer')!, toAfter.ctx.plan, toAfter.frame, 'spacer', TODAY)).template)
    expect(day([t], addDays(TODAY, 1)).hours()).toMatchObject({ spacer: 'po obiad' })
    expect(day([t], addDays(TODAY, -1)).hours()).toMatchObject({ spacer: h(13) })

    // D708 p. 3: moved alone, „kawa” stayed at its hour in the day – and so in the template.
    const first = day([T], TODAY)
    let raw: Raw = patchedBlock(first.raw, TODAY, first.of('spacer')!, { startMin: h(16) })
    raw = patchedBlock(raw, TODAY, first.of('kawa')!, { anchor: null, startMin: h(14) })
    const d = day([T], TODAY, raw)
    const r = changed(templateWithHour(T, d.of('spacer')!, d.ctx.plan, d.frame, 'spacer', TODAY))
    expect(r.stayed).toEqual(['kawa'])
    expect(day([stored(r.template)], addDays(TODAY, 1)).hours()).toMatchObject({ spacer: h(16), kawa: h(14) })
    expect(day([stored(r.template)], addDays(TODAY, -1)).hours()).toMatchObject({ spacer: h(13), kawa: 'po spacer' })
  })

  it('blok „po bloku”, którego dzień nie ma (odwołany, przeniesiony), idzie w szablonie dalej za przesuniętym', () => {
    const first = day([T], TODAY)
    const kawa = first.of('kawa')!.id
    for (const gone of [setCancelled(first.raw, kawa, true), { ...first.raw, movedTo: { [kawa]: addDays(TODAY, 5) } }]) {
      const d = day([T], TODAY, patchedBlock(gone, TODAY, first.of('spacer')!, { startMin: h(15) }))
      expect(d.of('kawa')).toBeUndefined()
      const r = changed(templateWithHour(T, d.of('spacer')!, d.ctx.plan, d.frame, 'spacer', TODAY))
      expect(r.stayed).toEqual([])
      expect(day([stored(r.template)], addDays(TODAY, 1)).hours()).toEqual({ spacer: h(15), obiad: h(12), kawa: 'po spacer' })
    }
  })

  it('późniejsza wersja: blok „po bloku”, którego dzień nie zna, zostaje za przesuniętym; ten, który dzień zostawił – z godziną także tam, policzony raz', () => {
    const later = version(addDays(TODAY, 10), [...T.versions[0]!.blocks, block('lektura', null, { anchor: 'spacer' })])
    const t0 = template(T.versions[0]!, later)
    const d = edited([t0], TODAY, 'spacer', { startMin: h(15) })
    const r = changed(templateWithHour(t0, d.of('spacer')!, d.ctx.plan, d.frame, 'spacer', TODAY))
    expect(r.stayed).toEqual([])
    expect(day([stored(r.template)], addDays(TODAY, 12)).hours()).toEqual({ spacer: h(15), obiad: h(12), kawa: 'po spacer', lektura: 'po spacer' })

    const alone = day([t0], TODAY, patchedBlock(d.raw, TODAY, d.of('kawa')!, { anchor: null, startMin: h(14) }))
    const s = changed(templateWithHour(t0, alone.of('spacer')!, alone.ctx.plan, alone.frame, 'spacer', TODAY))
    expect(s.stayed).toEqual(['kawa'])
    expect(day([stored(s.template)], addDays(TODAY, 12)).hours()).toEqual({ spacer: h(15), obiad: h(12), kawa: h(14), lektura: 'po spacer' })
  })

  it('późniejsza wersja ustawia „po bloku” blok, który dziś ma w szablonie własną godzinę – dzień go nie zostawił, więc zostaje „po”', () => {
    const now = version('2026-11-01', [block('spacer', h(13)), block('kawa', h(17), { durationMin: 30 })])
    const t0 = template(now, version(addDays(TODAY, 10), [block('spacer', h(13)), block('kawa', null, { anchor: 'spacer', durationMin: 30 })]))
    const d = edited([t0], TODAY, 'spacer', { startMin: h(15) })
    const r = changed(templateWithHour(t0, d.of('spacer')!, d.ctx.plan, d.frame, 'spacer', TODAY))
    expect(r.stayed).toEqual([])
    expect(day([stored(r.template)], addDays(TODAY, 1)).hours()).toEqual({ spacer: h(15), kawa: h(17) })
    expect(day([stored(r.template)], addDays(TODAY, 12)).hours()).toEqual({ spacer: h(15), kawa: 'po spacer' })
  })

  it('blok obok innego (z odstępem) – w szablonie obok tego samego bloku; blok obok Twojego bloku dnia – o swojej godzinie', () => {
    const beside = { alongside: templateBlockId(TODAY, 'rob', 'obiad'), besideOf: templateBlockId(TODAY, 'rob', 'obiad'), besideMin: 15, startMin: h(12), anchor: null }
    const d = edited([T], TODAY, 'spacer', beside)
    const t = stored(changed(templateWithHour(T, d.of('spacer')!, d.ctx.plan, d.frame, 'spacer', TODAY)).template)
    const next = day([t], addDays(TODAY, 1)).of('spacer')!
    expect({ alongside: next.alongside, besideMin: next.besideMin }).toEqual({ alongside: templateBlockId(addDays(TODAY, 1), 'rob', 'obiad'), besideMin: 15 })
    // Yesterday – at its old hour, beside nothing.
    expect(day([t], addDays(TODAY, -1)).of('spacer')).toMatchObject({ startMin: h(13), alongside: null })

    const mine = planBlock({ id: 'm1', categoryId: 'inne', startMin: h(10), durationMin: 60, origin: 'user' })
    const first = day([T], TODAY, rawDay(TODAY, { blocks: [mine] }))
    const own = day([T], TODAY, patchedBlock(first.raw, TODAY, first.of('spacer')!, { alongside: 'm1', startMin: h(10), anchor: null }))
    const u = changed(templateWithHour(T, own.of('spacer')!, own.ctx.plan, own.frame, 'spacer', TODAY)).template
    expect(day([u], addDays(TODAY, 1)).of('spacer')).toMatchObject({ startMin: h(10), alongside: null })
  })

  it('ta sama godzina co w szablonie – ten sam szablon; szablon w archiwum albo bez bloku – powód', () => {
    const d = day([T], TODAY)
    expect(changed(templateWithHour(T, d.of('spacer')!, d.ctx.plan, d.frame, 'spacer', TODAY)).template).toBe(T)
    const m = edited([T], TODAY, 'spacer', { startMin: h(14) })
    expect(templateWithHour({ ...T, archived: true }, m.of('spacer')!, m.ctx.plan, m.frame, 'spacer', TODAY)).toContain('w archiwum')
    expect(templateWithHour(template(version('2026-11-01', [])), m.of('spacer')!, m.ctx.plan, m.frame, 'spacer', TODAY)).toContain('nie ma już tego bloku')
  })
})

describe('nowy blok na stałe (`templateWithAdded`)', () => {
  const mine = planBlock({ id: 'nowy1', categoryId: 'inne', startMin: h(17), durationMin: 45, origin: 'user', name: 'Czytanie', note: 'rozdział' })
  const d = day([T], TODAY, rawDay(TODAY, { blocks: [mine] }))
  const added = (t: Template) => changed(templateWithAdded(t, d.ctx.plan.find((b) => b.id === 'nowy1')!, d.ctx.plan, d.frame))

  it('od dnia po dniu bloku – jego dzień ma go raz, wcześniejsze wcale; pola bloku bez śladów dnia', () => {
    const r = added(T)
    expect(r.from).toBe(addDays(TODAY, 1))
    const t = stored(r.template)
    expect(Object.keys(day([t], addDays(TODAY, -1)).hours())).not.toContain('Czytanie')
    expect(day([t], TODAY, d.raw).ctx.plan.filter((b) => b.name === 'Czytanie')).toHaveLength(1)
    const next = day([t], addDays(TODAY, 1)).ctx.plan.find((b) => b.name === 'Czytanie')!
    expect(next).toMatchObject({ startMin: h(17), durationMin: 45, note: 'rozdział', origin: 'template' })
    expect(next).not.toHaveProperty('since')
  })

  it('drugi klik i drugi komputer: ten sam blok w szablonie – nic nowego; późniejsza wersja też go ma', () => {
    const later = template(T.versions[0]!, version(addDays(TODAY, 10), [block('spacer', h(13))]))
    const a = added(later).template
    expect(a).toEqual(added(later).template)
    expect(changed(templateWithAdded(a, mine, d.ctx.plan, d.frame)).template).toBe(a)
    expect(a.versions[1]!.blocks.map((b) => b.name)).toEqual(['spacer', 'Czytanie'])
    expect(a.versions[1]!.blocks[1]).not.toHaveProperty('since')
  })

  it('odwołany na stałe i zapisany jeszcze raz – wraca pod następnym id, dni przed bez zmian', () => {
    const a = added(T).template
    const id = addedBlockId(T, 'nowy1', addDays(TODAY, 1)).id
    const out = changed(templateWithoutBlock(a, id, addDays(TODAY, 3))).template
    expect(addedBlockId(out, 'nowy1', addDays(TODAY, 3))).toMatchObject({ has: false })
    expect(addedBlockId(out, 'nowy1', addDays(TODAY, 3)).id).not.toBe(id)
  })
})

describe('odwołany na stałe (`templateWithoutBlock`)', () => {
  it('od daty: dni przed nią mają blok, od niej – nie; późniejsza wersja go traci; blok „po bloku” zostaje ze swoją godziną', () => {
    const t0 = template(T.versions[0]!, version(addDays(TODAY, 10), T.versions[0]!.blocks))
    const r = changed(templateWithoutBlock(t0, 'spacer', TODAY))
    expect(r).toMatchObject({ from: TODAY, stayed: ['kawa'] })
    const t = stored(r.template)
    expect(day([t], addDays(TODAY, -1)).hours()).toEqual({ spacer: h(13), obiad: h(12), kawa: 'po spacer' })
    expect(day([t], TODAY).hours()).toEqual({ obiad: h(12), kawa: h(14) })
    expect(day([t], addDays(TODAY, 12)).hours()).toEqual({ obiad: h(12), kawa: h(14) })
    expect(t.versions[1]!.blocks.map((b) => b.id)).toEqual(['obiad', 'kawa'])
  })

  it('blok „po bloku” tylko w późniejszej wersji: też zostaje z godziną i jest policzony', () => {
    const t0 = template(T.versions[0]!, version(addDays(TODAY, 10), [...T.versions[0]!.blocks, block('lektura', null, { anchor: 'spacer' })]))
    const r = changed(templateWithoutBlock(t0, 'spacer', TODAY))
    expect(r.stayed).toEqual(['kawa', 'lektura'])
    expect(day([stored(r.template)], addDays(TODAY, 12)).hours()).toEqual({ obiad: h(12), kawa: h(14), lektura: h(14) })
  })

  it('dzień, w którym blok zmieniono ręcznie, zachowuje go; już odwołany – ten sam szablon', () => {
    const other = addDays(TODAY, 1)
    const own = edited([T], other, 'spacer', { startMin: h(9) }).raw
    const t = changed(templateWithoutBlock(T, 'spacer', TODAY)).template
    expect(day([t], other, own).of('spacer')).toMatchObject({ startMin: h(9) })
    expect(changed(templateWithoutBlock(t, 'spacer', TODAY)).template).toBe(t)
  })

  it('blok zapisany na stałe i odwołany w dniu, od którego miał być – znika z wersji', () => {
    const mine = planBlock({ id: 'n', categoryId: 'inne', startMin: h(17), durationMin: 45, origin: 'user' })
    const d = day([T], TODAY, rawDay(TODAY, { blocks: [mine] }))
    const a = changed(templateWithAdded(T, mine, d.ctx.plan, d.frame)).template
    const id = addedBlockId(T, 'n', addDays(TODAY, 1)).id
    expect(changed(templateWithoutBlock(a, id, addDays(TODAY, 1))).template.versions[0]!.blocks.map((b) => b.id)).toEqual(['spacer', 'obiad', 'kawa'])
  })

  it('odwołany w grupie równoległej jako pierwszy – pozostałe bloki grupy zostają razem o swojej godzinie', () => {
    const t0 = template(version('2026-11-01', [block('a', h(10)), block('b', h(10), { alongside: 'a' }), block('c', h(10), { alongside: 'a' })]))
    const t = stored(changed(templateWithoutBlock(t0, 'a', TODAY)).template)
    const next = day([t], addDays(TODAY, 1))
    expect(next.of('b')).toMatchObject({ startMin: h(10), alongside: null })
    expect(next.of('c')).toMatchObject({ alongside: next.of('b')!.id })
    expect(day([t], addDays(TODAY, -1)).of('b')).toMatchObject({ alongside: templateBlockId(addDays(TODAY, -1), 'rob', 'a') })
  })
})

describe('co blok proponuje (`judgePermanent`)', () => {
  const ask = (block: Parameters<typeof judgePermanent>[0]['block'], o: Partial<Parameters<typeof judgePermanent>[0]> = {}) => judgePermanent({ templates: [T], block, date: TODAY, today: TODAY, templateId: 'rob', state: 'open', moved: false, ...o })
  const ofTemplate = { id: templateBlockId(TODAY, 'rob', 'spacer'), origin: 'template' as const, sourceId: 'spacer', requests: [] }
  const mine = { id: 'm', origin: 'user' as const, sourceId: null, requests: [] }
  const at = (from: string) => ({ templateId: 'rob', name: 'Roboczy', from })
  /** The same of the template's own block: which one changes. */
  const its = (from: string) => ({ ...at(from), blockId: 'spacer' })

  it('blok szablonu: odwołanie od jego dnia, zmieniona godzina – też godzina; zaczęty albo miniony dziś – odwołanie od jutra', () => {
    expect(ask(ofTemplate)).toEqual({ cancel: its(TODAY) })
    expect(ask(ofTemplate, { moved: true })).toEqual({ hour: its(TODAY), cancel: its(TODAY) })
    for (const state of ['begun', 'past'] as const) expect(ask(ofTemplate, { state })).toEqual({ cancel: its(addDays(TODAY, 1)) })
    expect(cancelledFrom(addDays(TODAY, 2), TODAY, 'past')).toBe(addDays(TODAY, 2))
  })

  it('Twój blok – zapis od następnego dnia; już zapisany – powód', () => {
    expect(ask(mine)).toEqual({ add: at(addDays(TODAY, 1)) })
    const d = day([T], TODAY, rawDay(TODAY, { blocks: [planBlock({ id: 'm', categoryId: 'inne', startMin: h(17), durationMin: 45, origin: 'user' })] }))
    const t = changed(templateWithAdded(T, d.ctx.plan.find((b) => b.id === 'm')!, d.ctx.plan, d.frame)).template
    expect(ask(mine, { templates: [t] })).toEqual({ why: 'Ten blok jest już w szablonie „Roboczy”.' })
  })

  it('blok szablonu odwołany już na stałe od jutra (dziś zaczęty) – może wrócić jako nowy', () => {
    const t = changed(templateWithoutBlock(T, 'spacer', addDays(TODAY, 1))).template
    expect(ask(ofTemplate, { templates: [t], state: 'begun' })).toEqual({ add: at(addDays(TODAY, 1)) })
  })

  it('własne źródło (seria, sesja, wykład, zjazd) – nic do zapisania i dokąd iść', () => {
    const own = (origin: 'series' | 'session' | 'lecture' | 'zjazd') => ask({ id: 'x', origin, sourceId: 's', requests: [] })
    expect(own('series')).toEqual({ why: expect.stringContaining('„To i następne”'), source: true })
    expect(own('session')).toEqual({ why: expect.stringContaining('„Szablonach”'), source: true })
    expect(own('lecture')).toEqual({ why: expect.stringContaining('planie wykładów'), source: true })
    expect(own('zjazd')).toEqual({ why: expect.stringContaining('PDF zjazdów'), source: true })
  })

  it('dzień miniony, blok poza planem, zadanie, prośby, zdjęty, dzień bez szablonu, archiwum – powód bez przycisku', () => {
    const why = (r: ReturnType<typeof ask>) => {
      expect({ hour: r.hour, add: r.add, cancel: r.cancel, source: r.source }).toEqual({ hour: undefined, add: undefined, cancel: undefined, source: undefined })
      return r.why
    }
    expect(why(ask(ofTemplate, { date: addDays(TODAY, -1) }))).toBe('Dni minionych nie zmieniasz.')
    expect(why(ask(mine, { outsidePlan: true }))).toContain('poza planem')
    expect(why(ask({ ...mine, task: 't1' }))).toContain('zadania')
    expect(why(ask({ ...mine, requests: ['r1'] }))).toContain('próśb')
    expect(why(ask(mine, { state: 'off' }))).toContain('zdjęty z planu')
    expect(why(ask(mine, { templateId: null }))).toContain('nie powstał z szablonu')
    expect(why(ask(mine, { templates: [{ ...T, archived: true }] }))).toContain('w archiwum')
    expect(why(ask(ofTemplate, { templates: [{ ...T, archived: true }] }))).toContain('w archiwum')
  })

  it('słowa przycisku: szablon z nazwy i data', () => {
    expect(permanentLabel('hour', at(TODAY), TODAY)).toBe('Zapisz godzinę na stałe w szablonie „Roboczy” od dziś')
    expect(permanentLabel('add', at('2026-12-28'), TODAY)).toBe('Zapisz blok na stałe w szablonie „Roboczy” od 28.12')
    expect(permanentLabel('cancel', at('2026-12-28'), TODAY)).toBe('Odwołaj na stałe w szablonie „Roboczy” od 28.12')
    expect([stayedWords(0), stayedWords(2)]).toEqual(['', ' · 2 bloki po nim z dawną godziną'])
  })
})

describe('dzień wie, który blok szablonu ma inną godzinę (`movedBlocks`, `hourChanged`)', () => {
  it('zmieniona godzina – tak; zmieniona długość, przesunięta pobudka i Twój blok – nie; „Tydzień” i miesiąc mówią to samo', () => {
    const d = edited([T], TODAY, 'spacer', { startMin: h(14) })
    expect(d.ctx.movedBlocks).toEqual([templateBlockId(TODAY, 'rob', 'spacer')])
    expect(edited([T], TODAY, 'spacer', { durationMin: 90 }).ctx.movedBlocks).toBeUndefined()
    const t0 = template(version('2026-11-01', [block('joga', h(7)), block('obiad', h(12), { fixed: true })]))
    const late = day([t0], TODAY, rawDay(TODAY, { wakeMin: h(7) }))
    const longer = day([t0], TODAY, patchedBlock(late.raw, TODAY, late.of('joga')!, { durationMin: 90 }))
    expect(longer.ctx.movedBlocks).toBeUndefined()
    const week = horizonDay(d.ctx, 'today')
    expect(week.blocks.filter((b) => b.hourChanged).map((b) => b.id)).toEqual(d.ctx.movedBlocks)
    // Kept for good – no change any more, though the day's snapshot (here made before it) has the old hour.
    const kept = changed(templateWithHour(T, d.of('spacer')!, d.ctx.plan, d.frame, 'spacer', TODAY)).template
    const made = [{ k: 'day.create', id: 'c1', day: TODAY, at: placeLogical(TODAY, h(4)), ver: '1.75.0', dev: 'pc', dom: 'timer', snapshot: d.ctx.snapshot }] as unknown as AnyEvent[]
    const after = (templates: Template[]) => dayContextOf({ changes: [], templates, lectures: [], series: [], routines: [] }, { date: TODAY, events: made, dayFile: d.file, nextFile: null }, marketDay, placeLogical(TODAY, h(5)))
    expect(after([T]).movedBlocks).toEqual(d.ctx.movedBlocks)
    expect(after([kept]).snapshot.blocks.find((b) => b.sourceId === 'spacer')!.startMin).toBe(h(13))
    expect(after([kept]).movedBlocks).toBeUndefined()
    const month = monthDayOf(week)
    expect(month.templateId).toBe('rob')
    expect(month.blocks.filter((b) => b.hourChanged).map((b) => b.id)).toEqual(d.ctx.movedBlocks)
  })
})

describe('pola z datą w szablonie (model)', () => {
  const dated: Template = template(version('2026-11-01', [{ ...block('spacer', h(14)), placeFrom: { steps: [{ until: TODAY, place: { startMin: h(13), anchor: null, alongside: null, besideMin: 0 } }], after: { startMin: h(14), anchor: null, alongside: null, besideMin: 0 } } }, { ...block('nowy', h(17)), since: TODAY }, { ...block('stary', h(18)), until: TODAY }]))

  it('nowa wersja od późniejszej daty nie niesie ich dalej: godzina od niej, blok dołożony jest zawsze, odwołanego nie ma', () => {
    const v = withTemplateVersion(dated, addDays(TODAY, 2), {}).versions.find((x) => x.from === addDays(TODAY, 2))!
    expect(v.blocks.map((b) => b.id)).toEqual(['spacer', 'nowy'])
    expect(v.blocks[0]).not.toHaveProperty('placeFrom')
    expect(v.blocks[1]).not.toHaveProperty('since')
    expect(templateBlocksOn(dated.versions[0]!, addDays(TODAY, -1)).map((b) => [b.id, b.startMin])).toEqual([['spacer', h(13)], ['stary', h(18)]])
  })

  it('godzina zmieniona potem w „Szablonach” (oś, panel) – jedna na wszystkie dni wersji; inna zmiana zostawia podział', () => {
    const b = dated.versions[0]!.blocks[0]!
    expect(patchedPlace(b, { startMin: h(15) }, TODAY)).toMatchObject({ startMin: h(15) })
    expect(patchedPlace(b, { startMin: h(15) }, TODAY)).not.toHaveProperty('placeFrom')
    expect(templatePlaceOn(patchedPlace(b, { name: 'Inna' }, TODAY), addDays(TODAY, -1)).startMin).toBe(h(13))
  })

  it('starsza wersja aplikacji zmieniła godzinę bez pola – podział bez mocy; pole nieczytelne – brak; plik dnia go nie czyta', () => {
    const b = { ...dated.versions[0]!.blocks[0]!, startMin: h(16) }
    expect(templatePlaceOn(b, addDays(TODAY, -1)).startMin).toBe(h(16))
    expect(placeFromOf({ steps: [{ until: 'kiedyś', place: { startMin: 600 } }], after: { startMin: 660 } })).toBeNull()
    expect(placeFromOf({ steps: [{ until: TODAY, place: {} }], after: { startMin: 660 } })).toBeNull()
    const inDay = dayFileFrom(rawDay(TODAY, { blocks: [{ ...dated.versions[0]!.blocks[0]!, id: 'x' }] }), TODAY).blocks[0]!
    expect(inDay).not.toHaveProperty('placeFrom')
  })
})

describe('odwołanie dnia i szablonu razem', () => {
  it('bloki po odwołanym dostają godzinę z planu także zaczęte (`releasedInDay`); bez godziny w planie – chwilę startu', () => {
    const d = day([T], TODAY)
    const [spacer, kawa] = [d.of('spacer')!, d.of('kawa')!]
    expect(releasedInDay(d.ctx.plan, spacer.id, () => h(12, 40))).toEqual([{ id: kawa.id, patch: { anchor: null, startMin: h(14) } }])
    const lost = d.ctx.plan.map((b) => (b.id === spacer.id ? { ...b, startMin: null } : b))
    expect(releasedInDay(lost, spacer.id, () => h(12, 40))).toEqual([{ id: kawa.id, patch: { anchor: null, startMin: h(12, 40) } }])
    expect(releasedInDay(lost, spacer.id)).toEqual([])
  })

  it('dziś z migawki: blok zdjęty w pliku dnia i wyjęty z szablonu – „po bloku” z godziną w obu, nic nie znika razem z nim', () => {
    const first = day([T], TODAY)
    const raw = setCancelled(patchedBlock(first.raw, TODAY, first.of('kawa')!, { anchor: null, startMin: h(14) }), first.of('spacer')!.id, true)
    const t = changed(templateWithoutBlock(T, 'spacer', TODAY)).template
    expect(day([T], TODAY, raw).hours()).toEqual({ obiad: h(12), kawa: h(14) })
    expect(day([t], TODAY, raw).hours()).toEqual({ obiad: h(12), kawa: h(14) })
  })
})
