// @vitest-environment jsdom
// D1122 on the phone's sheet „Dodaj”: „bez osoby” goes with the text the sheet keeps after its closing (D847) – the same text opened again is still a
// request; a sheet opened with an empty field starts as a task, as on the computers.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeQuick, openQuick, QuickSheet, usePhoneTab } from '../../src/mobile/app/Shell'

const quickAdd = vi.fn(async () => ({ ok: false as const, error: 'nie teraz', id: null, title: null }))
const calls: Record<string, unknown> = {
  quickAdd,
  quickToday: async () => ({ today: '2026-11-12', nowMin: null }),
  quickCategories: async () => [],
  pastTasks: async () => [],
  quickPeople: async () => ({ on: true, people: [{ id: 'ola', name: 'Ola' }] })
}

let root: Root
let el: HTMLElement
beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  ;(window as unknown as { rd: unknown }).rd = new Proxy({}, { get: (_t, k) => calls[String(k)] ?? (String(k).startsWith('on') ? () => () => undefined : async () => null) })
  el = document.createElement('div')
  document.body.append(el)
  root = createRoot(el)
  act(() => root.render(createElement(QuickSheet)))
})
afterEach(() => {
  act(() => root.unmount())
  el.remove()
  usePhoneTab.setState({ quick: false, quickText: '', quickAsRequest: false })
  delete (window as unknown as { rd?: unknown }).rd
})
const q = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const tap = (id: string) => act(async () => void q(id)!.click())
const sheet = () => act(async () => openQuick())

describe('arkusz „Dodaj”: prośba bez osoby', () => {
  it('zostaje z tekstem po zamknięciu arkusza; z pustym polem następne otwarcie to zadanie', async () => {
    act(() => usePhoneTab.setState({ quickText: 'Ola: paczka' }))
    await sheet()
    await tap('quick-person-none')
    act(closeQuick)
    expect(q('quick-title')).toBeNull()
    await sheet()
    expect((q('quick-title') as HTMLInputElement).value).toBe('paczka')
    expect(q('quick-person-none')!.getAttribute('aria-pressed')).toBe('true')
    await tap('quick-save')
    expect(quickAdd).toHaveBeenLastCalledWith('paczka', undefined, true)
    act(closeQuick)
    act(() => usePhoneTab.setState({ quickText: '' }))
    await sheet()
    expect(q('quick-people')).toBeNull()
  })
})
