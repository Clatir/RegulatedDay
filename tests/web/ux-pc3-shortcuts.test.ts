// @vitest-environment jsdom
/**
 * Lista F1 (UX-PC-3, D998): część „Mysz” (przeciągnięcie po pustej osi, prawy przycisk, Ctrl+klik, dwuklik w nazwę, krawędź) i brakujące
 * F2, Ctrl+C, Ctrl+V – tylko gesty, które działają w kodzie (F2: `tileRename`; Ctrl+C / Ctrl+V: `useBlockClipboard`, `blockPaste`).
 */
import { describe, expect, it } from 'vitest'
import { SHORTCUTS } from '@renderer/lib/shortcuts'

const row = (key: string) => SHORTCUTS.find(([k]) => k === key)?.[1] ?? null

describe('lista skrótów F1 – mysz i brakujące klawisze (UX-PC-3, D998)', () => {
  it('F2, Ctrl+C i Ctrl+V są na liście', () => {
    expect(row('F2')).toContain('nazwę')
    expect(row('Ctrl+C')).toContain('kopiuje')
    expect(row('Ctrl+V')).toContain('wkleja')
  })

  it('część „Mysz” ma osiem gestów (pięć z listy raportu, „Zaparkowane”, D1042, „co tu było?”, D1114, i menu dnia, D1118)', () => {
    const mouse = SHORTCUTS.filter(([k]) => k.startsWith('Mysz') || k === 'Ctrl+klik')
    expect(mouse.map(([k]) => k)).toEqual([
      'Mysz – przeciągnięcie po pustej osi',
      'Mysz – przeciągnięcie bloku z „Zaparkowanych”',
      'Mysz – prawy przycisk na bloku',
      'Mysz – prawy przycisk na dniu',
      'Ctrl+klik',
      'Mysz – dwuklik w nazwę bloku',
      'Mysz – przeciągnięcie krawędzi bloku',
      'Mysz – klik w „co tu było?”'
    ])
  })

  it('Shift+przeciągnięcie (D1117) stoi przy Ctrl+przeciągnięciu i mówi o przycisku w dymku', () => {
    const keys = SHORTCUTS.map(([k]) => k)
    expect(keys.indexOf('Shift+przeciągnięcie')).toBe(keys.indexOf('Ctrl+przeciągnięcie') + 1)
    expect(row('Shift+przeciągnięcie')).toMatch(/resztę dnia.*„Resztę też o…”/)
  })

  it('żadnego gestu bez działania: nie ma podpowiedzi o osi poza listą (D953)', () => {
    expect(SHORTCUTS.some(([k]) => /podpowiedź|zatrzym/i.test(k))).toBe(false)
  })
})
