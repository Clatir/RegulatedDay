/**
 * RD-pc16 – 1.63.1-RD.1, 1.63.1-RD.2 (a day without work: the ritual in the evening, the row „Dzień bez pracy · odpoczynek”) and 1.69.1-RJ.1
 * („Lżej · Jak zwykle · Ciężej” of the size of „Zamknij dzień”) in the built app. The app's clock is pinned (RD_TEST_NOW, ZT1).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { events, hm, ritualFrom, shot, tmp } from './helpers'

const shopping = { id: 'z1', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: hm(13), durationMin: 30, fixed: false, origin: 'user', name: 'Zakupy' }

async function barHasRitual(page: Page): Promise<boolean> {
  return (await page.getByTestId('bar-main').getByTestId('bar-ritual').count()) > 0
}

test('1.63.1-RD.1 / RD.2 dzień bez pracy: rano bez rytuału, po końcu ostatniego bloku karta i „Rytuał” w pasku; wiersz „Dzień bez pracy · odpoczynek” bez godziny; „Nie było” nie zabiera karty; blok w trakcie chowa kartę', async () => {
  test.setTimeout(600_000)
  const dataDir = tmp('rd1')
  const morning = runDayAt(hm(11))
  const { today } = seedAwake(dataDir, [shopping], { at: morning })
  ritualFrom(dataDir, today)
  // 11:00 – before the plan's last block (13:00–13:30): no card, no „Rytuał”.
  {
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: morning })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
        await expect(page.getByTestId('block-z1')).toBeVisible({ timeout: 60_000 })
        await page.waitForTimeout(2500)
        await expect(page.getByTestId('ritual')).toHaveCount(0)
        expect(await barHasRitual(page)).toBe(false)
        const bar = await viewPage(app, 'bar')
        await expect(bar.getByTestId('bar-ritual')).toHaveCount(0)
        await shot(page, '1.63.1-RD.1-1-rano-bez-rytualu')
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
  // 14:00 – after the last block's planned end, nothing runs: the card and „Rytuał”.
  {
    const evening = runDayAt(hm(14))
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: evening })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
        await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 60_000 })
        await expect.poll(() => barHasRitual(page), { timeout: 20_000 }).toBe(true)
        const bar = await viewPage(app, 'bar')
        await expect(bar.getByTestId('bar-ritual')).toBeVisible({ timeout: 20_000 })
        await page.getByTestId('ritual-unfold').click()
        const rest = page.getByTestId('ritual-row-rest')
        await expect(rest).toContainText('Dzień bez pracy · odpoczynek')
        await expect(rest).not.toContainText('Po końcu pracy')
        // No hour at the left; the last row of its group.
        expect((await rest.locator('span.num').first().textContent())?.trim()).toBe('')
        const isLast = await rest.evaluate((li) => li.nextElementSibling == null)
        expect(isLast).toBe(true)
        await rest.scrollIntoViewIfNeeded()
        await shot(page, '1.63.1-RD.2-1-wiersz-dzien-bez-pracy')
        // „Zaznacz odcinek” saves (RD.2).
        await rest.getByTestId('ritual-rest-mark').click()
        const save = rest.getByRole('button', { name: 'Zapisz' })
        await expect(save).toBeVisible()
        const from = rest.getByLabel('Od')
        const to = rest.getByLabel('Do')
        await from.fill('12:00')
        await to.fill('12:30')
        await shot(page, '1.63.1-RD.2-2-zaznacz-odcinek')
        await page.waitForTimeout(600)
        await save.click()
        await page.waitForTimeout(3000)
        await shot(page, '1.63.1-RD.2-3a-po-zapisz')
        const alerts = await page.getByRole('alert').allTextContents()
        const mainLog = readFileSync(join(userData, 'logs', 'main.log'), 'utf8').split('\n').filter((l) => /odrzuc|ritualAnswer|notRest/.test(l))
        console.log('RD.2 alerts:', JSON.stringify(alerts), 'log:', JSON.stringify(mainLog.slice(-5)))
        console.log('RD.2 events:', JSON.stringify(events(dataDir, today).filter((e) => JSON.stringify(e).includes('rest')).slice(-3)))
        await expect(page.getByTestId('ritual-row-rest')).toContainText('nie był odpoczynkiem: 12:00–12:30', { timeout: 15_000 })
        await shot(page, '1.63.1-RD.2-3-odcinek-zapisany')
        // „Nie było” of the unbegun block: the card stays (RD.1).
        const cancel = page.getByTestId('ritual-skipped-cancel-z1')
        await expect(cancel).toBeVisible()
        await cancel.click()
        await expect(cancel).toHaveCount(0, { timeout: 15_000 })
        await expect.poll(() => events(dataDir, today).filter((e) => e.k === 'block.cancel' && e.block === 'z1').length, { timeout: 15_000 }).toBe(1)
        await page.waitForTimeout(2000)
        await expect(page.getByTestId('ritual')).toBeVisible()
        expect(await barHasRitual(page)).toBe(true)
        await shot(page, '1.63.1-RD.1-2-po-nie-bylo-karta-zostaje')
        // A block that runs (not work – the day stays without work): the card goes while it runs and comes back after it.
        expect(await page.evaluate(() => window.rd.timer({ a: 'startNew', block: 'e2e-run', categoryId: 'sprawy', durationMin: 30 }))).toMatchObject({ ok: true })
        await expect(page.getByTestId('ritual')).toHaveCount(0, { timeout: 70_000 })
        await expect.poll(() => barHasRitual(page), { timeout: 20_000 }).toBe(false)
        await shot(page, '1.63.1-RD.1-3-w-trakcie-bloku-bez-karty')
        expect(await page.evaluate(() => window.rd.timer({ a: 'finish', block: 'e2e-run' }))).toMatchObject({ ok: true })
        await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 70_000 })
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
})

test('1.63.1-RD.1 dzień pracy bez zaczętej pracy: „Kończę pracę na dziś” (⋯ paska) pokazuje rytuał od razu', async () => {
  const at = runDayAt(hm(11))
  const dataDir = tmp('rd1b')
  const { today } = seedAwake(dataDir, [{ id: 'w1', categoryId: 'inne', startMin: hm(15), durationMin: 60, fixed: false, origin: 'user', name: 'Praca' }], { at })
  ritualFrom(dataDir, today)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('block-w1')).toBeVisible({ timeout: 60_000 })
      await page.waitForTimeout(2000)
      await expect(page.getByTestId('ritual')).toHaveCount(0)
      const bar = page.getByTestId('bar-main')
      await shot(page, '1.63.1-RD.1-4a-przed-koncze-prace')
      await bar.getByTestId('bar-group-more').click()
      await shot(page, '1.63.1-RD.1-4b-menu-paska')
      // T152/G1: „Kończę pracę na dziś” stands in „⋯” only once work stopped today – with no work begun it is not there; its action (the bar's IPC) is sent as the click would.
      const shown = await bar.getByTestId('bar-end-work').count()
      console.log('RD.1 bar-end-work w „⋯” bez zaczętej pracy:', shown)
      if (shown) await bar.getByTestId('bar-end-work').click()
      else await page.evaluate(() => window.rd.widgetAction('endWork'))
      await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 15_000 })
      await shot(page, '1.63.1-RD.1-4-konczne-prace-rytual-od-razu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.69.1-RJ.1 rytuał: „Lżej · Jak zwykle · Ciężej” wysokości „Zamknij dzień”, szerokie jak napis z cyfrą, w rzędzie od lewej; klawisz 1 wybiera; wąskie okno – w karcie; dzień zamknięty', async () => {
  const at = runDayAt(hm(17))
  const dataDir = tmp('rj1')
  const { today } = seedAwake(dataDir, [{ id: 'w1', categoryId: 'inne', startMin: hm(17), durationMin: 60, fixed: false, origin: 'user', name: 'Praca' }], { at })
  ritualFrom(dataDir, today)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1500, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('block-w1')).toBeVisible({ timeout: 60_000 })
      // Something to rate (as screens.spec): a request after the fact of 10 min that ended a minute ago; then the work begins and ends.
      const to = Math.floor(((await app.evaluate(() => Date.now())) - 60_000) / 60_000) * 60_000
      expect((await page.evaluate((span) => window.rd.timer({ a: 'requestAfter', request: 'e2e-rq', person: null, from: span.from, to: span.to }), { from: to - 10 * 60_000, to })).ok).toBe(true)
      await openBlock(page.getByTestId('block-w1'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('bar-block')).toContainText('Praca', { timeout: 15_000 })
      const bar = page.getByTestId('bar-main')
      await bar.getByTestId('bar-group-more').click()
      await bar.getByTestId('bar-end-work').click()
      await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 30_000 })
      let closeOpen: { x: number; y: number; width: number; height: number } | null = null
      const measure = async () => {
        // „Zamknij dzień” while the day is open; on the closed day it is gone – the height measured on the open day is kept.
        const close = (await page.getByTestId('ritual-close').count()) ? (await page.getByTestId('ritual-close').boundingBox())! : closeOpen!
        const card = (await page.getByTestId('ritual').boundingBox())!
        const b = async (k: string) => (await page.getByTestId(`ritual-feel-day-${k}`).boundingBox())!
        return { close, card, l: await b('lighter'), u: await b('usual'), h: await b('heavier') }
      }
      const m = await measure()
      closeOpen = m.close
      for (const box of [m.l, m.u, m.h]) expect(Math.abs(box.height - m.close.height)).toBeLessThanOrEqual(1)
      expect(m.l.width).toBeLessThan(160)
      expect(m.u.width).toBeLessThan(160)
      expect(m.h.width).toBeLessThan(160)
      // One row, left to right.
      expect(Math.abs(m.l.y - m.u.y)).toBeLessThanOrEqual(1)
      expect(Math.abs(m.u.y - m.h.y)).toBeLessThanOrEqual(1)
      expect(m.l.x).toBeLessThan(m.u.x)
      expect(m.u.x).toBeLessThan(m.h.x)
      expect(m.h.x + m.h.width).toBeLessThan(m.card.x + m.card.width - 40)
      await expect(page.getByTestId('ritual-feel-day-lighter')).toContainText('1')
      await expect(page.getByTestId('ritual-feel-day-usual')).toContainText('2')
      await expect(page.getByTestId('ritual-feel-day-heavier')).toContainText('3')
      // Font size like „Zamknij dzień”.
      const fs = async (id: string) => page.getByTestId(id).evaluate((el) => getComputedStyle(el).fontSize)
      expect(await fs('ritual-feel-day-usual')).toBe(await fs('ritual-close'))
      const tomorrowBox = (await page.getByTestId('ritual-tomorrow').boundingBox())!
      console.log('RJ.1 wysokości: Zamknij dzień', m.close.height, 'Otwórz jutro', tomorrowBox.height, 'Lżej/Jak zwykle/Ciężej', m.l.height, m.u.height, m.h.height, 'szerokości', m.l.width, m.u.width, m.h.width)
      await page.getByTestId('ritual-feel-day-usual').scrollIntoViewIfNeeded()
      await shot(page, '1.69.1-RJ.1-1-szerokie-okno')
      // The key 1 (focus in the card) picks „Lżej” – green (pressed).
      await page.getByTestId('ritual').focus()
      await page.keyboard.press('1')
      await expect(page.getByTestId('ritual-feel-day-lighter')).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 })
      await expect(page.getByTestId('ritual-left')).toContainText('dzień zamknięty', { timeout: 10_000 })
      // The closed day: the same buttons, of the same size.
      const c = await measure()
      for (const box of [c.l, c.u, c.h]) expect(Math.abs(box.height - c.close.height)).toBeLessThanOrEqual(1)
      await page.getByTestId('ritual-feel-day-usual').scrollIntoViewIfNeeded()
      await shot(page, '1.69.1-RJ.1-2-dzien-zamkniety')
      // Narrow window: inside the card.
      await page.setViewportSize({ width: 760, height: 900 }).catch(() => undefined)
      await page.waitForTimeout(800)
      const n = await measure()
      for (const box of [n.l, n.u, n.h]) {
        expect(box.x).toBeGreaterThanOrEqual(n.card.x - 1)
        expect(box.x + box.width).toBeLessThanOrEqual(n.card.x + n.card.width + 1)
      }
      await page.getByTestId('ritual-feel-day-usual').scrollIntoViewIfNeeded()
      await shot(page, '1.69.1-RJ.1-3-waskie-okno')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
