// adapted from FI playwright.mobile.config.ts @ adfd8dd
// adapted from FI playwright.mobile.config.ts @ 8ebcf98 (forbidOnly, the reporter tests/playwright-nonempty.ts)
// The phone's E2E (T4000): the built web app (`npm run build:mobile:e2e`) in a browser the size of an iPhone. Chromium by
// default (the Linux CI, this machine); RD_PHONE_BROWSER=webkit runs it in the iPhone's engine (macOS CI).
import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const browser = (process.env.RD_PHONE_BROWSER as 'chromium' | 'webkit' | undefined) ?? 'chromium'
// The browser of this container when Playwright's own of its version is not installed.
const chromium = process.env.RD_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined)
// A local run under `faketime` (ZT2): the browser without libfaketime – it takes the test's clock from the test server's script.
const faked = process.env.FAKETIME != null && (process.env.LD_PRELOAD ?? '').includes('faketime')

export default defineConfig({
  testDir: 'tests/e2e-mobile',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  // A `test.only` left in a file fails CI, and so does a run without a single test (FI C-1, T700).
  forbidOnly: !!process.env.CI,
  // Locally dots only – a line per test fills Claude's context (T529); CI keeps the full list.
  reporter: process.env.CI ? [['list'], ['./tests/playwright-nonempty.ts']] : [['dot']],
  outputDir: 'test-results/mobile',
  use: {
    ...devices['iPhone 13'],
    browserName: browser,
    launchOptions: {
      ...(browser === 'chromium' && chromium ? { executablePath: chromium } : {}),
      ...(faked ? { env: { ...process.env, LD_PRELOAD: '' } as Record<string, string> } : {})
    },
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw'
  }
})
