// scripts/check-context.mjs (dryf #14, FI T562): every range file of the register T is limited the day it is made – found
// by its name, never by a list someone has to remember – and the ranges in the names do not overlap (but the known pair, T1997).
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { PROFILE_SKILL, PROFILE_SUM, profileSum } from '../../scripts/profile-sum.mjs'

const SCRIPT = join(process.cwd(), 'scripts', 'check-context.mjs')
const tmp: string[] = []

afterEach(() => {
  for (const d of tmp.splice(0)) rmSync(d, { recursive: true, force: true })
})

/** A tree with the files the script always reads, small, plus `files`. */
function tree(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'rd-check-context-'))
  tmp.push(dir)
  const skill = '# profil\n'
  const all: Record<string, string> = {
    'CLAUDE.md': '# RD\n',
    'docs/postep.md': '# postęp\n',
    'docs/decyzje.md': '# D\n',
    'docs/decyzje-techniczne.md': '# T\n',
    [PROFILE_SKILL]: skill,
    [PROFILE_SUM]: `${profileSum(skill)}\n`,
    ...files
  }
  for (const [rel, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), text)
  }
  return dir
}

function check(dir: string): { status: number | null; out: string; err: string } {
  const r = spawnSync(process.execPath, [SCRIPT, '--root', dir], { encoding: 'utf8' })
  return { status: r.status, out: r.stdout, err: r.stderr }
}

const lines = (n: number) => '| T |\n'.repeat(n)

describe('check-context: pliki zakresów rejestru T', () => {
  it('nowy plik zakresu trafia na listę limitów bez dopisywania go do skryptu', () => {
    const ok = check(tree({ 'docs/decyzje-techniczne-T1-T399.md': lines(10), 'docs/decyzje-techniczne-T6000-T6999.md': lines(10) }))
    expect(ok.status, ok.err).toBe(0)
    expect(ok.out).toContain('ok  docs/decyzje-techniczne-T6000-T6999.md: 10 / 1000 linii')
    expect(ok.out).toContain('ok  docs/decyzje-techniczne-T1-T399.md: 10 / 1000 linii')

    const big = check(tree({ 'docs/decyzje-techniczne-T6000-T6999.md': lines(1001) }))
    expect(big.status).toBe(1)
    expect(big.out).toContain('ZA DUŻY docs/decyzje-techniczne-T6000-T6999.md: 1001 / 1000 linii')
  })

  it('zakresy w nazwach nie nachodzą na siebie – poza znaną parą T1997', () => {
    const known = check(tree({ 'docs/decyzje-techniczne-T1100-T1999.md': lines(1), 'docs/decyzje-techniczne-T1997-T2999.md': lines(1) }))
    expect(known.status, known.err).toBe(0)
    expect(known.out).toContain('ok  zakresy T: 2 plików')

    const overlap = check(tree({ 'docs/decyzje-techniczne-T1-T399.md': lines(1), 'docs/decyzje-techniczne-T300-T499.md': lines(1) }))
    expect(overlap.status).toBe(1)
    expect(overlap.err).toContain('BŁĄD zakresów T: docs/decyzje-techniczne-T300-T499.md nachodzi na docs/decyzje-techniczne-T1-T399.md')
  })
})
