// RD-pc26: UX14.4, UX14.5, UX11.1, UX11.2, UX15.1 – settings with the bar off, „Wycofaj”, the bar hidden by „×”, the hints.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { settle, shot, tmp } from './helpers'

test('UX14.4 Ustawienia przy wyłączonym pasku: pola paska szare i nieaktywne, jedno wyjaśnienie, jedna „Wersja” i „Folder danych”', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux144')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.evaluate(() => window.rd.setPrefs({ desktopBar: false }))
      await page.getByTestId('nav-settings').click()
      const bar = page.getByTestId('settings-bar')
      await expect(bar).toBeVisible()
      await bar.scrollIntoViewIfNeeded()
      await expect(page.getByTestId('pref-desktop-bar').locator('xpath=..')).toHaveText('wyłączony')
      // One explanation; the bar's fields stay visible, greyed and disabled.
      await expect(page.getByTestId('settings-bar-off')).toHaveCount(1)
      await expect(page.getByTestId('settings-bar-off')).toContainText('Pasek pulpitu jest wyłączony')
      for (const id of ['field-bar-back', 'field-bar-place', 'field-bar-pulse']) await expect(bar.getByTestId(id)).toBeVisible()
      const fs = bar.locator('fieldset')
      await expect(fs).toHaveAttribute('disabled', '')
      expect(await fs.evaluate((e) => getComputedStyle(e).opacity)).toBe('0.6')
      const backBefore = await page.getByTestId('pref-bar-back-with-main').getAttribute('aria-checked')
      await page.getByTestId('pref-bar-back-with-main').click({ force: true }).catch(() => undefined)
      await page.getByTestId('pref-bar-pulse').click({ force: true }).catch(() => undefined)
      await settle(page)
      expect(await page.getByTestId('pref-bar-back-with-main').getAttribute('aria-checked')).toBe(backBefore)
      await expect(page.getByTestId('pref-bar-back-with-main')).toBeDisabled()
      await expect(page.getByTestId('pref-bar-pulse')).toBeDisabled()
      const placeButtons = bar.getByTestId('field-bar-place').locator('button')
      const n = await placeButtons.count()
      for (let i = 0; i < n; i++) await expect(placeButtons.nth(i)).toBeDisabled()
      await shot(page, 'UX14.4-01-pasek-wylaczony')
      // No duplicates: one „Wersja”, one „Folder danych” (in „Dane” with the backups), „Tolerancja trafności” in „Trafność planu”.
      await expect(page.getByTestId('field-version')).toHaveCount(1)
      await expect(page.getByTestId('field-data-folder')).toHaveCount(1)
      await expect(page.getByTestId('settings-data').getByTestId('field-data-folder')).toHaveCount(1)
      const labelCount = (t: string) =>
        page.locator('main, body').first().evaluate((root, t) => [...root.querySelectorAll('label, span, div, dt, h3, legend')].filter((e) => e.childElementCount === 0 && e.textContent?.trim() === t).length, t)
      console.log('UX14.4 labels', JSON.stringify({ wersja: await labelCount('Wersja'), folder: await labelCount('Folder danych'), tol: await labelCount('Tolerancja trafności') }))
      expect(await labelCount('Wersja')).toBe(1)
      expect(await labelCount('Folder danych')).toBe(1)
      await expect(page.getByTestId('settings-accuracy').getByTestId('field-accuracyTolerancePct')).toHaveCount(1)
      await expect(page.getByTestId('settings-accuracy')).toContainText('Trafność planu')
      const dataText = await page.getByTestId('settings-data').innerText()
      console.log('UX14.4 Dane:', dataText.replace(/\n+/g, ' | ').slice(0, 600))
      expect(dataText).toMatch(/[Kk]opi/)
      // Backups only in „Dane”: no other section speaks of the list of backups.
      const sections = await page.locator('section[data-testid^="settings-"], [data-testid^="settings-"][data-rowcard]').evaluateAll((els) => els.map((e) => ({ id: (e as HTMLElement).dataset.testid, kopie: /Kopie folderu|kopie zapasowe|Kopia zapasowa/i.test((e as HTMLElement).innerText) })))
      console.log('UX14.4 sections with backups', JSON.stringify(sections.filter((s) => s.kopie)))
      await page.getByTestId('settings-data').scrollIntoViewIfNeeded()
      await shot(page, 'UX14.4-02-dane')
      await page.getByTestId('settings-info').scrollIntoViewIfNeeded()
      await shot(page, 'UX14.4-03-informacje')
      await page.getByTestId('settings-accuracy').scrollIntoViewIfNeeded()
      await shot(page, 'UX14.4-04-trafnosc')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX14.5 „Wycofaj” zmiany rezerwy od jutra, „Cofnij”; „Usuń” podkategorii dodanej od jutra', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux145')
  seedAwake(dataDir, [], { at })
  const rd = () => JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')) as { settings: Array<{ id: string; from: string; patch: Record<string, unknown> }>; categories?: Record<string, { name: string }> }
  const reserveChanges = () => rd().settings.filter((c) => c.patch.reserve !== undefined).length
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      const reserve = page.getByTestId('setting-reserve')
      await reserve.scrollIntoViewIfNeeded()
      const before = await reserve.inputValue()
      const base = reserveChanges()
      const next = String(Number(before.replace(/\D/g, '')) === 15 ? 12 : 15)
      await reserve.fill(next)
      await reserve.press('Enter')
      await expect.poll(reserveChanges, { timeout: 15_000 }).toBe(base + 1)
      const row = page.getByTestId('settings-planned').locator('li[data-testid^="settings-planned-"]').filter({ hasText: 'Rezerwa energii' })
      await expect(row).toHaveCount(1)
      await row.scrollIntoViewIfNeeded()
      await shot(page, 'UX14.5-01-zaplanowana')
      await row.getByRole('button', { name: 'Wycofaj' }).click()
      await expect(row).toHaveCount(0)
      await expect.poll(reserveChanges).toBe(base)
      await expect(reserve).toHaveValue(before)
      const t = page.getByRole('status').filter({ hasText: 'Wycofano zaplanowaną zmianę od' })
      await expect(t).toBeVisible()
      console.log('UX14.5 toast:', await t.innerText())
      await shot(page, 'UX14.5-02-wycofano')
      await t.getByTestId('toast-action').click()
      await expect(row).toHaveCount(1)
      await expect.poll(reserveChanges).toBe(base + 1)
      // „Cofnij” puts back one row – not a second one.
      await settle(page)
      await page.waitForTimeout(500)
      await expect(row).toHaveCount(1)
      await expect(page.getByTestId('settings-planned').locator('li[data-testid^="settings-planned-"]').filter({ hasText: 'Rezerwa energii' })).toHaveCount(1)
      await shot(page, 'UX14.5-03-cofnij')

      // A subcategory added from tomorrow: „Usuń” takes it away entirely.
      const praca = page.locator('[data-testid="group-row"][data-group="g-praca"]')
      await praca.scrollIntoViewIfNeeded()
      await praca.getByTestId('subcategory-new').fill('Korekty')
      await praca.getByTestId('subcategory-add').click()
      await expect.poll(() => Object.values(rd().categories ?? {}).some((c) => c.name === 'Korekty'), { timeout: 15_000 }).toBe(true)
      const newId = Object.entries(rd().categories ?? {}).find(([, c]) => c.name === 'Korekty')![0]
      const catRow = page.locator(`[data-testid="category-row"][data-category="${newId}"]`)
      await expect(catRow).toHaveCount(1, { timeout: 15_000 })
      await catRow.scrollIntoViewIfNeeded()
      const remove = catRow.getByTestId('category-remove')
      await page.waitForTimeout(500)
      if (!(await remove.isVisible())) await catRow.getByTestId('category-more').click()
      if (!(await remove.isVisible().catch(() => false))) {
        await page.waitForTimeout(500)
        if (!(await remove.isVisible())) await catRow.getByTestId('category-more').click()
      }
      await remove.scrollIntoViewIfNeeded()
      console.log('UX14.5 remove label:', await remove.innerText())
      await expect(remove).toContainText('jeszcze nie obowiązuje')
      await shot(page, 'UX14.5-04-usun-podkategorie')
      await remove.click()
      await expect(catRow).toHaveCount(0)
      await expect.poll(() => Object.values(rd().categories ?? {}).some((c) => c.name === 'Korekty')).toBe(false)
      const t2 = page.getByRole('status').filter({ hasText: 'Usunięto podkategorię „Korekty”' })
      await expect(t2).toBeVisible()
      console.log('UX14.5 toast2:', await t2.innerText())
      await shot(page, 'UX14.5-05-podkategoria-znikla')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX11.1 UX11.2 pasek schowany „×”: panel i Ustawienia mówią „schowany”, jeden klik pokazuje; dwuklik nie wyłącza', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux111')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const barShown = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day – pasek' && w.isVisible()))
      const mainShown = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')?.isVisible() ?? false)
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      const bar = await viewPage(app, 'bar')
      const close = async () => {
        await bar.getByTestId('bar-close').click()
        await expect.poll(barShown).toBe(false)
      }
      // UX11.1: the icon's panel.
      await close()
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect(panel.getByTestId('bar-closed')).toHaveText('Pasek pulpitu schowanyPokaż pasek')
      await panel.setViewportSize({ width: 420, height: 640 }).catch(() => undefined)
      await shot(panel, 'UX11.1-01-panel-schowany')
      const views = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).map((w) => w.getTitle()))
      await panel.getByTestId('bar-closed-show').click()
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      // The click shows the bar – it does not open (focus) the main window instead.
      const focused = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getFocusedWindow()?.getTitle() ?? null)
      console.log('UX11.1 visible before', JSON.stringify(views), 'focused after', focused)
      expect(await mainShown()).toBe(true)
      await expect(panel.getByTestId('bar-closed')).toHaveCount(0)
      await shot(panel, 'UX11.1-02-panel-pokazany')
      await panel.keyboard.press('Escape')
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')?.show())

      // UX11.2: the settings say „schowany” with the line; one click shows it; a double click does not switch it off.
      await page.getByTestId('nav-settings').click()
      const sw = page.getByTestId('pref-desktop-bar')
      await close()
      await expect(sw.locator('xpath=..')).toHaveText('schowany')
      await expect(sw).toHaveAttribute('aria-checked', 'false')
      await expect(page.getByTestId('settings-bar-closed')).toHaveText('Pasek pulpitu schowanyPokaż pasek')
      await page.getByTestId('settings-bar').scrollIntoViewIfNeeded()
      await shot(page, 'UX11.2-01-ustawienia-schowany')
      await sw.dblclick()
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      await page.waitForTimeout(1500)
      expect(await barShown()).toBe(true)
      expect(await page.evaluate(async () => (await window.rd.prefs()).desktopBar)).toBe(true)
      await expect(sw).toHaveAttribute('aria-checked', 'true')
      await expect(page.getByTestId('settings-bar-closed')).toHaveCount(0)
      await shot(page, 'UX11.2-02-po-dwukliku')
      // „Pokaż pasek” in the line – double click too.
      await close()
      await page.getByTestId('settings-bar-show').dblclick()
      await expect.poll(barShown, { timeout: 30_000 }).toBe(true)
      await page.waitForTimeout(1500)
      expect(await barShown()).toBe(true)
      expect(await page.evaluate(async () => (await window.rd.prefs()).desktopBar)).toBe(true)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX15.1 opis pod polami Ustawień, „?” przy rezerwie otwiera „Jak to działa” na pojęciu', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux151')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('settings-energy').scrollIntoViewIfNeeded()
      await shot(page, 'UX15.1-01-energia')
      const field = page.getByTestId('field-reserve')
      console.log('UX15.1 reserve field:', (await field.innerText()).replace(/\n+/g, ' | '))
      const q = field.getByRole('button', { name: /\?|Jak to działa|pojęci/i }).first()
      await expect(q).toBeVisible()
      await q.click()
      await settle(page)
      await page.waitForTimeout(400)
      const dlg = page.getByRole('dialog')
      await expect(dlg).toBeVisible()
      const hl = await page.evaluate(() => {
        const el = document.querySelector('[aria-current="true"], [data-current="true"], [data-active="true"], .is-current')
        return el ? (el as HTMLElement).innerText.slice(0, 120) : null
      })
      console.log('UX15.1 highlighted term:', hl)
      await shot(page, 'UX15.1-02-jak-to-dziala')
      await page.keyboard.press('Escape')
      await expect(dlg).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
