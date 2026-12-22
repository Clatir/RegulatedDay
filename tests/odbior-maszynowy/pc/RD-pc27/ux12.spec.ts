// RD-pc27 UX12.1–UX12.6: the desktop bar's row of a block of work, „Dalej?” without doubles, „<akcja> · Cofnij”, the cost with
// „Potwierdź · Anuluj”, the hint of „×” and the grip ⠿, a running request „Prośba: <osoba>”.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { logicalDayOf, logicalMinuteOf } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, settledBarBounds, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot, tmp } from './helpers'

const rowOf = (page: Page) =>
  page.getByTestId('bar-buttons').evaluate((el) =>
    [...el.querySelectorAll('button')].map((b) => ({ id: b.getAttribute('data-testid'), text: b.textContent, top: Math.round(b.getBoundingClientRect().top), right: Math.round(b.getBoundingClientRect().right) }))
  )

const barBounds = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Regulated Day – pasek')!.getBounds())

/** Every event of the day (all computers' files). */
function events(dataDir: string, day: string): Array<Record<string, unknown>> {
  const dir = join(dataDir, 'log', day.slice(0, 4), day)
  let names: string[] = []
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.jsonl'))
  } catch {
    return []
  }
  return names.flatMap((n) =>
    readFileSync(join(dir, n), 'utf8')
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as Record<string, unknown>)
  )
}

/** A day with a short-named block of work 70 min from now; the app's clock at 15:00 of the logical day. */
function seedNext(name = 'Nauka') {
  const now = runDayAt()
  const nowMin = logicalMinuteOf(logicalDayOf(now), now)
  const dataDir = tmp('ux12')
  const planned = Math.ceil((nowMin + 70) / 5) * 5
  const { today } = seedAwake(dataDir, [{ id: 'n', categoryId: 'analiza', name, startMin: planned, durationMin: 60, fixed: false, origin: 'user' }], { at: now })
  return { now, dataDir, today, planned }
}

test('UX12.1 wiersz bloku pracy w jednym wierszu; „⋯”; w nocy „Prośba ▸” w wierszu', async () => {
  const { now, dataDir } = seedNext()
  const { app, page: main, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      const page = await viewPage(app, 'bar')
      await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'pc27-row', categoryId: 'inne', durationMin: 30 }))
      await expect(page.getByTestId('bar-next')).toContainText('Dalej: Nauka', { timeout: 30_000 })
      await settledBarBounds(app)
      const row = await rowOf(page)
      await shot(page, 'UX12.1-01-pasek-pulpitu-wiersz')
      // D960 („Koniec pracy” → „⋯”), D1040 („Zaparkuj”), D666 („Skończyłem: <nazwa>”).
      expect(row.map((b) => b.id)).toEqual(['bar-next', 'bar-pause', 'bar-park', 'bar-extend', 'bar-finished', 'bar-quick', 'bar-group-more'])
      // D673: with two names („Dalej: <nazwa>”, „Skończyłem: <nazwa>”) the row may take a second line – at most two, names whole.
      test.info().annotations.push({ type: 'row', description: JSON.stringify(row) })
      expect(new Set(row.map((b) => b.top)).size, `wiersz w więcej niż dwóch liniach: ${JSON.stringify(row)}`).toBeLessThanOrEqual(2)
      for (const id of ['bar-next', 'bar-finished']) {
        const whole = await page.getByTestId(id).evaluate((b) => {
          const s = b.querySelector('span')!
          return s.scrollWidth <= s.clientWidth + 1
        })
        expect(whole, id).toBe(true)
      }
      expect(await page.getByTestId('bar-buttons').evaluate((el) => el.getBoundingClientRect().bottom <= window.innerHeight + 1)).toBe(true)
      const corner = await page.getByTestId('bar-corner').evaluate((el) => el.getBoundingClientRect().left)
      for (const b of row) expect(b.right, b.id ?? '').toBeLessThanOrEqual(Math.round(corner))
      const name = await page.getByTestId('bar-block').evaluate((el) => el.getBoundingClientRect().right)
      expect(name).toBeLessThanOrEqual(Math.round(corner) + 1)
      // „⋯”: the signals at its top (D1070), then „Odcinam się”, „Prośba ▸”, „Ocena puli ▸”; „Kończę pracę na dziś” (D960).
      await page.getByTestId('bar-group-more').click()
      await expect(page.getByTestId('bar-more-actions')).toBeVisible()
      const more = await page.getByTestId('bar-more-actions').evaluate((el) => [...el.querySelectorAll('button')].map((b) => b.textContent))
      await settledBarBounds(app)
      await shot(page, 'UX12.1-02-menu-wiecej')
      expect(more.slice(0, 7)).toEqual(['okulary', 'zatyczki', 'więcej bujania', 'drażnią pytania', 'Odcinam się', 'Prośba ▸', 'Ocena puli ▸'])
      await expect(page.getByTestId('bar-end-work')).toContainText('Kończę pracę na dziś')
      test.info().annotations.push({ type: 'more', description: JSON.stringify(more) })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
  // The night: the day after has its wake at 12:00 (seedAwake) – at 05:00 of it the night's quiet holds.
  const nightNow = runDayAt(29 * 60)
  const dir2 = tmp('ux12-night')
  seedAwake(dir2, [], { at: runDayAt() })
  const b = await launch({ env: { RD_DATA_DIR: dir2 }, now: nightNow })
  try {
    await withMainLog(b.userData, async () => {
      await expect.poll(() => b.page.evaluate(async () => (await window.rd.widget()).night), { timeout: 30_000 }).toBe(true)
      await b.page.evaluate(() => window.rd.timer({ a: 'startNew', block: 'pc27-night', categoryId: 'inne', durationMin: 30 }))
      const page = await viewPage(b.app, 'bar')
      await expect(page.getByTestId('bar-block')).toContainText('Inne obowiązki', { timeout: 30_000 })
      await settledBarBounds(b.app)
      const row = await rowOf(page)
      await shot(page, 'UX12.1-03-noc-prosba-w-wierszu')
      expect(row.map((x) => x.id)).toContain('bar-group-request')
      expect(row.map((x) => x.id)).not.toContain('bar-group-more')
      expect(new Set(row.map((x) => x.top)).size).toBe(1)
    })
    expect(b.errors).toEqual([])
  } finally {
    await b.app.close()
  }
})

test('UX12.2 „Dalej?” po planowanym końcu – „Dalej” i „Przedłuż” tylko w pytaniu; koszt „Przedłuż” zostaje', async () => {
  const { now, dataDir } = seedNext()
  const { app, page: main, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      const page = await viewPage(app, 'bar')
      // A block of 1 min: its planned end passes while the test waits.
      const r = await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'pc27-q', categoryId: 'inne', durationMin: 1 }))
      test.info().annotations.push({ type: 'start', description: JSON.stringify(r) })
      await expect(page.getByTestId('bar-block')).toContainText('Inne obowiązki', { timeout: 15_000 })
      await expect(page.getByTestId('bar-question')).toBeVisible({ timeout: 150_000 })
      await settledBarBounds(app)
      await shot(page, 'UX12.2-01-dalej-pytanie')
      await expect(page.getByTestId('bar-q-next')).toContainText('Dalej: Nauka')
      await expect(page.getByTestId('bar-question').getByRole('button', { name: 'Przedłuż' })).toBeVisible()
      const ids = (await rowOf(page)).map((b) => b.id)
      test.info().annotations.push({ type: 'row', description: JSON.stringify(ids) })
      expect(ids).not.toContain('bar-next')
      expect(ids).not.toContain('bar-extend')
      expect(ids).toContain('bar-pause')
      expect(ids).toContain('bar-quick')
      expect(ids).toContain('bar-group-more')
      // Only one „Dalej” and one „Przedłuż” on the whole bar.
      expect(await page.locator('button', { hasText: /^Dalej/ }).count()).toBe(1)
      expect(await page.locator('button', { hasText: /^Przedłuż/ }).count()).toBe(1)
      // A boundary approved at now – „Przedłuż” then costs: the cost stands in the row with „Anuluj”.
      const day = logicalDayOf(now)
      const appNow = await main.evaluate(() => Date.now())
      await main.evaluate((x) => window.rd.logEvents([{ k: 'boundary.approve', day: x.day, boundary: x.boundary, auto: false }]), { day, boundary: Math.round(appNow / 60_000) * 60_000 })
      await page.waitForTimeout(1_500)
      await page.getByTestId('bar-question').getByRole('button', { name: 'Przedłuż' }).click()
      await settledBarBounds(app)
      await shot(page, 'UX12.2-01b-przedluz-dlugosci')
      await page.locator('[data-testid^="bar-extend-"]').filter({ hasText: /^\+15 min$/ }).first().click()
      const confirm = page.getByTestId('bar-extend-confirm')
      await expect(confirm).toBeVisible({ timeout: 10_000 })
      await settledBarBounds(app)
      await shot(page, 'UX12.2-02-koszt-przedluz')
      await expect(confirm).toContainText('Przedłuż')
      await expect(confirm).toContainText('puli')
      await expect(page.getByTestId('bar-extend-cancel')).toBeVisible()
      await page.getByTestId('bar-extend-cancel').click()
      await expect(confirm).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX12.3 „Skończono: … · Cofnij” po „Dalej”, „Cofnij” – blok biegnie dalej, następny się nie zaczął; linia znika po ok. 10 s; sygnał „Sygnał: … · Cofnij”', async () => {
  const { now, dataDir, today } = seedNext()
  const { app, page: main, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      const page = await viewPage(app, 'bar')
      await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'pc27-undo', categoryId: 'inne', durationMin: 60 }))
      await expect(page.getByTestId('bar-next')).toContainText('Dalej: Nauka', { timeout: 30_000 })
      await page.getByTestId('bar-next').click()
      const line = page.locator('[data-testid^="bar-line-clickUndo:next:"]')
      await expect(line).toContainText('Skończono: Inne obowiązki', { timeout: 5_000 })
      await expect(line).toContainText('Cofnij')
      await settledBarBounds(app)
      await shot(page, 'UX12.3-01-skonczono-cofnij')
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).block?.name ?? null)).not.toBe('Inne obowiązki')
      await page.getByTestId('bar-act-clickUndo-undo').click()
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).block?.name ?? null), { timeout: 5_000 }).toBe('Inne obowiązki')
      await expect(line).toHaveCount(0)
      // The next block did not start: its start is not in the log (or is taken back), and „Dalej: Nauka” is offered again.
      await expect(page.getByTestId('bar-next')).toContainText('Dalej: Nauka')
      const evs = events(dataDir, today)
      const undone = new Set(evs.filter((e) => e.k === 'undo').map((e) => e.target as string))
      const startsN = evs.filter((e) => e.k === 'block.start' && e.block === 'n' && !undone.has(e.id as string))
      const endsUndo = evs.filter((e) => e.k === 'block.end' && e.block === 'pc27-undo' && !undone.has(e.id as string))
      expect(startsN).toEqual([])
      expect(endsUndo).toEqual([])
      await shot(page, 'UX12.3-02-po-cofnij')
      // A second „Dalej”: the line goes away by itself after about 10 s.
      await page.getByTestId('bar-next').click()
      await expect(line).toBeVisible({ timeout: 5_000 })
      const t0 = Date.now()
      await expect(line).toHaveCount(0, { timeout: 25_000 })
      const held = (Date.now() - t0) / 1000
      test.info().annotations.push({ type: 'held-s', description: String(held) })
      expect(held).toBeGreaterThan(6)
      expect(held).toBeLessThan(14)
      // A signal from „⋯”: „Sygnał: okulary · Cofnij”; „Cofnij” writes the undo of the signal (not counted in the energy).
      await page.getByTestId('bar-group-more').click()
      await page.getByTestId('bar-signal-glasses').click()
      const sig = page.locator('[data-testid^="bar-line-clickUndo:signal:"]')
      await expect(sig).toContainText('Sygnał: okulary', { timeout: 5_000 })
      await settledBarBounds(app)
      await shot(page, 'UX12.3-03-sygnal-cofnij')
      await page.getByTestId('bar-act-clickUndo-undo').click()
      await expect(sig).toHaveCount(0, { timeout: 5_000 })
      await expect
        .poll(() => {
          const e = events(dataDir, today)
          const signals = e.filter((x) => x.k === 'energy.signal' || x.k === 'signal' || String(x.k).includes('signal'))
          const undos = new Set(e.filter((x) => x.k === 'undo').map((x) => x.target as string))
          return signals.length > 0 && signals.every((s) => undos.has(s.id as string))
        }, { timeout: 10_000 })
        .toBe(true)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX12.4 „Dalej” do bloku za granicą – „Potwierdź · Anuluj”; „Anuluj” nic nie zaczyna, „Potwierdź” – linia „Cofnij” mówi o starcie', async () => {
  for (const choice of ['cancel', 'confirm'] as const) {
    const { now, dataDir, today } = seedNext()
    const { app, page: main, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
    try {
      await withMainLog(userData, async () => {
        await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
        const page = await viewPage(app, 'bar')
        // The boundary approved 10 min before now: „Nauka” lies beyond it.
        await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'pc27-cost', categoryId: 'inne', durationMin: 60 }))
        await expect(page.getByTestId('bar-next')).toContainText('Dalej: Nauka', { timeout: 30_000 })
        await main.evaluate((x) => window.rd.logEvents([{ k: 'boundary.approve', day: x.day, boundary: x.boundary, auto: false }]), { day: today, boundary: Math.round((now + 5 * 60_000) / 60_000) * 60_000 })
        await page.waitForTimeout(1_500)
        await page.getByTestId('bar-next').click()
        const confirm = page.getByTestId('bar-start-confirm')
        const pending = page.locator('[data-testid="bar-start-confirm"], [data-testid="bar-pending"]')
        await expect(pending.first()).toBeVisible({ timeout: 10_000 })
        // The cost waits 10 s for its second click; a click within 0.5 s of the first is the same click (C8) – a person's second click comes later.
        if (choice === 'confirm') {
          await page.waitForTimeout(1_500)
          const t0 = Date.now()
          await confirm.click()
          test.info().annotations.push({ type: 'confirm-after-ms', description: String(Date.now() - t0) })
        }
        await settledBarBounds(app)
        await shot(page, `UX12.4-01-koszt-${choice}`)
        const text = await page.locator('body').innerText()
        test.info().annotations.push({ type: `bar-${choice}`, description: text })
        if (choice === 'cancel') {
          expect(text).toContain('Potwierdź')
          expect(text).toContain('Anuluj')
        }
        if (choice === 'cancel') {
          const cancel = page.locator('[data-testid="bar-start-cancel"], [data-testid="bar-cancel"]').first()
          await cancel.click()
          await expect(pending).toHaveCount(0, { timeout: 5_000 })
          // Nothing started.
          await page.waitForTimeout(1_500)
          const evs = events(dataDir, today)
          expect(evs.filter((e) => e.k === 'block.start' && e.block === 'n')).toEqual([])
          expect(await main.evaluate(async () => (await window.rd.widget()).block?.name ?? null)).not.toBe('Nauka')
          await settledBarBounds(app)
          await shot(page, 'UX12.4-02-po-anuluj')
        } else {
          await page.waitForTimeout(2_000)
          await shot(page, 'UX12.4-02b-po-potwierdz-chwila')
          test.info().annotations.push({ type: 'events', description: JSON.stringify(events(dataDir, today).map((e) => [e.k, e.block, e.id])) })
          await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).block?.name ?? null), { timeout: 10_000 }).toBe('Nauka')
          const line = page.locator('[data-testid^="bar-line-clickUndo:next:"]')
          await expect(line).toContainText('zaczęto: Nauka', { timeout: 5_000 })
          await settledBarBounds(app)
          await shot(page, 'UX12.4-03-po-potwierdz')
        }
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
})

test('UX12.5 podpowiedź „×” w samym pasku bez zmiany wysokości; uchwyt ⠿ widoczny bez najechania', async () => {
  const { now, dataDir } = seedNext()
  const { app, page: main, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      const page = await viewPage(app, 'bar')
      await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'pc27-hint', categoryId: 'inne', durationMin: 60 }))
      await expect(page.getByTestId('bar-next')).toBeVisible({ timeout: 30_000 })
      const before = await settledBarBounds(app)
      const grip = page.getByTestId('bar-drag')
      await expect(grip).toBeVisible()
      const gripIdle = await grip.evaluate((el) => ({ color: getComputedStyle(el).color, opacity: getComputedStyle(el).opacity, text: el.textContent }))
      await shot(page, 'UX12.5-01-uchwyt-bez-najechania')
      const close = page.getByTestId('bar-close')
      expect(await close.getAttribute('title')).toBeNull()
      await close.hover()
      const hint = page.getByTestId('bar-hint')
      await expect(hint).toBeVisible()
      await expect(hint).toHaveText('Schowaj pasek pulpitu (z Shift – zakończ aplikację)')
      await page.waitForTimeout(500)
      const after = await barBounds(app)
      expect(after.height).toBe(before.height)
      expect(app.windows().filter((w) => !w.isClosed()).length).toBeGreaterThan(0)
      await shot(page, 'UX12.5-02-podpowiedz-x')
      await grip.hover()
      const gripHover = await grip.evaluate((el) => ({ color: getComputedStyle(el).color, opacity: getComputedStyle(el).opacity }))
      await shot(page, 'UX12.5-03-uchwyt-najechany')
      test.info().annotations.push({ type: 'grip', description: JSON.stringify({ gripIdle, gripHover, before, after }) })
      expect(gripIdle.opacity).toBe('1')
      writeFileSync(join(process.cwd(), 'test-results/odbior-maszynowy/RD-pc27/UX12.5-grip.json'), JSON.stringify({ gripIdle, gripHover, before, after }, null, 2))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX12.6 „⋯” → „Prośba ▸” → „Zrobione teraz: Mama” – „Prośba: Mama · 0:0x · Koniec” w miejscu bloku', async () => {
  const { now, dataDir } = seedNext()
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), people: [{ id: 'mama', name: 'Mama', archived: false }] }, null, 2))
  const { app, page: main, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => main.evaluate(async () => (await window.rd.widget()).day), { timeout: 30_000 }).not.toBeNull()
      const page = await viewPage(app, 'bar')
      await main.evaluate(() => window.rd.timer({ a: 'startNew', block: 'pc27-req', categoryId: 'inne', durationMin: 60 }))
      await expect(page.getByTestId('bar-block')).toContainText('Inne obowiązki', { timeout: 30_000 })
      await page.getByTestId('bar-group-more').click()
      await page.getByTestId('bar-group-request').click()
      await expect(page.getByTestId('bar-request-group')).toContainText('Zrobione teraz:')
      await settledBarBounds(app)
      await shot(page, 'UX12.6-01-prosba-menu')
      await page.getByTestId('bar-request-now-mama').click()
      const req = page.getByTestId('bar-request')
      await expect(req).toContainText('Prośba: Mama · 0:0', { timeout: 10_000 })
      await expect(req).not.toContainText('Zrobione teraz')
      await expect(page.getByTestId('bar-request-end')).toContainText('Koniec')
      await expect(page.getByTestId('bar-block')).toHaveCount(0)
      await settledBarBounds(app)
      await shot(page, 'UX12.6-02-prosba-trwa')
      await page.getByTestId('bar-request-end').click()
      await expect(req).toHaveCount(0)
      await expect(page.getByTestId('bar-block')).toContainText('Inne obowiązki', { timeout: 10_000 })
      await shot(page, 'UX12.6-03-po-koniec')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
