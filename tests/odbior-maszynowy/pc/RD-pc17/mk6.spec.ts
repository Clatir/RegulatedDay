// RD-pc17: 1.67.0-MK.6 – with „Mniej pytań” on, the end of a block of a category asks no „Jak poszło?”; after „Jest lepiej” the next block's end asks
// again. (Over 90 min of work – „Przerwa?” – and „Dalej?” once: the unit tests widget-view „D1072”.)
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt, TEST_MINUTE } from '../../../helpers/testClock'
import { pause } from './helpers'

const S = 'test-results/odbior-maszynowy/RD-pc17'

async function workAndFinish(page: Page, id: string): Promise<void> {
  await openBlock(page.getByTestId(`block-${id}`))
  await page.getByTestId('block-timer-start').click()
  await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
  await pause(62_000)
  await page.getByTestId('block-finish').click()
  await page.keyboard.press('Escape')
}

test('1.67.0-MK.6: „Mniej pytań” – koniec bloku bez „Jak poszło?”; po „Jest lepiej” pytanie wraca', async () => {
  test.setTimeout(6 * 60_000)
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-mk6-'))
  const start = Math.floor(TEST_MINUTE / 5) * 5
  seedAwake(dataDir, [
    { id: 'a', categoryId: 'inne', startMin: start, durationMin: 30, fixed: false, origin: 'user', name: 'Pierwszy' },
    { id: 'b', categoryId: 'analiza', startMin: start + 60, durationMin: 30, fixed: false, origin: 'user', name: 'Drugi' }
  ], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-group-more')).toBeVisible({ timeout: 15_000 })
      await bar.getByTestId('bar-group-more').click()
      await bar.getByTestId('bar-fewer').click()
      await expect(bar.getByText('Włączono „Mniej pytań”')).toBeVisible({ timeout: 15_000 })
      await workAndFinish(page, 'a')
      await pause(8_000)
      const lines1 = await bar.locator('[data-testid^="bar-line-"]').allInnerTexts()
      console.log('MK.6 linie paska po końcu bloku („Mniej pytań”):', lines1.map((l) => l.replace(/\s+/g, ' ')))
      await bar.screenshot({ path: `${S}/1.67.0-MK.6-02-bez-jak-poszlo.png` })
      expect(lines1.some((l) => /Jak poszło/.test(l))).toBe(false)
      // „Jest lepiej” – the questions come back.
      if (!(await bar.getByTestId('bar-more-actions').isVisible())) await bar.getByTestId('bar-group-more').click()
      await expect(bar.getByTestId('bar-fewer')).toHaveText('Jest lepiej')
      await bar.getByTestId('bar-fewer').click()
      await expect(bar.getByText('Wyłączono „Mniej pytań”')).toBeVisible({ timeout: 15_000 })
      await workAndFinish(page, 'b')
      const felt = bar.locator('[data-testid^="bar-line-"]').filter({ hasText: /Jak poszło/ })
      await expect(felt.first()).toBeVisible({ timeout: 20_000 })
      console.log('MK.6 po „Jest lepiej”:', (await felt.first().innerText()).replace(/\s+/g, ' '))
      await bar.screenshot({ path: `${S}/1.67.0-MK.6-03-po-jest-lepiej.png` })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
