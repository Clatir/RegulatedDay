// The checksum of the shared decision-profile skill (scripts/profile-sum.mjs): the copy in this repository must match
// the sum saved next to it, and line endings must not change the sum.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { checkProfileCopy, PROFILE_SKILL, PROFILE_SUM, profileSum } from '../../scripts/profile-sum.mjs'

const tmp: string[] = []
function repo(files: Record<string, string>): URL {
  const dir = mkdtempSync(join(tmpdir(), 'profile-sum-'))
  tmp.push(dir)
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return pathToFileURL(`${dir}/`)
}
afterEach(() => {
  for (const dir of tmp.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('profileSum', () => {
  it('is the SHA-256 of the text in lower-case hex', () => {
    expect(profileSum('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('does not depend on line endings', () => {
    expect(profileSum('a\r\nb\r\n')).toBe(profileSum('a\nb\n'))
    expect(profileSum('a\r\nb\r\n')).not.toBe(profileSum('a\nb'))
  })
})

describe('checkProfileCopy', () => {
  const text = '# Profil\n\nzasada\n'

  it('accepts a copy that matches the saved sum (also with CRLF)', () => {
    const lf = checkProfileCopy(repo({ [PROFILE_SKILL]: text, [PROFILE_SUM]: `${profileSum(text)}\n` }))
    expect(lf.ok).toBe(true)
    expect(lf.line).toBe(`ok  ${PROFILE_SKILL}: suma zgodna z SHA256`)
    const crlf = checkProfileCopy(repo({ [PROFILE_SKILL]: text.replace(/\n/g, '\r\n'), [PROFILE_SUM]: `${profileSum(text)}\n` }))
    expect(crlf.ok).toBe(true)
  })

  it('rejects a changed copy and puts the new sum in the hint', () => {
    const changed = `${text}dopisek\n`
    const res = checkProfileCopy(repo({ [PROFILE_SKILL]: changed, [PROFILE_SUM]: `${profileSum(text)}\n` }))
    expect(res.ok).toBe(false)
    if (res.ok) return
    expect(res.line).toBe(`ZMIENIONY ${PROFILE_SKILL}: suma ${profileSum(changed)} ≠ zapisana ${profileSum(text)}`)
    expect(res.hint).toContain(profileSum(changed))
    expect(res.hint).toContain('Clatir/claude-config')
  })

  it('rejects a copy without the SHA256 file', () => {
    const res = checkProfileCopy(repo({ [PROFILE_SKILL]: text }))
    expect(res.ok).toBe(false)
    expect(res.line).toBe(`BRAK ${PROFILE_SUM}`)
  })

  it('rejects a missing SKILL.md', () => {
    const res = checkProfileCopy(repo({ [PROFILE_SUM]: `${profileSum(text)}\n` }))
    expect(res.ok).toBe(false)
    expect(res.line).toBe(`BRAK ${PROFILE_SKILL}`)
  })

  it('this repository: the copy matches the saved sum', () => {
    const res = checkProfileCopy(new URL('../../', import.meta.url))
    expect(res.line).toMatch(/^ok /)
    expect(res.ok).toBe(true)
  })
})
