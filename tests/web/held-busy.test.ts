// @vitest-environment jsdom
/**
 * `useHeldBusy` (D949, T5224, T5227): an action that resolves `true` holds its button until another read of what it changed (`seen`) or
 * `HELD_MAX_MS`; the component gone before the action ends – nothing held, no timer left, no state set; under `StrictMode` (its effects run
 * twice) it holds as ever.
 */
import { act, createElement, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { HELD_MAX_MS, useHeldBusy } from '@renderer/lib/busy'
import { guardClock, guardPointer } from '@renderer/lib/pressGuard'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
const realClock = guardClock.now
afterEach(() => {
  vi.useRealTimers()
  guardClock.now = realClock
  guardPointer.last = null
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})

function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

/** A button over `useHeldBusy([read])` whose action is `fn`; `bare` – never `disabled` (only the hook's own flag stops a click). */
function Probe({ read, fn, bare = false }: { read: object; fn: () => Promise<boolean>; bare?: boolean }) {
  const [busy, run] = useHeldBusy([read])
  return createElement('button', { type: 'button', disabled: !bare && busy, onClick: () => void run(fn), 'data-testid': 'probe' }, 'x')
}
const button = () => host!.querySelector<HTMLButtonElement>('[data-testid="probe"]')!
const show = (read: object, fn: () => Promise<boolean>, strict = false, bare = false) =>
  act(async () => {
    const node = createElement(Probe, { read, fn, bare })
    root!.render(strict ? createElement(StrictMode, null, node) : node)
  })
/** A click of the mouse at a point of the window: its `pointerdown`, then the click. */
const pressAt = (x: number, y: number) =>
  act(async () => {
    button().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }))
    button().click()
  })
const mount = () => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
}

describe('useHeldBusy', () => {
  it('akcja kończy się po odmontowaniu: bez trzymania – żaden zegar nie zostaje (T5224)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    mount()
    const d = deferred<boolean>()
    await show({}, () => d.promise)
    await act(async () => button().click())
    act(() => root!.unmount())
    root = null
    await act(async () => d.resolve(true))
    expect(vi.getTimerCount()).toBe(0)
  })

  it('w StrictMode trzyma jak zawsze: drugi klik pominięty do nowego odczytu, potem czynny', async () => {
    mount()
    const fn = vi.fn(async () => true)
    const first = {}
    await show(first, fn, true)
    await act(async () => button().click())
    expect(button().disabled).toBe(true)
    await act(async () => void button().dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(fn).toHaveBeenCalledTimes(1)
    await show(first, fn, true)
    expect(button().disabled).toBe(true)
    await show({}, fn, true)
    expect(button().disabled).toBe(false)
    await act(async () => button().click())
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('trzymanie bez `disabled`: klik w czasie trzymania pominięty przez flagę haka (T5224)', async () => {
    mount()
    const fn = vi.fn(async () => true)
    const first = {}
    await show(first, fn, false, true)
    await act(async () => button().click())
    expect(button().disabled).toBe(false)
    await act(async () => button().click())
    await act(async () => button().click())
    expect(fn).toHaveBeenCalledTimes(1)
    await show({}, fn, false, true)
    await act(async () => button().click())
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('odczyt nie przychodzi: po 5 s przycisk czynny, a klik w tym samym miejscu idzie od razu – ekran się nie zmienił (T5227)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let clock = 0
    guardClock.now = () => clock
    mount()
    const fn = vi.fn(async () => true)
    await show({}, fn)
    await pressAt(10, 10)
    expect(button().disabled).toBe(true)
    clock += HELD_MAX_MS
    await act(async () => void vi.advanceTimersByTime(HELD_MAX_MS))
    expect(button().disabled).toBe(false)
    await pressAt(10, 10)
    expect(fn).toHaveBeenCalledTimes(2)
  })
})
