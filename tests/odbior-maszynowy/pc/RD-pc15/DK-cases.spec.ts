/**
 * RD-pc15 – 1.52.2-DK.1: „Usuń” of a sprawa double-clicked, and Enter held (repeated) on it – one removal, one message, nothing red.
 */
import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { plAt, shot, tmp } from './helpers'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

const NOW = plAt('2027-02-10', 15)

test('1.52.2-DK.1: dwuklik „Usuń” sprawy i przytrzymany Enter – jedno usunięcie', async () => {
  const dir = tmp('dk1')
  seedAwake(dir, [], { at: NOW })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  const casesOnDisk = () => {
    try {
      return readdirSync(join(dir, 'requests')).length
    } catch {
      return -1
    }
  }
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      const rows = page.getByTestId('cases-inbox-list').getByTestId('case-row')
      for (const [i, t] of ['Próba A', 'Sąsiad B', 'Próba C'].entries()) {
        await page.waitForTimeout(400)
        if (!(await page.getByTestId('case-add-title').isVisible())) await page.getByTestId('case-new').click()
        await page.getByTestId('case-add-title').fill(t)
        await page.getByTestId('case-add-title').press('Enter')
        await expect(rows).toHaveCount(i + 1, { timeout: 15_000 })
      }
      await expect(rows).toHaveCount(3, { timeout: 15_000 })
      console.log('DK.1 requests dir count', casesOnDisk())
      const rowOf = async (title: string) => {
        for (let i = 0; i < (await rows.count()); i++) if ((await rows.nth(i).getByTestId('case-title').inputValue()) === title) return rows.nth(i)
        throw new Error(`no row ${title}`)
      }
      const toasts = page.getByTestId('toast')
      const errorsShown = page.locator('[data-testid="toast"][role="alert"]')

      // Double click on „Usuń”.
      const a = await rowOf('Próba A')
      await a.getByTestId('case-expand').click()
      const btn = a.getByTestId('request-remove')
      await expect(btn).toBeVisible()
      await shot(page, '1.52.2-DK.1-0-rozwiniety')
      await btn.dblclick()
      await expect(rows).toHaveCount(2, { timeout: 15_000 })
      await page.waitForTimeout(1500)
      const texts = await toasts.allInnerTexts()
      console.log('DK.1 toasts after dblclick:', JSON.stringify(texts))
      await shot(page, '1.52.2-DK.1-1-po-dwukliku')
      expect(texts.filter((t) => t.includes('usunięte')).length).toBe(1)
      await expect(errorsShown).toHaveCount(0)
      const left = await Promise.all([0, 1].map((i) => rows.nth(i).getByTestId('case-title').inputValue()))
      expect(left.sort()).toEqual(['Próba C', 'Sąsiad B'])
      // „Cofnij” brings it back.
      await toasts.filter({ hasText: 'usunięte' }).getByTestId('toast-action').click()
      await expect(rows).toHaveCount(3, { timeout: 15_000 })
      await expect(errorsShown).toHaveCount(0)
      await page.waitForTimeout(500)
      for (const t of await toasts.all()) await t.getByTestId('toast-close').click().catch(() => undefined)

      // Enter held on „Usuń” (repeats of the key).
      const c = await rowOf('Próba C')
      await c.getByTestId('case-expand').click()
      const btnC = c.getByTestId('request-remove')
      await btnC.focus()
      await page.keyboard.down('Enter')
      await page.keyboard.down('Enter')
      await page.keyboard.down('Enter')
      await page.keyboard.up('Enter')
      await expect(rows).toHaveCount(2, { timeout: 15_000 })
      await page.waitForTimeout(1500)
      const texts2 = await toasts.allInnerTexts()
      console.log('DK.1 toasts after Enter held:', JSON.stringify(texts2))
      await shot(page, '1.52.2-DK.1-2-po-enter')
      expect(texts2.filter((t) => t.includes('usunięte')).length).toBe(1)
      await expect(errorsShown).toHaveCount(0)
      const left2 = await Promise.all([0, 1].map((i) => rows.nth(i).getByTestId('case-title').inputValue()))
      expect(left2.sort()).toEqual(['Próba A', 'Sąsiad B'])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
