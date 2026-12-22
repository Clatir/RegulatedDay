// R1–R5 (D476, D492, D497, D498; changed by D708, D720): parallel blocks in „Dziś”, the limit of blocks at once, „Tydzień” / „3 dni”, overlapping tiles
// side by side (background blocks too, in „Dziś” and „Szablony”).
import { readFileSync } from 'node:fs'
import { expect, test, type Page, type Locator } from '@playwright/test'
import { launch } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { paths } from '../../../../src/shared/data/paths'
import { planBlock } from '../../../../src/shared/model/plan'
import { seedRecords, shot, tmp, write, NO_SESSIONS } from './helpers'
import { join } from 'node:path'

/** Tue 17.11.2026 12:00 Polish; tomorrow Wed 18.11; next week Mon 23.11 – Sun 29.11. */
const NOW = Date.parse('2026-11-17T11:00:00Z')
const TOMORROW = '2026-11-18'
const own = (id: string, h: number, m: number, durationMin = 60, extra: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin: h * 60 + m, durationMin, fixed: false, origin: 'user', name: id.toUpperCase(), ...extra })

type Raw = { id: string; startMin: number; alongside?: string | null }
const fileOf = (dir: string, date: string) => () => Object.fromEntries((JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')) as { blocks: Raw[] }).blocks.map((b) => [b.id, [b.startMin, b.alongside ?? null]]))

async function start(dir: string, date: string, blocks: Array<Record<string, unknown>>) {
  seedAwake(dir, [], { at: NOW })
  write(dir, paths.day(date), { schema: 1, date, dayType: 'zwykly', sessions: NO_SESSIONS, blocks })
  const l = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  await l.page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
  await expect(l.page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
  return l
}

/** Grab `src` at `fx` of its width, carry it onto `dst` at `tx` of its width, keep holding. */
async function hold(page: Page, src: Locator, dst: Locator, fx: number, tx: number, ty = 30) {
  const s = (await src.boundingBox())!
  await page.mouse.move(s.x + s.width * fx, s.y + 20)
  await page.mouse.down()
  await page.mouse.move(s.x + s.width * fx, s.y - 40, { steps: 4 })
  const d = (await dst.boundingBox())!
  await page.mouse.move(d.x + d.width * tx, d.y + ty, { steps: 8 })
}

test('R1 blok upuszczony na prawą część innego staje obok – podgląd, linia grupy, „Cofnij”', async () => {
  const dir = tmp('r1')
  const { app, page } = await start(dir, TOMORROW, [own('a', 13, 0), own('c', 14, 0), own('b', 16, 0, 90)])
  const file = fileOf(dir, TOMORROW)
  try {
    await page.getByTestId('day-next').click()
    const a = page.getByTestId('block-a')
    const b = page.getByTestId('block-b')
    await b.scrollIntoViewIfNeeded()
    // As the point says: B by the RIGHT part of its tile onto the right part of A – since D720 that is a swap.
    await hold(page, b, a, 0.8, 0.85)
    const swapHint = await page.getByTestId('swap-hint').innerText().catch(() => null)
    console.log('R1 chwyt z prawej:', swapHint)
    await shot(page, 'R1-01-chwyt-prawa-zamiana-D720')
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await page.waitForTimeout(500)
    console.log('R1 po Esc:', JSON.stringify(file()))
    // B by the left part onto the right part of A: parallel.
    await b.scrollIntoViewIfNeeded()
    await hold(page, b, a, 0.3, 0.85)
    await expect(page.getByTestId('parallel-hint')).toHaveText(/^Równolegle z (A|PA)$/)
    await expect(page.getByTestId('block-c')).toContainText('14:00')
    await shot(page, 'R1-02-podglad-rownolegle')
    await page.mouse.up()
    await expect.poll(file).toEqual({ a: [780, null], c: [840, null], b: [780, 'a'] })
    await expect(a).toHaveAttribute('data-lane', '0/2')
    await expect(b).toHaveAttribute('data-lane', '1/2')
    const line = page.getByTestId('group-line-today')
    await expect(line).toContainText('Równolegle z A')
    console.log('R1 linia grupy:', JSON.stringify(await line.innerText()))
    const toastText = await page.getByRole('status').allInnerTexts()
    console.log('R1 dymki:', JSON.stringify(toastText))
    await shot(page, 'R1-03-po-upuszczeniu')
    // „Cofnij”: the toast's, if any, else the bar's undo (Ctrl+Z).
    const toast = page.getByRole('status').filter({ hasText: 'Równolegle z' }).getByTestId('toast-action')
    if (await toast.count()) await toast.first().click()
    else await page.keyboard.press('Control+z')
    await expect.poll(file).toEqual({ a: [780, null], c: [840, null], b: [960, null] })
    await shot(page, 'R1-04-cofnij')
  } finally {
    await app.close()
  }
})

test('R2 grupa: odciągnięcie pierwszego bloku zostawia pozostałe razem; nowy „Początek” wyjmuje z grupy', async () => {
  const dir = tmp('r2')
  const { app, page } = await start(dir, TOMORROW, [own('a', 13, 0), own('b', 16, 0), own('d', 18, 30)])
  const file = fileOf(dir, TOMORROW)
  try {
    await page.getByTestId('day-next').click()
    const a = page.getByTestId('block-a')
    const b = page.getByTestId('block-b')
    const d = page.getByTestId('block-d')
    await b.scrollIntoViewIfNeeded()
    await hold(page, b, a, 0.3, 0.85)
    await page.mouse.up()
    await expect.poll(file).toEqual({ a: [780, null], b: [780, 'a'], d: [1110, null] })
    // The toast „Równolegle z … · Cofnij” – nothing stands after.
    await expect(page.getByRole('status').filter({ hasText: /Równolegle z A/ })).toBeVisible()
    await shot(page, 'R2-01-dymek-rownolegle-cofnij')
    await expect(b).toHaveAttribute('data-lane', '1/2')
    await d.scrollIntoViewIfNeeded()
    await hold(page, d, a, 0.3, 0.9)
    await page.mouse.up()
    await expect.poll(file).toMatchObject({ a: [780, null], b: [780, 'a'], d: [780, expect.anything()] })
    await expect(d).toHaveAttribute('data-lane', /\/3$/)
    await shot(page, 'R2-02-trzy-razem')
    // A dragged away by its name (left part) two hours down.
    await a.scrollIntoViewIfNeeded()
    const box = (await a.boundingBox())!
    await page.mouse.move(box.x + 10, box.y + 20)
    await page.mouse.down()
    await page.mouse.move(box.x + 10, box.y + 30, { steps: 3 })
    await page.mouse.move(box.x + 10, box.y + 20 + 3 * 66, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(800)
    const after = file()
    console.log('R2 po odciągnięciu A:', JSON.stringify(after))
    expect(after.a![0]).not.toBe(780)
    expect(after.b![0]).toBe(780)
    expect(after.d![0]).toBe(780)
    // b and d still a group (one beside the other).
    expect(after.b![1] === 'd' || after.d![1] === 'b').toBe(true)
    await expect(b).toHaveAttribute('data-lane', /\/2$/)
    await expect(d).toHaveAttribute('data-lane', /\/2$/)
    await b.scrollIntoViewIfNeeded()
    await shot(page, 'R2-03-po-odciagnieciu-A')
    // A new „Początek” of a block of the group takes it out.
    const member = after.b![1] ? b : d
    const memberId = after.b![1] ? 'b' : 'd'
    const mb = (await member.boundingBox())!
    await member.click({ position: { x: 10, y: Math.round(mb.height / 2) } })
    await expect(page.getByTestId('block-editor')).toBeVisible()
    const startField = page.getByTestId('block-start')
    await startField.fill('15:00')
    await startField.press('Enter')
    await expect.poll(() => file()[memberId]).toEqual([900, null])
    await page.getByTestId('block-editor-close').click()
    await shot(page, 'R2-04-poczatek-wyjmuje')
    console.log('R2 po „Początku”:', JSON.stringify(file()))
  } finally {
    await app.close()
  }
})

test('R3 limit „Najwięcej bloków naraz” 2 – trzeci staje po grupie, sam', async () => {
  const dir = tmp('r3')
  const { app, page } = await start(dir, TOMORROW, [own('a', 13, 0), own('b', 13, 0, 60, { alongside: 'a' }), own('e', 17, 0)])
  const file = fileOf(dir, TOMORROW)
  try {
    await page.getByTestId('nav-settings').click()
    await page.getByTestId('toc-settings-plan').click().catch(async () => page.getByTestId('settings-toc').getByText('Plan dnia').click())
    const field = page.getByTestId('setting-parallelMax')
    await expect(field).toBeVisible()
    await field.fill('2')
    await field.press('Enter')
    await expect(field).toHaveValue('2')
    await field.scrollIntoViewIfNeeded()
    await shot(page, 'R3-01-ustawienie')
    await page.getByTestId('nav-today').click()
    await page.getByTestId('day-next').click()
    const a = page.getByTestId('block-a')
    const e = page.getByTestId('block-e')
    await e.scrollIntoViewIfNeeded()
    await hold(page, e, a, 0.3, 0.85)
    const hint = page.getByTestId('parallel-hint')
    await expect(hint).toHaveText('Najwyżej 2 bloki naraz – zmienisz w Ustawieniach')
    await shot(page, 'R3-02-podglad-limit')
    await page.mouse.up()
    await expect.poll(file).toEqual({ a: [780, null], b: [780, 'a'], e: [840, null] })
    await expect(e).not.toHaveAttribute('data-lane', /\/3$/)
    await e.scrollIntoViewIfNeeded()
    await shot(page, 'R3-03-po-grupie-sam')
  } finally {
    await app.close()
  }
})

test('R4 „3 dni” – blok na prawą część innego staje obok, z innego dnia przechodzi', async () => {
  const dir = tmp('r4')
  seedAwake(dir, [], { at: NOW })
  const tue = '2026-11-24'
  const wed = '2026-11-25'
  write(dir, paths.day(tue), { schema: 1, date: tue, dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [own('pa', 12, 0), own('pb', 17, 0, 30)] })
  write(dir, paths.day(wed), { schema: 1, date: wed, dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [own('pw', 17, 0, 30)] })
  const file = (d: string) => fileOf(dir, d)
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    await page.getByTestId('nav-week').click()
    await page.getByTestId('week-modes').getByRole('button', { name: '3 dni' }).click()
    for (let i = 0; i < 10; i++) {
      const mid = await page.getByTestId('three-title').getAttribute('data-middle')
      if (mid === tue) break
      await page.getByTestId('three-next').click()
    }
    await expect(page.getByTestId('three-title')).toHaveAttribute('data-middle', tue)
    const target = page.getByTestId(`week-block-${tue}-pa`)
    await expect(target).toBeVisible({ timeout: 30_000 })
    await target.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const band = page.getByTestId('week-drop')
    const holdOn = async (date: string, id: string) => {
      const src = page.getByTestId(`week-block-${date}-${id}`)
      await src.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const box = (await src.boundingBox())!
      await page.mouse.move(box.x + box.width * 0.3, box.y + 5)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width * 0.3 + 10, box.y + 25, { steps: 4 })
      await target.evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => undefined)
      const t = (await target.boundingBox())!
      await page.mouse.move(t.x + t.width * 0.85, t.y + t.height / 2, { steps: 8 })
    }
    await holdOn(tue, 'pb')
    await expect(band).toHaveAttribute('data-note', 'Równolegle z PA')
    await shot(page, 'R4-01-3dni-podglad')
    await page.mouse.up()
    await expect.poll(() => file(tue)().pb).toEqual([720, 'pa'])
    await page.waitForTimeout(500)
    await shot(page, 'R4-02-3dni-obok')
    await holdOn(wed, 'pw')
    await expect(band).toHaveAttribute('data-note', 'Równolegle z PA')
    await page.mouse.up()
    await expect.poll(() => file(tue)().pw).toEqual([720, 'pa'])
    expect(file(wed)().pw).toBeUndefined()
    const pushed = page.getByTestId('week-pushed')
    console.log('R4 linia:', JSON.stringify(await pushed.innerText().catch(() => null)))
    await expect(pushed).toContainText('Przeniesiono')
    await shot(page, 'R4-03-3dni-z-innego-dnia')
  } finally {
    await app.close()
  }
})

test('R5 nakładające się bloki dzielą szerokość – blok w tle, grupa, trzy naraz; „Szablony”', async () => {
  const dir = tmp('r5')
  // Wednesday's own template: a background block (laundry) under an ordinary one.
  const tplBlocks = [
    planBlock({ id: 'tp', categoryId: 'inne', startMin: 10 * 60, durationMin: 120, origin: 'template', name: 'Pranie', background: true } as never),
    planBlock({ id: 'tq', categoryId: 'inne', startMin: 10 * 60 + 30, durationMin: 60, origin: 'template', name: 'Praca T' } as never)
  ]
  seedAwake(dir, [], { at: NOW })
  seedRecords(dir, NOW, { templates: [{ id: 'sroda', name: 'Środa', dayType: 'zwykly', weekdays: [3], archived: false, versions: [{ from: '2020-01-01', budgetMin: null, maxMin: null, blocks: tplBlocks }] }] })
  write(dir, paths.day(TOMORROW), {
    schema: 1,
    date: TOMORROW,
    dayType: 'zwykly',
    sessions: NO_SESSIONS,
    blocks: [own('pr', 13, 0, 120, { background: true, name: 'Pranie' }), own('x', 13, 30, 60), own('g1', 17, 0), own('g2', 17, 0, 60, { alongside: 'g1' }), own('t1', 20, 0, 90), own('t2', 20, 15, 60), own('t3', 20, 30, 60), own('solo', 23, 0)]
  })
  // seedAwake's `tomorrow` file came first; ours replaces it.
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    await page.getByTestId('day-next').click()
    const lanes: Record<string, string | null> = {}
    const boxes: Record<string, { x: number; width: number }> = {}
    for (const id of ['pr', 'x', 'g1', 'g2', 't1', 't2', 't3', 'solo']) {
      const t = page.getByTestId(`block-${id}`)
      await t.scrollIntoViewIfNeeded()
      lanes[id] = await t.getAttribute('data-lane')
      const b = (await t.boundingBox())!
      boxes[id] = { x: Math.round(b.x), width: Math.round(b.width) }
    }
    console.log('R5 pasy:', JSON.stringify(lanes), JSON.stringify(boxes))
    expect(lanes.pr).toMatch(/\/2$/)
    expect(lanes.x).toMatch(/\/2$/)
    expect(Math.abs(boxes.pr!.width - boxes.x!.width)).toBeLessThanOrEqual(3)
    expect(boxes.pr!.x).not.toBe(boxes.x!.x)
    expect(lanes.t1).toMatch(/\/3$/)
    expect(boxes.solo!.width).toBeGreaterThan(boxes.x!.width * 1.8)
    for (const id of ['t1', 't2', 't3']) {
      const text = await page.getByTestId(`block-${id}`).innerText()
      console.log(`R5 ${id}:`, JSON.stringify(text))
    }
    await page.getByTestId('block-pr').scrollIntoViewIfNeeded()
    await shot(page, 'R5-01-dzis-tlo-i-grupa')
    await page.getByTestId('block-t1').scrollIntoViewIfNeeded()
    await shot(page, 'R5-02-dzis-trzy-naraz')
    // „Szablony”: the template „Środa”.
    await page.getByTestId('nav-templates').click()
    await page.getByTestId('template-item').filter({ hasText: 'Środa' }).click()
    const tl = page.getByTestId('template-timeline')
    const tp = tl.getByTestId('block-tp')
    const tq = tl.getByTestId('block-tq')
    await tp.scrollIntoViewIfNeeded()
    const lp = await tp.getAttribute('data-lane')
    const lq = await tq.getAttribute('data-lane')
    const bp = (await tp.boundingBox())!
    const bq = (await tq.boundingBox())!
    console.log('R5 szablon:', lp, lq, Math.round(bp.width), Math.round(bq.width))
    // Beside them the London session of the layer (08:00–11:00): three lanes of equal width.
    expect(lp).toMatch(/\/3$/)
    expect(lq).toMatch(/\/3$/)
    expect(Math.abs(bp.width - bq.width)).toBeLessThanOrEqual(3)
    await shot(page, 'R5-03-szablon-tlo')
  } finally {
    await app.close()
  }
})
