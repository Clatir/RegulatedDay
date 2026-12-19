// @vitest-environment jsdom
/**
 * T6265: the keys of a page that act on the day it shows – Ctrl+N (`useNewShortcut`), PgUp / PgDn / Home (`usePeriodKeys`), Ctrl+V of blocks
 * (`useBlockClipboard`), Ctrl+A of its selection (`useSelection`) – are heard as soon as the page is on view. „Dziś” mounts its view anew for
 * each day: a key pressed right after the day's heading came (an E2E's Ctrl+N after „›”, a quick PgDn + Ctrl+N) fell between the paint and
 * an effect run after it, and nothing happened.
 * The probe presses the key in its own layout effect – the moment the DOM is there, before any effect after the paint.
 */
import { act, createElement, Fragment, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { useNewShortcut } from '@renderer/lib/escape'
import { usePeriodKeys } from '@renderer/lib/periodKeys'
import { useBlockClipboard } from '@renderer/lib/useBlockClipboard'
import { useSelection } from '@renderer/lib/useSelection'
import { setBlockClip } from '@renderer/store/blockClip'

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  vi.useRealTimers()
})

/** The page (`Page` – it uses the hook) and, after it, a probe pressing `key` when the commit is done. */
function mountAndPress(Page: () => null, key: KeyboardEventInit): void {
  function Probe(): null {
    useLayoutEffect(() => void window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...key })), [])
    return null
  }
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(Fragment, null, createElement(Page), createElement(Probe))))
}

describe('klawisze strony od chwili, gdy jest na widoku (T6265)', () => {
  it('Ctrl+N tuż po pokazaniu strony robi nowy blok', () => {
    const create = vi.fn()
    mountAndPress(() => (useNewShortcut(create), null), { code: 'KeyN', key: 'n', ctrlKey: true })
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('PgDn tuż po pokazaniu strony idzie do następnego dnia', () => {
    const next = vi.fn()
    mountAndPress(() => (usePeriodKeys({ prev: vi.fn(), next, today: vi.fn() }), null), { key: 'PageDown', code: 'PageDown' })
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('Ctrl+A tuż po pokazaniu strony zaznacza wszystkie bloki', () => {
    let selected: readonly string[] = []
    function Page(): null {
      selected = useSelection({ order: ['a', 'b', 'c'], scope: '2026-12-21' }).selected
      return null
    }
    mountAndPress(Page, { code: 'KeyA', key: 'a', ctrlKey: true })
    expect(selected).toEqual(['a', 'b', 'c'])
  })

  it('Ctrl+V tuż po pokazaniu strony wkleja bloki ze schowka', () => {
    vi.useFakeTimers()
    const keys = [{ date: '2026-12-21', id: 'a' }] as unknown as Parameters<typeof setBlockClip>[0]
    setBlockClip(keys, 'a')
    const paste = vi.fn()
    mountAndPress(() => (useBlockClipboard({ enabled: true, when: () => true, copy: () => null, paste }), null), { code: 'KeyV', key: 'v', ctrlKey: true })
    // No `paste` event (no field has the focus): the blocks are pasted right after the key.
    act(() => void vi.runAllTimers())
    expect(paste).toHaveBeenCalledWith(keys)
  })
})
