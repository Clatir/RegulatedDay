// adapted from FI playwright.update.config.ts @ de81f2b
// adapted from FI playwright.update.config.ts @ 8ebcf98 (forbidOnly, the reporter tests/playwright-nonempty.ts)
import { defineConfig } from '@playwright/test'

/** Windows CI only: the helper's self-test, the installer and the update paths (tests/update, see ci.yml). */
export default defineConfig({
  testDir: 'tests/update',
  timeout: 15 * 60_000,
  expect: { timeout: 30_000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  // A `test.only` left in a file fails CI, and so does a shard of the scenarios without a single test (FI C-1, T700).
  forbidOnly: !!process.env.CI,
  // One JSON report per step of CI (RD_REPORT): the log of flaky tests reads them all.
  reporter: process.env.CI
    ? [['list'], ['json', { outputFile: `test-results/update-${process.env.RD_REPORT ?? 'all'}-report.json` }], ['./tests/playwright-nonempty.ts']]
    : [['list']],
  // One folder per step too: a run clears its outputDir, and two steps of one job (install, paths) must not clear each other's.
  outputDir: `test-results/update-${process.env.RD_REPORT ?? 'all'}`
})
