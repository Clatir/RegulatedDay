import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BRIGHTNESS_STEPS } from '@shared/machine'
import {
  ALIAS_OF,
  ALIAS_TOKENS,
  barBackground,
  BLOCK_COLORS,
  blockFill,
  blockFillDim,
  categoryFill,
  categoryStrong,
  CHANGED_MARK_PAIR,
  contrast,
  contrastPairs,
  cssVarOf,
  DISABLED_ACTION_OPACITY,
  hexToHsl,
  hslToHex,
  HIDDEN_ICON,
  iconColor,
  isThemePref,
  luminance,
  mix,
  NO_ENERGY_MARK_PAIR,
  POOL_HUE,
  poolColor,
  PRIORITY_COLORS,
  resolveTheme,
  SEASON_COLORS,
  THEME_TOKENS,
  themeColor,
  themeVars,
  toneColor,
  TONES,
  windowBackground,
  type AliasTokens,
  type Theme,
  type ThemeTokens
} from '@shared/theme'

/** Each mode with the brightness steps it has: the light one only 100 %, the dark one every step (D1034). */
const MODES: Array<[Theme, readonly number[]]> = [
  ['light', [1]],
  ['dark', BRIGHTNESS_STEPS]
]
const each = (fn: (theme: Theme, step: number) => void) => {
  for (const [theme, steps] of MODES) for (const step of steps) fn(theme, step)
}

const css = readFileSync(new URL('../../src/renderer/styles/index.css', import.meta.url), 'utf8')

/** The custom properties of the block that begins with `head` (to its first closing brace). */
function block(head: string): Map<string, string> {
  const at = css.indexOf(head)
  expect(at, head).toBeGreaterThanOrEqual(0)
  const body = css.slice(at + head.length, css.indexOf('}', at))
  return new Map([...body.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]))
}

describe('tryb (D1034)', () => {
  it('Systemowy idzie za systemem, Jasny i Ciemny – za sobą; nieznana wartość nie jest wyborem', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(isThemePref('dark')).toBe(true)
    expect(isThemePref('lofi')).toBe(false)
    expect(isThemePref(null)).toBe(false)
  })

  it('tokeny D1030 w obu trybach (tło, panel, linia, tekst, przygaszony, akcent, na akcencie, akcent miękki, ostrzeżenie, niebezpieczeństwo)', () => {
    expect(THEME_TOKENS.light).toMatchObject({ bg: '#F7F5EF', panel: '#FFFFFF', line: '#E4DFD3', fg: '#1E2A22', muted: '#5C655E', accent: '#1F6B4A', onAccent: '#FFFFFF', accentSoft: '#E3EFE7', warn: '#8A6100', danger: '#B4441E' })
    expect(THEME_TOKENS.dark).toMatchObject({ bg: '#121614', panel: '#1A1F1C', line: '#2B322D', fg: '#E4E8E3', muted: '#9DA79F', accent: '#6CC497', onAccent: '#121614', accentSoft: '#1E3428', warn: '#D6A85C', danger: '#F08A6C' })
  })

  it('jasność działa tylko w trybie ciemnym: w jasnym zmienne, wypełnienia i pasek są te same przy każdym stopniu', () => {
    for (const step of BRIGHTNESS_STEPS) {
      expect(themeVars('light', step)).toEqual(themeVars('light', 1))
      expect(blockFill(BLOCK_COLORS[0], 'light', step)).toBe(blockFill(BLOCK_COLORS[0], 'light', 1))
      expect(barBackground('praca', 'none', false, 'light', step)).toBe(barBackground('praca', 'none', false, 'light', 1))
    }
    expect(themeVars('dark', 0.5)['--color-bg']).not.toBe(themeVars('dark', 1)['--color-bg'])
    expect(blockFill(BLOCK_COLORS[0], 'dark', 0.5)).not.toBe(blockFill(BLOCK_COLORS[0], 'dark', 1))
  })

  it('jasność nie zmienia żadnego koloru tekstu – w zmiennych są tylko tła, linie, miękkie tła i wypełnienia grafiki', () => {
    const keys = Object.keys(themeVars('dark', 0.5))
    for (const text of ['fg', 'fgStrong', 'muted', 'dim', 'accent', 'warn', 'danger', 'onAccent'] as const) expect(keys).not.toContain(cssVarOf(text))
    for (const text of ['lamp', 'rose', 'sea'] as const) expect(keys).not.toContain(cssVarOf(text))
  })

  it('tło okien: główne – tło trybu, pasek, panel ikony i „Do Skrzynki” – panel trybu', () => {
    for (const theme of ['light', 'dark'] as const) {
      expect(windowBackground('main', theme)).toBe(THEME_TOKENS[theme].bg)
      for (const kind of ['bar', 'panel', 'quick'] as const) expect(windowBackground(kind, theme)).toBe(THEME_TOKENS[theme].panel)
      expect(themeColor(theme)).toBe(THEME_TOKENS[theme].bg)
    }
    expect(windowBackground('main', 'light')).not.toBe(windowBackground('main', 'dark'))
  })
})

describe('kontrast (Wygląd i nazwy: co najmniej 4,5:1 w obu trybach, w ciemnym przy każdej jasności)', () => {
  for (const [theme, steps] of MODES)
    for (const step of steps)
      it(`${theme === 'light' ? 'jasny' : 'ciemny'}, jasność ${Math.round(step * 100)} %`, () => {
        const bad = contrastPairs(theme, step)
          .map((p) => ({ ...p, ratio: contrast(p.text, p.bg) }))
          .filter((p) => p.ratio < 4.5)
          .map((p) => `${p.name}: ${p.ratio.toFixed(2)}`)
        expect(bad).toEqual([])
      })

  it('nagłówek dzisiejszej kolumny „Tydzień” (miękkie tło akcentu): tekst, przygaszony tekst i każdy akcent mają sprawdzony kontrast (E10)', () => {
    each((theme, step) => {
      const bg = themeVars(theme, step)['--color-accent-soft']!
      const texts = new Set(contrastPairs(theme, step).filter((p) => p.bg === bg).map((p) => p.text))
      const t = THEME_TOKENS[theme]
      for (const c of [t.fg, t.muted, t.accent, t.danger, t.warn, ALIAS_TOKENS[theme].sea]) expect(texts.has(c), `${c} na ${bg} (${theme}, ${step})`).toBe(true)
    })
  })

  it('kolory pul jako tekst (litera i liczba kosztu) mają sprawdzony kontrast na tłach okna', () => {
    each((theme, step) => {
      const pairs = contrastPairs(theme, step)
      for (const pool of Object.keys(POOL_HUE) as Array<keyof typeof POOL_HUE>) {
        const on = pairs.filter((p) => p.text === poolColor(pool, theme))
        expect(on.map((p) => p.bg), `${pool} (${theme}, ${step})`).toContain(themeVars(theme, step)['--color-bg'])
        for (const p of on) expect(contrast(p.text, p.bg), p.name).toBeGreaterThanOrEqual(4.5)
      }
    })
  })

  it('znak „zmieniony” kosztu kafelka (D656, T3084): akcent na tle napisu kosztu – para sprawdzana w obu trybach', () => {
    each((theme, step) => {
      const pair = contrastPairs(theme, step).find((p) => p.name === CHANGED_MARK_PAIR)
      expect(pair, `${theme} ${step}`).toMatchObject({ text: THEME_TOKENS[theme].accent, bg: themeVars(theme, step)['--color-bg'] })
      expect(contrast(pair!.text, pair!.bg)).toBeGreaterThanOrEqual(4.5)
    })
  })

  it('ikonka „nie liczy się do energii” na kafelku (D661): przygaszony tekst na tle napisu kosztu – para sprawdzana w obu trybach', () => {
    each((theme, step) => {
      const pair = contrastPairs(theme, step).find((p) => p.name === NO_ENERGY_MARK_PAIR)
      expect(pair, `${theme} ${step}`).toMatchObject({ text: THEME_TOKENS[theme].muted, bg: themeVars(theme, step)['--color-bg'] })
      expect(contrast(pair!.text, pair!.bg)).toBeGreaterThanOrEqual(4.5)
    })
  })

  it('D1008 (UX-TEL-15): „Dodaj” arkuszy telefonu (włączony i wyłączony), aktywna pozycja dolnego menu i „Kopiuj” – pary w contrastPairs, ≥ 4,5 : 1 w obu trybach', () => {
    each((theme, step) => {
      const pairs = contrastPairs(theme, step)
      for (const name of ['Dodaj – arkusz bloku i Do Skrzynki', 'Dodaj wyłączony – arkusz bloku i Do Skrzynki', 'Dodaj – okienko nowego bloku', 'Dodaj wyłączony – okienko nowego bloku', 'dolne menu – aktywna pozycja', 'Kopiuj', 'Kopiuj włączony', 'przycisk główny']) {
        const pair = pairs.find((p) => p.name === name)
        expect(pair, `${name} (${theme}, ${step})`).toBeDefined()
        expect(contrast(pair!.text, pair!.bg), `${name} (${theme}, ${step})`).toBeGreaterThanOrEqual(4.5)
      }
    })
  })

  it('D1008: krycie wyłączonego „Dodaj” to najmniejsze (co 0,01), które daje 4,5 : 1 w każdym trybie; zmienna w stylach i klasa przycisków je noszą', () => {
    const worst = (theme: Theme, a: number) =>
      Math.min(
        ...(theme === 'dark' ? BRIGHTNESS_STEPS : [1]).flatMap((step) => {
          const v = themeVars(theme, step)
          const soft = v['--color-accent-soft']!
          return [contrast(mix(v['--color-raised']!, THEME_TOKENS[theme].accent, a), mix(v['--color-raised']!, soft, a)), contrast(mix(v['--color-panel']!, THEME_TOKENS[theme].fg, a), mix(v['--color-panel']!, soft, a))]
        })
      )
    for (const theme of ['light', 'dark'] as const) {
      const a = DISABLED_ACTION_OPACITY[theme]
      expect(worst(theme, a), theme).toBeGreaterThanOrEqual(4.5)
      expect(worst(theme, Math.round((a - 0.01) * 100) / 100), theme).toBeLessThan(4.5)
    }
    // The old 45–50 % of the dark look was far below.
    expect(worst('dark', 0.5)).toBeLessThan(4)
    expect(block(':root {').get('--disabled-action')).toBe(String(DISABLED_ACTION_OPACITY.light))
    expect(block(":root[data-theme='dark'] {").get('--disabled-action')).toBe(String(DISABLED_ACTION_OPACITY.dark))
    for (const f of ['src/renderer/features/plan/BlockEditor.tsx', 'src/renderer/features/cases/QuickPhone.tsx']) expect(readFileSync(f, 'utf8'), f).toContain('disabled:opacity-(--disabled-action)')
    // `.btn-accent:disabled` draws its own full-opacity look (T5872): fading it again would drop it below 4.5 : 1 (T5930).
    expect(readFileSync('src/renderer/features/week/NewBlockPopover.tsx', 'utf8')).not.toMatch(/btn-accent[^"]*disabled:opacity/)
  })

  it('okładki kaset (D322) to kolory bloków – napis na nich ma sprawdzony kontrast', () => {
    for (const c of Object.values(SEASON_COLORS)) expect(BLOCK_COLORS).toContain(c)
  })
})

describe('pule i kategorie (D1030)', () => {
  it('pule G · E · B · C: odcienie 210 / 340 / 268 / 175, nasycenie 45 %, jasność 42 % (ciało 32 %) w jasnym i 68 % w ciemnym', () => {
    expect(POOL_HUE).toEqual({ head: 210, emotions: 340, senses: 268, body: 175 })
    for (const theme of ['light', 'dark'] as const) {
      const colors = (Object.keys(POOL_HUE) as Array<keyof typeof POOL_HUE>).map((p) => {
        const c = poolColor(p, theme)
        const { h, s, l } = hexToHsl(c)
        expect(Math.abs(h - POOL_HUE[p]), `${p} ${theme}`).toBeLessThan(2)
        expect(Math.abs(s - 45), `${p} ${theme}`).toBeLessThan(2)
        expect(Math.abs(l - (theme === 'dark' ? 68 : p === 'body' ? 32 : 42)), `${p} ${theme}`).toBeLessThan(1)
        return c
      })
      expect(new Set(colors).size).toBe(4)
    }
  })

  it('ciało przy 42 % miało 2,8 : 1 na jasnych tłach – 32 % to najjaśniejsze (co 1 %), które daje 4,5 : 1 (T5653)', () => {
    const t = THEME_TOKENS.light
    const worst = (c: string) => Math.min(...[t.bg, t.panel, t.hover, t.side, t.accentSoft].map((bg) => contrast(c, bg)))
    expect(worst(poolColor('body', 'light'))).toBeGreaterThanOrEqual(4.5)
    expect(worst(hslToHex(POOL_HUE.body, 45, 33))).toBeLessThan(4.5)
    expect(worst(hslToHex(POOL_HUE.body, 45, 42))).toBeLessThan(3)
  })

  it('kategoria: odcień z koloru użytkownika, nasycenie najwyżej 40 %; mocny 38 % / 70 %, wypełnienie 93 % / 20 % przy 0,6 nasycenia', () => {
    const amber = BLOCK_COLORS[0]
    const { h } = hexToHsl(amber)
    const near = (c: string, want: { h: number; s: number; l: number }) => {
      const got = hexToHsl(c)
      expect(Math.abs(got.h - want.h), c).toBeLessThan(3)
      expect(Math.abs(got.s - want.s), c).toBeLessThan(2)
      expect(Math.abs(got.l - want.l), c).toBeLessThan(1)
    }
    near(categoryStrong(amber, 'light'), { h, s: 40, l: 38 })
    near(categoryStrong(amber, 'dark'), { h, s: 40, l: 70 })
    near(categoryFill(amber, 'light'), { h, s: 40, l: 93 })
    near(categoryFill(amber, 'dark'), { h, s: 24, l: 20 })
    // A grey category stays grey; a colour less saturated than 40 % keeps its own saturation.
    expect(hexToHsl(categoryStrong('#808080', 'light')).s).toBe(0)
    expect(Math.abs(hexToHsl(categoryStrong('#8C9C8C', 'light')).s - hexToHsl('#8C9C8C').s)).toBeLessThan(1.5)
  })

  it('mocny kolor kategorii odcina się od jej wypełnienia, od panelu i od tła (pasek 4 px – grafika, 3 : 1)', () => {
    for (const theme of ['light', 'dark'] as const)
      for (const color of BLOCK_COLORS) {
        const strong = categoryStrong(color, theme)
        for (const bg of [categoryFill(color, theme), THEME_TOKENS[theme].panel, THEME_TOKENS[theme].bg]) expect(contrast(strong, bg), `${color} ${theme}`).toBeGreaterThanOrEqual(3)
      }
  })
})

describe('paski priorytetu (D450)', () => {
  it('cztery różne kolory w każdym trybie; pasek (grafika) odcina się od karty i tła okna co najmniej 3:1', () => {
    each((theme, step) => {
      expect(new Set(Object.values(PRIORITY_COLORS[theme])).size).toBe(4)
      const v = themeVars(theme, step)
      for (const [p, color] of Object.entries(PRIORITY_COLORS[theme]))
        for (const bg of [v['--color-panel']!, v['--color-bg']!, v['--color-raised']!]) expect(contrast(color, bg), `${p} na ${bg} (${theme}, ${step})`).toBeGreaterThanOrEqual(3)
    })
  })

  it('pasek odcina się 3:1 od wypełnienia bloku każdej kategorii – aktywnego i przygaszonego, w obu trybach', () => {
    each((theme, step) => {
      for (const color of BLOCK_COLORS)
        for (const [name, fill] of [['blok', blockFill(color, theme, step)], ['przygaszony blok', blockFillDim(color, theme, step)]] as const)
          for (const [p, prio] of Object.entries(PRIORITY_COLORS[theme])) expect(contrast(prio, fill), `${p} na: ${name} ${color} (${theme}, ${step})`).toBeGreaterThanOrEqual(3)
    })
  })
})

describe('style okna i THEME_TOKENS – jedno źródło (jak w FI)', () => {
  const light = block('@theme static {')
  const dark = block(":root[data-theme='dark'] {")

  it('każdy token ma w styles/index.css tę samą wartość: jasny w @theme, ciemny pod :root[data-theme=dark]', () => {
    for (const key of Object.keys(THEME_TOKENS.light) as Array<keyof ThemeTokens>) {
      expect(light.get(cssVarOf(key))?.toUpperCase(), `${key} jasny`).toBe(THEME_TOKENS.light[key].toUpperCase())
      expect(dark.get(cssVarOf(key))?.toUpperCase(), `${key} ciemny`).toBe(THEME_TOKENS.dark[key].toUpperCase())
    }
  })

  it('stare nazwy (lamp, rose, sea, prio, cutoff – T5651): odwołania do tokenu albo własne wartości obu trybów', () => {
    for (const key of Object.keys(ALIAS_TOKENS.light) as Array<keyof AliasTokens>) {
      const of = ALIAS_OF[key]
      if (of) {
        expect(light.get(cssVarOf(key)), key).toBe(`var(${cssVarOf(of)})`)
        expect(dark.has(cssVarOf(key)), `${key} – ciemny bierze odwołanie`).toBe(false)
      } else {
        expect(light.get(cssVarOf(key))?.toUpperCase(), `${key} jasny`).toBe(ALIAS_TOKENS.light[key].toUpperCase())
        expect(dark.get(cssVarOf(key))?.toUpperCase(), `${key} ciemny`).toBe(ALIAS_TOKENS.dark[key].toUpperCase())
      }
    }
  })

  it('tokeny --color-prio-* mają te same kolory co PRIORITY_COLORS w obu trybach', () => {
    for (const [p, color] of Object.entries(PRIORITY_COLORS.light)) expect(light.get(`--color-prio-${p}`)?.toUpperCase(), p).toBe(color.toUpperCase())
    for (const [p, color] of Object.entries(PRIORITY_COLORS.dark)) expect(dark.get(`--color-prio-${p}`)?.toUpperCase(), p).toBe(color.toUpperCase())
  })

  it('jasność przy 100 % daje w ciemnym te same wartości co style (zmienne na <html> nie zmieniają wyglądu przy pełnej jasności)', () => {
    for (const [k, v] of Object.entries(themeVars('dark', 1))) {
      const want = dark.get(k) ?? light.get(k)
      // An alias in the dark mode takes the dark token by its reference.
      const of = want?.match(/^var\((--[a-z0-9-]+)\)$/)?.[1]
      expect((of ? (dark.get(of) ?? light.get(of)) : want)?.toUpperCase(), k).toBe(v.toUpperCase())
    }
  })

  it('6a: Inter (cyfry tabelaryczne, bez drugiej czcionki), font-medium rysuje 600, color-scheme według trybu, bez literałów lampki', () => {
    const theme = block('@theme {')
    expect(theme.get('--font-sans')).toBe("'Inter', system-ui, 'Segoe UI', sans-serif")
    expect(theme.get('--font-mono')).toBe(theme.get('--font-sans'))
    expect(theme.get('--font-weight-medium')).toBe('600')
    expect(css).toMatch(/:root \{\s*\/\*[^*]*\*\/\s*color-scheme: light;/)
    expect(css).toMatch(/:root\[data-theme='dark'\] \{\s*color-scheme: dark;/)
    expect(css).toMatch(/\.num \{[^}]*font-variant-numeric: tabular-nums/)
    expect(css).toMatch(/\.font-mono \{[^}]*font-variant-numeric: tabular-nums/)
    expect(css).not.toMatch(/242 182 109|#f2b66d|#211b23|#2b232e|Outfit|DM Mono/i)
  })
})

describe('kolor paska i ikony', () => {
  it('kroki 15 · 5 · 0 min zmieniają kolor, a cisza tylko go przyciemnia', () => {
    for (const tone of Object.keys(TONES) as Array<keyof typeof TONES>) {
      const steps = (['none', 'warm', 'five', 'zero'] as const).map((w) => toneColor(tone, w))
      expect(new Set(steps).size).toBe(4)
      expect(iconColor(tone, 'five', true, false)).not.toBe(toneColor(tone, 'five'))
    }
  })

  it('ukryty widget: ikona szara bez kroków', () => {
    expect(iconColor('praca', 'zero', false, true)).toBe(HIDDEN_ICON)
    expect(iconColor('wolne', 'none', true, true)).toBe(HIDDEN_ICON)
  })

  it('tło paska: ton cienko na panelu trybu – jasne w jasnym, ciemne w ciemnym (D1035)', () => {
    const light = barBackground('praca', 'none', false, 'light')
    const dark = barBackground('praca', 'none', false, 'dark')
    expect(contrast(light, THEME_TOKENS.light.panel)).toBeLessThan(1.5)
    expect(contrast(dark, THEME_TOKENS.dark.panel)).toBeLessThan(1.5)
    expect(luminance(light)).toBeGreaterThan(0.5)
    expect(luminance(dark)).toBeLessThan(0.1)
    expect(light).not.toBe(dark)
  })
})
