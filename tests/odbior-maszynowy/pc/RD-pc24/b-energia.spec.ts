// RD-pc24: 1.38.1-B.10, B.11, B.12 – „Nie licz do energii” in the cost window, the subcategory switch, no „Koszt bloku w tle”.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { energyPrint, settle, shot, tmp } from './helpers'

test('1.38.1-B.10 okienko kosztu: „Nie licz do energii” zmienia pasy, „Cofnij” przywraca, po „Zacznij” blok się liczy', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('b10')
  const { dayFile } = seedAwake(dataDir, [{ id: 'ne', categoryId: 'analiza', startMin: 16 * 60, durationMin: 90, fixed: false, origin: 'user', note: '' }], { at })
  const blockOf = () => (JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; noEnergy?: boolean | null }> }).blocks.find((b) => b.id === 'ne')!
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const label = page.getByTestId('block-ne-cost')
      await expect(label).toBeVisible({ timeout: 30_000 })
      await label.scrollIntoViewIfNeeded()
      await settle(page)
      const before = await energyPrint(page)
      await shot(page, '1.38.1-B.10-01-przed')
      await label.click()
      await page.getByTestId('cost-pop-no-energy').click()
      await expect.poll(() => blockOf().noEnergy ?? null, { timeout: 15_000 }).toBe(true)
      await expect.poll(() => energyPrint(page), { timeout: 10_000 }).not.toBe(before)
      const off = await energyPrint(page)
      await shot(page, '1.38.1-B.10-02-nie-licz')
      const toast = page.getByRole('status').filter({ hasText: 'Blok nie liczy się do energii' })
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => blockOf().noEnergy ?? null, { timeout: 15_000 }).toBeNull()
      await expect.poll(() => energyPrint(page), { timeout: 10_000 }).toBe(before)
      await shot(page, '1.38.1-B.10-03-cofnij')
      // Again on, then „Zacznij” from the block's panel: the started block counts (bolt gone, drawing not the „no energy” one).
      await page.keyboard.press('Escape')
      await label.scrollIntoViewIfNeeded()
      await settle(page)
      if (!(await page.getByTestId('cost-pop-no-energy').isVisible().catch(() => false))) await label.click()
      await page.getByTestId('cost-pop-no-energy').click()
      await expect.poll(() => blockOf().noEnergy ?? null, { timeout: 15_000 }).toBe(true)
      await expect(page.getByTestId('block-ne-cost-no-energy')).toBeVisible()
      await page.keyboard.press('Escape')
      await settle(page)
      await openBlock(page.getByTestId('block-ne'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('bar-block')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-ne-cost-no-energy')).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await settle(page)
      const started = await energyPrint(page)
      expect(started).not.toBe(off)
      await shot(page, '1.38.1-B.10-04-zaczety')
      console.log('B10 prints', JSON.stringify({ before: JSON.parse(before).marks, off: JSON.parse(off).marks, started: JSON.parse(started).marks }))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-B.11 podkategoria „rutyny”: „nie licz do energii, gdy niezaczęta w tle” – zapis od jutra', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('b11')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      const row = page.locator('[data-testid="category-row"][data-category="rutyny"]')
      await row.getByTestId('category-more').click()
      const sw = row.getByRole('switch', { name: /nie licz do energii, gdy niezaczęta w tle/ })
      await expect(sw).toHaveAttribute('aria-checked', 'false')
      await sw.click()
      await expect(sw).toHaveAttribute('aria-checked', 'true')
      await row.scrollIntoViewIfNeeded()
      await shot(page, '1.38.1-B.11-01-przelacznik')
      await expect.poll(() => readFileSync(join(dataDir, 'rd.json'), 'utf8').includes('noEnergyInBackground'), { timeout: 15_000 }).toBe(true)
      const rd = JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')) as Record<string, unknown>
      console.log('B11 rd.json keys', Object.keys(rd), JSON.stringify(rd).match(/.{200}noEnergyInBackground.{40}/)?.[0])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-B.12 Ustawienia i Ctrl K: brak „Koszt bloku w tle”', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('b12')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      await expect(page.getByTestId('category-row').first()).toBeVisible()
      const text = await page.locator('body').innerText()
      expect(text).not.toContain('Koszt bloku w tle')
      expect(text.toLowerCase()).not.toContain('bloku w tle')
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search-input')).toBeFocused()
      await page.getByTestId('search-input').fill('Koszt bloku w tle')
      await settle(page)
      await page.waitForTimeout(500)
      const hits = await page.getByTestId('search-hit').evaluateAll((els) => els.map((e) => ({ kind: (e as HTMLElement).dataset.kind, text: (e as HTMLElement).innerText })))
      console.log('B12 hits', JSON.stringify(hits))
      // No field of the settings by that name – only the glossary's „jak to działa” (D651: a block in the background costs in full).
      expect(hits.filter((h) => /koszt bloku w tle/i.test(h.text) && h.kind !== 'glossary' && !/jak to działa/.test(h.text))).toEqual([])
      await shot(page, '1.38.1-B.12-01-ctrlk')
      if (hits.length) {
        await page.keyboard.press('Enter')
        await settle(page)
        await page.waitForTimeout(400)
        await shot(page, '1.38.1-B.12-02-enter')
        const body = await page.locator('body').innerText()
        console.log('B12 after enter has field label input?', await page.locator('input[aria-label*="Koszt bloku w tle"]').count(), body.includes('pełny koszt'))
        expect(await page.locator('input[aria-label*="Koszt bloku w tle"]').count()).toBe(0)
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
