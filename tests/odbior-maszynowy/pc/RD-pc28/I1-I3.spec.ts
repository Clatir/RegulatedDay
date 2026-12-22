// I1 (D468): „Cofnij” of a close of a day in the morning's „Niezamknięte dni”. I3 (D470): the quick note from the bar's „+” – „Dodano do Skrzynki: …”
// in a calm colour, the task in the inbox.
import { expect, test } from '@playwright/test'
import { launch } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { seed } from '../RD-pc02/helpers'
import { addDays } from '../../../../src/shared/time/zone'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { shot, tmp } from './helpers'

/** Tue 17.11.2026 08:00 Polish. */
const AT = Date.parse('2026-11-17T07:00:00Z')

test('I1 „Wolne” w niezamkniętych dniach – dymek z „Cofnij”, powrót na listę, „Nie pamiętam” zamyka na stałe', async () => {
  test.setTimeout(240_000)
  const today = logicalDayOf(AT)
  const [d1, d2] = [addDays(today, -1), addDays(today, -2)]
  const dir = seed(AT, { ritualFrom: d2, blocks: [{ id: 'dzis', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false }], yesterdayBlocks: [{ id: 'y1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false }] })
  mkdirSync(join(dir, 'days', d2.slice(0, 4)), { recursive: true })
  writeFileSync(join(dir, 'days', d2.slice(0, 4), `${d2}.json`), JSON.stringify({ schema: 1, date: d2, blocks: [{ id: 'b2', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false }] }))
  const first = await launch({ env: { RD_DATA_DIR: dir }, now: AT })
  const userData = first.userData
  const page = first.page
  try {
    await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    const card = page.getByTestId('unclosed-days')
    await expect(card).toBeVisible({ timeout: 60_000 })
    await expect(page.getByTestId(`unclosed-${d1}`)).toBeVisible()
    await expect(page.getByTestId(`unclosed-${d2}`)).toBeVisible()
    await shot(page, 'I1-01-niezamkniete')
    await page.getByTestId(`unclosed-free-${d1}`).click()
    await expect(page.getByTestId(`unclosed-${d1}`)).toHaveCount(0, { timeout: 15_000 })
    const toast = page.getByRole('status').filter({ hasText: 'Zamknięto' })
    await expect(toast).toBeVisible()
    const t = await toast.innerText()
    console.log('I1 dymek:', JSON.stringify(t))
    expect(t).toMatch(/Zamknięto .+: wolny/)
    await shot(page, 'I1-02-dymek-wolny')
    await toast.getByRole('button', { name: 'Cofnij' }).click()
    await expect(page.getByTestId(`unclosed-${d1}`)).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId(`unclosed-${d2}`)).toBeVisible()
    await shot(page, 'I1-03-po-cofnij')
    await page.getByTestId(`unclosed-unknown-${d1}`).click()
    await expect(page.getByTestId(`unclosed-${d1}`)).toHaveCount(0, { timeout: 15_000 })
    await expect(page.getByTestId(`unclosed-${d2}`)).toBeVisible()
    await page.waitForTimeout(3000)
    await expect(page.getByTestId(`unclosed-${d1}`)).toHaveCount(0)
    await shot(page, 'I1-04-nie-pamietam')
  } finally {
    await first.app.close()
  }
  // Opened again: d1 stays closed.
  const second = await launch({ env: { RD_DATA_DIR: dir }, now: AT + 5 * 60_000, userData })
  try {
    await expect(second.page.getByTestId('unclosed-days')).toBeVisible({ timeout: 60_000 })
    await expect(second.page.getByTestId(`unclosed-${d2}`)).toBeVisible()
    await expect(second.page.getByTestId(`unclosed-${d1}`)).toHaveCount(0)
    await shot(second.page, 'I1-05-po-ponownym-uruchomieniu')
  } finally {
    await second.app.close()
  }
})

test('I3 szybki zapis z „+” paska – „Dodano do Skrzynki: Kupić mleko” spokojnym kolorem, zadanie w Skrzynce', async () => {
  test.setTimeout(180_000)
  const dir = tmp('i3')
  seedAwake(dir, [{ id: 'a', categoryId: 'inne', startMin: 12 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at: AT })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: AT })
  try {
    await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    const bar = page.getByTestId('bar-main')
    const plus = bar.getByRole('button', { name: /Do Skrzynki/ }).first()
    await plus.click()
    const input = bar.locator('input[type="text"], input:not([type])').first()
    await expect(input).toBeVisible()
    await input.fill('Kupić mleko !jutro')
    await input.press('Enter')
    const note = bar.getByText(/Dodano do Skrzynki: Kupić mleko/)
    await expect(note).toBeVisible({ timeout: 15_000 })
    const color = await note.evaluate((el) => getComputedStyle(el).color)
    const cls = await note.evaluate((el) => el.className)
    console.log('I3 komunikat:', JSON.stringify(await note.innerText()), color, cls)
    expect(cls).not.toMatch(/rose|red|danger|error/)
    await shot(page, 'I3-01-pasek-dodano')
    // The task in the inbox (a request/task record).
    const files = existsSync(join(dir, 'requests')) ? readdirSync(join(dir, 'requests')) : []
    const recs = files.map((f) => JSON.parse(readFileSync(join(dir, 'requests', f), 'utf8')) as Record<string, unknown>)
    console.log('I3 rekordy:', JSON.stringify(recs))
    expect(recs.some((r) => JSON.stringify(r).includes('Kupić mleko'))).toBe(true)
    await page.getByTestId('nav-requests').click()
    await expect(page.getByText('Kupić mleko').first()).toBeVisible({ timeout: 15_000 })
    await shot(page, 'I3-02-skrzynka')
  } finally {
    await app.close()
  }
})
