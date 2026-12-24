// @vitest-environment jsdom
/**
 * The hint of a short night in the check-in (D571, N2): yesterday's logs (read the way the window reads every day – `dayData`)
 * with input until 01:40 past the bedtime 22:00 – on the check-in's row of the morning plan (D1108) the line „Wczoraj przy komputerze
 * do 01:40 (pora snu 22:00)” and „krótko spałem” chosen beforehand (in „pytania ▸” – „tak” at „Spałem krócej niż zwykle?”); your answer
 * wins; nothing is written before „Zatwierdź”; the hint taken once for the showing (a read of yesterday that cannot be used now or says
 * otherwise does not take it back by itself).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkinAnswersOf, shortNightNote } from '@renderer/features/today/checkinLogic'
import { nightDataKey, nightKept, nightOf, useShortNight } from '@renderer/features/today/shortNight'
import { useData } from '@renderer/store/data'
import { useDayData } from '@renderer/store/day'
import { useUi } from '@renderer/store/ui'
import type { DayData } from '@shared/api'
import { computeDay } from '@shared/engine/day'
import { checkinAnswersFor } from '@shared/engine/morningList'
import { RULES_VERSION } from '@shared/model/events'
import { rdFrom } from '@shared/model/rd'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { block, Scenario } from '../unit/engine/dsl'
import { chosen, morningCard, morningModel, stubMorning } from './morningCard'

vi.mock('@shared/engine/day', async (orig) => {
  const m = await orig<typeof import('@shared/engine/day')>()
  return { ...m, computeDay: vi.fn(m.computeDay) }
})

const MIN = 60_000

/** Yesterday's log of one computer: observed 21:00–02:00 (alive every 5 min), the gap in input and in use from `idleFrom`. */
function logOf(day: string, idleFrom: number, computer = 'pcb'): unknown[] {
  let n = 0
  const ev = (k: string, at: number, extra: Record<string, unknown> = {}) => ({ id: `${computer}-${n}`, c: computer, n: n++, t: at, l: at, v: RULES_VERSION, day, dom: 'meta', k, ...extra })
  const from = placeLogical(day, 21 * 60)
  const to = placeLogical(day, 26 * 60)
  const out: unknown[] = [ev('observe.from', from, { at: from, why: 'start' })]
  for (let t = from + 5 * MIN; t < to; t += 5 * MIN) out.push(ev('observe.alive', t, { at: t }))
  for (const kind of ['input', 'use']) out.push(ev('gap.open', idleFrom + 2 * MIN, { gap: `${computer}-${kind}`, kind, from: idleFrom, lastOutside: idleFrom }))
  out.push(ev('observe.to', to, { at: to, why: 'quit' }))
  return out
}
const dataOf = (date: string, events: unknown[], o: Partial<DayData> = {}): DayData => ({ date, dayFile: null, nextFile: null, prevFile: null, events, complete: true, unknown: false, away: false, ...o })
const INPUTS = { changes: rdFrom({}).settings, templates: [], lectures: [], series: [], routines: [] }

let root: Root | null = null
let host: HTMLElement | null = null
let days: Record<string, DayData> = {}
/** The dates the window asked `dayData` for. */
let asked: string[] = []
let stamp = 1
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
/** The check-ins „Zatwierdź” sent: the day and the answers by pools. */
let sent: unknown[][] = []
beforeEach(() => {
  days = {}
  asked = []
  sent = []
  stubMorning('2026-11-18', {
    dayData: async (d: string) => (asked.push(d), days[d] ?? dataOf(d, [])),
    checkin: async (day, answers) => (sent.push([day, answers]), { ok: true, why: null, written: ['pcw-1'] })
  })
  useData.setState({ templates: [], lectures: [], seriesPlans: [], routines: [], stamp: stamp++ })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})

/** The morning plan of `date` with its check-in to do. */
const card = (date: string) => morningCard(morningModel(new Scenario({ date, plan: [block({ id: 'a', cat: 'inne', at: '20:00', min: 30 })] }), date, '07:00', { checkinAt: null }))

/** The check-in of `date` with yesterday's log given (a fresh date per test: the window keeps the days it read). */
async function show(date: string, yesterday: DayData | null) {
  if (yesterday) days[yesterday.date] = yesterday
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(card(date)))
  await act(async () => void (await new Promise((r) => setTimeout(r, 0))))
}
/** The screen left and come back (the window keeps what it read). */
async function leaveAndBack(date: string) {
  act(() => root!.unmount())
  host!.remove()
  await show(date, null)
}
/** The window reads the days again (a change in the data folder, or the read every 30 s). */
async function reread(yesterday: DayData) {
  days[yesterday.date] = yesterday
  await act(async () => useData.setState({ stamp: stamp++ }))
  await act(async () => void (await new Promise((r) => setTimeout(r, 0))))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
/** The answer chosen on the check-in's row: `usual` – no hint, `short` – beforehand after a short night (D571), `ask` – the questions. */
const answer = () => q('checkin')!.dataset.answer
const note = () => /Wczoraj przy komputerze do \d\d:\d\d \(pora snu \d\d:\d\d\)/.exec(q('checkin')!.textContent ?? '')?.[0] ?? null
const unfold = () => act(async () => q('checkin-unfold')!.click())
const approve = async () => {
  await act(async () => q('morning-approve')!.click())
  await act(async () => void (await new Promise((r) => setTimeout(r, 0))))
}
const NOTE = 'Wczoraj przy komputerze do 01:40 (pora snu 22:00)'
const picked = () => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => q(`checkin-${i}`)!.querySelector('[aria-checked="true"]')!.textContent)
const pick = (i: number, label: string) => act(async () => [...q(`checkin-${i}`)!.querySelectorAll<HTMLElement>('[role="radio"]')].find((b) => b.textContent === label)!.click())
const lateOf = (y: string, o: Partial<DayData> = {}) => dataOf(y, logOf(y, placeLogical(y, 25 * 60 + 40)), o)
const late = (date: string) => lateOf(addDays(date, -1))
/** Yesterday quiet from 22:10 – 10 min past the default bedtime 22:00 (on a weekend before it); another computer's log (its own ids). */
const quietOf = (y: string) => dataOf(y, logOf(y, placeLogical(y, 22 * 60 + 10), 'pcq'))

describe('podpowiedź krótkiej nocy w check-inie (D571)', () => {
  it('pisanie do 01:40 (pora snu 22:00): dopisek przy „Jak się czujesz?” i „krótko spałem” zaznaczone wstępnie – nic nie zapisane', async () => {
    await show('2026-11-18', late('2026-11-18'))
    expect(asked).toContain('2026-11-17')
    expect(note()).toBe(NOTE)
    expect(answer()).toBe('short')
    expect(q('checkin-short')!.getAttribute('aria-pressed')).toBe('true')
    // The words say it before the click; nothing in the log, nothing kept as your answer.
    expect(q('morning-words')!.textContent).toContain('check-in: krótko spałem')
    expect(sent).toEqual([])
    expect(chosen('2026-11-18')).toEqual({})
    // The questions unfolded: „tak” at „Spałem krócej niż zwykle?” beforehand.
    await unfold()
    expect(picked()).toEqual(['nie', 'tak', 'nie', 'nie', 'nie', 'nie', 'nie', 'nie'])
    expect(useUi.getState().checkinAnswers).toBeNull()
  })

  it('„Zatwierdź” bez zmiany zapisuje „tak” z podpowiedzi (głowa [0, 2]) – z wiersza i z pytań tak samo', async () => {
    await show('2026-11-19', late('2026-11-19'))
    await approve()
    await leaveAndBack('2026-11-19')
    await unfold()
    await approve()
    const short = ['2026-11-19', { head: [0, 2], emotions: [0, 0], senses: [0, 0], body: [0, 0] }]
    expect(sent).toEqual([short, short])
  })

  it('Twoja odpowiedź wygrywa: „jak zwykle” zostaje „jak zwykle”; w pytaniach „nie” zostaje „nie”, a inna odpowiedź nie zdejmuje wstępnego „tak”', async () => {
    await show('2026-11-20', late('2026-11-20'))
    expect(asked).toContain('2026-11-19')
    await act(async () => q('checkin-usual')!.click())
    expect(answer()).toBe('usual')
    // The line stays: it is what the logs say, not a choice.
    expect(note()).toBe(NOTE)
    await approve()
    await unfold()
    expect(picked()[1]).toBe('tak')
    await pick(0, 'tak')
    expect(picked().slice(0, 2)).toEqual(['tak', 'tak'])
    await pick(1, 'nie')
    expect(picked().slice(0, 2)).toEqual(['tak', 'nie'])
    expect(note()).toBe(NOTE)
    await approve()
    const none = { emotions: [0, 0], senses: [0, 0], body: [0, 0] }
    expect(sent).toEqual([
      ['2026-11-20', { head: [0, 0], ...none }],
      ['2026-11-20', { head: [2, 0], ...none }]
    ])
  })

  it('odpowiedź dana wcześniej (inny ekran i powrót) – bez wstępnego „tak” i bez dopisku (r2: podpowiedź nie przychodzi do danej odpowiedzi)', async () => {
    await show('2026-11-21', late('2026-11-21'))
    await unfold()
    await pick(1, 'trochę')
    // In the same showing the line stays at your answer.
    expect(note()).toBe(NOTE)
    asked = []
    await leaveAndBack('2026-11-21')
    expect(asked).toContain('2026-11-20')
    expect(picked()[1]).toBe('trochę')
    expect(note()).toBeNull()
  })

  it('zwinięcie i rozwinięcie karty planu porannego to nie powrót: dopisek zostaje przy danej odpowiedzi', async () => {
    await show('2026-11-25', late('2026-11-25'))
    await unfold()
    await pick(1, 'trochę')
    await act(async () => q('morning-toggle')!.click())
    expect(q('checkin')).toBeNull()
    await act(async () => q('morning-toggle')!.click())
    expect(picked()[1]).toBe('trochę')
    expect(note()).toBe(NOTE)
  })

  it('komputer włączony do 02:00 bez wejścia od 22:10 (pora snu 22:00) – bez dopisku, „jak zwykle”, w pytaniach wszystko „nie” (wczoraj przeczytane)', async () => {
    await show('2026-11-22', quietOf('2026-11-21'))
    expect(asked).toContain('2026-11-21')
    expect(note()).toBeNull()
    expect(answer()).toBe('usual')
    await unfold()
    expect(picked()).toEqual(Array(8).fill('nie'))
  })

  it('wczoraj nieczytelne – bez podpowiedzi (nigdy błąd)', async () => {
    await show('2026-11-23', lateOf('2026-11-22', { unknown: true, complete: false }))
    expect(asked).toContain('2026-11-22')
    expect(note()).toBeNull()
    expect(answer()).toBe('usual')
  })
})

describe('podpowiedź przyjęta raz na pokazanie check-inu (T2525, T2526)', () => {
  it('ponowny odczyt wczoraj z `complete: false` (synchronizacja logu) – „krótko spałem” i dopisek zostają', async () => {
    await show('2026-12-01', late('2026-12-01'))
    expect(answer()).toBe('short')
    await reread(lateOf('2026-11-30', { complete: false }))
    expect(answer()).toBe('short')
    expect(note()).not.toBeNull()
  })

  it('odczyt niepełny po powrocie na ekran – podpowiedź z ostatniego pewnego odczytu', async () => {
    await show('2026-12-02', late('2026-12-02'))
    days['2026-12-01'] = lateOf('2026-12-01', { complete: false })
    await leaveAndBack('2026-12-02')
    expect(answer()).toBe('short')
    expect(note()).not.toBeNull()
  })

  it('nowy pewny odczyt bez krótkiej nocy nie zdejmuje „krótko spałem” sam z ekranu', async () => {
    await show('2026-12-03', late('2026-12-03'))
    await reread(quietOf('2026-12-02'))
    expect(answer()).toBe('short')
  })

  it('podpowiedź z późniejszego pewnego odczytu dochodzi, póki nie odpowiedziałeś', async () => {
    await show('2026-12-04', lateOf('2026-12-03', { complete: false }))
    expect(answer()).toBe('usual')
    expect(note()).toBeNull()
    await reread(lateOf('2026-12-03'))
    expect(answer()).toBe('short')
    expect(note()).not.toBeNull()
  })

  it('po Twojej odpowiedzi późniejszy pewny odczyt podpowiedzi już nie dodaje', async () => {
    await show('2026-12-05', lateOf('2026-12-04', { complete: false }))
    await unfold()
    await pick(1, 'nie')
    await reread(lateOf('2026-12-04'))
    expect(picked()[1]).toBe('nie')
    expect(note()).toBeNull()
  })

  it('powrót na ekran: podpowiedź z poprzedniego pokazania nie wraca przed odczytem, pewny odczyt bez krótkiej nocy – bez niej', async () => {
    await show('2026-12-07', late('2026-12-07'))
    expect(answer()).toBe('short')
    days['2026-12-06'] = quietOf('2026-12-06')
    await leaveAndBack('2026-12-07')
    expect(answer()).toBe('usual')
    expect(note()).toBeNull()
  })

  it('po kliknięciu „jak zwykle” też: późniejszy pewny odczyt nie zmienia Twojej odpowiedzi', async () => {
    await show('2026-12-08', lateOf('2026-12-07', { complete: false }))
    await act(async () => q('checkin-usual')!.click())
    await reread(lateOf('2026-12-07'))
    expect(answer()).toBe('usual')
    expect(note()).toBeNull()
  })

  it('odczyt co 30 s z tą samą treścią nie liczy wczoraj od nowa (T2527)', async () => {
    // The short night alone (the card counts other days beside it).
    days['2026-12-05'] = late('2026-12-06')
    const Night = () => (useShortNight('2026-12-06', true), null)
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(Night)))
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))))
    const counted = vi.mocked(computeDay).mock.calls.length
    await reread(late('2026-12-06'))
    await reread(late('2026-12-06'))
    expect(vi.mocked(computeDay).mock.calls.length).toBe(counted)
    // Another content – counted again.
    await reread(quietOf('2026-12-05'))
    expect(vi.mocked(computeDay).mock.calls.length).toBe(counted + 1)
  })
})

describe('podpowiedź idzie za świeżymi danymi, póki nie odpowiedziałeś (T2526, r2)', () => {
  /** Another screen read yesterday earlier (the window keeps that read in its memory of days). */
  async function readEarlier(y: DayData) {
    days[y.date] = y
    const h = document.createElement('div')
    document.body.append(h)
    const r = createRoot(h)
    function Other() {
      useDayData(y.date)
      return null
    }
    await act(async () => r.render(createElement(Other)))
    await act(async () => undefined)
    act(() => r.unmount())
    h.remove()
  }

  it('stary odczyt wczoraj w pamięci okna (z krótką nocą) i świeży bez niej – bez podpowiedzi: liczą się tylko odczyty zrobione dla check-inu', async () => {
    await readEarlier(lateOf('2026-12-09'))
    await show('2026-12-10', quietOf('2026-12-09'))
    expect(answer()).toBe('usual')
    expect(note()).toBeNull()
  })

  it('zmiana pobudki dziś przed Twoją odpowiedzią: pora snu w dopisku idzie za danymi (22:00 → 21:00), „krótko spałem” zostaje', async () => {
    await show('2026-12-11', late('2026-12-11'))
    expect(note()).toBe('Wczoraj przy komputerze do 01:40 (pora snu 22:00)')
    // Today's wake 05:00: yesterday's bedtime 05:00 − 8 h = 21:00.
    await reread(lateOf('2026-12-10', { nextFile: { schema: 1, date: '2026-12-11', wakeMin: 5 * 60 } }))
    expect(note()).toBe('Wczoraj przy komputerze do 01:40 (pora snu 21:00)')
    expect(answer()).toBe('short')
  })

  it('po Twojej odpowiedzi podpowiedź się nie zmienia', async () => {
    await show('2026-12-12', late('2026-12-12'))
    await unfold()
    await pick(1, 'trochę')
    await reread(lateOf('2026-12-11', { nextFile: { schema: 1, date: '2026-12-12', wakeMin: 5 * 60 } }))
    expect(note()).toBe('Wczoraj przy komputerze do 01:40 (pora snu 22:00)')
    expect(picked()[1]).toBe('trochę')
  })

  it('powrót na ekran po odpowiedzi „nie”, a w międzyczasie nowy log z krótką nocą – bez dopisku i bez „tak”', async () => {
    await show('2026-12-13', quietOf('2026-12-12'))
    await unfold()
    await pick(1, 'nie')
    await reread(lateOf('2026-12-12'))
    await leaveAndBack('2026-12-13')
    expect(picked()[1]).toBe('nie')
    expect(note()).toBeNull()
  })
})

describe('liczenie z danych dnia (`nightOf`, `nightKept`, `checkinLogic`)', () => {
  const y = '2026-11-17'
  const events = logOf(y, placeLogical(y, 25 * 60 + 40))
  const at = placeLogical(y, 33 * 60)
  it('wczoraj czytelne: ostatnie wejście 01:40, pora snu 22:00', () => {
    expect(nightOf(y, dataOf(y, events), INPUTS, at)).toEqual({ lastInput: placeLogical(y, 25 * 60 + 40), bedtime: placeLogical(y, 22 * 60) })
  })
  it('dzień nieczytelny, niepełny, inny dzień, brak danych – null', () => {
    expect(nightOf(y, null, INPUTS, at)).toBeNull()
    expect(nightOf(y, dataOf(y, events, { unknown: true }), INPUTS, at)).toBeNull()
    expect(nightOf(y, dataOf(y, events, { complete: false }), INPUTS, at)).toBeNull()
    expect(nightOf(y, dataOf(y, events, { complete: false, away: true }), INPUTS, at)).not.toBeNull()
    expect(nightOf(y, dataOf('2026-11-16', events), INPUTS, at)).toBeNull()
  })
  it('`nightKept`: odczyt nieużywalny trzyma ostatnią podpowiedź dnia; pewny bez krótkiej nocy ją zdejmuje', () => {
    const d = '2026-10-10'
    const night = nightKept(d, lateOf(d), INPUTS, at)
    expect(night).not.toBeNull()
    expect(nightKept(d, lateOf(d, { complete: false }), INPUTS, at)).toEqual(night)
    // Not read yet (a return to the screen): nothing – never the hint of an earlier showing.
    expect(nightKept(d, null, INPUTS, at)).toBeNull()
    expect(nightKept(d, lateOf(d, { complete: false }), INPUTS, at)).toEqual(night)
    // Data of another day (a read for the day before) – nothing, never this day's kept night.
    expect(nightKept(d, lateOf('2026-10-09', { complete: false }), INPUTS, at)).toBeNull()
    expect(nightKept(d, lateOf('2026-10-09'), INPUTS, at)).toBeNull()
    expect(nightKept(d, quietOf(d), INPUTS, at)).toBeNull()
    expect(nightKept(d, lateOf(d, { complete: false }), INPUTS, at)).toBeNull()
  })
  it('`nightDataKey`: ta sama treść – ten sam klucz; więcej zdarzeń albo inny plik – inny', () => {
    expect(nightDataKey(dataOf(y, events))).toBe(nightDataKey(dataOf(y, [...events])))
    expect(nightDataKey(dataOf(y, [...events, ...events.slice(0, 1)]))).not.toBe(nightDataKey(dataOf(y, events)))
    expect(nightDataKey(dataOf(y, logOf(y, placeLogical(y, 23 * 60), 'pcq')))).not.toBe(nightDataKey(dataOf(y, events)))
    expect(nightDataKey(dataOf(y, events, { nextFile: { wakeMin: 420 } }))).not.toBe(nightDataKey(dataOf(y, events)))
    expect(nightDataKey(dataOf(y, events, { complete: false }))).not.toBe(nightDataKey(dataOf(y, events)))
  })
  it('dopisek: godziny zegara (sekundy ucięte)', () => {
    expect(shortNightNote({ lastInput: placeLogical(y, 25 * 60 + 40) + 37_000, bedtime: placeLogical(y, 23 * 60) })).toBe('Wczoraj przy komputerze do 01:40 (pora snu 23:00)')
  })
  it('odpowiedzi: Twoje wygrywają, brak odpowiedzi – wstępne', () => {
    const own = checkinAnswersOf(null, y)
    expect(own).toEqual(Array(8).fill(null))
    expect(checkinAnswersFor('ask', true, own)).toEqual([0, 2, 0, 0, 0, 0, 0, 0])
    expect(checkinAnswersFor('ask', true, [1, 0, null, null, null, null, null, null])).toEqual([1, 0, 0, 0, 0, 0, 0, 0])
    // „jak zwykle” and „krótko spałem” do not read the questions.
    expect(checkinAnswersFor('usual', true, [1, 0, null, null, null, null, null, null])).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
    expect(checkinAnswersOf({ date: '2026-11-16', answers: [2, 2, 2, 2, 2, 2, 2, 2] }, y)).toEqual(Array(8).fill(null))
  })
})
