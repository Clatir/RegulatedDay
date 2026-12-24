/**
 * The bar's clicks that act at once with a line to change or take them back, on the desktop bar of the app over a block of a task begun from its panel:
 * - D1100: „Przedłuż +15” extends at once – „Przedłużono do HH:MM · +15 · +30 · Cofnij”; „+30” adds to it, „Cofnij” takes all of it back; the row stays
 *   within two lines (D673);
 * - D1098: a signal's line has „Mniej pytań” beside „Cofnij” – one click turns the quiet mode on, no „Włączyć mniej pytań?”;
 * - D1095: „Skończyłem” ticks the block's task off, also with a step not ticked – „Skończono: … · zadanie zrobione · Wraca na listę · Cofnij”; „Cofnij” takes back
 *   the end and the tick, „Wraca na listę” leaves the block ended and the task on its list.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { newTask } from '../../src/shared/model/requests'
import { runDayAt } from '../helpers/testClock'
import { launch, openBlock, settledBarBounds, viewPage, withMainLog } from './app'
import { seedAwake } from './seedAwake'

test('linie kliknięć paska: „Przedłuż +15” od razu (D1100), „Mniej pytań” po sygnale (D1098), „Skończyłem” odhacza zadanie (D1095)', async () => {
  const at = runDayAt()
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-click-lines-'))
  const { today } = seedAwake(dataDir, [{ id: 'k', categoryId: 'inne', startMin: 15 * 60, durationMin: 60, fixed: false, origin: 'user', task: 't1' }], { at })
  mkdirSync(join(dataDir, 'requests'), { recursive: true })
  const rec = join(dataDir, 'requests', 't1.json')
  writeFileSync(rec, JSON.stringify({ ...newTask('t1', at, today, { title: 'Napisać raport', doDate: today })!, steps: [{ id: 's1', text: 'Szkic', done: false }], state: 'planned', day: today, block: 'k', list: 'today', listDay: today }))
  const task = () => JSON.parse(readFileSync(rec, 'utf8')) as { state: string; block: string | null; steps: Array<{ done: boolean }> }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-k')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-k'))
      await page.getByTestId('block-timer-start').click()
      const bar = await viewPage(app, 'bar')
      const front = () => page.evaluate(async () => (await window.rd.widget()).block)
      await expect(bar.getByTestId('bar-extend')).toHaveText('Przedłuż +15', { timeout: 15_000 })
      await settledBarBounds(app)
      // The longer label (it was „Przedłuż”) adds no line: at most two (D673).
      const tops = await bar.getByTestId('bar-buttons').evaluate((el) => [...el.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top)))
      expect(new Set(tops).size, `wiersz w więcej niż dwóch liniach: ${JSON.stringify(tops)}`).toBeLessThanOrEqual(2)
      await test.info().attach('pasek-wiersz.png', { body: await bar.screenshot(), contentType: 'image/png' })

      // D1100.
      const before = (await front())!.endsAt!
      const added = async () => Math.round((((await front())?.endsAt ?? 0) - before) / 60_000)
      const clock = (ms: number) => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms)
      const line = (kind: string) => bar.locator(`[data-testid^="bar-line-clickUndo:${kind}:"]`)
      await bar.getByTestId('bar-extend').click()
      await expect(line('extend')).toContainText(`Przedłużono do ${clock(before + 15 * 60_000)}`, { timeout: 15_000 })
      await expect(line('extend').getByRole('button')).toHaveText(['+15', '+30', 'Cofnij'])
      expect(await added()).toBe(15)
      await settledBarBounds(app)
      await test.info().attach('pasek-przedluzono.png', { body: await bar.screenshot(), contentType: 'image/png' })
      await bar.getByTestId('bar-act-clickUndo-add30').click()
      await expect(line('extend')).toContainText(`Przedłużono do ${clock(before + 45 * 60_000)}`, { timeout: 15_000 })
      expect(await added()).toBe(45)
      await bar.getByTestId('bar-act-clickUndo-undo').click()
      await expect(line('extend')).toHaveCount(0, { timeout: 15_000 })
      expect(await added()).toBe(0)

      // D1098.
      await bar.getByTestId('bar-group-more').click()
      await bar.getByTestId('bar-signal-glasses').click()
      await expect(line('signal').getByRole('button')).toHaveText(['Cofnij', 'Mniej pytań'], { timeout: 15_000 })
      await expect(bar.getByText('Włączyć mniej pytań?')).toHaveCount(0)
      await settledBarBounds(app)
      await test.info().attach('pasek-sygnal.png', { body: await bar.screenshot(), contentType: 'image/png' })
      await bar.getByTestId('bar-act-clickUndo-fewer').click()
      await expect(line('fewer')).toContainText('Włączono „Mniej pytań”', { timeout: 15_000 })
      expect(await page.evaluate(async () => (await window.rd.widget()).fewer)).toBe(true)
      await bar.getByTestId('bar-act-clickUndo-undo').click()
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).fewer), { timeout: 15_000 }).toBe(false)

      // D1095.
      await bar.getByTestId('bar-finished').click()
      await expect(line('finished')).toContainText('Skończono: Napisać raport · zadanie zrobione', { timeout: 15_000 })
      await expect(line('finished').getByRole('button')).toHaveText(['Wraca na listę', 'Cofnij'])
      await settledBarBounds(app)
      await test.info().attach('pasek-zadanie-zrobione.png', { body: await bar.screenshot(), contentType: 'image/png' })
      expect(task()).toMatchObject({ state: 'done', steps: [{ done: false }] })
      await bar.getByTestId('bar-act-clickUndo-undo').click()
      await expect.poll(async () => (await front())?.name ?? null, { timeout: 15_000 }).toBe('Napisać raport')
      await expect.poll(() => task().state, { timeout: 15_000 }).toBe('planned')
      await bar.getByTestId('bar-finished').click()
      await bar.getByTestId('bar-act-clickUndo-back').click()
      await expect(line('finished')).toContainText('zadanie wraca na listę', { timeout: 15_000 })
      await expect(line('finished').getByRole('button')).toHaveText(['Cofnij'])
      expect(task()).toMatchObject({ state: 'queued', block: null })
      expect(await front()).toBeNull()
      await expect(bar.getByText(/Zadanie zrobione\?/)).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
