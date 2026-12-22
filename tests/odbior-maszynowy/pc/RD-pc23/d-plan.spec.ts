// Machine acceptance RD-pc23 – 1.38.2-D.6 … D.8 (D658; since 1.42.0 the band under „Zaplanuj…” is the vertical mini-„Dziś” – D694): a group of three
// sprawy, a sprawa planned again over its old block, a begun block „po:” the old block of a sprawa.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { plDate } from '../../../../src/shared/format'
import { paths } from '../../../../src/shared/data/paths'
import { newTask } from '../../../../src/shared/model/requests'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, logged, seedLog, settle, shot, startEv, tmp, write } from './helpers'

type Json = Record<string, unknown>
const putRecord = (dir: string, raw: Json): void => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${raw.id as string}.json`), JSON.stringify(raw))
}
const NO = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
const own = (id: string, startMin: number, durationMin: number, name: string, extra: Json = {}) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', name, ...extra })

/** The dialog inside the window (the viewport) – nothing of it past an edge. */
async function inside(page: Page, dlg: Locator): Promise<{ box: { x: number; y: number; width: number; height: number }; vp: { width: number; height: number } }> {
  const box = (await dlg.boundingBox())!
  const vp = page.viewportSize()!
  return { box, vp }
}

async function checkGroupDialog(page: Page, dlg: Locator, name: string) {
  await expect(dlg).toBeVisible({ timeout: 15_000 })
  const axis = dlg.getByTestId('plan-axis')
  await expect(axis).toBeVisible({ timeout: 15_000 })
  const shadows = dlg.getByTestId('plan-axis-shadow')
  await expect(shadows).toHaveCount(3, { timeout: 15_000 })
  const spans = await shadows.evaluateAll((els) => els.map((e) => [Number(e.getAttribute('data-start')), Number(e.getAttribute('data-end'))]))
  test.info().annotations.push({ type: `${name} cienie`, description: JSON.stringify(spans) })
  spans.sort((a, b) => a[0]! - b[0]!)
  // One after another: each starts where the one before ends.
  expect(spans[1]![0]).toBe(spans[0]![1])
  expect(spans[2]![0]).toBe(spans[1]![1])
  const text = (await dlg.getByTestId('plan-axis-text').textContent()) ?? ''
  test.info().annotations.push({ type: `${name} podpis`, description: text })
  expect(text).toMatch(/^Staną \d\d:\d\d–\d\d:\d\d/)
  const { box, vp } = await inside(page, dlg)
  test.info().annotations.push({ type: `${name} okienko`, description: `${JSON.stringify(box)} w ${JSON.stringify(vp)}` })
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 0.5)
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 0.5)
}

test('1.38.2-D.6 Ctrl+klik 3 spraw → „Zaplanuj…” (strona „Sprawy” i panel przy „Dziś”), okno 1366×768: trzy cienie jeden za drugim, „Staną …”, okienko na ekranie', async () => {
  const at = runDayAt(hm(15))
  const dataDir = tmp('d6')
  const { today } = seedAwake(dataDir, [own('a', hm(16), 60, 'Popołudnie')], { at })
  for (const [i, id] of ['g1', 'g2', 'g3'].entries()) putRecord(dataDir, newTask(id, at - (i + 1) * 1000, today, { title: `Grupa ${i + 1}`, list: 'today', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1366, height: 768 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // 1) The page „Sprawy”.
      await page.getByTestId('nav-requests').click()
      const rowOf = (id: string) => page.locator(`[data-testid="case-row"][data-case="${id}"]`)
      await expect(rowOf('g1')).toBeVisible({ timeout: 15_000 })
      await rowOf('g1').click({ position: { x: 4, y: 4 }, modifiers: ['Control'] })
      await rowOf('g2').click({ position: { x: 4, y: 4 }, modifiers: ['Control'] })
      await rowOf('g3').click({ position: { x: 4, y: 4 }, modifiers: ['Control'] })
      await rowOf('g3').click({ button: 'right', position: { x: 4, y: 4 } })
      await expect(page.getByTestId('context-menu')).toContainText('Zmień 3 sprawy')
      await page.getByTestId('cases-menu-plan').click()
      const dlg = page.getByTestId('plan-group')
      await checkGroupDialog(page, dlg, 'Sprawy')
      await shot(page, '1.38.2-D.6-1-sprawy-trzy-cienie')
      await page.keyboard.press('Escape')
      await expect(dlg).toHaveCount(0)
      await page.keyboard.press('Escape')
      // 2) The panel „Sprawy” beside „Dziś”.
      await page.getByTestId('nav-today').click()
      const chipOf = (id: string) => page.locator(`[data-testid="case-chip"][data-case="${id}"]`)
      await expect(chipOf('g1')).toBeVisible({ timeout: 30_000 })
      for (const id of ['g1', 'g2', 'g3']) await chipOf(id).locator('span[title]').first().click({ modifiers: ['Control'] })
      await expect(page.getByTestId('cases-panel-selection')).toContainText('3', { timeout: 15_000 })
      await chipOf('g3').locator('span[title]').first().click({ button: 'right' })
      await expect(page.getByTestId('context-menu')).toContainText('Zmień 3 sprawy')
      await page.getByTestId('cases-menu-plan').click()
      await checkGroupDialog(page, dlg, 'Panel')
      await shot(page, '1.38.2-D.6-2-panel-trzy-cienie')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-D.7 sprawa z blokiem jutro 09:00 → „Zaplanuj…” na jutro: stary blok przerywany („zejdzie”), propozycja w jego miejscu; „Zaplanuj” w panelu = miejsce z formularza', async () => {
  const at = runDayAt(hm(15))
  const dataDir = tmp('d7')
  const { today } = seedAwake(dataDir, [own('a', hm(15), 60, 'Teraz'), { ...own('old2', hm(16), 30, 'Stary dziś'), task: 't2' }, own('b', hm(16, 30), 150, 'Wieczór')], { at })
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), { schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 6 * 60, sessions: NO, blocks: [own('x', 360, 180, 'Rano'), { ...own('old', 540, 30, 'Raport'), task: 't1' }, own('y', 570, 570, 'Reszta dnia')] })
  putRecord(dataDir, { ...newTask('t1', at - 2000, today, { title: 'Raport', list: 'today', estimateMin: 30 })!, day: tomorrow, block: 'old', state: 'planned' })
  putRecord(dataDir, { ...newTask('t2', at - 1000, today, { title: 'Telefon', list: 'today', estimateMin: 30 })!, day: today, block: 'old2', state: 'planned' })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      const rowOf = (id: string) => page.locator(`[data-testid="case-row"][data-case="${id}"]`)
      await expect(rowOf('t1')).toBeVisible({ timeout: 15_000 })
      // The form of t1 on tomorrow.
      await rowOf('t1').getByTestId('case-plan-open').click()
      const row = rowOf('t1')
      await row.getByTestId('case-plan-date').fill(plDate(tomorrow))
      await row.getByTestId('case-plan-date').press('Enter')
      const axis = row.getByTestId('plan-axis')
      await expect(axis).toHaveAttribute('data-date', tomorrow, { timeout: 15_000 })
      const old = row.locator('[data-testid="plan-axis-block"][data-id="old"]')
      await expect(old).toHaveAttribute('data-gone', 'true', { timeout: 15_000 })
      await expect(old).toHaveAttribute('title', /zejdzie z osi/)
      await expect(row.getByTestId('case-plan-start')).toHaveValue('09:00')
      await expect(row.getByTestId('plan-axis-shadow')).toHaveAttribute('data-start', '540')
      await expect(row.locator('[data-testid="plan-axis-gap"][data-start="540"]')).toHaveAttribute('data-end', '570')
      await shot(page, '1.38.2-D.7-1-jutro-stary-zejdzie-propozycja-0900')
      // The form of t2 on today: the proposal – the place of its own old block (16:00, the only free place before the evening).
      await row.getByTestId('case-plan-open').click()
      await rowOf('t2').getByTestId('case-plan-open').click()
      const row2 = rowOf('t2')
      await expect(row2.getByTestId('plan-axis')).toHaveAttribute('data-date', today, { timeout: 15_000 })
      const proposed = await row2.getByTestId('case-plan-start').inputValue()
      test.info().annotations.push({ type: 'D.7 formularz dziś', description: proposed })
      await expect(row2.locator('[data-testid="plan-axis-block"][data-id="old2"]')).toHaveAttribute('data-gone', 'true')
      await shot(page, '1.38.2-D.7-2-dzis-formularz')
      await row2.getByTestId('case-plan-open').click()
      // „Zaplanuj” of the panel beside „Dziś” – where does it put t2?
      await page.getByTestId('nav-today').click()
      const chip = page.locator('[data-testid="case-chip"][data-case="t2"]')
      await expect(chip).toBeVisible({ timeout: 30_000 })
      await chip.getByTestId('case-plan').click()
      const t2Start = () => blocksOf(dataDir, today).find((b) => b.task === 't2')?.startMin
      await expect.poll(() => blocksOf(dataDir, today).filter((b) => b.task === 't2').length, { timeout: 15_000 }).toBe(1)
      await expect.poll(() => blocksOf(dataDir, today).some((b) => b.id === 'old2'), { timeout: 15_000 }).toBe(false)
      const s = t2Start()!
      const hhmm = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
      test.info().annotations.push({ type: 'D.7 panel', description: hhmm })
      expect(hhmm).toBe(proposed)
      await settle(page)
      await shot(page, '1.38.2-D.7-3-panel-zaplanuj')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-D.8 zaczęty blok „po:” starym blokiem sprawy zostaje: oś bez przerywania, po zapisie w „Dziś” z własną godziną i timerem, „Cofnij” przywraca stary blok i „po:”', async () => {
  const at = runDayAt(hm(9, 40))
  const dataDir = tmp('d8')
  const { today } = seedAwake(
    dataDir,
    [own('x', hm(6), 180, 'Rano'), { ...own('old', hm(9), 30, 'Raport'), task: 't1' }, { id: 'B', categoryId: 'analiza', anchor: 'old', durationMin: 60, fixed: false, origin: 'user', name: 'Po raporcie' }],
    { at }
  )
  putRecord(dataDir, { ...newTask('t1', at - 3600_000, today, { title: 'Raport', list: 'today', estimateMin: 30 })!, day: today, block: 'old', state: 'planned' })
  seedLog(dataDir, today, [startEv('B', at - 10 * 60_000, { categoryId: 'analiza', durationMin: 60 })])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('block-B')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-B')).toHaveAttribute('data-current', 'true', { timeout: 15_000 })
      await openBlock(page.getByTestId('block-B'))
      await expect(page.getByTestId('block-anchor')).toBeVisible()
      test.info().annotations.push({ type: 'D.8 panel przed', description: (await page.getByTestId('block-anchor').locator('option:checked').textContent()) ?? '' })
      await page.keyboard.press('Escape')
      await shot(page, '1.38.2-D.8-1-przed-dzis')
      await page.getByTestId('nav-requests').click()
      const row = page.locator('[data-testid="case-row"][data-case="t1"]')
      await expect(row).toBeVisible({ timeout: 15_000 })
      await row.getByTestId('case-plan-open').click()
      await expect(row.getByTestId('plan-axis')).toHaveAttribute('data-date', today, { timeout: 15_000 })
      await row.getByTestId('case-plan-start').fill('15:00')
      await row.getByTestId('case-plan-start').press('Enter')
      await expect(row.getByTestId('plan-axis-shadow')).toHaveAttribute('data-start', String(hm(15)), { timeout: 15_000 })
      // The old block goes (dashed); the begun B is not dashed – it stays.
      await expect(row.locator('[data-testid="plan-axis-block"][data-id="old"]')).toHaveAttribute('data-gone', 'true')
      const b = row.locator('[data-testid="plan-axis-block"][data-id="B"]')
      await expect(b).toHaveCount(1)
      await expect(b).not.toHaveAttribute('data-gone', 'true')
      await shot(page, '1.38.2-D.8-2-os-zaczety-nie-przerywany')
      await row.getByTestId('case-plan-save').click()
      const plan = () => blocksOf(dataDir, today).map((x) => ({ id: x.task ? `task:${x.task}` : x.id, start: x.startMin, anchor: x.anchor ?? null }))
      await expect.poll(() => plan().some((x) => x.id === 'task:t1' && x.start === hm(15)), { timeout: 15_000 }).toBe(true)
      const after = plan()
      test.info().annotations.push({ type: 'D.8 plik po zapisie', description: JSON.stringify(after) })
      expect(after.find((x) => x.id === 'B')).toEqual({ id: 'B', start: hm(9, 30), anchor: null })
      expect(after.some((x) => x.id === 'old')).toBe(false)
      expect(after.filter((x) => x.start === hm(9) && x.id.startsWith('task:')).length).toBe(0)
      const toast = page.getByRole('status').filter({ has: page.getByTestId('toast-action') }).last()
      await expect(toast).toBeVisible({ timeout: 15_000 })
      test.info().annotations.push({ type: 'D.8 dymek', description: (await toast.textContent()) ?? '' })
      // In „Dziś”: B still there and running, its panel with its own hour.
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('block-B')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-B')).toHaveAttribute('data-current', 'true', { timeout: 15_000 })
      expect(logged(dataDir, today).filter((e) => e.block === 'B' && e.k !== 'block.start').map((e) => e.k)).toEqual([])
      await openBlock(page.getByTestId('block-B'))
      await expect(page.getByTestId('block-start')).toHaveValue('09:30')
      await expect(page.getByTestId('block-anchor')).toHaveCount(0)
      await shot(page, '1.38.2-D.8-3-po-zapisie-wlasna-godzina')
      await page.keyboard.press('Escape')
      // „Cofnij” of the write's toast (if still on screen), else Ctrl+Z on „Sprawy”.
      const action = page.getByRole('status').getByTestId('toast-action').filter({ hasText: 'Cofnij' })
      if (await action.count()) await action.last().click()
      else {
        await page.getByTestId('nav-requests').click()
        await page.keyboard.press('Control+z')
      }
      const via = (await action.count()) ? 'dymek' : 'Ctrl+Z'
      await page.waitForTimeout(2500)
      test.info().annotations.push({ type: 'D.8 cofnięcie', description: `${via} · dymki: ${(await page.getByRole('status').allTextContents()).join(' | ')} · plik: ${JSON.stringify(plan())} · sprawa: ${readFileSync(join(dataDir, 'requests', 't1.json'), 'utf8')}` })
      await shot(page, '1.38.2-D.8-4a-po-cofnij-dymki')
      await expect.poll(() => blocksOf(dataDir, today).find((x) => x.id === 'old')?.startMin ?? null, { timeout: 15_000 }).toBe(hm(9))
      const undone = plan()
      test.info().annotations.push({ type: 'D.8 plik po Cofnij', description: JSON.stringify(undone) })
      expect(undone.find((x) => x.id === 'B')).toMatchObject({ anchor: 'old' })
      expect(undone.some((x) => x.id === 'task:t1' && x.start === hm(15))).toBe(false)
      await page.getByTestId('nav-today').click()
      await openBlock(page.getByTestId('block-B'))
      await expect(page.getByTestId('block-anchor')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-anchor').locator('option:checked')).toContainText('po: ')
      await expect(page.getByTestId('block-B')).toHaveAttribute('data-current', 'true', { timeout: 15_000 })
      await shot(page, '1.38.2-D.8-4-po-cofnij-po')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
