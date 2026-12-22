// Machine acceptance RD-pc09: KS4, KS5, RE1, RE2, RE3, RE4 – koszt rutyny na zaczętym bloku (D512, D514).
// A begun block with minutes gone by: the app is launched at 10:00 (the block begun), closed, launched again at 10:30 on the same folders.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, shot, SHOTS } from './helpers'

const MIN = 60_000

function seedRoutine(dataDir: string, costs: Record<string, number> | null): string {
  mkdirSync(join(dataDir, 'routines'), { recursive: true })
  const file = join(dataDir, 'routines', 'poranek.json')
  writeFileSync(file, JSON.stringify({ schema: 1, id: 'poranek', name: 'Poranek', archived: false, normal: [{ id: 'a', name: 'Prysznic', min: 10 }], worse: [], costs }))
  return file
}

/** The energy of the head („Głowa”) the bands say for a logical minute – the pointer over the axis at that minute. */
async function headAt(page: Page, minute: number): Promise<number> {
  const axis = page.getByTestId('timeline-axis')
  const lo = Number(await axis.getAttribute('data-lo'))
  const ppm = Number(await axis.getAttribute('data-ppm'))
  await page.evaluate(({ lo, ppm, minute }) => {
    const a = document.querySelector('[data-testid="timeline-axis"]') as HTMLElement
    const sc = a.closest('[data-testid="today"]')?.querySelector('.overflow-y-auto') as HTMLElement | null
    const top = a.getBoundingClientRect().top + (minute - lo) * ppm
    if (top < 300 || top > window.innerHeight - 40) (sc ?? document.scrollingElement)!.scrollBy(0, top - window.innerHeight / 2)
  }, { lo, ppm, minute })
  await page.waitForTimeout(200)
  const box = (await axis.boundingBox())!
  // The column of hours (left of the tiles): the pointer there gives the moment without hovering a tile.
  await page.mouse.move(box.x + 6, box.y + (minute - lo) * ppm)
  const at = page.getByTestId('band-head-at')
  await expect(at).toBeVisible({ timeout: 5_000 })
  const hh = `${String(Math.floor((minute % 1440) / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
  await expect(at).toContainText(hh)
  const t = (await at.textContent()) ?? ''
  const n = Number((t.match(/:\s*(−?-?\d+)\s*$/)?.[1] ?? 'NaN').replace('−', '-'))
  return n
}

async function beginAt(dataDir: string, userData: string, at: number, id: string): Promise<void> {
  const { app, page } = await launch({ env: { RD_DATA_DIR: dataDir }, userData, now: at })
  try {
    await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
    await expect(page.getByTestId(`block-${id}`)).toBeVisible({ timeout: 30_000 })
    await openBlock(page.getByTestId(`block-${id}`))
    await page.getByTestId('block-timer-start').click()
    await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
    await page.waitForTimeout(1500)
  } finally {
    await app.close()
  }
}

test('KS4 + RE3: zaczęty blok rutyny – koszt z okienka kafelka od teraz, minione minuty bez zmian; zmiana rutyny nie nadpisuje własnego; „Jak rutyna (…)” wraca do nowego', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-ks4-'))
  const userData = join(mkdtempSync(join(tmpdir(), 'rd-pc09-ks4-ud-')), 'userData')
  const at = runDayAt(10 * 60)
  seedAwake(dataDir, [{ id: 'rut', categoryId: 'rutyny', startMin: 10 * 60, durationMin: 120, fixed: false, origin: 'user', routine: 'poranek' }], { at })
  const file = seedRoutine(dataDir, { head: 10, emotions: 0, senses: 0, body: 0 })
  await beginAt(dataDir, userData, at, 'rut')
  const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, userData, now: at + 30 * MIN })
  const out: Record<string, unknown> = {}
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      const tile = page.getByTestId('block-rut-cost')
      await expect(tile).toHaveText('10 · 0 · 0 · 0', { timeout: 30_000 })
      out.pastBefore = await headAt(page, 10 * 60 + 20)
      out.futureBefore = await headAt(page, 11 * 60 + 50)
      await shot(page, 'KS4-01-przed-zmiana')
      // KS4: the tile's window – the head 40 from now.
      await page.mouse.move(5, 5)
      await tile.click()
      await expect(page.getByTestId('cost-pop')).toBeVisible()
      await page.getByTestId('cost-pop-head-value').fill('40')
      await page.getByTestId('cost-pop-head-value').press('Enter')
      await expect(tile).toHaveText(/40 · 0 · 0 · 0/, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await page.waitForTimeout(800)
      out.pastAfter = await headAt(page, 10 * 60 + 20)
      out.futureAfter = await headAt(page, 11 * 60 + 50)
      await shot(page, 'KS4-02-po-zmianie')
      expect(out.pastAfter).toBe(out.pastBefore)
      expect(out.futureAfter as number).toBeLessThan(out.futureBefore as number)
      // RE3: the routine's cost changed through ✎ – the own cost stays.
      await openBlock(page.getByTestId('block-rut'))
      await page.getByTestId('edit-routine').click()
      const dialog = page.getByTestId('edit-routine-window')
      await dialog.getByTestId('routine-cost').click()
      await page.getByTestId('cost-pop-head-value').fill('20')
      await page.getByTestId('cost-pop-head-value').press('Enter')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('cost-pop')).toHaveCount(0)
      await page.getByTestId('new-thing-save').click()
      await expect(dialog).toHaveCount(0)
      await expect.poll(() => (JSON.parse(readFileSync(file, 'utf8')) as { costs: unknown }).costs, { timeout: 15_000 }).toEqual({ head: 20, emotions: 0, senses: 0, body: 0 })
      await page.keyboard.press('Escape')
      await expect(tile).toHaveText(/40 · 0 · 0 · 0/)
      await tile.click()
      const reset = page.getByTestId('cost-pop-reset')
      out.resetLabel = await reset.textContent()
      await shot(page, 'RE3-01-okienko-jak-rutyna')
      expect(out.resetLabel).toMatch(/Jak rutyna/)
      expect(out.resetLabel).toMatch(/20/)
      await reset.click()
      await expect(tile).toHaveText(/20 · 0 · 0 · 0/, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await shot(page, 'RE3-02-po-jak-rutyna')
    })
    expect(errors).toEqual([])
  } finally {
    writeFileSync(join(SHOTS, 'KS4-RE3-wyniki.json'), JSON.stringify(out, null, 2))
    await app.close()
  }
})

test('RE2: zaczęty blok rutyny bez własnego kosztu – zmiana w „Rutynach” i przez ✎ od tej chwili; usunięta rutyna – blok liczy dalej', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-re2-'))
  const userData = join(mkdtempSync(join(tmpdir(), 'rd-pc09-re2-ud-')), 'userData')
  const at = runDayAt(10 * 60)
  seedAwake(dataDir, [{ id: 'rut', categoryId: 'rutyny', startMin: 10 * 60, durationMin: 120, fixed: false, origin: 'user', routine: 'poranek' }], { at })
  seedRoutine(dataDir, { head: 10, emotions: 0, senses: 0, body: 0 })
  await beginAt(dataDir, userData, at, 'rut')
  const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, userData, now: at + 30 * MIN })
  const out: Record<string, unknown> = {}
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      const tile = page.getByTestId('block-rut-cost')
      await expect(tile).toHaveText('10 · 0 · 0 · 0', { timeout: 30_000 })
      out.pastBefore = await headAt(page, 10 * 60 + 20)
      out.futureBefore = await headAt(page, 11 * 60 + 50)
      // „Rutyny”: the routine's cost 40.
      await page.getByTestId('nav-routines').click()
      await page.getByTestId('routine-item').click()
      await page.getByTestId('routine-cost').click()
      await page.getByTestId('cost-pop-head-value').fill('40')
      await page.getByTestId('cost-pop-head-value').press('Enter')
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-today').click()
      await expect(tile).toHaveText(/40 · 0 · 0 · 0/, { timeout: 15_000 })
      out.pastAfterRoutines = await headAt(page, 10 * 60 + 20)
      out.futureAfterRoutines = await headAt(page, 11 * 60 + 50)
      await shot(page, 'RE2-01-po-rutynach')
      expect(out.pastAfterRoutines).toBe(out.pastBefore)
      expect(out.futureAfterRoutines as number).toBeLessThan(out.futureBefore as number)
      // ✎: back to 10.
      await openBlock(page.getByTestId('block-rut'))
      await page.getByTestId('edit-routine').click()
      const dialog = page.getByTestId('edit-routine-window')
      await dialog.getByTestId('routine-cost').click()
      await page.getByTestId('cost-pop-head-value').fill('10')
      await page.getByTestId('cost-pop-head-value').press('Enter')
      await page.keyboard.press('Escape')
      await page.getByTestId('new-thing-save').click()
      await expect(dialog).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(tile).toHaveText(/^10 · 0 · 0 · 0/, { timeout: 15_000 })
      out.pastAfterEdit = await headAt(page, 10 * 60 + 20)
      await shot(page, 'RE2-02-po-olowku')
      expect(out.pastAfterEdit).toBe(out.pastBefore)
      // The routine removed while its block runs: the block keeps counting its cost.
      await page.getByTestId('nav-routines').click()
      await page.getByTestId('routine-item').click()
      await page.getByTestId('routine-remove').click()
      await expect(page.getByTestId('routine-item')).toHaveCount(0, { timeout: 15_000 })
      await page.getByTestId('nav-today').click()
      await page.waitForTimeout(1000)
      out.tileAfterRemove = await tile.textContent()
      out.futureAfterRemove = await headAt(page, 11 * 60 + 50)
      await shot(page, 'RE2-03-po-usunieciu-rutyny')
      expect(out.tileAfterRemove).toMatch(/^10 · 0 · 0 · 0/)
    })
    expect(errors).toEqual([])
  } finally {
    writeFileSync(join(SHOTS, 'RE2-wyniki.json'), JSON.stringify(out, null, 2))
    await app.close()
  }
})

test('RE1: ✎ rutyny – [+] tylko w oknie, „Anuluj” i Esc nic nie zapisują, „Zapisz” – kafelek i „Rutyny” z nowym kosztem', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-re1-'))
  seedAwake(dataDir, [{ id: 'rut', categoryId: 'rutyny', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user', routine: 'poranek' }])
  const file = seedRoutine(dataDir, { head: 4, emotions: 0, senses: 1, body: 0 })
  const costs = () => (JSON.parse(readFileSync(file, 'utf8')) as { costs?: unknown }).costs
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      const tile = page.getByTestId('block-rut-cost')
      await expect(tile).toHaveText('4 · 0 · 1 · 0', { timeout: 30_000 })
      await openBlock(page.getByTestId('block-rut'))
      await page.getByTestId('edit-routine').click()
      const dialog = page.getByTestId('edit-routine-window')
      await dialog.getByTestId('routine-cost').click()
      await page.getByTestId('cost-pop-head-plus').click()
      await expect(dialog.getByTestId('routine-cost')).toHaveText('5 · 0 · 1 · 0')
      await shot(page, 'RE1-01-plus-w-oknie')
      expect(costs()).toEqual({ head: 4, emotions: 0, senses: 1, body: 0 })
      // First Esc – the cost's window only.
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('cost-pop')).toHaveCount(0)
      await expect(dialog).toBeVisible()
      await page.getByTestId('new-thing-cancel').click()
      await expect(dialog).toHaveCount(0)
      await page.waitForTimeout(1000)
      expect(costs()).toEqual({ head: 4, emotions: 0, senses: 1, body: 0 })
      await expect(tile).toHaveText('4 · 0 · 1 · 0')
      // Again, closed by Esc twice: nothing saved.
      await page.getByTestId('edit-routine').click()
      await dialog.getByTestId('routine-cost').click()
      await page.getByTestId('cost-pop-head-plus').click()
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await page.waitForTimeout(1000)
      expect(costs()).toEqual({ head: 4, emotions: 0, senses: 1, body: 0 })
      // Again: change and „Zapisz”.
      if (!(await page.getByTestId('edit-routine').isVisible())) await openBlock(page.getByTestId('block-rut'))
      await page.getByTestId('edit-routine').click()
      await dialog.getByTestId('routine-cost').click()
      await page.getByTestId('cost-pop-head-plus').click()
      await page.getByTestId('cost-pop-head-plus').click()
      await page.keyboard.press('Escape')
      await page.getByTestId('new-thing-save').click()
      await expect(dialog).toHaveCount(0)
      await expect(tile).toHaveText('6 · 0 · 1 · 0', { timeout: 15_000 })
      expect(costs()).toEqual({ head: 6, emotions: 0, senses: 1, body: 0 })
      await shot(page, 'RE1-02-po-zapisz')
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-routines').click()
      await page.getByTestId('routine-item').click()
      await expect(page.getByTestId('routine-cost')).toHaveText('6 · 0 · 1 · 0')
      await shot(page, 'RE1-03-rutyny')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KS5: blok z rutyną przestawiony na podkategorię pracy kosztuje jak praca', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-ks5-'))
  const { today } = seedAwake(dataDir, [{ id: 'rut', categoryId: 'rutyny', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user', routine: 'poranek' }])
  seedRoutine(dataDir, { head: 4, emotions: 0, senses: 1, body: 0 })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  const out: Record<string, unknown> = {}
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      const tile = page.getByTestId('block-rut-cost')
      await expect(tile).toHaveText('4 · 0 · 1 · 0', { timeout: 30_000 })
      await openBlock(page.getByTestId('block-rut'))
      await shot(page, 'KS5-01-panel-rutyny')
      // The subcategory's field of the panel: pick a work subcategory („Projekty”).
      await page.getByTestId('block-category').selectOption('analiza')
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.id === 'rut')!.categoryId, { timeout: 15_000 }).not.toBe('rutyny')
      out.category = blocksOf(dataDir, today).find((b) => b.id === 'rut')!.categoryId
      out.routineField = blocksOf(dataDir, today).find((b) => b.id === 'rut')!.routine
      await expect(tile).toHaveText('9 · 3 · 3 · 0', { timeout: 15_000 })
      out.tile = await tile.textContent()
      await shot(page, 'KS5-02-po-zmianie-na-prace')
    })
    expect(errors).toEqual([])
  } finally {
    writeFileSync(join(SHOTS, 'KS5-wyniki.json'), JSON.stringify(out, null, 2))
    await app.close()
  }
})
