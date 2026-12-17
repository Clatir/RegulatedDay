// @vitest-environment jsdom
/**
 * D662, D663 in the window: the panel's „Zapisz długość na stałe w <źródło>” for a subcategory, a variant and a routine (`blockLengthSource`, T3097, T3131 –
 * when it shows, the length read from the day, the saves with „Cofnij”), the panel's change of the subcategory with the default length (`BlockEditor
 * lengthByChoice`, T3098), the window of a new block of „Tydzień” (T3099) and the field „Długość domyślna” (T3132).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, RawRecord } from '@shared/api'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import type { Routine } from '@shared/model/routines'
import { settingsOn, type RulesSettings } from '@shared/model/settings'
import { BlockEditor } from '@renderer/features/plan/BlockEditor'
import { blockLengthSource, saveVariantLength, variantLengthUntil } from '@renderer/features/plan/lengthSourceSave'
import { freshPlace, lengthByChoiceOf } from '@renderer/features/today/blockDraft'
import { moreDraft, rangedPick } from '@renderer/features/week/DayGrid'
import { block as specBlock, lm, Scenario } from '../unit/engine/dsl'
import { variantsPatch, changeVariant } from '@shared/model/categoryTree'
import { DefaultLengthField } from '@renderer/features/settings/categoryFields'
import { saveVariants, saveVariantsOutcome } from '@renderer/features/settings/categoryTreeEdits'
import { saveSettingsFrom, saveSettingsFromOutcome } from '@renderer/features/settings/settingsStore'
import { NewBlockPopover, newBlockStart } from '@renderer/features/week/NewBlockPopover'
import { rememberNewBlockCategory } from '@renderer/features/plan/lastCategory'
import { installEscape } from '@renderer/lib/escape'
import { saveRecord, tryUpdateRecord, useData } from '@renderer/store/data'
import { closeToast, patchBlockDraft, setBlockDraft, useUi } from '@renderer/store/ui'

const records = new Map<string, RawRecord>()
vi.mock('@renderer/store/data', async (orig) => ({
  ...(await orig<typeof import('@renderer/store/data')>()),
  tryUpdateRecord: vi.fn(async (rel: string, fn: (raw: RawRecord) => RawRecord | null) => {
    const before = records.get(rel)
    if (!before) return []
    const after = fn({ ...before })
    if (after) records.set(rel, after)
    return [{ status: 'applied' }]
  }),
  saveRecord: vi.fn(async () => [{ status: 'applied' }])
}))
vi.mock('@renderer/features/settings/settingsStore', async (orig) => ({ ...(await orig<typeof import('@renderer/features/settings/settingsStore')>()), saveSettingsFrom: vi.fn(async () => true), saveSettingsFromOutcome: vi.fn(async () => ({ saved: true, snapshot: true })) }))
vi.mock('@renderer/features/settings/categoryTreeEdits', async (orig) => ({ ...(await orig<typeof import('@renderer/features/settings/categoryTreeEdits')>()), saveVariants: vi.fn(async () => true), saveVariantsOutcome: vi.fn(async () => ({ saved: true, snapshot: true })) }))
vi.mock('@renderer/features/week/weekActions', async (orig) => ({ ...(await orig<typeof import('@renderer/features/week/weekActions')>()), addWeekBlocks: vi.fn(async () => ({ saved: [], failed: [], pending: [], unknown: false, push: null })) }))

const TODAY = '2026-11-18'
const rd = rdFrom({})
/** The settings with „Analiza” 90 min by default (and „Nauka” 45). */
const withDefaults = (): RulesSettings => {
  const s = settingsOn(rd.settings, TODAY)
  return { ...s, categories: { ...s.categories, analiza: { ...s.categories.analiza!, defaultMin: 90 }, nauka: { ...s.categories.nauka!, defaultMin: 45 } } }
}
const routine: Routine = { id: 'r1', name: 'Poranek', normal: [{ id: 'a', name: 'Prysznic', min: 10 }, { id: 'b', name: 'Śniadanie', min: 20 }], worse: [], archived: false }
const lastToast = () => useUi.getState().toasts.at(-1)!
/** Today's file with the block `b` of `length` minutes (what the save reads in its turn). */
const dayWith = (b: PlanBlock) => {
  ;(window as unknown as { rd: unknown }).rd = { dayData: vi.fn(async (date: string) => ({ date, dayFile: { schema: 1, date, blocks: [b] }, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false })) }
}

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
  Element.prototype.scrollIntoView ??= () => undefined
})
beforeEach(() => {
  records.clear()
  vi.mocked(saveSettingsFromOutcome).mockClear().mockImplementation(async (patch) => ({ saved: (typeof patch === 'function' ? patch({ schema: 1 }) : patch) != null, snapshot: true }))
  vi.mocked(saveVariantsOutcome)
    .mockClear()
    .mockImplementation(async (cat, change) => ({ saved: change(settingsOn(rd.settings, TODAY).categories[cat]?.variants ?? []) != null, snapshot: true }))
  vi.mocked(saveSettingsFrom).mockClear()
  vi.mocked(saveVariants).mockClear()
  vi.mocked(saveRecord).mockClear()
  vi.mocked(tryUpdateRecord).mockClear()
  useData.setState({ rd, templates: [], routines: [routine], view: { today: TODAY, computers: [], problems: [] } as unknown as DataView })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  for (const t of useUi.getState().toasts) closeToast(t.id)
})
const q = <T extends HTMLElement = HTMLElement>(id: string) => document.body.querySelector<T>(`[data-testid="${id}"]`)
const render = async (el: ReturnType<typeof createElement>) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
}
const pick = (select: HTMLSelectElement, value: string) =>
  act(() => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
const typeLeave = (input: HTMLInputElement, v: string) =>
  act(() => {
    input.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.blur()
  })
const own = (o: Partial<PlanBlock> = {}): PlanBlock => planBlock({ id: 'x', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'user', ...o })
const lookup = (categories = settingsOn(rd.settings, TODAY).categories) => ({ templates: [], routines: [routine], categories, rd })

describe('„Zapisz długość na stałe w <źródło>” – inne niż szablon (D662, D663, T3097)', () => {
  it('kiedy przycisk: długość inna niż domyślna źródła (też gdy jej brak); równa, ustawiona przez wariant – bez', () => {
    expect(blockLengthSource(own(), TODAY, TODAY, lookup())).toMatchObject({ kind: 'category', name: 'Analiza', minutes: undefined })
    expect(blockLengthSource(own({ durationMin: 90 }), TODAY, TODAY, lookup(withDefaults().categories))).toBeNull()
    expect(blockLengthSource(own({ byVariant: true }), TODAY, TODAY, lookup())).toBeNull()
    expect(blockLengthSource(own({ categoryId: 'rutyny', routine: 'r1', durationMin: 30 }), TODAY, TODAY, lookup())).toBeNull()
    expect(blockLengthSource(own({ categoryId: 'rutyny', routine: 'r1', durationMin: 45 }), TODAY, TODAY, lookup())).toMatchObject({ kind: 'routine', minutes: 30 })
  })

  it('podkategoria: długość z dnia (pole zapisane przed kliknięciem) od dziś; „Cofnij” – długość sprzed (brak – null), tylko gdy nadal ta zapisana', async () => {
    dayWith(own({ durationMin: 75 }))
    const s = blockLengthSource(own({ durationMin: 50 }), TODAY, TODAY, lookup())!
    expect(await s.save()).toBe(true)
    const [patch, when] = vi.mocked(saveSettingsFromOutcome).mock.calls[0]!
    expect(typeof patch === 'function' ? patch({ schema: 1 }) : patch).toEqual({ categories: { analiza: { defaultMin: 75 } } })
    expect(when).toMatchObject({ from: TODAY })
    expect(lastToast().text).toBe('Zapisano długość 1 h 15 min na stałe w podkategorii „Analiza” od dziś')
    await act(async () => void (await lastToast().action!.run()))
    const [undo] = vi.mocked(saveSettingsFrom).mock.calls.at(-1)!
    const at75 = { schema: 1, settings: [{ id: 'w', from: TODAY, at: null, made: 1, patch: { categories: { analiza: { defaultMin: 75 } } } }] }
    expect(typeof undo === 'function' ? undo(at75) : undo).toEqual({ categories: { analiza: { defaultMin: null } } })
    expect(typeof undo === 'function' ? undo({ schema: 1 }) : undo).toBeNull()
  })

  it('wariant: lista wariantów od dziś z jego długością domyślną', async () => {
    const v = settingsOn(rd.settings, TODAY).categories.regeneracja!.variants[0]!
    dayWith(own({ categoryId: 'regeneracja', variantId: v.id, durationMin: 25 }))
    const s = blockLengthSource(own({ categoryId: 'regeneracja', variantId: v.id, durationMin: 25 }), TODAY, TODAY, lookup())!
    expect(s.kind).toBe('variant')
    expect(await s.save()).toBe(true)
    const [cat, change] = vi.mocked(saveVariantsOutcome).mock.calls[0]!
    expect(cat).toBe('regeneracja')
    expect(change(settingsOn(rd.settings, TODAY).categories.regeneracja!.variants)!.find((x) => x.id === v.id)).toMatchObject({ defaultMin: 25 })
    expect(lastToast().text).toBe(`Zapisano długość 25 min na stałe w wariancie „${v.name}” od dziś`)
  })

  it('rutyna (D663): kroki wersji proporcjonalnie w rekordzie, „Cofnij” – rekord sprzed; za krótko – odmowa, nic', async () => {
    records.set('routines/r1.json', { schema: 1, id: 'r1', name: 'Poranek', normal: routine.normal, worse: [], extra: 'zostaje' })
    dayWith(own({ categoryId: 'rutyny', routine: 'r1', durationMin: 45 }))
    const s = blockLengthSource(own({ categoryId: 'rutyny', routine: 'r1', durationMin: 45 }), TODAY, TODAY, lookup())!
    expect(await s.save()).toBe(true)
    expect(records.get('routines/r1.json')).toMatchObject({ normal: [{ id: 'a', min: 15 }, { id: 'b', min: 30 }], extra: 'zostaje' })
    expect(lastToast().text).toBe('Zapisano długość 45 min na stałe w rutynie „Poranek” – kroki proporcjonalnie')
    await act(async () => void (await lastToast().action!.run()))
    expect(saveRecord).toHaveBeenCalledWith('routines/r1.json', expect.objectContaining({ normal: [expect.objectContaining({ min: 15 }), expect.objectContaining({ min: 30 })] }), expect.objectContaining({ normal: routine.normal }))
    dayWith(own({ categoryId: 'rutyny', routine: 'r1', durationMin: 1 }))
    records.set('routines/r1.json', { schema: 1, id: 'r1', name: 'Poranek', normal: routine.normal, worse: [] })
    expect(await blockLengthSource(own({ categoryId: 'rutyny', routine: 'r1', durationMin: 1 }), TODAY, TODAY, lookup())!.save()).toBe(false)
    expect(lastToast().text).toBe('Nie zapisano: rutyna ma 2 kroki – najkrócej 2 min.')
    expect(records.get('routines/r1.json')).toMatchObject({ normal: routine.normal })
  })
})

describe('zmiana podkategorii w panelu z długością domyślną (D662, T3098)', () => {
  const names = () => ({ rd, settings: withDefaults(), routines: [routine], requests: [] })
  const mount = async (block: PlanBlock, lengthByChoice: boolean) => {
    const onChange = vi.fn((_p: Partial<PlanBlock>) => undefined)
    await render(createElement(BlockEditor, { block, plan: [], names: names(), computers: [], onChange, onClose: () => undefined, lengthByChoice }))
    return onChange
  }

  it('blok definiowany tutaj z długością, którą dał poprzedni wybór (60) – nowa podkategoria z długością domyślną; z „Analizy” (90) do „Nauki” – 45', async () => {
    const onChange = await mount(own({ categoryId: 'inne', durationMin: 60 }), true)
    pick(q<HTMLSelectElement>('block-category')!, 'analiza')
    expect(onChange).toHaveBeenLastCalledWith({ categoryId: 'analiza', variantId: null, durationMin: 90 })
    act(() => root?.unmount())
    document.body.innerHTML = ''
    const again = await mount(own({ categoryId: 'analiza', durationMin: 90 }), true)
    pick(q<HTMLSelectElement>('block-category')!, 'nauka')
    expect(again).toHaveBeenLastCalledWith({ categoryId: 'nauka', variantId: null, durationMin: 45 })
  })

  it('długość ustawiona ręcznie albo blok spoza tego miejsca (`lengthByChoice` nie) – długość zostaje', async () => {
    const onChange = await mount(own({ categoryId: 'inne', durationMin: 75 }), true)
    pick(q<HTMLSelectElement>('block-category')!, 'analiza')
    expect(onChange).toHaveBeenLastCalledWith({ categoryId: 'analiza', variantId: null })
    act(() => root?.unmount())
    document.body.innerHTML = ''
    const other = await mount(own({ categoryId: 'inne', durationMin: 60 }), false)
    pick(q<HTMLSelectElement>('block-category')!, 'analiza')
    expect(other).toHaveBeenLastCalledWith({ categoryId: 'analiza', variantId: null })
  })
})

describe('D662 przegląd 1', () => {
  it('uwaga 1: szkic z przeciągniętego zakresu – jego długość jest Twoja: zmiana podkategorii jej nie rusza; szkic Ctrl+N i Twój blok – rusza', async () => {
    setBlockDraft(TODAY, own({ categoryId: 'inne', durationMin: 60 }), true, true)
    const ranged = useUi.getState().blockDraft!
    expect(ranged.ranged).toBe(true)
    expect(lengthByChoiceOf(ranged.block, ranged)).toBe(false)
    setBlockDraft(TODAY, own({ categoryId: 'inne', durationMin: 60 }), true)
    expect(lengthByChoiceOf(own(), useUi.getState().blockDraft!)).toBe(true)
    expect(lengthByChoiceOf(own({ origin: 'user' }), null)).toBe(true)
    expect(lengthByChoiceOf(own({ origin: 'template' }), null)).toBe(false)
    setBlockDraft(TODAY, null)
    // The panel of a draft of 60 min dragged: „Analiza” (90 by default) keeps the 60.
    const onChange = vi.fn((_p: Partial<PlanBlock>) => undefined)
    await render(createElement(BlockEditor, { block: own({ categoryId: 'inne', durationMin: 60 }), plan: [], names: { rd, settings: withDefaults(), routines: [routine], requests: [] }, computers: [], onChange, onClose: () => undefined, lengthByChoice: lengthByChoiceOf(own(), { ranged: true }) }))
    pick(q<HTMLSelectElement>('block-category')!, 'analiza')
    expect(onChange).toHaveBeenLastCalledWith({ categoryId: 'analiza', variantId: null })
  })

  it('uwaga 3: późniejsza lista wariantów z inną długością (np. „od jutra”) – zapis „od dziś do DD.MM”, a ta sama długość dalej – „od dziś”', async () => {
    const regen = settingsOn(rd.settings, TODAY).categories.regeneracja!
    const v = regen.variants[0]!
    // A later list „od jutra” with another length of it (40 min): the whole list from 2026-11-21.
    const later = { id: 'later', from: '2026-11-21', at: null, made: 2, patch: variantsPatch('regeneracja', changeVariant(regen.variants, v.id, { defaultMin: 40 })!) }
    expect(variantLengthUntil([...rd.settings, later], TODAY, 'regeneracja', v.id, 25)).toBe('2026-11-21')
    const same = { ...later, patch: variantsPatch('regeneracja', changeVariant(regen.variants, v.id, { defaultMin: 25 })!) }
    expect(variantLengthUntil([...rd.settings, same], TODAY, 'regeneracja', v.id, 25)).toBeNull()
    useData.setState({ rd: { ...rd, settings: [...rd.settings, later] } })
    expect(await saveVariantLength('regeneracja', v.id, v.name, 25, TODAY)).toBe(true)
    expect(lastToast().text).toBe(`Zapisano długość 25 min na stałe w wariancie „${v.name}” od dziś do 20.11`)
  })

  it('uwaga 4: okienko nowego bloku zaczyna od podkategorii zapamiętanej i jej długości domyślnej – Ctrl+N szuka wolnego miejsca tej długości', () => {
    const s = withDefaults()
    const cats = { ...s, categories: { ...s.categories, inne: { ...s.categories.inne!, defaultMin: 30 } } }
    expect(newBlockStart({ rd, settings: cats })).toEqual({ categoryId: 'inne', length: 30 })
    expect(newBlockStart({ rd, settings: settingsOn(rd.settings, TODAY) })).toEqual({ categoryId: 'inne', length: 60 })
  })

  it('D1077: ostatnio użyta podkategoria (ta sama pamięć dla „Dziś” i „Tygodnia”) daje podkategorię i jej długość domyślną; zniknęła – „Inne”', () => {
    const s = withDefaults()
    const cats = { ...s, categories: { ...s.categories, analiza: { ...s.categories.analiza!, defaultMin: 90 } } }
    try {
      rememberNewBlockCategory('analiza')
      expect(newBlockStart({ rd, settings: cats })).toEqual({ categoryId: 'analiza', length: 90 })
      expect(freshPlace(new Scenario({ date: '2026-11-13', plan: [] }).state('08:05'), { isToday: true, nowMin: lm('08:05'), wakeMin: 4 * 60 }, cats.categories, 'analiza').durationMin).toBe(90)
      rememberNewBlockCategory('nie-ma-takiej')
      expect(newBlockStart({ rd, settings: cats }).categoryId).toBe('inne')
    } finally {
      localStorage.removeItem('rd.newBlockCategory')
    }
  })

  it('T6198: zapamiętana kategoria sesji – w „Szablonach” (`noSession`) nowy blok zaczyna jako „Inne”; dni (Dziś, Tydzień, 3 dni) ją zostawiają', () => {
    const s = withDefaults()
    expect(s.categories.sesja?.kind).toBe('session')
    try {
      rememberNewBlockCategory('sesja')
      expect(newBlockStart({ rd, settings: s }, { noSession: true })).toEqual({ categoryId: 'inne', length: 60 })
      expect(newBlockStart({ rd, settings: s }).categoryId).toBe('sesja')
    } finally {
      localStorage.removeItem('rd.newBlockCategory')
    }
  })

  it('uwaga 5: kroki rutyny zapisane po surowych krokach pliku – zmienia się tylko `min`, nieznane pole kroku zostaje', async () => {
    records.set('routines/r1.json', { schema: 1, id: 'r1', name: 'Poranek', normal: [{ id: 'a', name: 'Prysznic', min: 10, note: 'zostaje' }, { id: 'b', name: 'Śniadanie', min: 20 }], worse: [] })
    dayWith(own({ categoryId: 'rutyny', routine: 'r1', durationMin: 45 }))
    expect(await blockLengthSource(own({ categoryId: 'rutyny', routine: 'r1', durationMin: 45 }), TODAY, TODAY, lookup())!.save()).toBe(true)
    expect(records.get('routines/r1.json')!.normal).toEqual([{ id: 'a', name: 'Prysznic', min: 15, note: 'zostaje' }, { id: 'b', name: 'Śniadanie', min: 30 }])
  })

  it('uwaga 6: „Cofnij” długości podkategorii po 04:00 – wpis od dnia, który jest wtedy', async () => {
    dayWith(own({ durationMin: 75 }))
    await blockLengthSource(own({ durationMin: 50 }), TODAY, TODAY, lookup())!.save()
    useData.setState({ view: { today: '2026-11-19', computers: [], problems: [] } as unknown as DataView })
    await act(async () => void (await lastToast().action!.run()))
    expect(vi.mocked(saveSettingsFrom).mock.calls.at(-1)![1]).toMatchObject({ from: '2026-11-19' })
  })
})

describe('D662 przegląd 2', () => {
  const regen = () => settingsOn(rd.settings, TODAY).categories.regeneracja!

  it('uwaga 1: zmiana nazwy „od jutra” bez klucza długości (dziedziczy) – zwykłe „od dziś”; jawne null – „od dziś do”', async () => {
    const v = regen().variants[0]!
    const rename = { id: 'later', from: '2026-11-21', at: null, made: 2, patch: variantsPatch('regeneracja', changeVariant(regen().variants, v.id, { name: 'Nowa nazwa' })!) }
    expect(variantLengthUntil([...rd.settings, rename], TODAY, 'regeneracja', v.id, 25)).toBeNull()
    // The variant not in the later list: as before too.
    const without = { ...rename, patch: { categories: { regeneracja: { variants: [] } } } }
    expect(variantLengthUntil([...rd.settings, without], TODAY, 'regeneracja', v.id, 25)).toBeNull()
    const off = { ...rename, patch: { categories: { regeneracja: { variants: [{ id: v.id, name: v.name, defaultMin: null }] } } } }
    expect(variantLengthUntil([...rd.settings, off], TODAY, 'regeneracja', v.id, 25)).toBe('2026-11-21')
    useData.setState({ rd: { ...rd, settings: [...rd.settings, rename] } })
    expect(await saveVariantLength('regeneracja', v.id, v.name, 25, TODAY)).toBe(true)
    expect(lastToast().text).toBe(`Zapisano długość 25 min na stałe w wariancie „${v.name}” od dziś`)
  })

  it('uwaga 2: „Więcej” okienka „Tygodnia” z przeciągniętego zakresu – szkic zostaje swój: podkategoria z domyślną nie rusza jego 60 min', async () => {
    moreDraft(TODAY, own({ categoryId: 'inne', durationMin: 60 }), true)
    const d = useUi.getState().blockDraft!
    expect(d).toMatchObject({ intended: true, ranged: true })
    const onChange = vi.fn((_p: Partial<PlanBlock>) => undefined)
    await render(createElement(BlockEditor, { block: d.block, plan: [], names: { rd, settings: withDefaults(), routines: [routine], requests: [] }, computers: [], onChange, onClose: () => undefined, lengthByChoice: lengthByChoiceOf(d.block, d) }))
    pick(q<HTMLSelectElement>('block-category')!, 'analiza')
    expect(onChange).toHaveBeenLastCalledWith({ categoryId: 'analiza', variantId: null })
    moreDraft(TODAY, own(), false)
    expect(useUi.getState().blockDraft!.ranged).toBeUndefined()
    setBlockDraft(TODAY, null)
  })

  it('uwaga 3: Ctrl+N / „+ Blok” w „Dziś” – wolne miejsce tej długości, którą blok dostanie (domyślna „Inne obowiązki”)', () => {
    // Blocks 08:00–10:00 and 10:45–12:15: a gap of 45 min – a block of 30 min fits there, one of 60 only after them.
    const day = new Scenario({ date: '2026-11-13', plan: [specBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 120, origin: 'user' }), specBlock({ id: 'b', cat: 'analiza', at: '10:45', min: 90, origin: 'user' })] })
    const where = { isToday: true, nowMin: lm('08:05'), wakeMin: day.snapshot.wakeMin }
    const state = day.state('08:05')
    const cats = state.settings.categories
    const hour = freshPlace(state, where, cats)
    expect(hour.durationMin).toBe(60)
    expect(hour.startMin).toBeGreaterThanOrEqual(lm('12:15'))
    const half = freshPlace(state, where, { ...cats, inne: { ...cats.inne!, defaultMin: 30 } })
    expect(half.durationMin).toBe(30)
    expect(half.startMin).toBeGreaterThanOrEqual(lm('10:00'))
    expect(half.startMin + 30).toBeLessThanOrEqual(lm('10:45'))
  })
})

describe('D662 przegląd 3', () => {
  it('uwaga 1: blok z zakresu po pierwszym zapisie – długość dalej Twoja, dopóki panel go pokazuje (`rangedId`); inny blok – zwykły', () => {
    expect(lengthByChoiceOf(own(), null, 'x')).toBe(false)
    expect(lengthByChoiceOf(own({ id: 'y' }), null, 'x')).toBe(true)
    expect(lengthByChoiceOf(own(), null, null)).toBe(true)
    // The field committed in the draft (its first save) keeps it made from a range.
    setBlockDraft(TODAY, own(), true, true)
    patchBlockDraft(TODAY, { name: 'Zakres' })
    expect(useUi.getState().blockDraft).toMatchObject({ ranged: true, touched: true, block: { name: 'Zakres' } })
    setBlockDraft(TODAY, null)
  })

  it('uwaga 2: przeciągnięcie bez ruchu w pionie (`flat`, tylko przez dni) – jak klik: długość nie jest Twoja; zakres w pionie – Twoja; klik – nie', async () => {
    expect(rangedPick({ startMin: 600, endMin: 660, flat: true }, true)).toBe(false)
    expect(rangedPick({ startMin: 600, endMin: 690 }, true)).toBe(true)
    expect(rangedPick({ startMin: 600, endMin: 660 }, false)).toBe(false)
    // The window of such a drag (dragged, not ranged): the default length of its subcategory, `chosenLength` on.
    const names = () => ({ rd, settings: withDefaults(), routines: [], requests: [] })
    await render(createElement(NewBlockPopover, { dates: [TODAY, '2026-11-19'], startMin: 9 * 60, durationMin: 60, today: TODAY, namesOf: () => names(), place: { left: 0, top: 0 }, dragged: true, ranged: false, onClose: () => undefined, onDates: () => undefined, onMore: () => undefined }))
    pick(q<HTMLSelectElement>('week-new-category')!, 'analiza')
    expect(q<HTMLInputElement>('week-new-duration')!.value).toBe('1 h 30 min')
  })

  it('uwaga 3: rutyna bez kroków w wersji dnia – bez przycisku „w rutynie”, jest „w podkategorii”', () => {
    const empty: Routine = { ...routine, normal: [], worse: [] }
    const s = blockLengthSource(own({ categoryId: 'rutyny', routine: 'r1', durationMin: 45 }), TODAY, TODAY, { ...lookup(), routines: [empty] })
    expect(s?.kind).toBe('category')
  })

  it('uwaga 4–5: późniejszy wpis z datą nadpisuje długość w dniu bloku – zapis „od dziś” by go nie sięgnął: bez przycisku; dzień przed wpisem – jest', () => {
    const later = [...rd.settings, { id: 'later', from: '2026-11-21', at: null, made: 9, patch: { categories: { analiza: { defaultMin: 45 } } } }]
    const withLater = { ...rd, settings: later }
    const at = Date.parse('2026-11-18T12:00:00Z')
    const day = (date: string) => ({ ...lookup(settingsOn(later, date).categories), rd: withLater, at })
    expect(blockLengthSource(own({ durationMin: 50 }), '2026-11-25', TODAY, day('2026-11-25'))).toBeNull()
    expect(blockLengthSource(own({ durationMin: 50 }), '2026-11-20', TODAY, day('2026-11-20'))).toMatchObject({ kind: 'category' })
  })
})

describe('okienko nowego bloku „Tygodnia” (D662, T3099)', () => {
  const names = () => ({ rd, settings: withDefaults(), routines: [], requests: [] })
  const mount = (dragged: boolean) =>
    render(createElement(NewBlockPopover, { dates: [TODAY], startMin: 9 * 60, durationMin: 60, today: TODAY, namesOf: () => names(), place: { left: 0, top: 0 }, dragged, onClose: () => undefined, onDates: () => undefined, onMore: () => undefined }))

  it('podkategoria zmieniona – długość jej domyślna, dopóki długości nie ruszysz; zakres przeciągnięty – zostaje', async () => {
    await mount(false)
    const duration = () => q<HTMLInputElement>('week-new-duration')!.value
    pick(q<HTMLSelectElement>('week-new-category')!, 'analiza')
    expect(duration()).toBe('1 h 30 min')
    pick(q<HTMLSelectElement>('week-new-category')!, 'nauka')
    expect(duration()).toBe('45 min')
    typeLeave(q<HTMLInputElement>('week-new-duration')!, '20')
    pick(q<HTMLSelectElement>('week-new-category')!, 'analiza')
    expect(duration()).toBe('20 min')
    act(() => root?.unmount())
    document.body.innerHTML = ''
    await mount(true)
    pick(q<HTMLSelectElement>('week-new-category')!, 'analiza')
    expect(q<HTMLInputElement>('week-new-duration')!.value).toBe('1 h')
  })
})

describe('pole „Długość domyślna” (D662, T3132)', () => {
  it('liczba w zakresie, puste – brak (null), za krótko – odmowa', async () => {
    const onCommit = vi.fn()
    await render(createElement(DefaultLengthField, { value: 90, onCommit, label: 'Analiza: długość domyślna', testId: 'dl' }))
    const input = q<HTMLInputElement>('dl')!
    expect(input.value).toBe('1 h 30 min')
    typeLeave(input, '45')
    expect(onCommit).toHaveBeenLastCalledWith(45)
    typeLeave(input, '')
    expect(onCommit).toHaveBeenLastCalledWith(null)
    onCommit.mockClear()
    typeLeave(input, '2')
    expect(onCommit).not.toHaveBeenCalled()
  })
})
