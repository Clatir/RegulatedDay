/**
 * The 10 last versions that ran on this computer, with their first and last start and their crashes (spec „Pliki na
 * OneDrive”, .presence: E1 copies this into the computer's presence; the rules of leading, freezing and installing at
 * night read it from there). Kept locally in versions.json of the app data.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeSyncAtomic } from '../update/files'

export interface VersionRun {
  version: string
  firstRun: number
  lastRun: number
  crashes: number
}

export const KEPT_VERSIONS = 10

export function withRun(list: VersionRun[], version: string, crashedVersion: string | null, now: number): VersionRun[] {
  const out = list.map((v) => ({ ...v }))
  if (crashedVersion) {
    const c = out.find((v) => v.version === crashedVersion)
    if (c) c.crashes++
    else out.push({ version: crashedVersion, firstRun: now, lastRun: now, crashes: 1 })
  }
  const cur = out.find((v) => v.version === version)
  if (cur) cur.lastRun = now
  else out.push({ version, firstRun: now, lastRun: now, crashes: 0 })
  return out.sort((a, b) => b.lastRun - a.lastRun).slice(0, KEPT_VERSIONS)
}

/**
 * The version whose crash counts as the release's (versions.json, then the presence: the night installation on the other
 * computers waits for the next release): the previous run's after a crash – never a run of this version while its files
 * disagree with its manifest (spec „Instalacja, aktualizacje i log”, T285: a crash on an unfinished installation is no
 * crash of the release; the log keeps it). `unfinished`: the version whose files this start found disagreeing (its banner
 * „nie dokończyła się”); only the running version's files are checked, so only its own previous run is let off.
 */
export function releaseCrash(crashed: string | null, running: string, unfinished: string | null): string | null {
  return crashed != null && !(crashed === running && unfinished === running) ? crashed : null
}

/** The versions recorded on this computer (none, or an unreadable file: an empty list). */
export function readVersions(userData: string): VersionRun[] {
  try {
    const o = JSON.parse(readFileSync(join(userData, 'versions.json'), 'utf8')) as { versions?: VersionRun[] }
    return Array.isArray(o.versions) ? o.versions.filter((v) => typeof v?.version === 'string' && typeof v.firstRun === 'number') : []
  } catch {
    return []
  }
}

export function recordRun(userData: string, version: string, crashedVersion: string | null, log: (level: 'info' | 'warn', msg: string) => void, now = Date.now()): void {
  const file = join(userData, 'versions.json')
  let list: VersionRun[] = []
  try {
    const o = JSON.parse(readFileSync(file, 'utf8')) as { versions?: VersionRun[] }
    if (Array.isArray(o.versions)) list = o.versions.filter((v) => typeof v?.version === 'string')
  } catch {
    list = []
  }
  try {
    // Through a temporary file: a cut write would empty the history of versions and crashes (A5-09).
    writeSyncAtomic(file, `${JSON.stringify({ format: 1, versions: withRun(list, version, crashedVersion, now) }, null, 2)}\n`)
    if (crashedVersion) log('warn', `awaria wersji ${crashedVersion} zapisana`)
  } catch (e) {
    log('warn', `versions.json: ${e instanceof Error ? e.message : String(e)}`)
  }
}
