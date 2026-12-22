// RD-pc24: UX5.2, UX5.3 (Szablony), UX6.1 (check-in after a change of screen), UX6.2 (all-day card – click beside, empty, Esc).
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { templateJson } from '../../../../src/shared/model/defaults'
import { planBlock, templateFrom, type Template } from '../../../../src/shared/model/plan'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { readJson, settle, shot, tmp } from './helpers'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const write = (dir: string, rel: string, v: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(v, null, 2))
}

test('UX5.2 klik w pustą oś Szablonu – „Dodano blok · Cofnij”, po „Cofnij” bez nowej wersji', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux52')
  seedAwake(dataDir, [], { at })
  const empty: Template = { id: 'pusty', name: 'Pusty', dayType: 'zwykly', weekdays: [7], archived: false, versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [] }] }
  write(dataDir, paths.record('template', empty.id), templateJson(empty))
  const tpl = () => templateFrom(readJson(join(dataDir, paths.record('template', empty.id))))!
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').filter({ hasText: 'Pusty' }).click()
      const hours = page.getByTestId('template-timeline').getByTestId('timeline-hours')
      await hours.scrollIntoViewIfNeeded()
      const box = (await hours.boundingBox())!
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      const toast = page.getByRole('status').filter({ hasText: 'Dodano blok' })
      await expect(toast).toBeVisible()
      await expect(toast).toContainText('Cofnij')
      await expect.poll(() => tpl().versions.flatMap((v) => v.blocks).map((b) => [b.categoryId, b.durationMin])).toEqual([['inne', 60]])
      await page.keyboard.type('Nazwa bloku')
      await page.keyboard.press('Enter')
      await expect.poll(() => tpl().versions.flatMap((v) => v.blocks).map((b) => b.name)).toEqual(['Nazwa bloku'])
      await shot(page, 'UX5.2-01-dodano')
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => tpl().versions.flatMap((v) => v.blocks).length).toBe(0)
      await expect(page.locator('[role="dialog"]')).toHaveCount(0)
      const t = tpl()
      console.log('UX5.2 versions after undo', JSON.stringify(t.versions.map((v) => ({ from: v.from, n: v.blocks.length }))))
      expect(t.versions).toHaveLength(1)
      expect(t.versions[0]!.from).toBe('2026-01-01')
      await shot(page, 'UX5.2-02-cofniete')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX5.3 dwa szablony na ten sam dzień – ostrzeżenie, „nieużywany”, „+ Szablon” od wolnego dnia', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux53')
  seedAwake(dataDir, [], { at })
  const t = (id: string, name: string, weekdays: number[]): Template => ({ id, name, dayType: 'weekend', weekdays, archived: false, versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [planBlock({ id: `b${id}`, categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template' })] }] })
  // The default templates first (to see their weekdays), then two of one type on the same days.
  const tdir = join(dataDir, 'templates')
  const defaults = readdirSync(tdir).map((n) => templateFrom(readJson(join(tdir, n)))!).filter(Boolean)
  console.log('UX5.3 defaults', JSON.stringify(defaults.map((d) => [d.id, d.name, d.dayType, d.weekdays])))
  write(dataDir, paths.record('template', 'zz-a'), templateJson(t('zz-a', 'Poranek', [3, 4])))
  write(dataDir, paths.record('template', 'zz-b'), templateJson(t('zz-b', 'Wieczór', [3, 4])))
  const before = new Set(readdirSync(tdir))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-templates').click()
      const item = (name: string) => page.getByTestId('template-item').filter({ hasText: name })
      await expect(item('Wieczór').getByTestId('template-unused')).toContainText('nieużywany')
      await expect(item('Poranek').getByTestId('template-unused')).toHaveCount(0)
      await item('Wieczór').click()
      const loses = page.getByTestId('template-clash-loses')
      await expect(loses).toBeVisible()
      console.log('UX5.3 loses', await loses.innerText())
      await expect(loses).toContainText('„Poranek” wygrywa – tych dni ten szablon nie tworzy')
      await shot(page, 'UX5.3-01-przegrywa')
      await item('Poranek').click()
      const wins = page.getByTestId('template-clash-wins')
      await expect(wins).toBeVisible()
      console.log('UX5.3 wins', await wins.innerText())
      await expect(wins).toContainText('„Wieczór”')
      await shot(page, 'UX5.3-02-wygrywa')
      // Nothing blocked: the loser's weekday chips still toggle (D72) – checked by aria-pressed being there.
      await item('Wieczór').click()
      expect(await page.locator('.chip[aria-pressed="true"]').count()).toBeGreaterThan(0)
      // „+ Szablon” with a default template there: the new one starts at a free weekday, not taking the default's days.
      await page.getByTestId('template-new').click()
      await expect.poll(() => readdirSync(tdir).filter((n) => !before.has(n)).length, { timeout: 15_000 }).toBe(1)
      const fresh = templateFrom(readJson(join(tdir, readdirSync(tdir).find((n) => !before.has(n))!)))!
      const all = readdirSync(tdir).map((n) => templateFrom(readJson(join(tdir, n)))!).filter((x) => x && x.id !== fresh.id && !x.archived)
      const taken = new Set(all.filter((x) => x.dayType === fresh.dayType).flatMap((x) => x.weekdays))
      console.log('UX5.3 new template', fresh.dayType, JSON.stringify(fresh.weekdays), 'taken', JSON.stringify([...taken]))
      for (const d of fresh.weekdays) expect(taken.has(d)).toBe(false)
      await settle(page)
      await shot(page, 'UX5.3-03-nowy')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

async function toCheckin(page: Page) {
  const morning = page.getByTestId('morning-plan')
  await expect(morning).toBeVisible({ timeout: 30_000 })
  for (let i = 0; i < 6 && !(await page.getByTestId('checkin-unfold').isVisible().catch(() => false)) && !(await page.getByTestId('checkin-save').isVisible().catch(() => false)); i++) {
    const next = morning.locator('button:visible:enabled').filter({ hasText: /^(Dalej|Pomiń)$/ }).last()
    if (!(await next.isVisible().catch(() => false))) break
    await next.click()
    await settle(page)
  }
}

test('UX6.1 check-in: odpowiedzi zostają po „Sprawach”, „Pomiń” zostaje do końca dnia', async () => {
  const at = runDayAt(9 * 60)
  const dataDir = tmp('ux61')
  seedAwake(dataDir, [{ id: 'm1', categoryId: 'inne', startMin: 16 * 60, durationMin: 30, fixed: false, origin: 'user', note: '' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await toCheckin(page)
      await page.getByTestId('checkin-unfold').click()
      const groups = page.locator('[data-testid="morning-plan"] [role="radiogroup"]')
      await expect(groups).toHaveCount(8)
      await groups.nth(0).getByRole('radio', { name: 'tak' }).click()
      await groups.nth(5).getByRole('radio').nth(1).click()
      const picked = () => groups.evaluateAll((gs) => gs.map((g) => (g.querySelector('[aria-checked="true"]') as HTMLElement | null)?.innerText ?? null))
      const before = await picked()
      console.log('UX6.1 picked', JSON.stringify(before))
      await shot(page, 'UX6.1-01-odpowiedzi')
      await page.getByRole('button', { name: /^Sprawy/ }).first().click()
      await expect(page.getByTestId('case-new')).toBeVisible()
      await page.getByRole('button', { name: /^Dziś/ }).first().click()
      await expect(groups).toHaveCount(8)
      expect(await picked()).toEqual(before)
      await shot(page, 'UX6.1-02-po-powrocie')
      await page.getByTestId('checkin-skip').click()
      await expect(groups).toHaveCount(0)
      await expect(page.getByTestId('checkin-usual')).toHaveCount(0)
      await page.getByRole('button', { name: /^Sprawy/ }).first().click()
      await expect(page.getByTestId('case-new')).toBeVisible()
      await page.getByRole('button', { name: /^Dziś/ }).first().click()
      await expect(page.getByTestId('today')).toBeVisible()
      await settle(page)
      await expect(page.getByTestId('checkin-usual')).toHaveCount(0)
      await expect(page.getByTestId('checkin-save')).toHaveCount(0)
      await shot(page, 'UX6.1-03-pominiety')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX6.2 karta wydarzenia całodniowego: tytuł + klik obok zapisuje, pusta – bez wydarzenia, Esc odrzuca', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux62')
  const { today } = seedAwake(dataDir, [{ id: 'w1', categoryId: 'inne', startMin: 18 * 60, durationMin: 60, fixed: false }], { at })
  const stored = () => (existsSync(join(dataDir, 'allday')) ? readdirSync(join(dataDir, 'allday')).filter((n) => n.endsWith('.json')).map((n) => readJson(join(dataDir, 'allday', n)) as { title: string }) : [])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('block-w1')).toBeVisible({ timeout: 30_000 })
      const card = page.getByTestId('allday-card')
      const beside = async () => {
        const c = (await card.boundingBox())!
        await page.mouse.click(Math.max(5, c.x - 40) < 200 ? c.x + c.width + 30 : c.x - 40, c.y + c.height + 60)
      }
      // Title + click beside: saved.
      await page.getByTestId(`allday-cell-${today}`).click()
      await expect(card).toBeVisible()
      await page.getByTestId('allday-title').fill('Urodziny')
      await shot(page, 'UX6.2-01-karta')
      await beside()
      await expect(card).toBeHidden()
      await expect.poll(() => stored().map((e) => e.title), { timeout: 15_000 }).toEqual(['Urodziny'])
      // Empty card + click beside: closes, nothing written.
      await page.getByTestId(`allday-cell-${today}`).click({ position: { x: 600, y: 8 } }).catch(async () => page.getByTestId(`allday-cell-${today}`).click())
      await expect(card).toBeVisible()
      await beside()
      await expect(card).toBeHidden()
      await page.waitForTimeout(1000)
      expect(stored().map((e) => e.title)).toEqual(['Urodziny'])
      // Title + Esc: discarded.
      await page.getByTestId(`allday-cell-${today}`).click({ position: { x: 600, y: 8 } }).catch(async () => page.getByTestId(`allday-cell-${today}`).click())
      await expect(card).toBeVisible()
      await page.getByTestId('allday-title').fill('Odrzucone')
      await page.keyboard.press('Escape')
      await expect(card).toBeHidden()
      await page.waitForTimeout(1000)
      expect(stored().map((e) => e.title)).toEqual(['Urodziny'])
      // Bad dates: the card stays with a message.
      await page.getByTestId(`allday-cell-${today}`).click({ position: { x: 600, y: 8 } }).catch(async () => page.getByTestId(`allday-cell-${today}`).click())
      await expect(card).toBeVisible()
      await page.getByTestId('allday-title').fill('Złe daty')
      // „Do” before „Od”: the day before.
      const [d, m, y] = (await page.getByTestId('allday-start').inputValue()).split('.')
      const prev = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d) - 1))
      const prevText = `${String(prev.getUTCDate()).padStart(2, '0')}.${String(prev.getUTCMonth() + 1).padStart(2, '0')}.${prev.getUTCFullYear()}`
      await page.getByTestId('allday-end').fill(prevText)
      await page.getByTestId('allday-end').press('Tab').catch(() => undefined)
      console.log('UX6.2 end typed', prevText, 'field now', await page.getByTestId('allday-end').inputValue())
      await beside()
      await page.waitForTimeout(800)
      const stays = await card.isVisible()
      const msg = stays ? await card.innerText() : ''
      console.log('UX6.2 bad dates: card stays', stays, JSON.stringify(msg.slice(0, 300)))
      await shot(page, 'UX6.2-02-zle-daty')
      expect(stays).toBe(true)
      await expect(page.getByTestId('allday-dates-problem')).toBeVisible()
      expect(stored().map((e) => e.title)).toEqual(['Urodziny'])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
