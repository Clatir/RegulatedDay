// RD-pc16: the phone points of the batch (the built phone web app, out/mobile) in Chromium the size of an iPhone – like
// tests/odbior-maszynowy/playwright.tel.config.ts, only for the files `*.tel.ts` of this folder.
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
  outputDir: '../../../../test-results/odbior-maszynowy/RD-pc16/pw-tel',
  use: {
    ...devices['iPhone 13'],
    deviceScaleFactor: 1,
    browserName: 'chromium',
    launchOptions: chromium ? { executablePath: chromium } : {},
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw'
  }
})
