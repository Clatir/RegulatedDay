// RD-pc05 · E8n.1: a session begun from the sessions' layer and then removed („Usuń”) keeps the name „Sesja NY” on the axis
// („Sesja NY · poza planem”) and in bloki.csv; a block „Sesja tradingowa” added by hand keeps „Sesja tradingowa”. The app is started
// three times on the same folder with its clock later each time (RD_TEST_NOW) – a run of 40 min is tall enough on the axis to show its marks.
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot } from './shot'

const tileText = (page: Page, title: string) => page.locator(`[data-block-title="${title}"]`)

test('E8n.1 usunięta zaczęta sesja zostaje „Sesja NY” na osi i w CSV; ręczna „Sesja tradingowa” zostaje sobą', async () => {
  test.setTimeout(600_000)
  // NY session 08:00–11:00 New York = 14:00–17:00 Polish time in winter (the session's layer of the day answered „tak”).
  const at = runDayAt(14 * 60 + 5)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc05-e8n1-'))
  const userData = join(mkdtempSync(join(tmpdir(), 'rd-pc05-e8n1-ud-')), 'userData')
  const { today, dayFile } = seedAwake(dataDir, [{ id: 'st', categoryId: 'sesja', startMin: 18 * 60, durationMin: 30, fixed: false, origin: 'user' }], { at })
  const day = JSON.parse(readFileSync(dayFile, 'utf8')) as Record<string, unknown>
  writeFileSync(dayFile, JSON.stringify({ ...day, date: today, sessions: { londyn: 'no', ny: 'yes' } }))
  const csvDir = mkdtempSync(join(tmpdir(), 'rd-pc05-csv-'))
  let nyId = ''

  // 1) 14:05 – the session of the layer started from its panel.
  {
    const { app, page } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at, userData })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
        await expect(tileText(page, 'Sesja NY')).toHaveCount(1, { timeout: 60_000 })
        nyId = (await tileText(page, 'Sesja NY').getAttribute('data-tile-id'))!
        await expect(page.getByTestId('block-st')).toHaveAttribute('data-block-title', 'Sesja tradingowa')
        await shot(page, 'E8n.1-00-sesja-ny-z-warstwy')
        await openBlock(page.getByTestId(`block-${nyId}`))
        await page.getByTestId('block-timer-start').click()
        await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 20_000 })
        await page.waitForTimeout(3_000)
      })
    } finally {
      await app.close()
    }
  }

  // 2) 14:45 – „Usuń” of the running session; then the hand-made „Sesja tradingowa” started.
  {
    const { app, page } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at + 40 * 60_000, userData })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
        await expect(page.getByTestId(`block-${nyId}`)).toBeVisible({ timeout: 60_000 })
        // The bar asks about the run the app's quit cut off (the app was closed for 40 min) – „Trwał do teraz”.
        const keep = page.getByTestId('bar-main').getByRole('button', { name: 'Trwał do teraz' })
        await expect(keep).toBeVisible({ timeout: 20_000 })
        await expect(page.getByTestId('bar-main')).toContainText('Sesja NY – przerwany zamknięciem aplikacji')
        await keep.click()
        await expect(keep).toHaveCount(0, { timeout: 20_000 })
        await openBlock(page.getByTestId(`block-${nyId}`))
        await page.getByTestId('block-remove').click()
        const ny = tileText(page, 'Sesja NY')
        await expect(ny).toHaveCount(1, { timeout: 20_000 })
        await expect(ny.locator('[data-tile-hours]')).toContainText('poza planem', { timeout: 20_000 })
        console.log('oś po „Usuń” sesji:', await ny.locator('[data-tile-hours]').textContent())
        await page.keyboard.press('Escape')
        await ny.scrollIntoViewIfNeeded()
        await shot(page, 'E8n.1-01-os-sesja-ny-poza-planem')
        await openBlock(page.getByTestId('block-st'))
        await page.getByTestId('block-timer-start').click()
        await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 20_000 })
        await page.waitForTimeout(3_000)
      })
    } finally {
      await app.close()
    }
  }

  // 3) 15:30 – „Usuń” of the running „Sesja tradingowa”; the axis and the CSV.
  {
    const { app, page } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at + 85 * 60_000, userData })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
        await expect(page.getByTestId('block-st')).toBeVisible({ timeout: 60_000 })
        const keep = page.getByTestId('bar-main').getByRole('button', { name: 'Trwał do teraz' })
        if (await keep.isVisible().catch(() => false)) {
          await keep.click()
          await expect(keep).toHaveCount(0, { timeout: 20_000 })
        }
        await openBlock(page.getByTestId('block-st'))
        await page.getByTestId('block-remove').click()
        const st = tileText(page, 'Sesja tradingowa')
        await expect(st).toHaveCount(1, { timeout: 20_000 })
        await expect(st.locator('[data-tile-hours]')).toContainText('poza planem', { timeout: 20_000 })
        await expect(tileText(page, 'Sesja NY')).toHaveCount(1)
        await page.keyboard.press('Escape')
        await tileText(page, 'Sesja NY').scrollIntoViewIfNeeded()
        await shot(page, 'E8n.1-02-os-po-obu-usunieciach')
        const axis = await page.locator('[data-block-title]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-block-title')} | ${e.querySelector('[data-tile-hours]')?.textContent ?? ''}`))
        console.log('oś:', JSON.stringify(axis))

        await app.evaluate(({ dialog }, dir) => {
          dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [dir] })) as unknown as typeof dialog.showOpenDialog
        }, csvDir)
        await page.getByTestId('nav-settings').click()
        await expect(page.getByTestId('settings-data')).toBeVisible()
        await page.getByTestId('csv-export').click()
        await expect.poll(() => readdirSync(csvDir).filter((f) => f.endsWith('.csv')).length, { timeout: 20_000 }).toBe(3)
        const csv = readFileSync(join(csvDir, 'bloki.csv'), 'utf8')
        console.log('bloki.csv:\n' + csv)
        const rows = csv.replace(/^\uFEFF/, '').trim().split(/\r?\n/).slice(1).map((r) => r.split(';')[1])
        expect(rows).toContain('Sesja NY')
        expect(csv).toMatch(/Sesja NY;Sesja tradingowa;praca;;;14:05;14:45;40/)
        expect(rows.filter((r) => r === 'Sesja tradingowa')).toHaveLength(1)
        // The axis and the CSV name the blocks alike.
        const axisNames = axis.map((a) => a.split(' | ')[0])
        for (const r of rows) expect(axisNames).toContain(r)
      })
    } finally {
      await app.close()
    }
  }
})
