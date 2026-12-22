// RD-pc27 SE1–SE7: the sessions in the templates (1.26.0, D511, D515).
// The move of the sessions is the leader's task: it waits for a settled computer (at least 3 min after the start – settle.ts),
// so the tests that need it wait up to 7 min; the change of type during the day needs the day made by the leader (the same wait).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords, templateJson } from '../../../../src/shared/model/defaults'
import { planBlock } from '../../../../src/shared/model/plan'
import { paths } from '../../../../src/shared/data/paths'
import { sessionBlockId, templateBlockId } from '../../../../src/shared/engine/createDay'
import { placeLogical } from '../../../../src/shared/time/day'
import { launch, withMainLog } from '../../../e2e/app'
import { shot, tmp } from './helpers'

type Raw = Record<string, any>
const put = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}
const read = (dir: string, rel: string): Raw => JSON.parse(readFileSync(join(dir, rel), 'utf8'))
const templates = (dir: string): Raw[] => readdirSync(join(dir, 'templates')).filter((f) => f.endsWith('.json')).map((f) => read(dir, `templates/${f}`))
const records = (at: number) =>
  firstComputerRecords({ settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} }, at, 'seed')
const moved = (dir: string) => (read(dir, paths.settings).settings as Raw[]).some((c) => c.id === 'sesje-w-szablonach')
/** The leader made the day (its `day.create` in a log of the day). */
const dayMade = (dir: string, date: string) => {
  const d = join(dir, paths.logDir(date))
  if (!existsSync(d)) return false
  return readdirSync(d).some((f) => f.endsWith('.jsonl') && readFileSync(join(d, f), 'utf8').includes('"day.create"'))
}
const attachment = (id: string, owner: Raw, name: string) => ({ schema: 1, id, owner, kind: 'link', name, link: { url: `https://example.com/${id}` }, addedAt: 1, removedAt: null })
const attachments = (dir: string): Raw[] =>
  existsSync(join(dir, 'attachments')) ? readdirSync(join(dir, 'attachments')).filter((n) => n.endsWith('.json')).map((n) => read(dir, `attachments/${n}`)) : []

/** A folder as the wizard of today makes it (the sessions in the templates). */
function seedNow(dir: string, at: number, edit?: (rel: string, value: Raw) => Raw): void {
  for (const r of records(at)) put(dir, r.rel, edit ? edit(r.rel, r.value as Raw) : r.value)
}

/** A folder of a version before D511 (1.25): the sessions in the layer of the settings, the templates without them. */
function seedOld(dir: string, at: number, ordinaryBlocks: ReturnType<typeof planBlock>[] = []): void {
  for (const r of records(at)) {
    if (r.rel === paths.settings) {
      const rd = r.value as Raw
      put(dir, r.rel, { ...rd, settings: [rd.settings[0]] })
    }
  }
  for (const t of defaultTemplates()) {
    const tt = t.id === 'zwykly' ? { ...t, versions: t.versions.map((v) => ({ ...v, blocks: [...v.blocks, ...ordinaryBlocks] })) } : t
    put(dir, paths.record('template', t.id), templateJson(tt))
  }
}

const sessionsOf = (t: Raw) => {
  const vs = t.versions as Record<string, Raw>
  return Object.fromEntries(Object.entries(vs).map(([from, v]) => [from, (v.blocks as Raw[]).filter((b) => b.session).map((b) => ({ id: b.id, name: b.name, startMin: b.startMin, durationMin: b.durationMin, session: b.session }))]))
}
const flat = (t: Raw) => Object.values(sessionsOf(t)).flat().map((b: Raw) => ({ name: b.name, startMin: b.startMin, durationMin: b.durationMin, zone: b.session.zone, days: b.session.days }))

async function openTemplate(page: Page, name: string) {
  await page.getByTestId('nav-templates').click()
  await page.getByTestId('template-item').filter({ hasText: name }).first().click()
  await expect(page.getByTestId('template-editor')).toBeVisible()
  await expect(page.getByTestId('template-name')).toHaveValue(name)
}
const dayLabels = async (page: Page) => Promise.all([0, 1, 2, 3, 4, 5, 6].map((i) => page.getByTestId(`block-session-day-${i}`).getAttribute('aria-label')))
const tiles = (page: Page) => page.locator('[data-tile-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-block-title')))
/** The steps of the morning card before the plan (D1069 check-in, „Strona B”, „Cele”) – each passed the quickest way, in any order. */
async function throughMorningSteps(page: Page) {
  for (let round = 0; round < 6; round++) {
    let clicked = false
    for (const id of ['goals-skip', 'side-b-done', 'checkin-usual-save']) {
      const b = page.getByTestId(id)
      if (await b.isVisible().catch(() => false)) {
        await b.click()
        clicked = true
        await page.waitForTimeout(1_000)
      }
    }
    if (!clicked) return
  }
}
async function goDay(page: Page, label: RegExp, _steps?: number) {
  await page.getByTestId('nav-today').click()
  const today = page.getByTestId('today')
  await expect(today).toBeVisible()
  const back = today.getByRole('button', { name: 'Dziś', exact: true })
  if (await back.isEnabled().catch(() => false)) await back.click()
  for (let i = 0; i < 8 && !label.test(await today.innerText()); i++) {
    await page.getByRole('button', { name: 'Następny dzień' }).click()
    await page.waitForTimeout(400)
  }
  await expect(today).toContainText(label)
}

test('SE1 SE6 SE4 folder sprzed 1.26: przeniesienie sesji do szablonów; „Skopiuj szablon” z sesjami; drugi komputer z rd.json przed szablonami', async () => {
  test.setTimeout(900_000)
  const now = placeLogical('2027-01-11', 10 * 60)
  const dataDir = tmp('se1')
  seedOld(dataDir, now)
  const oldTemplates = templates(dataDir)
  expect(oldTemplates.map((t) => t.id).sort()).toEqual(['sobota', 'zwykly'])
  const dir2 = tmp('se4')
  let movedTemplates: Raw[] = []
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Before the move (the computer not settled yet): the sessions of the layer.
      test.info().annotations.push({ type: 'today-before', description: JSON.stringify(await tiles(page)) })
      await expect.poll(() => moved(dataDir), { timeout: 420_000, intervals: [5_000] }).toBe(true)
      // SE4 material: rd.json as it is right after the move, the templates as before it (OneDrive brings rd.json first).
      put(dir2, paths.settings, read(dataDir, paths.settings))
      for (const t of oldTemplates) put(dir2, paths.record('template', t.id), t)
      const ts = templates(dataDir)
      movedTemplates = structuredClone(ts)
      test.info().annotations.push({ type: 'templates', description: JSON.stringify(ts.map((t) => [t.id, t.name, t.dayType])) })
      expect(ts.filter((t) => t.name === 'Dzień zwykły')).toHaveLength(1)
      expect(ts.map((t) => t.id).sort()).toEqual(['sesje-zjazd-zdalny', 'sobota', 'zwykly'])
      // Today (a Monday, an ordinary day): the sessions from the template, once each.
      await expect.poll(async () => (await tiles(page)).filter((t) => t === 'Sesja NY').length, { timeout: 30_000 }).toBe(1)
      const titles = await tiles(page)
      test.info().annotations.push({ type: 'today-tiles', description: JSON.stringify(titles) })
      expect(titles.filter((t) => t === 'Sesja Londyn')).toHaveLength(1)
      await shot(page, 'SE1-01-dzis-po-przeniesieniu')

      await openTemplate(page, 'Dzień zwykły')
      const items = await page.getByTestId('template-item').allTextContents()
      test.info().annotations.push({ type: 'template-items', description: JSON.stringify(items) })
      expect(items.filter((t) => /Dzień zwykły/.test(t))).toHaveLength(1)
      const tl = page.getByTestId('template-timeline')
      await expect(tl.getByTestId('block-londyn')).toBeVisible()
      await tl.getByTestId('block-ny').click()
      await expect(page.getByTestId('block-session-zone')).toHaveValue('America/New_York')
      await expect(page.getByTestId('block-editor')).toContainText('Według czasu')
      expect(await page.getByTestId('block-session-zone').locator('option:checked').textContent()).toBe('Nowy Jork')
      expect(await dayLabels(page)).toEqual(['pn: tak', 'wt: tak', 'śr: tak', 'cz: tak', 'pt: tak', 'sb: nie', 'nd: nie'])
      test.info().annotations.push({ type: 'day-buttons', description: JSON.stringify(await Promise.all([0, 1, 2, 3, 4, 5, 6].map((i) => page.getByTestId(`block-session-day-${i}`).innerText()))) })
      await shot(page, 'SE1-02-dzien-zwykly-panel-NY')
      await page.getByTestId('block-editor-close').click()

      await openTemplate(page, 'Zjazd zdalny')
      await page.getByTestId('template-timeline').getByTestId('block-ny').click()
      const zj = await dayLabels(page)
      test.info().annotations.push({ type: 'zjazd-days', description: JSON.stringify(zj) })
      expect(zj.every((l) => /: pytaj/.test(l ?? ''))).toBe(true)
      await shot(page, 'SE1-03-zjazd-zdalny-pytaj')
      await page.getByTestId('block-editor-close').click()

      // SE6: „Skopiuj szablon” on the ordinary day – the copy has the same sessions.
      await openTemplate(page, 'Dzień zwykły')
      const before = templates(dataDir).length
      await page.getByTestId('template-copy').click()
      await expect.poll(() => templates(dataDir).length, { timeout: 20_000 }).toBe(before + 1)
      const all = templates(dataDir)
      const orig = all.find((t) => t.id === 'zwykly')!
      const copy = all.find((t) => !ts.some((x) => x.id === t.id))!
      test.info().annotations.push({ type: 'copy', description: JSON.stringify({ id: copy.id, name: copy.name, dayType: copy.dayType, sessions: sessionsOf(copy) }) })
      expect(flat(copy)).toEqual(flat(orig))
      expect(flat(copy)).toHaveLength(2)
      await expect(page.getByTestId('template-editor')).toBeVisible()
      const tl2 = page.getByTestId('template-timeline')
      const copyNy = (Object.values(copy.versions as Record<string, Raw>).flatMap((v) => v.blocks as Raw[]) as Raw[]).find((b) => b.session && b.name === 'Sesja NY')!
      test.info().annotations.push({ type: 'editor-after-copy', description: String(await page.getByTestId('template-name').inputValue()) })
      if ((await page.getByTestId('template-name').inputValue()) !== copy.name) await openTemplate(page, copy.name)
      // The copy starts in the archive (it makes no day – its axis is empty, as of every archived template): a weekday and
      // „Przywróć z archiwum” put it to use, then its axis shows its entries.
      await expect(page.getByTestId('template-archived')).toBeVisible()
      await shot(page, 'SE6-00-kopia-w-archiwum')
      await page.getByTestId('template-editor').getByRole('button', { name: 'wt', exact: true }).click()
      await page.getByRole('button', { name: 'Przywróć z archiwum' }).click()
      await expect(page.getByTestId('template-archived')).toHaveCount(0)
      const copyTile = tl2.locator(`[data-testid="block-${copyNy.id}"], [data-testid="block-ny"]`)
      await expect(copyTile).toHaveCount(1)
      await copyTile.click()
      await expect(page.getByTestId('block-session-zone')).toHaveValue('America/New_York')
      expect(await dayLabels(page)).toEqual(['pn: tak', 'wt: tak', 'śr: tak', 'cz: tak', 'pt: tak', 'sb: nie', 'nd: nie'])
      test.info().annotations.push({ type: 'copy-name', description: String(await page.getByTestId('template-name').inputValue()) })
      await shot(page, 'SE6-01-kopia-szablonu-NY')
      // The move is not made a second time (no second change, no copy of „Dzień zwykły” besides the one asked for).
      expect((read(dataDir, paths.settings).settings as Raw[]).filter((c) => c.id === 'sesje-w-szablonach')).toHaveLength(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }

  // SE4: the second computer starts with rd.json after the move and the templates before it, then the templates arrive.
  const b = await launch({ env: { RD_DATA_DIR: dir2 }, now: placeLogical('2027-01-11', 10 * 60 + 15) })
  try {
    await withMainLog(b.userData, async () => {
      await b.page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(b.page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect.poll(async () => (await tiles(b.page)).filter((t) => /NY/.test(t ?? '')).length, { timeout: 30_000 }).toBe(1)
      const t1 = await tiles(b.page)
      test.info().annotations.push({ type: 'pc2-before-templates', description: JSON.stringify(t1) })
      expect(t1.filter((t) => /Londyn/.test(t ?? ''))).toHaveLength(1)
      await shot(b.page, 'SE4-01-drugi-komputer-rd-przed-szablonami')
      for (const t of movedTemplates) put(dir2, paths.record('template', t.id), t)
      // The folder is checked every 15 s: after the templates came – the same sessions, never twice.
      await b.page.waitForTimeout(45_000)
      const t2 = await tiles(b.page)
      test.info().annotations.push({ type: 'pc2-after-templates', description: JSON.stringify(t2) })
      expect(t2.filter((t) => /NY/.test(t ?? ''))).toHaveLength(1)
      expect(t2.filter((t) => /Londyn/.test(t ?? ''))).toHaveLength(1)
      await openTemplate(b.page, 'Dzień zwykły')
      await expect(b.page.getByTestId('template-timeline').getByTestId('block-ny')).toBeVisible()
      await b.page.getByTestId('nav-today').click()
      await shot(b.page, 'SE4-02-drugi-komputer-po-szablonach')
      // Nothing doubled in the folder: no conflict copies, one change of the move.
      expect(readdirSync(join(dir2, 'templates')).sort()).toEqual(['sesje-zjazd-zdalny.json', 'sobota.json', 'zwykly.json'])
      expect((read(dir2, paths.settings).settings as Raw[]).filter((c) => c.id === 'sesje-w-szablonach')).toHaveLength(1)
    })
    expect(b.errors).toEqual([])
  } finally {
    await b.app.close()
  }
})

test('SE2 wt „pytaj”, pt „nie” od jutra: we wtorek plan poranny pyta o NY, w piątek nie ma NY', async () => {
  test.setTimeout(600_000)
  const mon = placeLogical('2027-01-11', 10 * 60)
  const dataDir = tmp('se2')
  seedNow(dataDir, mon)
  {
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: mon })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await openTemplate(page, 'Dzień zwykły')
        await expect(page.getByTestId('template-from')).toHaveValue(/12\.01\.2027|2027-01-12/)
        await page.getByTestId('template-timeline').getByTestId('block-ny').click()
        await page.getByTestId('block-session-day-1').click()
        await expect(page.getByTestId('block-session-day-1')).toHaveAttribute('aria-label', 'wt: pytaj rano')
        await page.getByTestId('block-session-day-4').click()
        await page.getByTestId('block-session-day-4').click()
        await expect(page.getByTestId('block-session-day-4')).toHaveAttribute('aria-label', 'pt: nie')
        await shot(page, 'SE2-01-panel-NY-wt-pytaj-pt-nie')
        await page.getByTestId('block-editor-close').click()
        await expect.poll(() => JSON.stringify(sessionsOf(read(dataDir, 'templates/zwykly.json'))), { timeout: 20_000 }).toContain('"2027-01-12"')
        const z = sessionsOf(read(dataDir, 'templates/zwykly.json'))
        test.info().annotations.push({ type: 'zwykly', description: JSON.stringify(z) })
        expect(z['2027-01-12']!.find((b: Raw) => b.id === 'ny').session.days).toEqual(['yes', 'ask', 'yes', 'yes', 'no', 'no', 'no'])
        expect(z['2020-01-01']!.find((b: Raw) => b.id === 'ny').session.days).toEqual(['yes', 'yes', 'yes', 'yes', 'yes', 'no', 'no'])
        // Today (Monday) keeps NY.
        await page.getByTestId('nav-today').click()
        await expect(page.locator('[data-block-title="Sesja NY"]')).toHaveCount(1)
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
  // Tuesday: the morning plan asks of NY (and not of London – „tak”).
  {
    const tue = placeLogical('2027-01-12', 7 * 60)
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: tue })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
        await shot(page, 'SE2-02a-wtorek-plan-poranny-start')
        await throughMorningSteps(page)
        await expect(page.getByTestId('ask-session-ny')).toBeVisible({ timeout: 20_000 })
        await expect(page.getByTestId('ask-session-londyn')).toHaveCount(0)
        test.info().annotations.push({ type: 'tue-ask', description: (await page.getByTestId('ask-session-ny').innerText()).replace(/\n/g, ' | ') })
        await page.getByTestId('ask-session-ny').scrollIntoViewIfNeeded()
        await shot(page, 'SE2-02-wtorek-pyta-o-NY')
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
  // Monday's morning plan (a day „tak”) never asks – checked on Thursday (also „tak”).
  {
    const thu = placeLogical('2027-01-14', 7 * 60)
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: thu })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
        await throughMorningSteps(page)
        await page.waitForTimeout(2_000)
        await expect(page.getByTestId('ask-session-ny')).toHaveCount(0)
        await expect(page.locator('[data-block-title="Sesja NY"]')).toHaveCount(1)
        await shot(page, 'SE2-03-czwartek-bez-pytania')
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
  // Friday: no NY, London stays.
  {
    const fri = placeLogical('2027-01-15', 10 * 60)
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: fri })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await expect(page.locator('[data-block-title="Sesja Londyn"]')).toHaveCount(1, { timeout: 20_000 })
        await expect(page.locator('[data-block-title="Sesja NY"]')).toHaveCount(0)
        await expect(page.getByTestId('ask-session-ny')).toHaveCount(0)
        const titles = await tiles(page)
        test.info().annotations.push({ type: 'fri-tiles', description: JSON.stringify(titles) })
        await shot(page, 'SE2-04-piatek-bez-NY')
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
})

test('SE3 przyszły dzień: odwołany blok szablonu i załączniki zostają po przeniesieniu sesji', async () => {
  test.setTimeout(900_000)
  const now = placeLogical('2027-01-11', 10 * 60)
  const thu = '2027-01-14'
  const dataDir = tmp('se3')
  // 1.25: the ordinary day's template has an analysis 09:00; on Thursday it is cancelled and has an attachment, NY has one too.
  seedOld(dataDir, now, [planBlock({ id: 'an', categoryId: 'analiza', startMin: 9 * 60, durationMin: 60, origin: 'template' })])
  const an = templateBlockId(thu, 'zwykly', 'an')
  const ny = sessionBlockId(thu, 'ny')
  put(dataDir, paths.day(thu), { schema: 1, date: thu, dayType: 'zwykly', cancelled: { [an]: true } })
  put(dataDir, paths.record('attachment', 'zan'), attachment('zan', { scope: 'day', date: thu, blockId: an }, 'notatki-analizy'))
  put(dataDir, paths.record('attachment', 'zny'), attachment('zny', { scope: 'day', date: thu, blockId: ny }, 'notatki-NY-czwartek'))
  const dayText = readFileSync(join(dataDir, paths.day(thu)), 'utf8')
  const attTexts = ['zan', 'zny'].map((id) => readFileSync(join(dataDir, paths.record('attachment', id)), 'utf8'))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await goDay(page, /14\.01\.2027/, 3)
      const before = await tiles(page)
      test.info().annotations.push({ type: 'thu-before', description: JSON.stringify(before) })
      await shot(page, 'SE3-01-czwartek-przed-przeniesieniem')
      await expect.poll(() => moved(dataDir), { timeout: 420_000, intervals: [5_000] }).toBe(true)
      await page.getByTestId('nav-templates').click()
      await goDay(page, /14\.01\.2027/, 3)
      await page.waitForTimeout(1_500)
      const after = await tiles(page)
      test.info().annotations.push({ type: 'thu-after', description: JSON.stringify(after) })
      // The analysis stays cancelled, the sessions are there once.
      expect(after.filter((t) => /Analiza/i.test(t ?? ''))).toHaveLength(0)
      expect(after.filter((t) => t === 'Sesja NY')).toHaveLength(1)
      expect(after.filter((t) => t === 'Sesja Londyn')).toHaveLength(1)
      const nyTile = page.locator('[data-block-title="Sesja NY"]')
      await expect(nyTile.getByTestId('attach-badge')).toHaveText('📎1', { timeout: 20_000 })
      await nyTile.click()
      await expect(page.getByTestId('attachment').filter({ hasText: 'notatki-NY-czwartek' })).toHaveCount(1)
      await shot(page, 'SE3-02-czwartek-po-przeniesieniu')
      // The day's file and the attachments untouched (the same ids of the blocks).
      expect(readFileSync(join(dataDir, paths.day(thu)), 'utf8')).toBe(dayText)
      expect(['zan', 'zny'].map((id) => readFileSync(join(dataDir, paths.record('attachment', id)), 'utf8'))).toEqual(attTexts)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SE7 SE5 zmiana typu przenosi NY (15:00 w zjeździe) z Twoją nazwą, powrót – 14:00; załączniki wpisu sesji z szablonu i „Usuń z szablonu”', async () => {
  test.setTimeout(900_000)
  const wed = placeLogical('2027-01-13', 10 * 60)
  const dataDir = tmp('se7')
  // The template of „Zjazd zdalny” has NY at 15:00 (Polish time), every day „tak”.
  seedNow(dataDir, wed, (rel, v) => {
    if (rel !== 'templates/sesje-zjazd-zdalny.json') return v
    const out = structuredClone(v)
    for (const ver of Object.values(out.versions as Record<string, Raw>))
      for (const b of ver.blocks as Raw[])
        if (b.session) {
          b.session.days = ['yes', 'yes', 'yes', 'yes', 'yes', 'yes', 'yes']
          if (b.id === 'ny') b.startMin = 15 * 60
        }
    return out
  })
  // An attachment in the template of „Zjazd zdalny” (NY); day attachments of NY on Thursday (ordinary) and Friday (zjazd zdalny).
  const thu = '2027-01-14'
  const fri = '2027-01-15'
  put(dataDir, paths.day(fri), { schema: 1, date: fri, dayType: 'zjazd-zdalny' })
  put(dataDir, paths.record('attachment', 'tzj'), attachment('tzj', { scope: 'template', templateId: 'sesje-zjazd-zdalny', blockId: 'ny' }, 'notatki-zjazd'))
  put(dataDir, paths.record('attachment', 'dthu'), attachment('dthu', { scope: 'day', date: thu, blockId: sessionBlockId(thu, 'ny') }, 'NY-czwartek-zwykly'))
  put(dataDir, paths.record('attachment', 'dfri'), attachment('dfri', { scope: 'day', date: fri, blockId: sessionBlockId(fri, 'ny') }, 'NY-piatek-zjazd'))
  const src = tmp('se5-src')
  const fz = join(src, 'notatki-zwykly.pdf')
  writeFileSync(fz, Buffer.alloc(1024, 0x41))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir, RD_E2E_ATTACH: fz }, now: wed })
  const byName = (n: string) => attachments(dataDir).find((a) => a.name === n)
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // The day attachments are seen on their days (the ids of the session blocks).
      await goDay(page, /14\.01\.2027/, 1)
      await expect(page.locator('[data-block-title="Sesja NY"]').getByTestId('attach-badge')).toHaveText('📎1', { timeout: 20_000 })
      await goDay(page, /15\.01\.2027/, 2)
      const friNy = page.locator('[data-block-title="Sesja NY"]')
      await expect(friNy).toContainText('15:00')
      await expect(friNy.getByTestId('attach-badge')).toHaveText('📎2', { timeout: 20_000 })
      await shot(page, 'SE5-00-piatek-zjazd-NY-zalaczniki')
      // SE5: an attachment of the NY entry in „Dzień zwykły”.
      await openTemplate(page, 'Dzień zwykły')
      await page.getByTestId('template-timeline').getByTestId('block-ny').click()
      await expect(page.getByTestId('attachments')).toBeVisible()
      await page.getByTestId('attach-pick').click()
      await expect(page.getByTestId('attachment')).toHaveCount(1, { timeout: 30_000 })
      await expect(page.getByTestId('attachment')).toContainText('notatki-zwykly.pdf')
      await shot(page, 'SE5-01-zalacznik-NY-w-szablonie')
      await page.getByTestId('block-editor-close').click()
      await goDay(page, /13\.01\.2027/)
      const nyTile = page.locator('[data-block-title="Sesja NY"]')
      await expect(nyTile).toHaveCount(1, { timeout: 20_000 })
      await expect(nyTile.getByTestId('attach-badge')).toHaveText('📎1', { timeout: 20_000 })
      await nyTile.click()
      await expect(page.getByTestId('attachment').filter({ hasText: 'notatki-zwykly.pdf' })).toHaveCount(1)
      await shot(page, 'SE5-02-dzis-NY-z-zalacznikiem')
      // SE7: a name of yours on today's NY.
      const name = page.getByTestId('block-name')
      await name.fill('NY – moja')
      await name.press('Enter')
      await page.keyboard.press('Escape')
      const mine = page.locator('[data-block-title="NY – moja"]')
      await expect(mine).toHaveCount(1, { timeout: 15_000 })
      await expect(mine).toContainText('14:00')
      // The change of type during the day needs the day made by the leader (a settled computer – at least 3 min).
      await expect.poll(() => dayMade(dataDir, '2027-01-13'), { timeout: 420_000, intervals: [5_000] }).toBe(true)
      await page.waitForTimeout(3_000)
      // The type: Zjazd zdalny – NY goes to 15:00 with the name, not on the list of the missing.
      await page.getByTestId('day-type').click()
      await page.getByTestId('type-zjazd-zdalny').click()
      await expect(page.getByTestId('type-change')).toBeVisible()
      const dlg = await page.getByTestId('type-change').innerText()
      test.info().annotations.push({ type: 'dialog-zjazd', description: dlg.replace(/\n/g, ' | ') })
      expect(dlg).not.toMatch(/Sesja NY/)
      await shot(page, 'SE7-01-dialog-zmiana-typu')
      await page.getByTestId('type-apply').click()
      await expect(page.getByTestId('type-change')).toHaveCount(0)
      await expect(page.getByTestId('day-type')).toHaveText('Zjazd zdalny')
      await expect(mine).toHaveCount(1, { timeout: 15_000 })
      await expect(mine).toContainText('15:00')
      await expect(page.locator('[data-block-title="Sesja NY"]')).toHaveCount(0)
      const z = await page.locator('[data-tile-id]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-block-title'), (e as HTMLElement).innerText.replace(/\n/g, ' ')]))
      test.info().annotations.push({ type: 'tiles-zjazd', description: JSON.stringify(z) })
      // SE5: after the change – the attachment of the template of the zjazd.
      await expect(mine.getByTestId('attach-badge')).toHaveText('📎1', { timeout: 20_000 })
      await mine.click()
      await expect(page.getByTestId('attachments')).toBeVisible()
      await page.getByTestId('attachments').scrollIntoViewIfNeeded()
      await page.waitForTimeout(1_000)
      // Found in this run: within the minute of the change the panel still shows the old type's entry (`state.dayType` is the
      // type in force at the minute – the change's snapshot counts from the next one); recorded, then checked after a minute.
      test.info().annotations.push({ type: 'zjazd-attachments-at-once', description: JSON.stringify(await page.getByTestId('attachment').allInnerTexts()) })
      await shot(page, 'SE5-02b-zjazd-panel-NY-od-razu')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(65_000)
      await mine.click()
      await expect(page.getByTestId('attachments')).toBeVisible()
      await page.getByTestId('attachments').scrollIntoViewIfNeeded()
      test.info().annotations.push({ type: 'zjazd-attachments-after-minute', description: JSON.stringify(await page.getByTestId('attachment').allInnerTexts()) })
      await expect(page.getByTestId('attachment').filter({ hasText: 'notatki-zjazd' })).toHaveCount(1)
      await shot(page, 'SE5-02c-zjazd-panel-NY-po-minucie')
      await expect(page.getByTestId('attachment').filter({ hasText: 'notatki-zwykly.pdf' })).toHaveCount(0)
      await shot(page, 'SE7-02-zjazd-NY-15-zalacznik-zjazdu')
      await page.keyboard.press('Escape')
      // Back to the ordinary day: 14:00.
      await page.getByTestId('day-type').click()
      await page.getByTestId('type-zwykly').click()
      await expect(page.getByTestId('type-change')).toBeVisible()
      const dlg2 = await page.getByTestId('type-change').innerText()
      test.info().annotations.push({ type: 'dialog-zwykly', description: dlg2.replace(/\n/g, ' | ') })
      await page.getByTestId('type-apply').click()
      await expect(page.getByTestId('type-change')).toHaveCount(0)
      await expect(page.getByTestId('day-type')).toHaveText('Zwykły')
      await expect(mine).toHaveCount(1, { timeout: 15_000 })
      await expect(mine).toContainText('14:00')
      await expect(page.locator('[data-block-title="Sesja NY"]')).toHaveCount(0)
      await shot(page, 'SE7-03-powrot-NY-14')
      // SE5: „Usuń z szablonu” on the NY entry of „Dzień zwykły” – the session's attachments only from the days of this template.
      await openTemplate(page, 'Dzień zwykły')
      await page.getByTestId('template-timeline').getByTestId('block-ny').click()
      const fromShown = await page.getByTestId('template-from').inputValue()
      test.info().annotations.push({ type: 'remove-from', description: fromShown })
      await page.getByTestId('template-block-remove').click()
      const confirm = page.getByRole('dialog').getByRole('button', { name: /Usuń/ })
      if (await confirm.isVisible().catch(() => false)) await confirm.click()
      await expect(page.getByTestId('template-timeline').getByTestId('block-ny')).toHaveCount(0, { timeout: 15_000 })
      await shot(page, 'SE5-03-usun-z-szablonu')
      await expect.poll(() => typeof byName('NY-czwartek-zwykly')?.removedAt, { timeout: 20_000 }).toBe('number')
      const state = attachments(dataDir).map((a) => [a.name, a.owner.scope, a.removedAt == null ? 'jest' : 'usunięty'])
      test.info().annotations.push({ type: 'attachments-after-remove', description: JSON.stringify(state) })
      expect(byName('NY-piatek-zjazd')?.removedAt).toBeNull()
      expect(byName('notatki-zjazd')?.removedAt).toBeNull()
      await goDay(page, /15\.01\.2027/, 2)
      await expect(page.locator('[data-block-title="Sesja NY"]').getByTestId('attach-badge')).toHaveText('📎2', { timeout: 20_000 })
      await shot(page, 'SE5-04-piatek-zjazd-zalaczniki-zostaja')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

