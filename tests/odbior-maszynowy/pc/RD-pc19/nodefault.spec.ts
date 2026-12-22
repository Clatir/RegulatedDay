// RD-pc19: 1.53.1-DJ.7 and 1.53.2-DJ.8 – a day closed in the morning „Jak zapisano” (no default's marker): the block's panel chooses nothing,
// the ritual's „Zdejmij oceny”; with the day's answer – „Wszystkie domyślnie”.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { logOf, pause, setRitualFrom, shot, SHOTS } from './helpers'

async function run(page: Page, id: string): Promise<void> {
  await openBlock(page.getByTestId(`block-${id}`))
  await page.getByTestId('block-timer-start').click()
  await pause(2500)
  // Past the day's boundary a start asks for a second click (the cost of the boundary) – the user's confirmation.
  if ((await page.getByTestId('block-timer-start').count()) > 0) {
    // Past the day's maximum a start asks „Potwierdź” in a toast (the cost of the boundary) – the user's confirmation.
    const confirm = page.getByTestId('toast-action').filter({ hasText: 'Potwierdź' }).last()
    console.log('start – potwierdzenie:', await page.getByTestId('toast').allInnerTexts())
    await confirm.click()
  }
  await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
  await page.keyboard.press('Escape')
  await pause(62_000)
  await page.getByTestId('bar-main').getByRole('button', { name: /^Skończyłem/ }).first().click()
  await pause(1200)
}

test('1.53.1-DJ.7 1.53.2-DJ.8: dzień zamknięty „Jak zapisano” – panel bez wyboru, „Zdejmij oceny”', async () => {
  test.setTimeout(600_000)
  const now = Date.now()
  const yAt = runDayAt(21 * 60, now - 86_400_000)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc19-nodef-'))
  const { today: yesterday } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'inne', startMin: 21 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Pisanie' },
      { id: 'b', categoryId: 'inne', startMin: 21 * 60 + 30, durationMin: 30, fixed: false, origin: 'user', name: 'Czytanie' }
    ],
    { at: yAt, maxMin: 27 * 60 }
  )
  const today = addDays(yesterday, 1)
  setRitualFrom(dataDir, yesterday)
  let ud = ''
  // Yesterday evening: two blocks ran, the day left open.
  {
    const first = await launch({ env: { RD_DATA_DIR: dataDir }, now: yAt })
    ud = first.userData
    try {
      await first.page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(first.page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })
      await run(first.page, 'a')
      await run(first.page, 'b')
    } finally {
      await first.app.close()
    }
  }
  seedPlainDay(dataDir, today, 6 * 60)
  const at = runDayAt(8 * 60, now)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at, userData: ud })
  const soft: string[] = []
  const check = (ok: boolean, what: string) => {
    console.log(`${ok ? 'OK ' : 'ZLE'} ${what}`)
    if (!ok) soft.push(what)
  }
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // The morning: „Jak zapisano” of yesterday.
      const asWritten = page.getByTestId(`unclosed-aswritten-${yesterday}`)
      await expect(asWritten).toBeVisible({ timeout: 20_000 })
      await shot(page, '1.53.1-DJ.7-00-rano-niezamkniety')
      await asWritten.click()
      await expect.poll(() => logOf(dataDir, yesterday).filter((e) => e.k === 'ritual.close').map((e) => e.how), { timeout: 15_000 }).toEqual(['asWritten'])
      console.log('log wczoraj:', JSON.stringify(logOf(dataDir, yesterday).filter((e) => ['ritual.close', 'day.felt', 'block.felt'].includes(e.k))))
      // Yesterday in „Dziś”.
      await page.getByTestId('day-prev').click()
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 15_000 })
      // DJ.7: the panel of an ended block without a rating – nothing chosen, no „domyślnie”.
      await openBlock(page.getByTestId('block-a'))
      const felt = page.getByTestId('block-felt')
      await expect(felt).toBeVisible({ timeout: 10_000 })
      const pressed = await felt.locator('[aria-pressed="true"]').count()
      console.log('DJ.7 panel:', (await felt.innerText()).replace(/\n/g, ' | '), 'wybranych:', pressed)
      check(pressed === 0, 'DJ.7: „Jak poszło?” bez wybranego przycisku')
      check((await page.getByTestId('block-felt-default').count()) === 0, 'DJ.7: bez „domyślnie”')
      await page.screenshot({ path: join(SHOTS, '1.53.1-DJ.7-01-panel-bez-wyboru.png') })
      await page.getByTestId('block-felt-lighter').click()
      await expect.poll(() => logOf(dataDir, yesterday).filter((e) => e.k === 'block.felt' && e.ids.includes('a')).at(-1)?.feel ?? null, { timeout: 10_000 }).toBe('lighter')
      check(true, 'DJ.7: klik zapisuje ocenę')
      await page.keyboard.press('Escape')

      // DJ.8: the ritual of that day.
      const card = page.getByTestId('ritual')
      await expect(card).toBeVisible({ timeout: 15_000 })
      await card.scrollIntoViewIfNeeded()
      console.log('DJ.8 karta:', (await card.innerText()).replace(/\n/g, ' | ').slice(0, 600))
      check((await page.getByTestId('ritual-feel-day-default').count()) === 0 && (await page.getByTestId('ritual-day').locator('[aria-pressed="true"]').count()) === 0, 'DJ.8: dzień bez odpowiedzi – nic nie wybrane')
      if ((await page.getByTestId('ritual-feel-unfold').count()) === 0) await page.getByTestId('ritual-unfold').click()
      await page.getByTestId('ritual-feel-unfold').click()
      const item = (id: string) => page.locator(`[data-testid="ritual-feel-item"][data-item="${id}"]`)
      await expect(item('b')).toBeVisible()
      await item('b').getByTestId('ritual-feel-item-heavier').click()
      await expect(item('b').getByTestId('ritual-feel-item-heavier')).toHaveAttribute('aria-pressed', 'true')
      await pause(800)
      const btn = page.getByTestId('ritual-feel-all-usual')
      await expect(btn).toHaveText('Zdejmij oceny')
      await card.screenshot({ path: join(SHOTS, '1.53.2-DJ.8-01-zdejmij-oceny.png') })
      await btn.click()
      const toast = page.getByTestId('toast').filter({ hasText: /oceny zdjęte/ })
      await expect(toast.first()).toBeVisible({ timeout: 10_000 })
      console.log('DJ.8 dymek:', await toast.first().innerText())
      check(/^2 oceny zdjęte/.test((await toast.first().innerText()).trim()), 'DJ.8: dymek „2 oceny zdjęte · Cofnij”')
      const pressedAfter = await page.getByTestId('ritual-feel-list').locator('[data-testid="ritual-feel-item"] [aria-pressed="true"]').count()
      check(pressedAfter === 0 && (await page.getByTestId('ritual-feel-item-default').count()) === 0, 'DJ.8: wiersze bez wyboru po „Zdejmij oceny”')
      await card.screenshot({ path: join(SHOTS, '1.53.2-DJ.8-02-po-zdjeciu.png') })
      await toast.first().getByTestId('toast-action').click()
      await expect(item('a').getByTestId('ritual-feel-item-lighter')).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 })
      await expect(item('b').getByTestId('ritual-feel-item-heavier')).toHaveAttribute('aria-pressed', 'true')
      check(true, 'DJ.8: „Cofnij” przywraca')
      // With the day's answer („ciężej”): „Wszystkie domyślnie”.
      await page.getByTestId('ritual-feel-day-heavier').click()
      await expect(page.getByTestId('ritual-feel-day-heavier')).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 })
      await pause(800)
      await expect(btn).toHaveText('Wszystkie domyślnie')
      await btn.click()
      const toast2 = page.getByTestId('toast').filter({ hasText: /do domyślnej oceny/ })
      await expect(toast2.first()).toBeVisible({ timeout: 10_000 })
      console.log('DJ.8 dymek 2:', await toast2.first().innerText())
      check(/^2 bloki wróciły do domyślnej oceny/.test((await toast2.first().innerText()).trim()), 'DJ.8: „2 bloki wróciły do domyślnej oceny”')
      if ((await page.getByTestId('ritual-feel-list').count()) === 0) await page.getByTestId('ritual-feel-unfold').click()
      const aRow = item('a')
      check((await aRow.getByTestId('ritual-feel-item-heavier').getAttribute('aria-pressed')) === 'true' && (await aRow.getByTestId('ritual-feel-item-default').count()) === 1, 'DJ.8: wiersze wracają do „ciężej · domyślnie”')
      await card.screenshot({ path: join(SHOTS, '1.53.2-DJ.8-03-wszystkie-domyslnie-ciezej.png') })
      console.log('log wczoraj końcowy:', JSON.stringify(logOf(dataDir, yesterday).filter((e) => ['ritual.close', 'day.felt', 'block.felt'].includes(e.k)).map((e) => [e.k, e.how ?? e.feel ?? '', e.ids ?? ''])))
    })
    console.log('ZLE:', JSON.stringify(soft))
    console.log('errors:', errors)
    expect(soft).toEqual([])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
