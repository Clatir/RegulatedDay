// Przegląd intuicyjności, telefon: MAKIETY „po” do raportu (grupa zrzutów „makiety”). Poza CI – tylko z RD_PRZEGLAD.
// To prawdziwa aplikacja (iPhone 13, 390×844, „Gęsta”), do której spec wstrzykuje CSS/DOM tak, żeby ekran wyglądał jak po
// proponowanej zmianie, z tą samą treścią. Niczego w `src/` nie zmieniamy; para `…-przed` / `…-po` powstaje w tym samym stanie.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { PRZEGLAD, shot } from '../e2e/przegladShot'
import { bands, closePhones, foldMorning, go, openPhone } from './przegladPhone'

test.skip(!PRZEGLAD, 'przegląd intuicyjności – tylko z RD_PRZEGLAD')
test.afterEach(closePhones)

const G = 'makiety'
type Rec = Record<string, unknown>
const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
const KB = 336

async function dzis(page: Page): Promise<void> {
  // D1032: the review of the mock-ups measured the pools panel beside the axis – the lanes on in the settings.
  await openPhone(page, { hour: 10.5, lanes: true })
  await foldMorning(page)
  await settle(page)
}

/** Symulowana klawiatura iOS (jak w `przeglad-tel-przeplywy`). */
const KBD_JS = ([kb]: readonly [number]) => {
  const d = document.createElement('div')
  d.id = '__kbd'
  d.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${kb}px;background:#8e8e93;color:#111;z-index:2147483647;display:flex;align-items:flex-start;justify-content:center;padding-top:20px;font:600 14px sans-serif;pointer-events:none`
  d.textContent = `klawiatura iOS – symulacja (${kb} px)`
  document.body.appendChild(d)
}

const r1 = (n: number) => Math.round(n * 10) / 10

// ---------------------------------------------------------------- M1 dolne menu
test('M1: dolne menu – cztery warianty', async ({ page }) => {
  await dzis(page)
  const NAV = '[data-testid="phone-nav"]'
  const orig = await page.evaluate((s) => document.querySelector(s)!.innerHTML, NAV)
  const measure = () =>
    page.evaluate(() => {
      const out: Rec = {}
      for (const id of ['today', 'week', 'quick', 'requests', 'search', 'more']) {
        const el = document.querySelector(`[data-testid="phone-nav-${id}"]`)
        if (!el) continue
        const b = el.getBoundingClientRect()
        out[id] = { x: Math.round(b.x * 10) / 10, w: Math.round(b.width * 10) / 10, centerX: Math.round((b.x + b.width / 2) * 10) / 10 }
      }
      const c = document.querySelector('[data-testid="phone-nav-quick"] > span, [data-mk="fab"]')?.getBoundingClientRect()
      out.plusShape = c ? { x: Math.round(c.x * 10) / 10, y: Math.round(c.y), w: Math.round(c.width), h: Math.round(c.height), centerX: Math.round((c.x + c.width / 2) * 10) / 10 } : null
      const p = document.querySelector('[data-testid="phone-nav-panel"]')!.getBoundingClientRect()
      out.navPanel = { y: Math.round(p.y), h: Math.round(p.height) }
      out.screenCenterX = window.innerWidth / 2
      return out
    })
  const reset = () =>
    page.evaluate(
      ([s, html]) => {
        document.querySelectorAll('[data-mk]').forEach((e) => e.remove())
        document.querySelector(s!)!.innerHTML = html!
      },
      [NAV, orig] as const
    )
  const PLUS_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>'
  const clip = async (name: string, opis: string, h: number) => {
    await settle(page)
    const m = await measure()
    await shot(page, G, name, opis, { ...m, ...(await bands(page)), cropBottom: h })
  }

  await clip('m1-w0', 'Dolne menu jak jest: „+” jako koło 40 px w osobnym polu 56 px; środek koła 33 px na lewo od środka ekranu.', 150)

  // W1: sześć równych pozycji, „+” jak zwykła pozycja
  await reset()
  await page.evaluate((svg) => {
    const q = document.querySelector('[data-testid="phone-nav-quick"]') as HTMLElement
    q.className = 'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 self-stretch text-[10px] leading-none text-lamp'
    q.innerHTML = `${svg}<span class="whitespace-nowrap">Dodaj</span>`
  }, PLUS_SVG)
  await clip('m1-w1', 'Wariant 1: sześć równych pozycji; „+” bez koła – znak 20 px w kolorze akcentu i podpis „Dodaj” 10 px.', 150)

  // W2: pięć pozycji, „+” (koło 40) na środku, „Szukaj” usunięte
  await reset()
  await page.evaluate(() => document.querySelector('[data-testid="phone-nav-search"]')!.remove())
  // kolejność Dziś · Tydzień · „+” · Sprawy · Więcej – już jest
  await clip('m1-w2', 'Wariant 2: pięć pozycji (Dziś · Tydzień · „+” · Sprawy · Więcej); koło „+” dokładnie na środku ekranu, „Szukaj” przeniesione do „Więcej”.', 150)

  // W3: pięć zakładek + pływający „+”
  await reset()
  await page.evaluate(() => {
    document.querySelector('[data-testid="phone-nav-quick"]')!.remove()
    const fab = document.createElement('button')
    fab.setAttribute('data-mk', 'fab')
    fab.setAttribute('aria-label', 'Szybki wpis do Skrzynki')
    const top = document.querySelector('[data-testid="phone-nav-panel"]')!.getBoundingClientRect().top
    fab.className = 'flex items-center justify-center rounded-full border border-lamp/60 bg-lamp-soft text-lamp'
    fab.style.cssText = `position:fixed;z-index:30;width:52px;height:52px;right:16px;top:${top - 12 - 52}px;font-size:30px;line-height:1;background-color:var(--color-panel,#2b2630);box-shadow:0 6px 16px rgba(0,0,0,.55)`
    fab.innerHTML = '<span style="position:absolute;inset:0;border-radius:9999px;background:var(--color-lamp-soft)"></span><span style="position:relative">+</span>'
    document.body.appendChild(fab)
  })
  await clip('m1-w3', 'Wariant 3: pięć równych zakładek; „+” jako pływający okrągły przycisk 52 px, 16 px od prawej krawędzi i 12 px nad menu.', 215)
})

// ---------------------------------------------------------------- M2 szybki wpis nad klawiaturą
test('M2: szybki wpis nad klawiaturą', async ({ page }) => {
  await dzis(page)
  await page.getByTestId('phone-nav-quick').tap()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(400)
  const title = page.getByTestId('quick-title')
  await title.tap()
  // D1125: the saves stand with a title.
  await title.fill('Kupić baterie')
  const m = (kbTop: number) =>
    page.evaluate((kt) => {
      const rel = (id: string) => {
        const b = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect()
        return { y: Math.round(b.y), bottom: Math.round(b.bottom), x: Math.round(b.x), w: Math.round(b.width), h: Math.round(b.height), bottomRelKeyboardTop: Math.round(b.bottom - kt) }
      }
      return { klawiaturaGora: kt, pole: rel('quick-title'), przycisk: rel('quick-save') }
    }, kbTop)
  await page.evaluate(KBD_JS, [KB] as const)
  await shot(page, G, 'm2-przed', 'Szybki wpis po „+” z symulowaną klawiaturą 336 px: arkusz przy dolnej krawędzi ekranu, pole i „Dodaj” pod klawiaturą (jak realnie: iOS nie podnosi układu).', await m(844 - KB))
  await page.evaluate(
    ([kb]) => {
      const s = document.querySelector('[data-testid="phone-quick-sheet"]') as HTMLElement
      s.style.bottom = `${kb}px`
      const panel = s.children[1] as HTMLElement
      panel.style.paddingBottom = '0'
    },
    [KB] as const
  )
  await settle(page)
  await shot(page, G, 'm2-po', 'Ten sam arkusz podniesiony o wysokość klawiatury (bottom: 336 px, bez dolnego bezpiecznego obszaru w arkuszu); pole i „Dodaj” w całości nad klawiaturą.', await m(844 - KB))
})

// ---------------------------------------------------------------- M3 oś dnia – dodawanie dotknięciem
/** Przewija „Dziś” tak, żeby godzina `hh` (zegarowa) była przy górze widocznego obszaru osi. */
async function scrollToHour(page: Page, hh: number): Promise<void> {
  await page.evaluate((h) => {
    const s = document.querySelector('[data-testid="day-scroll"]') as HTMLElement
    const axis = document.querySelector('[data-testid="timeline-axis"]') as HTMLElement
    const lo = Number(axis.dataset.lo)
    const ppm = Number(axis.dataset.ppm)
    const y = axis.getBoundingClientRect().top + (h * 60 - lo) * ppm
    s.scrollTop += y - s.getBoundingClientRect().top - 4
  }, hh)
  await settle(page)
}

test('M3: oś dnia – dodawanie dotknięciem', async ({ page }) => {
  await dzis(page)
  await scrollToHour(page, 11)
  const AX = '[data-testid="timeline-axis"]'
  const rects = () =>
    page.evaluate((ax) => {
      const axis = document.querySelector(ax) as HTMLElement
      const layer = axis.querySelector(':scope > div.absolute.inset-y-0') as HTMLElement
      const pools = document.querySelector('[data-testid="pools-panel"]')!
      const rc = (e: Element | null) => (e ? { x: Math.round(e.getBoundingClientRect().x), y: Math.round(e.getBoundingClientRect().y), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) } : null)
      return { warstwaKafelkow: rc(layer), pasPlus: rc(document.querySelector('[data-mk="strip"]')), duch: rc(document.querySelector('[data-mk="ghost"]')), pasPul: rc(pools), os: rc(axis) }
    }, AX)
  const full = async (name: string, opis: string) => {
    await settle(page)
    await shot(page, G, name, opis, { ...(await rects()), ...(await bands(page)) })
  }
  await full('m3-przed', 'Oś „Dziś” przewinięta na 11:00–20:00, jak jest: wolne miejsce 17:15–18:00 jest puste i dotknięcie go nic nie robi.')

  // Wariant A: „duch” kafelka 17:15–18:00 w wolnym miejscu
  await page.evaluate((ax) => {
    const axis = document.querySelector(ax) as HTMLElement
    const layer = axis.querySelector(':scope > div.absolute.inset-y-0') as HTMLElement
    const lo = Number(axis.dataset.lo)
    const ppm = Number(axis.dataset.ppm)
    const g = document.createElement('div')
    g.setAttribute('data-mk', 'ghost')
    g.style.cssText = `position:absolute;left:0;width:100%;top:${(17 * 60 + 15 - lo) * ppm}px;height:${45 * ppm}px;box-sizing:border-box;border:1.5px dashed var(--color-lamp);border-radius:3px;background:var(--color-lamp-soft);color:var(--color-lamp);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:500;pointer-events:none`
    g.textContent = '+ Blok 17:15'
    layer.appendChild(g)
  }, AX)
  await full('m3-a', 'Wariant A: dotknięcie wolnego miejsca 17:15–18:00 pokazuje przerywanego „ducha” kafelka z napisem „+ Blok 17:15”; drugie dotknięcie otwierałoby szkic.')

  // Wariant B: warstwa kafelków zwężona o 30 px, stały pas „+” przy pełnych godzinach
  await page.evaluate((ax) => {
    document.querySelectorAll('[data-mk]').forEach((e) => e.remove())
    const axis = document.querySelector(ax) as HTMLElement
    const layer = axis.querySelector(':scope > div.absolute.inset-y-0') as HTMLElement
    layer.style.right = '36px' // było 6 px (right-1.5): o 30 px węziej
    const n = Math.round((Number(axis.dataset.hi) - Number(axis.dataset.lo)) / 60)
    const ppm = Number(axis.dataset.ppm)
    const strip = document.createElement('div')
    strip.setAttribute('data-mk', 'strip')
    strip.style.cssText = 'position:absolute;top:0;bottom:0;right:0;width:36px;background:color-mix(in srgb, var(--color-panel) 70%, transparent);border-left:1px solid color-mix(in srgb, var(--color-line) 60%, transparent)'
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div')
      c.style.cssText = `position:absolute;left:0;right:0;top:${i * 60 * ppm - 11}px;height:22px;display:flex;align-items:center;justify-content:center;color:var(--color-muted);opacity:.7;font-size:18px;line-height:1`
      c.textContent = '+'
      strip.appendChild(c)
    }
    axis.appendChild(strip)
  }, AX)
  await full('m3-b', 'Wariant B: warstwa kafelków węższa o 30 px; w powstałym pasie (do pasa pul) przy każdej pełnej godzinie blady „+” (dotknięcie = nowy blok o tej godzinie).')
})

// ---------------------------------------------------------------- M4 „Dziś” – mniej pasów nad osią
async function axisMetrics(page: Page): Promise<Rec> {
  return page.evaluate(() => {
    const r = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect() ?? null
    const axis = r('timeline-axis')!
    const nav = document.querySelector('[data-testid="phone-nav-panel"]')!.getBoundingClientRect()
    const content = r('phone-content')!
    const hours = document.querySelector('[data-testid="timeline-hours"]') as HTMLElement
    const labels = hours.innerText.split('\n').map((x) => x.trim()).filter(Boolean)
    const ppH = axis.height / labels.length
    const visTop = Math.max(axis.top, content.top)
    const visBottom = Math.min(axis.bottom, nav.top)
    const visH = Math.max(0, visBottom - visTop)
    const blocks = [...document.querySelectorAll('[data-testid]')].filter((e) => /^block-[a-z]+\d+$/.test(e.getAttribute('data-testid')!)).map((e) => e.getBoundingClientRect())
    const row = (id: string) => {
      const b = r(id)
      return b ? { y: Math.round(b.y), h: Math.round(b.height) } : null
    }
    return {
      axisTopY: Math.round(axis.top),
      aboveAxisPx: Math.round(axis.top - content.top),
      axisVisibleH: Math.round(visH),
      pxPerHour: Math.round(ppH * 10) / 10,
      hoursVisible: Math.round((visH / ppH) * 10) / 10,
      blocksVisible: blocks.filter((b) => b.bottom > visTop && b.top < visBottom).length,
      wierszBudzetu: row('day-summary-row'),
      planPoranny: row('morning-plan'),
      calodn: row('allday-today')
    }
  })
}

async function m4Apply(page: Page): Promise<void> {
  await page.evaluate(() => {
    // (a) wiersz budżetu: jedna linia, krótsze słowa, bez „?”
    const sum = document.querySelector('[data-testid="day-summary"]') as HTMLElement
    const parts = [...sum.querySelectorAll(':scope > span')].map((e) => (e.textContent ?? '').trim())
    const praca = parts[0]!.replace('budżet pracy', 'praca')
    const regen = parts[1]!.replace('minimum regeneracji ', 'regeneracja min. ').replace(/ min$/, '')
    const proj = parts[2]!.replace('pula projektów', 'projekty')
    sum.textContent = `${praca} · ${regen} · ${proj}`
    sum.style.cssText = 'display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12.5px'
    const row = document.querySelector('[data-testid="day-summary-row"]') as HTMLElement
    row.style.flexWrap = 'nowrap'
    row.style.alignItems = 'center'
    row.style.height = '30px'
    const left = row.children[0] as HTMLElement
    left.style.flex = '1 1 0'
    left.style.minWidth = '0'
    // (od D978 „?” to litery pul – nie ma przycisku)
    const help = document.querySelector('[data-testid="energy-legend-help"]') as HTMLElement | null
    if (help) help.style.display = 'none'
    // (b) karta planu porannego 36 px
    const head = document.querySelector('[data-testid="morning-plan-head"]') as HTMLElement
    head.style.paddingTop = '2px'
    head.style.paddingBottom = '2px'
    // (c) pusty wiersz „całodn.” schowany
    // (od D958 pusty wiersz jest schowany w aplikacji – brak elementu)
    const allday = document.querySelector('[data-testid="allday-today"]') as HTMLElement | null
    if (allday) allday.style.display = 'none'
    // (d) koszt na kafelkach jednowierszowych (< 35 px) schowany
    for (const t of document.querySelectorAll('[data-testid]')) {
      if (!/^block-[a-z]+\d+$/.test(t.getAttribute('data-testid')!)) continue
      if (t.getBoundingClientRect().height < 35) t.querySelectorAll('[data-cost-of]').forEach((c) => ((c as HTMLElement).style.display = 'none'))
    }
    // (e) etykieta „teraz” w kolumnie godzin, dwie linie na linii „teraz”
    const lab = document.querySelector('[data-testid="marker-teraz"] > span') as HTMLElement | null
    if (lab) {
      const m = (lab.textContent ?? '').match(/(\S+)\s+(\S+)/)
      lab.innerHTML = m ? `${m[1]}<br>${m[2]}` : lab.innerHTML
      lab.style.cssText += ';right:auto;left:-47px;width:38px;text-align:right;translate:none;transform:translateY(-50%);line-height:11px;font-size:10px;padding:0;background:transparent'
    }
  })
}

test('M4: „Dziś” – mniej pasów nad osią', async ({ page }) => {
  await dzis(page)
  const sc = (w: 'start' | 'now') =>
    page.evaluate((where) => {
      const s = document.querySelector('[data-testid="day-scroll"]') as HTMLElement
      const now = document.querySelector('[data-testid="marker-teraz"]')
      if (where === 'start') s.scrollTop = 0
      else if (now) s.scrollTop += now.getBoundingClientRect().top - s.getBoundingClientRect().top - s.clientHeight / 2
    }, w)
  await sc('start')
  await settle(page)
  await shot(page, G, 'm4-przed', 'Dziś, plan poranny zwinięty, góra rozwinięta, początek dnia: budżet 3 linie (56 px), karta planu 52 px, wiersz „całodn.”.', { ...(await axisMetrics(page)), ...(await bands(page)) })
  await sc('now')
  await settle(page)
  await shot(page, G, 'm4-teraz-przed', 'Dziś przewinięte do „teraz” (10:30): etykieta „teraz 10:30” leży na kafelku „Analiza raportu…”.', await axisMetrics(page))
  await sc('start')
  await m4Apply(page)
  await settle(page)
  await shot(page, G, 'm4-po', 'Dziś po zmianach: budżet w jednej linii (30 px, bez „?”), karta planu 36 px, bez pustego wiersza „całodn.”, bez kosztu na kafelkach < 35 px.', { ...(await axisMetrics(page)), ...(await bands(page)) })
  await sc('now')
  await settle(page)
  await shot(page, G, 'm4-teraz-po', 'Dziś przewinięte do „teraz”: etykieta w kolumnie godzin (dwie linie), nie zasłania nazwy kafelka.', await axisMetrics(page))
})

// ---------------------------------------------------------------- M5 „Sprawy” – wiersz sprawy
async function casesMetrics(page: Page): Promise<Rec> {
  return page.evaluate(() => {
    const nav = document.querySelector('[data-testid="phone-nav-panel"]')!.getBoundingClientRect()
    const content = document.querySelector('[data-testid="phone-content"]')!.getBoundingClientRect()
    const rows = [...document.querySelectorAll('[data-testid="case-row"]')].map((e) => e.getBoundingClientRect()).filter((b) => b.height > 0)
    const vis = rows.filter((b) => b.top >= content.top - 1 && b.bottom <= nav.top + 1)
    return {
      pierwszyWierszY: rows[0] ? Math.round(rows[0].top) : null,
      wysokosciWierszy: vis.map((b) => Math.round(b.height)),
      wierszyWCalosciNadMenu: vis.length,
      dolneMenuY: Math.round(nav.top),
      ostatniWidocznyDol: vis.length ? Math.round(vis[vis.length - 1]!.bottom) : null
    }
  })
}

test('M5: „Sprawy” – wiersz sprawy', async ({ page }) => {
  await dzis(page)
  await go(page, 'requests')
  await settle(page)
  await shot(page, G, 'm5-przed', 'Sprawy (Listy) jak jest: podpowiedź „!jutro…”, licznik „Dziś: 0 · 0 min”, wiersz sprawy z ▸, polem wyboru, szacunkiem, terminem i „Zaplanuj…”.', { ...(await casesMetrics(page)), ...(await bands(page)) })
  await page.evaluate(() => {
    // podpowiedź i licznik, gdy same zera
    const hint = [...document.querySelectorAll('[data-testid="requests"] span')].find((e) => (e.textContent ?? '').startsWith('„!jutro”')) as HTMLElement | undefined
    if (hint) hint.style.display = 'none'
    const cnt = document.querySelector('[data-testid="request-counters"]') as HTMLElement
    if (cnt && !/[1-9]/.test((cnt.textContent ?? '').replace(/W tym tygodniu|Dziś/g, ''))) cnt.style.display = 'none'
    const lists = document.querySelectorAll('[data-testid$="-list"]')
    lists.forEach((l) => ((l as HTMLElement).style.gap = '6px'))
    const low = (s: string) => (s ? s[0]!.toLowerCase() + s.slice(1) : s)
    for (const row of document.querySelectorAll<HTMLElement>('[data-testid="case-row"]')) {
      const title = row.querySelector('[data-testid="case-title-text"]')?.textContent ?? ''
      const est = (row.querySelector('[data-testid="request-estimate"]') as HTMLInputElement | null)?.value ?? ''
      const others = [...row.querySelectorAll('[data-testid="case-line-meta"] > span')]
        .filter((s) => !s.querySelector('input'))
        .map((s) => low((s.textContent ?? '').trim()))
        .filter(Boolean)
      const meta = [est, ...others].filter(Boolean).join(' · ')
      row.className = 'relative rounded border border-line bg-panel'
      row.style.cssText = 'display:flex;align-items:flex-start;gap:10px;padding:8px 12px'
      row.innerHTML = `<input type="checkbox" style="flex:none;width:44px;height:44px;margin:-10px -11px -12px -11px" aria-label="Zrobione">
        <div style="flex:1;min-width:0">
          <div data-t style="font-size:14.5px;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere"></div>
          <div style="display:flex;align-items:center;gap:8px;margin-top:3px;font-size:12px;line-height:20px;color:var(--color-muted)"><span data-m style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span><button type="button" style="flex:none;color:var(--color-lamp);font-size:12px;padding:0 4px;line-height:20px">Zaplanuj</button></div>
        </div>
        <button type="button" class="btn" aria-label="Więcej o sprawie" style="flex:none;width:32px;height:32px;padding:0 0 7px;box-sizing:border-box;margin-top:-2px">…</button>`
      row.querySelector('[data-t]')!.textContent = title
      row.querySelector('[data-m]')!.textContent = meta
    }
  })
  await settle(page)
  await shot(page, G, 'm5-po', 'Sprawy po zmianach: bez podpowiedzi i licznika zer; wiersz = [pole 22 px] [tytuł 14,5 px do 2 linii] […], pod tytułem „10 min · termin za 3 dni” i „Zaplanuj”; padding 8×12, odstęp 6 px.', { ...(await casesMetrics(page)), ...(await bands(page)) })
})

// ---------------------------------------------------------------- M6 „Tydzień · 3 dni”
async function weekMetrics(page: Page): Promise<Rec> {
  return page.evaluate(() => {
    const nav = document.querySelector('[data-testid="phone-nav-panel"]')!.getBoundingClientRect()
    const content = document.querySelector('[data-testid="phone-content"]')!.getBoundingClientRect()
    const head = document.querySelector('[data-testid="week-head"]')!.getBoundingClientRect()
    const body = document.querySelector('[data-testid="week-body"]')!.getBoundingClientRect()
    const col = document.querySelector('[data-testid^="week-col-"]') as HTMLElement
    const ppH = Number(col.dataset.ppm) * 60
    const days = [...document.querySelectorAll('[data-testid^="week-day-"]')].map((e) => Math.round(e.getBoundingClientRect().height))
    const visTop = Math.max(body.top, content.top)
    return {
      naglowekH: Math.round(head.height),
      naglowekY: Math.round(head.top),
      przyciskiDniH: days,
      szerokosci: [...document.querySelectorAll('[data-testid^="week-day-"]')].map((b) => ({ przycisk: Math.round(b.getBoundingClientRect().width), data: Math.round(b.children[0]!.getBoundingClientRect().width), typ: Math.round(b.children[1]!.getBoundingClientRect().width) })),
      poczatekSiatkiY: Math.round(body.top),
      pxPerHour: Math.round(ppH * 10) / 10,
      godzinWidocznych: Math.round(((nav.top - visTop) / ppH) * 10) / 10,
      dolneMenuY: Math.round(nav.top)
    }
  })
}

test('M6: „Tydzień · 3 dni”', async ({ page }) => {
  await dzis(page)
  await go(page, 'week')
  await settle(page)
  const top = () =>
    page.evaluate(() => {
      let e: HTMLElement | null = document.querySelector('[data-testid="week"]')
      for (; e; e = e.parentElement) if (/(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight) break
      if (e) e.scrollTop = 0
    })
  await top()
  await settle(page)
  await shot(page, G, 'm6-przed', 'Tydzień (3 dni) jak jest: nagłówek dnia 4–5 linii (data, typ, granica, regeneracja), razem ok. 136 px.', { ...(await weekMetrics(page)), ...(await bands(page)) })
  await page.evaluate(() => {
    for (const b of document.querySelectorAll<HTMLElement>('[data-testid^="week-day-"]')) {
      const kids = [...b.children] as HTMLElement[]
      const [date, type, ...state] = kids
      const first = state[0]
      b.style.cssText += ';display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;column-gap:2px;row-gap:1px;padding:2px 3px;height:auto;text-align:left'
      date!.style.cssText += ';white-space:nowrap;font-family:inherit;font-size:11px;font-weight:500;line-height:16px;flex:none'
      date!.querySelectorAll('span').forEach((s) => ((s as HTMLElement).style.display = 'none')) // „dziś” – kolumna jest i tak podświetlona
      type!.style.cssText += ';font-size:10px;line-height:14px;padding:0 2px;flex:none;white-space:nowrap'
      state.forEach((s) => (s.style.display = 'none'))
      if (first) first.style.cssText += ';display:block;flex:0 0 100%;min-width:0;font-size:11px;line-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'
    }
    for (const t of document.querySelectorAll<HTMLElement>('[data-testid^="week-block-"]')) {
      const r = t.getBoundingClientRect()
      if (r.width < 90 || r.height < 35) t.querySelectorAll('[data-cost-of]').forEach((c) => ((c as HTMLElement).style.display = 'none'))
    }
  })
  await settle(page)
  await shot(page, G, 'm6-po', 'Tydzień (3 dni) po zmianach: nagłówek dnia = „data + typ” i jedna linia stanu; kafelki węższe niż 90 px lub niższe niż 35 px bez napisu kosztu.', { ...(await weekMetrics(page)), ...(await bands(page)) })
})

// ---------------------------------------------------------------- M7 panel bloku – przyklejona stopka akcji
test('M7: panel bloku – stopka z akcjami', async ({ page }) => {
  await dzis(page)
  await page.getByTestId('block-r6').click()
  await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
  await page.waitForTimeout(500)
  const m = () =>
    page.evaluate(() => {
      const rc = (id: string) => {
        const b = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect()
        return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom), naEkranie: b.top >= 0 && b.bottom <= window.innerHeight } : null
      }
      const aside = document.querySelector('[data-testid="block-editor"]') as HTMLElement
      return { start: rc('block-timer-start'), przenies: rc('block-move'), usun: rc('block-remove'), arkuszTrescPrzewijana: { scrollH: aside.scrollHeight, clientH: aside.clientHeight, scrollTop: Math.round(aside.scrollTop) }, viewportH: window.innerHeight }
    })
  await shot(page, G, 'm7-przed', 'Panel bloku „Nauka hiszpańskiego” po dotknięciu kafelka: przyciski Start / Przenieś na… / Usuń są na samym dole przewijanej treści (poza ekranem, trzeba przewinąć cały formularz).', await m())
  await page.evaluate(() => {
    const start = document.querySelector('[data-testid="block-timer-start"]') as HTMLElement
    const move = document.querySelector('[data-testid="block-move"]') as HTMLElement
    const panel = document.querySelector('[data-testid="phone-block-panel"]') as HTMLElement
    const foot = document.createElement('div')
    foot.setAttribute('data-mk', 'foot')
    foot.style.cssText = 'flex:none;display:flex;gap:8px;align-items:center;padding:8px 12px;background:var(--color-panel);border-top:1px solid var(--color-line);position:relative;z-index:1'
    start.style.cssText += ';flex:1 1 0;height:40px;justify-content:center;text-align:center'
    move.style.cssText += ';flex:1 1 0;height:40px;justify-content:center;text-align:center'
    foot.append(start, move)
    panel.after(foot)
  })
  await settle(page)
  await shot(page, G, 'm7-po', 'Ten sam panel ze stopką przyklejoną do dołu arkusza (nad bezpiecznym obszarem): „Start” (główny) i „Przenieś na…”; „Usuń” zostaje na końcu treści.', await m())
})

// ---------------------------------------------------------------- M8 Kalendarz (Miesiąc) i podgląd dnia
test('M8: Kalendarz – puste miejsce pod siatką i podgląd dnia', async ({ page }) => {
  const { today } = await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'more')
  await page.getByTestId('phone-more-calendar').click()
  await expect(page.getByTestId('page-calendar')).toBeVisible()
  await settle(page)
  const m = () =>
    page.evaluate(() => {
      const nav = document.querySelector('[data-testid="phone-nav-panel"]')!.getBoundingClientRect()
      const days = [...document.querySelectorAll('[data-testid^="day-2"]')].map((e) => e.getBoundingClientRect())
      const gridBottom = Math.max(...days.map((b) => b.bottom))
      const peek = document.querySelector('[data-testid="day-peek"]')?.getBoundingClientRect()
      return {
        siatkaDol: Math.round(gridBottom),
        dolneMenuY: Math.round(nav.top),
        pustaPrzestrzenPodSiatka: Math.round(nav.top - gridBottom),
        podglad: peek ? { y: Math.round(peek.y), h: Math.round(peek.height), bottom: Math.round(peek.bottom) } : null
      }
    })
  await shot(page, G, 'm8-przed', 'Kalendarz (Miesiąc) zaraz po wejściu z „Więcej”: pod siatką miesiąca puste miejsce do dolnego menu.', { ...(await m()), ...(await bands(page)) })
  await page.getByTestId(`day-${today}`).click()
  await expect(page.getByTestId('day-peek')).toBeVisible()
  await settle(page)
  await shot(page, G, 'm8-po', 'Po dotknięciu dzisiejszego dnia: pod siatką pojawia się prawdziwa lista dnia (DayPeek) – wypełnia puste miejsce.', { ...(await m()), ...(await bands(page)) })
})

// ---------------------------------------------------------------- M9 „Więcej”
test('M9: „Więcej” – lista przy dolnym menu', async ({ page }) => {
  await dzis(page)
  await go(page, 'more')
  await settle(page)
  const m = () =>
    page.evaluate(() => {
      const nav = document.querySelector('[data-testid="phone-nav-panel"]')!.getBoundingClientRect()
      const content = document.querySelector('[data-testid="phone-content"]')!.getBoundingClientRect()
      const items = [...document.querySelectorAll('[data-testid^="phone-more-"]')].map((e) => e.getBoundingClientRect())
      const first = items[0]!
      const last = items[items.length - 1]!
      return { pierwszaPozycjaY: Math.round(first.top), ostatniaPozycjaDol: Math.round(last.bottom), dolneMenuY: Math.round(nav.top), tresciY: Math.round(content.top), pustaPrzestrzenNadListaPx: Math.round(first.top - content.top), pustaPrzestrzenPodListaPx: Math.round(nav.top - last.bottom), pozycji: items.length, wysokoscPozycji: Math.round(first.height) }
    })
  await shot(page, G, 'm9-przed', 'Więcej jak jest: osiem pozycji listy przylega do góry, pod nią ok. 300 px pustego miejsca – daleko od kciuka.', { ...(await m()), ...(await bands(page)) })
  await page.evaluate(() => {
    const list = document.querySelector('[data-testid="phone-more"]') as HTMLElement
    const parent = list.parentElement as HTMLElement
    const head = document.createElement('div')
    head.setAttribute('data-mk', 'head')
    head.style.cssText = 'flex:none;padding:6px 16px 4px;font-size:12.5px;color:var(--color-muted);font-weight:500'
    head.textContent = 'Więcej'
    parent.insertBefore(head, list)
    list.style.cssText += ';flex:none;margin-top:auto;min-height:0'
    parent.style.display = 'flex'
    parent.style.flexDirection = 'column'
    head.style.marginBottom = '0'
  })
  await page.evaluate(() => {
    // nagłówek ma zostać u góry, lista dosunięta do dołu: margin-top:auto na liście robi to w kolumnie flex
    const head = document.querySelector('[data-mk="head"]') as HTMLElement
    head.style.marginBottom = '0'
  })
  await settle(page)
  await shot(page, G, 'm9-po', 'Więcej po zmianie: lista dosunięta do dołu (tuż nad dolnym menu), u góry mały nagłówek „Więcej”.', { ...(await m()), ...(await bands(page)) })
})

// ---------------------------------------------------------------- M10 check-in planu porannego
test('M10: check-in planu porannego – jedno pytanie = jeden wiersz', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await expect(page.getByTestId('checkin')).toBeVisible()
  // D1068: the card starts with the row „Czuję się jak zwykle · Zapisz · Coś jest inaczej ▸” – the questions after it.
  await page.getByTestId('checkin-unfold').click()
  await settle(page)
  const m = () =>
    page.evaluate(() => {
      const nav = document.querySelector('[data-testid="phone-nav-panel"]')!.getBoundingClientRect()
      const ci = document.querySelector('[data-testid="checkin"]')!.getBoundingClientRect()
      const save = document.querySelector('[data-testid="checkin-save"]')!.getBoundingClientRect()
      const skip = document.querySelector('[data-testid="checkin-skip"]')!.getBoundingClientRect()
      const rows = [...document.querySelectorAll('[data-testid^="checkin-"]')].filter((e) => /^checkin-\d+$/.test(e.getAttribute('data-testid')!)).map((e) => e.getBoundingClientRect().height)
      return {
        krokY: Math.round(ci.top),
        krokWysokosc: Math.round(ci.height),
        krokDol: Math.round(ci.bottom),
        dolneMenuY: Math.round(nav.top),
        zapiszDol: Math.round(save.bottom),
        pominDol: Math.round(skip.bottom),
        wszystkoNadMenu: save.bottom <= nav.top,
        zapiszPodMenuPx: Math.max(0, Math.round(save.bottom - nav.top)),
        wysokosciOdpowiedzi: rows.map(Math.round)
      }
    })
  await shot(page, G, 'm10-przed', 'Check-in planu porannego jak jest: przyciski „nie / trochę / tak” ułożone w pionowy słupek (zawijanie), każde pytanie ok. 134 px – zmieszczą się 2–3 pytania.', { ...(await m()), ...(await bands(page)) })
  await page.evaluate(() => {
    for (const g of document.querySelectorAll<HTMLElement>('[data-testid^="checkin-"]')) {
      if (!/^checkin-\d+$/.test(g.getAttribute('data-testid')!)) continue
      g.style.cssText += ';flex-wrap:nowrap;flex:none;align-self:center'
      g.querySelectorAll<HTMLElement>('button').forEach((b) => (b.style.cssText += ';min-height:32px;height:32px;padding-top:0;padding-bottom:0;font-size:13px'))
      const row = g.parentElement as HTMLElement
      const name = row.children[0] as HTMLElement
      name.style.cssText += ';width:auto;flex:1 1 0;min-width:0;font-size:13.5px;line-height:1.2'
      row.style.gap = '8px'
      ;(row.parentElement as HTMLElement).style.gap = '0'
    }
    const ci = document.querySelector('[data-testid="checkin"]') as HTMLElement
    ci.style.gap = '6px'
  })
  await settle(page)
  await shot(page, G, 'm10-po', 'Check-in po zmianie: pytanie po lewej, „nie / trochę / tak” w jednym rzędzie po prawej (przyciski 32 px zamiast 44 px, bez zawijania); wszystkie pytania, wynik i „Zapisz / Pomiń” na jednym ekranie.', { ...(await m()), ...(await bands(page)) })
})

// ---------------------------------------------------------------- M11 pasek „Teraz”
test('M11: pasek „Teraz” – „Bez bloku ▾” na szerokość treści', async ({ page }) => {
  await dzis(page)
  const m = () =>
    page.evaluate(() => {
      const open = document.querySelector('[data-testid="bar-phone-open"]') as HTMLElement
      const main = document.querySelector('[data-testid="bar-phone-main"]') as HTMLElement
      const line = document.querySelector('[data-testid="bar-phone-line"]') as HTMLElement
      const cut = (el: HTMLElement) => [el, ...el.querySelectorAll<HTMLElement>('*')].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible')
      return {
        liniaSzerokosc: Math.round(line.getBoundingClientRect().width),
        bezBlokuSzerokosc: Math.round(open.getBoundingClientRect().width),
        startSzerokosc: Math.round(main.getBoundingClientRect().width),
        startTekst: (main.textContent ?? '').trim(),
        nazwaWCalosci: !cut(main),
        bezBlokuWCalosci: !cut(open)
      }
    })
  await shot(page, G, 'm11-przed', 'Pasek „Teraz” jak jest: „Bez bloku ▾” rozciągnięte (pusta przestrzeń), a „Start: Analiza raport…” ucięte.', await m())
  await page.evaluate(() => {
    const open = document.querySelector('[data-testid="bar-phone-open"]') as HTMLElement
    const main = document.querySelector('[data-testid="bar-phone-main"]') as HTMLElement
    open.style.cssText += ';flex:0 0 auto;padding-right:8px'
    main.style.cssText += ';flex:1 1 0;max-width:none;min-width:0'
  })
  await settle(page)
  await shot(page, G, 'm11-po', 'Pasek „Teraz” po zmianie: „Bez bloku ▾” tylko tyle, ile potrzeba; „Start: …” dostaje resztę miejsca.', await m())
})
