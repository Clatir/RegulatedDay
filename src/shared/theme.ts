// adapted from FI src/shared/theme.ts @ 9b7fb8c
/**
 * The look 6a „Bliźniak z kategorią” (D1030, spec „Wygląd i nazwy”) in one place: the light and the dark mode (D1034) under
 * the names the classes of the windows have had (`bg-panel`, `text-muted`…) plus 6a's own (`warn`, `danger`, `on-accent`,
 * `tint`, `side`, `selected`), the old names of „Pokój lo-fi” as aliases (`lamp` – the accent, `rose` – the danger, `sea` – a
 * quiet second colour, T5651), the pools' and the categories' colours by mode, the colours of the bar and the icon, and the
 * brightness slider. The windows' styles (`renderer/styles/index.css`) carry the same values – a test compares them; the main
 * process takes the windows' ground from here.
 *
 * Brightness (50–100 %) works only in the dark mode (D1034): it darkens the backgrounds, lines, graphics and accent fills –
 * never a text colour – so every text keeps a contrast of at least 4.5:1 at every step (tests/unit/theme.test.ts checks each
 * pair in both modes, the dark one at each step).
 */
import type { AllDayColor } from './model/allDay'
import type { Pool } from './model/categories'

// ------------------------------------------------------------------ the mode

/** This computer's choice (Ustawienia → Ten komputer → „Tryb”, D1034); the phone always follows the system. */
export const THEME_PREFS = ['system', 'light', 'dark'] as const
export type ThemePref = (typeof THEME_PREFS)[number]
export type Theme = 'light' | 'dark'

export const THEME_PREF_LABEL: Record<ThemePref, string> = { system: 'Systemowy', light: 'Jasny', dark: 'Ciemny' }

export const isThemePref = (v: unknown): v is ThemePref => typeof v === 'string' && (THEME_PREFS as readonly string[]).includes(v)

/** The mode drawn: „Systemowy” – the system's, the other two – themselves. */
export const resolveTheme = (pref: ThemePref, systemDark: boolean): Theme => (pref === 'system' ? (systemDark ? 'dark' : 'light') : pref)

// ------------------------------------------------------------------ the tokens

export interface ThemeTokens {
  /** The window's ground. */
  bg: string
  /** The panels, cards and fields (6a „surface”). */
  panel: string
  /** A raised surface – a button, the active block (= the surface). */
  raised: string
  /** The row under the pointer. */
  hover: string
  /** The lines of 1 px, the tracks of the bars. */
  line: string
  /** A field's and a button's edge – a step stronger than the line. */
  lineStrong: string
  fg: string
  /** The strong text (= the text: 6a has one). */
  fgStrong: string
  /** The descriptions and labels. */
  muted: string
  /** The dimmed text – still at least 4.5 : 1 on every surface (it is read). */
  dim: string
  /** The one accent (green); the line „teraz” (D1030). */
  accent: string
  /** The accent's soft ground. */
  accentSoft: string
  /** A warning – ochre, never the accent (D1030); a value at the reserve or below (D1031). */
  warn: string
  /** Over the plan, past its term, an error. */
  danger: string
  /** A text on the accent (the main button, a badge). */
  onAccent: string
  /** The marked band (= the accent's soft ground). */
  tint: string
  /** The side menu. */
  side: string
  /** The selected row. */
  selected: string
}

export const THEME_TOKENS: Readonly<Record<Theme, Readonly<ThemeTokens>>> = {
  light: {
    bg: '#F7F5EF',
    panel: '#FFFFFF',
    raised: '#FFFFFF',
    hover: '#F1EEE6',
    line: '#E4DFD3',
    lineStrong: '#D3CCBD',
    fg: '#1E2A22',
    fgStrong: '#1E2A22',
    muted: '#5C655E',
    dim: '#646B65',
    accent: '#1F6B4A',
    accentSoft: '#E3EFE7',
    warn: '#8A6100',
    danger: '#B4441E',
    onAccent: '#FFFFFF',
    tint: '#E3EFE7',
    side: '#F1EEE6',
    selected: '#F1EEE6'
  },
  dark: {
    bg: '#121614',
    panel: '#1A1F1C',
    raised: '#1A1F1C',
    hover: '#232A25',
    line: '#2B322D',
    lineStrong: '#3A433C',
    fg: '#E4E8E3',
    fgStrong: '#E4E8E3',
    muted: '#9DA79F',
    dim: '#8F9991',
    accent: '#6CC497',
    accentSoft: '#1E3428',
    warn: '#D6A85C',
    danger: '#F08A6C',
    onAccent: '#121614',
    tint: '#1E3428',
    side: '#161B18',
    selected: '#232A25'
  }
}

/**
 * The names of „Pokój lo-fi” the classes still use (~300 places, T5651) – in the style sheet the pure ones are references
 * (`--color-lamp: var(--color-accent)`), the rest values of their own. `sea` is a quiet blue-grey second colour (links, the
 * third priority, the second accent of the charts – T5652); `*Fill` – the same colour as a graphic, dimmed with the brightness.
 */
export interface AliasTokens {
  lamp: string
  lampSoft: string
  lampFill: string
  rose: string
  roseSoft: string
  roseFill: string
  sea: string
  seaSoft: string
  seaFill: string
  prioP1: string
  prioP2: string
  prioP3: string
  prioP4: string
  cutoff: string
  cutoffHatch: string
  cutoffText: string
}

/** The aliases that are a token under another name (the style sheet writes them as `var(--color-<token>)`). */
export const ALIAS_OF: Readonly<Partial<Record<keyof AliasTokens, keyof ThemeTokens | keyof AliasTokens>>> = {
  lamp: 'accent',
  lampSoft: 'accentSoft',
  lampFill: 'accent',
  rose: 'danger',
  roseFill: 'danger',
  seaFill: 'sea',
  cutoffText: 'muted'
}

const OWN_ALIASES: Readonly<Record<Theme, Omit<AliasTokens, 'lamp' | 'lampSoft' | 'lampFill' | 'rose' | 'roseFill' | 'seaFill' | 'cutoffText'>>> = {
  light: {
    roseSoft: '#F6E9E4',
    sea: '#3A6578',
    seaSoft: '#E6EEF1',
    // D450: four stripes, each at least 3:1 on the card, the window and every block's fill (a graphic, the word beside it).
    prioP1: '#B4441E',
    prioP2: '#8A6100',
    prioP3: '#3A6578',
    prioP4: '#737A74',
    // D710: „Odcinam się” – grey, translucent, hatched across (it holds on any background).
    cutoff: 'rgb(92 101 94 / 0.1)',
    cutoffHatch: 'rgb(92 101 94 / 0.28)'
  },
  dark: {
    roseSoft: '#312620',
    sea: '#8DB4C4',
    seaSoft: '#1C282C',
    prioP1: '#F08A6C',
    prioP2: '#D6A85C',
    prioP3: '#8DB4C4',
    prioP4: '#8F9991',
    cutoff: 'rgb(157 167 159 / 0.12)',
    cutoffHatch: 'rgb(157 167 159 / 0.32)'
  }
}

export const ALIAS_TOKENS: Readonly<Record<Theme, Readonly<AliasTokens>>> = {
  light: aliasesOf('light'),
  dark: aliasesOf('dark')
}

function aliasesOf(theme: Theme): AliasTokens {
  const own = OWN_ALIASES[theme]
  const t = THEME_TOKENS[theme]
  return { ...own, lamp: t.accent, lampSoft: t.accentSoft, lampFill: t.accent, rose: t.danger, roseFill: t.danger, seaFill: own.sea, cutoffText: t.muted }
}

/** The CSS custom property of a token or an alias: `lineStrong` → `--color-line-strong`, `prioP1` → `--color-prio-p1`. */
export const cssVarOf = (key: keyof ThemeTokens | keyof AliasTokens): string => `--color-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`

/** The windows of the computer (their ground before their page paints it, `src/main/windows`). */
export type WindowKind = 'main' | 'bar' | 'panel' | 'quick'

/** A window's ground in a mode: the main window – the window's ground, the bar, the icon's panel and „Do Skrzynki” – the panel. */
export const windowBackground = (kind: WindowKind, theme: Theme): string => (kind === 'main' ? THEME_TOKENS[theme].bg : THEME_TOKENS[theme].panel)

// ------------------------------------------------------------------ colour arithmetic

export interface Rgb {
  r: number
  g: number
  b: number
}

export function hexToRgb(hex: string): Rgb {
  const h = hex.replace('#', '')
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) }
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const c = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase()
}

/** `a` with `t` (0–1) of `b` mixed in, in sRGB. */
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a)
  const y = hexToRgb(b)
  return rgbToHex({ r: x.r + (y.r - x.r) * t, g: x.g + (y.g - x.g) * t, b: x.b + (y.b - x.b) * t })
}

/** `hex` darkened to `factor` (0–1) of its light. */
export const darken = (hex: string, factor: number): string => mix('#000000', hex, factor)

/** Hue (0–360), saturation and lightness (0–100) of a colour. */
export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const { r, g, b } = hexToRgb(hex)
  const [x, y, z] = [r / 255, g / 255, b / 255]
  const max = Math.max(x, y, z)
  const min = Math.min(x, y, z)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l: l * 100 }
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === x ? ((y - z) / d + (y < z ? 6 : 0)) * 60 : max === y ? ((z - x) / d + 2) * 60 : ((x - y) / d + 4) * 60
  return { h, s: s * 100, l: l * 100 }
}

/** `hsl(h s% l%)` as a hex colour. */
export function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100
  const lig = l / 100
  const c = (1 - Math.abs(2 * lig - 1)) * sat
  const hp = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  const [r, g, b] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x]
  const m = lig - c / 2
  return rgbToHex({ r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 })
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const ch = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const { r, g, b } = hexToRgb(hex)
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)
}

/** WCAG contrast ratio of two colours (1–21). */
export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (l1 + 0.05) / (l2 + 0.05)
}

/** The brightness as a factor: 50–100 % in the dark mode, always 100 % in the light one (D1034). */
export const brightnessOf = (theme: Theme, brightness: number): number => (theme === 'dark' ? Math.min(1, Math.max(0.5, brightness)) : 1)

// ------------------------------------------------------------------ the pools and the categories

/** The hues of the pools G · E · B · C (D1030), saturation 45 %. */
export const POOL_HUE: Readonly<Record<Pool, number>> = { head: 210, emotions: 340, senses: 268, body: 175 }

/**
 * The lightness of a pool's colour by mode: 42 % in the light one, 68 % in the dark one (the mock-ups); „ciało” 32 % in the
 * light one – its hue at 42 % has 3.3:1 on the window's ground, and the colour is a text too (the letter of the cost, T5653).
 */
const POOL_LIGHTNESS: Readonly<Record<Theme, Readonly<Record<Pool, number>>>> = {
  light: { head: 42, emotions: 42, senses: 42, body: 32 },
  dark: { head: 68, emotions: 68, senses: 68, body: 68 }
}

/** The colour of a pool (its bar, its lane, the letter and the number of a cost) in a mode. */
export const poolColor = (pool: Pool, theme: Theme): string => hslToHex(POOL_HUE[pool], 45, POOL_LIGHTNESS[theme][pool])

/** A category's own colour (the user's, `BLOCK_COLORS`) as hue and saturation for drawing: at most 40 % saturated (D1030). */
function categoryHs(color: string): { h: number; s: number } {
  const { h, s } = hexToHsl(color)
  return { h, s: Math.min(s, 40) }
}

/** The strong colour of a category – its 4 px stripe, an edge, a dot: light `hsl(h s 38%)`, dark `hsl(h s 70%)` (D1030). */
export function categoryStrong(color: string, theme: Theme): string {
  const { h, s } = categoryHs(color)
  return hslToHex(h, s, theme === 'light' ? 38 : 70)
}

/**
 * The fill of a category: light `hsl(h s 93%)`, dark `hsl(h 0.6·s 20%)` – the text on it is the window's text. The mock-ups'
 * dark 22 % gave the muted text 4.26:1 on the yellow categories; 20 % gives at least 4.68:1 (T5655).
 */
export function categoryFill(color: string, theme: Theme): string {
  const { h, s } = categoryHs(color)
  return theme === 'light' ? hslToHex(h, s, 93) : hslToHex(h, s * 0.6, 20)
}

/** The fill of a block on the plan's axis (a day, an event): its category's fill, dimmed with the brightness (dark mode). */
export function blockFill(color: string, theme: Theme, brightness = 1): string {
  return darken(categoryFill(color, theme), brightnessOf(theme, brightness))
}

/**
 * A block (or a day) dimmed – ended, gone, parked, outside the month: its fill closer to the panel and its edge fainter,
 * never its text (opacity took the text down to ~3:1 – A8-05).
 */
export function blockFillDim(color: string, theme: Theme, brightness = 1): string {
  return darken(mix(THEME_TOKENS[theme].panel, categoryFill(color, theme), 0.4), brightnessOf(theme, brightness))
}

/** The edge colour of a dimmed block. */
export const blockEdgeDim = (color: string, theme: Theme): string => mix(THEME_TOKENS[theme].panel, categoryStrong(color, theme), 0.45)

/** A colour of the room's illustration (D322, D1033): toward the panel, dimmed with the brightness – graphics only, never under text. */
export function artFill(color: string, theme: Theme, brightness = 1): string {
  return darken(mix(THEME_TOKENS[theme].panel, categoryStrong(color, theme), 0.6), brightnessOf(theme, brightness))
}

/** The palette of category colours (rd.ts keeps the same list): the classes' own colours first. */
export const BLOCK_COLORS = ['#F2B66D', '#B49FCC', '#79AFAB', '#D49A97', '#C9B27A', '#8FB3D9', '#A3C49A', '#D6A2C4'] as const

/**
 * The cassettes' covers by season (D322) – colours of the blocks' palette, so their label (the text on `blockFill`) has
 * its contrast checked with every block colour.
 */
export const SEASON_COLORS = { winter: '#8FB3D9', spring: '#A3C49A', summer: '#C9B27A', autumn: '#D49A97' } as const

/**
 * The six colours of all-day events (D405) – of the blocks' palette, so a bar of an event is a block's fill
 * (`blockFill`) with the text and the muted text on it checked for every one (`contrastPairs`).
 */
export const ALL_DAY_COLOR_HEX: Record<AllDayColor, string> = { amber: '#F2B66D', teal: '#79AFAB', rose: '#D49A97', lavender: '#B49FCC', sky: '#8FB3D9', green: '#A3C49A' }

/**
 * The four colours of the priority stripes (HKU3, D450) by mode: P1 – the danger, P2 – the warning, P3 – the sea, P4 – a grey.
 * A stripe is a graphic, not a text (3:1 on the card, the window and the blocks is checked in `tests/unit/theme.test.ts`); it
 * is not dimmed with the brightness (it would lose its edge against the darker card) – the windows have it as
 * `--color-prio-p1` … from `styles/index.css`, and the word that says the quarter stands beside it (the label).
 */
export const PRIORITY_COLORS: Readonly<Record<Theme, Readonly<{ p1: string; p2: string; p3: string; p4: string }>>> = {
  light: { p1: ALIAS_TOKENS.light.prioP1, p2: ALIAS_TOKENS.light.prioP2, p3: ALIAS_TOKENS.light.prioP3, p4: ALIAS_TOKENS.light.prioP4 },
  dark: { p1: ALIAS_TOKENS.dark.prioP1, p2: ALIAS_TOKENS.dark.prioP2, p3: ALIAS_TOKENS.dark.prioP3, p4: ALIAS_TOKENS.dark.prioP4 }
}

// ------------------------------------------------------------------ the bar and the icon

/** What the bar and the icon are coloured by: the class of the block in the foreground, or the energy reserve. */
export type Tone = 'praca' | 'zycie' | 'wolne' | 'rezerwa' | 'brak'
/** The warnings 15 · 5 · 0 min (D225): warmer at 15 min, a step at 5 and at 0 min, no motion. */
export type WarnStep = 'none' | 'warm' | 'five' | 'zero'

/**
 * The tones of the bar, the icon and the panel: the set „cieplejsze” from the trial's comparison (D314) – their meaning stays
 * in 6a (D1035), drawn thinly over the panel of the mode. The life class is lavender, not grey: a grey icon means the widget is hidden.
 */
export const TONES: Record<Tone, string> = {
  praca: '#E8A15A',
  zycie: '#C9A2D6',
  wolne: '#8CC4A8',
  rezerwa: '#E08A7E',
  brak: '#8C7F87'
}

/** The sets of tones compared in the trial (D298): the engine's – „cieplejsze” (D314) – and the two others. */
export type ToneSetId = 'robocze' | 'cieple' | 'chlodne'
/** The set the engine colours by (D314). */
export const ENGINE_TONE_SET: ToneSetId = 'cieple'
export const TONE_SETS: Record<ToneSetId, { name: string; tones: Record<Tone, string> }> = {
  robocze: { name: 'robocze (z próby E0)', tones: { praca: '#F2B66D', zycie: '#B49FCC', wolne: '#79AFAB', rezerwa: '#D49A97', brak: '#8C7F87' } },
  cieple: { name: 'cieplejsze', tones: TONES },
  chlodne: { name: 'chłodniejsze', tones: { praca: '#F0C674', zycie: '#9FA8DA', wolne: '#6FB3C8', rezerwa: '#D98BA0', brak: '#8C7F87' } }
}

/** The icon while a rule hides the widget: grey, without steps or a dot (spec „Widget”). */
export const HIDDEN_ICON = '#6E6870'

const WARM = '#F0A060'
const STEP = '#E07A6A'
const STEP_ZERO = '#D0555A'

/** The colour of the bar and the icon for a tone and a warning step (`set`: the trial's comparison, D298). */
export function toneColor(tone: Tone, warn: WarnStep, set: Record<Tone, string> = TONES): string {
  const base = set[tone]
  if (warn === 'warm') return mix(base, WARM, 0.45)
  if (warn === 'five') return mix(base, STEP, 0.6)
  if (warn === 'zero') return mix(base, STEP_ZERO, 0.8)
  return base
}

/** The icon's colour: grey while hidden; darker but the same hue in the quiet modes (spec „Cisza”). Not by mode – the icon stays (D1035). */
export function iconColor(tone: Tone, warn: WarnStep, quiet: boolean, hidden: boolean, set: Record<Tone, string> = TONES): string {
  if (hidden) return HIDDEN_ICON
  const c = toneColor(tone, warn, set)
  return quiet ? darken(c, 0.72) : c
}

/** The bar's background: the tone laid thinly over the panel of the mode (fainter in the quiet modes), dimmed with the brightness (dark mode). */
export function barBackground(tone: Tone, warn: WarnStep, quiet: boolean, theme: Theme, brightness = 1, set: Record<Tone, string> = TONES): string {
  return darken(mix(THEME_TOKENS[theme].panel, toneColor(tone, warn, set), quiet ? 0.08 : 0.15), brightnessOf(theme, brightness))
}

// ------------------------------------------------------------------ the windows' variables

/** The variables the brightness changes (dark mode): backgrounds, lines, soft grounds and graphic fills – never a text. */
const DIMMED_TOKENS = ['bg', 'panel', 'raised', 'hover', 'line', 'lineStrong', 'side', 'selected', 'tint', 'accentSoft'] as const
const DIMMED_ALIASES = ['lampFill', 'roseFill', 'seaFill', 'roseSoft', 'seaSoft'] as const

/**
 * The CSS variables of the windows for a mode and a brightness (50–100 %, dark mode only): the backgrounds, lines, soft grounds
 * and graphic fills. In the light mode they are the style sheet's own values.
 */
export function themeVars(theme: Theme, brightness = 1): Record<string, string> {
  const b = brightnessOf(theme, brightness)
  const out: Record<string, string> = {}
  for (const k of DIMMED_TOKENS) out[cssVarOf(k)] = darken(THEME_TOKENS[theme][k], b)
  for (const k of DIMMED_ALIASES) out[cssVarOf(k)] = darken(ALIAS_TOKENS[theme][k], b)
  return out
}

/** The phone's `theme-color` (the system's bars around the page): the window's ground of the mode. */
export const themeColor = (theme: Theme): string => THEME_TOKENS[theme].bg

/**
 * D1008 (UX-TEL-15): the opacity of a disabled „Dodaj” of a phone's sheet (the quick entry's, the block draft's, the new block's
 * window) – the button as a whole (text, fill and frame) over what it stands on; at the old 45–50 % its text had 2.6–3.7 : 1.
 * The least that gives 4.5 : 1 for the accent on its soft fill over a raised surface in each mode (the pairs of `contrastPairs`,
 * the dark one at every brightness): 0.78 in the dark mode, 0.91 in the light one (fading a dark text over white lightens it,
 * T5654). The class is `disabled:opacity-(--disabled-action)`, the variable per mode in `styles/index.css`.
 */
export const DISABLED_ACTION_OPACITY: Readonly<Record<Theme, number>> = { light: 0.91, dark: 0.78 }

/** The name of the pair of the mark „zmieniony” on a tile's cost (D656) in `contrastPairs`. */
export const CHANGED_MARK_PAIR = 'znak „zmieniony” na napisie kosztu'
/** The name of the pair of the struck-through bolt „nie liczy się do energii” on a tile's cost (D661) in `contrastPairs`. */
export const NO_ENERGY_MARK_PAIR = 'ikonka „nie liczy się do energii” na napisie kosztu'

const POOLS: readonly Pool[] = ['head', 'emotions', 'senses', 'body']

/**
 * Every pair of a text colour and a background the interface uses in a mode (the contrast test goes through each, the dark
 * mode at each brightness step). Text colours are never dimmed. Accent colours as text appear only on the window's
 * backgrounds; on the bar (tinted by its tone) the text is the text colour or the muted one, and its accents.
 */
export function contrastPairs(theme: Theme, brightness = 1): Array<{ name: string; text: string; bg: string }> {
  const v = themeVars(theme, brightness)
  const t = THEME_TOKENS[theme]
  const a = ALIAS_TOKENS[theme]
  const at = (key: keyof ThemeTokens | keyof AliasTokens): string => v[cssVarOf(key)] ?? (key in t ? t[key as keyof ThemeTokens] : a[key as keyof AliasTokens])
  const windowBgs: Array<[string, string]> = [
    ['tło', at('bg')],
    ['karta', at('panel')],
    ['aktywny blok', at('raised')],
    ['wskazany element', at('hover')],
    ['wybrany wiersz', at('selected')],
    ['menu boczne', at('side')],
    // The heading of today's column on „Tydzień” (E10): the day, the boundary and the regeneration in every tone on the accent's soft fill.
    ['nagłówek dzisiejszej kolumny', at('accentSoft')]
  ]
  const barBgs: Array<[string, string]> = []
  for (const [setId, set] of Object.entries(TONE_SETS))
    for (const tone of Object.keys(TONES) as Tone[])
      for (const warn of ['none', 'warm', 'five', 'zero'] as WarnStep[])
        for (const quiet of [false, true]) barBgs.push([`pasek ${setId} ${tone}/${warn}${quiet ? '/cisza' : ''}`, barBackground(tone, warn, quiet, theme, brightness, set.tones)])
  const plainTexts: Array<[string, string]> = [
    ['tekst', t.fg],
    ['tekst przygaszony', t.muted],
    ['tekst przyciemniony', t.dim]
  ]
  const accentTexts: Array<[string, string]> = [
    ['akcent', t.accent],
    ['niebezpieczeństwo', t.danger],
    ['ostrzeżenie', t.warn],
    ['morski', a.sea]
  ]
  const poolTexts: Array<[string, string]> = POOLS.map((p) => [`pula ${p}`, poolColor(p, theme)])
  const out: Array<{ name: string; text: string; bg: string }> = []
  for (const [bn, bg] of windowBgs) for (const [tn, text] of [...plainTexts, ...accentTexts]) out.push({ name: `${tn} na ${bn}`, text, bg })
  // The pools' colours as text (the letter and the number of a cost, the cost configurator's tabs and cards, D726, D727) on the windows' backgrounds.
  for (const [bn, bg] of windowBgs) for (const [tn, text] of poolTexts) out.push({ name: `${tn} na ${bn}`, text, bg })
  for (const [bn, bg] of barBgs) for (const [tn, text] of plainTexts.slice(0, 2)) out.push({ name: `${tn} na ${bn}`, text, bg })
  // The bar's accents (the overrun „+N min”, the countdown at 5 and 0 min – the danger, at 15 min – the warning, a note, „wypite”) on the bar of the engine's set (A7-17, D225).
  for (const [bn, bg] of barBgs.filter(([n]) => n.startsWith(`pasek ${ENGINE_TONE_SET} `)))
    for (const [tn, text] of accentTexts.filter(([n]) => n === 'niebezpieczeństwo' || n === 'morski' || n === 'ostrzeżenie')) out.push({ name: `${tn} na ${bn}`, text, bg })
  // Blocks on the plan's axis and days of the calendar (their colours are of this palette): the text and the muted text
  // on every colour's fill, dimmed too (A8-05).
  for (const color of BLOCK_COLORS)
    for (const [tn, text] of plainTexts.slice(0, 2)) {
      out.push({ name: `${tn} na bloku ${color}`, text, bg: blockFill(color, theme, brightness) })
      out.push({ name: `${tn} na przygaszonym bloku ${color}`, text, bg: blockFillDim(color, theme, brightness) })
    }
  // „Po terminie” on the tile of a task's block (D409): the danger on the fill of every colour, dimmed too.
  for (const color of BLOCK_COLORS) {
    out.push({ name: `niebezpieczeństwo na bloku ${color}`, text: t.danger, bg: blockFill(color, theme, brightness) })
    out.push({ name: `niebezpieczeństwo na przygaszonym bloku ${color}`, text: t.danger, bg: blockFillDim(color, theme, brightness) })
  }
  // D656 (T3084): the mark „zmieniony” of a tile's cost – the accent on the label's own background (`bg-bg` of `TileCost`), never on the block's fill.
  out.push({ name: CHANGED_MARK_PAIR, text: t.accent, bg: at('bg') })
  // D661: the struck-through bolt of a block that does not count to the energy – the muted text on the same label background (`bg-bg`), never on the block's fill.
  // The colours are those of „tekst przygaszony na tło”: a named pair of its own, so a change of the bolt's colour or of the label's background is checked too.
  out.push({ name: NO_ENERGY_MARK_PAIR, text: t.muted, bg: at('bg') })
  // The bars of all-day events (D405): the text and the muted text on the fill of every event colour.
  for (const [id, color] of Object.entries(ALL_DAY_COLOR_HEX))
    for (const [tn, text] of plainTexts.slice(0, 2)) out.push({ name: `${tn} na wydarzeniu ${id}`, text, bg: blockFill(color, theme, brightness) })
  // A soft button (`bg-lamp-soft text-lamp`, a chosen chip): its colour as text on its soft fill, and the text on it.
  for (const [name, text, soft] of [
    ['akcent', t.accent, at('accentSoft')],
    ['niebezpieczeństwo', t.danger, at('roseSoft')],
    ['morski', a.sea, at('seaSoft')]
  ] as const) {
    out.push({ name: `${name} na miękkim tle ${name}`, text, bg: soft })
    out.push({ name: `tekst na miękkim tle ${name}`, text: t.fg, bg: soft })
  }
  // The main button of 6a (`.btn-accent`): the text on the accent – the accent is a text colour, never dimmed.
  out.push({ name: 'przycisk główny', text: t.onAccent, bg: t.accent })
  // T5750, T5872: the same button hovered (the accent a shade towards the text colour); disabled (`.btn-accent:disabled`) it is not the accent any more – the muted text on the hover
  // ground with a strong line, as a disabled choice of `Segmented` (the pair "tekst przygaszony na wskazany element"), so a disabled main action cannot be taken for an active one.
  out.push({ name: 'przycisk główny po najechaniu', text: t.onAccent, bg: mix(t.accent, t.fg, 0.14) })
  out.push({ name: 'przycisk główny wyłączony', text: t.muted, bg: at('hover') })
  // T5873: the side menu's item under the pointer (`hover:bg-line` – `side` and `hover` are one colour in the light mode): its name and the muted shortcut on the line.
  out.push({ name: 'menu boczne po najechaniu', text: t.fg, bg: at('line') })
  out.push({ name: 'skrót w menu bocznym po najechaniu', text: t.muted, bg: at('line') })
  // D1008 (UX-TEL-15): the phone's „Dodaj” of the sheets – enabled (the text colour / the accent on the accent's soft fill, over the card / the raised surface) and
  // disabled (the same, the whole button at `DISABLED_ACTION_OPACITY`: text and fill blended with what is under it); the active place of the bottom menu (the accent
  // on the card), and „Kopiuj” of a held block (the text on the card; the window's colour on the accent when on).
  const soft = at('accentSoft')
  const opacity = DISABLED_ACTION_OPACITY[theme]
  for (const [name, text, under] of [
    ['arkusz bloku i Do Skrzynki', t.fg, at('panel')],
    ['okienko nowego bloku', t.accent, at('raised')]
  ] as const) {
    out.push({ name: `Dodaj – ${name}`, text, bg: soft })
    out.push({ name: `Dodaj wyłączony – ${name}`, text: mix(under, text, opacity), bg: mix(under, soft, opacity) })
  }
  out.push({ name: 'dolne menu – aktywna pozycja', text: t.accent, bg: at('panel') })
  out.push({ name: 'dolne menu – pozycja', text: t.muted, bg: at('panel') })
  out.push({ name: 'Kopiuj', text: t.fg, bg: at('panel') })
  out.push({ name: 'Kopiuj włączony', text: at('bg'), bg: t.accent })
  return out
}
