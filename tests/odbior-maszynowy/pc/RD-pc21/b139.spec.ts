// Machine acceptance RD-pc21 – 1.39.0-B.1 (D667, D693, D699: regeneration at the computer ends at 0:00) and B.2 (D671: the tile and panel of a request block).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { newRequest } from '../../../../src/shared/model/requests'
import { placeLogical } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { hm, logged, seedLog, shot, startEv, tmp } from './helpers'

test('1.39.0-B.1 regeneracja przy komputerze (gra) kończy się sama o 0:00 – „Skończono · Cofnij”, bez „Dalej?”', async () => {
  test.setTimeout(240_000)
  const at = runDayAt()
  const dataDir = tmp('b1')
  // Started 14:55 for 6 min: its 0:00 at 15:01, a minute after the app's clock starts.
  const { today } = seedAwake(dataDir, [{ id: 'g', categoryId: 'regeneracja', variantId: 'gra', startMin: hm(14, 55), durationMin: 6, fixed: false, origin: 'user' }], { at })
  seedLog(dataDir, today, [startEv('g', placeLogical(today, hm(14, 55)), { durationMin: 6, categoryId: 'regeneracja', variantId: 'gra' })])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-g')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-countdown')).toBeVisible({ timeout: 30_000 })
      const idle = await app.evaluate(({ powerMonitor }) => powerMonitor.getSystemIdleTime())
      test.info().annotations.push({ type: 'idle-s', description: String(idle) })
      await shot(bar, '1.39.0-B.1-1-przed-zerem')
      // Up to 2.5 min after the zero: the line „Skończono: …” (it stands 10 s), or the question.
      const line = bar.locator('[data-testid^="bar-line-"]', { hasText: 'Skończono' })
      const question = async () => ((await bar.getByTestId('bar-question').textContent({ timeout: 200 }).catch(() => '')) ?? '').trim()
      const deadline = Date.now() + 150_000
      while (Date.now() < deadline && (await line.count()) === 0 && !(await question()).includes('Dalej?')) await page.waitForTimeout(300)
      const end = () => logged(dataDir, today).find((e) => e.k === 'block.end' && e.block === 'g') ?? null
      test.info().annotations.push({ type: 'outcome', description: `line=${await line.count()} text=${(await line.first().textContent().catch(() => '')) ?? ''} question=${await question()} end=${JSON.stringify(end())}` })
      await shot(bar, '1.39.0-B.1-2-skonczono')
      await expect(line).toHaveCount(1)
      await expect(line).toContainText('Skończono: Gra')
      expect(await question()).not.toContain('Dalej?')
      expect(end()).toMatchObject({ done: true, rule: 'regenPlan' })
      // „Cofnij”: the regeneration goes on and asks „Dalej?”.
      await line.getByRole('button', { name: 'Cofnij' }).click()
      await expect.poll(() => logged(dataDir, today).some((e) => e.k === 'undo'), { timeout: 15_000 }).toBe(true)
      await expect.poll(question, { timeout: 60_000 }).toContain('Dalej?')
      await shot(bar, '1.39.0-B.1-3-po-cofnij-dalej')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.39.0-B.2 blok prośby: kafelek „Prośba: <osoba> – <notatka>” ucięty, dwie – „Prośby: <osoby>”, panel – lista', async () => {
  const at = runDayAt()
  const dataDir = tmp('b2')
  const long = 'kupić mleko i chleb – ten pełnotłusty, a w drodze powrotnej odebrać paczkę z paczkomatu przy szkole i oddać książki do biblioteki miejskiej'
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'q1', categoryId: 'prosby', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', requests: ['r1'] },
      { id: 'q2', categoryId: 'prosby', startMin: hm(17), durationMin: 30, fixed: false, origin: 'user', requests: ['r2', 'r3'] }
    ],
    { at }
  )
  const rdFile = join(dataDir, 'rd.json')
  const rd = JSON.parse(readFileSync(rdFile, 'utf8')) as Record<string, unknown>
  rd.people = [{ id: 'p1', name: 'Mama' }, { id: 'p2', name: 'Tata' }]
  writeFileSync(rdFile, JSON.stringify(rd, null, 2))
  mkdirSync(join(dataDir, 'requests'), { recursive: true })
  const put = (id: string, person: string, note: string, est: number | null, block: string) =>
    writeFileSync(join(dataDir, 'requests', `${id}.json`), JSON.stringify({ ...newRequest(id, at - 60_000, { person, estimateMin: est, note }), state: 'planned', day: today, block, list: 'today', listDay: today }))
  put('r1', 'p1', long, 20, 'q1')
  put('r2', 'p1', 'zadzwonić do cioci', 10, 'q2')
  put('r3', 'p2', 'naprawić kran', null, 'q2')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      const t1 = page.getByTestId('block-q1')
      await expect(t1).toBeVisible({ timeout: 30_000 })
      await t1.scrollIntoViewIfNeeded()
      await expect(t1).toContainText('Prośba: Mama – kupić mleko')
      await expect(page.getByTestId('block-q2')).toContainText('Prośby: Mama, Tata')
      // The text stays inside the tile.
      const fit = await t1.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const spill = [...el.querySelectorAll('*')].filter((c) => {
          const r = c.getBoundingClientRect()
          const s = getComputedStyle(c)
          return r.width > 0 && r.right > box.right + 1 && s.overflow !== 'hidden' && !(c.closest('[style*="overflow"], .truncate, .overflow-hidden') && c.closest('.truncate, .overflow-hidden') !== null)
        })
        return { tile: Math.round(box.width), spill: spill.length, clip: [...el.querySelectorAll('.truncate')].some((c) => (c as HTMLElement).scrollWidth > (c as HTMLElement).clientWidth) }
      })
      test.info().annotations.push({ type: 'fit', description: JSON.stringify(fit) })
      expect(fit.spill).toBe(0)
      await shot(page, '1.39.0-B.2-1-kafelki')
      await openBlock(t1)
      const list = page.getByTestId('block-requests')
      await expect(list).toBeVisible({ timeout: 15_000 })
      await expect(list).toContainText('Mama')
      await expect(list).toContainText(long)
      await expect(list).toContainText('20 min')
      await shot(page, '1.39.0-B.2-2-panel-jednej')
      await page.keyboard.press('Escape')
      await openBlock(page.getByTestId('block-q2'))
      await expect(list).toContainText('zadzwonić do cioci')
      await expect(list).toContainText('naprawić kran')
      await expect(list).toContainText('bez szacunku')
      test.info().annotations.push({ type: 'list2', description: (await list.textContent()) ?? '' })
      await shot(page, '1.39.0-B.2-3-panel-dwoch')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
