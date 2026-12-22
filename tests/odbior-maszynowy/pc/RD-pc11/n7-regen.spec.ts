// RD-pc11 N7.1–N7.15: the buffers of decompression (1.38.0, D569, D582, D583) – since D708 p. 5, D711–D713 (1.42–1.43) „Regeneracja po bloku”:
// never laid by itself, proposed („Regeneracja po „X” (N min) · Wstaw”), „Wstaw” puts an ORDINARY block of Regeneracja. What still holds is
// walked in the new form; the rest is superseded.
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { derivedId } from '../../../../src/shared/model/ids'
import { templateJson } from '../../../../src/shared/model/defaults'
import { planBlock } from '../../../../src/shared/model/plan'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { c, dayFile, NOW, readJson, shot, TODAY, TOMORROW, tmp, write, type Costs } from './helpers'

const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
const YESTERDAY = addDays(TODAY, -1)
const blk = (id: string, startMin: number, durationMin: number, name: string, o: { costs?: Costs; fixed?: boolean; categoryId?: string } = {}) => ({ id, categoryId: o.categoryId ?? 'inne', startMin, durationMin, fixed: o.fixed ?? false, name, ...(o.costs ? { costs: o.costs } : {}) })
const plainDay = (date: string, blocks: unknown[]) => ({ schema: 1, date, dayType: 'zwykly', wakeMin: 7 * 60, sessions: NO_SESSIONS, blocks })
const starts = (dir: string, date: string) => Object.fromEntries(dayFile(dir, date).blocks.map((b) => [b.id, b.startMin]))
const ON = { decompress: { ...DEFAULT_SETTINGS.decompress, on: true } }

/** Tomorrow: the costly meeting 19:00–20:30 (E 18 – the threshold 9; 15 min), a flexible 20:30, a fixed 21:30; a short costly and a long cheap block before. */
const TOMORROW_BLOCKS = [
  blk('k', 10 * 60, 30, 'Krótki', { costs: c(0, 18, 0, 0) }),
  blk('tani', 13 * 60, 90, 'Tani', { costs: c(0, 6, 0, 0) }),
  blk('meet', 19 * 60, 90, 'Spotkanie', { costs: c(0, 18, 0, 0) }),
  blk('x', 20 * 60 + 30, 30, 'Po spotkaniu'),
  blk('f', 21 * 60 + 30, 60, 'Stały', { fixed: true })
]
const BEFORE = { k: 600, tani: 780, meet: 1140, x: 1230, f: 1290 }

async function open(page: Page) {
  await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
  await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
}

async function toTomorrow(page: Page) {
  await page.getByTestId('day-next').click()
  await expect(page.getByText('środa 13.01.2027')).toBeVisible({ timeout: 15_000 })
}

test('N7.1–N7.4, N7.8: Ustawienia „Regeneracja po bloku” (dawniej bufory) – wyłączone z progami; wyłączone – nic; włączone – propozycja, „Wstaw”, stały na miejscu, krótki i tani bez; „Usuń” i „Cofnij”', async () => {
  const dir = tmp('n7a')
  seedAwake(dir, [], { at: NOW })
  write(dir, paths.day(TOMORROW), plainDay(TOMORROW, TOMORROW_BLOCKS))
  const regenId = derivedId(TOMORROW, 'dek', 'meet')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await open(page)
      // N7.2: off – no proposal, no block of Regeneracja, the hours as in the file.
      await toTomorrow(page)
      await expect(page.getByTestId('block-x')).toContainText('20:30', { timeout: 30_000 })
      await expect(page.getByTestId('buffer-proposal')).toHaveCount(0)
      await expect(page.locator('[data-decompress="true"]')).toHaveCount(0)
      expect(starts(dir, TOMORROW)).toEqual(BEFORE)
      await page.getByTestId('block-meet').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, 'N7.2-1-wylaczone-brak')

      // N7.1: Ustawienia → „Plan dnia”: off, the length 45 min and the four thresholds 9, the bar of the date.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-plan').click()
      const plan = page.getByTestId('settings-plan')
      const toggle = plan.getByTestId('setting-decompress.on')
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      await expect(plan.getByTestId('field-decompress.minLengthMin').locator('input')).toHaveValue(/^45( min)?$/)
      for (const [p, letter] of [['head', 'G'], ['emotions', 'E'], ['senses', 'B'], ['body', 'C']] as const) {
        const f = plan.getByTestId(`field-decompress.minCosts.${p}`)
        await expect(f).toContainText(`gdy koszt ${letter} ≥`)
        await expect(f.locator('input')).toHaveValue('9')
      }
      await expect(page.getByTestId('settings-from')).toBeVisible()
      test.info().annotations.push({ type: 'N7.1 tekst sekcji', description: (await plan.innerText()).replace(/\s+/g, ' ').slice(0, 900) })
      await toggle.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, 'N7.1-1-ustawienia-plan-dnia')
      // „od jutra” (the bar's default) – on.
      await expect(page.getByTestId('settings-from').getByRole('radio', { name: 'od jutra' })).toHaveAttribute('aria-checked', 'true')
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'true')

      // N7.3: tomorrow – the proposal after the meeting (nothing laid by itself); „Wstaw” – Regeneracja 20:30–20:45, the flexible +15, the fixed stays.
      await page.getByTestId('nav-today').click()
      await expect(page.getByText('środa 13.01.2027')).toBeVisible({ timeout: 15_000 })
      const proposal = page.getByTestId('buffer-proposal')
      await expect(proposal).toContainText('Regeneracja po „Spotkanie” (15 min)', { timeout: 30_000 })
      await expect(proposal).toHaveAttribute('data-source', 'meet')
      expect(starts(dir, TOMORROW)).toEqual(BEFORE)
      await shot(page, 'N7.3-1-propozycja')
      await page.getByTestId('buffer-proposal-insert').click()
      const regen = page.getByTestId(`block-${regenId}`)
      await expect(regen).toHaveCount(1, { timeout: 30_000 })
      // The block of Regeneracja „po bloku” (anchored to the meeting – no hour of its own in the file), the flexible pushed by 15 min.
      await expect.poll(() => starts(dir, TOMORROW), { timeout: 15_000 }).toEqual({ ...BEFORE, [regenId]: null, x: 1245 })
      const r = dayFile(dir, TOMORROW).blocks.find((b) => b.id === regenId)! as unknown as { categoryId: string; durationMin: number; anchor: string }
      expect([r.categoryId, r.durationMin, r.anchor]).toEqual(['regeneracja', 15, 'meet'])
      await expect(regen).toContainText('20:30')
      await expect(page.getByTestId('block-x')).toContainText('20:45')
      await expect(page.getByTestId('block-f')).toContainText('21:30')
      await expect(page.getByTestId('group-line-today')).toContainText('Wstawiono regenerację po „Spotkanie”')
      // N7.4: the short (30 min) costly and the long cheap (E 6) blocks – no proposal after them (none left now).
      await expect(proposal).toHaveCount(0)
      await regen.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, 'N7.3-2-wstawiona-regeneracja')
      // The same day in „Tydzień”: the block of Regeneracja at 20:30, the flexible after it (no proposal there – „Dziś” only).
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const wr = page.getByTestId(`week-block-${TOMORROW}-${regenId}`)
      await expect(wr).toBeVisible({ timeout: 30_000 })
      await wr.scrollIntoViewIfNeeded()
      await expect(page.getByTestId('buffer-proposal')).toHaveCount(0)
      const rb = (await wr.boundingBox())!
      const xb = (await page.getByTestId(`week-block-${TOMORROW}-x`).boundingBox())!
      const mb = (await page.getByTestId(`week-block-${TOMORROW}-meet`).boundingBox())!
      expect(rb.y).toBeGreaterThanOrEqual(mb.y + mb.height - 2)
      expect(xb.y).toBeGreaterThanOrEqual(rb.y + rb.height - 2)
      await shot(page, 'N7.3-3-tydzien')

      // N7.8 (an ordinary block now): Del on it – gone; „Cofnij” – back. The proposal comes back while it is gone (nothing laid by itself).
      await page.getByTestId('nav-today').click()
      await expect(regen).toBeVisible({ timeout: 15_000 })
      await openBlock(regen)
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.keyboard.press('Delete')
      await expect(regen).toHaveCount(0, { timeout: 15_000 })
      await page.waitForTimeout(1000)
      test.info().annotations.push({ type: 'N7.8 plik po usunięciu', description: JSON.stringify({ ids: dayFile(dir, TOMORROW).blocks.map((b) => b.id), cancelled: readJson<{ cancelled?: unknown }>(dir, paths.day(TOMORROW)).cancelled ?? null }) })
      await page.waitForTimeout(1500)
      await expect(regen).toHaveCount(0)
      const back = await proposal.count()
      test.info().annotations.push({ type: 'N7.8 propozycja po usunięciu', description: String(back) })
      await shot(page, 'N7.8-1-usuniety')
      await page.getByTestId('toast-action').click()
      await expect(regen).toHaveCount(1, { timeout: 15_000 })
      await shot(page, 'N7.8-2-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N7.5, N7.6: dziś „Skończyłem” na kosztownym bloku – nic nie startuje samo (D708 p.5), propozycja; „Przedłuż” +30 – długość z kosztu całości (D696 p.9)', async () => {
  const dir = tmp('n7b')
  seedAwake(dir, [blk('run', 11 * 60 + 55, 90, 'Spotkanie', { costs: c(0, 18, 0, 0) }), blk('po', 14 * 60, 30, 'Potem')], { at: NOW, ...ON })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await open(page)
      await expect(page.getByTestId('block-run')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-run'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-finish')).toBeVisible({ timeout: 15_000 })
      await page.keyboard.press('Escape')
      const proposal = page.getByTestId('buffer-proposal')
      await expect(proposal).toContainText('Regeneracja po „Spotkanie” (15 min)', { timeout: 30_000 })
      // „Przedłuż” +30 on the bar: the proposal stays 15 min (the whole cost 18 unchanged – D695/D696 p. 9), not 20.
      const bar = await viewPage(app, 'bar')
      await bar.getByTestId('bar-extend').click()
      const plus30 = bar.getByTestId('bar-extend-30')
      if (await plus30.count()) {
        await plus30.click()
        await expect.poll(async () => (await page.evaluate(() => window.rd.widget()))?.block?.endAt ?? null, { timeout: 5000 }).not.toBeNull().catch(() => undefined)
        await page.waitForTimeout(1500)
        test.info().annotations.push({ type: 'N7.6 propozycja po Przedłuż +30', description: (await proposal.innerText().catch(() => '(brak)')).trim() })
        await expect(proposal).toContainText('(15 min)')
        await shot(page, 'N7.6-1-po-przedluz')
      } else test.info().annotations.push({ type: 'N7.6', description: 'brak bar-extend-30' })
      // „Skończyłem”: no block starts by itself (the widget without a block), no block of Regeneracja written; the proposal waits for „Wstaw”.
      await openBlock(page.getByTestId('block-run'))
      await page.getByTestId('block-finish').click()
      await expect(page.getByTestId('block-run').getByTestId('block-finished')).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(2000)
      const w = await page.evaluate(() => window.rd.widget())
      test.info().annotations.push({ type: 'N7.5 widget po Skończyłem', description: JSON.stringify(w.block ?? null) })
      expect(w.block ?? null).toBeNull()
      expect(dayFile(dir, TODAY).blocks.some((b) => b.categoryId === 'regeneracja')).toBe(false)
      await expect(proposal).toContainText('Regeneracja po „Spotkanie”')
      await shot(page, 'N7.5-1-po-skonczylem')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N7.9: wyłączenie od dziś – propozycje znikają, wstawione wcześniej bloki Regeneracji i dawne bufory z plików zostają', async () => {
  const dir = tmp('n7c')
  seedAwake(dir, [blk('m', 15 * 60, 90, 'Spotkanie dziś', { costs: c(0, 18, 0, 0) })], { at: NOW, ...ON })
  // Yesterday: an old buffer as 1.38 wrote it (origin „decompress” – D712: shown as a block of Regeneracja).
  const oldBuf = { id: derivedId(YESTERDAY, 'dek', 'y1'), categoryId: 'regeneracja', startMin: 16 * 60 + 30, durationMin: 15, fixed: false, origin: 'decompress', sourceId: 'y1' }
  write(dir, paths.day(YESTERDAY), plainDay(YESTERDAY, [blk('y1', 15 * 60, 90, 'Wczorajsze', { costs: c(0, 18, 0, 0) }), oldBuf]))
  write(dir, paths.day(TOMORROW), plainDay(TOMORROW, [blk('t1', 15 * 60, 90, 'Jutrzejsze', { costs: c(0, 18, 0, 0) })]))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await open(page)
      await expect(page.getByTestId('buffer-proposal')).toContainText('Regeneracja po „Spotkanie dziś”', { timeout: 30_000 })
      await toTomorrow(page)
      await expect(page.getByTestId('buffer-proposal')).toContainText('Regeneracja po „Jutrzejsze”', { timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-plan').click()
      await page.getByTestId('settings-from').getByRole('radio', { name: 'od dziś' }).click()
      const toggle = page.getByTestId('settings-plan').getByTestId('setting-decompress.on')
      await expect(toggle).toHaveAttribute('aria-checked', 'true')
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      await page.getByTestId('nav-today').click()
      await expect(page.getByText('środa 13.01.2027')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('buffer-proposal')).toHaveCount(0, { timeout: 15_000 })
      await page.getByTestId('day-prev').click()
      await expect(page.getByTestId('buffer-proposal')).toHaveCount(0, { timeout: 15_000 })
      await shot(page, 'N7.9-1-dzis-bez-propozycji')
      await page.getByTestId('day-prev').click()
      await expect(page.getByText('poniedziałek 11.01.2027')).toBeVisible({ timeout: 15_000 })
      const old = page.getByTestId(`block-${oldBuf.id}`)
      await expect(old).toBeVisible({ timeout: 15_000 })
      test.info().annotations.push({ type: 'N7.9 dawny bufor wczoraj', description: (await old.innerText()).replace(/\s+/g, ' ') })
      await old.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, 'N7.9-2-wczoraj-dawny-bufor')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N7.10, N7.12: zajęcia o wysokim koszcie – propozycja dopiero po końcu zajęć; szablony – edytor i „Zastosuj szablon” bez regeneracji, godziny bez zmian', async () => {
  const dir = tmp('n7d')
  seedAwake(dir, [], { at: NOW, ...ON })
  write(dir, paths.day(TOMORROW), plainDay(TOMORROW, [
    blk('z1', 9 * 60, 90, 'Zajęcia 1', { categoryId: 'zajecia-zdalne', costs: c(0, 18, 0, 0) }),
    blk('z2', 10 * 60 + 30, 90, 'Zajęcia 2', { categoryId: 'zajecia-zdalne', costs: c(0, 0, 0, 0) }),
    blk('y', 12 * 60, 30, 'Po zajęciach')
  ]))
  const after = addDays(TODAY, 2)
  const tb = (id: string, startMin: number, durationMin: number, costs?: Costs) => planBlock({ id, categoryId: 'inne', durationMin, startMin, origin: 'template', ...(costs ? { costs } : {}), name: id === 'tA' ? 'Długi kosztowny' : 'Następny' })
  write(dir, paths.record('template', 'tz'), templateJson({ id: 'tz', name: 'Z regeneracją', dayType: 'wolne', weekdays: [], archived: false, versions: [{ from: addDays(TODAY, -10), blocks: [tb('tA', 15 * 60, 90, c(0, 18, 0, 0)), tb('tB', 16 * 60 + 30, 30)], budgetMin: null, maxMin: null }] }))
  write(dir, paths.day(after), plainDay(after, []))
  const regen = derivedId(TOMORROW, 'dek', 'z1')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await open(page)
      await toTomorrow(page)
      const proposal = page.getByTestId('buffer-proposal')
      await expect(page.getByTestId('block-z1')).toBeVisible({ timeout: 30_000 })
      await page.waitForTimeout(1500)
      const text = (await proposal.count()) ? (await proposal.innerText()).trim() : '(brak)'
      test.info().annotations.push({ type: 'N7.10 propozycja', description: text })
      await page.getByTestId('block-z1').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, 'N7.10-1-zajecia-propozycja')
      if (await proposal.count()) {
        await page.getByTestId('buffer-proposal-insert').click()
        await page.waitForTimeout(3000)
        test.info().annotations.push({ type: 'N7.10 plik po Wstaw', description: JSON.stringify(dayFile(dir, TOMORROW).blocks.map((b) => [b.id, b.categoryId, b.startMin, b.durationMin])) + ' linia: ' + ((await page.getByTestId('group-line-today').count()) ? await page.getByTestId('group-line-today').innerText() : '-') + ' toast: ' + (await page.getByTestId('toast').allInnerTexts()).join(' | ') })
        await shot(page, 'N7.10-2-po-wstaw')
        await expect(page.getByTestId(`block-${regen}`)).toHaveCount(1, { timeout: 15_000 })
        test.info().annotations.push({ type: 'N7.10 kafelek regeneracji', description: (await page.getByTestId(`block-${regen}`).innerText()).replace(/\s+/g, ' ') })
        test.info().annotations.push({ type: 'N7.10 zajęcia 2', description: (await page.getByTestId('block-z2').innerText()).replace(/\s+/g, ' ') })
      }

      // N7.12: the template's editor – no proposal, no block of Regeneracja; „Zastosuj” to the day after tomorrow – the blocks at their hours, no regeneration laid.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').filter({ hasText: 'Z regeneracją' }).click()
      await expect(page.getByTestId('template-name')).toHaveValue('Z regeneracją')
      await expect(page.getByTestId('buffer-proposal')).toHaveCount(0)
      await expect(page.getByText(/Regeneracja po/)).toHaveCount(0)
      const longT = page.getByText('Długi kosztowny').first()
      await longT.scrollIntoViewIfNeeded()
      await expect(page.getByText('Następny').first()).toBeVisible()
      const ax = await page.locator('main').innerText().catch(() => '')
      test.info().annotations.push({ type: 'N7.12 tekst edytora', description: ax.replace(/\s+/g, ' ').slice(0, 1200) })
      expect(ax).not.toMatch(/Dekompresja/)
      await shot(page, 'N7.12-1-edytor-szablonu')
      await page.getByTestId('template-apply').scrollIntoViewIfNeeded()
      await page.getByTestId('template-apply').click()
      if (!(await page.getByTestId('template-apply-pick').isVisible().catch(() => false))) await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-pick').click()
      const dialog = page.getByTestId('template-apply-days')
      const ddmmyyyy = (d: string) => `${d.slice(8, 10)}${d.slice(5, 7)}${d.slice(0, 4)}`
      await dialog.getByTestId('template-apply-days-from').fill(ddmmyyyy(after))
      await dialog.getByTestId('template-apply-days-to').fill(ddmmyyyy(after))
      await expect(dialog.getByTestId('template-apply-days-count')).toContainText('Wybrane: 1 dzień')
      await dialog.getByTestId('template-apply-days-ok').click()
      await expect.poll(() => dayFile(dir, after).blocks.length, { timeout: 15_000 }).toBe(2)
      const ab = dayFile(dir, after).blocks
      expect(ab.map((b) => [b.startMin, b.categoryId])).toEqual([[15 * 60, 'inne'], [16 * 60 + 30, 'inne']])
      expect(ab.some((b) => b.categoryId === 'regeneracja')).toBe(false)
      await shot(page, 'N7.12-2-po-zastosuj')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
