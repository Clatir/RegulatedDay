// Poprawki po przeglądzie rewampu 6a, grupa G2 (T5870–T5876), sprawdzone na prawdziwym CSS zbudowanej aplikacji (`npm run build:mobile:e2e` – ten sam
// `index.css` co okno komputera): zdania w oknach z klasą `num` się zawijają, a liczba nie; fokus w grupie, która przycina, jest rysowany wewnątrz;
// wskazanie pozycji menu i wyłączony przycisk główny różnią się od tła w obu trybach. Klasy z komponentów (strukturę pilnują testy web i unit).
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { startPhoneServer, type PhoneServer } from './server'

let srv: PhoneServer | null = null
test.afterEach(async () => {
  await srv?.close()
  srv = null
})

/** The real stylesheet of the built app, put on a blank page with the given body. */
async function stage(page: Page, body: string, theme: 'light' | 'dark' = 'light'): Promise<void> {
  srv = await startPhoneServer()
  await page.goto(srv.url)
  // The app's screens mounted first (their stylesheets come with the screens' chunk) – a start cut short by `setContent` threw React's #299
  // (its root gone), a page error the shared fixture fails on (dryf FI #8).
  await expect(page.getByTestId('phone-connect')).toBeVisible()
  const css = await page.evaluate(async () => {
    const hrefs = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]')).map((l) => l.href)
    return (await Promise.all(hrefs.map((h) => fetch(h).then((r) => r.text())))).join('\n')
  })
  await page.setContent(`<!doctype html><html data-theme="${theme}"><head><style>${css}</style></head><body style="overflow:visible">${body}</body></html>`)
}

const LONG = 'koszt całego bloku, od −10 do 10; 1 = 1 punkt energii. Koszt spoza −5…5: komputer Laptop ma starszą wersję programu i go nie zobaczy.'

test('T5870: okno z klasą `num` zawija zdania w swojej szerokości; liczba i całość nie łamią się, `whitespace-normal` przebija regułę', async ({ page }) => {
  await stage(
    page,
    `<div id="pop" class="num flex flex-col gap-1.5 text-[12px]" style="width:232px"><span>${LONG}</span><p>${LONG}</p></div>
     <div id="narrow" style="width:50px"><span class="num" id="hours">13:30–15:00</span> <span data-whole id="whole">3 h 10 min</span></div>
     <div id="free" style="width:60px"><span class="num whitespace-normal" id="free-text">${LONG}</span></div>`
  )
  const m = await page.evaluate(() => {
    const pop = document.getElementById('pop')!
    return {
      popWrap: getComputedStyle(pop.firstElementChild!).whiteSpace,
      popOverflow: pop.scrollWidth - pop.clientWidth,
      hours: document.getElementById('hours')!.getClientRects().length,
      whole: document.getElementById('whole')!.getClientRects().length,
      hoursWrap: getComputedStyle(document.getElementById('hours')!).whiteSpace,
      free: getComputedStyle(document.getElementById('free-text')!).whiteSpace
    }
  })
  expect(m.popWrap).toBe('normal')
  expect(m.popOverflow).toBeLessThanOrEqual(0)
  expect(m.hoursWrap).toBe('nowrap')
  expect(m.hours).toBe(1)
  expect(m.whole).toBe(1)
  expect(m.free).toBe('normal')
})

for (const theme of ['light', 'dark'] as const) {
  test(`T5871 (${theme}): fokus z klawiatury w grupie radiowej i w grupie z overflow-hidden – obrys wewnątrz przycisku`, async ({ page }) => {
    await stage(
      page,
      `<div role="radiogroup" id="seg" class="inline-flex flex-wrap overflow-hidden rounded-lg border border-line-strong bg-panel">
         <button type="button" role="radio" aria-checked="true" class="flex min-h-[28px] items-center px-3 py-1 bg-accent-soft">Jasny</button>
         <button type="button" role="radio" aria-checked="false" class="flex min-h-[28px] items-center px-3 py-1 border-l border-line-strong">Ciemny</button>
       </div>
       <div role="group" id="week" class="inline-flex overflow-hidden rounded-lg border border-line bg-panel"><button type="button" class="btn">Tydzień</button><button type="button" class="btn">Agenda</button></div>
       <div id="plain"><button type="button" class="btn">Zwykły</button></div>`,
      theme
    )
    const ring = (sel: string) =>
      page.locator(sel).evaluate((el) => {
        ;(el as HTMLElement).focus()
        const c = getComputedStyle(el)
        return { offset: parseFloat(c.outlineOffset), width: parseFloat(c.outlineWidth), style: c.outlineStyle }
      })
    await page.keyboard.press('Tab')
    for (const sel of ['#seg button:nth-child(2)', '#week button:nth-child(1)']) {
      const r = await ring(sel)
      expect(r.style, sel).toBe('solid')
      expect(r.offset, sel).toBeLessThanOrEqual(-r.width)
    }
    // Outside a clipping group the ring keeps its gap (2 px away).
    expect((await ring('#plain button')).offset).toBe(2)
  })
}

for (const theme of ['light', 'dark'] as const) {
  test(`T5873 (${theme}): pozycja menu z fokusem i najechana pozycja menu bocznego mają inne tło niż menu`, async ({ page }) => {
    await stage(
      page,
      `<div id="menu" role="menu" class="bg-panel" style="width:200px;padding:4px"><div id="item" role="menuitem" tabindex="-1" class="flex cursor-default flex-col px-2 py-1 outline-none focus:bg-hover">Usuń</div></div>
       <nav id="side" class="bg-side" style="width:176px;padding:8px"><button id="nav" class="flex h-8 w-full items-center rounded-lg px-2 text-fg hover:bg-line">Tydzień</button></nav>
       <div id="note" class="rd-note bg-panel"><p>tekst</p><pre id="pre">blok kodu</pre></div>`,
      theme
    )
    const bg = (sel: string) => page.locator(sel).evaluate((el) => getComputedStyle(el).backgroundColor)
    const menuBg = await bg('#menu')
    await page.locator('#item').focus()
    expect(await bg('#item'), 'pozycja z fokusem').not.toBe(menuBg)
    const sideBg = await bg('#side')
    await page.locator('#nav').hover()
    expect(await bg('#nav'), 'najechana pozycja menu bocznego').not.toBe(sideBg)
    expect(await bg('#pre'), 'blok kodu w notatce').not.toBe(await bg('#note'))
  })

  test(`T5872 (${theme}): wyłączony przycisk główny nie ma koloru akcentu przycisku aktywnego i jest w pełni kryjący`, async ({ page }) => {
    await stage(page, `<button class="btn btn-accent" id="on">Dodaj</button> <button class="btn btn-accent" id="off" disabled>Dodaj</button>`, theme)
    const look = (sel: string) => page.locator(sel).evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color, opacity: getComputedStyle(el).opacity }))
    const on = await look('#on')
    const off = await look('#off')
    expect(off.bg).not.toBe(on.bg)
    expect(off.fg).not.toBe(on.fg)
    expect(off.opacity).toBe('1')
  })
}
