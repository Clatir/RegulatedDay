/**
 * D1109: „Zatwierdź” of the morning plan on the bar – the desktop bar, the icon's panel and the main window's bar have „Plan poranny czeka · Zatwierdź · Otwórz”
 * with what it writes, at once under „Jak się czujesz?”; one click writes the whole morning „bez zmian” (yesterday closed too), „Cofnij” takes it back.
 * D1111: „Check-in „jak zwykle” przyjmuje się sam” – its switch in the settings, off by default; and the day whose check-in accepted itself: the line „Check-in
 * przyjęty: jak zwykle · Zmień”, the card's row, your answer in its place (the leader's own write – `tests/fs/checkin-auto.test.ts`: it settles for minutes).
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { acceptedCheckinEvent, USUAL_ANSWERS } from '../../src/shared/engine/checkin'
import { derivedId } from '../../src/shared/model/ids'
import type { PlanBlock } from '../../src/shared/model/plan'
import { block, Scenario } from '../unit/engine/dsl'
import { launch, viewPage, withMainLog } from './app'
import { dayJson, logged, morningDay, seedMorning } from './morningSeed'

/** A folder for the pictures (the review of a change of the look); empty – none. */
const SHOTS = process.env.RD_SHOTS ?? ''
const shot = async (page: Page, name: string, clip?: string) => {
  if (!SHOTS) return
  await page.evaluate(() => document.fonts.ready.then(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)))))
  await (clip ? page.getByTestId(clip).screenshot({ path: join(SHOTS, `${name}.png`) }) : page.screenshot({ path: join(SHOTS, `${name}.png`) }))
}
const theme = async (page: Page, mode: 'dark' | 'light') => {
  await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' })
  await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(mode)
}

test('„Zatwierdź” na pasku zapisuje cały poranek bez zmian, „Cofnij” go cofa; pasek pulpitu i panel ikony mają tę samą linię (D1109)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-pasek-poranek-'))
  // 07:00: the wake 04:00 (`seedAwake`), the reminder from 04:30 to 07:30.
  const { today, yesterday, before, at } = seedMorning(dataDir, { hour: 7 * 60 })
  const kinds = (date: string, ...of: string[]) => logged(dataDir, date).filter((e) => of.includes(e.k)).map((e) => e.k)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      const line = (p: Page) => p.getByTestId(`bar-line-remind:${today}:morning`)
      await expect(page.getByTestId(`bar-line-remind:${today}:checkin`)).toBeVisible({ timeout: 30_000 })
      await expect(line(page)).toContainText('Plan poranny czeka', { timeout: 30_000 })
      await expect(line(page).getByRole('button')).toHaveText(['Zatwierdź', 'Otwórz'])
      await expect(line(page).getByTestId('bar-detail-remind')).toContainText('Zapisze: check-in jak zwykle, wczoraj jak zapisano')
      for (const view of ['bar', 'panel'] as const) {
        const other = await viewPage(app, view)
        await expect(line(other).getByRole('button')).toHaveText(['Zatwierdź', 'Otwórz'])
        for (const mode of ['dark', 'light'] as const) {
          if (!SHOTS) continue
          await theme(other, mode)
          await shot(other, `pc-${view}-poranek-${mode}`)
        }
      }
      for (const mode of ['dark', 'light'] as const) {
        if (!SHOTS) continue
        await theme(page, mode)
        await shot(page, `pc-okno-poranek-${mode}`)
      }

      // Without opening the card's answers: the whole morning in one click.
      await line(page).getByRole('button', { name: /^Zatwierdź/ }).click()
      const done = page.getByTestId(`bar-line-morningDone:${today}`)
      await expect(done).toContainText('Zapisano 4 odpowiedzi', { timeout: 15_000 })
      await shot(page, 'pc-okno-po-zatwierdz')
      expect(logged(dataDir, today).filter((e) => e.k === 'energy.checkin').map((e) => e.answers)).toEqual([USUAL_ANSWERS])
      expect(kinds(today, 'boundary.approve')).toEqual(['boundary.approve'])
      expect(kinds(yesterday, 'ritual.close')).toEqual(['ritual.close'])
      // The day before with no end of work confirmed is never closed by a guess: it stays on the card.
      expect(kinds(before, 'ritual.close')).toEqual([])
      await expect(page.getByTestId('morning-state')).toHaveText('zatwierdzony · do decyzji 1', { timeout: 15_000 })

      await page.getByTestId('bar-act-morningDone-undo').click()
      await expect(page.getByTestId('morning-state')).toHaveText('do decyzji 5', { timeout: 15_000 })
      await expect.poll(() => kinds(today, 'energy.checkin', 'boundary.approve', 'boundary.undo'), { timeout: 15_000 }).toEqual(['boundary.approve', 'boundary.undo'])
      await expect.poll(() => kinds(yesterday, 'ritual.close'), { timeout: 15_000 }).toEqual([])
      await expect.poll(() => (dayJson(dataDir, today).sessions as Record<string, string>).ny ?? null, { timeout: 15_000 }).toBe(null)
      await expect(line(page)).toBeVisible({ timeout: 15_000 })
      await expect(done).toHaveCount(0)

      // An answer chosen on the card is never written over: „Zatwierdź” waits there.
      await page.getByTestId('ask-session-ny-no').click()
      await expect(line(page).getByRole('button')).toHaveText(['Otwórz'], { timeout: 15_000 })
      await expect(line(page)).toContainText('Zaznaczone odpowiedzi czekają na karcie „Plan poranny”.')
      await shot(page, 'pc-okno-zaznaczone')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

/** Today at 10:02 with „Raport” begun at 10:00 and its check-in accepted then, as the app logged them; the setting on. */
function seedAccepted(dir: string): { today: string; at: number } {
  const today = morningDay()
  const plan: PlanBlock[] = [block({ id: 'raport', cat: 'analiza', at: '10:00', min: 90, origin: 'user' }), block({ id: 'obiad', cat: 'posilek', at: '13:00', min: 30, origin: 'user' })]
  seedMorning(dir, { sessions: false, days: false, due: false, hour: 10 * 60 + 2, blocks: plan.map((b) => ({ ...b })) })
  const rd = join(dir, paths.settings)
  const raw = JSON.parse(readFileSync(rd, 'utf8')) as Record<string, unknown>
  writeFileSync(rd, JSON.stringify({ ...raw, general: { ...(raw.general as object), checkinAuto: true } }, null, 2))
  const s = new Scenario({ date: today, plan, wake: '04:00' }, 'seed')
  s.presence('09:30').start('raport', '10:00').write([{ ...acceptedCheckinEvent([], today, s.at('10:00')), dom: 'energy' }], s.at('10:01'))
  const first = s.events[0]!
  const create = { id: derivedId(today, 'day.create'), c: 'seed', n: 999, t: first.t - 1000, l: first.l - 1000, v: first.v, day: today, dom: 'timer', k: 'day.create', snapshot: s.snapshot }
  const log = join(dir, paths.log(today, 'seed'))
  mkdirSync(dirname(log), { recursive: true })
  writeFileSync(log, [create, ...s.events].map((e) => `${JSON.stringify(e)}\n`).join(''))
  return { today, at: s.at('10:02') }
}

test('przyjęty check-in: linia „Zmień”, wiersz karty i Twoja odpowiedź w jego miejsce (D1111)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-checkin-sam-'))
  const { today, at } = seedAccepted(dataDir)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      const line = page.getByTestId(`bar-line-checkinAuto:${today}`)
      await expect(line).toContainText('Check-in przyjęty: jak zwykle', { timeout: 30_000 })
      await expect(page.getByTestId(`bar-line-remind:${today}:checkin`)).toHaveCount(0)
      await expect(page.getByTestId('morning-state')).toHaveText('zatwierdzony sam · check-in przyjęty')
      for (const mode of ['dark', 'light'] as const) {
        if (!SHOTS) continue
        await theme(page, mode)
        await shot(page, `pc-okno-przyjety-${mode}`)
        await shot(await viewPage(app, 'bar'), `pc-bar-przyjety-${mode}`)
      }
      // „Zmień” – the card open on the questions; „Zatwierdź” writes your answer.
      await page.getByTestId('bar-act-checkinAuto-change').click()
      await expect(page.getByTestId('checkin-questions')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('checkin')).toContainText('Check-in przyjęty: jak zwykle')
      await expect(page.getByTestId('checkin-skip')).toHaveCount(0)
      await page.getByTestId('checkin-0').getByRole('radio', { name: 'tak' }).click()
      await shot(page, 'pc-okno-zmien')
      await page.getByTestId('morning-approve').click()
      await expect.poll(() => logged(dataDir, today).filter((e) => e.k === 'energy.checkin').length, { timeout: 15_000 }).toBe(1)
      await expect(line).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId('morning-state')).not.toContainText('przyjęty')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Ustawienia → „Plan dnia”: przełącznik wyłączony na start, włączony zapisuje się od razu (D1111)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-checkin-ustaw-'))
  const { at } = seedMorning(dataDir, { sessions: false, days: false, due: false })
  const saved = () => ((JSON.parse(readFileSync(join(dataDir, paths.settings), 'utf8')) as { general?: { checkinAuto?: boolean } }).general?.checkinAuto ?? false)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-plan').click()
      const field = page.getByTestId('settings-plan').getByTestId('field-checkinAuto')
      await expect(field).toContainText('Check-in „jak zwykle” przyjmuje się sam', { timeout: 30_000 })
      const toggle = page.getByTestId('setting-checkinAuto')
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      expect(saved()).toBe(false)
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'true')
      await expect.poll(saved, { timeout: 15_000 }).toBe(true)
      for (const mode of ['dark', 'light'] as const) {
        if (!SHOTS) continue
        await theme(page, mode)
        await field.scrollIntoViewIfNeeded()
        await shot(page, `pc-ustawienie-${mode}`)
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
