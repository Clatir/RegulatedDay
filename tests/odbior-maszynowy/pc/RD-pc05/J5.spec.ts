// RD-pc05 · J5.1 / J5.2: „Ułóż pod energię” – the card of the morning plan (after the check-in) with its label and list of changes; „Ułóż” changes
// only the starts of the listed blocks, the bar gets „Przestawiono: … · Cofnij”, „Cofnij” puts the plan back; „Zostaw” hides the card for the day
// (also after a restart); the bar's „Przestaw plan” still offers the variant. The day of the engine's test (tests/web/energy-order.test.ts).
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { costsOf } from '../../../../src/shared/model/categories'
import { HOURLY_SETTINGS } from '../../../../src/shared/model/settings'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { placeLogical } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot } from './shot'

function whole(b: { categoryId: string; variantId?: string | null; durationMin: number }) {
  const base = costsOf(HOURLY_SETTINGS.categories[b.categoryId]!, b.variantId ?? null)
  const t = (x: number) => Math.max(-100, Math.min(100, Math.round((x * 3 * b.durationMin) / 60))) + 0
  return { head: t(base.head), emotions: t(base.emotions), senses: t(base.senses), body: t(base.body) }
}

const BLOCKS = [
  { id: 'c', categoryId: 'inne', startMin: 8 * 60, durationMin: 60, fixed: false, origin: 'user' },
  { id: 'r', categoryId: 'regeneracja', variantId: 'drzemka', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user' },
  { id: 'e', categoryId: 'analiza', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user' },
  { id: 'w', categoryId: 'zajecia-zdalne', startMin: 11 * 60, durationMin: 370, fixed: true, origin: 'user' }
].map((b) => ({ ...b, costs: whole(b) }))

function seed(dir: string, at: number) {
  const { today, dayFile } = seedAwake(dir, BLOCKS, { at, transitionBufferMin: 0 })
  const day = JSON.parse(readFileSync(dayFile, 'utf8')) as Record<string, unknown>
  writeFileSync(dayFile, JSON.stringify({ ...day, wakeMin: 6 * 60 + 30 }))
  const tomorrow = addDays(today, 1)
  writeFileSync(join(dir, paths.day(tomorrow)), JSON.stringify({ schema: 1, date: tomorrow, wakeMin: 6 * 60 }))
  return { today, dayFile }
}

const startsOf = (dayFile: string) => Object.fromEntries((JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; startMin: number; durationMin: number }> }).blocks.map((b) => [b.id, `${b.startMin}/${b.durationMin}`]))

async function checkin(page: Page, today: string): Promise<void> {
  await page.evaluate(
    (a) => window.rd.logEvents([{ k: 'energy.checkin', day: a.day, at: a.at, answers: { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] } } as never]),
    { day: today, at: placeLogical(today, 7 * 60) }
  )
}

// Monday: „Strona B tygodnia” and „Cele na <miesiąc>” come before the plan step (where the card stands) – passed through.
async function toPlanStep(page: Page): Promise<void> {
  const sideB = page.getByTestId('side-b-done')
  await sideB.waitFor({ timeout: 10_000 }).then(() => sideB.click()).catch(() => undefined)
  const skip = page.getByTestId('goals-skip')
  await skip.waitFor({ timeout: 10_000 }).then(() => skip.click()).catch(() => undefined)
}

test('J5.2 karta „Ułóż pod energię” w planie porannym: „Ułóż”, „Cofnij” w pasku; J5.1 „Przestaw plan” w pasku z tym samym wariantem', async () => {
  test.setTimeout(300_000)
  const at = runDayAt(7 * 60 + 30)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc05-j5-'))
  const { today, dayFile } = seed(dataDir, at)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 60_000 })
      // Before the check-in: no card.
      await page.waitForTimeout(2000)
      const cardBefore = await page.getByTestId('energy-order').count()
      console.log('karta przed check-inem:', cardBefore)
      await checkin(page, today)
      await toPlanStep(page)
      const card = page.getByTestId('energy-order')
      await expect(card).toBeVisible({ timeout: 30_000 })
      const label = (await page.getByTestId('energy-order-label').textContent())!
      const details = await page.getByTestId('energy-order-details').locator('li').allTextContents()
      console.log('etykieta:', label, '| zmiany:', JSON.stringify(details))
      expect(label).toMatch(/^Ułóż pod energię – najniższa energia dnia \d+ → \d+$/)
      const [lo, hi] = /(\d+) → (\d+)/.exec(label)!.slice(1).map(Number) as [number, number]
      expect(lo).toBeLessThan(60)
      expect(hi - lo).toBeGreaterThanOrEqual(5)
      await card.scrollIntoViewIfNeeded()
      await shot(page, 'J5.2-01-karta-uloz-pod-energie')

      // J5.1: the same variant in the bar's „Przestaw plan” (desktop bar: „⋯” → „Przestaw plan”).
      const bar = await viewPage(app, 'bar')
      await bar.getByTestId('bar-group-more').click()
      await bar.getByTestId('bar-replan').click()
      const panel = bar.getByTestId('bar-variants-panel')
      await expect(panel).toBeVisible({ timeout: 15_000 })
      const panelText = (await panel.textContent()) ?? ''
      console.log('panel wariantów w pasku:', panelText)
      expect(panelText).toContain(label)
      for (const d of details) expect(panelText).toContain(d)
      await shot(bar, 'J5.1-01-pasek-przestaw-plan')
      await bar.getByTestId('bar-group-more').click().catch(() => undefined)

      // „Ułóż”: only the listed blocks change their starts, no length changes; the fixed block stays.
      const before = startsOf(dayFile)
      await page.getByTestId('energy-order-apply').click()
      await expect.poll(() => JSON.stringify(startsOf(dayFile)), { timeout: 20_000 }).not.toBe(JSON.stringify(before))
      const after = startsOf(dayFile)
      console.log('przed:', JSON.stringify(before), 'po:', JSON.stringify(after))
      expect(after.w).toBe(before.w)
      for (const id of Object.keys(before)) expect(after[id]!.split('/')[1]).toBe(before[id]!.split('/')[1])
      const changed = Object.keys(before).filter((id) => after[id] !== before[id])
      expect(changed.length).toBe(details.length)
      const main = page.getByTestId('bar-main')
      await expect(main).toContainText('Przestawiono: Ułóż pod energię', { timeout: 20_000 })
      await shot(page, 'J5.2-02-po-uloz-pasek-przestawiono')
      const undo = main.locator('[data-testid^="bar-line-"]').filter({ hasText: 'Przestawiono' }).getByRole('button', { name: 'Cofnij' })
      await undo.click()
      await expect.poll(() => startsOf(dayFile), { timeout: 20_000 }).toEqual(before)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('J5.2 „Zostaw” chowa kartę do końca dnia – także po ponownym uruchomieniu; „Przestaw plan” w pasku dalej ma wariant', async () => {
  test.setTimeout(300_000)
  const at = runDayAt(7 * 60 + 30)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc05-j5b-'))
  const { today } = seed(dataDir, at)
  const userData = join(mkdtempSync(join(tmpdir(), 'rd-pc05-j5b-ud-')), 'userData')
  {
    const { app, page } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at, userData })
    try {
      await withMainLog(userData, async () => {
        await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 60_000 })
        await checkin(page, today)
        await toPlanStep(page)
        await expect(page.getByTestId('energy-order')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('energy-order-leave').click()
        await expect(page.getByTestId('energy-order')).toHaveCount(0, { timeout: 20_000 })
      })
    } finally {
      await app.close()
    }
  }
  const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at + 5 * 60_000, userData })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 60_000 })
      await page.waitForTimeout(4000)
      await expect(page.getByTestId('energy-order')).toHaveCount(0)
      await shot(page, 'J5.2-03-po-zostaw-i-restarcie')
      const bar = await viewPage(app, 'bar')
      await bar.getByTestId('bar-group-more').click()
      await bar.getByTestId('bar-replan').click()
      await expect(bar.getByTestId('bar-variants-panel')).toContainText('Ułóż pod energię', { timeout: 15_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
