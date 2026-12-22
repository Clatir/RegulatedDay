// RD-pc25: UX14.1 (the table of contents and the groups of Ustawienia), UX14.2 („od razu”, one bar „od jutra”, „Zaplanowane zmiany”), UX14.3 (the search of fields
// in Ustawienia and Ctrl K: the field centred and outlined for about 2 s).
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot, tmp, wait } from './helpers'

/** The vertical centre of `testId` against the scrolled box of the page, as a fraction of the box' visible height. */
async function centreOf(page: Page, testId: string): Promise<{ frac: number; top: number; bottom: number }> {
  return page.evaluate((id) => {
    const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
    let box: HTMLElement | null = null
    for (let p = el.parentElement; p; p = p.parentElement) {
      const y = getComputedStyle(p).overflowY
      if ((y === 'auto' || y === 'scroll') && p.scrollHeight > p.clientHeight) {
        box = p
        break
      }
    }
    const r = el.getBoundingClientRect()
    const b = box ? box.getBoundingClientRect() : { top: 0, height: window.innerHeight }
    return { frac: (r.top + r.height / 2 - b.top) / b.height, top: r.top, bottom: r.bottom }
  }, testId)
}

test('UX14.1 spis Ustawień – każda sekcja jednym kliknięciem, sześć grup; w wąskim oknie spis nad sekcjami, nie zasłania', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux141')
  seedAwake(dir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      const toc = page.getByTestId('settings-toc')
      await expect(toc).toBeVisible()
      const groups = await toc.locator('[data-testid^="toc-group-"]').allInnerTexts()
      console.log('UX14.1 groups', JSON.stringify(groups))
      expect(groups.map((g) => g.trim())).toEqual(['Dzień i energia', 'Kategorie i kalendarze', 'Sprawy i szablony', 'Pasek i powiadomienia', 'Dane i kopie', 'O aplikacji'])
      await shot(page, 'UX14.1-01-spis')
      const items = await toc.locator('[data-testid^="toc-settings-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!))
      console.log('UX14.1 items', JSON.stringify(items))
      expect(items.length).toBeGreaterThan(8)
      const missed: string[] = []
      for (const t of items) {
        const id = t.replace(/^toc-/, '')
        await toc.getByTestId(t).click()
        await wait(250)
        if (!(await page.getByTestId(id).first().isVisible())) {
          missed.push(`${id}: niewidoczna`)
          continue
        }
        const inView = await page
          .getByTestId(id)
          .first()
          .evaluate((e) => {
            const r = e.getBoundingClientRect()
            return r.top < window.innerHeight && r.bottom > 0
          })
        if (!inView) missed.push(id)
      }
      console.log('UX14.1 missed', JSON.stringify(missed))
      expect(missed).toEqual([])
      // Narrow window: the table of contents over the sections.
      await page.setViewportSize({ width: 760, height: 900 }).catch(() => undefined)
      await page.getByTestId('nav-today').click()
      await page.getByTestId('nav-settings').click()
      await wait(500)
      const t = (await toc.boundingBox())!
      const first = (await page.getByTestId('settings-modules').boundingBox())!
      console.log('UX14.1 narrow', JSON.stringify({ toc: t, modules: first }))
      expect(t.y + t.height).toBeLessThanOrEqual(first.y + 1)
      await shot(page, 'UX14.1-02-waskie-okno')
      const toggle = page.getByTestId('settings-toc-toggle')
      if (await toggle.isVisible().catch(() => false)) {
        await toggle.click()
        await wait(300)
        await shot(page, 'UX14.1-03-waskie-okno-spis-rozwiniety')
        const t2 = (await toc.boundingBox())!
        const m2 = (await page.getByTestId('settings-modules').boundingBox())!
        expect(t2.y + t2.height).toBeLessThanOrEqual(m2.y + 1)
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX14.2 jeden pasek „od jutra” z datą nad sekcjami z datą (nie nad „Dane”); „od razu” przy „Moduły”, „Pasek pulpitu”, „Ten komputer”; „Zaplanowane zmiany” z polem, wartością i datą', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux142')
  seedAwake(dir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      await expect(page.getByTestId('settings-from')).toHaveCount(1)
      const from = await page.getByTestId('settings-from').innerText()
      console.log('UX14.2 from', JSON.stringify(from))
      expect(from).toMatch(/\d{2}\.\d{2}\.\d{4}|jutr/)
      for (const id of ['settings-modules', 'settings-bar', 'settings-machine']) await expect(page.getByTestId(id).getByTestId('now-tag')).toBeVisible()
      await expect(page.getByTestId('settings-energy').getByTestId('now-tag')).toHaveCount(0)
      // The bar's place: under „Moduły”, over the first dated section, never over „Dane”.
      const order = await page.evaluate(() => {
        const y = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect().top ?? null
        return { modules: y('settings-modules'), from: y('settings-from'), daytypes: y('settings-daytypes'), data: y('settings-data') }
      })
      console.log('UX14.2 order', JSON.stringify(order))
      expect(order.from!).toBeGreaterThan(order.modules!)
      expect(order.from!).toBeLessThan(order.daytypes!)
      expect(order.data!).toBeGreaterThan(order.from!)
      // The ordinary day's budget changed (from tomorrow): the planned change with its field, value and date.
      await page.getByTestId('toc-settings-daytypes').click()
      const budget = page.getByTestId('setting-zwykly-budgetMin')
      await budget.fill('7h')
      await budget.press('Enter')
      await expect(budget).toHaveValue('7 h')
      const planned = page.getByTestId('settings-planned')
      await expect(planned).toBeVisible({ timeout: 15_000 })
      const text = await planned.innerText()
      console.log('UX14.2 planned', JSON.stringify(text))
      expect(text).toMatch(/budżet/i)
      expect(text).toMatch(/7 h/)
      expect(text).toMatch(/\d{2}\.\d{2}/)
      await planned.scrollIntoViewIfNeeded()
      await shot(page, 'UX14.2-01-zaplanowane')
      // A module switched: at once, no planned entry.
      await page.getByTestId('toc-settings-modules').click()
      const sw = page.getByTestId('settings-modules').getByRole('switch').first()
      const was = await sw.getAttribute('aria-checked')
      await sw.click()
      await expect(sw).not.toHaveAttribute('aria-checked', was!)
      const after = await planned.innerText()
      expect(after.split('\n').filter((l) => l.trim()).length).toBe(text.split('\n').filter((l) => l.trim()).length)
      await page.getByTestId('settings-modules').scrollIntoViewIfNeeded()
      await shot(page, 'UX14.2-02-moduly-od-razu')
      await sw.click()
      // At „Dane”: the sticky bar „od jutra” no longer stands over it.
      await page.getByTestId('toc-settings-data').click()
      await wait(400)
      const over = await page.evaluate(() => {
        const f = document.querySelector('[data-testid="settings-from"]')!.getBoundingClientRect()
        const d = document.querySelector('[data-testid="settings-data"]')!.getBoundingClientRect()
        return { fromBottom: f.bottom, dataTop: d.top, overlap: f.bottom > d.top && f.top < d.bottom }
      })
      console.log('UX14.2 at Dane', JSON.stringify(over))
      expect(over.overlap).toBe(false)
      await shot(page, 'UX14.2-03-dane-bez-paska')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX14.3 „rezerwa” w „Szukaj w ustawieniach” i w Ctrl K – „Rezerwa energii” na środku, obwiedziona ok. 2 s', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux143')
  seedAwake(dir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('settings-search').fill('rezerwa')
      const hit = page.getByTestId('settings-search-hit-field-reserve')
      await expect(hit).toContainText('Rezerwa energii')
      await hit.click()
      const field = page.getByTestId('field-reserve')
      await expect(field).toHaveAttribute('data-found', '')
      await wait(500)
      const c = await centreOf(page, 'field-reserve')
      console.log('UX14.3 centre (search)', JSON.stringify(c))
      expect(c.frac).toBeGreaterThan(0.3)
      expect(c.frac).toBeLessThan(0.7)
      await shot(page, 'UX14.3-01-obwodka')
      const t0 = Date.now()
      await expect(field).not.toHaveAttribute('data-found', '', { timeout: 6000 })
      const gone = Date.now() - t0 + 500
      console.log('UX14.3 outline gone after ~ms', gone)
      expect(gone).toBeGreaterThan(1200)
      expect(gone).toBeLessThan(4000)
      await shot(page, 'UX14.3-02-bez-obwodki')
      // Ctrl K from another page.
      await page.getByTestId('nav-today').click()
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('rezerwa')
      await expect(page.locator('[data-testid="search-hit"][data-kind="setting"]').first()).toContainText('Rezerwa energii')
      await page.locator('[data-testid="search-hit"][data-kind="setting"]').first().click()
      await expect(page.getByTestId('page-settings')).toBeVisible()
      await expect(field).toHaveAttribute('data-found', '')
      await wait(500)
      const c2 = await centreOf(page, 'field-reserve')
      console.log('UX14.3 centre (Ctrl K)', JSON.stringify(c2))
      expect(c2.frac).toBeGreaterThan(0.3)
      expect(c2.frac).toBeLessThan(0.7)
      await shot(page, 'UX14.3-03-ctrl-k')
      await expect(field).not.toHaveAttribute('data-found', '', { timeout: 6000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
