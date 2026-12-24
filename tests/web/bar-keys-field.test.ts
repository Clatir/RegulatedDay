// @vitest-environment jsdom
/**
 * D1116: „Skróty paska” in the settings of this computer. Three fields, empty at the start; a typed shortcut is refused in words – no Ctrl nor Alt, a Polish character (AltGr),
 * another shortcut of the app („Do Skrzynki”, a button of the bar, a shortcut of its windows) –, an empty field switches it off; one that does not work says why.
 * „Do Skrzynki” follows the same rule the other way round.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { BarShortcuts, RdApi } from '@shared/api'
import { DEFAULT_MACHINE_PREFS, patchMachinePrefs, type MachinePrefs } from '@shared/machine'
import { BarKeysField } from '@renderer/features/settings/BarKeysField'
import { QuickKeyField } from '@renderer/features/settings/QuickKeyField'
import { settingRecords } from '@renderer/features/settings/settingsIndex'
import { SHORTCUTS } from '@renderer/lib/shortcuts'
import { useMachine } from '@renderer/store/machine'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root
let host: HTMLElement
let sent: Array<Partial<MachinePrefs>>
let states: BarShortcuts
let tell: (s: BarShortcuts) => void

const prefs = () => useMachine.getState().prefs
const q = (id: string) => host.querySelector<HTMLInputElement>(`[data-testid="${id}"]`)
const field = (k: string) => q(`pref-bar-key-${k}`)!

async function type(id: string, text: string): Promise<void> {
  const el = q(id)!
  await act(async () => {
    el.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, text)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => el.blur())
}

beforeEach(async () => {
  sent = []
  states = { main: { key: null, state: 'off' }, next: { key: null, state: 'off' }, extend: { key: null, state: 'off' } }
  useMachine.setState({ prefs: DEFAULT_MACHINE_PREFS, loaded: true })
  ;(window as unknown as { rd: Partial<RdApi> }).rd = {
    setPrefs: async (patch) => {
      sent.push(patch)
      const next = patchMachinePrefs(prefs(), patch)
      useMachine.setState({ prefs: next })
      return next
    },
    quickShortcut: async () => ({ key: prefs().quickKey, state: 'on' }),
    onQuickShortcut: () => () => undefined,
    barShortcuts: async () => states,
    onBarShortcuts: (cb) => {
      tell = cb
      return () => undefined
    }
  }
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(createElement('div', null, createElement(BarKeysField), createElement(QuickKeyField))))
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

describe('„Skróty paska”', () => {
  it('trzy pola, na start puste; każde nazwane jak przycisk', () => {
    expect(['main', 'next', 'extend'].map((k) => [field(k).value, field(k).placeholder, field(k).getAttribute('aria-label')])).toEqual([
      ['', 'brak', 'Skrót paska: Główna akcja'],
      ['', 'brak', 'Skrót paska: Dalej'],
      ['', 'brak', 'Skrót paska: Przedłuż +15']
    ])
  })

  it('wpisany zapisuje się w stałym zapisie i nie rusza pozostałych; puste pole go wyłącza', async () => {
    await type('pref-bar-key-main', 'win+alt+j')
    await type('pref-bar-key-extend', 'alt+shift+f9')
    expect(prefs().barKeys).toEqual({ main: 'Super+Alt+J', next: null, extend: 'Alt+Shift+F9' })
    expect(field('main').value).toBe('Win+Alt+J')
    await type('pref-bar-key-main', '')
    expect(prefs().barKeys).toEqual({ main: null, next: null, extend: 'Alt+Shift+F9' })
  })

  it('odmowy po ludzku; nic nie jest zapisane, zostaje poprzedni', async () => {
    await type('pref-bar-key-next', 'Win+Alt+M')
    sent.length = 0
    for (const [text, why] of [
      ['J', 'Skrót musi mieć Ctrl lub Alt'],
      ['Ctrl+Alt+N', 'to AltGr – pisze polski znak'],
      ['Ctrl+Alt+Shift+Z', 'to AltGr – pisze polski znak'],
      ['Win+Alt+N', 'Ten skrót ma już „Do Skrzynki”'],
      ['Alt+Win+M', 'Ten skrót ma już „Dalej”'],
      ['Ctrl+K', 'działa już w oknie aplikacji'],
      ['Ctrl+Shift+Z', 'działa już w oknie aplikacji'],
      ['Ctrl+3', 'działa już w oknie aplikacji']
    ] as const) {
      await type('pref-bar-key-main', text)
      expect(q('pref-bar-key-main-error')?.textContent, text).toContain(why)
      expect([sent.length, field('main').value], text).toEqual([0, ''])
    }
    // „Do Skrzynki” switched off holds no keys.
    await act(async () => useMachine.setState({ prefs: { ...prefs(), quickOn: false } }))
    await type('pref-bar-key-main', 'Win+Alt+N')
    expect(prefs().barKeys.main).toBe('Super+Alt+N')
  })

  it('„Do Skrzynki” ma tę samą regułę: skrót przycisku paska i polski znak odmówione, zapisany dawniej z AltGr zostaje', async () => {
    await type('pref-bar-key-next', 'Win+Alt+M')
    await type('pref-quick-key', 'Win+Alt+M')
    expect(q('pref-quick-key-error')?.textContent).toContain('Ten skrót ma już „Dalej”')
    await type('pref-quick-key', 'Ctrl+Alt+N')
    expect(q('pref-quick-key-error')?.textContent).toContain('AltGr')
    expect(prefs().quickKey).toBe('Super+Alt+N')
    expect(patchMachinePrefs(DEFAULT_MACHINE_PREFS, { quickKey: 'Ctrl+Alt+N' }).quickKey).toBe('Ctrl+Alt+N')
  })

  it('skrót, który nie działa, mówi dlaczego – zajęty przez inny program albo ten sam co „Do Skrzynki”; działający nie mówi nic', async () => {
    await type('pref-bar-key-main', 'Win+Alt+J')
    await act(async () => tell({ ...states, main: { key: 'Super+Alt+J', state: 'on' } }))
    expect(q('pref-bar-key-main-note')).toBeNull()
    await act(async () => tell({ ...states, main: { key: 'Super+Alt+J', state: 'taken' } }))
    expect(q('pref-bar-key-main-note')?.textContent).toContain('zajęty przez inny program')
    await act(async () => tell({ ...states, main: { key: 'Super+Alt+J', state: 'own', by: 'quick' } }))
    expect(q('pref-bar-key-main-note')?.textContent).toBe('Nie działa: ten skrót ma już „Do Skrzynki” – wybierz inny.')
    // The answer about the keys of a moment ago says nothing of the new ones.
    await act(async () => useMachine.setState({ prefs: { ...prefs(), barKeys: { ...prefs().barKeys, main: 'Super+Alt+P' } } }))
    expect(q('pref-bar-key-main-note')).toBeNull()
  })

  it('pole znajduje wyszukiwarka komputera, nie telefonu; lista pod F1 mówi, że są', () => {
    const found = (phone: boolean) => settingRecords(true, phone).some((r) => r.id === 'field-bar-keys')
    expect([found(false), found(true)]).toEqual([true, false])
    expect(SHORTCUTS.find(([k]) => k === 'Skróty paska')?.[1]).toContain('puste na start')
  })
})
