// @vitest-environment jsdom
/**
 * D641 in the drawing: today the blocks of the plan not begun before now count as if they ran by the plan – the lanes of „Dziś” (`dayAxis`, the
 * bars fainter with a dashed edge, the hover „ · zakładane”, the numbers at „teraz” fainter on an assumed part), the strip of a column
 * (`data-supposed`), the legends, the hint and the ring of a cause. D642: such a block's tile stands at its plan's place, where the energy counts it.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import type { EnergyTrack } from '@shared/engine/energyTrack'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { rdFrom } from '@shared/model/rd'
import type { PlanBlock } from '@shared/model/plan'
import type { Answer } from '@shared/model/events'
import type { Pool } from '@shared/model/categories'
import { dayAxis } from '@renderer/features/plan/dayItems'
import { Timeline } from '@renderer/features/plan/Timeline'
import { parallelChange, parallelHint } from '@renderer/features/today/dayPush'
import { restLeftIn } from '@renderer/features/week/weekSelect'
import { dragGoing } from '@renderer/features/plan/groupDrag'
import { groupBands } from '@renderer/features/week/DayGrid'
import { DECOMPRESS_HINT } from '@shared/engine/decompress'
import { EnergyLanes, EnergyLegend } from '@renderer/features/plan/EnergyLanes'
import { ASSUMED_NOW_OPACITY, hoverText, STRIP_OPACITY, SUPPOSED_FACTOR, SUPPOSED_LEGEND, supposedAt, supposedRuns } from '@renderer/features/plan/energyDraw'
import { reserveCauseText } from '@renderer/features/plan/ReserveCauseHint'
import { DayGrid } from '@renderer/features/week/DayGrid'
import { EnergyStrip, EnergyStripLegend } from '@renderer/features/week/EnergyStrip'
import { WEEK_PPM } from '@renderer/features/week/weekLayout'
import { freeHourStart } from '@renderer/features/week/weekNew'
import { weekOnto } from '@renderer/features/week/weekViews'
import { horizonDay } from '@shared/engine/week'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { useUi } from '@renderer/store/ui'
import { block, hourlyToWhole, lm, Scenario } from '../unit/engine/dsl'

const TODAY = '2026-11-25'
const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const costs = (head: number, emotions: number, senses: number, body: number) => ({ head, emotions, senses, body })
// D695: the costs of the whole block that spend as these an hour did (`hourlyToWhole`: a 15 · 0 · 15 · 15, b 30 · 75 · 0 · −30) – the same curve.
const A: PlanBlock = hourlyToWhole({ ...block({ id: 'a', cat: 'inne', at: '06:30', min: 60, origin: 'user' }), costs: costs(5, 0, 5, 5) })
const B: PlanBlock = hourlyToWhole({ ...block({ id: 'b', cat: 'inne', at: '07:30', min: 60, origin: 'user' }), costs: costs(10, 25, 0, -10) })
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
const sc = (plan: PlanBlock[] = [A, B, LATER]) => new Scenario({ date: TODAY, plan, wake: '06:30', settings: { transitionBufferMin: 0 } })
const names = { rd: rdFrom({}), settings: undefined, routines: [], requests: [] } as unknown as Parameters<typeof dayAxis>[1]

/** The axis as „Dziś” has it at `now` (the day `date`, the window's day `today`), with the day's energy as `countDay` counts it. */
function axisAt(s: Scenario, now: string, today: string | null = TODAY, date = TODAY) {
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  const model = { date, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel
  return { axis: dayAxis(model, { ...names, settings: s.settings }, s.at(now), today), model }
}
const at = (t: EnergyTrack, min: number) => t.samples.find((x) => x.at === min)!

describe('oś „Dziś” (dayAxis) – minione niezaczęte bloki planu według planu (D641, D642)', () => {
  it('dziś po check-inie: pasy liczą a i b według planu (głowa o 07:50 – 75), zakres zakładanego 06:30–07:50; energia dnia bez zmian', () => {
    const { axis, model } = axisAt(sc().checkin('06:30', FULL), '07:50')
    expect(axis.energy!.supposed).toEqual([{ from: lm('06:30'), to: lm('07:50') }])
    expect(at(axis.energy!, lm('07:50')).head).toBe(75)
    expect(axis.energy!.assumed).toBeUndefined()
    // The day's energy (the leader, the game, the warnings) is counted as before.
    expect(model.energy.now!.head).toBe(100)
    expect(model.energy.supposed).toBeUndefined()
    // The same day shown as a day gone by: as its history, nothing assumed.
    const past = axisAt(sc().checkin('06:30', FULL), '07:50', '2026-11-26').axis
    expect(past.energy!.supposed).toBeUndefined()
    expect(at(past.energy!, lm('07:50')).head).toBe(100)
  })
  it('dziś przed check-inem: od przyjętego check-inu i z zakładanymi blokami planu', () => {
    const { axis } = axisAt(sc(), '07:50')
    expect(axis.energy!.assumed).toBe(true)
    expect(axis.energy!.supposed).toEqual([{ from: lm('06:30'), to: lm('07:50') }])
    expect(at(axis.energy!, lm('07:50')).head).toBe(75)
  })
  it('D642: kafelek elastycznego minionego niezaczętego stoi na miejscu planu (jak go liczy energia); zaczęty – gdzie biegł; przyszły – jak dotąd', () => {
    const F: PlanBlock = { ...block({ id: 'f', cat: 'inne', at: '09:00', min: 30, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const s = sc([A, B, F, LATER]).checkin('06:30', FULL)
    const { axis, model } = axisAt(s, '07:50')
    const tile = (id: string) => axis.items.find((i) => i.id === id)!
    expect(tile('a')).toMatchObject({ startMin: lm('06:30'), endMin: lm('07:30') })
    expect(tile('b')).toMatchObject({ startMin: lm('07:30'), endMin: lm('08:30') })
    // What it may do stays as where the forecast puts it (at now): dragged, its cost changed, not dimmed.
    expect(tile('a')).toMatchObject({ movable: true, dim: false })
    expect(tile('a').cost!.edit).toBe(true)
    // f – its hour to come – where the forecast puts it, as before.
    const fc = model.state.forecast.find((p) => p.block.id === 'f')!
    expect(tile('f').startMin).toBe(240 + fc.from)
    // Begun at 07:40: where it ran.
    expect(axisAt(sc([A, B, F, LATER]).checkin('06:30', FULL).start('b', '07:40'), '07:50').axis.items.find((i) => i.id === 'b')!.startMin).toBe(lm('07:40'))
    // A day to come seen today at 07:50: its plan, nothing assumed.
    const fut = new Scenario({ date: '2026-11-26', plan: [A, B, F, LATER], wake: '06:30', settings: { transitionBufferMin: 0 } })
    const ctx = fut.contextAt(s.at('07:50'))
    const state = computeDay(ctx)
    const next = dayAxis({ date: '2026-11-26', ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel, { ...names, settings: s.settings }, s.at('07:50'), TODAY)
    expect(next.items.find((i) => i.id === 'a')!.startMin).toBe(lm('06:30'))
    expect(next.energy!.supposed).toBeUndefined()
  })
  it('przyczyna zejścia w zakładanym odcinku: obwódka na kafelku bloku na miejscu planu, podpowiedź „ · zakładane”', () => {
    const heavy: PlanBlock = hourlyToWhole({ ...block({ id: 'h', cat: 'inne', at: '06:30', min: 60, origin: 'user' }), costs: costs(30, 0, 0, 0) })
    // D690: the descent (about 07:27) after now – a block assumed by its plan through now has the ring.
    const { axis } = axisAt(sc([heavy, LATER]).checkin('06:30', FULL), '07:00')
    const tile = axis.items.find((i) => i.id === 'h')!
    expect(tile.startMin).toBe(lm('06:30'))
    expect(tile.reserve!.drops[0]).toMatchObject({ pool: 'head', supposed: true })
    expect(tile.reserve!.drops[0]!.runs).toBeUndefined()
    expect(reserveCauseText(tile.reserve!)).toBe('Tu głowa schodzi do rezerwy (100 → 10) · zakładane')
  })
  it('D690: zejście, które już minęło (w minionym stałym zakładanym bloku), nie daje obwódki – ani temu blokowi, ani późniejszemu', () => {
    const F: PlanBlock = hourlyToWhole({ ...block({ id: 'f', cat: 'inne', at: '06:30', min: 60, fixed: true, origin: 'user' }), costs: costs(30, 0, 0, 0) })
    const H: PlanBlock = hourlyToWhole({ ...block({ id: 'h', cat: 'inne', at: '15:00', min: 120, fixed: true, origin: 'user' }), costs: costs(30, 0, 0, 0) })
    const { axis } = axisAt(sc([F, H, LATER]).checkin('06:30', FULL), '09:00')
    expect(axis.items.find((i) => i.id === 'f')!.dim).toBe(true)
    expect(axis.items.find((i) => i.id === 'f')!.reserve).toBeUndefined()
    expect(axis.items.find((i) => i.id === 'h')!.reserve).toBeUndefined()
  })
  it('zmiana kosztu minionego niezaczętego bloku zmienia krzywę przed „teraz”', () => {
    const cheap = axisAt(sc().checkin('06:30', FULL), '07:50').axis.energy!
    const dear = axisAt(sc([hourlyToWhole({ ...A, costs: costs(20, 0, 5, 5) }), B, LATER]).checkin('06:30', FULL), '07:50').axis.energy!
    expect(at(cheap, lm('07:30')).head).toBe(85)
    expect(at(dear, lm('07:30')).head).toBe(40)
  })
})

describe('rysunek zakładanego (D641)', () => {
  it('podpowiedź najechania w zakresie ma dopisek „ · zakładane”; zakresy – po pierwszej minucie, do ostatniej, każdy osobno', () => {
    const v = { head: 75, emotions: 75, senses: 85, body: 95 }
    expect(hoverText(lm('07:50'), v, true)).toBe('07:50 · głowa 75 · emocje 75 · bodźce 85 · ciało 95 · zakładane')
    expect(hoverText(lm('07:50'), v)).toBe('07:50 · głowa 75 · emocje 75 · bodźce 85 · ciało 95')
    const t = { supposed: [{ from: lm('08:00'), to: lm('09:00') }, { from: lm('10:00'), to: lm('11:00') }] }
    expect(['08:00', '08:01', '09:00', '09:30', '10:30', '11:00', '11:01'].map((m) => supposedAt(t, lm(m)))).toEqual([false, true, true, false, true, true, false])
    expect(supposedAt({}, 400)).toBe(false)
  })
  it('odcinki paska cięte na granicach każdego zakresu, w środku `supposed`', () => {
    const runs = [{ from: 360, to: 420, pool: 'head' as const, state: 'ok' as const }, { from: 420, to: 500, pool: 'head' as const, state: 'watch' as const }]
    expect(supposedRuns(runs, [{ from: 370, to: 380 }, { from: 390, to: 470 }]).map((r) => [r.from, r.to, r.supposed === true])).toEqual([
      [360, 370, false],
      [370, 380, true],
      [380, 390, false],
      [390, 420, true],
      [420, 470, true],
      [470, 500, false]
    ])
    expect(supposedRuns(runs, undefined)).toEqual(runs)
  })
  it('słowa przyczyny: zakładany blok na swoim kafelku – „ · zakładane”, gdzie indziej – z godzinami planu', () => {
    expect(reserveCauseText({ drops: [{ pool: 'head', from: 28, to: 19, supposed: true }] })).toBe('Tu głowa schodzi do rezerwy (28 → 19) · zakładane')
    expect(reserveCauseText({ drops: [{ pool: 'senses', from: 30, to: 10, supposed: true, runs: { startMin: lm('06:30'), endMin: lm('07:30'), forecast: false } }] })).toBe('Tu bodźce schodzą do rezerwy (30 → 10) · zakładane 06:30–07:30')
  })
})

let root: Root | null = null
let host: HTMLElement | null = null
let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  removeEscape = installEscape()
})
afterAll(() => removeEscape?.())
beforeEach(() => {
  useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
  useUi.setState({ page: 'week', day: null, toasts: [] })
  Element.prototype.scrollIntoView = () => undefined
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  vi.restoreAllMocks()
  useData.setState({ view: null })
})
async function render(el: ReturnType<typeof createElement>): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
}
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const sample = (at: number, head: number, emotions: number, senses: number, body = 100) => ({ at, head, emotions, senses, body })
/** 06:00–07:00 at 1 px a minute; the parts from 06:05 to 06:08 and from 06:10 to 06:40 assumed. */
const track: EnergyTrack = {
  samples: [sample(360, 100, 90, 80), sample(370, 95, 90, 80), sample(390, 80, 85, 70), sample(420, 70, 80, 60)],
  reserve: 15,
  supposed: [
    { from: 365, to: 368 },
    { from: 370, to: 400 }
  ]
}
const clipRects = (el: Element) => [...host!.querySelector(el.getAttribute('clip-path')!.replace(/^url\((.*)\)$/, '$1'))!.querySelectorAll('rect')].map((r) => [r.getAttribute('y'), r.getAttribute('height')])

describe('pasy „Dziś” z zakładanymi odcinkami (D641)', () => {
  const lanes = (t: EnergyTrack, nowAt = 400) => render(createElement(EnergyLanes, { track: t, lo: 360, ppm: 1, height: 60, nowAt, nowColor: '#EEE3D6' }))

  it('zakresy zakładanego jaśniejsze z przerywaną krawędzią każdej puli; zwykłe słupki stoją między nimi', async () => {
    await lanes(track)
    const g = q('energy-supposed')!
    expect(clipRects(g)).toEqual([
      ['5', '3'],
      ['10', '30']
    ])
    for (const p of ['head', 'emotions', 'senses', 'body']) {
      const edge = q(`energy-supposed-edge-${p}`)!
      expect(edge.getAttribute('stroke-dasharray')).toBe('3 2')
      expect(edge.getAttribute('fill')).toBe('none')
    }
    const fills = [...g.querySelectorAll('path[fill]:not([fill="none"])')].map((x) => Number(x.getAttribute('opacity')))
    expect(Math.max(...fills)).toBeCloseTo(0.85 * SUPPOSED_FACTOR, 9)
    // The plain bars: above 06:05, between 06:08 and 06:10, from 06:40.
    expect(clipRects(q('energy-bar-head')!.parentElement!)).toEqual([
      ['0', '5'],
      ['8', '2'],
      ['40', '20']
    ])
    expect(q('energy-track')!.querySelector('svg')!.getAttribute('aria-label')).toContain('zakładane 06:05–06:08, 06:10–06:40')
    // Without an assumed part – no layer, the plain bars not clipped.
    const { supposed: _s, ...facts } = track
    await act(async () => root!.render(createElement(EnergyLanes, { track: facts, lo: 360, ppm: 1, height: 60, nowAt: 400, nowColor: '#EEE3D6' })))
    expect(q('energy-supposed')).toBeNull()
    expect(q('energy-bar-head')!.parentElement!.getAttribute('clip-path')).toBeNull()
  })
  it('liczby przy „teraz” w zakładanym odcinku przygaszone jak przy przyjętym check-inie, z „zakładane”; poza nim – zwykłe', async () => {
    await lanes(track, 400)
    expect(q('energy-now')!.style.opacity).toBe(String(ASSUMED_NOW_OPACITY))
    expect(q('energy-now-head')!.getAttribute('aria-label')).toMatch(/^głowa \d+ – zakładane$/)
    act(() => root?.unmount())
    host?.remove()
    await lanes(track, 410)
    expect(q('energy-now')!.style.opacity).toBe('')
    expect(q('energy-now-head')!.getAttribute('aria-label')).toMatch(/^głowa \d+$/)
  })
  it('najechanie w zakresie – „ · zakładane”, poza nim – bez dopisku', async () => {
    await lanes(track)
    vi.spyOn(q('energy-track')!, 'getBoundingClientRect').mockReturnValue({ top: 100, left: 0, width: 63, height: 60 } as DOMRect)
    act(() => void q('energy-track')!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 10, clientY: 130 })))
    expect(q('energy-hover')!.textContent).toBe('06:30 · głowa 80 · emocje 85 · bodźce 70 · ciało 100 · zakładane')
    act(() => void q('energy-track')!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 10, clientY: 159 })))
    expect(q('energy-hover')!.textContent).toBe('07:00 · głowa 70 · emocje 80 · bodźce 60 · ciało 100')
  })
  it('legenda pasów i paska kolumny mówi, co znaczy przerywane', async () => {
    await render(createElement('div', null, createElement(EnergyLegend, { reserve: 15 }), createElement(EnergyStripLegend)))
    expect(SUPPOSED_LEGEND).toBe('przerywane – zakładane (blok planu niezaczęty)')
    expect(q('energy-legend-supposed')!.textContent).toBe(SUPPOSED_LEGEND)
    expect(q('week-energy-legend-supposed')!.textContent).toBe(SUPPOSED_LEGEND)
  })
})

describe('pasek kolumny z zakładanym odcinkiem (D641)', () => {
  it('odcinek w zakresie `data-supposed`, jaśniejszy, kreski nie ciemniejsze od zwykłego; aria-label i najechanie – „zakładane”', async () => {
    await render(createElement(EnergyStrip, { date: TODAY, track, lo: 360, ppm: 1, height: 60 }))
    const svg = q(`week-energy-${TODAY}`)!
    const rects = [...svg.querySelectorAll('rect')]
    const marked = rects.filter((r) => r.getAttribute('data-supposed') === 'true')
    expect(marked.map((r) => [r.getAttribute('data-from'), r.getAttribute('data-to')])).toEqual([
      ['365', '368'],
      ['370', '400']
    ])
    expect(rects.filter((r) => r.getAttribute('data-supposed') == null).length).toBeGreaterThan(0)
    expect(Number(marked[0]!.getAttribute('opacity'))).toBeCloseTo(STRIP_OPACITY.ok * SUPPOSED_FACTOR, 9)
    const dash = svg.querySelector('[data-testid="week-energy-supposed-dash"]')!
    expect(dash.getAttribute('stroke-dasharray')).toBe('3 2')
    // The dashes over the fainter run never make it darker than a run of the log.
    const a = Number(dash.getAttribute('opacity'))
    const r = Number(marked[0]!.getAttribute('opacity'))
    expect(a).toBeCloseTo(STRIP_OPACITY.ok * SUPPOSED_FACTOR, 9)
    expect(1 - (1 - a) * (1 - r)).toBeLessThan(STRIP_OPACITY.ok)
    expect(svg.getAttribute('aria-label')).toContain('zakładane 06:05–06:08, 06:10–06:40')
    const hit = q(`week-energy-hit-${TODAY}`)!
    vi.spyOn(hit, 'getBoundingClientRect').mockReturnValue({ top: 100, left: 0, right: 6, bottom: 160, width: 6, height: 60 } as DOMRect)
    act(() => void hit.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 2, clientY: 130 })))
    expect(q(`week-energy-hover-${TODAY}`)!.textContent).toBe('06:30 · głowa 80 · emocje 85 · bodźce 70 · ciało 100 · zakładane')
  })

  it('kolumna dziś: miniony blok, który krzywa zakłada, jest przyczyną zejścia (obwódka), choć „missed”', async () => {
    const h = (hh: number, mm = 0) => hh * 60 + mm
    const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
    const hb = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, ...o })
    const samples = [h(6), h(6, 30), h(7), h(7, 30), h(8), h(9)].map((t, k) => ({ at: t, head: [100, 100, 60, 10, 10, 10][k]!, emotions: 90, senses: 90, body: 90 }))
    const energy: EnergyTrack = { samples, reserve: 15, runs: [{ id: 'f', startMin: h(6, 30), endMin: h(7, 30), background: false, forecast: false, supposed: true, planStartMin: h(6, 30), planEndMin: h(7, 30) }] }
    const day: HorizonDay = {
      date: TODAY,
      when: 'today',
      read: 'full',
      dayType: null,
      templateId: null,
      frozen: false,
      blocks: [hb('f', h(6, 30), h(7, 30), { state: 'missed', fixed: true })],
      wakeMin: null,
      bedtimeMin: null,
      boundary: null,
      extensionMin: 0,
      regen: null,
      studyMin: 0,
      sessions: { clean: 0, extended: 0, outsidePlan: 0 },
      energy,
      budget: null
    }
    await render(createElement(DayGrid, { days: [day], from: 360, to: 1320, ppm: WEEK_PPM, mode: 'week', openCard: null, onCardOpened: () => undefined }))
    expect(q(`week-block-${TODAY}-f`)!.getAttribute('data-reserve-cause')).toBe('head')
  })
})

describe('D642 po przeglądzie 2 – logika kolumny dziś czyta miejsce z prognozy', () => {
  const LATER2 = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
  const ctxAt = (s: Scenario, now: string) => {
    const ctx = s.contextAt(s.at(now))
    return { ctx, state: computeDay(ctx) }
  }
  it('Ctrl+N w kolumnie dziś: wolna godzina z miejsca prognozy (x 10:00–11:00 niezaczęty, teraz 10:30 – 11:30)', () => {
    const x: PlanBlock = { ...block({ id: 'x', cat: 'inne', at: '10:00', min: 60, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const { ctx } = ctxAt(sc([x, LATER2]).checkin('06:30', FULL), '10:30')
    const blocks = horizonDay(ctx, 'today', null, { assumePlan: true }).blocks
    expect(blocks.find((t) => t.id === 'x')).toMatchObject({ startMin: lm('10:00'), forecastAt: { startMin: lm('10:30'), endMin: lm('11:30') } })
    expect(freeHourStart(blocks, { isToday: true, nowMin: lm('10:30'), wakeMin: lm('06:30') })).toBe(lm('11:30'))
  })

  it('upuszczenie na pełną grupę w kolumnie dziś: blok za końcem grupy z prognozy (12:00), nie z miejsca planu (10:00)', () => {
    const g = ['g1', 'g2', 'g3'].map((id, k): PlanBlock => ({ ...block({ id, cat: 'inne', at: '09:00', min: 60, origin: 'user' }), costs: costs(0, 0, 0, 0), ...(k ? { alongside: 'g1' } : {}) }))
    const d: PlanBlock = { ...block({ id: 'd', cat: 'inne', at: '15:00', min: 30, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const { ctx } = ctxAt(sc([...g, d, LATER2]).checkin('06:30', FULL), '11:00')
    const blocks = horizonDay(ctx, 'today', null, { assumePlan: true }).blocks
    expect(blocks.find((t) => t.id === 'g1')!.startMin).toBe(lm('09:00'))
    expect(weekOnto(blocks, 'd', 'g2', 3, () => 'G')).toMatchObject({ startMin: lm('12:00'), same: false })
  })

})

describe('D642, D644 po przeglądzie 2 – „Dziś”: miejsce z prognozy dla logiki, ramka „zakładany”, moduł wyłączony', () => {
  it('kafelek przesunięty niesie miejsce z prognozy: „Koniec ok.” bloku po bloku (a 9–10, b po a 30 min, teraz 10:30 – 12:00)', () => {
    const a: PlanBlock = { ...block({ id: 'a', cat: 'inne', at: '09:00', min: 60, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const b: PlanBlock = { ...block({ id: 'b', cat: 'inne', after: 'a', min: 30, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const { axis } = axisAt(sc([a, b, LATER]).checkin('06:30', FULL), '10:30')
    const tile = axis.items.find((i) => i.id === 'b')!
    expect(tile).toMatchObject({ startMin: lm('10:00'), supposed: true, forecastAt: { startMin: lm('11:30'), endMin: lm('12:00') } })
  })
  it('upuszczenie na pełną grupę (D492) w „Dziś”: koniec grupy z prognozy – 12:00, nie 10:00', () => {
    const g = ['g1', 'g2', 'g3'].map((id, k): PlanBlock => ({ ...block({ id, cat: 'inne', at: '09:00', min: 60, origin: 'user' }), costs: costs(0, 0, 0, 0), ...(k ? { alongside: 'g1' } : {}) }))
    const d: PlanBlock = { ...block({ id: 'd', cat: 'inne', at: '15:00', min: 30, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const { axis, model } = axisAt(sc([...g, d, LATER]).checkin('06:30', FULL), '11:00')
    const endOf = (x: string) => {
      const i = axis.items.find((y) => y.id === x)
      return i ? (i.forecastAt ?? i).endMin : null
    }
    const c = parallelChange(model, 'd', 'g2', 3, endOf, () => 'G', false)
    expect(c !== 'same' && c?.block.startMin).toBe(lm('12:00'))
  })
  it('moduł energii wyłączony: kafelki minionych niezaczętych zostają z prognozy, bez „zakładany”', () => {
    const s = sc().checkin('06:30', FULL)
    const c2 = s.contextAt(s.at('07:50'))
    const state = computeDay(c2)
    const model = { date: TODAY, ctx: c2, state, energy: computeEnergy(c2, state, { moduleOn: false }) } as unknown as DayModel
    const axis = dayAxis(model, { ...names, settings: s.settings }, s.at('07:50'), TODAY)
    expect(axis.items.find((i) => i.id === 'a')).toMatchObject({ startMin: lm('07:50') })
    expect(axis.items.find((i) => i.id === 'a')!.supposed).toBeUndefined()
    expect(axis.energy).toBeNull()
  })
  it('D644: „Dziś” – minione niezaczęte (elastyczny i stały) z ramką „zakładany”, nie przygaszone; logika dalej widzi „minięty”', async () => {
    const F: PlanBlock = { ...block({ id: 'f', cat: 'inne', at: '06:00', min: 30, fixed: true, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const { axis } = axisAt(sc([F, A, B, LATER]).checkin('06:00', FULL), '07:50')
    const f = axis.items.find((i) => i.id === 'f')!
    expect(f).toMatchObject({ supposed: true, dim: true })
    expect(axis.items.find((i) => i.id === 'a')).toMatchObject({ supposed: true, dim: false })
    await render(createElement(Timeline, { items: axis.items, markers: [], selected: null, onSelect: () => undefined, from: 360, to: 600 }))
    for (const id of ['f', 'a', 'b']) {
      const tile = q(`block-${id}`)!
      expect(tile.dataset.supposed).toBe('true')
      expect(tile.dataset.dim).toBeUndefined()
      expect(tile.style.borderTop).toContain('dashed')
      expect(tile.getAttribute('title')).toContain('zakładany')
      expect(tile.getAttribute('aria-description')).toBe('zakładany (blok planu niezaczęty)')
    }
    expect(q('block-later')!.dataset.supposed).toBeUndefined()
  })
  it('D644: kolumna dziś – kafelek zakładany (także „missed”) z ramką, nie przygaszony; zwykły minięty – przygaszony', async () => {
    const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
    const hb = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, ...o })
    const day: HorizonDay = {
      date: TODAY,
      when: 'today',
      read: 'full',
      dayType: null,
      templateId: null,
      frozen: false,
      blocks: [hb('s', 390, 450, { state: 'missed', supposed: true }), hb('m', 480, 510, { state: 'missed' })],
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
    await render(createElement(DayGrid, { days: [day], from: 360, to: 1320, ppm: WEEK_PPM, mode: 'week', openCard: null, onCardOpened: () => undefined }))
    const s = q(`week-block-${TODAY}-s`)!
    const m = q(`week-block-${TODAY}-m`)!
    expect(s.dataset.supposed).toBe('true')
    expect(s.style.borderTop).toContain('dashed')
    expect(s.getAttribute('title')).toContain('zakładany')
    expect(s.style.background).not.toBe(m.style.background)
    expect(m.dataset.supposed).toBeUndefined()
    expect(m.style.borderTop).toBe('')
  })
})

describe('D642 po przeglądzie 3 – upuszczenie, reszta dnia, bufor, D646, pasma grupy w kolumnie', () => {
  it('upuszczenie na zakładaną grupę (D492 „join”) w „Dziś”: podpowiedź i miejsce trzymane tam, gdzie blok stanie – na miejscu planu grupy (09:00)', () => {
    const g = ['g1', 'g2'].map((id, k): PlanBlock => ({ ...block({ id, cat: 'inne', at: '09:00', min: 60, origin: 'user' }), costs: costs(0, 0, 0, 0), ...(k ? { alongside: 'g1' } : {}) }))
    const d: PlanBlock = { ...block({ id: 'd', cat: 'inne', at: '15:00', min: 30, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const { axis, model } = axisAt(sc([...g, d, LATER]).checkin('06:30', FULL), '11:00')
    expect(axis.items.find((i) => i.id === 'g1')).toMatchObject({ startMin: lm('09:00'), supposed: true })
    const c = parallelChange(model, 'd', 'g2', 3, () => null, () => 'G', false)
    expect(c !== 'same' && c?.kind).toBe('join')
    const hint = parallelHint(model, c, { startMin: lm('15:00'), endMin: lm('15:30') }, 'forecast')!
    expect(hint.span).toEqual({ startMin: lm('09:00'), endMin: lm('09:30') })
  })
  it('„Przesuń resztę dnia o…” w kolumnie: reszta od zaznaczonego tam, gdzie go stawia prognoza (jak liczy silnik), nie od miejsca planu', () => {
    const tile = (id: string, startMin: number, endMin: number, o: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, endMin, state: 'planned' as const, named: { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }, ...o })
    const blocks = [tile('s', lm('08:00'), lm('09:00'), { supposed: true, forecastAt: { startMin: lm('10:00'), endMin: lm('11:00') } }), tile('p', lm('09:30'), lm('10:00'), { pushable: true })]
    expect(restLeftIn({ blocks }, ['s'])).toBe(false)
    expect(restLeftIn({ blocks: [...blocks, tile('q', lm('12:00'), lm('12:30'), { pushable: true })] }, ['s'])).toBe(true)
  })
  it('zakładany bufor dekompresji: podpowiedź bufora z dopiskiem „zakładany”', async () => {
    const item = { id: 'dk', startMin: lm('07:00'), endMin: lm('07:15'), title: 'Dekompresja', marks: [], color: '#6FA89A', categoryId: 'inne', background: false, decompress: true, supposed: true as const }
    await render(createElement(Timeline, { items: [item], markers: [], selected: null, onSelect: () => undefined, from: 360, to: 600 }))
    expect(q('block-dk')!.getAttribute('title')).toBe(`${DECOMPRESS_HINT} · zakładany (blok planu niezaczęty)`)
  })
  it('D646: stały miniony bez startu – ramka, nieprzygaszony; zaczęty i skończony albo „odbył się” – przygaszony, bez ramki', async () => {
    const fixed = (id: string, at: string): PlanBlock => ({ ...block({ id, cat: 'inne', at, min: 30, fixed: true, origin: 'user' }), costs: costs(0, 0, 0, 0) })
    const s = sc([fixed('f', '07:00'), fixed('r', '07:30'), fixed('o', '08:00'), LATER]).checkin('06:30', FULL).ran('r', '07:30', '08:00')
    s.raw({ k: 'block.start', block: 'o', at: s.at('08:00'), bg: false, planned: { categoryId: 'inne', variantId: null, durationMin: 30, fixed: true, costs: costs(0, 0, 0, 0) }, confirmUntil: null, how: 'plan' }, '09:00')
    s.raw({ k: 'block.end', block: 'o', at: s.at('08:30'), done: true, rule: null }, '09:00')
    const { axis } = axisAt(s, '10:00')
    await render(createElement(Timeline, { items: axis.items, markers: [], selected: null, onSelect: () => undefined, from: 360, to: 660 }))
    expect(q('block-f')!.dataset.supposed).toBe('true')
    expect(q('block-f')!.dataset.dim).toBeUndefined()
    for (const id of ['r', 'o']) {
      expect(q(`block-${id}`)!.dataset.supposed).toBeUndefined()
      expect(q(`block-${id}`)!.dataset.dim).toBe('on')
      expect(q(`block-${id}`)!.style.borderTop).toBe('')
    }
  })
  it('kolumna dziś – przeciągnięcie zaznaczenia o 30 min: pasmo zakładanego s od miejsca kafelka (08:00 → 08:30)', () => {
    const S: PlanBlock = { ...block({ id: 's', cat: 'inne', at: '08:00', min: 60, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const T: PlanBlock = { ...block({ id: 't', cat: 'inne', at: '13:00', min: 30, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const s = sc([S, T, LATER]).checkin('06:30', FULL)
    const ctx = s.contextAt(s.at('10:00'))
    const state = computeDay(ctx)
    const model = { ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) }
    const column = horizonDay(ctx, 'today', null, { assumePlan: true })
    const tile = (id: string) => column.blocks.find((b) => b.id === id)!
    expect(tile('s')).toMatchObject({ startMin: lm('08:00'), supposed: true })
    const keys = [{ date: TODAY, id: 's' }, { date: TODAY, id: 't' }]
    const { places } = dragGoing(new Map([[TODAY, model]]), keys, { days: 0, minutes: 30 }, TODAY)
    const members = keys.map((k) => ({ key: `${k.date}|${k.id}`, date: k.date, block: tile(k.id) }))
    const bands = groupBands([column], members, `${TODAY}|t`, places, 30)
    expect(bands.map((b) => [b.key, b.startMin])).toEqual([[`${TODAY}|s`, lm('08:30')]])
  })
})

describe('D647 – „Dziś”: rutyna w tle przed check-inem', () => {
  it('pobudka 06:30, rutyna w tle 06:35–07:30 (5·0·5·5 za cały blok), teraz 07:35: pas głowy 95 (nie 100), kafelek na miejscu planu z ramką „zakładany”', () => {
    const r: PlanBlock = { ...block({ id: 'r', cat: 'rutyny', at: '06:35', min: 55, origin: 'user' }), costs: costs(5, 0, 5, 5) }
    const s = new Scenario({ date: TODAY, plan: [r, LATER], wake: '06:30', settings: { transitionBufferMin: 0, categories: { rutyny: { startsInBackground: true } } } })
    const { axis } = axisAt(s, '07:35')
    expect(axis.energy!.assumed).toBe(true)
    expect(at(axis.energy!, lm('07:30')).head).toBe(95)
    // D665: up to now as after „Potwierdź minione wg planu”; free time after it costs nothing (D696 p. 5 – no „gra” any more).
    expect(axis.energy!.samples.filter((x) => x.at > lm('07:30') && x.at <= lm('07:40')).every((x) => x.head === 95)).toBe(true)
    expect(axis.items.find((i) => i.id === 'r')).toMatchObject({ startMin: lm('06:35'), endMin: lm('07:30'), supposed: true, background: true })
  })
})
