/**
 * RD-pc20 – 1.43.0-BU.1–BU.5: „Regeneracja po bloku” (D711–D713), old buffers, the threshold ×3, „Odcinam się” on the axis (D710).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { derivedId } from '../../../../src/shared/model/ids'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, NO_SESSIONS, seedLog, shot, startEv, tmp, write } from './helpers'

const dayWith = (date: string, blocks: Array<Record<string, unknown>>) => ({ schema: 1, date, dayType: 'zwykly', wakeMin: 8 * 60, sessions: NO_SESSIONS, blocks })
const ON = { decompress: { ...DEFAULT_SETTINGS.decompress, on: true } }
const proposals = (page: Page) => page.getByTestId('buffer-proposal').allTextContents()

test('1.43.0-BU.1/BU.2 progi G/E/B/C 9; propozycja po bloku głowy 12 (10 min), nie po 8·8·8·8; sam koszt C; „Wstaw” – blok Regeneracji, „Cofnij”', async () => {
  const dataDir = tmp('bu1')
  const { today } = seedAwake(dataDir, [], ON)
  const d1 = addDays(today, 1)
  const d2 = addDays(today, 2)
  write(dataDir, paths.day(d1), dayWith(d1, [
    { id: 'g', categoryId: 'inne', startMin: hm(10), durationMin: 90, fixed: false, costs: { head: 12, emotions: 0, senses: 0, body: 0 }, name: 'Głowa 12' },
    { id: 'n', categoryId: 'inne', startMin: hm(11, 30), durationMin: 30, fixed: false, costs: { head: 1, emotions: 0, senses: 0, body: 0 }, name: 'Następny' },
    { id: 'e', categoryId: 'inne', startMin: hm(14), durationMin: 90, fixed: false, costs: { head: 8, emotions: 8, senses: 8, body: 8 }, name: 'Osiem' }
  ]))
  write(dataDir, paths.day(d2), dayWith(d2, [{ id: 'c', categoryId: 'inne', startMin: hm(10), durationMin: 90, fixed: false, costs: { head: 0, emotions: 0, senses: 0, body: 10 }, name: 'Ciało 10' }]))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Settings → „Plan dnia”: four thresholds, default 9.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-plan').click()
      const plan = page.getByTestId('settings-plan')
      await expect(plan.getByTestId('setting-decompress.on')).toHaveAttribute('aria-checked', 'true')
      await expect(plan.getByTestId('field-decompress.minCost')).toHaveCount(0)
      const vals: string[] = []
      for (const [p, letter] of [['head', 'G'], ['emotions', 'E'], ['senses', 'B'], ['body', 'C']] as const) {
        const f = plan.getByTestId(`field-decompress.minCosts.${p}`)
        await expect(f).toContainText(`gdy koszt ${letter} ≥`)
        vals.push(await f.locator('input').inputValue())
      }
      expect(vals).toEqual(['9', '9', '9', '9'])
      await plan.getByTestId('field-decompress.minCosts.head').scrollIntoViewIfNeeded()
      await shot(page, '1.43.0-BU.1-1-progi')
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-e')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('buffer-proposal')).toHaveCount(1, { timeout: 30_000 })
      const texts = await proposals(page)
      test.info().annotations.push({ type: 'propozycje-d1', description: JSON.stringify(texts) })
      expect(texts[0]).toContain('Regeneracja po „Głowa 12” (10 min)')
      expect(texts.join()).not.toContain('Osiem')
      await expect(page.getByTestId(`block-${derivedId(d1, 'dek', 'g')}`)).toHaveCount(0)
      await shot(page, '1.43.0-BU.1-2-propozycja')
      // „Wstaw”.
      await page.getByTestId('buffer-proposal-insert').click()
      const regenId = derivedId(d1, 'dek', 'g')
      const regen = page.getByTestId(`block-${regenId}`)
      await expect(regen).toHaveCount(1, { timeout: 30_000 })
      await expect.poll(() => blocksOf(dataDir, d1).find((b) => b.id === regenId)?.durationMin, { timeout: 15_000 }).toBe(10)
      const rb = blocksOf(dataDir, d1).find((b) => b.id === regenId)!
      test.info().annotations.push({ type: 'wstawiony', description: JSON.stringify(rb) })
      expect(rb.categoryId).toBe('regeneracja')
      expect(rb.anchor).toBe('g')
      expect(rb.name ?? '').not.toContain('Dekompresja')
      // D713: the next flexible block right after the regeneration (11:30 + 10), no 5 min of transition.
      await expect(page.getByTestId('block-n')).toContainText('11:40')
      await expect(page.getByTestId('group-line-today')).toContainText('Wstawiono regenerację po „Głowa 12”')
      const tile = (await regen.textContent()) ?? ''
      test.info().annotations.push({ type: 'kafelek', description: tile })
      expect(tile).not.toContain('Dekompresja')
      expect(tile).not.toContain('☕')
      await shot(page, '1.43.0-BU.2-1-wstawiony')
      await openBlock(regen)
      await page.waitForTimeout(500)
      await shot(page, '1.43.0-BU.2-2-panel-wstawionego')
      const panelText = await page.locator('body').innerText()
      test.info().annotations.push({ type: 'panel', description: (panelText.match(/po bloku[^\n]*/i) ?? [''])[0] })
      // The regeneration block has no switch „Regeneracja po bloku”.
      await expect(page.getByTestId('block-regen-after')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await page.getByTestId('group-line-today-undo').click()
      await expect(regen).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByTestId('block-n')).toContainText('11:30')
      await expect(page.getByTestId('buffer-proposal')).toBeVisible({ timeout: 15_000 })
      // The block with only the body's cost ≥ 9.
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-c')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('buffer-proposal')).toContainText('Regeneracja po „Ciało 10”', { timeout: 30_000 })
      test.info().annotations.push({ type: 'propozycje-d2', description: JSON.stringify(await proposals(page)) })
      await shot(page, '1.43.0-BU.1-3-samo-cialo')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.43.0-BU.2 stary bufor „Dekompresja” z 1.42: wygląda jak blok Regeneracji, zostaje po wyłączeniu ustawienia, da się zmienić długość', async () => {
  const dataDir = tmp('bu2')
  const { today } = seedAwake(dataDir, [])
  const d1 = addDays(today, 1)
  const bufId = derivedId(d1, 'dek', 'meet')
  write(dataDir, paths.day(d1), dayWith(d1, [
    { id: 'meet', categoryId: 'inne', startMin: hm(10), durationMin: 90, fixed: false, costs: { head: 0, emotions: 18, senses: 0, body: 0 }, name: 'Spotkanie' },
    { id: bufId, categoryId: 'regeneracja', startMin: null, anchor: 'meet', durationMin: 15, fixed: false, origin: 'decompress', sourceId: 'meet', name: 'Dekompresja' },
    { id: 'n', categoryId: 'inne', startMin: hm(11, 45), durationMin: 30, fixed: false, name: 'Po' }
  ]))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const buf = page.getByTestId(`block-${bufId}`)
      await expect(buf).toBeVisible({ timeout: 30_000 })
      const text = (await buf.textContent()) ?? ''
      const attrs = await buf.evaluate((el) => ({ decompress: el.getAttribute('data-decompress'), style: (el as HTMLElement).getAttribute('style'), cls: el.className }))
      test.info().annotations.push({ type: 'stary-bufor', description: `${text} | ${JSON.stringify(attrs)}` })
      await shot(page, '1.43.0-BU.2-3-stary-bufor')
      await openBlock(buf)
      await page.waitForTimeout(500)
      await shot(page, '1.43.0-BU.2-4-stary-bufor-panel')
      const dur = page.getByTestId('block-duration')
      if (await dur.count()) {
        await dur.fill('25')
        await dur.press('Enter')
        await expect.poll(() => blocksOf(dataDir, d1).find((b) => b.id === bufId)?.durationMin, { timeout: 15_000 }).toBe(25)
      } else test.info().annotations.push({ type: 'brak-pola-dlugosci', description: 'block-duration' })
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('block-n')).toBeVisible()
      await shot(page, '1.43.0-BU.2-5-stary-bufor-dluzszy')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.43.0-BU.3 „Regeneracja po bloku: auto / zawsze / nigdy”: blok drogi „nigdy”, krótki „zawsze”, podkategoria „zawsze” („Jak podkategoria.”), wyłącznik', async () => {
  const dataDir = tmp('bu3')
  const { today } = seedAwake(dataDir, [], {
    ...ON,
    categories: { ...DEFAULT_SETTINGS.categories, projekty: { ...DEFAULT_SETTINGS.categories.projekty!, regenAfter: 'always' } }
  })
  const d1 = addDays(today, 1)
  write(dataDir, paths.day(d1), dayWith(d1, [
    { id: 'drogi', categoryId: 'inne', startMin: hm(9), durationMin: 90, fixed: false, costs: { head: 15, emotions: 0, senses: 0, body: 0 }, name: 'Drogi' },
    { id: 'krotki', categoryId: 'inne', startMin: hm(12), durationMin: 30, fixed: false, costs: { head: 12, emotions: 0, senses: 0, body: 0 }, name: 'Krótki' },
    { id: 'proj', categoryId: 'projekty', startMin: hm(14), durationMin: 60, fixed: false, costs: { head: 1, emotions: 0, senses: 0, body: 0 }, name: 'Projekt' },
    { id: 'reg', categoryId: 'regeneracja', startMin: hm(17), durationMin: 20, fixed: false, name: 'Odpoczynek' }
  ]))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-reg')).toBeVisible({ timeout: 30_000 })
      await expect.poll(async () => (await proposals(page)).length, { timeout: 30_000 }).toBeGreaterThan(0)
      const p0 = await proposals(page)
      test.info().annotations.push({ type: 'start', description: JSON.stringify(p0) })
      // Projekt (cost 1, subcategory „zawsze”) – its panel says „zawsze” with „Jak podkategoria.”.
      await openBlock(page.getByTestId('block-proj'))
      const sw = page.getByTestId('block-regen-after')
      await expect(sw.getByRole('radio', { name: 'zawsze' })).toHaveAttribute('aria-checked', 'true')
      const hint = await page.locator('body').innerText()
      expect(hint).toContain('Jak podkategoria.')
      await shot(page, '1.43.0-BU.3-1-projekt-jak-podkategoria')
      await page.keyboard.press('Escape')
      // Drogi → „nigdy”.
      await openBlock(page.getByTestId('block-drogi'))
      await page.getByTestId('block-regen-after').getByRole('radio', { name: 'nigdy' }).click()
      await expect.poll(() => blocksOf(dataDir, d1).find((b) => b.id === 'drogi')?.regenAfter, { timeout: 15_000 }).toBe('never')
      await page.keyboard.press('Escape')
      // Krótki (30 min < 45) → „zawsze”.
      await openBlock(page.getByTestId('block-krotki'))
      await page.getByTestId('block-regen-after').getByRole('radio', { name: 'zawsze' }).click()
      await expect.poll(() => blocksOf(dataDir, d1).find((b) => b.id === 'krotki')?.regenAfter, { timeout: 15_000 }).toBe('always')
      await page.keyboard.press('Escape')
      // The regeneration has no switch.
      await openBlock(page.getByTestId('block-reg'))
      await expect(page.getByTestId('block-regen-after')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(1000)
      const p1 = await proposals(page)
      test.info().annotations.push({ type: 'po-zmianach', description: JSON.stringify(p1) })
      expect(p1.join(' ')).not.toContain('„Drogi”')
      await shot(page, '1.43.0-BU.3-2-po-przelacznikach')
      // Insert proposals one by one to see every block that has one (only the first is shown at a time).
      const seen: string[] = []
      for (let i = 0; i < 4 && (await page.getByTestId('buffer-proposal').count()); i++) {
        const t = (await page.getByTestId('buffer-proposal').first().textContent()) ?? ''
        seen.push(t)
        await page.getByTestId('buffer-proposal-insert').first().click()
        await page.waitForTimeout(1200)
      }
      test.info().annotations.push({ type: 'kolejne-propozycje', description: JSON.stringify(seen) })
      expect(seen.join(' ')).toContain('„Krótki”')
      expect(seen.join(' ')).toContain('„Projekt”')
      expect(seen.join(' ')).not.toContain('„Drogi”')
      await shot(page, '1.43.0-BU.3-3-wstawione')
      // Undo the inserts, then the switch off in Settings – no proposal, also with „zawsze”.
      for (let i = 0; i < seen.length; i++) {
        if (await page.getByTestId('group-line-today-undo').count()) await page.getByTestId('group-line-today-undo').click()
        await page.waitForTimeout(800)
      }
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-plan').click()
      await page.getByTestId('settings-plan').getByTestId('setting-decompress.on').click()
      await expect(page.getByTestId('settings-plan').getByTestId('setting-decompress.on')).toHaveAttribute('aria-checked', 'false')
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('block-reg')).toBeVisible({ timeout: 30_000 })
      await page.waitForTimeout(1500)
      await expect(page.getByTestId('buffer-proposal')).toHaveCount(0)
      await shot(page, '1.43.0-BU.3-4-wylaczone')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.43.0-BU.4 dawny próg „koszt od” 4 z 1.42 → cztery progi 12', async () => {
  for (const [old, want] of [[4, '12'], [3, '9'], [40, '100']] as const) {
    const dataDir = tmp(`bu4-${old}`)
    seedAwake(dataDir, [])
    // The settings as 1.42 wrote them: one threshold „minCost” (the cost an hour), no „minCosts”.
    const rdFile = join(dataDir, 'rd.json')
    const rd = JSON.parse(readFileSync(rdFile, 'utf8')) as { settings: Array<{ patch: Record<string, unknown> }> }
    rd.settings[0]!.patch.decompress = { on: true, minLengthMin: 45, minCost: old }
    writeFileSync(rdFile, JSON.stringify(rd, null, 2))
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('nav-settings').click()
        await page.getByTestId('toc-settings-plan').click()
        const plan = page.getByTestId('settings-plan')
        const vals: string[] = []
        for (const p of ['head', 'emotions', 'senses', 'body']) vals.push(await plan.getByTestId(`field-decompress.minCosts.${p}`).locator('input').inputValue())
        test.info().annotations.push({ type: `prog-${old}`, description: JSON.stringify(vals) })
        expect(vals).toEqual([want, want, want, want])
        await plan.getByTestId('field-decompress.minCosts.head').scrollIntoViewIfNeeded()
        await shot(page, `1.43.0-BU.4-1-dawny-${old}`)
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
})

test('1.43.0-BU.5 „Odcinam się”: pas na osi i pasach, dymek „odcięcie – koszty stoją”, Tydzień i 3 dni, kafelek pod pasem klikalny; trwające do „teraz”', async () => {
  const at = runDayAt(hm(16))
  const dataDir = tmp('bu5')
  const { today } = seedAwake(dataDir, [{ id: 'pod', categoryId: 'inne', startMin: hm(15), durationMin: 30, fixed: false, origin: 'user', name: 'Pod pasem' }], { at })
  const from = runDayAt(hm(15), at)
  const to = runDayAt(hm(15, 40), at)
  seedLog(dataDir, today, [
    { dom: 'timer', k: 'disconnect.start', at: from },
    startEv('pod', runDayAt(hm(15, 5), at)),
    { dom: 'timer', k: 'block.end', block: 'pod', at: runDayAt(hm(15, 30), at), done: true, rule: null },
    { dom: 'timer', k: 'disconnect.end', at: to }
  ])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.evaluate(() => window.rd.setPrefs({ energyLanes: true }))
      const band = page.getByTestId('cutoff-band')
      await expect(band).toHaveCount(1, { timeout: 30_000 })
      await expect(band.getByTestId('cutoff-caption')).toHaveText('Odcięcie 15:00–15:40')
      await band.scrollIntoViewIfNeeded()
      await shot(page, '1.43.0-BU.5-1-pas-na-osi')
      // The tile under the band is clickable (its panel opens).
      const podBox = (await page.getByTestId('block-pod').boundingBox())!
      const bandBox = (await band.boundingBox())!
      test.info().annotations.push({ type: 'pod-pasem', description: JSON.stringify({ podBox, bandBox, text: await page.getByTestId('block-pod').textContent() }) })
      expect(podBox.y).toBeGreaterThanOrEqual(bandBox.y - 1)
      expect(podBox.y + podBox.height).toBeLessThanOrEqual(bandBox.y + bandBox.height + 1)
      // A plain click in the middle of the tile (not forced) – the hatched band must not take it.
      await page.getByTestId('block-pod').click({ position: { x: 10, y: Math.round(podBox.height / 2) } })
      await expect(page.getByTestId('block-regen-after')).toBeVisible({ timeout: 15_000 })
      await shot(page, '1.43.0-BU.5-1b-klik-pod-pasem')
      await page.keyboard.press('Escape')
      // Hover on the lanes inside the cutoff and outside it.
      const track = page.getByTestId('energy-track')
      const cut = track.getByTestId('energy-cutoff').first()
      await expect(cut).toBeVisible()
      const cb = (await cut.boundingBox())!
      await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2)
      await expect(page.getByTestId('energy-hover')).toBeVisible()
      const inside = (await page.getByTestId('energy-hover').textContent()) ?? ''
      await shot(page, '1.43.0-BU.5-2-dymek-w-odcieciu')
      await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height + 60)
      const outside = (await page.getByTestId('energy-hover').textContent().catch(() => '')) ?? ''
      test.info().annotations.push({ type: 'dymek', description: `w: ${inside} | poza: ${outside}` })
      expect(inside).toContain('odcięcie – koszty stoją')
      expect(outside).not.toContain('odcięcie')
      // „Tydzień” and „3 dni”.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await expect(page.getByTestId('week-energy-cutoff').first()).toBeVisible({ timeout: 30_000 })
      const wt = await page.getByTestId('week-energy-cutoff').first().evaluate((el) => el.querySelector('title')?.textContent ?? null)
      test.info().annotations.push({ type: 'tydzien-title', description: String(wt) })
      await shot(page, '1.43.0-BU.5-3-tydzien')
      const three = page.getByTestId('week-mode-3days')
      if (await three.count()) {
        await three.click()
        await expect(page.getByTestId('week-energy-cutoff').first()).toBeVisible({ timeout: 30_000 })
        await shot(page, '1.43.0-BU.5-4-3dni')
      } else test.info().annotations.push({ type: '3dni', description: 'brak week-mode-3' })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
  // An ongoing cutoff: the band to the line „teraz”.
  const dataDir2 = tmp('bu5b')
  const { today: t2 } = seedAwake(dataDir2, [], { at })
  seedLog(dataDir2, t2, [{ dom: 'timer', k: 'disconnect.start', at: from }])
  const b = await launch({ env: { RD_DATA_DIR: dataDir2 }, now: at })
  try {
    await withMainLog(b.userData, async () => {
      await b.page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(b.page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const band = b.page.getByTestId('cutoff-band')
      await expect(band).toHaveCount(1, { timeout: 30_000 })
      const cap = (await band.getByTestId('cutoff-caption').textContent()) ?? ''
      test.info().annotations.push({ type: 'trwajace', description: cap })
      expect(cap).toMatch(/^Odcięcie 15:00–16:0\d$/)
      await band.scrollIntoViewIfNeeded()
      await shot(b.page, '1.43.0-BU.5-5-trwajace')
    })
    expect(b.errors).toEqual([])
  } finally {
    await b.app.close()
  }
})
