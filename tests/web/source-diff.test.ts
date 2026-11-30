// @vitest-environment jsdom
/**
 * D656 in the window: the mark „zmieniony” on a tile's cost (`TileCost changed` – its sign, words and room, T3084) on the axis of „Dziś” (`Timeline costChanged`)
 * and in the columns of „Tydzień” / „3 dni” (`DayGrid` – counted once per column, T3082); „Przywróć z szablonu” in the window (`TileSource.restore`, the
 * queue's click, „Cofnij”, T3085) and „Przywróć długość z szablonu” of the panel (`templateLengthBack`, `LengthRestoreButton`, T3086).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RawRecord } from '@shared/api'
import { setAt } from '@shared/data/merge'
import { templateBlockId } from '@shared/engine/createDay'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import type { TileCost } from '@shared/model/blockCosts'
import type { Costs } from '@shared/model/categories'
import { dayFileFrom, planBlock, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { LengthRestoreButton, lengthRestoreLabel } from '@renderer/features/plan/CostSourceButton'
import { tileSource, type TileSource } from '@renderer/features/plan/costSourceSave'
import { LENGTH_KEPT_TEXT, lengthRestoredText, notePanelSave, restoreTemplateLength, templateLengthBack, type PanelSave } from '@renderer/features/plan/templateCost'
import { CHANGED_MARK, costRoom, restoredText, shownRestore } from '@renderer/features/plan/TileCost'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { DayGrid } from '@renderer/features/week/DayGrid'
import { WEEK_PPM } from '@renderer/features/week/weekLayout'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

vi.mock('@renderer/features/plan/costSave', () => ({ saveTileCosts: vi.fn(async () => true) }))

const TODAY = '2026-11-18'
const C = (head: number, emotions = 1, senses = 1, body = 0): Costs => ({ head, emotions, senses, body })
const rd = rdFrom({})
const tplWith = (costs: Costs | null, durationMin = 60): Template => ({
  id: 'zwykly',
  name: 'Dzień zwykły',
  dayType: 'zwykly',
  weekdays: [],
  archived: false,
  versions: [{ from: '2026-11-01', blocks: [planBlock({ id: 'b1', categoryId: 'analiza', startMin: 600, durationMin, origin: 'template', costs })], budgetMin: null, maxMin: null }]
})
const ofTpl = { id: templateBlockId(TODAY, 'zwykly', 'b1'), origin: 'template' as const, sourceId: 'b1', categoryId: 'analiza', variantId: null, routine: null }
const lastToast = () => useUi.getState().toasts.at(-1)!

let root: Root | null = null
let host: HTMLElement | null = null
let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  useUi.setState({ page: 'today', day: null, toasts: [] })
  useData.setState({ rd, templates: [tplWith(C(2))], routines: [], view: { today: TODAY, allDay: [], computers: [], problems: [] } as unknown as DataView })
  Element.prototype.scrollIntoView = () => undefined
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
const cost = (costs: Costs, o: Partial<TileCost> = {}): TileCost => ({ costs, base: C(3), own: true, edit: true, ...o })
const item = (c: TileCost): TimelineItem => ({ id: 'a', startMin: 600, endMin: 660, title: 'Blok a', marks: [], color: '#F2B66D', categoryId: 'analiza', background: false, movable: true, cost: c })
const axis = (c: TileCost, o: { changed?: string; source?: TileSource; onCosts?: (id: string, costs: Costs | null) => Promise<boolean> } = {}) =>
  render(createElement(Timeline, { items: [item(c)], markers: [], selected: null, onSelect: vi.fn(), onMove: vi.fn(), onCosts: o.onCosts ?? vi.fn(async () => true), from: 6 * 60, to: 22 * 60, costChanged: () => o.changed, ...(o.source ? { costSource: () => o.source } : {}) }))

describe('znak „zmieniony” na kafelku (D656, T3084)', () => {
  it('„Dziś”: znak przed liczbami w kolorze lampki, pełne słowa w `title` i w `aria-label` napisu; bez słów – bez znaku', async () => {
    await axis(cost(C(5)), { changed: 'Zmieniony – koszt inny niż w podkategorii „Analiza” (3 · 1 · 1 · 0)' })
    const mark = q('block-a-cost-changed')!
    expect(mark.textContent).toBe(CHANGED_MARK)
    expect(mark.className).toContain('text-lamp')
    expect(mark.title).toBe('Zmieniony – koszt inny niż w podkategorii „Analiza” (3 · 1 · 1 · 0)')
    expect(q('block-a-cost')!.getAttribute('aria-label')).toContain('Zmieniony – koszt inny niż w podkategorii „Analiza”')
    expect(q('block-a-cost')!.textContent).toBe(`${CHANGED_MARK}5 · 1 · 1 · 0`)
    act(() => root?.unmount())
    await axis(cost(C(5)))
    expect(q('block-a-cost-changed')).toBeNull()
    expect(q('block-a-cost')!.hasAttribute('data-changed')).toBe(false)
  })

  it('znak nie jest ✎ (przycisk edycji panelu, D514) ani separatorem napisu; miejsce w wierszu godzin – o jeden znak więcej', () => {
    expect(CHANGED_MARK).not.toBe('✎')
    expect(['·', '•']).not.toContain(CHANGED_MARK)
    expect(costRoom(false, C(3), true) - costRoom(false, C(3))).toBe(8)
    expect(costRoom(true, C(-100, -100, -100, -100), true) - costRoom(true, C(-100, -100, -100, -100))).toBe(8)
  })

  it('„Tydzień”: kolumna liczy znak z szablonów, rutyn i ustawień swojego dnia – własny koszt inny niż podkategorii; równy, bez źródła, poza planem – bez znaku', async () => {
    const named = { categoryId: 'analiza', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
    const block = (id: string, o: Partial<HorizonBlock>): HorizonBlock => ({ id, named, categoryId: 'analiza', startMin: 600, endMin: 660, state: 'planned', outsidePlan: false, background: false, ...o })
    const hDay: HorizonDay = {
      date: TODAY,
      when: 'today',
      read: 'full',
      dayType: null,
      templateId: null,
      frozen: false,
      blocks: [
        block('own', { cost: cost(C(5)) }),
        block('same', { startMin: 700, endMin: 760, cost: cost(C(3)) }),
        block('series', { startMin: 800, endMin: 860, named: { ...named, origin: 'series', sourceId: 's' }, cost: cost(C(5)) }),
        block('out', { startMin: 900, endMin: 960, outsidePlan: true, cost: cost(C(5)) }),
        block('tpl', { id: ofTpl.id, startMin: 1000, endMin: 1060, named: { ...named, origin: 'template', sourceId: 'b1' }, durationMin: 45, cost: cost(C(2)) })
      ],
      wakeMin: null,
      bedtimeMin: null,
      boundary: null,
      extensionMin: 0,
      regen: null,
      studyMin: 0,
      sessions: { clean: 0, extended: 0, outsidePlan: 0 },
      energy: null,
      budget: null
    }
    await render(createElement(DayGrid, { days: [hDay], from: 360, to: 1320, ppm: WEEK_PPM, mode: 'week', openCard: null, onCardOpened: () => undefined }))
    const mark = (id: string) => q(`week-block-${TODAY}-${id}-cost-changed`)
    expect(mark('own')!.title).toBe('Zmieniony – koszt inny niż w podkategorii „Analiza” (3 · 1 · 1 · 0)')
    expect(mark('same')).toBeNull()
    expect(mark('series')).toBeNull()
    expect(mark('out')).toBeNull()
    // A template's block: the cost is the template's, the length (45 of the plan) is not – the mark says the length.
    expect(mark(ofTpl.id)!.title).toBe('Zmieniony – długość inna niż w szablonie „Dzień zwykły” (1 h)')
  })

  it('przegląd 1, uwaga 5: kolumna dnia przyszłego z blokiem, jaki dał mu szablon (widok sprzed zmiany szablonu) – bez znaku; dziś – znak „zmieniony po utworzeniu dnia”', async () => {
    const named = { categoryId: 'analiza', variantId: null, routine: null, requests: [], note: '', origin: 'template' as const, sourceId: 'b1' }
    const later = '2026-11-20'
    const col = (date: string): HorizonDay => ({
      date,
      when: date === TODAY ? 'today' : 'future',
      read: 'full',
      dayType: null,
      templateId: null,
      frozen: false,
      // The day got 3·1·1·0 from the template; the template in the window has 2·1·1·0 now.
      blocks: [{ id: templateBlockId(date, 'zwykly', 'b1'), named, categoryId: 'analiza', startMin: 600, endMin: 660, state: 'planned', outsidePlan: false, background: false, durationMin: 60, made: { costs: C(3), durationMin: 60 }, cost: cost(C(3)) }],
      wakeMin: null,
      bedtimeMin: null,
      boundary: null,
      extensionMin: 0,
      regen: null,
      studyMin: 0,
      sessions: { clean: 0, extended: 0, outsidePlan: 0 },
      energy: null,
      budget: null
    })
    await render(createElement(DayGrid, { days: [col(TODAY), col(later)], from: 360, to: 1320, ppm: WEEK_PPM, mode: 'week', openCard: null, onCardOpened: () => undefined }))
    expect(q(`week-block-${later}-${templateBlockId(later, 'zwykly', 'b1')}-cost-changed`)).toBeNull()
    expect(q(`week-block-${TODAY}-${templateBlockId(TODAY, 'zwykly', 'b1')}-cost-changed`)!.title).toBe('Zmieniony – koszt w szablonie „Dzień zwykły” zmieniony po utworzeniu dnia (teraz 2 · 1 · 1 · 0)')
  })
})

describe('„Przywróć z szablonu” w okienku kosztu (D656, T3085)', () => {
  it('źródło: tylko szablon z własnym kosztem bloku tego dnia; szablon bez kosztu i podkategoria – bez przycisku', () => {
    expect(tileSource(ofTpl, TODAY, TODAY, { templates: [tplWith(C(2))], routines: [], rd })!.restore).toEqual({ costs: C(2), label: 'Przywróć z szablonu „Dzień zwykły” (2·1·1·0)' })
    expect(tileSource(ofTpl, TODAY, TODAY, { templates: [tplWith(null)], routines: [], rd })!.restore).toBeUndefined()
    expect(tileSource({ ...ofTpl, id: 'x', origin: 'user', sourceId: null }, TODAY, TODAY, { templates: [tplWith(C(2))], routines: [], rd })!.restore).toBeUndefined()
  })

  it('klik pisze koszt szablonu do dnia (kolejka okienka); dymek „Przywrócono koszt z szablonu „X” · Cofnij” – „Cofnij” wpisuje koszt sprzed (własny albo brak)', async () => {
    const source = tileSource(ofTpl, TODAY, TODAY, { templates: [tplWith(C(2))], routines: [], rd })!
    const onCosts = vi.fn(async () => true)
    await axis(cost(C(3), { own: false }), { source, onCosts })
    await click(q('block-a-cost'))
    const btn = q('cost-pop-restore') as HTMLButtonElement
    expect(btn.textContent).toBe('Przywróć z szablonu „Dzień zwykły” (2·1·1·0)')
    expect(btn.disabled).toBe(false)
    await click(btn)
    expect(onCosts).toHaveBeenLastCalledWith('a', C(2), expect.anything())
    expect(lastToast().text).toBe(restoredText('Dzień zwykły'))
    expect(lastToast().action!.redo).toBeUndefined()
    // The window shows the template's cost now – the button is off until the tile differs again.
    expect((q('cost-pop-restore') as HTMLButtonElement).disabled).toBe(true)
    // The tile has the template's cost as its own now (the save read back).
    const undo = lastToast().action!
    await act(async () => root!.render(createElement(Timeline, { items: [item(cost(C(2)))], markers: [], selected: null, onSelect: vi.fn(), onMove: vi.fn(), onCosts, from: 6 * 60, to: 22 * 60, costChanged: () => undefined, costSource: () => source })))
    await act(async () => void (await undo.run()))
    expect(onCosts).toHaveBeenLastCalledWith('a', null, { scope: null, expect: C(2) })
  })

  it('zapis odmówiony – bez dymka; kafelek już z kosztem szablonu – bez przycisku', async () => {
    const source = tileSource(ofTpl, TODAY, TODAY, { templates: [tplWith(C(2))], routines: [], rd })!
    await axis(cost(C(5)), { source, onCosts: vi.fn(async () => false) })
    await click(q('block-a-cost'))
    await click(q('cost-pop-restore'))
    expect(useUi.getState().toasts.some((t) => t.text === restoredText('Dzień zwykły'))).toBe(false)
    act(() => root?.unmount())
    document.body.innerHTML = ''
    await axis(cost(C(2)), { source })
    await click(q('block-a-cost'))
    expect(q('cost-pop-restore')).toBeNull()
  })
})

describe('D656 przegląd 1', () => {
  it('przegląd 2, uwaga 2: „Cofnij” zaraz po „Przywróć”, zanim kafelek się przeliczy – zapis kosztu sprzed z warunkiem: koszt szablonu w turze zapisu', async () => {
    const source = tileSource(ofTpl, TODAY, TODAY, { templates: [tplWith(C(2))], routines: [], rd })!
    const onCosts = vi.fn(async () => true)
    await axis(cost(C(5)), { source, onCosts })
    await click(q('block-a-cost'))
    await click(q('cost-pop-restore'))
    expect(onCosts).toHaveBeenLastCalledWith('a', C(2), expect.anything())
    // The tile still says 5·1·1·0 (not counted again yet): „Cofnij” is written all the same – the turn of its save judges it (`CostAsk.expect`).
    const undo = useUi.getState().toasts.find((t) => t.text === restoredText('Dzień zwykły'))!.action!
    await act(async () => void (await undo.run()))
    expect(onCosts).toHaveBeenLastCalledWith('a', C(5), { scope: null, expect: C(2) })
  })

  it('przegląd 3, uwaga 7: jedna reguła wiersza „Przywróć” dla przycisku i pierwszej wysokości okienka (`shownRestore`)', () => {
    const source = tileSource(ofTpl, TODAY, TODAY, { templates: [tplWith(C(2))], routines: [], rd })!
    expect(shownRestore(source, { costs: C(5) })).toEqual(source.restore)
    expect(shownRestore(source, { costs: C(2) })).toBeUndefined()
    expect(shownRestore(undefined, { costs: C(5) })).toBeUndefined()
  })

  it('przegląd 2, uwaga 4: kafelek liczy już koszt szablonu (także bez własnego) – bez „Przywróć z szablonu”', async () => {
    const source = tileSource(ofTpl, TODAY, TODAY, { templates: [tplWith(C(2))], routines: [], rd })!
    await axis({ costs: C(2), base: C(2), own: false, edit: true }, { source })
    await click(q('block-a-cost'))
    expect(q('cost-pop')).not.toBeNull()
    expect(q('cost-pop-restore')).toBeNull()
  })

  /** The day's file of the test: the template's block with `length`, written by the queue's `edit` (its edits laid on the file). */
  const dayStub = (length: number) => {
    let file: RawRecord = { schema: 1, date: TODAY, blocks: [{ ...planBlock({ id: ofTpl.id, categoryId: 'analiza', startMin: 600, durationMin: length, origin: 'template', sourceId: 'b1' }) }] }
    const lengthNow = () => dayFileFrom(file, TODAY).blocks.find((b) => b.id === ofTpl.id)!.durationMin
    const set = (min: number) => (file = { ...file, blocks: (file.blocks as Array<Record<string, unknown>>).map((b) => ({ ...b, durationMin: min })) })
    const edit = vi.fn(async (entries: EditEntry[]) =>
      entries.map((e) => {
        file = e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, file)
        return { status: 'applied' as const }
      })
    )
    ;(window as unknown as { rd: unknown }).rd = {
      dayData: vi.fn(async (date: string) => ({ date, dayFile: file, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false })),
      dayFiles: vi.fn(async () => ({ [TODAY]: file })),
      edit
    }
    return { lengthNow, set, edit }
  }

  it('uwaga 4: długość sprzed czytana po zapisie panelu, z dnia (pole zapisane tuż przed kliknięciem – 30, nie 45 z rysunku panelu); „Cofnij” ją wpisuje', async () => {
    const day = dayStub(30)
    const panel: { current: PanelSave | null } = { current: null }
    // The field's save left by the click is still on its way – the length is read after it.
    let saved: (v: boolean) => void = () => undefined
    void notePanelSave(panel, ofTpl.id, new Promise<boolean>((r) => (saved = r)))
    const change = vi.fn(async (_b: { durationMin: number }, patch: { durationMin?: number }) => {
      day.set(patch.durationMin!)
      return true as const
    })
    const done = restoreTemplateLength({ date: TODAY, blockId: ofTpl.id, back: { name: 'Dzień zwykły', durationMin: 60 }, panel, change })
    await act(async () => undefined)
    expect(change).not.toHaveBeenCalled()
    saved(true)
    expect(await done).toBe(true)
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ durationMin: 30 }), { durationMin: 60 })
    const undo = useUi.getState().toasts.find((t) => t.text === lengthRestoredText('Dzień zwykły'))!.action!
    await act(async () => void (await undo.run()))
    expect(day.lengthNow()).toBe(30)
  })

  it('przegląd 3, uwaga 2: przywróć → wpisz 45 (zapis panelu w drodze) → „Cofnij” – czeka na zapis, 45 zostaje, dymek', async () => {
    const day = dayStub(30)
    const panel: { current: PanelSave | null } = { current: null }
    const change = vi.fn(async (_b: unknown, patch: { durationMin?: number }) => {
      day.set(patch.durationMin!)
      return true as const
    })
    expect(await restoreTemplateLength({ date: TODAY, blockId: ofTpl.id, back: { name: 'Dzień zwykły', durationMin: 60 }, panel, change })).toBe(true)
    expect(day.lengthNow()).toBe(60)
    // 45 typed in the panel: its save is on its way at the click of „Cofnij”.
    let saved: (v: boolean) => void = () => undefined
    void notePanelSave(
      panel,
      ofTpl.id,
      new Promise<boolean>((r) => (saved = r)).then((v) => {
        day.set(45)
        return v
      })
    )
    const undo = useUi.getState().toasts.find((t) => t.text === lengthRestoredText('Dzień zwykły'))!.action!
    const running = act(async () => void (await undo.run()))
    saved(true)
    await running
    expect(day.lengthNow()).toBe(45)
    expect(change).toHaveBeenCalledTimes(1)
    expect(day.edit).not.toHaveBeenCalled()
    expect(lastToast().text).toBe(LENGTH_KEPT_TEXT)
  })

  it('przegląd 3, uwaga 2: długość zmieniona w pliku między odczytem a turą zapisu „Cofnij” – zostaje (warunek w turze)', async () => {
    const day = dayStub(30)
    const panel: { current: PanelSave | null } = { current: null }
    const change = vi.fn(async (_b: unknown, patch: { durationMin?: number }) => {
      day.set(patch.durationMin!)
      return true as const
    })
    await restoreTemplateLength({ date: TODAY, blockId: ofTpl.id, back: { name: 'Dzień zwykły', durationMin: 60 }, panel, change })
    // The day's read says 60 (the plan), the file in the turn of the write – 50 (another computer).
    const rd = (window as unknown as { rd: { dayFiles: ReturnType<typeof vi.fn> } }).rd
    rd.dayFiles.mockImplementationOnce(async () => ({ [TODAY]: { schema: 1, date: TODAY, blocks: [{ ...planBlock({ id: ofTpl.id, categoryId: 'analiza', startMin: 600, durationMin: 50, origin: 'template', sourceId: 'b1' }) }] } }))
    const undo = useUi.getState().toasts.find((t) => t.text === lengthRestoredText('Dzień zwykły'))!.action!
    await act(async () => void (await undo.run()))
    expect(day.edit).not.toHaveBeenCalled()
    expect(lastToast().text).toBe(LENGTH_KEPT_TEXT)
  })
})

describe('„Przywróć długość z szablonu” w panelu (D656, T3086)', () => {
  it('`templateLengthBack`: długość dnia inna niż szablonu (także po zmianie szablonu) – długość szablonu; ustawiona przez wariant, równa, poza szablonem – nic', () => {
    expect(templateLengthBack([tplWith(C(2))], { ...ofTpl, durationMin: 45 }, TODAY)).toEqual({ name: 'Dzień zwykły', durationMin: 60 })
    expect(templateLengthBack([tplWith(C(2))], { ...ofTpl, durationMin: 45, byVariant: true }, TODAY)).toBeNull()
    expect(templateLengthBack([tplWith(C(2))], { ...ofTpl, durationMin: 60 }, TODAY)).toBeNull()
    expect(templateLengthBack([tplWith(C(2))], { ...ofTpl, id: 'x', origin: 'user', sourceId: null, durationMin: 45 }, TODAY)).toBeNull()
  })

  it('przycisk: słowa z długością szablonu, jeden zapis naraz, odmowa (wyjątek) – przycisk wraca', async () => {
    let finish: () => void = () => undefined
    const save = vi.fn(() => new Promise<void>((r) => (finish = r)))
    await render(createElement(LengthRestoreButton, { name: 'Dzień zwykły', minutes: 90, save }))
    const btn = q('block-length-restore') as HTMLButtonElement
    expect(btn.textContent).toBe(lengthRestoreLabel('Dzień zwykły', 90))
    expect(btn.textContent).toBe('Przywróć długość z szablonu „Dzień zwykły” (1 h 30 min)')
    await click(btn)
    expect(btn.disabled).toBe(true)
    await click(btn)
    expect(save).toHaveBeenCalledTimes(1)
    await act(async () => finish())
    expect(btn.disabled).toBe(false)
    save.mockImplementationOnce(() => Promise.reject(new Error('odmowa')))
    await click(btn)
    expect(btn.disabled).toBe(false)
  })
})
