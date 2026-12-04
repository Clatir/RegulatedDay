// The verdict of the CI job „Windows (instalator, pomocnik, E2E, aktualizacje)” (T4835): `scripts/ci-verdict.mjs`.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SCRIPT = join(process.cwd(), 'scripts', 'ci-verdict.mjs')
const BUILDS = ['same-tree', 'windows-build']

type Need = { result: string; outputs?: Record<string, string> }

function verdict(needs: Record<string, Need> | string, builds = BUILDS) {
  const env = { ...process.env, NEEDS: typeof needs === 'string' ? needs : JSON.stringify(needs) }
  return spawnSync(process.execPath, [SCRIPT, ...builds], { encoding: 'utf8', env })
}

/** The needs of a run: same-tree with its answer, the builds and the tests with the results given. */
function run(tested: boolean, results: Partial<Record<string, string>> = {}): Record<string, Need> {
  const jobs = ['test', 'helper', 'e2e', 'node-gate', 'windows-build', 'windows-tests', 'windows-e2e', 'windows-install', 'windows-scenarios']
  const needs: Record<string, Need> = { 'same-tree': { result: results['same-tree'] ?? 'success', outputs: { tested: String(tested) } } }
  for (const job of jobs) needs[job] = { result: results[job] ?? 'success', outputs: {} }
  return needs
}

const skippedTests = { test: 'skipped', helper: 'skipped', e2e: 'skipped', 'node-gate': 'skipped', 'windows-tests': 'skipped', 'windows-e2e': 'skipped', 'windows-install': 'skipped', 'windows-scenarios': 'skipped' }

describe('ci-verdict.mjs', () => {
  it('passes when every job succeeded', () => {
    expect(verdict(run(false)).status).toBe(0)
  })

  it('fails on a failed or a cancelled job and names it', () => {
    const failed = verdict(run(false, { 'windows-scenarios': 'failure' }))
    expect(failed.status).toBe(1)
    expect(failed.stdout).toContain('::error::Zadanie windows-scenarios: failure.')
    const cancelled = verdict(run(false, { e2e: 'cancelled' }))
    expect(cancelled.status).toBe(1)
    expect(cancelled.stdout).toContain('::error::Zadanie e2e: cancelled.')
  })

  it('a skipped test job passes only for a tree tested in a pull request', () => {
    expect(verdict(run(false, { 'windows-install': 'skipped' })).status).toBe(1)
    const tested = verdict(run(true, skippedTests))
    expect(tested.status).toBe(0)
    expect(tested.stdout).toContain('testy pominięte')
  })

  it('a tested tree still needs its builds and every job that ran to pass', () => {
    expect(verdict(run(true, { ...skippedTests, 'windows-build': 'skipped' })).status).toBe(1)
    expect(verdict(run(true, { ...skippedTests, 'windows-build': 'failure' })).status).toBe(1)
    expect(verdict(run(true, { ...skippedTests, helper: 'failure' })).status).toBe(1)
  })

  it('fails when same-tree did not succeed (its answer is not trusted) or the needs are missing', () => {
    expect(verdict(run(true, { ...skippedTests, 'same-tree': 'failure' })).status).toBe(1)
    expect(verdict({}).status).toBe(1)
    expect(verdict('not json').status).toBe(1)
  })
})
