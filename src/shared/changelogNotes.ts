import { compareVersions } from './update'

/**
 * One version's section of CHANGELOG.md (D829): the text under its `## <version>` heading up to the next `## ` heading,
 * trimmed; empty when the file has no such section. The version is matched whole (`1.4.0` never takes `1.47.0`).
 */
export function versionNotes(changelog: string, version: string): string {
  const lines = changelog.split(/\r?\n/)
  const start = lines.findIndex((l) => l.trimEnd() === `## ${version}`)
  if (start < 0) return ''
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((l) => l.startsWith('## '))
  return (end < 0 ? rest : rest.slice(0, end)).join('\n').trim()
}

/** Every release of CHANGELOG.md, the newest first as the file has them (Ustawienia → „Co nowego”, D1099). */
export function releases(changelog: string): Array<{ version: string; text: string }> {
  return changelog
    .split(/\r?\n/)
    .filter((l) => l.startsWith('## '))
    .map((l) => l.slice(3).trim())
    .map((version) => ({ version, text: versionNotes(changelog, version) }))
}

/** The version from which „Co nowego” was not closed yet on this computer (D1099): the one closed, before that the one that ran here last. */
export function notesSeenAt(updates: { notesSeen: string | null; lastRunVersion: string | null }, current: string): string {
  return updates.notesSeen ?? updates.lastRunVersion ?? current
}

/** The line „Co nowego” waits: the app is newer than the version of `notesSeenAt`. */
export function notesDue(updates: { notesSeen: string | null; lastRunVersion: string | null }, current: string): boolean {
  try {
    return compareVersions(current, notesSeenAt(updates, current)) > 0
  } catch {
    return false
  }
}
