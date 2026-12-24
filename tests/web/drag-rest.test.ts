// @vitest-environment jsdom
/**
 * D1117 in the window: a block held with Shift takes the rest of the day (the axis – `restDrag` of the Timeline: the preview while it is held, the drop), and
 * „Resztę też o ±N min” beside „Cofnij” after a plain drag (the message, the line, the group's drag): written as one change with the drag – one „Cofnij”, one
 * step of Ctrl+Z; not written – the message and its „Cofnij” stay as they were.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { DataView, DayData, EditEntry, EditOutcome, RawRecord, RdApi } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import type { RestDragPreview } from '@shared/engine/dragRest'
import type { AnyEvent } from '@shared/model/events'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { GroupLine } from '@renderer/components/GroupLine'
import { dragDayGroup } from '@renderer/features/plan/groupDrag'
import { dropRest } from '@renderer/features/plan/restDrag'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { SPREAD_CHANGED_TEXT } from '@renderer/features/today/groupActions'
import { showWeekLine, tellMoved } from '@renderer/features/week/weekActions'
import { moveWeekBlock } from '@renderer/features/week/weekMove'
import { WeekPushLine } from '@renderer/features/week/WeekPushLine'
import { resetUndoStack, useUndoStack } from '@renderer/lib/undoStack'
import { useData } from '@renderer/store/data'
import { alsoGroupLine, showGroupLine, useGroupLine } from '@renderer/store/groupLine'
import { alsoToast, UNDO_MS, useUi } from '@renderer/store/ui'
import { undoLast, undoSettled } from '@renderer/store/undo'
import { clearWeekPush, pressWeekPush, showWeekPush, useWeekPush } from '@renderer/store/weekPush'
import { UNDO_LINE_MS } from '@shared/widget'
import { block, lm } from '../unit/engine/dsl'

const TODAY = '2098-12-31'
const D1 = '2099-01-05'
const D2 = '2099-01-06'
const AT = placeLogical(TODAY, 5 * 60)
const flex = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
const fileOf = (date: string, plan: PlanBlock[]): RawRecord => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })
const startsOf = (raw: RawRecord | null | undefined, date: string) => Object.fromEntries(dayFileFrom(raw ?? {}, date).blocks.map((b) => [b.id, b.startMin]))

let root: Root | null = null
let host: HTMLDivElement | null = null
const data = useData.getState()
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  // jsdom has no pointer capture; the axis asks for it when a gesture begins.
  Element.prototype.setPointerCapture = () => undefined
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  delete (window as { rd?: unknown }).rd
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
  useWeekPush.setState({ line: null })
  resetUndoStack()
})

/** The folder as the window sees it: the files change as the edits sent apply; `answer` – what an edit gets (absent – applied). */
function stub(start: Record<string, RawRecord | null>, events: Record<string, AnyEvent[]> = {}) {
  const files = { ...start }
  const s = { files, sent: [] as EditEntry[][], answer: null as ((call: number) => EditOutcome['status'] | null) | null }
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, files[d] ?? null])),
    dayData: async (date) => ({ date, dayFile: files[date] ?? null, nextFile: null, prevFile: null, events: events[date] ?? [], complete: true, unknown: false, away: false }) as DayData,
    edit: async (entries) => {
      const call = s.sent.push(entries)
      return entries.map((e) => {
        const status = s.answer?.(call) ?? 'applied'
        const date = /(\d{4}-\d{2}-\d{2})\.json$/.exec(e.rel)![1]!
        if (status === 'applied') files[date] = e.remove ? null : e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (files[date] ?? {}))
        return { status }
      })
    },
    planPushed: async () => undefined,
    dataView: async () => ({ today: TODAY }) as DataView
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
  useData.setState({ view: { today: TODAY, folder: 'f' } as unknown as DataView })
  return s
}

const plan = () => [flex('a', '11:00', 30), flex('b', '11:30', 30), flex('c', '12:15', 30)]
const lastToast = () => useUi.getState().toasts.at(-1)

/** „a” dragged from 11:00 to 11:05 in the columns, said as the columns say it. */
async function dragged(s: ReturnType<typeof stub>, to = '12:45') {
  const r = await moveWeekBlock({ blockId: 'a', name: 'Nauka', from: D1, to: D1, startMin: lm(to), shownMin: lm('11:00') }, AT)
  if (r.said) tellMoved(r.said.push, r.said.text, r.said.also)
  expect(s.sent).toHaveLength(1)
  return r
}

describe('D1117: „Resztę też o ±N min” obok „Cofnij” zwykłego przeciągnięcia', () => {
  it('klik – bloki po nim o te same minuty, jeden zapis; dymek ustępuje linii, jedno Ctrl+Z cofa przeciągnięcie i resztę', async () => {
    const before = fileOf(D1, plan())
    const s = stub({ [D1]: before })
    await dragged(s)
    const t = lastToast()!
    expect([t.text, t.also?.label, t.action?.label]).toEqual(['Przeniesiono „Nauka” na 12:45', 'Resztę też o +105 min', 'Cofnij'])
    await act(() => alsoToast(t.id))
    expect(startsOf(s.files[D1], D1)).toEqual({ a: lm('12:45'), b: lm('13:15'), c: lm('14:00') })
    expect(s.sent).toHaveLength(2)
    expect(useUi.getState().toasts).toEqual([])
    expect(useGroupLine.getState().lines.week?.text).toMatch(/^Przesunięto 3 bloki/)
    // One step: the drag's own change went into it.
    expect(useUndoStack.getState().done).toHaveLength(1)
    act(() => void undoLast())
    await act(() => undoSettled())
    expect(startsOf(s.files[D1], D1)).toEqual(startsOf(before, D1))
    expect(useGroupLine.getState().lines.week).toBeUndefined()
  })

  it('zapis nieudany – dymek z „Cofnij” i przyciskiem zostaje, zmiana zostaje na stosie; druga próba przechodzi', async () => {
    const s = stub({ [D1]: fileOf(D1, plan()) })
    await dragged(s)
    const t = useUi.getState().toasts.find((x) => x.also)!
    s.answer = (call) => (call === 2 ? 'broken' : null)
    await act(() => alsoToast(t.id))
    expect(useUi.getState().toasts.find((x) => x.id === t.id)).toMatchObject({ also: { label: 'Resztę też o +105 min' }, going: undefined })
    expect(useUndoStack.getState().done).toHaveLength(1)
    expect(startsOf(s.files[D1], D1)).toEqual({ a: lm('12:45'), b: lm('11:30'), c: lm('12:15') })
    await act(() => alsoToast(t.id))
    expect(startsOf(s.files[D1], D1)).toEqual({ a: lm('12:45'), b: lm('13:15'), c: lm('14:00') })
  })

  it('póki się zapisuje – oba przyciski wyłączone, Ctrl+Z nic nie robi', async () => {
    const s = stub({ [D1]: fileOf(D1, plan()) })
    await dragged(s)
    const t = lastToast()!
    let go = () => {}
    const real = window.rd.dayFiles
    window.rd.dayFiles = async (d) => {
      await new Promise<void>((r) => (go = r))
      return real(d)
    }
    const running = alsoToast(t.id)
    expect(lastToast()).toMatchObject({ id: t.id, going: true })
    void undoLast()
    await undoSettled()
    expect(useUndoStack.getState().done).toHaveLength(1)
    await vi.waitFor(() => (go(), expect(s.sent).toHaveLength(2)))
    await act(() => running)
    expect(startsOf(s.files[D1], D1)).toEqual({ a: lm('12:45'), b: lm('13:15'), c: lm('14:00') })
  })

  it('przeciągnięty blok zmieniony w międzyczasie – nic nie zapisano, powiedziane; zmiana innego bloku nie przeszkadza', async () => {
    const s = stub({ [D1]: fileOf(D1, plan()) })
    await dragged(s)
    const t = lastToast()!
    const stands = s.files[D1]
    s.files[D1] = fileOf(D1, [flex('a', '09:00', 30), ...plan().slice(1)])
    await act(() => alsoToast(t.id))
    expect(s.sent).toHaveLength(1)
    expect(useUi.getState().toasts.map((x) => x.text)).toContain(SPREAD_CHANGED_TEXT)
    // Another block changed meanwhile (its hour on another computer): the drag stands – the rest goes from where it is now.
    const blocks = (stands as { blocks: Array<{ id: string }> }).blocks.map((b) => (b.id === 'c' ? { ...b, startMin: lm('13:00') } : b))
    s.files[D1] = { ...stands!, blocks }
    await act(() => alsoToast(t.id))
    expect(startsOf(s.files[D1], D1)).toEqual({ a: lm('12:45'), b: lm('13:15'), c: lm('14:45') })
  })

  it('nakłada się na inne – przycisk w linii obok „Rozsuń”; ostatni blok dnia i inny dzień – bez przycisku', async () => {
    const s = stub({ [D1]: fileOf(D1, plan()), [D2]: fileOf(D2, []) })
    const r = await dragged(s, '11:15')
    expect(r.push?.lies).toBe('Nakłada się na 1 blok')
    expect([r.push?.act?.label, r.push?.also?.label]).toEqual(['Rozsuń', 'Resztę też o +15 min'])
    const last = await moveWeekBlock({ blockId: 'c', name: 'C', from: D1, to: D1, startMin: lm('13:00'), shownMin: lm('12:15') }, AT)
    expect([last.said?.text, last.said?.also]).toEqual(['Przeniesiono „C” na 13:00', undefined])
    const other = await moveWeekBlock({ blockId: 'c', name: 'C', from: D1, to: D2, startMin: lm('13:30'), shownMin: lm('13:00') }, AT)
    expect([other.said != null, other.said?.also, other.push?.also]).toEqual([true, undefined, undefined])
  })

  it('grupa z dwóch dni: „Resztę też” w linii; w dniu bez reszty nic więcej, a jedno „Cofnij” cofa oba dni', async () => {
    const files = { [D1]: fileOf(D1, plan()), [D2]: fileOf(D2, [flex('x', '12:00', 30)]) }
    const s = stub(files)
    await dragDayGroup({ view: 'week', keys: [{ date: D1, id: 'a' }, { date: D2, id: 'x' }], delta: { days: 0, minutes: 120 }, copy: false, at: AT })
    const line = useGroupLine.getState().lines.week!
    expect(line.also?.label).toBe('Resztę też o +120 min')
    await act(() => alsoGroupLine('week'))
    expect(startsOf(s.files[D1], D1)).toEqual({ a: lm('13:00'), b: lm('13:30'), c: lm('14:15') })
    expect(startsOf(s.files[D2], D2)).toEqual({ x: lm('14:00') })
    expect(useUndoStack.getState().done).toHaveLength(1)
    act(() => void undoLast())
    await act(() => undoSettled())
    expect([startsOf(s.files[D1], D1), startsOf(s.files[D2], D2)]).toEqual([startsOf(files[D1], D1), startsOf(files[D2], D2)])
  })

  it('przeciągnięcie utworzyło plik dnia, a potem coś innego do niego doszło – reszta i „Cofnij” działają nadal', async () => {
    const s = stub({ [D1]: fileOf(D1, plan()) })
    const before = s.files[D1]!
    await dragged(s)
    const t = lastToast()!
    // The app wrote a field of its own into the day meanwhile.
    s.files[D1] = { ...s.files[D1]!, asked: ['energyOrder'] }
    await act(() => alsoToast(t.id))
    expect(startsOf(s.files[D1], D1)).toEqual({ a: lm('12:45'), b: lm('13:15'), c: lm('14:00') })
    act(() => void undoLast())
    await act(() => undoSettled())
    expect(startsOf(s.files[D1], D1)).toEqual(startsOf(before, D1))
    expect(s.files[D1]).toMatchObject({ asked: ['energyOrder'] })
  })
})

describe('D1117: linia „Tygodnia” – „Rozsuń” i „Resztę też” obok siebie', () => {
  const q = (id: string) => host!.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)
  const words = () => q('week-pushed')?.querySelector('span')?.textContent ?? null
  /** „a” dropped at 11:15 on „b”: the line of the columns, drawn. */
  async function overlapping() {
    const s = stub({ [D1]: fileOf(D1, plan()) })
    const r = await dragged(s, '11:15')
    showWeekLine(r.push!)
    host = document.body.appendChild(document.createElement('div'))
    root = createRoot(host)
    await act(async () => root!.render(createElement(WeekPushLine)))
    expect([words(), q('week-pushed-act')?.textContent, q('week-pushed-also')?.textContent]).toEqual(['Nakłada się na 1 blok', 'Rozsuń', 'Resztę też o +15 min'])
    return s
  }

  it('po „Rozsuń” zostaje samo „Cofnij” i prawdziwy tekst – reszta nie pojedzie drugi raz; „Cofnij” przywraca przeciągnięty blok', async () => {
    const s = await overlapping()
    await act(async () => q('week-pushed-act')!.click())
    await vi.waitFor(() => expect(startsOf(s.files[D1], D1)).toEqual({ a: lm('11:15'), b: lm('11:45'), c: lm('12:15') }))
    await act(async () => undefined)
    expect([words(), q('week-pushed-act'), q('week-pushed-also')]).toEqual(['Przeniesiono „Nauka” na 11:15', null, null])
    expect(useGroupLine.getState().lines.week?.text).toBe('Przesunięto 1 blok')
    // Both changes, each with its own step.
    expect(useUndoStack.getState().done).toHaveLength(2)
    await act(async () => q('week-pushed-undo')!.click())
    await vi.waitFor(() => expect(startsOf(s.files[D1], D1).a).toBe(lm('11:00')))
  })

  it('„Rozsuń” nieudane – linia z oboma przyciskami zostaje, druga próba przechodzi', async () => {
    const s = await overlapping()
    s.answer = (call) => (call === 2 ? 'broken' : null)
    await act(async () => q('week-pushed-act')!.click())
    await vi.waitFor(() => expect(s.sent).toHaveLength(2))
    await act(async () => undefined)
    expect([words(), q('week-pushed-act')?.disabled, q('week-pushed-also')?.disabled]).toEqual(['Nakłada się na 1 blok', false, false])
    await act(async () => q('week-pushed-act')!.click())
    await vi.waitFor(() => expect(startsOf(s.files[D1], D1).b).toBe(lm('11:45')))
  })

  it('póki „Resztę też” się zapisuje – przyciski wyłączone, a Ctrl+Z nic nie robi; potem jedno Ctrl+Z cofa oba', async () => {
    const s = await overlapping()
    const before = startsOf(fileOf(D1, plan()), D1)
    const waiting: Array<() => void> = []
    const go = () => waiting.splice(0).forEach((r) => r())
    const real = window.rd.dayFiles
    window.rd.dayFiles = async (d) => {
      await new Promise<void>((r) => void waiting.push(r))
      return real(d)
    }
    try {
      await act(async () => q('week-pushed-also')!.click())
      expect(['act', 'also', 'undo'].map((x) => q(`week-pushed-${x}`)?.disabled)).toEqual([true, true, true])
      await act(async () => void undoLast())
      expect(useUndoStack.getState().done).toHaveLength(1)
      await act(() => vi.waitFor(() => (go(), expect(useWeekPush.getState().line).toBeNull())))
      expect(s.sent).toHaveLength(2)
    } finally {
      // Whatever failed, no read is left waiting: the writes of the next tests go through the same queue.
      window.rd.dayFiles = real
      go()
    }
    expect(startsOf(s.files[D1], D1)).toEqual({ a: lm('11:15'), b: lm('11:45'), c: lm('12:30') })
    act(() => void undoLast())
    await act(() => undoSettled())
    expect(startsOf(s.files[D1], D1)).toEqual(before)
  })

  it('termin linii mija w trakcie zapisu – linia stoi; nieudany zapis daje jej nowy termin', async () => {
    vi.useFakeTimers({ now: AT })
    try {
      let answer: (written: boolean) => void = () => {}
      const line = showWeekPush({ days: [], lies: 'Nakłada się na 1 blok', also: { label: 'Resztę też o +15 min', run: () => new Promise<boolean>((r) => (answer = r)) } })
      vi.advanceTimersByTime(UNDO_LINE_MS - 1000)
      const running = pressWeekPush(line, 'also')
      vi.advanceTimersByTime(5000)
      expect(useWeekPush.getState().line).toMatchObject({ seq: line, going: true })
      answer(false)
      await running
      expect(useWeekPush.getState().line).toMatchObject({ seq: line, until: AT + 2 * UNDO_LINE_MS + 4000, push: { also: { label: 'Resztę też o +15 min' } } })
      expect(useWeekPush.getState().line?.going).toBeUndefined()
      vi.advanceTimersByTime(UNDO_LINE_MS - 1)
      expect(useWeekPush.getState().line).not.toBeNull()
      vi.advanceTimersByTime(2)
      expect(useWeekPush.getState().line).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('D1117: minuty na przycisku – te, o które reszta naprawdę pójdzie', () => {
  it('blok upuszczony przed „teraz” (dziś, 11:05): „−115 min”, nie „−180 min”; tyle idą bloki po kliknięciu – „Tydzień”, „3 dni” i zaznaczone', async () => {
    const day = () => fileOf(TODAY, [flex('a', '13:00', 60), flex('b', '14:00', 60), flex('c', '15:00', 60)])
    const now = placeLogical(TODAY, lm('11:05'))
    vi.useFakeTimers({ now, toFake: ['Date'] })
    try {
      const s = stub({ [TODAY]: day() })
      const r = await moveWeekBlock({ blockId: 'a', name: 'Nauka', from: TODAY, to: TODAY, startMin: lm('10:00'), shownMin: lm('13:00') }, now)
      expect((r.said ?? r.push)?.also?.label).toBe('Resztę też o −115 min')
      expect(await (r.said ?? r.push)!.also!.run()).toBe(true)
      expect(startsOf(s.files[TODAY], TODAY)).toEqual({ a: lm('10:00'), b: lm('12:05'), c: lm('13:05') })
      const g = stub({ [TODAY]: day() })
      const done = await dragDayGroup({ view: 'week', keys: [{ date: TODAY, id: 'a' }], delta: { days: 0, minutes: -180 }, copy: false, at: now })
      expect(done.also?.label).toBe('Resztę też o −115 min')
      expect(g.sent).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('niezaczęty blok sprzed „teraz” stoi na osi przed przeciągniętym (D642) – nie jest jego resztą: „Tydzień” liczy jak klik, bez przycisku', async () => {
    const now = placeLogical(TODAY, lm('11:05'))
    vi.useFakeTimers({ now, toFake: ['Date'] })
    try {
      stub({ [TODAY]: fileOf(TODAY, [flex('q', '10:00', 60), flex('a', '11:05', 30)]) })
      const r = await moveWeekBlock({ blockId: 'a', name: 'Nauka', from: TODAY, to: TODAY, startMin: lm('12:05'), shownMin: lm('11:05') }, now)
      expect(r.status).toBe('saved')
      expect((r.said ?? r.push)?.also).toBeUndefined()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('D1117: puszczone z Shiftem', () => {
  it('blok i reszta dnia jednym zapisem, linia „Przesunięto 3 bloki”, jedno „Cofnij”', async () => {
    const before = fileOf(D1, plan())
    const s = stub({ [D1]: before })
    const done = await dropRest('week', [{ date: D1, ids: ['a'] }], 120, AT)
    expect(done.changed).toBe(3)
    expect(startsOf(s.files[D1], D1)).toEqual({ a: lm('13:00'), b: lm('13:30'), c: lm('14:15') })
    expect(s.sent).toHaveLength(1)
    act(() => void undoLast())
    await act(() => undoSettled())
    expect(startsOf(s.files[D1], D1)).toEqual(startsOf(before, D1))
  })
})

describe('D1117: gest na osi – Shift w trakcie i przy puszczeniu', () => {
  const item = (id: string, startMin: number, endMin: number): TimelineItem => ({ id, startMin, endMin, title: id.toUpperCase(), marks: [], color: '#79AFAB', categoryId: 'inne', background: false, movable: true })
  const items = [item('a', 600, 630), item('b', 660, 690), item('c', 700, 730)]
  function pointer(target: EventTarget, type: string, y: number, o: { ctrlKey?: boolean; shiftKey?: boolean; buttons?: number } = {}): void {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 50, clientY: y, button: 0, buttons: o.buttons ?? 1, ctrlKey: o.ctrlKey ?? false, shiftKey: o.shiftKey ?? false })
    Object.defineProperty(e, 'pointerId', { value: 1 })
    act(() => void target.dispatchEvent(e))
  }
  const key = (type: 'keydown' | 'keyup', k: string, shiftKey: boolean) => act(() => void window.dispatchEvent(new KeyboardEvent(type, { key: k, shiftKey, bubbles: true, cancelable: true })))
  const preview = (_id: string, minutes: number): RestDragPreview => ({ moved: new Map(items.map((i) => [i.id, { startMin: i.startMin + minutes, endMin: i.endMin + minutes }])), pushed: new Map(), copies: new Map(), count: 3, by: [minutes, minutes, minutes], events: [] })
  async function mount(o: { drop?: (id: string, minutes: number) => false | void; has?: boolean; by?: number[] } = {}) {
    const calls = { drop: vi.fn(o.drop ?? (() => undefined)), onMove: vi.fn(), onCopy: vi.fn(), onResize: vi.fn() }
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(Timeline, { items, markers: [], selected: null, onSelect: () => undefined, onMove: calls.onMove, onCopy: calls.onCopy, onResize: calls.onResize, restDrag: { has: () => o.has ?? true, preview: (id: string, minutes: number) => ({ ...preview(id, minutes), ...(o.by ? { by: o.by } : {}) }), drop: calls.drop }, from: 360, to: 1320 })))
    return { ...calls, tile: (id: string) => host!.querySelector<HTMLElement>(`[data-testid="block-${id}"]`)!, hint: () => host!.querySelector('[data-testid="rest-hint"]')?.textContent ?? null }
  }

  it('Shift: reszta dnia narysowana na nowych miejscach z „Z resztą dnia +30 min · 3 bloki”; puszczenie – reszta, nie sam blok', async () => {
    const t = await mount()
    pointer(t.tile('a'), 'pointerdown', 100)
    pointer(t.tile('a'), 'pointermove', 133, { shiftKey: true })
    expect([t.tile('b').getAttribute('data-rest-moved'), t.tile('c').getAttribute('data-pushed')]).toEqual(['true', 'true'])
    expect(t.hint()).toBe('Z resztą dnia +30 min · 3 bloki')
    pointer(t.tile('a'), 'pointerup', 133, { shiftKey: true, buttons: 0 })
    expect(t.drop).toHaveBeenCalledWith('a', 30)
    expect(t.onMove).not.toHaveBeenCalled()
  })

  it('reszta zatrzymana na „teraz”: napis mówi minuty bloków z podglądu, nie wskaźnika', async () => {
    const t = await mount({ by: [-15, -15, -25] })
    pointer(t.tile('a'), 'pointerdown', 100)
    pointer(t.tile('a'), 'pointermove', 67, { shiftKey: true })
    expect(t.hint()).toBe('Z resztą dnia −15 do −25 min · 3 bloki')
  })

  it('Shift wciśnięty bez ruchu myszy – podgląd od razu; puszczony przed upuszczeniem – rusza się sam blok', async () => {
    const t = await mount()
    pointer(t.tile('a'), 'pointerdown', 100)
    pointer(t.tile('a'), 'pointermove', 133)
    expect(t.hint()).toBeNull()
    key('keydown', 'Shift', true)
    expect(t.hint()).toBe('Z resztą dnia +30 min · 3 bloki')
    key('keyup', 'Shift', false)
    expect([t.hint(), t.tile('b').getAttribute('data-pushed')]).toEqual([null, null])
    pointer(t.tile('a'), 'pointerup', 133, { buttons: 0 })
    expect(t.onMove).toHaveBeenCalledWith('a', 630)
    expect(t.drop).not.toHaveBeenCalled()
  })

  it('Ctrl z Shiftem – kopia jak dotąd (D513); blok bez reszty (zaczęty) – zwykłe przeciągnięcie', async () => {
    const t = await mount()
    pointer(t.tile('a'), 'pointerdown', 100)
    pointer(t.tile('a'), 'pointermove', 133, { shiftKey: true, ctrlKey: true })
    expect(t.hint()).toBeNull()
    pointer(t.tile('a'), 'pointerup', 133, { shiftKey: true, ctrlKey: true, buttons: 0 })
    expect(t.onCopy).toHaveBeenCalledWith('a', 630)
    expect(t.drop).not.toHaveBeenCalled()
    act(() => root!.unmount())
    host!.remove()
    const u = await mount({ has: false })
    pointer(u.tile('a'), 'pointerdown', 100)
    pointer(u.tile('a'), 'pointermove', 133, { shiftKey: true })
    pointer(u.tile('a'), 'pointerup', 133, { shiftKey: true, buttons: 0 })
    expect(u.onMove).toHaveBeenCalledWith('a', 630)
    expect(u.drop).not.toHaveBeenCalled()
  })

  it('odmowa (przed „teraz”) – kafle wracają od razu', async () => {
    const t = await mount({ drop: () => false })
    pointer(t.tile('a'), 'pointerdown', 100)
    pointer(t.tile('a'), 'pointermove', 133, { shiftKey: true })
    pointer(t.tile('a'), 'pointerup', 133, { shiftKey: true, buttons: 0 })
    expect(t.tile('b').getAttribute('data-pushed')).toBeNull()
  })
})

describe('D1117: nowa linia nad przewiniętą osią', () => {
  it('przez 10 s stoi pod nagłówkiem widoku („Dziś”, „Tydzień”), potem na swoim miejscu; w „Sprawach” – od razu na miejscu', () => {
    vi.useFakeTimers({ now: AT })
    try {
      const line = (view: 'today' | 'week' | 'cases') => host!.querySelector(`[data-testid="group-line-${view}"]`)!
      for (const view of ['today', 'week', 'cases'] as const) showGroupLine(view, { text: 'Nakłada się na 1 blok', undo: async () => undefined })
      host = document.body.appendChild(document.createElement('div'))
      root = createRoot(host)
      act(() => root!.render(createElement('div', null, ...(['today', 'week', 'cases'] as const).map((view) => createElement(GroupLine, { key: view, view })))))
      expect((['today', 'week', 'cases'] as const).map((v) => line(v).classList.contains('sticky'))).toEqual([true, true, false])
      act(() => void vi.advanceTimersByTime(UNDO_MS + 10))
      expect((['today', 'week', 'cases'] as const).map((v) => line(v).classList.contains('sticky'))).toEqual([false, false, false])
    } finally {
      vi.useRealTimers()
    }
  })
  it('w „Tygodniu” dwie linie naraz: stoi tylko nowsza – starsza jej nie zasłania', () => {
    vi.useFakeTimers({ now: AT })
    try {
      host = document.body.appendChild(document.createElement('div'))
      root = createRoot(host)
      act(() => root!.render(createElement(GroupLine, { view: 'week' })))
      const sticks = () => host!.querySelector('[data-testid="group-line-week"]')!.classList.contains('sticky')
      act(() => void showGroupLine('week', { text: 'Przesunięto 2 bloki', undo: async () => undefined }))
      expect(sticks()).toBe(true)
      act(() => void vi.advanceTimersByTime(1000))
      let move = 0
      act(() => void (move = showWeekPush({ days: [] })))
      expect(sticks()).toBe(false)
      act(() => clearWeekPush(move))
      expect(sticks()).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})
