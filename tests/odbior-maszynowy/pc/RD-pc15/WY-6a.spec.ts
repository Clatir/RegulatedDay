/**
 * RD-pc15 – 1.63.0-WY.1–WY.6: the look 6a in the built app. The app's clock: Wednesday 10.02.2027 15:00 (ZT1).
 */
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { fileOf, plAt, shot, tmp, write } from './helpers'

const NOW = plAt('2027-02-10', 15)
const TODAY = '2027-02-10'
const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))

/** Today: a work block done in the morning (begun and ended in the log), one running now, two to come. */
function seedDay(dir: string) {
  seedAwake(
    dir,
    [
      { id: 'w1', categoryId: 'analiza', startMin: 9 * 60, durationMin: 90, fixed: false, name: 'Analiza rano' },
      { id: 'cur', categoryId: 'analiza', startMin: 14 * 60 + 30, durationMin: 90, fixed: false, name: 'Raport tygodniowy' },
      { id: 'b2', categoryId: 'nauka', startMin: 16 * 60 + 30, durationMin: 60, fixed: false, name: 'Kurs angielskiego' },
      { id: 'b3', categoryId: 'inne', startMin: 19 * 60, durationMin: 30, fixed: false, name: 'Zakupy' }
    ],
    { at: NOW }
  )
}

async function settings(page: Page) {
  await page.getByTestId('nav-settings').click()
  await expect(page.getByTestId('settings-machine')).toBeVisible({ timeout: 15_000 })
}
const themeOf = (p: Page) => p.evaluate(() => document.documentElement.dataset.theme)

test('1.63.0-WY.1: tryb Jasny / Ciemny / Systemowy, „Jasność” tylko w ciemnym, tryb po restarcie, pasek i panel', async () => {
  const dir = tmp('wy1')
  seedDay(dir)
  const userData = join(mkdtempSync(join(tmpdir(), 'rd-pc15-wy1-ud-')), 'userData')
  let { app, page, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW, userData })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      const look = await page.evaluate(() => {
        const cs = getComputedStyle(document.body)
        return { theme: document.documentElement.dataset.theme, font: cs.fontFamily, bg: cs.backgroundColor, bgHtml: getComputedStyle(document.documentElement).backgroundColor }
      })
      console.log('WY.1 start look:', JSON.stringify(look))
      const winBg = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => `${w.getTitle()}:${w.getBackgroundColor()}`))
      console.log('WY.1 window backgrounds:', JSON.stringify(winBg))
      expect(look.font).toMatch(/Inter/)
      await shot(page, '1.63.0-WY.1-1-jasny-dzis')
      await settings(page)
      const field = page.getByTestId('field-theme')
      await expect(field).toContainText('Tryb')
      const radios = await page.getByTestId('pref-theme').getByRole('radio').allInnerTexts()
      console.log('WY.1 modes:', JSON.stringify(radios))
      expect([...radios].sort()).toEqual(['Ciemny', 'Jasny', 'Systemowy'])
      // Light: the brightness off, with its note.
      await page.getByTestId('pref-theme').getByRole('radio', { name: 'Jasny' }).click()
      await expect.poll(() => themeOf(page)).toBe('light')
      await expect(page.getByTestId('pref-brightness-light')).toHaveText('tylko w trybie ciemnym')
      const offs = await page.getByTestId('pref-brightness').getByRole('radio').evaluateAll((els) => els.map((e) => (e as HTMLButtonElement).disabled || e.getAttribute('aria-disabled') === 'true'))
      expect(offs.every(Boolean)).toBe(true)
      await expect(page.getByTestId('field-brightness')).toContainText('Działa tylko w trybie ciemnym.')
      await page.getByTestId('field-theme').scrollIntoViewIfNeeded()
      await shot(page, '1.63.0-WY.1-2-ustawienia-jasny')
      // Dark: at once in the window, the bar and the panel; the brightness works.
      const bar = await viewPage(app, 'bar')
      await page.evaluate(() => window.rd.barAction('openPanel')).catch(() => undefined)
      const panel = await viewPage(app, 'panel').catch(() => null)
      await page.getByTestId('pref-theme').getByRole('radio', { name: 'Ciemny' }).click()
      await expect.poll(() => themeOf(page)).toBe('dark')
      await expect.poll(() => themeOf(bar)).toBe('dark')
      if (panel) await expect.poll(() => themeOf(panel)).toBe('dark')
      console.log('WY.1 panel found:', panel != null)
      await expect(page.getByTestId('pref-brightness-light')).toHaveCount(0)
      const before = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
      const steps = page.getByTestId('pref-brightness').getByRole('radio')
      const n = await steps.count()
      await steps.nth(0).click()
      await page.waitForTimeout(500)
      const after = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
      const style = await page.evaluate(() => document.documentElement.getAttribute('style'))
      console.log('WY.1 dark bg before/after brightness step 0 of', n, ':', before, after, 'html style:', style)
      await page.getByTestId('field-theme').scrollIntoViewIfNeeded()
      await shot(page, '1.63.0-WY.1-3-ustawienia-ciemny-jasnosc')
      await bar.screenshot({ path: join(process.cwd(), 'test-results/odbior-maszynowy/RD-pc15/1.63.0-WY.1-4-pasek-ciemny.png') })
      if (panel) await panel.screenshot({ path: join(process.cwd(), 'test-results/odbior-maszynowy/RD-pc15/1.63.0-WY.1-5-panel-ciemny.png') })
      // System: follows the OS's colour scheme (emulated – prefers-color-scheme).
      await page.getByTestId('pref-theme').getByRole('radio', { name: 'Systemowy' }).click()
      await page.emulateMedia({ colorScheme: 'light' })
      await page.waitForTimeout(300)
      const sysLight = await themeOf(page)
      await page.emulateMedia({ colorScheme: 'dark' })
      await page.waitForTimeout(300)
      const sysDark = await themeOf(page)
      const native = await app.evaluate(({ nativeTheme }) => ({ source: nativeTheme.themeSource, dark: nativeTheme.shouldUseDarkColors }))
      console.log('WY.1 system (emulated light/dark):', sysLight, sysDark, 'nativeTheme:', JSON.stringify(native))
      // Back to dark, then a restart: the mode stays.
      await page.getByTestId('pref-theme').getByRole('radio', { name: 'Ciemny' }).click()
      await expect.poll(() => themeOf(page)).toBe('dark')
      await page.waitForTimeout(800)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
  ;({ app, page, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW, userData }))
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      await expect.poll(() => themeOf(page)).toBe('dark')
      const winBg = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => `${w.getTitle()}:${w.getBackgroundColor()}`))
      console.log('WY.1 window backgrounds after restart (dark):', JSON.stringify(winBg))
      await shot(page, '1.63.0-WY.1-6-ciemny-po-restarcie')
      // Light again and a restart: no dark window background at the start.
      await settings(page)
      await page.getByTestId('pref-theme').getByRole('radio', { name: 'Jasny' }).click()
      await expect.poll(() => themeOf(page)).toBe('light')
      await page.waitForTimeout(800)
    })
  } finally {
    await app.close()
  }
  ;({ app, page, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW, userData }))
  try {
    const winBg = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => `${w.getTitle()}:${w.getBackgroundColor()}`))
    console.log('WY.1 window backgrounds at start (light):', JSON.stringify(winBg))
    expect(await themeOf(page)).toBe('light')
    const main = winBg.find((w) => w.startsWith('Regulated Day Test:'))
    expect(main).toBeDefined()
    // A light background (each channel high).
    const hex = main!.split(':')[1]!.replace('#', '')
    const rgb = hex.length >= 6 ? [0, 2, 4].map((i) => parseInt(hex.slice(hex.length - 6 + i, hex.length - 4 + i), 16)) : []
    console.log('WY.1 main bg rgb:', JSON.stringify(rgb))
    expect(Math.min(...rgb)).toBeGreaterThan(200)
  } finally {
    await app.close()
  }
})

test('1.63.0-WY.2 + WY.3: „Dziś” – kafel z paskiem kategorii, pas „Teraz”, pasy B+ z dymkiem, kursor na osi', async () => {
  const dir = tmp('wy2')
  seedDay(dir)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      // The running block started at its hour (as the bar's „Start”).
      const strip = page.getByTestId('now-strip')
      await expect(strip).toBeVisible({ timeout: 30_000 })
      const stripText = await strip.innerText()
      console.log('WY.2 now-strip:', stripText.replace(/\n/g, ' | '))
      expect(stripText).toMatch(/Teraz/)
      expect(stripText).toMatch(/Do końca pracy/)
      const bands = page.getByTestId('energy-bands')
      await expect(bands).toBeVisible()
      const heads = await Promise.all(['head', 'emotions', 'senses', 'body'].map((p) => page.getByTestId(`band-${p}-head`).innerText()))
      console.log('WY.2 band heads:', JSON.stringify(heads))
      expect(heads.map((h) => h.split(' ')[0])).toEqual(['Głowa', 'Emocje', 'Bodźce', 'Ciało'])
      const marks = await Promise.all(['head', 'emotions', 'senses', 'body'].map(async (p) => [await page.getByTestId(`band-${p}-after`).count(), await page.getByTestId(`band-${p}-end`).count()]))
      console.log('WY.2 after/end marks:', JSON.stringify(marks), 'senses after/end:', await page.getByTestId('band-senses-after').innerText().catch(() => '-'), await page.getByTestId('band-senses-end').innerText().catch(() => '-'))
      // A tile: the stripe of its category on the left.
      const tile = page.getByTestId('block-b2')
      await expect(tile).toBeVisible()
      const tileLook = await tile.evaluate((el) => {
        const cs = getComputedStyle(el)
        const kids = [...el.querySelectorAll('*')].map((k) => getComputedStyle(k)).filter((k) => k.position === 'absolute' && parseFloat(k.width) <= 6 && parseFloat(k.width) > 0)
        return { borderLeft: `${cs.borderLeftWidth} ${cs.borderLeftColor}`, bg: cs.backgroundColor, boxShadow: cs.boxShadow, stripes: kids.map((k) => `${k.width} ${k.backgroundColor}`) }
      })
      console.log('WY.2 tile look:', JSON.stringify(tileLook))
      await shot(page, '1.63.0-WY.2-1-dzis')
      // Hover „Bodźce”: its hint with the chart and the table of moments; leaving – gone.
      await page.getByTestId('band-senses').hover()
      await page.mouse.move(0, 0)
      const senses = await page.getByTestId('band-senses').boundingBox()
      await page.mouse.move(senses!.x + 20, senses!.y + 8)
      await page.mouse.move(senses!.x + 30, senses!.y + 10)
      const tip = page.getByTestId('band-tip')
      await expect(tip).toBeVisible()
      await expect(page.getByTestId('band-tip-title')).toContainText('Bodźce – przebieg dnia')
      await expect(page.getByTestId('band-tip-chart')).toBeVisible()
      const rows = await page.getByTestId('band-tip-rows').innerText()
      console.log('WY.2 tip rows:', rows.replace(/\n/g, ' | '))
      await shot(page, '1.63.0-WY.2-2-dymek-bodzce')
      await page.mouse.move(700, 880)
      await expect(tip).toBeHidden()
      // Every pool's hint.
      for (const p of ['head', 'emotions', 'body']) {
        const b = await page.getByTestId(`band-${p}`).boundingBox()
        await page.mouse.move(b!.x + 20, b!.y + 8)
        await page.mouse.move(b!.x + 30, b!.y + 10)
        await expect(tip).toBeVisible()
        console.log(`WY.2 tip ${p}:`, await page.getByTestId('band-tip-title').innerText())
      }
      await page.keyboard.press('Escape')
      await expect(tip).toBeHidden()
      // Keyboard: Tab to the band, Enter.
      await page.getByTestId('band-head').focus()
      await page.keyboard.press('Enter')
      await expect(tip).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(tip).toBeHidden()
      // The bands stay at the top while the day scrolls.
      const top0 = (await bands.boundingBox())!.y
      await page.getByTestId('day-scroll').evaluate((el) => void (el.scrollTop += 500))
      await page.waitForTimeout(300)
      const top1 = (await bands.boundingBox())!.y
      console.log('WY.2 bands y before/after scroll:', top0, top1)
      await shot(page, '1.63.0-WY.2-3-przewiniete')
      expect(top1).toBeLessThanOrEqual(top0)
      expect(top1).toBeGreaterThan(-5)
      await page.getByTestId('day-scroll').evaluate((el) => void (el.scrollTop = 0))

      // WY.3: the cursor over the axis.
      const axis = page.getByTestId('timeline')
      const ab = (await axis.boundingBox())!
      await page.getByTestId('block-b3').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await page.waitForTimeout(300)
      const b3 = (await page.getByTestId('block-b3').boundingBox())!
      // An empty place under b3 (19:30+).
      await page.mouse.move(ab.x + ab.width / 2, b3.y + b3.height + 40)
      await page.mouse.move(ab.x + ab.width / 2 + 5, b3.y + b3.height + 42)
      const cursor = page.getByTestId('axis-cursor')
      await expect(cursor).toBeVisible()
      const minute = Number(await cursor.getAttribute('data-minute'))
      const chip = await cursor.innerText()
      const line = await page.getByTestId('bands-cursor').innerText()
      const at = await page.getByTestId('band-head-at').innerText()
      console.log('WY.3 empty:', minute, chip, '|', line, '|', at)
      const hhmm = `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
      expect(chip).toBe(hhmm)
      expect(at.replace(/\s/g, ' ')).toContain(`o ${hhmm}:`)
      await expect(page.getByTestId('band-head-cursor')).toBeVisible()
      await shot(page, '1.63.0-WY.3-1-kursor-puste')
      // Over a block: its end.
      await page.mouse.move(b3.x + b3.width / 2, b3.y + b3.height / 2)
      await page.mouse.move(b3.x + b3.width / 2 + 3, b3.y + b3.height / 2)
      await expect(page.getByTestId('bands-cursor')).toContainText('Zakupy')
      const lineB = await page.getByTestId('bands-cursor').innerText()
      const chipB = await cursor.innerText()
      console.log('WY.3 block:', lineB, '| chip', chipB)
      expect(lineB.replace(/\s/g, ' ')).toContain('koniec o 19:30')
      expect(chipB).toBe('19:30')
      await shot(page, '1.63.0-WY.3-2-kursor-blok')
      // Off the axis: nothing left.
      await page.mouse.move(5, 5)
      await expect(cursor).toHaveCount(0)
      await expect(page.getByTestId('band-head-at')).toHaveCount(0)
      // Dragging still works: b3 down by 30 min.
      const before = fileOf(dir, TODAY).blocks.find((b) => b.id === 'b3')?.startMin
      const nb = (await page.getByTestId('block-b3').boundingBox())!
      const ppm = await page.evaluate(() => {
        const a = document.querySelector('[data-testid="timeline"]') as HTMLElement
        return a.getBoundingClientRect().height
      })
      await page.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2)
      await page.mouse.down()
      await page.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2 + 20, { steps: 5 })
      await page.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2 + 40, { steps: 5 })
      await page.mouse.up()
      await expect.poll(() => fileOf(dir, TODAY).blocks.find((b) => b.id === 'b3')?.startMin, { timeout: 15_000 }).not.toBe(before)
      console.log('WY.3 drag: b3 start', before, '→', fileOf(dir, TODAY).blocks.find((b) => b.id === 'b3')?.startMin, 'axis height', ppm)
      // Selecting two (Ctrl+click) and a plain click (the panel) work.
      await page.getByTestId('block-b2').click({ modifiers: ['Control'] })
      await page.getByTestId('block-b3').click({ modifiers: ['Control'] })
      const sel = await page.locator('[data-testid^="block-"][aria-selected="true"], [data-testid^="block-"][data-selected="true"]').count()
      console.log('WY.3 selected tiles:', sel)
      await shot(page, '1.63.0-WY.3-3-zaznaczone')
      await page.keyboard.press('Escape')
      await openBlock(page.getByTestId('block-b2'))
      await expect(page.getByTestId('block-name')).toHaveValue('Kurs angielskiego')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.63.0-WY.4: pasy energii przy osi – domyślnie wyłączone, przełącznik, po restarcie', async () => {
  const dir = tmp('wy4')
  seedDay(dir)
  const userData = join(mkdtempSync(join(tmpdir(), 'rd-pc15-wy4-ud-')), 'userData')
  let { app, page, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW, userData })
  const lanes = () => page.locator('[data-testid^="energy-lane"], [data-testid="energy-lanes"]').count()
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      await expect(page.getByTestId('block-b2')).toBeVisible({ timeout: 30_000 })
      const off = { legend: await page.getByTestId('energy-legend-toggle').count(), lanes: await lanes() }
      console.log('WY.4 default:', JSON.stringify(off))
      expect(off.legend).toBe(0)
      expect(off.lanes).toBe(0)
      await shot(page, '1.63.0-WY.4-1-domyslnie')
      await page.getByTestId('nav-settings').click()
      await expect(page.getByTestId('pref-energy-lanes')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('pref-energy-lanes').click()
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('energy-legend-toggle')).toBeVisible({ timeout: 15_000 })
      const on = { legend: await page.getByTestId('energy-legend-toggle').count(), lanes: await lanes() }
      console.log('WY.4 on:', JSON.stringify(on))
      await shot(page, '1.63.0-WY.4-2-wlaczone')
      await page.waitForTimeout(800)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
  ;({ app, page, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW, userData }))
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      await expect(page.getByTestId('energy-legend-toggle')).toBeVisible({ timeout: 30_000 })
      await shot(page, '1.63.0-WY.4-3-po-restarcie')
      // „Tydzień” – its energy bar.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await shot(page, '1.63.0-WY.4-4-tydzien')
    })
  } finally {
    await app.close()
  }
})

test('1.63.0-WY.5: ekrany w 6a – jasny i ciemny', async () => {
  const dir = tmp('wy5')
  seedDay(dir)
  write(dir, paths.day(addDays(TODAY, 1)), { schema: 1, date: addDays(TODAY, 1), dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [] })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      for (const mode of ['Jasny', 'Ciemny']) {
        await page.getByTestId('nav-settings').click()
        await page.getByTestId('pref-theme').getByRole('radio', { name: mode }).click()
        const m = mode === 'Jasny' ? 'jasny' : 'ciemny'
        await shot(page, `1.63.0-WY.5-${m}-ustawienia`)
        for (const nav of ['week', 'calendar', 'stats', 'requests', 'templates', 'routines', 'history', 'room']) {
          const link = page.getByTestId(`nav-${nav}`)
          if (!(await link.count())) {
            console.log('WY.5 no nav', nav)
            continue
          }
          await link.click()
          await page.waitForTimeout(700)
          if (nav === 'week') {
            await page.getByTestId('week-mode-week').click()
            await page.waitForTimeout(500)
          }
          await shot(page, `1.63.0-WY.5-${m}-${nav}`)
        }
        // Keyboard focus visible: Tab on the menu.
        await page.getByTestId('nav-week').click()
        await page.getByTestId('week-mode-3days').click()
        await page.waitForTimeout(400)
        await shot(page, `1.63.0-WY.5-${m}-3dni`)
        await page.getByTestId('week-mode-agenda').click().catch(() => undefined)
        await page.waitForTimeout(400)
        await shot(page, `1.63.0-WY.5-${m}-agenda`)
        await page.getByTestId('week-mode-week').click()
        await page.getByTestId('nav-today').focus()
        await page.keyboard.press('Tab')
        await page.waitForTimeout(200)
        const ring = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement
          const cs = getComputedStyle(el)
          return { id: el.dataset.testid, outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, shadow: cs.boxShadow }
        })
        console.log(`WY.5 ${m} focus:`, JSON.stringify(ring))
        await shot(page, `1.63.0-WY.5-${m}-fokus`)
        await page.keyboard.press('F1')
        await page.waitForTimeout(500)
        await shot(page, `1.63.0-WY.5-${m}-f1`)
        await page.keyboard.press('Escape')
        await page.keyboard.press('Control+KeyK')
        await page.waitForTimeout(500)
        await shot(page, `1.63.0-WY.5-${m}-ctrlk`)
        await page.keyboard.press('Escape')
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.63.0-WY.6: pasek pulpitu i panel ikony w 6a; ostrzeżenia 15 · 5 · 0 min', async () => {
  // The running block ends at 15:15, 15:05 and 15:00 – the app's clock at 15:00 each launch.
  for (const left of [15, 5, 0]) {
    const dir = tmp(`wy6-${left}`)
    // Started now (15:00): its length is what is left; „0” – a 1 min block waited out.
    seedAwake(dir, [{ id: 'cur', categoryId: 'analiza', startMin: 15 * 60, durationMin: Math.max(1, left), fixed: false, name: 'Raport tygodniowy' }], { at: NOW })
    const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
    try {
      await withMainLog(userData, async () => {
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
        await openBlock(page.getByTestId('block-cur'))
        const start = page.getByTestId('block-timer-start')
        if (await start.isVisible().catch(() => false)) await start.click()
        const bar = await viewPage(app, 'bar')
        await expect(bar.getByTestId('bar-block')).toContainText('Raport', { timeout: 15_000 })
        await bar.waitForTimeout(left === 0 ? 62_000 : 1500)
        const size0 = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).map((w) => `${w.getTitle()} ${JSON.stringify(w.getBounds())}`))
        const look = await bar.evaluate(() => {
          const pick = (sel: string) => {
            const el = document.querySelector(sel) as HTMLElement | null
            if (!el) return null
            const cs = getComputedStyle(el)
            return { text: el.innerText.slice(0, 60), color: cs.color, bg: cs.backgroundColor }
          }
          const fin = [...document.querySelectorAll('button')].find((b) => b.innerText.startsWith('Skończyłem')) as HTMLElement | undefined
          const fcs = fin ? getComputedStyle(fin) : null
          return { time: pick('[data-testid="bar-countdown"]'), state: pick('[data-testid="bar-state"]'), done: fin ? { text: fin.innerText, color: fcs!.color, bg: fcs!.backgroundColor } : null, html: document.documentElement.dataset.theme, tone: document.querySelector('[data-tone]')?.getAttribute('data-tone') ?? null }
        })
        console.log(`WY.6 ${left} min:`, JSON.stringify(look), JSON.stringify(size0))
        await bar.screenshot({ path: join(process.cwd(), `test-results/odbior-maszynowy/RD-pc15/1.63.0-WY.6-pasek-${left}min.png`) })
        if (left === 15) {
          // The mode changed during the block: no leftover colour.
          await page.getByTestId('nav-settings').click()
          await page.getByTestId('pref-theme').getByRole('radio', { name: 'Ciemny' }).click()
          await bar.waitForTimeout(800)
          const size1 = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).map((w) => `${w.getTitle()} ${JSON.stringify(w.getBounds())}`))
          console.log('WY.6 after dark:', await bar.evaluate(() => document.documentElement.dataset.theme), JSON.stringify(size1))
          await bar.screenshot({ path: join(process.cwd(), 'test-results/odbior-maszynowy/RD-pc15/1.63.0-WY.6-pasek-15min-ciemny.png') })
          await page.evaluate(() => window.rd.barAction('openPanel')).catch(() => undefined)
          const panel = await viewPage(app, 'panel').catch(() => null)
          if (panel) {
            await panel.waitForTimeout(800)
            await panel.screenshot({ path: join(process.cwd(), 'test-results/odbior-maszynowy/RD-pc15/1.63.0-WY.6-panel-ciemny.png') })
          }
        }
      })
    } finally {
      await app.close()
    }
  }
})

void readFileSync
