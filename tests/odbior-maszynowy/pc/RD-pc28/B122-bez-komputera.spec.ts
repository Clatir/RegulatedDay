// 1.22-B.2 (D475, D487) and 1.22-B.3 (D486, D490, D483): blocks away from the computer start by themselves at their hour once nobody has been at the
// computer for 10 min of their time. Under xvfb no real input reaches the X server (Playwright's clicks go to the page), so the system's idle time
// grows from the start – the app sees nobody at the computer. A return to the computer cannot be made here.
import { expect, test, type Page } from '@playwright/test'
import { launch } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { logOf, shot, tmp } from './helpers'

/** Tue 17.11.2026 09:55 Polish. */
const NOW = Date.parse('2026-11-17T08:55:00Z')
const TODAY = '2026-11-17'
const at = (hhmm: string) => Date.parse(`2026-11-17T${String(Number(hhmm.slice(0, 2)) - 1).padStart(2, '0')}:${hhmm.slice(3)}:00Z`)

async function autos(page: Page): Promise<string[]> {
  const bar = page.getByTestId('bar-main')
  if (!(await bar.getByTestId('bar-autos').isVisible())) await bar.getByTestId('bar-group-more').click()
  await expect(bar.getByTestId('bar-autos')).toBeVisible({ timeout: 15_000 })
  const toggles = bar.locator('[data-testid^="bar-autos-toggle-"]')
  for (let i = 0; i < (await toggles.count()); i++) if ((await toggles.nth(i).getAttribute('aria-pressed')) !== 'true') await toggles.nth(i).click()
  return bar.getByTestId('bar-auto').allInnerTexts()
}

test('1.22-B.2 posiłek bez komputera zaczyna się sam o swojej godzinie; „Cofnij” usuwa start i nie zaczyna go znowu', async () => {
  test.setTimeout(1_500_000)
  const dir = tmp('b222')
  seedAwake(dir, [{ id: 'm', categoryId: 'posilek', startMin: 10 * 60, durationMin: 30, fixed: false, origin: 'user' }], { at: NOW })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    await expect.poll(() => logOf(dir, TODAY).some((e) => e.k === 'block.start' && e.block === 'm'), { timeout: 1_200_000, intervals: [10_000] }).toBe(true)
    const start = logOf(dir, TODAY).find((e) => e.k === 'block.start' && e.block === 'm')!
    console.log('1.22-B.2 start:', JSON.stringify(start), 'czas teraz:', await app.evaluate(() => Date.now()))
    expect(start.at).toBe(at('10:00'))
    expect(start.autoRule).toBe('awayStart')
    await page.waitForTimeout(2000)
    const rows = await autos(page)
    console.log('1.22-B.2 „Zrobione automatycznie”:', JSON.stringify(rows))
    const row = page.getByTestId('bar-main').getByTestId('bar-auto').filter({ hasText: 'Posiłek zaczęty o 10:00 (bez komputera, według planu)' })
    await expect(row).toHaveCount(1)
    await expect(row.getByTestId('bar-auto-undo')).toBeVisible()
    await page.getByTestId('block-m').scrollIntoViewIfNeeded()
    await shot(page, '1.22-B.2-01-posilek-zaczety-sam')
    await row.getByTestId('bar-auto-undo').click()
    await page.waitForTimeout(3000)
    const after = logOf(dir, TODAY).filter((e) => e.block === 'm' || e.k === 'auto.undo').map((e) => [e.k, e.block ?? null])
    console.log('1.22-B.2 po „Cofnij”:', JSON.stringify(after))
    await expect(page.getByTestId('bar-main').getByTestId('bar-block')).not.toContainText('Posiłek')
    // It does not start by itself again (a minute and more of the leader's checks).
    await page.waitForTimeout(90_000)
    const starts = logOf(dir, TODAY).filter((e) => e.k === 'block.start' && e.block === 'm').length
    console.log('1.22-B.2 startów po 90 s:', starts)
    await expect(page.getByTestId('bar-main').getByTestId('bar-block')).not.toContainText('Posiłek')
    await page.getByTestId('block-m').scrollIntoViewIfNeeded()
    await shot(page, '1.22-B.2-02-po-cofnij')
  } finally {
    await app.close()
  }
})

test('1.22-B.3 dojazd bez komputera: start o swojej godzinie, koniec o planowanym końcu z wierszem i ✓; „Zajęcia” same się nie zaczynają', async () => {
  test.setTimeout(1_800_000)
  const dir = tmp('b223')
  seedAwake(
    dir,
    [
      { id: 'd', categoryId: 'dojazd', variantId: 'dojazd', startMin: 10 * 60, durationMin: 12, fixed: false, origin: 'user' },
      { id: 'z', categoryId: 'dojazd', variantId: 'zajecia', startMin: 10 * 60 + 12, durationMin: 60, fixed: false, origin: 'user' }
    ],
    { at: NOW }
  )
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    await expect.poll(() => logOf(dir, TODAY).some((e) => e.k === 'block.end' && e.block === 'd'), { timeout: 1_500_000, intervals: [10_000] }).toBe(true)
    const ev = logOf(dir, TODAY).filter((e) => e.block === 'd' || e.block === 'z').map((e) => [e.k, e.block, e.at, e.autoRule ?? null])
    console.log('1.22-B.3 zdarzenia:', JSON.stringify(ev))
    const start = logOf(dir, TODAY).find((e) => e.k === 'block.start' && e.block === 'd')!
    const end = logOf(dir, TODAY).find((e) => e.k === 'block.end' && e.block === 'd')!
    expect(start.at).toBe(at('10:00'))
    expect(end.at).toBe(at('10:12'))
    expect(end.autoRule).toBe('awayPlan')
    await page.waitForTimeout(3000)
    const rows = await autos(page)
    console.log('1.22-B.3 „Zrobione automatycznie”:', JSON.stringify(rows))
    expect(rows.join('\n')).toContain('Dojazd skończony o 10:12 (według planu)')
    const tile = page.getByTestId('block-d')
    await tile.scrollIntoViewIfNeeded()
    await expect(tile.getByTestId('block-finished')).toBeVisible()
    await shot(page, '1.22-B.3-01-dojazd-skonczony-wg-planu')
    // „Zajęcia” never start by themselves.
    await page.waitForTimeout(60_000)
    expect(logOf(dir, TODAY).some((e) => e.k === 'block.start' && e.block === 'z')).toBe(false)
    await shot(page, '1.22-B.3-02-zajecia-niezaczete')
  } finally {
    await app.close()
  }
})
