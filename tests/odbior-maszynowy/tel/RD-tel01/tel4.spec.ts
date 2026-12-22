// RD-tel01 TEL-4.x: sync both ways on the fake OneDrive (the computer's side = the files on it), offline work and the return of the network.
import { expect, test, type Page } from '@playwright/test'
import { prepare, connect, closeAll, shot, FOLDER, foldMorning } from './helpers'
import { newTask } from '../../../../src/shared/model/requests'
import { paths } from '../../../../src/shared/data/paths'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closeAll)

type Srv = Awaited<ReturnType<typeof prepare>>['srv']
const all = (srv: Srv) => srv.drive.files(FOLDER)
const reqs = (srv: Srv) => all(srv).filter((f) => f.startsWith('requests/')).map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
const logs = (srv: Srv) => all(srv).filter((f) => f.startsWith('log/')).map((f) => srv.drive.read(`${FOLDER}/${f}`) ?? '').join('\n')
const iphoneCopies = (srv: Srv) => all(srv).filter((f) => /-IPHONE-/i.test(f))
const setVisible = (page: Page, v: boolean) => page.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { value: v ? 'visible' : 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }, v)

async function openTile(page: Page, id: string) {
  const tile = page.getByTestId(`block-${id}`)
  await tile.scrollIntoViewIfNeeded()
  const b = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(b.height / 2) } })
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
}

test('TEL-4.1 zmiany z telefonu (nazwa bloku, sprawa, start i koniec bloku) na OneDrive w ciągu kilkudziesięciu sekund, bez kopii -IPHONE-', async ({ page }) => {
  const { srv, today } = await prepare(page, { minute: 9 * 60 + 50 })
  await connect(page, srv)
  await foldMorning(page)
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })
  const t0 = Date.now()
  await openTile(page, 'pc2')
  await page.getByTestId('phone-block-sheet').getByTestId('block-name').fill('Analiza z telefonu')
  await page.getByTestId('phone-block-sheet').getByTestId('block-name').press('Tab')
  await page.getByTestId('phone-sheet-close').click()
  await expect.poll(() => srv.drive.read(`${FOLDER}/${paths.day(today)}`) ?? '', { timeout: 60_000, intervals: [250] }).toContain('Analiza z telefonu')
  const tName = Date.now() - t0
  const t1 = Date.now()
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill('Sprawa z telefonu')
  await page.getByTestId('quick-title').press('Enter')
  await expect.poll(() => reqs(srv).map((r) => r.title), { timeout: 60_000, intervals: [250] }).toContain('Sprawa z telefonu')
  const tReq = Date.now() - t1
  const t2 = Date.now()
  await openTile(page, 'pcblock')
  await page.getByTestId('phone-block-sheet').getByTestId('block-timer-start').click()
  if (await page.getByTestId('phone-block-sheet').count()) await page.getByTestId('phone-sheet-close').click()
  await page.waitForTimeout(1000)
  await page.getByTestId('bar-phone-main').click()
  await expect.poll(() => logs(srv), { timeout: 60_000, intervals: [250] }).toContain('"block.end"')
  const tEnd = Date.now() - t2
  console.log('TIMES ms name/request/end', tName, tReq, tEnd)
  expect(Math.max(tName, tReq, tEnd)).toBeLessThan(45_000)
  await page.waitForTimeout(5000)
  expect(iphoneCopies(srv)).toEqual([])
  // The change does not come back: after more runs both still there.
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await page.waitForTimeout(3000)
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('block-pc2')).toContainText('Analiza z telefonu')
  expect(srv.drive.read(`${FOLDER}/${paths.day(today)}`)).toContain('Analiza z telefonu')
  await shot(page, 'TEL-4.1-po-synchronizacji')
})

test('TEL-4.2 zmiany komputera (blok, sprawa, start bloku) na telefonie: przy otwartej aplikacji ≤ ~30 s, po powrocie z tła od razu', async ({ page }) => {
  const { srv, today } = await prepare(page, { minute: 9 * 60 + 50 })
  await connect(page, srv)
  await foldMorning(page)
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })
  await page.waitForTimeout(2000)
  // The computer: renames a block, adds a sprawa, starts a block.
  const dayRel = `${FOLDER}/${paths.day(today)}`
  const day = JSON.parse(srv.drive.read(dayRel)!) as { blocks: Array<{ id: string; name: string }> }
  day.blocks.find((b) => b.id === 'pc2')!.name = 'Analiza z komputera'
  const t0 = Date.now()
  srv.drive.put(dayRel, JSON.stringify(day, null, 2))
  srv.drive.put(`${FOLDER}/${paths.record('request', 'pcreq')}`, JSON.stringify(newTask('pcreq', t0, today, { title: 'Sprawa z komputera', list: 'today' })))
  const at = Date.now()
  const ev = { k: 'block.start', block: 'pcblock', at, bg: false, planned: { name: 'Raport z komputera', task: null, routine: null, requests: [], categoryId: 'inne', variantId: null, durationMin: 60, fixed: false, costs: null, routineCosts: null, bgCostPct: null, selfEnd: false }, confirmUntil: null, how: 'click', day: today, dom: 'timer', id: 'pc-dom-900', c: 'pc-dom', n: 900, t: at, l: at, v: 31 }
  srv.drive.put(`${FOLDER}/${paths.log(today, 'pc-dom')}`, JSON.stringify(ev) + '\n')
  await expect(page.getByTestId('block-pc2')).toContainText('Analiza z komputera', { timeout: 70_000 })
  const tSeen = Date.now() - t0
  await expect(page.getByTestId('bar-phone-line')).toContainText('Raport z komputera', { timeout: 20_000 })
  const tRun = Date.now() - t0
  await page.getByTestId('phone-nav-requests').click()
  await expect.poll(() => page.getByTestId('requests').getByTestId('case-title-text').allTextContents(), { timeout: 20_000 }).toContain('Sprawa z komputera')
  console.log('TIMES ms block/run', tSeen, tRun)
  expect(tSeen).toBeLessThanOrEqual(40_000)
  await page.getByTestId('phone-nav-today').click()
  await shot(page, 'TEL-4.2-zmiana-z-komputera')
  // Background → change → foreground: pulled at once.
  await setVisible(page, false)
  await page.waitForTimeout(1500)
  const d2 = JSON.parse(srv.drive.read(dayRel)!) as { blocks: Array<{ id: string; name: string }> }
  d2.blocks.find((b) => b.id === 'pc2')!.name = 'Analiza po powrocie'
  srv.drive.put(dayRel, JSON.stringify(d2, null, 2))
  const t1 = Date.now()
  await setVisible(page, true)
  await expect(page.getByTestId('block-pc2')).toContainText('Analiza po powrocie', { timeout: 40_000 })
  const tFront = Date.now() - t1
  console.log('TIME ms after foreground', tFront)
  expect(tFront).toBeLessThan(10_000)
  await shot(page, 'TEL-4.2-po-powrocie-z-tla')
})

test('TEL-4.3 bez sieci: praca z kopii, linia mówi, że zmiany czekają; po zamknięciu i otwarciu zmiana jest; po powrocie sieci wychodzi całość', async ({ page }) => {
  const { srv, today } = await prepare(page, { minute: 9 * 60 + 50 })
  await connect(page, srv)
  await foldMorning(page)
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 30_000 })
  srv.drive.offline = true
  await openTile(page, 'pc2')
  await page.getByTestId('phone-block-sheet').getByTestId('block-name').fill('Offline nazwa')
  await page.getByTestId('phone-block-sheet').getByTestId('block-name').press('Tab')
  await page.getByTestId('phone-sheet-close').click()
  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-title').fill('Offline sprawa')
  await page.getByTestId('quick-title').press('Enter')
  await page.waitForTimeout(3000)
  const pend = await page.getByTestId('phone-sync').getAttribute('data-pending')
  console.log('SYNC offline', pend, '|', await page.getByTestId('phone-sync').innerText(), '|', await page.getByTestId('phone-sync').getAttribute('aria-label'))
  expect(Number(pend)).toBeGreaterThan(0)
  await shot(page, 'TEL-4.3-bez-sieci')
  await page.reload()
  await expect(page.getByTestId('phone-shell')).toBeVisible({ timeout: 30_000 })
  await foldMorning(page)
  await expect(page.getByTestId('block-pc2')).toContainText('Offline nazwa')
  await page.waitForTimeout(2000)
  console.log('SYNC after reopen', await page.getByTestId('phone-sync').getAttribute('data-pending'), '|', await page.getByTestId('phone-sync').innerText())
  expect(Number(await page.getByTestId('phone-sync').getAttribute('data-pending'))).toBeGreaterThan(0)
  await shot(page, 'TEL-4.3-po-ponownym-otwarciu')
  expect(srv.drive.read(`${FOLDER}/${paths.day(today)}`)).not.toContain('Offline nazwa')
  srv.drive.offline = false
  await expect.poll(() => (srv.drive.read(`${FOLDER}/${paths.day(today)}`) ?? '').includes('Offline nazwa') && reqs(srv).some((r) => r.title === 'Offline sprawa'), { timeout: 90_000 }).toBe(true)
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 60_000 })
  await shot(page, 'TEL-4.3-po-powrocie-sieci')
})
