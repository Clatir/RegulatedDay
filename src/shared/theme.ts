/**
 * The look „Pokój lo-fi” (spec „Wygląd i nazwy”): the palette, the colours of the bar and the icon, and the brightness
 * slider. Brightness (50–100 %) darkens only the backgrounds, graphics and accent fills – never a text colour – so every
 * text keeps a contrast of at least 4.5:1 at every step (tests/unit/theme.test.ts checks each pair at each step).
 */
import type { AllDayColor } from './model/allDay'

export const PALETTE = {
  bg: '#211B23',
  surface: '#2B232E',
  line: '#3B3140',
  active: '#3A3042',
  text: '#EEE3D6',
  muted: '#B8AAB0',
  lamp: '#F2B66D',
  rose: '#D49A97',
  sea: '#79AFAB'
} as const

/** What the bar and the icon are coloured by: the class of the block in the foreground, or the energy reserve. */
export type Tone = 'praca' | 'zycie' | 'wolne' | 'rezerwa' | 'brak'
/** The warnings 15 · 5 · 0 min (D225): warmer at 15 min, a step at 5 and at 0 min, no motion. */
export type WarnStep = 'none' | 'warm' | 'five' | 'zero'

/**
 * The tones of the bar, the icon and the panel: the set „cieplejsze” from the trial's comparison (D314). The life class
 * is lavender, not grey: a grey icon means the widget is hidden.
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
  robocze: { name: 'robocze (z próby E0)', tones: { praca: PALETTE.lamp, zycie: '#B49FCC', wolne: PALETTE.sea, rezerwa: PALETTE.rose, brak: '#8C7F87' } },
  cieple: { name: 'cieplejsze', tones: TONES },
  chlodne: { name: 'chłodniejsze', tones: { praca: '#F0C674', zycie: '#9FA8DA', wolne: '#6FB3C8', rezerwa: '#D98BA0', brak: '#8C7F87' } }
}

/** The icon while a rule hides the widget: grey, without steps or a dot (spec „Widget”). */
export const HIDDEN_ICON = '#6E6870'

const WARM = '#F0A060'
const STEP = '#E07A6A'
const STEP_ZERO = '#D0555A'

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

/** The colour of the bar and the icon for a tone and a warning step (`set`: the trial's comparison, D298). */
export function toneColor(tone: Tone, warn: WarnStep, set: Record<Tone, string> = TONES): string {
  const base = set[tone]
  if (warn === 'warm') return mix(base, WARM, 0.45)
  if (warn === 'five') return mix(base, STEP, 0.6)
  if (warn === 'zero') return mix(base, STEP_ZERO, 0.8)
  return base
}

/** The icon's colour: grey while hidden; darker but the same hue in the quiet modes (spec „Cisza”). */
export function iconColor(tone: Tone, warn: WarnStep, quiet: boolean, hidden: boolean, set: Record<Tone, string> = TONES): string {
  if (hidden) return HIDDEN_ICON
  const c = toneColor(tone, warn, set)
  return quiet ? darken(c, 0.72) : c
}

/** The bar's background: the tone laid thinly over the surface (dimmed further in the quiet modes). */
export function barBackground(tone: Tone, warn: WarnStep, quiet: boolean, brightness = 1, set: Record<Tone, string> = TONES): string {
  return darken(mix(PALETTE.surface, toneColor(tone, warn, set), quiet ? 0.08 : 0.15), brightness)
}

/** The fill of a block on the plan's axis: its category's colour laid thinly over the surface, dimmed with brightness. */
export function blockFill(color: string, brightness = 1): string {
  return darken(mix(PALETTE.surface, color, 0.15), Math.min(1, Math.max(0.5, brightness)))
}

/**
 * A block (or a day) dimmed – ended, gone, parked, outside the month: its fill closer to the surface and its edge
 * fainter, never its text (opacity took the text down to ~3:1 – A8-05).
 */
export function blockFillDim(color: string, brightness = 1): string {
  return darken(mix(PALETTE.surface, color, 0.05), Math.min(1, Math.max(0.5, brightness)))
}

/** The edge colour of a dimmed block. */
export const blockEdgeDim = (color: string): string => mix(PALETTE.surface, color, 0.45)

/** A colour of the room's illustration (D322): muted toward the surface, dimmed with the brightness – graphics only, never under text. */
export function artFill(color: string, brightness = 1): string {
  return darken(mix(PALETTE.surface, color, 0.55), Math.min(1, Math.max(0.5, brightness)))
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
 * The four colours of the priority stripes (HKU3, D450): P1 – rose, P2 – lamp, P3 – sea, P4 – a grey a shade lighter than the lack's („brak”): at 3:1 on the fill of a block
 * (the lack's own grey gave 2.86:1 on amber). A stripe is a graphic, not a text (3:1 on the card, the window and the blocks is checked in `tests/unit/theme.test.ts`); it is not dimmed with
 * the brightness (it would lose its edge against the darker card) – the windows have it as `--color-prio-p1` … from `styles/index.css`,
 * and the word that says the quarter stands beside it (the label).
 */
export const PRIORITY_COLORS = { p1: PALETTE.rose, p2: PALETTE.lamp, p3: PALETTE.sea, p4: '#938790' } as const

/** The CSS variables of the windows for a brightness (50–100 %): backgrounds, lines and accent fills only. */
export function themeVars(brightness: number): Record<string, string> {
  const b = Math.min(1, Math.max(0.5, brightness))
  return {
    '--color-bg': darken(PALETTE.bg, b),
    '--color-panel': darken(PALETTE.surface, b),
    '--color-line': darken(PALETTE.line, b),
    '--color-raised': darken(PALETTE.active, b),
    '--color-hover': darken(mix(PALETTE.surface, PALETTE.active, 0.6), b),
    '--color-line-strong': darken(mix(PALETTE.line, PALETTE.muted, 0.12), b),
    '--color-lamp-fill': darken(PALETTE.lamp, b),
    '--color-sea-fill': darken(PALETTE.sea, b),
    '--color-rose-fill': darken(PALETTE.rose, b),
    '--color-lamp-soft': darken(mix(PALETTE.bg, PALETTE.lamp, 0.14), b),
    '--color-sea-soft': darken(mix(PALETTE.bg, PALETTE.sea, 0.14), b),
    '--color-rose-soft': darken(mix(PALETTE.bg, PALETTE.rose, 0.14), b)
  }
}

/**
 * D1008 (UX-TEL-15): the opacity of a disabled „Dodaj” of a phone's sheet (the quick entry's, the block draft's, the new block's window) – the
 * button as a whole (text, fill and frame) over what it stands on; at the old 45–50 % its text had 2.6–3.7 : 1. The least that gives 4.5 : 1
 * for the lamp on its soft fill over a raised surface at every brightness (the pairs of `contrastPairs`) is 0.75 – the class is `disabled:opacity-75`.
 */
export const DISABLED_ACTION_OPACITY = 0.75

/** The name of the pair of the mark „zmieniony” on a tile's cost (D656) in `contrastPairs`. */
export const CHANGED_MARK_PAIR = 'znak „zmieniony” na napisie kosztu'
/** The name of the pair of the struck-through bolt „nie liczy się do energii” on a tile's cost (D661) in `contrastPairs`. */
export const NO_ENERGY_MARK_PAIR = 'ikonka „nie liczy się do energii” na napisie kosztu'

/**
 * Every pair of a text colour and a background the interface uses (the contrast test goes through each at each
 * brightness step). Text colours are never dimmed. Accent colours as text appear only on the window's backgrounds; on
 * the bar (tinted by its tone) the text is the text colour or the muted one.
 */
export function contrastPairs(brightness: number): Array<{ name: string; text: string; bg: string }> {
  const v = themeVars(brightness)
  const windowBgs: Array<[string, string]> = [
    ['tło', v['--color-bg']!],
    ['karta', v['--color-panel']!],
    ['aktywny blok', v['--color-raised']!],
    ['wskazany element', v['--color-hover']!],
    // The heading of today's column on „Tydzień” (E10): the day, the boundary and the regeneration in every tone on the lamp's soft fill.
    ['nagłówek dzisiejszej kolumny', v['--color-lamp-soft']!]
  ]
  const barBgs: Array<[string, string]> = []
  for (const [setId, set] of Object.entries(TONE_SETS))
    for (const tone of Object.keys(TONES) as Tone[])
      for (const warn of ['none', 'warm', 'five', 'zero'] as WarnStep[])
        for (const quiet of [false, true]) barBgs.push([`pasek ${setId} ${tone}/${warn}${quiet ? '/cisza' : ''}`, barBackground(tone, warn, quiet, brightness, set.tones)])
  const plainTexts: Array<[string, string]> = [
    ['tekst', PALETTE.text],
    ['tekst przygaszony', PALETTE.muted]
  ]
  const accentTexts: Array<[string, string]> = [
    ['lampka', PALETTE.lamp],
    ['róż', PALETTE.rose],
    ['morski', PALETTE.sea]
  ]
  const out: Array<{ name: string; text: string; bg: string }> = []
  for (const [bn, bg] of windowBgs) for (const [tn, text] of [...plainTexts, ...accentTexts]) out.push({ name: `${tn} na ${bn}`, text, bg })
  // The cost configurator (D726, D727): the pool „ciało” is lavender – its name on the tabs, the cards and the summary's head, on the windows' backgrounds.
  for (const [bn, bg] of windowBgs) out.push({ name: `lawenda (pula ciało) na ${bn}`, text: ALL_DAY_COLOR_HEX.lavender, bg })
  for (const [bn, bg] of barBgs) for (const [tn, text] of plainTexts) out.push({ name: `${tn} na ${bn}`, text, bg })
  // The bar's accents (the overrun „+N min”, a note, „wypite”) on the bar of the engine's set (A7-17).
  for (const [bn, bg] of barBgs.filter(([n]) => n.startsWith(`pasek ${ENGINE_TONE_SET} `)))
    for (const [tn, text] of accentTexts.filter(([n]) => n !== 'lampka')) out.push({ name: `${tn} na ${bn}`, text, bg })
  // Blocks on the plan's axis and days of the calendar (their colours are of this palette): the text and the muted text
  // on every colour's fill, dimmed too (A8-05).
  for (const color of BLOCK_COLORS)
    for (const [tn, text] of plainTexts) {
      out.push({ name: `${tn} na bloku ${color}`, text, bg: blockFill(color, brightness) })
      out.push({ name: `${tn} na przygaszonym bloku ${color}`, text, bg: blockFillDim(color, brightness) })
    }
  // „Po terminie” on the tile of a task's block (D409): the rose accent on the fill of every colour, dimmed too.
  for (const color of BLOCK_COLORS) {
    out.push({ name: `róż na bloku ${color}`, text: PALETTE.rose, bg: blockFill(color, brightness) })
    out.push({ name: `róż na przygaszonym bloku ${color}`, text: PALETTE.rose, bg: blockFillDim(color, brightness) })
  }
  // D656 (T3084): the mark „zmieniony” of a tile's cost – the lamp on the label's own background (`bg-bg` of `TileCost`), never on the block's fill.
  out.push({ name: CHANGED_MARK_PAIR, text: PALETTE.lamp, bg: v['--color-bg']! })
  // D661: the struck-through bolt of a block that does not count to the energy – the muted text on the same label background (`bg-bg`), never on the block's fill.
  // The colours are those of „tekst przygaszony na tło”: a named pair of its own, so a change of the bolt's colour or of the label's background is checked too.
  out.push({ name: NO_ENERGY_MARK_PAIR, text: PALETTE.muted, bg: v['--color-bg']! })
  // The bars of all-day events (D405): the text and the muted text on the fill of every event colour.
  for (const [id, color] of Object.entries(ALL_DAY_COLOR_HEX))
    for (const [tn, text] of plainTexts) out.push({ name: `${tn} na wydarzeniu ${id}`, text, bg: blockFill(color, brightness) })
  // A primary button: its accent as text on a soft fill of the accent (never dark text on a full fill – that fill dims
  // with brightness and the dark text would lose its contrast).
  for (const [name, accent] of accentTexts) {
    const soft = v[`--color-${name === 'lampka' ? 'lamp' : name === 'róż' ? 'rose' : 'sea'}-soft`]!
    out.push({ name: `${name} na miękkim tle ${name}`, text: accent, bg: soft })
    out.push({ name: `tekst na miękkim tle ${name}`, text: PALETTE.text, bg: soft })
  }
  // D1008 (UX-TEL-15): the phone's „Dodaj” of the sheets – enabled (the text colour / the lamp on the lamp's soft fill, over the card / the raised surface) and
  // disabled (the same, the whole button at `DISABLED_ACTION_OPACITY`: text and fill blended with what is under it); the active place of the bottom menu (the lamp
  // on the card), and „Kopiuj” of a held block (the text on the card; the window's colour on the lamp when on).
  const soft = v['--color-lamp-soft']!
  for (const [name, text, under] of [
    ['arkusz bloku i Do Skrzynki', PALETTE.text, v['--color-panel']!],
    ['okienko nowego bloku', PALETTE.lamp, v['--color-raised']!]
  ] as const) {
    out.push({ name: `Dodaj – ${name}`, text, bg: soft })
    out.push({ name: `Dodaj wyłączony – ${name}`, text: mix(under, text, DISABLED_ACTION_OPACITY), bg: mix(under, soft, DISABLED_ACTION_OPACITY) })
  }
  out.push({ name: 'dolne menu – aktywna pozycja', text: PALETTE.lamp, bg: v['--color-panel']! })
  out.push({ name: 'dolne menu – pozycja', text: PALETTE.muted, bg: v['--color-panel']! })
  out.push({ name: 'Kopiuj', text: PALETTE.text, bg: v['--color-panel']! })
  out.push({ name: 'Kopiuj włączony', text: v['--color-bg']!, bg: PALETTE.lamp })
  return out
}
