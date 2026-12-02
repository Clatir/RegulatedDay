// @vitest-environment jsdom
/**
 * „Komputer nagrywający” without the phone (D816, T4030): the panel of a lecture block and „Plan wykładów” offer the PCs only – a phone
 * records nothing; a phone chosen before stays offered (and shown) while it is the choice.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import { lectureFrom, planBlock, type LectureSeries } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { BlockEditor } from '@renderer/features/plan/BlockEditor'
import { LecturesSection } from '@renderer/features/settings/LecturesSection'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'

const PH = 'iphone-a1b2c3'
const computers = [
  { id: 'pca', name: 'PC A', device: 'pc' as const },
  { id: PH, name: 'iPhone', device: 'phone' as const },
  { id: 'old', name: 'Stary' }
]
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
})
let root: Root | null = null
let host: HTMLElement | null = null
const unmount = () => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
}
afterEach(() => {
  unmount()
  useData.setState({ view: null, lectures: [] })
})

async function render(el: ReturnType<typeof createElement>): Promise<HTMLElement> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
  return host
}
/** The options of „Komputer nagrywający” – values, and the one selected. */
const recorder = (h: HTMLElement) => {
  const select = h.querySelector<HTMLSelectElement>('select[aria-label="Komputer nagrywający"]')!
  return { values: [...select.options].map((o) => o.value), selected: select.value }
}

describe('„Nagrywa” w panelu bloku wykładu', () => {
  const lecture = (recorder: string | null) => planBlock({ id: 'w1', categoryId: 'wyklad', startMin: 18 * 60, durationMin: 90, origin: 'lecture', recorder })
  const mount = (recorderId: string | null) => render(createElement(BlockEditor, { block: lecture(recorderId), plan: [], names, computers, onChange: vi.fn(), onClose: () => undefined }))

  it('bez telefonu na liście (także PC bez pola urządzenia); telefon już wybrany zostaje wybrany', async () => {
    expect(recorder(await mount(null))).toEqual({ values: ['-', 'pca', 'old'], selected: '-' })
    unmount()
    expect(recorder(await mount(PH))).toEqual({ values: ['-', 'pca', PH, 'old'], selected: PH })
  })
})

describe('„nagrywa:” w planie wykładów', () => {
  const series = (recorderId: string | null): LectureSeries => lectureFrom({ schema: 1, id: 'l1', name: 'Wykład', categoryId: 'wyklad', variantId: null, weekday: 1, startMin: 18 * 60, durationMin: 90, from: '2026-10-01', to: '2027-01-31', exceptions: [], recorder: recorderId, background: null, archived: false })!
  const mount = (recorderId: string | null) => {
    useData.setState({ view: { today: '2026-12-02', computers } as unknown as DataView, lectures: [series(recorderId)] })
    return render(createElement(LecturesSection))
  }

  it('bez telefonu na liście; telefon już wybrany zostaje wybrany', async () => {
    expect(recorder(await mount(null))).toEqual({ values: ['-', 'pca', 'old'], selected: '-' })
    unmount()
    expect(recorder(await mount(PH))).toEqual({ values: ['-', 'pca', PH, 'old'], selected: PH })
  })
})
