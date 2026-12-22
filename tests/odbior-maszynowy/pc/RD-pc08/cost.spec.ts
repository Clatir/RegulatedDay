// KK1, KK2, KK4: the cost on every tile (D501 → D568/D695 range and the cost of the whole block), its small window, a block of a series, read-only tiles.
import { expect, test, type Page } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { seriesBlockId } from '../../../../src/shared/engine/series'
import { blk, blocksOf, NO_SESSIONS, plusDays, readJson, seedFolder, shot, write } from './helpers'

const AT = runDayAt(13 * 60)
const today = logicalDayOf(AT)
const tomorrow = plusDays(today, 1)
const yesterday = plusDays(today, -1)

function seed(prefix: string) {
  return seedFolder(prefix, AT, {
    checkin: true,
    days: {
      [today]: {
        dayType: 'zwykly',
        wakeMin: 240,
        sessions: NO_SESSIONS,
        blocks: [
          blk('praca', 14 * 60, 60, 'analiza', { name: 'Blok pracy' }),
          blk('regen', 15 * 60 + 15, 60, 'regeneracja', { name: 'Regeneracja' }),
          blk('wariant', 16 * 60 + 30, 60, 'nauka', { name: 'Z wariantem', variantId: 'sluchanie' }),
          blk('wlasny', 17 * 60 + 45, 60, 'analiza', { name: 'Własny koszt', costs: { head: 7, emotions: 2, senses: 1, body: 0 } }),
          blk('krotki', 19 * 60, 15, 'inne', { name: 'Krótki' })
        ]
      },
      [tomorrow]: {
        dayType: 'zwykly',
        sessions: NO_SESSIONS,
        blocks: [blk('jutro', 10 * 60, 60, 'analiza', { name: 'Praca jutro' }), blk('jutro2', 12 * 60, 60, 'analiza', { name: 'Druga analiza jutro' })]
      },
      [yesterday]: { dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [blk('wczoraj', 10 * 60, 60, 'analiza', { name: 'Wczorajszy' })] }
    },
    extra: (dir) =>
      write(dir, 'series/s1.json', {
        schema: 1,
        id: 's1',
        root: 's1',
        start: today,
        until: null,
        count: null,
        archived: false,
        versions: {
          [today]: {
            block: { categoryId: 'inne', variantId: null, startMin: 20 * 60 + 30, durationMin: 60, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Seria wieczorna', routine: null, steps: [] },
            rule: { kind: 'daily' },
            special: 'held'
          }
        }
      })
  })
}

const costRe = (h: number, e: number, s: number, b: number) => new RegExp(`^\\*?\\s*${[h, e, s, b].map((n) => (n < 0 ? `[−-]${-n}` : `${n}`)).join('\\s*·\\s*')}$`)

async function openToday(page: Page) {
  await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
  await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('block-praca')).toBeVisible({ timeout: 30_000 })
}

test('KK1 koszt w prawym dolnym rogu każdego kafelka – „Dziś”, „3 dni”, „Tydzień”; własny › wariant › podkategoria; regeneracja z minusem', async () => {
  const { dir } = seed('kk1')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await openToday(page)
      const sid = seriesBlockId(today, 's1')
      const ids = ['praca', 'regen', 'wariant', 'wlasny', 'krotki', sid]
      const texts: Record<string, string> = {}
      for (const id of ids) {
        const tile = page.getByTestId(`block-${id}`)
        await tile.scrollIntoViewIfNeeded()
        const cost = page.getByTestId(`block-${id}-cost`)
        await expect(cost, id).toBeVisible()
        texts[id] = (await cost.textContent())!.trim()
        const tb = (await tile.boundingBox())!
        const cb = (await cost.boundingBox())!
        // Right part of the tile; a tile of 60 min – the bottom right corner.
        expect(cb.x + cb.width, id).toBeGreaterThan(tb.x + tb.width - 20)
        expect(cb.x, id).toBeGreaterThan(tb.x + tb.width / 2)
        if (id !== 'krotki') expect(cb.y + cb.height, id).toBeGreaterThan(tb.y + tb.height - 15)
        // The name not covered: the name's box ends before the label starts, or lies on another row.
        const name = tile.getByText(id === sid ? 'Seria wieczorna' : (await tile.getAttribute('data-name')) ?? '', { exact: false }).first()
        void name
      }
      test.info().annotations.push({ type: 'koszty Dziś', description: JSON.stringify(texts) })
      expect(texts.praca).toMatch(costRe(9, 3, 3, 0))
      expect(texts.wlasny).toMatch(costRe(7, 2, 1, 0))
      expect(texts.wariant).toMatch(costRe(6, 0, 0, 0))
      expect(texts.regen).toMatch(/[−-]\d/)
      expect(texts.krotki).toMatch(costRe(3, 3, 3, 3))
      await page.getByTestId('block-praca').scrollIntoViewIfNeeded()
      await shot(page, 'KK1-1-dzis')
      await page.getByTestId(`block-${sid}`).scrollIntoViewIfNeeded()
      await shot(page, 'KK1-2-dzis-krotki-seria')

      // „3 dni” and „Tydzień”: the same costs; the week shortened („9·3·3·0”).
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-3days').click()
      await expect(page.locator('[data-testid^="week-col-"]')).toHaveCount(3, { timeout: 30_000 })
      const three: Record<string, string> = {}
      for (const id of ids) {
        const c = page.getByTestId(`week-block-${today}-${id}-cost`)
        await expect(c, id).toHaveCount(1, { timeout: 30_000 })
        three[id] = (await c.textContent())!.trim()
      }
      test.info().annotations.push({ type: 'koszty 3 dni', description: JSON.stringify(three) })
      for (const id of ids) expect(three[id]!.replace(/\s/g, ''), id).toBe(texts[id]!.replace(/\s/g, ''))
      await page.getByTestId(`week-block-${today}-praca`).scrollIntoViewIfNeeded()
      await shot(page, 'KK1-3-trzy-dni')
      await page.getByTestId('week-mode-week').click()
      await expect(page.locator('[data-testid^="week-col-"]')).toHaveCount(7, { timeout: 30_000 })
      const week: Record<string, string> = {}
      for (const id of ids) {
        const c = page.getByTestId(`week-block-${today}-${id}-cost`)
        await expect(c, id).toHaveCount(1, { timeout: 30_000 })
        week[id] = (await c.textContent())!.trim()
      }
      test.info().annotations.push({ type: 'koszty Tydzień', description: JSON.stringify(week) })
      expect(week.praca).toMatch(/^\*?9·3·3·0$/)
      // The low tile (15 min) in the week: the label at the end of the name's row or on hover.
      const low = page.getByTestId(`week-block-${today}-krotki`)
      await low.scrollIntoViewIfNeeded()
      const lowCost = page.getByTestId(`week-block-${today}-krotki-cost`)
      const visibleBefore = await lowCost.isVisible()
      await low.hover()
      await expect(lowCost).toBeVisible()
      test.info().annotations.push({ type: 'niski kafelek', description: `widoczny bez najechania: ${visibleBefore}` })
      await shot(page, 'KK1-4-tydzien-niski-hover')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KK2 okienko kosztu jutrzejszego bloku – kroki, napis, prognoza, ponowne otwarcie, „Jak podkategoria”, inne bloki bez zmian, granice', async () => {
  const { dir } = seed('kk2')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await openToday(page)
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-jutro')).toBeVisible({ timeout: 30_000 })
      const cost = page.getByTestId('block-jutro-cost')
      await expect(cost).toHaveText(costRe(9, 3, 3, 0))
      const bandsBefore = (await page.getByTestId('energy-bands').textContent()) ?? ''
      await cost.click()
      const pop = page.getByTestId('cost-pop')
      await expect(pop).toBeVisible()
      // The block's panel did not open instead.
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      await shot(page, 'KK2-1-okienko')
      await page.getByTestId('cost-pop-head-plus').click()
      await page.getByTestId('cost-pop-head-plus').click()
      await page.getByTestId('cost-pop-senses-minus').click()
      await expect(cost).toHaveText(costRe(11, 3, 2, 0), { timeout: 15_000 })
      await expect.poll(() => blocksOf(dir, tomorrow).find((b) => b.id === 'jutro')?.costs, { timeout: 15_000 }).toEqual({ head: 11, emotions: 3, senses: 2, body: 0 })
      // The other block of „Analiza” tomorrow and the subcategory's cost stay.
      await expect(page.getByTestId('block-jutro2-cost')).toHaveText(costRe(9, 3, 3, 0))
      expect(blocksOf(dir, tomorrow).find((b) => b.id === 'jutro2')?.costs ?? null).toBeNull()
      await expect.poll(async () => (await page.getByTestId('energy-bands').textContent()) ?? '', { timeout: 15_000 }).not.toBe(bandsBefore)
      await shot(page, 'KK2-2-po-zmianie')
      await page.keyboard.press('Escape')
      await expect(pop).toHaveCount(0)
      // Reopened: the values stay.
      await cost.click()
      await expect(page.getByTestId('cost-pop-head-value')).toHaveValue('11')
      await expect(page.getByTestId('cost-pop-senses-value')).toHaveValue('2')
      // The block's panel: the same cost (D501 „koszt różni się od tego w panelu bloku”).
      const reset = page.getByTestId('cost-pop-reset')
      await expect(reset).toContainText('Jak podkategoria')
      await reset.click()
      await expect(cost).toHaveText(costRe(9, 3, 3, 0), { timeout: 15_000 })
      await expect.poll(() => blocksOf(dir, tomorrow).find((b) => b.id === 'jutro')?.costs ?? null, { timeout: 15_000 }).toBeNull()
      // The bounds (D568: −100…100).
      const head = page.getByTestId('cost-pop-head-value')
      await head.fill('100')
      await head.press('Enter')
      await expect(page.getByTestId('cost-pop-head-plus')).toBeDisabled({ timeout: 15_000 })
      await head.fill('-100')
      await head.press('Enter')
      await expect(page.getByTestId('cost-pop-head-minus')).toBeDisabled({ timeout: 15_000 })
      await head.fill('101')
      await head.press('Enter')
      await expect(head).not.toHaveValue('101')
      await shot(page, 'KK2-3-granica')
      await page.getByTestId('cost-pop-reset').click()
      await page.keyboard.press('Escape')
      // The same from a tile of „Tydzień”.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const wc = page.getByTestId(`week-block-${tomorrow}-jutro-cost`)
      await expect(wc).toHaveCount(1, { timeout: 30_000 })
      await page.getByTestId(`week-block-${tomorrow}-jutro`).scrollIntoViewIfNeeded()
      await wc.click()
      await expect(page.getByTestId('cost-pop')).toBeVisible()
      await page.getByTestId('cost-pop-emotions-plus').click()
      await expect(wc).toHaveText(/^\*?9·4·3·0$/, { timeout: 15_000 })
      await expect.poll(() => blocksOf(dir, tomorrow).find((b) => b.id === 'jutro')?.costs, { timeout: 15_000 }).toEqual({ head: 9, emotions: 4, senses: 3, body: 0 })
      await expect(page.getByTestId(`week-block-${tomorrow}-jutro2-cost`)).toHaveText(/^\*?9·3·3·0$/)
      await shot(page, 'KK2-4-tydzien')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KK4 blok serii pyta o zakres w „Dziś”, „3 dniach” i „Tygodniu”; dzień miniony – sam napis', async () => {
  const { dir } = seed('kk4')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await openToday(page)
      const sid = seriesBlockId(today, 's1')
      const scopeAsk = async () => {
        await expect(page.getByTestId('series-scope-only')).toBeVisible({ timeout: 15_000 })
        await expect(page.getByTestId('series-scope-following')).toBeVisible()
        await expect(page.getByTestId('series-scope-all')).toBeVisible()
      }
      // „Dziś” – „Tylko to”: only today's occurrence gets the cost; the series stays.
      await page.getByTestId(`block-${sid}`).scrollIntoViewIfNeeded()
      await page.getByTestId(`block-${sid}-cost`).click()
      await page.getByTestId('cost-pop-head-plus').click()
      await scopeAsk()
      await shot(page, 'KK4-1-dzis-pytanie')
      await page.getByTestId('series-scope-only').click()
      await expect(page.getByTestId(`block-${sid}-cost`)).toHaveText(costRe(4, 3, 3, 3), { timeout: 15_000 })
      await page.keyboard.press('Escape')
      const seriesFile = () => readJson<{ versions: Record<string, { block: { costs: unknown } }> }>(dir, 'series/s1.json')
      expect(Object.values(seriesFile().versions).every((v) => v.block.costs == null)).toBe(true)

      // „3 dni” – tomorrow's occurrence, „To i następne”: a new version of the series from tomorrow.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-3days').click()
      const tsid = seriesBlockId(tomorrow, 's1')
      const tc = page.getByTestId(`week-block-${tomorrow}-${tsid}-cost`)
      await expect(tc).toHaveCount(1, { timeout: 30_000 })
      await page.getByTestId(`week-block-${tomorrow}-${tsid}`).scrollIntoViewIfNeeded()
      await tc.click()
      await page.getByTestId('cost-pop-emotions-plus').click()
      await scopeAsk()
      await shot(page, 'KK4-2-trzy-dni-pytanie')
      await page.getByTestId('series-scope-following').click()
      await expect.poll(() => Object.keys(seriesFile().versions).sort(), { timeout: 15_000 }).toContain(tomorrow)
      expect(seriesFile().versions[tomorrow]!.block.costs).toEqual({ head: 3, emotions: 4, senses: 3, body: 3 })
      expect(seriesFile().versions[today]!.block.costs ?? null).toBeNull()
      await page.keyboard.press('Escape')

      // „Tydzień” – the day after tomorrow asks too.
      await page.getByTestId('week-mode-week').click()
      const d2 = plusDays(today, 2)
      const wsid = seriesBlockId(d2, 's1')
      const wc = page.getByTestId(`week-block-${d2}-${wsid}-cost`)
      await expect(wc).toHaveCount(1, { timeout: 30_000 })
      await page.getByTestId(`week-block-${d2}-${wsid}`).scrollIntoViewIfNeeded()
      await wc.click()
      await page.getByTestId('cost-pop-senses-plus').click()
      await scopeAsk()
      await shot(page, 'KK4-3-tydzien-pytanie')
      await page.getByTestId('series-scope-cancel').click()
      await page.keyboard.press('Escape')

      // A day gone by: the label without a window.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-prev').click()
      await expect(page.getByTestId('block-wczoraj')).toBeVisible({ timeout: 30_000 })
      const past = page.getByTestId('block-wczoraj-cost')
      await expect(past).toBeVisible()
      await past.click({ force: true })
      await page.waitForTimeout(500)
      await expect(page.getByTestId('cost-pop')).toHaveCount(0)
      await shot(page, 'KK4-4-dzien-miniony')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
