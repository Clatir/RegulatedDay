/**
 * RD-pc15 – N16.8: a template with parallel blocks → „Zastosuj do…” (three days): a free day – both at the first's hour, side by side; a day where
 * the first collides – the second out too („obok pominiętego”); a day with the group's first block already in the plan – the second comes beside it.
 */
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { templateBlockId } from '../../../../src/shared/engine/createDay'
import { templateJson } from '../../../../src/shared/model/defaults'
import { planBlock, type Template } from '../../../../src/shared/model/plan'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { block, dotted, fileOf, plAt, shot, tmp, write } from './helpers'

const NOW = plAt('2027-02-10', 15)
const TODAY = '2027-02-10'
const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
const tpl: Template = {
  id: 'rownolegle',
  name: 'Równoległe',
  dayType: 'zwykly',
  weekdays: [7],
  archived: false,
  versions: [
    {
      from: '2026-01-01',
      budgetMin: null,
      maxMin: null,
      blocks: [
        planBlock({ id: 'p1', categoryId: 'inne', startMin: 19 * 60, durationMin: 60, name: 'Pierwszy', origin: 'template' }),
        planBlock({ id: 'p2', categoryId: 'inne', startMin: 19 * 60, durationMin: 30, name: 'Obok', origin: 'template', alongside: 'p1' })
      ]
    }
  ]
}

test('N16.8: bloki równoległe szablonu – „Zastosuj do…”', async () => {
  const dir = tmp('n168')
  seedAwake(dir, [], { at: NOW })
  write(dir, paths.record('template', tpl.id), templateJson(tpl))
  const [d1, d2, d3] = [1, 2, 3].map((n) => addDays(TODAY, n))
  const id = (d: string, b: string) => templateBlockId(d, 'rownolegle', b)
  write(dir, paths.day(d1), { schema: 1, date: d1, dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [] })
  write(dir, paths.day(d2), { schema: 1, date: d2, dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [block('moj', 19 * 60 + 40, 20, 'Mój')] })
  write(dir, paths.day(d3), {
    schema: 1,
    date: d3,
    dayType: 'zwykly',
    sessions: NO_SESSIONS,
    blocks: [{ id: id(d3, 'p1'), categoryId: 'inne', startMin: 19 * 60, durationMin: 60, fixed: false, name: 'Pierwszy', origin: 'template', sourceId: 'p1' }, block('moj3', 19 * 60 + 40, 20, 'Mój 3')]
  })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').filter({ hasText: 'Równoległe' }).click()
      await expect(page.getByTestId('template-name')).toHaveValue('Równoległe')
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-pick').click()
      const dialog = page.getByTestId('template-apply-days')
      await dialog.getByTestId('template-apply-days-from').fill(dotted(d1))
      await dialog.getByTestId('template-apply-days-to').fill(dotted(d3))
      await expect(dialog.getByTestId('template-apply-days-count')).toContainText('Wybrane: 3 dni')
      await dialog.getByTestId('template-apply-days-ok').click()
      const mode = page.getByTestId('template-apply-mode')
      if (await mode.isVisible({ timeout: 5000 }).catch(() => false)) {
        console.log('N16.8 question:', (await mode.innerText()).replace(/\n/g, ' | '))
        await page.getByTestId('template-apply-fill').click()
      }
      const line = page.getByTestId('group-line-template')
      await expect(line).toBeVisible({ timeout: 20_000 })
      const text = await line.innerText()
      console.log('N16.8 line:', text)
      await shot(page, 'N16.8-1-linia')
      const plan = (d: string) => {
        const f = fileOf(dir, d)
        return f.blocks.filter((b) => !f.cancelled.includes(b.id))
      }
      await expect.poll(() => plan(d1).length, { timeout: 15_000 }).toBe(2)
      const p1 = plan(d1).find((b) => b.id === id(d1, 'p1'))
      const p2 = plan(d1).find((b) => b.id === id(d1, 'p2'))
      console.log('N16.8 d1:', JSON.stringify(plan(d1).map((b) => ({ id: b.id, s: b.startMin, al: b.alongside }))))
      console.log('N16.8 d2:', JSON.stringify(plan(d2).map((b) => ({ id: b.id, s: b.startMin, al: b.alongside }))))
      console.log('N16.8 d3:', JSON.stringify(plan(d3).map((b) => ({ id: b.id, s: b.startMin, al: b.alongside }))))
      expect(p1?.startMin).toBe(19 * 60)
      expect(p2?.alongside).toBe(id(d1, 'p1'))
      expect(plan(d2).map((b) => b.id)).toEqual(['moj'])
      expect(text).toContain('obok pominiętego')
      const p23 = plan(d3).find((b) => b.id === id(d3, 'p2'))
      expect(p23?.alongside).toBe(id(d3, 'p1'))

      // On the axis of „Tydzień”: the two blocks of d1 side by side at 19:00.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const a = page.getByTestId(`week-block-${d1}-${id(d1, 'p1')}`)
      const b = page.getByTestId(`week-block-${d1}-${id(d1, 'p2')}`)
      await a.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const ba = await a.boundingBox()
      const bb = await b.boundingBox()
      console.log('N16.8 boxes:', JSON.stringify(ba), JSON.stringify(bb))
      expect(Math.abs((ba?.y ?? 0) - (bb?.y ?? 99))).toBeLessThan(3)
      expect(Math.abs((ba?.x ?? 0) - (bb?.x ?? 0))).toBeGreaterThan(5)
      await shot(page, 'N16.8-2-tydzien-obok')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
