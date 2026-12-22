// RD-pc18: 1.64.0-SS.6 – the tile's note „zacznie się sam o …” (a click = „Nie zaczynaj”, again = „Cofnij”), „Nie zaczynaj” kept – the block does not
// start today; the notice of a group's start (every block of the group).
import { expect, test } from '@playwright/test'
import { clock, logicalClock } from '../../../../src/shared/format'
import { runDayAt, TEST_MINUTE } from '../../../helpers/testClock'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { leaderSettled, logOf, shot, tmpData } from './helpers'

test('1.64.0-SS.6 – dopisek na kaflu, „Nie zaczynaj” powstrzymuje start', async () => {
  test.setTimeout(20 * 60_000)
  const at = runDayAt()
  const now = TEST_MINUTE
  const dataDir = tmpData('ss6')
  const { today } = seedAwake(dataDir, [{ id: 'z', categoryId: 'posilek', name: 'Kolacja', startMin: now + 4, durationMin: 60, fixed: false, origin: 'user', autoStart: true }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const note = page.getByTestId('block-z-self-start')
      await expect(note).toContainText(`zacznie się sam o ${logicalClock(now + 4)}`, { timeout: 30_000 })
      const line = page.getByTestId('bar-main').getByTestId(`bar-line-autoStart:${today}:z`)
      await expect(line).toContainText(`Kolacja – zacznie się sam o ${clock(now + 4)} `)
      await page.getByTestId('block-z').scrollIntoViewIfNeeded()
      await shot(page, '1.64.0-SS.6-05-kafel-dopisek')
      await note.click()
      await expect(note).toContainText('nie zacznie się sam', { timeout: 15_000 })
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      await expect(line).toContainText('nie zacznie się sam')
      // The toast „Kolacja – nie zacznie się sam” with „Cofnij”.
      const toast = page.getByRole('status').filter({ hasText: 'nie zacznie się sam' })
      await shot(page, '1.64.0-SS.6-06-kafel-nie-zaczynaj')
      console.log('toast count', await toast.count())
      await note.click()
      await expect(note).not.toContainText('nie zacznie', { timeout: 15_000 })
      await expect(line).not.toContainText('nie zacznie')
      // „Nie zaczynaj” kept: through the block's hour (with the computer leading) nothing starts.
      await note.click()
      await expect(note).toContainText('nie zacznie się sam', { timeout: 15_000 })
      await expect.poll(() => leaderSettled(dataDir), { timeout: 12 * 60_000, intervals: [5_000] }).toBe(true)
      // Past its hour by at least 2 min of the app's clock.
      await page.waitForTimeout(2 * 60_000)
      expect(logOf(dataDir, today).filter((e) => e.block === 'z' && e.k === 'block.start')).toEqual([])
      await shot(page, '1.64.0-SS.6-07-po-godzinie-bez-startu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.64.0-SS.6 – zapowiedź startu grupy: każdy blok grupy z „Nie zaczynaj”', async () => {
  const at = runDayAt()
  const now = TEST_MINUTE
  const dataDir = tmpData('ss6g')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'posilek', name: 'Obiad', startMin: now + 4, durationMin: 30, fixed: false, origin: 'user', autoStart: true },
      { id: 'c', categoryId: 'inne', name: 'Podcast', startMin: now + 4, durationMin: 30, fixed: false, origin: 'user', alongside: 'a' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const desktop = await viewPage(app, 'bar')
      for (const [id, name] of [
        ['a', 'Obiad'],
        ['c', 'Podcast']
      ]) {
        const line = page.getByTestId('bar-main').getByTestId(`bar-line-autoStart:${today}:${id}`)
        await expect(line).toContainText(`${name} – zacznie się sam o ${clock(now + 4)}`, { timeout: 30_000 })
        await expect(line.getByRole('button', { name: 'Nie zaczynaj' })).toBeVisible()
      }
      await shot(page, '1.64.0-SS.6-08-grupa-okno')
      await shot(desktop, '1.64.0-SS.6-09-grupa-pasek')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
