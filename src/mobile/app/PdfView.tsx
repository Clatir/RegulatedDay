/**
 * A PDF in the app's preview, a page at a time (T4267): pdf.js draws the page on a canvas – iOS's own PDF view in an `<iframe>` often
 * shows one page and does not scroll. The page fits the width of the screen; „+” / „−” zoom it (the box scrolls both ways),
 * ‹ › turn the pages. Only the page in view is drawn (a long PDF costs the memory of one canvas). pdf.js comes by `import()` when
 * the first PDF is shown – the app starts without it; its worker module is handed over through `globalThis.pdfjsWorker`, so no web
 * Worker file is looked for (the same way as the computer's import of „zjazdy”, `main/import/pdfText.ts`).
 */
import { useEffect, useRef, useState } from 'react'

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs')
type PdfDoc = Awaited<ReturnType<PdfJs['getDocument']>['promise']>

let loading: Promise<PdfJs> | null = null

/** pdf.js, loaded once; a load that failed is forgotten – the next PDF loads it again. */
function pdfjs(): Promise<PdfJs> {
  loading ??= (async () => {
    const g = globalThis as { pdfjsWorker?: unknown }
    g.pdfjsWorker ??= await import('pdfjs-dist/legacy/build/pdf.worker.mjs')
    return import('pdfjs-dist/legacy/build/pdf.mjs')
  })().catch((e: unknown) => {
    loading = null
    throw e
  })
  return loading
}

export const PDF_FAILED_TEXT = 'Nie udało się wyświetlić tego PDF-a – otwórz go na komputerze.'
/** One page that did not draw (the others and the zoom still work). */
export const PDF_PAGE_FAILED_TEXT = 'Nie udało się wyświetlić tej strony – przejdź do innej albo otwórz plik na komputerze.'
/** The zoom steps: 1 – the page fits the screen's width. */
export const PDF_ZOOMS = [1, 1.5, 2, 3] as const
/** iOS's largest canvas (px, WebKit's 4096 × 4096): a bigger one draws nothing. */
export const CANVAS_MAX_PX = 16_777_216

/**
 * The canvas's pixels per pixel of the screen for a page shown `cssWidth` × `cssHeight` (T4363): the screen's density, lowered as
 * far as the canvas needs to stay within iOS's limit – below 1 too. The zoom keeps its size on the screen; only the drawing's
 * sharpness gives way (a page zoomed far on a dense screen is drawn less sharp, never not at all).
 */
export function canvasRatio(cssWidth: number, cssHeight: number, dpr: number, max = CANVAS_MAX_PX): number {
  const area = cssWidth * cssHeight
  if (!(area > 0)) return dpr
  // A margin under the limit: the canvas's sides are whole pixels.
  return Math.min(dpr, Math.sqrt((max * 0.99) / area))
}

export function PdfView({ bytes, name }: { bytes: Uint8Array; name: string }) {
  const [doc, setDoc] = useState<PdfDoc | null>(null)
  const [failed, setFailed] = useState(false)
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(0)
  /** The page and zoom (`<strona>:<powiększenie>`) whose drawing failed – said in its place, the rest goes on. */
  const [broken, setBroken] = useState<string | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    let loaded: PdfDoc | null = null
    setDoc(null)
    setFailed(false)
    setBroken(null)
    setPage(1)
    setZoom(0)
    void (async () => {
      try {
        const lib = await pdfjs()
        // pdf.js takes the bytes over (the buffer is detached): a copy of them, the preview's own stay.
        const d = await lib.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0 }).promise
        if (!alive) return void d.destroy()
        loaded = d
        setDoc(d)
      } catch {
        if (alive) setFailed(true)
      }
    })()
    return () => {
      alive = false
      void loaded?.destroy()
    }
  }, [bytes])

  useEffect(() => {
    const target = canvas.current
    const width = box.current?.clientWidth ?? 0
    if (!doc || !target) return
    let alive = true
    let task: { cancel(): void; promise: Promise<unknown> } | null = null
    const key = `${page}:${zoom}`
    void (async () => {
      try {
        const p = await doc.getPage(page)
        if (!alive) return
        const base = p.getViewport({ scale: 1 })
        // The width of the box (0 where nothing is laid out – a test without a screen): the page's own size.
        const fit = width > 0 ? width / base.width : 1
        const css = fit * PDF_ZOOMS[zoom]!
        const ratio = canvasRatio(base.width * css, base.height * css, Math.min(window.devicePixelRatio || 1, 3))
        const view = p.getViewport({ scale: css * ratio })
        const ctx = target.getContext('2d')
        if (!ctx) throw new Error('brak płótna')
        target.width = Math.floor(view.width)
        target.height = Math.floor(view.height)
        target.style.width = `${Math.floor(view.width / ratio)}px`
        target.style.height = `${Math.floor(view.height / ratio)}px`
        task = p.render({ canvasContext: ctx, viewport: view })
        await task.promise
        p.cleanup()
      } catch (e) {
        // A drawing cancelled by the next page or zoom is no failure; a page that failed is said in its place (T4363).
        if (alive && !(e && typeof e === 'object' && 'name' in e && e.name === 'RenderingCancelledException')) setBroken(key)
      }
    })()
    return () => {
      alive = false
      task?.cancel()
    }
  }, [doc, page, zoom])

  if (failed) {
    return (
      <p className="p-4 text-[14px] text-muted" data-testid="file-preview-pdf-failed">
        {PDF_FAILED_TEXT}
      </p>
    )
  }
  const pages = doc?.numPages ?? 0
  const pageFailed = broken === `${page}:${zoom}`
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="file-preview-pdf">
      <div className="flex shrink-0 items-center justify-center gap-2 border-b border-line px-3 py-1">
        <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Poprzednia strona" data-testid="pdf-prev">
          ‹
        </button>
        <span className="num min-w-[5.5rem] text-center text-[13px]" data-testid="pdf-page">
          {pages ? `${page} / ${pages}` : '…'}
        </span>
        <button type="button" className="btn" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Następna strona" data-testid="pdf-next">
          ›
        </button>
        <button type="button" className="btn ml-3" disabled={zoom <= 0} onClick={() => setZoom((z) => z - 1)} aria-label="Pomniejsz" data-testid="pdf-zoom-out">
          −
        </button>
        <button type="button" className="btn" disabled={zoom >= PDF_ZOOMS.length - 1} onClick={() => setZoom((z) => z + 1)} aria-label="Powiększ" data-testid="pdf-zoom-in">
          +
        </button>
      </div>
      <div ref={box} className="min-h-0 flex-1 overflow-auto bg-white" data-testid="pdf-box" aria-label={name}>
        <canvas ref={canvas} className={pageFailed ? 'hidden' : 'mx-auto block'} data-testid="pdf-canvas" />
        {pageFailed && (
          // The box is white (the page's paper): the words on the theme's own background.
          <p className="bg-bg p-4 text-[14px] text-muted" data-testid="pdf-page-failed">
            {PDF_PAGE_FAILED_TEXT}
          </p>
        )}
      </div>
    </div>
  )
}
