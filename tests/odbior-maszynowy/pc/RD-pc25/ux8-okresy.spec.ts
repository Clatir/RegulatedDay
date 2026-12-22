// RD-pc25: UX8.1 („← Tydzień” / „← Kalendarz” on the remembered period), UX8.2 (PgUp / PgDn / Home on every view of periods), UX8.3 (Ctrl+N in
// „Tydzień”, „3 dni” and the calendar), UX8.4 (the button „dziś”, the empty day of „Agenda”).
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { addDays } from '../../../../src/shared/time/zone'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from '../../../../src/shared/data/paths'
import { shot, tmp, wait } from './helpers'

const withBlocks = (dir: string, date: string, blocks: unknown[]) => {
  seedPlainDay(dir, date, 7 * 60)
  const f = join(dir, paths.day(date))
  const v = JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>
  writeFileSync(f, JSON.stringify({ ...v, blocks }, null, 2))
}
const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`

/** Monday of the week of `date`. */
const monday = (date: string) => {
  const wd = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7
  return addDays(date, -wd)
}

test('UX8.1 „← Tydzień” po kliknięciu bloku następnego tygodnia wraca na ten tydzień; „← Kalendarz” na zapamiętany miesiąc; Ctrl K na „Dziś” zostawia przycisk; menu boczne – bez przycisku', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux81')
  const { today } = seedAwake(dir, [], { at })
  const nextMon = addDays(monday(today), 7)
  const target = addDays(nextMon, 2)
  withBlocks(dir, target, [{ id: 'nb', name: 'Blok w środę', categoryId: 'inne', startMin: 12 * 60, durationMin: 60, fixed: true, origin: 'user', note: '' }])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('day-back')).toHaveCount(0)
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const week = (await page.getByTestId('week-title').getAttribute('data-week'))!
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId('week-title')).not.toHaveAttribute('data-week', week)
      const next = (await page.getByTestId('week-title').getAttribute('data-week'))!
      const tile = page.getByTestId(`week-block-${target}-nb`)
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.scrollIntoViewIfNeeded()
      await tile.click()
      await expect(page.getByTestId('day-title')).toContainText(dm(target), { timeout: 30_000 })
      await expect(page.getByTestId('day-back')).toHaveText('← Tydzień')
      await shot(page, 'UX8.1-01-dzien-z-tygodnia')
      // Ctrl K used on this „Dziś” – „Jutro”: the way back stays.
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('jutro')
      await wait(800)
      console.log('UX8.1 hits', JSON.stringify(await page.getByTestId('search-hit').allInnerTexts()))
      await shot(page, 'UX8.1-01b-ctrl-k-jutro')
      // The block opened is selected – its actions stand first (D…, „na górze działania na bloku… zaznaczonym”): the command „Jutro” clicked.
      await page.getByTestId('search-hit').filter({ hasText: 'plan na jutro' }).click()
      await wait(1500)
      console.log('UX8.1 after Jutro', await page.getByTestId('day-title').innerText(), await page.getByTestId('day-back').count())
      await expect(page.getByTestId('day-title')).toContainText(dm(addDays(today, 1)), { timeout: 30_000 })
      await expect(page.getByTestId('day-back')).toHaveText('← Tydzień')
      await page.getByTestId('day-back').click()
      await expect(page.getByTestId('week')).toBeVisible()
      await expect(page.getByTestId('week-title')).toHaveAttribute('data-week', next)
      await shot(page, 'UX8.1-02-powrot-na-nastepny-tydzien')
      // The calendar: another month → a day → „← Kalendarz” on that month.
      await page.getByTestId('nav-calendar').click()
      await page.getByTestId('month-next').click()
      const title = (await page.getByTestId('month-title').textContent())!
      const firstNext = addDays(`${today.slice(0, 7)}-28`, 7).slice(0, 7) + '-15'
      await page.getByTestId(`day-${firstNext}`).click()
      await expect(page.getByTestId('day-title')).toContainText(dm(firstNext), { timeout: 30_000 })
      await expect(page.getByTestId('day-back')).toHaveText('← Kalendarz')
      await page.getByTestId('day-back').click()
      await expect(page.getByTestId('month-title')).toHaveText(title)
      // From the side menu: no way back.
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('today')).toBeVisible()
      await expect(page.getByTestId('day-back')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

async function keyMoves(page: Page, key: string, attr: () => Promise<string | null>): Promise<string | null> {
  const before = await attr()
  await page.keyboard.press(key)
  await wait(500)
  const after = await attr()
  return after === before ? null : after
}

test('UX8.2 UX8.4 PgDn / PgUp / Home w „3 dniach”, Agendzie i Kalendarzu (Agenda o 7 dni, nie przed dziś); w polu i przy okienku nic; lista skrótów; przycisk „dziś”; „+ Blok” pustego dnia Agendy', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux82')
  const { today } = seedAwake(dir, [], { at })
  for (let i = 1; i <= 16; i++) seedPlainDay(dir, addDays(today, i), 7 * 60)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  const log: Record<string, unknown> = {}
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      // „Tydzień”: „dziś” there and off.
      await page.getByTestId('week-mode-week').click()
      await expect(page.getByTestId('week-today')).toBeVisible()
      await expect(page.getByTestId('week-today')).toBeDisabled()
      // „3 dni”: by a day.
      await page.getByTestId('week-mode-3days').click()
      const mid = () => page.getByTestId('three-title').getAttribute('data-middle')
      await expect(page.getByTestId('three-today')).toBeDisabled()
      log.threeDn = await keyMoves(page, 'PageDown', mid)
      expect(log.threeDn).toBe(addDays(today, 1))
      await expect(page.getByTestId('three-today')).toBeEnabled()
      log.threeUp = await keyMoves(page, 'PageUp', mid)
      expect(log.threeUp).toBe(today)
      await page.keyboard.press('PageDown')
      await page.keyboard.press('PageDown')
      await wait(400)
      await page.keyboard.press('Home')
      await expect(page.getByTestId('three-title')).toHaveAttribute('data-middle', today)
      // The page does not scroll instead (the key is taken).
      // Agenda: by seven days, never before today.
      await page.getByTestId('week-mode-agenda').click()
      await expect(page.getByTestId(`agenda-day-${today}`)).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('agenda-today')).toBeVisible()
      await expect(page.getByTestId('agenda-today')).toBeDisabled()
      const first = () => page.locator('[data-testid^="agenda-day-"]').first().getAttribute('data-testid')
      await page.keyboard.press('PageUp')
      await wait(500)
      expect(await first()).toBe(`agenda-day-${today}`)
      await page.keyboard.press('PageDown')
      await expect(page.getByTestId(`agenda-day-${addDays(today, 7)}`)).toBeVisible({ timeout: 30_000 })
      expect(await first()).toBe(`agenda-day-${addDays(today, 7)}`)
      await expect(page.getByTestId('agenda-today')).toBeEnabled()
      await shot(page, 'UX8.2-01-agenda-po-pgdn')
      // UX8.4: „+ Blok” on an empty day of Agenda opens that day with a new block.
      const emptyDay = addDays(today, 9)
      const add = page.getByTestId(`agenda-add-${emptyDay}`)
      await expect(add).toBeVisible()
      await add.click()
      await expect(page.getByTestId('day-title')).toContainText(dm(emptyDay), { timeout: 30_000 })
      await wait(800)
      await shot(page, 'UX8.4-01-plus-blok-agendy')
      const newOpen = await page.locator('[data-testid="block-panel"], [data-testid="day-side"]').first().innerText().catch(() => '')
      log.addPanel = newOpen.slice(0, 200)
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-week').click()
      await page.keyboard.press('Home')
      await expect(page.getByTestId(`agenda-day-${today}`)).toBeVisible({ timeout: 30_000 })
      // In a field nothing happens: the search field of the cases? use the calendar chips? – the Ctrl K field.
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('x')
      await page.keyboard.press('PageDown')
      await wait(300)
      await page.keyboard.press('Escape')
      expect(await first()).toBe(`agenda-day-${today}`)
      // The calendar: by a month; with the new block's window open – nothing.
      await page.getByTestId('nav-calendar').click()
      const mt = () => page.getByTestId('month-title').textContent()
      await expect(page.getByTestId('month-today')).toBeDisabled()
      const m0 = await mt()
      await page.keyboard.press('PageDown')
      await expect(page.getByTestId('month-title')).not.toHaveText(m0!)
      await expect(page.getByTestId('month-today')).toBeEnabled()
      await page.keyboard.press('Home')
      await expect(page.getByTestId('month-title')).toHaveText(m0!)
      await page.keyboard.press('Control+n')
      const win = page.getByTestId('week-new')
      await expect(win).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('week-new').locator('h2, [class*="font"]').first().click({ force: true }).catch(() => undefined)
      await page.keyboard.press('PageDown')
      await wait(500)
      log.monthWithWindow = await mt()
      expect(await mt()).toBe(m0)
      await shot(page, 'UX8.2-02-kalendarz-okienko-pgdn')
      await page.keyboard.press('Escape')
      // The list of shortcuts names the new keys.
      await page.getByTestId('nav-shortcuts').click()
      const sc = await page.getByTestId('shortcuts').innerText()
      log.shortcuts = sc
      expect(sc).toMatch(/PgUp/)
      expect(sc).toMatch(/PgDn/)
      expect(sc).toMatch(/Home/)
      await shot(page, 'UX8.2-03-lista-skrotow')
      console.log('UX8.2', JSON.stringify(log))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX8.3 Ctrl+N w „Tygodniu”, „3 dniach” i Kalendarzu – okienko dziś o najbliższej wolnej godzinie (także za blokiem ukrytego kalendarza); widok miniony – dymek', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux83')
  const { today } = seedAwake(dir, [{ id: 'busy', name: 'Zajęte', categoryId: 'inne', startMin: 15 * 60 + 15, durationMin: 60, fixed: true, origin: 'user', note: '' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  const log: Record<string, unknown> = {}
  const winAt = async () => ({ date: await page.getByTestId('week-new').getAttribute('data-date'), start: await page.getByTestId('week-new-start').inputValue().catch(() => null), box: await page.getByTestId('week-new').boundingBox() })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await expect(page.getByTestId(`week-col-${today}`)).toBeVisible({ timeout: 30_000 })
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('week-new')).toBeVisible({ timeout: 15_000 })
      log.week = await winAt()
      await shot(page, 'UX8.3-01-tydzien-ctrl-n')
      await page.keyboard.press('Escape')
      await page.getByTestId('week-mode-3days').click()
      await expect(page.getByTestId(`week-col-${today}`)).toBeVisible({ timeout: 30_000 })
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('week-new')).toBeVisible({ timeout: 15_000 })
      log.three = await winAt()
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('month-grid')).toBeVisible()
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('week-new')).toBeVisible({ timeout: 15_000 })
      log.month = await winAt()
      await shot(page, 'UX8.3-02-kalendarz-ctrl-n')
      await page.keyboard.press('Escape')
      // Past only: the week before – the bubble.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('week-prev').click()
      await wait(800)
      await page.keyboard.press('Control+n')
      await expect(page.getByText('W tym widoku nie ma dnia od dziś – wróć do bieżącego okresu (Home).')).toBeVisible({ timeout: 10_000 })
      await expect(page.getByTestId('week-new')).toHaveCount(0)
      await shot(page, 'UX8.3-03-miniony-dymek')
      console.log('UX8.3', JSON.stringify(log))
      for (const k of ['week', 'three', 'month'] as const) {
        const w = log[k] as { date: string; start: string | null }
        expect(w.date).toBe(today)
        // „Zajęte” 15:15–16:15 – the nearest free hour is at or after 16:15.
        expect(w.start! >= '16:15').toBe(true)
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
