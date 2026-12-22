// RD-pc14: N6.1–N6.4 – „zwykle trwa 45 min · Przyjmij” (D569, D625).
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { newTask } from '../../../../src/shared/model/requests'
import { logicalDayOf, logicalMinuteOf, placeLogical } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, putRecord, records, shot, tmp, write } from './helpers'

/** A block of „Inne” from 09:00 for `minutes`, started by a click and ended by „Skończyłem”, on each of the days (as duration-hint.spec). */
function seedHistory(dir: string, days: string[], minutes: number): void {
  for (const day of days) {
    const lines: string[] = []
    let n = 0
    const ev = (k: string, at: number, extra: Record<string, unknown>) => lines.push(JSON.stringify({ id: `seed-${day}-${n}`, c: 'seed', n: n++, t: at, l: at, v: 1, day, dom: 'timer', k, at, ...extra }))
    const from = placeLogical(day, 9 * 60)
    ev('block.start', from, { block: `h-${day}`, bg: false, planned: { categoryId: 'inne', variantId: null, durationMin: 60, fixed: false }, confirmUntil: null, how: 'click' })
    ev('block.end', from + minutes * 60_000, { block: `h-${day}`, done: true, rule: null, fin: true })
    mkdirSync(join(dir, paths.logDir(day)), { recursive: true })
    writeFileSync(join(dir, paths.log(day, 'seed')), lines.join('\n') + '\n')
  }
}

async function newBlockTomorrow(page: Page) {
  await page.getByTestId('nav-today').click()
  await page.getByTestId('day-next').click()
  await expect(page.getByTestId('day-title')).not.toContainText('Dziś')
  await page.getByTestId('day-add').click()
  await expect(page.getByTestId('block-editor')).toBeVisible()
  await page.getByTestId('block-duration').fill('30')
  await page.getByTestId('block-duration').press('Enter')
  await expect(page.getByTestId('block-duration')).toHaveValue('30 min')
}

test('N6.1 (próg) – tylko 4 bloki po 45 min: bez podpowiedzi przy nowym bloku 30 min', async () => {
  const now = runDayAt(15 * 60)
  const dataDir = tmp('n6-4')
  const { today } = seedAwake(dataDir, [], { at: now })
  seedHistory(dataDir, [1, 2, 3, 5].map((b) => addDays(today, -b)), 45)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      await newBlockTomorrow(page)
      await page.waitForTimeout(2000)
      await expect(page.getByTestId('duration-hint')).toHaveCount(0)
      await shot(page, 'N6.1-0-cztery-bloki-bez-podpowiedzi')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N6.1 + N6.3 + N6.4 + N6.2 – 5 bloków po 45 min: blok jutro 30 min i sprawa 30 min z podpowiedzią, „Przyjmij”; wczoraj i trwający – bez; wyłącznik – znika wszędzie', async () => {
  const now = runDayAt(15 * 60)
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const dataDir = tmp('n6')
  const running = { id: 'run', categoryId: 'inne', startMin: nowMin - 10, durationMin: 60, fixed: false, origin: 'user', name: 'Trwający' }
  const later = { id: 'later', categoryId: 'inne', startMin: nowMin + 120, durationMin: 30, fixed: false, origin: 'user', name: 'Późniejszy' }
  const { today } = seedAwake(dataDir, [running, later], { at: now })
  const yesterday = addDays(today, -1)
  seedHistory(dataDir, [2, 3, 4, 5, 8].map((b) => addDays(today, -b)), 45)
  // Yesterday: a block of „Inne” for 30 min (planned, never run).
  write(dataDir, paths.day(yesterday), { schema: 1, date: yesterday, dayType: 'zwykly', blocks: [{ id: 'wcz', categoryId: 'inne', startMin: 10 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Wczorajszy' }] })
  // Today: „Trwający” started 10 min ago by a click.
  const at = placeLogical(today, nowMin - 10)
  mkdirSync(join(dataDir, paths.logDir(today)), { recursive: true })
  writeFileSync(
    join(dataDir, paths.log(today, 'seed')),
    JSON.stringify({ id: 'seed-run-0', c: 'seed', n: 0, t: at, l: at, v: 1, day: today, dom: 'timer', k: 'block.start', at, block: 'run', bg: false, planned: { categoryId: 'inne', variantId: null, durationMin: 60, fixed: false }, confirmUntil: null, how: 'click' }) + '\n'
  )
  putRecord(dataDir, newTask('t1', now, today, { title: 'Sprawa z szacunkiem', list: 'inbox', estimateMin: 30, categoryId: 'inne' })!)
  const tomorrow = addDays(today, 1)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      // N6.1
      await newBlockTomorrow(page)
      const hint = page.getByTestId('duration-hint')
      await expect(hint).toHaveText('zwykle trwa 45 min · Przyjmij', { timeout: 15_000 })
      await shot(page, 'N6.1-1-podpowiedz')
      await page.getByTestId('duration-hint-accept').click()
      await expect(page.getByTestId('block-duration')).toHaveValue('45 min')
      await expect(hint).toHaveCount(0)
      await expect.poll(() => blocksOf(dataDir, tomorrow).map((b) => b.durationMin), { timeout: 15_000 }).toEqual([45])
      await shot(page, 'N6.1-2-po-przyjmij')
      await page.getByTestId('block-editor-close').click()

      // N6.4: today – the block that has not begun has the hint (control), the running one has none; yesterday's – none.
      await page.getByTestId('day-today').click()
      await page.getByTestId('block-later').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(hint).toHaveText('zwykle trwa 45 min · Przyjmij', { timeout: 15_000 })
      await page.getByTestId('block-editor-close').click()
      await page.getByTestId('block-run').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.waitForTimeout(1500)
      await expect(hint).toHaveCount(0)
      await shot(page, 'N6.4-1-trwajacy-bez')
      await page.getByTestId('block-editor-close').click()
      await page.getByTestId('day-prev').click()
      await page.getByTestId('block-wcz').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.waitForTimeout(1500)
      await expect(hint).toHaveCount(0)
      await shot(page, 'N6.4-2-wczoraj-bez')
      await page.getByTestId('block-editor-close').click()

      // N6.3: the sprawa with an estimate of 30 min.
      await page.getByTestId('nav-requests').click()
      const caseHint = page.getByTestId('case-estimate-hint')
      await expect(caseHint).toHaveText('zwykle trwa 45 min · Przyjmij', { timeout: 15_000 })
      await shot(page, 'N6.3-1-sprawa-podpowiedz')
      const before = records(dataDir).find((r) => r.id === 't1')!
      await caseHint.getByTestId('duration-hint-accept').click()
      await expect.poll(() => records(dataDir).find((r) => r.id === 't1')!.estimateMin, { timeout: 15_000 }).toBe(45)
      const after = records(dataDir).find((r) => r.id === 't1')!
      for (const k of ['title', 'list', 'categoryId', 'state', 'block']) expect(after[k]).toEqual(before[k])
      await expect(caseHint).toHaveCount(0)
      await shot(page, 'N6.3-2-po-przyjmij')
      // Another sprawa with 30 min – for N6.2.
      putRecord(dataDir, newTask('t2', now, today, { title: 'Druga sprawa', list: 'inbox', estimateMin: 30, categoryId: 'inne' })!)
      await expect(caseHint).toHaveCount(1, { timeout: 15_000 })

      // N6.2: switched off – gone at once in „Sprawy” and in a new block.
      await page.getByTestId('nav-settings').click()
      const toggle = page.getByTestId('setting-durationHints')
      await toggle.scrollIntoViewIfNeeded()
      await expect(toggle).toHaveAttribute('aria-checked', 'true')
      await shot(page, 'N6.2-0-ustawienie')
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      await page.getByTestId('nav-requests').click()
      await expect(page.locator('[data-testid="case-row"][data-case="t2"]')).toBeVisible()
      await expect(caseHint).toHaveCount(0)
      await shot(page, 'N6.2-1-sprawy-bez')
      await page.getByTestId('nav-today').click()
      if (await page.getByTestId('day-today').isEnabled()) await page.getByTestId('day-today').click()
      await page.getByTestId('block-later').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.waitForTimeout(1000)
      await expect(hint).toHaveCount(0)
      await shot(page, 'N6.2-2-blok-bez')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
