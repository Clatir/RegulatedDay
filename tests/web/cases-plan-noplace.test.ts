// @vitest-environment jsdom
/**
 * „Postaw na osi” with no hour in the field and none proposed (D658, T3079: the count of the nearest free place gave none – `caseFreeStart`
 * null): off, with its reason in the hint – type the hour.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { DataView, RawRecord, RdApi } from '@shared/api'
import { rdFrom } from '@shared/model/rd'
import { newTask, requestFrom } from '@shared/model/requests'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { logicalDayOf } from '@shared/time/day'
import { CasesPage } from '@renderer/features/cases/CasesPage'
import { NO_PLACE_TEXT } from '@renderer/features/cases/planPreview'
import { useData } from '@renderer/store/data'
import { clearDayReads } from '@renderer/store/day'

// No place counted: both counts of the nearest free place failed.
vi.mock('@renderer/features/cases/gapSlots', async (orig) => ({ ...(await orig<typeof import('@renderer/features/cases/gapSlots')>()), caseFreeStart: () => null }))

const TODAY = logicalDayOf(Date.now())
const data = useData.getState()
let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  delete (window as unknown as { rd?: unknown }).rd
  useData.setState(data, true)
  clearDayReads()
})

const q = <T extends HTMLElement = HTMLElement>(id: string, el: ParentNode = document) => el.querySelector<T>(`[data-testid="${id}"]`)
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))

describe('D658 – „Postaw na osi” bez godziny', () => {
  it('brak propozycji i wpisanej godziny – wyłączone z „Brak wolnego miejsca tego dnia – wpisz godzinę.” (T3079)', async () => {
    const record = newTask('t1', Date.now() - 1000, TODAY, { title: 'zadanie', estimateMin: 30, list: 'today' })! as RawRecord
    const file: RawRecord = { schema: 1, date: TODAY, dayType: 'zwykly', sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [] }
    const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: [record], routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView
    const rd: Partial<RdApi> = {
      dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, d === TODAY ? file : null])),
      caseDays: async (dates) => ({ files: Object.fromEntries(dates.map((d) => [d, null])), gone: Object.fromEntries(dates.map((d) => [d, []])), begun: Object.fromEntries(dates.map((d) => [d, []])) }),
      dayData: async (date) => ({ date, dayFile: date === TODAY ? file : null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }),
      dataView: async () => view(),
      requestCounters: async () => ({ today: { count: 0, minutes: 0 }, week: { count: 0, minutes: 0 }, byPerson: {}, complete: true })
    }
    ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
    useData.setState({ view: view(), rd: rdFrom({ general: { modules: { energy: false } } }), requests: [requestFrom(record)!] })
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(CasesPage)))
    const row = document.querySelector<HTMLElement>('[data-testid="case-row"][data-case="t1"]')!
    await act(async () => q('case-plan-open', row)!.click())
    for (let i = 0; i < 200 && q('plan-axis', row) == null; i++) await settle()
    expect(q('plan-axis', row)).not.toBeNull()
    const save = q<HTMLButtonElement>('case-plan-save', row)!
    expect([save.disabled, save.title]).toEqual([true, NO_PLACE_TEXT])
  })
})
