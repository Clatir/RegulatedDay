// RD-pc27 SE1–SE7: the sessions in the templates (1.26.0, D511, D515).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords, templateJson } from '../../../../src/shared/model/defaults'
import { paths } from '../../../../src/shared/data/paths'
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

/** A folder as the wizard of today makes it (the sessions in the templates). */
function seedNow(dir: string, at: number, edit?: (rel: string, value: Raw) => Raw): void {
  for (const r of records(at)) put(dir, r.rel, edit ? edit(r.rel, r.value as Raw) : r.value)
}

/** A folder of a version before D511 (1.25): the sessions in the layer of the settings, the templates without them. */
function seedOld(dir: string, at: number): void {
  for (const r of records(at)) {
    if (r.rel === paths.settings) {
      const rd = r.value as Raw
      put(dir, r.rel, { ...rd, settings: [rd.settings[0]] })
    }
  }
  for (const t of defaultTemplates()) put(dir, paths.record('template', t.id), templateJson(t))
}

const sessionsOf = (t: Raw) => {
  const vs = t.versions as Record<string, Raw>
  return Object.fromEntries(Object.entries(vs).map(([from, v]) => [from, (v.blocks as Raw[]).filter((b) => b.session).map((b) => ({ id: b.id, name: b.name, startMin: b.startMin, durationMin: b.durationMin, session: b.session }))]))
}

async function openTemplate(page: Page, name: string) {
  await page.getByTestId('nav-templates').click()
  await page.getByTestId('template-item').filter({ hasText: name }).first().click()
  await expect(page.getByTestId('template-editor')).toBeVisible()
  await expect(page.getByTestId('template-name')).toHaveValue(name)
}
const dayLabels = async (page: Page) => Promise.all([0, 1, 2, 3, 4, 5, 6].map((i) => page.getByTestId(`block-session-day-${i}`).getAttribute('aria-label')))

test('SE1 SE6 folder sprzed 1.26: przeniesienie sesji do szablonów – „Dzień zwykły” z Londyn i NY, NY według czasu Nowego Jorku, pn–pt tak; zjazd zdalny „pytaj” każdego dnia; bez kopii; „Skopiuj szablon” z sesjami', async () => {
  const now = placeLogical('2027-01-11', 10 * 60)
  const dataDir = tmp('se1')
  seedOld(dataDir, now)
  expect(templates(dataDir).map((t) => t.id).sort()).toEqual(['sobota', 'zwykly'])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect.poll(() => (read(dataDir, paths.settings).settings as Raw[]).some((c) => c.id === 'sesje-w-szablonach'), { timeout: 60_000 }).toBe(true)
      const ts = templates(dataDir)
      test.info().annotations.push({ type: 'templates', description: JSON.stringify(ts.map((t) => [t.id, t.name, t.dayType])) })
      expect(ts.filter((t) => t.name === 'Dzień zwykły')).toHaveLength(1)
      // Today (a Monday, an ordinary day): the sessions from the template.
      const titles = await page.locator('[data-tile-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-block-title')))
      test.info().annotations.push({ type: 'today-tiles', description: JSON.stringify(titles) })
      expect(titles).toEqual(expect.arrayContaining(['Sesja Londyn', 'Sesja NY']))
      expect(titles.filter((t) => t === 'Sesja NY')).toHaveLength(1)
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
      const flat = (t: Raw) => Object.values(sessionsOf(t)).flat().map((b: Raw) => ({ name: b.name, startMin: b.startMin, durationMin: b.durationMin, zone: b.session.zone, days: b.session.days }))
      expect(flat(copy)).toEqual(flat(orig))
      expect(flat(copy)).toHaveLength(2)
      await expect(page.getByTestId('template-editor')).toBeVisible()
      const tl2 = page.getByTestId('template-timeline')
      await expect(tl2.locator('[data-block-title="Sesja NY"]')).toHaveCount(1)
      await tl2.locator('[data-block-title="Sesja NY"]').click()
      await expect(page.getByTestId('block-session-zone')).toHaveValue('America/New_York')
      expect(await dayLabels(page)).toEqual(['pn: tak', 'wt: tak', 'śr: tak', 'cz: tak', 'pt: tak', 'sb: nie', 'nd: nie'])
      test.info().annotations.push({ type: 'copy-name', description: String(await page.getByTestId('template-name').inputValue()) })
      await shot(page, 'SE6-01-kopia-szablonu-NY')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SE2 wt „pytaj”, pt „nie” od jutra: we wtorek plan poranny pyta o NY, w piątek nie ma NY', async () => {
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
        test.info().annotations.push({ type: 'zwykly', description: JSON.stringify(sessionsOf(read(dataDir, 'templates/zwykly.json'))) })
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
    const tue = placeLogical('2027-01-12', 10 * 60)
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: tue })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
        if (await page.getByTestId('side-b-done').isVisible().catch(() => false)) await page.getByTestId('side-b-done').click()
        if (await page.getByTestId('goals-skip').isVisible().catch(() => false)) await page.getByTestId('goals-skip').click()
        if (await page.getByTestId('checkin-quick-save').isVisible().catch(() => false)) await page.getByTestId('checkin-quick-save').click()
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
        const titles = await page.locator('[data-tile-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-block-title')))
        test.info().annotations.push({ type: 'fri-tiles', description: JSON.stringify(titles) })
        await shot(page, 'SE2-03-piatek-bez-NY')
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
})

test('SE7 SE5 zmiana typu przenosi NY (15:00 w zjeździe) z Twoją nazwą, powrót – 14:00; załączniki wpisu sesji z szablonu', async () => {
  const wed = placeLogical('2027-01-13', 10 * 60)
  const dataDir = tmp('se7')
  // The template of „Zjazd zdalny” has NY at 15:00 (Polish time), every day „tak”.
  seedNow(dataDir, wed, (rel, v) => {
    if (rel !== 'templates/sesje-zjazd-zdalny.json') return v
    const out = structuredClone(v)
    for (const ver of Object.values(out.versions as Record<string, Raw>))
      for (const b of ver.blocks as Raw[]) if (b.session) b.session.days = ['yes', 'yes', 'yes', 'yes', 'yes', 'yes', 'yes'], b.id === 'ny' && (b.startMin = 15 * 60)
    return out
  })
  const src = tmp('se5-src')
  const fz = join(src, 'notatki-zwykly.pdf')
  const fj = join(src, 'notatki-zjazd.pdf')
  writeFileSync(fz, Buffer.alloc(1024, 0x41))
  writeFileSync(fj, Buffer.alloc(1024, 0x42))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir, RD_E2E_ATTACH: fz }, now: wed })
  const ny = () => page.locator('[data-tile-id]').filter({ has: page.locator('xpath=self::*[contains(@data-block-title, "NY")]') })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // SE5: an attachment of the NY entry in „Dzień zwykły”.
      await openTemplate(page, 'Dzień zwykły')
      await page.getByTestId('template-timeline').getByTestId('block-ny').click()
      await expect(page.getByTestId('attachments')).toBeVisible()
      await page.getByTestId('attach-pick').click()
      await expect(page.getByTestId('attachment')).toHaveCount(1, { timeout: 30_000 })
      await expect(page.getByTestId('attachment')).toContainText('notatki-zwykly.pdf')
      await shot(page, 'SE5-01-zalacznik-NY-w-szablonie')
      await page.getByTestId('block-editor-close').click()
      await page.getByTestId('nav-today').click()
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
      // The type: Zjazd zdalny – NY goes to 15:00 with the name, not on the list of the missing.
      await page.getByTestId('day-type').click()
      await page.getByTestId('type-zjazd-zdalny').click()
      await expect(page.getByTestId('type-change')).toBeVisible()
      const dlg = await page.getByTestId('type-change').innerText()
      test.info().annotations.push({ type: 'dialog-zjazd', description: dlg.replace(/\n/g, ' | ') })
      expect(dlg).not.toMatch(/brakuje[\s\S]*Sesja NY/)
      await shot(page, 'SE7-01-dialog-zmiana-typu')
      await page.getByTestId('type-apply').click()
      await expect(page.getByTestId('type-change')).toHaveCount(0)
      await expect(page.getByTestId('day-type')).toHaveText('Zjazd zdalny')
      await expect(mine).toHaveCount(1, { timeout: 15_000 })
      await expect(mine).toContainText('15:00')
      await expect(page.locator('[data-block-title="Sesja NY"]')).toHaveCount(0)
      const z = await page.locator('[data-tile-id]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-block-title'), (e as HTMLElement).innerText.replace(/\n/g, ' ')]))
      test.info().annotations.push({ type: 'tiles-zjazd', description: JSON.stringify(z) })
      await shot(page, 'SE7-02-zjazd-NY-15')
      // Back to the ordinary day: 14:00.
      await page.getByTestId('day-type').click()
      await page.getByTestId('type-zwykly').click()
      await expect(page.getByTestId('type-change')).toBeVisible()
      await page.getByTestId('type-apply').click()
      await expect(page.getByTestId('type-change')).toHaveCount(0)
      await expect(page.getByTestId('day-type')).toHaveText('Zwykły')
      await expect(mine).toHaveCount(1, { timeout: 15_000 })
      await expect(mine).toContainText('14:00')
      await expect(page.locator('[data-block-title="Sesja NY"]')).toHaveCount(0)
      await shot(page, 'SE7-03-powrot-NY-14')
      void ny
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
