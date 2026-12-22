// RD-tel02: the computer's part of TEL-9.1 (Electron, out/) – run: xvfb-run -a npx playwright test -c tests/odbior-maszynowy/tel/RD-tel02/pc.config.ts
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: '*.e2e.ts',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [['line']],
  outputDir: '../../../../test-results/odbior-maszynowy/RD-tel02/pw-pc'
})
