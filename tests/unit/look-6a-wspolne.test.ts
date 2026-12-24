/**
 * Wspólne elementy i ekrany w stylu 6a (strumień A2a, T5750–T5769): przycisk główny = pełny akcent z tekstem on-accent (kontrast po najechaniu i po
 * wyłączeniu w obu trybach, ciemny przy każdej jasności), nakładki bez czerni, brak cieni i kolorów z kodu w kodzie wspólnym i ekranach.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BRIGHTNESS_STEPS } from '@shared/machine'
import { contrast, contrastPairs } from '@shared/theme'

const css = readFileSync('src/renderer/styles/index.css', 'utf8')
const rule = (selector: string): string => {
  const at = css.indexOf(`${selector} {`)
  expect(at, selector).toBeGreaterThanOrEqual(0)
  return css.slice(at, css.indexOf('}', at))
}

describe('przycisk główny (T5750)', () => {
  it('.btn-accent: pełny akcent, tekst on-accent, 600 – nie miękkie tło', () => {
    const r = rule('.btn-accent,\n  .btn-accent[aria-pressed=\'true\']')
    expect(r).toContain('background: var(--color-accent)')
    expect(r).toContain('color: var(--color-on-accent)')
    expect(r).toContain('font-weight: 600')
    expect(r).not.toContain('lamp')
  })

  it('wyłączony: nie wygląda na aktywny – tło najechania, tekst przygaszony, mocna linia, bez krycia akcentu (T5872)', () => {
    const r = rule(".btn-accent:disabled,\n  .btn-accent[aria-pressed='true']:disabled")
    expect(r).toContain('background: var(--color-hover)')
    expect(r).toContain('color: var(--color-muted)')
    expect(r).toContain('border-color: var(--color-line-strong)')
    expect(r).toContain('opacity: 1')
    expect(r).not.toContain('var(--color-accent)')
  })

  it('klawisz na przycisku głównym („Zamknij dzień … Ctrl+Enter”, D1097) ma kolor tekstu przycisku, nie przygaszony', () => {
    const r = rule('.btn-accent:not(:disabled) .kbd')
    expect(r).toContain('color: inherit')
    expect(r).not.toContain('var(--color-muted)')
  })

  it('kontrast: zwykły, po najechaniu i wyłączony ≥ 4,5 : 1 w obu trybach (ciemny przy każdej jasności)', () => {
    for (const [theme, steps] of [['light', [1]], ['dark', BRIGHTNESS_STEPS]] as const)
      for (const step of steps) {
        const pairs = contrastPairs(theme, step)
        for (const name of ['przycisk główny', 'przycisk główny po najechaniu', 'przycisk główny wyłączony']) {
          const p = pairs.find((x) => x.name === name)
          expect(p, `${name} (${theme}, ${step})`).toBeDefined()
          expect(contrast(p!.text, p!.bg), `${name} (${theme}, ${step})`).toBeGreaterThanOrEqual(4.5)
        }
      }
  })

  it('wyłączona pozycja wyboru (Segmented): tekst przygaszony na tle najechania ≥ 4,5 : 1 (para „tekst przygaszony na wskazany element”)', () => {
    for (const [theme, steps] of [['light', [1]], ['dark', BRIGHTNESS_STEPS]] as const)
      for (const step of steps) {
        const p = contrastPairs(theme, step).find((x) => x.name === 'tekst przygaszony na wskazany element')
        expect(p, `${theme} ${step}`).toBeDefined()
        expect(contrast(p!.text, p!.bg), `${theme} ${step}`).toBeGreaterThanOrEqual(4.5)
      }
  })
})

/** Pliki .tsx z podanych katalogów (poniżej `src/renderer`). */
function sources(dirs: string[]): Array<{ file: string; text: string }> {
  const out: Array<{ file: string; text: string }> = []
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n)
      if (statSync(p).isDirectory()) walk(p)
      else if (p.endsWith('.tsx')) out.push({ file: p.replaceAll('\\', '/'), text: readFileSync(p, 'utf8') })
    }
  }
  for (const d of dirs) walk(join('src/renderer', d))
  return out
}
const A2A = ['components', 'app', 'features/settings', 'features/cases', 'features/templates', 'features/routines', 'features/history', 'features/game', 'features/ritual', 'features/wizard', 'features/help', 'features/search', 'features/allday', 'features/steps', 'features/series', 'features/calibration', 'features/costWizard', 'features/note', 'features/attachments', 'features/calendars']

describe('kod wspólny i ekrany A2a w stylu 6a', () => {
  const files = sources(A2A)
  const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const find = (re: RegExp) => files.filter((f) => re.test(code(f.text))).map((f) => f.file)

  it('bez cieni, czerni i bieli z klas oraz kolorów szesnastkowych', () => {
    expect(find(/\bshadow-(?!\$)|drop-shadow|bg-black|bg-white|text-white|text-black/)).toEqual([])
    expect(find(/['"`]#[0-9a-fA-F]{3,8}['"`]/)).toEqual([])
  })

  it('nakładka okien i arkuszy to .scrim (tło zależne od trybu)', () => {
    expect(find(/bg-black\/\d+/)).toEqual([])
    const dialog = files.find((f) => f.file.endsWith('components/Dialog.tsx'))!.text
    const sheet = files.find((f) => f.file.endsWith('components/sheet.tsx'))!.text
    expect(dialog).toContain('scrim')
    expect(sheet).toContain('scrim')
    expect(css).toContain(".scrim {")
    expect(css).toContain(":root[data-theme='dark'] .scrim")
  })

  it('bez uppercase, rozstrzelenia liter i nieistniejących wag (font-bold) – Inter 400 / 600', () => {
    expect(find(/\buppercase\b|\btracking-(wide|wider|widest)\b|\bfont-bold\b/)).toEqual([])
  })

  it('menu boczne: pozycja wybrana na miękkim akcencie, tło `side`', () => {
    const menu = files.find((f) => f.file.endsWith('app/SideMenu.tsx'))!.text
    expect(menu).toContain('bg-side')
    expect(menu).toContain('bg-accent-soft')
    expect(menu).not.toContain('border-l-2')
  })
})
