// RD-pc18: the phone part of 1.64.0-SS.10 – the built phone web app (out/mobile, e2e mode) in Chromium the size of an iPhone, as playwright.tel.config.ts.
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
  outputDir: '../../../../test-results/odbior-maszynowy/RD-pc18/pw-tel',
  use: {
    ...devices['iPhone 13'],
    browserName: 'chromium',
    launchOptions: chromium ? { executablePath: chromium } : {},
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw'
  }
})
