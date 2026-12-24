/**
 * A request straight from „Do Skrzynki” in the built app (D1122): „+ Prośba do kolejki” of the desktop bar opens the window „Do Skrzynki” with the
 * people's buttons (the window grows by their row), „Cofnij” under the field after the save; „Imię: treść” in the field of the window's bar and its
 * line with „Cofnij”. `RD_E2E_SHOTS=<folder>` keeps the screens in both modes of the look.
 */
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { runDayAt } from '../helpers/testClock'
import { dataOpen, launch, viewPage, withMainLog } from './app'
import { seedAwake } from './seedAwake'

const QUICK_TITLE = 'Regulated Day – Do Skrzynki'
const shots = process.env.RD_E2E_SHOTS

async function shot(main: Page, page: Page, name: string): Promise<void> {
  if (!shots) return
  for (const mode of ['dark', 'light'] as const) {
    await main.evaluate((theme) => window.rd.setPrefs({ theme }), mode)
    await expect(page.locator('html')).toHaveAttribute('data-theme', mode)
    await page.screenshot({ path: join(shots, `prosba-${name}-${mode}.png`) })
  }
}

/** The data folder of a day awake with two people (and an archived one). */
function seed(at: number): string {
  const dir = mkdtempSync(join(tmpdir(), 'rd-e2e-prosba-'))
  seedAwake(dir, [], { at })
  const rd = JSON.parse(readFileSync(join(dir, 'rd.json'), 'utf8')) as Record<string, unknown>
  writeFileSync(join(dir, 'rd.json'), JSON.stringify({ ...rd, people: [{ id: 'ola', name: 'Ola', archived: false }, { id: 'marek', name: 'Marek', archived: false }] }))
  return dir
}

const sprawy = (dir: string): Array<Record<string, unknown>> => {
  try {
    return readdirSync(join(dir, 'requests'))
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(join(dir, 'requests', f), 'utf8')) as Record<string, unknown>)
  } catch {
    return []
  }
}

const quickBounds = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }, title) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === title)!
    return { visible: w.isVisible(), height: w.getBounds().height }
  }, QUICK_TITLE)

async function quickPage(app: ElectronApplication): Promise<Page> {
  for (let i = 0; i < 200; i++) {
    for (const p of app.windows()) if ((await p.evaluate(() => document.documentElement.dataset.view).catch(() => null)) === 'quick') return p
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('Okno „Do Skrzynki” nie pojawiło się.')
}

/** Every element whole inside its window, no word of it cut. */
async function whole(page: Page, ids: string[]): Promise<void> {
  for (const id of ids) {
    const found = await page.getByTestId(id).evaluate((e) => {
      const r = e.getBoundingClientRect()
      return { inside: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5, cut: [e, ...e.querySelectorAll('*')].some((c) => getComputedStyle(c).overflowX !== 'visible' && c.scrollWidth > c.clientWidth + 1) }
    })
    expect([id, found]).toEqual([id, { inside: true, cut: false }])
  }
}

test('„+ Prośba do kolejki” paska pulpitu otwiera „Do Skrzynki” z przyciskami osób; „Cofnij” po zapisie; „Ola: …” w polu paska', async () => {
  const at = runDayAt()
  const dataDir = seed(at)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await dataOpen(page)
      const desktop = await viewPage(app, 'bar')
      await desktop.getByTestId('bar-group-more').click()
      await desktop.getByTestId('bar-group-request').click()
      await desktop.getByTestId('bar-request-queue').click()
      await expect.poll(async () => (await quickBounds(app)).visible).toBe(true)
      const quick = await quickPage(app)
      await expect(quick.getByTestId('quick-preview')).toHaveText('Prośba: bez osoby')
      await expect(quick.getByTestId('quick-people').locator('button')).toHaveText(['Ola', 'Marek', 'bez osoby'])
      // The window grew by the row of buttons; „Sprawy” was not opened.
      await expect.poll(async () => (await quickBounds(app)).height).toBeGreaterThan(92)
      await expect(page.getByTestId('case-new')).toHaveCount(0)
      const field = quick.getByTestId('quick-title')
      await expect(field).toBeFocused()
      await field.fill('sprawdzić umowę 10m @jutro')
      await quick.getByTestId('quick-person-ola').click()
      await expect(field).toHaveValue('Ola: sprawdzić umowę 10m @jutro')
      await expect(quick.getByTestId('quick-preview')).toHaveText('Prośba: Ola · Wykonać: jutro · 10 min')
      await whole(quick, ['quick-title', 'quick-preview', 'quick-people'])
      await shot(page, quick, 'okienko-przed')
      await field.press('Enter')
      await expect(quick.getByTestId('quick-list-text')).toHaveText('Dodano prośbę: Ola – sprawdzić umowę')
      await expect.poll(() => sprawy(dataDir).map((r) => [r.kind, r.person, r.note, r.estimateMin])).toEqual([['request', 'ola', 'sprawdzić umowę', 10]])
      // It stays with its „Cofnij” (no hiding half a second later), at its usual height again.
      await expect.poll(() => quickBounds(app)).toEqual({ visible: true, height: 92 })
      await whole(quick, ['quick-list'])
      await shot(page, quick, 'okienko-po')
      await quick.getByTestId('quick-undo').click()
      await expect.poll(() => sprawy(dataDir)).toEqual([])
      // The window stays a request's for the next one; the chosen button pressed again makes it a task.
      await field.fill('rower')
      await expect(quick.getByTestId('quick-preview')).toHaveText('Prośba: bez osoby')
      await expect.poll(async () => (await quickBounds(app)).height).toBeGreaterThan(92)
      await quick.getByTestId('quick-person-none').click()
      await expect(quick.getByTestId('quick-people')).toHaveCount(0)
      await expect.poll(async () => (await quickBounds(app)).height).toBe(92)
      await field.fill('')
      await field.press('Escape')

      // The field of the window's bar: the name at the start makes the request; the bar's line has „Cofnij”.
      const bar = page.getByTestId('bar-main')
      await bar.getByTestId('bar-quick').click()
      await bar.getByTestId('bar-quick-title').fill('Marek: odebrać paczkę')
      await expect(bar.getByTestId('bar-quick-preview')).toHaveText('Prośba: Marek')
      await whole(page, ['bar-quick-preview', 'quick-people'])
      await shot(page, page, 'pasek-przed')
      await bar.getByTestId('bar-quick-title').press('Enter')
      await expect.poll(() => sprawy(dataDir).map((r) => [r.kind, r.person, r.note])).toEqual([['request', 'marek', 'odebrać paczkę']])
      await expect(bar.getByText('Dodano prośbę: Marek – odebrać paczkę')).toBeVisible()
      await shot(page, page, 'pasek-po')

      // The icon's panel: „+ Prośba do kolejki” unfolds the field there.
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await panel.getByTestId('bar-group-more').click()
      await panel.getByTestId('bar-group-request').click()
      await panel.getByTestId('bar-request-queue').click()
      await expect(panel.getByTestId('bar-quick-title')).toBeFocused()
      await expect(panel.getByTestId('quick-people')).toBeVisible()
      await shot(page, panel, 'panel')
      await whole(panel, ['bar-quick-field'])

      // „Odcinam się”: the field works there too – its request stands in the bar with „Cofnij”.
      await bar.getByTestId('bar-group-more').click()
      await bar.getByTestId('bar-cut-off').click()
      await expect(bar).toHaveAttribute('data-hidden', 'on')
      await bar.getByTestId('bar-group-request').click()
      await bar.getByTestId('bar-request-queue').click()
      await bar.getByTestId('bar-quick-title').fill('Ola: klucze')
      await bar.getByTestId('bar-quick-title').press('Enter')
      const added = bar.locator('[data-testid^="bar-line-clickUndo:request:"]')
      await expect(added).toContainText('Dodano prośbę: Ola – klucze')
      await shot(page, page, 'odcinam-sie')
      await added.getByRole('button', { name: 'Cofnij' }).click()
      await expect.poll(() => sprawy(dataDir).map((r) => r.note)).toEqual(['odebrać paczkę'])
      await expect(added).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
