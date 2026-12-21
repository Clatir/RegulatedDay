// adapted from FI tests/unit/e2e-mobile-errors.test.ts @ 8ebcf98
// The phone's E2E fail on an error the page did not handle – each spec of `tests/e2e-mobile/` takes `test`
// (and `expect`) from `page-errors.ts`, whose fixture collects `pageerror` and fails the test with them; none from Playwright itself
// (a new spec written so would let them pass unseen).
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const DIR = join(__dirname, '..', 'e2e-mobile')
const specs = readdirSync(DIR).filter((f) => f.endsWith('.spec.ts'))

/** The names a file imports as values (not `type …`) from `from`. */
function valuesFrom(source: string, from: string): string[] {
  const out: string[] = []
  const re = /import\s+(type\s+)?\{([^}]*)\}\s*from\s*'([^']+)'/g
  for (let m = re.exec(source); m; m = re.exec(source)) {
    if (m[3] !== from || m[1]) continue
    for (const part of m[2]!.split(',')) {
      const name = part.trim()
      if (name && !name.startsWith('type ')) out.push(name.split(/\s+as\s+/)[0]!.trim())
    }
  }
  return out
}

describe('dryf FI #8 (FI T688): E2E telefonu padają na nieobsłużonym błędzie strony', () => {
  it('są specyfikacje do sprawdzenia', () => {
    expect(specs.length).toBeGreaterThan(5)
  })

  it.each(specs)('%s bierze test (i expect) z page-errors.ts, nic z @playwright/test poza typami', (file) => {
    const source = readFileSync(join(DIR, file), 'utf8')
    expect(valuesFrom(source, '@playwright/test')).toEqual([])
    expect(valuesFrom(source, './page-errors')).toContain('test')
  })

  it('wspólny mechanizm zbiera pageerror i oblewa test na końcu', () => {
    const source = readFileSync(join(DIR, 'page-errors.ts'), 'utf8')
    expect(source).toMatch(/page\.on\('pageerror'/)
    expect(source).toMatch(/auto: true/)
    expect(source).toMatch(/expect\(errors, .*\)\.toEqual\(\[\]\)/)
  })
})
