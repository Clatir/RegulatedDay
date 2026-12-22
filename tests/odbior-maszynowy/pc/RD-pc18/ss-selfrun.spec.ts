// RD-pc18: 1.64.0-SS.4 (background „Dalej?” line; „Cofnij” of a self end → „Dalej?”), SS.5 (a flexible block starting by itself beside a running
// one – behind), SS.6 (the notice „zacznie się sam o … · Nie zaczynaj” on both bars and the tile, „Cofnij”; the bar's size).
import { expect, test } from '@playwright/test'
import { clock } from '../../../../src/shared/format'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { runDayAt, TEST_MINUTE } from '../../../helpers/testClock'
import { launch, settledBarBounds, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { leaderSettled, logOf, shot, tmpData } from './helpers'

test('1.64.0-SS.4/5/6 – zapowiedź i „Nie zaczynaj”, start obok w tle, „Dalej?” w tle, „Cofnij” końca samego', async () => {
  test.setTimeout(20 * 60_000)
  const at = runDayAt()
  const now = TEST_MINUTE
  const dataDir = tmpData('selfrun')
  const inne = DEFAULT_SETTINGS.categories.inne!
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'p', categoryId: 'analiza', name: 'Pisanie raportu', startMin: now, durationMin: 120, fixed: false, origin: 'user' },
      { id: 'g', categoryId: 'analiza', name: 'Czytanie w tle', startMin: now, durationMin: 2, fixed: false, origin: 'user', background: true },
      { id: 'z', categoryId: 'posilek', name: 'Kolacja', startMin: now + 5, durationMin: 60, fixed: false, origin: 'user', autoStart: true }
    ],
    { categories: { ...DEFAULT_SETTINGS.categories, inne: { ...inne, autoStart: true } }, at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-p')).toBeVisible({ timeout: 30_000 })
      expect(await page.evaluate(() => window.rd.timer({ a: 'start', block: 'p' }))).toMatchObject({ ok: true })
      expect(await page.evaluate(() => window.rd.timer({ a: 'start', block: 'g' }))).toMatchObject({ ok: true })
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'block.start').map((e) => `${e.block}${e.bg ? ' bg' : ''}`)).toEqual(['p', 'g bg'])

      // SS.6: the notice in the main window's bar, the desktop bar and on the tile.
      const desktop = await viewPage(app, 'bar')
      const lineId = `bar-line-autoStart:${today}:z`
      const mainLine = page.getByTestId('bar-main').getByTestId(lineId)
      const deskLine = desktop.getByTestId(lineId)
      const hour = clock((now + 5) % 1440)
      await expect(mainLine).toContainText(`Kolacja – zacznie się sam o ${hour}`, { timeout: 30_000 })
      await expect(mainLine).toContainText('Nie zaczynaj')
      await expect(deskLine).toContainText(`Kolacja – zacznie się sam o ${hour}`)
      // Three blocks side by side: the tile is narrow (3 lanes) – its hours line (with the note) is not drawn; the note is checked in ss6-tile.spec.ts.
      await shot(page, '1.64.0-SS.6-01-zapowiedz-okno')
      await shot(desktop, '1.64.0-SS.6-02-zapowiedz-pasek')
      const b0 = await settledBarBounds(app)

      // „Nie zaczynaj” on the desktop bar → „nie zacznie się sam · Cofnij”; „Cofnij” → the notice again.
      await deskLine.getByRole('button', { name: 'Nie zaczynaj' }).click()
      await expect(deskLine).toContainText('nie zacznie się sam', { timeout: 15_000 })
      await expect(deskLine.getByRole('button', { name: 'Cofnij' })).toBeVisible()
      await shot(desktop, '1.64.0-SS.6-03-nie-zaczynaj-pasek')
      const b1 = await settledBarBounds(app)
      expect(logOf(dataDir, today).some((e) => e.k === 'question.answer' && String(e.question).includes(':z'))).toBe(true)
      // A second release within 500 ms at the same spot is a double click (C8) – a person's „Cofnij” comes later.
      await page.waitForTimeout(1_200)
      await deskLine.getByRole('button', { name: 'Cofnij' }).click()
      await expect(deskLine).toContainText(`Kolacja – zacznie się sam o ${hour}`, { timeout: 15_000 })
      await expect(deskLine).not.toContainText('nie zacznie')
      const b2 = await settledBarBounds(app)
      expect(b1).toEqual(b0)
      expect(b2).toEqual(b0)

      // SS.4 (D1053): the flexible block behind, without „Zaczyna i kończy się sam”, past its planned end asks in the bar's line.
      const bgLine = page.getByTestId('bar-main').locator(`[data-testid^="bar-line-next:${today}:g:"]`)
      await expect(bgLine).toContainText('Czytanie w tle – Dalej?', { timeout: 5 * 60_000 })
      await expect(bgLine.getByRole('button', { name: 'Skończyłem' })).toBeVisible()
      await expect(bgLine.getByRole('button', { name: 'Przedłuż' })).toBeVisible()
      await shot(page, '1.64.0-SS.4-01-dalej-w-tle')
      await shot(desktop, '1.64.0-SS.4-02-dalej-w-tle-pasek')

      // SS.5: once the computer leads, „Kolacja” starts by itself at its hour beside „Pisanie raportu”, behind; the block in front goes on.
      await expect.poll(() => leaderSettled(dataDir), { timeout: 12 * 60_000, intervals: [5_000] }).toBe(true)
      await expect
        .poll(() => logOf(dataDir, today).filter((e) => e.autoRule === 'autoStart').map((e) => `${e.k} ${e.block}${e.bg ? ' bg' : ''}`), { timeout: 4 * 60_000, intervals: [3_000] })
        .toEqual(['block.start z bg'])
      const pEvents = logOf(dataDir, today).filter((e) => e.block === 'p').map((e) => e.k)
      expect(pEvents).toEqual(['block.start'])
      await shot(page, '1.64.0-SS.5-01-start-obok-w-tle')
      await shot(desktop, '1.64.0-SS.5-02-pasek')

      // SS.4: a block ending by itself („inne” – tak) ended at its plan; „Cofnij” → it runs on and the bar asks „Dalej?”.
      expect(await page.evaluate(() => window.rd.timer({ a: 'finish', block: 'p' }))).toMatchObject({ ok: true })
      expect(await page.evaluate(() => window.rd.timer({ a: 'startNew', block: 'e2e-end', categoryId: 'inne', durationMin: 1 }))).toMatchObject({ ok: true })
      await expect
        .poll(() => logOf(dataDir, today).some((e) => e.k === 'block.end' && e.block === 'e2e-end' && e.autoRule === 'autoEnd'), { timeout: 4 * 60_000, intervals: [2_000] })
        .toBe(true)
      const end = logOf(dataDir, today).find((e) => e.k === 'block.end' && e.block === 'e2e-end' && e.autoRule === 'autoEnd')!
      await shot(page, '1.64.0-SS.4-03-koniec-sam')
      expect(await page.evaluate((id) => window.rd.timer({ a: 'undo', target: id }), end.id!)).toMatchObject({ ok: true })
      const q = page.getByTestId('bar-main').getByTestId('bar-question')
      await expect(q).toContainText('Dalej?', { timeout: 60_000 })
      await page.waitForTimeout(65_000)
      // Not ended again at once.
      expect(logOf(dataDir, today).some((e) => e.k === 'block.end' && e.block === 'e2e-end')).toBe(false)
      await shot(page, '1.64.0-SS.4-04-po-cofnij-dalej')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
