// @vitest-environment jsdom
/**
 * D720 po przeglądzie: chwyt z prawej nigdy nie daje D492 (cel bez zamiany – ruch na godzinę, T3460); łatki `alongside` szablonu po id wersji (T3461);
 * bez kursora ⇄ nad blokiem zaznaczenia 2+ (T3462); pasmo zamiany w „Tygodniu” z długością z planu (T3463); Ctrl puszczony bez ruchu nad celem – zamiana
 * znowu (T3464). D721: w „Szablonach” blok „po bloku” zostaje na swojej godzinie, gdy jego kotwicę przeciągasz, zamieniasz albo przesuwasz („Przesuń o”,
 * przeciągnięcie zaznaczonych), a sam nie jest wybrany.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, DayData, EditEntry, RawRecord, RdApi } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import { dayFileFrom, planBlock, type PlanBlock, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { SWAP_CURSOR } from '@renderer/features/plan/parallelDrag'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { templateDragPreview } from '@renderer/features/plan/groupDrag'
import { axisSources } from '@renderer/features/templates/sessionChoices'
import { sampleDay, templateDayOf, versionFrom } from '@renderer/features/templates/templateDay'
import { templateDrag, templateShift, templateSwap, withTemplateChange, type TemplateChange } from '@renderer/features/templates/templatePush'
import { DayGrid } from '@renderer/features/week/DayGrid'
import { WEEK_PPM } from '@renderer/features/week/weekLayout'
import { weekSwap } from '@renderer/features/week/weekViews'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import { useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { block, lm } from '../unit/engine/dsl'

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
/** The tiles under a point – those whose rectangle holds it. */
const tilesUnder = () =>
  Object.defineProperty(document, 'elementsFromPoint', {
    value: (x: number, y: number) => [...host!.querySelectorAll<HTMLElement>('[data-tile-id]')].filter((el) => {
      const r = el.getBoundingClientRect()
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    }),
    configurable: true,
    writable: true
  })
function pointer(target: EventTarget, type: string, x: number, y: number, o: { ctrlKey?: boolean; buttons?: number } = {}): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: o.buttons ?? 1, ctrlKey: o.ctrlKey === true })
  Object.defineProperty(e, 'pointerId', { value: 1 })
  act(() => void target.dispatchEvent(e))
}
const ctrl = (type: 'keydown' | 'keyup') => act(() => void window.dispatchEvent(new KeyboardEvent(type, { key: 'Control', ctrlKey: type === 'keydown', bubbles: true, cancelable: true })))

describe('oś (Timeline)', () => {
  const item = (id: string, startMin: number, endMin: number): TimelineItem => ({ id, startMin, endMin, title: id.toUpperCase(), marks: [], color: '#79AFAB', categoryId: 'inne', background: false, movable: true })
  const items = [item('a', 600, 630), item('b', 660, 690), item('c', 720, 750)]
  const top = (min: number) => (min - 360) * 1.1
  async function mount(extra: Partial<Parameters<typeof Timeline>[0]>) {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const i = items.find((x) => x.id === (this as HTMLElement).dataset?.tileId)
      return i ? rect(0, top(i.startMin), 200, (i.endMin - i.startMin) * 1.1) : rect(0, 0, 0, 0)
    })
    tilesUnder()
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(Timeline, { items, markers: [], selected: null, onSelect: () => undefined, from: 360, to: 1320, ...extra })))
    return (id: string) => q(`block-${id}`)!
  }
  const swapPreview = (_id: string, target: string) => (target === 'b' ? { text: '⇄ Zamień z „B”', span: { startMin: 630, endMin: 660 } } : null)

  it('T3462: kursor ⇄ nie pojawia się nad blokiem zaznaczenia 2+ (jego przeciągnięcie to grupa)', async () => {
    const tile = await mount({ onMove: vi.fn(), onSwap: vi.fn(() => false as const), swapPreview, groupDrag: { has: (id) => id === 'a' || id === 'c', preview: () => null, drop: vi.fn() } })
    pointer(tile('a'), 'pointermove', 150, top(600) + 10, { buttons: 0 })
    expect(tile('a').style.cursor).toBe('')
    pointer(tile('b'), 'pointermove', 150, top(660) + 10, { buttons: 0 })
    expect(tile('b').style.cursor).toBe(SWAP_CURSOR)
  })

  it('T3469: chwyt z lewej, Ctrl wciśnięty i puszczony nad prawą częścią celu bez ruchu – „Równolegle z …” wraca (puszczenie – onParallel)', async () => {
    const onParallel = vi.fn(() => ({ startMin: 660, endMin: 690 }))
    const onMove = vi.fn()
    const parallelPreview = (_id: string, target: string) => ({ text: `Równolegle z ${target.toUpperCase()}`, span: { startMin: 660, endMin: 690 }, pushed: null })
    const tile = await mount({ onMove, onParallel, parallelPreview, onCopy: vi.fn() })
    pointer(tile('a'), 'pointerdown', 40, top(600) + 10)
    pointer(tile('a'), 'pointermove', 170, top(660) + 15)
    expect(q('parallel-hint')!.textContent).toBe('Równolegle z B')
    ctrl('keydown')
    expect(q('parallel-hint')).toBeNull()
    ctrl('keyup')
    expect(q('parallel-hint')!.textContent).toBe('Równolegle z B')
    pointer(tile('a'), 'pointerup', 170, top(660) + 15, { buttons: 0 })
    expect(onParallel).toHaveBeenCalledWith('a', 'b')
    expect(onMove).not.toHaveBeenCalled()
  })

  it('T3464: Ctrl wciśnięty i puszczony nad celem bez ruchu wskaźnika – zamiana znowu (puszczenie – onSwap)', async () => {
    const onSwap = vi.fn(() => ({ startMin: 630, endMin: 660 }))
    const onMove = vi.fn()
    const tile = await mount({ onMove, onSwap, swapPreview, onCopy: vi.fn() })
    pointer(tile('a'), 'pointerdown', 150, top(600) + 10)
    pointer(tile('a'), 'pointermove', 40, top(660) + 15)
    expect(q('swap-hint')).not.toBeNull()
    ctrl('keydown')
    expect(q('swap-hint')).toBeNull()
    ctrl('keyup')
    expect(q('swap-hint')!.textContent).toBe('⇄ Zamień z „B”')
    pointer(tile('a'), 'pointerup', 40, top(660) + 15, { buttons: 0 })
    expect(onSwap).toHaveBeenCalledWith('a', 'b')
    expect(onMove).not.toHaveBeenCalled()
  })
})

// Far ahead of the real clock: every day of the test is a day to come.
const TODAY = '2098-12-31'
const MON = '2099-01-05'
const TUE = '2099-01-06'
const WED = '2099-01-07'
const flex = (id: string, at: string, min: number): PlanBlock => block({ id, cat: 'inne', at, min, origin: 'user' })
const fileOf = (date: string, plan: readonly PlanBlock[]): RawRecord => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })
const dateOf = (rel: string) => /(\d{4}-\d{2}-\d{2})\.json$/.exec(rel)![1]!
const startsOf = (raw: RawRecord | null | undefined, date: string) => {
  const f = dayFileFrom(raw ?? {}, date)
  return Object.fromEntries(f.blocks.filter((b) => !f.movedTo?.[b.id]).map((b) => [b.id, b.startMin]))
}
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

describe('kolumny (DayGrid)', () => {
  const COL_TOP = 100
  const DATES = [MON, TUE, WED]
  const colLeft = (i: number) => 60 + i * 100
  const y = (min: number) => COL_TOP + (min - 360) * WEEK_PPM
  const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
  const hb = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, movable: true, ...o })
  const day = (date: string, blocks: HorizonBlock[]): HorizonDay => ({ date, when: 'future', read: 'full', dayType: null, templateId: null, frozen: false, blocks, wakeMin: null, bedtimeMin: null, boundary: null, extensionMin: 0, regen: null, studyMin: 0, sessions: { clean: 0, extended: 0, outsidePlan: 0 }, energy: null, budget: null })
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
    tilesUnder()
    Object.defineProperty(Element.prototype, 'scrollIntoView', { value: () => undefined, configurable: true, writable: true })
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(DayGrid, { days: list, from: 360, to: 1320, ppm: WEEK_PPM, mode: 'week', openCard: null, onCardOpened: () => undefined })))
  }
  const esc = () => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))

  it('T3460: chwyt z prawej nad blokiem bez zamiany (np. sesja) na jego prawej części – pasmo ruchu na godzinę, bez „Równolegle z …”', async () => {
    stub({})
    await mount([day(MON, [hb('a', lm('11:00'), lm('12:00')), hb('s', lm('14:00'), lm('15:00'), { movable: undefined })]), day(TUE, []), day(WED, [])])
    pointer(q(`week-block-${MON}-a`)!, 'pointerdown', colLeft(0) + 70, y(lm('11:00')) + 8)
    pointer(window, 'pointermove', colLeft(0) + 90, y(lm('14:00')) + 20)
    const band = q('week-drop')!
    expect(band.getAttribute('data-note')).toBeNull()
    expect(band.getAttribute('data-start')).toBe(String(lm('14:15')))
    esc()
    pointer(window, 'pointerup', colLeft(0) + 90, y(lm('14:00')) + 20, { buttons: 0 })
  })

  it('T3462: bez kursora ⇄ nad blokiem zaznaczenia 2+', async () => {
    stub({})
    await mount([day(MON, [hb('a', lm('11:00'), lm('12:00')), hb('b', lm('13:00'), lm('14:00'))]), day(TUE, []), day(WED, [])])
    for (const id of ['a', 'b']) act(() => q(`week-block-${MON}-${id}`)!.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })))
    const a = q(`week-block-${MON}-a`)!
    expect(a.getAttribute('data-marked')).toBe('true')
    pointer(a, 'pointermove', colLeft(0) + 70, y(lm('11:00')) + 8, { buttons: 0 })
    expect(a.style.cursor).toBe('')
  })

  it('T3470: kursor ⇄ zapamiętany sprzed zaznaczenia nie wraca po nim – po ruchu w zaznaczeniu na lewą połowę i odznaczeniu – bez ⇄', async () => {
    stub({})
    await mount([day(MON, [hb('a', lm('11:00'), lm('12:00')), hb('b', lm('13:00'), lm('14:00'))]), day(TUE, []), day(WED, [])])
    const a = q(`week-block-${MON}-a`)!
    pointer(a, 'pointermove', colLeft(0) + 70, y(lm('11:00')) + 8, { buttons: 0 })
    expect(a.style.cursor).toBe(SWAP_CURSOR)
    for (const id of ['a', 'b']) act(() => q(`week-block-${MON}-${id}`)!.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })))
    // In the selection: the pointer goes to the left half.
    pointer(a, 'pointermove', colLeft(0) + 20, y(lm('11:00')) + 8, { buttons: 0 })
    // „b” off the selection: „a” is a block alone again – the pointer is on its left half, no „⇄”.
    act(() => q(`week-block-${MON}-b`)!.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })))
    expect(a.style.cursor).toBe('')
  })

  it('T3463: pasmo zamiany ma długość z planu (zapis), nie kafelka', async () => {
    stub({})
    // „a” drawn 11:00–12:00, its plan 45 min long: it goes to Wednesday ending where „b” ends (14:30) – 13:45–14:30.
    await mount([day(MON, [hb('a', lm('11:00'), lm('12:00'), { durationMin: 45 })]), day(TUE, []), day(WED, [hb('b', lm('14:00'), lm('14:30'))])])
    expect(weekSwap({ date: MON, block: hb('a', lm('11:00'), lm('12:00'), { durationMin: 45 }) }, { date: WED, block: hb('b', lm('14:00'), lm('14:30')) }, TODAY, 0, () => 'b')?.durationMin).toBe(45)
    pointer(q(`week-block-${MON}-a`)!, 'pointerdown', colLeft(0) + 70, y(lm('11:00')) + 8)
    pointer(window, 'pointermove', colLeft(2) + 20, y(lm('14:00')) + 10)
    const band = q('week-drop')!
    expect([band.getAttribute('data-start'), band.getAttribute('data-end')]).toEqual([String(lm('13:45')), String(lm('14:30'))])
    esc()
    pointer(window, 'pointerup', colLeft(2) + 20, y(lm('14:00')) + 10, { buttons: 0 })
  })

  it('T3464: ruch z Ctrl nad celem, Ctrl puszczony bez ruchu – pasmo zamiany znowu; puszczenie – zamiana obu dni', async () => {
    const s = stub({ [MON]: fileOf(MON, [flex('a', '11:00', 60)]), [WED]: fileOf(WED, [flex('b', '14:00', 30)]) })
    await mount([day(MON, [hb('a', lm('11:00'), lm('12:00'))]), day(TUE, []), day(WED, [hb('b', lm('14:00'), lm('14:30'))])])
    pointer(q(`week-block-${MON}-a`)!, 'pointerdown', colLeft(0) + 70, y(lm('11:00')) + 8)
    pointer(window, 'pointermove', colLeft(2) + 20, y(lm('14:00')) + 10, { ctrlKey: true })
    expect(q('week-drop')!.getAttribute('data-note')).toBeNull()
    act(() => void window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Control', ctrlKey: false, bubbles: true, cancelable: true })))
    expect(q('week-drop')!.getAttribute('data-note')).toBe('⇄ Zamień z „Inne obowiązki”')
    pointer(window, 'pointerup', colLeft(2) + 20, y(lm('14:00')) + 10, { buttons: 0 })
    await act(async () => void (await vi.waitFor(() => expect(startsOf(s.files[WED], WED)).toEqual({ a: lm('13:30') }))))
    await act(async () => undefined)
    expect(startsOf(s.files[MON], MON)).toEqual({ b: lm('11:00') })
  })
})

describe('„Szablony”: id wersji w łatkach grupy (T3461) i „po bloku” na swojej godzinie (D721)', () => {
  const FROM = '2026-11-16'
  const tb = (id: string, at: string | null, min: number, o: Partial<PlanBlock> = {}): PlanBlock => planBlock({ id, categoryId: 'inne', startMin: at ? lm(at) : null, durationMin: min, origin: 'template', ...o })
  function page(blocks: PlanBlock[]) {
    const t: Template = { id: 'zw', name: 'Dzień zwykły', dayType: 'zwykly', weekdays: [], versions: [{ from: '2000-01-01', blocks, budgetMin: null, maxMin: null }], archived: false }
    useData.setState({ templates: [t], rd: rdFrom(undefined) })
    const day = templateDayOf(t, versionFrom(t, FROM), sampleDay(t, FROM), { changes: rdFrom(undefined).settings, lectures: [], routines: [] })
    const toVersion = axisSources(day.ctx.plan, blocks)
    const toDay = new Map([...toVersion].map(([d, of]) => [of, d]))
    /** The version after the change (as the page writes it). */
    const after = (c: Pick<TemplateChange, 'patches' | 'put'>) => withTemplateChange({ from: '2000-01-01', blocks, budgetMin: null, maxMin: null }, { ...c, span: { startMin: 0, endMin: 0 }, durationMin: 0, preview: new Map(), pushed: 0 })
    return { day, toVersion, dayId: (of: string) => toDay.get(of)!, after }
  }
  const at = (id: string, from: string, to: string) => ({ id, startMin: lm(from), endMin: lm(to) })
  const fields = (blocks: readonly PlanBlock[], ...ids: string[]) => Object.fromEntries(blocks.filter((b) => ids.includes(b.id)).map((b) => [b.id, [b.startMin, b.alongside ?? null, b.anchor ?? null]]))

  it('T3461: grupa R, C, E i blok B – zamiana R ↔ B: C i E dalej grupą (C pierwszy, E obok C po id wersji), bez id dnia w pliku', () => {
    const p = page([tb('r', '18:00', 60), tb('c', '18:00', 30, { alongside: 'r' }), tb('e', '18:00', 45, { alongside: 'r' }), tb('b', '20:00', 30)])
    const c = templateSwap(p.day, at('r', '18:00', '19:00'), at('b', '20:00', '20:30'))!
    const v = p.after(c)
    expect(fields(v, 'r', 'c', 'e', 'b')).toEqual({ r: [lm('19:30'), null, null], c: [lm('18:00'), null, null], e: [lm('18:00'), 'c', null], b: [lm('18:00'), null, null] })
  })

  it('T3461: „Przesuń o” pierwszego bloku grupy trzech – reszta zostaje grupą po id wersji', () => {
    const p = page([tb('r', '18:00', 60), tb('c', '18:00', 30, { alongside: 'r' }), tb('e', '18:00', 45, { alongside: 'r' })])
    const s = templateShift(p.day, [p.dayId('r')], 120)
    const v = p.after({ patches: s.patches, put: null })
    expect(fields(v, 'r', 'c', 'e')).toEqual({ r: [lm('20:00'), null, null], c: [lm('18:00'), null, null], e: [lm('18:00'), 'c', null] })
  })

  // Praca 9:00–10:00, Kawa „po bloku Praca” (20 min), Spacer 14:00–14:30.
  const plan = () => [tb('praca', '09:00', 60), tb('kawa', null, 20, { anchor: 'praca' }), tb('spacer', '14:00', 30)]

  it('D721: zamiana Praca ↔ Spacer – Kawa zostaje o 10:00 jako blok z godziną', () => {
    const p = page(plan())
    const c = templateSwap(p.day, at('praca', '09:00', '10:00'), at('spacer', '14:00', '14:30'))!
    expect(fields(p.after(c), 'praca', 'kawa', 'spacer')).toEqual({ praca: [lm('13:30'), null, null], kawa: [lm('10:00'), null, null], spacer: [lm('09:00'), null, null] })
  })

  it('D721: przeciągnięcie Pracy (ciałem i dolną krawędzią) – Kawa zostaje o 10:00 z godziną, podgląd jej nie rusza; dwie łatki jednego bloku – obie', () => {
    const p = page(plan())
    const moved = templateDrag(p.day, 'praca', { startMin: lm('12:00'), endMin: lm('13:00') }, null, { startMin: lm('09:00'), endMin: lm('10:00') })!
    expect(fields(p.after(moved), 'praca', 'kawa')).toEqual({ praca: [lm('12:00'), null, null], kawa: [lm('10:00'), null, null] })
    expect(moved.preview.has('kawa')).toBe(false)
    // Shorter by its bottom edge: Kawa does not follow the end back (before: 09:30).
    const edge = templateDrag(p.day, 'praca', { startMin: lm('09:00'), endMin: lm('09:30') }, 'end', { startMin: lm('09:00'), endMin: lm('10:00') })!
    expect(fields(p.after(edge), 'praca', 'kawa')).toEqual({ praca: [lm('09:00'), null, null], kawa: [lm('10:00'), null, null] })
    // Longer onto Kawa: kept at its hour, then pushed apart on the axis of „Szablony” (D367 as before) – an hour, never its anchor again.
    const longer = templateDrag(p.day, 'praca', { startMin: lm('09:00'), endMin: lm('10:30') }, 'end', { startMin: lm('09:00'), endMin: lm('10:00') })!
    const kawa = p.after(longer).find((b) => b.id === 'kawa')!
    expect([kawa.anchor ?? null, kawa.startMin! >= lm('10:30')]).toEqual([null, true])
  })

  it('D721: „Przesuń o” / przeciągnięcie zaznaczonych – Kawa niewybrana zostaje; wybrana jedzie z kotwicą', () => {
    const p = page(plan())
    const alone = templateShift(p.day, [p.dayId('praca')], 120)
    expect(fields(p.after({ patches: alone.patches, put: null }), 'praca', 'kawa')).toEqual({ praca: [lm('11:00'), null, null], kawa: [lm('10:00'), null, null] })
    const both = templateShift(p.day, [p.dayId('praca')], 120, { along: [p.dayId('kawa')] })
    expect(fields(p.after({ patches: both.patches, put: null }), 'praca', 'kawa')).toEqual({ praca: [lm('11:00'), null, null], kawa: [null, null, 'praca'] })
    // The preview of a group's drag: Kawa not selected stays out of the moved ones.
    expect([...templateDragPreview(p.day, p.toVersion, [p.dayId('praca')], 120, false)!.moved.keys()]).toEqual(['praca'])
  })
})
