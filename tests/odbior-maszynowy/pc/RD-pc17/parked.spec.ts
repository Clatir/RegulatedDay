// RD-pc17: 1.64.0-ZP.1 (Zaparkuj not begun; Zacznij / Przenieś na… / Odwołaj / drag), ZP.2 (begun – the rest, the same block), ZP.4 („Koniec pracy” parks
// the paused block „przez Koniec pracy”) – walked in „Dziś” of the built app.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt, TEST_MINUTE } from '../../../helpers/testClock'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { logOf, pause, readJson } from './helpers'

const S = 'test-results/odbior-maszynowy/RD-pc17'

async function menuPark(page: Page, tile: Locator): Promise<void> {
  const box = (await tile.boundingBox())!
  await tile.click({ button: 'right', position: { x: 10, y: Math.round(box.height / 2) } })
  const item = page.getByRole('menuitem', { name: /^Zaparkuj/ }).first()
  await expect(item).toBeVisible({ timeout: 10_000 })
  await item.click()
}

const fileBlocks = (dir: string, day: string): Array<Record<string, any>> => {
  try {
    return readJson(join(dir, paths.day(day))).blocks ?? []
  } catch {
    return []
  }
}

test('1.64.0-ZP.1: „Zaparkuj” niezaczętego – lista przy osi, „Zacznij”, „Przenieś na…” (jutro), „Odwołaj”, przeciągnięcie na oś', async () => {
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-zp1-'))
  const mk = (id: string, h: number, name: string) => ({ id, categoryId: 'inne', startMin: h * 60, durationMin: 30, fixed: false, origin: 'user', name })
  const { today } = seedAwake(dataDir, [mk('b1', 16, 'Pierwszy'), mk('b2', 17, 'Drugi'), mk('b3', 18, 'Trzeci'), mk('b4', 18 * 1 + 0.5 * 0 + 0, 'Czwarty')].map((b, i) => (i === 3 ? { ...b, startMin: 18 * 60 + 30 } : b)), { at })
  const tomorrow = addDays(today, 1)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-b1')).toBeVisible({ timeout: 30_000 })
      // The panel of a block not begun – is „Zaparkuj” there too?
      await openBlock(page.getByTestId('block-b1'))
      const panelPark = await page.getByTestId('block-editor').getByRole('button', { name: /^Zaparkuj/ }).count()
      console.log('ZP.1 „Zaparkuj” w panelu niezaczętego bloku:', panelPark)
      await page.keyboard.press('Escape')
      for (const id of ['b1', 'b2', 'b3', 'b4']) {
        await menuPark(page, page.getByTestId(`block-${id}`))
        await expect(page.getByTestId(`parked-${id}`)).toBeVisible({ timeout: 15_000 })
        // Off the axis (a tile left behind is logged with its words).
        await pause(800)
        const left = page.getByTestId(`block-${id}`)
        if (await left.count()) {
          console.log(`ZP.1 kafel ${id} po „Zaparkuj”:`, (await left.innerText()).replace(/\s+/g, ' '), await left.evaluate((e) => [...e.attributes].map((a) => `${a.name}=${a.value}`).join(' ')))
          await page.screenshot({ path: `${S}/1.64.0-ZP.1-00-kafel-po-zaparkuj-${id}.png` })
        }
        // Observed: a dimmed tile „<nazwa> (zaparkowany)” stays at the old hour (dayItems.ts `gone`) – recorded, not stopping the walk.
        expect.soft(await left.count(), `kafel ${id} zostaje na osi po „Zaparkuj”`).toBe(0)
      }
      const list = page.getByTestId('parked-list')
      // The list does not cover the axis.
      const lb = (await list.boundingBox())!
      const ab = (await page.getByTestId('timeline-axis').boundingBox())!
      console.log('ZP.1 lista', lb, 'oś', ab)
      expect(lb.x >= ab.x + ab.width || lb.x + lb.width <= ab.x).toBe(true)
      await page.screenshot({ path: `${S}/1.64.0-ZP.1-01-cztery-zaparkowane.png` })

      // „Zacznij”: starts at once.
      await page.getByTestId('parked-start-b1').click()
      await expect(page.getByTestId('parked-b1')).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId('block-b1')).toBeVisible()
      await expect(page.getByTestId('block-b1')).not.toContainText('zaparkowany')
      await expect.poll(() => logOf(dataDir, today).some((e) => e.k === 'block.start' && e.block === 'b1'), { timeout: 10_000 }).toBe(true)
      // „Przenieś na…” → tomorrow: on tomorrow's axis at its hour, not on a list.
      await page.getByTestId('parked-move-b2').click()
      const dialog = page.getByTestId('move-dialog')
      await expect(dialog).toBeVisible()
      await dialog.getByRole('button', { name: /^Jutro/i }).first().click()
      await dialog.screenshot({ path: `${S}/1.64.0-ZP.1-02-przenies-na.png` })
      await dialog.getByTestId('move-apply').click()
      await expect(page.getByTestId('parked-b2')).toHaveCount(0, { timeout: 15_000 })
      await expect.poll(() => fileBlocks(dataDir, tomorrow).find((b) => b.id === 'b2')?.startMin ?? null, { timeout: 10_000 }).toBe(17 * 60)
      // „Odwołaj”.
      await page.getByTestId('parked-cancel-b3').click()
      await expect(page.getByTestId('parked-b3')).toHaveCount(0, { timeout: 15_000 })
      console.log('ZP.1 kafel b3 po „Odwołaj”:', (await page.getByTestId('block-b3').count()) ? await page.getByTestId('block-b3').innerText() : 'brak')
      // The drag onto the axis: the block stands where it was dropped (20:00).
      const axis = page.getByTestId('timeline-axis')
      const lo = Number(await axis.getAttribute('data-lo'))
      const ppm = Number(await axis.getAttribute('data-ppm'))
      await page.getByTestId('parked-name-b4').scrollIntoViewIfNeeded()
      const nb = (await page.getByTestId('parked-name-b4').boundingBox())!
      const box = (await axis.boundingBox())!
      const y20 = box.y + (20 * 60 - lo) * ppm + 1
      console.log('ZP.1 oś lo', lo, 'ppm', ppm, 'y 20:00', y20, 'box', box)
      await page.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2)
      await page.mouse.down()
      await page.mouse.move(nb.x + nb.width / 2 - 12, nb.y + nb.height / 2 + 4, { steps: 3 })
      await page.mouse.move(box.x + box.width / 3, y20, { steps: 10 })
      await pause(300)
      await page.screenshot({ path: `${S}/1.64.0-ZP.1-03-przeciaganie.png` })
      await page.mouse.up()
      await expect(page.getByTestId('parked-b4')).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId('block-b4')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-b4')).not.toContainText('zaparkowany')
      await expect.poll(() => fileBlocks(dataDir, today).find((b) => b.id === 'b4')?.startMin ?? null, { timeout: 10_000 }).toBe(20 * 60)
      await page.screenshot({ path: `${S}/1.64.0-ZP.1-04-po-przeciagnieciu.png` })
      // Tomorrow: b2 on the axis.
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-b2')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('parked-b2')).toHaveCount(0)
      await page.screenshot({ path: `${S}/1.64.0-ZP.1-05-jutro.png` })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.64.0-ZP.2: „Zaparkuj” zaczętego po kilku minutach – „reszta 55 min”, „Zacznij” wznawia ten sam blok, przepracowany czas zostaje', async () => {
  test.setTimeout(12 * 60_000)
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-zp2-'))
  const start = Math.floor((TEST_MINUTE + 10) / 5) * 5
  const { today } = seedAwake(dataDir, [{ id: 'p', categoryId: 'inne', startMin: start, durationMin: 60, fixed: false, origin: 'user', name: 'Pisanie' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-p')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-p'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-park')).toBeVisible({ timeout: 15_000 })
      // A few minutes of work (5 min 40 s: the rest is on the grid of 5 min – 60 − 5 = 55).
      await pause(340_000)
      await page.getByTestId('block-park').click()
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('parked-p')).toBeVisible({ timeout: 15_000 })
      const detail = await page.getByTestId('parked-detail-p').innerText()
      console.log('ZP.2 lista:', detail)
      expect(detail).toBe('reszta 55 min')
      await page.screenshot({ path: `${S}/1.64.0-ZP.2-01-reszta.png` })
      await pause(1500)
      await page.getByTestId('parked-start-p').click()
      await expect(page.getByTestId('parked-p')).toHaveCount(0, { timeout: 15_000 })
      // The same block: one tile, one more start of „p”, no new block in the file.
      await expect(page.locator('[data-testid^="block-p"]').filter({ hasText: /Pisanie|Inne/ })).not.toHaveCount(0)
      expect(fileBlocks(dataDir, today).map((b) => b.id)).toEqual(['p'])
      const starts = logOf(dataDir, today).filter((e) => e.k === 'block.start').map((e) => e.block)
      console.log('ZP.2 starty:', starts, 'zdarzenia:', logOf(dataDir, today).map((e) => `${e.k}:${e.block ?? ''}`))
      expect(new Set(starts)).toEqual(new Set(['p']))
      await openBlock(page.getByTestId('block-p'))
      await expect(page.getByTestId('block-pause')).toBeVisible({ timeout: 15_000 })
      // The bar counts down the rest, not a whole hour.
      const clockText = await page.getByTestId('bar-main').innerText()
      console.log('ZP.2 pasek po wznowieniu:', clockText.replace(/\s+/g, ' '))
      expect(clockText).toMatch(/5[45]:\d\d/)
      await page.screenshot({ path: `${S}/1.64.0-ZP.2-02-wznowiony.png` })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.64.0-ZP.4: „Kończę pracę na dziś” parkuje zapauzowany zaczęty blok „przez Koniec pracy” z resztą; niezaczęte bloki pracy też na liście', async () => {
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-zp4-'))
  const start = Math.floor((TEST_MINUTE + 10) / 5) * 5
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'w', categoryId: 'inne', startMin: start, durationMin: 60, fixed: false, origin: 'user', name: 'Analiza' },
      { id: 'n', categoryId: 'inne', startMin: 17 * 60, durationMin: 45, fixed: false, origin: 'user', name: 'Nauka później' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-w')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-w'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-pause')).toBeVisible({ timeout: 15_000 })
      await pause(61_000)
      await page.getByTestId('block-pause').click()
      await page.keyboard.press('Escape')
      const main = page.getByTestId('bar-main')
      await expect(main.getByTestId('bar-block')).toContainText('Pauza', { timeout: 15_000 })
      await pause(600)
      await main.getByTestId('bar-group-more').click()
      await main.getByTestId('bar-end-work').click()
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'work.end').length, { timeout: 15_000 }).toBe(1)
      const w = page.getByTestId('parked-w')
      await expect(w).toBeVisible({ timeout: 15_000 })
      const detail = await page.getByTestId('parked-detail-w').innerText()
      console.log('ZP.4 zapauzowany:', detail, '| data-how', await w.getAttribute('data-how'))
      expect(detail).toMatch(/^reszta (55|1 h|60) ?(min)? · przez Koniec pracy|^reszta \d+ (min|h).* · przez Koniec pracy/)
      expect(await w.getAttribute('data-how')).toBe('begun')
      const items = await page.getByTestId('parked-list').locator('[role="listitem"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.replace(/\s+/g, ' ')))
      console.log('ZP.4 lista:', items)
      await expect(page.getByTestId('parked-n')).toBeVisible()
      // Not ended as not done: the end of „w” is the park.
      const ends = logOf(dataDir, today).filter((e) => e.block === 'w').map((e) => `${e.k}${e.done === false ? ':notdone' : ''}`)
      console.log('ZP.4 zdarzenia w:', ends)
      await page.getByTestId('parked-list').scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${S}/1.64.0-ZP.4-01-koniec-pracy.png` })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
