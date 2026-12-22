// ED1, ED2 (✎ in the block's panel, the window „Podkategoria X”), KS2, KS3 (a routine's cost), SNT1.8 (the month's bars).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { paths } from '../../../../src/shared/data/paths'
import { blk, NO_SESSIONS, plusDays, readJson, seedFolder, shot, write } from './helpers'

const AT = runDayAt(11 * 60)
const today = logicalDayOf(AT)
const costRe = (...n: number[]) => new RegExp('^\\*?' + n.map((x) => (x < 0 ? `[−-]${-x}` : `${x}`)).join('\\s*·\\s*') + '$')

function seed(prefix: string) {
  return seedFolder(prefix, AT, {
    checkin: true,
    days: {
      [today]: {
        dayType: 'zwykly',
        wakeMin: 240,
        sessions: NO_SESSIONS,
        blocks: [
          blk('b1', 13 * 60, 60, 'analiza', { name: 'Analiza dnia' }),
          blk('drz', 14 * 60 + 30, 60, 'regeneracja', { variantId: 'drzemka' }),
          blk('rut', 17 * 60 + 30, 60, 'rutyny', { routine: 'poranek', name: 'Rutyna poranna' })
        ]
      },
      [plusDays(today, -1)]: { dayType: 'zwykly', wakeMin: 240, sessions: NO_SESSIONS, blocks: [blk('wcz', 13 * 60, 60, 'regeneracja', { variantId: 'drzemka' })] },
      [plusDays(today, 1)]: { dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [] }
    },
    extra: (dir) => {
      write(dir, 'routines/poranek.json', { schema: 1, id: 'poranek', name: 'Poranek', archived: false, normal: [{ id: 'a', name: 'Prysznic', min: 10 }], worse: [], costs: { head: 4, emotions: 0, senses: 1, body: 0 } })
      write(dir, 'routines/wieczor.json', { schema: 1, id: 'wieczor', name: 'Wieczór', archived: false, normal: [{ id: 'm', name: 'Mycie', min: 5 }], worse: [{ id: 's', name: 'Szybko', min: 2 }] })
    }
  })
}

const settingsText = (dir: string) => {
  try {
    return readFileSync(join(dir, paths.settings), 'utf8')
  } catch {
    return ''
  }
}

test('ED1 + ED2 ✎ przy podkategorii, wariancie i rutynie w „Dziś”, brak na dniu minionym; okno „Podkategoria X” na środku, „Zmieni N bloków od dziś” ze składem, Esc i „Anuluj” nic nie zmieniają', async () => {
  const { dir } = seed('ed1')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-b1')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-drz').click({ position: { x: 10, y: 20 } })
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.getByTestId('edit-category')).toBeVisible()
      await expect(page.getByTestId('edit-variant')).toBeVisible()
      await shot(page, 'ED1-1-panel-wariant')
      await page.keyboard.press('Escape')
      await page.getByTestId('block-rut').scrollIntoViewIfNeeded()
      await page.getByTestId('block-rut').click({ position: { x: 10, y: 20 } })
      await expect(page.getByTestId('edit-routine')).toBeVisible()
      await expect(page.getByTestId('edit-category')).toBeVisible()
      await page.getByTestId('edit-routine').scrollIntoViewIfNeeded()
      await shot(page, 'ED1-2-panel-rutyna')
      await page.keyboard.press('Escape')
      // A day gone by: no ✎ by the subcategory or the variant.
      await page.getByTestId('day-prev').click()
      await expect(page.getByTestId('block-wcz')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-wcz').click({ position: { x: 10, y: 20 } })
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.getByTestId('edit-category')).toHaveCount(0)
      await expect(page.getByTestId('edit-variant')).toHaveCount(0)
      await shot(page, 'ED1-3-dzien-miniony')
      await page.keyboard.press('Escape')
      await page.getByTestId('day-next').click()

      // ED2: the window in the middle, filled.
      await expect(page.getByTestId('block-b1')).toBeVisible({ timeout: 30_000 })
      const cost = page.getByTestId('block-b1-cost')
      const before = (await cost.textContent())!.trim()
      const settingsBefore = settingsText(dir)
      await page.getByTestId('block-b1').click({ position: { x: 10, y: 20 } })
      await page.getByTestId('edit-category').click()
      const dialog = page.getByTestId('edit-category-window')
      await expect(dialog).toContainText('Podkategoria Analiza')
      await expect(page.getByTestId('new-cost-head')).toHaveValue('9')
      await expect(page.getByTestId('edit-scope')).toHaveText('Nic nie zmieniono.')
      const box = (await dialog.boundingBox())!
      expect(Math.abs(box.x + box.width / 2 - 700)).toBeLessThan(80)
      expect(Math.abs(box.y + box.height / 2 - 450)).toBeLessThan(200)
      await page.getByTestId('new-cost-head').fill('8')
      await page.getByTestId('new-cost-head').press('Tab')
      await expect(page.getByTestId('edit-scope')).toHaveText(/^Zmieni \d+ blok(i|ów)? od dziś$/)
      await expect(page.getByTestId('edit-scope-detail')).toBeVisible()
      test.info().annotations.push({ type: 'zakres', description: `${await page.getByTestId('edit-scope').textContent()} | ${await page.getByTestId('edit-scope-detail').textContent()}` })
      await shot(page, 'ED2-1-okno-zmieni')
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      // „Anuluj”.
      await page.getByTestId('edit-category').click()
      await page.getByTestId('new-cost-head').fill('8')
      await page.getByTestId('new-cost-head').press('Tab')
      await page.getByTestId('new-thing-cancel').click()
      await expect(dialog).toHaveCount(0)
      await page.waitForTimeout(500)
      expect(settingsText(dir)).toBe(settingsBefore)
      await expect(cost).toHaveText(before)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KS2 + KS3 koszt rutyny: „jak podkategoria”, [+]/[−] w zakresie, powrót, wartość i kroki po ponownym otwarciu; koszt rutyny w „Dziś”, „3 dniach”, „Tygodniu”, własny wygrywa, prognoza się zmienia', async () => {
  const { dir } = seed('ks2')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-rut-cost')).toHaveText(costRe(4, 0, 1, 0), { timeout: 30_000 })
      // KS2: a routine without its own cost.
      await page.getByTestId('nav-routines').click()
      await page.getByTestId('routine-item').filter({ hasText: 'Wieczór' }).click()
      await expect(page.getByTestId('routine-cost-from')).toHaveText('jak podkategoria')
      const base = (await page.getByTestId('routine-cost').textContent())!.trim()
      await shot(page, 'KS2-1-jak-podkategoria')
      await page.getByTestId('routine-cost').click()
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(page.getByTestId('routine-cost-from')).toHaveText('własny koszt rutyny', { timeout: 15_000 })
      await page.getByTestId('cost-pop-senses-minus').click()
      const head = page.getByTestId('cost-pop-head-value')
      await head.fill('100')
      await head.press('Enter')
      await expect(page.getByTestId('cost-pop-head-plus')).toBeDisabled({ timeout: 15_000 })
      await head.fill('101')
      await head.press('Enter')
      await expect(head).not.toHaveValue('101')
      await shot(page, 'KS2-2-wlasny-granica')
      await page.keyboard.press('Escape')
      await expect.poll(() => readJson<{ costs?: Record<string, number> }>(dir, 'routines/wieczor.json').costs?.head ?? null, { timeout: 15_000 }).toBe(100)
      // Reopened: the value stays, so do the steps.
      await page.getByTestId('routine-item').filter({ hasText: 'Poranek' }).click()
      await page.getByTestId('routine-item').filter({ hasText: 'Wieczór' }).click()
      await expect(page.getByTestId('routine-cost')).toHaveText(/^100\s*·/)
      await expect(page.getByTestId('routine-cost-from')).toHaveText('własny koszt rutyny')
      const r = readJson<{ normal: Array<{ name: string }>; worse: Array<{ name: string }> }>(dir, 'routines/wieczor.json')
      expect(r.normal.map((s) => s.name)).toEqual(['Mycie'])
      expect(r.worse.map((s) => s.name)).toEqual(['Szybko'])
      // Back to „jak podkategoria”.
      await page.getByTestId('routine-cost').click()
      await page.getByTestId('cost-pop-reset').click()
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('routine-cost-from')).toHaveText('jak podkategoria', { timeout: 15_000 })
      await expect(page.getByTestId('routine-cost')).toHaveText(base)
      await expect.poll(() => readJson<{ costs?: unknown }>(dir, 'routines/wieczor.json').costs ?? null, { timeout: 15_000 }).toBeNull()
      await shot(page, 'KS2-3-po-powrocie')

      // KS3: the routine's cost on the tiles of „3 dni” and „Tydzień”.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-3days').click()
      await expect(page.getByTestId(`week-block-${today}-rut-cost`)).toHaveText(costRe(4, 0, 1, 0), { timeout: 30_000 })
      await page.getByTestId(`week-block-${today}-rut`).scrollIntoViewIfNeeded()
      await shot(page, 'KS3-1-trzy-dni')
      await page.getByTestId('week-mode-week').click()
      await expect(page.getByTestId(`week-block-${today}-rut-cost`)).toHaveText(/^\*?4·0·1·0$/, { timeout: 30_000 })
      // The block's own cost wins; „Jak rutyna (…)” goes back.
      await page.getByTestId('nav-today').click()
      const tile = page.getByTestId('block-rut-cost')
      await tile.scrollIntoViewIfNeeded()
      await tile.click()
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(tile).toHaveText(costRe(5, 0, 1, 0), { timeout: 15_000 })
      await expect(page.getByTestId('cost-pop-reset')).toHaveText(/Jak rutyna \(4·0·1·0\)/)
      await page.getByTestId('cost-pop-reset').click()
      await expect(tile).toHaveText(costRe(4, 0, 1, 0), { timeout: 15_000 })
      await page.keyboard.press('Escape')
      // The routine's cost changes the forecast.
      const bands = async () => (await page.getByTestId('energy-bands').textContent()) ?? ''
      await expect(page.getByTestId('energy-bands')).toBeVisible({ timeout: 15_000 })
      const forecast = await bands()
      await page.getByTestId('nav-routines').click()
      await page.getByTestId('routine-item').filter({ hasText: 'Poranek' }).click()
      await page.getByTestId('routine-cost').click()
      await page.getByTestId('cost-pop-head-value').fill('60')
      await page.getByTestId('cost-pop-head-value').press('Enter')
      await page.keyboard.press('Escape')
      await expect.poll(() => readJson<{ costs?: Record<string, number> }>(dir, 'routines/poranek.json').costs?.head, { timeout: 15_000 }).toBe(60)
      await page.getByTestId('nav-today').click()
      await expect(tile).toHaveText(costRe(60, 0, 1, 0), { timeout: 15_000 })
      await expect.poll(bands, { timeout: 15_000 }).not.toBe(forecast)
      await tile.scrollIntoViewIfNeeded()
      await shot(page, 'KS3-2-dzis-po-zmianie-rutyny')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SNT1.8 miesiąc: stały pasek przed elastycznymi, elastyczne po godzinie z nazwą, najwyżej trzy paski i „+N”', async () => {
  const next = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 15)).toISOString().slice(0, 10)
  const { dir } = seedFolder('snt18', AT, {
    days: {
      [next]: {
        dayType: 'zwykly',
        sessions: NO_SESSIONS,
        blocks: [
          blk('f1', 9 * 60, 60, 'analiza', { fixed: true, name: 'Stały' }),
          blk('x2', 6 * 60, 30, 'nauka', { name: 'Elastyczny B' }),
          blk('x1', 5 * 60, 30, 'nauka', { name: 'Elastyczny A' }),
          blk('x3', 7 * 60, 30, 'nauka', { name: 'Elastyczny C' })
        ]
      }
    }
  })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-calendar').click()
      await page.getByTestId('month-next').click()
      await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
      const bars = page.getByTestId(`month-bar-${next}`)
      await expect(bars).toHaveCount(3, { timeout: 30_000 })
      const texts = await bars.allTextContents()
      const titles = await bars.evaluateAll((b) => b.map((x) => x.getAttribute('title')))
      test.info().annotations.push({ type: 'paski', description: JSON.stringify({ texts, titles }) })
      expect(texts[0]).toContain('Stały')
      expect(texts[1]).toContain('Elastyczny A')
      expect(texts[2]).toContain('Elastyczny B')
      await expect(page.getByTestId(`month-more-${next}`)).toHaveText(/^\+\d+/)
      await bars.nth(1).hover()
      await shot(page, 'SNT1.8-1-miesiac')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
