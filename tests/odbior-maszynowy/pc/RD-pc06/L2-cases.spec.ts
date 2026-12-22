// RD-pc06 · L2.1–L2.3: „Sprawy” (D383, D384, D402, D408). L2.1 – the page (Ctrl N, defaults, empty title, lists, „Zrobione” 7 days,
// „+ Prośba”, remove + „Cofnij”, Ctrl K); L2.2 – a task dragged onto the axis of a day to come over a flexible block (push apart,
// a fixed stays), „Cofnij”, „Zaplanuj”, no „Powtarzaj”; L2.3 – „Zadanie zrobione?” in the bar after a run block (quiet, „Tak”,
// „Wraca na listę”).
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'
import { newTask } from '../../../../src/shared/model/requests'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { shot } from './helpers'

type Json = Record<string, unknown>
const rj = (f: string): Json | null => {
  try {
    return JSON.parse(readFileSync(f, 'utf8')) as Json
  } catch {
    return null
  }
}
const records = (dir: string): Json[] => {
  try {
    return readdirSync(join(dir, 'requests')).filter((n) => n.endsWith('.json')).map((n) => rj(join(dir, 'requests', n))).filter((r): r is Json => r != null)
  } catch {
    return []
  }
}
const putRecord = (dir: string, raw: Json) => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${raw.id as string}.json`), JSON.stringify(raw))
}
const blocksOf = (dir: string, date: string) => {
  const raw = rj(join(dir, paths.day(date)))
  return raw ? dayFileFrom(raw, date).blocks : []
}
const task = (today: string, id: string, title: string, extra: Json = {}): Json => ({ ...newTask(id, Date.now() - 3600_000, today, { title, list: 'today' })!, ...extra })

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, hold?: () => Promise<void>) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x - 12, from.y + 4, { steps: 3 })
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await hold?.()
  await page.mouse.up()
}

test('L2.1 „Sprawy”: Ctrl N (30 min, „Inne”, Skrzynka), pusty tytuł odrzucony, listy, „Zrobione” 7 dni i „Pokaż starsze”, „+ Prośba”, usuń + „Cofnij”, Ctrl K', async () => {
  test.setTimeout(300_000)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc06-l21-'))
  const { today } = seedAwake(dir, [])
  const old = Date.parse(`${addDays(today, -12)}T12:00:00Z`)
  putRecord(dir, task(today, 'old1', 'Stara sprawa zrobiona', { list: 'done', state: 'done', doneAt: old, listDay: addDays(today, -12) }))
  putRecord(dir, task(today, 'rec1', 'Świeżo zrobiona', { list: 'done', state: 'done', doneAt: Date.now() - 86400_000, listDay: addDays(today, -1) }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('nav-requests')).toContainText('Sprawy')
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      // Empty title in the new field: refused with a message.
      await page.keyboard.press('Control+KeyN')
      await expect(page.getByTestId('case-add-title')).toBeFocused()
      await page.getByTestId('case-add-title').press('Enter')
      await page.waitForTimeout(800)
      const addArea = await page.getByTestId('case-add').innerText()
      console.log('L2.1 pusty tytuł – pole:', JSON.stringify(addArea), 'dymki:', JSON.stringify(await page.locator('[data-toast] [role="status"], [data-toast] [role="alert"]').allInnerTexts()))
      expect(records(dir).filter((r) => r.kind === 'task' && r.list !== 'done')).toHaveLength(0)
      await page.getByTestId('case-add-title').fill('Napisać raport')
      await page.getByTestId('case-add-title').press('Enter')
      const inbox = page.getByTestId('cases-inbox-list').getByTestId('case-row')
      await expect(inbox).toHaveCount(1)
      await expect.poll(() => records(dir).filter((r) => r.title === 'Napisać raport').map((r) => [r.kind, r.list, r.estimateMin, r.categoryId])).toEqual([['task', 'inbox', 30, 'inne']])
      const row = inbox.first()
      await expect(row.getByTestId('request-estimate')).toHaveValue('30 min')
      // An empty title of an existing task: refused, the old one stays.
      await row.getByTestId('case-title').fill('')
      await row.getByTestId('case-title').press('Enter')
      await expect(row.getByTestId('case-title')).toHaveValue('Napisać raport')
      const err = await row.locator('[role="alert"]').allInnerTexts()
      console.log('L2.1 pusty tytuł istniejącego – komunikat:', JSON.stringify(err))
      await shot(page, 'L2.1-1-nowe-zadanie-skrzynka')
      // Estimate, category, note.
      await row.getByTestId('request-estimate').fill('1h30')
      await row.getByTestId('request-estimate').press('Enter')
      await row.getByTestId('case-expand').click()
      await row.getByTestId('request-note').fill('dla zarządu')
      await row.getByTestId('request-note').press('Enter')
      const cats = await row.getByTestId('case-category').locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))
      const other = cats.find((c) => c !== 'inne')!
      await row.getByTestId('case-category').selectOption(other)
      await expect.poll(() => records(dir).filter((r) => r.title === 'Napisać raport').map((r) => [r.estimateMin, r.note, r.categoryId])).toEqual([[90, 'dla zarządu', other]])
      // Lists: „Dziś” (header with the sum), „Kiedyś / Może”, „Zrobione”.
      await row.getByTestId('case-list').selectOption('today')
      await expect(page.getByTestId('cases-today-list').getByTestId('case-row')).toHaveCount(1)
      await expect(page.getByTestId('cases-today-title')).toHaveText('Dziś · 1 h 30 min')
      await shot(page, 'L2.1-2-dzis-z-suma')
      const trow = page.getByTestId('cases-today-list').getByTestId('case-row').first()
      if (!(await trow.getByTestId('case-list').isVisible())) await trow.getByTestId('case-expand').click()
      await trow.getByTestId('case-list').selectOption('someday')
      await expect(page.getByTestId('cases-someday-list').getByTestId('case-row')).toHaveCount(1)
      const srow = page.getByTestId('cases-someday-list').getByTestId('case-row').first()
      if (!(await srow.getByTestId('case-done').isVisible())) await srow.getByTestId('case-expand').click()
      await srow.getByTestId('case-done').click()
      await expect.poll(() => records(dir).filter((r) => r.title === 'Napisać raport').map((r) => r.list)).toEqual(['done'])
      // „Zrobione”: 7 days; the older one behind „Pokaż starsze”.
      const titles = (id: string) => page.getByTestId(id).locator('[data-testid="case-title"], [data-testid="case-title-text"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value ?? (e as HTMLElement).innerText))
      await expect.poll(() => titles('cases-done-list')).toEqual(expect.arrayContaining(['Napisać raport', 'Świeżo zrobiona']))
      expect(await titles('cases-done-list')).not.toContain('Stara sprawa zrobiona')
      console.log('L2.1 Zrobione (7 dni):', JSON.stringify(await titles('cases-done-list')))
      await page.getByTestId('cases-older').click()
      await expect.poll(() => titles('cases-done')).toContain('Stara sprawa zrobiona')
      console.log('L2.1 po „Pokaż starsze”:', JSON.stringify(await titles('cases-done')))
      await shot(page, 'L2.1-3-zrobione-starsze')
      // „+ Prośba”: person and estimate.
      await page.getByTestId('request-new').click()
      const req = page.getByTestId('cases-inbox-list').getByTestId('case-row').first()
      await expect(req).toBeVisible()
      const person = req.getByTestId('request-person')
      console.log('L2.1 prośba – pole osoby:', await person.evaluate((el) => el.tagName), JSON.stringify(await req.innerText()))
      console.log('L2.1 prośba – osoby do wyboru:', JSON.stringify(await person.locator('option').allInnerTexts()))
      await req.getByTestId('request-estimate').fill('20')
      await req.getByTestId('request-estimate').press('Enter')
      await expect.poll(() => records(dir).filter((r) => r.kind === 'request').map((r) => [r.estimateMin, r.person != null]), { timeout: 15_000 }).toEqual([[20, false]])
      console.log('L2.1 prośba w pliku:', JSON.stringify(records(dir).find((r) => r.kind === 'request')))
      console.log('L2.1 liczniki:', JSON.stringify(await page.getByTestId('request-counters').allInnerTexts()))
      await shot(page, 'L2.1-4-prosba')
      // Remove a sprawa and „Cofnij”.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('nav-requests').click()
      await page.getByTestId('cases-older').click().catch(() => undefined)
      const drow = page.getByTestId('case-row').filter({ has: page.locator('[data-testid="case-title"][value="Świeżo zrobiona"]') }).first()
      const target = (await drow.count()) ? drow : page.getByTestId('cases-done-list').getByTestId('case-row').filter({ hasText: 'Świeżo zrobiona' }).first()
      if (!(await target.getByTestId('request-remove').isVisible())) await target.getByTestId('case-expand').click()
      await target.getByTestId('request-remove').click()
      await expect.poll(() => records(dir).some((r) => r.id === 'rec1'), { timeout: 15_000 }).toBe(false)
      await page.getByTestId('toast-action').last().click()
      await expect.poll(() => records(dir).find((r) => r.id === 'rec1')?.title, { timeout: 15_000 }).toBe('Świeżo zrobiona')
      // Ctrl K: the title → the row on this page.
      await page.getByTestId('nav-today').click()
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('Napisać raport')
      const hits = page.getByTestId('search-hit')
      await expect(hits.first()).toBeVisible({ timeout: 15_000 })
      console.log('L2.1 Ctrl K:', JSON.stringify(await hits.evaluateAll((els) => els.map((e) => [e.getAttribute('data-kind'), (e as HTMLElement).innerText]))))
      const caseHit = page.locator('[data-testid="search-hit"]').filter({ hasText: 'Napisać raport' }).first()
      for (let i = 0; i < 12 && (await caseHit.getAttribute('aria-selected')) !== 'true'; i++) await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('requests')).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(800)
      const focused = await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.value ?? document.activeElement?.textContent ?? '')
      console.log('L2.1 Ctrl K – fokus na:', JSON.stringify(focused))
      expect(focused).toContain('Napisać raport')
      await shot(page, 'L2.1-5-ctrlk-wiersz')
      // No „osoba: ?” for a task anywhere on the page.
      expect(await page.getByTestId('requests').innerText()).not.toContain('osoba: ?')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('L2.2 zadanie przeciągnięte na oś dnia przyszłego na zajęte miejsce: rozsuwa elastyczne, stały zostaje, „Cofnij”; „Zaplanuj”; „Powtarzaj” niedostępne', async () => {
  test.setTimeout(300_000)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc06-l22-'))
  const { today } = seedAwake(dir, [])
  const day = addDays(today, 2)
  seedPlainDay(dir, day, 7 * 60)
  const raw = rj(join(dir, paths.day(day)))!
  writeFileSync(join(dir, paths.day(day)), JSON.stringify({ ...raw, blocks: [
    { id: 'f1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, name: 'Elastyczny A' },
    { id: 'f2', categoryId: 'inne', startMin: 11 * 60, durationMin: 30, fixed: false, name: 'Elastyczny B' },
    { id: 's1', categoryId: 'inne', startMin: 12 * 60, durationMin: 60, fixed: true, name: 'Stały C' }
  ] }))
  putRecord(dir, task(today, 't1', 'Przygotować slajdy', { estimateMin: 60 }))
  putRecord(dir, task(today, 't2', 'Zadzwonić do banku', { estimateMin: 15 }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-f1')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('cases-panel-today')).toContainText('Przygotować slajdy')
      await page.getByTestId('timeline-axis').evaluate((el) => el.scrollIntoView({ block: 'start' }))
      const ax = page.getByTestId('timeline-axis')
      const box = (await ax.boundingBox())!
      const lo = Number(await ax.getAttribute('data-lo'))
      const ppm = Number(await ax.getAttribute('data-ppm'))
      // Scroll so that 10:00 is in view.
      await page.getByTestId('block-f1').scrollIntoViewIfNeeded()
      const box2 = (await ax.boundingBox())!
      const at10 = { x: box2.x + box2.width / 3, y: box2.y + (10 * 60 - lo) * ppm + 1 }
      console.log('L2.2 oś:', JSON.stringify({ lo, ppm, y: box.y, y2: box2.y }))
      const chip = page.getByTestId('cases-panel-today').getByTestId('case-chip').filter({ hasText: 'Przygotować slajdy' }).first()
      const cb = (await chip.boundingBox())!
      let ghost = ''
      await drag(page, { x: cb.x + Math.min(cb.width / 2, 60), y: cb.y + cb.height / 2 }, at10, async () => {
        await expect(page.getByTestId('case-ghost')).toBeVisible()
        ghost = await page.getByTestId('case-ghost').innerText()
        await shot(page, 'L2.2-1-pasmo-przy-przeciaganiu')
      })
      console.log('L2.2 pasmo:', JSON.stringify(ghost))
      await expect.poll(() => blocksOf(dir, day).filter((b) => b.task === 't1').length, { timeout: 15_000 }).toBe(1)
      const bs = blocksOf(dir, day)
      const nb = bs.find((b) => b.task === 't1')!
      console.log('L2.2 bloki po upuszczeniu:', JSON.stringify(bs.map((b) => [b.id, b.name ?? null, b.categoryId, b.startMin, b.durationMin, b.fixed, b.task ?? null])))
      expect([nb.startMin, nb.durationMin, nb.categoryId]).toEqual([600, 60, 'inne'])
      await expect(page.getByTestId(`block-${nb.id}`)).toContainText('Przygotować slajdy')
      const byId = Object.fromEntries(bs.map((b) => [b.id, b.startMin]))
      expect(byId.s1).toBe(720)
      expect(byId.f1).toBeGreaterThanOrEqual(660)
      const barP = await viewPage(app, 'bar')
      await page.waitForTimeout(1000)
      console.log('L2.2 pasek pulpitu:', JSON.stringify(await barP.locator('body').innerText()))
      console.log('L2.2 dymki okna:', JSON.stringify(await page.locator('[data-toast] [role="status"]').allInnerTexts()))
      await expect(page.getByTestId('cases-panel-today')).toContainText('zaplanowane')
      console.log('L2.2 panel:', JSON.stringify(await page.getByTestId('cases-panel-today').innerText()))
      await shot(page, 'L2.2-2-po-upuszczeniu')
      // The block's panel: no „Powtarzaj”, the note instead.
      await page.getByTestId(`block-${nb.id}`).click()
      await expect(page.getByTestId('series-unavailable')).toBeVisible()
      console.log('L2.2 panel bloku zadania:', await page.getByTestId('series-unavailable').innerText())
      await expect(page.getByTestId('series-rule')).toHaveCount(0)
      await page.getByTestId('series-unavailable').scrollIntoViewIfNeeded()
      await shot(page, 'L2.2-3-powtarzaj-niedostepne')
      await page.getByTestId('block-editor-close').click()
      // „Cofnij” in the corner: the block gone, the task without „zaplanowane”.
      await page.locator('[data-toast]').getByTestId('toast-action').first().click()
      await expect.poll(() => blocksOf(dir, day).some((b) => b.task === 't1'), { timeout: 15_000 }).toBe(false)
      await expect.poll(() => records(dir).find((r) => r.id === 't1')?.block ?? null).toBeNull()
      const after = Object.fromEntries(blocksOf(dir, day).map((b) => [b.id, b.startMin]))
      console.log('L2.2 po Cofnij:', JSON.stringify(after))
      expect(after).toEqual({ f1: 600, f2: 660, s1: 720 })
      // „Zaplanuj” on the other task (on the page).
      await page.getByTestId('nav-requests').click()
      const r2 = page.getByTestId('case-row').filter({ has: page.locator('[value="Zadzwonić do banku"]') }).first()
      await r2.getByTestId('case-plan-open').click()
      await expect(page.getByTestId('case-plan-form')).toBeVisible()
      console.log('L2.2 Zaplanuj – formularz:', JSON.stringify((await page.getByTestId('case-plan-form').innerText()).slice(0, 300)))
      await shot(page, 'L2.2-4-zaplanuj')
      await page.getByTestId('case-plan-save').click()
      await expect.poll(() => records(dir).find((r) => r.id === 't2')?.block ?? null, { timeout: 15_000 }).not.toBeNull()
      const t2 = records(dir).find((r) => r.id === 't2')!
      console.log('L2.2 Zaplanuj – zapis:', JSON.stringify([t2.day, t2.block]), 'bloki dnia:', JSON.stringify(blocksOf(dir, t2.day as string).filter((b) => b.task === 't2').map((b) => [b.startMin, b.durationMin])))
      expect(blocksOf(dir, t2.day as string).filter((b) => b.task === 't2')).toHaveLength(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('L2.3 „Zadanie zrobione?” w pasku po końcu bloku zadania – cicho, „Tak” → Zrobione, „Wraca na listę” zdejmuje „zaplanowane”', async () => {
  test.setTimeout(300_000)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc06-l23-'))
  const { today } = seedAwake(dir, [
    { id: 'b1', categoryId: 'inne', startMin: 5 * 60, durationMin: 30, fixed: false, task: 't1' },
    { id: 'b2', categoryId: 'inne', startMin: 6 * 60, durationMin: 30, fixed: false, task: 't2' }
  ])
  putRecord(dir, task(today, 't1', 'Wysłać fakturę', { day: today, block: 'b1' }))
  putRecord(dir, task(today, 't2', 'Umyć okna', { day: today, block: 'b2' }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-b1')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      // Before any run: no question.
      await page.waitForTimeout(1500)
      expect(await bar.locator('body').innerText()).not.toContain('Zadanie zrobione')
      for (const b of ['b1', 'b2']) {
        const s = await page.evaluate((id) => window.rd.timer({ a: 'start', block: id } as never), b)
        console.log(`L2.3 start ${b}:`, JSON.stringify(s))
        await page.waitForTimeout(1500)
        const f = await page.evaluate((id) => window.rd.timer({ a: 'finish', block: id, done: true } as never), b)
        console.log(`L2.3 koniec ${b}:`, JSON.stringify(f))
        await page.waitForTimeout(1000)
      }
      const q = bar.getByText(/Zadanie zrobione\?/)
      await expect(q.first()).toBeVisible({ timeout: 60_000 }).catch(async () => {
        // Quiet mode / no room: in „⋯”.
        console.log('L2.3 pasek bez linii – tekst:', JSON.stringify(await bar.locator('body').innerText()))
      })
      const barText = await bar.locator('body').innerText()
      console.log('L2.3 pasek:', JSON.stringify(barText))
      await bar.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc06/L2.3-1-pasek-pytanie.png' })
      expect(barText).toMatch(/Zadanie zrobione\? „(Wysłać fakturę|Umyć okna)”/)
      const dots = await bar.locator('[data-testid*="dot"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
      console.log('L2.3 kropki w pasku:', JSON.stringify(dots))
      // Answer „Tak” for the first shown, „Wraca na listę” for the other.
      const answer = async (label: string) => {
        const line = bar.locator('[data-testid^="bar-line-task:"]').first()
        await expect(line).toBeVisible({ timeout: 30_000 })
        const title = (await line.innerText()).match(/Zadanie zrobione\? „([^”]+)”/)?.[1]
        console.log('L2.3 linia:', await line.getAttribute('data-testid'), JSON.stringify(await line.innerText()))
        await line.getByRole('button', { name: label, exact: true }).click()
        return title
      }
      const first = await answer('Tak')
      console.log('L2.3 „Tak” dla:', first)
      const firstId = first === 'Wysłać fakturę' ? 't1' : 't2'
      await expect.poll(() => records(dir).find((r) => r.id === firstId)?.list, { timeout: 15_000 }).toBe('done')
      const second = await answer('Wraca na listę')
      console.log('L2.3 „Wraca na listę” dla:', second)
      const secondId = firstId === 't1' ? 't2' : 't1'
      await expect.poll(() => records(dir).find((r) => r.id === secondId)?.block ?? null, { timeout: 15_000 }).toBeNull()
      console.log('L2.3 rekordy:', JSON.stringify(records(dir).map((r) => [r.id, r.list, r.block, r.state])))
      await page.waitForTimeout(3000)
      expect(await bar.locator('body').innerText()).not.toContain('Zadanie zrobione')
      await bar.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc06/L2.3-2-pasek-po-odpowiedziach.png' })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
