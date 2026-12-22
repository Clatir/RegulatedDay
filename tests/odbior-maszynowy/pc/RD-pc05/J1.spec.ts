// RD-pc05 · J1.1: the length of a not begun block by its edge – „Dziś” and „Szablony”; a session has no handle; a click opens the block.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { defaultTemplates, SETUP_FROM, templateJson } from '../../../../src/shared/model/defaults'
import { planBlock } from '../../../../src/shared/model/plan'
import { paths } from '../../../../src/shared/data/paths'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot } from './shot'

async function dragEdge(page: Page, tile: Locator, edge: 'top' | 'end', dy: number, hint?: (p: Page) => Promise<void>): Promise<void> {
  await tile.scrollIntoViewIfNeeded()
  const r = (await tile.boundingBox())!
  const x = r.x + 40
  const y = edge === 'end' ? r.y + r.height - 3 : r.y + 3
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + dy / 2, { steps: 4 })
  await page.mouse.move(x, y + dy, { steps: 4 })
  if (hint) await hint(page)
  await page.mouse.up()
}

test('J1.1 krawędź niezaczętego bloku w „Dziś” i „Szablonach”: podpowiedź, co 5 min, pole „Długość”; sesja bez uchwytu; klik otwiera', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc05-j11-'))
  const { dayFile } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'Raport' },
      { id: 'ny', categoryId: 'sesja', startMin: 15 * 60 + 30, durationMin: 60, fixed: true, origin: 'session', source: 'ny' }
    ],
    { at }
  )
  const ordinary = defaultTemplates().find((t) => t.id === 'zwykly')!
  const tplFile = join(dataDir, paths.record('template', 'zwykly'))
  writeFileSync(tplFile, JSON.stringify(templateJson({ ...ordinary, versions: [{ from: SETUP_FROM, blocks: [planBlock({ id: 't1', categoryId: 'inne', startMin: 18 * 60, durationMin: 60, origin: 'template' })], budgetMin: null, maxMin: null }] })))
  const saved = (id: string) => (JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; startMin: number; durationMin: number }> }).blocks.find((b) => b.id === id)!
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const a = page.getByTestId('block-a')
      await expect(a).toBeVisible({ timeout: 60_000 })
      await expect(page.getByTestId('block-a-edge-end')).toBeAttached()
      await expect(page.getByTestId('block-a-edge-top')).toBeAttached()
      // The session (fixed): no handle.
      await expect(page.getByTestId('block-ny')).toBeVisible()
      await expect(page.getByTestId('block-ny-edge-end')).toHaveCount(0)
      await expect(page.getByTestId('block-ny-edge-top')).toHaveCount(0)
      // Bottom edge down ~30 min (1.1 px a minute): the hint „10:00–11:30 · 1 h 30 min” while held.
      let hintText = ''
      await dragEdge(page, a, 'end', 33, async (p) => {
        await expect(p.getByTestId('edge-hint')).toBeVisible()
        await expect(a).toHaveClass(/cursor-ns-resize/)
        hintText = (await p.getByTestId('edge-hint').textContent()) ?? ''
        await shot(p, 'J1.1-01-dzis-podpowiedz-dolna-krawedz')
      })
      console.log('podpowiedź:', hintText)
      expect(hintText).toContain('10:00–11:30')
      expect(hintText).toContain('1 h 30 min')
      await expect.poll(() => [saved('a').startMin, saved('a').durationMin]).toEqual([600, 90])
      // Top edge up ~30 min: the start earlier, the same end.
      await dragEdge(page, a, 'top', -33)
      await expect.poll(() => [saved('a').startMin, saved('a').durationMin]).toEqual([570, 120])
      // A click without a move opens the block; its „Długość” says the new length; nothing changes.
      await openBlock(a)
      await expect(page.getByTestId('block-editor')).toBeVisible()
      const length = await page.getByTestId('block-duration').inputValue()
      console.log('pole Długość:', length)
      expect(length.replace(/\s/g, '')).toMatch(/^(2h|2h0?0?(min)?|120(min)?)$/)
      await shot(page, 'J1.1-02-dzis-panel-dlugosc')
      expect([saved('a').startMin, saved('a').durationMin]).toEqual([570, 120])
      await page.keyboard.press('Escape')

      // „Szablony”: the template's block with its hour – the same edges.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      const axis = page.getByTestId('template-timeline')
      const t1 = axis.getByTestId('block-t1')
      await expect(t1).toBeVisible({ timeout: 20_000 })
      await expect(axis.getByTestId('block-t1-edge-end')).toBeAttached()
      let tHint = ''
      await dragEdge(page, t1, 'end', 33, async (p) => {
        await expect(p.getByTestId('edge-hint')).toBeVisible()
        tHint = (await p.getByTestId('edge-hint').textContent()) ?? ''
        await shot(p, 'J1.1-03-szablon-podpowiedz')
      })
      console.log('podpowiedź szablonu:', tHint)
      expect(tHint).toContain('18:00–19:30')
      type Raw = { versions: Record<string, { blocks: Array<{ id: string; startMin: number; durationMin: number }> }> }
      const tBlock = () => {
        const v = (JSON.parse(readFileSync(tplFile, 'utf8')) as Raw).versions
        const last = Object.keys(v).sort().at(-1)!
        return v[last]!.blocks.find((b) => b.id === 't1')!
      }
      await expect.poll(() => [tBlock().startMin, tBlock().durationMin]).toEqual([1080, 90])
      await shot(page, 'J1.1-04-szablon-po-zmianie')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('J1.2 trwający blok: tylko dolna krawędź; za granicą podpowiedź „Przedłuż +N”, pasek „Potwierdź · Anuluj” przy bloku', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc05-j12-'))
  seedAwake(dataDir, [{ id: 'p', categoryId: 'inne', startMin: 15 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Praca' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const tile = page.getByTestId('block-p')
      await expect(tile).toBeVisible({ timeout: 60_000 })
      const appNow = await app.evaluate(() => Date.now())
      await page.evaluate((a) => window.rd.logEvents([{ k: 'boundary.approve', day: a.day, boundary: a.boundary, auto: false }]), { day: logicalDayOf(appNow), boundary: Math.round((appNow + 45 * 60_000) / 60_000) * 60_000 })
      await openBlock(tile)
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 20_000 })
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('block-p-edge-end')).toBeAttached()
      await expect(page.getByTestId('block-p-edge-top')).toHaveCount(0)
      const edge = page.getByTestId('block-p-edge-end')
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await edge.hover()
      const r = (await edge.boundingBox())!
      await page.mouse.down()
      await page.mouse.move(r.x + r.width / 2, r.y + 33, { steps: 4 })
      await page.mouse.move(r.x + r.width / 2, r.y + 66, { steps: 4 })
      await expect(page.getByTestId('edge-hint')).toContainText('Przedłuż +')
      console.log('podpowiedź za granicą:', await page.getByTestId('edge-hint').textContent())
      await shot(page, 'J1.2-01-podpowiedz-za-granica')
      await page.mouse.up()
      const confirm = page.getByTestId('resize-confirm')
      await expect(confirm).toBeVisible()
      console.log('pasek potwierdzenia:', await confirm.textContent())
      // The bar stands by the block's new end, not in an empty place of the axis.
      const cb = (await confirm.boundingBox())!
      const tb = (await tile.boundingBox())!
      console.log('pasek', JSON.stringify(cb), 'kafel', JSON.stringify(tb))
      expect(Math.abs(cb.y - (tb.y + tb.height))).toBeLessThan(80)
      await shot(page, 'J1.2-02-potwierdz-anuluj')
      await page.getByTestId('resize-confirm-no').click()
      await expect(confirm).toBeHidden()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
