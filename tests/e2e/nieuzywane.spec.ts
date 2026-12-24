/**
 * D1130: „Czego nie używasz?” in Ustawienia → Moduły. A tick is a function you see; taken off, the function is gone from the whole window and from every bar
 * at once – the side menu (the other screens keep their digits), „Sprawy”, „Tydzień”, the morning plan, „⋯” – with the data untouched; Ctrl K with
 * its name leads back to the list, and ticked again it all returns.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { FEATURES } from '../../src/shared/model/features'
import { launch, viewPage, withMainLog } from './app'
import { seedMorning } from './morningSeed'
import { seedAwake } from './seedAwake'

/** A folder for the pictures (the review of a change of the look); empty – none. */
const SHOTS = process.env.RD_SHOTS ?? ''
const shot = async (page: Page, name: string, clip?: string) => {
  if (!SHOTS) return
  await page.evaluate(() => document.fonts.ready.then(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)))))
  await (clip ? page.getByTestId(clip).screenshot({ path: join(SHOTS, `${name}.png`) }) : page.screenshot({ path: join(SHOTS, `${name}.png`) }))
}
const theme = async (page: Page, mode: 'dark' | 'light') => {
  await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' })
  await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(mode)
}
const MENU = ['routines', 'room', 'stats'] as const

test('odznaczone funkcje znikają z okna i pasków, dane zostają, Ctrl K prowadzi z powrotem do listy (D1130)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-nieuzywane-'))
  const { at } = seedMorning(dataDir, { hour: 7 * 60, days: false, goals: true })
  const features = () => (JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')) as { general?: { features?: Record<string, boolean> } }).general?.features ?? {}
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      const menu = (id: string) => page.getByTestId(`nav-${id}`)
      await expect(page.locator('[data-morning-row="goals"]')).toBeVisible({ timeout: 30_000 })
      const digits = await page.locator('nav [data-testid^="nav-"]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-testid'), e.textContent]))
      // The desktop's bar: „Ocena puli ▸” under „⋯”.
      const bar = await viewPage(app, 'bar')
      await bar.getByTestId('bar-group-more').click()
      await expect(bar.getByTestId('bar-group-assess')).toBeVisible()

      await page.getByTestId('nav-settings').click()
      const list = page.getByTestId('settings-features')
      await list.scrollIntoViewIfNeeded()
      for (const id of FEATURES) await expect(page.getByTestId(`feature-${id}`)).toBeChecked()
      // The tick follows the saved setting (as every switch of the page), so a click and then its state – not `uncheck`.
      const set = async (id: string, on: boolean) => {
        const box = page.getByTestId(`feature-${id}`)
        if ((await box.isChecked()) !== on) await box.click()
        await expect(box).toBeChecked({ checked: on })
      }
      for (const id of ['room', 'matrix']) await set(id, false)
      await expect(menu('room')).toHaveCount(0)
      for (const mode of ['dark', 'light'] as const) {
        if (!SHOTS) continue
        await theme(page, mode)
        await shot(page, `pc-lista-${mode}`, 'settings-modules')
        await shot(page, `pc-okno-${mode}`)
      }
      for (const id of FEATURES) await set(id, false)
      await expect.poll(features, { timeout: 15_000 }).toEqual(Object.fromEntries(FEATURES.map((id) => [id, false])))

      // The menu: three screens fewer, every other one with the digit it had (R16); the digit of a hidden one does nothing.
      for (const id of MENU) await expect(menu(id)).toHaveCount(0)
      const left = await page.locator('nav [data-testid^="nav-"]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-testid'), e.textContent]))
      expect(left).toEqual(digits.filter(([id]) => !MENU.some((m) => id === `nav-${m}`)))
      for (const [id, text] of digits) {
        const digit = /(\d)$/.exec(text ?? '')?.[1]
        if (digit && MENU.some((m) => id === `nav-${m}`)) await page.keyboard.press(`Control+${digit}`)
      }
      await expect(page.getByTestId('settings-features')).toBeVisible()

      // „Sprawy” without the matrix, „Tydzień” without the goals, „Dziś” without the row of the goals; „⋯” of the bar without „Ocena puli ▸”.
      await menu('requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      await expect(page.getByTestId('requests')).not.toContainText('Macierz')
      await shot(page, 'pc-sprawy-bez-macierzy')
      await menu('week').click()
      await expect(page.getByTestId('week-title')).toBeVisible()
      await expect(page.getByTestId('goals-panel')).toHaveCount(0)
      await menu('today').click()
      await expect(page.getByTestId('morning-plan')).toBeVisible()
      await expect(page.locator('[data-morning-row="goals"]')).toHaveCount(0)
      await shot(page, 'pc-dzis-schowane')
      await expect(bar.getByTestId('bar-group-assess')).toHaveCount(0, { timeout: 15_000 })
      if (!(await bar.getByTestId('bar-more-actions').isVisible())) await bar.getByTestId('bar-group-more').click()
      await expect(bar.getByTestId('bar-signals')).toBeVisible()
      await expect(bar.getByTestId('bar-group-assess')).toHaveCount(0)

      // Ctrl K with the name of a hidden function leads to the list; its words change it at once.
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('macierz')
      await expect(page.getByTestId('search').locator('[aria-selected="true"]')).toContainText('ukryte · włączysz w ustawieniach · Moduły')
      await shot(page, 'pc-ctrl-k-macierz')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('field-feature-matrix')).toBeInViewport()
      await expect(page.getByTestId('field-feature-matrix')).toHaveAttribute('data-found', /.*/)
      await shot(page, 'pc-znalezione')
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('włącz pokój')
      await page.keyboard.press('Enter')
      await expect(menu('room')).toBeVisible()
      await expect(page.getByTestId('feature-room')).toBeChecked()

      // Ticked again – everything is back, also the row of the goals and „Ocena puli ▸”.
      for (const id of FEATURES) await set(id, true)
      await expect.poll(() => page.locator('nav [data-testid^="nav-"]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-testid'), e.textContent]))).toEqual(digits)
      await menu('today').click()
      await expect(page.locator('[data-morning-row="goals"]')).toBeVisible()
      await expect(bar.getByTestId('bar-group-assess')).toBeVisible({ timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('okno na ekranie, który ktoś schował na innym urządzeniu, przechodzi do „Dziś”; ustawienie sprzed listy nic nie chowa (D1130)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-nieuzywane-'))
  const { at } = seedMorning(dataDir, { hour: 7 * 60, days: false })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.getByTestId('nav-stats').click()
      await expect(page.getByTestId('page-today')).toHaveCount(0)
      // Another device puts „Statystyki” away: its rd.json comes with OneDrive.
      const file = join(dataDir, 'rd.json')
      const raw = JSON.parse(readFileSync(file, 'utf8')) as { general?: object }
      writeFileSync(file, JSON.stringify({ ...raw, general: { ...raw.general, features: { stats: false } } }, null, 2))
      await expect(page.getByTestId('page-today')).toBeVisible({ timeout: 60_000 })
      await expect(page.getByTestId('nav-stats')).toHaveCount(0)
      await expect(page.getByTestId('nav-room')).toBeVisible()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('krok dopisany przy schowanych „Rutynach” nie zabiera kroków rutyny: po włączeniu wracają z odhaczeniem, a on stoi na końcu (D1130)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-nieuzywane-'))
  const { dayFile } = seedAwake(dataDir, [{ id: 'rut', categoryId: 'rutyny', startMin: 27 * 60, durationMin: 30, fixed: false, origin: 'user', routine: 'poranek' }])
  mkdirSync(join(dataDir, 'routines'), { recursive: true })
  const normal = [
    { id: 'a', name: 'Prysznic', min: 10 },
    { id: 'b', name: 'Śniadanie', min: 20 }
  ]
  writeFileSync(join(dataDir, 'routines', 'poranek.json'), JSON.stringify({ schema: 1, id: 'poranek', name: 'Poranek', archived: false, worse: [], normal }))
  const saved = () => (JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; steps?: Array<{ title: string }> }> }).blocks.find((b) => b.id === 'rut')?.steps?.map((s) => s.title)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      const tile = page.getByTestId('block-rut')
      const panel = page.getByTestId('block-steps')
      const titles = () => panel.getByTestId('step-title').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))
      const routines = async (on: boolean) => {
        await page.getByTestId('nav-settings').click()
        const box = page.getByTestId('feature-routines')
        await box.click()
        await expect(box).toBeChecked({ checked: on })
        await page.getByTestId('nav-today').click()
        if (!(await panel.isVisible())) await tile.click()
      }
      await expect(tile.getByTestId('steps-counter')).toHaveText('✓ 0/2', { timeout: 30_000 })
      await tile.click()
      await panel.getByTestId('step-tick').first().click()
      await expect(panel.getByTestId('steps-counter')).toHaveText('✓ 1 z 2')

      await routines(false)
      await expect.poll(titles).toEqual([])
      await expect(tile.getByTestId('steps-counter')).toHaveCount(0)
      await panel.getByTestId('step-add').fill('Leki')
      await panel.getByTestId('step-add').press('Enter')
      // You see the step you wrote; the file has the whole list.
      await expect.poll(titles).toEqual(['Leki'])
      await expect(tile.getByTestId('steps-counter')).toHaveText('✓ 0/1')
      await expect.poll(saved, { timeout: 15_000 }).toEqual(['Prysznic', 'Śniadanie', 'Leki'])
      await shot(page, 'pc-krok-przy-schowanych')

      await routines(true)
      await expect.poll(titles).toEqual(['Prysznic', 'Śniadanie', 'Leki'])
      await expect(panel.getByTestId('steps-counter')).toHaveText('✓ 1 z 3')
      await expect(tile.getByTestId('steps-counter')).toHaveText('✓ 1/3')
      await shot(page, 'pc-krok-po-wlaczeniu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
