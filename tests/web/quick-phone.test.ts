// @vitest-environment jsdom
/**
 * Szybki wpis „+” na telefonie (P-26, D847, D1125): „Do Skrzynki” pod polem, klawisz „Wyślij” (`enterKeyHint`), podpowiedź bez Enter/Esc, przyciski w pytaniu
 * po wklejeniu listy („Dodaj N”, „Jeden tytuł”), tekst zostaje po zamknięciu arkusza (`text` / `onText`). Na komputerze bez zmian.
 */
import { act, createElement, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { QuickAddManyResult, RdApi } from '@shared/api'
import { CompactContext } from '@renderer/components/compact'
import { installEscape } from '@renderer/lib/escape'
import { QuickApp } from '@renderer/widget/QuickApp'

let uninstallEscape: () => void = () => undefined
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  uninstallEscape = installEscape()
})
afterAll(() => uninstallEscape())

let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  delete (window as unknown as { rd?: unknown }).rd
})

const LIST = '- jeden\n- dwa\n- trzy'
function stubRd(extra: Partial<RdApi> = {}): Partial<RdApi> {
  const rd: Partial<RdApi> = { quickToday: () => Promise.resolve({ today: '2030-05-06', nowMin: null }), quickCategories: () => Promise.resolve([]), quickClose: vi.fn(), onQuickShown: () => () => undefined, ...extra }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
  return rd
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const pasteInto = (input: HTMLInputElement, text: string) =>
  act(async () => {
    const ev = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(ev, 'clipboardData', { value: { getData: () => text } })
    input.dispatchEvent(ev)
  })
const typeInto = (input: HTMLInputElement, text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
const click = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true })))
async function mount(node: Parameters<Root['render']>[0]) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const phone = (props: Parameters<typeof QuickApp>[0] = {}) => createElement(CompactContext.Provider, { value: true }, createElement(QuickApp, props))

describe('szybki wpis na telefonie (D847)', () => {
  it('pole: klawisz „Wyślij”, podpowiedź bez Enter i Esc; „Do Skrzynki” zapisuje, a przy pustym polu go nie ma (D1125)', async () => {
    const quickAdd = vi.fn(async () => ({ ok: true as const, error: null, title: 'Kup mleko', asked: false, placed: false, notPlaced: null }))
    stubRd({ quickAdd } as unknown as Partial<RdApi>)
    const saved: string[] = []
    await mount(phone({ onSaved: (t) => saved.push(t) }))
    const input = q('quick-title') as HTMLInputElement
    expect(input.getAttribute('enterkeyhint')).toBe('send')
    expect(input.placeholder).not.toMatch(/Enter|Esc/)
    expect(q('quick-save')).toBeNull()
    await typeInto(input, 'Kup mleko')
    await click(q('quick-save')!)
    expect(quickAdd).toHaveBeenCalledWith('Kup mleko')
    expect(saved).toEqual(['Kup mleko'])
  })

  it('na komputerze: bez przycisków, podpowiedź z Enter i Esc, bez klawisza „Wyślij”', async () => {
    stubRd()
    await mount(createElement(QuickApp))
    expect(q('quick-save')).toBeNull()
    expect((q('quick-title') as HTMLInputElement).placeholder).toContain('Enter')
    expect(q('quick-title')!.getAttribute('enterkeyhint')).toBeNull()
  })

  it('pytanie po wklejeniu listy: zdanie bez Enter i Esc, przyciski „Dodaj 3” (zapisuje linie) i „Jeden tytuł” (wkleja jeden tytuł)', async () => {
    const quickAddMany = vi.fn(async (): Promise<QuickAddManyResult> => ({ ok: true, error: null, count: 3, notPlaced: 0, batch: 'b1' }))
    stubRd({ quickAddMany } as unknown as Partial<RdApi>)
    await mount(phone())
    const input = q('quick-title') as HTMLInputElement
    await pasteInto(input, LIST)
    expect(q('quick-paste')?.textContent).toContain('Dodać 3 sprawy?')
    expect(q('quick-paste')?.textContent).not.toMatch(/Enter|Esc/)
    expect(q('quick-paste-add')?.textContent).toBe('Dodaj 3')
    await click(q('quick-paste-add')!)
    expect(quickAddMany).toHaveBeenCalledWith(['jeden', 'dwa', 'trzy'])
    expect(q('quick-paste')).toBeNull()
    // „Jeden tytuł”: the paste goes into the field joined with spaces, no question left.
    await pasteInto(input, LIST)
    await click(q('quick-paste-one')!)
    // (As an ordinary paste of the lines, joined with a space – the markers stay, `pastedOneTitle`.)
    expect(input.value).toBe('- jeden - dwa - trzy')
    expect(q('quick-paste')).toBeNull()
  })

  it('tekst jest arkusza: po zamknięciu (odmontowaniu) i ponownym otwarciu wraca (jak na PC)', async () => {
    stubRd()
    function Sheet() {
      const [text, setText] = useState('')
      const [open, setOpen] = useState(true)
      return createElement(
        CompactContext.Provider,
        { value: true },
        createElement('button', { 'data-testid': 'toggle', onClick: () => setOpen(!open) }),
        open ? createElement(QuickApp, { text, onText: setText }) : null
      )
    }
    await mount(createElement(Sheet))
    await typeInto(q('quick-title') as HTMLInputElement, 'niedokończona myśl')
    await click(q('toggle')!)
    expect(q('quick-title')).toBeNull()
    await click(q('toggle')!)
    expect((q('quick-title') as HTMLInputElement).value).toBe('niedokończona myśl')
  })
})
