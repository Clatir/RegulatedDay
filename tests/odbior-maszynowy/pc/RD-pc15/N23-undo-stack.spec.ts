/**
 * RD-pc15 – N23.1–N23.3: the window's stack of „Cofnij” in „Dziś”, with the messages gone before the keys. Clock: Wednesday 10.02.2027 08:00.
 */
import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { fileOf, key, plAt, shot, tmp } from './helpers'

const NOW = plAt('2027-02-10', 8)
const TODAY = '2027-02-10'
const BLOCKS = [
  { id: 'k1', categoryId: 'inne', startMin: 10 * 60, durationMin: 30, fixed: false, name: 'Pierwszy' },
  { id: 'k2', categoryId: 'inne', startMin: 12 * 60, durationMin: 30, fixed: false, name: 'Drugi' },
  { id: 'k3', categoryId: 'inne', startMin: 14 * 60, durationMin: 30, fixed: false, name: 'Trzeci' }
]

test('N23.1 + N23.2 + N23.3: Ctrl+Z po kolei po zniknięciu dymków, Ctrl+Y i Ctrl+Shift+Z, zmiana w międzyczasie, Ctrl+Z w polu', async () => {
  const dir = tmp('n23')
  seedAwake(dir, BLOCKS, { at: NOW })
  const ids = () => fileOf(dir, TODAY).blocks.map((b) => b.id).sort()
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  const toasts = page.locator('[role="status"]')
  const stackToasts = toasts.filter({ hasText: /Cofnięto|Ponowiono/ })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-k3')).toBeVisible({ timeout: 60_000 })
      const names = ['Pierwszy', 'Drugi', 'Trzeci']
      for (const [i, id] of ['k1', 'k2', 'k3'].entries()) {
        await page.getByTestId(`block-${id}`).click()
        await page.getByTestId('block-remove').click()
        await expect(toasts.filter({ hasText: `Usunięty: ${names[i]}` })).toBeVisible({ timeout: 15_000 })
      }
      await expect.poll(ids, { timeout: 15_000 }).toEqual([])
      // Wait until every message is gone.
      await expect(toasts.filter({ hasText: 'Usunięty' })).toHaveCount(0, { timeout: 60_000 })
      await shot(page, 'N23.1-0-po-usunieciu-bez-dymkow')
      const said = async (text: string) => {
        const msg = toasts.filter({ hasText: text })
        await expect(msg).toBeVisible({ timeout: 15_000 })
        await expect(msg.getByTestId('toast-action')).toBeEnabled()
        return msg
      }
      const order: string[][] = [['k3'], ['k2', 'k3'], ['k1', 'k2', 'k3']]
      for (const [i, n] of ['Trzeci', 'Drugi', 'Pierwszy'].entries()) {
        await key(page, 'Control+KeyZ')
        await expect.poll(ids, { timeout: 15_000 }).toEqual(order[i])
        const msg = await said(`Cofnięto: Usunięty: ${n}`)
        await expect(msg.getByTestId('toast-action')).toHaveText('Ponów')
        // One message of the stack at a time.
        await expect(stackToasts).toHaveCount(1)
        console.log(`N23.1 step ${i + 1}:`, (await msg.innerText()).replace(/\n/g, ' | '))
        if (i === 0) await shot(page, 'N23.1-1-pierwsze-ctrl-z')
      }
      await shot(page, 'N23.1-2-trzy-wrocily')

      // N23.2: Ctrl+Y then Ctrl+Shift+Z – the two taken back last removed again.
      await key(page, 'Control+KeyY')
      await expect.poll(ids, { timeout: 15_000 }).toEqual(['k2', 'k3'])
      let msg = await said('Ponowiono: Usunięty: Pierwszy')
      await expect(msg.getByTestId('toast-action')).toHaveText('Cofnij')
      await key(page, 'Control+Shift+KeyZ')
      await expect.poll(ids, { timeout: 15_000 }).toEqual(['k3'])
      msg = await said('Ponowiono: Usunięty: Drugi')
      await expect(stackToasts).toHaveCount(1)
      console.log('N23.2:', (await msg.innerText()).replace(/\n/g, ' | '))
      await shot(page, 'N23.2-1-ponowiono')
      // Its „Cofnij” brings the block back.
      await msg.getByTestId('toast-action').click()
      await expect.poll(ids, { timeout: 15_000 }).toEqual(['k2', 'k3'])
      await expect(page.getByTestId('block-k2')).toBeVisible()
      await shot(page, 'N23.2-2-cofnij-z-dymka')

      // N23.3: the block taken back now is k2; rename it in the panel, click beside, Ctrl+Y.
      await page.getByTestId('block-k2').click()
      await page.getByTestId('block-name').fill('Drugi zmieniony')
      // A click beside: on the empty heading area of the page.
      await page.mouse.click(5, 5)
      await expect.poll(() => fileOf(dir, TODAY).blocks.find((b) => b.id === 'k2')?.name, { timeout: 15_000 }).toBe('Drugi zmieniony')
      await key(page, 'Control+KeyY')
      const refused = page.getByText(/Nie ponowiono – od cofnięcia to się zmieniło/)
      const redoneK2 = toasts.filter({ hasText: /^Ponowiono/ })
      await page.waitForTimeout(1500)
      console.log('N23.3 after Ctrl+Y: refused visible', await refused.isVisible(), 'toasts', JSON.stringify(await toasts.allInnerTexts()))
      await shot(page, 'N23.3-1-nie-ponowiono')
      // Which redo is next depends on the stack: after the toast's „Cofnij” (the redo of „Drugi” taken back), Ctrl+Y redoes „Drugi”'s removal.
      await expect(refused).toBeVisible({ timeout: 15_000 })
      expect(await redoneK2.count()).toBe(0)
      expect(ids()).toEqual(['k2', 'k3'])
      expect(fileOf(dir, TODAY).blocks.find((b) => b.id === 'k2')?.name).toBe('Drugi zmieniony')

      // The name field: Ctrl+Z undoes only the typing in it.
      await page.getByTestId('block-k2').click()
      const field = page.getByTestId('block-name')
      await expect(field).toHaveValue('Drugi zmieniony')
      await field.click()
      await field.press('End')
      await page.keyboard.type(' X')
      await expect(field).toHaveValue('Drugi zmieniony X')
      await page.keyboard.press('Control+KeyZ')
      await page.waitForTimeout(1000)
      const v = await field.inputValue()
      console.log('N23.3 field after Ctrl+Z:', JSON.stringify(v), 'toasts', JSON.stringify(await toasts.allInnerTexts()))
      await shot(page, 'N23.3-2-ctrl-z-w-polu')
      expect(v).not.toBe('Drugi zmieniony X')
      expect(v.startsWith('Drugi')).toBe(true)
      expect(ids()).toEqual(['k2', 'k3'])
      await expect(toasts.filter({ hasText: /^Cofnięto/ })).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
