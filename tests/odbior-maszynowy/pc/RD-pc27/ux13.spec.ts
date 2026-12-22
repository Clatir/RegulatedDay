// RD-pc27 UX13.1–UX13.5: the accuracy tolerance „od dziś” and its note in „Statystyki”; the reminders of the morning plan and of the ritual
// (the bar's lines – the Windows notification is checked by tests/fs/widget.test.ts); 0 turns them off.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { placeLogical } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { expect, test } from '@playwright/test'
import { checkinBarPlan } from '../../../fixtures/checkinBar'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, logicalToday, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot, tmp } from './helpers'

/** As tests/e2e/stats.spec.ts – frozen days with grades and logs – but with the default tolerance (15 %). */
function seedStats(dir: string, days: string[]): void {
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [{ id: 'mama', name: 'Mama', archived: false }], templates: defaultTemplates(), lectures: [], days: {} },
    Date.now(),
    'seed'
  )
  for (const r of records) {
    mkdirSync(dirname(join(dir, r.rel)), { recursive: true })
    writeFileSync(join(dir, r.rel), JSON.stringify(r.value, null, 2))
  }
  const grades: string[] = []
  for (const day of days) {
    const lines: string[] = []
    let n = 0
    const ev = (k: string, dom: string, at: number, extra: Record<string, unknown> = {}) => lines.push(JSON.stringify({ id: `seed-${day}-${n}`, c: 'seed', n: n++, t: at, l: at, v: 1, day, dom, k, at, ...extra }))
    ev('presence.first', 'meta', placeLogical(day, 7 * 60))
    ev('energy.checkin', 'energy', placeLogical(day, 8 * 60), { answers: { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] } })
    grades.push(JSON.stringify({ day, at: placeLogical(addDays(day, 2), 9 * 60), v: 1, how: 'ready', know: { seed: n - 1 }, missing: [], grade: { boundary: 'kept', free: false, closed: 'ritual', dayType: 'zwykly' } }))
    mkdirSync(join(dir, 'log', day.slice(0, 4), day), { recursive: true })
    writeFileSync(join(dir, 'log', day.slice(0, 4), day, 'seed.jsonl'), lines.join('\n') + '\n')
  }
  mkdirSync(join(dir, 'grades', days[0]!.slice(0, 4)), { recursive: true })
  writeFileSync(join(dir, 'grades', days[0]!.slice(0, 4), 'seed.jsonl'), grades.join('\n') + '\n')
}

test('UX13.1 UX13.2 tolerancja trafności 25 % „od dziś” – zmiana z datą dzisiejszą, Statystyki piszą 25%', async () => {
  const dataDir = tmp('ux13-tol')
  const today = logicalToday()
  seedStats(dataDir, [addDays(today, -4), addDays(today, -3), addDays(today, -2)])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('nav-stats')).toBeVisible({ timeout: 30_000 })
      // Before: the note says the default 15 %.
      await page.getByTestId('nav-stats').click()
      await expect(page.getByTestId('stats-days')).toContainText('dni zamrożone: 3', { timeout: 30_000 })
      await expect(page.getByTestId('stats-accuracy-note')).toContainText('w granicach 15% planu', { timeout: 15_000 })
      await shot(page, 'UX13.2-00-statystyki-15-przed')
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('settings-from-mode').getByText('od dziś').click()
      await page.getByTestId('toc-settings-accuracy').click()
      const field = page.getByTestId('setting-accuracyTolerancePct')
      await expect(field).toBeVisible()
      const input = (await field.evaluate((el) => el.tagName)) === 'INPUT' ? field : field.locator('input').first()
      await input.fill('25')
      await input.press('Enter')
      const changes = () => (JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')) as { settings: Array<{ from: string; at: number | null; patch: { accuracyTolerancePct?: number } }> }).settings.filter((c) => c.patch.accuracyTolerancePct !== undefined)
      await expect.poll(() => changes().map((c) => [c.from, c.patch.accuracyTolerancePct, c.at != null])).toEqual([[today, 25, true]])
      await shot(page, 'UX13.1-01-tolerancja-25-od-dzis')
      await page.getByTestId('nav-stats').click()
      await expect(page.getByTestId('stats-accuracy-note')).toContainText('w granicach 25% planu', { timeout: 15_000 })
      await expect(page.getByTestId('stats-accuracy-note')).not.toContainText('15%')
      await page.getByTestId('stats-accuracy-note').scrollIntoViewIfNeeded()
      await shot(page, 'UX13.2-01-statystyki-25')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX13.3 przypomnienie planu porannego: linia na końcu paska, „Otwórz” – „Dziś”, po zatwierdzeniu znika', async () => {
  const now = runDayAt(10 * 60)
  const { wakeMin, afterWake, at } = checkinBarPlan(logicalDayOf(now), now)
  const dataDir = tmp('ux13-morning')
  const { today, dayFile } = seedAwake(dataDir, [{ id: 'w1', categoryId: 'analiza', startMin: at, durationMin: 60, fixed: false, origin: 'user' }], { reminders: { morningAfterWakeMin: afterWake, morningBeforeFixedMin: 0, ritualBeforeBedMin: 30 }, at: now })
  writeFileSync(dayFile, JSON.stringify({ ...JSON.parse(readFileSync(dayFile, 'utf8')), wakeMin }, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      // D1069: the check-in first.
      const checkin = page.getByTestId(`bar-line-remind:${today}:checkin`)
      await expect(checkin).toContainText('Jak się czujesz?', { timeout: 30_000 })
      await shot(page, 'UX13.3-01-najpierw-checkin-D1069')
      await page.getByTestId('bar-act-remind-usual').click()
      const morning = page.getByTestId(`bar-line-remind:${today}:morning`)
      await expect(morning).toContainText('Plan poranny czeka', { timeout: 30_000 })
      await expect(morning).toContainText('Otwórz')
      await expect(morning).toContainText('nie dziś')
      // At the end of the bar's lines.
      const last = await page.locator('[data-testid^="bar-line-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')).at(-1))
      expect(last).toBe(`bar-line-remind:${today}:morning`)
      await shot(page, 'UX13.3-02-plan-poranny-czeka')
      // „Otwórz” – the main window on „Dziś”: go elsewhere first.
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('today')).toHaveCount(0)
      await morning.getByText('Otwórz').click()
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('morning-plan')).toBeVisible()
      if (await page.getByTestId('side-b-done').isVisible()) await page.getByTestId('side-b-done').click()
      if (await page.getByTestId('goals-skip').isVisible().catch(() => false)) await page.getByTestId('goals-skip').click()
      await expect(page.getByTestId('morning-approve')).toBeVisible({ timeout: 15_000 })
      await expect(morning).toBeVisible()
      await page.getByTestId('morning-approve').click()
      await expect(morning).toHaveCount(0, { timeout: 15_000 })
      await shot(page, 'UX13.3-03-po-zatwierdzeniu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX13.4 przypomnienie rytuału: „Pora snu o HH:MM – rytuał zamknięcia · Rytuał · nie dziś”, po zamknięciu dnia znika', async () => {
  // seedAwake: bedtime 03:59 of the night after; the ritual's reminder 30 min before – now 03:35.
  const now = runDayAt(27 * 60 + 35)
  const dataDir = tmp('ux13-ritual')
  const { today } = seedAwake(dataDir, [], { at: now })
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: today }, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      const line = page.getByTestId(`bar-line-remind:${today}:ritual`)
      await expect(line).toContainText('Pora snu o 03:59 – rytuał zamknięcia', { timeout: 30_000 })
      await expect(line).toContainText('Rytuał')
      await expect(line).toContainText('nie dziś')
      await shot(page, 'UX13.4-01-linia-rytualu')
      await line.getByRole('button', { name: 'Rytuał', exact: true }).click()
      await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('ritual-close').click()
      await expect(page.getByTestId('ritual-left')).toContainText('dzień zamknięty o', { timeout: 15_000 })
      await expect(line).toHaveCount(0, { timeout: 15_000 })
      await shot(page, 'UX13.4-02-po-zamknieciu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX13.5 0 w „Przypomnieniach” – ani linii planu porannego/check-inu, ani rytuału; przełącznik powiadomień w ustawieniach', async () => {
  const morningNow = runDayAt(10 * 60)
  const { wakeMin, at } = checkinBarPlan(logicalDayOf(morningNow), morningNow)
  const dataDir = tmp('ux13-off')
  const { today, dayFile } = seedAwake(dataDir, [{ id: 'w1', categoryId: 'analiza', startMin: at, durationMin: 60, fixed: false, origin: 'user' }], { reminders: { morningAfterWakeMin: 0, morningBeforeFixedMin: 0, ritualBeforeBedMin: 0 }, at: morningNow })
  writeFileSync(dayFile, JSON.stringify({ ...JSON.parse(readFileSync(dayFile, 'utf8')), wakeMin }, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: morningNow })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      // Let the engine refresh a few times.
      await page.waitForTimeout(4_000)
      await expect(page.locator(`[data-testid^="bar-line-remind:${today}"]`)).toHaveCount(0)
      const lines = await page.evaluate(async () => (await window.rd.widget()).lines.map((l) => l.id))
      expect(lines.filter((l) => l.startsWith('remind:'))).toEqual([])
      await shot(page, 'UX13.5-01-rano-bez-przypomnienia')
      // The machine's switch of the notifications.
      await page.getByTestId('nav-settings').click()
      const toggle = page.getByTestId('pref-notice-reminders')
      await toggle.scrollIntoViewIfNeeded()
      await expect(toggle).toBeVisible()
      await expect(toggle).toHaveAttribute('aria-checked', 'true')
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      await expect.poll(() => page.evaluate(async () => (await window.rd.prefs()).notices.reminders)).toBe(false)
      await shot(page, 'UX13.5-02-przelacznik')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
  // The evening: ritual 0 – no ritual line before the bedtime.
  const eveningNow = runDayAt(27 * 60 + 35)
  const dir2 = tmp('ux13-off-ritual')
  const r = seedAwake(dir2, [], { reminders: { morningAfterWakeMin: 0, morningBeforeFixedMin: 0, ritualBeforeBedMin: 0 }, at: eveningNow })
  const rd2 = join(dir2, 'rd.json')
  writeFileSync(rd2, JSON.stringify({ ...JSON.parse(readFileSync(rd2, 'utf8')), ritualFrom: r.today }, null, 2))
  const b = await launch({ env: { RD_DATA_DIR: dir2 }, now: eveningNow })
  try {
    await expect.poll(() => b.page.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
    await b.page.waitForTimeout(4_000)
    const lines = await b.page.evaluate(async () => (await window.rd.widget()).lines.map((l) => l.id))
    expect(lines.filter((l) => l.startsWith('remind:'))).toEqual([])
    await expect(b.page.locator(`[data-testid="bar-line-remind:${r.today}:ritual"]`)).toHaveCount(0)
    // The ritual itself is due (its „Rytuał” in the bar) – only the reminder is off.
    await expect(b.page.getByTestId('bar-ritual')).toHaveCount(1)
    await shot(b.page, 'UX13.5-03-wieczor-bez-rytualu')
    expect(b.errors).toEqual([])
  } finally {
    await b.app.close()
  }
})
