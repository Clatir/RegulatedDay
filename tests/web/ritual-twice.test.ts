// @vitest-environment jsdom
/**
 * „Tego wiersza już nie ma” (D946, D947, D942, T5202): a second click on what the first one already did – a double click, an impatient repeat,
 * the same done on another device – is no error. The ritual and the morning's list of days not closed take one click at a time for a row (a
 * day): a click on it is skipped quietly until the list is read again, the row looks as ever (D946); a refusal of a row gone (`gone`) says
 * nothing – the list is read again (D947); a day closed (`closed`) is said in a grey toast that goes by itself, never the red one that stays
 * (D72 – nothing for you to put right).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CloseResult, TimerResult, UnclosedDay } from '@shared/api'
import type { RitualRow, RitualView } from '@shared/engine/ritual'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { guardClock, guardPointer, HOLD_MAX_MS, SETTLE_MS } from '@renderer/features/ritual/answerGuard'
import { RitualPanel } from '@renderer/features/ritual/RitualPanel'
import { UnclosedDays } from '@renderer/features/ritual/UnclosedDays'
import type { DayModel } from '@renderer/store/day'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const DAY = '2026-11-13'
// Literal words (not the constants): the test says what you read.
const ITEM_GONE = 'Ta pozycja jest już rozstrzygnięta – nic nie trzeba robić.'
const DAY_CLOSED = 'Ten dzień jest już zamknięty.'
const ROW_GONE_REFUSAL: TimerResult = { ok: false, why: 'tego wiersza już nie ma', confirm: null, code: 'gone' } as TimerResult

const skipped = { id: `ritual:${DAY}:skipped:z1`, kind: 'skipped', block: 'z1', fixed: false, from: 360, to: 390, used: null, afterClose: false } as unknown as RitualRow
const view = (rows: RitualRow[], closed: RitualView['closed'] = null): RitualView => ({ rows, effects: {}, asWritten: { changes: [], forecast: false }, closed, feel: { day: null, items: [] } })
const model = { date: DAY, ctx: { date: DAY, plan: [], snapshot: { settings: { sessions: [] }, blocks: [] } }, state: { facts: { blocks: new Map() }, now: 0 } } as unknown as DayModel
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
// The guards' clock stands still unless a test moves it (`later`) – a click right after another is „at once”. No press in the window yet:
// a click has no place (as from the keyboard) – only `pressAt` gives it one.
const realClock = guardClock.now
let clock = 0
beforeEach(() => {
  clock = 0
  guardClock.now = () => clock
  guardPointer.last = null
})
afterEach(() => {
  vi.useRealTimers()
  guardClock.now = realClock
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  useUi.setState({ toasts: [], unclosedSkipped: null })
  useData.setState({ view: undefined })
})

/** The pointer rests a while: the window after a key let go (and after the question shown) is over (T5206). */
const later = (ms = SETTLE_MS) => void (clock += ms)

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
const el = (testId: string) => host!.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
/** A click of the mouse at a point of the window: its `pointerdown` (what the guard knows the place by), then the click. */
const pressAt = (testId: string, x: number, y: number) =>
  act(async () => {
    const target = el(testId)!
    target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }))
    target.click()
  })
/** The second (`detail` 2, or later) click of a series at a point of the window: its `pointerdown`, then the click with the count of the series. */
const secondClickAt = (testId: string, x: number, y: number, detail = 2) =>
  act(async () => {
    const target = el(testId)!
    target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }))
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail, clientX: x, clientY: y }))
  })
/** A click of the mouse on `target` at a point of the window (a button with no test id); `detail` – a click of a series. */
const pressOn = (target: () => HTMLElement, x: number, y: number, detail?: number) =>
  act(async () => {
    target().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }))
    if (detail == null) target().click()
    else target().dispatchEvent(new MouseEvent('click', { bubbles: true, detail, clientX: x, clientY: y }))
  })
/** The button „Zapisz” now in the window (the time's or the stretch's – one editor open at a time). */
const saveButton = () => [...host!.querySelectorAll('button')].find((b) => b.textContent === 'Zapisz')!
const toasts = () => useUi.getState().toasts.map((t) => ({ kind: t.kind, text: t.text }))

function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

async function render(node: ReturnType<typeof createElement>) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
  await flush()
}

/** The ritual over a window whose main process answers as the folder does: the first answer takes the row, a second finds it gone. */
async function panel(rows: RitualRow[] = [skipped]) {
  let now = rows
  let closed: RitualView['closed'] = null
  const rd = {
    ritual: vi.fn(async () => view(now, closed)),
    casesRitual: vi.fn(async () => ({ back: [], questions: [], someday: null })),
    ritualAnswer: vi.fn(async (_d: string, row: string): Promise<TimerResult> => {
      if (!now.some((r) => r.id === row)) return ROW_GONE_REFUSAL
      now = now.filter((r) => r.id !== row)
      return { ok: true, why: null, confirm: null }
    }),
    closeDay: vi.fn(async (): Promise<CloseResult> => {
      if (closed) return { ok: false, why: 'ten dzień jest już zamknięty', confirm: null, code: 'closed', written: [] } as CloseResult
      closed = { at: 900, how: 'ritual' }
      return { ok: true, why: null, confirm: null, written: ['pca-1'] }
    }),
    undoClose: vi.fn(async (): Promise<TimerResult> => ({ ok: true, why: null, confirm: null }))
  }
  ;(window as unknown as { rd: unknown }).rd = rd
  await render(createElement(RitualPanel, { model, names }))
  return rd
}

describe('rytuał: drugie kliknięcie w to samo (D946, D947, D942)', () => {
  it('dwa szybkie kliknięcia „Nie było”: jedno wywołanie procesu głównego, żadnego dymka, wiersz znika', async () => {
    const rd = await panel()
    const cancel = el('ritual-skipped-cancel-z1')!
    await act(async () => {
      cancel.click()
      cancel.click()
    })
    await flush()
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(1)
    expect(toasts()).toEqual([])
    expect(el('ritual-skipped-cancel-z1')).toBeNull()
  })

  it('wiersz w czasie zapisu wygląda jak zawsze (D946) – drugi klik dwukliku w jego przycisk pominięty po cichu, aż do nowego odczytu listy (nie tylko do odpowiedzi)', async () => {
    const rd = await panel()
    const answered = deferred<TimerResult>()
    const read = deferred<RitualView>()
    rd.ritualAnswer.mockImplementationOnce(() => answered.promise)
    await pressAt('ritual-skipped-cancel-z1', 240, 180)
    const li = () => host!.querySelector<HTMLElement>('[data-testid="ritual-row-skipped"]')!
    expect(li().getAttribute('aria-busy')).toBe('true')
    expect(li().className).not.toMatch(/opacity-60|pointer-events-none/)
    // The second click of the double click reaches the button of the row held (nothing in the way now): skipped, no second call.
    await secondClickAt('ritual-skipped-cancel-z1', 240, 180)
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(1)
    expect(toasts()).toEqual([])
    // The answer came, the list is being read: still one click at a time.
    rd.ritual.mockImplementationOnce(() => read.promise)
    await act(async () => answered.resolve({ ok: true, why: null, confirm: null }))
    // Another button of the row (a click of its own, elsewhere): the row still held – skipped.
    await pressAt('ritual-skipped-happened-z1', 300, 180)
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(1)
    expect(li().getAttribute('aria-busy')).toBe('true')
    await act(async () => read.resolve(view([skipped])))
    await flush()
    // Read again (here the row stays – the answer of another device took nothing): free again.
    expect(li().getAttribute('aria-busy')).toBeNull()
    // A while after the new list (its end guards the spot of the last press for 400 ms, T5206).
    later()
    await pressAt('ritual-skipped-happened-z1', 300, 180)
    await flush()
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(2)
  })

  it('odmowa „tego wiersza już nie ma” (kod gone, D947): żadnego dymka – ani szarego, ani czerwonego; rytuał czytany od nowa', async () => {
    const rd = await panel()
    rd.ritualAnswer.mockResolvedValueOnce(ROW_GONE_REFUSAL)
    const reads = rd.ritual.mock.calls.length
    await act(async () => void el('ritual-skipped-cancel-z1')!.click())
    await flush()
    expect(toasts()).toEqual([])
    expect(rd.ritual.mock.calls.length).toBe(reads + 1)
  })

  it('pozycja wiersza „Bez odpowiedzi na »Dalej?«” już rozstrzygnięta (kod itemGone, D945): szary dymek o pozycji, nie o wierszu', async () => {
    const silent = {
      id: `ritual:${DAY}:silent`,
      kind: 'silent',
      items: [{ block: 'a', plannedEnd: 300, end: 330, extraMin: 30, seenAt: null, seenOn: null, rule: 'twoQuestions', explain: { from: 330, to: 340 } }],
      extraMin: 30,
      explainMin: 10,
      answered: false,
      afterClose: false
    } as unknown as RitualRow
    const rd = await panel([silent])
    rd.ritualAnswer.mockResolvedValueOnce({ ok: false, why: 'tej pozycji wiersza już nie ma', confirm: null, code: 'itemGone' } as TimerResult)
    await act(async () => void el('ritual-silent-unfold')!.click())
    const work = [...el('ritual-silent-item-a')!.querySelectorAll('button')].find((b) => b.textContent === 'Praca')!
    await act(async () => void work.click())
    await flush()
    expect(rd.ritualAnswer.mock.calls.map((c) => c.slice(1))).toEqual([[silent.id, 'work', null, 'a']])
    expect(toasts()).toEqual([{ kind: 'info', text: ITEM_GONE }])
  })

  it('inna odmowa (bez kodu) – jak dotąd czerwona, ze słowami procesu głównego', async () => {
    const rd = await panel()
    rd.ritualAnswer.mockResolvedValueOnce({ ok: false, why: 'tego wyboru nie ma w tym wierszu', confirm: null })
    await act(async () => void el('ritual-skipped-cancel-z1')!.click())
    await flush()
    expect(toasts()).toEqual([{ kind: 'error', text: 'tego wyboru nie ma w tym wierszu' }])
  })

  it('„Zamknij dzień” dwa razy szybko: jedno zamknięcie; przycisk jak zawsze (D946) – klik w czasie zapisu pominięty po cichu', async () => {
    const rd = await panel([])
    const closing = deferred<CloseResult>()
    rd.closeDay.mockImplementationOnce(() => closing.promise)
    const close = el('ritual-close')!
    await act(async () => {
      close.click()
      close.click()
    })
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
    expect((el('ritual-close') as HTMLButtonElement).disabled).toBe(false)
    await act(async () => void el('ritual-close')!.click())
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
    await act(async () => closing.resolve({ ok: true, why: null, confirm: null, written: ['pca-1'] }))
    await flush()
    expect(toasts().filter((t) => t.kind === 'error')).toEqual([])
  })

  it('„Zamknij dzień” z kodem closed (zamknięty gdzie indziej): szary „Ten dzień jest już zamknięty.”', async () => {
    const rd = await panel([])
    rd.closeDay.mockResolvedValueOnce({ ok: false, why: 'ten dzień jest już zamknięty', confirm: null, code: 'closed', written: [] } as CloseResult)
    await act(async () => void el('ritual-close')!.click())
    await flush()
    expect(toasts()).toEqual([{ kind: 'info', text: DAY_CLOSED }])
  })

  it('potwierdzenie z wierszami bez wyboru: „Zamknij dzień” (ritual-close-confirm) dwa razy – jedno zamknięcie, przycisk jak zawsze (D946)', async () => {
    const rd = await panel()
    const closing = deferred<CloseResult>()
    rd.closeDay.mockImplementationOnce(() => closing.promise)
    await act(async () => void el('ritual-close')!.click())
    later()
    const confirm = el('ritual-close-confirm')!
    await act(async () => {
      confirm.click()
      confirm.click()
    })
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
    expect((el('ritual-close') as HTMLButtonElement).disabled).toBe(false)
    await act(async () => void el('ritual-close')!.click())
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
    await act(async () => closing.resolve({ ok: true, why: null, confirm: null, written: ['pca-1'] }))
    await flush()
  })

  it('dwuklik „Zamknij dzień” przy wierszach bez wyboru: drugi klik nie odpowiada na pytanie, które dopiero stanęło pod kursorem (T5206)', async () => {
    const rd = await panel()
    // The first click shows the question in the button's place; the second click of the double click lands on its „Zamknij dzień”.
    await act(async () => void el('ritual-close')!.click())
    await act(async () => void el('ritual-close-confirm')!.click())
    expect(rd.closeDay).not.toHaveBeenCalled()
    expect(el('ritual-close-left')!.textContent).toContain('1 wiersz bez wyboru')
    // Read and clicked after a while – the day closes.
    later()
    await act(async () => void el('ritual-close-confirm')!.click())
    await flush()
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
  })

  it('pytanie „N wierszy bez wyboru”: klik serii, której poprzednie naciśnięcie było przed pytaniem – nic także po 400 ms; klik serii zaczętej po pytaniu – zamyka dzień', async () => {
    const rd = await panel()
    // The question comes up at 0 on the click of „Zamknij dzień”.
    await pressAt('ritual-close', 300, 400)
    // A slow double click: its second click at 450 – the press before it (0) was no later than the question.
    later(450)
    await secondClickAt('ritual-close-confirm', 300, 400)
    expect(rd.closeDay).not.toHaveBeenCalled()
    // The third click of the series at 900: the press before it (450) came after the question – it is read, the day closes.
    later(450)
    await secondClickAt('ritual-close-confirm', 300, 400, 3)
    await flush()
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
  })

  it('odczyt rytuału, który nie odpowiada: wiersz znowu czynny po 5 s (T5207, D72)', async () => {
    const rd = await panel()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    rd.ritual.mockImplementation(() => new Promise<RitualView>(() => undefined))
    await act(async () => void el('ritual-skipped-happened-z1')!.click())
    const li = () => host!.querySelector<HTMLElement>('[data-testid="ritual-row-skipped"]')!
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(1)
    expect(li().getAttribute('aria-busy')).toBe('true')
    await act(async () => void (await vi.advanceTimersByTimeAsync(HOLD_MAX_MS - 1)))
    expect(li().getAttribute('aria-busy')).toBe('true')
    await act(async () => void (await vi.advanceTimersByTimeAsync(1)))
    expect(li().getAttribute('aria-busy')).toBeNull()
  })
})

describe('niezamknięte dni rano: drugie kliknięcie w ten sam dzień (D946, D947, D942)', () => {
  const work = { id: `ritual:${DAY}:workEnd`, kind: 'workEnd', end: 600, confirmed: false, explain: null, afterClose: false } as unknown as RitualRow
  const day: UnclosedDay = { date: DAY, presence: true, closed: false, ritual: view([work]) }

  async function list() {
    let open = [day]
    const rd = {
      unclosedDays: vi.fn(async () => open),
      closeDay: vi.fn(async (): Promise<CloseResult> => {
        if (!open.length) return { ok: false, why: 'ten dzień jest już zamknięty', confirm: null, code: 'closed', written: [] } as CloseResult
        open = []
        return { ok: true, why: null, confirm: null, written: ['pca-7'] }
      }),
      ritualAnswer: vi.fn(async (): Promise<TimerResult> => ROW_GONE_REFUSAL),
      undoClose: vi.fn(async (): Promise<TimerResult> => ({ ok: true, why: null, confirm: null }))
    }
    ;(window as unknown as { rd: unknown }).rd = rd
    await render(createElement(UnclosedDays))
    return rd
  }

  it('„Wolne” dwa razy szybko: jedno zamknięcie, bez czerwonego dymka', async () => {
    const rd = await list()
    const free = el(`unclosed-free-${DAY}`)!
    await act(async () => {
      free.click()
      free.click()
    })
    await flush()
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
    expect(toasts().filter((t) => t.kind === 'error')).toEqual([])
  })

  it('dzień w czasie zapisu wygląda jak zawsze (D946) – „Wolne” po „Jak zapisano” tego dnia pominięte po cichu, aż lista się odczyta', async () => {
    const rd = await list()
    const read = deferred<UnclosedDay[]>()
    rd.unclosedDays.mockImplementationOnce(() => read.promise)
    await act(async () => void el(`unclosed-aswritten-${DAY}`)!.click())
    await flush()
    const box = el(`unclosed-${DAY}`)!
    expect(box.getAttribute('aria-busy')).toBe('true')
    expect(box.className).not.toMatch(/opacity-60|pointer-events-none/)
    await act(async () => void el(`unclosed-free-${DAY}`)!.click())
    expect(rd.closeDay).toHaveBeenCalledTimes(1)
    await act(async () => read.resolve([]))
    await flush()
    expect(el(`unclosed-${DAY}`)).toBeNull()
  })

  it('odmowy: dzień już zamknięty (closed) – szary dymek; wiersz, którego nie ma (gone, D947) – żadnego dymka, lista czytana od nowa', async () => {
    const rd = await list()
    rd.closeDay.mockResolvedValueOnce({ ok: false, why: 'ten dzień jest już zamknięty', confirm: null, code: 'closed', written: [] } as CloseResult)
    await act(async () => void el(`unclosed-unknown-${DAY}`)!.click())
    await flush()
    expect(toasts()).toEqual([{ kind: 'info', text: DAY_CLOSED }])
    useUi.setState({ toasts: [] })
    const reads = rd.unclosedDays.mock.calls.length
    await act(async () => void el(`unclosed-workend-${DAY}`)!.click())
    await flush()
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(1)
    expect(toasts()).toEqual([])
    expect(rd.unclosedDays.mock.calls.length).toBe(reads + 1)
  })

  it('„Wolne” wtorku, lista się odświeża, środa wskakuje pod kursor: natychmiastowy klik nic nie zapisuje; po chwili – tak (T5206)', async () => {
    const NEXT = '2026-11-14'
    let open: UnclosedDay[] = [day, { ...day, date: NEXT }]
    const rd = {
      unclosedDays: vi.fn(async () => open),
      closeDay: vi.fn(async (date: string): Promise<CloseResult> => {
        open = open.filter((d) => d.date !== date)
        return { ok: true, why: null, confirm: null, written: [`pca-${date}`] }
      }),
      ritualAnswer: vi.fn(async (): Promise<TimerResult> => ROW_GONE_REFUSAL),
      undoClose: vi.fn(async (): Promise<TimerResult> => ({ ok: true, why: null, confirm: null }))
    }
    ;(window as unknown as { rd: unknown }).rd = rd
    await render(createElement(UnclosedDays))
    await pressAt(`unclosed-free-${DAY}`, 240, 180)
    await flush()
    // The list is new: Tuesday gone, Wednesday in its place – the repeated click in the same spot is no choice for Wednesday.
    expect(el(`unclosed-${DAY}`)).toBeNull()
    await pressAt(`unclosed-free-${NEXT}`, 240, 180)
    await flush()
    expect(rd.closeDay.mock.calls.map((c) => c[0])).toEqual([DAY])
    later()
    await pressAt(`unclosed-free-${NEXT}`, 240, 180)
    await flush()
    expect(rd.closeDay.mock.calls.map((c) => c[0])).toEqual([DAY, NEXT])
  })
})

describe('rytuał: okno 400 ms od nowej listy (T5206)', () => {
  const second = { ...skipped, id: `ritual:${DAY}:skipped:z2`, block: 'z2', from: 420, to: 450 } as unknown as RitualRow

  it('odczyt po odpowiedzi trwa 6 s (blokada zeszła po 5 s): nowa lista z następnym wierszem pod kursorem – klik w to samo miejsce w ciągu 400 ms od końca odczytu nic nie robi, po 400 ms – tak', async () => {
    const rd = await panel([skipped, second])
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const read = deferred<RitualView>()
    rd.ritual.mockImplementationOnce(() => read.promise)
    await pressAt('ritual-skipped-cancel-z1', 240, 180)
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(1)
    // 5 s – the row let go (T5207), the list still the old one.
    clock = HOLD_MAX_MS
    await act(async () => void (await vi.advanceTimersByTimeAsync(HOLD_MAX_MS)))
    // 6 s – the read ends: „z1” gone, „z2” under the pointer.
    clock = 6000
    await act(async () => read.resolve(view([second])))
    expect(el('ritual-skipped-cancel-z1')).toBeNull()
    clock = 6000 + SETTLE_MS - 1
    await pressAt('ritual-skipped-cancel-z2', 240, 180)
    expect(rd.ritualAnswer.mock.calls.map((c) => c[1])).toEqual([skipped.id])
    clock = 6000 + SETTLE_MS
    await pressAt('ritual-skipped-cancel-z2', 240, 180)
    expect(rd.ritualAnswer.mock.calls.map((c) => c[1])).toEqual([skipped.id, second.id])
  })

  it('wolny dwuklik: drugi klik (`detail` 2) przychodzi ponad 400 ms po zwolnieniu wiersza – nie odpowiada na wiersz, który wskoczył pod kursor', async () => {
    const rd = await panel([skipped, second])
    clock = 1000
    await pressAt('ritual-skipped-cancel-z1', 240, 180)
    await flush()
    expect(el('ritual-skipped-cancel-z1')).toBeNull()
    clock = 1000 + SETTLE_MS + 50
    await secondClickAt('ritual-skipped-cancel-z2', 240, 180)
    await flush()
    expect(rd.ritualAnswer.mock.calls.map((c) => c[1])).toEqual([skipped.id])
  })
})

describe('rytuał: szybkie odpowiedzi wiersz po wierszu (T5206)', () => {
  it('odpowiedź na wiersz 1, od razu klik w odpowiedź wiersza 2 w innym miejscu – obie zapisane', async () => {
    const second = { ...skipped, id: `ritual:${DAY}:skipped:z2`, block: 'z2', from: 420, to: 450 } as unknown as RitualRow
    const rd = await panel([skipped, second])
    await pressAt('ritual-skipped-cancel-z1', 240, 180)
    await flush()
    expect(el('ritual-skipped-cancel-z1')).toBeNull()
    // The next row, clicked on purpose right away (its button 40 px lower): taken – the window guards only the same spot.
    await pressAt('ritual-skipped-cancel-z2', 240, 220)
    await flush()
    expect(rd.ritualAnswer.mock.calls.map((c) => c[1])).toEqual([skipped.id, second.id])
    expect(toasts()).toEqual([])
  })
})

describe('godzina „Pracowałem do …”: „Zapisz” staje w miejscu otwieracza (D944, T5206)', () => {
  const work = { id: `ritual:${DAY}:workEnd`, kind: 'workEnd', end: 600, confirmed: false, explain: { from: 600, asProject: false }, afterClose: false } as unknown as RitualRow
  it('rytuał: „Zapisz” w 400 ms od otwarcia edytora i drugi klik wolnego dwukliku na otwieracz nic nie zapisują; zwykły klik po 400 ms – zapisuje', async () => {
    const rd = await panel([work])
    // The editor opens at 0; the second click of a double click lands on „Zapisz”, now where the opener was.
    await pressAt('ritual-workEnd-workedUntil', 300, 400)
    await pressAt('ritual-time-save-workedUntil', 300, 400)
    expect(rd.ritualAnswer).not.toHaveBeenCalled()
    // A slow double click: its second click at 450 – the press before it (0) was no later than the editor opened.
    later(450)
    await secondClickAt('ritual-time-save-workedUntil', 300, 400)
    expect(rd.ritualAnswer).not.toHaveBeenCalled()
    await pressAt('ritual-time-save-workedUntil', 300, 400)
    await flush()
    expect(rd.ritualAnswer.mock.calls.map((c) => (c as unknown[])[2])).toEqual(['workedUntil'])
  })

  it('niezamknięte dni: to samo dla „Zapisz” przy „Pracowałem do …”', async () => {
    const rd = {
      unclosedDays: vi.fn(async () => [{ date: DAY, presence: true, closed: false, ritual: view([work]) }] as UnclosedDay[]),
      ritualAnswer: vi.fn(async (): Promise<TimerResult> => ({ ok: true, why: null, confirm: null }))
    }
    ;(window as unknown as { rd: unknown }).rd = rd
    await render(createElement(UnclosedDays))
    const save = () => [...host!.querySelectorAll('button')].find((b) => b.textContent === 'Zapisz')!
    await pressAt(`unclosed-workedUntil-${DAY}`, 300, 400)
    await pressOn(save, 300, 400)
    expect(rd.ritualAnswer).not.toHaveBeenCalled()
    later(450)
    await pressOn(save, 300, 400, 2)
    expect(rd.ritualAnswer).not.toHaveBeenCalled()
    await pressOn(save, 300, 400)
    await flush()
    expect(rd.ritualAnswer.mock.calls.map((c) => c.slice(0, 3))).toEqual([[DAY, work.id, 'workedUntil']])
  })
})

describe('„Zaznacz odcinek” w wierszu odpoczynku: „Zapisz” może stanąć w miejscu otwieracza (T5226)', () => {
  const rest = { id: `ritual:${DAY}:rest`, kind: 'rest', from: 1080, to: 1200, marked: [], answered: false, noWork: false, afterClose: false } as unknown as RitualRow

  it('dwuklik na „Zaznacz odcinek” nie zapisuje całego odpoczynku jako „nie był odpoczynkiem” (także wolny dwuklik); klik po 400 ms – zapisuje', async () => {
    const rd = await panel([rest])
    // The editor opens at 0; the row wraps, and the second click of a double click lands on „Zapisz”, now where the opener was.
    await pressAt('ritual-rest-mark', 300, 400)
    await pressOn(saveButton, 300, 400)
    expect(rd.ritualAnswer).not.toHaveBeenCalled()
    // A slow double click: its second click at 450 – the press before it (0) was no later than the editor opened.
    later(450)
    await pressOn(saveButton, 300, 400, 2)
    expect(rd.ritualAnswer).not.toHaveBeenCalled()
    await pressOn(saveButton, 300, 400)
    await flush()
    expect(rd.ritualAnswer.mock.calls.map((c) => (c as unknown[]).slice(1, 3))).toEqual([[rest.id, 'notRest']])
  })
})
