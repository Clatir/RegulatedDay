/**
 * RD-pc16 – 1.69.0-SS.1 (one switch „Zaczyna i kończy się sam” everywhere), 1.69.0-SS.2 („nie”: no start by itself; a running block – the end only)
 * and 1.69.0-SS.3 (the settings of 1.64–1.68 read as one switch) in the built app.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, events, hm, readJson, shot, tmp } from './helpers'

const OLD_NAMES = /Kończy się sam|Zaczyna się sam/
const checked = async (group: Locator) => (await group.locator('[role="radio"][aria-checked="true"]').textContent())?.trim()
const optionTexts = async (group: Locator) => (await group.locator('[role="radio"]').allTextContents()).map((t) => t.trim())

async function blockPanel(page: Page, id: string): Promise<Locator> {
  await page.keyboard.press('Escape')
  const tile = page.getByTestId(`block-${id}`)
  await tile.scrollIntoViewIfNeeded()
  await openBlock(tile)
  const editor = page.getByTestId('block-editor')
  await expect(editor).toBeVisible({ timeout: 15_000 })
  await expect(editor.getByTestId('block-auto-start-field')).toBeVisible()
  return editor
}

test('1.69.0-SS.1 jeden przełącznik „Zaczyna i kończy się sam”: panel bloku „Dziś”, menu grupowe, Ustawienia → Kategorie, „Nowa podkategoria”, Szablony, F1, Ctrl K', async () => {
  test.setTimeout(600_000)
  const at = runDayAt(hm(15))
  const dataDir = tmp('ss1')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'inne', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', name: 'Blok A' },
      { id: 'b', categoryId: 'inne', startMin: hm(17), durationMin: 30, fixed: false, origin: 'user', name: 'Blok B' },
      { id: 's', categoryId: 'sesja', startMin: hm(18), durationMin: 60, fixed: true, origin: 'user', name: 'Sesja' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 60_000 })
      // „Dziś” – the block's panel.
      let editor = await blockPanel(page, 'a')
      const field = editor.getByTestId('block-auto-start-field')
      await expect(field).toContainText('Zaczyna i kończy się sam')
      expect(await optionTexts(editor.getByTestId('block-auto-start'))).toEqual(['jak podkategoria', 'tak', 'nie'])
      expect(await checked(editor.getByTestId('block-auto-start'))).toBe('jak podkategoria')
      await expect(field).toContainText('Jak podkategoria:')
      expect(await editor.innerText()).not.toMatch(OLD_NAMES)
      expect(await editor.getByTestId('block-auto-start').count()).toBe(1)
      await shot(page, '1.69.0-SS.1-1-panel-dzis')
      await editor.getByTestId('block-auto-start').getByRole('radio', { name: 'tak' }).click()
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.id === 'a')?.autoStart, { timeout: 15_000 }).toBe(true)
      const rawA = ((readJson(join(dataDir, paths.day(today))) ?? {}) as { blocks?: Array<Record<string, unknown>> }).blocks?.find((b) => b.id === 'a')
      console.log('SS.1 plik dnia blok a:', JSON.stringify({ autoStart: rawA?.autoStart, autoEnd: rawA?.autoEnd }))
      await expect(field).toContainText('Podkategoria:')
      // The session: its subcategory's words („kończy się sam, zaczyna po „Zacznij””).
      editor = await blockPanel(page, 's')
      const sHint = await editor.getByTestId('block-auto-start-field').innerText()
      console.log('SS.1 podpowiedź sesji:', JSON.stringify(sHint))
      await expect(editor.getByTestId('block-auto-start-field')).toContainText('kończy się sam, zaczyna po „Zacznij”')
      await shot(page, '1.69.0-SS.1-2-panel-sesji')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      // The group menu: one entry with „Jak podkategoria / Tak / Nie”.
      await page.getByTestId('block-a').click({ modifiers: ['Control'], position: { x: 10, y: 8 } })
      await page.getByTestId('block-b').click({ modifiers: ['Control'], position: { x: 10, y: 8 } })
      await page.getByTestId('block-b').click({ button: 'right', position: { x: 10, y: 8 } })
      const menu = page.getByTestId('block-menu')
      await expect(menu).toHaveAttribute('aria-label', 'Zmień 2 bloki')
      const menuText = await menu.innerText()
      expect(menuText).not.toMatch(OLD_NAMES)
      expect(menuText.match(/sam/g)?.length ?? 0).toBe(1)
      await page.getByTestId('block-menu-auto-start').hover()
      await page.getByTestId('block-menu-auto-start').click().catch(() => undefined)
      await expect(page.getByTestId('block-menu-auto-start-inherit')).toBeVisible({ timeout: 10_000 })
      await expect(page.getByTestId('block-menu-auto-start-inherit')).toContainText('Jak podkategoria')
      await expect(page.getByTestId('block-menu-auto-start-yes')).toContainText('Tak')
      await expect(page.getByTestId('block-menu-auto-start-no')).toContainText('Nie')
      await shot(page, '1.69.0-SS.1-3-menu-grupowe')
      await page.getByTestId('block-menu-auto-start-no').click()
      await expect.poll(() => blocksOf(dataDir, today).filter((b) => b.id === 'a' || b.id === 'b').map((b) => b.autoStart), { timeout: 15_000 }).toEqual([false, false])
      // The change is seen in the block's panel.
      editor = await blockPanel(page, 'a')
      expect(await checked(editor.getByTestId('block-auto-start'))).toBe('nie')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      // Ustawienia → Kategorie: „domyślnie · tak · nie” on the row of a subcategory.
      await page.getByTestId('nav-settings').click()
      const cats = page.getByTestId('settings-categories')
      await cats.scrollIntoViewIfNeeded()
      const row = cats.locator('[data-testid="category-row"][data-category="inne"]').first()
      await row.scrollIntoViewIfNeeded()
      const catSwitch = row.getByTestId('category-auto-start')
      await expect(catSwitch).toBeVisible({ timeout: 15_000 })
      expect(await optionTexts(catSwitch)).toEqual(['domyślnie', 'tak', 'nie'])
      expect(await checked(catSwitch)).toBe('domyślnie')
      expect(await cats.innerText()).not.toMatch(OLD_NAMES)
      await row.getByTestId('field-auto-run').scrollIntoViewIfNeeded()
      await shot(page, '1.69.0-SS.1-4-kategorie')
      await catSwitch.getByRole('radio', { name: 'tak' }).click()
      await expect.poll(async () => checked(catSwitch), { timeout: 15_000 }).toBe('tak')
      // Back in „Dziś”: block B (own „nie”) and a block without its own value reading the subcategory's new „tak”.
      await page.getByTestId('nav-today').click()
      await page.keyboard.press('Control+n')
      const draft = page.getByTestId('block-editor')
      await expect(draft).toBeVisible({ timeout: 15_000 })
      await expect(draft.getByTestId('block-auto-start-field')).toContainText('Jak podkategoria: tak.')
      await shot(page, '1.69.0-SS.1-6-nowy-blok-jak-podkategoria-tak')
      // „+ Nowa…” of the panel's subcategory list – the dialog „Nowa podkategoria”: the same switch with „domyślnie”.
      await draft.getByTestId('block-category').selectOption('__new__')
      const dlg = page.getByTestId('new-category')
      await expect(dlg).toBeVisible({ timeout: 10_000 })
      const dlgSwitch = dlg.getByTestId('category-auto-start')
      await dlgSwitch.scrollIntoViewIfNeeded()
      expect(await optionTexts(dlgSwitch)).toEqual(['domyślnie', 'tak', 'nie'])
      expect(await dlg.innerText()).not.toMatch(OLD_NAMES)
      await shot(page, '1.69.0-SS.1-5-nowa-podkategoria')
      await page.keyboard.press('Escape')
      await expect(dlg).toHaveCount(0)
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      // Szablony: the block's panel of a template.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      const hours = page.getByTestId('template-timeline').getByTestId('timeline-hours')
      await hours.scrollIntoViewIfNeeded()
      const box = (await hours.boundingBox())!
      await page.mouse.click(box.x + box.width / 2, box.y + Math.min(box.height * 0.9, 600))
      const tEditor = page.getByTestId('block-editor')
      await expect(tEditor).toBeVisible({ timeout: 15_000 })
      await expect(tEditor.getByTestId('block-auto-start-field')).toContainText('Zaczyna i kończy się sam')
      expect(await optionTexts(tEditor.getByTestId('block-auto-start'))).toEqual(['jak podkategoria', 'tak', 'nie'])
      expect(await tEditor.innerText()).not.toMatch(OLD_NAMES)
      await shot(page, '1.69.0-SS.1-7-szablon')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Control+z').catch(() => undefined)
      // F1 → „Jak to działa”.
      await page.getByTestId('nav-today').click()
      await page.keyboard.press('F1')
      await page.getByTestId('help-to-concepts').click({ timeout: 10_000 })
      const concepts = page.getByTestId('help-concepts')
      await expect(concepts).toContainText('Zaczyna i kończy się sam')
      expect(await concepts.innerText()).not.toMatch(OLD_NAMES)
      await concepts.getByText('Zaczyna i kończy się sam').first().scrollIntoViewIfNeeded()
      await shot(page, '1.69.0-SS.1-8-f1-jak-to-dziala')
      await page.keyboard.press('Escape')
      // Ctrl K → „sam”.
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('sam')
      await expect(page.getByTestId('search-hit').first()).toBeVisible({ timeout: 10_000 })
      const hits = (await page.getByTestId('search-hit').allTextContents()).map((t) => t.trim())
      console.log('SS.1 Ctrl K „sam”:', JSON.stringify(hits))
      expect(hits.some((h) => h.includes('Zaczyna i kończy się sam'))).toBe(true)
      expect(hits.some((h) => OLD_NAMES.test(h))).toBe(false)
      await shot(page, '1.69.0-SS.1-9-ctrl-k-sam')
      await page.keyboard.press('Escape')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.69.0-SS.2 „nie”: blok stały nie zaczyna się sam (prowadzący ustalony); trwający blok – przełącznik czynny z podpowiedzią, zmiana nie cofa startu', async () => {
  test.setTimeout(16 * 60_000)
  const at = runDayAt(hm(15))
  const dataDir = tmp('ss2')
  const inne = DEFAULT_SETTINGS.categories.inne!
  const { today } = seedAwake(
    dataDir,
    [
      // Fixed, „nie” – the hour now: it waits for „Zacznij”. Its subcategory says „tak” (the default would start it).
      { id: 'fx', categoryId: 'inne', startMin: hm(15), durationMin: 30, fixed: true, origin: 'user', name: 'Stały nie', autoStart: false },
      // Control: a meal set „tak” at the same hour – the automation of the leader runs.
      { id: 'meal', categoryId: 'posilek', startMin: hm(15), durationMin: 30, fixed: false, origin: 'user', name: 'Obiad', autoStart: true },
      { id: 'run', categoryId: 'analiza', startMin: hm(16), durationMin: 60, fixed: false, origin: 'user', name: 'Trwający' }
    ],
    { categories: { ...DEFAULT_SETTINGS.categories, inne: { ...inne, autoStart: true } }, at }
  )
  const settled = () => {
    try {
      const dir = join(dataDir, '.presence')
      return readdirSync(dir).some((name) => {
        const p = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { computer?: unknown; seenLeader?: unknown; settled?: unknown }
        return p.settled === true && typeof p.computer === 'string' && p.seenLeader === p.computer
      })
    } catch {
      return false
    }
  }
  const starts = (id: string) => events(dataDir, today).filter((e) => e.k === 'block.start' && e.block === id)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-fx')).toBeVisible({ timeout: 60_000 })
      // The fixed block's panel: „nie”, its subcategory „tak”.
      const ed = await blockPanel(page, 'fx')
      expect(await checked(ed.getByTestId('block-auto-start'))).toBe('nie')
      await expect(ed.getByTestId('block-auto-start-field')).toContainText('Podkategoria: tak.')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await expect.poll(settled, { message: 'komputer nie ustalił się jako prowadzący', timeout: 11 * 60_000, intervals: [5_000] }).toBe(true)
      // The control starts by itself; „Stały nie” does not.
      await expect.poll(() => starts('meal').length, { timeout: 120_000, intervals: [2_000] }).toBeGreaterThan(0)
      await page.waitForTimeout(30_000)
      expect(starts('fx')).toEqual([])
      const front = await page.evaluate(async () => (await window.rd.widget()).block?.name ?? null)
      console.log('SS.2 na pierwszym planie po ustaleniu prowadzącego:', front)
      expect(front).not.toBe('Stały nie')
      await shot(page, '1.69.0-SS.2-1-staly-nie-czeka')
      // A running block: the switch is on, with the hint; „nie” and „tak” keep its start.
      expect(await page.evaluate(() => window.rd.timer({ a: 'start', block: 'run' }))).toMatchObject({ ok: true })
      await expect.poll(() => starts('run').length, { timeout: 15_000 }).toBe(1)
      const ed2 = await blockPanel(page, 'run')
      const sw = ed2.getByTestId('block-auto-start')
      await expect(ed2.getByTestId('block-auto-start-field')).toContainText('Blok już się zaczął – zmiana dotyczy tylko końca.')
      for (const r of await sw.locator('[role="radio"]').all()) await expect(r).toBeEnabled()
      await sw.getByRole('radio', { name: 'nie' }).click()
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.id === 'run')?.autoStart, { timeout: 15_000 }).toBe(false)
      await shot(page, '1.69.0-SS.2-2-trwajacy-nie')
      await sw.getByRole('radio', { name: 'tak' }).click()
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.id === 'run')?.autoStart, { timeout: 15_000 }).toBe(true)
      // The start stays (no undo of it), the block runs.
      expect(events(dataDir, today).filter((e) => e.k === 'undo').length).toBe(0)
      const running = await page.evaluate(async () => {
        const w = await window.rd.widget()
        return [w.block?.name ?? null, ...(w.background ?? []).map((b: { name?: string | null }) => b.name ?? null)]
      })
      console.log('SS.2 biegnące:', JSON.stringify(running))
      expect(running).toContain('Trwający')
      await shot(page, '1.69.0-SS.2-3-trwajacy-tak')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.69.0-SS.3 ustawienia z 1.64–1.68: „Zaczyna się sam: tak” → tak, „…: nie” / „Kończy się sam: nie” → nie, samo „Kończy się sam: tak” → jak podkategoria / domyślnie', async () => {
  const at = runDayAt(hm(15))
  const dataDir = tmp('ss3')
  const c = DEFAULT_SETTINGS.categories
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'o1', categoryId: 'inne', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', name: 'Start tak', autoStart: true },
      { id: 'o2', categoryId: 'inne', startMin: hm(17), durationMin: 30, fixed: false, origin: 'user', name: 'Start nie', autoStart: false },
      { id: 'o3', categoryId: 'inne', startMin: hm(18), durationMin: 30, fixed: false, origin: 'user', name: 'Koniec nie', autoEnd: false },
      { id: 'o4', categoryId: 'inne', startMin: hm(19), durationMin: 30, fixed: false, origin: 'user', name: 'Koniec tak', autoEnd: true }
    ],
    {
      categories: {
        ...c,
        analiza: { ...c.analiza!, autoStart: true } as never,
        nauka: { ...c.nauka!, autoEnd: false } as never,
        journaling: { ...c.journaling!, autoEnd: true } as never,
        projekty: { ...c.projekty!, autoStart: false } as never
      },
      at
    }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-o1')).toBeVisible({ timeout: 60_000 })
      const want: Record<string, string> = { o1: 'tak', o2: 'nie', o3: 'nie', o4: 'jak podkategoria' }
      const got: Record<string, string | undefined> = {}
      for (const id of Object.keys(want)) {
        const ed = await blockPanel(page, id)
        got[id] = await checked(ed.getByTestId('block-auto-start'))
        if (id === 'o3') await shot(page, '1.69.0-SS.3-1-blok-konczy-nie')
      }
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      console.log('SS.3 bloki:', JSON.stringify(got))
      expect(got).toEqual(want)
      await page.getByTestId('nav-settings').click()
      const cats = page.getByTestId('settings-categories')
      const catWant: Record<string, string> = { analiza: 'tak', nauka: 'nie', journaling: 'domyślnie', projekty: 'nie' }
      const catGot: Record<string, string | undefined> = {}
      for (const name of Object.keys(catWant)) {
        const row = cats.locator(`[data-testid="category-row"][data-category="${name}"]`).first()
        await row.scrollIntoViewIfNeeded()
        catGot[name] = await checked(row.getByTestId('category-auto-start'))
      }
      console.log('SS.3 podkategorie:', JSON.stringify(catGot))
      await cats.locator('[data-testid="category-row"][data-category="nauka"]').first().scrollIntoViewIfNeeded()
      await shot(page, '1.69.0-SS.3-2-kategorie')
      expect(catGot).toEqual(catWant)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.69.0-SS.2b „nie”: blok stały zaczęty przez „Zacznij” o planowanym końcu pyta „Dalej?” i dalej trwa (nie kończy się sam)', async () => {
  test.setTimeout(15 * 60_000)
  const at = runDayAt(hm(15))
  const dataDir = tmp('ss2b')
  const { today } = seedAwake(dataDir, [{ id: 'k', categoryId: 'inne', startMin: hm(15), durationMin: 5, fixed: true, autoStart: false, origin: 'user', name: 'Krótki stały' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-k')).toBeVisible({ timeout: 60_000 })
      expect(await page.evaluate(() => window.rd.timer({ a: 'start', block: 'k' }))).toMatchObject({ ok: true })
      const view = () => page.evaluate(async () => { const w = await window.rd.widget(); return { block: w.block?.name ?? null, question: w.question?.text ?? null } })
      await expect.poll(async () => (await view()).question ?? '', { timeout: 10 * 60_000, intervals: [5_000] }).toMatch(/Dalej/)
      const v = await view()
      console.log('SS.2b po planowanym końcu:', JSON.stringify(v))
      expect(v.block).toBe('Krótki stały')
      expect(events(dataDir, today).filter((e) => e.k === 'block.end' && e.block === 'k').length).toBe(0)
      await shot(page, '1.69.0-SS.2-4-dalej-o-koncu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.69.0-SS.2c trwający blok z „nie” przełączony na „tak” kończy się sam o planowanym końcu (bez „Dalej?”)', async () => {
  test.setTimeout(30 * 60_000)
  const at = runDayAt(hm(15))
  const dataDir = tmp('ss2c')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'k', categoryId: 'inne', startMin: hm(15), durationMin: 10, fixed: false, autoStart: false, origin: 'user', name: 'Elastyczny przełączony' },
      { id: 'p', categoryId: 'inne', startMin: hm(16, 30), durationMin: 30, fixed: false, origin: 'user', name: 'Później' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-k')).toBeVisible({ timeout: 60_000 })
      expect(await page.evaluate(() => window.rd.timer({ a: 'start', block: 'k' }))).toMatchObject({ ok: true })
      const editor = await blockPanel(page, 'k')
      const sw = editor.getByTestId('block-auto-start')
      await sw.getByRole('radio', { name: 'tak' }).click()
      await expect.poll(() => (blocksOf(dataDir, today).find((b) => b.id === 'k') as { autoStart?: unknown } | undefined)?.autoStart, { timeout: 15_000 }).toBe(true)
      await page.keyboard.press('Escape')
      const ends = () => events(dataDir, today).filter((e) => e.k === 'block.end' && e.block === 'k')
      await expect.poll(() => ends().length, { timeout: 22 * 60_000, intervals: [5_000] }).toBeGreaterThan(0)
      const end = ends()[0]!
      const q = await page.evaluate(async () => (await window.rd.widget()).question?.text ?? null)
      console.log('SS.2c koniec:', JSON.stringify({ how: end.how, rule: end.autoRule ?? end.rule, at: end.at, t: end.t, startAt: events(dataDir, today).find((e) => e.k === 'block.start' && e.block === 'k')?.at }), 'pytanie:', q)
      expect(q ?? '').not.toMatch(/Dalej/)
      await shot(page, '1.69.0-SS.2-5-tak-konczy-sie-sam')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
