/**
 * D1114: przeszłość poprawiana na osi – uchwyty minionego bloku po najechaniu, luka „co tu było?” z gotowymi odpowiedziami, pola „Zaczął się ·
 * Skończył się” w panelu, blok dopisany wstecz od razu odbyty; każda zmiana z linią „… · Cofnij”, która cofa ją w całości. Zegar aplikacji: 11:05 dnia
 * logicznego (ZT1); „Analiza” (plan 09:00–10:30) przebiegła według logu innego komputera.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { placeLogical } from '../../src/shared/time/day'
import { runDayAt } from '../helpers/testClock'
import { launch, openBlock, withMainLog } from './app'
import { seedAwake } from './seedAwake'

type Logged = { id: string; k: string; block?: string; target?: string; reason?: string; how?: string; past?: boolean; at?: number; start?: number | null; end?: number | null; answer?: string }
function logged(dataDir: string, day: string): Logged[] {
  const dir = join(dataDir, paths.logDir(day))
  return readdirSync(dir)
    .filter((n) => n.endsWith('.jsonl'))
    .flatMap((n) =>
      readFileSync(join(dir, n), 'utf8')
        .split('\n')
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l) as Logged)
    )
}
const blocksOf = (dayFile: string) => (JSON.parse(readFileSync(dayFile, 'utf8')) as { blocks: Array<{ id: string; categoryId: string; startMin: number; durationMin: number }> }).blocks

/** The runs of the blocks as another computer wrote them: begun by a click, ended by „Skończyłem”. */
function seedRuns(dataDir: string, day: string, runs: ReadonlyArray<{ block: string; categoryId: string; planMin: number; from: number; to: number }>): void {
  let n = 0
  const lines: string[] = []
  const ev = (k: string, at: number, extra: Record<string, unknown>) => lines.push(JSON.stringify({ id: `seed-${n}`, c: 'seed', n: n++, t: at, l: at, v: 1, day, dom: 'timer', k, at, ...extra }))
  for (const r of runs) {
    ev('block.start', placeLogical(day, r.from), { block: r.block, bg: false, planned: { categoryId: r.categoryId, variantId: null, durationMin: r.planMin, fixed: false }, confirmUntil: null, how: 'click' })
    ev('block.end', placeLogical(day, r.to), { block: r.block, done: true, rule: null, fin: true })
  }
  const file = join(dataDir, paths.log(day, 'seed'))
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, lines.join('\n') + '\n')
}

const own = (id: string, categoryId: string, name: string, startMin: number, durationMin: number) => ({ id, categoryId, name, startMin, durationMin, fixed: false, origin: 'user' })

function seedDay(prefix: string) {
  const now = runDayAt(11 * 60 + 5)
  const dataDir = mkdtempSync(join(tmpdir(), prefix))
  const { today, dayFile } = seedAwake(dataDir, [own('an', 'analiza', 'Analiza', 9 * 60, 90), own('na', 'nauka', 'Nauka', 11 * 60 + 15, 45)], { at: now })
  seedRuns(dataDir, today, [{ block: 'an', categoryId: 'analiza', planMin: 90, from: 9 * 60, to: 10 * 60 + 30 }])
  return { now, dataDir, today, dayFile }
}

/** An edge of a tile dragged by `minutes` with the mouse (the axis' scale read from it); `hold` – run before it is let go. */
async function dragEdge(page: Page, id: string, edge: 'top' | 'end', minutes: number, hold?: () => Promise<void>): Promise<void> {
  const tile = page.getByTestId(`block-${id}`)
  await tile.hover()
  const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
  const r = (await page.getByTestId(`block-${id}-edge-${edge}`).boundingBox())!
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + (minutes * ppm) / 2, { steps: 4 })
  await page.mouse.move(x, y + minutes * ppm, { steps: 4 })
  await hold?.()
  await page.mouse.up()
}

/** A block put in by a range drawn over the axis at hours gone by (over the gap itself), named in its panel. */
async function addRange(page: Page, from: number, to: number, name: string): Promise<void> {
  const axis = page.getByTestId('timeline-axis')
  await expect(page.getByTestId('gap-630')).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('gap-630').scrollIntoViewIfNeeded()
  const [ppm, lo] = [Number(await axis.getAttribute('data-ppm')), Number(await axis.getAttribute('data-lo'))]
  const box = (await axis.boundingBox())!
  const y = (min: number) => box.y + (min - lo) * ppm
  await page.mouse.move(box.x + 200, y(from))
  await page.mouse.down()
  await page.mouse.move(box.x + 200, y((from + to) / 2), { steps: 4 })
  await page.mouse.move(box.x + 200, y(to), { steps: 4 })
  await page.mouse.up()
  // The gap never takes the drag, nor asks after it.
  await expect(page.getByTestId('gap-card')).toHaveCount(0)
  await expect(page.getByTestId('draft-tile')).toBeVisible()
  await page.getByTestId('block-name').fill(name)
  await page.getByTestId('block-name').press('Enter')
  await expect(page.getByRole('status').filter({ hasText: 'Dodano blok – odbyty' })).toBeVisible({ timeout: 15_000 })
}

test('uchwyty minionego bloku (D1114): po najechaniu, przeciągnięcie poprawia początek i koniec, plan zostaje; „Cofnij” cofa; pola w panelu robią to samo', async () => {
  const { now, dataDir, today, dayFile } = seedDay('rd-e2e-past-edges-')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const tile = page.getByTestId('block-an')
      const grip = tile.locator('[data-edge-grip="top"]')
      const line = page.getByTestId('group-line-today')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.scrollIntoViewIfNeeded()
      // Only under the pointer; a block still to come has the edges of its plan, without the handles.
      await expect(grip).toHaveCSS('opacity', '0')
      await tile.hover()
      await expect(grip).toHaveCSS('opacity', '1')
      await expect(page.getByTestId('block-na').locator('[data-edge-grip]')).toHaveCount(0)
      await dragEdge(page, 'an', 'top', 20, async () => {
        await expect(page.getByTestId('edge-hint')).toContainText('Analiza 09:20–10:30')
        await expect(page.getByTestId('edge-hint')).toContainText('plan 09:00–10:30')
      })
      await expect(line).toContainText('Analiza 09:20–10:30')
      await expect(tile.locator('[data-tile-hours]')).toContainText('09:20–10:30')
      await dragEdge(page, 'an', 'end', 5)
      await expect(line).toContainText('Analiza 09:20–10:35')
      const fixes = logged(dataDir, today).filter((e) => e.k === 'block.fix' && e.block === 'an')
      expect(fixes.map((e) => [e.start ?? null, e.end ?? null])).toEqual([
        [placeLogical(today, 9 * 60 + 20), null],
        [null, placeLogical(today, 10 * 60 + 35)]
      ])
      // The plan's hours stay the plan's.
      expect(blocksOf(dayFile).find((b) => b.id === 'an')).toMatchObject({ startMin: 540, durationMin: 90 })
      // Never past now: the end let go below „teraz” stands at it.
      await dragEdge(page, 'an', 'end', 90)
      await expect(line).toContainText('Analiza 09:20–11:05')
      await page.getByTestId('group-line-today-undo').click()
      await expect(tile.locator('[data-tile-hours]')).toContainText('09:20–10:35')
      await expect(line).toHaveCount(0)

      // The panel: the hours it had over those of the plan, the same change from the keyboard.
      await openBlock(tile)
      await expect(page.getByTestId('block-past-start')).toHaveValue('09:20')
      await expect(page.getByTestId('block-past-end')).toHaveValue('10:35')
      await expect(page.getByTestId('block-start')).toHaveValue('09:00')
      await page.getByTestId('block-past-end').fill('12:00')
      await page.getByTestId('block-past-end').press('Enter')
      await expect(page.getByTestId('block-past')).toContainText('Ta godzina jeszcze nie minęła')
      await page.getByTestId('block-past-start').fill('9:10')
      await page.getByTestId('block-past-start').press('Enter')
      await expect(line).toContainText('Analiza 09:10–10:35')
      await expect(tile.locator('[data-tile-hours]')).toContainText('09:10–10:35')

      // „Nie odbył się”: what it ran is off the day; „Cofnij” brings it back with its hours.
      await page.getByTestId('block-past-off').click()
      await expect(line).toContainText('Analiza – nie odbył się')
      await expect(tile).toContainText('(odwołany)')
      await page.getByTestId('group-line-today-undo').click()
      await expect(tile.locator('[data-tile-hours]')).toContainText('09:10–10:35')
      await expect(tile.getByTestId('block-finished')).toBeVisible()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('luka „co tu było?” (D1114): dwa kliknięcia dają blok odbyty, „Wolne” gasi pytanie, „Coś innego” podmienia blok; „Cofnij” za każdym razem przywraca dzień', async () => {
  const { now, dataDir, today, dayFile } = seedDay('rd-e2e-past-gap-')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const gap = page.getByTestId('gap-630')
      const line = page.getByTestId('group-line-today')
      await expect(gap).toHaveText('10:30–11:05 · co tu było?', { timeout: 30_000 })
      await gap.scrollIntoViewIfNeeded()
      await gap.click()
      const card = page.getByTestId('gap-card')
      await expect(card).toContainText('Co tu było?')
      expect((await card.boundingBox())!.width).toBeLessThanOrEqual(320)
      // Esc writes nothing.
      await page.keyboard.press('Escape')
      await expect(card).toHaveCount(0)
      const before = readFileSync(dayFile, 'utf8')
      const count = logged(dataDir, today).length

      await gap.click()
      await page.getByTestId('gap-pick-posilek').click()
      await expect(line).toContainText('Posiłek 10:30–11:05')
      const meal = blocksOf(dayFile).find((b) => b.categoryId === 'posilek')!
      expect(meal).toMatchObject({ startMin: 630, durationMin: 35 })
      await expect(page.getByTestId(`block-${meal.id}`).getByTestId('block-finished')).toBeVisible()
      await expect(gap).toHaveCount(0)
      expect(logged(dataDir, today).filter((e) => e.block === meal.id).map((e) => [e.k, e.how ?? null, e.past ?? null])).toEqual([
        ['block.start', 'plan', true],
        ['block.end', null, null]
      ])
      await page.getByTestId('group-line-today-undo').click()
      await expect(gap).toBeVisible()
      expect(JSON.parse(readFileSync(dayFile, 'utf8')).blocks).toEqual(JSON.parse(before).blocks)
      await expect.poll(() => logged(dataDir, today).length).toBeGreaterThan(count)

      // „Wolne” from the keyboard: the question goes, no block comes; its „Cofnij” asks again.
      await gap.focus()
      await page.keyboard.press('Enter')
      // The focus comes into the card (its first answer): the next Enter answers, it does not ask again.
      await expect(card.getByTestId('gap-answers').getByRole('button').first()).toBeFocused()
      await page.getByTestId('gap-free').focus()
      await page.keyboard.press('Enter')
      await expect(line).toContainText('Wolne 10:30–11:05')
      await expect(gap).toHaveCount(0)
      expect(blocksOf(dayFile)).toHaveLength(2)
      await page.getByTestId('group-line-today-undo').click()
      await expect(gap).toBeVisible()

      // „Coś innego ▸ Inne ▸”: another subcategory in the place of the block.
      await openBlock(page.getByTestId('block-an'))
      await page.getByTestId('block-past-else').click()
      await expect(card.getByTestId('gap-free')).toHaveCount(0)
      await page.getByTestId('gap-other').focus()
      await page.keyboard.press('Enter')
      await expect(card.getByTestId('gap-all').getByRole('button').first()).toBeFocused()
      await page.getByTestId('gap-pick-inne').click()
      await expect(line).toContainText('Inne obowiązki 09:00–10:30 zamiast: Analiza')
      await expect(page.getByTestId('block-an')).toContainText('(odwołany)')
      await page.getByTestId('group-line-today-undo').click()
      await expect(page.getByTestId('block-an').getByTestId('block-finished')).toBeVisible()
      expect(blocksOf(dayFile).map((b) => b.id)).toEqual(['an', 'na'])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('blok dopisany wstecz (D1114): zakres przeciągnięty w minionych godzinach zapisuje się jako odbyty, jego godziny poprawia się razem z planem', async () => {
  const { now, dataDir, today, dayFile } = seedDay('rd-e2e-past-add-')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await addRange(page, 635, 655, 'Zakupy')
      const made = () => blocksOf(dayFile).find((b) => b.id !== 'an' && b.id !== 'na')!
      expect(made()).toMatchObject({ startMin: 635, durationMin: 20 })
      const id = made().id
      await expect(page.getByTestId(`block-${id}`).getByTestId('block-finished')).toBeVisible()
      // Its start corrected in the panel's fields of the plan or of the past – one thing.
      await page.getByTestId('block-past-start').fill('10:30')
      await page.getByTestId('block-past-start').press('Enter')
      await expect(page.getByTestId('group-line-today')).toContainText('Zakupy 10:30–10:55')
      expect(made()).toMatchObject({ startMin: 630, durationMin: 25 })
      await page.getByTestId('block-duration').fill('35')
      await page.getByTestId('block-duration').press('Enter')
      await expect(page.getByTestId('group-line-today')).toContainText('Zakupy 10:30–11:05')
      await expect(page.getByTestId('block-past-end')).toHaveValue('11:05')
      expect(made()).toMatchObject({ startMin: 630, durationMin: 35 })
      expect(logged(dataDir, today).filter((e) => e.k === 'block.start' && e.block === id).every((e) => e.past === true)).toBe(true)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Usuń” bloku dopisanego wstecz (D1114): znika z planu z tym, co przebiegło – bez kafelka „poza planem”, luka pyta znowu, „Cofnij” oddaje całość; z panelu i klawiszem Del', async () => {
  const { now, dataDir, dayFile } = seedDay('rd-e2e-past-remove-')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const gap = page.getByTestId('gap-630')
      await expect(gap).toBeVisible({ timeout: 30_000 })
      await gap.scrollIntoViewIfNeeded()
      await gap.click()
      await page.getByTestId('gap-pick-posilek').click()
      await expect(page.getByTestId('group-line-today')).toContainText('Posiłek 10:30–11:05')
      const meal = blocksOf(dayFile).find((b) => b.categoryId === 'posilek')!
      const tile = page.getByTestId(`block-${meal.id}`)
      const gone = async () => {
        await expect(gap).toBeVisible()
        await expect(tile).toHaveCount(0)
        expect(blocksOf(dayFile).map((b) => b.id)).toEqual(['an', 'na'])
      }
      const back = async () => {
        await expect(tile.getByTestId('block-finished')).toBeVisible()
        await expect(gap).toHaveCount(0)
        expect(blocksOf(dayFile).find((b) => b.id === meal.id)).toEqual(meal)
      }
      // „Usuń” of its panel – a message with „Cofnij”.
      await openBlock(tile)
      await page.getByTestId('block-remove').click()
      const said = page.getByRole('status').filter({ hasText: 'Usunięty: Posiłek' })
      await expect(said).toBeVisible()
      await gone()
      await said.getByTestId('toast-action').click()
      await back()
      // Del of the tile selected – the line of the axis, the same change.
      await tile.click({ modifiers: ['Control'] })
      await expect(tile).toHaveAttribute('data-marked', 'true')
      await page.keyboard.press('Delete')
      await gone()
      await page.getByTestId('group-line-today-undo').click()
      await back()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('blok dopisany wstecz i przeciągnięty na później (D1114, D706): jest znowu zwykłym blokiem planu – „Długość” w panelu zapisuje się w planie', async () => {
  const { now, dataDir, dayFile } = seedDay('rd-e2e-past-ahead-')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await addRange(page, 635, 655, 'Zakupy')
      const made = () => blocksOf(dayFile).find((b) => b.id !== 'an' && b.id !== 'na')!
      const tile = page.getByTestId(`block-${made().id}`)
      await expect(tile.getByTestId('block-finished')).toBeVisible()
      const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
      const r = (await tile.boundingBox())!
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, y + 60 * ppm, { steps: 6 })
      await page.mouse.move(x, y + 120 * ppm, { steps: 6 })
      await page.mouse.up()
      await expect(page.getByTestId('group-line-today')).toContainText('Zakupy · przebieg zdjęty z dnia')
      const start = made().startMin
      expect(start).toBeGreaterThan(11 * 60 + 5)
      await openBlock(tile)
      await page.getByTestId('block-duration').fill('45')
      await page.getByTestId('block-duration').press('Enter')
      await expect.poll(() => made(), { timeout: 15_000 }).toMatchObject({ startMin: start, durationMin: 45 })
      await expect(page.getByText('Nie poprawiono')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

for (const mode of ['week', '3days'] as const)
  test(`kolumny „${mode === 'week' ? 'Tydzień' : '3 dni'}” (D1114): te same uchwyty, luka i „Cofnij” co na osi „Dziś”`, async () => {
    const { now, dataDir, today, dayFile } = seedDay(`rd-e2e-past-${mode}-`)
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
        await page.getByTestId('nav-week').click()
        await page.getByTestId(`week-mode-${mode}`).click()
        const col = page.getByTestId(`week-col-${today}`)
        const tile = page.getByTestId(`week-block-${today}-an`)
        const line = page.getByTestId('group-line-week')
        await expect(tile).toBeVisible({ timeout: 30_000 })
        await tile.scrollIntoViewIfNeeded()
        await tile.hover()
        await expect(tile.locator('[data-edge-grip="end"]')).toHaveCSS('opacity', '1')
        await expect(page.getByTestId(`week-block-${today}-na`).locator('[data-edge]')).toHaveCount(0)
        const ppm = Number(await col.getAttribute('data-ppm'))
        const pull = async (edge: 'top' | 'end', minutes: number) => {
          // `hover` waits until the edge stands still: with less motion every change of place takes a frame more.
          await page.getByTestId(`week-edge-${edge}-an`).hover()
          const r = (await page.getByTestId(`week-edge-${edge}-an`).boundingBox())!
          const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
          await page.mouse.move(x, y)
          await page.mouse.down()
          await page.mouse.move(x, y + (minutes * ppm) / 2, { steps: 4 })
          await page.mouse.move(x, y + minutes * ppm, { steps: 4 })
        }
        await pull('top', 20)
        await expect(page.getByTestId('week-edge-hint')).toContainText('Analiza 09:20–10:30')
        await expect(page.getByTestId('week-edge-hint')).toContainText('plan 09:00–10:30')
        // Esc lets go of it with nothing written.
        await page.keyboard.press('Escape')
        await expect(page.getByTestId('week-edge-hint')).toHaveCount(0)
        await page.mouse.up()
        await expect(line).toHaveCount(0)
        await pull('top', 20)
        await page.mouse.up()
        await expect(line).toContainText('Analiza 09:20–10:30')
        // The release opened nothing: still the columns, the tile at its new hours.
        await expect(tile).toHaveAttribute('title', /09:20–10:30/)
        expect(logged(dataDir, today).filter((e) => e.k === 'block.fix').map((e) => e.start)).toEqual([placeLogical(today, 9 * 60 + 20)])
        await page.getByTestId('group-line-week-undo').click()
        await expect(tile).toHaveAttribute('title', /09:00–10:30/)

        const gap = page.getByTestId(`week-gap-${today}-630`)
        await expect(gap).toHaveAccessibleName('10:30–11:05 · co tu było?')
        await gap.click()
        await expect(page.getByTestId('week-new')).toHaveCount(0)
        await page.getByTestId('gap-pick-posilek').click()
        await expect(line).toContainText('Posiłek 10:30–11:05')
        const meal = blocksOf(dayFile).find((b) => b.categoryId === 'posilek')!
        await expect(page.getByTestId(`week-block-${today}-${meal.id}`)).toHaveAttribute('data-state', 'ran')
        await expect(gap).toHaveCount(0)
        await page.getByTestId('group-line-week-undo').click()
        await expect(gap).toBeVisible()
        await gap.focus()
        await page.keyboard.press('Enter')
        await page.getByTestId('gap-free').click()
        await expect(line).toContainText('Wolne 10:30–11:05')
        await expect(gap).toHaveCount(0)
        expect(blocksOf(dayFile)).toHaveLength(2)
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
