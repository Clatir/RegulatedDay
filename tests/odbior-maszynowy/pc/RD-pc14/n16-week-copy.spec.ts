// RD-pc14: N16.1–N16.2 – „Skopiuj tydzień do…” (D630–D634).
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { weekCopyId } from '../../../../src/shared/engine/weekCopy'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { dotted, fileOf, mondayOf, planOf, readJson, shot, tmp, write } from './helpers'

const block = (id: string, startMin: number, durationMin: number, name: string, extra: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, name, ...extra })

test('N16.1 – „Skopiuj tydzień do… → 2 następne tygodnie”: pn na pn, śr na śr, te same godziny, linia z „Cofnij”; sesje nie kopiowane, typ dnia celu bez zmian', async () => {
  const dataDir = tmp('n16')
  const { today } = seedAwake(dataDir, [])
  const mon = addDays(mondayOf(today), 7)
  const wed = addDays(mon, 2)
  const [mon1, mon2, wed1, wed2] = [addDays(mon, 7), addDays(mon, 14), addDays(wed, 7), addDays(wed, 14)]
  // Source days without a type of their own: Monday–Wednesday's sessions (Londyn, NY) from the ordinary template stand on them.
  write(dataDir, paths.day(mon), { schema: 1, date: mon, blocks: [block('pn1', 12 * 60, 60, 'Poniedziałek 12'), block('pn2', 19 * 60, 30, 'Poniedziałek 19')] })
  write(dataDir, paths.day(wed), { schema: 1, date: wed, blocks: [block('sr1', 20 * 60, 45, 'Środa 20')] })
  // A target Wednesday of the weekend's type – its type must stay.
  write(dataDir, paths.day(wed1), { schema: 1, date: wed1, dayType: 'weekend' })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId('week-title')).toHaveAttribute('data-week', mon)
      await page.getByTestId('week-copy').click()
      await expect(page.getByTestId('week-copy-next-2')).toBeVisible()
      await shot(page, 'N16.1-1-menu')
      await page.getByTestId('week-copy-next-2').click()
      await expect(page.getByTestId('week-copy-mode')).toHaveCount(0)
      const line = page.getByTestId('group-line-week')
      await expect(line).toContainText('Skopiowano tydzień', { timeout: 15_000 })
      await expect(line).toContainText('na 2 tygodnie: dodano 6 bloków')
      await expect(page.getByTestId('group-line-week-undo')).toHaveText('Cofnij')
      for (const d of [mon1, mon2])
        await expect.poll(() => planOf(dataDir, d).map((b) => [b.id, b.startMin, b.durationMin])).toEqual([
          [weekCopyId(d, mon, 'pn1'), 12 * 60, 60],
          [weekCopyId(d, mon, 'pn2'), 19 * 60, 30]
        ])
      for (const d of [wed1, wed2]) await expect.poll(() => planOf(dataDir, d).map((b) => [b.id, b.startMin, b.durationMin])).toEqual([[weekCopyId(d, wed, 'sr1'), 20 * 60, 45]])
      // Nothing on Tuesdays, Thursdays…; no session copied (only own blocks in the files).
      for (const k of [1, 3, 4, 5, 6]) for (const w of [7, 14]) expect(planOf(dataDir, addDays(mon, w + k))).toEqual([])
      expect(fileOf(dataDir, wed1).dayType).toBe('weekend')
      expect(readJson(join(dataDir, paths.day(mon1)))?.dayType ?? null).toBeNull()
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId(`week-block-${mon1}-${weekCopyId(mon1, mon, 'pn1')}`)).toBeVisible({ timeout: 15_000 })
      await page.getByTestId(`week-block-${mon1}-${weekCopyId(mon1, mon, 'pn1')}`).evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await shot(page, 'N16.1-2-nastepny-tydzien')
      await page.getByTestId('group-line-week-undo').click()
      for (const d of [mon1, mon2, wed2]) await expect.poll(() => planOf(dataDir, d), { timeout: 15_000 }).toEqual([])
      expect(fileOf(dataDir, wed1).dayType).toBe('weekend')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N16.2 (grupa pełna) – kopia „obok” do pełnej grupy w celu: bez pytania, linia „pominięto 1 (grupa pełna)”, bloki grupy nietknięte', async () => {
  const dataDir = tmp('n16-2g')
  const { today } = seedAwake(dataDir, [])
  const tue = addDays(mondayOf(today), 8)
  const tue1 = addDays(tue, 7)
  // Tuesday: „Nauka A” 12:00 with „Obok” beside it; the next Tuesday has the same „Nauka A” in a full group (3 = „Najwięcej bloków naraz”).
  // Plus „Wieczór” 19:00, which goes (so that the copy has a line; with nothing copied the app says it in a toast).
  write(dataDir, paths.day(tue), { schema: 1, date: tue, blocks: [block('a', 12 * 60, 60, 'Nauka A', { categoryId: 'nauka' }), block('d', 12 * 60, 20, 'Obok', { alongside: 'a' }), block('e', 19 * 60, 30, 'Wieczór')] })
  write(dataDir, paths.day(tue1), {
    schema: 1,
    date: tue1,
    blocks: [block('z', 12 * 60, 60, 'Nauka A', { categoryId: 'nauka' }), block('p', 12 * 60, 30, 'P', { alongside: 'z' }), block('q', 12 * 60, 30, 'Q', { alongside: 'z' })]
  })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId(`week-block-${tue}-a`)).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-1').click()
      const line = page.getByTestId('group-line-week')
      await expect(line).toContainText('pominięto 1 (grupa pełna)', { timeout: 15_000 })
      await expect(page.locator('[data-testid$="-mode"]')).toHaveCount(0)
      // „już w planie: 2” – „Nauka A” and Saturday's template block „Analiza” (the target Saturday has it).
      await expect(line).toContainText('dodano 1 blok · pominięto 1 (grupa pełna) · już w planie: 2')
      await shot(page, 'N16.2-1-grupa-pelna')
      const t1 = planOf(dataDir, tue1).map((b) => b.id)
      expect(t1.sort()).toEqual(['p', 'q', weekCopyId(tue1, tue, 'e'), 'z'].sort())
      expect(fileOf(dataDir, tue1).cancelled).toEqual([])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N16.2 (kolizja) – kolizja w obu docelowych pn: jedno pytanie z obiema datami, „Nadpisz plan” odwołuje kolidujący, reszta dodana', async () => {
  const dataDir = tmp('n16-2k')
  const { today } = seedAwake(dataDir, [])
  const mon = addDays(mondayOf(today), 7)
  const [mon1, mon2] = [addDays(mon, 7), addDays(mon, 14)]
  write(dataDir, paths.day(mon), { schema: 1, date: mon, blocks: [block('wieczor', 19 * 60, 30, 'Wieczór'), block('koliduje', 21 * 60, 45, 'Kolidujący')] })
  for (const d of [mon1, mon2]) write(dataDir, paths.day(d), { schema: 1, date: d, blocks: [block('moj', 21 * 60 + 15, 30, 'Mój'), block('inny', 10 * 60 + 0, 30, 'Nietknięty', { startMin: 11 * 60 + 30 })] })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId('week-title')).toHaveAttribute('data-week', mon)
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-2').click()
      const mode = page.getByTestId('week-copy-mode')
      await expect(mode).toBeVisible({ timeout: 15_000 })
      await expect(mode).toHaveCount(1)
      await expect(mode).toContainText(dotted(mon1))
      await expect(mode).toContainText(dotted(mon2))
      await shot(page, 'N16.2-2-pytanie')
      await page.getByTestId('week-copy-overwrite').click()
      await expect(mode).toBeHidden()
      const line = page.getByTestId('group-line-week')
      await expect(line).toContainText('Skopiowano tydzień', { timeout: 15_000 })
      await expect(line).toContainText('dodano 4 bloki · odwołano 2')
      await shot(page, 'N16.2-3-po-nadpisz')
      for (const day of [mon1, mon2]) {
        await expect.poll(() => fileOf(dataDir, day).cancelled).toEqual(['moj'])
        expect(planOf(dataDir, day).map((b) => b.id).sort()).toEqual(['inny', weekCopyId(day, mon, 'koliduje'), weekCopyId(day, mon, 'wieczor')].sort())
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
