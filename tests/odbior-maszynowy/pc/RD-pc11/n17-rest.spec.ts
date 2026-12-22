// RD-pc11 N17.1: „Przesuń resztę dnia o…” → „Później o…” → 30 min from A (1.38.0; since D708 p. 2 and D736 – 1.47.0 – every block of the rest moves rigidly, the fixed F too).
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { dayFile, NOW, shot, TOMORROW, tmp, write } from './helpers'

const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))

test('N17.1 „Później o 30” z bloku A – reszta dnia sztywno (D736: także stały F), linia „Przesunięto N bloków … · Cofnij”', async () => {
  const dir = tmp('n17')
  seedAwake(dir, [], { at: NOW })
  write(dir, paths.day(TOMORROW), {
    schema: 1,
    date: TOMORROW,
    dayType: 'zwykly',
    wakeMin: 12 * 60,
    sessions: NO_SESSIONS,
    blocks: [
      { id: 'a', categoryId: 'inne', startMin: 18 * 60, durationMin: 60, fixed: false, name: 'A' },
      { id: 'b', categoryId: 'inne', startMin: 19 * 60, durationMin: 75, fixed: false, name: 'B' },
      { id: 'f', categoryId: 'inne', startMin: 20 * 60 + 30, durationMin: 60, fixed: true, name: 'F' },
      { id: 'c', categoryId: 'inne', startMin: 21 * 60 + 30, durationMin: 30, fixed: false, name: 'C' },
      { id: 'd', categoryId: 'inne', startMin: 23 * 60, durationMin: 30, fixed: false, name: 'D' }
    ]
  })
  const starts = () => Object.fromEntries(dayFile(dir, TOMORROW).blocks.map((b) => [b.id, b.startMin]))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const tile = page.getByTestId('block-a')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile.click({ button: 'right', position: { x: 10, y: 10 } })
      await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 1 blok')
      await page.getByTestId('block-menu-rest').click()
      await page.getByTestId('block-menu-rest-later').click()
      await shot(page, 'N17.1-1-menu')
      await page.getByTestId('block-menu-rest-later-30').click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual({ a: 1110, b: 1170, f: 1260, c: 1320, d: 1410 })
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText('Przesunięto 5 bloków')
      await expect(line).toContainText('Cofnij')
      test.info().annotations.push({ type: 'linia', description: (await line.innerText()).replace(/\s+/g, ' ') })
      await expect(line).not.toContainText('nakłada się')
      await page.getByTestId('block-b').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, 'N17.1-2-po-przesunieciu')
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual({ a: 1080, b: 1140, f: 1230, c: 1290, d: 1380 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
