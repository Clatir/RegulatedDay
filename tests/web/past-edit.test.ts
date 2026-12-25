// @vitest-environment jsdom
/**
 * D1114 w oknie: oś dnia niesie krawędzie minionych bloków i luki (szablony i kreator – nie), odpowiedzi luki z historii, powody pod polami „Zaczął się ·
 * Skończył się”, a na telefonie pierwsze dotknięcie zaznacza blok (uchwyty), drugie – także szybkie, na nazwie – otwiera.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { PAST_TEXT, type PastEdges } from '@shared/engine/pastFix'
import { planBlock } from '@shared/model/plan'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { rdFrom } from '@shared/model/rd'
import { CompactContext } from '@renderer/components/compact'
import { dayAxis } from '@renderer/features/plan/dayItems'
import { addedChange, asItRan, gapChoices, pastNotes, pastRefusal } from '@renderer/features/plan/pastEdit'
import { Timeline, type TimelineItem, type TimelinePast } from '@renderer/features/plan/Timeline'
import type { DayModel } from '@renderer/store/day'
import { block, lm, Scenario } from '../unit/engine/dsl'

const DATE = '2026-10-21'
const rd = rdFrom({})
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const edges = (o: Partial<PastEdges> = {}): PastEdges => ({
  startMin: 540,
  endMin: 630,
  start: true,
  ran: true,
  planned: { startMin: 540, endMin: 630 },
  earliestStart: 240,
  latestStart: 625,
  earliestEnd: 545,
  latestEnd: 665,
  ...o
})

describe('oś dnia (dayAxis)', () => {
  const plan = [block({ id: 'a', cat: 'inne', at: '09:00', min: 90 }), block({ id: 'b', cat: 'inne', at: '11:30', min: 30 }), block({ id: 'c', cat: 'inne', at: '20:00', min: 30 })]
  const axis = (now: string, today: string | null = DATE) => {
    const s = new Scenario({ date: DATE, plan }).start('a', '09:00').end('a', '10:30')
    const ctx = s.contextAt(s.at(now))
    const state = computeDay(ctx)
    const model = { date: DATE, ctx, state, energy: computeEnergy(ctx, state) } as unknown as DayModel
    return dayAxis(model, { rd, settings: s.settings, routines: [], requests: [] }, today ? s.at(now) : null, today)
  }
  it('skończony i pominięty blok mają krawędzie, przyszły nie; luka od końca do „teraz”', () => {
    const x = axis('12:30')
    expect(x.items.filter((i) => i.past).map((i) => i.id)).toEqual(['a', 'b'])
    expect(x.items.find((i) => i.id === 'a')!.past).toMatchObject({ startMin: lm('09:00'), endMin: lm('10:30'), ran: true, latestEnd: lm('12:30') })
    expect(x.gaps).toEqual([{ startMin: lm('10:30'), endMin: lm('11:30') }, { startMin: lm('12:00'), endMin: lm('12:30') }])
  })
  it('„Szablony” i kreator (bez dnia): bez krawędzi z przeszłości i bez pytań', () => {
    const x = axis('12:30', null)
    expect(x.items.some((i) => i.past)).toBe(false)
    expect(x.gaps).toEqual([])
  })
})

describe('panel bloku dopisanego wstecz (T6669)', () => {
  const run = { startMin: lm('19:00'), endMin: lm('19:30') }
  it('pokazuje godziny przebiegu, nie wpisu; „po bloku” zostaje po bloku', () => {
    // The entry as another version or the ritual left it: another start, twice as long.
    const b = planBlock({ id: 'z', categoryId: 'analiza', startMin: lm('18:00'), durationMin: 60, origin: 'user' })
    expect(asItRan(b, run, 30)).toEqual({ ...b, startMin: lm('19:00'), durationMin: 30 })
    expect(asItRan({ ...b, anchor: 'a', startMin: null }, run, 30)).toMatchObject({ anchor: 'a', startMin: null, durationMin: 30 })
  })
  it('sama godzina albo długość poprawia to, co było; każde inne pole to zmiana planu bez godzin przebiegu', () => {
    expect(addedChange({ startMin: lm('18:30') }, run)).toEqual({ hours: { startMin: lm('18:30'), endMin: lm('19:00') } })
    expect(addedChange({ durationMin: 45 }, run)).toEqual({ hours: { startMin: lm('19:00'), endMin: lm('19:45') } })
    // A routine or a subcategory that brings its length: what it was, not how long.
    expect(addedChange({ categoryId: 'rutyna', routine: 'r1', durationMin: 20 }, run)).toEqual({ patch: { categoryId: 'rutyna', routine: 'r1' } })
    expect(addedChange({ name: 'Raport' }, run)).toEqual({ patch: { name: 'Raport' } })
    expect(addedChange({ anchor: 'a', startMin: null }, run)).toEqual({ patch: { anchor: 'a', startMin: null } })
  })
})

describe('odpowiedzi luki i słowa', () => {
  const names = { rd, settings: DEFAULT_SETTINGS }
  it('najczęstsze spoza pracy, dopełnione kolejnością drzewa; nigdy praca, sesja ani prośba', () => {
    const plain = gapChoices(names, null)
    expect(plain).toHaveLength(3)
    const rules = DEFAULT_SETTINGS.categories
    expect(plain.every((id) => rules[id]!.cls !== 'work' && rules[id]!.kind !== 'session' && rules[id]!.kind !== 'request')).toBe(true)
    const other = Object.keys(rules).find((id) => rules[id]!.kind === 'regen' && !plain.includes(id))!
    const work = Object.keys(rules).find((id) => rules[id]!.cls === 'work')!
    expect(gapChoices(names, { [other]: 2, [work]: 3 })).toEqual([other, ...plain.slice(0, 2)])
  })
  it('powód pod polem mówi, czego nie można; godzina dozwolona – nic', () => {
    expect(pastRefusal(edges(), 'end', 700)).toMatch(/jeszcze nie minęła/)
    expect(pastRefusal(edges(), 'end', 540)).toMatch(/po początku/)
    expect(pastRefusal(edges(), 'start', 630)).toMatch(/po początku/)
    expect(pastRefusal(edges({ latestStart: 570 }), 'start', 600)).toContain('09:30')
    expect(pastRefusal(edges({ earliestEnd: 605 }), 'end', 600)).toContain('10:00')
    expect(pastRefusal(edges({ earliestEnd: 605 }), 'end', 601)).toBeNull()
    expect(pastRefusal(edges(), 'start', 230)).toContain(PAST_TEXT.before.slice(1))
    expect([pastRefusal(edges(), 'start', 560), pastRefusal(edges(), 'end', 660)]).toEqual([null, null])
  })
  it('przy krawędzi: plan, gdy inny, i na czym zmiana kładzie blok – nie to, na czym leżał przed nią', () => {
    const tiles = [
      { id: 'a', title: 'Analiza', startMin: 540, endMin: 630, past: edges() },
      { id: 'b', title: 'Poczta', startMin: 500, endMin: 540 },
      { id: 'c', title: 'Obok', startMin: 600, endMin: 660 }
    ]
    expect(pastNotes(tiles, 'a', { startMin: 540, endMin: 630 })).toEqual([])
    expect(pastNotes(tiles, 'a', { startMin: 530, endMin: 630 })).toEqual(['plan 09:00–10:30', 'nakłada się na „Poczta”'])
  })
})

describe('telefon: dotknięcie minionego bloku', () => {
  let root: Root | null = null
  let host: HTMLElement
  beforeEach(() => {
    host = document.createElement('div')
    document.body.append(host)
    ;(window as unknown as { rd: object }).rd = {}
  })
  afterEach(async () => {
    await act(async () => root?.unmount())
    root = null
    host.remove()
    delete (window as { rd?: unknown }).rd
  })
  const item = (id: string, extra: Partial<TimelineItem> = {}): TimelineItem => ({ id, startMin: 540, endMin: 630, title: id, categoryId: 'inne', color: '#888888', marks: [], fixed: false, background: false, dim: false, waits: false, movable: false, ...extra }) as unknown as TimelineItem
  const show = async (compact: boolean, past: Partial<TimelinePast>, onSelect = vi.fn(), of = edges()) => {
    root ??= createRoot(host)
    const rename = { info: () => ({ text: 'x', hint: '' }), active: null, start: vi.fn(), finish: vi.fn() }
    const el = createElement(Timeline, {
      items: [item('miniony', { past: of }), item('potem', { startMin: 700, endMin: 760, movable: true })],
      markers: [],
      selected: null,
      onSelect,
      onResize: vi.fn(),
      rename,
      from: 360,
      to: 1320,
      past: { gaps: [{ startMin: 630, endMin: 665 }], onGap: vi.fn(), onHours: vi.fn(), notes: () => [], ...past }
    } as never)
    await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, el)))
    return { onSelect, rename }
  }
  const q = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`)
  const click = (id: string, detail: number) => act(async () => void q(id)!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail })))

  it('pierwsze zaznacza, drugie – także szybkie, na nazwie – otwiera; blok do przodu otwiera się od razu', async () => {
    const onPick = vi.fn()
    const { onSelect } = await show(true, { onPick, picked: null })
    await click('block-miniony', 1)
    expect(onPick).toHaveBeenCalledWith('miniony')
    expect(onSelect).not.toHaveBeenCalled()
    await show(true, { onPick, picked: 'miniony' }, onSelect)
    expect([q('block-miniony-handle-top'), q('block-miniony-handle-end')].every(Boolean)).toBe(true)
    const name = q('block-miniony')!.querySelector('[data-tile-name]') ?? q('block-miniony')!
    await act(async () => void name.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 })))
    expect(onSelect.mock.calls.map((c) => c[0])).toEqual(['miniony'])
    await click('block-potem', 1)
    expect(onSelect.mock.calls.map((c) => c[0])).toEqual(['miniony', 'potem'])
  })
  it('sesja ma tylko dolny uchwyt; na komputerze uchwytów nie ma – są krawędzie kafelka, a klik otwiera', async () => {
    await show(true, { onPick: vi.fn(), picked: 'miniony' }, vi.fn(), edges({ start: false }))
    expect(q('block-miniony-handle-top')).toBeNull()
    expect(q('block-miniony-handle-end')).not.toBeNull()
    expect(q('block-miniony-edge-end')).toBeNull()
    const { onSelect } = await show(false, {})
    expect(q('block-miniony-handle-end')).toBeNull()
    expect([q('block-miniony-edge-top'), q('block-miniony-edge-end')].every(Boolean)).toBe(true)
    expect(q('gap-630')!.textContent).toBe('10:30–11:05 · co tu było?')
    await click('block-miniony', 1)
    expect(onSelect).toHaveBeenCalled()
  })
})
