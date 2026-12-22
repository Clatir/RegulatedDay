/**
 * RD-pc13 – N19.1: energy live – what e2e energy-live leaves: the caption against the line after the drop (today: „Najniższa prognoza”),
 * a move that does not change the lowest, the bottom edge (D695 – the cost of the whole block: no change), the tile's cost [+], „Tydzień”
 * (the same day and another day), with the time of each pointer move logged.
 */
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, mondayOf, shot, tmp, write } from './helpers'

const HEAD = (head: number) => ({ head, emotions: 0, senses: 0, body: 0 })

/** Holds the tile and moves it by `dy` px in 10 steps; the time of the slowest step. */
async function hold(page: Page, testId: string, dx: number, dy: number, grab = { x: 18, y: 14 }): Promise<number> {
  const tile = page.getByTestId(testId)
  await tile.scrollIntoViewIfNeeded()
  const box = (await tile.boundingBox())!
  const x = box.x + grab.x
  const y = box.y + grab.y
  await page.mouse.move(x, y)
  await page.mouse.down()
  let slowest = 0
  for (let i = 1; i <= 10; i++) {
    const t0 = Date.now()
    await page.mouse.move(x + (dx * i) / 10, y + (dy * i) / 10)
    slowest = Math.max(slowest, Date.now() - t0)
  }
  return slowest
}

test('N19.1 energia na żywo: podpis = linia po upuszczeniu, ruch bez zmiany najniższej – bez podpisu, krawędź (D695), [+] kosztu, „Tydzień” (ten sam i inny dzień)', async () => {
  const at = runDayAt()
  const dataDir = tmp('n19')
  // Today at 15:00: first 16:00 (G 30), a rest 17:00 (G −30), second 20:00 (G 30) – pulled to 16:30 right after the first, the head has no time to recover.
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'first', categoryId: 'inne', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', name: 'Pierwszy', costs: HEAD(30) },
      { id: 'rest', categoryId: 'regeneracja', startMin: hm(17), durationMin: 30, fixed: false, origin: 'user', name: 'Odpoczynek', costs: HEAD(-30) },
      { id: 'second', categoryId: 'inne', startMin: hm(20), durationMin: 30, fixed: false, origin: 'user', name: 'Drugi', costs: HEAD(30) }
    ],
    { at }
  )
  const tomorrow = addDays(today, 1)
  const after = addDays(today, 2)
  const day = (date: string, blocks: unknown[]) => write(dataDir, paths.day(date), { schema: 1, date, dayType: 'zwykly', wakeMin: 12 * 60, sessions: { londyn: 'no', ny: 'no' }, blocks })
  day(tomorrow, [
    { id: 't1', categoryId: 'inne', startMin: hm(12, 15), durationMin: 30, fixed: false, name: 'T1', costs: HEAD(30) },
    { id: 'trest', categoryId: 'regeneracja', startMin: hm(13, 30), durationMin: 30, fixed: false, name: 'Odp', costs: HEAD(-30) },
    { id: 't2', categoryId: 'inne', startMin: hm(17, 30), durationMin: 30, fixed: false, name: 'T2', costs: HEAD(30) }
  ])
  day(after, [{ id: 'a1', categoryId: 'inne', startMin: hm(12, 15), durationMin: 30, fixed: false, name: 'A1', costs: HEAD(30) }])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-second')).toBeVisible({ timeout: 30_000 })
      const lowestBefore = (await page.getByTestId('now-strip-lowest').textContent())?.trim()
      // A move that does not change the lowest: „Drugi” 20:00 → 20:30 (1.1 px a minute) – no caption.
      let slow = await hold(page, 'block-second', 0, 30 * 1.1)
      await page.waitForTimeout(800)
      await expect(page.getByTestId('energy-trial')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await page.mouse.up()
      expect(blocksOf(dataDir, today).find((b) => b.id === 'second')?.startMin).toBe(hm(20))
      // „Drugi” pulled to 16:30, right after „Pierwszy”: the caption with the fall, before the drop.
      slow = Math.max(slow, await hold(page, 'block-second', 0, -(3 * 60 + 30) * 1.1))
      const caption = page.getByTestId('energy-trial')
      await expect(caption).toHaveText(/^najniższa energia \d+ → \d+ \(G\) · przyjęte$/, { timeout: 10_000 })
      const from = Number(await caption.getAttribute('data-before'))
      const to = Number(await caption.getAttribute('data-after'))
      expect(to).toBeLessThan(from)
      await shot(page, 'N19.1-1-dzis-podpis')
      await page.mouse.up()
      await expect(caption).toHaveCount(0)
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.id === 'second')?.startMin, { timeout: 15_000 }).toBe(hm(16, 30))
      // The line after the drop: „Najniższa prognoza” says the same number.
      await expect(page.getByTestId('now-strip-lowest')).toContainText(`Głowa ${to}`, { timeout: 15_000 })
      const lowestAfter = (await page.getByTestId('now-strip-lowest').textContent())?.trim()
      test.info().annotations.push({ type: 'najniższa', description: `${lowestBefore} → podpis ${from}→${to} → po upuszczeniu „${lowestAfter}”; najwolniejszy krok ${slow} ms` })
      await shot(page, 'N19.1-2-dzis-po-upuszczeniu')
      // The bottom edge of „Drugi” pulled down 30 min: D695 – the cost of the whole block stays, the lowest does not change – no energy caption.
      const tile = page.getByTestId('block-second')
      const box = (await tile.boundingBox())!
      await page.mouse.move(box.x + box.width / 2, box.y + box.height - 2)
      await page.mouse.down()
      for (let i = 1; i <= 6; i++) await page.mouse.move(box.x + box.width / 2, box.y + box.height - 2 + 5.5 * i)
      await page.waitForTimeout(800)
      // The longer block overlaps the rest (17:00) – its cost spread over more time may change the lowest: the caption, if any, is logged.
      test.info().annotations.push({ type: 'krawędź', description: (await caption.count()) ? ((await caption.textContent()) ?? '') : 'bez podpisu' })
      await shot(page, 'N19.1-3-krawedz')
      await page.keyboard.press('Escape')
      await page.mouse.up()
      await expect(caption).toHaveCount(0)
      expect(blocksOf(dataDir, today).find((b) => b.id === 'second')?.durationMin).toBe(30)

      // The tile's cost [+] on the head of „Pierwszy”, several times: the caption in the window before the save.
      await page.getByTestId('block-first').scrollIntoViewIfNeeded()
      await page.getByTestId('block-first-cost').click()
      const pop = page.getByTestId('cost-pop')
      await expect(pop).toBeVisible()
      // Every caption that shows in the window while clicking (D594: it goes once the save's echo has the cost in the day).
      await page.evaluate(() => {
        const seen: string[] = []
        ;(window as unknown as { __cap: string[] }).__cap = seen
        new MutationObserver(() => {
          const c = document.querySelector('[data-testid="cost-pop"] [data-testid="energy-trial"]')
          if (c && c.textContent && seen.at(-1) !== c.textContent) seen.push(c.textContent)
        }).observe(document.body, { subtree: true, childList: true, characterData: true })
      })
      for (let i = 0; i < 4; i++) await page.getByTestId('cost-pop-head-plus').click()
      await page.waitForTimeout(1500)
      const seen = await page.evaluate(() => (window as unknown as { __cap: string[] }).__cap)
      test.info().annotations.push({ type: 'koszt', description: JSON.stringify(seen) + ' plik: ' + JSON.stringify(blocksOf(dataDir, today).find((b) => b.id === 'first')?.costs) })
      await shot(page, 'N19.1-4-koszt-plus')
      await page.keyboard.press('Escape')

      // „Tydzień”: tomorrow's T2 pulled right after T1 (same day), then onto the day after at 12:45 (another day).
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('week')).toBeVisible()
      if (mondayOf(tomorrow) !== mondayOf(today)) await page.getByTestId('week-next').click()
      const t1 = page.getByTestId(`week-block-${tomorrow}-t1`)
      const t2 = page.getByTestId(`week-block-${tomorrow}-t2`)
      await expect(t2).toBeVisible({ timeout: 15_000 })
      await t1.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const b1 = (await t1.boundingBox())!
      const b2 = (await t2.boundingBox())!
      const wslow = await hold(page, `week-block-${tomorrow}-t2`, 0, b1.y + b1.height + 2 - b2.y, { x: 10, y: 4 })
      const wCaption = page.getByTestId('week-energy-trial')
      await expect(wCaption).toContainText(/najniższa energia \d+ → \d+ \(G\)/, { timeout: 10_000 })
      await expect(wCaption).toHaveAttribute('data-date', tomorrow)
      test.info().annotations.push({ type: 'tydzień', description: `${await wCaption.textContent()}; najwolniejszy krok ${wslow} ms` })
      await shot(page, 'N19.1-5-tydzien-ten-dzien')
      await page.keyboard.press('Escape')
      await page.mouse.up()
      await expect(wCaption).toHaveCount(0)
      expect(blocksOf(dataDir, tomorrow).find((b) => b.id === 't2')?.startMin).toBe(hm(17, 30))
      if (mondayOf(after) === mondayOf(tomorrow)) {
        const a1 = page.getByTestId(`week-block-${after}-a1`)
        const ba = (await a1.boundingBox())!
        const b2b = (await t2.boundingBox())!
        const s2 = await hold(page, `week-block-${tomorrow}-t2`, ba.x - b2b.x, ba.y + ba.height + 2 - b2b.y, { x: 10, y: 4 })
        await expect(wCaption).toContainText(/najniższa energia \d+ → \d+ \(G\)/, { timeout: 10_000 })
        await expect(wCaption).toHaveAttribute('data-date', after)
        test.info().annotations.push({ type: 'tydzień-inny-dzień', description: `${await wCaption.textContent()}; najwolniejszy krok ${s2} ms` })
        await shot(page, 'N19.1-6-tydzien-inny-dzien')
        await page.keyboard.press('Escape')
        await page.mouse.up()
        await expect(wCaption).toHaveCount(0)
        expect(blocksOf(dataDir, tomorrow).find((b) => b.id === 't2')?.startMin).toBe(hm(17, 30))
        expect(blocksOf(dataDir, after).map((b) => b.id)).toEqual(['a1'])
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
