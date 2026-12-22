// Machine acceptance RD-pc05: screenshots of the key states (deviceScaleFactor 1 – the app's own window under xvfb).
import { join, resolve } from 'node:path'
import type { Page } from '@playwright/test'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc05')

export async function shot(page: Page, name: string): Promise<string> {
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}
