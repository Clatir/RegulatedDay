/**
 * D1129: Monday's „Strona B tygodnia” has „Co poprawić (N)” – the hours and the lengths of the week ticked beforehand, a removal not; „Przyjmij zaznaczone (2)” changes
 * the template from tomorrow in one step, with one „Cofnij”; „Zatwierdź” leaves the list. The week behind it is lived in the real data folder (`weekSeed`).
 */
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { templateBlockIn, templateDurationOn, templatePlaceOn } from '../../src/shared/model/plan'
import { addDays } from '../../src/shared/time/zone'
import { launch, withMainLog } from './app'
import { dayJson } from './morningSeed'
import { forgetWeeks, openFriday, seedWeek, templateOf } from './weekSeed'

const SHOTS = process.env.RD_SHOTS ?? ''
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return
  await page.evaluate(() => document.fonts.ready.then(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)))))
  await page.screenshot({ path: join(SHOTS, `${name}.png`) })
}
const theme = async (page: Page, mode: 'dark' | 'light') => {
  await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' })
  await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(mode)
}

test.afterAll(forgetWeeks)

test('„Co poprawić (3)”: „Przyjmij zaznaczone (2)” zmienia szablon od jutra jednym krokiem, „Cofnij” oddaje; „Zatwierdź” zostawia listę', async () => {
  test.setTimeout(150_000)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-tydzien-'))
  const { today, at, template } = await seedWeek(dataDir)
  const block = (id: string, date: string) => {
    const b = templateOf(JSON.parse(readFileSync(join(dataDir, template), 'utf8')) as Record<string, unknown>).versions[0]!.blocks.find((x) => x.id === id)!
    return [templatePlaceOn(b, date).startMin, templateDurationOn(b, date), templateBlockIn(b, date)]
  }
  const tomorrow = addDays(today, 1)
  const answer = () => (dayJson(dataDir, today).asked as Record<string, string> | undefined)?.sideB ?? null
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('week-fixes-head')).toHaveText('Co poprawić (3)', { timeout: 30_000 })
      const rows = page.getByTestId('week-fix')
      await expect(rows).toHaveText(['Obiad: 4 z 5 dni około 14:0013:00 → 14:00', 'Analiza: zwykle trwa 1 h 15 min1 h → 1 h 15 min', 'Samotny spacer: 0 z 5 dniusuń z szablonu'])
      await expect(rows.nth(0).getByRole('checkbox')).toBeChecked()
      await expect(rows.nth(1).getByRole('checkbox')).toBeChecked()
      await expect(rows.nth(2).getByRole('checkbox')).not.toBeChecked()
      await expect(page.getByTestId('morning-waits')).toHaveText('Bez odpowiedzi zostaje: 3 poprawki szablonu (przyjmuje je tylko „Przyjmij zaznaczone”)')
      if (SHOTS) {
        for (const mode of ['dark', 'light'] as const) {
          await theme(page, mode)
          await shot(page, `pc-poprawki-${mode}`)
        }
        await page.getByTestId('side-b-show').click()
        await expect(page.getByTestId('side-b-table')).toBeVisible()
        await shot(page, 'pc-poprawki-tabela')
        await page.getByTestId('side-b-show').click()
      }

      await page.getByTestId('week-fixes-accept').click()
      const toast = page.getByRole('status').filter({ hasText: 'Przyjęto 2 poprawki w szablonie „Roboczy” od 20.10' })
      await expect(toast).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('side-b')).toHaveCount(0)
      await shot(page, 'pc-poprawki-przyjete')
      expect(block('obiad', tomorrow)).toEqual([14 * 60, 30, true])
      expect(block('analiza', tomorrow)).toEqual([9 * 60, 75, true])
      expect(block('spacer', tomorrow)[2]).toBe(true)
      expect(block('obiad', today)).toEqual([13 * 60, 30, true])
      expect(answer()).toBe('seen')

      await toast.getByTestId('toast-action').click()
      await expect(page.getByTestId('week-fixes-head')).toBeVisible({ timeout: 15_000 })
      await expect.poll(() => block('obiad', tomorrow)[0]).toBe(13 * 60)
      expect(answer()).toBeNull()

      // „Zatwierdź” writes the rest of the morning; the list stays for its own button.
      await page.getByTestId('morning-approve').click()
      await expect(page.getByTestId('morning-state')).toHaveText('zatwierdzony · do decyzji 1', { timeout: 15_000 })
      expect(answer()).toBeNull()
      expect(block('obiad', tomorrow)[0]).toBe(13 * 60)
      // The approved card folds, as after every „Zatwierdź” – its header counts the list still waiting.
      await page.getByTestId('morning-toggle').click()
      await expect(page.getByTestId('week-fixes-head')).toBeVisible()
      await page.getByTestId('week-fixes-later').click()
      await expect(page.getByTestId('side-b')).toHaveCount(0, { timeout: 15_000 })
      await expect.poll(answer).toBe('seen')
      expect(block('obiad', tomorrow)[0]).toBe(13 * 60)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('otwarty piątek może dodać poprawkę: jedno zdanie pod listą, z odpowiedzią na piątek znika (T6897)', async () => {
  test.setTimeout(150_000)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-piatek-'))
  const { today, at } = await seedWeek(dataDir, openFriday(false, true), 'piatek-obiad')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('week-fixes-head')).toHaveText('Co poprawić (1)', { timeout: 30_000 })
      await expect(page.getByTestId('week-fixes-more')).toHaveText('Po zamknięciu piątku może dojść jeszcze poprawka.')
      if (SHOTS)
        for (const mode of ['dark', 'light'] as const) {
          await theme(page, mode)
          await page.getByTestId('week-fixes').evaluate((el) => el.scrollIntoView({ block: 'center' }))
          await shot(page, `pc-poprawki-piatek-${mode}`)
        }
      await page.getByTestId(`unclosed-aswritten-${addDays(today, -3)}`).click()
      await expect(page.getByTestId('week-fixes-head')).toHaveText('Co poprawić (2)')
      await expect(page.getByTestId('week-fixes-more')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
