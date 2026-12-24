/**
 * D1081: the palette's actions (Ctrl K) on the block running or selected – „Skończyłem: X” of the block started in the panel ends it as the panel's button does
 * (the bar's line „Skończono: X · Cofnij”), „Przenieś X na jutro” of the block selected on the axis moves it as the menu's „Przenieś na dzień…” does (the day's line
 * „Przeniesiono 1 blok · Cofnij”, its „Cofnij” brings it back); the actions stand on top of an empty field and are found by typing.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { runDayAt, TEST_MINUTE } from '../helpers/testClock'
import { launch, viewPage, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('Ctrl K → „Skończyłem: X” kończy trwający blok jak przycisk panelu: linia „Skończono: X · Cofnij” w pasku', async () => {
  // The app's clock at 15:00 (ZT1): the block of 2 h from a few minutes ago ends before 04:00 (the night's quiet has no „Skończyłem” – the bedtime 03:59).
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-palette-finish-'))
  const now = runDayAt()
  const startMin = Math.floor((TEST_MINUTE - 10) / 5) * 5
  seedAwake(dataDir, [{ id: 'p', categoryId: 'inne', startMin, durationMin: 120, fixed: false, name: 'Pisanie' }], { at: now })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-p').click()
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-finish')).toHaveText('Skończyłem: Pisanie', { timeout: 15_000 })
      // Another screen: the action does not need „Dziś”.
      await page.getByTestId('nav-calendar').click()
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search')).toBeVisible()
      // On top of the empty field, before the commands.
      const first = page.getByTestId('search-hit').first()
      await expect(first).toHaveAttribute('data-kind', 'action')
      await expect(first).toContainText('Skończyłem: Pisanie')
      await expect(page.getByTestId('search-head').first()).toHaveText('Działania')
      // Found by typing as well.
      await page.getByTestId('search-input').fill('skoń')
      await expect(page.locator('[data-testid="search-hit"][data-kind="action"]')).toHaveCount(1)
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('search')).toHaveCount(0)
      await expect(page.locator('[data-testid^="bar-line-clickUndo:finished:"]')).toContainText('Skończono: Pisanie', { timeout: 15_000 })
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).block), { timeout: 15_000 }).toBeNull()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Ctrl K → „Przenieś X na jutro” przenosi zaznaczony blok jak menu: „Przeniesiono 1 blok · Cofnij”, „Cofnij” przywraca', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-palette-move-'))
  // A block gone by, not begun (04:05; the app's clock at 15:00 – ZT1): the menu moves it to another day as well.
  const now = runDayAt()
  seedAwake(dataDir, [{ id: 'm', categoryId: 'inne', startMin: 4 * 60 + 5, durationMin: 30, fixed: false, name: 'Rachunki' }], { at: now })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Nothing selected: no action of a block.
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search-hit').first()).not.toHaveAttribute('data-kind', 'action')
      await page.keyboard.press('Escape')
      await page.getByTestId('block-m').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('jutro')
      const action = page.locator('[data-testid="search-hit"][data-kind="action"]')
      await expect(action).toHaveCount(1)
      await expect(action).toContainText('Przenieś Rachunki na jutro')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('search')).toHaveCount(0)
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText('Przeniesiono 1 blok', { timeout: 15_000 })
      await expect(page.getByTestId('block-m')).toHaveCount(0)
      await page.getByTestId('group-line-today-undo').click()
      await expect(page.getByTestId('block-m')).toBeVisible({ timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Ctrl K → „Zatwierdź plan” dopiero na kroku planu (po celach i check-inie) i zatwierdza jak przycisk „Zatwierdź” karty', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-palette-approve-'))
  // A work block at 03:00 of the night after – still to come (the app's clock at 15:00 – ZT1) – proposes the boundary.
  const now = runDayAt()
  seedAwake(dataDir, [{ id: 'late', categoryId: 'inne', startMin: 27 * 60, durationMin: 30, fixed: false, name: 'Późny' }], { at: now })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      const actions = page.locator('[data-testid="search-hit"][data-kind="action"]')
      // On Monday „Strona B tygodnia” comes first (the pinned hour keeps the real date's weekday – ZT2).
      if (await page.getByTestId('side-b').isVisible()) {
        await page.getByTestId('side-b-done').click()
        await expect(page.getByTestId('side-b')).toHaveCount(0)
      }
      // The card is on its goals / check-in step: no „Zatwierdź” in it, none in the palette.
      if (await page.getByTestId('goals-skip').isVisible()) {
        await page.keyboard.press('Control+k')
        await page.getByTestId('search-input').fill('zatw')
        await expect(page.getByTestId('search-empty').or(page.getByTestId('search-hit').first())).toBeVisible()
        await expect(actions).toHaveCount(0)
        await page.keyboard.press('Escape')
        await page.getByTestId('goals-skip').click()
      }
      if (await page.getByTestId('checkin-unfold').isVisible()) {
        await page.getByTestId('checkin-unfold').click()
        await page.getByTestId('checkin-skip').click()
      }
      await expect(page.getByTestId('morning-approve')).toBeVisible()
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search-hit').first()).toContainText('Zatwierdź plan')
      await expect(page.getByTestId('search-hit').first()).toHaveAttribute('data-kind', 'action')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('search')).toHaveCount(0)
      await expect(page.getByTestId('boundary')).toContainText('Plan zatwierdzony', { timeout: 15_000 })
      await expect(page.getByTestId('morning-approve')).toHaveCount(0)
      // Approved – the action is gone.
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('zatw')
      await expect(actions).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Ctrl K → „pokaż pasek” (D1124) pokazuje pasek schowany „×”, a „Cofnij” chowa go z powrotem; ustawienie zostaje włączone', async () => {
  const { app, page, userData, errors } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      const barShown = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – pasek' && w.isVisible()))
      const state = () => page.evaluate(async () => [(await window.rd.prefs()).desktopBar, (await window.rd.widget()).barClosed, (await window.rd.prefs()).hideFromCapture])
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      const [, , capture] = await state()
      await (await viewPage(app, 'bar')).getByTestId('bar-close').click()
      await expect.poll(barShown).toBe(false)
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('pokaż pasek')
      const selected = page.locator('[data-testid="search-hit"][aria-selected="true"]')
      await expect(selected).toContainText('Włącz „Pasek pulpitu”')
      await expect(selected).toContainText('teraz schowany')
      await page.keyboard.press('Enter')
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      await expect(page.getByTestId('toast').filter({ hasText: '„Pasek pulpitu”: włączony.' })).toBeVisible()
      await page.getByTestId('toast-action').click()
      await expect.poll(barShown).toBe(false)
      expect(await state()).toEqual([true, true, capture])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
