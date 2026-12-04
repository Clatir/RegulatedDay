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
