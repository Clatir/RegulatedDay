import { mkdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { dataOpen, launch, viewPage } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { seed, shot, tmp } from './helpers'

test('E6d.4 baner „Dane przeniesiono do …”: bez kropki, „Przejdź” do pustego zostawia w starym, „Nie teraz” chowa do restartu, „Przejdź” do folderu z danymi przechodzi', async () => {
  const at = runDayAt()
  const root = tmp('rd-pc03-e6d4-')
  const oldDir = join(root, 'OneDrive-laptop', 'RD')
  const newDir = join(root, 'OneDrive-laptop', 'RD-przywrocone')
  mkdirSync(oldDir, { recursive: true })
  mkdirSync(newDir, { recursive: true })
  seed(oldDir, at, { sessions: false })
  // The marker as the desktop wrote it: its own absolute path (another OneDrive location) and the relative one.
  writeFileSync(join(oldDir, '.moved.json'), JSON.stringify({ to: 'C:\\Users\\Stacjonarny\\OneDrive\\RD-przywrocone', rel: relative(oldDir, newDir), at: at - 3600_000, by: 'stacjonarny' }))
  const userData = join(tmp('rd-pc03-e6d4-ud-'), 'userData')
  let l = await launch({ userData, env: { RD_DATA_DIR: oldDir }, now: at })
  try {
    await dataOpen(l.page)
    const banner = l.page.getByTestId('banner-moved')
    await expect(banner).toBeVisible({ timeout: 30_000 })
    await expect(banner).toContainText(`Dane przeniesiono do ${resolve(newDir)}`)
    await expect(banner).toContainText('Przejdź')
    await expect(banner).toContainText('Nie teraz')
    await shot(l.page, 'E6d.4-1-baner')
    // No dot in the bar / icon from the marker, the laptop stays in the old folder by itself.
    const w = await l.page.evaluate(() => window.rd.widget())
    expect(w.dot).toBe(false)
    expect(await l.page.evaluate(() => window.rd.dataView().then((v) => v.folder))).toBe(resolve(oldDir))
    // „Przejdź” to a folder without data yet: a message, the laptop stays where it was (the folder still open).
    await l.page.getByTestId('banner-moved-go').click()
    await expect(l.page.getByText(/nie otworzył się: nie ma w nim \(jeszcze\) danych Regulated Day.*zostaję przy obecnym/)).toBeVisible({ timeout: 15_000 })
    await shot(l.page, 'E6d.4-2-przejdz-pusty')
    await expect.poll(() => l.page.evaluate(() => window.rd.dataView().then((v) => `${v.status}|${v.folder}`))).toBe(`open|${resolve(oldDir)}`)
    await expect(banner).toBeVisible()
    // „Nie teraz” hides it.
    await l.page.getByTestId('banner-moved-later').click()
    await expect(banner).toHaveCount(0)
    const bar = await viewPage(l.app, 'bar')
    await expect(bar.locator('body')).not.toContainText('przeniesiono')
  } finally {
    await l.app.close()
  }
  // Until the next start: the banner back; the new folder now has the data – „Przejdź” opens it.
  seed(newDir, at, { sessions: false })
  l = await launch({ userData, env: { RD_DATA_DIR: oldDir }, now: at })
  try {
    await dataOpen(l.page)
    await expect(l.page.getByTestId('banner-moved')).toBeVisible({ timeout: 30_000 })
    await l.page.getByTestId('banner-moved-go').click()
    await expect(l.page.getByTestId('banner-moved')).toHaveCount(0, { timeout: 30_000 })
    await expect.poll(() => l.page.evaluate(() => window.rd.dataView().then((v) => `${v.status}|${v.folder}`)), { timeout: 30_000 }).toBe(`open|${resolve(newDir)}`)
    await shot(l.page, 'E6d.4-3-po-przejsciu')
    expect(l.errors.filter((e) => !e.includes('czerwony'))).toEqual([])
  } finally {
    await l.app.close()
  }
})

test('E6d.4 znacznik przyniesiony w trakcie pracy (jak przez OneDrive): baner pokazuje się sam, bez kropki', async () => {
  const at = runDayAt()
  const root = tmp('rd-pc03-e6d4b-')
  const oldDir = join(root, 'RD')
  const newDir = join(root, 'RD-nowy')
  mkdirSync(oldDir, { recursive: true })
  mkdirSync(newDir, { recursive: true })
  seed(oldDir, at, { sessions: false })
  const l = await launch({ env: { RD_DATA_DIR: oldDir }, now: at })
  try {
    await dataOpen(l.page)
    await l.page.waitForTimeout(3000)
    await expect(l.page.getByTestId('banner-moved')).toHaveCount(0)
    const t0 = Date.now()
    writeFileSync(join(oldDir, '.moved.json'), JSON.stringify({ to: '/inny/komputer/RD-nowy', rel: relative(oldDir, newDir), at, by: 'stacjonarny' }))
    await expect(l.page.getByTestId('banner-moved')).toBeVisible({ timeout: 60_000 })
    test.info().annotations.push({ type: 'banner-after-ms', description: String(Date.now() - t0) })
    expect((await l.page.evaluate(() => window.rd.widget())).dot).toBe(false)
    await shot(l.page, 'E6d.4-4-znacznik-w-trakcie')
  } finally {
    await l.app.close()
  }
})
