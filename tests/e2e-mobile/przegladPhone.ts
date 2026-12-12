// Przegląd intuicyjności – wspólny pomocnik specyfikacji telefonu (`przeglad-tel-*.spec.ts`; poza CI, tylko z RD_PRZEGLAD).
// Otwiera aplikację telefonu na fałszywym OneDrive z bogatymi, zmyślonymi danymi, daje pomiar pasów ekranu i dolne menu.
import { expect, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { newRequest, newTask } from '../../src/shared/model/requests'
import { addDays } from '../../src/shared/time/zone'
import { DEFAULT_SESSIONS } from '../../src/shared/model/settings'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const DENSITY_KEY = 'rd.phone.density'

export interface OpenOpts {
  /** „Gęsta” jest domyślna w aplikacji (D899). */
  density?: 'dense' | 'normal'
  /** Domyślnie iPhone 13: 390×844. */
  viewport?: { width: number; height: number }
  /** Bezpieczne obszary jak iPhone 13 (top 47, bottom 34); null – bez nich. Domyślnie włączone. */
  insets?: { top: number; bottom: number } | null
  seed?: 'rich' | 'empty'
  /** Dodatkowe dzisiejsze bloki (do danych „rich”), np. drugi blok w tle (D977). */
  extraToday?: Record<string, unknown>[]
  /** Godzina „teraz” (0–23, może być ułamkowa, np. 10.5) w Europe/Warsaw na dzisiejszy dzień; pominięta – zegar prawdziwy. */
  hour?: number
  /** D1032: pasy energii przy osi (1.24) – w aplikacji domyślnie wyłączone; true – włączone w ustawieniach telefonu (`rd.phone.prefs`). */
  lanes?: boolean
}

/** D1032: the prefs of the phone with „Pasy energii przy osi” on – the specs of the lanes (the pools panel, the letters) set them before the start. */
export const LANES_PREFS = ['rd.phone.prefs', JSON.stringify({ energyLanes: true })] as const

const servers: PhoneServer[] = []
export async function closePhones(): Promise<void> {
  for (const s of servers.splice(0)) await s.close()
}

type Blk = Record<string, unknown>
const blk = (id: string, categoryId: string, name: string | null, startMin: number, durationMin: number, fixed: boolean, note = ''): Blk => ({ id, categoryId, name, startMin, durationMin, fixed, origin: 'user', note })

const h = (hh: number, mm = 0): number => hh * 60 + mm

/** Blok w tle (D977) o zadanym starcie – do `OpenOpts.extraToday`; `h(hh, mm)` w minutach doby. */
export const backgroundBlock = (id: string, name: string, hh: number, mm: number, durationMin: number, categoryId = 'rutyny'): Record<string, unknown> => ({ ...blk(id, categoryId, name, h(hh, mm), durationMin, true), background: true })

/** Dzisiejsze bloki 'rich' (minuty dnia logicznego = godzina zegarowa × 60). */
const TODAY: Blk[] = [
  blk('r1', 'inne', 'Poranny przegląd poczty', h(8), 15, true),
  blk('r2', 'posilek', 'Śniadanie', h(8, 30), 30, true),
  blk('r3', 'analiza', 'Analiza raportu kwartalnego', h(9, 15), 120, false),
  blk('r4', 'inne', 'Przygotowanie prezentacji na spotkanie zespołu projektowego – wersja robocza', h(11, 30), 60, false),
  blk('r5', 'posilek', 'Obiad', h(13), 45, true),
  blk('r6', 'nauka', 'Nauka hiszpańskiego', h(14), 90, false),
  blk('r7', 'sprawy', 'Zakupy spożywcze', h(15, 45), 45, false),
  blk('r8', 'regeneracja', 'Spacer', h(16, 45), 30, false),
  blk('r9', 'projekty', 'Projekt: ogród na balkonie', h(18), 120, false),
  blk('r10', 'regeneracja', 'Film wieczorem', h(20, 30), 90, false),
  // równolegle z r3 o tej samej godzinie
  { ...blk('r11', 'rutyny', 'Pranie w tle', h(9, 15), 30, true), background: true }
]
const TOMORROW: Blk[] = [
  blk('j1', 'analiza', 'Analiza danych sprzedaży', h(9), 90, false),
  blk('j2', 'posilek', 'Obiad', h(13), 45, true),
  blk('j3', 'regeneracja', 'Spacer po parku', h(17), 45, false)
]
/** Bloki w innych dniach tygodnia: przesunięcie w dniach od dziś → bloki. */
const OTHER: Record<number, Blk[]> = {
  [-1]: [blk('p1', 'analiza', 'Analiza wczorajsza', h(10), 60, true), blk('p2', 'sprawy', 'Wizyta w urzędzie', h(14), 45, true)],
  2: [blk('k1', 'nauka', 'Nauka – powtórka', h(10), 60, false), blk('k2', 'regeneracja', 'Basen', h(18), 60, true)],
  3: [blk('l1', 'inne', 'Spotkanie zespołu', h(11), 60, true), blk('l2', 'projekty', 'Projekt: ogród', h(16), 90, false)],
  4: [blk('m1', 'sprawy', 'Sprzątanie', h(10), 60, false)],
  6: [blk('n1', 'regeneracja', 'Wycieczka rowerowa', h(11), 180, true)]
}

/** Otwiera aplikację telefonu aż do ekranu „Dziś”. Zwraca serwer (fałszywy OneDrive: `srv.drive`) i dzisiejszą datę logiczną. */
export async function openPhone(page: Page, opts: OpenOpts = {}): Promise<{ srv: PhoneServer; today: string }> {
  const { density = 'dense', viewport = { width: 390, height: 844 }, seed = 'rich', hour } = opts
  const insets = opts.insets === undefined ? { top: 47, bottom: 34 } : opts.insets
  const srv = await startPhoneServer()
  servers.push(srv)
  const rich = seed === 'rich'
  const { today } = seedDrive(srv.drive, FOLDER, { today: rich ? [...TODAY, ...(opts.extraToday ?? [])] : [], ...(rich ? { tomorrow: TOMORROW } : {}) }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.48.0' })
  const put = (rel: string, rec: unknown) => srv.drive.put(`${FOLDER}/${rel}`, JSON.stringify(rec, null, 2))
  if (rich) {
    const base = JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`)!) as { dayType?: string }
    for (const [off, blocks] of Object.entries(OTHER)) {
      const date = addDays(today, Number(off))
      put(paths.day(date), { schema: 1, date, dayType: base.dayType ?? 'zwykly', wakeMin: 7 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((x) => [x.id, 'no'])), blocks })
    }
    const now = Date.now()
    let n = 0
    const task = (title: string, list: Parameters<typeof newTask>[3]['list'], extra: Partial<Parameters<typeof newTask>[3]> = {}) => {
      n++
      const rec = newTask(`t${n}`, now + n, today, { title, list, ...extra })
      put(paths.record('request', `t${n}`), rec)
    }
    task('Wymienić filtr w kuchni', 'today', { estimateMin: 30 })
    task('Zadzwonić do banku w sprawie karty', 'inbox', { estimateMin: 15 })
    task('Kupić baterie do pilota', 'inbox', { estimateMin: 10 })
    task('Odpowiedzieć na wiadomość od sąsiadki', 'today', { estimateMin: 5 })
    task('Uzupełnić dokumentację projektu dotyczącą migracji danych z poprzedniego systemu do nowego środowiska', 'inbox', { estimateMin: 90, categoryId: 'projekty' })
    task('Umówić przegląd roweru', 'inbox', { estimateMin: 10, dueDate: addDays(today, 3) })
    task('Przeczytać rozdział 4', 'inbox', { estimateMin: 45, categoryId: 'nauka' })
    task('Zamówić prezent urodzinowy', 'inbox', { estimateMin: 20, dueDate: addDays(today, 7) })
    task('Wynieść stare gazety', 'today', { estimateMin: 10 })
    task('Zaplanować weekend', 'inbox', { estimateMin: 25, doDate: addDays(today, 2) })
    task('Opłacić rachunek za internet', 'done')
    task('Odebrać paczkę z punktu', 'done')
    put(paths.record('request', 'q1'), newRequest('q1', now + 100, { person: null, estimateMin: 20, note: 'Pomoc z komputerem' }))
    put(paths.record('request', 'q2'), newRequest('q2', now + 101, { person: null, estimateMin: 15, note: 'Odkurzyć salon' }))
    put(paths.record('request', 'q3'), newRequest('q3', now + 102, { person: null, estimateMin: 30, note: 'Pomóc przy przeprowadzce regału' }))
  }
  await page.addInitScript((cfg) => void ((window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.48.0', clientId: CLIENT })
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [DENSITY_KEY, density])
  if (opts.lanes) await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [LANES_PREFS[0], LANES_PREFS[1]])
  page.on('pageerror', (e) => console.error('pageerror', e))
  await page.setViewportSize(viewport)
  // The insets of the notch and the home bar – Chromium only (CDP); WebKit (the iPhone's CI job) measures without them, which only leaves more room.
  if (insets && page.context().browser()?.browserType().name() === 'chromium') {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: insets.top, bottom: insets.bottom, left: 0, right: 0 } } as never)
  }
  if (hour !== undefined) {
    // Dzisiejszy dzień logiczny o zadanej godzinie; zegar płynie dalej (setFixedTime tylko ustawia „teraz”).
    const d = new Date(`${today}T00:00:00Z`)
    const at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + Math.round(hour * 3_600_000)
    // przesunięcie Europe/Warsaw w tym dniu
    const off = -new Date(at).getTimezoneOffset()
    void off
    const warsawOffsetMin = Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Warsaw', timeZoneName: 'shortOffset' }).formatToParts(new Date(at)).find((p) => p.type === 'timeZoneName')!.value.replace('GMT', '') || 0) * 60
    await page.clock.setFixedTime(at - warsawOffsetMin * 60_000)
  }
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  return { srv, today }
}

/** Dolne menu: dotyka `phone-nav-<ekran>` i czeka, aż ekran będzie widoczny. */
export async function go(page: Page, to: 'today' | 'week' | 'requests' | 'search' | 'more'): Promise<void> {
  await page.getByTestId(`phone-nav-${to}`).click()
  const page_ = { today: 'page-today', week: 'week', requests: 'requests', search: 'search', more: 'phone-more' }[to]
  await expect(page.getByTestId(page_).first()).toBeVisible()
}

/** Pasy ekranu: widoczne elementy z data-testid o szerokości ≥ 60 % ekranu i wysokości ≥ 16 px, posortowane po y. Do `extra` w `shot`. */
export async function bands(page: Page): Promise<{ bands: unknown[] }> {
  const list = await page.evaluate(() => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const out: { testId: string; box: { x: number; y: number; w: number; h: number }; paddingTop: number; paddingBottom: number; gap: number }[] = []
    for (const el of document.querySelectorAll('[data-testid]')) {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      if (s.display === 'none' || s.visibility === 'hidden' || r.width < vw * 0.6 || r.height < 16 || r.bottom <= 0 || r.top >= vh) continue
      out.push({
        testId: el.getAttribute('data-testid')!,
        box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
        paddingTop: parseFloat(s.paddingTop) || 0,
        paddingBottom: parseFloat(s.paddingBottom) || 0,
        gap: parseFloat(s.rowGap) || 0
      })
    }
    return out.sort((a, b) => a.box.y - b.box.y || a.box.h - b.box.h)
  })
  return { bands: list }
}

/** „Dziś” startuje z rozwiniętym planem porannym (czeka check-in, D888) – zasłania cały ekran. Zwija go „▸”; bez efektu, gdy już zwinięty. */
export async function foldMorning(page: Page): Promise<void> {
  const toggle = page.getByTestId('morning-toggle')
  if ((await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
}
