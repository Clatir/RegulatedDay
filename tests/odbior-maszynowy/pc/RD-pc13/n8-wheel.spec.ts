/**
 * RD-pc13 – N8.1: the mouse wheel over a cost (the tile's cost window in „Dziś”, the cost fields of Ustawienia → Kategorie). The wheel of
 * Playwright (CDP mouseWheel) – what Chromium makes of it is logged (wheelDelta) and the steps are read from the fields and the files.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, shot, tmp, write } from './helpers'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function wheelOver(page: Page, sel: ReturnType<Page['getByTestId']>, dy: number, n: number, mod?: 'Shift' | 'Control') {
  const box = (await sel.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  if (mod) await page.keyboard.down(mod)
  for (let i = 0; i < n; i++) {
    await page.mouse.wheel(0, dy)
    await sleep(60)
  }
  if (mod) await page.keyboard.up(mod)
}

test('N8.1 kółko nad kosztem: okienko kosztu kafelka (+3, z Shift +30, brzeg 100, Esc w trakcie zapisuje), Ustawienia → Kategorie (przewijanie przez pola nic nie zmienia, ząbek po zatrzymaniu ±1), Ctrl+kółko – powiększenie', async () => {
  const at = runDayAt()
  const dataDir = tmp('n8')
  const { today } = seedAwake(dataDir, [], { at })
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), {
    schema: 1,
    date: tomorrow,
    dayType: 'zwykly',
    wakeMin: 12 * 60,
    blocks: [{ id: 'x', categoryId: 'inne', startMin: hm(18), durationMin: 60, fixed: false, name: 'Blok', costs: { head: 3, emotions: 1, senses: 95, body: 0 } }]
  })
  const costs = () => blocksOf(dataDir, tomorrow).find((b) => b.id === 'x')?.costs
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // What Chromium makes of one notch of Playwright's wheel.
      await page.evaluate(() => {
        ;(window as unknown as { __wheel: unknown[] }).__wheel = []
        window.addEventListener('wheel', (e) => (window as unknown as { __wheel: unknown[] }).__wheel.push({ dy: e.deltaY, dx: e.deltaX, wd: (e as unknown as { wheelDeltaY: number }).wheelDeltaY, wdx: (e as unknown as { wheelDeltaX: number }).wheelDeltaX, mode: e.deltaMode, shift: e.shiftKey }), { capture: true })
      })
      await page.getByTestId('day-next').click()
      const tile = page.getByTestId('block-x')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await page.getByTestId('block-x-cost').click()
      const head = page.getByTestId('cost-pop-head-value')
      await expect(head).toHaveValue('3')
      // 3 notches up: +3.
      await wheelOver(page, head, -100, 3)
      await expect(head).toHaveValue('6')
      await expect.poll(costs, { timeout: 10_000 }).toMatchObject({ head: 6 })
      test.info().annotations.push({ type: 'wheel', description: JSON.stringify(await page.evaluate(() => (window as unknown as { __wheel: unknown[] }).__wheel.slice(0, 3))) })
      await shot(page, 'N8.1-1-kafelek-plus3')
      // 3 notches up with Shift: +30.
      await sleep(500)
      await wheelOver(page, head, -100, 3, 'Shift')
      test.info().annotations.push({ type: 'wheel-shift', description: JSON.stringify(await page.evaluate(() => (window as unknown as { __wheel: unknown[] }).__wheel.slice(-3))) })
      await expect(head).toHaveValue('36')
      await expect.poll(costs, { timeout: 10_000 }).toMatchObject({ head: 36 })
      // The edge: senses 95 → 100 with Shift, no more.
      await sleep(500)
      const senses = page.getByTestId('cost-pop-senses-value')
      await wheelOver(page, senses, -100, 3, 'Shift')
      await expect(senses).toHaveValue('100')
      await expect.poll(costs, { timeout: 10_000 }).toMatchObject({ senses: 100 })
      await shot(page, 'N8.1-2-kafelek-shift-brzeg')
      // Esc while turning: the number still saved.
      await sleep(500)
      await wheelOver(page, head, -100, 2)
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('cost-pop')).toHaveCount(0)
      await expect.poll(costs, { timeout: 10_000 }).toMatchObject({ head: 38 })

      // Ctrl+wheel over the tile's cost: the zoom, never the cost.
      await page.getByTestId('block-x-cost').click()
      await expect(head).toHaveValue('38')
      const zoomBefore = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.webContents.getZoomFactor())
      await sleep(500)
      await wheelOver(page, head, -100, 1, 'Control')
      await sleep(800)
      const zoomAfter = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.webContents.getZoomFactor())
      test.info().annotations.push({ type: 'zoom', description: `${zoomBefore} → ${zoomAfter}` })
      expect(costs()).toMatchObject({ head: 38 })
      await expect(head).toHaveValue('38')
      await page.keyboard.press('Escape')
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.webContents.setZoomFactor(1))
      await sleep(300)

      // Ustawienia → Kategorie: the page scrolled by the wheel with the cursor passing over the cost fields.
      const rdFile = join(dataDir, 'rd.json')
      const rdBefore = readFileSync(rdFile, 'utf8')
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click().catch(() => undefined)
      const first = page.getByTestId('category-row').first()
      await expect(first).toBeVisible({ timeout: 15_000 })
      const field = first.locator('input').nth(1)
      // Find a cost input of the row (a number field labelled with the pool).
      const costField = first.getByRole('textbox').filter({ hasNot: page.locator('[aria-label="Nazwa podkategorii"]') })
      test.info().annotations.push({ type: 'cost-inputs', description: String(await costField.count()) })
      const box = (await first.boundingBox())!
      const scrollTop = () => page.evaluate(() => {
        const els = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 10 && getComputedStyle(e).overflowY !== 'visible' && getComputedStyle(e).overflowY !== 'hidden')
        return els.map((e) => e.scrollTop).reduce((a, b) => a + b, 0)
      })
      // The cursor stands over the middle of the cost fields of the rows; the page scrolls under it.
      const costInputs = first.locator('input[inputmode="numeric"], input[type="number"], input[aria-label*="głowa"]')
      const ci = (await costInputs.count()) > 0 ? costInputs.first() : field
      const cb = (await ci.boundingBox())!
      await page.mouse.move(cb.x + cb.width / 2, Math.min(cb.y + cb.height / 2, box.y + 200))
      const top0 = await scrollTop()
      // A page scroll begun beside the fields, then continued: 12 notches down, 60 ms apart.
      await page.mouse.move(cb.x - 120, cb.y + cb.height / 2)
      await page.mouse.wheel(0, 100)
      await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2)
      for (let i = 0; i < 12; i++) {
        await page.mouse.wheel(0, 100)
        await sleep(60)
      }
      const top1 = await scrollTop()
      await sleep(700)
      test.info().annotations.push({ type: 'scroll', description: `${top0} → ${top1}` })
      expect(top1).toBeGreaterThan(top0)
      expect(readFileSync(rdFile, 'utf8')).toBe(rdBefore)
      await shot(page, 'N8.1-3-kategorie-po-przewinieciu')
      // Stopped over a field: one notch up changes it by 1 and saves it.
      const target = page.locator('input[aria-label$=": głowa"]').filter({ visible: true }).first()
      await target.scrollIntoViewIfNeeded()
      const label = await target.getAttribute('aria-label')
      const v0 = Number(await target.inputValue())
      await sleep(600)
      const tb = (await target.boundingBox())!
      await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2)
      await sleep(600)
      const topA = await scrollTop()
      await page.mouse.wheel(0, -100)
      await expect(target).toHaveValue(String(v0 + 1))
      expect(await scrollTop()).toBe(topA)
      await expect.poll(() => readFileSync(rdFile, 'utf8') !== rdBefore, { timeout: 10_000 }).toBe(true)
      test.info().annotations.push({ type: 'pole', description: `${label}: ${v0} → ${v0 + 1}` })
      await shot(page, 'N8.1-4-kategorie-zabek')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
