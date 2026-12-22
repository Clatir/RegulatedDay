// Machine acceptance RD-pc21 – 1.39.0-A.1 … A.6 (D666–D685): „Skończyłem: <nazwa>”, the overrun line, „Zaparkuj” of the running block, „Odbył się wg planu”.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { placeLogical } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, logged, seedLog, shot, startEv, tmp } from './helpers'

const flex = (id: string, startMin: number, durationMin: number, name: string, o: { categoryId?: string; fixed?: boolean; bg?: boolean } = {}) => ({
  id,
  categoryId: o.categoryId ?? 'inne',
  startMin,
  durationMin,
  fixed: o.fixed === true,
  origin: 'user',
  name,
  ...(o.bg ? { bg: true } : {})
})
const barLine = (bar: Page, text: string) => bar.locator('[data-testid^="bar-line-"]', { hasText: text })
const text = async (p: Page, id: string) => ((await p.getByTestId(id).first().textContent().catch(() => null)) ?? '').trim()

for (const after of [false, true]) {
  test(`1.39.0-A.1 pasek: „Skończyłem: <nazwa>” ${after ? 'po' : 'przed'} planowanym końcem – zrobiony, następny nie startuje, „Skończono · Cofnij”`, async () => {
    const at = runDayAt()
    const dataDir = tmp('a1')
    const start = after ? hm(14, 20) : hm(14, 50)
    const { today } = seedAwake(dataDir, [flex('run', start, 30, 'Pisanie'), flex('nx', hm(15, 30), 30, 'Następny')], { at })
    seedLog(dataDir, today, [startEv('run', placeLogical(today, start), { durationMin: 30 })])
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await expect(page.getByTestId('block-run')).toBeVisible({ timeout: 30_000 })
        const bar = await viewPage(app, 'bar')
        await expect(bar.getByTestId('bar-finished')).toHaveText('Skończyłem: Pisanie', { timeout: 30_000 })
        test.info().annotations.push({ type: 'bar-before', description: ((await bar.getByTestId('bar-buttons').textContent()) ?? '') + ' | question: ' + (await text(bar, 'bar-question')) })
        await shot(bar, `1.39.0-A.1-${after ? 'b' : 'a'}-1-pasek`)
        await bar.getByTestId('bar-finished').click()
        await expect.poll(() => logged(dataDir, today).find((e) => e.k === 'block.end' && e.block === 'run')?.done ?? null, { timeout: 15_000 }).toBe(true)
        const line = barLine(bar, 'Skończono: Pisanie')
        await expect(line).toBeVisible({ timeout: 15_000 })
        await expect(line.getByRole('button', { name: 'Cofnij' })).toBeVisible()
        await shot(bar, `1.39.0-A.1-${after ? 'b' : 'a'}-2-skonczono`)
        await page.waitForTimeout(1500)
        expect(logged(dataDir, today).filter((e) => e.k === 'block.start' && e.block === 'nx')).toEqual([])
        expect(blocksOf(dataDir, today).find((b) => b.id === 'nx')!.startMin).toBe(hm(15, 30))
        await expect(page.getByTestId('block-run').getByTestId('block-finished')).toBeVisible()
        await line.getByRole('button', { name: 'Cofnij' }).click()
        await expect(bar.getByTestId('bar-finished')).toHaveText('Skończyłem: Pisanie', { timeout: 15_000 })
        await expect(page.getByTestId('block-run').getByTestId('block-finished')).toHaveCount(0)
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
}

test('1.39.0-A.2 wiersz paska: „Dalej: <nazwa>” i „Skończyłem: <nazwa>” – zawija się, nazwy całe (zrzut paska w Linuksie)', async () => {
  const at = runDayAt()
  const dataDir = tmp('a2')
  const { today } = seedAwake(dataDir, [flex('run', hm(14, 50), 30, 'Przegląd tygodnia i planowanie kolejnych dni'), flex('nx', hm(15, 20), 60, 'Przygotowanie raportu kwartalnego dla zespołu')], { at })
  seedLog(dataDir, today, [startEv('run', placeLogical(today, hm(14, 50)), { durationMin: 30 })])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-run')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-finished')).toBeVisible({ timeout: 30_000 })
      await page.waitForTimeout(800)
      const rows = await bar.getByTestId('bar-buttons').evaluate((el) =>
        [...el.querySelectorAll('button')].map((b) => {
          const r = b.getBoundingClientRect()
          return { id: b.getAttribute('data-testid'), text: b.textContent, top: Math.round(r.top), right: Math.round(r.right), clipped: b.scrollWidth > b.clientWidth + 1 }
        })
      )
      const width = await bar.evaluate(() => document.documentElement.clientWidth)
      test.info().annotations.push({ type: 'rows', description: `${width} ${JSON.stringify(rows)}` })
      for (const r of rows) expect(r.right).toBeLessThanOrEqual(width)
      await shot(bar, '1.39.0-A.2-1-pasek-dwie-nazwy')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

for (const over of [14, 30]) {
  test(`1.39.0-A.3 linia „<nazwa> trwa dłużej niż plan” – posiłek ${over} min po planowanym końcu`, async () => {
    const at = runDayAt()
    const dataDir = tmp('a3')
    const start = hm(15) - over - 30
    const { today } = seedAwake(dataDir, [flex('m', start, 30, 'Obiad', { categoryId: 'posilek' })], { at })
    seedLog(dataDir, today, [startEv('m', placeLogical(today, start), { durationMin: 30, categoryId: 'posilek' })])
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await expect(page.getByTestId('block-m')).toBeVisible({ timeout: 30_000 })
        const bar = await viewPage(app, 'bar')
        await expect(bar.getByTestId('bar-finished')).toHaveText('Skończyłem: Obiad', { timeout: 30_000 })
        await page.waitForTimeout(1500)
        const line = barLine(bar, 'Obiad trwa dłużej niż plan')
        const q = await text(bar, 'bar-question')
        test.info().annotations.push({ type: 'bar', description: `line=${await line.count()} question=${q} dot=${await bar.getByTestId('bar-dot').count()}` })
        if (over < 15) await expect(line).toHaveCount(0)
        else {
          await expect(line).toHaveCount(1)
          await expect(line.getByRole('button')).toHaveCount(0)
          expect(q).toBe('')
        }
        await shot(bar, `1.39.0-A.3-${over}min`)
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
}

test('1.39.0-A.3 przy „Dalej?” linii nie ma (praca przy komputerze po końcu)', async () => {
  const at = runDayAt()
  const dataDir = tmp('a3q')
  const { today } = seedAwake(dataDir, [flex('w', hm(13), 60, 'Pisanie')], { at })
  seedLog(dataDir, today, [startEv('w', placeLogical(today, hm(13)), { durationMin: 60 })])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-w')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-question')).toContainText('Dalej?', { timeout: 30_000 })
      await page.waitForTimeout(1000)
      await expect(barLine(bar, 'trwa dłużej niż plan')).toHaveCount(0)
      await shot(bar, '1.39.0-A.3-dalej-bez-linii')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.39.0-A.4 panel, menu kafelka i „⋯” paska (blok w tle): „Skończyłem: <nazwa>”; kończy się wskazany', async () => {
  const at = runDayAt()
  const dataDir = tmp('a4')
  const { today } = seedAwake(
    dataDir,
    [flex('run', hm(14, 40), 60, 'Pisanie'), flex('bg', hm(14, 30), 90, 'Pranie w pralce i suszenie bardzo długa nazwa', { bg: true }), flex('fut', hm(16), 30, 'Później')],
    { at }
  )
  seedLog(dataDir, today, [startEv('bg', placeLogical(today, hm(14, 30)), { durationMin: 90, bg: true }), startEv('run', placeLogical(today, hm(14, 40)), { durationMin: 60 })])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      const tile = page.getByTestId('block-run')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.scrollIntoViewIfNeeded()
      // Panel of the running block.
      await openBlock(tile)
      await expect(page.getByTestId('block-finish')).toHaveText('Skończyłem: Pisanie')
      await shot(page, '1.39.0-A.4-1-panel')
      await page.keyboard.press('Escape')
      // Menu of the running tile: first item.
      await tile.click({ button: 'right', position: { x: 20, y: 30 } })
      const menu = page.getByTestId('block-menu')
      await expect(menu).toBeVisible()
      const order = await menu.locator('[role="menuitem"]').evaluateAll((els) => els.slice(0, 4).map((e) => e.textContent ?? ''))
      test.info().annotations.push({ type: 'menu-first', description: order.join(' | ') })
      // D967: „Dodaj blok równolegle” stands first (under „Start”); „Skończyłem” heads the next group.
      expect(order[1]).toContain('Skończyłem: Pisanie')
      await shot(page, '1.39.0-A.4-2-menu')
      await page.keyboard.press('Escape')
      // A not-begun block: no item.
      const fut = page.getByTestId('block-fut')
      await fut.scrollIntoViewIfNeeded()
      await fut.click({ button: 'right', position: { x: 20, y: 10 } })
      await expect(menu).toBeVisible()
      const futFinish = await menu.getByTestId('block-menu-finish').count()
      const futAria = futFinish ? await menu.getByTestId('block-menu-finish').getAttribute('aria-disabled') : null
      test.info().annotations.push({ type: 'fut-finish', description: `${futFinish} ${futAria}` })
      expect(futFinish === 0 || futAria === 'true').toBe(true)
      await page.keyboard.press('Escape')
      // „⋯” of the bar at the background block.
      const bar = await viewPage(app, 'bar')
      await bar.getByTestId('bar-group-more').click()
      const bgFinish = bar.getByTestId('bar-bg-finish-bg')
      await expect(bgFinish).toBeVisible({ timeout: 15_000 })
      const more = (await bar.getByTestId('bar-more-actions').textContent()) ?? ''
      test.info().annotations.push({ type: 'more', description: more })
      expect(more).not.toContain('Zakończ teraz')
      await expect(bgFinish).toContainText('Skończyłem: Pranie')
      const fits = await bgFinish.evaluate((b) => ({ right: b.getBoundingClientRect().right, width: document.documentElement.clientWidth }))
      expect(fits.right).toBeLessThanOrEqual(fits.width)
      await shot(bar, '1.39.0-A.4-3-pasek-wiecej')
      await bgFinish.click()
      await expect.poll(() => logged(dataDir, today).find((e) => e.k === 'block.end' && e.block === 'bg')?.done ?? null, { timeout: 15_000 }).toBe(true)
      expect(logged(dataDir, today).some((e) => e.k === 'block.end' && e.block === 'run')).toBe(false)
      await expect(barLine(bar, 'Skończono: Pranie')).toBeVisible({ timeout: 15_000 })
      await shot(bar, '1.39.0-A.4-4-skonczono-tlo')
      // The panel's „Skończyłem” ends the running one.
      await openBlock(tile)
      await page.getByTestId('block-finish').click()
      await expect.poll(() => logged(dataDir, today).find((e) => e.k === 'block.end' && e.block === 'run')?.done ?? null, { timeout: 15_000 }).toBe(true)
      await expect(barLine(bar, 'Skończono: Pisanie')).toBeVisible({ timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.39.0-A.5 „Zaparkuj” biegnącego jednym kliknięciem; stały i sesja – odmowa', async () => {
  const at = runDayAt()
  const dataDir = tmp('a5')
  const { today } = seedAwake(dataDir, [flex('run', hm(14, 40), 60, 'Pisanie'), flex('fx', hm(14, 30), 60, 'Wizyta', { fixed: true, bg: true })], { at })
  seedLog(dataDir, today, [startEv('fx', placeLogical(today, hm(14, 30)), { durationMin: 60, fixed: true, bg: true }), startEv('run', placeLogical(today, hm(14, 40)), { durationMin: 60 })])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      const tile = page.getByTestId('block-run')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.scrollIntoViewIfNeeded()
      await openBlock(tile)
      await expect(page.getByTestId('block-park')).toBeVisible()
      await shot(page, '1.39.0-A.5-1-panel-zaparkuj')
      await page.getByTestId('block-park').click()
      await expect.poll(() => logged(dataDir, today).find((e) => e.k === 'block.end' && e.block === 'run') ?? null, { timeout: 15_000 }).toMatchObject({ done: false, rule: 'park' })
      expect(logged(dataDir, today).some((e) => e.k === 'block.pause' && e.block === 'run')).toBe(false)
      const bar = await viewPage(app, 'bar')
      const line = barLine(bar, 'Zaparkowano: Pisanie')
      await expect(line).toBeVisible({ timeout: 15_000 })
      await expect(line.getByRole('button', { name: 'Cofnij' })).toBeVisible()
      await shot(bar, '1.39.0-A.5-2-zaparkowano')
      // The fixed running one: the menu refuses with the reason; the panel has no „Zaparkuj”.
      const fx = page.getByTestId('block-fx')
      await fx.scrollIntoViewIfNeeded()
      await page.keyboard.press('Escape')
      await fx.click({ button: 'right', position: { x: 20, y: 30 } })
      const menu = page.getByTestId('block-menu')
      await expect(menu).toBeVisible()
      const park = menu.getByTestId('block-menu-park')
      const info = (await park.count()) ? `${await park.getAttribute('aria-disabled')} · ${await park.getAttribute('aria-description')}` : 'brak'
      test.info().annotations.push({ type: 'fixed-park', description: info })
      expect(info).toContain('true')
      expect(info).toContain('stały się nie parkuje – „Skończyłem” go kończy')
      await shot(page, '1.39.0-A.5-3-staly-odmowa')
      await page.keyboard.press('Escape')
      await openBlock(fx)
      await expect(page.getByTestId('block-park')).toHaveCount(0)
      // „Cofnij” of the park: running again.
      await line.getByRole('button', { name: 'Cofnij' }).click()
      await expect(bar.getByTestId('bar-finished')).toContainText('Pisanie', { timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

for (const energy of [true, false]) {
  test(`1.39.0-A.6 „Odbył się wg planu” – panel i dwa bloki z menu, „Cofnij”${energy ? '' : ' (moduł energii wyłączony)'}`, async () => {
    const at = runDayAt()
    const dataDir = tmp('a6')
    const { today } = seedAwake(dataDir, [flex('p1', hm(11), 30, 'Czytanie'), flex('p2', hm(12), 30, 'Notatki'), flex('p3', hm(13), 30, 'Telefon'), flex('fut', hm(16), 30, 'Później')], { at })
    if (!energy) {
      const rdFile = join(dataDir, 'rd.json')
      const rd = JSON.parse(readFileSync(rdFile, 'utf8')) as { general: { modules: Record<string, boolean> } }
      rd.general.modules = { ...rd.general.modules, energy: false }
      writeFileSync(rdFile, JSON.stringify(rd, null, 2))
    }
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
        const t1 = page.getByTestId('block-p1')
        await expect(t1).toBeVisible({ timeout: 30_000 })
        // Future block: no item in its panel.
        await page.getByTestId('block-fut').scrollIntoViewIfNeeded()
        await openBlock(page.getByTestId('block-fut'))
        await expect(page.getByTestId('block-happened')).toHaveCount(0)
        await page.keyboard.press('Escape')
        await t1.scrollIntoViewIfNeeded()
        await openBlock(t1)
        await expect(page.getByTestId('block-happened')).toHaveText('Odbył się wg planu')
        await shot(page, `1.39.0-A.6-${energy ? 'e' : 'n'}-1-panel`)
        await page.getByTestId('block-happened').click()
        await expect(page.getByRole('status').filter({ hasText: 'Potwierdzono wg planu: 1 blok' })).toHaveCount(1, { timeout: 15_000 })
        await expect.poll(() => logged(dataDir, today).some((e) => e.k === 'block.start' && e.block === 'p1'), { timeout: 15_000 }).toBe(true)
        await page.keyboard.press('Escape')
        // Two from the menu.
        const t2 = page.getByTestId('block-p2')
        const t3 = page.getByTestId('block-p3')
        await t2.scrollIntoViewIfNeeded()
        await t2.click({ position: { x: 10, y: 10 }, modifiers: ['Control'] })
        await t3.click({ position: { x: 10, y: 10 }, modifiers: ['Control'] })
        await t3.click({ button: 'right', position: { x: 10, y: 10 } })
        const menu = page.getByTestId('block-menu')
        await expect(menu).toBeVisible()
        await expect(menu.getByTestId('block-menu-happened')).toBeVisible()
        await shot(page, `1.39.0-A.6-${energy ? 'e' : 'n'}-2-menu`)
        await menu.getByTestId('block-menu-happened').click()
        const toast = page.getByRole('status').filter({ hasText: 'Potwierdzono wg planu: 2 bloki' })
        await expect(toast).toHaveCount(1, { timeout: 15_000 })
        await expect.poll(() => ['p2', 'p3'].every((id) => logged(dataDir, today).some((e) => e.k === 'block.start' && e.block === id)), { timeout: 15_000 }).toBe(true)
        // After: „Odwołaj” and „Zaparkuj” refuse on p2.
        await page.keyboard.press('Escape')
        await t2.click({ button: 'right', position: { x: 10, y: 10 } })
        await expect(menu).toBeVisible()
        const st = async (id: string) => ((await menu.getByTestId(id).count()) ? `${await menu.getByTestId(id).getAttribute('aria-disabled')} ${await menu.getByTestId(id).getAttribute('aria-description')}` : 'brak')
        const items = await menu.locator('[data-testid^="block-menu-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
        test.info().annotations.push({ type: 'after', description: `${items.join(',')} | park=${await st('block-menu-park')} | day=${await st('block-menu-day')} | cancel=${await st('block-menu-cancel')} | happened=${await st('block-menu-happened')}` })
        await shot(page, `1.39.0-A.6-${energy ? 'e' : 'n'}-3-po-potwierdzeniu-menu`)
        await page.keyboard.press('Escape')
        await toast.getByTestId('toast-action').click()
        await expect.poll(() => logged(dataDir, today).filter((e) => e.k === 'undo').length, { timeout: 15_000 }).toBeGreaterThan(0)
        await openBlock(t2)
        await expect(page.getByTestId('block-happened')).toBeVisible({ timeout: 15_000 })
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
}
