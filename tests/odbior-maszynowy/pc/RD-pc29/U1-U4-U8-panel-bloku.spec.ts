/**
 * RD-pc29 – U1 (kroki z rutyny i czas kroku, D460 → D480), U4 („+ Nowa…” w listach bloku, D463 → D510) i U8 (bez oznaczeń i drugiej zmiany, D467).
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOn, rawDay, shot, tmp, writeJson } from './helpers'

const POranek = {
  id: 'rp',
  name: 'Poranek testowy',
  archived: false,
  worse: [],
  normal: [
    { id: 'a', name: 'Prysznic', min: 10 },
    { id: 'b', name: 'Śniadanie', min: 20 },
    { id: 'c', name: 'Leki', min: 15 }
  ]
}

test('U1: rutyna w bloku – kroki z nazwami i czasami, „kroki: X min z Y”, ostrzeżenie bez zmiany długości; czas kroku po ponownym otwarciu; zmiana definicji (D480)', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = tmp('u1')
  const { today } = seedAwake(dataDir, [{ id: 'rb', categoryId: 'rutyny', startMin: 8 * 60, durationMin: 30, fixed: false }], { at })
  writeJson(dataDir, 'routines/rp.json', { schema: 1, ...POranek })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-rb')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-rb').click()
      await page.getByTestId('block-routine').selectOption({ label: 'Poranek testowy' })
      const steps = page.getByTestId('block-steps')
      await expect(steps.getByTestId('step-title')).toHaveCount(3)
      await expect(steps.getByTestId('step-title').nth(0)).toHaveValue('Prysznic')
      await expect(steps.getByTestId('step-title').nth(2)).toHaveValue('Leki')
      await expect(steps.getByTestId('step-min').nth(1)).toHaveValue('20 min')
      const b0 = () => blocksOn(dataDir, today).find((x) => x.id === 'rb')!
      await expect.poll(() => b0().routine ?? null, { timeout: 15_000 }).toBe('rp')
      const lenAfterPick = b0().durationMin
      await expect(page.getByTestId('steps-time')).toContainText('kroki: 45 min')
      await shot(page, 'U1-1-kroki-z-rutyny')
      // A block shorter than the steps: warning, the length stays.
      await page.getByTestId('block-duration').fill('30')
      await page.getByTestId('block-duration').press('Enter')
      await expect.poll(() => b0().durationMin, { timeout: 15_000 }).toBe(30)
      await expect(page.getByTestId('steps-time')).toHaveText('kroki: 45 min z 30 min')
      await expect(page.getByTestId('steps-over')).toContainText('dłużej niż blok')
      await page.waitForTimeout(800)
      expect(b0().durationMin).toBe(30)
      await shot(page, 'U1-2-ostrzezenie')
      test.info().annotations.push({ type: 'długość po wyborze rutyny', description: String(lenAfterPick) })
      // A step added with a time and one without.
      await steps.getByTestId('step-add').fill('Spacer')
      await steps.getByTestId('step-add').press('Enter')
      await expect.poll(() => steps.getByTestId('step-title').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value)), { timeout: 15_000 }).toContain('Spacer')
      const titles = await steps.getByTestId('step-title').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))
      const iSpacer = titles.indexOf('Spacer')
      await steps.getByTestId('step-min').nth(iSpacer).fill('5')
      await steps.getByTestId('step-min').nth(iSpacer).press('Enter')
      await steps.getByTestId('step-add').fill('Bez czasu')
      await steps.getByTestId('step-add').press('Enter')
      await expect.poll(() => (b0().steps ?? []).map((s) => [s.title, s.min ?? null]), { timeout: 15_000 }).toEqual(expect.arrayContaining([['Spacer', 5], ['Bez czasu', null]]))
      const fileSteps = (b0().steps ?? []).map((s) => [s.title, s.min ?? null])
      test.info().annotations.push({ type: 'kroki w pliku', description: JSON.stringify(fileSteps) })
      // Reopen: the step's time is still there; the length is still 30.
      await page.getByTestId('block-editor-close').click()
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      await page.getByTestId('block-rb').click()
      const titles2 = await page.getByTestId('block-steps').getByTestId('step-title').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))
      const mins2 = await page.getByTestId('block-steps').getByTestId('step-min').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))
      expect(mins2[titles2.indexOf('Spacer')]).toBe('5 min')
      expect(mins2[titles2.indexOf('Bez czasu')]).toBe('')
      expect(b0().durationMin).toBe(30)
      await shot(page, 'U1-3-po-ponownym-otwarciu')
      test.info().annotations.push({ type: 'kroki po ponownym otwarciu', description: JSON.stringify(titles2) })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('U1: zmiana definicji rutyny – blok bez własnych kroków idzie za definicją (D480), blok z krokami skopiowanymi (1.20–1.21) zostaje', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = tmp('u1b')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'ra', categoryId: 'rutyny', startMin: 8 * 60, durationMin: 45, fixed: false, routine: 'rp' },
      { id: 'rc', categoryId: 'rutyny', startMin: 12 * 60, durationMin: 45, fixed: false, routine: 'rp', steps: [{ id: 'x1', title: 'Prysznic', order: 0, min: 10 }, { id: 'x2', title: 'Śniadanie', order: 1, min: 20 }] }
    ],
    { at }
  )
  writeJson(dataDir, 'routines/rp.json', { schema: 1, ...POranek })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-ra')).toBeVisible({ timeout: 30_000 })
      // Change the definition in „Rutyny”: the first step's name.
      await page.getByTestId('nav-routines').click()
      await page.getByTestId('routine-item').filter({ hasText: 'Poranek testowy' }).click()
      const first = page.getByLabel('Krok 1').first()
      await first.fill('Zimny prysznic')
      await first.press('Enter')
      await expect.poll(() => JSON.parse(readFileSync(join(dataDir, 'routines', 'rp.json'), 'utf8')).normal[0].name, { timeout: 15_000 }).toBe('Zimny prysznic')
      await page.getByTestId('nav-today').click()
      await page.getByTestId('block-ra').click()
      await expect(page.getByTestId('block-steps').getByTestId('step-title').first()).toHaveValue('Zimny prysznic')
      await shot(page, 'U1-4-definicja-zmieniona-blok-bez-kopii')
      await page.getByTestId('block-editor-close').click()
      await page.getByTestId('block-rc').click()
      await expect(page.getByTestId('block-steps').getByTestId('step-title').first()).toHaveValue('Prysznic')
      expect(blocksOn(dataDir, today).find((b) => b.id === 'rc')!.durationMin).toBe(45)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('U4: „+ Nowa…” w Podkategorii i Wariancie – okno na środku, po zapisie od razu wybrane w bloku i widoczne w Ustawieniach; Esc nic nie zmienia', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = tmp('u4')
  const { today } = seedAwake(dataDir, [{ id: 'rg', categoryId: 'regeneracja', startMin: 9 * 60, durationMin: 30, fixed: false }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-rg')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-rg').click()
      const centred = async (id: string) => {
        const box = (await page.getByTestId(id).boundingBox())!
        expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(60)
        expect(Math.abs(box.y + box.height / 2 - 450)).toBeLessThan(140)
      }
      const rdBefore = readFileSync(join(dataDir, 'rd.json'), 'utf8')
      // Wariant – Esc first: nothing changes.
      await page.getByTestId('block-variant').selectOption({ label: '+ Nowa…' })
      await expect(page.getByTestId('new-variant')).toBeVisible()
      await centred('new-variant')
      await page.getByTestId('new-variant-name').fill('Nie zapisuj')
      await page.keyboard.press('Escape')
      // The first Esc in a field with typed text gives the text back (as in every field of the app); the next closes the window.
      const stillOpen = await page.getByTestId('new-variant').count()
      test.info().annotations.push({ type: 'okno po pierwszym Esc', description: String(stillOpen) })
      if (stillOpen) await page.keyboard.press('Escape')
      await expect(page.getByTestId('new-variant')).toHaveCount(0)
      await page.waitForTimeout(800)
      expect(readFileSync(join(dataDir, 'rd.json'), 'utf8')).toBe(rdBefore)
      expect(blocksOn(dataDir, today)[0]!.variantId ?? null).toBeNull()
      // Wariant – saved: chosen in the block at once.
      await page.getByTestId('block-variant').selectOption({ label: '+ Nowa…' })
      await page.getByTestId('new-variant-name').fill('Kąpiel')
      await page.getByTestId('new-variant-name').press('Tab')
      await shot(page, 'U4-1-okno-wariant')
      await page.getByTestId('new-thing-save').click()
      await expect(page.getByTestId('new-variant')).toHaveCount(0)
      await expect(page.getByTestId('block-variant').locator('option:checked')).toHaveText('Kąpiel', { timeout: 15_000 })
      await expect.poll(() => blocksOn(dataDir, today)[0]!.variantId ?? null, { timeout: 15_000 }).not.toBeNull()
      // Podkategoria – saved: chosen in the block at once.
      await page.getByTestId('block-category').selectOption({ label: '+ Nowa…' })
      await expect(page.getByTestId('new-category')).toBeVisible()
      await centred('new-category')
      await page.getByTestId('new-category-name').fill('Ogród')
      await page.getByTestId('new-category-name').press('Tab')
      await shot(page, 'U4-2-okno-podkategoria')
      await page.getByTestId('new-thing-save').click()
      await expect(page.getByTestId('new-category')).toHaveCount(0)
      await expect(page.getByTestId('block-category').locator('option:checked')).toHaveText('Ogród', { timeout: 15_000 })
      await expect.poll(() => blocksOn(dataDir, today)[0]!.categoryId, { timeout: 15_000 }).not.toBe('regeneracja')
      await shot(page, 'U4-3-wybrane-w-bloku')
      // Visible in the settings.
      await page.getByTestId('block-editor-close').click()
      await page.getByTestId('nav-settings').click()
      const ogrod = page.getByLabel('Ogród: głowa')
      await ogrod.scrollIntoViewIfNeeded()
      await expect(ogrod).toBeVisible({ timeout: 15_000 })
      await shot(page, 'U4-4-ustawienia')
      expect(readFileSync(join(dataDir, 'rd.json'), 'utf8')).toContain('Kąpiel')
      const regen = page.locator('[data-testid="category-row"][data-category="regeneracja"]')
      await regen.getByTestId('category-more').click()
      await regen.scrollIntoViewIfNeeded()
      const kapiel = await regen.locator('input').evaluateAll((els) => els.some((e) => (e as HTMLInputElement).value === 'Kąpiel'))
      test.info().annotations.push({ type: 'Kąpiel w wierszu Regeneracja', description: String(kapiel) })
      await shot(page, 'U4-5-ustawienia-wariant')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('U8: plik ze starym oznaczeniem („tag”: secondShift) otwiera się bez błędu, panel bloku pracy bez „Oznaczenie”, pole zostaje w pliku po edycji; kreator bez kroku „Druga zmiana”', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = tmp('u8')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'ds', categoryId: 'sesja', startMin: 20 * 60, durationMin: 60, fixed: true, origin: 'user', tag: 'secondShift' },
      { id: 'wa', categoryId: 'analiza', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user', tag: 'weeklyAnalysis', waitUntilMin: 15 * 60 }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-ds')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-wa')).toBeVisible()
      await page.getByTestId('block-wa').click()
      const editor = page.getByTestId('block-editor')
      await expect(editor).toBeVisible()
      await expect(editor).not.toContainText('Oznaczenie')
      await expect(editor).not.toContainText('Druga zmiana')
      await shot(page, 'U8-1-panel-pracy-bez-oznaczenia')
      await page.getByTestId('block-duration').fill('90')
      await page.getByTestId('block-duration').press('Enter')
      await expect.poll(() => rawDay(dataDir, today)!.blocks!.find((b) => b.id === 'wa')!.durationMin, { timeout: 15_000 }).toBe(90)
      expect(rawDay(dataDir, today)!.blocks!.find((b) => b.id === 'wa')).toMatchObject({ tag: 'weeklyAnalysis', waitUntilMin: 15 * 60 })
      await page.getByTestId('block-editor-close').click()
      await page.getByTestId('block-ds').click()
      await expect(page.getByTestId('block-editor')).not.toContainText('Oznaczenie')
      await shot(page, 'U8-2-wieczorna-sesja')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
  // The wizard: no step „Druga zmiana”.
  const oneDrive = tmp('u8-onedrive')
  const w = await launch({ env: { OneDrive: oneDrive } })
  try {
    await withMainLog(w.userData, async () => {
      const { page } = w
      await expect(page.getByTestId('wizard')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('wizard-first').click()
      const seen: string[] = []
      for (let i = 0; i < 20; i++) {
        const step = ((await page.getByTestId('wizard-step').textContent()) ?? '').trim()
        const body = ((await page.getByTestId('wizard-step-body').textContent().catch(() => '')) ?? '').slice(0, 2000)
        seen.push(step)
        expect(body).not.toContain('Druga zmiana')
        expect(body).not.toContain('Oznaczenie')
        if (step.includes('Ten komputer')) break
        const next = page.getByTestId('wizard-next')
        if (!(await next.isEnabled())) break
        await next.click()
        await expect(page.getByTestId('wizard-step')).not.toHaveText(step)
      }
      test.info().annotations.push({ type: 'kroki kreatora', description: seen.join(' | ') })
      expect(seen.join(' ')).not.toMatch(/[Dd]ruga zmiana/)
      expect(seen.length).toBeGreaterThan(10)
    })
  } finally {
    await w.app.close()
  }
  expect(existsSync(dataDir)).toBe(true)
})
