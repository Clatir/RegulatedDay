/**
 * Ekrany konfiguratora kosztów bez DOM (D725–D729, T3484): stan wiersza listy, filtr i szukanie, klawisze wiersza, zmiany szkicu, teksty
 * pierwszego kroku i podsumowania. Plan (słowa, liczby, podsumowanie) – `shared/engine/costWizard.ts` – tu zastąpiony wiernym zamiennikiem
 * kontraktu (JSDoc), żeby test widoku nie zależał od jego wdrożenia; sam plan ma testy w `tests/unit/engine`.
 */
import { describe, expect, it, vi } from 'vitest'
import type { PoolPatterns, SummaryRow, WizardDraft, WizardItem, WizardScale, WordStep } from '@shared/engine/costWizard'
import type { Costs, Pool } from '@shared/model/categories'

vi.mock('@shared/engine/costWizard', async (orig) => {
  const real = await orig<typeof import('@shared/engine/costWizard')>()
  const value = (scale: WizardScale, w: number): number => (w === 0 ? 0 : (w > 0 ? 1 : -1) * scale[Math.abs(w) - 1]!)
  const entry = (d: WizardDraft, key: string, pool: Pool): number | null => {
    const own = d.values[key]?.[pool]
    if (own != null) return own
    const p = d.patterns[pool]
    for (const s of [p.light, p.heavy, p.regen]) if (s?.key === key) return value(d.scale, s.word)
    return null
  }
  const own = (d: WizardDraft, key: string, pool: Pool): number | null => (d.choices[key] === 'keep' ? null : entry(d, key, pool))
  return {
    ...real,
    ownValue: own,
    wordValue: value,
    wordOf: (scale: WizardScale, v: number): string => {
      if (v === 0) return real.NEUTRAL_WORD
      const i = scale.indexOf(Math.abs(v))
      return i < 0 ? `między słowami (${v})` : v > 0 ? real.COST_WORDS[i]! : real.REGEN_WORDS[i]!
    },
    shownValue: (items: readonly WizardItem[], d: WizardDraft, key: string, pool: Pool): number | null => {
      const own = entry(d, key, pool)
      if (own != null) return own
      const parent = items.find((i) => i.key === key)?.parentKey
      return parent ? entry(d, parent, pool) : null
    },
    scaleFrom: (v: unknown): WizardScale | null =>
      Array.isArray(v) && v.length === 6 && v.every((n, i) => Number.isInteger(n) && n >= 1 && n <= 100 && (i === 0 || n > v[i - 1])) ? (v as unknown as WizardScale) : null
  }
})

const {
  cellOf,
  COPIED_TITLE,
  dayMonth,
  FILTERS,
  groupRows,
  hintMark,
  hintTitle,
  isPattern,
  keyAction,
  leavesRow,
  lengthText,
  matchesQuery,
  movedKey,
  nextLabel,
  patternTicks,
  poolOfStep,
  regenLine,
  rowName,
  rowView,
  sameCellHint,
  saveLabel,
  scaleFieldErrors,
  startOf,
  stepLine,
  stepOfPool,
  summaryTotals,
  typedScale,
  visibleItems,
  withChoice,
  withPattern,
  withoutValue,
  withStep,
  withTick,
  withValue,
  wordLabel,
  wordSteps
} = await import('@renderer/features/costWizard/wizardView')

const SCALE: WizardScale = [3, 6, 10, 15, 25, 40]
const c = (head: number, emotions = 0, senses = 0, body = 0): Costs => ({ head, emotions, senses, body })
const none: PoolPatterns = { light: null, heavy: null, regen: null }
const draft = (over: Partial<WizardDraft> = {}): WizardDraft => ({
  v: 1,
  begun: '2026-11-12T09:00:00.000Z',
  step: 1,
  scale: SCALE,
  patterns: { head: none, emotions: none, senses: none, body: none },
  values: {},
  choices: {},
  unticked: [],
  ...over
})
const item = (key: string, over: Partial<WizardItem> = {}): WizardItem => ({
  key,
  kind: 'category',
  name: key,
  groupId: 'g-praca',
  groupName: 'Praca',
  parentKey: null,
  typicalMin: 60,
  typicalDefault: false,
  current: c(0),
  origin: 'default',
  ...over
})

describe('długość przy nazwie (D724, D732 p. 3)', () => {
  it('minuty, godziny, pół godziny po przecinku, domyślna z dopiskiem', () => {
    expect(lengthText({ typicalMin: 30, typicalDefault: false })).toBe('30 min')
    expect(lengthText({ typicalMin: 60, typicalDefault: false })).toBe('1 h')
    expect(lengthText({ typicalMin: 90, typicalDefault: false })).toBe('1,5 h')
    expect(lengthText({ typicalMin: 120, typicalDefault: false })).toBe('2 h')
    expect(lengthText({ typicalMin: 75, typicalDefault: false })).toBe('1 h 15 min')
    expect(lengthText({ typicalMin: 60, typicalDefault: true })).toBe('1 h (domyślnie)')
  })
})

describe('kroki i teksty', () => {
  it('krok → pula i z powrotem, napisy nagłówka i „Dalej”', () => {
    expect([0, 1, 2, 3, 4, 5].map((s) => poolOfStep(s as 0))).toEqual([null, 'head', 'emotions', 'senses', 'body', null])
    expect(stepOfPool('senses')).toBe(3)
    expect(stepLine(2)).toBe('krok 3 z 6 · Emocje')
    expect(nextLabel(0)).toBe('Dalej: Głowa')
    expect(nextLabel(4)).toBe('Dalej: Podsumowanie')
    expect(nextLabel(5)).toBe('')
  })

  it('data szkicu jako D.MM w Warszawie', () => {
    expect(dayMonth('2026-11-12T09:00:00.000Z')).toBe('12.11')
    expect(dayMonth('2026-12-01T10:00:00.000Z')).toBe('1.12')
    expect(dayMonth('nie data')).toBe('')
  })

  it('słowa wzorców i regeneracji pod skalą', () => {
    expect(wordSteps('light')).toEqual([1, 2, 3, 4, 5, 6])
    expect(wordSteps('regen')).toEqual([-1, -2, -3, -4, -5, -6])
    expect(wordLabel(2)).toBe('lekko')
    expect(wordLabel(-4)).toBe('mocno')
    expect(regenLine(SCALE)).toBe('bardzo słabo −3 · słabo −6 · normalnie −10 · mocno −15 · bardzo mocno −25 · ekstremalnie −40')
  })

  it('„Zapisz N wydarzeń” z odmianą', () => {
    expect([1, 2, 5, 12, 13, 22, 25].map(saveLabel)).toEqual(['Zapisz 1 wydarzenie', 'Zapisz 2 wydarzenia', 'Zapisz 5 wydarzeń', 'Zapisz 12 wydarzeń', 'Zapisz 13 wydarzeń', 'Zapisz 22 wydarzenia', 'Zapisz 25 wydarzeń'])
  })
})

describe('skala wpisana w kroku 1 (D725)', () => {
  it('poprawna skala przechodzi; zły tekst oznacza swoje pole, skala zostaje nieważna', () => {
    expect(typedScale(['3', '6', '10', '15', '25', '40'])).toEqual({ scale: SCALE, wrong: [false, false, false, false, false, false] })
    const bad = typedScale(['3', '6', '6', '15', 'x', '40'])
    expect(bad.scale).toBeNull()
    expect(bad.wrong).toEqual([false, false, true, false, true, false])
  })

  it('puste pole i liczba poza 1…100 są złe; przecinek jak kropka', () => {
    expect(scaleFieldErrors(['', '6', '101', '0', '5', '6'])).toEqual([true, false, true, true, true, false])
    expect(typedScale(['3', '6', '10', '15', '25', '100']).scale).not.toBeNull()
    expect(typedScale(['3', '6', '10', '15', '25', '40,5']).scale).toBeNull()
  })
})

describe('stan wiersza listy puli (D727, D728)', () => {
  const items = [item('c:a'), item('c:man', { origin: 'manual', current: c(8) }), item('v:a/x', { kind: 'variant', parentKey: 'c:a' }), item('c:b')]

  it('nieustawiona: bez kropki, „nieustawione”; start strzałki i kliku z obecnej liczby', () => {
    const v = rowView(items, draft(), items[0]!, 'head')
    expect(v).toMatchObject({ kind: 'unset', value: null, ghost: null, text: 'nieustawione' })
    expect(startOf(v, items[0]!, 'head')).toBe(0)
  })

  it('ustawiona w szkicu: słowo i liczba; „było N” tylko przy ręcznej, gdy liczba inna', () => {
    const d = draft({ values: { 'c:a': { head: 25 }, 'c:man': { head: 12 } } })
    expect(rowView(items, d, items[0]!, 'head')).toMatchObject({ kind: 'set', value: 25, text: 'bardzo ciężko' })
    expect(rowView(items, d, items[1]!, 'head')).toMatchObject({ kind: 'set', value: 12, ghost: 8, text: 'między słowami (12) · było 8' })
    const same = draft({ values: { 'c:man': { head: 8 } } })
    expect(rowView(items, same, items[1]!, 'head').text).not.toContain('było')
  })

  it('wzorzec: ◆ i „wzorzec”; wariant bez własnej liczby – „jak podkategoria” z jej miejsca', () => {
    const d = draft({ patterns: { head: { light: null, heavy: { key: 'c:a', word: 5 }, regen: null }, emotions: none, senses: none, body: none } })
    expect(rowView(items, d, items[0]!, 'head')).toMatchObject({ kind: 'set', value: 25, pattern: true, text: 'bardzo ciężko · wzorzec' })
    const v = rowView(items, d, items[2]!, 'head')
    expect(v).toMatchObject({ kind: 'set', value: 25, pattern: false })
    expect(v.text).toContain('jak podkategoria')
    // W puli, w której podkategoria nic nie ma – wariant też nieustawiony.
    expect(rowView(items, d, items[2]!, 'senses').kind).toBe('unset')
  })

  it('ręczna bez odpowiedzi: przerywane kółko w obecnym miejscu, pytanie „Zostaw / Ustal od nowa”', () => {
    const v = rowView(items, draft(), items[1]!, 'head')
    expect(v).toMatchObject({ kind: 'ask', value: null, ghost: 8, text: 'ustawione ręcznie · było 8' })
    expect(startOf(v, items[1]!, 'head')).toBe(8)
  })

  it('„Zostaw”: wyszarzona, bez suwaka; „Ustal od nowa”: kółko zostaje, liczby jeszcze nie ma', () => {
    expect(rowView(items, draft({ choices: { 'c:man': 'keep' } }), items[1]!, 'head')).toMatchObject({ kind: 'kept', value: null, ghost: 8, text: 'zostaje · 8' })
    expect(rowView(items, draft({ choices: { 'c:man': 'redo' } }), items[1]!, 'head')).toMatchObject({ kind: 'unset', ghost: 8 })
  })

  it('„Zostaw” niezależnie od pochodzenia (jak `keptIn` silnika): wariant „jak podkategoria” ze „Zostaw” z drugiego komputera dalej jest wyszarzony i da się go ustalić od nowa', () => {
    const v = item('v:a/x', { kind: 'variant', parentKey: 'c:a', origin: 'unset', current: c(6) })
    const list = [item('c:a', { current: c(6) }), v]
    const d = draft({ choices: { 'v:a/x': 'keep' }, values: { 'c:a': { head: 12 } } })
    expect(rowView(list, d, v, 'head')).toMatchObject({ kind: 'kept', value: null, ghost: 6, text: 'zostaje · 6' })
    // Liczba z osi zdejmuje „Zostaw” – bez tego silnik ją pominie.
    const redone = withValue(d, v, 'head', 9)
    expect(redone.choices['v:a/x']).toBe('redo')
    expect(rowView(list, redone, v, 'head')).toMatchObject({ kind: 'set', value: 9 })
    // Pozycja bez odpowiedzi i niemanualna – bez wyboru, jak dotąd.
    expect(withValue(draft(), v, 'head', 9).choices).toEqual({})
  })

  it('isPattern: wszystkie trzy miejsca', () => {
    const p: PoolPatterns = { light: { key: 'l', word: 1 }, heavy: { key: 'h', word: 5 }, regen: { key: 'r', word: -3 } }
    expect(['l', 'h', 'r', 'x'].map((k) => isPattern(p, k))).toEqual([true, true, true, false])
  })
})

describe('kreski wzorców na osi (T3541)', () => {
  const list = [item('c:a', { current: c(4) }), item('c:b', { current: c(7) }), item('c:k', { current: c(11) })]
  const patterns = (over: Partial<PoolPatterns>): WizardDraft['patterns'] => ({ head: { light: null, heavy: null, regen: null, ...over }, emotions: none, senses: none, body: none })

  it('jedna kreska na pozycję i miejsce, własny wzorzec wiersza (◆) bez kreski', () => {
    const d = draft({ patterns: patterns({ light: { key: 'c:a', word: 2 }, heavy: { key: 'c:b', word: 5 }, regen: { key: 'c:b', word: -3 } }) })
    expect(patternTicks(list, d, 'head', 'c:zz')).toEqual([
      { slot: 'light', key: 'c:a', value: 6 },
      { slot: 'heavy', key: 'c:b', value: 25 }
    ])
    expect(patternTicks(list, d, 'head', 'c:a').map((t) => t.key)).toEqual(['c:b'])
  })

  it('liczba ze szkicu wygrywa ze słowem; wzorzec ze „Zostaw” stoi tam, gdzie jest teraz', () => {
    const d = draft({ patterns: patterns({ light: { key: 'c:a', word: 2 }, heavy: { key: 'c:k', word: 5 } }), values: { 'c:a': { head: 8 } }, choices: { 'c:k': 'keep' } })
    expect(patternTicks(list, d, 'head', 'c:zz')).toEqual([
      { slot: 'light', key: 'c:a', value: 8 },
      { slot: 'heavy', key: 'c:k', value: 11 }
    ])
  })
})

describe('filtr i szukanie listy (D727, D733)', () => {
  const items = [
    item('c:analiza', { name: 'Analiza', origin: 'manual', current: c(20) }),
    item('c:maile', { name: 'Maile' }),
    item('v:analiza/duza', { kind: 'variant', name: 'Duża łódź', parentKey: 'c:analiza' }),
    item('c:spacer', { name: 'Spacer' })
  ]
  const d = draft({ values: { 'c:maile': { head: 6 } } })
  const keys = (list: WizardItem[]) => list.map((i) => i.key)

  it('wszystkie / nieustawione / ustawione ręcznie', () => {
    expect(FILTERS.map((f) => f.value)).toEqual(['all', 'unset', 'manual'])
    expect(keys(visibleItems(items, d, 'head', 'all', ''))).toEqual(['c:analiza', 'c:maile', 'v:analiza/duza', 'c:spacer'])
    expect(keys(visibleItems(items, d, 'head', 'unset', ''))).toEqual(['c:analiza', 'v:analiza/duza', 'c:spacer'])
    expect(keys(visibleItems(items, d, 'head', 'manual', ''))).toEqual(['c:analiza'])
    // „Zostaw” nie jest „nieustawione”.
    expect(keys(visibleItems(items, { ...d, choices: { 'c:analiza': 'keep' } }, 'head', 'unset', ''))).toEqual(['v:analiza/duza', 'c:spacer'])
  })

  it('szukanie bez ogonków i wielkości liter, każde słowo musi pasować; wariant znajdzie się po nazwie podkategorii', () => {
    expect(keys(visibleItems(items, d, 'head', 'all', 'LODZ'))).toEqual(['v:analiza/duza'])
    expect(keys(visibleItems(items, d, 'head', 'all', 'analiza duza'))).toEqual(['v:analiza/duza'])
    expect(keys(visibleItems(items, d, 'head', 'all', 'analiza'))).toEqual(['c:analiza', 'v:analiza/duza'])
    expect(keys(visibleItems(items, d, 'head', 'all', '  '))).toHaveLength(4)
    expect(keys(visibleItems(items, d, 'head', 'all', 'nie ma'))).toEqual([])
    expect(matchesQuery({ name: 'Łódź' }, '', 'lodz')).toBe(true)
  })

  it('filtr „nieustawione”: wiersz ustawiony w trakcie zostaje, póki jest przypięty (T3540); szukanie dalej obowiązuje', () => {
    const set = draft({ values: { 'c:maile': { head: 6 }, 'c:spacer': { head: 3 } } })
    expect(keys(visibleItems(items, set, 'head', 'unset', ''))).toEqual(['c:analiza', 'v:analiza/duza'])
    expect(keys(visibleItems(items, set, 'head', 'unset', '', ['c:spacer']))).toEqual(['c:analiza', 'v:analiza/duza', 'c:spacer'])
    expect(keys(visibleItems(items, set, 'head', 'unset', 'spacer', ['c:spacer', 'c:maile']))).toEqual(['c:spacer'])
    // Filtr „ustawione ręcznie” przypięcia nie rusza.
    expect(keys(visibleItems(items, set, 'head', 'manual', '', ['c:spacer']))).toEqual(['c:analiza'])
  })

  it('filtr z szukaniem razem', () => {
    expect(keys(visibleItems(items, d, 'head', 'unset', 'analiza'))).toEqual(['c:analiza', 'v:analiza/duza'])
  })

  it('grupy: nagłówek na każdy ciąg, kolejność pozycji zachowana', () => {
    const g = groupRows([item('a'), item('b'), item('c', { groupId: 'g-dom', groupName: 'Dom' }), item('r', { groupId: 'g-rutyny', groupName: 'Rutyny' })])
    expect(g.map((x) => [x.groupName, x.items.map((i) => i.key)])).toEqual([
      ['Praca', ['a', 'b']],
      ['Dom', ['c']],
      ['Rutyny', ['r']]
    ])
  })

  it('nazwa wiersza: wariant z „↳”, bez podkategorii na liście – z jej nazwą', () => {
    const v = item('v:a/x', { kind: 'variant', name: 'trudny', parentKey: 'c:a' })
    expect(rowName(items[0]!, null, false)).toBe('Analiza')
    expect(rowName(v, 'Spotkanie', true)).toBe('↳ trudny')
    expect(rowName(v, 'Spotkanie', false)).toBe('↳ Spotkanie – trudny')
  })
})

describe('znak podpowiedzi na osi (T3531)', () => {
  it('znak tylko, gdy jest ostatnia liczba i wiersz jej już nie pokazuje; podpis z liczbą', () => {
    expect(hintMark(14, null)).toBe(14)
    expect(hintMark(14, 12)).toBe(14)
    expect(hintMark(14, 14)).toBeNull()
    expect(hintMark(null, 14)).toBeNull()
    expect(hintMark(-6, 0)).toBe(-6)
    expect(hintTitle(14)).toBe('ostatnio 14')
    expect(hintTitle(-6)).toBe('ostatnio −6')
  })
})

describe('fokus opuszcza wiersz (T3540)', () => {
  it('w głąb wiersza – nie; poza wiersz – tak; razem z oknem (Alt+Tab: brak celu, dokument bez fokusu) – nie', () => {
    expect(leavesRow(true, true, true)).toBe(false)
    expect(leavesRow(false, true, true)).toBe(true)
    expect(leavesRow(false, false, true)).toBe(true)
    expect(leavesRow(false, true, false)).toBe(true)
    expect(leavesRow(false, false, false)).toBe(false)
  })
})

describe('klawisze wiersza (D727)', () => {
  it('← → o 1, ↑ ↓ następne wydarzenie, reszta i klawisze z Ctrl – nie nasze', () => {
    expect(keyAction('ArrowLeft')).toEqual({ type: 'step', delta: -1 })
    expect(keyAction('ArrowRight')).toEqual({ type: 'step', delta: 1 })
    expect(keyAction('ArrowUp')).toEqual({ type: 'move', delta: -1 })
    expect(keyAction('ArrowDown')).toEqual({ type: 'move', delta: 1 })
    expect(keyAction('Delete')).toEqual({ type: 'clear' })
    expect(keyAction('Backspace')).toEqual({ type: 'clear' })
    expect(keyAction('Delete', { ctrl: true })).toBeNull()
    expect(keyAction('a')).toBeNull()
    expect(keyAction('ArrowLeft', { ctrl: true })).toBeNull()
    expect(keyAction('ArrowDown', { alt: true })).toBeNull()
  })

  it('następny wiersz bez zawijania; nieznany – pierwszy', () => {
    const keys = ['a', 'b', 'c']
    expect(movedKey(keys, 'a', 1)).toBe('b')
    expect(movedKey(keys, 'c', 1)).toBe('c')
    expect(movedKey(keys, 'a', -1)).toBe('a')
    expect(movedKey(keys, 'zz', 1)).toBe('a')
    expect(movedKey([], 'a', 1)).toBeNull()
  })
})

describe('zmiany szkicu', () => {
  it('krok i wzorzec; szkic wejściowy nietknięty', () => {
    const d = draft()
    const d2 = withPattern(withStep(d, 3), 'head', 'regen', { key: 'c:drzemka', word: -4 as WordStep })
    expect(d2.step).toBe(3)
    expect(d2.patterns.head.regen).toEqual({ key: 'c:drzemka', word: -4 })
    expect(d2.patterns.emotions).toBe(d.patterns.emotions)
    expect(d.step).toBe(1)
    expect(withStep(d, 1)).toBe(d)
    expect(withPattern(d2, 'head', 'regen', null).patterns.head.regen).toBeNull()
  })

  it('liczba: ręczna pozycja bez odpowiedzi staje się „Ustal od nowa” (T3484), zwykła nie dostaje wyboru', () => {
    const d = draft()
    const manual = withValue(d, { key: 'c:man', origin: 'manual' }, 'body', 12)
    expect(manual.values['c:man']).toEqual({ body: 12 })
    expect(manual.choices['c:man']).toBe('redo')
    const plain = withValue(d, { key: 'c:a', origin: 'default' }, 'head', 5)
    expect(plain.choices).toEqual({})
    // Liczby innych pul tej pozycji zostają.
    expect(withValue(manual, { key: 'c:man', origin: 'manual' }, 'head', 3).values['c:man']).toEqual({ body: 12, head: 3 })
  })

  it('Delete (T3530): zdejmuje liczbę tej puli, reszta pul i szkic wejściowy bez zmian; wiersz wraca do „nieustawione”', () => {
    const d = draft({ values: { 'c:a': { head: 12, body: 3 }, 'c:b': { head: 5 } } })
    const one = withoutValue(d, 'c:a', 'head')
    expect(one.values['c:a']).toEqual({ body: 3 })
    expect(d.values['c:a']).toEqual({ head: 12, body: 3 })
    const all = withoutValue(one, 'c:a', 'body')
    expect(all.values['c:a']).toBeUndefined()
    expect(all.values['c:b']).toEqual({ head: 5 })
    // Nic do zdjęcia – ten sam szkic (bez zapisu).
    expect(withoutValue(d, 'c:a', 'senses')).toBe(d)
    expect(withoutValue(d, 'c:zz', 'head')).toBe(d)
    const items = [item('c:a')]
    expect(rowView(items, all, items[0]!, 'head')).toMatchObject({ kind: 'unset', value: null })
  })

  it('„Zostaw” zdejmuje liczby tej pozycji, „Ustal od nowa” je zostawia', () => {
    const d = draft({ values: { 'c:man': { head: 12 } }, choices: { 'c:man': 'redo' } })
    const kept = withChoice(d, 'c:man', 'keep')
    expect(kept.values['c:man']).toBeUndefined()
    expect(kept.choices['c:man']).toBe('keep')
    expect(withChoice(kept, 'c:man', 'redo').choices['c:man']).toBe('redo')
    expect(withChoice(d, 'c:man', 'redo').values['c:man']).toEqual({ head: 12 })
  })

  it('odznaczanie wiersza podsumowania', () => {
    const d = withTick(draft(), 'c:a', false)
    expect(d.unticked).toEqual(['c:a'])
    expect(withTick(d, 'c:a', false).unticked).toEqual(['c:a'])
    expect(withTick(d, 'c:a', true).unticked).toEqual([])
  })
})

describe('podsumowanie (D729)', () => {
  it('komórka „5 → 5” (T3536): podpowiedź, na ile idzie podkategoria; inne komórki bez podpowiedzi (T3545)', () => {
    const base = item('c:a')
    const variant = item('v:a/x', { kind: 'variant', parentKey: 'c:a', baseKey: 'c:a', origin: 'unset' })
    const list = [base, variant]
    const mk = (it: WizardItem, before: number, after: number, changed: Pool[]): SummaryRow => ({ key: it.key, name: it.name, kind: it.kind, before: c(before), after: c(after), changed, copied: [], kept: false, writes: true, source: 'x' })
    const rows = [mk(base, 5, 10, ['head']), mk(variant, 5, 5, ['head'])]
    expect(sameCellHint(rows[1]!, rows, list, 'head')).toBe('zostaje – podkategoria idzie na 10')
    // Zmiana prawdziwa, pula bez zmiany i pozycja bez bazy – bez podpowiedzi.
    expect(sameCellHint(rows[0]!, rows, list, 'head')).toBeNull()
    expect(sameCellHint(rows[1]!, rows, list, 'body')).toBeNull()
    expect(sameCellHint(mk(item('c:z'), 5, 5, ['head']), rows, list, 'head')).toBeNull()
    // Baza z ujemną liczbą – znak minus jak wszędzie.
    const neg = [mk(base, 5, -6, ['head']), mk(variant, 5, 5, ['head'])]
    expect(sameCellHint(neg[1]!, neg, list, 'head')).toBe('zostaje – podkategoria idzie na −6')
  })

  const row = (key: string, changed: Pool[], writes: boolean): SummaryRow => ({ key, name: key, kind: 'category', before: c(1), after: c(2), changed, copied: [], kept: false, writes, source: 'podkategoria' })
  it('komórka puli skopiowanej z bazy (T3548): znacznik i podpowiedź, osobno od zmiany', () => {
    const row: SummaryRow = { key: 'v:a/x', name: 'x', kind: 'variant', before: c(5, 4), after: c(10, 4), changed: ['head'], copied: ['emotions'], kept: false, writes: true, source: 'wariant' }
    expect(cellOf(row, 'head')).toEqual({ changed: true, copied: false, before: 5, after: 10 })
    expect(cellOf(row, 'emotions')).toEqual({ changed: false, copied: true, before: 4, after: 4 })
    expect(cellOf(row, 'senses')).toMatchObject({ changed: false, copied: false })
    expect(COPIED_TITLE).toBe('przestaje dziedziczyć z podkategorii')
  })

  it('razem: tylko wiersze, które się zapisują', () => {
    expect(summaryTotals([row('a', ['head', 'body'], true), row('b', ['head'], false), row('c', ['senses'], true)])).toEqual({ events: 2, changes: 3 })
    expect(summaryTotals([])).toEqual({ events: 0, changes: 0 })
  })
})

describe('podpis pod tabelą podsumowania', () => {
  it('razem N wydarzeń, M zmian liczb – z odmianą', async () => {
    const { totalsText } = await import('@renderer/features/costWizard/wizardView')
    expect(totalsText({ events: 14, changes: 31 })).toBe('razem 14 wydarzeń, 31 zmian liczb')
    expect(totalsText({ events: 1, changes: 1 })).toBe('razem 1 wydarzenie, 1 zmiana liczby')
    expect(totalsText({ events: 3, changes: 2 })).toBe('razem 3 wydarzenia, 2 zmiany liczb')
  })
})
