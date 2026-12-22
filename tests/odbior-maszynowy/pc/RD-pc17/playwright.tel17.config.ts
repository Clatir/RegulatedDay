// RD-pc17: the phone points of the batch (the built phone web app out/mobile in Chromium the size of an iPhone, like playwright.tel.config.ts) – the
// specs `*.tel.ts` of this folder (the pc config skips them: not `.spec`).
import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const chromium = process.env.RD_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined)

export default defineConfig({
  testDir: '.',
  testMatch: '*.tel.ts',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['line']],
  outputDir: '../../../../test-results/odbior-maszynowy/RD-pc17/pw-tel',
  use: {
    ...devices['iPhone 13'],
    browserName: 'chromium',
    deviceScaleFactor: 1,
    launchOptions: chromium ? { executablePath: chromium } : {},
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw'
  }
})
