// RD-pc17: 1.66.1-RD.1 (T6089 – today, the rest after a running block and a block whose hour passed moves exactly by N) and 1.65.0-RD.1 (the names of
// both submenus; the whole rest moves, „Przesunięto N bloków · Cofnij”; also in „Tydzień”).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { paths } from '../../../../src/shared/data/paths'
import { pause, readJson } from './helpers'

const S = 'test-results/odbior-maszynowy/RD-pc17'
const starts = (dir: string, day: string) => Object.fromEntries((readJson(join(dir, paths.day(day))).blocks as Array<{ id: string; startMin: number }>).map((b) => [b.id, b.startMin]))
/** Where the axis draws each tile now (data-start of the tile's parent, else its top) – the „before” the point compares with. */
const drawn = (page: Page) =>
  page.locator('[data-testid^="block-"][data-tile-id]').evaluateAll((els) => Object.fromEntries(els.map((e) => [e.getAttribute('data-tile-id'), Math.round(parseFloat((e as HTMLElement).style.top))])))

async function restLater60(page: Page, tile: Locator, shot?: string): Promise<void> {
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const box = (await tile.boundingBox())!
  await tile.click({ button: 'right', position: { x: 10, y: Math.round(box.height / 2) } })
  await expect(page.getByTestId('block-menu')).toBeVisible()
  await page.getByTestId('block-menu-rest').click()
  await page.getByTestId('block-menu-rest-later').click()
  if (shot) await page.screenshot({ path: shot })
  await page.getByTestId('block-menu-rest-later-60').click()
}

test('1.66.1-RD.1 1.65.0-RD.1: „Dziś” – trwający blok i następny po swojej godzinie: „Resztę później o… → 60 min” przesuwa resztę dokładnie o 60 min', async () => {
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-shift-'))
  const mk = (id: string, min: number, dur: number, name: string) => ({ id, categoryId: 'inne', startMin: min, durationMin: dur, fixed: false, origin: 'user', name })
  const { today } = seedAwake(dataDir, [mk('p0', 12 * 60, 30, 'Wcześniej'), mk('r', 13 * 60 + 30, 60, 'Trwa'), mk('n', 14 * 60 + 30, 30, 'Po godzinie'), mk('l1', 16 * 60 + 30, 30, 'Później 1'), mk('l2', 18 * 60, 45, 'Później 2')], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-r')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-r'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await pause(1000)
      const before = starts(dataDir, today)
      const tilesBefore = await drawn(page)
      console.log('przed – plik', before, 'oś (top px)', tilesBefore)
      await page.screenshot({ path: `${S}/1.66.1-RD.1-01-przed.png` })

      // 1.65.0-RD.1: the names of both submenus.
      const r = page.getByTestId('block-r')
      const box = (await r.boundingBox())!
      // „Przesuń o…” of a block not begun („l1”; on the running one it is off: „Żaden blok nie jest niezaczęty”).
      const l1 = page.getByTestId('block-l1')
      const lb = (await l1.boundingBox())!
      await l1.click({ button: 'right', position: { x: 10, y: Math.round(lb.height / 2) } })
      await page.getByTestId('block-menu-shift').click()
      await expect(page.getByTestId('block-menu-later')).toHaveText(/^Później o…/)
      await expect(page.getByTestId('block-menu-earlier')).toHaveText(/^Wcześniej o…/)
      await page.screenshot({ path: `${S}/1.65.0-RD.1-01-przesun-o.png` })
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await pause(400)
      await r.click({ button: 'right', position: { x: 10, y: Math.round(box.height / 2) } })
      await page.getByTestId('block-menu-rest').click()
      await expect(page.getByTestId('block-menu-rest-later')).toHaveText(/^Resztę później o…/)
      await expect(page.getByTestId('block-menu-rest-earlier')).toHaveText(/^Resztę wcześniej o…/)
      await page.screenshot({ path: `${S}/1.65.0-RD.1-02-przesun-reszte.png` })
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await pause(400)

      // From the running block.
      await restLater60(page, r)
      await expect.poll(() => JSON.stringify(starts(dataDir, today)), { timeout: 15_000 }).not.toBe(JSON.stringify(before))
      const after = starts(dataDir, today)
      const line = await page.getByTestId('group-line-today').innerText()
      console.log('po (z trwającego) – plik', after, '| linia:', line)
      await page.screenshot({ path: `${S}/1.66.1-RD.1-02-po-z-trwajacego.png` })
      const tilesAfter = await drawn(page)
      console.log('po – oś (top px)', tilesAfter)
      expect(after.p0).toBe(before.p0)
      expect(after.r).toBe(before.r)
      for (const id of ['n', 'l1', 'l2']) expect(after[id], id).toBe(before[id]! + 60)
      // Order kept, no two blocks at one hour.
      const order = ['n', 'l1', 'l2'].map((id) => after[id]!)
      expect([...order].sort((a, b) => a - b)).toEqual(order)
      expect(new Set(order).size).toBe(3)
      expect(line).toMatch(/Przesunięto 3 bloki/)
      await expect(page.getByTestId('group-line-today-undo')).toBeVisible()
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => starts(dataDir, today), { timeout: 15_000 }).toEqual(before)

      // From the next block (its hour passed, not begun): the same.
      await pause(600)
      await restLater60(page, page.getByTestId('block-n'), `${S}/1.66.1-RD.1-03-menu-z-nastepnego.png`)
      await expect.poll(() => JSON.stringify(starts(dataDir, today)), { timeout: 15_000 }).not.toBe(JSON.stringify(before))
      const after2 = starts(dataDir, today)
      console.log('po (z następnego) – plik', after2, '| linia:', await page.getByTestId('group-line-today').innerText())
      expect(after2).toEqual(after)
      await page.screenshot({ path: `${S}/1.66.1-RD.1-04-po-z-nastepnego.png` })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
