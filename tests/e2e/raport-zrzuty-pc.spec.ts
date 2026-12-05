// Ciąg autonomiczny (D974): zrzuty komputera do `docs/raport-autonomiczny.md` („po” paczki). Poza CI – tylko z RD_RAPORT=<folder>.
// Dane zmyślone (bez danych użytkownika); dzień jutrzejszy – zrzut nie zależy od godziny przebiegu.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { DEFAULT_SESSIONS } from '../../src/shared/model/settings'
import { addDays } from '../../src/shared/time/zone'
import { launch } from './app'
import { seedAwake } from './seedAwake'

const OUT = process.env.RD_RAPORT ?? ''
test.skip(!OUT, 'zrzuty raportu – tylko z RD_RAPORT')

const block = (id: string, name: string, startMin: number, durationMin: number, categoryId = 'inne') => ({ id, name, categoryId, startMin, durationMin, fixed: false })

/** Jutro: kilka bloków dnia pracy. */
function seed(): string {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-raport-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  const rel = paths.day(tomorrow)
  mkdirSync(dirname(join(dataDir, rel)), { recursive: true })
  const blocks = [block('raport', 'Raport tygodniowy', 9 * 60, 90), block('kurs', 'Kurs angielskiego', 13 * 60, 60), block('ogrod', 'Ogród na balkonie', 15 * 60, 60)]
  writeFileSync(join(dataDir, rel), JSON.stringify({ schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 7 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks }, null, 2))
  return dataDir
}

async function snap(page: Page, name: string): Promise<void> {
  mkdirSync(OUT, { recursive: true })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(OUT, `${name}.png`) })
}

test('C: przeniesienie bloku – dymek „Przeniesiono … · Cofnij”', async () => {
  const { app, page } = await launch({ env: { RD_DATA_DIR: seed() }, args: ['--force-device-scale-factor=2'] })
  try {
    await page.setViewportSize({ width: 1280, height: 800 }).catch(() => undefined)
    await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('day-next').click()
    const tile = page.getByTestId('block-ogrod')
    await expect(tile).toBeVisible({ timeout: 15_000 })
    await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const box = (await tile.boundingBox())!
    await page.mouse.move(box.x + 60, box.y + 14)
    await page.mouse.down()
    await page.mouse.move(box.x + 60, box.y + 14 + 50, { steps: 4 })
    await page.mouse.move(box.x + 60, box.y + 14 + 99, { steps: 4 })
    await page.mouse.up()
    await expect(page.locator('[data-toast] [role="status"]').filter({ hasText: 'Przeniesiono' })).toHaveCount(1)
    await page.mouse.move(5, 400)
    await snap(page, 'pc-przeniesienie')
  } finally {
    await app.close()
  }
})
