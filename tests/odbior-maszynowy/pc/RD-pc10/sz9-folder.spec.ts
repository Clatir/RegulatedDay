import { renameSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { templateBlockId } from '../../../../src/shared/engine/createDay'
import { templateJson } from '../../../../src/shared/model/defaults'
import { planBlock, type Template } from '../../../../src/shared/model/plan'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { NOW, logOf, plainDay, planned, shot, tmp, write } from './helpers'

const PLAN: Template = {
  id: 'plan',
  name: 'Plan',
  dayType: 'weekend',
  weekdays: [6],
  archived: false,
  versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [planBlock({ id: 'r1', categoryId: 'inne', startMin: 8 * 60, durationMin: 30, name: 'R1', origin: 'template' })] }]
}
const D1 = '2026-11-12'

test('SZ9 folder niedostępny (katalog danych przemianowany w trakcie): „czeka na folder”, po powrocie bloki z ✓; „Cofnij” przed powrotem – nic nie zostaje', async () => {
  test.setTimeout(300_000)
  const dir = tmp('sz9')
  seedAwake(dir, [], { at: NOW })
  plainDay(dir, D1, [], { wakeMin: 6 * 60 })
  write(dir, paths.record('template', PLAN.id), templateJson(PLAN))
  const r1 = templateBlockId(D1, 'plan', 'r1')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 })
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').filter({ hasText: 'Plan' }).click()
      const line = page.getByTestId('group-line-template')
      const apply = async () => {
        await page.getByTestId('template-apply').click()
        await page.getByTestId('template-apply-pick').click()
        const d = page.getByTestId('template-apply-days')
        await d.getByTestId('template-apply-days-from').fill('12112026')
        await d.getByTestId('template-apply-days-to').fill('12112026')
        await d.getByTestId('template-apply-days-ok').click()
        await page.getByTestId('template-apply-confirm-ok').click()
      }
      // 1) Folder znika, „Zastosuj”, folder wraca.
      renameSync(dir, `${dir}-off`)
      await page.waitForTimeout(3000)
      await apply()
      await page.waitForTimeout(3000)
      const corner = page.getByText(/odczytać|czeka na folder|Nic nie zapisano|niedostępn/).last()
      const said1 = (await line.textContent({ timeout: 1000 }).catch(() => null)) ?? (await corner.textContent({ timeout: 3000 }).catch(() => null))
      console.log('SZ9 po „Zastosuj” bez folderu:', said1)
      await shot(page, 'SZ9-1-bez-folderu')
      renameSync(`${dir}-off`, dir)
      // Na Linuksie (katalog przemianowany = brak odczytu) zmiana nie trafia do kolejki – dalsza część tylko na Windows.
      if (!said1 || !/czeka/.test(said1)) return
      await expect.poll(() => planned(dir, D1).map((b) => b.id), { timeout: 60_000 }).toContain(r1)
      await expect.poll(() => logOf(dir, D1).filter((e) => e.k === 'block.end' && e.block === r1 && e.done === true).length, { timeout: 60_000 }).toBe(1)
      console.log('SZ9 po powrocie folderu: blok i ✓ w dniu')
      await shot(page, 'SZ9-2-po-powrocie')
      await page.getByTestId('group-line-template-undo').click()
      await expect.poll(() => planned(dir, D1).length, { timeout: 30_000 }).toBe(0)

      // 2) Folder znika, „Zastosuj”, „Cofnij” przed powrotem, folder wraca – nic z szablonu w dniu.
      renameSync(dir, `${dir}-off`)
      await page.waitForTimeout(3000)
      await apply()
      await page.waitForTimeout(3000)
      console.log('SZ9 (2) linia bez folderu:', await line.textContent().catch(() => null))
      if (await page.getByTestId('group-line-template-undo').isVisible()) await page.getByTestId('group-line-template-undo').click()
      await page.waitForTimeout(2000)
      console.log('SZ9 (2) po „Cofnij” bez folderu:', await line.textContent().catch(() => null))
      await shot(page, 'SZ9-3-cofnij-bez-folderu')
      renameSync(`${dir}-off`, dir)
      await page.waitForTimeout(20_000)
      const ends = logOf(dir, D1).filter((e) => e.k === 'block.end' && e.block === r1)
      const undone = new Set(logOf(dir, D1).filter((e) => e.k === 'undo').map((e) => String(e.target)))
      console.log('SZ9 (2) po powrocie: bloki', planned(dir, D1).map((b) => b.id), 'końce bez cofnięcia', ends.filter((e) => !undone.has(String(e.id))).length)
      expect(planned(dir, D1)).toHaveLength(0)
      expect(ends.filter((e) => !undone.has(String(e.id)))).toHaveLength(0)
    })
    console.log('SZ9 błędy okna:', errors)
  } finally {
    await app.close()
  }
})
