/**
 * The cause of a pool going below the reserve (N20, T2560–T2573): on the axis of „Dziś” the tile of the block at whose time the head
 * first goes below the reserve has a ring in the head's colour and the hint „Tu głowa schodzi do rezerwy (28 → 19)”; the other tile
 * has none. Tomorrow (the wake at 12:00 in `seedAwake`, the energy counted from the assumed check-in – everything at 100): two blocks
 * after the wake, the first one heavy on the head – the time of the test run decides nothing. Both stand clear of the sessions the day's template may have (08:00–11:00, 14:00–17:00).
 * The forecast keeps every block at its hour (D708): a block under a fixed one stands beside it and both cost (D701) – the second test: its descent and
 * ring on its own tile, the hint naming no other place.
 */
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { addDays } from '../../src/shared/time/zone'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('obwódka przy przyczynie (N20): blok, w którym głowa schodzi do rezerwy, ma obwódkę i podpowiedź; inny blok – żadnej', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-reserve-cause-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  // D695: the cost of the whole block – 95 takes the head from 100 to 5 over its 90 min (below the reserve within it).
  const heavy = { head: 95, emotions: 0, senses: 0, body: 0 }
  const blocks = [
    { id: 'heavy', categoryId: 'inne', startMin: 12 * 60 + 15, durationMin: 90, fixed: false, name: 'Ciężki', costs: heavy },
    { id: 'light', categoryId: 'inne', startMin: 17 * 60 + 30, durationMin: 60, fixed: false, name: 'Lekki' }
  ]
  writeFileSync(join(dataDir, paths.day(tomorrow)), JSON.stringify({ schema: 1, date: tomorrow, wakeMin: 12 * 60, blocks }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('day-title')).not.toContainText('Dziś')
      const heavyTile = page.getByTestId('block-heavy')
      await expect(heavyTile).toBeVisible({ timeout: 30_000 })
      await expect(heavyTile).toHaveAttribute('data-reserve-cause', 'head')
      await expect(page.getByTestId('block-light')).not.toHaveAttribute('data-reserve-cause', /.+/)
      // T5717: the bands B+ stick at the top of the day – the tile in the middle first (a hover that has to scroll it out from under them scrolls again and closes the hint).
      await heavyTile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await heavyTile.hover()
      await expect(page.getByTestId('reserve-cause-heavy').getByTestId('reserve-cause-text')).toHaveText(/^Tu głowa schodzi do rezerwy \(\d+ → \d+\)$/)
      await page.getByTestId('block-light').hover()
      await expect(page.getByTestId('reserve-cause-heavy')).toHaveCount(0)
    })
  } finally {
    await app.close()
  }
  expect(errors).toEqual([])
})

test('obwódka przy przyczynie (N20, T2571; D701, D708): blok pod stałym blokiem stoi obok niego o swojej godzinie – obwódka na jego kafelku, podpowiedź bez innego miejsca w prognozie', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-reserve-cause-fc-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  // The elastic block of 13:00–14:30 is heavy on the head (90 for the whole block, D695); a fixed block of 14:00–17:00 (as a session of the template
  // would be) begins under it: D701, D708 – the heavy one stays at its hour beside it (before 1.42 the forecast ran it after the fixed one), the descent
  // in its time, where its tile stands – the hint names no other place.
  const blocks = [
    { id: 'heavy', categoryId: 'inne', startMin: 13 * 60, durationMin: 90, fixed: false, name: 'Ciężki', costs: { head: 90, emotions: 0, senses: 0, body: 0 } },
    { id: 'stala', categoryId: 'inne', startMin: 14 * 60, durationMin: 180, fixed: true, name: 'Stała' }
  ]
  writeFileSync(join(dataDir, paths.day(tomorrow)), JSON.stringify({ schema: 1, date: tomorrow, wakeMin: 12 * 60, blocks }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('day-title')).not.toContainText('Dziś')
      const heavyTile = page.getByTestId('block-heavy')
      await expect(heavyTile).toBeVisible({ timeout: 30_000 })
      await expect(heavyTile).toHaveAttribute('data-reserve-cause', 'head')
      await expect(page.getByTestId('block-stala')).not.toHaveAttribute('data-reserve-cause', /.+/)
      // T5717: the bands B+ stick at the top of the day – the tile in the middle first (a hover that has to scroll it out from under them scrolls again and closes the hint).
      await heavyTile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await heavyTile.hover()
      await expect(page.getByTestId('reserve-cause-heavy').getByTestId('reserve-cause-text')).toHaveText(/^Tu głowa schodzi do rezerwy \(\d+ → \d+\)$/)
    })
  } finally {
    await app.close()
  }
  expect(errors).toEqual([])
})
