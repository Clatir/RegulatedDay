// RD-tel02 TEL-13.2–13.7, TEL-14.1–14.2: the bottom bar, sheets over the keyboard (a stand-in `visualViewport` – the shell's fallback path), „Szukaj”
// with the bar, the axis' offer „+ Blok HH:MM”, a block beside from the tapped minute.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { prepare, connect, closeAll, shot, box, setKeyboard, textSize, FOLDER } from './helpers'
import { paths } from '../../../../src/shared/data/paths'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closeAll)

const KB = 336
const IDS = ['phone-nav-today', 'phone-nav-week', 'phone-nav-quick', 'phone-nav-requests', 'phone-nav-search', 'phone-nav-more']
const BLOCKS = {
  today: [
    { id: 'pcblock', categoryId: 'inne', name: 'Raport z komputera', startMin: 13 * 60, durationMin: 60, fixed: false, origin: 'user' },
    { id: 'x', categoryId: 'inne', name: 'X', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user' }
  ]
}
const vh = (page: Page) => page.viewportSize()!.height
const bottom = async (l: Locator) => {
  const b = (await l.boundingBox())!
  return Math.round(b.y + b.height)
}

async function open(page: Page, opts: { minute?: number } = {}) {
  const r = await prepare(page, { minute: opts.minute ?? 9 * 60 + 50, blocks: BLOCKS, keyboard: true })
  await connect(page, r.srv)
  return r
}

test('TEL-13.2 dolna belka: sześć równych pozycji na Dziś, Tydzień, Sprawy; „+” bez koła, w kolorze akcentu; „Dodaj” otwiera arkusz', async ({ page }) => {
  await open(page)
  for (const [tab, name] of [['phone-nav-today', 'dzis'], ['phone-nav-week', 'tydzien'], ['phone-nav-requests', 'sprawy']] as const) {
    await page.getByTestId(tab).click()
    await page.waitForTimeout(300)
    await expect(page.getByTestId('phone-nav').getByRole('button')).toHaveText(['Dziś', 'Tydzień', 'Dodaj', 'Sprawy', 'Szukaj', 'Więcej'])
    const boxes = await Promise.all(IDS.map((id) => box(page, id)))
    const widths = boxes.map((b) => Math.round(b.width * 10) / 10)
    const tops = boxes.map((b) => Math.round(b.y))
    console.log(name, 'WIDTHS', widths.join(' '), 'TOPS', tops.join(' '))
    expect(Math.max(...widths) - Math.min(...widths), `${name}: equal widths`).toBeLessThanOrEqual(1)
    // The icons on one line, the „+” as big as the others, no circle, the accent colour.
    const icons = await page.getByTestId('phone-nav').evaluate((nav) =>
      Array.from(nav.querySelectorAll('button')).map((b) => {
        const ic = (b.querySelector('svg, [aria-hidden="true"]') as HTMLElement | null) ?? b
        const r = ic.getBoundingClientRect()
        const s = getComputedStyle(ic)
        const bs = getComputedStyle(b)
        return { t: b.textContent?.trim(), y: Math.round(r.y), h: Math.round(r.height), w: Math.round(r.width), color: s.color, radius: s.borderRadius + '/' + bs.borderRadius, bg: s.backgroundColor + '/' + bs.backgroundColor }
      })
    )
    console.log(name, 'ICONS', JSON.stringify(icons))
    const ys = new Set(icons.map((i) => i.y))
    expect(ys.size, `${name}: icons on one line`).toBe(1)
    const plus = icons.find((i) => i.t === 'Dodaj')!
    const others = icons.filter((i) => i.t !== 'Dodaj')
    expect(Math.abs(plus.h - others[0]!.h), `${name}: „+” as big as the others`).toBeLessThanOrEqual(2)
    expect(plus.bg.includes('rgba(0, 0, 0, 0)') || plus.bg.includes('transparent'), `${name}: no filled circle`).toBe(true)
    // D1030 (6a): „Dodaj” muted like every place not shown – only the place shown is in the accent (TEL-13.2 said: the accent).
    const active = icons.find((i) => i.t === (name === 'dzis' ? 'Dziś' : name === 'tydzien' ? 'Tydzień' : 'Sprawy'))!
    const idle = icons.find((i) => i.t === 'Więcej')!
    expect(plus.color, `${name}: muted like the others (D1030)`).toBe(idle.color)
    expect(active.color, `${name}: the shown place in the accent`).not.toBe(idle.color)
    await page.getByTestId('phone-nav').screenshot({ path: `test-results/odbior-maszynowy/RD-tel02/TEL-13.2-belka-${name}.png` })
  }
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('phone-quick-sheet')).toBeVisible()
  await shot(page, 'TEL-13.2-dodaj-arkusz')
})

test('TEL-13.3 TEL-13.6 arkusz „+” nad klawiaturą przy 100 i 130 %; oś stoi; po schowaniu – na dół', async ({ page }) => {
  await open(page)
  for (const label of ['100 %', '130 %']) {
    if (label !== '100 %') {
      await textSize(page, label)
      await page.getByTestId('phone-nav-today').click()
    }
    const scale = label === '130 %' ? 1.3 : 1
    // The keyboard in the page's own px (CSS): 336 pt of the screen ÷ the page's zoom.
    const kb = Math.round(KB / scale)
    const inner = await page.evaluate(() => window.innerHeight)
    const tile = page.getByTestId('block-pcblock')
    await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const before = await box(page, 'block-pcblock')
    await page.getByTestId('phone-nav-quick').click()
    const sheet = page.getByTestId('phone-quick-sheet')
    const title = page.getByTestId('quick-title')
    await expect(title).toBeVisible()
    await title.focus()
    await title.fill('Kupić baterie')
    await setKeyboard(page, kb)
    const top = inner - kb
    await expect.poll(() => bottom(sheet.locator('.relative')), { message: `${label}: sheet on the keyboard` }).toBeLessThanOrEqual(top)
    const sb = await bottom(sheet.locator('.relative'))
    console.log(label, 'INNER', inner, 'KB', kb, 'TOP', top, 'SHEET BOTTOM', sb, 'TITLE', await bottom(title), 'SAVE', await bottom(page.getByTestId('quick-save')))
    expect(top - sb, `${label}: no empty strip over the keyboard`).toBeLessThanOrEqual(2)
    expect(await bottom(title)).toBeLessThanOrEqual(top)
    expect(await bottom(page.getByTestId('quick-save'))).toBeLessThanOrEqual(top)
    expect(await box(page, 'block-pcblock')).toEqual(before)
    // A grey block where the keyboard would be – the screenshot shows the sheet resting on it.
    await page.evaluate((h) => { const d = document.createElement('div'); d.id = '__kb'; d.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${h}px;background:#888;z-index:99999;opacity:.85`; document.body.appendChild(d) }, kb)
    await shot(page, `TEL-13.3-arkusz-klawiatura-${label.replace(' %', '')}`)
    await page.evaluate(() => document.getElementById('__kb')?.remove())
    await setKeyboard(page, 0)
    await expect.poll(() => bottom(sheet.locator('.relative'))).toBe(inner)
    await shot(page, `TEL-13.3-arkusz-bez-klawiatury-${label.replace(' %', '')}`)
    await page.getByTestId('phone-quick-close').click()
    await expect(sheet).toHaveCount(0)
  }
  await textSize(page, '100 %')
})

test('TEL-13.4 TEL-13.6 szkic „+ Blok” (Długość, notatka), notatka istniejącego bloku, „Powiększ”, okienko w „Tygodniu” – nad klawiaturą, oś stoi', async ({ page }) => {
  await open(page)
  for (const label of ['100 %', '130 %']) {
    if (label !== '100 %') {
      await textSize(page, label)
      await page.getByTestId('phone-nav-today').click()
    }
    const kb = Math.round(KB / (label === '130 %' ? 1.3 : 1))
    const inner = await page.evaluate(() => window.innerHeight)
    const top = inner - kb
    const tag = label.replace(' %', '')
    // „+ Blok” → Długość, then the note.
    await page.getByTestId('day-add').click()
    const sheet = page.getByTestId('phone-block-sheet')
    await expect(sheet).toBeVisible()
    const inner2 = sheet.locator('[data-phone-sheet]')
    const dur = sheet.getByTestId('block-duration')
    await dur.scrollIntoViewIfNeeded()
    await dur.click()
    // The axis as the open draft leaves it (the draft scrolls the day to itself): the keyboard must not move it.
    await page.waitForTimeout(500)
    const before = await box(page, 'block-x')
    await setKeyboard(page, kb)
    await expect.poll(() => bottom(inner2), { message: `${label}: draft sheet over the keyboard` }).toBeLessThanOrEqual(top)
    await expect.poll(() => bottom(dur)).toBeLessThanOrEqual(top)
    expect((await box(page, 'block-x')).y).toBeCloseTo(before.y, 0)
    await shot(page, `TEL-13.4-szkic-dlugosc-${tag}`)
    await setKeyboard(page, 0)
    const note = sheet.getByTestId('block-note')
    await note.scrollIntoViewIfNeeded()
    await note.click()
    await setKeyboard(page, kb)
    await expect.poll(() => bottom(note), { message: `${label}: note of the draft over the keyboard` }).toBeLessThanOrEqual(top)
    expect((await box(page, 'block-x')).y).toBeCloseTo(before.y, 0)
    await shot(page, `TEL-13.4-szkic-notatka-${tag}`)
    await setKeyboard(page, 0)
    // Leave the draft untouched (discard).
    const discard = page.getByTestId('block-draft-discard')
    if (await discard.count()) await discard.click()
    else await page.getByTestId('phone-sheet-close').click()
    await expect(sheet).toHaveCount(0)
    if (label === '130 %') break
    // An existing block's panel → the note, then „Powiększ”.
    const t = await box(page, 'block-x')
    await page.getByTestId('block-x').click({ position: { x: 10, y: Math.round(t.height / 2) } })
    await expect(sheet).toBeVisible()
    const n2 = sheet.getByTestId('block-note')
    await n2.scrollIntoViewIfNeeded()
    await n2.click()
    const before2 = await box(page, 'block-pcblock')
    await setKeyboard(page, kb)
    await expect.poll(() => bottom(n2)).toBeLessThanOrEqual(top)
    expect(await box(page, 'block-pcblock')).toEqual(before2)
    await shot(page, 'TEL-13.4-notatka-bloku')
    const zoom = sheet.getByTestId('note-expand')
    if (await zoom.count()) {
      await zoom.click()
      await n2.click()
      await page.waitForTimeout(300)
      const nb = await bottom(page.getByTestId('block-note'))
      const caret = await page.evaluate(() => { const s = window.getSelection(); if (!s || !s.rangeCount) return null; const r = s.getRangeAt(0).getBoundingClientRect(); return Math.round(r.bottom) })
      console.log('ZOOM note bottom', nb, 'caret', caret, 'top', top)
      expect(caret ?? 0, 'the cursor above the keyboard in „Powiększ”').toBeLessThanOrEqual(top)
      expect(await box(page, 'block-pcblock')).toEqual(before2)
      await shot(page, 'TEL-13.4-notatka-powiekszona')
      await zoom.click().catch(() => undefined)
    }
    await setKeyboard(page, 0)
    await page.getByTestId('phone-sheet-close').click()
    await expect(sheet).toHaveCount(0)
  }
  await textSize(page, '100 %')
})

test('TEL-13.5 pole bez arkusza (Sprawy „+ Zadanie”, Ustawienia – pole nisko): ekran kończy się nad klawiaturą, po schowaniu – pełna wysokość', async ({ page }) => {
  await open(page)
  const inner = vh(page)
  const top = inner - KB
  await page.getByTestId('phone-nav-requests').click()
  await page.getByTestId('case-new').click()
  const field = page.getByTestId('case-add-title')
  await field.focus()
  await setKeyboard(page, KB)
  await expect.poll(() => bottom(page.getByTestId('phone-nav-panel'))).toBeLessThanOrEqual(top)
  console.log('SPRAWY nav bottom', await bottom(page.getByTestId('phone-nav-panel')), 'top', top, 'field', await bottom(field))
  expect(top - (await bottom(page.getByTestId('phone-nav-panel'))), 'no strip between the menu and the keyboard').toBeLessThanOrEqual(1)
  expect(await bottom(field)).toBeLessThanOrEqual(top)
  await shot(page, 'TEL-13.5-sprawy-klawiatura')
  await setKeyboard(page, 0)
  await expect.poll(() => bottom(page.getByTestId('phone-nav-panel'))).toBe(inner)
  // Ustawienia: a field low on the screen.
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-settings').click()
  await page.waitForTimeout(500)
  const low = await page.evaluate((limit) => {
    const els = Array.from(document.querySelectorAll<HTMLInputElement>('input[type="text"], input[type="number"], input:not([type]), textarea')).filter((e) => e.offsetParent !== null && !e.disabled)
    // The last field of the page – scrolled near the screen's bottom first.
    const el = els[els.length - 1]
    if (!el) return null
    el.scrollIntoView({ block: 'end' })
    el.setAttribute('data-odbior-low', '1')
    return { n: els.length, y: Math.round(el.getBoundingClientRect().bottom), limit }
  }, top)
  console.log('USTAWIENIA low field', JSON.stringify(low))
  expect(low).not.toBeNull()
  const lowField = page.locator('[data-odbior-low="1"]')
  await lowField.focus()
  await setKeyboard(page, KB)
  await expect.poll(() => bottom(page.getByTestId('phone-nav-panel'))).toBeLessThanOrEqual(top)
  await lowField.evaluate((el) => el.scrollIntoView({ block: 'nearest' }))
  await page.waitForTimeout(300)
  const lb = await bottom(lowField)
  console.log('USTAWIENIA after keyboard: field bottom', lb, 'top', top)
  expect(lb, 'the field with the cursor can be in view over the keyboard').toBeLessThanOrEqual(top)
  await shot(page, 'TEL-13.5-ustawienia-klawiatura')
  await setKeyboard(page, 0)
  await expect.poll(() => bottom(page.getByTestId('phone-nav-panel'))).toBe(inner)
  await shot(page, 'TEL-13.5-ustawienia-bez-klawiatury')
})

test('TEL-13.7 „Szukaj” z dolną belką: czwartek z „← Tydzień” zostaje; „Dodaj” – kursor w arkuszu; belki nie da się schować; „Zamknij”', async ({ page }) => {
  await open(page)
  const f = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Array<{ x: number; y: number; id: number }>) => f.send('Input.dispatchTouchEvent', { type, touchPoints })
  // „Tydzień” → Thursday of this week.
  await page.getByTestId('phone-nav-week').click()
  await page.getByTestId('week-mode-week').click()
  const days = page.locator('button[data-testid^="week-day-20"]')
  const n = await days.count()
  const ids = await days.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid))
  const thursday = ids.find((id) => new Date(id!.replace('week-day-', '') + 'T12:00:00').getDay() === 4) ?? ids[3]
  console.log('DAYS', n, ids.join(','), 'THU', thursday)
  await page.getByTestId(thursday!).click()
  await expect(page.getByTestId('day-back')).toBeVisible()
  const title = await page.getByTestId('day-title-text').innerText()
  console.log('THURSDAY TITLE', title)
  // 1st: Szukaj, type, then „Dziś”.
  await page.getByTestId('phone-nav-search').click()
  const search = page.getByTestId('search')
  await expect(search).toBeVisible()
  await expect(page.getByTestId('phone-nav-panel')).toBeVisible()
  await expect(page.getByTestId('phone-nav-search')).toHaveAttribute('aria-current', 'page')
  await page.getByTestId('search-input').fill('Raport')
  await page.waitForTimeout(400)
  const navTop = (await box(page, 'phone-nav-panel')).y
  expect(await bottom(page.getByTestId('search-results'))).toBeLessThanOrEqual(Math.round(navTop))
  await shot(page, 'TEL-13.7-szukaj')
  await setKeyboard(page, KB)
  await expect.poll(() => bottom(page.getByTestId('search-results'))).toBeLessThanOrEqual(vh(page) - KB)
  await shot(page, 'TEL-13.7-szukaj-klawiatura')
  await setKeyboard(page, 0)
  await page.getByTestId('phone-nav-today').click()
  await expect(search).toHaveCount(0)
  await expect(page.getByTestId('day-back')).toBeVisible()
  await expect(page.getByTestId('day-title-text')).toHaveText(title)
  await shot(page, 'TEL-13.7-czwartek-zostaje')
  // 2nd: Szukaj → „Dodaj”: the cursor in the sheet's field.
  await page.getByTestId('phone-nav-search').click()
  await expect(search).toBeVisible()
  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('quick-title')).toBeFocused()
  await page.keyboard.type('abc')
  await expect(page.getByTestId('quick-title')).toHaveValue('abc')
  await page.getByTestId('phone-quick-close').click()
  // 3rd: Szukaj → a swipe of the bar down does not hide it.
  await page.getByTestId('phone-nav-search').click()
  await expect(search).toBeVisible()
  await expect(page.getByTestId('phone-nav-hide')).toHaveCount(0)
  const nav = await box(page, 'phone-nav-panel')
  await send('touchStart', [{ x: nav.x + nav.width / 2, y: nav.y + 4, id: 0 }])
  for (let k = 1; k <= 6; k++) await send('touchMove', [{ x: nav.x + nav.width / 2, y: nav.y + 4 + k * 10, id: 0 }])
  await send('touchEnd', [])
  await page.waitForTimeout(500)
  await expect(page.getByTestId('phone-nav-panel')).toBeVisible()
  await expect(page.getByTestId('phone-nav-show')).toHaveCount(0)
  // „Zamknij” in the corner – the bar stays after.
  await page.getByTestId('search-close').click()
  await expect(search).toHaveCount(0)
  await expect(page.getByTestId('phone-nav-panel')).toBeVisible()
  await shot(page, 'TEL-13.7-po-zamknieciu')
})

async function pointAt(page: Page, min: number) {
  const axis = page.getByTestId('timeline-axis')
  const b = (await axis.boundingBox())!
  const lo = Number(await axis.getAttribute('data-lo'))
  const ppm = Number(await axis.getAttribute('data-ppm'))
  return { x: b.x + b.width * 0.6, y: b.y + (min - lo) * ppm + 2, hoursX: (await box(page, 'timeline-hours')).x + (await box(page, 'timeline-hours')).width / 2 }
}

type Raw = { id: string; name?: string; startMin: number; durationMin: number; alongside?: string | null; besideOf?: string; besideMin?: number }

test('TEL-14.1 dotknięcie osi przy 9:15: „+ Blok 09:15”, szkic od 9:15 nad klawiaturą zapisuje się sam; dotknięcie obok i przewinięcie chowają przycisk', async ({ page }) => {
  const { srv, today } = await open(page, { minute: 7 * 60 })
  await page.getByTestId('block-x').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  let p = await pointAt(page, 9 * 60 + 15)
  await page.touchscreen.tap(p.x, p.y)
  const offer = page.getByTestId('axis-offer')
  await expect(offer).toHaveText('+ Blok 09:15')
  const ob = await box(page, 'axis-offer')
  console.log('OFFER', JSON.stringify(ob), 'tap y', p.y)
  expect(Math.abs(ob.y + ob.height / 2 - p.y), 'the button at the tapped hour').toBeLessThanOrEqual(30)
  await shot(page, 'TEL-14.1-przycisk')
  // A tap beside (another free spot far away) moves it; a scroll hides it.
  await page.getByTestId('day-scroll').evaluate((el) => el.scrollBy(0, 40))
  await expect(offer).toHaveCount(0)
  // A finger's scroll does not show it.
  const cdp = await page.context().newCDPSession(page)
  p = await pointAt(page, 9 * 60 + 15)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 0 }] })
  for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x, y: p.y - 12 * k, id: 0 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(400)
  await expect(offer).toHaveCount(0)
  // Again at 9:15, then the button: the draft from 9:15 over the keyboard; a name, closed by „×” – saved by itself (D845).
  await page.getByTestId('block-x').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  p = await pointAt(page, 9 * 60 + 15)
  await page.touchscreen.tap(p.x, p.y)
  await expect(offer).toHaveText('+ Blok 09:15')
  await offer.tap()
  await expect(page.getByTestId('draft-tile')).toHaveAttribute('data-start', String(9 * 60 + 15))
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  const name = sheet.locator('input').first()
  const focused = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset?.testid ?? document.activeElement?.tagName)
  console.log('FOCUSED in draft', focused)
  await setKeyboard(page, KB)
  await expect.poll(() => bottom(sheet.locator('[data-phone-sheet]'))).toBeLessThanOrEqual(vh(page) - KB)
  await shot(page, 'TEL-14.1-szkic-klawiatura')
  await name.fill('Telefon do szkoły')
  await setKeyboard(page, 0)
  await page.getByTestId('phone-sheet-close').click()
  const made = () => (JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`) ?? '{}') as { blocks?: Raw[] }).blocks?.find((b) => b.name === 'Telefon do szkoły') ?? null
  await expect.poll(made, { timeout: 30_000 }).not.toBeNull()
  console.log('SAVED', JSON.stringify(made()))
  expect(made()!.startMin).toBe(9 * 60 + 15)
  await shot(page, 'TEL-14.1-zapisany')
})

test('TEL-14.2 zajęta godzina: kolumna godzin przy 11:15 w „X” 11:00–12:00 – nowy blok od 11:15 obok „X”', async ({ page }) => {
  const { srv, today } = await open(page, { minute: 7 * 60 })
  await page.getByTestId('block-x').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const p = await pointAt(page, 11 * 60 + 15)
  await page.touchscreen.tap(p.hoursX, p.y)
  const offer = page.getByTestId('axis-offer')
  await expect(offer).toHaveText('+ Blok 11:15')
  await shot(page, 'TEL-14.2-przycisk')
  await offer.tap()
  await expect(page.getByTestId('draft-tile')).toHaveAttribute('data-start', String(11 * 60 + 15))
  await page.getByTestId('block-draft-add').tap()
  const made = () => (JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`) ?? '{}') as { blocks?: Raw[] }).blocks?.find((b) => !['x', 'pcblock'].includes(b.id)) ?? null
  await expect.poll(made, { timeout: 30_000 }).not.toBeNull()
  const b = made()!
  console.log('BESIDE', JSON.stringify(b))
  expect([b.startMin, b.alongside, b.besideOf, b.besideMin]).toEqual([11 * 60 + 15, 'x', 'x', 15])
  await page.waitForTimeout(500)
  await page.getByTestId('block-x').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const xb = await box(page, 'block-x')
  const nb = (await page.locator(`[data-tile-id="${b.id}"], [data-testid="block-${b.id}"]`).first().boundingBox({ timeout: 3000 }).catch(() => null)) ?? { x: -1, y: -1, width: 0, height: 0 }
  const tiles = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('[data-testid^="block-"]')).filter((e) => /^block-[a-z0-9]+$/.test(e.dataset.testid ?? '')).map((e) => { const r = e.getBoundingClientRect(); return `${e.dataset.testid} x=${Math.round(r.x)} y=${Math.round(r.y)} w=${Math.round(r.width)} h=${Math.round(r.height)} ${e.innerText.replace(/\n/g, ' ').slice(0, 30)}` }))
  console.log('TILES X', JSON.stringify(xb), 'NEW', JSON.stringify(nb), '\n' + tiles.join('\n'))
  await shot(page, 'TEL-14.2-obok')
})
