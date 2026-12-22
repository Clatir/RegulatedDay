// RD-pc18: 1.56.0-CD.1 / CD.3 – the move's toast „Przeniesiono … · Cofnij”, one toast at a time, two Ctrl+Z take both moves back in turn.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot, tmpData } from './helpers'

const block = (id: string, name: string, startMin: number, durationMin: number) => ({ id, name, categoryId: 'inne', startMin, durationMin, fixed: false })
const saved = (file: string, id: string) => (JSON.parse(readFileSync(file, 'utf8')) as { blocks: Array<{ id: string; startMin: number }> }).blocks.find((b) => b.id === id)!.startMin

async function drag(page: Page, id: string, dy: number): Promise<void> {
  const tile = page.getByTestId(`block-${id}`)
  await tile.scrollIntoViewIfNeeded()
  const box = (await tile.boundingBox())!
  await page.mouse.move(box.x + 40, box.y + 14)
  await page.mouse.down()
  await page.mouse.move(box.x + 40, box.y + 14 + dy / 2, { steps: 4 })
  await page.mouse.move(box.x + 40, box.y + 14 + dy, { steps: 4 })
  await page.mouse.up()
}

test('1.56.0-CD.1/CD.3 – dymek przeniesienia, jeden dymek naraz, dwa Ctrl+Z przywracają oba bloki', async () => {
  const dataDir = tmpData('cd')
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  const rel = paths.day(tomorrow)
  const file = join(dataDir, rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify({ schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 240, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [block('raport', 'Raport', 600, 60), block('notatki', 'Notatki', 780, 60)] }, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-raport')).toBeVisible({ timeout: 15_000 })
      const toasts = page.locator('[data-toast] [role="status"]')
      await drag(page, 'raport', 66)
      await expect.poll(() => saved(file, 'raport')).not.toBe(600)
      await expect(toasts.filter({ hasText: 'Przeniesiono „Raport”' })).toHaveCount(1)
      await shot(page, '1.56.0-CD.1-01-dymek-przeniesiono')
      await drag(page, 'notatki', 66)
      await expect.poll(() => saved(file, 'notatki')).not.toBe(780)
      // One toast – the second change's.
      await expect(toasts.filter({ hasText: 'Przeniesiono „Notatki”' })).toHaveCount(1)
      await expect(toasts.filter({ hasText: 'Cofnij' })).toHaveCount(1)
      await expect(toasts.filter({ hasText: 'Przeniesiono „Raport”' })).toHaveCount(0)
      await shot(page, '1.56.0-CD.3-01-jeden-dymek')
      console.log('toasts:', await toasts.allTextContents())
      await page.mouse.move(5, 5)
      await page.keyboard.press('Control+z')
      await expect.poll(() => saved(file, 'notatki')).toBe(780)
      expect(saved(file, 'raport')).not.toBe(600)
      await page.keyboard.press('Control+z')
      await expect.poll(() => saved(file, 'raport')).toBe(600)
      await shot(page, '1.56.0-CD.3-02-po-dwoch-ctrl-z')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
