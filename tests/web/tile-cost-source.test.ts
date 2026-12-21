// @vitest-environment jsdom
/**
 * D649 „Zapisz na stałe w <źródło>” in the window: the source of the block (`tileSource` – the nearest by D512) and its save with „Cofnij” – the
 * subcategory and the variant „od dziś” (the dated settings from today and this instant, as ✎), the routine (its record – no dates), the template (D640);
 * the button's words and reason (`CostSourceButton`), a click right after a save that became a question (once, the source's word); and the panel's length
 * of a template's block (`templateLengthOf`, `LengthSourceButton`, `saveTemplateDuration`) and its note in „Szablony” (`durationBeforeNote`).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, RawRecord } from '@shared/api'
import { templateBlockId } from '@shared/engine/createDay'
import type { TileCost } from '@shared/model/blockCosts'
import type { Costs, Variant } from '@shared/model/categories'
import { templateJson } from '@shared/model/defaults'
import { planBlock, templateFrom, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import type { Routine } from '@shared/model/routines'
import { settingsOn } from '@shared/model/settings'
import { LENGTH_WAITS_TEXT, LengthSourceButton, sourceWaitsText } from '@renderer/features/plan/CostSourceButton'
import { saveCategoryCosts, saveRoutineCosts, saveVariantCosts, tileSource, type TileSource } from '@renderer/features/plan/costSourceSave'
import { afterPanelSave, durationBeforeNote, notePanelSave, saveTemplateDuration, templateLengthOf, type PanelSave } from '@renderer/features/plan/templateCost'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { saveVariants, saveVariantsOutcome } from '@renderer/features/settings/categoryTreeEdits'
import { changeVariant, variantsPatch } from '@shared/model/categoryTree'
import { saveSettingsFrom, saveSettingsFromOutcome, withSettingsChange } from '@renderer/features/settings/settingsStore'
import { installEscape } from '@renderer/lib/escape'
import { saveRecord, tryUpdateRecord, trySaveWith, useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const records = new Map<string, RawRecord>()
let sent: Array<{ rel: string; before: RawRecord | null; after: RawRecord | null }> = []
vi.mock('@renderer/store/data', async (orig) => ({
  ...(await orig<typeof import('@renderer/store/data')>()),
  editOf: (rel: string, before: RawRecord | null, after: RawRecord | null) => ({ rel, before, after }),
  trySaveWith: vi.fn(async (make: () => Promise<unknown[]> | unknown[]) => {
    const list = (await make()) as typeof sent
    sent.push(...list)
    return list.map(() => ({ status: 'applied' }))
  }),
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

const TODAY = '2026-11-18'
const C = (head: number, emotions = 1, senses = 1, body = 0): Costs => ({ head, emotions, senses, body })
const rd = rdFrom({})
const categories = settingsOn(rd.settings, TODAY).categories
const routine: Routine = { id: 'r1', name: 'Poranek', normal: [], worse: [], archived: false, costs: C(4) }
const tpl: Template = { id: 'zwykly', name: 'Dzień zwykły', dayType: 'zwykly', weekdays: [], archived: false, versions: [{ from: '2026-11-01', blocks: [planBlock({ id: 'b1', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template' })], budgetMin: null, maxMin: null }] }
const day = (more: Record<string, unknown> = {}) => ({ id: 'x', origin: 'user' as const, sourceId: null, categoryId: 'analiza', variantId: null, routine: null, ...more })
const source = (b: Parameters<typeof tileSource>[0]) => tileSource(b, TODAY, TODAY, { templates: [tpl], routines: [routine], rd })!
const lastToast = () => useUi.getState().toasts.at(-1)!

let root: Root | null = null
let host: HTMLElement | null = null
let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  sent = []
  records.clear()
  // As the queue: the change made in its turn from rd.json as it is then (here – the starting settings).
  vi.mocked(saveSettingsFromOutcome)
    .mockClear()
    .mockImplementation(async (patch) => {
      const p = typeof patch === 'function' ? patch({ schema: 1 }) : patch
      return { saved: p != null, snapshot: true }
    })
  vi.mocked(saveVariantsOutcome)
    .mockClear()
    .mockImplementation(async (cat, change) => {
      const list = change(settingsOn(rdFrom({}).settings, TODAY).categories[cat]?.variants ?? [])
      return { saved: list != null, snapshot: true }
    })
  vi.mocked(saveRecord).mockClear()
  vi.mocked(tryUpdateRecord).mockClear()
  vi.mocked(trySaveWith).mockClear()
  useUi.setState({ toasts: [] })
  useData.setState({ rd, templates: [tpl], routines: [routine], view: { today: TODAY, computers: [], templates: [templateJson(tpl)], problems: [] } as unknown as DataView })
  removeEscape = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
  removeEscape?.()
  removeEscape = null
})
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = async (el: Element | null) => act(async () => void (el as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
const render = async (el: ReturnType<typeof createElement>) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
}

describe('źródło okienka (`tileSource`, D649)', () => {
  it('rodzaj, nazwa i słowa przycisku według bloku; szablon – D640', () => {
    expect(source(day())).toMatchObject({ kind: 'category', label: 'Zapisz na stałe w podkategorii „Analiza”' })
    expect(source(day({ categoryId: 'rutyny', routine: 'r1' }))).toMatchObject({ kind: 'routine', label: 'Zapisz na stałe w rutynie „Poranek”' })
    expect(source({ id: templateBlockId(TODAY, 'zwykly', 'b1'), origin: 'template', sourceId: 'b1', categoryId: 'analiza', variantId: null, routine: null })).toMatchObject({ kind: 'template', label: 'Zapisz na stałe w szablonie „Dzień zwykły”' })
    expect(tileSource(day({ origin: 'series', sourceId: 's' }), TODAY, TODAY, { templates: [tpl], routines: [routine], rd })).toBeUndefined()
  })

  it('`holds`: źródło daje już ten koszt (albo blok bez własnego kosztu) – nic do zrobienia', () => {
    const s = source(day())
    expect(s.holds(categories.analiza!.costs)).toBe(true)
    expect(s.holds(null)).toBe(true)
    expect(s.holds(C(9))).toBe(false)
    expect(source(day({ categoryId: 'rutyny', routine: 'r1' })).holds(C(4))).toBe(true)
  })

  it('podkategoria: zmiana ustawień od dziś i tej chwili; dymek „Zapisano na stałe w podkategorii „Analiza” od dziś · Cofnij” – koszt sprzed od tej samej daty i chwili', async () => {
    expect(await source(day()).save(C(9))).toBe(true)
    const [patch, when] = vi.mocked(saveSettingsFromOutcome).mock.calls[0]!
    expect(typeof patch === 'function' ? patch({ schema: 1 }) : patch).toEqual({ categories: { analiza: { costs: C(9) } } })
    expect(when).toMatchObject({ from: TODAY })
    expect(lastToast().text).toBe('Zapisano na stałe w podkategorii „Analiza” od dziś')
    await act(async () => void (await lastToast().action!.run()))
    expect(vi.mocked(saveSettingsFrom).mock.calls.at(-1)).toEqual([{ categories: { analiza: { costs: categories.analiza!.costs } } }, when])
  })

  it('wariant: lista wariantów od dziś z nowym kosztem; „Cofnij” – koszt sprzed (brak własnego – null)', async () => {
    const v = categories.regeneracja!.variants.find((x) => !x.costs) ?? categories.regeneracja!.variants[0]!
    expect(await source(day({ categoryId: 'regeneracja', variantId: v.id })).save(C(9))).toBe(true)
    const [cat, change, when] = vi.mocked(saveVariantsOutcome).mock.calls[0]!
    expect(cat).toBe('regeneracja')
    expect(when).toMatchObject({ from: TODAY })
    const list = change(categories.regeneracja!.variants)!
    expect(list.find((x) => x.id === v.id)!.costs).toEqual(C(9))
    expect(lastToast().text).toBe(`Zapisano na stałe w wariancie „${v.name}” od dziś`)
    await act(async () => void (await lastToast().action!.run()))
    const back = vi.mocked(saveVariants).mock.calls.at(-1)![1](list as Variant[])
    expect(back?.find((x) => x.id === v.id)?.costs ?? null).toEqual(v.costs ?? null)
  })

  it('rutyna: rekord rutyny z nowym kosztem (bez dat); „Cofnij” – rekord sprzed', async () => {
    records.set('routines/r1.json', { schema: 1, ...routine })
    expect(await source(day({ categoryId: 'rutyny', routine: 'r1' })).save(C(9))).toBe(true)
    expect(records.get('routines/r1.json')!.costs).toEqual(C(9))
    expect(lastToast().text).toBe('Zapisano na stałe w rutynie „Poranek”')
    await act(async () => void (await lastToast().action!.run()))
    expect(saveRecord).toHaveBeenCalledWith('routines/r1.json', { schema: 1, ...routine, costs: C(9) }, { schema: 1, ...routine })
  })

  it('blok bez własnego kosztu – nic nie zapisuje (źródło nigdy nie dostaje „brak”)', async () => {
    expect(await source(day()).save(null)).toBe(true)
    expect(saveSettingsFromOutcome).not.toHaveBeenCalled()
  })
})

describe('przycisk źródła w okienku (`CostSourceButton`)', () => {
  const cost = (costs: Costs, o: Partial<TileCost> = {}): TileCost => ({ costs, base: C(3), own: false, edit: true, ...o })
  const item = (c: TileCost): TimelineItem => ({ id: 'a', startMin: 600, endMin: 660, title: 'Blok a', marks: [], color: '#F2B66D', categoryId: 'analiza', background: false, movable: true, cost: c })
  const open = async (s: TileSource, onCosts = vi.fn(async () => true as boolean | 'asked')) => {
    await render(createElement(Timeline, { items: [item(cost(C(3), { own: true }))], markers: [], selected: null, onSelect: vi.fn(), onMove: vi.fn(), onCosts, from: 6 * 60, to: 22 * 60, costSource: () => s }))
    await click(q('block-a-cost'))
  }

  it('słowa, rodzaj i powód wyłączenia według źródła (podkategoria)', async () => {
    const s: TileSource = { kind: 'category', name: 'Analiza', label: 'Zapisz na stałe w podkategorii „Analiza”', holds: () => true, save: vi.fn(async () => true as const) }
    await open(s)
    const btn = q('cost-pop-source') as HTMLButtonElement
    expect(btn.textContent).toBe('Zapisz na stałe w podkategorii „Analiza”')
    expect(btn.getAttribute('data-source')).toBe('category')
    expect(btn.disabled).toBe(true)
    expect(btn.title).toBe('Podkategoria „Analiza” ma już ten koszt')
  })

  it('klik tuż po zapisie dnia z pytaniem – dymek ze słowem źródła (rutyna), nic nie zapisane', async () => {
    const save = vi.fn(async () => true as const)
    const s: TileSource = { kind: 'routine', name: 'Poranek', label: 'Zapisz na stałe w rutynie „Poranek”', holds: () => false, save }
    await open(s, vi.fn(async () => 'asked' as const))
    await click(q('cost-pop-head-plus'))
    await click(q('cost-pop-source'))
    expect(save).not.toHaveBeenCalled()
    expect(lastToast().text).toBe(sourceWaitsText('routine'))
    expect(sourceWaitsText('routine')).toBe('Rutyny nie zmieniono – zapis kosztu dnia czeka na rozstrzygnięcie.')
  })
})

describe('długość bloku szablonu z panelu (D649, T3026)', () => {
  const ofTpl = (durationMin: number) => ({ id: templateBlockId(TODAY, 'zwykly', 'b1'), origin: 'template' as const, sourceId: 'b1', durationMin })
  /** Today's file as the folder has it: the template's block with its length of the day (what the save reads in its turn). */
  const dayLength = (durationMin: number) => {
    const file = { schema: 1, date: TODAY, blocks: [{ ...planBlock({ id: templateBlockId(TODAY, 'zwykly', 'b1'), categoryId: 'analiza', startMin: 600, durationMin, origin: 'template', sourceId: 'b1' }) }] }
    ;(window as unknown as { rd: unknown }).rd = { dayData: vi.fn(async (date: string) => ({ date, dayFile: file, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false })) }
  }

  it('przegląd 1, uwaga 1: długość czytana w turze zapisu z planu dnia (pole zapisane tuż przed kliknięciem – 30, nie 45 z rysunku)', async () => {
    const t = templateLengthOf([tpl], ofTpl(45), TODAY)!
    dayLength(30)
    await saveTemplateDuration(t, { today: TODAY })
    expect(templateFrom(sent[0]!.after)!.versions[0]!.blocks[0]).toMatchObject({ durationMin: 30, durationFrom: { steps: [{ until: TODAY, durationMin: 60 }], after: 30 } })
  })

  it('przegląd 1, uwaga 8: zapis odrzucony (wyjątek) – przycisk wraca, nic nie wycieka', async () => {
    const save = vi.fn(() => Promise.reject(new Error('odmowa')))
    await render(createElement(LengthSourceButton, { name: 'Dzień zwykły', save }))
    await click(q('block-length-source'))
    expect(save).toHaveBeenCalledTimes(1)
    expect((q('block-length-source') as HTMLButtonElement).disabled).toBe(false)
  })

  it('`templateLengthOf`: tylko blok szablonu z inną długością niż szablon w ten dzień', () => {
    expect(templateLengthOf([tpl], ofTpl(45), TODAY)).toMatchObject({ templateId: 'zwykly', blockId: 'b1', name: 'Dzień zwykły' })
    expect(templateLengthOf([tpl], ofTpl(60), TODAY)).toBeNull()
    expect(templateLengthOf([tpl], { ...day(), durationMin: 45 }, TODAY)).toBeNull()
  })

  it('`LengthSourceButton` → `saveTemplateDuration`: wersja w miejscu z progiem; dymek „Zapisano długość na stałe w szablonie „Dzień zwykły” od dziś · Cofnij”', async () => {
    const t = templateLengthOf([tpl], ofTpl(45), TODAY)!
    dayLength(45)
    await render(createElement(LengthSourceButton, { name: t.name, save: () => saveTemplateDuration(t, { today: TODAY }) }))
    expect(q('block-length-source')!.textContent).toBe('Zapisz długość na stałe w szablonie „Dzień zwykły”')
    await click(q('block-length-source'))
    const after = templateFrom(sent[0]!.after)!
    expect(after.versions[0]!.blocks[0]).toMatchObject({ durationMin: 45, durationFrom: { steps: [{ until: TODAY, durationMin: 60 }], after: 45 } })
    expect(lastToast().text).toBe('Zapisano długość na stałe w szablonie „Dzień zwykły” od dziś')
    await act(async () => void (await lastToast().action!.run()))
    expect(saveRecord).toHaveBeenCalledWith('templates/zwykly.json', sent[0]!.after, templateJson(tpl))
  })

  it('notka „Szablonów” o długości (`durationBeforeNote`)', () => {
    const b = { ...planBlock({ id: 'b1', categoryId: 'analiza', durationMin: 60 }), durationFrom: { steps: [{ until: '2026-11-25', durationMin: 45 }], after: 60 } }
    expect(durationBeforeNote(b, '2026-11-19')).toBe('Długość bloku – do 24.11: 45 min; od 25.11: 1 h.')
    expect(durationBeforeNote(b, '2026-11-19', '2026-11-22')).toBe('Długość bloku – do 21.11: 45 min.')
    expect(durationBeforeNote(b, '2026-11-26')).toBeNull()
  })
})

describe('D649 przegląd 1 – okienko i zapisy', () => {
  const cost = (costs: Costs): TileCost => ({ costs, base: C(3), own: true, edit: true })
  const item = (c: TileCost): TimelineItem => ({ id: 'a', startMin: 600, endMin: 660, title: 'Blok a', marks: [], color: '#F2B66D', categoryId: 'analiza', background: false, movable: true, cost: c })

  it('uwaga 2: źródło liczone dopiero przy otwarciu okienka (nie przy każdym rysunku kafelka)', async () => {
    const s: TileSource = { kind: 'category', name: 'Analiza', label: 'Zapisz na stałe w podkategorii „Analiza”', holds: () => false, save: vi.fn(async () => true as const) }
    const costSource = vi.fn(() => s)
    await render(createElement(Timeline, { items: [item(cost(C(3)))], markers: [], selected: null, onSelect: vi.fn(), onMove: vi.fn(), onCosts: vi.fn(async () => true), from: 6 * 60, to: 22 * 60, costSource }))
    expect(costSource).not.toHaveBeenCalled()
    await click(q('block-a-cost'))
    expect(costSource).toHaveBeenCalled()
    expect(q('cost-pop-source')).not.toBeNull()
  })

  it('uwaga 6: wpis ustawień zapisany, migawka dnia nie – „Cofnij” i tak stoi (zmiana jest zapisana)', async () => {
    // The old answer of a save „od dziś” whose snapshot failed: false – with the entry written.
    vi.mocked(saveSettingsFrom).mockResolvedValueOnce(false)
    vi.mocked(saveSettingsFromOutcome).mockImplementationOnce(async (patch) => {
      const p = typeof patch === 'function' ? patch({ schema: 1 }) : patch
      return { saved: p != null, snapshot: false }
    })
    expect(await saveCategoryCosts('analiza', 'Analiza', C(9), TODAY)).toBe(true)
    expect(lastToast().action?.label).toBe('Cofnij')
  })

  it('uwaga 10: podkategorii albo wariantu już nie ma – dymek z powodem, nic nie zapisane', async () => {
    expect(await saveCategoryCosts('nie-ma', 'Stara', C(9), TODAY)).toBe(false)
    expect(lastToast().text).toBe('Nie zapisano: podkategorii „Stara” już nie ma.')
    expect(await saveVariantCosts('analiza', 'nie-ma', 'Stary', C(9), TODAY)).toBe(false)
    expect(lastToast().text).toBe('Nie zapisano: wariantu „Stary” już nie ma.')
    expect(useUi.getState().toasts.some((t) => t.action != null)).toBe(false)
  })
})

describe('D649 przegląd 2', () => {
  it('uwaga 2 (przegląd 3 – uwagi 2, 7): zapis panelu tego bloku w toku przy kliknięciu, skończony pytaniem – nic nie pisze, osobny dymek; następny klik zapisuje', async () => {
    const save = vi.fn(async () => true as const)
    const ref: { current: PanelSave | null } = { current: null }
    let answer: (v: unknown) => void = () => undefined
    notePanelSave(ref, 'b', new Promise((r) => (answer = r)))
    const click = afterPanelSave(ref, 'b', save)
    answer('asked')
    expect(await click).toBe(false)
    expect(save).not.toHaveBeenCalled()
    expect(lastToast().text).toBe(LENGTH_WAITS_TEXT)
    expect(LENGTH_WAITS_TEXT).toBe('Szablonu nie zmieniono – zapis bloku dnia czeka na rozstrzygnięcie.')
    expect(await afterPanelSave(ref, 'b', save)).toBe(true)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('przegląd 3, uwaga 2: „asked” rozstrzygnięte przed kliknięciem albo zapis innego bloku – nie liczy się, klik zapisuje od razu', async () => {
    const save = vi.fn(async () => true as const)
    const ref: { current: PanelSave | null } = { current: null }
    notePanelSave(ref, 'b', Promise.resolve('asked'))
    await act(async () => undefined)
    expect(await afterPanelSave(ref, 'b', save)).toBe(true)
    notePanelSave(ref, 'inny', new Promise(() => undefined))
    expect(await afterPanelSave(ref, 'b', save)).toBe(true)
    expect(save).toHaveBeenCalledTimes(2)
    expect(useUi.getState().toasts).toEqual([])
  })

  it('uwaga 3: blok dnia przyszłego – źródło z ustawień jego dnia; wariant, którego dziś jeszcze nie ma, i koszt nadpisany od tego dnia – bez przycisku', () => {
    const MONDAY = '2026-11-23'
    const variants = categories.regeneracja!.variants.map((v) => ({ ...v }))
    const fromMonday = rdFrom({ settings: [{ id: 'pn', from: MONDAY, at: null, made: 1, patch: { categories: { regeneracja: { variants: [...variants, { id: 'nowy', name: 'Nowy', costs: C(2) }] }, analiza: { costs: C(7) } } } }] })
    const o = { templates: [tpl], routines: [routine], rd: fromMonday }
    // The variant comes on Monday: today a write „od dziś” has no variant to write to (and the subcategory is not the block's source).
    expect(tileSource(day({ categoryId: 'regeneracja', variantId: 'nowy' }), MONDAY, TODAY, o)).toBeUndefined()
    // „Analiza” costs 7·1·1·0 from Monday by a dated entry: a write from today would not reach the block's day (przegląd 3 – per cost: `reaches`).
    const tuesday = tileSource(day({}), '2026-11-24', TODAY, o)!
    expect(tuesday.reaches!(C(9))).toBe(false)
    expect(tuesday.reaches!(C(7))).toBe(true)
    // Before Monday – as today.
    expect(tileSource(day({}), '2026-11-20', TODAY, o)).toMatchObject({ kind: 'category' })
    // A variant added today, at a later instant: tomorrow's block has it, today's settings now do not – nothing to write to „od dziś”.
    const later = rdFrom({ settings: [{ id: 'pozniej', from: TODAY, at: Date.now() + 3_600_000, made: 1, patch: { categories: { regeneracja: { variants: [...variants, { id: 'nowy', name: 'Nowy', costs: C(2) }] } } } }] })
    expect(tileSource(day({ categoryId: 'regeneracja', variantId: 'nowy' }), '2026-11-19', TODAY, { ...o, rd: later })).toBeUndefined()
  })

  it('uwaga 5: koszt sprzed czytany w turze zapisu – dwa zapisy w kolejce, „Cofnij” drugiego przywraca koszt pierwszego', async () => {
    // The queue of the window: each change in its own turn, one after another, from rd.json as the turn finds it.
    let raw: RawRecord = { schema: 1 }
    let turn: Promise<unknown> = Promise.resolve()
    vi.mocked(saveSettingsFromOutcome).mockImplementation((patch, f) => {
      const run = turn.then(() => {
        const p = typeof patch === 'function' ? patch(raw) : patch
        if (!p) return { saved: false, snapshot: false }
        raw = withSettingsChange(raw, p, f.from, f.at)
        useData.setState({ rd: rdFrom(raw) })
        return { saved: true, snapshot: true }
      })
      turn = run
      return run
    })
    await Promise.all([saveCategoryCosts('analiza', 'Analiza', C(9), TODAY), saveCategoryCosts('analiza', 'Analiza', C(10), TODAY)])
    await act(async () => void (await lastToast().action!.run()))
    expect(vi.mocked(saveSettingsFrom).mock.calls.at(-1)![0]).toEqual({ categories: { analiza: { costs: C(9) } } })
  })

  it('uwaga 6: rutyna – bez zmiany kosztu bez dymka „Zapisano”; rutyny już nie ma – dymek z powodem', async () => {
    records.set('routines/r1.json', { schema: 1, ...routine })
    await saveRoutineCosts('r1', 'Poranek', C(4))
    expect(useUi.getState().toasts).toEqual([])
    records.clear()
    expect(await saveRoutineCosts('r1', 'Poranek', C(9))).toBe(false)
    expect(lastToast().text).toBe('Nie zapisano: rutyny „Poranek” już nie ma.')
  })
})

describe('D649 przegląd 3', () => {
  it('uwaga 3: „Cofnij” wariantu po zmianie ✎ innego wariantu (lista zapisana później w całości) – wariant wraca do kosztu sprzed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const T0 = new Date('2026-11-18T12:00:00+01:00').getTime()
      vi.setSystemTime(T0)
      let raw: RawRecord = { schema: 1 }
      const apply = (cat: string, change: (now: readonly Variant[]) => ReturnType<typeof changeVariant>, f: { from: string; at: number | null }) => {
        const rules = settingsOn(rdFrom(raw).settings, f.from, f.at).categories[cat]
        const list = rules ? change(rules.variants) : null
        if (!list) return { saved: false, snapshot: false }
        raw = withSettingsChange(raw, variantsPatch(cat, list), f.from, f.at)
        useData.setState({ rd: rdFrom(raw) })
        return { saved: true, snapshot: true }
      }
      vi.mocked(saveVariantsOutcome).mockImplementation(async (c, ch, f) => apply(c, ch, f!))
      vi.mocked(saveVariants).mockImplementation(async (c, ch, f) => apply(c, ch, f!).saved)
      const [v1, v2] = categories.regeneracja!.variants
      const was = v1!.costs ?? null
      expect(await saveVariantCosts('regeneracja', v1!.id, v1!.name, C(9), TODAY)).toBe(true)
      // ✎ of another variant a moment later: the list whole, with v1 at 9·1·1·0.
      apply('regeneracja', (now) => changeVariant(now, v2!.id, { name: 'Zmieniony' }), { from: TODAY, at: T0 + 1000 })
      vi.setSystemTime(T0 + 2000)
      await act(async () => void (await useUi.getState().toasts.find((t) => t.text.startsWith('Zapisano na stałe w wariancie'))!.action!.run()))
      const after = settingsOn(rdFrom(raw).settings, TODAY, T0 + 3000).categories.regeneracja!.variants
      expect(after.find((v) => v.id === v1!.id)!.costs ?? null).toEqual(was)
      expect(after.find((v) => v.id === v2!.id)!.name).toBe('Zmieniony')
      // The variant's cost changed since by hand (✎ of it): „Cofnij” leaves it as it is.
      vi.setSystemTime(T0 + 4000)
      expect(await saveVariantCosts('regeneracja', v1!.id, v1!.name, C(8), TODAY)).toBe(true)
      apply('regeneracja', (now) => changeVariant(now, v1!.id, { costs: C(5) }), { from: TODAY, at: T0 + 5000 })
      vi.setSystemTime(T0 + 6000)
      await act(async () => void (await useUi.getState().toasts.filter((t) => t.text.startsWith('Zapisano na stałe w wariancie')).at(-1)!.action!.run()))
      expect(settingsOn(rdFrom(raw).settings, TODAY, T0 + 7000).categories.regeneracja!.variants.find((v) => v.id === v1!.id)!.costs).toEqual(C(5))
    } finally {
      vi.useRealTimers()
    }
  })

  it('CO-6: „Cofnij” wariantu dzień później, po ✎ innego wariantu tego dnia – koszt wraca od dnia cofnięcia (jak długość wariantu)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const view = useData.getState().view
    try {
      const NEXT = '2026-11-19'
      const T0 = new Date('2026-11-18T15:00:00+01:00').getTime()
      vi.setSystemTime(T0)
      let raw: RawRecord = { schema: 1 }
      const apply = (cat: string, change: (now: readonly Variant[]) => ReturnType<typeof changeVariant>, f: { from: string; at: number | null }) => {
        const rules = settingsOn(rdFrom(raw).settings, f.from, f.at).categories[cat]
        const list = rules ? change(rules.variants) : null
        if (!list) return { saved: false, snapshot: false }
        raw = withSettingsChange(raw, variantsPatch(cat, list), f.from, f.at)
        useData.setState({ rd: rdFrom(raw) })
        return { saved: true, snapshot: true }
      }
      vi.mocked(saveVariantsOutcome).mockImplementation(async (c, ch, f) => apply(c, ch, f!))
      vi.mocked(saveVariants).mockImplementation(async (c, ch, f) => apply(c, ch, f!).saved)
      const [v1, v2] = categories.regeneracja!.variants
      const was = v1!.costs ?? null
      expect(await saveVariantCosts('regeneracja', v1!.id, v1!.name, C(9), TODAY)).toBe(true)
      // The next day, the window open all along: ✎ of another variant writes the whole list from that day.
      const T1 = new Date('2026-11-19T10:00:00+01:00').getTime()
      apply('regeneracja', (now) => changeVariant(now, v2!.id, { name: 'Zmieniony' }), { from: NEXT, at: T1 })
      vi.setSystemTime(T1 + 60 * 60_000)
      useData.setState({ view: { ...(view ?? {}), today: NEXT } as DataView })
      await act(async () => void (await useUi.getState().toasts.find((t) => t.text.startsWith('Zapisano na stałe w wariancie'))!.action!.run()))
      const after = settingsOn(rdFrom(raw).settings, NEXT, T1 + 2 * 60 * 60_000).categories.regeneracja!.variants
      expect(after.find((v) => v.id === v1!.id)!.costs ?? null).toEqual(was)
      expect(after.find((v) => v.id === v2!.id)!.name).toBe('Zmieniony')
    } finally {
      useData.setState({ view })
      vi.useRealTimers()
    }
  })

  it('uwaga 4: późniejszy wpis nadpisuje tylko część pul od dnia przed blokiem – przycisk tylko, gdy zapis od dziś dałby blokowi ten koszt', () => {
    const TOMORROW = '2026-11-19'
    const rd2 = rdFrom({ settings: [{ id: 'jutro', from: TOMORROW, at: null, made: 1, patch: { categories: { analiza: { costs: { head: 7 } } } } }] })
    const s = tileSource(day({}), '2026-11-20', TODAY, { templates: [tpl], routines: [routine], rd: rd2 })!
    expect(s.reaches!(C(9))).toBe(false)
    expect(s.reaches!(C(7, 2, 2, 0))).toBe(true)
    expect(s.reaches!(null)).toBe(true)
  })

  it('uwaga 4: okienko bez przycisku, gdy zapis nie sięgnąłby dnia bloku (`reaches`)', async () => {
    const s: TileSource = { kind: 'category', name: 'Analiza', label: 'Zapisz na stałe w podkategorii „Analiza”', holds: () => false, reaches: () => false, save: vi.fn(async () => true as const) }
    const cost: TileCost = { costs: C(3), base: C(3), own: true, edit: true }
    const item: TimelineItem = { id: 'a', startMin: 600, endMin: 660, title: 'Blok a', marks: [], color: '#F2B66D', categoryId: 'analiza', background: false, movable: true, cost }
    await render(createElement(Timeline, { items: [item], markers: [], selected: null, onSelect: vi.fn(), onMove: vi.fn(), onCosts: vi.fn(async () => true), from: 6 * 60, to: 22 * 60, costSource: () => s }))
    await click(q('block-a-cost'))
    expect(q('cost-pop')).not.toBeNull()
    expect(q('cost-pop-source')).toBeNull()
  })

  it('uwaga 5: zapis zatrzymany przed poprawką (dziś nieczytelny) – bez fałszywego „już nie ma”', async () => {
    vi.mocked(saveSettingsFromOutcome).mockResolvedValueOnce({ saved: false, snapshot: false })
    expect(await saveCategoryCosts('analiza', 'Analiza', C(9), TODAY)).toBe(false)
    vi.mocked(saveVariantsOutcome).mockResolvedValueOnce({ saved: false, snapshot: false })
    expect(await saveVariantCosts('regeneracja', 'x', 'Wariant', C(9), TODAY)).toBe(false)
    expect(useUi.getState().toasts.filter((t) => t.text.includes('już nie ma'))).toEqual([])
  })

  it('uwaga 6: przycisk długości tylko, gdy długość zmienił dzień (inna niż w migawce) i nie wariant dnia', () => {
    const ofTpl = (durationMin: number, o: object = {}) => ({ id: templateBlockId(TODAY, 'zwykly', 'b1'), origin: 'template' as const, sourceId: 'b1', durationMin, ...o })
    // A variant of the day shortened it.
    expect(templateLengthOf([tpl], ofTpl(45, { byVariant: true }), TODAY, { durationMin: 60 })).toBeNull()
    // The template changed after the snapshot (now 45): the day as made (60) – the day did not change it.
    const changed = { ...tpl, versions: [{ ...tpl.versions[0]!, blocks: [{ ...tpl.versions[0]!.blocks[0]!, durationMin: 45 }] }] }
    expect(templateLengthOf([changed], ofTpl(60), TODAY, { durationMin: 60 })).toBeNull()
    // The day changed it: the button.
    expect(templateLengthOf([tpl], ofTpl(45), TODAY, { durationMin: 60 })).toMatchObject({ blockId: 'b1' })
    // No block in the snapshot (a day to come, a copy in the file) – against the template's length of the day.
    expect(templateLengthOf([tpl], ofTpl(45), TODAY, null)).toMatchObject({ blockId: 'b1' })
  })
})
