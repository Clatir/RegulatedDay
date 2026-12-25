/**
 * D1129 on the phone: „Co poprawić (3)” under „Strona B tygodnia” of Monday's morning list – each tick and button in a finger's reach at 390 and 320 px; one tap takes
 * the ticked ones (the template on OneDrive from tomorrow, today's answer beside it), its „Cofnij” brings the list back; „Zatwierdź” says it leaves them.
 */
import type { Locator } from '@playwright/test'
import { templateDurationOn, templatePlaceOn } from '../../src/shared/model/plan'
import { addDays } from '../../src/shared/time/zone'
import { forgetWeeks, openFriday, seedWeek, templateOf } from '../e2e/weekSeed'
import { closeMorningPhones, openMorning, reach, shot } from './morningPhone'
import { expect, test } from './page-errors'

const FOLDER = 'Dokumenty/Regulated Day'
test.afterEach(closeMorningPhones)
test.afterAll(forgetWeeks)

/** The parts wider than their box or than the screen. */
const cut = (of: Locator) => of.evaluate((el) => [...el.querySelectorAll<HTMLElement>('*')].filter((x) => x.getBoundingClientRect().right > innerWidth + 0.5 || (x.clientWidth > 0 && x.scrollWidth > x.clientWidth + 1)).map((x) => x.textContent))

// The look at a larger text and in the dark (`RD_SHOTS`); the measure holds always: nothing cut or wider than the screen.
for (const [width, text, colorScheme] of [[390, '1.3', 'dark'], [320, '1.3', 'light'], [390, '1', 'dark']] as const)
  test(`${width} px, tekst × ${text}, ${colorScheme}: nic uciętego`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.emulateMedia({ colorScheme })
    await page.addInitScript((v) => localStorage.setItem('rd.phone.textSize', v), text)
    await openMorning(page, { width, height: 844 }, { days: false, fill: (dir) => seedWeek(dir) })
    if (!(await page.getByTestId('morning-steps').isVisible())) await page.getByTestId('morning-toggle').click()
    await expect(page.getByTestId('week-fixes-head')).toHaveText('Co poprawić (3)', { timeout: 30_000 })
    const row = page.getByTestId('side-b')
    expect(await cut(row)).toEqual([])
    await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await shot(page, `tel-poprawki-${width}-${text}-${colorScheme}`)
  })

for (const [width, text, colorScheme] of [[390, '1', 'light'], [320, '1.3', 'dark']] as const)
  test(`${width} px, tekst × ${text}, ${colorScheme}: zdanie o otwartym piątku pod listą, nic uciętego (T6897)`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.emulateMedia({ colorScheme })
    await page.addInitScript((v) => localStorage.setItem('rd.phone.textSize', v), text)
    await openMorning(page, { width, height: 844 }, { days: false, fill: (dir) => seedWeek(dir, openFriday(false, true), 'piatek-obiad') })
    if (!(await page.getByTestId('morning-steps').isVisible())) await page.getByTestId('morning-toggle').click()
    await expect(page.getByTestId('week-fixes-head')).toHaveText('Co poprawić (1)', { timeout: 30_000 })
    await expect(page.getByTestId('week-fixes-more')).toHaveText('Po zamknięciu piątku może dojść jeszcze poprawka.')
    const row = page.getByTestId('side-b')
    expect(await cut(row)).toEqual([])
    for (const id of ['week-fixes-accept', 'week-fixes-later']) expect(await reach(page, id), id).toBeGreaterThanOrEqual(44)
    await page.getByTestId('week-fixes-more').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await shot(page, `tel-poprawki-piatek-${width}-${text}-${colorScheme}`)
  })

for (const width of [390, 320])
  test(`${width} px: lista poprawek, „Przyjmij zaznaczone (2)” i „Cofnij”`, async ({ page }) => {
    test.setTimeout(120_000)
    let template = ''
    const { srv, seed } = await openMorning(page, { width, height: 844 }, { days: false, fill: async (dir) => ((s) => ((template = s.template), s))(await seedWeek(dir)) })
    const read = (rel: string) => JSON.parse(srv.drive.read(`${FOLDER}/${rel}`)!) as Record<string, unknown>
    const tomorrow = addDays(seed.today, 1)
    const block = (id: string) => {
      const b = templateOf(read(template)).versions[0]!.blocks.find((x) => x.id === id)!
      return [templatePlaceOn(b, tomorrow).startMin, templateDurationOn(b, tomorrow)]
    }
    const answer = () => (read(`days/${seed.today.slice(0, 4)}/${seed.today}.json`).asked as Record<string, string> | undefined)?.sideB ?? null
    const list = page.getByTestId('week-fixes')
    if (!(await page.getByTestId('morning-steps').isVisible())) await page.getByTestId('morning-toggle').click()
    await expect(page.getByTestId('week-fixes-head')).toHaveText('Co poprawić (3)', { timeout: 30_000 })
    await list.scrollIntoViewIfNeeded()
    await expect(page.getByTestId('morning-waits')).toContainText('3 poprawki szablonu (przyjmuje je tylko „Przyjmij zaznaczone”)')
    // Nothing cut, nothing beside the screen, a finger's reach.
    expect(await cut(page.getByTestId('side-b'))).toEqual([])
    for (const id of ['week-fixes-accept', 'week-fixes-later', 'side-b-show']) expect(await reach(page, id), id).toBeGreaterThanOrEqual(44)
    for (const box of await page.getByTestId('week-fix').getByRole('checkbox').all()) {
      const b = (await box.boundingBox())!
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44)
    }
    await list.evaluate((el) => el.closest('[data-testid="side-b"]')!.scrollIntoView({ block: 'center' }))
    await shot(page, `tel-poprawki-${width}`)

    await page.getByTestId('week-fixes-accept').click()
    const toast = page.getByRole('status').filter({ hasText: 'Przyjęto 2 poprawki w szablonie „Roboczy” od 20.10' })
    await expect(toast).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('side-b')).toHaveCount(0)
    await shot(page, `tel-poprawki-przyjete-${width}`)
    await expect.poll(() => [block('obiad'), block('analiza'), answer()], { timeout: 15_000 }).toEqual([[14 * 60, 30], [9 * 60, 75], 'seen'])
    await toast.getByTestId('toast-action').click()
    await expect.poll(() => [block('obiad'), block('analiza'), answer()], { timeout: 15_000 }).toEqual([[13 * 60, 30], [9 * 60, 60], null])
    await expect(page.getByTestId('week-fixes-head')).toBeVisible({ timeout: 15_000 })
  })
