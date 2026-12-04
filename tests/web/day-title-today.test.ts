// @vitest-environment jsdom
/**
 * D895 (T4651): on the phone the date of the day's heading brings today back with a tap (the heading has no „Dziś” button, D848; the „Dziś”
 * tab tapped again does it too – `tests/mobile/shell-nav.test.ts`); on today's day the tap does nothing. A computer: the date is a text,
 * „Dziś” its own button.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { DayTitle } from '@renderer/features/today/TodayPage'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})

function title(compact: boolean, isToday: boolean, onToday: () => void): HTMLElement {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(DayTitle, { compact, isToday, onToday, children: 'Środa 3.12.2026' })))
  return host.querySelector<HTMLElement>('[data-testid="day-title"]')!
}

describe('data w nagłówku „Dziś” wraca do dziś na telefonie (D895)', () => {
  it('telefon, inny dzień: dotknięcie daty wraca do dziś', () => {
    const onToday = vi.fn()
    const t = title(true, false, onToday)
    expect(t.tagName).toBe('BUTTON')
    expect(t.textContent).toBe('Środa 3.12.2026')
    act(() => t.click())
    expect(onToday).toHaveBeenCalledTimes(1)
  })

  it('telefon, dzisiejszy dzień: dotknięcie nic nie robi', () => {
    const onToday = vi.fn()
    const t = title(true, true, onToday)
    expect((t as HTMLButtonElement).disabled).toBe(true)
    act(() => t.click())
    expect(onToday).not.toHaveBeenCalled()
  })

  it('telefon (D898): data 14,5 px w wierszu 40 px, tylko tak szeroka jak jej tekst – puste miejsce za › należy do wiersza (D900)', () => {
    const t = title(true, false, vi.fn())
    expect(t.className).toContain('text-[14.5px]')
    expect(t.className).toContain('h-[32px]')
    expect(t.className).not.toContain('flex-1')
    // The words are cut by a span inside (T4945): a button that clips would clip its own area of 44 pt (its pseudo-element) too.
    expect(t.className).not.toContain('truncate')
    expect(t.querySelector('span.truncate')).not.toBeNull()
  })

  it('komputer: data to tekst (przycisk „Dziś” obok)', () => {
    const t = title(false, false, vi.fn())
    expect(t.tagName).toBe('SPAN')
  })
})
