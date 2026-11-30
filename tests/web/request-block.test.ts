// @vitest-environment jsdom
/**
 * D671: blok próśb pokazuje treść prośby – kafelek osi „Dziś” „Prośba: <osoba> – <początek notatki>” (tnie się do szerokości; kilka
 * próśb – „Prośby: <osoby>”), panel bloku – lista próśb: osoba, pełna notatka, szacunek.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import type { PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { newRequest, requestFrom } from '@shared/model/requests'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { BlockEditor } from '@renderer/features/plan/BlockEditor'
import { dayAxis } from '@renderer/features/plan/dayItems'
import { installEscape } from '@renderer/lib/escape'
import type { DayModel } from '@renderer/store/day'
import { block, Scenario } from '../unit/engine/dsl'

const rd = rdFrom({ people: [{ id: 'p1', name: 'Mama' }, { id: 'p2', name: 'Tata' }] })
const req = (id: string, person: string | null, note: string, estimateMin: number | null) => requestFrom(newRequest(id, 1, { person, estimateMin, note }))!
const requests = [req('r1', 'p1', 'kupić mleko\ni chleb – ten pełnotłusty', 20), req('r2', 'p2', '', null)]
const names = { rd, settings: DEFAULT_SETTINGS, routines: [], requests }
const requestBlock = (ids: string[]): PlanBlock => ({ ...block({ id: 'q', cat: 'prosby', at: '17:00', min: 30, origin: 'user' }), requests: ids })

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
})
beforeEach(() => {
  ;(window as unknown as { rd: unknown }).rd = { pathForFile: (f: File) => `C:/${f.name}` }
})
let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})

async function mount(b: PlanBlock) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(BlockEditor, { block: b, plan: [b], names, computers: [], onChange: vi.fn(), onClose: () => undefined })))
  return host.querySelector<HTMLElement>('[data-testid="block-editor"]')!
}

describe('kafelek bloku próśb na osi „Dziś” (D671)', () => {
  it('jedna prośba – osoba i początek notatki w jednym wierszu; kilka – osoby', () => {
    for (const [ids, title] of [
      [['r1'], 'Prośba: Mama – kupić mleko i chleb – ten pełnotłusty'],
      [['r1', 'r2'], 'Prośby: Mama, Tata']
    ] as const) {
      const s = new Scenario({ date: '2026-11-18', plan: [requestBlock([...ids])] }).observe('07:00', null)
      const c = s.contextAt(s.at('08:00'))
      const state = computeDay(c)
      const model = { date: '2026-11-18', ctx: c, state, energy: computeEnergy(c, state) } as unknown as DayModel
      const item = dayAxis(model, { ...names, settings: s.settings }, s.at('08:00')).items.find((i) => i.id === 'q')!
      expect(item.title).toBe(title)
    }
  })
})

describe('panel bloku próśb – lista próśb (D671)', () => {
  it('każda prośba: osoba, pełna notatka (z nowymi wierszami), szacunek; bez szacunku i bez notatki – powiedziane', async () => {
    const panel = await mount(requestBlock(['r1', 'r2']))
    const list = panel.querySelector('[data-testid="block-requests"]')!
    expect(list).not.toBeNull()
    const rows = [...list.querySelectorAll<HTMLElement>('[data-testid="block-request"]')]
    expect(rows.map((r) => r.dataset.request)).toEqual(['r1', 'r2'])
    const part = (r: HTMLElement, id: string) => r.querySelector(`[data-testid="${id}"]`)?.textContent ?? null
    expect([part(rows[0]!, 'block-request-person'), part(rows[0]!, 'block-request-estimate'), part(rows[0]!, 'block-request-note')]).toEqual(['Mama', '20 min', 'kupić mleko\ni chleb – ten pełnotłusty'])
    expect([part(rows[1]!, 'block-request-person'), part(rows[1]!, 'block-request-estimate'), part(rows[1]!, 'block-request-note')]).toEqual(['Tata', 'bez szacunku', null])
    // The note keeps its lines (the tile has it in one line).
    expect(rows[0]!.querySelector<HTMLElement>('[data-testid="block-request-note"]')!.className).toContain('whitespace-pre-wrap')
  })

  it('zwykły blok – bez listy próśb', async () => {
    const panel = await mount(block({ id: 'a', cat: 'analiza', at: '09:00', min: 45, origin: 'user' }))
    expect(panel.querySelector('[data-testid="block-requests"]')).toBeNull()
  })
})
