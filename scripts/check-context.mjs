#!/usr/bin/env node
// adapted from FI scripts/check-context.mjs @ e2cd030
// adapted from FI scripts/check-context.mjs @ 8ebcf98 (the range files of T found by their name – FI T562)
// Keeps the files Claude Code loads on its own small: CLAUDE.md (every turn of every session and subagent),
// docs/postep.md (read on every resume) and the path-scoped rules in .claude/rules/. Fails CI when one outgrows
// its limit – history belongs in CHANGELOG.md and docs/archiwum/, module knowledge in .claude/rules/.
// node scripts/check-context.mjs [--root <folder>]  – `--root`: another tree (the tests)
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkProfileCopy, PROFILE_SKILL } from './profile-sum.mjs'

const at = process.argv.indexOf('--root')
const root = at >= 0 && process.argv[at + 1] ? pathToFileURL(`${resolve(process.argv[at + 1])}/`) : new URL('../', import.meta.url)
const limits = [
  { file: 'CLAUDE.md', lines: 200, kb: 20 },
  // D351: the progress log is read on every resume – state and queue only, finished entries go to docs/archiwum/.
  { file: 'docs/postep.md', lines: 250, kb: 20 },
  // The registers of decisions have a limit too (spec „Dokumenty w repozytorium”): replaced decisions go to the archive.
  // D and T are in separate files (D308); the older T in range files (T535, T840, …), found below by their name.
  { file: 'docs/decyzje.md', lines: 1000, kb: 200 },
  { file: 'docs/decyzje-techniczne.md', lines: 1000, kb: 200 },
]
// Every range file of T (`docs/decyzje-techniczne-T<from>-T<to>.md`), in order: a new one is limited the day it is made,
// with no list to remember (FI T562).
const RANGE_FILE = /^decyzje-techniczne-T(\d+)-T(\d+)\.md$/
const ranges = readdirSync(new URL('docs/', root))
  .map((name) => ({ name, m: RANGE_FILE.exec(name) }))
  .filter(({ m }) => m)
  .map(({ name, m }) => ({ file: `docs/${name}`, from: Number(m[1]), to: Number(m[2]) }))
  .sort((a, b) => a.from - b.from)
for (const { file } of ranges) limits.push({ file, lines: 1000, kb: 200 })
// The ranges in the names never overlap – but for one known pair: T1997 split the register at T1997 into a file whose name
// still says T1999 (it holds T1100–T1996).
const KNOWN_OVERLAPS = new Set(['docs/decyzje-techniczne-T1100-T1999.md docs/decyzje-techniczne-T1997-T2999.md'])
const overlaps = []
for (let i = 1; i < ranges.length; i++) {
  const [a, b] = [ranges[i - 1], ranges[i]]
  if (b.from <= a.to && !KNOWN_OVERLAPS.has(`${a.file} ${b.file}`)) overlaps.push(`${b.file} nachodzi na ${a.file}`)
}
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
for (const o of overlaps) console.error(`BŁĄD zakresów T: ${o}`)
if (overlaps.length) failed = true
else console.log(`ok  zakresy T: ${ranges.length} plików, bez nakładania (poza znanym T1997)`)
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
