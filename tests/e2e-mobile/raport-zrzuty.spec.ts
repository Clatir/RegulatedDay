// Ciąg autonomiczny (D974): zrzuty telefonu do `docs/raport-autonomiczny.md` – „przed” (z `main` sprzed paczki) i „po”.
// Poza CI – tylko z RD_RAPORT=<folder> (pliki `<folder>/<nazwa>.png`). Dane zmyślone z `przegladPhone.ts` (bez danych użytkownika).
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { closePhones, foldMorning, go, openPhone } from './przegladPhone'

const OUT = process.env.RD_RAPORT ?? ''
test.skip(!OUT, 'zrzuty raportu – tylko z RD_RAPORT')
test.use({ deviceScaleFactor: 2 })
test.afterEach(closePhones)

/** Zrzut widoku (bez dolnych `cut` px, gdy podane) – PNG w folderze raportu. */
async function snap(page: Page, name: string, clip?: { y: number; h: number }): Promise<void> {
  mkdirSync(OUT, { recursive: true })
  const vp = page.viewportSize()!
  await page.screenshot({ path: join(OUT, `${name}.png`), ...(clip ? { clip: { x: 0, y: clip.y, width: vp.width, height: clip.h } } : {}) })
}

test('E: „Dziś” – oś z blokiem w tle', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  await foldMorning(page)
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'tel-dzis')
})

test('E: „Sprawy”', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  await go(page, 'requests')
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'tel-sprawy')
})

test('E: „Tydzień · 3 dni”', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  await go(page, 'week')
  await expect(page.getByTestId('week').first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'tel-3dni')
})
