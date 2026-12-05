/**
 * „Jak poszło: <nazwa>?” in the bar (D911, T5063): its „×” is read „Pomiń” (not „Zamknij” of the phone's line of the connection); in a quiet mode the
 * question and its lines after an answer always wait in „⋯” – never in the only row beside the session's countdown. D928 (T5172): „jak zwykle”
 * looks chosen.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Bar, barLines } from '@renderer/widget/Bar'
import { FELT_SKIP_LABEL, feltAskText, noFolderView, type BarLine, type WidgetView } from '@shared/widget'

const ask: BarLine = {
  id: 'felt:2026-10-21:a',
  text: feltAskText('Pisanie'),
  actions: [
    { id: 'lighter', label: 'lżej' },
    { id: 'usual', label: 'jak zwykle', pressed: true, aria: 'jak zwykle (domyślnie)' },
    { id: 'heavier', label: 'ciężej' },
    { id: 'skip', label: '×', aria: FELT_SKIP_LABEL }
  ],
  dot: false
}
const view = (lines: BarLine[]): WidgetView => ({ ...noFolderView(), day: '2026-10-21', lines, block: null, requests: { people: [], running: null, interrupted: null } })
/** The tag of the button with test id `id` in the markup. */
const button = (out: string, id: string): string => new RegExp(`<button[^>]*data-testid="${id}"[^>]*>`).exec(out)?.[0] ?? ''

describe('„Jak poszło?” w pasku (D911)', () => {
  it('D928: „jak zwykle” wygląda na wybrany (aria-pressed, wygląd wciśniętego), czytany „jak zwykle (domyślnie)”; inne odpowiedzi – nie', () => {
    for (const mode of ['desktop', 'panel', 'main'] as const) {
      const out = renderToStaticMarkup(createElement(Bar, { view: view([ask]), mode }))
      const usual = button(out, 'bar-act-felt-usual')
      expect(usual).toContain('aria-pressed="true"')
      expect(usual).toContain('aria-label="jak zwykle (domyślnie)"')
      expect(usual).toMatch(/class="[^"]*\bbg-raised\b/)
      // Only the look: its label stays the answer's word – no „domyślnie” on the bar (no room).
      expect(out).toMatch(/data-testid="bar-act-felt-usual"[^>]*>jak zwykle<\/button>/)
      for (const k of ['lighter', 'heavier']) {
        expect(button(out, `bar-act-felt-${k}`)).not.toContain('aria-pressed')
        expect(button(out, `bar-act-felt-${k}`)).not.toMatch(/class="[^"]*\bbg-raised\b/)
      }
    }
  })

  it('„×” pytania czyta się „Pomiń”; odpowiedzi stoją jako przyciski linii', () => {
    const out = renderToStaticMarkup(createElement(Bar, { view: view([ask]), mode: 'desktop' }))
    expect(out).toContain('Jak poszło: Pisanie?')
    expect(out).toMatch(/aria-label="Pomiń"[^>]*data-testid="bar-act-felt-skip"|data-testid="bar-act-felt-skip"[^>]*aria-label="Pomiń"/)
    for (const k of ['lighter', 'usual', 'heavier']) expect(out).toContain(`data-testid="bar-act-felt-${k}"`)
    expect(out).not.toContain('aria-label="Zamknij"')
  })

  it('w ciszy pytanie i linie po odpowiedzi zawsze w „⋯”; poza ciszą – jak inne linie', () => {
    const q = { id: 'next:2026-10-21:a:1', text: 'Dalej?', actions: [], dot: true }
    const said = { id: 'feltSaid:2026-10-21:a', text: 'Pisanie: lżej', actions: [{ id: 'change', label: 'Zmień' }], dot: false }
    const skip = { id: 'feltSkip:2026-10-21:a', text: 'Bez oceny – zapytam w rytuale.', actions: [{ id: 'rate', label: 'Oceń jednak' }], dot: false }
    expect(barLines([ask], true)).toEqual({ shown: [], extra: [ask] })
    expect(barLines([q, said], true)).toEqual({ shown: [q], extra: [said] })
    expect(barLines([skip], true)).toEqual({ shown: [], extra: [skip] })
    expect(barLines([q, ask], false)).toEqual({ shown: [q, ask], extra: [] })
  })
})
