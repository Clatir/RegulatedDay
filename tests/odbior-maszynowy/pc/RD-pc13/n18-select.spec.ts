/**
 * RD-pc13 – N18.1, N18.2: selection in the Agenda and in the month's bars – what e2e group-select leaves: a block outside the selection untouched,
 * a plain click still opens a block; Ctrl+click on a day clears the blocks and selects the day; the right button on a bar not selected – the day's menu.
 */
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { DAY_NUMBER, launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, shot, tmp, write } from './helpers'

async function pickCategory(page: import('@playwright/test').Page, id: string): Promise<void> {
  await page.getByTestId('block-menu-category').click()
  const groups = await page.locator('[data-testid^="block-menu-group-"]').all()
  for (const g of groups) {
    await g.click()
    if ((await page.getByTestId(`block-menu-category-${id}`).count()) > 0) break
  }
  await page.getByTestId(`block-menu-category-${id}`).click()
}

test('N18.1 Agenda: Ctrl+klik trzech bloków → prawy → podkategoria; „… · Cofnij”; czwarty blok nietknięty; zwykły klik otwiera blok', async () => {
  const at = runDayAt()
  const dataDir = tmp('n18-1')
  const { today } = seedAwake(dataDir, [], { at })
  const dates = [1, 2, 3].map((n) => addDays(today, n))
  dates.forEach((d, i) =>
    write(dataDir, paths.day(d), {
      schema: 1,
      date: d,
      dayType: 'zwykly',
      sessions: { londyn: 'no', ny: 'no' },
      blocks: [
        { id: `g${i + 1}`, categoryId: 'inne', startMin: 19 * 60, durationMin: 60, fixed: false, name: `G${i + 1}` },
        ...(i === 0 ? [{ id: 'other', categoryId: 'inne', startMin: 21 * 60, durationMin: 30, fixed: false, name: 'Inny' }] : [])
      ]
    })
  )
  const cats = () => dates.flatMap((d) => blocksOf(dataDir, d).map((b) => `${b.id}:${b.categoryId}`))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-agenda').click()
      const row = (i: number) => page.getByTestId(`agenda-block-${dates[i]}-g${i + 1}`)
      await expect(row(2)).toBeVisible({ timeout: 30_000 })
      for (let i = 0; i < 3; i++) await row(i).click({ modifiers: ['Control'] })
      await expect(page.getByTestId('agenda-selection')).toContainText('Zaznaczone: 3')
      await row(1).click({ button: 'right' })
      await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 3 bloki')
      await shot(page, 'N18.1-1-menu')
      await pickCategory(page, 'analiza')
      await expect.poll(cats, { timeout: 15_000 }).toEqual(['g1:analiza', 'other:inne', 'g2:analiza', 'g3:analiza'])
      const line = page.getByTestId('group-line-week')
      await expect(line).toContainText('Zmieniono 3 bloki')
      await expect(page.getByTestId('group-line-week-undo')).toHaveText(/Cofnij/)
      test.info().annotations.push({ type: 'linia', description: (await line.textContent()) ?? '' })
      const t0 = Date.now()
      await expect(row(0)).toContainText('Analiza', { timeout: 15_000 })
      await expect(row(2)).toContainText('Analiza')
      await expect(page.getByTestId(`agenda-block-${dates[0]}-other`)).toContainText('Inne obowiązki')
      test.info().annotations.push({ type: 'agenda-odświeżenie-ms', description: String(Date.now() - t0) })
      await shot(page, 'N18.1-2-linia')
      await page.getByTestId('group-line-week-undo').click()
      await expect.poll(cats, { timeout: 15_000 }).toEqual(['g1:inne', 'other:inne', 'g2:inne', 'g3:inne'])
      // A plain click opens the block (its day in „Dziś”, its panel).
      await page.keyboard.press('Escape')
      await row(2).click()
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('block-name')).toHaveValue('G3')
      await shot(page, 'N18.1-3-zwykly-klik')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N18.2 paski miesiąca: Ctrl+klik dwóch pasków → „Zmień 2 bloki”; Ctrl+klik dnia czyści bloki i zaznacza dzień; prawy przycisk na niezaznaczonym pasku – menu dnia', async () => {
  const at = runDayAt()
  const dataDir = tmp('n18-2')
  const { today } = seedAwake(dataDir, [], { at })
  const next = addDays(`${today.slice(0, 7)}-01`, 32).slice(0, 7)
  const first = `${next}-01`
  const sunday = addDays(first, (7 - new Date(`${first}T12:00:00Z`).getUTCDay()) % 7)
  const sundays = [sunday, addDays(sunday, 7), addDays(sunday, 14)]
  sundays.forEach((d, i) => write(dataDir, paths.day(d), { schema: 1, date: d, blocks: [{ id: `m${i + 1}`, categoryId: 'inne', startMin: 19 * 60, durationMin: 60, fixed: false, name: `M${i + 1}` }] }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-calendar').click()
      await page.getByTestId('month-next').click()
      await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
      const bar = (i: number) => page.locator(`[data-testid="month-bar-${sundays[i]}"][data-block-id="m${i + 1}"]`)
      await expect(bar(2)).toBeVisible({ timeout: 30_000 })
      await bar(0).click({ modifiers: ['Control'] })
      await bar(1).click({ modifiers: ['Control'] })
      await expect(page.getByTestId('calendar-block-selection')).toContainText('Zaznaczone: 2 bloki')
      await bar(1).click({ button: 'right' })
      await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 2 bloki')
      await shot(page, 'N18.2-1-menu-blokow')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('block-menu')).toHaveCount(0)
      // The right button on the bar not selected (M3): the day's menu, not the blocks'.
      await bar(2).click({ button: 'right' })
      await expect(page.getByTestId('calendar-menu')).toBeVisible()
      await expect(page.getByTestId('block-menu')).toHaveCount(0)
      test.info().annotations.push({ type: 'menu-dnia', description: (await page.getByTestId('calendar-menu').getAttribute('aria-label')) ?? (await page.getByTestId('calendar-menu').textContent()) ?? '' })
      await shot(page, 'N18.2-2-menu-dnia')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('calendar-menu')).toHaveCount(0)
      // Ctrl+click on a day (its number): the blocks cleared, the day selected.
      const sel = page.getByTestId('calendar-block-selection')
      test.info().annotations.push({ type: 'po-menu-dnia', description: (await sel.count()) ? ((await sel.textContent()) ?? '') : 'bloki odznaczone' })
      if (!(await sel.count())) {
        await bar(0).click({ modifiers: ['Control'] })
        await bar(1).click({ modifiers: ['Control'] })
        await expect(sel).toContainText('Zaznaczone: 2 bloki')
      }
      await page.getByTestId(`day-${sundays[2]}`).click({ modifiers: ['Control'], position: DAY_NUMBER })
      await expect(page.getByTestId('calendar-block-selection')).toHaveCount(0)
      await expect(bar(0)).not.toHaveAttribute('data-marked', 'true')
      await expect(bar(1)).not.toHaveAttribute('data-marked', 'true')
      await expect(page.getByTestId(`day-${sundays[2]}`)).toHaveAttribute('aria-pressed', 'true')
      await shot(page, 'N18.2-3-dzien-zaznaczony')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
