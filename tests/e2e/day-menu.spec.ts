/**
 * D1118: to samo menu dnia pod prawym przyciskiem w każdym widoku – „Dziś” (pasek dnia i „⋯”), „Tydzień”, „3 dni”, „Agenda”, „Kalendarz”: typ, pobudka, szablon,
 * kopia (także „Skopiuj na jutro”), „Zapisz jako szablon / rutynę…”. Typ od jutra ustawia się od razu, dzisiejszy – oknem z propozycjami; kopia na jutro z
 * własnym planem najpierw pyta. Każda zmiana ma „Cofnij”.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { plDate } from '../../src/shared/format'
import { RULES_VERSION } from '../../src/shared/model/events'
import { derivedId } from '../../src/shared/model/ids'
import { dayFileFrom } from '../../src/shared/model/plan'
import { shortDay } from '../../src/shared/quickDates'
import { addDays } from '../../src/shared/time/zone'
import { runDayAt } from '../helpers/testClock'
import { block, Scenario } from '../unit/engine/dsl'
import { launch, withMainLog, DAY_NUMBER } from './app'
import { seedAwake } from './seedAwake'

const SHOTS = process.env.RD_SHOTS
/** The window in both themes (only with RD_SHOTS). */
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate((t) => window.rd.setPrefs({ theme: t }), theme)
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await page.screenshot({ path: join(SHOTS, `${name}-${theme}.png`), animations: 'disabled' })
  }
}
const write = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}
const fileOf = (dir: string, date: string) => dayFileFrom(existsSync(join(dir, paths.day(date))) ? (JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')) as Record<string, unknown>) : {}, date)
const own = (id: string, startMin: number, durationMin: number) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', name: id.toUpperCase() })

/** The entries of an open menu by the ids of `prefix…` in their order. */
const keysOf = (page: Page, menu: string, prefix: RegExp) =>
  page
    .getByTestId(menu)
    .locator('[data-testid]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!))
    .then((ids) => ids.filter((id) => prefix.test(id) && !id.endsWith('-note')).map((id) => id.replace(prefix, '')))
const KEYS = ['type', 'wake', 'wake-default', 'apply', 'copy-tomorrow', 'copy', 'save-template', 'save-routine']

test('prawy przycisk na dniu w „Dziś”, „Tygodniu”, „3 dniach”, „Agendzie” i Kalendarzu – ta sama lista; typ od jutra od razu z „Cofnij”, dzisiejszy przez okno z propozycjami', async () => {
  const at = runDayAt(11 * 60 + 5)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-day-menu-'))
  const { today } = seedAwake(dataDir, [own('a', 13 * 60, 60), own('b', 15 * 60, 30)], { at })
  const next = addDays(today, 1)
  // The day made (`day.create`), as the leader writes it once it is settled: today's type then changes through the window with its proposals.
  const made = new Scenario({ date: today, wake: '04:00', plan: [block({ id: 'a', cat: 'inne', at: '13:00', min: 60, origin: 'user' }), block({ id: 'b', cat: 'inne', at: '15:00', min: 30, origin: 'user' })] }, 'seed')
  const t = at - 60 * 60_000
  const log = join(dataDir, paths.log(today, 'seed'))
  mkdirSync(dirname(log), { recursive: true })
  writeFileSync(log, `${JSON.stringify({ id: derivedId(today, 'day.create'), c: 'seed', n: 0, t, l: t, v: RULES_VERSION, day: today, dom: 'timer', k: 'day.create', snapshot: made.snapshot })}\n`)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })

      // „Dziś”: the bar of the day under the right button, the „⋯” – the same entries.
      await page.getByTestId('day-title').click({ button: 'right' })
      await expect(page.getByTestId('day-context')).toHaveAttribute('aria-label', `Dzień ${plDate(today)}`)
      expect(await keysOf(page, 'day-context', /^day-(menu-)?/)).toEqual(KEYS)
      await shot(page, 'menu-dnia-dzis')
      await page.keyboard.press('Escape')
      await page.getByTestId('day-menu').click()
      expect(await keysOf(page, 'day-menu-list', /^day-(menu-)?/)).toEqual(KEYS)
      await page.keyboard.press('Escape')

      // „Tydzień”, „3 dni”, „Agenda”: tomorrow's type at once.
      await page.getByTestId('nav-week').click()
      for (const [mode, heading] of [
        ['week', `week-day-${today}`],
        ['3days', `week-day-${next}`],
        ['agenda', `agenda-heading-${next}`]
      ] as const) {
        await page.getByTestId(`week-mode-${mode}`).click()
        await page.getByTestId(heading).click({ button: 'right' })
        await expect(page.getByTestId('week-day-menu')).toHaveAttribute('aria-label', `Dzień ${plDate(heading.endsWith(today) ? today : next)}`)
        expect(await keysOf(page, 'week-day-menu', /^week-day-menu-/)).toEqual(KEYS)
        await shot(page, `menu-dnia-${mode}`)
        if (mode !== 'agenda') await page.keyboard.press('Escape')
      }
      await page.getByTestId('week-day-menu-type').click()
      await page.getByTestId('week-day-menu-type-wolne').click()
      await expect.poll(() => fileOf(dataDir, next).dayType, { timeout: 15_000 }).toBe('wolne')
      await page.getByTestId('toast-action').filter({ hasText: 'Cofnij' }).last().click()
      await expect.poll(() => fileOf(dataDir, next).dayType, { timeout: 15_000 }).toBeNull()

      // Today's type from „Agenda”: the window with its proposals, nothing written before „Zmień typ”.
      await page.getByTestId(`agenda-heading-${today}`).click({ button: 'right' })
      await page.getByTestId('week-day-menu-type').click()
      await page.getByTestId('week-day-menu-type-wolne').click()
      await expect(page.getByTestId('type-change')).toContainText('→ Wolne')
      expect(fileOf(dataDir, today).dayType).toBe('zwykly')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('type-change')).toHaveCount(0)

      // The calendar: one day – the same list; the wake typed in it.
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
      if (!(await page.getByTestId(`day-${next}`).count())) await page.getByTestId('month-next').click()
      await page.getByTestId(`day-${next}`).click({ button: 'right', position: DAY_NUMBER })
      await expect(page.getByTestId('calendar-menu')).toHaveAttribute('aria-label', `Dzień ${plDate(next)}`)
      expect(await keysOf(page, 'calendar-menu', /^calendar-menu-/)).toEqual(KEYS)
      await shot(page, 'menu-dnia-kalendarz')
      await page.getByTestId('calendar-menu-wake').fill('8:30')
      await page.getByTestId('calendar-menu-wake').press('Enter')
      await expect.poll(() => fileOf(dataDir, next).wakeMin, { timeout: 15_000 }).toBe(510)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Skopiuj na jutro” z „Tygodnia”: puste jutro – od razu, „Cofnij” przywraca; ułożone jutro – pytanie, „Anuluj” nic nie zmienia, „Zastąp plan jutra” kopiuje', async () => {
  const at = runDayAt(11 * 60 + 5)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-day-menu-copy-'))
  const { today } = seedAwake(dataDir, [own('a', 13 * 60, 60), own('b', 15 * 60, 30)], { at })
  const next = addDays(today, 1)
  write(dataDir, paths.day(next), { schema: 1, date: next })
  const starts = () => fileOf(dataDir, next).blocks.map((b) => b.startMin)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const pick = async () => {
        await page.getByTestId(`week-day-${today}`).click({ button: 'right' })
        await expect(page.getByTestId('week-day-menu-copy-tomorrow')).toHaveText(`Skopiuj na jutro (${shortDay(next, today)})`)
        await page.getByTestId('week-day-menu-copy-tomorrow').click()
      }
      await pick()
      await expect.poll(starts, { timeout: 15_000 }).toEqual([780, 900])
      const said = page.getByRole('status').filter({ hasText: `Plan skopiowany do: ${plDate(next)}` })
      await said.getByTestId('toast-action').click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual([])

      // Tomorrow arranged meanwhile (another computer): asked first.
      write(dataDir, paths.day(next), { schema: 1, date: next, wakeMin: 510, blocks: [own('x', 600, 45)] })
      await expect(async () => {
        await pick()
        await expect(page.getByTestId('copy-tomorrow-ask')).toBeVisible({ timeout: 3000 })
      }).toPass({ timeout: 30_000 })
      await expect(page.getByTestId('copy-tomorrow-ask')).toContainText('ma już swój plan: 1 blok, pobudka 08:30')
      await shot(page, 'menu-dnia-kopia-pytanie')
      await page.getByTestId('copy-tomorrow-cancel').click()
      expect(starts()).toEqual([600])
      await pick()
      await page.getByTestId('copy-tomorrow-over').click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual([780, 900])
      await said.getByTestId('toast-action').click()
      await expect.poll(() => [starts(), fileOf(dataDir, next).wakeMin], { timeout: 15_000 }).toEqual([[600], 510])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
