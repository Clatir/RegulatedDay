/**
 * D810: a device of the folder running a newer version of the app than this one – the phone warns of it and saves on (no mode of reading
 * only). Pure: the caller gives the presences as it sees them (`PresenceStore.peers()` – forgotten ones already left out, or `all()`).
 */
import { compareVersions, parseVersion } from '../update'
import { deviceName, deviceOf, type Device, type Presence } from './presence'

export interface NewerPeer {
  computer: string
  /** As the window names it (`deviceName`: a phone – „iPhone”). */
  name: string
  device: Device
  appVersion: string
}

/**
 * The device with the newest version above `self.appVersion` (semver – `compareVersions`; a tie – the lower id), or null: of every device
 * not forgotten – a closed or sleeping one too, no condition of presence (D843, T4467: the warning of D810 must not vanish when the
 * computer is shut). A version that does not parse – its own too – never counts.
 */
export function newerVersionPeer(self: { appVersion: string }, peers: ReadonlyArray<{ presence: Presence; forgotten?: boolean }>): NewerPeer | null {
  if (!parseVersion(self.appVersion)) return null
  let best: NewerPeer | null = null
  for (const p of peers) {
    if (p.forgotten) continue
    const v = p.presence.appVersion
    if (!parseVersion(v) || compareVersions(v, self.appVersion) <= 0) continue
    const c = p.presence.computer
    if (best && (compareVersions(v, best.appVersion) < 0 || (compareVersions(v, best.appVersion) === 0 && c > best.computer))) continue
    best = { computer: c, name: deviceName(p.presence), device: deviceOf(p.presence), appVersion: v }
  }
  return best
}
