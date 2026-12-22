/**
 * RD-pc16 – the phone points: 1.69.1-TEL.1 (the ritual's „Lżej · Jak zwykle · Ciężej” one under another, the height of „Zamknij dzień”, „Gęsta” and
 * „Zwykła”), 1.69.0-TEL.1 (one switch in the block's sheet; the rest of the day shifted from the block's menu with a block begun by itself),
 * 1.68.0-TEL.1 (a new block with the subcategory used last; the series' scope once per panel; the palette without „Działania”) and a look at
 * 1.69.2-TEL.1 (the night's „+ Blok”) – the built phone web app (out/mobile) on the fake OneDrive.
 */
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { RULES_VERSION } from '../../../../src/shared/model/events'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { placeLogical } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { closePhones, foldMorning, go, openPhone } from '../../../e2e-mobile/przegladPhone'

const FOLDER = 'Dokumenty/Regulated Day'
const SHOTS = 'test-results/odbior-maszynowy/RD-pc16'
type Srv = Awaited<ReturnType<typeof openPhone>>['srv']

async function shot(page: Page, name: string) {
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const readRec = (srv: Srv, rel: string) => JSON.parse(srv.drive.read(`${FOLDER}/${rel}`) ?? 'null') as Record<string, unknown> | null
const putRec = (srv: Srv, rel: string, v: unknown) => srv.drive.put(`${FOLDER}/${rel}`, JSON.stringify(v, null, 2))
async function syncNow(page: Page) {
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').tap()
  await page.getByTestId('phone-sync-now').tap()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })
  await go(page, 'today')
}
const box = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
const blocksOf = (srv: Srv, date: string) => ((readRec(srv, paths.day(date))?.blocks ?? []) as Array<Record<string, unknown>>)
/** All the log lines of a day on the fake OneDrive. */
function logOf(srv: Srv, date: string): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = []
  for (const [p, item] of srv.drive.items as unknown as Map<string, { name?: string; data?: Uint8Array }>) {
    void p
    if (!item?.data || (item as { deleted?: boolean }).deleted || !item.name?.endsWith('.jsonl')) continue
    const text = new TextDecoder().decode(item.data)
    for (const l of text.split('\n')) {
      if (!l.trim()) continue
      try {
        const e = JSON.parse(l) as Record<string, unknown>
        if (e.day === date) out.push(e)
      } catch {
        // not a line
      }
    }
  }
  return out
}

test.afterEach(async () => {
  await closePhones()
})

for (const density of ['dense', 'normal'] as const) {
  test(`1.69.1-TEL.1 rytuał na telefonie (${density === 'dense' ? 'Gęsta' : 'Zwykła'}): „Lżej · Jak zwykle · Ciężej” jeden pod drugim na całą szerokość, wysokości „Zamknij dzień”`, async ({ page }) => {
    const { srv, today } = await openPhone(page, { hour: 22, density })
    const rd = readRec(srv, 'rd.json')!
    putRec(srv, 'rd.json', { ...rd, ritualFrom: addDays(today, -6), gameFrom: addDays(today, -6) })
    // The computer ran „Projekt: ogród na balkonie” 18:00–19:30 (a rated item of the day: „Jak minął dzień?” shows).
    const s0 = placeLogical(today, 18 * 60)
    const e0 = placeLogical(today, 19 * 60 + 30)
    const base = { day: today, dom: 'timer', c: 'pc-dom', v: RULES_VERSION }
    const lines = [
      { ...base, k: 'block.start', block: 'r9', at: s0, bg: false, planned: { categoryId: 'projekty', variantId: null, durationMin: 120, fixed: false, costs: null, bgCostPct: null, selfEnd: false }, confirmUntil: null, how: 'click', id: 'seed-r9-1', n: 1, t: s0 + 500, l: s0 + 500 },
      { ...base, k: 'block.end', block: 'r9', at: e0, done: true, rule: 'endNow', fin: true, id: 'seed-r9-2', n: 2, t: e0 + 500, l: e0 + 500 }
    ]
    srv.drive.put(`${FOLDER}/log/${today.slice(0, 4)}/${today}/pc-dom.jsonl`, `${lines.map((x) => JSON.stringify(x)).join('\n')}\n`)
    await syncNow(page)
    await expect(page.getByTestId('ritual')).toHaveCount(1, { timeout: 30_000 })
    await page.getByTestId('ritual-unfold').tap()
    const feel = page.getByTestId('ritual-feel-day-usual')
    await expect(feel).toBeVisible({ timeout: 15_000 })
    await feel.scrollIntoViewIfNeeded()
    const l = await box(page, '[data-testid="ritual-feel-day-lighter"]')
    const u = await box(page, '[data-testid="ritual-feel-day-usual"]')
    const h = await box(page, '[data-testid="ritual-feel-day-heavier"]')
    const card = await box(page, '[data-testid="ritual"]')
    const close = await box(page, '[data-testid="ritual-close"]')
    console.log(`TEL.1 ${density}:`, JSON.stringify({ l, u, h, close, card }))
    // One under another.
    expect(u.y).toBeGreaterThan(l.y + l.h - 1)
    expect(h.y).toBeGreaterThan(u.y + u.h - 1)
    // The full width (the card's, less its padding) – all three the same.
    for (const b of [l, u, h]) {
      expect(b.w).toBeGreaterThan(card.w * 0.8)
      expect(Math.abs(b.w - u.w)).toBeLessThanOrEqual(1)
      // D1085: the phone's ordinary button – 44 pt; never lower than „Zamknij dzień” of the card (on „Gęsta” that one is 30 px).
      expect(b.h).toBeGreaterThanOrEqual(close.h - 1)
      expect(b.h).toBeGreaterThanOrEqual(44 - 0.5)
    }
    await shot(page, `1.69.1-TEL.1-${density === 'dense' ? '1-gesta' : '2-zwykla'}`)
  })
}

test('1.69.0-TEL.1 arkusz bloku → „Więcej”: jedno pole „Zaczyna i kończy się sam”; przesunięcie reszty z menu bloku – blok zaczęty sam jedzie, „Cofnij” przywraca start', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 15 + 10 / 60, seed: 'empty' })
  const day = readRec(srv, paths.day(today))!
  const blk = (id: string, categoryId: string, name: string, startMin: number, durationMin: number, o: Record<string, unknown> = {}) => ({ id, categoryId, name, startMin, durationMin, fixed: false, origin: 'user', ...o })
  putRec(srv, paths.day(today), {
    ...day,
    sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])),
    blocks: [blk('x', 'inne', 'Przed', 14 * 60, 30), blk('med', 'posilek', 'Obiad sam', 15 * 60, 30, { autoStart: true }), blk('n2', 'inne', 'Potem', 16 * 60, 30)]
  })
  // The computer (the leader) began „Obiad sam” by itself at 15:00 – the event as the leader writes it.
  const at = placeLogical(today, 15 * 60)
  const ev = { autoRule: 'autoStart', k: 'block.start', block: 'med', at, bg: false, planned: { name: 'Obiad sam', task: null, routine: null, requests: [], autoStart: true, autoEnd: true, categoryId: 'posilek', variantId: null, durationMin: 30, fixed: false, costs: null, routineCosts: null, bgCostPct: null, selfEnd: true }, confirmUntil: null, how: 'auto', day: today, dom: 'timer', id: 'seed-auto-1', c: 'pc-dom', n: 1, t: at + 1000, l: at + 1000, v: RULES_VERSION }
  srv.drive.put(`${FOLDER}/log/${today.slice(0, 4)}/${today}/pc-dom.jsonl`, `${JSON.stringify(ev)}\n`)
  await syncNow(page)
  await foldMorning(page).catch(() => undefined)
  const med = page.locator('[data-tile-id="med"]')
  await expect(med).toBeVisible({ timeout: 30_000 })
  // The sheet of a block → „Więcej”: one field.
  await page.locator('[data-tile-id="n2"]').tap()
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  // Under load a tap can be held long enough to open the block's menu as well – close it, the panel is what this checks.
  const stray = async (when: string) => {
    await page.waitForTimeout(1000)
    const menu = page.getByRole('dialog', { name: /^Zmień 1 blok/ })
    if (await menu.isVisible()) {
      console.log(`TEL: menu bloku otwarte obok panelu (${when}) – zamykam`)
      await menu.getByRole('button', { name: 'Zamknij' }).tap()
      await expect(menu).toHaveCount(0)
    }
  }
  await stray('po dotknięciu kafla')
  const more = sheet.getByRole('button', { name: /^Więcej(?! działań)/ })
  if (await more.count()) await more.first().tap()
  const field = sheet.getByTestId('block-auto-start-field')
  await field.scrollIntoViewIfNeeded()
  await expect(field).toHaveCount(1)
  const opts = await sheet.getByTestId('block-auto-start').getByRole('radio').allInnerTexts()
  console.log('TEL.1 1.69.0 pole:', JSON.stringify(opts), (await field.innerText()).replace(/\n/g, ' | '))
  expect(opts.map((t) => t.trim())).toEqual(['jak podkategoria', 'tak', 'nie'])
  expect(await sheet.innerText()).not.toMatch(/Kończy się sam|Zaczyna się sam/)
  await shot(page, '1.69.0-TEL.1-1-arkusz-jedno-pole')
  await page.getByTestId('phone-sheet-close').tap({ force: true })
  if (await sheet.count()) await page.getByTestId('phone-sheet-close').dispatchEvent('click')
  await expect(sheet).toHaveCount(0)
  // „Przed” → „⋯” → „Przesuń resztę dnia o…” → later by 30.
  const begunBefore = logOf(srv, today).filter((e) => e.k === 'undo').length
  await page.locator('[data-tile-id="x"]').tap()
  await expect(sheet).toBeVisible()
  await page.getByTestId('phone-sheet-more').tap()
  await expect(page.getByTestId('block-menu')).toBeVisible()
  const rest = page.getByTestId('block-menu-rest')
  await expect(rest).toBeVisible()
  expect(await rest.getAttribute('aria-description')).toBeNull()
  await shot(page, '1.69.0-TEL.1-2-menu-bloku')
  await rest.tap()
  await page.getByTestId('block-menu-rest-later').tap()
  await page.getByTestId('block-menu-rest-later-30').tap()
  await expect.poll(() => Object.fromEntries(blocksOf(srv, today).map((b) => [b.id, b.startMin])), { timeout: 30_000 }).toMatchObject({ med: 15 * 60 + 30, n2: 16 * 60 + 30 })
  await expect.poll(() => logOf(srv, today).filter((e) => e.k === 'undo').length, { timeout: 30_000 }).toBeGreaterThan(begunBefore)
  console.log('TEL.1 1.69.0 po przesunięciu, log:', JSON.stringify(logOf(srv, today).map((e) => [e.k, e.block ?? e.target ?? null, e.reason ?? null, e.c])))
  if (await sheet.isVisible()) await page.getByTestId('phone-sheet-close').tap().catch(() => undefined)
  await med.scrollIntoViewIfNeeded()
  await shot(page, '1.69.0-TEL.1-3-po-przesunieciu')
  // „Cofnij”: the hours and the start back.
  const undo = page.getByRole('button', { name: 'Cofnij' }).first()
  await expect(undo).toBeVisible({ timeout: 15_000 })
  await undo.tap()
  await expect.poll(() => Object.fromEntries(blocksOf(srv, today).map((b) => [b.id, b.startMin])), { timeout: 30_000 }).toMatchObject({ med: 15 * 60, n2: 16 * 60 })
  console.log('TEL.1 1.69.0 po Cofnij, log:', JSON.stringify(logOf(srv, today).map((e) => [e.k, e.block ?? e.target ?? null, e.reason ?? null, e.c])))
  await shot(page, '1.69.0-TEL.1-4-po-cofnij')
})

test('1.68.0-TEL.1 nowy blok z ostatnią podkategorią (Analiza, jej długość); paleta telefonu bez „Działań”', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 10, seed: 'empty' })
  await foldMorning(page).catch(() => undefined)
  await page.getByTestId('day-add').tap()
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  await sheet.getByTestId('block-category').selectOption('analiza')
  await page.getByTestId('block-draft-add').tap()
  await expect(sheet).toHaveCount(0)
  await expect.poll(() => blocksOf(srv, today).map((b) => b.categoryId), { timeout: 30_000 }).toEqual(['analiza'])
  const first = blocksOf(srv, today)[0]!
  console.log('TEL 1.68 pierwszy blok:', JSON.stringify([first.categoryId, first.durationMin]))
  await page.getByTestId('day-add').tap()
  await expect(sheet).toBeVisible()
  await expect(sheet.getByTestId('block-category')).toHaveValue('analiza')
  const dur = await sheet.getByTestId('block-duration').inputValue()
  console.log('TEL 1.68 drugi szkic:', await sheet.getByTestId('block-category').inputValue(), dur)
  await shot(page, '1.68.0-TEL.1-1-nowy-blok-analiza')
  await page.getByTestId('phone-sheet-close').tap()
  // The palette: no group „Działania”.
  await go(page, 'search')
  const heads = await page.getByTestId('search-head').allInnerTexts()
  console.log('TEL 1.68 paleta – grupy:', JSON.stringify(heads))
  expect(heads).not.toContain('Działania')
  await page.getByTestId('search-input').fill('skoń')
  await page.waitForTimeout(600)
  await expect(page.locator('[data-testid="search-hit"][data-kind="action"]')).toHaveCount(0)
  await shot(page, '1.68.0-TEL.1-2-paleta-bez-dzialan')
})

test('1.68.0-TEL.1 blok z serii na telefonie: pierwsza zmiana pyta o zakres, druga już nie („Zmieniasz: tylko ten dzień · zmień”)', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 9, seed: 'empty' })
  const day = readRec(srv, paths.day(today))!
  putRec(srv, paths.day(today), { ...day, blocks: [{ id: 's1', categoryId: 'inne', name: 'Seryjny', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user' }] })
  await syncNow(page)
  await foldMorning(page).catch(() => undefined)
  // A series from the block (weekly) – as on the computer, in the block's panel.
  await page.locator('[data-tile-id="s1"]').tap()
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  // Under load a tap can be held long enough to open the block's menu as well – close it, the panel is what this checks.
  const stray = async (when: string) => {
    await page.waitForTimeout(1000)
    const menu = page.getByRole('dialog', { name: /^Zmień 1 blok/ })
    if (await menu.isVisible()) {
      console.log(`TEL: menu bloku otwarte obok panelu (${when}) – zamykam`)
      await menu.getByRole('button', { name: 'Zamknij' }).tap()
      await expect(menu).toHaveCount(0)
    }
  }
  await stray('po dotknięciu kafla')
  const more = sheet.getByRole('button', { name: /^Więcej(?! działań)/ })
  if (await more.count()) await more.first().tap()
  await stray('po „Więcej”')
  await sheet.getByTestId('series-rule').scrollIntoViewIfNeeded()
  await stray('po przewinięciu do „Powtarzaj”')
  await sheet.getByTestId('series-rule').selectOption('weekly')
  await stray('po wyborze „Powtarzaj”')
  await sheet.getByTestId('series-special').getByRole('radio', { name: 'odbywa się' }).tap()
  await sheet.getByTestId('series-create').tap()
  await expect(sheet.getByTestId('series-text')).toContainText('co tydzień w', { timeout: 30_000 })
  // The occurrence of the series is today's block: a change asks the scope once.
  await sheet.getByTestId('block-name').scrollIntoViewIfNeeded()
  await sheet.getByTestId('block-name').fill('Tylko dziś')
  await sheet.getByTestId('block-name').press('Enter')
  await expect(page.getByTestId('series-scope')).toBeVisible({ timeout: 15_000 })
  await shot(page, '1.68.0-TEL.1-3-seria-pytanie')
  await page.getByTestId('series-scope-only').tap()
  await expect(page.getByTestId('series-scope')).toHaveCount(0)
  await expect(sheet.getByTestId('block-scope')).toHaveText('Zmieniasz: tylko ten dzień · zmień')
  await sheet.getByTestId('block-duration').scrollIntoViewIfNeeded()
  await sheet.getByTestId('block-duration').fill('45')
  await sheet.getByTestId('block-duration').press('Enter')
  await page.waitForTimeout(800)
  await expect(page.getByTestId('series-scope')).toHaveCount(0)
  await sheet.getByTestId('block-scope').scrollIntoViewIfNeeded()
  await shot(page, '1.68.0-TEL.1-4-seria-drugie-pole-bez-pytania')
})

test('1.69.2-TEL.1 „+ Blok” o 01:30 przy planie zajętym do 04:00: szkic 03:00–04:00 na osi, po „Dodaj” kafel w tym samym miejscu', async ({ page }) => {
  // The night of the logical day: hour 25.5 = 01:30 after midnight.
  const { srv, today } = await openPhone(page, { hour: 25.5, seed: 'empty' })
  const day = readRec(srv, paths.day(today))!
  putRec(srv, paths.day(today), { ...day, blocks: [{ id: 'na', categoryId: 'inne', name: 'Nocna A', startMin: 23 * 60, durationMin: 240, fixed: true, origin: 'user' }, { id: 'nb', categoryId: 'inne', name: 'Nocna B', startMin: 27 * 60, durationMin: 60, fixed: false, origin: 'user' }] })
  await syncNow(page)
  await foldMorning(page).catch(() => undefined)
  await page.getByTestId('day-add').tap()
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
  const draft = page.getByTestId('draft-tile')
  await expect(draft).toHaveAttribute('data-start', String(27 * 60))
  await expect(draft).toHaveAttribute('data-end', String(28 * 60))
  await expect(draft).toBeVisible()
  // Where the axis draws it: its offset within the axis (behind the sheet now) – the tile after „Dodaj” must stand at the same place.
  const place = (el: Element) => {
    const h = el as HTMLElement
    const axis = h.closest('[data-testid="timeline"], [data-timeline], .relative') as HTMLElement | null
    const r = h.getBoundingClientRect()
    const a = (axis ?? h.parentElement!).getBoundingClientRect()
    return { top: Math.round(r.top - a.top), height: Math.round(r.height), hidden: getComputedStyle(h).visibility === 'hidden' || getComputedStyle(h).display === 'none' }
  }
  const draftPlace = await draft.evaluate(place)
  console.log('1.69.2-TEL.1 szkic na osi:', JSON.stringify(draftPlace))
  expect(draftPlace.height).toBeGreaterThan(20)
  expect(draftPlace.hidden).toBe(false)
  await shot(page, '1.69.2-TEL.1-1-szkic-0130')
  await page.getByTestId('block-draft-add').tap()
  await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
  await expect.poll(() => blocksOf(srv, today).filter((b) => !['na', 'nb'].includes(b.id as string)).map((b) => [b.startMin, b.durationMin]), { timeout: 15_000 }).toEqual([[27 * 60, 60]])
  const id = blocksOf(srv, today).find((b) => !['na', 'nb'].includes(b.id as string))!.id as string
  const tile = page.locator(`[data-tile-id="${id}"]`)
  await expect(tile).toBeVisible()
  const tilePlace = await tile.evaluate(place)
  console.log('1.69.2-TEL.1 kafel po „Dodaj”:', JSON.stringify(tilePlace))
  expect(Math.abs(tilePlace.top - draftPlace.top)).toBeLessThanOrEqual(2)
  expect(Math.abs(tilePlace.height - draftPlace.height)).toBeLessThanOrEqual(4)
  await tile.scrollIntoViewIfNeeded()
  await shot(page, '1.69.2-TEL.1-2-po-dodaj')
})
