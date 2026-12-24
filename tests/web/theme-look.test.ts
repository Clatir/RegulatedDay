// @vitest-environment jsdom
/**
 * The mode of the look in the window (D1034): `data-theme` on `<html>` from „Tryb” of this computer resolved with the system's
 * (`prefers-color-scheme`, followed when it changes), the theme's variables inline (the brightness only in the dark mode), the phone's
 * `theme-color` and its mode always the system's; „Ten komputer” / „Wygląd” in the settings – „Tryb” only on a computer, the brightness
 * switched off in the light mode with the note, „Pasy energii przy osi” on both (D1032).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { RdApi } from '@shared/api'
import { DEFAULT_MACHINE_PREFS, type MachinePrefs } from '@shared/machine'
import { THEME_TOKENS, themeVars } from '@shared/theme'
import { CompactContext } from '@renderer/components/compact'
import { BRIGHTNESS_HINT, BRIGHTNESS_LIGHT_NOTE, MachineSection } from '@renderer/features/settings/MachineSections'
import { settingRecords } from '@renderer/features/settings/settingsIndex'
import { loadMachinePrefs, startLook, themeNow, themeOf, useMachine } from '@renderer/store/machine'

/** The system's mode, faked: `flip` changes it and tells the listeners as the browser does. */
const media = {
  matches: false,
  listeners: [] as Array<() => void>,
  addEventListener(_: string, cb: () => void) {
    this.listeners.push(cb)
  },
  removeEventListener() {}
}
const queries: string[] = []
window.matchMedia = ((q: string) => (queries.push(q), media)) as never
const flip = (dark: boolean) => {
  media.matches = dark
  act(() => media.listeners.forEach((l) => l()))
}

const root = document.documentElement
const meta = () => document.querySelector('meta[name="theme-color"]')!.getAttribute('content')
const inline = (name: string) => root.style.getPropertyValue(name)
const prefsOf = (over: Partial<MachinePrefs>): MachinePrefs => ({ ...DEFAULT_MACHINE_PREFS, ...over })

let sent: Array<Partial<MachinePrefs>> = []
let pushPrefs: ((p: MachinePrefs) => void) | null = null
const api = (first: MachinePrefs) =>
  new Proxy(
    {
      prefs: () => Promise.resolve(first),
      onPrefs: (cb: (p: MachinePrefs) => void) => ((pushPrefs = cb), () => undefined),
      setPrefs: (patch: Partial<MachinePrefs>) => (sent.push(patch), Promise.resolve(prefsOf({ ...useMachine.getState().prefs, ...patch }))),
      autostart: () => Promise.resolve({ supported: false, willStart: false, disabledInTaskManager: false }),
      quickShortcut: () => Promise.resolve(null),
      barShortcuts: () => Promise.resolve(null),
      onBarShortcuts: () => () => undefined,
      onQuickShortcut: () => () => undefined
    } as Record<string, unknown>,
    { get: (t, k: string) => t[k] ?? (() => Promise.resolve(null)) }
  )

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const m = document.createElement('meta')
  m.name = 'theme-color'
  m.content = '#000000'
  document.head.append(m)
})
beforeEach(() => {
  sent = []
  pushPrefs = null
  media.matches = false
  delete root.dataset.phone
})
afterEach(() => {
  delete (window as unknown as { rd?: unknown }).rd
  delete root.dataset.phone
})

describe('tryb rysowany (D1034)', () => {
  it('Systemowy idzie za systemem, Jasny i Ciemny – swoje; telefon zawsze za systemem', () => {
    for (const systemDark of [false, true]) {
      expect(themeOf(prefsOf({ theme: 'system' }), systemDark, false)).toBe(systemDark ? 'dark' : 'light')
      expect(themeOf(prefsOf({ theme: 'light' }), systemDark, false)).toBe('light')
      expect(themeOf(prefsOf({ theme: 'dark' }), systemDark, false)).toBe('dark')
      for (const theme of ['light', 'dark'] as const) expect(themeOf(prefsOf({ theme }), systemDark, true)).toBe(systemDark ? 'dark' : 'light')
    }
  })

  it('data-theme, zmienne motywu i theme-color: za systemem przy „Systemowy”, za wyborem przy zmianie ustawień; tekst nigdy nie ściemniony', async () => {
    ;(window as unknown as { rd: Partial<RdApi> }).rd = api(prefsOf({ theme: 'system', brightness: 0.75 })) as never
    await act(async () => loadMachinePrefs())
    expect(queries).toContain('(prefers-color-scheme: dark)')
    expect(root.dataset.theme).toBe('light')
    expect(themeNow()).toBe('light')
    // The light mode: the brightness does nothing (D1034) – the tokens whole.
    expect(inline('--color-bg')).toBe(THEME_TOKENS.light.bg)
    expect(meta()).toBe(THEME_TOKENS.light.bg)
    expect(root.style.getPropertyValue('color-scheme')).toBe('')

    flip(true)
    expect(root.dataset.theme).toBe('dark')
    expect(themeNow()).toBe('dark')
    expect(inline('--color-bg')).toBe(themeVars('dark', 0.75)['--color-bg'])
    expect(inline('--color-bg')).not.toBe(THEME_TOKENS.dark.bg)
    expect(inline('--color-fg')).toBe('')
    expect(meta()).toBe(THEME_TOKENS.dark.bg)

    // „Jasny” chosen (another window, the settings): light although the system is dark.
    act(() => pushPrefs!(prefsOf({ theme: 'light', brightness: 0.75 })))
    expect(root.dataset.theme).toBe('light')
    expect(inline('--color-bg')).toBe(THEME_TOKENS.light.bg)
    // „Ciemny”: the system turning light changes nothing.
    act(() => pushPrefs!(prefsOf({ theme: 'dark', brightness: 1 })))
    flip(false)
    expect(root.dataset.theme).toBe('dark')
    expect(inline('--color-bg')).toBe(THEME_TOKENS.dark.bg)
  })

  it('telefon: tryb systemu, cokolwiek mówią ustawienia', () => {
    root.dataset.phone = ''
    useMachine.setState({ prefs: prefsOf({ theme: 'light' }) })
    media.matches = true
    act(() => startLook())
    expect(root.dataset.theme).toBe('dark')
    expect(meta()).toBe(THEME_TOKENS.dark.bg)
    flip(false)
    expect(root.dataset.theme).toBe('light')
  })
})

describe('ustawienia: Tryb, Jasność, Pasy energii przy osi (D1032, D1034)', () => {
  let r: Root | null = null
  let host: HTMLElement | null = null
  const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
  const mount = async (theme: 'light' | 'dark', compact = false) => {
    ;(window as unknown as { rd: Partial<RdApi> }).rd = api(prefsOf({ theme })) as never
    useMachine.setState({ prefs: prefsOf({ theme }), loaded: true })
    act(() => startLook())
    host = document.createElement('div')
    document.body.append(host)
    r = createRoot(host)
    await act(async () => r!.render(createElement(CompactContext.Provider, { value: compact }, createElement(MachineSection))))
  }
  const click = async (el: Element | null) => {
    expect(el).not.toBeNull()
    await act(async () => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  }
  afterEach(() => {
    act(() => r?.unmount())
    host?.remove()
    r = null
    host = null
  })

  it('komputer: „Tryb” z trzema wyborami; wybór idzie do ustawień tego komputera', async () => {
    await mount('light')
    const options = [...q('pref-theme')!.querySelectorAll('button')]
    expect(options.map((b) => b.textContent)).toEqual(['Systemowy', 'Jasny', 'Ciemny'])
    expect(options[1]!.getAttribute('aria-checked')).toBe('true')
    await click(options[2]!)
    expect(sent).toContainEqual({ theme: 'dark' })
  })

  it('w jasnym jasność wyłączona z dopiskiem; w ciemnym działa', async () => {
    await mount('light')
    expect([...q('pref-brightness')!.querySelectorAll('button')].every((b) => b.disabled)).toBe(true)
    expect(q('pref-brightness-light')!.textContent).toBe(BRIGHTNESS_LIGHT_NOTE)
    expect(q('field-brightness')!.textContent).toContain(BRIGHTNESS_HINT.light)
    act(() => r!.unmount())
    host!.remove()

    await mount('dark')
    const steps = [...q('pref-brightness')!.querySelectorAll('button')]
    expect(steps.some((b) => b.disabled)).toBe(false)
    expect(q('pref-brightness-light')).toBeNull()
    expect(q('field-brightness')!.textContent).toContain(BRIGHTNESS_HINT.dark)
    await click(steps[0]!)
    expect(sent).toContainEqual({ brightness: 0.5 })
  })

  it('„Pasy energii przy osi” domyślnie wyłączone; telefon ma je w swoich ustawieniach, „Tryb” – nie (idzie za systemem)', async () => {
    await mount('light', true)
    expect(q('field-theme')).toBeNull()
    const lanes = q('pref-energy-lanes')!
    expect(lanes.getAttribute('aria-checked')).toBe('false')
    await click(lanes)
    expect(sent).toContainEqual({ energyLanes: true })
  })

  it('spis ustawień: „Tryb” tylko na komputerze, pasy przy osi wszędzie', () => {
    const ids = (phone: boolean) => settingRecords(true, phone).map((x) => x.id)
    expect(ids(false)).toEqual(expect.arrayContaining(['field-theme', 'field-energy-lanes']))
    expect(ids(true)).toContain('field-energy-lanes')
    expect(ids(true)).not.toContain('field-theme')
  })
})
