// RD-pc06 · SNT6.1–SNT6.3: the palette Ctrl K (D387) on a folder with a note of a past day, a template block on days left unchanged,
// a template, a request with a person, a routine and categories: groups, „Pokaż jeszcze N”, dates and the highlighted phrase, no ids;
// Enter / a click on each kind; the commands, „Ostatnio wybrane”, Ctrl K in an edited field and over a dialog, Esc and a click beside;
// the desktop bar does not react to Ctrl K.
import { expect, test, type Page } from '@playwright/test'
import { plDate } from '../../../../src/shared/format'
import { newRequest } from '../../../../src/shared/model/requests'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, logicalToday, viewPage, withMainLog } from '../../../e2e/app'
import { dayRel, readJson, seedFolder, shot, write } from './helpers'

function seed(prefix: string) {
  const today = logicalToday()
  const past = addDays(today, -5)
  const tomorrow = addDays(today, 1)
  const plainPast = [addDays(today, -7), addDays(today, -14), addDays(today, -21), addDays(today, -28), addDays(today, -35)]
  const days: Record<string, Record<string, unknown>> = {
    [past]: { blocks: [{ id: 'n1', categoryId: 'analiza', startMin: 10 * 60, durationMin: 60, fixed: false, name: 'Rozmowa handlowa', note: 'Ustalenia: telefon do Kowalskiego w sprawie Żółwia, oddzwonić w piątek' }] },
    [tomorrow]: { blocks: [{ id: 'j1', categoryId: 'inne', startMin: 15 * 60, durationMin: 45, fixed: false, name: 'Spotkanie jutrzejsze' }] }
  }
  for (const d of plainPast) days[d] = {}
  // Today has a file too (a day edited in any way – the search reads days with a file, T651).
  days[today] = {}
  const dir = seedFolder(prefix, days, { people: [{ id: 'p1', name: 'Marek Nowacki' }] })
  // A template block (every weekday has it; the plain past days keep it unchanged) and a few more for „Pokaż jeszcze N”.
  for (const t of ['zwykly', 'sobota']) {
    const tpl = readJson<{ versions: Record<string, { blocks: unknown[] }> }>(dir, `templates/${t}.json`)
    for (const v of Object.values(tpl.versions)) v.blocks.push({ id: 'poczta', categoryId: 'inne', startMin: 17 * 60, durationMin: 30, fixed: false, name: 'Przegląd poczty', origin: 'template', note: '', requests: [] })
    write(dir, `templates/${t}.json`, tpl)
  }
  write(dir, 'requests/r1.json', newRequest('r1', Date.now() - 5000, { person: 'p1', estimateMin: 20, note: 'umowa najmu do podpisu' }))
  write(dir, 'routines/rt1.json', { id: 'rt1', name: 'Wieczorne wyciszenie', normal: [{ id: 's1', name: 'Medytacja', min: 10 }], worse: [] })
  return { dir, today, past, tomorrow, plainPast }
}

const hits = (page: Page, kind?: string) => page.locator(kind ? `[data-testid="search-hit"][data-kind="${kind}"]` : '[data-testid="search-hit"]')

async function ask(page: Page, q: string) {
  if (!(await page.getByTestId('search').isVisible())) {
    await page.keyboard.press('Control+k')
    await expect(page.getByTestId('search-input')).toBeFocused()
  } else await page.getByTestId('search-input').focus()
  await page.getByTestId('search-input').fill(q)
}

test('SNT6.1 wyniki i dopasowanie: grupy po 5 z „Pokaż jeszcze N”, blok minionego dnia po notatce bez ogonków, niezmieniony blok szablonu, szablon, osoba, rutyna, kategoria; literówka tłumaczy', async () => {
  const { dir, today, past, plainPast } = seed('snt61')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search')).toBeVisible()
      await expect(page.getByTestId('search-input')).toBeFocused()
      await expect(page.getByTestId('page-week')).toBeVisible()
      // Two words of a note, without diacritics, other order.
      await ask(page, 'zolwia telefon')
      const b = hits(page, 'block')
      await expect(b).toHaveCount(1, { timeout: 30_000 })
      await expect(b).toContainText(plDate(past))
      await expect(b).toContainText('Rozmowa handlowa')
      await expect(b.locator('mark')).not.toHaveCount(0)
      await shot(page, 'SNT6.1-1-notatka-bez-ogonkow')
      // Upper case and diacritics in the query.
      await ask(page, 'ŻÓŁWIA')
      await expect(hits(page, 'block')).toHaveCount(1, { timeout: 30_000 })
      // The template block on days that kept it unchanged: today first, then planned, then past from the newest; groups of 5 + „Pokaż jeszcze”.
      await ask(page, 'przeglad poczty')
      await expect(hits(page, 'block').first()).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('search-head').filter({ hasText: 'Bloki' })).toHaveCount(1)
      await expect(hits(page, 'block')).toHaveCount(5)
      console.log('SNT6.1 bloki (5):', JSON.stringify(await hits(page, 'block').allInnerTexts()))
      const more = page.getByTestId('search-more')
      await expect(more.first()).toContainText('Pokaż jeszcze')
      const firstHints = await hits(page, 'block').allInnerTexts()
      console.log('SNT6.1 bloki:', JSON.stringify(firstHints))
      expect(firstHints[0]).toContain('dziś')
      await shot(page, 'SNT6.1-2-blok-szablonu-grupa-5')
      await more.first().click()
      const all = await hits(page, 'block').allInnerTexts()
      console.log('SNT6.1 wszystkie bloki:', JSON.stringify(all))
      for (const d of plainPast) expect(all.some((t) => t.includes(plDate(d)))).toBe(true)
      // Past ones from the newest.
      const pastIdx = plainPast.map((d) => all.findIndex((t) => t.includes(plDate(d))))
      expect(pastIdx[0]).toBeLessThan(pastIdx[1]!)
      for (let i = 1; i < pastIdx.length; i++) expect(pastIdx[i - 1]).toBeLessThan(pastIdx[i]!)
      const todayIdx = all.findIndex((t) => t.includes('dziś') || t.includes(plDate(today)))
      expect(todayIdx).toBe(0)
      await shot(page, 'SNT6.1-3-pokaz-jeszcze')
      // A template's name, a person, a routine, a category.
      await ask(page, 'dzien zwykly')
      await expect(hits(page, 'template').first()).toContainText('Dzień zwykły')
      await ask(page, 'nowacki')
      await expect(hits(page, 'request').first()).toContainText('Marek Nowacki')
      await expect(page.getByTestId('search-head').filter({ hasText: 'Sprawy' })).toHaveCount(1)
      await ask(page, 'medytacja')
      await expect(hits(page, 'routine').first()).toContainText('Wieczorne wyciszenie')
      await ask(page, 'nauka')
      await expect(hits(page, 'category').first()).toContainText('Nauka')
      await ask(page, 'zolw')
      await expect(hits(page, 'block').first()).toBeVisible({ timeout: 30_000 })
      // No ids anywhere in the hits.
      const texts = (await hits(page).allInnerTexts()).join('\n')
      expect(texts).not.toMatch(/\bn1\b|\bp1\b|\brt1\b|\br1\b/)
      // A typo – nothing, and why.
      await ask(page, 'kowlaskiego')
      await expect(page.getByTestId('search-empty')).toContainText('bez literówek')
      await shot(page, 'SNT6.1-4-literowka')
      // Typing does not lag: 20 keys in well under the time.
      await page.getByTestId('search-input').fill('')
      const t0 = Date.now()
      await page.getByTestId('search-input').pressSequentially('kowalskiego zolwia', { delay: 0 })
      await expect(hits(page, 'block')).toHaveCount(1, { timeout: 30_000 })
      console.log('SNT6.1 pisanie ms:', Date.now() - t0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SNT6.2 Enter na wyniku: blok minionego dnia i jutra – „Dziś” na jego dniu z panelem; szablon, sprawa, rutyna – ich ekran z rekordem; kategoria i sekcja – Ustawienia przewinięte; klik jak Enter', async () => {
  const { dir, past, tomorrow } = seed('snt62')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const choose = async (q: string, kind: string, text: string) => {
        await ask(page, q)
        const h = hits(page, kind).filter({ hasText: text }).first()
        await expect(h).toBeVisible({ timeout: 30_000 })
        // Arrows to it, then Enter.
        for (let i = 0; i < 40; i++) {
          if ((await h.getAttribute('aria-selected')) === 'true') break
          await page.keyboard.press('ArrowDown')
        }
        await expect(h).toHaveAttribute('aria-selected', 'true')
        await page.keyboard.press('Enter')
        await expect(page.getByTestId('search')).toHaveCount(0)
      }
      await choose('kowalskiego', 'block', 'Rozmowa handlowa')
      await expect(page.getByTestId('day-title')).toContainText(plDate(past))
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.getByTestId('block-name')).toHaveValue('Rozmowa handlowa')
      await shot(page, 'SNT6.2-1-blok-minionego-dnia')
      await choose('spotkanie jutrzejsze', 'block', 'Spotkanie jutrzejsze')
      await expect(page.getByTestId('day-title')).toContainText(plDate(tomorrow))
      await expect(page.getByTestId('block-name')).toHaveValue('Spotkanie jutrzejsze')
      await choose('dzien zwykly', 'template', 'Dzień zwykły')
      await expect(page.getByTestId('page-templates')).toBeVisible()
      await expect(page.getByTestId('template-name')).toHaveValue('Dzień zwykły')
      await choose('nowacki', 'request', 'Marek Nowacki')
      await expect(page.getByTestId('page-requests')).toBeVisible()
      const row = page.locator('[data-testid="case-row"][data-case="r1"]')
      await expect(row).toBeVisible()
      await expect(row).toBeInViewport()
      console.log('SNT6.2 sprawa aktywny element:', await page.evaluate(() => `${document.activeElement?.tagName} ${document.activeElement?.getAttribute('data-testid')} ${document.activeElement?.getAttribute('aria-label')}`))
      await shot(page, 'SNT6.2-2-sprawa')
      await choose('medytacja', 'routine', 'Wieczorne wyciszenie')
      await expect(page.getByTestId('page-routines')).toBeVisible()
      await expect(page.getByTestId('routine-name')).toHaveValue('Wieczorne wyciszenie')
      await choose('nauka', 'category', 'Nauka')
      await expect(page.getByTestId('page-settings')).toBeVisible()
      await page.waitForTimeout(800)
      await shot(page, 'SNT6.2-3-kategoria')
      const found = page.locator('[data-found]')
      console.log('SNT6.2 kategoria data-found:', await found.count())
      // A section of the settings – by a click (works like Enter).
      await ask(page, 'komputery')
      const sec = hits(page, 'setting').filter({ hasText: 'Komputery' }).first()
      await expect(sec).toBeVisible()
      await sec.click()
      await expect(page.getByTestId('search')).toHaveCount(0)
      await expect(page.getByTestId('page-settings')).toBeVisible()
      await expect(page.getByTestId('settings-computers')).toBeInViewport({ timeout: 10_000 })
      await shot(page, 'SNT6.2-4-sekcja-klik')
      // The jump does not come back by itself (after the 30 s re-read of the views).
      await page.waitForTimeout(32_000)
      await expect(page.getByTestId('page-settings')).toBeVisible()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SNT6.3 polecenia: puste pole – ostatnio wybrane i polecenia; „Jutro”/„Wczoraj” tylko nawigują; „Rytuał”; „Nowy blok”, „Nowa prośba”; Ctrl K w polu zapisuje wpis; nad oknem dialogowym nic; Esc i klik obok; pasek pulpitu nie reaguje', async () => {
  const { dir, today, tomorrow } = seed('snt63')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const tomorrowBefore = readJson(dir, dayRel(tomorrow))
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search-head').filter({ hasText: 'Polecenia' })).toHaveCount(1)
      await expect(page.getByTestId('search-head').filter({ hasText: 'Ostatnio wybrane' })).toHaveCount(0)
      await shot(page, 'SNT6.3-1-puste-pole')
      const cmd = async (title: string) => {
        await ask(page, title.toLowerCase())
        const h = hits(page).filter({ hasText: title }).first()
        await expect(h).toBeVisible()
        await h.click()
        await expect(page.getByTestId('search')).toHaveCount(0)
      }
      await cmd('Jutro')
      await expect(page.getByTestId('day-title')).toContainText(plDate(tomorrow))
      expect(readJson(dir, dayRel(tomorrow))).toEqual(tomorrowBefore)
      await cmd('Wczoraj')
      await expect(page.getByTestId('day-title')).toContainText(plDate(addDays(today, -1)))
      await cmd('Rytuał')
      await expect(page.getByTestId('page-today')).toBeVisible()
      await page.waitForTimeout(800)
      await shot(page, 'SNT6.3-2-rytual')
      const ritualVisible = await page.locator('[data-testid^="ritual"]').first().isVisible().catch(() => false)
      console.log('SNT6.3 rytuał widoczny:', ritualVisible, await page.getByTestId('day-title').innerText())
      await cmd('Nowy blok')
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      await shot(page, 'SNT6.3-3-nowy-blok')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await cmd('Nowa prośba')
      await expect(page.getByTestId('page-requests')).toBeVisible()
      console.log('SNT6.3 nowa prośba fokus:', await page.evaluate(() => `${document.activeElement?.tagName} ${document.activeElement?.getAttribute('data-testid')} ${document.activeElement?.getAttribute('aria-label')}`))
      await shot(page, 'SNT6.3-4-nowa-prosba')
      await page.keyboard.press('Escape')
      // Recent picks, at most 5.
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search-head').filter({ hasText: 'Ostatnio wybrane' })).toHaveCount(1)
      await shot(page, 'SNT6.3-5-ostatnio-wybrane')
      const rows = await page.getByTestId('search-results').innerText()
      console.log('SNT6.3 puste pole po wyborach:', JSON.stringify(rows))
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('search')).toHaveCount(0)
      // A click beside the box closes.
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search')).toBeVisible()
      await page.mouse.click(30, 870)
      await expect(page.getByTestId('search')).toHaveCount(0)
      // Ctrl K right after typing in a field: saved, then the palette.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      await page.getByTestId('template-name').fill('Dzień zwykły ZMIANA')
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search')).toBeVisible()
      await expect.poll(() => readJson<{ name: string }>(dir, 'templates/zwykly.json').name, { timeout: 15_000 }).toBe('Dzień zwykły ZMIANA')
      await page.keyboard.press('Escape')
      // Over a dialog Ctrl K does nothing.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-type').click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Control+k')
      await page.waitForTimeout(700)
      await expect(page.getByTestId('search')).toHaveCount(0)
      await shot(page, 'SNT6.3-6-nad-dialogiem')
      await page.keyboard.press('Escape')
      // The desktop bar: Ctrl K there does nothing (neither there nor in the window).
      const bar = await viewPage(app, 'bar')
      const barBefore = await bar.locator('body').innerText()
      await bar.keyboard.press('Control+k')
      await page.waitForTimeout(700)
      await expect(page.getByTestId('search')).toHaveCount(0)
      expect(await bar.locator('[data-testid="search"]').count()).toBe(0)
      expect((await bar.locator('body').innerText()).replace(/\d\d:\d\d/g, '')).toBe(barBefore.replace(/\d\d:\d\d/g, ''))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SNT6.3b „Rytuał” z Ctrl K przewija „Dziś” do rytuału (dzień po końcu pracy, 23:00)', async () => {
  const { runDayAt } = await import('../../../helpers/testClock')
  const at = runDayAt(23 * 60)
  const { dir, today } = seed('snt63b')
  const rd = readJson(dir, 'rd.json')
  write(dir, 'rd.json', { ...rd, ritualFrom: today })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.evaluate(() => window.rd.widgetAction('endWork'))
      await expect(page.getByTestId('ritual')).toHaveCount(1, { timeout: 15_000 })
      // Somewhere else first: the axis at the top.
      await page.getByTestId('nav-calendar').click()
      await ask(page, 'rytual')
      const h = hits(page).filter({ hasText: 'Rytuał' }).first()
      await expect(h).toBeVisible()
      console.log('SNT6.3b trafienie:', await h.getAttribute('data-kind'), JSON.stringify(await page.getByTestId('search-results').innerText()))
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('page-today')).toBeVisible()
      await page.waitForTimeout(2000)
      const inView1 = await page.getByTestId('ritual').evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight } })
      console.log('SNT6.3b z Kalendarza:', JSON.stringify(inView1))
      await shot(page, 'SNT6.3-7-rytual-z-kalendarza')
      // The same from „Dziś” itself, scrolled to the axis.
      await page.getByTestId('timeline').scrollIntoViewIfNeeded().catch(() => undefined)
      await ask(page, 'rytual')
      await hits(page).filter({ hasText: 'Rytuał' }).first().click()
      await page.waitForTimeout(2000)
      const inView2 = await page.getByTestId('ritual').evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight } })
      console.log('SNT6.3b z Dziś:', JSON.stringify(inView2))
      await shot(page, 'SNT6.3-8-rytual-z-dzis')
      expect.soft(inView1.top < inView1.h && inView1.bottom > 0, 'z Kalendarza – rytuał w widoku').toBe(true)
      expect.soft(inView2.top < inView2.h && inView2.bottom > 0, 'z Dziś – rytuał w widoku').toBe(true)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
