// D1130: telefon – „Czego nie używasz?” w Ustawieniach → Moduły: cały wiersz do dotknięcia (≥ 44 pt), nic uciętego przy 320 px i tekście 130 %; odznaczony ekran
// znika z „Więcej”, „Cele miesiąca” z planu porannego, „Rutyny” i „Ocena puli” z paska, a po zaznaczeniu wszystko wraca.
import type { Page } from '@playwright/test'
import { FEATURES } from '../../src/shared/model/features'
import { expect, test } from './page-errors'
import { closeMorningPhones, openMorning, shot } from './morningPhone'
import { go } from './przegladPhone'

test.afterEach(closeMorningPhones)

const MORNING = { hour: 7 * 60, days: false, due: false, goals: true }
const list = (page: Page) => page.getByTestId('settings-features')
async function openList(page: Page): Promise<void> {
  await go(page, 'more')
  await page.getByTestId('phone-more-settings').click()
  await list(page).scrollIntoViewIfNeeded()
  await expect(list(page)).toBeVisible()
}
/** The rows: a finger's height of each, and what is cut or pokes out of the screen (nothing may). */
const rows = (page: Page) =>
  list(page).evaluate((el) => {
    const right = document.documentElement.clientWidth
    const cut = [...el.querySelectorAll('h3, p, label, label span')].filter((x) => x.getBoundingClientRect().right > right + 0.5 || x.getBoundingClientRect().left < -0.5 || (x as HTMLElement).scrollWidth > (x as HTMLElement).clientWidth + 1 && getComputedStyle(x).display !== 'inline')
    return { heights: [...el.querySelectorAll('label')].map((x) => x.getBoundingClientRect().height), cut: cut.map((x) => x.textContent) }
  })
const set = async (page: Page, id: string, on: boolean) => {
  const box = page.getByTestId(`feature-${id}`)
  if ((await box.isChecked()) !== on) await page.getByTestId(`field-feature-${id}`).tap()
  await expect(box).toBeChecked({ checked: on })
}

test('odznaczone znikają z „Więcej” i z planu porannego, zaznaczone wracają; wiersz ma pole dotyku 44 pt (D1130)', async ({ page }) => {
  await openMorning(page, { width: 390, height: 844 }, MORNING)
  await expect(page.locator('[data-morning-row="goals"]')).toBeVisible({ timeout: 15_000 })
  await openList(page)
  const at390 = await rows(page)
  expect(at390.heights).toHaveLength(FEATURES.length)
  for (const h of at390.heights) expect(h).toBeGreaterThanOrEqual(44)
  expect(at390.cut).toEqual([])
  for (const id of ['room', 'matrix']) await set(page, id, false)
  await shot(page, 'tel-lista-390')
  for (const id of FEATURES) await set(page, id, false)

  await go(page, 'more')
  for (const id of ['routines', 'room', 'stats']) await expect(page.getByTestId(`phone-more-${id}`)).toHaveCount(0)
  for (const id of ['calendar', 'templates', 'history', 'settings']) await expect(page.getByTestId(`phone-more-${id}`)).toBeVisible()
  await shot(page, 'tel-wiecej-390')
  await go(page, 'requests')
  await expect(page.getByTestId('requests')).toBeVisible()
  await expect(page.getByTestId('cases-view')).toHaveCount(0)
  await go(page, 'today')
  await expect(page.getByTestId('morning-plan')).toBeVisible()
  await expect(page.locator('[data-morning-row="goals"]')).toHaveCount(0)

  await openList(page)
  for (const id of FEATURES) await set(page, id, true)
  await go(page, 'more')
  for (const id of ['routines', 'room', 'stats']) await expect(page.getByTestId(`phone-more-${id}`)).toBeVisible()
  await go(page, 'today')
  await expect(page.locator('[data-morning-row="goals"]')).toBeVisible()
})

test('320 px i tekst 130 %: lista cała, nic uciętego (D1130)', async ({ page }) => {
  await openMorning(page, { width: 320, height: 640 }, MORNING)
  await openList(page)
  await shot(page, 'tel-lista-320')
  expect((await rows(page)).cut).toEqual([])
  await page.setViewportSize({ width: 390, height: 844 })
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '130 %' }).click()
  await expect.poll(() => page.evaluate(() => document.documentElement.clientWidth)).toBe(300)
  await openList(page)
  await shot(page, 'tel-lista-130')
  const big = await rows(page)
  expect(big.cut).toEqual([])
  for (const h of big.heights) expect(h).toBeGreaterThanOrEqual(44 / 1.3)
})
