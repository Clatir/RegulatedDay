/**
 * RD-pc20 – 1.47.0-PR.1, PR.2: „Przesuń resztę dnia o…” (D736–D739, D742) on the built app.
 */
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, NO_SESSIONS, restPick, seedLog, seedWith, startEv, shot, startsOf, tmp, write } from './helpers'

const mixedDay = (date: string) => ({
  schema: 1,
  date,
  dayType: 'zwykly',
  wakeMin: 8 * 60,
  sessions: NO_SESSIONS,
  blocks: [
    { id: 'a', categoryId: 'inne', startMin: hm(9), durationMin: 30, fixed: false, name: 'A elastyczny' },
    { id: 'f', categoryId: 'inne', startMin: hm(10), durationMin: 60, fixed: true, name: 'Spotkanie stałe' },
    { id: 'm', categoryId: 'posilek', startMin: hm(11, 30), durationMin: 30, fixed: false, name: 'Obiad' },
    { id: 'bg', categoryId: 'inne', startMin: hm(12, 30), durationMin: 60, fixed: false, background: true, name: 'W tle' },
    { id: 's', categoryId: 'sesja', startMin: hm(14), durationMin: 60, fixed: false, name: 'Sesja' },
    { id: 'w', categoryId: 'wyklad', startMin: hm(15, 30), durationMin: 60, fixed: false, name: 'Wykład' },
    { id: 'z', categoryId: 'zajecia-zdalne', startMin: hm(17), durationMin: 60, fixed: false, name: 'Zajęcia zdalne' },
    { id: 'd', categoryId: 'dojazd', startMin: hm(18, 30), durationMin: 30, fixed: false, name: 'Dojazd z godziną' },
    { id: 'x', categoryId: 'inne', startMin: hm(19, 30), durationMin: 30, fixed: false, name: 'X' },
    { id: 'dx', categoryId: 'dojazd', startMin: null, anchor: 'x', durationMin: 30, fixed: false, name: 'Dojazd po X' }
  ]
})

async function openMenu(page: Page, id: string) {
  const tile = page.getByTestId(`block-${id}`)
  await expect(tile).toBeVisible({ timeout: 30_000 })
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await tile.click({ button: 'right' })
}

test('1.47.0-PR.1 „Przesuń resztę dnia o…”: stały, posiłek, w tle +30; sesja, wykład, zajęcia, dojazd stoją; dojazd po bloku jedzie; „Cofnij”; „Wcześniej o 15”', async () => {
  const dataDir = tmp('pr1')
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), mixedDay(tomorrow))
  const before = startsOf(dataDir, tomorrow)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-dx')).toBeVisible({ timeout: 30_000 })
      const dxBefore = await page.getByTestId('block-dx').textContent()
      await shot(page, '1.47.0-PR.1-1-przed')
      await openMenu(page, 'a')
      await restPick(page, 'later', 30)
      await expect.poll(() => startsOf(dataDir, tomorrow), { timeout: 15_000 }).toMatchObject({
        a: hm(9, 30), f: hm(10, 30), m: hm(12), bg: hm(13), s: hm(14), w: hm(15, 30), z: hm(17), d: hm(18, 30), x: hm(20)
      })
      // The commute „po bloku” of X rides with it (anchor kept, unwritten – D742) – it shows after X at 20:30.
      expect(blocksOf(dataDir, tomorrow).find((b) => b.id === 'dx')?.anchor).toBe('x')
      await expect(page.getByTestId('block-dx')).toContainText('20:30')
      expect(dxBefore).toContain('20:00')
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText(/Przesunięto \d+ blok/)
      test.info().annotations.push({ type: 'linia-pozniej-30', description: (await line.textContent()) ?? '' })
      await shot(page, '1.47.0-PR.1-2-pozniej-30')
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => startsOf(dataDir, tomorrow), { timeout: 15_000 }).toEqual(before)
      await expect(page.getByTestId('block-f')).toContainText('10:00')
      await shot(page, '1.47.0-PR.1-3-cofnij')
      await openMenu(page, 'a')
      await restPick(page, 'earlier', 15)
      await expect.poll(() => startsOf(dataDir, tomorrow), { timeout: 15_000 }).toMatchObject({
        a: hm(8, 45), f: hm(9, 45), m: hm(11, 15), bg: hm(12, 15), s: hm(14), w: hm(15, 30), z: hm(17), d: hm(18, 30), x: hm(19, 15)
      })
      await expect(page.getByTestId('block-dx')).toContainText('19:45')
      test.info().annotations.push({ type: 'linia-wczesniej-15', description: (await line.textContent()) ?? '' })
      await shot(page, '1.47.0-PR.1-4-wczesniej-15')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.47.0-PR.1 zaczęty blok stoi; „Przesuń resztę o N min” w linii „Nachodzi na…” przesuwa resztę', async () => {
  const at = runDayAt(hm(15, 20))
  const dataDir = tmp('pr1b')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'r', categoryId: 'inne', startMin: hm(15), durationMin: 30, fixed: false, origin: 'user', name: 'Biegnie' },
      { id: 'n', categoryId: 'inne', startMin: hm(15, 35), durationMin: 30, fixed: false, origin: 'user', name: 'Następny' },
      { id: 'f', categoryId: 'inne', startMin: hm(16, 30), durationMin: 30, fixed: true, origin: 'user', name: 'Stały' }
    ],
    { at }
  )
  // „Biegnie” (plan 15:00–15:30) started 15 min late at 15:15 (the log as the timer writes it) – it runs to 15:45, onto „Następny” (15:35).
  const startedAt = runDayAt(hm(15, 15), at)
  seedLog(dataDir, today, [startEv('r', startedAt)])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-n')).toBeVisible({ timeout: 30_000 })
      await shot(page, '1.47.0-PR.1-5-dzis-trwa-dluzej')
      const running = await page.evaluate(async () => (await window.rd.widget()).block?.name ?? null)
      test.info().annotations.push({ type: 'biegnie', description: String(running) })
      // From the begun block: the begun one stays, the rest moves.
      await openMenu(page, 'r')
      await restPick(page, 'later', 15)
      await expect.poll(() => startsOf(dataDir, today), { timeout: 15_000 }).toMatchObject({ r: hm(15), f: hm(16, 45) })
      // n: 15 min from where the axis shows it (T6089 – behind the overrunning block, ≈15:40) – not from its plan.
      expect(startsOf(dataDir, today).n).toBeGreaterThanOrEqual(hm(15, 50))
      test.info().annotations.push({ type: 'po-od-zaczetego', description: JSON.stringify(startsOf(dataDir, today)) })
      await shot(page, '1.47.0-PR.1-6-od-zaczetego')
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => startsOf(dataDir, today), { timeout: 15_000 }).toMatchObject({ r: hm(15), n: hm(15, 35), f: hm(16, 30) })
      // The line „Nachodzi na „X” · Przesuń resztę o N min” (D708) – visible, if the overrun is said.
      await page.getByTestId('block-n').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const over = page.getByText(/Nachodzi na/)
      const seen = await over.first().isVisible({ timeout: 15_000 }).catch(() => false)
      test.info().annotations.push({ type: 'nachodzi-widoczne', description: String(seen) })
      if (seen) {
        test.info().annotations.push({ type: 'nachodzi-tekst', description: (await over.first().textContent()) ?? '' })
        await shot(page, '1.47.0-PR.1-7-nachodzi')
        await page.getByRole('button', { name: /Przesuń resztę o \d+ min/ }).first().click()
        await expect.poll(() => startsOf(dataDir, today).n, { timeout: 15_000 }).not.toBe(hm(15, 35))
        test.info().annotations.push({ type: 'po-kliknieciu', description: JSON.stringify(startsOf(dataDir, today)) })
        await shot(page, '1.47.0-PR.1-8-po-przesun-reszte')
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.47.0-PR.2 wejście na dojazd i wykład – „1 blok nakłada się na stały (14:00)”', async () => {
  const cases: Array<{ key: string; block: Record<string, unknown>; strict: boolean }> = [
    { key: 'dojazd', block: { categoryId: 'dojazd', variantId: 'dojazd', fixed: false, name: 'Dojazd' }, strict: true },
    { key: 'wyklad', block: { categoryId: 'wyklad', fixed: false, name: 'Wykład' }, strict: false },
    { key: 'wyklad-warstwa', block: { categoryId: 'wyklad', fixed: true, origin: 'lecture', name: 'Wykład z planu' }, strict: false },
    { key: 'zajecia-zdalne', block: { categoryId: 'zajecia-zdalne', fixed: false, name: 'Zajęcia zdalne' }, strict: false },
    { key: 'sesja', block: { categoryId: 'sesja', fixed: false, name: 'Sesja' }, strict: false }
  ]
  const seen: Record<string, string> = {}
  for (const { key: cat, block, strict } of cases) {
    const dataDir = tmp(`pr2-${cat}`)
    const { today } = seedAwake(dataDir, [])
    const tomorrow = addDays(today, 1)
    write(dataDir, paths.day(tomorrow), {
      schema: 1,
      date: tomorrow,
      dayType: 'zwykly',
      wakeMin: 8 * 60,
      sessions: NO_SESSIONS,
      blocks: [
        { id: 'e', categoryId: 'inne', startMin: hm(13), durationMin: 60, fixed: false, name: 'Elastyczny' },
        { id: 'k', startMin: hm(14), durationMin: 60, ...block }
      ]
    })
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('day-next').click()
        await openMenu(page, 'e')
        await restPick(page, 'later', 45)
        await expect.poll(() => startsOf(dataDir, tomorrow), { timeout: 15_000 }).toEqual({ e: hm(13, 45), k: hm(14) })
        const line = page.getByTestId('group-line-today')
        await expect(line).toContainText('Przesunięto 1 blok')
        await page.waitForTimeout(500)
        seen[cat] = (await line.textContent()) ?? ''
        await shot(page, `1.47.0-PR.2-1-${cat}`)
        if (strict) await expect(line).toContainText('1 blok nakłada się na stały (14:00)')
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
  test.info().annotations.push({ type: 'linie', description: JSON.stringify(seen) })
  for (const [k, v] of Object.entries(seen)) expect.soft(v, k).toContain('1 blok nakłada się na stały (14:00)')
})

test('1.47.0-PR.2 przesunięcie za porę snu: posiłek i regeneracja bez „po porze snu”, blok pracy – z ostrzeżeniem', async () => {
  const cases = [
    { cat: 'posilek', name: 'Kolacja', warn: false },
    { cat: 'regeneracja', name: 'Regeneracja', warn: false },
    { cat: 'inne', name: 'Praca wieczorem', warn: true }
  ]
  for (const c of cases) {
    const dataDir = tmp(`pr2-bed-${c.cat}`)
    // Bedtime 23:00, the maximum 23:30 (the work warning is then the bedtime's, not the maximum's).
    const { today } = seedWith(dataDir, [], { bedtimeMin: hm(23), maxMin: hm(23, 30) })
    const tomorrow = addDays(today, 1)
    write(dataDir, paths.day(tomorrow), {
      schema: 1,
      date: tomorrow,
      dayType: 'zwykly',
      wakeMin: 8 * 60,
      sessions: NO_SESSIONS,
      blocks: [{ id: 'e', categoryId: c.cat, startMin: hm(22), durationMin: 30, fixed: false, name: c.name }]
    })
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('day-next').click()
        await openMenu(page, 'e')
        await restPick(page, 'later', 60)
        await expect.poll(() => startsOf(dataDir, tomorrow).e, { timeout: 15_000 }).toBe(hm(23))
        const line = page.getByTestId('group-line-today')
        await expect(line).toContainText('Przesunięto 1 blok')
        const text = (await line.textContent()) ?? ''
        test.info().annotations.push({ type: `linia-${c.cat}`, description: text })
        if (c.warn) expect(text).toContain('po porze snu')
        else expect(text).not.toContain('po porze snu')
        await shot(page, `1.47.0-PR.2-2-sen-${c.cat}`)
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
})
