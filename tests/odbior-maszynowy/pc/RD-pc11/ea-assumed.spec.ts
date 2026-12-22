// RD-pc11 EA1.1, EA1.2: energy before the check-in – „przyjęte” (T2430, D593), today's lanes beside the axis (option D1032), the bands B+ (D1031),
// the strip of „Tydzień” / „3 dni”.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { NOW, shot, TODAY, TOMORROW, tmp, write } from './helpers'
import { paths } from '../../../../src/shared/data/paths'

const YESTERDAY = addDays(TODAY, -1)

function seed(prefix: string) {
  const dir = tmp(prefix)
  seedAwake(dir, [{ id: 'w', categoryId: 'analiza', startMin: 16 * 60, durationMin: 60, fixed: false, name: 'Analiza' }], { at: NOW })
  write(dir, paths.day(YESTERDAY), { schema: 1, date: YESTERDAY, dayType: 'zwykly', wakeMin: 7 * 60, blocks: [] })
  write(dir, paths.day(TOMORROW), { schema: 1, date: TOMORROW, dayType: 'zwykly', wakeMin: 7 * 60, blocks: [] })
  return dir
}

/** Every check-in written to today's logs (any computer). */
function checkins(dir: string, day: string): number {
  try {
    const d = join(dir, 'log', day.slice(0, 4), day)
    return readdirSync(d)
      .map((f) => readFileSync(join(d, f), 'utf8'))
      .join('\n')
      .split('\n')
      .filter((l) => l.includes('"k":"energy.checkin"')).length
  } catch {
    return 0
  }
}

async function skipMorningExtras(page: Page) {
  if (await page.getByTestId('goals-skip').isVisible().catch(() => false)) await page.getByTestId('goals-skip').click()
}

async function lanesState(page: Page) {
  const track = page.getByTestId('energy-track')
  return track.evaluate((el) => ({
    assumed: el.getAttribute('data-assumed'),
    caption: el.querySelector('[data-testid="energy-assumed"]')?.textContent ?? null,
    barOpacity: Number(el.querySelector('[data-testid="energy-bar-full-head"]')?.getAttribute('opacity') ?? 'NaN'),
    nowOpacity: (el.querySelector('[data-testid="energy-now"]') as HTMLElement | null)?.style.opacity ?? null,
    nowNums: ['head', 'emotions', 'senses', 'body'].map((p) => el.querySelector(`[data-testid="energy-now-${p}"]`)?.textContent?.trim() ?? null)
  }))
}

test('EA1.1 pasy przy osi „Dziś” przed check-inem, po „Pomiń”, na dniu przyszłym – „przyjęte”; po check-inie pełne; dzień miniony bez pasów', async () => {
  const dir = seed('ea11')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-w')).toBeVisible({ timeout: 30_000 })
      // Default since D1031/D1032: bands B+ over the axis – before the check-in „przyjęte” there too.
      await expect(page.getByTestId('energy-bands')).toHaveAttribute('data-assumed', 'true', { timeout: 30_000 })
      await expect(page.getByTestId('bands-assumed')).toHaveText('przyjęte')
      await expect(page.getByTestId('energy-track')).toHaveCount(0)
      await shot(page, 'EA1.1-1-pasy-B+-przed-check-inem')
      // The option „Pasy energii przy osi” (D1032) – the lanes of the point.
      await page.evaluate(() => window.rd.setPrefs({ energyLanes: true }))
      await expect(page.getByTestId('energy-track')).toBeVisible({ timeout: 15_000 })
      for (const p of ['head', 'emotions', 'senses', 'body']) await expect(page.getByTestId(`energy-lane-${p}`)).toHaveCount(1)
      const before = await lanesState(page)
      expect(before.assumed).toBe('true')
      expect(before.caption).toBe('przyjęte')
      expect(before.nowOpacity).toBe('0.6')
      for (const n of before.nowNums) expect(Number(n)).toBeGreaterThan(0)
      // The forecast from 100 at 04:00: the hover at the top of the track (04:00) reads 100 in every pool.
      const track = page.getByTestId('energy-track')
      await page.getByTestId('day-scroll').evaluate((el) => void (el.scrollTop = 0))
      const tb = (await track.boundingBox())!
      await page.mouse.move(tb.x + tb.width / 2, tb.y + 40)
      await page.mouse.move(tb.x + tb.width / 2, tb.y + 30, { steps: 3 })
      await expect(page.getByTestId('energy-hover')).toBeVisible()
      const top = (await page.getByTestId('energy-hover').textContent())!
      test.info().annotations.push({ type: 'hover 04:00', description: top })
      expect(top).toMatch(/^04:\d\d · głowa (9\d|100) · emocje (9\d|100) · bodźce (9\d|100) · ciało (9\d|100)/)
      await page.mouse.move(5, 5)
      await page.getByTestId('day-scroll').evaluate((el) => {
        const l = el.querySelector('[data-testid="energy-now-line"]')
        if (l) l.scrollIntoView({ block: 'center' })
      })
      await shot(page, 'EA1.1-2-pasy-przy-osi-przed-check-inem')

      // A day to come (PgDn) – „przyjęte”, faint.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.keyboard.press('PageDown')
      await expect(page.getByText('środa 13.01.2027')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('energy-track')).toHaveAttribute('data-assumed', 'true', { timeout: 15_000 })
      await expect(page.getByTestId('energy-assumed')).toHaveText('przyjęte')
      await shot(page, 'EA1.1-3-jutro')
      // A day gone by without a check-in – no lanes.
      await page.keyboard.press('PageUp')
      await expect(page.getByText('Dziś, wtorek 12.01.2027')).toBeVisible({ timeout: 15_000 })
      await page.keyboard.press('PageUp')
      await expect(page.getByText('poniedziałek 11.01.2027')).toBeVisible({ timeout: 15_000 })
      await shot(page, 'EA1.1-4-wczoraj-bez-check-inu')
      test.info().annotations.push({ type: 'wczoraj', description: JSON.stringify({ bands: await page.getByTestId('energy-bands').getAttribute('data-when').catch(() => null), track: await page.getByTestId('energy-track').count(), head: await page.getByTestId('today').locator('h1,h2').first().textContent().catch(() => null) }) })
      await expect(page.getByTestId('energy-track')).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('PageDown')
      await expect(page.getByText('Dziś, wtorek 12.01.2027')).toBeVisible({ timeout: 15_000 })

      // Today: „Pomiń” in the check-in – still „przyjęte”, no check-in written.
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 15_000 })
      await skipMorningExtras(page)
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      await expect(page.getByTestId('checkin-skip')).toHaveCount(0)
      await expect(page.getByTestId('energy-track')).toHaveAttribute('data-assumed', 'true')
      await expect(page.getByTestId('energy-assumed')).toHaveText('przyjęte')
      expect(checkins(dir, TODAY)).toBe(0)
      await shot(page, 'EA1.1-5-po-pomin')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('EA1.1 po check-inie pasy od razu pełne, bez „przyjęte”, liczby wyraźne', async () => {
  const dir = seed('ea11b')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.evaluate(() => window.rd.setPrefs({ energyLanes: true }))
      await expect(page.getByTestId('energy-track')).toHaveAttribute('data-assumed', 'true', { timeout: 15_000 })
      const before = await lanesState(page)
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 15_000 })
      await skipMorningExtras(page)
      await page.getByTestId('checkin-usual-save').click()
      await expect(page.getByTestId('energy-track')).not.toHaveAttribute('data-assumed', 'true', { timeout: 15_000 })
      await expect(page.getByTestId('energy-assumed')).toHaveCount(0)
      await expect(page.getByTestId('bands-assumed')).toHaveCount(0)
      const after = await lanesState(page)
      expect(after.nowOpacity === null || after.nowOpacity === '' || after.nowOpacity === '1').toBe(true)
      expect(after.barOpacity).toBeGreaterThan(before.barOpacity)
      expect(checkins(dir, TODAY)).toBe(1)
      await page.getByTestId('day-scroll').evaluate((el) => el.querySelector('[data-testid="energy-now-line"]')?.scrollIntoView({ block: 'center' }))
      await shot(page, 'EA1.1-6-po-check-inie')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('EA1.2 kolumna dzisiejsza „Tygodnia” i „3 dni” przed check-inem – „przyjęte”, po check-inie pełna', async () => {
  const dir = seed('ea12')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const strip = (d: string) => page.getByTestId(`week-energy-${d}`)
      const check = async (assumed: boolean, tag: string) => {
        for (const view of ['week', '3days'] as const) {
          if (view === 'week') {
            await page.getByTestId('nav-week').click()
            await page.getByTestId('week-mode-week').click()
          } else await page.getByTestId('week-mode-3days').click()
          await expect(strip(TODAY)).toBeVisible({ timeout: 30_000 })
          if (assumed) {
            await expect(strip(TODAY)).toHaveAttribute('data-assumed', 'true')
            await expect(page.getByTestId(`week-energy-assumed-${TODAY}`)).toHaveText('przyjęte')
          } else {
            await expect(strip(TODAY)).not.toHaveAttribute('data-assumed', 'true')
            await expect(page.getByTestId(`week-energy-assumed-${TODAY}`)).toHaveCount(0)
          }
          // A day to come – „przyjęte” always (the same look as today's before the check-in).
          await expect(strip(TOMORROW)).toHaveAttribute('data-assumed', 'true')
          await page.getByTestId(`week-energy-assumed-${TOMORROW}`).scrollIntoViewIfNeeded()
          const ops = await page.evaluate((ds) => ds.map((d) => { const el = document.querySelector(`[data-testid="week-energy-${d}"]`) as HTMLElement | null; return el ? getComputedStyle(el).opacity + '/' + (el.querySelector('[opacity]')?.getAttribute('opacity') ?? '-') : null }), [TODAY, TOMORROW])
          test.info().annotations.push({ type: `${tag}-${view} opacity dziś/jutro`, description: JSON.stringify(ops) })
          await shot(page, `EA1.2-${tag}-${view}`)
        }
      }
      await check(true, '1-przed')
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 15_000 })
      await skipMorningExtras(page)
      await page.getByTestId('checkin-usual-save').click()
      await expect(page.getByTestId('checkin-usual-save')).toHaveCount(0, { timeout: 15_000 })
      await check(false, '2-po')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
