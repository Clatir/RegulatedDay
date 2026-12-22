// Machine acceptance RD-pc09: RE4 – „Zmieni N bloków” przy koszcie podkategorii rutyn i koszcie rutyny (D514).
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { recordsIn, shot, SHOTS, write } from './helpers'

test('RE4 „Zmieni N bloków”: koszt podkategorii pomija bloki z rutyną z kosztem i z własnym kosztem; koszt rutyny – tylko jej bloki bez własnego', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-re4-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  const own = { head: 1, emotions: 1, senses: 1, body: 1 }
  write(dataDir, paths.day(tomorrow), {
    schema: 1, date: tomorrow, dayType: 'zwykly', sessions: { londyn: 'no', ny: 'no' }, wakeMin: 12 * 60,
    blocks: [
      { id: 'r1', categoryId: 'rutyny', startMin: 17 * 60, durationMin: 30, fixed: false, routine: 'poranek' },
      { id: 'r2', categoryId: 'rutyny', startMin: 18 * 60, durationMin: 30, fixed: false, routine: 'wieczor' },
      { id: 'r3', categoryId: 'rutyny', startMin: 19 * 60, durationMin: 30, fixed: false },
      { id: 'r4', categoryId: 'rutyny', startMin: 20 * 60, durationMin: 30, fixed: false, routine: 'poranek', costs: own }
    ]
  })
  mkdirSync(join(dataDir, 'routines'), { recursive: true })
  writeFileSync(join(dataDir, 'routines', 'poranek.json'), JSON.stringify({ schema: 1, id: 'poranek', name: 'Poranek', archived: false, normal: [{ id: 'a', name: 'Prysznic', min: 10 }], worse: [], costs: { head: 4, emotions: 0, senses: 1, body: 0 } }))
  writeFileSync(join(dataDir, 'routines', 'wieczor.json'), JSON.stringify({ schema: 1, id: 'wieczor', name: 'Wieczór', archived: false, normal: [{ id: 'b', name: 'Mycie', min: 10 }], worse: [], costs: null }))
  // Blocks of „rutyny” in the templates (they count too): without a routine with a cost and without an own cost.
  const tplRutyny = recordsIn(dataDir, 'templates').flatMap((t) => Object.values((t.versions ?? {}) as Record<string, { blocks: Array<Record<string, unknown>> }>).flatMap((v) => v.blocks.filter((b) => b.categoryId === 'rutyny')))
  const out: Record<string, unknown> = { templateRutynyBlocks: tplRutyny.map((b) => ({ id: b.id, routine: b.routine ?? null, costs: b.costs ?? null })) }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-r3')).toBeVisible({ timeout: 30_000 })
      // ✎ of the subcategory from r3 – the head's cost +1.
      await openBlock(page.getByTestId('block-r3'))
      await page.getByTestId('edit-category').click()
      const cat = page.getByTestId('edit-category-window')
      await expect(cat).toBeVisible()
      const head = cat.getByTestId('new-cost-head')
      const was = Number(await head.inputValue())
      await head.fill(String(was + 1))
      await head.press('Tab')
      await expect(cat.getByTestId('edit-scope')).toContainText(/Zmieni/)
      out.categoryScope = await cat.getByTestId('edit-scope').textContent()
      out.categoryDetail = await cat.getByTestId('edit-scope-detail').textContent().catch(() => null)
      await shot(page, 'RE4-01-koszt-podkategorii')
      await page.getByTestId('new-thing-cancel').click()
      await page.keyboard.press('Escape')
      // ✎ of the routine from r1 – its cost.
      await openBlock(page.getByTestId('block-r1'))
      await page.getByTestId('edit-routine').click()
      const rt = page.getByTestId('edit-routine-window')
      await rt.getByTestId('routine-cost').click()
      await page.getByTestId('cost-pop-head-plus').click()
      await page.keyboard.press('Escape')
      await expect(rt.getByTestId('edit-scope')).toContainText(/Zmieni/)
      out.routineScope = await rt.getByTestId('edit-scope').textContent()
      out.routineDetail = await rt.getByTestId('edit-scope-detail').textContent().catch(() => null)
      await shot(page, 'RE4-02-koszt-rutyny')
      await page.getByTestId('new-thing-cancel').click()
    })
    expect(errors).toEqual([])
  } finally {
    writeFileSync(join(SHOTS, 'RE4-wyniki.json'), JSON.stringify(out, null, 2))
    await app.close()
  }
})
