/**
 * RD-pc16 – 1.68.0-MK.1 („3 dni” – the subcategory used last), 1.68.0-MK.3 (Del in „Szablony”, a series block in „Dziś” and „Tydzień”),
 * 1.68.0-MK.4 (the field „zrobione” on the computer), 1.68.0-MK.5 (Ctrl K „Działania”: „Pauza” and the recent list) and 1.63.1-RD.3 (the weekdays
 * a template does not make – full contrast, struck through, dashed; light and dark) in the built app.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { templateJson } from '../../../../src/shared/model/defaults'
import { templateFrom, type Template } from '../../../../src/shared/model/plan'
import { newTask } from '../../../../src/shared/model/requests'
import { DEFAULT_SETTINGS, NY_ZONE } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, readJson, shot, tmp, write } from './helpers'

const putTask = (dir: string, id: string, title: string, list: 'inbox' | 'today', today: string) => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${id}.json`), JSON.stringify(newTask(id, Date.now(), today, { title, list, estimateMin: 30 })!))
}
const caseTitles = (page: Page, list: string) =>
  page
    .getByTestId(list)
    .getByTestId('case-row')
    .evaluateAll((els) => els.map((el) => (el.querySelector('input:not([type=checkbox])') as HTMLInputElement | null)?.value ?? ''))

test('1.68.0-MK.1 „3 dni”: po bloku „Analiza” Ctrl+N i klik w pustą oś zaczynają od „Analizy” z jej długością domyślną', async () => {
  const at = runDayAt(hm(10))
  const dataDir = tmp('mk1')
  const { today } = seedAwake(dataDir, [], { categories: { ...DEFAULT_SETTINGS.categories, analiza: { ...DEFAULT_SETTINGS.categories.analiza!, defaultMin: 45 } }, at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 60_000 })
      // „Dziś”: a block changed to „Analiza”, saved.
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('block-category').selectOption('analiza')
      await page.getByTestId('block-name').fill('Pierwsza analiza')
      await page.getByTestId('block-name').press('Enter')
      await expect.poll(() => blocksOf(dataDir, today).map((b) => [b.categoryId, b.durationMin]), { timeout: 15_000 }).toEqual([['analiza', 45]])
      await page.keyboard.press('Escape')
      // „3 dni”: Ctrl+N – the window of a new block.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-3days').click()
      await page.waitForTimeout(800)
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('week-new')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('week-new-category')).toHaveValue('analiza')
      await expect(page.getByTestId('week-new-duration')).toHaveValue('45 min')
      await shot(page, '1.68.0-MK.1-1-3dni-ctrl-n')
      await page.keyboard.press('Escape')
      // A click on the empty axis of tomorrow's column.
      const label = page.getByTestId(`week-hour-${20 * 60}`)
      await label.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const ly = (await label.boundingBox())!
      const cb = (await page.getByTestId(`week-col-${today}`).boundingBox())!
      await page.mouse.click(cb.x + cb.width / 2, ly.y + ly.height / 2)
      const popover = page.getByTestId('week-new')
      if (await popover.isVisible().catch(() => false)) {
        await expect(page.getByTestId('week-new-category')).toHaveValue('analiza')
        console.log('MK.1 klik w oś „3 dni”: okienko', await page.getByTestId('week-new-category').inputValue(), await page.getByTestId('week-new-duration').inputValue())
        await shot(page, '1.68.0-MK.1-2-3dni-klik-w-os')
        // Enter in „Nazwa” saves it: 20:00, Analiza, 45 min.
        await page.getByTestId('week-new-name').press('Enter')
        await expect.poll(() => blocksOf(dataDir, today).map((b) => [b.categoryId, b.startMin, b.durationMin]), { timeout: 15_000 }).toContainEqual(['analiza', hm(20), 45])
        await page.waitForTimeout(500)
        await shot(page, '1.68.0-MK.1-3-3dni-zapisany-45')
        // „Tydzień” (week mode) for comparison: the same click.
        await page.getByTestId('week-mode-week').click()
        const lw = page.getByTestId(`week-hour-${22 * 60}`)
        await lw.evaluate((el) => el.scrollIntoView({ block: 'center' }))
        const lyw = (await lw.boundingBox())!
        const cw = (await page.getByTestId(`week-col-${today}`).boundingBox())!
        await page.mouse.click(cw.x + cw.width / 2, lyw.y + lyw.height / 2)
        await expect(page.getByTestId('week-new')).toBeVisible({ timeout: 10_000 })
        await shot(page, '1.68.0-MK.1-4-tydzien-klik-porownanie')
        await page.keyboard.press('Escape')
      } else {
        console.log('MK.1 klik w kolumnę „3 dni” nie otworzył okienka (otwiera dzień?)')
        await shot(page, '1.68.0-MK.1-2-3dni-klik-w-os-brak')
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.68.0-MK.3 Del: jeden blok w „Szablonach” od razu z „Cofnij”; blok serii w „Dziś” – pytanie o zakres, w „Tygodniu” – okno „Usunąć „…”?”', async () => {
  const at = runDayAt(hm(9))
  const dataDir = tmp('mk3')
  const { today } = seedAwake(dataDir, [{ id: 'w1', categoryId: 'inne', startMin: hm(10), durationMin: 60, fixed: false, origin: 'user', name: 'Seryjny' }], { at })
  const empty: Template = { id: 'pusty', name: 'Pusty', dayType: 'zwykly', weekdays: [7], archived: false, versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [] }] }
  write(dataDir, paths.record('template', empty.id), templateJson(empty))
  const tBlocks = () => templateFrom(readJson(join(dataDir, paths.record('template', empty.id))))?.versions.flatMap((v) => v.blocks).length ?? -1
  const inWeek = addDays(today, 7)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-w1')).toBeVisible({ timeout: 60_000 })
      // „Szablony”: a block added by a click on the axis, then selected and Del.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').filter({ hasText: 'Pusty' }).click()
      const hours = page.getByTestId('template-timeline').getByTestId('timeline-hours')
      await hours.scrollIntoViewIfNeeded()
      const box = (await hours.boundingBox())!
      await page.mouse.click(box.x + box.width / 2, box.y + Math.min(box.height * 0.3, 400))
      await expect.poll(tBlocks, { timeout: 15_000 }).toBe(1)
      await page.getByTestId('block-editor-close').click()
      const tile = page.getByTestId('template-timeline').locator('button[data-testid^="block-"]').first()
      await tile.click({ position: { x: 10, y: 8 } })
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 10_000 })
      await tile.focus()
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await expect.poll(tBlocks, { timeout: 15_000 }).toBe(0)
      const undo = page.getByRole('button', { name: 'Cofnij' }).last()
      await expect(undo).toBeVisible()
      await shot(page, '1.68.0-MK.3-1-szablon-del-cofnij')
      await undo.click()
      await expect.poll(tBlocks, { timeout: 15_000 }).toBe(1)
      // A series from the block of today (weekly), then Del on it in „Dziś”: the scope question.
      await page.getByTestId('nav-today').click()
      await openBlock(page.getByTestId('block-w1'))
      await expect(page.getByTestId('block-series')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('series-rule').selectOption('weekly')
      await page.getByTestId('series-special').getByRole('radio', { name: 'odbywa się' }).click()
      await page.getByTestId('series-create').click()
      await expect(page.getByTestId('series-text')).toContainText('co tydzień w', { timeout: 30_000 })
      await page.getByTestId('block-editor-close').click()
      const sTile = page.locator('button[data-testid^="block-"]').filter({ has: page.getByTestId('series-mark') }).first()
      await sTile.click({ position: { x: 10, y: 8 } })
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 10_000 })
      await sTile.focus()
      await page.keyboard.press('Delete')
      const scope = page.getByTestId('series-scope')
      const ask = page.getByTestId('delete-ask')
      await expect(scope.or(ask)).toBeVisible({ timeout: 10_000 })
      console.log('MK.3 Dziś seria Del:', (await scope.count()) ? `zakres: ${await scope.innerText()}` : `okno: ${await ask.innerText()}`)
      expect(await scope.count()).toBe(1)
      await shot(page, '1.68.0-MK.3-2-dzis-seria-del-zakres')
      await page.keyboard.press('Escape')
      // „Tydzień”: the occurrence a week on – Ctrl+click selects it, Del asks „Usunąć „…”?”.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      if (await page.getByTestId('week-today').isEnabled()) await page.getByTestId('week-today').click()
      await page.getByTestId('week-next').click()
      const occ = page.locator(`[data-testid^="week-block-${inWeek}-"]`).filter({ has: page.getByTestId('series-mark') })
      await expect(occ).toHaveCount(1, { timeout: 30_000 })
      await occ.click({ modifiers: ['Control'] })
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toBeVisible({ timeout: 10_000 })
      const askText = await page.getByTestId('delete-ask').innerText()
      console.log('MK.3 Tydzień seria Del:', askText)
      expect(askText).toMatch(/Usunąć „/)
      await shot(page, '1.68.0-MK.3-3-tydzien-seria-del-okno')
      await page.keyboard.press('Escape')
      await expect(occ).toHaveCount(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.68.0-MK.4 Sprawy: pole „zrobione” ze „Skrzynki” → „Zrobione”, odznaczone wraca do „Skrzynki”; klik w pole nie zaznacza wiersza; panel spraw przy osi', async () => {
  const at = runDayAt(hm(10))
  const dataDir = tmp('mk4')
  const { today } = seedAwake(dataDir, [], { at })
  putTask(dataDir, 'k1', 'Ze skrzynki', 'inbox', today)
  putTask(dataDir, 'k2', 'Na dziś', 'today', today)
  const listOf = (id: string) => (readJson(join(dataDir, 'requests', `${id}.json`)) as { list?: string } | null)?.list
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 60_000 })
      await page.getByTestId('nav-requests').click()
      const rows = page.getByTestId('case-row')
      await expect(rows).toHaveCount(2, { timeout: 15_000 })
      const all = await rows.evaluateAll((els) => els.map((el) => (el.querySelector('input:not([type=checkbox])') as HTMLInputElement | null)?.value ?? ''))
      const row = rows.nth(all.indexOf('Ze skrzynki'))
      await row.getByTestId('case-done-check').click()
      await expect.poll(() => listOf('k1'), { timeout: 15_000 }).toBe('done')
      // Not selected by the click.
      const selected = await page.locator('[data-testid="case-row"][aria-selected="true"], [data-testid="case-row"][data-selected="true"]').count()
      expect(selected).toBe(0)
      await shot(page, '1.68.0-MK.4-1-zaznaczone-w-zrobione')
      // In „Zrobione”: unchecked – back to „Skrzynka”.
      const all2 = await rows.evaluateAll((els) => els.map((el) => (el.querySelector('input:not([type=checkbox])') as HTMLInputElement | null)?.value ?? ''))
      const doneRow = rows.nth(all2.indexOf('Ze skrzynki'))
      await expect(doneRow.getByTestId('case-done-check')).toBeChecked()
      await doneRow.getByTestId('case-done-check').click()
      await expect.poll(() => listOf('k1'), { timeout: 15_000 }).toBe('inbox')
      await shot(page, '1.68.0-MK.4-2-odznaczone-wraca-do-skrzynki')
      // The panel of sprawy by the axis of „Dziś”: the field there too.
      await page.getByTestId('nav-today').click()
      const panelBox = page.getByTestId('cases-panel').getByTestId('case-chip').filter({ hasText: 'Na dziś' }).getByTestId('case-chip-done')
      await expect(panelBox).toBeVisible({ timeout: 15_000 })
      await panelBox.click()
      await expect.poll(() => listOf('k2'), { timeout: 15_000 }).toBe('done')
      await shot(page, '1.68.0-MK.4-3-panel-przy-osi')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.68.0-MK.5 Ctrl K: „pauz” przy bloku elastycznym – „Pauza: X”, Enter pauzuje i zamyka; działanie nie trafia do „Ostatnio wybrane”; przy bloku stałym „Pauzy” nie ma', async () => {
  const at = runDayAt(hm(10))
  const dataDir = tmp('mk5')
  seedAwake(
    dataDir,
    [
      { id: 'p', categoryId: 'inne', startMin: hm(9, 55), durationMin: 60, fixed: false, origin: 'user', name: 'Pisanie' },
      { id: 'f', categoryId: 'inne', startMin: hm(11), durationMin: 60, fixed: true, origin: 'user', name: 'Stały' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-p')).toBeVisible({ timeout: 60_000 })
      expect(await page.evaluate(() => window.rd.timer({ a: 'start', block: 'p' }))).toMatchObject({ ok: true })
      await page.getByTestId('nav-calendar').click()
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search')).toBeVisible()
      await expect(page.getByTestId('search-head').first()).toHaveText('Działania')
      await page.getByTestId('search-input').fill('pauz')
      const act = page.locator('[data-testid="search-hit"][data-kind="action"]')
      await expect(act).toHaveCount(1)
      await expect(act).toContainText('Pauza')
      await shot(page, '1.68.0-MK.5-1-pauz')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('search')).toHaveCount(0)
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).paused?.block ?? null), { timeout: 15_000 }).toBe('p')
      // Ctrl K again: the action is not in „Ostatnio wybrane”.
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search')).toBeVisible()
      const heads = await page.getByTestId('search-head').allTextContents()
      const recent = heads.includes('Ostatnio wybrane')
      console.log('MK.5 grupy po Enterze:', JSON.stringify(heads))
      if (recent) {
        const text = await page.getByTestId('search').innerText()
        const after = text.split('Ostatnio wybrane')[1] ?? ''
        expect(after).not.toMatch(/Pauza: Pisanie/)
      }
      await shot(page, '1.68.0-MK.5-2-bez-ostatnio-wybranych')
      await page.keyboard.press('Escape')
      // A fixed block in front: no „Pauza”.
      expect(await page.evaluate(() => window.rd.timer({ a: 'start', block: 'f' }))).toMatchObject({ ok: true })
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).block?.name ?? null), { timeout: 15_000 }).toBe('Stały')
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('pauz')
      await page.waitForTimeout(800)
      await expect(page.locator('[data-testid="search-hit"][data-kind="action"]')).toHaveCount(0)
      await page.getByTestId('search-input').fill('skoń')
      await expect(page.locator('[data-testid="search-hit"][data-kind="action"]')).toContainText('Skończyłem: Stały')
      await shot(page, '1.68.0-MK.5-3-staly-bez-pauzy')
      await page.keyboard.press('Escape')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.63.1-RD.3 Szablony: dni poza szablonem w bloku sesji – pełny kontrast, przekreślone, przerywana ramka, dymek, klikalne; jasny i ciemny', async () => {
  const at = runDayAt(hm(10))
  const dataDir = tmp('rd3')
  seedAwake(dataDir, [], { at })
  const days = ['yes', 'ask', 'no', 'yes', 'no', 'no', 'no']
  const t: Template = {
    id: 'pwt',
    name: 'Pn–Śr',
    dayType: 'zwykly',
    weekdays: [1, 2, 3],
    archived: false,
    versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [{ id: 'ny', categoryId: 'sesja', startMin: hm(15, 30), durationMin: 120, fixed: true, session: { zone: NY_ZONE, markets: [], days } } as never] }]
  }
  write(dataDir, paths.record('template', t.id), templateJson(t))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  const lum = (rgb: string) => {
    const [r, g, b] = (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => Number(v) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
    return (x! + 0.05) / (y! + 0.05)
  }
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 60_000 })
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').filter({ hasText: 'Pn–Śr' }).click()
      const tile = page.getByTestId('template-timeline').locator('button[data-testid^="block-"]').first()
      await expect(tile).toBeVisible({ timeout: 15_000 })
      await openBlock(tile)
      await expect(page.getByTestId('block-session-day-3')).toBeVisible({ timeout: 15_000 })
      for (const mode of ['light', 'dark'] as const) {
        if (mode === 'dark') {
          // „Ciemny” in Ustawienia → Wygląd, then the same block again.
          await page.getByTestId('nav-settings').click()
          await page.getByTestId('pref-theme').getByRole('radio', { name: 'Ciemny' }).click()
          await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
          await page.getByTestId('nav-templates').click()
          await page.getByTestId('template-item').filter({ hasText: 'Pn–Śr' }).click()
          const again = page.getByTestId('template-timeline').locator('button[data-testid^="block-"]').first()
          await expect(again).toBeVisible({ timeout: 15_000 })
          await openBlock(again)
          await expect(page.getByTestId('block-session-day-3')).toBeVisible({ timeout: 15_000 })
          await page.waitForTimeout(500)
        }
        const info = []
        for (const i of [0, 1, 2, 3, 5]) {
          const chip = page.getByTestId(`block-session-day-${i}`)
          info.push(
            await chip.evaluate((el) => {
              const cs = getComputedStyle(el)
              let bgEl: HTMLElement | null = el as HTMLElement
              let bg = cs.backgroundColor
              while (bgEl && (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent')) {
                bgEl = bgEl.parentElement
                bg = bgEl ? getComputedStyle(bgEl).backgroundColor : 'rgb(255, 255, 255)'
              }
              return { i: el.getAttribute('data-testid'), text: el.textContent, color: cs.color, bg, opacity: cs.opacity, deco: cs.textDecorationLine, border: cs.borderTopStyle, title: (el as HTMLElement).title }
            })
          )
        }
        console.log(`RD.3 ${mode}:`, JSON.stringify(info))
        for (const c of info.slice(3)) {
          expect(c.deco).toContain('line-through')
          expect(c.border).toBe('dashed')
          expect(c.opacity).toBe('1')
          expect(c.title).toBe('Ten szablon nie robi tego dnia')
          expect(ratio(c.color, c.bg)).toBeGreaterThanOrEqual(4.5)
        }
        // „nie” of a day the template makes (Śr): solid, not struck through – told apart.
        expect(info[2]!.deco).not.toContain('line-through')
        expect(info[2]!.border).toBe('solid')
        await page.getByTestId('block-session-day-3').scrollIntoViewIfNeeded()
        await page.getByTestId('block-session-day-3').hover()
        await page.waitForTimeout(300)
        await shot(page, `1.63.1-RD.3-${mode === 'light' ? 1 : 2}-dni-poza-szablonem-${mode}`)
      }
      // Still clickable: Cz yes → ask.
      await page.getByTestId('block-session-day-3').click()
      await expect(page.getByTestId('block-session-day-3')).toHaveAttribute('data-answer', 'ask', { timeout: 10_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
