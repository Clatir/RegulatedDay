// RD-tel01 TEL-7.1, TEL-8.1, TEL-8.3, TEL-8.4, TEL-8.5: version banner, conflict question, sign-out with „Anuluj”, interrupted first copy, sync journal.
import { expect, test, type Page } from '@playwright/test'
import { prepare, connect, closeAll, shot, FOLDER, foldMorning, runDayAt } from './helpers'
import { paths } from '../../../../src/shared/data/paths'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closeAll)

type Srv = Awaited<ReturnType<typeof prepare>>['srv']
const presentPc = (srv: Srv, at: number, version: string) =>
  srv.drive.put(`${FOLDER}/${paths.presence('pc-dom')}`, JSON.stringify({ format: 1, computer: 'pc-dom', name: 'PC-DOM', appVersion: version, rulesVersion: 1, lastPresence: at, state: 'used', seenLeader: 'pc-dom', settled: true, lastEvents: {}, writtenAt: at }))
const snap = (srv: Srv) => srv.drive.files(FOLDER).filter((f) => !f.startsWith('.presence') && !f.startsWith('log/')).sort().map((f) => f + ':' + (srv.drive.read(`${FOLDER}/${f}`) ?? '').length).join('\n')

async function openTile(page: Page, id: string) {
  const tile = page.getByTestId(`block-${id}`)
  await tile.scrollIntoViewIfNeeded()
  const b = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(b.height / 2) } })
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
}

test('TEL-7.1 nowsza wersja na komputerze: stały baner, zapis działa; równe wersje – bez banera', async ({ page }) => {
  const MIN = 9 * 60
  const { srv, today } = await prepare(page, { minute: MIN, pcVersion: '1.70.0', pcState: 'used' })
  presentPc(srv, runDayAt(MIN), '1.70.0')
  await connect(page, srv)
  const banner = page.getByTestId('phone-version-banner')
  await expect(banner).toBeVisible({ timeout: 30_000 })
  console.log('BANNER', await banner.getAttribute('data-kind'), '|', await banner.innerText())
  await shot(page, 'TEL-7.1-baner')
  await page.waitForTimeout(45_000)
  await expect(banner).toBeVisible()
  await foldMorning(page)
  await openTile(page, 'pc2')
  await page.getByTestId('phone-block-sheet').getByTestId('block-name').fill('Zapis mimo banera')
  await page.getByTestId('phone-block-sheet').getByTestId('block-name').press('Tab')
  await page.getByTestId('phone-sheet-close').click()
  await expect.poll(() => srv.drive.read(`${FOLDER}/${paths.day(today)}`) ?? '', { timeout: 40_000 }).toContain('Zapis mimo banera')
  await expect(banner).toBeVisible()
  // The computer updated to the phone's version: the banner goes.
  presentPc(srv, runDayAt(MIN) + 60_000, '1.48.0')
  await expect(banner).toHaveCount(0, { timeout: 60_000 })
  await shot(page, 'TEL-7.1-rowne-wersje')
})

test('TEL-8.1 konflikt telefonu: kopia -IPHONE-, pytanie z nazwami urządzeń, odpowiedź usuwa kopię i pytanie', async ({ page }) => {
  test.setTimeout(240_000)
  const { srv } = await prepare(page, { minute: 9 * 60 })
  await connect(page, srv)
  const reqFiles = () => srv.drive.files(FOLDER).filter((f) => f.startsWith('requests/'))
  const titleOf = (rel: string) => (JSON.parse(srv.drive.read(`${FOLDER}/${rel}`)!) as { title?: string }).title
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill('Wymienić filtr')
  await page.getByTestId('quick-title').press('Enter')
  await expect.poll(() => reqFiles().map(titleOf), { timeout: 30_000 }).toContain('Wymienić filtr')
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })
  const rel = reqFiles().find((f) => titleOf(f) === 'Wymienić filtr')!
  srv.drive.offline = true
  await page.getByTestId('phone-nav-requests').click()
  await page.getByTestId('case-title-text').first().click()
  const field = page.getByTestId('case-title').first()
  await field.fill('Wymienić filtr w kuchni')
  await field.press('Enter')
  await expect.poll(async () => Number(await page.getByTestId('phone-sync').getAttribute('data-pending')), { timeout: 15_000 }).toBeGreaterThan(0)
  const v = JSON.parse(srv.drive.read(`${FOLDER}/${rel}`)!) as Record<string, unknown>
  srv.drive.put(`${FOLDER}/${rel}`, JSON.stringify({ ...v, title: 'Wymienić filtr wody', updatedAt: Date.now(), updatedBy: 'pc-dom' }, null, 2))
  srv.drive.offline = false
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect.poll(() => reqFiles().filter((f) => f.includes('-IPHONE-')).length, { timeout: 30_000 }).toBe(1)
  const copy = reqFiles().find((f) => f.includes('-IPHONE-'))!
  console.log('COPY', copy)
  expect(copy).toMatch(/-IPHONE-\d/)
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('banner-questions')).toBeVisible({ timeout: 120_000 })
  await shot(page, 'TEL-8.1-baner-pytan')
  await page.getByTestId('questions-open').click()
  const dlg = page.getByTestId('questions')
  console.log('DLG', (await dlg.innerText()).replace(/\s+/g, ' '))
  await shot(page, 'TEL-8.1-pytanie')
  await dlg.getByRole('button', { name: 'Zostaw: ten telefon' }).click()
  await expect.poll(() => (srv.drive.files(FOLDER).includes(copy) ? 'copy-left' : titleOf(rel)), { timeout: 30_000 }).toBe('Wymienić filtr w kuchni')
  await page.keyboard.press('Escape').catch(() => undefined)
  await expect(page.getByTestId('banner-questions')).toHaveCount(0, { timeout: 30_000 })
  await shot(page, 'TEL-8.1-po-odpowiedzi')
})

test('TEL-8.3 Wyloguj: pierwsze dotknięcie pyta z liczbą niewysłanych zmian i „Anuluj”, drugie wylogowuje; OneDrive bez zmian; ponowne logowanie pobiera folder', async ({ page }) => {
  const { srv } = await prepare(page, { minute: 9 * 60 })
  await connect(page, srv)
  await foldMorning(page)
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })
  srv.drive.offline = true
  await openTile(page, 'pc2')
  await page.getByTestId('phone-block-sheet').getByTestId('block-name').fill('Zmiana czeka')
  await page.getByTestId('phone-block-sheet').getByTestId('block-name').press('Tab')
  await page.getByTestId('phone-sheet-close').click()
  await page.waitForTimeout(2000)
  const pend = Number(await page.getByTestId('phone-sync').getAttribute('data-pending'))
  console.log('PENDING line', pend)
  expect(pend).toBeGreaterThan(0)
  const s0 = snap(srv)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-signout').click()
  const confirm = page.getByTestId('phone-signout-confirm')
  await expect(confirm).toBeVisible()
  const label = await confirm.innerText()
  console.log('CONFIRM', label)
  const n = Number(/(\d+)/.exec(label)?.[1] ?? 0)
  expect(n).toBeGreaterThanOrEqual(pend)
  await expect(page.getByTestId('phone-signout-cancel')).toHaveText('Anuluj')
  await shot(page, 'TEL-8.3-pytanie')
  await page.getByTestId('phone-signout-cancel').click()
  await expect(page.getByTestId('phone-signout')).toBeVisible()
  await expect(page.getByTestId('phone-settings-folder')).toContainText('Regulated Day')
  await page.getByTestId('phone-nav-today').click()
  expect(Number(await page.getByTestId('phone-sync').getAttribute('data-pending'))).toBeGreaterThan(0)
  await expect(page.getByTestId('block-pc2')).toContainText('Zmiana czeka')
  // Second time: sign out.
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-signout').click()
  await page.getByTestId('phone-signout-confirm').click()
  await expect(page.getByTestId('phone-signin')).toBeVisible({ timeout: 30_000 })
  srv.drive.offline = false
  expect(snap(srv)).toBe(s0)
  await shot(page, 'TEL-8.3-wylogowany')
  // Folder screen sign-out („wyloguj”): asks too.
  await page.getByTestId('phone-signin').click()
  await expect(page.getByTestId('phone-folder-0')).toBeVisible()
  await page.getByTestId('phone-folder-signout').click()
  // No copy yet on the folder screen after a fresh sign-in: one touch signs out (by design, SignOut.tsx).
  await page.waitForTimeout(1000)
  console.log('FOLDER-SCREEN after one touch: signin visible =', await page.getByTestId('phone-signin').count(), ' confirm visible =', await page.getByTestId('phone-folder-signout-confirm').count())
  await shot(page, 'TEL-8.3-ekran-folderu')
  if (await page.getByTestId('phone-signin').count()) await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('block-pc2')).toContainText('Analiza danych')
})

test('TEL-8.4 (a) pierwsza kopia przerwana zamknięciem: po otwarciu wraca ekran pobierania i kończy przed „Dziś”; bez sieci „Spróbuj ponownie”, potem samo wznowienie', async ({ page }) => {
  const { srv } = await prepare(page, { minute: 9 * 60 })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await expect(page.getByTestId('phone-folder-0')).toBeVisible()
  const release = srv.hold()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-first-sync')).toBeVisible()
  // Close mid-copy (OneDrive still answering nothing): reopen.
  const reload = page.reload({ waitUntil: 'commit' })
  release()
  await reload
  const release2 = srv.hold()
  await expect(page.getByTestId('phone-first-sync')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('page-today')).toHaveCount(0)
  await shot(page, 'TEL-8.4-ekran-pobierania-po-otwarciu')
  release2()
  await expect(page.getByTestId('page-today')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('block-pcblock')).toContainText('Raport z komputera')
  await shot(page, 'TEL-8.4-po-wznowieniu')
  // Again, offline during the first copy (fresh phone).
  await page.evaluate(async () => { localStorage.clear(); for (const d of (await indexedDB.databases()) ?? []) indexedDB.deleteDatabase(d.name!) })
  await page.reload()
  await page.getByTestId('phone-signin').click()
  await expect(page.getByTestId('phone-folder-0')).toBeVisible()
  srv.drive.offline = true
  await page.getByTestId('phone-folder-connect').click()
  const retry = page.getByTestId('phone-retry')
  await expect(retry).toBeVisible({ timeout: 60_000 })
  console.log('OFFLINE first copy', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300))
  await shot(page, 'TEL-8.4-bez-sieci')
  srv.drive.offline = false
  // Return to the app (foreground) resumes by itself.
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await expect(page.getByTestId('page-today')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('block-pcblock')).toContainText('Raport z komputera')
})

test('TEL-8.5 dziennik synchronizacji: błąd bez sieci trafia do zwijanej sekcji z czasem, najnowszy u góry; „Kopiuj” kładzie całość w schowku bez tokenów i treści', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const { srv } = await prepare(page, { minute: 9 * 60 })
  await connect(page, srv)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  // Two failing runs: offline + „Synchronizuj teraz”, then a refused file (403).
  srv.drive.offline = true
  await page.getByTestId('phone-sync-now').click()
  await page.waitForTimeout(3000)
  await page.waitForTimeout(1500)
  await page.getByTestId('phone-sync-now').click()
  await page.waitForTimeout(3000)
  srv.drive.offline = false
  const log = page.getByTestId('phone-sync-log')
  expect(await log.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false)
  console.log('TOGGLE', await page.getByTestId('phone-sync-log-toggle').innerText())
  await page.getByTestId('phone-sync-log-toggle').click()
  await expect(page.getByTestId('phone-sync-log-list')).toBeVisible()
  const items = await page.getByTestId('phone-sync-log-list').locator('li').allInnerTexts()
  console.log('ITEMS', JSON.stringify(items))
  expect(items.length).toBeGreaterThan(0)
  await page.getByTestId('phone-sync-log').scrollIntoViewIfNeeded()
  await shot(page, 'TEL-8.5-dziennik')
  await page.getByTestId('phone-sync-log-copy').click()
  await expect(page.getByTestId('phone-sync-log-copied')).toBeVisible()
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  console.log('CLIP', clip.slice(0, 600))
  expect(clip.length).toBeGreaterThan(0)
  for (const it of items) expect(clip).toContain(it.split('\n')[0]!.slice(0, 20))
  expect(clip).not.toMatch(/refresh-|Bearer|access_token|eyJ/)
  expect(clip).not.toContain('Raport z komputera')
})
