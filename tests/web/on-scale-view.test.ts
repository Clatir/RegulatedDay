/**
 * „Pokaż na skali” bez DOM (D734, D735, T3561): lista innych wydarzeń (bez wiersza celu), liczby wiersza (zawsze to, co ma teraz, zmiana nad tym),
 * licznik zakładki, wybór „Tylko ten blok” / źródło i klucz pozycji, z której blok bierze koszt.
 */
import { describe, expect, it } from 'vitest'
import type { PoolPatterns, WizardItem, WizardScale } from '@shared/engine/costWizard'
import { onScalePlan, type OnScaleTarget, type OnScaleValues } from '@shared/engine/onScale'
import type { CategoryRules, Costs } from '@shared/model/categories'
import type { Routine } from '@shared/model/routines'
import {
  asksChoice,
  blockSourceKey,
  defaultChoice,
  formCosts,
  NO_VALUES,
  onScaleTitle,
  otherItems,
  pickedValue,
  poolChanges,
  feltKeyOf,
  followedSource,
  savedChoice,
  scaleDraft,
  scaleRowView,
  selfChanged,
  shownScale,
  sourceChoiceText,
  sourceItem,
  tabText,
  withScaleValue
} from '@renderer/features/costWizard/onScaleView'

const SCALE: WizardScale = [3, 6, 10, 15, 25, 40]
const c = (head: number, emotions = 0, senses = 0, body = 0): Costs => ({ head, emotions, senses, body })
const none: PoolPatterns = { light: null, heavy: null, regen: null }
const item = (key: string, over: Partial<WizardItem> = {}): WizardItem => ({
  key,
  kind: key.startsWith('v:') ? 'variant' : key.startsWith('r:') ? 'routine' : 'category',
  name: key,
  groupId: 'g',
  groupName: 'Praca',
  parentKey: null,
  typicalMin: 60,
  typicalDefault: false,
  current: c(10),
  origin: 'manual',
  ...over
})
const ITEMS = [item('c:praca', { name: 'Praca', current: c(15, 5) }), item('v:praca/mail', { name: 'Mail', parentKey: 'c:praca', baseKey: 'c:praca', origin: 'unset', current: c(15, 5) }), item('r:rano', { name: 'Poranna', current: c(3) })]
const ROW = item('b:day:2026-12-02::blk', { name: 'Blok', current: c(20), origin: 'manual' })
const BLOCK: OnScaleTarget = { kind: 'block', where: 'day', ref: '2026-12-02', version: null, blockId: 'blk', name: 'Blok', sourceKey: 'c:praca', costs: c(20), own: true, typicalMin: 90 }
const empty = (): OnScaleValues => ({ self: {}, others: {} })

describe('lista innych wydarzeń', () => {
  it('otherItems wyrzuca tylko te pozycje, które okno pomija (pozycja celu, źródło bloku, edytowana pozycja formularza); nowa rzecz widzi wszystkie', () => {
    expect(otherItems({ kind: 'item', key: 'c:praca' }, ITEMS).map((i) => i.key)).toEqual(['v:praca/mail', 'r:rano'])
    expect(otherItems(BLOCK, ITEMS).map((i) => i.key)).toEqual(['v:praca/mail', 'r:rano'])
    expect(otherItems({ kind: 'form', name: 'Nowa', costs: c(0), sourceKey: null, typicalMin: 60 }, ITEMS)).toHaveLength(3)
    expect(otherItems({ kind: 'form', name: 'x', costs: c(0), sourceKey: 'r:rano', typicalMin: 60 }, ITEMS).map((i) => i.key)).toEqual(['c:praca', 'v:praca/mail'])
  })

  it('formularz nowego wariantu podkategorii nie pokazuje jej wariantów (T3575): `variantsOf`', () => {
    const form = (over: object) => ({ kind: 'form' as const, name: 'Nowy', costs: c(0), sourceKey: null, typicalMin: 60, ...over })
    expect(otherItems(form({ variantsOf: 'c:praca' }), ITEMS).map((i) => i.key)).toEqual(['c:praca', 'r:rano'])
    // ✎ wariantu: lista podkategorii z klucza edytowanej pozycji.
    expect(otherItems(form({ sourceKey: 'v:praca/mail' }), ITEMS).map((i) => i.key)).toEqual(['c:praca', 'r:rano'])
  })

  it('tytuł okna: „Na skali: nazwa”, bez nazwy – „bez nazwy”', () => {
    expect(onScaleTitle('Praca głęboka')).toBe('Na skali: Praca głęboka')
    expect(onScaleTitle('  ')).toBe('Na skali: bez nazwy')
  })
})

describe('liczby wiersza', () => {
  it('bez zmiany: kropka tam, gdzie wydarzenie jest teraz, bez kółka „było”', () => {
    const d = scaleDraft(SCALE, null, ROW, NO_VALUES, '2026-12-02T08:00:00.000Z')
    const v = scaleRowView(ROW, NO_VALUES, ITEMS[0]!, 'head', d)
    expect(v).toMatchObject({ kind: 'set', value: 15, ghost: null })
    expect(v.text).toBe('ciężko')
  })

  it('zmieniony: kropka na nowej liczbie, przerywane kółko na dawnej, „było N”; cel – przez `self`', () => {
    const values = withScaleValue(withScaleValue(empty(), ROW, 'c:praca', 'head', 25), ROW, ROW.key, 'head', 6)
    const d = scaleDraft(SCALE, null, ROW, values, '2026-12-02T08:00:00.000Z')
    expect(scaleRowView(ROW, values, ITEMS[0]!, 'head', d)).toMatchObject({ value: 25, ghost: 15, text: 'bardzo ciężko · było 15' })
    expect(scaleRowView(ROW, values, ROW, 'head', d)).toMatchObject({ value: 6, ghost: 20 })
  })

  it('wariant bez własnego kosztu idzie za podkategorią ruszoną w oknie, póki nie ma własnej liczby', () => {
    const values = withScaleValue(empty(), ROW, 'c:praca', 'head', 25)
    const mail = ITEMS[1]!
    expect(shownScale(ROW, values, mail, 'head')).toBe(25)
    expect(shownScale(ROW, values, mail, 'emotions')).toBe(5)
    const d = scaleDraft(SCALE, null, ROW, values, '2026-12-02T08:00:00.000Z')
    expect(scaleRowView(ROW, values, mail, 'head', d).text).toBe('bardzo ciężko · jak podkategoria · było 15')
    expect(scaleRowView(ROW, NO_VALUES, mail, 'head', d).text).toContain('jak podkategoria')
    const own = withScaleValue(values, ROW, 'v:praca/mail', 'head', 3)
    expect(shownScale(ROW, own, mail, 'head')).toBe(3)
  })

  it('blok bez własnego kosztu mówi, od czego zależy: „jak wariant”, „jak rutyna”, „jak podkategoria”', () => {
    const d = scaleDraft(SCALE, null, ROW, NO_VALUES, '2026-12-02T08:00:00.000Z')
    for (const [base, word] of [['v:praca/mail', 'jak wariant'], ['r:rano', 'jak rutyna'], ['c:praca', 'jak podkategoria']] as const) {
      const row = item('b:x', { origin: 'unset', baseKey: base, current: c(10) })
      expect(scaleRowView(row, NO_VALUES, row, 'head', d).text).toContain(word)
    }
  })

  it('cel-blok z zapisem do źródła: pozycje bez własnego kosztu, idące za źródłem, pokazują liczby, które plan naprawdę zapisze (T3601, T3615)', () => {
    // 30,4 zaokrąglone do 30, 150 przycięte do 100, pula równa obecnej (emocje 0) – bez zmiany, więc nie idzie do źródła.
    const values = { self: { head: 30.4, emotions: 0, senses: 150 }, others: {} }
    const follow = followedSource(BLOCK, 'source', onScalePlan(BLOCK, ITEMS, values, 'source').self, ROW)!
    expect(follow).toEqual({ key: 'c:praca', pools: { head: 30, senses: 100 } })
    const mail = ITEMS[1]!
    expect(shownScale(ROW, values, mail, 'head', follow)).toBe(30)
    expect(shownScale(ROW, values, mail, 'senses', follow)).toBe(100)
    expect(shownScale(ROW, values, mail, 'emotions', follow)).toBe(5)
    expect(shownScale(ROW, values, mail, 'head', null)).toBe(15)
    // Z własnym kosztem albo za inną bazą – bez zmiany.
    expect(shownScale(ROW, values, item('v:x/y', { origin: 'manual', current: c(7), baseKey: 'c:praca' }), 'head', follow)).toBe(7)
    expect(shownScale(ROW, values, item('v:x/z', { origin: 'unset', current: c(7), baseKey: 'c:inna' }), 'head', follow)).toBe(7)
    const d = scaleDraft(SCALE, null, ROW, values, '2026-12-02T08:00:00.000Z')
    expect(scaleRowView(ROW, values, mail, 'head', d, follow)).toMatchObject({ value: 30, ghost: 15 })
  })

  it('liczby bloku równe obecnym nie idą do źródła – wiersze za źródłem zostają jak są (T3615)', () => {
    const values = { self: { head: 20 }, others: {} }
    const follow = followedSource(BLOCK, 'source', onScalePlan(BLOCK, ITEMS, values, 'source').self, ROW)!
    expect(follow.pools).toEqual({})
    expect(shownScale(ROW, values, ITEMS[1]!, 'head', follow)).toBe(15)
  })

  it('wzorzec z podpowiedzi to romb: `pattern` z wzorców szkicu', () => {
    const hint = { saved: '2026-11-01T10:00:00.000Z', patterns: { head: { light: null, heavy: { key: 'c:praca', word: 5 as const }, regen: null }, emotions: none, senses: none, body: none }, values: {} }
    const d = scaleDraft(SCALE, hint, ROW, NO_VALUES, '2026-12-02T08:00:00.000Z')
    expect(scaleRowView(ROW, NO_VALUES, ITEMS[0]!, 'head', d).pattern).toBe(true)
    expect(scaleRowView(ROW, NO_VALUES, ITEMS[2]!, 'head', d).pattern).toBe(false)
  })

  it('szkic dla wspólnych funkcji niesie liczby innych pod ich kluczami i liczby celu pod kluczem wiersza celu', () => {
    const values = withScaleValue(withScaleValue(empty(), ROW, 'r:rano', 'body', 2), ROW, ROW.key, 'head', 6)
    const d = scaleDraft(SCALE, null, ROW, values, '2026-12-02T08:00:00.000Z')
    expect(d.values).toEqual({ 'r:rano': { body: 2 }, [ROW.key]: { head: 6 } })
    expect(d.scale).toEqual(SCALE)
  })
})

describe('zmiany liczb', () => {
  it('withScaleValue ustawia, zdejmuje (null) i sprząta pusty wpis', () => {
    const a = withScaleValue(empty(), ROW, 'r:rano', 'head', 8)
    expect(pickedValue(a, ROW, 'r:rano', 'head')).toBe(8)
    const b = withScaleValue(a, ROW, 'r:rano', 'head', null)
    expect(b.others).toEqual({})
    expect(withScaleValue(withScaleValue(empty(), ROW, ROW.key, 'head', 1), ROW, ROW.key, 'head', null).self).toEqual({})
  })

  it('licznik zakładki liczy wydarzenia przesunięte w tej puli (cel też); liczba jak teraz nie jest zmianą', () => {
    let values = withScaleValue(empty(), ROW, 'r:rano', 'head', 8)
    values = withScaleValue(values, ROW, ROW.key, 'head', 20)
    expect(poolChanges(ROW, ITEMS, values, 'head')).toBe(1)
    values = withScaleValue(values, ROW, ROW.key, 'head', 21)
    expect(poolChanges(ROW, ITEMS, values, 'head')).toBe(2)
    expect(poolChanges(ROW, ITEMS, values, 'body')).toBe(0)
    expect(tabText('Głowa', 2)).toBe('Głowa · 2')
    expect(tabText('Głowa', 0)).toBe('Głowa')
  })

  it('selfChanged i formCosts: liczby formularza po „Zapisz” – co miał, pule ruszone nad tym', () => {
    expect(selfChanged(ROW, empty())).toBe(false)
    expect(selfChanged(ROW, { self: { head: 20 }, others: {} })).toBe(false)
    const v = { self: { head: 6, body: 2 }, others: {} }
    expect(selfChanged(ROW, v)).toBe(true)
    expect(formCosts(ROW, v)).toEqual(c(6, 0, 0, 2))
  })
})

describe('wybór dla bloku (D734)', () => {
  it('domyślnie „Tylko ten blok”, gdy blok ma własny koszt, inaczej źródło; pozycja i formularz – blok', () => {
    expect(defaultChoice(BLOCK)).toBe('block')
    expect(defaultChoice({ ...BLOCK, own: false })).toBe('source')
    expect(defaultChoice({ kind: 'item', key: 'c:praca' })).toBe('block')
  })

  it('pytanie o miejsce liczb pojawia się dopiero, gdy liczby celu się zmieniły i źródło jest na liście', () => {
    expect(asksChoice(BLOCK, ITEMS, ROW, empty())).toBe(false)
    expect(asksChoice(BLOCK, ITEMS, ROW, { self: { head: 5 }, others: {} })).toBe(true)
    expect(asksChoice({ ...BLOCK, sourceKey: 'c:gone' }, ITEMS, ROW, { self: { head: 5 }, others: {} })).toBe(false)
    expect(asksChoice({ kind: 'item', key: 'c:praca' }, ITEMS, ROW, { self: { head: 5 }, others: {} })).toBe(false)
  })

  it('bez źródła na liście zapisuje się sam blok, niezależnie od wyboru', () => {
    expect(savedChoice(BLOCK, ITEMS, 'source', true)).toBe('source')
    expect(savedChoice({ ...BLOCK, sourceKey: 'c:gone' }, ITEMS, 'source', true)).toBe('block')
    expect(sourceItem(BLOCK, ITEMS)?.name).toBe('Praca')
  })

  it('wybór ukryty (liczby wróciły na miejsce): zapis z domyślnego, nie z zapamiętanego wyboru (T3600)', () => {
    expect(savedChoice(BLOCK, ITEMS, 'source', false)).toBe('block')
    expect(savedChoice({ ...BLOCK, own: false }, ITEMS, 'block', false)).toBe('source')
  })

  it('źródło, do którego idą liczby bloku, jest „śledzone” tylko przy zapisie do źródła (T3601)', () => {
    const self = c(21)
    expect(followedSource(BLOCK, 'source', self, ROW)).toEqual({ key: 'c:praca', pools: { head: 21 } })
    expect(followedSource(BLOCK, 'block', self, ROW)).toBeNull()
    expect(followedSource({ kind: 'item', key: 'c:praca' }, 'source', self, ROW)).toBeNull()
  })

  it('znak „faktycznie” celu: pozycja – jej klucz, blok i formularz – pozycja, z której biorą koszt; nowa rzecz – żaden (T3616)', () => {
    expect(feltKeyOf({ kind: 'item', key: 'c:praca' })).toBe('c:praca')
    expect(feltKeyOf(BLOCK)).toBe('c:praca')
    expect(feltKeyOf({ kind: 'form', name: 'x', costs: c(0), sourceKey: 'v:praca/mail', typicalMin: 60 })).toBe('v:praca/mail')
    expect(feltKeyOf({ kind: 'form', name: 'Nowa', costs: c(0), sourceKey: null, typicalMin: 60 })).toBeNull()
    // Nowy blok z bazą: znak bazy; edytowana pozycja ma pierwszeństwo.
    expect(feltKeyOf({ kind: 'form', name: 'Nowy blok', costs: c(0), sourceKey: null, typicalMin: 60, base: 'v:praca/mail' })).toBe('v:praca/mail')
    expect(feltKeyOf({ kind: 'form', name: 'x', costs: c(0), sourceKey: 'c:praca', typicalMin: 60, base: 'v:praca/mail' })).toBe('c:praca')
  })

  it('napis źródła: podkategoria, wariant albo rutyna – „wszystkie bloki bez własnego kosztu”', () => {
    expect(sourceChoiceText({ key: 'c:praca', name: 'Praca' })).toBe('Podkategoria Praca – wszystkie bloki bez własnego kosztu')
    expect(sourceChoiceText({ key: 'v:praca/mail', name: 'Mail' })).toBe('Wariant Mail – wszystkie bloki bez własnego kosztu')
    expect(sourceChoiceText({ key: 'r:rano', name: 'Poranna' })).toBe('Rutyna Poranna – wszystkie bloki bez własnego kosztu')
  })
})

describe('klucz pozycji, z której blok bierze koszt (D512)', () => {
  const rules = (variants: CategoryRules['variants'] = [], kind = 'other'): CategoryRules => ({ cls: 'work', kind, place: 'computer', costs: c(1), variants }) as unknown as CategoryRules
  const routine = (id: string, costs: Costs | null): Routine => ({ id, name: id, normal: [], worse: [], archived: false, ...(costs ? { costs } : {}) }) as unknown as Routine
  const cats = { praca: rules([{ id: 'mail', name: 'Mail', costs: c(2) } as never, { id: 'inne', name: 'Inne' } as never]), rutyna: rules([], 'routine') }

  it('podkategoria, gdy blok nie ma wariantu z kosztem ani rutyny z kosztem', () => {
    expect(blockSourceKey({ categoryId: 'praca', variantId: null, routine: null }, cats, [])).toBe('c:praca')
    expect(blockSourceKey({ categoryId: 'praca', variantId: 'inne', routine: null }, cats, [])).toBe('c:praca')
  })

  it('wariant z własnym kosztem', () => {
    expect(blockSourceKey({ categoryId: 'praca', variantId: 'mail', routine: null }, cats, [])).toBe('v:praca/mail')
  })

  it('rutyna z kosztem – tylko w podkategorii rodzaju „rutyna”; bez kosztu rutyny – dalej wariant / podkategoria', () => {
    expect(blockSourceKey({ categoryId: 'rutyna', variantId: null, routine: 'rano' }, cats, [routine('rano', c(3))])).toBe('r:rano')
    expect(blockSourceKey({ categoryId: 'rutyna', variantId: null, routine: 'rano' }, cats, [routine('rano', null)])).toBe('c:rutyna')
    expect(blockSourceKey({ categoryId: 'praca', variantId: 'mail', routine: 'rano' }, cats, [routine('rano', c(3))])).toBe('v:praca/mail')
  })
})
