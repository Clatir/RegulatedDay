// @vitest-environment jsdom
/**
 * Telefon bez wzmianek o klawiszach i myszy (P-39 reszta, D866): pytanie o usunięcie, pytanie o niezapisaną regułę, pola z podpowiedzią
 * „Enter dodaje…”, podpowiedź panelu spraw. Na komputerze teksty zostają. (Paleta i pomoc – T4466, `phone-screens.test.ts`.)
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { CompactContext } from '@renderer/components/compact'
import { DeleteDialog } from '@renderer/components/DeleteDialog'
import { NewTask } from '@renderer/features/cases/CasesPage'
import { UnsavedRuleDialog } from '@renderer/features/series/UnsavedRuleDialog'
import { COMPACT_AXIS_HINT, COMPACT_CASES_HINT } from '@renderer/features/today/TodayPage'
import { DaysDialog } from '@renderer/features/calendar/DaysDialog'
import { useDeleteAsk } from '@renderer/lib/deleteKey'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  useDeleteAsk.setState({ ask: null })
  delete (window as unknown as { rd?: unknown }).rd
})
async function mount(node: Parameters<Root['render']>[0], compact: boolean) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
}
const KEYS = /\b(Enter|Esc|Ctrl|Shift|Kliknij|kliknij|klawisz)/

describe('telefon bez klawiszy i myszy (D866)', () => {
  it('pytanie o usunięcie: na telefonie bez „Enter – usuń, Esc – anuluj”, na komputerze jest', async () => {
    useDeleteAsk.setState({ ask: { title: 'Usunąć „Blok”?', yes: 'Usuń', resolve: () => undefined } })
    await mount(createElement(DeleteDialog), true)
    expect(document.body.textContent).toContain('Usunąć „Blok”?')
    expect(document.body.textContent).not.toMatch(KEYS)
    await act(async () => root!.unmount())
    host!.remove()
    await mount(createElement(DeleteDialog), false)
    expect(document.body.textContent).toContain('Enter – usuń, Esc – anuluj.')
  })

  it('niezapisana reguła: „Esc – zostań” tylko na komputerze', async () => {
    const props = { title: 'Zapisać zmianę serii?', busy: false, onSave: () => undefined, onDiscard: () => undefined, onClose: () => undefined }
    await mount(createElement(UnsavedRuleDialog, props), true)
    expect(document.body.textContent).toContain('Zmiana nie jest jeszcze zapisana.')
    expect(document.body.textContent).not.toMatch(KEYS)
    await act(async () => root!.unmount())
    host!.remove()
    await mount(createElement(UnsavedRuleDialog, props), false)
    expect(document.body.textContent).toContain('Esc – zostań i dokończ.')
  })

  it('nowe zadanie: podpowiedź pola bez „Enter”; panel spraw: „Dotknij”, nie „Kliknij”', async () => {
    ;(window as unknown as { rd: Partial<RdApi> }).rd = { quickToday: () => Promise.resolve({ today: '2030-05-06', nowMin: null }), quickCategories: () => Promise.resolve([]), quickClose: vi.fn(), onQuickShown: () => () => undefined }
    await mount(createElement(NewTask, { onClose: () => undefined }), true)
    expect(document.querySelector<HTMLInputElement>('[data-testid="case-add-title"]')!.placeholder).toBe('Tytuł zadania')
    await act(async () => root!.unmount())
    host!.remove()
    await mount(createElement(NewTask, { onClose: () => undefined }), false)
    expect(document.querySelector<HTMLInputElement>('[data-testid="case-add-title"]')!.placeholder).toContain('Enter')
    expect(COMPACT_CASES_HINT).not.toMatch(KEYS)
  })

  it('teksty telefonu (przegląd TELN3 gr. 2): okno tygodni „Dotknij dnia – wybierzesz jego tydzień.”, oś – „+ Blok” na początku planu dnia', async () => {
    await mount(createElement(DaysDialog, { title: 'Skopiuj', verb: 'Skopiuj', today: '2026-11-21', busy: false, onClose: () => undefined, onPick: () => undefined, testId: 'days', unit: 'week' }), true)
    expect(document.body.textContent).toContain('Dotknij dnia – wybierzesz jego tydzień.')
    expect(COMPACT_AXIS_HINT).toBe('Nowy blok: „+ Blok” na początku planu dnia.')
  })
})
