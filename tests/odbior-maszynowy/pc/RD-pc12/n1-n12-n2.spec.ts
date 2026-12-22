/**
 * RD-pc12 – N1.1 (the setting), N12.1–N12.3 („Koszt ▸” of the bar's „⋯”), N2.1–N2.2 (the short night's note in the check-in).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { RULES_VERSION } from '../../../../src/shared/model/events'
import { logicalDayOf, placeLogical } from '../../../../src/shared/time/day'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { logEvents, shot, tmp, write } from './helpers'

test('N1.1 Ustawienia → „Pytania w ciągu dnia”: „Bloki przy komputerze jednym ciągiem” wyłączone; włączenie z „od jutra / od dziś / od daty”', async () => {
  const at = runDayAt()
  const dataDir = tmp('n1-1')
  const { today } = seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      const section = page.getByTestId('settings-timer')
      await expect(section).toContainText('Pytania w ciągu dnia')
      const toggle = section.getByTestId('setting-deskChain')
      await toggle.scrollIntoViewIfNeeded()
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      await expect(section).toContainText('Bloki przy komputerze jednym ciągiem')
      const from = page.getByTestId('settings-from-mode')
      await expect(from).toContainText('od jutra')
      await expect(from).toContainText('od dziś')
      await expect(from).toContainText('od daty')
      await shot(page, 'N1.1-1-wylaczone')
      await from.getByText('od dziś').click()
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'true')
      type Rd = { settings: Array<{ from: string; patch: { deskChain?: boolean } }> }
      await expect
        .poll(() => {
          const last = (JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')) as Rd).settings.filter((c) => c.patch.deskChain !== undefined).at(-1)
          return last ? `${last.from} ${last.patch.deskChain}` : null
        })
        .toBe(`${today} true`)
      await toggle.scrollIntoViewIfNeeded()
      await shot(page, 'N1.1-2-wlaczone-od-dzis')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N12.1–N12.3 „Koszt ▸”: pasek pulpitu +1 / Shift +10, pole w oknie (5 / 500), panel ikony, „Jak podkategoria”, po końcu bloku brak „Koszt ▸”', async () => {
  const at = runDayAt()
  const dataDir = tmp('n12')
  const { today } = seedAwake(dataDir, [{ id: 'k', categoryId: 'inne', name: 'Raport', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      const tile = page.getByTestId('block-k-cost')
      await expect(tile).toHaveText('3 · 3 · 3 · 3', { timeout: 30_000 })
      await page.getByTestId('block-k').click()
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('Escape')

      // N12.1 – the desktop bar: „⋯” → „Koszt ▸” unfolds in the bar itself; [+] of the head, then [+] with Shift.
      const windowsBefore = app.windows().length
      const bar = await viewPage(app, 'bar')
      await bar.getByTestId('bar-group-more').click()
      await bar.getByTestId('bar-group-cost').click()
      await expect(bar.getByTestId('bar-cost')).toBeVisible()
      const title = (await bar.getByTestId('bar-cost-title').textContent()) ?? ''
      test.info().annotations.push({ type: 'tytuł rozwinięcia', description: title })
      expect(title).toContain('Raport')
      await expect(bar.getByTestId('bar-cost').locator('input')).toHaveCount(0)
      await bar.getByTestId('bar-cost-head-plus').click()
      await expect(bar.getByTestId('bar-cost-head-value')).toHaveText('4', { timeout: 15_000 })
      await expect(tile).toHaveText('*4 · 3 · 3 · 3', { timeout: 15_000 })
      await bar.getByTestId('bar-cost-head-plus').click({ modifiers: ['Shift'] })
      await expect(bar.getByTestId('bar-cost-head-value')).toHaveText('14', { timeout: 15_000 })
      await expect(tile).toHaveText('*14 · 3 · 3 · 3', { timeout: 15_000 })
      expect(app.windows().length).toBe(windowsBefore)
      await bar.screenshot({ path: join('test-results/odbior-maszynowy/RD-pc12', 'N12.1-1-pasek-pulpitu-koszt.png') })
      await shot(page, 'N12.1-2-kafelek-dzis')

      // N12.2 – the main window's bar: the field of the body 5 + Enter, then 500.
      const main = page.getByTestId('bar-main')
      await main.getByTestId('bar-group-more').click()
      await main.getByTestId('bar-group-cost').click()
      const body = main.getByTestId('bar-cost-body-value')
      await body.fill('5')
      await body.press('Enter')
      await expect(tile).toHaveText('*14 · 3 · 3 · 5', { timeout: 15_000 })
      await expect(bar.getByTestId('bar-cost-body-value')).toHaveText('5', { timeout: 15_000 })
      await body.fill('500')
      await body.press('Enter')
      const why = main.locator('[data-testid^="bar-cost-body-error"], [data-testid="bar-cost-error"]')
      const reason = (await why.count()) ? await why.first().textContent() : await main.getByTestId('bar-cost').textContent()
      test.info().annotations.push({ type: 'powód 500', description: String(reason) })
      await page.waitForTimeout(1500)
      await expect(tile).toHaveText('*14 · 3 · 3 · 5')
      await shot(page, 'N12.2-1-okno-500-odrzucone')
      expect(logEvents(dataDir, today, '"block.cost"').map((e) => e.costs)).toEqual([
        { head: 4, emotions: 3, senses: 3, body: 3 },
        { head: 14, emotions: 3, senses: 3, body: 3 },
        { head: 14, emotions: 3, senses: 3, body: 5 }
      ])
      // The icon's panel – a field too.
      const panel = await viewPage(app, 'panel').catch(() => null)
      if (panel) {
        const more = panel.getByTestId('bar-group-more')
        if (await more.count()) {
          await more.first().click()
          await panel.getByTestId('bar-group-cost').click()
          await expect(panel.getByTestId('bar-cost').locator('input')).not.toHaveCount(0)
          const pb = panel.getByTestId('bar-cost-body-value')
          await pb.fill('500')
          await pb.press('Enter')
          await panel.screenshot({ path: join('test-results/odbior-maszynowy/RD-pc12', 'N12.2-2-panel-500.png') })
          test.info().annotations.push({ type: 'panel', description: (await panel.getByTestId('bar-cost').textContent()) ?? '' })
        } else test.info().annotations.push({ type: 'panel', description: 'brak „⋯” w panelu' })
      } else test.info().annotations.push({ type: 'panel', description: 'brak okna panelu' })

      // N12.3 – „Jak podkategoria (…)”, then the block ends: no „Koszt ▸”.
      await main.getByTestId('bar-cost-reset').click()
      await expect(tile).toHaveText('3 · 3 · 3 · 3', { timeout: 15_000 })
      await expect(page.getByTestId('block-k-cost-changed')).toHaveCount(0)
      expect(await page.evaluate(() => window.rd.timer({ a: 'finish', block: 'k' }))).toMatchObject({ ok: true })
      await expect(main.getByTestId('bar-cost')).toHaveCount(0, { timeout: 15_000 })
      await main.getByTestId('bar-group-more').click()
      await expect(main.getByTestId('bar-more-actions')).toBeVisible()
      await expect(main.getByTestId('bar-group-cost')).toHaveCount(0)
      await shot(page, 'N12.3-1-po-koncu-bloku')
      await bar.getByTestId('bar-group-more').click().catch(() => undefined)
      await expect(bar.getByTestId('bar-group-cost')).toHaveCount(0)
      expect(logEvents(dataDir, today, '"block.cost"').at(-1)!.costs).toBeNull()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

/** Yesterday's log of another computer: observed 21:00–02:00; input (and use) until `lastInputMin` (a logical minute of yesterday), or none since. */
function seedNight(dataDir: string, yesterday: string, lastInputMin: number) {
  const atL = (min: number) => placeLogical(yesterday, min)
  const lines: string[] = []
  let n = 0
  const ev = (k: string, t: number, extra: Record<string, unknown>) => lines.push(JSON.stringify({ id: `seed-${n}`, c: 'seed', n: n++, t, l: t, v: RULES_VERSION, day: yesterday, dom: 'meta', k, ...extra }))
  ev('observe.from', atL(21 * 60), { at: atL(21 * 60), why: 'start' })
  for (let m = 21 * 60 + 5; m < 26 * 60; m += 5) ev('observe.alive', atL(m), { at: atL(m) })
  for (const kind of ['input', 'use']) ev('gap.open', atL(lastInputMin + 2), { gap: `seed-${kind}`, kind, from: atL(lastInputMin), lastOutside: atL(lastInputMin) })
  ev('observe.to', atL(26 * 60), { at: atL(26 * 60), why: 'quit' })
  mkdirSync(join(dataDir, 'log', yesterday.slice(0, 4), yesterday), { recursive: true })
  writeFileSync(join(dataDir, 'log', yesterday.slice(0, 4), yesterday, 'seed.jsonl'), `${lines.join('\n')}\n`)
}

for (const c of [
  { id: 'N2.1', last: 25 * 60 + 40, note: true, title: 'pisanie do 01:40 (pora snu 22:00) – dopisek i „tak”' },
  { id: 'N2.2', last: 22 * 60 + 10, note: false, title: 'komputer włączony bez dotykania 22:10–02:00 – bez dopisku, „nie”' }
]) {
  test(`${c.id} ${c.title}`, async () => {
    // The app's clock 15:00 (as `screens.spec.ts`): the morning plan not confirmed yet shows the check-in.
    const at = runDayAt()
    const dataDir = tmp(c.id)
    const today = logicalDayOf(at)
    // Default settings (the ordinary day's bedtime 22:00 – a week of the session shift 21:00; the line says which).
    for (const r of firstComputerRecords({ settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} }, at, 'seed')) write(dataDir, r.rel, r.value)
    write(dataDir, `days/${today.slice(0, 4)}/${today}.json`, { schema: 1, date: today, dayType: 'zwykly', blocks: [{ id: 'late', categoryId: 'inne', startMin: 27 * 60, durationMin: 30, fixed: false }] })
    const yesterday = addDays(today, -1)
    write(dataDir, `days/${yesterday.slice(0, 4)}/${yesterday}.json`, { schema: 1, date: yesterday, dayType: 'zwykly', blocks: [] })
    seedNight(dataDir, yesterday, c.last)
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
        await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
        if (await page.getByTestId('side-b-done').count()) await page.getByTestId('side-b-done').click()
        if (await page.getByTestId('goals-skip').count()) await page.getByTestId('goals-skip').click()
        const answer = (i: number, label: string) => page.getByTestId(`checkin-${i}`).getByRole('radio', { name: label })
        if (c.note) {
          const note = page.getByTestId('checkin-short-night')
          await expect(note).toBeVisible({ timeout: 30_000 })
          const text = (await note.textContent()) ?? ''
          test.info().annotations.push({ type: 'dopisek', description: text })
          expect(text).toMatch(/^Wczoraj przy komputerze do 01:40 \(pora snu \d\d:\d\d\)$/)
          await expect(answer(1, 'tak')).toHaveAttribute('aria-checked', 'true')
          await expect(page.getByTestId('checkin-1')).toHaveAttribute('aria-label', 'Spałem krócej niż zwykle?')
          await shot(page, `${c.id}-1-dopisek`)
        } else {
          // Unfold the questions (D1068: „Coś jest inaczej ▸”) and look at „Spałem krócej niż zwykle?”.
          if (await page.getByTestId('checkin-unfold').count()) await page.getByTestId('checkin-unfold').click()
          await expect(page.getByTestId('checkin-1')).toHaveAttribute('aria-label', 'Spałem krócej niż zwykle?', { timeout: 30_000 })
          await page.waitForTimeout(3_000)
          await expect(page.getByTestId('checkin-short-night')).toHaveCount(0)
          await expect(answer(1, 'tak')).toHaveAttribute('aria-checked', 'false')
          await shot(page, `${c.id}-1-bez-dopisku`)
        }
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
}
