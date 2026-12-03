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
