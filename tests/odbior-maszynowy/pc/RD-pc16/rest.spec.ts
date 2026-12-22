/**
 * RD-pc16 – 1.69.0-RD.1 („Przesuń resztę dnia o…” from the block before an unstarted „Medytacja”), 1.69.0-RD.2 (a block begun by itself goes back to
 * „niezaczęty” and moves with the rest; „Cofnij” gives its start back) and 1.69.0-RD.3 („Tydzień” / „3 dni”, Ctrl+Y after „Cofnij” does nothing).
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { events, hm, shot, startsOf, tmp } from './helpers'

async function rclick(tile: Locator) {
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await tile.click({ button: 'right' })
}

async function restPick(page: Page, dir: 'later' | 'earlier', min: number) {
  const why = await page.getByTestId('block-menu-rest').getAttribute('aria-description')
  if (why) throw new Error(`„Przesuń resztę dnia o…” wyłączona: ${why}`)
  await page.getByTestId('block-menu-rest').click()
  await page.getByTestId(`block-menu-rest-${dir}`).click()
  await page.getByTestId(`block-menu-rest-${dir}-${min}`).click()
}

test('1.69.0-RD.1 „Nauka 1” 08:55, niezaczęta „Medytacja” 09:55 (przerywana ramka), o 10:20 „Resztę później o 60” z „Nauka 1”: Medytacja 10:55 jak reszta; linia liczy ją; „Cofnij” wraca', async () => {
  const at = runDayAt(hm(10, 20))
  const dataDir = tmp('rd1')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'n1', categoryId: 'nauka', startMin: hm(8, 55), durationMin: 60, fixed: false, origin: 'user', name: 'Nauka 1' },
      { id: 'med', categoryId: 'regeneracja', startMin: hm(9, 55), durationMin: 20, fixed: true, autoStart: false, origin: 'user', name: 'Medytacja' },
      { id: 'n2', categoryId: 'nauka', startMin: hm(10, 15), durationMin: 55, fixed: false, origin: 'user', name: 'Nauka 2' }
    ],
    { at }
  )
  const before = startsOf(dataDir, today)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      const med = page.getByTestId('block-med')
      await expect(med).toBeVisible({ timeout: 60_000 })
      await med.scrollIntoViewIfNeeded()
      const border = await med.evaluate((el) => getComputedStyle(el).borderStyle)
      console.log('RD.1 ramka Medytacji:', border)
      await shot(page, '1.69.0-RD.1-1-przed')
      const n1 = page.getByTestId('block-n1')
      await rclick(n1)
      await restPick(page, 'later', 60)
      await expect.poll(() => startsOf(dataDir, today), { timeout: 15_000 }).toMatchObject({ med: hm(10, 55), n2: hm(11, 15) })
      const after = startsOf(dataDir, today)
      console.log('RD.1 po przesunięciu:', JSON.stringify(after))
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText('Przesunięto')
      const lineText = await line.innerText()
      console.log('RD.1 linia:', lineText)
      // The line counts Medytacja (n1, med, n2 – 3 blocks).
      expect(lineText).toMatch(/Przesunięto 3 bloki/)
      await med.scrollIntoViewIfNeeded()
      await shot(page, '1.69.0-RD.1-2-po-przesunieciu')
      await line.getByRole('button', { name: 'Cofnij' }).click()
      await expect.poll(() => startsOf(dataDir, today), { timeout: 15_000 }).toEqual(before)
      await shot(page, '1.69.0-RD.1-3-po-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.69.0-RD.2 / RD.3 blok zaczęty sam (prowadzący) wraca do „niezaczęty” i jedzie +30; „Cofnij” oddaje start; Ctrl+Y nic nie robi; „Tydzień” – to samo; „Wcześniej o…” nie cofa startu', async () => {
  test.setTimeout(20 * 60_000)
  const at = runDayAt(hm(15))
  const dataDir = tmp('rd2')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'x', categoryId: 'inne', startMin: hm(14), durationMin: 30, fixed: false, origin: 'user', name: 'Przed' },
      { id: 'med', categoryId: 'posilek', startMin: hm(15), durationMin: 30, fixed: false, autoStart: true, origin: 'user', name: 'Obiad sam' },
      { id: 'n2', categoryId: 'inne', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', name: 'Potem' }
    ],
    { at }
  )
  const settled = () => {
    try {
      const dir = join(dataDir, '.presence')
      return readdirSync(dir).some((name) => {
        const p = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { computer?: unknown; seenLeader?: unknown; settled?: unknown }
        return p.settled === true && typeof p.computer === 'string' && p.seenLeader === p.computer
      })
    } catch {
      return false
    }
  }
  const front = (page: Page) => page.evaluate(async () => (await window.rd.widget()).block?.name ?? null)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-med')).toBeVisible({ timeout: 60_000 })
      await expect.poll(settled, { message: 'komputer nie ustalił się jako prowadzący', timeout: 11 * 60_000, intervals: [5_000] }).toBe(true)
      await expect.poll(() => events(dataDir, today).filter((e) => e.k === 'block.start' && e.block === 'med').length, { timeout: 120_000, intervals: [2_000] }).toBe(1)
      await expect.poll(() => front(page), { timeout: 30_000 }).toBe('Obiad sam')
      const startEv = events(dataDir, today).find((e) => e.k === 'block.start' && e.block === 'med')!
      console.log('RD.2 start sam:', JSON.stringify({ rule: startEv.rule, how: startEv.how }))
      await shot(page, '1.69.0-RD.2-1-zaczety-sam')
      // „Dziś”: from the block before it, later by 30.
      const x = page.getByTestId('block-x')
      await x.scrollIntoViewIfNeeded()
      await rclick(x)
      await restPick(page, 'later', 30)
      await expect.poll(() => startsOf(dataDir, today), { timeout: 20_000 }).toMatchObject({ med: hm(15, 30), n2: hm(16, 30) })
      await expect.poll(() => front(page), { timeout: 20_000 }).not.toBe('Obiad sam')
      await expect(page.getByTestId('group-line-today')).toContainText('Przesunięto')
      console.log('RD.2 linia:', await page.getByTestId('group-line-today').innerText())
      await page.getByTestId('block-med').scrollIntoViewIfNeeded()
      await shot(page, '1.69.0-RD.2-2-po-przesunieciu-niezaczety')
      // „Cofnij”: the hours and its start back.
      await page.getByTestId('group-line-today').getByRole('button', { name: 'Cofnij' }).click()
      await expect.poll(() => startsOf(dataDir, today), { timeout: 20_000 }).toMatchObject({ med: hm(15), n2: hm(16) })
      await expect.poll(() => front(page), { timeout: 20_000 }).toBe('Obiad sam')
      await page.waitForTimeout(3000)
      console.log('RD.2 dymki po Cofnij (ze startem):', JSON.stringify(await page.locator('[role="status"]').allInnerTexts()))
      await shot(page, '1.69.0-RD.2-3-po-cofnij-start-wrocil')
      // Ctrl+Y: nothing (such a shift cannot be redone).
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.keyboard.press('Control+y')
      await page.waitForTimeout(3000)
      expect(startsOf(dataDir, today)).toMatchObject({ med: hm(15), n2: hm(16) })
      expect(await front(page)).toBe('Obiad sam')
      await shot(page, '1.69.0-RD.3-1-ctrl-y-nic')
      // „Wcześniej o…” 15 from the block before: the start begun by itself stays.
      await page.keyboard.press('Escape')
      await page.waitForTimeout(500)
      await x.scrollIntoViewIfNeeded()
      await rclick(x)
      const menuShown = await page.getByTestId('block-menu-rest').isVisible({ timeout: 5_000 }).catch(() => false)
      if (!menuShown) {
        await shot(page, '1.69.0-RD.2-4x-menu-przed')
        console.log('RD.2 menu „Przed” bez „Przesuń resztę”:', await page.locator('[role="menu"]').allInnerTexts().catch(() => []))
        await page.keyboard.press('Escape')
        await rclick(page.getByTestId('block-med'))
      }
      await restPick(page, 'earlier', 15)
      await page.waitForTimeout(3000)
      expect(await front(page)).toBe('Obiad sam')
      expect(startsOf(dataDir, today).med).toBe(hm(15))
      const undos = events(dataDir, today).filter((e) => e.k === 'undo')
      console.log('RD.2 wcześniej: start', startsOf(dataDir, today).med, 'undo:', undos.length)
      await shot(page, '1.69.0-RD.2-4-wczesniej-start-zostaje')
      if (await page.getByTestId('group-line-today').getByRole('button', { name: 'Cofnij' }).count()) await page.getByTestId('group-line-today').getByRole('button', { name: 'Cofnij' }).click()
      // RD.3 – „Tydzień”: the column of today, the same move.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const wx = page.getByTestId(`week-block-${today}-x`)
      await expect(wx).toBeVisible({ timeout: 30_000 })
      await wx.scrollIntoViewIfNeeded()
      await rclick(wx)
      await shot(page, '1.69.0-RD.3-2-tydzien-menu')
      await restPick(page, 'later', 30)
      await expect.poll(() => startsOf(dataDir, today), { timeout: 20_000 }).toMatchObject({ med: hm(15, 30), n2: hm(16, 30) })
      await expect.poll(() => front(page), { timeout: 20_000 }).not.toBe('Obiad sam')
      await shot(page, '1.69.0-RD.3-3-tydzien-po-przesunieciu')
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.keyboard.press('Control+z')
      await expect.poll(() => startsOf(dataDir, today), { timeout: 20_000 }).toMatchObject({ med: hm(15), n2: hm(16) })
      await expect.poll(() => front(page), { timeout: 20_000 }).toBe('Obiad sam')
      await page.waitForTimeout(3000)
      console.log('RD.3 dymki po Ctrl+Z w Tygodniu (ze startem):', JSON.stringify(await page.locator('[role="status"]').allInnerTexts()))
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.keyboard.press('Control+y')
      await page.waitForTimeout(3000)
      expect(startsOf(dataDir, today)).toMatchObject({ med: hm(15), n2: hm(16) })
      // „3 dni”: the menu is on for the same block.
      await page.getByTestId('week-mode-3days').click()
      const tx = page.getByTestId(`week-block-${today}-x`)
      await expect(tx).toBeVisible({ timeout: 30_000 })
      await rclick(tx)
      expect(await page.getByTestId('block-menu-rest').getAttribute('aria-description')).toBeNull()
      await shot(page, '1.69.0-RD.3-4-3dni-menu')
      await page.keyboard.press('Escape')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.69.0-RD.3 przesunięcie bez cofniętych startów: Ctrl+Y ponawia jak dotąd', async () => {
  const at = runDayAt(hm(15))
  const dataDir = tmp('rd3')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'inne', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', name: 'A' },
      { id: 'b', categoryId: 'inne', startMin: hm(17), durationMin: 30, fixed: false, origin: 'user', name: 'B' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 60_000 })
      await rclick(page.getByTestId('block-a'))
      await restPick(page, 'later', 30)
      await expect.poll(() => startsOf(dataDir, today), { timeout: 15_000 }).toEqual({ a: hm(16, 30), b: hm(17, 30) })
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.keyboard.press('Control+z')
      await expect.poll(() => startsOf(dataDir, today), { timeout: 15_000 }).toEqual({ a: hm(16), b: hm(17) })
      const msg = page.locator('[role="status"]', { hasText: 'Cofnięto' }).last()
      await expect(msg).toBeVisible({ timeout: 15_000 })
      console.log('RD.3 dymek po Ctrl+Z (bez startów):', (await msg.innerText()).replace(/\n/g, ' | '))
      await page.waitForTimeout(1500)
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.keyboard.press('Control+y')
      await expect.poll(() => startsOf(dataDir, today), { timeout: 15_000 }).toEqual({ a: hm(16, 30), b: hm(17, 30) })
      await shot(page, '1.69.0-RD.3-5-ctrl-y-ponawia')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.69.0-RD.2 / RD.3 blok zaczęty przez Ciebie („Zacznij”) zostaje przy „Resztę później o…”; linia „Nachodzi na… · Przesuń resztę o N min” przesuwa resztę', async () => {
  const at = runDayAt(hm(15))
  const dataDir = tmp('rd2u')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'x', categoryId: 'inne', startMin: hm(13), durationMin: 30, fixed: false, origin: 'user', name: 'Przed' },
      { id: 'a', categoryId: 'inne', startMin: hm(14, 30), durationMin: 20, fixed: false, origin: 'user', name: 'Mój zaczęty' },
      { id: 'n2', categoryId: 'inne', startMin: hm(15, 10), durationMin: 30, fixed: false, origin: 'user', name: 'Potem' },
      { id: 'n3', categoryId: 'inne', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', name: 'Jeszcze później' }
    ],
    { at }
  )
  const front = (page: Page) => page.evaluate(async () => (await window.rd.widget()).block?.name ?? null)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 60_000 })
      expect(await page.evaluate(() => window.rd.timer({ a: 'start', block: 'a' }))).toMatchObject({ ok: true })
      await expect.poll(() => front(page), { timeout: 20_000 }).toBe('Mój zaczęty')
      const startsA = () => events(dataDir, today).filter((e) => e.k === 'block.start' && e.block === 'a').length
      expect(startsA()).toBe(1)
      // „Nachodzi na „Potem” · Przesuń resztę o N min”: it runs 15:00–15:20 into „Potem” at 15:10.
      const over = page.getByText(/Nachodzi na „Potem”/)
      await expect(over).toBeVisible({ timeout: 20_000 })
      const lineBox = over.locator('xpath=..')
      console.log('RD.3 linia:', (await lineBox.innerText()).replace(/\n/g, ' | '))
      await shot(page, '1.69.0-RD.3-6-nachodzi-na')
      await page.getByRole('button', { name: /Przesuń resztę o \d+ min/ }).first().click()
      await expect.poll(() => startsOf(dataDir, today), { timeout: 20_000 }).toMatchObject({ n2: hm(15, 20), n3: hm(16, 10) })
      expect(await front(page)).toBe('Mój zaczęty')
      expect(startsA()).toBe(1)
      expect(events(dataDir, today).filter((e) => e.k === 'undo').length).toBe(0)
      await shot(page, '1.69.0-RD.3-7-po-przesun-reszte')
      const line = page.getByTestId('group-line-today')
      await expect(line).toBeVisible({ timeout: 10_000 })
      await line.getByRole('button', { name: 'Cofnij' }).click()
      await expect.poll(() => startsOf(dataDir, today), { timeout: 20_000 }).toMatchObject({ n2: hm(15, 10), n3: hm(16) })
      // „Resztę później o 30” from the block before: the block you began stays where it runs, with its start.
      const x = page.getByTestId('block-x')
      await x.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await x.click({ button: 'right' })
      await restPick(page, 'later', 30)
      await expect.poll(() => startsOf(dataDir, today), { timeout: 20_000 }).toMatchObject({ n2: hm(15, 40), n3: hm(16, 30) })
      await page.waitForTimeout(1500)
      expect(await front(page)).toBe('Mój zaczęty')
      expect(startsA()).toBe(1)
      expect(events(dataDir, today).filter((e) => e.k === 'undo').length).toBe(0)
      console.log('RD.2 zaczęty przez Ciebie po „Resztę później o 30”:', JSON.stringify(startsOf(dataDir, today)), await line.innerText())
      await page.getByTestId('block-a').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, '1.69.0-RD.2-5-zaczety-przez-ciebie-zostaje')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
