// RD-pc19: 1.52.0-ZD.3 – „Wszystkie zrobione (N)” in the ritual's „Sprawy:” line, the exception „Wraca na listę” first, „Cofnij”.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { newTask } from '../../../../src/shared/model/requests'
import { logicalDayOf, logicalMinuteOf } from '../../../../src/shared/time/day'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { setRitualFrom, shot, SHOTS } from './helpers'

type Json = Record<string, unknown>
const putRecord = (dir: string, raw: Json): void => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${raw.id as string}.json`), JSON.stringify(raw))
}
const record = (dir: string, id: string): Json => JSON.parse(readFileSync(join(dir, 'requests', `${id}.json`), 'utf8')) as Json

test('1.52.0-ZD.3: „Wszystkie zrobione (N)”, wyjątek „Wraca na listę” i „Cofnij”', async () => {
  const now = runDayAt()
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const at = (min: number) => Math.floor(min / 5) * 5
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc19-tasks-'))
  const ids = ['t1', 't2', 't3']
  const { today } = seedAwake(
    dataDir,
    ids.map((id, i) => ({ id: `b${i + 1}`, categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: at(nowMin - 230 + i * 60), durationMin: 45, fixed: false, origin: 'user', name: `Blok ${id}`, task: id })),
    { at: now }
  )
  setRitualFrom(dataDir, today)
  ids.forEach((id, i) => putRecord(dataDir, { ...newTask(id, now - 10_000 + i, today, { title: `Zadanie ${id}`, estimateMin: 45, list: 'today' } as never)!, day: today, block: `b${i + 1}` }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-b1')).toBeVisible({ timeout: 30_000 })
      // The three blocks ran by the plan (the same as „Potwierdź minione wg planu”).
      const r = await page.evaluate((d) => window.rd.confirmPast(d, ['b1', 'b2', 'b3']), today)
      console.log('ZD.3 confirmPast:', JSON.stringify(r))
      await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 30_000 })
      if ((await page.getByTestId('ritual-cases').count()) === 0) await page.getByTestId('ritual-unfold').click()
      const part = page.getByTestId('ritual-cases')
      await expect(part.getByTestId('ritual-task-question')).toHaveCount(3, { timeout: 15_000 })
      await expect(part.getByTestId('ritual-tasks-all-done')).toHaveText('Wszystkie zrobione (3)')
      console.log('ZD.3 linia Sprawy:', (await part.innerText()).replace(/\n/g, ' | '))
      await part.screenshot({ path: join(SHOTS, '1.52.0-ZD.3-01-pytania.png') })
      // The exception first.
      await part.locator('[data-task="t1"]').getByTestId('ritual-task-back').click()
      await expect(part.getByTestId('ritual-task-question')).toHaveCount(2, { timeout: 15_000 })
      await expect(part.getByTestId('ritual-tasks-all-done')).toHaveText('Wszystkie zrobione (2)')
      await part.getByTestId('ritual-tasks-all-done').click()
      const toast = page.getByTestId('toast').filter({ hasText: 'zadania zrobione' })
      await expect(toast).toHaveCount(1, { timeout: 15_000 })
      console.log('ZD.3 dymek:', await toast.innerText())
      await expect(toast).toContainText('2 zadania zrobione')
      await expect(part.getByTestId('ritual-task-question')).toHaveCount(0)
      expect(record(dataDir, 't2').list).toBe('done')
      expect(record(dataDir, 't3').list).toBe('done')
      expect(record(dataDir, 't1').list).not.toBe('done')
      console.log('ZD.3 t1 po „Wraca na listę”:', JSON.stringify({ list: record(dataDir, 't1').list, block: record(dataDir, 't1').block }))
      await shot(page, '1.52.0-ZD.3-02-po-wszystkie-zrobione')
      // „Cofnij”: the questions back.
      await toast.getByTestId('toast-action').click()
      await expect(part.getByTestId('ritual-task-question')).toHaveCount(2, { timeout: 15_000 })
      expect(record(dataDir, 't2').list).not.toBe('done')
      expect(record(dataDir, 't3').list).not.toBe('done')
      expect(record(dataDir, 't1').list).not.toBe('done')
      await part.screenshot({ path: join(SHOTS, '1.52.0-ZD.3-03-po-cofnij.png') })
      // From two questions only: one answered – the button goes.
      await part.locator('[data-task="t2"]').getByTestId('ritual-task-done').click()
      await expect(part.getByTestId('ritual-task-question')).toHaveCount(1, { timeout: 15_000 })
      await expect(part.getByTestId('ritual-tasks-all-done')).toHaveCount(0)
    })
    console.log('errors:', errors)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
