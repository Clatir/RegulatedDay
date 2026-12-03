/**
 * The phone's warnings of versions (D810, D815, T4164): a device of the folder with a newer version of the app than the
 * phone's – update the phone –, or a computer present with a version from before the phone was understood – update the
 * computer (it could hand the leading over to the phone, which never takes it while a computer is present). Both only
 * warn: the phone saves on (D72, D810). Pure: the presences as the phone's folder sees them (`PresenceStore.all()`).
 */
import { compareVersions, parseVersion } from './update'
import { FRESH_MS, countsClosed, deviceName, deviceOf, type Presence } from './sync/presence'
import { newerVersionPeer } from './sync/versions'

/** The first version of the computers that understands the phone (TEL1: `device` in the presence, the leading without the phone). */
export const PHONE_SUPPORT_FROM = '1.48.0'

export type PhoneVersionWarning = { kind: 'newer'; name: string; appVersion: string; text: string } | { kind: 'old'; name: string; appVersion: string; text: string }

/**
 * What a warning is, for „×” (D826): its kind, the device and its version, and the phone's own version – never its text. A warning
 * closed stays closed until another one (another pair of versions) shows; the same one coming back after a pause stays closed.
 */
export const versionWarningKey = (w: PhoneVersionWarning, selfVersion: string): string => `${w.kind}|${w.name}|${w.appVersion}|${selfVersion}`

type Seen = ReadonlyArray<{ presence: Presence; fileSeenAt: number; forgotten?: boolean }>

/** A computer present now (not closed, its file changed within 10 min, not forgotten) running a version before `PHONE_SUPPORT_FROM`. */
function oldComputer(peers: Seen, now: number): { name: string; appVersion: string } | null {
  let worst: { name: string; appVersion: string; computer: string } | null = null
  for (const p of peers) {
    const v = p.presence.appVersion
    if (p.forgotten || deviceOf(p.presence) !== 'pc' || countsClosed(p.presence) || now - p.fileSeenAt >= FRESH_MS || !parseVersion(v)) continue
    if (compareVersions(v, PHONE_SUPPORT_FROM) >= 0) continue
    if (worst && (compareVersions(v, worst.appVersion) > 0 || (compareVersions(v, worst.appVersion) === 0 && p.presence.computer > worst.computer))) continue
    worst = { name: deviceName(p.presence), appVersion: v, computer: p.presence.computer }
  }
  return worst ? { name: worst.name, appVersion: worst.appVersion } : null
}

/** The warning the phone shows (the newer version first – its update fixes more), or null. */
export function phoneVersionWarning(self: { appVersion: string }, peers: Seen, now: number): PhoneVersionWarning | null {
  const newer = newerVersionPeer(self, peers, now)
  if (newer)
    return {
      kind: 'newer',
      name: newer.name,
      appVersion: newer.appVersion,
      text: `Na urządzeniu „${newer.name}” działa nowsza wersja Regulated Day (${newer.appVersion}) niż na tym telefonie (${self.appVersion}). Zaktualizuj telefon w AltStore – zapisywanie działa dalej.`
    }
  const old = oldComputer(peers, now)
  if (old)
    return {
      kind: 'old',
      name: old.name,
      appVersion: old.appVersion,
      text: `Komputer „${old.name}” ma wersję ${old.appVersion} – sprzed obsługi telefonu (od ${PHONE_SUPPORT_FROM}). Zaktualizuj na nim Regulated Day – zapisywanie na telefonie działa dalej.`
    }
  return null
}
