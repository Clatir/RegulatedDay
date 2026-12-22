// RD-pc27 CI1–CI5: the pool „ciało” and the pools' names at the cost fields (1.27.0, D520–D525).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { checkinBarPlan } from '../../../fixtures/checkinBar'
import { logicalDayOf, logicalMinuteOf } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot, tmp } from './helpers'

const POOLS = ['głowa', 'emocje', 'bodźce', 'ciało']

test('CI1 nazwy pul przy polach kosztu w „Kategoriach” (podkategoria, wariant z własnym kosztem, nowy wariant); wiersz zawija się na wąskim oknie', async () => {
  const dataDir = tmp('ci1')
  seedAwake(dataDir, [])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click()
      const regen = page.locator('[data-testid="category-row"][data-category="regeneracja"]')
      await regen.scrollIntoViewIfNeeded()
      await expect(regen.locator('label').filter({ has: page.locator('input') })).toHaveText([/^głowa/, /^emocje/, /^bodźce/, /^ciało/])
      await regen.getByTestId('category-more').click()
      // Variants with their own cost (not „koszt jak podkategoria”): the four names before their fields.
      const variants = regen.locator('[data-testid="variant-row"]')
      await expect(variants.first()).toBeVisible()
      const n = await variants.count()
      let own = 0
      for (let i = 0; i < n; i++) {
        const v = variants.nth(i)
        const same = await v.getByTestId('variant-costs-same').getAttribute('aria-checked')
        const labels = await v.locator('label').filter({ has: page.locator('input') }).allTextContents()
        if (same === 'false') {
          own++
          expect(labels.map((l) => l.trim().match(/^[a-ząćęłńóśźż]+/)?.[0])).toEqual(POOLS)
        } else expect(labels.filter((l) => /^(głowa|emocje|bodźce|ciało)/.test(l.trim()))).toEqual([])
      }
      expect(own).toBeGreaterThan(0)
      await shot(page, 'CI1-01-warianty-regeneracji')
      // A new variant, its own cost.
      await regen.getByTestId('variant-new').fill('Kąpiel')
      await regen.getByTestId('variant-add').click()
      const bath = variants.filter({ has: page.locator('input[value="Kąpiel"]') })
      await expect(bath).toHaveCount(1)
      await bath.getByTestId('variant-costs-same').click()
      await expect(bath.getByTestId('variant-costs-same')).toHaveAttribute('aria-checked', 'false')
      const bathLabels = bath.locator('label').filter({ has: page.locator('input') })
      await expect(bathLabels.filter({ hasText: /^(głowa|emocje|bodźce|ciało)/ })).toHaveCount(4)
      const body = bath.locator('label').filter({ hasText: /^ciało/ }).locator('input')
      await body.fill('-2')
      await body.press('Tab')
      await shot(page, 'CI1-02-nowy-wariant')
      // The narrow window: nothing wider than it; the row wraps.
      await page.setViewportSize({ width: 820, height: 900 }).catch(() => undefined)
      await page.waitForTimeout(500)
      await regen.scrollIntoViewIfNeeded()
      const over = await page.evaluate(() => {
        const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="category-row"], [data-testid="variant-row"]')]
        return rows.filter((r) => r.scrollWidth > r.clientWidth + 1 || r.getBoundingClientRect().right > window.innerWidth + 1).map((r) => r.getAttribute('data-category') ?? r.textContent?.slice(0, 30))
      })
      expect(over).toEqual([])
      await shot(page, 'CI1-03-waskie-okno')
      const winW = await page.evaluate(() => window.innerWidth)
      test.info().annotations.push({ type: 'width', description: String(winW) })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

async function morningCheckin(page: Page, answers: Record<number, string>) {
  await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
  if (await page.getByTestId('side-b-done').isVisible().catch(() => false)) await page.getByTestId('side-b-done').click()
  if (await page.getByTestId('goals-skip').isVisible().catch(() => false)) await page.getByTestId('goals-skip').click()
  await page.getByTestId('checkin-unfold').click()
  await expect(page.locator('[data-testid="checkin"] [role="radiogroup"]')).toHaveCount(8)
  for (const [i, a] of Object.entries(answers)) await page.getByTestId(`checkin-${i}`).getByRole('radio', { name: a, exact: true }).click()
}

test('CI3 CI4 check-in o ciało: 8 pytań, „tak” + „trochę” – ciało 45; pasy G · E · B · C; ocena „ciało – gorzej” −10; sygnały bez ciała', async () => {
  const now = runDayAt(10 * 60)
  const { wakeMin, afterWake, at } = checkinBarPlan(logicalDayOf(now), now)
  const dataDir = tmp('ci3')
  const { dayFile } = seedAwake(dataDir, [{ id: 'w1', categoryId: 'analiza', startMin: at, durationMin: 60, fixed: false, origin: 'user' }], { reminders: { morningAfterWakeMin: afterWake, morningBeforeFixedMin: 0, ritualBeforeBedMin: 30 }, at: now })
  writeFileSync(dayFile, JSON.stringify({ ...JSON.parse(readFileSync(dayFile, 'utf8')), wakeMin: Math.max(4 * 60, Math.floor(logicalMinuteOf(logicalDayOf(now), now)) - 5) }, null, 2))
  void wakeMin
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await morningCheckin(page, { 6: 'tak', 7: 'trochę' })
      const names = await page.locator('[data-testid^="checkin-name-"]').allTextContents()
      expect(names.slice(6)).toEqual(['Ciało jest ciężkie, bolą mięśnie?', 'Spałem niespokojnie?'])
      await expect(page.getByTestId('checkin')).toContainText(/ciało\s*\d+/)
      await shot(page, 'CI3-01-checkin-cialo')
      const score = (await page.getByTestId('checkin').innerText()).match(/Wynik:[^\n]*/)?.[0]
      test.info().annotations.push({ type: 'score', description: String(score) })
      await page.getByTestId('checkin-save').click()
      await expect(page.getByTestId('checkin')).toHaveCount(0, { timeout: 15_000 })
      // D1032: the bands B+ over the axis (the lanes beside it only with „Pasy energii przy osi” on).
      await expect(page.getByTestId('energy-bands')).toBeVisible({ timeout: 30_000 })
      for (const p of ['head', 'emotions', 'senses', 'body']) await expect(page.getByTestId(`band-${p}`)).toBeVisible()
      await expect(page.getByTestId('band-body-head')).toContainText('Ciało')
      const nowNums = async () => Object.fromEntries(await Promise.all(['head', 'emotions', 'senses', 'body'].map(async (p) => [p, Number(await page.getByTestId(`band-${p}-bar`).getAttribute('data-value'))])))
      const n0 = await nowNums()
      test.info().annotations.push({ type: 'now-after-checkin', description: JSON.stringify(n0) })
      expect(n0.body).toBeGreaterThanOrEqual(40)
      expect(n0.body).toBeLessThanOrEqual(46)
      expect(n0.head).toBeGreaterThan(90)
      // The mouse on the band „Ciało”: its hint.
      const bb = (await page.getByTestId('band-body').boundingBox())!
      await page.mouse.move(bb.x + bb.width / 2, bb.y + 4)
      await page.mouse.move(bb.x + bb.width / 2 + 3, bb.y + 5)
      await expect(page.getByTestId('band-tip')).toBeVisible({ timeout: 5_000 })
      await expect(page.getByTestId('band-tip')).toHaveAttribute('data-pool', 'body')
      test.info().annotations.push({ type: 'band-tip', description: (await page.getByTestId('band-tip').innerText()).replace(/\n/g, ' | ') })
      await shot(page, 'CI3-02-pasy-B-plus-po-checkinie')
      // The lanes G · E · B · C beside the axis (pref on): hover says „ciało”.
      await page.getByTestId('nav-settings').click()
      const lanesPref = page.getByTestId('pref-energy-lanes')
      await lanesPref.scrollIntoViewIfNeeded()
      await lanesPref.click()
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('energy-letters')).toHaveText(/G\s*E\s*B\s*C/, { timeout: 15_000 })
      const track = page.getByTestId('energy-track')
      const box = (await track.boundingBox())!
      await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height - 2, 120))
      await expect(page.getByTestId('energy-hover')).toContainText('ciało')
      test.info().annotations.push({ type: 'lanes-hover', description: String(await page.getByTestId('energy-hover').textContent()) })
      await shot(page, 'CI4-00-pasy-przy-osi-najechanie')
      // The bar: „⋯” → „Ocena puli ▸” → ciało – gorzej: body −10.
      const bar = await viewPage(app, 'bar')
      await bar.getByTestId('bar-group-more').click()
      const signals = await bar.locator('[data-testid^="bar-signal-"]').allTextContents()
      expect(signals).toEqual(['okulary', 'zatyczki', 'więcej bujania', 'drażnią pytania'])
      await bar.getByTestId('bar-group-assess').click()
      await expect(bar.getByTestId('bar-assess-body--10')).toBeVisible()
      const assess = await bar.locator('[data-testid^="bar-assess-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
      test.info().annotations.push({ type: 'assess', description: JSON.stringify(assess) })
      await shot(bar, 'CI4-01-ocena-puli')
      await bar.getByTestId('bar-assess-body--10').click()
      await expect.poll(async () => (await nowNums()).body, { timeout: 15_000 }).toBeLessThanOrEqual(n0.body - 9)
      const n1 = await nowNums()
      test.info().annotations.push({ type: 'now-after-assess', description: JSON.stringify(n1) })
      expect(n1.body).toBeGreaterThanOrEqual(n0.body - 11)
      // „Więcej bujania” does not move the body.
      await bar.getByTestId('bar-group-more').click()
      await bar.getByTestId('bar-signal-rocking').click()
      await page.waitForTimeout(3_000)
      const n2 = await nowNums()
      test.info().annotations.push({ type: 'now-after-rocking', description: JSON.stringify(n2) })
      expect(Math.abs(n2.body - n1.body)).toBeLessThanOrEqual(1)
      await shot(page, 'CI4-02-po-ocenie-i-bujaniu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('CI2 CI5 koszt czterema liczbami w „Dziś” i „Tygodniu”, okienko z ciałem, [+] ciała zmienia prognozę; koszty startowe ciała', async () => {
  const now = runDayAt(10 * 60)
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const dataDir = tmp('ci2')
  const at = Math.ceil((nowMin + 60) / 5) * 5
  const { today } = seedAwake(dataDir, [{ id: 'w1', categoryId: 'analiza', startMin: at, durationMin: 60, fixed: false, origin: 'user' }], { at: now })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const cost = page.getByTestId('block-w1-cost')
      await expect(cost).toBeVisible({ timeout: 30_000 })
      await cost.scrollIntoViewIfNeeded()
      const text = (await cost.textContent())!.trim()
      test.info().annotations.push({ type: 'today-cost', description: text })
      expect(text).toMatch(/^−?\d+ · −?\d+ · −?\d+ · −?\d+$/)
      expect(await cost.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      await shot(page, 'CI2-01-dzis-koszt')
      await cost.click()
      const pop = page.getByTestId('cost-pop')
      await expect(pop).toBeVisible()
      for (const p of POOLS) await expect(pop).toContainText(p)
      await expect(page.getByTestId('cost-pop-body-plus')).toBeVisible()
      const bodyBand = async () => (await page.getByTestId('band-body').innerText()).replace(/\n/g, ' ')
      const before = await bodyBand()
      for (let i = 0; i < 3; i++) {
        await page.getByTestId('cost-pop-body-plus').click()
        await expect(page.getByTestId('cost-pop-body-value')).toHaveValue(String(i + 1))
      }
      await expect.poll(bodyBand, { timeout: 10_000 }).not.toBe(before)
      const after = await bodyBand()
      const note = (await page.getByTestId('cost-pop-energy').textContent().catch(() => '')) ?? ''
      test.info().annotations.push({ type: 'forecast', description: `${before} => ${after} | ${note}` })
      await shot(page, 'CI2-02-okienko-cialo-plus')
      await expect(cost).toHaveText(/^\*?−?\d+ · −?\d+ · −?\d+ · 3$/, { timeout: 10_000 })
      await page.keyboard.press('Escape')
      // „Tydzień”: the same four numbers, tight.
      await page.getByTestId('nav-week').click()
      const weekCost = page.getByTestId(`week-block-${today}-w1-cost`)
      await expect(weekCost).toBeVisible({ timeout: 30_000 })
      const wt = (await weekCost.textContent())!.trim()
      test.info().annotations.push({ type: 'week-cost', description: wt })
      expect(wt).toMatch(/^\*?−?\d+·−?\d+·−?\d+·−?\d+$/)
      await weekCost.scrollIntoViewIfNeeded()
      await shot(page, 'CI2-03-tydzien-koszt')
      // CI5: the starting body costs – drzemka −3, prysznic −2, spacer 1, „Rutyny…” 1; a subcategory of yours – 0.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click()
      const field = (cat: string, pool: string) => page.locator(`[data-testid="category-row"][data-category="${cat}"]`).locator('label').filter({ hasText: new RegExp(`^${pool}`) }).locator('input').first()
      const rows = await page.locator('[data-testid="category-row"]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-category'), (e.querySelector('input[type="text"], input:not([type])') as HTMLInputElement | null)?.value ?? '']))
      test.info().annotations.push({ type: 'categories', description: JSON.stringify(rows) })
      const rutyny = rows.find(([, name]) => /^Rutyny/.test(name))
      expect(rutyny).toBeTruthy()
      // D697 p. 3: the built-in costs × the typical length of the block – „Rutyny…” 1/h × 3 h = 3.
      await expect(field(rutyny![0]!, 'ciało')).toHaveValue('3')
      const regen = page.locator('[data-testid="category-row"][data-category="regeneracja"]')
      await regen.getByTestId('category-more').click()
      const variantBody = async (name: string) => {
        const v = regen.locator('[data-testid="variant-row"]').filter({ has: page.locator(`input[value="${name}"]`) })
        await expect(v).toHaveCount(1)
        return v.locator('label').filter({ hasText: /^ciało/ }).locator('input').inputValue()
      }
      const vnames = await regen.locator('[data-testid="variant-row"] input[type="text"], [data-testid="variant-row"] input:not([type])').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))
      test.info().annotations.push({ type: 'variants', description: JSON.stringify(vnames) })
      const pick = (re: RegExp) => vnames.find((v) => re.test(v))!
      expect(await variantBody(pick(/drzemka/i))).toBe('-3')
      expect(await variantBody(pick(/prysznic/i))).toBe('-2')
      expect(await variantBody(pick(/spacer/i))).toBe('1')
      await shot(page, 'CI5-01-koszty-startowe-ciala')
      // A subcategory of yours: body 0.
      const inne = page.locator('[data-testid="group-row"][data-group="g-inne"]')
      const add = inne.getByTestId('subcategory-new')
      if (await add.count()) {
        await add.fill('Moja podkategoria')
        await inne.getByTestId('subcategory-add').click()
        const mine = page.locator('[data-testid="category-row"]').filter({ has: page.locator('input[value="Moja podkategoria"]') })
        await expect(mine).toHaveCount(1)
        await expect(mine.locator('label').filter({ hasText: /^ciało/ }).locator('input')).toHaveValue('0')
        await mine.scrollIntoViewIfNeeded()
        await shot(page, 'CI5-02-moja-podkategoria-cialo-0')
      } else test.info().annotations.push({ type: 'no-add', description: 'brak pola nowej podkategorii w „Inne”' })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
