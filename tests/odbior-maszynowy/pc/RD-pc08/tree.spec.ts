// KT1–KT5: the category tree (D510) in Settings, its lists in the block's panel, „Tydzień” and „Sprawy”, and Ctrl K.
import { expect, test, type Page } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { blk, NO_SESSIONS, plusDays, readJson, seedFolder, shot, write } from './helpers'

const AT = runDayAt(11 * 60)
const today = logicalDayOf(AT)

function seed(prefix: string) {
  return seedFolder(prefix, AT, {
    days: {
      [today]: {
        dayType: 'zwykly',
        wakeMin: 240,
        sessions: NO_SESSIONS,
        blocks: [
          blk('b1', 13 * 60, 60, 'analiza', { name: 'Analiza dnia' }),
          blk('drz', 14 * 60 + 30, 60, 'regeneracja', { variantId: 'drzemka' }),
          blk('rut', 17 * 60 + 30, 60, 'rutyny', { routine: 'poranek', name: 'Rutyna poranna' }),
          blk('own', 19 * 60, 60, 'analiza', { name: 'Własny', costs: { head: 7, emotions: 1, senses: 1, body: 0 } })
        ]
      },
      [plusDays(today, 1)]: { dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [] }
    },
    extra: (dir) => write(dir, 'routines/poranek.json', { schema: 1, id: 'poranek', name: 'Poranek', archived: false, normal: [{ id: 'a', name: 'Prysznic', min: 10 }], worse: [], costs: { head: 4, emotions: 0, senses: 1, body: 0 } })
  })
}

async function openSettings(page: Page) {
  await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
  await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('block-b1')).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('nav-settings').click()
  await expect(page.getByTestId('settings-categories')).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('settings-categories').scrollIntoViewIfNeeded()
}

const groupNames = (page: Page) => page.getByTestId('group-row').evaluateAll((rows) => rows.map((r) => (r.querySelector('[data-testid="group-name"]') as HTMLInputElement | null)?.value ?? ''))

test('KT1 + KT3 pięć kategorii z podkategoriami, „+ Kategoria” przed „Inne”, zmiana nazwy, „Inne” bez „Usuń”; „Usuń” z podkategoriami – okno, „Cofnij”', async () => {
  const { dir } = seed('kt1')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await openSettings(page)
      expect(await groupNames(page)).toEqual(['Praca', 'Nauka', 'Dom i opieka', 'Wolne', 'Inne'])
      await expect(page.getByTestId('settings-regen-ways')).toHaveCount(0)
      await expect(page.getByText('Sposoby regeneracji', { exact: true })).toHaveCount(0)
      // Every former category is a subcategory somewhere.
      const subs = await page.getByTestId('category-row').evaluateAll((r) => r.map((x) => x.getAttribute('data-category')))
      for (const c of ['analiza', 'nauka', 'inne', 'posilek', 'rutyny', 'prosby', 'regeneracja', 'projekty', 'journaling', 'sprawy', 'sesja']) expect(subs, c).toContain(c)
      await shot(page, 'KT1-1-kategorie')
      // „Inne” has no „Usuń”.
      const inne = page.locator('[data-testid="group-row"][data-group="g-inne"]')
      await expect(inne.getByTestId('group-remove')).toHaveCount(0)
      // A new category stands before „Inne”.
      await page.getByTestId('group-new').fill('Trading')
      await page.getByTestId('group-add').click()
      await expect.poll(() => groupNames(page)).toEqual(['Praca', 'Nauka', 'Dom i opieka', 'Wolne', 'Trading', 'Inne'])
      // Rename.
      const trading = page.getByTestId('group-row').nth(4)
      await trading.getByTestId('group-name').fill('Rynki')
      await trading.getByTestId('group-name').press('Enter')
      await expect.poll(() => groupNames(page)).toEqual(['Praca', 'Nauka', 'Dom i opieka', 'Wolne', 'Rynki', 'Inne'])
      await expect.poll(() => JSON.stringify(readJson(dir, 'rd.json'))).toContain('Rynki')
      await shot(page, 'KT1-2-nowa-kategoria')

      // KT3: „Usuń” of „Praca” (with subcategories) – the window, „Przenieś do …” Inne by default.
      const praca = page.getByTestId('group-row').nth(0)
      const pracaSubs = await praca.getByTestId('category-row').evaluateAll((r) => r.map((x) => x.getAttribute('data-category')))
      expect(pracaSubs.length).toBeGreaterThan(0)
      await praca.getByTestId('group-remove').click()
      const dlg = page.getByTestId('group-remove-dialog')
      await expect(dlg).toBeVisible()
      await expect(dlg).toContainText('Przenieś do …')
      await expect(dlg).toContainText('Usuń też podkategorie')
      await expect(page.getByTestId('group-move-to')).toHaveValue('g-inne')
      await shot(page, 'KT3-1-okno')
      await page.getByTestId('group-remove-confirm').click()
      await expect(dlg).toHaveCount(0)
      await expect.poll(() => groupNames(page)).toEqual(['Nauka', 'Dom i opieka', 'Wolne', 'Rynki', 'Inne'])
      for (const c of pracaSubs) await expect(page.locator(`[data-testid="group-row"][data-group="g-inne"] [data-category="${c}"]`)).toHaveCount(1)
      await shot(page, 'KT3-2-po-przeniesieniu')
      await page.getByRole('button', { name: 'Cofnij' }).last().click()
      await expect.poll(() => groupNames(page)).toEqual(['Praca', 'Nauka', 'Dom i opieka', 'Wolne', 'Rynki', 'Inne'])
      for (const c of pracaSubs) await expect(page.getByTestId('group-row').nth(0).locator(`[data-category="${c}"]`)).toHaveCount(1)
      // „Usuń też podkategorie”, then „Cofnij”.
      await page.getByTestId('group-row').nth(0).getByTestId('group-remove').click()
      await expect(dlg).toBeVisible()
      await dlg.getByRole('radio', { name: 'Usuń też podkategorie' }).click()
      await page.getByTestId('group-remove-confirm').click()
      await expect(dlg).toHaveCount(0)
      await expect.poll(() => groupNames(page)).toEqual(['Nauka', 'Dom i opieka', 'Wolne', 'Rynki', 'Inne'])
      for (const c of pracaSubs) await expect(page.locator(`[data-testid="category-row"][data-category="${c}"]`)).toHaveCount(0)
      await shot(page, 'KT3-3-usuniete-z-podkategoriami')
      await page.getByRole('button', { name: 'Cofnij' }).last().click()
      await expect.poll(() => groupNames(page)).toEqual(['Praca', 'Nauka', 'Dom i opieka', 'Wolne', 'Rynki', 'Inne'])
      for (const c of pracaSubs) await expect(page.getByTestId('group-row').nth(0).locator(`[data-category="${c}"]`)).toHaveCount(1)
      await shot(page, 'KT3-4-po-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KT2 + KT5 „więcej” przy podkategorii – kategoria, warianty, archiwum, koszt wariantu na kafelku; Ctrl K po wariancie, podkategorii, kategorii', async () => {
  const { dir } = seed('kt2')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: AT })
  try {
    await withMainLog(userData, async () => {
      const drzCost = page.getByTestId('block-drz-cost')
      await openSettings(page)
      await page.getByTestId('nav-today').click()
      await expect(drzCost).toHaveText(/^[−-]3 · [−-]1 · [−-]2 · [−-]3$/, { timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      // „od dziś” – the tile today shows the variant's new cost.
      await page.getByTestId('settings-from-mode').getByRole('radio', { name: 'od dziś' }).click()
      // Move „Journaling” to „Wolne” with its field „Kategoria”.
      const jr = page.locator('[data-testid="category-row"][data-category="journaling"]')
      await jr.getByTestId('category-more').click()
      await jr.getByTestId('category-group').selectOption({ label: 'Wolne' })
      await expect(page.locator('[data-testid="group-row"][data-group="g-wolne"] [data-category="journaling"]')).toHaveCount(1)
      // „Regeneracja”: the former ways of regeneration are its variants.
      const regen = page.locator('[data-testid="category-row"][data-category="regeneracja"]')
      await regen.getByTestId('category-more').click()
      const names = await regen.getByTestId('variant-name').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))
      for (const n of ['Cisza, koc obciążeniowy, ciepłe światło', 'Samotny spacer', 'Gorący prysznic', 'Leżenie, drzemka', 'Przerwa od ekranu', 'Gra, film']) expect(names).toContain(n)
      // „+ Wariant” Kąpiel – „koszt jak podkategoria” on; off – own numbers.
      await regen.getByTestId('variant-new').fill('Kąpiel')
      await regen.getByTestId('variant-add').click()
      const bath = regen.getByTestId('variant-row').filter({ has: page.locator('input[value="Kąpiel"]') })
      await expect(bath).toHaveCount(1)
      await expect(bath.getByTestId('variant-costs-same')).toHaveAttribute('aria-checked', 'true')
      await bath.getByTestId('variant-costs-same').click()
      await expect(bath.getByTestId('variant-costs-same')).toHaveAttribute('aria-checked', 'false')
      const bathHead = bath.getByLabel('Kąpiel: głowa')
      await expect(bathHead).toBeVisible()
      await bathHead.fill('-4')
      await bathHead.press('Enter')
      // Place.
      await bath.getByTestId('variant-place').selectOption({ index: 1 })
      // The variant „Leżenie, drzemka” – own cost changed: the tile of the block with it changes.
      const drz = regen.getByTestId('variant-row').filter({ has: page.locator('input[value="Leżenie, drzemka"]') })
      const drzHead = drz.getByLabel('Leżenie, drzemka: głowa')
      await drzHead.fill('-5')
      await drzHead.press('Enter')
      await shot(page, 'KT2-1-warianty')
      // „Usuń” a variant, „Pokaż archiwum”, „Przywróć”.
      const spacer = regen.getByTestId('variant-row').filter({ has: page.locator('input[value="Samotny spacer"]') })
      await spacer.getByTestId('variant-remove').click()
      await expect(regen.getByTestId('variant-row').filter({ has: page.locator('input[value="Samotny spacer"]') })).toHaveCount(0)
      await page.getByTestId('categories-archive-toggle').click()
      const archived = regen.getByTestId('variant-row').filter({ has: page.locator('input[value="Samotny spacer"]') })
      await expect(archived).toHaveCount(1)
      await expect(archived.getByTestId('variant-restore')).toHaveText('Przywróć')
      await shot(page, 'KT2-2-archiwum')
      await archived.getByTestId('variant-restore').click()
      await expect(regen.getByTestId('variant-row').filter({ has: page.locator('input[value="Samotny spacer"]') }).getByTestId('variant-remove')).toBeVisible()
      await page.getByTestId('nav-today').click()
      await expect(drzCost).toHaveText(/^[−-]5 · [−-]1 · [−-]2 · [−-]3$/, { timeout: 15_000 })
      await shot(page, 'KT2-3-kafelek-wariantu')

      // KT5: Ctrl K „Kąpiel” → Settings, the row of „Regeneracja” open and in view.
      const search = async (q: string, expectCategory: string) => {
        await page.getByTestId('nav-today').click()
        await page.keyboard.press('Control+k')
        await expect(page.getByTestId('search')).toBeVisible()
        await page.getByTestId('search-input').fill(q)
        const first = page.getByTestId('search-results').getByRole('option').first()
        await expect(first).toBeVisible()
        const label = (await first.textContent()) ?? ''
        await page.keyboard.press('Enter')
        await expect(page.getByTestId('settings-categories')).toBeVisible({ timeout: 15_000 })
        const row = page.locator(`[data-testid="category-row"][data-category="${expectCategory}"]`)
        await expect(row).toBeInViewport({ timeout: 10_000 })
        return { label, row }
      }
      const r1 = await search('Kąpiel', 'regeneracja')
      await expect(r1.row.getByTestId('variants')).toBeVisible()
      await expect(r1.row.locator('input[value="Kąpiel"]')).toBeInViewport()
      await shot(page, 'KT5-1-kapiel')
      const r2 = await search('Journaling', 'journaling')
      await shot(page, 'KT5-2-podkategoria')
      // A category's name: „Dom i opieka” – its row in view.
      await page.getByTestId('nav-today').click()
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('Dom i opieka')
      const opt = page.getByTestId('search-results').getByRole('option').first()
      await expect(opt).toBeVisible()
      const r3label = (await opt.textContent()) ?? ''
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('settings-categories')).toBeVisible({ timeout: 15_000 })
      await expect(page.locator('[data-testid="group-row"][data-group="g-dom"]').or(page.getByTestId('group-row').nth(2))).toBeInViewport()
      await shot(page, 'KT5-3-kategoria')
      test.info().annotations.push({ type: 'Ctrl K', description: JSON.stringify([r1.label, r2.label, r3label]) })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('KT4 jedna lista „Podkategoria” w panelu bloku, okienku „Tygodnia” i „Sprawach”; „+ Nowa…”; „Nowy wariant”; napisy „Jak …” w okienku kosztu', async () => {
  const { dir } = seed('kt4')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-b1')).toBeVisible({ timeout: 30_000 })
      const groupsOf = (sel: string) => page.getByTestId(sel).evaluate((s) => [...(s as HTMLSelectElement).querySelectorAll('optgroup')].map((g) => `${g.label}: ${[...g.querySelectorAll('option')].map((o) => o.textContent).join(', ')}`))
      const lastOf = (sel: string) => page.getByTestId(sel).evaluate((s) => { const o = (s as HTMLSelectElement).options; return o[o.length - 1]!.textContent })
      // The block's panel.
      await page.getByTestId('block-b1').click({ position: { x: 10, y: 20 } })
      await expect(page.getByTestId('block-category')).toBeVisible()
      const panel = await groupsOf('block-category')
      expect(await lastOf('block-category')).toBe('+ Nowa…')
      await shot(page, 'KT4-1-panel')
      // „+ Nowa…” – „Nowa podkategoria” with „Kategoria” = the block's (Praca).
      await page.getByTestId('block-category').selectOption({ label: '+ Nowa…' })
      await expect(page.getByTestId('new-category')).toBeVisible()
      await expect(page.getByTestId('new-category')).toContainText('Nowa podkategoria')
      const grp = await page.getByTestId('new-category-group').evaluate((s) => (s as HTMLSelectElement).selectedOptions[0]!.textContent)
      expect(grp).toBe('Praca')
      await shot(page, 'KT4-2-nowa-podkategoria')
      await page.getByTestId('new-thing-cancel').click()
      // „Nowy wariant” from the variant list of the regeneration block.
      await page.keyboard.press('Escape')
      await page.getByTestId('block-drz').click({ position: { x: 10, y: 20 } })
      await expect(page.getByTestId('block-variant')).toBeVisible()
      await page.getByTestId('block-variant').selectOption({ label: '+ Nowa…' })
      await expect(page.getByTestId('new-variant')).toBeVisible()
      await expect(page.getByTestId('new-variant-same')).toHaveAttribute('aria-checked', 'true')
      await expect(page.getByTestId('new-variant')).toContainText('koszt jak podkategoria')
      await shot(page, 'KT4-3-nowy-wariant')
      await page.getByTestId('new-thing-cancel').click()
      await page.keyboard.press('Escape')
      // The cost window's words by the kind of block.
      const label = async (id: string) => {
        await page.getByTestId(`block-${id}`).scrollIntoViewIfNeeded()
        await page.getByTestId(`block-${id}-cost`).click()
        const t = (await page.getByTestId('cost-pop-reset').textContent())!.trim()
        await page.keyboard.press('Escape')
        await expect(page.getByTestId('cost-pop')).toHaveCount(0)
        return t
      }
      expect(await label('b1')).toMatch(/^Jak podkategoria \(9·3·3·0\)$/)
      expect(await label('drz')).toMatch(/^Jak wariant \([−-]3·[−-]1·[−-]2·[−-]3\)$/)
      expect(await label('rut')).toMatch(/^Jak rutyna \(4·0·1·0\)$/)
      await page.getByTestId('block-rut-cost').click()
      await shot(page, 'KT4-4-jak-rutyna')
      await page.keyboard.press('Escape')
      // „Tydzień”: the small window of a new block – the same list.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const tomorrow = plusDays(today, 1)
      const col = page.getByTestId(`week-col-${tomorrow}`)
      await expect(col).toBeVisible({ timeout: 30_000 })
      const cb = (await col.boundingBox())!
      await page.mouse.click(cb.x + cb.width / 2, cb.y + 300)
      await expect(page.getByTestId('week-new-category')).toBeVisible()
      const week = await groupsOf('week-new-category')
      await shot(page, 'KT4-5-tydzien')
      await page.keyboard.press('Escape')
      // „Sprawy”: a task's list.
      await page.getByTestId('nav-requests').click()
      await page.getByTestId('case-new').click()
      await page.getByTestId('case-add-title').fill('Zadanie testowe')
      await page.getByTestId('case-add-save').click()
      const row = page.getByTestId('case-row').first()
      await expect(row).toBeVisible({ timeout: 15_000 })
      await row.getByTestId('case-expand').click()
      const cat = row.getByTestId('case-category')
      await expect(cat).toBeVisible({ timeout: 15_000 })
      const cases = await row.getByTestId('case-category').evaluate((s) => [...(s as HTMLSelectElement).querySelectorAll('optgroup')].map((g) => `${g.label}: ${[...g.querySelectorAll('option')].map((o) => o.textContent).join(', ')}`))
      await shot(page, 'KT4-6-sprawy')
      test.info().annotations.push({ type: 'listy', description: JSON.stringify({ panel, week, cases }) })
      const strip = (l: string[]) => l.map((x) => x.replace(/, \+ Nowa…$/, ''))
      expect(strip(week)).toEqual(strip(panel))
      expect(strip(cases)).toEqual(strip(panel))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
