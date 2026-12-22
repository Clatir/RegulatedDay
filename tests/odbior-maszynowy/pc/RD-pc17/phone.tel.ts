// RD-pc17 – phone: 1.67.0-TEL.1 (check-in „jak zwykle” from the bar, „Zatwierdź” of the morning plan with „bez zmian”, the signals at the top of „⋯”),
// 1.66.0-TEL.1 (the ritual's short card, three answers one under another, „Jak minął dzień?” in the bar closes the day), 1.64.0-ZP.8 (parked in the
// folded „Dzień”: „Zaparkuj”, „Przenieś na…”, the change written to the folder on OneDrive).
import { expect, test, type Page } from '@playwright/test'
import { closePhones, go, openPhone } from '../../../e2e-mobile/przegladPhone'
import { addDays } from '../../../../src/shared/time/zone'
import { paths } from '../../../../src/shared/data/paths'
import { newTask } from '../../../../src/shared/model/requests'

test.afterEach(closePhones)

const S = 'test-results/odbior-maszynowy/RD-pc17'
const FOLDER = 'Dokumenty/Regulated Day'
type Srv = Awaited<ReturnType<typeof openPhone>>['srv']
const events = (srv: Srv, day: string) =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith(`log/${day.slice(0, 4)}/${day}/`) && f.endsWith('.jsonl'))
    .flatMap((f) => (srv.drive.read(`${FOLDER}/${f}`) ?? '').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as { k: string; block?: string; feel?: string }))
const syncNow = async (page: Page) => {
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })
  await go(page, 'today')
}

test('1.67.0-TEL.1: rano bez check-inu – linia „Jak się czujesz? · jak zwykle · pytania ▸”, zapis z paska, „Zatwierdź” z „bez zmian”, sygnały na górze „⋯”', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 5, seed: 'empty' })
  await expect(page.getByTestId('bar-phone-text')).toHaveText('Jak się czujesz?')
  await expect(page.getByTestId('bar-phone-main')).toHaveText('jak zwykle')
  const bar = (await page.getByTestId('bar-phone-main').locator('xpath=ancestor::*[2]').innerText()).replace(/\s+/g, ' ')
  console.log('TEL.1 linia paska:', bar)
  await page.screenshot({ path: `${S}/1.67.0-TEL.1-01-linia-rano.png` })
  await page.getByTestId('bar-phone-main').click()
  await expect(page.getByTestId('bar-phone-text')).toHaveText('Check-in: jak zwykle')
  await expect(page.getByTestId('bar-phone-main')).toHaveText('Cofnij')
  await expect(page.getByTestId('checkin')).toHaveCount(0)
  await expect.poll(() => events(srv, today).filter((e) => e.k === 'energy.checkin').length, { timeout: 30_000 }).toBe(1)
  await page.screenshot({ path: `${S}/1.67.0-TEL.1-02-po-jak-zwykle.png` })

  // The morning plan's „Zatwierdź” with what stays „bez zmian”.
  const approve = page.getByTestId('morning-approve')
  if (await approve.count()) {
    const keep = page.getByTestId('morning-keep')
    console.log('TEL.1 „Zatwierdź” – tytuł:', await approve.first().getAttribute('title'), '| zostawi:', (await keep.count()) ? await keep.first().innerText() : 'brak')
    await page.getByTestId('morning-plan').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${S}/1.67.0-TEL.1-03-zatwierdz.png` })
    await approve.first().click()
    await expect(approve).toHaveCount(0, { timeout: 15_000 })
    console.log('TEL.1 zdarzenia po „Zatwierdź”:', events(srv, today).map((e) => e.k))
  } else console.log('TEL.1 „Zatwierdź” nie stoi (plan nie czeka)')

  // „⋯” of the unfolded bar: the signals at its top.
  await page.getByTestId('bar-phone-open').click()
  await page.waitForTimeout(500)
  const more = page.getByTestId('bar-group-more')
  if (await more.count()) await more.first().click()
  await expect(page.getByTestId('bar-signals')).toBeVisible({ timeout: 10_000 })
  const first = await page.getByTestId('bar-more-actions').evaluate((el) => (el.firstElementChild as HTMLElement | null)?.getAttribute('data-testid'))
  console.log('TEL.1 pierwszy rząd „⋯”:', first, '|', (await page.getByTestId('bar-signals').innerText()).replace(/\s+/g, ' '))
  expect(first).toBe('bar-signals')
  await page.screenshot({ path: `${S}/1.67.0-TEL.1-04-wiecej-sygnaly.png` })
})

test('1.66.0-TEL.1: rytuał na telefonie – krótka karta, trzy duże odpowiedzi jedna pod drugą bez cyfr; „Jak minął dzień?” w pasku zamyka dzień', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 22 })
  // The computer's log of the day: „Analiza raportu kwartalnego” 09:15–11:15 done, the work ended at 21:00 (as „Kończę pracę na dziś” writes it).
  const [y, m, d] = today.split('-').map(Number) as [number, number, number]
  const at = (h: number) => Date.UTC(y, m - 1, d) + h * 3_600_000 - 3_600_000
  const planned = { name: 'Analiza raportu kwartalnego', task: null, routine: null, requests: [], categoryId: 'analiza', variantId: null, durationMin: 120, fixed: false, costs: null, routineCosts: null, bgCostPct: null, selfEnd: false }
  const ev = (n: number, e: Record<string, unknown>) => JSON.stringify({ ...e, day: today, dom: 'timer', id: `pc-dom-${n}`, c: 'pc-dom', n, t: e.at, l: e.at, v: 31 })
  srv.drive.put(
    `${FOLDER}/log/${today.slice(0, 4)}/${today}/pc-dom.jsonl`,
    [
      ev(1, { k: 'block.start', block: 'r3', at: at(9.25), bg: false, planned, confirmUntil: null, how: 'click' }),
      ev(2, { k: 'block.end', block: 'r3', at: at(11.25), done: true, rule: 'endNow', fin: true }),
      ev(3, { k: 'work.end', at: at(21), end: at(21) })
    ].join('\n') + '\n'
  )
  const item = Array.from(srv.drive.items.values()).find((i) => i.name === 'rd.json' && i.data)!
  const rd = JSON.parse(new TextDecoder().decode(item.data!)) as Record<string, unknown>
  srv.drive.put(`${FOLDER}/rd.json`, JSON.stringify({ ...rd, ritualFrom: addDays(today, -6), gameFrom: addDays(today, -6) }, null, 2))
  await syncNow(page)
  await expect(page.getByTestId('ritual')).toHaveCount(1, { timeout: 30_000 })
  const card = page.getByTestId('ritual')
  await card.scrollIntoViewIfNeeded()
  await expect(card).toHaveAttribute('data-unfolded', 'off')
  const btns = page.getByTestId('ritual-day').locator('button')
  const boxes = await btns.evaluateAll((els) => els.map((e) => ({ t: (e as HTMLElement).innerText.replace(/\s+/g, ' '), y: Math.round(e.getBoundingClientRect().y), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) })))
  const close = (await page.getByTestId('ritual-close').innerText()).replace(/\s+/g, ' ')
  console.log('TEL.1(1.66) przyciski:', JSON.stringify(boxes), '| zamknij:', close)
  await page.screenshot({ path: `${S}/1.66.0-TEL.1-01-karta.png` })
  const feel = boxes.filter((b) => /lżej|zwykle|ciężej/i.test(b.t))
  expect(feel).toHaveLength(3)
  expect(new Set(feel.map((b) => b.y)).size).toBe(3)
  for (const b of feel) {
    expect(b.t).not.toMatch(/\d/)
    expect(b.h).toBeGreaterThanOrEqual(40)
    expect(b.w).toBeGreaterThan(200)
  }
  expect(close).not.toMatch(/do potwierdzenia/)
  // The bar: „Jak minął dzień?” – its answer closes the day.
  console.log('TEL.1(1.66) zwinięty pasek:', await page.getByTestId('bar-phone-text').innerText(), '|', await page.getByTestId('bar-phone-main').innerText().catch(() => ''))
  // Folded, the bar's one line is the next start; „Jak minął dzień?” is a line of the unfolded bar (as on the computer under more lines, RD.4).
  await page.getByTestId('bar-phone-open').click()
  const felt = page.getByTestId(`bar-line-dayFelt:${today}`)
  await expect(felt).toBeVisible({ timeout: 10_000 })
  console.log('TEL.1(1.66) rozwinięty pasek:', (await felt.innerText()).replace(/\s+/g, ' '))
  await page.screenshot({ path: `${S}/1.66.0-TEL.1-02-pasek.png` })
  await felt.getByRole('button', { name: 'jak zwykle' }).click()
  await expect.poll(() => events(srv, today).filter((e) => e.k === 'ritual.close').length, { timeout: 30_000 }).toBe(1)
  console.log('TEL.1(1.66) po odpowiedzi z paska:', events(srv, today).filter((e) => /day.felt|ritual.close/.test(e.k)).map((e) => `${e.k} ${e.feel ?? ''}`))
  await page.screenshot({ path: `${S}/1.66.0-TEL.1-03-po-odpowiedzi.png` })
})

test('1.64.0-ZP.8: telefon – „Zaparkuj” z menu bloku, lista w zwiniętym „Dzień”, „Przenieś na…” jutro trafia do folderu', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 10 })
  const tomorrow = addDays(today, 1)
  const tile = page.getByTestId('block-r9')
  await tile.scrollIntoViewIfNeeded()
  await tile.click()
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  let parked = false
  const sp = sheet.getByTestId('block-park')
  if (await sp.count()) {
    await sp.click()
    parked = true
    console.log('ZP.8 „Zaparkuj” w arkuszu niezaczętego bloku')
  } else {
    console.log('ZP.8 arkusz niezaczętego bloku bez przycisku „Zaparkuj” – „⋯” arkusza (menu bloku)')
    await sheet.getByTestId('phone-sheet-more').click()
    const item = page.getByTestId('block-menu').getByRole('menuitem', { name: /^Zaparkuj/ })
    await expect(item.first()).toBeVisible({ timeout: 10_000 })
    await page.screenshot({ path: `${S}/1.64.0-ZP.8-00-menu.png` })
    await item.first().click()
    parked = true
  }
  expect(parked).toBe(true)
  if (await sheet.isVisible().catch(() => false)) await page.getByTestId('phone-sheet-close').click()
  await expect(page.getByTestId('day-fold-summary')).toContainText('zaparkowane: 1', { timeout: 15_000 })
  await page.getByTestId('day-fold').click()
  await expect(page.getByTestId('parked-r9')).toBeVisible()
  console.log('ZP.8 lista:', (await page.getByTestId('parked-list').innerText()).replace(/\s+/g, ' '))
  await page.getByTestId('parked-list').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${S}/1.64.0-ZP.8-01-lista-dzien.png` })
  await expect.poll(() => events(srv, today).some((e) => e.k === 'block.park' && e.block === 'r9'), { timeout: 30_000 }).toBe(true)
  await page.getByTestId('parked-move-r9').click()
  const dialog = page.getByTestId('move-dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: /^Jutro/i }).first().click()
  await page.screenshot({ path: `${S}/1.64.0-ZP.8-02-przenies-na.png` })
  await dialog.getByTestId('move-apply').click()
  await expect(page.getByTestId('parked-r9')).toHaveCount(0, { timeout: 15_000 })
  const tomorrowBlocks = () => {
    const raw = srv.drive.read(`${FOLDER}/${paths.day(tomorrow)}`)
    return raw ? ((JSON.parse(raw) as { blocks?: Array<{ id: string; startMin: number }> }).blocks ?? []).map((b) => `${b.id}@${b.startMin}`) : []
  }
  await expect.poll(tomorrowBlocks, { timeout: 30_000 }).toContain('r9@1080')
  console.log('ZP.8 jutro w folderze:', tomorrowBlocks())
  await page.screenshot({ path: `${S}/1.64.0-ZP.8-03-po-przeniesieniu.png` })
})

test('1.67.0-TEL.1 (Zatwierdź): plan poranny na telefonie – „Zatwierdź” mówi z góry, co zostaje bez zmian, i zatwierdza jednym dotknięciem', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 7 })
  // Today's sessions not answered yet – the plan asks of them, so „Zatwierdź” has something to leave „jak w planie”.
  const dayRel = `${FOLDER}/${paths.day(today)}`
  const dayRaw = JSON.parse(srv.drive.read(dayRel)!) as Record<string, unknown>
  delete dayRaw.sessions
  srv.drive.put(dayRel, JSON.stringify(dayRaw, null, 2))
  // A sprawa due today – the card „Terminy” waits (its „bez zmian” – „Terminy – pominięte”).
  srv.drive.put(`${FOLDER}/${paths.record('request', 'tdue')}`, JSON.stringify(newTask('tdue', Date.now(), today, { title: 'Zapłacić rachunek za prąd', list: 'inbox', estimateMin: 10, dueDate: today }), null, 2))
  await syncNow(page)
  await page.getByTestId('checkin-usual-save').click()
  const approve = page.getByTestId('morning-approve')
  for (let i = 0; i < 10 && !(await approve.count()); i++) {
    const next = page.getByTestId('morning-plan').getByRole('button', { name: /^(Dalej|Pomiń)$/ })
    if (!(await next.count())) break
    await next.first().click()
    await page.waitForTimeout(400)
  }
  if (!(await approve.count())) console.log('TEL.1 karta planu bez „Zatwierdź”:', (await page.getByTestId('morning-plan').innerText()).replace(/\s+/g, ' ').slice(0, 600))
  await expect(approve.first()).toBeVisible({ timeout: 15_000 })
  const keep = page.getByTestId('morning-keep')
  console.log('TEL.1 „Zatwierdź” – tytuł:', await approve.first().getAttribute('title'), '| pod nim:', (await keep.count()) ? await keep.first().innerText() : 'brak')
  await approve.first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${S}/1.67.0-TEL.1-03-zatwierdz.png` })
  await approve.first().click()
  await expect(approve).toHaveCount(0, { timeout: 15_000 })
  await expect.poll(() => events(srv, today).some((e) => e.k === 'boundary.approve'), { timeout: 30_000 }).toBe(true)
  const toasts = await page.getByTestId('toast').allInnerTexts()
  console.log('TEL.1 po „Zatwierdź” – dymki:', toasts)
  await page.screenshot({ path: `${S}/1.67.0-TEL.1-05-po-zatwierdz.png` })
})

test('1.65.0-TEL.1: zmiana z komputera w folderze widoczna na telefonie do ~10 s; po powrocie na pierwszy plan „Sprawdzam zmiany…”, potem gaśnie', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 10 })
  const rel = `${FOLDER}/${paths.day(today)}`
  const tile = page.getByTestId('block-r4')
  await expect(tile).toBeVisible()
  const top = () => tile.evaluate((el) => parseFloat((el as HTMLElement).style.top))
  const before = await top()
  // Let the first runs end, then the computer moves „Przygotowanie prezentacji…” 11:30 → 12:30 (the file in the folder, as OneDrive brings it).
  await page.waitForTimeout(3_000)
  const raw = JSON.parse(srv.drive.read(rel)!) as { blocks: Array<{ id: string; startMin: number }> }
  for (const b of raw.blocks) if (b.id === 'r4') b.startMin = 12 * 60 + 30
  const t0 = Date.now()
  srv.drive.put(rel, JSON.stringify(raw, null, 2))
  await expect.poll(top, { timeout: 40_000, intervals: [250] }).not.toBe(before)
  const seconds = (Date.now() - t0) / 1000
  console.log(`TEL.1(1.65) zmiana widoczna po ${seconds.toFixed(1)} s (top ${before} → ${await top()})`)
  await tile.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${S}/1.65.0-TEL.1-01-zmiana-z-komputera.png` })
  expect(seconds).toBeLessThanOrEqual(12)
  // Back in front: the sync line says „Sprawdzam zmiany…” at once, then goes out.
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  const line = page.getByTestId('phone-sync')
  await expect(line).toBeVisible()
  await page.waitForTimeout(1_500)
  await line.evaluate((el) => {
    const w = window as unknown as { __seen: string[] }
    w.__seen = [el.textContent ?? '']
    new MutationObserver(() => w.__seen.push(el.textContent ?? '')).observe(el, { subtree: true, childList: true, characterData: true })
  })
  const setVisible = (v: boolean) =>
    page.evaluate((vis) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (vis ? 'visible' : 'hidden') })
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => !vis })
      document.dispatchEvent(new Event('visibilitychange'))
    }, v)
  await setVisible(false)
  await page.waitForTimeout(2_000)
  await setVisible(true)
  await expect.poll(() => page.evaluate(() => (window as unknown as { __seen: string[] }).__seen.some((t) => t.includes('Sprawdzam zmiany'))), { timeout: 10_000 }).toBe(true)
  await expect(line).not.toContainText('Sprawdzam zmiany', { timeout: 20_000 })
  const seen = await page.evaluate(() => [...new Set((window as unknown as { __seen: string[] }).__seen)])
  console.log('TEL.1(1.65) linia synchronizacji po powrocie:', seen, '| teraz:', await line.innerText())
  await page.screenshot({ path: `${S}/1.65.0-TEL.1-02-po-powrocie.png` })
})
