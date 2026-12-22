import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { seed, shot, tmp } from './helpers'

test('E8d.1 nowa długość + od razu „stały” bez pytania o inny komputer; ↑ kroku rutyny zostaje po zmianie ekranu; prośba „Zrobione teraz” z paska liczy się „dziś” z minutami', async () => {
  const at = runDayAt()
  const dataDir = tmp('rd-pc03-e8d1-')
  const today = seed(dataDir, at, { sessions: false })
  const dayPath = join(dataDir, 'days', today.slice(0, 4), `${today}.json`)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      // The request from the bar first (its minutes run while the rest is done).
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      if (!(await page.evaluate(async () => (await window.rd.widget()).night))) await page.getByTestId('bar-main').getByTestId('bar-group-more').click()
      await page.getByTestId('bar-group-request').click()
      await page.getByTestId('bar-request-now-mama').click()
      await expect(page.getByTestId('bar-request')).toContainText('Prośba: Mama · 0:0')
      const reqStart = Date.now()
      // A new length and at once „stały”.
      await expect(page.getByTestId('block-late')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-late'))
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.getByTestId('block-duration').fill('1h')
      await page.getByTestId('block-fixed').getByText('stały', { exact: true }).click()
      await expect.poll(() => {
        const b = (JSON.parse(readFileSync(dayPath, 'utf8')) as { blocks: Array<{ id: string; durationMin: number; fixed: boolean }> }).blocks.find((x) => x.id === 'late')
        return `${b?.durationMin}|${b?.fixed}`
      }, { timeout: 15_000 }).toBe('60|true')
      await page.waitForTimeout(2000)
      await expect(page.locator('body')).not.toContainText('spotkała się ze zmianą')
      await expect(page.locator('body')).not.toContainText('innego komputera')
      await shot(page, 'E8d.1-1-dlugosc-i-staly')
      // The routine: ↑ at the second step – first, and still first after another screen.
      await page.getByTestId('nav-routines').click()
      await page.getByTestId('routine-new').click()
      await expect(page.getByTestId('routine-editor')).toBeVisible()
      await page.getByTestId('step-add-normal').click()
      const steps = page.getByTestId('steps-normal')
      for (const [i, name] of [[1, 'woda'], [2, 'kot']] as const) {
        const f = steps.getByLabel(`Krok ${i}`, { exact: true })
        await f.fill(name)
        await f.press('Enter')
        await expect(f).toHaveValue(name)
      }
      await page.getByTestId('step-up-normal-1').click()
      await expect(steps.getByLabel('Krok 1', { exact: true })).toHaveValue('kot')
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('today')).toBeVisible()
      await page.getByTestId('nav-routines').click()
      if (!(await page.getByTestId('routine-editor').isVisible().catch(() => false))) await page.getByTestId('routine-item').last().click()
      await expect(page.getByTestId('steps-normal').getByLabel('Krok 1', { exact: true })).toHaveValue('kot')
      await expect(page.getByTestId('steps-normal').getByLabel('Krok 2', { exact: true })).toHaveValue('woda')
      await shot(page, 'E8d.1-2-rutyna-po-zmianie-ekranu')
      // The request ended after at least a minute; the counters say „dziś: 1 (N min)”.
      const wait = 65_000 - (Date.now() - reqStart)
      if (wait > 0) await page.waitForTimeout(wait)
      await page.getByTestId('bar-request-end').click()
      await expect(page.getByTestId('bar-request')).toHaveCount(0)
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('request-counters')).toContainText(/dziś: 1 \(\d+ min\)/, { timeout: 30_000 })
      await shot(page, 'E8d.1-3-liczniki-prosb')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
