/**
 * RD-pc13 – N10.1–N10.4, N11.1–N11.4: the quick capture („Do Skrzynki” window, „Sprawy”, the main window's bar).
 * The window comes up as the shortcut would bring it (Win+Alt+N itself – CI on Windows). Paste: the real clipboard (Electron) + Ctrl+V.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { dataOpen, launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, shot, tmp } from './helpers'

const QUICK_TITLE = 'Regulated Day – Do Skrzynki'

function tasks(dir: string): Array<Record<string, unknown>> {
  let files: string[] = []
  try {
    files = readdirSync(join(dir, 'requests')).filter((n) => n.endsWith('.json'))
  } catch {
    return []
  }
  return files.map((n) => JSON.parse(readFileSync(join(dir, 'requests', n), 'utf8')) as Record<string, unknown>).filter((r) => r.kind === 'task')
}

async function quickPage(app: ElectronApplication): Promise<Page> {
  for (let i = 0; i < 300; i++) {
    for (const p of app.windows()) if ((await p.evaluate(() => document.documentElement.dataset.view).catch(() => null)) === 'quick') return p
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('Okno „Do Skrzynki” nie pojawiło się.')
}

const showAsShortcut = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }, title) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === title)!
    w.setAlwaysOnTop(true, 'floating')
    w.show()
    w.focus()
    w.webContents.send('rd:onQuickShown')
  }, QUICK_TITLE)

const quickVisible = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }, title) => BrowserWindow.getAllWindows().find((x) => x.getTitle() === title)?.isVisible() ?? null, QUICK_TITLE)

/** Puts `text` on the system clipboard (Electron) – a real Ctrl+V follows. */
const clip = (app: ElectronApplication, text: string) => app.evaluate(({ clipboard }, t) => clipboard.writeText(t), text)

const LIST5 = '- mleko\n- chleb\n- [ ] masło\n1. jajka\nRaport @jutro 15:00'

async function setup(name: string, at = runDayAt()) {
  const dataDir = tmp(name)
  const { today } = seedAwake(dataDir, [], { at })
  const launched = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  return { dataDir, today, tomorrow: addDays(today, 1), ...launched }
}

test('N10.1 + N10.2 Szybki zapis: „Raport @jutro 15:00 1h #anal” – podgląd, blok jutro 15:00–16:00, „zaplanowane jutro 15:00”; „Coś #xyz” – Skrzynka, Inne', async () => {
  const { app, page, userData, errors, dataDir, tomorrow } = await setup('n10-1')
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      await showAsShortcut(app)
      const q = await quickPage(app)
      const field = q.getByTestId('quick-title')
      await field.fill('Raport @jutro 15:00 1h #anal')
      await expect(q.getByTestId('quick-preview')).toHaveText('Wykonać: jutro 15:00 · 1 h · Analiza')
      await q.setViewportSize({ width: 520, height: 160 }).catch(() => undefined)
      await shot(q, 'N10.1-1-podglad-okienka')
      await field.press('Enter')
      await expect.poll(() => tasks(dataDir)).toEqual([expect.objectContaining({ title: 'Raport', estimateMin: 60, categoryId: 'analiza', doDate: tomorrow, day: tomorrow })])
      await expect.poll(() => blocksOf(dataDir, tomorrow).map((b) => [b.categoryId, b.startMin, b.durationMin])).toEqual([['analiza', 900, 60]])
      // The bar says where it went.
      await expect(page.getByTestId('bar-main')).toContainText('Dodano na oś: Raport – jutro 15:00', { timeout: 10_000 })
      // „Dziś” of tomorrow: the block 15:00–16:00 named „Raport”, category Analiza.
      await page.getByTestId('day-next').click()
      const tile = page.locator('[data-block-title="Raport"]')
      await expect(tile).toBeVisible({ timeout: 15_000 })
      await expect(tile).toContainText('15:00–16:00')
      // The tile is narrow (beside a session of the template) – the category is checked in the panel of the block.
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile.click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.getByTestId('block-editor')).toContainText('Analiza')
      await shot(page, 'N10.1-2-blok-jutro')
      // „Sprawy”: the sprawa says „zaplanowane jutro 15:00”.
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      // The list says the date as a date (casesLogic `statusLine`, D383/D384 – since 1.2x), not the word „jutro”.
      const [y, m, d] = tomorrow.split('-')
      await expect(page.getByTestId('requests')).toContainText(`zaplanowane ${d}.${m}.${y} 15:00`)
      await shot(page, 'N10.1-3-sprawy')

      // N10.2: an unknown sub-category – the words stay in the title, „Inne”, in „Skrzynka”.
      await showAsShortcut(app)
      await field.fill('Coś #xyz')
      await shot(q, 'N10.2-1-podglad')
      await field.press('Enter')
      await expect.poll(() => tasks(dataDir).find((t) => String(t.title).startsWith('Coś'))).toMatchObject({ title: 'Coś #xyz' })
      const cos = tasks(dataDir).find((t) => t.title === 'Coś #xyz')!
      expect(cos.doDate ?? null).toBeNull()
      expect(cos.categoryId ?? 'inne').toBe('inne')
      await expect(page.getByTestId('cases-inbox-list').getByTestId('case-title')).toHaveValue('Coś #xyz', { timeout: 10_000 })
      await shot(page, 'N10.2-2-skrzynka')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N10.3 Godzina już minęła: o 16:00 „Telefon @14:00” – sprawa na dziś bez bloku, pasek „Zapisano: Telefon – nie postawiono na osi: ta godzina już minęła”', async () => {
  const { app, page, userData, errors, dataDir, today } = await setup('n10-3', runDayAt(16 * 60))
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      await showAsShortcut(app)
      const q = await quickPage(app)
      await q.getByTestId('quick-title').fill('Telefon @14:00')
      await shot(q, 'N10.3-1-podglad')
      const preview = await q.getByTestId('quick-preview').textContent().catch(() => null)
      test.info().annotations.push({ type: 'preview', description: String(preview) })
      await q.getByTestId('quick-title').press('Enter')
      await expect.poll(() => tasks(dataDir)).toEqual([expect.objectContaining({ title: 'Telefon', doDate: today })])
      expect(tasks(dataDir)[0]!.block ?? null).toBeNull()
      expect(blocksOf(dataDir, today)).toEqual([])
      await expect(page.getByTestId('bar-main')).toContainText('Zapisano: Telefon – nie postawiono na osi: ta godzina już minęła', { timeout: 10_000 })
      await expect(page.getByTestId('bar-main')).not.toContainText('Nie zapisano')
      await shot(page, 'N10.3-2-pasek')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N10.4 „Nowe zadanie” w „Sprawach”: „Czytanie 45m #anal” – podgląd jak w okienku, sprawa z szacunkiem 45 min i podkategorią', async () => {
  const { app, page, userData, errors, dataDir } = await setup('n10-4')
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      // The window's preview of the same text first.
      await showAsShortcut(app)
      const q = await quickPage(app)
      await q.getByTestId('quick-title').fill('Czytanie 45m #anal')
      const windowPreview = (await q.getByTestId('quick-preview').textContent())?.trim()
      await q.getByTestId('quick-title').press('Escape')
      expect(tasks(dataDir)).toEqual([])
      await page.bringToFront()
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      await page.getByTestId('case-new').first().click()
      const field = page.getByTestId('case-add-title')
      await expect(field).toBeFocused()
      await field.fill('Czytanie 45m #anal')
      const preview = page.getByTestId('case-add-preview')
      await expect(preview).toBeVisible()
      expect((await preview.textContent())?.trim()).toBe(windowPreview)
      await shot(page, 'N10.4-1-podglad')
      await field.press('Enter')
      await expect.poll(() => tasks(dataDir)).toEqual([expect.objectContaining({ title: 'Czytanie', estimateMin: 45, categoryId: 'analiza' })])
      await shot(page, 'N10.4-2-zapisane')
      test.info().annotations.push({ type: 'preview', description: String(windowPreview) })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N11.1 + N11.2 + N11.3 Wklejenie listy 5 linii Ctrl+V w okienku: pytanie, Enter – 5 spraw (Raport z blokiem jutro 15:00), „Dodano 5 spraw · Cofnij”; „Cofnij” – wszystko znika; Esc – jeden tytuł', async () => {
  const { app, page, userData, errors, dataDir, tomorrow } = await setup('n11')
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      await clip(app, LIST5)
      await showAsShortcut(app)
      const q = await quickPage(app)
      await q.setViewportSize({ width: 560, height: 170 }).catch(() => undefined)
      const field = q.getByTestId('quick-title')
      await field.focus()
      await q.keyboard.press('Control+V')
      await expect(field).toHaveValue('')
      await expect(q.getByTestId('quick-paste')).toHaveText('Dodać 5 spraw? · Enter · Esc – jeden tytuł')
      await shot(q, 'N11.1-1-pytanie')
      await field.press('Enter')
      await expect.poll(() => tasks(dataDir).map((t) => t.title).sort()).toEqual(['Raport', 'chleb', 'jajka', 'masło', 'mleko'])
      expect(tasks(dataDir).find((t) => t.title === 'Raport')).toMatchObject({ doDate: tomorrow, day: tomorrow })
      await expect.poll(() => blocksOf(dataDir, tomorrow).map((b) => b.startMin)).toEqual([900])
      await expect(q.getByTestId('quick-list-text')).toHaveText('Dodano 5 spraw')
      await expect(q.getByTestId('quick-undo')).toBeVisible()
      expect(await quickVisible(app)).toBe(true)
      await shot(q, 'N11.1-2-dodano')
      // N11.2
      await q.getByTestId('quick-undo').click()
      await expect.poll(() => tasks(dataDir)).toEqual([])
      await expect.poll(() => blocksOf(dataDir, tomorrow)).toEqual([])
      await expect(q.getByTestId('quick-list-text')).toHaveText('Cofnięto 5 spraw')
      await shot(q, 'N11.2-1-cofnieto')
      // N11.3: the same lines, Esc – one title, the window open, nothing added.
      await field.focus()
      await q.keyboard.press('Control+V')
      await expect(q.getByTestId('quick-paste')).toHaveText('Dodać 5 spraw? · Enter · Esc – jeden tytuł')
      await field.press('Escape')
      await expect(field).toHaveValue('- mleko - chleb - [ ] masło 1. jajka Raport @jutro 15:00')
      expect(await quickVisible(app)).toBe(true)
      expect(tasks(dataDir)).toEqual([])
      await shot(q, 'N11.3-1-jeden-tytul')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N11.4 „+ Do Skrzynki” w pasku okna: „Zadzwonić”, wklejone 3 linie, Enter – 3 sprawy, „Dodano 3 sprawy · Cofnij”, w polu zostaje „Zadzwonić”', async () => {
  const { app, page, userData, errors, dataDir } = await setup('n11-4')
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const bar = page.getByTestId('bar-main')
      await expect(bar).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      await bar.getByTestId('bar-quick').click()
      const field = bar.getByTestId('bar-quick-title')
      await field.fill('Zadzwonić')
      await clip(app, '- jeden\n- dwa\n- trzy')
      await field.focus()
      await page.keyboard.press('Control+V')
      await expect(bar.getByTestId('bar-quick-paste')).toHaveText('Dodać 3 sprawy? · Enter · Esc – jeden tytuł')
      await expect(field).toHaveValue('Zadzwonić')
      await shot(page, 'N11.4-1-pytanie')
      await field.press('Enter')
      await expect.poll(() => tasks(dataDir).map((t) => t.title).sort()).toEqual(['dwa', 'jeden', 'trzy'])
      await expect(field).toHaveValue('Zadzwonić')
      const line = page.locator('[data-testid^="bar-line-quick:"]')
      const more = bar.getByTestId('bar-group-more')
      await expect(async () => {
        if (!(await line.count()) && (await more.count()) && (await more.getAttribute('aria-pressed')) !== 'true') await more.click()
        await expect(line).toContainText('Dodano 3 sprawy', { timeout: 1_000 })
      }).toPass({ timeout: 10_000 })
      await expect(page.getByTestId('bar-act-quick-undo')).toBeVisible()
      await expect(field).toHaveValue('Zadzwonić')
      await shot(page, 'N11.4-2-dodano')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
