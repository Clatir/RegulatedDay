// RD-pc19: 1.55.0-OS.6 – a full group (limit N): „Dodaj blok równolegle” and the column of hours give a draft right after the group with a note.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { pause, shot, showMin, yOf } from './helpers'

async function offerAt(page: Page, min: number, label: string): Promise<void> {
  const hours = page.getByTestId('timeline-hours')
  const offer = page.getByTestId('axis-offer')
  await expect(async () => {
    await showMin(page, min)
    const box = (await hours.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, (await yOf(page, min)) + 2)
    await expect(offer).toHaveText(label, { timeout: 1000 })
  }).toPass({ timeout: 20_000 })
}

test('1.55.0-OS.6: pełna grupa – szkic zaraz po grupie z dymkiem', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc19-os6-'))
  seedAwake(
    dataDir,
    [
      { id: 'x', categoryId: 'inne', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'X' },
      { id: 'z', categoryId: 'inne', startMin: 9 * 60, durationMin: 90, fixed: false, origin: 'user', name: 'Z', alongside: 'x' }
    ],
    { at }
  )
  const rdFile = join(dataDir, 'rd.json')
  const rd = JSON.parse(readFileSync(rdFile, 'utf8'))
  writeFileSync(rdFile, JSON.stringify({ ...rd, general: { ...(rd.general ?? {}), parallelMax: 2 } }, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-x')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-x')).toHaveAttribute('data-lane', /\/2$/)
      const draft = page.getByTestId('draft-tile')
      // „Dodaj blok równolegle” on the full group: right after it (Z ends 10:30), a note.
      await page.getByTestId('block-x').scrollIntoViewIfNeeded()
      await page.getByTestId('block-x').click({ button: 'right', position: { x: 10, y: 20 } })
      await page.getByTestId('block-menu-parallel').click()
      await expect(draft).toHaveAttribute('data-start', String(10 * 60 + 30))
      const toast = page.getByTestId('toast').filter({ hasText: 'Najwyżej 2 bloki naraz' })
      await expect(toast.first()).toBeVisible({ timeout: 5_000 })
      console.log('OS.6 dymek:', await toast.first().innerText())
      await shot(page, '1.55.0-OS.6-01-pelna-grupa-menu')
      await page.keyboard.press('Escape')
      await expect(draft).toHaveCount(0)
      await pause(500)
      // The column of hours at 9:15 inside the full group – the draft after it too.
      await offerAt(page, 9 * 60 + 15, '+ Blok 09:15')
      await page.getByTestId('axis-offer').click()
      await expect(draft).toHaveAttribute('data-start', String(10 * 60 + 30))
      await expect(page.getByTestId('toast').filter({ hasText: 'Najwyżej 2 bloki naraz' }).first()).toBeVisible({ timeout: 5_000 })
      await shot(page, '1.55.0-OS.6-02-pelna-grupa-kolumna')
      await page.keyboard.press('Escape')
    })
    console.log('errors:', errors)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
