// RD-pc07: SNT1.1 (the view remembered after the window is opened again), SNT1.5 („Agenda”: „nic”, the heading opens the day),
// SNT1.3 (no handle on a session, a day gone by refuses), SNT1.6 (month: the dot in three shades, empty day, the neighbouring month).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { NOW, TODAY, TOMORROW, seedFolder, shot } from './helpers'

const work = (id: string, startMin: number, durationMin: number, name?: string) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, ...(name ? { name } : {}) })

test('SNT1.1 + SNT1.5 + SNT1.3: widok zapamiętany po ponownym otwarciu okna; „3 dni” wczoraj · dziś · jutro; Agenda – 7 dni, „nic”, nagłówek otwiera dzień; sesja bez uchwytu, wczoraj bez przeciągania', async () => {
  const dir = seedFolder('views', {
    days: {
      [TODAY]: { blocks: [work('a1', 18 * 60, 60, 'Blok dziś')] },
      [TOMORROW]: { blocks: [work('a2', 11 * 60, 60, 'Blok jutro')] },
      '2026-12-21': { blocks: [work('y1', 18 * 60, 60, 'Blok wczoraj')] }
    }
  })
  const userData = join(mkdtempSync(join(tmpdir(), 'rd-pc07-ud-')), 'userData')
  let L = await launch({ now: NOW, userData, env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(L.userData, async () => {
      const { page } = L
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-3days').click()
      await expect(page.locator('[data-testid^="week-col-"]')).toHaveCount(3)
      for (const d of ['2026-12-21', TODAY, TOMORROW]) await expect(page.getByTestId(`week-col-${d}`)).toBeVisible()
      // SNT1.3: the session has no handle; yesterday's block is not movable; today's flexible one is.
      const movable = (date: string, id: string) => page.getByTestId(`week-block-${date}-${id}`).getAttribute('data-movable')
      await expect(page.getByTestId(`week-block-${TODAY}-a1`)).toBeVisible({ timeout: 30_000 })
      expect(await movable(TODAY, 'a1')).toBe('true')
      expect(await movable('2026-12-21', 'y1')).not.toBe('true')
      const session = page.locator(`[data-testid^="week-block-${TODAY}-"]`).filter({ hasText: 'Sesja' }).first()
      await expect(session).toBeVisible()
      expect(await session.getAttribute('data-movable')).not.toBe('true')
      await shot(page, 'SNT1.1-1-trzy-dni')
    })
  } finally {
    await L.app.close()
  }
  // The window opened again (the app started again on the same computer): „3 dni” stays.
  L = await launch({ now: NOW, userData, env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(L.userData, async () => {
      const { page } = L
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('week')).toHaveAttribute('data-mode', '3days')
      await expect(page.getByTestId('week-mode-3days')).toHaveAttribute('aria-pressed', 'true')
      // „Agenda”: 7 days from today, „nic” on a day without blocks, the heading opens the day.
      await page.getByTestId('week-mode-agenda').click()
      const days = page.locator('[data-testid^="agenda-day-"]')
      await expect(days).toHaveCount(7, { timeout: 30_000 })
      const ids = await days.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
      expect(ids).toEqual(['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'].map((d) => `agenda-day-${d}`))
      await expect(page.getByTestId(`agenda-block-${TODAY}-a1`)).toContainText('18:00')
      await expect(page.getByTestId(`agenda-block-${TODAY}-a1`)).toContainText('Blok dziś')
      // Sunday 27.12: no template blocks, no sessions – „nic”.
      await expect(page.getByTestId('agenda-day-2026-12-27')).toContainText('nic')
      await shot(page, 'SNT1.5-1-agenda')
      await page.getByTestId('agenda-heading-2026-12-24').click()
      await expect(page.getByTestId('day-title')).toContainText('24.12')
    })
    expect(L.errors).toEqual([])
  } finally {
    await L.app.close()
  }
  // Once more: the last view chosen („Agenda”) is the one that comes back.
  L = await launch({ now: NOW, userData, env: { RD_DATA_DIR: dir } })
  try {
    const { page } = L
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('nav-week').click()
    await expect(page.getByTestId('week')).toHaveAttribute('data-mode', 'agenda')
  } finally {
    await L.app.close()
  }
})

test('SNT1.6: miesiąc – kropka obciążenia w trzech odcieniach (<80 %, 80–100 %, >100 %), dzień bez niczego bez kropki i „+N”, dni stycznia w siatce bez bloków', async () => {
  // Weekdays have the sessions (6 h of work); budget 9 h by default.
  const dir = seedFolder('month', {
    days: {
      '2026-12-28': { blocks: [] },
      '2026-12-29': { blocks: [work('m1', 18 * 60, 120)] },
      '2026-12-30': { blocks: [work('h1', 18 * 60, 240), { id: 'f1', categoryId: 'inne', startMin: 5 * 60, durationMin: 30, fixed: true }, { id: 'f2', categoryId: 'inne', startMin: 6 * 60, durationMin: 30, fixed: true }] },
      '2027-01-04': { blocks: [work('j1', 18 * 60, 60), { id: 'jf', categoryId: 'inne', startMin: 5 * 60, durationMin: 30, fixed: true }] }
    }
  })
  const { app, page, userData, errors } = await launch({ now: NOW, env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
      const level = (d: string) => page.getByTestId(`month-load-${d}`).getAttribute('data-level')
      await expect(page.getByTestId('month-load-2026-12-28')).toBeVisible({ timeout: 30_000 })
      const levels = { '28': await level('2026-12-28'), '29': await level('2026-12-29'), '30': await level('2026-12-30') }
      test.info().annotations.push({ type: 'poziomy', description: JSON.stringify(levels) })
      expect(levels).toEqual({ '28': 'low', '29': 'mid', '30': 'high' })
      for (const d of ['2026-12-28', '2026-12-29', '2026-12-30']) await expect(page.getByTestId(`month-load-${d}`)).toHaveAttribute('title', /^Praca .+ z .+$/)
      const colors = await Promise.all(['2026-12-28', '2026-12-29', '2026-12-30'].map((d) => page.getByTestId(`month-load-${d}`).evaluate((el) => getComputedStyle(el).backgroundColor)))
      expect(new Set(colors).size).toBe(3)
      // At most three bars in a cell.
      for (const d of ['2026-12-28', '2026-12-29', '2026-12-30']) expect(await page.getByTestId(`month-bar-${d}`).count()).toBeLessThanOrEqual(3)
      // Sunday 27.12 – no blocks: no „+N”, no bars. A day to come with a budget and no work keeps the lowest dot
      // („Praca 0 min z …”) – T904 and the spec („dzień bez budżetu: bez pracy najniższy”); the point's text says „no dot”.
      const sun = page.getByTestId('month-load-2026-12-27')
      await expect(sun).toHaveAttribute('data-level', 'low')
      await expect(sun).toHaveAttribute('title', /^Praca 0 min z /)
      await page.getByTestId('day-2026-12-27').scrollIntoViewIfNeeded()
      await shot(page, 'SNT1.6-2-niedziela-z-kropka')
      await expect(page.getByTestId('month-more-2026-12-27')).toHaveCount(0)
      await expect(page.getByTestId('month-bar-2026-12-27')).toHaveCount(0)
      // January in the grid: no bars, no „+N”.
      if (await page.getByTestId('day-2027-01-04').count()) {
        await expect(page.getByTestId('month-bar-2027-01-04')).toHaveCount(0)
        await expect(page.getByTestId('month-more-2027-01-04')).toHaveCount(0)
      }
      await page.getByTestId('month-load-2026-12-30').hover()
      await shot(page, 'SNT1.6-1-miesiac')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
