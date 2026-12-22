// RD-pc05 · J4.1 / J4.3: a gap after an earlier end – the quiet line „Luka … · Przesuń resztę wcześniej · Zostaw” in the bar (no dot);
// „Przesuń” moves the flexible blocks up to the fixed one (never before now, the fixed one and the protected stay), „Cofnij” puts them back and the
// question does not come again; „Zostaw” closes it for good. A gap under 10 min, or before a fixed block – no question.
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot } from './shot'

const own = (id: string, startMin: number, o: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, durationMin: 60, fixed: false, origin: 'user', ...o })

async function lineIds(page: Page): Promise<string[]> {
  return page.evaluate(async () => (await window.rd.widget()).lines.map((l) => l.id))
}

async function reveal(page: Page, prefix: string) {
  await expect.poll(async () => (await lineIds(page)).some((id) => id.startsWith(prefix)), { timeout: 30_000 }).toBe(true)
  const bar = page.getByTestId('bar-main')
  const line = bar.locator(`[data-testid^="bar-line-${prefix}"]`)
  const more = bar.getByTestId('bar-group-more')
  if (!(await line.count()) && (await more.getAttribute('aria-pressed')) !== 'true') await more.click()
  await expect(line).toHaveCount(1)
  return line
}

async function startAndFinish(page: Page, id: string): Promise<void> {
  await openBlock(page.getByTestId(`block-${id}`))
  await page.getByTestId('block-timer-start').click()
  await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 20_000 })
  await page.waitForTimeout(1500)
  const finish = page.getByTestId('bar-main').getByRole('button', { name: /^Skończyłem/ })
  await finish.click()
  await expect(finish).toHaveCount(0, { timeout: 20_000 })
}

async function desktopBarShot(app: ElectronApplication, name: string): Promise<void> {
  const bar = await viewPage(app, 'bar')
  await shot(bar, name)
}

test('J4.1 luka po wcześniejszym „Skończyłem”: cicha linia, „Przesuń” do stałego, „Cofnij” bez ponownego pytania', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc05-j41-'))
  const { dayFile } = seedAwake(
    dataDir,
    [own('a', 15 * 60), own('b', 16 * 60), own('m', 17 * 60, { categoryId: 'posilek', durationMin: 30 }), own('c', 17 * 60 + 30), own('s', 19 * 60, { fixed: true }), own('d', 20 * 60)],
    { at }
  )
  const starts = () => Object.fromEntries((JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; startMin: number }> }).blocks.map((b) => [b.id, b.startMin]))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 60_000 })
      const before = starts()
      await startAndFinish(page, 'a')
      const line = await reveal(page, 'gap:')
      const text = (await line.textContent()) ?? ''
      console.log('linia luki:', text)
      expect(text).toMatch(/^Luka (\d+ h)?\s?(\d+ min)?/)
      await expect(line).toContainText('Przesuń resztę wcześniej')
      await expect(line).toContainText('Zostaw')
      await expect(line.locator('[aria-label="czeka na kliknięcie"]')).toHaveCount(0)
      await desktopBarShot(app, 'J4.1-01-pasek-pulpitu-luka')
      await shot(page, 'J4.1-02-okno-luka')
      // „Przesuń resztę wcześniej”.
      await line.getByTestId('bar-act-gap-close').click()
      await expect.poll(() => starts().b, { timeout: 20_000 }).toBeLessThan(before.b!)
      const after = starts()
      console.log('przed:', JSON.stringify(before), 'po:', JSON.stringify(after))
      const shift = before.b! - after.b!
      const m = /Luka (?:(\d+) h)?\s?(?:(\d+) min)?/.exec(text)!
      const said = Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)
      // The number in the line is the move.
      expect(shift).toBe(said)
      // The protected meal, the fixed block and the block after it stay; nothing before now.
      expect(after.m).toBe(before.m)
      expect(after.s).toBe(before.s)
      expect(after.d).toBe(before.d)
      expect(after.b!).toBeGreaterThanOrEqual(15 * 60)
      const moved = await reveal(page, 'moved:')
      console.log('linia po przesunięciu:', await moved.textContent())
      await expect(moved).toContainText('Przesunięto')
      await desktopBarShot(app, 'J4.1-03-przesunieto-cofnij')
      await moved.getByTestId('bar-act-moved-undo').click()
      await expect.poll(starts, { timeout: 20_000 }).toEqual(before)
      await page.waitForTimeout(3000)
      expect((await lineIds(page)).filter((id) => id.startsWith('gap:'))).toEqual([])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('J4.1 „Zostaw”: linia znika, plan bez zmian, pytanie nie wraca; J4.3 luka 5 min i luka przed blokiem stałym – bez pytania', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc05-j41b-'))
  // a 15:00–16:00 then b; x 15:00 (5 min before its plan's end it is finished elsewhere in the test) – a separate day is not needed:
  // the second part starts „y”, planned to end 5 min after now, followed by „z”.
  const { dayFile } = seedAwake(dataDir, [own('a', 15 * 60), own('b', 16 * 60), own('f', 17 * 60 + 30, { durationMin: 30 }), own('g', 18 * 60, { fixed: true, categoryId: 'analiza' })], { at })
  const starts = () => Object.fromEntries((JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; startMin: number }> }).blocks.map((b) => [b.id, b.startMin]))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 60_000 })
      const before = starts()
      await startAndFinish(page, 'a')
      const line = await reveal(page, 'gap:')
      await line.getByTestId('bar-act-gap-leave').click()
      await expect.poll(async () => (await lineIds(page)).filter((id) => id.startsWith('gap:')), { timeout: 20_000 }).toEqual([])
      expect(starts()).toEqual(before)
      // „b” started now (early) and finished at once: the gap before „f” (30 min freed) asks once; before „g” (fixed) nothing more.
      await startAndFinish(page, 'b')
      const ids = async () => (await lineIds(page)).filter((id) => id.startsWith('gap:'))
      await expect.poll(ids, { timeout: 30_000 }).toHaveLength(1)
      const second = await reveal(page, 'gap:')
      console.log('druga luka:', await second.textContent())
      await second.getByTestId('bar-act-gap-leave').click()
      await expect.poll(ids, { timeout: 20_000 }).toEqual([])
      // „f” – ends at once; next is the fixed „g”: no question.
      await startAndFinish(page, 'f')
      await page.waitForTimeout(5000)
      expect(await ids()).toEqual([])
      await shot(page, 'J4.3-01-przed-stalym-bez-pytania')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
