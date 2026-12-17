#!/usr/bin/env node
// The shared decision-profile skill (.claude/skills/profil-decyzji/) is a copy of the one in the private repository
// Clatir/claude-config (skills/profil-decyzji); the same copy lives in RegulatedDay, FinancialIntel and TradingJournal.
// SHA256 next to SKILL.md holds the sum of the copy, so a silent edit of one repository's copy turns CI red: change the
// source first, copy it to all three repositories and write the new sum. Line endings do not count (a Windows checkout
// may turn LF into CRLF), so the sum is taken after every CRLF becomes LF. Identical in all three repositories.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

export const PROFILE_SKILL = '.claude/skills/profil-decyzji/SKILL.md'
export const PROFILE_SUM = '.claude/skills/profil-decyzji/SHA256'

const SOURCE = 'Kopia wspólnego profilu decyzji – źródło: Clatir/claude-config, skills/profil-decyzji.'

/** SHA-256 (lower-case hex) of the text with every CRLF turned into LF. */
export function profileSum(text) {
  return createHash('sha256').update(text.replace(/\r\n/g, '\n'), 'utf8').digest('hex')
}

/** Compares SKILL.md with the sum saved next to it; `rootUrl` is the URL of the repository directory (ending in `/`). */
export function checkProfileCopy(rootUrl) {
  const skill = new URL(PROFILE_SKILL, rootUrl)
  const sum = new URL(PROFILE_SUM, rootUrl)
  const missing = [PROFILE_SKILL, PROFILE_SUM].filter((_, i) => !existsSync(i === 0 ? skill : sum))
  if (missing.length) {
    return {
      ok: false,
      line: missing.map((file) => `BRAK ${file}`).join('\n'),
      hint: `${SOURCE} Skopiuj stamtąd brakujące pliki (SKILL.md i SHA256).`,
    }
  }
  const actual = profileSum(readFileSync(skill, 'utf8'))
  const saved = readFileSync(sum, 'utf8').trim()
  if (actual === saved) return { ok: true, line: `ok  ${PROFILE_SKILL}: suma zgodna z SHA256` }
  return {
    ok: false,
    line: `ZMIENIONY ${PROFILE_SKILL}: suma ${actual} ≠ zapisana ${saved}`,
    hint: `${SOURCE} Zmień najpierw źródło, skopiuj SKILL.md do RegulatedDay, FinancialIntel i TradingJournal, a do SHA256 wpisz nową sumę: ${actual}.`,
  }
}
