// Ciąg autonomiczny (D974): zrzuty komputera do `docs/raport-autonomiczny.md` („po” paczki). Poza CI – tylko z RD_RAPORT=<folder>.
// Dane zmyślone (bez danych użytkownika); dzień jutrzejszy – zrzut nie zależy od godziny przebiegu.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { DEFAULT_SESSIONS } from '../../src/shared/model/settings'
import { newRequest } from '../../src/shared/model/requests'
import { defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { DEFAULT_GENERAL, rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { addDays } from '../../src/shared/time/zone'
import { placeLogical } from '../../src/shared/time/day'
import { launch, logicalToday, openBlock } from './app'
import { seedAwake } from './seedAwake'

const OUT = process.env.RD_RAPORT ?? ''
test.skip(!OUT, 'zrzuty raportu – tylko z RD_RAPORT')

const block = (id: string, name: string, startMin: number, durationMin: number, categoryId = 'inne') => ({ id, name, categoryId, startMin, durationMin, fixed: false })

/** Jutro: kilka bloków dnia pracy. */
function seed(): string {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-raport-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  const rel = paths.day(tomorrow)
  mkdirSync(dirname(join(dataDir, rel)), { recursive: true })
  const blocks = [block('raport', 'Raport tygodniowy', 9 * 60, 90), block('kurs', 'Kurs angielskiego', 13 * 60, 60), block('ogrod', 'Ogród na balkonie', 15 * 60, 60)]
  writeFileSync(join(dataDir, rel), JSON.stringify({ schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 7 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks }, null, 2))
  return dataDir
}

async function snap(page: Page, name: string): Promise<void> {
  mkdirSync(OUT, { recursive: true })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(OUT, `${name}.png`) })
}

test('C: przeniesienie bloku – dymek „Przeniesiono … · Cofnij”', async () => {
  const { app, page } = await launch({ env: { RD_DATA_DIR: seed() }, args: ['--force-device-scale-factor=2'] })
  try {
    await page.setViewportSize({ width: 1280, height: 800 }).catch(() => undefined)
    await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('day-next').click()
    const tile = page.getByTestId('block-ogrod')
    await expect(tile).toBeVisible({ timeout: 15_000 })
    await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const box = (await tile.boundingBox())!
    await page.mouse.move(box.x + 60, box.y + 14)
    await page.mouse.down()
    await page.mouse.move(box.x + 60, box.y + 14 + 50, { steps: 4 })
    await page.mouse.move(box.x + 60, box.y + 14 + 99, { steps: 4 })
    await page.mouse.up()
    await expect(page.locator('[data-toast] [role="status"]').filter({ hasText: 'Przeniesiono' })).toHaveCount(1)
    await page.mouse.move(5, 400)
    await snap(page, 'pc-przeniesienie')
  } finally {
    await app.close()
  }
})

/** Dane G (D997–D1003): dzisiaj bloki, wczoraj niezamknięty dzień, prośby (jedna bez osoby) i rytuał od przedwczoraj. */
function seedG(): { dir: string; today: string } {
  const dir = mkdtempSync(join(tmpdir(), 'rd-raport-g-'))
  const { today } = seedAwake(dir, [block('raport', 'Raport tygodniowy', 9 * 60, 90, 'analiza'), block('kurs', 'Kurs angielskiego', 13 * 60, 60, 'nauka')])
  const yesterday = addDays(today, -1)
  write(dir, paths.day(yesterday), { schema: 1, date: yesterday, dayType: 'zwykly', wakeMin: 7 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [block('wczoraj', 'Analiza budżetu', 9 * 60, 60, 'analiza'), block('obiad', 'Obiad', 12 * 60, 30, 'posilek')] })
  const rdFile = join(dir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: addDays(today, -2), people: [{ id: 'ania', name: 'Ania', archived: false }] }, null, 2))
  const now = Date.now()
  write(dir, paths.record('request', 'g-ania'), newRequest('g-ania', now - 2000, { person: 'ania', estimateMin: 40, note: 'pomoc przy przeprowadzce regału' }))
  write(dir, paths.record('request', 'g-bez'), newRequest('g-bez', now - 1000, { person: null, estimateMin: 20, note: 'Pomoc z komputerem' }))
  return { dir, today }
}

function write(dir: string, rel: string, value: unknown): void {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}

/** Zrzut elementu do folderu raportu (nazwa bez rozszerzenia). */
async function shotEl(loc: import('@playwright/test').Locator, name: string): Promise<void> {
  mkdirSync(OUT, { recursive: true })
  await loc.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await loc.screenshot({ path: join(OUT, `${name}.png`) })
}

test('G: F1 – pomoc: część „Mysz”, F2, Ctrl+C i Ctrl+V', async () => {
  const { app, page } = await launch({ env: { RD_DATA_DIR: seedG().dir }, args: ['--force-device-scale-factor=2'] })
  try {
    // Okno wyższe, żeby od F2 do ostatniego wiersza „Mysz” lista zmieściła się bez przewijania.
    await page.setViewportSize({ width: 1280, height: 1100 }).catch(() => undefined)
    await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
    await page.keyboard.press('F1')
    const help = page.getByTestId('help-shortcuts')
    await expect(help).toBeVisible()
    await expect(help).toContainText('Mysz')
    await expect(help.locator('dt', { hasText: 'F2' })).toBeInViewport()
    await expect(help.locator('dt', { hasText: 'Ctrl+C' })).toBeInViewport()
    await expect(help.locator('dt', { hasText: 'Ctrl+V' })).toBeInViewport()
    const lastMouse = help.locator('dt', { hasText: 'Mysz – przeciągnięcie krawędzi' })
    await lastMouse.scrollIntoViewIfNeeded()
    await expect(lastMouse).toBeInViewport()
    await page.evaluate(() => document.fonts.ready)
    mkdirSync(OUT, { recursive: true })
    await help.screenshot({ path: join(OUT, 'G-f1-mysz-po.png') })
  } finally {
    await app.close()
  }
})

test('G: Sprawy – „Prośby – dziś” i prośba bez osoby', async () => {
  const { dir } = seedG()
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, args: ['--force-device-scale-factor=2'] })
  try {
    await page.setViewportSize({ width: 1280, height: 800 }).catch(() => undefined)
    await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
    // Dwie prośby „na żywo” (start i koniec od razu): Ania i bez osoby. `requestAfter` nie działa przed 04:10 dnia logicznego.
    const timer = (a: Record<string, unknown>) => page.evaluate((x) => window.rd.timer(x as never), a)
    expect((await timer({ a: 'requestNow', request: 'g-ania', person: 'ania' })).ok).toBe(true)
    expect((await timer({ a: 'requestEnd', request: 'g-ania' })).ok).toBe(true)
    expect((await timer({ a: 'requestNow', request: 'g-bez', person: null })).ok).toBe(true)
    expect((await timer({ a: 'requestEnd', request: 'g-bez' })).ok).toBe(true)
    await page.getByTestId('nav-requests').click()
    const line = page.getByTestId('request-count-line')
    await expect(line).toContainText('Prośby – dziś', { timeout: 15_000 })
    await expect(line).toContainText('w tym tygodniu')
    await expect(page.locator('body')).not.toContainText('osoba: ?')
    await page.evaluate(() => document.fonts.ready)
    mkdirSync(OUT, { recursive: true })
    await page.screenshot({ path: join(OUT, 'G-sprawy-prosby-po.png') })
  } finally {
    await app.close()
  }
})

test('G: niezamknięty dzień w planie porannym – co się zmieni pod wierszem, skutek odpowiedzi w podpowiedzi', async () => {
  const { dir } = seedG()
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, args: ['--force-device-scale-factor=2'] })
  try {
    await page.setViewportSize({ width: 1280, height: 800 }).catch(() => undefined)
    const card = page.locator('[data-morning-row^="day:"]').first()
    await expect(card).toBeVisible({ timeout: 30_000 })
    await expect(card.getByRole('button', { name: 'jak zapisano' })).toHaveAttribute('title', /^Jak zapisano –/)
    await expect(card.getByRole('button', { name: 'nie pamiętam' })).toHaveAttribute('title', /^Nie pamiętam –/)
    await page.evaluate(() => document.fonts.ready)
    await shotEl(card, 'G-niezamkniete-po')
  } finally {
    await app.close()
  }
})

test('G: objaśnienie słowa „przyjęte” na osi „Dziś”', async () => {
  const { dir } = seedG()
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, args: ['--force-device-scale-factor=2'] })
  try {
    await page.setViewportSize({ width: 1280, height: 800 }).catch(() => undefined)
    await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
    const word = page.getByTestId('energy-assumed').getByText('przyjęte')
    await expect(word).toBeVisible({ timeout: 15_000 })
    // Oś przewinięta do bloku o 9:00, nie do „teraz” (04:xx), żeby napisy godzin nie nachodziły na podpisy.
    await page.getByTestId('block-raport').scrollIntoViewIfNeeded()
    await expect(word).toBeInViewport()
    await word.hover()
    await page.evaluate(() => document.fonts.ready)
    // Wycinek 700×300 wokół słowa: podpis nad pasami G E B C i legenda panelu obok (kropkowane podkreślenia).
    const b = (await word.boundingBox())!
    const vp = page.viewportSize()!
    const x = Math.max(0, Math.min(b.x - 380, vp.width - 700))
    const y = Math.max(0, b.y - 20)
    mkdirSync(OUT, { recursive: true })
    await page.screenshot({ path: join(OUT, 'G-objasnienie-po.png'), clip: { x, y, width: 700, height: Math.min(300, vp.height - y) } })
  } finally {
    await app.close()
  }
})

/** H: zasiew dla zrzutów paczki H – dziś i dni tego tygodnia z blokami (w tym dwa równoległe), zmyślone dane. */
function seedH(): string {
  const dir = mkdtempSync(join(tmpdir(), 'rd-raport-h-'))
  const today = logicalToday()
  const zwykly = { ...DEFAULT_SETTINGS.dayTypes.zwykly, bedtimeMin: 27 * 60 + 59 }
  const settings = { ...DEFAULT_SETTINGS, dayTypes: { ...DEFAULT_SETTINGS.dayTypes, zwykly } }
  const records = firstComputerRecords({ settings, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} }, Date.now(), 'seed')
  const put = (rel: string, value: unknown) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
  }
  for (const r of records) put(r.rel, r.value)
  const sessions = Object.fromEntries(DEFAULT_SESSIONS.map((x) => [x.id, 'no']))
  const day = (date: string, blocks: unknown[], extra: Record<string, unknown> = {}) => put(paths.day(date), { schema: 1, date, dayType: 'zwykly', blocks, ...extra })
  day(today, [block('a1', 'Raport tygodniowy', 8 * 60, 60, 'analiza'), block('a2', 'Kurs angielskiego', 9 * 60 + 30, 60, 'nauka'), block('a3', 'Ogród na balkonie', 11 * 60, 60, 'projekty'), block('a4', 'Rozmowa kwartalna', 13 * 60, 60), block('a5', 'Przegląd notatek', 15 * 60, 60, 'analiza')], { wakeMin: 4 * 60, sessions })
  for (let k = 1; k <= 6; k++) {
    const date = addDays(today, k)
    day(date, [block(`b${k}1`, 'Raport miesięczny', 8 * 60, 90, 'analiza'), block(`b${k}2`, 'Kurs angielskiego', 8 * 60, 90, 'nauka'), block(`b${k}3`, 'Ogród na balkonie', 11 * 60, 60, 'projekty')])
    const past = addDays(today, -k)
    day(past, [block(`c${k}1`, 'Raport miesięczny', 9 * 60, 90, 'analiza'), block(`c${k}2`, 'Kurs angielskiego', 13 * 60, 60, 'nauka')], { wakeMin: 7 * 60 })
    // Dzień zamrożony z obecnością w dzienniku: granica dotrzymana / nie dotrzymana / bez danych, regeneracja osiągnięta albo nie.
    const [boundary, extensionMin, toward] = ([['kept', 0, 300], ['noData', 0, 30], ['broken', 25, 120], ['kept', 0, 95], ['noData', 0, 60], ['kept', 0, 150]] as const)[k - 1]!
    mkdirSync(join(dir, 'log', past.slice(0, 4), past), { recursive: true })
    const presence = { id: `seed-${past}-0`, c: 'seed', n: 0, t: placeLogical(past, 7 * 60), l: placeLogical(past, 7 * 60), v: 1, day: past, dom: 'meta', k: 'presence.first', at: placeLogical(past, 7 * 60) }
    writeFileSync(join(dir, 'log', past.slice(0, 4), past, 'seed.jsonl'), JSON.stringify(presence) + '\n')
    mkdirSync(join(dir, 'grades', past.slice(0, 4)), { recursive: true })
    const grade = { day: past, at: placeLogical(addDays(past, 2), 9 * 60), v: 1, how: 'ready', know: { seed: 0 }, missing: [], grade: { boundary, free: false, closed: 'ritual', dayType: 'zwykly', extensionMin, regen: { towardMin: toward, requiredMin: 90, reached: toward >= 90 } } }
    writeFileSync(join(dir, 'grades', past.slice(0, 4), `seed-${k}.jsonl`), JSON.stringify(grade) + '\n')
  }
  return dir
}

for (const width of [1280, 860]) {
  test(`H: „Tydzień” przy ${width} px – godziny całe albo wcale, nagłówek dnia`, async () => {
    const { app, page } = await launch({ env: { RD_DATA_DIR: seedH(), RD_WORK_AREA: `${width}x800` }, args: ['--force-device-scale-factor=2'] })
    try {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('week')).toBeVisible()
      await expect(page.getByTestId(`week-regen-${logicalToday()}`)).toBeVisible({ timeout: 30_000 })
      await page.waitForTimeout(800)
      await snap(page, `H-tydzien-${width}-po`)
    } finally {
      await app.close()
    }
  })
}

test('H: „Dziś” przy 860 px – panel bloku jako nakładka nad osią', async () => {
  const { app, page } = await launch({ env: { RD_DATA_DIR: seedH(), RD_WORK_AREA: '860x800' }, args: ['--force-device-scale-factor=2'] })
  try {
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('block-a2').scrollIntoViewIfNeeded()
    await openBlock(page.getByTestId('block-a2'))
    await expect(page.getByTestId('block-editor')).toBeVisible()
    await page.mouse.move(2, 2)
    await page.waitForTimeout(600)
    await snap(page, 'H-860-panel-po')
  } finally {
    await app.close()
  }
})

test('H: oś „Dziś” z klawiatury – kafelek-przystanek z fokusem', async () => {
  const { app, page } = await launch({ env: { RD_DATA_DIR: seedH(), RD_WORK_AREA: '1280x800' }, args: ['--force-device-scale-factor=2'] })
  try {
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('block-a1')).toBeVisible({ timeout: 30_000 })
    const folded = page.getByTestId('morning-toggle')
    if ((await folded.count()) > 0) await folded.evaluate((el) => (el as HTMLElement).click())
    await page.getByTestId('menu-hide').focus()
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab')
      if (await page.evaluate(() => document.activeElement?.hasAttribute('data-tile-id'))) break
    }
    await page.keyboard.press('ArrowDown')
    await expect(page.locator('[data-axis="true"] [data-tile-id]:focus')).toHaveCount(1)
    await page.getByTestId('block-a2').scrollIntoViewIfNeeded()
    await page.mouse.move(2, 2)
    await page.waitForTimeout(600)
    await snap(page, 'H-os-klawiatura-po')
  } finally {
    await app.close()
  }
})
