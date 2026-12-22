// Machine acceptance RD-pc22 – 1.38.2-B.1 … B.6 (D655, D664, D665, D661): „Potwierdź minione wg planu (N)” over the axis, „▸” with one unchecked,
// „Cofnij”, a block „Nie licz do energii” among them, the evening ritual after it, the energy lanes before and after the click.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { hm, logged, settle, shot, tmp } from './helpers'

/** The hover texts of the energy lanes at the minutes given (the axis' scale read off two tiles). */
async function lanesAt(page: Page, minutes: number[], ref: { id: string; startMin: number }, ref2: { id: string; startMin: number }): Promise<string[]> {
  const a = (await page.getByTestId(`block-${ref.id}`).boundingBox())!
  const b = (await page.getByTestId(`block-${ref2.id}`).boundingBox())!
  const ppm = (b.y - a.y) / (ref2.startMin - ref.startMin)
  const track = (await page.getByTestId('energy-track').boundingBox())!
  const out: string[] = []
  for (const m of minutes) {
    await page.mouse.move(track.x + track.width / 2, a.y + (m - ref.startMin) * ppm)
    const hover = page.getByTestId('energy-hover')
    await expect(hover).toBeVisible({ timeout: 5000 })
    out.push(((await hover.textContent()) ?? '').replace(' · zakładane', ''))
  }
  await page.mouse.move(5, 5)
  return out
}

const nowValues = async (page: Page) => Promise.all(['head', 'emotions', 'senses', 'body'].map(async (p) => (await page.getByTestId(`energy-now-${p}`).first().textContent()) ?? ''))

test('1.38.2-B.1 … B.4, B.6 „Potwierdź minione wg planu (N)”: miejsce nad osią, „▸” odznacz jeden, „Cofnij”, blok „nie licz”, pasy przed = po', async () => {
  const now = runDayAt(12 * 60)
  const dataDir = tmp('b1')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'analiza', startMin: hm(7), durationMin: 30, fixed: false, origin: 'user', name: 'Pierwszy' },
      { id: 'b', categoryId: 'inne', startMin: hm(8, 30), durationMin: 60, fixed: false, origin: 'user', name: 'Drugi' },
      { id: 'ne', categoryId: 'analiza', startMin: hm(10), durationMin: 30, fixed: false, origin: 'user', name: 'Nie licz', noEnergy: true }
    ],
    { at: now }
  )
  const live = () => {
    const all = logged(dataDir, today)
    const undone = new Set(all.filter((e) => e.k === 'undo').map((e) => e.target))
    return all.filter((e) => e.k !== 'undo' && !undone.has(e.id))
  }
  const confirmedIds = () => [...new Set(live().filter((e) => e.k === 'block.start' && e.how === 'plan').map((e) => e.block))].sort()
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 1000 }).catch(() => undefined)
      await page.evaluate(() => window.rd.setPrefs({ energyLanes: true }))
      const button = page.getByTestId('confirm-past')
      await expect(button).toHaveText('Potwierdź minione wg planu (3)', { timeout: 30_000 })
      await expect(page.getByTestId('confirm-past-more')).toBeVisible()
      // B.1: over the axis, left of the legend's „?” in its row; nothing at „teraz”.
      const place = await page.evaluate(() => {
        const box = document.querySelector('[data-testid="confirm-past-box"]')!.getBoundingClientRect()
        const legend = document.querySelector('[data-testid="energy-legend-toggle"]')!.getBoundingClientRect()
        const axis = document.querySelector('[data-testid="timeline"]')!.getBoundingClientRect()
        return { onAxis: document.querySelector('[data-testid="confirm-past-box"]')!.closest('[data-testid="timeline"]') != null, above: box.bottom <= axis.top, left: box.right <= legend.left, row: box.top < legend.bottom && legend.top < box.bottom }
      })
      expect(place).toEqual({ onAxis: false, above: true, left: true, row: true })
      await expect(page.getByTestId('now-action')).toHaveCount(0)
      for (const id of ['a', 'b']) await expect(page.getByTestId(`block-${id}`)).toHaveAttribute('data-supposed', 'true')
      test.info().annotations.push({ type: 'ne-supposed', description: String(await page.getByTestId('block-ne').getAttribute('data-supposed')) })
      // B.4 / D661: the struck-through bolt on the tile of the block „nie licz”.
      await expect(page.getByTestId('block-ne-cost-no-energy')).toBeVisible()
      await page.getByTestId('block-a').evaluate((el) => el.scrollIntoView({ block: 'start' }))
      await page.evaluate(() => document.querySelector('[data-testid="day-scroll"]')?.scrollBy(0, -120))
      await settle(page)
      const probe = [hm(7, 15), hm(8), hm(8, 45), hm(9, 15), hm(9, 55), hm(10, 15), hm(10, 30), hm(11), hm(11, 45)]
      const before = await lanesAt(page, probe, { id: 'a', startMin: hm(7) }, { id: 'b', startMin: hm(8, 30) })
      const nowBefore = await nowValues(page)
      test.info().annotations.push({ type: 'przed', description: before.join(' | ') + ' || teraz ' + nowBefore.join('/') })
      await shot(page, '1.38.2-B.1-1-przycisk-nad-osia-zakladane')

      // B.2: „▸”, one unchecked – „(2 z 3)”; the click writes the two, the unchecked stays assumed.
      await page.getByTestId('confirm-past-more').click()
      await expect(page.getByTestId('confirm-past-list')).toContainText('Drugi')
      await page.getByTestId('confirm-past-item-b').uncheck()
      await expect(button).toHaveText('Potwierdź minione wg planu (2 z 3)')
      await shot(page, '1.38.2-B.2-1-odznaczony-2-z-3')
      await button.click()
      await expect.poll(confirmedIds, { timeout: 15_000 }).toEqual(['a', 'ne'])
      await expect(page.getByTestId('block-b')).toHaveAttribute('data-supposed', 'true')
      await expect(page.getByTestId('block-a')).not.toHaveAttribute('data-supposed', 'true')
      for (const id of ['a', 'ne']) await expect(page.getByTestId(`block-${id}`)).toHaveAttribute('data-dim', 'on')
      const toast2 = page.getByRole('status').filter({ hasText: 'Potwierdzono wg planu: 2 bloki' })
      await expect(toast2.getByTestId('toast-action')).toHaveText('Cofnij')
      await shot(page, '1.38.2-B.2-2-po-potwierdzeniu-dwoch')

      // B.3: „Cofnij” – all back to assumed.
      await toast2.getByTestId('toast-action').click()
      await expect.poll(confirmedIds, { timeout: 15_000 }).toEqual([])
      for (const id of ['a', 'b']) await expect(page.getByTestId(`block-${id}`)).toHaveAttribute('data-supposed', 'true', { timeout: 15_000 })
      await expect(button).toHaveText('Potwierdź minione wg planu (3)')
      await shot(page, '1.38.2-B.3-1-po-cofnij-zakladane')
      // …and Ctrl+Z after a confirmation does the same.
      if (await page.getByTestId('confirm-past-list').isVisible()) await page.getByTestId('confirm-past-more').click()
      await button.click()
      await expect.poll(confirmedIds, { timeout: 15_000 }).toEqual(['a', 'b', 'ne'])
      await page.getByTestId('day-title').click()
      await page.keyboard.press('Control+z')
      await expect.poll(confirmedIds, { timeout: 15_000 }).toEqual([])
      await expect(button).toHaveText('Potwierdź minione wg planu (3)', { timeout: 15_000 })

      // B.1: the click writes all – frames gone, tiles dimmed (happened), toast with „Cofnij”, no button with nothing assumed.
      await button.click()
      await expect.poll(confirmedIds, { timeout: 15_000 }).toEqual(['a', 'b', 'ne'])
      const toast3 = page.getByRole('status').filter({ hasText: 'Potwierdzono wg planu: 3 bloki' })
      await expect(toast3.getByTestId('toast-action')).toHaveText('Cofnij')
      for (const id of ['a', 'b', 'ne']) {
        await expect(page.getByTestId(`block-${id}`)).not.toHaveAttribute('data-supposed', 'true')
        await expect(page.getByTestId(`block-${id}`)).toHaveAttribute('data-dim', 'on')
      }
      await expect(button).toHaveCount(0)
      // B.4: the block „nie licz” – still the bolt on its tile, its end written as done.
      await expect(page.getByTestId('block-ne-cost-no-energy')).toBeVisible()
      expect(live().some((e) => e.k === 'block.end' && e.block === 'ne')).toBe(true)
      await shot(page, '1.38.2-B.1-2-po-potwierdzeniu-wszystkich')
      // B.6: the lanes before „teraz” the same as before the click (the view scrolled as before).
      await page.getByTestId('block-a').evaluate((el) => el.scrollIntoView({ block: 'start' }))
      await page.evaluate(() => document.querySelector('[data-testid="day-scroll"]')?.scrollBy(0, -120))
      await settle(page)
      const after = await lanesAt(page, probe, { id: 'a', startMin: hm(7) }, { id: 'b', startMin: hm(8, 30) })
      const nowAfter = await nowValues(page)
      test.info().annotations.push({ type: 'po', description: after.join(' | ') + ' || teraz ' + nowAfter.join('/') })
      expect(after).toEqual(before)
      expect(nowAfter).toEqual(nowBefore)
      // B.4: the lanes do not count its cost – the head does not fall over 10:00–10:30 (the analysis would drain it).
      const head = (s: string) => Number(/(\d+)/.exec(s.split(' · ')[1]!)![1])
      console.log('PRZED', JSON.stringify(before), nowBefore, '\nPO', JSON.stringify(after), nowAfter)
      const at955 = after[probe.indexOf(hm(9, 55))]!
      const at1030 = after[probe.indexOf(hm(10, 30))]!
      expect(head(at1030)).toBeGreaterThanOrEqual(head(at955))
      // The analysis „Pierwszy” 07:00–07:30 (counted) drains the head – the lanes do count costs.
      expect(head(after[0]!)).toBeLessThan(100)
      await shot(page, '1.38.2-B.6-1-pasy-po')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-B.5 rytuał po „✓”: potwierdzone bloki nie są „pominięte”, odznaczony – jest', async () => {
  const now = runDayAt(15 * 60)
  const dataDir = tmp('b5')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'z1', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: hm(13), durationMin: 30, fixed: false, origin: 'user', name: 'Zakupy' },
      { id: 'z2', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: hm(13, 30), durationMin: 30, fixed: false, origin: 'user', name: 'Porządki' },
      { id: 'z3', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: hm(14), durationMin: 30, fixed: false, origin: 'user', name: 'Poczta' }
    ],
    { at: now }
  )
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: today }, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 1000 }).catch(() => undefined)
      const button = page.getByTestId('confirm-past')
      await expect(button).toHaveText('Potwierdź minione wg planu (3)', { timeout: 30_000 })
      await page.getByTestId('confirm-past-more').click()
      await page.getByTestId('confirm-past-item-z3').uncheck()
      await button.click()
      await expect.poll(() => logged(dataDir, today).filter((e) => e.k === 'block.start' && e.how === 'plan').map((e) => e.block).sort(), { timeout: 15_000 }).toEqual(['z1', 'z2'])
      await page.getByTestId('ritual-unfold').click({ timeout: 30_000 })
      await expect(page.getByTestId('ritual-skipped-happened-z3')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('ritual-skipped-happened-z1')).toHaveCount(0)
      await expect(page.getByTestId('ritual-skipped-happened-z2')).toHaveCount(0)
      await shot(page, '1.38.2-B.5-1-rytual-tylko-odznaczony')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
