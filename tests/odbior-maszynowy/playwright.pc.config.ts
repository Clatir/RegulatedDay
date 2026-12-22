// Machine acceptance (odbiór maszynowy, T6267): scripts that walk the points of docs/odbior.md against the built app (out/)
// under xvfb. Not part of CI – run per batch: xvfb-run -a npx playwright test -c tests/odbior-maszynowy/playwright.pc.config.ts tests/odbior-maszynowy/pc/<batch>
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'pc',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  retries: 0,
  reporter: [['line']],
  outputDir: '../../test-results/odbior-maszynowy/pc'
})
