// @vitest-environment jsdom
// A PDF in the phone's preview (T4267, review TEL3 round 3): the canvas of a zoomed page never outgrows iOS's limit of a canvas
// (16 777 216 px – a bigger one draws nothing), its sharpness gives way first; a page that does not draw says so in its place –
// the other pages and the zoom still work.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/** The stand-in of pdf.js: pages of A4 (595 × 842 pt); the pages in `broken` fail to draw. */
const pdf = vi.hoisted(() => ({ pages: 3, broken: new Set<number>(), drawn: [] as Array<{ page: number; width: number; height: number }> }))

vi.mock('pdfjs-dist/legacy/build/pdf.worker.mjs', () => ({}))
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: pdf.pages,
      destroy: async () => undefined,
      getPage: async (n: number) => ({
        getViewport: ({ scale }: { scale: number }) => ({ width: 595 * scale, height: 842 * scale }),
        render: ({ viewport }: { viewport: { width: number; height: number } }) => ({
          cancel: () => undefined,
          promise: pdf.broken.has(n) ? Promise.reject(new Error('rysowanie strony nie udało się')) : Promise.resolve(void pdf.drawn.push({ page: n, width: viewport.width, height: viewport.height }))
        }),
        cleanup: () => undefined
      })
    })
  })
}))

import { CANVAS_MAX_PX, PdfView, canvasRatio } from '../../src/mobile/app/PdfView'

/** iOS's largest canvas (WebKit: 4096 × 4096 px). */
const IOS_CANVAS_MAX = 16_777_216

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let el: HTMLElement

beforeEach(() => {
  pdf.pages = 3
  pdf.broken = new Set()
  pdf.drawn = []
  // jsdom draws nothing: a context of a canvas is enough here.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D)
  el = document.createElement('div')
  document.body.appendChild(el)
})

afterEach(() => {
  act(() => root?.unmount())
  root = null
  el.remove()
  vi.restoreAllMocks()
})

const byId = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const settle = async () => {
  for (let i = 0; i < 5; i++) await act(async () => undefined)
}
const click = async (id: string) => {
  await act(async () => void byId(id)!.click())
  await settle()
}

async function show(): Promise<void> {
  await act(async () => {
    root = createRoot(el)
    root.render(createElement(PdfView, { bytes: new Uint8Array([37, 80, 68, 70]), name: 'skan.pdf' }))
  })
  await settle()
}

describe('PDF w podglądzie telefonu (przegląd TEL3, runda 3)', () => {
  it('największe powiększenie przy gęstym ekranie: płótno w limicie iOS, strona w swoim rozmiarze na ekranie', async () => {
    vi.stubGlobal('devicePixelRatio', 3)
    // A wide box (a tablet across): the page's width fits it.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
    await show()
    for (let i = 0; i < 3; i++) await click('pdf-zoom-in')
    const canvas = byId('pdf-canvas') as HTMLCanvasElement
    expect(canvas.width * canvas.height).toBeLessThan(IOS_CANVAS_MAX)
    expect(canvas.width * canvas.height).toBeGreaterThan(IOS_CANVAS_MAX * 0.9)
    // The zoom is kept on the screen (3 × the width of the box): only the canvas's sharpness gave way.
    expect(parseInt(canvas.style.width, 10)).toBeGreaterThanOrEqual(2999)
    vi.unstubAllGlobals()
  })

  it('canvasRatio: gęstość ekranu, póki płótno mieści się w limicie; dalej mniejsza – także poniżej 1', () => {
    expect(CANVAS_MAX_PX).toBe(IOS_CANVAS_MAX)
    expect(canvasRatio(390, 552, 3)).toBe(3)
    const r = canvasRatio(1170, 1655, 3)
    expect(r).toBeLessThan(3)
    expect(1170 * r * 1655 * r).toBeLessThan(IOS_CANVAS_MAX)
    expect(canvasRatio(6000, 8500, 3)).toBeLessThan(1)
    expect(canvasRatio(0, 0, 2)).toBe(2)
  })

  it('strona, która się nie narysowała: komunikat w jej miejscu, przewijanie stron i powiększenie dalej działają', async () => {
    pdf.broken = new Set([2])
    await show()
    expect(byId('pdf-page')?.textContent).toBe('1 / 3')
    await click('pdf-next')
    expect(byId('pdf-page')?.textContent).toBe('2 / 3')
    expect(byId('file-preview-pdf-failed')).toBeNull()
    expect(byId('pdf-page-failed')?.textContent).toContain('Nie udało się wyświetlić tej strony')
    expect(byId('pdf-zoom-in')).not.toBeNull()
    await click('pdf-next')
    expect(byId('pdf-page')?.textContent).toBe('3 / 3')
    expect(byId('pdf-page-failed')).toBeNull()
    expect(pdf.drawn.map((d) => d.page)).toEqual([1, 3])
  })
})
