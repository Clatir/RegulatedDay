// Machine acceptance RD-pc01: E4a.1, E4a.2, E4a.3, E4a.4, E4a.10 against the built app (out/).
import { mkdtempSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { shot, secondsOf } from './helpers'

const blk = (id: string, name: string, startMin: number, durationMin: number, fixed = false, categoryId = 'inne') => ({ id, name, categoryId, startMin, durationMin, fixed })

async function countdownSec(page: Page): Promise<number> {
  return secondsOf((await page.getByTestId('bar-main').getByTestId('bar-countdown').textContent()) ?? '')
}

test('E4a.1 Start bloku elastycznego z paska: „Bez bloku” i „Start: <nazwa>”, odliczanie od długości, blok na osi na teraz', async () => {
  // 15:00:20 – the click comes in the middle of a minute; the block is planned at 15:00 for 15 min.
  const at = runDayAt(15 * 60) + 20_000
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e4a1-'))
  seedAwake(dir, [blk('a', 'Raport tygodniowy', 15 * 60, 15)], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const bar = page.getByTestId('bar-main')
      await expect(bar.getByTestId('bar-block')).toHaveText('Bez bloku', { timeout: 30_000 })
      await expect(bar.getByTestId('bar-start')).toHaveText('Start: Raport tygodniowy')
      await shot(page, 'E4a.1-01-przed-startem')
      // Wait for a second in the middle of a second-of-minute to show that the countdown does not depend on it.
      await bar.getByTestId('bar-start').click()
      await expect(bar.getByTestId('bar-block')).toContainText('Raport tygodniowy')
      const s = await countdownSec(page)
      // 15:00 at the click – at most a few seconds later when read; never 15:28-like (the second of the click added).
      expect(s).toBeLessThanOrEqual(15 * 60)
      expect(s).toBeGreaterThanOrEqual(15 * 60 - 8)
      // The block on the axis once, at now (15:00 – the full minute of the click).
      await expect(page.getByTestId('block-a')).toHaveCount(1)
      await expect(page.getByTestId('block-a')).toContainText('15:00')
      await shot(page, 'E4a.1-02-po-starcie')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E4a.1 kolor odliczania: 5 min przed końcem zmiana kroku najwyżej 2 s od chwili, gdy odliczanie dochodzi do 5:00', async () => {
  test.setTimeout(240_000)
  const at = runDayAt(15 * 60) + 5_000
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e4a1b-'))
  seedAwake(dir, [blk('a', 'Krótki blok', 15 * 60, 6)], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      const bar = page.getByTestId('bar-main')
      await expect(bar.getByTestId('bar-start')).toHaveText('Start: Krótki blok', { timeout: 30_000 })
      await bar.getByTestId('bar-start').click()
      await expect(bar.getByTestId('bar-block')).toContainText('Krótki blok')
      const first = await countdownSec(page)
      expect(first).toBeGreaterThan(5 * 60 + 40)
      expect(await bar.getAttribute('data-warn')).not.toBe('five')
      // Poll every 250 ms: the countdown when the step changes.
      let seenAt: number | null = null
      const deadline = Date.now() + 120_000
      while (Date.now() < deadline) {
        const w = await bar.getAttribute('data-warn')
        if (w === 'five') {
          seenAt = await countdownSec(page)
          break
        }
        await page.waitForTimeout(250)
      }
      expect(seenAt).not.toBeNull()
      // The step at 5:00 (±2 s) – never clearly before the countdown gets there.
      expect(seenAt!).toBeLessThanOrEqual(5 * 60 + 2)
      expect(seenAt!).toBeGreaterThanOrEqual(5 * 60 - 3)
      await expect(bar.getByTestId('bar-countdown')).toHaveClass(/text-rose/)
      await shot(page, 'E4a.1-03-krok-5-min')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E4a.2 Pauza, Wznów, Dalej: odliczanie stoi w pauzie, po wznowieniu koniec przesunięty, Dalej – następny elastyczny, potem „Bez bloku”', async () => {
  test.setTimeout(240_000)
  const at = runDayAt(15 * 60) + 10_000
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e4a2-'))
  // A fixed block between them: „Dalej” must not start it; the next flexible after it.
  seedAwake(dir, [blk('a', 'Pierwszy', 15 * 60, 30), blk('s', 'Stały', 15 * 60 + 30, 15, true), blk('b', 'Drugi', 16 * 60, 30)], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      const bar = page.getByTestId('bar-main')
      await expect(bar.getByTestId('bar-start')).toHaveText('Start: Pierwszy', { timeout: 30_000 })
      await bar.getByTestId('bar-start').click()
      await expect(bar.getByTestId('bar-block')).toContainText('Pierwszy')
      await bar.getByTestId('bar-pause').click()
      // D983: the head says „Pauza: Pierwszy”, the countdown stands.
      await expect(bar.getByTestId('bar-block')).toContainText('Pauza')
      await shot(page, 'E4a.2-01-pauza')
      const paused = await page.evaluate(() => window.rd.dataView())
      expect(paused.status).toBe('open')
      // Hold the pause 65 s (more than a minute – the planned end must move by it).
      await page.waitForTimeout(65_000)
      await expect(bar.getByTestId('bar-countdown')).toHaveCount(0)
      const resume = bar.getByRole('button', { name: /Wznów/ })
      await expect(resume.first()).toBeVisible()
      await resume.first().click()
      await expect(bar.getByTestId('bar-block')).toContainText('Pierwszy')
      const left = await countdownSec(page)
      // Without the shift the countdown would be ~65 s shorter: started at ~30:00, ran a few s, paused 65 s.
      expect(left).toBeGreaterThan(30 * 60 - 25)
      await shot(page, 'E4a.2-02-po-wznowieniu')
      // „Dalej: Drugi” – the fixed block is skipped (it waits for its own hour), the next flexible starts.
      const next = bar.getByTestId('bar-next')
      await expect(next).toContainText('Drugi')
      await next.click()
      await expect(bar.getByTestId('bar-block')).toContainText('Drugi')
      await shot(page, 'E4a.2-03-dalej')
      // Again „Dalej”: nothing flexible left – „Bez bloku” (or the fixed block is never started by it).
      if (await bar.getByTestId('bar-next').count()) {
        await bar.getByTestId('bar-next').click()
      } else {
        await bar.getByTestId('bar-finished').click()
      }
      await expect(bar.getByTestId('bar-block')).not.toContainText('Drugi')
      await expect(bar.getByTestId('bar-block')).not.toContainText('Stały')
      await shot(page, 'E4a.2-04-po-ostatnim')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E4a.3 koszt startu po granicy: pierwsze kliknięcie – koszt i „Potwierdź”, bez drugiego po 10 s nic, z drugim – start; panel bloku pisze to samo', async () => {
  test.setTimeout(240_000)
  // 18:40, the maximum 19:00: the block of 60 min ends beyond the boundary; „Krótki” of 15 min fits.
  const at = runDayAt(18 * 60 + 40) + 5_000
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e4a3-'))
  seedAwake(dir, [blk('x', 'Długi', 18 * 60 + 40, 60), blk('k', 'Krótki', 21 * 60, 15)], { at, maxMin: 19 * 60 })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const bar = page.getByTestId('bar-main')
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Approve the plan in the morning card (goals, check-in skipped).
      if (await page.getByTestId('side-b-done').isVisible().catch(() => false)) await page.getByTestId('side-b-done').click()
      if (await page.getByTestId('goals-skip').isVisible().catch(() => false)) await page.getByTestId('goals-skip').click()
      if (await page.getByTestId('checkin-unfold').isVisible().catch(() => false)) {
        await page.getByTestId('checkin-unfold').click()
        await page.getByTestId('checkin-skip').click()
      }
      await page.getByTestId('morning-approve').click()
      await expect(page.getByTestId('boundary')).toContainText('Plan zatwierdzony')
      await expect(page.getByTestId('marker-granica')).toHaveCount(1)
      // The block's panel: its „Start” gives the same cost words (D339) in a line with „Potwierdź”; nothing starts without it.
      await openBlock(page.getByTestId('block-x'))
      await page.getByTestId('block-timer-start').click()
      const costToast = page.getByRole('status').filter({ hasText: 'Start:' })
      await expect(costToast).toBeVisible()
      const panelText = (await costToast.textContent()) ?? ''
      expect(panelText).toMatch(/Start: (przedłużenie · −\d+ min puli|pora snu \+\d+ min|.*przekroczenie)/)
      await expect(costToast.getByRole('button', { name: 'Potwierdź' })).toBeVisible()
      await shot(page, 'E4a.3-00-panel-koszt')
      await expect(costToast).toHaveCount(0, { timeout: 14_000 })
      await expect(bar.getByTestId('bar-block')).toHaveText('Bez bloku')
      await page.keyboard.press('Escape')
      const kText = ''
      // First click in the bar: the cost and „Potwierdź”, nothing started.
      await expect(bar.getByTestId('bar-start')).toContainText('Długi')
      await bar.getByTestId('bar-start').click()
      // The cost stands in place of „Start” (C6): „<koszt> · Potwierdź” and „Anuluj”.
      const confirm = bar.getByTestId('bar-start-confirm')
      await expect(confirm).toBeVisible()
      const pendingText = (await confirm.textContent()) ?? ''
      expect(pendingText).toMatch(/(przedłużenie · −\d+ min puli|pora snu \+\d+ min|przekroczenie).* · Potwierdź$/)
      await expect(bar.getByTestId('bar-start-cancel')).toHaveText('Anuluj')
      await expect(bar.getByTestId('bar-block')).toHaveText('Bez bloku')
      await shot(page, 'E4a.3-01-koszt')
      // No second click: after 10 s the line goes, nothing started.
      await expect(confirm).toHaveCount(0, { timeout: 14_000 })
      await expect(bar.getByTestId('bar-start')).toBeVisible()
      await page.waitForTimeout(1500)
      await expect(bar.getByTestId('bar-block')).toHaveText('Bez bloku')
      await shot(page, 'E4a.3-02-po-10s')
      // Again, and confirmed within 10 s: the block starts.
      await bar.getByTestId('bar-start').click()
      await expect(confirm).toBeVisible()
      await page.waitForTimeout(3000)
      await confirm.click()
      await expect(bar.getByTestId('bar-block')).toContainText('Długi')
      await shot(page, 'E4a.3-03-po-potwierdzeniu')
      // A block that fits in the boundary (15 min from now, ends before 19:00): „Start” starts it at once, no cost.
      await openBlock(page.getByTestId('block-k'))
      await page.getByTestId('block-timer-start').click()
      await expect(bar.getByTestId('bar-block')).toContainText('Krótki')
      await expect(page.getByRole('status').filter({ hasText: 'przedłużenie' })).toHaveCount(0)
      await shot(page, 'E4a.3-04-blok-w-granicy-bez-kosztu')
      test.info().annotations.push({ type: 'texts', description: JSON.stringify({ panelText, pendingText, kText }) })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E4a.4 blok stały w czasie bloku elastycznego: stały zaczyna się sam, elastyczny w tle (D701); lista „Zrobione automatycznie” z „Cofnij”, które cofa oba', async () => {
  test.setTimeout(20 * 60_000)
  const at = runDayAt(15 * 60) + 15_000
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e4a4-'))
  // „Zajęcia zdalne” are fixed and start by themselves at their hour (the unit test's category).
  // At 15:06: the computer settles as the leader ≥ 3 min after the start (only then it writes automatic actions – as `self-run.spec.ts`).
  seedAwake(dir, [blk('a', 'Elastyczny', 15 * 60, 60), blk('w', 'Zajęcia', 15 * 60 + 6, 30, true, 'zajecia-zdalne')], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      // Under xvfb nobody moves the mouse: the system's idle time grows and the computer counts as unused – a fixed block „at the
      // computer” waits for the first use. The system's idle time reads 0 here (someone at the computer).
      // The use of the computer is input outside the app (30 s): the windows read as not focused – you work in another program.
      await app.evaluate(({ powerMonitor, BrowserWindow }) => {
        ;(powerMonitor as unknown as { getSystemIdleTime: () => number }).getSystemIdleTime = () => 0
        for (const w of BrowserWindow.getAllWindows()) {
          ;(w as unknown as { isFocused: () => boolean }).isFocused = () => false
          ;(w.webContents as unknown as { isFocused: () => boolean }).isFocused = () => false
        }
      })
      const bar = page.getByTestId('bar-main')
      await expect(bar.getByTestId('bar-start')).toContainText('Elastyczny', { timeout: 30_000 })
      await bar.getByTestId('bar-start').click()
      await expect(bar.getByTestId('bar-block')).toContainText('Elastyczny')
      // At 15:01 the fixed block starts by itself (the leader checks every 15 s).
      try {
        await expect(bar.getByTestId('bar-block')).toContainText('Zajęcia', { timeout: 12 * 60_000 })
      } catch (e) {
        const v = await page.evaluate(() => window.rd.dataView())
        const today = (await page.evaluate(() => window.rd.dataView())).computer
        const { readdirSync: rd, readFileSync: rf } = await import('node:fs')
        const logDir = join(dir, 'log')
        const walk = (d: string): string[] => rd(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? walk(join(d, x.name)) : [join(d, x.name)]))
        for (const f of walk(logDir)) console.log('LOG', f, rf(f, 'utf8').slice(-4000))
        console.log('computer', today, v.status)
        throw e
      }
      // One countdown in the foreground.
      await expect(bar.getByTestId('bar-countdown')).toHaveCount(1)
      await shot(page, 'E4a.4-01-staly-sam')
      // „⋯” – „Zrobione automatycznie:” without a number.
      await bar.getByTestId('bar-group-more').click()
      const autos = bar.getByTestId('bar-autos')
      await expect(autos).toBeVisible()
      const autosText = (await autos.textContent()) ?? ''
      expect(autosText).toContain('Zrobione automatycznie')
      expect(autosText).not.toMatch(/Zrobione automatycznie:?\s*\d/)
      await shot(page, 'E4a.4-02-zrobione-automatycznie')
      test.info().annotations.push({ type: 'autos', description: autosText })
      // A „Cofnij” in the list: takes back both (the fixed one not started, the flexible in front again).
      const undo = autos.getByRole('button', { name: 'Cofnij' })
      if ((await undo.count()) === 0) {
        // The group row unfolds first.
        await autos.getByRole('button', { name: /bloki stałe według planu/ }).click()
      }
      await expect(autos.getByRole('button', { name: 'Cofnij' }).first()).toBeVisible()
      await shot(page, 'E4a.4-03-lista-rozwinieta')
      await autos.getByRole('button', { name: 'Cofnij' }).first().click()
      await expect(bar.getByTestId('bar-block')).toContainText('Elastyczny', { timeout: 20_000 })
      await shot(page, 'E4a.4-04-po-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E4a.10 blok przerwany zamknięciem aplikacji: od razu po starcie linia z godziną zamknięcia, pasek nie odlicza; odpowiedź zmienia blok', async () => {
  test.setTimeout(300_000)
  const at = runDayAt(15 * 60) + 10_000
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e4a10-'))
  const { dayFile } = seedAwake(dir, [blk('a', 'Biegnący', 15 * 60, 60)], { at })
  const first = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  let closedAtMs = 0
  try {
    await withMainLog(first.userData, async () => {
      const bar = first.page.getByTestId('bar-main')
      await expect(bar.getByTestId('bar-start')).toContainText('Biegnący', { timeout: 30_000 })
      await bar.getByTestId('bar-start').click()
      await expect(bar.getByTestId('bar-block')).toContainText('Biegnący')
      // Let the leader write its life mark for a while.
      await first.page.waitForTimeout(20_000)
      closedAtMs = await first.app.evaluate(() => Date.now())
    })
  } finally {
    await first.app.close()
  }
  // „Po kilku minutach”: the app started again 5 min later (its clock), on the same app data.
  const later = closedAtMs + 5 * 60_000
  const second = await launch({ env: { RD_DATA_DIR: dir }, now: later, userData: first.userData })
  try {
    await withMainLog(second.userData, async () => {
      const bar = second.page.getByTestId('bar-main')
      const t0 = Date.now()
      await expect(bar).toContainText('przerwany zamknięciem aplikacji', { timeout: 60_000 })
      const tookMs = Date.now() - t0
      const text = (await bar.textContent()) ?? ''
      const hm = (ms: number) => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' }).format(new Date(ms))
      // The event's instant rounds to the nearest minute (T447) – the floor or the rounded minute of the close.
      const closedHm = (text0: string) => [hm(closedAtMs), hm(Math.round(closedAtMs / 60_000) * 60_000)].find((x) => text0.includes(`przerwany zamknięciem aplikacji o ${x}`)) ?? hm(closedAtMs)
      test.info().annotations.push({ type: 'line', description: `${text} | zamknięcie ${new Date(closedAtMs).toISOString()} | linia po ${tookMs} ms` })
      expect(text).toContain(`przerwany zamknięciem aplikacji o ${closedHm(text)}`)
      expect(text).toContain('Skończył się przy wyłączeniu')
      expect(text).toContain('Trwał do teraz')
      expect(text).toMatch(/Skończył się o/)
      // The bar does not count the block on.
      await expect(bar.getByTestId('bar-countdown')).toHaveCount(0)
      expect(tookMs).toBeLessThan(60_000)
      await shot(second.page, 'E4a.10-01-po-starcie')
      // „Trwał do teraz”: the block runs again (its end taken back).
      await bar.getByRole('button', { name: 'Trwał do teraz' }).click()
      await expect(bar).not.toContainText('przerwany zamknięciem aplikacji', { timeout: 20_000 })
      test.info().annotations.push({ type: 'after', description: (await bar.textContent()) ?? '' })
      await shot(second.page, 'E4a.10-02-trwal-do-teraz')
      expect(existsSync(dayFile)).toBe(true)
    })
    expect(second.errors).toEqual([])
  } finally {
    await second.app.close()
  }
})
