// adapted from FI playwright.mobile.config.ts @ adfd8dd
// The phone's E2E (T4000): the built web app (`npm run build:mobile:e2e`) in a browser the size of an iPhone. Chromium by
// default (the Linux CI, this machine); RD_PHONE_BROWSER=webkit runs it in the iPhone's engine (macOS CI).
import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const browser = (process.env.RD_PHONE_BROWSER as 'chromium' | 'webkit' | undefined) ?? 'chromium'
// The browser of this container when Playwright's own of its version is not installed.
const chromium = process.env.RD_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined)

export default defineConfig({
  testDir: 'tests/e2e-mobile',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  // Locally dots only – a line per test fills Claude's context (T529); CI keeps the full list.
  reporter: process.env.CI ? [['list']] : [['dot']],
  outputDir: 'test-results/mobile',
  use: {
    ...devices['iPhone 13'],
    browserName: browser,
    ...(browser === 'chromium' && chromium ? { launchOptions: { executablePath: chromium } } : {}),
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw'
  }
})
