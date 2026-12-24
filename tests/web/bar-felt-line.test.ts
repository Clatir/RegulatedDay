/**
 * „Jak poszło: <nazwa>?” in the bar (D911, T5063): its „×” is read „Pomiń” (not „Zamknij” of the phone's line of the connection); in a quiet mode the
 * question and its lines after an answer always wait in „⋯” – never in the only row beside the session's countdown. D928 (T5172): „jak zwykle”
 * looks chosen.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Bar } from '@renderer/widget/Bar'
import { barLines, FELT_SKIP_LABEL, feltAskText, noFolderView, type BarLine, type WidgetView } from '@shared/widget'

const ask: BarLine = {
  id: 'felt:2026-10-21:a',
  text: feltAskText('Pisanie'),
  actions: [
    { id: 'lighter', label: 'lżej' },
    { id: 'usual', label: 'jak zwykle', chosen: 'default', aria: 'jak zwykle (domyślnie)' },
    { id: 'heavier', label: 'ciężej' },
    { id: 'skip', label: '×', aria: FELT_SKIP_LABEL }
  ],
  dot: false
}
const view = (lines: BarLine[]): WidgetView => ({ ...noFolderView(), day: '2026-10-21', lines, block: null, requests: { people: [], running: null, interrupted: null } })
/** The tag of the button with test id `id` in the markup. */
const button = (out: string, id: string): string => new RegExp(`<button[^>]*data-testid="${id}"[^>]*>`).exec(out)?.[0] ?? ''

describe('„Jak poszło?” w pasku (D911)', () => {
  it('D928 (T5173): wyróżniona odpowiedź wygląda na wybraną (`data-chosen`, tło wybranego – także pod kursorem, wtedy obwódka akcentu), bez `aria-pressed` – klik zapisuje, nie zdejmuje; czytana z „(domyślnie)” / „(wybrane)”', () => {
    for (const mode of ['desktop', 'panel', 'main'] as const) {
      const out = renderToStaticMarkup(createElement(Bar, { view: view([ask]), mode }))
      const usual = button(out, 'bar-act-felt-usual')
      expect(usual).toContain('data-chosen="default"')
      expect(usual).not.toContain('aria-pressed')
      expect(usual).toContain('aria-label="jak zwykle (domyślnie)"')
      expect(usual).toMatch(/class="[^"]*\bbg-accent-soft\b/)
      // Under the cursor it stays told apart from the others (theirs – `hover:bg-hover`): its fill kept, a border of the accent (T5153).
      expect(usual).not.toMatch(/class="[^"]*\bhover:bg-hover\b/)
      expect(usual).toMatch(/class="[^"]*hover:border-accent/)
      // Only the look: its label stays the answer's word – no „domyślnie” on the bar (no room).
      expect(out).toMatch(/data-testid="bar-act-felt-usual"[^>]*>jak zwykle<\/button>/)
      for (const k of ['lighter', 'heavier']) {
        expect(button(out, `bar-act-felt-${k}`)).not.toContain('data-chosen')
        expect(button(out, `bar-act-felt-${k}`)).not.toMatch(/class="[^"]*\bbg-accent-soft\b/)
      }
    }
    // Asked again by „Zmień”: the block's own rating.
    const again: BarLine = { ...ask, actions: [{ id: 'lighter', label: 'lżej', chosen: 'own', aria: 'lżej (wybrane)' }, { id: 'usual', label: 'jak zwykle' }, { id: 'heavier', label: 'ciężej' }, ask.actions[3]!] }
    const out = renderToStaticMarkup(createElement(Bar, { view: view([again]), mode: 'desktop' }))
    expect(button(out, 'bar-act-felt-lighter')).toContain('data-chosen="own"')
    expect(button(out, 'bar-act-felt-lighter')).toContain('aria-label="lżej (wybrane)"')
    expect(button(out, 'bar-act-felt-usual')).not.toContain('data-chosen')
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

  it('D1067: „Jak minął dzień?” w trybach cichych też pod „⋯”; D1097: „Dzień zamknięty · … · Cofnij” – na widoku', () => {
    const day = { id: 'dayFelt:2026-10-21', text: 'Jak minął dzień?', actions: [{ id: 'lighter', label: 'lżej' }], dot: false }
    const closed = { id: 'dayClosed:2026-10-21', text: 'Dzień zamknięty · lżej', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }
    expect(barLines([day], true)).toEqual({ shown: [], extra: [day] })
    // The close takes blocks „według planu” with it (D1097): its „Cofnij” never waits in „⋯”.
    expect(barLines([ask, closed], true)).toEqual({ shown: [closed], extra: [ask] })
    expect(barLines([day], false)).toEqual({ shown: [day], extra: [] })
  })
})
