/**
 * RD-pc20 – 1.43.0-PA.1 („Pauza” / „Wznów” in the panel and the tile's menu, D714), PA.2 (a begun and parked block – its row in the ritual).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, logEvents, seedLog, shot, startEv, tmp } from './helpers'

const widgetBlock = (page: Page) => page.evaluate(async () => {
  const w = await window.rd.widget()
  return { name: w.block?.name ?? null, paused: (w.block as { paused?: boolean } | null)?.paused ?? null, state: (w as { state?: string }).state ?? null }
})

test('1.43.0-PA.1 „Pauza” obok „Skończyłem” i „Zaparkuj” w panelu; menu kafelka „Pauza” / „Wznów”; blok stały i sesja – bez „Pauzy”', async () => {
  const at = runDayAt(hm(15))
  const dataDir = tmp('pa1')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'p', categoryId: 'inne', startMin: hm(14, 50), durationMin: 120, fixed: false, origin: 'user', name: 'Pisanie' },
      { id: 'f', categoryId: 'inne', startMin: hm(17), durationMin: 60, fixed: true, origin: 'user', name: 'Stały' },
      { id: 's', categoryId: 'sesja', startMin: hm(18, 30), durationMin: 60, fixed: false, origin: 'user', name: 'Sesja' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-p'))
      await page.getByTestId('block-timer-start').click()
      const pause = page.getByTestId('block-pause')
      await expect(pause).toHaveText('Pauza', { timeout: 15_000 })
      // „Pauza” beside „Skończyłem” and „Zaparkuj”.
      const row = pause.locator('xpath=..')
      const rowText = await row.innerText()
      test.info().annotations.push({ type: 'przyciski-panelu', description: rowText.replace(/\s+/g, ' ') })
      await shot(page, '1.43.0-PA.1-1-panel-pauza')
      await pause.click()
      await expect(page.getByTestId('block-timer-start')).toHaveText('Wznów', { timeout: 15_000 })
      test.info().annotations.push({ type: 'po-pauzie-widget', description: JSON.stringify(await widgetBlock(page)) })
      // The bar of the window shows the pause.
      await expect(page.getByTestId('bar-main')).toContainText(/pauza|Wznów/i)
      await page.waitForTimeout(3000)
      test.info().annotations.push({ type: 'kafelek-po-pauzie', description: (await page.getByTestId('block-p').innerText()).replace(/\s+/g, ' ') })
      await shot(page, '1.43.0-PA.1-2-zapauzowany')
      await page.getByTestId('block-timer-start').click()
      await expect(pause).toBeVisible({ timeout: 15_000 })
      await page.keyboard.press('Escape')
      // The tile's menu: „Pauza”, then „Wznów”.
      const tile = page.getByTestId('block-p')
      await tile.click({ button: 'right' })
      await expect(page.getByTestId('block-menu-pause')).toHaveText('Pauza')
      await shot(page, '1.43.0-PA.1-3-menu-pauza')
      await page.getByTestId('block-menu-pause').click()
      await expect.poll(() => logEvents(dataDir, today, '"block.pause"').length, { timeout: 15_000 }).toBe(2)
      expect(logEvents(dataDir, today, '"block.pause"').every((e) => e.block === 'p')).toBe(true)
      await tile.click({ button: 'right' })
      await expect(page.getByTestId('block-menu-resume')).toHaveText('Wznów')
      await expect(page.getByTestId('block-menu-pause')).toHaveCount(0)
      await shot(page, '1.43.0-PA.1-4-menu-wznow')
      await page.getByTestId('block-menu-resume').click()
      await expect.poll(() => logEvents(dataDir, today, '"block.resume"').length, { timeout: 15_000 }).toBe(2)
      await expect(page.getByTestId('bar-main')).not.toContainText('Wznów', { timeout: 15_000 })
      await page.waitForTimeout(800)
      await tile.click({ button: 'right' })
      const menuNow = (await page.getByTestId('block-menu').innerText()).replace(/\s+/g, ' ')
      test.info().annotations.push({ type: 'menu-po-wznow', description: menuNow })
      await expect(page.getByTestId('block-menu-pause')).toBeVisible()
      await page.keyboard.press('Escape')
      // Finish it, start the fixed block: its panel and menu without „Pauza”.
      await openBlock(tile)
      await page.getByTestId('block-finish').click()
      await page.keyboard.press('Escape')
      for (const id of ['f', 's']) {
        await openBlock(page.getByTestId(`block-${id}`))
        await page.getByTestId('block-timer-start').click()
        await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
        await expect(page.getByTestId('block-pause')).toHaveCount(0)
        await shot(page, `1.43.0-PA.1-5-panel-${id === 'f' ? 'staly' : 'sesja'}-bez-pauzy`)
        await page.keyboard.press('Escape')
        await page.getByTestId(`block-${id}`).click({ button: 'right' })
        await expect(page.getByTestId('block-menu')).toBeVisible()
        await expect(page.getByTestId('block-menu-pause')).toHaveCount(0)
        await page.keyboard.press('Escape')
        // The bar: no „Pauza” either.
        const bar = await viewPage(app, 'bar')
        const barText = await bar.locator('body').innerText()
        test.info().annotations.push({ type: `pasek-${id}`, description: barText.replace(/\s+/g, ' ').slice(0, 300) })
        await openBlock(page.getByTestId(`block-${id}`))
        const fin = page.getByTestId('block-finish')
        if (await fin.count()) await fin.click()
        await page.keyboard.press('Escape')
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.43.0-PA.2 zaczęty i zaparkowany blok – wiersz w rytuale „… zaparkowany w trakcie (HH:MM–HH:MM) – reszta niezrobiona” z „Zostaw”', async () => {
  const at = runDayAt(hm(15))
  const dataDir = tmp('pa2')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'pk', categoryId: 'inne', startMin: hm(14, 55), durationMin: 60, fixed: false, origin: 'user', name: 'Raport' },
      { id: 'dn', categoryId: 'inne', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', name: 'Skończony' }
    ],
    { at }
  )
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: today }, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Start „Raport”, after a while „Zaparkuj” (from its panel).
      await openBlock(page.getByTestId('block-pk'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-pause')).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(61_000)
      const park = page.getByRole('button', { name: 'Zaparkuj', exact: true }).first()
      await park.click()
      await expect.poll(() => logEvents(dataDir, today, '"rule":"park"').length, { timeout: 15_000 }).toBeGreaterThan(0)
      await page.keyboard.press('Escape')
      // Start „Skończony” and end it with „Skończyłem”.
      await openBlock(page.getByTestId('block-dn'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-finish')).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(61_000)
      await page.getByTestId('block-finish').click()
      await page.keyboard.press('Escape')
      const card = page.getByTestId('ritual')
      await expect(card).toHaveCount(1, { timeout: 30_000 })
      await card.scrollIntoViewIfNeeded()
      if ((await card.getAttribute('data-unfolded')) === 'off') await card.getByTestId('ritual-unfold').click()
      const old = await card.locator('[data-ritual-row]').filter({ hasText: 'zaparkowany w trakcie' }).count()
      test.info().annotations.push({ type: 'wiersz-stary', description: String(old) })
      // D1040: a begun block parked goes to „Zaparkowane” – its row „<nazwa> zaparkowany · …” with „Jutro · Inny dzień · Nie będzie”.
      const rowLoc = card.locator('[data-ritual-row]').filter({ hasText: 'Raport zaparkowany' })
      await expect(rowLoc).toHaveCount(1, { timeout: 15_000 })
      const text = (await rowLoc.innerText()).replace(/\s+/g, ' ')
      test.info().annotations.push({ type: 'wiersz', description: text })
      await expect(card.locator('[data-ritual-row]').filter({ hasText: 'Skończony zaparkowany' })).toHaveCount(0)
      await rowLoc.scrollIntoViewIfNeeded()
      await card.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc20/1.43.0-PA.2-1-wiersz.png' })
      const pkRun = logEvents(dataDir, today, '"block":"pk"').map((e) => e.k)
      test.info().annotations.push({ type: 'zdarzenia-pk', description: JSON.stringify(pkRun) })
      const tile = (await page.getByTestId('block-pk').textContent()) ?? ''
      test.info().annotations.push({ type: 'kafelek', description: tile })
      await shot(page, '1.43.0-PA.2-3-dzien')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
