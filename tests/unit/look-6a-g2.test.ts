/**
 * Poprawki po przeglądzie rewampu 6a, grupa G2 (T5870–T5879): tekst nie dziedziczy `nowrap` z kontenerów `.num`, fokus rysowany w grupie, która przycina,
 * wskazanie w menu kontekstowym i bocznym różni się od tła w obu trybach, wyłączona grupa paska pulpitu jest przygaszona, kod w notatce ma własne tło.
 * (Działanie w przeglądarce – `tests/e2e-mobile/look-g2.spec.ts`; tu reguły ze źródeł.)
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ALIAS_TOKENS, THEME_TOKENS, type Theme } from '@shared/theme'

const read = (f: string) => readFileSync(f, 'utf8')
const css = read('src/renderer/styles/index.css')
const text = read('src/renderer/styles/text.css')
const THEMES: Theme[] = ['light', 'dark']

/** The colour a class name such as `bg-hover` or `raised` stands for in a mode. */
function token(theme: Theme, name: string): string {
  const all = { ...THEME_TOKENS[theme], ...ALIAS_TOKENS[theme] } as Record<string, string>
  const key = name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
  expect(all[key], `${name} (${theme})`).toBeDefined()
  return all[key]!.toLowerCase()
}
/** The rule of a selector in a stylesheet (the text up to its closing brace). */
function rule(sheet: string, selector: string): string {
  const at = sheet.indexOf(`${selector} {`)
  expect(at, selector).toBeGreaterThanOrEqual(0)
  return sheet.slice(at, sheet.indexOf('}', at))
}

describe('tekst i liczby (D1031): nowrap tylko na całościach (T5870)', () => {
  it('`.num` z elementami w środku (okno, pudełko ze zdaniami) nie dostaje `white-space: nowrap`; liczba i `[data-whole]` tak', () => {
    const nowrap = text.split('}').filter((b) => b.includes('white-space: nowrap'))
    expect(nowrap).toHaveLength(1)
    expect(nowrap[0]).toContain('[data-whole]')
    expect(nowrap[0]).toContain('.num:not(:has(*))')
    expect(text).not.toMatch(/(^|\n)\s*\.num,\s*\n\s*\[data-whole\]/)
  })

  it('reguła stoi w warstwie, więc `whitespace-normal` na elemencie ją przebija', () => {
    expect(text).toMatch(/@layer components\s*\{/)
  })
})

describe('fokus 2 px w grupie, która przycina (T5871)', () => {
  it('dziecko grupy radiowej i kontenera z `overflow` ma obrys wewnątrz (ujemny odstęp), reszta – na zewnątrz', () => {
    expect(rule(css, ':focus-visible')).toContain('outline-offset: 2px')
    const inside = css.slice(css.indexOf("[role='radiogroup'] > :focus-visible"))
    const r = inside.slice(0, inside.indexOf('}'))
    expect(r).toContain('.overflow-hidden')
    expect(r).toContain('outline-offset: -2px')
  })
})

describe('wskazanie różni się od tła, na którym stoi (T5873)', () => {
  const classesOf = (file: string, variant: RegExp): string[] => [...read(file).matchAll(variant)].map((m) => m[1]!)

  it('menu kontekstowe: pozycja z fokusem, z otwartym podmenu i dotknięta w arkuszu – nie w kolorze panelu (`raised` = `panel` w 6a)', () => {
    const src = read('src/renderer/components/ContextMenu.tsx')
    const used = new Set([...src.matchAll(/(?:focus:|active:|open && ')bg-([a-z-]+)/g)].map((m) => m[1]!))
    expect([...used].sort()).toEqual(['hover'])
    for (const theme of THEMES) expect(token(theme, 'hover'), theme).not.toBe(token(theme, 'panel'))
  })

  it('menu boczne: najechanie – inny kolor niż tło menu (`side` = `hover` w jasnym)', () => {
    const hovers = classesOf('src/renderer/app/SideMenu.tsx', /hover:bg-([a-z-]+)/g)
    expect(hovers.length).toBeGreaterThanOrEqual(3)
    for (const h of hovers) for (const theme of THEMES) expect(token(theme, h), `${h} (${theme})`).not.toBe(token(theme, 'side'))
    // Chosen item (T5753: accent-soft + 600) stays.
    expect(read('src/renderer/app/SideMenu.tsx')).toContain("'bg-accent-soft font-medium text-fg'")
  })

  it('kod w notatce (w linii i blok) ma tło inne niż pole notatki w obu trybach', () => {
    const noteBg = /--color-([a-z-]+)/.exec(rule(css, '.rd-note').match(/background: var\(--color-[a-z-]+\)/)?.[0] ?? '')![1]!
    for (const sel of ['.rd-note code', '.rd-note pre']) {
      const bg = /background: var\(--color-([a-z-]+)\)/.exec(rule(css, sel))![1]!
      for (const theme of THEMES) expect(token(theme, bg), `${sel} (${theme})`).not.toBe(token(theme, noteBg))
    }
  })
})

describe('wyłączone: przycisk główny i grupa ustawień paska (T5872, T5876)', () => {
  it('grupa paska przy wyłączonym pasku – krycie 60 %, a nie 0,91 jak pojedynczy „Dodaj”', () => {
    const src = read('src/renderer/features/settings/MachineSections.tsx')
    expect(src).toContain("off && 'opacity-60'")
    expect(src).not.toContain("off && 'opacity-(--disabled-action)'")
  })

  it('kropki mapy miejsca paska nie reagują na najechanie, gdy są wyłączone', () => {
    expect(read('src/renderer/features/settings/BarPlaceMap.tsx')).toContain('enabled:hover:bg-line')
  })
})
