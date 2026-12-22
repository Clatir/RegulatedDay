// Machine acceptance of the phone points (T6267): the built phone web app (out/mobile, `npm run build:mobile:e2e`) in Chromium
// the size of an iPhone, like playwright.mobile.config.ts. Not part of CI.
import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const chromium = process.env.RD_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined)

export default defineConfig({
  testDir: 'tel',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['line']],
  outputDir: '../../test-results/odbior-maszynowy/tel',
  use: {
    ...devices['iPhone 13'],
    browserName: 'chromium',
    launchOptions: chromium ? { executablePath: chromium } : {},
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw'
  }
})
