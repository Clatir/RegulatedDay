/**
 * RD-pc20 – 1.42.0-SO.1 („Przesuń o…” / „Przenieś na…” only the selected; „po bloku” unselected keeps its hour), SO.2 (the axis never moves blocks:
 * a flexible block planned onto a fixed one stands beside it; running when the fixed one starts – it goes to the background and runs to its end).
 */
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, logEvents, NO_SESSIONS, seedLog, shot, startEv, startsOf, tmp, write } from './helpers'

test('1.42.0-SO.1 „Przesuń o… +30” zaznaczonych: blok „po bloku” niezaznaczony zostaje na godzinie; „Przenieś na…” jutro', async () => {
  const dataDir = tmp('so1')
  const { today } = seedAwake(dataDir, [])
  const d1 = addDays(today, 1)
  const d2 = addDays(today, 2)
  write(dataDir, paths.day(d1), {
    schema: 1, date: d1, dayType: 'zwykly', wakeMin: 8 * 60, sessions: NO_SESSIONS,
    blocks: [
      { id: 'a', categoryId: 'inne', startMin: hm(10), durationMin: 60, fixed: false, name: 'A' },
      { id: 'c', categoryId: 'inne', startMin: null, anchor: 'a', durationMin: 30, fixed: false, name: 'Po A' },
      { id: 'b', categoryId: 'inne', startMin: hm(13), durationMin: 30, fixed: false, name: 'B' },
      { id: 'x', categoryId: 'inne', startMin: hm(15), durationMin: 30, fixed: false, name: 'Inny' }
    ]
  })
  write(dataDir, paths.day(d2), { schema: 1, date: d2, dayType: 'zwykly', wakeMin: 8 * 60, sessions: NO_SESSIONS })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-c')).toContainText('11:', { timeout: 30_000 })
      const cBefore = (await page.getByTestId('block-c').textContent()) ?? ''
      await page.getByTestId('block-a').click({ modifiers: ['Control'] })
      await page.getByTestId('block-b').click({ modifiers: ['Control'] })
      await page.getByTestId('block-b').click({ button: 'right' })
      await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 2 bloki')
      await page.getByTestId('block-menu-shift').click()
      await page.getByTestId('block-menu-later').click()
      await page.getByTestId('block-menu-later-30').click()
      await expect.poll(() => startsOf(dataDir, d1), { timeout: 15_000 }).toMatchObject({ a: hm(10, 30), b: hm(13, 30), x: hm(15) })
      const c = blocksOf(dataDir, d1).find((b) => b.id === 'c')!
      test.info().annotations.push({ type: 'po-bloku', description: `${cBefore} → ${JSON.stringify({ startMin: c.startMin, anchor: c.anchor })} | kafelek ${(await page.getByTestId('block-c').textContent()) ?? ''}` })
      await expect(page.getByTestId('block-c')).toContainText(cBefore.match(/\d\d:\d\d/)![0])
      test.info().annotations.push({ type: 'linia', description: (await page.getByTestId('group-line-today').textContent()) ?? '' })
      await shot(page, '1.42.0-SO.1-1-przesun-o-30')
      // „Przenieś na…” tomorrow (the day after d1).
      await page.keyboard.press('Escape')
      await page.getByTestId('block-a').click({ modifiers: ['Control'] })
      await page.getByTestId('block-b').click({ modifiers: ['Control'] })
      await page.getByTestId('block-b').click({ button: 'right' })
      await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 2 bloki')
      await page.getByTestId('block-menu-moveto').click()
      await expect(page.getByTestId('group-move')).toBeVisible()
      test.info().annotations.push({ type: 'okno-przenies', description: ((await page.getByTestId('group-move').innerText()) ?? '').replace(/\s+/g, ' ') })
      await page.getByTestId('group-move-apply').click()
      await expect.poll(() => Object.keys(startsOf(dataDir, d2)).sort(), { timeout: 15_000 }).toEqual(['a', 'b'])
      test.info().annotations.push({ type: 'po-przeniesieniu', description: JSON.stringify({ d1: startsOf(dataDir, d1), d2: startsOf(dataDir, d2) }) })
      expect(startsOf(dataDir, d1)).toMatchObject({ c: hm(11), x: hm(15) })
      await shot(page, '1.42.0-SO.1-2-przenies')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.42.0-SO.2 elastyczny nachodzący na stały stoi obok; elastyczny biegnący przy starcie stałego idzie w tło i biegnie do końca', async () => {
  const at = runDayAt(hm(15, 40))
  const dataDir = tmp('so2')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'e', categoryId: 'inne', startMin: hm(15), durationMin: 60, fixed: false, origin: 'user', name: 'Elastyczny' },
      { id: 'f', categoryId: 'inne', startMin: hm(15, 30), durationMin: 60, fixed: true, origin: 'user', name: 'Stały' },
      { id: 'g', categoryId: 'inne', startMin: hm(17), durationMin: 60, fixed: false, origin: 'user', name: 'Na stałym' },
      { id: 'h', categoryId: 'inne', startMin: hm(17, 30), durationMin: 30, fixed: true, origin: 'user', name: 'Stały 2' }
    ],
    { at }
  )
  seedLog(dataDir, today, [startEv('e', runDayAt(hm(15), at), 'inne', 60)])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-g')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-e').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await page.waitForTimeout(1500)
      const tiles = Object.fromEntries(await Promise.all(['e', 'f', 'g', 'h'].map(async (id) => [id, { text: ((await page.getByTestId(`block-${id}`).textContent()) ?? '').replace(/\s+/g, ' '), box: await page.getByTestId(`block-${id}`).boundingBox() }] as const)))
      test.info().annotations.push({ type: 'kafelki', description: JSON.stringify(tiles) })
      // The plan's hours unchanged; g stands at 17:00 beside h (17:30).
      expect(startsOf(dataDir, today)).toMatchObject({ e: hm(15), f: hm(15, 30), g: hm(17), h: hm(17, 30) })
      expect(tiles.g!.text).toContain('17:00')
      const gb = tiles.g!.box!
      const hb = tiles.h!.box!
      expect(gb.y + gb.height).toBeGreaterThan(hb.y)
      const bar = await viewPage(app, 'bar')
      const before = (await bar.locator('body').innerText()).replace(/\s+/g, ' ')
      test.info().annotations.push({ type: 'pasek-przed-stalym', description: before.slice(0, 300) })
      await shot(page, '1.42.0-SO.2-1-obok-stalego')
      // The fixed block starts: e goes to the background, not paused, and keeps running.
      await openBlock(page.getByTestId('block-f'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await expect.poll(async () => (await bar.locator('body').innerText()).replace(/\s+/g, ' '), { timeout: 15_000 }).toMatch(/Stały/)
      await page.waitForTimeout(1500)
      const after = (await bar.locator('body').innerText()).replace(/\s+/g, ' ')
      test.info().annotations.push({ type: 'pasek-po-starcie-stalego', description: after.slice(0, 300) })
      const starts = logEvents(dataDir, today, '"block.start"')
      test.info().annotations.push({ type: 'zdarzenia', description: JSON.stringify(logEvents(dataDir, today, '"k":"block.').map((e) => [e.k, e.block, e.bg])) })
      expect(logEvents(dataDir, today, '"block.pause"').length).toBe(0)
      expect(logEvents(dataDir, today, '"block.end"').filter((e) => e.block === 'e').length).toBe(0)
      expect(starts.some((e) => e.block === 'f')).toBe(true)
      expect(logEvents(dataDir, today, '"block.fg"').some((e) => e.block === 'e' && e.bg === true)).toBe(true)
      await page.getByTestId('bar-main').getByRole('button', { name: '⋯' }).click().catch(() => undefined)
      await page.waitForTimeout(500)
      test.info().annotations.push({ type: 'pasek-okna-rozwiniety', description: ((await page.getByTestId('bar-main').innerText()) ?? '').replace(/\s+/g, ' ').slice(0, 400) })
      const eText = ((await page.getByTestId('block-e').textContent()) ?? '').replace(/\s+/g, ' ')
      test.info().annotations.push({ type: 'kafelek-e', description: eText })
      await shot(page, '1.42.0-SO.2-2-start-stalego')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
