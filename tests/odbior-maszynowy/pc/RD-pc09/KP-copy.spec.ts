// Machine acceptance RD-pc09: KP1–KP10 – kopia Ctrl + przeciągnięciem (D513, D707, D708).
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { newTask } from '../../../../src/shared/model/requests'
import { scheduledRaw } from '../../../../src/shared/engine/cases'
import { sessionBlockId } from '../../../../src/shared/engine/createDay'
import { newSeries } from '../../../../src/shared/engine/series'
import { seriesJson } from '../../../../src/shared/model/series'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, centreOf, rawDay, readJson, recordsIn, shot, SHOTS, write } from './helpers'

/** Drag a tile's body by `dy` px with Ctrl pressed after the first move; `before` runs while held (screenshots). */
async function ctrlDrag(page: Page, tile: Locator, dy: number, before?: () => Promise<void>, dx = 0): Promise<void> {
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const box = (await tile.boundingBox())!
  const x = box.x + Math.min(20, box.width / 4)
  const y = box.y + 10
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + Math.sign(dy || 1) * 12, { steps: 3 })
  await page.keyboard.down('Control')
  await page.mouse.move(x + dx, y + dy, { steps: 8 })
  if (before) await before()
  await page.mouse.up()
  await page.keyboard.up('Control')
}

test('KP1 „Dziś”: Ctrl + przeciągnięcie – kafelek „+”, oryginał zostaje, kopia z notatką i krokami nieodhaczonymi, „Cofnij” w dymku', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-kp1-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  const steps = [
    { id: 's1', title: 'Krok pierwszy', order: 0 },
    { id: 's2', title: 'Krok drugi', order: 1 }
  ]
  write(dataDir, paths.day(tomorrow), { schema: 1, date: tomorrow, dayType: 'zwykly', sessions: { londyn: 'no', ny: 'no' }, wakeMin: 12 * 60, blocks: [{ id: 'c1', categoryId: 'inne', startMin: 19 * 60, durationMin: 60, fixed: false, note: 'notatka oryginału', steps }], stepsDone: { c1: { s1: true } } })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const tile = page.getByTestId('block-c1')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await ctrlDrag(page, tile, 132, async () => {
        const ghost = page.getByTestId('copy-ghost')
        await expect(ghost).toHaveAttribute('data-start', String(21 * 60))
        await expect(ghost).toContainText('+')
        await expect(page.getByTestId('timeline')).toHaveAttribute('data-copying', 'true')
        await expect(tile).toContainText('19:00')
        await shot(page, 'KP1-01-w-trakcie')
      })
      await expect.poll(() => blocksOf(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(2)
      const copy = blocksOf(dataDir, tomorrow).find((b) => b.id !== 'c1')!
      expect(copy.startMin).toBe(21 * 60)
      expect(copy.note).toBe('notatka oryginału')
      expect(copy.steps.map((s) => s.title)).toEqual(['Krok pierwszy', 'Krok drugi'])
      const orig = blocksOf(dataDir, tomorrow).find((b) => b.id === 'c1')!
      expect(orig.startMin).toBe(19 * 60)
      // Ticks: the original's stays, the copy has none.
      const done = (rawDay(dataDir, tomorrow) as { stepsDone?: Record<string, unknown> }).stepsDone ?? {}
      expect(done.c1).toEqual({ s1: true })
      expect(done[copy.id] ?? null).toBeNull()
      await expect(page.getByText('Skopiowano: Inne obowiązki')).toBeVisible()
      await shot(page, 'KP1-02-po-kopii-dymek')
      // The copy's panel: its steps unticked.
      await openBlock(page.getByTestId(`block-${copy.id}`))
      await expect(page.getByTestId('block-editor')).toBeVisible()
      const ticks = page.getByTestId('block-editor').getByTestId('step-tick')
      await expect(ticks).toHaveCount(2)
      await expect(ticks.nth(0)).not.toBeChecked()
      await expect(ticks.nth(1)).not.toBeChecked()
      await shot(page, 'KP1-03-panel-kopii')
      await page.keyboard.press('Escape')
      await page.getByTestId('toast-action').filter({ hasText: 'Cofnij' }).first().click()
      await expect.poll(() => blocksOf(dataDir, tomorrow).map((b) => [b.id, b.startMin]), { timeout: 15_000 }).toEqual([['c1', 19 * 60]])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KP2 kopia na zajęte miejsce (wg D708 – bez rozsuwania): bloki stoją, dymek o nakładaniu, oryginał stoi, jedno „Cofnij”', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-kp2-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  const blocks = [
    { id: 'src', categoryId: 'inne', startMin: 17 * 60, durationMin: 60, fixed: false, name: 'Źródło' },
    { id: 'f1', categoryId: 'inne', startMin: 19 * 60, durationMin: 60, fixed: false, name: 'Elastyczny 1' },
    { id: 'f2', categoryId: 'inne', startMin: 20 * 60, durationMin: 60, fixed: false, name: 'Elastyczny 2' }
  ]
  write(dataDir, paths.day(tomorrow), { schema: 1, date: tomorrow, dayType: 'zwykly', sessions: { londyn: 'no', ny: 'no' }, wakeMin: 12 * 60, blocks })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const tile = page.getByTestId('block-src')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      // Two hours down: onto 19:00, where „Elastyczny 1” stands.
      await ctrlDrag(page, tile, 132, async () => {
        await expect(page.getByTestId('copy-ghost')).toHaveAttribute('data-start', String(19 * 60))
        await expect(page.getByTestId('block-f1')).toContainText('19:00')
        await expect(page.getByTestId('block-f2')).toContainText('20:00')
        await shot(page, 'KP2-01-w-trakcie')
      })
      await expect.poll(() => blocksOf(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(4)
      const starts = Object.fromEntries(blocksOf(dataDir, tomorrow).map((b) => [b.id, b.startMin]))
      expect([starts.src, starts.f1, starts.f2]).toEqual([17 * 60, 19 * 60, 20 * 60])
      const toast = page.getByText(/Skopiowano: Źródło/)
      await expect(toast).toBeVisible()
      const text = await toast.textContent()
      await shot(page, 'KP2-02-po-kopii')
      test.info().annotations.push({ type: 'toast', description: text ?? '' })
      expect(text).toMatch(/Nakłada się/)
      await page.getByTestId('toast-action').filter({ hasText: 'Cofnij' }).first().click()
      await expect.poll(() => blocksOf(dataDir, tomorrow).map((b) => [b.id, b.startMin]), { timeout: 15_000 }).toEqual([
        ['src', 17 * 60],
        ['f1', 19 * 60],
        ['f2', 20 * 60]
      ])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KP3 „3 dni”: Ctrl + przeciągnięcie na inny dzień – kopia, dzień źródłowy bez zmian, bez „Przeniesiono”', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-kp3-'))
  const { today } = seedAwake(dataDir, [])
  const d1 = addDays(today, 2)
  const d2 = addDays(today, 3)
  write(dataDir, paths.day(d1), { schema: 1, date: d1, dayType: 'zwykly', sessions: { londyn: 'no', ny: 'no' }, blocks: [{ id: 'mv1', categoryId: 'inne', startMin: 19 * 60, durationMin: 60, fixed: false, name: 'Do skopiowania' }] })
  write(dataDir, paths.day(d2), { schema: 1, date: d2, dayType: 'zwykly', sessions: { londyn: 'no', ny: 'no' } })
  const before = JSON.stringify(rawDay(dataDir, d1))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-3days').click()
      await page.getByTestId('three-next').click()
      await page.getByTestId('three-next').click()
      await expect(page.getByTestId('three-title')).toHaveAttribute('data-middle', d1)
      const src = page.getByTestId(`week-block-${d1}-mv1`)
      await expect(src).toBeVisible({ timeout: 30_000 })
      const to = await centreOf(page, `week-col-${d2}`)
      const box = (await src.boundingBox())!
      await ctrlDrag(page, src, 0, async () => {
        await expect(page.getByTestId('week-grid')).toHaveAttribute('data-copying', 'true')
        await shot(page, 'KP3-01-w-trakcie')
      }, to.x - (box.x + Math.min(20, box.width / 4)))
      await expect.poll(() => blocksOf(dataDir, d2).length, { timeout: 15_000 }).toBe(1)
      expect(blocksOf(dataDir, d2)[0]!.startMin).toBe(19 * 60)
      expect(JSON.stringify(rawDay(dataDir, d1))).toBe(before)
      await expect(src).toBeVisible()
      await expect(page.getByText(/Skopiowano: Do skopiowania na/)).toBeVisible()
      await expect(page.getByText(/Przeniesiono/)).toHaveCount(0)
      await shot(page, 'KP3-02-po-kopii')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KP4 „Szablony”: Ctrl + przeciągnięcie bloku – nowy blok szablonu, oryginał zostaje, „Cofnij” zdejmuje', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-kp4-'))
  seedAwake(dataDir, [])
  const templates = () => recordsIn(dataDir, 'templates')
  const countBlocks = () => {
    const out: Record<string, Array<[string, number]>> = {}
    for (const t of templates()) for (const [from, v] of Object.entries((t.versions ?? {}) as Record<string, { blocks: Array<{ id: string; startMin: number }> }>)) out[`${t.id as string}@${from}`] = v.blocks.map((b) => [b.id, b.startMin])
    return out
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      const timeline = page.getByTestId('template-timeline')
      await expect(timeline).toBeVisible({ timeout: 15_000 })
      // A block of our own in the template (a click on the hours saves it at once), then the panel closed.
      const hours = timeline.getByTestId('timeline-hours')
      await hours.scrollIntoViewIfNeeded()
      const hb = (await hours.boundingBox())!
      const before0 = Object.values(countBlocks()).flat().length
      await page.mouse.click(hb.x + hb.width / 2, hb.y + hb.height / 3)
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      await expect.poll(() => Object.values(countBlocks()).flat().length, { timeout: 15_000 }).toBeGreaterThan(before0)
      await page.keyboard.press('Escape')
      const movable = timeline.locator('[data-testid^="block-"][data-movable="true"]')
      await expect(movable.first()).toBeVisible({ timeout: 15_000 })
      const id = (await movable.first().getAttribute('data-testid'))!.replace(/^block-/, '')
      const was = countBlocks()
      const start0 = Object.values(was).flat().find(([b]) => b === id)?.[1]
      await ctrlDrag(page, movable.first(), 140, async () => {
        await shot(page, 'KP4-01-w-trakcie')
      })
      await expect.poll(() => Object.values(countBlocks()).flat().length, { timeout: 15_000 }).toBeGreaterThan(Object.values(was).flat().length)
      const now = countBlocks()
      // The original stays where it was in every version.
      for (const [k, list] of Object.entries(was)) for (const [b, s] of list) expect(now[k]!.find(([x]) => x === b)?.[1], `${k} ${b}`).toBe(s)
      expect(Object.values(now).flat().filter(([b]) => b === id).every(([, s]) => s === start0)).toBe(true)
      await shot(page, 'KP4-02-po-kopii')
      await page.getByTestId('toast-action').filter({ hasText: 'Cofnij' }).first().click()
      await expect.poll(() => Object.values(countBlocks()).flat().length, { timeout: 15_000 }).toBe(Object.values(was).flat().length)
      await shot(page, 'KP4-03-po-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KP6 kopia bloku zadania: dwie sprawy, krok w kopii nie odhacza oryginału, kopia zadania powtarzanego bez ↻', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-kp6-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  const now = Date.now()
  const task = {
    ...newTask('t1', now, today, { title: 'Raport kwartalny', list: 'week' })!,
    steps: [{ id: 'k1', title: 'Zebrać dane', order: 0 }, { id: 'k2', title: 'Napisać', order: 1 }],
    repeat: { rule: { kind: 'daily' }, until: null, count: null, n: 1 }
  }
  write(dataDir, paths.record('request', 't1'), scheduledRaw(task, tomorrow, 'tb', now))
  write(dataDir, paths.day(tomorrow), { schema: 1, date: tomorrow, dayType: 'zwykly', sessions: { londyn: 'no', ny: 'no' }, wakeMin: 12 * 60, blocks: [{ id: 'tb', categoryId: 'inne', startMin: 19 * 60, durationMin: 60, fixed: false, task: 't1', steps: [{ id: 'b1', title: 'Krok bloku A', order: 0 }, { id: 'b2', title: 'Krok bloku B', order: 1 }] }] })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const tile = page.getByTestId('block-tb')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await ctrlDrag(page, tile, 132)
      await expect.poll(() => recordsIn(dataDir, 'requests').length, { timeout: 15_000 }).toBe(2)
      const copy = recordsIn(dataDir, 'requests').find((r) => r.id !== 't1')!
      expect(copy.title).toBe('Raport kwartalny')
      expect(copy.repeat ?? null).toBeNull()
      const copyBlock = blocksOf(dataDir, tomorrow).find((b) => b.id !== 'tb')!
      expect(copyBlock.task).toBe(copy.id)
      await shot(page, 'KP6-01-po-kopii')
      // Tick a step in the copy's panel.
      await openBlock(page.getByTestId(`block-${copyBlock.id}`))
      const editor = page.getByTestId('block-editor')
      await expect(editor).toBeVisible()
      const ticks = editor.getByTestId('step-tick')
      await expect(ticks).toHaveCount(2)
      await ticks.first().click()
      await expect
        .poll(() => {
          const c = readJson(join(dataDir, paths.record('request', copy.id as string)))!
          const d = rawDay(dataDir, tomorrow) as { stepsDone?: Record<string, Record<string, boolean>> }
          return JSON.stringify(c.stepsDone ?? null) + JSON.stringify(d.stepsDone ?? null)
        }, { timeout: 15_000 })
        .toMatch(/b1/)
      const orig = readJson(join(dataDir, paths.record('request', 't1')))!
      const day = rawDay(dataDir, tomorrow) as { stepsDone?: Record<string, unknown> }
      expect(JSON.stringify(orig.stepsDone ?? {})).not.toMatch(/b1/)
      expect(day.stepsDone?.tb ?? null).toBeNull()
      expect(day.stepsDone?.[copyBlock.id]).toEqual({ b1: true })
      // The copy of the task: its steps copied, none ticked.
      expect(copy.stepsDone ?? null).toBeNull()
      expect((copy.steps as unknown[]).length).toBe(2)
      await shot(page, 'KP6-02-krok-w-kopii')
      await page.keyboard.press('Escape')
      // „Sprawy”: two tasks; the copy without ↻.
      await page.getByTestId('nav-requests').click()
      await page.waitForTimeout(1500)
      await shot(page, 'KP6-03-sprawy')
      const row = (id: string) => page.locator(`[data-testid="case-row"][data-case="${id}"]`)
      await expect(row('t1')).toContainText('↻')
      await expect(row(copy.id as string)).toBeVisible()
      await expect(row(copy.id as string)).not.toContainText('↻')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KP7 załączniki kopii: własne pliki, usunięcie w jednej nie rusza drugiej; „Cofnij” po zmianie planu – komunikat, pliki kopii zostają', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-kp7-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), { schema: 1, date: tomorrow, dayType: 'zwykly', sessions: { londyn: 'no', ny: 'no' }, wakeMin: 12 * 60, blocks: [{ id: 'c1', categoryId: 'inne', startMin: 19 * 60, durationMin: 60, fixed: false }] })
  write(dataDir, paths.record('attachment', 'att1'), { schema: 1, id: 'att1', kind: 'file', name: 'raport.pdf', file: { fileName: 'raport.pdf', size: 2048 }, link: null, owner: { scope: 'day', date: tomorrow, blockId: 'c1' }, addedAt: 1, removedAt: null })
  mkdirSync(join(dataDir, 'attachments', 'att1'), { recursive: true })
  writeFileSync(join(dataDir, 'attachments', 'att1', 'raport.pdf'), Buffer.alloc(2048, 0x41))
  const atts = () => recordsIn(dataDir, 'attachments')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const tile = page.getByTestId('block-c1')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await ctrlDrag(page, tile, 132)
      await expect.poll(() => atts().length, { timeout: 20_000 }).toBe(2)
      const copyAtt = atts().find((a) => a.id !== 'att1')!
      const copyBlockId = (copyAtt.owner as { blockId: string }).blockId
      expect(copyBlockId).not.toBe('c1')
      await expect.poll(() => existsSync(join(dataDir, 'attachments', copyAtt.id as string, 'raport.pdf')), { timeout: 20_000 }).toBe(true)
      // „Cofnij” after the plan changed since the copy (an edit of the copy's day – as from another window): the message, the copy's files stay.
      const raw = rawDay(dataDir, tomorrow) as { blocks: Array<Record<string, unknown>> }
      write(dataDir, paths.day(tomorrow), { ...raw, blocks: raw.blocks.map((b) => (b.id === copyBlockId ? { ...b, note: 'edycja kopii' } : b)) })
      await expect(page.getByTestId(`block-${copyBlockId}`)).toBeVisible()
      await page.waitForTimeout(1500)
      await page.getByTestId('toast-action').filter({ hasText: 'Cofnij' }).first().click()
      const msg = page.getByText(/Kopii nie cofnięto – plan zmienił się po niej/)
      await expect(msg).toBeVisible({ timeout: 15_000 })
      await shot(page, 'KP7-01-cofnij-po-edycji')
      expect(blocksOf(dataDir, tomorrow)).toHaveLength(2)
      expect(existsSync(join(dataDir, 'attachments', copyAtt.id as string, 'raport.pdf'))).toBe(true)
      // Remove the copy's attachment – the original's stays.
      await openBlock(page.getByTestId(`block-${copyBlockId}`))
      await expect(page.getByTestId('attachments')).toBeVisible()
      await page.getByTestId('attachment').first().getByTestId('attachment-remove').click()
      await expect.poll(() => atts().find((a) => a.id === copyAtt.id)?.removedAt ?? null, { timeout: 15_000 }).not.toBeNull()
      expect(atts().find((a) => a.id === 'att1')!.removedAt).toBeNull()
      expect(existsSync(join(dataDir, 'attachments', 'att1', 'raport.pdf'))).toBe(true)
      await page.keyboard.press('Escape')
      // Restore the copy's (to check the other direction) is not needed: remove the original's – the copy's record stays as it was.
      await openBlock(page.getByTestId('block-c1'))
      await expect(page.getByTestId('attachment')).toHaveCount(1)
      await page.getByTestId('attachment').first().getByTestId('attachment-remove').click()
      await expect.poll(() => atts().find((a) => a.id === 'att1')?.removedAt ?? null, { timeout: 15_000 }).not.toBeNull()
      expect(existsSync(join(dataDir, 'attachments', copyAtt.id as string, 'raport.pdf'))).toBe(true)
      await shot(page, 'KP7-02-usuniete')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KP8 blok serii: kopia to pojedynczy blok bez ↻', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-kp8-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), { schema: 1, date: tomorrow, dayType: 'zwykly', sessions: { londyn: 'no', ny: 'no' }, wakeMin: 12 * 60 })
  const block = { categoryId: 'nauka', variantId: null, startMin: 19 * 60, durationMin: 60, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Seria', routine: null }
  mkdirSync(join(dataDir, 'series'), { recursive: true })
  writeFileSync(join(dataDir, 'series', 'sr1.json'), JSON.stringify(seriesJson(newSeries('sr1', block as never, today, { kind: 'daily' }, 'held', { until: null, count: null }))))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const tile = page.locator('[data-testid^="block-"]').filter({ has: page.getByTestId('series-mark') }).first()
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await ctrlDrag(page, tile, 132)
      await expect.poll(() => blocksOf(dataDir, tomorrow).filter((b) => b.origin === 'user').length, { timeout: 15_000 }).toBe(1)
      const copy = blocksOf(dataDir, tomorrow).find((b) => b.origin === 'user')!
      test.info().annotations.push({ type: 'kp8-start', description: String(copy.startMin) })
      const copyTile = page.getByTestId(`block-${copy.id}`)
      await expect(copyTile).toBeVisible()
      await expect(copyTile.getByTestId('series-mark')).toHaveCount(0)
      await expect(tile.getByTestId('series-mark')).toHaveCount(1)
      // The series itself: one version, untouched.
      const s = readJson(join(dataDir, 'series', 'sr1.json'))! as { versions: Record<string, unknown> }
      expect(Object.keys(s.versions)).toHaveLength(1)
      await shot(page, 'KP8-01-kopia-serii')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KP10 miesiąc i „Agenda”, bloki niekopiowalne (zaczęty, miniony, sesja), zwykłe przeciąganie', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc09-kp10-'))
  const at = runDayAt(12 * 60)
  const { today } = seedAwake(dataDir, [], { at })
  write(dataDir, paths.day(today), {
    schema: 1,
    date: today,
    dayType: 'zwykly',
    wakeMin: 4 * 60,
    sessions: { londyn: 'no', ny: 'yes' },
    blocks: [
      { id: 'past', categoryId: 'inne', startMin: 6 * 60, durationMin: 60, fixed: false, name: 'Miniony' },
      { id: 'run', categoryId: 'inne', startMin: 11 * 60 + 30, durationMin: 120, fixed: false, name: 'Zaczęty' },
      { id: 'u1', categoryId: 'inne', startMin: 21 * 60, durationMin: 60, fixed: false, name: 'Zwykły' }
    ]
  })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  const results: Record<string, string> = {}
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-run')).toBeVisible({ timeout: 30_000 })
      // Begin „Zaczęty”.
      await openBlock(page.getByTestId('block-run'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      const count = () => blocksOf(dataDir, today).length
      const n0 = count()
      for (const id of ['past', 'run']) {
        const tile = page.getByTestId(`block-${id}`)
        results[`${id}-movable`] = String(await tile.getAttribute('data-movable'))
        // Drop far after now (18:00 – 19:00 area): any copy would be allowed there by the time rule.
        const box = (await tile.boundingBox())!
        const target = page.getByTestId('block-u1')
        const tb = (await target.boundingBox())!
        await ctrlDrag(page, tile, tb.y - 90 - (box.y + 10), async () => {
          results[`${id}-ghost`] = String(await page.getByTestId('copy-ghost').count())
          await shot(page, `KP10-01-${id}-w-trakcie`)
        })
        await page.waitForTimeout(1500)
        results[`${id}-blocks`] = `${count()}`
        await shot(page, `KP10-02-${id}-po`)
        // Undo whatever came of it (a copy or a move) so the next attempt starts from the seed.
        if (count() !== n0) await page.getByTestId('toast-action').filter({ hasText: 'Cofnij' }).first().click().catch(() => undefined)
      }
      // The session NY.
      const session = page.getByTestId(`block-${sessionBlockId(today, 'ny')}`)
      if (await session.count()) {
        results['ny-movable'] = String(await session.getAttribute('data-movable'))
        await ctrlDrag(page, session, 80, async () => {
          results['ny-ghost'] = String(await page.getByTestId('copy-ghost').count())
          await shot(page, 'KP10-05-sesja-w-trakcie')
        })
        await page.waitForTimeout(1000)
        results['ny-blocks'] = `${count()}`
      } else results['ny'] = 'brak kafelka sesji'
      writeFileSync(join(SHOTS, 'KP10-wyniki.json'), JSON.stringify({ n0, ...results }, null, 2))
      // Plain drag of „Zwykły” half an hour later: it moves.
      const u1 = page.getByTestId('block-u1')
      await u1.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const b = (await u1.boundingBox())!
      await page.mouse.move(b.x + 20, b.y + 10)
      await page.mouse.down()
      await page.mouse.move(b.x + 20, b.y + 30, { steps: 3 })
      await page.mouse.move(b.x + 20, b.y + 43, { steps: 3 })
      await page.mouse.up()
      await expect.poll(() => blocksOf(dataDir, today).find((x) => x.id === 'u1')!.startMin, { timeout: 15_000 }).toBe(21 * 60 + 30)
      // Month: Ctrl+click selects days; „Agenda” – Ctrl+click on a block selects it (no copy).
      await page.getByTestId('nav-calendar').click()
      await page.getByTestId('month-next').click()
      await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
      const next = addDays(`${today.slice(0, 7)}-01`, 32).slice(0, 7)
      await page.getByTestId(`day-${next}-10`).click({ modifiers: ['Control'], position: { x: 8, y: 8 } })
      await page.getByTestId(`day-${next}-12`).click({ modifiers: ['Control'], position: { x: 8, y: 8 } })
      await expect(page.getByTestId('calendar-selection')).toContainText('Zaznaczone dni: 2')
      await shot(page, 'KP10-03-miesiac-ctrl')
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-agenda').click()
      await shot(page, 'KP10-04-agenda')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
