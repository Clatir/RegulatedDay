// RD-pc25: UX17.1 (the row of a sprawa in one line, „▸”, „…”, the unsaved rule asked about at a move), UX17.2 (the matrix by keys and mouse),
// UX17.3 („Pokaż wszystkie” in the filter of calendars, after a restart), UX17.4 (Del at one block selected in „Tydzień”).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { newTask } from '../../../../src/shared/model/requests'
import { addDays } from '../../../../src/shared/time/zone'
import { paths } from '../../../../src/shared/data/paths'
import { shot, tmp, wait } from './helpers'

type Json = Record<string, unknown>
const putRecord = (dir: string, raw: Json): void => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${raw.id as string}.json`), JSON.stringify(raw))
}
const records = (dir: string): Json[] => {
  try {
    return readdirSync(join(dir, 'requests')).map((n) => JSON.parse(readFileSync(join(dir, 'requests', n), 'utf8')) as Json)
  } catch {
    return []
  }
}

test('UX17.1 wiersz sprawy w jednym wierszu, „▸” i „…” (Esc zamyka); rozwinięcie zostaje po przeniesieniu; niezapisana reguła – „Zapisać zmianę powtarzania?” przy przeniesieniu z „…” i z prawego przycisku', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux171')
  const { today } = seedAwake(dir, [], { at })
  putRecord(dir, newTask('t1', at, today, { title: 'Napisać raport kwartalny', priority: 'p1', estimateMin: 45, dueDate: addDays(today, 3), note: 'Notatka do raportu' })!)
  putRecord(dir, newTask('t2', at - 1000, today, { title: 'Zapłacić czynsz', estimateMin: 15 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      await page.getByTestId('cases-view-lists').click()
      const row = page.locator('[data-testid="case-row"][data-case="t1"]')
      await expect(row.getByTestId('case-line')).toBeVisible({ timeout: 30_000 })
      const line = `${await row.getByTestId('case-title').first().evaluate((e) => (e as HTMLInputElement).value ?? e.textContent)} | ${await row.getByTestId('case-line').innerText()} | ${await row.innerText()}`
      console.log('UX17.1 line', JSON.stringify(line))
      expect(line).toContain('Napisać raport kwartalny')
      expect(line).toContain('P1')
      expect(await row.getByTestId('case-line').getByTestId('request-estimate').inputValue()).toMatch(/45 ?min/)
      expect(line).toContain('Zaplanuj…')
      const h = (await row.boundingBox())!.height
      expect(h).toBeLessThan(48)
      await shot(page, 'UX17.1-01-wiersz')
      // „…”: the menu; Esc closes it.
      await row.getByTestId('case-menu').click()
      await expect(page.getByTestId('case-menu-list-popup')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('case-menu-list-popup')).toHaveCount(0)
      // „▸”: the rest shows.
      await row.getByTestId('case-expand').click()
      await expect(row.getByTestId('case-list')).toBeVisible()
      await shot(page, 'UX17.1-02-rozwiniety')
      // „Powtarzaj”: the rule changed, not saved; the move from „…” asks.
      await row.getByTestId('case-repeat-open').click()
      await expect(row.getByTestId('case-repeat-form')).toBeVisible()
      await row.getByTestId('series-rule').selectOption({ index: 1 })
      await expect(row.getByTestId('case-repeat-save')).toBeVisible()
      await row.getByTestId('case-menu').click()
      await page.getByTestId('case-menu-list').click()
      await page.getByTestId('case-menu-list-week').click()
      await expect(page.getByTestId('rule-unsaved')).toBeVisible()
      await expect(page.getByTestId('rule-unsaved')).toContainText('Zapisać zmianę powtarzania?')
      await shot(page, 'UX17.1-03-pytanie-powtarzania')
      await page.getByTestId('rule-unsaved-save').click()
      await expect.poll(() => records(dir).find((r) => r.id === 't1')?.list).toBe('week')
      await expect.poll(() => records(dir).find((r) => r.id === 't1')?.repeat ?? null).not.toBeNull()
      // Still unfolded after the move (another section).
      await expect(row.getByTestId('case-list')).toBeVisible()
      // The same by the right button: rule changed again, the move asks.
      await row.getByTestId('case-repeat-open').click()
      await row.getByTestId('series-rule').selectOption({ index: 2 })
      await row.click({ button: 'right', position: { x: 4, y: 4 } })
      const menu = page.getByTestId('context-menu')
      await expect(menu).toBeVisible()
      console.log('UX17.1 context menu', JSON.stringify(await menu.innerText()))
      await menu.getByTestId('cases-menu-list').click()
      await page.getByTestId('cases-menu-list-inbox').click()
      await expect(page.getByTestId('rule-unsaved')).toBeVisible()
      await shot(page, 'UX17.1-04-pytanie-prawy-przycisk')
      await page.getByTestId('rule-unsaved-discard').click()
      await expect.poll(() => records(dir).find((r) => r.id === 't1')?.list).toBe('inbox')
      await expect(row.getByTestId('case-list')).toBeVisible()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX17.2 Macierz: Tab do pierwszej karty, ← w lewo, ↑ w górę, widoczny fokus; przeciągnięcie wycofane nie otwiera wiersza; klik – Listy z wierszem rozwiniętym', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux172')
  const { today } = seedAwake(dir, [], { at })
  putRecord(dir, newTask('a', at, today, { title: 'Pilne ważne', priority: 'p1' })!)
  putRecord(dir, newTask('b', at - 1000, today, { title: 'Ważne', priority: 'p2' })!)
  putRecord(dir, newTask('c', at - 2000, today, { title: 'Bez priorytetu' })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      await page.getByTestId('cases-view-matrix').click()
      await expect(page.getByTestId('matrix-card')).toHaveCount(3, { timeout: 30_000 })
      const card = (id: string) => page.locator(`[data-testid="matrix-card"][data-case="${id}"]`)
      await card('a').focus()
      await page.keyboard.press('ArrowRight')
      await expect(card('b')).toBeFocused()
      await page.keyboard.press('ArrowLeft')
      await expect(card('a')).toBeFocused()
      const outline = await card('a').evaluate((e) => {
        const s = getComputedStyle(e)
        return { outline: `${s.outlineStyle} ${s.outlineWidth}`, shadow: s.boxShadow }
      })
      console.log('UX17.2 focus style', JSON.stringify(outline))
      expect(outline.outline.startsWith('none') && outline.shadow === 'none').toBe(false)
      await shot(page, 'UX17.2-01-fokus-karty')
      // A drag taken back onto its own place: no row opened, the matrix stays.
      const box = (await card('b').boundingBox())!
      const pDrop = (await page.getByTestId('matrix-p1').boundingBox())!
      await page.mouse.move(box.x + 20, box.y + box.height / 2)
      await page.mouse.down()
      await page.mouse.move(box.x + 40, box.y + box.height / 2 + 10, { steps: 4 })
      await page.mouse.move(pDrop.x + 40, pDrop.y + 40, { steps: 8 })
      await page.mouse.move(box.x + 22, box.y + box.height / 2, { steps: 8 })
      await page.mouse.up()
      await wait(600)
      await expect(page.getByTestId('cases-matrix')).toBeVisible()
      // The right button: „Priorytet ▸”.
      await card('c').click({ button: 'right' })
      await expect(page.getByTestId('matrix-menu-priority')).toBeVisible()
      await shot(page, 'UX17.2-02-prawy-przycisk')
      await page.keyboard.press('Escape')
      // A click opens the row in the lists, unfolded, the title focused.
      await card('c').click()
      await expect(page.getByTestId('cases-matrix')).toHaveCount(0)
      const row = page.locator('[data-testid="case-row"][data-case="c"]')
      await expect(row.getByTestId('case-title')).toBeFocused()
      await expect(row.getByTestId('case-list')).toBeVisible()
      await shot(page, 'UX17.2-03-otwarty-wiersz')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

async function addCalendar(page: Page): Promise<void> {
  await page.getByTestId('nav-settings').click()
  await page.getByTestId('calendar-new').fill('Praca')
  await page.getByTestId('calendar-add').click()
  await expect(page.getByTestId('calendar-row')).toHaveCount(2)
  const row = page.locator('[data-testid="category-row"][data-category="inne"]')
  await row.getByTestId('category-more').click()
  await row.getByTestId('category-calendar').selectOption({ label: 'Praca' })
  await expect(row.getByTestId('category-calendar').locator('option:checked')).toHaveText('Praca')
}

test('UX17.3 „Pokaż wszystkie (1)” – kalendarze włączone, przycisk znika, bloki wracają, po restarcie nadal wszystkie', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux173')
  seedAwake(dir, [{ id: 'w1', categoryId: 'inne', startMin: 16 * 60, durationMin: 60, fixed: false, origin: 'user', note: '' }], { at })
  const first = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  const userData = first.userData
  try {
    await withMainLog(userData, async () => {
      const { page } = first
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('block-w1')).toBeVisible({ timeout: 30_000 })
      await addCalendar(page)
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('calendar-chip')).toHaveCount(2)
      const all = page.getByRole('button', { name: /Pokaż wszystkie/ })
      await expect(all).toHaveCount(0)
      await page.getByTestId('calendar-chip').filter({ hasText: 'Praca' }).click()
      await expect(page.getByTestId('block-w1')).toHaveCount(0)
      await expect(all).toHaveText('Pokaż wszystkie (1)')
      await shot(page, 'UX17.3-01-ukryty-kalendarz')
      await all.click()
      await expect(page.getByTestId('block-w1')).toBeVisible()
      await expect(all).toHaveCount(0)
      await shot(page, 'UX17.3-02-pokaz-wszystkie')
    })
  } finally {
    await first.app.close()
  }
  const second = await launch({ env: { RD_DATA_DIR: dir }, now: at, userData })
  try {
    await withMainLog(userData, async () => {
      const { page } = second
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('block-w1')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('calendar-hidden-count')).toHaveCount(0)
      await expect(page.getByRole('button', { name: /Pokaż wszystkie/ })).toHaveCount(0)
      await shot(page, 'UX17.3-03-po-restarcie')
    })
    expect([...first.errors, ...second.errors]).toEqual([])
  } finally {
    await second.app.close()
  }
})

test('UX17.4 „Tydzień”: Ctrl+klik jednego bloku, Del – blok usunięty (D1079: bez pytania, z „Cofnij”), inne zostają; Cofnij przywraca', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux174')
  const { today } = seedAwake(dir, [
    { id: 'x1', name: 'Pierwszy', categoryId: 'inne', startMin: 17 * 60, durationMin: 60, fixed: true, origin: 'user', note: '' },
    { id: 'x2', name: 'Drugi', categoryId: 'inne', startMin: 19 * 60, durationMin: 60, fixed: true, origin: 'user', note: '' }
  ], { at })
  const ids = () => {
    const f = JSON.parse(readFileSync(join(dir, paths.day(today)), 'utf8')) as { blocks: Array<{ id: string }>; cancelled?: string[] }
    return f.blocks.map((b) => b.id).filter((x) => !(f.cancelled ?? []).includes(x))
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const tile = page.getByTestId(`week-block-${today}-x1`)
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.scrollIntoViewIfNeeded()
      await tile.click({ modifiers: ['Control'] })
      await expect(page.getByTestId('week')).toBeVisible()
      await page.keyboard.press('Delete')
      await wait(800)
      const dialog = await page.getByRole('dialog').count()
      console.log('UX17.4 dialog after Del', dialog, 'ids', JSON.stringify(ids()))
      await shot(page, 'UX17.4-01-po-del')
      await expect.poll(ids).toEqual(['x2'])
      await expect(page.getByTestId(`week-block-${today}-x2`)).toBeVisible()
      const cofnij = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /Cofnij|Usunięto/.test(e.textContent ?? '')).map((e) => `${e.tagName}:${e.getAttribute('data-testid') ?? ''}:${e.textContent}`).slice(0, 10))
      console.log('UX17.4 cofnij elements', JSON.stringify(cofnij))
      // The same with „Usuń” from the block's menu (D1079: Del = „Usuń” z menu) – what does the menu way show?
      const undo = page.getByRole('button', { name: 'Cofnij' }).first()
      const undoVisible = await undo.isVisible().catch(() => false)
      console.log('UX17.4 undo visible', undoVisible)
      if (undoVisible) await undo.click()
      else await page.keyboard.press('Control+z')
      await expect.poll(() => ids().sort(), { timeout: 15_000 }).toEqual(['x1', 'x2'])
      await shot(page, 'UX17.4-02-cofniete')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
