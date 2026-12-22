/**
 * RD-pc29 – U6 Powtarzanie zadań (D465): „Wykonać” dziś, „Powtarzaj” co tydzień w pn i czw, „Zapisz powtarzanie”; odhaczenie – dymek „Następne: …”
 * i nowe zadanie z najbliższym dniem zasady (kroki nieodhaczone); „Cofnij” zdejmuje oba skutki; drugie zadanie – codziennie, koniec po 2 razach.
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { newTask } from '../../../../src/shared/model/requests'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { readJson, shot, tmp, writeJson } from './helpers'

type Req = { id: string; title: string; list: string; state: string; doDate: string | null; stepsDone?: Record<string, boolean>; steps?: unknown[]; repeat?: unknown }
const reqs = (dir: string): Req[] =>
  readdirSync(join(dir, 'requests'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => readJson<Req>(join(dir, 'requests', f))!)
    .filter(Boolean)

/** The first date after `from` (exclusive) on a Monday or Thursday. */
function nextMonThu(from: string): string {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(from, i)
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay()
    if (wd === 1 || wd === 4) return d
  }
  throw new Error('none')
}

test('U6: co tydzień pn i czw – odhaczenie daje „Następne: …” z najbliższym dniem zasady, kroki nieodhaczone; „Cofnij” zdejmuje oba skutki; odhaczenie znowu; „po 2 razach” – po drugim brak następnego', async () => {
  const at = runDayAt(9 * 60)
  const dataDir = tmp('u6')
  const { today } = seedAwake(dataDir, [], { at })
  writeJson(dataDir, 'requests/t1.json', { ...newTask('t1', at - 60_000, today, { title: 'Podlać kwiaty', list: 'today', doDate: today } as never), steps: [{ id: 'k1', title: 'Konewka', order: 0 }], stepsDone: { k1: true } })
  writeJson(dataDir, 'requests/t2.json', newTask('t2', at - 50_000, today, { title: 'Witaminy', list: 'today' } as never))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  const notes: string[] = []
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      const row1 = page.locator('[data-testid="case-row"][data-case="t1"]')
      await expect(row1).toBeVisible({ timeout: 30_000 })
      // Repeat: every week on Monday and Thursday.
      if ((await row1.getByTestId('case-repeat-open').count()) === 0) await row1.getByTestId('case-expand').click()
      await row1.getByTestId('case-repeat-open').click()
      const form = row1.getByTestId('case-repeat-form')
      await expect(form).toBeVisible()
      await expect(form.getByTestId('series-special')).toHaveCount(0)
      await form.getByTestId('series-rule').selectOption('weekly')
      for (const d of [1, 2, 3, 4, 5, 6, 7]) {
        const chip = form.getByTestId(`series-day-${d}`)
        const want = d === 1 || d === 4
        if ((await chip.getAttribute('aria-pressed')) !== String(want)) await chip.click()
      }
      await shot(page, 'U6-1-powtarzaj-pn-czw')
      await form.getByTestId('case-repeat-save').click()
      await expect.poll(() => (reqs(dataDir).find((r) => r.id === 't1')!.repeat as { rule?: { kind?: string; days?: number[] } } | undefined)?.rule, { timeout: 15_000 }).toMatchObject({ kind: 'weekly', days: [1, 4] })
      await expect(row1.getByTestId('case-status')).toContainText('↻')
      // Tick it: the next one with the nearest day of the rule, steps not ticked; the toast „Następne: …”.
      await row1.getByTestId('case-done-check').click()
      const expected = nextMonThu(today)
      await expect.poll(() => reqs(dataDir).length, { timeout: 15_000 }).toBe(3)
      const next = () => reqs(dataDir).find((r) => r.id !== 't1' && r.id !== 't2')
      expect(next()!.title).toBe('Podlać kwiaty')
      expect(next()!.doDate).toBe(expected)
      expect(next()!.doDate! > today).toBe(true)
      expect(Object.keys(next()!.stepsDone ?? {})).toEqual([])
      expect((next()!.steps ?? []).length).toBe(1)
      expect(reqs(dataDir).find((r) => r.id === 't1')!.list).toBe('done')
      const toast = page.getByRole('status').filter({ hasText: 'Następne:' })
      await expect(toast).toBeVisible()
      notes.push(`dymek: ${(await toast.textContent())?.trim()} (oczekiwany dzień ${expected})`)
      await shot(page, 'U6-2-nastepne-dymek')
      // „Cofnij”: both effects gone.
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => reqs(dataDir).length, { timeout: 15_000 }).toBe(2)
      expect(reqs(dataDir).find((r) => r.id === 't1')!.list).not.toBe('done')
      // Tick again: one next, not two.
      await expect(row1.getByTestId('case-done-check')).not.toBeChecked({ timeout: 15_000 })
      await row1.getByTestId('case-done-check').click()
      await expect.poll(() => reqs(dataDir).length, { timeout: 15_000 }).toBe(3)
      await page.waitForTimeout(1000)
      expect(reqs(dataDir).filter((r) => r.title === 'Podlać kwiaty' && r.list !== 'done')).toHaveLength(1)

      // Task 2: daily, end after 2 times.
      const row2 = page.locator('[data-testid="case-row"][data-case="t2"]')
      if ((await row2.getByTestId('case-repeat-open').count()) === 0) await row2.getByTestId('case-expand').click()
      await row2.getByTestId('case-repeat-open').click()
      const f2 = row2.getByTestId('case-repeat-form')
      await f2.getByTestId('series-rule').selectOption('daily')
      await f2.getByTestId('series-end').getByRole('radio', { name: 'po N razach' }).click()
      await f2.getByTestId('series-count').fill('2')
      await f2.getByTestId('series-count').press('Enter')
      await f2.getByTestId('case-repeat-save').click()
      await expect.poll(() => (reqs(dataDir).find((r) => r.id === 't2')!.repeat as { count?: number } | undefined)?.count ?? null, { timeout: 15_000 }).toBe(2)
      await row2.getByTestId('case-done-check').click()
      await expect.poll(() => reqs(dataDir).filter((r) => r.title === 'Witaminy').length, { timeout: 15_000 }).toBe(2)
      const second = reqs(dataDir).find((r) => r.title === 'Witaminy' && r.id !== 't2')!
      notes.push(`Witaminy – następne: ${second.doDate}, repeat=${JSON.stringify(second.repeat)}`)
      const row3 = page.locator(`[data-testid="case-row"][data-case="${second.id}"]`)
      await expect(row3).toBeVisible({ timeout: 15_000 })
      await row3.getByTestId('case-done-check').click()
      await expect.poll(() => reqs(dataDir).find((r) => r.id === second.id)!.list, { timeout: 15_000 }).toBe('done')
      await page.waitForTimeout(1500)
      expect(reqs(dataDir).filter((r) => r.title === 'Witaminy')).toHaveLength(2)
      await shot(page, 'U6-3-po-2-razach-brak-nastepnego')
    })
    expect(errors).toEqual([])
  } finally {
    test.info().annotations.push({ type: 'notatki', description: notes.join(' | ') })
    await app.close()
  }
})
