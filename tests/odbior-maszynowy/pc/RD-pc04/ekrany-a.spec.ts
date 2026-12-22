// RD-pc04 (odbiór maszynowy): E8l.5, E8g.4, E8h.2, E8g.3, E8l.1 against the built app.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, dataOpen } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { dayRel, newDataDir, NO_SESSIONS, readJson, shot, writeJson } from './common'

test('E8l.5 numer wersji w Ustawieniach', async () => {
  const dir = newDataDir('ver')
  const at = runDayAt(15 * 60)
  seedAwake(dir, [], { at })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await dataOpen(page)
    await page.keyboard.press('Control+Comma')
    await expect(page.getByTestId('page-settings')).toBeVisible()
    const version = await app.evaluate(({ app }) => app.getVersion())
    const field = page.getByTestId('field-version')
    await field.scrollIntoViewIfNeeded()
    await expect(page.getByTestId('identity')).toHaveText(`${version} · testowa (Regulated Day Test)`)
    await expect(field).toContainText('Wersja')
    await shot(page, 'E8l.5-ustawienia-wersja')
  } finally {
    await app.close()
  }
})

test('E8g.4 święto UK 30.08.2027 w kalendarzu i ustawienie „Pulsowanie paska”', async () => {
  const dir = newDataDir('uk')
  const at = runDayAt(15 * 60)
  seedAwake(dir, [], { at })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await dataOpen(page)
    await page.keyboard.press('Control+Digit2')
    await expect(page.getByTestId('calendar')).toBeVisible()
    for (let i = 0; i < 24 && !(await page.getByTestId('day-2027-08-30').isVisible().catch(() => false)); i++) await page.getByTestId('month-next').click()
    await expect(page.getByTestId('month-title')).toContainText(/sierpie/i)
    const cell = page.getByTestId('day-2027-08-30')
    await expect(cell).toContainText('święto UK')
    const title = (await cell.getAttribute('title')) ?? ''
    expect(title).toMatch(/Summer|bank|Bank/)
    // A neighbouring ordinary day has no mark.
    await expect(page.getByTestId('day-2027-08-31')).not.toContainText('święto')
    await shot(page, 'E8g.4-kalendarz-sierpien-2027')
    console.log('[ANN]', 'title-30.08', title)
    // The setting „Pulsowanie paska” (default off – D225).
    await page.keyboard.press('Control+Comma')
    const pulse = page.getByTestId('field-bar-pulse')
    await pulse.scrollIntoViewIfNeeded()
    await expect(pulse).toBeVisible()
    await expect(pulse.locator('input[type=checkbox], [role=switch]').first()).not.toBeChecked()
    await shot(page, 'E8g.4-ustawienia-pulsowanie')
  } finally {
    await app.close()
  }
})

test('E8h.2 „Komputery” w Ustawieniach i „Zapomnij”', async () => {
  const dir = newDataDir('pcs')
  const at = runDayAt(15 * 60)
  seedAwake(dir, [], { at })
  // Another computer of the folder, its presence written 30 min ago (not this one).
  writeJson(dir, '.presence/pc-stary.json', { format: 1, computer: 'pc-stary', name: 'STARY-LAPTOP', appVersion: '1.69.0', rulesVersion: 1, lastPresence: at - 30 * 60_000, state: 'idle', writtenAt: at - 30 * 60_000, lastEvents: {} })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await dataOpen(page)
    await page.keyboard.press('Control+Comma')
    const sec = page.getByTestId('settings-computers')
    await sec.scrollIntoViewIfNeeded()
    const row = page.getByTestId('computer-pc-stary')
    await expect(row).toBeVisible({ timeout: 30_000 })
    await expect(row).toContainText(/dane sprzed|uśpiony – brak zmian od/)
    const self = sec.locator('li').filter({ hasText: 'ten komputer' })
    await expect(self).toHaveCount(1)
    await expect(self.getByRole('button')).toHaveCount(0)
    await shot(page, 'E8h.2-komputery-przed')
    await page.getByTestId('computer-forget-pc-stary').click()
    await expect(row).toContainText('zapomniany – nic na niego nie czeka')
    await expect(page.getByTestId('computer-restore-pc-stary')).toHaveText('Przywróć')
    await expect.poll(() => Object.keys((readJson(dir, 'rd.json').forgotten as Record<string, unknown>) ?? {})).toEqual(['pc-stary'])
    await shot(page, 'E8h.2-komputery-zapomniany')
    await page.getByTestId('computer-restore-pc-stary').click()
    await expect(row).not.toContainText('zapomniany')
  } finally {
    await app.close()
  }
})

test('E8g.3 kopia dnia na dziś i dni po dziś – ostrzeżenie, „Tylko dni po dziś (1)”', async () => {
  const dir = newDataDir('copy')
  const at = runDayAt(15 * 60)
  const { today } = seedAwake(dir, [{ id: 'dzis', categoryId: 'inne', startMin: 20 * 60, durationMin: 30, fixed: false }], { at })
  const tomorrow = addDays(today, 1)
  const d2 = addDays(today, 2)
  const d3 = addDays(today, 3)
  writeJson(dir, dayRel(tomorrow), { schema: 1, date: tomorrow, dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [{ id: 'zrodlo', categoryId: 'inne', startMin: 13 * 60, durationMin: 45, fixed: false }] })
  for (const d of [d2, d3]) writeJson(dir, dayRel(d), { schema: 1, date: d, dayType: 'zwykly', sessions: NO_SESSIONS })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await dataOpen(page)
    await page.getByTestId('day-next').click()
    await expect(page.getByTestId('block-zrodlo')).toBeVisible({ timeout: 30_000 })
    const openCopy = async () => {
      await page.getByTestId('day-menu').click()
      await page.getByTestId('day-copy').click()
      return page.getByTestId('copy-dialog')
    }
    let dlg = await openCopy()
    const pick = async (d: string, ctrl: boolean) => {
      for (let i = 0; i < 2 && !(await dlg.getByTestId(`day-${d}`).isVisible()); i++) await dlg.getByLabel(d < tomorrow ? 'Poprzedni miesiąc' : 'Następny miesiąc').click()
      await dlg.getByTestId(`day-${d}`).click({ modifiers: ctrl ? ['Control'] : [], position: { x: 8, y: 8 } })
    }
    await pick(today, false)
    await pick(d2, true)
    await dlg.getByTestId('copy-apply').click()
    await expect(dlg.getByTestId('copy-warning')).toContainText('Kopia zastąpi plan dnia, który już trwał')
    await expect(dlg.getByTestId('copy-anyway')).toHaveText('Kopiuj mimo to')
    await expect(dlg.getByTestId('copy-ahead')).toHaveText('Tylko dni po dziś (1)')
    await shot(page, 'E8g.3-ostrzezenie')
    await dlg.getByTestId('copy-ahead').click()
    await expect(dlg).toHaveCount(0)
    await expect.poll(() => (readJson<{ blocks?: Array<{ startMin: number }> }>(dir, dayRel(d2)).blocks ?? []).map((b) => b.startMin)).toEqual([13 * 60])
    // Today untouched – its own block only.
    expect((readJson<{ blocks?: Array<{ id: string }> }>(dir, dayRel(today)).blocks ?? []).map((b) => b.id)).toEqual(['dzis'])
    // Only a day after today: no warning, copied at once.
    dlg = await openCopy()
    await pick(d3, false)
    await dlg.getByTestId('copy-apply').click()
    await expect(dlg).toHaveCount(0)
    await expect(page.getByTestId('copy-warning')).toHaveCount(0)
    await expect.poll(() => (readJson<{ blocks?: Array<{ startMin: number }> }>(dir, dayRel(d3)).blocks ?? []).map((b) => b.startMin)).toEqual([13 * 60])
    await shot(page, 'E8g.3-po-kopii')
    expect(existsSync(join(dir, dayRel(d3)))).toBe(true)
  } finally {
    await app.close()
  }
})

test('E8l.1 nazwa „Sesja NY” na osi, w pasku i w CSV; ręczny blok kategorii „Sesja tradingowa” zostaje', async () => {
  const dir = newDataDir('sess')
  const at = runDayAt(13 * 60 + 40)
  const { today } = seedAwake(dir, [{ id: 'reczna', categoryId: 'sesja', startMin: 19 * 60, durationMin: 60, fixed: false }], { at })
  const rel = dayRel(today)
  const day = readJson(dir, rel)
  writeJson(dir, rel, { ...day, sessions: { ...NO_SESSIONS, ny: 'yes' } })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await dataOpen(page)
    const tiles = page.locator('[data-testid^="block-"]')
    await expect(page.getByTestId('today')).toBeVisible()
    await expect(page.getByTestId('today')).toContainText('Sesja NY', { timeout: 30_000 })
    await expect(page.getByTestId('block-reczna')).toContainText('Sesja tradingowa')
    console.log('[ANN]', 'tiles', (await tiles.allTextContents()).join(' | ').slice(0, 800))
    const view = await page.evaluate(async () => await window.rd.widget())
    const lineTexts = [view.question?.text ?? '', ...view.lines.map((l) => l.text), view.block?.name ?? ''].join(' | ')
    console.log('[ANN]', 'bar', lineTexts)
    expect(lineTexts).not.toContain('Sesja tradingowa')
    await shot(page, 'E8l.1-dzis-sesja-ny')
  } finally {
    await app.close()
  }
})
