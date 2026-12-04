/**
 * The presence of a computer (spec „Pliki na OneDrive”, .presence/<komputer>.json): the app's and rules' versions, the
 * last versions with their first and last runs and crashes, „instaluję wersję X”, the last presence, the last use, the
 * last input outside the app, the state, the screen lock, power, the leader it sees, the state of sync and the last event
 * written for every open day (also without events). Written at every change of state, every 60 s while used and every
 * 5 min otherwise, never more often than every 15 s (spec „Obecność zapisuje się …”).
 */

export const PRESENCE_FORMAT = 1
export const PRESENCE_USED_EVERY_MS = 60_000
export const PRESENCE_IDLE_EVERY_MS = 5 * 60_000
export const PRESENCE_MIN_GAP_MS = 15_000
/** A presence file refreshed within this is fresh (also by a computer nobody uses). */
export const FRESH_MS = 10 * 60_000

export type PresenceState = 'used' | 'idle' | 'disconnect' | 'fewer' | 'closed'

/**
 * The kind of device a presence is of (T4001): a PC, or the phone (D800) – one more „computer” of the folder that is never a presence at
 * the computer (D809). A file without it is a PC's (older versions).
 */
export type Device = 'pc' | 'phone'
/** How the window names a phone (D800): a short name, whatever the phone calls itself. */
export const PHONE_NAME = 'iPhone'

export interface VersionRun {
  version: string
  firstRun: number
  lastRun: number
  crashes: number
}

export interface Presence {
  format: number
  computer: string
  name: string
  /** Windows' own id of the machine: a copied app data folder gets a new computer id (spec). */
  windowsId: string | null
  appVersion: string
  rulesVersion: number
  versions: VersionRun[]
  installing: string | null
  /**
   * The last presence at the computer (any input, also in the app) – what leadership is decided by. A phone's (its last input on the
   * foreground) is kept in its file as `phonePresence`, this field there empty (`presenceFile`, T4021).
   */
  lastPresence: number | null
  /** The last use of the computer (input outside the app). A phone: always null – its file holds its time on the foreground here (T4032). */
  lastUse: number | null
  lastOutsideInput: number | null
  state: PresenceState
  locked: boolean
  power: { source: 'ac' | 'battery'; saver: boolean } | null
  /**
   * The screen unlocked on this computer while it held the block of sleep of a passive block (spec „tylko przy tym wyborze
   * … liczy się jak obecność także samo odblokowanie ekranu”, D331): a presence for the choice of the sound only.
   */
  soundPresence?: number | null
  /** The computer this one sees as the leader; pointing at another one hands leadership over. */
  seenLeader: string | null
  /** Settled (scanned the folder and saw 60 s without incoming changes) or not. */
  settled: boolean
  /** The last event this computer wrote for each open day (−1: none yet). */
  lastEvents: Record<string, number>
  /** This computer's clock when it wrote the file. */
  writtenAt: number
  /** The device (T4001); left out – a PC. `presenceFrom` always gives it. */
  device?: Device
}

/** The device of a presence: a PC unless it says „phone”. */
export const deviceOf = (p: { device?: Device }): Device => p.device ?? 'pc'

/**
 * Closed for the rules of computers – leading, the sound, the gate of minutes, freezing: „closed”, or a phone off the foreground (its
 * state other than „used”, D805): it neither leads nor writes anything until it comes back, as an app closed.
 */
export const countsClosed = (p: { state: string; device?: Device }): boolean => p.state === 'closed' || (p.device === 'phone' && p.state !== 'used')

/** The name the window gives a device: a phone – „iPhone” (D800); a PC – its own name, its id without one. */
export const deviceName = (p: { name: string; computer: string; device?: Device }): string => (p.device === 'phone' ? PHONE_NAME : p.name || p.computer)

/**
 * The devices offered as „Komputer nagrywający” (a block, the lectures; D816): the PCs – a phone records nothing; a phone chosen before stays
 * offered while it is the choice.
 */
export const recorderChoices = <T extends { id: string; device?: Device }>(computers: readonly T[], chosen: string | null): T[] => computers.filter((c) => c.device !== 'phone' || c.id === chosen)

/**
 * Added to a phone's `appVersion` in its file (P-38, T4443): semver's build metadata – the release's precedence kept, but never equal to a
 * release's number. A PC of a version before the phone takes the phone for a computer; with the plain number it would take the phone for
 * one running that version „shorter than 24 h” and hold its night installation of it every night (T4020 – a phone holds none).
 */
export const PHONE_BUILD = '+iphone'

/**
 * The presence as its file holds it (T4021). A phone keeps its last input on the foreground in `phonePresence` and leaves `lastPresence` empty:
 * a PC of a version before the phone knows no `device` and takes every presence file for a PC's – a phone's time there would make it hand the
 * lead and the sound over to the phone, which takes neither while a PC is present (D805, D806). `presenceFrom` reads it back.
 * The same time goes to `lastUse` (T4032): such a PC reads it only in its freezing („seen before the day began” – not waited for after 24 h),
 * never in leading or the sound – without it, it would freeze a day without the phone's last event. In memory a phone has no use (D809).
 * Its version is hidden from such a PC the same way (P-38, T4443): `appVersion` with `PHONE_BUILD`, which never matches a release, no runs
 * of versions – its night installation neither held nor hurried by the phone; the version itself in `phoneVersion`, read back by `presenceFrom`.
 */
export function presenceFile(p: Presence): Record<string, unknown> {
  return p.device === 'phone'
    ? { ...p, lastPresence: null, phonePresence: p.lastPresence, lastUse: p.lastPresence, appVersion: `${p.appVersion}${PHONE_BUILD}`, phoneVersion: p.appVersion, versions: [] }
    : { ...p }
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const STATES = new Set(['used', 'idle', 'disconnect', 'fewer', 'closed'])

/** A presence from its file; null when it is not one (a broken file is listed by the reader, never trusted). */
export function presenceFrom(raw: unknown): Presence | null {
  if (!isPlain(raw) || typeof raw.computer !== 'string' || !raw.computer) return null
  const phone = raw.device === 'phone'
  const writtenAt = num(raw.writtenAt)
  if (writtenAt == null) return null
  const lastEvents: Record<string, number> = {}
  if (isPlain(raw.lastEvents)) for (const [d, n] of Object.entries(raw.lastEvents)) if (typeof n === 'number' && Number.isInteger(n)) lastEvents[d] = n
  const source = isPlain(raw.power) ? raw.power.source : null
  const power: Presence['power'] = isPlain(raw.power) && (source === 'ac' || source === 'battery') ? { source, saver: raw.power.saver === true } : null
  return {
    format: num(raw.format) ?? PRESENCE_FORMAT,
    computer: raw.computer,
    name: typeof raw.name === 'string' ? raw.name.slice(0, 80) : raw.computer,
    windowsId: typeof raw.windowsId === 'string' ? raw.windowsId : null,
    // A phone's own field (`presenceFile`, T4443); a phone's file without it (written before) – its `appVersion`.
    appVersion: phone && typeof raw.phoneVersion === 'string' ? raw.phoneVersion : typeof raw.appVersion === 'string' ? raw.appVersion : '0.0.0',
    rulesVersion: Number.isInteger(raw.rulesVersion) ? (raw.rulesVersion as number) : 0,
    // A phone keeps no runs of versions (T4020): none read from its file either.
    versions: !phone && Array.isArray(raw.versions)
      ? raw.versions.filter(isPlain).flatMap((v) => (typeof v.version === 'string' && num(v.firstRun) != null ? [{ version: v.version, firstRun: num(v.firstRun)!, lastRun: num(v.lastRun) ?? num(v.firstRun)!, crashes: num(v.crashes) ?? 0 }] : [])).slice(-10)
      : [],
    installing: typeof raw.installing === 'string' ? raw.installing : null,
    // A phone's own field (`presenceFile`, T4021); its `lastPresence` is for the versions before the phone – empty.
    lastPresence: phone ? num(raw.phonePresence) : num(raw.lastPresence),
    // A phone's `lastUse` in its file is for those versions too (T4032): a phone has no use of a computer (D809).
    lastUse: phone ? null : num(raw.lastUse),
    lastOutsideInput: num(raw.lastOutsideInput),
    state: STATES.has(raw.state as string) ? (raw.state as PresenceState) : 'idle',
    locked: raw.locked === true,
    power,
    soundPresence: num(raw.soundPresence),
    seenLeader: typeof raw.seenLeader === 'string' ? raw.seenLeader : null,
    settled: raw.settled === true,
    lastEvents,
    writtenAt,
    device: phone ? 'phone' : 'pc'
  }
}

/**
 * When the presence file is next due (spec): at a change of state at once (but never within 15 s of the last write),
 * else 60 s after the last write while used and 5 min otherwise.
 */
export function presenceDue(lastWrite: number | null, now: number, changed: boolean, used: boolean): number {
  if (lastWrite == null) return now
  const earliest = lastWrite + PRESENCE_MIN_GAP_MS
  if (changed) return Math.max(now, earliest)
  return Math.max(earliest, lastWrite + (used ? PRESENCE_USED_EVERY_MS : PRESENCE_IDLE_EVERY_MS))
}
