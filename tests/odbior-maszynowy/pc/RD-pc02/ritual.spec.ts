// RD-pc02: E6c.1–E6c.5 – the ritual's first day, the card after „Koniec pracy”, the close, „Jak minął dzień?”, the morning's unclosed days.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type ElectronApplication } from '@playwright/test'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { logicalDayOf, placeLogical } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { seed, shot } from './helpers'

const mainVisible = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day Test' && w.isVisible()))
const hideMain = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.hide())
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
const rdJson = (dir: string) => JSON.parse(readFileSync(join(dir, 'rd.json'), 'utf8')) as { ritualFrom?: string }

test('E6c.1: pierwszy dzień rytuału – dni sprzed niego nie czekają, dzień instalacji rano w „Niezamkniętych dniach”', async () => {
  const at = runDayAt(15 * 60)
  const today = logicalDayOf(at)
  // No ritualFrom yet (as after the update to 0.12.0); yesterday has a plan of its own.
  const dataDir = seed(at, { blocks: [{ id: 'w', categoryId: 'inne', startMin: 15 * 60, durationMin: 60, fixed: false }] })
  expect(rdJson(dataDir).ritualFrom ?? null).toBeNull()
  let userData = ''
  {
    const l = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    userData = l.userData
    try {
      await withMainLog(l.userData, async () => {
        await expect(l.page.getByTestId('block-w')).toBeVisible({ timeout: 30_000 })
        const t0 = Date.now()
        await expect.poll(() => rdJson(dataDir).ritualFrom ?? null, { timeout: 180_000, intervals: [2000] }).toBe(today)
        console.log('E6c.1 ritualFrom zapisany po', Math.round((Date.now() - t0) / 1000), 's')
        await expect(l.page.getByTestId('unclosed-days')).toHaveCount(0)
        await openBlock(l.page.getByTestId('block-w'))
        await l.page.getByTestId('block-timer-start').click()
        await expect(l.page.getByTestId('bar-block')).toContainText('Inne obowiązki')
        await l.page.evaluate(() => window.rd.widgetAction('endWork'))
        // The day of the installation has its ritual in the evening.
        await expect(l.page.getByTestId('ritual')).toBeVisible({ timeout: 15_000 })
        await shot(l.page, 'E6c.1-1-dzien-instalacji-rytual')
      })
    } finally {
      await l.app.close()
    }
  }
  // The next morning, 08:00: the day of the installation waits, the day before it does not.
  const next = addDays(today, 1)
  const l2 = await launch({ env: { RD_DATA_DIR: dataDir }, userData, now: placeLogical(next, 8 * 60) })
  try {
    await withMainLog(l2.userData, async () => {
      const card = l2.page.getByTestId('unclosed-days')
      await expect(card).toBeVisible({ timeout: 30_000 })
      await expect(l2.page.getByTestId(`unclosed-${today}`)).toBeVisible()
      await expect(l2.page.getByTestId(`unclosed-${addDays(today, -1)}`)).toHaveCount(0)
      console.log('E6c.1 karta rano:', (await card.innerText()).replace(/\n/g, ' | '))
      await shot(l2.page, 'E6c.1-2-rano-niezamkniete')
    })
  } finally {
    await l2.app.close()
  }
})

test('E6c.2 E6c.3 E6c.4: „Rytuał” w pasku bez kropki otwiera kartę; „Jak minął dzień?” zamyka dzień i zostaje po ponownym otwarciu', async () => {
  const at = runDayAt(15 * 60)
  const today = logicalDayOf(at)
  const dataDir = seed(at, {
    ritualFrom: today,
    blocks: [
      { id: 'w', categoryId: 'inne', startMin: 15 * 60, durationMin: 60, fixed: false },
      { id: 'obiad', categoryId: 'posilek', startMin: 14 * 60, durationMin: 30, fixed: false }
    ]
  })
  let userData = ''
  {
    const { app, page, userData: ud, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    userData = ud
    try {
      await withMainLog(ud, async () => {
        await expect(page.getByTestId('block-w')).toBeVisible({ timeout: 30_000 })
        const bar = await viewPage(app, 'bar')
        // Before the end of work: no „Rytuał”.
        await expect(bar.getByTestId('bar-ritual')).toHaveCount(0)
        await expect(page.getByTestId('ritual')).toHaveCount(0)
        // A request after the fact of 10 min that ended a minute ago – something of the day to rate (D907).
        const to = Math.floor(((await app.evaluate(() => Date.now())) - 60_000) / 60_000) * 60_000
        expect((await page.evaluate((span) => window.rd.timer({ a: 'requestAfter', request: 'pc02-rq', person: 'mama', from: span.from, to: span.to }), { from: to - 10 * 60_000, to })).ok).toBe(true)
        await openBlock(page.getByTestId('block-w'))
        await page.getByTestId('block-timer-start').click()
        await expect(page.getByTestId('bar-block')).toContainText('Inne obowiązki')
        await page.evaluate(() => window.rd.widgetAction('endWork'))
        await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 15_000 })
        // The bar: a quiet „Rytuał” without a dot.
        await expect(bar.getByTestId('bar-ritual')).toHaveCount(1, { timeout: 15_000 })
        await expect(bar.getByTestId('bar-dot')).toHaveCount(0)
        await shot(bar, 'E6c.2-1-pasek-rytual')
        // Its click opens the main window on the card.
        await hideMain(app)
        await expect.poll(() => mainVisible(app)).toBe(false)
        await pause(600)
        await bar.getByTestId('bar-ritual').click()
        await expect.poll(() => mainVisible(app), { timeout: 10_000 }).toBe(true)
        await expect(page.getByTestId('ritual')).toBeInViewport({ timeout: 10_000 })
        await shot(page, 'E6c.2-2-karta-zwinieta')
        console.log('E6c.2 karta:', (await page.getByTestId('ritual').innerText()).replace(/\n/g, ' | '))
        await page.getByTestId('ritual-unfold').click()
        await expect(page.getByTestId('ritual-row-workEnd')).toContainText('Koniec pracy o')
        await page.getByTestId('ritual').scrollIntoViewIfNeeded()
        await shot(page, 'E6c.2-3-karta-rozwinieta')
        console.log('E6c.2 karta rozwinięta:', (await page.getByTestId('ritual').innerText()).replace(/\n/g, ' | '))
        // A choice in a row is saved: the meal's „Był”.
        const meal = page.locator('[data-testid^="ritual-row-"]').filter({ hasText: 'Posiłek' }).first()
        if (await meal.count()) {
          await meal.getByRole('button', { name: /^Był/ }).click()
          await page.waitForTimeout(1500)
          console.log('E6c.2 wiersz po „Był”:', (await meal.innerText().catch(() => '(wiersz zniknął)')).replace(/\n/g, ' | '))
          await shot(page, 'E6c.2-4-po-wyborze')
        }
        // E6c.4: „ciężej” – pressed (aria-pressed), the day closes (D1063); E6c.3: „Rytuał” leaves the bar.
        const heavier = page.getByTestId('ritual-feel-day-heavier')
        const usual = page.getByTestId('ritual-feel-day-usual')
        const styleOf = (l: typeof heavier) => l.evaluate((e) => { const s = getComputedStyle(e); return `${s.backgroundColor}|${s.borderColor}|${s.color}` })
        const unpressedStyle = await styleOf(heavier)
        await heavier.click()
        await expect(heavier).toHaveAttribute('aria-pressed', 'true')
        await expect(page.getByTestId('ritual-left')).toContainText('dzień zamknięty o', { timeout: 10_000 })
        await expect(bar.getByTestId('bar-ritual')).toHaveCount(0, { timeout: 15_000 })
        await page.mouse.move(0, 0)
        const pressedStyle = await styleOf(heavier)
        await heavier.hover()
        const pressedHover = await styleOf(heavier)
        console.log('E6c.4 style: niewybrany', unpressedStyle, 'wybrany', pressedStyle, 'wybrany z kursorem', pressedHover, '„jak zwykle”', await styleOf(usual))
        expect(pressedStyle).not.toBe(unpressedStyle)
        expect(pressedHover).not.toBe(await styleOf(usual))
        await shot(page, 'E6c.4-1-ciezej-wybrane')
        // „jak zwykle” then – the last choice counts.
        await usual.click()
        await expect(usual).toHaveAttribute('aria-pressed', 'true')
        await expect(heavier).toHaveAttribute('aria-pressed', 'false')
        await shot(page, 'E6c.4-2-jak-zwykle-wybrane')
        await shot(bar, 'E6c.3-1-pasek-po-zamknieciu')
        const log = readFileSync(join(dataDir, 'log', today.slice(0, 4), today, `${(await page.evaluate(() => window.rd.dataView())).computer}.jsonl`), 'utf8')
        expect(log).toContain('"k":"ritual.close"')
        expect(log).toMatch(/"k":"day\.felt"[^\n]*"feel":"usual"/)
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
  // Opened again: the last choice stays.
  const l2 = await launch({ env: { RD_DATA_DIR: dataDir }, userData, now: at + 10 * 60_000 })
  try {
    await withMainLog(l2.userData, async () => {
      await expect(l2.page.getByTestId('ritual')).toBeVisible({ timeout: 30_000 })
      await expect(l2.page.getByTestId('ritual-feel-day-usual')).toHaveAttribute('aria-pressed', 'true')
      await expect(l2.page.getByTestId('ritual-feel-day-heavier')).toHaveAttribute('aria-pressed', 'false')
      await expect(l2.page.getByTestId('ritual-left')).toContainText('dzień zamknięty o')
      await l2.page.getByTestId('ritual').scrollIntoViewIfNeeded()
      await shot(l2.page, 'E6c.4-3-po-ponownym-otwarciu')
    })
  } finally {
    await l2.app.close()
  }
})

test('E6c.5: rano „Niezamknięte dni” – Popraw (rytuał tamtego dnia, po zamknięciu powrót), Jak zapisano, Pomiń', async () => {
  const at = runDayAt(8 * 60)
  const today = logicalDayOf(at)
  const [d1, d2, d3] = [addDays(today, -1), addDays(today, -2), addDays(today, -3)]
  const dataDir = seed(at, {
    ritualFrom: d3,
    blocks: [{ id: 'dzis', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false }],
    yesterdayBlocks: [{ id: 'y1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false }]
  })
  // Two more days with a plan of their own.
  const { mkdirSync, writeFileSync } = await import('node:fs')
  for (const d of [d2, d3]) {
    mkdirSync(join(dataDir, 'days', d.slice(0, 4)), { recursive: true })
    writeFileSync(join(dataDir, 'days', d.slice(0, 4), `${d}.json`), JSON.stringify({ schema: 1, date: d, blocks: [{ id: `b${d}`, categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false }] }))
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      const card = page.getByTestId('unclosed-days')
      await expect(card).toBeVisible({ timeout: 30_000 })
      for (const d of [d1, d2, d3]) await expect(page.getByTestId(`unclosed-${d}`)).toBeVisible()
      await expect(card).toContainText('Jak zapisano')
      await expect(card).toContainText('co się zmieni')
      console.log('E6c.5 karta:', (await card.innerText()).replace(/\n/g, ' | '))
      await shot(page, 'E6c.5-1-karta')
      // „Popraw” – the ritual of that day; „Zamknij dzień” – back to today's plan.
      await page.getByTestId(`unclosed-fix-${d1}`).click()
      await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 10_000 })
      console.log('E6c.5 rytuał po Popraw:', (await page.getByTestId('ritual').innerText()).replace(/\n/g, ' | ').slice(0, 400))
      await shot(page, 'E6c.5-2-popraw-rytual')
      await page.getByTestId('ritual-close').click()
      await expect(page.getByTestId(`unclosed-${d1}`)).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId('block-dzis')).toBeVisible({ timeout: 10_000 })
      await expect(card).toBeVisible()
      await shot(page, 'E6c.5-3-po-zamknieciu-powrot')
      // „Jak zapisano” closes d2.
      await page.getByTestId(`unclosed-aswritten-${d2}`).click()
      await expect(page.getByTestId(`unclosed-${d2}`)).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId(`unclosed-${d3}`)).toBeVisible()
      await shot(page, 'E6c.5-4-po-jak-zapisano')
      // „Pomiń” hides the card.
      await page.getByTestId('unclosed-skip').click()
      await expect(card).toHaveCount(0, { timeout: 10_000 })
      await shot(page, 'E6c.5-5-po-pomin')
      const comp = (await page.evaluate(() => window.rd.dataView())).computer
      for (const d of [d1, d2]) expect(readFileSync(join(dataDir, 'log', d.slice(0, 4), d, `${comp}.jsonl`), 'utf8')).toContain('"k":"ritual.close"')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
