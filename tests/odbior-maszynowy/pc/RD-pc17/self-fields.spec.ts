// RD-pc17: 1.64.0-SS.1 / SS.2 in their present form (D1083 – one switch „Zaczyna i kończy się sam” in place of two fields): Ustawienia → Kategorie
// („domyślnie · tak · nie”, kept after a restart), the block's panel in „Dziś” and „Szablony” („jak podkategoria · tak · nie”), the menu of a group,
// the small window of „Tydzień” without it. 1.64.0-SS.3: a fixed block with „nie” waits for „Zacznij”.
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt, TEST_MINUTE } from '../../../helpers/testClock'
import { addDays } from '../../../../src/shared/time/zone'
import { logOf, pause } from './helpers'

const S = 'test-results/odbior-maszynowy/RD-pc17'
const segText = (page: Page, testId: string) => page.getByTestId(testId).first().locator('button, [role="radio"]').allInnerTexts()
const pressedOf = (page: Page, testId: string) =>
  page.getByTestId(testId).first().locator('button[aria-pressed="true"], [role="radio"][aria-checked="true"], [aria-checked="true"], [data-state="on"]').allInnerTexts()

test('1.64.0-SS.1 SS.2 (D1083): Ustawienia → Kategorie „domyślnie · tak · nie” z zapisem po restarcie; panel bloku, Szablony, menu grupy, okienko „Tygodnia”', async () => {
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-ss-'))
  seedAwake(dataDir, [
    { id: 'a', categoryId: 'inne', startMin: 16 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Elastyczny' },
    { id: 'b', categoryId: 'inne', startMin: 17 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Drugi' }
  ], { at })
  const userData = join(mkdtempSync(join(tmpdir(), 'rd-pc17-ss-ud-')), 'userData')
  {
    const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at, userData })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
        await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })
        // SS.2 – the block's panel in „Dziś”: one field, „jak podkategoria · tak · nie”.
        await openBlock(page.getByTestId('block-a'))
        const field = page.getByTestId('block-auto-start-field')
        await expect(field).toBeVisible({ timeout: 15_000 })
        await expect(field).toContainText('Zaczyna i kończy się sam')
        expect(await segText(page, 'block-auto-start')).toEqual(['jak podkategoria', 'tak', 'nie'])
        await expect(page.getByText('Kończy się sam', { exact: true })).toHaveCount(0)
        console.log('SS.2 podpowiedź panelu:', await field.innerText())
        await field.scrollIntoViewIfNeeded()
        await page.getByTestId('block-editor').screenshot({ path: `${S}/1.64.0-SS.2-01-panel-dzis.png` })
        // Own value „tak” overrides the subcategory (written in the day's file).
        await page.getByTestId('block-auto-start').getByText('tak', { exact: true }).click()
        await expect.poll(() => {
          const f = readdirSync(join(dataDir, 'days', at ? new Date(at).getUTCFullYear().toString() : '')).map((n) => readFileSync(join(dataDir, 'days', new Date(at).getUTCFullYear().toString(), n), 'utf8')).join('')
          return /"autoStart":\s*true/.test(f)
        }, { timeout: 10_000 }).toBe(true)
        await page.keyboard.press('Escape')
        // SS.2 – the menu of a group: one entry with „Jak podkategoria · Tak · Nie”.
        const ta = page.getByTestId('block-a')
        await ta.click({ modifiers: ['Control'], position: { x: 10, y: 10 } })
        await page.getByTestId('block-b').click({ modifiers: ['Control'], position: { x: 10, y: 10 } })
        await page.getByTestId('block-b').click({ button: 'right', position: { x: 10, y: 10 } })
        await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 2 bloki')
        const item = page.getByRole('menuitem', { name: /^Zaczyna i kończy się sam/ })
        await expect(item).toHaveCount(1)
        await expect(page.getByRole('menuitem', { name: /^Kończy się sam/ })).toHaveCount(0)
        await item.click()
        const sub = await page.getByRole('menuitem').allInnerTexts()
        console.log('SS.2 menu grupy – pozycje:', sub.map((s) => s.replace(/\s+/g, ' ')).filter((s) => /podkategoria|^✓|^—|Tak|Nie/i.test(s)))
        await page.screenshot({ path: `${S}/1.64.0-SS.2-02-menu-grupy.png` })
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')

        // SS.2 – „Szablony”: the same field in a template block's panel.
        await page.getByTestId('nav-templates').click()
        await page.getByTestId('template-item').first().click()
        const tl = page.getByTestId('template-timeline')
        const tile = tl.locator('[data-testid^="block-"][data-tile-id]').first()
        if (await tile.count()) {
          await openBlock(tile)
          await expect(page.getByTestId('block-auto-start-field')).toBeVisible({ timeout: 15_000 })
          expect(await segText(page, 'block-auto-start')).toEqual(['jak podkategoria', 'tak', 'nie'])
          await page.getByTestId('block-auto-start-field').scrollIntoViewIfNeeded()
          await page.getByTestId('block-editor').screenshot({ path: `${S}/1.64.0-SS.2-03-panel-szablonu.png` })
          await page.keyboard.press('Escape')
        } else console.log('SS.2 szablon bez bloków')

        // SS.2 – „Tydzień”: the small window of a new block has no switch; „Więcej” opens the panel that has it.
        await page.getByTestId('nav-week').click()
        await page.getByTestId('week-mode-week').click().catch(() => undefined)
        await expect(page.locator('[data-week-col]').first()).toBeVisible({ timeout: 15_000 })
        const day = addDays((await page.locator('[data-week-col]').first().getAttribute('data-week-col'))!, 0)
        const cols = await page.locator('[data-week-col]').evaluateAll((els) => els.map((e) => e.getAttribute('data-week-col')))
        const target = cols[cols.length - 1]!
        const col = page.locator(`[data-week-col="${target}"]`)
        await col.scrollIntoViewIfNeeded()
        const cb = (await col.boundingBox())!
        const lo = Number(await col.getAttribute('data-lo'))
        const ppm = Number(await col.getAttribute('data-ppm'))
        let y = cb.y + (11 * 60 - lo) * ppm + 5
        const vp = page.viewportSize()!
        if (y < 250 || y > vp.height - 40) y = Math.min(vp.height - 80, Math.max(300, y))
        await page.mouse.click(cb.x + cb.width / 2, y)
        const small = page.getByTestId('week-new')
        await expect(small).toBeVisible({ timeout: 10_000 })
        await expect(small).not.toContainText('Zaczyna')
        await expect(small.getByTestId('block-auto-start')).toHaveCount(0)
        await page.screenshot({ path: `${S}/1.64.0-SS.2-04-okienko-tygodnia.png` })
        await page.getByTestId('week-new-more').click()
        await expect(page.getByTestId('block-auto-start-field')).toBeVisible({ timeout: 15_000 })
        console.log('SS.2 „Więcej” – pole w panelu jest; dzień', target, day)
        await page.keyboard.press('Escape')

        // SS.1 – Ustawienia → Kategorie: „domyślnie · tak · nie” per subcategory; „tak”.
        await page.getByTestId('nav-settings').click()
        const seg = page.getByTestId('category-auto-start')
        await expect(seg.first()).toBeVisible({ timeout: 15_000 })
        expect(await segText(page, 'category-auto-start')).toEqual(['domyślnie', 'tak', 'nie'])
        const row = page.getByTestId('field-auto-run').first()
        console.log('SS.1 pole podkategorii:', await row.innerText(), '| title:', await row.getAttribute('title'))
        await seg.first().getByText('tak', { exact: true }).click()
        await pause(1500)
        console.log('SS.1 zaznaczone po „tak”:', await pressedOf(page, 'category-auto-start'))
        await row.scrollIntoViewIfNeeded()
        await page.screenshot({ path: `${S}/1.64.0-SS.1-01-kategorie-tak.png` })
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
  // After a restart „tak” is still chosen; then „nie”, then „domyślnie”. The clock goes on (10 min later – never back before the first run's writes).
  {
    const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at + 10 * 60_000, userData })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('nav-settings').click()
        const seg = page.getByTestId('category-auto-start').first()
        await expect(seg).toBeVisible({ timeout: 15_000 })
        const pressed = await pressedOf(page, 'category-auto-start')
        console.log('SS.1 po restarcie zaznaczone:', pressed)
        expect(pressed).toEqual(['tak'])
        await page.getByTestId('field-auto-run').first().scrollIntoViewIfNeeded()
        await page.screenshot({ path: `${S}/1.64.0-SS.1-02-po-restarcie.png` })
        await seg.getByText('nie', { exact: true }).click()
        await expect.poll(() => pressedOf(page, 'category-auto-start'), { timeout: 10_000 }).toEqual(['nie'])
        await seg.getByText('domyślnie', { exact: true }).click()
        await expect.poll(() => pressedOf(page, 'category-auto-start'), { timeout: 10_000 }).toEqual(['domyślnie'])
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
})

test('1.64.0-SS.3: blok stały z „Zaczyna i kończy się sam: nie” w swojej godzinie – „Zacznij · Odwołaj” na pasku, sam się nie zaczyna', async () => {
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-ss3-'))
  const start = Math.floor((TEST_MINUTE + 2) / 5) * 5
  const { today } = seedAwake(dataDir, [{ id: 'f', categoryId: 'inne', startMin: start, durationMin: 30, fixed: true, origin: 'user', name: 'Stały', autoStart: false }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-f')).toBeVisible({ timeout: 30_000 })
      const main = page.getByTestId('bar-main')
      console.log('SS.3 pasek przed godziną:', (await main.innerText()).replace(/\s+/g, ' '))
      // Its hour comes (≤ 5 min of the app's clock); then 3 min more – no start by itself.
      await pause(5 * 60_000 + 30_000)
      const text = (await main.innerText()).replace(/\s+/g, ' ')
      console.log('SS.3 pasek po godzinie:', text, '| linie:', await main.locator('[data-testid^="bar-line-"]').allInnerTexts())
      await page.screenshot({ path: `${S}/1.64.0-SS.3-01-czeka-na-zacznij.png` })
      expect(logOf(dataDir, today).filter((e) => e.k === 'block.start' && e.block === 'f')).toHaveLength(0)
      const waitLine = main.locator('[data-testid^="bar-line-"]').filter({ hasText: 'Stały' })
      await expect(waitLine.getByRole('button', { name: 'Zacznij' })).toBeVisible()
      await expect(waitLine.getByRole('button', { name: 'Odwołaj' })).toBeVisible()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
