// RD-pc18: 1.64.0-SS.8 (template keeps the block's own „sam” and „Regeneracja po bloku”) and 1.64.0-SS.9 („Cofnij” after „Pomiń” of the check-in).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { templateBlockId } from '../../../../src/shared/engine/createDay'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { logOf, shot, tmpData } from './helpers'

type Version = { blocks: Array<Record<string, unknown>> }
const versionsOf = (dir: string) => {
  try {
    return (JSON.parse(readFileSync(join(dir, paths.record('template', 'zwykly')), 'utf8')).versions ?? {}) as Record<string, Version>
  } catch {
    return {} as Record<string, Version>
  }
}

test('1.64.0-SS.8 – „Zapisz jako szablon” zachowuje własne „Zaczyna i kończy się sam” i „Regenerację po bloku”', async () => {
  const dataDir = tmpData('ss8')
  const { today, dayFile } = seedAwake(dataDir, [
    { id: 'a', categoryId: 'inne', startMin: 18 * 60, durationMin: 60, fixed: false, name: 'Samoczynny E2E', autoStart: true, regenAfter: 'always' },
    { id: 'b', categoryId: 'posilek', startMin: 20 * 60, durationMin: 30, fixed: false, name: 'Bez samego E2E', autoStart: false, regenAfter: 'never' }
  ])
  writeFileSync(dayFile, JSON.stringify({ ...JSON.parse(readFileSync(dayFile, 'utf8')), wakeMin: 6 * 60 }, null, 2))
  const tomorrow = addDays(today, 1)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-menu').click()
      await page.getByTestId('day-save-template').click()
      await expect(page.getByTestId('save-template')).toBeVisible()
      await page.getByTestId('save-template-apply').click()
      await expect(page.getByTestId('group-line-today')).toContainText('Zapisano 2 bloki w szablonie')
      await expect.poll(() => Object.keys(versionsOf(dataDir)).includes(tomorrow), { timeout: 15_000 }).toBe(true)
      const made = versionsOf(dataDir)[tomorrow]!.blocks.filter((b) => /E2E/.test(String(b.name)))
      console.log('template blocks', JSON.stringify(made.map((b) => ({ name: b.name, autoStart: b.autoStart, autoEnd: b.autoEnd, regenAfter: b.regenAfter }))))
      expect(made.map((b) => [b.name, b.autoStart, b.regenAfter])).toEqual([
        ['Samoczynny E2E', true, 'always'],
        ['Bez samego E2E', false, 'never']
      ])
      // Used: tomorrow's day made by the template – its block editor shows the block's own settings.
      await page.getByTestId('day-next').click()
      const tileA = page.getByTestId(`block-${templateBlockId(tomorrow, 'zwykly', String(made[0]!.id))}`)
      await expect(tileA).toBeVisible({ timeout: 30_000 })
      await tileA.click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      const editor = page.getByTestId('block-editor')
      console.log('editor A:', (await editor.textContent())?.replace(/\s+/g, ' ').slice(0, 900))
      await shot(page, '1.64.0-SS.8-01-szablon-blok-a')
      await page.keyboard.press('Escape')
      const tileB = page.getByTestId(`block-${templateBlockId(tomorrow, 'zwykly', String(made[1]!.id))}`)
      await tileB.click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      console.log('editor B:', (await page.getByTestId('block-editor').textContent())?.replace(/\s+/g, ' ').slice(0, 900))
      await shot(page, '1.64.0-SS.8-02-szablon-blok-b')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.64.0-SS.9 – „Cofnij” po „Pomiń” w check-inie przywraca pytania', async () => {
  const dataDir = tmpData('ss9')
  const { today } = seedAwake(dataDir, [])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      if (await page.getByTestId('side-b').isVisible()) await page.getByTestId('side-b-done').click()
      await page.getByTestId('goals-skip').click()
      await page.getByTestId('checkin-unfold').click()
      await shot(page, '1.64.0-SS.9-01-checkin')
      await page.getByTestId('checkin-skip').click()
      const said = page.locator('[data-toast] [role="status"]').filter({ hasText: 'Pominięto pytania o objawy.' })
      await expect(said).toHaveCount(1)
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'question.answer' && String(e.question).startsWith('checkin')).length).toBe(1)
      await expect(page.getByTestId('checkin-skip')).toHaveCount(0)
      await shot(page, '1.64.0-SS.9-02-pominieto')
      await said.getByTestId('toast-action').click()
      // The check-in is back and can be answered; the log's mark taken back.
      await expect(page.locator('[data-testid="checkin-unfold"], [data-testid="checkin-skip"]').first()).toBeVisible({ timeout: 15_000 })
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'question.answer' && String(e.question).startsWith('checkin')).length).toBe(0)
      if (await page.getByTestId('checkin-unfold').isVisible()) await page.getByTestId('checkin-unfold').click()
      await expect(page.getByTestId('checkin-skip')).toBeVisible()
      console.log('checkin after undo:', (await page.getByTestId('morning-plan').textContent())?.replace(/\s+/g, ' ').slice(0, 500))
      await shot(page, '1.64.0-SS.9-03-po-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
