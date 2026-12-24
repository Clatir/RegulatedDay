// RD-pc17: 1.67.0-MK.4 (signals at the top of „⋯”, „Ocena puli ▸”), 1.67.0-MK.6 („Mniej pytań” in „⋯”), 1.64.0-ZP.7 („Zaparkuj” of the desktop bar,
// the task follows the rest), 1.66.0-RD.4 (the bar's „Jak minął dzień?” closes the day) – walked on the desktop bar under xvfb.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type ElectronApplication } from '@playwright/test'
import { launch, openBlock, settledBarBounds, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt, TEST_MINUTE } from '../../../helpers/testClock'
import { paths } from '../../../../src/shared/data/paths'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { logOf, pause, setRitualFrom } from './helpers'

const S = 'test-results/odbior-maszynowy/RD-pc17'
const mainVisible = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.getTitle() === 'Regulated Day Test' && w.isVisible()))
const hideMain = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.hide())
const workArea = (app: ElectronApplication) => app.evaluate(({ screen }) => screen.getPrimaryDisplay().workArea)

test('1.67.0-MK.4 MK.6: „⋯” – sygnały na górze z „Sygnał:”, klik zwija i „Sygnał: okulary · Cofnij”; „Ocena puli ▸”; „Mniej pytań”', async () => {
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-bar-'))
  const start = Math.floor((TEST_MINUTE - 5) / 5) * 5
  seedAwake(dataDir, [{ id: 'k', categoryId: 'inne', startMin: start, durationMin: 120, fixed: false, origin: 'user' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-k')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-k'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-pause')).toBeVisible({ timeout: 15_000 })
      const area = await workArea(app)
      await pause(600)
      await bar.getByTestId('bar-group-more').click()
      const actions = bar.getByTestId('bar-more-actions')
      await expect(actions).toBeVisible()
      expect(await actions.evaluate((el) => el.firstElementChild?.getAttribute('data-testid'))).toBe('bar-signals')
      const label = bar.getByTestId('bar-signals').locator('span.text-muted').first()
      await expect(label).toHaveText('Sygnał:')
      await expect(bar.getByTestId('bar-signals').locator('[data-testid^="bar-signal-"]')).toHaveText(['okulary', 'zatyczki', 'więcej bujania', 'drażnią pytania'])
      await expect(bar.getByText('Sygnały ▸')).toHaveCount(0)
      await expect(bar.getByTestId('bar-fewer')).toHaveText('Mniej pytań')
      const open = await settledBarBounds(app)
      console.log('MK.4 obszar roboczy', area, 'pasek z rozwiniętym „⋯”', open)
      expect(open.y + open.height).toBeLessThanOrEqual(area.y + area.height)
      expect(open.y).toBeGreaterThanOrEqual(area.y)
      await bar.screenshot({ path: `${S}/1.67.0-MK.4-01-rozwiniete-more.png` })
      // Two clicks: „⋯”, the signal – „⋯” folds, the line „Sygnał: okulary · Cofnij”.
      await bar.getByTestId('bar-signal-glasses').click()
      await expect(actions).toHaveCount(0)
      const line = bar.locator('[data-testid^="bar-line-clickUndo:signal:"]')
      await expect(line).toContainText('Sygnał: okulary', { timeout: 15_000 })
      await expect(line.getByRole('button', { name: 'Cofnij' })).toBeVisible()
      await expect.poll(() => logOf(dataDir, logicalDayOf(at)).some((e) => e.k.includes('signal')), { timeout: 10_000 }).toBe(true)
      await bar.screenshot({ path: `${S}/1.67.0-MK.4-02-sygnal-cofnij.png` })
      // „Ocena puli ▸”: only gorzej · tak samo · lepiej at each pool; „‹ Wstecz” back to „⋯”.
      await pause(600)
      await bar.getByTestId('bar-group-more').click()
      await bar.getByTestId('bar-group-assess').click()
      const assess = bar.getByTestId('bar-assess')
      await expect(assess).toBeVisible()
      await expect(bar.getByTestId('bar-signals')).toHaveCount(0)
      const pools = await assess.locator(':scope > span').evaluateAll((els) => els.map((e) => [...e.querySelectorAll('button')].map((b) => b.textContent?.trim())))
      const names = await assess.locator(':scope > span > span.text-muted').allInnerTexts()
      console.log('MK.4 pule:', names, pools)
      expect(pools.length).toBeGreaterThanOrEqual(4)
      for (const p of pools) expect(p).toEqual(['gorzej', 'tak samo', 'lepiej'])
      await bar.screenshot({ path: `${S}/1.67.0-MK.4-03-ocena-puli.png` })
      await bar.getByTestId('bar-more-back').click()
      await expect(bar.getByTestId('bar-more-actions')).toBeVisible()
      await expect(bar.getByTestId('bar-signals')).toBeVisible()
      // MK.6: „Mniej pytań” in „⋯” – the button becomes „Jest lepiej”.
      await bar.getByTestId('bar-fewer').click()
      await expect(bar.getByText('Włączono „Mniej pytań”')).toBeVisible({ timeout: 15_000 })
      await pause(600)
      if (!(await bar.getByTestId('bar-more-actions').isVisible())) await bar.getByTestId('bar-group-more').click()
      await expect(bar.getByTestId('bar-fewer')).toHaveText('Jest lepiej', { timeout: 15_000 })
      await bar.screenshot({ path: `${S}/1.67.0-MK.6-01-mniej-pytan.png` })
      await bar.getByTestId('bar-fewer').click()
      await expect(bar.getByText('Wyłączono „Mniej pytań”')).toBeVisible({ timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.64.0-ZP.7: „Zaparkuj” na pasku pulpitu – lista z resztą, pasek nie zmienia miejsca; zadanie zrobione dopiero ze „Skończyłem” reszty', async () => {
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-zp7-'))
  const start = Math.floor((TEST_MINUTE - 5) / 5) * 5
  const { today } = seedAwake(dataDir, [{ id: 'p', categoryId: 'inne', startMin: start, durationMin: 60, fixed: false, origin: 'user', name: 'Raport', task: 't1' }], { at })
  const rec = join(dataDir, paths.record('request', 't1'))
  mkdirSync(dirname(rec), { recursive: true })
  writeFileSync(rec, JSON.stringify({ schema: 1, id: 't1', kind: 'task', title: 'Napisać raport', person: null, estimateMin: 60, categoryId: 'inne', note: '', createdAt: at - 60_000, state: 'queued', day: today, block: 'p', list: 'today', listDay: today, doneAt: null }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-p')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-p'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-park')).toBeVisible({ timeout: 15_000 })
      await pause(61_000)
      const before = await settledBarBounds(app)
      await bar.screenshot({ path: `${S}/1.64.0-ZP.7-01-pasek-przed.png` })
      await bar.getByTestId('bar-park').click()
      await expect(bar.getByTestId('bar-park')).toHaveCount(0, { timeout: 15_000 })
      const after = await settledBarBounds(app)
      console.log('ZP.7 pasek przed', before, 'po', after)
      await bar.screenshot({ path: `${S}/1.64.0-ZP.7-02-pasek-po-zaparkuj.png` })
      // The bar keeps its place and width; its bottom edge stays (a line more grows it upwards from the screen's bottom edge).
      expect({ x: after.x, width: after.width, bottom: after.y + after.height }).toEqual({ x: before.x, width: before.width, bottom: before.y + before.height })
      console.log('ZP.7 linie paska po:', await bar.locator('[data-testid^="bar-line-"]').allInnerTexts())
      // The block on the list with the rest of its minutes; no „Zadanie zrobione?” at the park, the task not done.
      const side = page.getByTestId('day-side')
      await expect(side.getByText('Zaparkowane', { exact: true })).toBeVisible({ timeout: 15_000 })
      await expect(side.getByText(/reszta \d+ (min|h)/)).toBeVisible()
      await expect(bar.getByText(/Zadanie zrobione\?/)).toHaveCount(0)
      await expect(page.getByTestId('bar-main').getByText(/Zadanie zrobione\?/)).toHaveCount(0)
      await page.screenshot({ path: `${S}/1.64.0-ZP.7-03-lista.png` })
      const recNow = JSON.parse(readFileSync(rec, 'utf8'))
      expect(recNow.state).not.toBe('done')
      // Resumed – the same block; „Skończyłem” ticks the task off itself, with no question (D1095).
      await side.getByRole('button', { name: 'Zacznij', exact: true }).click()
      await expect(side.getByText('Zaparkowane', { exact: true })).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId('block-p')).toHaveCount(1)
      await pause(1500)
      await openBlock(page.getByTestId('block-p'))
      await page.getByTestId('block-finish').click()
      await expect(bar.locator('[data-testid^="bar-line-clickUndo:finished:"]')).toContainText('zadanie zrobione', { timeout: 20_000 })
      await expect(bar.getByText(/Zadanie zrobione\?/)).toHaveCount(0)
      expect(JSON.parse(readFileSync(rec, 'utf8')).state).toBe('done')
      await bar.screenshot({ path: `${S}/1.64.0-ZP.7-04-pytanie-po-koncu.png` })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.66.0-RD.4: pasek pulpitu i panel ikony – „Jak minął dzień?” po „Koniec pracy”, „lżej” zamyka dzień bez okna, „Cofnij” otwiera', async () => {
  const at = runDayAt(21 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-rd4-'))
  const { today } = seedAwake(dataDir, [{ id: 'a', categoryId: 'inne', startMin: 20 * 60 + 45, durationMin: 30, fixed: false, origin: 'user', name: 'Pisanie' }], { at })
  setRitualFrom(dataDir, today)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-a'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
      const bar = await viewPage(app, 'bar')
      // In the middle of work: no line.
      await expect(bar.locator('[data-testid^="bar-line-dayFelt:"]')).toHaveCount(0)
      await pause(62_000)
      await expect(bar.locator('[data-testid^="bar-line-dayFelt:"]')).toHaveCount(0)
      await page.getByTestId('block-finish').click()
      await page.keyboard.press('Escape')
      await pause(600)
      await bar.getByTestId('bar-group-more').click()
      await bar.getByTestId('bar-end-work').click()
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'work.end').length, { timeout: 15_000 }).toBe(1)
      const felt = bar.locator(`[data-testid="bar-line-dayFelt:${today}"]`)
      await expect(felt).toBeVisible({ timeout: 20_000 })
      await expect(felt).toHaveText(/Jak minął dzień\?\s*lżej\s*jak zwykle\s*ciężej/)
      await expect(bar.getByRole('button', { name: 'Rytuał', exact: false }).first()).toBeVisible()
      await bar.screenshot({ path: `${S}/1.66.0-RD.4-01-pasek-jak-minal.png` })
      // „⋯” folded, the „Koniec pracy · Cofnij” line gone (10 s): is the line on view beside „Rytuał” without „⋯”?
      if (await bar.getByTestId('bar-more-actions').isVisible()) await bar.getByTestId('bar-group-more').click()
      await expect(bar.getByTestId('bar-more-actions')).toHaveCount(0)
      await pause(12_000)
      console.log('RD.4 linie paska (⋯ zwinięte):', await bar.locator('[data-testid^="bar-line-"]').allInnerTexts(), '| ⋯:', await bar.getByTestId('bar-group-more').innerText())
      await bar.screenshot({ path: `${S}/1.66.0-RD.4-01b-pasek-zwiniety.png` })
      if (!(await felt.isVisible())) {
        await bar.getByTestId('bar-group-more').click()
        await expect(felt).toBeVisible()
      }
      // The icon's panel has the same line.
      await page.evaluate(() => window.rd.barAction('openPanel'))
      const panel = await viewPage(app, 'panel')
      await expect(panel.locator(`[data-testid="bar-line-dayFelt:${today}"]`)).toBeVisible({ timeout: 15_000 })
      await panel.screenshot({ path: `${S}/1.66.0-RD.4-02-panel-jak-minal.png` })
      await panel.keyboard.press('Escape')
      // The main window hidden: the click closes the day without opening it.
      await hideMain(app)
      await expect.poll(() => mainVisible(app)).toBe(false)
      await felt.getByRole('button', { name: 'lżej', exact: true }).click()
      const closed = bar.locator(`[data-testid^="bar-line-dayClosed:"]`)
      await expect(closed).toContainText('Dzień zamknięty · lżej', { timeout: 15_000 })
      await expect(closed.getByRole('button', { name: 'Cofnij' })).toBeVisible()
      expect(await mainVisible(app)).toBe(false)
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'ritual.close').length, { timeout: 10_000 }).toBe(1)
      expect(logOf(dataDir, today).filter((e) => e.k === 'day.felt').map((e) => e.feel)).toEqual(['lighter'])
      await bar.screenshot({ path: `${S}/1.66.0-RD.4-03-dzien-zamkniety.png` })
      await closed.getByRole('button', { name: 'Cofnij' }).click()
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'ritual.close').length, { timeout: 10_000 }).toBe(0)
      await expect(felt).toBeVisible({ timeout: 15_000 })
      await bar.screenshot({ path: `${S}/1.66.0-RD.4-04-po-cofnij.png` })
      // The line „Dzień zamknięty” goes after ~10 s (CLICK_UNDO_MS) – checked on a second answer.
      await felt.getByRole('button', { name: 'ciężej', exact: true }).click()
      await expect(closed).toContainText('Dzień zamknięty · ciężej', { timeout: 15_000 })
      const t0 = Date.now()
      await expect(closed).toHaveCount(0, { timeout: 30_000 })
      console.log('RD.4 linia „Dzień zamknięty” znikła po', Math.round((Date.now() - t0) / 1000), 's')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
