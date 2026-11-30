/**
 * N23 (D635–D639): the window's stack of „Cofnij”. Three blocks removed in „Dziś” (each with its message „Usunięty: … · Cofnij”, gone after
 * its 10 s or not – it does not matter): Ctrl+Z three times brings them back one after another, Ctrl+Y twice removes again the two taken back
 * last – the day's file says so after each key. A redo whose block changed since (its name typed in the panel) writes nothing and says so.
 */
import { mkdtempSync, readFileSync } from 'node:fs'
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
const ids = (dir: string, date: string) => blocksOn(dir, date).map((b) => b.id).sort()

const BLOCKS = [
  { id: 'k1', categoryId: 'inne', startMin: 10 * 60, durationMin: 30, fixed: false, name: 'Pierwszy' },
  { id: 'k2', categoryId: 'inne', startMin: 12 * 60, durationMin: 30, fixed: false, name: 'Drugi' },
  { id: 'k3', categoryId: 'inne', startMin: 14 * 60, durationMin: 30, fixed: false, name: 'Trzeci' }
]

test('Dziś (N23): trzy usunięcia cofnięte po kolei Ctrl+Z, dwa ponowione Ctrl+Y – plik dnia po każdym klawiszu; ponowienie po zmianie bloku – komunikat, nic nie zapisane', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-undo-stack-'))
  const { today } = seedAwake(dataDir, BLOCKS)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  const file = () => ids(dataDir, today)
  // The keys are the page's only outside a text field: the focus leaves whatever it is in.
  const key = async (k: string) => {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press(k)
  }
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-k3')).toBeVisible({ timeout: 30_000 })
      // Three changes, each with its own „Cofnij”.
      const left = [['k2', 'k3'], ['k3'], []]
      const names = ['Pierwszy', 'Drugi', 'Trzeci']
      for (const [i, id] of ['k1', 'k2', 'k3'].entries()) {
        await page.getByTestId(`block-${id}`).click()
        await page.getByTestId('block-remove').click()
        await expect.poll(file, { timeout: 15_000 }).toEqual(left[i])
        // The change is on the stack once its message is shown (the file is written a moment before the window hears the answer).
        await expect(page.locator('[role="status"]', { hasText: `Usunięty: ${names[i]}` })).toBeVisible({ timeout: 15_000 })
      }
      // Back one after another: the newest first. One step at a time – the next key only once the step said what it did (its message, its
      // button no longer off): a key pressed while a step runs does nothing (T2825).
      const said = async (text: string) => {
        const msg = page.locator('[role="status"]', { hasText: text })
        await expect(msg).toBeVisible({ timeout: 15_000 })
        await expect(msg.getByTestId('toast-action')).toBeEnabled()
      }
      await key('Control+KeyZ')
      await expect.poll(file, { timeout: 15_000 }).toEqual(['k3'])
      await said('Cofnięto: Usunięty: Trzeci')
      await key('Control+KeyZ')
      await expect.poll(file, { timeout: 15_000 }).toEqual(['k2', 'k3'])
      await said('Cofnięto: Usunięty: Drugi')
      await key('Control+KeyZ')
      await expect.poll(file, { timeout: 15_000 }).toEqual(['k1', 'k2', 'k3'])
      await said('Cofnięto: Usunięty: Pierwszy')
      await expect(page.getByTestId('toast-action')).toHaveText('Ponów')
      // Done again: the one taken back last first.
      await key('Control+KeyY')
      await expect.poll(file, { timeout: 15_000 }).toEqual(['k2', 'k3'])
      await said('Ponowiono: Usunięty: Pierwszy')
      await key('Control+Shift+KeyZ')
      await expect.poll(file, { timeout: 15_000 }).toEqual(['k3'])
      await said('Ponowiono: Usunięty: Drugi')
      await expect(page.getByTestId('block-k2')).toHaveCount(0)

      // The redo taken back again (Ctrl+Z), then the block changed in the panel: the next Ctrl+Y finds it changed and writes nothing.
      await key('Control+KeyZ')
      await expect.poll(file, { timeout: 15_000 }).toEqual(['k2', 'k3'])
      await said('Cofnięto: Usunięty: Drugi')
      await page.getByTestId('block-k2').click()
      await page.getByTestId('block-name').fill('Drugi zmieniony')
      await page.getByTestId('block-name').press('Enter')
      await expect.poll(() => blocksOn(dataDir, today).find((b) => b.id === 'k2')?.name, { timeout: 15_000 }).toBe('Drugi zmieniony')
      await key('Control+KeyY')
      await expect(page.getByText('Nie ponowiono – od cofnięcia to się zmieniło; zostaje tak, jak jest teraz.')).toBeVisible({ timeout: 15_000 })
      expect(file()).toEqual(['k2', 'k3'])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
