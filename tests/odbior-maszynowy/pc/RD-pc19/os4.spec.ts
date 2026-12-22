// RD-pc19: 1.55.0-OS.4 – the block beside starts by itself at its hour (besideStart), „Cofnij” in the bar's line, not again after pause and resume.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { logOf, pause, shot } from './helpers'

test('1.55.0-OS.4: blok obok zaczyna się sam o swojej godzinie, „Cofnij” w pasku, nie wraca po pauzie i wznowieniu', async () => {
  test.setTimeout(1_500_000)
  const at = runDayAt(9 * 60) - 5_000
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc19-os4-'))
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'x', categoryId: 'inne', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'X' },
      { id: 'y', categoryId: 'inne', startMin: 9 * 60 + 15, durationMin: 30, fixed: false, origin: 'user', name: 'Obok', alongside: 'x', besideOf: 'x', besideMin: 15, besideStart: 9 * 60 + 15 }
    ],
    { at }
  )
  // One run from 8:59:55 – „X” started at its hour, then a real wait to 9:15 (the app's clock flows in real time).
  const starts = () => logOf(dataDir, today).filter((e) => e.k === 'block.start')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-x')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-x'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await pause(3000)
      console.log('OS.4 log po starcie X:', JSON.stringify(logOf(dataDir, today).map((e) => [e.k, e.block ?? '', e.at ? new Date(e.at).toISOString() : '', e.rule ?? e.how ?? ''])))
      expect(starts().map((e) => e.block)).toEqual(['x'])
      await shot(page, '1.55.0-OS.4-00-o-9-00-tylko-x')
      const main = page.getByTestId('bar-main')
      console.log('OS.4 pasek przed 9:15:', (await main.innerText()).replace(/\n/g, ' | '))
      await shot(page, '1.55.0-OS.4-01-przed-9-15')
      // At 9:15 the block beside starts by itself (the log), the bar's „Zrobione automatycznie” (under „⋯”) says so with „Cofnij”.
      await expect.poll(() => starts().filter((e) => e.block === 'y').length, { timeout: 1_100_000, intervals: [5000] }).toBe(1)
      const yStart = starts().find((e) => e.block === 'y')!
      console.log('OS.4 start Obok:', JSON.stringify(yStart), new Date(yStart.at).toISOString())
      console.log('OS.4 pasek po 9:15:', (await main.innerText()).replace(/\n/g, ' | '))
      await main.getByTestId('bar-group-more').click()
      const autos = main.getByTestId('bar-autos')
      await expect(autos).toContainText('Obok zaczęty o 09:15 (w grupie, o swojej godzinie)', { timeout: 15_000 })
      console.log('OS.4 Zrobione automatycznie:', (await autos.innerText()).replace(/\n/g, ' | '))
      await shot(page, '1.55.0-OS.4-02-o-9-15-linia')
      // „Cofnij” in the line.
      await autos.getByTestId('bar-auto-undo').first().click()
      await pause(2000)
      console.log('OS.4 po Cofnij log:', JSON.stringify(starts()))
      expect(starts().some((e) => e.block === 'y')).toBe(false)
      console.log('OS.4 pasek po Cofnij:', (await main.innerText()).replace(/\n/g, ' | '))
      if ((await main.getByTestId('bar-more-actions').count()) > 0) await main.getByTestId('bar-group-more').click()
      // Pause and resume „X” – „Obok” does not start again by itself.
      await main.getByTestId('bar-pause').click()
      await pause(2000)
      console.log('OS.4 pasek w pauzie:', (await main.innerText()).replace(/\n/g, ' | '))
      await main.getByRole('button', { name: /Wznów/ }).first().click()
      await pause(70_000)
      console.log('OS.4 pasek po wznowieniu (70 s):', (await main.innerText()).replace(/\n/g, ' | '))
      console.log('OS.4 log końcowy:', JSON.stringify(logOf(dataDir, today).map((e) => [e.k, e.block ?? e.ids ?? '', e.rule ?? ''])))
      expect(starts().some((e) => JSON.stringify(e).includes('"y"'))).toBe(false)
      await shot(page, '1.55.0-OS.4-03-po-wznowieniu')
    })
    console.log('errors:', errors)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
