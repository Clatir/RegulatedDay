// @vitest-environment jsdom
/**
 * The phone's list of steps (D865, D887, D894, T4615): untouched, a step shows its time small under the name; the touched one has the arrows, the time
 * field (with the reading of the typed text under it) and „×”; ↑ / ↓ never bring the keyboard up by giving the focus back to the name.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Step } from '@shared/model/steps'
import { CompactContext } from '@renderer/components/compact'
import { StepsEditor } from '@renderer/features/steps/StepsEditor'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})
const steps = (): Step[] => [
  { id: 's1', title: 'Pierwszy', order: 0, done: false, min: 90 },
  { id: 's2', title: 'Drugi', order: 1, done: false },
  { id: 's3', title: 'Trzeci', order: 2, done: false, min: 15 }
]
const view = (compact: boolean, list: Step[], onOp = vi.fn(async () => true as boolean | 'asked')) =>
  createElement(CompactContext.Provider, { value: compact }, createElement(StepsEditor, { steps: list, ticks: false, onOp: onOp as never }))
async function mount(compact: boolean, list = steps()) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  const onOp = vi.fn(async () => true as boolean | 'asked')
  await act(async () => root!.render(view(compact, list, onOp)))
  return onOp
}
const row = (id: string) => host!.querySelector<HTMLElement>(`[data-step-id="${id}"]`)!
const at = (id: string, tid: string) => row(id).querySelector<HTMLElement>(`[data-testid="${tid}"]`)
const touch = (id: string) => act(async () => void row(id).querySelector<HTMLElement>('[data-testid="step-title"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })))

describe('wiersz kroku na telefonie', () => {
  it('D887: bez dotknięcia – mały czas pod nazwą (tylko krok z czasem), bez narzędzi', async () => {
    await mount(true)
    expect(at('s1', 'step-time-hint')!.textContent).toBe('1 h 30 min')
    expect(at('s2', 'step-time-hint')).toBeNull()
    expect(at('s3', 'step-time-hint')!.textContent).toBe('15 min')
    for (const id of ['s1', 's2', 's3']) {
      expect(at(id, 'step-tools')).toBeNull()
      expect(at(id, 'step-up')).toBeNull()
      expect(at(id, 'step-remove')).toBeNull()
    }
  })
  it('D887: dotknięty krok ma narzędzia z polem czasu, a mały czas znika (pole go mówi); inny krok dalej go ma', async () => {
    await mount(true)
    await touch('s1')
    expect(at('s1', 'step-tools')).not.toBeNull()
    expect(at('s1', 'step-min')).not.toBeNull()
    expect(at('s1', 'step-time-hint')).toBeNull()
    expect(at('s3', 'step-time-hint')!.textContent).toBe('15 min')
  })
  it('komputer: bez małego czasu pod nazwą – pole czasu w wierszu', async () => {
    await mount(false)
    expect(at('s1', 'step-time-hint')).toBeNull()
    expect(at('s1', 'step-min')).not.toBeNull()
  })
  it('D894: pole czasu kroku – „np. 90” i podgląd „= 1 h 30 min” pod polem', async () => {
    await mount(true)
    await touch('s2')
    const el = at('s2', 'step-min') as HTMLInputElement
    expect(el.placeholder).toBe('np. 90')
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, '90')
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(at('s2', 'step-min-reads')!.textContent).toBe('= 1 h 30 min')
  })
  it('D872: ↑ / ↓ na telefonie nie oddaje fokusu polu nazwy (klawiatura nie wyskakuje)', async () => {
    const list = steps()
    const onOp = await mount(true, list)
    await touch('s2')
    const down = at('s2', 'step-down')!
    await act(async () => void down.click())
    expect(onOp).toHaveBeenCalled()
    // The list comes back in the new order (the save's echo).
    await act(async () => root!.render(view(true, [list[0]!, list[2]!, list[1]!].map((s, order) => ({ ...s, order })), onOp as never)))
    expect(document.activeElement?.getAttribute('data-testid')).not.toBe('step-title')
  })
  it('komputer: Alt+↓ dalej zostawia fokus w nazwie kroku', async () => {
    const list = steps()
    const onOp = await mount(false, list)
    const title = at('s2', 'step-title') as HTMLInputElement
    title.focus()
    await act(async () => void row('s2').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true, cancelable: true })))
    expect(onOp).toHaveBeenCalled()
    await act(async () => root!.render(view(false, [list[0]!, list[2]!, list[1]!].map((s, order) => ({ ...s, order })), onOp as never)))
    expect(document.activeElement).toBe(at('s2', 'step-title'))
  })
})
