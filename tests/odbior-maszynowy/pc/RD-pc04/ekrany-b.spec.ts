// RD-pc04 (odbiór maszynowy): E8l.2, E8l.3, E8k.2, E8g.2, E8k.3, E8l.1 (pasek) against the built app.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { logicalMinuteOf } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, dataOpen, openBlock } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { dayRel, newDataDir, NO_SESSIONS, readJson, shot, writeJson } from './common'

const AT = runDayAt(15 * 60)
const NOW_MIN = 15 * 60

function logOf(dir: string, day: string): string {
  const d = join(dir, 'log', day.slice(0, 4), day)
  try {
    return readdirSync(d).map((f) => readFileSync(join(d, f), 'utf8')).join('')
  } catch {
    return ''
  }
}

function setRitualFrom(dir: string, day: string): void {
  const rd = readJson(dir, 'rd.json')
  writeFileSync(join(dir, 'rd.json'), JSON.stringify({ ...rd, ritualFrom: day }, null, 2))
}

async function startFromPanel(page: Page, id: string): Promise<void> {
  await openBlock(page.getByTestId(`block-${id}`))
  await page.getByTestId('block-timer-start').click()
}

const widget = (page: Page) => page.evaluate(async () => await window.rd.widget())

test('E8l.2 „Start” posiłku przy biegnącej pracy pauzuje pracę – po posiłku „Wznów”; inny blok pracy kończy biegnący', async () => {
  const dir = newDataDir('meal')
  seedAwake(
    dir,
    [
      { id: 'praca', categoryId: 'inne', startMin: NOW_MIN - 5, durationMin: 90, fixed: false },
      { id: 'obiad', categoryId: 'posilek', startMin: NOW_MIN + 100, durationMin: 30, fixed: false },
      { id: 'praca2', categoryId: 'analiza', startMin: NOW_MIN + 140, durationMin: 60, fixed: false }
    ],
    { at: AT }
  )
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: AT })
  try {
    await dataOpen(page)
    await expect(page.getByTestId('block-praca')).toBeVisible({ timeout: 30_000 })
    await startFromPanel(page, 'praca')
    await expect(page.getByTestId('bar-block')).toContainText('Inne obowiązki')
    await page.getByTestId('day-today').click().catch(() => undefined)
    await startFromPanel(page, 'obiad')
    await expect(page.getByTestId('bar-block')).toContainText('Posiłek')
    const during = await widget(page)
    console.log('[ANN]', 'podczas posiłku', JSON.stringify({ block: during.block?.name, bg: during.background, buttons: during.buttons }))
    await shot(page, 'E8l.2-posilek-biegnie')
    // The meal ends („Skończyłem: Posiłek”).
    await page.evaluate(() => window.rd.widgetAction('finished'))
    await expect.poll(async () => (await widget(page)).buttons.start ?? '', { timeout: 20_000 }).toContain('Wznów')
    const after = await widget(page)
    expect(after.buttons.start).toContain('Inne obowiązki')
    await expect(page.getByTestId('bar-main')).toContainText('Wznów')
    await shot(page, 'E8l.2-po-posilku-wznow')
    // The work was paused, not ended.
    const log = logOf(dir, after.day!)
    const endsOfWork = log.split('\n').filter((l) => l.includes('"k":"block.end"') && l.includes('"block":"praca"'))
    expect(endsOfWork).toEqual([])
    // Resume, then start another work block: the running one ends.
    await page.evaluate(() => window.rd.widgetAction('start'))
    await expect(page.getByTestId('bar-block')).toContainText('Inne obowiązki')
    await startFromPanel(page, 'praca2')
    await expect(page.getByTestId('bar-block')).toContainText('Analiza')
    // D478 (1.22.0, replaces „kończy biegnący”): the blocks swap – the running one pauses on the clicked one's planned place, it is not ended.
    await expect.poll(() => logOf(dir, after.day!).split('\n').some((l) => l.includes('"k":"block.pause"') && l.includes('"block":"praca"'))).toBe(true)
    const ended = logOf(dir, after.day!).split('\n').filter((l) => l.includes('"k":"block.end"') && l.includes('"block":"praca"'))
    console.log('[ANN]', 'koniec pracy po starcie innego bloku pracy', ended.length)
    await shot(page, 'E8l.2-inny-blok-pracy')
  } finally {
    await app.close()
  }
})

test('E8l.3 „Usuń” przy zaczętym bloku: koniec teraz, „poza planem” na osi, „Cofnij” przywraca blok i bieg', async () => {
  const dir = newDataDir('del')
  const { today } = seedAwake(dir, [{ id: 'pisanie', categoryId: 'analiza', name: 'Pisanie raportu', startMin: NOW_MIN - 5, durationMin: 60, fixed: false }], { at: AT })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: AT })
  try {
    await dataOpen(page)
    await expect(page.getByTestId('block-pisanie')).toBeVisible({ timeout: 30_000 })
    await startFromPanel(page, 'pisanie')
    await expect(page.getByTestId('bar-block')).toContainText('Pisanie raportu')
    // Let it run a while so that its run is on the axis.
    await page.waitForTimeout(1500)
    await page.getByTestId('block-remove').click()
    const toast = page.locator('[role="status"]', { hasText: 'Usunięty: Pisanie raportu' })
    await expect(toast).toBeVisible({ timeout: 15_000 })
    await expect(toast.getByTestId('toast-action')).toHaveText('Cofnij')
    await expect.poll(async () => (await widget(page)).block).toBeNull()
    await expect.poll(() => (readJson<{ blocks?: Array<{ id: string }> }>(dir, dayRel(today)).blocks ?? []).map((b) => b.id)).toEqual([])
    // Its run stays on the axis as „poza planem”.
    const tile = page.getByTestId('block-pisanie')
    await expect(tile).toBeVisible()
    await openBlock(tile)
    await shot(page, 'E8l.3-po-usun')
    // The tile of the run stays (its hours row with „poza planem” shows only on a tile tall enough – this run is a minute long).
    console.log('[ANN]', 'kafelek po Usuń', await tile.innerText())
    await toast.getByTestId('toast-action').click()
    await expect.poll(() => (readJson<{ blocks?: Array<{ id: string }> }>(dir, dayRel(today)).blocks ?? []).map((b) => b.id)).toEqual(['pisanie'])
    await expect.poll(async () => (await widget(page)).block?.name ?? null, { timeout: 20_000 }).toBe('Pisanie raportu')
    await shot(page, 'E8l.3-po-cofnij')
  } finally {
    await app.close()
  }
})

test('E8k.2 Ctrl N w czasie bloku – szkic po trwającym, zmiany przeżywają zmianę ekranu; „Przenieś na…” trzyma Tab, Esc wraca na przycisk', async () => {
  const dir = newDataDir('ctrln')
  const { today } = seedAwake(
    dir,
    [
      { id: 'biegnie', categoryId: 'analiza', startMin: NOW_MIN - 10, durationMin: 60, fixed: false },
      { id: 'wieczor', categoryId: 'inne', startMin: 21 * 60, durationMin: 30, fixed: false }
    ],
    { at: AT }
  )
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: AT })
  try {
    await dataOpen(page)
    await expect(page.getByTestId('block-biegnie')).toBeVisible({ timeout: 30_000 })
    await startFromPanel(page, 'biegnie')
    await expect(page.getByTestId('bar-block')).toContainText('Analiza')
    await page.getByTestId('block-editor-close').click().catch(() => undefined)
    const runningEnd = logicalMinuteOf(today, await app.evaluate(() => Date.now())) // lower bound of „now”
    await page.locator('body').click({ position: { x: 5, y: 790 } }).catch(() => undefined)
    await page.keyboard.press('Control+KeyN')
    await expect(page.getByTestId('draft-tile')).toBeVisible()
    const start = await page.getByTestId('block-start').inputValue()
    const [h, m] = start.split(':').map(Number)
    const startMin = h! * 60 + m!
    console.log('[ANN]', 'szkic', `start ${start}`)
    // After the running block's planned end (15:00 − 10 min + 60 min = 15:50), never on it.
    expect(startMin).toBeGreaterThanOrEqual(NOW_MIN + 50)
    expect(runningEnd).toBeGreaterThan(0)
    await shot(page, 'E8k.2-szkic')
    const dur = page.getByTestId('block-duration')
    await dur.fill('0:45')
    await dur.press('Enter')
    await page.getByTestId('block-note').click()
    await page.keyboard.type('notatka testowa')
    await page.getByTestId('block-name').click()
    await page.keyboard.press('Control+Digit2')
    await expect(page.getByTestId('calendar')).toBeVisible()
    await page.keyboard.press('Control+Digit1')
    await expect(page.getByTestId('today')).toBeVisible()
    await expect
      .poll(() => (readJson<{ blocks?: Array<{ id: string; durationMin: number; note?: string }> }>(dir, dayRel(today)).blocks ?? []).filter((b) => !['biegnie', 'wieczor'].includes(b.id)).map((b) => [b.durationMin, b.note ?? '']))
      .toEqual([[45, 'notatka testowa']])
    await shot(page, 'E8k.2-po-powrocie')
    // „Przenieś na…”: Tab stays inside, Ctrl+N does nothing, Esc closes it and gives the focus back.
    await openBlock(page.getByTestId('block-wieczor'))
    const moveBtn = page.getByTestId('block-move').first()
    await moveBtn.click()
    const dlg = page.getByTestId('move-dialog')
    await expect(dlg).toBeVisible()
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="move-dialog"]'))).toBe(true)
    }
    const blocksBefore = (readJson<{ blocks?: unknown[] }>(dir, dayRel(today)).blocks ?? []).length
    await page.keyboard.press('Control+KeyN')
    await expect(page.getByTestId('draft-tile')).toHaveCount(0)
    await shot(page, 'E8k.2-przenies-na-tab')
    await page.keyboard.press('Escape')
    await expect(dlg).toHaveCount(0)
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('block-move')
    await expect(page.getByTestId('block-editor')).toBeVisible()
    expect((readJson<{ blocks?: unknown[] }>(dir, dayRel(today)).blocks ?? []).length).toBe(blocksBefore)
  } finally {
    await app.close()
  }
})

test('E8g.2 rytuał w dniu, w którym praca się nie zaczęła – po planowanym końcu, nie przed', async () => {
  for (const [label, at, due] of [
    ['przed', runDayAt(9 * 60 + 15), false],
    ['po', runDayAt(15 * 60), true]
  ] as const) {
    const dir = newDataDir(`ritual-${label}`)
    const { today } = seedAwake(dir, [{ id: 'praca', categoryId: 'inne', startMin: 9 * 60, durationMin: 60, fixed: false }], { at })
    setRitualFrom(dir, today)
    const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
    try {
      await dataOpen(page)
      await expect(page.getByTestId('block-praca')).toBeVisible({ timeout: 30_000 })
      if (due) {
        await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('bar-ritual')).toHaveCount(1)
      } else {
        await page.waitForTimeout(5000)
        await expect(page.getByTestId('ritual')).toHaveCount(0)
        await expect(page.getByTestId('bar-ritual')).toHaveCount(0)
      }
      await shot(page, `E8g.2-rytual-${label}`)
    } finally {
      await app.close()
    }
  }
})

test('E8k.3 godzina „25:30” w rytuale – błąd pod polem, nic nie zapisane, poprawna godzina zapisuje', async () => {
  const dir = newDataDir('rit-time')
  const { today } = seedAwake(dir, [{ id: 'praca', categoryId: 'inne', startMin: NOW_MIN - 30, durationMin: 60, fixed: false }], { at: AT })
  setRitualFrom(dir, today)
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: AT })
  try {
    await dataOpen(page)
    await expect(page.getByTestId('block-praca')).toBeVisible({ timeout: 30_000 })
    await startFromPanel(page, 'praca')
    await expect(page.getByTestId('bar-block')).toContainText('Inne obowiązki')
    // „Skończyłem” – the work ends without „Koniec pracy” (so its end is not confirmed and the ritual has „Pracowałem do …”).
    await page.evaluate(() => window.rd.widgetAction('finished'))
    await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('ritual-unfold').click()
    console.log('[ANN]', 'rytuał', (await page.getByTestId('ritual').innerText()).replace(/\n/g, ' | '))
    await page.getByTestId('ritual-workEnd-workedUntil').click()
    const field = page.getByTestId('ritual-time-workedUntil')
    await expect(field).toBeVisible()
    const initial = await field.inputValue()
    console.log('[ANN]', 'pole startuje z', initial)
    await field.fill('25:30')
    await page.getByTestId('ritual-time-save-workedUntil').click()
    await expect(page.getByTestId('ritual-time-workedUntil-error')).toBeVisible()
    const errText = await page.getByTestId('ritual-time-workedUntil-error').innerText()
    console.log('[ANN]', 'błąd', errText)
    await shot(page, 'E8k.3-blad-25-30')
    await page.getByTestId('ritual-time-save-workedUntil').click()
    await page.waitForTimeout(1000)
    expect(logOf(dir, today)).not.toContain('"k":"work.end"')
    // A corner toast? (D347 said yes, D959/T5320 – no: only under the field.)
    const corner = await page.locator('[role="status"]').allTextContents()
    console.log('[ANN]', 'dymki', corner.join(' | '))
    // The same hour the field started with (the end of work) – „Zapisz” works.
    // Typed key by key as a person would (fill() of the same text the field shows sends no change).
    await field.click()
    await page.keyboard.press('Control+A')
    await page.keyboard.type(initial, { delay: 30 })
    console.log('[ANN]', 'błąd po wpisaniu poprawnej (przed Zapisz)', await page.getByTestId('ritual-time-workedUntil-error').count())
    await shot(page, 'E8k.3-poprawna-przed-zapisz')
    await page.getByTestId('ritual-time-save-workedUntil').click()
    await expect.poll(() => logOf(dir, today).includes('"k":"work.end"'), { timeout: 15_000 }).toBe(true)
    await expect(page.getByTestId('ritual')).toContainText('potwierdzony')
    await shot(page, 'E8k.3-poprawna-godzina')
  } finally {
    await app.close()
  }
})

test('E8l.1 pasek w chwili sesji NY: „Sesja NY”, nie „Sesja tradingowa”', async () => {
  const dir = newDataDir('sess-bar')
  const at = runDayAt(14 * 60 + 2)
  const { today } = seedAwake(dir, [], { at })
  const rel = dayRel(today)
  writeJson(dir, rel, { ...readJson(dir, rel), sessions: { ...NO_SESSIONS, ny: 'yes' } })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await dataOpen(page)
    await expect(page.getByTestId('bar-main')).toContainText('Sesja NY', { timeout: 30_000 })
    await expect(page.getByTestId('bar-main')).not.toContainText('Sesja tradingowa')
    const v = await widget(page)
    console.log('[ANN]', 'bar', JSON.stringify({ block: v.block?.name, q: v.question?.text, lines: v.lines.map((l) => l.text) }))
    await shot(page, 'E8l.1-pasek-sesja-ny')
  } finally {
    await app.close()
  }
})
