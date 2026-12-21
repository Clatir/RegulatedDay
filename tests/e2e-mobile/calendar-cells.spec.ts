// P-31 (review FX-15, T4463): Calendar at 375 px – a day's number does not overlap the energy dot. (Texts cut to "świ…" in a cell, the cell's
// new layout – D850+, later.) Run after `npm run build:mobile:e2e`; WebKit: RD_PHONE_BROWSER=webkit.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
let srv: PhoneServer

const BLOCKS = {
  today: [
    { id: 'b1', categoryId: 'inne', name: 'Raport z komputera', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'b2', categoryId: 'sesja', name: 'Sesja nauki', startMin: 27 * 60, durationMin: 90, fixed: true, origin: 'user' }
  ]
}

async function open(page: Page): Promise<string> {
  srv = await startPhoneServer()
  const { today } = seedDrive(srv.drive, FOLDER, BLOCKS, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  await page.addInitScript((cfg) => {
    ;(window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  return today
}

test.afterEach(async () => {
  await srv?.close()
})

test('Kalendarz 375 px: numer dnia nie zachodzi na kropkę energii ani obciążenia', async ({ page }) => {
  const today = await open(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await page.keyboard.press('Control+2')
  await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true')
  const month = today.slice(0, 7)
  const report = await page.evaluate((m) => {
    const overlaps: string[] = []
    let checked = 0
    for (const cell of Array.from(document.querySelectorAll<HTMLElement>(`[data-testid^="day-${m}-"]`))) {
      const d = cell.dataset.testid!.slice(4)
      const num = cell.querySelector<HTMLElement>(':scope > span.num')
      if (!num) continue
      for (const kind of ['energy', 'load']) {
        const dot = cell.querySelector<HTMLElement>(`[data-testid="month-${kind}-${d}"]`)
        if (!dot) continue
        checked++
        const a = num.getBoundingClientRect()
        const b = dot.getBoundingClientRect()
        if (a.right > b.left && b.right > a.left && a.bottom > b.top && b.bottom > a.top) overlaps.push(`${kind} ${d}: ${Math.round(a.right)} > ${Math.round(b.left)}`)
      }
    }
    return { overlaps, checked }
  }, month)
  expect(report.checked, 'kalendarz pokazuje kropki dni').toBeGreaterThan(10)
  expect(report.overlaps, 'numer dnia zachodzi na kropkę').toEqual([])
})
