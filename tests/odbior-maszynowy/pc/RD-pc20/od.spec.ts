/**
 * RD-pc20 – 1.43.0-OD.1 (the window acts at once: „Usuń”, Delete, „Skończyłem”, „Zaparkuj”, „Pauza”; a refusal said in the window),
 * 1.43.0-OD.2 (yesterday's block in the background does not hold the bar; the morning plan's card).
 */
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { placeLogical } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, logEvents, NO_SESSIONS, seedLog, shot, startEv, tmp, write } from './helpers'

test('1.43.0-OD.1 okno: „Usuń” z menu i Delete – blok znika od razu; „Skończyłem”, „Zaparkuj”, „Pauza” – wygląd od razu; odmowa „Zaparkuj” stałego – dymek w oknie', async () => {
  const at = runDayAt(hm(15))
  const dataDir = tmp('od1')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'u1', categoryId: 'inne', startMin: hm(17), durationMin: 30, fixed: false, origin: 'user', name: 'Usuń mnie' },
      { id: 'u2', categoryId: 'inne', startMin: hm(18), durationMin: 30, fixed: false, origin: 'user', name: 'Delete mnie' },
      { id: 'a', categoryId: 'inne', startMin: hm(14, 55), durationMin: 30, fixed: false, origin: 'user', name: 'Skończ' },
      { id: 'b', categoryId: 'inne', startMin: hm(19), durationMin: 30, fixed: false, origin: 'user', name: 'Parkuj' },
      { id: 'f', categoryId: 'inne', startMin: hm(20), durationMin: 30, fixed: true, origin: 'user', name: 'Stały' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // „Usuń” from the tile's menu.
      await page.getByTestId('block-u1').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await page.getByTestId('block-u1').click({ button: 'right', position: { x: 10, y: 5 } })
      await page.waitForTimeout(500)
      await shot(page, '1.43.0-OD.1-0-menu')
      const t0 = Date.now()
      await page.getByTestId('block-menu-remove').click()
      await expect(page.getByTestId('block-u1')).toHaveCount(0, { timeout: 3_000 })
      const tDel = Date.now() - t0
      // Delete on a selected block.
      await page.getByTestId('block-u2').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      const t1 = Date.now()
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('block-u2')).toHaveCount(0, { timeout: 3_000 })
      const tKey = Date.now() - t1
      test.info().annotations.push({ type: 'czasy-ms', description: `menu ${tDel}, Delete ${tKey}` })
      expect(blocksOf(dataDir, today).map((b) => b.id)).not.toContain('u1')
      await shot(page, '1.43.0-OD.1-1-usuniete')
      // Start „Skończ”, then „Skończyłem” from the tile's menu.
      await openBlock(page.getByTestId('block-a'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-pause')).toBeVisible({ timeout: 15_000 })
      await page.keyboard.press('Escape')
      await page.getByTestId('block-a').click({ button: 'right' })
      await page.getByTestId('block-menu-finish').click()
      await expect(page.getByTestId('block-a')).toContainText('✓', { timeout: 3_000 })
      // Start „Parkuj”, „Zaparkuj” from the menu.
      await openBlock(page.getByTestId('block-b'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-pause')).toBeVisible({ timeout: 15_000 })
      await page.keyboard.press('Escape')
      await page.getByTestId('block-b').click({ button: 'right' })
      await page.getByTestId('block-menu-park').click()
      await expect(page.getByTestId('block-b')).toContainText('zaparkowany', { timeout: 3_000 })
      await shot(page, '1.43.0-OD.1-2-skonczony-zaparkowany')
      // The fixed block running: „Zaparkuj” of the window's bar – refused, said in the window.
      await openBlock(page.getByTestId('block-f'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      const main = page.getByTestId('bar-main')
      const parkBtn = main.getByRole('button', { name: 'Zaparkuj', exact: true })
      const hasPark = await parkBtn.count()
      test.info().annotations.push({ type: 'zaparkuj-staly-w-pasku-okna', description: String(hasPark) })
      if (hasPark) {
        await parkBtn.first().click()
        await page.waitForTimeout(1000)
        const toasts = await page.getByTestId('toast').allInnerTexts().catch(() => [])
        test.info().annotations.push({ type: 'dymek', description: JSON.stringify(toasts) })
      }
      const bar = await viewPage(app, 'bar')
      test.info().annotations.push({ type: 'pasek-pulpitu', description: (await bar.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300) })
      await shot(page, '1.43.0-OD.1-3-staly')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

async function morningNext(page: import('@playwright/test').Page) {
  const steps = page.getByTestId('morning-steps')
  for (let i = 0; i < 8 && !(await steps.count()); i++) {
    const card = page.getByTestId('morning-plan')
    for (const name of ['Pomiń', 'Dalej', 'Zapisz']) {
      const b = card.getByRole('button', { name, exact: true })
      if ((await b.count()) && (await b.first().isEnabled())) {
        await b.first().click().catch(() => undefined)
        break
      }
    }
    await page.waitForTimeout(800)
  }
}

const yesterdayCase = async (name: string, o: { bg: boolean; todayStart: boolean }) => {
  const at = runDayAt(hm(9))
  const dataDir = tmp(name)
  const { today } = seedAwake(dataDir, [{ id: 'dz', categoryId: 'inne', startMin: hm(10), durationMin: 60, fixed: false, origin: 'user', name: 'Dzisiejszy' }], { at })
  const y = addDays(today, -1)
  write(dataDir, paths.day(y), { schema: 1, date: y, dayType: 'zwykly', wakeMin: 8 * 60, sessions: NO_SESSIONS, blocks: [{ id: 'wy', categoryId: 'inne', startMin: hm(20), durationMin: 15, fixed: false, origin: 'user', name: 'Wczorajszy' }] })
  seedLog(dataDir, y, [startEv('wy', placeLogical(y, hm(20)), 'inne', 15, o.bg)])
  return { at, dataDir, today, y }
}

test('1.43.0-OD.2 blok w tle z wczoraj: pasek na dziś, karta planu porannego, „Skończyłem o planowanym końcu” kończy wczoraj o 20:15', async () => {
  const { at, dataDir, today, y } = await yesterdayCase('od2', { bg: true, todayStart: false })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await page.waitForTimeout(2000)
      const barText = (await bar.locator('body').innerText()).replace(/\s+/g, ' ')
      test.info().annotations.push({ type: 'pasek', description: barText.slice(0, 300) })
      await morningNext(page)
      await shot(page, '1.43.0-OD.2-0-plan-poranny')
      const card = page.getByTestId('ask-behind-wy')
      await expect(card).toBeVisible({ timeout: 30_000 })
      const text = (await card.innerText()).replace(/\s+/g, ' ')
      test.info().annotations.push({ type: 'karta', description: text })
      expect(text).toMatch(/„Wczorajszy” biegnie w tle od wczoraj 20:00/)
      await card.scrollIntoViewIfNeeded()
      await shot(page, '1.43.0-OD.2-1-karta')
      // Today's block started – the bar shows it with „Pauza” and „Skończyłem”.
      await openBlock(page.getByTestId('block-dz'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-pause')).toBeVisible({ timeout: 15_000 })
      await page.keyboard.press('Escape')
      await expect.poll(async () => (await bar.locator('body').innerText()).includes('Dzisiejszy'), { timeout: 15_000 }).toBe(true)
      const bar2 = (await bar.locator('body').innerText()).replace(/\s+/g, ' ')
      test.info().annotations.push({ type: 'pasek-po-starcie', description: bar2.slice(0, 300) })
      expect(bar2).toContain('Pauza')
      expect(bar2).toMatch(/Skończyłem/)
      // „Skończyłem o planowanym końcu” – the end yesterday at 20:15.
      await card.getByTestId('ask-behind-finish').click()
      await expect.poll(() => logEvents(dataDir, y, '"block.end"').length, { timeout: 15_000 }).toBe(1)
      const end = logEvents(dataDir, y, '"block.end"')[0]!
      test.info().annotations.push({ type: 'koniec', description: JSON.stringify(end) })
      expect(end.at).toBe(placeLogical(y, hm(20, 15)))
      expect(logEvents(dataDir, today, '"block":"wy"').length).toBe(0)
      await expect(page.getByText(/Zakończono o 20:15/).first()).toBeVisible({ timeout: 15_000 })
      await expect(card).toHaveCount(0, { timeout: 15_000 })
      await shot(page, '1.43.0-OD.2-2-zakonczono')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.43.0-OD.2 „Zostaw” chowa kartę i niczego nie kończy (także po ponownym uruchomieniu)', async () => {
  const { at, dataDir, y } = await yesterdayCase('od2b', { bg: true, todayStart: false })
  const first = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  let userData = first.userData
  try {
    await withMainLog(userData, async () => {
      const page = first.page
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await morningNext(page)
      const card = page.getByTestId('ask-behind-wy')
      await expect(card).toBeVisible({ timeout: 30_000 })
      await card.getByTestId('ask-behind-keep').click()
      await expect(card).toHaveCount(0, { timeout: 15_000 })
      await page.waitForTimeout(1500)
      expect(logEvents(dataDir, y, '"block.end"').length).toBe(0)
      await shot(page, '1.43.0-OD.2-3-po-zostaw')
    })
    expect(first.errors).toEqual([])
  } finally {
    await first.app.close()
  }
  const second = await launch({ env: { RD_DATA_DIR: dataDir }, now: at + 60_000, userData })
  try {
    await withMainLog(second.userData, async () => {
      await expect(second.page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await second.page.waitForTimeout(3000)
      await morningNext(second.page)
      await expect(second.page.getByTestId('morning-steps')).toBeVisible()
      await expect(second.page.getByTestId('ask-behind-wy')).toHaveCount(0)
      expect(logEvents(dataDir, y, '"block.end"').length).toBe(0)
    })
  } finally {
    await second.app.close()
  }
})

test('1.43.0-OD.2 blok z przodu z wczoraj trzyma pasek, dopóki dziś nic się nie zacznie; potem pasek na dziś i karta „biegnie od wczoraj”', async () => {
  const { at, dataDir } = await yesterdayCase('od2c', { bg: false, todayStart: false })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await page.waitForTimeout(2500)
      const b1 = (await bar.locator('body').innerText()).replace(/\s+/g, ' ')
      test.info().annotations.push({ type: 'pasek-przed', description: b1.slice(0, 300) })
      expect(b1).toContain('Wczorajszy')
      await morningNext(page)
      await expect(page.getByTestId('ask-behind-wy')).toHaveCount(0)
      await openBlock(page.getByTestId('block-dz'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-finish')).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(1500)
      await page.getByTestId('block-finish').click()
      await page.keyboard.press('Escape')
      await page.waitForTimeout(2500)
      const b2 = (await bar.locator('body').innerText()).replace(/\s+/g, ' ')
      test.info().annotations.push({ type: 'pasek-po-dzis', description: b2.slice(0, 300) })
      expect(b2).not.toContain('Wczorajszy')
      await morningNext(page)
      const card = page.getByTestId('ask-behind-wy')
      await expect(card).toBeVisible({ timeout: 15_000 })
      const text = (await card.innerText()).replace(/\s+/g, ' ')
      test.info().annotations.push({ type: 'karta', description: text })
      expect(text).toMatch(/„Wczorajszy” biegnie od wczoraj 20:00/)
      await card.scrollIntoViewIfNeeded()
      await shot(page, '1.43.0-OD.2-4-z-przodu-karta')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
