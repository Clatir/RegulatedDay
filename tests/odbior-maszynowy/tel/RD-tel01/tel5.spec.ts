// RD-tel01 TEL-5.x: the iOS notice plan (sound without a present computer, silent with one, silent > 12 h ahead, switch off) and the phone leading the day (D805).
import { expect, test, type Page } from '@playwright/test'
import { prepare, connect, closeAll, shot, FOLDER, runDayAt } from './helpers'
import { paths } from '../../../../src/shared/data/paths'
import { logicalDayOf } from '../../../../src/shared/time/day'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closeAll)

const MIN = 9 * 60 + 50
const blocks = {
  today: [{ id: 'sess', categoryId: 'sesja', name: 'Sesja Londyn', startMin: 10 * 60, durationMin: 60, fixed: true, origin: 'user' }],
  tomorrow: [{ id: 'tsess', categoryId: 'sesja', name: 'Sesja testowa', startMin: 15 * 60, durationMin: 30, fixed: true, origin: 'user' }]
}
type N = { key: string; at: number; title: string; body: string; silent: boolean }
const planned = (page: Page) => page.evaluate(() => (window as unknown as { __RD_NOTICES__?: { planned: N[] } }).__RD_NOTICES__?.planned ?? [])

function presentPc(srv: Awaited<ReturnType<typeof prepare>>['srv'], at: number) {
  srv.drive.put(`${FOLDER}/${paths.presence('pc-dom')}`, JSON.stringify({ format: 1, computer: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state: 'used', seenLeader: 'pc-dom', settled: true, lastEvents: {}, writtenAt: at }))
}

test('TEL-5.1 (a) bez komputera – „za 5 min” z dźwiękiem, dalej niż 12 h – cicho; wyłączony przełącznik – nic', async ({ page }) => {
  const { srv } = await prepare(page, { minute: MIN, blocks: blocks as never })
  await connect(page, srv)
  await expect.poll(async () => (await planned(page)).length, { timeout: 20_000 }).toBeGreaterThan(0)
  const p = await planned(page)
  console.log('PLAN', JSON.stringify(p.map((n) => [n.title, n.body, n.silent, new Date(n.at).toISOString()])))
  const near = p.find((n) => n.title.startsWith('Sesja Londyn'))!
  expect(near.title).toBe('Sesja Londyn o 10:00')
  expect(near.body).toMatch(/Za 5 min/)
  expect(near.silent).toBe(false)
  const far = p.find((n) => n.title.startsWith('Sesja testowa'))!
  expect(far.silent).toBe(true)
  expect(new Set(p.map((n) => n.key)).size).toBe(p.length)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await shot(page, 'TEL-5.1-telefon-powiadomienia')
  await page.getByTestId('phone-notify').click()
  await expect.poll(async () => (await planned(page)).length).toBe(0)
})

test('TEL-5.1 (b) przy obecnym komputerze – „za 5 min” cicho na telefonie', async ({ page }) => {
  const now = runDayAt(MIN)
  const { srv } = await prepare(page, { minute: MIN, blocks: blocks as never })
  presentPc(srv, now)
  await connect(page, srv)
  await expect.poll(async () => (await planned(page)).length, { timeout: 20_000 }).toBeGreaterThan(0)
  const p = await planned(page)
  console.log('PLAN-B', JSON.stringify(p.map((n) => [n.title, n.silent])))
  expect(p.find((n) => n.title.startsWith('Sesja Londyn'))!.silent).toBe(true)
})

test('TEL-5.2 bez obecnego komputera telefon na pierwszym planie zakłada dzień (day.create) po ustaleniu stanu; przy obecnym komputerze – nie', async ({ page, browser }) => {
  test.setTimeout(480_000)
  const today = logicalDayOf(runDayAt(MIN))
  const { srv } = await prepare(page, { minute: MIN, blocks: blocks as never })
  // Without today's day created: remove the seeded day file (its plan comes from the template).
  srv.drive.remove(`${FOLDER}/${paths.day(today)}`)
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 1, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', isMobile: true, hasTouch: true })
  const page2 = await ctx.newPage()
  const { srv: srv2 } = await prepare(page2, { minute: MIN, blocks: blocks as never })
  srv2.drive.remove(`${FOLDER}/${paths.day(today)}`)
  await connect(page, srv)
  await connect(page2, srv2)
  // The computer of the second folder stays present: its presence refreshed every 20 s.
  const keep = setInterval(() => presentPc(srv2, runDayAt(MIN) + (Date.now() - t0)), 20_000)
  const t0 = Date.now()
  presentPc(srv2, runDayAt(MIN))
  const log = (s: typeof srv) => s.drive.files(FOLDER).filter((f) => f.startsWith('log/')).map((f) => f + ' ' + (s.drive.read(`${FOLDER}/${f}`) ?? '')).join('\n')
  try {
    await expect.poll(() => /"k":"day\.create"/.test(log(srv)), { timeout: 400_000, intervals: [5000] }).toBe(true)
    console.log('day.create by phone after s', Math.round((Date.now() - t0) / 1000))
    const line = log(srv).split('\n').find((l) => l.includes('"day.create"'))!
    console.log('DAYCREATE file', line.slice(0, 80))
    expect(line).toMatch(/iphone-[0-9a-f]{6}\.jsonl/)
    const snapNames = (line.match(/"name":"[^"]+"/g) ?? []).slice(0, 6)
    console.log('SNAPSHOT names', snapNames.join(','))
    await shot(page, 'TEL-5.2-dzien-z-telefonu')
    // Same wait passed for the phone beside a present computer: no day.create.
    expect(/"k":"day\.create"/.test(log(srv2))).toBe(false)
    await shot(page2, 'TEL-5.2-przy-obecnym-komputerze')
  } finally {
    clearInterval(keep)
    await ctx.close()
  }
})
