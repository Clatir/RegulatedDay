// @vitest-environment jsdom
/**
 * D640: „Też w szablonie „X”” in the window of a tile's cost – only on a block of a template (the day's template or a copy by „Zastosuj”), in „Dziś”
 * (`Timeline.costTemplate`), „3 dni” and „Tydzień” (`BlockBox`). A click is one of the window's intents: when its turn comes it writes what the day has saved
 * (after the clicks before it; a refused one – what stays saved), the wheel's numbers not sent yet go first; nothing to do – the button is off. And the
 * buttons of the window wrap inside it (its width is fixed): „Jak podkategoria (20·−10·20·−10)” and a long name of a template never stand past its edge.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, RawRecord } from '@shared/api'
import { templateBlockId } from '@shared/engine/createDay'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import type { TileCost } from '@shared/model/blockCosts'
import type { Costs } from '@shared/model/categories'
import { templateJson } from '@shared/model/defaults'
import { planBlock, templateFrom, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { costsBeforeNote, saveTemplateCost, tileTemplate } from '@renderer/features/plan/templateCost'
import type { TileSource } from '@renderer/features/plan/costSourceSave'
import { sourceLabel } from '@shared/engine/costSource'
import { TEMPLATE_WAITS_TEXT } from '@renderer/features/plan/TileCost'
import { WHEEL_COMMIT_MS } from '@renderer/features/settings/SettingNumber'
import { DayGrid } from '@renderer/features/week/DayGrid'
import { WEEK_PPM } from '@renderer/features/week/weekLayout'
import { installEscape } from '@renderer/lib/escape'
import { resetWheel } from '@renderer/lib/wheel'
import { saveRecord, trySaveWith, useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

/** The edits a save made (`trySaveWith` runs its turn here – the entries are `editOf`'s, read back by their `after`). */
let sent: Array<{ rel: string; before: RawRecord | null; after: RawRecord | null }> = []
vi.mock('@renderer/store/data', async (orig) => ({
  ...(await orig<typeof import('@renderer/store/data')>()),
  editOf: (rel: string, before: RawRecord | null, after: RawRecord | null) => ({ rel, before, after }),
  trySaveWith: vi.fn(async (make: () => Promise<unknown[]> | unknown[]) => {
    try {
      const list = (await make()) as typeof sent
      sent.push(...list)
      return list.map(() => ({ status: 'applied' }))
    } catch (e) {
      lastRefusal = e instanceof Error ? e.message : String(e)
      return null
    }
  }),
  saveRecord: vi.fn(async () => [{ status: 'applied' }])
}))
vi.mock('@renderer/features/plan/costSave', async (orig) => ({ ...(await orig<typeof import('@renderer/features/plan/costSave')>()), saveTileCosts: vi.fn(async () => true) }))
let lastRefusal: string | null = null

const TODAY = '2026-11-18'
const TOMORROW = '2026-11-19'

let root: Root | null = null
let host: HTMLElement | null = null
let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  sent = []
  lastRefusal = null
  vi.mocked(trySaveWith).mockClear()
  vi.mocked(saveRecord).mockClear()
  useUi.setState({ toasts: [], page: 'today', day: null })
  useData.setState({ view: { today: TODAY, computers: [], templates: [], problems: [] } as unknown as DataView, templates: [], rd: rdFrom({}) })
  Element.prototype.scrollIntoView = () => undefined
  removeEscape = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
  useData.setState({ view: null, templates: [] })
  removeEscape?.()
  removeEscape = null
  vi.useRealTimers()
  resetWheel()
})

const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const render = async (el: ReturnType<typeof createElement>) => {
  resetWheel()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
}
const click = async (el: Element | null) => act(async () => void (el as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
const cost = (costs: Costs, o: Partial<TileCost> = {}): TileCost => ({ costs, base: { head: 3, emotions: 1, senses: 1, body: 0 }, own: false, edit: true, ...o })
const item = (c: TileCost): TimelineItem => ({ id: 'a', startMin: 600, endMin: 660, title: 'Blok a', marks: [], color: '#F2B66D', categoryId: 'analiza', background: false, movable: true, cost: c })
const C = (head: number, emotions = 1, senses = 1, body = 0): Costs => ({ head, emotions, senses, body })

/** The template's source of a tile (D640 as D649's source „szablon”): its name, the button's words, what it knows. */
const tplSource = (o: Partial<TileSource> = {}): TileSource => {
  const name = o.name ?? 'Dzień zwykły'
  return { kind: 'template', name, label: sourceLabel('template', name), holds: () => false, save: vi.fn(async () => true as const), ...o }
}

/** „Dziś” with one tile of cost `c` and the template's button (`tpl` – what the template knows; left out – none). */
async function today(c: TileCost, tpl?: Partial<TileSource>, onCosts = vi.fn(async (_id: string, _costs: Costs | null, _ask: unknown): Promise<boolean | 'asked'> => true)) {
  const save = vi.fn(async (_costs: Costs | null) => true as const)
  const t: TileSource | undefined = tpl ? tplSource({ save, ...tpl }) : undefined
  await render(createElement(Timeline, { items: [item(c)], markers: [], selected: null, onSelect: vi.fn(), onMove: vi.fn(), onCosts, from: 6 * 60, to: 22 * 60, costSource: t ? () => t : undefined }))
  await click(q('block-a-cost'))
  return { onCosts, save: (t?.save ?? save) as typeof save }
}

describe('„Też w szablonie” w okienku kosztu (D640)', () => {
  it('blok bez źródła (bez `costSource`) – przycisku nie ma; blok szablonu – „Zapisz na stałe w szablonie „Dzień zwykły””', async () => {
    await today(cost(C(3)))
    expect(q('cost-pop')).not.toBeNull()
    expect(q('cost-pop-source')).toBeNull()
    act(() => root!.unmount())
    host!.remove()
    await today(cost(C(3)), {})
    expect(q('cost-pop-source')!.textContent).toBe('Zapisz na stałe w szablonie „Dzień zwykły”')
    expect((q('cost-pop-source') as HTMLButtonElement).disabled).toBe(false)
  })

  it('szablon ma już ten koszt od dnia bloku – przycisk wyłączony z powodem; po zmianie liczby – czynny', async () => {
    const holds = vi.fn((c: Costs | null) => c != null && c.head === 3)
    await today(cost(C(3), { own: true }), { holds })
    const btn = q('cost-pop-source') as HTMLButtonElement
    expect(btn.disabled).toBe(true)
    expect(btn.title).toBe('Szablon „Dzień zwykły” ma już ten koszt')
    await click(q('cost-pop-head-plus'))
    expect((q('cost-pop-source') as HTMLButtonElement).disabled).toBe(false)
    expect(holds).toHaveBeenLastCalledWith(C(4))
  })

  it('klik po kroku: najpierw zapis dnia, potem szablon z tym, co dzień zapisał', async () => {
    let release: (v: boolean) => void = () => undefined
    const onCosts = vi.fn((_id: string, _c: Costs | null, _ask: unknown) => new Promise<boolean>((r) => (release = r)))
    const { save } = await today(cost(C(3)), {}, onCosts)
    await click(q('cost-pop-head-plus'))
    await click(q('cost-pop-source'))
    expect(onCosts).toHaveBeenCalledTimes(1)
    expect(save).not.toHaveBeenCalled()
    await act(async () => release(true))
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith(C(4))
    // The window shows what the day saved – the template's write changes nothing in it.
    expect((q('cost-pop-head-value') as HTMLInputElement).value).toBe('4')
  })

  it('„Jak podkategoria”, potem szablon – w szablonie też brak własnego kosztu (null)', async () => {
    const { save } = await today(cost(C(5), { own: true }), {})
    await click(q('cost-pop-reset'))
    await click(q('cost-pop-source'))
    expect(save).toHaveBeenCalledWith(null)
  })

  it('zapis dnia odrzucony – szablon dostaje koszt, który został zapisany, nie kliknięty', async () => {
    const onCosts = vi.fn(async (_id: string, _c: Costs | null, _ask: unknown) => false as const)
    const { save } = await today(cost(C(3), { own: true }), {}, onCosts)
    await click(q('cost-pop-head-plus'))
    await click(q('cost-pop-source'))
    expect(save).toHaveBeenCalledWith(C(3))
  })

  it('drugi klik, gdy pierwszy jeszcze czeka – jeden zapis szablonu', async () => {
    let release: (v: boolean) => void = () => undefined
    const onCosts = vi.fn((_id: string, _c: Costs | null, _ask: unknown) => new Promise<boolean>((r) => (release = r)))
    const { save } = await today(cost(C(3)), {}, onCosts)
    await click(q('cost-pop-head-plus'))
    await click(q('cost-pop-source'))
    await click(q('cost-pop-source'))
    await act(async () => release(true))
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('liczba z kółka jeszcze niewysłana idzie przed szablonem (klik nie czeka 0,4 s ciszy)', async () => {
    vi.useFakeTimers()
    const { onCosts, save } = await today(cost(C(3), { own: true }), {})
    const field = q('cost-pop-head-value')!
    const e = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -100 })
    Object.defineProperty(e, 'wheelDeltaY', { value: 120 })
    Object.defineProperty(e, 'wheelDelta', { value: 120 })
    act(() => void field.dispatchEvent(e))
    await click(q('cost-pop-source'))
    await act(async () => void vi.advanceTimersByTime(WHEEL_COMMIT_MS))
    expect(onCosts.mock.calls.map((c) => c[1])).toEqual([C(4)])
    expect(save).toHaveBeenCalledWith(C(4))
  })
})

describe('kolejka okienka a szablon (D640, uwagi z przeglądu)', () => {
  it('uwaga 2: szablon (zapis w toku) → „+” → szablon – drugi zapis idzie, z kosztem po kroku', async () => {
    let release: (v: true) => void = () => undefined
    const save = vi.fn((_c: Costs | null) => (save.mock.calls.length === 1 ? new Promise<true>((r) => (release = r)) : Promise.resolve(true as const)))
    await today(cost(C(3), { own: true }), { save })
    await click(q('cost-pop-source'))
    await click(q('cost-pop-head-plus'))
    await click(q('cost-pop-source'))
    await act(async () => release(true))
    expect(save.mock.calls.map((c) => c[0])).toEqual([C(3), C(4)])
  })

  it('runda 3, uwaga 4: tylko pierwsze zlecenie szablonu po pytaniu nic nie pisze – następny klik pisze to, co dzień zapisał', async () => {
    const onCosts = vi.fn(async (_id: string, _c: Costs | null, _ask: unknown) => 'asked' as const)
    const { save } = await today(cost(C(3), { own: true }), {}, onCosts)
    await click(q('cost-pop-head-plus'))
    await click(q('cost-pop-source'))
    expect(save).not.toHaveBeenCalled()
    expect(useUi.getState().toasts.at(-1)!.text).toBe('Szablonu nie zmieniono – zapis kosztu dnia czeka na rozstrzygnięcie.')
    await click(q('cost-pop-source'))
    expect(save).toHaveBeenCalledWith(C(3))
  })

  it('uwaga 6: zapis dnia przed kliknięciem skończył się pytaniem – szablonu nie zmieniono, dymek o tym mówi', async () => {
    const onCosts = vi.fn(async (_id: string, _c: Costs | null, _ask: unknown) => 'asked' as const)
    const { save } = await today(cost(C(3), { own: true }), {}, onCosts)
    await click(q('cost-pop-head-plus'))
    await click(q('cost-pop-source'))
    expect(save).not.toHaveBeenCalled()
    expect(useUi.getState().toasts.at(-1)!.text).toBe(TEMPLATE_WAITS_TEXT)
  })

  it('runda 2, uwaga 5: pytanie po zapisie dnia rozstrzygnięte (koszt kafelka zmienił się) – następny klik szablonu zapisuje', async () => {
    const onCosts = vi.fn(async (_id: string, _c: Costs | null, _ask: unknown) => 'asked' as const)
    const save = vi.fn(async (_c: Costs | null) => true as const)
    const t = tplSource({ save })
    const props = (c: TileCost) => ({ items: [item(c)], markers: [], selected: null, onSelect: vi.fn(), onMove: vi.fn(), onCosts, from: 6 * 60, to: 22 * 60, costSource: () => t })
    await render(createElement(Timeline, props(cost(C(3), { own: true }))))
    await click(q('block-a-cost'))
    await click(q('cost-pop-head-plus'))
    // The answer wrote 4 – the tile says it.
    await act(async () => root!.render(createElement(Timeline, props(cost(C(4), { own: true })))))
    await click(q('cost-pop-source'))
    expect(save).toHaveBeenCalledWith(C(4))
  })

  it('uwaga 7: zlecenie pamięta szablon z chwili kliknięcia (przycisk zmieniony, zanim przyszła jego kolej)', async () => {
    let release: (v: boolean) => void = () => undefined
    const onCosts = vi.fn((_id: string, _c: Costs | null, _ask: unknown) => new Promise<boolean>((r) => (release = r)))
    const first = tplSource()
    const other = tplSource({ name: 'Inny' })
    const props = (t: TileSource) => ({ items: [item(cost(C(3)))], markers: [], selected: null, onSelect: vi.fn(), onMove: vi.fn(), onCosts, from: 6 * 60, to: 22 * 60, costSource: () => t })
    await render(createElement(Timeline, props(first)))
    await click(q('block-a-cost'))
    await click(q('cost-pop-head-plus'))
    await click(q('cost-pop-source'))
    await act(async () => root!.render(createElement(Timeline, props(other))))
    await act(async () => release(true))
    expect(first.save).toHaveBeenCalledWith(C(4))
    expect(other.save).not.toHaveBeenCalled()
  })

  it('uwaga 10: stan przycisku liczony tylko przy otwartym okienku', async () => {
    const holds = vi.fn(() => false)
    const t = tplSource({ holds })
    await render(createElement(Timeline, { items: [item(cost(C(3)))], markers: [], selected: null, onSelect: vi.fn(), onMove: vi.fn(), onCosts: vi.fn(async () => true), from: 6 * 60, to: 22 * 60, costSource: () => t }))
    expect(holds).not.toHaveBeenCalled()
    await click(q('block-a-cost'))
    expect(holds).toHaveBeenCalled()
  })
})

describe('przyciski okienka mieszczą się w nim (zadanie 2)', () => {
  it('„Jak podkategoria (…)” i „Też w szablonie „…”” zawijają się w ramce okienka (bez stałej wysokości i `nowrap` przycisku)', async () => {
    await today(cost(C(20, -10, 20, -10), { base: C(20, -10, 20, -10) }), { name: 'Bardzo długa nazwa szablonu dnia z zajęciami na uczelni' })
    for (const id of ['cost-pop-reset', 'cost-pop-source']) {
      const cls = q(id)!.className.split(/\s+/)
      expect(cls).toEqual(expect.arrayContaining(['whitespace-normal', 'h-auto', '[overflow-wrap:anywhere]']))
    }
    expect(q('cost-pop-reset')!.textContent).toBe('Jak podkategoria (20·−10·20·−10)')
  })
})

/** A template with the block `b1` in a version from 2026-11-01 (its own cost `costs`). */
const template = (costs: Costs | null, o: Partial<Template> = {}): Template => ({
  id: 'zwykly',
  name: 'Dzień zwykły',
  dayType: 'zwykly',
  weekdays: [],
  versions: [{ from: '2026-11-01', blocks: [planBlock({ id: 'b1', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template', costs })], budgetMin: null, maxMin: null }],
  archived: false,
  ...o
})
const ofTemplate = (date: string) => ({ id: templateBlockId(date, 'zwykly', 'b1'), origin: 'template' as const, sourceId: 'b1' })

describe('„Tydzień”: kafelek bloku szablonu – szablon, własny – podkategoria (D640, D649)', () => {
  const named = { categoryId: 'analiza', variantId: null, routine: null, requests: [], note: '' }
  const day = (date: string, blocks: HorizonBlock[]): HorizonDay => ({ date, when: date === TODAY ? 'today' : 'future', read: 'full', dayType: 'zwykly', templateId: 'zwykly', frozen: false, blocks, wakeMin: null, bedtimeMin: null, boundary: null, extensionMin: 0, regen: null, studyMin: 0, sessions: { clean: 0, extended: 0, outsidePlan: 0 }, energy: null, budget: null })
  const box = (id: string, n: HorizonBlock['named']): HorizonBlock => ({ id, named: n, categoryId: 'analiza', startMin: 600, endMin: 660, state: 'planned', outsidePlan: false, background: false, cost: cost(C(3)) })

  it('jutro: blok szablonu – „Zapisz na stałe w szablonie „Dzień zwykły””; blok własny – jego podkategoria (D649)', async () => {
    const t = template(null)
    useData.setState({ templates: [t] })
    const tpl = ofTemplate(TOMORROW)
    await render(createElement(DayGrid, { days: [day(TODAY, []), day(TOMORROW, [box(tpl.id, { ...named, origin: 'template', sourceId: 'b1' }), { ...box('own', { ...named, origin: 'user', sourceId: null }), startMin: 700, endMin: 760 }])], from: 360, to: 1320, ppm: WEEK_PPM, mode: 'week', openCard: null, onCardOpened: () => undefined }))
    await click(q(`week-block-${TOMORROW}-${tpl.id}-cost`))
    expect(q('cost-pop-source')!.textContent).toBe('Zapisz na stałe w szablonie „Dzień zwykły”')
    expect(q('cost-pop-source')!.getAttribute('data-source')).toBe('template')
    await click(q(`week-block-${TOMORROW}-${tpl.id}-cost`))
    await click(q(`week-block-${TOMORROW}-own-cost`))
    expect(q('cost-pop')).not.toBeNull()
    expect(q('cost-pop-source')!.getAttribute('data-source')).toBe('category')
  })
})

describe('`tileTemplate` i `saveTemplateCost` (D640)', () => {
  /** The template's record in the view (what `rawRecord` reads). */
  const inView = (t: Template) => {
    const raw = templateJson(t)
    useData.setState({ view: { today: TODAY, computers: [], templates: [raw], problems: [] } as unknown as DataView, templates: [t] })
    return raw
  }

  it('`tileTemplate`: tylko blok szablonu (po id dnia), nie zarchiwizowany, z blokiem w wersji dnia', () => {
    const t = template(C(3))
    expect(tileTemplate([t], ofTemplate(TODAY), TODAY, TODAY)!.name).toBe('Dzień zwykły')
    expect(tileTemplate([t], { id: 'own', origin: 'user', sourceId: null }, TODAY, TODAY)).toBeUndefined()
    expect(tileTemplate([{ ...t, archived: true }], ofTemplate(TODAY), TODAY, TODAY)).toBeUndefined()
    expect(tileTemplate([t], { ...ofTemplate(TODAY), sourceId: 'gone', id: templateBlockId(TODAY, 'zwykly', 'gone') }, TODAY, TODAY)).toBeUndefined()
    // `holds`: the template has this cost already from the block's day on.
    const tt = tileTemplate([t], ofTemplate(TODAY), TODAY, TODAY)!
    expect(tt.holds(C(3))).toBe(true)
    expect(tt.holds(C(4))).toBe(false)
  })

  it('zapis: wersja w miejscu z kosztem od dnia bloku (dni przed – dawny koszt), dymek „… od dziś · Cofnij” = plik sprzed kliknięcia', async () => {
    const raw = inView(template(C(3)))
    expect(await saveTemplateCost({ templateId: 'zwykly', date: TODAY, blockId: 'b1' }, C(5), { today: TODAY })).toBe(true)
    expect(sent).toHaveLength(1)
    expect(sent[0]!.rel).toBe('templates/zwykly.json')
    const after = templateFrom(sent[0]!.after)!
    expect(after.versions.map((v) => v.from)).toEqual(['2026-11-01'])
    expect(after.versions[0]!.blocks[0]!.costs).toEqual(C(5))
    expect(after.versions[0]!.blocks[0]!.costsFrom).toEqual({ steps: [{ until: TODAY, costs: C(3) }], after: C(5) })
    const t = useUi.getState().toasts.at(-1)!
    expect(t.text).toBe('Zapisano koszt na stałe w szablonie „Dzień zwykły” od dziś')
    expect(t.action?.label).toBe('Cofnij')
    await act(async () => void (await t.action!.run()))
    expect(saveRecord).toHaveBeenCalledWith('templates/zwykly.json', sent[0]!.after, raw)
  })

  it('blok jutra – „od 19.11”; szablon ma już ten koszt – bez zapisu i bez dymka', async () => {
    inView(template(C(3)))
    await saveTemplateCost({ templateId: 'zwykly', date: TOMORROW, blockId: 'b1' }, C(6), { today: TODAY })
    expect(useUi.getState().toasts.at(-1)!.text).toBe('Zapisano koszt na stałe w szablonie „Dzień zwykły” od 19.11')
    sent = []
    useUi.setState({ toasts: [] })
    inView(template(C(3)))
    expect(await saveTemplateCost({ templateId: 'zwykly', date: TODAY, blockId: 'b1' }, C(3), { today: TODAY })).toBe(true)
    expect(sent).toEqual([])
    expect(useUi.getState().toasts).toEqual([])
  })

  it('uwaga 8: przycisk i zapis liczą od jednego „dziś” – widoku (nie od zegara komputera)', async () => {
    const t = template(C(3))
    inView(t)
    expect(await tileTemplate([t], ofTemplate(TODAY), TODAY, TODAY)!.save(C(5))).toBe(true)
    expect(templateFrom(sent[0]!.after)!.versions[0]!.blocks[0]!.costsFrom).toEqual({ steps: [{ until: TODAY, costs: C(3) }], after: C(5) })
  })

  it('uwaga 9: dymek podaje dzień, od którego zmiana naprawdę wchodzi (wersja zaczyna się później – jej początek)', async () => {
    inView({ ...template(C(3)), versions: [{ from: '2026-12-01', blocks: [planBlock({ id: 'b1', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template', costs: C(3) })], budgetMin: null, maxMin: null }] })
    await saveTemplateCost({ templateId: 'zwykly', date: TODAY, blockId: 'b1' }, C(5), { today: TODAY })
    expect(useUi.getState().toasts.at(-1)!.text).toBe('Zapisano koszt na stałe w szablonie „Dzień zwykły” od 01.12')
  })

  it('uwaga 12: notka „Szablonów” – okresy wersji pokazanej, ucięte na początku następnej wersji', () => {
    const b = { ...planBlock({ id: 'b1', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template', costs: C(6) }), costsFrom: { steps: [{ until: '2026-11-25', costs: C(3) }, { until: '2026-11-28', costs: null }], after: C(6) } }
    expect(costsBeforeNote(b, TOMORROW)).toBe('Koszt bloku – do 24.11: 3 · 1 · 1 · 0; do 27.11: jak podkategoria; od 28.11: 6 · 1 · 1 · 0.')
    expect(costsBeforeNote(b, TOMORROW, '2026-11-26')).toBe('Koszt bloku – do 24.11: 3 · 1 · 1 · 0; do 25.11: jak podkategoria.')
    expect(costsBeforeNote(b, TOMORROW, '2026-11-28')).toBe('Koszt bloku – do 24.11: 3 · 1 · 1 · 0; do 27.11: jak podkategoria.')
    expect(costsBeforeNote(b, '2026-11-28')).toBeNull()
  })

  it('blok zniknął z szablonu w międzyczasie – odmowa z powodem, nic nie zapisane', async () => {
    inView({ ...template(C(3)), versions: [{ from: '2026-11-01', blocks: [], budgetMin: null, maxMin: null }] })
    expect(await saveTemplateCost({ templateId: 'zwykly', date: TODAY, blockId: 'b1' }, C(5), { today: TODAY })).toBe(false)
    expect(lastRefusal).toBe('w szablonie „Dzień zwykły” nie ma już tego bloku.')
    expect(sent).toEqual([])
  })
})
