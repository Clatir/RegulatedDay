// RD-pc24: UX2.1 (Ctrl+N held, double click), UX3.1 („Historia” at a broken file), UX3.2 (Ctrl K: plan dnia, kalendarze, nowe zadanie).
import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { settle, shot, tmp } from './helpers'

const count = (dir: string, sub: string) => (existsSync(join(dir, sub)) ? readdirSync(join(dir, sub)).filter((n) => n.endsWith('.json')).length : 0)

async function holdCtrlN(page: Page) {
  await page.keyboard.down('Control')
  for (let i = 0; i < 12; i++) {
    await page.keyboard.down('n')
    await page.waitForTimeout(80)
  }
  await page.keyboard.up('n')
  await page.keyboard.up('Control')
}

test('UX2.1 przytrzymany Ctrl+N i dwuklik „+ Szablon” / „+ Rutyna” – jeden rekord', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux21')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      for (const [nav, dir, btn] of [['nav-templates', 'templates', 'template-new'], ['nav-routines', 'routines', 'routine-new']] as const) {
        await page.getByTestId(nav).click()
        await expect(page.getByTestId(btn)).toBeVisible()
        await page.locator('body').click({ position: { x: 700, y: 500 } }).catch(() => undefined)
        const n0 = count(dataDir, dir)
        await page.getByTestId(nav).focus()
        await holdCtrlN(page)
        await expect.poll(() => count(dataDir, dir), { timeout: 15_000 }).toBe(n0 + 1)
        await page.waitForTimeout(1500)
        expect(count(dataDir, dir)).toBe(n0 + 1)
        await page.getByTestId(btn).dblclick()
        await expect.poll(() => count(dataDir, dir), { timeout: 15_000 }).toBe(n0 + 2)
        await page.waitForTimeout(1500)
        expect(count(dataDir, dir)).toBe(n0 + 2)
        await shot(page, `UX2.1-${dir}`)
        console.log('UX2.1', dir, n0, count(dataDir, dir))
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX3.1 uszkodzony plan dnia – baner z „Historia” otwiera historię tego rekordu', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux31')
  const { today, dayFile } = seedAwake(dataDir, [{ id: 'h1', categoryId: 'inne', startMin: 18 * 60, durationMin: 30, fixed: false, origin: 'user', note: '' }], { at })
  // First run: a change of the day writes a version into its history.
  {
    const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
        await expect(page.getByTestId('block-h1')).toBeVisible({ timeout: 30_000 })
        await openBlock(page.getByTestId('block-h1'))
        const name = page.getByTestId('block-name')
        await name.fill('Pierwsza wersja')
        await name.press('Enter')
        await page.waitForTimeout(1500)
        await name.fill('Druga wersja')
        await name.press('Enter')
        await page.waitForTimeout(2500)
      })
    } finally {
      await app.close()
    }
  }
  writeFileSync(dayFile, '{"schema":1, "date": "' + today + '", "blocks": [ uszkodzony')
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const btn = page.getByRole('button', { name: /^Historia/ }).first()
      await expect(btn).toBeVisible({ timeout: 30_000 })
      await shot(page, 'UX3.1-01-baner')
      await btn.click()
      await expect(page.getByTestId('history')).toBeVisible()
      await settle(page)
      await page.waitForTimeout(500)
      await shot(page, 'UX3.1-02-historia')
      const text = await page.getByTestId('history').innerText()
      console.log('UX3.1 history text', text.slice(0, 600).replace(/\n/g, ' | '))
      expect(await page.getByTestId('history-versions').count()).toBeGreaterThan(0)
    })
  } finally {
    await app.close()
  }
  expect(paths.day(today)).toContain(today)
})

test('UX3.2 Ctrl K: „plan dnia”, „kalendarze” przewijają Ustawienia pod pasek „od jutra”; „nowe zadanie” – nowe zadanie w Sprawach', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux32')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      for (const [word, id, title] of [['plan dnia', 'settings-plan', 'Plan dnia'], ['kalendarze', 'settings-calendars', 'Kalendarze']] as const) {
        await page.keyboard.press('Control+k')
        await page.getByTestId('search-input').fill(word)
        const hits = page.getByTestId('search-hit')
        await expect(hits.first()).toBeVisible()
        console.log('UX3.2', word, JSON.stringify(await hits.allInnerTexts()))
        await expect(hits.first()).toContainText(title)
        await page.keyboard.press('Enter')
        await expect(page.getByTestId('search')).toHaveCount(0)
        const section = page.getByTestId(id)
        await expect(section).toBeVisible()
        await page.waitForTimeout(900)
        const bar = (await page.getByTestId('settings-from').boundingBox())!
        const head = section.locator('h2, h3').first()
        const hb = (await head.boundingBox())!
        console.log('UX3.2 bar bottom', bar.y + bar.height, 'head top', hb.y)
        await shot(page, `UX3.2-${id}`)
        const tag = await head.evaluate((e) => `${e.tagName} ${getComputedStyle(e).lineHeight} ${getComputedStyle(e).fontSize} h=${e.getBoundingClientRect().height}`)
        const range = await head.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { top: b.top, bottom: b.bottom } })
        console.log('UX3.2 head', tag, JSON.stringify(range))
        expect.soft(range.top).toBeGreaterThanOrEqual(bar.y + bar.height - 1)
        expect(hb.y).toBeLessThan(900 / 2)
      }
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('nowe zadanie')
      await expect(page.getByTestId('search-hit').first()).toContainText('Nowe zadanie')
      await page.keyboard.press('Enter')
      await expect(page.getByRole('button', { name: 'Sprawy Ctrl+5' })).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('textbox', { name: 'Tytuł zadania' })).toBeFocused()
      const add = page.getByTestId('case-add')
      await expect(add).toBeVisible()
      await shot(page, 'UX3.2-nowe-zadanie')
      const kind = await add.evaluate((el) => (el as HTMLElement).closest('[data-testid]')?.outerHTML.slice(0, 300))
      console.log('UX3.2 new task', kind, await page.locator('body').innerText().then((t) => /Nowa prośba/.test(t)))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
