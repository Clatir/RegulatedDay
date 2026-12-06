import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BRIGHTNESS_STEPS } from '@shared/machine'
import { BLOCK_COLORS, blockFill, blockFillDim, CHANGED_MARK_PAIR, contrast, contrastPairs, DISABLED_ACTION_OPACITY, iconColor, mix, NO_ENERGY_MARK_PAIR, PALETTE, PRIORITY_COLORS, SEASON_COLORS, themeVars, toneColor, TONES, HIDDEN_ICON } from '@shared/theme'

describe('kontrast (Wygląd i nazwy: co najmniej 4,5:1 przy każdej jasności)', () => {
  for (const step of BRIGHTNESS_STEPS) {
    it(`jasność ${Math.round(step * 100)} %`, () => {
      const bad = contrastPairs(step)
        .map((p) => ({ ...p, ratio: contrast(p.text, p.bg) }))
        .filter((p) => p.ratio < 4.5)
        .map((p) => `${p.name}: ${p.ratio.toFixed(2)}`)
      expect(bad).toEqual([])
    })
  }

  it('nagłówek dzisiejszej kolumny „Tydzień” (miękkie tło lampki): tekst, przygaszony tekst i każdy akcent mają sprawdzony kontrast (E10)', () => {
    for (const step of BRIGHTNESS_STEPS) {
      const bg = themeVars(step)['--color-lamp-soft']!
      const texts = new Set(contrastPairs(step).filter((p) => p.bg === bg).map((p) => p.text))
      for (const t of [PALETTE.text, PALETTE.muted, PALETTE.lamp, PALETTE.rose, PALETTE.sea]) expect(texts.has(t), `${t} na ${bg} przy ${step}`).toBe(true)
    }
  })

  it('znak „zmieniony” kosztu kafelka (D656, T3084): lampka na tle napisu kosztu – para sprawdzana przy każdej jasności', () => {
    for (const step of BRIGHTNESS_STEPS) {
      const pair = contrastPairs(step).find((p) => p.name === CHANGED_MARK_PAIR)
      expect(pair, `przy ${step}`).toMatchObject({ text: PALETTE.lamp, bg: themeVars(step)['--color-bg'] })
      expect(contrast(pair!.text, pair!.bg)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('ikonka „nie liczy się do energii” na kafelku (D661): przygaszony tekst na tle napisu kosztu – para sprawdzana przy każdej jasności', () => {
    for (const step of BRIGHTNESS_STEPS) {
      const pair = contrastPairs(step).find((p) => p.name === NO_ENERGY_MARK_PAIR)
      expect(pair, `przy ${step}`).toMatchObject({ text: PALETTE.muted, bg: themeVars(step)['--color-bg'] })
      expect(contrast(pair!.text, pair!.bg)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('D1008 (UX-TEL-15): „Dodaj” arkuszy telefonu (włączony i wyłączony), aktywna pozycja dolnego menu i „Kopiuj” – pary w contrastPairs, ≥ 4,5 : 1 przy każdej jasności', () => {
    for (const step of BRIGHTNESS_STEPS) {
      const pairs = contrastPairs(step)
      for (const name of ['Dodaj – arkusz bloku i Do Skrzynki', 'Dodaj wyłączony – arkusz bloku i Do Skrzynki', 'Dodaj – okienko nowego bloku', 'Dodaj wyłączony – okienko nowego bloku', 'dolne menu – aktywna pozycja', 'Kopiuj', 'Kopiuj włączony']) {
        const pair = pairs.find((p) => p.name === name)
        expect(pair, `${name} przy ${step}`).toBeDefined()
        expect(contrast(pair!.text, pair!.bg), `${name} przy ${step}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('D1008: wyłączony „Dodaj” przy dawnych 45–50 % krycia miał 2,6–3,7 : 1 – stała krycia jest tym, co daje 4,5 : 1, a klasa przycisków ją nosi', () => {
    const v = themeVars(1)
    const at = (a: number, text: string, under: string) => contrast(mix(under, text, a), mix(under, v['--color-lamp-soft']!, a))
    expect(at(0.45, PALETTE.lamp, v['--color-raised']!)).toBeLessThan(3)
    expect(at(0.5, PALETTE.text, v['--color-panel']!)).toBeLessThan(4)
    expect(at(DISABLED_ACTION_OPACITY, PALETTE.lamp, v['--color-raised']!)).toBeGreaterThanOrEqual(4.5)
    const cls = `disabled:opacity-${Math.round(DISABLED_ACTION_OPACITY * 100)}`
    for (const f of ['src/renderer/features/plan/BlockEditor.tsx', 'src/renderer/widget/QuickApp.tsx', 'src/renderer/features/week/NewBlockPopover.tsx']) expect(readFileSync(f, 'utf8'), f).toContain(cls)
  })

  it('okładki kaset (D322) to kolory bloków – napis na nich ma sprawdzony kontrast', () => {
    for (const c of Object.values(SEASON_COLORS)) expect(BLOCK_COLORS).toContain(c)
  })
})

describe('paski priorytetu (D450)', () => {
  it('cztery różne kolory z palety motywu; pasek (grafika) odcina się od karty i tła okna co najmniej 3:1 przy każdej jasności', () => {
    expect(new Set(Object.values(PRIORITY_COLORS)).size).toBe(4)
    for (const step of BRIGHTNESS_STEPS) {
      const v = themeVars(step)
      for (const [p, color] of Object.entries(PRIORITY_COLORS))
        for (const bg of [v['--color-panel']!, v['--color-bg']!, v['--color-raised']!]) expect(contrast(color, bg), `${p} na ${bg} przy ${step}`).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('paski priorytetu na kafelku bloku i jedno źródło kolorów (D450)', () => {
  it('pasek odcina się 3:1 od wypełnienia bloku każdej kategorii – aktywnego i przygaszonego, przy każdej jasności (kolor pasków bywa kolorem kategorii: rozdziela je odstęp 2 px w tle kafelka)', () => {
    for (const step of BRIGHTNESS_STEPS)
      for (const block of BLOCK_COLORS)
        for (const [name, fill] of [['blok', blockFill(block, step)], ['przygaszony blok', blockFillDim(block, step)]] as const)
          for (const [p, color] of Object.entries(PRIORITY_COLORS)) expect(contrast(color, fill), `${p} na: ${name} ${block} przy ${step}`).toBeGreaterThanOrEqual(3)
  })

  it('tokeny --color-prio-* w styles/index.css mają te same kolory co PRIORITY_COLORS (jedno źródło)', () => {
    const css = readFileSync(new URL('../../src/renderer/styles/index.css', import.meta.url), 'utf8')
    for (const [p, color] of Object.entries(PRIORITY_COLORS)) expect(new RegExp(`--color-prio-${p}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(css)?.[1]?.toUpperCase(), p).toBe(color.toUpperCase())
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
})
