// The shape of CI (T4833–T4839) pinned in ci.yml: what the review rounds fixed must not come back.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (...path: string[]) => readFileSync(join(process.cwd(), ...path), 'utf8').replace(/\r\n/g, '\n')
const ci = read('.github', 'workflows', 'ci.yml')

/** A job's YAML: from its key to the next job's key (both indented by two spaces). */
function job(id: string): string {
  const from = ci.indexOf(`\n  ${id}:\n`)
  expect(from, `job ${id}`).toBeGreaterThan(-1)
  const rest = ci.slice(from + 1)
  const next = rest.slice(1).search(/\n {2}[a-z][a-z0-9-]*:\n/)
  return next === -1 ? rest : rest.slice(0, next + 1)
}

/** A step's YAML: from `- name: <name>` to the next step of its job. */
function step(block: string, name: string): string {
  const from = block.indexOf(`- name: ${name}`)
  expect(from, `step ${name}`).toBeGreaterThan(-1)
  const next = block.indexOf('\n      - ', from)
  return block.slice(from, next === -1 ? undefined : next)
}

/** The ids in the job's `needs:` line. */
const needsOf = (block: string): string[] =>
  (/\n {4}needs: \[?([^\]\n]*)\]?\n/.exec(block)?.[1] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

const TESTS = ['test', 'helper', 'e2e', 'node-gate', 'windows-tests', 'windows-e2e', 'windows-install', 'windows-scenarios']

describe('ci.yml', () => {
  it('the final job keeps its name, runs after a failure and a cancel, has a limit and publishes only after a passing verdict', () => {
    const w = job('windows')
    expect(w).toContain('name: Windows (instalator, pomocnik, E2E, aktualizacje)')
    expect(w).toMatch(/\n {4}if: \$\{\{ always\(\) && /)
    expect(w).toMatch(/\n {4}timeout-minutes: \d+\n/)
    expect(needsOf(w)).toEqual(expect.arrayContaining(['same-tree', 'windows-build', ...TESTS]))
    const verdict = step(w, 'Every job passed')
    expect(verdict).toContain('if: always()')
    expect(verdict).toContain('run: node scripts/ci-verdict.mjs same-tree windows-build')
    const publish = step(w, 'Publish v<version> (once per version)')
    expect(publish).toContain("if: ${{ success() && !cancelled() && github.event_name == 'push' }}")
    expect(w.indexOf('ci-verdict.mjs')).toBeLessThan(w.indexOf('Publish v<version>'))
  })

  it('a red Linux job of a pull request cancels the run; a push never does', () => {
    for (const id of ['test', 'helper', 'e2e', 'node-gate']) {
      const block = job(id)
      expect(block, id).toContain('actions: write')
      const cancel = step(block, 'Cancel the run (pull request)')
      expect(cancel, id).toContain("if: failure() && github.event_name == 'pull_request'")
      expect(cancel, id).toContain('gh run cancel ${{ github.run_id }}')
    }
  })

  it('windows-install builds the helper before install.spec (the unpackaged app runs it from build/helper)', () => {
    const block = job('windows-install')
    const helper = block.indexOf('run: npm run build:helper')
    expect(helper).toBeGreaterThan(-1)
    expect(helper).toBeLessThan(block.indexOf('tests/update/install.spec.ts'))
  })

  it('windows-e2e runs the packaged E2E, with a limit, before the helper self-test (its run clears test-results)', () => {
    const block = job('windows-e2e')
    const e2e = step(block, 'E2E spakowanej aplikacji z prawdziwym pomocnikiem')
    expect(e2e).toMatch(/timeout-minutes: \d+/)
    expect(block.indexOf('- name: E2E spakowanej aplikacji')).toBeLessThan(block.indexOf('- name: Samotest pomocnika'))
  })

  it('the scenarios run on four machines, each test a group of its own, each step of the update tests in its own folder', () => {
    const block = job('windows-scenarios')
    expect(block).toContain('shard: [1, 2, 3, 4]')
    expect(block).toContain('fail-fast: false')
    expect(block).toContain('tests/update/scenarios.spec.ts --shard=${{ matrix.shard }}/4')
    expect(block).toContain('RD_REPORT: scenarios-${{ matrix.shard }}')
    // `default` keeps the whole file in one group: --shard would give all of it to the first machine.
    expect(read('tests', 'update', 'scenarios.spec.ts')).toContain("test.describe.configure({ mode: 'parallel' })")
    expect(read('playwright.update.config.ts')).toContain("outputDir: `test-results/update-${process.env.RD_REPORT ?? 'all'}`")
  })

  it('the tested tree is left only after every test passed, in a pull request', () => {
    const block = job('tested-tree')
    expect(block).toContain("if: ${{ success() && github.event_name == 'pull_request' }}")
    expect(needsOf(block)).toEqual(expect.arrayContaining([...TESTS, 'windows-build', 'ios']))
  })
})
