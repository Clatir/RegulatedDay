// @vitest-environment jsdom
/**
 * The names of records in the window's banners and questions (`recordTitle`, D1042): every collection of ID_COLLECTIONS has its own name – a series
 * by its block's name as „Historia” has it, not „Rekord” (IE-1); the banner „Nie mogę teraz odczytać” names a task by its title in its text as its
 * own „Historia: …” button does (IE-2, D383) – every place names a record from the same data (`useRecordNames`).
 */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ID_COLLECTIONS, paths } from '@shared/data/paths'
import { newSeries } from '@shared/engine/series'
import { rdFrom } from '@shared/model/rd'
import { newTask, requestFrom } from '@shared/model/requests'
import type { SeriesBlock } from '@shared/model/series'
import { ProblemsBanner, recordTitle } from '@renderer/app/Questions'
import { seriesTitle } from '@renderer/features/series/seriesForm'
import { useData } from '@renderer/store/data'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => useData.setState({ view: null, requests: [], series: [] }))

const block: SeriesBlock = { categoryId: 'inne', variantId: null, startMin: 17 * 60, durationMin: 60, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Siłownia', routine: null, steps: [] }
const s1 = newSeries('s1', block, '2026-12-01', { kind: 'daily' }, 'ask', { until: null, count: null })

function banner(): string {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  act(() => root.render(createElement(ProblemsBanner)))
  const text = host.textContent ?? ''
  act(() => root.unmount())
  host.remove()
  return text
}

describe('recordTitle – nazwy rekordów (IE-1, IE-2)', () => {
  it('IE-1: plik serii – „Seria”, nie „Rekord”; z serią w danych – jej znak i nazwa bloku, jak w „Historii”', () => {
    expect(recordTitle(paths.record('series', 's1'))).toBe('Seria')
    const rd = rdFrom({})!
    const names = { series: (id: string) => seriesTitle([s1].find((s) => s.id === id), '2026-12-21', { rd, routines: [], requests: [] }) }
    expect(recordTitle(paths.record('series', 's1'), names)).toBe('↻ Siłownia')
    expect(recordTitle(paths.record('series', 'zz'), names)).toBe('Seria')
  })

  it('IE-1: każda kolekcja z ID_COLLECTIONS ma własną nazwę', () => {
    const unnamed = (Object.keys(ID_COLLECTIONS) as Array<keyof typeof ID_COLLECTIONS>).filter((k) => recordTitle(paths.record(k, 'x1')) === 'Rekord')
    expect(unnamed).toEqual([])
  })

  it('IE-2: tekst banera i przycisk „Historia” nazywają zadanie tak samo – tytułem', () => {
    const t = requestFrom(newTask('t1', 1, '2026-12-21', { title: 'Kupić mleko' } as never))!
    useData.setState({ requests: [t], view: { problems: ['requests/t1.json: uszkodzony JSON', 'rd.json: x'] } } as never)
    const text = banner()
    expect(text).toContain('Nie mogę teraz odczytać: Zadanie: Kupić mleko, Ustawienia.')
    expect(text).toContain('Historia: Zadanie: Kupić mleko')
  })

  it('IE-1 w banerze: uszkodzona seria nazwana jak w „Historii”, w tekście i przy „Historia”', () => {
    useData.setState({ series: [s1], view: { today: '2026-12-21', problems: ['series/s1.json: uszkodzony JSON', 'rd.json: x'] } } as never)
    const text = banner()
    expect(text).toContain('Nie mogę teraz odczytać: ↻ Siłownia, Ustawienia.')
    expect(text).toContain('Historia: ↻ Siłownia')
  })
})
