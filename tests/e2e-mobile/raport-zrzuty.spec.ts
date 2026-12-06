// Ciąg autonomiczny (D974): zrzuty telefonu do `docs/raport-autonomiczny.md` – „przed” (z `main` sprzed paczki) i „po”.
// Poza CI – tylko z RD_RAPORT=<folder> (pliki `<folder>/<nazwa>.png`). Dane zmyślone z `przegladPhone.ts` (bez danych użytkownika).
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { addDays } from '../../src/shared/time/zone'
import { closePhones, foldMorning, go, openPhone } from './przegladPhone'

const OUT = process.env.RD_RAPORT ?? ''
test.skip(!OUT, 'zrzuty raportu – tylko z RD_RAPORT')
test.use({ deviceScaleFactor: 2 })
test.afterEach(closePhones)

/** Zrzut widoku (bez dolnych `cut` px, gdy podane) – PNG w folderze raportu. */
async function snap(page: Page, name: string, clip?: { y: number; h: number }): Promise<void> {
  mkdirSync(OUT, { recursive: true })
  const vp = page.viewportSize()!
  await page.screenshot({ path: join(OUT, `${name}.png`), ...(clip ? { clip: { x: 0, y: clip.y, width: vp.width, height: clip.h } } : {}) })
}

test('E: „Dziś” – oś z blokiem w tle', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  await foldMorning(page)
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'tel-dzis')
})

test('E: „Sprawy”', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  await go(page, 'requests')
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'tel-sprawy')
})

test('E: „Tydzień · 3 dni”', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  await go(page, 'week')
  await expect(page.getByTestId('week').first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'tel-3dni')
})

test('C: dwa usunięcia pod rząd – jeden dymek', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  await foldMorning(page)
  const settled = () => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  for (const id of ['r7', 'r8']) {
    const t = page.getByTestId(`block-${id}`)
    await t.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))
    const b = (await t.boundingBox())!
    await page.touchscreen.tap(b.x + Math.min(80, b.width / 2), b.y + b.height / 2)
    await expect(page.getByTestId('phone-block-panel')).toBeVisible()
    await page.getByTestId('block-remove').tap()
    if (await page.getByTestId('delete-ask-yes').count()) await page.getByTestId('delete-ask-yes').tap()
    for (let i = 0; i < 3 && (await page.getByTestId('phone-sheet-close').count()); i++) await page.getByTestId('phone-sheet-close').first().tap()
    await expect(page.getByTestId(`block-${id}`)).toHaveCount(0)
    await settled()
  }
  await expect(page.locator('[data-toast] > div')).toHaveCount(1)
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'tel-dymek')
})

// ---------------------------------------------------------------- Paczka F (1.59.0): „po” – telefon, reszta miejsca (D989–D996)
const ready = async (page: Page): Promise<void> => {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

test('F: Kalendarz – lista dzisiejszego dnia rozwinięta po wejściu (D989)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'more')
  await page.getByTestId('phone-more-calendar').click()
  await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true')
  await expect(page.getByTestId('day-peek')).toBeVisible()
  await ready(page)
  await snap(page, 'F-kalendarz-po')
})

test('F: „Więcej” – tytuł u góry, lista przy belce (D990)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'more')
  await expect(page.getByTestId('more-list')).toBeVisible()
  await ready(page)
  await snap(page, 'F-wiecej-po')
})

test('F: check-in – krok z „Zapisz” i „Pomiń” na jednym ekranie (D991)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await expect(page.getByTestId('checkin')).toBeVisible()
  await ready(page)
  await snap(page, 'F-checkin-po')
})

test('F: rytuał – „Zamknij dzień · N do potwierdzenia” przyklejone u dołu (D992)', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 22 })
  const item = Array.from(srv.drive.items.values()).find((i) => i.name === 'rd.json' && i.data)!
  const rd = JSON.parse(new TextDecoder().decode(item.data!)) as Record<string, unknown>
  srv.drive.put('Dokumenty/Regulated Day/rd.json', JSON.stringify({ ...rd, ritualFrom: addDays(today, -6), gameFrom: addDays(today, -6) }, null, 2))
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  await go(page, 'today')
  await expect(page.getByTestId('ritual')).toHaveCount(1)
  await page.evaluate(() => {
    const s = document.querySelector('[data-testid="day-scroll"]') as HTMLElement
    const r = document.querySelector('[data-testid="ritual"]') as HTMLElement
    s.scrollTop += r.getBoundingClientRect().top - s.getBoundingClientRect().top - 8
  })
  await ready(page)
  await snap(page, 'F-rytual-po')
})

test('F: „Sprawy” – „Zaplanuj” jako arkusz od dołu (D994)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'requests')
  const open = page.locator('[data-testid="case-plan-open"]:visible').last()
  await open.scrollIntoViewIfNeeded()
  await open.click()
  await expect(page.getByTestId('case-plan-sheet')).toBeVisible()
  await ready(page)
  await snap(page, 'F-zaplanuj-po')
})

test('F: blok trwa dłużej – „Przesuń resztę +60 min” (D995)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await page.getByTestId('block-r3').click()
  await expect(page.getByTestId('phone-block-panel')).toBeVisible()
  await page.getByTestId('block-timer-start').click()
  for (let i = 0; i < 3 && (await page.getByTestId('phone-sheet-close').count()); i++) {
    await page.getByTestId('phone-sheet-close').first().click()
    await ready(page)
  }
  await expect(page.getByTestId('overrun-line-act')).toHaveText('Przesuń resztę +60 min')
  await page.getByTestId('overrun-line').scrollIntoViewIfNeeded()
  await ready(page)
  await snap(page, 'F-blok-trwa-po')
})

test('F: „Tydzień · 3 dni” – cztery słupki pul, gdy liczby się nie mieszczą (D996)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'week')
  await page.getByTestId('week-mode-3days').click()
  await expect(page.getByTestId('week-mode-3days')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-testid^="week-block-"][data-place="bars"]').first()).toBeVisible()
  await ready(page)
  await snap(page, 'F-3dni-po')
})

test('F: pasek „Teraz” – „Bez bloku ▾” na szerokość słów, „Start: …” dostaje resztę (D993)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await expect(page.getByTestId('bar-phone-main')).toHaveAttribute('data-main', 'start')
  await ready(page)
  const r = await page.getByTestId('bar-phone-line').boundingBox()
  await snap(page, 'F-pasek-teraz-po', { y: Math.max(0, r!.y - 60), h: Math.min(r!.height + 120, 844 - Math.max(0, r!.y - 60)) })
})

test('G: „Sprawy” puste – bez skrótu Win+Alt+N', async ({ page }) => {
  await openPhone(page, { hour: 9.5, seed: 'empty' })
  await go(page, 'requests')
  const why = page.getByText('Nic tu jeszcze nie ma')
  await expect(why).toBeVisible()
  await expect(page.locator('body')).not.toContainText('Win+Alt+N')
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'G-tel-puste-sprawy-po')
})

test('G: „Dziś” puste – podpowiedź pod nagłówkiem dnia', async ({ page }) => {
  await openPhone(page, { hour: 9.5, seed: 'empty' })
  // Poranny plan zwinięty: podpowiedź jest pod nim, poza zwiniętym panelem „Dzień” (D1001).
  await foldMorning(page)
  const hint = page.getByTestId('empty-day-hint')
  await expect(hint).toBeVisible()
  await hint.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'G-tel-pusty-dzis-po')
})

test('G: „Więcej” z „Jak to działa”', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  await go(page, 'more')
  await expect(page.getByTestId('phone-more-concepts')).toBeVisible()
  await expect(page.getByTestId('phone-more-concepts')).toContainText('Jak to działa')
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'G-tel-wiecej-po')
})

test('G: notka słowa „przyjęte” na telefonie – cała w ekranie', async ({ page }) => {
  await openPhone(page, { hour: 9.5 })
  const term = page.getByTestId('term-assumed').first()
  await expect(term).toBeVisible()
  await term.tap()
  const note = page.getByTestId('term-note-assumed').first()
  await expect(note).toBeVisible()
  const box = (await note.boundingBox())!
  const vp = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width)
  await page.evaluate(() => document.fonts.ready)
  await snap(page, 'G-tel-objasnienie-po')
})
