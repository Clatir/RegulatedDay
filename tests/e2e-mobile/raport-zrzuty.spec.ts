// Ciąg autonomiczny (D974): zrzuty telefonu do `docs/raport-autonomiczny.md` – „przed” (z `main` sprzed paczki) i „po”.
// Poza CI – tylko z RD_RAPORT=<folder> (pliki `<folder>/<nazwa>.png`). Dane zmyślone z `przegladPhone.ts` (bez danych użytkownika).
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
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

// ---------------------------------------------------------------- Paczka H (1.61.0): „po” – telefon, dostępność (D1005–D1008)
async function setTextSize(page: Page, label: string): Promise<void> {
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await expect(page.getByTestId('phone-settings')).toBeVisible()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: label }).click()
}

test('H: „Dziś” przy 130 % – nazwy kafelków, krótszy nagłówek daty (D1005)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await setTextSize(page, '130 %')
  await go(page, 'today')
  await expect(page.getByTestId('block-r6')).toBeVisible()
  await ready(page)
  await snap(page, 'H-tel-130-dzis-po')
})

test('H: „Tydzień · 3 dni” przy 130 % (D1005)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await setTextSize(page, '130 %')
  await go(page, 'week')
  await page.getByTestId('week-mode-3days').click()
  await expect(page.getByTestId('week-mode-3days')).toHaveAttribute('aria-pressed', 'true')
  await ready(page)
  await snap(page, 'H-tel-130-tydzien-po')
})

test('H: kreska chowania dolnego menu – pole dotyku 120 × 20 pt zaznaczone na czas zrzutu (D1006)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  // Tylko w tym teście: pole dotyku (przycisk – niebieski obrys, jego `::after` w górę – czerwone wypełnienie).
  await page.addStyleTag({ content: "[data-testid='phone-nav-hide'] { outline: 1px solid #4aa3ff; } [data-testid='phone-nav-hide']::after { background: rgba(255, 60, 60, 0.45); outline: 1px solid #ff3c3c; }" })
  await ready(page)
  const g = (await page.getByTestId('phone-nav-hide').boundingBox())!
  const box = await page.evaluate((id) => { const r = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect(); const a = getComputedStyle(document.querySelector(`[data-testid="${id}"]`)!, '::after'); return { w: Math.round(r.width), h: Math.round(r.height), after: a.inset } }, 'phone-nav-hide')
  console.log('kreska', JSON.stringify(box), Math.round(g.y))
  await snap(page, 'H-tel-kreska-po', { y: g.y - 150, h: 844 - (g.y - 150) })
})

test('H: arkusz „Do Skrzynki” – „Dodaj” wyłączony i włączony, kontrast ≥ 4,5 : 1 (D1008)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('phone-quick-sheet')).toBeVisible()
  await expect(page.getByTestId('quick-save')).toBeDisabled()
  await ready(page)
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  const sheet = (await page.getByTestId('phone-quick-sheet').locator('[role="dialog"]').boundingBox())!
  await snap(page, 'H-tel-arkusz-po', { y: sheet.y - 10, h: 844 - sheet.y + 10 })
  await page.getByTestId('quick-title').fill('Zadzwonić do biura')
  await expect(page.getByTestId('quick-save')).toBeEnabled()
  await ready(page)
  await snap(page, 'H-tel-arkusz-po-wlaczony', { y: sheet.y - 10, h: 844 - sheet.y + 10 })
})
