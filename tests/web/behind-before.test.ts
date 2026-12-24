// @vitest-environment jsdom
/**
 * D715 (2) in the morning plan: a flexible block of the day before left running behind with no end – the card „„X” biegnie w tle od wczoraj HH:MM ·
 * Skończyłem o planowanym końcu · Zostaw”. „Skończyłem…” – „Zakończ o…” with the block's day at its planned end – and the block's task ticked off
 * (D1095); „Zostaw” – the answer in today's `asked`, nothing of the block written.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi, TimerResult } from '@shared/api'
import { RULES_VERSION, type AnyEvent } from '@shared/model/events'
import { dayFileFrom } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { placeLogical } from '@shared/time/day'
import { guardClock, guardPointer, SETTLE_MS } from '@renderer/features/ritual/answerGuard'
import { BehindBefore } from '@renderer/features/today/MorningPlan'
import { useData } from '@renderer/store/data'
import { clearDayReads, type DayModel } from '@renderer/store/day'
import { actGroupLine, clearGroupLine, undoGroupLine, useGroupLine } from '@renderer/store/groupLine'
import { newTask, requestFrom } from '@shared/model/requests'
import { nextTaskId } from '@shared/engine/caseRepeat'
import { useUi } from '@renderer/store/ui'

const Y = '2026-11-30'
const T = '2026-12-01'
const yFile: RawRecord = { schema: 1, date: Y, blocks: [{ id: 'w', categoryId: 'inne', startMin: 20 * 60, durationMin: 15, fixed: false, origin: 'user', name: 'Pranie' }] }
const startAt = (at: number, bg: boolean) => ({ id: 'pca-1', c: 'pca', n: 1, t: at, l: at, v: RULES_VERSION, day: Y, dom: 'timer', k: 'block.start', block: 'w', at, bg, planned: { name: null, task: null, routine: null, requests: [], categoryId: 'inne', variantId: null, durationMin: 15, fixed: false, costs: null, routineCosts: null, bgCostPct: null }, confirmUntil: null, how: 'click' }) as unknown as AnyEvent
const started = startAt(placeLogical(Y, 19 * 60 + 15), true)

let root: Root | null = null
let host: HTMLElement | null = null
const data = useData.getState()
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  vi.useRealTimers()
  useUi.setState({ toasts: [] })
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  useData.setState(data, true)
})

/** `begunToday` – today's day has a block begun (yesterday's block in front is asked of then too). */
async function mount(events: AnyEvent[], begunToday = false) {
  clearDayReads()
  const sent: EditEntry[][] = []
  const rd: Partial<RdApi> = {
    dayData: async (date) => ({ date, dayFile: date === Y ? yFile : null, nextFile: null, prevFile: null, events: date === Y ? events : [], complete: true, unknown: false, away: false }),
    dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, null])),
    edit: vi.fn(async (entries: EditEntry[]) => {
      sent.push(entries)
      return entries.map(() => ({ status: 'applied' as const }))
    }),
    timer: vi.fn(async () => ({ ok: true, why: null, confirm: null })),
    dataView: async () => ({ status: 'open' }) as unknown as DataView
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
  useData.setState({ view: { status: 'open', seriesDays: {} } as unknown as DataView, rd: rdFrom({}) })
  const blocks = new Map(begunToday ? [['dz', { startedAt: 10 }]] : [])
  const model = { date: T, dayFile: dayFileFrom({ schema: 1, date: T }, T), data: { dayFile: null }, state: { facts: { blocks } } } as unknown as DayModel
  const names = { rd: rdFrom({}), settings: rdFrom({}).settings, routines: [], requests: [] } as never
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(BehindBefore, { model, names })))
  await act(async () => undefined)
  return { rd, sent }
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('D715 (2): plan poranny – blok w tle z wczoraj bez końca', () => {
  it('karta z nazwą i godziną startu; „Skończyłem o planowanym końcu” – „Zakończ o…” z datą dnia bloku', async () => {
    const { rd } = await mount([started])
    expect(q('ask-behind-w')!.textContent).toContain('„Pranie” biegnie w tle od wczoraj 19:15')
    await act(async () => void q('ask-behind-finish')!.click())
    expect(rd.timer).toHaveBeenCalledWith({ a: 'finishAt', block: 'w', day: Y, to: placeLogical(Y, 19 * 60 + 30) })
  })
  it('„Zostaw” – odpowiedź w pliku dzisiejszego dnia, blok bez zapisu', async () => {
    const { rd, sent } = await mount([started])
    await act(async () => void q('ask-behind-keep')!.click())
    expect(rd.timer).not.toHaveBeenCalled()
    expect(JSON.stringify(sent)).toContain(`behind:${Y}:w`)
  })
  it('przegląd xhigh r4: blok z przodu z wczoraj – karta dopiero, gdy dziś coś się zaczęło, bez „w tle”', async () => {
    const front = startAt(placeLogical(Y, 23 * 60 + 30), false)
    await mount([front])
    expect(q('ask-behind-w')).toBeNull()
    act(() => root!.unmount())
    host!.remove()
    await mount([front], true)
    expect(q('ask-behind-w')!.textContent).toContain('„Pranie” biegnie od wczoraj 23:30')
  })
  it('bez bloku w tle z wczoraj – bez karty', async () => {
    await mount([])
    expect(q('ask-behind-w')).toBeNull()
  })
})

describe('D949 (T5224, T5225): „Skończyłem o planowanym końcu” – drugie kliknięcie, zanim karta zniknie', () => {
  const END = placeLogical(Y, 19 * 60 + 30)
  const ended = { id: 'pca-2', c: 'pca', n: 2, t: END, l: END, v: RULES_VERSION, day: Y, dom: 'timer', k: 'block.end', block: 'w', at: END, done: true, rule: 'endAt', fin: true } as unknown as AnyEvent
  const OVER: TimerResult = { ok: false, why: 'ten blok już się skończył', confirm: null, code: 'alreadyOver' }
  /** A whole view: the window's data are read again (its stamp moves – the day is read again then). */
  const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: [], routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView

  /**
   * The folder as the main process answers: the first „Zakończ o…” ends the block, a later one is refused (`alreadyOver`). `endedElsewhere` – ended
   * already (on another device) while the window still shows it running. A read of yesterday after the end waits for `release` (a slow read of the day).
   */
  async function folder(endedElsewhere = false) {
    clearDayReads()
    let over = endedElsewhere
    let shown = false
    let release!: () => void
    const slow = new Promise<void>((r) => (release = r))
    const rd: Partial<RdApi> = {
      dayData: vi.fn(async (date: string) => {
        const after = over && !endedElsewhere
        if (date === Y && after && shown) await slow
        if (date === Y) shown = true
        return { date, dayFile: date === Y ? yFile : null, nextFile: null, prevFile: null, events: date === Y ? (after ? [started, ended] : [started]) : [], complete: true, unknown: false, away: false }
      }),
      dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, null])),
      edit: vi.fn(async (entries: EditEntry[]) => entries.map(() => ({ status: 'applied' as const }))),
      timer: vi.fn(async (): Promise<TimerResult> => {
        if (over) return OVER
        over = true
        return { ok: true, why: null, confirm: null }
      }),
      dataView: async () => view()
    }
    ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
    useData.setState({ view: view(), rd: rdFrom({}) })
    const model = { date: T, dayFile: dayFileFrom({ schema: 1, date: T }, T), data: { dayFile: null }, state: { facts: { blocks: new Map() } } } as unknown as DayModel
    const names = { rd: rdFrom({}), settings: rdFrom({}).settings, routines: [], requests: [] } as never
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(BehindBefore, { model, names })))
    await act(async () => undefined)
    return { rd, release }
  }
  const finish = () => act(async () => void q('ask-behind-finish')!.click())
  const toasts = () => useUi.getState().toasts.map((t) => ({ kind: t.kind, text: t.text }))

  it('zapis przeszedł, odczyt wczoraj jeszcze nie przyszedł (karta stoi): drugi klik nic nie wysyła i nic nie mówi; nowy odczyt zdejmuje kartę', async () => {
    const { rd, release } = await folder()
    await finish()
    expect(rd.timer).toHaveBeenCalledTimes(1)
    // The gap: the view was read again, the day of yesterday not yet – the card stands on the day as it was.
    expect(q('ask-behind-w')).not.toBeNull()
    await finish()
    expect(rd.timer).toHaveBeenCalledTimes(1)
    expect(toasts().filter((t) => t.kind === 'error')).toEqual([])
    await act(async () => release())
    await act(async () => undefined)
    expect(q('ask-behind-w')).toBeNull()
  })

  it('odczyt dnia nie przychodzi: przycisk znowu czynny po 5 s (D72); odmowa „blok już się skończył” – szary dymek, nie czerwony', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { rd } = await folder()
    await finish()
    await act(async () => void vi.advanceTimersByTime(4900))
    await finish()
    expect(rd.timer).toHaveBeenCalledTimes(1)
    await act(async () => void vi.advanceTimersByTime(100))
    await finish()
    expect(rd.timer).toHaveBeenCalledTimes(2)
    expect(toasts()).toEqual([{ kind: 'info', text: 'Ten blok jest już zakończony.' }])
  })

  it('blok zakończony już gdzie indziej (okno go jeszcze nie zna): szary „Ten blok jest już zakończony.”; inna odmowa – czerwona jak dotąd', async () => {
    const { rd } = await folder(true)
    await finish()
    expect(rd.timer).toHaveBeenCalledTimes(1)
    expect(toasts()).toEqual([{ kind: 'info', text: 'Ten blok jest już zakończony.' }])
    act(() => root!.unmount())
    host!.remove()
    useUi.setState({ toasts: [] })
    const other = await folder()
    vi.mocked(other.rd.timer!).mockResolvedValueOnce({ ok: false, why: 'nie ma biegnącego bloku do zakończenia', confirm: null })
    await finish()
    expect(toasts()).toEqual([{ kind: 'error', text: 'Nie zakończono: nie ma biegnącego bloku do zakończenia' }])
  })
})

describe('T5227: dwie karty – po nowym odczycie wczoraj pod kursorem wskakuje następna', () => {
  // Two blocks of yesterday behind with no end: „Pranie” (w) and „Zmywarka” (v) – the card of v takes the place of the card of w once w is ended.
  const twoFile: RawRecord = { ...yFile, blocks: [...(yFile.blocks as RawRecord[]), { id: 'v', categoryId: 'inne', startMin: 20 * 60 + 30, durationMin: 15, fixed: false, origin: 'user', name: 'Zmywarka' }] }
  const event = (n: number, block: string, at: number, rest: Record<string, unknown>) => ({ id: `pca-${n}`, c: 'pca', n, t: at, l: at, v: RULES_VERSION, day: Y, dom: 'timer', block, at, ...rest }) as unknown as AnyEvent
  const startOf = (n: number, block: string, at: number) =>
    event(n, block, at, { k: 'block.start', bg: true, planned: { name: null, task: null, routine: null, requests: [], categoryId: 'inne', variantId: null, durationMin: 15, fixed: false, costs: null, routineCosts: null, bgCostPct: null }, confirmUntil: null, how: 'click' })
  const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: [], routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView

  // The guards' clock stands still unless a test moves it (`later`); no press yet – only `pressAt` gives a click its place.
  const realClock = guardClock.now
  let clock = 0
  beforeEach(() => {
    clock = 0
    guardClock.now = () => clock
    guardPointer.last = null
  })
  afterEach(() => {
    guardClock.now = realClock
    guardPointer.last = null
  })
  const later = (ms = SETTLE_MS) => void (clock += ms)

  /**
   * The folder as the main process answers: „Zakończ o…” ends a block once (a second time – `alreadyOver`); `slow` – a read of yesterday after an
   * end waits for `release` (else at once). „Zostaw” writes today's file; the day of today (`model`) is read again only when the test says so (`today`).
   */
  async function twoCards(slow = false) {
    clearDayReads()
    const ended = new Map<string, number>()
    const sent: EditEntry[][] = []
    let gate: Promise<void> | null = null
    let open = () => undefined as void
    const rd: Partial<RdApi> = {
      dayData: async (date) => {
        if (date === Y && gate) await gate
        const ends = [...ended].map(([block, at], i) => event(3 + i, block, at, { k: 'block.end', done: true, rule: 'endAt', fin: true }))
        const events = date === Y ? [startOf(1, 'w', placeLogical(Y, 19 * 60 + 15)), startOf(2, 'v', placeLogical(Y, 19 * 60 + 20)), ...ends] : []
        return { date, dayFile: date === Y ? twoFile : null, nextFile: null, prevFile: null, events, complete: true, unknown: false, away: false }
      },
      dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, null])),
      edit: vi.fn(async (entries: EditEntry[]) => (sent.push(entries), entries.map(() => ({ status: 'applied' as const })))),
      timer: vi.fn(async (c: { block?: string; to?: number }): Promise<TimerResult> => {
        if (ended.has(c.block!)) return { ok: false, why: 'ten blok już się skończył', confirm: null, code: 'alreadyOver' }
        ended.set(c.block!, c.to!)
        if (slow) gate = new Promise<void>((r) => (open = () => ((gate = null), r())))
        return { ok: true, why: null, confirm: null }
      }),
      dataView: async () => view()
    }
    ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
    useData.setState({ view: view(), rd: rdFrom({}) })
    const names = { rd: rdFrom({}), settings: rdFrom({}).settings, routines: [], requests: [] } as never
    /** Today counted from a read with `asked` (a new read – a new `data`). */
    const today = (asked: Record<string, string> = {}) =>
      ({ date: T, dayFile: dayFileFrom({ schema: 1, date: T, asked }, T), data: { dayFile: null }, state: { facts: { blocks: new Map() } } }) as unknown as DayModel
    const show = (model: DayModel) => act(async () => root!.render(createElement(BehindBefore, { model, names })))
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await show(today())
    await act(async () => undefined)
    return {
      ended: () => [...ended.keys()],
      release: () => act(async () => open()),
      /** The blocks whose „Zostaw” was written (`asked` of today's file), in order. */
      kept: () => sent.flat().flatMap((e) => e.edits.filter((ed) => ed.path[0] === 'asked').map((ed) => ed.path[1] ?? Object.keys(ed.value as object)[0])),
      /** Today read again: its `asked` as the folder has it now. */
      todayRead: (asked: Record<string, string>) => show(today(asked))
    }
  }
  const cards = () => [...document.body.querySelectorAll('[data-testid^="ask-behind-"][data-testid$="w"], [data-testid^="ask-behind-"][data-testid$="v"]')].map((e) => e.getAttribute('data-testid'))
  const finishOf = (block: string) => document.body.querySelector<HTMLElement>(`[data-testid="ask-behind-${block}"] [data-testid="ask-behind-finish"]`)!
  /** A click of the mouse at a point of the window: its `pointerdown` (what the guard knows the place by), then the click (`detail` > 1 – of a series). */
  const pressAt = (block: string, x: number, y: number, detail?: number) =>
    act(async () => {
      const target = finishOf(block)
      target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }))
      if (detail == null) target.click()
      else target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail, clientX: x, clientY: y }))
    })

  it('odczyt wczoraj przychodzi 1 s po końcu: klik w to samo miejsce w ciągu 0,4 s od odczytu i reszta wolnego dwukliku nie kończą B; klik po 0,4 s – kończy', async () => {
    const folder = await twoCards(true)
    expect(cards()).toEqual(['ask-behind-w', 'ask-behind-v'])
    await pressAt('w', 300, 180)
    expect(folder.ended()).toEqual(['w'])
    // The end is written; yesterday is read again a second later – only then the card of v stands where the card of w was.
    expect(cards()).toEqual(['ask-behind-w', 'ask-behind-v'])
    later(1000)
    await folder.release()
    await act(async () => undefined)
    expect(cards()).toEqual(['ask-behind-v'])
    // 1000 ms after the end, at once after the read: the read is the moment that guards the spot.
    await pressAt('v', 300, 180)
    expect(folder.ended()).toEqual(['w'])
    // A slow double click: its second click at 1450 – the press before it (1000) came no later than the read.
    later(450)
    await pressAt('v', 300, 180, 2)
    expect(folder.ended()).toEqual(['w'])
    await pressAt('v', 300, 180)
    expect(folder.ended()).toEqual(['w', 'v'])
  })

  it('„Zostaw” A, dziś czytane 0,5 s później: klik w to samo miejsce przed odczytem i zaraz po nim nic nie zapisuje; po 0,4 s – „Zostaw” B', async () => {
    const folder = await twoCards()
    const keepAt = (block: string, x: number, y: number) =>
      act(async () => {
        const target = document.body.querySelector<HTMLElement>(`[data-testid="ask-behind-${block}"] [data-testid="ask-behind-keep"]`)!
        target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }))
        target.click()
      })
    await keepAt('w', 400, 180)
    expect(folder.kept()).toEqual([`behind:${Y}:w`])
    // Today not read yet: the card of w stands – its „Zostaw” again writes nothing.
    later(450)
    await keepAt('w', 400, 180)
    expect(folder.kept()).toEqual([`behind:${Y}:w`])
    // Today read (w kept): the card of v stands where the card of w was – a click there within 0.4 s of the read writes nothing.
    later(50)
    await folder.todayRead({ [`behind:${Y}:w`]: 'keep' })
    expect(cards()).toEqual(['ask-behind-v'])
    later(100)
    await keepAt('v', 400, 180)
    expect(folder.kept()).toEqual([`behind:${Y}:w`])
    later(300)
    await keepAt('v', 400, 180)
    expect(folder.kept()).toEqual([`behind:${Y}:w`, `behind:${Y}:v`])
  })

  it('klik w innym miejscu i klawiatura idą od razu', async () => {
    const folder = await twoCards()
    await pressAt('w', 300, 180)
    await pressAt('v', 300, 230)
    expect(folder.ended()).toEqual(['w', 'v'])
    act(() => root!.unmount())
    host!.remove()
    guardPointer.last = null
    const again = await twoCards()
    await pressAt('w', 300, 180)
    // Enter on the button: a key press (no place) and its click.
    await act(async () => {
      finishOf('v').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      finishOf('v').click()
    })
    expect(again.ended()).toEqual(['w', 'v'])
  })
})

describe('D1095: „Skończyłem o planowanym końcu” bloku zadania odhacza też zadanie', () => {
  const TASK = { ...newTask('t1', placeLogical(Y, 9 * 60), Y, { title: 'Pranie' })!, state: 'planned', day: Y, block: 'w', list: 'today', listDay: Y } as unknown as RawRecord
  const line = () => useGroupLine.getState().lines.today ?? null

  /** The window over a folder with the task `t1` planned in yesterday's block: an edit changes its record (or its next one's), the view is sent again. */
  async function withTask(more: Record<string, unknown> = {}, undoFinish: TimerResult = { ok: true, why: null, confirm: null }) {
    clearGroupLine('today', line()?.seq ?? -1)
    clearDayReads()
    let record: RawRecord = { ...TASK, ...more }
    let next: RawRecord | null = null
    const calls: string[] = []
    const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: next ? [record, next] : [record], routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView
    const show = () => useData.setState({ view: view(), rd: rdFrom({}), requests: [record, ...(next ? [next] : [])].map((x) => requestFrom(x)!) })
    const file: RawRecord = { ...yFile, blocks: [{ ...(yFile.blocks as object[])[0], task: 't1' }] }
    const rd: Partial<RdApi> = {
      dayData: async (date) => ({ date, dayFile: date === Y ? file : null, nextFile: null, prevFile: null, events: date === Y ? [started] : [], complete: true, unknown: false, away: false }),
      dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, null])),
      edit: vi.fn(async (entries: EditEntry[]) => {
        for (const e of entries) {
          if (e.rel === `requests/${nextTaskId('t1')}.json`) {
            next = e.remove ? null : (Object.fromEntries(e.edits.map((x) => [String(x.path[0]), x.value])) as RawRecord)
            calls.push(next ? 'next' : 'next gone')
            continue
          }
          expect(e.rel).toBe('requests/t1.json')
          const now = { ...record } as Record<string, unknown>
          for (const x of e.edits) {
            if (x.value === undefined) delete now[String(x.path[0])]
            else now[String(x.path[0])] = x.value
          }
          record = now as RawRecord
          calls.push(`task:${String(now.state)}`)
        }
        show()
        return entries.map(() => ({ status: 'applied' as const }))
      }),
      timer: vi.fn(async (c) => (calls.push(c.a), c.a === 'undoFinishAt' ? undoFinish : { ok: true, why: null, confirm: null })),
      dataView: async () => view()
    }
    ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
    show()
    const model = { date: T, dayFile: dayFileFrom({ schema: 1, date: T }, T), data: { dayFile: null }, state: { facts: { blocks: new Map() } } } as unknown as DayModel
    const names = { rd: rdFrom({}), settings: rdFrom({}).settings, routines: [], requests: [] } as never
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(BehindBefore, { model, names })))
    await act(async () => undefined)
    await act(async () => void q('ask-behind-finish')!.click())
    return { calls, task: () => record }
  }

  it('linia „Zakończono o 19:30 · zadanie zrobione” z „Wraca na listę”; „Cofnij” cofa koniec i zadanie', async () => {
    const { calls, task } = await withTask()
    expect(calls).toEqual(['finishAt', 'task:done'])
    expect(line()).toMatchObject({ text: 'Zakończono o 19:30 · zadanie zrobione', act: { label: 'Wraca na listę' } })
    await act(async () => void (await undoGroupLine('today')))
    expect(calls).toEqual(['finishAt', 'task:done', 'undoFinishAt', 'task:planned'])
    expect(requestFrom(task())).toMatchObject({ block: 'w', list: 'today', doneAt: null })
    expect(line()).toBeNull()
  })

  it('„Wraca na listę” – blok zostaje skończony, zadanie bez bloku; linia z samym „Cofnij” cofa oba', async () => {
    const { calls, task } = await withTask()
    await act(async () => void (await actGroupLine('today')))
    expect(calls.filter((c) => c !== 'task:planned')).toEqual(['finishAt', 'task:done', 'task:queued'])
    expect(requestFrom(task())).toMatchObject({ block: null, doneAt: null })
    expect(line()?.text).toBe('Zakończono o 19:30 · zadanie wraca na listę')
    expect(line()?.act).toBeUndefined()
    await act(async () => void (await undoGroupLine('today')))
    expect(calls.at(-2)).toBe('undoFinishAt')
    expect(requestFrom(task())).toMatchObject({ block: 'w', state: 'planned' })
  })

  it('zadanie powtarzane: jedno „Cofnij” – linii, bez drugiego w dymku „Następne: …”; cofa też następny termin', async () => {
    const { calls, task } = await withTask({ repeat: { rule: { kind: 'daily', every: 1, anchor: Y }, until: null, count: null, n: 1 } })
    expect(calls).toEqual(['finishAt', 'task:done', 'next'])
    expect(line()).toMatchObject({ text: 'Zakończono o 19:30 · zadanie zrobione' })
    expect(useUi.getState().toasts).toEqual([])
    await act(async () => void (await undoGroupLine('today')))
    expect(calls.slice(3)).toEqual(['undoFinishAt', 'task:planned', 'next gone'])
    expect(requestFrom(task())).toMatchObject({ block: 'w', doneAt: null })
    expect(useUi.getState().toasts).toEqual([])
  })

  it('końca nie da się już cofnąć – zadanie zostaje zrobione i komunikat to mówi', async () => {
    const { calls, task } = await withTask({}, { ok: false, why: 'po tym końcu coś już się zaczęło', confirm: null })
    await act(async () => void (await undoGroupLine('today')))
    expect(calls).toEqual(['finishAt', 'task:done', 'undoFinishAt'])
    expect(requestFrom(task())).toMatchObject({ state: 'done' })
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual(['Nie cofnięto: po tym końcu coś już się zaczęło · zadanie zostaje zrobione'])
  })
})
