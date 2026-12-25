/**
 * „Podobne z przeszłości” in the built app (D1120, D1121): a new block is offered what you added before (six before typing, a list from two
 * letters, Enter without a choice as before), a new task the subcategory and length of a similar one (Tab takes it; a word in the title wins) –
 * the same in „Dziś”, „Szablony”, „Tydzień”, „Sprawy”, „Do Skrzynki” and the icon's panel. `RD_E2E_SHOTS=<folder>` keeps the screens in both modes.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { dayFileFrom } from '../../src/shared/model/plan'
import { addDays } from '../../src/shared/time/zone'
import { dataOpen, launch, viewPage, withMainLog } from './app'
import { seedAwake, seedPlainDay } from './seedAwake'

const QUICK_TITLE = 'Regulated Day – Do Skrzynki'
const shots = process.env.RD_E2E_SHOTS
/** The screen in both modes of the look – this computer's choice of „Wygląd”, set from the main window. */
async function shot(main: Page, page: Page, name: string): Promise<void> {
  if (!shots) return
  for (const mode of ['dark', 'light'] as const) {
    await main.evaluate((theme) => window.rd.setPrefs({ theme }), mode)
    await expect(page.locator('html')).toHaveAttribute('data-theme', mode)
    await page.screenshot({ path: join(shots, `podobne-${name}-${mode}.png`) })
  }
}

const json = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value))
}

/** Twelve days of blocks added by hand and one task „Analiza wykresów” (Analiza, 15 min). */
function seed(dir: string): { today: string } {
  const { today } = seedAwake(dir, [])
  const past: Array<[string, string, number, number, string?]> = [
    ['Spacer', 'regeneracja', 20, 6, 'spacer'],
    ['Śniadanie', 'posilek', 30, 5],
    ['Analiza rynku', 'analiza', 45, 4],
    ['Nauka słówek', 'nauka', 25, 3],
    ['Zakupy', 'sprawy', 40, 2],
    ['Spacer z psem', 'rutyny', 30, 2],
    ['Sprzątanie', 'sprawy', 15, 1]
  ]
  for (let day = 1; day <= 6; day++) {
    const date = addDays(today, -day)
    const blocks = past.filter((p) => p[3] >= day).map(([name, categoryId, durationMin, , variantId], i) => ({ id: `p${day}-${i}`, name, categoryId, ...(variantId ? { variantId } : {}), startMin: 600 + i * 60, durationMin, origin: 'user' }))
    json(dir, paths.day(date), { schema: 1, date, blocks })
  }
  json(dir, paths.record('request', 'old'), { schema: 1, id: 'old', kind: 'task', title: 'Analiza wykresów', categoryId: 'analiza', estimateMin: 15, createdAt: 1, list: 'done', state: 'done' })
  return { today }
}

const blocksOn = (dir: string, date: string) => dayFileFrom(JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')), date).blocks
const tasksIn = (dir: string) => {
  const folder = dirname(join(dir, paths.record('request', 'x')))
  return readdirSync(folder)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(folder, f), 'utf8')) as { id: string; title?: string; categoryId?: string; estimateMin?: number })
}

test('nowy blok: sześć najczęstszych przed pisaniem, lista po dwóch literach, ↓ i Enter biorą nazwę, podkategorię i długość – w „Dziś”, „Szablonach” i „Tygodniu”', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-podobne-'))
  const { today } = seed(dataDir)
  seedPlainDay(dataDir, addDays(today, 1), 12 * 60)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-add').click()
      const list = page.getByTestId('block-suggestions')
      await expect(list).toHaveAttribute('data-mode', 'top')
      await expect(page.getByTestId('block-suggestion')).toHaveCount(6)
      await expect(page.getByTestId('block-suggestion').first()).toHaveText('Spacer 20')
      await shot(page, page, 'dzis-przed')
      const name = page.getByTestId('block-name')
      await name.click()
      await name.pressSequentially('sp')
      await expect(list).toHaveAttribute('data-mode', 'list')
      await expect(page.getByTestId('block-suggestion').first()).toContainText('Spacer')
      // Every row in full: the panel scrolls, its column squeezes nothing.
      const rows = await page.getByTestId('block-suggestion').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))
      expect(Math.round((await list.boundingBox())!.height)).toBeGreaterThanOrEqual(Math.floor(rows.reduce((a, b) => a + b, 0)))
      await shot(page, page, 'dzis-lista')
      await name.press('ArrowDown')
      await name.press('Enter')
      await expect(list).toHaveCount(0)
      await expect(name).toHaveValue('Spacer')
      await expect.poll(() => blocksOn(dataDir, today).map((b) => [b.name, b.categoryId, b.variantId, b.durationMin])).toEqual([['Spacer', 'regeneracja', 'spacer', 20]])
      await shot(page, page, 'dzis-wziete')
      await page.getByTestId('block-editor-close').click()

      // „Szablony”: the same suggestions for a block clicked onto the axis.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-new').click()
      await expect(page.getByTestId('template-name')).toHaveValue('Nowy szablon')
      const hours = page.getByTestId('template-timeline').getByTestId('timeline-hours')
      await hours.scrollIntoViewIfNeeded()
      const box = (await hours.boundingBox())!
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await expect(page.getByTestId('block-suggestion')).toHaveCount(6)
      await shot(page, page, 'szablon')
      // Enter without a choice saves the typed words, as before.
      await page.getByTestId('block-name').pressSequentially('Sp')
      await expect(list).toHaveAttribute('data-mode', 'list')
      await page.getByTestId('block-name').press('Enter')
      await expect(page.getByTestId('template-timeline').locator('[data-block-title="Sp"]')).toBeVisible()

      // „Tydzień”: the small window – a pick takes the block and adds it.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-next').click()
      const col = page.locator('[data-testid^="week-col-"]').nth(5)
      await col.scrollIntoViewIfNeeded()
      const c = (await col.boundingBox())!
      const view = page.viewportSize()!
      await page.mouse.click(c.x + c.width / 2, (Math.max(c.y, 120) + Math.min(c.y + c.height, view.height)) / 2)
      const small = page.getByTestId('week-new')
      await expect(small).toBeVisible()
      await expect(small.getByTestId('block-suggestion')).toHaveCount(6)
      await shot(page, page, 'tydzien')
      const date = (await small.getAttribute('data-date'))!
      await small.getByTestId('block-suggestion').filter({ hasText: 'Analiza rynku' }).click()
      await expect(small).toBeHidden()
      await expect.poll(() => blocksOn(dataDir, date).map((b) => [b.name, b.categoryId, b.durationMin])).toEqual([['Analiza rynku', 'analiza', 45]])

      // T6771: the first click on a button under the list works also right after typing – the list stands till the mouse is released.
      const next = page.locator('[data-testid^="week-col-"]').nth(6)
      const n = (await next.boundingBox())!
      await page.mouse.click(n.x + n.width / 2, (Math.max(n.y, 120) + Math.min(n.y + n.height, view.height)) / 2)
      await expect(small).toBeVisible()
      const other = (await small.getAttribute('data-date'))!
      await small.getByTestId('week-new-name').pressSequentially('sp')
      await expect(small.getByTestId('block-suggestions')).toHaveAttribute('data-mode', 'list')
      await small.getByTestId('week-new-cancel').click()
      await expect(small).toBeHidden()
      expect(existsSync(join(dataDir, paths.day(other))) ? blocksOn(dataDir, other) : []).toEqual([])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('nowa sprawa: podpowiedź „podkategoria · czas” – Tab przyjmuje, bez niej Tab idzie dalej; to samo w „Do Skrzynki” i w panelu ikony', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-podobne-sprawy-'))
  seed(dataDir)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await dataOpen(page)
      await page.getByTestId('nav-requests').click()
      await page.getByTestId('case-new').click()
      const title = page.getByTestId('case-add-title')
      await title.fill('Coś zupełnie innego')
      await expect(page.getByTestId('task-like')).toHaveCount(0)
      await title.press('Tab')
      await expect(title).not.toBeFocused()
      await title.fill('Analiza wykresów na jutro')
      await expect(page.getByTestId('task-like-offer')).toContainText('Analiza · 15 min')
      await shot(page, page, 'sprawy-oferta')
      await title.press('Tab')
      await expect(page.getByTestId('task-like-taken')).toContainText('Analiza · 15 min')
      await expect(title).toBeFocused()
      await shot(page, page, 'sprawy-przyjeta')
      await title.press('Enter')
      await expect.poll(() => tasksIn(dataDir).filter((t) => t.id !== 'old').map((t) => [t.title, t.categoryId, t.estimateMin])).toEqual([['Analiza wykresów na jutro', 'analiza', 15]])

      // „Do Skrzynki” (the shortcut's window).
      const quick = await windowOf(app, 'quick')
      await app.evaluate(({ BrowserWindow }, title) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === title)!
        w.show()
        w.focus()
        w.webContents.send('rd:onQuickShown')
      }, QUICK_TITLE)
      const q = quick.getByTestId('quick-title')
      await q.fill('Analiza wykresów złota')
      await expect(quick.getByTestId('task-like-offer')).toContainText('Analiza · 15 min')
      await shot(page, quick, 'okienko-oferta')
      // With words of dates: the offer and what the words set both whole in the window of 440 × 92.
      await q.fill('Analiza wykresów złota i srebra na rynku azjatyckim !05.01 @04.01 14:30 1h30')
      await expect(quick.getByTestId('quick-preview')).toHaveText(/^Termin: .* · Wykonać: .* 14:30 · 1 h 30 min$/)
      const cut = async (id: string) => quick.getByTestId(id).evaluate((e) => [e, ...e.querySelectorAll('*')].some((x) => getComputedStyle(x).overflow !== 'visible' && x.scrollWidth > x.clientWidth))
      const inWindow = async (id: string) => {
        const b = (await quick.getByTestId(id).boundingBox())!
        const w = await quick.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }))
        return b.x >= 0 && b.y >= 0 && b.x + b.width <= w.w && b.y + b.height <= w.h
      }
      for (const id of ['task-like-offer', 'quick-preview']) expect([id, await cut(id), await inWindow(id)]).toEqual([id, false, true])
      await shot(page, quick, 'okienko-slowa')
      await q.fill('')
      await q.fill('Analiza wykresów złota')
      await q.press('Tab')
      await expect(quick.getByTestId('task-like-taken')).toContainText('Analiza · 15 min')
      await shot(page, quick, 'okienko-przyjeta')
      await q.press('Enter')
      await expect.poll(() => tasksIn(dataDir).filter((t) => t.title === 'Analiza wykresów złota').map((t) => [t.categoryId, t.estimateMin])).toEqual([['analiza', 15]])

      // The icon's panel: the bar's own field; the pick goes with the save through the widget's action.
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await panel.getByTestId('bar-quick').click()
      const field = panel.getByTestId('bar-quick-title')
      await field.fill('Analiza wykresów gazu')
      const offer = panel.getByTestId('task-like-offer')
      await expect(offer).toContainText('Analiza · 15 min')
      const box = (await offer.boundingBox())!
      const view = await panel.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }))
      expect(box.x + box.width).toBeLessThanOrEqual(view.w)
      expect(box.y + box.height).toBeLessThanOrEqual(view.h)
      await shot(page, panel, 'panel-oferta')
      await field.press('Tab')
      await field.press('Enter')
      await expect.poll(() => tasksIn(dataDir).filter((t) => t.title === 'Analiza wykresów gazu').map((t) => [t.categoryId, t.estimateMin])).toEqual([['analiza', 15]])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

async function windowOf(app: ElectronApplication, view: string): Promise<Page> {
  for (let i = 0; i < 200; i++) {
    for (const p of app.windows()) if ((await p.evaluate(() => document.documentElement.dataset.view).catch(() => null)) === view) return p
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`Okno ${view} nie pojawiło się.`)
}
