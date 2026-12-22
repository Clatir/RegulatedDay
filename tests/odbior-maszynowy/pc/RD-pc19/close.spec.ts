// RD-pc19: 1.53.0-DJ.2 – „Zamknij dzień” with the day's answer untouched: no question, the card shows „jak zwykle · domyślnie”
// after closing, „Cofnij” opens the day and takes the default back.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { logicalDayOf, logicalMinuteOf } from '../../../../src/shared/time/day'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { logOf, pause, rawLog, setRitualFrom, SHOTS } from './helpers'

test('1.53.0-DJ.2: „Zamknij dzień” bez odpowiedzi – „jak zwykle · domyślnie”, bez pytania; „Cofnij” otwiera dzień', async () => {
  const now = runDayAt(20 * 60)
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const at = (min: number) => Math.floor(min / 5) * 5
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc19-close-'))
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'inne', startMin: at(nowMin - 300), durationMin: 60, fixed: false, origin: 'user', name: 'Pisanie' },
      { id: 'b', categoryId: 'analiza', startMin: at(nowMin - 200), durationMin: 60, fixed: false, origin: 'user', name: 'Analiza' }
    ],
    { at: now }
  )
  setRitualFrom(dataDir, today)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })
      await page.evaluate((d) => window.rd.confirmPast(d, ['a', 'b']), today)
      await pause(1000)
      await page.evaluate(() => window.rd.widgetAction('endWork'))
      const card = page.getByTestId('ritual')
      await expect(card).toBeVisible({ timeout: 30_000 })
      const day = page.getByTestId('ritual-day')
      await expect(page.getByTestId('ritual-feel-day-default')).toBeVisible()
      console.log('DJ.2 przed zamknięciem:', (await day.innerText()).replace(/\n/g, ' | '))
      await card.screenshot({ path: join(SHOTS, '1.53.0-DJ.2-01-przed-zamknieciem.png') })
      // „Zamknij dzień”: at once, no question about the untouched answer.
      await page.getByTestId('ritual-close').click()
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'ritual.close').length, { timeout: 15_000 }).toBe(1)
      const dialogs = await page.getByRole('dialog').count()
      const felt = logOf(dataDir, today).filter((e) => e.k === 'day.felt')
      console.log('DJ.2 po zamknięciu – okien:', dialogs, '| day.felt:', JSON.stringify(felt.map((e) => ({ feel: e.feel, byDefault: e.byDefault }))))
      expect(dialogs).toBe(0)
      expect(felt.map((e) => [e.feel, e.byDefault])).toEqual([['usual', true]])
      const toast = page.getByTestId('toast').filter({ hasText: 'Zamknięto' })
      await expect(toast.first()).toBeVisible({ timeout: 10_000 })
      console.log('DJ.2 dymek:', await toast.first().innerText())
      // The card again (the closed day): „Jak zwykle” with „domyślnie”.
      await expect(card).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('ritual-feel-day-default')).toBeVisible({ timeout: 15_000 })
      console.log('DJ.2 karta po zamknięciu:', (await day.innerText()).replace(/\n/g, ' | '))
      await card.screenshot({ path: join(SHOTS, '1.53.0-DJ.2-02-po-zamknieciu.png') })
      // „Cofnij” of the closing: the day open, nothing counted as an answer.
      await toast.first().getByTestId('toast-action').click()
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'ritual.close').length, { timeout: 15_000 }).toBe(0)
      const left = logOf(dataDir, today).filter((e) => e.k === 'day.felt')
      console.log('DJ.2 po Cofnij – day.felt:', JSON.stringify(left), '| undo:', rawLog(dataDir, today).filter((e) => e.k === 'undo').length)
      expect(left).toEqual([])
      await expect(page.getByTestId('ritual-day-hint')).toHaveText(/odpowiedź zamyka dzień/, { timeout: 15_000 })
      console.log('DJ.2 karta po Cofnij:', (await day.innerText()).replace(/\n/g, ' | '))
      await card.screenshot({ path: join(SHOTS, '1.53.0-DJ.2-03-po-cofnij.png') })
    })
    console.log('errors:', errors)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
