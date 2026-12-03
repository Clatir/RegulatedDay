// @vitest-environment jsdom
/**
 * D880 (FX-21, T4609): the phone's hour and length fields open the digits' pad (`inputmode="numeric"`); a computer's fields – no attribute.
 * The whole numbers and the text fields wait for the check on an iPhone.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { CompactContext } from '@renderer/components/compact'
import { DurationField, EndField, IntegerField, TimeField } from '@renderer/components/fields'
import { SettingNumber } from '@renderer/features/settings/SettingNumber'

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})
const noop = () => undefined
const cleanup = () => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
}
async function render(compact: boolean) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root!.render(
      createElement(
        CompactContext.Provider,
        { value: compact },
        createElement(TimeField, { value: 420, onCommit: noop, 'data-testid': 'time' }),
        createElement(DurationField, { value: 90, onCommit: noop, 'data-testid': 'dur' }),
        createElement(EndField, { startMin: 480, durationMin: 60, onCommit: noop, 'data-testid': 'end' }),
        createElement(IntegerField, { value: 3, min: 0, max: 9, onCommit: noop, 'data-testid': 'int' }),
        createElement(SettingNumber, { field: { kind: 'duration', range: [5, 600] }, value: 60, onCommit: noop, 'data-testid': 'setting-dur' } as never),
        createElement(SettingNumber, { field: { kind: 'integer', range: [0, 9] }, value: 3, onCommit: noop, 'data-testid': 'setting-int' } as never)
      )
    )
  )
}
const mode = (id: string) => document.querySelector(`input[data-testid="${id}"]`)!.getAttribute('inputmode')

describe('klawiatura cyfr (D880)', () => {
  it('telefon: godziny i długości mają inputmode numeric, liczby całkowite nie', async () => {
    await render(true)
    for (const id of ['time', 'dur', 'end', 'setting-dur']) expect(mode(id), id).toBe('numeric')
    for (const id of ['int', 'setting-int']) expect(mode(id), id).toBeNull()
  })
  it('komputer: żadne pole nie ma inputmode', async () => {
    await render(false)
    for (const id of ['time', 'dur', 'end', 'int', 'setting-dur', 'setting-int']) expect(mode(id), id).toBeNull()
  })
})

// D894 (T4614): placeholders in digits, and under the field how RD reads the typed text (the phone only; nothing floats on a computer).
const type = (id: string, v: string) =>
  act(() => {
    const el = document.querySelector<HTMLInputElement>(`input[data-testid="${id}"]`)!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
const reads = (id: string) => document.querySelector(`[data-testid="${id}-reads"]`)?.textContent ?? null
const holder = (id: string) => document.querySelector<HTMLInputElement>(`input[data-testid="${id}"]`)!.placeholder

describe('podpowiedzi cyframi i podgląd wpisu (D894)', () => {
  it('telefon: „np. 705”, „np. 930”, „np. 90”; komputer: jak było', async () => {
    await render(true)
    expect(holder('time')).toBe('np. 705')
    expect(holder('end')).toBe('np. 930')
    expect(holder('dur')).toBe('np. 90')
    cleanup()
    await render(false)
    expect(holder('time')).toBe('np. 7:05')
    expect(holder('end')).toBe('np. 9:30')
    expect(holder('dur')).toBe('np. 90, 1:30, 1h30')
  })
  it('telefon: pod polem „= 7:05” dla „705”, „= 1 h 30 min” dla „90”, „= 9:30” dla końca; po zatwierdzeniu znika', async () => {
    await render(true)
    expect(reads('time')).toBeNull()
    type('time', '705')
    expect(reads('time')).toBe('= 7:05')
    type('dur', '90')
    expect(reads('dur')).toBe('= 1 h 30 min')
    type('end', '930')
    expect(reads('end')).toBe('= 9:30')
    type('dur', '30')
    expect(reads('dur')).toBe('= 30 min')
    const el = document.querySelector<HTMLInputElement>('input[data-testid="dur"]')!
    act(() => el.focus())
    act(() => el.blur())
    expect(reads('dur')).toBeNull()
  })
  it('telefon: wpis, którego RD nie rozumie, nie ma podglądu; pusty – też nie', async () => {
    await render(true)
    type('time', 'abc')
    expect(reads('time')).toBeNull()
    type('time', '')
    expect(reads('time')).toBeNull()
  })
  it('komputer: żadnego podglądu', async () => {
    await render(false)
    type('time', '705')
    type('dur', '90')
    expect(reads('time')).toBeNull()
    expect(reads('dur')).toBeNull()
  })
})
