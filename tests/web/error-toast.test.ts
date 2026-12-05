/**
 * T5203: every red toast leaves a trace in main.log – the window says it to its console with a mark (the main process writes the line): the
 * screen and the words, the same words at most once a second; an ordinary toast says nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { ERROR_TOAST_MARK } from '@shared/errorToast'
import { closeToast, toast, useUi } from '@renderer/store/ui'

let warn: MockInstance<typeof console.warn>
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(Date.parse('2026-12-04T12:00:00Z'))
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  useUi.setState({ page: 'today', toasts: [] })
})
afterEach(() => {
  for (const t of useUi.getState().toasts) closeToast(t.id)
  warn.mockRestore()
  vi.useRealTimers()
})

const marked = () => warn.mock.calls.map((c) => String(c[0])).filter((m) => m.startsWith(ERROR_TOAST_MARK))

describe('ślad czerwonego dymka (T5203)', () => {
  it('`error` – jedno console.warn ze znacznikiem, ekranem i tekstem; `info` i `success` – nic', () => {
    expect(ERROR_TOAST_MARK).toBe('[rd-dymek]')
    toast('tego wiersza już nie ma', 'error')
    toast('Zapisano', 'info')
    toast('Gotowe', 'success')
    expect(marked()).toEqual(['[rd-dymek] today: tego wiersza już nie ma'])
    useUi.setState({ page: 'calendar' })
    toast('Nie zapisano: brak folderu', 'error', 4000, undefined, true)
    expect(marked().at(-1)).toBe('[rd-dymek] calendar: Nie zapisano: brak folderu')
  })

  it('konsola okna nie słyszy treści rekordów (T5208): nazwa w cudzysłowach i ścieżka zamaskowane już w oknie', () => {
    toast('Nie zapisano: rutyny „Poranek” już nie ma.', 'error')
    toast('nie można zapisać C:\\Users\\Jan\\RD\\rd.json', 'error')
    expect(marked()).toEqual(['[rd-dymek] today: Nie zapisano: rutyny „…” już nie ma.', '[rd-dymek] today: nie można zapisać <ścieżka>'])
    // The toast itself says the words as they were.
    expect(useUi.getState().toasts.map((t) => t.text)).toContain('Nie zapisano: rutyny „Poranek” już nie ma.')
  })

  it('ten sam tekst najwyżej raz na sekundę; inny tekst – od razu', () => {
    toast('x', 'error')
    toast('x', 'error')
    toast('y', 'error')
    expect(marked()).toEqual(['[rd-dymek] today: x', '[rd-dymek] today: y'])
    vi.advanceTimersByTime(999)
    toast('x', 'error')
    expect(marked()).toHaveLength(2)
    vi.advanceTimersByTime(1)
    toast('x', 'error')
    expect(marked()).toHaveLength(3)
  })

  it('zegar ścienny cofnięty (zmiana czasu, synchronizacja): ten sam tekst ponad sekundę później na zegarze monotonicznym – znowu w logu', () => {
    const mono = vi.spyOn(performance, 'now').mockReturnValue(50_000)
    try {
      toast('zegar cofnięty', 'error')
      // An hour back on the wall clock, 1.5 s on the monotonic one: `Date.now()` would keep the trace quiet for that hour.
      vi.setSystemTime(Date.now() - 3_600_000)
      mono.mockReturnValue(51_500)
      toast('zegar cofnięty', 'error')
      expect(marked()).toEqual(['[rd-dymek] today: zegar cofnięty', '[rd-dymek] today: zegar cofnięty'])
    } finally {
      mono.mockRestore()
    }
  })
})
