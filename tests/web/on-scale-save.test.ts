// @vitest-environment jsdom
/**
 * „Pokaż na skali” – jeden zapis okna (1.46.0, D734 p. 1, D735 p. 1 i 3; T3560, T3562–): inne pozycje jak konfigurator (zmiana ustawień od „Zmiana od”,
 * rekordy rutyn), cel: pozycja – jak inne; blok „tylko ten blok” – jego własny koszt w jego pliku w TYM SAMYM `edit` (dzień niezaczęty – plik dnia,
 * zaczęty – `block.cost` w logu jak okienko kafelka, D501; szablon – wersja z daty okna; seria – wersja od daty zmiany); blok „źródło” – liczby do
 * podkategorii / wariantu / rutyny (blok z własnym kosztem zostaje przy nim – linia to mówi); formularz – nic nie pisze. Linia „Zapisano koszty N
 * wydarzeń · Cofnij” na ekranie, nad którym stoi okno (bez linii – dymek z „Cofnij”); „Cofnij” przywraca tylko to, co stoi jak po zapisie.
 * Podpowiedź z kalibracji: `feltMark` (od 5 bloków liczba, mniej – „za mało danych (n/5)”), `useFeltCosts` – jeden odczyt na otwarcie.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { CalibrationScreen, DataView, DayData, EditEntry, EditOutcome, EventIn, RawRecord, RdApi } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { wizardItems, wizardSourcesOf, type WizardItem } from '@shared/engine/costWizard'
import type { OnScaleTarget, OnScaleValues } from '@shared/engine/onScale'
import type { Costs } from '@shared/model/categories'
import type { AnyEvent } from '@shared/model/events'
import { dayFileFrom, templateFrom, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { seriesFrom } from '@shared/model/series'
import { settingsOn } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { applyOnScale, UNDO_TODAY_UNREAD_TEXT, FELT_MIN_BLOCKS, feltByItem, feltMark, forgetFeltCosts, onScaleView, useFeltCosts, type FeltCost } from '@renderer/features/costWizard/onScaleSave'
import { resetSettingsFrom, useSettingsFrom } from '@renderer/features/settings/settingsStore'
import { reloadData, useData } from '@renderer/store/data'
import { useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { block, lm } from '../unit/engine/dsl'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

// Far ahead of the real clock; the day is judged at 05:00 of „today”.
const TODAY = '2098-12-31'
const TOMORROW = addDays(TODAY, 1)
const D1 = '2099-01-05'
const AT = placeLogical(TODAY, 5 * 60)
const c = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })
const flex = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'analiza', at, min, origin: 'user' }), ...o })
const fileOf = (date: string, plan: PlanBlock[]): RawRecord => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })

/** The folder in memory: rd.json, the routines, a template, a series and the days' files; every applied edit laid on them field by field. */
let rdJson: Record<string, unknown>
let routines: RawRecord[]
let templates: RawRecord[]
let series: RawRecord[]
let days: Record<string, RawRecord | null>
let events: Record<string, AnyEvent[]>
let sent: EditEntry[][]
let logged: EventIn[]
let calibrationAsked: unknown[]
let dayAsked: string[]
/** Days whose file cannot be read now; a write of another path while the window reads the view again after its edit (once). */
let unreadable: Set<string>
let onReload: (() => void) | null
let calibrationAnswer: () => Promise<CalibrationScreen>
let answer: (list: EditEntry[]) => EditOutcome[]

function lay(e: EditEntry): void {
  const on = (r: RawRecord | null | undefined) => e.edits.reduce<RawRecord>((x, f) => setAt(x, f.path, f.value) as RawRecord, e.create ? {} : (r ?? {}))
  if (e.rel === 'rd.json') return void (rdJson = on(rdJson))
  const m = /^days\/\d{4}\/(\d{4}-\d{2}-\d{2})\.json$/.exec(e.rel)
  if (m) return void (days[m[1]!] = on(days[m[1]!]))
  const [dir, file] = e.rel.split('/') as [string, string]
  const id = file.replace(/\.json$/, '')
  const list = dir === 'routines' ? routines : dir === 'templates' ? templates : series
  const next = list.map((r) => (r.id === id ? on(r) : r))
  if (dir === 'routines') routines = next
  else if (dir === 'templates') templates = next
  else series = next
}

const view = (): DataView => ({ status: 'open', today: TODAY, folder: 'C:\\Dane', rd: rdJson, templates, lectures: [], requests: [], routines, series, seriesDays: {}, allDay: [], attachments: [], attachmentsMissing: [], computers: [], questions: [], problems: [] }) as unknown as DataView

let n = 0
const ev = (date: string, k: string, time: string, o: Record<string, unknown>): AnyEvent => {
  const t = placeLogical(date, lm(time))
  return { id: `pca-${n}`, c: 'pca', n: n++, t, l: t, v: 28, day: date, dom: 'timer', k, at: t, ...o } as unknown as AnyEvent
}
const started = (date: string, id: string, time: string) => ev(date, 'block.start', time, { block: id, bg: false, planned: { categoryId: 'analiza', variantId: null, durationMin: 60, fixed: false, costs: null, bgCostPct: null }, confirmUntil: null, how: 'click' })
const ended = (date: string, id: string, time: string) => ev(date, 'block.end', time, { block: id, done: true, rule: null })

/** The items as the screen has them (the settings in force tomorrow – the bar's default). */
function itemsNow(): WizardItem[] {
  const s = useData.getState()
  return wizardItems(wizardSourcesOf(settingsOn(s.rd.settings, TOMORROW), s.rd, s.routines))
}
const lastChange = () => (rdJson.settings as Array<{ from: string; at: number | null; patch: { categories: Record<string, { costs?: Costs; variants?: Array<Record<string, unknown>> }> } }>).at(-1)!
const dayBlock = (date: string, id: string) => dayFileFrom(days[date] ?? { schema: 1, date }, date).blocks.find((b) => b.id === id)
const values = (self: OnScaleValues['self'], others: OnScaleValues['others'] = {}): OnScaleValues => ({ self, others })
const dayTarget = (o: Partial<Extract<OnScaleTarget, { kind: 'block' }>> = {}): OnScaleTarget => ({ kind: 'block', where: 'day', ref: D1, version: null, blockId: 'x', name: 'Analiza rynku', sourceKey: 'c:analiza', costs: c(9, 3, 3, 0), own: false, typicalMin: 60, ...o })
const line = (view: 'settings' | 'today' | 'template' | 'week') => useGroupLine.getState().lines[view]
const toasts = () => useUi.getState().toasts.map((t) => t.text)

beforeEach(async () => {
  rdJson = { schema: 1, settings: [] }
  routines = [{ id: 'r1', name: 'Poranek', normal: [{ id: 's1', name: 'kawa', min: 10 }], worse: [], extra: 'zostaje' }]
  templates = [{ schema: 1, id: 't1', name: 'Zwykły', dayType: 'zwykly', weekdays: [], archived: false, versions: { '2020-01-01': { budgetMin: null, maxMin: null, blocks: [{ id: 'tb', categoryId: 'analiza', startMin: 600, durationMin: 60, note: 'zostaje' }] } } }]
  series = [{ schema: 1, id: 's1', root: 's1', start: '2098-11-01', until: null, count: null, archived: false, versions: { '2098-11-01': { block: { categoryId: 'analiza', variantId: null, startMin: 600, durationMin: 60, fixed: false, background: false, costs: null, note: 'seria' }, rule: { kind: 'daily' }, special: 'ask' } } }]
  days = { [D1]: fileOf(D1, [flex('x', '11:00', 60, { note: 'notatka' })]) }
  events = {}
  sent = []
  logged = []
  calibrationAsked = []
  dayAsked = []
  unreadable = new Set()
  onReload = null
  calibrationAnswer = async () => ({ feltCosts: {} }) as unknown as CalibrationScreen
  answer = (list) => list.map(() => ({ status: 'applied' as const }))
  resetSettingsFrom()
  forgetFeltCosts()
  ;(window as unknown as { rd: Partial<RdApi> }).rd = {
    dataView: () => {
      const other = onReload
      onReload = null
      other?.()
      return Promise.resolve(view())
    },
    dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, days[d] ?? null])),
    dayData: async (date) => {
      dayAsked.push(date)
      const unknown = unreadable.has(date)
      return { date, dayFile: unknown ? null : (days[date] ?? null), nextFile: null, prevFile: null, events: events[date] ?? [], complete: !unknown, unknown, away: false } as DayData
    },
    edit: (list: EditEntry[]): Promise<EditOutcome[]> => {
      sent.push(list)
      const out = answer(list)
      list.forEach((e, i) => {
        if (out[i]?.status === 'applied') lay(e)
      })
      return Promise.resolve(out)
    },
    logEvents: async (list) => {
      logged.push(...list)
      return []
    },
    calibration: (o) => {
      calibrationAsked.push(o)
      return calibrationAnswer()
    }
  }
  useGroupLine.setState({ lines: {} })
  useUi.setState({ page: 'settings', pick: null, toasts: [] })
  await reloadData()
})

afterEach(() => forgetFeltCosts())

describe('pozycja – jak konfigurator (T3485, D735 p. 1)', () => {
  it('cel i inne: jedna zmiana ustawień od „Zmiana od” (jutro), linia na ekranie Ustawień; „Cofnij” przywraca', async () => {
    const t: OnScaleTarget = { kind: 'item', key: 'c:analiza' }
    expect(await applyOnScale(t, itemsNow(), values({ head: 12 }, { 'c:inne': { senses: 6 } }), 'block', { at: AT })).toBe(2)
    expect(sent).toHaveLength(1)
    expect(sent[0]!.map((e) => e.rel)).toEqual(['rd.json'])
    const ch = lastChange()
    expect([ch.from, ch.at]).toEqual([TOMORROW, null])
    expect(ch.patch.categories.analiza!.costs).toEqual(c(12, 3, 3, 0))
    expect(ch.patch.categories.inne!.costs).toEqual(c(3, 3, 6, 3))
    expect(line('settings')?.text).toBe('Zapisano koszty 2 wydarzeń')
    // No draft of the configurator touched (T3561).
    expect(rdJson.costWizard).toBeUndefined()
    await line('settings')!.undo()
    const back = settingsOn(rdFrom(rdJson).settings, TOMORROW)
    expect([back.categories.analiza!.costs, back.categories.inne!.costs]).toEqual([c(9, 3, 3, 0), c(3, 3, 3, 3)])
  })

  it('nic się nie zmienia – 0, dymek, nic nie idzie', async () => {
    expect(await applyOnScale({ kind: 'item', key: 'c:analiza' }, itemsNow(), values({ head: 9 }), 'block', { at: AT })).toBe(0)
    expect(sent).toHaveLength(0)
    expect(toasts()).toContain('Nic się nie zmienia – koszty zostały, jakie były.')
  })

  it('rutyna jako cel – jej rekord; ekran bez linii („Rutyny”) – dymek z „Cofnij”, który ją przywraca', async () => {
    useUi.setState({ page: 'routines' })
    expect(await applyOnScale({ kind: 'item', key: 'r:r1' }, itemsNow(), values({ head: 7, emotions: 1, senses: 1, body: 1 }), 'block', { at: AT })).toBe(1)
    expect(routines[0]).toMatchObject({ costs: c(7, 1, 1, 1), extra: 'zostaje' })
    expect(useGroupLine.getState().lines).toEqual({})
    const t = useUi.getState().toasts.find((x) => x.text === 'Zapisano koszty 1 wydarzenia')!
    expect(t.action?.label).toBe('Cofnij')
    await t.action!.run()
    expect('costs' in routines[0]!).toBe(false)
  })

  it('linia na ekranie, nad którym stoi okno: Dziś, Szablony, Tydzień, Kalendarz, Ustawienia; inne – dymek', () => {
    expect([onScaleView('today'), onScaleView('templates'), onScaleView('week'), onScaleView('calendar'), onScaleView('settings')]).toEqual(['today', 'template', 'week', 'calendar', 'settings'])
    expect([onScaleView('routines'), onScaleView('requests'), onScaleView('stats')]).toEqual([null, null, null])
  })
})

describe('blok dnia – „tylko ten blok” (D734, D501)', () => {
  it('niezaczęty: jego własny koszt w pliku dnia w TYM SAMYM edit co ustawienia; reszta bloku bez zmian; linia „Dziś”', async () => {
    useUi.setState({ page: 'today' })
    expect(await applyOnScale(dayTarget(), itemsNow(), values({ head: 15 }, { 'c:inne': { head: 1 } }), 'block', { at: AT })).toBe(2)
    expect(sent).toHaveLength(1)
    expect(sent[0]!.map((e) => e.rel)).toEqual(['rd.json', `days/2099/${D1}.json`])
    expect(dayBlock(D1, 'x')).toMatchObject({ costs: c(15, 3, 3, 0), note: 'notatka', durationMin: 60 })
    // The source not touched.
    expect(lastChange().patch.categories.analiza).toBeUndefined()
    expect(line('today')?.text).toBe('Zapisano koszty 2 wydarzeń')
    expect(logged).toEqual([])
  })

  it('„Cofnij”: blok wraca do braku własnego kosztu; zmieniony w międzyczasie – zostaje, linia to mówi', async () => {
    useUi.setState({ page: 'today' })
    await applyOnScale(dayTarget(), itemsNow(), values({ head: 15 }), 'block', { at: AT })
    await line('today')!.undo()
    expect(dayBlock(D1, 'x')!.costs).toBeNull()
    await applyOnScale(dayTarget(), itemsNow(), values({ head: 15 }), 'block', { at: AT })
    days[D1] = fileOf(D1, [flex('x', '11:00', 60, { costs: c(1, 1, 1, 1) })])
    // Nothing taken back: the words alone (no „Cofnięto” of the stack – T2826).
    expect(await line('today')!.undo()).toBe('Cofnięto · 1 koszt zmieniony w międzyczasie – został')
    expect(dayBlock(D1, 'x')!.costs).toEqual(c(1, 1, 1, 1))
  })

  it('blok z własnym kosztem już takim – nic nie pisze (tylko inne)', async () => {
    days[D1] = fileOf(D1, [flex('x', '11:00', 60, { costs: c(15, 3, 3, 0) })])
    expect(await applyOnScale(dayTarget({ own: true, costs: c(9, 3, 3, 0) }), itemsNow(), values({ head: 15 }), 'block', { at: AT })).toBe(0)
    expect(sent).toHaveLength(0)
  })

  it('zaczęty: `block.cost` w logu (jak okienko kafelka, D501), ustawienia w edit; „Cofnij” – `block.cost` z kosztem sprzed', async () => {
    days[TODAY] = fileOf(TODAY, [flex('x', '04:30', 60)])
    events[TODAY] = [started(TODAY, 'x', '04:30')]
    const t = dayTarget({ ref: TODAY })
    expect(await applyOnScale(t, itemsNow(), values({ head: 15 }, { 'c:inne': { head: 1 } }), 'block', { at: AT })).toBe(2)
    expect(logged).toEqual([{ k: 'block.cost', day: TODAY, block: 'x', costs: c(15, 3, 3, 0) }])
    expect(sent.map((l) => l.map((e) => e.rel))).toEqual([['rd.json']])
    // The log now has the change (the window's log is the main process's; here – laid by hand).
    events[TODAY] = [...events[TODAY]!, ev(TODAY, 'block.cost', '04:40', { block: 'x', costs: c(15, 3, 3, 0) })]
    await line('settings')!.undo()
    expect(logged.at(-1)).toEqual({ k: 'block.cost', day: TODAY, block: 'x', costs: null })
  })

  it('skończony – cały zapis odmówiony (nic nie idzie), dymek mówi dlaczego; okno zostaje (null)', async () => {
    days[TODAY] = fileOf(TODAY, [flex('x', '04:00', 30)])
    events[TODAY] = [started(TODAY, 'x', '04:00'), ended(TODAY, 'x', '04:30')]
    expect(await applyOnScale(dayTarget({ ref: TODAY }), itemsNow(), values({ head: 15 }, { 'c:inne': { head: 1 } }), 'block', { at: AT })).toBeNull()
    expect(sent).toHaveLength(0)
    expect(logged).toEqual([])
    expect(toasts().some((x) => x.startsWith('Nie zapisano: '))).toBe(true)
  })
})

describe('blok – „źródło” (D734)', () => {
  it('liczby bloku do jego podkategorii (od „Zmiana od”), plik dnia nietknięty', async () => {
    expect(await applyOnScale(dayTarget(), itemsNow(), values({ head: 15 }), 'source', { at: AT })).toBe(1)
    expect(sent[0]!.map((e) => e.rel)).toEqual(['rd.json'])
    expect(lastChange().patch.categories.analiza!.costs).toEqual(c(15, 3, 3, 0))
    expect(dayBlock(D1, 'x')!.costs).toBeNull()
    expect(line('settings')?.text).toBe('Zapisano koszty 1 wydarzenia')
  })

  it('blok z własnym kosztem zostaje przy nim – linia to mówi', async () => {
    days[D1] = fileOf(D1, [flex('x', '11:00', 60, { costs: c(20, 3, 3, 0) })])
    await applyOnScale(dayTarget({ own: true, costs: c(20, 3, 3, 0) }), itemsNow(), values({ head: 15 }), 'source', { at: AT })
    expect(dayBlock(D1, 'x')!.costs).toEqual(c(20, 3, 3, 0))
    expect(line('settings')?.text).toBe('Zapisano koszty 1 wydarzenia · blok „Analiza rynku” zostaje przy własnym koszcie')
  })
})

describe('blok szablonu i serii (D734)', () => {
  it('szablon: blok wersji z daty okna – własny koszt (bez kosztu od dat), w tym samym edit; „Cofnij” przywraca blok', async () => {
    useUi.setState({ page: 'templates' })
    const t = dayTarget({ where: 'template', ref: 't1', version: '2099-01-01', blockId: 'tb' })
    expect(await applyOnScale(t, itemsNow(), values({ body: 4 }, { 'c:inne': { head: 1 } }), 'block', { at: AT })).toBe(2)
    expect(sent[0]!.map((e) => e.rel)).toEqual(['rd.json', 'templates/t1.json'])
    const tpl = templateFrom(templates[0])!
    expect(tpl.versions.map((v) => v.from)).toEqual(['2020-01-01', '2099-01-01'])
    expect(tpl.versions[1]!.blocks[0]).toMatchObject({ id: 'tb', costs: c(9, 3, 3, 4), note: 'zostaje' })
    expect(tpl.versions[0]!.blocks[0]!.costs).toBeNull()
    expect(line('template')?.text).toBe('Zapisano koszty 2 wydarzeń')
    await line('template')!.undo()
    expect(templateFrom(templates[0])!.versions[1]!.blocks[0]!.costs).toBeNull()
  })

  it('seria: wersja od daty zmiany (jutro), w tym samym edit; „Cofnij” przywraca koszt', async () => {
    const t = dayTarget({ where: 'series', ref: 's1', blockId: 's1' })
    expect(await applyOnScale(t, itemsNow(), values({ head: 2 }), 'block', { at: AT })).toBe(1)
    expect(sent[0]!.map((e) => e.rel)).toEqual(['series/s1.json'])
    const s = seriesFrom(series[0])!
    expect(s.versions.map((v) => [v.from, v.block.costs])).toEqual([
      ['2098-11-01', null],
      [TOMORROW, c(2, 3, 3, 0)]
    ])
    await line('settings')!.undo()
    expect(seriesFrom(series[0])!.versions.map((v) => v.block.costs)).toEqual([null, null])
  })
})

describe('formularz (D735 p. 3 – okno nowego bloku, nowej podkategorii)', () => {
  it('cel nic nie pisze; inne – tak; same liczby formularza – 0 bez dymku i bez zapisu', async () => {
    const f: OnScaleTarget = { kind: 'form', name: 'Nowy blok', costs: c(3, 3, 3, 3), sourceKey: 'c:inne', typicalMin: 60 }
    expect(await applyOnScale(f, itemsNow(), values({ head: 9 }), 'block', { at: AT })).toBe(0)
    expect(sent).toHaveLength(0)
    expect(toasts()).toEqual([])
    expect(await applyOnScale(f, itemsNow(), values({ head: 9 }, { 'c:analiza': { head: 1 } }), 'block', { at: AT })).toBe(1)
    expect(Object.keys(lastChange().patch.categories)).toEqual(['analiza'])
  })
})

describe('przegląd xhigh r1 (T3575–T3580)', () => {
  it('T3575: formularz wariantu (✎) i ruszony wariant-brat – zapis okna nie pisze listy wariantów tej podkategorii (nie przykryje zapisu formularza)', async () => {
    const f: OnScaleTarget = { kind: 'form', name: 'Leżenie, drzemka', costs: c(-3, -1, -2, -3), sourceKey: 'v:regeneracja/drzemka', typicalMin: 20 }
    expect(await applyOnScale(f, itemsNow(), values({ head: -5 }, { 'v:regeneracja/spacer': { head: -4 }, 'c:inne': { head: 1 } }), 'block', { at: AT })).toBe(1)
    expect(Object.keys(lastChange().patch.categories)).toEqual(['inne'])
    // A new variant's form (`variantsOf`): the same.
    const n: OnScaleTarget = { kind: 'form', name: 'Nowy', costs: c(-1, -1, -1, -1), sourceKey: null, variantsOf: 'c:regeneracja', typicalMin: 20 }
    expect(await applyOnScale(n, itemsNow(), values({}, { 'v:regeneracja/spacer': { head: -4 } }), 'block', { at: AT })).toBe(0)
    expect(sent).toHaveLength(1)
  })

  it('T3580: `block.cost` zaczętego bloku dopiero po odpowiedzi zapisu – nic niewysłane (błąd mostu) – nic w logu', async () => {
    days[TODAY] = fileOf(TODAY, [flex('x', '04:30', 60)])
    events[TODAY] = [started(TODAY, 'x', '04:30')]
    answer = () => {
      throw new Error('most')
    }
    expect(await applyOnScale(dayTarget({ ref: TODAY }), itemsNow(), values({ head: 15 }, { 'c:inne': { head: 1 } }), 'block', { at: AT })).toBeNull()
    expect(logged).toEqual([])
    // Only the block (no entry): written after the empty answer.
    answer = (list) => list.map(() => ({ status: 'applied' as const }))
    expect(await applyOnScale(dayTarget({ ref: TODAY }), itemsNow(), values({ head: 15 }), 'block', { at: AT })).toBe(1)
    expect(logged).toEqual([{ k: 'block.cost', day: TODAY, block: 'x', costs: c(15, 3, 3, 0) }])
  })

  it('T3577: „tylko ten blok” – ruszone pule na koszt bloku w turze zapisu (zmieniony od otwarcia okna), nie na liczby z otwarcia', async () => {
    days[D1] = fileOf(D1, [flex('x', '11:00', 60, { costs: c(20, 7, 7, 7) })])
    expect(await applyOnScale(dayTarget(), itemsNow(), values({ head: 15 }), 'block', { at: AT })).toBe(1)
    expect(dayBlock(D1, 'x')!.costs).toEqual(c(15, 7, 7, 7))
    // A template's block: its cost in force on the version's date.
    const t = dayTarget({ where: 'template', ref: 't1', version: '2099-01-01', blockId: 'tb', costs: c(0, 0, 0, 0) })
    await applyOnScale(t, itemsNow(), values({ body: 4 }), 'block', { at: AT })
    expect(templateFrom(templates[0])!.versions[1]!.blocks[0]!.costs).toEqual(c(9, 3, 3, 4))
  })

  it('T3581: typ dzisiejszego dnia („od dziś”) czytany tylko, gdy zapis zmienia ustawienia', async () => {
    useSettingsFrom.setState({ mode: 'today', date: null })
    expect(await applyOnScale(dayTarget(), itemsNow(), values({ head: 15 }), 'block', { at: AT })).toBe(1)
    expect(dayAsked).toEqual([D1])
    expect(logged).toEqual([])
    const f: OnScaleTarget = { kind: 'form', name: 'Nowy blok', costs: c(3, 3, 3, 3), sourceKey: null, typicalMin: 60 }
    expect(await applyOnScale(f, itemsNow(), values({ head: 9 }), 'block', { at: AT })).toBe(0)
    expect(dayAsked).toEqual([D1])
    expect(await applyOnScale({ kind: 'item', key: 'c:analiza' }, itemsNow(), values({ head: 12 }), 'block', { at: AT })).toBe(1)
    expect(dayAsked).toEqual([D1, TODAY])
    expect(logged).toEqual([expect.objectContaining({ k: 'day.snapshot', day: TODAY, reason: 'today' })])
  })
})

describe('przegląd xhigh r2 (T3603–T3608)', () => {
  it('T3606: szablon „tylko ten blok” – nieruszone pule z tego samego dnia, który pokazuje kafelek (dzień próbki wersji)', async () => {
    // The template on Saturdays: the version from Thursday 1.01 is shown on Saturday 3.01; „Analiza” costs 20 from Friday 2.01.
    templates = [{ ...templates[0]!, weekdays: [6] }]
    rdJson = { ...rdJson, settings: [{ id: 'x', from: '2099-01-02', at: null, made: 1, patch: { categories: { analiza: { costs: c(20, 3, 3, 0) } } } }] }
    await reloadData()
    const t = dayTarget({ where: 'template', ref: 't1', version: '2099-01-01', blockId: 'tb', costs: c(20, 3, 3, 0) })
    expect(await applyOnScale(t, itemsNow(), values({ body: 4 }), 'block', { at: AT })).toBe(1)
    expect(templateFrom(templates[0])!.versions[1]!.blocks[0]!.costs).toEqual(c(20, 3, 3, 4))
  })

  it('T3607: `block.cost` zaczętego bloku w tej samej turze co `edit` – zapis innej drogi w czasie ponownego odczytu widoku idzie po nim, nie przed', async () => {
    days[TODAY] = fileOf(TODAY, [flex('x', '04:30', 60)])
    events[TODAY] = [started(TODAY, 'x', '04:30')]
    const other: EventIn = { k: 'block.cost', day: TODAY, block: 'x', costs: c(1, 1, 1, 1) }
    // The first read of the view after the edit: another path's (newer) change of the block's cost.
    answer = (list) => {
      onReload = () => void logged.push(other)
      return list.map(() => ({ status: 'applied' as const }))
    }
    expect(await applyOnScale(dayTarget({ ref: TODAY }), itemsNow(), values({ head: 15 }, { 'c:inne': { head: 1 } }), 'block', { at: AT })).toBe(2)
    expect(logged).toEqual([{ k: 'block.cost', day: TODAY, block: 'x', costs: c(15, 3, 3, 0) }, other])
  })

  it('T3610: zapis samego zaczętego bloku (bez wpisów – `logNow` w turze) – `block.cost` przed zapisem innej drogi w ponownym odczycie widoku', async () => {
    days[TODAY] = fileOf(TODAY, [flex('x', '04:30', 60)])
    events[TODAY] = [started(TODAY, 'x', '04:30')]
    const other: EventIn = { k: 'block.cost', day: TODAY, block: 'x', costs: c(1, 1, 1, 1) }
    onReload = () => void logged.push(other)
    expect(await applyOnScale(dayTarget({ ref: TODAY }), itemsNow(), values({ head: 15 }), 'block', { at: AT })).toBe(1)
    expect(sent).toEqual([])
    expect(logged).toEqual([{ k: 'block.cost', day: TODAY, block: 'x', costs: c(15, 3, 3, 0) }, other])
  })

  it('T3610: „Cofnij” zaczętego bloku z wpisami – `block.cost` z kosztem sprzed w tej samej turze co `edit`, przed zapisem innej drogi', async () => {
    days[TODAY] = fileOf(TODAY, [flex('x', '04:30', 60)])
    events[TODAY] = [started(TODAY, 'x', '04:30')]
    await applyOnScale(dayTarget({ ref: TODAY }), itemsNow(), values({ head: 15 }, { 'c:inne': { head: 1 } }), 'block', { at: AT })
    events[TODAY] = [...events[TODAY]!, ev(TODAY, 'block.cost', '04:40', { block: 'x', costs: c(15, 3, 3, 0) })]
    logged.length = 0
    const other: EventIn = { k: 'block.cost', day: TODAY, block: 'x', costs: c(1, 1, 1, 1) }
    onReload = () => void logged.push(other)
    await line('settings')!.undo()
    expect(sent.at(-1)!.map((e) => e.rel)).toEqual(['rd.json'])
    expect(logged).toEqual([{ k: 'block.cost', day: TODAY, block: 'x', costs: null }, other])
  })

  it('T3608: „Cofnij” „od dziś” bez odczytu dzisiejszego dnia – linia zostaje, dymek bez „wybierz od jutra”', async () => {
    useSettingsFrom.setState({ mode: 'today', date: null })
    expect(await applyOnScale({ kind: 'item', key: 'c:analiza' }, itemsNow(), values({ head: 12 }), 'block', { at: AT })).toBe(1)
    unreadable.add(TODAY)
    await expect(line('settings')!.undo()).rejects.toBeInstanceOf(Error)
    const said = toasts().filter((x) => x.startsWith('Nie zapisano'))
    expect(said).toEqual([`Nie zapisano: ${UNDO_TODAY_UNREAD_TEXT}`])
    expect(said[0]).not.toContain('od jutra')
  })
})

describe('podpowiedź z kalibracji (D734 p. 2, D735 p. 4)', () => {
  const felt = new Map<string, FeltCost>([
    ['c:analiza', { costs: c(12, 3, -2, 0), blocks: 7 }],
    ['v:regeneracja/drzemka', { costs: c(-3, -1, -2, -3), blocks: 3 }]
  ])

  it(`od ${FELT_MIN_BLOCKS} bloków – liczba i „faktycznie ok. N (z K bloków)”; mniej – bez liczby, „za mało danych (3/5)”; brak – nic`, () => {
    expect(feltMark(felt, 'c:analiza', 'head')).toEqual({ value: 12, title: 'faktycznie ok. 12 (z 7 bloków)' })
    expect(feltMark(felt, 'c:analiza', 'senses')).toEqual({ value: -2, title: 'faktycznie ok. −2 (z 7 bloków)' })
    expect(feltMark(felt, 'v:regeneracja/drzemka', 'head')).toEqual({ value: null, title: 'za mało danych (3/5)' })
    expect(feltMark(felt, 'c:inne', 'head')).toBeNull()
    expect(feltMark(new Map([['c:x', { costs: {}, blocks: 0 }]]), 'c:x', 'head')).toBeNull()
  })

  it('klucze kalibracji → klucze pozycji (`c:`, `v:<podkategoria>/<wariant>`)', () => {
    const m = feltByItem({ analiza: { costs: c(1, 2, 3, 4), blocks: 5 }, 'regeneracja:drzemka': { costs: c(-1, -1, -1, -1), blocks: 6 } })
    expect([...m.entries()]).toEqual([
      ['c:analiza', { costs: c(1, 2, 3, 4), blocks: 5 }],
      ['v:regeneracja/drzemka', { costs: c(-1, -1, -1, -1), blocks: 6 }]
    ])
    expect(feltByItem(undefined).size).toBe(0)
  })

  describe('useFeltCosts – hook okna', () => {
    let root: Root | null = null
    let host: HTMLElement | null = null
    const seen: Array<ReadonlyMap<string, FeltCost>> = []
    function Probe() {
      seen.push(useFeltCosts())
      return null
    }
    afterEach(() => {
      act(() => root?.unmount())
      host?.remove()
      root = null
      seen.length = 0
    })
    const mount = async () => {
      host = document.createElement('div')
      document.body.append(host)
      root = createRoot(host)
      await act(async () => root!.render(createElement(Probe)))
      await act(async () => undefined)
    }

    it('jeden odczyt na otwarcie (z prośbą o `felt`), potem mapa po kluczach pozycji; kolejne rysowania i drugie okno – bez odczytu', async () => {
      calibrationAnswer = async () => ({ feltCosts: { analiza: { costs: c(1, 2, 3, 4), blocks: 5 } } }) as unknown as CalibrationScreen
      await mount()
      expect(calibrationAsked).toEqual([{ felt: true }])
      expect(seen.at(-1)!.get('c:analiza')).toEqual({ costs: c(1, 2, 3, 4), blocks: 5 })
      await act(async () => root!.render(createElement(Probe)))
      act(() => root!.unmount())
      host!.remove()
      await mount()
      expect(calibrationAsked).toHaveLength(1)
      expect(seen.at(-1)!.size).toBe(1)
    })

    it('po zapisie kosztów – odczyt od nowa (szacunek liczony od kosztu w mocy); błąd odczytu – pusta mapa, bez zapamiętania', async () => {
      await mount()
      expect(calibrationAsked).toHaveLength(1)
      act(() => root!.unmount())
      host!.remove()
      await applyOnScale({ kind: 'item', key: 'c:analiza' }, itemsNow(), values({ head: 12 }), 'block', { at: AT })
      calibrationAnswer = () => Promise.reject(new Error('folder'))
      await mount()
      expect(calibrationAsked).toHaveLength(2)
      expect(seen.at(-1)!.size).toBe(0)
      act(() => root!.unmount())
      host!.remove()
      await mount()
      expect(calibrationAsked).toHaveLength(3)
    })
  })
})
