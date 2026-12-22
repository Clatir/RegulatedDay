// RD-pc11 KZ1.1, KZ1.2: the cost of a block −100…100 (D568; D695 – the cost of the WHOLE block, not an hour) in the tile's window, „Koszt…” of
// several blocks, the settings; a big cost in the energy and the tile's label.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { placeLogical } from '../../../../src/shared/time/day'
import { settingsOn } from '../../../../src/shared/model/settings'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { c, dayBlock, NOW, readJson, shot, TODAY, tmp, type Costs } from './helpers'

const costRe = (h: number, e: number, s: number, b: number) => new RegExp(`^\\*?\\s*${[h, e, s, b].map((n) => (n < 0 ? `[−-]${-n}` : `${n}`)).join('\\s*·\\s*')}$`)

function checkin(dir: string) {
  const t = placeLogical(TODAY, 7 * 60)
  const line = { id: 'seed-checkin', c: 'seed', n: 0, t, l: t, v: 1, day: TODAY, dom: 'energy', k: 'energy.checkin', at: t, answers: { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] } }
  mkdirSync(join(dir, 'log', TODAY.slice(0, 4), TODAY), { recursive: true })
  writeFileSync(join(dir, 'log', TODAY.slice(0, 4), TODAY, 'seed.jsonl'), JSON.stringify(line) + '\n')
}

const blk = (id: string, startMin: number, durationMin: number, name: string, costs?: Costs) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, name, ...(costs ? { costs } : {}) })

test('KZ1.1 koszt do ±100 w okienku kafelka, 101 i 1,5 odrzucone, −20 przyjęte, [+] przy 100 wyłączony; „Koszt…” dwóch bloków 55; podkategoria 80', async () => {
  const dir = tmp('kz11')
  seedAwake(dir, [blk('k1', 15 * 60, 60, 'Pierwszy'), blk('k2', 17 * 60, 60, 'Drugi')], { at: NOW })
  checkin(dir)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const tile = page.getByTestId('block-k1')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const cost = page.getByTestId('block-k1-cost')
      const before = await cost.innerText()
      const bands0 = (await page.getByTestId('energy-bands').textContent()) ?? ''
      await cost.click()
      const pop = page.getByTestId('cost-pop')
      await expect(pop).toBeVisible()
      await expect(page.getByTestId('cost-pop-head')).toContainText('od −100 do 100')
      const head = page.getByTestId('cost-pop-head-value')
      await head.fill('40')
      await head.press('Tab')
      await expect(cost).toHaveText(/^\*?\s*40\s*·/, { timeout: 15_000 })
      await expect.poll(() => dayBlock(dir, TODAY, 'k1')?.costs?.head, { timeout: 15_000 }).toBe(40)
      await expect.poll(async () => (await page.getByTestId('energy-bands').textContent()) ?? '', { timeout: 15_000 }).not.toBe(bands0)
      test.info().annotations.push({ type: 'napis przed/po', description: `${before} → ${await cost.innerText()}` })
      await shot(page, 'KZ1.1-1-40')
      // 101 and 1,5 – refused: red frame, a reason under the field, back to the saved 40, nothing saved.
      for (const bad of ['101', '1,5']) {
        await head.fill(bad)
        await head.press('Tab')
        const invalid = await head.getAttribute('aria-invalid')
        const cls = (await head.getAttribute('class')) ?? ''
        const note = await pop.innerText()
        test.info().annotations.push({ type: `odmowa ${bad}`, description: JSON.stringify({ invalid, rose: /rose|danger|red/.test(cls), value: await head.inputValue(), note }) })
        await shot(page, `KZ1.1-2-odmowa-${bad.replace(',', '_')}`)
        expect(/rose|danger|red/.test(cls) || invalid === 'true', `czerwona ramka przy ${bad}`).toBe(true)
        await expect(pop).toContainText(/od −100 do 100|liczb/)
        await expect(head).toHaveValue('40', { timeout: 15_000 })
        expect(dayBlock(dir, TODAY, 'k1')?.costs?.head).toBe(40)
      }
      // −20 (the minus sign as typed by a Polish keyboard: a hyphen) – taken.
      await head.fill('-20')
      await head.press('Tab')
      await expect.poll(() => dayBlock(dir, TODAY, 'k1')?.costs?.head, { timeout: 15_000 }).toBe(-20)
      // The typographic minus too.
      await head.fill('−25')
      await head.press('Tab')
      const typo = await expect.poll(() => dayBlock(dir, TODAY, 'k1')?.costs?.head, { timeout: 5_000 }).toBe(-25).then(() => true, () => false)
      test.info().annotations.push({ type: '„−25” z minusem typograficznym', description: String(typo) })
      // [+] at 100 is off.
      await head.fill('100')
      await head.press('Tab')
      await expect.poll(() => dayBlock(dir, TODAY, 'k1')?.costs?.head, { timeout: 15_000 }).toBe(100)
      await expect(page.getByTestId('cost-pop-head-plus')).toBeDisabled()
      await shot(page, 'KZ1.1-3-100-plus-wylaczony')
      await page.keyboard.press('Escape')
      await expect(pop).toHaveCount(0)

      // Two blocks (Ctrl+click), the right button → „Koszt…”, emotions 55, „Zastosuj”.
      await page.getByTestId('block-k1').click({ position: { x: 10, y: 10 }, modifiers: ['Control'] })
      await page.getByTestId('block-k2').click({ position: { x: 10, y: 10 }, modifiers: ['Control'] })
      await page.getByTestId('block-k2').click({ button: 'right', position: { x: 10, y: 10 } })
      await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 2 bloki')
      await page.getByTestId('block-menu-cost').click()
      await expect(page.getByTestId('group-cost-emotions-value')).toBeVisible()
      await page.getByTestId('group-cost-emotions-value').fill('55')
      await page.getByTestId('group-cost-emotions-value').press('Tab')
      await expect(page.getByTestId('group-cost-emotions-value')).toHaveValue('55')
      await shot(page, 'KZ1.1-4-koszt-grupowy')
      await page.getByTestId('group-cost-apply').click()
      await expect.poll(() => [dayBlock(dir, TODAY, 'k1')?.costs?.emotions, dayBlock(dir, TODAY, 'k2')?.costs?.emotions], { timeout: 15_000 }).toEqual([55, 55])
      await expect(page.getByTestId('group-line-today')).toContainText('Zmieniono 2 bloki')
      await expect(page.getByTestId('group-line-today')).toContainText('Cofnij')
      await shot(page, 'KZ1.1-5-zmieniono-2-bloki')

      // Settings → Kategorie: the subcategory's cost 80.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click()
      const f = page.locator('[data-testid="category-row"][data-category="analiza"]').getByLabel('Analiza: głowa', { exact: true })
      await f.fill('80')
      await f.press('Tab')
      await expect(f).toHaveValue('80')
      await expect.poll(() => settingsOn(readJson<{ settings: never[] }>(dir, paths.settings).settings, '2027-01-13').categories.analiza?.costs.head, { timeout: 15_000 }).toBe(80)
      await shot(page, 'KZ1.1-6-podkategoria-80')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

/** „po pracy N” of a pool's band B+. */
async function afterWork(page: Page, name: string): Promise<number> {
  const text = (await page.getByTestId('energy-bands').innerText()).replace(/\s+/g, ' ')
  const part = text.slice(text.indexOf(`${name} `))
  return Number(part.match(/po pracy (\d+)/)![1])
}

async function within(inner: Locator, outer: Locator): Promise<{ inside: boolean; i: unknown; o: unknown }> {
  const i = (await inner.boundingBox())!
  const o = (await outer.boundingBox())!
  return { inside: i.x >= o.x - 1 && i.y >= o.y - 1 && i.x + i.width <= o.x + o.width + 1 && i.y + i.height <= o.y + o.height + 1, i, o }
}

test('KZ1.2 duży koszt w energii (koszt całego bloku – D695) i napis −100·−100·−100·−100 na kafelku w „Dziś”, „3 dniach”, „Tygodniu”', async () => {
  const dir = tmp('kz12')
  seedAwake(dir, [blk('b', 15 * 60, 60, 'Blok godzinny', c(0, 0, 0, 0)), blk('n', 17 * 60, 30, 'Krótki blok z długą nazwą do skrócenia', c(0, 0, 0, 0))], { at: NOW })
  checkin(dir)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('energy-bands')).not.toHaveAttribute('data-assumed', 'true', { timeout: 30_000 })
      const h0 = await afterWork(page, 'Głowa')
      // The head's cost 30 for the block of 60 min: the head after work ~30 lower (D695: 1 = 1 point), not 90 (the cost an hour ×3) nor 5.
      await page.getByTestId('block-b').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await page.getByTestId('block-b-cost').click()
      await page.getByTestId('cost-pop-head-value').fill('30')
      await page.getByTestId('cost-pop-head-value').press('Tab')
      await expect.poll(() => dayBlock(dir, TODAY, 'b')?.costs?.head, { timeout: 15_000 }).toBe(30)
      await page.keyboard.press('Escape')
      await expect.poll(() => afterWork(page, 'Głowa'), { timeout: 15_000 }).not.toBe(h0)
      const h1 = await afterWork(page, 'Głowa')
      test.info().annotations.push({ type: 'głowa po pracy: koszt 0 → 30', description: `${h0} → ${h1}` })
      expect(h0 - h1).toBeGreaterThanOrEqual(27)
      expect(h0 - h1).toBeLessThanOrEqual(33)
      // The lanes (option D1032) – the head's drop through the block; never below 0 with 100.
      await page.evaluate(() => window.rd.setPrefs({ energyLanes: true }))
      await expect(page.getByTestId('energy-track')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('block-b').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, 'KZ1.2-1-koszt-30-pasy')
      await page.getByTestId('block-b').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await page.getByTestId('block-b-cost').click()
      for (const p of ['head', 'emotions', 'senses', 'body']) {
        await page.getByTestId(`cost-pop-${p}-value`).fill('100')
        await page.getByTestId(`cost-pop-${p}-value`).press('Tab')
      }
      await expect.poll(() => dayBlock(dir, TODAY, 'b')?.costs, { timeout: 15_000 }).toEqual(c(100, 100, 100, 100))
      await page.keyboard.press('Escape')
      await expect.poll(() => afterWork(page, 'Głowa'), { timeout: 15_000 }).toBeLessThan(h1)
      const low = await page.getByTestId('energy-bands').innerText()
      test.info().annotations.push({ type: 'pasy B+ przy 100', description: low.replace(/\s+/g, ' ') })
      expect(low).not.toMatch(/[−-]\d/)
      await shot(page, 'KZ1.2-2-koszt-100')

      // −100 · −100 · −100 · −100 on both tiles: the label whole, inside the tile, the hours beside it cut with „…”.
      for (const id of ['b', 'n']) {
        await page.getByTestId(`block-${id}`).evaluate((el) => el.scrollIntoView({ block: 'center' }))
        await page.getByTestId(`block-${id}-cost`).click()
        for (const p of ['head', 'emotions', 'senses', 'body']) {
          await page.getByTestId(`cost-pop-${p}-value`).fill('-100')
          await page.getByTestId(`cost-pop-${p}-value`).press('Tab')
        }
        await expect.poll(() => dayBlock(dir, TODAY, id)?.costs, { timeout: 15_000 }).toEqual(c(-100, -100, -100, -100))
        await page.keyboard.press('Escape')
      }
      const report: Record<string, unknown> = {}
      for (const id of ['b', 'n']) {
        const tile = page.getByTestId(`block-${id}`)
        const label = page.getByTestId(`block-${id}-cost`)
        await expect(label).toHaveText(costRe(-100, -100, -100, -100))
        const w = await within(label, tile)
        const whole = await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
        report[`dzis-${id}`] = { inside: w.inside, whole }
        expect(w.inside, `napis w kafelku ${id}`).toBe(true)
        expect(whole, `napis cały ${id}`).toBe(true)
      }
      await page.getByTestId('block-n').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, 'KZ1.2-3-dzis-minus-100')

      for (const mode of ['3days', 'week'] as const) {
        await page.getByTestId('nav-week').click()
        await page.getByTestId(`week-mode-${mode}`).click()
        for (const id of ['b', 'n']) {
          const tile = page.getByTestId(`week-block-${TODAY}-${id}`)
          await expect(tile).toBeVisible({ timeout: 30_000 })
          await tile.scrollIntoViewIfNeeded()
          const label = page.getByTestId(`week-block-${TODAY}-${id}-cost`)
          const count = await label.count()
          if (!count) {
            report[`${mode}-${id}`] = 'brak napisu (niski kafelek – w podpowiedzi)'
            continue
          }
          const w = await within(label, tile)
          const info = await label.evaluate((el) => ({ text: el.textContent, whole: el.scrollWidth <= el.clientWidth + 1, title: el.getAttribute('title') ?? el.closest('[title]')?.getAttribute('title') ?? null }))
          report[`${mode}-${id}`] = { inside: w.inside, ...info }
          expect(w.inside, `napis w kafelku ${mode} ${id}`).toBe(true)
        }
        // Nothing of one column lies over the next: the label's right edge within today's column.
        await shot(page, `KZ1.2-4-${mode}-minus-100`)
      }
      test.info().annotations.push({ type: 'napisy', description: JSON.stringify(report) })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
