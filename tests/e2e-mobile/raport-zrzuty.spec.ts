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

test('C: dwa usunięcia pod rząd – jeden dymek', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  await foldMorning(page)
  const settled = () => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  for (const id of ['r7', 'r8']) {
    const t = page.getByTestId(`block-${id}`)
    await t.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))
    const b = (await t.boundingBox())!
    await page.touchscreen.tap(b.x + Math.min(80, b.width / 2), b.y + b.height / 2)
    await expect(page.getByTestId('phone-block-panel')).toBeVisible()
    await page.getByTestId('block-remove').tap()
    if (await page.getByTestId('delete-ask-yes').count()) await page.getByTestId('delete-ask-yes').tap()
    for (let i = 0; i < 3 && (await page.getByTestId('phone-sheet-close').count()); i++) await page.getByTestId('phone-sheet-close').first().tap()
    await expect(page.getByTestId(`block-${id}`)).toHaveCount(0)
    await settled()
  }
  await expect(page.locator('[data-toast] > div')).toHaveCount(1)
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'tel-dymek')
})
