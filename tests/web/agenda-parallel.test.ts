// @vitest-environment jsdom
/**
 * „Agenda”: a block that shares time with others says so – „równolegle z „…”” (D1026, T5620–T5622). The helper (clusters as `laneLayout`:
 * blocks chained by overlaps; touching ends are none) and the row of the list (computer and phone).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import { daysViewOf, type HorizonBlock, type HorizonDay } from '@shared/engine/week'
import { rdFrom } from '@shared/model/rd'
import { addDays } from '@shared/time/zone'
import { CompactContext } from '@renderer/components/compact'
import { parallelNote, type ParallelBlock } from '@renderer/features/week/agendaParallel'
import { WeekPage } from '@renderer/features/week/WeekPage'
import { useData } from '@renderer/store/data'
import { useDaysView, useWeekView } from '@renderer/store/horizon'
import { NO_MEMORY, useUi } from '@renderer/store/ui'

vi.mock('@renderer/store/horizon', () => ({ useWeekView: vi.fn(), useDaysView: vi.fn(), useGoalsView: vi.fn(() => ({ view: null, failed: false })), useMonthView: vi.fn() }))

const pb = (id: string, startMin: number, endMin: number, name = id.toUpperCase()): ParallelBlock => ({ id, name, startMin, endMin })

describe('parallelNote: reguły', () => {
  it('bez nakładania: brak dopisków; stykające się końce (koniec = start) to nie nakładanie, jak w laneLayout', () => {
    expect(parallelNote([]).size).toBe(0)
    expect(parallelNote([pb('a', 540, 600), pb('b', 700, 760)]).size).toBe(0)
    expect(parallelNote([pb('a', 540, 600), pb('b', 600, 660)]).size).toBe(0)
  })
  it('dwa nakładające się: każdy nazywa drugiego', () => {
    const n = parallelNote([pb('a', 540, 660, 'Wykład'), pb('b', 600, 630, 'Kawa')])
    expect(n.get('a')).toBe('równolegle z „Kawa”')
    expect(n.get('b')).toBe('równolegle z „Wykład”')
  })
  it('łańcuch A–B, B–C (A i C się nie nakładają): dopisek nazywa tylko bloki, z którymi blok naprawdę się nakłada', () => {
    const n = parallelNote([pb('a', 540, 620), pb('b', 600, 700), pb('c', 650, 720)])
    expect(n.get('a')).toBe('równolegle z „B”')
    expect(n.get('b')).toBe('równolegle z „A” +1')
    expect(n.get('c')).toBe('równolegle z „B”')
  })
  it('dwa bloki stykające się końcami, oba nakładające się na trzeci: żaden nie nazywa drugiego', () => {
    const n = parallelNote([pb('a', 540, 600), pb('b', 590, 650), pb('c', 600, 700)])
    expect(n.get('a')).toBe('równolegle z „B”')
    expect(n.get('c')).toBe('równolegle z „B”')
    expect(n.get('b')).toBe('równolegle z „A” +1')
  })
  it('„pierwszy” to ten, który zaczyna się najwcześniej; remis – wcześniejszy koniec, potem id; kolejność wejścia nie ma znaczenia', () => {
    const rows = [pb('z', 600, 700), pb('c', 540, 700), pb('b', 540, 650), pb('a', 540, 650)]
    for (const input of [rows, [...rows].reverse()]) {
      const n = parallelNote(input)
      expect(n.get('z')).toBe('równolegle z „A” +2')
      expect(n.get('c')).toBe('równolegle z „A” +2')
      expect(n.get('a')).toBe('równolegle z „B” +2')
      expect(n.get('b')).toBe('równolegle z „A” +2')
    }
  })
  it('dwie osobne grupy w jednym dniu i blok między nimi bez dopisku', () => {
    const n = parallelNote([pb('a', 480, 540), pb('b', 500, 520), pb('m', 560, 600), pb('c', 700, 800), pb('d', 750, 790)])
    expect([...n.keys()].sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(n.get('a')).toBe('równolegle z „B”')
    expect(n.get('d')).toBe('równolegle z „C”')
  })
  it('blok w całości wewnątrz innego (np. w tle) też jest w grupie', () => {
    expect(parallelNote([pb('a', 540, 900), pb('b', 600, 660)]).get('b')).toBe('równolegle z „A”')
  })
})

const TODAY = '2026-11-18'
const D1 = addDays(TODAY, 1)
const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
const block = (id: string, startMin: number, endMin: number, name: string, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named: { ...named, name }, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, ...o })
const day = (date: string, blocks: HorizonBlock[]): HorizonDay => ({
  date,
  when: date < TODAY ? 'past' : date === TODAY ? 'today' : 'future',
  read: 'full',
  dayType: null,
  templateId: null,
  frozen: false,
  blocks,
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
/** Today: Wykład 9:00–11:00 with Kawa (background) 10:00–10:30 and Notatki 10:15–12:00 (a chain); Spacer 14:00 alone. Tomorrow: two blocks touching. */
const blocksOf = (date: string): HorizonBlock[] =>
  date === TODAY
    ? [block('w', 540, 660, 'Wykład'), block('k', 600, 630, 'Kawa', { background: true }), block('n', 615, 720, 'Notatki'), block('s', 840, 900, 'Spacer'), block('x', 560, 580, 'Nieodbyty', { state: 'missed' })]
    : date === D1
      ? [block('t1', 540, 600, 'Pierwszy'), block('t2', 600, 660, 'Drugi')]
      : []

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollIntoView = () => undefined
})
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('rd.weekMode', 'agenda')
  useData.setState({ rd: rdFrom({ schema: 1 }), view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView, allDay: [] })
  useUi.setState({ page: 'week', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY })
  vi.mocked(useWeekView).mockReturnValue({ view: null, failed: false })
  vi.mocked(useDaysView).mockImplementation((dates) => ({ view: daysViewOf(dates, TODAY, dates.map((d) => day(d, blocksOf(d)))), failed: false }))
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  useData.setState({ view: null, allDay: [], rd: rdFrom(undefined) })
})
async function mount(compact: boolean): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(WeekPage))))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const note = (date: string, id: string) => q(`agenda-parallel-${date}-${id}`)

describe('„Agenda”: dopisek „równolegle z …” w wierszu bloku (D1026)', () => {
  for (const compact of [false, true]) {
    it(`${compact ? 'telefon' : 'komputer'}: grupa ma dopiski z nazwami (nie id), blok sam i bloki stykające się – żadnego`, async () => {
      await mount(compact)
      // A leading space keeps it from running into the name (T5622).
      expect(note(TODAY, 'w')!.textContent).toBe(' równolegle z „Kawa” +1')
      expect(note(TODAY, 'k')!.textContent).toBe(' równolegle z „Wykład” +1')
      expect(note(TODAY, 'n')!.textContent).toBe(' równolegle z „Wykład” +1')
      // A block that never ran neither gets a note nor makes one for the others (T5622).
      expect(note(TODAY, 'x')).toBeNull()
      expect(note(TODAY, 's')).toBeNull()
      expect(note(D1, 't1')).toBeNull()
      expect(note(D1, 't2')).toBeNull()
      // The note is a part of the row (one button, one touch target), muted like the row's other secondary text.
      expect(q(`agenda-block-${TODAY}-w`)!.contains(note(TODAY, 'w'))).toBe(true)
      expect(note(TODAY, 'w')!.className).toContain('text-muted')
    })
  }
  it('komputer: komórka nazwy z dopiskiem ma title z pełną nazwą i dopiskiem; bez dopisku – bez title', async () => {
    await mount(false)
    const name = (id: string) => q(`agenda-block-${TODAY}-${id}`)!.querySelector('[data-testid="agenda-name"]')!
    expect(name('w').getAttribute('title')).toBe('Wykład równolegle z „Kawa” +1')
    expect(name('s').getAttribute('title')).toBeNull()
  })
  it('telefon: dopisek ma własną linię siatki pod nazwą (kolumny 2–3), komputer – jest w komórce nazwy, wiersz bez nowej kolumny', async () => {
    await mount(true)
    expect(note(TODAY, 'w')!.className).toContain('col-start-2')
    expect(q(`agenda-block-${TODAY}-w`)!.className).toContain('grid-cols-[48px_minmax(0,1fr)_auto]')
    act(() => root?.unmount())
    host!.remove()
    await mount(false)
    expect(q(`agenda-block-${TODAY}-w`)!.querySelector('[data-testid="agenda-name"]')!.contains(note(TODAY, 'w'))).toBe(true)
    expect(q(`agenda-block-${TODAY}-w`)!.className).toContain('150px')
  })
})
