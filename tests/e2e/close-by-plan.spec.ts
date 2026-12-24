/**
 * The day closed in one click (D1096, D1097, D1106) at 21:00 (ZT1): work 15:00–16:00 ran, two blocks passed without a start. The ritual's „Zamknij dzień · 2
 * według planu” writes „odbył się” for both and the close, one „Cofnij” takes all of it back. The bar has one line in place of „Koniec pracy?”: „ciężej”
 * closes the day the same way, then „Niezrobione z „Dziś”: 1 · Wszystkie jutro (1)” gives the sprawa „Wykonać” of tomorrow; both lines stand on view although
 * the confirmed blocks ask „Zadanie zrobione?”, and „Pokaż ▸” opens the ritual on the sprawy.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { newTask } from '../../src/shared/model/requests'
import { placeLogical } from '../../src/shared/time/day'
import { addDays } from '../../src/shared/time/zone'
import { runDayAt } from '../helpers/testClock'
import { launch, viewPage, withMainLog } from './app'
import { seedAwake } from './seedAwake'

const flex = (id: string, hour: number, name: string) => ({ id, categoryId: 'inne', startMin: hour * 60, durationMin: 60, fixed: false, origin: 'user', name })

test('rytuał „Zamknij dzień · 2 według planu” i jedna linia paska: ocena zamyka dzień, sprawy z „Dziś” na jutro', async () => {
  const now = runDayAt(21 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-close-by-plan-'))
  const { today } = seedAwake(dataDir, [flex('a', 15, 'Pisanie'), { ...flex('b', 18, 'Zakupy'), task: 't2' }, { ...flex('c', 19, 'Porządki'), task: 't3' }], { at: now })
  const write = (rel: string, text: string) => {
    mkdirSync(dirname(join(dataDir, rel)), { recursive: true })
    writeFileSync(join(dataDir, rel), text)
  }
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: today }, null, 2))
  // „Pisanie” ran 15:00–16:00 on another computer.
  const ran = [
    { k: 'block.start', block: 'a', at: placeLogical(today, 15 * 60), bg: false, how: 'click', confirmUntil: null, planned: { categoryId: 'inne', variantId: null, durationMin: 60, fixed: false, costs: null } },
    { k: 'block.end', block: 'a', at: placeLogical(today, 16 * 60), done: true }
  ].map((e, i) => ({ ...e, id: `seed-${i}`, c: 'seed', n: i, l: e.at, t: e.at, day: today, dom: 'timer', v: 31 }))
  write(paths.log(today, 'seed'), ran.map((e) => JSON.stringify(e)).join('\n') + '\n')
  write(paths.record('request', 't1'), JSON.stringify(newTask('t1', now, today, { title: 'Oddać książkę', list: 'today' })))
  for (const [id, block, title] of [['t2', 'b', 'Zakupy'], ['t3', 'c', 'Porządki']] as const)
    write(paths.record('request', id), JSON.stringify({ ...newTask(id, now, today, { title, list: 'today' }), state: 'planned', block, day: today }))
  /** Today's events (every computer's file), without the undone ones. */
  const logged = () => {
    const dir = join(dataDir, paths.logDir(today))
    const all = readdirSync(dir)
      .filter((n) => n.endsWith('.jsonl'))
      .flatMap((n) => readFileSync(join(dir, n), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as { id: string; k: string; block?: string; target?: string; how?: string; feel?: string }))
    const undone = new Set(all.filter((e) => e.k === 'undo').map((e) => e.target))
    return all.filter((e) => e.k !== 'undo' && !undone.has(e.id))
  }
  const byPlan = () => logged().filter((e) => e.k === 'block.start' && e.how === 'plan').map((e) => e.block).sort()
  const closes = () => logged().filter((e) => e.k === 'ritual.close').length
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      const card = page.getByTestId('ritual')
      await expect(card.getByTestId('ritual-close')).toContainText('Zamknij dzień · 2 według planu', { timeout: 30_000 })
      await expect(card.getByTestId('ritual-rest')).toContainText('2 bloki bez zapisu')
      await expect(card.getByTestId('ritual-close-without')).toHaveText('Zamknij bez nich')
      // The two tasks of the blocks without a record are not done either; once their blocks go by their plan, „Zadanie zrobione?” asks of them (below).
      await expect(card.getByTestId('ritual-cases-line')).toContainText('Niezrobione z „Dziś”: 3')
      await card.screenshot({ path: 'test-results/close-by-plan/rytual.png' })
      const bar = await viewPage(app, 'bar')
      const line = bar.getByTestId(`bar-line-dayFelt:${today}`)
      await expect(line).toBeVisible({ timeout: 15_000 })
      await expect(bar.locator('[data-testid^="bar-line-workEnd:"]')).toHaveCount(0)
      await bar.screenshot({ path: 'test-results/close-by-plan/pasek.png' })
      await line.getByTestId('bar-act-dayFelt-still').click()
      await expect(line.getByTestId('bar-act-dayFelt-break')).toHaveText('Przerwa')
      await expect(line.getByTestId('bar-act-dayFelt-working')).toHaveText('Pracuję')
      await bar.screenshot({ path: 'test-results/close-by-plan/pasek-jeszcze.png' })
      await line.getByTestId('bar-act-dayFelt-still').click()

      // The ritual's main button: both blocks and the close in one write, one „Cofnij”.
      await card.getByTestId('ritual-close').click()
      await expect.poll(closes, { timeout: 15_000 }).toBe(1)
      expect(byPlan()).toEqual(['b', 'c'])
      const toast = page.getByTestId('toast').filter({ hasText: /^Zamknięto / }).last()
      await expect(toast).toContainText('po rytuale · 2 według planu')
      await toast.getByTestId('toast-action').click()
      await expect.poll(closes, { timeout: 15_000 }).toBe(0)
      expect(byPlan()).toEqual([])

      // The bar's answer does the same, and says so.
      await expect(line).toBeVisible({ timeout: 15_000 })
      await line.getByTestId('bar-act-dayFelt-heavier').click()
      await expect(bar.getByTestId(`bar-line-dayClosed:${today}`)).toContainText('Dzień zamknięty · ciężej · 2 według planu', { timeout: 15_000 })
      expect(byPlan()).toEqual(['b', 'c'])
      const cases = bar.getByTestId(`bar-line-dayCases:${today}`)
      await expect(cases).toContainText('Niezrobione z „Dziś”: 1')
      // The questions of the two tasks confirmed with their blocks wait in „⋯” meanwhile.
      expect((await page.evaluate(() => window.rd.widget())).lines.filter((l) => l.id.startsWith('task:'))).toHaveLength(2)
      await expect(bar.locator('[data-testid^="bar-line-task:"]')).toHaveCount(0)
      await expect(cases).toBeVisible()
      await bar.screenshot({ path: 'test-results/close-by-plan/pasek-zamkniety.png' })
      // „Pokaż ▸” – the ritual unfolded on its sprawy, in one click (looked at below: the line stands 10 s).
      await cases.getByTestId('bar-act-dayCases-open').click()
      await cases.getByTestId('bar-act-dayCases-tomorrow').click()
      await expect(cases).toContainText('1 sprawa na jutro', { timeout: 15_000 })
      await expect.poll(() => (JSON.parse(readFileSync(join(dataDir, paths.record('request', 't1')), 'utf8')) as { doDate?: string }).doDate, { timeout: 15_000 }).toBe(addDays(today, 1))
      await expect(card).toHaveAttribute('data-unfolded', 'on', { timeout: 15_000 })
      await expect(card.getByTestId('ritual-cases')).toBeInViewport({ timeout: 15_000 })
      await page.screenshot({ path: 'test-results/close-by-plan/pokaz.png' })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
