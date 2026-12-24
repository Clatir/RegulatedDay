/**
 * D1108, D1110: the morning plan as one list „do decyzji” – one „Zatwierdź” writes the check-in, yesterday „jak zapisano” (its end of work on the row), the
 * session, the due sprawa and the boundary; one „Cofnij” takes them all back. The day whose end of work is not clear waits for a click.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { USUAL_ANSWERS } from '../../src/shared/engine/checkin'
import { launch, withMainLog } from './app'
import { caseJson, dayJson, logged, seedMorning } from './morningSeed'

/** A folder for the pictures of the card (the review of a change of its look); empty – none. */
const SHOTS = process.env.RD_SHOTS ?? ''
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return
  // The colours of a changed theme fade in: the picture is taken after them.
  await page.evaluate(() => document.fonts.ready.then(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)))))
  await page.screenshot({ path: join(SHOTS, `${name}.png`) })
}

/** The dark or the light mode as the system has it („jak w systemie”, D1034), drawn. */
const theme = async (page: Page, mode: 'dark' | 'light') => {
  await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' })
  await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(mode)
}

const chosen = (page: Page, row: string) => page.locator(`[data-morning-row="${row}"] [aria-pressed="true"]`)

test('cięższy poranek: jedna lista, jedno „Zatwierdź” i jedno „Cofnij”; dzień z niejasnym końcem czeka na kliknięcie', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-poranek-'))
  const { today, yesterday, before, at } = seedMorning(dataDir)
  const kinds = (date: string, ...of: string[]) => logged(dataDir, date).filter((e) => of.includes(e.k)).map((e) => e.k)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const card = page.getByTestId('morning-plan')
      await expect(page.getByTestId('checkin')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId(`unclosed-${yesterday}`)).toContainText('Wczoraj: koniec pracy 17:40', { timeout: 15_000 })
      await expect(page.getByTestId('morning-state')).toHaveText('do decyzji 5')
      await shot(page, 'pc-lista-ciemny')

      // The answers „bez zmian” are chosen; the day before yesterday has none.
      await expect(chosen(page, 'checkin')).toHaveText('jak zwykle')
      await expect(chosen(page, `day:${yesterday}`)).toHaveText('jak zapisano')
      await expect(chosen(page, `day:${before}`)).toHaveCount(0)
      await expect(chosen(page, 'session:ny')).toHaveText('tak')
      await expect(chosen(page, 'deadline:umowa')).toHaveText('pomiń')
      await expect(page.getByTestId('morning-words')).toContainText('check-in jak zwykle, wczoraj jak zapisano, granica')
      await expect(page.getByTestId('morning-waits')).toBeVisible()
      await expect(card.getByRole('button', { name: 'Zatwierdź' })).toHaveCount(1)

      await page.getByTestId('morning-approve').click()
      const toast = page.getByRole('status').filter({ hasText: 'Zapisano 4 odpowiedzi' })
      await expect(toast).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('morning-state')).toHaveText('zatwierdzony · do decyzji 1')
      await shot(page, 'pc-po-zatwierdz')
      expect(logged(dataDir, today).filter((e) => e.k === 'energy.checkin').map((e) => e.answers)).toEqual([USUAL_ANSWERS])
      expect(kinds(today, 'boundary.approve')).toEqual(['boundary.approve'])
      expect(kinds(yesterday, 'ritual.close')).toEqual(['ritual.close'])
      expect(kinds(before, 'ritual.close')).toEqual([])
      expect(dayJson(dataDir, today).sessions).toMatchObject({ ny: 'yes' })
      expect(caseJson(dataDir, 'umowa').list).toBe('inbox')

      // One „Cofnij”: the whole morning asks again.
      await toast.getByTestId('toast-action').click()
      await expect(page.getByTestId('morning-state')).toHaveText('do decyzji 5', { timeout: 15_000 })
      // The approval stays written and opened again (`boundary.undo`, A6-11); the check-in is taken back.
      await expect.poll(() => kinds(today, 'energy.checkin', 'boundary.approve', 'boundary.undo'), { timeout: 15_000 }).toEqual(['boundary.approve', 'boundary.undo'])
      await expect.poll(() => kinds(yesterday, 'ritual.close'), { timeout: 15_000 }).toEqual([])
      await expect.poll(() => (dayJson(dataDir, today).sessions as Record<string, string>).ny ?? null, { timeout: 15_000 }).toBe(null)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('zdjęcia karty: jasny motyw, tekst 130 % i rozwinięte szczegóły', async () => {
  test.skip(!SHOTS, 'tylko z RD_SHOTS')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-poranek-'))
  const { yesterday, before, at } = seedMorning(dataDir, { goals: true })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await page.setViewportSize({ width: 1280, height: 1000 }).catch(() => undefined)
    await expect(page.getByTestId(`unclosed-${yesterday}`)).toBeVisible({ timeout: 30_000 })
    await theme(page, 'dark')
    await shot(page, 'pc-lista-dark')
    await page.getByTestId(`unclosed-workedUntil-${before}`).click().catch(() => undefined)
    await page.getByTestId('checkin-unfold').click()
    await page.getByTestId('goals-set').click()
    await shot(page, 'pc-szczegoly-dark')
    await theme(page, 'light')
    await shot(page, 'pc-szczegoly-light')
  } finally {
    await app.close()
  }
})
