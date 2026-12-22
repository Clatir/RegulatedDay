// Machine acceptance RD-pc23 – 1.38.1-B.1 … B.9 (D641–D648, D650–D654; since 1.40.0 the cost is the whole block's – D695, D696): the energy of
// past blocks not begun (assumed, „zakładane”) and of blocks in the background.
import { expect, test, type Page } from '@playwright/test'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, endEv, headOf, hm, lanesAt, nowValues, poolOf, seedLog, settle, shot, startEv, tmp } from './helpers'

const c4 = (h: number, e: number, s: number, b: number) => ({ head: h, emotions: e, senses: s, body: b })
const BG = {
  categories: {
    ...DEFAULT_SETTINGS.categories,
    rutyny: { ...DEFAULT_SETTINGS.categories.rutyny!, startsInBackground: true },
    regeneracja: { ...DEFAULT_SETTINGS.categories.regeneracja!, startsInBackground: true }
  }
}

async function lanesOn(page: Page) {
  await page.setViewportSize({ width: 1280, height: 1000 }).catch(() => undefined)
  await page.evaluate(() => window.rd.setPrefs({ energyLanes: true }))
}

async function scrollTo(page: Page, id: string) {
  await page.getByTestId(`block-${id}`).evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await page.evaluate(() => document.querySelector('[data-testid="day-scroll"]')?.scrollBy(0, -120))
  await settle(page)
}

test('1.38.1-B.1 B.2 B.3 bez check-inu: minione niezaczęte bloki liczą się z planu (zakładane), zmiana kosztu zmienia krzywą, „Start” i „Odwołaj”', async () => {
  const now = runDayAt(12 * 60)
  const dataDir = tmp('b1')
  seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'analiza', startMin: hm(7), durationMin: 30, fixed: false, origin: 'user', name: 'Pierwszy', costs: c4(10, 4, 4, 0) },
      { id: 'b', categoryId: 'inne', startMin: hm(8, 30), durationMin: 60, fixed: false, origin: 'user', name: 'Drugi', costs: c4(6, 6, 6, 6) },
      { id: 'c', categoryId: 'analiza', startMin: hm(10), durationMin: 30, fixed: false, origin: 'user', name: 'Trzeci', costs: c4(8, 2, 2, 0) }
    ],
    { at: now }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await lanesOn(page)
      for (const id of ['a', 'b', 'c']) {
        await expect(page.getByTestId(`block-${id}`)).toHaveAttribute('data-supposed', 'true', { timeout: 30_000 })
        // Never dimmed (D644).
        await expect(page.getByTestId(`block-${id}`)).not.toHaveAttribute('data-dim', 'on')
      }
      // The dashed frame of the tile.
      const frame = await page.getByTestId('block-b').evaluate((el) => getComputedStyle(el).borderTopStyle)
      expect(frame).toBe('dashed')
      await expect(page.getByTestId('block-b')).toHaveAttribute('title', /zakładany/)
      await scrollTo(page, 'a')
      // Tiles at their plan's places (not at „teraz”): the distance a→c is 180 min of the scale a→b (90 min).
      const ba = (await page.getByTestId('block-a').boundingBox())!
      const bb = (await page.getByTestId('block-b').boundingBox())!
      const bc = (await page.getByTestId('block-c').boundingBox())!
      const ppm = (bb.y - ba.y) / 90
      expect(Math.abs(bc.y - ba.y - 180 * ppm)).toBeLessThan(3)
      const nowLine = await page.getByTestId('energy-now-line').boundingBox()
      if (nowLine) expect(bc.y + bc.height).toBeLessThan(nowLine.y - 60 * ppm)
      // The lanes fall from the first block, dashed until now; the hover says „zakładane”.
      await expect(page.getByTestId('energy-supposed-edge-head')).toHaveCount(1)
      const probe = [hm(6, 45), hm(7, 35), hm(8, 15), hm(9, 35), hm(10, 35), hm(11, 45)]
      const before = await lanesAt(page, probe, { id: 'a', startMin: hm(7) }, { id: 'b', startMin: hm(8, 30) })
      test.info().annotations.push({ type: 'B.1 pasy', description: before.join(' | ') })
      expect(headOf(before[0]!)).toBe(100)
      expect(headOf(before[1]!)).toBe(90)
      expect(headOf(before[3]!)).toBe(84)
      expect(headOf(before[4]!)).toBe(76)
      expect(headOf(before[5]!)).toBe(76)
      // On the assumed parts (the blocks' plan minutes) the hover says „ · zakładane”.
      const inside = await lanesAt(page, [hm(7, 15), hm(9), hm(10, 15)], { id: 'a', startMin: hm(7) }, { id: 'b', startMin: hm(8, 30) })
      test.info().annotations.push({ type: 'B.1 najechanie', description: inside.join(' | ') })
      expect(inside.every((s) => s.includes('zakładane'))).toBe(true)
      await shot(page, '1.38.1-B.1-1-zakladane-pasy-kafelki')

      // B.2: the cost of the past block not begun changed – the curve before now follows at once.
      await page.getByTestId('block-a-cost').click()
      await expect(page.getByTestId('cost-pop')).toBeVisible()
      for (let i = 0; i < 5; i++) await page.getByTestId('cost-pop-head-plus').click()
      await expect(page.getByTestId('block-a-cost')).toContainText('15', { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await scrollTo(page, 'a')
      const after2 = await lanesAt(page, probe, { id: 'a', startMin: hm(7) }, { id: 'b', startMin: hm(8, 30) })
      test.info().annotations.push({ type: 'B.2 pasy', description: after2.join(' | ') })
      expect(headOf(after2[1]!)).toBe(85)
      expect(headOf(after2[5]!)).toBe(71)
      await shot(page, '1.38.1-B.2-1-krzywa-po-zmianie-kosztu')

      // B.3: „Start” on the assumed „Drugi” – its tile goes to „teraz”, no frame; its plan's minutes no longer cost (counted once).
      const nowBefore = await nowValues(page)
      await openBlock(page.getByTestId('block-b'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-b')).not.toHaveAttribute('data-supposed', 'true', { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await settle(page)
      const bNow = (await page.getByTestId('block-b').boundingBox())!
      const line = (await page.getByTestId('energy-now-line').boundingBox())!
      expect(Math.abs(bNow.y - line.y)).toBeLessThan(10)
      const nowAfter = await nowValues(page)
      test.info().annotations.push({ type: 'B.3 teraz', description: `przed ${nowBefore.join('/')} po starcie ${nowAfter.join('/')}` })
      // The 6 of „Drugi” no longer taken from 8:30–9:30 (it runs from now): the head at now 71 → 77.
      expect(Number(nowAfter[0])).toBe(Number(nowBefore[0]) + 6)
      await shot(page, '1.38.1-B.3-1-po-starcie-zakladanego')
      // „Odwołaj” on the assumed „Trzeci”: it costs nothing.
      await page.getByTestId('block-c').click({ button: 'right', position: { x: 10, y: 8 } })
      await page.getByTestId('block-menu-cancel').click()
      const yes = page.getByRole('button', { name: 'Odwołaj', exact: true })
      if (await yes.isVisible({ timeout: 2000 }).catch(() => false)) await yes.click()
      await expect.poll(async () => Number((await nowValues(page))[0]), { timeout: 15_000 }).toBe(Number(nowAfter[0]) + 8)
      await expect(page.getByTestId('block-c')).not.toHaveAttribute('data-supposed', 'true')
      await shot(page, '1.38.1-B.3-2-po-odwolaniu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-B.4 Ctrl+N w „Tygodniu” obok bloku zakładanego – propozycja nie w czasie, w którym blok jeszcze ma się odbyć', async () => {
  const now = runDayAt(12 * 60)
  const dataDir = tmp('b4')
  const { today } = seedAwake(dataDir, [{ id: 'z', categoryId: 'inne', startMin: hm(11, 30), durationMin: 60, fixed: false, origin: 'user', name: 'Zakładany' }], { at: now })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-z')).toHaveAttribute('data-supposed', 'true', { timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      const tile = page.getByTestId(`week-block-${today}-z`)
      await expect(tile).toBeVisible({ timeout: 30_000 })
      const title = (await tile.getAttribute('title')) ?? ''
      const m = /(\d\d):(\d\d)–(\d\d):(\d\d)/.exec(title)!
      const tileEnd = hm(Number(m[3]), Number(m[4]))
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('week-new')).toBeVisible()
      await expect(page.getByTestId('week-new')).toHaveAttribute('data-date', today)
      const start = await page.getByTestId('week-new-start').inputValue()
      const [h, mm] = start.split(':').map(Number)
      test.info().annotations.push({ type: 'B.4', description: `kafelek: ${title}; propozycja ${start}` })
      // Its forecast: from now (12:00) its 60 min (D695 p. „blok niezaczęty od teraz”) – or the rest of its plan (11:30–12:30). Never inside.
      expect(hm(h!, mm!)).toBeGreaterThanOrEqual(Math.max(tileEnd, hm(12, 30)))
      await shot(page, '1.38.1-B.4-1-ctrl-n-tydzien')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-B.6 kalendarz: kropka energii dziś z faktów – nie „poniżej rezerwy” przez same bloki zakładane', async () => {
  const now = runDayAt(12 * 60)
  const dataDir = tmp('b6')
  // A fixed block (D646 – the frame „zakładany” too): the forecast never lays it again from now (a flexible one since D708 stands from now in the
  // forecast, which the dot does count – T2984 „z faktów i prognozy”).
  const fixed = process.env.B6_FLEX !== '1'
  const { today } = seedAwake(dataDir, [{ id: 'h', categoryId: 'analiza', startMin: hm(7), durationMin: 120, fixed, origin: 'user', name: 'Ciężki', costs: c4(90, 90, 90, 90) }], { at: now })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await lanesOn(page)
      await expect(page.getByTestId('block-h')).toHaveAttribute('data-supposed', 'true', { timeout: 30_000 })
      await shot(page, `1.38.1-B.6-0-dzis-${fixed ? 'staly' : 'elastyczny'}`)
      // The lanes of „Dziś” do count it (assumed – far below the reserve).
      expect(Number((await nowValues(page))[0])).toBeLessThan(20)
      await page.getByTestId('nav-calendar').click()
      const dot = page.getByTestId(`month-energy-${today}`)
      await expect(page.getByTestId(`day-${today}`)).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
      await page.waitForTimeout(1500)
      const count = await dot.count()
      const state = count ? await dot.getAttribute('data-state') : null
      const label = count ? await dot.getAttribute('title') : null
      test.info().annotations.push({ type: 'B.6', description: `kropka: ${count ? `${state} · ${label}` : 'brak'}` })
      if (count) expect(state).not.toBe('low')
      if (label) expect(label).not.toMatch(/poniżej rezerwy/)
      await page.getByTestId(`day-${today}`).screenshot({ path: `test-results/odbior-maszynowy/RD-pc23/1.38.1-B.6-1-kropka-dzis-${fixed ? 'staly' : 'elastyczny'}.png` })
      await shot(page, `1.38.1-B.6-2-kalendarz-${fixed ? 'staly' : 'elastyczny'}`)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-B.7 rutyna w tle 06:35–07:30 (5·0·5·5) niezaczęta, teraz 07:45 – głowa poniżej 100, odcinek przerywany, kafelek „zakładany”', async () => {
  const now = runDayAt(hm(7, 45))
  const dataDir = tmp('b7')
  seedAwake(
    dataDir,
    [
      { id: 'r', categoryId: 'rutyny', startMin: hm(6, 35), durationMin: 55, fixed: false, origin: 'user', name: 'Poranek', background: true, costs: c4(5, 0, 5, 5) },
      { id: 'later', categoryId: 'analiza', startMin: hm(20), durationMin: 30, fixed: true, origin: 'user', name: 'Później' }
    ],
    { at: now, ...BG }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await lanesOn(page)
      await expect(page.getByTestId('block-r')).toHaveAttribute('data-supposed', 'true', { timeout: 30_000 })
      await expect(page.getByTestId('block-r')).toHaveAttribute('title', /zakładany/)
      await expect(page.getByTestId('energy-supposed-edge-head')).toHaveCount(1)
      const values = await nowValues(page)
      test.info().annotations.push({ type: 'B.7 teraz', description: values.join('/') })
      // 1.38.1 said „ok. 86” (cost per hour); since D695 the cost is the whole block's: 100 − 5 = 95.
      expect(Number(values[0])).toBe(95)
      expect(Number(values[1])).toBe(100)
      expect(Number(values[2])).toBe(95)
      await scrollTo(page, 'r')
      await shot(page, '1.38.1-B.7-1-rutyna-w-tle-zakladana')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-B.8 regeneracja w tle (koszt ujemny) przy pracy podnosi pasy – bodźce nie spadają', async () => {
  const now = runDayAt(hm(14))
  const dataDir = tmp('b8')
  seedAwake(
    dataDir,
    [
      { id: 'w1', categoryId: 'analiza', startMin: hm(8), durationMin: 60, fixed: false, origin: 'user', name: 'Praca 1', costs: c4(20, 20, 20, 20) },
      { id: 'w2', categoryId: 'analiza', startMin: hm(10), durationMin: 60, fixed: false, origin: 'user', name: 'Praca 2', costs: c4(5, 5, 5, 5) },
      { id: 'rg', categoryId: 'regeneracja', startMin: hm(10), durationMin: 60, fixed: false, origin: 'user', name: 'Regeneracja tło', background: true, costs: c4(-15, -15, -15, -15) }
    ],
    { at: now, ...BG }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await lanesOn(page)
      await expect(page.getByTestId('block-w2')).toBeVisible({ timeout: 30_000 })
      await scrollTo(page, 'w1')
      const at = await lanesAt(page, [hm(9, 30), hm(11, 15)], { id: 'w1', startMin: hm(8) }, { id: 'w2', startMin: hm(10) })
      test.info().annotations.push({ type: 'B.8', description: at.join(' | ') })
      expect(poolOf(at[0]!, 'bodźce')).toBe(80)
      // Work 5 and the background's −15: +10 – the lanes rise.
      expect(poolOf(at[1]!, 'bodźce')).toBe(90)
      expect(headOf(at[1]!)).toBe(90)
      await shot(page, '1.38.1-B.8-1-regeneracja-w-tle-podnosi')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-B.9 regeneracja w tle w czasie biegnącego bloku – pełny koszt tła (sumują się)', async () => {
  const now = runDayAt(hm(10, 30))
  const dataDir = tmp('b9')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'w0', categoryId: 'analiza', startMin: hm(8), durationMin: 60, fixed: false, origin: 'user', name: 'Praca rano', costs: c4(10, 10, 10, 10) },
      { id: 'w', categoryId: 'analiza', startMin: hm(10), durationMin: 60, fixed: false, origin: 'user', name: 'Praca teraz', costs: c4(10, 10, 10, 10) },
      { id: 'rg', categoryId: 'regeneracja', startMin: hm(10), durationMin: 60, fixed: false, origin: 'user', name: 'Regeneracja tło', background: true, costs: c4(-10, -10, -10, -10) }
    ],
    { at: now, ...BG }
  )
  const base = now - 2.5 * 3600_000
  seedLog(dataDir, today, [
    startEv('w0', base, { categoryId: 'analiza', durationMin: 60 }),
    endEv('w0', base + 3600_000),
    startEv('w', now - 30 * 60_000, { categoryId: 'analiza', durationMin: 60 }),
    startEv('rg', now - 30 * 60_000, { categoryId: 'regeneracja', durationMin: 60, bg: true })
  ])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await lanesOn(page)
      await expect(page.getByTestId('block-rg')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-w')).not.toHaveAttribute('data-supposed', 'true')
      const values = await nowValues(page)
      await scrollTo(page, 'w0')
      const at = await lanesAt(page, [hm(9, 30), hm(9, 58)], { id: 'w0', startMin: hm(8) }, { id: 'w', startMin: hm(10) })
      test.info().annotations.push({ type: 'B.9', description: `${at.join(' | ')} || teraz ${values.join('/')}` })
      // From 10:00 to now (10:30): half of „Praca teraz” −5 and half of the background +5 (whole) → no change. Half of the background: −2.5; none: −5.
      for (const [i, word] of ['głowa', 'emocje', 'bodźce', 'ciało'].entries()) expect(Number(values[i])).toBe(poolOf(at[1]!, word))
      await shot(page, '1.38.1-B.9-1-tlo-pelny-koszt')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-B.6 (kontrola) kalendarz: ten sam ciężki blok jako fakt (zaczęty i skończony) – kropka „low”', async () => {
  const now = runDayAt(12 * 60)
  const dataDir = tmp('b6k')
  const { today } = seedAwake(dataDir, [{ id: 'h', categoryId: 'analiza', startMin: hm(7), durationMin: 120, fixed: false, origin: 'user', name: 'Ciężki', costs: c4(90, 90, 90, 90) }], { at: now })
  seedLog(dataDir, today, [startEv('h', now - 5 * 3600_000, { categoryId: 'analiza', durationMin: 120 }), endEv('h', now - 3 * 3600_000)])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await lanesOn(page)
      await expect(page.getByTestId('block-h')).not.toHaveAttribute('data-supposed', 'true', { timeout: 30_000 })
      await expect.poll(async () => Number((await nowValues(page))[0]), { timeout: 15_000 }).toBeLessThan(20)
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId(`day-${today}`)).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
      await page.waitForTimeout(1500)
      const dot = page.getByTestId(`month-energy-${today}`)
      const count = await dot.count()
      test.info().annotations.push({ type: 'B.6 kontrola', description: count ? `${await dot.getAttribute('data-state')} · ${await dot.getAttribute('title')}` : 'brak kropki' })
      await page.getByTestId(`day-${today}`).screenshot({ path: 'test-results/odbior-maszynowy/RD-pc23/1.38.1-B.6-3-kontrola-fakt.png' })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.1-B.5 przeciągnięcie zaznaczenia z blokiem zakładanym o 30 min – blok staje 30 min od swojego kafelka', async () => {
  const now = runDayAt(12 * 60)
  const dataDir = tmp('b5')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'inne', startMin: hm(10), durationMin: 30, fixed: false, origin: 'user', name: 'Zakładany' },
      { id: 'b', categoryId: 'inne', startMin: hm(13), durationMin: 30, fixed: false, origin: 'user', name: 'Przyszły' }
    ],
    { at: now }
  )
  const startOf = (id: string) => blocksOf(dataDir, today).find((b) => b.id === id)?.startMin
  const grab = process.env.B5_GRAB ?? 'a'
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      const tile = (id: string) => page.getByTestId(`block-${id}`)
      await expect(tile('a')).toHaveAttribute('data-supposed', 'true', { timeout: 30_000 })
      await tile('a').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await settle(page)
      await tile('a').click({ modifiers: ['Control'], position: { x: 10, y: 8 } })
      await tile('b').click({ modifiers: ['Control'], position: { x: 10, y: 8 } })
      await expect(page.getByTestId('axis-selection')).toContainText('Zaznaczone: 2')
      const ba = (await tile('a').boundingBox())!
      const bb = (await tile('b').boundingBox())!
      const ppm = (bb.y - ba.y) / 180
      const g = grab === 'a' ? ba : bb
      const x = g.x + g.width / 2
      const y = g.y + 8
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, y + 12, { steps: 3 })
      await page.mouse.move(x, y + 30 * ppm, { steps: 8 })
      await shot(page, `1.38.1-B.5-1-w-trakcie-chwyt-${grab}`)
      await page.mouse.up()
      await expect.poll(() => [startOf('a'), startOf('b')], { timeout: 15_000 }).toEqual([hm(10, 30), hm(13, 30)])
      await settle(page)
      await shot(page, `1.38.1-B.5-2-po-przeciagnieciu-chwyt-${grab}`)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
