/**
 * D662 – the default length of a subcategory and a variant (`defaultMin`, T3096): its reading from the dated settings, the list of variants written whole by
 * this version, the length of a new block (`newBlockMin`, T3099) and of a block whose choice changes (`chosenLength`, T3098), the source of a block's length
 * (`lengthSourceOf`, T3097); D663 – a routine's steps scaled to a length (`scaleSteps`, T3130, T3131).
 */
import { describe, expect, it } from 'vitest'
import { lengthReaches, lengthSourceOf, lengthSourceLabel } from '@shared/engine/costSource'
import { templateBlockId } from '@shared/engine/createDay'
import { chosenLength, NEW_BLOCK_MIN, newBlockMin } from '@shared/engine/planEdit'
import { defaultMinOf } from '@shared/model/categories'
import { addVariant, changeVariant, variantsPatch } from '@shared/model/categoryTree'
import { planBlock, type PlanBlock, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { scaleSteps, type Routine, type RoutineStep } from '@shared/model/routines'
import { settingsOn, type SettingsChange } from '@shared/model/settings'

const TODAY = '2026-11-18'
const rd = rdFrom({})
const change = (patch: Record<string, unknown>, from = '2026-11-01', made = 1): SettingsChange => ({ id: `c${made}`, from, at: null, made, patch })
const on = (changes: SettingsChange[], date = TODAY) => settingsOn([...rd.settings, ...changes], date).categories
const steps = (...mins: number[]): RoutineStep[] => mins.map((min, i) => ({ id: `s${i}`, name: `krok ${i + 1}`, min }))
const minsOf = (r: RoutineStep[] | string) => (typeof r === 'string' ? r : r.map((s) => s.min))

describe('długość domyślna w ustawieniach (D662, T3096)', () => {
  it('podkategoria: wpis z datą ustawia, null zdejmuje, brak pola zostawia; poza zakresem – sprzed', () => {
    const set = change({ categories: { analiza: { defaultMin: 90 } } })
    expect(on([set]).analiza!.defaultMin).toBe(90)
    expect(on([set], '2026-10-31').analiza!.defaultMin).toBeUndefined()
    expect(on([set, change({ categories: { analiza: { costs: { head: 4 } } } }, '2026-11-05', 2)]).analiza!.defaultMin).toBe(90)
    expect(on([set, change({ categories: { analiza: { defaultMin: null } } }, '2026-11-05', 2)]).analiza!.defaultMin).toBeUndefined()
    expect(on([set, change({ categories: { analiza: { defaultMin: 2 } } }, '2026-11-05', 2)]).analiza!.defaultMin).toBe(90)
  })

  it('wariant: własna długość, null – jak podkategoria; lista zapisana tą wersją niesie ją dalej (`entryOf`)', () => {
    const v = on([]).regeneracja!.variants[0]!
    const list = changeVariant(on([]).regeneracja!.variants, v.id, { defaultMin: 20 })!
    const withLength = on([change(variantsPatch('regeneracja', list))])
    expect(withLength.regeneracja!.variants.find((x) => x.id === v.id)!.defaultMin).toBe(20)
    // Another change of the list (a cost of another variant): the default length stays.
    const other = withLength.regeneracja!.variants.find((x) => x.id !== v.id)!
    const again = changeVariant(withLength.regeneracja!.variants, other.id, { name: 'Inna nazwa' })!
    expect(again.find((x) => x.id === v.id)!.defaultMin).toBe(20)
    const off = changeVariant(withLength.regeneracja!.variants, v.id, { defaultMin: null })!
    expect(on([change(variantsPatch('regeneracja', list)), change(variantsPatch('regeneracja', off), '2026-11-05', 2)]).regeneracja!.variants.find((x) => x.id === v.id)!.defaultMin).toBeUndefined()
    expect(changeVariant(on([]).regeneracja!.variants, v.id, { defaultMin: 3 })).toBeNull()
    expect(addVariant([], { id: 'n', name: 'Nowy', defaultMin: 45 })).toEqual([{ id: 'n', name: 'Nowy', defaultMin: 45 }])
  })

  it('`defaultMinOf`: własna wariantu, inaczej podkategorii', () => {
    const v = on([]).regeneracja!.variants[0]!
    const cats = on([change({ categories: { regeneracja: { defaultMin: 30 } } }), change(variantsPatch('regeneracja', changeVariant(on([]).regeneracja!.variants, v.id, { defaultMin: 15 })!), '2026-11-01', 2)])
    expect(defaultMinOf(cats.regeneracja, v.id)).toBe(15)
    expect(defaultMinOf(cats.regeneracja, null)).toBe(30)
    expect(defaultMinOf(cats.regeneracja, cats.regeneracja!.variants.find((x) => x.id !== v.id)!.id)).toBe(30)
    expect(defaultMinOf(undefined, null)).toBeUndefined()
  })
})

describe('nowy blok i zmiana wyboru (D662, T3098, T3099)', () => {
  const cats = on([change({ categories: { analiza: { defaultMin: 90 }, nauka: { defaultMin: 45 } } })])
  const b = (o: Partial<PlanBlock>) => ({ categoryId: 'inne', variantId: null, durationMin: NEW_BLOCK_MIN, ...o })

  it('nowy blok: długość domyślna podkategorii, bez niej – 60 min', () => {
    expect(newBlockMin(cats, 'analiza')).toBe(90)
    expect(newBlockMin(cats, 'inne')).toBe(60)
  })

  it('zmiana podkategorii: długość, którą dał poprzedni wybór (60 albo jego domyślna) – nowa domyślna; ustawiona ręcznie – zostaje; nowy wybór bez domyślnej – zostaje', () => {
    expect(chosenLength(b({}), { categoryId: 'analiza', variantId: null }, cats)).toBe(90)
    expect(chosenLength(b({ categoryId: 'analiza', durationMin: 90 }), { categoryId: 'nauka', variantId: null }, cats)).toBe(45)
    expect(chosenLength(b({ durationMin: 75 }), { categoryId: 'analiza', variantId: null }, cats)).toBeUndefined()
    expect(chosenLength(b({ categoryId: 'analiza', durationMin: 90 }), { categoryId: 'inne', variantId: null }, cats)).toBeUndefined()
    expect(chosenLength(b({ categoryId: 'analiza', durationMin: 90 }), { categoryId: 'analiza', variantId: null }, cats)).toBeUndefined()
  })
})

describe('źródło długości bloku (D662, D663, T3097)', () => {
  const tpl: Template = { id: 'zwykly', name: 'Dzień zwykły', dayType: 'zwykly', weekdays: [], archived: false, versions: [{ from: '2026-11-01', blocks: [planBlock({ id: 'b1', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template' })], budgetMin: null, maxMin: null }] }
  const routine: Routine = { id: 'r1', name: 'Poranek', normal: steps(10, 20), worse: [], archived: false }
  const o = { templates: [tpl], routines: [routine], categories: on([]), rd }
  const own = (x: Partial<PlanBlock> = {}) => ({ ...planBlock({ id: 'x', categoryId: 'analiza', startMin: 600, durationMin: 60 }), ...x })
  const v = on([]).regeneracja!.variants[0]!

  it('szablon → rutyna (bez własnych kroków) → wariant → podkategoria; słowa przycisku', () => {
    expect(lengthSourceOf({ ...own(), id: templateBlockId(TODAY, 'zwykly', 'b1'), origin: 'template', sourceId: 'b1' }, TODAY, o)).toMatchObject({ kind: 'template' })
    expect(lengthSourceOf(own({ categoryId: 'rutyny', routine: 'r1' }), TODAY, o)).toMatchObject({ kind: 'routine', name: 'Poranek' })
    expect(lengthSourceOf(own({ categoryId: 'rutyny', routine: 'r1', steps: [{ id: 'a', name: 'własny', min: 5, done: false }] as unknown as PlanBlock['steps'] }), TODAY, o)).toMatchObject({ kind: 'category', categoryId: 'rutyny' })
    expect(lengthSourceOf(own({ categoryId: 'regeneracja', variantId: v.id }), TODAY, o)).toMatchObject({ kind: 'variant', variantId: v.id })
    expect(lengthSourceOf(own(), TODAY, o)).toMatchObject({ kind: 'category', categoryId: 'analiza' })
    expect(lengthSourceLabel('category', 'Analiza')).toBe('Zapisz długość na stałe w podkategorii „Analiza”')
    expect(lengthSourceLabel('routine', 'Poranek')).toBe('Zapisz długość na stałe w rutynie „Poranek”')
  })

  it('przegląd 2: wariant w archiwum bez własnej długości – podkategoria (z własną – bez przycisku); blok zadania z rutyną – nie rutyna', () => {
    const cats = on([])
    const archived = (defaultMin?: number) => ({ ...cats, regeneracja: { ...cats.regeneracja!, variants: cats.regeneracja!.variants.map((x) => (x.id === v.id ? { ...x, archived: true, ...(defaultMin ? { defaultMin } : {}) } : x)) } })
    expect(lengthSourceOf(own({ categoryId: 'regeneracja', variantId: v.id }), TODAY, { ...o, categories: archived() })).toMatchObject({ kind: 'category', categoryId: 'regeneracja' })
    expect(lengthSourceOf(own({ categoryId: 'regeneracja', variantId: v.id }), TODAY, { ...o, categories: archived(20) })).toBeNull()
    expect(lengthSourceOf({ ...own({ categoryId: 'rutyny', routine: 'r1' }), task: 't1' }, TODAY, o)).toMatchObject({ kind: 'category', categoryId: 'rutyny' })
  })

  it('przegląd 3: rutyna bez kroków w wersji dnia – źródło dalej (wariant, potem podkategoria); wersja „gorsza” z krokami – rutyna', () => {
    const empty: Routine = { ...routine, normal: [], worse: [] }
    const block = own({ categoryId: 'rutyny', routine: 'r1' })
    expect(lengthSourceOf(block, TODAY, { ...o, routines: [empty] })).toMatchObject({ kind: 'category', categoryId: 'rutyny' })
    const worseOnly: Routine = { ...routine, normal: [], worse: steps(5, 5) }
    expect(lengthSourceOf(block, TODAY, { ...o, routines: [worseOnly] })).toMatchObject({ kind: 'category' })
    expect(lengthSourceOf(block, TODAY, { ...o, routines: [worseOnly], version: 'worse' })).toMatchObject({ kind: 'routine', name: 'Poranek' })
  })

  it('przegląd 3: zapis „od dziś” sięga dnia bloku (lustro `sourceReaches`) – późniejszy wpis z datą przed dniem bloku go nadpisuje', () => {
    const at = Date.parse('2026-11-18T12:00:00Z')
    const category = { kind: 'category' as const, name: 'Analiza', categoryId: 'analiza' }
    const later = [...rd.settings, change({ categories: { analiza: { defaultMin: 45 } } }, '2026-11-21', 9)]
    // Today and before – always; a day before the later entry – reaches; on and after its date – not.
    expect(lengthReaches(later, category, 50, TODAY, TODAY, at)).toBe(true)
    expect(lengthReaches(later, category, 50, '2026-11-20', TODAY, at)).toBe(true)
    expect(lengthReaches(later, category, 50, '2026-11-25', TODAY, at)).toBe(false)
    expect(lengthReaches(rd.settings, category, 50, '2026-11-25', TODAY, at)).toBe(true)
    // A variant: a later list with another length of it writes over the write too.
    const variant = { kind: 'variant' as const, name: v.name, categoryId: 'regeneracja', variantId: v.id }
    const list = [...rd.settings, change(variantsPatch('regeneracja', changeVariant(on([]).regeneracja!.variants, v.id, { defaultMin: 40 })!), '2026-11-21', 9)]
    expect(lengthReaches(list, variant, 25, '2026-11-20', TODAY, at)).toBe(true)
    expect(lengthReaches(list, variant, 25, '2026-11-25', TODAY, at)).toBe(false)
  })

  it('bez źródła: seria, bufor, warstwa, sesja, rutyna w archiwum', () => {
    expect(lengthSourceOf(own({ origin: 'series', sourceId: 's' }), TODAY, o)).toBeNull()
    expect(lengthSourceOf(own({ origin: 'decompress' }), TODAY, o)).toBeNull()
    expect(lengthSourceOf(own({ origin: 'lecture', sourceId: 'w' }), TODAY, o)).toBeNull()
    const sessionKind = Object.entries(on([])).find(([, r]) => r?.kind === 'session')![0]
    expect(lengthSourceOf(own({ categoryId: sessionKind }), TODAY, o)).toBeNull()
    expect(lengthSourceOf(own({ categoryId: 'rutyny', routine: 'r1' }), TODAY, { ...o, routines: [{ ...routine, archived: true }] })).toBeNull()
  })
})

describe('kroki rutyny proporcjonalnie (D663, T3130, T3131)', () => {
  it('proporcje w pełnych minutach, suma – nowa długość; kolejność i nazwy zostają', () => {
    expect(minsOf(scaleSteps(steps(10, 20, 30), 120))).toEqual([20, 40, 60])
    const r = scaleSteps(steps(10, 20, 30), 45) as RoutineStep[]
    expect(r.map((s) => s.min)).toEqual([8, 15, 22])
    expect(r.map((s) => s.name)).toEqual(['krok 1', 'krok 2', 'krok 3'])
  })

  it('reszta – największe reszty, remis – wcześniejszy krok', () => {
    // 10·7/60 = 1,17; 20·7/60 = 2,33; 30·7/60 = 3,5 → 1, 2, 3 i reszta 1 do 3,5.
    expect(minsOf(scaleSteps(steps(10, 20, 30), 7))).toEqual([1, 2, 4])
    expect(minsOf(scaleSteps(steps(10, 10), 15))).toEqual([8, 7])
    expect(minsOf(scaleSteps(steps(10, 10, 10), 20))).toEqual([7, 7, 6])
  })

  it('krok najmniej 1 min: podniesiony do 1 – minuta z kroku o najmniejszej reszcie (remis – późniejszy)', () => {
    expect(minsOf(scaleSteps(steps(1, 100), 10))).toEqual([1, 9])
    expect(minsOf(scaleSteps(steps(1, 1, 100), 5))).toEqual([1, 1, 3])
  })

  it('odmowy: mniej minut niż kroków, krok ponad 240 min, brak kroków', () => {
    expect(scaleSteps(steps(10, 20, 30), 2)).toBe('rutyna ma 3 kroki – najkrócej 3 min.')
    expect(scaleSteps(steps(10, 20, 30, 1, 1), 4)).toBe('rutyna ma 5 kroków – najkrócej 5 min.')
    expect(scaleSteps(steps(10), 300)).toBe('krok „krok 1” wyszedłby 300 min – najdłużej 240.')
    expect(scaleSteps([], 30)).toBe('rutyna nie ma kroków.')
  })

  it('przegląd 1: krok podniesiony do minimum nie dostaje drugiej minuty z reszty ([9, 15, 16] → 4 = [1, 1, 2])', () => {
    expect(minsOf(scaleSteps(steps(9, 15, 16), 4))).toEqual([1, 1, 2])
  })

  it('przegląd 1: krok dłuższy na wejściu nigdy nie dostaje mniej minut niż krótszy (dane losowe, stałe ziarno)', () => {
    // A small linear congruential generator – the same numbers on every run.
    let seed = 20261130
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed % n
    }
    for (let k = 0; k < 400; k++) {
      const mins = Array.from({ length: 1 + next(8) }, () => 1 + next(120))
      const total = mins.length + next(300)
      const r = scaleSteps(steps(...mins), total)
      if (typeof r === 'string') continue
      expect(r.reduce((s, x) => s + x.min, 0)).toBe(total)
      for (let i = 0; i < mins.length; i++) for (let j = 0; j < mins.length; j++) if (mins[i]! > mins[j]!) expect(r[i]!.min, `${mins} → ${total}`).toBeGreaterThanOrEqual(r[j]!.min)
    }
  })

  it('suma zawsze równa długości (różne kroki i długości)', () => {
    for (const mins of [[5, 7, 11, 13], [1, 1, 1, 1, 1, 50], [30], [3, 3, 3, 3, 3, 3, 3]])
      for (const total of [mins.length, mins.length + 1, 17, 59, 100, 200]) {
        const r = scaleSteps(steps(...mins), total)
        if (typeof r === 'string') continue
        expect(r.reduce((s, x) => s + x.min, 0)).toBe(total)
        expect(r.every((x) => x.min >= 1)).toBe(true)
      }
  })
})
