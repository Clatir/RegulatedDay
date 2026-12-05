/**
 * Przegląd intuicyjności – komputer, grupa „pc-pasek”: pasek pulpitu, panel ikony, „Do skrzynki”, okno główne przy różnych
 * szerokościach i skalowaniu. Przechodzenie ekranów ze zrzutami i pomiarem (nie test regresji). Tylko z RD_PRZEGLAD=<folder>.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { logicalMinuteOf } from '../../src/shared/time/day'
import { dataOpen, launch, logicalToday, openBlock, settledBarBounds, viewPage, withMainLog } from './app'
import { PRZEGLAD, shot } from './przegladShot'
import { seedAwake } from './seedAwake'

test.skip(!PRZEGLAD, 'przegląd intuicyjności – tylko z RD_PRZEGLAD')
test.setTimeout(240_000)

const G = 'pc-pasek'
const BAR_TITLE = 'Regulated Day – pasek'
const PANEL_TITLE = 'Regulated Day – panel'

const win = (app: ElectronApplication, title: string) =>
  app.evaluate(({ BrowserWindow }, t) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === t)
    return w ? { visible: w.isVisible(), bounds: w.getBounds(), onTop: w.isAlwaysOnTop(), focusable: w.isFocusable() } : null
  }, title)

/** Rozmiar okna paska po ustaleniu się wysokości. */
async function barSize(app: ElectronApplication) {
  const b = await settledBarBounds(app)
  return { barWindow: { width: b.width, height: b.height } }
}

/** Zrzut strony paska z rozmiarem jego okna. */
async function barShot(app: ElectronApplication, bar: Page, name: string, opis: string, more: Record<string, unknown> = {}) {
  const size = await barSize(app)
  return shot(bar, G, name, opis, { ...size, ...more })
}

/** Opis kontrolek strony: napis, title, aria-label, rozmiar. */
const controls = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button, [role="button"], input, [aria-label], [title]')]
      .filter((el) => el.getBoundingClientRect().width > 0)
      .map((el) => {
        const r = el.getBoundingClientRect()
        return {
          id: el.getAttribute('data-testid') ?? '',
          text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 50),
          aria: el.getAttribute('aria-label') ?? '',
          title: el.getAttribute('title') ?? '',
          w: Math.round(r.width),
          h: Math.round(r.height)
        }
      })
  )

const out: Record<string, unknown> = {}
const note = (k: string, v: unknown) => {
  out[k] = v
  mkdirSync(join(PRZEGLAD, G), { recursive: true })
  writeFileSync(join(PRZEGLAD, G, '_notatki.json'), JSON.stringify(out, null, 1))
}

test('A0. Pasek bez folderu danych', async () => {
  const { app, page, userData } = await launch()
  try {
    await withMainLog(userData, async () => {
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-desktop')).toBeVisible()
      await expect.poll(async () => (await win(app, BAR_TITLE))?.visible, { timeout: 30_000 }).toBe(true)
      await barShot(app, bar, '01-pasek-bez-folderu', 'Pasek pulpitu (strona paska) uruchomiony bez folderu danych (kreator pierwszego uruchomienia w oknie głównym): jedna linia.')
      note('A0-kontrolki', await controls(bar))
      note('A0-tekst', await bar.getByTestId('bar-desktop').innerText())
      await shot(page, G, '02-okno-glowne-bez-folderu', 'Okno główne bez folderu danych (kreator pierwszego uruchomienia).')
    })
  } finally {
    await app.close()
  }
})

/** Dzień testowy: blok do startu „teraz”, trzy późniejsze (w tym o długiej nazwie i 15-minutowy). */
function seedDay(dataDir: string) {
  const today = logicalToday()
  const now = logicalMinuteOf(today, Date.now())
  const start = Math.max(4 * 60 + 5, Math.floor((now - 10) / 5) * 5)
  seedAwake(dataDir, [
    { id: 'p', categoryId: 'inne', startMin: start, durationMin: 120, fixed: false, name: 'Pisanie raportu kwartalnego' },
    { id: 'z', categoryId: 'inne', startMin: start + 180, durationMin: 30, fixed: false, name: 'Zakupy spożywcze' },
    { id: 'd', categoryId: 'inne', startMin: start + 240, durationMin: 60, fixed: false, name: 'Przygotowanie bardzo długiej prezentacji dla zespołu projektowego o nowym kwartale' },
    { id: 'k', categoryId: 'inne', startMin: start + 320, durationMin: 15, fixed: false, name: 'Krótki telefon' }
  ])
  return { today, start }
}

test('A1. Pasek: dzień z blokami – stany', async () => {
  test.skip(logicalMinuteOf(logicalToday(), Date.now()) > 28 * 60 - 400, 'za późno w dobie logicznej')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pasek-'))
  seedDay(dataDir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await expect.poll(async () => (await win(app, BAR_TITLE))?.visible, { timeout: 30_000 }).toBe(true)
      await expect(bar.getByTestId('bar-desktop')).toBeVisible()
      await dataOpen(page)
      await page.waitForTimeout(1500)
      note('A1-bez-biegnacego-tekst', await bar.getByTestId('bar-desktop').innerText())
      note('A1-bez-biegnacego-kontrolki', await controls(bar))
      await barShot(app, bar, '03-pasek-dzien-bez-biegnacego-bloku', 'Pasek pulpitu (strona paska) przy zasianym dniu z 4 blokami, żaden nie biegnie – po starcie aplikacji, bez żadnych kliknięć.')
      await shot(page, G, '04-okno-glowne-dzis-start', 'Okno główne „Dziś” 1400x900, zasiany dzień, nic nie biegnie.')
    })
  } finally {
    await app.close()
  }
})
