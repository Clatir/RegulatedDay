// RD-pc26: UX9.2, UX18.2, UX18.3, UX18.4, UX15.3, UX15.5 – „Zatwierdź” double click, „Historia” of records, the history's filter and search,
// the error toast with „×”, F1 over a dialog, the room's hints.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { newTask } from '../../../../src/shared/model/requests'
import { settle, shot, tmp } from './helpers'

const putRecord = (dir: string, raw: Record<string, unknown>) => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${raw.id as string}.json`), JSON.stringify(raw))
}
const allText = (dir: string): string => {
  let out = ''
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name))
      else if (/\.(json|jsonl|log|ndjson)$/.test(e.name)) out += readFileSync(join(d, e.name), 'utf8')
    }
  }
  walk(dir)
  return out
}

test('UX9.2 „Zatwierdź” w nagłówku planu porannego – bez przewijania; dwuklik w oba – jedno zatwierdzenie', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux92')
  // A work block later today proposes the boundary; the day not approved – the morning plan asks.
  seedAwake(dataDir, [{ id: 'w', categoryId: 'analiza', startMin: 17 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const plan = page.getByTestId('morning-plan')
      await expect(plan).toBeVisible({ timeout: 30_000 })
      const head = page.getByTestId('morning-approve')
      await expect(head).toBeVisible()
      // In the card's header (no scrolling of the card): in view at once, above the card's steps.
      await expect(head).toBeInViewport()
      const hb = (await head.boundingBox())!
      const pb = (await plan.boundingBox())!
      console.log('UX9.2 header approve y', hb.y, 'card y', pb.y, 'card h', pb.height)
      expect(hb.y - pb.y).toBeLessThan(60)
      await shot(page, 'UX9.2-01-naglowek')
      const before = allText(dataDir).split('"boundary.approve"').length - 1
      // Double click on the header's, and then on the bottom one if it still stands.
      await head.dblclick()
      const bottom = page.getByTestId('boundary-approve')
      if (await bottom.isVisible().catch(() => false)) await bottom.dblclick().catch(() => undefined)
      await expect(page.getByTestId('boundary')).toContainText('Plan zatwierdzony', { timeout: 15_000 })
      await page.waitForTimeout(1500)
      const after = allText(dataDir).split('"boundary.approve"').length - 1
      console.log('UX9.2 boundary.approve events', before, '->', after)
      expect(after - before).toBe(1)
      await shot(page, 'UX9.2-02-zatwierdzony')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX18.2 UX18.3 „Historia” sprawy, rutyny, szablonu; rekord bez wersji; filtr i szukanie w Historii', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux182')
  const { today } = seedAwake(dataDir, [{ id: 'b1', categoryId: 'analiza', startMin: 17 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at })
  putRecord(dataDir, newTask('t1', at, today, { title: 'Napisać raport' })! as unknown as Record<string, unknown>)
  putRecord(dataDir, newTask('t3', at - 2000, today, { title: 'Posprzątać biurko' })! as unknown as Record<string, unknown>)
  mkdirSync(join(dataDir, 'routines'), { recursive: true })
  writeFileSync(join(dataDir, 'routines', 'r.json'), JSON.stringify({ schema: 1, id: 'r', name: 'Poranek', normal: [{ id: 'woda', name: 'woda', min: 2 }], worse: [], archived: false }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const selected = page.locator('[data-testid="history-record"].border-lamp')
      // A case changed (a version), „…” → „Historia”.
      await page.getByTestId('nav-requests').click()
      await page.getByTestId('cases-view-lists').click()
      const row = page.locator('[data-testid="case-row"][data-case="t1"]')
      await row.getByTestId('case-menu').click()
      await page.getByTestId('case-menu-priority').click()
      await page.getByTestId('case-menu-priority-p2').click()
      await page.waitForTimeout(600)
      await row.getByTestId('case-menu').click()
      await page.getByTestId('case-menu-history').click()
      await expect(page.getByTestId('history-versions')).toBeVisible({ timeout: 15_000 })
      await expect(selected).toHaveCount(1)
      await expect(selected).toContainText('Napisać raport')
      await shot(page, 'UX18.2-01-sprawa')
      // A record without versions: the history with the toast.
      await page.getByTestId('nav-requests').click()
      const row3 = page.locator('[data-testid="case-row"][data-case="t3"]')
      await row3.getByTestId('case-menu').click()
      await page.getByTestId('case-menu-history').click()
      await expect(page.getByRole('status').filter({ hasText: 'Ten rekord nie ma jeszcze wersji w historii.' })).toBeVisible({ timeout: 15_000 })
      await shot(page, 'UX18.2-02-bez-wersji')
      // The routine: renamed (a version), „Historia” in its editor.
      await page.getByTestId('nav-routines').click()
      await page.getByTestId('routine-item').filter({ hasText: 'Poranek' }).click()
      const rn = page.getByTestId('routine-editor').getByTestId('routine-name')
      await rn.fill('Poranna łazienka')
      await rn.press('Enter')
      await page.waitForTimeout(600)
      await page.getByTestId('routine-editor').getByTestId('history-open').click()
      await expect(page.getByTestId('history-versions')).toBeVisible({ timeout: 15_000 })
      await expect(selected).toContainText('Poranna łazienka')
      await shot(page, 'UX18.2-03-rutyna')
      // The template: „Historia” in its editor (with or without versions – the record is chosen or the toast says so).
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      const tname = (await page.getByTestId('template-item').first().innerText()).split('\n')[0]!
      await page.getByTestId('template-editor').getByTestId('history-open').click()
      await page.waitForTimeout(800)
      const tSel = (await selected.count()) ? await selected.innerText() : null
      const tToast = await page.getByRole('status').filter({ hasText: 'Ten rekord nie ma jeszcze wersji' }).count()
      console.log('UX18.2 template', tname, 'selected:', tSel, 'toast:', tToast)
      expect(tSel != null || tToast > 0).toBe(true)
      await shot(page, 'UX18.2-04-szablon')

      // UX18.3: the day changed too (a version of the day's plan).
      await page.getByTestId('nav-today').click()
      await openBlock(page.getByTestId('block-b1'))
      await page.getByTestId('block-editor').getByTestId('block-duration').fill('1h30')
      await page.getByTestId('block-editor').getByTestId('block-duration').press('Enter')
      await page.waitForTimeout(800)
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-history').click()
      await expect(page.getByTestId('history-record').first()).toBeVisible({ timeout: 15_000 })
      const count = page.getByTestId('count-history')
      const total = await page.getByTestId('history-record').count()
      await expect(count).toHaveText(`${total} z ${total}`)
      const filters = await page.getByTestId('filters-history').locator('[data-testid^="filter-"]').allInnerTexts()
      console.log('UX18.3 filters:', JSON.stringify(filters), 'total', total)
      expect(filters.every((f) => /\d+$/.test(f.replace(/\s+/g, '')))).toBe(true)
      await shot(page, 'UX18.3-01-lista')
      // Two words of the name without the Polish letters.
      await page.getByTestId('history-search').fill('lazienka poranna')
      await expect(page.getByTestId('history-record')).toHaveCount(1)
      await expect(page.getByTestId('history-record')).toContainText('Poranna łazienka')
      await expect(count).toHaveText(`1 z ${total}`)
      await shot(page, 'UX18.3-02-szukanie')
      await page.getByTestId('history-search').fill(today)
      await expect(page.getByTestId('history-record')).toHaveCount(1)
      await expect(page.getByTestId('history-record')).toContainText('Plan dnia')
      await expect(count).toHaveText(`1 z ${total}`)
      await page.getByTestId('history-search').fill('')
      // The kinds' filter: one kind narrows the list and the counter.
      const dayFilter = page.getByTestId('filter-day')
      const dayN = Number((await dayFilter.innerText()).replace(/\D/g, ''))
      await dayFilter.click()
      await expect(page.getByTestId('history-record')).toHaveCount(dayN)
      await expect(count).toHaveText(`${dayN} z ${total}`)
      await shot(page, 'UX18.3-03-filtr')
      await page.getByTestId('filters-clear').click()
      await expect(count).toHaveText(`${total} z ${total}`)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX18.4 błąd zapisu stoi do „×”, nie dubluje się; „×” nie zamyka panelu bloku', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux184')
  const { dayFile } = seedAwake(dataDir, [{ id: 'e1', categoryId: 'analiza', startMin: 17 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('block-e1')).toBeVisible({ timeout: 30_000 })
      // The day's file made impossible to write (a folder in its place) – a real failure of the save.
      rmSync(dayFile)
      mkdirSync(dayFile)
      await openBlock(page.getByTestId('block-e1'))
      const dur = page.getByTestId('block-editor').getByTestId('block-duration')
      await dur.fill('1h30')
      await dur.press('Enter')
      const alert = page.getByRole('alert')
      await expect(alert.first()).toBeVisible({ timeout: 15_000 })
      const t1 = await alert.allInnerTexts()
      console.log('UX18.4 alerts:', JSON.stringify(t1))
      await shot(page, 'UX18.4-01-blad')
      await page.waitForTimeout(12_000)
      await expect(alert.first()).toBeVisible()
      // The same failure again: not doubled.
      await dur.fill('2h')
      await dur.press('Enter')
      await page.waitForTimeout(2000)
      const t2 = await alert.allInnerTexts()
      console.log('UX18.4 alerts after 2nd:', JSON.stringify(t2))
      expect(new Set(t2).size).toBe(t2.length)
      await shot(page, 'UX18.4-02-po-12s')
      const close = alert.first().getByRole('button', { name: /×|Zamknij/ })
      await close.click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      console.log('UX18.4 alerts after ×:', JSON.stringify(await alert.allInnerTexts()))
      await shot(page, 'UX18.4-03-po-x')
    })
    console.log('UX18.4 errors', JSON.stringify(errors))
  } finally {
    await app.close()
  }
})

test('UX15.3 F1 – lista skrótów; drugi F1 zamyka; przy otwartym oknie dialogowym nic', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux153')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.keyboard.press('F1')
      const dlg = page.getByRole('dialog')
      await expect(dlg).toHaveCount(1)
      const txt = await dlg.innerText()
      for (const k of ['PgUp', 'PgDn', 'Home', 'F1', 'Del', 'Shift']) expect(txt, k).toContain(k)
      await shot(page, 'UX15.3-01-skroty')
      await page.keyboard.press('F1')
      await expect(dlg).toHaveCount(0)
      // „Skróty (F1)” at the bottom of the side menu.
      const menu = page.getByRole('button', { name: /Skróty/ }).last()
      await menu.click()
      await expect(dlg).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(dlg).toHaveCount(0)
      // A dialog open („Jak to działa” from Ctrl K is one; use the settings' cost scale dialog): F1 does nothing.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click()
      await page.getByTestId('cost-scale-open').click()
      await expect(page.getByTestId('cost-scale-dialog')).toBeVisible()
      const before = await page.getByRole('dialog').count()
      await page.keyboard.press('F1')
      await settle(page)
      await page.waitForTimeout(400)
      expect(await page.getByRole('dialog').count()).toBe(before)
      expect(await page.getByText('PgUp').count()).toBe(0)
      await shot(page, 'UX15.3-02-f1-nad-dialogiem')
      await page.keyboard.press('Escape')
      // The settings no longer carry the list.
      await expect(page.getByTestId('settings-toc')).toBeVisible()
      expect(await page.locator('main').getByText('PgUp').count()).toBe(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX15.5 Pokój: nota o nutach z „?”, podpowiedź statusu dnia', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux155')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-room').click()
      const note = page.getByTestId('room-note')
      await expect(note).toBeVisible({ timeout: 15_000 })
      console.log('UX15.5 note:', (await note.innerText()).replace(/\n+/g, ' | '))
      const days = page.locator('[data-testid^="room-day-"]')
      const n = await days.count()
      const titles = await days.evaluateAll((els) => els.map((e) => [(e as HTMLElement).dataset.testid, e.getAttribute('title')]))
      console.log('UX15.5 days:', n, JSON.stringify(titles.slice(0, 4)))
      for (const [, t] of titles) expect((t ?? '').length).toBeGreaterThan(20)
      if (n) await days.first().hover()
      await shot(page, 'UX15.5-01-pokoj')
      await note.locator('[data-testid^="help-"]').first().click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await shot(page, 'UX15.5-02-pomoc')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
