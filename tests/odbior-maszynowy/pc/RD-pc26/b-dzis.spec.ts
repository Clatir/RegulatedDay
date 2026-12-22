// RD-pc26: UX9.1, UX9.3, UX9.4, UX9.5, UX18.1, UX19.1 – „Dziś”: warnings in the side panel and the block's panel, the draft, the legend, the routine card, „Historia”, Ctrl+Z.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { settle, shot, tmp } from './helpers'

const ROUTINE = {
  schema: 1,
  id: 'r',
  name: 'Poranna',
  normal: ['woda', 'kot', 'okno', 'rozciaganie', 'plan'].map((id) => ({ id, name: id, min: 2 })),
  worse: [{ id: 'woda', name: 'woda', min: 2 }],
  archived: false
}

function seedRoutine(dir: string) {
  mkdirSync(join(dir, 'routines'), { recursive: true })
  writeFileSync(join(dir, 'routines', 'r.json'), JSON.stringify(ROUTINE))
}
const ids = (dayFile: string) => (JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string }> }).blocks.map((b) => b.id).sort()

async function wide(page: Page) {
  await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
}

test('UX9.1 UX9.5 ostrzeżenia dnia w panelu bocznym i panelu bloku; rutyna czeka; karta rutyny w panelu bocznym „Zakończ rutynę (3 z 5)”', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux91')
  seedRoutine(dataDir)
  // A routine begun at 14:50 (not ticked off) and a work block of 10 h from 15:30 – past the budget (9 h) and the maximum (19:00).
  const { dayFile } = seedAwake(
    dataDir,
    [
      { id: 'rut', categoryId: 'rutyny', startMin: 14 * 60 + 50, durationMin: 10, fixed: false, routine: 'r' },
      { id: 'a', categoryId: 'analiza', startMin: 15 * 60 + 30, durationMin: 600, fixed: false, origin: 'user', name: 'Długa analiza' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await wide(page)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const side = page.getByTestId('day-side')
      await expect(side.getByTestId('day-warnings')).toBeVisible({ timeout: 30_000 })
      const sideWarn = await side.getByTestId('day-warnings').innerText()
      console.log('UX9.1 side warnings:', sideWarn.replace(/\n+/g, ' | '))
      expect(sideWarn).toMatch(/19:00/)
      expect(sideWarn).toMatch(/\d+\s*h/)
      // Not in the morning plan.
      if (await page.getByTestId('morning-plan').count()) await expect(page.getByTestId('morning-plan').getByTestId('day-warnings')).toHaveCount(0)
      // UX9.5: the routine card in the side panel, not over the axis.
      const card = side.getByTestId('routine-card')
      await expect(card).toHaveCount(1)
      await expect(page.getByTestId('routine-card')).toHaveCount(1)
      for (const s of ['woda', 'kot', 'okno']) await card.getByTestId(`routine-card-step-${s}`).click()
      await expect(card.getByTestId('routine-card-save')).toHaveText('Zakończ rutynę (3 z 5)')
      await card.scrollIntoViewIfNeeded()
      await shot(page, 'UX9.5-01-karta-rutyny')
      await side.getByTestId('day-warnings').scrollIntoViewIfNeeded()
      await shot(page, 'UX9.1-01-panel-boczny')
      // The block's panel: the same warnings, and the routine waiting.
      await openBlock(page.getByTestId('block-a'))
      const ed = page.getByTestId('block-editor')
      await expect(ed).toBeVisible()
      await expect(ed.getByTestId('day-warnings')).toBeVisible()
      const edWarn = await ed.getByTestId('day-warnings').innerText()
      console.log('UX9.1 block warnings:', edWarn.replace(/\n+/g, ' | '))
      await expect(ed.getByTestId('routine-waiting')).toContainText('Rutyna „Poranna” czeka na kroki')
      await shot(page, 'UX9.1-02-panel-bloku')
      // Change the block (shorter by 1 h): the warnings change at once and stay in the open panel.
      const dur = ed.getByTestId('block-duration')
      await dur.fill('11h')
      await dur.press('Enter')
      await expect.poll(() => (JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; durationMin: number }> }).blocks.find((b) => b.id === 'a')!.durationMin, { timeout: 15_000 }).toBe(660)
      await expect(ed).toBeVisible()
      await expect(ed.getByTestId('day-warnings')).toBeVisible()
      await expect.poll(async () => await ed.getByTestId('day-warnings').innerText()).not.toBe(edWarn)
      console.log('UX9.1 block warnings after:', (await ed.getByTestId('day-warnings').innerText()).replace(/\n+/g, ' | '))
      await shot(page, 'UX9.1-03-po-zmianie')
      // „Pokaż kartę” shows the card.
      await ed.getByTestId('routine-waiting-show').click()
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      await expect(page.getByTestId('routine-card')).toBeInViewport()
      await shot(page, 'UX9.1-04-pokaz-karte')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX9.1 dzień miniony: ostrzeżenia bez rad', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux91p')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await wide(page)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Yesterday with a work day past the budget, written through the app's own data path.
      const yesterday = await page.evaluate(() => window.rd.dataView().then((v) => v.today))
      const y = new Date(`${yesterday}T12:00:00Z`)
      y.setUTCDate(y.getUTCDate() - 1)
      const yd = y.toISOString().slice(0, 10)
      writeFileSync(join(dataDir, 'days', yd.slice(0, 4), `${yd}.json`), JSON.stringify({ schema: 1, date: yd, dayType: 'zwykly', wakeMin: 360, blocks: [{ id: 'p', categoryId: 'analiza', startMin: 8 * 60, durationMin: 13 * 60, fixed: false, origin: 'user' }] }))
      await page.keyboard.press('PageUp')
      await settle(page)
      await page.waitForTimeout(800)
      const w = page.getByTestId('day-side').getByTestId('day-warnings')
      if (await w.count()) {
        const txt = await w.innerText()
        console.log('UX9.1 past warnings:', txt.replace(/\n+/g, ' | '))
        await w.scrollIntoViewIfNeeded()
      } else console.log('UX9.1 past: no warnings element')
      await shot(page, 'UX9.1-05-dzien-miniony')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX9.3 UX18.1 panel nowego bloku – szkic i podpisy; „Historia” z panelu bloku', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux93')
  const { today } = seedAwake(dataDir, [{ id: 'h1', categoryId: 'analiza', startMin: 17 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'Blok historii' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await wide(page)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-add').click()
      const ed = page.getByTestId('block-editor')
      await expect(ed).toBeVisible()
      await expect(ed.locator('h3').first()).toHaveText('Nowy blok')
      await expect(ed.getByTestId('block-draft-hint')).toHaveText('Zapisze się, gdy opuścisz panel · Esc – odrzuć')
      // A new block not yet saved has no „Historia”.
      await expect(ed.getByTestId('history-open')).toHaveCount(0)
      await shot(page, 'UX9.3-01-nowy-blok')
      await ed.getByTestId('block-name').fill('Szkic testowy')
      console.log('UX9.3 hint after typing (not committed):', await ed.getByTestId('block-draft-hint').innerText())
      await shot(page, 'UX9.3-02-wpisana-nazwa')
      // The promise kept: Esc (the field's own Esc first, if it takes it) throws the untouched draft away – nothing saved.
      const blocksNow = () => (JSON.parse(readFileSync(join(dataDir, 'days', today.slice(0, 4), `${today}.json`), 'utf8')) as { blocks: unknown[] }).blocks.length
      await page.keyboard.press('Escape')
      await settle(page)
      const after1 = await ed.isVisible()
      console.log('UX9.3 after 1st Esc editor visible:', after1, 'hint:', after1 ? await ed.getByTestId('block-draft-hint').innerText().catch(() => '(none)') : '-')
      if (after1) await page.keyboard.press('Escape')
      await expect(ed).toHaveCount(0)
      await page.waitForTimeout(800)
      expect(blocksNow()).toBe(1)
      // A field changed: the draft saves at once (D-rule: a draft stops being one at its first edit) – the panel shows the block, no „Esc – odrzuć”.
      await page.getByTestId('day-add').click()
      await expect(ed).toBeVisible()
      await ed.getByTestId('block-duration').fill('45min')
      await ed.getByTestId('block-duration').press('Tab')
      await settle(page)
      const h2 = await ed.getByTestId('block-draft-hint').innerText().catch(() => '(none)')
      console.log('UX9.3 hint after a field changed:', h2)
      expect(h2).not.toContain('Esc – odrzuć')
      await expect.poll(blocksNow, { timeout: 15_000 }).toBe(2)
      await shot(page, 'UX9.3-02b-ruszony')
      // The note: plain and enlarged.
      const note = ed.locator('[contenteditable="true"]').first()
      if (await note.count()) {
        await note.click()
        await expect(ed.getByTestId('note-esc-hint')).toHaveText('Esc – cofnij zmiany')
        await ed.getByTestId('note-expand').click()
        await expect(page.getByTestId('note-esc-hint')).toHaveText('Esc – pomniejsz')
        await shot(page, 'UX9.3-03-notatka-powieksz')
        await page.keyboard.press('Escape')
        await settle(page)
      } else console.log('UX9.3: no note editor in the block panel')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await settle(page)

      // UX18.1: a saved block – „Historia” in the panel's header opens the history of this day's plan, versions listed.
      await openBlock(page.getByTestId('block-h1'))
      const ed2 = page.getByTestId('block-editor')
      await ed2.getByTestId('block-duration').fill('1h30')
      await ed2.getByTestId('block-duration').press('Enter')
      await page.waitForTimeout(800)
      await ed2.getByTestId('block-duration').fill('2h')
      await ed2.getByTestId('block-duration').press('Enter')
      await page.waitForTimeout(800)
      const hb = ed2.getByTestId('history-open')
      await expect(hb).toHaveText('Historia')
      await hb.click()
      await expect(page.getByTestId('history-versions')).toBeVisible({ timeout: 15_000 })
      const sel = page.locator('[data-testid="history-record"].border-lamp')
      await expect(sel).toHaveCount(1)
      const selText = await sel.innerText()
      console.log('UX18.1 selected:', selText.replace(/\n+/g, ' | '), 'versions:', await page.getByTestId('history-version').count())
      const [y, m, d] = today.split('-')
      expect(selText).toMatch(new RegExp(`${Number(d)}\\.${m}\\.${y}|${today}|${d}\\.${m}`))
      expect(await page.getByTestId('history-version').count()).toBeGreaterThan(0)
      await shot(page, 'UX18.1-01-historia-dnia')

      // UX9.3: „Tydzień” – the line of gestures; the new block's popover says its save and Esc.
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('week-hint')).toBeVisible({ timeout: 15_000 })
      console.log('UX9.3 week hint:', await page.getByTestId('week-hint').innerText())
      await shot(page, 'UX9.3-04-tydzien')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX9.4 legenda energii pod „?”, okienko kosztu, podpowiedzi „Dzień w liczbach”', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux94')
  seedAwake(dataDir, [{ id: 'c1', categoryId: 'analiza', startMin: 16 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await wide(page)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // The energy lanes are off by default on a computer (machine pref energyLanes) – switched on as in Settings.
      await page.evaluate(() => window.rd.setPrefs({ energyLanes: true } as never))
      const t = page.getByTestId('energy-legend-toggle')
      await expect(t).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('energy-legend')).toHaveCount(0)
      await expect(t).toHaveAttribute('aria-expanded', 'false')
      await t.click()
      await expect(page.getByTestId('energy-legend')).toBeVisible()
      const legend = await page.getByTestId('energy-legend-cost').innerText()
      console.log('UX9.4 legend cost:', legend)
      await shot(page, 'UX9.4-01-legenda')
      await t.click()
      await expect(page.getByTestId('energy-legend')).toHaveCount(0)
      const label = page.getByTestId('block-c1-cost')
      await label.scrollIntoViewIfNeeded()
      await label.click()
      const pop = page.getByTestId('cost-pop')
      await expect(pop).toBeVisible()
      const head = await page.getByTestId('cost-pop-head').innerText()
      console.log('UX9.4 pop head:', head)
      const unit = legend.match(/koszt[^.]*punkt[a-z]* energii/)?.[0]
      expect(unit).toBeTruthy()
      expect(head).toContain(unit!)
      const box = (await pop.boundingBox())!
      const vp = page.viewportSize()!
      console.log('UX9.4 pop box', JSON.stringify(box), JSON.stringify(vp))
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(vp.width)
      expect(box.y + box.height).toBeLessThanOrEqual(vp.height)
      await shot(page, 'UX9.4-02-okienko-kosztu')
      await page.keyboard.press('Escape')
      // „Dzień w liczbach”: each number with a hint (title).
      const dl = page.getByTestId('day-side').locator('dl').first()
      const titles = await dl.locator('dt').evaluateAll((els) => els.map((e) => [(e as HTMLElement).innerText, e.getAttribute('title')]))
      console.log('UX9.4 numbers:', JSON.stringify(titles))
      expect(titles.length).toBeGreaterThan(3)
      for (const [, title] of titles) expect((title ?? '').length).toBeGreaterThan(10)
      await dl.locator('dt').first().hover()
      await shot(page, 'UX9.4-03-dzien-w-liczbach')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX19.1 Ctrl+Z cofa usunięcie bloku; w polu cofa wpis; przy dwóch „Cofnij” – nowszą zmianę', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux191')
  const { dayFile } = seedAwake(
    dataDir,
    [
      { id: 'u1', categoryId: 'inne', startMin: 16 * 60, durationMin: 60, fixed: false, name: 'Pierwszy' },
      { id: 'u2', categoryId: 'inne', startMin: 18 * 60, durationMin: 30, fixed: false, name: 'Drugi' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await wide(page)
      await expect(page.getByTestId('block-u2')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-u2'))
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.keyboard.press('Delete')
      await expect.poll(() => ids(dayFile), { timeout: 15_000 }).toEqual(['u1'])
      const toast = page.getByRole('status').filter({ has: page.getByTestId('toast-action') })
      await expect(toast).toHaveCount(1)
      await shot(page, 'UX19.1-01-usuniety')
      await page.locator('body').click({ position: { x: 5, y: 600 } }).catch(() => undefined)
      await page.keyboard.press('Control+z')
      await expect.poll(() => ids(dayFile), { timeout: 15_000 }).toEqual(['u1', 'u2'])
      await expect(page.getByTestId('block-u2')).toBeVisible()
      await expect(toast).toHaveCount(0)
      await shot(page, 'UX19.1-02-ctrlz')
      // In the name field: Ctrl+Z undoes the typing, not a block.
      await openBlock(page.getByTestId('block-u1'))
      const name = page.getByTestId('block-editor').getByTestId('block-name')
      await name.click()
      await name.press('End')
      await page.keyboard.type('XYZ')
      await expect(name).toHaveValue(/XYZ$/)
      await page.keyboard.press('Control+z')
      await settle(page)
      await page.waitForTimeout(800)
      await expect(name).not.toHaveValue(/XYZ$/)
      expect(ids(dayFile)).toEqual(['u1', 'u2'])
      await shot(page, 'UX19.1-03-pole')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await settle(page)
      // Two changes in a row (u1 then u2 deleted – one „Cofnij” toast at a time, D976; the earlier stays on the stack): Ctrl+Z brings back the newer first.
      await openBlock(page.getByTestId('block-u1'))
      await page.keyboard.press('Delete')
      await expect.poll(() => ids(dayFile), { timeout: 15_000 }).toEqual(['u2'])
      await openBlock(page.getByTestId('block-u2'))
      await page.keyboard.press('Delete')
      await expect.poll(() => ids(dayFile), { timeout: 15_000 }).toEqual([])
      console.log('UX19.1 toasts:', JSON.stringify(await page.getByRole('status').allInnerTexts()))
      await shot(page, 'UX19.1-04-dwa-cofnij')
      await page.keyboard.press('Control+z')
      await expect.poll(() => ids(dayFile), { timeout: 15_000 }).toEqual(['u2'])
      await shot(page, 'UX19.1-05-nowsza-cofnieta')
      // The older change (D976: it stays on the stack) – observed, not part of UX19.1.
      await page.keyboard.press('Control+z')
      await page.waitForTimeout(3000)
      console.log('UX19.1 after 2nd Ctrl+Z ids:', JSON.stringify(ids(dayFile)), 'toasts:', JSON.stringify(await page.locator('[role=status],[role=alert]').allInnerTexts()))
      await shot(page, 'UX19.1-06-druga-ctrlz')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
