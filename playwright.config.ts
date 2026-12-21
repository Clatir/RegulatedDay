// adapted from FI playwright.config.ts @ de81f2b
// adapted from FI playwright.config.ts @ 8ebcf98 (forbidOnly, the reporter tests/playwright-nonempty.ts)
import { defineConfig } from '@playwright/test'

// The Windows job of CI retries a failed test once and lists the flaky ones (plan: one automatic retry and a log of flaky
// tests); everywhere else a failure is a failure.
const windowsCi = !!process.env.CI && process.platform === 'win32'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 1,
  retries: windowsCi ? 1 : 0,
  // A `test.only` left in a file fails CI, and so does a run (a shard) without a single test (FI C-1, T700).
  forbidOnly: !!process.env.CI,
  reporter: windowsCi
    ? [['list'], ['json', { outputFile: 'test-results/e2e-report.json' }], ['./tests/playwright-nonempty.ts']]
    : process.env.CI
      ? [['dot'], ['./tests/playwright-nonempty.ts']]
      : [['dot']],
  outputDir: 'test-results'
})
