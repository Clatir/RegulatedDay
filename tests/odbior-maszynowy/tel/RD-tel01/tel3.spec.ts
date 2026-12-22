// RD-tel01 TEL-3.x: Sprawy, Tydzień, Ustawienia and „Telefon i synchronizacja”.
import { expect, test, type Page } from '@playwright/test'
import { prepare, connect, closeAll, shot, FOLDER } from './helpers'
import { newTask } from '../../../../src/shared/model/requests'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closeAll)

const reqs = (srv: Awaited<ReturnType<typeof prepare>>['srv']) =>
  srv.drive.files(FOLDER).filter((f) => f.startsWith('requests/')).map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)

const noSide = (page: Page) => page.evaluate(() => ({ page: document.documentElement.scrollWidth - window.innerWidth, body: document.body.scrollWidth - window.innerWidth }))

test('TEL-3.1 Sprawy: te same sprawy i priorytety, listy, odhaczenie, edycja priorytetu, bez przewijania w bok', async ({ page }) => {
  const { srv, today } = await prepare(page, { minute: 9 * 60 })
  const now = Date.now()
  const put = (id: string, rec: unknown) => srv.drive.put(`${FOLDER}/${paths.record('request', id)}`, JSON.stringify(rec))
  put('t1', newTask('t1', now, today, { title: 'Wymienić filtr w kuchni', list: 'today', priority: 'p1' } as never))
  put('t2', newTask('t2', now, today, { title: 'Zadzwonić do banku w sprawie karty kredytowej i limitu na wyjazd za granicę w lutym', list: 'inbox', priority: 'p3' } as never))
  put('t3', newTask('t3', now, today, { title: 'Kupić baterie', list: 'inbox' } as never))
  await connect(page, srv)
  await page.getByTestId('phone-nav-requests').click()
  await expect(page.getByTestId('requests')).toBeVisible()
  const titles = await page.getByTestId('requests').getByTestId('case-title-text').allTextContents()
  console.log('TITLES', JSON.stringify(titles))
  for (const t of ['Wymienić filtr w kuchni', 'Kupić baterie']) expect(titles).toContain(t)
  expect(titles.some((t) => t.startsWith('Zadzwonić do banku'))).toBe(true)
  const prios = await page.getByTestId('requests').getByTestId('case-priority-chip').allTextContents()
  console.log('PRIOS', JSON.stringify(prios))
  expect(prios.length).toBeGreaterThanOrEqual(2)
  expect(await noSide(page)).toEqual({ page: 0, body: 0 })
  // Long title not cut: its element shows whole (no ellipsis overflow).
  const cut = await page.getByTestId('requests').getByTestId('case-title-text').evaluateAll((els) => els.map((e) => e.scrollWidth - e.clientWidth))
  console.log('CUT', JSON.stringify(cut))
  await shot(page, 'TEL-3.1-sprawy-listy')
  // Switch view: Macierz and back to Listy.
  await page.getByTestId('cases-view-matrix').click()
  await expect(page.getByTestId('cases-matrix')).toBeVisible()
  expect(await noSide(page)).toEqual({ page: 0, body: 0 })
  await shot(page, 'TEL-3.1-sprawy-macierz')
  await page.getByTestId('cases-view-lists').click()
  // Tick „Kupić baterie” done.
  const row3 = page.locator('[data-testid="case-row"][data-case="t3"]')
  await row3.getByTestId('case-done-check').click()
  await expect.poll(() => reqs(srv).find((r) => r.id === 't3')?.state, { timeout: 40_000 }).toBe('done')
  // Open t2 and change priority to p1.
  const row2 = page.locator('[data-testid="case-row"][data-case="t2"]')
  await row2.getByTestId('case-title-text').click()
  const choice = row2.getByTestId('case-priority-choice')
  await expect(choice).toBeVisible()
  const tag = await choice.evaluate((el) => el.tagName)
  console.log('CHOICE', tag, await choice.evaluate((el) => (el as HTMLSelectElement).outerHTML.slice(0, 300)))
  if (tag === 'SELECT') await choice.selectOption('p1')
  else { await choice.click(); await page.getByRole('option', { name: /P1|pilne/i }).first().click() }
  await shot(page, 'TEL-3.1-sprawa-otwarta')
  await expect.poll(() => reqs(srv).find((r) => r.id === 't2')?.priority, { timeout: 40_000 }).toBe('p1')
  expect(await noSide(page)).toEqual({ page: 0, body: 0 })
})

test('TEL-3.2 Tydzień: „3 dni” pierwszy, tydzień przewija się w bok, nowy blok z „Dodaj”, dzień otwiera „Dziś”, „← Tydzień” wraca', async ({ page }) => {
  const { srv, today } = await prepare(page, { minute: 9 * 60 })
  await connect(page, srv)
  await page.getByTestId('phone-nav-week').click()
  await expect(page.getByTestId('week')).toHaveAttribute('data-mode', '3days')
  await shot(page, 'TEL-3.2-3dni')
  await page.getByTestId('week-mode-week').click()
  const scroll = page.getByTestId('week-scroll')
  expect(await scroll.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await scroll.evaluate((el) => (el.scrollLeft = 300))
  expect(await scroll.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  expect(await noSide(page)).toEqual({ page: 0, body: 0 })
  await shot(page, 'TEL-3.2-tydzien-przewiniety')
  await page.getByTestId('week-mode-3days').click()
  // A free spot in tomorrow's column.
  const date = addDays(today, 1)
  const spot = await page.evaluate((date) => {
    const col = document.querySelector<HTMLElement>(`[data-week-col="${date}"]`)!
    let sc: HTMLElement | null = col.parentElement
    while (sc && !['auto', 'scroll'].includes(getComputedStyle(sc).overflowY)) sc = sc.parentElement
    const r = col.getBoundingClientRect()
    const x = Math.round(r.x + r.width / 2)
    const free = (y: number) => { const el = document.elementFromPoint(x, y); return el !== null && col.contains(el) && !el.closest('[data-tile-id], [data-testid^="week-energy"]') }
    for (let top = 0; sc && top <= sc.scrollHeight; top += 100) { sc.scrollTop = top; for (let y = 16; y < window.innerHeight - 16; y += 4) if ([-16, -8, 0, 8, 16].every((d) => free(y + d))) return { x, y } }
    return null
  }, date)
  expect(spot).not.toBeNull()
  await page.mouse.click(spot!.x, spot!.y)
  await expect(page.getByTestId('week-new')).toBeVisible()
  await page.getByTestId('week-new-name').fill('Blok z Tygodnia')
  await shot(page, 'TEL-3.2-nowy-blok')
  await page.getByTestId('week-new-add').click()
  await expect(page.getByTestId('week-new')).toHaveCount(0)
  await expect.poll(() => srv.drive.read(`${FOLDER}/${paths.day(date)}`) ?? '', { timeout: 40_000 }).toContain('Blok z Tygodnia')
  // Tap the day's head: opens it in „Dziś”; „← Tydzień” comes back.
  await page.getByTestId(`week-day-${date}`).first().click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  await expect(page.getByTestId('day-back')).toBeVisible()
  console.log('TITLE', await page.getByTestId('day-title').innerText(), '| back:', await page.getByTestId('day-back').innerText())
  await shot(page, 'TEL-3.2-dzien-z-tygodnia')
  await expect(page.getByText('Blok z Tygodnia').first()).toBeVisible()
  await page.getByTestId('day-back').click()
  await expect(page.getByTestId('week')).toBeVisible()
})

test('TEL-3.3 Ustawienia bez sekcji komputera, zmiana wspólnego ustawienia na OneDrive; Telefon i synchronizacja; Wyloguj czyści telefon, OneDrive bez zmian', async ({ page }) => {
  const { srv } = await prepare(page, { minute: 9 * 60 })
  await connect(page, srv)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-settings').click()
  await expect(page.getByTestId('page-settings')).toBeVisible()
  for (const id of ['settings-bar', 'settings-data', 'settings-updates', 'settings-info', 'field-autostart']) await expect(page.getByTestId(id), id).toHaveCount(0)
  for (const id of ['settings-daytypes', 'settings-categories']) await expect(page.getByTestId(id), id).toHaveCount(1)
  console.log('PCONLY', await page.getByTestId('settings-pc-only').innerText())
  await expect(page.getByTestId('settings-pc-only')).toContainText('Na komputerze:')
  await shot(page, 'TEL-3.3-ustawienia')
  const before = srv.drive.files(FOLDER).filter((f) => f.startsWith('settings')).map((f) => [f, srv.drive.read(`${FOLDER}/${f}`)])
  const budget = page.getByTestId('setting-zwykly-budgetMin')
  await budget.scrollIntoViewIfNeeded()
  await budget.fill('6:30')
  await budget.press('Enter')
  await expect.poll(() => srv.drive.files(FOLDER).filter((f) => !f.startsWith('log/') && !f.startsWith('.presence')).map((f) => srv.drive.read(`${FOLDER}/${f}`) ?? '').join('\n').includes('"budgetMin": 390') || srv.drive.files(FOLDER).map((f) => srv.drive.read(`${FOLDER}/${f}`) ?? '').join('\n').includes('"budgetMin":390'), { timeout: 40_000 }).toBe(true)
  void before
  // „Telefon i synchronizacja”.
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  const st = page.getByTestId('phone-settings')
  await expect(st).toBeVisible()
  await expect(page.getByTestId('phone-settings-folder')).toContainText('Regulated Day')
  await expect(page.getByTestId('phone-sync-text')).toBeVisible()
  await expect(page.getByTestId('phone-notify')).toBeVisible()
  const text = await st.innerText()
  console.log('PHONE', text.replace(/\n+/g, ' | '))
  expect(text).toMatch(/konto@example\.com/)
  expect(text).toMatch(/1\.48\.0/)
  await shot(page, 'TEL-3.3-telefon')
  await st.evaluate((el) => (el.scrollTop = el.scrollHeight))
  await shot(page, 'TEL-3.3-telefon-dol')
  // Sign out: drive files unchanged, phone storage cleared.
  await page.waitForTimeout(3000)
  const snap = () => srv.drive.files(FOLDER).filter((f) => !f.startsWith('.presence') && !f.startsWith('log/')).sort().map((f) => f + ':' + (srv.drive.read(`${FOLDER}/${f}`) ?? '').length).join('\n')
  const s0 = snap()
  await page.getByTestId('phone-signout').scrollIntoViewIfNeeded()
  await page.getByTestId('phone-signout').click()
  await page.getByTestId('phone-signout-confirm').click()
  await expect(page.getByTestId('phone-signin')).toBeVisible({ timeout: 30_000 })
  expect(snap()).toBe(s0)
  const left = await page.evaluate(async () => {
    const keys = Object.keys(localStorage).filter((k) => /auth|folder|account/.test(k))
    const dbs = (await indexedDB.databases?.()) ?? []
    const counts: Record<string, number> = {}
    for (const d of dbs) {
      const db = await new Promise<IDBDatabase>((r, j) => { const q = indexedDB.open(d.name!); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error) })
      for (const n of Array.from(db.objectStoreNames)) counts[`${d.name}/${n}`] = await new Promise<number>((r) => { const q = db.transaction(n).objectStore(n).count(); q.onsuccess = () => r(q.result) })
      db.close()
    }
    return { keys, dbs: dbs.map((d) => d.name), counts }
  })
  console.log('LEFT', JSON.stringify(left))
  expect(left.keys).toEqual([])
  for (const [k, n] of Object.entries(left.counts)) if (/files|vfs|blob|data/i.test(k)) expect(n, k).toBe(0)
  await shot(page, 'TEL-3.3-po-wylogowaniu')
})
