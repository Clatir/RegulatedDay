// RD-pc02: E4b.15, E5b.1, E5b.2, E5b.3, E5b.5, E5b.6 – the bar's tones, „Prośba ▸” and the variants, walked as „Jak sprawdzić”.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { logicalDayOf, placeLogical } from '../../../../src/shared/time/day'
import { TONES, barBackground } from '../../../../src/shared/theme'
import { seed, shot } from './helpers'

const mainVisible = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day Test' && w.isVisible()))
const hideMain = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.hide())
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** „⋯” → „Prośba ▸” on a bar page (600 ms between clicks: the desktop bar's double click is 500 ms). */
async function openRequest(p: Page): Promise<void> {
  // The quiet modes have „Prośba ▸” in the row; otherwise it waits in „⋯” (D564 P17).
  if (!(await p.getByTestId('bar-group-request').isVisible())) {
    await p.getByTestId('bar-group-more').first().click()
    await pause(600)
  }
  await p.getByTestId('bar-group-request').click()
  await pause(600)
}

test('E4b.15 E5b.1 E5b.2 E5b.3: tony „cieplejsze”, „Prośba ▸” – Zrobione teraz, Pilne z szacunkiem, cisza', async () => {
  const at = runDayAt(15 * 60)
  const today = logicalDayOf(at)
  const dataDir = seed(at, {
    blocks: [
      { id: 'nauka1', categoryId: 'nauka', startMin: 15 * 60, durationMin: 60, fixed: false },
      { id: 'obiad', categoryId: 'posilek', startMin: 16 * 60 + 30, durationMin: 30, fixed: false }
    ]
  })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-nauka1')).toBeVisible({ timeout: 30_000 })
      // E4b.15: a work block – the tone „praca” #E8A15A in the main window's bar, the desktop bar and the panel.
      await openBlock(page.getByTestId('block-nauka1'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('bar-block')).toContainText('Nauka')
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-desktop')).toHaveAttribute('data-tone', 'praca', { timeout: 15_000 })
      await expect(page.getByTestId('bar-main')).toHaveAttribute('data-tone', 'praca')
      expect(TONES.praca).toBe('#E8A15A')
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect(panel.getByTestId('panel')).toBeVisible()
      await expect(panel.getByTestId('bar-panel')).toHaveAttribute('data-tone', 'praca')
      await shot(page, 'E4b.15-1-okno-praca')
      await shot(bar, 'E4b.15-2-pasek-praca')
      await shot(panel, 'E4b.15-3-panel-praca')
      // The tone stripe/background of the desktop bar comes from the warm set: compare the computed background with barBackground.
      const bg = await bar.getByTestId('bar-desktop').evaluate((e) => getComputedStyle(e).backgroundColor)
      console.log('E4b.15 tło paska (praca):', bg, 'oczekiwane z barBackground:', barBackground('praca', 'none', false, 'light'))
      await panel.keyboard.press('Escape')

      // E5b.1 on the desktop bar with the main window hidden: no window opens.
      await hideMain(app)
      await expect.poll(() => mainVisible(app)).toBe(false)
      await openRequest(bar)
      const group = bar.getByTestId('bar-request-group')
      await expect(group).toContainText('Zrobione teraz:')
      await expect(group).toContainText('Pilne:')
      // Without history: the first three of the list of people.
      for (const id of ['mama', 'ola', 'kuba']) {
        await expect(bar.getByTestId(`bar-request-now-${id}`)).toHaveCount(1)
        await expect(bar.getByTestId(`bar-request-urgent-${id}`)).toHaveCount(1)
      }
      await expect(bar.getByTestId('bar-request-now-ania')).toHaveCount(0)
      await expect(bar.getByTestId('bar-request-now-other')).toHaveText('inna…')
      await expect(bar.getByTestId('bar-request-queue')).toHaveText('+ Prośba do kolejki')
      await shot(bar, 'E5b.1-1-rozwiniecie')
      await bar.getByTestId('bar-request-now-ola').click()
      await expect(bar.getByTestId('bar-request')).toContainText('Prośba: Ola · 0:0', { timeout: 10_000 })
      await expect(bar.getByTestId('bar-request-end')).toHaveText(/Koniec/)
      await expect(bar.getByTestId('bar-interrupted')).toContainText('pauza, wróci po „Koniec”')
      await expect(bar.getByTestId('bar-dot')).toHaveCount(0)
      await expect(bar.locator('body')).not.toContainText('Zaparkuj')
      await expect(bar.locator('body')).not.toContainText('Koniec pracy?')
      expect(await mainVisible(app)).toBe(false)
      await pause(2500)
      // „0:00” – hours:minutes (D312 „0:12”); after 2.5 s still 0:00.
      await shot(bar, 'E5b.1-2-zrobione-teraz')
      await bar.getByTestId('bar-request-end').click()
      await expect(bar.getByTestId('bar-request')).toHaveCount(0, { timeout: 10_000 })
      await expect(bar.getByTestId('bar-block')).toContainText('Nauka')
      await expect(bar.getByTestId('bar-countdown')).toBeVisible()
      // No cost asked after „Koniec” (the block comes back by itself).
      await expect(bar.getByTestId('bar-pending')).toHaveCount(0)
      expect(await mainVisible(app)).toBe(false)
      await shot(bar, 'E5b.1-3-po-koncu')

      // E5b.2: „Pilne” asks for the estimate, default 15, −5 never below 5, 30 picked, „Zacznij”.
      await pause(600)
      await openRequest(bar)
      await bar.getByTestId('bar-request-urgent-mama').click()
      await expect(bar.getByTestId('bar-request-estimate')).toContainText('Pilne · Mama · szacunek:')
      await expect(bar.getByTestId('bar-request-estimate-value')).toHaveText('15 min')
      await expect(bar.getByTestId('bar-request')).toHaveCount(0)
      await shot(bar, 'E5b.2-1-szacunek')
      const minus = bar.getByTestId('bar-request-estimate').getByText('−5')
      const plus = bar.getByTestId('bar-request-estimate').getByText('+5')
      for (const want of ['10 min', '5 min', '5 min']) {
        await pause(600)
        await minus.click()
        await expect(bar.getByTestId('bar-request-estimate-value')).toHaveText(want)
      }
      await pause(600)
      await plus.click()
      await expect(bar.getByTestId('bar-request-estimate-value')).toHaveText('10 min')
      await pause(600)
      await bar.getByTestId('bar-request-estimate-30').click()
      await expect(bar.getByTestId('bar-request-estimate-value')).toHaveText('30 min')
      await pause(600)
      await bar.getByTestId('bar-request-start').click()
      await expect(bar.getByTestId('bar-request')).toContainText('Pilne · Mama · 0:0', { timeout: 10_000 })
      await expect(bar.getByTestId('bar-request')).toContainText('z 30 min')
      await expect(bar.getByTestId('bar-request-end')).toBeVisible()
      await shot(bar, 'E5b.2-2-pilne-trwa')
      await pause(600)
      await bar.getByTestId('bar-request-end').click()
      await expect(bar.getByTestId('bar-request')).toHaveCount(0, { timeout: 10_000 })

      // E5b.3: „Mniej pytań” – „Pilne” at once with 15 min, „inna…” – „osoba: ?”, no window.
      await pause(600)
      await bar.getByTestId('bar-group-more').first().click()
      await pause(600)
      await bar.getByTestId('bar-fewer').click()
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).quiet), { timeout: 10_000 }).toBe(true)
      await pause(600)
      await openRequest(bar)
      await bar.getByTestId('bar-request-urgent-mama').click()
      await expect(bar.getByTestId('bar-request-estimate')).toHaveCount(0)
      await expect(bar.getByTestId('bar-request')).toContainText('Pilne · Mama', { timeout: 10_000 })
      await expect(bar.getByTestId('bar-request')).toContainText('z 15 min')
      await shot(bar, 'E5b.3-1-pilne-cisza')
      await pause(600)
      await bar.getByTestId('bar-request-end').click()
      await expect(bar.getByTestId('bar-request')).toHaveCount(0, { timeout: 10_000 })
      await pause(600)
      await openRequest(bar)
      await bar.getByTestId('bar-request-now-other').click()
      await expect(bar.getByTestId('bar-request')).toContainText('Prośba:', { timeout: 10_000 })
      const otherText = await bar.getByTestId('bar-request').innerText()
      console.log('E5b.3 inna… w ciszy:', otherText)
      await pause(1000)
      expect(await mainVisible(app)).toBe(false)
      await shot(bar, 'E5b.3-2-inna-cisza')
      await pause(600)
      await bar.getByTestId('bar-request-end').click()
      await expect(bar.getByTestId('bar-request')).toHaveCount(0, { timeout: 10_000 })
      // Out of the quiet: „inna…” opens the main window on the requests' screen.
      await pause(600)
      if (!(await bar.getByTestId('bar-fewer').isVisible())) {
        await bar.getByTestId('bar-group-more').first().click()
        await pause(600)
      }
      await shot(bar, 'E5b.3-0-cisza-pasek')
      await bar.getByTestId('bar-fewer').click()
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).quiet), { timeout: 10_000 }).toBe(false)
      await pause(600)
      await openRequest(bar)
      await bar.getByTestId('bar-request-now-other').click()
      await expect.poll(() => mainVisible(app), { timeout: 10_000 }).toBe(true)
      await expect(bar.getByTestId('bar-request')).toHaveCount(0)
      await pause(1000)
      await shot(page, 'E5b.3-3-inna-poza-cisza-okno')
      console.log('E5b.3 ekran po „inna…”:', await page.evaluate(() => document.querySelector('h1,h2')?.textContent))

      // E4b.15: a meal – the life tone (#C9A2D6).
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('block-obiad')).toBeVisible()
      await openBlock(page.getByTestId('block-obiad'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('bar-block')).toContainText('Posiłek', { timeout: 10_000 })
      await expect(bar.getByTestId('bar-desktop')).toHaveAttribute('data-tone', 'zycie', { timeout: 15_000 })
      await expect(page.getByTestId('bar-main')).toHaveAttribute('data-tone', 'zycie')
      expect(TONES.zycie).toBe('#C9A2D6')
      await shot(page, 'E4b.15-4-okno-posilek')
      await shot(bar, 'E4b.15-5-pasek-posilek')
      const day = readFileSync(join(dataDir, 'days', today.slice(0, 4), `${today}.json`), 'utf8')
      expect(day).toContain('nauka1')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E5b.5 E5b.6: znacznik „◆ warianty” po długiej „Pilne”, wariant, „Przestawiono · Cofnij”, „Zostaw”, „Przestaw plan”', async () => {
  const at = runDayAt(15 * 60)
  const today = logicalDayOf(at)
  const dataDir = seed(at, {
    blocks: [
      { id: 'a', categoryId: 'inne', startMin: 15 * 60, durationMin: 60, fixed: false, origin: 'user' },
      { id: 'b', categoryId: 'inne', startMin: null, anchor: 'a', durationMin: 60, fixed: false, origin: 'user' }
    ]
  })
  const dayFile = join(dataDir, 'days', today.slice(0, 4), `${today}.json`)
  const blockB = () => (JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; durationMin: number }> }).blocks.find((b) => b.id === 'b')!
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })
      // The boundary approved at 17:15 (the plan 15:00–17:00 fits).
      await page.evaluate((x) => window.rd.logEvents([{ k: 'boundary.approve', day: x.day, boundary: x.boundary, auto: false, plan: ['a', 'b'] }]), { day: today, boundary: placeLogical(today, 17 * 60 + 15) })
      await openBlock(page.getByTestId('block-a'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('bar-block')).toContainText('Inne obowiązki')
      const bar = await viewPage(app, 'bar')
      // E5b.6 part 2 first: the plan fits – „Przestaw plan” says so.
      await bar.getByTestId('bar-group-more').first().click()
      await pause(600)
      await bar.getByTestId('bar-replan').click()
      await expect(bar.getByTestId('bar-note-click')).toContainText('Plan się mieści – nie ma czego przestawiać.', { timeout: 10_000 })
      await shot(bar, 'E5b.6-1-plan-sie-miesci')
      await pause(600)
      // E5b.5: a long „Pilne” (60 min) – the plan no longer fits before the boundary.
      await openRequest(bar)
      await bar.getByTestId('bar-request-urgent-mama').click()
      await pause(600)
      await bar.getByTestId('bar-request-estimate-60').click()
      await pause(600)
      await bar.getByTestId('bar-request-start').click()
      await expect(bar.getByTestId('bar-request')).toContainText('z 60 min', { timeout: 10_000 })
      await expect(bar.getByTestId('bar-variants')).toBeVisible({ timeout: 30_000 })
      await expect(bar.getByTestId('bar-variants')).toHaveText('◆ warianty')
      await shot(bar, 'E5b.5-1-znacznik')
      const windowsBefore = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).length)
      await pause(600)
      await bar.getByTestId('bar-variants').click()
      const panelV = bar.getByTestId('bar-variants-panel')
      await expect(panelV).toBeVisible({ timeout: 10_000 })
      const labels = await panelV.locator('[data-testid^="bar-variant-"]:not([data-testid$="-details"])').allInnerTexts()
      console.log('E5b.5 warianty:', JSON.stringify(labels))
      expect(labels.length).toBeGreaterThanOrEqual(2)
      expect(labels.length).toBeLessThanOrEqual(4)
      expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).length)).toBe(windowsBefore)
      await shot(bar, 'E5b.5-2-panel-wariantow')
      const before = blockB().durationMin
      await pause(600)
      await panelV.locator('[data-testid^="bar-variant-"]:not([data-testid$="-details"])').first().click()
      await expect(bar.getByTestId('bar-line-moved:variant')).toContainText('Przestawiono:', { timeout: 10_000 })
      await expect(bar.getByTestId('bar-variants')).toHaveCount(0)
      await expect.poll(() => blockB().durationMin, { timeout: 10_000 }).toBeLessThan(before)
      console.log('E5b.5 b przed/po:', before, blockB().durationMin)
      await shot(bar, 'E5b.5-3-przestawiono')
      await shot(page, 'E5b.5-4-os-dnia-po-wariancie')
      await pause(600)
      await bar.getByTestId('bar-line-moved:variant').getByText('Cofnij').click()
      await expect.poll(() => blockB().durationMin, { timeout: 10_000 }).toBe(before)
      await expect(bar.getByTestId('bar-line-moved:variant')).toHaveCount(0)
      await shot(bar, 'E5b.5-5-po-cofnij')
      // E5b.6: „⋯” → „Przestaw plan” opens the variants without the marker; „Zostaw” closes the panel, the plan stays.
      await pause(600)
      await bar.getByTestId('bar-group-more').first().click()
      await pause(600)
      await bar.getByTestId('bar-replan').click()
      await expect(panelV).toBeVisible({ timeout: 10_000 })
      const labels2 = await panelV.locator('[data-testid^="bar-variant-"]:not([data-testid$="-details"])').allInnerTexts()
      console.log('E5b.6 warianty z „Przestaw plan”:', JSON.stringify(labels2))
      await shot(bar, 'E5b.6-2-przestaw-plan')
      await pause(600)
      await panelV.locator('[data-testid^="bar-variant-"]').filter({ hasText: /^Zostaw/ }).last().click()
      await expect(panelV).toHaveCount(0, { timeout: 10_000 })
      await expect(bar.getByTestId('bar-variants')).toHaveCount(0)
      expect(blockB().durationMin).toBe(before)
      await pause(20_000)
      // The marker does not come back for the same cause.
      await expect(bar.getByTestId('bar-variants')).toHaveCount(0)
      await shot(bar, 'E5b.6-3-po-zostaw')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
