// Machine acceptance RD-pc21 – 1.39.0-C.1 and C.2 (D672, D677, D678, D684; later D736–D742): „Przesuń resztę dnia o…” rigidly later / earlier.
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, shot, tmp, write } from './helpers'

const NO = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
const b = (id: string, startMin: number, durationMin: number, o: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', name: id.toUpperCase(), ...o })

async function restPick(page: Page, dir: 'later' | 'earlier', min: number) {
  const why = await page.getByTestId('block-menu-rest').getAttribute('aria-description')
  if (why) throw new Error(`„Przesuń resztę dnia o…” wyłączona: ${why}`)
  await page.getByTestId('block-menu-rest').click()
  await page.getByTestId(`block-menu-rest-${dir}`).click()
  await page.getByTestId(`block-menu-rest-${dir}-own`).fill(String(min))
  await page.getByTestId(`block-menu-rest-${dir}-own`).press('Enter')
}

test('1.39.0-C.1 „Tydzień” – jutro „Przesuń resztę dnia o…” → „Później o…” 45 min', async () => {
  const at = runDayAt()
  const dataDir = tmp('c1')
  const { today } = seedAwake(dataDir, [], { at })
  const tomorrow = addDays(today, 1)
  // a 14:00, gap, b 15:00, p „po bloku” b (after: b), f fixed 16:30, c 17:30.
  write(dataDir, paths.day(tomorrow), {
    schema: 1,
    date: tomorrow,
    dayType: 'zwykly',
    wakeMin: 6 * 60,
    sessions: NO,
    blocks: [b('a', hm(14), 30), b('b', hm(15), 30), b('p', null as unknown as number, 30, { anchor: 'b' }), b('f', hm(16, 30), 60, { fixed: true }), b('c', hm(17, 30), 30)]
  })
  const starts = () => Object.fromEntries(blocksOf(dataDir, tomorrow).map((x) => [x.id, x.startMin]))
  const before = starts()
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-3days').click()
      const box = page.getByTestId(`week-block-${tomorrow}-a`)
      await expect(box).toBeVisible({ timeout: 30_000 })
      await box.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await box.click({ button: 'right', position: { x: 10, y: 6 } })
      await expect(page.getByTestId('block-menu')).toBeVisible()
      await restPick(page, 'later', 45)
      await expect.poll(() => starts().a, { timeout: 15_000 }).toBe(hm(14, 45))
      const after = starts()
      const line = page.getByTestId('group-line-week')
      await expect(line).toContainText('Przesunięto')
      test.info().annotations.push({ type: 'starts', description: `${JSON.stringify(before)} → ${JSON.stringify(after)} · ${(await line.textContent()) ?? ''}` })
      await page.waitForTimeout(800)
      await shot(page, '1.39.0-C.1-1-po-przesunieciu')
      // Every flexible block exactly +45, gaps the same.
      for (const id of ['a', 'b', 'c']) expect(after[id]).toBe(before[id]! + 45)
      await line.getByTestId('group-line-week-undo').or(page.getByTestId('group-line-week-undo')).first().click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual(before)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.39.0-C.2 „Dziś” – „Wcześniej o…” 45 min: pierwszy nie przed „teraz”; „Cofnij”', async () => {
  const at = runDayAt()
  const dataDir = tmp('c2')
  const { today } = seedAwake(dataDir, [b('a', hm(15, 20), 30), b('b', hm(16, 30), 30), b('f', hm(17, 30), 30, { fixed: true }), b('c', hm(18, 30), 30)], { at })
  const starts = () => Object.fromEntries(blocksOf(dataDir, today).map((x) => [x.id, x.startMin]))
  const before = starts()
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      const tile = page.getByTestId('block-a')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile.click({ button: 'right', position: { x: 20, y: 10 } })
      await expect(page.getByTestId('block-menu')).toBeVisible()
      await restPick(page, 'earlier', 45)
      await expect.poll(() => starts().b, { timeout: 15_000 }).not.toBe(before.b)
      const after = starts()
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText('Przesunięto')
      test.info().annotations.push({ type: 'starts', description: `${JSON.stringify(before)} → ${JSON.stringify(after)} · ${(await line.textContent()) ?? ''}` })
      await page.waitForTimeout(800)
      await shot(page, '1.39.0-C.2-1-wczesniej')
      expect(after.a!).toBeGreaterThanOrEqual(hm(15))
      expect(after.b).toBe(before.b! - 45)
      expect(after.c).toBe(before.c! - 45)
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual(before)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
