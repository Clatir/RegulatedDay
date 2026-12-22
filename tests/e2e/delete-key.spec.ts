/**
 * Del i „+ Nowa…” (D462, D463). Del usuwa zaznaczony element z „Cofnij”; jeden blok albo jedna sprawa – od razu (D1079), dwa i więcej bloków
 * – po pytaniu „Usunąć 2 bloki?” (Enter – Usuń, Esc – Anuluj): blok w „Dziś” (klik w kafelek), blok otwarty z „Tygodnia” (klik w niego zaznacza go w „Dziś”), wiersz w „Sprawach”; w polu
 * tekstowym Del kasuje tekst i nic więcej; przycisk „Usuń” działa jak dotąd (od razu). „+ Nowa…” na liście „Rutyna” w panelu
 * bloku otwiera okno na środku z nazwą i krokami z czasem; „Zapisz” tworzy rutynę, blok ją dostaje z długością i pokazuje jej
 * kroki (D480: bez kopii – kroki rutyny, D473).
 */
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { dayFileFrom } from '../../src/shared/model/plan'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

const blocksOn = (dir: string, date: string) => {
  try {
    return dayFileFrom(JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')), date).blocks
  } catch {
    return []
  }
}
const ids = (dir: string, date: string) => blocksOn(dir, date).map((b) => b.id)

const BLOCKS = [
  { id: 'k1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false },
  { id: 'k2', categoryId: 'inne', startMin: 12 * 60, durationMin: 30, fixed: false, name: 'Drugi' }
]

test('Dziś (D462, D1079): Del na jednym bloku usuwa od razu z „Cofnij”, na dwóch pyta (Esc zostawia, Enter usuwa); w polu tekstu Del kasuje tekst; przycisk „Usuń” działa od razu', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-del-today-'))
  const { today } = seedAwake(dataDir, BLOCKS)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-k2')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-k2').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      // D1079: one block – at once, no window; „Cofnij” brings it back.
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await expect.poll(() => ids(dataDir, today), { timeout: 15_000 }).toEqual(['k1'])
      await expect(page.getByTestId('block-k2')).toHaveCount(0)
      await page.getByTestId('toast-action').click()
      await expect.poll(() => ids(dataDir, today), { timeout: 15_000 }).toEqual(['k1', 'k2'])

      // Two selected (Ctrl+click): the window as before – Esc leaves everything, a second Del and Enter remove both, „Cofnij” brings them back.
      await page.getByTestId('block-k1').click()
      await page.getByTestId('block-k2').click({ modifiers: ['Control'] })
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toContainText('Usunąć 2 bloki?')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      expect(ids(dataDir, today)).toEqual(['k1', 'k2'])
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask-yes')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect.poll(() => ids(dataDir, today), { timeout: 15_000 }).toEqual([])
      // A group says it in the line of the axis, with its own „Cofnij”.
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => ids(dataDir, today), { timeout: 15_000 }).toEqual(['k1', 'k2'])

      // In a field Del only erases text: the panel's name field.
      await page.getByTestId('block-k2').click()
      const name = page.getByTestId('block-name')
      await name.click()
      await page.keyboard.press('End')
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)

      // „Usuń” works as before – at once, no question.
      await page.getByTestId('block-k1').click()
      await page.getByTestId('block-remove').click()
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await expect.poll(() => ids(dataDir, today), { timeout: 15_000 }).toEqual(['k2'])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Dziś (D1079, ZG8): jeden blok zaznaczony Ctrl+klikiem (bez panelu) – Del usuwa od razu, bez pytania, z „Cofnij”', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-del-today-ctrl-'))
  const { today } = seedAwake(dataDir, BLOCKS)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const k2 = page.getByTestId('block-k2')
      await expect(k2).toBeVisible({ timeout: 30_000 })
      await k2.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await k2.click({ modifiers: ['Control'] })
      await expect(k2).toHaveAttribute('data-marked', 'true')
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      // Before: nothing happened (no question, the block stayed in the day's file).
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await expect.poll(() => ids(dataDir, today), { timeout: 15_000 }).toEqual(['k1'])
      await expect(k2).toHaveCount(0)
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => ids(dataDir, today), { timeout: 15_000 }).toEqual(['k1', 'k2'])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Tydzień (D462, D1079): klik w blok otwiera jego dzień z blokiem zaznaczonym – Del usuwa od razu', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-del-week-'))
  const { today } = seedAwake(dataDir, BLOCKS)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-k1')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId(`week-block-${today}-k1`).click()
      await expect(page.getByTestId('today')).toBeVisible()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.getByTestId('block-k1')).toHaveAttribute('data-selected', 'true')
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await expect.poll(() => ids(dataDir, today), { timeout: 15_000 }).toEqual(['k2'])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Sprawy (D462, D1079): klik w wiersz zaznacza go, Del usuwa od razu z „Cofnij”; Del w polu notatki kasuje tekst', async () => {
  const { app, page, userData, errors } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      await page.getByTestId('nav-requests').click()
      for (let i = 0; i < 2; i++) await page.getByTestId('request-new').click()
      await expect(page.getByTestId('case-row')).toHaveCount(2)
      const note = page.getByTestId('request-note').first()
      await note.fill('spacer')
      await note.press('Enter')
      // Enter commits and leaves the field; it shows the text again once the save is back. The cursor is put in the field by
      // hand: `press` on a field without the focus puts it at the start (Playwright), so Del took the first letter whenever
      // the save was back in time – „pacer” after „Cofnij”, or a second question (a request's name carries its note).
      await expect(note).toHaveValue('spacer')
      await note.click()
      await page.keyboard.press('Home')
      await page.keyboard.press('Delete')
      // Del erases the letter after the cursor and asks nothing; Esc gives the saved text back.
      await expect(note).toHaveValue('pacer')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(note).toHaveValue('spacer')
      // A click on the row (its edge, beside the fields) selects it.
      await page.getByTestId('case-row').first().click({ position: { x: 4, y: 4 } })
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await expect(page.getByTestId('case-row')).toHaveCount(1)
      await page.getByTestId('toast-action').click()
      await expect(page.getByTestId('case-row')).toHaveCount(2)
      await expect(page.getByTestId('request-note').first()).toHaveValue('spacer')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„+ Nowa…” (D463): lista „Rutyna” w panelu bloku otwiera okno na środku; „Zapisz” tworzy rutynę z krokami, blok ją dostaje z długością i pokazuje jej kroki (D480 – bez kopii); Esc nic nie zmienia', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-new-routine-'))
  const { today } = seedAwake(dataDir, [{ id: 'r1', categoryId: 'rutyny', startMin: 8 * 60, durationMin: 20, fixed: false }])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-r1')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-r1').click()
      const routine = page.getByTestId('block-routine')
      await routine.selectOption({ label: '+ Nowa…' })
      const dialog = page.getByTestId('new-routine')
      await expect(dialog).toBeVisible()
      // In the middle of the screen (the window is 1280 × 900).
      const box = (await dialog.boundingBox())!
      expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(60)
      expect(Math.abs(box.y + box.height / 2 - 450)).toBeLessThan(120)
      // Esc: nothing changed, nothing saved.
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      expect(blocksOn(dataDir, today)[0]!.routine ?? null).toBeNull()
      await expect(routine).toHaveValue('-')

      await routine.selectOption({ label: '+ Nowa…' })
      await page.getByTestId('new-routine-name').fill('Wieczór')
      await page.getByTestId('new-routine-name').press('Tab')
      await dialog.getByLabel('Krok 1').fill('Woda')
      await dialog.getByLabel('Czas kroku 1').fill('10')
      await dialog.getByLabel('Czas kroku 1').press('Tab')
      await page.getByTestId('new-thing-save').click()
      await expect(dialog).toHaveCount(0)
      await expect.poll(() => blocksOn(dataDir, today)[0]!.routine ?? null, { timeout: 15_000 }).not.toBeNull()
      const files = readdirSync(join(dataDir, 'routines')).filter((n) => n.endsWith('.json'))
      expect(files).toHaveLength(1)
      const saved = JSON.parse(readFileSync(join(dataDir, 'routines', files[0]!), 'utf8')) as { id: string; name: string; normal: Array<{ name: string; min: number }> }
      expect(saved.name).toBe('Wieczór')
      expect(saved.normal.map((s) => [s.name, s.min])).toEqual([['Woda', 10]])
      const block = blocksOn(dataDir, today)[0]!
      expect(block.routine).toBe(saved.id)
      expect(block.durationMin).toBe(10)
      // D480: the steps are never copied – the block shows the routine's (D473).
      expect(block.steps ?? []).toEqual([])
      await expect(page.getByTestId('block-steps').getByTestId('step-title')).toHaveValue('Woda')
      await expect(routine).toHaveValue(saved.id)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Rutyny (D462): klik w rutynę na liście zaznacza ją, Del pyta i usuwa z „Cofnij”; Del w polu nazwy kasuje tekst', async () => {
  const { app, page, userData, errors } = await launch({ data: true })
  try {
    await withMainLog(userData, async () => {
      await page.getByTestId('nav-routines').click()
      await page.getByTestId('routine-new').click()
      await expect(page.getByTestId('routine-item')).toHaveCount(1)
      const name = page.getByTestId('routine-name')
      await name.click()
      await page.keyboard.press('End')
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await page.getByTestId('routine-item').click()
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toContainText('Usunąć „Nowa rutyna”?')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('routine-item')).toHaveCount(0)
      await page.getByTestId('toast-action').click()
      await expect(page.getByTestId('routine-item')).toHaveCount(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
