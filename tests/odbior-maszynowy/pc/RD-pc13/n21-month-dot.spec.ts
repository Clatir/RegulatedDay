/**
 * RD-pc13 – N21.1, N21.2: the dot of the energy in the month – a day to come with heavy blocks (below the reserve): its colour against the strip
 * of the same day in „Tydzień”; a day gone by without a check-in: no dot.
 */
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { hm, mondayOf, shot, tmp, write } from './helpers'

const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number)

test('N21.1 + N21.2 kropka energii w miesiącu: dzień przyszły z drogimi blokami – kropka w kolorze puli, zdanie z wartością, odcień jak pasek w „Tygodniu”; dzień miniony bez check-inu – bez kropki', async () => {
  const at = runDayAt()
  const dataDir = tmp('n21')
  const { today } = seedAwake(dataDir, [], { at })
  const tomorrow = addDays(today, 1)
  const yesterday = addDays(today, -1)
  write(dataDir, paths.day(tomorrow), {
    schema: 1,
    date: tomorrow,
    dayType: 'zwykly',
    wakeMin: 12 * 60,
    sessions: { londyn: 'no', ny: 'no' },
    blocks: [
      { id: 'b1', categoryId: 'inne', startMin: hm(12, 30), durationMin: 120, fixed: false, name: 'Hałas', costs: { head: 10, emotions: 10, senses: 85, body: 0 } },
      { id: 'b2', categoryId: 'inne', startMin: hm(15), durationMin: 60, fixed: false, name: 'Biuro', costs: { head: 10, emotions: 5, senses: 5, body: 0 } }
    ]
  })
  // Yesterday: a day gone by with blocks, no check-in in any log.
  write(dataDir, paths.day(yesterday), { schema: 1, date: yesterday, dayType: 'zwykly', blocks: [{ id: 'p1', categoryId: 'inne', startMin: hm(10), durationMin: 120, fixed: true, name: 'Wczoraj', costs: { head: 60, emotions: 0, senses: 0, body: 0 } }] })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // „Tydzień” first: the strip of tomorrow.
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('week')).toBeVisible()
      if (mondayOf(tomorrow) !== mondayOf(today)) await page.getByTestId('week-next').click()
      const strip = page.getByTestId(`week-energy-${tomorrow}`)
      await expect(strip).toBeVisible({ timeout: 30_000 })
      const runs = await strip.locator('rect[data-state]').evaluateAll((els) => els.map((e) => ({ pool: e.getAttribute('data-pool'), state: e.getAttribute('data-state'), fill: getComputedStyle(e).fill, opacity: Number(e.getAttribute('opacity')) })))
      test.info().annotations.push({ type: 'pasek', description: JSON.stringify(runs) })
      await shot(page, 'N21.1-1-tydzien-pasek')

      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('calendar')).toBeVisible()
      if (tomorrow.slice(0, 7) !== today.slice(0, 7)) await page.getByTestId('month-next').click()
      await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
      const dot = page.getByTestId(`month-energy-${tomorrow}`)
      await expect(dot).toBeVisible({ timeout: 30_000 })
      const title = (await dot.getAttribute('title'))!
      test.info().annotations.push({ type: 'kropka', description: `${title}; pool=${await dot.getAttribute('data-pool')} state=${await dot.getAttribute('data-state')} assumed=${await dot.getAttribute('data-assumed')}` })
      expect(title).toMatch(/^Energia: najsłabsza bodźce \d+ · na rezerwie albo niżej \(rezerwa \d+\) · przyjęte$/)
      await expect(dot).toHaveAttribute('data-pool', 'senses')
      await expect(dot).toHaveAttribute('data-state', 'low')
      const style = await dot.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, shadow: getComputedStyle(el).boxShadow }))
      test.info().annotations.push({ type: 'kropka-kolor', description: JSON.stringify(style) })
      // The same shade as the strip's run of that pool and state.
      const run = runs.find((r) => r.pool === 'senses' && r.state === 'low')
      expect(run).toBeTruthy()
      const [r, g, b, a] = rgb(style.bg)
      const [rr, rg, rb] = rgb(run!.fill)
      expect([r, g, b]).toEqual([rr, rg, rb])
      expect(Math.abs((a ?? 1) - run!.opacity)).toBeLessThan(0.02)
      // The edge in the pool's full colour.
      expect(rgb(style.shadow).slice(0, 3)).toEqual([rr, rg, rb])
      // N21.2: yesterday – no dot (the load dot may be there).
      await expect(page.getByTestId(`day-${yesterday}`)).toBeVisible()
      await expect(page.getByTestId(`month-energy-${yesterday}`)).toHaveCount(0)
      await dot.hover()
      await shot(page, 'N21.1-2-miesiac-kropka')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
