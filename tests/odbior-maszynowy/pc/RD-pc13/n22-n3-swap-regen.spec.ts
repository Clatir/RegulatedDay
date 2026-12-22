/**
 * RD-pc13 – N22.1, N22.2 („Najtańsza zamiana”), N3.1, N3.2 („Wstaw regenerację tutaj”, „Zamień” and at once „Wstaw”) in the real app.
 * Today at a pinned hour with the day's own „Czuję się jak zwykle” check-in (energy known); the desktop bar's state is read before and after.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, shot, startsOf, tmp } from './helpers'

const C = (head: number, emotions = 0, senses = 0, body = 0) => ({ head, emotions, senses, body })

async function checkinUsual(page: Page) {
  await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
  const sideB = page.getByTestId('side-b-done')
  // Side B (a Monday) or the check-in – whichever the plan shows first; never read before either is drawn.
  await expect(sideB.or(page.getByTestId('goals-skip')).or(page.getByTestId('checkin')).first()).toBeVisible({ timeout: 30_000 })
  if (await sideB.isVisible().catch(() => false)) await sideB.click()
  const goals = page.getByTestId('goals-skip')
  await goals.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined)
  if (await goals.isVisible().catch(() => false)) await goals.click()
  await page.getByTestId('checkin-usual-save').click()
  await expect(page.getByTestId('checkin')).toHaveCount(0, { timeout: 15_000 })
}

/** What the desktop bar shows (its text) – to see that a swap does not touch it. */
async function barText(app: ElectronApplication): Promise<string> {
  const bar = await viewPage(app, 'bar')
  return ((await bar.locator('body').textContent()) ?? '').replace(/\s+/g, ' ').trim()
}

// A dip before a long fixed block: a nap 09:00 (on a full head it gives nothing), „Inne” 10:00, „Analiza” 2 h right before the fixed block (12:00–20:00).
const DIP = [
  { id: 'nap', categoryId: 'regeneracja', variantId: 'drzemka', startMin: hm(8), durationMin: 180, fixed: false, origin: 'user', name: 'Drzemka', costs: C(-30, -10, -10, -10) },
  { id: 'inne', categoryId: 'inne', startMin: hm(11), durationMin: 60, fixed: false, origin: 'user', name: 'Inne', costs: C(2, 1, 1, 0) },
  { id: 'anal', categoryId: 'analiza', startMin: hm(12), durationMin: 120, fixed: false, origin: 'user', name: 'Analiza', costs: C(30, 5, 5, 0) },
  { id: 'zaj', categoryId: 'zajecia-zdalne', startMin: hm(14, 30), durationMin: 450, fixed: true, origin: 'user', name: 'Zajęcia', costs: C(60, 20, 20, 0) }
]

test('N22.1 „Najtańsza zamiana”: linia przy ostrzeżeniu, „Zamień”, dymek „Zamieniono … · Cofnij”, „Cofnij” przywraca i linia wraca; pasek pulpitu bez zmian', async () => {
  const at = runDayAt(7 * 60 + 30)
  const dataDir = tmp('n22')
  const { today } = seedAwake(dataDir, DIP, { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 950 }).catch(() => undefined)
      await checkinUsual(page)
      const warnings = await page.getByTestId('day-warnings').textContent().catch(() => null)
      test.info().annotations.push({ type: 'ostrzeżenia', description: String(warnings) })
      const line = page.getByTestId('cheapest-swap')
      await expect(line).toBeVisible({ timeout: 20_000 })
      const text = (await page.getByTestId('cheapest-swap-text').textContent())?.trim() ?? ''
      test.info().annotations.push({ type: 'linia', description: text })
      expect(text).toMatch(/^Najtańsza zamiana: .+ ↔ .+ – najniższa energia dnia \d+ → \d+/)
      expect(warnings ?? '').toContain('energii')
      await expect(page.getByTestId('cheapest-swap-apply')).toHaveText('Zamień')
      await line.scrollIntoViewIfNeeded()
      await shot(page, 'N22.1-1-linia')
      const before = startsOf(dataDir, today)
      const bar0 = await barText(app)
      await page.getByTestId('cheapest-swap-apply').click()
      const toast = page.getByRole('status').filter({ hasText: 'Zamieniono' })
      await expect(toast).toBeVisible({ timeout: 15_000 })
      test.info().annotations.push({ type: 'dymek', description: (await toast.textContent()) ?? '' })
      await expect.poll(() => JSON.stringify(startsOf(dataDir, today)) !== JSON.stringify(before), { timeout: 15_000 }).toBe(true)
      const after = startsOf(dataDir, today)
      test.info().annotations.push({ type: 'starty', description: `${JSON.stringify(before)} → ${JSON.stringify(after)}` })
      expect(after.zaj).toBe(before.zaj)
      await expect(line).toHaveCount(0)
      await shot(page, 'N22.1-2-zamieniono')
      const bar1 = await barText(app)
      test.info().annotations.push({ type: 'pasek', description: `${bar0} || ${bar1}` })
      // D229: no line of its own in the bar (no „Zamieniono”, no „Cofnij”); its „Start:” follows the plan's next block.
      expect(bar1).not.toMatch(/Zamieniono|Cofnij|Przestawiono|Przesunięto/)
      expect(bar1.replace(/Start: \S+/, '')).toBe(bar0.replace(/Start: \S+/, ''))
      // After the swap the lowest energy is above the reserve: no warning – and no line.
      await expect(page.getByTestId('day-warnings')).not.toContainText('Prognoza energii')
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => startsOf(dataDir, today), { timeout: 15_000 }).toEqual(before)
      await expect(line).toBeVisible({ timeout: 20_000 })
      await shot(page, 'N22.1-3-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N22.2 dzień bez poprawy: same bloki pracy przed stałym – ostrzeżenie jest, linii „Najtańsza zamiana” nie ma', async () => {
  const at = runDayAt(7 * 60 + 30)
  const dataDir = tmp('n22-2')
  seedAwake(
    dataDir,
    [
      { id: 'c', categoryId: 'inne', startMin: hm(9), durationMin: 60, fixed: false, origin: 'user', name: 'Inne', costs: C(30, 10, 10, 0) },
      { id: 'e', categoryId: 'analiza', startMin: hm(10), durationMin: 60, fixed: false, origin: 'user', name: 'Analiza', costs: C(30, 10, 10, 0) },
      { id: 'zaj', categoryId: 'inne', startMin: hm(11), durationMin: 600, fixed: true, origin: 'user', name: 'Zajęcia', costs: C(40, 30, 30, 0) }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 950 }).catch(() => undefined)
      await checkinUsual(page)
      const warnings = page.getByTestId('day-warnings')
      await expect(warnings).toContainText('energii', { timeout: 20_000 })
      // The search runs after the drawing – give it time, then the line must not be there.
      await page.waitForTimeout(2500)
      await expect(page.getByTestId('cheapest-swap')).toHaveCount(0)
      test.info().annotations.push({ type: 'ostrzeżenia', description: (await warnings.textContent()) ?? '' })
      await warnings.scrollIntoViewIfNeeded()
      await shot(page, 'N22.2-1-bez-linii')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

// A work day: „Analiza” 15:30–18:30 where the head reaches the reserve, „Inne” 18:30, a fixed class 21:00.
const WORK = [
  { id: 'a', categoryId: 'analiza', startMin: hm(15, 30), durationMin: 180, fixed: false, origin: 'user', name: 'Analiza', costs: C(80, 20, 20, 0) },
  { id: 'c', categoryId: 'inne', startMin: hm(18, 30), durationMin: 60, fixed: false, origin: 'user', name: 'Inne', costs: C(5, 2, 2, 0) },
  { id: 'd', categoryId: 'inne', startMin: hm(19, 45), durationMin: 30, fixed: false, origin: 'user', name: 'Dalszy', costs: C(2, 1, 1, 0) },
  { id: 'w', categoryId: 'inne', startMin: hm(21), durationMin: 60, fixed: true, origin: 'user', name: 'Zajęcia', costs: C(5, 5, 5, 0) }
]

test('N3.1 „Wstaw regenerację tutaj”: linia „… 15 min przed <blok> · <pula> x → y”, klik wstawia, elastyczne +15, stały stoi, nie przed teraz; „Cofnij” przywraca', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('n3')
  const { today } = seedAwake(dataDir, WORK, { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 950 }).catch(() => undefined)
      await checkinUsual(page)
      const line = page.getByTestId('regen-here')
      await expect(line).toBeVisible({ timeout: 20_000 })
      const text = (await page.getByTestId('regen-here-text').textContent())?.trim() ?? ''
      test.info().annotations.push({ type: 'linia', description: text })
      expect(text).toMatch(/15 min przed .+ · .+ \d+ → \d+/)
      await line.scrollIntoViewIfNeeded()
      await shot(page, 'N3.1-1-linia')
      const before = startsOf(dataDir, today)
      await page.getByTestId('regen-here-apply').click()
      await expect.poll(() => blocksOf(dataDir, today).length, { timeout: 15_000 }).toBe(5)
      const regen = blocksOf(dataDir, today).find((b) => !['a', 'c', 'd', 'w'].includes(b.id))!
      const after = startsOf(dataDir, today)
      const appNow = await app.evaluate(() => Date.now())
      test.info().annotations.push({ type: 'wstawione', description: `${regen.categoryId}/${regen.variantId} ${regen.startMin}+${regen.durationMin}; ${JSON.stringify(before)} → ${JSON.stringify(after)}` })
      expect(regen.categoryId).toBe('regeneracja')
      expect(regen.durationMin).toBe(15)
      // Never before now (the app's clock), and right before the block the line named.
      expect(regen.startMin).toBeGreaterThanOrEqual(15 * 60 + Math.floor((appNow - at) / 60_000))
      const named = /przed (.+?) ·/.exec(text)![1]
      const target = WORK.find((b) => b.name === named)!
      expect(regen.startMin).toBe(before[target.id])
      // The block and the flexible ones after it pushed behind the regeneration (by 15 min + the transition buffer, D367 pushApart); the fixed one stays.
      expect(after.w).toBe(before.w)
      // The block itself +15 (and the transition buffer); the next flexible ones only as far as they would overlap (D367 rozsuwanie), never earlier.
      expect(after[target.id]! - before[target.id]!).toBeGreaterThanOrEqual(15)
      const flex = WORK.filter((x) => !x.fixed && x.startMin >= target.startMin).sort((x, y) => x.startMin - y.startMin)
      for (let i = 0; i < flex.length; i++) {
        expect(after[flex[i]!.id]!).toBeGreaterThanOrEqual(before[flex[i]!.id]!)
        if (i > 0) expect(after[flex[i]!.id]!).toBeGreaterThanOrEqual(after[flex[i - 1]!.id]! + flex[i - 1]!.durationMin)
      }
      for (const b of WORK.filter((x) => x.startMin < target.startMin)) expect(after[b.id]).toBe(before[b.id])
      expect(regen.startMin + 15).toBeLessThanOrEqual(after[target.id]!)
      const toast = page.getByRole('status').filter({ has: page.getByTestId('toast-action') }).last()
      test.info().annotations.push({ type: 'dymek', description: (await toast.textContent()) ?? '' })
      await shot(page, 'N3.1-2-wstawiono')
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => blocksOf(dataDir, today).length, { timeout: 15_000 }).toBe(4)
      expect(startsOf(dataDir, today)).toEqual(before)
      await expect(line).toBeVisible({ timeout: 20_000 })
      await shot(page, 'N3.1-3-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N3.2 „Zamień” i od razu „Wstaw”: zapisuje się tylko pierwsze, drugie mówi „Plan zmienił się…”', async () => {
  const at = runDayAt(7 * 60 + 30)
  const dataDir = tmp('n3-2')
  const { today } = seedAwake(dataDir, DIP, { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 950 }).catch(() => undefined)
      await checkinUsual(page)
      const swap = page.getByTestId('cheapest-swap-apply')
      const regen = page.getByTestId('regen-here-apply')
      await expect(swap).toBeEnabled({ timeout: 20_000 })
      await expect(regen).toBeEnabled({ timeout: 20_000 })
      test.info().annotations.push({ type: 'linie', description: `${await page.getByTestId('cheapest-swap-text').textContent()} || ${await page.getByTestId('regen-here-text').textContent()}` })
      await page.getByTestId('cheapest-swap').scrollIntoViewIfNeeded()
      await shot(page, 'N3.2-1-obie-linie')
      const before = startsOf(dataDir, today)
      // Both clicks in one go, before the first save comes back.
      await page.evaluate(() => {
        ;(document.querySelector('[data-testid="cheapest-swap-apply"]') as HTMLButtonElement).click()
        ;(document.querySelector('[data-testid="regen-here-apply"]') as HTMLButtonElement | null)?.click()
      })
      const changed = page.getByRole('status').filter({ hasText: 'Plan zmienił się' })
      await expect(changed).toBeVisible({ timeout: 15_000 })
      test.info().annotations.push({ type: 'dymek', description: (await changed.textContent()) ?? '' })
      await expect(page.getByRole('status').filter({ hasText: 'Zamieniono' })).toBeVisible()
      await page.waitForTimeout(1500)
      const blocks = blocksOf(dataDir, today)
      test.info().annotations.push({ type: 'plik', description: `${JSON.stringify(before)} → ${JSON.stringify(startsOf(dataDir, today))}` })
      // The swap saved, no regeneration added.
      expect(blocks.map((b) => b.id).sort()).toEqual(['anal', 'inne', 'nap', 'zaj'])
      expect(JSON.stringify(startsOf(dataDir, today))).not.toBe(JSON.stringify(before))
      await shot(page, 'N3.2-2-plan-zmienil-sie')
      void readFileSync
      void join
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
