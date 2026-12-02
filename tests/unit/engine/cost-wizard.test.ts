/**
 * Konfigurator kosztów (D722–D733, T3480–T3486): pozycje (podkategorie z drzewa Ustawień, pod nimi warianty, potem rutyny; bez archiwum),
 * pochodzenie (D732 p.4), typowa długość (D724, D732 p.3, T3283), skala słów (D725 – każdy przykład), szkic i podpowiedź (D730), liczba wiersza
 * (D723, D726), licznik zakładki (D727), podsumowanie (D728, D729, T3481), drabinka (D733), zapis i jego „Cofnij” (T3485).
 */
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SCALE,
  draftFrom,
  hintFrom,
  hintValue,
  ladder,
  newDraft,
  poolCount,
  ROUTINES_GROUP,
  scaleFrom,
  shownValue,
  summaryRows,
  wizardItems,
  wizardSourcesOf,
  wizardUndo,
  wizardWrite,
  wordOf,
  wordValue,
  type WizardDraft,
  type WizardHint,
  type WizardItem,
  type WizardScale,
  type WordStep
} from '@shared/engine/costWizard'
import type { Costs, Pool } from '@shared/model/categories'
import { rdFrom } from '@shared/model/rd'
import type { Routine } from '@shared/model/routines'
import { settingsOn, type RulesSettings } from '@shared/model/settings'

const c = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })
const DAY = '2026-12-02'
const NOW = '2026-12-01T21:00:00.000Z'

const routine = (id: string, name: string, costs: Costs | null, mins: number[] = [], over: Partial<Routine> = {}): Routine => ({
  id,
  name,
  normal: mins.map((min, i) => ({ id: `${id}-${i}`, name: `krok ${i + 1}`, min })),
  worse: [],
  archived: false,
  costs,
  ...over
})

/** The settings in force (starting ones, `patch` laid over a category's rules). */
function settings(patch: Record<string, Partial<RulesSettings['categories'][string]>> = {}): RulesSettings {
  const s = settingsOn([], DAY)
  const categories = { ...s.categories }
  for (const [id, p] of Object.entries(patch)) categories[id] = { ...(categories[id] ?? s.categories.inne!), ...p }
  return { ...s, categories }
}

function items(s = settings(), routines: Routine[] = [], rdRaw: unknown = undefined): WizardItem[] {
  return wizardItems(wizardSourcesOf(s, rdFrom(rdRaw), routines))
}

const byKey = (list: readonly WizardItem[], key: string): WizardItem => {
  const it = list.find((x) => x.key === key)
  if (!it) throw new Error(`no item ${key}`)
  return it
}

const noPatterns = (): WizardDraft['patterns'] => ({ head: { light: null, heavy: null, regen: null }, emotions: { light: null, heavy: null, regen: null }, senses: { light: null, heavy: null, regen: null }, body: { light: null, heavy: null, regen: null } })
const draft = (over: Partial<WizardDraft> = {}): WizardDraft => ({ v: 1, begun: NOW, step: 0, scale: DEFAULT_SCALE, patterns: noPatterns(), values: {}, choices: {}, unticked: [], ...over })

describe('pozycje (D723, T3480)', () => {
  it('kolejność listy Ustawień: grupy drzewa, w grupie klasa i nazwa, pod podkategorią jej warianty („↳”), potem rutyny po nazwie', () => {
    const list = items(settings(), [routine('r2', 'Wieczór', null), routine('r1', 'Poranek', null)])
    expect(list.map((i) => i.key)).toEqual([
      'c:analiza',
      'c:inne',
      'c:journaling',
      'c:sesja',
      'c:dojazd',
      'v:dojazd/dojazd',
      'v:dojazd/zajecia',
      'c:nauka',
      'v:nauka/sluchanie',
      'c:ogladanie',
      'c:wyklad',
      'c:zajecia-zdalne',
      'c:posilek',
      'c:prosby',
      'c:rutyny',
      'c:sprawy',
      'v:sprawy/przy-komputerze',
      'c:projekty',
      'c:regeneracja',
      'v:regeneracja/cisza',
      'v:regeneracja/spacer',
      'v:regeneracja/prysznic',
      'v:regeneracja/drzemka',
      'v:regeneracja/przerwa-od-ekranu',
      'v:regeneracja/gra',
      'r:r1',
      'r:r2'
    ])
    const v = byKey(list, 'v:dojazd/zajecia')
    expect([v.kind, v.name, v.parentKey, v.groupName]).toEqual(['variant', 'Zajęcia', 'c:dojazd', 'Nauka'])
    const r = byKey(list, 'r:r1')
    expect([r.kind, r.name, r.parentKey, r.groupId, r.groupName]).toEqual(['routine', 'Poranek', null, ROUTINES_GROUP, 'Rutyny'])
    expect(byKey(list, 'c:sesja')).toMatchObject({ kind: 'category', name: 'Sesja tradingowa', parentKey: null, groupId: 'g-praca', groupName: 'Praca' })
  })

  it('zarchiwizowane – podkategoria, wariant, rutyna – pominięte; podkategoria z grupy w archiwum stoi w „Inne”', () => {
    const s = settings({ dojazd: { variants: [{ id: 'dojazd', name: 'Dojazd', archived: true }, { id: 'zajecia', name: 'Zajęcia' }] } })
    const rd = { categories: { analiza: { archived: true }, posilek: { group: 'g-x' } }, categoryGroups: [{ id: 'g-x', name: 'Stara', order: 9, archived: true }] }
    const list = items(s, [routine('r1', 'Poranek', null, [], { archived: true }), routine('r2', 'Wieczór', null)], rd)
    const keys = list.map((i) => i.key)
    expect(keys).not.toContain('c:analiza')
    expect(keys).not.toContain('v:dojazd/dojazd')
    expect(keys).toContain('v:dojazd/zajecia')
    expect(keys).not.toContain('r:r1')
    expect(keys).toContain('r:r2')
    expect(byKey(list, 'c:posilek')).toMatchObject({ groupId: 'g-inne', groupName: 'Inne' })
  })

  it('pochodzenie (D732 p.4): wbudowana ze startowym – domyślne, z innym – ręczne; Twoja – ręczne; wariant bez kosztu – nieustawiony', () => {
    const s = settings({
      analiza: { costs: c(10, 3, 3, 0) },
      wlasna: { kind: 'other', cls: 'work', costs: c(9, 3, 3, 0), variants: [{ id: 'w1', name: 'Mój', costs: c(1, 1, 1, 1) }, { id: 'w2', name: 'Bez' }] },
      dojazd: { variants: [{ id: 'dojazd', name: 'Dojazd', costs: c(3, 6, 12, 3) }, { id: 'zajecia', name: 'Zajęcia', costs: c(7, 12, 12, 3) }] }
    })
    const list = items(s, [routine('r1', 'Poranek', null), routine('r2', 'Wieczór', c(1, 0, 0, 0))], { categories: { wlasna: { name: 'Własna' } } })
    const origin = (k: string) => byKey(list, k).origin
    expect(origin('c:sesja')).toBe('default')
    expect(origin('c:analiza')).toBe('manual')
    expect(origin('c:wlasna')).toBe('manual')
    expect(origin('v:wlasna/w1')).toBe('manual')
    expect(origin('v:wlasna/w2')).toBe('unset')
    expect(origin('v:dojazd/dojazd')).toBe('default')
    expect(origin('v:dojazd/zajecia')).toBe('manual')
    expect(origin('v:sprawy/przy-komputerze')).toBe('unset')
    expect(origin('r:r1')).toBe('unset')
    expect(origin('r:r2')).toBe('manual')
  })

  it('koszt teraz: własny; wariant bez własnego – podkategorii; rutyna bez własnego – podkategorii rodzaju „rutyna”', () => {
    const s = settings({ rutyny: { costs: c(4, 1, 2, 3) }, sprawy: { costs: c(5, 5, 5, 5) } })
    const list = items(s, [routine('r1', 'Poranek', null), routine('r2', 'Wieczór', c(-1, 0, 0, 2))])
    expect(byKey(list, 'v:sprawy/przy-komputerze').current).toEqual(c(5, 5, 5, 5))
    expect(byKey(list, 'v:dojazd/dojazd').current).toEqual(c(3, 6, 12, 3))
    expect(byKey(list, 'r:r1').current).toEqual(c(4, 1, 2, 3))
    expect(byKey(list, 'r:r1').baseKey).toBe('c:rutyny')
    expect(byKey(list, 'r:r2').current).toEqual(c(-1, 0, 0, 2))
    expect(byKey(list, 'v:sprawy/przy-komputerze').baseKey).toBe('c:sprawy')
    expect(byKey(list, 'c:sprawy').baseKey).toBeUndefined()
  })

  it('typowa długość (D724, D732 p.3, T3283): długość domyślna wariantu, podkategorii; startowe sesja 3 h, wykład 90 min, regeneracja 20 min; rutyna – suma kroków zwykłej; brak – 60 min (domyślnie)', () => {
    const s = settings({ analiza: { defaultMin: 45 }, nauka: { variants: [{ id: 'sluchanie', name: 'Słuchanie', defaultMin: 30 }, { id: 'czytanie', name: 'Czytanie' }] } })
    const list = items(s, [routine('r1', 'Poranek', null, [10, 15, 5]), routine('r2', 'Pusta', null), routine('r3', 'Gorsza', null, [], { worse: [{ id: 'x', name: 'x', min: 40 }] })])
    const typ = (k: string) => [byKey(list, k).typicalMin, byKey(list, k).typicalDefault]
    expect(typ('c:sesja')).toEqual([180, false])
    expect(typ('c:wyklad')).toEqual([90, false])
    expect(typ('c:regeneracja')).toEqual([20, false])
    expect(typ('v:regeneracja/spacer')).toEqual([20, false])
    expect(typ('c:analiza')).toEqual([45, false])
    expect(typ('c:inne')).toEqual([60, true])
    expect(typ('v:nauka/sluchanie')).toEqual([30, false])
    expect(typ('v:nauka/czytanie')).toEqual([60, true])
    expect(typ('v:dojazd/zajecia')).toEqual([60, true])
    expect(typ('r:r1')).toEqual([30, false])
    expect(typ('r:r2')).toEqual([60, true])
    // Only the usual version counts (D732 p.3): a routine with steps only for worse days has no typical length.
    expect(typ('r:r3')).toEqual([60, true])
  })

  it('wariant własnej podkategorii bez długości – długość podkategorii (także jej typowa startowa)', () => {
    const s = settings({ sesja: { variants: [{ id: 'krotka', name: 'Krótka' }] }, inne: { defaultMin: 25, variants: [{ id: 'a', name: 'A' }] } })
    const list = items(s)
    expect([byKey(list, 'v:sesja/krotka').typicalMin, byKey(list, 'v:sesja/krotka').typicalDefault]).toEqual([180, false])
    expect([byKey(list, 'v:inne/a').typicalMin, byKey(list, 'v:inne/a').typicalDefault]).toEqual([25, false])
  })
})

describe('skala słów (D725)', () => {
  const steps: WordStep[] = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6]

  it('liczby słów: koszt 3 · 6 · 10 · 15 · 25 · 40, regeneracja −3 … −40, „obojętne” 0', () => {
    expect(steps.map((w) => wordValue(DEFAULT_SCALE, w))).toEqual([-40, -25, -15, -10, -6, -3, 0, 3, 6, 10, 15, 25, 40])
    const own: WizardScale = [2, 4, 8, 16, 32, 64]
    expect(steps.map((w) => wordValue(own, w))).toEqual([-64, -32, -16, -8, -4, -2, 0, 2, 4, 8, 16, 32, 64])
  })

  it('słowo liczby dokładnej – każde z D725', () => {
    const words = [3, 6, 10, 15, 25, 40].map((n) => wordOf(DEFAULT_SCALE, n))
    expect(words).toEqual(['bardzo lekko', 'lekko', 'normalnie', 'ciężko', 'bardzo ciężko', 'ekstremalnie ciężko'])
    const regen = [-3, -6, -10, -15, -25, -40].map((n) => wordOf(DEFAULT_SCALE, n))
    expect(regen).toEqual(['regeneruje bardzo słabo', 'regeneruje słabo', 'regeneruje normalnie', 'regeneruje mocno', 'regeneruje bardzo mocno', 'regeneruje ekstremalnie'])
    expect(wordOf(DEFAULT_SCALE, 0)).toBe('obojętne')
  })

  it('pomiędzy – oba słowa („normalnie–ciężko”, „regeneruje słabo–normalnie”); poza ostatnim – ostatnie; między 0 a pierwszym – pierwsze', () => {
    expect(wordOf(DEFAULT_SCALE, 12)).toBe('normalnie–ciężko')
    expect(wordOf(DEFAULT_SCALE, 4)).toBe('bardzo lekko–lekko')
    expect(wordOf(DEFAULT_SCALE, 39)).toBe('bardzo ciężko–ekstremalnie ciężko')
    expect(wordOf(DEFAULT_SCALE, -8)).toBe('regeneruje słabo–normalnie')
    expect(wordOf(DEFAULT_SCALE, -4)).toBe('regeneruje bardzo słabo–słabo')
    expect(wordOf(DEFAULT_SCALE, 41)).toBe('ekstremalnie ciężko')
    expect(wordOf(DEFAULT_SCALE, 100)).toBe('ekstremalnie ciężko')
    expect(wordOf(DEFAULT_SCALE, -100)).toBe('regeneruje ekstremalnie')
    expect(wordOf(DEFAULT_SCALE, 1)).toBe('bardzo lekko')
    expect(wordOf(DEFAULT_SCALE, 2)).toBe('bardzo lekko')
    expect(wordOf(DEFAULT_SCALE, -1)).toBe('regeneruje bardzo słabo')
  })

  it('własna skala (liczby zmienione na starcie)', () => {
    const own: WizardScale = [2, 4, 8, 16, 32, 64]
    expect(wordOf(own, 8)).toBe('normalnie')
    expect(wordOf(own, 10)).toBe('normalnie–ciężko')
    expect(wordOf(own, 3)).toBe('bardzo lekko–lekko')
    expect(wordOf(own, -64)).toBe('regeneruje ekstremalnie')
  })

  it('skala wpisana: sześć liczb całkowitych 1…100 rosnących ściśle – inaczej null', () => {
    expect(scaleFrom([3, 6, 10, 15, 25, 40])).toEqual([3, 6, 10, 15, 25, 40])
    expect(scaleFrom([1, 2, 3, 4, 5, 100])).toEqual([1, 2, 3, 4, 5, 100])
    for (const bad of [[3, 6, 10, 15, 25], [3, 6, 10, 15, 25, 40, 50], [3, 6, 6, 15, 25, 40], [6, 3, 10, 15, 25, 40], [0, 6, 10, 15, 25, 40], [3, 6, 10, 15, 25, 101], [3, 6, 10.5, 15, 25, 40], [3, 6, Number.NaN, 15, 25, 40], ['3', 6, 10, 15, 25, 40], null, 'x', {}])
      expect(scaleFrom(bad)).toBeNull()
  })
})

describe('szkic i podpowiedź (D730, T3482)', () => {
  const hint: WizardHint = { saved: NOW, patterns: { ...noPatterns(), head: { light: { key: 'c:analiza', word: 2 }, heavy: { key: 'c:sesja', word: 5 }, regen: null } }, values: { 'c:inne': { head: 7 } } }

  it('nowy szkic (T3502): skala podana, tylko wzorce podpowiedzi – jej miejsca nie są liczbami przebiegu; zmiana szkicu nie rusza podpowiedzi', () => {
    const d = newDraft([2, 4, 8, 16, 32, 64], hint, NOW)
    expect(d).toEqual({ v: 1, begun: NOW, step: 0, scale: [2, 4, 8, 16, 32, 64], patterns: hint.patterns, values: {}, choices: {}, unticked: [] })
    d.patterns.head.light = null
    expect(hint.patterns.head.light).toEqual({ key: 'c:analiza', word: 2 })
    expect(newDraft(DEFAULT_SCALE, null, NOW)).toEqual(draft())
  })

  it('T3502: miejsca poprzedniego przebiegu nic nie piszą – bez wiersza podsumowania, licznik ich nie liczy', () => {
    const list = items(settings({ inne: { costs: c(5, 5, 5, 5) } }))
    const d = newDraft(DEFAULT_SCALE, { ...hint, patterns: noPatterns() }, NOW)
    expect(shownValue(list, d, 'c:inne', 'head')).toBeNull()
    expect(summaryRows(list, d)).toEqual([])
    expect(poolCount(list, d, 'head').set).toBe(0)
  })

  it('T3502: znak miejsca z poprzedniego przebiegu – liczba podpowiedzi; brak, inna pula albo równa obecnej – null', () => {
    const list = items(settings({ inne: { costs: c(5, 5, 5, 5) }, analiza: { costs: c(7, 3, 3, 1) } }))
    const h: WizardHint = { ...hint, values: { 'c:inne': { head: 7, emotions: 5 }, 'c:analiza': { head: 7 }, 'c:nieznana': { head: 3 } } }
    expect(hintValue(h, 'c:inne', 'head', list)).toBe(7)
    expect(hintValue(h, 'c:inne', 'emotions', list)).toBeNull()
    expect(hintValue(h, 'c:inne', 'senses', list)).toBeNull()
    expect(hintValue(h, 'c:analiza', 'head', list)).toBeNull()
    expect(hintValue(h, 'c:nieznana', 'head', list)).toBeNull()
    expect(hintValue(h, 'c:sesja', 'head', list)).toBeNull()
    expect(hintValue(null, 'c:inne', 'head', list)).toBeNull()
  })

  it('T3502: wzorzec wskazujący pozycję ustawioną ręcznie bez odpowiedzi – jak „Ustal od nowa”: liczba wzorca, wiersz zapisuje', () => {
    const list = items(settings({ analiza: { costs: c(9, 3, 3, 1) } }))
    expect(byKey(list, 'c:analiza').origin).toBe('manual')
    const d = draft({ patterns: { ...noPatterns(), head: { light: { key: 'c:analiza', word: 1 }, heavy: null, regen: null } } })
    expect(shownValue(list, d, 'c:analiza', 'head')).toBe(3)
    expect(poolCount(list, d, 'head').set).toBe(1)
    expect(summaryRows(list, d)).toMatchObject([{ key: 'c:analiza', kept: false, writes: true, before: c(9, 3, 3, 1), after: c(3, 3, 3, 1), changed: ['head'], source: 'podkategoria' }])
  })

  it('odczyt szkicu: to samo po JSON; pozycje nieznane na tej liście zostają; złe części pominięte; zły szkic – null', () => {
    const d = draft({ step: 3, values: { 'c:inne': { head: 7, body: -3 }, 'c:tylko-tam': { senses: 12 } }, choices: { 'c:analiza': 'keep', 'c:sesja': 'redo' }, unticked: ['c:inne'], patterns: hint.patterns })
    expect(draftFrom(JSON.parse(JSON.stringify(d)))).toEqual(d)
    const messy = { ...JSON.parse(JSON.stringify(d)), values: { 'c:inne': { head: 7, emotions: 101, senses: 1.5, body: 'x', extra: 3 }, bad: 5, __proto__x: { head: 1 } }, choices: { a: 'keep', b: 'maybe' }, unticked: ['c:inne', 3, 'c:inne'], step: 9, future: true }
    expect(draftFrom(messy)).toEqual({ ...d, step: 0, values: { 'c:inne': { head: 7 }, __proto__x: { head: 1 } }, choices: { a: 'keep' }, unticked: ['c:inne'] })
    const proto = draftFrom(JSON.parse('{"v":1,"begun":"2026-12-01T21:00:00.000Z","step":0,"scale":[3,6,10,15,25,40],"values":{"__proto__":{"head":3}},"choices":{"__proto__":"keep"}}'))!
    expect(Object.getPrototypeOf(proto.values)).toBe(Object.prototype)
    expect(Object.hasOwn(proto.values, '__proto__')).toBe(true)
    expect(proto.patterns).toEqual(noPatterns())
    for (const bad of [null, 'x', [], { ...d, v: 2 }, { ...d, scale: [1, 2] }, { ...d, begun: 'wczoraj' }, { ...d, begun: undefined }]) expect(draftFrom(JSON.parse(JSON.stringify(bad ?? null)))).toBeNull()
  })

  it('wzorzec ze złym słowem albo bez klucza – brak wzorca', () => {
    const d = { ...draft(), patterns: { head: { light: { key: 'c:a', word: 7 }, heavy: { key: '', word: 2 }, regen: { key: 'c:r', word: -2 } } } }
    expect(draftFrom(d)!.patterns.head).toEqual({ light: null, heavy: null, regen: { key: 'c:r', word: -2 } })
  })

  it('odczyt podpowiedzi', () => {
    expect(hintFrom(JSON.parse(JSON.stringify(hint)))).toEqual(hint)
    expect(hintFrom({ ...hint, saved: 'x' })).toBeNull()
    expect(hintFrom(null)).toBeNull()
    expect(hintFrom({ saved: NOW })).toEqual({ saved: NOW, patterns: noPatterns(), values: {} })
  })
})

describe('liczba wiersza i licznik (D723, D726, D727, D728)', () => {
  const s = settings({ inne: { variants: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', costs: c(1, 1, 1, 1) }] } })
  const list = items(s)

  it('szkic, inaczej wzorzec; wariant bez własnego – liczba podkategorii z przebiegu; wariant z własnym – nie; „Zostaw” – brak; nic – null', () => {
    const d = draft({
      values: { 'c:inne': { head: 12 }, 'c:analiza': { head: 4 } },
      patterns: { ...noPatterns(), head: { light: { key: 'c:analiza', word: 2 }, heavy: { key: 'c:sesja', word: 5 }, regen: { key: 'c:regeneracja', word: -3 } }, emotions: { light: { key: 'c:inne', word: 1 }, heavy: null, regen: null } }
    })
    const shown = (k: string, p: Pool) => shownValue(list, d, k, p)
    expect(shown('c:analiza', 'head')).toBe(4)
    expect(shown('c:sesja', 'head')).toBe(25)
    expect(shown('c:regeneracja', 'head')).toBe(-10)
    expect(shown('v:inne/a', 'head')).toBe(12)
    expect(shown('v:inne/a', 'emotions')).toBe(3)
    expect(shown('v:inne/a', 'senses')).toBeNull()
    expect(shown('v:inne/b', 'head')).toBeNull()
    expect(shown('c:projekty', 'head')).toBeNull()
    const kept = { ...d, choices: { 'c:sesja': 'keep' as const } }
    expect(shownValue(list, kept, 'c:sesja', 'head')).toBeNull()
  })

  it('licznik zakładki: z liczbą w puli (szkic albo wzorzec) albo „Zostaw” / wszystkie', () => {
    const d = draft({ values: { 'c:inne': { head: 12 }, 'v:inne/a': { emotions: 2 } }, patterns: { ...noPatterns(), head: { light: { key: 'c:analiza', word: 2 }, heavy: null, regen: null } }, choices: { 'c:sesja': 'keep' } })
    expect(poolCount(list, d, 'head')).toEqual({ set: 3, all: list.length })
    expect(poolCount(list, d, 'emotions')).toEqual({ set: 2, all: list.length })
    expect(poolCount(list, d, 'body')).toEqual({ set: 1, all: list.length })
  })
})

describe('podsumowanie (D728, D729, T3481)', () => {
  const s = settings({
    inne: { costs: c(3, 3, 3, 3), variants: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', costs: c(1, 1, 1, 1) }] },
    rutyny: { costs: c(3, 0, 3, 3) },
    analiza: { costs: c(9, 3, 3, 1) }
  })
  const list = items(s, [routine('r1', 'Poranek', null), routine('r2', 'Wieczór', c(2, 2, 2, 2))])
  const rowsOf = (d: WizardDraft) => new Map(summaryRows(list, d).map((r) => [r.key, r]))

  it('T3481: wariant bez własnego ustawiony w części pul – reszta z „po” podkategorii (zmiana podkategorii w tym przebiegu przechodzi na niego)', () => {
    const rows = rowsOf(draft({ values: { 'c:inne': { emotions: 8 }, 'v:inne/a': { head: 10 } } }))
    expect(rows.get('v:inne/a')).toMatchObject({ before: c(3, 3, 3, 3), after: c(10, 8, 3, 3), changed: ['head'], writes: true, kept: false, source: 'wariant', name: 'Inne obowiązki · A' })
    expect(rows.get('c:inne')).toMatchObject({ before: c(3, 3, 3, 3), after: c(3, 8, 3, 3), changed: ['emotions'], writes: true, source: 'było domyślne' })
  })

  it('T3481: wariant z własnym kosztem – reszta pul z jego obecnego; rutyna bez własnego – z „po” podkategorii rutyn', () => {
    const rows = rowsOf(draft({ values: { 'c:inne': { emotions: 8 }, 'v:inne/b': { head: 10 }, 'c:rutyny': { body: 5 }, 'r:r1': { head: -2 }, 'r:r2': { senses: 4 } } }))
    expect(rows.get('v:inne/b')).toMatchObject({ before: c(1, 1, 1, 1), after: c(10, 1, 1, 1), changed: ['head'] })
    expect(rows.get('r:r1')).toMatchObject({ before: c(3, 0, 3, 3), after: c(-2, 0, 3, 5), changed: ['head'], source: 'rutyna' })
    expect(rows.get('r:r2')).toMatchObject({ before: c(2, 2, 2, 2), after: c(2, 2, 4, 2), changed: ['senses'] })
  })

  it('T3481: podkategoria odznaczona albo „Zostaw” – wariant bez własnego bierze jej koszt obecny', () => {
    const unticked = rowsOf(draft({ values: { 'c:inne': { emotions: 8 }, 'v:inne/a': { head: 10 } }, unticked: ['c:inne'] }))
    expect(unticked.get('v:inne/a')!.after).toEqual(c(10, 3, 3, 3))
    expect(unticked.get('c:inne')).toMatchObject({ writes: false, source: 'odznaczone', changed: ['emotions'] })
  })

  it('wzorzec ustawia swoją pozycję; „Zostaw” – wiersz bez zapisu, nawet gdy wskazał go wzorzec; pozycja bez liczby – bez wiersza', () => {
    const d = draft({
      patterns: { ...noPatterns(), head: { light: { key: 'c:analiza', word: 1 }, heavy: { key: 'c:sesja', word: 6 }, regen: null } },
      choices: { 'c:analiza': 'keep' }
    })
    const rows = summaryRows(list, d)
    expect(rows.map((r) => r.key)).toEqual(['c:analiza', 'c:sesja'])
    expect(rows[0]).toMatchObject({ kept: true, writes: false, before: c(9, 3, 3, 1), after: c(9, 3, 3, 1), changed: [], source: '„Zostaw” – Twoje' })
    expect(rows[1]).toMatchObject({ kept: false, writes: true, before: c(18, 18, 18, 0), after: c(40, 18, 18, 0), changed: ['head'], source: 'było domyślne' })
  })

  it('„Zostaw” bez liczb też ma wiersz; liczba równa obecnej – wiersz bez zapisu; sposób regeneracji – „regeneracja”; kolejność listy', () => {
    const rows = summaryRows(list, draft({ values: { 'v:regeneracja/spacer': { head: -6 }, 'c:projekty': { head: 9 }, 'c:analiza': { head: 9 } }, choices: { 'r:r2': 'keep' } }))
    expect(rows.map((r) => [r.key, r.writes, r.kept, r.source])).toEqual([
      ['c:analiza', false, false, 'podkategoria'],
      ['c:projekty', false, false, 'było domyślne'],
      ['v:regeneracja/spacer', true, false, 'było domyślne'],
      ['r:r2', false, true, '„Zostaw” – Twoje']
    ])
    const mine = summaryRows(items(settings({ regeneracja: { variants: [{ id: 'kapiel', name: 'Kąpiel', costs: c(0, -1, -1, -1) }] } })), draft({ values: { 'v:regeneracja/kapiel': { head: -6 } } }))
    expect(mine[0]).toMatchObject({ source: 'regeneracja', name: 'Regeneracja · Kąpiel' })
  })

  it('T3536: bez własnego kosztu – zmiana liczona od tego, co kosztowałby po zapisie bez niego (podkategoria 3 → 10, wariant zostawiony na 3 – zapisuje 3)', () => {
    const kept = summaryRows(list, draft({ values: { 'c:inne': { head: 10 }, 'v:inne/a': { head: 3 }, 'c:rutyny': { body: 9 }, 'r:r1': { body: 3 } } }))
    const byRow = new Map(kept.map((r) => [r.key, r]))
    expect(byRow.get('v:inne/a')).toMatchObject({ before: c(3, 3, 3, 3), after: c(3, 3, 3, 3), changed: ['head'], writes: true })
    expect(byRow.get('r:r1')).toMatchObject({ before: c(3, 0, 3, 3), after: c(3, 0, 3, 3), changed: ['body'], writes: true })
    const { write } = wizardWrite(kept, s, [routine('r1', 'Poranek', null), routine('r2', 'Wieczór', c(2, 2, 2, 2))])
    expect((write.settingsPatch as { categories: Record<string, { variants?: Array<{ id: string; costs?: Costs }> }> }).categories.inne!.variants!.find((v) => v.id === 'a')!.costs).toEqual(c(3, 3, 3, 3))
    expect(write.routines).toEqual([{ id: 'r1', costs: c(3, 0, 3, 3) }])
    // The same number as the subcategory gets: nothing of its own to write – it goes on taking the subcategory's.
    const follows = new Map(summaryRows(list, draft({ values: { 'c:inne': { head: 10 }, 'v:inne/a': { head: 10 } } })).map((r) => [r.key, r]))
    expect(follows.get('v:inne/a')).toMatchObject({ before: c(3, 3, 3, 3), after: c(10, 3, 3, 3), changed: [], writes: false })
    // Its subcategory unticked: what it would cost is its subcategory's now.
    const off = new Map(summaryRows(list, draft({ values: { 'c:inne': { head: 10 }, 'v:inne/a': { head: 3 } }, unticked: ['c:inne'] })).map((r) => [r.key, r]))
    expect(off.get('v:inne/a')).toMatchObject({ changed: [], writes: false })
  })

  it('T3548: `copied` – pule zapisywanego wiersza bez własnego kosztu, których liczba przechodzi z bazy (przestają dziedziczyć); inne wiersze – brak', () => {
    const rows = new Map(summaryRows(list, draft({ values: { 'c:inne': { head: 10, emotions: 8 }, 'v:inne/a': { head: 3 }, 'v:inne/b': { head: 9 }, 'r:r1': { body: 2 } }, choices: { 'r:r2': 'keep' } })).map((r) => [r.key, r]))
    expect(rows.get('v:inne/a')).toMatchObject({ after: c(3, 8, 3, 3), changed: ['head'], copied: ['emotions', 'senses', 'body'], writes: true })
    expect(rows.get('r:r1')).toMatchObject({ after: c(3, 0, 3, 2), changed: ['body'], copied: ['head', 'emotions', 'senses'] })
    // With costs of its own, a subcategory, a row that writes nothing, a „Zostaw” – nothing copied.
    expect(rows.get('v:inne/b')!.copied).toEqual([])
    expect(rows.get('c:inne')!.copied).toEqual([])
    expect(rows.get('r:r2')!.copied).toEqual([])
    const quiet = summaryRows(list, draft({ values: { 'c:inne': { head: 10 }, 'v:inne/a': { head: 10 } } })).find((r) => r.key === 'v:inne/a')!
    expect([quiet.writes, quiet.copied]).toEqual([false, []])
  })

  it('T3548 (r3, r4): `copied` przy bazie, także zarchiwizowanej (rutyna dalej liczy jej koszt); puste tylko, gdy nie ma żadnej podkategorii rodzaju „rutyna”', () => {
    const lone = items(settings({ rutyny: { kind: 'other' } }), [routine('r1', 'Poranek', null)])
    expect(byKey(lone, 'r:r1').baseKey).toBeUndefined()
    const row = summaryRows(lone, draft({ values: { 'r:r1': { head: 5 } } })).find((r) => r.key === 'r:r1')!
    expect(row).toMatchObject({ after: c(5, 0, 0, 0), changed: ['head'], writes: true, copied: [] })
    // Its base archived (`rutyny`): it still costs as it – the pools taken over stop following it.
    const gone = items(settings(), [routine('r1', 'Poranek', null)], { categories: { rutyny: { archived: true } } })
    expect(byKey(gone, 'r:r1').baseKey).toBe('c:rutyny')
    expect(summaryRows(gone, draft({ values: { 'r:r1': { head: 5 } } })).find((r) => r.key === 'r:r1')).toMatchObject({ after: c(5, 0, 3, 3), changed: ['head'], copied: ['emotions', 'senses', 'body'] })
  })

  it('drabinka (D733): od najlżejszej (najmocniej regenerującej) do najcięższej po „po”, remis – kolejność listy', () => {
    const rows = summaryRows(list, draft({ values: { 'c:inne': { head: 10 }, 'c:analiza': { head: -4 }, 'c:sesja': { head: 10 }, 'c:projekty': { head: 0 } } }))
    expect(ladder(rows, 'head').map((r) => r.key)).toEqual(['c:analiza', 'c:projekty', 'c:inne', 'c:sesja'])
    expect(ladder(rows, 'body').map((r) => r.key)).toEqual(['c:sesja', 'c:projekty', 'c:analiza', 'c:inne'])
  })
})

describe('zapis i „Cofnij” (T3485)', () => {
  const s = settings({
    inne: { costs: c(3, 3, 3, 3), defaultMin: 20, variants: [{ id: 'a', name: 'A', defaultMin: 15, place: 'away' }, { id: 'b', name: 'B', costs: c(1, 1, 1, 1) }] },
    analiza: { costs: c(9, 3, 3, 1) }
  })
  const routines = [routine('r1', 'Poranek', null), routine('r2', 'Wieczór', c(2, 2, 2, 2))]
  const list = items(s, routines)
  const d = draft({ values: { 'c:inne': { emotions: 8 }, 'v:inne/a': { head: 10 }, 'r:r1': { head: -2 }, 'r:r2': { senses: 4 }, 'c:analiza': { head: 9 } }, unticked: ['r:r2'] })

  it('tylko wiersze, które piszą: podkategoria, lista wariantów cała (pola wariantów zostają), rutyna; „przed” – własny koszt (brak – null)', () => {
    const { write, saved } = wizardWrite(summaryRows(list, d), s, routines)
    expect(write.settingsPatch).toEqual({
      categories: {
        inne: {
          costs: c(3, 8, 3, 3),
          variants: [
            { id: 'a', name: 'A', place: 'away', costs: c(10, 8, 3, 3), defaultMin: 15 },
            { id: 'b', name: 'B', costs: c(1, 1, 1, 1) }
          ]
        }
      }
    })
    expect(write.routines).toEqual([{ id: 'r1', costs: c(-2, 0, 3, 3) }])
    expect(saved.map((x) => [x.key, x.kind, x.id, x.sub ?? null, x.before, x.after])).toEqual([
      ['c:inne', 'category', 'inne', null, c(3, 3, 3, 3), c(3, 8, 3, 3)],
      ['v:inne/a', 'variant', 'inne', 'a', null, c(10, 8, 3, 3)],
      ['r:r1', 'routine', 'r1', null, null, c(-2, 0, 3, 3)]
    ])
  })

  it('nic do zapisu – bez łatki ustawień i rutyn', () => {
    const { write, saved } = wizardWrite(summaryRows(list, draft({ values: { 'c:analiza': { head: 9 } } })), s, routines)
    expect([write.settingsPatch, write.routines, saved]).toEqual([null, [], []])
  })

  it('„Cofnij”: przywraca, co stoi jak po zapisie (wariant bez własnego – z powrotem bez: costs null); zmienione w międzyczasie zostaje', () => {
    const { saved } = wizardWrite(summaryRows(list, d), s, routines)
    const after = settings({
      inne: { costs: c(3, 8, 3, 3), defaultMin: 20, variants: [{ id: 'a', name: 'A', defaultMin: 15, place: 'away', costs: c(10, 8, 3, 3) }, { id: 'b', name: 'B', costs: c(1, 1, 1, 1) }] },
      analiza: { costs: c(9, 3, 3, 1) }
    })
    const all = wizardUndo({ settings: after, routines: [routine('r1', 'Poranek', c(-2, 0, 3, 3)), routines[1]!] }, saved)
    expect(all.kept).toEqual([])
    expect(all.restored.map((x) => x.key)).toEqual(['c:inne', 'v:inne/a', 'r:r1'])
    expect(all.write.settingsPatch).toEqual({
      categories: { inne: { costs: c(3, 3, 3, 3), variants: [{ id: 'a', name: 'A', place: 'away', costs: null, defaultMin: 15 }, { id: 'b', name: 'B', costs: c(1, 1, 1, 1) }] } }
    })
    expect(all.write.routines).toEqual([{ id: 'r1', costs: null }])

    const changed = settings({ inne: { costs: c(3, 9, 3, 3), variants: [{ id: 'a', name: 'A', costs: c(10, 8, 3, 3) }, { id: 'b', name: 'B', costs: c(1, 1, 1, 1) }] } })
    const part = wizardUndo({ settings: changed, routines: [routine('r1', 'Poranek', null), routines[1]!] }, saved)
    expect(part.kept.map((x) => x.key)).toEqual(['c:inne', 'r:r1'])
    expect(part.restored.map((x) => x.key)).toEqual(['v:inne/a'])
    expect(part.write.settingsPatch).toEqual({ categories: { inne: { variants: [{ id: 'a', name: 'A', costs: null }, { id: 'b', name: 'B', costs: c(1, 1, 1, 1) }] } } })
    expect(part.write.routines).toEqual([])
  })
})
