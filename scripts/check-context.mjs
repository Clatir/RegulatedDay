#!/usr/bin/env node
// adapted from FI scripts/check-context.mjs @ e2cd030
// Keeps the files Claude Code loads on its own small: CLAUDE.md (every turn of every session and subagent),
// docs/postep.md (read on every resume) and the path-scoped rules in .claude/rules/. Fails CI when one outgrows
// its limit – history belongs in CHANGELOG.md and docs/archiwum/, module knowledge in .claude/rules/.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { checkProfileCopy, PROFILE_SKILL } from './profile-sum.mjs'

const root = new URL('../', import.meta.url)
const limits = [
  { file: 'CLAUDE.md', lines: 200, kb: 20 },
  // D351: the progress log is read on every resume – state and queue only, finished entries go to docs/archiwum/.
  { file: 'docs/postep.md', lines: 250, kb: 20 },
  // The registers of decisions have a limit too (spec „Dokumenty w repozytorium”): replaced decisions go to the archive.
  // D and T are in separate files (D308), T in three (T535, T840).
  { file: 'docs/decyzje.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne.md', lines: 1000, kb: 200 },
  // T535: T1–T399 in a file of their own; T840: T400–T499 too; T857: T500–T599.
  { file: 'docs/decyzje-techniczne-T1-T399.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne-T400-T499.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne-T500-T599.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne-T600-T699.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne-T700-T999.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne-T1000-T1099.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne-T1100-T1999.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne-T1997-T2999.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne-T3000-T3999.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne-T4000-T4899.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne-T4900-T5649.md', lines: 1000, kb: 200 },
]
const rules = new URL('.claude/rules/', root)
if (existsSync(rules)) {
  for (const name of readdirSync(rules).filter((n) => n.endsWith('.md')).sort()) {
    limits.push({ file: `.claude/rules/${name}`, lines: 200, kb: 20 })
  }
}

// The shared decision-profile skill (a copy, see profile-sum.mjs): limited like the rules; a missing file is reported below.
if (existsSync(new URL(PROFILE_SKILL, root))) limits.push({ file: PROFILE_SKILL, lines: 200, kb: 20 })

let failed = false
for (const { file, lines, kb } of limits) {
  const text = readFileSync(new URL(file, root), 'utf8')
  const count = text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
  const size = Buffer.byteLength(text) / 1024
  const ok = count <= lines && size <= kb
  console.log(`${ok ? 'ok ' : 'ZA DUŻY'} ${file}: ${count} / ${lines} linii, ${size.toFixed(1)} / ${kb} KB`)
  if (!ok) failed = true
}
// The shared decision-profile skill must match the sum saved next to it (a silent edit of the copy fails CI).
const limitsFailed = failed
const profile = checkProfileCopy(root)
console.log(profile.line)
if (!profile.ok) {
  console.error(profile.hint)
  failed = true
}

if (failed) {
  // The hint about history and rules fits only the limits; the profile copy has its own hint above.
  if (limitsFailed) console.error('Historia → CHANGELOG.md albo docs/archiwum/, wiedza modułu → .claude/rules/<moduł>.md.')
  process.exit(1)
}
