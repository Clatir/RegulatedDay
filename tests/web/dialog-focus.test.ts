// @vitest-environment jsdom
/**
 * D872 (U-6, T4648): on the phone a window takes the cursor into its first field only when its purpose is typing a text (`Dialog typing` – a new
 * routine's, variant's, subcategory's name); every other window opens without the keyboard (the window itself has the focus, or its
 * `data-autofocus` button) – also a field with `autoFocus` inside it. A computer: the first field as before.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { CompactContext } from '@renderer/components/compact'
import { Dialog } from '@renderer/components/Dialog'
import { TextField } from '@renderer/components/fields'
import { installEscape } from '@renderer/lib/escape'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
})
let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})

/** A window with a plain field first, or a `TextField` with `autoFocus` (the shared fields of the windows of a thing), on the phone or a computer. */
function open(compact: boolean, o: { typing?: boolean; field?: 'input' | 'autoFocus'; button?: boolean } = {}): void {
  const field =
    o.field === 'autoFocus'
      ? createElement('div', null, createElement('button', { type: 'button' }, 'Inne'), createElement(TextField, { value: '', onCommit: () => undefined, autoFocus: true, 'data-testid': 'name' }))
      : createElement('input', { 'data-testid': 'name' })
  const actions = o.button ? createElement('button', { type: 'button', 'data-autofocus': true, 'data-testid': 'ok' }, 'OK') : undefined
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(Dialog, { title: 'Okno', onClose: () => undefined, typing: o.typing, actions, 'data-testid': 'win', children: field }))))
}
const active = () => (document.activeElement as HTMLElement | null)?.getAttribute('data-testid') ?? document.activeElement?.getAttribute('role')

describe('fokus w oknach telefonu (D872)', () => {
  it('telefon, okno nie do wpisywania: bez fokusu w polu – fokus ma samo okno (bez klawiatury)', () => {
    open(true)
    expect(active()).toBe('win')
  })

  it('telefon, okno nie do wpisywania z przyciskiem `data-autofocus`: fokus na przycisku', () => {
    open(true, { button: true })
    expect(active()).toBe('ok')
  })

  it('telefon, okno do wpisywania (`typing`): pierwsze pole bierze kursor', () => {
    open(true, { typing: true })
    expect(active()).toBe('name')
  })

  it('telefon: pole z `autoFocus` w oknie nie do wpisywania (np. edycja podkategorii) nie bierze kursora; w oknie do wpisywania – bierze', () => {
    open(true, { field: 'autoFocus' })
    expect(active()).toBe('win')
    act(() => root!.unmount())
    host!.remove()
    open(true, { field: 'autoFocus', typing: true })
    expect(active()).toBe('name')
  })

  it('komputer: pierwsze pole jak dotąd, z `typing` i bez', () => {
    open(false)
    expect(active()).toBe('name')
    act(() => root!.unmount())
    host!.remove()
    open(false, { field: 'autoFocus' })
    expect(active()).toBe('name')
  })
})

describe('Tab w oknie (T5534)', () => {
  const tab = () => {
    const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    document.dispatchEvent(e)
    return e
  }
  function three(compact: boolean): HTMLElement[] {
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body)
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    const kids = ['a', 'b', 'c'].map((id) => createElement('button', { key: id, type: 'button', 'data-testid': id }, id))
    act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(Dialog, { title: 'Okno', onClose: () => undefined, 'data-testid': 'win', children: kids }))))
    return ['a', 'b', 'c'].map((id) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!)
  }
  afterEach(() => vi.restoreAllMocks())

  it('telefon: krok ze środka okna robi aplikacja (WebKit pomija przyciski przy Tab)', () => {
    const [a, b] = three(true)
    a!.focus()
    expect(tab().defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(b)
  })

  it('komputer: w środku krok przeglądarki (bez zmian)', () => {
    const [a] = three(false)
    a!.focus()
    expect(tab().defaultPrevented).toBe(false)
  })
})
