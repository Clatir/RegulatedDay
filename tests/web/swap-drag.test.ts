// @vitest-environment jsdom
/**
 * Zamiana przeciągnięciem (D720) w oknie: o geście decyduje połowa chwytu – lewa jak dotąd (godzina, D492 na prawe 40 % celu, Ctrl – kopia D513,
 * grupa D531), prawa (kursor ⇄) i upuszczenie na blok, który przyjmuje zamianę – cały kafelek celu, z ramką i podpisem „⇄ Zamień z „…””; „Dziś”
 * zapisuje ją jedną zmianą z dymkiem „Zamieniono: A ↔ B · Cofnij”, „Szablony” – jedną zmianą wersji, „Tydzień” – jak przeciągnięcie grupy (także
 * między dniami), z jednym „Cofnij”.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, DayData, EditEntry, RawRecord, RdApi } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { computeDay } from '@shared/engine/day'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import { dayFileFrom, planBlock, type PlanBlock, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { grabHalf, SWAP_CURSOR } from '@renderer/features/plan/parallelDrag'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { dragDaySwap } from '@renderer/features/plan/groupDrag'
import { saveSwap } from '@renderer/features/today/dayActions'
import { daySwap } from '@renderer/features/today/dayPush'
import { sampleDay, templateDayOf, versionFrom } from '@renderer/features/templates/templateDay'
import { templateSwap } from '@renderer/features/templates/templatePush'
import { DayGrid } from '@renderer/features/week/DayGrid'
import { WEEK_PPM } from '@renderer/features/week/weekLayout'
import { weekSwap } from '@renderer/features/week/weekViews'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import { undoGroupLine, useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { block, lm, Scenario } from '../unit/engine/dsl'

const data = useData.getState()
let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  removeEscape = installEscape()
})
afterAll(() => removeEscape?.())
let root: Root | null = null
let host: HTMLElement | null = null
const capture = ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture'] as const
beforeEach(() => {
  for (const name of capture) Object.defineProperty(Element.prototype, name, { value: name === 'hasPointerCapture' ? () => false : () => undefined, configurable: true, writable: true })
})
afterEach(() => {
  for (const name of capture) Reflect.deleteProperty(Element.prototype, name)
  Reflect.deleteProperty(document, 'elementsFromPoint')
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  vi.restoreAllMocks()
  Reflect.deleteProperty(window, 'rd')
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
})

const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const toasts = () => useUi.getState().toasts.map((t) => `${t.text}${t.action ? ` · ${t.action.label}` : ''}`)

describe('D720 – połowa chwytu (grabHalf)', () => {
  it('prawa połowa od środka kafelka (włącznie), lewa – przed nim; kafelek bez szerokości – lewa', () => {
    const r = { left: 100, right: 300 }
    expect(grabHalf(199, r)).toBe('left')
    expect(grabHalf(200, r)).toBe('right')
    expect(grabHalf(299, r)).toBe('right')
    expect(grabHalf(100, r)).toBe('left')
    expect(grabHalf(50, { left: 0, right: 0 })).toBe('left')
  })
})

describe('D720 – gest na osi (Timeline)', () => {
  const PPM = 1.1
  const LO = 360
  const item = (id: string, startMin: number, endMin: number): TimelineItem => ({ id, startMin, endMin, title: id.toUpperCase(), marks: [], color: '#79AFAB', categoryId: 'inne', background: false, movable: true })
  const items = [item('a', 600, 630), item('b', 660, 690), item('c', 720, 750)]
  /** Where each tile stands on the screen: 200 px wide from 0, its minutes from the axis' top (0). */
  const top = (min: number) => (min - LO) * PPM
  const tileRect = (i: TimelineItem) => rect(0, top(i.startMin), 200, (i.endMin - i.startMin) * PPM)
  function screen() {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const id = (this as HTMLElement).dataset?.tileId
      const i = items.find((x) => x.id === id)
      return i ? tileRect(i) : rect(0, 0, 0, 0)
    })
    // The tiles under a point (topmost first) – those whose rectangle holds it.
    Object.defineProperty(document, 'elementsFromPoint', {
      value: (x: number, y: number) => [...host!.querySelectorAll<HTMLElement>('[data-tile-id]')].filter((el) => {
        const r = el.getBoundingClientRect()
        return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
      }),
      configurable: true,
      writable: true
    })
  }
  function pointer(target: EventTarget, type: string, x: number, y: number, o: { ctrlKey?: boolean; buttons?: number } = {}): void {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: o.buttons ?? 1, ctrlKey: o.ctrlKey === true })
    Object.defineProperty(e, 'pointerId', { value: 1 })
    act(() => void target.dispatchEvent(e))
  }
  type Props = Partial<Parameters<typeof Timeline>[0]>
  async function mount(extra: Props) {
    screen()
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(Timeline, { items, markers: [], selected: null, onSelect: () => undefined, from: 360, to: 1320, ...extra })))
    return (id: string) => q(`block-${id}`)!
  }
  // „b” takes a swap, „c” does not (e.g. begun) – it takes only D492's drop onto its right part.
  const swapPreview = vi.fn((_id: string, target: string) => (target === 'b' ? { text: '⇄ Zamień z „B”', span: { startMin: 630, endMin: 660 } } : null))
  const parallelPreview = vi.fn((_id: string, target: string) => ({ text: `Równolegle z ${target.toUpperCase()}`, span: { startMin: 660, endMin: 690 }, pushed: null }))
  const fns = () => ({ onMove: vi.fn(), onSwap: vi.fn(() => ({ startMin: 630, endMin: 660 })), onParallel: vi.fn(() => ({ startMin: 660, endMin: 690 })), onCopy: vi.fn() })
  beforeEach(() => {
    swapPreview.mockClear()
    parallelPreview.mockClear()
  })

  it('chwyt w prawej połowie i upuszczenie na lewą część innego bloku – zamiana: ramka na celu, „⇄ Zamień z „B””, puszczenie – onSwap (nie ruch, nie D492)', async () => {
    const f = fns()
    const tile = await mount({ ...f, swapPreview, parallelPreview })
    // Grabbed at x = 150 (right half of 200 px), over „b” at x = 40 (its left part – no D492 there).
    pointer(tile('a'), 'pointerdown', 150, top(600) + 10)
    pointer(tile('a'), 'pointermove', 40, top(660) + 15)
    expect(q('swap-hint')!.textContent).toBe('⇄ Zamień z „B”')
    expect(tile('b').getAttribute('data-swap-target')).toBe('true')
    expect(tile('b').className).toContain('ring-2')
    expect(q('parallel-hint')).toBeNull()
    pointer(tile('a'), 'pointerup', 40, top(660) + 15, { buttons: 0 })
    expect(f.onSwap).toHaveBeenCalledWith('a', 'b')
    expect(f.onMove).not.toHaveBeenCalled()
    expect(f.onParallel).not.toHaveBeenCalled()
  })

  it('chwyt z prawej nad prawą częścią celu – zamiana wygrywa z D492', async () => {
    const f = fns()
    const tile = await mount({ ...f, swapPreview, parallelPreview })
    pointer(tile('a'), 'pointerdown', 150, top(600) + 10)
    pointer(tile('a'), 'pointermove', 170, top(660) + 15)
    expect(q('swap-hint')).not.toBeNull()
    expect(q('parallel-hint')).toBeNull()
    pointer(tile('a'), 'pointerup', 170, top(660) + 15, { buttons: 0 })
    expect(f.onSwap).toHaveBeenCalledWith('a', 'b')
    expect(f.onParallel).not.toHaveBeenCalled()
  })

  it('chwyt w lewej połowie – jak dotąd: na prawą część celu D492 („Równolegle z …”), bez pytania o zamianę', async () => {
    const f = fns()
    const tile = await mount({ ...f, swapPreview, parallelPreview })
    pointer(tile('a'), 'pointerdown', 40, top(600) + 10)
    pointer(tile('a'), 'pointermove', 170, top(660) + 15)
    expect(q('parallel-hint')!.textContent).toBe('Równolegle z B')
    expect(q('swap-hint')).toBeNull()
    expect(swapPreview).not.toHaveBeenCalled()
    pointer(tile('a'), 'pointerup', 170, top(660) + 15, { buttons: 0 })
    expect(f.onParallel).toHaveBeenCalledWith('a', 'b')
    expect(f.onSwap).not.toHaveBeenCalled()
  })

  it('chwyt z prawej nad blokiem, który zamiany nie przyjmuje – zwykły ruch na godzinę, także na jego prawej części (D492 tylko z lewej, T3460)', async () => {
    const f = fns()
    const tile = await mount({ ...f, swapPreview, parallelPreview })
    pointer(tile('a'), 'pointerdown', 150, top(600) + 10)
    pointer(tile('a'), 'pointermove', 170, top(720) + 15)
    expect(q('swap-hint')).toBeNull()
    expect(q('parallel-hint')).toBeNull()
    expect(parallelPreview).not.toHaveBeenCalled()
    pointer(tile('a'), 'pointerup', 170, top(720) + 15, { buttons: 0 })
    expect(f.onParallel).not.toHaveBeenCalled()
    expect(f.onSwap).not.toHaveBeenCalled()
    // 137 px down: 125 min on the 5-min grid – 12:05.
    expect(f.onMove).toHaveBeenCalledWith('a', 725)
  })

  it('chwyt z prawej i puste miejsce – zwykłe przesunięcie na godzinę', async () => {
    const f = fns()
    const tile = await mount({ ...f, swapPreview, parallelPreview })
    pointer(tile('a'), 'pointerdown', 150, top(600) + 10)
    pointer(tile('a'), 'pointermove', 150, top(800) + 10)
    pointer(tile('a'), 'pointerup', 150, top(800) + 10, { buttons: 0 })
    expect(f.onMove).toHaveBeenCalledWith('a', 800)
    expect(f.onSwap).not.toHaveBeenCalled()
  })

  it('Ctrl – kopia (D513), połowa chwytu nie gra roli', async () => {
    const f = fns()
    const tile = await mount({ ...f, swapPreview, parallelPreview })
    pointer(tile('a'), 'pointerdown', 150, top(600) + 10, { ctrlKey: true })
    pointer(tile('a'), 'pointermove', 40, top(660) + 15, { ctrlKey: true })
    expect(q('swap-hint')).toBeNull()
    pointer(tile('a'), 'pointerup', 40, top(660) + 15, { ctrlKey: true, buttons: 0 })
    expect(f.onCopy).toHaveBeenCalled()
    expect(f.onSwap).not.toHaveBeenCalled()
  })

  it('zaznaczona grupa (D531) – przeciąga grupę, bez zamiany', async () => {
    const f = fns()
    const drop = vi.fn()
    const tile = await mount({ ...f, swapPreview, parallelPreview, groupDrag: { has: (id) => id === 'a' || id === 'c', preview: () => null, drop } })
    pointer(tile('a'), 'pointerdown', 150, top(600) + 10)
    pointer(tile('a'), 'pointermove', 40, top(660) + 15)
    expect(q('swap-hint')).toBeNull()
    pointer(tile('a'), 'pointerup', 40, top(660) + 15, { buttons: 0 })
    // 71 px down – 65 min on the 5-min grid: the group's difference.
    expect(drop).toHaveBeenCalledWith('a', 65, false)
    expect(f.onSwap).not.toHaveBeenCalled()
  })

  it('kursor ⇄ nad prawą połową przeciągalnego kafelka (bez trzymanego bloku); lewa – zwykły chwyt', async () => {
    const tile = await mount({ ...fns(), swapPreview, parallelPreview })
    pointer(tile('a'), 'pointermove', 150, top(600) + 10, { buttons: 0 })
    expect(tile('a').style.cursor).toBe(SWAP_CURSOR)
    expect(tile('a').style.cursor).toContain('data:image/svg+xml')
    pointer(tile('a'), 'pointermove', 40, top(600) + 10, { buttons: 0 })
    expect(tile('a').style.cursor).toBe('')
    expect(tile('a').className).toContain('cursor-grab')
  })

  it('bez zamiany (kreator: brak `swapPreview`/`onSwap`) – prawa połowa jak dotąd: D492, bez kursora ⇄', async () => {
    const f = fns()
    const tile = await mount({ onMove: f.onMove, onParallel: f.onParallel, parallelPreview })
    pointer(tile('a'), 'pointermove', 150, top(600) + 10, { buttons: 0 })
    expect(tile('a').style.cursor).toBe('')
    pointer(tile('a'), 'pointerdown', 150, top(600) + 10)
    pointer(tile('a'), 'pointermove', 170, top(660) + 15)
    pointer(tile('a'), 'pointerup', 170, top(660) + 15, { buttons: 0 })
    expect(f.onParallel).toHaveBeenCalledWith('a', 'b')
  })
})

// Far ahead of the real clock (the write counts „today” from it): every day of the test is a day to come.
const TODAY = '2098-12-31'
const MON = '2099-01-05'
const TUE = '2099-01-06'
const WED = '2099-01-07'
const flex = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
const fileOf = (date: string, plan: readonly PlanBlock[]): RawRecord => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })
const dateOf = (rel: string) => /(\d{4}-\d{2}-\d{2})\.json$/.exec(rel)![1]!
const startsOf = (raw: RawRecord | null | undefined, date: string) => {
  const f = dayFileFrom(raw ?? {}, date)
  return Object.fromEntries(f.blocks.filter((b) => !f.movedTo?.[b.id]).map((b) => [b.id, b.startMin]))
}

/** The folder as the window sees it: the day files change as the edits apply (every edit sent kept, in its order). */
function stub(start: Record<string, RawRecord | null>) {
  const files: Record<string, RawRecord | null> = { ...start }
  const sent: EditEntry[][] = []
  const rd: Partial<RdApi> = {
    dayFiles: vi.fn(async (dates: readonly string[]) => Object.fromEntries(dates.map((d) => [d, files[d] ?? null]))),
    dayData: async (date) => ({ date, dayFile: files[date] ?? null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }) as DayData,
    edit: async (entries) => {
      sent.push(entries)
      return entries.map((e) => {
        const date = dateOf(e.rel)
        files[date] = e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (files[date] ?? {}))
        return { status: 'applied' as const }
      })
    },
    planPushed: async () => undefined,
    dataView: async () => ({ today: TODAY }) as DataView
  }
  Object.defineProperty(window, 'rd', { value: rd, configurable: true, writable: true })
  useData.setState({ view: { today: TODAY, allDay: [], computers: [], attachments: [] } as unknown as DataView })
  return { files, sent }
}

describe('D720 – „Dziś”: reguły pary i zapis jednym „Cofnij”', () => {
  function day(plan: PlanBlock[], date = MON) {
    const s = new Scenario({ date, plan }).observe('07:00', null)
    const ctx = s.contextAt(s.at('06:00'))
    return { ctx, state: computeDay(ctx) }
  }
  const itemOf = (b: PlanBlock, o: Partial<TimelineItem> = {}) => ({ id: b.id, startMin: b.startMin!, endMin: b.startMin! + b.durationMin, movable: true as const, ...o })
  const nameOf = (b: PlanBlock) => `blok ${b.id}`

  it('A 9:00–10:00, B 10:00–10:30: B 9:00–9:30, A 9:30–10:30; podpis „⇄ Zamień z „blok b””, przytrzymanie w nowym miejscu', () => {
    const plan = [flex('a', '09:00', 60), flex('b', '10:00', 30)]
    const s = daySwap(day(plan), plan.map((b) => itemOf(b)), 'a', 'b', 0, nameOf)!
    expect(s.c.block.startMin).toBe(lm('09:30'))
    expect(s.c.others).toEqual([{ id: 'b', patch: { startMin: lm('09:00') } }])
    expect(s.text).toBe('⇄ Zamień z „blok b”')
    expect(s.names).toEqual(['blok a', 'blok b'])
    expect(s.span).toEqual({ startMin: lm('09:30'), endMin: lm('10:30') })
  })

  it('cel nieprzeciągalny, ten sam blok, bloki jednej grupy – bez zamiany; miniony niezaczęty – tylko na „teraz” albo później', () => {
    const plan = [flex('a', '09:00', 60), flex('b', '10:00', 30), flex('e', '09:00', 30, { alongside: 'a' })]
    const d = day(plan)
    const items = plan.map((b) => itemOf(b))
    expect(daySwap(d, items.map((i) => (i.id === 'b' ? { ...i, movable: undefined } : i)), 'a', 'b', 0, nameOf)).toBeNull()
    expect(daySwap(d, items, 'a', 'a', 0, nameOf)).toBeNull()
    expect(daySwap(d, items, 'a', 'e', 0, nameOf)).toBeNull()
    // „a” gone by (D706): it would go to 9:30 – before now (10:00): no swap; now 9:00 – it may.
    const gone = items.map((i) => (i.id === 'a' ? { ...i, movable: undefined, ahead: true as const } : i))
    expect(daySwap(d, gone, 'a', 'b', lm('10:00'), nameOf)).toBeNull()
    expect(daySwap(d, gone, 'a', 'b', lm('09:00'), nameOf)).not.toBeNull()
  })

  it('zapis: oba bloki jednym wpisem dnia; dymek „Zamieniono: blok a ↔ blok b · Cofnij”, „Cofnij” – jak przed', async () => {
    const plan = [flex('a', '09:00', 60), flex('b', '12:00', 30)]
    const s = stub({ [MON]: fileOf(MON, plan) })
    const d = day(plan)
    const sw = daySwap(d, plan.map((b) => itemOf(b)), 'a', 'b', 0, nameOf)!
    await saveSwap(MON, s.files[MON]!, plan, sw.c, { other: sw.other, names: sw.names }, null, { text: null })
    expect(s.sent).toHaveLength(1)
    expect(startsOf(s.files[MON], MON)).toEqual({ a: lm('11:30'), b: lm('09:00') })
    expect(toasts()).toEqual(['Zamieniono: blok a ↔ blok b · Cofnij'])
    await act(async () => void (await useUi.getState().toasts[0]!.action!.run()))
    await vi.waitFor(() => expect(startsOf(s.files[MON], MON)).toEqual({ a: lm('09:00'), b: lm('12:00') }))
  })

  it('zakotwiczony „po bloku” jednego z pary zostaje tam, gdzie stał, z godziną (D708 p. 3)', async () => {
    const plan = [flex('a', '09:00', 60), { ...flex('z', '10:00', 30), startMin: null, anchor: 'a' }, flex('b', '12:00', 30)]
    const s = stub({ [MON]: fileOf(MON, plan) })
    const d = day(plan)
    const items = [itemOf(plan[0]!), { id: 'z', startMin: lm('10:00'), endMin: lm('10:30') }, itemOf(plan[2]!)]
    const sw = daySwap(d, items, 'a', 'b', 0, nameOf)!
    await saveSwap(MON, s.files[MON]!, plan, sw.c, { other: sw.other, names: sw.names }, null)
    const file = dayFileFrom(s.files[MON]!, MON)
    expect(file.blocks.map((b) => [b.id, b.startMin, b.anchor ?? null])).toEqual([
      ['a', lm('11:30'), null],
      ['z', lm('10:00'), null],
      ['b', lm('09:00'), null]
    ])
  })
})

describe('D720 – „Szablony”: zamiana jedną zmianą wersji', () => {
  const FROM = '2026-11-16'
  const tb = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => planBlock({ id, categoryId: 'inne', startMin: lm(at), durationMin: min, origin: 'template', ...o })
  const dayOf = (blocks: PlanBlock[]) => {
    const t: Template = { id: 'zw', name: 'Dzień zwykły', dayType: 'zwykly', weekdays: [], versions: [{ from: '2000-01-01', blocks, budgetMin: null, maxMin: null }], archived: false }
    useData.setState({ templates: [t], rd: rdFrom(undefined) })
    return templateDayOf(t, versionFrom(t, FROM), sampleDay(t, FROM), { changes: rdFrom(undefined).settings, lectures: [], routines: [] })
  }
  const at = (id: string, from: string, to: string) => ({ id, startMin: lm(from), endMin: lm(to) })

  it('A 18:00–19:00, B 19:30–20:00: B 18:00, A 19:00 – w godzinach szablonu, po id w wersji, nic nie rozsunięte', () => {
    const c = templateSwap(dayOf([tb('a', '18:00', 60), tb('b', '19:30', 30), tb('n', '19:15', 30)]), at('a', '18:00', '19:00'), at('b', '19:30', '20:00'))!
    expect(c.patches).toEqual([
      { id: 'a', patch: { startMin: lm('19:00') } },
      { id: 'b', patch: { startMin: lm('18:00') } }
    ])
    expect(c.pushed).toBe(0)
    expect(c.span).toEqual({ startMin: lm('19:00'), endMin: lm('20:00') })
  })

  it('bloki jednej grupy równoległej – bez zamiany', () => {
    expect(templateSwap(dayOf([tb('a', '18:00', 60), tb('e', '18:00', 30, { alongside: 'a' })]), at('a', '18:00', '19:00'), at('e', '18:00', '18:30'))).toBeNull()
  })
})

describe('D720 – „Tydzień”: reguły kolumn, zapis obu dni jedną zmianą, jedno „Cofnij”', () => {
  const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
  const hb = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, movable: true, ...o })
  const name = (b: HorizonBlock) => `blok ${b.id}`

  it('weekSwap: między dniami każdy idzie do dnia drugiego; dzień miniony, blok nieprzeciągalny, jedna grupa – bez zamiany', () => {
    const a = hb('a', lm('16:00'), lm('17:00'))
    const b = hb('b', lm('08:00'), lm('08:30'))
    expect(weekSwap({ date: MON, block: a }, { date: WED, block: b }, TODAY, 0, name)).toEqual({ target: 'b', date: WED, name: 'blok b', text: '⇄ Zamień z „blok b”', a: { date: WED, startMin: lm('07:30') }, b: { date: MON, startMin: lm('16:00') }, durationMin: 60 })
    // Monday has gone by.
    expect(weekSwap({ date: MON, block: a }, { date: WED, block: b }, TUE, 0, name)).toBeNull()
    expect(weekSwap({ date: MON, block: a }, { date: WED, block: { ...b, movable: undefined } }, TODAY, 0, name)).toBeNull()
    expect(weekSwap({ date: MON, block: a }, { date: MON, block: hb('e', lm('16:00'), lm('16:30'), { alongside: 'a' }) }, TODAY, 0, name)).toBeNull()
    // A block gone by of today (D706, `ahead`) – begun or not (T3454) – only to now or later.
    expect(weekSwap({ date: MON, block: { ...a, movable: undefined, ahead: true, state: 'ran' } }, { date: MON, block: hb('c', lm('18:00'), lm('19:00')) }, MON, lm('17:30'), name)).not.toBeNull()
    expect(weekSwap({ date: MON, block: { ...a, movable: undefined, ahead: true, state: 'missed' } }, { date: MON, block: hb('c', lm('18:00'), lm('19:00')) }, MON, lm('17:30'), name)).not.toBeNull()
    expect(weekSwap({ date: MON, block: { ...a, movable: undefined, ahead: true, state: 'missed' } }, { date: MON, block: hb('c', lm('18:00'), lm('19:00')) }, MON, lm('18:30'), name)).toBeNull()
  })

  it('między dniami: poniedziałek ↔ środa jedną zmianą (dzień docelowy najpierw); dymek „Zamieniono…”, „Cofnij” – oba dni jak przed', async () => {
    // The default day has its sessions 08:00–11:00 and 14:00–17:00: the blocks stand beside them.
    const s = stub({ [MON]: fileOf(MON, [flex('a', '18:00', 60)]), [WED]: fileOf(WED, [flex('b', '12:00', 30)]) })
    const r = await dragDaySwap({ view: 'week', a: { date: MON, id: 'a', to: WED, startMin: lm('11:30') }, b: { date: WED, id: 'b', to: MON, startMin: lm('18:00') }, text: 'Zamieniono: blok a ↔ blok b' })
    expect(r.status).toBe('saved')
    // ONE edit: the halves that bring the blocks first, then those that let them go.
    expect(s.sent).toHaveLength(1)
    expect(startsOf(s.files[MON], MON)).toEqual({ b: lm('18:00') })
    expect(startsOf(s.files[WED], WED)).toEqual({ a: lm('11:30') })
    expect(toasts()).toEqual(['Zamieniono: blok a ↔ blok b · Cofnij'])
    await act(async () => void (await useUi.getState().toasts[0]!.action!.run()))
    expect(startsOf(s.files[MON], MON)).toEqual({ a: lm('18:00') })
    expect(startsOf(s.files[WED], WED)).toEqual({ b: lm('12:00') })
  })

  it('w jednym dniu: drugi blok pod przeniesionym – linia z „Rozsuń” i „Cofnij” (jak po ruchu, D708); „Rozsuń” przesuwa go za nie', async () => {
    // a 11:00–12:00, b 12:00–12:30, c 12:15–13:15: b → 11:00–11:30, a → 11:30–12:30 (on c).
    const s = stub({ [TUE]: fileOf(TUE, [flex('a', '11:00', 60), flex('b', '12:00', 30), flex('c', '12:15', 60)]) })
    await dragDaySwap({ view: 'week', a: { date: TUE, id: 'a', to: TUE, startMin: lm('11:30') }, b: { date: TUE, id: 'b', to: TUE, startMin: lm('11:00') }, text: 'Zamieniono: blok a ↔ blok b' })
    expect(startsOf(s.files[TUE], TUE)).toEqual({ a: lm('11:30'), b: lm('11:00'), c: lm('12:15') })
    expect(useGroupLine.getState().lines.week?.text).toBe('Zamieniono: blok a ↔ blok b · Nakłada się na 1 blok')
    expect(toasts()).toEqual([])
    const spread = useGroupLine.getState().lines.week!.act!
    expect(spread.label).toBe('Rozsuń')
    await act(async () => void (await spread.run()))
    expect(startsOf(s.files[TUE], TUE)).toEqual({ a: lm('11:30'), b: lm('11:00'), c: lm('12:30') })
  })

  it('w jednym dniu bez nakładania: dymek, „Cofnij” – tylko pola, które zamiana ustawiła', async () => {
    const s = stub({ [TUE]: fileOf(TUE, [flex('a', '11:00', 60), flex('b', '12:30', 30)]) })
    await dragDaySwap({ view: 'week', a: { date: TUE, id: 'a', to: TUE, startMin: lm('12:00') }, b: { date: TUE, id: 'b', to: TUE, startMin: lm('11:00') }, text: 'Zamieniono: blok a ↔ blok b' })
    expect(startsOf(s.files[TUE], TUE)).toEqual({ a: lm('12:00'), b: lm('11:00') })
    expect(toasts()).toEqual(['Zamieniono: blok a ↔ blok b · Cofnij'])
    await act(async () => void (await useUi.getState().toasts[0]!.action!.run()))
    expect(startsOf(s.files[TUE], TUE)).toEqual({ a: lm('11:00'), b: lm('12:30') })
  })

  it('blok, który w międzyczasie się zaczął albo zniknął – nic nie zapisano („Nie zapisano: …”)', async () => {
    const s = stub({ [TUE]: fileOf(TUE, [flex('a', '09:00', 60)]) })
    await dragDaySwap({ view: 'week', a: { date: TUE, id: 'a', to: TUE, startMin: lm('11:30') }, b: { date: TUE, id: 'b', to: TUE, startMin: lm('09:00') }, text: 'Zamieniono: blok a ↔ blok b' })
    expect(s.sent).toEqual([])
    expect(toasts()[0]).toMatch(/^Nie zapisano: /)
  })

  describe('gest w kolumnach (DayGrid)', () => {
    const COL_TOP = 100
    const DATES = [MON, TUE, WED]
    const colLeft = (i: number) => 60 + i * 100
    const day = (date: string, blocks: HorizonBlock[]): HorizonDay => ({ date, when: 'future', read: 'full', dayType: null, templateId: null, frozen: false, blocks, wakeMin: null, bedtimeMin: null, boundary: null, extensionMin: 0, regen: null, studyMin: 0, sessions: { clean: 0, extended: 0, outsidePlan: 0 }, energy: null, budget: null })
    function pointer(target: EventTarget, type: string, x: number, y: number, o: { buttons?: number; ctrlKey?: boolean } = {}): void {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: o.buttons ?? 1, ctrlKey: o.ctrlKey === true })
      Object.defineProperty(e, 'pointerId', { value: 1 })
      act(() => void target.dispatchEvent(e))
    }
    const y = (min: number) => COL_TOP + (min - 360) * WEEK_PPM
    async function mount(list: HorizonDay[]) {
      const tiles = list.flatMap((d) => d.blocks.map((b) => ({ date: d.date, b })))
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        const id = this.getAttribute('data-testid') ?? ''
        if (id === 'week-body') return rect(60, COL_TOP, 300, 2000)
        const col = DATES.findIndex((d) => id === `week-col-${d}`)
        if (col >= 0) return rect(colLeft(col), COL_TOP, 96, 2000)
        const t = tiles.find((x) => id === `week-block-${x.date}-${x.b.id}`)
        if (t) return rect(colLeft(DATES.indexOf(t.date)), y(t.b.startMin), 96, (t.b.endMin - t.b.startMin) * WEEK_PPM)
        return rect(0, 0, 0, 0)
      })
      Object.defineProperty(document, 'elementsFromPoint', {
        value: (x: number, py: number) => [...host!.querySelectorAll<HTMLElement>('[data-tile-id]')].filter((el) => {
          const r = el.getBoundingClientRect()
          return x >= r.left && x <= r.right && py >= r.top && py <= r.bottom
        }),
        configurable: true,
        writable: true
      })
      Object.defineProperty(Element.prototype, 'scrollIntoView', { value: () => undefined, configurable: true, writable: true })
      host = document.createElement('div')
      document.body.append(host)
      root = createRoot(host)
      await act(async () => root!.render(createElement(DayGrid, { days: list, from: 360, to: 1320, ppm: WEEK_PPM, mode: 'week', openCard: null, onCardOpened: () => undefined })))
    }

    it('chwyt bloku poniedziałku w prawej połowie, upuszczenie na blok środy – pasmo „⇄ Zamień z …” tam, gdzie pójdzie, ramka na celu; zapis obu dni', async () => {
      const s = stub({ [MON]: fileOf(MON, [flex('a', '11:00', 60)]), [WED]: fileOf(WED, [flex('b', '14:00', 30)]) })
      await mount([day(MON, [hb('a', lm('11:00'), lm('12:00'))]), day(TUE, []), day(WED, [hb('b', lm('14:00'), lm('14:30'))])])
      // Right half of the 96 px tile: x = left + 70; over „b” by its left part.
      pointer(q(`week-block-${MON}-a`)!, 'pointerdown', colLeft(0) + 70, y(lm('11:00')) + 8)
      pointer(window, 'pointermove', colLeft(2) + 20, y(lm('14:00')) + 10)
      const band = q('week-drop')!
      expect(band.getAttribute('data-note')).toBe('⇄ Zamień z „Inne obowiązki”')
      // „a” (60 min) goes to Wednesday, ending where „b” ended (14:30): 13:30.
      expect(band.getAttribute('data-start')).toBe(String(lm('13:30')))
      expect(q(`week-col-${WED}`)!.contains(band)).toBe(true)
      expect(q(`week-block-${WED}-b`)!.getAttribute('data-swap-target')).toBe('true')
      pointer(window, 'pointerup', colLeft(2) + 20, y(lm('14:00')) + 10, { buttons: 0 })
      await act(async () => void (await vi.waitFor(() => expect(startsOf(s.files[WED], WED)).toEqual({ a: lm('13:30') }))))
      await act(async () => undefined)
      expect(startsOf(s.files[MON], MON)).toEqual({ b: lm('11:00') })
      expect(s.sent).toHaveLength(1)
    })

    it('chwyt w lewej połowie – jak dotąd (przeniesienie na godzinę), bez zamiany', async () => {
      stub({ [MON]: fileOf(MON, [flex('a', '11:00', 60)]), [WED]: fileOf(WED, [flex('b', '14:00', 30)]) })
      await mount([day(MON, [hb('a', lm('11:00'), lm('12:00'))]), day(TUE, []), day(WED, [hb('b', lm('14:00'), lm('14:30'))])])
      pointer(q(`week-block-${MON}-a`)!, 'pointerdown', colLeft(0) + 20, y(lm('11:00')) + 8)
      pointer(window, 'pointermove', colLeft(2) + 20, y(lm('14:00')) + 10)
      expect(q('week-drop')!.getAttribute('data-note')).toBeNull()
      expect(q(`week-block-${WED}-b`)!.getAttribute('data-swap-target')).toBeNull()
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
      pointer(window, 'pointerup', colLeft(2) + 20, y(lm('14:00')) + 10, { buttons: 0 })
    })

    it('kursor ⇄ nad prawą połową kafelka, który da się przeciągnąć', async () => {
      stub({})
      await mount([day(MON, [hb('a', lm('11:00'), lm('12:00')), hb('r', lm('09:00'), lm('10:00'), { movable: undefined, state: 'ran' })]), day(TUE, []), day(WED, [])])
      const a = q(`week-block-${MON}-a`)!
      pointer(a, 'pointermove', colLeft(0) + 70, y(lm('11:00')) + 8, { buttons: 0 })
      expect(a.style.cursor).toBe(SWAP_CURSOR)
      pointer(a, 'pointermove', colLeft(0) + 20, y(lm('11:00')) + 8, { buttons: 0 })
      expect(a.style.cursor).toBe('')
      const r = q(`week-block-${MON}-r`)!
      pointer(r, 'pointermove', colLeft(0) + 70, y(lm('09:00')) + 8, { buttons: 0 })
      expect(r.style.cursor).toBe('')
    })
  })
})

