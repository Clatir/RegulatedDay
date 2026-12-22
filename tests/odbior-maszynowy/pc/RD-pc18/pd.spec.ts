// RD-pc18: 1.58.0-PD.1 – PD.6 – the desktop bar after the intuitiveness review (hints, „Kończę pracę na dziś”, the pause, „⋯”, „Wypite”, „Do Skrzynki”).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { dataOpen, launch, settledBarBounds, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { logOf, shot, tmpData } from './helpers'

const rowOf = (bar: Locator) => bar.getByTestId('bar-buttons').evaluate((el) => [...el.querySelectorAll('button')].filter((b) => (b as HTMLElement).offsetParent !== null).map((b) => b.textContent?.trim()))
// The row's buttons and „Wznów” relative to the row's own box (opening „⋯” above it moves the whole row down in the window – not inside it).
const rects = (bar: Locator) =>
  bar.getByTestId('bar-buttons').evaluate((el) => {
    const o = el.getBoundingClientRect()
    const wz = [...document.querySelectorAll('button')].filter((b) => /^Wznów/.test(b.textContent?.trim() ?? ''))
    return [...el.querySelectorAll('button'), ...wz].map((b) => { const r = b.getBoundingClientRect(); return `${b.textContent?.trim()}@${Math.round(r.x - o.x)},${Math.round(r.y - o.y)}` })
  })

async function workDay(tag: string, minute?: number) {
  const at = runDayAt(minute)
  const dataDir = tmpData(tag)
  const { today } = seedAwake(dataDir, [
    { id: 'k', categoryId: 'analiza', name: 'Pisanie raportu', startMin: 14 * 60 + 30, durationMin: 120, fixed: false, origin: 'user' },
    { id: 'n', categoryId: 'nauka', name: 'Kurs', startMin: 17 * 60, durationMin: 60, fixed: false, origin: 'user' }
  ], { at })
  const l = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  await l.page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
  await expect(l.page.getByTestId('block-k')).toBeVisible({ timeout: 30_000 })
  return { ...l, dataDir, today, at }
}

test('1.58.0-PD.1 – podpowiedzi „↗ × ⠿ ⋯” w linii paska', async () => {
  const { app, page, userData, errors } = await workDay('pd1')
  try {
    await withMainLog(userData, async () => {
      expect(await page.evaluate(() => window.rd.timer({ a: 'start', block: 'k' }))).toMatchObject({ ok: true })
      const desk = await viewPage(app, 'bar')
      await expect(desk.getByTestId('bar-block')).toContainText('Pisanie raportu', { timeout: 15_000 })
      await expect(desk.getByTestId('bar-drag')).toBeVisible()
      const b0 = await settledBarBounds(app)
      const away = async () => {
        const r = (await desk.getByTestId('bar-block').boundingBox())!
        await desk.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
      }
      const hints: Array<[string, string]> = [
        ['bar-open-main', 'Otwórz okno główne'],
        ['bar-close', 'Schowaj pasek pulpitu (z Shift – zakończ aplikację)'],
        ['bar-drag', 'Przeciągnij, żeby przesunąć pasek · dwuklik – okno główne'],
        ['bar-group-more', 'Więcej']
      ]
      for (const [id, words] of hints) {
        await desk.getByTestId(id).hover()
        await expect(desk.getByTestId('bar-hint')).toContainText(words)
        await shot(desk, `1.58.0-PD.1-${id}`)
        expect(await settledBarBounds(app)).toEqual(b0)
        await away()
        await expect(desk.getByTestId('bar-hint')).toHaveCount(0)
        await expect(desk.getByTestId('bar-block')).toContainText('Pisanie raportu')
      }
      console.log('„⋯” hint text:', await (async () => { await desk.getByTestId('bar-group-more').hover(); const t = await desk.getByTestId('bar-hint').textContent(); await away(); return t })())
      expect(await desk.locator('[title]').count()).toBe(0)
      // A drag begun on the handle: the hint goes.
      const h = (await desk.getByTestId('bar-drag').boundingBox())!
      await desk.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
      await expect(desk.getByTestId('bar-hint')).toBeVisible()
      await desk.mouse.down()
      await desk.mouse.move(h.x + h.width / 2 + 30, h.y + h.height / 2 + 5, { steps: 5 })
      await expect(desk.getByTestId('bar-hint')).toHaveCount(0)
      await desk.mouse.up()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.58.0-PD.2/3/4/5 – wiersz bloku, „Kończę pracę na dziś”, pauza, „⋯”, „Wypite”', async () => {
  test.setTimeout(6 * 60_000)
  const { app, page, userData, errors, dataDir, today } = await workDay('pd2')
  try {
    await withMainLog(userData, async () => {
      expect(await page.evaluate(() => window.rd.timer({ a: 'start', block: 'k' }))).toMatchObject({ ok: true })
      const desk = await viewPage(app, 'bar')
      const bar = desk.locator('body')
      // A second release at the same spot within 500 ms is a double click (C8) – a person's next click comes later.
      const tap = async (l: Locator) => {
        await desk.waitForTimeout(700)
        await l.click()
      }
      await expect(desk.getByTestId('bar-pause')).toBeVisible({ timeout: 15_000 })
      // PD.2: the row – „Dalej”, „Pauza”, „Przedłuż”, „Skończyłem: <nazwa>”, no „Koniec pracy”.
      const row = await rowOf(bar)
      console.log('row', row)
      expect(row.join(' | ')).toMatch(/Dalej/)
      expect(row.join(' | ')).toMatch(/Pauza/)
      expect(row.join(' | ')).toMatch(/Przedłuż/)
      expect(row.join(' | ')).toMatch(/Skończyłem: Pisanie raportu/)
      expect(row.join(' | ')).not.toMatch(/Koniec pracy/)
      await shot(desk, '1.58.0-PD.2-01-wiersz')

      // PD.5: the drop „💧 wypite” in the row (water due) – „⋯” has an empty place at the end, no „Wypite” there.
      const drop = desk.getByTestId('bar-drop')
      const dropShown = await drop.isVisible().catch(() => false)
      console.log('drop visible', dropShown)
      await tap(desk.getByTestId('bar-group-more'))
      await expect(desk.getByTestId('bar-more-actions')).toBeVisible()
      const moreTexts = await desk.evaluate(() => [...document.querySelectorAll('button')].filter((b) => (b as HTMLElement).offsetParent !== null).map((b) => `${b.textContent?.trim()}${getComputedStyle(b).visibility === 'hidden' ? '(niewidoczne)' : ''}`))
      console.log('⋯ with drop', moreTexts)
      // PD.4: the grey line under „Odcinam się”.
      await expect(desk.getByTestId('bar-cut-off-hint')).toContainText('Pasek znika, bez pytań, powiadomień i dźwięków')
      await expect(desk.getByTestId('bar-cut-off-hint')).toContainText('najdłużej do 04:00')
      console.log('cut-off hint:', await desk.getByTestId('bar-cut-off-hint').textContent())
      await expect(desk.locator('[data-testid="bar-drop"]:visible, [data-testid="bar-water"]:visible')).toHaveCount(1)
      await expect(desk.getByTestId('bar-end-work')).toHaveText('Kończę pracę na dziś')
      await shot(desk, '1.58.0-PD.4-01-wiecej')
      // PD.4: „Prośba ▸” and back with one click.
      await tap(desk.getByTestId('bar-group-request'))
      await expect(desk.getByTestId('bar-more-back')).toBeVisible()
      await tap(desk.getByTestId('bar-more-back'))
      await expect(desk.getByTestId('bar-more-actions')).toBeVisible()
      // PD.4: „Mniej pytań” → „Włączono „Mniej pytań” · Cofnij”; „Cofnij” – the previous mode (off).
      await tap(desk.getByTestId('bar-fewer'))
      const fewerLine = desk.locator('[data-testid^="bar-line-"]').filter({ hasText: 'Mniej pytań' })
      await expect(fewerLine).toContainText('Włączono „Mniej pytań”', { timeout: 15_000 })
      await expect(fewerLine.getByRole('button', { name: 'Cofnij' })).toBeVisible()
      await shot(desk, '1.58.0-PD.4-02-mniej-pytan')
      expect(logOf(dataDir, today).some((e) => e.k === 'fewer.start')).toBe(true)
      await tap(fewerLine.getByRole('button', { name: 'Cofnij' }))
      // Off again: the last „Mniej pytań” event of the log is not its start (an undo or „fewer.end”).
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'fewer.start' || e.k === 'fewer.end').at(-1)?.k ?? 'none').not.toBe('fewer.start')
      console.log('fewer events', logOf(dataDir, today, true).filter((e) => /fewer|undo/.test(e.k)).map((e) => e.k))
      await expect(fewerLine).toHaveCount(0, { timeout: 15_000 })

      // PD.5: a click on the drop (if due) – „Wypite” then in „⋯” after „Przestaw plan”, never beside „Kończę pracę na dziś”.
      if (await desk.getByTestId('bar-more-actions').isVisible()) await tap(desk.getByTestId('bar-group-more'))
      if (dropShown) {
        const dropBox = (await drop.boundingBox())!
          await tap(drop)
        await expect.poll(() => logOf(dataDir, today).some((e) => e.k === 'water.drink' || /drink|water/.test(e.k))).toBe(true)
        // Nothing comes under the cursor where the drop was.
        await desk.waitForTimeout(800)
        const under = await desk.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y) as HTMLElement | null; return el?.closest('button')?.textContent?.trim() ?? null }, [dropBox.x + dropBox.width / 2, dropBox.y + dropBox.height / 2] as const)
        console.log('under the cursor after the drop:', under)
        expect(under).toBeNull()
        await tap(desk.getByTestId('bar-group-more'))
        const after = await desk.evaluate(() => [...document.querySelectorAll('button')].filter((b) => (b as HTMLElement).offsetParent !== null && getComputedStyle(b).visibility !== 'hidden').map((b) => b.textContent?.trim()))
        await expect(desk.getByTestId('bar-drop')).toBeHidden()
        console.log('⋯ after drink', after)
        const iw = after.indexOf('Wypite')
        expect(iw).toBeGreaterThan(-1)
        expect(after[iw - 1]).toBe('Przestaw plan')
        await shot(desk, '1.58.0-PD.5-01-wypite-w-wiecej')
        await tap(desk.getByTestId('bar-group-more'))
      }

      // PD.3: „Pauza” – the header „Pauza: <nazwa> · N min”, one „Wznów”, „⋯” does not move the row, its pause line has „Zaparkuj”.
      await tap(desk.getByTestId('bar-pause'))
      await expect(desk.getByTestId('bar-block')).toHaveText(/^Pauza: Pisanie raportu · \d+ min$/, { timeout: 15_000 })
      await expect(desk.getByRole('button', { name: /^Wznów/ })).toHaveCount(1)
      const before = await rects(bar)
      const h0 = (await desk.getByTestId('bar-block').textContent())!
      await shot(desk, '1.58.0-PD.3-01-pauza')
      await tap(desk.getByTestId('bar-group-more'))
      await expect(desk.getByTestId('bar-more-actions')).toBeVisible()
      expect(await rects(bar)).toEqual(before)
      await expect(desk.getByRole('button', { name: /^Wznów/ })).toHaveCount(1)
      // One line only (the pause's): it stands in the bar itself („Pisanie raportu · Wznów · Zaparkuj”); with other lines before it it goes into „⋯” (tests/web/bar-pause.test.ts).
      await expect(desk.getByRole('button', { name: 'Zaparkuj' })).toHaveCount(1)
      await shot(desk, '1.58.0-PD.3-02-pauza-wiecej')
      await tap(desk.getByTestId('bar-group-more'))
      await expect(desk.getByRole('button', { name: /^Wznów/ })).toHaveCount(1)
      // The minutes grow.
      await expect.poll(async () => Number((await desk.getByTestId('bar-block').textContent())!.match(/(\d+) min/)![1]), { timeout: 150_000, intervals: [5_000] }).toBeGreaterThan(Number(h0.match(/(\d+) min/)![1]))
      await tap(desk.getByRole('button', { name: /^Wznów/ }))
      await expect(desk.getByTestId('bar-block')).not.toContainText('Pauza', { timeout: 15_000 })

      // PD.2: „Kończę pracę na dziś” in „⋯” – the line „Koniec pracy · Cofnij”.
      await tap(desk.getByTestId('bar-group-more'))
      await tap(desk.getByTestId('bar-end-work'))
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'work.end').length, { timeout: 15_000 }).toBe(1)
      const endLine = desk.locator('[data-testid^="bar-line-"]').filter({ hasText: 'Koniec pracy' })
      await expect(endLine).toBeVisible({ timeout: 15_000 })
      await expect(endLine.getByRole('button', { name: 'Cofnij' })).toBeVisible()
      console.log('end line:', await endLine.textContent())
      await shot(desk, '1.58.0-PD.2-02-koniec-pracy')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.58.0-PD.2 – cisza nocna: „Koniec pracy” w wierszu, bez „⋯”', async () => {
  // The night's quiet starts at the bedtime: 23:00 here (the seed's ordinary day has 03:59 +1), the clock at 23:20 with a block of work running.
  const at = runDayAt(23 * 60 + 20)
  const dataDir = tmpData('pd2n')
  const { today } = seedAwake(dataDir, [{ id: 'k', categoryId: 'analiza', name: 'Nocna praca', startMin: 23 * 60 + 15, durationMin: 60, fixed: false, origin: 'user' }], { at })
  const rdFile = join(dataDir, 'rd.json')
  const { writeFileSync } = await import('node:fs')
  const raw = readFileSync(rdFile, 'utf8')
  expect(raw).toContain('"bedtimeMin": 1679')
  writeFileSync(rdFile, raw.replace('"bedtimeMin": 1679', '"bedtimeMin": 1380'))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-k')).toBeVisible({ timeout: 30_000 })
      const r = await page.evaluate(() => window.rd.timer({ a: 'start', block: 'k', confirm: true }))
      console.log('start', JSON.stringify(r).slice(0, 200))
      const desk = await viewPage(app, 'bar')
      await expect(desk.getByTestId('bar-block')).toContainText('Nocna praca', { timeout: 15_000 })
      const row = await rowOf(desk.locator('body'))
      console.log('night row', row)
      expect(row).toContain('Koniec pracy')
      await expect(desk.getByTestId('bar-group-more')).toHaveCount(0)
      await shot(desk, '1.58.0-PD.2-03-cisza-nocna')
      void today
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

const QUICK_TITLE = 'Regulated Day – Do Skrzynki'
const showQuick = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }, title) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === title)!
    w.setAlwaysOnTop(true, 'floating')
    w.show()
    w.focus()
    w.webContents.send('rd:onQuickShown')
  }, QUICK_TITLE)
const quickVisible = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }, title) => BrowserWindow.getAllWindows().find((x) => x.getTitle() === title)?.isVisible() ?? null, QUICK_TITLE)
async function quickPage(app: ElectronApplication): Promise<Page> {
  for (let i = 0; i < 200; i++) {
    for (const p of app.windows()) if ((await p.evaluate(() => document.documentElement.dataset.view).catch(() => null)) === 'quick') return p
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('Okno „Do Skrzynki” nie pojawiło się.')
}

test('1.58.0-PD.6 – okienko „Do Skrzynki”: podpowiedź, „✓ W Skrzynce”, pisanie po Enter nic nie zapisuje', async () => {
  const at = runDayAt()
  const dataDir = tmpData('pd6')
  seedAwake(dataDir, [], { at })
  const tasks = () => {
    try {
      return readdirSync(join(dataDir, 'requests')).map((n) => JSON.parse(readFileSync(join(dataDir, 'requests', n), 'utf8'))).filter((r) => r.kind === 'task')
    } catch {
      return []
    }
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await dataOpen(page)
      const desk = await viewPage(app, 'bar')
      await expect(desk.getByTestId('bar-quick')).toHaveText('+ Do Skrzynki')
      await showQuick(app)
      const q = await quickPage(app)
      await expect(q.getByTestId('quick-hint')).toHaveText('!jutro – termin · @pt – dzień · 30m – czas')
      await shot(q, '1.58.0-PD.6-01-okienko')
      await q.evaluate(() => {
        const w = window as unknown as { rdSaw: string[] }
        w.rdSaw = []
        new MutationObserver(() => {
          const mark = document.querySelector('[data-testid="quick-saved"]')
          if (mark && !w.rdSaw.includes(mark.textContent ?? '')) w.rdSaw.push(mark.textContent ?? '')
        }).observe(document.body, { subtree: true, childList: true, characterData: true })
      })
      await q.getByTestId('quick-title').click()
      await q.keyboard.type('Test okienka 30m')
      await q.keyboard.press('Enter')
      // As a person typing on: the first key ~150 ms after Enter, then ~60 ms per key.
      await q.waitForTimeout(150)
      await q.keyboard.type('ok', { delay: 60 })
      await q.keyboard.press('Enter')
      await expect.poll(() => quickVisible(app)).toBe(false)
      await expect.poll(() => tasks().length).toBe(1)
      await page.waitForTimeout(1500)
      const ts = tasks()
      console.log('tasks', ts.map((t) => `${t.title} ${t.estimateMin} ${t.list}`), 'saw', await q.evaluate(() => (window as unknown as { rdSaw: string[] }).rdSaw))
      expect(ts.map((t) => t.title)).toEqual(['Test okienka'])
      expect(ts[0].estimateMin).toBe(30)
      expect(await q.evaluate(() => (window as unknown as { rdSaw: string[] }).rdSaw)).toEqual(['✓ W Skrzynce'])
      // Opened again: empty, the field takes the keys at once, no „✓”.
      await showQuick(app)
      await expect(q.getByTestId('quick-title')).toHaveValue('')
      await expect(q.getByTestId('quick-saved')).toHaveCount(0)
      await q.keyboard.type('Ab')
      await expect(q.getByTestId('quick-title')).toHaveValue('Ab')
      await shot(q, '1.58.0-PD.6-02-ponownie')
      await q.keyboard.press('Escape')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
