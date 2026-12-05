// Przegląd intuicyjności (docs/przeglad-intuicyjnosci): ramki, strzałki i podpisy na zrzutach oraz zestawienia „przed → po”.
// Użycie: node scripts/przeglad-mark.mjs <plan.json>
// Plan: { "out": "<folder>", "figures": [ { "file": "nazwa.png", "width": 900?, "panels": [ { "src": "<png>", "title": "Przed"?,
//   "scale": 1?, "crop": { "x", "y", "w", "h" }?, "marks": [ { "x", "y", "w", "h", "label"?, "color"? } ],
//   "notes": [ { "x", "y", "text", "color"? } ]? } ] } ] }
// Współrzędne ramek są w pikselach CSS strony (jak w JSON-ach pomiaru); `dpr` panelu (domyślnie 1) mówi, ile pikseli obrazu
// przypada na piksel strony. Rysuje przeglądarka Playwrighta – bez dodatkowych zależności.
import { readFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const planPath = process.argv[2]
if (!planPath) {
  console.error('Podaj plik planu: node scripts/przeglad-mark.mjs <plan.json>')
  process.exit(1)
}
const plan = JSON.parse(readFileSync(planPath, 'utf8'))
const base = dirname(resolve(planPath))
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const dataUrl = (p) => `data:image/png;base64,${readFileSync(resolve(base, p)).toString('base64')}`

/** Rozmiar PNG z nagłówka IHDR. */
function pngSize(p) {
  const b = readFileSync(resolve(base, p))
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }
}

function panelHtml(p) {
  const dpr = p.dpr ?? 1
  const size = pngSize(p.src)
  const full = { w: size.w / dpr, h: size.h / dpr }
  const crop = p.crop ?? { x: 0, y: 0, w: full.w, h: full.h }
  const k = p.scale ?? 1
  const marks = (p.marks ?? [])
    .map((m, i) => {
      const color = m.color ?? '#ff4d6d'
      const top = (m.y - crop.y) * k
      const label = m.label
        ? `<div class="tag" style="background:${color};${top < 22 ? 'top:100%;margin-top:3px' : 'bottom:100%;margin-bottom:3px'};${(m.x - crop.x) * k > crop.w * k * 0.6 ? 'right:-2px' : 'left:-2px'}">${esc(m.label)}</div>`
        : ''
      return `<div class="mark" data-i="${i}" style="left:${(m.x - crop.x) * k}px;top:${top}px;width:${m.w * k}px;height:${m.h * k}px;border-color:${color}">${label}</div>`
    })
    .join('')
  const notes = (p.notes ?? [])
    .map((n) => `<div class="note" style="left:${(n.x - crop.x) * k}px;top:${(n.y - crop.y) * k}px;background:${n.color ?? '#1d4ed8'}">${esc(n.text)}</div>`)
    .join('')
  return `<figure>
    ${p.title ? `<figcaption>${esc(p.title)}</figcaption>` : ''}
    <div class="shot" style="width:${crop.w * k}px;height:${crop.h * k}px">
      <img src="${dataUrl(p.src)}" style="width:${full.w * k}px;height:${full.h * k}px;left:${-crop.x * k}px;top:${-crop.y * k}px" />
      ${marks}${notes}
    </div>
    ${p.caption ? `<div class="cap" style="width:${crop.w * k}px">${esc(p.caption)}</div>` : ''}
  </figure>`
}

const css = `
  body { margin: 0; background: #fff; font: 13px/1.35 system-ui, 'DejaVu Sans', sans-serif; color: #111; }
  #fig { display: inline-flex; gap: 18px; padding: 14px; align-items: flex-start; background: #fff; }
  figure { margin: 0; }
  figcaption { font-weight: 700; font-size: 14px; margin-bottom: 6px; }
  .cap { margin-top: 6px; color: #333; font-size: 12.5px; }
  .shot { position: relative; overflow: hidden; border: 1px solid #999; border-radius: 6px; background: #000; }
  .shot img { position: absolute; display: block; max-width: none; }
  .mark { position: absolute; box-sizing: border-box; border: 2.5px solid; border-radius: 5px; box-shadow: 0 0 0 1.5px rgba(255,255,255,.85), inset 0 0 0 1.5px rgba(255,255,255,.5); }
  .tag { position: absolute; color: #fff; font: 700 12px/1.25 system-ui, 'DejaVu Sans', sans-serif; padding: 2px 6px; border-radius: 4px; white-space: nowrap; box-shadow: 0 0 0 1.5px rgba(255,255,255,.9); }
  .note { position: absolute; color: #fff; font: 700 12px/1.25 system-ui, 'DejaVu Sans', sans-serif; padding: 3px 7px; border-radius: 4px; max-width: 240px; box-shadow: 0 0 0 1.5px rgba(255,255,255,.9); }
`

const out = resolve(base, plan.out)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch(existsSync('/opt/pw-browsers/chromium') ? {} : {})
const page = await browser.newPage({ deviceScaleFactor: plan.outputScale ?? 2, viewport: { width: 2400, height: 1400 } })
for (const f of plan.figures) {
  // `layout: "column"` – panele jeden pod drugim (np. warianty wąskiego wycinka).
  await page.setContent(`<style>${css}</style><div id="fig" style="flex-direction:${f.layout === 'column' ? 'column' : 'row'}">${f.panels.map(panelHtml).join('')}</div>`)
  await page.waitForFunction(() => [...document.images].every((i) => i.complete))
  await page.locator('#fig').screenshot({ path: join(out, f.file) })
  console.log(f.file)
}
await browser.close()
