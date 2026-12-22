import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { shot, tmp } from './helpers'

test('E8e.2 folder wybrany, ale niedostępny: pasek „Folder danych jest teraz niedostępny – ponawiam · Otwórz okno”, bez bloku i odliczania; menu bez „Próba”; „Otwórz okno” otwiera okno główne', async () => {
  const gone = join(tmp('rd-pc03-e8e2-'), 'OneDrive', 'RD-nie-ma')
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: gone } })
  try {
    await withMainLog(userData, async () => {
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-line-nofolder')).toContainText('Folder danych jest teraz niedostępny – ponawiam', { timeout: 60_000 })
      await expect(bar.getByTestId('bar-line-nofolder')).not.toContainText('Brak folderu danych')
      await expect(bar.getByTestId('bar-countdown')).toHaveCount(0)
      await expect(bar.getByTestId('bar-block')).toHaveCount(0)
      await expect(bar.locator('body')).not.toContainText('Analiza tygodnia')
      const buttons = await bar.locator('button:visible').allInnerTexts()
      test.info().annotations.push({ type: 'bar-buttons', description: JSON.stringify(buttons) })
      await expect(bar.getByTestId('bar-act-nofolder-open')).toBeVisible()
      await shot(bar, 'E8e.2-1-pasek-niedostepny')
      // The side menu without „Próba”.
      await expect(page.getByTestId('nav-today')).toBeVisible()
      await expect(page.locator('nav, aside').first()).not.toContainText('Próba')
      await shot(page, 'E8e.2-2-okno-niedostepny')
      // „Otwórz okno” from the bar: the main window hidden first, then shown.
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')?.hide())
      await bar.getByTestId('bar-act-nofolder-open').click()
      await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day Test' && w.isVisible())), { timeout: 15_000 }).toBe(true)
    })
  } finally {
    await app.close()
  }
})

test('E8e.2 żaden folder niewybrany: „Brak folderu danych · Otwórz okno”', async () => {
  const { app, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-line-nofolder')).toContainText('Brak folderu danych', { timeout: 30_000 })
      await expect(bar.getByTestId('bar-countdown')).toHaveCount(0)
      await expect(bar.getByTestId('bar-act-nofolder-open')).toBeVisible()
      await shot(bar, 'E8e.2-3-pasek-brak-folderu')
    })
  } finally {
    await app.close()
  }
})
