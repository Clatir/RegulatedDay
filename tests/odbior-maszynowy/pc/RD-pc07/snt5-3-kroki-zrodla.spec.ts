// RD-pc07: SNT5.3 – steps in a template (no ticks), in a series' occurrence (the scope asked once per panel) and in a task of „Sprawy”
// (the block of the task and the task tick together, both ways).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { newSeries } from '../../../../src/shared/engine/series'
import { seriesJson } from '../../../../src/shared/model/series'
import { planBlock } from '../../../../src/shared/model/plan'
import { newTask } from '../../../../src/shared/model/requests'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { NOW, TODAY, seedFolder, shot } from './helpers'

const dayTile = (page: Page, name: string) => page.getByTestId('today').locator('button[data-testid^="block-"]').filter({ hasText: name })
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x - 12, from.y + 4, { steps: 3 })
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await page.mouse.up()
}
const center = async (l: Locator) => {
  const b = (await l.boundingBox())!
  return { x: b.x + Math.min(b.width / 2, 60), y: b.y + b.height / 2 }
}

test('SNT5.3: kroki szablonu bez ptaszków – jutro odznaczone; wystąpienie serii pyta o zakres raz; zadanie i jego blok odhaczają się razem w obie strony', async () => {
  const dir = seedFolder('steps-src', {
    templates: (ts) => [
      ...ts,
      { id: 'tplb', name: 'Szablon B', dayType: 'zwykly', weekdays: [2, 3], archived: false, versions: [{ from: '2020-01-01', budgetMin: null, maxMin: null, blocks: [planBlock({ id: 'ta', categoryId: 'inne', startMin: 9 * 60, durationMin: 60, origin: 'template', name: 'Blok A' })] }] }
    ]
  })
  const block = { categoryId: 'nauka', variantId: null, startMin: 18 * 60, durationMin: 30, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Seria S', routine: null }
  mkdirSync(join(dir, 'series'), { recursive: true })
  writeFileSync(join(dir, 'series', 'sr1.json'), JSON.stringify(seriesJson(newSeries('sr1', block as never, TODAY, { kind: 'daily' }, 'held', { until: null, count: null }))))
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', 'k1.json'), JSON.stringify(newTask('k1', NOW, TODAY, { title: 'Zadanie K', list: 'today' })))
  const task = () => JSON.parse(readFileSync(join(dir, 'requests', 'k1.json'), 'utf8')) as { block?: string | null; steps?: Array<{ id: string; title: string }>; stepsDone?: Record<string, boolean> }
  const { app, page, userData, errors } = await launch({ now: NOW, env: { RD_DATA_DIR: dir } })
  const steps = page.getByTestId('block-steps')
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Template: two steps, no ticks, no counter.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').filter({ hasText: 'Szablon B' }).click()
      await openBlock(page.getByTestId('template-timeline').locator('button[data-testid^="block-"]').filter({ hasText: 'Blok A' }))
      for (const t of ['Krok szablonu 1', 'Krok szablonu 2']) {
        await steps.getByTestId('step-add').fill(t)
        await steps.getByTestId('step-add').press('Enter')
      }
      await expect(steps.getByTestId('step-title')).toHaveCount(2)
      await expect(steps.getByTestId('step-tick')).toHaveCount(0)
      await expect(steps.getByTestId('steps-counter')).toHaveCount(0)
      await steps.scrollIntoViewIfNeeded()
      await shot(page, 'SNT5.3-1-szablon-bez-ptaszkow')
      // Tomorrow from the template: the steps, none ticked.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('day-title')).toContainText('23.12')
      await openBlock(dayTile(page, 'Blok A'))
      await expect(steps.getByTestId('step-title')).toHaveCount(2)
      for (let i = 0; i < 2; i++) await expect(steps.getByTestId('step-tick').nth(i)).not.toBeChecked()
      await page.keyboard.press('Escape')

      // Series occurrence today: the first step asks the scope, the second and the tick do not.
      await page.getByTestId('day-today').click()
      await openBlock(dayTile(page, 'Seria S'))
      await steps.getByTestId('step-add').fill('Krok serii 1')
      await steps.getByTestId('step-add').press('Enter')
      await expect(page.getByTestId('series-scope')).toBeVisible()
      await shot(page, 'SNT5.3-2-pytanie-o-zakres')
      await page.getByTestId('series-scope-all').click()
      await expect(steps.getByTestId('step-title')).toHaveCount(1, { timeout: 15_000 })
      await steps.getByTestId('step-add').fill('Krok serii 2')
      await steps.getByTestId('step-add').press('Enter')
      await expect(steps.getByTestId('step-title')).toHaveCount(2, { timeout: 15_000 })
      await expect(page.getByTestId('series-scope')).toHaveCount(0)
      await steps.getByTestId('step-tick').first().click()
      await expect(steps.getByTestId('steps-counter')).toHaveText('✓ 1 z 2')
      await expect(page.getByTestId('series-scope')).toHaveCount(0)
      await page.keyboard.press('Escape')
      // Tomorrow's occurrence: the list, none ticked.
      await page.getByTestId('day-next').click()
      await openBlock(dayTile(page, 'Seria S'))
      await expect(steps.getByTestId('step-title')).toHaveCount(2)
      for (let i = 0; i < 2; i++) await expect(steps.getByTestId('step-tick').nth(i)).not.toBeChecked()
      await page.keyboard.press('Escape')

      // A task: steps in „Sprawy”, planned on the axis, ticked in its block → ticked in the task, and back.
      await page.getByTestId('nav-requests').click()
      const row = page.locator('[data-testid="case-row"][data-case="k1"]')
      await row.getByTestId('case-expand').click()
      await row.getByTestId('case-steps-toggle').click()
      for (const t of ['Krok zadania 1', 'Krok zadania 2']) {
        await row.getByTestId('step-add').fill(t)
        await row.getByTestId('step-add').press('Enter')
      }
      await expect.poll(() => task().steps?.length ?? 0).toBe(2)
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-today').click().catch(() => undefined)
      await page.getByTestId('timeline-axis').evaluate((el) => el.scrollIntoView({ block: 'start' }))
      const axis = (await page.getByTestId('timeline-axis').boundingBox())!
      const lo = Number(await page.getByTestId('timeline-axis').getAttribute('data-lo'))
      const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
      await drag(page, await center(page.getByTestId('cases-panel-today').getByTestId('case-chip').filter({ hasText: 'Zadanie K' })), { x: axis.x + axis.width / 3, y: axis.y + (13 * 60 - lo) * ppm + 1 })
      await expect.poll(() => task().block ?? null, { timeout: 15_000 }).not.toBeNull()
      const tile = page.getByTestId(`block-${task().block!}`)
      await openBlock(tile)
      await expect(steps.getByTestId('step-title')).toHaveCount(2)
      await steps.getByTestId('step-tick').first().click()
      await expect.poll(() => Object.keys(task().stepsDone ?? {}).length).toBe(1)
      await shot(page, 'SNT5.3-3-blok-zadania-odhaczony')
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-requests').click()
      await row.getByTestId('case-expand').click().catch(() => undefined)
      if (!(await row.getByTestId('step-tick').first().isVisible())) await row.getByTestId('case-steps-toggle').click()
      await expect(row.getByTestId('step-tick').first()).toBeChecked()
      await row.getByTestId('step-tick').nth(1).click()
      await expect.poll(() => Object.keys(task().stepsDone ?? {}).length).toBe(2)
      await shot(page, 'SNT5.3-4-zadanie-w-sprawach')
      await page.getByTestId('nav-today').click()
      await openBlock(page.getByTestId(`block-${task().block!}`))
      await expect(steps.getByTestId('step-tick').nth(1)).toBeChecked({ timeout: 15_000 })
      await expect(steps.getByTestId('steps-counter')).toHaveText('✓ 2 z 2')
      const fileDone = dayFileFrom(JSON.parse(readFileSync(join(dir, paths.day(TODAY)), 'utf8')), TODAY)
      expect(fileDone).toBeTruthy()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
