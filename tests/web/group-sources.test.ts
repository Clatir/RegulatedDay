/**
 * D657 without a DOM (T3093, T3094): the entry „Zapisz koszty na stałe w źródłach” of the menu „Zmień N bloków” (right after „Koszt…”, only where the screen
 * gives it; off with the reason when nothing is to be written), the reasons in its tooltip (`sourcesWhy`), the words of the line (`sourcesLineText`) and the
 * selection read with the window's data (`sourcesFrom`).
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { MenuEntry } from '@renderer/components/ContextMenu'
import { blockMenu, SOURCES_LABEL, type BlockMenuOn, type MenuBlock, type MenuCtx } from '@renderer/features/plan/groupMenu'
import { sourcesFrom, sourcesLineText, sourcesWhy } from '@renderer/features/plan/groupSources'
import { sourcePlace, SOURCE_WHERE, type SourceSave } from '@shared/engine/costSource'
import type { DataView } from '@shared/api'
import { rdFrom } from '@shared/model/rd'
import { useData } from '@renderer/store/data'

const CTX: MenuCtx = { groups: [], variantsOf: () => [], kindOf: () => 'other', routines: [] }
const b = (id: string): MenuBlock => ({ id, categoryId: 'analiza', variantId: null, routine: null, costs: { head: 3, emotions: 1, senses: 1, body: 0 }, state: 'open', movable: true })
const ON: BlockMenuOn = { action: () => undefined, cost: () => undefined, moveTo: () => undefined }
const ids = (entries: readonly MenuEntry[]) => entries.map((e) => (e.kind === 'separator' ? '|' : e.testId))
const entry = (entries: readonly MenuEntry[]) => entries.find((e) => e.kind !== 'separator' && e.testId === 'block-menu-cost-sources')
const C = { head: 5, emotions: 1, senses: 1, body: 0 }
const save = (kind: SourceSave['source']['kind'], name: string, keys = [name], place = { key: `${kind}|${name}`, text: `w ${SOURCE_WHERE[kind]} „${name}”` }): SourceSave => ({ target: `${kind}|${name}`, source: { kind, name } as SourceSave['source'], costs: C, date: '2026-11-18', keys, place })

afterEach(() => useData.setState({ view: null }))

describe('pozycja menu (D657, T3094)', () => {
  it('zaraz po „Koszt…”, tylko gdy ekran ją daje; wyłączona z powodem w podpowiedzi', () => {
    let ran = 0
    const on = blockMenu([b('a'), b('b')], CTX, { ...ON, sources: { run: () => void ran++ } })
    const list = ids(on)
    expect(list.indexOf('block-menu-cost-sources')).toBe(list.indexOf('block-menu-cost') + 1)
    const e = entry(on)!
    expect(e).toMatchObject({ label: SOURCES_LABEL })
    if (e.kind === undefined && 'onPick' in e) e.onPick!()
    expect(ran).toBe(1)
    expect(entry(blockMenu([b('a')], CTX, ON))).toBeUndefined()
    expect(entry(blockMenu([b('a')], CTX, { ...ON, sources: { run: () => undefined, why: 'powód' } }))).toMatchObject({ label: SOURCES_LABEL, disabled: 'powód' })
  })

  it('powód według pominiętych: bez zmiany / bez własnego kosztu, minione, bez źródła, różne koszty, mieszane', () => {
    expect(sourcesWhy([{ why: 'bez zmiany' }, { why: 'bez zmiany w dniu' }])).toBe('Żaden z zaznaczonych bloków nie ma kosztu zmienionego w swoim dniu')
    expect(sourcesWhy([{ why: 'miniony' }, { why: 'zdjęty' }, { why: 'nie do zmiany' }])).toBe('Kosztu tych bloków już nie zmienisz (minione, skończone albo zdjęte z planu)')
    expect(sourcesWhy([{ why: 'bez kosztu' }])).toBe('Żaden z zaznaczonych bloków nie ma kosztu do zapisania (bez kosztu)')
    expect(sourcesWhy([{ why: 'bez źródła' }])).toBe('Te bloki nie mają źródła kosztu (seria, bufor, blok poza planem albo rzecz w archiwum)')
    expect(sourcesWhy([{ why: 'różne koszty' }, { why: 'różne koszty' }])).toBe('Bloki jednego źródła mają różne koszty – zapisz je pojedynczo w okienku kosztu')
    expect(sourcesWhy([{ why: 'bez źródła' }, { why: 'późniejsza zmiana' }])).toBe('Żaden z zaznaczonych bloków nie ma kosztu do zapisania (bez źródła, późniejsza zmiana)')
  })
})

describe('linia (D657, T3093)', () => {
  it('„Zapisano 3 koszty: 2 w szablonie „Dzień zwykły”, 1 w podkategorii „Analiza” · pominięto 2: bez zmiany, różne koszty · 1 niezapisany”', () => {
    expect(sourcesLineText([save('template', 'Dzień zwykły'), save('template', 'Dzień zwykły'), save('category', 'Analiza')], ['bez zmiany', 'różne koszty'], 1)).toBe(
      'Zapisano 3 koszty: 2 w szablonie „Dzień zwykły”, 1 w podkategorii „Analiza” · pominięto 2: bez zmiany, różne koszty · 1 niezapisany'
    )
    expect(sourcesLineText([save('routine', 'Poranek')], [])).toBe('Zapisano 1 koszt: 1 w rutynie „Poranek”')
  })

  it('przegląd 1, uwaga 6: obie połowy liczą bloki – dwa bloki jednego bloku szablonu z tym samym kosztem to „2 koszty: 2 w szablonie”', () => {
    expect(sourcesLineText([save('template', 'X', ['a', 'b'])], ['bez zmiany'])).toBe('Zapisano 2 koszty: 2 w szablonie „X” · pominięto 1: bez zmiany')
    expect(sourcesLineText([save('template', 'X', ['a', 'b']), save('category', 'Analiza')], [], 2)).toBe('Zapisano 3 koszty: 2 w szablonie „X”, 1 w podkategorii „Analiza” · 2 niezapisane')
  })

  it('przegląd 2, uwaga 6: dwa warianty jednej nazwy w dwóch podkategoriach – dwa miejsca, z nazwą podkategorii; dwa bloki jednego szablonu – jedno miejsce', () => {
    const rd = rdFrom({})
    const krotka = (categoryId: string) => sourcePlace({ kind: 'variant', name: 'Krótka', categoryId, variantId: 'krotka' }, rd)
    expect(krotka('analiza')).toEqual({ key: 'variant|analiza|krotka', text: `w wariancie „Krótka” (${rd.categories.analiza!.name})` })
    const tpl = { kind: 'template', name: 'X', template: { id: 't' }, version: { from: '2026-11-01' }, block: { id: 'b' } } as unknown as SourceSave['source']
    expect(sourcePlace(tpl, rd)).toEqual({ key: 'template|t', text: 'w szablonie „X”' })
    const line = sourcesLineText([save('variant', 'Krótka', ['a'], krotka('analiza')), save('variant', 'Krótka', ['b'], krotka('nauka')), save('template', 'X', ['c'], { key: 'template|t', text: 'w szablonie „X”' }), save('template', 'X', ['d'], { key: 'template|t', text: 'w szablonie „X”' })], [])
    expect(line).toBe(`Zapisano 4 koszty: 1 w wariancie „Krótka” (${rd.categories.analiza!.name}), 1 w wariancie „Krótka” (${rd.categories.nauka!.name}), 2 w szablonie „X”`)
  })

  it('dane okna: dziś z widoku, kategorie dnia raz na dzień (dziś – w tej chwili)', () => {
    useData.setState({ rd: rdFrom({}), templates: [], routines: [], view: { today: '2026-11-18' } as unknown as DataView })
    const f = sourcesFrom(Date.UTC(2026, 10, 18, 10))
    expect(f.today).toBe('2026-11-18')
    expect(f.categoriesOn('2026-11-18')).toBe(f.categoriesOn('2026-11-18'))
    expect(f.categoriesOn('2026-11-20').analiza).toBeDefined()
  })
})
