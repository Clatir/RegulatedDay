// RD-pc18: 1.60.0-SO.1 (words with explanations), SO.2 (F1 – „Mysz”, F2, Ctrl+C / Ctrl+V), SO.3 („Prośby – …”, „bez osoby”), SO.4 („Niezamknięte dni”).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { GLOSSARY } from '../../../../src/renderer/features/help/glossary'
import { placeLogical } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { shot, tmpData } from './helpers'

const glossary = new Map(GLOSSARY.map((t) => [t.id, t.text]))

test('1.60.0-SO.1 – objaśnienia w miejscu: G E B C, przyjęte, granica, liczby kosztu', async () => {
  const at = runDayAt()
  const dataDir = tmpData('so1')
  const { today } = seedAwake(dataDir, [{ id: 'k', categoryId: 'analiza', name: 'Raport', startMin: 16 * 60, durationMin: 90, fixed: false, origin: 'user' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-k')).toBeVisible({ timeout: 30_000 })
      // The legend of the lanes (G · E · B · C) is behind „?” when the lanes are on the axis.
      // D1032 (1.63.0): the lanes (and their legend) only with „Pasy energii przy osi” on – switched on in Ustawienia.
      await page.evaluate(() => (window as unknown as { rd: { setPrefs: (p: unknown) => Promise<unknown> } }).rd.setPrefs({ energyLanes: true }))
      await page.reload()
      await expect(page.getByTestId('block-k')).toBeVisible({ timeout: 30_000 })
      const toggle = page.getByTestId('energy-legend-toggle')
      console.log('legend toggle', await toggle.count())
      if (await toggle.count()) await toggle.click()
      const terms = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('[data-term]')].map((e) => ({ id: e.dataset.term, text: e.textContent?.trim(), title: e.getAttribute('title'), deco: getComputedStyle(e).textDecorationStyle, line: getComputedStyle(e).textDecorationLine }))
      )
      console.log('terms', JSON.stringify(terms, null, 1))
      await shot(page, '1.60.0-SO.1-00-legenda-pul')
      for (const id of ['assumed', 'boundary', 'pools']) expect(terms.some((t) => t.id === id)).toBe(true)
      for (const t of terms) {
        expect(t.title, `title of ${t.id}`).toBe(glossary.get(t.id!))
        expect(t.deco).toBe('dotted')
        expect(t.line).toContain('underline')
      }
      // „Granica” of „Dzień w liczbach”.
      const g = await page.evaluate(() => {
        const dt = [...document.querySelectorAll<HTMLElement>('dt')].find((e) => e.textContent?.trim() === 'Granica')
        return dt ? { title: dt.getAttribute('title'), deco: getComputedStyle(dt).textDecorationStyle } : null
      })
      console.log('Dzień w liczbach – Granica', g, '\nglossary boundary:', glossary.get('boundary'))
      // The cost numbers: no underline, a hint with the cost, „kliknij, aby zmienić” and the scale.
      const cost = page.getByTestId('block-k-cost')
      const costInfo = await cost.evaluate((e) => ({ title: e.getAttribute('title'), deco: getComputedStyle(e).textDecorationLine, term: e.querySelector('[data-term]') != null }))
      console.log('cost', costInfo)
      expect(costInfo.title).toContain('kliknij, aby zmienić')
      expect(costInfo.deco).not.toContain('underline')
      // A click on „przyjęte” and on „propozycja granicy” makes no block.
      const tiles = () => page.locator('[data-axis="true"] [data-tile-id]').count()
      const n0 = await tiles()
      await page.locator('[data-term="assumed"]').first().click()
      await page.locator('[data-term="boundary"]').first().click()
      await page.waitForTimeout(800)
      expect(await tiles()).toBe(n0)
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.locator('[data-term="boundary"]').first().hover()
      await shot(page, '1.60.0-SO.1-01-granica-hover')
      // A click on the cost numbers still opens the cost window.
      await cost.click()
      await expect(page.getByTestId('cost-pop')).toBeVisible()
      await shot(page, '1.60.0-SO.1-02-okienko-kosztu')
      await page.keyboard.press('Escape')
      void today
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.60.0-SO.2 – F1: F2, Ctrl+C, Ctrl+V i część „Mysz”', async () => {
  const at = runDayAt()
  const dataDir = tmpData('so2')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir, RD_WORK_AREA: '1000x760' }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.keyboard.press('F1')
      const dlg = page.getByRole('dialog')
      await expect(dlg).toBeVisible()
      const text = (await dlg.textContent()) ?? ''
      for (const w of ['F2', 'Ctrl+C', 'Ctrl+V', 'Mysz']) expect(text).toContain(w)
      // Every key cell stays in its column (does not run onto the description).
      const overlaps = await dlg.evaluate((d) => {
        const out: string[] = []
        for (const row of d.querySelectorAll<HTMLElement>('tr, li, [role="row"]')) {
          const cells = [...row.children] as HTMLElement[]
          if (cells.length < 2) continue
          const a = cells[0]!.getBoundingClientRect()
          const b = cells[1]!.getBoundingClientRect()
          if (cells[0]!.scrollWidth > cells[0]!.clientWidth + 1 || (a.right > b.left + 1 && a.top < b.bottom && b.top < a.bottom)) out.push(row.textContent ?? '')
        }
        return out
      })
      console.log('overlaps', overlaps)
      expect(overlaps).toEqual([])
      await shot(page, '1.60.0-SO.2-01-f1-gora')
      await dlg.evaluate((d) => {
        for (const el of [d, ...d.querySelectorAll<HTMLElement>('*')]) if (el.scrollHeight > el.clientHeight + 4) el.scrollTop = el.scrollHeight
      })
      await page.waitForTimeout(300)
      await shot(page, '1.60.0-SO.2-02-f1-koniec')
      const mouse = text.slice(text.indexOf('Mysz'))
      console.log('Mysz part:', mouse.slice(0, 600))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.60.0-SO.3 – „Sprawy”: licznik „Prośby – …”, prośba bez osoby', async () => {
  const at = runDayAt()
  const dataDir = tmpData('so3')
  const { today } = seedAwake(dataDir, [], { at })
  // A person „Ania”; a request with her and one without a person, both done today (the counter), and two queued ones.
  const rdFile = join(dataDir, 'rd.json')
  const rd = JSON.parse(readFileSync(rdFile, 'utf8'))
  writeFileSync(rdFile, JSON.stringify({ ...rd, people: [{ id: 'ania', name: 'Ania', archived: false }] }, null, 2))
  mkdirSync(join(dataDir, 'requests'), { recursive: true })
  const req = (id: string, person: string | null, note: string) =>
    writeFileSync(join(dataDir, 'requests', `${id}.json`), JSON.stringify({ schema: 1, id, kind: 'request', person, estimateMin: 20, note, createdAt: at - 5000, state: 'queued', day: null, block: null, list: 'inbox', listDay: null, doneAt: null }))
  req('q1', 'ania', 'pomoc przy regale')
  req('q2', null, 'odebrać paczkę')
  let n = 0
  const ev = (k: string, t: number, extra: Record<string, unknown>) => JSON.stringify({ id: `seed-${today}-${n}`, c: 'seed', n: n++, t, l: t, v: 1, day: today, dom: 'timer', k, at: t, ...extra })
  const lines = [
    ev('request.start', placeLogical(today, 10 * 60), { request: 'r-a', mode: 'now', person: 'ania', estimateMin: null, hardEndAt: null }),
    ev('request.end', placeLogical(today, 10 * 60 + 20), { request: 'r-a' }),
    ev('request.start', placeLogical(today, 11 * 60), { request: 'r-n', mode: 'now', person: null, estimateMin: null, hardEndAt: null }),
    ev('request.end', placeLogical(today, 11 * 60 + 15), { request: 'r-n' })
  ]
  mkdirSync(join(dataDir, 'log', today.slice(0, 4), today), { recursive: true })
  writeFileSync(join(dataDir, 'log', today.slice(0, 4), today, 'seed.jsonl'), lines.join('\n') + '\n')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      const body = (await page.getByTestId('requests').textContent()) ?? ''
      const counter = body.match(/Prośby – dziś:[^\n]*?(?=Skrzynka|$)/)?.[0] ?? ''
      console.log('counter:', counter.slice(0, 200))
      expect(body).toContain('Prośby – dziś:')
      expect(body).not.toContain('osoba: ?')
      expect(body).toContain('bez osoby')
      await shot(page, '1.60.0-SO.3-01-sprawy')
      // The filter of the person has „bez osoby”.
      const opts = await page.locator('select option').allTextContents()
      console.log('options', opts.join(' | '))
      expect(opts.join('|')).toContain('bez osoby')
      expect(opts.join('|')).not.toContain('osoba: ?')
      // The ritual card (opened now, Ctrl K „Jak minął dzień?”) – no „osoba: ?”.
      await page.getByTestId('nav-today').click()
      const html = await page.content()
      expect(html).not.toContain('osoba: ?')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.60.0-SO.4 – „Niezamknięte dni”: zdanie pod każdym przyciskiem, „co się zmieni:”', async () => {
  const at = runDayAt()
  const dataDir = tmpData('so4')
  const { today } = seedAwake(dataDir, [], { at })
  const yesterday = addDays(today, -1)
  seedPlainDay(dataDir, yesterday)
  const t = placeLogical(yesterday, 7 * 60)
  mkdirSync(join(dataDir, 'log', yesterday.slice(0, 4), yesterday), { recursive: true })
  writeFileSync(join(dataDir, 'log', yesterday.slice(0, 4), yesterday, 'seed.jsonl'), JSON.stringify({ id: `seed-${yesterday}-0`, c: 'seed', n: 0, t, l: t, v: 1, day: yesterday, dom: 'meta', k: 'presence.first', at: t }) + '\n')
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: addDays(today, -3) }, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const card = page.getByTestId('unclosed-days')
      await expect(card).toBeVisible({ timeout: 30_000 })
      const effects = await page.getByTestId('unclosed-effects').locator('li').allTextContents()
      console.log('effects', effects)
      expect(effects).toHaveLength(4)
      ;['Jak zapisano', 'Popraw', 'Wolne', 'Nie pamiętam'].forEach((w, k) => expect(effects[k]).toMatch(new RegExp(`^„?${w}”? – `)))
      const text = (await card.textContent()) ?? ''
      expect(text).toContain('co się zmieni')
      expect(text).not.toContain('skutek:')
      await shot(page, '1.60.0-SO.4-01-karta')
      // „Wolne” does what its sentence says: the day closed as free.
      await page.getByTestId(`unclosed-free-${yesterday}`).click()
      await expect(page.getByTestId(`unclosed-${yesterday}`)).toHaveCount(0, { timeout: 15_000 })
      await shot(page, '1.60.0-SO.4-02-po-wolne')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
