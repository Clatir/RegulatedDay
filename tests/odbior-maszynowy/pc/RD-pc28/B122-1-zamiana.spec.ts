// 1.22-B.1 (D478, D485): „Zacznij” on a later block while another runs – the clicked one runs from now, the running one waits at the clicked one's place
// (11:00) with the rest of its length, not „biegnie”; the bar shows no dot at „Wznów: A” at once; „Dalej” after C goes by the plan and resumes A.
import { expect, test, type Page } from '@playwright/test'
import { launch } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { logOf, shot, tmp } from './helpers'

/** Tue 17.11.2026 09:00 Polish. */
const NOW = Date.parse('2026-11-17T08:00:00Z')
const TODAY = '2026-11-17'
const own = (id: string, h: number, m: number, durationMin: number) => ({ id, categoryId: 'inne', startMin: h * 60 + m, durationMin, fixed: false, origin: 'user', name: id.toUpperCase() })

async function startTile(page: Page, id: string) {
  const tile = page.getByTestId(`block-${id}`)
  await tile.scrollIntoViewIfNeeded()
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  await expect(page.getByTestId('block-editor')).toBeVisible()
  await page.getByTestId('block-timer-start').click()
  await page.getByTestId('block-editor-close').click().catch(() => undefined)
}

test('1.22-B.1 zamiana przy „Zacznij”: A czeka o 11:00 z resztą długości, C biegnie, „Dalej” wraca do A', async () => {
  test.setTimeout(300_000)
  const dir = tmp('b221')
  seedAwake(dir, [own('a', 9, 0, 60), own('c', 11, 0, 30)], { at: NOW })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    const bar = page.getByTestId('bar-main')
    await startTile(page, 'a')
    await expect(bar.getByTestId('bar-block')).toContainText('A', { timeout: 15_000 })
    // Some time of A goes by (the clock flows in real time).
    await page.waitForTimeout(65_000)
    await startTile(page, 'c')
    await expect(bar.getByTestId('bar-block')).toContainText('C', { timeout: 15_000 })
    const pause = logOf(dir, TODAY).find((e) => e.k === 'block.pause' && e.block === 'a')!
    console.log('1.22-B.1 pauza A:', JSON.stringify(pause))
    expect(pause.place).toBe(Date.parse('2026-11-17T10:00:00Z'))
    expect(logOf(dir, TODAY).some((e) => e.k === 'block.end' && e.block === 'a')).toBe(false)
    const tileA = page.getByTestId('block-a')
    await tileA.scrollIntoViewIfNeeded()
    const textA = await tileA.innerText()
    console.log('1.22-B.1 kafelek A:', JSON.stringify(textA))
    expect(textA).toMatch(/11:0\d/)
    expect(textA).not.toMatch(/biegnie/)
    console.log('1.22-B.1 kafelek C:', JSON.stringify(await page.getByTestId('block-c').innerText()))
    await expect(tileA.getByTestId('block-finished')).toHaveCount(0)
    await shot(page, '1.22-B.1-01-a-o-11-c-biegnie')
    // The bar: the line of A waits quietly (no dot).
    const barText = await bar.innerText()
    console.log('1.22-B.1 pasek:', JSON.stringify(barText))
    const pausedLine = bar.locator('[data-testid^="bar-line-paused"]')
    const n = await pausedLine.count()
    console.log('1.22-B.1 linie wznów:', n, n ? JSON.stringify(await pausedLine.first().innerText()) : '')
    if (n) await expect(pausedLine.first().getByLabel("czeka na kliknięcie")).toHaveCount(0)
    // „Dalej” on C: by the plan the next is A – it resumes.
    const next = bar.getByTestId('bar-next')
    console.log('1.22-B.1 przycisk:', JSON.stringify(await next.innerText()))
    await next.click()
    await expect(bar.getByTestId('bar-block')).toContainText('A', { timeout: 15_000 })
    await expect.poll(() => logOf(dir, TODAY).filter((e) => e.k === 'block.resume' && e.block === 'a').length).toBe(1)
    await shot(page, '1.22-B.1-02-dalej-wznawia-a')
  } finally {
    await app.close()
  }
})
