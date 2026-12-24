/**
 * D1103: Ctrl+C and Ctrl+V in „Szablony” – the block of one template copied, another template made (the focus stays on the list),
 * Ctrl+V puts it there at the same hour; „Cofnij” takes it out.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('„Szablony” (D1103): Ctrl+C na bloku szablonu, Ctrl+V w nowym szablonie – ten sam blok o tej samej godzinie', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-template-paste-'))
  seedAwake(dataDir, [])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      const timeline = page.getByTestId('template-timeline')
      const hours = timeline.getByTestId('timeline-hours')
      await hours.scrollIntoViewIfNeeded()
      const box = (await hours.boundingBox())!
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await expect(page.getByTestId('block-name')).toBeFocused({ timeout: 15_000 })
      await page.keyboard.type('Do kilku szablonów')
      await page.keyboard.press('Enter')
      const tile = timeline.locator('[data-block-title="Do kilku szablonów"]')
      await expect(tile).toBeVisible({ timeout: 15_000 })
      const hoursText = /\d\d:\d\d–\d\d:\d\d/.exec((await tile.textContent()) ?? '')![0]
      await tile.click()
      await page.keyboard.press('Control+C')
      await page.getByTestId('template-new').click()
      await expect(page.getByTestId('template-name')).toHaveValue('Nowy szablon')
      await expect(tile).toHaveCount(0)
      await page.keyboard.press('Control+V')
      await expect(tile).toBeVisible({ timeout: 15_000 })
      await expect(tile).toContainText(hoursText)
      const line = page.getByTestId('group-line-template')
      await expect(line).toContainText('Wklejono 1 blok')
      await line.getByRole('button', { name: 'Cofnij' }).click()
      await expect(tile).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
