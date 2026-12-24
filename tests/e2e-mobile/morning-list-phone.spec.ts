// D1108, D1110: telefon – „Plan poranny · 5”: jedna lista z odpowiedziami pod każdą sprawą i jedno „Zatwierdź” na całą szerokość przyklejone nad dolnym
// menu; jedno dotknięcie zapisuje check-in, wczoraj „jak zapisano”, sesję, termin i granicę, jedno „Cofnij” cofa wszystko. Dzień z niejasnym końcem czeka.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { USUAL_ANSWERS } from '../../src/shared/engine/checkin'
import { closeMorningPhones, kinds, logged, openMorning, reach, shot } from './morningPhone'
import { go } from './przegladPhone'

test.afterEach(closeMorningPhones)

test('cięższy poranek: „Zatwierdź” nad dolnym menu zapisuje wszystkie odpowiedzi, „Cofnij” cofa cały poranek', async ({ page }) => {
  const { srv, seed } = await openMorning(page, { width: 390, height: 844 })
  await expect(page.getByTestId('morning-state')).toHaveText('· 5')
  await shot(page, 'tel-390')
  const approve = page.getByTestId('morning-approve')
  // Folded by you – one row of 36 px (D978) with no room for „Zapisze: …”: while a question waits, „Zatwierdź” is only in the list, beside its words.
  await page.getByTestId('morning-toggle').tap()
  await expect(approve).toHaveCount(0)
  await expect(page.getByTestId('morning-words')).toHaveCount(0)
  expect(Math.abs((await page.getByTestId('morning-plan').boundingBox())!.height - 36)).toBeLessThanOrEqual(2)
  await shot(page, 'tel-390-zwinieta')
  await page.getByTestId('morning-toggle').tap()
  await expect(approve).toHaveCount(1)
  await expect(approve).toBeInViewport({ ratio: 1 })
  const box = (await approve.boundingBox())!
  expect(box.height).toBeGreaterThanOrEqual(44)
  expect(box.width).toBeGreaterThan(300)
  const nav = (await page.getByTestId('phone-nav-today').boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(nav.y)

  await approve.tap()
  const row = page.getByRole('status').filter({ hasText: 'Zapisano 4 odpowiedzi' })
  await expect(row).toBeVisible({ timeout: 15_000 })
  await shot(page, 'tel-390-po')
  await expect.poll(() => logged(srv, seed.today).filter((e) => e.k === 'energy.checkin').map((e) => e.answers), { timeout: 30_000 }).toEqual([USUAL_ANSWERS])
  await expect.poll(() => kinds(srv, seed.yesterday, 'ritual.close'), { timeout: 30_000 }).toEqual(['ritual.close'])
  expect(kinds(srv, seed.before, 'ritual.close')).toEqual([])
  expect(kinds(srv, seed.today, 'boundary.approve')).toEqual(['boundary.approve'])

  await row.getByTestId('toast-action').tap()
  await expect(page.getByTestId('morning-state')).toHaveText('· 5', { timeout: 15_000 })
  await expect.poll(() => [...kinds(srv, seed.today, 'energy.checkin', 'boundary.approve', 'boundary.undo'), ...kinds(srv, seed.yesterday, 'ritual.close')], { timeout: 30_000 }).toEqual(['boundary.approve', 'boundary.undo'])
})

/** What pokes out of the screen's width in the card (nothing may). */
const outside = (page: Page) =>
  page.getByTestId('morning-plan').evaluate((el) => {
    const right = document.documentElement.clientWidth
    return [...el.querySelectorAll('button, span, input')].filter((x) => x.getBoundingClientRect().right > right + 0.5 || x.getBoundingClientRect().left < -0.5).map((x) => x.textContent)
  })

test('wąski telefon (320 px): nic uciętego, odpowiedzi pod sprawą z polem dotyku 44 pt, szczegóły w miejscu', async ({ page }) => {
  await openMorning(page, { width: 320, height: 640 }, { goals: true })
  await shot(page, 'tel-320')
  expect(await outside(page)).toEqual([])
  for (const id of ['checkin-usual', 'ask-session-ny-no', 'deadline-today']) expect(await reach(page, id)).toBeGreaterThanOrEqual(44)
  await page.getByTestId('checkin-unfold').tap()
  await expect(page.getByTestId('checkin-0')).toBeVisible()
  await page.getByTestId('goals-set').scrollIntoViewIfNeeded()
  await page.getByTestId('goals-set').tap()
  await expect(page.getByTestId('goals-row').locator('input').first()).toBeVisible()
  expect(await outside(page)).toEqual([])
  await shot(page, 'tel-320-cele')
  await page.getByTestId('checkin').scrollIntoViewIfNeeded()
  await shot(page, 'tel-320-pytania')
})

test('rozmiar tekstu 130 %: karta bez przewijania w bok, „Zatwierdź” na widoku', async ({ page }) => {
  await openMorning(page, { width: 390, height: 844 })
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '130 %' }).click()
  await expect.poll(() => page.evaluate(() => document.documentElement.clientWidth)).toBe(300)
  await go(page, 'today')
  await expect(page.getByTestId('morning-rows')).toBeVisible()
  await shot(page, 'tel-130')
  expect(await outside(page)).toEqual([])
  await expect(page.getByTestId('morning-approve')).toBeInViewport({ ratio: 1 })
})
