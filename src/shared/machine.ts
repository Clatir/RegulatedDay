/**
 * The settings of this computer (spec „Macierz ustawień”, rows „na komputerze”): kept in config.json of the app data,
 * never synced. Every value read is checked – a wrong one falls back to its default, never breaks the start.
 */
import type { Rect } from './bounds'
import { isThemePref, type ThemePref } from './theme'

/** The places the bar can be put to on a monitor (D304): the corners and the middles of the top and bottom edges. */
export type BarSpot = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
export const BAR_SPOTS: readonly BarSpot[] = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right']

/** Where the desktop bar stands on this computer (spec „Widget”): the monitor by its name and bounds, never its number. */
export interface BarPlacement {
  display: { label: string; bounds: Rect }
  /**
   * A place picked (D304) – counted anew with the bar's size and the scale, so it keeps its margin – or null: a place of
   * your own, dragged by the handle (D303), at `offset`.
   */
  spot: BarSpot | null
  /** The folded bar's top-left corner relative to the work area's top-left, in DIP. */
  offset: { x: number; y: number }
}

export interface MachinePrefs {
  /** The interface's scale (90–150 %), in every window at once. */
  zoom: number
  /** The mode of the look 6a (D1034): „Systemowy” (the default) follows Windows; the phone always follows its system. */
  theme: ThemePref
  /** Brightness of the backgrounds, graphics and accents (50–100 %), in the dark mode only (D1034); the text keeps its contrast. */
  brightness: number
  /** „Pasy energii przy osi” (D1032): the lanes of 1.24 beside the axis of „Dziś” – off by default (the bands B+ above the axis replace them). */
  energyLanes: boolean
  /** The room's motion and the bar's optional pulse; off = the colour alone. */
  animations: boolean
  /** The desktop bar beats softly at 5 and 0 min (D225, off by default; without animations the colour alone). */
  barPulse: boolean
  /** The desktop bar under the windows (on by default, off on any computer). */
  desktopBar: boolean
  /**
   * The desktop bar hidden by its „×” (D559) shows again when the main window is minimized or closed (D560, on by default);
   * off – only „Pasek pulpitu” in the icon's menu, the panel, the settings (D564 P16) or the next start show it.
   */
  barBackWithMain: boolean
  /** The icon's panel and the desktop bar stay out of recordings and screen sharing. */
  hideFromCapture: boolean
  /** null = the default: the left bottom corner of the primary work area. */
  barPlacement: BarPlacement | null
  /** Filters of the lists, remembered one way, on this computer (spec „Listy i filtry”). */
  filters: Record<string, string[]>
  /**
   * „Używam tego komputera na zajęciach stacjonarnych” (D224): on it the question whether classes ended early is never
   * asked, the end of classes and the commute comes from the plan.
   */
  stationaryClasses: boolean
  /** An extra place for backups outside OneDrive: this computer copies the newest backup there (spec „Kopie zapasowe”). */
  backupDir: string | null
  /** „Zawsze na wierzchu” (D291): off (D229), the desktop bar, or the desktop bar and the icon's panel. */
  onTop: OnTop
  /** The session mode and the class mode on this computer (off: the widget behaves as usual then). */
  sessionMode: boolean
  classMode: boolean
  /** Windows notifications by event (spec „Powiadomienia i dźwięki”, D230: these on by default). */
  notices: Record<NoticeKind, boolean>
  /** The bar's quiet tones at 5 and 0 min (off by default), with their own volume (0.1–1). */
  sound: boolean
  soundVolume: number
  /**
   * The global shortcut of the quick capture „Do Skrzynki” (D385, D402, D408): an accelerator of Electron („Super+Alt+N” –
   * Win+Alt+N – by default); kept also while it is switched off, so switching it on again brings your own back (T759).
   */
  quickKey: string
  /** The shortcut is on on this computer (switched off in the settings: false). */
  quickOn: boolean
  /** The global shortcuts of the bar's buttons on this computer (D1116): an accelerator (`barKeyFrom`), null – none, as every one of them at the start. */
  barKeys: Record<BarKey, string | null>
}

/** The bar's buttons that take a global shortcut (D1116): the main one of the moment (`barKeyClick`), „Dalej”, „Przedłuż +15”. */
export type BarKey = 'main' | 'next' | 'extend'
export const BAR_KEYS: readonly BarKey[] = ['main', 'next', 'extend']

/**
 * The quick capture's shortcut by default (D408): Win+Alt+N – on the Polish layout Ctrl+Alt is AltGr, so a default with it
 * would take „ń” from every program you type in.
 */
export const DEFAULT_QUICK_KEY = 'Super+Alt+N'
const QUICK_MODIFIERS = ['Super', 'Ctrl', 'Alt', 'Shift'] as const
const QUICK_KEY = /^(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Space)$/

/**
 * A shortcut as the settings write it (D402): modifiers in the order Super (the Windows key), Ctrl, Alt, Shift, then one key – a letter, a
 * digit, F1–F24 or Space; Ctrl or Alt among them (a key alone, or with Shift only, would be taken from every program you
 * type in). Null: not a shortcut the app registers.
 */
export function quickKeyFrom(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 40) return null
  const parts = v.split('+').map((x) => x.trim())
  const key = parts.pop()?.toUpperCase().replace(/^SPACE$/, 'Space') ?? ''
  if (!QUICK_KEY.test(key)) return null
  const mods = parts.map((m) => QUICK_MODIFIERS.find((x) => x.toLowerCase() === m.toLowerCase() || (x === 'Ctrl' && /^control$/i.test(m))))
  if (mods.some((m) => !m) || new Set(mods).size !== mods.length || !mods.some((m) => m === 'Ctrl' || m === 'Alt')) return null
  return [...QUICK_MODIFIERS.filter((m) => mods.includes(m)), key].join('+')
}

/**
 * Ctrl+Alt is AltGr: on the Polish layout these letters (with Shift too) write ą ć ę ł ń ó ś ź ż and € – a global shortcut of them would take the
 * character from every program you type in (D408, D1116). With the Windows key added, or on another key, no character is written.
 */
const ALT_GR_LETTER = /^Ctrl\+Alt\+(?:Shift\+)?[ACELNOSUXZ]$/
export const writesPolish = (key: string): boolean => ALT_GR_LETTER.test(key)

/** A shortcut of a button of the bar as it is saved (D1116): one of `quickKeyFrom` that writes no Polish character; null – none. */
export function barKeyFrom(v: unknown): string | null {
  const key = quickKeyFrom(v)
  return key && !writesPolish(key) ? key : null
}

/** The app's own global shortcut that has a combination: „Do Skrzynki” (while it is on) or a button of the bar. */
export type KeyOwner = 'quick' | BarKey

/** Whose the combination `key` is among this computer's own shortcuts, but for `self` – null: nobody's. „Do Skrzynki” first, then the bar's in their order. */
export function keyOwner(p: Pick<MachinePrefs, 'quickOn' | 'quickKey' | 'barKeys'>, key: string, self: KeyOwner | null = null): KeyOwner | null {
  if (self !== 'quick' && p.quickOn && p.quickKey === key) return 'quick'
  return BAR_KEYS.find((k) => k !== self && p.barKeys[k] === key) ?? null
}

export type OnTop = 'off' | 'bar' | 'barPanel'
export const ON_TOP: readonly OnTop[] = ['off', 'bar', 'barPanel']

/**
 * The notifications on by default (D230): 5 min before a block waiting for „Zacznij”, classes and the commute; the hard end; the
 * reserve; the reminders of the morning plan and of the ritual (D565 P21, UX13).
 */
export type NoticeKind = 'start5' | 'hardEnd' | 'reserve' | 'reminders'
export const NOTICE_KINDS: readonly NoticeKind[] = ['start5', 'hardEnd', 'reserve', 'reminders']

export const ZOOM_STEPS = [0.9, 1, 1.1, 1.25, 1.5] as const
export const BRIGHTNESS_STEPS = [0.5, 0.6, 0.7, 0.8, 0.9, 1] as const

export const DEFAULT_MACHINE_PREFS: MachinePrefs = {
  zoom: 1,
  theme: 'system',
  brightness: 1,
  energyLanes: false,
  animations: true,
  barPulse: false,
  desktopBar: true,
  barBackWithMain: true,
  hideFromCapture: true,
  barPlacement: null,
  filters: {},
  stationaryClasses: false,
  backupDir: null,
  onTop: 'off',
  sessionMode: true,
  classMode: true,
  notices: { start5: true, hardEnd: true, reserve: true, reminders: true },
  sound: false,
  soundVolume: 0.5,
  quickKey: DEFAULT_QUICK_KEY,
  quickOn: true,
  barKeys: { main: null, next: null, extend: null }
}

const num = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fallback
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback)
const isRect = (v: unknown): v is Rect =>
  !!v && typeof v === 'object' && ['x', 'y', 'width', 'height'].every((k) => typeof (v as Record<string, unknown>)[k] === 'number' && Number.isFinite((v as Record<string, number>)[k]))

function placementFrom(v: unknown): BarPlacement | null {
  if (!v || typeof v !== 'object') return null
  const p = v as Partial<BarPlacement>
  const d = p.display
  const o = p.offset
  if (!d || typeof d.label !== 'string' || !isRect(d.bounds) || !o || typeof o.x !== 'number' || typeof o.y !== 'number' || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return null
  // Saved before 0.10.0 without a place: its own (the corner's offset then kept as it was).
  const spot = BAR_SPOTS.includes(p.spot as BarSpot) ? (p.spot as BarSpot) : null
  return { display: { label: d.label, bounds: { ...d.bounds } }, spot, offset: { x: o.x, y: o.y } }
}

function filtersFrom(v: unknown): Record<string, string[]> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  const out: Record<string, string[]> = {}
  for (const [k, list] of Object.entries(v as Record<string, unknown>)) {
    if (Array.isArray(list)) out[k] = list.filter((x): x is string => typeof x === 'string').slice(0, 200)
  }
  return out
}

/** The settings from what config.json holds (anything else: the defaults). */
export function machinePrefsFrom(raw: unknown): MachinePrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    zoom: num(r.zoom, 0.9, 1.5, DEFAULT_MACHINE_PREFS.zoom),
    theme: isThemePref(r.theme) ? r.theme : DEFAULT_MACHINE_PREFS.theme,
    brightness: num(r.brightness, 0.5, 1, DEFAULT_MACHINE_PREFS.brightness),
    energyLanes: bool(r.energyLanes, DEFAULT_MACHINE_PREFS.energyLanes),
    animations: bool(r.animations, DEFAULT_MACHINE_PREFS.animations),
    barPulse: bool(r.barPulse, DEFAULT_MACHINE_PREFS.barPulse),
    desktopBar: bool(r.desktopBar, DEFAULT_MACHINE_PREFS.desktopBar),
    barBackWithMain: bool(r.barBackWithMain, DEFAULT_MACHINE_PREFS.barBackWithMain),
    hideFromCapture: bool(r.hideFromCapture, DEFAULT_MACHINE_PREFS.hideFromCapture),
    barPlacement: placementFrom(r.barPlacement),
    filters: filtersFrom(r.filters),
    stationaryClasses: bool(r.stationaryClasses, DEFAULT_MACHINE_PREFS.stationaryClasses),
    backupDir: typeof r.backupDir === 'string' && r.backupDir.trim() ? r.backupDir.slice(0, 1000) : null,
    onTop: ON_TOP.includes(r.onTop as OnTop) ? (r.onTop as OnTop) : DEFAULT_MACHINE_PREFS.onTop,
    sessionMode: bool(r.sessionMode, DEFAULT_MACHINE_PREFS.sessionMode),
    classMode: bool(r.classMode, DEFAULT_MACHINE_PREFS.classMode),
    notices: Object.fromEntries(NOTICE_KINDS.map((k) => [k, bool((r.notices as Record<string, unknown> | undefined)?.[k], DEFAULT_MACHINE_PREFS.notices[k])])) as Record<NoticeKind, boolean>,
    sound: bool(r.sound, DEFAULT_MACHINE_PREFS.sound),
    soundVolume: num(r.soundVolume, 0.1, 1, DEFAULT_MACHINE_PREFS.soundVolume),
    // A shortcut that is none – the default; written as null by a build before T759 – off (with the default).
    quickKey: quickKeyFrom(r.quickKey) ?? DEFAULT_MACHINE_PREFS.quickKey,
    quickOn: r.quickKey === null ? false : bool(r.quickOn, DEFAULT_MACHINE_PREFS.quickOn),
    barKeys: Object.fromEntries(BAR_KEYS.map((k) => [k, barKeyFrom((r.barKeys as Record<string, unknown> | null | undefined)?.[k])])) as Record<BarKey, string | null>
  }
}

/** A change from a window, checked: unknown keys and wrong values are dropped. */
export function patchMachinePrefs(prefs: MachinePrefs, patch: unknown): MachinePrefs {
  if (!patch || typeof patch !== 'object') return prefs
  return machinePrefsFrom({ ...prefs, ...(patch as Record<string, unknown>) })
}
