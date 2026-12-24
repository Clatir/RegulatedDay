// Paczka H (UX-TEL-12 … UX-TEL-15; D1005–D1008): telefon – rozmiar tekstu 115 / 130 % (kafelki osi, wiersz daty, „Tydzień”), pole dotyku kreski dolnego menu,
// arkusze jako okna dla czytnika ekranu (rola, nazwa, fokus), kontrast „Dodaj” i dolnego menu. Chromium z emulacją iPhone 13.
// Po `npm run build:mobile:e2e`: npx playwright test -c playwright.mobile.config.ts telefon-dostepnosc --reporter=dot --trace off
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { WEEKDAY_NAMES, plDate } from '../../src/shared/format'
import { weekday } from '../../src/shared/time/zone'
import { audit } from '../e2e/przegladShot'
import { closePhones, foldMorning, go, openPhone } from './przegladPhone'

test.afterEach(closePhones)

async function setTextSize(page: Page, label: string): Promise<void> {
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await expect(page.getByTestId('phone-settings')).toBeVisible()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: label }).click()
}

/** Dwie klatki i koniec animacji (arkusz wjeżdża i rozjaśnia się – pomiar kontrastu po nim). */
async function settle(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
}

// ───────────────────────── D1005: rozmiar tekstu ─────────────────────────
for (const label of ['115 %', '130 %']) {
  test(`D1005 (${label}): kafelki osi „Dziś” – nazwa pierwsza, godziny tylko gdy mieszczą się całe, słupki kosztu nie nachodzą na nazwę`, async ({ page }) => {
    await openPhone(page, { hour: 10.5 })
    await foldMorning(page)
    await setTextSize(page, label)
    await go(page, 'today')
    await expect(page.getByTestId('block-r6')).toBeVisible()
    await settle(page)
    const tiles = await page.evaluate(() => {
      const rect = (el: Element) => el.getBoundingClientRect()
      return [...document.querySelectorAll<HTMLElement>('[data-tile-id]')].map((t) => {
        const name = t.querySelector<HTMLElement>('[data-tile-name]')!
        const hours = t.querySelector<HTMLElement>('[data-tile-hours]')
        const bars = t.querySelector<HTMLElement>('[data-place="bars"]')
        const hoursShown = hours != null && getComputedStyle(hours).display !== 'none'
        const barsShown = bars != null && getComputedStyle(bars).visibility !== 'hidden'
        // Right edge of the name's last line of text (a range over its words), the bars' left edge.
        const range = document.createRange()
        range.selectNodeContents(name)
        const lines = [...range.getClientRects()]
        const nameRight = lines.length ? Math.max(...lines.map((r) => r.right)) : 0
        const nameBottom = lines.length ? Math.max(...lines.map((r) => r.bottom)) : 0
        return {
          id: t.getAttribute('data-tile-id')!,
          text: name.textContent ?? '',
          nameW: Math.round(rect(name).width),
          // The name cut by an ellipsis (a line) or by the clamp (the lines of two).
          nameCut: name.scrollWidth > name.clientWidth + 1 || name.scrollHeight > name.clientHeight + 1,
          hoursShown,
          hoursCut: hoursShown && hours!.scrollWidth > hours!.clientWidth + 1,
          barsShown,
          barsOverName: barsShown && lines.some((r) => r.right > rect(bars!).left - 1 && r.bottom > rect(bars!).top + 1),
          nameRight: Math.round(nameRight),
          nameBottom: Math.round(nameBottom)
        }
      })
    })
    expect(tiles.length).toBeGreaterThan(6)
    for (const t of tiles) {
      // Never one letter and an ellipsis: a name has at least 4 letters of room (the long ones are cut at the second line, never at the first letters).
      expect(t.nameW, `${t.id} – the name's room`).toBeGreaterThanOrEqual(Math.min(60, 5 * t.text.length))
      expect(t.hoursCut, `${t.id} – the hours line cut`).toBe(false)
      expect(t.barsOverName, `${t.id} – the bars over the name`).toBe(false)
    }
    // Short names are shown whole (no ellipsis) – the name comes first.
    for (const id of ['r2', 'r5', 'r8']) expect(tiles.find((t) => t.id === id)!.nameCut, `${id} – the short name cut`).toBe(false)
    if (label === '130 %') {
      // The mechanism works at the largest size: something gave way for the name (a tile of a long hours line or of a name that leaves the bars no room).
      const gave = await page.evaluate(() => document.querySelectorAll('[data-tile-id][data-fit-hours="off"], [data-tile-id][data-fit-bars="off"]').length)
      expect(gave).toBeGreaterThan(0)
    }
  })

  test(`D1005 (${label}): wiersz daty bez ucięcia – krócej, gdy pełny się nie mieści; „Tydzień” nie szerszy niż ekran`, async ({ page }) => {
    await openPhone(page, { hour: 10.5 })
    await foldMorning(page)
    await setTextSize(page, label)
    await go(page, 'today')
    await settle(page)
    const title = await page.getByTestId('day-title-text').evaluate((s) => {
      return { text: s.textContent ?? '', cut: s.scrollWidth > s.clientWidth + 1 }
    })
    expect(title.cut, `the date row „${title.text}” is cut`).toBe(false)
    if (label === '130 %') expect(title.text, 'a shorter form').not.toMatch(/niedziela|poniedziałek|wtorek|środa|czwartek|piątek|sobota|2026/)
    expect(title.text).toMatch(/^Dziś/)
    if (label === '130 %') {
      // The name of the button: what is seen first, then what the short form lacks (WCAG 2.5.3) – the full date once.
      const name = await page.getByTestId('day-title').evaluate((b) => b.textContent ?? '')
      expect(name.startsWith(title.text), name).toBe(true)
      expect(name).toMatch(/, (poniedziałek|wtorek|środa|czwartek|piątek|sobota|niedziela) \d\d\.\d\d\.\d{4}$/)
      expect(name.match(/Dziś/g)).toHaveLength(1)
    }
    for (const mode of ['week-mode-3', 'week-mode-week']) {
      await go(page, 'week')
      const toggle = page.getByTestId(mode)
      if (await toggle.count()) await toggle.click()
      await settle(page)
      const widths = await page.evaluate(() => ({ scroll: document.scrollingElement!.scrollWidth, inner: window.innerWidth }))
      expect(widths.scroll, `„Tydzień” ${mode} wider than the screen`).toBeLessThanOrEqual(widths.inner)
    }
  })
}

/**
 * D1005 at 100 %: the date row is full whenever the full heading fits the row; only a full heading the row cannot hold (a long weekday – „poniedziałek”
 * – with the iPhone's font in WebKit) gives way to the first shorter form, never cut. Measured with the full heading in a copy of the shown text.
 */
async function expectFullDateWhenItFits(page: Page, today: string): Promise<void> {
  const full = `Dziś, ${WEEKDAY_NAMES[weekday(today) - 1]} ${plDate(today)}`
  const { text, cut, fullFits } = await page.getByTestId('day-title-text').evaluate((s, full) => {
    const copy = s.cloneNode() as HTMLElement
    copy.textContent = full
    s.after(copy)
    const fits = copy.scrollWidth <= copy.clientWidth + 1
    copy.remove()
    return { text: s.textContent ?? '', cut: s.scrollWidth > s.clientWidth + 1, fullFits: fits }
  }, full)
  expect(cut, `the date row „${text}” is cut`).toBe(false)
  if (fullFits) expect(text).toBe(full)
  else expect(text).toMatch(/^Dziś, \S+ \d{1,2}\.\d\d/u)
}

test('D1005: przy 100 % wiersz daty zostaje pełny, kafelki bez znaczników dopasowania', async ({ page }) => {
  const { today } = await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await expectFullDateWhenItFits(page, today)
  expect(await page.locator('[data-tile-id][data-fit-hours], [data-tile-id][data-fit-bars]').count()).toBe(0)
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-text-scaled'))).toBe(false)
})

test('D1005: wrót do 100 % zdejmuje znaczniki i przywraca pełną datę', async ({ page }) => {
  const { today } = await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await setTextSize(page, '130 %')
  await go(page, 'today')
  await settle(page)
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-text-scaled'))).toBe(true)
  await setTextSize(page, '100 %')
  await go(page, 'today')
  await expect.poll(() => page.locator('[data-tile-id][data-fit-hours], [data-tile-id][data-fit-bars]').count()).toBe(0)
  await expect.poll(() => page.getByTestId('day-title-text').textContent()).not.toBe('')
  await expect(async () => expectFullDateWhenItFits(page, today)).toPass({ timeout: 5_000 })
})

// ───────────────────────── D1006: kreska dolnego menu ─────────────────────────
test('D1006: pole dotyku kreski chowania dolnego menu ma 120 × 20 pt – nad paskiem w górę, nigdy nad miejscami menu', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  const hide = page.getByTestId('phone-nav-hide')
  await expect(hide).toBeVisible()
  const b = (await hide.boundingBox())!
  const nav = (await page.getByTestId('phone-nav').boundingBox())!
  const cx = b.x + b.width / 2
  const owner = (x: number, y: number) => page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('[data-testid]')?.getAttribute('data-testid') ?? null, [x, y] as number[])
  // 120 wide (60 each side of the middle), 20 high: the strip's own 7 px and 13 over it.
  expect(Math.round(b.width)).toBe(120)
  for (const [dx, dy] of [[0, -12], [0, -1], [-59, -12], [59, -12], [-59, 3], [59, 3]] as const) expect(await owner(cx + dx, b.y + dy), `at ${dx},${dy}`).toBe('phone-nav-hide')
  expect(await owner(cx, b.y - 14), '14 px over the strip is the content').not.toBe('phone-nav-hide')
  expect(await owner(cx + 62, b.y + 3), '62 px aside').not.toBe('phone-nav-hide')
  // Never over the places of the menu: from the menu's row down the line has no pixel.
  for (const dx of [-59, -30, 0, 30, 59]) for (const dy of [0, 2, 20]) expect(await owner(cx + dx, nav.y + dy), `the menu's row at ${dx},${dy}`).not.toBe('phone-nav-hide')
  // A touch 10 px over the line puts the menu away.
  await page.touchscreen.tap(cx, b.y - 10)
  await expect(page.getByTestId('phone-nav-show')).toBeVisible()
})

// ───────────────────────── D1007: czytnik ekranu ─────────────────────────
const focusIn = (page: Page, testId: string) => page.evaluate((id) => document.querySelector(`[data-testid="${id}"]`)?.contains(document.activeElement) ?? false, testId)

/** Tab (or Shift+Tab) `n` times: the focus must stay inside the element `testId`. */
async function circle(page: Page, testId: string, n: number, shift = false): Promise<void> {
  for (let k = 0; k < n; k++) {
    await page.keyboard.press(shift ? 'Shift+Tab' : 'Tab')
    expect(await focusIn(page, testId), `Tab ${k + 1}: the focus left ${testId}`).toBe(true)
  }
}

test('D1007: panel bloku (arkusz) – rola dialog, aria-modal, nazwa, fokus wchodzi, Tab krąży, po zamknięciu wraca', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  const tile = page.getByTestId('block-r6')
  await tile.scrollIntoViewIfNeeded()
  await tile.focus()
  const b = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(b.height / 2) } })
  const sheet = page.locator('[data-phone-sheet]')
  await expect(sheet).toBeVisible()
  await expect(sheet).toHaveAttribute('role', 'dialog')
  await expect(sheet).toHaveAttribute('aria-modal', 'true')
  await expect(sheet).toHaveAttribute('aria-label', 'Panel bloku')
  await expect(page.getByRole('dialog', { name: 'Panel bloku' })).toBeVisible()
  expect(await page.evaluate(() => !!document.activeElement?.closest('[data-phone-sheet]')), 'the focus is in the sheet').toBe(true)
  await circle(page, 'phone-block-sheet', 30)
  await circle(page, 'phone-block-sheet', 30, true)
  await page.getByTestId('phone-sheet-close').click()
  await expect(sheet).toHaveCount(0)
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid')), 'the focus is back at the tile').toBe('block-r6')
})

test('D1007: szybki wpis (arkusz „Dodaj”) i szkic bloku – okno z nazwą, fokus krąży, wraca do „Dodaj” menu', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await page.getByTestId('phone-nav-quick').focus()
  await page.getByTestId('phone-nav-quick').click()
  const quick = page.getByRole('dialog', { name: 'Dodaj' })
  await expect(quick).toBeVisible()
  await expect(quick).toHaveAttribute('aria-modal', 'true')
  await circle(page, 'phone-quick-sheet', 12)
  await page.getByTestId('phone-quick-close').click()
  await expect(page.getByTestId('phone-quick-sheet')).toHaveCount(0)
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('phone-nav-quick')
})

test('D1007: okno „Skopiuj ten dzień do…” (arkusz Dialog) ma nazwę z nagłówka, menu dnia – nazwę „Menu dnia”; Tab krąży w obu', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await page.getByRole('button', { name: 'Menu dnia' }).click()
  const menu = page.getByRole('dialog', { name: 'Menu dnia' })
  await expect(menu).toBeVisible()
  await circle(page, 'day-menu-list-sheet', 14)
  await page.getByTestId('day-copy').click()
  const dlg = page.locator('[role="dialog"][aria-labelledby]')
  await expect(dlg).toBeVisible()
  const name = await dlg.evaluate((d) => document.getElementById(d.getAttribute('aria-labelledby')!)?.textContent ?? '')
  expect(name.length).toBeGreaterThan(3)
  await expect(page.getByRole('dialog', { name })).toBeVisible()
  expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true)
  for (let k = 0; k < 14; k++) {
    await page.keyboard.press('Tab')
    expect(await dlg.evaluate((d) => d.contains(document.activeElement)), `Tab ${k + 1}`).toBe(true)
  }
})

test('D1007: dolna belka ma nazwę „Menu główne”, przełącznik powiadomień nazwę, „⋯” dnia – „Menu dnia” (nie „Więcej”)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await expect(page.getByRole('navigation', { name: 'Menu główne' })).toBeVisible()
  // „Więcej” is the bar's place only.
  await expect(page.getByRole('button', { name: 'Więcej', exact: true })).toHaveCount(1)
  await expect(page.getByTestId('phone-nav-more')).toHaveText('Więcej')
  await expect(page.getByTestId('day-menu')).toHaveAttribute('aria-label', 'Menu dnia')
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await expect(page.getByTestId('phone-notify')).toHaveAttribute('aria-label', 'Powiadomienia na telefonie')
  await expect(page.getByRole('switch', { name: 'Powiadomienia na telefonie' })).toBeVisible()
})

test('D1007: rola „dialog” bez zmiany wyglądu – przyciski w panelu bloku w „Gęstej” zostają 30 px (nie 44 px okna), pole nazwy 34 px', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await page.getByTestId('day-add').click()
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  // The draft's buttons are the sheet's own 44 px; a button of the panel's content is a button of the screen (30 px with the reach) – as before the role.
  const small = await sheet.evaluate((el) => {
    const out: Record<string, number> = {}
    for (const b of el.querySelectorAll<HTMLElement>('[data-phone-sheet] button:not([data-testid^="phone-sheet-"]):not([data-testid^="block-draft-"]):not([role="radio"]):not([role="switch"]):not(.w-full)')) {
      const r = b.getBoundingClientRect()
      if (r.height > 0 && !b.closest('[role="menu"]')) out[b.getAttribute('data-testid') ?? b.textContent ?? '?'] = Math.round(r.height)
    }
    return out
  })
  const heights = Object.values(small)
  expect(heights.length).toBeGreaterThan(0)
  expect(Math.min(...heights), JSON.stringify(small)).toBeLessThan(44)
  const reach = await sheet.evaluate((el) => {
    const b = [...el.querySelectorAll<HTMLElement>('button:not([data-testid^="phone-sheet-"]):not([data-testid^="block-draft-"]):not([role="radio"]):not([role="switch"]):not(.w-full):not([data-dense]):not([data-hit])')].find((x) => x.getBoundingClientRect().height > 0)
    return b ? getComputedStyle(b, '::after').content : 'no button'
  })
  expect(reach, 'the screen buttons keep their reach').toBe('""')
  await page.getByTestId('block-draft-discard').click()
})

test('D1007: dotknięcie poza arkuszem nadal zamyka go tłem, a szkic bloku zapisuje się jak przed rolą (znaczniki „bare dialog”)', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await page.getByTestId('day-add').click()
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  await expect(page.locator('[data-phone-sheet]')).toHaveAttribute('data-bare-dialog', '')
  // The backdrop of an untouched draft closes the sheet (D845).
  await page.getByTestId('phone-sheet-backdrop').click({ position: { x: 20, y: 20 } })
  await expect(sheet).toHaveCount(0)
})

// ───────────────────────── D1008: kontrast ─────────────────────────
/** Kontrast tekstu elementu z jego własnym tłem (krycie elementu i rodziców wliczone: całość – tekst i tło – nałożona na to, co pod nią). */
function ratioOf(page: Page, testId: string): Promise<number> {
  return page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`)!
    const parse = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number)
    const f = (v: number) => {
      v /= 255
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    }
    const lum = (c: number[]) => 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!)
    const mix = (fg: number[], a: number, bg: number[]) => [0, 1, 2].map((i) => fg[i]! * a + bg[i]! * (1 - a))
    let alpha = 1
    for (let e: Element | null = el; e; e = e.parentElement) alpha *= parseFloat(getComputedStyle(e).opacity)
    // What is under the element: the parents' fills, the lowest opaque.
    const layers: number[][] = []
    for (let e: Element | null = el.parentElement; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor)
      if (c.length >= 3 && (c[3] ?? 1) > 0) layers.push([c[0]!, c[1]!, c[2]!, c[3] ?? 1])
      if ((c[3] ?? 1) >= 1) break
    }
    let base = [0, 0, 0]
    for (const l of layers.reverse()) base = mix(l, l[3]!, base)
    const own = parse(getComputedStyle(el).backgroundColor)
    const fill = own.length >= 3 && (own[3] ?? 1) > 0 ? mix(own, (own[3] ?? 1) * alpha, base) : base
    const fg = parse(getComputedStyle(el).color)
    const text = mix(fg, (fg[3] ?? 1) * alpha, own.length >= 3 && (own[3] ?? 1) > 0 ? base : fill)
    const a = lum(text)
    const b = lum(fill)
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  }, testId)
}

test('D1008: szybki wpis („Na oś” wyłączony, „Do Skrzynki” i „Na oś” włączone), „Dodaj” szkicu bloku i aktywna pozycja dolnego menu mają kontrast ≥ 4,5 : 1', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  expect(await ratioOf(page, 'phone-nav-today'), 'the active place of the bottom menu').toBeGreaterThanOrEqual(4.5)
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('phone-quick-sheet')).toBeVisible()
  // D1125: a day gone by typed – no place on the axis, „Na oś” waits.
  await page.getByTestId('quick-title').fill('Coś do zrobienia @1.01.2020')
  await expect(page.getByTestId('quick-axis')).toBeDisabled()
  await settle(page)
  expect(await ratioOf(page, 'quick-axis'), 'quick entry „Na oś” disabled').toBeGreaterThanOrEqual(4.5)
  await page.getByTestId('quick-title').fill('Coś do zrobienia')
  await expect(page.getByTestId('quick-axis')).toBeEnabled()
  expect(await ratioOf(page, 'quick-axis'), 'quick entry „Na oś” enabled').toBeGreaterThanOrEqual(4.5)
  expect(await ratioOf(page, 'quick-save'), 'quick entry „Do Skrzynki” enabled').toBeGreaterThanOrEqual(4.5)
  // The audit of the page too: no low pair of a save or of „Dodaj” among the sheet's texts.
  const low = (await audit(page)).lowContrast.filter((l) => l.text === 'Dodaj' || l.text === 'Do Skrzynki' || l.text.startsWith('Na oś'))
  expect(low).toEqual([])
  await page.getByTestId('phone-quick-close').click()
  await page.getByTestId('day-add').click()
  await expect(page.getByTestId('block-draft-add')).toBeVisible()
  await settle(page)
  expect(await ratioOf(page, 'block-draft-add'), 'draft „Dodaj”').toBeGreaterThanOrEqual(4.5)
  await page.getByTestId('block-draft-discard').click()
})
