// RD-pc17: 1.64.0-ZP.3 (04:00 – to tomorrow's list; „Odwołać?” after the third move), ZP.5 (the ritual's parked rows), ZP.6 („Tydzień”: „Zaparkowane: N”
// and the drag onto a day), 1.66.0-RD.3 („Wszystkie jutro (N)”). Two launches on one data folder: yesterday evening, then today after 04:00.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { paths } from '../../../../src/shared/data/paths'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { leaderSettled, logOf, pause, readJson, setRitualFrom } from './helpers'

const S = 'test-results/odbior-maszynowy/RD-pc17'

async function menuPark(page: Page, tile: Locator): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await tile.scrollIntoViewIfNeeded()
    const box = (await tile.boundingBox())!
    await tile.click({ button: 'right', position: { x: 10, y: Math.round(box.height / 2) } })
    const item = page.getByRole('menuitem', { name: /^Zaparkuj/ }).first()
    if (await item.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await expect(item).toBeVisible({ timeout: 5_000 })
      return void (await item.click())
    }
    await page.screenshot({ path: `${S}/debug-menu-${i}.png` })
    await page.keyboard.press('Escape')
    await pause(500)
  }
  throw new Error('menu bez „Zaparkuj”')
}

const fileBlocks = (dir: string, day: string): Array<Record<string, any>> => {
  try {
    return readJson(join(dir, paths.day(day))).blocks ?? []
  } catch {
    return []
  }
}

test('1.64.0-ZP.3 ZP.5 ZP.6 1.66.0-RD.3: wieczorem zaparkowane, rytuał, po 04:00 lista dziś, „Odwołać?” po trzecim przeniesieniu, „Tydzień”', async () => {
  test.setTimeout(30 * 60_000)
  const today = logicalDayOf(Date.now())
  const yesterday = addDays(today, -1)
  const evening = runDayAt(21 * 60, Date.now() - 24 * 3600_000)
  expect(logicalDayOf(evening)).toBe(yesterday)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-pdays-'))
  const mk = (id: string, min: number, name: string, moves = 0) => ({ id, categoryId: 'inne', startMin: min, durationMin: 30, fixed: false, origin: 'user', name, ...(moves ? { moves } : {}) })
  seedAwake(dataDir, [mk('y1', 22 * 60, 'Czytanie', 1), mk('y2', 22 * 60 + 30, 'Porządki', 2), mk('y3', 23 * 60, 'Telefon'), mk('y4', 23 * 60 + 30, 'Lista zakupów'), mk('past', 17 * 60, 'Minione')], { at: evening })
  setRitualFrom(dataDir, yesterday)
  seedPlainDay(dataDir, today, 6 * 60)
  const userData = join(mkdtempSync(join(tmpdir(), 'rd-pc17-pdays-ud-')), 'userData')

  // Phase 1 – yesterday 21:00: park four blocks, the ritual's rows.
  {
    const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: evening, userData })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
        await expect(page.getByTestId('block-y1')).toBeVisible({ timeout: 30_000 })
        // A computer on all evening has its day made by the leader („day.create”, ≥ 3 min after the start) – the 04:00 move reads only a made day.
        await expect.poll(() => logOf(dataDir, yesterday).some((e) => e.k === 'day.create'), { timeout: 11 * 60_000, intervals: [5_000] }).toBe(true)
        for (const id of ['y1', 'y2', 'y3', 'y4']) {
          await menuPark(page, page.getByTestId(`block-${id}`))
          await expect(page.getByTestId(`parked-${id}`)).toBeVisible({ timeout: 15_000 })
        }
        const listed = await page.getByTestId('parked-list').locator('[role="listitem"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.replace(/\s+/g, ' ')))
        console.log('wieczór – lista:', listed)
        // ZP.3: „Odwołać?” only after the third move – y2 has 2 moves now: none yet.
        await expect(page.getByTestId('parked-ask-y2')).toHaveCount(0)
        // ZP.5 / RD.3: the ritual's rows of the parked blocks (unfolded).
        const card = page.getByTestId('ritual')
        await expect(card).toBeVisible({ timeout: 15_000 })
        await card.getByTestId('ritual-unfold').click()
        const group = card.getByTestId('ritual-group-parked')
        await expect(group).toBeVisible()
        const rows = await group.locator('[data-ritual-row]').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.replace(/\s+/g, ' ')))
        console.log('rytuał – wiersze zaparkowanych:', rows)
        for (const id of ['y1', 'y2', 'y3', 'y4']) {
          await expect(card.getByTestId(`ritual-parked-tomorrow-${id}`)).toHaveText('Jutro')
          await expect(card.getByTestId(`ritual-parked-other-${id}`)).toHaveText('Inny dzień')
          await expect(card.getByTestId(`ritual-parked-drop-${id}`)).toHaveText('Nie będzie')
        }
        expect(rows.some((r) => /^\d\d:\d\d Czytanie zaparkowany · reszta 30 min · przeniesiony 1×/.test(r))).toBe(true)
        // RD.3: the group's button for the rows with ✓ – „Wszystkie jutro (4)”.
        await expect(card.getByTestId('ritual-group-all-parked')).toHaveText('Wszystkie jutro (4)')
        await card.screenshot({ path: `${S}/1.66.0-RD.3-02-wszystkie-jutro.png` })
        await card.screenshot({ path: `${S}/1.64.0-ZP.5-01-wiersze.png` })
        // ZP.5: „Jutro” for y1 (stays on the list for tomorrow), „Inny dzień” for y4 asks the day, „Nie będzie” for y3 cancels.
        await card.getByTestId('ritual-parked-tomorrow-y1').click()
        await expect(card.getByTestId('ritual-parked-tomorrow-y1')).toHaveCount(0, { timeout: 15_000 })
        await expect(card.getByTestId('ritual-group-all-parked')).toHaveText('Wszystkie jutro (3)')
        await pause(600)
        await card.getByTestId('ritual-parked-other-y4').click()
        const dialog = page.getByTestId('move-dialog')
        await expect(dialog).toBeVisible()
        await dialog.screenshot({ path: `${S}/1.64.0-ZP.5-02-inny-dzien.png` })
        await page.keyboard.press('Escape')
        await expect(dialog).toHaveCount(0)
        await pause(600)
        await card.getByTestId('ritual-parked-drop-y3').click()
        await expect(page.getByTestId('parked-y3')).toHaveCount(0, { timeout: 15_000 })
        await expect(page.getByTestId('parked-y1')).toBeVisible()
        await card.screenshot({ path: `${S}/1.64.0-ZP.5-03-po-odpowiedziach.png` })
        console.log('wieczór – zdarzenia:', logOf(dataDir, yesterday).filter((e) => /park|cancel|ritual/.test(e.k)).map((e) => `${e.k}:${e.block ?? ''}`))
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }

  // Phase 2 – today 13:00 (after 04:00): the list of today, „Odwołać?”, yesterday's ritual, „Tydzień”.
  const noon = runDayAt(13 * 60)
  {
    const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: noon, userData })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        // The 04:00 carry is the leader's task: the computer settles first (≥ 3 min after the start).
        await leaderSettled(dataDir)
        await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'block.park').length, { timeout: 11 * 60_000, intervals: [5_000] }).toBeGreaterThan(0)
        await expect(page.getByTestId('parked-list')).toBeVisible({ timeout: 90_000 })
        const listed = await page.getByTestId('parked-list').locator('[role="listitem"]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-testid')}: ${(e as HTMLElement).innerText.replace(/\s+/g, ' ')}`))
        console.log('dziś po 04:00 – lista:', listed)
        await page.getByTestId('parked-list').scrollIntoViewIfNeeded()
        await page.screenshot({ path: `${S}/1.64.0-ZP.3-01-lista-po-0400.png` })
        // y1 (1 move + 04:00 = 2): no „Odwołać?”; y2 (2 + 04:00 = 3): „Odwołać?”; y3 cancelled – gone; y4 – carried too.
        const item = (id: string) => page.getByTestId('parked-list').locator('[role="listitem"]').filter({ hasText: id === 'y1' ? 'Czytanie' : id === 'y2' ? 'Porządki' : id === 'y3' ? 'Telefon' : 'Lista zakupów' })
        await expect(item('y1')).toHaveCount(1)
        await expect(item('y2')).toHaveCount(1)
        await expect(item('y3')).toHaveCount(0)
        await expect(item('y4')).toHaveCount(1)
        await expect(item('y1')).toContainText('przeniesiony 2×')
        await expect(item('y1')).not.toContainText('Odwołać?')
        await expect(item('y2')).toContainText('przeniesiony 3×')
        await expect(item('y2')).toContainText('Odwołać?')
        // „Odwołać?” does not block: „Zacznij”, „Przenieś na…”, „Odwołaj” still there.
        await expect(item('y2').getByRole('button', { name: 'Zacznij' })).toBeEnabled()

        // ZP.6: „Tydzień” – „Zaparkowane: N” in today's column, unfolded the same as „Dziś”; a drag onto another day.
        await page.keyboard.press('Control+3')
        const wp = page.locator('[data-testid^="week-parked"]').first()
        await expect(wp).toBeVisible({ timeout: 15_000 })
        const wpAll = await page.locator('[data-testid^="week-parked"]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-testid')}: ${(e as HTMLElement).innerText.replace(/\s+/g, ' ')}`))
        console.log('Tydzień – zaparkowane:', wpAll)
        const tw = page.getByTestId(`week-parked-${today}`)
        await expect(tw).toHaveText('Zaparkowane: 3')
        await tw.click()
        await expect(page.locator('[data-testid^="week-parked-item-"]')).toHaveCount(3)
        const names = await page.locator('[data-testid^="week-parked-item-"]').allInnerTexts()
        console.log('Tydzień – rozwinięte:', names)
        expect(names.some((n) => n.includes('Porządki') && n.includes('Odwołać?'))).toBe(true)
        await page.screenshot({ path: `${S}/1.64.0-ZP.6-01-tydzien.png` })
        // Drag „Czytanie” (y1) onto the day after tomorrow at ~15:00.
        const target = addDays(today, 2)
        const col = page.locator(`[data-week-col="${target}"]`)
        if ((await col.count()) === 0) console.log('Tydzień: brak kolumny', target)
        const y1Item = page.locator('[data-testid^="week-parked-item-"]').filter({ hasText: 'Czytanie' })
        const ib = (await y1Item.boundingBox())!
        await col.scrollIntoViewIfNeeded()
        const cb = (await col.boundingBox())!
        const lo = Number(await col.getAttribute('data-lo'))
        const ppm = Number(await col.getAttribute('data-ppm'))
        // A point in the column under the headings, visible in its scroll box.
        let y = cb.y + (15 * 60 - lo) * ppm + 2
        const vp = page.viewportSize()!
        if (y < 300 || y > vp.height - 20) y = Math.min(vp.height - 60, Math.max(320, y))
        await page.mouse.move(ib.x + ib.width / 2, ib.y + ib.height / 2)
        await page.mouse.down()
        await page.mouse.move(ib.x + ib.width / 2 - 12, ib.y + ib.height / 2 + 4, { steps: 3 })
        await page.mouse.move(cb.x + cb.width / 2, y, { steps: 12 })
        await pause(300)
        const band = page.getByTestId('week-parked-drop')
        const bandStart = (await band.count()) ? await band.getAttribute('data-start') : null
        console.log('Tydzień – miejsce upuszczenia:', target, bandStart)
        await page.screenshot({ path: `${S}/1.64.0-ZP.6-02-przeciaganie.png` })
        await page.mouse.up()
        await expect.poll(() => fileBlocks(dataDir, target).some((b) => b.name === 'Czytanie'), { timeout: 15_000 }).toBe(true)
        const placed = fileBlocks(dataDir, target).find((b) => b.name === 'Czytanie')!
        console.log('Tydzień – blok po upuszczeniu:', JSON.stringify(placed))
        expect(String(placed.startMin)).toBe(bandStart)
        await expect(page.getByTestId(`week-parked-${today}`)).toHaveText('Zaparkowane: 2', { timeout: 15_000 })
        await page.screenshot({ path: `${S}/1.64.0-ZP.6-03-po-upuszczeniu.png` })

        // ZP.5 after 04:00: yesterday's ritual (not closed) – y4 carried to today: „Jutro – przeszedł na dziś”, still „Inny dzień” / „Nie będzie”.
        await page.keyboard.press('Control+1')
        await expect(page.getByTestId('today')).toBeVisible()
        await page.getByTestId('day-prev').click()
        const card = page.getByTestId('ritual')
        await expect(card).toBeVisible({ timeout: 15_000 })
        await card.getByTestId('ritual-unfold').click()
        const rows = await card.getByTestId('ritual-group-parked').locator('[data-ritual-row]').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.replace(/\s+/g, ' ')))
        console.log('rytuał wczoraj po 04:00:', rows)
        // The row of y4 (moved once – 04:00): by its counter (the rows of carried blocks lost their names – „blok”, noted as a defect).
        await card.screenshot({ path: `${S}/1.64.0-ZP.5-04-po-0400.png` })
        const y4 = card.getByTestId('ritual-group-parked').locator('[data-ritual-row]').filter({ hasText: 'przeniesiony 1×' })
        await expect(y4).toContainText('Jutro – przeszedł na dziś')
        await expect(y4.getByRole('button', { name: 'Inny dzień' })).toBeVisible()
        await expect(y4.getByRole('button', { name: 'Nie będzie' })).toBeVisible()
        await y4.getByRole('button', { name: 'Nie będzie' }).click()
        await pause(1500)
        await card.screenshot({ path: `${S}/1.64.0-ZP.5-05-po-nie-bedzie.png` })
        await page.keyboard.press('Control+1')
        await expect(page.getByTestId('parked-list').locator('[role="listitem"]').filter({ hasText: 'Lista zakupów' })).toHaveCount(0, { timeout: 15_000 })
        console.log('dziś po „Nie będzie” z rytuału wczoraj – lista:', await page.getByTestId('parked-list').locator('[role="listitem"]').allInnerTexts())
        await page.screenshot({ path: `${S}/1.64.0-ZP.5-06-lista-dzis.png` })
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
})
