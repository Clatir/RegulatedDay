// RD-pc06 · J5.3: when „Ułóż pod energię” does not show (D369, D377): a day of good energy (lowest ≥ 60), a day with only work blocks before the
// fixed one (no regeneration to move), the day with the variant of J5.2 before the check-in and with the energy module off. In each the card of
// the morning plan is absent and the bar's „Przestaw plan” has no such variant (the plan fits – „Plan się mieści – nie ma czego przestawiać.”).
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { costsOf } from '../../../../src/shared/model/categories'
import { HOURLY_SETTINGS } from '../../../../src/shared/model/settings'
import { placeLogical } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { paths } from '../../../../src/shared/data/paths'
import { runDayAt } from '../../../helpers/testClock'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot } from './helpers'

function whole(b: { categoryId: string; variantId?: string | null; durationMin: number }) {
  const base = costsOf(HOURLY_SETTINGS.categories[b.categoryId]!, b.variantId ?? null)
  const t = (x: number) => Math.max(-100, Math.min(100, Math.round((x * 3 * b.durationMin) / 60))) + 0
  return { head: t(base.head), emotions: t(base.emotions), senses: t(base.senses), body: t(base.body) }
}
type B = { id: string; categoryId: string; variantId?: string; startMin: number; durationMin: number; fixed: boolean; origin: string }
const withCosts = (bs: B[]) => bs.map((b) => ({ ...b, costs: whole(b) }))

// The day of J5.2 (pc05): a variant exists after the check-in.
const J52 = withCosts([
  { id: 'c', categoryId: 'inne', startMin: 8 * 60, durationMin: 60, fixed: false, origin: 'user' },
  { id: 'r', categoryId: 'regeneracja', variantId: 'drzemka', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user' },
  { id: 'e', categoryId: 'analiza', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user' },
  { id: 'w', categoryId: 'zajecia-zdalne', startMin: 11 * 60, durationMin: 370, fixed: true, origin: 'user' }
])
// Good energy: a light morning and a short fixed block.
const GOOD = withCosts([
  { id: 'c', categoryId: 'inne', startMin: 8 * 60, durationMin: 30, fixed: false, origin: 'user' },
  { id: 'r', categoryId: 'regeneracja', variantId: 'drzemka', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user' },
  { id: 'e', categoryId: 'inne', startMin: 10 * 60, durationMin: 30, fixed: false, origin: 'user' },
  { id: 'w', categoryId: 'zajecia-zdalne', startMin: 11 * 60, durationMin: 60, fixed: true, origin: 'user' }
])
// Only work before the fixed block – nothing to put elsewhere.
const WORK_ONLY = withCosts([
  { id: 'a1', categoryId: 'analiza', startMin: 8 * 60, durationMin: 60, fixed: false, origin: 'user' },
  { id: 'a2', categoryId: 'analiza', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user' },
  { id: 'a3', categoryId: 'analiza', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user' },
  { id: 'w', categoryId: 'zajecia-zdalne', startMin: 11 * 60, durationMin: 370, fixed: true, origin: 'user' }
])

function seed(dir: string, at: number, blocks: ReturnType<typeof withCosts>, energyOff = false) {
  const { today, dayFile } = seedAwake(dir, blocks, { at, transitionBufferMin: 0 })
  const day = JSON.parse(readFileSync(dayFile, 'utf8')) as Record<string, unknown>
  writeFileSync(dayFile, JSON.stringify({ ...day, wakeMin: 6 * 60 + 30 }))
  const tomorrow = addDays(today, 1)
  writeFileSync(join(dir, paths.day(tomorrow)), JSON.stringify({ schema: 1, date: tomorrow, wakeMin: 6 * 60 }))
  if (energyOff) {
    const rdFile = join(dir, 'rd.json')
    const rd = JSON.parse(readFileSync(rdFile, 'utf8')) as { general?: { modules?: Record<string, boolean> } }
    writeFileSync(rdFile, JSON.stringify({ ...rd, general: { ...(rd.general ?? {}), modules: { ...(rd.general?.modules ?? {}), energy: false } } }))
  }
  return today
}

async function checkin(page: Page, today: string): Promise<void> {
  await page.evaluate(
    (a) => window.rd.logEvents([{ k: 'energy.checkin', day: a.day, at: a.at, answers: { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] } } as never]),
    { day: today, at: placeLogical(today, 7 * 60) }
  )
}

async function toPlanStep(page: Page): Promise<void> {
  const sideB = page.getByTestId('side-b-done')
  await sideB.waitFor({ timeout: 8_000 }).then(() => sideB.click()).catch(() => undefined)
  const skip = page.getByTestId('goals-skip')
  await skip.waitFor({ timeout: 8_000 }).then(() => skip.click()).catch(() => undefined)
}

const CASES: Array<{ id: string; blocks: ReturnType<typeof withCosts>; checkin: boolean; energyOff?: boolean; what: string }> = [
  { id: 'a-dobra-energia', blocks: GOOD, checkin: true, what: 'dzień z dobrą energią' },
  { id: 'b-same-bloki-pracy', blocks: WORK_ONLY, checkin: true, what: 'same bloki pracy przed stałym' },
  { id: 'c-przed-check-inem', blocks: J52, checkin: false, what: 'dzień z J5.2 przed check-inem' },
  { id: 'd-modul-energii-wylaczony', blocks: J52, checkin: true, energyOff: true, what: 'dzień z J5.2 przy wyłączonym module energii' }
]

for (const c of CASES) {
  test(`J5.3 ${c.id}: ${c.what} – bez karty „Ułóż pod energię” i bez wariantu w „Przestaw plan”`, async () => {
    test.setTimeout(240_000)
    const at = runDayAt(7 * 60 + 30)
    const dataDir = mkdtempSync(join(tmpdir(), `rd-pc06-j53-${c.id}-`))
    const today = seed(dataDir, at, c.blocks, c.energyOff)
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
        if (c.checkin) await checkin(page, today)
        await toPlanStep(page)
        await page.waitForTimeout(4000)
        await expect(page.getByTestId('energy-order')).toHaveCount(0)
        const lowest = await page.getByText('Najniższa prognoza').locator('..').innerText().catch(() => '(brak)')
        console.log(`J5.3 ${c.id} najniższa:`, JSON.stringify(lowest))
        await shot(page, `J5.3-${c.id}-1-plan-poranny`)
        const bar = await viewPage(app, 'bar')
        await bar.getByTestId('bar-group-more').click()
        await bar.getByTestId('bar-replan').click()
        await page.waitForTimeout(2500)
        const panel = bar.getByTestId('bar-variants-panel')
        const panelText = (await panel.count()) ? ((await panel.textContent()) ?? '') : ''
        const barText = await bar.locator('body').innerText()
        console.log(`J5.3 ${c.id} panel:`, JSON.stringify(panelText), '| pasek:', JSON.stringify(barText))
        await shot(bar, `J5.3-${c.id}-2-pasek-przestaw-plan`)
        expect(panelText).not.toContain('Ułóż pod energię')
        expect(barText).not.toContain('Ułóż pod energię')
        if (!panelText) expect(barText).toContain('Plan się mieści – nie ma czego przestawiać.')
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
}

// Control: the same day with the check-in has the variant (the scenarios above are not empty by accident).
test('J5.3 kontrola: dzień z J5.2 po check-inie – karta jest (próg działa w obie strony)', async () => {
  test.setTimeout(240_000)
  const at = runDayAt(7 * 60 + 30)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc06-j53-ctl-'))
  const today = seed(dataDir, at, J52)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      await checkin(page, today)
      await toPlanStep(page)
      await expect(page.getByTestId('energy-order')).toBeVisible({ timeout: 30_000 })
      console.log('J5.3 kontrola etykieta:', await page.getByTestId('energy-order-label').textContent())
    })
  } finally {
    await app.close()
  }
})
