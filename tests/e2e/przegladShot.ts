// Przegląd intuicyjności (docs/przeglad-intuicyjnosci/raport.md): zrzut ekranu i pomiar tego, co na nim widać. Używają go specy
// `przeglad-*.spec.ts` komputera i telefonu. Te specy nie wchodzą do CI: działają tylko z RD_PRZEGLAD=<folder na zrzuty>.
// Obok każdego PNG zapisuje się JSON: kontrolki z polem dotyku, ucięte teksty, słaby kontrast, element z fokusem.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Page } from '@playwright/test'

/** Folder na zrzuty; pusty = specy przeglądu są pomijane. */
export const PRZEGLAD = process.env.RD_PRZEGLAD ?? ''

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export interface Control {
  tag: string
  role: string
  testId: string
  /** Nazwa dla czytnika ekranu: aria-label, tekst, title albo placeholder; pusta = kontrolka bez nazwy. */
  name: string
  box: Box
  /** Pole dotyku: rozmiar własny powiększony o zasięg `::after` (wzór „Gęsta”, D898). */
  hitW: number
  hitH: number
  disabled: boolean
}

export interface Audit {
  viewport: { w: number; h: number; dpr: number; scrollH: number; scrollY: number }
  controls: Control[]
  /** Teksty, które nie mieszczą się w swoim polu (wielokropek albo ucięcie). */
  clipped: { text: string; box: Box; testId: string }[]
  /** Pary kolorów tekstu i tła poniżej 4,5:1 (duży tekst: poniżej 3:1). */
  lowContrast: { text: string; ratio: number; color: string; background: string; fontPx: number; box: Box }[]
  focus: { tag: string; testId: string; name: string; box: Box; outline: string } | null
}

/**
 * Wiersze, które spec zbiera w pamięci (indeks zrzutów, notatki), dopisane do pliku JSON po kluczu. Po nieudanym teście Playwright
 * zaczyna nowy proces i pamięć specu jest pusta – bez tego kolejny zapis kasowałby to, co zebrały wcześniejsze testy.
 */
export function mergeRows<T>(file: string, rows: readonly T[], key: (row: T) => string): T[] {
  const was = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T[]) : []
  const all = new Map(was.map((r) => [key(r), r]))
  for (const r of rows) all.set(key(r), r)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify([...all.values()], null, 1))
  return [...all.values()]
}

/** Pomiar strony w przeglądarce – bez zależności, żeby działał w oknie komputera i w aplikacji telefonu. */
export function audit(page: Page): Promise<Audit> {
  return page.evaluate(() => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const boxOf = (r: DOMRect) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) })
    const onScreen = (r: DOMRect) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw
    const shown = (el: Element) => {
      const s = getComputedStyle(el)
      return s.visibility !== 'hidden' && s.display !== 'none' && parseFloat(s.opacity) > 0.05
    }
    const idOf = (el: Element) => el.closest('[data-testid]')?.getAttribute('data-testid') ?? ''
    const nameOf = (el: Element) =>
      (el.getAttribute('aria-label') ?? '').trim() ||
      (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) ||
      (el.getAttribute('title') ?? '').trim() ||
      (el.getAttribute('placeholder') ?? '').trim() ||
      (el.id ? (document.querySelector(`label[for="${el.id}"]`)?.textContent ?? '').trim() : '')
    const px = (v: string) => (v === 'auto' ? 0 : parseFloat(v) || 0)

    const controls = [...document.querySelectorAll('button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="radio"], [role="switch"], [role="menuitem"], [role="checkbox"], [role="option"]')]
      .filter((el) => shown(el) && onScreen(el.getBoundingClientRect()))
      .map((el) => {
        const r = el.getBoundingClientRect()
        const a = getComputedStyle(el, '::after')
        const reach = a.content !== 'none' && a.position === 'absolute'
        return {
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute('role') ?? '',
          testId: el.getAttribute('data-testid') ?? idOf(el),
          name: nameOf(el),
          box: boxOf(r),
          hitW: Math.round(r.width + (reach ? Math.max(0, -px(a.left)) + Math.max(0, -px(a.right)) : 0)),
          hitH: Math.round(r.height + (reach ? Math.max(0, -px(a.top)) + Math.max(0, -px(a.bottom)) : 0)),
          disabled: (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true'
        }
      })

    const ownText = (el: Element) =>
      [...el.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim()
    const texts = [...document.querySelectorAll('body *')].filter((el) => ownText(el).length > 0 && shown(el) && onScreen(el.getBoundingClientRect()))

    const clipped = texts
      .filter((el) => {
        const s = getComputedStyle(el)
        const cut = s.overflow !== 'visible' || s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none'
        return cut && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)
      })
      .map((el) => ({ text: ownText(el).slice(0, 80), box: boxOf(el.getBoundingClientRect()), testId: idOf(el) }))

    const rgba = (v: string): [number, number, number, number] | null => {
      const m = /rgba?\(([^)]+)\)/.exec(v)
      if (!m) return null
      const p = m[1]!.split(/[,/ ]+/).filter(Boolean).map(Number)
      return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 1]
    }
    const over = (top: [number, number, number, number], under: [number, number, number]): [number, number, number] => [0, 1, 2].map((i) => top[i]! * top[3] + under[i]! * (1 - top[3])) as [number, number, number]
    const background = (el: Element): [number, number, number] => {
      const layers: [number, number, number, number][] = []
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = rgba(getComputedStyle(e).backgroundColor)
        if (c && c[3] > 0) {
          layers.push(c)
          if (c[3] >= 1) break
        }
      }
      let base: [number, number, number] = [255, 255, 255]
      for (const l of layers.reverse()) base = over(l, base)
      return base
    }
    const lum = (c: [number, number, number]) => {
      const f = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
    }
    const hex = (c: [number, number, number]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
    const seen = new Set<string>()
    const lowContrast: { text: string; ratio: number; color: string; background: string; fontPx: number; box: { x: number; y: number; w: number; h: number } }[] = []
    for (const el of texts) {
      const s = getComputedStyle(el)
      const fg = rgba(s.color)
      if (!fg) continue
      const bg = background(el)
      const text = over([fg[0], fg[1], fg[2], fg[3] * parseFloat(s.opacity)], bg)
      const a = lum(text)
      const b = lum(bg)
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      const fontPx = parseFloat(s.fontSize)
      const large = fontPx >= 24 || (fontPx >= 18.66 && parseInt(s.fontWeight) >= 700)
      if (ratio >= (large ? 3 : 4.5)) continue
      const key = `${hex(text)}|${hex(bg)}|${Math.round(fontPx)}`
      if (seen.has(key)) continue
      seen.add(key)
      lowContrast.push({ text: ownText(el).slice(0, 50), ratio: Math.round(ratio * 100) / 100, color: hex(text), background: hex(bg), fontPx, box: boxOf(el.getBoundingClientRect()) })
    }

    const f = document.activeElement
    const focus =
      f && f !== document.body
        ? { tag: f.tagName.toLowerCase(), testId: idOf(f), name: nameOf(f), box: boxOf(f.getBoundingClientRect()), outline: `${getComputedStyle(f).outlineStyle} ${getComputedStyle(f).outlineWidth} / ${getComputedStyle(f).boxShadow.slice(0, 60)}` }
        : null

    return { viewport: { w: vw, h: vh, dpr: window.devicePixelRatio, scrollH: document.documentElement.scrollHeight, scrollY: Math.round(window.scrollY) }, controls, clipped, lowContrast, focus }
  })
}

/**
 * Zrzut `<RD_PRZEGLAD>/<grupa>/<nazwa>.png` i pomiar w `<nazwa>.json`. `opis` – co widać i po jakich krokach (trafia do JSON-a,
 * z niego powstaje podpis w raporcie). `extra` – własne pomiary speca (np. wysokości pasów ekranu).
 */
export async function shot(page: Page, group: string, name: string, opis: string, extra: Record<string, unknown> = {}): Promise<Audit> {
  const dir = join(PRZEGLAD, group)
  mkdirSync(dir, { recursive: true })
  const measured = await audit(page)
  await page.screenshot({ path: join(dir, `${name}.png`) })
  writeFileSync(join(dir, `${name}.json`), JSON.stringify({ name, opis, ...extra, ...measured }, null, 1))
  return measured
}
